import os
from pathlib import Path
import json
import datetime
from huggingface_hub import HfApi, login

# The token is provided as an environment variable in GitHub Actions
web_root = Path(__file__).resolve().parents[1] / "web"
manifest_path = web_root / "data" / "files.json"
changelog_path = web_root / "changelog.json"

token = os.environ.get("HF_TOKEN")
if not token:
    print("Warning: HF_TOKEN environment variable not set. Using existing manifest files.json if available.")

if token:
    try:
        login(token=token)
    except Exception as e:
        print(f"Warning: HF login failed ({e}). Will attempt direct API listing using token.")

api = HfApi()
repo_id = os.environ.get("HF_REPO_ID")
if not repo_id:
    raise SystemExit("Set HF_REPO_ID to your own dataset before running this script.")

try:
    print(f"Fetching file list from {repo_id}...")
    
    # Load previous manifest to keep track of addedAt dates
    old_files_dict = {}
    try:
        with open(manifest_path, 'r', encoding='utf-8') as f:
            old_manifest = json.load(f)
            def extract_files(nodes):
                for node in nodes:
                    if node.get("type") == "file":
                        old_files_dict[node["path"]] = node.get("addedAt")
                    elif node.get("type") == "dir" and "children" in node:
                        extract_files(node["children"])
            if "files" in old_manifest:
                extract_files(old_manifest["files"])
    except Exception as e:
        print(f"Could not load previous manifest or none exists: {e}")

    now = datetime.datetime.now(datetime.timezone.utc)
    
    # recursive=True ensures we get files inside all subfolders
    # Convert generator to list() immediately to trigger the HTTP network call inside the try block
    try:
        raw_files = list(api.list_repo_tree(repo_id=repo_id, repo_type="dataset", token=token, recursive=True))
    except Exception as e:
        print(f"Warning: Could not fetch dataset tree from Hugging Face ({e}).")
        if manifest_path.exists():
            print("Preserving existing files.json manifest for deployment.")
            exit(0)
        else:
            raise e
    
    tree = []
    
    def insert_node(path_parts, current_level, full_path, size):
        part = path_parts[0]
        if len(path_parts) == 1:
            # File
            added_at_str = old_files_dict.get(full_path)
            
            if full_path in old_files_dict and not added_at_str:
                # Existed previously but had no addedAt. Treat as old.
                added_at_str = "2000-01-01T00:00:00+00:00"
            elif full_path not in old_files_dict:
                # Genuinely new file (or first run without previous files.json)
                # If old_files_dict is empty, it means first run, maybe mark all as old to avoid spam?
                if not old_files_dict:
                    added_at_str = "2000-01-01T00:00:00+00:00"
                else:
                    added_at_str = now.isoformat()
                    
            is_new = False
            try:
                added_time = datetime.datetime.fromisoformat(added_at_str.replace('Z', '+00:00'))
                if (now - added_time).days <= 7:
                    is_new = True
            except:
                pass

            current_level.append({
                "name": part,
                "path": full_path,
                "type": "file",
                "size": size,
                "addedAt": added_at_str,
                "isNew": is_new
            })
        else:
            # Directory
            dir_node = next((node for node in current_level if node["name"] == part and node["type"] == "dir"), None)
            if not dir_node:
                # Reconstruct the partial path for this directory
                idx = full_path.split("/").index(part)
                dir_path = "/".join(full_path.split("/")[:idx+1])
                dir_node = {
                    "name": part,
                    "path": dir_path,
                    "type": "dir",
                    "children": []
                }
                current_level.append(dir_node)
            insert_node(path_parts[1:], dir_node["children"], full_path, size)

    file_count = 0
    for item in raw_files:
        if hasattr(item, 'size') and item.size is not None:
            path = item.path
            
            # Skip hugging face system files and CNAME
            if path.startswith('.gitattributes') or path == 'README.md' or path == 'Files/CNAME' or path == 'CNAME':
                continue
                
            # Strip 'Files/' from the beginning of the path if it exists
            if path.startswith('Files/'):
                path = path[6:]
                
            if not path:
                continue
                
            parts = path.split('/')
            insert_node(parts, tree, path, item.size)
            file_count += 1
            
    print(f"Found {file_count} files in Hugging Face dataset.")

    manifest = {
        "generated": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "files": tree
    }

    # Build changelog: files added in the last 7 days, grouped by ISO date (YYYY-MM-DD)
    # Use the *tree* (which has fresh isNew/addedAt) so we're consistent with files.json
    SEVEN_DAYS_AGO = now - datetime.timedelta(days=7)
    recent_files = []  # list of {name, path, addedAt, size, day}
    def collect_recent(nodes, parent_path=''):
        for node in nodes:
            if node.get('type') == 'file':
                ad = node.get('addedAt')
                if not ad: continue
                try:
                    ad_time = datetime.datetime.fromisoformat(ad.replace('Z', '+00:00'))
                except Exception:
                    continue
                # Only include files added in last 7 days
                if ad_time >= SEVEN_DAYS_AGO:
                    # Parent path = the directory this file lives in
                    parent = '/'.join(node['path'].split('/')[:-1])
                    recent_files.append({
                        'name': node['name'],
                        'path': node['path'],
                        'parent': parent,
                        'addedAt': ad,
                        'size': node.get('size', 0),
                        'day': ad_time.date().isoformat(),
                    })
            elif node.get('type') == 'dir' and node.get('children'):
                collect_recent(node['children'])
    collect_recent(tree)

    # Group by day, sort newest-first within each group, newest day first
    by_day = {}
    for f in recent_files:
        by_day.setdefault(f['day'], []).append(f)
    days = []
    for day in sorted(by_day.keys(), reverse=True):
        files_sorted = sorted(by_day[day], key=lambda x: x['addedAt'], reverse=True)
        # Add a friendly label
        try:
            d_obj = datetime.datetime.fromisoformat(day)
            from datetime import timezone as _tz
            d_obj = d_obj.replace(tzinfo=_tz.utc)
            today = now.date()
            diff = (today - d_obj.date()).days
            if diff == 0: label = 'Today'
            elif diff == 1: label = 'Yesterday'
            else: label = d_obj.strftime('%A, %b %d')
        except Exception:
            label = day
        days.append({'date': day, 'label': label, 'files': files_sorted})

    changelog = {
        'generated': now.isoformat(),
        'windowDays': 7,
        'totalNew': len(recent_files),
        'days': days,
    }
    with open(changelog_path, 'w', encoding='utf-8') as f:
        json.dump(changelog, f, indent=4)
    print(f"Generated changelog.json with {len(recent_files)} recent files across {len(days)} day(s).")

    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=4)

    print("Successfully generated files.json from Hugging Face!")
    
except Exception as e:
    print(f"Error generating manifest: {e}")
    if manifest_path.exists():
        print("Preserving existing files.json manifest for deployment.")
        exit(0)
    import traceback
    traceback.print_exc()
    exit(1)
