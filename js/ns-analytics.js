/* ============================================================================
   Nova Skills — shared analytics loader (Phase 05H.1; findings NEW-P05H-09 / -10; owner decisions 01 and 02)

   Google Analytics 4 and Microsoft Clarity are loaded ONLY on the production hostnames listed in PRODUCTION_HOSTS,
   over https, on the default port, outside automation. Preview deployments (*.pages.dev and branch aliases),
   localhost, 127.0.0.1, LAN / IP hosts, non-standard ports, headless or automated browsers and unknown hosts never
   issue an analytics request: not a page view, not an event, not a tag download. gtag() calls made by page code still
   queue into window.dataLayer harmlessly.

   Microsoft Clarity additionally requires (a) the owner's activation flag CLARITY_ACTIVATED, (b) the visitor's explicit
   consent, stored locally, and (c) a production host. Consent can be changed at any time from the "Privacy choices"
   link; withdrawal calls clarity('consent', false) / consentv2 denied, which Microsoft documents as clearing Clarity
   cookies and stopping further tracking. Sensitive routes (admin, login, portal, register, verify) are never recorded.

   This file is minified to /js/ns-analytics.min.js by scripts/build_min_js.js and referenced from every page head and
   every page generator; the inline <script> before it only defines window.dataLayer and gtag().
   ============================================================================ */
(function (w, d) {
  'use strict';
  var GA_ID = 'G-9WN9N2KF12';
  var CLARITY_PROJECT = 'zjqpcoerb8';
  /* REQUIRES OWNER ACTION (Phase 05H.1 Stage 05). Set to true only after the Clarity project settings have been
     verified in the Clarity dashboard: Settings → Setup → cookie consent mode ON (Clarity sets cookies only after
     consent), masking mode Balanced or Strict, IP masking on. Until then Clarity never loads, even with consent. */
  var CLARITY_ACTIVATED = false;
  var PRODUCTION_HOSTS = ['novaskills.in', 'www.novaskills.in'];
  var CONSENT_KEY = 'ns_consent_v1';
  // review 05I-B-01: hyphenated admin pages (admin-activity, admin-settings) and the student portal are sensitive too;
  // the stem must be exact or hyphen-extended so an unrelated word such as /administration/ stays a normal page
  var SENSITIVE_PATHS = /^\/(admin(?:-[a-z0-9-]+)?|student(?:-[a-z0-9-]+)?|login|portal|register|verify)(\/|\.html$|$)/i;

  /* Pure decision: environment facts in, verdict out. Exact hostname match only (no substring, no suffix rules). */
  function decide(env) {
    env = env || {};
    var host = String(env.hostname || '').toLowerCase();
    if (!host) return { production: false, reason: 'no_hostname' };
    if (PRODUCTION_HOSTS.indexOf(host) === -1) return { production: false, reason: 'host_not_allowlisted' };
    if (String(env.protocol || '') !== 'https:') return { production: false, reason: 'not_https' };
    if (env.port !== undefined && env.port !== null && String(env.port) !== '' && String(env.port) !== '443') return { production: false, reason: 'non_standard_port' };
    if (env.webdriver === true) return { production: false, reason: 'automation' };
    if (SENSITIVE_PATHS.test(String(env.pathname || ''))) return { production: false, reason: 'sensitive_path' };
    return { production: true, reason: 'production' };
  }

  var state = { env: null, gaLoaded: false, clarityLoaded: false, clarityActivated: CLARITY_ACTIVATED, simulated: false, bannerEl: null, calls: [] };

  function readConsent() {
    try { var raw = w.localStorage.getItem(CONSENT_KEY); if (!raw) return null; var o = JSON.parse(raw); return o && (o.analytics === 'granted' || o.analytics === 'denied') ? o : null; } catch (e) { return null; }
  }
  function writeConsent(v) {
    try { w.localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: 1, analytics: v, at: new Date().toISOString() })); } catch (e) { /* storage unavailable: the choice lasts for this page only */ }
  }

  function gtagQueue() { w.dataLayer = w.dataLayer || []; if (typeof w.gtag !== 'function') w.gtag = function () { w.dataLayer.push(arguments); }; return w.gtag; }
  function clarityQueue() { if (typeof w.clarity !== 'function') w.clarity = function () { (w.clarity.q = w.clarity.q || []).push(arguments); }; return w.clarity; }

  function injectScript(src, kind) { var s = d.createElement('script'); s.async = true; s.src = src; s.setAttribute('data-ns-analytics', kind); (d.head || d.documentElement).appendChild(s); return s; }

  function loadGA() {
    if (state.gaLoaded) return; state.gaLoaded = true;
    var g = gtagQueue(); g('js', new Date()); g('config', GA_ID);
    injectScript('https://www.googletagmanager.com/gtag/js?id=' + GA_ID, 'ga');
  }
  /* index.html keeps its interaction/idle deferred GA load (data-ga-load="interaction" on the loader script tag) */
  function scheduleGA(mode) {
    if (mode !== 'interaction') { loadGA(); return; }
    var evts = ['pointerdown', 'touchstart', 'scroll', 'keydown'];
    function go() { evts.forEach(function (e) { w.removeEventListener(e, go, { passive: true }); }); loadGA(); }
    evts.forEach(function (e) { w.addEventListener(e, go, { once: true, passive: true }); });
    w.addEventListener('load', function () { if ('requestIdleCallback' in w) w.requestIdleCallback(function () { setTimeout(go, 5000); }); else setTimeout(go, 7000); });
  }

  function loadClarity() {
    if (state.clarityLoaded) return; state.clarityLoaded = true;
    var c = clarityQueue();
    c('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }); state.calls.push('consentv2:granted');
    injectScript('https://www.clarity.ms/tag/' + CLARITY_PROJECT, 'clarity');
  }
  // review 05I-B-02: withdrawal must clear Clarity's cookies even on a page where the tag did not load this time
  var CLARITY_COOKIES = ['_clck', '_clsk', 'CLID', 'ANONCHK', 'MR', 'MUID', 'SM'];
  function expireClarityCookies() {
    try {
      var host = (w.location && w.location.hostname) || ''; var parts = host.split('.'); var domains = [''];
      if (host) { domains.push(host); if (parts.length >= 2) domains.push('.' + parts.slice(-2).join('.')); }
      CLARITY_COOKIES.forEach(function (name) { domains.forEach(function (dom) { d.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (dom ? '; domain=' + dom : '') + '; SameSite=Lax'; }); });
      state.calls.push('cookies:expired');
    } catch (e) { /* noop */ }
  }
  function withdrawClarity() {
    if (state.clarityLoaded) { try { var c = clarityQueue(); c('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }); c('consent', false); state.calls.push('consent:false'); } catch (e) { /* noop */ } }
    expireClarityCookies();
  }

  /* ---------------- consent banner (built with createElement / textContent only) ---------------- */
  var CSS = '.ns-consent{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:520px;margin:0 auto;background:#0f172a;color:#f8fafc;border-radius:14px;box-shadow:0 12px 40px rgba(2,6,23,.35);padding:16px 18px;font:14px/1.5 "Plus Jakarta Sans",system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
    '.ns-consent p{margin:0 0 12px}.ns-consent a{color:#93c5fd;text-decoration:underline}.ns-consent-actions{display:flex;flex-wrap:wrap;gap:8px}' +
    '.ns-consent button{cursor:pointer;border-radius:999px;padding:9px 16px;font:inherit;font-weight:600;border:1px solid transparent;min-height:40px}' +
    '.ns-consent-allow{background:#2563eb;color:#fff}.ns-consent-allow:hover{background:#1d4ed8}.ns-consent-deny{background:transparent;color:#e2e8f0;border-color:#475569}.ns-consent-deny:hover{background:#1e293b}' +
    '.ns-consent button:focus-visible{outline:3px solid #fbbf24;outline-offset:2px}@media (prefers-reduced-motion:no-preference){.ns-consent{animation:nsConsentIn .25s ease-out}}@keyframes nsConsentIn{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}' +
    /* while the banner is open the floating buttons sit above it instead of underneath (responsive check, 05H.1) */
    'html.ns-consent-open #nova-ai-float-btn,html.ns-consent-open .whatsapp-float{bottom:calc(var(--ns-consent-h,160px) + 24px)!important}';
  function ensureCss() { if (d.getElementById('ns-consent-css')) return; var s = d.createElement('style'); s.id = 'ns-consent-css'; s.textContent = CSS; (d.head || d.documentElement).appendChild(s); }
  function el(tag, cls, text) { var n = d.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }

  function hideBanner() {
    if (state.bannerEl && state.bannerEl.parentNode) state.bannerEl.parentNode.removeChild(state.bannerEl); state.bannerEl = null;
    try { d.documentElement.classList.remove('ns-consent-open'); d.documentElement.style.removeProperty('--ns-consent-h'); w.removeEventListener('resize', measureBanner); } catch (e) { /* noop */ }
  }
  function measureBanner() { if (!state.bannerEl) return; try { d.documentElement.style.setProperty('--ns-consent-h', state.bannerEl.offsetHeight + 'px'); } catch (e) { /* noop */ } }
  function showBanner() {
    if (state.bannerEl) return; ensureCss();
    var cur = readConsent();
    var box = el('div', 'ns-consent'); box.id = 'ns-consent-banner'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite'); box.setAttribute('aria-label', 'Privacy choices');
    var p = el('p', null, 'Nova Skills would like to use Microsoft Clarity to understand how visitors use this website (anonymised heatmaps and session replays; typed text is masked). It runs only if you allow it. Google Analytics measures page visits as described in our ');
    var a = el('a', null, 'Privacy Policy'); a.href = '/privacy-policy/#section-4'; p.appendChild(a); p.appendChild(d.createTextNode('.' + (cur ? ' Current choice: ' + (cur.analytics === 'granted' ? 'allowed' : 'not allowed') + '.' : '')));
    var actions = el('div', 'ns-consent-actions');
    var allow = el('button', 'ns-consent-allow', 'Allow Clarity'); allow.type = 'button'; allow.setAttribute('data-ns-consent', 'allow');
    var deny = el('button', 'ns-consent-deny', cur ? 'Do not allow' : 'No thanks'); deny.type = 'button'; deny.setAttribute('data-ns-consent', 'deny');
    actions.appendChild(allow); actions.appendChild(deny); box.appendChild(p); box.appendChild(actions);
    allow.addEventListener('click', function () { setConsent('granted'); });
    deny.addEventListener('click', function () { setConsent('denied'); });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { hideBanner(); } });
    (d.body || d.documentElement).appendChild(box); state.bannerEl = box;
    try { d.documentElement.classList.add('ns-consent-open'); measureBanner(); w.addEventListener('resize', measureBanner); } catch (e) { /* noop */ }
    try { if (cur) allow.focus(); } catch (e) { /* noop */ }
  }

  function setConsent(v) {
    var before = readConsent(); writeConsent(v); hideBanner();
    if (v === 'granted') { if (state.env && state.env.production && state.clarityActivated) loadClarity(); }
    else if (before && before.analytics === 'granted') withdrawClarity();
    try { w.dispatchEvent(new CustomEvent('ns:consent', { detail: { analytics: v } })); } catch (e) { /* noop */ }
  }

  function applyClarityPolicy() {
    if (!state.env || !state.env.production || !state.clarityActivated) return;
    var c = readConsent();
    if (!c) { if (d.body) showBanner(); else d.addEventListener('DOMContentLoaded', showBanner); }
    else if (c.analytics === 'granted') loadClarity();
  }

  function currentEnv() {
    var loc = w.location || {}; var nav = w.navigator || {};
    return { hostname: loc.hostname, protocol: loc.protocol, port: loc.port, pathname: loc.pathname, webdriver: nav.webdriver === true };
  }
  function loaderMode() { var s = d.currentScript || d.querySelector('script[src*="ns-analytics"]'); return s && s.getAttribute('data-ga-load') === 'interaction' ? 'interaction' : 'immediate'; }

  function init(opts) {
    state.env = decide(currentEnv());
    if (opts && opts.simulateProduction) { state.env = { production: true, reason: 'simulated_by_test' }; state.simulated = true; }
    if (opts && typeof opts.clarityActivated === 'boolean') state.clarityActivated = opts.clarityActivated;
    if (!state.env.production) return;
    scheduleGA(loaderMode());
    applyClarityPolicy();
  }

  d.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-ns-consent="open"]') : null;
    if (!t) return; e.preventDefault(); showBanner();
  });

  w.NovaAnalyticsEnv = {
    decide: decide,
    status: function () { return { production: !!(state.env && state.env.production), reason: state.env ? state.env.reason : 'not_initialised', gaLoaded: state.gaLoaded, clarityLoaded: state.clarityLoaded, clarityActivated: state.clarityActivated, simulated: state.simulated, consent: (readConsent() || {}).analytics || null, calls: state.calls.slice() }; },
    consent: { get: readConsent, set: setConsent, open: showBanner },
    /* Test hook: available only to automated browsers (navigator.webdriver === true); a real visitor cannot flip it. */
    __simulate: function (opts) { if (!(w.navigator && w.navigator.webdriver === true)) return false; init(Object.assign({ simulateProduction: true }, opts || {})); return true; }
  };

  init();
})(window, document);
