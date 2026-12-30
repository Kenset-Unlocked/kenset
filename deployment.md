# FileVault deployment

## Readiness

The repository is ready for a first **preview deployment after you configure the provider settings below**. It is not production-verified: the code has not yet been exercised against your live Clerk app, private Hugging Face dataset, Cloudflare Worker, and Vercel project together. This branch deploys sign-in, invitations, the private file listing, and streamed downloads only. Uploads, contributions, review, PostgreSQL, and file mutations are out of scope.

Vercel treats the first deployment of a new project as a production deployment, even if you run `vercel deploy` without `--prod`. To test this branch without changing another app's production domain, use an existing Vercel project that already has a production deployment or create an isolated staging project. The first deployment of the staging project is still labeled Production within that project. [Vercel deployment behavior](https://vercel.com/docs/deployments).

## Services and deployment order

1. Choose the Vercel project and app origin, then configure Clerk.
2. Configure and deploy the Cloudflare Worker.
3. Configure and deploy the Vercel app.
4. Run the smoke checks below before sharing the URL.

The Hugging Face read token stays in Cloudflare. Vercel asks the Worker for the file tree and signs download grants; the browser streams files from the Worker.

## Prerequisites

- Python 3.12 or newer
- Node.js 20 or newer
- Vercel CLI 48.1.8 or newer
- A Cloudflare account with Workers enabled
- A private Hugging Face **dataset** repository and a read token scoped to that repository
- A Clerk application configured for invite-only sign-up

## 1. Configure Clerk

In Clerk Dashboard:

1. Create or select the app for FileVault and enable invite-only sign-up.
2. Enable email verification.
3. Under **Sessions → Customize session token**, add these claims:

   ```json
   {
     "email": "{{user.primary_email_address}}",
     "email_verified": "{{user.email_verified}}",
     "role": "{{user.public_metadata.role}}",
     "name": "{{user.full_name}}"
   }
   ```

4. On the **API Keys** page, use **Show JWT public key → PEM Public Key** for `CLERK_JWT_KEY`. Copy the complete PEM block, including its `BEGIN` and `END` lines. For `.env.local` and `.env`, put it on one physical line and replace each PEM line break with the two literal characters `\n`; raw multiline PEM can be parsed by Vercel CLI as invalid environment-variable names. The **JWKS URL** is an endpoint URL, not the PEM value this app expects. You do not create a JWT template to get this key. The secret key authorizes invitations; the JWT key verifies session tokens. They are separate settings. This repository constrains the Python SDK to major version 6; Clerk's Python guide documents the `CLERK_JWT_KEY` option for that SDK. [Clerk guide to finding the public key](https://clerk.com/docs/guides/sessions/manual-jwt-verification) · [Clerk Python authentication guide](https://clerk.com/articles/how-to-add-authentication-to-a-python-backend).
5. In the `ALLOWED_SIGNUP_DOMAIN` environment variable, set the allowed email domain, such as `sixseven.com`. The API checks this value on each authenticated request. Change the variable to change the domain; it is not hard-coded in the API.

For local development, use `PUBLIC_APP_URL=http://localhost:3000`. Before requesting a production invitation, set it to the real deployed Vercel origin, such as `https://filevault-example.vercel.app`; do not leave a placeholder. Clerk uses the redirect URL supplied when it creates the invitation, so changing this setting does not repair an invitation already sent. If an old invite points to the wrong host, revoke it and send a new one after updating the setting. If the user completed signup already, have them visit the real `/login` page and sign in instead.

The first account is invited through the app's `/login` page. After accepting the invite, assign that Clerk user `public_metadata.role = "admin"` in the Clerk Dashboard. No role-management UI ships in this release.

## 2. Configure and deploy the Worker

The Worker lives in `worker/`. Before deploying, edit `worker/wrangler.jsonc` and set these non-secret values in its `vars` object. Add `HF_DATASET_REPO_ID` if it is not already there:

| Variable | Value |
|---|---|
| `HF_DATASET_REPO_ID` | Private dataset ID in `owner/repository` form |
| `ALLOWED_ORIGIN` | Exact Vercel app origin, such as `https://filevault-preview.vercel.app`; use comma-separated exact origins if needed |

The current `ALLOWED_ORIGIN` value is for local development. Replace it with the real Vercel origin before deploying. Keep `http://localhost:3000` too only if local browser testing is still needed. These values are not access tokens, but the dataset repository name may still be something you prefer not to publish in a public repository.

The block should look like this, with your own values:

```jsonc
"vars": {
  "ALLOWED_ORIGIN": "https://filevault-preview.vercel.app",
  "HF_DATASET_REPO_ID": "your-user/your-private-dataset"
}
```

From the `worker/` directory:

```sh
npm install
npx wrangler login
npx wrangler secret put HF_READ_TOKEN
npx wrangler secret put GRANT_HMAC_SECRET
npx wrangler secret put WORKER_SERVICE_HMAC_SECRET
npx wrangler deploy
```

Enter each secret at the CLI prompt. Do not put secrets in `wrangler.jsonc` or commit them. Generate two different random HMAC values, for example with `openssl rand -hex 32` run twice. Set the same `GRANT_HMAC_SECRET` and `WORKER_SERVICE_HMAC_SECRET` in Vercel in the next section.

Copy the deployed Worker base URL (for example, `https://filevault-downloads.<account>.workers.dev`). The Worker has public `/health`, a signed `/internal/tree`, and a signed `/dl` stream route. Keep Observabilit y enabled; it is enabled in `worker/wrangler.jsonc`.

The signed download grant is carried in the `/dl` query string and acts as a temporary bearer credential. Cloudflare invocation records can include the request URL, so restrict access to Worker logs and do not export or share raw download URLs. The grant is read-only and expires after 30 minutes.

## 3. Configure and deploy Vercel

Use the Vercel project selected in step 1. Set its **Root Directory** to the repository root. Do not set it to `docs/` or `worker/`. Vercel reads the FastAPI entry point and frontend build command from `pyproject.toml`; the build creates the static frontend in the ignored `public/` directory. The project requires Python 3.12 or newer. Keep the root `requirements.txt` dependencies aligned with `pyproject.toml`. For local development with `.venv`, use `python scripts/vercel_dev.py` to bypass the `vercel` console shim installed by the Python SDK; the shim otherwise shadows the native Vercel CLI and can select a different Python interpreter. [Vercel Python runtime](https://vercel.com/docs/functions/runtimes/python) · [FastAPI on Vercel](https://vercel.com/docs/frameworks/backend/fastapi).

Add these values in **Vercel → Project → Settings → Environment Variables**. Add them to Preview and/or Production as appropriate, then redeploy after changing them.

| Variable | Value |
|---|---|
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key (`pk_test_...` for Development); use this project variable name even if Clerk's quick-copy example shows `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` |
| `CLERK_SECRET_KEY` | Clerk secret key; server-side only |
| `CLERK_JWT_KEY` | Complete Clerk PEM public key on one physical env-file line, with literal `\n` between PEM lines |
| `CLERK_AUTHORIZED_PARTIES` | Comma-separated exact app origins allowed to use Clerk sessions |
| `ALLOWED_SIGNUP_DOMAIN` | Allowed email domain, for example `sixseven.com` |
| `PUBLIC_APP_URL` | Exact app origin, with no trailing slash; localhost over HTTP for local development, HTTPS when deployed |
| `WORKER_BASE_URL` | Deployed Worker base URL, with no trailing slash |
| `GRANT_HMAC_SECRET` | Same value configured on the Worker |
| `WORKER_SERVICE_HMAC_SECRET` | Same value configured on the Worker |
| `CRON_SECRET` | A random secret used by the daily Vercel Cron route |

Do **not** add `HF_READ_TOKEN` to Vercel. It is only needed by the Worker. `CLERK_JWT_KEY` is a public verification key, but keep it in the server environment configuration for consistency.

For local development, set both `CLERK_AUTHORIZED_PARTIES=http://localhost:3000` and `PUBLIC_APP_URL=http://localhost:3000`. After Vercel gives the project a hostname, set the production `PUBLIC_APP_URL` to that exact origin and add the same origin to `CLERK_AUTHORIZED_PARTIES`; include other exact app origins only if needed. A Clerk session issued for one origin should not be accepted from an unexpected one. Avoid broad wildcard origins. The Cloudflare Worker URL is not an app origin for these settings.

Vercel runs the tree refresh at `03:17 UTC` daily using the schedule in `vercel.json`. Vercel Cron requests include `Authorization: Bearer <CRON_SECRET>`. The cron schedule runs on the production deployment; to check a preview, call the same route manually with the preview's `CRON_SECRET`.

Install and link the Vercel CLI if needed, then deploy from the repository root:

```sh
npm install --global vercel
vercel login
vercel link
vercel deploy
```

For an existing Vercel project, `vercel deploy` creates a preview deployment; `vercel --prod` deploys to production. If this is a brand-new Vercel project, its first deployment is production even without `--prod`, as noted above.

## 4. Local development

The project root `.env.local` and `worker/.dev.vars` are local-only settings and are ignored by Git. Keep them in place; do not replace them with the example files if they already exist.

Use a standard Python virtual environment and pip (no `uv` or `.python-version` file is needed). If `.venv` does not exist, create it once; then activate it, install dependencies, build the static frontend, and start Vercel and the Worker in separate terminals:

```sh
python3 -m venv .venv  # only needed once
source .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/build_vercel_frontend.py
python scripts/vercel_dev.py dev
```

Use `python scripts/vercel_dev.py dev --debug` for Vercel debug logs. The launcher selects the native Vercel CLI outside the active Python environment but preserves `.venv/bin` first in `PATH` for the Python worker.

```sh
cd worker
npm install
npm run dev
```

The app uses `http://localhost:3000` for the Vercel app and `http://localhost:8787` for the local Worker. Add the app origin to both `CLERK_AUTHORIZED_PARTIES` and the Worker `ALLOWED_ORIGIN`. The local Worker settings belong in `worker/.dev.vars`, not in `wrangler.jsonc`.

## 5. Smoke checks

1. Open `https://<your-app-origin>/api/v1/health`. Expect HTTP 200 and `data.ok: true`.
2. Open `https://<your-worker-origin>/health`. Expect HTTP 200 and `data.ok: true`.
3. Open the app root and confirm the sign-in/invitation page loads and Clerk initializes.
4. Request an invitation for an address at the configured domain, accept it, and sign in. Confirm `/api/v1/me` returns the user and the expected role.
5. Confirm `/api/v1/files` works when signed in and returns 401 when signed out. Check that the private tree is absent from the static frontend build and is not available as a public JSON file.
6. Request a grant through the file browser and download a file. Check the response for the expected content, `Content-Disposition`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`, and `Accept-Ranges`. If testing resume, make a browser request with `Range` and confirm a `206 Partial Content` response when Hugging Face supports it.
7. Run the refresh route manually with `Authorization: Bearer <CRON_SECRET>`. Expect a refreshed timestamp and file count. Confirm Cloudflare Worker Observability records the Worker activity.
8. Check Vercel Function and Worker logs for failed requests. Do not paste live tokens or full signed download URLs into shared logs or support messages.

After the preview works, attach a custom domain in the Vercel project settings and configure its DNS there. Then set `PUBLIC_APP_URL` and `CLERK_AUTHORIZED_PARTIES` to that exact origin, add it to the Worker `ALLOWED_ORIGIN`, and redeploy. Vercel does not use a `CNAME` file in the repository to attach a domain.

## Not in this deployment

This deployment does not include uploads, contribution records, PostgreSQL, moderator review, admin file operations, or Hugging Face cleanup. Those remain specifications in [the API spec](docs/api-spec.md), [the data model](docs/data-model.md), [the Worker contract](docs/worker.md), and [the operations guide](docs/operations.md); they are not active routes in this code.

## Troubleshooting

| Symptom | Check |
|---|---|
| `/api/v1/public-config` returns 503 | `CLERK_PUBLISHABLE_KEY` is missing or malformed |
| Signed-in API route returns 401 | Clerk session token, JWT key, allowed origin, and session claims |
| Authenticated route returns 403 | Verified primary email claim and `ALLOWED_SIGNUP_DOMAIN` |
| Worker health is 200, but files fail to load | Worker `HF_DATASET_REPO_ID`, `HF_READ_TOKEN`, service HMAC, and repository access |
| Download blocked in the browser | Worker `ALLOWED_ORIGIN` must exactly match the Vercel app origin |
| Vercel returns 502 for tree requests | Worker URL, `WORKER_SERVICE_HMAC_SECRET`, Worker logs, and Hugging Face access |
| Cron returns 401 | `CRON_SECRET` must match the `Authorization: Bearer` value |
| Static page is missing or stale | Check the Vercel build logs for `scripts/build_vercel_frontend.py` and redeploy |
