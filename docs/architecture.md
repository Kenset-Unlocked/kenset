<div align="center">

# FileVault

### Private academic resource library

![Frontend](https://img.shields.io/badge/frontend-Vercel-50fa7b?style=for-the-badge&labelColor=282a36)
![Runtime](https://img.shields.io/badge/runtime-Python-8be9fd?style=for-the-badge&labelColor=282a36)
![Authentication](https://img.shields.io/badge/auth-Clerk-bd93f9?style=for-the-badge&labelColor=282a36)
![Database](https://img.shields.io/badge/database-Aiven_PostgreSQL-8be9fd?style=for-the-badge&labelColor=282a36)
![File transfer](https://img.shields.io/badge/streaming-Cloudflare_Workers-ffb86c?style=for-the-badge&labelColor=282a36)
![File storage](https://img.shields.io/badge/storage-Hugging_Face-ff79c6?style=for-the-badge&labelColor=282a36)

</div>

> **Architecture status:** This document describes the agreed target architecture. The current implementation covers health, Clerk identity, signed download grants, private Hugging Face streaming, and an authenticated file listing cached in Vercel Runtime Cache. It does not use a Durable Object yet. Contribution workflows, the shared Durable Object tree cache, remaining API routes, and frontend pages are still specified here and in [the Vercel API contract](api.md) and [Worker routes](worker.md).

The visual accents use the JetBrains Dracula palette: background **#282a36**, foreground **#f8f8f2**, purple **#bd93f9**, pink **#ff79c6**, cyan **#8be9fd**, green **#50fa7b**, orange **#ffb86c**, and yellow **#f1fa8c**. GitHub controls the page and code-block theme, so this document uses Dracula-colored badges and clear Markdown structure rather than forcing a page theme.

## Product behavior

- Signed-out visitors see only the welcome page, Log in, and Sign up.
- Sign up is invitation-only and restricted to verified email addresses at **sixseven.com**.
- After login, users can browse files, download files, submit contributions, and see their own contribution status.
- Moderators can approve or reject submitted files.
- Admins can manage users, roles, and contribution decisions.
- Contributors see approval, rejection, or expiry status and any review note on their dashboard. No contributor email notifications are sent at launch.
- Hugging Face stores every uploaded file's bytes. PostgreSQL stores contribution/review metadata, including the review ID to filename mapping and an optional submitter message.
- Approval moves a staged file to its published Hugging Face path. The published repository tree remains the source of visibility if PostgreSQL is unavailable.
- Aiven PostgreSQL stores contribution and review metadata only. File bytes live in Hugging Face, curated links live in the app's version-controlled `data/links.json`, profiles and roles live in Clerk, and no durable application audit log is currently defined.
- Vercel handles the frontend, authentication checks, and small JSON API requests. File bytes do not pass through Vercel.
- A Cloudflare Worker validates short-lived grants and streams files from Hugging Face to the browser.
- A single repository-scoped writer queue serializes Hugging Face commits. Upload byte transfer happens before the short commit lease is acquired, so a slow browser upload does not block approvals or cleanup. The commit lease has a TTL and is released in a `finally` path.

## Architecture

~~~mermaid
flowchart LR
  Visitor[Browser] -->|pages and JSON APIs| Vercel[Vercel app and API]
  Visitor -->|sign in and invite completion| Clerk[Clerk]
  Vercel -->|verify session and manage invites| Clerk
  Vercel -->|contribution and review metadata only| DB[(Aiven PostgreSQL)]
  Vercel -->|signed tree snapshot requests| Worker
  Vercel -->|short-lived signed grant| Visitor
  Visitor -->|file bytes and grant| Worker[Cloudflare Worker]
  Worker -->|HF token kept server-side| HF
  Worker -->|stream file bytes| Visitor
  Moderator[Moderator or Admin] -->|review APIs| Vercel
~~~

## Services

| Service | Responsibility | Data or secrets it handles |
|---|---|---|
| **Vercel** | Hosts the frontend and Python FastAPI functions under /api/v1. Verifies Clerk session claims and domain, checks roles, issues grants, reads the shared file-tree snapshot, and starts publish/admin operations. | Clerk secret, PostgreSQL connection string, grant-signing secret, Worker service-signing secret |
| **Clerk** | Sign-in, sign-out, invitations, email verification, and user profile. Stores the app role in server-managed public metadata. | User identity and session data |
| **Aiven PostgreSQL** | Stores contribution/review records only: review IDs, filenames, upload metadata, submitter messages, status, and review decisions. | Contribution metadata only; never file contents |
| **Cloudflare Workers** | Validates signed download/upload grants, transfers file bytes, performs Hugging Face dataset repository operations, and exposes signed internal routes for tree, object, and storage checks. A repository-scoped SQLite Durable Object stores one row per tree entry plus queue/admission state outside PostgreSQL. A Cloudflare Cron Trigger calls the Vercel cleanup API hourly. | Hugging Face read/write tokens, grant-signing secret, Worker service-signing secret, Worker callback-signing secret, maintenance secret |
| **Hugging Face** | Private dataset repository stores file contents, including a staging area for unreviewed contributions. | Original and submitted files |
| **GitHub** | Source control for the app, changelog, and `data/links.json`. It may be used for a manual or backup maintenance trigger. | Repository source and optional backup maintenance secret |

No browser code receives the Hugging Face token, PostgreSQL credentials, Clerk secret key, or grant-signing secret.

### Python API runtime

Implement the Vercel API as Python Functions using FastAPI for the prototype. They verify Clerk session claims and the configured email domain, handle small JSON requests and PostgreSQL contribution records, and fetch Hugging Face dataset-tree metadata through the Worker’s signed tree route. The browser sends file bytes directly to the JavaScript Cloudflare Worker. The current read-only implementation caches the tree in Vercel Runtime Cache, pins Python to the Vercel-supported 3.12+ range, and uses the Clerk Python SDK's `secret_key` and `jwt_key` options; live Clerk verification is still part of the preview smoke check.

### Hugging Face tree cache and write queue

For the full contribution system, replace the current Vercel Runtime Cache tree snapshot with the shared tree stored in the repository's Durable Object SQLite storage. `GET /api/v1/files` still verifies the Clerk session first. Use a `tree_entries` table with one row per file and columns such as `(generation_id, path, name, entry_type, size_bytes, object_id, object_id_kind)` and primary key `(generation_id, path)`. Do not store `content_type` or `added_at` from Hugging Face tree metadata: derive the type from the app's extension allowlist, use PostgreSQL `created_at` only when exposing a contribution timestamp, or omit `addedAt`. Hugging Face's documented tree entries include path, size, blob ID, and LFS details; expanded results can include the last commit date, but they do not provide a MIME type. Confirm the exact raw fields in the prototype. [Hugging Face `list_repo_tree` reference](https://huggingface.co/docs/huggingface_hub/main/en/package_reference/hf_api). Keep the active generation, repo revision, and refresh time in one small `tree_state` row. Refresh into a new generation, then switch the active generation atomically and remove older rows afterward. Do not serialize the entire tree into one large SQLite value, use per-instance Vercel memory, or use a five-minute read TTL. After Hugging Face confirms a successful publish, rename, or delete, the Worker updates the per-file rows and active revision before notifying Vercel. The Durable Object records each rename job's source, destination, and original object ID and kind. If a refresh sees the source missing and the destination has the same kind and exact object ID, the disappearance is an expected rename even if the callback has not yet completed; suppress that tombstone. If the identifier kind is unknown, or the destination is missing or has a different identifier, keep the disappearance as a manual-cleanup candidate. Keep pending paths out of the public snapshot. A Cloudflare Cron Trigger runs hourly reconciliation to catch manual Hugging Face changes; if refresh fails, serve the last rows with a stale-data indicator. Search and pagination query those shared rows. The snapshot is the cached file index; PostgreSQL only enriches contribution-origin entries with review IDs and metadata.

All Hugging Face commits go through one repository-scoped queue in the Cloudflare Worker Durable Object. The initial configurable planning budget is **128 Hugging Face commits per rolling hour**. This preserves the reported 128/hour observation as an operational budget; it is anecdotal and is not a published Hugging Face limit. Count upload commits, approval publishes, admin renames/deletes, and history-cleanup operations against the same budget. Batch compatible cleanup operations when safe. A reserved upload slot temporarily reserves budget but is not a repository write lease. Unused slots expire after five minutes or are explicitly released and stop counting against reserved capacity. Once a PUT begins, its slot-token expiry does not cut off that already-started slow upload; the reservation remains associated with the in-flight attempt until it succeeds or fails, with a separate recovery TTL for a crashed request. Only after the bytes are staged does the Worker acquire the global commit lease, with a short TTL renewed while the commit is active and release in `finally`. If the Worker crashes, the lease expires and a reconciler checks the repository before retrying. Respect `Retry-After`; retry 429, 5xx, and transient network failures with exponential backoff and jitter. Give each operation an idempotency key. If a request times out, inspect the repository revision and target paths before retrying, because Hugging Face may finish a commit after the caller times out.

The Durable Object is one globally addressable, stateful Worker instance for the Hugging Face repository. Its SQLite storage holds one row per file-tree entry per generation, a small active-revision metadata row, current queued jobs, idempotency keys, upload-admission state, cached reviewer coverage, and maintenance timestamps/backlog/alarm counters, short-lived upload-slot reservations, the expiring commit lease, untracked manual-cleanup records, the pending-review expiry setting, and cancelled upload IDs; it never stores file bytes. Its code must explicitly enforce one active repository commit at a time across awaited network calls. The upload transfer does not hold that lease.

Use the SQLite-backed Durable Object storage option. Cloudflare makes SQLite-backed Durable Objects available on Workers Free within its published free usage limits; keep queue state small and monitor failed enqueue attempts if those limits are reached. [Cloudflare Workers pricing and Durable Object limits](https://developers.cloudflare.com/workers/platform/pricing/).

Hugging Face documents no hard total commit-count or operations-per-commit limit, but says Hub experience can degrade after a few thousand commits. The 128/hour setting is therefore a starting throttle that must be tuned from observed responses and queue delay, not treated as a service guarantee. See [Hugging Face storage and repository limits](https://huggingface.co/docs/hub/main/storage-limits).

An approved contribution typically needs one staged upload commit and another publish/move commit, with additional mutations for a later rename, delete, or purge. Therefore, a 128-commit/hour budget does not mean 128 approved uploads per hour.

## Roles

| Role | Permissions |
|---|---|
| **user** | Browse and download approved files; upload contributions; view their own submissions; edit their own Clerk profile |
| **moderator** | User permissions plus view the review queue and approve or reject contributions |
| **admin** | All user and moderator permissions; manage users and roles |

New accounts receive **user**. Only trusted server-side code may change a role. The frontend can hide pages and buttons by role, but every protected API route must enforce the role again on the server.

Before enabling contribution uploads, the Clerk tenant must have at least **two active, verified `moderator` or `admin` accounts**. A reviewer cannot decide their own submission, so two accounts are the minimum needed to ensure an Admin or Moderator can upload without deadlocking that review. Store the active reviewer count, availability, and `updatedAt` in Durable Object SQLite. `POST /api/v1/uploads` reads that shared cached value and returns 503 `REVIEW_COVERAGE_UNAVAILABLE` if the count is below two, unavailable, missing, or older than two hours; it does not call Clerk on each upload. Current Clerk `searchUsers()` can filter public metadata, so recount Moderators and Admins using separate role filters; this requires `@clerk/backend` 3.32.0 or later. If metadata filtering is unavailable, page through all users and inspect roles locally. Cap either scan at `REVIEWER_RECOUNT_MAX_USERS` (initially 1,000 candidates total). An incomplete scan never replaces the last complete count; mark coverage unavailable, show the Admin banner, and block upload grants and safety-sensitive role changes/deletions until a full recount succeeds. Successful in-app role changes refresh the count immediately, and hourly maintenance reconciles dashboard changes; Clerk search results are eventually consistent. Role demotion and user deletion must preserve at least two active reviewers while uploads are enabled; otherwise return 409 `LAST_REVIEWER_COVERAGE`. If reconciliation detects fewer than two, pause new submissions until coverage is restored. [Clerk `searchUsers()`](https://clerk.com/docs/reference/backend/user/search-users) · [Clerk metadata filters](https://clerk.com/docs/reference/backend/types/backend-user-search-metadata-filter).

## Frontend routes

The frontend is hosted by Vercel. A signed-in visit to / redirects to /dashboard; a signed-out visit shows the welcome screen.

| Route | Access | Purpose |
|---|---|---|
| / | Public | Welcome splash with Log in and Sign up buttons |
| /login | Public | Clerk sign-in |
| /sign-up | Public/invited | Request an invitation, then complete signup from Clerk's invitation link |
| /dashboard | Signed-in | Overview and the current user's contributions |
| /files | Signed-in | File browser |
| /profile | Signed-in | Clerk profile management |
| /upload | Signed-in | Submit a file for review |
| /changelog | Signed-in | Product change history |
| /about | Signed-in | About page |
| /links | Signed-in | Curated links |
| /mod/review | Moderator or Admin | Pending contribution queue |
| /mod/review/{submissionId} | Moderator or Admin | Review one contribution |
| /admin | Admin | Administration dashboard |
| /admin/users | Admin | User list and role management |

Clerk owns the login session and the standard profile editor; no custom login/logout API is required. The Clerk invitation link returns to /sign-up to finish account setup.
