#!/usr/bin/env node
/* ============================================================
   Phase 05H.1 — analytics isolation gate (NEW-P05H-09 / NEW-P05H-10, owner decisions 01 and 02)
   1. The shared loader's pure decision function across hosts, protocols, ports, automation and sensitive paths.
   2. The loader's runtime behaviour in a stub DOM: no tag injected off production; GA only on production; Clarity only with
      the owner flag AND stored consent; withdrawal calls clarity('consent', false); the test hook is automation-only.
   3. Static checks: no page or generator carries an inline Clarity / gtag loader; every public page carries exactly one shared
      loader (sensitive pages none); the CSP names the Clarity hosts; the footer offers a way to change the choice.
   Dependency-free. Run: node scripts/test-analytics-isolation.js
   ============================================================ */
'use strict';
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let passed = 0, failed = 0;
function assert(c, msg) { if (c) passed++; else { failed++; console.log('  ✗ ' + msg); } }
const SRC = fs.readFileSync(path.join(ROOT, 'js/ns-analytics.js'), 'utf8');

/* ---------------- stub browser ---------------- */
function makeWindow(loc, opts) {
  opts = opts || {};
  const injected = []; const listeners = {}; const store = Object.assign({}, opts.storage || {});
  const mkEl = tag => ({ tagName: tag, attrs: {}, children: [], style: {}, textContent: '', className: '', setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }, appendChild(c) { this.children.push(c); return c; }, addEventListener() {}, focus() {}, removeChild(c) { this.children = this.children.filter(x => x !== c); }, get parentNode() { return this._parent || null; } });
  const head = mkEl('head'); head.appendChild = function (c) { this.children.push(c); c._parent = this; if (c.tagName === 'script') injected.push(c); return c; };
  const body = mkEl('body'); body.appendChild = function (c) { this.children.push(c); c._parent = this; return c; };
  const document = { head, body, documentElement: mkEl('html'), currentScript: opts.currentScript || null, readyState: 'complete',
    createElement: mkEl, createTextNode: t => ({ textContent: t }), getElementById: id => (id === 'ns-consent-banner' ? body.children.find(c => c.id === 'ns-consent-banner') || null : null), querySelector: () => null,
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); } };
  const window = { location: loc, navigator: { webdriver: !!opts.webdriver }, dataLayer: undefined, document,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }, removeEventListener() {}, dispatchEvent() { return true; }, CustomEvent: function (n, o) { this.type = n; this.detail = o && o.detail; }, requestIdleCallback: fn => fn(), setTimeout: (fn) => fn() };
  window.window = window;
  const ctx = vm.createContext({ window, document, navigator: window.navigator, localStorage: window.localStorage, setTimeout: window.setTimeout, CustomEvent: window.CustomEvent, console });
  vm.runInContext(SRC, ctx, { filename: 'ns-analytics.js' });
  return { window, injected, store, listeners, body };
}
const L = (hostname, protocol, port, pathname) => ({ hostname, protocol: protocol || 'https:', port: port || '', pathname: pathname || '/' });

console.log('▶ 1. decision function: strict production allowlist');
{
  const { window } = makeWindow(L('localhost', 'http:', '8097'));
  const decide = window.NovaAnalyticsEnv.decide;
  const off = [
    ['localhost', 'http:', '8097'], ['localhost', 'https:', ''], ['127.0.0.1', 'http:', '8097'], ['0.0.0.0', 'http:', '8080'], ['192.168.1.20', 'http:', ''], ['[::1]', 'http:', ''],
    ['nova-skills-website.pages.dev', 'https:', ''], ['c7b3cb44.nova-skills-website.pages.dev', 'https:', ''], ['improvement-nova-skills-audit-2027.nova-skills-website.pages.dev', 'https:', ''],
    ['novaskills.in', 'http:', ''], ['novaskills.in', 'https:', '8443'], ['staging.novaskills.in', 'https:', ''], ['novaskills.in.evil.example', 'https:', ''], ['evil-novaskills.in', 'https:', ''], ['xnovaskills.in', 'https:', ''], ['novaskills.in.', 'https:', ''], ['NOVASKILLS.IN.test', 'https:', ''], ['', 'https:', ''], ['novaskills.in', 'file:', ''], ['novaskills.test', 'https:', ''], ['novaskills.local', 'https:', '']
  ];
  off.forEach(([h, p, port]) => { const r = decide({ hostname: h, protocol: p, port, pathname: '/', webdriver: false }); assert(r.production === false, `${h || '(empty)'} ${p} ${port || 'default'} → no analytics (got ${JSON.stringify(r)})`); });
  ['novaskills.in', 'www.novaskills.in', 'NovaSkills.in'].forEach(h => { const r = decide({ hostname: h, protocol: 'https:', port: '', pathname: '/courses', webdriver: false }); assert(r.production === true, `${h} https default → production (got ${JSON.stringify(r)})`); });
  assert(decide({ hostname: 'novaskills.in', protocol: 'https:', port: '443', pathname: '/', webdriver: false }).production === true, 'explicit :443 is the default port');
  assert(decide({ hostname: 'novaskills.in', protocol: 'https:', port: '', pathname: '/', webdriver: true }).reason === 'automation', 'automated browsers (navigator.webdriver) never send production analytics');
  ['/admin', '/admin.html', '/admin/login/', '/admin-activity.html', '/admin-settings.html', '/student.html', '/student/', '/login', '/login.html', '/portal', '/register.html', '/verify', '/verify.html'].forEach(p => assert(decide({ hostname: 'novaskills.in', protocol: 'https:', port: '', pathname: p, webdriver: false }).reason === 'sensitive_path', `${p} is never recorded`));
  ['/', '/courses', '/course-detail?id=x', '/academies/ai/', '/branches/lucknow/', '/privacy-policy/', '/verify-me/', '/administration/'].forEach(p => assert(decide({ hostname: 'novaskills.in', protocol: 'https:', port: '', pathname: p, webdriver: false }).production === true, `${p} is a normal page`));
  assert(!/endsWith\(|includes\(|indexOf\(['"]\.pages|\.pages\.dev|startsWith\(/.test(SRC.slice(SRC.indexOf('function decide'), SRC.indexOf('var state'))), 'decision uses exact hostname matching only (no substring / suffix rules)');
  assert(/var PRODUCTION_HOSTS = \['novaskills\.in', 'www\.novaskills\.in'\];/.test(SRC), 'production allowlist is exactly novaskills.in and www.novaskills.in');
  assert(/var CLARITY_ACTIVATED = (true|false);/.test(SRC), 'Clarity activation is an explicit boolean flag');
  assert(/var CLARITY_ACTIVATED = false;/.test(SRC), 'Clarity stays gated until the owner verifies the dashboard settings (REQUIRES OWNER ACTION; flip deliberately)');
}

console.log('▶ 2. runtime: nothing loads off production');
for (const loc of [L('localhost', 'http:', '8097'), L('127.0.0.1', 'http:', '8097'), L('c7b3cb44.nova-skills-website.pages.dev'), L('nova-skills-website.pages.dev'), L('improvement-nova-skills-audit-2027.nova-skills-website.pages.dev')]) {
  const { window, injected, body } = makeWindow(loc, { storage: { ns_consent_v1: JSON.stringify({ v: 1, analytics: 'granted', at: 'x' }) } });
  const st = window.NovaAnalyticsEnv.status();
  assert(st.production === false && injected.length === 0 && !st.gaLoaded && !st.clarityLoaded, `${loc.hostname}: no script injected, even with a stored "granted" consent (${JSON.stringify(st)})`);
  assert(!body.children.some(c => c.id === 'ns-consent-banner'), `${loc.hostname}: no consent banner`);
  assert(window.dataLayer === undefined || window.dataLayer.length === 0, `${loc.hostname}: no gtag config queued`);
}

console.log('▶ 3. runtime: production loads GA; Clarity only with the owner flag and consent');
{
  const { window, injected } = makeWindow(L('novaskills.in'));
  const st = window.NovaAnalyticsEnv.status();
  assert(st.production && st.gaLoaded && injected.length === 1 && /googletagmanager\.com\/gtag\/js\?id=G-9WN9N2KF12$/.test(injected[0].src), 'production: exactly one GA tag injected');
  assert(window.dataLayer && window.dataLayer.length === 2 && window.dataLayer[1][0] === 'config' && window.dataLayer[1][1] === 'G-9WN9N2KF12', 'production: gtag js + config queued once');
  assert(!st.clarityLoaded && !injected.some(s => /clarity/.test(s.src)), 'production without the owner flag: Clarity not loaded, no banner needed');
}
{
  const { window, injected, body } = makeWindow(L('novaskills.in'), { storage: { ns_consent_v1: JSON.stringify({ v: 1, analytics: 'granted', at: 'x' }) } });
  assert(!injected.some(s => /clarity/.test(s.src)), 'production + stored consent but flag false: Clarity still not loaded (gate is the owner flag)');
  assert(!body.children.some(c => c.id === 'ns-consent-banner'), 'no banner when Clarity is not activated');
}
{
  // interaction-deferred GA (index.html): tag only after the first interaction / idle
  const cs = { getAttribute: k => (k === 'data-ga-load' ? 'interaction' : null) };
  const { window, injected, listeners } = makeWindow(L('novaskills.in'), { currentScript: cs });
  assert(injected.length === 0 && listeners.pointerdown && listeners.load, 'data-ga-load="interaction": GA waits for interaction / idle');
  listeners.pointerdown[0](); assert(injected.length === 1 && /gtag/.test(injected[0].src), 'first interaction loads GA once');
  listeners.pointerdown[0](); assert(injected.length === 1, 'no duplicate GA init');
}

console.log('▶ 4. runtime: automation-only simulation exercises the consent flow');
{
  const { window, injected, body } = makeWindow(L('localhost', 'http:', '8097'), { webdriver: false });
  assert(window.NovaAnalyticsEnv.__simulate({ clarityActivated: true }) === false && injected.length === 0, 'a real browser cannot switch the loader into production mode');
}
{
  const { window, injected, body, store } = makeWindow(L('localhost', 'http:', '8097'), { webdriver: true });
  assert(window.NovaAnalyticsEnv.__simulate({ clarityActivated: true }) === true, 'automation can simulate production');
  const banner = body.children.find(c => c.id === 'ns-consent-banner');
  assert(banner && banner.attrs.role === 'dialog', 'consent banner shown before any Clarity request');
  assert(injected.length === 1 && /gtag/.test(injected[0].src), 'GA loaded, Clarity not yet (consent pending)');
  const text = JSON.stringify(banner.children.map(c => c.textContent + c.children.map(x => x.textContent).join('')));
  assert(/Microsoft Clarity/.test(text) && /Privacy Policy/.test(text) && /Allow Clarity/.test(text) && /No thanks/.test(text), 'banner names Clarity, links the policy and offers allow / decline');
  window.NovaAnalyticsEnv.consent.set('granted');
  assert(injected.length === 2 && /clarity\.ms\/tag\/zjqpcoerb8$/.test(injected[1].src), 'consent granted → Clarity tag injected once');
  assert(window.clarity && window.clarity.q && window.clarity.q[0][0] === 'consentv2' && window.clarity.q[0][1].analytics_Storage === 'granted' && window.clarity.q[0][1].ad_Storage === 'denied', 'consentv2 granted for analytics only, ads denied, before the tag loads');
  assert(JSON.parse(store.ns_consent_v1).analytics === 'granted', 'choice stored locally');
  window.NovaAnalyticsEnv.consent.set('denied');
  const calls = window.clarity.q.map(a => a[0] + ':' + JSON.stringify(a[1]));
  assert(calls.some(c => c.startsWith('consent:false')) && calls.some(c => c.indexOf('"analytics_Storage":"denied"') !== -1), 'withdrawal → clarity("consent", false) and consentv2 denied');
  assert(injected.length === 2, 'withdrawal injects nothing new');
  assert(JSON.parse(store.ns_consent_v1).analytics === 'denied', 'withdrawal stored');
  window.NovaAnalyticsEnv.consent.set('granted');
  assert(injected.length === 2, 're-granting does not inject a second Clarity tag (no duplicate init)');
}

console.log('▶ 5. static: pages and generators carry only the shared loader');
{
  const SKIP = ['_rendered_courses', 'docs', 'node_modules', '.git', 'cloudflare-worker', 'scratch', path.join('scripts', 'canvases')];
  const SENSITIVE = ['admin.html', 'admin-activity.html', 'admin-settings.html', 'student.html', 'login.html', 'portal.html', 'register.html', 'verify.html', 'admin/login/index.html'];
  const pages = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const rel = path.relative(ROOT, p).split(path.sep).join('/'); if (SKIP.some(s => rel.split('/').includes(s) || rel.startsWith(s.split(path.sep).join('/')))) continue; const st = fs.statSync(p); if (st.isDirectory()) walk(p); else if (f.endsWith('.html')) pages.push(rel); } })(ROOT);
  let inlineLoaders = [], multi = [], none = [], sensitiveWith = [];
  for (const rel of pages) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (/clarity\.ms\/tag|googletagmanager\.com\/gtag\/js\?id=/.test(html)) inlineLoaders.push(rel);
    const n = (html.match(/\/js\/ns-analytics\.min\.js/g) || []).length;
    if (SENSITIVE.includes(rel)) { if (n) sensitiveWith.push(rel); continue; }
    if (n > 1) multi.push(rel);
    if (n === 0 && /<script[^>]+components(\.min)?\.js/.test(html)) none.push(rel); // public site pages (those that load the site runtime) must carry the loader
  }
  assert(inlineLoaders.length === 0, 'no page keeps an inline Clarity / gtag loader: ' + inlineLoaders.slice(0, 5).join(', '));
  assert(multi.length === 0, 'no page loads the shared loader twice: ' + multi.slice(0, 5).join(', '));
  assert(none.length === 0, 'every public site page carries the shared loader: ' + none.slice(0, 8).join(', '));
  assert(sensitiveWith.length === 0, 'admin / login / portal / register / verify pages carry no analytics loader: ' + sensitiveWith.join(', '));
  const withLoader = pages.filter(rel => /\/js\/ns-analytics\.min\.js/.test(fs.readFileSync(path.join(ROOT, rel), 'utf8')));
  assert(withLoader.length >= 100, `shared loader present on ${withLoader.length} pages (≥ 100 expected)`);
  for (const rel of withLoader) { const html = fs.readFileSync(path.join(ROOT, rel), 'utf8'); const i = html.indexOf('ns-analytics.min.js'); const j = html.indexOf('function gtag()'); if (!(j !== -1 && j < i)) { assert(false, rel + ': gtag() stub must precede the loader'); break; } }
  const gens = ['scripts/build-academy-pages.js', 'lib/locations/new-city-page-renderer.js', 'scripts/build-branches-directory.js', 'scripts/build-all-city-pages-phaseF.js', 'scripts/build-p1-city-pages.js', 'scripts/build-p2-city-pages.js', 'scripts/build-p3-city-pages.js', 'scripts/build-pilot-city-pages.js', 'course-detail.html'];
  for (const g of gens) { const s = fs.readFileSync(path.join(ROOT, g), 'utf8'); assert(!/clarity\.ms\/tag|gtag\/js\?id=/.test(s) && /ns-analytics\.min\.js/.test(s), `${g} emits the shared loader and no inline tag`); }
  const edge = path.join(ROOT, 'functions/_rendered_courses.js');
  if (fs.existsSync(edge)) { const s = fs.readFileSync(edge, 'utf8'); assert(!/clarity\.ms\/tag|gtag\/js\?id=/.test(s), 'edge course bundle carries no inline tag'); assert(/ns-analytics\.min\.js/.test(s), 'edge course bundle carries the shared loader'); }
  const rendered = path.join(ROOT, '_rendered_courses');
  if (fs.existsSync(rendered)) { const bad = fs.readdirSync(rendered).filter(f => f.endsWith('.html') && /clarity\.ms\/tag|gtag\/js\?id=/.test(fs.readFileSync(path.join(rendered, f), 'utf8'))); assert(bad.length === 0, 'rendered course snapshots carry no inline tag: ' + bad.slice(0, 3).join(', ')); }
  const min = path.join(ROOT, 'js/ns-analytics.min.js'); assert(fs.existsSync(min) && /novaskills\.in/.test(fs.readFileSync(min, 'utf8')), 'minified loader exists');
  const headers = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'); const csp = (headers.match(/Content-Security-Policy: ([^\n]*)/) || [])[1] || '';
  const dir = n => (csp.match(new RegExp(n + ' ([^;]*)')) || [])[1] || '';
  assert(/https:\/\/www\.clarity\.ms/.test(dir('script-src')) && /https:\/\/scripts\.clarity\.ms/.test(dir('script-src')), 'CSP script-src allows www.clarity.ms and scripts.clarity.ms');
  assert(/https:\/\/\*\.clarity\.ms/.test(dir('img-src')) && /https:\/\/c\.bing\.com/.test(dir('img-src')), 'CSP img-src allows *.clarity.ms and c.bing.com');
  assert(/https:\/\/\*\.clarity\.ms/.test(dir('connect-src')), 'CSP connect-src allows *.clarity.ms');
  assert(!/\*\s|'unsafe-eval'[^;]*clarity/.test(dir('img-src')) , 'no bare wildcard added to img-src');
  const comps = fs.readFileSync(path.join(ROOT, 'components.js'), 'utf8'); assert(/data-ns-consent="open"/.test(comps), 'footer offers "Privacy choices" to change or withdraw the analytics choice');
  const policy = fs.readFileSync(path.join(ROOT, 'privacy-policy/index.html'), 'utf8'); assert(/Microsoft Clarity/.test(policy), 'privacy policy names Microsoft Clarity');
}

console.log(`\nAnalytics isolation checks: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
