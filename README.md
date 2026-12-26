# Kenset

Kenset was an academic resource browser for NIT Karnataka, Surathkal. Students could search course notes and past exam papers, preview files side by side, and download selected resources. This repository preserves the previous website while the team develops the next version. The production domain is under maintenance.

## Explore the source

| Path | Contents |
| --- | --- |
| `index.html`, `pages/` | Landing page, resource browser, dashboard, sign-in and contributor views |
| `components/`, `js/`, `css/` | Shared interface, browser logic and styles |
| `brand/`, `icons/` | Visual identity and app icons |
| `supabase/` | Historical file-serving function and database migration |
| `scripts/` | Local preview server and optional dataset tools |

From the repository root, run `python scripts/server.py` and open [the local preview](http://localhost:8080). The local server binds to loopback. Open `/?maintenance=preview` to preview the maintenance screen. Sign-in, downloads and submissions depend on separately configured services. The course library, contributor records and production configuration are excluded.

## Participate

See the [contribution guide](CONTRIBUTING.md) for local checks and the scope of archive fixes. To support Kenset, visit [GitHub Sponsors](https://github.com/sponsors/saivarshithm) or [Patreon](https://www.patreon.com/SaivarshithMitukula).

The source is licensed under [Apache 2.0](LICENSE).
