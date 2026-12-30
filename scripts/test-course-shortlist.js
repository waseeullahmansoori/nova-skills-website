#!/usr/bin/env node
/* ============================================================
   Phase 05C — saved courses, recently viewed and comparison
   Dependency-free. Loads js/course-shortlist.js in a VM sandbox
   with a fake localStorage (working, throwing and quota-limited),
   the generated search index as the catalogue, and checks:
   - stable ids, validation against the catalogue, pruning
   - save / unsave, recent cap, compare cap of 3
   - graceful behaviour without storage (memory fallback, no throw)
   - analytics events carry no PII (ids and counts only)
   - comparison rows never leak undefined / NaN / [object Object]
   - the Help Me Decide message names the courses and is never sent
   - the page markup carries the sections, controls and script tags
   Run: node scripts/test-course-shortlist.js
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let passed = 0, failed = 0;
function assert(cond, msg) { if (cond) { passed++; } else { failed++; console.log('  ✗ ' + msg); } }

/* ---------- sandbox factory ---------- */
function makeStorage(mode) {
  const store = {};
  if (mode === 'throw') return { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); }, removeItem() { throw new Error('SecurityError'); } };
  if (mode === 'quota') return { getItem(k) { return k in store ? store[k] : null; }, setItem() { throw new Error('QuotaExceededError'); }, removeItem(k) { delete store[k]; } };
  return { getItem(k) { return k in store ? store[k] : null; }, setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; }, _store: store };
}
function load(storageMode, opts = {}) {
  const events = [];
  const window = {
    addEventListener() {},
    NovaAnalytics: { trackEvent(name, params) { events.push({ name, params }); } },
    CONTACT_CONFIG: { admissions: { whatsappNumber: '919695904440' } }
  };
  if (storageMode !== 'none') window.localStorage = makeStorage(storageMode);
  if (storageMode === 'none') Object.defineProperty(window, 'localStorage', { get() { throw new Error('SecurityError: access denied'); } });
  const ctx = { window, console, setTimeout, clearTimeout, module: { exports: {} } };
  ctx.self = window; ctx.globalThis = window;
  vm.createContext(ctx);
  vm.runInContext(read('js/course-search-index.js'), ctx);
  if (!window.NS_SEARCH_INDEX) ctx.window.NS_SEARCH_INDEX = ctx.NS_SEARCH_INDEX;
  if (opts.noCatalogue) delete window.NS_SEARCH_INDEX;
  const code = read('js/course-shortlist.js');
  vm.runInContext(code.replace(/typeof module === 'object' && module\.exports/, 'false'), ctx); // browser branch: attaches window.NovaShortlist
  return { S: window.NovaShortlist, window, events, ctx };
}

const idx = (() => { const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(read('js/course-search-index.js'), ctx); return ctx.window.NS_SEARCH_INDEX || ctx.NS_SEARCH_INDEX; })();
const IDS = idx.courses.map(c => c.id);
const [A, B, C, D] = IDS;

console.log('\n--- Module shape ---');
{
  const { S } = load('ok');
  assert(S && S.VERSION, 'module exposes a version');
  assert(S.LIMITS.compare === 3, 'compare limit is 3');
  assert(S.LIMITS.recent === 8, 'recent limit is 8');
  assert(/^ns_[a-z_]+_v1$/.test(S.KEYS.saved) && /^ns_/.test(S.KEYS.compare) && /^ns_/.test(S.KEYS.recent), 'storage keys are versioned and namespaced');
  assert(S.CONFIRM_TOTAL === 'Confirm the final payable amount and applicable terms before enrolment.', 'unresolved total cost uses the agreed sentence');
}

console.log('\n--- Saved courses ---');
{
  const { S, window, events } = load('ok');
  assert(S.saved.list().length === 0, 'starts empty');
  assert(S.saved.add(A, 'card') === true, 'save a published course');
  assert(S.saved.has(A), 'has() reflects the save');
  assert(S.saved.add(A) === true && S.saved.list().length === 1, 'saving twice does not duplicate');
  assert(S.saved.add('not-a-course') === false && S.saved.list().length === 1, 'unknown ids are refused');
  assert(S.saved.toggle(B) === true && S.saved.list().join() === [A, B].join(), 'toggle adds a second course in order');
  assert(S.saved.toggle(A) === false && S.saved.list().join() === B, 'toggle removes');
  const raw = JSON.parse(window.localStorage.getItem(S.KEYS.saved));
  assert(raw.v === 1 && Array.isArray(raw.ids) && raw.ids[0] === B, 'storage payload is {v, ids}');
  // stale id written by an older session is pruned on read
  window.localStorage.setItem(S.KEYS.saved, JSON.stringify({ v: 1, ids: [B, 'retired-course', C] }));
  assert(S.saved.list().join() === [B, C].join(), 'ids no longer in the catalogue are pruned on read');
  window.localStorage.setItem(S.KEYS.saved, '{broken json');
  assert(S.saved.list().length === 0, 'corrupt storage reads as empty, no throw');
  S.saved.add(A); S.saved.clear('section');
  assert(S.saved.list().length === 0 && window.localStorage.getItem(S.KEYS.saved) === null, 'clear removes the key');
  const names = events.map(e => e.name);
  assert(names.includes('course_saved') && names.includes('course_unsaved') && names.includes('saved_courses_cleared'), 'save, unsave and clear are tracked');
}

console.log('\n--- Recently viewed ---');
{
  const { S } = load('ok');
  IDS.slice(0, 10).forEach(id => S.recent.record(id));
  const r = S.recent.list();
  assert(r.length === 8, 'recent list is capped at 8 (got ' + r.length + ')');
  assert(r[0] === IDS[9] && r[7] === IDS[2], 'most recent first, oldest dropped');
  S.recent.record(IDS[5]);
  assert(S.recent.list()[0] === IDS[5] && S.recent.list().filter(x => x === IDS[5]).length === 1, 'revisiting moves a course to the front without duplicating');
  assert(S.recent.record('ghost') === false, 'unknown ids are not recorded');
  S.recent.clear();
  assert(S.recent.list().length === 0, 'recent list clears');
}

console.log('\n--- Comparison (max 3) ---');
{
  const { S, events } = load('ok');
  assert(S.compare.add(A).ok && S.compare.add(B).ok && S.compare.add(C).ok, 'three courses can be added');
  const fourth = S.compare.add(D);
  assert(fourth.ok === false && fourth.reason === 'full', 'a fourth course is refused with reason "full"');
  assert(S.compare.list().length === 3 && S.compare.isFull(), 'list stays at 3');
  assert(S.compare.add(A).ok && S.compare.list().length === 3, 're-adding an existing course is a no-op');
  assert(S.compare.remove(B) && S.compare.list().join() === [A, C].join(), 'remove keeps order of the rest');
  assert(S.compare.toggle(D).ok && S.compare.list().length === 3, 'toggle adds when there is room');
  assert(S.compare.toggle(D).removed === true, 'toggle removes when present');
  assert(S.compare.set([A, A, B, C, D]).join() === [A, B, C].join(), 'set() de-duplicates and truncates to 3');
  assert(S.compare.set([A, 'ghost', B]).join() === [A, B].join(), 'set() drops unknown ids');
  S.compare.clear();
  assert(S.compare.list().length === 0, 'clear empties the comparison');
  const names = events.map(e => e.name);
  ['compare_course_added', 'compare_course_removed', 'compare_set', 'compare_cleared'].forEach(n => assert(names.includes(n), 'event tracked: ' + n));
}

console.log('\n--- Analytics payloads carry no PII ---');
{
  const { S, events } = load('ok');
  S.saved.add(A); S.compare.add(A); S.compare.add(B); S.recent.record(C); S.saved.clear(); S.compare.clear();
  const allowed = new Set(['course_id', 'saved_count', 'compare_count', 'recent_count', 'source', 'show_differences']);
  const bad = [];
  events.forEach(e => Object.keys(e.params).forEach(k => { if (!allowed.has(k)) bad.push(e.name + '.' + k); }));
  assert(events.length >= 5 && bad.length === 0, 'every event parameter is an id, a count or a source (unexpected: ' + bad.join(', ') + ')');
  const serialised = JSON.stringify(events);
  assert(!/@|\+91|\b\d{10}\b/.test(serialised), 'no phone numbers or emails in event payloads');
}

console.log('\n--- Without storage ---');
['none', 'throw', 'quota'].forEach(mode => {
  const { S } = load(mode);
  let threw = false;
  try {
    S.saved.add(A); S.saved.toggle(B); S.compare.add(A); S.compare.add(B); S.recent.record(C);
  } catch (e) { threw = true; }
  assert(!threw, `[${mode}] no exception when storage is unavailable`);
  assert(S.saved.list().length === 2 && S.compare.list().length === 2 && S.recent.list()[0] === C, `[${mode}] in-memory fallback keeps the session working`);
  if (mode !== 'quota') assert(S.storageUsable() === false, `[${mode}] storageUsable() reports false`);
});

console.log('\n--- Catalogue not loaded yet ---');
{
  const { S } = load('ok', { noCatalogue: true });
  assert(S.known(A) === true, 'ids are treated as known until a catalogue is available (no premature pruning)');
  assert(S.saved.add(A) === true && S.saved.list().length === 1, 'saving still works before the catalogue is ready');
}

console.log('\n--- Comparison rows ---');
{
  const { S } = load('ok');
  const pairFee = idx.courses.find(c => c.reg && c.reg > c.fee); const noReg = idx.courses.find(c => !c.reg || c.reg <= c.fee);
  const rows = S.rows([pairFee.id, noReg.id, C]);
  assert(rows.length >= 12, 'at least 12 comparison rows (got ' + rows.length + ')');
  const labels = rows.map(r => r.label);
  ['Academy', 'What you learn', 'Learning level', 'Duration', 'Learning mode', 'Current course fee', 'Regular fee', 'Final payable amount', 'Coding needed', 'Device', 'Key tools', '2-Day Free Demo', 'Placement assistance', 'Certificate'].forEach(l => assert(labels.includes(l), 'row present: ' + l));
  const flat = rows.map(r => r.values.join(' | ')).join('\n');
  assert(!/undefined|NaN|\[object Object\]|null/.test(flat), 'no undefined / NaN / [object Object] / null in any cell');
  assert(rows.every(r => r.values.length === 3), 'every row has one value per course');
  const regRow = rows.find(r => r.label === 'Regular fee');
  assert(/^₹[\d,]+ \(save ₹[\d,]+\)$/.test(regRow.values[0]) && regRow.values[1] === 'No separate regular fee listed', 'regular fee shown only for genuine regular/current pairs');
  const reg = pairFee.reg.toLocaleString('en-IN'), save = (pairFee.reg - pairFee.fee).toLocaleString('en-IN');
  assert(regRow.values[0] === `₹${reg} (save ₹${save})`, 'saving equals regular minus current (canonical)');
  const totalRow = rows.find(r => r.label === 'Final payable amount');
  assert(totalRow.values.every(v => v === S.CONFIRM_TOTAL) && totalRow.differs === false, 'known total cost is the agreed confirmation sentence for every course');
  const placement = rows.find(r => r.label === 'Placement assistance');
  assert(placement.values.every(v => /assistance, not a guarantee|Not part of this course/.test(v)), 'placement row never promises placement');
  assert(rows.some(r => r.differs) && rows.filter(r => !r.differs).length >= 1, 'differs flag distinguishes identical and differing rows');
  const same = S.rows([A, A]);
  assert(same.every(r => r.differs === false), 'identical courses produce no differing rows');
}

console.log('\n--- Help Me Decide message ---');
{
  const { S } = load('ok');
  const msg = S.helpMessage([A, B]);
  const nameA = idx.courses.find(c => c.id === A).n, nameB = idx.courses.find(c => c.id === B).n;
  assert(msg.includes(nameA) && msg.includes(nameB), 'message names both courses');
  assert(/My goal: \nMy background: /.test(msg), 'message leaves goal and background for the student to fill in (no invented personal data)');
  assert(!/guarantee|placement guaranteed|discount|offer ends|hurry/i.test(msg), 'message makes no promises or urgency claims');
  const url = S.whatsappUrl(msg);
  assert(url.startsWith('https://wa.me/919695904440?text=') && decodeURIComponent(url.split('text=')[1]) === msg, 'WhatsApp link carries the exact (editable) message');
  const src = read('js/course-shortlist.js');
  assert(!/window\.open\(|location\.href\s*=\s*whatsapp|location\.assign/.test(src), 'module never opens WhatsApp itself: the student clicks the link');
  assert(/target="_blank" rel="noopener noreferrer"/.test(src), 'WhatsApp link opens in a new tab with noopener');
}

console.log('\n--- Page markup ---');
{
  const catalogue = read('courses.html');
  assert(/id="personal-sections"[^>]*hidden/.test(catalogue), 'catalogue has the hidden personal-sections host');
  assert(/<h2 id="matched-courses-title"[^>]*>Courses That Match Your Goals<\/h2>/.test(catalogue), '"Courses That Match Your Goals" section present');
  assert(/data-matched-clear/.test(catalogue) && /data-matched-restart/.test(catalogue) && /href="\/assessment\.html"[^>]*>Edit my answers</.test(catalogue), 'matched section offers edit, restart and clear');
  assert(/id="saved-courses"/.test(catalogue) && /id="recent-courses"/.test(catalogue) && /data-recent-clear/.test(catalogue), 'saved and recently viewed sections present with clear control');
  const order = ['catalogue-hero', 'id="personal-sections"', 'id="explore-goals"', 'id="explore-academies"', 'id="all-courses"'].map(k => catalogue.indexOf(k));
  assert(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), 'personal sections sit between the hero and the explore sections');
  assert(/\/js\/course-shortlist\.js\?v=[0-9a-f]{10}/.test(catalogue), 'catalogue loads the shortlist module with a content hash');
  const detail = read('course-detail.html');
  assert(/id="detail-shortlist" data-shortlist-source="course_page"/.test(detail), 'course page has the save / compare host');
  assert(/\/js\/course-shortlist\.js\?v=[0-9a-f]{10}/.test(detail), 'course page loads the module');
  const snapshot = read('_rendered_courses/canva-pro.html');
  assert(/id="detail-shortlist"/.test(snapshot) && /course-shortlist\.js\?v=/.test(snapshot), 'pre-rendered course snapshots inherit host and script');
  const academy = read('academies/design/index.html');
  assert(/course-shortlist\.js\?v=/.test(academy), 'academy pages load the module');
  const advisor = read('assessment.html');
  assert(/course-shortlist\.js\?v=/.test(advisor), 'Career Advisor page loads the module');
  const runtime = read('courses.js');
  assert(/function initPersonalSections/.test(runtime) && /NovaShortlist\.enableCards\(grid\)/.test(runtime), 'catalogue runtime renders the personal sections and enables card controls');
  assert(/ns_advisor_ranking_v1/.test(runtime) && /ns_career_advisor_v1/.test(runtime), 'restart clears both advisor session keys');
  const detailJs = read('course-detail.js');
  assert(/function initCourseShortlist/.test(detailJs) && /S\.recent\.record\(course\.id\)/.test(detailJs), 'course page records the visit and renders the controls');
  const card = read('js/course-card.js');
  assert(/data-shortlist-toggle=/.test(card) && /data-compare-toggle=/.test(card) && /data-course-tools hidden/.test(card), 'shared card ships hidden save / compare controls the module enables');
  const css = read('css/main.css');
  ['.ns-compare-tray', '.ns-compare-dialog', '.catalogue-personal-section', '.recent-course-link', 'body.has-compare-tray .sticky-enroll-bar'].forEach(sel => assert(css.includes(sel), 'CSS present: ' + sel));
  const min = read('css/styles.min.css');
  assert(min.includes('.ns-compare-tray') && min.includes('.catalogue-personal-section'), 'minified stylesheet carries the 05C rules');
}

console.log(`\nCourse shortlist tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
