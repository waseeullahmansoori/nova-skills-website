/**
 * Phase 05G §14 — one rule, used by the server (router) and mirrored by the browser (counsellor-nlu / dialogue):
 * a conversation that is, or may be, about a learner under 18 is never sent for external processing. The signal
 * is taken from the structured preferences AND from the message text, in English, Hinglish and Hindi (Devanagari
 * digits and number words included), because the browser's classifier can miss a phrasing. False positives only
 * cost an AI explanation (the deterministic answer is unchanged); false negatives would expose a minor, so the
 * patterns err on the side of matching.
 */
const WORDS = { eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  // 05J.11: Roman-Hindi and Devanagari number words ("solah saal", "सोलह साल"); 'das' (10) is included because the age
  // patterns require an age context (saal/years/umar/class) and NOT_AGE excludes money words like hazaar/hajaar
  aath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, gyaarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14, pandrah: 15, pandra: 15, solah: 16, sola: 16, satrah: 17, satra: 17, atharah: 18, athara: 18, unnis: 19, unees: 19,
  'आठ': 8, 'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'पन्द्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19 };
const WORD_RE = new RegExp('(^|[^a-z\\u0900-\\u097f])(' + Object.keys(WORDS).join('|') + ')(?![a-z\\u0900-\\u097f])', 'g');
const NOT_AGE = '(?!\\s*(?:th|st|nd|rd|vi|vin|class|pass|k|thousand|hazar|hajar|hazaar|hajaar|hazaar|लाख|हज़ार|हजार|lakh|lac|%|rs|rupees|rupaye|years?\\s+(?:into|of)|months?|mahine|weeks?|hours?|hrs?|courses?|days?|din|baje|am|pm|km|minutes?|mins?|percent|people|log|logon|logo|seats?|batches?|videos?)\\b|\\s*%|\\s*(?:saal|sal|years?|yrs)\\s+se\\b|\\s*साल\\s+से)'; // review A P2-4: "12 saal se" is a duration
const SELF_CUE = "(?:^|[^a-z\\u0900-\\u097f])(?:i am|i'm|im|i m|main|mai|mein|me|मैं|मै)\\s+(?:a\\s+|an\\s+|only\\s+|just\\s+|sirf\\s+|abhi\\s+)?";
const RE_SELF = new RegExp(SELF_CUE + '(\\d{1,2})(?!\\d)' + NOT_AGE);
const RE_AGE_WORD = /(?:^|[^a-z\u0900-\u097f])(?:age|aged|umar|umr|aayu|ayu|उम्र|उमर|आयु)\s*(?:is|hai|h|:|-|=|of)?\s*(\d{1,2})(?!\d)/;
const RE_YEARS_OLD = /(\d{1,2})\s*(?:-\s*)?(?:years? old|yrs? old|yr old|year-old|years?-old|saal ka|saal ki|saal ke|sal ka|sal ki|saal|sal|baras|varsh|साल|वर्ष|बरस)(?![a-z])(?!\s*(?:se|से|experience|exp|ka experience|ki experience|ke experience)(?![a-z\u0900-\u097f]))/;
const RE_RELATIVE = /(?:^|[^a-z])(?:brother|sister|bhai|behen|bahan|bahen|cousin|nephew|niece|bhatija|bhatiji|bhanja|bhanji|son|daughter|beta|beti|bachcha|bacha|child|kid|he|she|wo|woh|बेटा|बेटी|भाई|बहन|बच्चा|वह)\s+(?:is|hai|h|ki umar|ki age|ka age|age|umar|की उम्र)\s*(?:is|hai|h|:)?\s*(\d{1,2})(?!\d)(?!\s*(?:th|vi|vin|class|pass|k|hazar|lakh|%|baje|din|days?|saal se|years? (?:into|of)))/;
const RE_TURNED = /(?:^|[^a-z])(?:turned|turning|hua|hui|ho gaya|ho gayi|पूरे|पूरी)\s+(\d{1,2})(?!\d)/;
const RE_MINOR_CUE = /(?:^|[^a-z])(?:i am a minor|i'm a minor|im a minor|a minor|under 18|under-18|under eighteen|nabalig|nabaalig)(?![a-z])|नाबालिग|(?:^|[^a-z])(?:class|std|standard|grade|kaksha)\s*(?:[5-9]|1[0-2])(?:th|vi|vin)?(?![0-9])(?!\s*(?:pass|passed|complete|completed|done|ke baad|ke bad|after|clear|cleared|tak padha|tak padhi))|(?:^|[^a-z0-9])(?:[5-9]|1[0-2])(?:th|vi|vin)\s*(?:class|std|standard|me|mein|ka|ki|ke|student|me hu|me hoon|mein hoon|me padhta|me padhti)(?![a-z])|कक्षा\s*(?:[5-9]|1[0-2])|(?:^|[^a-z])(?:school student|school me|school mein|in school|school jata|school jati|schoolgoing|school-going)(?![a-z])|स्कूल में|स्कूल जाता|स्कूल जाती/;
const RE_FOR_SELF = /(?:^|[^a-z])(?:for me|for myself|mere liye|mera liye|khud ke liye|apne liye|main khud|mai khud)(?![a-z])|मेरे लिए|खुद के लिए|अपने लिए/;
// Phase 05H.1 §11: a conversation about someone's child is a child conversation even before an age is given
// ("mere bete ke liye course chahiye", "for my daughter", "bachchon ke liye", "kids course", "मेरी बेटी के लिए").
const RE_CHILD_REF = /(?:^|[^a-z])(?:(?:mere|mera|meri|hamare|hamara|hamari|apne|apni|my|our)\s+(?:bete|beta|beti|betiyon|bachche|bachcha|bacche|baccha|bachchon|bacchon|son|daughter|kid|kids|child|children|chhote bhai|chhoti behen|nephew|niece|bhatije|bhatiji|bhanje|bhanji))(?![a-z])|(?:^|[^a-z])(?:for (?:my|our) (?:kids?|child|children|son|daughter)|bachch?on? ke liye|bacch?on? ke liye|bachche ke liye|bete ke liye|beti ke liye|kids? course|children'?s? course|course for (?:kids|children))(?![a-z])|(?:मेरे|मेरी|मेरा|हमारे|हमारी)\s+(?:बेटे|बेटा|बेटी|बच्चे|बच्ची|बच्चों)|बच्चों के लिए|बच्चे के लिए|बेटे के लिए|बेटी के लिए/;

/** Lower-case, Devanagari digits → ASCII, English number words → digits (ages only). */
export function normaliseForAge(text) {
  let s = String(text || '').toLowerCase().replace(/[\u2019'`\u00B4]/g, "'");
  s = s.replace(/[०-९]/g, d => String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48));
  s = s.replace(WORD_RE, (m, pre, w) => pre + String(WORDS[w]));
  return s;
}

/** Age signals in free text: {selfAge, anyAge, minorCue, forSelf}. Ages outside 3–99 are ignored. */
export function ageSignals(text) {
  const s = normaliseForAge(text);
  const pick = (re) => { const m = re.exec(s); if (!m) return null; const v = Number(m[1]); return v >= 3 && v <= 99 ? v : null; };
  const selfAge = pick(RE_SELF) || pick(RE_AGE_WORD) || pick(RE_TURNED);
  const anyAge = selfAge || pick(RE_YEARS_OLD) || pick(RE_RELATIVE);
  return { selfAge, anyAge, minorCue: RE_MINOR_CUE.test(s), forSelf: RE_FOR_SELF.test(s) };
}

/** True when the message itself indicates a learner under 18 (self-stated age, any stated age under 18, class/school cue). */
export function messageIndicatesMinor(text) {
  const a = ageSignals(text);
  if ((a.anyAge && a.anyAge < 18) || a.minorCue) return true;
  const s = normaliseForAge(text);
  return RE_CHILD_REF.test(s) && !RE_FOR_SELF.test(s);
}

/**
 * Server-side gate, evaluated on the RAW preferences (before whitelisting) plus the message and the resolved courses.
 * `courses` are fact records with `forChildren`/`kids`.
 */
export function isMinorContext(rawPrefs, message, courses) {
  const p = rawPrefs && typeof rawPrefs === 'object' ? rawPrefs : {};
  const age = v => { const x = Number(v); return Number.isFinite(x) && x > 0 && x < 18; };
  if (p.forChild || p.ageBand || p.minorCue) return true;
  if (age(p.childAge) || age(p.selfAge) || age(p.age)) return true;
  if (p.goal === 'learn_for_kids') return true;
  if (Array.isArray(p.interests) && p.interests.some(i => /kids|child/i.test(String(i)))) return true;
  if (p.audience === 'child' || p.audience === 'school_student') return true;
  if (Array.isArray(courses) && courses.some(c => c && (c.forChildren || c.kids))) return true;
  return messageIndicatesMinor(message);
}
