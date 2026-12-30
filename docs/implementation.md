# FileVault first migration plan

## Implementation status

The first read-only implementation is now in the repository. `app.py` is the Vercel FastAPI entry point, `worker/src/index.js` is the Cloudflare Worker, and `src/clerk-auth.js` plus `src/auth-guard.js` connect the static pages to Clerk and the protected API. This is source code only: it has not been deployed or exercised against the private Hugging Face repository or Clerk application.

The tree is kept as JSON data in Vercel Runtime Cache, not as a deployed static JSON file. Vercel deployments have a read-only filesystem at runtime, so a scheduled function cannot rewrite a file inside the deployed site. The daily Vercel Cron calls `/api/v1/internal/refresh-tree`, which asks the Worker for a fresh Hugging Face tree and replaces the cached JSON snapshot. Normal listing/download-grant requests use that snapshot. A cold or failed cache fetches the tree from the Worker.

## Goal and scope

This first release moves the read-only FileVault experience to the new services:

- GitHub Pages becomes Vercel for the frontend and small Python API.
- Supabase Auth becomes Clerk, configured for invitations and the sixseven.com email domain.
- The Supabase file Edge Function becomes a Cloudflare Worker that streams private Hugging Face files.
- Hugging Face remains the file store. Vercel does not proxy file bytes.

This is smaller because it excludes uploads, contributions, moderation, and file mutations. It is not a direct “Supabase to Worker” replacement: Clerk handles identity, Vercel handles the app, JSON APIs, and the file-tree cache, and the Worker reads Hugging Face metadata and streams file downloads. A Worker is not the database or authentication service.

No Aiven database is needed for this phase. The API specification reserves PostgreSQL for contribution and review metadata, which we are not building yet. If those workflows are added later, PostgreSQL can be introduced then.

## Service map

| Current responsibility | New owner | First-release behavior |
|---|---|---|
| Frontend pages on GitHub Pages | Vercel | Serves the pages and static assets |
| Supabase Auth | Clerk | Sign-in, sign-out, email verification, invitations, and user roles |
| Supabase file Edge Function | Cloudflare Worker | Checks a short-lived grant and streams a file from Hugging Face |
| Private file manifest | Vercel API backed by Vercel Runtime Cache | Authenticated file listing; do not publish the private tree as static JSON |
| File bytes | Hugging Face private dataset repository | Remains the source of the files |
| Contribution database | Deferred | No contribution records exist in this phase |

## Vercel Runtime Cache for the file tree

The file tree is metadata, so Vercel can cache it without putting file bytes or the Hugging Face credential in Vercel. The Python API uses Vercel's Runtime Cache SDK to keep a compact tree snapshot (or a small set of pages) under a short TTL. On a miss, it calls the Worker’s signed `GET /internal/tree` route; the Worker reads Hugging Face and returns the tree. Hugging Face remains the source of truth. Cache loss or expiry means a refetch, not lost files. With the daily schedule, newly added or removed paths can take up to about a day to appear.

Runtime Cache is shared by Vercel functions in the same region, but it is region-scoped and not the source of truth. `vercel.json` pins the Python API to Mumbai (`bom1`) so requests share one cache view and stay close to the intended Indian audience. Treat cache reads and writes as optional: if the cache is cold, expired, evicted, or unavailable, fetch the tree from the Worker and return it; if writing the fetched snapshot fails, still return the result. Measure the tree response size and cache usage. Keep the snapshot compact and split it into a few pages only if needed. A cache miss may cause more than one concurrent request to fetch the same tree; this is acceptable for the first read-only release, and can be revisited if it becomes a real load problem.

On Vercel Hobby, the published Runtime Cache allowance is 1 million reads and 200,000 writes per month, measured in 8 KB units and shared across projects on the team. When the included usage is exhausted, Runtime Cache pauses for the rest of that billing period. A large tree consumes multiple units per read or write, so the prototype must measure serialized tree size and expected request volume. Since the cache is only an optimization, a paused cache should fall back to the Worker route. See [Vercel Runtime Cache](https://vercel.com/docs/runtime-cache), the [Python SDK reference](https://vercel.com/docs/functions/functions-api-reference/vercel-sdk-python), and [Vercel pricing](https://vercel.com/docs/pricing).

A Cloudflare Durable Object is not needed for this phase. It would be useful later if the Worker needs durable shared coordination, such as serialized Hugging Face writes or upload/job state. This phase only reads a tree and streams files, so Vercel Runtime Cache is the simpler place for the read cache.

~~~mermaid
flowchart LR
  Browser -->|pages and JSON| Vercel
  Browser -->|sign in| Clerk
  Vercel -->|verify session and send invitations| Clerk
  Vercel -->|signed tree query and download grant| Worker
  Browser -->|file URL, Range requests| Worker
  Worker -->|read-only token| HF[Private HF dataset]
  Vercel --> VC[Vercel Runtime Cache]
  Vercel -->|cache miss: signed tree request| Worker
  Worker -->|stream bytes| Browser
~~~

## Phase 0: check the starting point

1. Inventory the current pages, Supabase Auth calls, Supabase Edge Function, file-list source, and any other Supabase tables or functions that are still used.
2. Confirm the private Hugging Face dataset repository ID and which existing paths are published files.
3. Keep the current GitHub Pages and Supabase setup available during the migration so there is a rollback path.
4. Treat the API spec and docs as the target contract. Verify each “current implementation” statement against source files before relying on it; some routes in these docs are specifications without corresponding code yet.

**Done when:** the existing login flow, file list, download path, routes, and any Supabase data that still matters are written down.

## Phase 1: host the app and API on Vercel

1. Use the complete FileVault repository with the repository root as the Vercel project root.
2. Keep the frontend as static pages/assets and run the Python API as FastAPI functions under /api/v1.
3. Add a small health route and deploy a preview before changing the production domain.
4. Configure separate preview and production environment values. Keep secret values in Vercel environment settings, not in Git or browser code.
5. Confirm the frontend and health route work on the Vercel preview.

**Done when:** Vercel serves the FileVault shell and the Python API responds independently of Supabase.

## Phase 2: move sign-in and invitations to Clerk

1. Create the Clerk application and enable invitation-only sign-up.
2. Configure email verification. Set ALLOWED_SIGNUP_DOMAIN in Vercel, initially to sixseven.com, and compare the verified primary email's exact domain against that variable on every authenticated API request. To change the allowed domain later, update this Vercel environment variable for the relevant environment and redeploy; do not hardcode it. The invitation form alone is not an access check.
3. Use the Clerk Backend API from Vercel to send invitations through POST /api/v1/auth/invitations. Validate the email against ALLOWED_SIGNUP_DOMAIN before calling Clerk. Rate-limit by both source IP and normalized target email, and use the generic response described in api.md.
4. In Clerk Dashboard → Sessions → Customize session token, add these claims so the Python API can validate the email and role without a Backend API lookup on every request:

   ~~~json
   {
     "email": "{{user.primary_email_address}}",
     "email_verified": "{{user.email_verified}}",
     "role": "{{user.public_metadata.role}}",
     "name": "{{user.full_name}}"
   }
   ~~~

   Verify that Clerk emits `email_verified` as a JSON boolean in the deployed token. Clerk refreshes session tokens periodically, so a profile or role change can take up to about a minute to appear in a token. Keep the Clerk keys distinct: CLERK_SECRET_KEY authorizes Backend API operations; CLERK_JWT_KEY is the PEM public key for local token verification. Set authorized frontend origins.
5. Store roles in Clerk server-managed metadata. Do not accept role values from the browser.
6. Start with a new, empty Clerk user list. Do not import or invite the existing Supabase users. Create the initial Admin through a trusted Clerk/server-side operation.
7. Test valid and invalid sessions, unverified addresses, other domains, expired invitations, and a role claim.

**Done when:** a user can accept an invitation and sign in with Clerk, and Vercel rejects invalid sessions and disallowed domains.

## Phase 3: make the Worker read-only

1. Deploy a JavaScript Worker separately from Vercel. Do not bind a Durable Object or configure a Worker Cron Trigger for this read-only phase. Vercel owns the daily refresh schedule.
2. Give the Worker only a Hugging Face read token for this phase. Do not add an HF write token or write routes.
3. Implement GET /internal/tree as a service-only route. Vercel signs requests with WORKER_SERVICE_HMAC_SECRET. The Worker reads/paginates the Hugging Face dataset tree and returns the published entries; exclude pending/ paths.
4. In the Vercel Python API, store the JSON tree snapshot in Runtime Cache for up to 30 hours. A Vercel Cron refreshes it once a day; on a cache miss or cache error, call the signed Worker route and return the result. Cache-write failure must not fail the listing request. Oversized snapshots are split into bounded cache items. Measure cache units and tree response size.
5. Implement GET /dl?file=...&grant=.... Validate the Vercel HMAC grant, expiry, method, exact path, and disposition before fetching the file from the private dataset.
6. Forward valid Range requests and stream the Hugging Face response through the Worker, including when Hugging Face redirects internally to its CDN. Do not redirect the browser to an unprotected repository URL.
7. Set the safe response headers from worker.md, redact grant query strings from logs, and keep Worker Observability enabled.
8. Test a small file, a large file, a partial/resumed request, a missing path, a modified grant, and an expired grant.

**Done when:** only the Worker holds the Hugging Face token, and it can list and stream published files without buffering the whole file or receiving any write credential.

## Phase 4: add the small Vercel API surface

Implement only these routes for the first release:

| Route | Purpose |
|---|---|
| POST /api/v1/auth/invitations | Validate an eligible address and ask Clerk to send an invite |
| GET /api/v1/me | Return the authenticated Clerk user and role |
| GET /api/v1/files | Authenticate, read the Vercel Runtime Cache (fetching from the Worker on miss), and return published paths |
| GET /api/v1/changelog | Return version-controlled changelog data |
| GET /api/v1/links | Return curated links from the repository |
| POST /api/v1/download-grants | Resolve a listed path and sign a short-lived Worker URL |

For file downloads, Vercel must confirm the requested path is in the published tree before it signs a grant. Use the same Runtime Cache and Worker-on-miss behavior as `GET /api/v1/files`. Bind the grant to the exact user, public path, Hugging Face path, GET method, expiry, and server-selected disposition. The browser can then use the returned URL as a normal link, preserving native progress and Range-based resume.

Do not publish files.json or another private file list in the Vercel static output. Protect every JSON API in Vercel; hiding a page in frontend code does not protect its data.

**Done when:** anonymous requests cannot read the file list or obtain grants, and a signed-in user can only get a grant for a published path.

## Phase 5: move the frontend

1. Move the splash page, login/invitation page, dashboard, file browser, edit-profile page, changelog, About page, curated-links page, and their assets into the Vercel project.
2. Replace Supabase sign-in/sign-up calls with Clerk. The sign-up page requests an invitation; it does not create an unrestricted account.
3. Replace browser reads of any static file manifest with GET /api/v1/files.
4. On file click, request a grant from Vercel and navigate to its downloadUrl. Do not fetch the whole file into JavaScript.
5. Keep signed-out views limited to the welcome screen and login/invitation actions. Protect API data on the server in addition to guarding pages in the browser.
6. Leave contribution, moderator-review, and admin-management pages out of this release.
7. Remove the Supabase client and Supabase credentials from the frontend only after all remaining Supabase uses identified in Phase 0 have an owner.

**Done when:** the Vercel frontend signs in through Clerk, shows the authenticated file list, and downloads a private HF file through the Worker.

## Phase 6: verify and cut over

Before changing the production domain, verify:

- An anonymous user sees only the public welcome/sign-in surface; protected APIs return 401.
- An off-domain or unverified account cannot use protected APIs.
- Invitation requests enforce the domain rule and both rate limits.
- The file tree excludes staging paths and is not present in public static assets.
- A valid download grant streams the correct file; a modified or expired grant fails.
- Range requests return the correct partial response, and the browser can resume while the grant is valid.
- Worker responses include the security headers from the spec; Hugging Face tokens and signed grants do not appear in logs.
- The browser downloads from the Worker; Vercel handles only small JSON requests.

Then point the production domain to Vercel, monitor the Vercel and Worker logs, and leave the old site available for rollback until the new flow is confirmed in production. Remove or revoke Supabase credentials only after confirming no live page or route still depends on them.

## Environment needed in this phase

**Vercel:** CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, CLERK_JWT_KEY, CLERK_AUTHORIZED_PARTIES, ALLOWED_SIGNUP_DOMAIN, PUBLIC_APP_URL, WORKER_BASE_URL, GRANT_HMAC_SECRET, WORKER_SERVICE_HMAC_SECRET, and CRON_SECRET. The same `GRANT_HMAC_SECRET` and `WORKER_SERVICE_HMAC_SECRET` values must be configured in Vercel and the Worker.

**Cloudflare Worker:** HF_DATASET_REPO_ID, HF_READ_TOKEN, GRANT_HMAC_SECRET, WORKER_SERVICE_HMAC_SECRET, and ALLOWED_ORIGIN. Keep the Hugging Face token and HMAC secrets server-side.

HF_WRITE_TOKEN, WORKER_CALLBACK_HMAC_SECRET, DATABASE_URL, upload limits, storage-pause settings, purge settings, and contribution-specific secrets are not needed until the deferred workflows begin.

## Explicitly deferred

- Browser-to-Worker uploads and Hugging Face writes
- PostgreSQL/Aiven contribution records
- Review queues, moderation downloads, approvals, and rejections
- Admin file rename/delete tools
- Upload quotas, storage pause controls, retention cleanup, and history purge
- Contribution dashboards and upload notifications

When these features are approved later, use the contribution schema and Worker job contract in data-model.md, api.md, worker.md, and operations.md. Do not add them as part of this read-only migration.
