# Cloudflare Worker routes and operations

The first release is read-only. The current Worker implements `/health`, signed `GET /internal/tree`, and signed-grant `GET /dl`. It reads the private Hugging Face dataset and streams file bodies; it has no Durable Object, tree database, Cron Trigger, upload route, callback, or repository write route. Vercel keeps the returned tree JSON in Runtime Cache and runs the daily refresh Cron. The later route contracts below describe deferred work and are not live in this Worker.

## Cloudflare Worker routes

The deployed read-only Worker route table is:

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Worker health |
| GET | `/internal/tree` | Vercel service HMAC | Fetch the published dataset tree from Hugging Face |
| GET | `/dl?file={encodedPath}&grant={signedGrant}` | Short-lived Vercel HMAC grant | Stream a private file, including valid Range requests |

The table below is the complete target contract; routes other than the three above are deferred.

The Worker is a separate host, for example `https://files.example.workers.dev`. It allows browser CORS requests only from the exact comma-separated origins in `ALLOWED_ORIGIN` (production and any explicitly enabled preview origins).

| Method | Route | Auth | Request | Success |
|---|---|---|---|---|
| GET | /dl?file={encodedPath}&grant={signedGrant} | Short-lived Vercel-signed grant in URL | No body; optional Range header | File stream (200/206) |
| POST | /upload/{reviewId}/reserve | Vercel-signed upload grant | No body | Five-minute upload-slot token or 429 with `Retry-After` |
| DELETE | /upload/{reviewId}/reserve | Upload grant plus slot token | No body | Releases an unused reservation |
| PUT | /upload/{reviewId} | Upload grant plus reserved slot token | Raw file bytes; Content-Type | JSON receipt with uploaded size |
| POST | /internal/uploads/{reviewId}/complete | Vercel service signature | No body | Idempotently blocks future PUTs for this review ID |
| GET | /internal/tree?path=&search=&limit=&cursor=&exact= | Vercel service signature | Query filters and pagination; `exact=true` checks one path for a download grant | Matching per-file rows, active revision, refresh time, and stale flag |
| POST | /internal/tree/refresh | Vercel service signature | Optional expected revision | Rebuilt shared tree snapshot |
| POST | /internal/objects/verify | Vercel service signature | Exact staged path, expected size, expected SHA-256 | Existence, verified size/digest, object ID, and object ID kind |
| GET | /internal/storage/usage | Vercel service signature | No body | Current storage usage and source |
| PUT | /internal/storage/usage | Vercel service signature | Manually observed byte count, observation time, and source note | Saved usage reading |
| GET | /internal/config/pending-review-expiry | Vercel service signature | No body | Current day limit and source |
| PUT | /internal/config/pending-review-expiry | Vercel service signature | Day limit, 1 to 365 | Updated durable configuration |
| GET | /internal/config/reviewer-coverage | Vercel service signature | No body | Cached reviewer count, availability, and updated time |
| PUT | /internal/config/reviewer-coverage | Vercel service signature | Complete reviewer count, or unavailable reason after a capped scan | Updated shared reviewer-coverage state |
| GET | /internal/uploads/admission | Vercel service signature | No body | Shared pause state, reason, last maintenance time, and backlog flag |
| PUT | /internal/uploads/admission | Vercel service signature | Pause state and reason | Updated shared pause state |
| GET | /internal/manual-purge-queue | Vercel service signature | Optional limit and cursor | Untracked deletion/history-cleanup items |
| POST | /internal/manual-purge-queue/{itemId}/resolve | Vercel service signature | Operator attestation and verification time | Resolved queue item |
| POST | /internal/jobs | Vercel service signature | Publish, rename, delete, purge, or cancel-upload job metadata | 202 with job ID |
| GET | /internal/jobs/{jobId} | Vercel service signature | No body | Job state, operation ID, payload hash, result, or 404 `JOB_UNKNOWN` |
| OPTIONS | Any browser route | CORS preflight | Browser CORS headers | CORS response |

## Download response safety

Every final file response, including `206 Partial Content`, sets `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`. Use `Content-Disposition: attachment` by default, with a server-selected inline exception only for an explicitly allowed safe type such as PDF. The `/dl` route streams the private Hugging Face response through the Worker and applies these headers itself; it does not redirect downloads to Hugging Face's CDN. The separate `/download` route remains the public streaming test.

## Upload PUT pre-body ordering

The production upload handler must not access `request.body` until it has validated the signed grant and slot, then checked the shared Durable Object admission flag, cancellation marker, and completed marker. This check must precede `request.body.getReader()`, `request.arrayBuffer()`, `request.formData()`, or forwarding the request to Hugging Face. In the same per-review Durable Object state transition, claim the upload as in flight before reading bytes. The completion-marker route and a new PUT serialize against that state: if an upload is already in flight, completion returns 409 `UPLOAD_IN_PROGRESS` without recording the marker; if completion records its marker first, later PUTs return 409 `UPLOAD_ALREADY_COMPLETED` without reading their bodies. The current `src/index.js` streaming test has no PUT route or pause flag, so this production admission logic is specified here but is not implemented in that GET-only test.

`POST /internal/objects/verify` accepts:

~~~json
{
  "path": "pending/2d46b385-6867-4ec5-9cec-8e4263156d0f/lecture-notes.pdf",
  "expectedSizeBytes": 1843200,
  "expectedSha256": "<64-character-lowercase-sha256>"
}
~~~

It returns 200 only when the exact path exists with matching size and an independently verified SHA-256. Its body is `{ "data": { "exists": true, "sizeBytes": 1843200, "verifiedSha256": "<64-character-lowercase-sha256>", "objectId": "<opaque-HF-object-id>", "objectIdKind": "lfs_oid" } }`. It returns 404 for a missing path, 409 for a mismatch, and 409 `DIGEST_UNVERIFIABLE` if Hugging Face does not expose a digest that can be verified for that object type; it never treats an opaque Xet ID as the expected SHA-256. The route has no `contentType` field because Hugging Face does not store MIME metadata. `GET /internal/storage/usage` returns `{ "data": { "storageUsedBytes": 42949672960, "source": "manual", "observedAt": "2026-12-16T10:30:00Z" } }`; before the automatic endpoint is validated, the value may be null with `source: "unknown"`. An Admin-entered value is saved with `PUT /internal/storage/usage` and `{ "storageUsedBytes": 42949672960, "observedAt": "2026-12-16T10:30:00Z", "sourceNote": "HF Settings > Storage Usage" }`. `GET /internal/uploads/admission` returns the Durable Object's `{ "data": { "paused": false, "reason": null, "updatedAt": "2026-12-16T10:30:00Z", "lastMaintenanceAt": "2026-12-16T11:00:08Z", "maintenanceBacklogPending": false } }`. Vercel's maintenance handler updates that same Durable Object state with `PUT /internal/uploads/admission` and a JSON body containing `paused`, `reason`, and `updatedAt`; the Worker's scheduled handler writes `lastMaintenanceAt` after a successful cleanup response and stores `maintenanceBacklogPending` according to `hasMoreDueWork` and the consecutive-run cap.

`GET /internal/config/pending-review-expiry` returns `{ "data": { "days": 30, "source": "default", "updatedAt": null } }` before an Admin override, or `source: "admin"` and the latest update time afterward. `PUT /internal/config/pending-review-expiry` accepts `{ "days": 30 }`, validates the inclusive 1–365 range, stores the override in Durable Object SQLite, and returns the saved value. A new Durable Object state initializes from `DEFAULT_PENDING_REVIEW_EXPIRY_DAYS` (30).

`GET /internal/config/reviewer-coverage` returns `{ "data": { "reviewerCount": 2, "available": true, "updatedAt": "2026-12-16T11:00:00Z", "stale": false, "reason": null } }`. Vercel writes a complete count with `PUT /internal/config/reviewer-coverage` and `{ "reviewerCount": 2, "available": true }`; the Worker stores the count and server-generated timestamp. If a capped scan is incomplete, Vercel writes `{ "reviewerCount": null, "available": false, "reason": "RECOUNT_LIMIT" }`. The Worker records the unavailable state instead of preserving an apparently fresh old count. Use Clerk `searchUsers()` with a public metadata `role` filter for `moderator` and `admin`, then count only active users with a verified email. The current Clerk backend SDK exposes metadata filters through `searchUsers()` starting with `@clerk/backend` 3.32.0; pin a version that supports this. If that API is unavailable, page through the user list and inspect metadata locally. In either mode, scan at most `REVIEWER_RECOUNT_MAX_USERS` candidates (initially 1,000 total across both roles). If the scan reaches the cap before pagination ends, do not save a partial count: mark coverage unavailable, show the Admin banner, and block new upload grants and role changes/deletions whose safety depends on the count until a complete recount succeeds. Clerk search results are eventually consistent, so in-app role changes still trigger an immediate recount and hourly maintenance reconciles dashboard edits. A count older than two hours is treated as unavailable and blocks new upload grants until reconciliation succeeds. [Clerk `searchUsers()`](https://clerk.com/docs/reference/backend/user/search-users) · [Clerk metadata filters](https://clerk.com/docs/reference/backend/types/backend-user-search-metadata-filter).

`POST /internal/uploads/{reviewId}/complete` records an idempotent completed marker in Durable Object state for that upload. Vercel calls it after object verification and before changing the PostgreSQL row to `pending_review`. The Worker serializes this marker against accepted PUTs: if a PUT is still in progress, it returns 409 `UPLOAD_IN_PROGRESS`; Vercel leaves the row `uploading` and retries completion after the transfer settles. Once marked, every later PUT for the review ID is rejected with 409 `UPLOAD_ALREADY_COMPLETED` before the Worker reads the request body. Keep the marker for the review ID so a still-valid grant cannot reopen staging during review.

The manual storage-reading route rejects a timestamp later than the Worker's current time with 400 `STORAGE_READING_FUTURE`. The Durable Object compares `observedAt` with the stored reading and atomically rejects an older timestamp with 409 `STORAGE_READING_OUTDATED`; equal timestamps are idempotent only when the byte count matches.

`GET /internal/manual-purge-queue` returns durable records for app-initiated deletes with no contribution row and for unmatched removed cached paths needing history review. `POST /internal/manual-purge-queue/{itemId}/resolve` marks one queue item resolved only after Vercel sends an Admin-attested verification time and note; the Worker does not perform the manual history rewrite itself. Resolving a queue item does not delete the Worker's compact terminal job/idempotency record, which remains available to validate duplicate callbacks for untracked jobs.

The download grant binds `purpose: download`, the exact public path, Hugging Face path, GET method, expiry, user, and server-selected disposition. The review grant uses `purpose: review` and binds reviewId and the exact staged path. The upload grant binds `purpose: upload`, owner, reviewId, exact `hf_path`, PUT method, expiry, unique grant ID, exact size, SHA-256, and content type. Its signed receipt binds those same expected values plus the Hugging Face object ID and completion time. The Worker rejects expired grants, path traversal, and upload size/type mismatches; for GET downloads it allows `pending/` only with a valid review-purpose grant. Query-string path encoding is transport, not security; the signature is the authorization. Internal job/tree requests use a distinct service signature, never a user grant. The Durable Object stores operation metadata, cache data, cancellation markers, and idempotency state, not file bytes.

Vercel signs every internal Worker request with `WORKER_SERVICE_HMAC_SECRET` in `X-Worker-Service-Signature` and `X-Worker-Timestamp` headers. The HMAC-SHA256 input is the timestamp, HTTP method, request path, and SHA-256 of the exact raw request body, joined by newline characters. The Worker rejects timestamps outside a five-minute clock-skew window; operation IDs make valid retries idempotent. Worker callbacks use the same canonical input format with `WORKER_CALLBACK_HMAC_SECRET` in `X-Worker-Signature` and `X-Worker-Timestamp`.

Vercel enqueues a repository operation with `POST /internal/jobs` using that timestamped service signature:

~~~json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "operationId": "550e8400-e29b-41d4-a716-446655440000",
  "type": "publish",
  "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
  "sourcePath": "pending/2d46b385-6867-4ec5-9cec-8e4263156d0f/lecture-notes.pdf",
  "destinationPath": "Files/ME/lecture-notes.pdf",
  "expectedSizeBytes": 1843200,
  "expectedSha256": "<64-character-lowercase-sha256>"
}
~~~

The Worker responds 202 with the same caller-supplied UUID in `{ "data": { "jobId": "550e8400-e29b-41d4-a716-446655440000", "status": "queued" } }`; it never generates a replacement ID. Repeating an identical request with the same ID returns the existing job, while reusing an ID for different operation data returns 409 `JOB_ID_CONFLICT`. The Durable Object stores a hash of the canonical job payload with the ID. `type` may be `publish`, `rename`, `delete`, `purge`, or `cancel_upload`; retries reuse the same job ID/operationId and do not create duplicate commits. Purge jobs carry both `objectId` and `objectIdKind` separately from an optional SHA-256; they must not assume an Xet identifier is the digest. A `cancel_upload` operation first records the review ID's cancellation marker, then waits for any in-flight upload to finish or abort before purging its staged path. `GET /internal/jobs/{jobId}` returns `queued`, `running`, `retrying`, `succeeded`, or `failed`, plus `operationId`, `payloadHash`, and a terminal `result` when available; an unrecognized ID returns 404 `JOB_UNKNOWN`. A successful purge job uses `result: purged` if history was reclaimed or `result: retained_shared` if another reference prevents deletion. On completion, the Worker posts a signed event to Vercel's `/api/v1/internal/worker-events`; Vercel verifies the signature and applies only the expected state transition for that job.

The primary hourly scheduler is a Cloudflare Cron Trigger configured as `0 * * * *` UTC. Its Worker's `scheduled()` handler calls `POST /api/v1/internal/maintenance/cleanup` with `MAINTENANCE_SECRET`; GitHub Actions may remain a manual or backup trigger. Cloudflare says Cron configuration changes can take up to 15 minutes to propagate, so the endpoint must be idempotent. After Vercel returns success, the Worker writes `lastMaintenanceAt` to Durable Object metadata; the Admin page shows that timestamp. Each invocation processes at most `MAINTENANCE_MAX_ITEMS_PER_RUN` due work items (initial default 10), selected oldest-first. A work item is one contribution row or one Worker job reconciliation; the route never scans or processes the full backlog in one request. It reports `hasMoreDueWork`. When that is true, the Worker schedules a Durable Object alarm to call Vercel again after 60 seconds; allow at most five consecutive cleanup invocations per hourly Cron burst, including the initial run. The next hourly Cron resets the burst counter. If due work remains after the fifth invocation, leave it queued, set the durable maintenance-backlog flag for the Admin banner, and continue on the next hourly burst. For example, a 100-item backlog at 10 items per run drains in about two hourly bursts, absent new work or upstream failures. Vercel Hobby Python Functions have a 300-second maximum duration, so this explicit cap and asynchronous enqueueing keep a backlog from turning one request into unbounded work. [Vercel Function duration limits](https://vercel.com/docs/functions/configuring-functions/duration). Maintenance also reconciles the active verified Moderator/Admin count from Clerk and updates the shared reviewer-coverage value. It reads the Admin-configured review age limit and changes pending-review rows whose `pending_review_at` is older than that limit to `expired`, `purge_after = now()`, and `purge_state = queued`; those are automatic expiry events, not human rejections. It also changes overdue `uploading` rows to `expired`. Before submitting each current-tree delete job for an expired or due rejected contribution, Vercel generates a UUID and stores `job_id`, `job_type`, `job_source_path`, and `job_started_at`, then enqueues with that same ID. A cancelled row already has its ID persisted by the cancel endpoint. Until the prototype gate passes, maintenance marks rows `manual_required` after current-tree deletion and does not enqueue automated history-purge jobs. It polls `GET /internal/jobs/{jobId}` for old contribution jobs whose callbacks may have been lost. If the Worker returns 404 `JOB_UNKNOWN`, maintenance reconstructs the request from the contribution row and resubmits it using the same job ID and operation ID; the Worker accepts that retry idempotently. The persisted job fields let the cleanup endpoint find and reconstruct `publishing`, `deleting`, cancellation, and purge work. It applies terminal results to PostgreSQL, reads current usage and admission state through the Worker routes, and requests a shared tree refresh to catch direct Hugging Face edits. After the prototype gate passes, it may also queue automated history-purge jobs with newly generated and persisted IDs. Until then, current-tree deletion still works while old object bytes remain counted. Hourly scheduling targets cleanup close to the 24-hour expiry; queue delays and retries can make path removal later, so 24 hours is not a hard deletion guarantee. [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).

The maintenance request has an empty JSON object body and returns 200:

~~~json
{
  "data": {
    "queuedCurrentTreeRemovals": 3,
    "manualPurgeRequired": 2,
    "alreadyQueued": 1,
    "processedItems": 10,
    "hasMoreDueWork": true,
    "storageUsedBytes": 42949672960,
    "storageUsageSource": "manual",
    "uploadsPaused": false
  }
}
~~~

Worker callbacks use the headers and canonical signature format described above; reject stale timestamps and deduplicate by jobId. Example request:

~~~json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "operationId": "550e8400-e29b-41d4-a716-446655440000",
  "payloadHash": "<sha256-of-canonical-job-payload>",
  "type": "publish",
  "status": "succeeded",
  "result": "published",
  "repoRevision": "<hugging-face-commit-sha>",
  "sourcePath": "pending/2d46b385-6867-4ec5-9cec-8e4263156d0f/lecture-notes.pdf",
  "destinationPath": "Files/ME/lecture-notes.pdf",
  "objectId": "<HF-LFS-or-Xet-object-id>",
  "objectIdKind": "<identifier-kind-from-HF-metadata>",
  "completedAt": "2026-12-16T10:30:00Z"
}
~~~

The callback includes the Worker's stored `payloadHash` from the original queued job. Vercel first applies a callback only when the contribution row's current `job_id` matches. After applying the result it clears `job_id`, but duplicate callbacks remain idempotent: Vercel recognizes the already-applied terminal state and matching paths/result. For example, a duplicate publish callback is accepted if the row is already `approved` with `published_path` and `hf_path` equal to the callback's destination; a duplicate rename is accepted when those paths already equal its destination; a duplicate Admin delete is accepted when the row is `deleted`, `published_path` is null, and `former_published_path` equals the source; a duplicate cleanup delete is accepted when the row's status remains `expired` or `rejected`, its `hf_path` equals the source, and its purge state matches the completed removal result; a duplicate cancel is accepted when the row is `cancelled` and its `hf_path` matches the source; and a duplicate history purge is accepted when `purge_state` matches the callback result. If neither the current `job_id` nor the exact expected terminal state matches, return 409 `JOB_STATE_CONFLICT` and leave it for maintenance reconciliation. For jobs without a contribution row, Vercel checks `GET /internal/jobs/{jobId}` against the callback's operation ID, `payloadHash`, and terminal result; the Durable Object's durable job record is the source of truth and rejects conflicting replays. Vercel responds 200 with `{ "data": { "accepted": true } }` for a newly applied or matching duplicate callback.
