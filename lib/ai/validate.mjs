/**
 * Phase 05F — input scrubbing and output validation (anti-hallucination gate, brief §31).
 * The deterministic engine owns fees, durations, eligibility and ranking; the model may only explain. Any reply that
 * states an amount, duration or claim not present in the supplied facts is rejected and the client answers locally.
 */

const PHONE_RE = /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g;            // Indian mobile numbers incl. +91 and 5-5 splits
const LONG_DIGITS_RE = /\b\d[\d\s-]{8,}\d\b/g;                          // Aadhaar / account / card style digit runs
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_RE = /\bhttps?:\/\/\S+/gi;

/** Remove direct identifiers before anything leaves the browser or the Function. Amounts like ₹5,000 are kept. */
export function scrub(text, maxChars = 1000) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  s = s.replace(EMAIL_RE, '[email removed]').replace(URL_RE, '[link removed]');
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
  { re: /\b(government|govt\.?|sarkari|सरकारी)[\s-]*(approved|recogni[sz]ed|certified|affiliated|मान्यता|प्रमाणित)/i, code: 'government' },
  { re: /\b(aicte|ugc|ncvet|nsdc)\b/i, code: 'government' },
  { re: /\b\d+(\.\d+)?\s?(lpa|lakhs? (per|a) (annum|year)|lakh package)/i, code: 'salary' },
  { re: /\b(salary|package|stipend|वेतन|सैलरी|तनख़्वाह)\b[^.]{0,40}\d/i, code: 'salary' },
  { re: /\b(internship|इंटर्नशिप)\b/i, code: 'internship' },
  { re: /\b(placement (rate|record|percentage)|placed \d|\d+\s?% (of )?(students|learners))/i, code: 'placement_stat' },
  { re: /\b(scholarship|छात्रवृत्ति|स्कॉलरशिप)\b/i, code: 'scholarship' },
  { re: /\b(discount|छूट|off(er)? of \d|cashback)\b/i, code: 'discount' },
  { re: /\b(emi of|per month emi|monthly instal?lment of|किस्त ₹|EMI ₹)/i, code: 'emi_amount' },
  { re: /\b(live client|real client project|client project)\b/i, code: 'live_client' },
  { re: /\b(batch (starts?|begins?) (on|from)|next batch (is|starts?) (on|from) \d|admission (closes|deadline)|last date)\b/i, code: 'schedule' },
  { re: /\b(accredited|accreditation|affiliated (to|with)|university (certificate|degree)|diploma)\b/i, code: 'accreditation' },
  { re: /\b(trainer|faculty|mentor)s? (is|are|named?) [A-Z][a-z]+/, code: 'trainer_name' },
  { re: /\b(rated|rating) \d(\.\d)?|\d(\.\d)?\s?\/\s?5\b|\d(\.\d)? stars?\b/i, code: 'rating' },
  { re: /\b(success stor(y|ies)|alumni (now|working) at)\b/i, code: 'success_story' }
];

function amountsIn(text) {
  const out = [];
  const re = /(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d+)?)\s*(k|thousand|lakh|हज़ार|हजार|लाख)?/gi; let m;
  while ((m = re.exec(text))) {
    let n = Number(m[1].replace(/,/g, '')); const unit = (m[2] || '').toLowerCase();
    if (/k|thousand|हज़ार|हजार/.test(unit)) n *= 1000; if (/lakh|लाख/.test(unit)) n *= 100000;
    if (Number.isFinite(n)) out.push(n);
  }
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
export function validateReply(out, { courses = [], policyAmounts = [1000], maxChars = 900 } = {}) {
  if (!out || typeof out !== 'object') return { ok: false, reason: 'not_object' };
  const reply = typeof out.reply === 'string' ? out.reply.replace(/\s+/g, ' ').trim() : '';
  if (!reply) return { ok: false, reason: 'empty_reply' };
  if (reply.length > maxChars) return { ok: false, reason: 'too_long' };
  if (/<\/?[a-z][^>]*>/i.test(reply)) return { ok: false, reason: 'markup' };
  for (const f of FORBIDDEN) if (f.re.test(reply)) return { ok: false, reason: 'forbidden_claim', code: f.code };
  const allowedAmounts = new Set(policyAmounts.concat(courses.flatMap(c => [c.fee, c.regularFee]).filter(n => Number.isFinite(Number(n))).map(Number)));
  for (const n of amountsIn(reply)) if (!allowedAmounts.has(n)) return { ok: false, reason: 'unknown_amount', code: String(n) };
  const okDur = allowedDurations(courses);
  // the 2-day demo and the 7-day / 48-hour refund windows are policy facts
  okDur.add('2:day'); okDur.add('7:day'); okDur.add('48:hour');
  for (const d of durationsIn(reply)) { const u = UNIT_CANON[d.unit] || d.unit; if (!okDur.has(`${d.n}:${u}`)) return { ok: false, reason: 'unknown_duration', code: `${d.n} ${u}` }; }
  const allowedIds = new Set(courses.map(c => c.id));
  const courseIds = Array.isArray(out.courseIds) ? out.courseIds.filter(id => typeof id === 'string' && allowedIds.has(id)).slice(0, 3) : [];
  if (Array.isArray(out.courseIds) && out.courseIds.some(id => typeof id !== 'string' || !allowedIds.has(id))) return { ok: false, reason: 'unknown_course_id' };
  const followUp = typeof out.followUp === 'string' && out.followUp.trim() ? out.followUp.replace(/\s+/g, ' ').trim().slice(0, 160) : null;
  if (followUp && /<\/?[a-z][^>]*>/i.test(followUp)) return { ok: false, reason: 'markup' };
  return { ok: true, reply, courseIds, followUp };
}

export const FORBIDDEN_CODES = FORBIDDEN.map(f => f.code).filter((c, i, a) => a.indexOf(c) === i);
