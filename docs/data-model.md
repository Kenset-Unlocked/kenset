# PostgreSQL data model

Aiven PostgreSQL has one application purpose: storing contribution and review metadata. It does not store file bytes, the general Hugging Face file index, user profiles, roles, links, changelog entries, or audit events.

The only application table is contributions. There are no separate files, users, profiles, reviews, links, or audit tables.

One row represents one uploaded file and its review ticket. The primary key review_id is the review ID users and moderators see. The row maps that ID to the submitted filename and to the file's Hugging Face storage path. The optional message is written by the contributor; review_note is written by a moderator or admin.

~~~sql
CREATE TABLE contributions (
    review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_clerk_user_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    target_path TEXT,
    published_path TEXT,
    former_published_path TEXT,
    hf_path TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    content_type TEXT NOT NULL,
    sha256 CHAR(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    hf_object_id TEXT,
    hf_object_id_kind TEXT,
    message TEXT CHECK (message IS NULL OR char_length(message) <= 2000),
    status TEXT NOT NULL DEFAULT 'uploading'
        CHECK (status IN ('uploading', 'pending_review', 'publishing', 'approved', 'rejected', 'deleting', 'deleted', 'expired', 'cancelled')),
    pending_review_at TIMESTAMPTZ,
    reviewer_clerk_user_id TEXT,
    review_note TEXT,
    purge_after TIMESTAMPTZ,
    purge_state TEXT NOT NULL DEFAULT 'scheduled'
        CHECK (purge_state IN ('none', 'scheduled', 'queued', 'purging', 'purged', 'retained_shared', 'manual_required', 'failed')),
    purged_at TIMESTAMPTZ,
    job_id TEXT,
    job_type TEXT,
    job_started_at TIMESTAMPTZ,
    job_source_path TEXT,
    job_destination_path TEXT,
    deleted_by_clerk_user_id TEXT,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ,
    CHECK (
        (status IN ('publishing', 'approved', 'deleting') AND published_path IS NOT NULL)
        OR (status NOT IN ('publishing', 'approved', 'deleting') AND published_path IS NULL)
    ),
    CHECK (status <> 'pending_review' OR pending_review_at IS NOT NULL),
    CHECK (
        (status IN ('approved', 'rejected', 'deleting', 'deleted')
            AND reviewer_clerk_user_id IS NOT NULL AND reviewed_at IS NOT NULL)
        OR (status IN ('uploading', 'pending_review', 'expired', 'cancelled')
            AND reviewer_clerk_user_id IS NULL AND reviewed_at IS NULL)
        OR (status = 'publishing'
            AND reviewer_clerk_user_id IS NOT NULL AND reviewed_at IS NULL)
    ),
    CHECK (reviewer_clerk_user_id IS NULL OR reviewer_clerk_user_id <> owner_clerk_user_id)
);

CREATE UNIQUE INDEX contributions_live_published_path_unique
    ON contributions (published_path)
    WHERE published_path IS NOT NULL AND status IN ('publishing', 'approved', 'deleting');

CREATE UNIQUE INDEX contributions_live_hf_path_unique
    ON contributions (hf_path)
    WHERE status IN ('uploading', 'pending_review', 'publishing', 'approved', 'rejected', 'deleting');

CREATE INDEX contributions_owner_created_idx
    ON contributions (owner_clerk_user_id, created_at DESC);

CREATE INDEX contributions_review_queue_idx
    ON contributions (status, created_at ASC);

CREATE INDEX contributions_pending_review_expiry_idx
    ON contributions (pending_review_at ASC)
    WHERE status = 'pending_review';

CREATE INDEX contributions_purge_queue_idx
    ON contributions (purge_after ASC)
    WHERE purge_state IN ('scheduled', 'queued', 'purging', 'manual_required', 'failed');

CREATE INDEX contributions_retained_object_idx
    ON contributions (hf_object_id_kind, hf_object_id)
    WHERE purge_state = 'retained_shared';

CREATE INDEX contributions_manual_purge_idx
    ON contributions (created_at ASC)
    WHERE purge_state = 'manual_required';

CREATE INDEX contributions_job_reconcile_idx
    ON contributions (job_started_at ASC)
    WHERE job_id IS NOT NULL;

CREATE UNIQUE INDEX contributions_current_job_id_unique
    ON contributions (job_id)
    WHERE job_id IS NOT NULL;
~~~

Field meaning:

| Column | Meaning |
|---|---|
| review_id | Stable review ticket ID and API resource ID |
| filename | Original/display filename submitted by the user |
| hf_path | Actual object path in the private Hugging Face repository; this is a pointer, not file content |
| target_path | Requested destination folder, if the app asks the submitter for one |
| published_path | Current user-facing path while the contribution is publishing, approved, or being deleted; required for approved rows |
| former_published_path | Last published path after an Admin delete, retained as contribution metadata |
| sha256 | Required lowercase SHA-256 submitted by the browser and checked against the upstream object before review |
| content_type | Canonical MIME type derived from the filename extension allowlist; not an unvalidated client string |
| hf_object_id | Hugging Face object identifier from the verified upload/metadata response; distinct from `sha256` and used with its kind for identity checks |
| hf_object_id_kind | Kind of Hugging Face identifier returned by the upload/tree APIs, recorded exactly as identified in the prototype (for example, LFS OID, Xet object identifier, or Git blob ID) |
| message | Optional contributor note about the submission |
| status | Contribution/publication state; `expired` marks an abandoned upload or pending-review window timeout, and cleanup progress is tracked separately |
| pending_review_at | Timestamp when a verified upload entered the moderator queue; starts the configurable pending-review expiry window |
| reviewer_clerk_user_id | Clerk ID of the moderator/admin who made the decision |
| review_note | Optional internal or user-visible moderation explanation |
| purge_after, purge_state, purged_at | Retention deadline and state of current-tree removal/history cleanup; `manual_required` means the path is gone but storage may still be retained in repository history |
| job_id, job_type, job_started_at | Current queued Worker operation for this contribution; cleared only after its result is applied or reconciled |
| job_source_path, job_destination_path | Persisted operation paths used to reconstruct an unrecognized Worker job with the same ID |
| deleted_by_clerk_user_id, deleted_at | Admin who removed an approved contribution and when |

On insert, set `purge_after = created_at + 24 hours` and `purge_state = scheduled`. Successful upload completion sets `pending_review_at = now()`, clears the upload deadline, and sets the purge state to `none`. Rejection schedules purge for seven days after the decision. A pending-review timeout changes status to `expired`, leaves human reviewer fields null, and queues current-tree cleanup. The hourly maintenance job changes due rows to `queued`; when a purge starts, set `purge_state = purging`. On terminal success, use the Worker job's `result` to set `purge_state` to `purged` or `retained_shared`; on terminal failure use `failed`. Vercel generates and stores a job ID and all request fields before enqueueing; the Worker must echo that ID. Clear job fields only after the callback or polling reconciliation has been applied.

The `contributions_live_hf_path_unique` index reserves an hf_path only while its row is live. A deleted, expired, or cancelled row no longer blocks reuse of that path. The published path has its own live-row unique index.

The review ID to filename mapping is a direct lookup in that one row:

~~~sql
SELECT review_id, filename, hf_path, published_path, status, message
FROM contributions
WHERE review_id = $1;
~~~

The binary upload is written directly to Hugging Face under a pending path such as pending/{review_id}/{filename}. PostgreSQL stores only its metadata and mapping. On approval, the Hugging Face object is moved to its published path, and both hf_path and published_path point to that current location. The Worker uses the signed grant's hf_path to fetch the bytes. On rejection, the object remains in Hugging Face staging until its purge deadline and is never returned by the approved file API.

For files that were already in Hugging Face before the contribution flow, /api/v1/files reads the private Hugging Face repository tree through the metadata API and does not insert those files into PostgreSQL. The API combines that tree with approved contribution mappings from the contributions table and always filters pending paths.

Contribution states:

~~~text
uploading -> pending_review -> publishing -> approved -> deleting -> deleted
                           \-> rejected

uploading -> expired
pending_review -> expired
uploading -> cancelled

Purge state is independent: none -> scheduled -> queued -> purging -> purged
                                                   \-> retained_shared
                                                   \-> manual_required
                                                   \-> failed -> queued
~~~

## Aiven Free PostgreSQL notes

Aiven currently lists a free PostgreSQL service with 1 GB disk, 1 GB RAM, and 1 CPU. It is a single-node tier with no high availability, no connection pooling, and a 20-connection maximum; idle free services may be powered off. Since this database holds only contribution metadata and review mappings—not uploaded files or the full file index—the storage footprint should remain modest. Keep the application connection count low and plan to upgrade or migrate if availability or traffic requires it.

References: [Aiven free-tier documentation](https://aiven.io/docs/products/postgresql/concepts/pg-free-tier) · [Aiven pricing](https://aiven.io/pricing/postgresql)
