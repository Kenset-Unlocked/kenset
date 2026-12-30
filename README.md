# Kenset

Kenset is an invite-only academic resource browser for NITK students. The active app uses **Vercel** for its frontend and API, **Clerk** for authentication, **Cloudflare Workers** for private Hugging Face file streaming, and Hugging Face as the file store.

## Active app and legacy archive

The Vercel app lives at the repository root: `index.html`, `pages/`, `components/`, `src/`, `app.py`, and `worker/`.

The previous static/Supabase site is preserved under `web/`, with its historical function and schema under `supabase/`. Neither is copied into Vercel's generated `public/` directory or used by the active app. Do not set `web/` as the Vercel output or project root.

The active app does not use Supabase Auth or publish the Hugging Face file tree. User accounts must be invited/created in Clerk; the old Supabase users and graduation-profile chart are not automatically migrated. The older site remains available in the repository as an archive.

## Architecture

- **Vercel static frontend** is built from an explicit allowlist by `scripts/build_vercel_frontend.py`.
- **FastAPI on Vercel** verifies Clerk session tokens, enforces the NITK email domain, returns the authenticated file list, and issues short-lived signed download grants.
- **Cloudflare Worker** retrieves the private Hugging Face tree for Vercel and streams authorized downloads, including byte-range requests. Raw private Hugging Face URLs and the read token are not exposed to the browser.
- **Vercel Runtime Cache + Cron** stores and refreshes the private file-tree snapshot daily.
- **Clerk** handles invite-only sign-in and invitation requests. The API requires verified email and the configured `ALLOWED_SIGNUP_DOMAIN`.

## Local setup

Requirements: Python 3.12+, Node.js 22+, npm, and the native Vercel CLI.

1. Create local settings without overwriting existing files:

   ```sh
   cp .env.example .env.local
   cp worker/.dev.vars.example worker/.dev.vars
   ```

   Fill in the Clerk and Worker values described below. Generate new HMAC secrets; do not use empty/example values.

2. Install the Python and Worker dependencies:

   ```sh
   python3 -m venv .venv
   source .venv/bin/activate
   python -m pip install -r requirements.txt
   npm --prefix worker install
   ```

3. Configure Clerk's session token claims in Clerk Dashboard → Sessions → Customize session token:

   ```json
   {
     "email": "{{user.primary_email_address}}",
     "email_verified": "{{user.email_verified}}",
     "role": "{{user.public_metadata.role}}",
     "name": "{{user.full_name}}"
   }
   ```

   Configure Clerk as invite-only. The API checks for a verified primary email and the `nitk.edu.in` domain by default.

4. In `worker/.dev.vars`, set `ALLOWED_ORIGIN=http://localhost:3000`, the Hugging Face dataset ID/read token, and the same `GRANT_HMAC_SECRET` and `WORKER_SERVICE_HMAC_SECRET` as `.env.local`.

5. Start the Vercel app and Worker in separate terminals:

   ```sh
   python scripts/vercel_dev.py dev
   npm --prefix worker run dev
   ```

   The app is served at `http://localhost:3000`; the Worker defaults to `http://localhost:8787`. The wrapper selects the native Vercel CLI if a Python package has installed a conflicting `vercel` shim.

## Environment configuration

### Vercel / FastAPI

| Variable | Purpose |
| --- | --- |
| `CLERK_PUBLISHABLE_KEY` | Public Clerk key returned to the browser by `/api/v1/public-config` |
| `CLERK_SECRET_KEY` | Server-side Clerk invitation API access |
| `CLERK_JWT_KEY` | Clerk session-token verification key |
| `CLERK_AUTHORIZED_PARTIES` | Comma-separated allowed origins, including local and production URLs |
| `ALLOWED_SIGNUP_DOMAIN` | Allowed email domain; defaults to `nitk.edu.in` |
| `PUBLIC_APP_URL` | App origin used for invitation redirects |
| `WORKER_BASE_URL` | Cloudflare Worker origin |
| `GRANT_HMAC_SECRET` | Signs short-lived file-download grants; must match the Worker |
| `WORKER_SERVICE_HMAC_SECRET` | Signs Vercel-to-Worker tree requests; must match the Worker |
| `CRON_SECRET` | Authorizes the scheduled tree refresh route |

### Cloudflare Worker

Set these in the Worker environment (use Cloudflare secrets for credentials):

- `HF_DATASET_REPO_ID` — private dataset in `owner/repository` form.
- `HF_READ_TOKEN` — Hugging Face read-only token.
- `GRANT_HMAC_SECRET` — same value as Vercel.
- `WORKER_SERVICE_HMAC_SECRET` — same value as Vercel.
- `ALLOWED_ORIGIN` — exact Kenset production origin; use `http://localhost:3000` locally.

Keep `.env.local` and `worker/.dev.vars` out of commits. The checked-in examples contain no credentials.

## Vercel and Worker deployment

1. If this folder is inside a larger Git repository, set the Vercel project **Root Directory** to `kenset/`; otherwise use the repository root.
2. Add the Vercel environment values above for the production environment. Set `PUBLIC_APP_URL` and `CLERK_AUTHORIZED_PARTIES` to the deployed Kenset origin(s).
3. From `worker/`, run `npm run deploy`; configure the Hugging Face/HMAC values and `ALLOWED_ORIGIN=https://kenset.me` in Cloudflare. Set Vercel's `WORKER_BASE_URL` to the deployed Worker origin.
4. Configure Vercel `CRON_SECRET` and the matching Worker service HMAC secret. `vercel.json` schedules the private tree refresh at `03:17 UTC` daily.
5. `maintenance.json` is currently enabled for the migration. After verifying sign-in, browsing, preview, and downloads on the deployment, set `enabled` to `false` to open the site.

Vercel builds only the root app's explicitly listed files. It does not publish `web/`, `supabase/`, local environment files, or a static `files.json`.

## Active routes

- Pages: `/`, `/login`, `/signup`, `/dashboard`, `/browse`, `/about`, `/contributors`, `/profile`, `/links`, `/changelog`.
- API: `/api/v1/health`, `/api/v1/public-config`, `/api/v1/auth/invitations`, `/api/v1/me`, `/api/v1/files`, `/api/v1/download-grants`, `/api/v1/changelog`, `/api/v1/links`, `/api/v1/internal/refresh-tree`.
- Worker: `/health`, signed `/internal/tree`, and grant-protected `/dl`.

`data/links.json` contains optional curated links. Do not add private file listings or credentials to static assets.

## Legacy utilities

`scripts/server.py`, `scripts/sync_hf_manifest.py`, and `scripts/upload_hf.py` belong to the archived Supabase/static workflow. The active app does not use their generated manifest or Supabase function. Use the Vercel app and Worker for local runtime checks.

See [CONTRIBUTING.md](CONTRIBUTING.md) for review and safety guidance.
