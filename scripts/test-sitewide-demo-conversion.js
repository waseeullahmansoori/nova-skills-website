/**
 * Automated Verification Suite for Nova Skills Global Free Demo & 1:1 Implementation
 * Validates all 20 Phase 18 Requirements and Guarantees Zero Regressions.
 */

const fs = require('fs');
const path = require('path');

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
  }
}

console.log('=== PHASE 18: AUTOMATED COMPONENT & SYSTEM TEST SUITE ===\n');

// Phase 06 (homepage redesign, 2027-01-01): the homepage's primary action is now the Course Finder ("Find My Course"), the
// announcement bar carries one static message and the FAQ was rebuilt from verified facts. Homepage assertions below were
// rewritten to that contract (PHASE_06/06_INFORMATION_ARCHITECTURE.md); assertions for every other page are unchanged.
// 1. Homepage primary CTA is the Course Finder; demo booking stays reachable through the shared course cards
console.log('Test 1: Homepage primary CTA is the Course Finder; demo CTAs live on eligible course cards');
const indexHtml = fs.readFileSync('index.html', 'utf8');
const heroCtaMatch = indexHtml.match(/<a[^>]+id="hero-cta-primary"[^>]*>([\s\S]*?)<\/a>/i);
assert(heroCtaMatch !== null, 'Hero primary CTA exists in index.html');
if (heroCtaMatch) {
  assert(/Find My Course/.test(heroCtaMatch[1]), 'Hero primary CTA text is "Find My Course"');
  assert(/href="\/assessment\.html"/.test(heroCtaMatch[0]) && !heroCtaMatch[0].includes('openDemoModal'), 'Hero primary CTA links to the Course Finder (no demo modal in the hero)');
}
assert(/course-demo-chip[\s\S]{0,400}?openDemoModal\(\{[^}]*sourceCta:\s*'home_featured_card'/.test(indexHtml), 'Homepage course cards open the shared demo booking form with sourceCta home_featured_card');

// 2. Existing counselling access remains functional
console.log('\nTest 2: Existing counselling access remains functional');
const counsellingSection = indexHtml.includes('id="counselling"');
const counsellingForm = indexHtml.includes('id="counselling-form"');
const consultPopupCall = indexHtml.includes('openConsultationPopup') || /openCounsellingModal\(\{sourceCta:'hero_guidance'\}\)/.test(indexHtml); // Phase 06: hero guidance link opens the same modal by its canonical name
assert(counsellingSection, 'Counselling section exists on homepage');
assert(counsellingForm, 'Counselling form exists on homepage');
assert(consultPopupCall, 'Counselling modal callers exist on homepage (openConsultationPopup / openCounsellingModal)');

// 3. Homepage hero fact line (replaces the retired USP strip) reads from the facts file and course data
console.log('\nTest 3: Homepage hero fact line is fact-driven');
const heroFacts = indexHtml.match(/<ul class="hero-facts" id="stats"[\s\S]*?<\/ul>/);
assert(heroFacts !== null, 'Hero fact list exists');
if (heroFacts) {
  const content = heroFacts[0];
  assert(content.includes('class="canonical-courses-exact"') && content.includes('class="canonical-academies-count"') && content.includes('class="canonical-starting-price"'), 'Hero fact line uses canonical catalogue spans');
  assert(content.includes('data-fact="students.trained.label"'), 'Hero fact line takes the student count from the facts file');
  assert(!/02 DAYS|FREE DEMO CLASSES|1:1/.test(content), 'Hero fact line carries no demo-first USP copy');
}

// 4. Course-detail demo CTA uses correct primary course ID
console.log('\nTest 4: Course-detail demo CTA uses correct primary course ID');
const detailHtml = fs.readFileSync('course-detail.html', 'utf8');
assert(detailHtml.includes('id="btn-detail-book-demo"'), 'course-detail.html has #btn-detail-book-demo');
assert(detailHtml.includes('id="detail-demo-box"'), 'course-detail.html has #detail-demo-box');

// Check rendered course static files
const sampleCourse = fs.readFileSync('_rendered_courses/dm-mastery.html', 'utf8');
assert(sampleCourse.includes('btn-detail-book-demo'), '_rendered_courses/dm-mastery.html contains #btn-detail-book-demo');
assert(sampleCourse.includes('dm-mastery'), '_rendered_courses/dm-mastery.html passes dm-mastery ID');

// 5. Academy demo form uses correct academy context
console.log('\nTest 5: Academy demo form uses correct academy context');
const dmAcademy = fs.readFileSync('academies/digital-marketing/index.html', 'utf8');
assert(dmAcademy.includes('academy-demo-strip') || dmAcademy.includes('academy-demo-banner'), 'Academy landing page contains academy-demo-strip / academy-demo-banner');
assert(dmAcademy.includes("openDemoModal({academyId:'digital-marketing'"), 'Academy promo band passes academyId: digital-marketing');
assert(dmAcademy.includes('Explore Your Skills Before You Commit.') || dmAcademy.includes('Experience the Learning Before You Enroll.'), 'Academy promo band has correct headline');
assert(dmAcademy.includes('2 Days Free Demo Classes'), 'Academy promo band has Benefit 1');
assert(/1:1 (?:Live Online Classes|LIVE ONLINE CLASSES)/.test(dmAcademy), 'Academy promo band has Benefit 2');

// 6. Course selector supports eligible programs
console.log('\nTest 6: Course selector supports eligible programs');
const compCode = fs.readFileSync('components.js', 'utf8');
assert(compCode.includes('function populateDemoCourseSelect'), 'populateDemoCourseSelect exists in components.js');
assert(compCode.includes('isCourseDemoEligible'), 'isCourseDemoEligible function exists in components.js');

// 7. Catalogue chip respects eligibility
console.log('\nTest 7: Catalogue chip respects eligibility');
const coursesHtml = fs.readFileSync('courses.html', 'utf8');
assert(coursesHtml.includes('course-demo-chip'), 'courses.html contains course-demo-chip');
assert(coursesHtml.includes('2-Day Free Demo Available'), 'courses.html contains "2-Day Free Demo Available"');

// 8. Existing two-button course footer remains intact
console.log('\nTest 8: Existing course footer layout remains intact');
const coursesJs = fs.readFileSync('courses.js', 'utf8');
assert(coursesJs.includes('course-pricing course-pricing-row'), 'courses.js preserves course-pricing-row');
// Phase 05B moved the card markup into the shared component js/course-card.js (primary CTA renamed "View Course Details →").
const cardJs = fs.readFileSync('js/course-card.js', 'utf8');
assert(cardJs.includes('class="btn btn-primary btn-sm">View Course Details →</a>'), 'shared course card renders the View Course Details primary CTA');
assert(cardJs.includes('class="btn btn-outline btn-sm" onclick="openEnrollmentModal('), 'shared course card renders the Enroll Now button bound to openEnrollmentModal');

// 9. Enrollment form remains separate and functional
console.log('\nTest 9: Enrollment form remains separate and functional');
assert(compCode.includes('function openEnrollmentModal'), 'openEnrollmentModal exists in components.js');
assert(compCode.includes('course-enrollment-modal'), 'course-enrollment-modal markup exists');
assert(compCode.includes('demo-booking-modal'), 'demo-booking-modal markup exists separately');

// 10. Demo form submits correct lead type
console.log('\nTest 10: Demo form submits correct lead type');
// c45bd30 (dedicated 2-day demo form): legacy lead type formName 'free_demo' + standardised taxonomy formType 'demo_booking'
assert(compCode.includes("formName: 'free_demo'"), "submitNovaForm called with formName: 'free_demo' (legacy lead type)");
assert(compCode.includes("formType: 'demo_booking'"), "submitNovaForm called with formType: 'demo_booking' (standard taxonomy)");
assert(compCode.includes("submissionMethod: 'demo_modal'"), "submitNovaForm called with submissionMethod: 'demo_modal'");

// 11. Successful submission does not falsely claim confirmed class
console.log('\nTest 11: Successful submission copy accuracy');
// Success UI is a toast since c45bd30; the toast and the inline success copy must both say "request received, team will contact you"
assert(compCode.includes("title: '🎉 Demo Request Received!'"), 'Demo success toast header is "🎉 Demo Request Received!"');
assert(compCode.includes('Your 2-Day Free Demo request has been received.') && compCode.includes('Our admissions team will contact you to confirm course eligibility, batch availability and the demo schedule.'),
  'Demo success copy mentions admissions contact to confirm eligibility/batch/schedule, not a confirmed seat');
assert(!compCode.includes('Your demo class is confirmed') && !/demo (?:class|seat|session) (?:is|has been) (?:confirmed|booked)/i.test(compCode), 'Does not falsely promise immediate confirmed class');

// 12. Duplicate leads prevented
console.log('\nTest 12: Duplicate lead prevention');
assert(compCode.includes('submitBtn.disabled = true;'), 'Submit button disabled during submission');
assert(compCode.includes("form.dataset.submitting === 'true'"), 'Dataset submitting check prevents double submission');

// 13. Zero PII in analytics
console.log('\nTest 13: Zero PII in analytics');
// Demo analytics now flow through NovaAnalytics (select_course / form_start / generate_lead taxonomy) instead of
// ad-hoc sendGA4Event('demo_…') calls. Collect every demo instrumentation point carrying a 'demo_…' taxonomy value.
const demoGaMatches = [
  ...(compCode.match(/\b(?:trackCourseSelect|attachFormStartListener|trackFormStart|trackEvent)\([^;]*?'demo_[a-z_]+'[^;]*?\)/g) || []),
  ...(compCode.match(/formId === 'demo-booking-form' \? 'demo_[a-z_]+'/g) || []),
  ...(compCode.match(/fId === 'demo-booking-form'[^\n]*\n\s*return 'demo_[a-z_]+'/g) || []),
  ...(compCode.match(/formType: 'demo_[a-z_]+'/g) || [])
];
assert(demoGaMatches.length >= 4, `At least 4 demo analytics instrumentation points dispatched via NovaAnalytics taxonomy (found ${demoGaMatches.length})`);
assert(/'demo_form_select'/.test(compCode) && /attachFormStartListener\([^;]*'demo_booking'/.test(compCode), 'Demo form emits select_course (demo_form_select) and form_start (demo_booking) events');
demoGaMatches.forEach(call => {
  const hasUserPii = /\b(user_name|full_name|user_phone|user_email)\b/.test(call) || /(?<![a-zA-Z_])(email|phone|mobile):/.test(call);
  assert(!hasUserPii, `No PII dispatched in event: ${call.slice(0, 45).replace(/\s+/g, ' ')}...`);
});

// 14. Announcement bar: one static message whose action is the Course Finder
console.log('\nTest 14: Announcement bar carries one static message');
assert((indexHtml.match(/class="announcement-slide/g) || []).length === 1, 'index.html has exactly one announcement slide');
assert(/announcement-cta">Find My Course/.test(indexHtml), 'Announcement action is "Find My Course"');
assert(!/data-index="1"/.test(compCode.slice(compCode.indexOf('function buildAnnouncementBarHTML'), compCode.indexOf('function buildNavLinksHTML'))), 'components.js header emits a single slide');

// 15. FAQs are accurate
console.log('\nTest 15: FAQs are accurate');
assert(indexHtml.includes('Is there a free demo class?'), 'FAQ: free demo question present in index.html');
{ const CD = require('../js/course-data.js'); const pub = CD.getPublishedCourses(); const expectedDemo = pub.filter(c => CD.isCourseDemoEligible(c)).length; const expectedPlacement = pub.filter(c => c.placementSupport).length;
  assert(new RegExp(`canonical-demo-count">${expectedDemo}</span> of <span class="canonical-courses-exact">${pub.length}<`).test(indexHtml), `FAQ: demo answer states the eligible-course count from course data (${expectedDemo} of ${pub.length})`);
  assert(new RegExp(`canonical-placement-count">${expectedPlacement}</span>`).test(indexHtml), `Placement count on the homepage matches course data (${expectedPlacement})`); }
assert(indexHtml.includes('A demo request does not reserve a seat or confirm admission.'), 'FAQ: demo is distinguished from admission');
assert(indexHtml.includes('Are classes online or in a classroom, and where?'), 'FAQ: delivery-mode question present in index.html');

// 16. Footer & contact links work
console.log('\nTest 16: Footer & contact links work');
assert(compCode.includes('Book a Free Demo'), 'Footer Quick Links in components.js has "Book a Free Demo"');
assert(indexHtml.includes('Book a Free Demo'), 'Footer Quick Links in index.html has "Book a Free Demo"');

// 17. No duplicated modal
console.log('\nTest 17: No duplicated modal containers');
assert(compCode.includes("if (document.getElementById('demo-booking-modal')) return;"), 'injectDemoModalHTML guards against duplicate injection');
assert(compCode.includes("if (document.getElementById('course-enrollment-modal')) return;"), 'injectEnrollmentModalHTML guards against duplicate injection');

// 18. No widget overlap
console.log('\nTest 18: Floating widget suppression during modal');
assert(compCode.includes("document.body.classList.add('modal-open-hide-widgets')"), 'modal-open-hide-widgets added when demo modal opens');
assert(compCode.includes("document.body.classList.remove('modal-open-hide-widgets')"), 'modal-open-hide-widgets removed when demo modal closes');

// 19. No broken icon tokens
console.log('\nTest 19: No raw FontAwesome token leakage');
const rawFaRegex = /fas fa-[a-z0-9-]+/i;
assert(!rawFaRegex.test(indexHtml), 'Zero raw FA tokens in index.html');
assert(!rawFaRegex.test(coursesHtml), 'Zero raw FA tokens in courses.html');
assert(!rawFaRegex.test(dmAcademy), 'Zero raw FA tokens in digital marketing academy');

// 20. No horizontal overflow
console.log('\nTest 20: No horizontal overflow CSS constraints');
const stylesCss = fs.readFileSync('styles.css', 'utf8');
assert(stylesCss.includes('overflow-x: hidden') || stylesCss.includes('overflow-x:hidden'), 'overflow-x: hidden enforced in CSS');
assert(stylesCss.includes('.demo-modal-dialog'), '.demo-modal-dialog CSS rules exist');
assert(stylesCss.includes('.academy-demo-strip'), '.academy-demo-strip CSS rules exist');

console.log(`\n========================================`);
console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
console.log(`========================================`);

if (passedTests === totalTests) {
  console.log('🎉 ALL 20 PHASE 18 REQUIREMENTS VERIFIED SUCCESSFULLY!');
  process.exit(0);
} else {
  console.error('❌ SOME TESTS FAILED.');
  process.exit(1);
}
