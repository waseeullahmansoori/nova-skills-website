/* ============================================================
   Nova Skills Career Counsellor — natural-language understanding (Phase 05F)
   UMD, dependency-free, runs entirely in the browser (and in Node for tests).

   parse(text, ctx) → { lang, intent, intents, entities, courseRefs, negated, clarify, tokens }
     lang      'en' | 'hi' | 'hinglish'
     intent    the single intent the dialogue should act on (priority-ordered)
     entities  goal, interests[], undecided, budget{max|min, period, raw}, device, mode, coding, experience,
               background, audience, schedule, time, language, forChild, childAge, city, learningPreference,
               wantsCheap, includeAboveBudget
     courseRefs [{id, score}] courses the student named (from the advisor index in ctx.index)
     clarify   ['budget_period', 'budget_min_only', ...] questions the dialogue must ask before acting

   Everything is pattern-based and deterministic: no model, no network. Phrases cover English, Hindi
   (Devanagari) and Hinglish; both the lexicon terms (data/search-synonyms.json via the knowledge file)
   and the user's tokens are normalised and folded the same way as the catalogue search (course-search.js).
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NovaCounsellorNLU = factory();
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var DEV = /[\u0900-\u097F]/;

  var DEV_ALIASES = [['फ़ोटोशॉप', 'photoshop'], ['फोटोशॉप', 'photoshop'], ['एक्सेल', 'excel'], ['कैनवा', 'canva'], ['कैनवा', 'canva'], ['टैली', 'tally'], ['पायथन', 'python'], ['प्रीमियर', 'premiere'], ['इलस्ट्रेटर', 'illustrator'], ['ब्लेंडर', 'blender'], ['वर्डप्रेस', 'wordpress'], ['पावरपॉइंट', 'powerpoint'], ['चैटजीपीटी', 'chatgpt'], ['ऑटोकैड', 'autocad'], ['रील्स', 'reels'], ['रील', 'reels'], ['यूट्यूब', 'youtube'], ['इंस्टाग्राम', 'instagram'], ['फेसबुक', 'facebook'], ['गूगल', 'google'], ['एनीमेशन', 'animation'], ['एनिमेशन', 'animation'], ['ग्राफ़िक', 'graphic'], ['ग्राफिक', 'graphic'], ['डिज़ाइन', 'design'], ['डिजाइन', 'design'], ['एडिटिंग', 'editing'], ['मार्केटिंग', 'marketing'], ['डिजिटल', 'digital'], ['डेवलपमेंट', 'development'], ['कोडिंग', 'coding'], ['अकाउंटिंग', 'accounting'], ['स्पोकन', 'spoken'], ['इंग्लिश', 'english'], ['कंप्यूटर', 'computer'], ['ऑफिस', 'office'], ['वीडियो', 'video'], ['वेब', 'web'], ['डेटा', 'data'], ['एआई', 'ai'], ['ए आई', 'ai'], ['ऑटोमेशन', 'automation'], ['फ्रीलांसिंग', 'freelancing'], ['फ़्रीलांसिंग', 'freelancing'], ['रिज़्यूमे', 'resume'], ['रिज्यूमे', 'resume'], ['प्लेसमेंट', 'placement'], ['डेमो', 'demo'], ['सोशल मीडिया', 'social media'], ['सोशल', 'social'], ['मीडिया', 'media'], ['3डी', '3d'], ['थ्री डी', '3d'], ['स्मार्टफोन', 'smartphone'], ['स्मार्टफ़ोन', 'smartphone'], ['फ़ोन', 'phone'], ['फोन', 'phone'], ['मोबाइल', 'mobile'], ['लैपटॉप', 'laptop'], ['टैबलेट', 'tablet'], ['बजट', 'budget'], ['सिर्फ़', 'sirf'], ['सिर्फ', 'sirf'], ['केवल', 'sirf']];
  var AGE_WORDS = { eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  var AGE_NOT = '(?!\\s*(?:th|st|nd|rd|vi|vin|class|pass|k|thousand|hazar|hajar|lakh|lac|%|rs|rupees|rupaye|years?\\s+(?:into|of)|months?|mahine|weeks?|hours?|hrs?|courses?|days?|din|baje|am|pm|km|minutes?|mins?|percent|people|log|logon|logo|seats?|batches?|videos?)\\b|\\s*%|\\s*(?:saal|sal|years?|yrs)\\s+se\\b|\\s*\u0938\u093e\u0932\\s+\u0938\u0947)'; // review A P2-4: "12 saal se" is a duration, not an age
  var AGE_SELF = new RegExp("(?:^|[^a-z\\u0900-\\u097f])(?:i am|i'm|im|i m|main|mai|mein|me|\u092e\u0948\u0902|\u092e\u0948)\\s+(?:a\\s+|an\\s+|only\\s+|just\\s+|sirf\\s+|abhi\\s+)?(\\d{1,2})(?!\\d)" + AGE_NOT);
  var AGE_WORD = /(?:^|[^a-z\u0900-\u097f])(?:age|aged|umar|umr|aayu|ayu|\u0909\u092e\u094d\u0930|\u0909\u092e\u0930|\u0906\u092f\u0941)\s*(?:is|hai|h|:|-|=|of)?\s*(\d{1,2})(?!\d)/;
  // review A P2-4: "12 saal se padha raha hu" / "2 years of experience" are durations, not ages
  var AGE_YEARS = /(\d{1,2})\s*(?:-\s*)?(?:years? old|yrs? old|yr old|year-old|years?-old|saal ka|saal ki|saal ke|sal ka|sal ki|saal|sal|baras|varsh|\u0938\u093e\u0932|\u0935\u0930\u094d\u0937|\u092c\u0930\u0938)(?![a-z])(?!\s*(?:se|\u0938\u0947|experience|exp|ka experience|ki experience|ke experience|\u0915\u093e \u0905\u0928\u0941\u092d\u0935)(?![a-z\u0900-\u097f]))/;
  // review A P2-1: adverbs and pronouns that follow "main … se" / "from …" are not places
  var PLACE_STOP = ['india', 'bharat', 'ghar', 'home', 'school', 'college', 'office', 'kaam', 'work', 'delhi', 'kal', 'abhi', 'pehle', 'pahle', 'kab', 'yahan', 'yaha', 'wahan', 'waha', 'dono', 'scratch', 'zero', 'basics', 'basic', 'beginning', 'start', 'starting', 'aaj', 'phir', 'bahut', 'thoda', 'zyada', 'kam', 'kuch', 'sab', 'khud', 'apne', 'aage', 'peeche', 'niche', 'upar', 'andar', 'bahar', 'subah', 'shaam', 'raat', 'din', 'roz', 'jaldi', 'dheere', 'isme', 'usme', 'ismein', 'yahi', 'wahi', 'kahan', 'kaha', 'idhar', 'udhar', 'online', 'offline', 'mobile', 'phone', 'laptop', 'youtube', 'google', 'internet', 'books', 'videos', 'class', 'course', 'courses', 'you', 'them', 'there', 'here', 'now', 'today', 'tomorrow', 'monday', 'january', 'next', 'last', 'this', 'that', 'where', 'what', 'which', 'nova', 'skills'];
  var AGE_TURNED = /(?:^|[^a-z])(?:turned|turning|hua|hui|ho gaya|ho gayi|\u092a\u0942\u0930\u0947|\u092a\u0942\u0930\u0940)\s+(\d{1,2})(?!\d)/;
  var AGE_RELATIVE = /(?:^|[^a-z])(?:brother|sister|bhai|behen|bahan|bahen|cousin|nephew|niece|bhatija|bhatiji|bhanja|bhanji|son|daughter|beta|beti|bachcha|bacha|child|kid|he|she|wo|woh|\u092c\u0947\u091f\u093e|\u092c\u0947\u091f\u0940|\u092d\u093e\u0908|\u092c\u0939\u0928|\u092c\u091a\u094d\u091a\u093e|\u0935\u0939)\s+(?:is|hai|h|ki umar|ki age|ka age|age|umar|\u0915\u0940 \u0909\u092e\u094d\u0930)\s*(?:is|hai|h|:)?\s*(\d{1,2})(?!\d)(?!\s*(?:th|vi|vin|class|pass|k|hazar|lakh|%|baje|din|days?|saal se|years? (?:into|of)))/;
  var MINOR_CUE = /(?:^|[^a-z])(?:i am a minor|i'm a minor|im a minor|a minor|under 18|under-18|under eighteen|nabalig|nabaalig)(?![a-z])|\u0928\u093e\u092c\u093e\u0932\u093f\u0917|(?:^|[^a-z])(?:class|std|standard|grade|kaksha)\s*(?:[5-9]|1[0-2])(?:th|vi|vin)?(?![0-9])(?!\s*(?:pass|passed|complete|completed|done|ke baad|ke bad|after|clear|cleared|tak padha|tak padhi))|(?:^|[^a-z0-9])(?:[5-9]|1[0-2])(?:th|vi|vin)\s*(?:class|std|standard|me|mein|ka|ki|ke|student|me hu|me hoon|mein hoon|me padhta|me padhti)(?![a-z])|\u0915\u0915\u094d\u0937\u093e\s*(?:[5-9]|1[0-2])|(?:^|[^a-z])(?:school student|school me|school mein|in school|school jata|school jati|schoolgoing|school-going)(?![a-z])|\u0938\u094d\u0915\u0942\u0932 \u092e\u0947\u0902|\u0938\u094d\u0915\u0942\u0932 \u091c\u093e\u0924\u093e|\u0938\u094d\u0915\u0942\u0932 \u091c\u093e\u0924\u0940/;
  var FOR_SELF = /(?:^|[^a-z])(?:for me|for myself|mere liye|mera liye|khud ke liye|apne liye|main khud|mai khud)(?![a-z])|\u092e\u0947\u0930\u0947 \u0932\u093f\u090f|\u0916\u0941\u0926 \u0915\u0947 \u0932\u093f\u090f|\u0905\u092a\u0928\u0947 \u0932\u093f\u090f/;
  /* mirrors lib/ai/minor.mjs ageSignals(): lower-case, Devanagari digits → ASCII, number words → digits, then the age patterns */
  function ageSignals(text) {
    var s = String(text || '').toLowerCase().replace(/[\u2019`\u00B4]/g, "'").replace(/[\u0966-\u096F]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48); }).replace(/\b(eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g, function (w) { return String(AGE_WORDS[w]); });
    function pick(re) { var m = re.exec(s); if (!m) return null; var v = Number(m[1]); return v >= 3 && v <= 99 ? v : null; }
    var selfAge = pick(AGE_SELF) || pick(AGE_WORD) || pick(AGE_TURNED);
    var rel = pick(AGE_RELATIVE); var yrs = pick(AGE_YEARS);
    return { selfAge: selfAge, anyAge: selfAge || yrs || rel, relative: !!rel && !yrs, minorCue: MINOR_CUE.test(s), forSelf: FOR_SELF.test(s) };
  }
  function normalise(str) {
    var s = String(str == null ? '' : str).toLowerCase();
    try { s = s.normalize('NFKC'); } catch (e) { /* older engines */ }
    if (/[\u0900-\u097F]/.test(s)) { s = s.replace(/\u093C/g, ''); DEV_ALIASES.forEach(function (a) { var k = a[0].replace(/\u093C/g, ''); if (s.indexOf(k) !== -1) s = s.split(k).join(' ' + a[1] + ' '); }); }
    s = s.replace(/[\u2019'`\u00B4]/g, '').replace(/&/g, ' and ')
      .replace(/[०-९]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48); })
      .replace(/(\d),(\d)/g, '$1$2')                       // 5,000 → 5000
      .replace(/₹/g, ' rs ').replace(/\bru?p?a?ye?s?\b|\brupees?\b|\bरुपये?\b|\bरु\b/g, ' rs ')
      .replace(/[\u0964\u0965]/g, ' ').replace(/[^a-z0-9\u0900-\u097F.%+]+/g, ' ').replace(/\.(?!\d)/g, ' ')
      .replace(/\s+/g, ' ').trim();
    return s;
  }
  function fold(tok) {
    if (DEV.test(tok)) return tok.replace(/\u093C/g, '').replace(/\u0901/g, '\u0902');
    return tok.replace(/ph/g, 'f').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/w/g, 'v').replace(/([a-z])\1+/g, '$1');
  }
  function tokens(s) { return normalise(s).split(' ').filter(Boolean); }
  function folded(s) { return tokens(s).map(fold); }

  /* phrase matching on folded token arrays: returns the index of the first match or -1 */
  function findPhrase(toks, phrase) {
    var p = folded(phrase); if (!p.length) return -1;
    outer: for (var i = 0; i + p.length <= toks.length; i++) {
      for (var j = 0; j < p.length; j++) if (toks[i + j] !== p[j]) continue outer;
      return i;
    }
    return -1;
  }
  function anyPhrase(toks, phrases) { for (var i = 0; i < phrases.length; i++) if (findPhrase(toks, phrases[i]) !== -1) return phrases[i]; return null; }
  function phraseAt(toks, phrases) { var best = -1, which = null; phrases.forEach(function (ph) { var at = findPhrase(toks, ph); if (at !== -1 && (best === -1 || at < best)) { best = at; which = ph; } }); return { at: best, phrase: which }; }

  // English negation precedes the phrase ("no coding", "without a laptop"); Hindi/Hinglish negation follows it
  // ("coding nahi", "लैपटॉप नहीं"). A preceding "nahi" belongs to the previous item, so it is not counted.
  var NEG_BEFORE = ['no', 'not', 'without', 'dont', 'don', 'never', 'avoid', 'bina', 'बिना', 'except', 'nor'].map(fold);
  var NEG_FILLER = ['a', 'an', 'the', 'any', 'to', 'in', 'me', 'mein', 'ko', 'koi', 'kisi', 'bhi', 'my', 'do', 'want', 'like', 'interested', 'have', 'has', 'own', 'got', 'need', 'use', 'using'].map(fold);
  var NEG_AFTER = ['nahi', 'nahin', 'nhi', 'na', 'mat', 'नहीं', 'ना', 'मत'].map(fold);
  function negatedAt(toks, at, len) {
    var i = at - 1; var steps = 0;
    while (i >= 0 && steps < 3) { if (NEG_BEFORE.indexOf(toks[i]) !== -1) return true; if (NEG_FILLER.indexOf(toks[i]) === -1) break; i--; steps++; }
    for (var j = at + len; j < Math.min(toks.length, at + len + 2); j++) { if (NEG_AFTER.indexOf(toks[j]) !== -1) return true; if (NEG_FILLER.indexOf(toks[j]) === -1) break; }
    return false;
  }

  /* ---------------- language ---------------- */
  var HINGLISH = ['hai', 'hain', 'hu', 'hun', 'hoon', 'chahiye', 'chahta', 'chahti', 'kya', 'mujhe', 'mera', 'meri', 'mere', 'kaise', 'kitna', 'kitni', 'kitne', 'karna', 'karni', 'sikhna', 'seekhna', 'sikhu', 'nahi', 'nhi', 'haan', 'ke', 'liye', 'wala', 'vala', 'hazar', 'hazaar', 'lakh', 'kam', 'zyada', 'bina', 'sirf', 'ghar', 'naukri', 'kaam', 'paise', 'batao', 'bataiye', 'mil', 'milega', 'milegi', 'hoga', 'hogi', 'sakta', 'sakti', 'acha', 'accha', 'theek', 'bhai', 'ji', 'kuch', 'abhi', 'bhi', 'toh', 'kyunki', 'lekin', 'par', 'aur', 'se', 'me', 'mein', 'ko', 'ka', 'ki', 'ke', 'tha', 'thi', 'matlab', 'samajh', 'pata',
    // 05J.04: SMS-style Hinglish ('h' = hai, 'kr' = kar, 'skte' = sakte, 'rhega' = rahega, 'konsa' = kaunsa) and common pronouns/verbs
    'h', 'hn', 'krna', 'krni', 'kr', 'kro', 'karo', 'karu', 'karun', 'skte', 'skta', 'skti', 'sakte', 'rhega', 'rahega', 'rhegi', 'rahegi', 'konsa', 'kaunsa', 'kaun', 'kon', 'mai', 'ya', 'hum', 'aap', 'apna', 'apne', 'apni', 'sikhni', 'seekhni', 'sikhne', 'seekhne', 'kyu', 'kyun', 'kab', 'kaha', 'kahan', 'bata', 'batana', 'mtlb', 'yaar', 'wale', 'vale', 'rha', 'rhi', 'raha', 'rahi', 'rhe', 'rahe', 'pehle', 'baad', 'jaldi', 'sahi', 'galat', 'pakka', 'sath', 'saath', 'bilkul', 'thoda', 'jyada', 'achha', 'chahte', 'chahiye', 'hona', 'hoti', 'hota', 'shukriya', 'dhanyawad', 'dhanyavad', 'lagega', 'lagegi', 'lagenge', 'pe'];
  // 05J.05: pronouns that fold onto lexicon terms ("aap" → "ap" = "app") must never count as an interest
  var PRONOUNS = ['aap', 'ap', 'aapka', 'aapki', 'aapke', 'apka', 'apki', 'apke', 'hum', 'tum', 'main', 'mai', 'mein', 'mujhe', 'mera', 'meri', 'mere'];
  function detectLang(raw, toks) {
    var dev = (String(raw).match(/[\u0900-\u097F]/g) || []).length;
    var letters = (String(raw).match(/[a-z\u0900-\u097F]/gi) || []).length || 1;
    if (dev / letters > 0.3) return 'hi';
    var hits = 0; var set = HINGLISH.map(fold);
    toks.forEach(function (t) { if (set.indexOf(t) !== -1) hits++; });
    return hits >= 2 || (hits >= 1 && toks.length <= 4) ? 'hinglish' : 'en';
  }

  /* ---------------- numbers & budget ---------------- */
  var WORD_NUM = { ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, pach: 5, che: 6, chhe: 6, chah: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, barah: 12, pandrah: 15, bis: 20, bees: 20, pachis: 25, pachees: 25, tis: 30, tees: 30, chalis: 40, pachas: 50, sath: 60, sattar: 70, assi: 80, nabbe: 90, sau: 100, adha: 0.5, aadha: 0.5, half: 0.5, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'पंद्रह': 15, 'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'आधा': 0.5 };
  var MULT = { k: 1000, thousand: 1000, hazar: 1000, hazaar: 1000, hajar: 1000, hajaar: 1000, 'हज़ार': 1000, 'हजार': 1000, lakh: 100000, lac: 100000, lakhs: 100000, lacs: 100000, 'लाख': 100000 };
  // keys are folded once so that folded user tokens ('tventy', 'bis') look up correctly
  (function () { [WORD_NUM, MULT].forEach(function (m) { Object.keys(m).forEach(function (k) { var f = fold(k); if (f !== k && m[f] === undefined) m[f] = m[k]; }); }); })();
  var BUDGET_CUES = ['rs', 'budget', 'fees', 'fee', 'price', 'cost', 'afford', 'paise', 'paisa', 'sirf', 'bas', 'itna', 'itne', 'only', 'paas', 'pass', 'under', 'below', 'max', 'maximum', 'upto', 'up to', 'within', 'around', 'about', 'tak', 'kam', 'andar', 'lagbhag', 'ke aas paas', 'spend', 'pay', 'dena', 'de sakta', 'de sakti', 'kharch', 'फीस', 'बजट', 'तक', 'कम', 'खर्च', 'अंदर', 'के आसपास', 'दे सकता', 'दे सकती'];
  var MONTHLY = ['per month', 'a month', 'monthly', 'every month', 'har mahine', 'mahine ka', 'mahine ke', 'mahina', 'month ka', 'pm', 'प्रति माह', 'हर महीने', 'महीने का', 'महीने के', 'मासिक'];
  var TOTAL = ['total', 'in total', 'overall', 'kul', 'pura', 'poora', 'one time', 'ek baar', 'कुल', 'पूरा', 'एक बार'];
  // operators: English/pre-positions come before the amount, Hindi postpositions after it
  var ABOVE_PRE = ['above', 'over', 'more than', 'atleast', 'at least', 'minimum', 'कम से कम', 'न्यूनतम'];
  var ABOVE_POST = ['se zyada', 'se upar', 'se adhik', 'se jyada', 'ya zyada', 'or more', 'plus', 'से ज़्यादा', 'से ज्यादा', 'से ऊपर', 'से अधिक', 'या ज़्यादा'];
  var BELOW_PRE = ['under', 'below', 'less than', 'max', 'maximum', 'upto', 'up to', 'within', 'around', 'about', 'lagbhag', 'अधिकतम', 'लगभग'];
  var BELOW_POST = ['tak', 'se kam', 'ke andar', 'andar', 'tak ka', 'tak ki', 'ke aas paas', 'or less', 'तक', 'से कम', 'के अंदर', 'के आसपास'];
  function hasOp(list, win) { return list.some(function (ph) { var pt = folded(ph); return pt.every(function (x) { return win.indexOf(x) !== -1; }); }); }

  function parseAmounts(toks, raw) {
    var out = [];
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i], n = null, used = 1;
      var m = /^(\d+(?:\.\d+)?)(k|lakh|lac|hazar|hazaar|hajar)?$/.exec(t);
      if (m) { n = parseFloat(m[1]); if (m[2]) n *= MULT[m[2]]; }
      else if (WORD_NUM[t] !== undefined) n = WORD_NUM[t];
      else continue;
      if (!m || !m[2]) { var nx = toks[i + 1]; if (nx && MULT[nx]) { n *= MULT[nx]; used = 2; } else if (nx && (nx === 'rs')) { used = 1; } }
      if (n < 500 || n > 500000) continue;
      // ordinals / class levels / years / ages / hours are not money
      var prev = toks[i - 1] || '', next = toks[i + used] || '';
      if (/^(th|vi|vin|class|pass)$/.test(next) || /^(class|kaksha)$/.test(prev)) continue;
      if (/^(saal|sal|years?|yrs|varsh|age|hours?|hrs|ghante|ghanta|minutes?|days?|din|weeks?|hafte|hafta|साल|वर्ष|घंटे|दिन|सप्ताह)$/.test(next) || /^(age|umar|उम्र)$/.test(prev)) continue;
      var monthlyNext = /^(months?|mahine|mahina|monthly|महीने|महीना)$/.test(next) || ((next === 'per' || next === 'a' || next === 'har' || next === 'every' || next === 'ek') && /^(months?|mahine|mahina|महीने|महीना)$/.test(toks[i + used + 1] || '')); // "5000 mahine ka" = per month, not 5000 months
      var cueNear = toks[i - 1] === 'rs' || toks[i + used] === 'rs' || (m && m[2]) || used === 2 || BUDGET_CUES.some(function (c) { var at = findPhrase(toks, c); return at !== -1 && Math.abs(at - i) <= 4; });
      if (/^19\d\d$/.test(t)) continue; // a year
      if (/^20\d\d$/.test(t) && !/^20[05]0$|^2000$/.test(t) && !cueNear && !monthlyNext) continue; // 2015, 2024 … read as years unless money words sit next to them
      if (NEG_BEFORE.indexOf(prev) !== -1 || prev === 'not' || prev === 'nahi' || prev === 'nhi' || prev === 'नहीं') continue; // "not 8000"
      var op = null; var pre = toks.slice(Math.max(0, i - 3), i), post = toks.slice(i + used, i + used + 3);
      if (hasOp(ABOVE_PRE, pre) || hasOp(ABOVE_POST, post)) op = 'min';
      else if (hasOp(BELOW_PRE, pre) || hasOp(BELOW_POST, post)) op = 'max';
      var cue = cueNear;
      out.push({ n: Math.round(n), at: i, len: used, cue: cue || !!op || monthlyNext, op: op, monthly: monthlyNext });
    }
    return out;
  }

  /* ---------------- fixed vocabularies ---------------- */
  var V = {
    background: [
      ['school_10', ['10th', '10th pass', 'class 10', 'tenth', '10vi', 'dasvi', 'dasvin', 'matric', 'high school', 'दसवीं', '10वीं', 'हाई स्कूल']],
      ['school_12', ['12th', '12th pass', 'class 12', 'twelfth', '12vi', 'barahvi', 'barvi', 'intermediate pass', 'inter pass', 'hsc', 'senior secondary', 'plus two', 'बारहवीं', '12वीं', 'इंटर']],
      ['postgraduate', ['post graduate', 'postgraduate', 'pg', 'masters', 'mba', 'mca', 'msc', 'ma', 'mcom', 'mtech', 'पोस्ट ग्रेजुएट', 'मास्टर्स', 'एमबीए']],
      ['graduate', ['graduate', 'graduation', 'degree', 'ba', 'bcom', 'bsc', 'btech', 'be', 'bba', 'bca', 'b com', 'b tech', 'b ed', 'b sc', 'b a', 'm a', 'm com', 'm sc', 'mba', 'mca', 'ma', 'mcom', 'msc', 'bed', 'post graduate', 'postgraduate', 'pg', 'college pass', 'graduate hu', 'graduate hoon', 'ग्रेजुएट', 'स्नातक', 'डिग्री', 'बीए', 'बीकॉम', 'बीटेक']]
    ],
    audience: [
      ['child', ['my son', 'my daughter', 'my kid', 'my child', 'for my kid', 'for kids', 'for children', 'for my son', 'for my daughter', 'our son', 'our daughter', 'our kid', 'our child', 'my nephew', 'my niece', 'my grandson', 'my granddaughter', 'mera beta', 'meri beti', 'mere bete', 'bete ke liye', 'beti ke liye', 'mere bache', 'mere bacche', 'bacha', 'bachcha', 'bacche', 'bache', 'bachon', 'bachhe', 'bachhon', 'mera bhatija', 'meri bhatiji', 'मेरा बेटा', 'मेरी बेटी', 'मेरे बेटे', 'बेटे के लिए', 'बेटी के लिए', 'बच्चा', 'बच्चे', 'बच्चों']],
      ['school_student', ['school student', 'school me', 'school mein', 'in school', 'class 9', 'class 11', 'स्कूल में', 'स्कूल का छात्र']],
      ['college_student', ['college student', 'in college', 'college me', 'college mein', 'final year', 'first year', 'second year', 'pursuing', 'कॉलेज में', 'कॉलेज का']],
      ['working_professional', ['working professional', 'working', 'job karta', 'job karti', 'job kar raha', 'job kar rahi', 'office', 'employed', 'i work', 'full time job', 'naukri karta', 'naukri karti', 'नौकरी करता', 'नौकरी करती', 'ऑफ़िस', 'ऑफिस', 'कामकाजी']],
      ['homemaker', ['homemaker', 'housewife', 'house wife', 'gharelu', 'ghar sambhalti', 'grihini', 'गृहिणी', 'हाउसवाइफ']],
      ['business_owner', ['business owner', 'my business', 'mera business', 'apna business', 'shop', 'dukan', 'dukaan', 'my store', 'meri dukan', 'business hai', 'मेरा बिज़नेस', 'दुकान', 'व्यवसाय']],
      ['freelancer', ['freelancer', 'already freelancing', 'freelance karta', 'freelance karti', 'फ्रीलांसर']],
      ['creator', ['youtuber', 'content creator', 'influencer', 'my channel', 'mera channel', 'creator hu', 'यूट्यूबर', 'मेरा चैनल']],
      ['graduate', ['fresher', 'job seeker', 'looking for job', 'job dhund', 'berozgar', 'unemployed', 'जॉब ढूँढ', 'बेरोज़गार', 'फ्रेशर']]
    ],
    device: [
      ['planning_to_buy', ['will buy', 'planning to buy', 'buy a laptop', 'laptop lunga', 'laptop lungi', 'laptop le lunga', 'laptop kharid', 'laptop khareed', 'getting a laptop', 'लैपटॉप लूँगा', 'लैपटॉप लूँगी', 'लैपटॉप खरीद']],
      ['shared_computer', ['shared computer', 'cyber cafe', 'cyber café', 'college computer', 'college pc', 'family computer', 'friends laptop', 'friend ka laptop', 'bhai ka laptop', 'papa ka laptop', 'office laptop', 'sometimes laptop', 'laptop sometimes', 'brothers laptop', 'sisters laptop', 'friends laptop', 'fathers laptop', 'use my brothers', 'use my sisters', 'use my friends', 'kabhi kabhi laptop', 'laptop kabhi kabhi', 'borrow', 'borrowed', 'college ka computer', 'college ke computer', 'dost ka laptop', 'friend ka laptop', 'cyber cafe se', 'cafe se', 'साझा कंप्यूटर', 'साइबर कैफ़े', 'भाई का लैपटॉप']],
      ['tablet', ['tablet', 'ipad', 'tab', 'टैबलेट']],
      ['smartphone', ['only phone', 'only mobile', 'phone only', 'mobile only', 'sirf mobile', 'sirf phone', 'phone hi hai', 'mobile hi hai', 'phone hai', 'mobile hai', 'sirf phone hai', 'mobile pe', 'phone pe', 'phone', 'mobile', 'smartfone', 'mobile se', 'phone se', 'mobile par', 'phone par', 'on my phone', 'on mobile', 'from mobile', 'from my phone', 'smartphone', 'no laptop', 'laptop nahi', 'laptop nhi', 'bina laptop', 'without laptop', 'dont have laptop', 'no computer', 'computer nahi', 'laptop nahi hai', 'सिर्फ़ मोबाइल', 'सिर्फ मोबाइल', 'मोबाइल से', 'फ़ोन से', 'फोन से', 'लैपटॉप नहीं', 'कंप्यूटर नहीं', 'स्मार्टफ़ोन']],
      ['desktop', ['desktop', 'pc', 'डेस्कटॉप']],
      ['laptop', ['laptop', 'computer', 'notebook', 'macbook', 'system hai', 'i have a laptop', 'laptop hai', 'लैपटॉप', 'कंप्यूटर']]
    ],
    mode: [
      ['either', ['either', 'both', 'any mode', 'koi bhi mode', 'dono', 'दोनों', 'कोई भी']],
      ['classroom', ['classroom', 'offline', 'in person', 'face to face', 'campus', 'centre', 'center', 'institute aana', 'institute me', 'physical class', 'siddharth nagar', 'siddharthnagar', 'क्लासरूम', 'ऑफ़लाइन', 'ऑफलाइन', 'कैंपस', 'सिद्धार्थ नगर']],
      ['online', ['online', 'from home', 'ghar se', 'ghar baithe', 'remote', 'live class', 'zoom', 'google meet', 'ऑनलाइन', 'घर से', 'घर बैठे']]
    ],
    coding: [
      ['avoid', ['no coding', 'without coding', 'non coding', 'coding nahi', 'coding nhi', 'bina coding', 'coding se dar', 'coding nahi aati', 'dont want coding', 'avoid coding', 'coding mat', 'no programming', 'programming nahi', 'non technical', 'बिना कोडिंग', 'कोडिंग नहीं', 'कोडिंग मत']],
      ['want', ['learn coding', 'coding sikhna', 'coding seekhna', 'want to code', 'programming sikhna', 'become developer', 'developer banna', 'कोडिंग सीखना', 'प्रोग्रामिंग सीखना', 'डेवलपर बनना']],
      ['open', ['little coding', 'some coding', 'thodi coding', 'basic coding', 'coding theek hai', 'coding ok', 'थोड़ी कोडिंग']]
    ],
    experience: [
      ['complete_beginner', ['complete beginner', 'total beginner', 'beginner', 'from zero', 'from scratch', 'zero knowledge', 'kuch nahi aata', 'kuch nahi pata', 'bilkul nahi aata', 'naya hu', 'nayi hu', 'shuruaat', 'first time', 'no experience', 'no idea', 'nothing', 'शुरुआती', 'कुछ नहीं आता', 'शून्य से', 'बिल्कुल नया', 'पहली बार']],
      ['basic_knowledge', ['basic knowledge', 'basics aate', 'thoda aata', 'thoda bahut', 'little bit', 'some idea', 'tried a little', 'थोड़ा बहुत', 'थोड़ा आता']],
      ['experienced', ['experienced', 'expert', 'advanced', 'professional level', 'years of experience', 'saal ka experience', 'already working in', 'अनुभवी', 'साल का अनुभव']],
      ['intermediate', ['intermediate', 'medium level', 'know the basics', 'basics clear', 'kaafi aata', 'मध्यम']]
    ],
    schedule: [
      ['weekend', ['weekend', 'weekends', 'saturday', 'sunday', 'sat sun', 'shanivar', 'ravivar', 'chutti ke din', 'वीकेंड', 'शनिवार', 'रविवार', 'छुट्टी के दिन']],
      ['weekday', ['evening', 'evenings', 'after office', 'after work', 'after college', 'after school', 'weekday', 'weekdays', 'shaam', 'sham ko', 'raat ko', 'night batch', 'morning batch', 'शाम', 'रात', 'सुबह', 'ऑफ़िस के बाद']],
      ['flexible', ['flexible', 'any time', 'anytime', 'kabhi bhi', 'jab bhi', 'कभी भी', 'लचीला']]
    ],
    language: [
      ['hindi', ['in hindi', 'hindi me', 'hindi mein', 'hindi medium', 'hindi me batao', 'hindi me bolo', 'hindi mai', 'to hindi', 'hindi please', 'hindi plz', 'hindi pls', 'hindi only', 'हिंदी में', 'हिन्दी में', 'हिंदी']],
      ['english', ['in english', 'english me', 'english mein', 'english medium', 'speak english', 'to english', 'english please', 'english plz', 'english pls', 'english only', 'अंग्रेज़ी में', 'इंग्लिश में']]
    ],
    learningPreference: [
      ['single_tool', ['one tool', 'single tool', 'only excel', 'only canva', 'only photoshop', 'ek software', 'एक टूल', 'एक सॉफ़्टवेयर']],
      ['short_course', ['short course', 'short term', 'crash course', 'quick course', 'few weeks', 'jaldi', 'chota course', 'छोटा कोर्स', 'कम समय', 'जल्दी']],
      ['job_ready_programme', ['job ready', 'complete course', 'full course', 'full programme', 'full program', 'diploma level', 'long course', 'pura course', 'detailed course', 'in depth', 'पूरा कोर्स', 'विस्तार से']],
      ['foundation', ['foundation', 'basics', 'fundamentals', 'base banana', 'बुनियाद', 'बेसिक्स']]
    ]
  };
  var TIME = [['under_5', ['1 hour', '2 hours', '3 hours', '4 hours', 'under 5 hours', 'less than 5 hours', 'bahut kam time', 'very little time']], ['5_10', ['5 hours', '6 hours', '7 hours', '8 hours', '10 hours', '1 hour a day', '1 hour daily', 'ek ghanta roz', '1 घंटा रोज़']], ['10_20', ['15 hours', '20 hours', '2 hours a day', '2 hours daily', '3 hours a day', 'do ghante roz', '2 घंटे रोज़']], ['20_plus', ['full time', 'whole day', 'poora din', 'pura din', '4 hours a day', '5 hours a day', '6 hours a day', 'more than 20 hours', 'पूरा दिन']]];

  var UNDECIDED = ['dont know', 'do not know', 'not sure', 'no idea', 'confused', 'pata nahi', 'pata nhi', 'nahi pata', 'samajh nahi', 'samajh nhi', 'kya karu', 'kya karun', 'kya sikhu', 'kya sikhun', 'kya seekhu', 'konsa course', 'kaun sa course', 'kaunsa course', 'which course', 'help me choose', 'help me decide', 'suggest something', 'suggest me', 'kuch suggest', 'undecided', 'haven\u2019t decided', 'havent decided', 'not decided', 'tay nahi', 'anything', 'kuch bhi', 'options batao', 'what should i learn', 'what can i learn', 'what to learn', 'confuse', 'confusion', 'confused hu', 'confuse hu', 'decide nahi', 'decide nhi', 'kya karna chahiye', 'kya sikhna chahiye', 'guide karo', 'suggest karo', 'konsa best', 'kaunsa best', 'kon sa best', 'best rhega', 'best rahega', 'पता नहीं', 'समझ नहीं', 'क्या करूँ', 'क्या सीखूँ', 'कौन सा कोर्स', 'कौनसा कोर्स', 'कन्फ्यूज़', 'तय नहीं', 'कुछ भी', 'सुझाव दो', 'क्या सीखना चाहिए'];

  var INTENTS = [
    ['restart', ['start over', 'start again', 'restart', 'reset', 'clear chat', 'clear conversation', 'clear everything', 'new chat', 'naya chat', 'shuru se', 'dobara shuru', 'firse shuru', 'phir se shuru', 'phirse shuru', 'fir se shuru', 'फिर से शुरू', 'दोबारा शुरू', 'शुरू से', 'नया चैट', 'साफ़ करो']],
    ['counselling_question', ['counselling free', 'counseling free', 'free counselling', 'free counseling', 'is counselling', 'is counseling', 'counselling kya', 'counseling kya', 'career guidance', 'guidance free', 'free guidance', 'counselling fees', 'counselling charge', 'counselling hoti', 'काउंसलिंग फ्री', 'मुफ्त काउंसलिंग', 'काउंसलिंग क्या', 'मार्गदर्शन']],
    ['identity', ['are you a bot', 'are you bot', 'are you a robot', 'are you ai', 'are you an ai', 'are you human', 'are you a human', 'are you real', 'are you a real person', 'are you a person', 'r u a bot', 'is this a bot', 'is this automated', 'am i talking to a bot', 'who am i talking to', 'who is this', 'who are you', 'kaun ho', 'aap kaun', 'tum kaun', 'are you chatgpt', 'bot ho', 'robot ho', 'insaan ho', 'insan ho', 'aap bot', 'tum bot', 'kya tum bot', 'kya aap bot', 'machine ho', 'aap insaan', 'इंसान हैं', 'इंसान हो', 'इंसान है', 'बॉट हो', 'बॉट हैं', 'रोबोट हो', 'tum insaan', 'क्या आप बोट', 'बोट हो', 'इंसान हो', 'रोबोट हो', 'क्या तुम बोट']],
    ['human_handoff', ['talk to a human', 'talk to human', 'talk to a person', 'real person', 'talk to counsellor', 'talk to counselor', 'speak to counsellor', 'speak to someone', 'call me', 'call karo', 'call kijiye', 'call kar', 'mujhe call', 'call back', 'callback', 'phone pe baat', 'phone par baat', 'kisi se baat', 'counsellor se baat', 'counselor se baat', 'insaan se baat', 'baat karni hai', 'baat karna hai', 'talk to a counsellor', 'talk to a counselor', 'counsellor', 'counselor', 'counsellor se', 'connect me', 'contact number', 'your number', 'whatsapp number', 'whatsapp karo', 'whatsapp pe', 'human', 'agent', 'काउंसलर', 'काउंसलर से बात', 'किसी से बात', 'कॉल करो', 'कॉल बैक', 'फ़ोन पर बात', 'इंसान से बात', 'नंबर दो', 'संपर्क']],
    ['compare', ['compare', 'comparison', 'difference between', 'difference', 'vs', 'versus', 'which is better', 'which one is better', 'kaun sa behtar', 'konsa better', 'kaunsa behtar', 'better hai', 'ya phir', 'me se kaunsa', 'me se konsa', 'farak', 'fark', 'antar', 'तुलना', 'अंतर', 'फ़र्क', 'फर्क', 'कौन सा बेहतर', 'में से कौन']],
    ['demo_request', ['demo', 'free demo', 'trial', 'trial class', 'free class', 'try before', 'demo class', 'demo chahiye', 'demo lena', 'डेमो', 'ट्रायल', 'फ्री क्लास']],
    ['emi_question', ['emi', 'installment', 'instalment', 'installments', 'instalments', 'kisht', 'kishton', 'monthly payment', 'pay monthly', 'pay in parts', 'loan', 'finance', 'financing', 'kist', 'kisto', 'kiston', 'किस्त', 'किस्तों', 'किश्त', 'किश्तों', 'लोन', 'ईएमआई']],
    ['refund_question', ['refund', 'refundable', 'money back', 'cancel', 'cancellation', 'paise wapas', 'paisa wapas', 'wapas milenge', 'रिफंड', 'पैसे वापस', 'कैंसिल', 'रद्द']],
    ['scholarship_question', ['scholarship', 'discount', 'concession', 'chhoot', 'chut', 'offer hai', 'koi offer', 'any offer', 'coupon', 'cheaper price', 'kam kar do', 'negotiate', 'छूट', 'स्कॉलरशिप', 'छात्रवृत्ति', 'कोई ऑफ़र']],
    ['govt_recognition', ['government approved', 'govt approved', 'government recognised', 'government recognized', 'govt recognised', 'recognised', 'recognized', 'approved', 'valid certificate', 'certificate valid', 'iso', 'skill india', 'aicte', 'ugc', 'affiliated', 'accredited', 'accreditation', 'sarkari', 'sarkari manyata', 'manyata prapt', 'registered institute', 'genuine', 'legit', 'fraud', 'fake', 'trust', 'सरकारी', 'मान्यता', 'मान्यता प्राप्त', 'रजिस्टर्ड', 'असली', 'भरोसा', 'फ़्रॉड']],
    ['certificate_question', ['certificate', 'certification', 'certified', 'certificate milega', 'certificate milta', 'प्रमाणपत्र', 'प्रमाण पत्र', 'सर्टिफिकेट']],
    ['placement_question', ['placement', 'placements', 'job guarantee', 'guaranteed job', 'guarantee', 'guaranty', 'garantee', 'pakki naukri', 'pakki job', 'naukri pakki', 'job pakki', 'pakka job', 'job pakka', 'naukri ki guarantee', 'job ki guarantee', '\u0928\u094c\u0915\u0930\u0940 \u092a\u0915\u094d\u0915\u0940', '\u092a\u0915\u094d\u0915\u0940 \u0928\u094c\u0915\u0930\u0940', '\u0928\u094c\u0915\u0930\u0940 \u092e\u093f\u0932\u0947\u0917\u0940', '\u091c\u0949\u092c \u092e\u093f\u0932\u0947\u0917\u0940', '\u0928\u094c\u0915\u0930\u0940 \u0915\u0940 \u0917\u093e\u0930\u0902\u091f\u0940', 'job milegi', 'job milega', 'naukri milegi', 'naukri milega', 'naukri lagegi', 'job lagegi', 'job dilwa', 'job dila', 'hiring', 'interview', 'job support', 'job assistance', 'job after course', 'after course job', 'salary', 'package', 'kitni salary', 'kamai', 'earning', 'earn', 'income', 'प्लेसमेंट', 'नौकरी मिलेगी', 'जॉब मिलेगी', 'सैलरी', 'वेतन', 'कमाई', 'नौकरी की गारंटी']],
    ['location_question', ['where is', 'where are you', 'address', 'location', 'kahan hai', 'kaha hai', 'kahan par', 'kahan pe', 'centre', 'center', 'branch', 'campus', 'near me', 'mere shehar', 'mere city', 'my city', 'in my city', 'classroom in', 'offline in', 'offline class', 'offline classes', 'coaching centre', 'coaching center', 'institute kahan', 'classroom hai', 'classroom available', 'offline hai', 'offline available', 'क्लासरूम है', 'ऑफ़लाइन है', 'ऑफलाइन है', 'क्लासरूम उपलब्ध', 'कहाँ', 'कहां', 'पता बताओ', 'पता क्या', 'ब्रांच', 'कैंपस', 'सेंटर', 'मेरे शहर', 'ऑफ़लाइन क्लास', 'ऑफलाइन क्लास']],
    ['online_question', ['online hai', 'online available', 'is it online', 'online class', 'online classes', 'classes online', 'class online', 'online hoti', 'online hota', 'ऑनलाइन होती', 'ऑनलाइन होता', 'live or recorded', 'recorded', 'recording', 'recordings', 'live class', 'live hoti', 'ऑनलाइन है', 'ऑनलाइन क्लास', 'रिकॉर्डिंग', 'रिकॉर्डेड', 'लाइव क्लास']],
    ['schedule_question', ['timing', 'timings', 'time table', 'timetable', 'batch', 'batches', 'next batch', 'on weekends', 'on weekend', 'weekend batch', 'weekend classes', 'weekend class', 'weekends', 'weekend pe', 'weekend me', 'sunday class', 'sunday ko class', 'वीकेंड', 'रविवार को क्लास', 'when does it start', 'when will it start', 'when start', 'start date', 'kab se', 'kab shuru', 'kab start', 'schedule', 'class time', 'class kab', 'samay kya', 'kitne baje', 'duration kya', 'how long', 'kitne din', 'kitne mahine', 'kitna time lagega', 'टाइमिंग', 'बैच', 'कब शुरू', 'कब से', 'समय', 'कितने बजे', 'कितने दिन', 'कितने महीने', 'अवधि']],
    ['language_question', ['teaching language', 'language of teaching', 'medium of teaching', 'taught in', 'in hindi or', 'in english or', 'hindi ya english', 'english ya hindi', 'hindi me hogi', 'hindi me hoga', 'hindi me class', 'class hindi me', 'classes in hindi', 'hindi me padhai', 'पढ़ाई हिंदी में', 'हिंदी में क्लास', 'हिंदी या अंग्रेज़ी', 'kis bhasha', 'kis language', 'hindi me padhate', 'hindi me padhaya', 'hindi me hoti', 'english me padhate', 'english me hoti', 'hindi medium hai', 'bilingual', 'किस भाषा', 'भाषा में पढ़ाते', 'हिंदी में पढ़ाते', 'माध्यम']],
    ['trainer_question', ['trainer', 'trainers', 'teacher', 'teachers', 'faculty', 'mentor', 'mentors', 'instructor', 'who teaches', 'who will teach', 'kaun padhata', 'kaun padhayega', 'kaun padhaega', 'ट्रेनर', 'शिक्षक', 'कौन पढ़ाता', 'कौन पढ़ाएगा', 'फ़ैकल्टी']],
    ['roadmap', ['roadmap', 'syllabus', 'curriculum', 'modules', 'topics', 'what will i learn', 'what do i learn', 'what you teach', 'what is taught', 'kya sikhaoge', 'kya sikhaya', 'kya kya sikhenge', 'kya padhaya', 'kya padhaoge', 'course me kya', 'course mein kya', 'kya hoga course me', 'step by step', 'learning path', 'kya kya hai', 'सिलेबस', 'पाठ्यक्रम', 'क्या सिखाओगे', 'क्या सिखाया', 'कोर्स में क्या', 'क्या क्या सीखेंगे', 'रोडमैप']],
    ['skill_gap', ['am i ready', 'am i eligible', 'can i do this', 'pehle kuch aana', 'pehle kya aana', 'kuch aana chahiye', 'pehle se aana', 'pehle se kuch', 'kar sakta hu', 'kar sakti hu', 'kar paunga', 'kar paungi', 'mujhse hoga', 'mujhse ho payega', 'hard hai', 'difficult', 'mushkil', 'tough', 'pehle kya seekhu', 'pehle kya sikhu', 'prerequisite', 'prerequisites', 'eligibility', 'eligible', 'qualification', 'minimum qualification', 'kaun kar sakta', 'kon kar sakta', 'requirements', 'what do i need', 'kya chahiye course ke liye', 'क्या मैं कर सकता', 'क्या मैं कर सकती', 'मुझसे होगा', 'मुश्किल', 'पात्रता', 'योग्यता', 'पहले क्या सीखूँ', 'कौन कर सकता']],
    ['device_question', ['on a phone', 'on phone', 'on my phone', 'on a mobile', 'on my mobile', 'phone pe chalega', 'phone par chalega', 'mobile pe chalega', 'mobile par chalega', 'phone se chalega', 'mobile se chalega', 'phone pe ho', 'mobile pe ho', 'works on', 'work on phone', 'work on mobile', 'phone se ho', 'mobile se ho', 'फ़ोन पर', 'फोन पर', 'मोबाइल पर', 'चलेगा', 'laptop chahiye', 'laptop zaroori', 'laptop jaruri', 'need laptop', 'need a laptop', 'is laptop required', 'laptop required', 'mobile se ho jayega', 'phone se ho jayega', 'mobile se kar sakta', 'mobile se kar sakti', 'phone se kar sakta', 'phone se kar sakti', 'can i do on phone', 'can i do on mobile', 'on mobile', 'system requirement', 'system requirements', 'which laptop', 'konsa laptop', 'kaunsa laptop', 'ram', 'specs', 'specification', 'लैपटॉप चाहिए', 'लैपटॉप ज़रूरी', 'मोबाइल से हो जाएगा', 'फ़ोन से हो जाएगा', 'कौन सा लैपटॉप']],
    ['fee_question', ['fee', 'fees', 'price', 'cost', 'charges', 'how much', 'kitna', 'kitni', 'kitne ka', 'kitne ki', 'kitne me', 'kitna lagega', 'kya fees', 'fees kya', 'fees kitni', 'fee kitni', 'paise lagenge', 'kharcha', 'kitna padega', 'gst', 'tax', 'total cost', 'फीस', 'कीमत', 'कितना', 'कितनी', 'कितने का', 'कितने की', 'खर्चा', 'कितना लगेगा', 'जीएसटी', 'टैक्स']],
    ['internship_question', ['internship', 'internships', 'intern', 'industrial training', 'इंटर्नशिप']],
    ['deadline_question', ['last date', 'deadline', 'admission date', 'admission open', 'admissions open', 'admission kab tak', 'kab tak admission', 'last date kya', 'registration last', 'form last date', 'अंतिम तिथि', 'आख़िरी तारीख़', 'आखिरी तारीख', 'एडमिशन कब तक']],
    ['rating_question', ['rating', 'ratings', 'reviews', 'review', 'student reviews', 'feedback of students', 'kaisa hai institute', 'institute kaisa', 'google rating', 'रिव्यू', 'रेटिंग', 'समीक्षा']],
    ['free_course_question', ['free course', 'free courses', 'any free', 'koi free', 'free me', 'free mein', 'muft course', 'muft me', 'free hai kya', 'is it free', 'free of cost', 'bina paise', 'फ्री कोर्स', 'मुफ़्त कोर्स', 'मुफ्त कोर्स', 'फ्री है', 'फ्री में']],
    ['about_institute', ['about nova', 'about nova skills', 'what is nova', 'nova skills kya', 'nova skills kaun', 'students trained', 'how many students', 'kitne students', 'experience of institute', 'since when', 'kab se chal', 'founder', 'owner', 'कौन हो', 'कितने छात्र', 'रिव्यू', 'रेटिंग', 'संस्थान के बारे', 'नोवा स्किल्स क्या']],
    ['kids_question', ['for kids', 'kids course', 'kids courses', 'children course', 'bachon ke liye', 'bacchon ke liye', 'bachon ka course', 'coding for kids', 'kids coding', 'kids tech', 'बच्चों के लिए', 'बच्चों का कोर्स']],
    ['course_details', ['tell me about', 'details', 'detail', 'more about', 'about this course', 'about the course', 'is course ke bare', 'is course ke baare', 'iske bare', 'iske baare', 'batao', 'bataiye', 'bataye', 'explain', 'samjhao', 'samjhaiye', 'what is this course', 'ye course kya', 'yeh course kya', 'is course me', 'इस कोर्स के बारे', 'बताओ', 'बताइए', 'समझाओ', 'समझाइए', 'यह कोर्स क्या', 'विवरण']],
    ['thanks', ['thanks', 'thank you', 'thankyou', 'thx', 'dhanyavad', 'dhanyawad', 'shukriya', 'thanks a lot', 'धन्यवाद', 'शुक्रिया', 'thank u']],
    ['greeting', ['hi', 'hii', 'hiii', 'hello', 'helo', 'hey', 'namaste', 'namaskar', 'namastey', 'good morning', 'good evening', 'good afternoon', 'नमस्ते', 'नमस्कार', 'हेलो', 'हैलो', 'हाय']],
    ['affirm', ['yes', 'yeah', 'yep', 'yup', 'ok', 'okay', 'sure', 'haan', 'han', 'ha', 'ji', 'ji haan', 'theek hai', 'thik hai', 'sahi hai', 'bilkul', 'kar do', 'done', 'go ahead', 'please', 'हाँ', 'हां', 'जी', 'जी हाँ', 'ठीक है', 'सही है', 'बिल्कुल']],
    ['deny', ['no', 'nope', 'nah', 'nahi', 'nhi', 'nahin', 'na', 'not now', 'later', 'baad me', 'rehne do', 'mat', 'नहीं', 'ना', 'मत', 'बाद में', 'रहने दो']]
  ];
  var CORRECTION = ['actually', 'sorry', 'i mean', 'i meant', 'wait', 'instead', 'change it', 'change that', 'change my', 'change the', 'change to', 'not that', 'galat', 'matlab', 'mera matlab', 'nahi nahi', 'badal do', 'badlo', 'change karo', 'update my', 'correction', 'dobara', 'असल में', 'मेरा मतलब', 'गलत', 'बदल दो', 'नहीं नहीं', 'रुको'];
  var ABOVE_BUDGET = ['show above budget', 'above my budget', 'above budget', 'costlier options', 'more expensive', 'budget se upar', 'budget se zyada', 'zyada fees wale', 'mehnge', 'mehenge', 'expensive bhi', 'बजट से ऊपर', 'महंगे', 'बजट से ज़्यादा'];
  var CHEAP = ['cheap', 'cheapest', 'sasta', 'sasti', 'saste', 'low fees', 'low fee', 'kam fees', 'affordable', 'lowest', 'sabse sasta', 'sabse kam', 'सस्ता', 'सस्ती', 'कम फीस', 'सबसे सस्ता'];
  var PROFANITY = ['chutiya', 'bhosdi', 'madarchod', 'behenchod', 'fuck', 'bitch', 'bastard', 'gandu', 'harami', 'kutta', 'kutte', 'saala', 'sala kamina', 'idiot', 'stupid bot'];

  /* ---------------- course references ---------------- */
  var NAME_STOP = ['and', 'the', 'for', 'with', 'pro', 'after', 'course', 'professional', 'certificate', 'essentials', 'mastery', 'program', 'programme', 'foundations', 'fundamentals', 'specialist', 'complete', 'advanced', 'beginners', 'beginner', 'masterclass', 'skills', 'skill', 'nova'];
  var uniqCache = null;
  function uniqueNameTokens(index, withKids) {
    var ck = index.v + (withKids ? ':all' : ':adult');
    if (uniqCache && uniqCache.v === ck) return uniqCache.set;
    var count = {};
    var COMMON = ['research', 'analysis', 'commercial', 'business', 'content', 'creative', 'learning', 'training', 'practical', 'everyday', 'career', 'growth', 'image', 'brands', 'creators', 'conversation', 'applications', 'strategy', 'management', 'operations', 'development', 'production', 'marketing', 'design', 'video', 'editing', 'digital', 'social', 'media', 'online', 'office', 'basic', 'advanced', 'junior', 'young', 'future', 'work', 'home', 'data', 'tools', 'systems', 'studio', 'ready', 'print', 'artwork', 'placement', 'readiness', 'professional', 'certificate', 'certification', 'course', 'fundamentals', 'mastery', 'essentials', 'complete', 'basics', 'launch', 'interview', 'resume', 'freelancing', 'business', 'english', 'spoken'];
    index.courses.forEach(function (c) { if (!withKids && c.kids) return; var seen = {}; folded(c.n).concat(folded(c.s || '')).forEach(function (t) { if (t.length > 4 && NAME_STOP.indexOf(t) === -1 && COMMON.indexOf(t) === -1 && !seen[t]) { seen[t] = true; count[t] = (count[t] || 0) + 1; } }); });
    var set = {}; Object.keys(count).forEach(function (t) { if (count[t] === 1) set[t] = true; });
    uniqCache = { v: ck, set: set }; return set;
  }
  // 05J.05: everyday words must not become tool references by prefix ("long term" → Terminal → Git & GitHub)
  var TOOL_PREFIX_STOP = ['term', 'terms', 'long', 'time', 'work', 'home', 'online', 'class', 'course', 'learn', 'study', 'about', 'which', 'where', 'there', 'their', 'would', 'could', 'should', 'after', 'before', 'photo', 'video', 'audio', 'power', 'point', 'light', 'cloud', 'drive', 'sheet', 'sheets', 'pages', 'notes', 'teams', 'meet', 'forms'];
  function courseRefs(toks, index, lexicon, preferIds) {
    if (!index || !index.courses) return [];
    preferIds = preferIds || [];
    var set = {}; toks.forEach(function (t) { set[t] = true; });
    var kidsCue = !!(set.kids || set.kid || set.children || set.child || set.bachon || set.bacchon || set.bachche || set.bache || set.bacha || set.beta || set.beti || set.son || set.daughter || set.school);
    var uniq = uniqueNameTokens(index, kidsCue);
    var joined = ' ' + toks.join(' ') + ' ';
    var refs = [];
    index.courses.forEach(function (c) {
      var nameToks = folded(c.n).filter(function (t) { return t.length > 2 && NAME_STOP.indexOf(t) === -1; });
      var simpleToks = folded(c.s || '').filter(function (t) { return t.length > 2 && NAME_STOP.indexOf(t) === -1; });
      var idToks = String(c.id).split('-').map(fold).filter(function (t) { return t.length > 2 && NAME_STOP.indexOf(t) === -1; });
      var hit = 0, total = Math.max(1, Math.min(nameToks.length, 4));
      nameToks.forEach(function (t) { if (set[t]) hit++; });
      var simpleHit = 0; simpleToks.forEach(function (t) { if (set[t]) simpleHit++; });
      var idHit = 0; idToks.forEach(function (t) { if (set[t]) idHit++; });
      var exact = joined.indexOf(' ' + folded(c.n).join(' ') + ' ') !== -1 || (c.s && joined.indexOf(' ' + folded(c.s).join(' ') + ' ') !== -1) || joined.indexOf(' ' + idToks.join(' ') + ' ') !== -1;
      var toolHit = (c.tools || []).some(function (tool) { var tt = folded(tool).filter(function (t) { return t.length > 2 && ['adobe', 'microsoft', 'google', 'studio', 'manager', 'business', 'suite', 'search', 'workspace', 'documents'].indexOf(t) === -1; }); return tt.length && tt.every(function (t) { return set[t] || (t.length >= 6 && toks.some(function (u) { return u.length >= 4 && TOOL_PREFIX_STOP.indexOf(u) === -1 && (t.indexOf(u) === 0 || u.indexOf(t) === 0); })); }); });
      var uniqHit = (kidsCue || !c.kids) && nameToks.concat(simpleToks).some(function (t) { return uniq[t] && (set[t] || (t.length >= 7 && toks.some(function (u) { return u.length >= 5 && t.indexOf(u) === 0; }))); }); // 'tally' → TallyPrime
      var score = exact ? 5 : (hit >= 2 || (hit >= 1 && hit >= total) || uniqHit ? 2 : 0) + (simpleHit >= 2 ? 1 : 0) + (idHit >= 2 ? 1 : 0); // a full name always outranks partial matches
      if (c.kids && !kidsCue) toolHit = false; // 'python' alone is not a reference to Python for Kids
      if (!score && toolHit && (hit >= 1 || simpleHit >= 1 || idHit >= 1)) score = 1.5;
      if (!score && toolHit) score = 1;
      var preferHit = preferIds.indexOf(c.id) !== -1 && folded(c.n).concat(folded(c.s || ''), String(c.id).split('-').map(fold)).some(function (t) { return t.length > 2 && ['and', 'the', 'for', 'with', 'course', 'pro'].indexOf(t) === -1 && set[t]; });
      if (preferHit) score = score >= 5 ? score + 1.5 : 2.75; // a course already on the table needs only one word of its name or id ("the mastery course"), but never outranks an exact name elsewhere
      if (score > 0) refs.push({ id: c.id, score: score, hits: hit + simpleHit + idHit + (toolHit ? 1 : 0) });
    });
    refs.sort(function (a, b) { return b.score - a.score || b.hits - a.hits || a.id.localeCompare(b.id); });
    // keep only confident references: an exact or 2-token match, or tool matches when nothing stronger exists
    var strong = refs.filter(function (r) { return r.score >= 2; });
    var mid = refs.filter(function (r) { return r.score >= 1.5; });
    return (strong.length ? strong : mid.length ? mid : refs.filter(function (r) { return r.score >= 1; })).slice(0, 3);
  }

  function create(kb) {
    kb = kb || {};
    var lexicon = (kb.lexicon || []).map(function (e) { return { e: e, terms: (e.terms || []).map(function (t) { return folded(t); }).filter(function (t) { return t.length; }) }; });
    var cities = (kb.cities || []).map(function (c) { return { c: c, toks: folded(c.city) }; });
    // Phase 05H.1 §09: "Main Chhattisgarh se hoon" is a location, not an out-of-scope message. States and union territories
    // (English, common spellings and Devanagari). A matched city wins; the state is kept only as a region note.
    var STATES = [['Andhra Pradesh', ['andhra pradesh', 'andhra', 'आंध्र प्रदेश']], ['Arunachal Pradesh', ['arunachal pradesh', 'arunachal', 'अरुणाचल प्रदेश']], ['Assam', ['assam', 'असम']], ['Bihar', ['bihar', 'बिहार']], ['Chhattisgarh', ['chhattisgarh', 'chattisgarh', 'chhatisgarh', 'chattisgad', 'छत्तीसगढ़', 'छत्तीसगढ']], ['Delhi', ['delhi', 'new delhi', 'dilli', 'दिल्ली', 'नई दिल्ली']], ['Goa', ['goa', 'गोवा']], ['Gujarat', ['gujarat', 'गुजरात']], ['Haryana', ['haryana', 'हरियाणा']], ['Himachal Pradesh', ['himachal pradesh', 'himachal', 'हिमाचल प्रदेश', 'हिमाचल']], ['Jammu & Kashmir', ['jammu and kashmir', 'jammu kashmir', 'kashmir', 'जम्मू कश्मीर', 'कश्मीर']], ['Jharkhand', ['jharkhand', 'झारखंड']], ['Karnataka', ['karnataka', 'कर्नाटक']], ['Kerala', ['kerala', 'केरल']], ['Ladakh', ['ladakh', 'लद्दाख']], ['Madhya Pradesh', ['madhya pradesh', 'मध्य प्रदेश']], ['Maharashtra', ['maharashtra', 'महाराष्ट्र']], ['Manipur', ['manipur', 'मणिपुर']], ['Meghalaya', ['meghalaya', 'मेघालय']], ['Mizoram', ['mizoram', 'मिज़ोरम']], ['Nagaland', ['nagaland', 'नागालैंड']], ['Odisha', ['odisha', 'orissa', 'ओडिशा', 'उड़ीसा']], ['Punjab', ['punjab', 'पंजाब']], ['Rajasthan', ['rajasthan', 'राजस्थान']], ['Sikkim', ['sikkim', 'सिक्किम']], ['Tamil Nadu', ['tamil nadu', 'tamilnadu', 'तमिलनाडु']], ['Telangana', ['telangana', 'तेलंगाना']], ['Tripura', ['tripura', 'त्रिपुरा']], ['Uttar Pradesh', ['uttar pradesh', 'उत्तर प्रदेश']], ['Uttarakhand', ['uttarakhand', 'uttaranchal', 'उत्तराखंड']], ['West Bengal', ['west bengal', 'bengal', 'पश्चिम बंगाल', 'बंगाल']], ['Chandigarh', ['chandigarh', 'चंडीगढ़']], ['Puducherry', ['puducherry', 'pondicherry', 'पुडुचेरी']]];

    function matchLexicon(toks) {
      var hits = [];
      lexicon.forEach(function (L) {
        L.terms.forEach(function (term) {
          outer: for (var i = 0; i + term.length <= toks.length; i++) {
            for (var j = 0; j < term.length; j++) if (toks[i + j] !== term[j]) continue outer;
            hits.push({ e: L.e, at: i, len: term.length, neg: negatedAt(toks, i, term.length) });
            break;
          }
        });
      });
      hits.sort(function (a, b) { return b.len - a.len || a.at - b.at; });
      return hits.filter(function (h, i) { return !hits.some(function (o, j) { return j < i && o.len > h.len && o.at <= h.at && o.at + o.len >= h.at + h.len; }); });
    }

    function parse(text, ctx) {
      ctx = ctx || {};
      var raw = String(text == null ? '' : text).slice(0, 1000);
      var rawToks = tokens(raw); var toks = rawToks.map(fold);
      var lang = detectLang(raw, toks);
      var ent = { interests: [] }; var negated = { interests: [], goals: [] }; var clarify = []; var intents = [];
      if (!toks.length) return { lang: lang, intent: 'empty', intents: ['empty'], entities: ent, courseRefs: [], negated: negated, clarify: clarify, tokens: toks };
      if (anyPhrase(toks, PROFANITY)) return { lang: lang, intent: 'abuse', intents: ['abuse'], entities: ent, courseRefs: [], negated: negated, clarify: clarify, tokens: toks };

      /* lexicon → goals / interests / flags */
      var hits = matchLexicon(toks).filter(function (h) { return !(h.len === 1 && PRONOUNS.indexOf(rawToks[h.at]) !== -1); }); var goalWeight = 0;
      var GOAL_ONLY = { job: 1, freelancing: 1, work_from_home: 1, online_earning: 1, after_12th: 1, after_10th: 1, graduation: 1, beginner: 1, upgrade_skills: 1, career_change: 1, homemaker: 1, low_fees: 1, free: 1, short_course: 1 };
      hits.forEach(function (h) {
        var e = h.e;
        if (h.neg) { (e.interests || []).forEach(function (i) { if (negated.interests.indexOf(i) === -1) negated.interests.push(i); }); (e.goals || []).forEach(function (g) { if (negated.goals.indexOf(g) === -1) negated.goals.push(g); }); if (e.coding === 'none') ent.coding = 'want'; if (e.mode === 'online') ent.mode = 'classroom'; if (e.mode === 'classroom') ent.mode = 'online'; return; }
        // explicit goal words (job, freelancing…) beat a topic's default goal, which beats a background's default goal
        var gw = e.id === 'upgrade_skills' ? 1.5 : GOAL_ONLY[e.id] ? 3 : (e.interests && e.interests.length ? 2 : 1); // "working professional" only implies upskilling when nothing more specific is said
        if (e.goals && e.goals.length && (!ent.goal || gw > goalWeight)) { ent.goal = e.goals[0]; goalWeight = gw; }
        if (!GOAL_ONLY[e.id]) (e.interests || []).slice(0, 1).forEach(function (i) { if (ent.interests.indexOf(i) === -1 && ent.interests.length < 3) ent.interests.push(i); });
        if (e.level && !ent.experience && !/^after_|^graduation$/.test(e.id)) ent.experience = Array.isArray(e.level) ? e.level[0] : e.level;
        if (e.coding === 'none') ent.coding = 'avoid';
        if (e.device === 'smartphone') ent.device = 'smartphone';
        if (e.mode) ent.mode = e.mode;
        if (e.duration) ent.learningPreference = 'short_course';
        if (e.kids) ent.forChild = true;
        if (e.audiences && e.audiences.length && !ent.audience && !/^after_/.test(e.id)) ent.audience = e.audiences[0];
      });
      var BARE = [['graphic_design', ['design', 'designing', 'designer', 'photoshop', 'canva', 'illustrator', 'logo', 'डिज़ाइन', 'डिजाइन', 'डिज़ाइनिंग']], ['video_editing', ['video', 'videos', 'editing', 'premiere', 'capcut', 'वीडियो', 'एडिटिंग']], ['ui_ux_design', ['ui', 'ux', 'ui ux', 'figma', 'app design']], ['programming', ['code', 'kod', 'कोडिंग', 'प्रोग्रामिंग']], ['office_administration', ['office work', 'computer course', 'basic computer', 'ms office', 'word', 'powerpoint', 'typing', 'ऑफ़िस', 'कंप्यूटर कोर्स', 'बेसिक कंप्यूटर']], ['communication', ['english', 'speaking', 'अंग्रेज़ी', 'इंग्लिश', 'बोलना']], ['kids_coding', ['scratch', 'robotics', 'स्क्रैच']]];
      BARE.forEach(function (b) {
        if (ent.interests.length) return;
        var pa = phraseAt(toks, b[1]); if (pa.at === -1 || negatedAt(toks, pa.at, folded(pa.phrase).length)) return;
        if (negated.interests.indexOf(b[0]) === -1) ent.interests.push(b[0]);
      });
      // 'AI automation', 'AI video editing': the AI part is an interest of its own, kept first
      var aiAt = phraseAt(toks, ['artificial intelligence', 'ai', 'a i', 'एआई']);
      if (aiAt.at !== -1 && !negatedAt(toks, aiAt.at, folded(aiAt.phrase).length) && ent.interests.indexOf('artificial_intelligence') === -1 && negated.interests.indexOf('artificial_intelligence') === -1) ent.interests.unshift('artificial_intelligence');
      ent.interests = ent.interests.filter(function (i) { return negated.interests.indexOf(i) === -1; }).slice(0, 3);

      /* fixed vocabularies (first phrase in list order wins; order is specific → generic) */
      Object.keys(V).forEach(function (slot) {
        for (var k = 0; k < V[slot].length; k++) {
          var pa = phraseAt(toks, V[slot][k][1]);
          if (pa.at === -1) continue;
          var len = folded(pa.phrase).length;
          var neg = negatedAt(toks, pa.at, len);
          if (slot === 'device') {
            if (neg && (V[slot][k][0] === 'laptop' || V[slot][k][0] === 'desktop')) { ent.device = 'smartphone'; break; }
            if (neg) continue;
            if (ent.device === 'smartphone' && V[slot][k][0] === 'laptop' && anyPhrase(toks, ['no laptop', 'laptop nahi', 'laptop nhi', 'bina laptop', 'without laptop', 'लैपटॉप नहीं'])) break;
          } else if (neg) continue;
          if (slot === 'audience' && V[slot][k][0] === 'child') { ent.forChild = true; if (!ent.audience) ent.audience = 'child'; break; }
          ent[slot] = V[slot][k][0]; break;
        }
      });
      // Ages (05G §14, review P1-04/P1-08/P2-01/02/06/07). Three distinct signals, mirrored by lib/ai/minor.mjs on the server:
      //   selfAge   — the learner's own age ("I am 17", "मेरी उम्र 15 है", "i am sixteen"); never marks a child pathway
      //   childAge  — another person's age ("my son is 12", "6 year old daughter", "my brother is 13"); sets forChild ≤ 16
      //   minorCue  — "class 10", "school student", "I am a minor" → local guidance only, no external processing
      var ageSig = ageSignals(raw);
      if (ageSig.selfAge) ent.selfAge = ageSig.selfAge;
      if (ageSig.minorCue) ent.minorCue = true;
      if (ageSig.forSelf) ent.forSelf = true;
      if (!ent.forChild && !ent.selfAge && ageSig.anyAge && ageSig.anyAge <= 16) { ent.forChild = true; ent.childAge = ageSig.anyAge; }
      else if (!ent.forChild && !ent.selfAge && ageSig.anyAge && ageSig.anyAge <= 19) { if (ageSig.relative) ent.childAge = ageSig.anyAge; else ent.selfAge = ageSig.anyAge; } // "17 years old" alone is the learner
      if (ent.forChild) {
        var nraw = normalise(raw);
        var ageM = /\b(\d{1,2})\s*(saal|sal|years?|yrs|yr|varsh|साल|वर्ष|year old|years old)\b/.exec(nraw) || /\b(?:age|umar|उम्र)\s*(?:is|hai|of)?\s*(\d{1,2})\b/.exec(nraw) || /\b(?:is|hai|he is|she is|he's|she's|turned|turning|ka|ki)\s*(\d{1,2})\b(?!\s*(th|vi|vin|class|pass|k|hazar|lakh|%))/.exec(nraw);
        if (ageM) { var age = parseInt(ageM[1], 10); if (age >= 3 && age <= 19) ent.childAge = age; }
        if (!ent.childAge && ageSig.anyAge && ageSig.anyAge <= 19) ent.childAge = ageSig.anyAge; // Devanagari forms ("12 साल का") where \b does not apply
        if (!ent.audience) ent.audience = 'child';
      }
      // review B P1-02: only an explicit goal word (job, freelancing, career change…) may later REPLACE a stated goal; a topic's default goal only fills an empty one
      if (ent.goal) ent.goalExplicit = goalWeight >= 3;
      var bestTime = null, bestLen = 0; TIME.forEach(function (band) { band[1].forEach(function (ph) { var L = folded(ph).length; if (L > bestLen && findPhrase(toks, ph) !== -1) { bestLen = L; bestTime = band[0]; } }); }); if (bestTime) ent.time = bestTime;
      if (anyPhrase(toks, UNDECIDED)) ent.undecided = true;
      if (anyPhrase(toks, ABOVE_BUDGET)) ent.includeAboveBudget = true;
      if (anyPhrase(toks, CHEAP)) ent.wantsCheap = true;
      cities.forEach(function (c) { if (!ent.city && c.toks.length && findPhrase(toks, c.c.city) !== -1) ent.city = c.c; });
      if (!ent.city) STATES.forEach(function (s) { if (!ent.state && anyPhrase(toks, s[1])) ent.state = s[0]; });
      // 05J.06: a town we do not list is still a location statement, never an out-of-scope message
      if (!ent.city && !ent.state) { var pm = /\b(?:i am from|i'm from|im from|main|mai|mein|hum)\s+([a-z][a-z]{2,})(?:\s+(?:se|me|mein)\s+(?:hu|hun|hoon|rehta|rehti|rahta|rahti)|\s+se\b)|\u092e\u0948\u0902\s+([\u0900-\u097F]{2,})\s+\u0938\u0947\s+\u0939\u0942\u0901|\bfrom\s+([a-z][a-z]{2,})\s*$/i.exec(normalise(raw)); var pw = pm && (pm[1] || pm[2] || pm[3]); if (pw && !matchLexicon(folded(pw)).length && PLACE_STOP.indexOf(fold(pw)) === -1) ent.placeText = pw; }

      /* budget */
      var amounts = parseAmounts(toks, raw);
      var expectBudget = ctx.expect === 'budget';
      var money = amounts.filter(function (a) { return a.cue || expectBudget; });
      var prefsSoFar = !!(ent.goal || ent.interests.length || ent.device || ent.mode || ent.undecided || ent.schedule || ent.experience || ent.forChild || ent.background || ent.audience);
      if (!money.length && prefsSoFar) money = amounts.filter(function (a) { return a.n >= 1000 && a.n <= 500000; });
      if (money.length) {
        var monthly = (!!anyPhrase(toks, MONTHLY) || money.some(function (m) { return m.monthly; })) && !anyPhrase(toks, TOTAL);
        var maxes = money.filter(function (m) { return m.op !== 'min'; }).map(function (m) { return m.n; });
        var mins = money.filter(function (m) { return m.op === 'min'; }).map(function (m) { return m.n; });
        ent.budget = { raw: money[0].n, period: monthly ? 'monthly' : 'total' };
        if (maxes.length) { ent.budget.max = Math.max.apply(null, maxes); if (maxes.length > 1) ent.budget.min = Math.min.apply(null, maxes); }
        if (mins.length) { ent.budget.min = Math.max.apply(null, mins); if (!maxes.length) clarify.push('budget_min_only'); }
        if (monthly) clarify.push('budget_period');
      }
      if (!ent.budget && anyPhrase(toks, ['no budget', 'budget nahi', 'koi budget nahi', 'budget issue nahi', 'budget no issue', 'any budget', 'flexible budget', 'budget flexible', 'budget is flexible', 'budget is not a problem', 'budget not a problem', 'budget no problem', 'no limit', 'koi limit nahi', 'jitna lage', 'budget is open', 'open budget', 'paise ki dikkat nahi', 'paise ki problem nahi', 'budget ki dikkat nahi', 'money is not an issue', 'money not an issue', 'paise ki dikkat nahi', 'बजट नहीं', 'कोई बजट नहीं', 'बजट की समस्या नहीं'])) ent.budget = { flexible: true };

      /* course references */
      var refs = courseRefs(toks, ctx.index, lexicon, ctx.preferIds);
      // "not excel": a referenced course whose every name word is negated is being ruled out, not asked about
      refs = refs.filter(function (r) { var c = ctx.index.courses.filter(function (x) { return x.id === r.id; })[0]; if (!c) return false; var words = {}; folded(c.n).concat(folded(c.s || ''), String(c.id).split('-').map(fold)).forEach(function (w) { if (w.length > 2 && NAME_STOP.indexOf(w) === -1) words[w] = true; }); var pos = []; toks.forEach(function (tk, i) { if (words[tk]) pos.push(i); }); return !pos.length || !pos.every(function (i) { return negatedAt(toks, i, 1); }); });
      if (negated.interests.length && ctx.index) refs = refs.filter(function (r) { var c = ctx.index.courses.filter(function (x) { return x.id === r.id; })[0]; var ints = (c && c.int) || []; var negHit = ints.some(function (i) { return negated.interests.indexOf(i) !== -1; }); var posHit = ints.some(function (i) { return ent.interests.indexOf(i) !== -1; }); return !(negHit && !posHit); });

      /* intents */
      var isCorrection = !!anyPhrase(toks, CORRECTION);
      for (var n = 0; n < INTENTS.length; n++) if (anyPhrase(toks, INTENTS[n][1])) intents.push(INTENTS[n][0]);
      // fee question vs budget statement: an amount with a cue is a statement unless the student asks "how much"
      var asksHowMuch = !!anyPhrase(toks, ['how much', 'kitna', 'kitni', 'kitne', 'kya hai', 'kya h', 'hai kya', 'hota hai', 'hoti hai', 'milega', 'milegi', 'कितना', 'कितनी', 'कितने', 'क्या है', 'है क्या', 'मिलेगा', 'मिलेगी']) || /\?\s*$/.test(raw) || /^(is|are|do|does|can|will|which|what|where|when|who|how|kya|kaun|kaunsa|konsa|kahan|kab|kaise)\b/.test(normalise(raw));
      if (ent.budget && ent.budget.max && intents.indexOf('fee_question') !== -1 && !asksHowMuch) intents.splice(intents.indexOf('fee_question'), 1);
      if (ent.budget && !ent.budget.flexible && intents.indexOf('scholarship_question') !== -1 && !asksHowMuch && !anyPhrase(toks, ['scholarship', 'discount', 'छूट', 'स्कॉलरशिप'])) intents.splice(intents.indexOf('scholarship_question'), 1);
      // "online" alone while giving preferences is a mode, not a question
      if (intents.indexOf('online_question') !== -1 && ent.mode === 'online' && !asksHowMuch && !anyPhrase(toks, ['recorded', 'recording', 'recordings', 'रिकॉर्डिंग', 'रिकॉर्डेड', 'live class', 'online hai', 'ऑनलाइन है'])) intents.splice(intents.indexOf('online_question'), 1);
      if (intents.indexOf('location_question') !== -1 && ent.mode === 'classroom' && !asksHowMuch && !anyPhrase(toks, ['where', 'kahan', 'kaha', 'address', 'near me', 'my city', 'mere shehar', 'कहाँ', 'कहां', 'पता', 'मेरे शहर'])) intents.splice(intents.indexOf('location_question'), 1);
      if (intents.indexOf('placement_question') !== -1 && ent.goal === 'get_job' && !ent.interests.length && !anyPhrase(toks, ['job chahiye', 'naukri chahiye', 'want a job', 'want job', 'need a job', 'need job', 'get a job', 'job ke liye', 'naukri ke liye', 'job karna', 'for a job', 'for job', 'नौकरी चाहिए', 'जॉब चाहिए', 'नौकरी के लिए'])) delete ent.goal;
      if (intents.indexOf('placement_question') !== -1 && ent.goal === 'get_job' && !asksHowMuch && !anyPhrase(toks, ['placement', 'guarantee', 'salary', 'package', 'milegi', 'milega', 'lagegi', 'dilwa', 'प्लेसमेंट', 'गारंटी', 'सैलरी', 'वेतन', 'मिलेगी'])) intents.splice(intents.indexOf('placement_question'), 1);
      // language preference stated while answering is not a language question
      var langQ = !!anyPhrase(toks, ['padhate', 'padhaya', 'padhaoge', 'padhai hoti', 'taught', 'teach', 'teaching', 'conducted', 'language is', 'teaching language', 'language of teaching', 'medium', 'kis bhasha', 'kis language', 'hoti hai', 'hota hai', 'ya english', 'ya hindi', 'or english', 'or hindi', 'पढ़ाते', 'पढ़ाया', 'माध्यम', 'किस भाषा', 'या अंग्रेज़ी', 'या हिंदी']);
      if (intents.indexOf('language_question') !== -1 && ent.language && !asksHowMuch && !langQ) intents.splice(intents.indexOf('language_question'), 1);
      if (ent.language && !langQ && (toks.length <= 6 || anyPhrase(toks, ['explain', 'batao', 'bolo', 'baat', 'samjhao', 'switch', 'please', 'reply', 'answer', 'बताओ', 'बोलो', 'समझाओ', 'जवाब']))) intents.unshift('switch_language');
      else if (ent.language && !langQ && anyPhrase(toks, ['hindi me batao', 'hindi me bolo', 'hindi me baat', 'hindi me samjhao', 'in hindi please', 'switch to hindi', 'hindi me', 'hindi mein', 'english me baat', 'english me bolo', 'switch to english', 'in english please', 'हिंदी में बताओ', 'हिंदी में बात', 'हिंदी में समझाओ', 'अंग्रेज़ी में', 'इंग्लिश में'])) intents.unshift('switch_language');
      // a question intent inside a plain preference statement needs a question cue ("on my phone" is a device, not a question)
      var questionCue = asksHowMuch || /\?/.test(raw) || !!anyPhrase(toks, ['is there', 'do you', 'can i', 'could i', 'which', 'when', 'kab', 'kaise', 'kaha', 'kahan', 'where', 'what', 'how', 'possible', 'available', 'hota', 'hoti', 'chalega', 'chalegi', 'milega', 'milegi', 'jayega', 'jaayega', 'jayegi', 'kya', 'required', 'zaroori', 'jaruri', 'chahiye', 'need', 'batao', 'bataye', 'bataiye', 'tell me', 'padhate', 'padhaate', 'padhaoge', 'sikhate', 'sikhaate', 'ya', 'क्या', 'कब', 'कैसे', 'कहाँ', 'कहां', 'चलेगा', 'बताओ', 'बताइए', 'चाहिए', 'पढ़ाते', 'या']);
      if (!ent.coding && negated.interests.indexOf('programming') !== -1 && !ent.interests.length) ent.coding = 'avoid'; // "I do not want to code"
      var prefsNow = !!(ent.goal || ent.interests.length || ent.budget || ent.device || ent.mode || ent.schedule || ent.experience || ent.forChild || ent.undecided || ent.coding || ent.city || ent.state || ent.placeText);
      if (prefsNow && !questionCue) ['device_question', 'schedule_question', 'online_question', 'location_question', 'language_question', 'kids_question'].forEach(function (q) { var at = intents.indexOf(q); if (at !== -1) intents.splice(at, 1); });
      if (ent.forChild && (intents.indexOf('kids_question') === -1)) intents.push('kids_question');
      // "kya aap raipur me ho" asks where we are; "video editing pro kya hai" asks about that course
      if ((ent.city || ent.state) && intents.indexOf('location_question') === -1 && anyPhrase(toks, ['kya aap', 'aap ho', 'me ho', 'mein ho', 'are you in', 'are you based', 'you in', 'located in', 'do you have', 'hai kya', 'available in'])) intents.push('location_question');
      if (refs.length && !ent.budget && !ent.device && !ent.undecided && intents.indexOf('course_details') === -1 && anyPhrase(toks, ['kya hai', 'kya h', 'what is', 'kaisa hai', 'kaisa h', 'ke bare', 'ke baare', 'क्या है', 'कैसा है', 'के बारे'])) { intents.push('course_details'); var cdAt = intents.indexOf('course_discovery'); if (cdAt !== -1) intents.splice(cdAt, 1); }
      if (ent.undecided) intents.push('undecided');
      var hasPrefs = !!(ent.goal || ent.interests.length || ent.budget || ent.device || ent.mode || ent.experience || ent.background || ent.audience || ent.coding || ent.schedule || ent.time || ent.learningPreference || ent.forChild || ent.placeText || ent.city || ent.state);
      if (hasPrefs) intents.push('course_discovery');
      var detailIntent = ['roadmap', 'skill_gap', 'course_details', 'compare', 'fee_question', 'demo_request', 'device_question', 'placement_question', 'schedule_question'].some(function (i) { return intents.indexOf(i) !== -1; });
      if (hasPrefs && !detailIntent) refs = refs.filter(function (r) { return r.score >= 1.5; }); // tool-only matches are noise inside a preference statement
      if (refs.length && intents.indexOf('course_details') === -1 && !hasPrefs) intents.push('course_details');
      if (isCorrection && (hasPrefs || refs.length)) intents.unshift('correction');
      if (!intents.length) intents.push(refs.length ? 'course_details' : 'out_of_scope');

      /* pick the primary intent: the first in priority order below that is present */
      var PRIORITY = ['restart', 'switch_language', 'identity', 'counselling_question', 'human_handoff', 'correction', 'compare', 'demo_request', 'emi_question', 'refund_question', 'scholarship_question', 'free_course_question', 'internship_question', 'deadline_question', 'rating_question', 'govt_recognition', 'certificate_question', 'placement_question', 'trainer_question', 'language_question', 'schedule_question', 'location_question', 'online_question', 'device_question', 'roadmap', 'skill_gap', 'kids_question', 'fee_question', 'about_institute', 'undecided', 'course_details', 'course_discovery', 'thanks', 'greeting', 'affirm', 'deny', 'out_of_scope'];
      var intent = null;
      for (var p = 0; p < PRIORITY.length; p++) if (intents.indexOf(PRIORITY[p]) !== -1) { intent = PRIORITY[p]; break; }
      // a plain yes/no is only that when nothing else was said
      if ((intent === 'affirm' || intent === 'deny') && toks.length > 3 && hasPrefs) intent = 'course_discovery';
      if (ctx.expect && toks.length <= 4 && ((ctx.expect === 'device' && ent.device) || (ctx.expect === 'budget' && ent.budget) || (ctx.expect === 'goal' && ent.goal) || (ctx.expect === 'interest' && ent.interests.length)) && ['restart', 'human_handoff', 'switch_language'].indexOf(intent) === -1) intent = 'course_discovery';
      if (intent === 'thanks' && intents.indexOf('deny') !== -1 && /^(no|nahi|nhi|nope|नहीं)\b/.test(normalise(raw))) intent = 'deny';
      // a greeting with content is content
      if (intent === 'greeting' && (hasPrefs || refs.length)) intent = refs.length && !hasPrefs ? 'course_details' : 'course_discovery';
      // a bare "compare" without two courses still routes to compare (dialogue uses shortlist/last options)
      if (intent === 'kids_question' && hasPrefs && (ent.interests.length || ent.goal) && !asksHowMuch) intent = 'course_discovery';
      if (intent === 'course_details' && refs.length && anyPhrase(toks, ['fee', 'fees', 'price', 'फीस', 'कीमत', 'kitne ka'])) intent = 'fee_question';
      if (intent === 'course_details' && !refs.length) intent = hasPrefs ? 'course_discovery' : (ctx.lastCourseId ? 'course_details' : 'out_of_scope');
      // "which laptop do I need" asks about devices; it does not say the student owns one
      if (intent === 'device_question' && (ent.device === 'laptop' || ent.device === 'desktop') && !anyPhrase(toks, ['i have', 'mere paas', 'mere pass', 'hai mere', 'laptop hai', 'मेरे पास'])) delete ent.device;
      // review A P2-1 side note: "learn from scratch" / "zero se" is a level statement, not the Scratch programming tool for children
      if (/\b(from scratch|scratch se|zero se|scratch from)\b/.test(normalise(raw)) && !ent.forChild && !ent.childAge && !/\b(kid|kids|child|children|bachch|bacch|beta|beti|son|daughter)/.test(normalise(raw))) { ent.interests = ent.interests.filter(function (i) { return i !== 'kids_coding'; }); refs = refs.filter(function (r) { return r !== 'scratch-programming'; }); if (!ent.experience) ent.experience = 'complete_beginner'; }
      return { lang: lang, intent: intent, intents: intents, entities: ent, courseRefs: refs, negated: negated, clarify: clarify, tokens: toks, isQuestion: asksHowMuch };
    }
    return { parse: parse, normalise: normalise, fold: fold, tokens: folded, ageSignals: ageSignals };
  }

  return { create: create, normalise: normalise, fold: fold, parseAmounts: function (text) { return parseAmounts(folded(text), text); }, version: '2026.12.30-a' };
});
