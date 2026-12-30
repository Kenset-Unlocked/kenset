
"""Run the native Vercel CLI instead of the Python SDK's `vercel` shim."""

from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path


def main() -> int:
    env = os.environ.copy()
    project_root = Path(__file__).resolve().parents[1]
    venv_roots = [project_root / ".venv", project_root / "venv"]
    if active_venv := env.get("VIRTUAL_ENV"):
        venv_roots.append(Path(active_venv))

    venv_bins = {
        (root / binary_dir).resolve()
        for root in venv_roots
        for binary_dir in ("bin", "Scripts")
    }
    path_entries = env.get("PATH", "").split(os.pathsep)
    cli_search_path = os.pathsep.join(
        entry
        for entry in path_entries
        if Path(entry or os.curdir).resolve() not in venv_bins
    )

    cli = env.get("VERCEL_CLI_PATH")
    if cli:
        cli_path = Path(cli).expanduser()
        if not cli_path.is_file() or not os.access(cli_path, os.X_OK):
            print(f"VERCEL_CLI_PATH is not executable: {cli_path}", file=sys.stderr)
            return 127
        executable = str(cli_path)
    else:
        executable = shutil.which("vercel", path=cli_search_path)
        if not executable:
            print(
                "Could not find the native Vercel CLI outside the Python environment. "
                "Install the official CLI globally or set VERCEL_CLI_PATH.",
                file=sys.stderr,
            )
            return 127

    os.execvpe(executable, [executable, *sys.argv[1:]], env)
    return 127


if __name__ == "__main__":
    raise SystemExit(main())
