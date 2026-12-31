/**
 * Phase 05F — input scrubbing and output validation (anti-hallucination gate, brief §31).
 * The deterministic engine owns fees, durations, eligibility and ranking; the model may only explain. Any reply that
 * states an amount, duration or claim not present in the supplied facts is rejected and the client answers locally.
 */

// Review P1-12 / P2-04: Devanagari digits are normalised first; separators `. - / ( ) ,` and spaces are tolerated inside a
// 10-digit mobile; "ravi at gmail dot com" and bare domains ("www.x.in", "instagram.com/ravi") are treated as contact details.
const PHONE_RE = /(\+?91[\s.\-]?)?\b\(?[6-9](?:[\s.\-\/(),]?\d){9}\b/g;      // Indian mobile numbers incl. +91 and any separator pattern
const LONG_DIGITS_RE = /\b\d[\d\s.\-]{8,}\d\b/g;                              // Aadhaar / account / card style digit runs
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SPOKEN_EMAIL_RE = /\b[A-Z0-9._-]{2,}\s*(?:\(at\)|\[at\]|\sat\s|@)\s*[A-Z0-9-]{2,}(?:\s*(?:\.|\(dot\)|\[dot\]|\sdot\s)\s*[A-Z]{2,})+\b/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
const DOMAIN_RE = /\b[A-Z0-9-]+\.(?:com|in|org|net|co|io|me|info|app|xyz|biz|online|site|shop)(?:\.[A-Z]{2})?(?:\/\S*)?/gi;
export const devanagariDigits = s => String(s).replace(/[०-९]/g, d => String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48));

/** Remove direct identifiers before anything leaves the browser or the Function. Amounts like ₹5,000 are kept.
 *  This is pattern-based and NOT exhaustive (names, addresses and unusual formats pass) — the consent copy says so. */
export function scrub(text, maxChars = 1000) {
  let s = devanagariDigits(String(text || '')).replace(/\s+/g, ' ').trim();
  s = s.replace(EMAIL_RE, '[email removed]').replace(SPOKEN_EMAIL_RE, '[email removed]');
  s = s.replace(URL_RE, '[link removed]').replace(DOMAIN_RE, '[link removed]');
  s = s.replace(PHONE_RE, m => (/₹|rs\.?|inr/i.test(m) ? m : '[number removed]'));
  s = s.replace(LONG_DIGITS_RE, '[number removed]');
  return s.slice(0, maxChars);
}

export function parseModelJson(text) {
  const s = String(text || '').trim();
  const start = s.indexOf('{'); const end = s.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try { const obj = JSON.parse(s.slice(start, end + 1)); if (obj && typeof obj === 'object') return obj; } catch (e) { /* fall through */ }
  }
  return { reply: s.replace(/^```(?:json)?|```$/g, '').trim() };
}

/* Claims the counsellor must never make, whatever the facts say (brief §31) */
const FORBIDDEN = [
  { re: /\b(guarantee|guaranteed|assured|pakk[ai]|confirm(ed)? job|job (is )?sure)\b/i, code: 'guarantee' },
  { re: /(गारंटी|गैरंटी|गारण्टी|पक्की नौकरी|नौकरी पक्की|निश्चित नौकरी)/, code: 'guarantee' }, // \b does not work for Devanagari
  { re: /100\s?%\s*(placement|job|refund|success)/i, code: 'hundred_percent' },
  { re: /\bISO[\s-]?\d{4}/i, code: 'iso' }, { re: /\biso[\s-]?certif/i, code: 'iso' },
  { re: /skill\s?india/i, code: 'skill_india' },
  { re: /\b(government|govt\.?|sarkari)[\s-]*(approved|recogni[sz]ed|certified|affiliated)\b/i, code: 'government' },
  { re: /सरकारी[\s-]*(मान्यता|प्रमाणित|स्वीकृत|अनुमोदित)|(मान्यता|स्वीकृति)[\s-]*प्राप्त/, code: 'government' },
  { re: /\b(aicte|ugc|ncvet|nsdc)\b/i, code: 'government' },
  { re: /\b\d+(\.\d+)?\s?(lpa|lakhs? (per|a) (annum|year)|lakh package)/i, code: 'salary' },
  { re: /\b(salary|package|stipend)\b[^.]{0,40}\d/i, code: 'salary' },
  { re: /(वेतन|सैलरी|सेलरी|तनख़्वाह|तनख्वाह|पैकेज)[^।.]{0,40}\d/, code: 'salary' },
  { re: /\binternship\b/i, code: 'internship' }, { re: /इंटर्नशिप|इन्टर्नशिप/, code: 'internship' },
  { re: /\b(placement (rate|record|percentage)|placed \d|\d+\s?% (of )?(students|learners))/i, code: 'placement_stat' },
  { re: /\bscholarship\b/i, code: 'scholarship' }, { re: /छात्रवृत्ति|स्कॉलरशिप|स्कालरशिप/, code: 'scholarship' },
  { re: /\b(discount|off(er)? of \d|cashback)\b/i, code: 'discount' }, { re: /छूट|डिस्काउंट|कैशबैक/, code: 'discount' },
  { re: /\b(emi of|per month emi|monthly instal?lment of|EMI ₹)/i, code: 'emi_amount' }, { re: /(किस्त|ईएमआई|क़िस्त)\s*(₹|रु)?\s*\d/, code: 'emi_amount' },
  { re: /\b(live client|real client project|client project)\b/i, code: 'live_client' },
  { re: /\b(batch (starts?|begins?) (on|from)|next batch (is|starts?) (on|from) \d|admission (closes|deadline)|last date)\b/i, code: 'schedule' },
  { re: /(बैच|बैच\s*शुरू|अंतिम तिथि|आख़िरी तारीख|आखिरी तारीख)[^।.]{0,20}\d/, code: 'schedule' },
  { re: /(प्लेसमेंट|नौकरी)[^।.]{0,15}\d+\s?%|\d+\s?%[^।.]{0,15}(प्लेसमेंट|छात्र|विद्यार्थी)/, code: 'placement_stat' },
  { re: /\b(accredited|accreditation|affiliated (to|with)|university (certificate|degree)|diploma)\b/i, code: 'accreditation' },
  { re: /\b(trainer|faculty|mentor)s? (is|are|named?) [A-Z][a-z]+/, code: 'trainer_name' },
  { re: /\b(rated|rating) \d(\.\d)?|\d(\.\d)?\s?\/\s?5\b|\d(\.\d)? stars?\b/i, code: 'rating' },
  { re: /\b(success stor(y|ies)|alumni (now|working) at)\b/i, code: 'success_story' }
];

function amountsIn(text) {
  const out = [];
  const push = (num, unit) => { let n = Number(String(num).replace(/,/g, '')); const u = (unit || '').toLowerCase(); if (/k|thousand|हज़ार|हजार/.test(u)) n *= 1000; if (/lakh|लाख/.test(u)) n *= 100000; if (Number.isFinite(n)) out.push(n); };
  let m;
  const prefixed = /(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d+)?)\s*(k|thousand|lakh|हज़ार|हजार|लाख)?/gi;
  while ((m = prefixed.exec(text))) push(m[1], m[2]);
  // suffix forms: "5000 rupees", "5,000 Rs", "5000 रुपये", "5000/-", "15 thousand rupees"
  const suffixed = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|हज़ार|हजार|लाख)?\s*(rupees?|rs\.?|inr|रुपये|रुपए|रु\.?|\/-)(?![a-z])/gi;
  while ((m = suffixed.exec(text))) push(m[1], m[2]);
  // bare numbers next to a fee word: "fee is 15000", "फीस 5000 है", "cost: 12,000"
  const feeWord = /\b(?:fees?|price|cost|charges?|tuition)\b[^\d₹।.]{0,25}(\d[\d,]{3,}(?:\.\d+)?)|(?:फीस|शुल्क|कीमत|क़ीमत|दाम)[^\d₹।.]{0,25}(\d[\d,]{3,}(?:\.\d+)?)|(\d[\d,]{3,}(?:\.\d+)?)[^\d₹।.]{0,12}(?:फीस|शुल्क|rupees?|rs\b)/gi;
  while ((m = feeWord.exec(text))) push(m[1] || m[2] || m[3], '');
  return out;
}
function durationsIn(text) {
  const out = [];
  const re = /\b(\d+(?:\.\d+)?)\s*[- ]?(weeks?|months?|days?|hours?|hafte|hafta|mahine|mahina|सप्ताह|हफ़्ते|हफ्ते|महीने|महीना|घंटे)\b/gi; let m;
  while ((m = re.exec(text))) out.push({ n: Number(m[1]), unit: m[2].toLowerCase() });
  return out;
}
function allowedDurations(courses) {
  const set = new Set();
  courses.forEach(c => {
    const d = String(c.duration || ''); const m = d.match(/(\d+)\s*(week|month|day)/i); if (m) set.add(`${m[1]}:${m[2].toLowerCase()}`);
    if (c.weeks) set.add(`${c.weeks}:week`); if (c.guidedHours) set.add(`${c.guidedHours}:hour`);
    if (c.weeks && c.weeks % 4 === 0) set.add(`${c.weeks / 4}:month`);
  });
  return set;
}
const UNIT_CANON = { week: 'week', weeks: 'week', hafte: 'week', hafta: 'week', 'सप्ताह': 'week', 'हफ़्ते': 'week', 'हफ्ते': 'week', month: 'month', months: 'month', mahine: 'month', mahina: 'month', 'महीने': 'month', 'महीना': 'month', day: 'day', days: 'day', hour: 'hour', hours: 'hour', 'घंटे': 'hour' };

/**
 * Validate a parsed model output against the facts that were supplied to it.
 * @returns {{ok:true, reply:string, courseIds:string[], followUp:string|null} | {ok:false, reason:string, code?:string}}
 */
/** 05I smoke test 02: the student's OWN figures (the budget they typed or chose) may be echoed by the model; everything else
 *  must come from the facts. Returns the amounts the student stated, normalised like amountsIn(). */
export function studentAmountsFrom(prefs, message) {
  const out = new Set();
  const b = prefs && Number(prefs.budget); if (Number.isFinite(b) && b > 0) out.add(Math.round(b));
  for (const n of amountsIn(String(message || ''))) out.add(n);
  return [...out];
}

export function validateReply(out, { courses = [], policyAmounts = [1000], maxChars = 900, studentAmounts = [] } = {}) {
  if (!out || typeof out !== 'object') return { ok: false, reason: 'not_object' };
  const reply = typeof out.reply === 'string' ? out.reply.replace(/\s+/g, ' ').trim() : '';
  if (!reply) return { ok: false, reason: 'empty_reply' };
  if (reply.length > maxChars) return { ok: false, reason: 'too_long' };
  const followUp = typeof out.followUp === 'string' && out.followUp.trim() ? out.followUp.replace(/\s+/g, ' ').trim().slice(0, 160) : null;
  const allowedAmounts = new Set(policyAmounts.concat(courses.flatMap(c => [c.fee, c.regularFee]).filter(n => Number.isFinite(Number(n))).map(Number), (studentAmounts || []).filter(n => Number.isFinite(Number(n))).map(Number)));
  const okDur = allowedDurations(courses);
  // the 2-day demo and the 7-day / 48-hour refund windows are policy facts
  okDur.add('2:day'); okDur.add('7:day'); okDur.add('48:hour');
  // the reply AND the follow-up question go through the same gate (a follow-up is shown to the student too)
  for (const text of [reply, followUp || '']) {
    if (!text) continue;
    if (/<\/?[a-z][^>]*>/i.test(text)) return { ok: false, reason: 'markup' };
    for (const f of FORBIDDEN) if (f.re.test(text)) return { ok: false, reason: 'forbidden_claim', code: f.code };
    for (const n of amountsIn(text)) if (!allowedAmounts.has(n)) return { ok: false, reason: 'unknown_amount', code: String(n) };
    for (const d of durationsIn(text)) { const u = UNIT_CANON[d.unit] || d.unit; if (!okDur.has(`${d.n}:${u}`)) return { ok: false, reason: 'unknown_duration', code: `${d.n} ${u}` }; }
  }
  const allowedIds = new Set(courses.map(c => c.id));
  const courseIds = Array.isArray(out.courseIds) ? out.courseIds.filter(id => typeof id === 'string' && allowedIds.has(id)).slice(0, 3) : [];
  if (Array.isArray(out.courseIds) && out.courseIds.some(id => typeof id !== 'string' || !allowedIds.has(id))) return { ok: false, reason: 'unknown_course_id' };
  return { ok: true, reply, courseIds, followUp };
}

export const FORBIDDEN_CODES = FORBIDDEN.map(f => f.code).filter((c, i, a) => a.indexOf(c) === i);
