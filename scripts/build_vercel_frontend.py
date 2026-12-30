"""Copy only public site assets to Vercel's static frontend directory."""

from __future__ import annotations

import shutil
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def copy_file(source: str, destination: str | None = None) -> None:
    source_path = ROOT / source
    if source_path.is_file():
        destination_path = PUBLIC / (destination or source)
        destination_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source_path, destination_path)


def copy_directory(source: str, destination: str | None = None) -> None:
    source_path = ROOT / source
    destination_path = PUBLIC / (destination or source)
    if source_path.is_dir():
        shutil.copytree(source_path, destination_path, dirs_exist_ok=True)


def main() -> None:
    if PUBLIC.exists():
        shutil.rmtree(PUBLIC)
    PUBLIC.mkdir(parents=True, exist_ok=True)

    for name in ("index.html", "404.html", "favicon.ico", "manifest.json", "sw.js"):
        copy_file(name)
    for name in ("pages", "components", "icons"):
        copy_directory(name)

    # Keep the active source tree in src/ authoritative for the shared app JS/CSS.
    for name in ("app.js", "auth-guard.js", "maintenance.js", "clerk-auth.js", "theme.js"):
        copy_file(f"src/{name}", f"js/{name}")
    for name in ("style.css", "themes.css"):
        copy_file(f"src/{name}", f"css/{name}")

    copy_file("maintenance.json", "data/maintenance.json")
    copy_file("data/contributors.json")

    # Deliberately do not copy files.json, data/files.json, credentials, or config.js.


if __name__ == "__main__":
    main()
