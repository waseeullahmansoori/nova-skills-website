/**
 * Catalogue page structure tests (Phase 05B) — static, dependency-free.
 * Checks courses.html against canonical data: hero copy and CTAs, the eight career-goal cards (counts equal the
 * filter they open), the twelve academy cards (canonical routes, live counts and starting fees), the shared
 * course card on every surface (image, academy, name, outcome, duration/level/mode facts, fee lines that only
 * show a regular fee when the canonical record has one), no scarcity or popularity claims, and pagination markup.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
const assert = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; failures.push(m); console.error('  ✗ FAIL: ' + m); } };
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const count = (s, re) => (s.match(re) || []).length;

const html = read('courses.html');
const CourseData = require(path.join(ROOT, 'js', 'course-data.js'));
const published = CourseData.getPublishedCourses();
const academies = JSON.parse(read('data/academies.json')).academies.filter(a => a.status === 'active');
const w = {}; vm.runInNewContext(read('js/course-search-index.js'), { window: w });
const engine = require(path.join(ROOT, 'js', 'course-search.js')).create(w.NS_SEARCH_INDEX);

console.log('\n--- 1. Hero ---');
assert(/<h1 class="page-hero-title">Find the Right Course for <span class="gradient-text-light">Your Future\.<\/span><\/h1>/.test(html), 'headline "Find the Right Course for Your Future."');
assert(/id="hero-search-input"[^>]*placeholder="Search courses, skills, tools or career goals"/.test(html), 'hero search placeholder');
assert(/Confused about which course to choose\?/.test(html) && /<a href="\/assessment\.html" class="btn btn-cta">Help Me Choose →<\/a>/.test(html), '"Confused about which course to choose?" with Help Me Choose → /assessment.html');
assert(/<a href="#all-courses" class="btn btn-outline catalogue-hero-explore">Explore All Courses<\/a>/.test(html) && /<section class="container courses-page-layout" id="all-courses"/.test(html), 'Explore All Courses anchors to the #all-courses section');
assert(/<form class="catalogue-hero-search"[^>]*action="\/courses\.html" method="get"/.test(html) && /name="q"/.test(html), 'hero search works without JavaScript (GET ?q=)');
assert(!/Career Advisor is required|must complete the advisor|take the assessment first/i.test(html), 'browsing never requires the Career Advisor');

console.log('\n--- 2. Section order ---');
const idx = (re) => html.search(re);
const heroAt = idx(/<section class="page-hero catalogue-hero">/), goalsAt = idx(/id="explore-goals"/), acadAt = idx(/id="explore-academies"/), allAt = idx(/id="all-courses"/), ctaAt = idx(/<!-- NEWSLETTER CTA -->/);
assert(heroAt > 0 && heroAt < goalsAt && goalsAt < acadAt && acadAt < allAt && allAt < ctaAt, 'hero → explore by goal → explore by academy → all courses → closing CTA');
assert(/<h2 id="all-courses-title" class="catalogue-section-title">All courses<\/h2>/.test(html), '"All courses" heading before the filters and grid');

console.log('\n--- 3. Explore by career goal ---');
const goalCards = [...html.matchAll(/<a class="explore-goal-card" href="([^"]+)" data-goals="([^"]+)">([\s\S]*?)<\/a>/g)];
assert(goalCards.length === 8, `eight goal cards (${goalCards.length})`);
let goalOk = true;
goalCards.forEach(m => {
  const goals = m[2].split(','); const shown = parseInt((m[3].match(/<strong>(\d+)<\/strong>/) || [])[1], 10);
  const actual = engine.filter({ goals }).length;
  if (shown !== actual || !m[1].startsWith('/courses.html?goal=' + goals.join(',')) || !/lang="hi"/.test(m[3])) { goalOk = false; console.error(`    goal card ${m[2]}: shows ${shown}, filter gives ${actual}, href ${m[1]}`); }
});
assert(goalOk, 'every goal card count equals the result of the filter it opens, with a Hindi label');
assert(goalCards.every(m => parseInt((m[3].match(/<strong>(\d+)<\/strong>/) || [])[1], 10) > 0), 'no goal card opens an empty catalogue');

console.log('\n--- 4. Explore by academy ---');
const acadCards = [...html.matchAll(/<a class="explore-academy-card" href="([^"]+)" data-academy="([^"]+)"[\s\S]*?<\/a>/g)];
assert(acadCards.length === 12, `twelve academy cards (${acadCards.length})`);
let acadOk = true;
academies.forEach(a => {
  const m = acadCards.find(x => x[2] === a.id);
  const n = published.filter(c => c.academyId === a.id).length;
  const fees = published.filter(c => c.academyId === a.id && c.price > 0).map(c => c.price);
  const from = CourseData.formatPriceINR(Math.min(...fees));
  const escName = a.name.replace(/&/g, '&amp;');
  if (!m || m[1] !== a.routePath || !m[0].includes(`data-academy-count="${a.id}">${n}<`) || !m[0].includes(`data-academy-from="${a.id}">${from}<`) || !m[0].includes(escName)) { acadOk = false; console.error(`    academy ${a.id}: ${m ? m[1] : 'missing'} expected ${a.routePath} ${n} ${from}`); }
  if (m && !fs.existsSync(path.join(ROOT, a.routePath.replace(/^\//, ''), 'index.html'))) { acadOk = false; console.error(`    academy ${a.id}: route ${a.routePath} has no generated page`); }
});
assert(acadOk, 'every academy card uses the canonical route, the live course count and the real starting fee');

console.log('\n--- 5. Shared course card on every surface ---');
const cardJs = read('js/course-card.js');
assert(count(html, /<div class="course-card" data-category="[^"]+" data-course-id="[^"]+">/g) === published.length, `courses.html pre-renders ${published.length} cards from the shared component`);
assert(count(html, /class="course-facts"/g) === published.length && count(html, /<li class="course-fact">/g) === published.length * 3, 'every card shows duration, level and learning mode');
assert(count(html, /<a href="\/course-detail\.html\?id=[^"]+" class="btn btn-primary btn-sm">View Course Details →<\/a>/g) === published.length, 'primary CTA "View Course Details →" on every card');
const withRegular = published.filter(c => c.originalPrice > c.price).length;
assert(count(html, /<span class="price-label">Regular fee<\/span>/g) === withRegular && count(html, /<span class="price-label">Current course fee<\/span>/g) === withRegular && count(html, /<span class="price-label">Course fee<\/span>/g) === published.length - withRegular, `regular + current fee lines only on the ${withRegular} courses with a canonical regular price`);
let saveOk = true;
published.filter(c => c.originalPrice > c.price).forEach(c => {
  const pct = Math.round(((c.originalPrice - c.price) / c.originalPrice) * 100); // recomputed here, never read back from the card or the record
  const line = `Save ${CourseData.formatPriceINR(c.originalPrice - c.price)} (${pct}% OFF)`;
  if (!html.includes(line)) { saveOk = false; console.error(`    missing saving line for ${c.id}: ${line}`); }
});
assert(saveOk, 'every saving line equals regular minus current fee with the canonical percentage');
assert(!/countdown|Limited seats|Only \d+ seats left|Offer ends|Hurry|Most Popular|🔥 Popular/i.test(html.slice(allAt)), 'no countdowns, seat scarcity or popularity claims in the catalogue');
assert(!/guaranteed (job|placement|salary)|100% placement|placement guarantee/i.test(html), 'no placement or salary guarantees');
assert(count(html, /class="course-badge course-badge-placement">Placement assistance</g) === published.filter(c => c.placementSupport).length, 'placement badge only where the record has placement support');
assert(count(html, /class="course-badge course-badge-classroom">Classroom option</g) === published.filter(c => (c.deliveryModes || []).some(m => m === 'classroom' || m === 'hybrid')).length, 'classroom badge only where the record has a classroom or hybrid mode');
assert(/data-shortlist-toggle=/.test(cardJs) && /data-compare-toggle=/.test(cardJs) && /class="course-card-tools" data-course-tools hidden/.test(cardJs), 'card carries save and compare controls, hidden until the shortlist module enables them');
['scripts/build-courses-page.js', 'scripts/build-academy-pages.js', 'scripts/build-course-pages.js', 'scripts/build-homepage-featured.js', 'courses.js', 'academy-detail.js', 'course-detail.js'].forEach(f => assert(read(f).includes('NovaCourseCard.render('), `${f} renders through the shared component`));
assert(/<script src="\/js\/course-card\.js(\?v=[^"]*)?" defer><\/script>/.test(html) && /<script src="\/js\/course-card\.js(\?v=[^"]*)?" defer>/.test(read('course-detail.html')) && /<script src="\/js\/course-card\.js(\?v=[^"]*)?" defer>/.test(read('academies/ai/index.html')), 'component script is loaded on the catalogue, course and academy pages');

console.log('\n--- 6. Images ---');
let imgOk = true; const seen = new Set();
published.forEach(c => {
  const r = c.images && c.images.card;
  if (!r || !r.desktop || !r.alt || !fs.existsSync(path.join(ROOT, r.desktop.replace(/^\//, ''))) || !fs.existsSync(path.join(ROOT, (r.mobile || r.desktop).replace(/^\//, '')))) { imgOk = false; console.error(`    image problem: ${c.id}`); }
  if (r && seen.has(r.desktop)) { imgOk = false; console.error(`    image shared between courses: ${r.desktop}`); }
  if (r) seen.add(r.desktop);
  if (!html.includes(`alt="${r.alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`)) { imgOk = false; console.error(`    alt text missing on page: ${c.id}`); }
});
assert(imgOk, 'every course has its own existing image with alt text, rendered on the page');
assert(count(html, /loading="eager"/g) === 3 && count(html, /class="course-thumb-img"[^>]*loading="lazy"/g) === published.length - 3, 'first three card images eager, the rest lazy');

console.log('\n--- 7. Pagination ---');
assert(/<nav class="catalogue-pagination" id="catalogue-pagination" aria-label="More courses" hidden>/.test(html) && /id="courses-load-more"/.test(html) && /id="courses-show-all" href="\/courses\.html\?page=all#all-courses"/.test(html), 'pagination nav with Show more and a crawlable Show all link');
assert(!/is-paged-out/.test(html), 'pre-rendered HTML hides no card (crawlers and no-JS visitors see all of them)');
const cjs = read('courses.js');
assert(/const PAGE_SIZE = 24/.test(cjs) && /parsePage\(params\.get\('page'\)\)/.test(cjs), 'runtime pages in groups of 24 and restores ?page= from the URL');

console.log(`\nCatalogue page tests: ${pass} passed, ${fail} failed`); failures.forEach(f => console.log('  - ' + f));
process.exit(fail ? 1 : 0);
