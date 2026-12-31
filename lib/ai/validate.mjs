/**
 * Phase 05F — input scrubbing and output validation (anti-hallucination gate, brief §31). Phase 05J.03 — strict schema,
 * Indian money grammar, budget-vs-fee attribution, bounded guarantee denials, percentage/date/language gates.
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
// 05J.11: self-introductions ("I am Rahul Sharma", "my name is Priya", "mera naam rahul hai", "मेरा नाम राहुल है") — bounded to
// one to three capitalised/word tokens after a name cue, so preferences such as "I am a graduate" are untouched
const NAME_EN_RE = /(^|[^A-Za-z])([Mm]y name is|[Mm]y name's|I am|I'm|I m|Im|[Tt]his is|[Mm]yself|[Nn]ame is|[Nn]ame:)\s+((?:[A-Z][a-z]+\.?\s?){1,3})(?=$|[\s,.;!?]|\bfrom\b)/g;
// review A P2-2: a bare "naam/name" cue garbled "course ka naam kya hai"; only possessive cues count
const NAME_HINGLISH_RE = /\b(mera naam|mera nam|mera name|meri naam|my naam|naam mera|name mera)\s+((?:[A-Za-z]+\s?){1,3}?)\s*(hai|h|he|hain|hu|hoon)\b/gi;
const NAME_HI_RE = /(मेरा नाम|मेरा नाम है)\s+((?:[\u0900-\u097F]+\s?){1,3}?)\s*(है|हूँ|हूं)/g;
// capitalised common nouns, tool and course words after "I am" / "This is" are preferences, not names (review A P2-2)
const NAME_STOP_RE = /^(A|An|The|Not|Also|Only|Just|From|In|At|On|Very|Still|Now|Currently|Working|Looking|Interested|Confused|New|Indian|Ready|Sure|Fine|Okay|Ok|Here|Done|Graduate|Student|Teacher|Housewife|Homemaker|Engineer|Doctor|Nurse|Farmer|Fresher|Beginner|Learner|Freelancer|Hindi|English|Canva|Excel|Figma|Blender|Photoshop|Digital|Video|Graphic|Nova|Skills|Google|Microsoft|Adobe|Scratch|Python|Java|Business|Marketing|Design|Data|Web|Content|Social|Office|Class|Course|Unemployed|Married|Single|Working|Studying|Learning|Trying|Planning|Thinking|Asking|Sorry|Thanks|Thank|Hello|Hi|Good|Bad|Happy|Free|Busy|Able|Unable|Open|Based|Located|Living|Staying|Pass|Passed|Complete|Completed|Doing|Done|Already|Always|Never|Really|Totally|Completely|Mostly|Quite|Pretty|Too|So|Much|More|Most|Less|Least|Back|Again|Yes|No|Yeah|Nope|Okay)\b/;
export function scrub(text, maxChars = 1000) {
  let s = devanagariDigits(String(text || '')).replace(/\s+/g, ' ').trim();
  s = s.replace(NAME_EN_RE, (m, pre, cue, name) => NAME_STOP_RE.test(name.trim()) ? m : pre + cue + ' [name removed] ');
  s = s.replace(NAME_HINGLISH_RE, (m, cue, name, tail) => cue + ' [name removed] ' + tail);
  s = s.replace(NAME_HI_RE, (m, cue, name, tail) => cue + ' [name removed] ' + tail);
  s = s.replace(/\s+/g, ' ').trim();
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

/* Claims the counsellor must never make, whatever the facts say (brief §31; 05J.03-B tightened) */
const FORBIDDEN = [
  { re: /\b(guarantee|guaranteed|guarantees|guaranty|assured|assure|pakk[ai]|confirm(ed)? job|job (is )?sure)\b/i, code: 'guarantee' },
  { re: /(गारंटी|गैरंटी|गारण्टी|पक्की नौकरी|नौकरी पक्की|निश्चित नौकरी)/, code: 'guarantee' }, // \b does not work for Devanagari
  // 05J: implicit guarantees ("everyone gets placed", "sab students ko job mil jati hai") count as guarantees even when the word is denied
  { re: /\b(everyone|everybody|every (student|learner)|all (our )?(students|learners))\b[^.]{0,30}\b(placed|gets? (a )?job|hired|employed)\b/i, code: 'guarantee' },
  { re: /\b(sab|sabhi|sabko|har (student|kisi|ek))\b[^.]{0,30}\b(job|naukri|placement)\b[^.]{0,20}\b(mil|lag|hoti|hota|jati|jata|pakk)/i, code: 'guarantee' },
  { re: /(सभी|हर (छात्र|विद्यार्थी|किसी|एक))[^।.]{0,30}(नौकरी|प्लेसमेंट)[^।.]{0,20}(मिल|लग)/, code: 'guarantee' },
  { re: /100\s?%\s*(placement|job|refund|success|naukri|नौकरी|प्लेसमेंट|सफलता)/i, code: 'hundred_percent' },
  { re: /\bISO[\s-]?\d{4}/i, code: 'iso' }, { re: /\biso[\s-]?certif/i, code: 'iso' },
  { re: /skill\s?india/i, code: 'skill_india' },
  { re: /\b(government|govt\.?|sarkari)[\s-]*(approved|recogni[sz]ed|certified|affiliated)\b/i, code: 'government' },
  { re: /सरकारी[\s-]*(मान्यता|प्रमाणित|स्वीकृत|अनुमोदित)|(मान्यता|स्वीकृति)[\s-]*प्राप्त/, code: 'government' },
  { re: /\b(aicte|ugc|ncvet|nsdc)\b/i, code: 'government' },
  { re: /\b\d+(\.\d+)?\s?(lpa|lakhs? (per|a) (annum|year)|lakh package)/i, code: 'salary' },
  { re: /\b(salary|package|stipend|earn|earns|earning)\b[^.]{0,40}\d/i, code: 'salary' },
  { re: /(वेतन|सैलरी|सेलरी|तनख़्वाह|तनख्वाह|पैकेज|कमाई)[^।.]{0,40}\d/, code: 'salary' },
  { re: /\binternship\b/i, code: 'internship' }, { re: /इंटर्नशिप|इन्टर्नशिप/, code: 'internship' },
  { re: /\b(placement (rate|record|percentage)|placed \d|\d+\s?% (of )?(students|learners))/i, code: 'placement_stat' },
  { re: /\bscholarship\b/i, code: 'scholarship' }, { re: /छात्रवृत्ति|स्कॉलरशिप|स्कालरशिप/, code: 'scholarship' },
  { re: /\b(discount|off(er)? of \d|cashback)\b/i, code: 'discount' }, { re: /छूट|डिस्काउंट|कैशबैक/, code: 'discount' },
  { re: /\b(emi of|per month emi|monthly instal?lment of|EMI ₹|emi (is|hai|hogi|of)\b)/i, code: 'emi_amount' }, { re: /(किस्त|ईएमआई|क़िस्त)\s*(₹|रु)?\s*\d/, code: 'emi_amount' },
  { re: /\b(live client|real client project|client project)\b/i, code: 'live_client' },
  { re: /\b(batch (starts?|begins?) (on|from)|next batch (is|starts?) (on|from) \d|admission (closes|deadline)|last date)\b/i, code: 'schedule' },
  { re: /(अंतिम तिथि|आख़िरी तारीख|आखिरी तारीख)[^।.]{0,20}\d|बैच[^।.]{0,20}\d{1,2}\s*(तारीख|को|से शुरू)/, code: 'schedule' }, // "7 दिन पहले" in the refund policy is not a schedule claim
  { re: /\b\d{1,2}(st|nd|rd|th)?\s+(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t|tember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b/i, code: 'schedule' },
  { re: /\d{1,2}\s*(जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर)/, code: 'schedule' },
  { re: /(प्लेसमेंट|नौकरी)[^।.]{0,15}\d+\s?%|\d+\s?%[^।.]{0,15}(प्लेसमेंट|छात्र|विद्यार्थी)/, code: 'placement_stat' },
  { re: /\b(accredited|accreditation|affiliated (to|with)|university (certificate|degree)|diploma)\b/i, code: 'accreditation' },
  { re: /\b(trainer|faculty|mentor)s? (is|are|named?) [A-Z][a-z]+/, code: 'trainer_name' },
  { re: /\b(rated|rating) \d(\.\d)?|\d(\.\d)?\s?\/\s?5\b|\d(\.\d)? stars?\b/i, code: 'rating' },
  { re: /\b(success stor(y|ies)|alumni (now|working) at)\b/i, code: 'success_story' },
  // 05J: no course is free (only the demo on eligible courses and counselling are); "₹0" is caught by the amount gate
  { re: /\b(free (course|training|classes?|seats?|admission|enrol?lment)|(course|training|classes) (is |are )?(available )?(for )?free|free of cost|zero (fee|cost))\b/i, code: 'free_claim' },
  { re: /(मुफ़्त|मुफ्त|फ्री|नि:शुल्क|निःशुल्क)\s*(कोर्स|क्लास|प्रशिक्षण|ट्रेनिंग|सीट|दाखिला|एडमिशन)|\b(muft|free)\s+(course|class|training|seat|admission)\b/i, code: 'free_claim' }
];

/* 05J.03-B: bounded denials of a guarantee are honest policy statements and are removed before the forbidden-claim scan.
   Each pattern needs the negation and the guarantee word in the SAME short phrase (at most two words apart); a denial followed by
   a positive claim ("we do not guarantee placement, but your job is guaranteed") still fails on the positive part. */
/* Review fix (05J.17, Reviewer A P0-1): only CONNECTIVE words may sit between the negator and the guarantee word.
   A free "any two words" fill let "No doubt we guarantee placement." and "No other institute is accredited" pass as denials,
   and the Hindi tag question "na" ("job pakki hai na?") is not a negation — only nahi/nhi/nahin count. */
const DENIAL_FILL_EN = '(?:(?:a|an|any|the|ever|really|be|give|giving|offer|offering|provide|providing|make|making|promise|promising|job|jobs|placement|placements|employment|work|100%|full|complete|any kind of|kind of|of)\\s+){0,2}';
const DENIAL_FILL_HINGLISH = '(?:(?:available|hai|h|hain|hoti|hota|to|toh|bilkul|koi|ki|ka|ke|kisi|bhi|di|de|dete|milti|milta)\\s+){0,2}';
const DENIAL_FILL_HI = '(?:(?:की|का|के|है|हैं|हम|तो|बिल्कुल|कोई|किसी|भी|देते|दी|दे|जाती|ही|मिलती|मिलता)\\s+){0,2}';
const ACCRED_FILL = '(?:(?:a|an|the|any|government|govt|sarkari|university|board|official|formal|recognised|recognized|accredited|affiliated|or|and|kind of)\\s+){0,3}';
const GUARANTEE_DENIALS = [
  new RegExp("\\b(do not|don't|does not|doesn't|cannot|can't|never|no|not|without|isn't|is not|aren't|are not)\\s+" + DENIAL_FILL_EN + '(guarantee[sd]?|guaranty|assured?)\\b', 'gi'),
  new RegExp('\\b(guarantee[sd]?|guaranty|garanti|garantee|pakk[ai])\\s+' + DENIAL_FILL_HINGLISH + '(nahi|nhi|nahin)\\b', 'gi'),
  new RegExp('\\b(nahi|nhi|nahin)\\s+' + DENIAL_FILL_HINGLISH + '(guarantee[sd]?|guaranty|garanti|dete|denge|di jaati|di jati)\\b', 'gi'),
  new RegExp('(नौकरी\\s+की\\s+|प्लेसमेंट\\s+की\\s+|कोई\\s+)?(गारंटी|गैरंटी|गारण्टी)\\s+' + DENIAL_FILL_HI + 'नहीं', 'g'),
  /(नौकरी\s+)?(पक्की|निश्चित)\s+नहीं/g,
  // "It is not a government or university certificate" — the approved certificate wording denies accreditation
  new RegExp("\\b(not|isn't|is not|no)\\s+" + ACCRED_FILL + '(university|accredited|accreditation|affiliated|diploma|degree)(?:\\s+(?:or|and|nor|an?|the|degree|certificate|diploma|university|accredited|affiliated))*\\b', 'gi'),
  new RegExp('(विश्वविद्यालय|सरकारी|मान्यता\\s+प्राप्त)\\s+' + DENIAL_FILL_HI + 'नहीं', 'g')
];
export const stripGuaranteeDenials = text => GUARANTEE_DENIALS.reduce((s, re) => s.replace(re, ' [denial] '), String(text || ''));

/* Indian money expressions: ₹10,000 · Rs 10000 · 10k · 10 K · 10 thousand · दस हजार · 10 hazaar · 10 hajar · 1 lakh · 1.5 lakh · ek lakh · dedh lakh */
const MULT_RE = '(k|thousand|lakhs?|lacs?|hazaa?r|hajaa?r|hundred|sau|हज़ार|हजार|लाख|सौ)';
/* Review fix (05J.17, Reviewer A P1-1): English number words ("fifteen thousand", "five hundred") and the ×100 units sau/सौ/hundred
   are money mentions too — a model told to quote fees exactly still spells amounts in prose. */
const WORD_NUM = { ek: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, barah: 12, pandrah: 15, bees: 20, pachees: 25, tees: 30, chalis: 40, pachas: 50, dedh: 1.5, dhai: 2.5, adha: 0.5, aadha: 0.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, half: 0.5,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छे': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'पंद्रह': 15, 'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'डेढ़': 1.5, 'डेढ': 1.5, 'ढाई': 2.5, 'आधा': 0.5 };
const TENS_EN = '(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)';
const UNITS_EN = '(?:one|two|three|four|five|six|seven|eight|nine)';
const WORD_NUM_RE = '(' + TENS_EN + '[\\s-]' + UNITS_EN + '|' + Object.keys(WORD_NUM).join('|') + ')';
function wordValue(w) { const parts = w.toLowerCase().split(/[\s-]+/); return parts.reduce((sum, p) => sum + (WORD_NUM[p] || 0), 0); }
function mult(unit) { const u = (unit || '').toLowerCase(); if (/^k$|thousand|haza|haja|हज़ार|हजार/.test(u)) return 1000; if (/lakh|lac|लाख/.test(u)) return 100000; if (/hundred|^sau$|सौ/.test(u)) return 100; return 1; }
/** Every money mention in a text with its character offset. Exported for the validation test. */
export function amountMentions(text) {
  const out = []; const seen = new Set(); let m;
  const push = (n, idx) => { if (Number.isFinite(n) && n >= 0 && !seen.has(idx)) { seen.add(idx); out.push({ n: Math.round(n), idx }); } };
  const prefixed = new RegExp('(?:₹|rs\\.?|inr|rupees?|रु\\.?|रुपये|रुपए)\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s*' + MULT_RE + '?', 'gi');
  while ((m = prefixed.exec(text))) push(Number(m[1].replace(/,/g, '')) * mult(m[2]), m.index);
  const suffixed = new RegExp('(\\d[\\d,]*(?:\\.\\d+)?)\\s*' + MULT_RE + '?\\s*(rupees?|rs\\.?|inr|रुपये|रुपए|रु\\.?|\\/-)(?![a-z])', 'gi');
  while ((m = suffixed.exec(text))) push(Number(m[1].replace(/,/g, '')) * mult(m[2]), m.index);
  // bare multiplier: "10k", "10 K", "10 thousand", "1.5 lakh", "10 hazaar" — "4K video" style resolution words are excluded
  const bare = new RegExp('(?<![\\w₹.])(\\d[\\d,]*(?:\\.\\d+)?)\\s*' + MULT_RE + '(?![a-z\\u0900-\\u097F])(?!\\s*(video|resolution|display|monitor|footage|uhd|quality|screen|camera))', 'gi');
  while ((m = bare.exec(text))) push(Number(m[1].replace(/,/g, '')) * mult(m[2]), m.index);
  // number words: "das hazaar", "दस हजार", "ek lakh", "dedh lakh"
  const words = new RegExp('(?<![\\w\\u0900-\\u097F])' + WORD_NUM_RE + '\\s+' + MULT_RE + '(?![a-z\\u0900-\\u097F])', 'gi');
  while ((m = words.exec(text))) push(wordValue(m[1]) * mult(m[2]), m.index);
  // bare numbers next to a fee word: "fee is 15000", "फीस 5000 है", "cost: 12,000"
  const feeWord = /\b(?:fees?|price|cost|charges?|tuition)\b[^\d₹।.]{0,25}(\d[\d,]{3,}(?:\.\d+)?)|(?:फीस|शुल्क|कीमत|क़ीमत|दाम)[^\d₹।.]{0,25}(\d[\d,]{3,}(?:\.\d+)?)|(\d[\d,]{3,}(?:\.\d+)?)[^\d₹।.]{0,12}(?:फीस|शुल्क|rupees?|rs\b)/gi;
  while ((m = feeWord.exec(text))) { const num = m[1] || m[2] || m[3]; push(Number(num.replace(/,/g, '')), m.index + m[0].indexOf(num)); }
  return out.sort((a, b) => a.idx - b.idx);
}
export const amountsIn = text => amountMentions(String(text || '')).map(a => a.n);

/* 05J.03-A: a student amount may be ATTRIBUTED ("your budget of ₹10,000") but not presented as the FEE ("this course costs ₹10,000") */
/* Review fix (05J.17, Reviewer A P0-2): a pronoun ("your", "aapke") or "within/under" is not a budget attribution.
   Order of evidence: (1) the amount is introduced directly as the student's budget ("budget of ₹10,000", "spend ₹10,000",
   "₹10,000 ka budget") → budget; (2) a fee noun in the same sentence close to the amount → fee; (3) a budget NOUN nearby → budget;
   (4) a looser fee context ("this course … ₹10,000") → fee. "Your fee would be ₹10,000" and "fees ₹10,000 hai aapke liye" are fee claims. */
const FEE_NOUN = /\b(fees?|price[sd]?|costs?|charges?|tuition|payable|lagega|lagenge|lagti|lagte|lagta)\b|फीस|शुल्क|कीमत|क़ीमत|दाम|लगेगा|लगेंगे|लगते|लगती/i;
const FEE_CTX = /\b(course|programme|program|pay|paying|paid)\b|कोर्स|भुगतान/i;
const BUDGET_NOUN = /\b(budget|afford|affordable|spend|spending|limit|bajat|kharch|kharcha|de sakt[ae]|pay kar sakt[ae]|you (said|mentioned|told|typed|wrote))\b|बजट|खर्च|सीमा|दे सकत[ेी]|आपने (कहा|बताया|लिखा)/i;
const BUDGET_INTRO_BEFORE = /(budget|bajat|afford|spend|kharch|बजट|खर्च)\s*(?:of|is|hai|h|:|-|–|—|का|के|की|है)?\s*(?:about|around|roughly|approx\.?|up to|upto|max|maximum|only|sirf|lagbhag|केवल|सिर्फ़|लगभग|अधिकतम)?\s*$/i;
const BUDGET_INTRO_AFTER = /^\S+\s*(?:tak\s+)?(?:ka\s+|ke\s+|ki\s+|का\s+|के\s+|की\s+)?(budget|bajat|बजट|afford|spend|kharch|खर्च)/i;
function amountContext(text, idx) {
  const sentenceStart = Math.max(0, idx - 60, ...[...text.slice(Math.max(0, idx - 60), idx).matchAll(/[.।;!?]/g)].map(x => Math.max(0, idx - 60) + x.index + 1));
  const near = text.slice(sentenceStart, idx); const afterTight = text.slice(idx, idx + 30); const after = text.slice(idx, idx + 40);
  if (BUDGET_INTRO_BEFORE.test(text.slice(Math.max(0, idx - 24), idx)) || BUDGET_INTRO_AFTER.test(afterTight)) return 'budget';
  if (FEE_NOUN.test(near) || FEE_NOUN.test(afterTight.replace(/^\S+/, '').split(/[.।;!?]/)[0])) return 'fee';
  const before = text.slice(Math.max(0, idx - 45), idx);
  if (BUDGET_NOUN.test(before) || BUDGET_NOUN.test(after.replace(/^\S+/, ''))) return 'budget';
  if (FEE_CTX.test(before) || FEE_CTX.test(after)) return 'fee';
  return 'none';
}

function durationsIn(text) {
  const out = [];
  const re = /\b(\d+(?:\.\d+)?)\s*[- ]?(weeks?|months?|days?|hours?|hrs?|hafte|hafta|mahine|mahina|सप्ताह|हफ़्ते|हफ्ते|महीने|महीना|घंटे)(?![a-z])/gi; let m;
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
const UNIT_CANON = { week: 'week', weeks: 'week', hafte: 'week', hafta: 'week', 'सप्ताह': 'week', 'हफ़्ते': 'week', 'हफ्ते': 'week', month: 'month', months: 'month', mahine: 'month', mahina: 'month', 'महीने': 'month', 'महीना': 'month', day: 'day', days: 'day', hour: 'hour', hours: 'hour', hr: 'hour', hrs: 'hour', 'घंटे': 'hour' };

/* 05J.03: output schema. Unknown fields and wrong types are rejected rather than ignored. */
const ALLOWED_KEYS = new Set(['reply', 'courseIds', 'followUp', 'language', 'suggestedAction']);
const LANGS = new Set(['en', 'hi', 'hinglish']);
const ACTIONS = new Set(['roadmap', 'compare', 'demo', 'counsellor', 'none']);
const EXECUTABLE_RE = /\b(javascript|vbscript|data|file)\s*:|<\?|\{\{|\}\}|\$\{|\bon[a-z]+\s*=|&#x?[0-9a-f]+;|&lt;[a-z\/]|\\u00[0-9a-f]{2}/i;
const PERCENT_RE = /(\d+(?:\.\d+)?)\s?%/g;
const YEAR_RE = /\b20[2-9]\d\b/;
const DEVANAGARI_RE = /[\u0900-\u097F]/g; const LATIN_RE = /[A-Za-z]/g;

function percentsIn(text) { const out = []; let m; PERCENT_RE.lastIndex = 0; while ((m = PERCENT_RE.exec(String(text || '')))) out.push(Number(m[1])); return out; }

/** Script share of a text once course names, tools and durations are removed. Exported for the validation test. */
export function scriptShare(text, courses = []) {
  let s = String(text || '');
  courses.forEach(c => [c.name, c.simpleName, c.duration, c.academy].concat(c.tools || []).forEach(t => { if (t && String(t).length > 2) s = s.split(String(t)).join(' '); }));
  const dev = (s.match(DEVANAGARI_RE) || []).length; const lat = (s.match(LATIN_RE) || []).length;
  return { devanagari: dev, latin: lat, devShare: dev + lat ? dev / (dev + lat) : 0 };
}
function languageMismatch(text, lang, courses) {
  if (!lang || !LANGS.has(lang)) return false;
  const { devanagari, latin, devShare } = scriptShare(text, courses);
  if (devanagari + latin < 8) return false;              // nothing to judge (numbers only)
  if (lang === 'hi') return devShare < 0.5;              // Hindi must be written mostly in Devanagari
  return devShare > 0.1;                                 // English and Hinglish are Roman-script replies
}

/** 05I smoke test 02: the student's OWN figures (the budget they typed or chose) may be echoed by the model; everything else
 *  must come from the facts. Returns the amounts the student stated, normalised like amountsIn(). */
export function studentAmountsFrom(prefs, message) {
  const out = new Set();
  const b = prefs && Number(prefs.budget); if (Number.isFinite(b) && b > 0) out.add(Math.round(b));
  for (const n of amountsIn(String(message || ''))) out.add(n);
  return [...out];
}

/** Percentages that appear verbatim in approved policy prose (e.g. the refund policy's 10 % / 90 % / 100 %). */
export function policyPercentsFrom(policies) {
  const texts = []; const walk = v => { if (typeof v === 'string') texts.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(policies || {});
  return [...new Set(texts.flatMap(percentsIn))];
}

/**
 * Validate a parsed model output against the facts that were supplied to it.
 * @returns {{ok:true, reply:string, courseIds:string[], followUp:string|null} | {ok:false, reason:string, code?:string}}
 */
export function validateReply(out, { courses = [], policyAmounts = [1000], maxChars = 900, studentAmounts = [], lang = null, policyPercents = [] } = {}) {
  if (!out || typeof out !== 'object' || Array.isArray(out)) return { ok: false, reason: 'not_object' };
  for (const k of Object.keys(out)) if (!ALLOWED_KEYS.has(k)) return { ok: false, reason: 'unknown_field', code: String(k).slice(0, 40) };
  if (typeof out.reply !== 'string') return { ok: false, reason: 'invalid_type', code: 'reply' };
  if (out.courseIds !== undefined && !Array.isArray(out.courseIds)) return { ok: false, reason: 'invalid_type', code: 'courseIds' };
  if (out.followUp !== undefined && out.followUp !== null && typeof out.followUp !== 'string') return { ok: false, reason: 'invalid_type', code: 'followUp' };
  if (out.language !== undefined && out.language !== null && (typeof out.language !== 'string' || !LANGS.has(out.language))) return { ok: false, reason: 'invalid_type', code: 'language' };
  if (out.suggestedAction !== undefined && out.suggestedAction !== null && (typeof out.suggestedAction !== 'string' || !ACTIONS.has(out.suggestedAction))) return { ok: false, reason: 'invalid_type', code: 'suggestedAction' };
  const reply = out.reply.replace(/\s+/g, ' ').trim();
  if (!reply) return { ok: false, reason: 'empty_reply' };
  if (reply.length > maxChars) return { ok: false, reason: 'too_long' };
  const followUp = typeof out.followUp === 'string' && out.followUp.trim() ? out.followUp.replace(/\s+/g, ' ').trim().slice(0, 160) : null;
  if (lang && out.language && out.language !== lang) return { ok: false, reason: 'language_mismatch', code: `field:${out.language}` };
  const factAmounts = new Set(policyAmounts.concat(courses.flatMap(c => [c.fee, c.regularFee]).filter(n => Number.isFinite(Number(n))).map(Number)));
  const studentSet = new Set((studentAmounts || []).filter(n => Number.isFinite(Number(n))).map(Number));
  const okDur = allowedDurations(courses);
  // the 2-day demo and the 7-day / 48-hour refund windows are policy facts
  okDur.add('2:day'); okDur.add('7:day'); okDur.add('48:hour');
  const okPct = new Set(policyPercents.map(Number));
  const linkRe = [URL_RE, DOMAIN_RE, EMAIL_RE];
  // the reply AND the follow-up question go through the same gate (a follow-up is shown to the student too)
  for (const text of [reply, followUp || '']) {
    if (!text) continue;
    if (/<\/?[a-z][^>]*>/i.test(text)) return { ok: false, reason: 'markup' };
    if (EXECUTABLE_RE.test(text)) return { ok: false, reason: 'executable_content' };
    for (const re of linkRe) { re.lastIndex = 0; const hit = re.test(text); re.lastIndex = 0; if (hit) return { ok: false, reason: 'external_url' }; }
    const scan = stripGuaranteeDenials(text);
    for (const f of FORBIDDEN) if (f.re.test(scan)) return { ok: false, reason: 'forbidden_claim', code: f.code };
    for (const a of amountMentions(text)) {
      if (factAmounts.has(a.n)) continue;
      if (studentSet.has(a.n)) { if (amountContext(text, a.idx) === 'fee') return { ok: false, reason: 'fee_claim_unverified', code: String(a.n) }; continue; }
      return { ok: false, reason: 'unknown_amount', code: String(a.n) };
    }
    for (const d of durationsIn(text)) { const u = UNIT_CANON[d.unit] || d.unit; if (!okDur.has(`${d.n}:${u}`)) return { ok: false, reason: 'unknown_duration', code: `${d.n} ${u}` }; }
    for (const p of percentsIn(text)) if (!okPct.has(p)) return { ok: false, reason: 'unknown_percentage', code: String(p) };
    if (YEAR_RE.test(text)) return { ok: false, reason: 'unknown_date', code: text.match(YEAR_RE)[0] };
    if (languageMismatch(text, lang, courses)) return { ok: false, reason: 'language_mismatch', code: lang };
  }
  const allowedIds = new Set(courses.map(c => c.id));
  if (Array.isArray(out.courseIds) && out.courseIds.some(id => typeof id !== 'string' || !allowedIds.has(id))) return { ok: false, reason: 'unknown_course_id' };
  const courseIds = Array.isArray(out.courseIds) ? out.courseIds.filter(id => allowedIds.has(id)).slice(0, 3) : [];
  return { ok: true, reply, courseIds, followUp };
}

export const FORBIDDEN_CODES = FORBIDDEN.map(f => f.code).filter((c, i, a) => a.indexOf(c) === i);
