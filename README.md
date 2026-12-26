![Kenset — illustrated course folders and signal notes](docs/media/kenset-banner.webp)

# Kenset

Kenset was an academic resource browser for NIT Karnataka, Surathkal. Students could search course notes and past exam papers, preview files side by side, and download selected resources. This repository preserves the previous website while the team develops the next version. The production domain is under maintenance.

## Demo

Browse a course folder, switch to list view, and search for a sampling diagram. Open the file to preview it, choose **Compare**, then use **Compare with** to see how the same waveform looks at different sampling rates. The recording uses sample lab notes in a local copy of the archived website.

[![Animated walkthrough of Kenset’s file preview and side-by-side comparison](docs/media/kenset-demo.gif)](docs/media/kenset-demo.mp4)

[Watch the full-resolution video](docs/media/kenset-demo.mp4)

## Explore the source

| Path | Contents |
| --- | --- |
| `index.html`, `pages/` | Landing page, resource browser, dashboard, sign-in and contributor views |
| `components/`, `js/`, `css/` | Shared interface, browser logic and styles |
| `brand/`, `icons/` | Visual identity and app icons |
| `supabase/` | Historical file-serving function and database migration |
| `scripts/` | Local preview server and optional dataset tools |

From the repository root, run `python scripts/server.py` and open [the local preview](http://localhost:8080).

## Participate

See the [contribution guide](CONTRIBUTING.md) for local checks and the scope of archive fixes.

## Maintainer and sponsorship

Saivarshith Mitukula created Kenset and maintains this archive. [GitHub profile](https://github.com/saivarshithm) · [Personal website](https://saivarshithm.dev)

You can support Saivarshith’s work on Kenset through [GitHub Sponsors](https://github.com/sponsors/saivarshithm) or [Patreon](https://www.patreon.com/SaivarshithMitukula).

The source is licensed under [Apache 2.0](LICENSE).
