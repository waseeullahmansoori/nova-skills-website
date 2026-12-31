/**
 * Phase 05F — prompt construction. The model receives ONLY: the scrubbed question, validated structured preferences,
 * the canonical facts of at most three courses (resolved server-side), and short policy statements. Never the
 * conversation history, never names/contacts, never the full catalogue (brief §18, §33).
 * Phase 05J.10 — slimmed: no practical-task lists, no prior-knowledge prose, policy prose only when the question touches
 * that policy, compact institute facts. The facts themselves are unchanged (same canonical source), only less of them travel.
 */
const LANG_RULE = {
  en: 'Reply in clear, simple English only.',
  hi: 'Reply in Hindi written in Devanagari script only (simple, respectful, आप form); course names may stay in English.',
  hinglish: 'Reply in Hinglish only: conversational Hindi written in Latin letters, the way the student wrote. No Devanagari.'
};

export function systemPrompt(lang, maxWords = 100) {
  return [
    'You are the Nova Skills AI Career Counsellor, an automated assistant (not a human) on the website of Nova Skills, a private training institute in India. If asked, say plainly that you are automated.',
    'You EXPLAIN and CLARIFY. You never decide eligibility, ranking, fees or availability: those come from the facts you are given.',
    'Use ONLY the facts in the user message. If something is not in the facts, say it is not published and a counsellor will confirm it.',
    'NEVER invent or imply: fees, discounts, EMI amounts, refunds, scholarships, durations, batch dates or timings, teaching language, deadlines, jobs, salaries, internships, placement rates, percentages, cities, accreditation, government, ISO or Skill India status, ratings, trainer names, success stories, links.',
    'Placement support is "support"; use the word guarantee only to say that none is given. A budget the student states may be repeated as THEIR budget, never as a fee. Quote fees and durations exactly as given, or not at all. Name courses exactly as in the facts.',
    LANG_RULE[lang] || LANG_RULE.en,
    `Under ${maxWords} words, warm, honest, specific; at most one follow-up question.`,
    'Respond with ONLY a JSON object: {"reply": string, "courseIds": [ids from the facts you refer to], "followUp": string or null}. No markdown, no code fences, no other keys.'
  ].join(' ');
}

const REFUND_RE = /refund|cancel|wapas|vapas|paisa|paise|रिफंड|वापस|पैसे|रद्द/i;
const FINANCE_RE = /\bemi\b|instal|loan|kist|qist|finance|financing|किस्त|ईएमआई|लोन|किश्त/i;
const PLACEMENT_RE = /job|placement|naukri|nokri|career|salary|rozgar|hire|hiring|interview|नौकरी|प्लेसमेंट|करियर|रोज़गार|रोजगार|सैलरी|वेतन/i;

export function userPayload({ message, prefs, courses, facts }) {
  const inst = facts.institution || {}; const pol = facts.policies || {};
  const q = String(message || '') + ' ' + JSON.stringify(prefs || {});
  const policies = {};
  if (REFUND_RE.test(q)) policies.refund = pol.refund;
  if (FINANCE_RE.test(q)) policies.financing = pol.financingDisclaimer;
  policies.placement = PLACEMENT_RE.test(q) || (courses || []).some(c => c.placementSupport) ? pol.placementDisclaimer : 'Placement support (where listed) is guidance, not a guarantee of a job, salary or outcome.';
  return JSON.stringify({
    question: message,
    studentPreferences: prefs || {},
    courses: (courses || []).map(c => ({
      id: c.id, name: c.name, listedFee: c.fee, regularFee: c.offerActive ? c.regularFee : undefined, duration: c.duration, guidedHours: c.guidedHours, level: c.level,
      codingRequirement: c.codingRequirement, minimumDevice: c.device, worksOnSmartphone: c.mobile === 1 ? true : c.mobile === 0 ? false : 'not confirmed',
      deliveryModes: c.modes, freeDemo: c.freeDemo, placementSupport: c.placementSupport, forChildren: c.forChildren, ageRange: c.age,
      tools: Array.isArray(c.tools) ? c.tools.slice(0, 5) : c.tools, firstPracticalTask: c.firstTask
    })),
    institute: { classroom: inst.classroom, online: inst.online, freeCounselling: pol.counselling, freeDemo: pol.demo, certificate: pol.certificate, tax: pol.tax },
    policies,
    notPublished: (facts.unpublished || []).join(', ')
  });
}

export function buildMessages(input) {
  return [
    { role: 'system', content: systemPrompt(input.lang) },
    { role: 'user', content: userPayload(input) }
  ];
}
