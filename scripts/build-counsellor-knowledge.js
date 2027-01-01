'use strict';
/**
 * Phase 05F — builds the Career Counsellor knowledge layer from approved data only.
 *
 *   js/counsellor-knowledge.js      browser copy (window.NS_COUNSELLOR_KB): institution facts, policy statements,
 *                                   bilingual FAQ answers, the phrase lexicon and label maps the counsellor needs
 *                                   to answer locally. Course facts are NOT duplicated here: the counsellor reads
 *                                   them from js/advisor-index.js, which is the deterministic engine's own index.
 *   functions/_counsellor_facts.js  server copy (ESM) used by the /api/counsellor Pages Function to resolve the
 *                                   course ids a conversation refers to into canonical facts, so nothing the
 *                                   browser sends about a course is ever trusted or forwarded to a provider.
 *
 * Sources (priority order from the Phase 05F brief §19): data/institutional-facts.json (publishable fields only),
 * js/advisor-index.js (canonical course data as compiled by generate-course-intelligence.js), data/refund-disclosure.json,
 * data/financing-options.json, data/placement-support.json, data/course-taxonomy.json, data/search-synonyms.json.
 * Output is deterministic (sorted keys, no timestamps) so `validate:reproducible` stays green.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const KB_ALGORITHM = '2026.12.30-a';

function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); }
function stable(value) {
  // JSON with sorted object keys (arrays keep order) — same idea as generate-course-intelligence.js
  const sort = v => Array.isArray(v) ? v.map(sort) : (v && typeof v === 'object') ? Object.keys(v).sort().reduce((o, k) => { o[k] = sort(v[k]); return o; }, {}) : v;
  return JSON.stringify(sort(value));
}
function loadAdvisorIndex() {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'advisor-index.js'), 'utf8');
  return JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
}

const facts = readJson('data/institutional-facts.json');
const refund = readJson('data/refund-disclosure.json');
const financing = readJson('data/financing-options.json');
const placement = readJson('data/placement-support.json');
const taxonomy = readJson('data/course-taxonomy.json');
const synonyms = readJson('data/search-synonyms.json');
const index = loadAdvisorIndex();
const locations = readJson('data/locations/locations.json');

if (!facts.delivery.online.publishable || !facts.delivery.classroom.statement) throw new Error('institutional-facts: delivery statements must be publishable');
if (facts.iso.publicClaimAllowed || facts.skillIndia.publicClaimAllowed) throw new Error('institutional-facts: ISO / Skill India claims are not approved for publication (brief §06) — refusing to build a knowledge file that could state them');

const courses = index.courses;
const demoCount = courses.filter(c => c.demo).length;
const placementCount = courses.filter(c => c.pl).length;
const classroomCount = courses.filter(c => (c.modes || []).some(m => /classroom|hybrid/.test(m))).length;
const mobileCount = courses.filter(c => c.mob === 1).length;
const kidsCount = courses.filter(c => c.kids).length;
const fees = courses.map(c => c.fee).filter(Boolean).sort((a, b) => a - b);
const hours = facts.contact.openingHours;
const hoursText = `${hours.days[0].slice(0, 3)}–${hours.days[hours.days.length - 1].slice(0, 3)} ${hours.opens}–${hours.closes}`;
const waDigits = facts.contact.whatsapp.replace(/\D/g, '');
const DAY_HI = { Monday: 'सोम', Tuesday: 'मंगल', Wednesday: 'बुध', Thursday: 'गुरु', Friday: 'शुक्र', Saturday: 'शनि', Sunday: 'रवि' };
const hoursHi = `${DAY_HI[hours.days[0]] || hours.days[0]}–${DAY_HI[hours.days[hours.days.length - 1]] || hours.days[hours.days.length - 1]} ${hours.opens}–${hours.closes}`;

/* ---------------- institution + policy statements (verbatim from approved data) ---------------- */
const institution = {
  name: facts.brand.name,
  students: facts.students.trained.sentence,                    // "More than 500 students trained."
  studentsDisplay: facts.students.trained.display,              // "500+"
  classroom: facts.delivery.classroom.statement,
  classroomCity: facts.delivery.classroom.city,
  classroomState: facts.delivery.classroom.state,
  classroomCities: facts.delivery.classroom.citiesSummary,
  classroomCitiesShort: facts.delivery.classroom.citiesShort,
  campuses: facts.delivery.campuses,
  online: facts.delivery.online.statement,
  onlineCity: facts.delivery.online.cityStatement,
  contact: { phone: facts.contact.phone, phoneTel: facts.contact.phone.replace(/[^+\d]/g, ''), whatsapp: waDigits, email: facts.contact.email, hours: hoursText, hoursHi: hoursHi },
  msme: { label: facts.msme.label, udyam: facts.msme.udyamRegistrationNumber, page: facts.msme.pageUrl },
  // These two are deliberately statements of what is NOT published (brief §06 / §31). The counsellor never claims them.
  iso: { claimAllowed: false },
  skillIndia: { claimAllowed: false },
  courseSelection: facts.courseSelection.clarification,
  careerSupport: facts.careerSupport.description,
  counts: { courses: courses.length, academies: Object.keys(index.academies).length, demo: demoCount, placement: placementCount, classroom: classroomCount, mobile: mobileCount, kids: kidsCount, feeMin: fees[0], feeMax: fees[fees.length - 1] }
};
const policies = {
  refund: refund.summary.short,
  refundUrl: '/refund-policy/',
  financingDisclaimer: financing.disclaimer,
  financingTiers: Object.keys(financing.policies).sort().map(k => ({ id: k, scope: financing.policies[k].durationScope, statement: financing.policies[k].statement })),
  placementDisclaimer: placement.legalDisclaimer.officialStatement,
  placementTiers: Object.keys(placement.tiers).sort().map(k => ({ id: k, name: placement.tiers[k].levelName, label: placement.tiers[k].sidebarInclude.replace(/^[^\w]+/, ''), courses: Array.isArray(placement.tiers[k].courseIds) ? placement.tiers[k].courseIds.length : Number(placement.tiers[k].totalCourses) || 0, placement: /placement assistance/i.test(placement.tiers[k].placementLevel || '') })),
  // per-course placement tier from the canonical placement framework (A = Placement Assistance & Interview Prep, B = Career Preparation & Portfolio Review); kids courses are described as a project showcase
  placementTierOf: Object.keys(placement.tiers).sort().reduce((o, k) => { const code = /tierA/.test(k) ? 'A' : /tierB/.test(k) ? 'B' : /tierD/.test(k) ? 'D' : null; if (code) (placement.tiers[k].courseIds || []).forEach(id => { o[id] = code; }); return o; }, {}),
  certificate: 'QR-Code Verifiable Nova Skills Completion Certificate',
  tax: 'Listed fees are shown as published; applicable taxes, if any, are confirmed before enrolment.',
  demo: '2-Day Free Demo',
  counselling: 'Free Career Counselling',
  guidance: 'Free Personalised Course Guidance'
};
// Facts that are NOT published anywhere (REQUIRES_BUSINESS_CONFIRMATION in data/course-intelligence.json) — the counsellor
// must say "not published, a counsellor confirms" instead of inventing them (brief §31).
const unpublished = ['batch_dates', 'batch_timings', 'language_of_instruction', 'recorded_sessions', 'trainer_names', 'exact_emi_terms', 'scholarships', 'gst_treatment', 'admission_deadlines', 'salary_figures', 'placement_rates', 'internships', 'live_client_projects'];

/* ---------------- bilingual FAQ (local answers; every number/wording comes from the objects above) ---------------- */
const faq = [
  { id: 'fees_general', intents: ['fee_question'], en: `Every course lists its current fee on its course page (₹${institution.counts.feeMin.toLocaleString('en-IN')} to ₹${institution.counts.feeMax.toLocaleString('en-IN')} across ${institution.counts.courses} courses). ${policies.tax} Tell me the course and I will show its listed fee.`, hi: `हर कोर्स की वर्तमान फीस उसके कोर्स पेज पर दी गई है (${institution.counts.courses} कोर्स, ₹${institution.counts.feeMin.toLocaleString('en-IN')} से ₹${institution.counts.feeMax.toLocaleString('en-IN')} तक)। सूचीबद्ध फीस वैसी ही दिखाई जाती है जैसी प्रकाशित है; लागू कर, यदि कोई हो, नामांकन से पहले पुष्टि किया जाता है। कोर्स बताइए, उसकी सूचीबद्ध फीस दिखा दी जाएगी।` },
  { id: 'emi', intents: ['emi_question'], en: `${policies.financingDisclaimer} In short: courses of 6 weeks or less are paid as a single fee; 2–4 month programmes may be eligible for a 2-stage instalment plan or bank credit-card EMI; 5–9 month programmes may be eligible for milestone plans or bank EMI through partners. Exact EMI terms are not published — a counsellor confirms them for your course.`, hi: `फाइनेंसिंग और EMI की उपलब्धता पेमेंट पार्टनर, बैंक की पात्रता और क्रेडिट जाँच पर निर्भर करती है। संक्षेप में: 6 सप्ताह या उससे छोटे कोर्स की फीस एक बार में दी जाती है; 2–4 महीने के प्रोग्राम 2 चरणों की किस्त योजना या बैंक क्रेडिट-कार्ड EMI के पात्र हो सकते हैं; 5–9 महीने के प्रोग्राम माइलस्टोन योजना या पार्टनर बैंक EMI के पात्र हो सकते हैं। सटीक EMI शर्तें प्रकाशित नहीं हैं — काउंसलर आपके कोर्स के लिए पुष्टि करते हैं।` },
  { id: 'refund', intents: ['refund_question'], en: `${policies.refund} Full policy: ${policies.refundUrl}`, hi: `नामांकन से पहले हमारी रिफंड और कैंसिलेशन नीति पढ़ें। सीट बुकिंग फीस (आम तौर पर कोर्स फीस का 10–15% या अधिकतम ₹1,000) वापस नहीं होती। बैच शुरू होने से 7+ दिन पहले कैंसिल करने पर 100% ट्यूशन रिफंड मिलता है, मामूली प्रशासनिक फीस घटाकर (₹1,000 या 10%, जो भी कम हो)। बैच शुरू होने के 7 दिनों के भीतर नामांकन पर 48 घंटे की कूलिंग-ऑफ अवधि लागू है: 90% रिफंड, केवल तभी जब पहली क्लास शुरू न हुई हो। क्लास शुरू होने, LMS एक्सेस होने या प्रमोशनल नामांकन पर फीस वापस नहीं होती। पूरी नीति: ${policies.refundUrl}` },
  { id: 'demo', intents: ['demo_request'], en: `The ${policies.demo} is available on ${institution.counts.demo} of our ${institution.counts.courses} courses. It is free and there is no obligation to enrol. Tell me the course and I will check whether it has a demo and open the request form for you.`, hi: `${institution.counts.courses} में से ${institution.counts.demo} कोर्स पर 2-दिन का फ्री डेमो उपलब्ध है। यह निःशुल्क है और नामांकन की कोई बाध्यता नहीं है। कोर्स बताइए — जाँच करके डेमो अनुरोध फ़ॉर्म खोला जा सकता है।` },
  { id: 'counselling', intents: ['counselling_question', 'counselling_request', 'human_handoff'], en: `Career counselling at Nova Skills is free. You can call ${institution.contact.phone} (${institution.contact.hours}), message us on WhatsApp, or request a call back. If you like, I can prepare a short summary of what we discussed for the counsellor — you edit it before anything is sent.`, hi: `Nova Skills में करियर काउंसलिंग निःशुल्क है। आप ${institution.contact.phone} पर कॉल कर सकते हैं (${institution.contact.hoursHi}), WhatsApp पर संदेश भेज सकते हैं, या कॉल बैक का अनुरोध कर सकते हैं। चाहें तो हमारी बातचीत का छोटा सारांश काउंसलर के लिए तैयार किया जा सकता है — भेजने से पहले आप उसे संपादित करते हैं।` },
  { id: 'classroom', intents: ['location_question'], en: `${institution.classroom} ${institution.online} ${institution.counts.classroom} courses are offered in the classroom; the rest are live online only.`, hi: `क्लासरूम ट्रेनिंग सिर्फ़ उत्तर प्रदेश के सिद्धार्थ नगर कैंपस में उपलब्ध है। लाइव ऑनलाइन ट्रेनिंग पूरे भारत में उपलब्ध है (कोर्स की उपलब्धता के अनुसार)। ${institution.counts.classroom} कोर्स क्लासरूम में भी हैं; बाकी सिर्फ़ लाइव ऑनलाइन हैं।` },
  { id: 'online', intents: ['online_question'], en: `${institution.online} Classes are delivered live online. Whether recordings are shared is not published — a counsellor confirms it for your course.`, hi: `लाइव ऑनलाइन ट्रेनिंग पूरे भारत में उपलब्ध है, कोर्स की उपलब्धता के अनुसार। क्लासें लाइव ऑनलाइन होती हैं। रिकॉर्डिंग मिलती है या नहीं, यह प्रकाशित नहीं है — काउंसलर आपके कोर्स के लिए पुष्टि करते हैं।` },
  { id: 'schedule', intents: ['schedule_question'], en: `Batch dates and class timings are not published on the website; counsellors confirm the next batch for each course. I can note your preferred time (weekday evenings / weekends) in the summary.`, hi: `बैच की तारीख़ें और क्लास का समय वेबसाइट पर प्रकाशित नहीं हैं; काउंसलर हर कोर्स के अगले बैच की पुष्टि करते हैं। आपकी पसंद (सप्ताह के दिन शाम / वीकेंड) सारांश में नोट की जा सकती है।` },
  { id: 'language', intents: ['language_question'], en: `The teaching language for each course is not published yet; a counsellor confirms it. Tell me your preferred language and I will note it in your summary.`, hi: `हर कोर्स की पढ़ाने की भाषा अभी प्रकाशित नहीं है; काउंसलर पुष्टि करते हैं। चाहें तो आपकी भाषा-पसंद सारांश में नोट की जा सकती है।` },
  { id: 'certificate', intents: ['certificate_question'], en: `On completion you receive a ${policies.certificate}. It is issued by Nova Skills; it is not a government or university certificate, and we do not claim external accreditation.`, hi: `कोर्स पूरा करने पर आपको QR-कोड से सत्यापित होने वाला Nova Skills Completion Certificate मिलता है। यह Nova Skills द्वारा जारी होता है; यह सरकारी या विश्वविद्यालय का प्रमाणपत्र नहीं है, और हम किसी बाहरी मान्यता का दावा नहीं करते।` },
  { id: 'govt', intents: ['govt_recognition'], en: `Nova Skills is a private training institute registered as an MSME (${institution.msme.udyam}; details at ${institution.msme.page}). We do not claim government approval or recognition of our courses, and we do not publish an ISO or Skill India claim. Certificates are Nova Skills completion certificates.`, hi: `Nova Skills एक निजी प्रशिक्षण संस्थान है जो MSME के रूप में पंजीकृत है (${institution.msme.udyam}; विवरण ${institution.msme.page} पर)। हम अपने कोर्स की सरकारी मान्यता का दावा नहीं करते, और ISO या Skill India का कोई दावा प्रकाशित नहीं करते। प्रमाणपत्र Nova Skills के कोर्स-पूर्णता प्रमाणपत्र हैं।` },
  { id: 'placement', intents: ['placement_question'], en: (() => { const tA = policies.placementTiers.filter(t => /tierA/.test(t.id))[0], tB = policies.placementTiers.filter(t => /tierB/.test(t.id))[0]; return `${institution.careerSupport} ${tA.courses} Career Programs include ${tA.label}; ${tB.courses} Professional Programs include ${tB.label}; other courses include practical portfolio and capstone support, and children's courses end with a project showcase. This is support, not a guarantee: we do not publish placement percentages or salary figures.`; })(), hi: (() => { const tA = policies.placementTiers.filter(t => /tierA/.test(t.id))[0], tB = policies.placementTiers.filter(t => /tierB/.test(t.id))[0]; return `योग्य कोर्स पर रिज़्यूमे और पोर्टफ़ोलियो मार्गदर्शन, मॉक इंटरव्यू और हायरिंग संपर्कों से परिचय मिलता है। नामांकन से नौकरी, सैलरी या रोज़गार की गारंटी नहीं होती। ${tA.courses} करियर प्रोग्राम में प्लेसमेंट सहायता और इंटरव्यू तैयारी शामिल है; ${tB.courses} प्रोफ़ेशनल प्रोग्राम में करियर तैयारी और पोर्टफ़ोलियो समीक्षा शामिल है; बाकी कोर्स में प्रैक्टिकल पोर्टफ़ोलियो और कैपस्टोन सहायता है, और बच्चों के कोर्स प्रोजेक्ट शोकेस के साथ पूरे होते हैं। यह सहायता है, गारंटी नहीं: हम प्लेसमेंट प्रतिशत या सैलरी के आँकड़े प्रकाशित नहीं करते।`; })() },
  { id: 'trainers', intents: ['trainer_question'], en: `Trainer names and profiles are not published per course. A counsellor can tell you who takes the next batch.`, hi: `हर कोर्स के ट्रेनर के नाम और प्रोफ़ाइल प्रकाशित नहीं हैं। काउंसलर बता सकते हैं कि अगला बैच कौन लेगा।` },
  { id: 'scholarship', intents: ['scholarship_question'], en: `We do not publish scholarships or special discounts beyond the listed and offer fees shown on each course page. If a fee is a concern, I can show lower-cost courses in the same area or you can discuss options with a counsellor.`, hi: `कोर्स पेज पर दिखाई गई सूचीबद्ध और ऑफ़र फीस के अलावा हम कोई छात्रवृत्ति या विशेष छूट प्रकाशित नहीं करते। फीस चिंता का विषय हो तो उसी क्षेत्र के कम फीस वाले कोर्स दिखाए जा सकते हैं, या आप काउंसलर से विकल्पों पर बात कर सकते हैं।` },
  { id: 'prereq', intents: ['prerequisite_question'], en: `Every course can be taken on its own; you choose independently. Each course page lists what you should know before starting; tell me the course you have in mind and I will check it.`, hi: `आप कोई भी कोर्स स्वतंत्र रूप से चुन सकते हैं। हर कोर्स पेज पर बताया गया है कि शुरू करने से पहले क्या आना चाहिए; जिस कोर्स के बारे में आप सोच रहे हैं, उसका नाम बताइए, उसकी जाँच यहीं हो जाएगी।` },
  { id: 'students', intents: ['about_institute'], en: `${institution.students} Nova Skills runs ${institution.counts.courses} courses across ${institution.counts.academies} academies, with live online classes across India and classroom training in ${institution.classroomCity}, ${institution.classroomState}.`, hi: `${institution.studentsDisplay} छात्र प्रशिक्षित। Nova Skills ${institution.counts.academies} अकादमियों में ${institution.counts.courses} कोर्स चलाता है — पूरे भारत में लाइव ऑनलाइन क्लासें और सिद्धार्थ नगर (उत्तर प्रदेश) में क्लासरूम ट्रेनिंग।` },
  { id: 'mobile', intents: ['device_question'], en: `${institution.counts.mobile} courses are confirmed to work on a smartphone alone; most others need a basic laptop or desktop, and a few need a higher-spec machine. Tell me your device and I will only suggest courses that fit it.`, hi: `${institution.counts.mobile} कोर्स सिर्फ़ स्मार्टफ़ोन पर किए जा सकते हैं; बाकी ज़्यादातर के लिए साधारण लैपटॉप या डेस्कटॉप चाहिए, और कुछ के लिए बेहतर मशीन। अपना डिवाइस बताइए, मैं सिर्फ़ उसी के अनुकूल कोर्स सुझाऊँगा/सुझाऊँगी।` },
  { id: 'kids', intents: ['kids_question'], en: `We have ${institution.counts.kids} courses designed for children (age ranges are listed on each course page). Tell me your child's age and interest and I will match them.`, hi: `बच्चों के लिए हमारे ${institution.counts.kids} कोर्स हैं (आयु सीमा हर कोर्स पेज पर दी गई है)। बच्चे की उम्र और रुचि बताइए, उसके अनुसार कोर्स दिखाए जाएँगे।` },
  { id: 'internship', intents: ['internship_question'], en: `Internship arrangements are not published for any course; a counsellor confirms what is currently available. Course pages describe the practical projects and portfolio work you complete during training.`, hi: `किसी भी कोर्स के लिए इंटर्नशिप की व्यवस्था प्रकाशित नहीं है; काउंसलर बताते हैं कि अभी क्या उपलब्ध है। कोर्स पेज पर ट्रेनिंग के दौरान किए जाने वाले प्रैक्टिकल प्रोजेक्ट और पोर्टफ़ोलियो कार्य बताए गए हैं।` },
  { id: 'deadline', intents: ['deadline_question'], en: `Admission deadlines and batch start dates are not published on the website; counsellors confirm the next batch for each course. You can request a call back or a free demo at any time.`, hi: `एडमिशन की अंतिम तिथि और बैच शुरू होने की तारीख़ें वेबसाइट पर प्रकाशित नहीं हैं; काउंसलर हर कोर्स के अगले बैच की पुष्टि करते हैं। आप कभी भी कॉल बैक या फ्री डेमो का अनुरोध कर सकते हैं।` },
  { id: 'rating', intents: ['rating_question'], en: `We do not publish star ratings or review scores; genuine student feedback appears on the website without scores. ${institution.students}`, hi: `हम स्टार रेटिंग या रिव्यू स्कोर प्रकाशित नहीं करते; छात्रों की वास्तविक प्रतिक्रिया वेबसाइट पर बिना स्कोर के दिखाई जाती है। ${institution.studentsDisplay} छात्र प्रशिक्षित।` },
  { id: 'free_course', intents: ['free_course_question'], en: `All ${institution.counts.courses} courses are paid; there is no free course. What is free: the ${policies.demo} on ${institution.counts.demo} eligible courses, ${policies.counselling} and ${policies.guidance}.`, hi: `सभी ${institution.counts.courses} कोर्स सशुल्क हैं; कोई फ्री कोर्स नहीं है। निःशुल्क क्या है: ${institution.counts.demo} योग्य कोर्स पर 2-दिन का फ्री डेमो, फ्री करियर काउंसलिंग और फ्री व्यक्तिगत कोर्स मार्गदर्शन।` }
];

/* ---------------- lexicon + labels ---------------- */
const lexicon = synonyms.entries.map(e => {
  const out = { id: e.id, terms: e.terms };
  ['goals', 'interests', 'level', 'coding', 'audiences', 'kids', 'device', 'duration', 'mode', 'exclusive', 'placement', 'sort', 'tools'].forEach(k => { if (e[k] !== undefined) out[k] = e[k]; });
  return out;
});
const labels = {
  goals: Object.keys(taxonomy.careerGoals).sort().reduce((o, k) => { o[k] = { en: taxonomy.careerGoals[k].en, hi: taxonomy.careerGoals[k].hi }; return o; }, {}),
  interests: Object.keys(taxonomy.interests).sort().reduce((o, k) => { o[k] = { en: taxonomy.interests[k].en, hi: taxonomy.interests[k].hi }; return o; }, {}),
  bands: taxonomy.budgetBands,
  academies: Object.keys(index.academies).sort().reduce((o, k) => { o[k] = index.academies[k].n; return o; }, {})
};

// 69 city pages are online service areas, not campuses (brief §06): the counsellor uses them only to recognise a city name
const cities = (Array.isArray(locations) ? locations : (locations.locations || [])).map(l => ({ city: l.city, slug: l.slug, state: l.state, route: l.route })).sort((a, b) => a.slug.localeCompare(b.slug));
const kb = { v: KB_ALGORITHM, data: index.data, indexVersion: index.v, institution, policies, unpublished, faq, lexicon, labels, cities, stopwords: synonyms.stopwords || [] };

const kbJs = `/* Generated by scripts/build-counsellor-knowledge.js — do not edit. Career Counsellor knowledge (algorithm ${KB_ALGORITHM}); facts from approved data only. */\n` +
  `window.NS_COUNSELLOR_KB=${stable(kb)};\n`;
fs.writeFileSync(path.join(ROOT, 'js', 'counsellor-knowledge.js'), kbJs, 'utf8');

/* ---------------- server facts (ESM for the Pages Function) ---------------- */
const serverCourses = {};
courses.forEach(c => {
  serverCourses[c.id] = { id: c.id, name: c.n, simpleName: c.s, academy: index.academies[c.a] ? index.academies[c.a].n : c.a, fee: c.fee, regularFee: c.reg, offerActive: !!c.off, duration: c.dur, weeks: c.w, guidedHours: c.h, level: c.lvl, learningType: c.lt, codingRequirement: c.cr, device: c.dev, mobile: c.mob, modes: c.modes, freeDemo: !!c.demo, placementSupport: !!c.pl, forChildren: !!c.kids, age: c.age, tools: c.tools, firstTask: c.first, tasks: c.tasks, priorKnowledge: c.req, prerequisites: c.pre, requiresExistingSkill: !!c.skill };
});
const serverFacts = { kbVersion: KB_ALGORITHM, dataVersion: index.data, institution, policies, unpublished, courses: serverCourses };
const factsJs = `/* Generated by scripts/build-counsellor-knowledge.js — do not edit. Canonical course + policy facts for functions/api/counsellor.js. */\n` +
  `export const COUNSELLOR_FACTS = ${stable(serverFacts)};\n`;
fs.writeFileSync(path.join(ROOT, 'functions', '_counsellor_facts.js'), factsJs, 'utf8');

console.log(`✅ Counsellor knowledge: js/counsellor-knowledge.js (${(kbJs.length / 1024).toFixed(0)} KB, ${faq.length} FAQ answers, ${lexicon.length} lexicon entries), functions/_counsellor_facts.js (${(factsJs.length / 1024).toFixed(0)} KB, ${courses.length} courses)`);
module.exports = { KB_ALGORITHM };
