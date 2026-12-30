# Operations and configuration

## Storage retention, quota, and cleanup

Hugging Face Free private storage is documented as **100 GB per free user or organization account**. The account's usage includes prior versions still reachable in repository history; deleting a path in a new commit only removes it from the latest revision. The app therefore treats a normal delete commit as making a file unavailable, not as reclaiming storage. See [Hugging Face storage limits](https://huggingface.co/docs/hub/main/storage-limits) and [removing files from repository history](https://huggingface.co/docs/hub/main/security-removing-sensitive-data).

Use a dedicated Hugging Face user or organization for this library, with no unrelated private repositories, so repository usage is a useful proxy for the account quota. If the account is shared, the quota check must include all account storage; a single repository's size is not enough. Hugging Face's docs describe the account Storage Usage page, and the official `hf repos ls` command can return repository storage information in JSON, but the docs do not define a stable direct HTTP storage endpoint for this Worker to call. Prototype whether a supported Hub API can provide the authoritative account-level number before enabling automatic readings. [Storage limits and usage page](https://huggingface.co/docs/hub/storage-limits) · [`hf repos ls` CLI reference](https://huggingface.co/docs/huggingface_hub/main/guides/cli).

The fallback is an Admin-entered reading. The Admin page shows the source and age of the current value and provides `PUT /api/v1/admin/storage-usage`. A reading's freshness window shrinks as projected usage approaches the 80 GB warning threshold. Use these initial rules, where projected usage includes the last measured usage plus active upload reservations not yet represented by that reading:

| Projected storage | Reading stays fresh for |
|---|---:|
| Below 60 GB | 7 days |
| 60 GB to below 80 GB | 24 hours |
| 80 GB to below 90 GB | 6 hours |
| 90 GB or more | Pause uploads immediately |

When a reading exceeds its window, mark it stale, pause new upload reservations, and show a persistent Admin page banner that links to the storage-reading form. An unknown reading also pauses uploads. A fresh install, a new Durable Object namespace, or reset/loss of its state starts with `paused = true` and reason `STORAGE_USAGE_REQUIRED`; Admin enters the first reading to enable uploads if the measured value and reviewer coverage permit it. A normal code redeploy that preserves the Durable Object state does not reset the reading. This is a fail-closed startup rule: without a baseline, the app cannot tell whether it is already close to the storage limit. Submitting a fresh reading persists it through the Worker in Durable Object SQLite; the Vercel handler immediately reevaluates the 80 GB warning and 90 GB pause thresholds and updates the shared admission state, without waiting for the next hourly run. The shared pause flag is stored in Durable Object SQLite, not in a Vercel function's memory.

Admin storage-reading request:

~~~http
PUT /api/v1/admin/storage-usage
Authorization: Bearer <Clerk session token>
Content-Type: application/json

{
  "storageUsedBytes": 42949672960,
  "observedAt": "2026-12-16T10:30:00Z",
  "sourceNote": "HF Settings > Storage Usage"
}
~~~

Response:

~~~json
{
  "data": {
    "storageUsedBytes": 42949672960,
    "source": "manual",
    "observedAt": "2026-12-16T10:30:00Z",
    "uploadsPaused": false
  }
}
~~~

Vercel validates the Admin session, non-negative integer byte count, a valid ISO timestamp, and that `observedAt` is not in the future. It then calls the signed Worker `PUT /internal/storage/usage`. The Durable Object atomically compares the new timestamp with the stored reading and rejects an older reading with 409 `STORAGE_READING_OUTDATED`; Vercel rejects a future timestamp with 400 `STORAGE_READING_FUTURE`. Equal timestamps are accepted only as an idempotent repeat with the same byte count. The Durable Object stores the latest reading, source, observation time, and optional source note. The browser never writes Worker state directly.

Use these initial retention rules:

| Case | Policy |
|---|---|
| Short-lived grants | Download and moderator review grants expire after 30 minutes; upload grants also expire after 30 minutes. An expired grant cannot be used for a new request; the signed-in user can request a fresh grant while the resource remains eligible. |
| Upload never completed | At 24 hours, change the `uploading` row to `expired` and remove the staged path from the current Hugging Face tree. Until automated history purge is enabled, set `purge_state = manual_required`. The hourly sweep targets current-tree cleanup within roughly 25 hours of grant creation; retries or upstream outages can extend that. |
| Pending review exceeded its age limit | After the Admin-configured number of days (default 30, allowed range 1–365) from `pending_review_at`, change the row to `expired`, free its active-submission slot, and queue current-tree removal immediately. This is an automatic expiry, not a reviewer decision; it has no reviewer ID or review decision. |
| Rejected submission | Keep the staged file for 7 days so the submitter can see the decision; then remove its path from the current tree. Until automated history purge passes the prototype gate, set `purge_state = manual_required`. It remains private and cannot be downloaded through the app during retention. |
| Admin deletes a published file | Remove it from the current tree promptly, keep its contribution decision metadata in PostgreSQL, and set `purge_state = manual_required` until history cleanup is confirmed. |
| Purge fails | Set `purge_state = manual_required`, show a banner on the Admin page with a link to the Manual cleanup queue, and count the bytes as still occupying quota. Never mark it purged based only on a current-tree delete commit. |

The cleanup job sends due expired, cancelled, and rejected rows through the repository's serialized Worker queue to remove their paths from the current tree. **Every user-submitted binary must be stored as an HF large-file/LFS/Xet object, including small uploads**, so it can later be permanently purged by object identity rather than relying on a visible-path delete. Before any history purge, compare the pair `(hf_object_id_kind, hf_object_id)` against all current Hugging Face paths/refs and every contribution row. Treat SHA-256 as an object identity only for formats where the prototype confirms that relationship; never assume an Xet identifier equals the browser SHA-256. If identifier kind is unknown or cannot be compared safely, do not globally delete the object automatically; leave it for manual review. Any pending, uploading, pending-review, publishing, approved, deleting, or not-yet-expired rejected row using that same proven object identity blocks global object deletion. If any non-purge-eligible contribution or live file shares the object, remove only the candidate's current staged path when safe, set `purge_state = retained_shared`, and do not claim the object storage was reclaimed. The hourly cleanup pass rechecks `retained_shared` objects; when their final live or retention-bound reference is gone, it queues history purge if automation is enabled or leaves the row `manual_required` otherwise. A successful history purge marks every eligible contribution row with that object identity purged, including earlier `retained_shared` rows. If all references are purge-eligible and no live path remains, batch eligible paths and permanently delete the object with history rewrite. Hugging Face identifies LFS objects by SHA-256 and documents that one object may be referenced by multiple paths, so the candidate path alone is not a safe deletion key. [Hugging Face LFS object reference](https://huggingface.co/docs/huggingface_hub/main/package_reference/hf_api) · [History rewrite guidance](https://huggingface.co/docs/hub/main/security-removing-sensitive-data).

The upload prototype must prove that every file, including the smallest allowed upload, uses the large-file path and that permanent purge can be invoked from the Worker’s JavaScript runtime using Hugging Face’s HTTP API. It must record which exact identifier and identifier kind Hugging Face's tree API returns for LFS- and Xet-backed files; verify whether the value is the content SHA-256 or a distinct opaque ID. Rename suppression, shared-object detection, and history purge must use the recorded identity semantics and must not equate Xet IDs with SHA-256 by assumption. The cited `permanently_delete_lfs_files(..., rewrite_history=True)` is a Python-library method, not Worker code. Test in a disposable repository with the same bytes at a rejected staged path and an approved path; after cleanup, the approved path must still download. Until that passes, keep `HF_AUTO_PURGE_ENABLED=false`: automated history-purge jobs return 503 `AUTO_PURGE_DISABLED`, but current-tree deletions can ship. A maintainer performs history cleanup manually in a maintenance window after draining and pausing repository writes, checking all object references, and following Hugging Face's history-removal guidance. Keep each row at `manual_required` and count its bytes as stored until the operator verifies cleanup and reconciles quota; then a restricted maintenance script clears `purge_after`, sets `purge_state = purged`, and sets `purged_at`. Permanent deletion is irreversible.

For pre-existing ordinary Git blobs, a delete commit is insufficient to reclaim old versions. Remove the object from every applicable branch/tag ref; Hugging Face documents `git filter-repo` plus force-push or `super_squash_history` for this. Squashing is repo-wide per branch, irreversible, and removes commit history, so batch such legacy-file cleanups into a scheduled maintenance operation rather than rewriting history for every deletion. Preserve the latest published tree, remove unused refs where applicable, and verify current paths after the rewrite. Report storage as unreclaimed until the rewrite and quota reconciliation succeed. The app keeps review metadata in PostgreSQL, but this operation still changes the repository's commit history.

Before accepting an upload, compare Hugging Face's account storage usage plus conservative reservations for active uploads and unpurged staged files against an application threshold. Show a persistent banner on the Admin page at **80 GB** and pause new upload grants at **90 GB** until cleanup is confirmed; these are app-selected guardrails that leave room below the 100 GB account quota. The same Admin page shows a banner when storage is unknown/stale, manual purge work exists, or a maintenance backlog remains after its follow-up burst, and links to the relevant setting or cleanup queue. There is no email notification path at launch. Do not estimate free space only by summing current-tree file sizes, because retained versions also count. History cleanup may take time to appear in quota usage; for example, Hugging Face says the quota effect of `super_squash_history` can take up to 36 hours. [Quota reconciliation guidance](https://huggingface.co/docs/hub/main/storage-limits).

## Environment variables and secrets

| Variable | Location | Secret? | Purpose |
|---|---|---:|---|
| CLERK_PUBLISHABLE_KEY | Vercel frontend build config | No | Browser-safe Clerk key; expose it using the selected frontend bundler's public environment mechanism |
| CLERK_SECRET_KEY | Vercel server functions | **Yes** | Clerk Backend API credential for user lookup, invitations, and role updates; distinct from the JWT public key |
| CLERK_JWT_KEY | Vercel server functions | No | PEM public key for local Clerk session-token signature verification |
| CLERK_AUTHORIZED_PARTIES | Vercel server functions | No | Comma-separated frontend origins allowed to send Clerk session tokens |
| DATABASE_URL | Vercel server functions | **Yes** | Connects to Aiven PostgreSQL |
| WORKER_BASE_URL | Vercel server functions | No | Cloudflare Worker base URL used in issued grants |
| GRANT_HMAC_SECRET | Vercel and Cloudflare Worker | **Yes** | Signs and verifies browser download/upload grants and upload receipts |
| WORKER_SERVICE_HMAC_SECRET | Vercel and Cloudflare Worker | **Yes** | Signs Vercel-to-Worker internal job and tree-cache requests |
| WORKER_CALLBACK_HMAC_SECRET | Cloudflare Worker and Vercel | **Yes** | Signs Worker-to-Vercel job callbacks |
| VERCEL_API_BASE_URL | Cloudflare Worker configuration | No | Base URL for signed worker-event callbacks |
| ALLOWED_SIGNUP_DOMAIN | Vercel server functions | No | Exact allowed email domain: sixseven.com |
| HF_READ_TOKEN | Cloudflare Worker secret | **Yes** | Read-only access to refresh the private repository tree and stream files from Hugging Face |
| HF_WRITE_TOKEN | Cloudflare Worker secret | **Yes** | Upload, publish, rename, delete, and permanently purge repository objects |
| HF_DATASET_REPO_ID | Cloudflare Worker configuration | No | Private Hugging Face dataset repository ID |
| ALLOWED_ORIGIN | Cloudflare Worker configuration | No | Production Vercel origin allowed by Worker CORS |
| HF_WRITE_BUDGET_PER_HOUR | Cloudflare Worker configuration | No | Initial shared commit budget: 128 per rolling hour |
| HF_WRITE_LEASE_TTL_SECONDS | Cloudflare Worker configuration | No | Commit-only repository lease TTL; initial value 30 seconds, renewed during an active commit |
| HF_AUTO_PURGE_ENABLED | Cloudflare Worker configuration | No | Keep false until the history-aware purge prototype passes; current-tree delete jobs remain enabled |
| MAX_UPLOAD_BYTES_PER_USER_PER_DAY | Vercel server config | No | Initial per-user admission limit: 500,000,000 bytes/day |
| MAX_UPLOAD_BYTES | Vercel and Worker configuration | No | Initial per-file cap: 95,000,000 bytes while using one Worker PUT request |
| MAX_ACTIVE_UPLOADS_PER_USER | Vercel server config | No | Initial cap: 5 active submissions |
| MAX_UPLOAD_GRANTS_PER_USER_PER_HOUR | Vercel server config | No | Initial cap: 10 new upload grants per rolling hour |
| HF_STORAGE_WARN_BYTES | Vercel maintenance config | No | Admin page banner threshold: 80 GB of account storage |
| HF_STORAGE_PAUSE_BYTES | Vercel maintenance config | No | Stop issuing upload grants at 90 GB until cleanup is confirmed |
| FILE_TREE_RECONCILE_INTERVAL_SECONDS | Cloudflare Worker config | No | Tree and cleanup reconciliation interval; default 3600 seconds (Cron Trigger: `0 * * * *` UTC) |
| BOOTSTRAP_ADMIN_USER_ID | Vercel server config | No | Clerk user ID of the protected initial Admin |
| MAINTENANCE_SECRET | Vercel and Cloudflare Worker secrets; optional GitHub backup secret | **Yes** | Authenticates the scheduled cleanup endpoint |
| MAINTENANCE_MAX_ITEMS_PER_RUN | Vercel server config | No | Maximum due rows/jobs handled by one cleanup invocation; default 10 |
| MAINTENANCE_MAX_CONSECUTIVE_RUNS | Cloudflare Worker config | No | Maximum cleanup invocations in one hourly burst, including Cron start; default 5 |
| MAINTENANCE_FOLLOWUP_DELAY_SECONDS | Cloudflare Worker config | No | Durable Object alarm delay between follow-up maintenance runs; default 60 seconds |
| REVIEWER_RECOUNT_MAX_USERS | Vercel server config | No | Maximum Clerk user candidates inspected in one reviewer recount, across role filters; initial 1,000. Incomplete scans never save partial counts. |
| DEFAULT_PENDING_REVIEW_EXPIRY_DAYS | Cloudflare Worker config | No | Initial pending-review expiry setting, default 30 days; Admin override is stored in Durable Object SQLite |

The current `app.py` uses `clerk-backend-api>=6.0.1,<7` and calls `authenticate_request()` with `secret_key`, `jwt_key`, `authorized_parties`, and `accepts_token=["session_token"]`. `CLERK_SECRET_KEY` authorizes Clerk Backend API operations such as invitations; `CLERK_JWT_KEY` is the PEM public key used to verify session-token signatures. They are separate values. The app checks the verified primary email domain against `ALLOWED_SIGNUP_DOMAIN` and reads the role from session claims. The SDK usage is documented by Clerk's [Python authentication guide](https://clerk.com/articles/how-to-add-authentication-to-a-python-backend); live credentials and claims still need the preview smoke check.

Do not put CLERK_SECRET_KEY, DATABASE_URL, HF_READ_TOKEN, HF_WRITE_TOKEN, GRANT_HMAC_SECRET, WORKER_SERVICE_HMAC_SECRET, WORKER_CALLBACK_HMAC_SECRET, or MAINTENANCE_SECRET in frontend environment variables or committed source.

## Migration notes

The target design replaces the legacy static frontend, public-root file manifest, and Supabase Auth/file function used by the source project. The current repository is a small API and Worker prototype. During the broader migration:

1. Move frontend hosting and JSON APIs to Vercel.
2. Move authentication to Clerk Invite-only access and enforce the domain rule in the invitation API.
3. Use PostgreSQL only for contribution and review metadata; have the authenticated file-list API read repository-tree metadata from Hugging Face.
4. Move file delivery and staging uploads to the Cloudflare Worker.
5. Remove private file metadata from public static output after the authenticated API is live.
6. Keep Hugging Face tokens only in server-side secrets.

Do not treat an API in this specification as deployed until its implementation, authorization checks, and deployment configuration exist.
