"""Kenset's small Vercel API and static frontend entry point."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlsplit

import httpx
from clerk_backend_api import AuthenticateRequestOptions, authenticate_request
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse

try:
    from vercel.functions import AsyncRuntimeCache
except ImportError:  # Local static/API development can use the small in-process fallback.
    AsyncRuntimeCache = None  # type: ignore[assignment,misc]


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("kenset.api")

# Load local .env files when running outside Vercel (e.g. `uvicorn app:app`).
# Real environment variables always win, and .env.local overrides .env.
if not os.environ.get("VERCEL"):
    try:
        from dotenv import load_dotenv

        _env_root = Path(__file__).resolve().parent
        load_dotenv(_env_root / ".env.local", override=False)
        load_dotenv(_env_root / ".env", override=False)
    except ImportError:
        pass

app = FastAPI(title="Kenset API", docs_url=None, redoc_url=None)

_runtime_cache = AsyncRuntimeCache() if AsyncRuntimeCache else None
_local_cache: dict[str, tuple[float, Any]] = {}
_local_limits: dict[str, tuple[float, int]] = {}
_TREE_KEY = "kenset:hf-tree:v1"
_TREE_PAGE_PREFIX = "kenset:hf-tree:v1:page:"
_TREE_TTL_SECONDS = 30 * 60 * 60
_CACHE_ITEM_BUDGET = 1_700_000  # Vercel Runtime Cache items are limited to 2 MB.


@app.middleware("http")
async def mark_api_responses_private(request: Request, call_next: Any):
    response = await call_next(request)
    if request.url.path.startswith("/api/v1/"):
        response.headers["Cache-Control"] = "no-store"
    return response

MIME_TYPES = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
}


def _error(status: int, code: str, message: str, headers: dict[str, str] | None = None) -> None:
    raise HTTPException(status_code=status, detail={"code": code, "message": message}, headers=headers)


@app.exception_handler(HTTPException)
async def http_error_handler(_: Request, exc: HTTPException) -> JSONResponse:
    if isinstance(exc.detail, dict) and "code" in exc.detail:
        error = exc.detail
    else:
        error = {"code": "HTTP_ERROR", "message": str(exc.detail)}
    return JSONResponse({"error": error}, status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, __: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        {"error": {"code": "INVALID_REQUEST", "message": "The request body is invalid."}},
        status_code=400,
    )


def _json_bytes(value: Any) -> bytes:
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _decode_b64url(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _clerk_frontend_api_url(publishable_key: str) -> str:
    try:
        encoded_domain = publishable_key.split("_", 2)[2]
        domain = base64.urlsafe_b64decode(encoded_domain + "=" * (-len(encoded_domain) % 4)).decode("utf-8").rstrip("$")
    except Exception as exc:
        raise RuntimeError("CLERK_PUBLISHABLE_KEY is not a valid Clerk publishable key") from exc
    if not re.fullmatch(r"[A-Za-z0-9.-]+", domain):
        raise RuntimeError("Could not read the Clerk Frontend API domain from the publishable key")
    return f"https://{domain}"


def _authorized_parties() -> list[str]:
    return [value.strip().rstrip("/") for value in os.getenv("CLERK_AUTHORIZED_PARTIES", "").split(",") if value.strip()]


def _worker_base_url() -> str:
    raw_env = os.getenv("WORKER_BASE_URL", "")
    # Support comma-separated local URLs by using the first configured origin.
    raw_url = raw_env.split(",", 1)[0].strip().rstrip("/")
    try:
        parsed = urlsplit(raw_url)
        local_http = parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1"}
        secure_remote = parsed.scheme == "https" and bool(parsed.hostname)
        if (
            not (local_http or secure_remote)
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
            or parsed.path not in {"", "/"}
        ):
            raise ValueError("invalid Worker base URL")
    except ValueError:
        _error(503, "WORKER_NOT_CONFIGURED", "The file service is not configured.")
    return raw_url


def _session_user(request: Request) -> dict[str, Any]:
    secret_key = os.getenv("CLERK_SECRET_KEY")
    jwt_key = os.getenv("CLERK_JWT_KEY")
    parties = _authorized_parties()
    if not secret_key or not jwt_key or not parties:
        _error(503, "AUTH_NOT_CONFIGURED", "Clerk authentication is not configured for this environment.")

    try:
        state = authenticate_request(
            request,
            AuthenticateRequestOptions(
                secret_key=secret_key,
                jwt_key=jwt_key.replace("\\n", "\n"),
                authorized_parties=parties,
                accepts_token=["session_token"],
            ),
        )
    except Exception as exc:
        logger.warning("Clerk session verification raised %s", type(exc).__name__)
        _error(401, "INVALID_SESSION", "A valid Clerk session is required.")

    if not state.is_signed_in:
        reason = state.reason
        reason_value = getattr(reason, "value", None)
        reason_code = reason_value[0] if isinstance(reason_value, tuple) else getattr(reason, "name", "unknown")
        logger.warning("Clerk session rejected: %s", reason_code)
        _error(401, "INVALID_SESSION", "A valid Clerk session is required.")

    claims = state.payload or {}
    email = claims.get("email")
    verified = claims.get("email_verified")
    if not isinstance(email, str) or "@" not in email or verified not in (True, "true", "True"):
        _error(403, "VERIFIED_EMAIL_REQUIRED", "A verified primary email address is required.")

    allowed_domain = os.getenv("ALLOWED_SIGNUP_DOMAIN", "nitk.edu.in").strip().lower().lstrip("@")
    if email.rsplit("@", 1)[1].strip().lower() != allowed_domain:
        _error(403, "ACCOUNT_DOMAIN_NOT_ALLOWED", "This account's email domain is not allowed.")

    role = claims.get("role") or "user"
    if role not in {"user", "moderator", "admin"}:
        role = "user"
    return {
        "userId": claims.get("sub"),
        "email": email,
        "displayName": claims.get("name") or "",
        "role": role,
    }


async def _cache_get(key: str) -> Any | None:
    if os.getenv("VERCEL") == "1" and _runtime_cache:
        return await _runtime_cache.get(key)
    entry = _local_cache.get(key)
    if not entry:
        return None
    expires_at, value = entry
    if expires_at <= time.time():
        _local_cache.pop(key, None)
        return None
    return value


async def _cache_set(key: str, value: Any, ttl: int = _TREE_TTL_SECONDS) -> None:
    if os.getenv("VERCEL") == "1" and _runtime_cache:
        await _runtime_cache.set(key, value, {"ttl": ttl, "name": "Kenset Hugging Face tree"})
    else:
        _local_cache[key] = (time.time() + ttl, value)


async def _cache_delete(key: str) -> None:
    if os.getenv("VERCEL") == "1" and _runtime_cache:
        await _runtime_cache.delete(key)
    else:
        _local_cache.pop(key, None)


async def _cached_tree() -> dict[str, Any] | None:
    try:
        cached = await _cache_get(_TREE_KEY)
        if isinstance(cached, dict) and isinstance(cached.get("items"), list):
            return cached

        manifest = await _cache_get(_TREE_KEY + ":manifest")
        if not isinstance(manifest, dict) or not isinstance(manifest.get("revision"), str):
            return None
        pages: list[dict[str, Any]] = []
        for page_number in range(int(manifest.get("pages", 0))):
            page = await _cache_get(f"{_TREE_PAGE_PREFIX}{manifest['revision']}:{page_number}")
            if not isinstance(page, list):
                return None
            pages.append({"items": page})
        return {"generatedAt": manifest.get("generatedAt"), "items": [item for page in pages for item in page["items"]]}
    except Exception as exc:
        logger.warning("Runtime Cache read failed; fetching the tree from the Worker (%s)", type(exc).__name__)
        return None


async def _store_tree(snapshot: dict[str, Any]) -> None:
    items = snapshot.get("items", [])
    serialized = _json_bytes(snapshot)
    if len(serialized) <= _CACHE_ITEM_BUDGET:
        await _cache_set(_TREE_KEY, snapshot)
        return

    # Keep each cache object below Vercel's 2 MB item limit. Publish the manifest last,
    # so readers never see a revision before all its pages have been written.
    revision = hashlib.sha256(serialized).hexdigest()[:20]
    pages: list[list[dict[str, Any]]] = []
    page: list[dict[str, Any]] = []
    page_bytes = 2
    for item in items:
        item_size = len(_json_bytes(item)) + (1 if page else 0)
        if page and page_bytes + item_size > _CACHE_ITEM_BUDGET:
            pages.append(page)
            page = []
            page_bytes = 2
        page.append(item)
        page_bytes += item_size
    if page:
        pages.append(page)

    for index, items_page in enumerate(pages):
        await _cache_set(f"{_TREE_PAGE_PREFIX}{revision}:{index}", items_page)
    await _cache_delete(_TREE_KEY)
    await _cache_set(
        _TREE_KEY + ":manifest",
        {"revision": revision, "pages": len(pages), "generatedAt": snapshot.get("generatedAt")},
    )


def _worker_service_headers(method: str, path: str, body: bytes = b"") -> dict[str, str]:
    secret = os.getenv("WORKER_SERVICE_HMAC_SECRET")
    if not secret:
        _error(503, "WORKER_NOT_CONFIGURED", "The file service is not configured.")
    timestamp = str(int(time.time()))
    body_hash = hashlib.sha256(body).hexdigest()
    canonical = f"{timestamp}\n{method.upper()}\n{path}\n{body_hash}".encode("utf-8")
    signature = hmac.new(secret.encode("utf-8"), canonical, hashlib.sha256).digest()
    return {
        "X-Worker-Timestamp": timestamp,
        "X-Worker-Service-Signature": _b64url(signature),
    }


async def _fetch_tree_from_worker() -> dict[str, Any]:
    worker_base = _worker_base_url()
    route = "/internal/tree"
    headers = _worker_service_headers("GET", route)
    try:
        async with httpx.AsyncClient(timeout=45.0, follow_redirects=False) as client:
            response = await client.get(worker_base + route, headers=headers)
    except httpx.HTTPError as exc:
        logger.error("Worker tree request failed (%s)", type(exc).__name__)
        _error(502, "TREE_SOURCE_UNAVAILABLE", "The file list could not be refreshed.")
    if response.status_code != 200:
        logger.error("Worker tree request returned HTTP %s", response.status_code)
        _error(502, "TREE_SOURCE_UNAVAILABLE", "The file list could not be refreshed.")
    try:
        body = response.json()
        snapshot = body.get("data")
        if not isinstance(snapshot, dict) or not isinstance(snapshot.get("items"), list):
            raise ValueError("invalid tree response")
        return snapshot
    except (ValueError, TypeError) as exc:
        logger.error("Worker returned an invalid tree response (%s)", type(exc).__name__)
        _error(502, "TREE_SOURCE_INVALID", "The file list could not be refreshed.")


async def _get_tree(force_refresh: bool = False) -> dict[str, Any]:
    if not force_refresh:
        try:
            cached = await _cached_tree()
            if cached is not None:
                return cached
        except Exception as exc:
            logger.warning("Tree cache read failed; fetching a fresh tree (%s)", type(exc).__name__)
    snapshot = await _fetch_tree_from_worker()
    try:
        await _store_tree(snapshot)
    except Exception as exc:
        logger.warning("Tree fetched but could not be cached (%s)", type(exc).__name__)
    return snapshot


def _safe_path(value: str) -> str:
    path = value.strip()
    if (
        not path
        or len(path) > 1024
        or path.startswith("/")
        or "\\" in path
        or "\x00" in path
        or any(segment in {"", ".", ".."} for segment in path.split("/"))
    ):
        _error(400, "INVALID_PATH", "The file path is invalid.")
    return path


def _make_download_grant(user_id: str, path: str, hf_path: str, disposition: str) -> str:
    secret = os.getenv("GRANT_HMAC_SECRET")
    if not secret:
        _error(503, "DOWNLOADS_NOT_CONFIGURED", "Downloads are not configured.")
    payload = {
        "purpose": "download",
        "file": path,
        "hfPath": hf_path,
        "method": "GET",
        "exp": int(time.time()) + 30 * 60,
        "sub": user_id,
        "disposition": disposition,
    }
    encoded = _b64url(_json_bytes(payload))
    signature = hmac.new(secret.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
    return f"{encoded}.{_b64url(signature)}"


async def _rate_limit(key: str, maximum: int, seconds: int) -> tuple[bool, int]:
    """Best-effort shared invite throttling; Clerk also enforces its API limit."""
    hashed_key = hashlib.sha256(key.encode("utf-8")).hexdigest()
    cache_key = f"kenset:invite-limit:{hashed_key}"
    now = time.time()
    try:
        current = await _cache_get(cache_key)
        if isinstance(current, dict):
            count = int(current.get("count", 0))
            expires_at = float(current.get("expiresAt", now + seconds))
        else:
            count, expires_at = 0, now + seconds
        retry_after = max(1, int(expires_at - now))
        if count >= maximum:
            return False, retry_after
        await _cache_set(cache_key, {"count": count + 1, "expiresAt": expires_at}, max(1, retry_after))
        return True, retry_after
    except Exception as exc:
        logger.warning("Invite throttle unavailable (%s)", type(exc).__name__)
        # A serverless instance-local fallback limits a burst if Runtime Cache is unavailable.
        count, expires_at = _local_limits.get(cache_key, (now + seconds, 0))
        if expires_at <= now:
            expires_at, count = now + seconds, 0
        if count >= maximum:
            return False, max(1, int(expires_at - now))
        _local_limits[cache_key] = (expires_at, count + 1)
        return True, max(1, int(expires_at - now))


@app.get("/api/v1/health")
async def health() -> dict[str, Any]:
    return {"data": {"ok": True, "service": "kenset-api"}}


@app.get("/api/v1/public-config")
async def public_config() -> dict[str, Any]:
    publishable_key = os.getenv("CLERK_PUBLISHABLE_KEY", "").strip()
    if not publishable_key:
        _error(503, "AUTH_NOT_CONFIGURED", "Clerk authentication is not configured for this environment.")
    try:
        frontend_api_url = _clerk_frontend_api_url(publishable_key)
    except RuntimeError:
        _error(503, "AUTH_NOT_CONFIGURED", "Clerk authentication is not configured for this environment.")
    return {"data": {"publishableKey": publishable_key, "frontendApiUrl": frontend_api_url}}


@app.post("/api/v1/auth/invitations", status_code=202)
async def request_invitation(request: Request) -> JSONResponse:
    try:
        body = await request.json()
    except Exception:
        _error(400, "INVALID_REQUEST", "Send a JSON body with an email address.")
    email = body.get("email") if isinstance(body, dict) else None
    if not isinstance(email, str):
        _error(400, "INVALID_EMAIL", "Enter a valid email address.")
    email = email.strip().lower()
    if len(email) > 320 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        _error(400, "INVALID_EMAIL", "Enter a valid email address.")
    domain = os.getenv("ALLOWED_SIGNUP_DOMAIN", "nitk.edu.in").strip().lower().lstrip("@")
    if email.rsplit("@", 1)[1] != domain:
        _error(403, "EMAIL_DOMAIN_NOT_ALLOWED", f"Use an email address ending in @{domain}.")

    client_ip = request.headers.get("x-forwarded-for", "unknown").split(",", 1)[0].strip()
    ip_allowed, ip_retry = await _rate_limit(f"ip:{client_ip}", maximum=20, seconds=3600)
    email_allowed, email_retry = await _rate_limit(f"email:{email}", maximum=1, seconds=600)
    if not ip_allowed or not email_allowed:
        retry = ip_retry if not ip_allowed else email_retry
        return JSONResponse(
            {"error": {"code": "RATE_LIMITED", "message": "Please wait before requesting another invitation."}},
            status_code=429,
            headers={"Retry-After": str(retry)},
        )

    secret_key = os.getenv("CLERK_SECRET_KEY")
    if not secret_key:
        _error(503, "AUTH_NOT_CONFIGURED", "Clerk invitations are not configured.")
    try:
        invitation_body: dict[str, Any] = {
            "email_address": email,
            "notify": True,
            "public_metadata": {"role": "user"},
        }
        app_base_url = os.getenv("PUBLIC_APP_URL", "").strip().rstrip("/")
        parsed_app_url = urlsplit(app_base_url)
        local_http = parsed_app_url.scheme == "http" and parsed_app_url.hostname in {"localhost", "127.0.0.1"}
        secure_remote = parsed_app_url.scheme == "https" and bool(parsed_app_url.hostname)
        if (
            not (local_http or secure_remote)
            or parsed_app_url.username
            or parsed_app_url.password
            or parsed_app_url.path not in {"", "/"}
            or parsed_app_url.query
            or parsed_app_url.fragment
            or parsed_app_url.hostname.lower() == "your-vercel-domain.vercel.app"
        ):
            _error(503, "INVITATION_REDIRECT_NOT_CONFIGURED", "Invitations are not configured for this app URL.")
        invitation_body["redirect_url"] = f"{parsed_app_url.scheme}://{parsed_app_url.netloc}/signup"
        async with httpx.AsyncClient(timeout=12.0) as client:
            response = await client.post(
                "https://api.clerk.com/v1/invitations",
                headers={"Authorization": f"Bearer {secret_key}", "Content-Type": "application/json"},
                json=invitation_body,
            )
    except httpx.HTTPError as exc:
        logger.error("Clerk invitation request failed (%s)", type(exc).__name__)
        _error(502, "INVITATION_SERVICE_UNAVAILABLE", "The invitation could not be sent right now.")

    if response.status_code == 429:
        retry = response.headers.get("retry-after", "60")
        return JSONResponse(
            {"error": {"code": "RATE_LIMITED", "message": "Please wait before requesting another invitation."}},
            status_code=429,
            headers={"Retry-After": retry},
        )
    if response.status_code >= 400:
        # Existing accounts and pending invitations get the same response to avoid account discovery.
        if response.status_code in (400, 409, 422):
            return JSONResponse(
                {"data": {"message": "If this address is eligible, check its inbox for an invitation."}},
                status_code=202,
            )
        logger.error("Clerk invitation API returned HTTP %s", response.status_code)
        _error(502, "INVITATION_SERVICE_UNAVAILABLE", "The invitation could not be sent right now.")

    return JSONResponse(
        {"data": {"message": "If this address is eligible, check its inbox for an invitation."}},
        status_code=202,
    )


@app.get("/api/v1/me")
async def current_user(request: Request) -> dict[str, Any]:
    return {"data": _session_user(request)}


@app.get("/api/v1/files")
async def files(request: Request) -> dict[str, Any]:
    _session_user(request)
    snapshot = await _get_tree()
    items = []
    for item in snapshot.get("items", []):
        path = item.get("path")
        if not isinstance(path, str) or path.startswith("pending/"):
            continue
        extension = Path(path).suffix.lower()
        items.append(
            {
                "name": path.rsplit("/", 1)[-1],
                "path": path,
                "type": "file",
                "sizeBytes": int(item.get("sizeBytes") or 0),
                "contentType": MIME_TYPES.get(extension, "application/octet-stream"),
            }
        )
    return {"data": {"items": items, "nextCursor": None, "generatedAt": snapshot.get("generatedAt")}}


@app.get("/api/v1/changelog")
async def changelog(request: Request) -> dict[str, Any]:
    _session_user(request)
    path = Path(__file__).parent / "changelog.json"
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        payload = {"generated": None, "windowDays": 0, "totalNew": 0, "days": []}
    return {"data": {"items": payload}}


@app.get("/api/v1/links")
async def links(request: Request) -> dict[str, Any]:
    _session_user(request)
    path = Path(__file__).parent / "data" / "links.json"
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        payload = []
    items = payload if isinstance(payload, list) else payload.get("items", []) if isinstance(payload, dict) else []
    return {"data": {"items": items}}


@app.post("/api/v1/download-grants")
async def download_grants(request: Request) -> dict[str, Any]:
    user = _session_user(request)
    try:
        body = await request.json()
    except Exception:
        _error(400, "INVALID_REQUEST", "Send a JSON body with a file path.")
    path = body.get("path") if isinstance(body, dict) else None
    if not isinstance(path, str):
        _error(400, "INVALID_PATH", "A file path is required.")
    path = _safe_path(path)
    snapshot = await _get_tree()
    item = next((entry for entry in snapshot.get("items", []) if entry.get("path") == path), None)
    if item is None or path.startswith("pending/"):
        _error(404, "FILE_NOT_FOUND", "That file is not in the published file list.")
    hf_path = item.get("hfPath")
    if not isinstance(hf_path, str) or not hf_path:
        _error(502, "TREE_ENTRY_INVALID", "The file entry is missing its Hugging Face path.")

    extension = Path(path).suffix.lower()
    content_type = MIME_TYPES.get(extension, "application/octet-stream")
    requested_disposition = body.get("disposition", "attachment")
    if requested_disposition not in {"inline", "attachment"}:
        _error(400, "INVALID_DISPOSITION", "Disposition must be inline or attachment.")
    inline_types = {"application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp"}
    disposition = "inline" if requested_disposition == "inline" and content_type in inline_types else "attachment"
    grant = _make_download_grant(user["userId"], path, hf_path, disposition)
    worker_base = _worker_base_url()
    download_url = f"{worker_base}/dl?file={quote(path, safe='')}&grant={quote(grant, safe='')}"
    expires_at = datetime.fromtimestamp(time.time() + 30 * 60, timezone.utc).isoformat().replace("+00:00", "Z")
    return {"data": {"downloadUrl": download_url, "expiresAt": expires_at}}


@app.get("/api/v1/internal/refresh-tree")
async def scheduled_tree_refresh(request: Request) -> dict[str, Any]:
    expected = os.getenv("CRON_SECRET")
    if not expected:
        _error(503, "CRON_NOT_CONFIGURED", "The scheduled tree refresh is not configured.")
    provided = request.headers.get("authorization", "")
    if not hmac.compare_digest(provided, f"Bearer {expected}"):
        _error(401, "UNAUTHORIZED", "A valid scheduled-job secret is required.")
    snapshot = await _get_tree(force_refresh=True)
    return {"data": {"refreshedAt": snapshot.get("generatedAt"), "fileCount": len(snapshot.get("items", []))}}


@app.post("/api/v1/admin/refresh-tree")
async def admin_tree_refresh(request: Request) -> dict[str, Any]:
    user = _session_user(request)
    if user.get("role") != "admin":
        _error(403, "FORBIDDEN", "Admin access is required.")
    snapshot = await _get_tree(force_refresh=True)
    return {"data": {"refreshedAt": snapshot.get("generatedAt"), "fileCount": len(snapshot.get("items", []))}}


# Vercel promotes these files to its static CDN. The build script only copies
# explicitly public frontend files and never copies the private file manifest.
public_dir = Path(__file__).parent / "public"

# `public/` is generated and ignored, so a fresh checkout may not have it when
# Vercel dev imports the app. Build it before mounting static files in that case.
if not (public_dir / "index.html").is_file():
    from scripts.build_vercel_frontend import main as build_frontend

    build_frontend()

# Keep the short page URLs working in local ASGI development too. Vercel's
# rewrites provide these routes at deployment, but a plain FastAPI/static
# fallback otherwise serves 404.html for paths such as /login.
_PAGE_ROUTES = {
    "dashboard": "dashboard.html",
    "login": "login.html",
    "signup": "signup.html",
    "browse": "browse.html",
    "about": "about.html",
    "contributors": "contributors.html",
    "profile": "profile.html",
    "links": "links.html",
    "changelog": "changelog.html",
}


def _page_endpoint(filename: str):
    async def serve_page() -> FileResponse:
        page_path = public_dir / "pages" / filename
        if not page_path.is_file():
            raise HTTPException(status_code=404, detail="Page not found")
        return FileResponse(page_path, media_type="text/html")

    return serve_page


for _route_name, _filename in _PAGE_ROUTES.items():
    _endpoint = _page_endpoint(_filename)
    app.add_api_route(f"/{_route_name}", _endpoint, methods=["GET"], include_in_schema=False)
    app.add_api_route(f"/{_route_name}/", _endpoint, methods=["GET"], include_in_schema=False)

if hasattr(app, "frontend"):
    app.frontend("/", directory=str(public_dir), fallback="auto")  # type: ignore[attr-defined]
else:
    from fastapi.staticfiles import StaticFiles

    app.mount("/", StaticFiles(directory=str(public_dir), html=True), name="frontend")
