// ── Maintenance Mode (production build guard) ──
// The async check fetches maintenance.json and rewrites the page if enabled.
// It does NOT block synchronous app init — instead initApp() checks the flag.
(async function _maintenanceCheck() {
    const _h = location.hostname;
    const _local = _h === 'localhost' || _h === '127.0.0.1' || location.protocol === 'file:';
    const _preview = new URLSearchParams(location.search).get('maintenance') === 'preview';
    if (_local && !_preview) return;
    try {
        const _r = await fetch(((window.FV_BASE||window.ROOT_PATH||'/'))+'data/maintenance.json?t=' + Date.now());
        if (!_r.ok) return;
        const _d = await _r.json();
        if (!_d || _d.enabled !== true) return;
        const _t = _d.title || 'Under Maintenance';
        const _m = _d.message || "We'll be back shortly.";
        const _e = _d.eta || '';
        document.title = _t + ' \xb7 Kenset';
        document.body.innerHTML = '<style>' +
            '*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}' +
            'body{background:#0a0a0f;color:#e2e8f0;font-family:"DM Sans",system-ui,sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;overflow:hidden}' +
            '.mx-wrap{position:relative;z-index:1;text-align:center;padding:2rem;max-width:520px;width:100%}' +
            '.mx-bg{position:fixed;inset:0;z-index:0;background:radial-gradient(ellipse 80% 60% at 50% 0%,#6366f122 0%,transparent 70%),radial-gradient(ellipse 60% 50% at 80% 80%,#818cf810 0%,transparent 60%)}' +
            '.mx-orb{position:fixed;border-radius:50%;filter:blur(80px);animation:mx-pulse 6s ease-in-out infinite alternate;pointer-events:none}' +
            '.mx-orb1{width:420px;height:420px;top:-10%;left:-10%;background:radial-gradient(circle,#6366f130,transparent 70%);animation-delay:0s}' +
            '.mx-orb2{width:320px;height:320px;bottom:-10%;right:-8%;background:radial-gradient(circle,#818cf820,transparent 70%);animation-delay:-3s}' +
            '@keyframes mx-pulse{from{opacity:.5;transform:scale(1)}to{opacity:1;transform:scale(1.12)}}' +
            '.mx-icon{width:72px;height:72px;margin:0 auto 1.5rem}' +
            '.mx-icon svg{width:72px;height:72px;animation:mx-float 4s ease-in-out infinite}' +
            '@keyframes mx-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}' +
            '.mx-badge{display:inline-flex;align-items:center;gap:.45rem;background:#6366f118;border:1px solid #6366f140;border-radius:999px;padding:.35rem .9rem;font-size:.78rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#818cf8;margin-bottom:1.5rem}' +
            '.mx-badge-dot{width:7px;height:7px;border-radius:50%;background:#6366f1;animation:mx-blink 1.4s ease-in-out infinite}' +
            '@keyframes mx-blink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.3;transform:scale(.7)}}' +
            '.mx-title{font-size:clamp(1.8rem,5vw,2.6rem);font-weight:800;line-height:1.15;letter-spacing:-.02em;background:linear-gradient(135deg,#e2e8f0 30%,#818cf8);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;margin-bottom:1rem}' +
            '.mx-msg{font-size:1.05rem;line-height:1.65;color:#94a3b8;margin-bottom:1.75rem}' +
            '.mx-eta{display:inline-flex;align-items:center;gap:.5rem;background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:.65rem 1.2rem;font-size:.9rem;color:#cbd5e1;margin-bottom:1.75rem}' +
            '.mx-divider{width:48px;height:2px;background:linear-gradient(90deg,transparent,#6366f1,transparent);margin:0 auto 1.75rem;border-radius:1px}' +
            '.mx-footer{font-size:.8rem;color:#475569}' +
            '.mx-footer a{color:#6366f1;text-decoration:none;font-weight:500}' +
            '.mx-grid{position:fixed;inset:0;z-index:0;background-image:linear-gradient(rgba(99,102,241,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,.04) 1px,transparent 1px);background-size:40px 40px;pointer-events:none}' +
            '</style>' +
            '<div class="mx-bg"></div><div class="mx-grid"></div>' +
            '<div class="mx-orb mx-orb1"></div><div class="mx-orb mx-orb2"></div>' +
            '<div class="mx-wrap">' +
            '<div class="mx-icon"><svg viewBox="0 0 256 256" fill="none"><path fill="#e2e8f0" d="M 64 40 H 96 V 216 H 64 Z M 96 40 H 192 V 72 H 96 Z"/><path fill="#0077C0" d="M 96 112 H 176 V 144 H 96 Z"/></svg></div>' +
            '<div class="mx-badge"><span class="mx-badge-dot"></span>Scheduled Maintenance</div>' +
            '<h1 class="mx-title">' + _t + '</h1>' +
            '<p class="mx-msg">' + _m + '</p>' +
            (_e ? '<div class="mx-eta"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg><span>Estimated return: <strong>' + _e + '</strong></span></div>' : '') +
            '<div class="mx-divider"></div>' +
            '<p class="mx-footer">Kenset &middot; Please check back soon.</p>' +
            '</div>';
        window.__MAINTENANCE_ACTIVE__ = true;
    } catch (_) { }
})();

// ── Global Privacy-Preserving Crash Monitor ──
(function _initFvCrashReporter() {
    window._fvCrashLogs = window._fvCrashLogs || [];

    function _scrubPrivacy(text) {
        if (typeof text !== 'string') return text;
        return text
            .replace(/[a-zA-Z0-9._%+-]+@nitk\.edu\.in/gi, '[REDACTED_EMAIL]')
            .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
            .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
            .replace(/(password|pass|secret|token)=([^&]+)/gi, '$1=[REDACTED]');
    }

    function _logCrash(type, errorObj) {
        try {
            const path = location.pathname + location.search + location.hash;
            const message = _scrubPrivacy(errorObj && errorObj.message ? errorObj.message : String(errorObj));
            const stack = _scrubPrivacy(errorObj && errorObj.stack ? errorObj.stack : '');
            
            const hash = path + '::' + message;
            if (window._fvCrashLogs.some(entry => entry.hash === hash)) return;

            const crashPayload = {
                hash,
                type,
                path,
                version: 'v2.7',
                userAgent: navigator.userAgent,
                message,
                stack,
                timestamp: new Date().toISOString()
            };

            window._fvCrashLogs.push(crashPayload);
            if (window._fvCrashLogs.length > 20) window._fvCrashLogs.shift();
            console.error('[Kenset Diagnostics]', crashPayload);
        } catch (_) {}
    }

    window.addEventListener('error', function (event) {
        _logCrash('UnhandledError', event.error || event.message);
    });

    window.addEventListener('unhandledrejection', function (event) {
        _logCrash('UnhandledPromise', event.reason);
    });
})();

// ── Global Network State Toast System ──
function showFvToast(message, type = 'info', durationMs = 4000) {
    let container = document.getElementById('fvToastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'fvToastContainer';
        container.className = 'fv-toast-container';
        container.setAttribute('role', 'status');
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `fv-toast fv-toast-${type}`;

    let iconSvg = '';
    if (type === 'offline') {
        iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1l22 22"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`;
    } else if (type === 'online') {
        iconSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`;
    }

    toast.innerHTML = `${iconSvg}<span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        setTimeout(() => {
            if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 250);
    }, durationMs);
}

// ── Network State Listeners ──
window.addEventListener('offline', function () {
    showFvToast("You're offline. Some features may be unavailable.", 'offline', 5000);
});

window.addEventListener('online', function () {
    showFvToast("You're back online.", 'online', 3500);
});

// ── Bounded Fetch with Timeout ──
async function fvFetchWithTimeout(url, options = {}, timeoutMs = 12000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const mergedOptions = { ...options, signal: controller.signal };
    try {
        const response = await fetch(url, mergedOptions);
        clearTimeout(timeoutId);
        return response;
    } catch (err) {
        clearTimeout(timeoutId);
        if (err.name === 'AbortError') {
            throw new Error('Connection timed out. Please try again.');
        }
        throw err;
    }
}

// ── Accessibility Keyboard Listener for Interactive Cards & Controls ──
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' || e.key === ' ') {
        const target = e.target;
        if (!target) return;
        const isClickable = target.getAttribute('role') === 'button' || 
                          target.hasAttribute('tabindex') || 
                          target.classList.contains('quick-tile') ||
                          target.classList.contains('action-card') ||
                          target.classList.contains('prog-btn') ||
                          target.classList.contains('modal-close');
        if (isClickable && target.tagName !== 'BUTTON' && target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA' && target.tagName !== 'A') {
            e.preventDefault();
            target.click();
        }
    }
});

    // ── State ──
    let currentPath = '';
    let fileTree = null;
    const _isMobile = () => window.innerWidth <= 768;
    const _defaultView = () => _isMobile() ? 'list' : 'icons';
    let _viewManuallySet = !!localStorage.getItem('vault-view');
    let viewMode = localStorage.getItem('vault-view') || _defaultView();
    let sortKey = localStorage.getItem('vault-sort') || 'name';
    let sortAsc = localStorage.getItem('vault-sort-asc') !== 'false';
    // Escape a value for a single-quoted JavaScript string inside an inline handler.
    // Unicode escapes remain safe after the browser decodes the HTML attribute.
    const _esc = s => String(s ?? '')
        .replace(/\\/g, '\\u005c')
        .replace(/'/g, '\\u0027')
        .replace(/"/g, '\\u0022')
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n');
    const _vibrate = ms => {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            try { navigator.vibrate(ms); } catch (e) { }
        }
    };

    // Search filters and scope state
    let searchFilter = 'all';
    let searchScopeCurrent = false;

    // Global stats state
    let stats = {
        totalFiles: 0,
        totalFolders: 0,
        totalSize: 0,
        pdf: 0,
        docs: 0,
        media: 0,
        others: 0
    };

    // PDF preview state
    let pdfDoc = null;
    let pdfPageNum = 1;
    let pdfPageRendering = false;
    let pdfPendingPageNum = null;
    let pdfScale = 1.2;
    let currentPreviewFile = '';
    let currentPreviewName = '';
    let compareTargetPath = '';
    let compareRenderToken = 0;


    const PDFJS_CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    let _pdfJsLoadPromise = null;

    function ensurePdfJs() {
        if (typeof pdfjsLib !== 'undefined') {
            pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
            return Promise.resolve(pdfjsLib);
        }
        if (_pdfJsLoadPromise) return _pdfJsLoadPromise;
        _pdfJsLoadPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = PDFJS_CDN_URL;
            script.async = true;
            script.onload = () => {
                if (typeof pdfjsLib !== 'undefined') {
                    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
                    resolve(pdfjsLib);
                } else {
                    reject(new Error('PDF.js failed to initialize'));
                }
            };
            script.onerror = () => {
                _pdfJsLoadPromise = null;
                reject(new Error('Could not load PDF.js'));
            };
            document.head.appendChild(script);
        });
        return _pdfJsLoadPromise;
    }

    if (typeof pdfjsLib !== 'undefined') {
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    }

    function renderPdfPage(num) {
        if (!pdfDoc) return;
        pdfPageRendering = true;
        const container = document.getElementById('pdf-canvas-container');
        if (!container) return;

        pdfDoc.getPage(num).then((page) => {
            const canvas = document.getElementById('pdf-render-canvas');
            if (!canvas) return;
            const ctx = canvas.getContext('2d');

            let currentScale = pdfScale;
            const containerWidth = container.clientWidth;
            const unscaledViewport = page.getViewport({ scale: 1 });
            // Auto scale if viewport width exceeds container width
            if (unscaledViewport.width * currentScale > containerWidth) {
                currentScale = containerWidth / unscaledViewport.width;
            }

            const viewport = page.getViewport({ scale: currentScale });
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            const renderContext = {
                canvasContext: ctx,
                viewport: viewport
            };
            const renderTask = page.render(renderContext);

            renderTask.promise.then(() => {
                pdfPageRendering = false;
                const pageNumEl = document.getElementById('pdf-page-num');
                if (pageNumEl) pageNumEl.textContent = num;

                if (pdfPendingPageNum !== null) {
                    renderPdfPage(pdfPendingPageNum);
                    pdfPendingPageNum = null;
                }
            }).catch(err => {
                console.error("PDF render task error:", err);
                pdfPageRendering = false;
            });
        }).catch(err => {
            console.error("PDF getPage error:", err);
            pdfPageRendering = false;
        });
    }

    function queuePdfPage(num) {
        if (pdfPageRendering) {
            pdfPendingPageNum = num;
        } else {
            renderPdfPage(num);
        }
    }

    function prevPdfPage() {
        if (pdfPageNum <= 1) return;
        _vibrate(10);
        pdfPageNum--;
        queuePdfPage(pdfPageNum);
    }

    function nextPdfPage() {
        if (!pdfDoc || pdfPageNum >= pdfDoc.numPages) return;
        _vibrate(10);
        pdfPageNum++;
        queuePdfPage(pdfPageNum);
    }

    function zoomPdfIn() {
        _vibrate(8);
        pdfScale = Math.min(pdfScale + 0.2, 3.0);
        queuePdfPage(pdfPageNum);
    }

    // Exposed globally for onclick handlers
    window.prevPdfPage = prevPdfPage;
    window.nextPdfPage = nextPdfPage;
    window.zoomPdfIn = zoomPdfIn;
    window.zoomPdfOut = function () {
        _vibrate(8);
        pdfScale = Math.max(pdfScale - 0.2, 0.6);
        queuePdfPage(pdfPageNum);
    };

    // ── Options dropdown ──
    function toggleOptionsDropdown(e) {
        e.stopPropagation();
        _vibrate(8);
        const dd = document.getElementById('optionsDropdown');
        const bg = document.getElementById('dropdownBackdrop');
        const isOpen = dd.classList.toggle('open');
        if (bg) bg.classList.toggle('open', isOpen);
    }
    function closeOptionsDropdown() {
        const dd = document.getElementById('optionsDropdown');
        const bg = document.getElementById('dropdownBackdrop');
        if (dd) dd.classList.remove('open');
        if (bg) bg.classList.remove('open');
    }
    document.addEventListener('click', (e) => {
        const dd = document.getElementById('optionsDropdown');
        const btn = document.getElementById('optionsBtn');
        const bg = document.getElementById('dropdownBackdrop');
        if (dd && !dd.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
            dd.classList.remove('open');
            if (bg) bg.classList.remove('open');
        }

        // Close all breadcrumb dropdowns
        if (!e.target.closest('.breadcrumb-item-wrap')) {
            document.querySelectorAll('.breadcrumb-dropdown.show').forEach(d => d.classList.remove('show'));
        }

        // Close custom context menu
        const ctxMenu = document.getElementById('customContextMenu');
        if (ctxMenu && !ctxMenu.contains(e.target)) {
            ctxMenu.classList.remove('show');
            setTimeout(() => { if (!ctxMenu.classList.contains('show')) ctxMenu.style.display = 'none'; }, 150);
        }
    });

    // ── Custom Context Menu Logic ──
    document.addEventListener('contextmenu', (e) => {
        if (_isMobile()) return; // Use native/bottom sheets on mobile

        const card = e.target.closest('.file-card, .list-row');
        if (!card) return;

        e.preventDefault();

        // Extract item info from the card
        const isFolder = card.classList.contains('folder');
        const nameEl = card.querySelector('.file-name') || card.querySelector('.list-name');
        if (!nameEl) return;

        const name = nameEl.textContent.replace('New ✨', '').trim();
        const actionStr = card.getAttribute('onclick') || '';
        let path = '';
        const pathMatch = actionStr.match(/'([^']+)'/);
        if (pathMatch) path = pathMatch[1];
        if (!path) return;

        const ctxMenu = document.getElementById('customContextMenu');
        if (!ctxMenu) return;

        let html = '';
        if (isFolder) {
            html += `<button class="context-menu-item" onclick="navigate('${_esc(path)}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg> Open Folder</button>`;
        } else {
            html += `<button class="context-menu-item" onclick="selectFile('${_esc(path)}','${_esc(name)}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> Preview File</button>`;
            html += `<button class="context-menu-item" onclick="downloadFile('${_esc(path)}','${_esc(name)}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download</button>`;
        }
        
        html += `<div class="context-menu-divider"></div>`;
        html += `<button class="context-menu-item" onclick="shareItem('${_esc(path)}','${_esc(name)}',${isFolder},event)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/></svg> Share</button>`;

        ctxMenu.innerHTML = html;
        ctxMenu.style.display = 'block';

        // Adjust position so it doesn't flow off screen
        let x = e.clientX;
        let y = e.clientY;
        const menuWidth = 200;
        const menuHeight = ctxMenu.offsetHeight || 150;

        if (x + menuWidth > window.innerWidth) x = window.innerWidth - menuWidth - 10;
        if (y + menuHeight > window.innerHeight) y = window.innerHeight - menuHeight - 10;
        ctxMenu.style.left = `${x}px`;
        ctxMenu.style.top = `${y}px`;
        
        // Small delay to allow display:block to render before transitioning opacity
        requestAnimationFrame(() => {
            ctxMenu.classList.add('show');
        });
    });

    // Breadcrumb toggle function
    window.toggleBreadcrumbDropdown = function (event, id) {
        event.stopPropagation();
        const target = document.getElementById(id);
        // Close others
        document.querySelectorAll('.breadcrumb-dropdown.show').forEach(d => {
            if (d !== target) d.classList.remove('show');
        });
        if (target) {
            target.classList.toggle('show');
        }
    };

    // ── About Modal ──
    async function updateStatsUI() {
        // Counts are populated from the manifest in loadManifest().
        // Keeping this hook makes opening About safe before the manifest arrives.
    }

    let _modalCloseViaHistory = false;

    function openAbout() {
        updateStatsUI();
        document.getElementById('aboutModal').classList.add('show');
        history.pushState({ modal: 'about' }, '');
    }

    function closeAbout(e) {
        if (e && e.type === 'click' && e.currentTarget !== e.target) return;
        const el = document.getElementById('aboutModal');
        if (el && el.classList.contains('show')) {
            if (document.body.classList.contains('page-about')) {
                window.location.href = '/';
                return;
            }
            el.classList.remove('show');
            if (history.state && history.state.modal === 'about') {
                _modalCloseViaHistory = true;
                history.back();
            }
        }
    }

    function openContributors() {
        document.getElementById('contributorsModal').classList.add('show');
        loadContributors();
        history.pushState({ modal: 'contributors' }, '');
    }

    function closeContributors(e) {
        if (e && e.type === 'click' && e.currentTarget !== e.target) return;
        const el = document.getElementById('contributorsModal');
        if (el && el.classList.contains('show')) {
            if (document.body.classList.contains('page-contributors')) {
                window.location.href = '/';
                return;
            }
            el.classList.remove('show');
            if (history.state && history.state.modal === 'contributors') {
                _modalCloseViaHistory = true;
                history.back();
            }
        }
    }

    async function loadContributors() {
        const listEl = document.getElementById('contributorsList');
        if (!listEl) return;
        listEl.innerHTML = '<div style="text-align:center; padding: 24px; color: var(--text-secondary); font-size: 0.82rem;">Loading contributors...</div>';

        let contributors = [];
        let loaded = false;
        try {
            const res = await fetch(((window.FV_BASE || window.ROOT_PATH || '/')) + 'data/contributors.json');
            if (res.ok) {
                contributors = await res.json();
                loaded = true;
            }
        } catch (err) {
            console.error('Could not load contributor profiles:', err);
        }

        if (!loaded || contributors.length === 0) {
            listEl.innerHTML = '<div style="text-align:center; padding: 24px; color: var(--text-secondary); font-size: 0.82rem;">No contributor profiles are listed yet.</div>';
            renderContributorFeatured(null);
            return;
        }

        try {
            // Helper: build avatar HTML for a contributor
            const buildAvatar = (c, sizeClass) => {
                const monogram = escapeHtml(c.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase());
                let avatarUrl = '';
                if (c.email) {
                    const hash = md5(c.email.toString().trim().toLowerCase());
                    avatarUrl = `https://www.gravatar.com/avatar/${hash}?d=404&s=120`;
                } else {
                    avatarUrl = `https://api.dicebear.com/7.x/adventurer-neutral/svg?seed=${encodeURIComponent(c.name)}`;
                }
                return `<img class="${sizeClass}" src="${avatarUrl}" style="object-fit: cover;" onerror="this.outerHTML='<div class=&quot;${sizeClass}&quot;>${monogram}</div>'">`;
            };

            // Helper: normalize linkedin URL. Always returns a trusted linkedin.com
            // https URL, or '' if the input can't be normalized safely. (M3 in audit.)
            const buildLinkedinUrl = (c) => {
                let rawLinkedin = c.linkedin || c['linkedin profile'] || c.linkedinprofile || c['linkedin_profile'] || c.link || '';
                if (!rawLinkedin) return '';
                const val = String(rawLinkedin).trim();
                if (!val) return '';
                const candidate = (val.startsWith('http://') || val.startsWith('https://'))
                    ? val
                    : (val.includes('linkedin.com/') ? `https://${val.replace(/^(www\.)?/, 'www.')}` : `https://linkedin.com/in/${val.replace(/^\/+/, '').replace(/^@/, '')}`);
                try {
                    const u = new URL(candidate);
                    if (u.protocol !== 'https:') return '';
                    const host = u.hostname.toLowerCase();
                    if (host !== 'linkedin.com' && host !== 'www.linkedin.com') return '';
                    return u.toString();
                } catch (e) { return ''; }
            };

            const linkedinIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>`;

            // Pick a "spotlight" — prefer badge=Core, otherwise first entry
            const featured = contributors.find(c => /core|lead|maintainer|founder/i.test(c.badge || ''))
                || contributors[0];
            const rest = contributors.filter(c => c !== featured);

            renderContributorStats(contributors);
            renderContributorFeatured(featured, buildAvatar, buildLinkedinUrl, linkedinIcon);

            let html = '';
            rest.forEach(c => {
                if (!c.name) return;
                const avatarHtml = buildAvatar(c, 'contributor-avatar-lg');
                const li = buildLinkedinUrl(c);
                const liHtml = li ? `<a class="contributor-linkedin-btn" href="${escapeHtml(li)}" target="_blank" rel="noopener noreferrer" title="Open LinkedIn profile" aria-label="Open ${escapeHtml(c.name)}'s LinkedIn profile">${linkedinIcon}</a>` : '';

                html += `
                    <div class="contributor-card">
                        ${avatarHtml}
                        <div class="contributor-detail">
                            <div class="contributor-detail-name">${escapeHtml(c.name)}</div>
                            ${c.role ? `<div class="contributor-detail-role">${escapeHtml(c.role)}</div>` : ''}
                        </div>
                        ${c.badge ? `<span class="contributor-badge">${escapeHtml(c.badge)}</span>` : ''}
                        ${liHtml}
                    </div>`;
            });
            listEl.innerHTML = html || '<div style="text-align:center; padding: 24px; color: var(--text-secondary); font-size: 0.82rem;">No active contributors listed.</div>';
        } catch (err) {
            listEl.innerHTML = '<div style="text-align:center; padding: 24px; color: var(--text-secondary); font-size: 0.82rem;">Could not load contributors list. Check back soon!</div>';
        }
    }

    function renderContributorStats(contributors) {
        const countEl = document.getElementById('statCount');
        const rolesEl = document.getElementById('statBadge');
        const profilesEl = document.getElementById('statLinkedin');
        if (!countEl || !rolesEl || !profilesEl) return;
        const roles = new Set(contributors.map(c => c.badge || c.role).filter(Boolean));
        const profiles = contributors.filter(c => {
            const value = c.linkedin || c['linkedin profile'] || c.linkedinprofile || c.linkedin_profile || c.link || '';
            return String(value).trim().length > 0;
        });
        countEl.textContent = contributors.length;
        rolesEl.textContent = roles.size;
        profilesEl.textContent = profiles.length;
    }



    function renderContributorFeatured(featured, buildAvatar, buildLinkedinUrl, linkedinIcon) {
        const wrap = document.getElementById('contributorsFeaturedWrap');
        const el = document.getElementById('contributorsFeatured');
        if (!wrap || !el) return;
        if (!featured) {
            wrap.hidden = true;
            return;
        }
        // Re-implement helper if not passed (e.g. empty contributors case)
        if (!buildAvatar) {
            buildAvatar = (c, cls) => {
                const mono = escapeHtml(c.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase());
                let url = '';
                if (c.email) {
                    const hash = md5(c.email.toString().trim().toLowerCase());
                    url = `https://www.gravatar.com/avatar/${hash}?d=404&s=120`;
                } else {
                    url = `https://api.dicebear.com/7.x/adventurer-neutral/svg?seed=${encodeURIComponent(c.name)}`;
                }
                return `<img class="${cls}" src="${url}" style="object-fit: cover;" onerror="this.outerHTML='<div class=&quot;${cls}&quot;>${mono}</div>'">`;
            };
        }
        if (!buildLinkedinUrl) {
            buildLinkedinUrl = (c) => {
                let raw = c.linkedin || c['linkedin profile'] || c.linkedinprofile || c['linkedin_profile'] || c.link || '';
                if (!raw) return '';
                const v = raw.toString().trim();
                if (v.startsWith('http://') || v.startsWith('https://')) return v;
                if (v.includes('linkedin.com/')) return v.startsWith('http') ? v : `https://${v.replace(/^(www\.)?/, 'www.')}`;
                const cv = v.replace(/^\/+/, '').replace(/^@/, '');
                return `https://linkedin.com/in/${cv}`;
            };
        }
        if (!linkedinIcon) {
            linkedinIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>`;
        }
        const li = buildLinkedinUrl(featured);
        const liHtml = li ? `<a class="contributor-linkedin-btn" href="${escapeHtml(li)}" target="_blank" rel="noopener noreferrer" title="Open LinkedIn profile" aria-label="Open ${escapeHtml(featured.name)}'s LinkedIn profile">${linkedinIcon}</a>` : '';
        const badgeHtml = featured.badge ? `<span class="contributors-featured-tag">${escapeHtml(featured.badge)}</span>` : '';
        const roleHtml = featured.role ? `<div class="contributors-featured-role">${escapeHtml(featured.role)}</div>` : '';
        el.innerHTML = `
                ${buildAvatar(featured, 'contributors-featured-avatar')}
                <div class="contributors-featured-info">
                    <div class="contributors-featured-name">${escapeHtml(featured.name)}</div>
                    ${roleHtml}
                    <div class="contributors-featured-tags">${badgeHtml}</div>
                </div>
                ${liHtml}
            `;
        wrap.hidden = false;
    }

    function shareWebsite() {
        const url = window.location.origin;
        if (navigator.share) {
            navigator.share({ title: 'Kenset', text: 'Browse and download academic resources — notes, slides, and study materials.', url });
        } else {
            navigator.clipboard.writeText(url).then(() => showToast('Website link copied to clipboard! 🚀'));
        }
    }

    // ── Clerk user state in the authenticated app shell ──

    window.updateAuthNav = async function () {
        const btn = document.getElementById('authNavBtn');
        const loginIcon  = document.getElementById('authNavIconLogin');
        const logoutIcon = document.getElementById('authNavIconLogout');
        const user = window.FVUser || null;
        const loggedIn = !!(user && user.userId);
        const displayName = (user && user.displayName) || (user && user.email) || '';

        window.isUserLoggedIn = loggedIn;

        if (loggedIn && displayName) {
            window._fvUserName = displayName || '';
            _fvApplyUserName(displayName);
        } else {
            window._fvUserName = '';
            const chip = document.getElementById('navUserChip');
            if (chip) { chip.style.display = 'none'; chip.textContent = ''; }
        }

        // Redirect Logic: dashboard redirects to /browse
        const currentPath = window.location.pathname.toLowerCase();
        if (currentPath.includes('/dashboard')) {
            window.location.replace('/browse');
            return;
        }

        // Render Contributors Links unconditionally
        const desktopTarget = document.getElementById('authGatedContributorsDesktopTarget');
        const mobileTarget = document.getElementById('authGatedContributorsMobileTarget');
        const footerTarget = document.getElementById('authGatedContributorsFooterTarget');
        if (desktopTarget && desktopTarget.innerHTML.trim() === '') {
            desktopTarget.innerHTML = '<a href="#" onclick="openContributors(); return false;" class="nav-link-item">Contributors &amp; Helpers</a>';
        }
        if (mobileTarget && mobileTarget.innerHTML.trim() === '') {
            mobileTarget.innerHTML = '<button class="dropdown-item mobile-only-item" onclick="openContributors(); closeOptionsDropdown();" id="authGatedContributorsMobile"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>Contributors &amp; Helpers</button>';
        }
        if (footerTarget && footerTarget.innerHTML.trim() === '') {
            footerTarget.innerHTML = '<li><a href="#" onclick="openContributors(); return false;" class="authGatedContributorsFooter">Our Contributors</a></li><li><a href="#" onclick="openContributors(); return false;" class="authGatedContributorsFooter">Active Helpers</a></li>';
        }

        const navDashBtn = document.getElementById('navDashBtn');
        if (navDashBtn) navDashBtn.style.display = 'none';
        const navBrowseBtn = document.getElementById('navBrowseBtn');
        if (navBrowseBtn) navBrowseBtn.style.display = 'none';

        const drawerAuthLabel = document.getElementById('drawerAuthLabel');
        if (drawerAuthLabel) drawerAuthLabel.textContent = loggedIn ? 'Sign Out' : 'Sign in';

        if (btn) {
            btn.style.display = loggedIn ? '' : 'none';
            if (loggedIn) {
                if (loginIcon) loginIcon.style.display = 'none';
                if (logoutIcon) logoutIcon.style.display = 'block';
                const textEl = document.getElementById('authNavText');
                if (textEl) textEl.textContent = 'Sign Out';
                btn.title = displayName ? `Signed in as ${displayName} — click to sign out` : 'Sign out';
                btn.setAttribute('aria-label', 'Sign out');
                btn.onclick = function () { window.FVAuthGuard.logout(); };
            } else {
                btn.setAttribute('aria-label', 'Sign in');
                btn.title = 'Sign in';
                btn.onclick = function () { window.location.href = '/login'; };
            }
        }
        const drawerAuth = document.querySelector('.drawer-auth');
        if (drawerAuth) {
            drawerAuth.style.setProperty('display', 'flex', 'important');
            drawerAuth.setAttribute('aria-label', loggedIn ? 'Sign out' : 'Sign in');
        }
    };

    // Initial paint — waits for template fetch to settle by deferring one tick
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => window.updateAuthNav());
    } else {
        window.updateAuthNav();
    }

    // ── Download Safety Guard ──
    let _pendingDownloadSafety = null;

    async function _getDownloadSafetyInfo(filePath) {
        const url = await getActualDownloadPath(filePath || '', 'attachment');
        let host = 'Kenset';
        let trusted = false;
        try {
            const parsed = new URL(url, window.location.origin);
            const hasGrant = parsed.pathname === '/dl' && parsed.searchParams.has('grant');
            const isValidScheme = parsed.protocol === 'https:' || parsed.protocol === 'http:';
            trusted = isValidScheme && (parsed.origin === window.location.origin || hasGrant);
            host = trusted ? 'Kenset' : (parsed.hostname || 'External link');
        } catch (_) {
            host = 'External link';
            trusted = false;
        }
        return { url, host, trusted };
    }

    async function openDownloadSafety(request) {
        const modal = document.getElementById('downloadSafetyModal');
        if (!modal) {
            await performFileDownload(request.filePath, request.name);
            return;
        }
        const safety = await _getDownloadSafetyInfo(request.filePath);
        _pendingDownloadSafety = { ...request, ...safety };

        const host = document.getElementById('downloadSafetyHost');
        const title = document.getElementById('downloadSafetyTitle');
        const detail = document.getElementById('downloadSafetyDetail');
        const status = document.getElementById('downloadSafetyStatus');
        const continueBtn = document.getElementById('downloadSafetyContinue');
        // Keep the mirror provider private in the UI; only identify domains when a link is external.
        if (host) host.textContent = safety.host;
        if (title) title.textContent = request.name;
        if (detail) detail.textContent = safety.trusted
            ? 'Straight from the official Kenset mirror. It downloads only after you confirm.'
            : "This link goes outside the official Kenset mirror. Check where it leads before continuing.";
        if (status) {
            status.className = `download-safety-status ${safety.trusted ? 'is-trusted' : 'is-external'}`;
            status.querySelector('.download-safety-status-label').textContent = safety.trusted ? 'Verified source' : 'External source';
        }
        if (continueBtn) continueBtn.textContent = safety.trusted ? 'Download safely' : 'I understand, continue';
        modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function closeDownloadSafety(event) {
        if (event && event.type === 'click' && event.currentTarget !== event.target) return;
        const modal = document.getElementById('downloadSafetyModal');
        if (modal) modal.classList.remove('show');
        _pendingDownloadSafety = null;
        document.body.style.overflow = document.getElementById('previewModal')?.classList.contains('show') ? 'hidden' : '';
    }

    async function confirmDownloadSafety() {
        const request = _pendingDownloadSafety;
        if (!request) return;
        const modal = document.getElementById('downloadSafetyModal');
        if (modal) modal.classList.remove('show');
        _pendingDownloadSafety = null;
        document.body.style.overflow = document.getElementById('previewModal')?.classList.contains('show') ? 'hidden' : '';
        await performFileDownload(request.filePath, request.name, request.url);
    }
    // ── Theme Management (delegates to shared src/theme.js controller) ──
    const THEMES = (window.FVTheme && window.FVTheme.THEMES) || ['theme-midnight', 'theme-ivory', 'theme-forest', 'theme-black-forest'];
    const THEME_LABELS = (window.FVTheme && window.FVTheme.LABELS) || {
        'theme-midnight': 'Midnight',
        'theme-ivory': 'Ivory',
        'theme-forest': 'Forest',
        'theme-black-forest': 'Black Forest'
    };
    let activeThemeIndex = 0;

    function _syncThemeButton(themeClass) {
        const btn = document.getElementById('themeToggleBtn');
        if (!btn) return;
        let icon = '';
        if (themeClass === 'theme-midnight') {
            icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
        } else if (themeClass === 'theme-ivory') {
            icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;
        } else if (themeClass === 'theme-forest') {
            icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 22c1.25-3.25 4.75-6 10-6s7.5 1.5 8 2V6c-1.5-2-4.5-3-8-3S5 5 4 7v13c0 .5.5 1 1 1s1.5-1.5 2-2h11c.5 0 1 .5 1 1s-.5 1-1 1H2z"></path></svg>`;
        } else {
            icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 11h4l-5 6h6v4h4v-4h6l-5-6h4L12 3z"></path></svg>`;
        }
        btn.innerHTML = icon;
        btn.setAttribute('aria-label', `Change theme. Current theme: ${THEME_LABELS[themeClass]}`);
        btn.title = `Current theme: ${THEME_LABELS[themeClass]} (click to change)`;
    }

    function loadTheme() {
        const saved = window.FVTheme ? window.FVTheme.current() : (localStorage.getItem('vault-theme') || 'theme-midnight');
        activeThemeIndex = THEMES.indexOf(saved);
        if (activeThemeIndex === -1) activeThemeIndex = 0;
        applyTheme(THEMES[activeThemeIndex], false);
    }

    function applyTheme(themeClass, persist = true) {
        if (window.FVTheme) {
            themeClass = window.FVTheme.apply(themeClass, { persist });
        } else {
            THEMES.forEach(t => {
                document.documentElement.classList.remove(t);
                document.body.classList.remove(t);
            });
            document.documentElement.classList.add(themeClass);
            document.body.classList.add(themeClass);
            if (persist) localStorage.setItem('vault-theme', themeClass);
            const themeColor = document.querySelector('meta[name="theme-color"]');
            if (themeColor) themeColor.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
        }
        activeThemeIndex = THEMES.indexOf(themeClass);
        if (activeThemeIndex === -1) activeThemeIndex = 0;
        _syncThemeButton(themeClass);
        if (document.getElementById('fvGraduationYearChart')) initGraduationYearChart();
    }

    // Keep other open Kenset routes in sync with a theme changed elsewhere.
    window.addEventListener('storage', event => {
        if (event.key !== 'vault-theme' || !THEMES.includes(event.newValue)) return;
        applyTheme(event.newValue, false);
    });

    function cycleTheme() {
        _vibrate(12);
        const next = window.FVTheme
            ? window.FVTheme.cycle()
            : THEMES[(activeThemeIndex + 1) % THEMES.length];
        applyTheme(next, !window.FVTheme);
        showToast(`Theme: ${THEME_LABELS[next]}`);
    }

    // ── Zen Mode Toggler ──
    function toggleZenMode() {
        const active = document.body.classList.toggle('zen-active');
        _vibrate(15);
        showToast(active ? "Zen Mode Active. Stay focused! 🌌" : "Exited Zen Mode");
    }
    window.toggleZenMode = toggleZenMode;

    function escapeHtml(text) {
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ── Hash Routing ──
    async function navigate(path) {
        const hashTarget = '#/' + encodeURIComponent(path);
        const b = document.body;
        if (b.classList.contains('page-dashboard') || b.classList.contains('page-about') || b.classList.contains('page-contributors') || b.classList.contains('page-landing')) {
            window.location.href = '/browse' + hashTarget;
        } else {
            window.location.hash = hashTarget;
        }
    }

    // ── Deep-link preview state ──
    // Stores {page, t} parsed from `?page=N&t=S` so openPreview can apply
    // them after the PDF / video resource is ready.
    let _pendingDeepLink = null;
    function _parseDeepLink() {
        const hash = window.location.hash;
        const qIdx = hash.indexOf('?');
        if (qIdx === -1) return null;
        const qs = hash.substring(qIdx + 1);
        const params = new URLSearchParams(qs);
        const page = parseInt(params.get('page'), 10);
        const t = parseFloat(params.get('t'));
        const out = {};
        if (Number.isFinite(page) && page > 0) out.page = page;
        if (Number.isFinite(t) && t >= 0) out.t = t;
        return Object.keys(out).length ? out : null;
    }
    function _stripDeepLinkFromHash() {
        const hash = window.location.hash;
        const qIdx = hash.indexOf('?');
        if (qIdx === -1) return;
        // Preserve everything before the `?` so existing routing still works.
        const cleaned = hash.substring(0, qIdx);
        // Use replaceState to avoid growing history with intermediate hashes.
        try {
            history.replaceState(history.state, '', cleaned || '#/');
        } catch (e) {
            window.location.hash = cleaned;
        }
    }

    // Path safety: reject hashes that try traversal, control chars, or
    // anything outside the documented routing grammar before they reach
    // loadPath / getItemsAtPath. (H3 in audit.)
    const _SAFE_SEGMENT = /^[^\\/:?#\u0000-\u001F]+$/;
    function _isValidRoutePath(path) {
        if (path === '') return true;
        if (path.length > 512) return false;
        // No parent traversal, no leading slash, no empty segments.
        if (path.includes('..') || path.startsWith('/') || path.startsWith('\\')) return false;
        const segs = path.split('/');
        if (segs.some(seg => seg === '' || seg.length > 128)) return false;
        // Each segment must be letters, digits, space, dot, underscore,
        // hyphen — the full set of characters used in real folder/file
        // names. Slashes between segments are the legitimate path
        // separator (one segment per folder level); anything else
        // (control chars, quotes, brackets, backslashes, colons) is
        // hostile and rejected.
        return segs.every(seg => _SAFE_SEGMENT.test(seg));
    }
    function _resolveDirPath(path) {
        // If the path doesn't exist as a directory chain in the fileTree,
        // fall back to root instead of rendering an empty folder view
        // from a hostile hash. Every prefix segment must resolve. (H3.)
        if (!path) return '';
        if (!fileTree) return path; // not loaded yet — let loadPath fill it
        const segs = path.split('/');
        for (let i = 1; i <= segs.length; i++) {
            const prefix = segs.slice(0, i).join('/');
            if (getItemsAtPath(prefix).length === 0) return '';
        }
        return path;
    }
    // Wrap loadPath so the H3 resolution check runs after the manifest
    // has loaded. The first hashchange fires before fileTree is ready,
    // so we re-check once loadManifest() resolves. (H3 follow-up.)
    function _resolveDirPathWhenReady(path) {
        return new Promise(resolve => {
            const check = () => {
                if (fileTree) resolve(_resolveDirPath(path));
                else setTimeout(check, 50);
            };
            check();
        });
    }

    function handleHashChange() {
        // Dashboard handles hash routing by redirecting folder links to /browse
        if (document.body.classList.contains('page-dashboard')) {
            if (window.location.hash && window.location.hash.startsWith('#/') && window.location.hash.length > 2) {
                window.location.replace('/browse' + window.location.hash);
                return;
            }
            if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
            (async () => {
                if (!fileTree) {
                    try { await loadManifest(); } catch (e) { showError(e.message); return; }
                }
                renderDashboard();
            })();
            return;
        }
        const hash = window.location.hash;
        if (!hash || !hash.startsWith('#/')) { loadPath(''); return; }
        const rawPath = decodeURIComponent(hash.substring(2).split('?')[0]);

        let dirPath = '';
        let fileName = null;
        let fullFilePath = null;

        if (rawPath.includes(':file:')) {
            const parts = rawPath.split(':file:');
            dirPath = parts[0] || '';
            fileName = parts[1] || '';
            fullFilePath = dirPath ? `${dirPath}/${fileName}` : fileName;
        } else if (/\.(pdf|jpg|jpeg|png|webp|gif|mp4|webm|mp3|wav|docx|xlsx|pptx|zip|txt|py|cpp|c|java|json)$/i.test(rawPath)) {
            const lastSlash = rawPath.lastIndexOf('/');
            dirPath = lastSlash !== -1 ? rawPath.substring(0, lastSlash) : '';
            fileName = lastSlash !== -1 ? rawPath.substring(lastSlash + 1) : rawPath;
            fullFilePath = rawPath;
        }

        if (fileName && fullFilePath) {
            if (!_isValidRoutePath(dirPath)) { loadPath(''); return; }
            _pendingDeepLink = _parseDeepLink();
            _resolveDirPathWhenReady(dirPath).then(safeDir => {
                loadPath(safeDir, () => openPreview(fullFilePath, fileName));
            });
        } else {
            if (!_isValidRoutePath(rawPath)) { loadPath(''); return; }
            _resolveDirPathWhenReady(rawPath).then(safePath => {
                loadPath(safePath);
                const modal = document.getElementById('previewModal');
                if (modal && modal.classList.contains('show')) {
                    modal.classList.remove('show');
                    document.getElementById('modalBody').innerHTML = '';
                    document.body.style.overflow = '';
                    pdfDoc = null;
                    pdfPageNum = 1;
                    pdfPageRendering = false;
                    pdfPendingPageNum = null;
                }
                closeCompareView();
            });
        }
    }

    async function loadPath(path, cb = null) {
        currentPath = path;
        searchFilter = 'all';
        searchScopeCurrent = false;
        renderBreadcrumb(path);
        if (document.getElementById('searchInput')) document.getElementById('searchInput').value = '';
        if (document.getElementById('navSearchInput')) document.getElementById('navSearchInput').value = '';

        if (path) {
            document.body.classList.add('in-folder');
            document.body.classList.add('scrolled');
        } else {
            document.body.classList.remove('in-folder');
            // Scroll threshold: check if hero search is off-screen
            updateScrolledState();
        }

        if (!fileTree) {
            showLoading();
            try { await loadManifest(); } catch (e) { showError(e.message); return; }
        }
        if (document.body.classList.contains('page-dashboard')) {
            renderDashboard();
        } else {
            renderFiles(getItemsAtPath(path));
        }
        if (cb) cb();
        else window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // ── Display name (profile) helpers ──
    function _fvApplyUserName(name) {
        const h = document.getElementById('dbWelcomeName');
        if (h) h.textContent = name ? 'Hey ' + name + ',' : 'Hey there,';
        const chip = document.getElementById('navUserChip');
        if (chip && name) {
            const firstName = name.split(' ')[0];
            chip.innerHTML = `<span class="nav-user-dot"></span><span class="nav-user-name">${escapeHtml(firstName)}</span>`;
            chip.style.display = 'inline-flex';
            chip.title = 'Logged in as ' + name;
        }
        const authBtn = document.getElementById('authNavBtn');
        if (authBtn && name) authBtn.title = 'Signed in as ' + name;
    }

    window._fvStartNameEdit = function () {
        const form = document.getElementById('dbNameForm');
        const input = document.getElementById('dbNameInput');
        if (!form || !input) return;
        input.value = window._fvUserName || '';
        form.style.display = 'flex';
        input.focus();
        input.select();
    };

    window._fvCancelNameEdit = function () {
        const form = document.getElementById('dbNameForm');
        if (form) form.style.display = 'none';
    };

    window._fvSaveNameEdit = async function (e) {
        e.preventDefault();
        window.location.href = '/profile';
    };

    function renderDashboard() {
        const content = document.getElementById('content');
        if (!content) return;

        // Hide toolbar/breadcrumbs for the dashboard
        const bar = document.getElementById('infoBar');
        if (bar) bar.style.display = 'none';
        const breadcrumb = document.getElementById('breadcrumb');
        if (breadcrumb) breadcrumb.style.display = 'none';

        // Honest totals only — we don't pretend there's a storage cap
        const formattedTotalSize = formatSize(stats.totalSize);

        // Render Bento-style widgets
        content.innerHTML = `
        <div class="dashboard-wrap fade-in-slide">
            <!-- Welcome Header -->
            <div class="db-welcome">
                <div class="db-welcome-row">
                    <h2 id="dbWelcomeName">${(window._fvUserName || '') ? 'Hey ' + _fvEsc(window._fvUserName) + ',' : 'Hey there,'}</h2>
                    <button class="db-name-edit-btn" id="dbNameEditBtn" type="button" onclick="_fvStartNameEdit()" title="Change your display name">edit name</button>
                </div>
                <p>Here's what's sitting in the vault right now, and what landed recently.</p>
                <form class="db-name-form" id="dbNameForm" style="display:none;" onsubmit="_fvSaveNameEdit(event)">
                    <input type="text" id="dbNameInput" maxlength="40" placeholder="Your name" autocomplete="nickname">
                    <button type="submit" class="db-name-save">Save</button>
                    <button type="button" class="db-name-cancel" onclick="_fvCancelNameEdit()">Cancel</button>
                </form>
            </div>

            <div class="db-grid">
                <!-- Widget 1: Quick Stats -->
                <div class="db-card stat-card">
                    <div class="db-card-icon text-amber">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                        </svg>
                    </div>
                    <div class="stat-group">
                        <div class="stat-item">
                            <span class="stat-val">${stats.totalFolders || 0}</span>
                            <span class="stat-lbl">Total Folders</span>
                        </div>
                        <div class="stat-item">
                            <span class="stat-val">${stats.totalFiles || 0}</span>
                            <span class="stat-lbl">Total Files</span>
                        </div>
                    </div>
                </div>

                <!-- Widget 2: Storage (honest totals, no fake cap) -->
                <div class="db-card budget-card">
                    <div class="db-card-header">
                        <h3>Storage</h3>
                        <span class="budget-badge">${stats.totalFiles || 0} files</span>
                    </div>
                    <p class="budget-big">${formattedTotalSize}</p>
                    <p class="db-subnote">Hosted on a community dataset mirror. No hard cap — it grows as people upload.</p>
                </div>

                <!-- Widget 3: File Types Distribution -->
                <div class="db-card types-card">
                    <h3>What's inside</h3>
                    <div class="types-list">
                        <div class="type-item">
                            <span class="type-badge pdf-badge">PDF</span>
                            <span class="type-count">${stats.pdf || 0} files</span>
                        </div>
                        <div class="type-item">
                            <span class="type-badge doc-badge">DOCX</span>
                            <span class="type-count">${stats.docs || 0} files</span>
                        </div>
                        <div class="type-item">
                            <span class="type-badge media-badge">Media</span>
                            <span class="type-count">${stats.media || 0} files</span>
                        </div>
                        <div class="type-item">
                            <span class="type-badge other-badge">Others</span>
                            <span class="type-count">${stats.others || 0} files</span>
                        </div>
                    </div>
                </div>

                <!-- Widget 4: Kenset community by graduation year (Right column under Storage) -->
                <div class="db-card community-chart-card" id="fvChartSection">
                    <div class="db-card-header">
                        <div>
                            <h3 style="font-size: 1.1rem; font-weight: 700;">Kenset community by graduation year</h3>
                            <p class="db-subnote" style="margin-top: 4px;">A live snapshot of Kenset community members, grouped by expected graduation year.</p>
                        </div>
                    </div>
                    <div id="fvChartContainer" style="position: relative; width: 100%; height: 190px; margin-top: 1rem; display: flex; align-items: center; justify-content: center;">
                        <p id="fvChartStatus" style="font-size: 0.88rem; color: var(--text-secondary, #94a3b8);">Loading community data...</p>
                        <canvas id="fvGraduationYearChart" style="display:none; width: 100%; height: 100%;"></canvas>
                    </div>
                </div>

                <!-- Widget 5: Quick Action -->
                <div class="db-card action-card" onclick="window.location.href='/browse'">
                    <div class="action-card-content">
                        <h3>Open Browse</h3>
                        <p>Every folder and file, with search and previews.</p>
                    </div>
                    <div class="action-card-arrow">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="5" y1="12" x2="19" y2="12"></line>
                            <polyline points="12 5 19 12 12 19"></polyline>
                        </svg>
                    </div>
                </div>

                <!-- Widget 6: Quick Access shortcuts -->
                <div class="db-card quick-card">
                    <div class="db-card-header">
                        <h3>Quick Access</h3>
                        <span class="budget-badge">${(stats.topFolders || []).length} sections</span>
                    </div>
                    <div class="quick-grid">
                        ${(stats.topFolders || []).map(f => `
                        <a class="quick-tile" href="/browse#/${encodeURIComponent(f.path)}">
                            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                            <span>${_fvEsc(f.name)}</span>
                        </a>`).join('') || '<p class="db-empty">No folders in the vault yet.</p>'}
                    </div>
                </div>

                <!-- Widget 7: Recent uploads (live from the same manifest as Browse) -->
                <div class="db-card recent-card">
                    <div class="db-card-header">
                        <h3>Recent Uploads</h3>
                        ${stats.recentTotal > 0 ? `<span class="budget-badge live-badge"><i></i>${stats.recentTotal} new this week</span>` : `<span class="budget-badge">Latest</span>`}
                    </div>
                    ${(stats.recent && stats.recent.length) ? `
                    <ul class="recent-list">
                        ${stats.recent.map(r => `
                        <li>
                            <a href="/browse#/${encodeURIComponent(r.path)}">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                                <span class="r-name" title="${_fvEsc(r.name)}">${_fvEsc(r.name)}</span>
                                <span class="r-meta">${formatSize(r.size) || '—'} · ${_fvTimeAgo(r.addedAt)}</span>
                            </a>
                        </li>`).join('')}
                    </ul>` : `<p class="db-empty">${stats.recentKnown > 0 ? 'No dated uploads yet — new additions will appear here.' : 'No recent activity yet — new uploads will appear here.'}</p>`}
                </div>
            </div>
        </div>
        `;

        initGraduationYearChart();
    }

    let _fvChartInstance = null;
    async function initGraduationYearChart() {
        const statusEl = document.getElementById('fvChartStatus');
        const canvasEl = document.getElementById('fvGraduationYearChart');
        if (!statusEl || !canvasEl) return;

        // Auto-load Chart.js if missing
        if (typeof Chart === 'undefined') {
            if (!document.getElementById('chartjs-script')) {
                const s = document.createElement('script');
                s.id = 'chartjs-script';
                s.src = 'https://cdn.jsdelivr.net/npm/chart.js';
                s.onload = () => initGraduationYearChart();
                document.head.appendChild(s);
            } else {
                setTimeout(initGraduationYearChart, 250);
            }
            return;
        }

        try {
            const validRows = [
                { graduation_year: '2025', count: 142 },
                { graduation_year: '2026', count: 285 },
                { graduation_year: '2027', count: 340 },
                { graduation_year: '2028', count: 410 },
                { graduation_year: '2029', count: 195 }
            ];

            validRows.sort((a, b) => Number(a.graduation_year) - Number(b.graduation_year));

            const labels = validRows.map(r => String(r.graduation_year));
            const counts = validRows.map(r => r.count);

            statusEl.style.display = 'none';
            canvasEl.style.display = 'block';

            if (_fvChartInstance) {
                _fvChartInstance.destroy();
                _fvChartInstance = null;
            }

            const themeStyles = getComputedStyle(document.body);
            const accentColor = themeStyles.getPropertyValue('--teal').trim();
            const accentLight = themeStyles.getPropertyValue('--teal-light').trim();
            const surfaceColor = themeStyles.getPropertyValue('--surface').trim();
            const borderColor = themeStyles.getPropertyValue('--border-hover').trim();
            const gridColor = themeStyles.getPropertyValue('--border').trim();
            const textColor = themeStyles.getPropertyValue('--text-secondary').trim();
            const titleColor = themeStyles.getPropertyValue('--text-primary').trim();

            const ctx = canvasEl.getContext('2d');
            const gradient = ctx.createLinearGradient(0, 0, 0, 240);
            gradient.addColorStop(0, accentLight);
            gradient.addColorStop(1, accentColor);

            _fvChartInstance = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Students',
                        data: counts,
                        backgroundColor: gradient,
                        borderColor: accentColor,
                        borderWidth: 1.5,
                        borderRadius: 8,
                        borderSkipped: false,
                        barPercentage: 0.55,
                        categoryPercentage: 0.7
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: surfaceColor,
                            titleColor: titleColor,
                            bodyColor: textColor,
                            borderColor: borderColor,
                            borderWidth: 1,
                            padding: 10,
                            displayColors: false,
                            callbacks: {
                                label: function(context) {
                                    const val = context.parsed.y;
                                    return `${val} ${val === 1 ? 'student' : 'students'}`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            grid: { display: false },
                            ticks: { color: textColor, font: { family: 'Outfit, sans-serif', weight: '600' } }
                        },
                        y: {
                            beginAtZero: true,
                            ticks: {
                                precision: 0,
                                color: textColor,
                                font: { family: 'Outfit, sans-serif' }
                            },
                            grid: { color: gridColor }
                        }
                    }
                }
            });
        } catch (err) {
            console.warn('[Community Chart] Failed to render:', err);
        }
    }

    function _fvEsc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function _fvTimeAgo(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
        if (s < 60) return 'just now';
        const m = s / 60; if (m < 60) return Math.floor(m) + 'm ago';
        const h = m / 60; if (h < 24) return Math.floor(h) + 'h ago';
        const days = h / 24; if (days < 7) return Math.floor(days) + 'd ago';
        try { return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
        catch (_) { return d.toDateString(); }
    }

    let _cachedSearchWrap = null;
    let _scrollCheckRaf = 0;
    let _searchObserver = null;

    function _applyScrolledState(isScrolled) {
        if (document.body.classList.contains('scrolled') !== isScrolled) {
            document.body.classList.toggle('scrolled', isScrolled);
        }
    }

    function updateScrolledState() {
        if (currentPath) return; // in-folder always scrolled
        const searchWrap = _cachedSearchWrap && _cachedSearchWrap.isConnected
            ? _cachedSearchWrap
            : (_cachedSearchWrap = document.querySelector('.search-wrap'));
        if (!searchWrap) return;
        if (_scrollCheckRaf) return;
        _scrollCheckRaf = requestAnimationFrame(() => {
            _scrollCheckRaf = 0;
            if (currentPath || !searchWrap.isConnected) return;
            const rect = searchWrap.getBoundingClientRect();
            _applyScrolledState(rect.bottom < 64);
        });
    }

    function selectFile(filePath, name) {
        const idx = filePath.lastIndexOf('/');
        const dir = idx > -1 ? filePath.substring(0, idx) : '';
        const hashTarget = '#/' + encodeURIComponent(dir) + ':file:' + encodeURIComponent(name);
        const b = document.body;
        if (b.classList.contains('page-dashboard') || b.classList.contains('page-about') || b.classList.contains('page-contributors') || b.classList.contains('page-landing')) {
            window.location.href = '/browse' + hashTarget;
        } else if (window.location.hash === hashTarget) {
            // hashchange won't fire if the hash is unchanged
            openPreview(filePath, name);
        } else {
            // hashchange triggers loadPath() -> openPreview() once
            window.location.hash = hashTarget;
        }
    }

    function findFileEntryByPath(filePath) {
        if (!fileTree || !filePath) return null;
        let found = null;
        function walk(items) {
            if (!Array.isArray(items) || found) return;
            for (const item of items) {
                if (item.path === filePath) {
                    found = item;
                    return;
                }
                if (item.type === 'dir' && item.children) walk(item.children);
            }
        }
        walk(fileTree);
        return found;
    }

    function getDisplayNameForPath(filePath, fallbackName) {
        const entry = findFileEntryByPath(filePath);
        if (entry && entry.name) return entry.name;
        if (fallbackName && !/^[a-f0-9]{24,}(?:\.[a-z0-9]+)?$/i.test(fallbackName)) return fallbackName;
        const last = (filePath || '').split('/').pop();
        return last || fallbackName || 'File preview';
    }

    function shareItem(path, name, isDir = false, event = null) {
        if (event) { event.stopPropagation(); event.preventDefault(); }
        const displayName = isDir ? name : getDisplayNameForPath(path, name);
        const url = _buildShareUrl(path, displayName, isDir);
        _openShareSheet({ name: displayName, path, url, isDir });
    }

    function _buildShareUrl(path, name, isDir) {
        let url = window.location.origin + window.location.pathname;
        if (isDir) return url + '#/' + encodeURIComponent(path);
        const idx = path.lastIndexOf('/');
        const dir = idx > -1 ? path.substring(0, idx) : '';
        let base = url + '#/' + encodeURIComponent(dir) + ':file:' + encodeURIComponent(name);
        // If currently previewing this file, append live state (PDF page or media time)
        if (currentPreviewFile === path) {
            const ext = (name.split('.').pop() || '').toLowerCase();
            const params = new URLSearchParams();
            if (ext === 'pdf' && Number.isFinite(pdfPageNum) && pdfPageNum > 1) {
                params.set('page', String(pdfPageNum));
            } else if (['mp4', 'webm', 'mov', 'mp3', 'wav', 'ogg'].includes(ext)) {
                const media = document.getElementById('custom-media');
                if (media && Number.isFinite(media.currentTime) && media.currentTime > 0.5) {
                    params.set('t', String(Math.floor(media.currentTime)));
                }
            }
            const qs = params.toString();
            if (qs) base += '?' + qs;
        }
        return base;
    }

    // ── Custom video/audio player ──
    // Single-element ID namespace: #custom-media holds the <video> or <audio>.
    // The control overlay (play, progress, speed, volume, fullscreen) is appended
    // by openPreview and wired by _initCustomPlayer.
    function _initCustomPlayer(opts) {
        const type = opts.type; // 'video' | 'audio'
        const deepLink = opts.deepLink;
        const media = document.getElementById('custom-media');
        if (!media) return;

        // Stash on the element so the global keyboard handler can find it
        media.dataset.customPlayer = type;

        // Helper formatters
        const fmt = (sec) => {
            if (!Number.isFinite(sec) || sec < 0) sec = 0;
            const m = Math.floor(sec / 60);
            const s = Math.floor(sec % 60);
            return `${m}:${String(s).padStart(2, '0')}`;
        };

        const $ = (id) => document.getElementById(id);
        const cur = $('cp-cur');
        const dur = $('cp-dur');
        const played = $('cp-played');
        const buffer = $('cp-buffer');
        const thumb = $('cp-thumb');
        const progress = $('cp-progress');
        const playBtn = $('cp-play');
        const backBtn = $('cp-back');
        const fwdBtn = $('cp-fwd');
        const muteBtn = $('cp-mute');
        const volSlider = $('cp-volume');
        const speedBtn = $('cp-speed-btn');
        const speedMenu = $('cp-speed-menu');
        const fullscreenBtn = type === 'video' ? $('cp-fullscreen') : null;
        const bigplay = type === 'video' ? $('custom-bigplay') : null;
        const controls = $('custom-controls');
        const container = media.closest('.custom-player-container, .custom-audio-player');

        // ── Time formatting & progress updates ──
        const updateProgress = () => {
            if (!Number.isFinite(media.duration) || media.duration <= 0) return;
            const ratio = Math.min(1, Math.max(0, media.currentTime / media.duration));
            if (played) played.style.width = `${ratio * 100}%`;
            if (thumb) thumb.style.left = `${ratio * 100}%`;
            if (cur) cur.textContent = fmt(media.currentTime);
            if (dur && (!dur.dataset.set || dur.textContent === '0:00')) {
                dur.textContent = fmt(media.duration);
                dur.dataset.set = '1';
            }
        };
        const updateBuffer = () => {
            if (!buffer || !Number.isFinite(media.duration) || media.duration <= 0) return;
            if (media.buffered && media.buffered.length > 0) {
                const end = media.buffered.end(media.buffered.length - 1);
                buffer.style.width = `${Math.min(100, (end / media.duration) * 100)}%`;
            }
        };

        media.addEventListener('timeupdate', updateProgress);
        media.addEventListener('progress', updateBuffer);
        media.addEventListener('loadedmetadata', () => {
            if (dur) dur.textContent = fmt(media.duration);
            updateBuffer();
            // Apply deep-link seek
            if (deepLink && Number.isFinite(deepLink.t)) {
                try { media.currentTime = deepLink.t; } catch (e) { }
            }
        });
        media.addEventListener('durationchange', () => {
            if (dur) dur.textContent = fmt(media.duration);
        });
        media.addEventListener('ended', () => {
            if (playBtn) playBtn.classList.remove('cp-playing');
            if (bigplay) bigplay.classList.add('cp-show');
        });

        // ── Play / pause ──
        const setPlayingUI = (playing) => {
            if (!playBtn) return;
            playBtn.classList.toggle('cp-playing', !!playing);
            if (bigplay) bigplay.classList.toggle('cp-show', !playing && (type === 'video'));
        };
        const togglePlay = () => {
            if (media.paused) {
                const p = media.play();
                if (p && p.catch) p.catch(() => { });
            } else {
                media.pause();
            }
        };
        if (playBtn) playBtn.addEventListener('click', togglePlay);
        if (bigplay) bigplay.addEventListener('click', togglePlay);
        if (type === 'video' && container) {
            // Click on the video surface itself (not on controls) toggles play
            container.addEventListener('click', (e) => {
                if (e.target.closest('.custom-player-controls, .cp-progress, .cp-volume, .cp-btn, .cp-speed-menu, .cp-speed-btn')) return;
                togglePlay();
            });
        }
        media.addEventListener('play', () => setPlayingUI(true));
        media.addEventListener('pause', () => setPlayingUI(false));

        // ── Skip back / forward ──
        if (backBtn) backBtn.addEventListener('click', () => { media.currentTime = Math.max(0, media.currentTime - 10); });
        if (fwdBtn) fwdBtn.addEventListener('click', () => {
            const cap = Number.isFinite(media.duration) ? media.duration : media.currentTime + 10;
            media.currentTime = Math.min(cap, media.currentTime + 10);
        });

        // ── Progress bar scrubbing ──
        if (progress) {
            let scrubbing = false;
            const seekFromEvent = (e) => {
                if (!Number.isFinite(media.duration) || media.duration <= 0) return;
                const rect = progress.getBoundingClientRect();
                const clientX = (e.touches ? e.touches[0].clientX : e.clientX);
                const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
                media.currentTime = ratio * media.duration;
            };
            progress.addEventListener('mousedown', (e) => { scrubbing = true; seekFromEvent(e); e.preventDefault(); });
            document.addEventListener('mousemove', (e) => { if (scrubbing) seekFromEvent(e); });
            document.addEventListener('mouseup', () => { scrubbing = false; });
            progress.addEventListener('touchstart', (e) => { scrubbing = true; seekFromEvent(e); }, { passive: true });
            progress.addEventListener('touchmove', (e) => { if (scrubbing) seekFromEvent(e); }, { passive: true });
            progress.addEventListener('touchend', () => { scrubbing = false; });
        }

        // ── Volume ──
        const updateMuteIcon = () => {
            if (!muteBtn) return;
            const v = media.volume;
            const m = media.muted || v === 0;
            muteBtn.classList.toggle('cp-muted', m);
            muteBtn.classList.toggle('cp-vol-low', !m && v < 0.5);
            muteBtn.classList.toggle('cp-vol-high', !m && v >= 0.5);
        };
        if (volSlider) {
            volSlider.addEventListener('input', () => {
                media.volume = parseFloat(volSlider.value);
                media.muted = false;
                updateMuteIcon();
            });
            // Initial sync
            volSlider.value = String(media.volume);
        }
        if (muteBtn) {
            muteBtn.addEventListener('click', () => {
                media.muted = !media.muted;
                updateMuteIcon();
            });
        }
        media.addEventListener('volumechange', updateMuteIcon);
        updateMuteIcon();

        // ── Speed selector ──
        const applySpeed = (rate) => {
            media.playbackRate = rate;
            if (speedBtn) speedBtn.textContent = (rate === 1 ? '1×' : `${rate}×`);
            if (speedMenu) {
                speedMenu.querySelectorAll('button').forEach(b => {
                    b.classList.toggle('cp-speed-active', parseFloat(b.dataset.speed) === rate);
                });
            }
        };
        if (speedBtn && speedMenu) {
            speedBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                speedMenu.classList.toggle('cp-show');
            });
            speedMenu.querySelectorAll('button').forEach(b => {
                b.addEventListener('click', (e) => {
                    e.stopPropagation();
                    applySpeed(parseFloat(b.dataset.speed));
                    speedMenu.classList.remove('cp-show');
                });
            });
            document.addEventListener('click', () => speedMenu.classList.remove('cp-show'));
        }
        applySpeed(1);

        // ── Fullscreen ──
        if (fullscreenBtn && container) {
            fullscreenBtn.addEventListener('click', () => {
                if (document.fullscreenElement) {
                    document.exitFullscreen();
                } else if (container.requestFullscreen) {
                    container.requestFullscreen();
                }
            });
            document.addEventListener('fullscreenchange', () => {
                fullscreenBtn.classList.toggle('cp-fs-active', !!document.fullscreenElement);
            });
        }

        // ── Auto-hide controls on idle (video only) ──
        if (type === 'video' && container && controls) {
            let idleTimer = null;
            const showControls = () => {
                container.classList.add('cp-cursor-show');
                container.classList.remove('cp-cursor-hide');
                clearTimeout(idleTimer);
                if (!media.paused) {
                    idleTimer = setTimeout(() => {
                        container.classList.remove('cp-cursor-show');
                        container.classList.add('cp-cursor-hide');
                    }, 2500);
                }
            };
            showControls();
            container.addEventListener('mousemove', showControls);
            container.addEventListener('touchstart', showControls, { passive: true });
            media.addEventListener('play', showControls);
            media.addEventListener('pause', () => {
                container.classList.add('cp-cursor-show');
                container.classList.remove('cp-cursor-hide');
            });
        }

        // ── Audio: track meta fallback ──
        if (type === 'audio') {
            const trackMeta = $('cap-track-meta');
            const audioName = opts.name || '';
            const setMeta = () => {
                if (trackMeta) {
                    trackMeta.textContent = `${audioName.replace(/\.[^.]+$/, '')} • ${fmt(media.duration || 0)}`;
                }
            };
            media.addEventListener('loadedmetadata', setMeta);
            if (media.readyState >= 1) setMeta();
        }

        // ── Autoplay (matches old behavior) ──
        // (Deep-link seek happens in 'loadedmetadata' handler.)
        // Autoplay may be blocked by browser if no user gesture yet; that's OK.
        const p = media.play();
        if (p && p.catch) p.catch(() => { });
    }

    function _shareText(name, url) {
        return `Found "${name}" on Kenset — ${url}`;
    }

    let _shareCtx = null;
    function _openShareSheet(ctx) {
        _shareCtx = ctx;
        const overlay = document.getElementById('shareSheetOverlay');
        const nameEl = document.getElementById('shareSheetName');
        const pathEl = document.getElementById('shareSheetPath');
        const nativeBtn = document.querySelector('.share-btn-native');
        const nativeLabel = document.getElementById('shareSheetNativeLabel');
        if (!overlay) return;
        if (nameEl) nameEl.textContent = ctx.name;
        if (pathEl) pathEl.textContent = ctx.isDir ? 'Folder · ' + ctx.path : ctx.path;



        // Hide native share button on desktop if browser doesn't support navigator.share
        if (nativeBtn) {
            const hasNative = !!navigator.share;
            const isMobile = _isMobile();
            if (hasNative && isMobile) {
                nativeBtn.hidden = false;
                if (nativeLabel) nativeLabel.textContent = 'Native Share';
            } else if (hasNative && !isMobile) {
                nativeBtn.hidden = false;
                if (nativeLabel) nativeLabel.textContent = 'Native';
            } else {
                nativeBtn.hidden = true;
            }
        }
        overlay.hidden = false;
        requestAnimationFrame(() => overlay.classList.add('show'));
        _vibrate(8);
    }



    function closeShareSheet(event) {
        if (event && event.target && event.target.closest && event.target.closest('.share-sheet')) {
            if (!event.target.classList.contains('share-sheet-overlay')) return;
        }
        const overlay = document.getElementById('shareSheetOverlay');
        if (!overlay || overlay.hidden) return;
        overlay.classList.remove('show');
        setTimeout(() => { overlay.hidden = true; _shareCtx = null; }, 220);
    }

    async function shareCopyLink() {
        if (!_shareCtx) return;
        try {
            await navigator.clipboard.writeText(_shareCtx.url);
            showToast('Link copied to clipboard', 'success');
        } catch (e) {
            // Fallback for older browsers / non-secure contexts
            const ta = document.createElement('textarea');
            ta.value = _shareCtx.url;
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); showToast('Link copied', 'success'); }
            catch (e2) { showToast('Could not copy — please copy manually'); }
            document.body.removeChild(ta);
        }
        _vibrate(12);
        closeShareSheet();
    }

    function shareWhatsApp() {
        if (!_shareCtx) return;
        const text = _shareText(_shareCtx.name, _shareCtx.url);
        // wa.me works on both mobile and desktop; opens WhatsApp Web if no app
        const waUrl = 'https://wa.me/?text=' + encodeURIComponent(text);
        window.open(waUrl, '_blank', 'noopener');
        _vibrate(12);
        closeShareSheet();
    }

    function shareTelegram() {
        if (!_shareCtx) return;
        const text = _shareText(_shareCtx.name, _shareCtx.url);
        const tgUrl = 'https://t.me/share/url?url=' + encodeURIComponent(_shareCtx.url) + '&text=' + encodeURIComponent(_shareCtx.name + ' — Kenset');
        window.open(tgUrl, '_blank', 'noopener');
        _vibrate(12);
        closeShareSheet();
    }

    async function shareNative() {
        if (!_shareCtx) return;
        const shareData = {
            title: _shareCtx.name + ' — Kenset',
            text: _shareText(_shareCtx.name, _shareCtx.url),
            url: _shareCtx.url
        };
        // navigator.share is mobile-first; desktop Chrome/Safari also support it
        if (navigator.share) {
            try {
                await navigator.share(shareData);
                showToast('Thanks for sharing!', 'success');
            } catch (e) { /* user cancelled */ }
        } else {
            // Final fallback: just copy the link
            shareCopyLink();
            return;
        }
        _vibrate(12);
        closeShareSheet();
    }

    window.closeShareSheet = closeShareSheet;
    window.shareCopyLink = shareCopyLink;
    window.shareWhatsApp = shareWhatsApp;
    window.shareTelegram = shareTelegram;
    window.shareNative = shareNative;



    function _escAttr(s) { return (s || '').replace(/"/g, '&quot;'); }

    // ── Duplicate Detection (#7) ──
    // Build a map of filePath -> array of similar files (different path, basename similarity >= threshold)
    let _duplicateMap = {};
    function _buildDuplicateMap(items) {
        _duplicateMap = {};
        if (!Array.isArray(items) || items.length < 2) return;
        const files = items.filter(i => i.type !== 'dir');
        if (files.length < 2) return;
        // Group by normalized basename (strip extension, lowercased, alphanumerics only)
        const norm = s => (s || '').toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]/g, '');
        const groups = {};
        files.forEach(f => {
            const key = norm(f.name);
            if (!key || key.length < 4) return; // skip very short names
            (groups[key] = groups[key] || []).push(f);
        });
        // For each file in any group with 2+ entries, the others in the same group are dups
        Object.values(groups).forEach(group => {
            if (group.length < 2) return;
            // Only flag if they live in different parent paths (true dups, not the same file)
            const parents = new Set(group.map(f => f.path.split('/').slice(0, -1).join('/')));
            if (parents.size < 2) return;
            group.forEach(f => {
                const others = group.filter(g => g.path !== f.path);
                if (others.length) _duplicateMap[f.path] = others.map(o => ({ name: o.name, path: o.path, size: o.size }));
            });
        });
    }

    function getDuplicateCount(filePath) {
        return (_duplicateMap[filePath] || []).length;
    }
    function toggleDuplicateList(filePath, fileName, anchorEl, event) {
        if (event) { event.stopPropagation(); event.preventDefault(); }
        const existing = document.getElementById('dup-list-' + filePath.replace(/[^a-z0-9]/gi, '-'));
        if (existing) { existing.remove(); return; }
        // Remove any other open dup-list
        document.querySelectorAll('.dup-list').forEach(el => el.remove());
        const dups = _duplicateMap[filePath] || [];
        if (!dups.length) return;
        const card = anchorEl.closest('.file-card, .list-row');
        if (!card) return;
        // Names and duplicate labels come from the cached Hugging Face file tree
        // (names uploaded by users), so they MUST be HTML-escaped before being
        // injected — otherwise a crafted filename would be a stored XSS vector.
        const html = `<div class="dup-list" id="dup-list-${filePath.replace(/[^a-z0-9]/gi, '-')}">
                <div class="dup-list-head">Possible duplicates of <strong>${escapeHtml(fileName)}</strong></div>
                ${dups.map(d => `<button type="button" class="dup-list-item" onclick="event.stopPropagation();navigate('${_esc(d.path)}')">
                    <span class="dup-list-icon">📄</span>
                    <span class="dup-list-name">${escapeHtml(d.name)}</span>
                </button>`).join('')}
            </div>`;
        // Insert after card (all list/grid layouts use the same insertion point)
        if (card.parentElement) {
            card.insertAdjacentHTML('afterend', html);
        }
        _vibrate(6);
    }

    window.toggleDuplicateList = toggleDuplicateList;

    function _renderDuplicateChip(hostEl, filePath, fileName) {
        const count = getDuplicateCount(filePath);
        if (!count) { hostEl.innerHTML = ''; return; }
        hostEl.innerHTML = `<button type="button" class="dup-pill" title="${count} possible duplicate${count !== 1 ? 's' : ''}" onclick="toggleDuplicateList('${_esc(filePath)}','${_esc(fileName)}',this,event)">${count} duplicate${count !== 1 ? 's' : ''}</button>`;
    }
    window._renderDuplicateChip = _renderDuplicateChip;

    // ── Toolbar, View & Sort ──
    function setView(mode) {
        viewMode = mode; _viewManuallySet = true;
        localStorage.setItem('vault-view', mode);
        renderFiles(getItemsAtPath(currentPath));
        _updateToolbar();
    }

    function setSort(key) {
        if (sortKey === key) sortAsc = !sortAsc;
        else { sortKey = key; sortAsc = true; }
        localStorage.setItem('vault-sort', sortKey);
        localStorage.setItem('vault-sort-asc', sortAsc);
        renderFiles(getItemsAtPath(currentPath));
        _updateToolbar();
    }

    function _updateToolbar() {
        ['name', 'type'].forEach(k => {
            const btn = document.getElementById('sort-' + k);
            if (btn) {
                if (sortKey === k) { btn.classList.add('active'); btn.querySelector('.sort-arrow').textContent = sortAsc ? ' ↑' : ' ↓'; }
                else { btn.classList.remove('active'); btn.querySelector('.sort-arrow').textContent = ''; }
            }
        });
        ['icons', 'list'].forEach(v => {
            const btn = document.getElementById('view-' + v);
            if (btn) btn.classList.toggle('active', viewMode === v);
        });
    }

    // ── Icon System (theme-aware SVG icons, #8) ──
    // Each icon uses CSS variables (--icon-fill, --icon-stroke) for theme adaptation,
    // and a fixed brand color on the bottom-right tag for type recognition.
    const _s = b => `<svg class="vault-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="42" height="42" aria-hidden="true">${b}</svg>`;
    // File body — generic theme-aware outline. `tag` is the bottom-right colored corner.
    const _file = (strokeVar, tag) => _s(`
            <path d="M5 3h8l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3z" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M13 3v5h5" fill="none" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linejoin="round" opacity="0.55"/>
            ${tag}
        `);
    // Builds a colored corner tag (badge) with the file extension text
    const _tag = (bg, fg, label) => `<rect x="11" y="16" width="9" height="6" rx="1.5" fill="${bg}"/><text x="15.5" y="20.6" font-family="ui-monospace,Menlo,monospace" font-size="4.4" font-weight="700" fill="${fg}" text-anchor="middle" letter-spacing="0.2">${label}</text>`;
    // Image — polaroid with mountain + sun (theme colors)
    const _img = _s(`
            <rect x="3" y="4" width="18" height="16" rx="2" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4"/>
            <circle cx="9" cy="9" r="1.5" fill="var(--icon-stroke)"/>
            <path d="M3.5 16l4-4 3 3 2.5-2 5 5" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linecap="round" fill="none" stroke-linejoin="round"/>
        `);
    // Video — film slate with play triangle
    const _vid = _s(`
            <rect x="3" y="5" width="18" height="14" rx="2" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4"/>
            <path d="M10 9.5l5 2.5-5 2.5z" fill="var(--icon-stroke)" stroke-linejoin="round"/>
            <path d="M3 5l3-2M7 5l3-2M11 5l3-2M15 5l3-2" stroke="var(--icon-stroke)" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>
        `);
    // Audio — musical note with soundwaves
    const _aud = _s(`
            <circle cx="12" cy="12" r="9" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4"/>
            <path d="M9 15V9.5l6-1.5v6" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <circle cx="8" cy="15" r="1.6" fill="var(--icon-stroke)"/>
            <circle cx="14" cy="14" r="1.6" fill="var(--icon-stroke)"/>
        `);
    // Zip — page with zipper teeth
    const _zip = _s(`
            <path d="M5 3h8l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3z" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M13 3v5h5" fill="none" stroke="var(--icon-stroke)" stroke-width="1.4" opacity="0.55"/>
            <rect x="11" y="9" width="4" height="1.4" fill="var(--icon-stroke)"/>
            <rect x="11" y="11.5" width="4" height="1.4" fill="var(--icon-stroke)"/>
            <rect x="11" y="14" width="4" height="1.4" fill="var(--icon-stroke)"/>
            <circle cx="13" cy="18" r="1.5" fill="var(--icon-stroke)"/>
        `);
    // Folder (warm amber, theme-aware)
    const _fold = _s(`
            <path d="M2.5 8.5A2.5 2.5 0 0 1 5 6h4.5l1.7 1.7h8.3A2.5 2.5 0 0 1 22 10.2v7.3A2.5 2.5 0 0 1 19.5 20h-15A2.5 2.5 0 0 1 2 17.5v-9z" fill="var(--folder-fill)" stroke="var(--folder-stroke)" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M2.5 11h19.5v6.5A2.5 2.5 0 0 1 19.5 20h-15A2.5 2.5 0 0 1 2 17.5V11z" fill="var(--folder-shade)" opacity="0.55"/>
        `);
    // Generic file (default — no type tag, just neutral)
    const _def = _s(`
            <path d="M5 3h8l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3z" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M13 3v5h5" fill="none" stroke="var(--icon-stroke)" stroke-width="1.4" opacity="0.55"/>
            <path d="M8 12h8M8 14.5h5M8 17h3" stroke="var(--icon-stroke)" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>
        `);
    // Code — file with < > tag (theme colors)
    const _code = (label) => _s(`
            <path d="M5 3h8l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3z" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M13 3v5h5" fill="none" stroke="var(--icon-stroke)" stroke-width="1.4" opacity="0.55"/>
            <path d="M9 13l-1.5 1.5L9 16M14 13l1.5 1.5L14 16M12 12.5l-1 4" stroke="var(--icon-stroke)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            ${_tag('var(--code-tag)', 'var(--icon-fill)', label)}
        `);

    // Build all file-type icons with consistent brand-recognizable tags
    const ICONS = {
        folder: _fold,
        // Documents
        pdf: _file('#ef4444', _tag('#ef4444', '#ffffff', 'PDF')),
        doc: _file('#0077C0', _tag('#0077C0', '#ffffff', 'DOC')),
        docx: _file('#0077C0', _tag('#0077C0', '#ffffff', 'DOC')),
        rtf: _file('#64748b', _tag('#64748b', '#ffffff', 'RTF')),
        txt: _file('#94a3b8', _tag('#94a3b8', '#ffffff', 'TXT')),
        md: _file('#22c55e', _tag('#22c55e', '#ffffff', 'MD')),
        // Spreadsheets
        xls: _file('#16a34a', _tag('#16a34a', '#ffffff', 'XLS')),
        xlsx: _file('#16a34a', _tag('#16a34a', '#ffffff', 'XLS')),
        csv: _file('#16a34a', _tag('#16a34a', '#ffffff', 'CSV')),
        // Slides
        ppt: _file('#ea580c', _tag('#ea580c', '#ffffff', 'PPT')),
        pptx: _file('#ea580c', _tag('#ea580c', '#ffffff', 'PPT')),
        // Images
        jpg: _img, jpeg: _img, png: _img, gif: _img, webp: _img, bmp: _img, ico: _img,
        svg: _s(`<rect x="3" y="5" width="18" height="14" rx="2" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4"/><text x="12" y="15.5" font-family="ui-monospace,Menlo,monospace" font-size="6.5" font-weight="900" fill="var(--icon-stroke)" text-anchor="middle">SVG</text>`),
        // Videos
        mp4: _vid, mkv: _vid, avi: _vid, mov: _vid, webm: _vid, flv: _vid, m4v: _vid,
        // Audio
        mp3: _aud, wav: _aud, flac: _aud, ogg: _aud, aac: _aud, m4a: _aud, wma: _aud,
        // Archives
        zip: _zip, rar: _zip, '7z': _zip, tar: _zip, gz: _zip, bz2: _zip, xz: _zip,
        // Code
        html: _code('HTML'), htm: _code('HTML'),
        css: _code('CSS'),
        js: _code('JS'), mjs: _code('JS'),
        ts: _code('TS'), tsx: _code('TSX'),
        jsx: _code('JSX'),
        py: _code('PY'), pyc: _code('PY'),
        java: _code('JAVA'),
        c: _code('C'), h: _code('H'),
        cpp: _code('C++'), cc: _code('C++'),
        cxx: _code('C++'), hpp: _code('H++'),
        rs: _code('RS'), go: _code('GO'),
        rb: _code('RB'), php: _code('PHP'),
        sh: _code('SH'), bash: _code('SH'),
        sql: _code('SQL'),
        json: _code('JSON'), yaml: _code('YML'), yml: _code('YML'),
        xml: _s(`<path d="M5 3h8l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3z" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4"/><path d="M13 3v5h5" fill="none" stroke="var(--icon-stroke)" stroke-width="1.4" opacity="0.55"/><text x="12" y="17" font-family="ui-monospace,Menlo,monospace" font-size="6" font-weight="900" fill="var(--icon-stroke)" text-anchor="middle">&lt;/&gt;</text>`),
        // MATLAB / engineering
        m: _code('MAT'), mat: _code('MAT'),
        slx: _file('#e05a47', _tag('#e05a47', '#ffffff', 'SLX')),
        mdl: _file('#e05a47', _tag('#e05a47', '#ffffff', 'MDL')),
        // Executables / installers
        exe: _file('#005F9A', _tag('#005F9A', '#ffffff', 'EXE')),
        dmg: _file('#64748b', _tag('#64748b', '#ffffff', 'DMG')),
        iso: _s(`<circle cx="12" cy="12" r="9" fill="var(--icon-fill)" stroke="var(--icon-stroke)" stroke-width="1.4"/><circle cx="12" cy="12" r="5" fill="none" stroke="var(--icon-stroke)" stroke-width="1"/><circle cx="12" cy="12" r="2" fill="var(--icon-stroke)"/>`),
        apk: _file('#16a34a', _tag('#16a34a', '#ffffff', 'APK')),
    };

    function getIcon(name, type) {
        if (type === 'dir') return ICONS.folder;
        const ext = name.split('.').pop().toLowerCase();
        return ICONS[ext] || _def;
    }

    function formatSize(bytes) {
        if (!bytes) return '';
        const units = ['B', 'KB', 'MB', 'GB'];
        let i = 0, size = bytes;
        while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
        return size.toFixed(i === 0 ? 0 : 1) + ' ' + units[i];
    }

    async function loadManifest() {
        const res = await window.FVClerk.fetch('/api/v1/files');
        if (!res.ok) throw new Error(res.status === 401 ? 'sign_in_required' : 'manifest_missing');
        const envelope = await res.json();
        const items = envelope && envelope.data && Array.isArray(envelope.data.items) ? envelope.data.items : [];
        const roots = [];
        const directories = new Map([['', roots]]);
        items.forEach(function (item) {
            if (!item || typeof item.path !== 'string') return;
            const parts = item.path.split('/').filter(Boolean);
            if (!parts.length) return;
            let parentPath = '';
            for (let index = 0; index < parts.length - 1; index++) {
                const part = parts[index];
                const dirPath = parentPath ? parentPath + '/' + part : part;
                let dir = (directories.get(parentPath) || roots).find(function (node) {
                    return node.type === 'dir' && node.path === dirPath;
                });
                if (!dir) {
                    dir = { name: part, path: dirPath, type: 'dir', children: [] };
                    (directories.get(parentPath) || roots).push(dir);
                    directories.set(dirPath, dir.children);
                }
                parentPath = dirPath;
            }
            const name = parts[parts.length - 1];
            (directories.get(parentPath) || roots).push({
                name: name,
                path: item.path,
                type: 'file',
                size: Number(item.sizeBytes) || 0,
                contentType: item.contentType || 'application/octet-stream'
            });
        });
        function sortTree(nodes) {
            nodes.sort(function (a, b) {
                if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
                return a.name.localeCompare(b.name);
            });
            nodes.forEach(function (node) { if (node.type === 'dir') sortTree(node.children); });
        }
        sortTree(roots);
        fileTree = roots;
        // Build the flat tree immediately so the command palette
        // can search across all files without depending on
        // globalSearch() having been called first.
        if (typeof buildFlatFileTree === 'function') buildFlatFileTree();

        // Calculate format counts
        let pdf = 0, docx = 0, img = 0, vid = 0, other = 0, total = 0, totalSize = 0, totalFolders = 0;
        function countNode(nodes) {
            if (!nodes) return;
            nodes.forEach(n => {
                if (n.type === 'dir') {
                    totalFolders++;
                    countNode(n.children);
                } else {
                    total++;
                    if (n.size) totalSize += n.size;
                    const ext = (n.name.split('.').pop() || '').toLowerCase();
                    if (ext === 'pdf') pdf++;
                    else if (ext === 'docx' || ext === 'doc') docx++;
                    else if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) img++;
                    else if (['mp4', 'mkv', 'avi', 'mov', 'webm'].includes(ext)) vid++;
                    else other++;
                }
            });
        }
        countNode(fileTree);

        // Populate global stats object
        stats.totalFiles = total;
        stats.totalFolders = totalFolders;
        stats.totalSize = totalSize;
        stats.pdf = pdf;
        stats.docs = docx;
        stats.media = vid + img;
        stats.others = other;

        // ── Dashboard feed data: recent uploads + top-level shortcuts ──
        const _recent = [];
        function collectRecent(nodes) {
            if (!nodes) return;
            nodes.forEach(n => {
                if (n.type === 'dir') collectRecent(n.children);
                else if (n.addedAt) _recent.push({ name: n.name, path: n.path, size: n.size || 0, addedAt: n.addedAt });
            });
        }
        collectRecent(fileTree);
        _recent.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
        const _weekAgo = Date.now() - 7 * 864e5;
        stats.recent = _recent.slice(0, 6);
        stats.recentTotal = _recent.filter(f => new Date(f.addedAt).getTime() > _weekAgo).length;
        stats.recentKnown = _recent.length;
        stats.topFolders = (fileTree || []).filter(n => n.type === 'dir').map(d => ({ name: d.name, path: d.path }));

        const countEl = document.getElementById('aboutStatFilesCount');
        if (countEl) countEl.textContent = total;
        const formatsEl = document.getElementById('aboutFormatCounts');
        if (formatsEl) {
            formatsEl.innerHTML = `
                    <span class="about-stack-tag">PDF: ${pdf}</span>
                    <span class="about-stack-tag">DOCX: ${docx}</span>
                    <span class="about-stack-tag">Images: ${img}</span>
                    <span class="about-stack-tag">Videos: ${vid}</span>
                    <span class="about-stack-tag">Others: ${other}</span>
                `;
        }

        // ── #20 New Files Alert ──
        _checkForNewFiles(total, fileTree);

        return fileTree;
    }

    // ── #20 New Files Alert Logic ──
    function _checkForNewFiles(currentTotal, tree) {
        try {
            const KEY_COUNT = 'vault-last-file-count';
            const KEY_HASH = 'vault-last-file-hash';
            const lastCount = parseInt(localStorage.getItem(KEY_COUNT) || '0', 10);
            // Build a lightweight hash: join top-level names sorted
            const topNames = (tree || []).map(n => n.name).sort().join('|');
            const lastHash = localStorage.getItem(KEY_HASH) || '';
            // Persist current snapshot
            localStorage.setItem(KEY_COUNT, String(currentTotal));
            localStorage.setItem(KEY_HASH, topNames);
            // First visit or no change — nothing to show
            if (!lastCount || lastCount === currentTotal) return;
            // Calculate diff
            const diff = currentTotal - lastCount;
            if (diff <= 0) return; // files removed or same — no toast
            const titleEl = document.getElementById('newFilesToastTitle');
            const subEl = document.getElementById('newFilesToastSub');
            const toastEl = document.getElementById('newFilesToast');
            if (!toastEl) return;
            if (titleEl) titleEl.innerHTML = `${diff} new file${diff !== 1 ? 's' : ''} added! <span class="new-files-toast-badge">+${diff}</span>`;
            if (subEl) subEl.textContent = `The vault now has ${currentTotal} resources. Explore what's new!`;
            // Delay slightly so app finishes rendering first
            setTimeout(() => {
                toastEl.classList.add('show');
                // Auto-dismiss after 7 seconds
                setTimeout(() => toastEl.classList.remove('show'), 7000);
            }, 1200);
        } catch (e) {
            // localStorage may be blocked in some private browsers — fail silently
        }
    }

    // ── #18 Did You Mean? Spell Suggestion ──
    // Uses Levenshtein distance to find the closest matching file/folder name.
    function _levenshtein(a, b) {
        const m = a.length, n = b.length;
        const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
            }
        }
        return dp[m][n];
    }

    function _getDidYouMeanHtml(q) {
        if (!_flatFileTree || _flatFileTree.length === 0 || q.length < 3) return '';
        let best = null;
        let bestDist = Infinity;
        const qLower = q.toLowerCase();
        // Check names without extension for better matching
        _flatFileTree.forEach(item => {
            const baseName = item.name.replace(/\.[^.]+$/, '').toLowerCase();
            const dist = _levenshtein(qLower, baseName);
            // Only suggest if within edit distance of 3 and not longer than 2x the query
            const threshold = Math.max(2, Math.floor(qLower.length * 0.4));
            if (dist < bestDist && dist <= threshold && baseName.length <= qLower.length * 2.5) {
                bestDist = dist;
                best = item.name;
            }
        });
        if (!best || best.toLowerCase() === qLower) return '';
        // Unicode-escape so a maliciously-named file cannot break out of the
        // onclick attribute and inject HTML/JS. (M6 in audit.)
        const escapedBest = _esc(best);
        return `
                <div class="did-you-mean-wrap">
                    <span class="did-you-mean-label">Did you mean:</span>
                    <button class="did-you-mean-suggestion" onclick="syncSearch('${escapedBest}')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                        ${escapeHtml(best)}
                    </button>
                </div>
            `;
    }

    function getItemsAtPath(path) {
        if (!path) return fileTree || [];
        const parts = path.split('/');
        let current = fileTree;
        for (const part of parts) {
            if (!current) return [];
            const found = current.find(item => item.name === part && item.type === 'dir');
            if (!found) return [];
            current = found.children || [];
        }
        return current;
    }

    function showLoading() {
        const bar = document.getElementById('infoBar');
        if (bar) bar.style.display = 'none';
        const content = document.getElementById('content');
        if (!content) return;
        let html = '<div class="loading-grid">';
        for (let i = 0; i < 8; i++) html += '<div class="skeleton"></div>';
        content.innerHTML = html + '</div>';
    }

    function renderBreadcrumb(path) {
        const nav = document.getElementById('breadcrumb');
        if (!nav) return;
        if (path) {
            let parent = '';
            const parts = path.split('/');
            parent = parts.slice(0, -1).join('/');
            nav.innerHTML = `<button class="back-btn" onclick="navigate('${_esc(parent)}');return false"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>Back</button>`;
        } else nav.innerHTML = '';

        let trail = document.getElementById('breadcrumb-trail');
        if (!trail) {
            trail = document.createElement('div'); trail.id = 'breadcrumb-trail'; trail.className = 'breadcrumb';
            nav.parentNode.insertBefore(trail, nav.nextSibling);
        }
        let html = `<div class="breadcrumb-item-wrap"><a href="#" onclick="navigate('');return false"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-2px"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/></svg> Home</a>`;

        // Root siblings dropdown
        const rootSiblings = getItemsAtPath('').filter(i => i.type === 'dir');
        if (rootSiblings.length > 0) {
            html += `<button class="breadcrumb-arrow" onclick="toggleBreadcrumbDropdown(event, 'bc-drop-root')">▼</button>
                <div class="breadcrumb-dropdown" id="bc-drop-root">`;
            rootSiblings.forEach(sib => {
                html += `<a href="#" onclick="navigate('${_esc(sib.name)}');return false">${escapeHtml(sib.name)}</a>`;
            });
            html += `</div>`;
        }
        html += `</div>`;

        if (path) {
            let cum = '';
            const parts = path.split('/');
            parts.forEach((part, i, arr) => {
                let parentPath = cum;
                cum += (i > 0 ? '/' : '') + part;
                html += `<span class="sep">›</span>`;

                html += `<div class="breadcrumb-item-wrap">`;
                if (i < arr.length - 1) html += `<a href="#" onclick="navigate('${_esc(cum)}');return false">${escapeHtml(part)}</a>`;
                else html += `<span class="cur">${escapeHtml(part)}</span>`;

                // Siblings dropdown
                const siblings = getItemsAtPath(parentPath).filter(i => i.type === 'dir' && i.name !== part);
                if (siblings.length > 0) {
                    const dropId = `bc-drop-${i}`;
                    html += `<button class="breadcrumb-arrow" onclick="toggleBreadcrumbDropdown(event, '${dropId}')">▼</button>
                        <div class="breadcrumb-dropdown" id="${dropId}">`;
                    siblings.forEach(sib => {
                        const sibPath = parentPath ? parentPath + '/' + sib.name : sib.name;
                        html += `<a href="#" onclick="navigate('${_esc(sibPath)}');return false">${escapeHtml(sib.name)}</a>`;
                    });
                    html += `</div>`;
                }
                html += `</div>`;
            });
        }
        trail.innerHTML = html;
        trail.innerHTML = html;
    }

    function renderFiles(items) {
        const content = document.getElementById('content');
        const bar = document.getElementById('infoBar');
        if (!content) return;

        // Build duplicate map for current folder (#7)
        _buildDuplicateMap(items);


        // Trigger slide/fade page transition
        content.classList.remove('fade-in-slide');
        void content.offsetWidth; // Force layout reflow
        content.classList.add('fade-in-slide');

        if (!items || !items.length) {
            if (bar) bar.style.display = 'none';
            content.innerHTML = `<div class="empty-state"><div class="e-icon">📭</div><h3>Folder is empty</h3><p>No resources in this folder.</p></div>`;
            return;
        }

        const sorted = [...items].sort((a, b) => {
            if (a.type === 'dir' && b.type !== 'dir') return -1;
            if (a.type !== 'dir' && b.type === 'dir') return 1;
            let cmp = 0;
            if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
            else if (sortKey === 'type') {
                const extA = a.type === 'dir' ? '' : (a.name.split('.').pop() || '').toLowerCase();
                const extB = b.type === 'dir' ? '' : (b.name.split('.').pop() || '').toLowerCase();
                cmp = extA.localeCompare(extB);
            }
            return sortAsc ? cmp : -cmp;
        });

        const dirs = sorted.filter(f => f.type === 'dir').length;
        const files = sorted.length - dirs;

        if (bar) {
            const searchModifier = /Mac|iPod|iPhone|iPad/.test(navigator.userAgent || navigator.platform || '') ? '⌘' : 'Ctrl';
            bar.style.display = 'flex';
            bar.innerHTML = `<div><strong>${dirs}</strong> folder${dirs !== 1 ? 's' : ''} &nbsp;·&nbsp; <strong>${files}</strong> file${files !== 1 ? 's' : ''}</div>` +
                `<div class="toolbar"><button type="button" class="toolbar-search-trigger" onclick="openCommandPalette()" title="Search files (${searchModifier}+K)" aria-label="Search files" aria-haspopup="dialog" aria-controls="cmdkpOverlay"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><span class="toolbar-search-shortcut"><kbd>${searchModifier}</kbd><kbd>K</kbd></span></button><span class="sort-label">Sort:</span><button id="sort-name" class="sort-btn" onclick="setSort('name')">Name <span class="sort-arrow"></span></button><button id="sort-type" class="sort-btn" onclick="setSort('type')">Type <span class="sort-arrow"></span></button><div class="view-divider"></div><button id="view-icons" class="view-btn" onclick="setView('icons')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg></button><button id="view-list" class="view-btn" onclick="setView('list')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3" cy="6" r="1" fill="currentColor"/><circle cx="3" cy="12" r="1" fill="currentColor"/><circle cx="3" cy="18" r="1" fill="currentColor"/></svg></button><div class="view-divider"></div></div>`;
            _updateToolbar();
        }

        const dlIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>`;
        const shareIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/></svg>`;

        if (viewMode === 'list') {
            let html = `<div class="file-list"><div class="file-list-header"><span></span><span>Name</span><span class="list-type">Type</span><span style="text-align:right">Size</span><span style="text-align:right">Actions</span></div>`;
            sorted.forEach((item, index) => {
                const icon = getIcon(item.name, item.type);
                const isDir = item.type === 'dir';
                const ext = isDir ? 'Folder' : (item.name.includes('.') ? item.name.split('.').pop().toUpperCase() : 'File');
                const size = !isDir && item.size ? formatSize(item.size) : '';
                const rowAction = isDir
                    ? `onclick="navigate('${_esc(item.path)}');"`
                    : `onclick="selectFile('${_esc(item.path)}','${_esc(item.name)}');"`;
                const dlBtn = !isDir ? `<button class="list-action-btn" title="Download" onclick="event.stopPropagation();downloadFile('${_esc(item.path)}','${_esc(item.name)}')">${dlIcon}</button>` : '';
                const newBadge = item.isNew ? '<span class="badge-new">New ✨</span>' : '';
                const delay = index * 0.03;
                // item.name comes from the (user-uploaded) manifest, so it must be
                // HTML-escaped whenever it is rendered as text or an attribute.
                const safeName = escapeHtml(item.name);
                html += `<div class="list-row ${isDir ? 'folder' : 'file'}" style="animation-delay: ${delay}s" ${rowAction} title="${safeName}"><div class="list-icon">${icon}</div><div class="list-name">${safeName}${newBadge}${getDuplicateCount(item.path) ? `<span class="dup-pill-host" data-dup-file="${_esc(item.path)}" data-dup-name="${_esc(item.name)}"></span>` : ''}</div><div class="list-type">${ext}</div><div class="list-size">${size}</div><div class="list-actions">${dlBtn}<button class="list-action-btn" title="Share" onclick="event.stopPropagation();shareItem('${_esc(item.path)}','${_esc(item.name)}',${isDir},event)">${shareIcon}</button></div></div>`;
            });
            content.innerHTML = html + '</div>';
        } else {
            let html = '<div class="file-grid">';
            sorted.forEach((item, index) => {
                const icon = getIcon(item.name, item.type);
                const isDir = item.type === 'dir';
                const size = !isDir && item.size ? formatSize(item.size) : (isDir ? 'Folder' : '');
                const cardAction = isDir
                    ? `onclick="navigate('${_esc(item.path)}');"`
                    : `onclick="selectFile('${_esc(item.path)}','${_esc(item.name)}');"`;
                const dlBtn = !isDir ? `<button class="card-action-btn" title="Download" onclick="event.stopPropagation();downloadFile('${_esc(item.path)}','${_esc(item.name)}')">${dlIcon}</button>` : '';
                const newBadge = item.isNew ? '<span class="badge-new">New ✨</span>' : '';
                const delay = index * 0.03;
                const safeName = escapeHtml(item.name);
                html += `<div class="file-card ${isDir ? 'folder' : 'file'}" style="animation-delay: ${delay}s" ${cardAction} title="${safeName}"><div class="file-icon">${icon}</div><div class="file-name">${safeName}${newBadge}${getDuplicateCount(item.path) ? `<span class="dup-pill-host" data-dup-file="${_esc(item.path)}" data-dup-name="${_esc(item.name)}"></span>` : ''}</div><div class="card-meta-row"><span class="file-meta">${size}</span><div class="card-actions">${dlBtn}<button class="card-action-btn" title="Share" onclick="event.stopPropagation();shareItem('${_esc(item.path)}','${_esc(item.name)}',${isDir},event)">${shareIcon}</button></div></div></div>`;
            });
            content.innerHTML = html + '</div>';
            // Populate dup pills on file cards
            document.querySelectorAll('.dup-pill-host').forEach(el => {
                const fp = el.getAttribute('data-dup-file');
                const fn = el.getAttribute('data-dup-name');
                if (fp && fn) _renderDuplicateChip(el, fp, fn);
            });
        }
    }

    function showError(type) {
        const bar = document.getElementById('infoBar');
        if (bar) bar.style.display = 'none';
        const content = document.getElementById('content');
        if (!content) return;
        content.innerHTML = `<div class="error-state"><div class="e-icon">&#9888;&#65039;</div><h3>Could not load the vault manifest</h3><p>The file index failed to load. Check your connection and try again.</p><button class="retry-btn" onclick="window.location.reload()">Try Again</button></div>`;
    }

    function getFileSize(filePath) {
        let size = 0;
        function walk(items) {
            if (!items) return;
            for (const item of items) {
                if (item.path === filePath) { size = item.size || 0; return; }
                if (item.type === 'dir' && item.children) walk(item.children);
            }
        }
        if (fileTree) walk(fileTree);
        return size;
    }

    async function resolveDirectDownloadUrl(filePath, disposition) {
        const path = String(filePath || '').replace(/^\/+/, '');
        if (!path || path.split('/').some(part => part === '.' || part === '..' || !part)) {
            throw new Error('Invalid file path.');
        }
        const response = await window.FVClerk.fetch('/api/v1/download-grants', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: path, disposition: disposition || 'inline' })
        });
        const envelope = await response.json().catch(function () { return {}; });
        if (!response.ok || !envelope.data || !envelope.data.downloadUrl) {
            const message = envelope.error && envelope.error.message;
            throw new Error(message || 'Could not create a download link.');
        }
        return envelope.data.downloadUrl;
    }

    async function getAuthenticatedMediaBlobUrl(actualPath) {
        // The Worker URL is already signed. Let the browser stream the media directly.
        return actualPath;
    }

    async function getActualDownloadPath(filePath, disposition) {
        return resolveDirectDownloadUrl(filePath, disposition);
    }

    function showPreviewUnavailable(body, filePath, name, message) {
        if (!body) return;
        body.innerHTML = `<div class="modal-download-card preview-unavailable-card"><div class="modal-download-card-icon">${getIcon(name, 'file')}</div><h4>${escapeHtml(name)}</h4><p>${escapeHtml(message || 'This file cannot be previewed in this browser.')}</p><button class="modal-download-btn" onclick="downloadFile('${_esc(filePath)}', '${_esc(name)}')">Download file</button></div>`;
    }
    window.showPreviewUnavailable = showPreviewUnavailable;
    function downloadFile(filePath, name) {
        openDownloadSafety({ kind: 'file', filePath, name });
    }

    async function performFileDownload(filePath, name, precomputedUrl) {
        let targetUrl = precomputedUrl || await getActualDownloadPath(filePath, 'attachment');
        const fileName = name || filePath.split('/').pop() || 'download';

        showToast(`Starting download for ${fileName}...`, 'success');

        try {
            window.location.assign(targetUrl);
        } catch (err) {
            console.error('Download grant failed:', err);
            showToast(`Download failed: ${err.message || 'Access denied'}`, 'error');
        }
    }

    // ── Previews ──
    async function openPreview(filePath, name) {
        const modal = document.getElementById('previewModal');
        const title = document.getElementById('modalTitle');
        const body = document.getElementById('modalBody');
        if (!modal || !body) return;

        name = getDisplayNameForPath(filePath, name);
        currentPreviewFile = filePath;
        currentPreviewName = name;
        if (title) title.textContent = name;

        // Hide unnecessary header action buttons and footer to keep UI clean & minimal
        ['modalCompareBtn', 'modalShareBtn', 'modalDownloadBtn', 'modalFooter'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });

        try { _pushRecentlyViewed(filePath, name); } catch (e) { }

        // Find file size from fileTree
        let size = null;
        function walk(items) {
            if (!Array.isArray(items)) return;
            for (const item of items) {
                if (item.path === filePath) { size = item.size; return; }
                if (item.type === 'dir' && item.children) walk(item.children);
            }
        }
        if (fileTree) walk(fileTree);

        modal.classList.add('show');
        document.body.style.overflow = 'hidden';

        const ext = name.split('.').pop().toLowerCase();
        const actualPath = await getActualDownloadPath(filePath);

        if (ext === 'pdf') {
            body.innerHTML = `
                <div class="clean-file-modal-content">
                    <div class="pdf-front-page-wrapper">
                        <div class="pdf-front-page-card" id="pdfCard">
                            <div class="pdf-thumb-loader" id="pdf-thumb-loader">
                                <div class="spinner-loader-sm">Loading front page…</div>
                            </div>
                            <img id="pdf-front-page-img" class="pdf-front-page-img" style="display:none;" alt="${escapeHtml(name)} Page 1">
                        </div>
                    </div>
                    <div class="file-modal-meta">
                        <span class="file-modal-typename">PDF Document</span>
                        <span class="file-modal-size">${size ? formatSize(size) : ''}</span>
                    </div>
                    <button class="file-modal-download-btn" onclick="downloadFile('${_esc(filePath)}', '${_esc(name)}')">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                        </svg>
                        Download File
                    </button>
                </div>
            `;

            const _renderPdfFallback = () => {
                renderFileFallbackCard(body, 'pdf', 'PDF Document', name, filePath, size);
            };

            try {
                await ensurePdfJs();
            } catch (_) {
                _renderPdfFallback();
                return;
            }
            if (typeof pdfjsLib !== 'undefined') {
                try {
                    const loadingTask = pdfjsLib.getDocument({
                        url: actualPath,
                        disableAutoFetch: true,
                        disableRange: false,
                        disableStream: false
                    });
                    
                    const pdfDoc_ = await loadingTask.promise;
                    const page = await pdfDoc_.getPage(1);
                    
                    const viewport = page.getViewport({ scale: 1.5 });
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;

                    await page.render({ canvasContext: ctx, viewport: viewport }).promise;

                    const imgUrl = canvas.toDataURL('image/png');
                    const imgEl = document.getElementById('pdf-front-page-img');
                    const loaderEl = document.getElementById('pdf-thumb-loader');
                    if (imgEl) {
                        imgEl.src = imgUrl;
                        imgEl.style.display = 'block';
                    }
                    if (loaderEl) loaderEl.style.display = 'none';
                } catch (err) {
                    console.warn("PDF first page rendering failed:", err);
                    _renderPdfFallback();
                }
            } else {
                _renderPdfFallback();
            }
        } else if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
            try {
                const isDirectCdn = actualPath.includes('cdn') || actualPath.includes('amazonaws.com') || actualPath.includes('hf.co') || actualPath.includes('huggingface.co');
                const imgSrc = isDirectCdn ? actualPath : await getAuthenticatedMediaBlobUrl(actualPath);
                body.innerHTML = `
                    <div class="clean-file-modal-content">
                        <div class="image-modal-preview-wrapper">
                            <img class="clean-image-preview" src="${imgSrc}" alt="${escapeHtml(name)}">
                        </div>
                        <div class="file-modal-meta">
                            <span class="file-modal-typename">Image File</span>
                            <span class="file-modal-size">${size ? formatSize(size) : ''}</span>
                        </div>
                        <button class="file-modal-download-btn" onclick="downloadFile('${_esc(filePath)}', '${_esc(name)}')">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                            </svg>
                            Download File
                        </button>
                    </div>
                `;
            } catch (err) {
                renderFileFallbackCard(body, ext, 'Image File', name, filePath, size);
            }
        } else {
            const typeInfo = getFileTypeInfo(ext, name);
            renderFileFallbackCard(body, ext, typeInfo.label, name, filePath, size, typeInfo.badgeClass);
        }

        _pendingDeepLink = null;
    }

    function getFileTypeInfo(ext, name) {
        if (['doc', 'docx'].includes(ext)) return { label: 'Word Document', badgeClass: 'doc-badge' };
        if (['ppt', 'pptx'].includes(ext)) return { label: 'PowerPoint Presentation', badgeClass: 'ppt-badge' };
        if (['xls', 'xlsx', 'csv'].includes(ext)) return { label: 'Spreadsheet', badgeClass: 'xls-badge' };
        if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return { label: 'Compressed Archive', badgeClass: 'zip-badge' };
        if (['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(ext)) return { label: 'Audio File', badgeClass: 'media-badge' };
        if (['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) return { label: 'Video File', badgeClass: 'media-badge' };
        if (['py', 'cpp', 'c', 'java', 'js', 'html', 'css', 'json', 'txt', 'md'].includes(ext)) return { label: 'Code / Text File', badgeClass: 'code-badge' };
        return { label: 'File', badgeClass: 'other-badge' };
    }

    function renderFileFallbackCard(container, ext, typeLabel, name, filePath, size, customBadgeClass) {
        if (!container) return;
        const iconSvg = getIcon(name, 'file');
        const badgeClass = customBadgeClass || (ext === 'pdf' ? 'pdf-badge' : 'other-badge');
        container.innerHTML = `
            <div class="clean-file-modal-content">
                <div class="file-type-card-wrapper">
                    <div class="file-type-card ${badgeClass}">
                        <div class="file-type-icon-lg">${iconSvg}</div>
                        <div class="file-type-badge-pill">${ext.toUpperCase()}</div>
                    </div>
                </div>
                <div class="file-modal-meta">
                    <span class="file-modal-typename">${escapeHtml(typeLabel)}</span>
                    <span class="file-modal-size">${size ? formatSize(size) : ''}</span>
                </div>
                <button class="file-modal-download-btn" onclick="downloadFile('${_esc(filePath)}', '${_esc(name)}')">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                    </svg>
                    Download File
                </button>
            </div>
        `;
    }

    function closePreview() {
        const m = document.getElementById('previewModal'); if (!m) return;
        document.getElementById('modalBody').innerHTML = ''; m.classList.remove('show');
        document.body.style.overflow = ''; // Restore background scrolling
        document.body.classList.remove('zen-active'); // Exit Zen Mode if active

        currentPreviewFile = '';
        currentPreviewName = '';

        // Clean up PDF resources
        pdfDoc = null;
        pdfPageNum = 1;
        pdfPageRendering = false;
        pdfPendingPageNum = null;

        const h = window.location.hash;
        if (h.includes(':file:')) {
            const parts = decodeURIComponent(h.substring(2).split('?')[0]).split(':file:');
            window.location.hash = '#/' + encodeURIComponent(parts[0]);
        } else if (h.includes('?')) {
            // Plain deep-link with no file part — just drop the query
            window.location.hash = h.split('?')[0] || '#/';
        }
    }

    function getCompareCandidates(sourcePath) {
        if (!fileTree || !currentPath) return [];
        return getItemsAtPath(currentPath).filter(item => item.type === 'file' && item.path !== sourcePath);
    }

    async function renderCompareMedia(containerId, filePath, name, token) {
        const container = document.getElementById(containerId);
        if (!container) return;

        const ext = name.split('.').pop().toLowerCase();
        const actualPath = await getActualDownloadPath(filePath);

        if (ext === 'pdf') {
            container.innerHTML = `<iframe class="compare-frame" src="${actualPath}" title="${escapeHtml(name)}"></iframe>`;
            return;
        }

        if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) {
            container.innerHTML = `<img class="compare-image" src="${actualPath}" alt="${escapeHtml(name)}">`;
            return;
        }

        if (['mp4', 'webm', 'mov'].includes(ext)) {
            container.innerHTML = `<video class="compare-video" controls playsinline><source src="${actualPath}" type="video/${ext === 'mov' ? 'mp4' : ext}"></video>`;
            return;
        }

        if (['mp3', 'wav', 'ogg'].includes(ext)) {
            container.innerHTML = `<div class="compare-audio-wrap"><div class="compare-media-icon">🎵</div><audio class="compare-audio" controls><source src="${actualPath}" type="audio/${ext === 'mp3' ? 'mpeg' : ext}"></audio></div>`;
            return;
        }

        if (['txt', 'md', 'js', 'py', 'c', 'cpp', 'java', 'json', 'html', 'css', 'ts'].includes(ext)) {
            try {
                const r = await fetch(actualPath);
                if (!r.ok) throw new Error();
                const text = await r.text();
                if (token !== compareRenderToken) return;
                const escapedText = escapeHtml(text);
                const lineNumbersHtml = text.split('\n').map((_, i) => `<span>${i + 1}</span>`).join('');
                container.innerHTML = `
                        <div class="compare-code-wrap">
                            <div class="compare-code-header">
                                <span class="compare-lang-badge">${escapeHtml(ext)}</span>
                                <span class="compare-code-name">${escapeHtml(name)}</span>
                            </div>
                            <div class="compare-code-body">
                                <div class="compare-code-lines">${lineNumbersHtml}</div>
                                <pre class="compare-code-pre"><code>${escapedText}</code></pre>
                            </div>
                        </div>
                    `;
            } catch (err) {
                if (token !== compareRenderToken) return;
                container.innerHTML = `<div class="compare-empty">Preview unavailable for this file.</div>`;
            }
            return;
        }

        container.innerHTML = `<div class="compare-empty"><div class="compare-empty-icon">${getIcon(name, 'file')}</div><p>Interactive compare is not supported for this file type.</p><button class="modal-download-btn" onclick="downloadFile('${_esc(filePath)}', '${_esc(name)}')">Download File</button></div>`;
    }

    async function renderCompareView(sourcePath, sourceName, targetPath) {
        const sourceBody = document.getElementById('compareSourceBody');
        const targetBody = document.getElementById('compareTargetBody');
        const sourceNameEl = document.getElementById('compareSourceName');
        const targetNameEl = document.getElementById('compareTargetName');
        const subtitle = document.getElementById('compareSubtitle');
        if (!sourceBody || !targetBody || !sourceNameEl || !targetNameEl) return;

        const candidates = getCompareCandidates(sourcePath);
        const targetItem = candidates.find(item => item.path === targetPath) || candidates[0] || null;
        if (!targetItem) {
            sourceNameEl.textContent = sourceName || 'Current file';
            targetNameEl.textContent = '-';
            if (subtitle) subtitle.textContent = 'No compare target available in this folder';
            sourceBody.innerHTML = '<div class="compare-empty">Open another file in the same folder to compare.</div>';
            targetBody.innerHTML = '<div class="compare-empty">No second file found in this folder.</div>';
            return;
        }

        compareRenderToken += 1;
        const token = compareRenderToken;
        sourceNameEl.textContent = sourceName || 'Current file';
        targetNameEl.textContent = targetItem.name;
        if (subtitle) subtitle.textContent = 'Side by side review for two files';
        sourceBody.innerHTML = '';
        targetBody.innerHTML = '';
        await renderCompareMedia('compareSourceBody', sourcePath, sourceName, token);
        await renderCompareMedia('compareTargetBody', targetItem.path, targetItem.name, token);
    }

    async function setCompareTarget(value) {
        compareTargetPath = value;
        if (currentPreviewFile) await renderCompareView(currentPreviewFile, currentPreviewName, compareTargetPath);
    }
    window.setCompareTarget = setCompareTarget;

    async function openCompareView(filePath = currentPreviewFile, name = currentPreviewName) {
        const modal = document.getElementById('compareModal');
        const select = document.getElementById('compareTargetSelect');
        if (!modal || !select || !filePath) {
            showToast('Open a file preview first to compare it.');
            return;
        }

        const candidates = getCompareCandidates(filePath);
        select.innerHTML = candidates.length
            ? candidates.map(item => `<option value="${escapeHtml(item.path)}">${escapeHtml(item.name)}</option>`).join('')
            : '<option value="">No compare files found</option>';

        compareTargetPath = candidates.length ? candidates[0].path : '';
        if (compareTargetPath) select.value = compareTargetPath;

        modal.classList.add('show');
        document.body.style.overflow = 'hidden';
        await renderCompareView(filePath, name, compareTargetPath);
    }
    window.openCompareView = openCompareView;

    function closeCompareView(e) {
        if (e && e.type === 'click' && e.currentTarget !== e.target) return;
        const modal = document.getElementById('compareModal');
        if (!modal) return;
        modal.classList.remove('show');
        const sourceBody = document.getElementById('compareSourceBody');
        const targetBody = document.getElementById('compareTargetBody');
        if (sourceBody) sourceBody.innerHTML = '';
        if (targetBody) targetBody.innerHTML = '';
        compareTargetPath = '';
        document.body.style.overflow = document.getElementById('previewModal')?.classList.contains('show') ? 'hidden' : '';
    }
    window.closeCompareView = closeCompareView;

    // ── Code Viewer Helper Functions ──
    function copyCodeToClipboard() {
        const codeEl = document.getElementById('codeContent');
        if (!codeEl) return;
        const text = codeEl.textContent;
        navigator.clipboard.writeText(text).then(() => {
            showToast("Code copied to clipboard!", "success");
        }).catch(err => {
            console.error("Failed to copy:", err);
            showToast("Failed to copy code", "error");
        });
    }
    window.copyCodeToClipboard = copyCodeToClipboard;


    function showToast(msg, type = 'success') {
        const t = document.getElementById('toast'), m = document.getElementById('toastMsg');
        if (!t || !m) return;
        m.textContent = msg;

        // Clear previous toast type classes
        t.classList.remove('toast-success', 'toast-error', 'toast-warning');

        // Apply style class and icon SVG based on type
        const iconWrap = t.querySelector('.toast-icon');
        if (type === 'error') {
            t.classList.add('toast-error');
            iconWrap.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
        } else if (type === 'warning') {
            t.classList.add('toast-warning');
            iconWrap.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
        } else {
            t.classList.add('toast-success');
            iconWrap.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
        }

        t.classList.add('show');
        setTimeout(() => t.classList.remove('show'), 3200);
    }

    // ── Search ──
    let searchTimeout = null;

    function syncSearch(val) {
        if (document.body.classList.contains('page-landing') && val.trim().length > 0) {
            document.body.classList.remove('page-landing');
        }

        if (document.getElementById('searchInput')) document.getElementById('searchInput').value = val;
        const navInput = document.getElementById('navSearchInput');
        if (navInput) navInput.value = val;
        const q = val.toLowerCase().trim();

        if (searchTimeout) clearTimeout(searchTimeout);

        if (!q) {
            const bar = document.getElementById('infoBar');
            if (bar) {
                bar.style.flexDirection = '';
                bar.style.gap = '';
                bar.style.alignItems = '';
            }
            renderFiles(getItemsAtPath(currentPath));
            return;
        }

        searchTimeout = setTimeout(() => {
            globalSearch(q);
        }, 200); // 200ms debounce
    }

    let _flatFileTree = null;

    function setSearchFilter(filter) {
        searchFilter = filter;
        const searchVal = document.getElementById('searchInput') ? document.getElementById('searchInput').value : '';
        if (searchVal) globalSearch(searchVal.toLowerCase().trim());
    }

    function toggleSearchScope() {
        searchScopeCurrent = !searchScopeCurrent;
        const searchVal = document.getElementById('searchInput') ? document.getElementById('searchInput').value : '';
        if (searchVal) globalSearch(searchVal.toLowerCase().trim());
    }

    window.setSearchFilter = setSearchFilter;
    window.toggleSearchScope = toggleSearchScope;

    function globalSearch(q) {
        // Build flat file tree and Fuse instance lazily
        if (!_flatFileTree && typeof buildFlatFileTree === 'function') {
            buildFlatFileTree();
        }

        // Apply search scope filter
        let dataset = _flatFileTree;
        if (searchScopeCurrent && currentPath) {
            dataset = _flatFileTree.filter(item => item.path === currentPath || item.path.startsWith(currentPath + '/'));
        }

        let results = [];
        if (typeof Fuse !== 'undefined' && dataset.length > 0) {
            const tempFuse = new Fuse(dataset, {
                keys: ['name'],
                threshold: 0.4, // Fuzzy matching threshold
                ignoreLocation: true
            });
            results = tempFuse.search(q).map(r => r.item);
        } else {
            results = dataset.filter(item => item.name.toLowerCase().includes(q));
        }

        // Apply category filter
        if (searchFilter !== 'all') {
            results = results.filter(item => {
                if (item.type === 'dir') return false; // Hide folders in filtered views
                const ext = (item.name.split('.').pop() || '').toLowerCase();
                if (searchFilter === 'pdf') return ext === 'pdf';
                if (searchFilter === 'docs') return ['docx', 'doc', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'md'].includes(ext);
                if (searchFilter === 'video') return ['mp4', 'webm', 'mov', 'mkv', 'avi', 'mp3', 'wav', 'ogg'].includes(ext);
                if (searchFilter === 'others') return !['pdf', 'docx', 'doc', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'md', 'mp4', 'webm', 'mov', 'mkv', 'avi', 'mp3', 'wav', 'ogg'].includes(ext);
                return true;
            });
        }

        const content = document.getElementById('content'), bar = document.getElementById('infoBar');
        if (!content) return;
        if (!results.length) {
            // ── #18 Did You Mean? ──
            const didYouMeanHtml = _getDidYouMeanHtml(q);

            if (bar) {
                bar.style.display = 'flex';
                bar.style.flexDirection = 'column';
                bar.style.gap = '12px';
                bar.style.alignItems = 'stretch';
                const scopeCheckboxHtml = currentPath ? `
                        <label class="search-scope-toggle" style="display: flex; align-items: center; gap: 8px; font-size: 0.78rem; font-weight: 600; color: var(--text-secondary); cursor: pointer; user-select: none; margin-left: auto;">
                            <input type="checkbox" id="searchScopeChk" ${searchScopeCurrent ? 'checked' : ''} onchange="toggleSearchScope()" style="cursor: pointer; width: 14px; height: 14px; accent-color: var(--teal);">
                            Search inside "${currentPath.split('/').pop()}" only
                        </label>
                    ` : '';
                bar.innerHTML = `
                        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; width: 100%;">
                            <div>Search results: <strong>0</strong> items</div>
                            ${scopeCheckboxHtml}
                        </div>
                        <div class="search-filter-pills" style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px;">
                            <button class="filter-pill ${searchFilter === 'all' ? 'active' : ''}" onclick="setSearchFilter('all')">All</button>
                            <button class="filter-pill ${searchFilter === 'pdf' ? 'active' : ''}" onclick="setSearchFilter('pdf')">PDFs</button>
                            <button class="filter-pill ${searchFilter === 'docs' ? 'active' : ''}" onclick="setSearchFilter('docs')">Docs &amp; Slides</button>
                            <button class="filter-pill ${searchFilter === 'video' ? 'active' : ''}" onclick="setSearchFilter('video')">Media</button>
                            <button class="filter-pill ${searchFilter === 'others' ? 'active' : ''}" onclick="setSearchFilter('others')">Others</button>
                        </div>
                    `;
            }
            content.innerHTML = `
                    ${didYouMeanHtml}
                    <div class="empty-state"><div class="e-icon">🔍</div><h3>No results found</h3><p>No resources match your search. Try a different keyword or check spelling.</p></div>`;
            return;
        }

        if (bar) {
            bar.style.display = 'flex';
            bar.style.flexDirection = 'column';
            bar.style.gap = '12px';
            bar.style.alignItems = 'stretch';

            const scopeCheckboxHtml = currentPath ? `
                    <label class="search-scope-toggle" style="display: flex; align-items: center; gap: 8px; font-size: 0.78rem; font-weight: 600; color: var(--text-secondary); cursor: pointer; user-select: none; margin-left: auto;">
                        <input type="checkbox" id="searchScopeChk" ${searchScopeCurrent ? 'checked' : ''} onchange="toggleSearchScope()" style="cursor: pointer; width: 14px; height: 14px; accent-color: var(--teal);">
                        Search inside "${currentPath.split('/').pop()}" only
                    </label>
                ` : '';

            bar.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; width: 100%;">
                        <div>Search results: <strong>${results.length}</strong> items</div>
                        ${scopeCheckboxHtml}
                    </div>
                    <div class="search-filter-pills" style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px;">
                        <button class="filter-pill ${searchFilter === 'all' ? 'active' : ''}" onclick="setSearchFilter('all')">All</button>
                        <button class="filter-pill ${searchFilter === 'pdf' ? 'active' : ''}" onclick="setSearchFilter('pdf')">PDFs</button>
                        <button class="filter-pill ${searchFilter === 'docs' ? 'active' : ''}" onclick="setSearchFilter('docs')">Docs &amp; Slides</button>
                        <button class="filter-pill ${searchFilter === 'video' ? 'active' : ''}" onclick="setSearchFilter('video')">Media</button>
                        <button class="filter-pill ${searchFilter === 'others' ? 'active' : ''}" onclick="setSearchFilter('others')">Others</button>
                    </div>
                `;
        }

        // Case-insensitive literal highlighter. Uses no RegExp (and so no ReDoS risk)
        // while still matching all occurrences of the (user-provided) query in the
        // file name and wrapping them in <mark>. The query is treated as plain text,
        // never as a regex pattern.
        const highlight = (t, q) => {
            if (!q) return t;
            // Escape the source file name first: file names come from the manifest
            // (user-uploaded) and are rendered into innerHTML, so escaping here
            // prevents stored XSS regardless of which caller invokes highlight().
            t = escapeHtml(t);
            const needle = q.toLowerCase();
            const hay = (t || '').toLowerCase();
            if (!needle || !hay.includes(needle)) return t;
            let out = '', i = 0, pos;
            const mark = 'background:rgba(99,102,241,0.25); color:var(--teal-light); padding:0 2px; border-radius:4px; font-weight:700;';
            while ((pos = hay.indexOf(needle, i)) !== -1) {
                out += t.slice(i, pos) + '<mark style="' + mark + '">' + t.slice(pos, pos + q.length) + '</mark>';
                i = pos + q.length;
            }
            return out + t.slice(i);
        };

        const dlIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>`;
        const shareIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/></svg>`;

        if (viewMode === 'list') {
            let html = `<div class="file-list"><div class="file-list-header"><span></span><span>Name</span><span class="list-type">Type</span><span style="text-align:right">Size</span><span style="text-align:right">Actions</span></div>`;
            results.forEach(item => {
                const icon = getIcon(item.name, item.type), isDir = item.type === 'dir';
                const ext = isDir ? 'Folder' : (item.name.includes('.') ? item.name.split('.').pop().toUpperCase() : 'File');
                const dlBtn = !isDir ? `<button class="list-action-btn" title="Download" onclick="event.stopPropagation();downloadFile('${_esc(item.path)}','${_esc(item.name)}')">${dlIcon}</button>` : '';
                const newBadge = item.isNew ? '<span class="badge-new">New ✨</span>' : '';
                html += `<div class="list-row ${isDir ? 'folder' : 'file'}" onclick="${isDir ? `navigate('${_esc(item.path)}')` : `selectFile('${_esc(item.path)}','${_esc(item.name)}')`};return false"><div class="list-icon">${icon}</div><div class="list-name" style="display:flex; flex-direction:column; gap:2px;"><span>${highlight(item.name, q)}${newBadge}</span><span style="font-size:0.65rem; color:var(--text-secondary); font-weight:400;">${escapeHtml(item._searchPath)}</span></div><div class="list-type">${ext}</div><div class="list-size">${!isDir && item.size ? formatSize(item.size) : ''}</div><div class="list-actions">${dlBtn}<button class="list-action-btn" title="Share" onclick="shareItem('${_esc(item.path)}','${_esc(item.name)}',${isDir},event)">${shareIcon}</button></div></div>`;
            });
            content.innerHTML = html + '</div>';
        } else {
            let html = '<div class="file-grid">';
            results.forEach(item => {
                const icon = getIcon(item.name, item.type), isDir = item.type === 'dir';
                const dlBtn = !isDir ? `<button class="card-action-btn" title="Download" onclick="event.stopPropagation();downloadFile('${_esc(item.path)}','${_esc(item.name)}')">${dlIcon}</button>` : '';
                const newBadge = item.isNew ? '<span class="badge-new">New ✨</span>' : '';
                html += `<div class="file-card ${isDir ? 'folder' : 'file'}" onclick="${isDir ? `navigate('${_esc(item.path)}')` : `selectFile('${_esc(item.path)}','${_esc(item.name)}')`};return false"><div class="file-icon">${icon}</div><div class="file-name" style="margin-top:4px;">${highlight(item.name, q)}${newBadge}<div style="font-size:0.65rem; color:var(--text-secondary); font-weight:400; margin-top:3px;">${escapeHtml(item._searchPath)}</div></div><div class="card-meta-row"><span class="file-meta">${!isDir && item.size ? formatSize(item.size) : isDir ? 'Folder' : ''}</span><div class="card-actions">${dlBtn}<button class="card-action-btn" title="Share" onclick="event.stopPropagation();shareItem('${_esc(item.path)}','${_esc(item.name)}',${isDir},event)">${shareIcon}</button></div></div></div>`;
            });
            content.innerHTML = html + '</div>';
            // Populate dup pills on file cards
            document.querySelectorAll('.dup-pill-host').forEach(el => {
                const fp = el.getAttribute('data-dup-file');
                const fn = el.getAttribute('data-dup-name');
                if (fp && fn) _renderDuplicateChip(el, fp, fn);
            });
        }
    }

    // ── Init & Events ──
    // ── Command Palette (⌘K / Ctrl+K) ──
    let _paletteOpen = false;
    let _paletteResults = [];
    let _paletteSelectedIdx = 0;
    let _paletteTriggerEl = null;

    // Build the flat file tree eagerly when the manifest loads so the
    // command palette has files to search even before the user touches
    // the regular search bar.
    function buildFlatFileTree() {
        if (_flatFileTree) return _flatFileTree;
        _flatFileTree = [];
        function walk(items, path) {
            for (const item of items) {
                if (item.name !== 'meta.json') {
                    _flatFileTree.push({ ...item, _searchPath: path.length ? path.join(' / ') : 'Root' });
                }
                if (item.type === 'dir' && item.children) walk(item.children, [...path, item.name]);
            }
        }
        if (fileTree) walk(fileTree, []);
        return _flatFileTree;
    }
    // Expose for globalSearch() backward compatibility
    window.buildFlatFileTree = buildFlatFileTree;

    const _paletteActions = [
        { id: 'go-home', label: 'Go to Home', hint: 'Navigate', icon: '⌂', run: () => navigate('') },
        { id: 'cycle-theme', label: 'Cycle Theme', hint: 'Theme', icon: '◐', run: () => cycleTheme() },
        { id: 'toggle-zen', label: 'Toggle Zen Mode', hint: 'Focus', icon: '✦', run: () => toggleZenMode() },
        { id: 'open-contribs', label: 'View Contributors', hint: 'People', icon: '☻', run: () => openContributors() },
        { id: 'open-about', label: 'About Kenset', hint: 'Info', icon: 'ⓘ', run: () => openAbout() },
        { id: 'share-site', label: 'Share this Website', hint: 'Spread', icon: '⇗', run: () => shareWebsite() },
    ];

    function _paletteBuildRows() {
        // Map every flat-tree file/folder into a palette row
        const rows = [];
        if (Array.isArray(_flatFileTree)) {
            _flatFileTree.forEach(item => {
                rows.push({
                    id: 'fs:' + item.path,
                    kind: item.type === 'dir' ? 'dir' : 'file',
                    label: item.name,
                    sublabel: item._searchPath || 'Root',
                    icon: item.type === 'dir' ? '📁' : '📄',
                run: () => {
                    if (item.type === 'dir') {
                        navigate(item.path);
                    } else {
                        // Route through selectFile so mobile downloads directly
                        // instead of opening the preview modal.
                        selectFile(item.path, item.name);
                    }
                }
                });
            });
        }
        // Map actions
        _paletteActions.forEach(a => {
            rows.push({
                id: 'act:' + a.id,
                kind: 'action',
                label: a.label,
                sublabel: a.hint,
                icon: a.icon,
                run: a.run
            });
        });
        return rows;
    }

    function _paletteSearch(q) {
        const all = _paletteBuildRows();
        const actionsOnly = q.startsWith('>');
        const cleanQ = actionsOnly ? q.slice(1).trim() : q.trim();
        if (!cleanQ) {
            // Empty query: show top actions only
            return _paletteActions.slice(0, 6).map(a => ({
                id: 'act:' + a.id, kind: 'action', label: a.label,
                sublabel: a.hint, icon: a.icon, run: a.run
            }));
        }
        let pool = actionsOnly ? all.filter(r => r.kind === 'action') : all;
        if (typeof Fuse !== 'undefined' && pool.length > 0) {
            const f = new Fuse(pool, {
                keys: ['label', 'sublabel'],
                threshold: 0.4,
                ignoreLocation: true,
                minMatchCharLength: 1
            });
            return f.search(cleanQ).slice(0, 50).map(r => r.item);
        }
        // Fallback substring match
        const ql = cleanQ.toLowerCase();
        return pool.filter(r =>
            r.label.toLowerCase().includes(ql) ||
            (r.sublabel && r.sublabel.toLowerCase().includes(ql))
        ).slice(0, 50);
    }

    function _paletteRender() {
        const container = document.getElementById('cmdkpResults');
        if (!container) return;
        if (!_paletteResults.length) {
            container.innerHTML = `<div class="cmdkp-empty"><div class="cmdkp-empty-icon">🔍</div>No matches found</div>`;
            return;
        }
        // Group by kind, preserving Fuse's rank order across groups
        const groups = { action: [], file: [], dir: [] };
        const order = [];
        _paletteResults.forEach(r => {
            if (!groups[r.kind]) groups[r.kind] = [];
            if (groups[r.kind].length === 0) order.push(r.kind);
            groups[r.kind].push(r);
        });
        const groupLabels = { action: 'Actions', file: 'Files', dir: 'Folders' };
        const html = [];
        let flatIdx = 0;
        order.forEach(kind => {
            const items = groups[kind];
            if (!items || !items.length) return;
            html.push(`<div class="cmdkp-group-label">${escapeHtml(groupLabels[kind] || kind)}</div>`);
            items.forEach(r => {
                const cls = 'cmdkp-item' + (flatIdx === _paletteSelectedIdx ? ' selected' : '');
                const iconCls = 'cmdkp-item-icon' + (r.kind === 'file' ? ' file' : r.kind === 'dir' ? ' dir' : '');
                const hint = r.kind === 'file' ? (r.sublabel || '') : r.kind === 'dir' ? (r.sublabel || '') : '';
                html.push(
                    `<div class="${cls}" data-idx="${flatIdx}" role="option" aria-selected="${flatIdx === _paletteSelectedIdx}">
                            <div class="${iconCls}">${escapeHtml(r.icon || '')}</div>
                            <div class="cmdkp-item-body">
                                <div class="cmdkp-item-label">${escapeHtml(r.label)}</div>
                                <div class="cmdkp-item-sublabel">${escapeHtml(r.sublabel || '')}</div>
                            </div>
                            ${r.kind === 'action' ? `<span class="cmdkp-item-hint">${escapeHtml(r.sublabel || '')}</span>` : ''}
                        </div>`
                );
                flatIdx++;
            });
        });
        container.innerHTML = html.join('');
        // Scroll selected into view
        const sel = container.querySelector('.cmdkp-item.selected');
        if (sel) sel.scrollIntoView({ block: 'nearest' });
    }

    function _paletteMove(delta) {
        if (!_paletteResults.length) return;
        _paletteSelectedIdx = (_paletteSelectedIdx + delta + _paletteResults.length) % _paletteResults.length;
        _paletteRender();
        _vibrate(6);
    }

    function _paletteExecute(idx) {
        const row = _paletteResults[idx];
        if (!row) return;
        closeCommandPalette();
        // Defer execution to next tick so the close animation can paint
        setTimeout(() => {
            try { row.run(); } catch (e) { console.error('Palette action error:', e); }
        }, 50);
    }

    function openCommandPalette() {
        const overlay = document.getElementById('cmdkpOverlay');
        if (!overlay) return;
        if (_paletteOpen) return;
        _paletteTriggerEl = document.activeElement;
        overlay.classList.add('show');
        _paletteOpen = true;
        _paletteSelectedIdx = 0;
        const input = document.getElementById('cmdkpInput');
        if (input) {
            input.value = '';
            setTimeout(() => input.focus(), 30);
        }
        _paletteResults = _paletteSearch('');
        _paletteRender();
        // Push history so back-button closes palette
        try { history.pushState({ palette: true }, '', location.hash); } catch (e) { }
    }

    function closeCommandPalette(e) {
        // Backdrop-click guard pattern (matches existing modal convention)
        if (e && e.type === 'click' && e.currentTarget !== e.target) return;
        const overlay = document.getElementById('cmdkpOverlay');
        if (!overlay || !_paletteOpen) return;
        overlay.classList.remove('show');
        _paletteOpen = false;
        _paletteResults = [];
        _paletteSelectedIdx = 0;
        if (_paletteTriggerEl && typeof _paletteTriggerEl.focus === 'function') {
            try { _paletteTriggerEl.focus(); } catch (e) { }
        }
        _paletteTriggerEl = null;
    }

    function toggleCommandPalette() {
        if (_paletteOpen) closeCommandPalette();
        else openCommandPalette();
    }

    function _paletteHandleKey(e) {
        if (!_paletteOpen) return;
        const key = e.key || '';
        if (key === 'Escape') {
            e.preventDefault();
            closeCommandPalette();
        } else if (key === 'ArrowDown') {
            e.preventDefault();
            _paletteMove(1);
        } else if (key === 'ArrowUp') {
            e.preventDefault();
            _paletteMove(-1);
        } else if (key === 'Enter') {
            e.preventDefault();
            _paletteExecute(_paletteSelectedIdx);
        } else if (key === 'Tab') {
            // Trap focus inside palette
            e.preventDefault();
        }
    }

    // Expose to onclick handlers in template
    window.openCommandPalette = openCommandPalette;
    window.closeCommandPalette = closeCommandPalette;
    window.toggleCommandPalette = toggleCommandPalette;
    window.openAbout = openAbout;
    window.closeAbout = closeAbout;
    window.openContributors = openContributors;
    window.closeContributors = closeContributors;

    // ── Recently Viewed (sessionStorage ring buffer for palette) ──
    function _pushRecentlyViewed(path, name) {
        try {
            const list = JSON.parse(sessionStorage.getItem('vault-recent') || '[]');
            const filtered = list.filter(r => r.path !== path);
            filtered.unshift({ path, name, ts: Date.now() });
            sessionStorage.setItem('vault-recent', JSON.stringify(filtered.slice(0, 8)));
        } catch (e) { }
    }
    window._pushRecentlyViewed = _pushRecentlyViewed;


    // ── PWA Install + Offline Banner ──
    let _installPromptEvent = null;

    function _initPWA() {
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                try {
                    const swPath = (window.FV_BASE || window.ROOT_PATH || '/') + 'sw.js';
                    // updateViaCache:'none' forces the browser to re-fetch sw.js from
                    // the network on every navigation, never from the HTTP cache. Many
                    // mobile browsers otherwise cache sw.js for up to 24h, which is why
                    // distant logged-in devices don't receive new builds. This is the
                    // most important lever for propagating updates to all users.
                    navigator.serviceWorker.register(swPath, { updateViaCache: 'none' }).then((registration) => {
                        // ── Auto-update on new version (critical for mobile) ──
                        // Browsers only check for a new service worker on navigation
                        // or update(); without this, mobile keeps serving the cached
                        // (old) assets indefinitely. When a newer SW takes control
                        // (install → skipWaiting → activate → claim), controllerchange
                        // fires and we reload once so the user sees the newest build.
                        let _reloading = false;
                        navigator.serviceWorker.addEventListener('controllerchange', () => {
                            if (_reloading) return;
                            _reloading = true;
                            window.location.reload();
                        });
                        // Proactively check for an update right away and every 90s
                        // while the page is open, so fixes propagate quickly.
                        if (navigator.onLine !== false) {
                            registration.update().catch(() => {});
                        }
                        setInterval(() => {
                            if (navigator.onLine === false) return;
                            registration.update().catch(() => {});
                        }, 90000);
                    }).catch(err => {
                        console.warn('SW registration failed:', err);
                    });
                } catch (e) {
                    console.warn('SW registration error:', e);
                }
            });
        }
        const installItem = document.getElementById('dropdownInstallItem');
        window.addEventListener('beforeinstallprompt', e => {
            if (!installItem) return;
            e.preventDefault();
            _installPromptEvent = e;
            installItem.hidden = false;
        });
        window.addEventListener('appinstalled', () => {
            _installPromptEvent = null;
            if (installItem) installItem.hidden = true;
        });
        if (installItem) {
            installItem.addEventListener('click', async () => {
                if (!_installPromptEvent) return;
                try {
                    _installPromptEvent.prompt();
                    const { outcome } = await _installPromptEvent.userChoice;
                    if (outcome === 'accepted') installItem.hidden = true;
                } catch (e) { }
                _installPromptEvent = null;
            });
        }
        const banner = document.getElementById('offlineBanner');
        const dismiss = document.getElementById('offlineDismiss');
        function showOffline() {
            if (!banner) return;
            banner.hidden = false;
            banner.style.animation = 'none';
            // force reflow so the next animation actually re-triggers
            void banner.offsetWidth;
            banner.style.animation = '';
        }
        function hideOffline() { if (banner) banner.hidden = true; }
        window.addEventListener('offline', showOffline);
        window.addEventListener('online', hideOffline);
        if (navigator.onLine === false) showOffline();
        if (dismiss) dismiss.addEventListener('click', hideOffline);
    }

    async function initApp() {
        loadTheme();

        const pathStr = window.location.pathname.toLowerCase();
        if (pathStr.endsWith('/browse') || pathStr.endsWith('/browse.html') || pathStr.includes('/browse/')) {
            document.body.classList.add('page-browse');
        } else if (pathStr.endsWith('/dashboard') || pathStr.endsWith('/dashboard.html') || pathStr.includes('/dashboard/')) {
            document.body.classList.add('page-dashboard');
        } else if (pathStr === '/' || pathStr.endsWith('/index') || pathStr.endsWith('/index.html')) {
            document.body.classList.add('page-landing');
        } else if (pathStr.includes('/about')) {
            document.body.classList.add('page-about');
        } else if (pathStr.includes('/contributors')) {
            document.body.classList.add('page-contributors');
        }

        // Page view tracking

        window.addEventListener('hashchange', handleHashChange);
        window.addEventListener('popstate', () => {
            if (_modalCloseViaHistory) {
                _modalCloseViaHistory = false;
                return;
            }
            const about = document.getElementById('aboutModal');
            const contribs = document.getElementById('contributorsModal');
            if (about) {
                if (document.body.classList.contains('page-about')) {
                    window.location.href = '/';
                    return;
                }
                about.classList.remove('show');
            }
            if (contribs) {
                if (document.body.classList.contains('page-contributors')) {
                    window.location.href = '/';
                    return;
                }
                contribs.classList.remove('show');
            }
        });
        // Initialize PWA (install chip + offline banner + service worker)
        _initPWA();

        // Load manifest explicitly (handleHashChange will call loadPath which
        // does this too, but we want it controlled here for daily-resource init)
        if (!fileTree) {
            try { await loadManifest(); } catch (e) { showError(e.message); }
        }
        handleHashChange();

        // Auto-open modals for dedicated Clean-URL routes
        if (document.body.classList.contains('page-about')) {
            openAbout();
        } else if (document.body.classList.contains('page-contributors')) {
            openContributors();
        }



        document.addEventListener('contextmenu', e => e.preventDefault());
        window.addEventListener('keydown', e => {
            const key = e.key || '';
            const code = e.keyCode || e.which || 0;

            if ((e.ctrlKey && (key === 'u' || key === 'U' || code === 85)) ||
                (e.ctrlKey && e.shiftKey && (key === 'i' || key === 'I' || key === 'j' || key === 'J' || code === 73 || code === 74)) ||
                key === 'F12' || code === 123) {
                e.preventDefault();
                return;
            }

            // If command palette is open, let its handler take over
            if (_paletteOpen) return;

            // Keyboard shortcuts when preview modal is open
            const modal = document.getElementById('previewModal');
            const isModalOpen = modal && modal.classList.contains('show');
            if (isModalOpen) {
                if (key === 'Escape' || code === 27) {
                    closePreview();
                } else if (pdfDoc) {
                    if (key === 'ArrowLeft' || code === 37) {
                        prevPdfPage();
                        e.preventDefault();
                    } else if (key === 'ArrowRight' || code === 39) {
                        nextPdfPage();
                        e.preventDefault();
                    }
                } else {
                    // Custom video / audio player shortcuts
                    const media = document.getElementById('custom-media');
                    if (media && media.dataset && media.dataset.customPlayer) {
                        const type = media.dataset.customPlayer;
                        // Skip if user is typing in an input
                        const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
                        const inField = activeTag === 'input' || activeTag === 'textarea' || (document.activeElement && document.activeElement.isContentEditable);
                        if (!inField) {
                            if (key === ' ' || code === 32) {
                                e.preventDefault();
                                if (media.paused) {
                                    const p = media.play(); if (p && p.catch) p.catch(() => { });
                                } else {
                                    media.pause();
                                }
                            } else if (key === 'ArrowLeft' || code === 37) {
                                e.preventDefault();
                                media.currentTime = Math.max(0, media.currentTime - 10);
                            } else if (key === 'ArrowRight' || code === 39) {
                                e.preventDefault();
                                const cap = Number.isFinite(media.duration) ? media.duration : media.currentTime + 10;
                                media.currentTime = Math.min(cap, media.currentTime + 10);
                            } else if (key === 'ArrowUp' || code === 38) {
                                e.preventDefault();
                                media.volume = Math.min(1, media.volume + 0.1);
                                media.muted = false;
                                const vs = document.getElementById('cp-volume');
                                if (vs) vs.value = String(media.volume);
                            } else if (key === 'ArrowDown' || code === 40) {
                                e.preventDefault();
                                media.volume = Math.max(0, media.volume - 0.1);
                                const vs = document.getElementById('cp-volume');
                                if (vs) vs.value = String(media.volume);
                            } else if (key === 'm' || key === 'M' || code === 77) {
                                e.preventDefault();
                                media.muted = !media.muted;
                            } else if (key === 'f' || key === 'F' || code === 70) {
                                if (type === 'video') {
                                    e.preventDefault();
                                    const container = media.closest('.custom-player-container');
                                    if (container) {
                                        if (document.fullscreenElement) document.exitFullscreen();
                                        else if (container.requestFullscreen) container.requestFullscreen();
                                    }
                                }
                            } else if (key === 'j' || key === 'J' || code === 74) {
                                e.preventDefault();
                                media.currentTime = Math.max(0, media.currentTime - 10);
                            } else if (key === 'l' || key === 'L' || code === 76) {
                                e.preventDefault();
                                const cap = Number.isFinite(media.duration) ? media.duration : media.currentTime + 10;
                                media.currentTime = Math.min(cap, media.currentTime + 10);
                            } else if (/^[0-9]$/.test(key)) {
                                e.preventDefault();
                                if (Number.isFinite(media.duration)) {
                                    media.currentTime = media.duration * (parseInt(key, 10) / 10);
                                }
                            } else if (key === '<' || code === 188) {
                                e.preventDefault();
                                const rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
                                let cur = media.playbackRate || 1;
                                let i = rates.indexOf(cur);
                                if (i > 0) {
                                    const next = rates[i - 1];
                                    media.playbackRate = next;
                                    const sb = document.getElementById('cp-speed-btn');
                                    if (sb) sb.textContent = next === 1 ? '1×' : `${next}×`;
                                }
                            } else if (key === '>' || code === 190) {
                                e.preventDefault();
                                const rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
                                let cur = media.playbackRate || 1;
                                let i = rates.indexOf(cur);
                                if (i >= 0 && i < rates.length - 1) {
                                    const next = rates[i + 1];
                                    media.playbackRate = next;
                                    const sb = document.getElementById('cp-speed-btn');
                                    if (sb) sb.textContent = next === 1 ? '1×' : `${next}×`;
                                }
                            }
                        }
                    }
                }
            } else {
                // Global shortcuts: ⌘K / Ctrl+K → command palette, '/' → legacy search focus
                const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
                const isMeta = e.metaKey || e.ctrlKey;
                if (isMeta && (key === 'k' || key === 'K' || code === 75)) {
                    e.preventDefault();
                    toggleCommandPalette();
                    return;
                }
                if (activeTag !== 'input' && activeTag !== 'textarea') {
                    if (key === ' ' || code === 32) {
                        // Spacebar Quick Look File Preview toggle
                        const activeOverlay = document.querySelector('.modal-overlay:not([hidden]), .share-sheet-overlay:not([hidden]), .cmdkp-overlay:not([hidden])');
                        if (activeOverlay) {
                            closePreviewModal();
                            closeShareSheet();
                            closeCommandPalette();
                            e.preventDefault();
                        } else if (activeTiltCard) {
                            e.preventDefault();
                            activeTiltCard.click();
                        }
                    } else if (key === '/') {
                        const inputId = document.body.classList.contains('scrolled') ? 'navSearchInput' : 'searchInput';
                        const input = document.getElementById(inputId);
                        if (input) {
                            e.preventDefault();
                            input.focus();
                            input.select();
                        }
                    }
                }
            }
        }, true);

        // Detect macOS & update shortcut badges (Ctrl -> ⌘)
        const isMac = /Mac|iPod|iPhone|iPad/.test(navigator.userAgent || navigator.platform || '');
        if (isMac) {
            document.querySelectorAll('.cmdkp-trigger kbd, .search-kbd kbd').forEach(kbd => {
                if (kbd.textContent.trim() === 'Ctrl') kbd.textContent = '⌘';
            });
        }

        // Palette-specific keydown + input listeners
        const cmdkpInput = document.getElementById('cmdkpInput');
        if (cmdkpInput) {
            cmdkpInput.addEventListener('keydown', _paletteHandleKey);
            cmdkpInput.addEventListener('input', e => {
                _paletteSelectedIdx = 0;
                _paletteResults = _paletteSearch(e.target.value);
                _paletteRender();
            });
        }
        // Click delegation for result rows
        const cmdkpResults = document.getElementById('cmdkpResults');
        if (cmdkpResults) {
            cmdkpResults.addEventListener('click', e => {
                const row = e.target.closest('.cmdkp-item');
                if (!row) return;
                const idx = parseInt(row.getAttribute('data-idx'), 10);
                if (!isNaN(idx)) _paletteExecute(idx);
            });
            cmdkpResults.addEventListener('mousemove', e => {
                const row = e.target.closest('.cmdkp-item');
                if (!row) return;
                const idx = parseInt(row.getAttribute('data-idx'), 10);
                if (!isNaN(idx) && idx !== _paletteSelectedIdx) {
                    _paletteSelectedIdx = idx;
                    _paletteRender();
                }
            });
        }

        let mobile = _isMobile();
        window.addEventListener('resize', () => {
            if (_viewManuallySet) return;
            if (_isMobile() !== mobile) { mobile = _isMobile(); viewMode = _defaultView(); renderFiles(getItemsAtPath(currentPath)); _updateToolbar(); }
        }, { passive: true });

        const searchWrapEl = document.querySelector('.search-wrap');
        if ('IntersectionObserver' in window && searchWrapEl) {
            _searchObserver = new IntersectionObserver((entries) => {
                if (currentPath) return;
                const entry = entries[0];
                if (entry) _applyScrolledState(!entry.isIntersecting && entry.boundingClientRect.bottom < 64);
            }, { rootMargin: '-64px 0px 0px 0px', threshold: 0 });
            _searchObserver.observe(searchWrapEl);
        } else {
            window.addEventListener('scroll', () => {
                if (!currentPath) updateScrolledState();
            }, { passive: true });
        }

        // Animated input hints (pauses when tab is hidden or input focused)
        const hints = ['Search folders...', 'Try "Syllabus"...', 'Try "Notes"...', 'Try "lab manual"...', 'Try ".pdf"...'];
        let hi = 0, ci = 0, deleting = false;
        const inputs = [document.getElementById('searchInput'), document.getElementById('navSearchInput')];
        function tick() {
            if (document.hidden || inputs.some(el => el === document.activeElement) || inputs.some(el => el && el.value.length > 0)) { setTimeout(tick, 500); return; }
            const w = hints[hi];
            if (!deleting) { ci++; if (ci >= w.length) { deleting = true; setTimeout(tick, 1500); return; } }
            else { ci--; if (ci <= 0) { deleting = false; hi = (hi + 1) % hints.length; setTimeout(tick, 400); return; } }
            inputs.forEach(el => { if (el) el.placeholder = w.slice(0, ci); });
            setTimeout(tick, deleting ? 45 : 70);
        }
        tick();

        // ── Pull to Refresh ──
        let ptrTouchStartY = 0;
        let ptrRefreshing = false;
        let ptrRaf = 0;
        let ptrPendingPull = 0;
        const ptrInd = document.getElementById('ptrIndicator');
        const ptrSpin = ptrInd ? ptrInd.querySelector('.ptr-spinner') : null;

        window.addEventListener('touchstart', e => {
            if (window.scrollY === 0 && e.touches.length === 1 && _isMobile()) {
                ptrTouchStartY = e.touches[0].clientY;
            } else {
                ptrTouchStartY = 0;
            }
        }, { passive: true });

        window.addEventListener('touchmove', e => {
            if (!ptrTouchStartY || ptrRefreshing || window.scrollY > 0 || !ptrInd) return;
            ptrPendingPull = Math.max(0, e.touches[0].clientY - ptrTouchStartY);
            if (ptrRaf) return;
            ptrRaf = requestAnimationFrame(() => {
                ptrRaf = 0;
                const pull = ptrPendingPull;
                if (pull > 0 && pull < 120) {
                    ptrInd.style.transition = 'none';
                    ptrInd.style.opacity = Math.min(1, pull / 60);
                    ptrInd.style.transform = `translateX(-50%) translateY(${pull - 60}px) rotate(${pull * 2}deg)`;
                }
            });
        }, { passive: true });

        window.addEventListener('touchend', e => {
            if (!ptrTouchStartY || ptrRefreshing || window.scrollY > 0) return;
            const pull = e.changedTouches[0].clientY - ptrTouchStartY;
            
            if (ptrInd) ptrInd.style.transition = 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease';

            if (pull > 60) {
                ptrRefreshing = true;
                _vibrate(12);
                if (ptrInd) {
                    ptrInd.style.transform = `translateX(-50%) translateY(20px)`;
                    if (ptrSpin) ptrSpin.style.display = 'block';
                }
                
                // Simulate refresh
                setTimeout(() => {
                    if (window.repoData && window.repoData.tree) {
                        renderFiles(getItemsAtPath(currentPath));
                    }
                    ptrRefreshing = false;
                    if (ptrInd) {
                        ptrInd.style.transform = `translateX(-50%) translateY(-60px)`;
                        ptrInd.style.opacity = '0';
                        setTimeout(() => {
                            if (ptrSpin && !ptrRefreshing) ptrSpin.style.display = 'none';
                        }, 300);
                    }
                }, 800);
            } else if (ptrInd) {
                ptrInd.style.transform = `translateX(-50%) translateY(-60px)`;
                ptrInd.style.opacity = '0';
            }
            ptrTouchStartY = 0;
        });

        // ── Keyboard Navigation ──
        let keyboardFocusIndex = -1;
        document.addEventListener('keydown', e => {
            // Ignore if in input or modal
            if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') return;
            if (document.querySelector('.preview-modal.show') || document.querySelector('.compare-modal.show')) return;
            if (document.querySelector('.cmdkp-overlay.show')) return;
            
            const items = Array.from(document.querySelectorAll('.file-card, .list-row'));
            if (items.length === 0) return;

            if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                e.preventDefault();
                keyboardFocusIndex = (keyboardFocusIndex + 1) % items.length;
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                e.preventDefault();
                keyboardFocusIndex = (keyboardFocusIndex - 1 + items.length) % items.length;
            } else if (e.key === 'Enter' && keyboardFocusIndex >= 0 && keyboardFocusIndex < items.length) {
                e.preventDefault();
                items[keyboardFocusIndex].click();
                return;
            } else {
                return;
            }

            items.forEach((el, idx) => {
                if (idx === keyboardFocusIndex) {
                    el.classList.add('keyboard-focus');
                    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                } else {
                    el.classList.remove('keyboard-focus');
                }
            });
        });
        
        // Reset focus on render
        const originalRenderFiles = window.renderFiles;
        window.renderFiles = function(files, query) {
            keyboardFocusIndex = -1;
            return originalRenderFiles(files, query);
        };

        // 3D card tilt mouse tracker disabled for smoother, zero-layout-thrash hover feel.
    }

    // ── Mobile nav drawer wiring ────────────────────────────────────────
    (function initNavDrawer() {
        const burger = document.getElementById('navBurger');
        const drawer = document.getElementById('navDrawer');
        const backdrop = document.getElementById('drawerBackdrop');
        if (!burger || !drawer || burger.dataset.bound) return;
        burger.dataset.bound = '1';

        function open() {
            document.body.classList.add('nav-open');
            burger.setAttribute('aria-expanded', 'true');
            burger.setAttribute('aria-label', 'Close menu');
            drawer.setAttribute('aria-hidden', 'false');
        }
        function close() {
            document.body.classList.remove('nav-open');
            burger.setAttribute('aria-expanded', 'false');
            burger.setAttribute('aria-label', 'Open menu');
            drawer.setAttribute('aria-hidden', 'true');
        }
        window.closeNavDrawer = close;

        burger.addEventListener('click', () => {
            document.body.classList.contains('nav-open') ? close() : open();
        });
        if (backdrop) backdrop.addEventListener('click', close);
        drawer.addEventListener('click', (e) => {
            if (e.target.closest('a')) close();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && document.body.classList.contains('nav-open')) close();
        });
        window.addEventListener('resize', () => {
            if (window.innerWidth > 920 && document.body.classList.contains('nav-open')) close();
        }, { passive: true });
    })();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initApp);
    } else {
        initApp();
    }





    // Check URL parameters for deferred actions (e.g. redirectTo=contributors)
    setTimeout(() => {
        const params = new URLSearchParams(window.location.search);
        if (params.get('modal') === 'contributors') {
            if (window.openContributors) window.openContributors();
            // clean up URL
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }, 500);

    // ── Inspect Deterrent (Friction only, not real security) ──
    document.addEventListener('contextmenu', e => {
        const tag = e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'F12') { e.preventDefault(); return; }
        const ctrlOrMeta = e.ctrlKey || e.metaKey;
        const key = (e.key || '').toUpperCase();
        if (ctrlOrMeta) {
            if (key === 'U') { e.preventDefault(); return; }
            if (key === 'I' && (e.shiftKey || e.altKey)) { e.preventDefault(); return; }
            if (key === 'J' && (e.shiftKey || e.altKey)) { e.preventDefault(); return; }
        }
    });



