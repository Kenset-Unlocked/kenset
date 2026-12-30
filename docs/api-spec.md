# FileVault architecture and API specification

This file is the short entry point for the target design. Detailed contracts live beside this file so each area can be reviewed independently.

## Documents

- [Architecture and product behavior](architecture.md): services, roles, frontend pages, and the shared Hugging Face tree cache.
- [Vercel API contract](api.md): authenticated routes, request and response examples, uploads, downloads, moderation, and administration.
- [Cloudflare Worker routes and operations](worker.md): streaming routes, grants, internal signatures, jobs, callbacks, cron runs, and follow-up maintenance.
- [PostgreSQL data model](data-model.md): contribution schema and Aiven notes.
- [Operations and configuration](operations.md): storage retention, quota handling, manual cleanup, environment variables, and migration notes.

> **Status:** These documents describe the agreed target architecture. The routes are specifications and are not all implemented in this repository yet.
