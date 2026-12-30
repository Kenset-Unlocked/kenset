/* Protects private pages and checks the session/domain against the Vercel API. */
(function () {
    'use strict';

    function safeNext(value) {
        if (typeof value === 'string' && /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/.test(value) && !value.includes('..')) {
            return value;
        }
        return '/dashboard';
    }

    function redirectToLogin(next) {
        window.location.replace('/login?next=' + encodeURIComponent(safeNext(next)));
    }

    async function require(options) {
        var next = safeNext((options && options.next) || (window.location.pathname + window.location.search));
        try {
            var clerk = await window.FVClerk.load();
            if (!clerk.user) {
                redirectToLogin(next);
                return false;
            }

            var response = await window.FVClerk.fetch('/api/v1/me');
            if (!response.ok) {
                if (response.status === 401 || response.status === 403) {
                    try { await clerk.signOut(); } catch (_) {}
                    redirectToLogin(next);
                    return false;
                }
                throw new Error('The server could not validate your session.');
            }
            var envelope = await response.json();
            window.FVUser = envelope && envelope.data ? envelope.data : null;
            return !!window.FVUser;
        } catch (error) {
            console.error('[auth-guard] Session validation failed:', error);
            var target = document.body;
            if (target) {
                target.innerHTML = '<main style="min-height:100vh;display:grid;place-items:center;background:#0a0a0f;color:#e2e8f0;font:16px system-ui;padding:2rem;text-align:center"><section><h1>Can’t verify your sign-in</h1><p>Please check your connection and try again.</p><button onclick="location.reload()" style="padding:.7rem 1rem;border-radius:.6rem">Retry</button></section></main>';
            }
            return false;
        }
    }

    async function logout() {
        try {
            var clerk = await window.FVClerk.load();
            await clerk.signOut();
        } catch (_) {}
        window.location.replace('/');
    }

    if (!window.__fvBfcacheHooked) {
        window.__fvBfcacheHooked = true;
        window.addEventListener('pageshow', function (event) {
            if (!event.persisted || !window.FVClerk) return;
            // Keep instant bfcache restore, then silently re-verify session freshness.
            window.FVClerk.fetch('/api/v1/me').then(function (response) {
                if (response.status === 401 || response.status === 403) {
                    redirectToLogin(window.location.pathname + window.location.search);
                }
            }).catch(function () {});
        });
    }

    window.FVAuthGuard = { require: require, logout: logout };
})();
