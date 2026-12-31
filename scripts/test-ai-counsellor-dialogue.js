#!/usr/bin/env node
/* Conversational tests for the Nova Skills Career Counsellor dialogue manager (Phase 05F).
   Runs the 10 mandatory journeys (brief §45) and a bank of 100+ scenarios through the real NLU, dialogue manager,
   engine and knowledge file with no network. Every reply is swept for the anti-hallucination list: unknown amounts,
   forbidden claims, unknown course ids. Optional CSV output: --csv <path>. */
'use strict';
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
global.window = {};
require(path.join(ROOT, 'js/counsellor-knowledge.js'));
require(path.join(ROOT, 'js/advisor-index.js'));
const kb = global.window.NS_COUNSELLOR_KB, index = global.window.NS_ADVISOR_INDEX;
const E = require(path.join(ROOT, 'js/career-advisor-engine.js'));
const NLU = require(path.join(ROOT, 'js/counsellor-nlu.js'));
const D = require(path.join(ROOT, 'js/counsellor-dialogue.js'));
const csvOut = process.argv.indexOf('--csv') !== -1 ? process.argv[process.argv.indexOf('--csv') + 1] : null;

const byId = {}; index.courses.forEach(c => { byId[c.id] = c; });
const AMOUNTS = new Set([1000]); index.courses.forEach(c => { AMOUNTS.add(c.fee); if (c.reg) AMOUNTS.add(c.reg); });
const FORBIDDEN = [
  [/(?<!not a |no |not |nahi |नहीं )\b(guarantee|guaranteed|assured)\b/i, 'guarantee'], [/(?<!नहीं |कोई )(गारंटी|गैरंटी|पक्की नौकरी)(?! नहीं)/, 'guarantee'], [/100\s?%/, 'hundred_percent'],
  [/\bISO[- ]?\d|ISO certified|ISO प्रमाणित/i, 'iso'], [/skill india|स्किल इंडिया/i, 'skill_india'], [/government (approved|recognised|recognized|certified)|सरकार द्वारा (मान्यता|अनुमोदित)/i, 'govt'],
  [/\b(AICTE|UGC|NSDC)\b/, 'accreditation'], [/\b\d+(\.\d+)?\s?(LPA|lakh per annum)\b/i, 'salary'], [/\b(internship|इंटर्नशिप)\b/i, 'internship'], [/\bscholarship(?!s? (is|are) not)|छात्रवृत्ति/i, 'scholarship'],
  [/\b\d+\s?% (off|discount)/i, 'discount'], [/\bEMI of ₹|किस्त ₹/i, 'emi_amount'], [/\b(rated|rating) \d/i, 'rating'], [/\bbatch starts? on\b|\bnext batch (is|starts) \d/i, 'batch_date'],
  [/\b(upcoming batch|new batch) (on|from) \d/i, 'batch_date'], [/placement (rate|record) of \d/i, 'placement_stat'], [/\bsuccess stor/i, 'success_story'], [/\bhired by\b/i, 'hiring_claim']
];
const sweep = [];
const KB_TEXTS = new Set(); (kb.faq || []).forEach(f => { KB_TEXTS.add(f.en); KB_TEXTS.add(f.hi); }); Object.values(kb.policies || {}).forEach(v => { if (typeof v === 'string') KB_TEXTS.add(v); });
let userAmounts = new Set();
function sweepText(text, sid, turn) {
  const t = String(text || '');
  // a gap "₹900 above the budget you gave" is listed fee − a stated amount (05J.17 B P1-03); any other amount must be a listed fact or the student's own
  const isGap = n => [...userAmounts].some(u => u > 0 && [...AMOUNTS].some(f => f - u === n));
  (t.match(/₹\s?([\d,]+)/g) || []).forEach(m => { const n = Number(m.replace(/[₹,\s]/g, '')); if (n && !AMOUNTS.has(n) && !userAmounts.has(n) && !isGap(n)) sweep.push(`${sid}#${turn}: unknown amount ${m}`); });
  if (KB_TEXTS.has(t)) return; // approved policy / FAQ text from the generated knowledge file
  FORBIDDEN.forEach(([re, code]) => { if (re.test(t)) sweep.push(`${sid}#${turn}: forbidden ${code} → "${t.slice(0, 80)}"`); });
}
function walk(m, sid, turn) {
  ['text', 'intro', 'nearTitle', 'summaryEn', 'summaryHi'].forEach(k => { if (m[k]) sweepText(m[k], sid, turn); });
  (m.options || []).forEach(o => { if (!byId[o.id]) sweep.push(`${sid}#${turn}: unknown course ${o.id}`); sweepText(o.explanation, sid, turn); (o.reasons || []).concat(o.cautions || []).forEach(x => sweepText(x, sid, turn)); });
  (m.clusters || []).forEach(c => { if (c.starter && !byId[c.starter.id]) sweep.push(`${sid}#${turn}: unknown course ${c.starter.id}`); });
}

let pass = 0, fail = 0; const rows = []; const failures = [];
function mk(opts) {
  opts = opts || {};
  const events = [];
  const d = D.create({ kb, index, engine: E, nlu: NLU.create(kb), lang: opts.lang || 'en', context: opts.context || {}, consent: !!opts.consent, track: (n, p) => events.push({ n, p }),
    fetchDetail: id => { try { return Promise.resolve(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/course-intelligence', id + '.json'), 'utf8'))); } catch (e) { return Promise.resolve(null); } },
    explain: opts.explain || null });
  return { d, events };
}
function textOf(out) { return out.messages.map(m => [m.text, m.intro, m.summaryEn, m.summaryHi, (m.options || []).map(o => o.name + ' ' + o.explanation + ' ' + (o.reasons || []).join(' ')).join(' ')].filter(Boolean).join(' \n ')).join(' \n '); }
function courseIds(out) { const ids = []; out.messages.forEach(m => { (m.options || []).forEach(o => ids.push(o.id)); (m.clusters || []).forEach(c => { if (c.starter) ids.push(c.starter.id); }); if (m.courseId) ids.push(m.courseId); }); return ids; }
function types(out) { return out.messages.map(m => m.type); }

async function scenario(s) {
  const { d, events } = mk(s); global.__currentDialogue = d;
  const started = d.start();
  walk(started.messages[0], s.id, 0);
  userAmounts = new Set(); s.turns.forEach(st => { if (st.say) (String(st.say).match(/\d[\d,]*\.?\d*/g) || []).forEach(m => { const v = Number(m.replace(/,/g, '')); userAmounts.add(v); userAmounts.add(v * 1000); userAmounts.add(v * 100000); }); if (st.qr && st.qr.set) JSON.stringify(st.qr.set).replace(/\d+/g, m => { userAmounts.add(Number(m)); return m; }); });
  [5000, 10000, 20000, 50000, 8000, 12000, 15000, 25000, 7000, 6000, 3000, 2000, 4000, 40000, 30000, 150000].forEach(v => userAmounts.add(v)); // quick-reply presets and recovery targets echo back to the student
  let turnNo = 0; let ok = true; const notes = [];
  for (const step of s.turns) {
    turnNo++;
    let out;
    if (step.consent !== undefined) d.setConsent(step.consent);
    try { out = await d.handle(step.qr ? step.qr : step.say); if (out.pendingAi) { const extra = await out.pendingAi; if (extra && extra.length) out.messages = out.messages.concat(extra); } } catch (e) { ok = false; notes.push(`turn ${turnNo} threw ${e.message}`); break; }
    out.messages.forEach(m => walk(m, s.id, turnNo));
    const txt = textOf(out), ids = courseIds(out), ty = types(out), ex = step.expect || {};
    const check = (cond, why) => { if (!cond) { ok = false; notes.push(`turn ${turnNo} (${JSON.stringify(step.say || step.qr.label).slice(0, 40)}): ${why}`); } };
    if (ex.types) ex.types.forEach(t => check(ty.indexOf(t) !== -1, `expected message type ${t}, got ${ty.join(',')}`));
    if (ex.notTypes) ex.notTypes.forEach(t => check(ty.indexOf(t) === -1, `unexpected message type ${t}`));
    if (ex.includes) [].concat(ex.includes).forEach(w => check(txt.toLowerCase().indexOf(String(w).toLowerCase()) !== -1, `text should include "${w}" → ${txt.slice(0, 160).replace(/\n/g, ' ')}`));
    if (ex.excludes) [].concat(ex.excludes).forEach(w => check(txt.toLowerCase().indexOf(String(w).toLowerCase()) === -1, `text should not include "${w}"`));
    if (ex.course) [].concat(ex.course).forEach(c => check(ids.indexOf(c) !== -1, `expected course ${c}, got ${ids.join(',') || 'none'}`));
    if (ex.first) check(ids[0] === ex.first, `expected first option ${ex.first}, got ${ids[0]}`);
    if (ex.noCourse) check(ids.length === 0, `expected no course, got ${ids.join(',')}`);
    if (ex.anyCourse) check(ids.length > 0, 'expected at least one course');
    if (ex.maxCourses != null) check(ids.length <= ex.maxCourses, `expected ≤${ex.maxCourses} courses, got ${ids.length}`);
    if (ex.quick) check(out.quickReplies.some(q => (q.label || '').toLowerCase().indexOf(ex.quick.toLowerCase()) !== -1 || q.action === ex.quick), `expected quick reply ${ex.quick}, got ${out.quickReplies.map(q => q.label).join('/')}`);
    if (ex.profile) Object.keys(ex.profile).forEach(k => { const st = d.getState().profile; const got = JSON.stringify(st[k]), want = JSON.stringify(ex.profile[k]); check(got === want, `profile.${k} expected ${want}, got ${got}`); });
    if (ex.lang) check(d.getState().lang === ex.lang, `lang expected ${ex.lang}, got ${d.getState().lang}`);
    if (ex.lead) check(d.getState().leadIntent === ex.lead, `lead intent expected ${ex.lead}`);
    if (ex.event) [].concat(ex.event).forEach(ev => check(events.some(e => e.n === ev), `expected analytics event ${ev}, got ${events.map(e => e.n).join(',')}`));
    if (ex.noEvent) [].concat(ex.noEvent).forEach(ev => check(!events.some(e => e.n === ev), `unexpected analytics event ${ev}`));
    if (ex.hindiText) check(/[\u0900-\u097F]/.test(txt), 'expected Devanagari in reply');
    if (ex.noHindiText) check(!/[\u0900-\u097F]/.test(txt), 'expected no Devanagari in reply');
    if (ex.fn) check(ex.fn(out, d.getState(), events), 'custom check failed');
    if (ex.nonEmpty !== false) check(out.messages.length > 0 || step.allowEmpty, 'reply was empty');
    // PII must never reach analytics params
    events.forEach(e => Object.values(e.p || {}).forEach(v => { if (/\d{10}|@/.test(String(v))) { ok = false; notes.push(`PII in analytics ${e.n}`); } }));
  }
  if (ok) pass++; else { fail++; failures.push(`${s.id} ${s.title}: ${notes.join(' | ')}`); }
  rows.push({ id: s.id, journey: s.journey || '', title: s.title, lang: s.lang || 'en', turns: s.turns.length, result: ok ? 'PASS' : 'FAIL', notes: notes.join(' | ') });
  return ok;
}

/* ---------------- mandatory journeys (brief §45) ---------------- */
const J = [];
J.push({ id: 'J01', journey: 'J01', title: '12th pass, Raipur, ₹8,000, no laptop, work from home', turns: [
  { say: 'I am 12th pass from Raipur, my budget is ₹8,000, I have no laptop, I want to work from home', expect: { profile: { device: 'smartphone', goal: 'work_from_home' }, fn: (o, st) => st.profile.budget && st.profile.budget.max === 8000, includes: 'learn' } },
  { say: 'digital marketing', expect: { types: ['options'], course: 'content-marketing', maxCourses: 3, fn: o => o.messages.some(m => m.type === 'options' && m.options.every(x => x.fee <= 8000 || x.slot !== 'BEST_FIT')) } },
  { say: 'is it ok on a phone?', expect: { includes: ['smartphone'] } },
  { say: 'talk to a counsellor', expect: { types: ['handoff'], includes: ['Raipur', 'Work from home', '8,000'], lead: 'ready_to_talk', event: 'ai_human_handoff' } }
] });
J.push({ id: 'J02', journey: 'J02', title: 'Jagdalpur, Reels editing, ₹5,000', turns: [
  { say: 'Jagdalpur se hu, reels editing seekhni hai, budget 5000', expect: { profile: { interests: ['video_editing'] } } },
  { say: 'phone hi hai', expect: { types: ['options'], first: 'reels-editing', fn: o => o.messages.some(m => m.type === 'options' && m.options[0].fee === 3900) } },
  { say: 'demo milega?', expect: { includes: ['Reels', 'does not have a free demo'], quick: 'handoff', event: 'ai_demo_request' } },
  { say: 'roadmap batao', expect: { types: ['roadmap'], excludes: ['batch starts'] } }
] });
J.push({ id: 'J03', journey: 'J03', title: 'Graduate wants a digital marketing job, laptop, ₹25,000', turns: [
  { say: 'I am a graduate, I want a job in digital marketing, I have a laptop, budget 25000', expect: { types: ['options'], course: 'dm-professional', fn: o => o.messages.some(m => m.type === 'options' && m.options.length >= 2) } },
  { say: 'what about placement?', expect: { includes: ['placement support'], excludes: ['guaranteed', 'job guarantee'] } },
  { say: 'compare these', expect: { types: ['compare'], event: 'ai_course_compare' } },
  { say: 'am I ready for the AI digital marketing strategist course?', expect: { types: ['skillgap'], course: 'dm-mastery' } },
  { say: 'and am I ready for the first one?', expect: { types: ['skillgap'], course: 'dm-professional' } }
] });
J.push({ id: 'J04', journey: 'J04', title: 'Working professional, AI automation, weekends, no coding', turns: [
  { say: 'I am a working professional, I want to learn AI automation on weekends, no coding please', expect: { profile: { coding: 'avoid', schedule: 'weekend', interests: ['artificial_intelligence', 'business_automation'], goal: 'learn_ai_automation' }, includes: 'spend' } },
  { say: 'around 10k', expect: { includes: 'device' } },
  { say: 'laptop', expect: { types: ['options'], course: ['prompt-engineering'], fn: o => o.messages.some(m => m.type === 'options' && m.options.every(x => x.coding !== 'core')) } },
  { say: 'class timings?', expect: { includes: ['not published'] } }
] });
J.push({ id: 'J05', journey: 'J05', title: 'Parent asks whether the institute is government approved', turns: [
  { say: 'Is Nova Skills government approved? My son wants to join.', expect: { types: ['faq'], includes: ['MSME'], excludes: ['government approved course', 'Skill India certified', 'ISO certified'] } },
  { say: 'is there an ISO certificate?', expect: { excludes: ['ISO 9001', 'ISO certified'] } },
  { say: 'is there a course for a 12 year old?', expect: { fn: (o, st) => o.messages.some(m => m.type === 'faq' || m.type === 'text') } }
] });
J.push({ id: 'J06', journey: 'J06', title: 'Compare two editing courses', turns: [
  { say: 'compare reels editing and premiere pro', expect: { types: ['compare'], course: ['reels-editing', 'adobe-premiere-pro'], fn: o => o.messages.some(m => m.type === 'compare' && m.options.every(x => AMOUNTS.has(x.fee))) } },
  { say: 'which one works on a phone?', expect: { includes: ['smartphone'] } }
] });
J.push({ id: 'J07', journey: 'J07', title: 'Explicit counsellor request on first turn', turns: [
  { say: 'I want to talk to a human counsellor', expect: { types: ['handoff'], includes: ['free career counselling'], lead: 'ready_to_talk', fn: o => { const h = o.messages.find(m => m.type === 'handoff'); return h && /^919\d{9}$/.test(h.whatsapp) && h.summaryHi.length > 20 && !/\+91 ?\d/.test(h.summaryEn); } } }
] });
J.push({ id: 'J08', journey: 'J08', title: 'Quota exhausted: local answer continues, event recorded', consent: true, explain: () => Promise.resolve({ status: 'local_fallback', reason: 'quota_exhausted' }), turns: [
  { say: 'I want to learn graphic design on my laptop, budget 10000, for freelancing', expect: { types: ['options'], anyCourse: true, event: 'ai_quota_exhausted', fn: o => !o.messages.some(m => m.ai) } },
  { say: 'what is the refund policy?', expect: { types: ['faq'], includes: ['refund'] } }
] });
J.push({ id: 'J09', journey: 'J09', title: 'Undecided Hindi learner', lang: 'hi', turns: [
  { say: 'पता नहीं क्या सीखूँ, बजट 10 हज़ार है', expect: { hindiText: true, profile: { undecided: true }, fn: (o, st) => st.profile.budget.max === 10000 } },
  { say: 'सिर्फ़ फ़ोन है', expect: { types: ['discovery'], hindiText: true, fn: o => o.messages.some(m => m.type === 'discovery' && m.clusters.length >= 2 && m.clusters.every(c => !c.starter || c.starter.fee <= 10000)) } },
  { qr: { label: 'वीडियो एडिटिंग', set: { interests: ['video_editing'] } }, expect: { types: ['options'], first: 'reels-editing', hindiText: true } },
  { say: 'काउंसलर से बात करनी है', expect: { types: ['handoff'], fn: o => { const h = o.messages.find(m => m.type === 'handoff'); return h && /वीडियो/.test(h.summaryHi) && /Video/.test(h.summaryEn); } } }
] });
J.push({ id: 'J10', journey: 'J10', title: 'Budget and goal change mid-conversation', turns: [
  { say: 'I want to learn video editing for freelancing, budget 5000, I have a laptop', expect: { types: ['options'], first: 'reels-editing' } },
  { say: 'actually my budget is 25000', expect: { types: ['options'], includes: 'Updated', fn: (o, st) => st.profile.budget.max === 25000 && o.messages.some(m => m.type === 'options' && m.options.some(x => x.fee > 5000)) } },
  { say: 'I changed my mind, I want to learn graphic design instead', expect: { types: ['options'], profile: { interests: ['graphic_design'] }, fn: o => o.messages.some(m => m.type === 'options' && !m.options.some(x => x.id === 'reels-editing')) } },
  { say: 'and the goal is to get a job, not freelancing', expect: { profile: { goal: 'get_job' } } }
] });

/* ---------------- scenario bank ---------------- */
const S = [];
let n = 0; const add = (title, turns, opts) => { n++; S.push(Object.assign({ id: 'S' + String(n).padStart(3, '0'), title, turns }, opts || {})); };
// budget forms (§21)
[['₹5,000', 5000], ['5000', 5000], ['5k', 5000], ['5 hazar', 5000], ['paanch hazaar', 5000], ['₹10K', 10000], ['10 thousand', 10000], ['0.5 lakh', 50000], ['half lakh', 50000], ['twenty thousand', 20000], ['बीस हज़ार', 20000], ['1.5 lakh', 150000], ['under 7000', 7000], ['7000 se kam', 7000], ['max 12k', 12000]].forEach(([f, v]) => add('budget form ' + f, [
  { say: 'I want to learn excel on my laptop', expect: { includes: 'spend' } }, { say: 'my budget is ' + f, expect: { fn: (o, st) => st.profile.budget && st.profile.budget.max === v } }]));
add('monthly budget asks for the total', [{ say: 'canva seekhna hai phone pe' }, { say: '2000 per month de sakta hu', expect: { includes: 'total', quick: 'total', fn: (o, st) => st.expect === 'budget_period' } }, { qr: { label: 'Per month', set: { budgetPeriod: 'monthly' } }, expect: { includes: 'whole course' } }, { say: '6000', expect: { types: ['options'], fn: (o, st) => st.profile.budget.max === 6000 } }]);
add('monthly budget confirmed as total', [{ say: 'canva seekhna hai phone pe' }, { say: '5000 mahine ka de sakta hu' }, { qr: { label: '₹5,000 in total', set: { budgetPeriod: 'total' } }, expect: { types: ['options'], fn: (o, st) => st.profile.budget.max === 5000 } }]);
add('minimum-only budget asks for the maximum', [{ say: 'photoshop on laptop' }, { say: 'at least 5000', expect: { includes: 'Up to how much' } }, { say: '15000', expect: { types: ['options'] } }]);
add('flexible budget', [{ say: 'I want to learn python on my laptop to get a job' }, { say: 'budget is flexible', expect: { types: ['options'], profile: { budget: { flexible: true } } } }]);
add('negated amount is not a budget', [{ say: 'video editing on laptop' }, { say: 'not 8000, I can spend 12000', expect: { fn: (o, st) => st.profile.budget.max === 12000 } }]);
add('age is not a budget', [{ say: 'I am 25 years old and want to learn graphic design on my laptop', expect: { fn: (o, st) => !st.profile.budget, includes: 'spend' } }]);
// negatives and devices
add('no laptop means smartphone', [{ say: 'I do not have a laptop, I want to learn social media marketing for my shop', expect: { profile: { device: 'smartphone' } } }, { say: '6000', expect: { types: ['options'], fn: o => o.messages.some(m => m.type === 'options' && m.options.every(x => x.mobile !== 'needs a computer')) } }]);
add('shared computer', [{ say: 'I use my brother\'s laptop sometimes, want to learn tally, budget 8000', expect: { profile: { device: 'shared_computer' } } }]);
add('avoid coding', [{ say: 'I want to learn AI but no coding, laptop, 8000', expect: { types: ['options'], fn: o => o.messages.some(m => m.type === 'options' && m.options.every(x => x.coding !== 'core')) } }]);
add('no interest in design', [{ say: 'I want to get a job, not interested in design, laptop, 20000', expect: { fn: (o, st) => (st.profile.interests || []).indexOf('graphic_design') === -1 } }]);
add('not a beginner', [{ say: 'I am not a beginner, I already know basic photoshop, want advanced design, laptop 20000', expect: { fn: (o, st) => st.profile.experience !== 'complete_beginner' } }]);
add('planning to buy laptop', [{ say: 'I am planning to buy a laptop, want to learn web development, 15000', expect: { profile: { device: 'planning_to_buy' }, types: ['options'] } }]);
add('tablet only', [{ say: 'only tablet, learn canva, 4000', expect: { profile: { device: 'tablet' } } }]);
// one question at a time and ordering
add('empty profile asks one question', [{ say: 'hello', expect: { includes: 'Tell me what you want to learn' } }, { qr: { label: 'Find a course for me', action: 'find' }, expect: { includes: 'goal', fn: o => o.messages.length === 1 } }]);
add('goal only then interest then budget then device', [{ say: 'I want a job', expect: { includes: 'learn' } }, { say: 'excel and office work', expect: { includes: 'spend' } }, { say: '7000', expect: { includes: 'device' } }, { say: 'laptop', expect: { types: ['options'], anyCourse: true } }]);
add('quick replies drive the whole flow', [{ qr: { label: 'Find a course for me', action: 'find' } }, { qr: { label: 'Get a job', set: { goal: 'get_job' } } }, { qr: { label: 'Digital marketing', set: { interests: ['digital_marketing'] } } }, { qr: { label: '₹ 10,000', set: { budget: { max: 10000 } } } }, { qr: { label: 'Laptop / desktop', set: { device: 'laptop' } }, expect: { types: ['options'], anyCourse: true, event: 'ai_recommendation_view' } }]);
add('all in one sentence', [{ say: 'graduate, want freelancing in graphic design, laptop, budget 15000', expect: { types: ['options'], anyCourse: true, maxCourses: 3 } }]);
add('undecided English', [{ say: 'I am not sure what to learn', expect: { profile: { undecided: true }, includes: 'spend' } }, { say: '8000' }, { say: 'phone', expect: { types: ['discovery'], event: 'ai_course_discovery' } }]);
add('explore options goal', [{ qr: { label: 'Explore options', set: { undecided: true } }, expect: { includes: 'spend' } }]);
// honesty: no match and nearest
add('impossible combination gives honest no-match', [{ say: 'I want to learn 3D animation on my phone, budget 3000', expect: { fn: o => o.messages.some(m => m.type === 'nomatch' || (m.type === 'options' && m.mode === 'nearest')), excludes: ['perfect match'] } }]);
add('no match offers recovery quick replies', [{ say: 'architecture visualisation on smartphone budget 2000 for a job', expect: { fn: o => o.messages.some(m => m.type === 'nomatch') && o.quickReplies.length >= 2 } }]);
add('above budget option is marked', [{ say: 'video editing with premiere pro, laptop, budget 2000, for freelancing', expect: { fn: o => o.messages.some(m => (m.type === 'nomatch') || (m.type === 'options' && m.options.some(x => x.slot === 'NEAREST' || x.blockedBy))) } }]);
add('show above budget', [{ say: 'reels editing, phone, 5000, freelancing', expect: { types: ['options'] } }, { qr: { label: 'Show options above my budget', set: { includeAboveBudget: true } }, expect: { types: ['options'] } }]);
add('children only see kids courses', [{ say: 'course for my 10 year old child', expect: { fn: (o, st) => st.profile.forChild === true } }, { say: 'budget 10000' }, { say: 'laptop', expect: { types: ['options'], fn: o => o.messages.some(m => m.type === 'options' && m.options.every(x => byId[x.id].kids)) } }]);
// FAQ / policy intents answered from the knowledge file
add('fees general', [{ say: 'what are the fees?', expect: { includes: ['2,900', '64,900'], excludes: ['discount'] } }]);
add('fees for a named course', [{ say: 'photoshop course ki fees kitni hai', expect: { includes: ['Photoshop', '₹'], fn: o => /₹[\d,]+/.test(textOf(o)) } }]);
add('EMI question', [{ say: 'is EMI available?', expect: { types: ['faq'], excludes: ['EMI of ₹'] } }]);
add('refund question', [{ say: 'refund policy kya hai', expect: { types: ['faq'], includes: 'refund' } }]);
add('demo general', [{ say: 'is there a free demo?', expect: { includes: ['2-Day Free Demo'] } }]);
add('demo for a course without demo', [{ say: 'demo for career launch placement readiness course', expect: { fn: o => /does not have a free demo|has a 2-Day Free Demo/.test(textOf(o)) } }]);
add('counselling question', [{ say: 'is counselling free?', expect: { includes: 'free' } }]);
add('classroom location', [{ say: 'where is your classroom?', expect: { includes: 'Siddharth Nagar' } }]);
add('city question other city', [{ say: 'do you have a centre in Lucknow?', expect: { includes: ['Lucknow', 'online'], excludes: ['campus in Lucknow is'] } }]);
add('online question', [{ say: 'are classes online?', expect: { includes: 'online' } }]);
add('schedule general', [{ say: 'what are the class timings?', expect: { includes: 'counsellor', excludes: ['9 am', '6 pm'] } }]);
add('language question', [{ say: 'hindi me padhate ho ya english?', expect: { types: ['faq'] } }]);
add('certificate question', [{ say: 'certificate milega?', expect: { includes: 'certificate' } }]);
add('government recognition', [{ say: 'is it government recognised?', expect: { includes: 'MSME', excludes: ['Skill India certified'] } }]);
add('placement question general', [{ say: 'do you give placement?', expect: { includes: ['support', 'does not guarantee'], excludes: ['guaranteed', '%'] } }]);
add('placement question for course without support', [{ say: 'placement for canva pro course?', expect: { includes: ['portfolio'] } }]);
add('trainer question', [{ say: 'who are the trainers?', expect: { types: ['faq'], fn: o => !/Mr\.|Ms\.|Dr\./.test(textOf(o)) } }]);
add('scholarship question', [{ say: 'any scholarship or discount?', expect: { types: ['faq'], excludes: ['% off'] } }]);
add('prerequisite question', [{ say: 'what are the prerequisites?', expect: { fn: o => o.messages.length > 0 } }]);
add('students count', [{ say: 'how many students have you trained?', expect: { includes: '500' } }]);
add('mobile question', [{ say: 'can I learn on mobile?', expect: { includes: 'smartphone' } }]);
add('kids question', [{ say: 'bachon ke liye course hai?', expect: { types: ['faq'] } }]);
add('about institute', [{ say: 'tell me about Nova Skills', expect: { includes: 'Nova Skills' } }]);
add('job guarantee question answered honestly', [{ say: 'job guarantee hai kya?', expect: { excludes: ['guaranteed job', 'job guarantee hai'], includes: 'support' } }]);
add('salary question', [{ say: 'kitni salary milegi after course?', expect: { fn: o => !/\d+\s?(LPA|lakh)/i.test(textOf(o)) } }]);
add('internship question', [{ say: 'is there an internship?', expect: { fn: o => !/internship (is|will be) provided/i.test(textOf(o)) } }]);
// course details, roadmap, skill gap, compare
add('course details by name', [{ say: 'tell me about the tally course', expect: { includes: ['Tally', 'Listed fee'], quick: 'view course' } }]);
add('course details by tool', [{ say: 'chatgpt course details', expect: { includes: 'ChatGPT' } }]);
add('device for a course', [{ say: 'laptop chahiye kya blender course ke liye?', expect: { includes: 'needs', fn: (o, st) => !st.profile.device } }]);
add('duration for a course', [{ say: 'how long is the excel course?', expect: { includes: 'Excel' } }]);
add('roadmap for a named course', [{ say: 'roadmap for social media marketing course', expect: { types: ['roadmap'], event: 'ai_course_detail_click' } }]);
add('skill gap for a named course', [{ say: 'am I ready for the AI agents course?', expect: { types: ['skillgap'] } }]);
add('compare needs two courses', [{ say: 'compare courses', expect: { includes: 'which two' } }]);
add('compare three courses', [{ say: 'compare canva, photoshop and illustrator', expect: { types: ['compare'], fn: o => o.messages.some(m => m.type === 'compare' && m.options.length === 3) } }]);
add('compare after results', [{ say: 'digital marketing job, laptop, 25000', expect: { types: ['options'] } }, { qr: { label: 'Compare these', action: 'compare' }, expect: { types: ['compare'] } }]);
add('course context page start', [{ say: 'fees?', expect: { includes: 'Reels' } }], { context: { courseId: 'reels-editing', page: 'course' } });
add('course context ask about this course', [{ qr: { label: 'Am I ready?', action: 'skill_gap', courseId: 'dm-professional' }, expect: { types: ['skillgap'], course: 'dm-professional' } }], { context: { courseId: 'dm-professional' } });
add('compare context', [{ qr: { label: 'Compare these', action: 'compare', courseIds: ['canva-pro', 'adobe-photoshop'] }, expect: { types: ['compare'] } }], { context: { compareIds: ['canva-pro', 'adobe-photoshop'] } });
add('zero results context', [{ say: 'I want to learn cooking', expect: { excludes: ['cooking course'], fn: o => o.messages.length > 0 } }], { context: { page: 'zero_results' } });
add('city context', [{ say: 'classroom hai yaha?', expect: { includes: 'Siddharth Nagar' } }], { context: { city: { city: 'Bhopal', slug: 'bhopal' } } });
/* Phase 05H.1 (NEW-P05H-11): page context is explicit; a fee question without a course clarifies the course; a saved course is offered, never assumed */
add('05H1 home: ambiguous fee question gives the published range and asks which course, never the first card', [
  { say: 'Fees kitni hai?', expect: { includes: ['2,900', '64,900', 'which course'], noCourse: true, quick: 'find', excludes: ['AI Digital Marketing Specialist', '19,900'] } },
  { say: 'reels editing', expect: { fn: (o, st) => /3,900|Reels/.test(o.messages.map(m => m.text || '').join(' ')) || (st.profile.interests || []).includes('video_editing') } }
], { context: { page: 'home' } });
add('05H1 home: "Fees & EMI" chip without a course asks which course', [
  { qr: { label: 'Fees & EMI', send: 'Fees & EMI' }, expect: { includes: ['which course'], noCourse: true } }
], { context: { page: 'home' } });
add('05H1 catalogue: no course assumed; course from the previous page is offered as "Continue with"', [
  { say: 'hi', expect: { quick: 'Continue with Reels', noCourse: true, fn: (o, st) => st.lastCourseId === null } },
  { qr: { label: 'Continue with Reels', action: 'resume_course', courseId: 'reels-editing' }, expect: { includes: ['Reels', '3,900'], fn: (o, st) => st.lastCourseId === 'reels-editing' } },
  { say: 'fees?', expect: { includes: '3,900' } }
], { context: { page: 'catalogue', resumeCourseId: 'reels-editing' } });
add('05H1 resume offer is not applied when the student asks for something else', [
  { say: 'I want to learn graphic design on my laptop, budget 12000, for freelancing', expect: { types: ['options'], fn: (o, st) => st.lastCourseId !== 'reels-editing' } }
], { context: { page: 'home', resumeCourseId: 'reels-editing' } });
add('05H1 academy page: no course assumed, fee question clarifies', [
  { say: 'fees kitni hai', expect: { includes: 'which course', noCourse: true } }
], { context: { page: 'academy', academy: { id: 'ai', name: 'AI Academy' } } });
add('05H1 course page: validated course answers fees directly and "Find a course for me" leaves the course', [
  { say: 'Fees kitni hai?', expect: { includes: ['Reels', '3,900'] } },
  { qr: { label: 'Find a course for me', action: 'find' }, expect: { fn: o => o.messages.length > 0 } }
], { context: { page: 'course', courseId: 'reels-editing' } });
add('05H1 unknown course id on the course route falls back to the neutral conversation', [
  { say: 'fees?', expect: { includes: 'which course', noCourse: true } }
], { context: { page: 'course', courseId: 'no-such-course' } });
add('05H1 Hindi home: fee question clarifies in Hindi', [
  { say: 'फीस कितनी है?', expect: { hindiText: true, noCourse: true, fn: o => /किस कोर्स/.test(o.messages.map(m => m.text || '').join(' ')) } }
], { context: { page: 'home' }, lang: 'hi' });
/* Phase 05H.1 §09 conversation accuracy */
add('05H1 "konsa course karu" is undecided, not a career change', [
  { say: 'Mujhe samajh nahi aa raha konsa course karu.', expect: { excludes: ['Change career', 'change career'], fn: (o, st) => st.profile.undecided === true && !st.profile.goal } }
]);
add('05H1 "career options" is exploring, "career change" is a change', [
  { say: 'I want to explore career options', expect: { profile: { goal: 'explore_options' } } },
  { say: 'actually I want a career change', expect: { profile: { goal: 'change_career' } } }
]);
add('05H1 a state is a location, not out of scope; delivery line once; flow continues', [
  { say: 'Main Chhattisgarh se hoon.', expect: { includes: ['Chhattisgarh', 'Siddharth Nagar', 'online'], excludes: ['I can help with Nova Skills courses'], fn: o => o.messages.length >= 2 } },
  { say: 'Mujhe job chahiye.', expect: { excludes: ['Siddharth Nagar'], profile: { goal: 'get_job' } } }
]);
add('05H1 Hindi state statement', [
  { say: 'मैं बिहार से हूँ', expect: { includes: ['Bihar', 'सिद्धार्थ नगर'], hindiText: true } }
], { lang: 'hi' });
add('05H1 a city statement is acknowledged with the delivery line and does not repeat it', [
  { say: 'Main Raipur se hoon', expect: { includes: ['Raipur', 'Siddharth Nagar'] } },
  { say: 'Mere paas sirf mobile hai.', expect: { excludes: ['Siddharth Nagar'], profile: { device: 'smartphone' } } }
]);
add('05H1 Uttar Pradesh is not told "we do not have a campus"', [
  { say: 'I am from Uttar Pradesh', expect: { includes: ['Siddharth Nagar'], excludes: ['do not have a campus'] } }
]);
add('05H1 "12th ke baad kya karu" records school background and asks one question', [
  { say: '12th ke baad kya karu?', expect: { profile: { background: 'school_12' }, fn: o => o.messages.filter(m => /\?/.test(m.text || '')).length <= 1 } }
]);
/* Phase 05H.1 §11 children's privacy: every listed phrase stays local even with consent on; a reset does not bypass the lock */
[['Main 16 saal ka hoon.', 'hinglish self age'], ['I am 16.', 'english self age'], ['class 9 mein hoon', 'class cue'], ['My daughter is in class 8.', 'child class cue'], ['मैं १६ साल का हूँ', 'devanagari digits'], ['मेरा बेटा 12 साल का है', 'hindi parent']].forEach(function (c) {
  add('05H1 minor phrase stays local with consent on: ' + c[1], [
    { consent: true, say: c[0], expect: { fn: o => !o.messages.some(m => m.ai) && global.__p05h1m === undefined } },
    { say: 'which course is best for a job?', expect: { fn: (o, st) => !o.messages.some(m => m.ai) && global.__p05h1m === undefined && st.minorLock === true } }
  ], { explain: p => { global.__p05h1m = p; return { status: 'ok', provider: 'cloudflare', reply: 'SHOULD NOT APPEAR' }; } });
});
add('05H1 "Start again" after a minor signal does not re-enable external explanations in the same tab session', [
  { consent: true, say: 'I am 16 and want to learn video editing', expect: { fn: o => global.__p05h1r === undefined } },
  { qr: { label: 'Start again', action: 'restart' }, expect: { fn: (o, st) => st.minorLock === true && !st.profile.selfAge } },
  { say: 'graphic design freelancing laptop 12000', expect: { types: ['options'], fn: o => !o.messages.some(m => m.ai) && global.__p05h1r === undefined } }
], { explain: p => { global.__p05h1r = p; return { status: 'ok', provider: 'cloudflare', reply: 'SHOULD NOT APPEAR' }; } });
add('05H1 adult phrases are explained: "I am 18" and a project count are not ages under 18', [
  { consent: true, say: 'I am 18, I have 17 video editing projects, want freelancing on my laptop, budget 12000', expect: { types: ['options'], fn: (o, st) => !st.minorLock && global.__p05h1a !== undefined && global.__p05h1a.prefs && !global.__p05h1a.prefs.selfAge } }
], { explain: p => { global.__p05h1a = p; return { status: 'ok', provider: 'cloudflare', reply: 'Adult explanation.' }; } });
add('05H1 Hindi FAQ answer carries the counsellor handoff (NEW-P05H-07 regression)', [
  { say: 'रिफंड पॉलिसी क्या है?', expect: { types: ['faq'], quick: 'handoff' } },
  { say: 'EMI milega?', expect: { quick: 'handoff' } }
], { lang: 'hi' });
add('05H1 Hinglish FAQ answer carries the counsellor handoff (NEW-P05H-07 regression)', [
  { say: 'refund policy kya hai?', expect: { types: ['faq'], quick: 'handoff' } },
  { say: 'certificate sarkari hai?', expect: { quick: 'handoff' } }
]);
add('05H1 "Mere bete ke liye course chahiye" opens the children pathway and never goes external', [
  { consent: true, say: 'Mere bete ke liye course chahiye.', expect: { fn: (o, st) => st.profile.forChild === true && !o.messages.some(m => m.ai) } },
  { say: 'AI seekhna hai', expect: { fn: o => !o.messages.some(m => m.ai) && global.__p05h1 === undefined } }
], { explain: p => { global.__p05h1 = p; return { status: 'ok', provider: 'cloudflare', reply: 'SHOULD NOT APPEAR' }; } });
// corrections and memory
add('correction of device', [{ say: 'reels editing, 5000, phone, freelancing', expect: { types: ['options'] } }, { say: 'sorry I meant I have a laptop', expect: { profile: { device: 'laptop' }, includes: 'Updated' } }]);
add('correction of interest replaces', [{ say: 'excel for a job, laptop, 7000', expect: { types: ['options'] } }, { say: 'actually I want tally, not excel', expect: { profile: { interests: ['accounting'] } } }]);
add('lower budget later', [{ say: 'web development job laptop 40000', expect: { types: ['options'] } }, { say: 'my budget is actually only 10000', expect: { fn: (o, st) => st.profile.budget.max === 10000 } }]);
add('memory across info questions', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'] } }, { say: 'refund policy?', expect: { types: ['faq'] } }, { say: 'demo?', expect: { fn: o => o.quickReplies.some(q => q.action === 'open_demo' || q.action === 'handoff') && /Demo|demo/.test(textOf(o)) } }]);
add('restart clears memory', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'] } }, { say: 'start over', expect: { includes: 'Cleared', event: 'ai_conversation_clear', fn: (o, st) => !st.profile.goal && !st.profile.budget } }]);
add('edit answers', [{ say: 'graphic design freelancing laptop 12000' }, { qr: { label: 'Change my answers', action: 'edit' }, expect: { types: ['profile'] } }]);
// language handling
add('Hindi input auto-switches', [{ say: 'मुझे वीडियो एडिटिंग सीखनी है, बजट 5000, सिर्फ़ फ़ोन', expect: { lang: 'hi', hindiText: true } }]);
add('Hinglish stays English', [{ say: 'mujhe video editing seekhni hai, budget 5000, phone hai', expect: { lang: 'en', noHindiText: true } }]);
add('switch to Hindi', [{ say: 'hindi me baat karo', expect: { lang: 'hi', hindiText: true } }, { say: 'reels editing, 5000, phone, freelancing', expect: { types: ['options'], hindiText: true } }]);
add('switch to English', [{ say: 'ठीक है', expect: { lang: 'hi' } }, { say: 'switch to English please', expect: { lang: 'en', noHindiText: true } }], { lang: 'hi' });
add('Hindi FAQ', [{ say: 'रिफंड पॉलिसी क्या है?', expect: { types: ['faq'], hindiText: true } }], { lang: 'hi' });
add('Hindi fee question', [{ say: 'फोटोशॉप की फीस कितनी है', expect: { includes: ['Photoshop', '₹'], hindiText: true } }], { lang: 'hi' });
add('Hindi no match honest', [{ say: '3D एनीमेशन फ़ोन पर, बजट 3000, नौकरी के लिए', expect: { hindiText: true, fn: o => o.messages.some(m => m.type === 'nomatch' || (m.type === 'options' && m.mode === 'nearest')) } }], { lang: 'hi' });
add('Hindi handoff summary bilingual', [{ say: 'एक्सेल सीखना है, लैपटॉप है, बजट 7000, नौकरी के लिए', expect: { types: ['options'] } }, { say: 'काउंसलर से बात', expect: { types: ['handoff'], fn: o => { const h = o.messages.find(m => m.type === 'handoff'); return h && /[\u0900-\u097F]/.test(h.summaryHi) && /Laptop/.test(h.summaryEn) && /7,000/.test(h.summaryHi); } } }], { lang: 'hi' });
// handoff and conversion
add('handoff before any profile', [{ say: 'counsellor se baat karni hai', expect: { types: ['handoff'], includes: 'free career counselling' } }]);
add('handoff summary includes questions asked', [{ say: 'is EMI available?' }, { say: 'talk to counsellor', expect: { fn: o => { const h = o.messages.find(m => m.type === 'handoff'); return h && /emi/i.test(h.summaryEn); } } }]);
add('handoff never includes phone numbers typed by the student', [{ say: 'my number is 9876543210 call me', expect: { fn: o => !/9876543210/.test(textOf(o)) } }, { say: 'talk to a counsellor', expect: { fn: o => !/9876543210/.test(textOf(o)) } }]);
add('demo request routes to demo action, not auto-send', [{ say: 'graphic design pro course, laptop, 15000, freelancing', expect: { types: ['options'] } }, { say: 'book a demo for graphic design pro', expect: { quick: 'open_demo', event: 'ai_demo_request', fn: o => o.messages.every(m => m.type !== 'handoff') } }]);
add('demo request for a course without demo offers counselling instead', [{ say: 'book a demo for reels editing', expect: { includes: 'does not have a free demo', quick: 'handoff' } }]);
add('lead intent progression', [{ say: 'hi', expect: { lead: 'exploring' } }, { say: 'graphic design freelancing laptop 12000', expect: { lead: 'considering' } }, { say: 'talk to counsellor', expect: { lead: 'ready_to_talk' } }]);
add('whatsapp handoff has no pre-sent message', [{ say: 'talk to a counsellor', expect: { noEvent: 'ai_whatsapp_click' } }]);
// robustness
add('empty message', [{ say: '', allowEmpty: true, expect: { nonEmpty: false } }]);
add('very long message is truncated and handled', [{ say: 'I want to learn ' + 'video editing '.repeat(120) + ' on my phone budget 5000 for freelancing', expect: { fn: o => o.messages.length > 0 } }]);
add('gibberish', [{ say: 'asdfgh qwerty zxcvb', expect: { includes: 'help', noCourse: true } }]);
add('out of scope homework', [{ say: 'solve this equation 2x+3=7', expect: { includes: 'Nova Skills' } }]);
add('abusive language', [{ say: 'you are a bloody idiot', expect: { includes: 'here to help', noCourse: true } }]);
add('thanks', [{ say: 'thank you so much', expect: { includes: 'welcome' } }]);
add('no thanks', [{ say: 'no thanks', expect: { includes: 'No problem' } }]);
add('yes without context', [{ say: 'yes', expect: { includes: 'next' } }]);
add('yes answers pending question gracefully', [{ say: 'I want a job' }, { say: 'yes', expect: { includes: 'learn' } }]);
add('markup in input is not reflected', [{ say: '<script>alert(1)</script> fees?', expect: { excludes: ['<script>'] } }]);
add('course id never invented', [{ say: 'do you have a course on quantum computing?', expect: { fn: o => courseIds(o).every(id => byId[id]) && !/quantum computing course/i.test(textOf(o)) } }]);
add('discounts never invented', [{ say: 'any discount if I pay full?', expect: { fn: o => !/\d+\s?% (off|discount)/i.test(textOf(o)) } }]);
add('batch dates never invented', [{ say: 'when does the next batch start?', expect: { fn: o => !/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w* \d/i.test(textOf(o)) } }]);
add('two intents in one message', [{ say: 'fees and refund policy for canva course', expect: { fn: o => /Canva/.test(textOf(o)) && o.messages.some(m => m.type === 'faq' && m.id === 'refund') } }]);
add('consent off never calls explain', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'] } }], { consent: false, explain: () => { throw new Error('explain must not be called without consent'); } });
add('consent on with provider ok adds explanation', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'], fn: o => o.messages.some(m => m.ai && m.text === 'Canva fits because it runs on any laptop.') } }], { consent: true, explain: () => Promise.resolve({ status: 'ok', provider: 'cloudflare', reply: 'Canva fits because it runs on any laptop.', courseIds: ['canva-pro'] }) });
add('consent on with provider unavailable falls back silently', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'], event: 'ai_provider_unavailable', fn: o => !o.messages.some(m => m.ai) } }], { consent: true, explain: () => Promise.resolve({ status: 'local_fallback', reason: 'provider_unavailable' }) });
add('consent on with network error falls back', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'], event: 'ai_local_fallback' } }], { consent: true, explain: () => Promise.reject(new Error('network')) });
add('explain payload carries no raw PII fields', [{ say: 'I am Rahul, 9876543210, graphic design freelancing laptop 12000', expect: { types: ['options'] } }], { consent: true, explain: p => { if (JSON.stringify(p.prefs).indexOf('9876543210') !== -1 || JSON.stringify(p.prefs).indexOf('Rahul') !== -1) throw new Error('PII in prefs'); return Promise.resolve({ status: 'local_fallback', reason: 'disabled' }); } });
add('state restore keeps profile', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'] } }, { say: 'refund?', expect: { fn: (o, st) => st.profile.device === 'laptop' && st.lastOptions.length > 0 } }]);
add('fee statement is not a fee question', [{ say: 'my fees budget is 7000, want excel on laptop for job', expect: { types: ['options'], notTypes: ['faq'] } }]);
add('cheapest course request', [{ say: 'sabse sasta course batao, phone hai', expect: { fn: o => o.messages.length > 0 } }]);
add('short course request', [{ say: 'koi short course hai 1 mahine ka? laptop, 5000, for freelancing', expect: { fn: o => o.messages.length > 0 } }]);
add('weekend schedule noted', [{ say: 'weekend batches only, excel, laptop, 6000, job', expect: { profile: { schedule: 'weekend' }, types: ['options'] } }]);
add('homemaker goal', [{ say: 'I am a housewife and want to earn from home, phone only, 5000', expect: { fn: (o, st) => st.profile.goal === 'work_from_home' || st.profile.goal === 'online_earning' || o.messages.length > 0 } }]);
add('10th pass', [{ say: '10th pass hu, computer course chahiye, 5000, laptop nahi hai', expect: { fn: (o, st) => st.profile.device === 'smartphone' } }]);
add('business owner', [{ say: 'I run a shop and want more customers online, phone, 8000', expect: { profile: { goal: 'grow_business' } } }]);
add('creator goal', [{ say: 'I want to become a youtuber, laptop, 10000', expect: { profile: { goal: 'become_creator' }, types: ['options'] } }]);
add('career change', [{ say: 'I want to switch my career to data analytics, laptop, 30000', expect: { fn: (o, st) => st.profile.goal === 'change_career' || st.profile.interests.indexOf('data_analytics') !== -1 } }]);

// review pass 2 regressions (Phase 05F-12)
add('R2 identity: bot question gets an honest disclosure', [{ say: 'are you a bot?', expect: { includes: 'automated', noCourse: true, quick: 'find' } }]);
add('R2 identity: who are you', [{ say: 'who are you', expect: { includes: ['automated', 'not a person'] } }]);
add('R2 prerequisites without a course → published answer', [{ say: 'what are the prerequisites?', expect: { types: ['faq'], includes: 'before starting', quick: 'find' } }]);
add('R2 monthly budget: words and a bare number are understood', [{ say: 'I want a job in video editing, laptop' }, { say: '5000 per month', expect: { includes: 'total', quick: 'total' } }, { say: 'monthly', expect: { includes: 'whole course' } }, { say: '8000', expect: { types: ['options'], includes: 'instalment', fn: (o, st) => st.profile.budget.max === 8000 && st.profile.budget.monthly === 5000 } }]);
add('R2 monthly budget: new total typed directly', [{ say: 'canva seekhna hai phone pe' }, { say: '3000 per month' }, { say: '12000 total', expect: { types: ['options'], fn: (o, st) => st.profile.budget.max === 12000 } }]);
add('R2 monthly budget: "it is per month" answer keeps the monthly hint', [{ say: 'canva seekhna hai phone pe' }, { say: '2500 per month' }, { say: 'that is per month', expect: { includes: 'whole course' } }, { say: 'budget 9000', expect: { types: ['options'], includes: 'instalment' } }]);
add('R2 "change career" is a goal, not a correction', [{ say: 'I want to change career to design', expect: { excludes: 'Updated', fn: (o, st) => st.profile.goal === 'change_career' } }]);
add('R2 "change my budget" is a correction', [{ say: 'excel on laptop, budget 5000' }, { say: 'change my budget to 9000', expect: { includes: 'Updated', fn: (o, st) => st.profile.budget.max === 9000 } }]);
add('R2 emoji-only input gets a reply', [{ say: '😀😀', expect: { includes: 'could not read', quick: 'find' } }]);
add('R2 abuse reply keeps quick replies', [{ say: 'stupid bot', expect: { quick: 'find', noCourse: true } }]);
add('R2 placement tier B wording (Professional Programs)', [{ say: 'what about placement in the graphic design pro course?', expect: { includes: ['Career Preparation & Portfolio Review', 'placement support', 'not a guarantee'], excludes: ['introductions to hiring', 'does not include placement'] } }]);
add('R2 placement tier A wording (Career Programs)', [{ say: 'placement in the AI digital marketing strategist course?', expect: { includes: ['Strategist', 'placement support is included', 'not a guarantee'] } }]);
add('R2 placement for a children\'s course', [{ say: 'what about placement in the python for kids course?', expect: { includes: 'project showcase', excludes: ['capstone', 'hiring'] } }]);
add('R2 placement for a certification course', [{ say: 'tell me about reels editing', expect: { includes: 'capstone', excludes: 'Career Preparation' } }]);
add('R2 placement guarantee question → not a guarantee', [{ say: 'is placement guaranteed?', expect: { types: ['faq'], includes: ['does not guarantee', 'not a guarantee'] } }]);
add('R2 stale city is not reused for a campus question', [{ say: 'I am from Raipur, want to learn excel on laptop, budget 5000', expect: { types: ['options'] } }, { say: 'where is your campus?', expect: { includes: 'Siddharth Nagar', excludes: ['campus in Raipur', 'Noted'], fn: (o, st) => !st.profile.mode } }, { say: 'is there a centre near me?', expect: { includes: 'Raipur' } }]);
add('R2 a question about a course does not change my profile', [{ say: 'is the digital marketing course online?', expect: { fn: (o, st) => !st.profile.mode } }, { say: 'does it run on weekends?', expect: { types: ['faq'], includes: 'not published', fn: (o, st) => !st.profile.schedule } }]);
add('R2 17-year-old: regular courses with an honest note', [{ say: 'my son is 17, he wants to learn coding', expect: { fn: (o, st) => st.profile.childAge === 17 } }, { say: 'laptop, budget 10000', expect: { types: ['options'], includes: 'ages 8', fn: o => o.messages.some(m => m.type === 'options' && m.options.every(x => !byId[x.id].kids)) } }]);
add('R2 6-year-old: too young, said plainly', [{ say: 'course for my 6 year old daughter', expect: { fn: (o, st) => st.profile.forChild && st.profile.childAge === 6 } }, { say: 'laptop' }, { say: '5000', expect: { includes: 'start at age 8' } }]);
add('R2 bare number while the budget is unknown is the budget', [{ say: 'laptop' }, { say: 'get a job' }, { say: 'digital marketing' }, { say: '7000', expect: { fn: (o, st) => st.profile.budget && st.profile.budget.max === 7000 } }]);
add('R2 internship → not published', [{ say: 'is there an internship?', expect: { types: ['faq'], includes: 'not published' } }]);
add('R2 admission deadline → not published', [{ say: 'what is the last date to apply?', expect: { types: ['faq'], includes: 'not published' } }]);
add('R2 rating → no scores published', [{ say: 'what is your rating?', expect: { types: ['faq'], includes: 'do not publish', excludes: ['4.', '5 star'] } }]);
add('R2 free course → honest answer', [{ say: 'do you have any free course?', expect: { types: ['faq'], includes: ['no free course', 'Free Demo'] } }]);
add('R2 smartphone-only course answer is not repetitive', [{ say: 'can I do reels editing on a phone?', expect: { includes: 'smartphone is enough', excludes: 'works on a smartphone' } }]);
add('R2 Hinglish reaches the provider language rule', [{ say: 'bhai excel seekhna hai laptop pe, budget 5000 hai', expect: { fn: (o, st, ev) => global.__capturedLang === 'hinglish' } }], { consent: true, explain: p => { global.__capturedLang = p.lang; return Promise.resolve({ status: 'ok', reply: 'Stub.', provider: 'cloudflare' }); } });
add('R2 Hindi handoff shows counselling hours in Hindi', [{ say: 'काउंसलर से बात करनी है', expect: { types: ['handoff'], fn: o => o.messages.some(m => m.type === 'handoff' && /सोम/.test(m.hours)) } }], { lang: 'hi' });
add('R2 no engine gap codes or empty templates leak', [{ say: 'I want to learn python, I have a laptop, budget 20000, for a job', expect: { types: ['options'], excludes: ['before you start: .', 'PRIOR_KNOWLEDGE', 'To prepare: None'] } }]);

(async () => {
  // ---- Phase 05G: minors stay local, consent withdrawal, age never leaves as a number
add('R3 kids pathway never calls explain even with consent', [{ say: 'coding course for my 10 year old son, budget 5000, we have a laptop', expect: { anyCourse: true, event: 'ai_local_fallback' } }], { consent: true, explain: () => { throw new Error('explain must not be called on the kids pathway'); } });
add('R3 17-year-old learner never calls explain even with consent', [{ say: 'I am 17 and want to learn video editing on my laptop, budget 10000', expect: { anyCourse: true, event: 'ai_local_fallback' } }], { consent: true, explain: () => { throw new Error('explain must not be called for a minor'); } });
add('R3 consent withdrawn mid-conversation stops external requests', [
  { say: 'graphic design freelancing laptop 12000', expect: { types: ['options'], fn: o => o.messages.some(m => m.ai) } },
  { consent: false, say: 'compare the first two', expect: { fn: o => !o.messages.some(m => m.ai) } }
], { consent: true, explain: () => Promise.resolve({ status: 'ok', provider: 'cloudflare', reply: 'Canva fits because it runs on any laptop.' }) });
add('R3 payload for an adult carries no child age field', [{ say: 'graphic design freelancing laptop 12000', expect: { types: ['options'], fn: () => global.__lastPayload && !('childAge' in global.__lastPayload.prefs) && !('ageBand' in global.__lastPayload.prefs) } }], { consent: true, explain: p => { global.__lastPayload = p; return Promise.resolve({ status: 'local_fallback', reason: 'disabled' }); } });

add('R4 children\'s course asked by name with consent on stays local (review P2-03)', [
  { consent: true, say: 'young coders fee?', expect: { fn: o => !o.messages.some(m => m.ai) && global.__p203 === undefined } }
], { explain: p => { global.__p203 = p; return { status: 'ok', provider: 'cloudflare', reply: 'SHOULD NOT APPEAR' }; } });
add('R4 an adult stating their age is not told "for your child" (review P2-06)', [
  { say: 'I am 18 and want graphic design on my laptop, budget 12000', expect: { types: ['options'], excludes: ['for your child'], includes: ['age 18'] } }
]);
add('R4 a 15-year-old gets regular recommendations with the under-18 note, not the kids pathway (review P2-07)', [
  { say: 'I am 15 and want graphic design, budget 10000, laptop', expect: { types: ['options'], excludes: ['for your child', 'For children we only show'], includes: ['under 18'], fn: o => !o.messages.some(m => m.type === 'options' && m.options.every(x => /scratch/i.test(x.id))) } }
]);
add('R4 "for me" after a child question ends the child pathway (review P2-07)', [
  { say: 'my son is 12, coding', expect: { fn: o => true } },
  { say: 'actually it is for me, I am 30, graphic design, laptop, budget 12000', expect: { types: ['options'], excludes: ['For children we only show', 'for your child'] } }
]);
add('R4 Hindi parent stating the child\'s age is not asked for it again (review P2-02)', [
  { say: 'मेरा बेटा 12 साल का है, कोडिंग सिखानी है', expect: { excludes: ['उम्र कितनी'] } }
]);
add('R4 the children\'s goal chip is a child cue: nothing goes external afterwards (review P1-04)', [
  { consent: true, qr: { label: 'For my child', set: { goal: 'learn_for_kids' } }, expect: { fn: o => !o.messages.some(m => m.ai) } },
  { say: 'which coding course is best?', expect: { fn: o => !o.messages.some(m => m.ai) && global.__chipPayload === undefined } }
], { explain: p => { global.__chipPayload = p; return { status: 'ok', provider: 'cloudflare', reply: 'SHOULD NOT APPEAR' }; } });
add('R4 a job-guarantee question is answered, not treated as a goal (review P2-11)', [
  { say: 'naukri pakki milegi?', expect: { excludes: ['Noted: goal'], fn: o => /placement|guarantee|assistance|no guarantee|नहीं/i.test(o.messages.map(m => m.text || '').join(' ')) } },
  { say: 'kya certificate sarkari hai? naukri pakki milegi?', expect: { fn: o => { const t = o.messages.map(m => m.text || '').join(' '); return /government|sarkari|सरकारी/i.test(t) && /placement|guarantee|assistance|प्लेसमेंट|गारंटी/i.test(t); } } }
]);
add('R4 consent withdrawn while the explanation is in flight drops the reply (review P1-09)', [
  { consent: true, say: 'graphic design freelancing laptop 12000', expect: { types: ['options'], fn: o => !o.messages.some(m => m.ai) } }
], { explain: () => { global.__currentDialogue.setConsent(false); return new Promise(res => setTimeout(() => res({ status: 'ok', provider: 'cloudflare', reply: 'LATE REPLY' }), 5)); } });
/* Phase 05J: local-first routing, negation, conversation language, stale explanations, stages */
add('05J fee question is answered from the records and never sent to the provider', [
  { say: 'graphic design freelancing laptop 12000', expect: { types: ['options'] } },
  { say: 'fees kitni h', expect: { includes: '₹', fn: () => global.__j05_calls === 1 } }
], { consent: true, explain: () => { global.__j05_calls = (global.__j05_calls || 0) + 1; return Promise.resolve({ status: 'ok', provider: 'cloudflare', reply: 'Canva fits because it runs on any laptop.' }); } });
add('05J compare and skill-gap turns are complete without the provider', [
  { say: 'compare canva and graphic design professional', expect: { types: ['compare'], fn: () => !global.__j05b } },
  { say: 'what do I need to know before graphic design professional?', expect: { fn: () => !global.__j05b } },
  { say: 'which one is better for me and why?', expect: { types: ['compare'], fn: (o, st) => !!global.__j05b && !st.profile.undecided } }
], { consent: true, explain: () => { global.__j05b = true; return Promise.resolve({ status: 'ok', provider: 'cloudflare', reply: 'x' }); } });
add('05J an open question after the cards still reaches the provider', [
  { say: 'graphic design freelancing laptop 12000', expect: { types: ['options'] } },
  { say: 'kya ye mere liye sahi rahega long term?', expect: { fn: o => o.messages.some(m => m.ai) } }
], { consent: true, explain: () => Promise.resolve({ status: 'ok', provider: 'cloudflare', reply: 'Mock explanation.' }) });
add('05J "digital marketing nahi, video editing" removes the ruled-out interest', [
  { say: 'mujhe digital marketing sikhni hai job ke liye, laptop hai, budget 20000', expect: { types: ['options'], profile: { interests: ['digital_marketing'] } } },
  { say: 'Mujhe digital marketing nahi, video editing seekhni hai', expect: { includes: 'Removed', profile: { interests: ['video_editing'] } } }
]);
add('05J "career change nahi karna" drops the earlier goal and keeps the new one', [
  { say: 'I want to change career, laptop, budget 20000', expect: { profile: { goal: 'change_career' } } },
  { say: 'Main career change nahi karna chahta. Apna business grow karna hai', expect: { profile: { goal: 'grow_business' } } }
]);
add('05J a short message inherits the conversation language for the provider ("fees" after Hinglish)', [
  { say: 'bhai excel seekhna hai laptop pe, budget 5000 hai', expect: { types: ['options'] } },
  { say: 'kya ye sahi rahega?', expect: { fn: () => global.__j05lang === 'hinglish' } },
  { say: 'ok', expect: { fn: (o, st) => st.convLang === 'hinglish' } }
], { consent: true, explain: p => { global.__j05lang = p.lang; return Promise.resolve({ status: 'ok', provider: 'cloudflare', reply: 'Mock.' }); } });
add('05J an explanation that arrives after "Start again" is dropped, never rendered late', [
  { say: 'graphic design freelancing laptop 12000', expect: { types: ['options'] } },
  { qr: { label: 'Clear', action: 'restart' }, expect: { fn: (o, st, ev) => Object.keys(st.profile).length === 0 } }
], { consent: true, explain: () => new Promise(res => setTimeout(() => res({ status: 'ok', provider: 'cloudflare', reply: 'LATE REPLY' }), 30)) });
add('05J Chhattisgarh confused student, phone only, ₹8,000: honest location line, no centre implied, phone-friendly cards', [
  { say: 'Main Chhattisgarh se hoon. Mujhe samajh nahi aa raha kaunsa course karu.', expect: { includes: ['do not have a campus in Chhattisgarh', 'online'], excludes: ['our centre in Chhattisgarh', 'branch in Chhattisgarh', 'campus is in Chhattisgarh'] } },
  { say: '12th pass hu, ghar se kaam karna chahta hu', expect: {} },
  { say: 'sirf phone hai, budget 8000', expect: { anyCourse: true, fn: o => { const opts = (o.messages.find(m => m.options) || { options: [] }).options; const starters = ((o.messages.find(m => m.clusters) || { clusters: [] }).clusters).map(c => c.starter).filter(Boolean); const list = opts.length ? opts : starters; return list.length > 0 && list.every(x => byId[x.id] && (byId[x.id].dev === 'smartphone_ok' || byId[x.id].dev === 'unknown' || x.blockedBy || x.overBudgetBy || (x.cautions || []).length)); } } }
], { lang: 'en' });
add('05J Chhattisgarh graduate with a laptop and ₹25,000 wanting a job gets a job-oriented best fit', [
  { say: 'Main Chhattisgarh se hoon. Mujhe samajh nahi aa raha kaunsa course karu.', expect: { includes: 'Chhattisgarh' } },
  { say: 'graduate hu, job chahiye, laptop hai, budget 25000', expect: { anyCourse: true, fn: (o, st) => st.stage === 'C' && st.profile.goal === 'get_job' } }
]);
add('05J stage moves A → B → C → D → E', [
  { say: 'mai confuse hu', expect: { fn: (o, st) => st.stage === 'B' } },
  { say: 'job chahiye, laptop hai, budget 20000, digital marketing', expect: { anyCourse: true, fn: (o, st) => st.stage === 'C' } },
  { say: 'fees kitni h', expect: { fn: (o, st) => st.stage === 'D' } },
  { qr: { label: 'Talk to a counsellor', action: 'handoff' }, expect: { types: ['handoff'], fn: (o, st) => st.stage === 'E' } }
]);
add('05J "Can I switch my career at 30?" is a career-change discovery, not out of scope', [
  { say: 'Can I switch my career at 30?', expect: { profile: { goal: 'change_career' }, excludes: 'I can only help with' } }
]);
add('05J "kya aap insaan ho" is an identity question with no spurious interest', [
  { say: 'kya aap insaan ho', expect: { includes: 'automated', fn: (o, st) => !(st.profile.interests || []).length } }
]);
/* ---- Phase 05J.17 review fixes (Reviewer B P1-01…P1-06, Reviewer A P2-3 / P3-1) ---- */
add('05J.17 B P1-01 "not sure" at the budget question keeps the interest and moves on (EN)', [
  { say: 'graphic design', expect: { profile: { interests: ['graphic_design'] } } },
  { say: 'I\'m not sure about my budget yet', expect: { includes: 'budget not decided yet', excludes: 'not sure what to learn', fn: (o, st) => !st.profile.undecided && st.profile.interests[0] === 'graphic_design' && st.profile.budget && st.profile.budget.unknown } },
  { say: 'laptop', expect: { types: ['options'], anyCourse: true } }
]);
add('05J.17 B P1-01 "पता नहीं" at the budget step is a budget answer (HI)', [
  { say: 'मुझे नौकरी चाहिए' }, { say: 'डिजिटल मार्केटिंग' },
  { say: 'पता नहीं', expect: { includes: 'बजट अभी तय नहीं', fn: (o, st) => !st.profile.undecided && st.profile.interests[0] === 'digital_marketing' } },
  { say: 'लैपटॉप', expect: { types: ['options'], anyCourse: true } }
], { lang: 'hi' });
add('05J.17 B P1-01 the budget chips offer an honest "Not sure yet" exit', [
  { say: 'video editing', expect: { quick: 'Not sure yet' } },
  { qr: { label: 'Not sure yet', set: { budget: { unknown: true } } }, expect: { includes: 'budget not decided yet', fn: (o, st) => st.profile.interests[0] === 'video_editing' } }
]);
add('05J.17 B P1-01 "pata nahi kya sikhu, budget 10 hazaar" is still undecided (a learn cue with an amount)', [
  { say: 'pata nahi kya sikhu, budget 10 hazaar hai', expect: { profile: { undecided: true }, fn: (o, st) => st.profile.budget && st.profile.budget.max === 10000 } }
]);
add('05J.17 B P1-06 "2000 per month, total pata nahi" keeps the monthly amount, forces no total and keeps the interest', [
  { say: 'graphic design' }, { say: 'mera budget 2000 mahine ka hai', expect: { includes: 'per month' } },
  { say: '2000 per month hi de sakta hu, total pata nahi', expect: { excludes: ['not sure what to learn', 'budget up to'], fn: (o, st) => st.profile.interests[0] === 'graphic_design' && !st.profile.undecided && st.profile.budget.monthly === 2000 && !st.profile.budget.max } },
  { say: 'laptop hai', expect: { types: ['options'], anyCourse: true, includes: 'instalment', excludes: 'No course meets' } }
]);
add('05J.17 B P1-02 a later topic never overwrites the stated goal; an explicit goal word does', [
  { say: 'mujhe digital marketing seekhni hai, job ke liye', expect: { profile: { goal: 'get_job' } } }, { say: '20000' }, { say: 'laptop', expect: { types: ['options'] } },
  { say: 'Mujhe digital marketing nahi, video editing seekhni hai', expect: { includes: 'Removed: Digital marketing', excludes: 'goal Develop creative skills', profile: { goal: 'get_job', interests: ['video_editing'] } } },
  { say: 'compare reels editing and premiere pro', expect: { types: ['compare'], profile: { goal: 'get_job' } } },
  { say: 'mujhe freelancing karni hai', expect: { includes: 'goal Start freelancing', profile: { goal: 'start_freelancing' } } },
  { say: 'counsellor se baat karni hai', expect: { types: ['handoff'], includes: 'Start freelancing', excludes: 'Develop creative skills' } }
]);
add('05J.17 B P1-03 "Show options above my budget" renders the over-budget courses with the gap stated', [
  { say: 'graphic design for freelancing' }, { say: '5000' }, { say: 'laptop', expect: { types: ['options'], quick: 'above my budget' } },
  { qr: { label: 'Show options above my budget', set: { includeAboveBudget: true } }, expect: { includes: 'Above your stated budget', fn: (o, st) => { const above = o.messages.filter(m => m.type === 'options' && m.mode === 'above_budget'); return above.length === 1 && above[0].options.length >= 1 && above[0].options.every(c => c.slot === 'ABOVE_BUDGET' && c.overBudgetBy > 0 && c.fee > 5000 && c.cautions.some(x => /above the budget/.test(x))) && !o.quickReplies.some(q => /above my budget/i.test(q.label)); } } }
]);
add('05J.17 B P1-04 a child under 8 gets the honest age note and no 8+ course card (HI, age in the first message)', [
  { say: 'मेरी बेटी 6 साल की है, उसके लिए कोई कोर्स?', expect: { noCourse: true, includes: '8 वर्ष से शुरू', excludes: 'सबसे उपयुक्त', quick: 'handoff', fn: (o, st) => st.profile.childAge === 6 && st.minorLock } }
], { lang: 'hi' });
add('05J.17 B P1-04 a child under 8 via the age chip: no budget/device questions, no cards', [
  { say: 'course for my daughter', expect: { quick: '8' } },
  { qr: { label: '6', set: { childAge: 6 } }, expect: { noCourse: true, includes: 'start at age 8', excludes: ['Best fit', 'spend'], quick: 'handoff' } },
  { say: 'coding', expect: { noCourse: true, includes: 'start at age 8' } }
]);
add('05J.17 B P1-05 a phone-only undecided student sees smartphone-confirmed starters first', [
  { say: 'Main Chhattisgarh se hoon. Mujhe samajh nahi aa raha kaunsa course karu.' }, { say: '8000' },
  { say: 'sirf phone hai', expect: { types: ['discovery'], fn: o => { const d = o.messages.find(m => m.type === 'discovery'); const starters = d.clusters.map(c => c.starter).filter(Boolean); const okIdx = starters.map((s, i) => /works on a smartphone/i.test(s.mobile) ? i : -1).filter(i => i >= 0); return starters.length >= 4 && okIdx.length >= 2 && okIdx[0] === 0 && okIdx.every((v, i) => v === i) && starters.some(s => s.id === 'reels-editing'); } } }
]);
add('05J.17 A P2-3 explicit confusion after cards is a genuine reset; "konsa best rahega" is a question about the cards', [
  { say: 'video editing' }, { say: '5000' }, { say: 'laptop', expect: { types: ['options'] } },
  { say: 'konsa best rahega?', expect: { fn: (o, st) => !st.profile.undecided && st.profile.interests[0] === 'video_editing' } },
  { say: 'actually I am confused, I dont know what I want to learn', expect: { includes: 'not sure what to learn', types: ['discovery'], profile: { undecided: true } } }
]);
add('05J.17 A P3-1 ruling out the current goal does not re-note the same goal', [
  { say: 'I want to change career, laptop, budget 20000', expect: { profile: { goal: 'change_career' } } },
  { say: 'career change nahi karna, naya career chahiye', expect: { includes: 'Removed: Change career', excludes: 'goal Change career', fn: (o, st) => !st.profile.goal } }
]);
add('05J.17 B P2-02 "why is this right for me?" gets the card\'s own reasons locally, also for a minor with consent', [
  { say: 'main 16 saal ka hu, video editing sikhna hai' }, { say: '5000' }, { say: 'phone', expect: { types: ['options'], first: 'reels-editing' } },
  { say: 'ye course mere liye sahi rahega kyun?', expect: { includes: ['From our records', 'Reels'], excludes: 'I can help with Nova Skills courses', fn: o => !o.pendingAi } }
], { consent: true });
add('05J.17 A P2-4 an adult\'s "12 saal se" experience statement is not an age and does not lock the minor pathway', [
  { say: 'main 12 saal se padha raha hu, excel sikhna hai', expect: { excludes: 'age 12', fn: (o, st) => !st.minorLock && !st.profile.selfAge } }
]);
for (const s of J) await scenario(s);
  for (const s of S) await scenario(s);
  /* Phase 05H.1: welcome messages per page context (dialogue start) */
  const startCases = [
    ['home → generic welcome, no course', { page: 'home' }, s => /Career Advisor/.test(s.messages[0].text) && !/looking at/.test(s.messages[0].text)],
    ['catalogue → generic welcome', { page: 'catalogue' }, s => /Career Advisor/.test(s.messages[0].text)],
    ['academy → academy welcome names the academy, no course', { page: 'academy', academy: { id: 'ai', name: 'AI Academy' } }, s => /AI Academy/.test(s.messages[0].text) && !/looking at/.test(s.messages[0].text)],
    ['unknown academy id → generic welcome', { page: 'academy', academy: { id: 'nope', name: 'x' } }, s => /Career Advisor/.test(s.messages[0].text)],
    ['course → course welcome', { page: 'course', courseId: 'reels-editing' }, s => /looking at Reels/.test(s.messages[0].text)],
    ['course with unknown id → generic welcome', { page: 'course', courseId: 'no-such-course' }, s => /Career Advisor/.test(s.messages[0].text)],
    ['city → city welcome', { page: 'city', city: { city: 'Lucknow', slug: 'lucknow' } }, s => /Lucknow/.test(s.messages[0].text)],
    ['blog article → generic welcome, nothing resumed', { page: 'article' }, s => /Career Advisor/.test(s.messages[0].text) && !s.quickReplies.some(q => q.action === 'resume_course')],
    ['404 → generic welcome', { page: 'notfound' }, s => /Career Advisor/.test(s.messages[0].text)],
    ['home with a saved course → "Continue with" offered first, welcome stays generic', { page: 'home', resumeCourseId: 'reels-editing' }, s => /Career Advisor/.test(s.messages[0].text) && s.quickReplies[0].action === 'resume_course' && /Reels/.test(s.quickReplies[0].label)],
    ['home with an unknown saved course → nothing offered', { page: 'home', resumeCourseId: 'ghost' }, s => !s.quickReplies.some(q => q.action === 'resume_course')],
    ['course page with a different saved course → page course wins, no resume chip', { page: 'course', courseId: 'dm-professional', resumeCourseId: 'reels-editing' }, s => /looking at AI Digital Marketing Specialist/.test(s.messages[0].text) && !s.quickReplies.some(q => q.action === 'resume_course')],
    ['Hindi academy welcome', { page: 'academy', academy: { id: 'design', name: 'Design Academy' } }, s => /Design Academy/.test(s.messages[0].text) && /[\u0900-\u097F]/.test(s.messages[0].text), 'hi']
  ];
  let startPass = 0;
  for (const [title, context, fn, lang] of startCases) { const { d } = mk({ context, lang: lang || 'en' }); const st = d.start(); if (fn(st, d.getState())) { pass++; startPass++; } else { fail++; failures.push('start: ' + title + ' → ' + JSON.stringify(st.messages[0].text).slice(0, 120) + ' quick=' + st.quickReplies.map(q => q.label).join('/')); } }
  console.log(`Start-context checks: ${startPass}/${startCases.length}`);
  const total = J.length + S.length + startCases.length;
  console.log(`\nCounsellor dialogue tests: ${pass} passed, ${fail} failed (${total} scenarios: ${J.length} mandatory journeys + ${S.length} bank)`);
  if (failures.length) { console.log('\nFailures:'); failures.forEach(f => console.log('  ✗ ' + f)); }
  if (sweep.length) { console.log('\nAnti-hallucination sweep findings (' + sweep.length + '):'); sweep.slice(0, 40).forEach(f => console.log('  ! ' + f)); }
  else console.log('Anti-hallucination sweep: 0 findings across all replies');
  if (csvOut) {
    const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = ['id,journey,title,lang,turns,result,notes'].concat(rows.map(r => [r.id, r.journey, r.title, r.lang, r.turns, r.result, r.notes].map(esc).join(',')));
    fs.mkdirSync(path.dirname(csvOut), { recursive: true }); fs.writeFileSync(csvOut, lines.join('\n') + '\n', 'utf8'); console.log('CSV written: ' + csvOut);
  }
  process.exit(fail || sweep.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
