import os
import sys
from huggingface_hub import HfApi, login

# Read token from environment — never hardcode credentials.
# Set HF_TOKEN locally (e.g. in your shell or a .env that's gitignored),
# or in CI as a GitHub Actions secret. Run:
#     export HF_TOKEN=hf_xxx  (Git Bash)
#     $env:HF_TOKEN = "hf_xxx"  (PowerShell)
token = os.environ.get("HF_TOKEN")
if not token:
    print("Error: HF_TOKEN environment variable not set.", file=sys.stderr)
    print("Set it in your shell, or add it as a GitHub Actions secret for CI runs.", file=sys.stderr)
    sys.exit(1)

login(token=token)

api = HfApi()
repo_id = os.environ.get("HF_REPO_ID")
if not repo_id:
    raise SystemExit("Set HF_REPO_ID to your own dataset before running this script.")

# First, ensure the dataset exists
try:
    api.create_repo(repo_id=repo_id, repo_type="dataset", private=True, exist_ok=True)
    print(f"Dataset {repo_id} is ready.")
except Exception as e:
    print(f"Error creating dataset: {e}")

print(f"Uploading entire Files directory in a single commit...")
try:
    api.upload_folder(
        folder_path="Files",
        path_in_repo="Files",
        repo_id=repo_id,
        repo_type="dataset",
        commit_message="Mass upload from Kenset"
    )
    print("Successfully uploaded the entire Files directory!")
except Exception as e:
    print(f"Failed to upload folder: {e}")

print(f"Upload complete! Base URL: https://huggingface.co/datasets/{repo_id}/resolve/main")
