/* ============================================================================
   Nova Skills Career Advisor — recommendation engine (Phase 04B)
   Pure, deterministic, dependency-free. Runs in the browser (window.NovaAdvisorEngine)
   and in Node (module.exports) against the compact index produced by
   scripts/generate-course-intelligence.js (window.NS_ADVISOR_INDEX / js/advisor-index.js).

   Principles
   - Every active course is evaluated; nothing is pre-selected.
   - Hard constraints give COMPATIBLE / INCOMPATIBLE / NEEDS_CONFIRMATION per course.
   - Budget is never overridden; above-budget courses are shown only on explicit request.
   - An unanswered question is never treated as "yes".
   - No synthetic match percentage: labels are STRONG_FIT / SUITABLE / EXPLORE / NEEDS_CONFIRMATION
     with the criteria in labelFor().
   - Explanations are reason codes + parameters; the UI renders them in English or Hindi.
   ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NovaAdvisorEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ENGINE_VERSION = '2026.12.30-e';
  var WEIGHTS = { goal: 30, interest: 25, readiness: 15, outcomes: 15, preferences: 10, value: 5 }; // hypotheses from the brief (section 23), see 06_RECOMMENDATION_WEIGHTS_AND_RULES.md
  var STATUS = { OK: 'COMPATIBLE', NO: 'INCOMPATIBLE', CONFIRM: 'NEEDS_CONFIRMATION' };
  var LABEL = { STRONG: 'STRONG_FIT', SUITABLE: 'SUITABLE_OPTION', EXPLORE: 'EXPLORE_OPTION', CONFIRM: 'NEEDS_CONFIRMATION' };
  var TIME_BANDS = { under_5: [0, 5], '5_10': [5, 10], '10_20': [10, 20], '20_plus': [20, 1000] };
  // constraints that are identical for every course (no data exists) do not downgrade a label
  var SOFT_CONFIRM = { language: true, schedule: true };

  function uniq(a) { var s = {}, o = []; for (var i = 0; i < a.length; i++) if (a[i] != null && !s[a[i]]) { s[a[i]] = 1; o.push(a[i]); } return o; }
  function has(arr, v) { return Array.isArray(arr) && arr.indexOf(v) >= 0; }

  /* ---------------- 1. input normalisation ---------------- */
  var ALLOWED = {
    experience: ['complete_beginner', 'basic_knowledge', 'intermediate', 'experienced', 'unsure'],
    device: ['smartphone', 'tablet', 'shared_computer', 'laptop', 'desktop', 'planning_to_buy', 'not_sure'],
    mode: ['online', 'classroom', 'either'],
    time: ['under_5', '5_10', '10_20', '20_plus', 'unsure'],
    coding: ['avoid', 'open', 'want'],
    background: ['school_10', 'school_12', 'graduate', 'postgraduate', 'other', 'prefer_not_to_say'],
    language: ['hindi', 'english', 'either'],
    schedule: ['weekday', 'weekend', 'flexible'],
    hasSkill: ['yes', 'no', 'unsure'],
    learningPreference: ['single_tool', 'short_course', 'foundation', 'job_ready_programme', 'unsure'],
    audience: ['school_student', 'college_student', 'graduate', 'working_professional', 'homemaker', 'freelancer', 'business_owner', 'creator', 'child']
  };
  function pickAllowed(v, list) { return typeof v === 'string' && list.indexOf(v) >= 0 ? v : null; }

  function normaliseBudget(b, bands) {
    if (!b) return { kind: 'unanswered', min: null, max: null };
    if (typeof b === 'string') b = { band: b };
    if (b.band === 'flexible') return { kind: 'flexible', min: null, max: null };
    if (b.band === 'guidance') return { kind: 'guidance', min: null, max: null };
    if (b.band === 'custom') {
      var max = Number(b.max), min = Number(b.min) || 0;
      if (!isFinite(max) || max <= 0) return { kind: 'unanswered', min: null, max: null, invalid: true };
      return { kind: 'custom', min: Math.max(0, Math.floor(min)), max: Math.floor(max) };
    }
    for (var i = 0; i < bands.length; i++) if (bands[i].id === b.band) return { kind: 'band', band: b.band, min: bands[i].min || 0, max: bands[i].max == null ? Infinity : bands[i].max };
    return { kind: 'unanswered', min: null, max: null, invalid: !!b.band };
  }

  function normaliseProfile(input, index) {
    input = input || {};
    var goal = typeof input.goal === 'string' ? input.goal : null;
    var interests = Array.isArray(input.interests) ? uniq(input.interests.filter(function (x) { return typeof x === 'string'; })) : [];
    var undecided = has(interests, 'undecided') || (input.undecided === true);
    interests = interests.filter(function (x) { return x !== 'undecided'; });
    var forChild = goal === 'learn_for_kids' || input.forChild === true;
    return {
      goal: goal,
      interests: interests,
      undecided: undecided || (!goal && interests.length === 0),
      forChild: forChild,
      audience: pickAllowed(input.audience, ALLOWED.audience),
      background: pickAllowed(input.background, ALLOWED.background),
      experience: pickAllowed(input.experience, ALLOWED.experience),
      budget: normaliseBudget(input.budget, index.bands || []),
      device: pickAllowed(input.device, ALLOWED.device),
      mode: pickAllowed(input.mode, ALLOWED.mode),
      time: pickAllowed(input.time, ALLOWED.time),
      coding: pickAllowed(input.coding, ALLOWED.coding),
      language: pickAllowed(input.language, ALLOWED.language),
      schedule: pickAllowed(input.schedule, ALLOWED.schedule),
      hasSkill: pickAllowed(input.hasSkill, ALLOWED.hasSkill),
      learningPreference: pickAllowed(input.learningPreference, ALLOWED.learningPreference),
      city: typeof input.city === 'string' ? input.city.trim().toLowerCase() : null,
      includeAboveBudget: input.includeAboveBudget === true
    };
  }

  /* ---------------- 2. hard constraints ---------------- */
  function constraintsFor(course, p, index) {
    var out = [];
    function add(code, status, params) { out.push({ code: code, status: status, params: params || {} }); }

    // children vs adults: hard separation
    if (p.forChild && !course.kids) add('audience', STATUS.NO, { reason: 'ADULT_COURSE_FOR_CHILD' });
    if (!p.forChild && course.kids) add('audience', STATUS.NO, { reason: 'KIDS_COURSE_FOR_ADULT' });
    if (p.forChild && course.kids) add('age', STATUS.CONFIRM, { reason: course.ageU ? 'AGE_RANGE_UNCONFIRMED' : 'AGE_RANGE_CHECK', age: course.age });

    // budget: never overridden
    var b = p.budget;
    if (b.kind === 'band' || b.kind === 'custom') {
      if (course.fee > b.max) add('budget', STATUS.NO, { reason: 'ABOVE_BUDGET', fee: course.fee, max: b.max, over: course.fee - b.max });
      else add('budget', STATUS.OK, { fee: course.fee, max: b.max });
    } else if (b.kind === 'flexible' || b.kind === 'guidance') add('budget', STATUS.OK, { reason: b.kind === 'guidance' ? 'BUDGET_GUIDANCE' : 'BUDGET_FLEXIBLE', fee: course.fee });
    else add('budget', STATUS.OK, { reason: 'BUDGET_UNANSWERED', fee: course.fee });

    // device
    if (p.device) {
      var dr = index.studentDeviceRank[p.device];
      var cr = index.deviceRank[course.dev];
      if (dr === 0) { // smartphone / tablet
        if (course.mob === 1) add('device', STATUS.OK, { reason: 'MOBILE_OK' });
        else if (course.mob === 0) add('device', STATUS.NO, { reason: 'NEEDS_COMPUTER', dev: course.dev });
        else add('device', STATUS.CONFIRM, { reason: 'DEVICE_UNKNOWN' });
      } else if (dr === 2) { // any computer
        if (cr == null) add('device', STATUS.OK, { reason: 'DEVICE_UNKNOWN_COMPUTER_LIKELY_OK' });
        else if (cr >= 3) add('device', STATUS.CONFIRM, { reason: 'CHECK_SPECS', dev: course.dev });
        else add('device', STATUS.OK, { reason: 'COMPUTER_OK' });
      } else { // planning to buy / not sure
        if (cr != null && cr >= 3) add('device', STATUS.CONFIRM, { reason: 'HIGH_SPEC_NEEDED', dev: course.dev });
        else add('device', STATUS.OK, { reason: 'DEVICE_LATER', dev: course.dev });
      }
    } else add('device', STATUS.OK, { reason: 'DEVICE_UNANSWERED' });

    // learning mode (classroom exists only at the Siddharth Nagar campus)
    if (p.mode === 'classroom' && p.city && !/siddharth\s*nagar|siddharthnagar/.test(p.city)) add('location', STATUS.NO, { reason: 'CLASSROOM_ONLY_SIDDHARTH_NAGAR', city: p.city });
    else if (p.mode === 'classroom' && !p.city) add('location', STATUS.CONFIRM, { reason: 'CAMPUS_UNCONFIRMED' });
    if (p.mode === 'classroom') add('mode', has(course.modes, 'classroom') ? STATUS.OK : STATUS.NO, { reason: has(course.modes, 'classroom') ? 'CLASSROOM_AVAILABLE' : 'ONLINE_ONLY' });
    else if (p.mode === 'online') add('mode', has(course.modes, 'online-live') ? STATUS.OK : STATUS.NO, { reason: has(course.modes, 'online-live') ? 'ONLINE_AVAILABLE' : 'CLASSROOM_ONLY' });
    else add('mode', STATUS.OK, { reason: p.mode === 'either' ? 'EITHER_MODE' : 'MODE_UNANSWERED' });

    // genuine prerequisite courses
    if (course.pre && course.pre.length) {
      var er = p.experience ? index.experienceRank[p.experience] : null;
      // institute policy: every course can be taken independently, so a prerequisite is advice to confirm, never a block
      add('prerequisite', STATUS.CONFIRM, { reason: er === null || er === undefined || er <= 1 ? 'PREREQUISITE_COURSE' : 'PREREQUISITE_KNOWLEDGE', groups: course.pre });
    }
    // courses that need an existing marketable skill
    if (course.skill) {
      if (p.hasSkill === 'no') add('existing_skill', STATUS.CONFIRM, { reason: 'NO_EXISTING_SKILL' }); // advice, not a block (independent enrolment policy)
      else if (p.hasSkill === 'yes' || (p.experience && index.experienceRank[p.experience] >= 2)) add('existing_skill', STATUS.OK, { reason: 'HAS_SKILL' });
      else add('existing_skill', STATUS.CONFIRM, { reason: 'SKILL_UNCONFIRMED' });
    }
    // coding appetite
    if (p.coding === 'avoid') {
      if (course.cr === 'core') add('coding', STATUS.NO, { reason: 'CODING_CORE' });
      else if (course.cr === 'light') add('coding', STATUS.CONFIRM, { reason: 'CODING_LIGHT' });
      else add('coding', STATUS.OK, { reason: 'NO_CODING' });
    }
    // no data exists for these: always a confirmation when the learner cares
    if (p.language) add('language', STATUS.CONFIRM, { reason: 'LANGUAGE_UNPUBLISHED', wanted: p.language });
    if (p.schedule && p.schedule !== 'flexible') add('schedule', STATUS.CONFIRM, { reason: 'SCHEDULE_UNPUBLISHED', wanted: p.schedule });
    // paid software / equipment unknowns
    if (course.sw !== 'V') add('software', STATUS.CONFIRM, { reason: 'SOFTWARE_ACCESS_UNCONFIRMED' });
    return out;
  }

  /* ---------------- 3. preference scoring ---------------- */
  function scoreCourse(course, p, index, cons) {
    var s = { goal: 0, interest: 0, readiness: 0, outcomes: 0, preferences: 0, value: 0 };
    var reasons = [];
    // goal relevance (30)
    if (p.goal === 'explore_options') { s.goal = index.learningTypeRank[course.lt] <= 3 ? 18 : 10; reasons.push({ code: 'EXPLORING', lt: course.lt }); }
    else if (p.goal && has(course.g1, p.goal)) { s.goal = WEIGHTS.goal; reasons.push({ code: 'GOAL_PRIMARY', goal: p.goal }); }
    else if (p.goal && has(course.g2, p.goal)) { s.goal = 18; reasons.push({ code: 'GOAL_SECONDARY', goal: p.goal }); }
    else if (!p.goal) s.goal = 12;
    // interest and practical-task match (25)
    if (p.undecided && !p.interests.length) { s.interest = 12; }
    else if (p.interests.length) {
      var primaryHit = has(p.interests, course.int[0]);
      var hits = p.interests.filter(function (i) { return has(course.int, i); });
      if (primaryHit) { s.interest = WEIGHTS.interest; reasons.push({ code: 'INTEREST_PRIMARY', interest: course.int[0] }); }
      else if (hits.length) { s.interest = 10; reasons.push({ code: 'INTEREST_RELATED', interest: hits[0] }); } // related-only match: a primary-interest course must be able to outrank it even when the goal match is weaker
      if (hits.length && course.tasks && course.tasks.length) reasons.push({ code: 'PRACTICAL_TASKS', task: course.tasks[0] });
      if (!hits.length && s.goal > 0) { s.goal = Math.round(s.goal / 2); reasons = reasons.filter(function (r) { return r.code !== 'GOAL_PRIMARY' && r.code !== 'GOAL_SECONDARY'; }); reasons.push({ code: 'GOAL_ONLY_PARTIAL', goal: p.goal }); }
    }
    // experience and readiness (15)
    var lr = p.experience && p.experience !== 'unsure' ? index.experienceRank[p.experience] : null;
    var cb = index.experienceRank[course.bs];
    if (lr === null) { s.readiness = cb === 0 ? 11 : 7; if (cb === 0) reasons.push({ code: 'BEGINNER_FRIENDLY' }); }
    else if (cb <= lr) { s.readiness = WEIGHTS.readiness; reasons.push({ code: lr === 0 ? 'BEGINNER_FRIENDLY' : 'LEVEL_MATCH', level: course.bs }); }
    else if (cb - lr === 1) { s.readiness = 7; reasons.push({ code: 'STRETCH_LEVEL', level: course.bs }); }
    else s.readiness = 2;
    // desired learning outcome / depth (15): single tool, short course, foundation or job-ready programme
    var ltr = index.learningTypeRank[course.lt];
    var want = p.learningPreference;
    if (!want || want === 'unsure') s.outcomes = 8;
    else {
      var target = want === 'single_tool' ? 1 : want === 'short_course' ? 2 : want === 'foundation' ? 3 : 5;
      var d = Math.abs(ltr - target);
      s.outcomes = d === 0 ? WEIGHTS.outcomes : d === 1 ? 10 : d === 2 ? 5 : 1;
      if (d === 0) reasons.push({ code: 'DEPTH_MATCH', lt: course.lt });
    }
    // time and learning preferences (10): weekly time 4 + device 3 + mode 3
    var wk = course.h && course.w ? course.h / course.w : null;
    var tpts;
    if (!p.time || p.time === 'unsure' || wk === null) tpts = 2;
    else { var band = TIME_BANDS[p.time]; if (wk <= band[1]) { tpts = 4; reasons.push({ code: 'TIME_FITS', hours: Math.round(wk * 10) / 10 }); } else if (wk <= band[1] * 1.5) { tpts = 2; reasons.push({ code: 'TIME_TIGHT', hours: Math.round(wk * 10) / 10 }); } else { tpts = 0; reasons.push({ code: 'TIME_HEAVY', hours: Math.round(wk * 10) / 10 }); } }
    var dc = cons.filter(function (c) { return c.code === 'device'; })[0];
    var mc = cons.filter(function (c) { return c.code === 'mode'; })[0];
    var dpts = dc && dc.status === STATUS.OK ? 3 : dc && dc.status === STATUS.CONFIRM ? 1 : 0;
    var mpts = mc && mc.status === STATUS.OK ? 3 : 0;
    if (dc && dc.params.reason === 'MOBILE_OK') reasons.push({ code: 'WORKS_ON_PHONE' });
    if (mc && mc.params.reason === 'CLASSROOM_AVAILABLE') reasons.push({ code: 'CLASSROOM_AVAILABLE' });
    if (mc && mc.params.reason === 'ONLINE_AVAILABLE') reasons.push({ code: 'ONLINE_AVAILABLE' });
    s.preferences = tpts + dpts + mpts;
    // affordable value (5): cheaper within a stated budget scores higher; never rewards expense
    var bc = cons.filter(function (c) { return c.code === 'budget'; })[0];
    if (bc && bc.status === STATUS.OK) {
      if ((p.budget.kind === 'band' || p.budget.kind === 'custom') && isFinite(p.budget.max)) { s.value = Math.round(WEIGHTS.value * (1 - course.fee / p.budget.max) * 10) / 10; reasons.push({ code: 'WITHIN_BUDGET', fee: course.fee, max: p.budget.max }); }
      else s.value = 2;
    }
    var total = Math.round((s.goal + s.interest + s.readiness + s.outcomes + s.preferences + s.value) * 10) / 10;
    return { breakdown: s, total: total, reasons: reasons };
  }

  /* ---------------- 4. labels (no synthetic percentages) ---------------- */
  function labelFor(course, p, cons, score) {
    var hard = cons.filter(function (c) { return c.status === STATUS.NO; });
    if (hard.length) return null; // not eligible
    var confirms = cons.filter(function (c) { return c.status === STATUS.CONFIRM && !SOFT_CONFIRM[c.code]; });
    var critical = confirms.some(function (c) { return c.code === 'device' || c.code === 'prerequisite' || c.code === 'existing_skill'; });
    var goalHit = p.goal === 'explore_options' || !p.goal || has(course.g1, p.goal) || has(course.g2, p.goal);
    var primaryGoal = p.goal && has(course.g1, p.goal);
    var realInterest = p.interests.some(function (i) { return has(course.int, i); });
    var interestHit = (p.undecided && !p.interests.length) || realInterest;
    var budgetKnown = p.budget.kind === 'band' || p.budget.kind === 'custom';
    var readinessOk = score.breakdown.readiness >= 11;
    if (critical) return LABEL.CONFIRM;
    var timeHeavy = score.reasons.some(function (r) { return r.code === 'TIME_HEAVY'; });
    // Strong Fit needs a real interest match and an answered device question; otherwise the label would claim more than the answers support
    if (primaryGoal && realInterest && p.device && readinessOk && !timeHeavy && confirms.length <= 1 && (budgetKnown || p.budget.kind === 'flexible')) return LABEL.STRONG;
    var undecidedOk = p.undecided && !p.interests.length;
    if (undecidedOk) return LABEL.EXPLORE; // Pass 2: with no stated interest nothing supports a 'suitable' claim; discovery shows starters to explore
    if (confirms.length <= 2 && score.breakdown.readiness >= 7 && (interestHit || goalHit)) return LABEL.SUITABLE;
    if (confirms.length >= 3) return LABEL.CONFIRM;
    return LABEL.EXPLORE;
  }

  /* ---------------- 5. evaluate everything ---------------- */
  function evaluateAll(p, index) {
    var rows = [];
    for (var i = 0; i < index.courses.length; i++) {
      var c = index.courses[i];
      if (c.inactive || c.status === 'archived' || c.status === 'draft') continue; // expired records are never evaluated
      var cons = constraintsFor(c, p, index);
      var score = scoreCourse(c, p, index, cons);
      var label = labelFor(c, p, cons, score);
      var blockers = cons.filter(function (x) { return x.status === STATUS.NO; }).map(function (x) { return x.code; });
      // ranking key: verified fit first. A NEEDS_CONFIRMATION label costs 8 ranking points so a confirmed
      // option of similar fit is presented first; the displayed evidence is unchanged.
      var rank = label === LABEL.CONFIRM ? score.total - 8 : score.total;
      rows.push({ course: c, constraints: cons, score: score, rank: rank, label: label, eligible: !blockers.length, blockers: blockers,
        onlyBudgetBlocks: blockers.length === 1 && blockers[0] === 'budget',
        evidenceCompleteness: { unknown: c.unk, confirm: c.conf } });
    }
    rows.sort(function (a, b) { return b.rank - a.rank || a.course.fee - b.course.fee || a.course.id.localeCompare(b.course.id); });
    return rows;
  }

  /* ---------------- 6. option selection with diversity ---------------- */
  function pickOptions(rows, p, index) {
    var eligible = rows.filter(function (r) { return r.eligible && r.label !== null; });
    var used = {};
    var options = [];
    function take(row, slot) { if (!row || used[row.course.id]) return; used[row.course.id] = 1; options.push(toOption(row, slot)); }
    var best = eligible[0] || null;
    take(best, 'BEST_FIT');
    if (best) {
      var bc = best.course;
      var okLabel = function (r) { return r.label === LABEL.STRONG || r.label === LABEL.SUITABLE; };
      var lower = eligible.filter(function (r) { return !used[r.course.id] && r.course.fee < bc.fee && okLabel(r) && (has(bc.rel.lc, r.course.id) || r.course.int[0] === bc.int[0] || has(r.course.int, bc.int[0])); })[0]
        || eligible.filter(function (r) { return !used[r.course.id] && r.course.fee < bc.fee && okLabel(r) && r.score.total >= best.score.total - 25; })[0];
      take(lower, 'LOWER_COST');
      var good = function (r) { return !used[r.course.id] && (r.label === LABEL.STRONG || r.label === LABEL.SUITABLE) && r.score.total >= best.score.total - 25; };
      var adv = eligible.filter(function (r) { return good(r) && (has(bc.rel.adv, r.course.id) || has(bc.rel.next, r.course.id) || index.learningTypeRank[r.course.lt] > index.learningTypeRank[bc.lt]); })[0]
        || eligible.filter(function (r) { return good(r) && (has(bc.rel.sim, r.course.id) || has(bc.rel.comp, r.course.id)); })[0]
        || eligible.filter(function (r) { return good(r) && r.course.a !== bc.a && r.score.breakdown.interest > 0; })[0]
        || eligible.filter(function (r) { return good(r) && r.score.breakdown.interest > 0; })[0];
      take(adv, 'ALTERNATIVE');
    }
    return options;
  }

  function toOption(row, slot) {
    var c = row.course;
    return {
      slot: slot, courseId: c.id, name: c.n, simpleName: c.s, academyId: c.a, explanation: c.x,
      fee: c.fee, regularFee: c.reg, offerActive: !!c.off, duration: c.dur, weeks: c.w, guidedHours: c.h, indicativeWeeklyHours: c.h && c.w ? Math.round((c.h / c.w) * 10) / 10 : null,
      level: c.lvl, learningType: c.lt, beginnerSuitability: c.bs, codingRequirement: c.cr, difficulty: c.td,
      modes: c.modes, freeDemo: !!c.demo, placementSupport: !!c.pl, forChildren: !!c.kids,
      device: { minimum: c.dev, evidence: c.devE, mobile: c.mob, mobileEvidence: c.mobE },
      tools: c.tools, practicalTasks: c.tasks, firstPracticalTask: c.first,
      label: row.label, score: row.score.total, breakdown: row.score.breakdown,
      reasons: row.score.reasons, constraints: row.constraints,
      confirmations: row.constraints.filter(function (x) { return x.status === STATUS.CONFIRM; }),
      cautions: cautionsFor(row), relationships: c.rel, differenceNote: c.diff,
      evidence: { unknownFields: c.unk, businessConfirmationFields: c.conf },
      coursePath: '/course-detail.html?id=' + c.id
    };
  }

  function cautionsFor(row) {
    var c = row.course, out = [];
    if (c.req) out.push({ code: 'PRIOR_KNOWLEDGE', text: c.req });
    if (c.skill) out.push({ code: 'EXISTING_SKILL_NEEDED' });
    if (c.cr === 'core') out.push({ code: 'CODING_CORE' });
    if (c.dev === 'workstation' || c.dev === 'performance_computer') out.push({ code: 'HIGH_SPEC_DEVICE', dev: c.dev });
    if (c.mob === null) out.push({ code: 'MOBILE_UNKNOWN' });
    if (c.kids && c.ageU) out.push({ code: 'AGE_RANGE_UNCONFIRMED' });
    return out;
  }

  /* ---------------- 7. no-match recovery ---------------- */
  function recovery(rows, p, index) {
    var counts = {};
    rows.forEach(function (r) { r.blockers.forEach(function (b) { counts[b] = (counts[b] || 0) + 1; }); });
    var cap = p.budget && isFinite(p.budget.max) ? p.budget.max : null;
    var near = rows.filter(function (r) {
      if (r.blockers.length !== 1) return false;
      if (r.blockers[0] === 'audience') return false; // never show adult courses to a child or kids courses to an adult
      if (r.blockers[0] === 'budget' && !p.includeAboveBudget && cap !== null && r.course.fee > cap * 1.5) return false; // only genuinely near fees
      return true;
    }).sort(function (a, b) { return b.score.total - a.score.total; }).slice(0, 3)
      .map(function (r) { var o = toOption(r, 'NEAR_MISS'); o.blockedBy = r.blockers[0]; o.blockReason = r.constraints.filter(function (c) { return c.status === STATUS.NO; })[0].params; return o; });
    var baseline = rows.filter(function (r) { return r.eligible; }).length;
    // every "would open N" figure is computed by re-running eligibility with the changed answer, never by counting blockers
    var opens = function (patch) { return Math.max(0, evaluateAll(Object.assign({}, p, patch), index).filter(function (r) { return r.eligible; }).length - baseline); };
    var suggestions = [];
    if (counts.budget) {
      var budgetOnly = rows.filter(function (r) { return r.onlyBudgetBlocks; }).map(function (r) { return r.course.fee; });
      var cheapest = budgetOnly.length ? Math.min.apply(null, budgetOnly) : null;
      var target = null, patch = null;
      if (p.budget.kind === 'band') { var nb = nextBudgetBand(p.budget, index.bands); if (nb) { target = nb.max == null ? (cheapest || nb.min) : nb.max; patch = { budget: { kind: 'band', band: nb.id, min: nb.min || 0, max: nb.max == null ? Infinity : nb.max } }; } }
      else if (p.budget.kind === 'custom' && cheapest !== null) { target = cheapest; patch = { budget: { kind: 'custom', min: 0, max: cheapest } }; }
      if (patch && cheapest !== null) { var n = opens(patch); if (n > 0) suggestions.push({ code: 'RAISE_BUDGET', target: target, opens: n, cheapestBlocked: cheapest }); }
    }
    if ((counts.mode || counts.location) && p.mode === 'classroom') { var n1 = opens({ mode: 'online', city: null }); if (n1 > 0) suggestions.push({ code: 'TRY_ONLINE', opens: n1 }); }
    if (counts.device) { var n2 = opens({ device: 'laptop' }); if (n2 > 0) suggestions.push({ code: 'DEVICE_ACCESS', opens: n2 }); }
    if (counts.coding) { var n3 = opens({ coding: 'open' }); if (n3 > 0) suggestions.push({ code: 'CODING_OPTIONAL', opens: n3 }); }
    if (counts.prerequisite) suggestions.push({ code: 'START_WITH_FOUNDATION', courses: uniq([].concat.apply([], rows.filter(function (r) { return has(r.blockers, 'prerequisite'); }).map(function (r) { return [].concat.apply([], r.course.pre); }))).slice(0, 3) });
    suggestions.push({ code: 'TALK_TO_COUNSELLOR' });
    suggestions.push({ code: 'BROWSE_CATALOGUE' });
    return { blockedBy: counts, nearMisses: near, suggestions: suggestions };
  }
  function nextBudgetBand(b, bands) {
    if (b.kind !== 'band') return null;
    for (var i = 0; i < bands.length; i++) if (bands[i].id === b.band) return bands[i + 1] || null;
    return null;
  }

  /* ---------------- 8. discovery pathway for undecided learners ---------------- */
  function discovery(rows, p, index) {
    var eligible = rows.filter(function (r) { return r.eligible; });
    var byInterest = {};
    eligible.forEach(function (r) {
      var k = r.course.int[0];
      if (!byInterest[k]) byInterest[k] = [];
      byInterest[k].push(r);
    });
    // 05J review B P1-05: a phone-only learner sees the smartphone-confirmed starter of each cluster first, and the clusters that have one first
    var phoneOnly = p.device === 'smartphone';
    var mobileOk = function (r) { return r.course.mob === 1 ? 1 : 0; };
    var clusters = Object.keys(byInterest).map(function (k) {
      var list = byInterest[k].slice().sort(function (a, b) { return (phoneOnly ? mobileOk(b) - mobileOk(a) : 0) || (index.experienceRank[a.course.bs] - index.experienceRank[b.course.bs]) || (a.course.fee - b.course.fee); });
      return { interest: k, courseCount: list.length, starter: toOption(list[0], 'DISCOVERY'), starterMobile: mobileOk(list[0]), cheapestFee: Math.min.apply(null, list.map(function (r) { return r.course.fee; })) };
    }).sort(function (a, b) { return (phoneOnly ? b.starterMobile - a.starterMobile : 0) || b.courseCount - a.courseCount || a.cheapestFee - b.cheapestFee; });
    return { clusters: clusters.slice(0, 8), totalEligible: eligible.length };
  }

  /* ---------------- 9. skill gap and roadmap helpers ---------------- */
  function skillGap(option, p, index) {
    var gaps = [], ready = [];
    var lr = p.experience ? index.experienceRank[p.experience] : null;
    var cb = index.experienceRank[option.beginnerSuitability];
    if (lr !== null && cb > lr) gaps.push({ code: 'LEVEL_GAP', course: option.beginnerSuitability, learner: p.experience });
    else ready.push({ code: 'LEVEL_OK' });
    if (option.codingRequirement === 'core' && (p.coding === 'avoid' || p.coding === null)) gaps.push({ code: 'CODING_GAP' });
    if (option.codingRequirement === 'none') ready.push({ code: 'NO_CODING_NEEDED' });
    if (option.cautions.some(function (c) { return c.code === 'PRIOR_KNOWLEDGE'; })) gaps.push({ code: 'PRIOR_KNOWLEDGE', text: option.cautions.filter(function (c) { return c.code === 'PRIOR_KNOWLEDGE'; })[0].text });
    var prep = (option.relationships && option.relationships.fnd) || [];
    return { gaps: gaps, ready: ready, preparatoryCourses: prep, firstPracticalTask: option.firstPracticalTask };
  }

  // Builds a roadmap from the per-course detail record (data/course-intelligence/<id>.json).
  // Uses module titles and the canonical duration label only: no invented week numbers.
  function roadmap(detail) {
    if (!detail || !detail.practicalLearning) return null;
    var mods = (detail.practicalLearning.modules && detail.practicalLearning.modules.value) || [];
    var journey = (detail.practicalLearning.learningJourney && detail.practicalLearning.learningJourney.value) || [];
    var stages = journey.length ? journey.map(function (s, i) { return { order: i + 1, title: s.stage, focus: s.focus, source: 'learning_journey' }; })
      : mods.map(function (m, i) { return { order: i + 1, title: m.title, lessons: m.lessons || null, source: 'modules' }; });
    return {
      duration: detail.learningPracticalities.duration.value.displayLabel,
      guidedHours: detail.learningPracticalities.guidedHours.value,
      indicativeWeeklyHours: detail.learningPracticalities.indicativeWeeklyHours.value,
      firstPracticalTask: detail.practicalLearning.firstPracticalTask.value,
      stages: stages,
      projects: detail.practicalLearning.actualProjects.value,
      certification: detail.practicalLearning.certification.value,
      careers: detail.careerMapping.possibleCareerDirections.value,
      freelance: detail.careerMapping.freelanceServiceExamples.value,
      notCovered: detail.practicalLearning.notCovered.value,
      nextSteps: detail.practicalLearning.relevantNextSteps.value,
      confirmations: detail.dataGovernance.knownLimitations
    };
  }

  /* ---------------- 10. public API ---------------- */
  function recommend(input, index) {
    index = index || (typeof window !== 'undefined' ? window.NS_ADVISOR_INDEX : null);
    if (!index || !index.courses) throw new Error('Advisor index not loaded');
    var p = normaliseProfile(input, index);
    var rows = evaluateAll(p, index);
    var options = pickOptions(rows, p, index);
    var eligibleCount = rows.filter(function (r) { return r.eligible; }).length;
    // a "best fit" that matches neither the goal nor an interest is only a nearest option: say so and offer recovery
    var weak = options.length > 0 && (p.interests.length > 0 || (p.goal && p.goal !== 'explore_options')) && !options[0].reasons.some(function (r) { return /^INTEREST_/.test(r.code); }) && !options[0].reasons.some(function (r) { return /^GOAL_PRIMARY|^EXPLORING/.test(r.code); });
    if (weak) options.forEach(function (o, i) { o.slot = i === 0 ? 'NEAREST' : 'NEAREST_ALTERNATIVE'; });
    var aboveBudget = [];
    if (p.includeAboveBudget) { // only on explicit request (brief section 25)
      aboveBudget = rows.filter(function (r) { return r.onlyBudgetBlocks; }).slice(0, 3).map(function (r) { var o = toOption(r, 'ABOVE_BUDGET'); o.overBudgetBy = r.constraints.filter(function (c) { return c.code === 'budget'; })[0].params.over; return o; });
    }
    var result = {
      engineVersion: ENGINE_VERSION, indexVersion: index.v, dataVersion: index.data,
      profile: p,
      evaluated: rows.length, eligible: eligibleCount,
      options: options,
      aboveBudget: aboveBudget,
      aboveBudgetShown: p.includeAboveBudget,
      weakMatch: weak,
      mode: !options.length ? 'no_match' : weak ? 'nearest' : p.undecided ? 'discovery' : 'recommendation',
      discovery: p.undecided ? discovery(rows, p, index) : null,
      recovery: (options.length && !weak) ? null : recovery(rows, p, index),
      skillGap: options.length ? skillGap(options[0], p, index) : null,
      softConfirmations: uniq(rows.length ? rows[0].constraints.filter(function (c) { return SOFT_CONFIRM[c.code]; }).map(function (c) { return c.code; }) : []),
      labelCounts: rows.reduce(function (acc, r) { var k = r.label || 'INELIGIBLE'; acc[k] = (acc[k] || 0) + 1; return acc; }, {})
    };
    return result;
  }

  function compare(courseIds, index) {
    index = index || (typeof window !== 'undefined' ? window.NS_ADVISOR_INDEX : null);
    var ids = uniq(courseIds || []).slice(0, 3);
    return ids.map(function (id) { var c = index.courses.filter(function (x) { return x.id === id; })[0]; return c ? toOption({ course: c, constraints: [], score: { total: null, breakdown: {}, reasons: [] }, label: null }, 'COMPARE') : null; }).filter(Boolean);
  }

  return {
    VERSION: ENGINE_VERSION, WEIGHTS: WEIGHTS, STATUS: STATUS, LABEL: LABEL,
    normaliseProfile: normaliseProfile, constraintsFor: constraintsFor, scoreCourse: scoreCourse, labelFor: labelFor,
    evaluateAll: evaluateAll, recommend: recommend, compare: compare, roadmap: roadmap, skillGap: skillGap
  };
});
