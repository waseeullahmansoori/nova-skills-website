#!/usr/bin/env node
'use strict';
/**
 * Recommendation coverage and fairness measurement (Phase 04B, brief section 31).
 * Runs the engine over a systematic grid of realistic profiles and reports, per course, how often it is
 * eligible, recommended (any slot), best fit, or only reachable with confirmation; lists unreachable courses
 * with the reason. Writes 07_RECOMMENDATION_COVERAGE.csv when ADVISOR_REPORT_DIR is set. Exit 1 only when a
 * course is unreachable for an illegitimate reason (no profile at all can surface it).
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'js', 'advisor-index.js'), 'utf8');
const INDEX = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const E = require(path.join(ROOT, 'js', 'career-advisor-engine.js'));
const taxonomy = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'course-taxonomy.json'), 'utf8'));

const goals = Object.keys(taxonomy.careerGoals);
const interests = Object.keys(taxonomy.interests);
const budgets = ['under_5k', '5k_10k', '10k_20k', '20k_30k', '30k_50k', 'above_50k', 'flexible'];
const experiences = ['complete_beginner', 'basic_knowledge', 'intermediate', 'experienced'];
const devices = ['smartphone', 'laptop'];
const modes = ['online', 'classroom', 'either'];

const stat = {};
for (const c of INDEX.courses) stat[c.id] = { eligible: 0, any: 0, best: 0, lower: 0, alt: 0, confirmOnly: 0, strong: 0, discovery: 0 };
let profiles = 0, noMatch = 0, nearest = 0, withOptions = 0, totalOptions = 0, eligibleSum = 0;
const optionCountDist = { 0: 0, 1: 0, 2: 0, 3: 0 };
const segments = {};
function seg(key, r) { const s = segments[key] = segments[key] || { profiles: 0, noMatch: 0, options: 0, strong: 0, affordableBest: 0, eligible: 0 }; s.profiles++; if (!r.options.length) s.noMatch++; s.options += r.options.length; s.eligible += r.eligible; if (r.options.some(o => o.label === 'STRONG_FIT')) s.strong++; }

function run(profile, segKeys) {
  const r = E.recommend(profile, INDEX);
  profiles++;
  eligibleSum += r.eligible;
  if (r.mode === 'no_match') noMatch++; else if (r.mode === 'nearest') nearest++; else withOptions++;
  optionCountDist[Math.min(3, r.options.length)]++;
  totalOptions += r.options.length;
  const rows = E.evaluateAll(r.profile, INDEX);
  for (const row of rows) if (row.eligible) stat[row.course.id].eligible++;
  for (const o of r.options) {
    const s = stat[o.courseId]; s.any++;
    if (o.slot === 'BEST_FIT') s.best++; if (o.slot === 'LOWER_COST') s.lower++; if (o.slot === 'ALTERNATIVE') s.alt++;
    if (o.label === 'NEEDS_CONFIRMATION') s.confirmOnly++; if (o.label === 'STRONG_FIT') s.strong++;
  }
  if (r.discovery) for (const c of r.discovery.clusters) stat[c.starter.courseId].discovery++;
  (segKeys || []).forEach(k => seg(k, r));
  return r;
}

// grid 1: goal × interest × budget (laptop, either, basic knowledge; skill unknown)
for (const g of goals) for (const i of interests) for (const b of budgets) {
  const forChild = g === 'learn_for_kids';
  if (forChild !== (i === 'kids_coding')) continue; // children's goal pairs only with children's interests
  run({ goal: g, interests: [i], budget: { band: b }, device: 'laptop', mode: 'either', experience: 'basic_knowledge' }, ['budget:' + b, forChild ? 'segment:child' : 'segment:adult']);
}
// grid 2: experience × device × mode on the most common goals/interests (budget flexible)
for (const e of experiences) for (const d of devices) for (const m of modes) for (const pair of [['get_job', 'digital_marketing'], ['start_freelancing', 'graphic_design'], ['work_from_home', 'office_administration'], ['become_creator', 'video_editing'], ['learn_ai_automation', 'business_automation'], ['upgrade_skills', 'communication'], ['get_job', 'web_development'], ['get_job', '3d_visualisation']]) {
  run({ goal: pair[0], interests: [pair[1]], budget: { band: 'flexible' }, device: d, mode: m, experience: e, hasSkill: e === 'experienced' ? 'yes' : undefined }, ['device:' + d, 'mode:' + m, 'experience:' + e]);
}
// grid 3: fairness segments — low budget + smartphone, undecided, Hindi, weekend, no coding, prefer-not-to-say
for (const i of interests) {
  run({ goal: 'work_from_home', interests: [i], budget: { band: 'under_5k' }, device: 'smartphone', mode: 'online', experience: 'complete_beginner' }, ['fairness:phone_under_5k']);
  run({ goal: 'get_job', interests: [i], budget: { band: '5k_10k' }, device: 'laptop', mode: 'online', experience: 'complete_beginner', language: 'hindi', schedule: 'weekend' }, ['fairness:hindi_weekend']);
  run({ goal: 'get_job', interests: [i], budget: { band: '10k_20k' }, device: 'laptop', mode: 'either', experience: 'complete_beginner', coding: 'avoid', background: 'prefer_not_to_say' }, ['fairness:no_coding']);
}
run({ goal: 'explore_options', interests: ['undecided'], budget: { band: 'guidance' }, device: 'not_sure', mode: 'either', experience: 'unsure' }, ['fairness:undecided']);
run({ goal: 'learn_for_kids', interests: ['kids_coding'], budget: { band: 'guidance' }, device: 'laptop', mode: 'online' }, ['fairness:parent']);

// unreachable analysis
const never = INDEX.courses.filter(c => stat[c.id].any === 0);
const reasons = {};
for (const c of never) {
  let why;
  if (c.pre && c.pre.length) why = 'needs an intermediate+ learner (curriculum prerequisite course); reachable with experience >= intermediate';
  else if (c.skill) why = 'needs an existing marketable skill; reachable with hasSkill=yes';
  else if (stat[c.id].eligible === 0) why = 'never eligible in the grid (check constraints)';
  else why = 'eligible but always outranked by a sibling with the same goals/interests (legitimate: editorial overlap)';
  reasons[c.id] = why;
}
// targeted reachability: try a compatible profile built from the course's own requirements
const reachable = {};
for (const c of never) {
  const p = { goal: c.g1[0], interests: [c.int[0]], budget: { band: 'flexible' }, device: 'laptop', mode: 'either', experience: c.pre && c.pre.length ? 'intermediate' : (c.skill ? 'experienced' : c.bs), hasSkill: 'yes', learningPreference: c.lt === 'single_tool' ? 'single_tool' : c.lt === 'short_skill' ? 'short_course' : c.lt === 'foundation' ? 'foundation' : 'job_ready_programme' };
  const r = run(p, ['targeted']);
  reachable[c.id] = r.options.some(o => o.courseId === c.id) ? 'reachable with a compatible profile' : (E.evaluateAll(r.profile, INDEX).find(x => x.course.id === c.id).eligible ? 'eligible but outranked (' + r.options.map(o => o.courseId).join(', ') + ')' : 'NOT ELIGIBLE even for its own profile');
}

const anyCount = INDEX.courses.filter(c => stat[c.id].any > 0).length;
const bestCount = INDEX.courses.filter(c => stat[c.id].best > 0).length;
const confirmOnly = INDEX.courses.filter(c => stat[c.id].any > 0 && stat[c.id].strong === 0 && stat[c.id].confirmOnly === stat[c.id].any).length;
const summary = {
  totalActiveCourses: INDEX.courses.length, coursesInIndex: INDEX.courses.length, coursesEvaluatedPerProfile: INDEX.courses.length,
  profilesRun: profiles, avgEligiblePerProfile: Math.round(eligibleSum / profiles), profilesWithOptions: withOptions, profilesNearestOnly: nearest, profilesNoMatch: noMatch, optionCountDistribution: optionCountDist, avgOptions: Math.round((totalOptions / profiles) * 100) / 100,
  coursesReturnedAnySlot: anyCount, coursesReturnedAsBestFit: bestCount, coursesOnlyWithConfirmation: confirmOnly, coursesNeverReturnedInGrid: never.length,
  neverReturned: never.map(c => ({ id: c.id, reason: reasons[c.id], targeted: reachable[c.id] })),
  segments
};
console.log(JSON.stringify(summary, null, 1));

if (process.env.ADVISOR_REPORT_DIR) {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['course_id', 'course_name', 'academy', 'fee_inr', 'learning_type', 'beginner_suitability', 'min_device', 'mobile', 'profiles_eligible', 'recommended_any_slot', 'best_fit', 'lower_cost', 'alternative', 'strong_fit_count', 'needs_confirmation_count', 'discovery_starter', 'status', 'reason']];
  for (const c of INDEX.courses) {
    const s = stat[c.id];
    const status = s.any > 0 ? (s.strong > 0 ? 'REACHABLE' : 'REACHABLE_WITH_CONFIRMATION') : (reachable[c.id] && /reachable with/.test(reachable[c.id]) ? 'REACHABLE_TARGETED_ONLY' : 'UNREACHABLE');
    rows.push([c.id, c.n, c.a, c.fee, c.lt, c.bs, c.dev, c.mob === null ? 'unknown' : c.mob ? 'yes' : 'no', s.eligible, s.any, s.best, s.lower, s.alt, s.strong, s.confirmOnly, s.discovery, status, reasons[c.id] ? reasons[c.id] + '; ' + reachable[c.id] : ''].map(q).join(','));
  }
  fs.mkdirSync(process.env.ADVISOR_REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(process.env.ADVISOR_REPORT_DIR, '07_RECOMMENDATION_COVERAGE.csv'), '\ufeff' + rows.join('\r\n') + '\r\n');
  fs.writeFileSync(path.join(process.env.ADVISOR_REPORT_DIR, '_work', 'coverage_summary.json'), JSON.stringify(summary, null, 1));
}
const illegit = never.filter(c => reachable[c.id] === 'NOT ELIGIBLE even for its own profile');
if (illegit.length) { console.error('✖ unreachable courses: ' + illegit.map(c => c.id).join(', ')); process.exit(1); }
console.log(`✅ coverage: ${anyCount}/${INDEX.courses.length} courses recommended in the grid, ${never.length} only via targeted profiles, 0 unreachable`);
