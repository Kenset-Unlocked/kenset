# Contributing to Kenset

The active application is the repository-root Vercel app. The old static/Supabase site under `web/` is archived; make new frontend and backend changes in the root `pages/`, `components/`, `src/`, `app.py`, and `worker/` paths unless a change explicitly concerns the archive.

1. Read the setup and architecture in [README.md](README.md).
2. Use synthetic data and your own test services for integration work. Never commit `.env.local`, `worker/.dev.vars`, private file listings, student records, or Hugging Face credentials.
3. Run the Vercel app and Worker locally, then exercise the changed route at desktop and mobile widths.
4. For frontend changes, include a screenshot in the pull request. For backend changes, include the relevant API/Worker checks and expected behavior.

The `public/` directory is generated and ignored. `scripts/build_vercel_frontend.py` intentionally copies only public assets and excludes the legacy `web/` tree and private manifests.

Please follow the [Kenset-Unlocked code of conduct](https://github.com/Kenset-Unlocked/.github/blob/main/CODE_OF_CONDUCT.md), which also explains how to report a concern privately.
