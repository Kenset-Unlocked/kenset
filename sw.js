/* ── Kenset Service Worker ── */
const CACHE_NAME = 'kenset-v1';
const RUNTIME_CACHE = 'kenset-runtime-v1';
const HF_CACHE = 'kenset-hf-v1';

// Core assets: HTML paths are network-first; static assets are stale-while-revalidate
const CORE_ASSETS = [
    '/',
    '/index.html',
    '/components/template.html',
    '/js/app.js',
    '/js/theme.js',
    '/css/themes.css',
    '/css/style.css',
    '/js/maintenance.js',
    '/js/auth-guard.js',
    '/js/clerk-auth.js',
    '/data/contributors.json',
    '/manifest.json',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/about/',
    '/about/index.html',
    '/contributors/',
    '/contributors/index.html'
];

function isHtmlPath(pathname) {
    return pathname === '/' || pathname.endsWith('/') || pathname.endsWith('.html');
}

// External origins allowed for runtime caching
const HF_ORIGIN = 'huggingface.co';
const GOOGLE_FONTS_ORIGIN = 'fonts.googleapis.com';
const CDN_ORIGINS = ['cdnjs.cloudflare.com', 'fonts.gstatic.com'];

// Content-Types that are safe to cache. Anything that could be parsed as
// script/HTML when served from an attacker-controlled origin is REJECTED
// here. (M8 in audit.)
const HF_SAFE_TYPES = [
    /^image\//, /^video\//, /^audio\//,
    /^application\/pdf$/, /^application\/zip$/,
    /^application\/octet-stream$/, /^application\/x-7z-compressed$/,
    /^application\/x-rar-compressed$/, /^application\/x-tar$/,
    /^application\/x-gzip$/, /^text\/plain$/,
    /^application\/json$/, /^application\/x-ndjson$/
];
function isSafeContentType(res) {
    const ct = (res.headers.get('Content-Type') || '').toLowerCase().split(';')[0].trim();
    if (!ct) return false; // refuse opaque responses
    return HF_SAFE_TYPES.some(re => re.test(ct));
}

const RUNTIME_SAFE_TYPES = [
    /^text\/css$/,
    /^application\/javascript$/,
    /^text\/javascript$/,
    /^application\/x-javascript$/,
    /^font\//,
    /^application\/font-/,
    /^application\/vnd\.ms-fontobject$/,
    /^image\//,
    /^application\/json$/
];
function isSafeRuntimeType(res) {
    const ct = (res.headers.get('Content-Type') || '').toLowerCase().split(';')[0].trim();
    if (!ct) return false;
    return RUNTIME_SAFE_TYPES.some(re => re.test(ct));
}

// Cache size cap to prevent unbounded growth (storage exhaustion / DoS). (M9)
const HF_CACHE_MAX = 200;        // entries
const RUNTIME_CACHE_MAX = 60;
async function trimCache(cacheName, max) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= max) return;
    // Oldest first: delete until under cap. Cache.keys() returns in insertion order.
    const excess = keys.length - max;
    for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}

self.addEventListener('install', e => {
    e.waitUntil(
        caches.open(CACHE_NAME).then(cache =>
            Promise.all(
                CORE_ASSETS.map(path =>
                    fetch(path, { cache: 'reload' })
                        .then(res => (res.ok ? cache.put(path, res) : null))
                        .catch(() => null)
                )
            )
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys().then(keys => Promise.all(
            keys.filter(k => k !== CACHE_NAME && k !== RUNTIME_CACHE && k !== HF_CACHE)
                .map(k => caches.delete(k))
        )).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', e => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Only handle http(s); never let the SW proxy blob:, data:, chrome-extension:.
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

    // Private API responses must always come from the server. Never serve or
    // store a cached file list, session result, or signed download grant.
    if (url.origin === self.location.origin && url.pathname.startsWith('/api/v1/')) return;

    // Bypass Service Worker for Range requests (like video/audio streams in Safari/Firefox)
    if (req.headers.has('range')) return;

    // Never intercept maintenance flag checks
    const pathLower = url.pathname.toLowerCase();
    if (pathLower === '/maintenance.json') return;

    // Bypass service worker for archive/large downloads and media to prevent browser buffer corruption & range issues
    if (
        pathLower.endsWith('.zip') ||
        pathLower.endsWith('.rar') ||
        pathLower.endsWith('.7z') ||
        pathLower.endsWith('.tar') ||
        pathLower.endsWith('.gz') ||
        pathLower.endsWith('.mp4') ||
        pathLower.endsWith('.webm') ||
        pathLower.endsWith('.mov') ||
        pathLower.endsWith('.mp3') ||
        pathLower.endsWith('.wav') ||
        pathLower.endsWith('.ogg')
    ) {
        return;
    }

    // Navigation & same-origin HTML requests: network-first (revalidating HTTP cache), fall back to cache
    if (req.mode === 'navigate' || (url.origin === self.location.origin && isHtmlPath(url.pathname))) {
        e.respondWith(
            fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
                if (res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then(c => c.put(req, copy));
                }
                return res;
            }).catch(() => caches.match(req).then(r => r || caches.match('/index.html') || caches.match('/')))
        );
        return;
    }

    // HuggingFace files: cache-first with size cap and Content-Type allow-list.
    // A malicious dataset entry cannot smuggle HTML/JS into our cache. (M8/M9)
    if (url.hostname.includes(HF_ORIGIN)) {
        e.respondWith(
            caches.open(HF_CACHE).then(cache =>
                cache.match(req).then(cached => {
                    if (cached) return cached;
                    return fetch(req).then(res => {
                        if (res.ok && isSafeContentType(res)) {
                            cache.put(req, res.clone());
                            trimCache(HF_CACHE, HF_CACHE_MAX);
                        }
                        return res;
                    }).catch(() => cached || new Response('', { status: 504 }));
                })
            )
        );
        return;
    }

    // Core static assets (CSS/JS/JSON/icons): stale-while-revalidate
    // ignoreSearch ensures ?v=9.0 matches the precached path.
    if (CORE_ASSETS.includes(url.pathname)) {
        e.respondWith(
            caches.open(CACHE_NAME).then(cache =>
                cache.match(req, { ignoreSearch: true }).then(cached => {
                    const fetchPromise = fetch(req).then(res => {
                        if (res.ok) cache.put(url.pathname, res.clone());
                        return res;
                    }).catch(() => cached);
                    return cached || fetchPromise;
                })
            )
        );
        return;
    }

    // CDN scripts (jszip, fuse, md5, pdf.js, fonts): cache-first, size-capped
    if (CDN_ORIGINS.some(o => url.hostname.includes(o)) || url.hostname.includes(GOOGLE_FONTS_ORIGIN)) {
        e.respondWith(
            caches.open(RUNTIME_CACHE).then(cache =>
                cache.match(req).then(cached => {
                    if (cached) return cached;
                    return fetch(req).then(res => {
                        if (res.ok && isSafeRuntimeType(res)) {
                            cache.put(req, res.clone());
                            trimCache(RUNTIME_CACHE, RUNTIME_CACHE_MAX);
                        }
                        return res;
                    }).catch(() => cached || new Response('', { status: 504 }));
                })
            )
        );
        return;
    }

    // Everything else: network with cache fallback (passthrough)
    e.respondWith(
        fetch(req).catch(() => caches.match(req))
    );
});

self.addEventListener('message', e => {
    if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
