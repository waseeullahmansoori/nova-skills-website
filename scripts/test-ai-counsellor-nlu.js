#!/usr/bin/env node
/* ============================================================
   Phase 05F — counsellor NLU (English / Hindi / Hinglish preference extraction and intents)
   Dependency-free. Loads js/counsellor-nlu.js with the generated knowledge file and advisor index.
   Run: node scripts/test-ai-counsellor-nlu.js
   ============================================================ */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
global.window = {};
require(path.join(ROOT, 'js/counsellor-knowledge.js'));
require(path.join(ROOT, 'js/advisor-index.js'));
const NLU = require(path.join(ROOT, 'js/counsellor-nlu.js'));
const KB = window.NS_COUNSELLOR_KB, IDX = window.NS_ADVISOR_INDEX;
const nlu = NLU.create(KB);
let passed = 0, failed = 0;
function assert(cond, msg) { if (cond) passed++; else { failed++; console.log('  ✗ ' + msg); } }
const P = (t, ctx) => nlu.parse(t, Object.assign({ index: IDX }, ctx || {}));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('▶ budget forms (brief §21)');
const budgets = [
  ['budget ₹5,000', 5000], ['budget 5000', 5000], ['5k budget', 5000], ['5 hazar tak', 5000], ['paanch hazaar ka budget', 5000], ['₹10K', 10000], ['10 thousand rupees', 10000], ['0.5 lakh', 50000],
  ['under 8000', 8000], ['8000 se kam', 8000], ['max 12k', 12000], ['around 20,000', 20000], ['₹ 7500', 7500], ['Rs. 9000', 9000], ['9000 rupaye', 9000], ['दस हज़ार तक', 10000], ['बजट 15000 है', 15000], ['fees 6000 tak de sakta hu', 6000], ['1 lakh', 100000], ['twenty thousand', 20000], ['पांच हज़ार', 5000], ['10 hazar ke andar', 10000]
];
budgets.forEach(([t, n]) => { const b = P(t).entities.budget; assert(b && b.max === n, `${t} → max ${n} (got ${JSON.stringify(b)})`); });
assert(P('paanch hazaar per month de sakta hu').clarify.includes('budget_period') && P('paanch hazaar per month de sakta hu').entities.budget.period === 'monthly', 'monthly budget flagged for clarification');
assert(P('5000 mahine ka de sakta hu').entities.budget.period === 'monthly', 'Hinglish monthly cue');
assert(P('₹5,000 total').entities.budget.period === 'total', 'explicit total');
{ const b = P('above 20000 is fine').entities.budget; assert(b && b.min === 20000 && !b.max, 'above → min only + clarify'); assert(P('above 20000 is fine').clarify.includes('budget_min_only'), 'min-only clarification'); }
{ const b = P('0.5 lakh budget, above 20000 is fine').entities.budget; assert(b && b.max === 50000 && b.min === 20000, 'range from two amounts with operators'); }
{ const b = P('20000 ya zyada bhi chalega').entities.budget; assert(b && b.min === 20000, 'Hinglish postposition "ya zyada" → min'); }
assert(P('actually my budget is 15000 not 8000').entities.budget.max === 15000 && !P('actually my budget is 15000 not 8000').entities.budget.min, 'negated amount ignored in a correction');
assert(P('actually my budget is 15000 not 8000').intent === 'correction', 'correction intent');
assert(!P('I am 17 years old in class 12').entities.budget, 'age and class are not money');
assert(!P('batch starts in 2026').entities.budget, 'a year is not money');
assert(!P('5 hours a week').entities.budget, 'hours are not money');
assert(P('5000', { expect: 'budget' }).entities.budget.max === 5000, 'bare number accepted when the budget question is pending');
assert(!P('5000').entities.budget || P('5000').entities.budget.max === 5000, 'bare number without context is tolerated');
assert(P('budget flexible hai, paise ki dikkat nahi').entities.budget.flexible === true, 'flexible budget');
assert(P('cheapest course batao').entities.wantsCheap === true, 'wants cheap');
assert(!P('mera budget 8000 hai').entities.wantsCheap, 'stating a budget does not imply wanting the cheapest');
assert(P('show options above my budget').entities.includeAboveBudget === true, 'explicit request for above-budget options');

console.log('▶ language detection');
assert(P('मुझे ग्राफ़िक डिज़ाइन सीखना है').lang === 'hi', 'Devanagari → hi');
assert(P('mujhe graphic design sikhna hai').lang === 'hinglish', 'Latin Hindi → hinglish');
assert(P('I want to learn graphic design').lang === 'en', 'English → en');
assert(P('hindi me batao').intent === 'switch_language' && P('hindi me batao').entities.language === 'hindi', 'switch to Hindi');
assert(P('हिंदी में बताओ').intent === 'switch_language', 'switch to Hindi (Devanagari)');
assert(P('please explain in english').intent === 'switch_language' && P('please explain in english').entities.language === 'english', 'switch to English');

console.log('▶ preferences and negatives');
{ const e = P('I am 12th pass from Raipur, budget ₹8,000, no laptop, want work from home').entities;
  assert(e.background === 'school_12' && e.goal === 'work_from_home' && e.device === 'smartphone' && e.budget.max === 8000 && e.city && e.city.slug === 'raipur' && e.interests.length === 0 && !e.audience, 'J01 utterance: background, goal, device, budget, city; no implied interest/audience'); }
{ const e = P('Jagdalpur se hu, reels editing sikhni hai, 5000 budget, sirf phone hai').entities; assert(e.interests.includes('video_editing') && e.device === 'smartphone' && e.budget.max === 5000 && e.city.slug === 'jagdalpur', 'J02 utterance'); }
{ const e = P('I am a graduate looking for a job in digital marketing, I have a laptop, budget 25000').entities; assert(e.goal === 'get_job' && e.background === 'graduate' && e.interests.includes('digital_marketing') && e.device === 'laptop' && e.budget.max === 25000, 'J03 utterance'); }
{ const r = P('I am a working professional, want AI automation on weekends, no coding, around 20000'); const e = r.entities; assert(e.audience === 'working_professional' && e.goal === 'learn_ai_automation' && e.schedule === 'weekend' && e.coding === 'avoid' && e.budget.max === 20000, 'J04 utterance: ' + JSON.stringify(e)); }
{ const e = P('mujhe coding nahi karni, video editing nahi, design me interest hai').entities; const n = P('mujhe coding nahi karni, video editing nahi, design me interest hai').negated; assert(e.coding === 'avoid' && n.interests.includes('video_editing') && eq(e.interests, ['graphic_design']), 'Hinglish post-negation: coding and video negated, design kept'); }
{ const r = P('not interested in marketing, I like video'); assert(r.negated.interests.includes('digital_marketing') && eq(r.entities.interests, ['video_editing']) && r.intent === 'course_discovery', 'English pre-negation'); }
assert(P('mere paas laptop nahi hai').entities.device === 'smartphone', 'laptop nahi → smartphone');
assert(P('I don\'t have a computer').entities.device === 'smartphone', 'no computer → smartphone');
assert(P('I will buy a laptop next month').entities.device === 'planning_to_buy', 'planning to buy');
assert(P('college ka computer use karta hu').entities.device === 'shared_computer', 'shared computer');
assert(P('mere paas tablet hai').entities.device === 'tablet', 'tablet');
assert(P('I want to learn coding and become a developer').entities.coding === 'want', 'wants coding');
assert(P('thodi coding theek hai').entities.coding === 'open', 'open to a little coding');
assert(P('I am a complete beginner').entities.experience === 'complete_beginner', 'beginner');
assert(P('thoda bahut aata hai').entities.experience === 'basic_knowledge', 'basic knowledge');
assert(P('I have 3 years of experience in design').entities.experience === 'experienced', 'experienced');
assert(P('weekend batch chahiye').entities.schedule === 'weekend', 'weekend');
assert(P('after office in the evening').entities.schedule === 'weekday', 'weekday evenings');
assert(P('classroom me padhna hai').entities.mode === 'classroom', 'classroom mode');
assert(P('online from home').entities.mode === 'online', 'online mode');
assert(P('I am a housewife').entities.audience === 'homemaker', 'homemaker');
assert(P('meri dukan hai, sales badhani hai').entities.audience === 'business_owner', 'business owner');
assert(P('main college me hu, final year').entities.audience === 'college_student', 'college student');
assert(P('MBA complete kiya hai').entities.background === 'postgraduate', 'postgraduate');
assert(P('10th pass hu').entities.background === 'school_10', '10th pass');
{ const e = P('Mera beta 10 saal ka hai, coding sikhana hai').entities; assert(e.forChild === true && e.childAge === 10 && e.interests.includes('kids_coding'), 'parent: child age and kids interest'); }
assert(P('for my daughter age 12').entities.childAge === 12, 'age N form');
assert(P('short course chahiye, jaldi').entities.learningPreference === 'short_course', 'short course');
assert(P('I can give 2 hours a day').entities.time === '10_20', 'time band');
assert(P('पता नहीं क्या सीखूँ').entities.undecided === true && P('पता नहीं क्या सीखूँ').intent === 'undecided', 'undecided Hindi (पता नहीं is not an address question)');
assert(P('I don\'t know what to learn, help me choose').intent === 'undecided', 'undecided English');
assert(P('kuch bhi chalega, suggest karo').intent === 'undecided', 'undecided Hinglish');

console.log('▶ intents');
const intents = [
  ['hello', 'greeting'], ['namaste', 'greeting'], ['thanks a lot', 'thanks'], ['yes', 'affirm'], ['haan ji', 'affirm'], ['nahi', 'deny'], ['no thanks', 'deny'],
  ['I want to talk to a counsellor', 'human_handoff'], ['call me please', 'human_handoff'], ['kisi se baat karni hai', 'human_handoff'], ['काउंसलर से बात करनी है', 'human_handoff'],
  ['demo class milegi?', 'demo_request'], ['free trial hai kya', 'demo_request'], ['EMI available?', 'emi_question'], ['kisht me pay kar sakte hai', 'emi_question'],
  ['refund policy kya hai', 'refund_question'], ['paise wapas milenge?', 'refund_question'], ['koi discount ya scholarship hai', 'scholarship_question'],
  ['is the certificate government approved', 'govt_recognition'], ['kya ye sarkari manyata prapt hai', 'govt_recognition'], ['is nova skills genuine or fraud', 'govt_recognition'],
  ['certificate milega?', 'certificate_question'], ['placement milega kya', 'placement_question'], ['job guarantee hai?', 'placement_question'], ['kitni salary milegi', 'placement_question'],
  ['where is your centre', 'location_question'], ['Siddharth Nagar me classroom hai kya', 'location_question'], ['Indore me offline class hai?', 'location_question'],
  ['live class hoti hai ya recorded', 'online_question'], ['batch kab se start hai', 'schedule_question'], ['class timing kya hai', 'schedule_question'],
  ['hindi me padhate ho ya english', 'language_question'], ['kaun padhayega', 'trainer_question'], ['syllabus kya hai', 'roadmap'], ['course me kya kya sikhenge', 'roadmap'],
  ['am I eligible after 12th', 'skill_gap'], ['kya main kar paunga, mushkil hai?', 'skill_gap'], ['which laptop do I need for blender', 'device_question'], ['mobile se ho jayega kya', 'device_question'],
  ['fees kitni hai photoshop course ki', 'fee_question'], ['how much does it cost', 'fee_question'], ['how many students have you trained', 'about_institute'], ['bachon ke liye course hai?', 'kids_question'],
  ['compare reels editing and premiere pro', 'compare'], ['reels editing vs premiere pro', 'compare'], ['dono me kya fark hai', 'compare'], ['reset', 'restart'], ['start over please', 'restart'],
  ['asdfgh qwerty', 'out_of_scope'], ['what is the weather today', 'out_of_scope']
];
intents.forEach(([t, i]) => { const r = P(t); assert(r.intent === i, `${t} → ${i} (got ${r.intent})`); });
assert(P('').intent === 'empty', 'empty input');
assert(P('you stupid bot').intent === 'abuse', 'abuse detected');
{ const r = P('kya certificate valid hai, placement guarantee hai?'); assert(r.intents.includes('govt_recognition') && r.intents.includes('placement_question'), 'multiple question intents retained'); }
assert(P('which laptop do I need for blender').entities.device === undefined, 'a device question does not record a laptop');

console.log('▶ course references');
assert(eq(P('fees kitni hai photoshop course ki').courseRefs.map(r => r.id), ['adobe-photoshop']), 'tool word → the tool course only');
{ const ids = P('compare reels editing and premiere pro').courseRefs.map(r => r.id); assert(ids.includes('reels-editing') && ids.includes('adobe-premiere-pro') && ids.length === 2, 'two named courses'); }
assert(P('tell me about Advanced Digital Marketing Professional').courseRefs[0].id === 'dm-professional', 'full name → exact');
assert(P('tally course').courseRefs.some(r => /tally/.test(r.id)), 'tally → tally course');
assert(P('I am 12th pass from Raipur, budget ₹8,000, no laptop, want work from home').courseRefs.length === 0, 'preference statement produces no stray course reference');
assert(P('excel seekhna hai').courseRefs.some(r => r.id === 'microsoft-excel'), 'excel → excel course');
assert(P('python sikhna hai').courseRefs.some(r => /python/.test(r.id)), 'python → python course');

console.log('▶ review pass 2 regressions');
assert(P('my son is 17, he wants to learn coding').entities.childAge === 17, '"my son is 17" → child age 17');
assert(P('course for my 6 year old daughter').entities.forChild === true && P('course for my 6 year old daughter').entities.childAge === 6, '"6 year old daughter" → child, age 6');
assert(P('son of a farmer, want a job').entities.forChild !== true, 'bare "son" is not a child cue');
assert(P('python sikhna hai').courseRefs.length > 0 && P('python sikhna hai').courseRefs.every(r => r.id !== 'python-for-kids'), 'python → adult Python course, not Python for Kids');
assert(P('python for kids course').courseRefs.some(r => r.id === 'python-for-kids'), 'python for kids → Python for Kids');
assert(P('what can I do after 12th').courseRefs.length === 0, '"after 12th" is not a reference to After Effects');
assert(P('after effects course').courseRefs[0].id === 'after-effects', 'after effects → After Effects course');
assert(P('are you a bot?').intent === 'identity' && P('who are you').intent === 'identity' && P('are you a real person?').intent === 'identity', 'identity questions');
assert(P('talk to a human').intent === 'human_handoff', 'handoff request still routes to a human');
assert(P('I want to change career to design').intent !== 'correction', '"change career" is not a correction');
assert(P('change my budget to 5000').intent === 'correction', '"change my budget" is a correction');
assert(P('is there an internship?').intent === 'internship_question' && P('what is the last date to apply?').intent === 'deadline_question' && P('what is your rating?').intent === 'rating_question' && P('do you have any free course?').intent === 'free_course_question', 'not-published intents: internship, deadline, rating, free course');
assert(P('I can study on weekends only').intent === 'course_discovery' && P('I can study on weekends only').entities.schedule === 'weekend', 'weekend availability is a preference');
assert(P('does it run on weekends?').intent === 'schedule_question', 'weekend question is a schedule question');

console.log('▶ Phase 05G: a learner stating their own age (minors stay local)');
assert(P('I am 17 years old').entities.selfAge === 17 && P('I am 17 years old').entities.forChild !== true && !P('I am 17 years old').entities.childAge, '"I am 17 years old" → own age 17, not a parent, not a child record');
assert(P('I am 17 and want to learn video editing on my laptop, budget 10000').entities.selfAge === 17 && P('I am 17 and want to learn video editing on my laptop, budget 10000').entities.budget.max === 10000, '"I am 17 and …" → own age 17 with the budget intact');
assert(P('my age is 15').entities.selfAge === 15 && P('my age is 15').entities.forChild !== true, '"my age is 15" → own age 15, regular recommendations with the under-18 note (not the kids pathway)');
assert(P('im 16, which course?').entities.selfAge === 16, '"im 16" → own age 16');
// review pass P2-01/02, P1-04/08: phrasings the first 05G rule missed, and amounts/times it mistook for ages
[['I am 17, video editing, budget 10000, laptop', 17], ['I am 16 student, graphic design', 16], ["I'm 17 studying commerce", 17], ['i am a 17 year old girl', 17], ['age 16, laptop', 16], ['my age: 15 budget 5000', 15], ['i am sixteen', 16], ['I am only 15', 15], ['I turned 15 last month', 15], ['मेरी उम्र 15 साल है', 15], ['मैं 17 साल का हूँ', 17], ['मैं १५ साल का हूँ', 15], ['main 19 saal ka hoon', 19]].forEach(function (c) { assert(P(c[0]).entities.selfAge === c[1], JSON.stringify(c[0]) + ' → own age ' + c[1]); });
[['17 years old, want a job', 17], ['fifteen year old', 15], ['my brother is 13, coding', 13], ['मेरा बेटा 12 साल का है, कोडिंग सिखानी है', 12]].forEach(function (c) { var e = P(c[0]).entities; assert((e.childAge === c[1] || e.selfAge === c[1]) && !e.selfAge === (c[1] <= 16 ? true : !e.selfAge), JSON.stringify(c[0]) + ' → stated age ' + c[1] + ' recorded (' + JSON.stringify({ childAge: e.childAge, selfAge: e.selfAge, forChild: e.forChild }) + ')'); });
['I am 15 days free', 'main 12 baje free hoon', 'budget 15 k', 'I have 10 students', 'after 10th what to do', 'class 12 pass, job chahiye'].forEach(function (s) { var e = P(s).entities; assert(!e.selfAge && !e.childAge && !e.forChild && !e.minorCue, JSON.stringify(s) + ' is not an age or a minor cue (' + JSON.stringify({ selfAge: e.selfAge, childAge: e.childAge, forChild: e.forChild, minorCue: e.minorCue }) + ')'); });
['i am a school student in 8th', '10th class student', 'class 12', 'I am a minor', 'मैं स्कूल में पढ़ता हूँ'].forEach(function (s) { var e = P(s).entities; assert(e.minorCue === true || e.audience === 'school_student', JSON.stringify(s) + ' is a minor cue'); });
assert(P('actually it is for me, I am 30, graphic design').entities.forSelf === true && P('actually it is for me, I am 30, graphic design').entities.selfAge === 30, '"for me, I am 30" → forSelf with an adult age');
assert(P('naukri pakki milegi?').intent === 'placement_question' && P('job guarantee hai kya').intent === 'placement_question' && P('नौकरी पक्की मिलेगी?').intent === 'placement_question', 'job-guarantee phrasings are placement questions (review P2-11)');
assert(!P('I am 12th pass and want a job').entities.childAge, '"12th pass" is not an age');
assert(!P('main 15000 tak de sakta hoon').entities.childAge && P('main 15000 tak de sakta hoon').entities.budget.max === 15000, '"main 15000" is a budget, not an age');
assert(!P('I am 25 and want to switch career').entities.childAge, '"I am 25" is outside the minor range and ignored');
assert(!P('I am 2 years into my job').entities.childAge, '"2 years into" is not an age');

console.log('▶ Phase 05J.04/05: SMS-style Hinglish, pronouns, confusion, corrections and the brief\'s example messages');
[['mujhe dm sikhna h', 'hinglish', 'course_discovery'], ['fees kitni h', 'hinglish', 'fee_question'], ['job milegi kya', 'hinglish', 'placement_question'], ['mere pass laptop nhi hai', 'hinglish', 'course_discovery'],
 ['mai 12th pass hu', 'hinglish', 'course_discovery'], ['budget 5k h', 'hinglish', 'course_discovery'], ['konsa course best rhega', 'hinglish', 'undecided'], ['online kr skte hai kya', 'hinglish', 'course_discovery'],
 ['mujhe AI automation sikhna hai', 'hinglish', 'course_discovery'], ['Can I switch my career at 30?', 'en', 'course_discovery'], ['मैं घर से काम करना चाहती हूँ', 'hi', 'course_discovery'], ['mai confuse hu', 'hinglish', 'undecided'],
 ['kuch samajh nahi aa raha', 'hinglish', 'undecided'], ['Main Chhattisgarh se hoon. Mujhe samajh nahi aa raha kaunsa course karu.', 'hinglish', 'undecided'], ['Actually mera budget 15k hai', 'hinglish', 'correction']
].forEach(([t, lang, intent]) => { const p = P(t); assert(p.lang === lang && p.intent === intent, `${JSON.stringify(t)} → ${lang}/${intent} (got ${p.lang}/${p.intent})`); });
assert(eq(P('mujhe dm sikhna h').entities.interests, ['digital_marketing']), '"dm" is digital marketing');
assert(P('budget 5k h').entities.budget && P('budget 5k h').entities.budget.max === 5000, '"budget 5k h" → ₹5,000');
assert(P('mere paas sirf 3000 hai').entities.budget && P('mere paas sirf 3000 hai').entities.budget.max === 3000, '"mere paas sirf 3000 hai" → ₹3,000 budget');
assert(P('Can I switch my career at 30?').entities.goal === 'change_career' && !P('Can I switch my career at 30?').entities.budget, '"switch my career at 30" → change_career goal, 30 is not money');
assert(P('kya aap insaan ho').intent === 'identity' && !P('kya aap insaan ho').entities.interests.length, '"aap" never becomes an app-development interest');
assert(!P('kya aap raipur me ho').entities.interests.length && P('kya aap raipur me ho').entities.city && P('kya aap raipur me ho').entities.city.city === 'Raipur', '"kya aap raipur me ho" → Raipur, no spurious interest');
assert(P('app development sikhna hai').entities.interests.length > 0, 'a real "app" interest still matches');
{ const p = P('Mujhe digital marketing nahi, video editing seekhni hai'); assert(eq(p.entities.interests, ['video_editing']) && p.negated.interests.indexOf('digital_marketing') !== -1, 'ruled-out interest is negated, the wanted one kept'); }
{ const p = P('Main career change nahi karna chahta. Apna business grow karna hai'); assert(p.entities.goal === 'grow_business' && eq(p.negated.goals, ['change_career']), 'negated goal recorded, stated goal kept'); }
assert(P('I want to change career').negated.goals.length === 0, 'an affirmed goal is not negated');
['help me choose a good course', 'I am looking for a job after graduation', 'main goal is a job', 'which one is cheaper'].forEach(t => assert(P(t).lang === 'en', `${JSON.stringify(t)} stays English (got ${P(t).lang})`));

console.log('▶ Phase 05J.17 review fixes: explicit vs default goals, non-place words, durations vs ages, "from scratch"');
assert(P('mujhe job chahiye').entities.goalExplicit === true, '"job chahiye" is an explicit goal');
assert(P('video editing sikhna hai').entities.goal === 'creative_skills' && !P('video editing sikhna hai').entities.goalExplicit, 'a topic\'s default goal is not explicit');
assert(P('compare reels editing and premiere pro').entities.goalExplicit !== true, 'a comparison request carries no explicit goal');
['I want to learn from scratch', 'main kal se shuru karna chahta hu', 'main abhi se padhna chahta hu', 'main pehle se excel janta hu', 'main kab se shuru kar sakta hu', 'main yahan se padhunga', 'starting from zero'].forEach(t => assert(!P(t).entities.placeText, `no place in ${JSON.stringify(t)} (got ${P(t).entities.placeText})`));
assert(/^itwa$/i.test(P('main Itwa se hu').entities.placeText || ''), 'an unlisted town is still captured');
['main 12 saal se padha raha hu', 'main das saal se kaam kar raha hu', 'main 16 saal se job kar raha hu', 'mere paas 5 saal ka experience hai'].forEach(t => { const e = P(t).entities; assert(!e.selfAge && !e.childAge, `${JSON.stringify(t)} is a duration, not an age (self=${e.selfAge} child=${e.childAge})`); });
assert(P('main 16 saal ka hu').entities.selfAge === 16, 'a genuine self age still parses');
{ const p = P('I want to learn from scratch'); assert(!(p.entities.interests || []).includes('kids_coding') && !p.courseRefs.includes('scratch-programming') && /beginner/.test(p.entities.experience || ''), '"from scratch" is a beginner level, not the Scratch tool'); }
assert(P('scratch programming for my son').courseRefs.includes('scratch-programming') || (P('scratch programming for my son').entities.interests || []).includes('kids_coding'), 'Scratch for a child still resolves');

console.log(`\nCounsellor NLU tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
