/* Small ClerkJS loader shared by the static pages. The publishable key is public
 * and comes from the same-origin Vercel API; secret keys stay in Python. */
(function () {
    'use strict';

    var clerkPromise = null;

    function addScript(src, attributes) {
        return new Promise(function (resolve, reject) {
            var script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.crossOrigin = 'anonymous';
            Object.keys(attributes || {}).forEach(function (key) {
                script.setAttribute(key, attributes[key]);
            });
            script.onload = resolve;
            script.onerror = function () { reject(new Error('Could not load sign-in.')); };
            document.head.appendChild(script);
        });
    }

    async function load() {
        if (window.Clerk && window.Clerk.user !== undefined) return window.Clerk;
        if (clerkPromise) return clerkPromise;

        clerkPromise = (async function () {
            var response = await fetch('/api/v1/public-config', { cache: 'no-store' });
            if (!response.ok) throw new Error('Sign-in is not configured for this deployment.');
            var envelope = await response.json();
            var config = envelope && envelope.data;
            if (!config || !config.publishableKey || !config.frontendApiUrl) {
                throw new Error('Sign-in configuration is incomplete.');
            }

            var apiUrl = new URL(config.frontendApiUrl);
            if (apiUrl.protocol !== 'https:') throw new Error('The sign-in service must use HTTPS.');
            var baseUrl = apiUrl.origin;
            await Promise.all([
                addScript(baseUrl + '/npm/@clerk/ui@1/dist/ui.browser.js'),
                addScript(baseUrl + '/npm/@clerk/clerk-js@6/dist/clerk.browser.js', {
                    'data-clerk-publishable-key': config.publishableKey
                })
            ]);
            if (!window.Clerk || typeof window.Clerk.load !== 'function') {
                throw new Error('Sign-in did not initialize.');
            }
            await window.Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
            return window.Clerk;
        })().catch(function (error) {
            clerkPromise = null;
            throw error;
        });
        return clerkPromise;
    }

    async function getToken() {
        var clerk = await load();
        if (!clerk.session || typeof clerk.session.getToken !== 'function') return null;
        return clerk.session.getToken();
    }

    async function fetchWithAuth(url, options) {
        var requestOptions = Object.assign({}, options || {});
        var headers = new Headers(requestOptions.headers || {});
        var token = await getToken();
        if (token) headers.set('Authorization', 'Bearer ' + token);
        requestOptions.headers = headers;
        requestOptions.cache = requestOptions.cache || 'no-store';
        return fetch(url, requestOptions);
    }

    window.FVClerk = { load: load, getToken: getToken, fetch: fetchWithAuth };
})();
