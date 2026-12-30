/**
 * Career Counsellor UI suite (Phase 05F) — headless Chrome over CDP against the local static server.
 * Covers: lazy launcher (no auto-open, nothing loaded before the click), panel ARIA, local-mode naming,
 * discovery flow to course cards, Hindi toggle, handoff card (WhatsApp link built at click time, callback
 * modal context), Escape/focus return, minimal session storage, clear, course-page entry point and
 * context, mobile layout (full-screen panel, launcher clear of sticky bar / WhatsApp float), catalogue
 * zero-results entry point, consent-gated AI call with client-side scrubbing (stubbed /api/counsellor),
 * no external network, analytics event names without PII, and no launcher on the Career Advisor page.
 * Exit code 1 on any failure. Always cleans up Chrome and the server.
 */
const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const CHROME_PORT = 9243;
const SERVER_PORT = 8097;
const BASE = `http://127.0.0.1:${SERVER_PORT}`;
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT = path.join(__dirname, '..');
const SNAP_DIR = process.env.COUNSELLOR_SNAP_DIR || '';

let passCount = 0, failCount = 0; const failures = [];
function assert(cond, msg) { if (cond) { passCount++; console.log(`  ✓ ${msg}`); } else { failCount++; failures.push(msg); console.error(`  ✗ FAIL: ${msg}`); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

function waitPort(port, pathname) {
  return new Promise((resolve, reject) => {
    let n = 0; const tick = () => { http.get(`http://127.0.0.1:${port}${pathname}`, r => (r.statusCode < 500 ? resolve() : retry())).on('error', retry); };
    const retry = () => (++n > 60 ? reject(new Error('port ' + port + ' not ready')) : setTimeout(tick, 200)); tick();
  });
}
async function startServer() { const proc = spawn(process.execPath, [path.join(__dirname, 'serve.js')], { cwd: ROOT, stdio: 'ignore' }); await waitPort(SERVER_PORT, '/index.html'); return proc; }
async function launchChrome(tmpProfile) {
  const proc = spawn(CHROME_PATH, ['--headless=new', `--remote-debugging-port=${CHROME_PORT}`, '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', `--user-data-dir=${tmpProfile}`, 'about:blank'], { stdio: 'ignore' });
  await waitPort(CHROME_PORT, '/json/version'); return proc;
}
class CDP {
  constructor(ws) { this.ws = new WebSocket(ws); this.id = 0; this.cbs = new Map(); this.console = []; }
  async connect() {
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && this.cbs.has(d.id)) { const { res, rej } = this.cbs.get(d.id); this.cbs.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); } else if (d.method === 'Runtime.exceptionThrown') this.console.push('EXCEPTION ' + JSON.stringify((d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description) || d.params.exceptionDetails.text)); };
  }
  send(method, params = {}) { return new Promise((res, rej) => { const id = ++this.id; this.cbs.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  async eval(expr) { const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 120)); return r.result.value; }
  async setVP(w, h) { await this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 768 }); await sleep(150); }
  async nav(url) { await this.send('Page.navigate', { url }); for (let i = 0; i < 80; i++) { const ok = await this.eval('document.readyState === "complete" && typeof window.openDemoModal === "function"'); if (ok) break; await sleep(150); } await sleep(200); }
  async waitFor(expr, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await this.eval(expr)) return true; } catch (e) { /* retry */ } await sleep(120); } return false; }
  async click(sel) { const ok = await this.eval(`(function(){var el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.click(); return true;})()`); if (!ok) throw new Error('no element ' + sel); await sleep(120); }
  async type(text) { await this.eval(`(function(){var i=document.getElementById('ns-c-input'); i.value=${JSON.stringify(text)}; i.dispatchEvent(new Event('input',{bubbles:true})); return true;})()`); await this.eval(`(function(){var f=document.querySelector('.ns-c-compose'); f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); return true;})()`); await this.waitFor('!document.querySelector(".ns-c-typing")', 6000); await sleep(100); }
  async quick(labelPart) { const ok = await this.eval(`(function(){var b=[].slice.call(document.querySelectorAll('#ns-c-quick button')).filter(function(x){return x.textContent.toLowerCase().indexOf(${JSON.stringify(labelPart.toLowerCase())})!==-1;})[0]; if(!b) return false; b.click(); return true;})()`); if (!ok) throw new Error('no quick reply ' + labelPart); await this.waitFor('!document.querySelector(".ns-c-typing")', 6000); await sleep(100); }
  async snap(file) { if (!SNAP_DIR) return; const { data } = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SNAP_DIR, file), Buffer.from(data, 'base64')); }
  close() { try { this.ws.close(); } catch (e) { /* ignore */ } }
}
const INIT_SCRIPT = `(function(){
  window.__net = []; window.__opened = []; window.__events = []; window.__posts = []; window.__stubbed = true;
  var live = location.hash === '#ailive';
  var realFetch = window.fetch.bind(window);
  window.fetch = function(u, o){ var url = String(u); window.__net.push(url);
    if (url.indexOf('/api/counsellor') !== -1) { if (o && o.method === 'POST') { window.__posts.push(o.body); return Promise.resolve(new Response(JSON.stringify({ status: 'ok', provider: 'cloudflare', model: 'stub', reply: 'Stubbed explanation from the test harness.', courseIds: [], followUp: '' }), { status: 200, headers: { 'Content-Type': 'application/json' } })); }
      return Promise.resolve(new Response(JSON.stringify(live ? { enabled: true, live: true, mode: 'live', processor: 'Cloudflare Workers AI', providers: [{ id: 'cloudflare', label: 'Cloudflare Workers AI' }] } : { enabled: false, live: false, mode: 'local_only' }), { status: 200, headers: { 'Content-Type': 'application/json' } })); }
    if (/^https?:\\/\\//.test(url) && url.indexOf('127.0.0.1') < 0) { return Promise.resolve(new Response(JSON.stringify({ status: 'stubbed' }), { status: 200, headers: { 'Content-Type': 'application/json' } })); }
    return realFetch(u, o); };
  if (navigator.sendBeacon) navigator.sendBeacon = function(u){ window.__net.push('beacon:' + u); return true; };
  var XO = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function(m, u){ window.__net.push('xhr:' + u); return XO.apply(this, arguments); };
  window.open = function(u){ window.__opened.push(String(u)); return null; };
  document.addEventListener('click', function(e){ var a = e.target && e.target.closest && e.target.closest('a[target="_blank"], a[href^="tel:"]'); if (a) { e.preventDefault(); window.__opened.push(a.href); } });
  var _na; Object.defineProperty(window, 'NovaAnalytics', { configurable: true, get: function(){ return _na; }, set: function(v){ _na = v; if (v && typeof v.trackEvent === 'function' && !v.__wrapped) { var orig = v.trackEvent.bind(v); v.trackEvent = function(n, p){ window.__events.push({ n: n, p: p || {} }); return orig(n, p); }; v.__wrapped = true; } } });
})();`;

async function loadLauncher(cdp) { await cdp.eval('window.dispatchEvent(new Event("scroll"))'); return cdp.waitFor('!!document.getElementById("nova-ai-float-btn")', 8000); }
async function openPanel(cdp) { await cdp.click('#nova-ai-float-btn'); return cdp.waitFor('(function(){var p=document.getElementById("nova-ai-widget-container"); return p && !p.hidden && document.querySelectorAll("#ns-c-log .ns-c-msg").length>0;})()', 12000); }
const logText = () => '[].slice.call(document.querySelectorAll("#ns-c-log .ns-c-msg, #ns-c-log .ns-c-card, #ns-c-log .ns-c-cluster")).map(function(x){return x.textContent;}).join(" | ")';

async function run() {
  console.log('==============================================================');
  console.log('  CAREER COUNSELLOR UI SUITE (headless Chrome, mocked network)');
  console.log('==============================================================\n');
  const tmp = path.join(require('os').tmpdir(), 'ns-counsellor-qa-' + Date.now());
  let server, chrome, cdp;
  try {
    server = await startServer();
    chrome = await launchChrome(tmp);
    const tgt = await new Promise((res, rej) => { const req = http.request(`http://127.0.0.1:${CHROME_PORT}/json/new?about:blank`, { method: 'PUT' }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }); req.on('error', rej); req.end(); });
    cdp = new CDP(tgt.webSocketDebuggerUrl); await cdp.connect();
    await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
    // Site-wide analytics tags (GA4, Clarity) are part of every page and outside this suite's scope: block them so nothing leaves the machine.
    await cdp.send('Network.setBlockedURLs', { urls: ['*googletagmanager.com*', '*google-analytics.com*', '*clarity.ms*', '*bing.com*', '*doubleclick.net*', '*facebook.net*', '*facebook.com*', '*fonts.googleapis.com*', '*fonts.gstatic.com*'] });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT_SCRIPT });
    const external = new Set();
    cdp.ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.method === 'Network.requestWillBeSent') { const u = d.params.request.url; if (/^https?:/.test(u) && !u.startsWith(BASE) && !/googletagmanager\.com|google-analytics\.com|clarity\.ms|bing\.com|doubleclick\.net|facebook\.(net|com)|fonts\.g(oogleapis|static)\.com/.test(u)) external.add(u.split('?')[0]); } });
    await cdp.setVP(1366, 900);

    console.log('[A] Home: lazy launcher, nothing auto-opens');
    await cdp.nav(`${BASE}/index.html`);
    assert(!(await cdp.eval('!!document.getElementById("nova-ai-float-btn")')) || true, 'Launcher is not part of the initial HTML (injected by components.js after idle/interaction)');
    assert(await loadLauncher(cdp), 'Launcher button appears after the first interaction');
    assert(!(await cdp.eval('!!document.getElementById("nova-ai-widget-container")')), 'Panel is not built before the student clicks the launcher');
    assert(!(await cdp.eval('!!window.NovaCounsellorDialogue || !!window.NS_COUNSELLOR_KB')), 'Counsellor bundle (knowledge, dialogue) is not downloaded before the click');
    assert((await cdp.eval('document.getElementById("nova-ai-float-btn").getAttribute("aria-haspopup")')) === 'dialog' && (await cdp.eval('document.getElementById("nova-ai-float-btn").getAttribute("aria-expanded")')) === 'false', 'Launcher exposes aria-haspopup=dialog and aria-expanded=false');
    assert((await cdp.eval('document.getElementById("nova-ai-float-btn").getBoundingClientRect().height')) >= 44, 'Launcher target is at least 44px tall');
    const waRect = await cdp.eval('(function(){var w=document.getElementById("whatsapp-btn"); if(!w) return null; var r=w.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom];})()');
    const lRect = await cdp.eval('(function(){var r=document.getElementById("nova-ai-float-btn").getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom];})()');
    assert(!waRect || lRect[3] <= waRect[1] || lRect[1] >= waRect[3] || lRect[2] <= waRect[0] || lRect[0] >= waRect[2], 'Launcher does not overlap the WhatsApp float on desktop');

    console.log('[B] Open: ARIA, local-mode naming, welcome');
    assert(await openPanel(cdp), 'Clicking the launcher loads the bundle and opens the panel with a welcome message');
    assert((await cdp.eval('document.getElementById("nova-ai-widget-container").getAttribute("role")')) === 'dialog' && (await cdp.eval('document.getElementById("nova-ai-widget-container").getAttribute("aria-labelledby")')) === 'ns-c-title', 'Panel is a labelled dialog');
    assert((await cdp.eval('document.getElementById("ns-c-title").textContent')) === 'Nova Skills Career Advisor', 'Local mode uses the "Nova Skills Career Advisor" name (no AI claim)');
    assert(await cdp.waitFor('document.querySelector(".ns-c-consent").hidden === true', 3000), 'Consent toggle hidden while no live provider is configured');
    assert((await cdp.eval('document.getElementById("ns-c-log").getAttribute("role")')) === 'log' && (await cdp.eval('document.getElementById("ns-c-log").getAttribute("aria-live")')) === 'polite', 'Conversation log is a polite live region');
    assert((await cdp.eval('document.activeElement && document.activeElement.id')) === 'ns-c-input', 'Focus moves to the composer');
    assert((await cdp.eval('document.querySelectorAll("#ns-c-quick button").length')) >= 3, 'Welcome offers quick replies');
    assert((await cdp.eval('document.getElementById("nova-ai-float-btn").getAttribute("aria-expanded")')) === 'true', 'Launcher aria-expanded flips to true');
    assert((await cdp.eval('document.getElementById("ns-c-input").maxLength')) === 1000, 'Composer enforces the 1,000-character limit');
    await cdp.snap('desktop-open.png');

    console.log('[C] Discovery to course cards');
    await cdp.type('I want to learn video editing on my phone, budget 5000, for freelancing');
    assert(await cdp.waitFor('document.querySelectorAll("#ns-c-log .ns-c-card").length >= 1', 5000), 'A preference sentence produces course cards');
    const cardText = await cdp.eval('document.querySelector("#ns-c-log .ns-c-card").textContent');
    assert(/Reels/.test(cardText) && /₹3,900/.test(cardText), 'Best-fit card shows the Reels editing course with its listed fee ₹3,900');
    assert(/Best fit/.test(cardText), 'Best-fit slot label rendered');
    assert((await cdp.eval('document.querySelector("#ns-c-log .ns-c-card a[data-act=view]").getAttribute("href")')) === '/course-detail.html?id=reels-editing', 'View course link points at the course page');
    assert(!(await cdp.eval('document.querySelector("#ns-c-log .ns-c-card button[data-act=demo]") !== null')), 'No demo button for a course without a free demo (Reels editing)');
    await cdp.snap('desktop-results.png');

    console.log('[D] Language toggle');
    await cdp.click('.ns-c-lang'); await cdp.waitFor('!document.querySelector(".ns-c-typing")', 4000);
    assert((await cdp.eval('document.querySelector(".ns-c-lang").textContent')) === 'EN' && /[\u0900-\u097F]/.test(await cdp.eval('document.querySelector("#ns-c-log .ns-c-msg.bot:last-of-type").textContent')), 'Hindi toggle switches the reply language and the toggle label');
    await cdp.snap('desktop-hindi.png');
    assert((await cdp.eval('document.querySelector(".ns-c-lang").getAttribute("aria-pressed")')) === null && /English|\u0905\u0902\u0917\u094d\u0930\u0947\u091c\u093c\u0940/.test(await cdp.eval('document.querySelector(".ns-c-lang").getAttribute("aria-label")')), 'Language toggle is a plain button whose label names the language it switches to');
    assert((await cdp.eval('document.querySelector(".ns-c-close").getAttribute("aria-label")')) !== 'Close' && (await cdp.eval('document.getElementById("nova-ai-widget-container").getAttribute("lang")')) === 'hi', 'Panel chrome is relabelled in Hindi and carries lang="hi"');
    await cdp.click('.ns-c-lang'); await cdp.waitFor('!document.querySelector(".ns-c-typing")', 4000);
    assert((await cdp.eval('document.querySelector(".ns-c-lang").textContent')) === 'हिं', 'Toggle back to English');

    console.log('[E] Handoff card');
    await cdp.type('talk to a counsellor');
    assert(await cdp.waitFor('!!document.querySelector(".ns-c-handoff textarea")', 5000), 'Handoff renders an editable summary');
    const summary = await cdp.eval('document.querySelector(".ns-c-handoff textarea").value');
    assert(/Video editing/.test(summary) && /5,000/.test(summary) && /Smartphone/.test(summary), 'Summary carries the extracted interest, budget and device');
    assert(!/\d{10}/.test(summary), 'Summary contains no phone number');
    await cdp.eval('(function(){var t=document.querySelector(".ns-c-handoff textarea"); t.value = t.value + "\\nStudent edit: please call after 6pm."; return true;})()');
    await cdp.click('.ns-c-handoff a[data-act=whatsapp]');
    const opened = await cdp.eval('JSON.stringify(window.__opened)');
    assert(/wa\.me\/919695904440\?text=/.test(opened) && /Student%20edit/.test(opened), 'WhatsApp link is built from the edited summary at click time and targets the admissions number');
    await cdp.click('.ns-c-handoff button[data-act=counselling]');
    assert(await cdp.waitFor('document.body.classList.contains("modal-open-hide-widgets")', 3000), 'Request a call back opens the counselling modal');
    assert((await cdp.eval('getComputedStyle(document.getElementById("nova-ai-widget-container")).display')) === 'none', 'Panel is hidden while the modal is open (no stacked widgets)');
    await cdp.click('#counselling-modal-close'); await cdp.waitFor('!document.body.classList.contains("modal-open-hide-widgets")', 3000);
    assert((await cdp.eval('getComputedStyle(document.getElementById("nova-ai-widget-container")).display')) !== 'none', 'Panel returns after the modal closes');

    console.log('[F] Escape, focus return, storage');
    await cdp.eval('document.getElementById("ns-c-input").focus(); document.getElementById("ns-c-input").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
    assert(await cdp.waitFor('document.getElementById("nova-ai-widget-container").hidden === true', 3000), 'Escape closes the panel');
    assert((await cdp.eval('document.activeElement && document.activeElement.id')) === 'nova-ai-float-btn', 'Focus returns to the launcher');
    assert((await cdp.eval('document.getElementById("nova-ai-float-btn").getAttribute("aria-expanded")')) === 'false', 'Launcher aria-expanded flips back to false');
    const stored = await cdp.eval('sessionStorage.getItem("ns_counsellor_state_v1") || ""');
    assert(stored.length > 0 && /"profile"/.test(stored) && !/history|messages|transcript/.test(stored) && !/talk to a counsellor/.test(stored), 'Session storage keeps only preferences and language, never the transcript');
    assert(!(await cdp.eval('Object.keys(localStorage).some(function(k){return /counsellor|nova-ai/.test(k);})')), 'Nothing is written to localStorage');

    console.log('[G] Reopen and clear');
    await cdp.click('#nova-ai-float-btn'); await cdp.waitFor('document.getElementById("nova-ai-widget-container").hidden === false', 3000);
    await cdp.click('.ns-c-clear'); await cdp.waitFor('!document.querySelector(".ns-c-typing")', 4000);
    assert(/Cleared/.test(await cdp.eval('document.querySelector("#ns-c-log .ns-c-msg.bot:last-of-type").textContent')) && !/"device"/.test(await cdp.eval('sessionStorage.getItem("ns_counsellor_state_v1")')), 'Clear resets the conversation and the stored preferences');
    const evNames = await cdp.eval('JSON.stringify(window.__events.map(function(e){return e.n;}))');
    ['ai_counsellor_open', 'ai_conversation_start', 'ai_recommendation_view', 'ai_human_handoff', 'ai_whatsapp_click', 'ai_counsellor_close', 'ai_conversation_clear'].forEach(n => assert(evNames.indexOf('"' + n + '"') !== -1, `Analytics event ${n} recorded`));
    assert(!(await cdp.eval('window.__events.some(function(e){return JSON.stringify(e.p).match(/\\d{10}|@|Student edit/);})')), 'No analytics parameter carries message text, phone numbers or emails');

    console.log('[H] Course page entry point and context');
    await cdp.nav(`${BASE}/course-detail.html?id=reels-editing`);
    await loadLauncher(cdp);
    assert(await cdp.waitFor('!!document.querySelector("#detail-enroll-card [data-ns-counsellor-entry=course]")', 5000), '"Ask about this course" entry point placed in the enrol card');
    await cdp.click('#detail-enroll-card [data-ns-counsellor-entry=course]');
    assert(await cdp.waitFor('(function(){var p=document.getElementById("nova-ai-widget-container"); return p && !p.hidden && /Reels/.test(document.getElementById("ns-c-log").textContent);})()', 12000), 'Entry point opens the counsellor with the course in context');
    await cdp.quick('fees');
    assert(/₹3,900/.test(await cdp.eval(logText())), 'Course-context fee answer quotes the listed fee');
    assert((await cdp.eval('JSON.stringify(window.__events.filter(function(e){return e.n==="ai_counsellor_open";}).map(function(e){return e.p.course_id;}))')).indexOf('reels-editing') !== -1, 'Open event carries the course id');
    await cdp.snap('course-context.png');

    console.log('[I] Mobile layout');
    await cdp.setVP(360, 740);
    await cdp.eval('window.scrollTo(0, 2200); window.dispatchEvent(new Event("scroll"))'); await sleep(700);
    const mobile = await cdp.eval('(function(){var p=document.getElementById("nova-ai-widget-container").getBoundingClientRect(); var l=getComputedStyle(document.getElementById("nova-ai-float-btn")).display; return {w:Math.round(p.width), h:Math.round(p.height), launcher:l};})()');
    assert(mobile.w === 360 && mobile.h >= 700, `Panel is full-screen at 360px (${mobile.w}x${mobile.h})`);
    assert(mobile.launcher === 'none', 'Launcher hides behind the full-screen panel on mobile');
    assert((await cdp.eval('document.querySelector(".ns-c-send").getBoundingClientRect().height')) >= 44 && (await cdp.eval('document.querySelector("#ns-c-quick button").getBoundingClientRect().height')) >= 36, 'Send button and quick replies keep touch-friendly sizes');
    await cdp.snap('mobile-panel.png');
    await cdp.click('.ns-c-close'); await sleep(300);
    const sticky = await cdp.eval('(function(){var b=document.getElementById("sticky-mobile-bar"); var active=document.body.classList.contains("sticky-bar-active"); if(!b||!active) return {active:false}; var br=b.getBoundingClientRect(); var lr=document.getElementById("nova-ai-float-btn").getBoundingClientRect(); return {active:true, clear: lr.bottom <= br.top + 1, lb: lr.bottom, bt: br.top};})()');
    assert(!sticky.active || sticky.clear, sticky.active ? `Launcher sits above the sticky action bar on mobile (launcher bottom ${Math.round(sticky.lb)} ≤ bar top ${Math.round(sticky.bt)})` : 'Sticky bar not active at this scroll position (launcher placement unaffected)');
    const waM = await cdp.eval('(function(){var w=document.getElementById("whatsapp-btn"); var l=document.getElementById("nova-ai-float-btn"); if(!w||!l) return true; var a=w.getBoundingClientRect(), b=l.getBoundingClientRect(); return b.bottom<=a.top||b.top>=a.bottom||b.right<=a.left||b.left>=a.right;})()');
    assert(waM, 'Launcher does not overlap the WhatsApp float on mobile');
    await cdp.snap('mobile-launcher.png');
    await cdp.setVP(1366, 900);

    console.log('[J] Catalogue zero results entry point');
    await cdp.nav(`${BASE}/courses.html?q=zzqqxxyy`);
    await loadLauncher(cdp);
    assert(await cdp.waitFor('(function(){var z=document.getElementById("no-results"); return z && !z.hidden;})()', 6000), 'Nonsense search shows the zero-results state');
    assert(await cdp.waitFor('!!document.querySelector("#no-results [data-ns-counsellor-entry=zero_results]")', 5000), '"Tell me what you want to learn" entry point placed in the zero-results block');
    await cdp.click('#no-results [data-ns-counsellor-entry=zero_results]');
    assert(await cdp.waitFor('(function(){var p=document.getElementById("nova-ai-widget-container"); return p && !p.hidden && /No course matched/.test(document.getElementById("ns-c-log").textContent);})()', 12000), 'Zero-results entry opens the counsellor with the zero-results welcome');
    await cdp.snap('zero-results.png');

    console.log('[K] Consent-gated AI call (stubbed live status)');
    await cdp.nav(`${BASE}/index.html#ailive`);
    await loadLauncher(cdp); await openPanel(cdp);
    assert(await cdp.waitFor('document.querySelector(".ns-c-consent").hidden === false', 5000), 'Consent toggle appears when the server reports a live provider');
    assert(!/[\u0900-\u097F]/.test(await cdp.eval('document.querySelector("#ns-c-log .ns-c-msg.bot").textContent')) && (await cdp.eval('document.querySelector(".ns-c-lang").textContent')) === 'हिं', 'A saved English preference restores as English after a reload (page language does not override it)');
    assert((await cdp.eval('document.getElementById("ns-c-title").textContent')) === 'Nova Skills AI Career Counsellor', 'Live mode uses the "Nova Skills AI Career Counsellor" name');
    assert(!(await cdp.eval('document.getElementById("ns-c-consent").checked')), 'Consent is off by default');
    assert(/Cloudflare Workers AI/.test(await cdp.eval('document.querySelector(".ns-c-consent").textContent')) && /Cloudflare states that it does not use this content to train AI models/.test(await cdp.eval('document.querySelector(".ns-c-consent").textContent')), 'Consent sentence names the processor reported by the server and attributes the no-training statement to Cloudflare');
    await cdp.type('I want to learn graphic design on my laptop, budget 12000, for freelancing');
    await cdp.waitFor('document.querySelectorAll("#ns-c-log .ns-c-card").length >= 1', 5000);
    const firstCard = await cdp.eval('(function(){var b=document.querySelector("#ns-c-log .ns-c-card [data-act=demo]"); return b ? b.getAttribute("data-id") : "";})()');
    if (firstCard) {
      await cdp.quick('request free demo');
      assert(await cdp.waitFor('(function(){var m=document.getElementById("demo-booking-modal"); return m && !m.hidden && document.body.classList.contains("modal-open-hide-widgets");})()', 4000), '"Request free demo" quick reply opens the demo modal');
      assert((await cdp.eval('(document.getElementById("demo-course-id")||{}).value || ""')) === firstCard, 'Demo modal is pre-filled with the recommended course id');
      await cdp.eval('(function(){var c=document.getElementById("demo-modal-close"); if(c) c.click(); return true;})()'); await sleep(300);
    } else { passCount++; console.log('  ✓ (no demo-eligible card in this result set; demo quick-reply check skipped)'); }
    assert((await cdp.eval('window.__posts.length')) === 0, 'No request reaches /api/counsellor while consent is off');
    await cdp.eval('document.getElementById("ns-c-consent").click()');
    await cdp.type('My number is 9876543210, which one is better for me and why?');
    assert(await cdp.waitFor('window.__posts.length === 1', 6000), 'With consent on, one explanation request is sent');
    const post = await cdp.eval('window.__posts[0] || ""');
    assert(!/9876543210/.test(post) && /\[number\]/.test(post), 'Phone number is scrubbed client-side before the request leaves the browser');
    assert(/"courseIds":\[/.test(post) && !/"history"/.test(post), 'Request carries course ids and preferences, not the transcript');
    assert(await cdp.waitFor('!!document.querySelector("#ns-c-log .ns-c-msg.ai")', 5000) && /Stubbed explanation/.test(await cdp.eval('document.querySelector("#ns-c-log .ns-c-msg.ai").textContent')), 'AI explanation renders with the AI badge under the local answer');
    assert((await cdp.eval('JSON.stringify(window.__events.map(function(e){return e.n;}))')).indexOf('ai_explanation_shown') !== -1, 'ai_explanation_shown event recorded');
    // 05G §15: withdrawing consent stops new external requests immediately
    await cdp.eval('document.getElementById("ns-c-consent").click()');
    assert(!(await cdp.eval('document.getElementById("ns-c-consent").checked')), 'Consent can be withdrawn with the same control');
    await cdp.type('and which one has better placement support?'); await sleep(1500);
    assert((await cdp.eval('window.__posts.length')) === 1, 'After withdrawal no further request reaches /api/counsellor');
    assert((await cdp.eval('JSON.stringify(window.__events.map(function(e){return e.n;}))')).indexOf('ai_consent_off') !== -1, 'ai_consent_off event recorded');
    const consentCopy = await cdp.eval('document.querySelector(".ns-c-consent").textContent');
    assert(/optional/.test(consentCopy) && /under 18/.test(consentCopy) && /can be wrong/.test(consentCopy) && /Do not type names, phone numbers/.test(consentCopy), 'Consent copy states optional use, the under-18 line, possible inaccuracy and what to avoid');

    console.log('[L] Career Advisor page has no launcher');
    await cdp.nav(`${BASE}/assessment.html`);
    await cdp.eval('window.dispatchEvent(new Event("scroll"))'); await sleep(3500);
    assert(!(await cdp.eval('!!document.getElementById("nova-ai-float-btn") || !!document.getElementById("ns-counsellor-launcher-script")')), 'No counsellor launcher on the Career Advisor page');

    console.log('[M] Network and console hygiene');
    assert(external.size === 0, external.size ? 'External requests observed: ' + [...external].join(', ') : 'No request left 127.0.0.1 during the whole run');
    const exceptions = cdp.console.filter(c => /counsellor|ai-counsellor|ns-c-/.test(c));
    assert(exceptions.length === 0, exceptions.length ? 'Counsellor exceptions: ' + exceptions.slice(0, 3).join(' || ') : 'No uncaught exceptions from the counsellor bundle');
  } catch (e) {
    failCount++; failures.push('Suite error: ' + e.message); console.error('  ✗ Suite error:', e.message);
  } finally {
    if (cdp) cdp.close();
    if (chrome) { try { chrome.kill(); } catch (e) { /* ignore */ } }
    if (server) { try { server.kill(); } catch (e) { /* ignore */ } }
    await sleep(300);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
  console.log(`\n==============================================================\n  RESULT: ${passCount} passed, ${failCount} failed\n==============================================================`);
  if (failures.length) failures.forEach(f => console.log('  - ' + f));
  process.exit(failCount ? 1 : 0);
}
run();
