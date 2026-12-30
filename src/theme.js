/* ── Kenset Global Theme Controller ────────────────────────────────────────
 * Single source of truth for reading, applying, cycling, and syncing themes
 * across every page. Loaded early in <head> to prevent theme flash.
 */
(function () {
    'use strict';

    var STORAGE_KEY = 'vault-theme';
    var DEFAULT_THEME = 'theme-midnight';
    var THEMES = ['theme-midnight', 'theme-ivory', 'theme-forest', 'theme-black-forest'];
    var LABELS = {
        'theme-midnight': 'Midnight',
        'theme-ivory': 'Ivory',
        'theme-forest': 'Forest',
        'theme-black-forest': 'Black Forest'
    };
    var THEME_COLORS = {
        'theme-midnight': '#1D242B',
        'theme-ivory': '#f8fafc',
        'theme-forest': '#040907',
        'theme-black-forest': '#060908'
    };

    function normalize(theme) {
        return THEMES.indexOf(theme) !== -1 ? theme : DEFAULT_THEME;
    }

    function readSaved() {
        try {
            return normalize(localStorage.getItem(STORAGE_KEY));
        } catch (_) {
            return DEFAULT_THEME;
        }
    }

    function updateMetaThemeColor(theme) {
        var meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) return;
        meta.setAttribute('content', THEME_COLORS[theme] || THEME_COLORS[DEFAULT_THEME]);
    }

    function apply(theme, options) {
        var next = normalize(theme);
        var persist = !options || options.persist !== false;
        var root = document.documentElement;
        var body = document.body;

        for (var i = 0; i < THEMES.length; i++) {
            var cls = THEMES[i];
            if (root) root.classList.remove(cls);
            if (body) body.classList.remove(cls);
        }
        if (root) root.classList.add(next);
        if (body) body.classList.add(next);

        if (persist) {
            try {
                localStorage.setItem(STORAGE_KEY, next);
            } catch (_) {}
        }

        updateMetaThemeColor(next);
        return next;
    }

    function current() {
        var root = document.documentElement;
        for (var i = 0; i < THEMES.length; i++) {
            if (root && root.classList.contains(THEMES[i])) return THEMES[i];
        }
        return readSaved();
    }

    function cycle() {
        var idx = THEMES.indexOf(current());
        return apply(THEMES[(idx + 1) % THEMES.length], { persist: true });
    }

    // Apply immediately on <html> before body paint (zero flash).
    var initial = readSaved();
    apply(initial, { persist: false });

    // Mirror theme class onto <body> as soon as it exists.
    if (document.body) {
        apply(current(), { persist: false });
    } else {
        document.addEventListener('DOMContentLoaded', function () {
            apply(current(), { persist: false });
        }, { once: true });
    }

    // Sync theme changes across open tabs/pages.
    window.addEventListener('storage', function (event) {
        if (event.key === STORAGE_KEY) {
            apply(event.newValue, { persist: false });
        }
    });

    window.FVTheme = {
        STORAGE_KEY: STORAGE_KEY,
        DEFAULT_THEME: DEFAULT_THEME,
        THEMES: THEMES,
        LABELS: LABELS,
        current: current,
        apply: apply,
        cycle: cycle
    };
})();
