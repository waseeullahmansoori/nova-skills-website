/**
 * Catalogue sorting + search-phrase readiness (Phase 04C). Runs courses.js in a VM sandbox against data.js.
 * Asserts: every sort key returns all published courses, orders are correct and stable, unknown values sort
 * last, legacy keys alias transparently, no popularity wording remains, student phrases return relevant courses.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
const assert = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; failures.push(m); console.error('  ✗ FAIL: ' + m); } };

const dataSb = { window: {}, document: { addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; } }, console };
vm.createContext(dataSb); vm.runInContext(fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8'), dataSb);
const NS_COURSES = dataSb.NS_COURSES || dataSb.window.NS_COURSES; const NS_ACADEMIES = dataSb.NS_ACADEMIES || dataSb.window.NS_ACADEMIES;
const store = {};
const sandbox = { NS_COURSES, NS_ACADEMIES, window: { NS_COURSES, NS_ACADEMIES }, sessionStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, document: { addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; } }, console: { log() {}, error() {} } };
vm.createContext(sandbox);
// Phase 05A: the catalogue searches through js/course-search.js over the generated js/course-search-index.js
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'course-search-index.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'course-search.js'), 'utf8'), sandbox);
sandbox.window.NS_SEARCH_INDEX = sandbox.window.NS_SEARCH_INDEX || sandbox.NS_SEARCH_INDEX; sandbox.window.NovaCourseSearch = sandbox.NovaCourseSearch;
vm.runInContext(fs.readFileSync(path.join(ROOT, 'courses.js'), 'utf8'), sandbox);
const run = (over) => sandbox.filterAndSortCourses(Object.assign({ search: '', academies: [], programLevels: [], levels: [], durations: [], maxPrice: 100000, placement: false, sort: 'featured' }, over));
const total = NS_COURSES.length;
const nonDecreasing = (arr) => arr.every((v, i) => i === 0 || v >= arr[i - 1]);
const names = r => r.map(c => c.name);

console.log('\n--- 1. Sort keys ---');
const keys = ['featured', 'name-asc', 'name-desc', 'price-asc', 'price-desc', 'duration-asc', 'beginner', 'recommended', 'popular', 'latest'];
keys.forEach(k => { const r = run({ sort: k }); assert(r.length === total && new Set(r.map(c => c.id)).size === total, `sort=${k} returns all ${total} courses once`); });
const asc = run({ sort: 'name-asc' }); assert(nonDecreasing(names(asc).map(n => n.toLowerCase())) || names(asc).slice().sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })).join('|') === names(asc).join('|'), 'name-asc is alphabetical');
const desc = run({ sort: 'name-desc' }); assert(names(desc).join('|') === names(asc).slice().reverse().join('|'), 'name-desc is the exact reverse of name-asc');
const pAsc = run({ sort: 'price-asc' }); assert(nonDecreasing(pAsc.map(c => c.price)), 'price-asc is numerically non-decreasing');
const pDesc = run({ sort: 'price-desc' }); assert(nonDecreasing(pDesc.map(c => -c.price)), 'price-desc is numerically non-increasing');
assert(pAsc[0].price === Math.min(...NS_COURSES.map(c => c.price)) && pDesc[0].price === Math.max(...NS_COURSES.map(c => c.price)), 'price extremes land first in each direction');
const dAsc = run({ sort: 'duration-asc' }); const weeks = dAsc.map(c => sandbox.durationToWeeks(c));
assert(weeks.every(w => w !== null), 'every published duration normalises to weeks');
assert(nonDecreasing(weeks), 'duration-asc is non-decreasing in normalised weeks');
assert(sandbox.durationToWeeks({ duration: '8 Weeks (2 Months)' }) === 8 && sandbox.durationToWeeks({ duration: '1-2 Weeks' }) === 1.5 && sandbox.durationToWeeks({ duration: '3 Months' }) > 12 && sandbox.durationToWeeks({ duration: '' }) === null, 'duration parser handles weeks, ranges, months and unknown');
const bAsc = run({ sort: 'beginner' }); assert(nonDecreasing(bAsc.map(c => sandbox.beginnerRank(c))), 'beginner sort groups beginner-classified courses first');
assert(/beginner|foundation/i.test(bAsc[0].level), `first beginner-sorted course is classified beginner (${bAsc[0].level})`);
const feat = run({ sort: 'featured' }); const firstNon = feat.findIndex(c => !c.featured); assert(firstNon > 0 && feat.slice(firstNon).every(c => !c.featured), 'featured sort places all featured courses first');
assert(names(feat.slice(0, firstNon)).join('|') === names(feat.slice(0, firstNon)).slice().sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })).join('|'), 'within the featured group the order is alphabetical (deterministic, no popularity figure)');
assert(names(run({ sort: 'popular' })).join('|') === names(feat).join('|'), "legacy 'popular' key aliases to the transparent featured order");
assert(names(run({ sort: 'rating' })).join('|') === names(feat).join('|'), "legacy 'rating' key (no ratings exist) aliases to featured order");
console.log('\n--- 2. Stability and unknown values ---');
const same = NS_COURSES.slice(0, 6).map((c, i) => Object.assign({}, c, { price: 1000, name: 'Zed ' + i }));
const stable = sandbox.sortCourses(same, 'price-asc'); assert(stable.map(c => c.name).join('|') === same.map(c => c.name).join('|'), 'equal keys keep input order (stable sort)');
const mixed = [{ id: 'a', name: 'A', duration: '', price: 5 }, { id: 'b', name: 'B', duration: '2 Weeks', price: null }, { id: 'c', name: 'C', duration: '1 Week', price: 3 }];
assert(sandbox.sortCourses(mixed, 'duration-asc').map(c => c.id).join('') === 'cba', 'unknown duration sorts last');
assert(sandbox.sortCourses(mixed, 'price-asc').map(c => c.id).join('') === 'cab', 'unknown fee sorts last');
console.log('\n--- 3. Recommended for You (only with an advisor ranking) ---');
assert(names(run({ sort: 'recommended' })).join('|') === names(feat).join('|'), 'without a ranking, recommended falls back to the featured order');
store.ns_advisor_ranking_v1 = JSON.stringify({ v: 1, ids: ['reels-editing', 'canva-pro', 'figma-ui-design'] });
const rec = run({ sort: 'recommended' }); assert(rec.slice(0, 3).map(c => c.id).join(',') === 'reels-editing,canva-pro,figma-ui-design', 'ranked ids lead in rank order, the rest follow the featured order');
delete store.ns_advisor_ranking_v1;
console.log('\n--- 4. Search phrases ---');
const phrases = { job: 1, 'job oriented': 1, freelancing: 1, 'work from home': 1, 'ghar se kaam': 1, beginner: 1, 'without coding': 1, 'after 12th': 1, AI: 1, automation: 1, 'digital marketing': 1, 'graphic design': 1, 'video editing': 1, 'reels editing': 1, 'business growth': 1, Excel: 1, 'office work': 1 };
Object.keys(phrases).forEach(q => { const r = run({ search: q }); assert(r.length >= phrases[q], `"${q}" → ${r.length} courses`); });
const excel = run({ search: 'Excel' }); assert(excel.some(c => /excel/i.test(c.name)), 'Excel search includes an Excel course');
const reels = run({ search: 'reels editing' }); assert(reels.some(c => /reel/i.test(c.name)), 'reels editing search includes the Reels course');
const noCode = run({ search: 'without coding' }); assert(!noCode.some(c => /full[- ]stack|python|javascript|react|rest api/i.test(c.name)), 'without coding excludes core-coding programmes');
const job = run({ search: 'job' }); assert(job.length < total && job.some(c => c.placementSupport), 'job search is a subset and includes placement-assistance courses');
const wfh = run({ search: 'ghar se kaam' }); assert(wfh.some(c => /canva|social|freelanc|video|excel|reel/i.test(c.name)), 'ghar se kaam resolves to remote-friendly skills');
assert(run({ search: 'zzqx no such course' }).length === 0, 'nonsense query returns zero results (zero-result state reachable)');
console.log('\n--- 5. Filters still work alongside sorting ---');
assert(run({ academies: ['design'], sort: 'price-asc' }).every(c => c.academyId === 'design'), 'academy filter respected under a fee sort');
assert(run({ maxPrice: 10000, sort: 'name-desc' }).every(c => c.price <= 10000), 'price ceiling respected under a name sort');
assert(run({ placement: true }).every(c => c.placementSupport), 'placement filter respected');
console.log('\n--- 6. Markup ---');
const html = fs.readFileSync(path.join(ROOT, 'courses.html'), 'utf8');
assert(!/Most Popular/.test(html) && !/🔥 Popular/.test(html), 'courses.html has no "Most Popular" sort or Popular badge');
['featured', 'name-asc', 'name-desc', 'price-asc', 'price-desc', 'duration-asc', 'beginner'].forEach(v => assert((html.match(new RegExp(`<option value="${v}"`, 'g')) || []).length === 2, `both sort selects offer ${v}`));
assert(html.includes('id="no-results-suggestions"') && html.includes('href="/assessment.html" class="btn btn-outline">Help Me Choose'), 'zero-result state offers suggestions and the advisor');
assert(!/<option value="recommended"/.test(html), 'Recommended for You is injected only when a ranking exists (not in static markup)');
const cjs = fs.readFileSync(path.join(ROOT, 'courses.js'), 'utf8'); assert(!/students \|\| 0|b\.rating/.test(cjs), 'courses.js no longer sorts by student counts or ratings');
console.log(`\nCatalogue sorting tests: ${pass} passed, ${fail} failed`); if (failures.length) failures.forEach(f => console.log('  - ' + f));
process.exit(fail ? 1 : 0);
