/* ── kenset.me · Maintenance Mode (shared module) ─────────────────────
 *
 * Usage (every page, BEFORE any auth checks / app boot):
 *   <script src="/js/maintenance.js"></script>
 *   if (!(await FVMaintenance.check())) return;   // overlay is showing
 *
 * Behaviour:
 *  - Fetches /maintenance.json with a cache-buster + no-store so toggling
 *    the flag propagates to every visitor immediately.
 *  - FAIL-OPEN: any network/parse error lets the page load normally.
 *  - Skipped on localhost unless ?maintenance=preview is in the URL.
 *  - Uses the new 4-color Kenset brand palette (#1D242B, #0077C0, #C7EEFF, #FAFAFA)
 *    with Dark & Light mode support synced with vault-theme.
 * -------------------------------------------------------------------- */
(function () {
    'use strict';

    var BASE = '/';
    try {
        if (document.currentScript && document.currentScript.src) {
            BASE = document.currentScript.src.replace(/js\/maintenance\.js.*$/, '');
        }
    } catch (_) { /* keep default */ }

    var DEFAULT_DISCORD = 'https://github.com/Kenset-Unlocked/kenset';

    function isLocal() {
        return ['localhost', '127.0.0.1'].indexOf(location.hostname) !== -1 ||
               location.protocol === 'file:';
    }

    function forcePreview() {
        try {
            return new URLSearchParams(location.search).get('maintenance') === 'preview';
        } catch (_) { return false; }
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function kensetLogoSvg(size) {
        return '<svg viewBox="0 0 256 256" width="' + size + '" height="' + size + '" fill="none" aria-hidden="true">' +
            '<rect x="2" y="2" width="252" height="252" rx="56" fill="#1D242B" stroke="var(--fvm-logo-ring, rgba(250,250,250,0.22))" stroke-width="4"/>' +
            '<rect x="52" y="46" width="36" height="160" rx="6" fill="#FAFAFA"/>' +
            '<path fill="#C7EEFF" d="M 158 46 H 204 L 102 148 V 102 Z"/>' +
            '<path fill="#0077C0" d="M 111 159 L 134 136 L 204 206 H 158 Z"/>' +
            '</svg>';
    }

    function getSavedFvmTheme() {
        try {
            var t = localStorage.getItem('vault-theme');
            if (t === 'theme-ivory') return 'light';
            if (t === 'theme-midnight' || t === 'theme-forest') return 'dark';
        } catch (_) {}
        return 'dark';
    }

    function themeToggleIcon(mode) {
        if (mode === 'light') {
            return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
        }
        return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';
    }

    function discordIconSvg() {
        return '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
            '<path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>' +
            '</svg>';
    }

    /* Turn ISO strings / loose text into "Mon, 24 Aug · 6:00 PM". */
    function formatExpectedBack(raw) {
        if (!raw) return '';
        var d = new Date(raw);
        if (isNaN(d.getTime())) return String(raw);
        try {
            var date = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
            var time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
            return date + ' · ' + time;
        } catch (_) { return d.toUTCString(); }
    }

    var OVERLAY_CSS = [
        '.fvm-overlay{',
        '  --fvm-charcoal:#1D242B;--fvm-charcoal-2:#242C34;--fvm-charcoal-3:#2B353E;',
        '  --fvm-blue:#0077C0;--fvm-blue-soft:#C7EEFF;--fvm-ice-bg:rgba(199,238,255,.14);--fvm-ice-txt:#C7EEFF;',
        '  --fvm-pill-bg:rgba(199,238,255,.12);--fvm-pill-bd:rgba(199,238,255,.30);--fvm-pill-txt:#C7EEFF;--fvm-dot:#C7EEFF;',
        '  --fvm-badge-bg:#C7EEFF;--fvm-badge-txt:#1D242B;',
        '  --fvm-txt:#FAFAFA;--fvm-dim:rgba(250,250,250,.78);--fvm-faint:rgba(250,250,250,.58);',
        '  --fvm-line:rgba(250,250,250,.12);--fvm-nav-bg:rgba(29,36,43,.86);',
        '  --fvm-logo-ring:rgba(250,250,250,.22);',
        '  --fvm-hero-glow:radial-gradient(ellipse 65% 45% at 25% 0%,rgba(0,119,192,.24),transparent 70%),radial-gradient(ellipse 55% 40% at 85% 10%,rgba(199,238,255,.10),transparent 70%);',
        '  --fvm-shadow:0 24px 60px rgba(0,0,0,.45);',
        '  position:fixed;inset:0;z-index:2147483647;overflow-y:auto;overflow-x:hidden;',
        '  background:var(--fvm-charcoal);color:var(--fvm-txt);',
        '  font-family:"Plus Jakarta Sans","Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;',
        '  -webkit-font-smoothing:antialiased;line-height:1.45;scroll-behavior:smooth;',
        '  transition:background .25s ease,color .25s ease;',
        '}',
        '.fvm-overlay[data-fvm-theme="light"]{',
        '  --fvm-charcoal:#FAFAFA;--fvm-charcoal-2:#F2F4F6;--fvm-charcoal-3:#EAECEF;',
        '  --fvm-blue:#0077C0;--fvm-blue-soft:#0077C0;--fvm-ice-bg:#C7EEFF;--fvm-ice-txt:#1D242B;',
        '  --fvm-pill-bg:#C7EEFF;--fvm-pill-bd:#0077C0;--fvm-pill-txt:#1D242B;--fvm-dot:#0077C0;',
        '  --fvm-badge-bg:#1D242B;--fvm-badge-txt:#FAFAFA;',
        '  --fvm-txt:#1D242B;--fvm-dim:rgba(29,36,43,.76);--fvm-faint:rgba(29,36,43,.58);',
        '  --fvm-line:rgba(29,36,43,.12);--fvm-nav-bg:rgba(250,250,250,.88);',
        '  --fvm-logo-ring:transparent;',
        '  --fvm-hero-glow:radial-gradient(ellipse 65% 45% at 25% 0%,rgba(199,238,255,.55),transparent 70%),radial-gradient(ellipse 55% 40% at 85% 10%,rgba(0,119,192,.08),transparent 70%);',
        '  --fvm-shadow:0 16px 40px rgba(29,36,43,.10);',
        '}',
        '.fvm-overlay *{box-sizing:border-box;margin:0;padding:0}',
        '.fvm-overlay ::selection{background:#0077C0;color:#FAFAFA}',
        '.fvm-mono{font-family:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace}',
        '.fvm-wrap{width:min(1120px,92vw);margin-inline:auto}',

        /* ── Floating Glass Topbar ── */
        '.fvm-nav{',
        '  position:sticky;top:16px;z-index:50;display:flex;justify-content:center;',
        '  padding:0 12px;pointer-events:none;margin-bottom:-64px;',
        '}',
        '.fvm-nav-in{',
        '  pointer-events:auto;display:flex;align-items:center;justify-content:space-between;gap:20px;',
        '  width:min(1120px,100%);padding:10px 18px;border-radius:999px;',
        '  background:var(--fvm-nav-bg);border:1px solid var(--fvm-line);',
        '  -webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);box-shadow:var(--fvm-shadow);',
        '}',
        '.fvm-brand{display:inline-flex;align-items:center;gap:9px;font-size:15px;font-weight:700;letter-spacing:-0.03em;text-decoration:none;color:var(--fvm-txt)}',
        '.fvm-tld{color:var(--fvm-blue-soft)}',
        '.fvm-nav-right{display:flex;align-items:center;gap:14px;font-size:13.5px;font-weight:500;color:var(--fvm-dim)}',
        '.fvm-status-pill{',
        '  display:inline-flex;align-items:center;gap:7px;padding:4px 10px;border-radius:999px;',
        '  background:var(--fvm-pill-bg);border:1px solid var(--fvm-pill-bd);',
        '  font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:var(--fvm-pill-txt);',
        '}',
        '.fvm-pulse-dot{width:6px;height:6px;border-radius:50%;background:var(--fvm-dot);animation:fvm-blink 1.4s ease-in-out infinite}',
        '@keyframes fvm-blink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.25;transform:scale(.75)}}',
        '.fvm-theme-btn{',
        '  width:32px;height:32px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;',
        '  border:1px solid var(--fvm-line);background:var(--fvm-charcoal-2);color:var(--fvm-txt);cursor:pointer;',
        '  transition:border-color .2s ease,background .2s ease;',
        '}',
        '.fvm-theme-btn:hover{border-color:var(--fvm-blue)}',

        /* ── Underline Hover Sweep ── */
        '.fvm-link{',
        '  position:relative;display:inline-flex;align-items:center;gap:6px;color:inherit;text-decoration:none;cursor:pointer;',
        '  background:none;border:0;font:inherit;padding:2px 0;transition:color .2s ease;',
        '}',
        '.fvm-link:hover{color:var(--fvm-blue-soft)}',
        '.fvm-link::after{',
        '  content:"";position:absolute;left:0;bottom:0;width:100%;height:1px;background:var(--fvm-blue);',
        '  transform:scaleX(0);transform-origin:100% 50%;',
        '  transition:transform .35s cubic-bezier(.87,0,.13,1);',
        '}',
        '.fvm-link:hover::after,.fvm-link:focus-visible::after{transform:scaleX(1);transform-origin:0 50%}',

        /* ── Section 1: Hero ── */
        '.fvm-hero{',
        '  min-height:92svh;display:flex;flex-direction:column;justify-content:space-between;',
        '  padding:116px 0 clamp(36px,5vw,56px);border-bottom:1px solid var(--fvm-line);',
        '  background:var(--fvm-hero-glow);',
        '}',
        '.fvm-hero-meta{',
        '  display:grid;grid-template-columns:1fr 1.35fr 1fr;gap:24px;',
        '  padding-top:20px;border-top:1px solid var(--fvm-line);font-size:14px;line-height:1.6;',
        '}',
        '.fvm-mark-badge{display:inline-flex;align-items:center;gap:8px;color:var(--fvm-txt);margin-bottom:8px}',
        '.fvm-meta-label{font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:var(--fvm-faint);margin-bottom:6px}',
        '.fvm-meta-val{color:var(--fvm-dim);max-width:46ch}',
        '.fvm-meta-right{text-align:right}',

        '.fvm-hero-bottom{margin-top:44px;display:flex;flex-direction:column;gap:26px}',
        '.fvm-h1{',
        '  font-size:clamp(2.8rem,8vw,6.8rem);font-weight:700;',
        '  line-height:0.96;letter-spacing:-0.04em;color:var(--fvm-txt);',
        '}',
        '.fvm-hero-actions{display:flex;flex-wrap:wrap;align-items:center;gap:16px 24px}',

        /* ── Split Pill CTA (Kenset Cobalt -> Glacier/Slate Hover Badge) ── */
        '.fvm-pill-btn{',
        '  position:relative;display:flex;align-items:center;width:min(360px,100%);height:50px;',
        '  background:none;border:0;padding:0;cursor:pointer;text-align:left;font-family:inherit;',
        '}',
        '.fvm-pill-bar{',
        '  width:100%;height:50px;border-radius:999px;background:var(--fvm-blue);color:#FAFAFA;',
        '  display:flex;align-items:center;justify-content:space-between;padding:0 22px;',
        '  font-size:14px;font-weight:600;letter-spacing:-0.01em;',
        '  transition:width .45s cubic-bezier(.165,.84,.44,1),box-shadow .25s ease;',
        '}',
        '.fvm-pill-badge{',
        '  position:absolute;right:0;top:0;width:50px;height:50px;border-radius:999px;',
        '  background:var(--fvm-badge-bg);color:var(--fvm-badge-txt);display:flex;align-items:center;justify-content:center;',
        '  transform:scale(0);transition:transform .45s cubic-bezier(.165,.84,.44,1);',
        '}',
        '.fvm-pill-btn:hover .fvm-pill-bar,.fvm-pill-btn:focus-visible .fvm-pill-bar{width:calc(100% - 56px)}',
        '.fvm-pill-btn:hover .fvm-pill-badge,.fvm-pill-btn:focus-visible .fvm-pill-badge{transform:scale(1)}',
        '.fvm-pill-btn.is-checking .fvm-pill-badge svg{animation:fvm-spin .8s linear infinite}',
        '@keyframes fvm-spin{to{transform:rotate(360deg)}}',

        '.fvm-discord-btn{',
        '  display:inline-flex;align-items:center;gap:9px;height:50px;padding:0 22px;border-radius:999px;',
        '  border:1px solid var(--fvm-line);background:var(--fvm-charcoal-2);color:var(--fvm-txt);',
        '  font-size:14px;font-weight:500;text-decoration:none;',
        '  transition:border-color .2s ease,transform .15s ease,color .2s ease;',
        '}',
        '.fvm-discord-btn:hover{border-color:var(--fvm-blue);color:var(--fvm-blue-soft);transform:translateY(-1px)}',
        '.fvm-eta-note{font-size:12.5px;color:var(--fvm-faint);width:100%}',

        /* ── Section 2: Status & Geometric Field ── */
        '.fvm-status{',
        '  background:var(--fvm-charcoal-2);border-bottom:1px solid var(--fvm-line);',
        '  padding:clamp(48px,7vw,84px) 0;',
        '}',
        '.fvm-status-top{',
        '  display:grid;grid-template-columns:1.25fr 0.75fr;gap:36px;align-items:center;',
        '  margin-bottom:clamp(36px,5vw,56px);',
        '}',
        '.fvm-statement{',
        '  font-size:clamp(1.6rem,3.3vw,2.6rem);font-weight:600;',
        '  line-height:1.18;letter-spacing:-0.03em;max-width:24ch;color:var(--fvm-txt);',
        '}',
        '.fvm-statement em{font-style:normal;color:var(--fvm-blue-soft)}',
        '.fvm-field-wrap{display:flex;justify-content:flex-end}',
        '.fvm-field{',
        '  display:grid;grid-template-columns:repeat(7,1fr);gap:12px;',
        '  width:min(230px,100%);aspect-ratio:1/1;padding:12px;',
        '  border-radius:18px;background:var(--fvm-charcoal-3);border:1px solid var(--fvm-line);',
        '}',
        '.fvm-tick{display:flex;align-items:center;justify-content:center}',
        '.fvm-tick span{',
        '  display:block;width:16px;height:1.5px;background:var(--fvm-dim);border-radius:2px;',
        '  transition:transform .25s cubic-bezier(.16,1,.3,1),background .25s ease;',
        '}',
        '.fvm-field:hover .fvm-tick span{background:var(--fvm-blue-soft)}',

        /* ── System Index List ── */
        '.fvm-index-head{',
        '  display:flex;justify-content:space-between;align-items:baseline;',
        '  padding-bottom:12px;border-bottom:1px solid var(--fvm-line);',
        '  font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:var(--fvm-faint);',
        '}',
        '.fvm-row{',
        '  display:grid;grid-template-columns:60px 1fr auto;gap:16px;align-items:center;',
        '  padding:18px 0;border-bottom:1px solid var(--fvm-line);',
        '  transition:padding-left .25s cubic-bezier(.16,1,.3,1),border-color .25s ease;',
        '}',
        '.fvm-row:hover{padding-left:8px;border-bottom-color:var(--fvm-blue)}',
        '.fvm-row-num{font-size:12.5px;color:var(--fvm-faint)}',
        '.fvm-row-title{font-size:clamp(.98rem,1.6vw,1.15rem);font-weight:500;letter-spacing:-0.01em;color:var(--fvm-txt)}',
        '.fvm-row-tag{font-size:11.5px;letter-spacing:0.08em;text-transform:uppercase;color:var(--fvm-dim);text-decoration:none}',
        '.fvm-row-tag--ice{background:var(--fvm-ice-bg);color:var(--fvm-ice-txt);padding:3px 9px;border-radius:999px;font-weight:600}',
        '.fvm-row-tag--blue{color:var(--fvm-blue-soft);font-weight:600}',
        'a.fvm-row-tag:hover{color:var(--fvm-blue);text-decoration:underline}',

        /* ── Section 3: Footer ── */
        '.fvm-footer{background:var(--fvm-charcoal);padding:clamp(44px,6vw,72px) 0 28px}',
        '.fvm-foot-cols{display:grid;grid-template-columns:1.5fr 1fr 1fr;gap:36px}',
        '.fvm-foot-brand p{margin-top:10px;font-size:13.5px;color:var(--fvm-dim);max-width:30ch;line-height:1.6}',
        '.fvm-foot-h{font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:var(--fvm-faint);margin-bottom:14px}',
        '.fvm-foot-list{display:flex;flex-direction:column;align-items:flex-start;gap:8px;font-size:14px;color:var(--fvm-dim)}',
        '.fvm-foot-mega{',
        '  margin-top:48px;display:flex;align-items:baseline;justify-content:space-between;',
        '  font-size:clamp(4rem,18vw,14rem);font-weight:900;line-height:0.84;letter-spacing:-0.055em;',
        '  user-select:none;color:var(--fvm-txt);',
        '}',
        '.fvm-foot-star{color:var(--fvm-blue);font-weight:700}',
        '.fvm-foot-base{',
        '  margin-top:32px;padding-top:20px;border-top:1px solid var(--fvm-line);',
        '  display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:12.5px;color:var(--fvm-faint);',
        '}',

        /* ── Masked Scroll Reveal ── */
        '.fvm-reveal{overflow:hidden}',
        '.fvm-reveal-in{',
        '  transform:translateY(28px);opacity:0;',
        '  transition:transform .65s cubic-bezier(.16,1,.3,1),opacity .65s ease;',
        '}',
        '.fvm-reveal.is-in .fvm-reveal-in{transform:translateY(0);opacity:1}',

        '@media (max-width:860px){',
        '  .fvm-hero-meta{grid-template-columns:1fr;gap:16px}',
        '  .fvm-meta-right{text-align:left}',
        '  .fvm-status-top{grid-template-columns:1fr;gap:28px}',
        '  .fvm-field-wrap{justify-content:flex-start}',
        '  .fvm-foot-cols{grid-template-columns:1fr 1fr}',
        '}',
        '@media (max-width:540px){',
        '  .fvm-nav-link-hide{display:none}',
        '  .fvm-row{grid-template-columns:40px 1fr;gap:8px}',
        '  .fvm-row-tag{grid-column:2;justify-self:start}',
        '  .fvm-foot-cols{grid-template-columns:1fr}',
        '}',
        '@media (prefers-reduced-motion:reduce){',
        '  .fvm-pulse-dot,.fvm-pill-btn.is-checking .fvm-pill-badge svg{animation:none}',
        '  .fvm-reveal-in{transform:none;opacity:1;transition:none}',
        '  .fvm-pill-bar,.fvm-pill-badge,.fvm-link::after,.fvm-tick span{transition:none}',
        '}'
    ].join('\n');

    function buildGeometricField() {
        var html = '';
        for (var r = 0; r < 7; r++) {
            for (var c = 0; c < 7; c++) {
                var dx = c - 3;
                var dy = r - 3;
                var angle = Math.round(Math.atan2(dy, dx) * (180 / Math.PI));
                html += '<div class="fvm-tick" data-r="' + r + '" data-c="' + c + '">' +
                        '<span style="transform:rotate(' + angle + 'deg)"></span></div>';
            }
        }
        return html;
    }

    function renderOverlay(md) {
        if (document.getElementById('fvMaintenanceOverlay')) return;

        var title = md.title || 'Under Maintenance.';
        var msg = md.message || 'kenset.me is currently private and under maintenance while we work on a major new project.';
        var back = formatExpectedBack(md.expectedBack || md.eta || '');
        var discordUrl = md.discord || DEFAULT_DISCORD;
        var year = String(new Date().getFullYear());
        var yLeft = year.slice(0, 2);
        var yRight = year.slice(2, 4);

        var style = document.createElement('style');
        style.id = 'fvMaintenanceStyle';
        style.textContent = OVERLAY_CSS;

        var activeMode = getSavedFvmTheme();
        var el = document.createElement('div');
        el.className = 'fvm-overlay';
        el.id = 'fvMaintenanceOverlay';
        el.setAttribute('data-fvm-theme', activeMode);
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Site maintenance notice');

        el.innerHTML =
            '<header class="fvm-nav">' +
              '<div class="fvm-nav-in">' +
                '<a class="fvm-brand fvm-mono" href="#fvm-top">' +
                  kensetLogoSvg(22) +
                  '<span>kenset<span class="fvm-tld">.me</span></span>' +
                '</a>' +
                '<div class="fvm-nav-right">' +
                  '<span class="fvm-status-pill fvm-mono"><span class="fvm-pulse-dot"></span>maintenance</span>' +
                  '<a class="fvm-link fvm-nav-link-hide" href="#fvm-status">Status</a>' +
                  '<a class="fvm-link" href="' + esc(discordUrl) + '" target="_blank" rel="noopener">GitHub</a>' +
                  '<button type="button" class="fvm-theme-btn" id="fvmThemeToggle" aria-label="Toggle Light / Dark Mode" title="Toggle Light / Dark Mode">' +
                    themeToggleIcon(activeMode) +
                  '</button>' +
                '</div>' +
              '</div>' +
            '</header>' +

            '<main id="fvm-top">' +
              '<section class="fvm-hero">' +
                '<div class="fvm-wrap">' +
                  '<div class="fvm-hero-meta">' +
                    '<div>' +
                      '<div class="fvm-mark-badge">' + kensetLogoSvg(22) + '</div>' +
                      '<div class="fvm-meta-label fvm-mono">kenset.me · Private</div>' +
                      '<div class="fvm-meta-val">Major project currently in active development.</div>' +
                    '</div>' +
                    '<div>' +
                      '<div class="fvm-meta-label fvm-mono">Notice</div>' +
                      '<div class="fvm-meta-val">' + esc(msg) + '</div>' +
                    '</div>' +
                    '<div class="fvm-meta-right">' +
                      '<div class="fvm-meta-label fvm-mono">Auto-Recheck</div>' +
                      '<div class="fvm-meta-val fvm-mono" aria-live="polite">Every 30s · <span id="fvmCountdown">30</span>s</div>' +
                    '</div>' +
                  '</div>' +

                  '<div class="fvm-hero-bottom">' +
                    '<h1 class="fvm-h1 fvm-reveal is-in"><span class="fvm-reveal-in" style="display:block">' + esc(title) + '</span></h1>' +
                    '<div class="fvm-hero-actions">' +
                      '<button type="button" class="fvm-pill-btn" id="fvmRetry">' +
                        '<span class="fvm-pill-bar">' +
                          '<span id="fvmRetryLabel">Check if we\'re back</span>' +
                          '<span class="fvm-mono" style="font-size:12px;opacity:.85">RETRY</span>' +
                        '</span>' +
                        '<span class="fvm-pill-badge" aria-hidden="true">' +
                          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
                            '<path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>' +
                          '</svg>' +
                        '</span>' +
                      '</button>' +
                      '<a class="fvm-discord-btn" href="' + esc(discordUrl) + '" target="_blank" rel="noopener">' +
                        discordIconSvg() +
                        '<span>Visit the repository</span>' +
                      '</a>' +
                      (back
                        ? '<div class="fvm-eta-note fvm-mono">Expected back: ' + esc(back) + '</div>'
                        : '<div class="fvm-eta-note fvm-mono">Access is private during development. This page reloads automatically when live.</div>') +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</section>' +

              '<section class="fvm-status" id="fvm-status">' +
                '<div class="fvm-wrap">' +
                  '<div class="fvm-status-top">' +
                    '<div class="fvm-reveal">' +
                      '<p class="fvm-statement fvm-reveal-in">Kenset is working on a <em>major project</em> — we\'ll be back online soon.</p>' +
                    '</div>' +
                    '<div class="fvm-field-wrap">' +
                      '<div class="fvm-field" id="fvmField" aria-hidden="true">' + buildGeometricField() + '</div>' +
                    '</div>' +
                  '</div>' +

                  '<div class="fvm-index-head fvm-mono">' +
                    '<span>System Index</span>' +
                    '<span>Live State</span>' +
                  '</div>' +

                  '<div class="fvm-reveal"><div class="fvm-row fvm-reveal-in">' +
                    '<span class="fvm-row-num fvm-mono">01</span>' +
                    '<span class="fvm-row-title">Major Project Build</span>' +
                    '<span class="fvm-row-tag fvm-row-tag--ice fvm-mono">In Progress</span>' +
                  '</div></div>' +

                  '<div class="fvm-reveal"><div class="fvm-row fvm-reveal-in">' +
                    '<span class="fvm-row-num fvm-mono">02</span>' +
                    '<span class="fvm-row-title">Dashboard &amp; Browse Access</span>' +
                    '<span class="fvm-row-tag fvm-row-tag--ice fvm-mono">Private</span>' +
                  '</div></div>' +

                  '<div class="fvm-reveal"><div class="fvm-row fvm-reveal-in">' +
                    '<span class="fvm-row-num fvm-mono">03</span>' +
                    '<span class="fvm-row-title">Automatic Recovery Monitor</span>' +
                    '<span class="fvm-row-tag fvm-mono">Active · 30s</span>' +
                  '</div></div>' +

                  '<div class="fvm-reveal"><div class="fvm-row fvm-reveal-in">' +
                    '<span class="fvm-row-num fvm-mono">04</span>' +
                    '<span class="fvm-row-title">Queries &amp; Updates</span>' +
                    '<a class="fvm-row-tag fvm-row-tag--blue fvm-mono" href="' + esc(discordUrl) + '" target="_blank" rel="noopener">View repository &rarr;</a>' +
                  '</div></div>' +
                '</div>' +
              '</section>' +

              '<footer class="fvm-footer">' +
                '<div class="fvm-wrap">' +
                  '<div class="fvm-foot-cols">' +
                    '<div class="fvm-foot-brand">' +
                      '<a class="fvm-brand fvm-mono" href="#fvm-top">' +
                        kensetLogoSvg(22) +
                        '<span>kenset<span class="fvm-tld">.me</span></span>' +
                      '</a>' +
                      '<p>Currently private and under maintenance while we build our next major project.</p>' +
                    '</div>' +
                    '<div>' +
                      '<div class="fvm-foot-h fvm-mono">Kenset</div>' +
                      '<div class="fvm-foot-list">' +
                        '<button type="button" class="fvm-link" id="fvmFootRefresh">Refresh status</button>' +
                        '<a class="fvm-link" href="#fvm-top">Back to top</a>' +
                      '</div>' +
                    '</div>' +
                    '<div>' +
                      '<div class="fvm-foot-h fvm-mono">Community</div>' +
                      '<div class="fvm-foot-list">' +
                        '<a class="fvm-link" href="' + esc(discordUrl) + '" target="_blank" rel="noopener">View repository</a>' +
                      '</div>' +
                    '</div>' +
                  '</div>' +

                  '<div class="fvm-foot-mega" aria-hidden="true">' +
                    '<span>' + esc(yLeft) + '</span>' +
                    '<span class="fvm-foot-star">*</span>' +
                    '<span>' + esc(yRight) + '</span>' +
                  '</div>' +

                  '<div class="fvm-foot-base">' +
                    '<span>&copy; ' + esc(year) + ' kenset.me</span>' +
                    '<span>built by students, for NITK Surathkal</span>' +
                  '</div>' +
                '</div>' +
              '</footer>' +
            '</main>';

        function mount() {
            if (document.getElementById('fvMaintenanceOverlay')) return;
            document.head.appendChild(style);
            document.body.appendChild(el);
            try {
                document.documentElement.classList.remove('fv-maint-checking');
                var themeBtn = document.getElementById('fvmThemeToggle');
                if (themeBtn) {
                    themeBtn.addEventListener('click', function () {
                        var next = el.getAttribute('data-fvm-theme') === 'light' ? 'dark' : 'light';
                        el.setAttribute('data-fvm-theme', next);
                        themeBtn.innerHTML = themeToggleIcon(next);
                        try {
                            localStorage.setItem('vault-theme', next === 'light' ? 'theme-ivory' : 'theme-midnight');
                            localStorage.setItem('vault-theme-manual', '1');
                        } catch (_) {}
                    });
                }
            } catch (_) {}
            try {
                document.documentElement.style.overflow = 'hidden';
                document.body.style.overflow = 'hidden';
                document.title = title.replace(/\.$/, '') + ' · kenset.me';
            } catch (_) {}
            initPostMount();
        }

        function initPostMount() {

        /* ── Scroll-triggered masked reveals inside overlay ── */
        try {
            var revEls = el.querySelectorAll('.fvm-reveal:not(.is-in)');
            if ('IntersectionObserver' in window) {
                var io = new IntersectionObserver(function (entries) {
                    entries.forEach(function (en) {
                        if (en.isIntersecting) {
                            en.target.classList.add('is-in');
                            io.unobserve(en.target);
                        }
                    });
                }, { root: el, rootMargin: '0px 0px 80px 0px', threshold: 0.01 });
                revEls.forEach(function (r) { io.observe(r); });
            } else {
                revEls.forEach(function (r) { r.classList.add('is-in'); });
            }
        } catch (_) {}

        /* ── Interactive 7x7 radial field ── */
        var field = document.getElementById('fvmField');
        if (field && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            var ticks = field.querySelectorAll('.fvm-tick span');
            el.addEventListener('mousemove', function (e) {
                var rect = field.getBoundingClientRect();
                if (!rect.width) return;
                for (var i = 0; i < ticks.length; i++) {
                    var t = ticks[i];
                    var tr = t.parentElement.getBoundingClientRect();
                    var cx = tr.left + tr.width / 2;
                    var cy = tr.top + tr.height / 2;
                    var deg = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
                    t.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
                }
            }, { passive: true });
        }

        /* ── Countdown & recheck loop ── */
        var timer = null;
        function armCountdown() {
            var left = 30;
            var cdEl = document.getElementById('fvmCountdown');
            if (cdEl) cdEl.textContent = String(left);
            clearInterval(timer);
            timer = setInterval(function () {
                left -= 1;
                var el2 = document.getElementById('fvmCountdown');
                if (!el2) { clearInterval(timer); return; }
                el2.textContent = String(left);
                if (left <= 0) recheck();
            }, 1000);
        }

        var retryBtn = document.getElementById('fvmRetry');
        var retryLabel = document.getElementById('fvmRetryLabel');
        var isChecking = false;
        function recheck() {
            if (isChecking) return;
            isChecking = true;
            clearInterval(timer);
            if (retryBtn) retryBtn.classList.add('is-checking');
            if (retryLabel) retryLabel.textContent = 'Checking status...';
            fetchConfig()
                .then(function (nextMd) {
                    if (!nextMd || nextMd.enabled !== true) {
                        location.reload();
                        return;
                    }
                    isChecking = false;
                    if (retryBtn) retryBtn.classList.remove('is-checking');
                    if (retryLabel) retryLabel.textContent = 'Still under maintenance — try again';
                    armCountdown();
                })
                .catch(function () {
                    isChecking = false;
                    if (retryBtn) retryBtn.classList.remove('is-checking');
                    if (retryLabel) retryLabel.textContent = 'Connection failed — retrying in 30s';
                    armCountdown();
                });
        }

        if (retryBtn) retryBtn.addEventListener('click', recheck);
        var footRefresh = document.getElementById('fvmFootRefresh');
        if (footRefresh) footRefresh.addEventListener('click', recheck);
        armCountdown();
        }

        if (document.body) {
            mount();
        } else {
            document.addEventListener('DOMContentLoaded', mount);
        }
    }

    function fetchConfig() {
        var url = BASE + 'maintenance.json?t=' + Date.now();
        return fetch(url, { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        });
    }

    function clearChecking() {
        try { document.documentElement.classList.remove('fv-maint-checking'); } catch (_) {}
    }

    var checkPromise = null;
    /** Resolves TRUE when the site may load, FALSE when the overlay is up. */
    function check() {
        if (isLocal() && !forcePreview()) { clearChecking(); return Promise.resolve(true); }
        if (!checkPromise) {
            checkPromise = fetchConfig()
                .then(function (md) {
                    if (md && md.enabled === true) { renderOverlay(md); return false; }
                    clearChecking();
                    return true;
                })
                .catch(function () { clearChecking(); return true; });
        }
        return checkPromise;
    }

    window.FVMaintenance = { check: check };
    window.FV_BASE = BASE;

    /* Start fetching immediately in <head> so maintenance renders before page paint */
    if (!isLocal() || forcePreview()) {
        check();
    } else {
        clearChecking();
    }
})();
