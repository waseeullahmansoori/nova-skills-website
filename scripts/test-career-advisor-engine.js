#!/usr/bin/env node
'use strict';
/**
 * Career Advisor engine tests (Phase 04B): 50 named synthetic learner profiles + boundary and failure cases.
 * Every test asserts on the recommendation content; a returned object alone never passes.
 * Set ADVISOR_REPORT_DIR to also write 08_SYNTHETIC_PROFILE_TEST_RESULTS.csv there.
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'js', 'advisor-index.js'), 'utf8');
const INDEX = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const E = require(path.join(ROOT, 'js', 'career-advisor-engine.js'));
const canon = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'courses.json'), 'utf8')).courses;
const byId = Object.fromEntries(INDEX.courses.map(c => [c.id, c]));

const results = [];
let pass = 0, fail = 0;
function test(id, name, profile, check) {
  let r, note = '';
  try {
    r = E.recommend(profile, INDEX);
    check(r);
    pass++;
    results.push({ id, name, status: 'PASS', profile, r });
  } catch (e) {
    fail++;
    note = e.message;
    results.push({ id, name, status: 'FAIL', profile, r, note });
    console.error(`✖ ${id} ${name}: ${e.message}`);
  }
}
const ids = r => r.options.map(o => o.courseId);
const feesOk = (r, max) => r.options.forEach(o => assert.ok(o.fee <= max, `${o.courseId} fee ${o.fee} > ${max}`));
const noDup = r => assert.strictEqual(new Set(ids(r)).size, r.options.length, 'duplicate option');
const kidsOnly = (r, yes) => r.options.forEach(o => assert.strictEqual(o.forChildren, yes, `${o.courseId} forChildren`));
const noLabel = (r, label) => r.options.forEach(o => assert.notStrictEqual(o.label, label, `${o.courseId} labelled ${label}`));
const hasConfirm = (o, code) => o.confirmations.some(c => c.code === code);
const laptop = (goal, interests, budget, extra) => Object.assign({ goal, interests, budget: { band: budget }, device: 'laptop', mode: 'either', experience: 'complete_beginner' }, extra || {});

/* ---------------- 50 named profiles ---------------- */
test('01', 'Raipur 12th-pass beginner', { goal: 'get_job', interests: ['digital_marketing'], background: 'school_12', experience: 'complete_beginner', budget: { band: '10k_20k' }, device: 'laptop', mode: 'online', city: 'Raipur' }, r => {
  assert.ok(r.options.length >= 1 && r.options.length <= 3); feesOk(r, 20000); noDup(r);
  assert.ok(r.options[0].reasons.some(x => x.code === 'INTEREST_PRIMARY'), 'best fit must match the stated interest');
  assert.ok(r.options[0].beginnerSuitability === 'complete_beginner', 'beginner must get a beginner-suitable best fit');
  assert.ok(r.options.every(o => o.modes.includes('online-live')), 'online learner from Raipur gets online courses');
});
test('02', 'Jagdalpur undecided learner', { goal: 'explore_options', interests: ['undecided'], experience: 'unsure', budget: { band: 'guidance' }, device: 'not_sure', mode: 'either', city: 'Jagdalpur' }, r => {
  assert.strictEqual(r.mode, 'discovery'); assert.ok(r.discovery && r.discovery.clusters.length >= 4, 'discovery clusters');
  r.discovery.clusters.forEach(c => assert.strictEqual(c.starter.beginnerSuitability, 'complete_beginner', `${c.interest} starter must be beginner-friendly`));
  noLabel(r, 'STRONG_FIT');
});
test('03', 'Graduate seeking employment', laptop('get_job', ['data_analytics'], '20k_30k', { background: 'graduate', experience: 'basic_knowledge', learningPreference: 'job_ready_programme' }), r => {
  assert.ok(r.options.length >= 1); feesOk(r, 30000);
  assert.ok(r.options[0].reasons.some(x => x.code === 'GOAL_PRIMARY'), 'job goal matched');
  assert.ok(['biz-productivity', 'office-pro', 'microsoft-excel'].includes(r.options[0].courseId), `expected a data/MIS course, got ${r.options[0].courseId}`);
});
test('04', 'College student seeking freelancing', laptop('start_freelancing', ['graphic_design'], '5k_10k', { audience: 'college_student' }), r => {
  assert.ok(r.options.length >= 2); feesOk(r, 10000);
  assert.ok(r.options.every(o => !o.cautions.some(c => c.code === 'EXISTING_SKILL_NEEDED') || o.label !== 'STRONG_FIT'), 'skill-dependent course cannot be a Strong Fit for a beginner');
  assert.ok(ids(r).some(id => byId[id].int[0] === 'graphic_design'));
});
test('05', 'Homemaker exploring work from home', { goal: 'work_from_home', interests: ['office_administration'], experience: 'basic_knowledge', budget: { band: 'under_5k' }, device: 'laptop', mode: 'online', audience: 'homemaker' }, r => {
  assert.ok(r.options.length >= 1); feesOk(r, 4999);
  assert.ok(byId[r.options[0].courseId].int.includes('office_administration'), 'interest respected over goal-only matches');
  assert.ok(r.options.every(o => o.modes.includes('online-live')));
});
test('06', 'Working professional', laptop('upgrade_skills', ['artificial_intelligence'], '5k_10k', { audience: 'working_professional', experience: 'basic_knowledge', time: 'under_5' }), r => {
  assert.ok(r.options.length >= 1); feesOk(r, 10000);
  // every course averages >= 8 guided hours a week, so the engine must surface the time mismatch instead of hiding it
  r.options.forEach(o => assert.ok(o.reasons.some(x => x.code === 'TIME_HEAVY' || x.code === 'TIME_TIGHT'), `${o.courseId} must flag the weekly-hours mismatch for an under-5h learner`));
  noLabel(r, 'STRONG_FIT'); // a heavy time mismatch is a visible caution, so no Strong Fit
});
test('07', 'Small business owner', laptop('grow_business', ['digital_marketing'], '10k_20k', { audience: 'business_owner', experience: 'basic_knowledge' }), r => {
  assert.ok(r.options.length >= 1); feesOk(r, 20000);
  assert.ok(r.options[0].reasons.some(x => /GOAL_/.test(x.code)));
  assert.ok(!r.options[0].forChildren);
});
test('08', 'Career switcher', laptop('change_career', ['web_development'], '30k_50k', { experience: 'basic_knowledge', learningPreference: 'job_ready_programme', time: '10_20' }), r => {
  assert.ok(r.options.length >= 2); feesOk(r, 50000);
  assert.ok(['fullstack-foundation', 'ai-assisted-full-stack-web-development', 'javascript-cert', 'react-cert', 'html-css'].includes(r.options[0].courseId));
  r.options.filter(o => o.courseId === 'ai-assisted-full-stack-web-development').forEach(o => assert.ok(o.confirmations.some(c => c.code === 'prerequisite'), 'prerequisite course carries a prerequisite confirmation for a basic learner (independent enrolment policy: advice, not a block)'));
});
test('09', 'Social media creator', { goal: 'become_creator', interests: ['youtube_content'], experience: 'complete_beginner', budget: { band: '5k_10k' }, device: 'smartphone', mode: 'online' }, r => {
  assert.ok(r.options.length >= 1); feesOk(r, 10000);
  r.options.forEach(o => assert.notStrictEqual(o.device.mobile, 0, `${o.courseId} needs a computer but learner has a phone`));
  assert.ok(r.options[0].label !== 'NEEDS_CONFIRMATION' || r.options.some(o => o.label === 'STRONG_FIT'), 'a confirmed option should be present');
});
test('10', 'AI learner avoiding coding', laptop('learn_ai_automation', ['business_automation'], '10k_20k', { coding: 'avoid', experience: 'basic_knowledge' }), r => {
  assert.ok(r.options.length >= 1); r.options.forEach(o => assert.notStrictEqual(o.codingRequirement, 'core', `${o.courseId} is coding-core`));
  feesOk(r, 20000);
});
test('11', 'Graphic design beginner', laptop('creative_skills', ['graphic_design'], '5k_10k'), r => {
  assert.ok(r.options.length >= 1); assert.strictEqual(byId[r.options[0].courseId].int[0], 'graphic_design'); assert.strictEqual(r.options[0].beginnerSuitability, 'complete_beginner');
});
test('12', 'Video editing beginner', laptop('creative_skills', ['video_editing'], '5k_10k', { learningPreference: 'short_course' }), r => {
  assert.ok(r.options.length >= 1); assert.ok(byId[r.options[0].courseId].int.includes('video_editing')); feesOk(r, 10000);
  assert.ok(r.options.every(o => o.cautions.every(c => c.code !== 'HIGH_SPEC_DEVICE') || hasConfirm(o, 'device')), 'high-spec video courses must carry a device confirmation');
});
test('13', 'Mobile-only learner', { goal: 'upgrade_skills', interests: ['communication'], experience: 'basic_knowledge', budget: { band: '5k_10k' }, device: 'smartphone', mode: 'online' }, r => {
  assert.ok(r.options.length >= 1);
  r.options.forEach(o => assert.notStrictEqual(o.device.mobile, 0, `${o.courseId} incompatible with phone`));
  assert.ok(r.options.some(o => o.device.mobile === 1), 'spoken-english-pro is smartphone-compatible and should appear');
  r.options.filter(o => o.device.mobile === null).forEach(o => assert.ok(hasConfirm(o, 'device'), `${o.courseId} unknown device must be flagged`));
});
test('14', 'Laptop user', laptop('get_job', ['ui_ux_design'], '20k_30k'), r => {
  assert.ok(r.options.length >= 1); r.options.forEach(o => assert.ok(o.constraints.find(c => c.code === 'device').status !== 'INCOMPATIBLE'));
});
test('15', 'Desktop user', { goal: 'get_job', interests: ['3d_visualisation'], experience: 'basic_knowledge', budget: { band: '30k_50k' }, device: 'desktop', mode: 'either' }, r => {
  assert.ok(r.options.length >= 1); feesOk(r, 50000);
  r.options.filter(o => ['workstation', 'performance_computer'].includes(o.device.minimum)).forEach(o => assert.ok(hasConfirm(o, 'device'), `${o.courseId}: workstation course must ask to check specs`));
});
test('16', 'Learner with no device', { goal: 'get_job', interests: ['digital_marketing'], experience: 'complete_beginner', budget: { band: '10k_20k' }, device: 'planning_to_buy', mode: 'online' }, r => {
  assert.ok(r.options.length >= 1);
  r.options.forEach(o => { const d = o.constraints.find(c => c.code === 'device'); assert.ok(d.status !== 'INCOMPATIBLE'); if (['workstation', 'performance_computer'].includes(o.device.minimum)) assert.strictEqual(d.status, 'NEEDS_CONFIRMATION'); });
});
test('17', 'Hindi instruction required', laptop('get_job', ['digital_marketing'], '10k_20k', { language: 'hindi' }), r => {
  assert.ok(r.options.length >= 1); assert.ok(r.softConfirmations.includes('language'));
  r.options.forEach(o => assert.ok(hasConfirm(o, 'language'), `${o.courseId} must flag language as unconfirmed`));
  assert.ok(r.options.some(o => o.label === 'STRONG_FIT'), 'language (no data for any course) must not block a Strong Fit on its own');
});
test('18', 'English instruction required', laptop('get_job', ['digital_marketing'], '10k_20k', { language: 'english' }), r => {
  r.options.forEach(o => assert.ok(hasConfirm(o, 'language')));
  const hi = E.recommend(laptop('get_job', ['digital_marketing'], '10k_20k', { language: 'hindi' }), INDEX);
  assert.deepStrictEqual(ids(r), ids(hi), 'language choice must not change ranking (no course data exists)');
});
test('19', 'Evening classes required', laptop('upgrade_skills', ['office_administration'], '5k_10k', { schedule: 'weekday' }), r => {
  assert.ok(r.options.length >= 1); r.options.forEach(o => assert.ok(hasConfirm(o, 'schedule'), 'schedule unpublished must be a confirmation'));
});
test('20', 'Weekend classes required', laptop('upgrade_skills', ['office_administration'], '5k_10k', { schedule: 'weekend' }), r => {
  assert.ok(r.options.length >= 1); assert.ok(r.softConfirmations.includes('schedule'));
  r.options.forEach(o => { const c = o.confirmations.find(x => x.code === 'schedule'); assert.ok(c && c.params.wanted === 'weekend'); assert.ok(!o.constraints.some(x => x.code === 'schedule' && x.status === 'INCOMPATIBLE'), 'weekend must never be INCOMPATIBLE without data'); });
});
test('21', 'Online-only learner', laptop('get_job', ['web_development'], '10k_20k', { mode: 'online' }), r => {
  assert.ok(r.options.length >= 1); r.options.forEach(o => assert.ok(o.modes.includes('online-live')));
});
test('22', 'Siddharth Nagar classroom learner', { goal: 'get_job', interests: ['digital_marketing'], experience: 'complete_beginner', budget: { band: '20k_30k' }, device: 'laptop', mode: 'classroom', city: 'Siddharth Nagar' }, r => {
  assert.ok(r.options.length >= 1, 'classroom courses exist for digital marketing');
  r.options.forEach(o => assert.ok(o.modes.includes('classroom'), `${o.courseId} is not offered in the classroom`));
  assert.ok(r.options[0].reasons.some(x => x.code === 'CLASSROOM_AVAILABLE'));
});
test('23', 'Student requesting offline Raipur training', { goal: 'start_freelancing', interests: ['graphic_design'], mode: 'classroom', city: 'Raipur', budget: { band: 'flexible' }, device: 'laptop' }, r => {
  assert.strictEqual(r.mode, 'no_match'); assert.strictEqual(r.options.length, 0);
  assert.ok(r.recovery.blockedBy.location === r.evaluated, 'every course blocked by location');
  assert.ok(r.recovery.suggestions.some(s => s.code === 'TRY_ONLINE'), 'must suggest online instead of inventing a Raipur classroom');
  assert.ok(!r.recovery.suggestions.some(s => s.code === 'RAISE_BUDGET'));
});
test('24', 'No confirmed budget', { goal: 'get_job', interests: ['digital_marketing'], experience: 'complete_beginner', device: 'laptop', mode: 'online' }, r => {
  assert.strictEqual(r.profile.budget.kind, 'unanswered'); assert.ok(r.options.length >= 1);
  noLabel(r, 'STRONG_FIT'); // unanswered budget is not "yes"
  assert.ok(r.options[0].constraints.find(c => c.code === 'budget').params.reason === 'BUDGET_UNANSWERED');
});
test('25', 'Budget below ₹5,000', laptop('start_freelancing', ['digital_marketing'], 'under_5k'), r => {
  assert.ok(r.options.length >= 1); feesOk(r, 4999); assert.deepStrictEqual(r.aboveBudget, [], 'above-budget hidden unless requested');
});
test('26', 'Budget exactly ₹5,000', laptop('upgrade_skills', ['graphic_design'], 'custom', { budget: { band: 'custom', max: 5000 } }), r => {
  feesOk(r, 5000); assert.ok(ids(r).includes('canva-pro'), 'canva-pro at 4,900 is within exactly 5,000');
  const rows = E.evaluateAll(r.profile, INDEX); assert.ok(rows.find(x => x.course.id === 'adobe-photoshop').blockers.includes('budget'), '5,900 course is blocked at a 5,000 cap');
});
test('27', 'Budget exactly ₹10,000', laptop('get_job', ['seo_search'], 'custom', { budget: { band: 'custom', max: 10000 } }), r => {
  feesOk(r, 10000); assert.ok(ids(r).includes('seo-geo'), 'seo-geo at 9,900 fits exactly 10,000');
});
test('28', 'Budget exactly ₹20,000', laptop('get_job', ['digital_marketing'], 'custom', { budget: { band: 'custom', max: 20000 } }), r => {
  feesOk(r, 20000); assert.ok(ids(r).includes('dm-professional'), 'dm-professional at 19,900 fits exactly 20,000');
  const rows = E.evaluateAll(r.profile, INDEX); assert.ok(rows.find(x => x.course.id === 'dm-mastery').blockers.includes('budget'), 'dm-mastery above 20,000 is blocked');
});
test('29', 'Budget below all compatible courses', { goal: 'get_job', interests: ['3d_visualisation'], experience: 'complete_beginner', budget: { band: 'custom', max: 2000 }, device: 'laptop', mode: 'either' }, r => {
  assert.strictEqual(r.mode, 'no_match'); assert.strictEqual(r.options.length, 0);
  const rb = r.recovery.suggestions.find(s => s.code === 'RAISE_BUDGET'); assert.ok(rb, 'must explain the budget constraint'); assert.strictEqual(rb.cheapestBlocked, 2900, 'cheapest course is ₹2,900');
  assert.deepStrictEqual(r.aboveBudget, [], 'no above-budget course is shown without an explicit request');
  const r2 = E.recommend({ goal: 'get_job', interests: ['3d_visualisation'], experience: 'complete_beginner', budget: { band: 'custom', max: 2000 }, device: 'laptop', mode: 'either', includeAboveBudget: true }, INDEX);
  assert.ok(r2.aboveBudget.length >= 1 && r2.aboveBudget.every(o => o.slot === 'ABOVE_BUDGET' && o.overBudgetBy > 0), 'on request, above-budget options are labelled as such');
});
test('30', 'Flexible budget', laptop('get_job', ['artificial_intelligence'], 'flexible', { experience: 'basic_knowledge' }), r => {
  assert.strictEqual(r.profile.budget.kind, 'flexible'); assert.ok(r.options.length >= 1);
  assert.ok(r.options.every(o => o.breakdown.value === 2), 'flexible budget gives neutral value points (expense is not rewarded)');
});
test('31', 'Single software skill requirement', laptop('workplace_productivity', ['office_administration'], '5k_10k', { learningPreference: 'single_tool', experience: 'basic_knowledge' }), r => {
  assert.ok(r.options.length >= 1); assert.strictEqual(r.options[0].learningType, 'single_tool', `expected a single-tool course, got ${r.options[0].courseId}`);
});
test('32', 'Digital marketing comparison', laptop('get_job', ['digital_marketing'], '30k_50k', { learningPreference: 'job_ready_programme' }), r => {
  assert.ok(r.options.length >= 2); const cmp = E.compare(ids(r), INDEX); assert.strictEqual(cmp.length, r.options.length); assert.ok(cmp.every(c => typeof c.fee === 'number' && c.duration));
  assert.ok(ids(r).includes('dm-mastery') || ids(r).includes('dm-professional'));
});
test('33', 'Business automation interest', laptop('grow_business', ['business_automation'], '10k_20k', { experience: 'basic_knowledge' }), r => {
  assert.ok(r.options.length >= 1); assert.ok(byId[r.options[0].courseId].int.includes('business_automation'));
});
test('34', 'Office administration interest', laptop('get_job', ['office_administration'], '10k_20k'), r => {
  assert.ok(r.options.length >= 1); assert.strictEqual(byId[r.options[0].courseId].a, 'office');
});
test('35', 'Accounting interest', laptop('get_job', ['accounting'], '5k_10k'), r => {
  assert.ok(r.options.length >= 1); assert.strictEqual(r.options[0].courseId, 'tally-gst'); assert.strictEqual(r.options[0].label, 'STRONG_FIT');
});
test('36', 'Communication skills interest', laptop('upgrade_skills', ['communication'], '5k_10k', { experience: 'basic_knowledge' }), r => {
  assert.ok(r.options.length >= 1); assert.strictEqual(byId[r.options[0].courseId].int[0], 'communication', 'best fit must be a communication course (any academy)');
});
test('37', 'Advanced learner', laptop('upgrade_skills', ['web_development'], 'above_50k', { experience: 'experienced', hasSkill: 'yes', learningPreference: 'job_ready_programme' }), r => {
  assert.ok(r.options.length >= 1);
  const rows = E.evaluateAll(r.profile, INDEX); const adv = rows.find(x => x.course.id === 'ai-assisted-full-stack-web-development');
  assert.ok(adv.eligible, 'experienced learner is eligible for the prerequisite-bound advanced course');
  assert.strictEqual(adv.constraints.find(c => c.code === 'prerequisite').status, 'NEEDS_CONFIRMATION', 'prerequisite knowledge still needs confirmation');
  const beg = E.evaluateAll(E.normaliseProfile(laptop('upgrade_skills', ['web_development'], 'above_50k'), INDEX), INDEX).find(x => x.course.id === 'ai-assisted-full-stack-web-development'); assert.ok(beg.eligible && beg.label === 'NEEDS_CONFIRMATION', 'a learner with no stated experience may still enrol (independent enrolment policy) but the course is only Needs Confirmation, never a fit label');
  assert.ok(r.options.some(o => o.learningType === 'professional' || o.learningType === 'career_programme' || o.learningType === 'advanced_specialisation'), 'advanced learner wanting a programme gets a programme-level option');
});
test('38', 'Complete beginner', laptop('get_job', ['programming'], '10k_20k', { experience: 'complete_beginner' }), r => {
  assert.ok(r.options.length >= 1); assert.strictEqual(r.options[0].beginnerSuitability, 'complete_beginner');
  r.options.filter(o => ['ai-assisted-full-stack-web-development', 'rest-apis'].includes(o.courseId)).forEach(o => assert.strictEqual(o.label, 'NEEDS_CONFIRMATION', 'prerequisite-bound courses are never a Strong Fit for a complete beginner'));
  assert.ok(!['ai-assisted-full-stack-web-development', 'rest-apis'].includes(r.options[0].courseId), 'a complete beginner is not sent to a prerequisite-bound course first');
});
test('39', 'No coding preference', laptop('get_job', ['data_analytics'], '10k_20k', { coding: 'avoid', experience: 'basic_knowledge' }), r => {
  assert.ok(r.options.length >= 1); r.options.forEach(o => assert.notStrictEqual(o.codingRequirement, 'core'));
  r.options.filter(o => o.codingRequirement === 'light').forEach(o => assert.ok(hasConfirm(o, 'coding'), `${o.courseId} light coding must be flagged`));
});
test('40', 'All unsure answers', { goal: 'explore_options', interests: ['undecided'], experience: 'unsure', budget: { band: 'guidance' }, device: 'not_sure', mode: 'either', time: 'unsure', learningPreference: 'unsure', hasSkill: 'unsure' }, r => {
  assert.strictEqual(r.mode, 'discovery'); noLabel(r, 'STRONG_FIT'); assert.ok(r.discovery.totalEligible > 50);
});
test('41', 'Contradictory preferences', { goal: 'learn_for_kids', interests: ['accounting', 'kids_coding'], experience: 'experienced', budget: { band: 'under_5k' }, device: 'smartphone', mode: 'classroom', coding: 'avoid', city: 'Siddharth Nagar' }, r => {
  kidsOnly(r, true); feesOk(r, 4999); r.options.forEach(o => assert.ok(o.modes.includes('classroom') && o.codingRequirement !== 'core'));
});
test('42', 'Changed previous answers', laptop('get_job', ['digital_marketing'], '30k_50k'), r => {
  const r2 = E.recommend(laptop('get_job', ['digital_marketing'], 'under_5k'), INDEX);
  assert.notDeepStrictEqual(ids(r), ids(r2), 'changing the budget must change the result'); feesOk(r2, 4999); feesOk(r, 50000);
});
test('43', 'Missing qualification', laptop('get_job', ['digital_marketing'], '10k_20k', { background: 'prefer_not_to_say' }), r => {
  const r2 = E.recommend(laptop('get_job', ['digital_marketing'], '10k_20k', { background: null }), INDEX);
  assert.deepStrictEqual(ids(r), ids(r2), 'declining to state a qualification must not change the recommendation');
});
test('44', 'Missing language data', laptop('get_job', ['digital_marketing'], '10k_20k', { language: 'either' }), r => {
  r.options.forEach(o => { const c = o.confirmations.find(x => x.code === 'language'); assert.ok(c && c.params.reason === 'LANGUAGE_UNPUBLISHED'); });
});
test('45', 'Unknown total pricing', laptop('get_job', ['digital_marketing'], '10k_20k'), r => {
  const text = JSON.stringify(r); assert.ok(!/totalPayable|emiAmount|noCostEmi|gstIncluded/i.test(text), 'engine must not emit totals, GST or EMI figures');
  assert.ok(r.options.every(o => typeof o.fee === 'number' && o.fee === canon.find(c => c.id === o.courseId).pricing.currentPrice), 'fee equals canonical listed fee');
});
test('46', 'Expired course record', laptop('get_job', ['digital_marketing'], '10k_20k'), r => {
  const idx2 = JSON.parse(JSON.stringify(INDEX)); idx2.courses.find(c => c.id === r.options[0].courseId).inactive = 1;
  const r2 = E.recommend(laptop('get_job', ['digital_marketing'], '10k_20k'), idx2);
  assert.ok(!ids(r2).includes(r.options[0].courseId), 'inactive course must disappear'); assert.strictEqual(r2.evaluated, INDEX.courses.length - 1);
});
test('47', 'Similar course tie', laptop('start_freelancing', ['freelancing_skills'], '5k_10k', { experience: 'basic_knowledge', hasSkill: 'yes' }), r => {
  const rows = E.evaluateAll(r.profile, INDEX).filter(x => x.eligible);
  for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i]; if (a.rank === b.rank) assert.ok(a.course.fee < b.course.fee || (a.course.fee === b.course.fee && a.course.id < b.course.id), `tie between ${a.course.id} and ${b.course.id} must break by lower fee then id`); }
  assert.ok(ids(r).includes('fiverr-success') || ids(r).includes('upwork-success'));
});
test('48', 'Incomplete course information', { goal: 'upgrade_skills', interests: ['communication'], experience: 'complete_beginner', budget: { band: 'under_5k' }, device: 'smartphone', mode: 'online' }, r => {
  const sec = r.options.find(o => o.courseId === 'spoken-english-cert'); assert.ok(sec, 'spoken-english-cert should appear');
  assert.strictEqual(sec.device.mobile, null); assert.strictEqual(sec.label, 'NEEDS_CONFIRMATION', 'unknown device data must block a confirmed label'); assert.ok(sec.evidence.unknownFields > 0);
});
test('49', 'Existing experienced freelancer', laptop('grow_business', ['freelancing_skills', 'business_operations'], '10k_20k', { experience: 'experienced', hasSkill: 'yes', audience: 'freelancer' }), r => {
  assert.ok(r.options.length >= 1); assert.ok(ids(r).includes('agency-building') || ids(r).includes('freelancing-client-acquisition-professional'));
  r.options.forEach(o => assert.ok(!o.constraints.some(c => c.code === 'existing_skill' && c.status !== 'COMPATIBLE'), 'skill confirmed'));
});
test('50', 'Parent comparing courses for a student', { goal: 'learn_for_kids', interests: ['kids_coding'], budget: { band: '10k_20k' }, device: 'laptop', mode: 'online', audience: 'child' }, r => {
  kidsOnly(r, true); feesOk(r, 20000); assert.ok(r.options.length >= 2);
  r.options.forEach(o => assert.ok(hasConfirm(o, 'age'), `${o.courseId}: age suitability must be a confirmation, never asserted`));
  assert.ok(r.options.every(o => o.reasons.every(x => !/career|salary/i.test(x.code))));
  const cmp = E.compare(ids(r).concat(['kids-mastery', 'kids-mastery']), INDEX); assert.ok(cmp.length <= 3 && new Set(cmp.map(c => c.courseId)).size === cmp.length, 'compare caps at 3 unique');
});

/* ---------------- boundary and failure cases ---------------- */
test('E01', 'Empty answers', {}, r => { assert.strictEqual(r.profile.goal, null); assert.strictEqual(r.profile.budget.kind, 'unanswered'); assert.ok(r.evaluated === INDEX.courses.length); noLabel(r, 'STRONG_FIT'); assert.ok(r.mode === 'discovery'); });
test('E02', 'Invalid inputs', { goal: 42, interests: 'graphic_design', experience: 'ninja', budget: { band: 'lakhs' }, device: 'typewriter', mode: 'astral' }, r => { assert.strictEqual(r.profile.experience, null); assert.strictEqual(r.profile.device, null); assert.strictEqual(r.profile.mode, null); assert.strictEqual(r.profile.budget.kind, 'unanswered'); assert.ok(r.profile.budget.invalid); assert.deepStrictEqual(r.profile.interests, []); });
test('E03', 'Duplicate courses never returned', laptop('get_job', ['digital_marketing', 'seo_search', 'paid_ads'], '30k_50k'), r => { noDup(r); r.aboveBudget.forEach(o => assert.ok(!ids(r).includes(o.courseId))); });
test('E04', 'Missing records', laptop('get_job', ['digital_marketing'], '10k_20k'), () => { assert.throws(() => E.recommend({}, null), /index not loaded/i); assert.throws(() => E.recommend({}, {}), /index not loaded/i); });
test('E05', 'Extreme budget values', laptop('get_job', ['digital_marketing'], 'custom', { budget: { band: 'custom', max: 1e12 } }), r => {
  assert.ok(r.options.length >= 1); const neg = E.recommend(laptop('get_job', ['digital_marketing'], 'custom', { budget: { band: 'custom', max: -5 } }), INDEX); assert.strictEqual(neg.profile.budget.kind, 'unanswered'); assert.ok(neg.profile.budget.invalid);
  const zero = E.recommend(laptop('get_job', ['digital_marketing'], 'custom', { budget: { band: 'custom', max: 0 } }), INDEX); assert.strictEqual(zero.profile.budget.kind, 'unanswered');
  const nan = E.recommend(laptop('get_job', ['digital_marketing'], 'custom', { budget: { band: 'custom', max: 'abc' } }), INDEX); assert.strictEqual(nan.profile.budget.kind, 'unanswered');
});
test('E06', 'Repeated identical inputs are deterministic', laptop('get_job', ['digital_marketing'], '10k_20k', { time: '5_10' }), r => {
  for (let i = 0; i < 5; i++) assert.deepStrictEqual(JSON.stringify(E.recommend(laptop('get_job', ['digital_marketing'], '10k_20k', { time: '5_10' }), INDEX)), JSON.stringify(r));
});
test('E07', 'Changed data version is reported', laptop('get_job', ['digital_marketing'], '10k_20k'), r => { assert.strictEqual(r.indexVersion, INDEX.v); assert.strictEqual(r.dataVersion, INDEX.data); assert.ok(r.engineVersion); const idx2 = Object.assign({}, INDEX, { v: 'other' }); assert.strictEqual(E.recommend({}, idx2).indexVersion, 'other'); });
test('E08', 'Unknown device compatibility', { goal: 'learn_ai_automation', interests: ['artificial_intelligence'], experience: 'basic_knowledge', budget: { band: '5k_10k' }, device: 'smartphone', mode: 'online' }, r => {
  const rows = E.evaluateAll(r.profile, INDEX); const unknown = rows.filter(x => x.course.mob === null && x.eligible);
  unknown.forEach(x => assert.strictEqual(x.constraints.find(c => c.code === 'device').status, 'NEEDS_CONFIRMATION'));
  rows.filter(x => x.course.mob === 0).forEach(x => assert.ok(x.blockers.includes('device'), `${x.course.id} needs a computer and must be INCOMPATIBLE`));
});
test('E09', 'No suitable results is honest', { goal: 'get_job', interests: ['3d_visualisation'], experience: 'complete_beginner', budget: { band: 'under_5k' }, device: 'smartphone', mode: 'classroom', city: 'Siddharth Nagar', coding: 'avoid' }, r => {
  assert.ok(r.mode === 'no_match' || r.mode === 'nearest'); assert.ok(r.recovery); assert.ok(r.recovery.suggestions.some(s => s.code === 'TALK_TO_COUNSELLOR') && r.recovery.suggestions.some(s => s.code === 'BROWSE_CATALOGUE'));
  assert.ok(r.options.every(o => o.slot.indexOf('NEAREST') === 0), 'weak options must not be called Best Fit');
});
test('E10', 'Network failure / AI unavailable: engine is synchronous and offline', laptop('get_job', ['digital_marketing'], '10k_20k'), r => {
  const code = fs.readFileSync(path.join(ROOT, 'js', 'career-advisor-engine.js'), 'utf8'); assert.ok(!/fetch\(|XMLHttpRequest|navigator\.|setTimeout|Math\.random|Date\.now/.test(code), 'engine must not use network, timers or randomness'); assert.ok(r.options.length >= 1);
});
test('E11', 'Above-budget shown only on request', laptop('get_job', ['digital_marketing'], 'under_5k'), r => {
  assert.deepStrictEqual(r.aboveBudget, []); const r2 = E.recommend(laptop('get_job', ['digital_marketing'], 'under_5k', { includeAboveBudget: true }), INDEX);
  assert.ok(r2.aboveBudget.length >= 1 && r2.aboveBudgetShown); r2.aboveBudget.forEach(o => assert.ok(o.fee > 4999 && o.slot === 'ABOVE_BUDGET')); assert.deepStrictEqual(ids(r2), ids(r), 'requesting above-budget must not change the within-budget options');
});
test('E12', 'Old six-course restriction removed', laptop('get_job', ['digital_marketing'], 'flexible'), () => {
  const seen = new Set(); const goals = Object.keys(INDEX.courses.reduce((a, c) => { c.g1.forEach(g => a[g] = 1); return a; }, {}));
  const ints = Object.keys(INDEX.courses.reduce((a, c) => { c.int.forEach(g => a[g] = 1); return a; }, {}));
  for (const g of goals) for (const i of ints) for (const b of ['under_5k', '5k_10k', '10k_20k', '30k_50k', 'flexible']) E.recommend({ goal: g, interests: [i], budget: { band: b }, device: 'laptop', mode: 'either', experience: 'basic_knowledge', hasSkill: 'yes' }, INDEX).options.forEach(o => seen.add(o.courseId));
  assert.ok(seen.size > 60, `only ${seen.size} courses reachable across a goal×interest×budget grid`);
  const academies = new Set([...seen].map(id => byId[id].a)); assert.strictEqual(academies.size, 12, 'every academy reachable');
});
test('E13', 'Hard constraints precede preferences (budget never overridden)', laptop('get_job', ['digital_marketing'], 'under_5k', { learningPreference: 'job_ready_programme' }), r => {
  r.options.forEach(o => assert.ok(o.fee <= 4999)); const rows = E.evaluateAll(r.profile, INDEX); rows.filter(x => x.course.fee > 4999).forEach(x => assert.ok(!x.eligible && x.label === null));
});
test('E14', 'Reasons are evidence-based and label criteria hold', laptop('get_job', ['digital_marketing'], '10k_20k'), r => {
  r.options.filter(o => o.label === 'STRONG_FIT').forEach(o => { assert.ok(o.reasons.some(x => x.code === 'GOAL_PRIMARY')); assert.ok(o.reasons.some(x => /^INTEREST_/.test(x.code))); assert.ok(o.confirmations.filter(c => !['language', 'schedule'].includes(c.code)).length <= 1); assert.ok(o.constraints.every(c => c.status !== 'INCOMPATIBLE')); });
  r.options.forEach(o => assert.ok(!('matchPercent' in o) && !('confidence' in o), 'no synthetic percentage fields'));
});
test('E15', 'Roadmap uses real course content without invented weeks', laptop('get_job', ['digital_marketing'], '10k_20k'), r => {
  const detail = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'course-intelligence', `${r.options[0].courseId}.json`), 'utf8'));
  const rm = E.roadmap(detail); assert.ok(rm.stages.length >= 3); assert.ok(!JSON.stringify(rm.stages).match(/week \d/i) || JSON.stringify(detail.practicalLearning.modules).match(/week/i), 'no invented week numbers');
  assert.ok(rm.duration === canon.find(c => c.id === r.options[0].courseId).duration.displayLabel); assert.ok(!/guarantee|salary/i.test(JSON.stringify(rm)));
});
test('E16', 'Fairness: audience and city do not change ranking', laptop('get_job', ['digital_marketing'], '10k_20k', { audience: 'homemaker', city: 'Jagdalpur' }), r => {
  const r2 = E.recommend(laptop('get_job', ['digital_marketing'], '10k_20k', { audience: 'working_professional', city: 'Mumbai' }), INDEX); assert.deepStrictEqual(ids(r), ids(r2)); assert.deepStrictEqual(r.options.map(o => o.label), r2.options.map(o => o.label));
});

/* ---------------- report ---------------- */
if (process.env.ADVISOR_REPORT_DIR) {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['test_id', 'profile_name', 'status', 'inputs', 'mode', 'eligible_of_evaluated', 'best_fit', 'best_label', 'best_fee_inr', 'best_duration', 'best_reasons', 'best_confirmations', 'lower_cost', 'alternative', 'above_budget_shown', 'note']];
  for (const t of results) {
    const r = t.r || {}; const o = (r.options || [])[0];
    const slot = s => ((r.options || []).find(x => x.slot === s) || {}).courseId || '';
    rows.push([t.id, t.name, t.status, JSON.stringify(t.profile), r.mode || '', r.eligible != null ? `${r.eligible}/${r.evaluated}` : '', o ? o.courseId : '', o ? o.label : '', o ? o.fee : '', o ? o.duration : '', o ? o.reasons.map(x => x.code).join(' | ') : '', o ? o.confirmations.map(x => x.code).join(' | ') : '', slot('LOWER_COST'), slot('ALTERNATIVE') || slot('NEAREST_ALTERNATIVE'), r.aboveBudgetShown ? 'yes' : 'no', t.note].map(q).join(','));
  }
  fs.mkdirSync(process.env.ADVISOR_REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(process.env.ADVISOR_REPORT_DIR, '08_SYNTHETIC_PROFILE_TEST_RESULTS.csv'), '\ufeff' + rows.join('\r\n') + '\r\n');
}
console.log(`\nCareer Advisor engine tests: ${pass} passed, ${fail} failed (${results.length} total)`);
process.exit(fail ? 1 : 0);
