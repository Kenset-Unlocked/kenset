const encoder = new TextEncoder();

const MIME_TYPES = {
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
};

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

function base64UrlToBytes(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
}

async function verifyHmac(secret, message, signature) {
  try {
    return await crypto.subtle.verify("HMAC", await importHmacKey(secret), base64UrlToBytes(signature), encoder.encode(message));
  } catch {
    return false;
  }
}

function parseNextLink(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(/,(?=\s*<)/)) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="?next"?/i);
    if (match) return match[1];
  }
  return null;
}

function validHfTreeUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" && url.hostname === "huggingface.co" && url.pathname.startsWith("/api/datasets/");
  } catch {
    return false;
  }
}

async function getHuggingFaceTree(env) {
  if (!env.HF_DATASET_REPO_ID || !env.HF_READ_TOKEN) throw new Error("Hugging Face tree configuration is missing");
  const repoId = env.HF_DATASET_REPO_ID.trim();
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoId)) throw new Error("Invalid dataset repository ID");

  let nextUrl = `https://huggingface.co/api/datasets/${repoId}/tree/main?recursive=true&expand=false&limit=1000`;
  const found = new Map();
  let pageCount = 0;
  while (nextUrl) {
    if (!validHfTreeUrl(nextUrl) || pageCount >= 100) throw new Error("Invalid or overlong Hugging Face tree pagination");
    pageCount += 1;
    const response = await fetch(nextUrl, {
      headers: { Authorization: `Bearer ${env.HF_READ_TOKEN}`, Accept: "application/json" },
      redirect: "follow",
    });
    if (!response.ok) throw new Error(`Hugging Face tree request returned HTTP ${response.status}`);

    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error("Hugging Face returned an invalid tree page");
    for (const entry of entries) {
      if (!entry || entry.type !== "file" || typeof entry.path !== "string") continue;
      const hfPath = entry.path.replace(/^\/+/, "");
      const path = hfPath.startsWith("Files/") ? hfPath.slice("Files/".length) : hfPath;
      if (!path || path.startsWith("pending/") || path === "README.md" || path === ".gitattributes" || path === "CNAME") continue;
      if (path.split("/").some((segment) => segment === ".." || segment === "." || segment === "")) continue;
      found.set(path, { path, hfPath, sizeBytes: Number.isFinite(entry.size) ? entry.size : 0 });
    }
    nextUrl = parseNextLink(response.headers.get("link"));
  }

  const items = [...found.values()].sort((a, b) => a.path.localeCompare(b.path));
  return { generatedAt: new Date().toISOString(), items };
}

async function verifyServiceRequest(request, env) {
  const secret = env.WORKER_SERVICE_HMAC_SECRET;
  const timestamp = request.headers.get("X-Worker-Timestamp") || "";
  const signature = request.headers.get("X-Worker-Service-Signature") || "";
  const timestampSeconds = Number(timestamp);
  if (!secret || !signature || !Number.isInteger(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > 300) return false;
  const url = new URL(request.url);
  const bodyHash = await crypto.subtle.digest("SHA-256", new Uint8Array());
  const bodyHashHex = [...new Uint8Array(bodyHash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return verifyHmac(secret, `${timestamp}\n${request.method.toUpperCase()}\n${url.pathname}\n${bodyHashHex}`, signature);
}

async function verifyDownloadGrant(grant, env) {
  const secret = env.GRANT_HMAC_SECRET;
  if (!secret || typeof grant !== "string") return null;
  const parts = grant.split(".");
  if (parts.length !== 2) return null;
  if (!(await verifyHmac(secret, parts[0], parts[1]))) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0])));
    if (
      payload.purpose !== "download" ||
      payload.method !== "GET" ||
      !Number.isInteger(payload.exp) ||
      payload.exp < Math.floor(Date.now() / 1000) ||
      typeof payload.file !== "string" ||
      typeof payload.hfPath !== "string" ||
      typeof payload.sub !== "string" ||
      !["inline", "attachment"].includes(payload.disposition)
    ) return null;
    return payload;
  } catch {
    return null;
  }
}

function validFilePath(path) {
  return typeof path === "string" && path.length > 0 && path.length <= 1024 &&
    !path.startsWith("/") && !path.includes("\\") && !path.includes("\0") &&
    !path.split("/").some((segment) => segment === "" || segment === "." || segment === "..");
}

function contentTypeFor(path) {
  const dot = path.lastIndexOf(".");
  const extension = dot === -1 ? "" : path.slice(dot).toLowerCase();
  return MIME_TYPES[extension] || "application/octet-stream";
}

function safeFilename(path) {
  const raw = path.split("/").pop() || "download";
  const sanitized = raw.replace(/[\r\n"\\]/g, "_").slice(0, 180) || "download";
  const fallback = sanitized.replace(/[^\x20-\x7E]/g, "_");
  const encoded = encodeURIComponent(sanitized).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowedOrigins = (env.ALLOWED_ORIGIN || "").split(",").map((value) => value.trim()).filter(Boolean);
  if (!origin || !allowedOrigins.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Range",
    "Access-Control-Expose-Headers": "Content-Type, Content-Length, Content-Range, Accept-Ranges, Content-Disposition",
    "Vary": "Origin",
  };
}

async function handleDownload(request, env, url) {
  if (request.method !== "GET") {
    return jsonResponse({ error: { code: "METHOD_NOT_ALLOWED", message: "Use GET." } }, 405, { Allow: "GET, OPTIONS" });
  }
  const file = url.searchParams.get("file") || "";
  const grant = url.searchParams.get("grant") || "";
  if (!validFilePath(file) || file.startsWith("pending/")) {
    return jsonResponse({ error: { code: "INVALID_PATH", message: "The file path is invalid." } }, 400);
  }
  const payload = await verifyDownloadGrant(grant, env);
  if (!payload || payload.file !== file || !validFilePath(payload.hfPath) || payload.hfPath.startsWith("pending/")) {
    return jsonResponse({ error: { code: "INVALID_GRANT", message: "The download grant is invalid or expired." } }, 401);
  }
  if (!env.HF_DATASET_REPO_ID || !env.HF_READ_TOKEN) {
    return jsonResponse({ error: { code: "FILE_SERVICE_NOT_CONFIGURED", message: "The file service is not configured." } }, 503);
  }

  const [owner, repository] = env.HF_DATASET_REPO_ID.split("/");
  const encodedPath = payload.hfPath.split("/").map(encodeURIComponent).join("/");
  const hfUrl = `https://huggingface.co/datasets/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/resolve/main/${encodedPath}`;
  const upstreamHeaders = new Headers({ Authorization: `Bearer ${env.HF_READ_TOKEN}` });
  const range = request.headers.get("Range");
  if (range) upstreamHeaders.set("Range", range);

  let upstream;
  try {
    upstream = await fetch(hfUrl, { method: "GET", headers: upstreamHeaders, redirect: "follow" });
  } catch {
    return jsonResponse({ error: { code: "UPSTREAM_UNAVAILABLE", message: "Hugging Face could not be reached." } }, 502);
  }
  if (upstream.status === 404) return jsonResponse({ error: { code: "FILE_NOT_FOUND", message: "The file is no longer available." } }, 404);
  if (!upstream.ok && upstream.status !== 206) {
    return jsonResponse({ error: { code: "UPSTREAM_FAILURE", message: "Hugging Face could not serve this file." } }, 502);
  }

  const contentType = contentTypeFor(payload.file);
  const inlineTypes = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp"]);
  const disposition = payload.disposition === "inline" && inlineTypes.has(contentType) ? "inline" : "attachment";
  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Disposition": `${disposition}; ${safeFilename(payload.file)}`,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": upstream.headers.get("Accept-Ranges") || "bytes",
    ...corsHeaders(request, env),
  });
  for (const name of ["Content-Length", "Content-Range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (url.pathname === "/internal/tree" && request.method === "GET") {
      if (!(await verifyServiceRequest(request, env))) {
        return jsonResponse({ error: { code: "UNAUTHORIZED", message: "A valid service signature is required." } }, 401);
      }
      try {
        return jsonResponse({ data: await getHuggingFaceTree(env) });
      } catch (error) {
        console.error("Hugging Face tree refresh failed:", error instanceof Error ? error.message : "unknown error");
        return jsonResponse({ error: { code: "TREE_SOURCE_UNAVAILABLE", message: "The file tree could not be read." } }, 502);
      }
    }
    if (url.pathname === "/dl") return handleDownload(request, env, url);
    if (url.pathname === "/health") return jsonResponse({ data: { ok: true, service: "kenset-downloads" } });
    return jsonResponse({ error: { code: "NOT_FOUND", message: "Route not found." } }, 404);
  },
};
