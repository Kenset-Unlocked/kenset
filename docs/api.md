# Vercel API contract

This file contains the broader target API contract. The current read-only code implements `GET /api/v1/health`, `GET /api/v1/public-config`, invitation requests, Clerk identity, file listing, changelog/links reads, download grants, and the protected daily tree-refresh route. The Worker fetches the Hugging Face tree; Vercel stores the JSON snapshot in Runtime Cache and refreshes it from a Vercel Cron. There is no Durable Object or PostgreSQL in this release. Upload, contribution, moderation, admin, and repository-mutation routes below are deferred and are not implemented.

## API conventions

The frontend and Vercel API share the Vercel origin. JSON endpoints use:

- Content-Type: application/json
- Authorization: Bearer **Clerk session token** for signed-in requests
- Authorization: Bearer **short-lived upload grant** for `POST /upload/{reviewId}/reserve` and `PUT /upload/{reviewId}`
- `X-Upload-Slot` for `PUT /upload/{reviewId}`, returned by the preceding bodyless reserve request
- Short-lived download grant in the `grant` query parameter for `GET /dl?file=...&grant=...`

Every successful JSON API response uses a data envelope. Errors use an error envelope:

~~~json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to perform this action."
  }
}
~~~

Common status codes are 400 invalid input, 401 missing or invalid session, 403 insufficient permission or disallowed email domain, 404 missing resource, 409 invalid state, path collision, self-review, or reviewer-coverage role change, 413 upload too large, 429 rate limit, 502 Hugging Face/upstream failure, 503 uploads paused by storage or reviewer-coverage policy, and 202 queued asynchronous operation.

### Implemented in the read-only release

| Method | Route | Access |
|---|---|---|
| GET | `/api/v1/health` | Public |
| GET | `/api/v1/public-config` | Public |
| POST | `/api/v1/auth/invitations` | Public, rate-limited |
| GET | `/api/v1/me` | Clerk session |
| GET | `/api/v1/files` | Clerk session |
| GET | `/api/v1/changelog` | Clerk session |
| GET | `/api/v1/links` | Clerk session |
| POST | `/api/v1/download-grants` | Clerk session |
| GET | `/api/v1/internal/refresh-tree` | Vercel Cron secret |

### Full target API route index

| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | /api/v1/auth/invitations | Public, rate-limited | Validate a sixseven.com email and ask Clerk to send an invitation |
| GET | /api/v1/me | Signed-in | Current profile and role |
| GET | /api/v1/me/contributions | Signed-in | List the current user's contributions |
| GET | /api/v1/me/contributions/{reviewId} | Owner, Moderator, or Admin | Read a contribution and its review status |
| GET | /api/v1/files | Signed-in | Browse the cached Hugging Face file tree and approved contribution mappings |
| GET | /api/v1/changelog | Signed-in | Read changelog entries |
| GET | /api/v1/links | Signed-in | Read curated links |
| POST | /api/v1/download-grants | Signed-in | Resolve an approved public path to its Hugging Face path and issue a short-lived download grant |
| POST | /api/v1/uploads | Signed-in | Create a contribution and issue a scoped upload grant |
| POST | /api/v1/uploads/{reviewId}/grant | Owner | Reissue a short-lived grant for an existing uploading row |
| DELETE | /api/v1/uploads/{reviewId} | Owner | Cancel an uploading contribution and queue cleanup of any staged object |
| POST | /api/v1/uploads/{reviewId}/complete | Owner | Verify the staged object, invalidate its upload grants in the Worker, and mark it ready for review |
| GET | /api/v1/mod/submissions | Moderator or Admin | List review queue entries |
| GET | /api/v1/mod/submissions/{reviewId} | Moderator or Admin | Read a submission for review |
| POST | /api/v1/mod/submissions/{reviewId}/download-grant | Moderator or Admin | Issue a URL grant for that staged file |
| POST | /api/v1/mod/submissions/{reviewId}/approve | Moderator or Admin | Approve and publish a contribution |
| POST | /api/v1/mod/submissions/{reviewId}/reject | Moderator or Admin | Reject a contribution |
| GET | /api/v1/admin/users | Admin | List users |
| PATCH | /api/v1/admin/users/{userId}/role | Admin | Change a user's role |
| DELETE | /api/v1/admin/users/{userId} | Admin | Delete a user unless that would remove the last Admin or leave fewer than two reviewers while uploads are enabled |
| GET | /api/v1/admin/settings/pending-review-expiry | Admin | Read the pending-review age limit |
| PUT | /api/v1/admin/settings/pending-review-expiry | Admin | Set the pending-review age limit, 1 to 365 days |
| GET | /api/v1/admin/storage-usage | Admin | Read the current usage value, source, observation time, and upload-pause state |
| GET | /api/v1/admin/purge-queue | Admin | List contribution and untracked Hugging Face objects requiring manual history cleanup |
| PUT | /api/v1/admin/storage-usage | Admin | Set a current manual Hugging Face storage reading when no supported automatic reading is available |
| POST | /api/v1/admin/purge-queue/{itemId}/resolve | Admin | Record an operator-verified manual history cleanup and clear its queue item |
| DELETE | /api/v1/admin/files?path={encodedPath} | Admin | Remove a published file from the current tree and mark history cleanup as manual until the purge gate passes |
| PATCH | /api/v1/admin/files?path={encodedPath} | Admin | Rename/move a published file |
| POST | /api/v1/internal/worker-events | Worker callback signature | Apply an idempotent result from a queued Hugging Face operation |
| POST | /api/v1/internal/maintenance/cleanup | Scheduled-job secret | Expire overdue uploads/reviews, reconcile a bounded batch of jobs, queue due purges, and refresh storage measurements |

GET /api/v1/files, GET /api/v1/changelog, and GET /api/v1/links are authenticated APIs and use `Cache-Control: no-store`. In the current read-only release, the file list comes from the private Hugging Face tree snapshot; PostgreSQL enrichment is deferred. Always exclude `pending/` paths directly from the returned tree. `/api/v1/links` reads `data/links.json` from the app repository; the current file is an empty array until curated links are added. Changelog content is read from the root `changelog.json`. Neither dataset is stored in PostgreSQL. No audit-event table or durable audit-log service is part of this release. Do not publish the private file listing as `files.json` or another static file in Vercel's public output.

Vercel calls the Worker `GET /internal/tree` with a timestamped service HMAC to fetch a paginated Hugging Face tree. Vercel caches the returned JSON snapshot and the daily `GET /api/v1/internal/refresh-tree` Cron replaces it. The Worker has no tree database and exposes no write, upload, or mutation routes in this release.

Vercel must not query Hugging Face itself for staged objects or storage usage, and it does not own the shared upload-pause state. Use these signed Worker routes instead:

- `POST /internal/objects/verify` checks an exact staged path against expected size and SHA-256, then returns the object identifier and its kind. Hugging Face does not store a MIME type; Vercel derives MIME from the extension allowlist, and the Worker checks that allowlist locally when serving. Vercel calls this route during upload completion; `pending/` is allowed because this is an authenticated service route.
- `GET /internal/config/reviewer-coverage` returns the cached count of active, verified Moderators/Admins, its availability, and freshness timestamp. Vercel reads this shared state before issuing an upload grant; it does not call Clerk for each upload.
- `PUT /internal/config/reviewer-coverage` updates the Durable Object's cached count after a complete in-app or hourly Clerk recount. An incomplete capped scan writes `available: false` and a reason so the old count cannot be mistaken for fresh coverage.
- `POST /internal/uploads/{reviewId}/complete` records a completed marker in Durable Object SQLite so upload grants for that review ID cannot write again.
- `GET /internal/storage/usage` returns the most recent storage reading and its source (`hub_api`, `manual`, or `unknown`). The Worker may use an automatic Hub API reading only after the prototype validates it; see [Storage retention and quota](operations.md#storage-retention-quota-and-cleanup).
- `GET /internal/uploads/admission` returns the shared `paused` flag and reason.
- `PUT /internal/uploads/admission` updates the `paused` flag and reason after Vercel's maintenance logic evaluates storage usage. The durable flag lives in the repository Durable Object's SQLite metadata, so all Worker instances and Vercel functions observe the same value. Both Vercel's upload-grant route and the Worker upload route check it; the Worker rejects a paused upload before consuming its request body.
- `PUT /internal/storage/usage` stores an Admin-entered reading and its observation time/source in Durable Object SQLite. Vercel rejects future timestamps; the Worker atomically rejects a timestamp older than the stored reading.
- `GET /internal/manual-purge-queue` returns app-initiated untracked deletions and unmatched Hugging Face tree tombstones that need an operator to inspect history. Successful rename source paths are excluded when the destination contains the same object ID. Durable Object records make the remaining items visible even when no contribution row exists.

The maintenance response's `storageUsedBytes` and `storageUsageSource` come from `GET /internal/storage/usage`; its `uploadsPaused` field comes from the Durable Object admission state after maintenance updates it. If Hugging Face usage is unknown or the latest reading is stale, maintenance pauses new upload reservations and tells an Admin to enter a current reading in the Admin page. The Admin action writes the reading through Vercel to `PUT /internal/storage/usage`, immediately recalculates admission, and updates the shared pause flag; the next hourly maintenance run rechecks it. This gives the pause a documented recovery path instead of relying on a Vercel instance's memory.

### Signup and invitations

Clerk is configured for **Invite-only** access. The sign-up page asks for an email address; Vercel accepts only the exact sixseven.com domain, case-insensitively, and then creates a Clerk invitation. The invite email proves the user controls that address. New users receive the user role.

Request:

~~~http
POST /api/v1/auth/invitations
Content-Type: application/json

{
  "email": "student@sixseven.com"
}
~~~

Accepted response (202):

~~~json
{
  "data": {
    "message": "If this address is eligible, check its inbox for an invitation."
  }
}
~~~

An address outside the allowed domain receives 403 with code EMAIL_DOMAIN_NOT_ALLOWED. Rate-limit this public route by both source IP and normalized target email address (lowercase, trimmed); apply both limits before calling Clerk, and return 429 with `Retry-After` when either is exceeded. Return the same generic 202 response for eligible addresses that are already invited or otherwise cannot be invited, so the endpoint does not reveal account state. Admin-issued invitations must use the same domain check and target-email throttle; avoid manually creating off-domain invitations in the Clerk dashboard.

Verify the Clerk session JWT on every authenticated Vercel request and read a minimal custom claim containing the verified primary email domain and role. Reject with 403 ACCOUNT_DOMAIN_NOT_ALLOWED unless the verified domain is exactly sixseven.com, case-insensitively. Clerk refreshes session tokens about every 60 seconds, so role/email changes can remain stale until refresh; force-refresh after role changes, revoke sessions after a primary-email change, and fetch the current Clerk user for high-risk admin changes that need immediate freshness. This avoids a Clerk Backend API lookup on every request while keeping the staleness window explicit. Keep custom claims small. [Clerk session token claims](https://clerk.com/docs/guides/sessions/customize-session-tokens).

### Current user and dashboard data

GET /api/v1/me has no request body:

~~~json
{
  "data": {
    "userId": "user_2abc123",
    "email": "student@sixseven.com",
    "displayName": "Example Student",
    "role": "user"
  }
}
~~~

GET /api/v1/me/contributions?limit=20&cursor= returns the caller's submissions. Each item includes its reviewId, filename, optional message, status, and timestamps:

~~~json
{
  "data": {
    "items": [
      {
        "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
        "filename": "lecture-notes.pdf",
        "message": "Notes for the spring course",
        "status": "pending_review",
        "createdAt": "2026-12-15T12:00:00Z",
        "reviewNote": null
      }
    ],
    "nextCursor": null
  }
}
~~~

### File list and content APIs

GET /api/v1/files accepts optional path, search, limit, and cursor query parameters. Vercel calls the signed Worker tree route, which queries the per-file SQLite rows, excludes the pending staging prefix, and returns the cached listing. Vercel does not hold a Hugging Face token or download file contents for this response.

`contentType` is derived from the filename extension using this allowlist (extension matching is case-insensitive). The client may submit a MIME type as a consistency check, but the server stores and serves the canonical value from this table. Reject unsupported extensions and mismatched MIME declarations with 400 `UNSUPPORTED_FILE_TYPE`. Do not trust Hugging Face tree metadata or the raw client header to choose the served MIME type.

| Allowed extension | Canonical content type |
|---|---|
| `.pdf` | `application/pdf` |
| `.doc` | `application/msword` |
| `.docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| `.xls` | `application/vnd.ms-excel` |
| `.xlsx` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| `.ppt` | `application/vnd.ms-powerpoint` |
| `.pptx` | `application/vnd.openxmlformats-officedocument.presentationml.presentation` |
| `.png` | `image/png` |
| `.jpg`, `.jpeg` | `image/jpeg` |
| `.gif` | `image/gif` |
| `.webp` | `image/webp` |

The response does not include `addedAt` for ordinary Hugging Face files because the tree API does not reliably supply a file creation timestamp. If a contribution timestamp is needed, Vercel can add PostgreSQL `created_at` for that contribution; otherwise omit it.
For a legacy file already in Hugging Face whose extension is outside the upload allowlist, return `application/octet-stream` and force attachment download. New uploads with unsupported extensions are rejected.

For a contribution-origin file, reviewId contains its contribution ticket ID. For a file that was already in Hugging Face, reviewId is null.

~~~json
{
  "data": {
    "degraded": false,
    "items": [
      {
        "name": "lecture-notes.pdf",
        "path": "Files/ME/lecture-notes.pdf",
        "type": "file",
        "sizeBytes": 1843200,
        "contentType": "application/pdf",
        "reviewId": null
      }
    ],
    "nextCursor": null
  }
}
~~~

GET /api/v1/changelog and GET /api/v1/links have no request body. Their responses use a data.items envelope. A link item looks like:

~~~json
{
  "data": {
    "items": [
      {
        "id": "link-01",
        "label": "Course resources",
        "url": "https://example.com/resources",
        "description": "Curated course material",
        "sortOrder": 10
      }
    ]
  }
}
~~~

The changelog uses the same envelope with version, date, and changes fields. Changelog content lives in version-controlled configuration; curated links live in `data/links.json` in the app's GitHub repository. Neither is stored in PostgreSQL. Static About page text may remain in the frontend: page guards control its display, not the confidentiality of built JavaScript or HTML.

### Downloads

The browser first requests a grant from Vercel. Vercel verifies the Clerk session, resolves the public file path against the published Hugging Face tree, and signs a short-lived `purpose: download` grant bound to the user, public path, Hugging Face path, GET method, and server-selected disposition. A published contribution has already been moved to published_path in Hugging Face, so listing and downloading it do not depend on PostgreSQL.

Request:

~~~http
POST /api/v1/download-grants
Authorization: Bearer <Clerk session token>
Content-Type: application/json

{
  "path": "Files/ME/lecture-notes.pdf"
}
~~~

Response:

~~~json
{
  "data": {
    "downloadUrl": "https://files.example.workers.dev/dl?file=Files%2FME%2Flecture-notes.pdf&grant=<short-lived-signed-grant>",
    "expiresAt": "2026-12-16T12:30:00Z"
  }
}
~~~

The download and moderator review grants expire after 30 minutes. The frontend uses `downloadUrl` as a normal link, so the browser handles download progress and Range-based resume without buffering the complete file in JavaScript. The grant is a bearer secret in the URL: anyone who obtains that URL can use it without signing in until it expires, like a temporary key. Redact it from logs, return `Referrer-Policy: no-referrer`, and use `Cache-Control: private, no-store`. A resumed download must still have a valid grant; after expiry, request a fresh grant from Vercel.

The Worker verifies that the URL's file value matches the signed public path and that `purpose` is `download`, then streams the signed Hugging Face path using its private token. Range requests are forwarded. The Worker always streams so it controls the final `Content-Disposition`, `X-Content-Type-Options`, and cache headers; it does not redirect to Hugging Face's CDN. The Worker does not connect to PostgreSQL.

Vercel chooses disposition from server-side file metadata; callers cannot request arbitrary inline rendering. Use attachment by default. Allow inline only for an explicit safe MIME allowlist such as application/pdf, and bind the choice into the grant. The Worker sets `Content-Disposition` itself, sanitizes the filename, and sends `X-Content-Type-Options: nosniff` plus `Content-Security-Policy: sandbox` on every final response, including partial-content responses.

Worker success is a file response (200 or 206), not a JSON envelope. Expected failures include 400 invalid path, 401 invalid/expired grant, 404 file not found, and 502 upstream failure.

### Moderator review download

POST /api/v1/mod/submissions/{reviewId}/download-grant requires Moderator or Admin. It only issues a grant while the row is pending_review, and the grant targets that row's staged hf_path. The signed grant has `purpose: review`, the reviewId, moderator Clerk user ID, exact staged path, GET method, and a 30-minute expiry. The Worker permits a `pending/` path only when the signature is valid and `purpose` is `review`; a normal `purpose: download` grant can never access staging. The response has the same `downloadUrl`/`expiresAt` shape as the regular download grant. It does not make the staged file appear in the user file browser.

### Contributions and uploads

The browser sends contribution metadata to Vercel first. Vercel creates a contribution row and returns a grant scoped to its reviewId. File bytes then go directly from the browser to the Cloudflare Worker, which writes them to a Hugging Face staging path such as `pending/{reviewId}/{safeFilename}`. The server sanitizes filenames and constructs the storage path; clients cannot choose an arbitrary Hugging Face path. PostgreSQL stores the reviewId-to-filename/Hugging-Face-path mapping, file metadata, status, and optional submitter message/note; it never stores the file bytes. Staged files are excluded from the public file list and normal download route; moderators can inspect them using the separate review-purpose grant.

The upload's filename extension must be in the file-type allowlist above. Vercel derives the canonical MIME type from that extension and requires any supplied `contentType` to match it exactly. The contribution row stores only the canonical type. The Worker repeats the extension/type check against the signed grant, and downloads set `Content-Type` from the same server-owned allowlist. A client cannot label an arbitrary file as a safe type to make it render inline.

Create an upload:

~~~http
POST /api/v1/uploads
Authorization: Bearer <Clerk session token>
Content-Type: application/json

{
  "filename": "lecture-notes.pdf",
  "targetPath": "Files/ME",
  "sizeBytes": 1843200,
  "contentType": "application/pdf",
  "sha256": "required-lowercase-hex-digest",
  "message": "Notes for the spring course"
}
~~~

sha256 is required and must be computed from the selected file before the upload grant is issued. message is optional, plain text, and limited to 2,000 characters. It is stored in the contribution row; the file bytes are not.

Initial upload admission controls are configurable: maximum file size **95,000,000 bytes** while the Worker PUT design is in use, no more than **5** active (`uploading`, `pending_review`, or `publishing`) submissions per user, no more than **10** new upload grants per user per rolling hour, and **500,000,000 bytes** of upload-grant size per user per day. Before creating a row or issuing a grant, Vercel checks the shared Worker admission route and rejects with 503 `UPLOADS_PAUSED` if paused. It reads the cached reviewer count from the Worker and returns 503 `REVIEW_COVERAGE_UNAVAILABLE` if the count is below two or older than two hours; it does not call Clerk on this request. Reserve the requested bytes when issuing each grant so incomplete uploads count against the daily cap. In one PostgreSQL transaction, acquire a transaction-scoped advisory lock keyed by Clerk user ID, check active count and reserved daily bytes, then insert the contribution row. This prevents parallel requests from exceeding those limits; no quota table is added. Count initial grants from contribution rows and enforce reissue-request throttling in the shared Durable Object. A reissued grant does not reserve the bytes again. The server also enforces the shared repository write budget described above. These are application safeguards, not Hugging Face limits.

Response:

~~~json
{
  "data": {
    "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
    "status": "uploading",
    "uploadUrl": "https://files.example.workers.dev/upload/2d46b385-6867-4ec5-9cec-8e4263156d0f",
    "uploadGrant": "<short-lived-upload-grant>",
    "expiresAt": "2026-12-16T12:30:00Z",
    "maxBytes": 95000000,
    "expectedSizeBytes": 1843200,
    "expectedSha256": "required-lowercase-hex-digest",
    "expectedContentType": "application/pdf",
    "hfPath": "pending/2d46b385-6867-4ec5-9cec-8e4263156d0f/lecture-notes.pdf"
  }
}
~~~

The upload grant lasts 30 minutes and binds `purpose: upload`, ownerClerkUserId, reviewId, exact hfPath, method PUT, expectedSizeBytes, expectedSha256, expectedContentType, expiry, and a unique grant ID. The client cannot supply or override hfPath. `expectedContentType` is the canonical value derived from the extension allowlist, not an untrusted client string.

If that grant expires before the upload starts or a queue budget response tells the browser to retry later, the owner can call `POST /api/v1/uploads/{reviewId}/grant` while the row remains uploading.

~~~http
POST /api/v1/uploads/2d46b385-6867-4ec5-9cec-8e4263156d0f/grant
Authorization: Bearer <Clerk session token>
~~~

The response contains a replacement `uploadGrant`, `uploadUrl`, and `expiresAt` for the same expected path, size, hash, and content type. It does not create another row or reserve the bytes again. Reissue attempts are rate-limited through the shared Durable Object.

If the user abandons or repeatedly fails the upload, they can call `DELETE /api/v1/uploads/{reviewId}` while the row is uploading. Vercel generates a UUID job ID and atomically changes the row to `cancelled`, sets `purge_state = queued` and `purge_after = now()`, and saves the ID, `job_type`, staged source path, and `job_started_at` before enqueueing a signed `cancel_upload` operation with that same ID. The Worker records a cancellation marker immediately, rejects later PUTs using that grant, and lets any in-flight write finish or abort before removing the staged path from the current tree. Until automated history purge is enabled, the terminal state is `manual_required`; the object's bytes still count against storage. This frees the user's active-submission slot.

~~~http
DELETE /api/v1/uploads/2d46b385-6867-4ec5-9cec-8e4263156d0f
Authorization: Bearer <Clerk session token>
~~~

Response (202 Accepted):

~~~json
{
  "data": {
    "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
    "status": "cancelled",
    "cleanupJobId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
~~~

The cancel endpoint only accepts rows still in `uploading`; after the complete endpoint advances a row to `pending_review`, it cannot be cancelled through this route.

Before sending the file, reserve a repository write slot with a bodyless request. The Worker checks the upload grant, shared pause state, and rolling-hour budget, then returns a five-minute slot token. If no slot is available, this request returns 429 with `Retry-After`; the browser has not sent the file body.

~~~http
POST /upload/2d46b385-6867-4ec5-9cec-8e4263156d0f/reserve
Authorization: Bearer <uploadGrant>
~~~

~~~json
{
  "data": {
    "uploadSlot": "<short-lived-slot-token>",
    "expiresAt": "2026-12-16T12:05:00Z"
  }
}
~~~

Upload the raw file bytes only after reserving a slot:

~~~http
PUT /upload/{reviewId}
Authorization: Bearer <uploadGrant>
X-Upload-Slot: <short-lived-slot-token>
Content-Type: application/pdf

<raw file bytes>
~~~

Worker success:

~~~json
{
  "data": {
    "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
    "status": "uploaded",
    "sizeBytes": 1843200,
    "sha256": "verified-lowercase-hex-digest",
    "contentType": "application/pdf",
    "hfPath": "pending/2d46b385-6867-4ec5-9cec-8e4263156d0f/lecture-notes.pdf",
    "upstreamObjectId": "<HF-LFS-or-Xet-object-id>",
    "upstreamObjectIdKind": "<identifier-kind-from-HF-metadata>",
    "receipt": "<Worker-signed-upload-receipt>"
  }
}
~~~

The Worker checks the request content type and byte count against the grant and consumes the matching reserved slot. The receipt is signed and bound to the same owner, reviewId, hfPath, size, SHA-256, and canonical content type, plus the upstream object ID, identifier kind, and completion time. It may claim the hash is verified only after Hugging Face confirms the same digest; echoing the browser-provided digest is not verification. The opaque upstream object ID is separate from SHA-256. After staging, the final upload commit enters the same serialized write queue as approval and cleanup commits.

The slot token's five-minute expiry is checked only when the PUT starts. A PUT that started with a valid token may continue after those five minutes; the Worker does not terminate a slow transfer because the token expired mid-request. The slot is a budget reservation, not the global repository write lease. The Worker releases it on a failed/aborted transfer, or converts it into a consumed hourly commit entry after a successful Hugging Face commit. If no PUT starts, the unused reservation can be released with `DELETE /upload/{reviewId}/reserve` or expires after five minutes; it then no longer counts against available budget. An in-flight reservation has a separate recovery timeout/heartbeat so a crashed request does not reserve budget forever.

Before touching the upload body, `PUT /upload/{reviewId}` verifies the grant and that the slot was valid when the PUT began, then checks the cancellation marker, completed marker, and shared pause flag from Durable Object state. This ordering must happen before any body access, including `request.body.getReader()`, `request.arrayBuffer()`, `request.formData()`, or forwarding the request to Hugging Face. If uploads are paused, it returns 503 `UPLOADS_PAUSED`; if the slot is invalid or expired before PUT begins, it returns 409 `UPLOAD_SLOT_REQUIRED`; if the upload was cancelled or completed, it returns 409 `UPLOAD_CANCELLED` or `UPLOAD_ALREADY_COMPLETED`. If the commit budget is exhausted before a slot can be reserved, the preceding bodyless reserve request returns 429 with `Retry-After`. The browser does not send the large file until reserve succeeds. No bytes are accepted as a completed upload until the Worker has committed them and returned a receipt.

After the browser body has been received and the staged object is ready for its final Hugging Face commit, the Worker claims the repository write lease. The lease is not held while the browser uploads bytes. It has a short configurable TTL (initially 30 seconds), is renewed only while a commit operation is active, and is released in `finally` on success or failure. If the Worker crashes, the lease expires; the next queue runner first checks the repository revision and target path before retrying. A pending slot reservation is separately released or expires and is not itself a lock on repository writes.

Reserve response when the write budget is full:

~~~http
HTTP/1.1 429 Too Many Requests
Retry-After: 120
Content-Type: application/json
~~~

~~~json
{
  "error": {
    "code": "HF_WRITE_QUEUE_FULL",
    "message": "The upload queue is busy. Retry after the indicated delay."
  }
}
~~~

Complete the upload so it appears in the moderator queue. The request body is optional; omitting it lets the owner resume completion after a page refresh or lost receipt:

~~~http
POST /api/v1/uploads/2d46b385-6867-4ec5-9cec-8e4263156d0f/complete
Authorization: Bearer <Clerk session token>
~~~

The browser may include the signed receipt if it still has it:

~~~json
{ "receipt": "<Worker-signed-upload-receipt>" }
~~~

Response:

~~~json
{
  "data": {
    "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
    "status": "pending_review"
  }
}
~~~

The complete endpoint authenticates the Clerk owner and loads the row's server-stored expected path, size, SHA-256, and canonical content type. It calls `POST /internal/objects/verify` even when no receipt is supplied, so a staged object can be recovered after the browser closed between a successful PUT and completion. The Worker verifies path, size, and SHA-256 and returns the repository's object ID and its kind; Hugging Face does not store MIME type, so Vercel derives that value from the validated extension allowlist. If a receipt is present, Vercel additionally verifies its signature and checks its owner, review ID, paths, size, SHA-256, canonical content type, object ID, and object ID kind against the server-stored expectations and Worker result. A matching Worker verification is sufficient without a receipt. Before changing the row, Vercel calls `POST /internal/uploads/{reviewId}/complete`; the Worker records an idempotent completed marker in Durable Object SQLite. If a PUT is still in progress, the Worker returns 409 `UPLOAD_IN_PROGRESS`, and Vercel leaves the row `uploading` so the owner can retry completion after the transfer settles. After the marker succeeds, Vercel stores both `hf_object_id` and `hf_object_id_kind`, then changes the row to `pending_review` only with `WHERE review_id = $1 AND owner_clerk_user_id = $2 AND status = 'uploading'`, sets `pending_review_at = now()`, clears `purge_after`, and sets `purge_state = 'none'`. The marker call must succeed before this transaction, closing the window in which a still-valid upload grant could overwrite the staged object during review. If the DB update fails, retrying completion is safe: verification and the Worker marker are idempotent. If the row is already `pending_review`, return that state idempotently. A missing or mismatched staged object returns 409 and leaves the row `uploading` so the owner can retry, re-upload, or cancel.

After a page refresh, the upload page lists the owner's `uploading` rows and offers a **Verify and finish** action that calls `complete` without a receipt. If the prior PUT succeeded, the Worker confirms the staged object and the contribution enters review. If the PUT did not finish, verification reports the object missing or mismatched; the user can retry the upload with a new grant or cancel it. Do not automatically expire a row merely because the tab closed before sending `complete`.

Cloudflare Free limits an incoming request body to **100 MB**. The application cap of 95,000,000 bytes stays below that platform limit for the single-request Worker PUT flow. Larger uploads need a separately designed multipart/chunked flow or a browser-to-Hugging-Face temporary upload flow; do not send large file bodies through Vercel. See [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/).

**Upload prototype gate:** Do not implement this relay as the assumed final design until a prototype proves the Hugging Face LFS/Xet upload, digest verification, and commit flow. The Worker must stream bytes without hashing or re-encoding them: Workers Free has a 10 ms default CPU budget and 128 MB memory limit, so CPU hashing or whole-file buffering there is not a viable large-file plan. Browser hashing must be incremental (for example, in a Web Worker); do not read a multi-gigabyte file into one ArrayBuffer. Prototype direct browser upload to a short-lived Hugging Face presigned URL as well, since that may avoid the Worker request-body cap. If direct upload is selected, replace the Worker PUT contract with an upload-session/complete contract and keep the HF token off the browser. [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

### Moderation

GET /api/v1/mod/submissions?status=pending_review&limit=20&cursor= returns:

~~~json
{
  "data": {
    "items": [
      {
        "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
        "ownerUserId": "user_2abc123",
        "filename": "lecture-notes.pdf",
        "targetPath": "Files/ME",
        "sizeBytes": 1843200,
        "status": "pending_review",
        "createdAt": "2026-12-15T12:00:00Z"
      }
    ],
    "nextCursor": null
  }
}
~~~

GET /api/v1/mod/submissions/{reviewId} returns the contribution row and its review fields. Before making a decision, a moderator can request a staged-file grant with POST /api/v1/mod/submissions/{reviewId}/download-grant. It returns the same signed downloadUrl shape as the regular download endpoint, but only while the contribution is pending_review.

Every moderation decision requires the reviewer to differ from `owner_clerk_user_id`; this applies to Moderators and Admins. The database constraint enforces it as well as the API. The decision update includes `review_id`, `status = 'pending_review'`, and `owner_clerk_user_id <> reviewer_clerk_user_id` in its predicate. Approval changes the row to `publishing`; rejection atomically changes it to `rejected` and records `reviewer_clerk_user_id` and `reviewed_at`. If the update returns no row, respond 409 `DECISION_ALREADY_MADE` (or 403 `SELF_REVIEW_NOT_ALLOWED` when the caller owns the submission). This prevents two moderators deciding the same submission and prevents self-review. An approved row is finalized only with a non-null `published_path`, `reviewer_clerk_user_id`, and `reviewed_at`.

For approval, Vercel derives the destination from the validated target folder and filename, checks the shared Hugging Face tree and the unique `published_path` constraint, and generates a UUID job ID. In one PostgreSQL transaction it changes `pending_review` to `publishing`, stores that job ID, `job_type`, source/destination paths, and `job_started_at`, and sets `published_path`, `reviewer_clerk_user_id`, and `review_note`. It then enqueues the operation with the same ID as both `jobId` and `operationId`; the Worker returns that ID unchanged and never creates it. The Worker uses its Hugging Face write token to move the object from `hf_path` under `pending/` to `published_path`. The API returns 202 with status `publishing` and the already-stored job ID; the frontend can poll the contribution endpoint. The Worker reports completion to the signed worker-events route. Vercel finalizes the row as `approved` only after Hugging Face confirms the commit, sets `reviewed_at`, and clears the current job fields. On a definitive failure, return the row to `pending_review` and clear `published_path`, `reviewer_clerk_user_id`, `review_note`, and current job fields; transient failures stay in the queue for retry.

The final HF commit checks the current parent revision and rejects path collisions with any existing Hugging Face path. Vercel checks both the cached HF tree and the unique published_path constraint first; the parent-revision check closes the race between that check and the commit. Return 409 PATH_COLLISION on conflict. A successful publish makes the file visible from the HF tree even if the contribution database is temporarily unavailable.

Approval request:

~~~http
POST /api/v1/mod/submissions/{reviewId}/approve
Authorization: Bearer <Clerk session token>
Content-Type: application/json

{
  "note": "Verified and ready to publish"
}
~~~

Approval response (202 Accepted while the queue is processing):

~~~json
{
  "data": {
    "reviewId": "2d46b385-6867-4ec5-9cec-8e4263156d0f",
    "status": "publishing",
    "jobId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
~~~

Rejection uses POST /api/v1/mod/submissions/{reviewId}/reject with:

~~~json
{
  "reason": "The file is unreadable; please upload a clearer copy."
}
~~~

It returns the contribution with status rejected and the recorded reason, and sets reviewer_clerk_user_id, reviewed_at, purge_after to seven days from rejection, and purge_state to scheduled. Rejected files stay private and unavailable to downloads during that retention period. At expiry, the Worker removes the staged path from the current tree; until the automated history-purge gate passes, the row becomes `manual_required` and its old bytes remain counted against storage.

### Administration

GET /api/v1/admin/users?role=user&limit=50&cursor= returns user IDs, verified email addresses, display names, roles, and creation times. It never returns Clerk secrets.

`GET /api/v1/admin/storage-usage` reads the current value from `GET /internal/storage/usage` and the pause state, last successful maintenance time, and backlog flag from `GET /internal/uploads/admission`. It returns `{ "data": { "storageUsedBytes": 42949672960, "source": "manual", "observedAt": "2026-12-16T10:30:00Z", "stale": false, "uploadsPaused": false, "pauseReason": null, "lastMaintenanceAt": "2026-12-16T11:00:08Z", "maintenanceBacklogPending": false } }`. For no known value, `storageUsedBytes` and `observedAt` are null, `source` is `unknown`, and `uploadsPaused` is true until an Admin enters a current reading.

Change a role with PATCH /api/v1/admin/users/{userId}/role:

~~~json
{
  "role": "moderator"
}
~~~

Response:

~~~json
{
  "data": {
    "userId": "user_2abc123",
    "role": "moderator",
    "updatedAt": "2026-12-15T13:00:00Z"
  }
}
~~~

The admin user list and role update use Clerk's Backend API, not PostgreSQL. Allowed role values are user, moderator, and admin. The backend updates Clerk public metadata. Before demoting or deleting a Moderator/Admin, check that the result leaves at least two reviewers while submissions are enabled and at least one Admin. Current Clerk `searchUsers()` can filter by public metadata role; use it for the Moderator and Admin recounts, requiring `@clerk/backend` 3.32.0 or later. If metadata search is unavailable in the deployed SDK/API, page through the full user list and inspect metadata locally. Cap either scan at `REVIEWER_RECOUNT_MAX_USERS` (initially 1,000 candidates total). If the scan is incomplete, do not trust a partial count: mark reviewer coverage unavailable, show the Admin banner, block new grants, and reject role changes/deletions whose safety cannot be established. Clerk search is eventually consistent; an in-app change triggers an immediate recount, and hourly maintenance reconciles dashboard-side changes. Operational logs belong in Vercel/Clerk observability, not the contribution database. [Clerk `searchUsers()`](https://clerk.com/docs/reference/backend/user/search-users) · [Clerk metadata filters](https://clerk.com/docs/reference/backend/types/backend-user-search-metadata-filter).

The Admin page's **Pending review expiry** setting uses `GET /api/v1/admin/settings/pending-review-expiry` and `PUT /api/v1/admin/settings/pending-review-expiry`. It defaults to 30 days and accepts integer values from 1 through 365. Example request: `{ "days": 30 }`. The response is `{ "data": { "days": 30, "updatedAt": "2026-12-16T12:00:00Z" } }`. Vercel stores the setting in the Worker's Durable Object through the signed internal config route; PostgreSQL remains limited to contribution/review records. The next maintenance batch applies the new limit to rows currently in `pending_review`.

~~~http
PUT /api/v1/admin/settings/pending-review-expiry
Authorization: Bearer <Clerk session token>
Content-Type: application/json

{ "days": 30 }
~~~

~~~json
{
  "data": {
    "days": 30,
    "updatedAt": "2026-12-16T12:00:00Z"
  }
}
~~~

### Manual cleanup queue

The Admin page has a Manual cleanup section backed by `GET /api/v1/admin/purge-queue?limit=50&cursor=`. Vercel combines contribution rows whose `purge_state` is `manual_required` with records from the Worker's `GET /internal/manual-purge-queue`. The Worker queue includes app-initiated deletions that had no PostgreSQL contribution row and unmatched tombstones discovered when a refreshed Hugging Face tree no longer contains a previously cached object. For a rename, the Worker stores the job's source, destination, and original object ID; if the source disappears and that same object ID appears at the destination, it does not create a cleanup item. A missing or mismatched destination remains a cleanup candidate. The Durable Object keeps these records even when no database row can represent them.

~~~json
{
  "data": {
    "items": [
      {
        "id": "worker-job:550e8400-e29b-41d4-a716-446655440001",
        "kind": "untracked_hf_object",
        "reviewId": null,
        "jobId": "550e8400-e29b-41d4-a716-446655440001",
        "path": "Files/ME/old-notes.pdf",
        "objectId": "<HF-LFS-or-Xet-object-id>",
        "objectIdKind": "<identifier-kind-from-HF-metadata>",
        "status": "manual_required",
        "reason": "Current-tree deletion completed; history purge is not enabled",
        "since": "2026-12-16T10:30:00Z"
      }
    ],
    "nextCursor": null
  }
}
~~~

This view identifies work for a maintainer; it does not run an unsafe history rewrite from the browser. After a verified manual purge, the restricted maintenance procedure updates the related contribution state where present and marks the Durable Object cleanup item resolved. A `retained_shared` object stays visible until references are gone and cleanup is safe.

To close a queue item after the operator has completed the Hugging Face history rewrite and verified the current tree and remaining references, an Admin submits `POST /api/v1/admin/purge-queue/{itemId}/resolve` with `{ "verifiedAt": "2026-12-16T10:30:00Z", "note": "History rewrite completed; approved references checked" }`. Vercel records the contribution purge state as `purged` where a contribution row exists, then calls the signed Worker resolve route so untracked records are also cleared. This endpoint is an operator attestation; it does not itself rewrite or inspect Hugging Face history. It is exposed only in the Admin page, never to a regular user or Moderator.

Create the first Admin manually in the Clerk Dashboard after verifying the person's sixseven.com account. Set that Clerk user's server-managed public metadata role to `admin`, then set `BOOTSTRAP_ADMIN_USER_ID` to their Clerk ID. Next, use the Admin role-management page to promote a second trusted sixseven.com user to Moderator or Admin. Keep uploads disabled until both reviewer accounts are active. Do not provide a public bootstrap endpoint. Before any role demotion or user deletion, check the current Clerk reviewer and Admin counts; return 409 `LAST_ADMIN` if it would leave no Admin, and 409 `LAST_REVIEWER_COVERAGE` if it would leave fewer than two reviewers while uploads are enabled. The bootstrap ID cannot be demoted or deleted until a replacement Admin exists and the bootstrap setting has been moved.

Delete a published path with `DELETE /api/v1/admin/files?path={encodedPath}`. It queues current-tree removal and returns 202. Until the automated purge prototype is cleared, history purge remains a manual maintenance task:

~~~json
{
  "data": {
    "jobId": "550e8400-e29b-41d4-a716-446655440001",
    "status": "queued",
    "path": "Files/ME/old-notes.pdf",
    "historyPurge": "manual_required",
    "storageReclaimed": false
  }
}
~~~

Rename or move a published path with `PATCH /api/v1/admin/files?path={encodedPath}`:

~~~http
PATCH /api/v1/admin/files?path=Files%2FME%2Fold-notes.pdf
Authorization: Bearer <Clerk session token>
Content-Type: application/json

{
  "newPath": "Files/ME/lecture-notes.pdf"
}
~~~

It returns 202 with `jobId`, `status: queued`, `oldPath`, and `newPath`. Both operations reject `pending/` paths and traversal segments. Rename checks the shared tree and the latest Hugging Face parent revision; a destination already in the repository returns 409 `PATH_COLLISION`. For a contribution rename, Vercel generates the job UUID, saves it with `job_type`, `job_started_at`, `job_source_path`, and `job_destination_path` before enqueue, and resends that same request ID if needed. After success, update both `hf_path` and `published_path` to `newPath`, then clear the job fields. After every successful rename, the Worker rebuilds the shared tree before notifying Vercel. For a contribution delete, first mark the row `deleting` and persist a Vercel-generated `job_id`, `job_type`, source path, and `job_started_at`; after current-tree removal, mark it `deleted`, move `published_path` to `former_published_path`, clear `published_path`, preserve the review decision metadata, and set `purge_state = manual_required` until history cleanup is confirmed. Store the requesting Admin and timestamp in `deleted_by_clerk_user_id` and `deleted_at`. For files with no contribution row, Vercel still supplies a stable job ID and the Durable Object stores that job as soon as it accepts the request. A callback or job poll clears the current job fields only after Vercel applies that result; automated purge failures remain visible and bytes continue to count against storage.

Links and changelog entries are version-controlled configuration returned by their authenticated read APIs. This specification does not define database-backed link editing or an audit table.
