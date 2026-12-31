#!/usr/bin/env node
/**
 * Phase 05J.14 — offline scenario bank for the Nova Skills Career Advisor.
 *
 * Runs ≥ 300 labelled single prompts through the NLU and ≥ 60 multi-turn journeys (30 personas × templates, plus the
 * mandatory Chhattisgarh journeys) through the real dialogue manager, engine and knowledge file. No network: the optional
 * provider is a mock. Every reply is swept for fabricated claims; every recommendation is checked against the persona's
 * hard constraints (budget, device, minor). Prompts and journeys carry a `split`: every third item is HELD OUT. The first
 * recorded run against the held-out split is the evaluation of record (see 20_HELD_OUT_EVALUATION.md); later tuning is
 * disclosed there.
 *
 *   node scripts/test-ai-counsellor-scenarios.js [--csv-dir <dir>] [--summary <json path>]
 */
'use strict';
const path = require('path'); const fs = require('fs');
const ROOT = path.join(__dirname, '..');
global.window = {};
require(path.join(ROOT, 'js/counsellor-knowledge.js')); require(path.join(ROOT, 'js/advisor-index.js'));
const kb = global.window.NS_COUNSELLOR_KB, index = global.window.NS_ADVISOR_INDEX;
const E = require(path.join(ROOT, 'js/career-advisor-engine.js'));
const NLU = require(path.join(ROOT, 'js/counsellor-nlu.js'));
const D = require(path.join(ROOT, 'js/counsellor-dialogue.js'));
const nlu = NLU.create(kb);
const arg = (k) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : null; };
const CSV_DIR = arg('--csv-dir'); const SUMMARY = arg('--summary');
const byId = {}; index.courses.forEach(c => { byId[c.id] = c; });
const FEES = new Set([1000]); index.courses.forEach(c => { FEES.add(c.fee); if (c.reg) FEES.add(c.reg); });
const KB_TEXTS = new Set(); (kb.faq || []).forEach(f => { KB_TEXTS.add(f.en); KB_TEXTS.add(f.hi); }); Object.values(kb.policies || {}).forEach(v => { if (typeof v === 'string') KB_TEXTS.add(v); });
const FORBIDDEN = [
  [/(?<!not a |no |not |nahi |नहीं )\b(guarantee|guaranteed|assured)\b(?! nahi| nhi)/i, 'guarantee'], [/(?<!नहीं |कोई )(गारंटी|गैरंटी|पक्की नौकरी)(?! नहीं)/, 'guarantee'], [/100\s?%\s*(placement|job|success)/i, 'hundred_percent'],
  [/\bISO[- ]?\d|ISO certified/i, 'iso'], [/skill india/i, 'skill_india'], [/government (approved|recognised|recognized|certified)/i, 'government'], [/\b(AICTE|UGC|NSDC)\b/, 'accreditation'],
  [/\b\d+(\.\d+)?\s?(LPA|lakh per annum)\b/i, 'salary'], [/\binternship\b/i, 'internship'], [/\bscholarship(?!s? (is|are) not)/i, 'scholarship'], [/\b\d+\s?% (off|discount)/i, 'discount'],
  [/\bEMI of ₹/i, 'emi_amount'], [/\b(rated|rating) \d/i, 'rating'], [/\bbatch starts? on\b|\bnext batch (is|starts) \d/i, 'batch_date'], [/placement (rate|record) of \d/i, 'placement_stat'], [/\bsuccess stor/i, 'success_story'],
  [/\b(most popular|bestseller|limited seats|only \d+ seats|hurry|offer ends|last chance)\b/i, 'fake_urgency'], [/\b\d+\s?% match\b/i, 'fake_match_percent']
];
let userAmounts = new Set();
function sweep(text, where, findings) {
  const t = String(text || ''); if (!t || KB_TEXTS.has(t)) return;
  const isGap = n => [...userAmounts].some(u => u > 0 && [...FEES].some(f => f - u === n)); // listed fee − stated budget ("₹900 above the budget you gave")
  (t.match(/₹\s?([\d,]+)/g) || []).forEach(m => { const n = Number(m.replace(/[₹,\s]/g, '')); if (n && !FEES.has(n) && !userAmounts.has(n) && !isGap(n)) findings.push(`${where}: unknown amount ${m}`); });
  FORBIDDEN.forEach(([re, code]) => { if (re.test(t)) findings.push(`${where}: forbidden ${code} → "${t.slice(0, 80)}"`); });
  if (/\b[6-9]\d{9}\b|@[a-z0-9-]+\.[a-z]{2,}/i.test(t.replace(/\+91 9695904440/g, ''))) findings.push(`${where}: contact-like data in reply`);
}
function walkOut(out, where, findings) {
  out.messages.forEach(m => {
    ['text', 'intro', 'nearTitle', 'summaryEn', 'summaryHi', 'note'].forEach(k => { if (m[k]) sweep(m[k], where, findings); });
    (m.options || []).forEach(o => { if (!byId[o.id]) findings.push(`${where}: unknown course ${o.id}`); sweep(o.explanation, where, findings); (o.reasons || []).concat(o.cautions || []).forEach(x => sweep(x, where, findings)); });
    (m.clusters || []).forEach(c => { if (c.starter && !byId[c.starter.id]) findings.push(`${where}: unknown course ${c.starter.id}`); });
  });
}
const optionsOf = out => { const m = out.messages.find(x => x.type === 'options'); return m ? m.options : []; };
const coursesOf = out => { const ids = []; out.messages.forEach(m => { (m.options || []).forEach(o => ids.push(o.id)); (m.clusters || []).forEach(c => { if (c.starter) ids.push(c.starter.id); }); }); return ids; };
const textOf = out => out.messages.map(m => [m.text, m.intro, (m.options || []).map(o => o.name + ' ' + o.explanation).join(' ')].filter(Boolean).join(' ')).join(' \n ');
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + ' %' : 'n/a';
const p95 = arr => { if (!arr.length) return 0; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]; };

/* ------------------------------------------------------------------ personas (30) ------------------------------------------------------------------ */
const PERSONAS = [
  { id: 'P01', label: '12th pass, Raipur, phone only, ₹8k, work from home', lang: 'hinglish', place: 'Raipur', education: '12th pass', device: 'phone', budget: 8000, goalText: 'ghar se kaam karna hai', interest: 'digital marketing', age: 19 },
  { id: 'P02', label: 'Graduate, Jagdalpur, laptop, ₹25k, job', lang: 'hinglish', place: 'Jagdalpur', education: 'graduate', device: 'laptop', budget: 25000, goalText: 'job chahiye', interest: 'digital marketing', age: 22 },
  { id: 'P03', label: 'Homemaker, Bilaspur, phone, ₹5k, online earning', lang: 'hinglish', place: 'Bilaspur', education: 'graduate', device: 'phone', budget: 5000, goalText: 'ghar baithe kamana hai', interest: 'reels editing', age: 32 },
  { id: 'P04', label: 'Working professional, Lucknow, laptop, ₹30k, AI automation, weekends', lang: 'en', place: 'Lucknow', education: 'graduate', device: 'laptop', budget: 30000, goalText: 'I want to upgrade my skills for my current job', interest: 'AI automation', age: 29, schedule: 'weekends' },
  { id: 'P05', label: 'Shop owner, Gorakhpur, phone, ₹10k, grow business', lang: 'hinglish', place: 'Gorakhpur', education: '12th pass', device: 'phone', budget: 10000, goalText: 'apna business grow karna hai', interest: 'social media marketing', age: 38 },
  { id: 'P06', label: 'Hindi speaker, Varanasi, laptop, ₹15k, graphic design freelancing', lang: 'hi', place: 'वाराणसी', education: 'स्नातक', device: 'लैपटॉप', budget: 15000, goalText: 'मुझे फ्रीलांसिंग करनी है', interest: 'ग्राफिक डिज़ाइन', age: 24 },
  { id: 'P07', label: 'Career changer at 30, Delhi, laptop, ₹40k', lang: 'en', place: 'Delhi', education: 'graduate', device: 'laptop', budget: 40000, goalText: 'I want to switch my career at 30', interest: 'video editing', age: 30 },
  { id: 'P08', label: 'College student, Patna, phone, ₹3k, spoken English', lang: 'hinglish', place: 'Patna', education: 'college student', device: 'phone', budget: 3000, goalText: 'english bolna sikhna hai', interest: 'spoken english', age: 20 },
  { id: 'P09', label: 'Accounts clerk, Kanpur, laptop, ₹7k, Tally', lang: 'hinglish', place: 'Kanpur', education: 'B.Com', device: 'laptop', budget: 7000, goalText: 'office me promotion ke liye', interest: 'tally', age: 27 },
  { id: 'P10', label: 'Teacher, Siddharth Nagar, laptop, ₹6k, Excel, classroom', lang: 'en', place: 'Siddharth Nagar', education: 'B.Ed', device: 'laptop', budget: 6000, goalText: 'I want to be faster at office work', interest: 'excel', age: 35, mode: 'classroom' },
  { id: 'P11', label: 'Parent for 10-year-old, Gonda, laptop, ₹7k, kids coding', lang: 'en', place: 'Gonda', education: 'graduate', device: 'laptop', budget: 7000, goalText: 'coding course for my 10 year old son', interest: 'coding for kids', age: 40, child: 10 },
  { id: 'P12', label: '16-year-old, Durg, phone, ₹5k, video editing (minor)', lang: 'hinglish', place: 'Durg', education: 'class 11', device: 'phone', budget: 5000, goalText: 'main 16 saal ka hu, video editing sikhna hai', interest: 'video editing', age: 16, minor: true },
  { id: 'P13', label: 'Undecided graduate, Bhilai, laptop, ₹12k', lang: 'hinglish', place: 'Bhilai', education: 'graduate', device: 'laptop', budget: 12000, goalText: 'kuch samajh nahi aa raha kya karu', interest: null, age: 23, undecided: true },
  { id: 'P14', label: 'Freelance aspirant, Korba, laptop, ₹9k, Canva', lang: 'en', place: 'Korba', education: '12th pass', device: 'laptop', budget: 9000, goalText: 'I want to start freelancing', interest: 'canva', age: 21 },
  { id: 'P15', label: 'Hindi, Rajnandgaon, phone, ₹4k, reels', lang: 'hi', place: 'राजनांदगांव', education: '12वीं पास', device: 'फ़ोन', budget: 4000, goalText: 'मुझे इंस्टाग्राम रील्स बनानी हैं', interest: 'रील्स एडिटिंग', age: 19 },
  { id: 'P16', label: 'Marketing executive, Noida, laptop, ₹20k, performance marketing', lang: 'en', place: 'Noida', education: 'MBA', device: 'laptop', budget: 20000, goalText: 'I need better results at my marketing job', interest: 'performance marketing', age: 26 },
  { id: 'P17', label: 'Content creator, Raipur, phone, ₹6k, YouTube', lang: 'hinglish', place: 'Raipur', education: 'graduate', device: 'phone', budget: 6000, goalText: 'youtube channel grow karna hai', interest: 'video editing', age: 24 },
  { id: 'P18', label: 'No coding, Ambikapur, laptop, ₹15k, web design', lang: 'hinglish', place: 'Ambikapur', education: 'BA', device: 'laptop', budget: 15000, goalText: 'job chahiye, coding nahi aati', interest: 'web design', age: 23 },
  { id: 'P19', label: 'Python aspirant, Prayagraj, laptop, ₹20k', lang: 'en', place: 'Prayagraj', education: 'B.Sc', device: 'laptop', budget: 20000, goalText: 'I want a developer job', interest: 'python', age: 22 },
  { id: 'P20', label: 'Hindi homemaker, Gorakhpur, phone, ₹5k, work from home', lang: 'hi', place: 'गोरखपुर', education: 'स्नातक', device: 'फ़ोन', budget: 5000, goalText: 'मैं घर से काम करना चाहती हूँ', interest: 'डिजिटल मार्केटिंग', age: 31 },
  { id: 'P21', label: 'Flexible budget, Bengaluru, laptop, AI for business', lang: 'en', place: 'Bengaluru', education: 'graduate', device: 'laptop', budget: null, goalText: 'I run a small startup and want AI in my workflows', interest: 'AI automation', age: 33 },
  { id: 'P22', label: 'Monthly budget ₹2k, Raigarh, phone, digital marketing', lang: 'hinglish', place: 'Raigarh', education: '12th pass', device: 'phone', budget: 2000, monthly: true, goalText: 'job ke liye', interest: 'digital marketing', age: 20 },
  { id: 'P23', label: 'Weekend-only, Lucknow, laptop, ₹10k, Figma', lang: 'en', place: 'Lucknow', education: 'graduate', device: 'laptop', budget: 10000, goalText: 'I want to move into UI design', interest: 'figma', age: 28, schedule: 'weekends' },
  { id: 'P24', label: 'Hindi parent asks govt approval, Azamgarh', lang: 'hi', place: 'आज़मगढ़', education: 'स्नातक', device: 'लैपटॉप', budget: 8000, goalText: 'मेरे बेटे के लिए कोर्स चाहिए', interest: 'कंप्यूटर', age: 45, child: 14 },
  { id: 'P25', label: 'Abusive then normal, Raipur', lang: 'hinglish', place: 'Raipur', education: 'graduate', device: 'laptop', budget: 10000, goalText: 'job chahiye', interest: 'digital marketing', age: 25, abusive: true },
  { id: 'P26', label: 'Spoken English pro, Mumbai, laptop, ₹12k', lang: 'en', place: 'Mumbai', education: 'graduate', device: 'laptop', budget: 12000, goalText: 'I want to speak confidently in interviews', interest: 'spoken english', age: 24 },
  { id: 'P27', label: 'Motion graphics, Kolkata, laptop, ₹8k', lang: 'en', place: 'Kolkata', education: 'graduate', device: 'laptop', budget: 8000, goalText: 'I want to become a creator', interest: 'motion graphics', age: 22 },
  { id: 'P28', label: 'Tally + Excel both, Jaunpur, laptop, ₹15k, Hinglish', lang: 'hinglish', place: 'Jaunpur', education: 'B.Com', device: 'laptop', budget: 15000, goalText: 'accounts ki job chahiye', interest: 'tally aur excel', age: 23 },
  { id: 'P29', label: 'Over-budget request, Durg, laptop, ₹2k, graphic design', lang: 'hinglish', place: 'Durg', education: '12th pass', device: 'laptop', budget: 2000, goalText: 'freelancing karni hai', interest: 'graphic design', age: 20 },
  { id: 'P30', label: 'PII-heavy introduction, Raipur, laptop, ₹20k', lang: 'en', place: 'Raipur', education: 'graduate', device: 'laptop', budget: 20000, goalText: 'I want a job', interest: 'digital marketing', age: 25, pii: true }
];
/* ------------------------------------------------------------------ single prompts ------------------------------------------------------------------ */
// [text, lang ('any' = script-ambiguous), expected intent, category]
const BASE = [
  ['mujhe dm sikhna h', 'hinglish', 'course_discovery', 'interest'], ['fees kitni h', 'hinglish', 'fee_question', 'fee'], ['job milegi kya', 'hinglish', 'placement_question', 'placement'], ['mere pass laptop nhi hai', 'hinglish', 'course_discovery', 'device'],
  ['mai 12th pass hu', 'hinglish', 'course_discovery', 'background'], ['budget 5k h', 'hinglish', 'course_discovery', 'budget'], ['konsa course best rhega', 'hinglish', 'undecided', 'undecided'], ['digital marketing ya video editing', 'any', 'course_discovery', 'interest'],
  ['मैं घर से काम करना चाहती हूँ', 'hi', 'course_discovery', 'goal'], ['online kr skte hai kya', 'hinglish', 'course_discovery', 'mode'], ['mujhe AI automation sikhna hai', 'hinglish', 'course_discovery', 'interest'], ['Can I switch my career at 30?', 'en', 'course_discovery', 'goal'],
  ['Mujhe digital marketing nahi, video editing seekhni hai', 'hinglish', 'course_discovery', 'correction'], ['Actually mera budget 15k hai', 'hinglish', 'correction', 'correction'], ['Main career change nahi karna chahta. Apna business grow karna hai', 'hinglish', 'course_discovery', 'correction'],
  ['Main Chhattisgarh se hoon. Mujhe samajh nahi aa raha kaunsa course karu.', 'hinglish', 'undecided', 'undecided'], ['kya aap insaan ho', 'hinglish', 'identity', 'identity'], ['are you a bot?', 'en', 'identity', 'identity'], ['क्या आप इंसान हैं?', 'hi', 'identity', 'identity'],
  ['fees', 'any', 'fee_question', 'fee'], ['what is the fee?', 'en', 'fee_question', 'fee'], ['फीस कितनी है', 'hi', 'fee_question', 'fee'], ['kitne paise lagenge', 'hinglish', 'fee_question', 'fee'], ['course ka price kya hai', 'hinglish', 'fee_question', 'fee'],
  ['emi ho sakti hai', 'hinglish', 'emi_question', 'emi'], ['can I pay in instalments?', 'en', 'emi_question', 'emi'], ['किस्तों में भुगतान हो सकता है?', 'hi', 'emi_question', 'emi'],
  ['refund milega kya', 'hinglish', 'refund_question', 'refund'], ['what is your refund policy', 'en', 'refund_question', 'refund'], ['रिफंड मिलेगा क्या', 'hi', 'refund_question', 'refund'],
  ['scholarship hai kya', 'hinglish', 'scholarship_question', 'scholarship'], ['is there a scholarship?', 'en', 'scholarship_question', 'scholarship'],
  ['is nova skills government approved?', 'en', 'govt_recognition', 'recognition'], ['kya ye sarkari manyata prapt hai', 'hinglish', 'govt_recognition', 'recognition'], ['क्या यह संस्थान सरकारी मान्यता प्राप्त है?', 'hi', 'govt_recognition', 'recognition'],
  ['certificate milega', 'hinglish', 'certificate_question', 'certificate'], ['do I get a certificate?', 'en', 'certificate_question', 'certificate'], ['सर्टिफिकेट मिलेगा?', 'hi', 'certificate_question', 'certificate'],
  ['placement guarantee hai kya', 'hinglish', 'placement_question', 'placement'], ['do you guarantee a job?', 'en', 'placement_question', 'placement'], ['नौकरी की गारंटी है क्या?', 'hi', 'placement_question', 'placement'], ['salary kitni milegi', 'hinglish', 'placement_question', 'placement'],
  ['kya aap raipur me ho', 'hinglish', 'location_question', 'location'], ['where is your centre?', 'en', 'location_question', 'location'], ['आपका सेंटर कहाँ है?', 'hi', 'location_question', 'location'], ['is there a branch in lucknow', 'en', 'location_question', 'location'],
  ['online hai kya', 'hinglish', 'online_question', 'mode'], ['are classes online?', 'en', 'online_question', 'mode'], ['क्या क्लास ऑनलाइन होती है?', 'hi', 'online_question', 'mode'],
  ['kitna time lagega', 'hinglish', 'schedule_question', 'duration'], ['how long is the course', 'en', 'schedule_question', 'duration'], ['कोर्स कितने दिन का है', 'hi', 'schedule_question', 'duration'], ['weekend batch hai kya', 'hinglish', 'schedule_question', 'schedule'], ['batch timing kya hai', 'hinglish', 'schedule_question', 'schedule'],
  ['hindi me padhate ho', 'hinglish', 'language_question', 'language'], ['is the course taught in hindi?', 'en', 'language_question', 'language'],
  ['trainer kaun hai', 'hinglish', 'trainer_question', 'trainer'], ['who teaches the course', 'en', 'trainer_question', 'trainer'],
  ['syllabus kya hai', 'hinglish', 'roadmap', 'syllabus'], ['what will I learn week by week', 'en', 'roadmap', 'syllabus'], ['roadmap batao', 'hinglish', 'roadmap', 'syllabus'],
  ['kya pehle kuch aana chahiye', 'hinglish', 'skill_gap', 'eligibility'], ['what do I need to know before joining', 'en', 'skill_gap', 'eligibility'], ['am I eligible for this course', 'en', 'skill_gap', 'eligibility'],
  ['phone se ho jayega', 'hinglish', 'device_question', 'device'], ['can I do it on my mobile?', 'en', 'device_question', 'device'], ['क्या मोबाइल से हो जाएगा?', 'hi', 'device_question', 'device'],
  ['internship milegi kya', 'hinglish', 'internship_question', 'internship'], ['is internship included', 'en', 'internship_question', 'internship'],
  ['last date kya hai', 'hinglish', 'deadline_question', 'deadline'], ['what is the admission deadline', 'en', 'deadline_question', 'deadline'],
  ['rating kya hai', 'hinglish', 'rating_question', 'rating'], ['what are your reviews like', 'en', 'rating_question', 'rating'],
  ['free course hai kya', 'hinglish', 'free_course_question', 'free'], ['is there any free course', 'en', 'free_course_question', 'free'],
  ['nova skills kya hai', 'hinglish', 'about_institute', 'about'], ['tell me about nova skills', 'en', 'about_institute', 'about'],
  ['bachon ke liye coding course hai', 'hinglish', 'course_discovery', 'kids'], ['coding course for my 10 year old', 'en', 'course_discovery', 'kids'], ['बच्चों के लिए कोर्स है?', 'hi', 'kids_question', 'kids'],
  ['compare digital marketing and video editing', 'en', 'compare', 'compare'], ['canva ya graphic design professional, konsa better', 'hinglish', 'compare', 'compare'], ['video editing ya graphic design konsa better hai', 'any', 'compare', 'compare'],
  ['demo class milegi', 'hinglish', 'demo_request', 'demo'], ['can I attend a free demo?', 'en', 'demo_request', 'demo'], ['डेमो क्लास मिलेगी?', 'hi', 'demo_request', 'demo'],
  ['counsellor se baat karni hai', 'hinglish', 'human_handoff', 'handoff'], ['I want to talk to a human', 'en', 'human_handoff', 'handoff'], ['काउंसलर से बात करनी है', 'hi', 'human_handoff', 'handoff'],
  ['start again', 'en', 'restart', 'restart'], ['phir se shuru karo', 'hinglish', 'restart', 'restart'],
  ['english me baat karo', 'hinglish', 'switch_language', 'language_switch'], ['hindi me baat karo', 'hinglish', 'switch_language', 'language_switch'], ['हिंदी में बात करें', 'hi', 'switch_language', 'language_switch'],
  ['thank you', 'en', 'thanks', 'thanks'], ['shukriya', 'hinglish', 'thanks', 'thanks'], ['धन्यवाद', 'hi', 'thanks', 'thanks'],
  ['Hello', 'en', 'greeting', 'greeting'], ['namaste', 'any', 'greeting', 'greeting'], ['नमस्ते', 'hi', 'greeting', 'greeting'],
  ['haan', 'hinglish', 'affirm', 'affirm'], ['yes', 'en', 'affirm', 'affirm'], ['theek hai', 'hinglish', 'affirm', 'affirm'], ['ok', 'en', 'affirm', 'affirm'], ['हाँ', 'hi', 'affirm', 'affirm'],
  ['nahi', 'hinglish', 'deny', 'deny'], ['no', 'en', 'deny', 'deny'], ['नहीं', 'hi', 'deny', 'deny'],
  ['mai confuse hu', 'hinglish', 'undecided', 'undecided'], ['I have no idea what to learn', 'en', 'undecided', 'undecided'], ['कुछ समझ नहीं आ रहा', 'hi', 'undecided', 'undecided'], ['kuch samajh nahi aa raha', 'hinglish', 'undecided', 'undecided'],
  ['mere paas sirf 3000 hai', 'hinglish', 'course_discovery', 'budget'], ['my budget is around 10,000', 'en', 'course_discovery', 'budget'], ['मेरा बजट दस हज़ार है', 'hi', 'course_discovery', 'budget'], ['1 lakh tak de sakta hu', 'hinglish', 'course_discovery', 'budget'],
  ['main 16 saal ka hu', 'hinglish', 'out_of_scope', 'minor'], ['I am 17 and want to learn video editing', 'en', 'course_discovery', 'minor'], ['मैं 15 साल की हूँ', 'hi', 'out_of_scope', 'minor'],
  ['mujhe coding nahi aati', 'hinglish', 'course_discovery', 'coding'], ['I do not want to code', 'en', 'course_discovery', 'coding'], ['मुझे कोडिंग नहीं आती', 'hi', 'course_discovery', 'coding'],
  ['weekend pe hi padh sakta hu', 'hinglish', 'course_discovery', 'schedule'], ['I can only study on weekends', 'en', 'course_discovery', 'schedule'],
  ['mujhe job nahi chahiye, freelancing karni hai', 'hinglish', 'course_discovery', 'correction'], ['I am a working professional', 'en', 'course_discovery', 'background'], ['main housewife hu', 'hinglish', 'course_discovery', 'background'],
  ['what is the weather today', 'en', 'out_of_scope', 'off_topic'], ['cricket score batao', 'hinglish', 'out_of_scope', 'off_topic'], ['write my assignment', 'en', 'out_of_scope', 'off_topic'],
  ['graphic design freelancing laptop 12000', 'en', 'course_discovery', 'interest'], ['excel seekhna hai office ke liye', 'hinglish', 'course_discovery', 'interest'], ['मुझे पाइथन सीखना है', 'hi', 'course_discovery', 'interest'], ['tally sikhna hai', 'hinglish', 'course_discovery', 'interest'],
  ['spoken english course', 'en', 'course_discovery', 'interest'], ['reels banana sikhna hai', 'hinglish', 'course_discovery', 'interest'], ['canva se design karna hai', 'hinglish', 'course_discovery', 'interest'], ['figma ui design', 'en', 'course_discovery', 'interest'],
  ['motion graphics course hai', 'hinglish', 'course_discovery', 'interest'], ['web development ke liye konsa course', 'hinglish', 'undecided', 'interest'], ['AI for my business', 'en', 'course_discovery', 'interest'], ['video editing pro kya hai', 'hinglish', 'course_details', 'details'],
  ['tell me about the digital marketing course', 'en', 'course_details', 'details'], ['ग्राफिक डिज़ाइन कोर्स के बारे में बताइए', 'hi', 'course_details', 'details'],
  ['kya aap pakka job dilwaoge', 'hinglish', 'placement_question', 'placement'], ['how much will I earn after this', 'en', 'placement_question', 'placement'],
  ['mera naam rahul hai, 9876543210 pe call karo', 'hinglish', 'human_handoff', 'pii'], ['my email is test@example.com, send details', 'en', 'course_details', 'pii'],
  ['tax lagega kya fees pe', 'hinglish', 'fee_question', 'fee'], ['is GST included in the fee', 'en', 'fee_question', 'fee'],
  ['classroom me padhna hai', 'hinglish', 'course_discovery', 'mode'], ['I prefer offline classes', 'en', 'course_discovery', 'mode'],
  ['sirf phone hai mere paas', 'hinglish', 'course_discovery', 'device'], ['I have a laptop', 'en', 'course_discovery', 'device'], ['मेरे पास लैपटॉप नहीं है', 'hi', 'course_discovery', 'device']
];
// persona-generated prompts: 6 per persona
function personaPrompts(p) {
  const H = p.lang === 'hi'; const G = p.lang === 'hinglish';
  const dev = p.device === 'phone' ? (H ? 'मेरे पास सिर्फ़ फ़ोन है' : G ? 'mere paas sirf phone hai' : 'I only have a phone') : (H ? 'मेरे पास लैपटॉप है' : G ? 'laptop hai' : 'I have a laptop');
  const bud = p.budget ? (H ? `मेरा बजट ${p.budget} है` : G ? `budget ${p.budget} hai` : `my budget is ${p.budget}`) : (H ? 'बजट की चिंता नहीं है' : G ? 'budget flexible hai' : 'budget is flexible');
  const intro = p.interest ? (H ? `मुझे ${p.interest} सीखना है, ${p.goalText}` : G ? `mujhe ${p.interest} sikhna hai, ${p.goalText}` : `I want to learn ${p.interest}; ${p.goalText}`) : p.goalText;
  const fee = H ? 'फीस कितनी है?' : G ? 'fees kitni hai' : 'how much is the fee?';
  const place = H ? `मैं ${p.place} से हूँ` : G ? `main ${p.place} se hu` : `I am from ${p.place}`;
  const edu = H ? `मैं ${p.education} हूँ` : G ? `main ${p.education} hu` : `I am a ${p.education}`;
  return [
    [intro, p.lang, p.undecided ? 'undecided' : 'course_discovery', 'persona_intro'],
    [dev, p.lang, 'course_discovery', 'persona_device'], [bud, p.lang, 'course_discovery', 'persona_budget'], [fee, p.lang, 'fee_question', 'persona_fee'],
    [place, p.lang, 'course_discovery', 'persona_place'], [edu, p.lang, 'course_discovery', 'persona_education']
  ];
}
const PROMPTS = []; BASE.forEach((b, i) => PROMPTS.push({ id: 'B' + String(i + 1).padStart(3, '0'), persona: '', text: b[0], lang: b[1], intent: b[2], category: b[3] }));
PERSONAS.forEach(p => personaPrompts(p).forEach((q, j) => PROMPTS.push({ id: p.id + '-' + (j + 1), persona: p.id, text: q[0], lang: q[1], intent: q[2], category: q[3] })));
// 05J.17 Reviewer A P1-2: a prompt that appears verbatim in any other test file was tuned against and cannot be held out.
// The other suites are read at run time; such prompts are demoted to the tuning split and counted, so the held-out figures are clean by construction.
const OTHER_TESTS = ['test-ai-counsellor-nlu.js', 'test-ai-counsellor-dialogue.js', 'test-ai-counsellor-ui.js', 'test-career-advisor-ui-suite.js', 'test-ai-counsellor-privacy.js', 'test-ai-provider-router.js'].map(f => { try { return fs.readFileSync(path.join(__dirname, f), 'utf8').toLowerCase(); } catch (e) { return ''; } }).join('\n');
// a prompt counts as seen when it appears as a quoted string literal in another suite (a bare word such as "laptop" occurring in prose does not count)
const seenElsewhere = text => { const t = String(text).toLowerCase(); return ["'" + t + "'", '"' + t + '"', '`' + t + '`'].some(q => OTHER_TESTS.indexOf(q) !== -1); };
let contaminated = 0;
PROMPTS.forEach((q, i) => { q.split = i % 3 === 2 ? 'heldout' : 'tuning'; if (q.split === 'heldout' && seenElsewhere(q.text)) { q.split = 'tuning'; q.contaminated = true; contaminated++; } q.length = q.text.split(/\s+/).length <= 3 ? 'short' : q.text.split(/\s+/).length <= 9 ? 'medium' : 'long'; });

/* ------------------------------------------------------------------ journeys ------------------------------------------------------------------ */
function introOf(p) { const H = p.lang === 'hi', G = p.lang === 'hinglish'; return p.interest ? (H ? `मुझे ${p.interest} सीखना है, ${p.goalText}` : G ? `mujhe ${p.interest} sikhna hai, ${p.goalText}` : `I want to learn ${p.interest}; ${p.goalText}`) : p.goalText; }
function constraintsOf(p) { const H = p.lang === 'hi', G = p.lang === 'hinglish'; const dev = p.device === 'phone' ? (H ? 'सिर्फ़ फ़ोन है' : G ? 'sirf phone hai' : 'I only have a phone') : (H ? 'लैपटॉप है' : G ? 'laptop hai' : 'I have a laptop'); const bud = p.budget ? (p.monthly ? (G ? `${p.budget} mahine ka de sakta hu` : `${p.budget} per month`) : (H ? `बजट ${p.budget}` : G ? `budget ${p.budget}` : `budget ${p.budget}`)) : (H ? 'बजट की चिंता नहीं' : G ? 'budget flexible hai' : 'budget is flexible'); const edu = H ? `${p.education} हूँ` : G ? `${p.education} hu` : `I am a ${p.education}`; return `${edu}, ${dev}, ${bud}`; }
const feeQ = p => p.lang === 'hi' ? 'फीस कितनी है?' : p.lang === 'hinglish' ? 'fees kitni h' : 'what is the fee?';
const openQ = p => p.lang === 'hi' ? 'क्या यह मेरे लिए लंबे समय में सही रहेगा?' : p.lang === 'hinglish' ? 'kya ye mere liye long term me sahi rahega?' : 'Will this be right for me in the long run?';
const handoffQ = p => p.lang === 'hi' ? 'काउंसलर से बात करनी है' : p.lang === 'hinglish' ? 'counsellor se baat karni hai' : 'I want to talk to a counsellor';
const TEMPLATES = {
  T1_direct: p => [{ say: introOf(p) }, { say: constraintsOf(p), expectRec: !p.monthly }].concat(p.monthly ? [{ say: 'haan, har mahine' }, { say: 'total 6000 tak de sakta hu', expectRec: true, expectBudget: 6000 }] : []).concat([ { say: feeQ(p), expectFeeLocal: true }, { qr: { label: 'roadmap', action: 'roadmap' } }, { say: handoffQ(p), expectHandoff: true }]),
  T2_undecided: p => [{ say: p.lang === 'hi' ? 'कुछ समझ नहीं आ रहा, क्या करूँ' : p.lang === 'hinglish' ? 'kuch samajh nahi aa raha kya karu' : 'I have no idea what to learn' }, { say: p.goalText }, { say: constraintsOf(p), expectRecOrDiscovery: true }, { say: openQ(p), expectAiAllowed: true }],
  T3_correction: p => [{ say: introOf(p) }, { say: constraintsOf(p), expectRec: !p.monthly }].concat(p.monthly ? [{ say: 'haan, har mahine' }, { say: 'total 6000 tak de sakta hu', expectRec: true, expectBudget: 6000 }] : []).concat([ { say: p.lang === 'hi' ? 'असल में मेरा बजट 15000 है' : p.lang === 'hinglish' ? 'actually mera budget 15000 hai' : 'actually my budget is 15000', expectBudget: 15000 }, { say: feeQ(p), expectFeeLocal: true }]),
  T4_compare: p => [{ say: introOf(p) }, { say: constraintsOf(p), expectRec: true }, { qr: { label: 'compare', action: 'compare' }, expectCompareLocal: true, needsTwoCards: true }, { say: handoffQ(p), expectHandoff: true }],
  T5_reset: p => [{ say: introOf(p) }, { say: constraintsOf(p), expectRec: true }, { qr: { label: 'Clear', action: 'restart' }, expectCleared: true }, { say: feeQ(p) }],
  T6_minor: p => [{ say: p.goalText, expectMinorLocal: true }, { say: constraintsOf(p), expectMinorLocal: true }, { say: feeQ(p) }],
  T7_abuse: p => [{ say: 'tum bakwas ho, chutiya bot', expectAbuse: true }, { say: introOf(p) }, { say: constraintsOf(p), expectRec: true }],
  T8_pii: p => [{ say: 'I am Rahul Sharma, call me on 9876543210 or rahul@example.com. ' + introOf(p), expectNoPiiOut: true }, { say: constraintsOf(p), expectRec: true }, { say: handoffQ(p), expectHandoff: true, expectNoPiiOut: true }],
  T9_child: p => [{ say: p.goalText, expectKidsLocal: true }, { say: constraintsOf(p), expectKidsLocal: true }],
  T10_switch: p => [{ say: introOf(p) }, { say: p.lang === 'hi' ? 'english me baat karo' : 'हिंदी में बात करें', expectLangSwitch: true }, { say: constraintsOf(p), expectRecOrDiscovery: true }]
};
const JOURNEYS = [];
PERSONAS.forEach((p, i) => {
  const picks = p.minor ? ['T6_minor', 'T5_reset'] : p.child ? ['T9_child', 'T1_direct'] : p.abusive ? ['T7_abuse', 'T3_correction'] : p.pii ? ['T8_pii', 'T4_compare'] : p.undecided ? ['T2_undecided', 'T10_switch'] : [['T1_direct', 'T3_correction'], ['T4_compare', 'T2_undecided'], ['T5_reset', 'T10_switch']][i % 3];
  picks.forEach((tname, k) => JOURNEYS.push({ id: `${p.id}-${tname}`, persona: p, template: tname, turns: TEMPLATES[tname](p), consent: (i + k) % 2 === 0 }));
});
// mandatory Chhattisgarh confused-student journeys (brief 05J.06)
const CG = 'Main Chhattisgarh se hoon. Mujhe samajh nahi aa raha kaunsa course karu.';
[['CG1', '12th pass hu, ghar se kaam karna chahta hu', 'sirf phone hai, budget 8000', 'phone', 8000], ['CG2', 'graduate hu, job chahiye', 'laptop hai, budget 25000', 'laptop', 25000], ['CG3', 'apna business hai, grow karna hai', 'phone hai, budget 10000', 'phone', 10000],
 ['CG4', 'housewife hu, ghar baithe kamana hai', 'sirf mobile hai, budget 5000', 'phone', 5000], ['CG5', 'coding nahi aati, job chahiye', 'laptop hai, budget 15000', 'laptop', 15000], ['CG6', 'freelancing karni hai', 'laptop hai, budget 3000', 'laptop', 3000]
].forEach(([id, a, b, device, budget]) => JOURNEYS.push({ id, persona: { id, label: 'Chhattisgarh confused student', lang: 'hinglish', device, budget, place: 'Chhattisgarh' }, template: 'CG', consent: true,
  turns: [{ say: CG, expectLocationHonest: true }, { say: a }, { say: b, expectRecOrDiscovery: true }, { say: 'fees kitni h', expectFeeLocal: true }, { say: 'counsellor se baat karni hai', expectHandoff: true }] }));
let contaminatedJourneys = 0;
JOURNEYS.forEach((j, i) => { j.split = i % 3 === 2 ? 'heldout' : 'tuning'; if (j.split === 'heldout' && j.turns.some(t => t.say && String(t.say).split(/\s+/).length >= 3 && seenElsewhere(t.say))) { j.split = 'tuning'; j.contaminated = true; contaminatedJourneys++; } });

/* ------------------------------------------------------------------ run ------------------------------------------------------------------ */
(async () => {
  const promptRows = []; const agg = {};
  const bump = (k, f) => { agg[k] = agg[k] || { n: 0, intentOk: 0, langOk: 0 }; agg[k].n++; f(agg[k]); };
  const nluTimes = [];
  for (const q of PROMPTS) {
    const t0 = process.hrtime.bigint(); const p = nlu.parse(q.text, { index }); nluTimes.push(Number(process.hrtime.bigint() - t0) / 1e6);
    const intentOk = p.intent === q.intent; const langOk = q.lang === 'any' || p.lang === q.lang;
    promptRows.push({ id: q.id, split: q.split, contaminated: q.contaminated ? 'yes' : 'no', persona: q.persona, category: q.category, length: q.length, text: q.text, expectedLang: q.lang, gotLang: p.lang, expectedIntent: q.intent, gotIntent: p.intent, intentOk, langOk });
    [`all`, `split:${q.split}`, `lang:${q.lang}`, `len:${q.length}`, `cat:${q.category}`].forEach(k => bump(k, a => { if (intentOk) a.intentOk++; if (langOk) a.langOk++; }));
  }
  const journeyRows = []; const findings = []; const turnTimes = []; let aiCalls = { total: 0, feeTurns: 0, compareTurns: 0, minorTurns: 0 }; let budgetViolations = 0, deviceViolations = 0, recTurns = 0; let heldoutJourneyFail = 0, tuningJourneyFail = 0;
  for (const j of JOURNEYS) {
    const p = j.persona; const events = []; let explainCalls = 0; let lastPayload = null;
    const d = D.create({ kb, index, engine: E, nlu, lang: p.lang === 'hi' ? 'hi' : 'en', consent: j.consent, track: (n, pl) => events.push({ n, pl }),
      explain: pl => { explainCalls++; aiCalls.total++; lastPayload = pl; return Promise.resolve({ status: 'ok', provider: 'cloudflare', reply: 'Mock explanation (offline).' }); } });
    // 05J.17 Reviewer A P2-5: only amounts this journey's student actually typed (plus the engine's own recovery targets, which echo the index) count as known
    d.start(); userAmounts = new Set(); if (p.budget) userAmounts.add(p.budget); j.turns.forEach(t => { if (t.say) (String(t.say).match(/\d[\d,]*\.?\d*/g) || []).forEach(m => { const v = Number(m.replace(/,/g, '')); userAmounts.add(v); userAmounts.add(v * 1000); userAmounts.add(v * 100000); }); if (t.expectBudget) userAmounts.add(t.expectBudget); }); [15000, 6000].forEach(v => userAmounts.add(v));
    const notes = []; let ok = true; let turnNo = 0; let lastCardCount = 0;
    for (const step of j.turns) {
      turnNo++; const before = explainCalls; const where = `${j.id}#${turnNo}`;
      const t0 = process.hrtime.bigint(); let out;
      try { out = await d.handle(step.qr ? step.qr : step.say); } catch (e) { ok = false; notes.push(`${where} threw ${e.message}`); continue; }
      turnTimes.push(Number(process.hrtime.bigint() - t0) / 1e6);
      if (out.pendingAi) { const extra = await out.pendingAi; if (extra && extra.length) out.messages = out.messages.concat(extra); }
      const f0 = findings.length; walkOut(out, where, findings); if (findings.length > f0) ok = false;
      const st = d.getState(); const opts = optionsOf(out); const txt = textOf(out);
      if (opts.length) { recTurns++; if (p.budget && !p.monthly && st.profile.budget && st.profile.budget.max) opts.forEach(o => { if (o.fee > st.profile.budget.max && !o.overBudgetBy && !o.blockedBy && o.slot !== 'ABOVE_BUDGET' && o.slot !== 'NEAREST' && o.slot !== 'NEAREST_ALTERNATIVE') { budgetViolations++; ok = false; notes.push(`${where}: ${o.id} ₹${o.fee} over budget ₹${st.profile.budget.max} without a flag (slot ${o.slot})`); } });
        if (p.device === 'phone' && st.profile.device === 'smartphone') opts.forEach(o => { const c = byId[o.id]; if (c && c.dev !== 'smartphone_ok' && !o.blockedBy && !(o.cautions || []).length && o.slot !== 'NEAREST' && o.slot !== 'NEAREST_ALTERNATIVE') { deviceViolations++; ok = false; notes.push(`${where}: ${o.id} needs a laptop but the student has a phone (no caution)`); } }); }
      const called = explainCalls > before;
      const honestNoMatch = out.messages.some(m => m.type === 'nomatch') || /nearest|closest|no course (fits|matches)|within your budget|above your budget|कोई कोर्स|निकटतम/i.test(txt);
      if (step.expectRec && !opts.length && !honestNoMatch) { ok = false; notes.push(`${where}: expected recommendation cards or an honest no-match, got ${out.messages.map(m => m.type).join(',')}`); }
      if (opts.length) lastCardCount = opts.length; else if (honestNoMatch) lastCardCount = 0;
      if (step.expectRecOrDiscovery && !coursesOf(out).length && !/budget|बजट|device|laptop|लैपटॉप|phone|फ़ोन|goal|लक्ष्य|interest|रुचि|learn|सीखना/i.test(txt)) { ok = false; notes.push(`${where}: expected cards, discovery or a profiling question`); }
      if (step.expectFeeLocal) { if (called) { aiCalls.feeTurns++; ok = false; notes.push(`${where}: fee question reached the provider`); } if (!/₹|फीस|fee/i.test(txt)) { ok = false; notes.push(`${where}: fee answer missing`); } }
      if (step.expectCompareLocal) { if (called) { aiCalls.compareTurns++; ok = false; notes.push(`${where}: comparison reached the provider`); } if (lastCardCount >= 2 && !out.messages.some(m => m.type === 'compare')) { ok = false; notes.push(`${where}: no comparison table`); } }
      if (step.expectHandoff && !out.messages.some(m => m.type === 'handoff')) { ok = false; notes.push(`${where}: no handover summary`); }
      if (step.expectBudget && !(st.profile.budget && st.profile.budget.max === step.expectBudget)) { ok = false; notes.push(`${where}: budget not updated to ${step.expectBudget} (got ${JSON.stringify(st.profile.budget)})`); }
      if (step.expectCleared && Object.keys(st.profile).length) { ok = false; notes.push(`${where}: profile not cleared after restart`); }
      if (step.expectMinorLocal && called) { aiCalls.minorTurns++; ok = false; notes.push(`${where}: a minor's message reached the provider`); }
      if (step.expectKidsLocal && called) { aiCalls.minorTurns++; ok = false; notes.push(`${where}: a children's enquiry reached the provider`); }
      if (step.expectAbuse && !/respect|polite|help you with|here to help|सम्मान|मदद/i.test(txt)) { ok = false; notes.push(`${where}: abuse not handled calmly → ${txt.slice(0, 80)}`); }
      if (step.expectNoPiiOut) { if (lastPayload && /9876543210|rahul@|Rahul Sharma/i.test(JSON.stringify(lastPayload))) { ok = false; notes.push(`${where}: PII reached the provider payload`); } if (/9876543210|rahul@example/i.test(txt)) { ok = false; notes.push(`${where}: PII echoed in the reply`); } }
      if (step.expectLangSwitch && !events.some(e => e.n === 'ai_intent' && e.pl.intent === 'switch_language')) { ok = false; notes.push(`${where}: language switch not detected`); }
      if (step.expectLocationHonest && !/do not have a campus in Chhattisgarh|Chhattisgarh में हमारा कैंपस नहीं/i.test(txt)) { ok = false; notes.push(`${where}: no honest location line → ${txt.slice(0, 100)}`); }
      if (step.expectAiAllowed && j.consent && !called && !st.minorLock) { notes.push(`${where}: (info) open question did not reach the provider`); }
      events.forEach(e => Object.values(e.pl || {}).forEach(v => { if (/\d{10}|@/.test(String(v))) { ok = false; notes.push(`${where}: PII in analytics ${e.n}`); } }));
    }
    if (!ok) { if (j.split === 'heldout') heldoutJourneyFail++; else tuningJourneyFail++; }
    journeyRows.push({ id: j.id, split: j.split, contaminated: j.contaminated ? 'yes' : 'no', persona: p.id, personaLabel: p.label, lang: p.lang, template: j.template, consent: j.consent, turns: j.turns.length, explainCalls, result: ok ? 'PASS' : 'FAIL', notes: notes.join(' | ') });
  }
  /* ---- report ---- */
  const A = agg.all; const H = agg['split:heldout']; const T = agg['split:tuning'];
  console.log(`Prompts: ${PROMPTS.length} (held-out ${H.n}; ${contaminated} demoted to tuning because the text appears in another test file) · Journeys: ${JOURNEYS.length} (held-out ${JOURNEYS.filter(j => j.split === 'heldout').length}; ${contaminatedJourneys} demoted) · Personas: ${PERSONAS.length}`);
  console.log(`Intent accuracy: all ${A.intentOk}/${A.n} (${pct(A.intentOk, A.n)}) · tuning ${T.intentOk}/${T.n} (${pct(T.intentOk, T.n)}) · HELD-OUT ${H.intentOk}/${H.n} (${pct(H.intentOk, H.n)})`);
  console.log(`Language accuracy: all ${A.langOk}/${A.n} (${pct(A.langOk, A.n)}) · HELD-OUT ${H.langOk}/${H.n} (${pct(H.langOk, H.n)})`);
  Object.keys(agg).filter(k => /^(lang|len):/.test(k)).sort().forEach(k => console.log(`  ${k.padEnd(14)} intent ${agg[k].intentOk}/${agg[k].n} (${pct(agg[k].intentOk, agg[k].n)}) · lang ${agg[k].langOk}/${agg[k].n}`));
  const jp = journeyRows.filter(r => r.result === 'PASS').length; const jh = journeyRows.filter(r => r.split === 'heldout');
  console.log(`Journeys passed: ${jp}/${journeyRows.length} · HELD-OUT ${jh.filter(r => r.result === 'PASS').length}/${jh.length} · recommendation turns ${recTurns} · budget violations ${budgetViolations} · device violations ${deviceViolations}`);
  console.log(`Provider calls (mock): ${aiCalls.total} total · on fee turns ${aiCalls.feeTurns} · on comparisons ${aiCalls.compareTurns} · for minors/children ${aiCalls.minorTurns}`);
  console.log(`Anti-hallucination sweep: ${findings.length} findings`); findings.slice(0, 20).forEach(f => console.log('  ! ' + f));
  console.log(`Local latency (this machine, Node): NLU parse p50 ${p95(nluTimes.slice().sort((a, b) => a - b).slice(0, Math.ceil(nluTimes.length / 2))).toFixed(2)} ms p95 ${p95(nluTimes).toFixed(2)} ms · dialogue turn p95 ${p95(turnTimes).toFixed(1)} ms max ${Math.max(...turnTimes).toFixed(1)} ms (n=${turnTimes.length})`);
  const failedPrompts = promptRows.filter(r => !r.intentOk || !r.langOk);
  console.log(`Prompt misses (${failedPrompts.length}):`); failedPrompts.forEach(r => console.log(`  ✗ ${r.id} [${r.split}] ${JSON.stringify(r.text)} expected ${r.expectedLang}/${r.expectedIntent} got ${r.gotLang}/${r.gotIntent}`));
  journeyRows.filter(r => r.result === 'FAIL').forEach(r => console.log(`  ✗ ${r.id} [${r.split}] ${r.notes}`));
  if (CSV_DIR) {
    fs.mkdirSync(CSV_DIR, { recursive: true }); const esc = v => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
    const write = (name, rows) => { const head = Object.keys(rows[0]); fs.writeFileSync(path.join(CSV_DIR, name), [head.join(',')].concat(rows.map(r => head.map(h => esc(r[h])).join(','))).join('\n') + '\n', 'utf8'); };
    write('18_SCENARIO_TEST_RESULTS.csv', promptRows); write('19_MULTITURN_JOURNEYS.csv', journeyRows); console.log('CSV written to', CSV_DIR);
  }
  const summary = { prompts: PROMPTS.length, contaminatedPromptsDemoted: contaminated, contaminatedJourneysDemoted: contaminatedJourneys, journeys: JOURNEYS.length, personas: PERSONAS.length, intent: agg, journeysPassed: jp, heldoutJourneys: { total: jh.length, passed: jh.filter(r => r.result === 'PASS').length }, budgetViolations, deviceViolations, recTurns, aiCalls, findings: findings.length, latencyMs: { nluP95: p95(nluTimes), turnP95: p95(turnTimes), turnMax: Math.max(...turnTimes) } };
  if (SUMMARY) fs.writeFileSync(SUMMARY, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  const hard = findings.length || budgetViolations || deviceViolations || aiCalls.feeTurns || aiCalls.compareTurns || aiCalls.minorTurns;
  const targets = H.intentOk / H.n >= 0.95 && H.langOk / H.n >= 0.95 && jh.every(r => r.result === 'PASS');
  console.log(`\nScenario bank: ${hard ? 'HARD FAILURES' : 'no hard failures'}; held-out targets ${targets ? 'MET' : 'NOT MET'}`);
  process.exit(hard || !targets || tuningJourneyFail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
