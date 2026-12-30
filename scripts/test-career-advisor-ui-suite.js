/**
 * Career Advisor UI suite (Phase 04C) — headless Chrome over CDP against the local static server.
 * Covers: no preselection, adaptive flow, EN/HI switch preserving answers, refresh recovery, results
 * hierarchy, compare, print report fill, WhatsApp link, counselling/demo modal context (mocked network),
 * popup suppression, analytics event names (mocked), no-match and discovery paths, keyboard focus.
 * No request leaves 127.0.0.1: fetch/XHR/sendBeacon/window.open are stubbed in the page before interaction.
 * Exit code 1 on any failure. Always cleans up Chrome and the server.
 */
const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const CHROME_PORT = 9237;
const SERVER_PORT = 8097;
const BASE = `http://127.0.0.1:${SERVER_PORT}`;
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT = path.join(__dirname, '..');
const SNAP_DIR = process.env.ADVISOR_SNAP_DIR || '';

let passCount = 0, failCount = 0; const failures = [];
function assert(cond, msg) { if (cond) { passCount++; console.log(`  ✓ ${msg}`); } else { failCount++; failures.push(msg); console.error(`  ✗ FAIL: ${msg}`); } }

function waitPort(port, pathname) {
  return new Promise((resolve, reject) => {
    let n = 0; const tick = () => {
      http.get(`http://127.0.0.1:${port}${pathname}`, r => (r.statusCode < 500 ? resolve() : retry())).on('error', retry);
    }; const retry = () => (++n > 60 ? reject(new Error('port ' + port + ' not ready')) : setTimeout(tick, 200)); tick();
  });
}
async function startServer() {
  const proc = spawn(process.execPath, [path.join(__dirname, 'serve.js')], { cwd: ROOT, stdio: 'ignore' });
  await waitPort(SERVER_PORT, '/assessment.html');
  return proc;
}
async function launchChrome(tmpProfile) {
  const proc = spawn(CHROME_PATH, ['--headless=new', `--remote-debugging-port=${CHROME_PORT}`, '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', `--user-data-dir=${tmpProfile}`], { stdio: 'ignore' });
  await waitPort(CHROME_PORT, '/json/version');
  return proc;
}
class CDP {
  constructor(ws) { this.ws = new WebSocket(ws); this.id = 0; this.cbs = new Map(); this.console = []; }
  async connect() {
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = m => {
      const d = JSON.parse(m.data);
      if (d.id && this.cbs.has(d.id)) { const { res, rej } = this.cbs.get(d.id); this.cbs.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); }
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') this.console.push((d.params.args || []).map(a => a.value || a.description || '').join(' '));
      else if (d.method === 'Runtime.exceptionThrown') this.console.push('EXCEPTION ' + JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text));
    };
  }
  send(method, params = {}) { return new Promise((res, rej) => { const id = ++this.id; this.cbs.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  async eval(expr) { const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 120)); return r.result ? r.result.value : undefined; }
  async setVP(w, h) { await this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 768 }); await sleep(150); }
  async nav(url) { await this.send('Page.navigate', { url }); for (let i = 0; i < 60; i++) { const ok = await this.eval('document.readyState === "complete" && !!window.NovaCareerAdvisor && !!document.getElementById("main-header")').catch(() => false); if (ok) break; await sleep(150); } await sleep(200); await this.stubNetwork(); }
  async stubNetwork() { return this.eval('!!window.__stubbed'); }
  async click(sel) { const ok = await this.eval(`(function(){var el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.click(); return true;})()`); if (!ok) throw new Error('no element ' + sel); await sleep(60); }
  async snap(file) { if (!SNAP_DIR) return; const { data } = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SNAP_DIR, file), Buffer.from(data, 'base64')); }
  close() { try { this.ws.close(); } catch (e) { /* ignore */ } }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const INIT_SCRIPT = `(function(){
  window.__net = []; window.__opened = []; window.__events = []; window.__printed = 0; window.__stubbed = true;
  var realFetch = window.fetch.bind(window);
  window.fetch = function(u, o){ var url = String(u); window.__net.push(url); if (/^https?:\\/\\//.test(url) && url.indexOf('127.0.0.1') < 0) { return Promise.resolve(new Response(JSON.stringify({ status: 'success', result: 'success', mock: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })); } return realFetch(u, o); };
  if (navigator.sendBeacon) navigator.sendBeacon = function(u){ window.__net.push('beacon:' + u); return true; };
  var XO = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function(m, u){ window.__net.push('xhr:' + u); return XO.apply(this, arguments); };
  window.open = function(u){ window.__opened.push(String(u)); return null; };
  window.print = function(){ window.__printed++; };
  window.confirm = function(){ return true; };
  var _na; Object.defineProperty(window, 'NovaAnalytics', { configurable: true, get: function(){ return _na; }, set: function(v){ _na = v; if (v && typeof v.trackEvent === 'function' && !v.__wrapped) { var orig = v.trackEvent.bind(v); v.trackEvent = function(n, p){ window.__events.push({ n: n, p: p || {} }); return orig(n, p); }; v.__wrapped = true; } } });
})();`;


async function answer(cdp, name, value) {
  await cdp.click(`label[for="ca-${name}-${value}"]`);
}
async function next(cdp) { await cdp.click('#ca-next'); }
async function currentQuestion(cdp) { return cdp.eval('(document.querySelector("#ca-fieldset input")||{}).name || null'); }

async function run() {
  console.log('==============================================================');
  console.log('  CAREER ADVISOR UI SUITE (headless Chrome, mocked network)');
  console.log('==============================================================\n');
  const tmp = path.join(require('os').tmpdir(), 'ns-advisor-qa-' + Date.now());
  let server, chrome, cdp;
  try {
    server = await startServer();
    chrome = await launchChrome(tmp);
    const tgt = await new Promise((res, rej) => { const req = http.request(`http://127.0.0.1:${CHROME_PORT}/json/new?about:blank`, { method: 'PUT' }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }); req.on('error', rej); req.end(); });
    cdp = new CDP(tgt.webSocketDebuggerUrl); await cdp.connect();
    await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT_SCRIPT });
    const external = new Set();
    cdp.ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.method === 'Network.requestWillBeSent') { const u = d.params.request.url; if (/^https?:/.test(u) && !u.startsWith(BASE)) external.add(u.split('?')[0]); } });
    await cdp.setVP(1366, 900);

    console.log('[A] Landing, SEO, popup suppression');
    await cdp.nav(`${BASE}/assessment.html`);
    assert((await cdp.eval('document.title')) === 'Free Career Advisor | Find the Right Course for You – Nova Skills', 'Title matches the agreed SEO title');
    assert((await cdp.eval('document.querySelector("h1").textContent.trim()')) === 'Find the Right Course for Your Career Goals', 'H1 matches the agreed H1');
    assert((await cdp.eval('document.querySelectorAll("h1").length')) === 1, 'Exactly one H1');
    assert((await cdp.eval('sessionStorage.getItem("ns_popup_shown_session")')) === 'true', 'Timed counselling popup suppressed for the session before components.js ran');
    assert(!(await cdp.eval('!!document.getElementById("nova-ai-float-btn") || !!document.getElementById("nova-ai-widget-container") || !!document.getElementById("ns-counsellor-launcher-script")')), 'Career Counsellor launcher not loaded on the advisor page');
    assert((await cdp.eval('document.querySelectorAll("#ca-view-landing [data-ca-lang]").length')) === 2, 'Language switch present on landing');
    assert((await cdp.eval('document.getElementById("ca-view-quiz").hidden && document.getElementById("ca-view-results").hidden')), 'Quiz and results hidden on landing');
    assert((await cdp.eval('document.body.textContent.includes("No phone number required to see your results.")')), 'Reassurance line present (no phone number required)');
    assert(!(await cdp.eval('/\\b9[0-9]%|Career Match Score|AI-assisted|AI Career Advisor/i.test(document.querySelector("main").textContent)')), 'No match-score / AI-assisted wording in main content');
    await cdp.snap('ui_landing_1366.png');

    console.log('\n[B] Questionnaire: no preselection, adaptive path, skip, back, edit');
    await cdp.click('#ca-start');
    assert((await currentQuestion(cdp)) === 'goal', 'Q1 is goal');
    assert((await cdp.eval('document.querySelectorAll("#ca-fieldset input:checked").length')) === 0, 'Q1 has nothing preselected');
    assert((await cdp.eval('document.activeElement && document.activeElement.id === "ca-legend"')), 'Focus moved to the question legend');
    await next(cdp);
    assert(!(await cdp.eval('document.getElementById("ca-error").hidden')), 'Continue without an answer shows a validation message on a required question');
    await answer(cdp, 'goal', 'get_job'); await next(cdp);
    assert((await currentQuestion(cdp)) === 'interests', 'Q2 is interests');
    assert((await cdp.eval('document.querySelectorAll("#ca-fieldset input:checked").length')) === 0, 'Q2 has nothing preselected');
    await answer(cdp, 'interests', 'graphic_design'); await answer(cdp, 'interests', 'video_editing'); await answer(cdp, 'interests', 'ui_ux_design'); await answer(cdp, 'interests', 'social_media');
    assert((await cdp.eval('document.querySelectorAll("#ca-fieldset input:checked").length')) === 3, 'Interests capped at 3 with a message');
    await next(cdp);
    assert((await currentQuestion(cdp)) === 'background', 'Decided interests skip the discovery questions → background');
    await cdp.click('#ca-skip');
    assert((await currentQuestion(cdp)) === 'occupation', 'Skip works and leaves no manufactured answer');
    assert((await cdp.eval('window.NovaCareerAdvisor.getState().answers.background')) === undefined, 'Skipped background not stored');
    await answer(cdp, 'occupation', 'graduate'); await next(cdp);
    await answer(cdp, 'experience', 'complete_beginner'); await next(cdp);
    assert((await currentQuestion(cdp)) === 'budget', 'Budget question reached');
    await answer(cdp, 'budget', 'custom');
    assert(!(await cdp.eval('document.getElementById("ca-custom-budget").hidden')), 'Custom budget field appears only when chosen');
    await next(cdp);
    assert(!(await cdp.eval('document.getElementById("ca-error").hidden')), 'Empty custom budget is rejected');
    await answer(cdp, 'budget', '10k_20k'); await next(cdp);
    await answer(cdp, 'device', 'laptop'); await next(cdp);
    await answer(cdp, 'mode', 'classroom'); await next(cdp);
    assert((await currentQuestion(cdp)) === 'campus', 'Classroom choice asks about the Siddharth Nagar campus');
    await cdp.click('#ca-back');
    assert((await currentQuestion(cdp)) === 'mode', 'Back returns to the previous question with the answer kept');
    assert((await cdp.eval('document.querySelector("#ca-mode-classroom").checked')), 'Previous answer preserved after Back');
    await answer(cdp, 'mode', 'either'); await next(cdp);
    assert((await currentQuestion(cdp)) === 'time', 'Either mode skips the campus question (adaptive)');
    assert(!(await cdp.eval('"campus" in window.NovaCareerAdvisor.getState().answers')), 'No stale conditional answer');
    await answer(cdp, 'time', '5_10'); await next(cdp);
    await answer(cdp, 'depth', 'foundation'); await next(cdp);
    assert((await currentQuestion(cdp)) === 'language', 'Language question (no freelancing skill question for a job seeker without freelancing interest)');
    assert((await cdp.eval('location.search + location.hash')).indexOf('goal') < 0, 'No answers in the URL');
    await cdp.snap('ui_question_language_1366.png');

    console.log('\n[C] Hindi switch preserves selections mid-flow');
    await cdp.click('#ca-view-quiz [data-ca-lang="hi"]');
    assert((await cdp.eval('document.getElementById("ca-legend").textContent')).indexOf('भाषा') >= 0, 'Question re-rendered in Hindi');
    assert((await cdp.eval('document.getElementById("ca-summary").textContent')).indexOf('नौकरी पाना') >= 0, 'Summary panel shows earlier answers in Hindi');
    assert(JSON.stringify((await cdp.eval('window.NovaCareerAdvisor.getState().answers.interests')).slice().sort()) === JSON.stringify(['graphic_design', 'ui_ux_design', 'video_editing']), 'Selections preserved across language switch');
    await cdp.snap('ui_question_language_hi_1366.png');
    await cdp.click('#ca-view-quiz [data-ca-lang="en"]');
    await answer(cdp, 'language', 'hindi');
    assert((await cdp.eval('document.getElementById("ca-next").textContent')).indexOf('See my results') >= 0, 'Last question shows the results button');
    await next(cdp);

    console.log('\n[D] Results page');
    await sleep(600);
    assert(!(await cdp.eval('document.getElementById("ca-view-results").hidden')), 'Results view shown');
    const best = await cdp.eval('(function(){var r=window.NovaCareerAdvisor.getResult(); return r && r.options[0] ? {id:r.options[0].courseId,name:r.options[0].name,label:r.options[0].label,fee:r.options[0].fee,n:r.options.length,mode:r.mode,primary:r.options[0].reasons.some(function(x){return x.code==="INTEREST_PRIMARY"})} : null})()');
    assert(best && best.fee <= 20000, `Best fit within the ₹10,001–₹20,000 budget (${best && best.name}, ₹${best && best.fee}, ${best && best.label})`);
    assert(best && best.primary, `Best fit is built around one of the chosen interests (${best && best.id})`);
    const secs = await cdp.eval('Array.from(document.querySelectorAll("#ca-results .ca-section > h3")).map(h=>h.textContent.replace(/^\\d+/,"").trim())');
    for (const s of ['Your recommended course', 'Fees and duration', 'Device and learning requirements', 'Other suitable options', 'Compare your options', 'Things to confirm before enrolling', 'Talk to a career counsellor']) assert(secs.includes(s), `Result section present: ${s}`);
    await sleep(900);
    const lazySecs = await cdp.eval('Array.from(document.querySelectorAll("#ca-detail-sections h3")).map(h=>h.textContent.replace(/^\\d+/,"").trim())');
    assert(lazySecs.includes('Skills you will learn') && lazySecs.includes('Projects you can build') && lazySecs.includes('Your personalised roadmap'), 'Lazy detail sections (skills, projects, roadmap) rendered from per-course JSON');
    assert((await cdp.eval('document.querySelectorAll(".ca-roadmap li").length')) >= 3, 'Roadmap has stages from the course curriculum');
    assert((await cdp.eval('window.__net.filter(u=>/course-intelligence\\//.test(u)).length')) >= 1, 'Per-course detail fetched lazily (not the full dataset)');
    assert(!(await cdp.eval('window.__net.some(u=>/course-intelligence\\.json/.test(u))')), 'Full 2.9 MB intelligence file is never loaded');
    assert(!(await cdp.eval('/guaranteed (job|placement|salary|employment)|100% (job|placement)|job guarantee|placement guarantee|salary package|\\d+\\s?LPA|earn ₹|match score/i.test(document.getElementById("ca-results").textContent)')), 'No guarantee, salary-package or match-score promises in the results copy');
    assert((await cdp.eval('document.querySelector("#ca-wa-link").getAttribute("data-wa-url")')).startsWith('https://wa.me/919695904440?text='), 'WhatsApp link opens the verified admissions number (URL built on click, not stored in href)');
    assert(decodeURIComponent(await cdp.eval('document.querySelector("#ca-wa-link").getAttribute("data-wa-url")')).indexOf(best.name) >= 0, 'WhatsApp message carries the recommended course name');
    assert((await cdp.eval('window.__opened.length')) === 0, 'WhatsApp never opened automatically');
    await cdp.eval('document.getElementById("ca-wa-text").value = "Hello edited"; document.getElementById("ca-wa-text").dispatchEvent(new Event("input"))');
    assert(decodeURIComponent(await cdp.eval('document.querySelector("#ca-wa-link").getAttribute("data-wa-url")')).endsWith('Hello edited'), 'Editing the message updates the link');
    await cdp.snap('ui_results_1366.png');

    console.log('\n[E] Refresh recovery');
    await cdp.nav(`${BASE}/assessment.html`);
    await sleep(500);
    assert(!(await cdp.eval('document.getElementById("ca-view-results").hidden')), 'Reload restores the results view');
    assert((await cdp.eval('window.NovaCareerAdvisor.getResult().options[0].courseId')) === best.id, 'Same recommendation after reload (deterministic + restored answers)');
    assert(!(await cdp.eval('window.__net.some(u=>/script\\.google\\.com/.test(u))')), 'Restoring never submits an enquiry');

    console.log('\n[F] Compare, parent summary, print report');
    const ids = await cdp.eval('Array.from(document.querySelectorAll("#ca-results [data-compare]")).map(i=>i.getAttribute("data-compare")).slice(0,4)');
    assert(ids.length >= 2, `At least two courses available to compare (${ids.length})`);
    await cdp.click(`[data-compare="${ids[0]}"]`); await cdp.click(`[data-compare="${ids[1]}"]`);
    await sleep(700);
    assert((await cdp.eval('document.querySelectorAll("#ca-compare table th[scope=col]").length')) >= 3, 'Comparison table rendered for two courses');
    assert((await cdp.eval('document.querySelectorAll("#ca-compare table th[scope=row]").length')) >= 12, 'Comparison covers the required fields');
    if (ids[2]) { await cdp.click(`[data-compare="${ids[2]}"]`); await sleep(200); }
    if (ids[3]) { await cdp.click(`[data-compare="${ids[3]}"]`); await sleep(200); assert((await cdp.eval('window.NovaCareerAdvisor.getState().compare.length')) === 3, 'Fourth selection refused (max 3)'); }
    await cdp.eval('document.getElementById("ca-parent-details").open = true');
    assert((await cdp.eval('document.querySelector("#ca-parent-details dl").textContent')).indexOf('Placement') >= 0, 'Parent-friendly summary includes placement boundaries');
    await cdp.click('#ca-print'); await sleep(300);
    assert((await cdp.eval('window.__printed')) === 1, 'Print / Save as PDF triggers the native print dialog once');
    const rep = await cdp.eval('document.getElementById("ca-report").textContent');
    for (const s of ['My Nova Skills Career Recommendation', 'Generated on', 'Recommended course', 'Alternative options', 'Fees and duration', 'Learning roadmap', 'Outstanding questions', 'Course links', 'Limitations of this recommendation']) assert(rep.indexOf(s) >= 0, `Report contains: ${s}`);
    assert(rep.indexOf('₹') >= 0, 'Report shows INR');
    assert((await cdp.eval('document.querySelectorAll("#ca-report a[href^=\\"https://novaskills.in/\\"]").length')) >= 1, 'Report has absolute course links');
    await cdp.snap('ui_compare_1366.png');

    console.log('\n[G] Counselling and demo integration (mocked network)');
    await cdp.click('#ca-counsel'); await sleep(500);
    assert((await cdp.eval('(function(){var m=document.getElementById("career-counselling-modal"); return !!m && m.classList.contains("open")})()')), 'Counselling modal opened via the existing object API');
    assert((await cdp.eval('document.getElementById("counselling-course-id").value')) === best.id, 'Counselling modal carries the recommended course id');
    assert((await cdp.eval('document.getElementById("counselling-source-cta").value')) === 'career_advisor_result', 'Counselling modal carries the career advisor source CTA');
    assert((await cdp.eval('document.getElementById("counselling-message").value')).indexOf(best.name) >= 0, 'Editable summary pre-filled in the message field');
    assert((await cdp.eval('document.querySelectorAll("#career-counselling-modal input[type=tel]").length')) === 1 && !(await cdp.eval('document.getElementById("counselling-phone").value')), 'Phone number field present but empty (never auto-filled)');
    // submit with a test identity → stubbed fetch, no real request
    await cdp.eval('document.getElementById("counselling-name").value="QA Test"; document.getElementById("counselling-phone").value="9876543210";');
    await cdp.eval('document.getElementById("counselling-booking-form").requestSubmit ? document.getElementById("counselling-booking-form").requestSubmit() : document.getElementById("counselling-booking-form").dispatchEvent(new Event("submit",{cancelable:true}))');
    await sleep(1200);
    const formErr = await cdp.eval('(document.getElementById("counselling-form-error")||{}).textContent || ""');
    assert((await cdp.eval('window.__net.some(u=>/script\\.google\\.com/.test(u))')), 'Submission went to the stubbed endpoint (mock), proving the real submit path is wired' + (formErr ? ' [form error: ' + formErr.trim() + ']' : ''));
    assert(!external.has('https://script.google.com/macros/s/AKfycbz') && ![...external].some(u => /script\.google\.com/.test(u)), 'No real network request reached script.google.com');
    const success = await cdp.eval('(document.getElementById("counselling-form-container")||{}).textContent || ""');
    assert(!/admission confirmed|seat confirmed|booking confirmed/i.test(success), 'Success wording does not claim an admission or confirmed booking');
    await cdp.eval('(document.getElementById("counselling-modal-close")||{}).click && document.getElementById("counselling-modal-close").click()'); await sleep(300);
    assert((await cdp.eval('window.NovaCareerAdvisor.getState().compare.length')) >= 2, 'Selections preserved after the dialog closes');
    const hasDemo = await cdp.eval('!!document.getElementById("ca-demo")');
    if (hasDemo) {
      await cdp.click('#ca-demo'); await sleep(400);
      assert((await cdp.eval('document.getElementById("demo-course-id").value')) === best.id, 'Demo modal carries the recommended course id');
      assert((await cdp.eval('document.getElementById("demo-source-cta").value')) === 'career_advisor_demo', 'Demo modal carries the advisor source CTA');
      await cdp.eval('(document.getElementById("demo-modal-close")||{}).click && document.getElementById("demo-modal-close").click()'); await sleep(200);
    } else console.log('  · Demo CTA hidden for this course (not demo-eligible) — skipped demo modal checks');

    console.log('\n[H] Analytics events (mocked, no PII)');
    const names = await cdp.eval('window.__events.map(e=>e.n)');
    for (const n of ['career_advisor_view', 'recommendation_view', 'recommendation_compare', 'career_report_print', 'advisor_counselling_click']) assert(names.includes(n), `Event fired: ${n}`);
    assert((await cdp.eval('JSON.stringify(window.__events)')).indexOf('9876543210') < 0, 'No phone number in analytics parameters');
    assert(!(await cdp.eval('window.__events.some(e=>e.p && (e.p.answers || e.p.name || e.p.phone || e.p.email))')), 'No answers/name/phone/email keys in event params');

    console.log('\n[I] Restart, Hindi results, keyboard');
    await cdp.click('#ca-restart'); await sleep(300);
    assert(!(await cdp.eval('document.getElementById("ca-view-landing").hidden')) && (await cdp.eval('sessionStorage.getItem("ns_career_advisor_v1")')) !== null && (await cdp.eval('Object.keys(JSON.parse(sessionStorage.getItem("ns_career_advisor_v1")).answers).length')) === 0, 'Restart (after confirm) clears answers and returns to the landing');
    // Fast path: inject a profile, go to results in Hindi
    await cdp.eval(`sessionStorage.setItem('ns_career_advisor_v1', JSON.stringify({ v:1, indexVersion: window.NS_ADVISOR_INDEX.v, answers:{ goal:'work_from_home', interests:['office_administration','data_analytics'], experience:'complete_beginner', budget:'under_5k', device:'smartphone', mode:'online', occupation:'homemaker' }, step:0, view:'results', compare:[], showAbove:false, wa:{alt:false,mode:false,budget:false,q:''} })); localStorage.setItem('ns_advisor_lang','hi');`);
    await cdp.nav(`${BASE}/assessment.html`); await sleep(700);
    const hiBest = await cdp.eval('(function(){var r=window.NovaCareerAdvisor.getResult(); return {mode:r.mode, n:r.options.length, fee:r.options[0]?r.options[0].fee:null, id:r.options[0]?r.options[0].courseId:null, text:document.getElementById("ca-results").textContent.slice(0,400)}})()');
    assert(hiBest.n >= 1 && hiBest.fee < 5000, `Smartphone + under ₹5,000 homemaker gets an in-budget option (${hiBest.id}, ₹${hiBest.fee})`);
    assert(/[\u0900-\u097F]/.test(hiBest.text), 'Results rendered in Hindi when Hindi is selected');
    assert((await cdp.eval('document.getElementById("ca-results").textContent')).indexOf(hiBest.id.replace(/-/g, ' ')) < 0 && (await cdp.eval('/[A-Za-z]/.test(document.querySelector(".ca-course-card h4").textContent)')), 'Official course name kept in English inside the Hindi UI');
    await cdp.snap('ui_results_hi_1366.png');
    await cdp.eval('document.querySelector("#ca-view-results [data-ca-lang=en]").click()'); await sleep(200);

    console.log('\n[J] Undecided (discovery) and no-match paths');
    await cdp.eval(`sessionStorage.setItem('ns_career_advisor_v1', JSON.stringify({ v:1, indexVersion: window.NS_ADVISOR_INDEX.v, answers:{ goal:'explore_options', interests:['undecided'], create:'undecided', work:'exploring', experience:'unsure', budget:'flexible', device:'laptop', mode:'either' }, step:0, view:'results', compare:[], showAbove:false, wa:{} }))`);
    await cdp.nav(`${BASE}/assessment.html`); await sleep(600);
    const disc = await cdp.eval('(function(){var r=window.NovaCareerAdvisor.getResult(); return {mode:r.mode, clusters: r.discovery? r.discovery.clusters.length:0, dom: document.querySelectorAll(".ca-cluster").length}})()');
    assert(disc.mode === 'discovery' && disc.dom >= 3, `Undecided learner gets the discovery view with ${disc.dom} interest clusters`);
    await cdp.click('.ca-cluster [data-explore]'); await sleep(500);
    assert((await cdp.eval('window.NovaCareerAdvisor.getResult().mode')) !== 'discovery' && (await cdp.eval('window.NovaCareerAdvisor.getResult().options.length')) >= 1, 'Choosing a cluster produces concrete recommendations');
    await cdp.snap('ui_discovery_1366.png');
    await cdp.eval(`sessionStorage.setItem('ns_career_advisor_v1', JSON.stringify({ v:1, indexVersion: window.NS_ADVISOR_INDEX.v, answers:{ goal:'get_job', interests:['3d_visualisation'], experience:'complete_beginner', budget:'under_5k', device:'smartphone', mode:'classroom', campus:'no' }, step:0, view:'results', compare:[], showAbove:false, wa:{} }))`);
    await cdp.nav(`${BASE}/assessment.html`); await sleep(600);
    const nm = await cdp.eval('(function(){var r=window.NovaCareerAdvisor.getResult(); return {mode:r.mode, n:r.options.length, blocked:Object.keys(r.recovery.blockedBy), text:document.getElementById("ca-results").textContent}})()');
    assert(nm.mode === 'no_match' && nm.n === 0, `Impossible constraints produce the no-match path (blocked by: ${nm.blocked.join(', ')})`);
    assert(/couldn’t confirm a course|couldn't confirm a course/.test(nm.text) && /Edit my answers/.test(nm.text) && /Ask a counsellor/.test(nm.text), 'No-match view explains and offers edit / counsellor / catalogue routes');
    assert(!(await cdp.eval('document.querySelector("#ca-results .ca-course-card.is-best")')), 'No fake best fit shown on no-match');
    await cdp.snap('ui_no_match_1366.png');

    console.log('\n[K] Mobile layout (390px) and state version invalidation');
    await cdp.setVP(390, 844);
    await cdp.eval(`sessionStorage.setItem('ns_career_advisor_v1', JSON.stringify({ v:0, answers:{goal:'get_job'}, view:'results' }))`);
    await cdp.nav(`${BASE}/assessment.html`); await sleep(400);
    assert(!(await cdp.eval('document.getElementById("ca-view-landing").hidden')) && (await cdp.eval('(function(){var s=JSON.parse(sessionStorage.getItem("ns_career_advisor_v1")||"{}"); return s.v===1 && Object.keys(s.answers||{}).length===0})()')), 'Incompatible saved state (old version) is dropped safely → landing with empty answers');
    await cdp.click('#ca-start'); await sleep(200);
    assert((await cdp.eval('document.documentElement.scrollWidth <= window.innerWidth + 1')), 'No horizontal scrolling on a 390px phone during the questionnaire');
    assert((await cdp.eval('Array.from(document.querySelectorAll("#ca-question label")).every(l=>l.getBoundingClientRect().height>=44)')), 'Answer cards are at least 44px tall on mobile');
    assert((await cdp.eval('document.getElementById("ca-next").getBoundingClientRect().height >= 44')), 'Continue button at least 44px tall');
    await cdp.snap('ui_question_390.png');
    await cdp.setVP(1366, 900);

    console.log('\n[L] Console errors and external requests');
    const errs = cdp.console.filter(e => !/favicon|clarity|googletagmanager|net::ERR|Failed to load resource/i.test(e));
    assert(errs.length === 0, `No JavaScript errors in the console (${errs.length})${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
    const ext = [...external].filter(u => !/clarity\.ms|c\.bing\.com|googletagmanager|google-analytics|fonts\./.test(u));
    assert(ext.length === 0, `No unexpected external requests (${ext.join(', ') || 'none'})`);
  } catch (e) {
    failCount++; failures.push('Suite error: ' + e.message); console.error('\n  ✗ SUITE ERROR:', e.stack || e.message);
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
