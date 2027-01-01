const fs = require('fs');

console.log('================================================================');
console.log('🧪 NOVA SKILLS HOMEPAGE HERO USP / TRUST STRIP TEST SUITE');
console.log('================================================================\n');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('styles.css', 'utf8');

// Phase 06 (homepage redesign, 2027-01-01): the demo-first hero, USP strip, stats counters and six-slide announcement bar were
// replaced by a goal-first hero whose primary action is the Course Finder. The assertions below were rewritten to the Phase 06
// contract (PHASE_06/06_INFORMATION_ARCHITECTURE.md, 07_HERO_COPY_AND_CTA.md); nothing was loosened on pages other than index.html.
// 1. Check HTML Content Rules
console.log('--- 1. Testing Approved Final Content in the Phase 06 Hero ---');

// Check Column 1
const heroMatch = html.match(/<section class="hero home-hero" id="hero"[\s\S]*?<\/section>/);
assert(heroMatch, 'Phase 06 hero section found in index.html');
const hero = heroMatch ? heroMatch[0] : '';
assert(hero.includes('<h1 class="hero-title" id="hero-title">Your Career Starts With <span class="hero-title-accent">the Right Skill.</span></h1>'), 'Hero H1 carries the approved Phase 06.6 headline');
assert(/<a href="\/assessment\.html\?start=1" class="btn btn-primary btn-lg" id="hero-cta-primary">\s*Find My Course/.test(hero), 'Hero primary CTA is "Find My Course" → Course Finder');
assert(/<a href="\/courses\.html" class="btn btn-outline btn-lg" id="hero-cta-secondary">Explore Courses<\/a>/.test(hero), 'Hero secondary CTA is "Explore Courses" → catalogue');
assert(/id="hero-cta-guidance"[^>]*openCounsellingModal\(\{sourceCta:'hero_guidance'\}\)/.test(hero) && /href="\/contact\/" id="hero-cta-guidance"/.test(hero), 'Hero human-guidance link opens the counselling modal and falls back to /contact/');
assert((hero.match(/class="btn /g) || []).length === 2, 'Hero has exactly two buttons (one primary, one secondary)');
assert(!/openDemoModal|Book Your 2-Day|FREE DEMO CLASSES|1:1|Personalized Learning/.test(hero), 'Hero carries no demo-first copy or USP strip');
assert(/<img[^>]*alt=""[^>]*class="hero-character-img"/.test(hero) && !/alt="[^"]*student[^"]*"/i.test(hero), 'Hero image is decorative (alt="") and never captioned as a student');
assert(/<source media="\(max-width: 640px\)" srcset="data:image\/gif/.test(hero), 'Hero image is skipped on phones (1-px source ≤ 640 px; text LCP on mobile)');
assert(!/fas fa-|fa-solid/.test(hero), 'Hero contains zero raw Font Awesome tokens');
assert(!/hero-goal-row/.test(hero), 'Hero carries no goal panel (goal discovery lives in the discovery section)');
assert((html.match(/<article class="goal-card/g) || []).length === 8 && /id="goals-title">Not Sure Which Course Is Right for You\?</.test(html), 'Discovery section has eight goal pathways under "Not Sure Which Course Is Right for You?"');
assert(!/5,000\+|4,?517|98\+|4\.3|96%/.test(hero), 'Hero carries none of the superseded counters');

// 2. Check Other Legitimate Website Sections Retain Counts
console.log('\n--- 2. Testing Non-Regression of Other Legit Sections ---');
// Expectations derive from the approved institutional record (data/institutional-facts.json), never from a literal.
const FACTS = require('../lib/build/institutional-facts').getPublicFacts();
const trained = FACTS.students.trained;
assert(new RegExp(`<li data-fact="students.trained.label">${trained.label.replace('+', '\\+')}</li>`).test(html), `Hero fact line carries the approved "${trained.label}" from the facts file`);
assert(!/data-count="/.test(html), 'No animated counters remain on the homepage (brief §11)');
assert(!/\b5,000\+|\b5000\+/.test(html), 'No superseded 5,000+ student figure remains anywhere on the homepage');
assert(!/data-stat="rating"|Average Rating/.test(html), 'No unsupported aggregate rating card on the homepage');

// 3. Check CSS Styling Rules
console.log('\n--- 3. Testing CSS Architecture (styles.css) ---');
assert(css.includes('.hero-stats.hero-usp-strip'), 'styles.css defines .hero-stats.hero-usp-strip');
assert(css.includes('.hero-usp-col .stat-highlight'), 'styles.css styles .stat-highlight with large gradient');
assert(css.includes('var(--grad-teal-green)'), 'stat-highlight uses var(--grad-teal-green)');
assert(css.includes('.hero-usp-col .stat-headline'), 'styles.css styles .stat-headline');
assert(css.includes('.hero-usp-col-2 .stat-headline-prominent'), 'styles.css styles .stat-headline-prominent for Career-Focused');
assert(css.includes('.hero-usp-col .stat-subtext'), 'styles.css styles .stat-subtext');

// 4. Check Mobile Responsive Rules
console.log('\n--- 4. Testing Mobile Responsive Rules (2-column top + 1-column bottom) ---');
assert(css.includes('.hero-usp-col-1') && css.includes('grid-column: 1 / 2'), 'Mobile rule defines 2-column grid placement for Column 1');
assert(css.includes('.hero-usp-col-3') && css.includes('grid-column: 2 / 3'), 'Mobile rule defines 2-column grid placement for Column 3');
assert(css.includes('.hero-usp-col-2') && css.includes('grid-column: 1 / -1'), 'Mobile rule spans Career-Focused (Column 2) across full width row');
assert(css.includes('max-width: 360px'), 'styles.css contains ultra-mobile breakpoint for <= 360px');

// 5. Check Critical CSS in index.html
console.log('\n--- 5. Testing Critical Inline CSS in index.html ---');
assert(html.includes('.hero.home-hero{background:var(--grad-hero)'), 'index.html critical CSS defines the Phase 06.6 .home-hero rules (brand gradient restored)');
assert(html.includes('.home-hero .hero-ctas{flex-direction:column') , 'index.html critical CSS stacks the hero CTAs on small screens');
assert(!html.includes('.hero-stats.hero-usp-strip'), 'index.html critical CSS no longer carries the retired USP strip rules');

// 6. Check Screenshot Evidence
console.log('\n--- 6. Testing Screenshot Evidence Presence ---');
const qaFiles = [
  '01_after_hero_mobile_320px.png',
  '02_after_hero_mobile_360px.png',
  '03_after_hero_mobile_390px.png',
  '04_after_hero_mobile_430px.png',
  '05_after_hero_tablet_768px.png',
  '06_after_hero_desktop_1024px.png',
  '07_after_hero_desktop_1280px.png',
  '08_after_hero_desktop_1440px.png'
];

qaFiles.forEach(f => {
  const filePath = `C:/Users/wasee/.gemini/antigravity/brain/62f07cac-577a-4acd-8fa0-e365dd662777/hero_strip_qa/after/${f}`;
  assert(fs.existsSync(filePath), `Screenshot exists: ${f}`);
});

console.log('\n================================================================');
console.log(`SUMMARY: Total Tests: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
console.log('================================================================\n');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL HERO USP STRIP REDESIGN TESTS PASSED WITH 100% SUCCESS.');
  process.exit(0);
}
