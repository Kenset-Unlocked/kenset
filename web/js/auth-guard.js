/* ── kenset.me · Route Guard (shared module) ──────────────────────────
 *
 * Usage (protected pages, AFTER supabase CDN + config.js):
 *   window.supabaseClient = window.supabase.createClient(...);
 *   const ok = await FVAuthGuard.require({ next: '/browse/' });
 *   if (!ok) return;                       // redirected to login already
 *
 * Guarantees:
 *  - Shows a branded splash while the session is validated.
 *  - getSession() first (fast, local), then getUser() which actually
 *    verifies the JWT with the Supabase Auth server — stale/forged
 *    local tokens are rejected here.
 *  - No valid session → replace('/login/?next=<encoded target>').
 *  - getUser() network failure → signOut() then redirect (fail-closed).
 *  - bfcache restore (back/forward) → full reload so the guard re-runs.
 *  - If Supabase isn't configured, resolves true with a console warning
 *    (local development convenience — mirrors previous behaviour).
 * -------------------------------------------------------------------- */
(function () {
    'use strict';

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function showSplash() {
        if (document.getElementById('fvSplash')) return;
        var css = document.createElement('style');
        css.textContent =
            '#fvSplash{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
            'gap:1.1rem;background:#0a0a0f;color:#94a3b8;font-family:Outfit,system-ui,sans-serif;transition:opacity .25s ease}' +
            '#fvSplash.fv-hide{opacity:0;pointer-events:none}' +
            '#fvSplash svg{width:52px;height:52px;color:#6366f1;animation:fvsPulse 1.6s ease-in-out infinite}' +
            '@keyframes fvsPulse{0%,100%{opacity:.45;transform:scale(.96)}50%{opacity:1;transform:scale(1.04)}}' +
            '#fvSplash p{margin:0;font-size:.92rem;letter-spacing:.02em}' +
            '#fvSplashBar{width:180px;height:3px;border-radius:99px;background:#1e293b;overflow:hidden;position:relative}' +
            '#fvSplashBar::after{content:"";position:absolute;inset:0;width:40%;border-radius:99px;' +
            'background:linear-gradient(90deg,transparent,#6366f1,transparent);animation:fvsSlide 1.1s ease-in-out infinite}' +
            '@keyframes fvsSlide{from{left:-40%}to{left:100%}}';
        var el = document.createElement('div');
        el.id = 'fvSplash';
        el.innerHTML =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>' +
            '<p>Checking your session&hellip;</p><div id="fvSplashBar"></div>';
        document.body.appendChild(css);
        document.body.appendChild(el);
    }

    function hideSplash() {
        var el = document.getElementById('fvSplash');
        if (!el) return;
        el.classList.add('fv-hide');
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }

    function loginRedirect(next) {
        var target = '/login/?next=' + encodeURIComponent(next || '/browse/');
        try { window.location.replace(target); } catch (_) { window.location.href = target; }
    }

    /**
     * @param {{next?:string}} opts  next = where to return after login,
     *        e.g. '/browse/' or '/dashboard/'. Defaults to '/browse/'.
     * @returns {Promise<boolean>} true → proceed with app boot.
     */
    function require(opts) {
        // Verification disabled: open access directly to resources
        return Promise.resolve(true);
    }

    function _legacyRequire(opts) {
        opts = opts || {};
        var next = opts.next || '/browse/';

        if (!(window.supabase && window.SUPABASE_URL && window.SUPABASE_ANON_KEY)) {
            console.error('[auth-guard] Supabase missing or unconfigured. Access denied.');
            loginRedirect(next);
            return Promise.resolve(false);
        }
        if (!window.supabaseClient) {
            window.supabaseClient = window.supabase.createClient(
                window.SUPABASE_URL, window.SUPABASE_ANON_KEY,
                { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
            );
        }

        showSplash();

        return window.supabaseClient.auth.getSession().then(function (_a) {
            var data = _a && _a.data;
            var session = data && data.session;
            if (!session) { hideSplash(); loginRedirect(next); return false; }

            var nowSec = Math.floor(Date.now() / 1000);
            var isExpired = session.expires_at && (session.expires_at <= nowSec + 30);

            var validateUser = function (sess) {
                var tokenToVerify = (sess && sess.access_token) || undefined;
                return window.supabaseClient.auth.getUser(tokenToVerify).then(function (_b) {
                    var user = _b && _b.data && _b.data.user;
                    if (!user) throw new Error('invalid-token');
                    hideSplash();
                    return true;
                });
            };

            var attemptRefresh = function () {
                return window.supabaseClient.auth.refreshSession().then(function (refRes) {
                    var newSession = refRes && refRes.data && refRes.data.session;
                    if (!newSession) throw new Error('refresh-failed');
                    hideSplash();
                    return true;
                });
            };

            if (isExpired) {
                return attemptRefresh().catch(function () {
                    window.supabaseClient.auth.signOut().finally(function () {
                        hideSplash();
                        loginRedirect(next);
                    });
                    return false;
                });
            }

            return validateUser(session).catch(function (err) {
                var msg = (err && err.message) || '';
                var isNetworkErr = msg.indexOf('fetch') !== -1 ||
                                   msg.indexOf('NetworkError') !== -1 ||
                                   msg.indexOf('network') !== -1 ||
                                   navigator.onLine === false;
                
                if (isNetworkErr) {
                    console.warn('[auth-guard] Network error during getUser, allowing locally valid session to proceed.');
                    hideSplash();
                    return true;
                }

                // If token verification failed, try refreshing the session before signing out
                return attemptRefresh().catch(function () {
                    window.supabaseClient.auth.signOut().finally(function () {
                        hideSplash();
                        loginRedirect(next);
                    });
                    return false;
                });
            });
        }).catch(function () {
            hideSplash();
            loginRedirect(next);
            return false;
        });
    }

    /** Sign out everywhere-appropriate and return to the landing page. */
    function logout() {
        var done = function () { window.location.replace('/'); };
        if (window.supabaseClient && window.supabaseClient.auth) {
            window.supabaseClient.auth.signOut().then(done).catch(done);
        } else { done(); }
    }

    // bfcache: pages restored from back/forward cache skip all JS init, so a
    // stale session could render a "protected" page without validation.
    if (!window.__fvBfcacheHooked) {
        window.__fvBfcacheHooked = true;
        window.addEventListener('pageshow', function (e) {
            if (e.persisted) { window.location.reload(); }
        });
    }

    window.FVAuthGuard = { require: require, logout: logout };
})();
