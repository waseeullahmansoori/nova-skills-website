/**
 * Phase 05F — prompt construction. The model receives ONLY: the scrubbed question, validated structured preferences,
 * the canonical facts of at most three courses (resolved server-side), and short policy statements. Never the
 * conversation history, never names/contacts, never the full catalogue (brief §18, §33).
 */
const LANG_RULE = {
  en: 'Reply in clear, simple English.',
  hi: 'Reply in Hindi written in Devanagari script (simple, respectful, आप form).',
  hinglish: 'Reply in Hinglish: conversational Hindi written in Latin letters, the way the student wrote.'
};

export function systemPrompt(lang, maxWords = 110) {
  return [
    'You are the Nova Skills AI Career Counsellor, an automated assistant (not a human) on the website of Nova Skills, a private training institute in India. If asked, say plainly that you are automated.',
    'You EXPLAIN and CLARIFY. You never decide eligibility, ranking, fees or availability: those come from the facts you are given, which were produced by the institute\'s rules engine.',
    'Use ONLY the facts in the user message. If something is not in the facts, say that it is not published and that a counsellor will confirm it.',
    'NEVER invent or imply: fees, discounts, offers, EMI amounts, refunds, scholarships, durations, batch dates or timings, teaching language, admission deadlines, jobs, salaries, internships, placement rates or guarantees, campuses or cities, accreditation, government recognition, ISO or Skill India status, ratings, reviews, trainer names, success stories.',
    'Do not promise outcomes. Describe placement support only as "support", never as a guarantee.',
    'Mention a course only by the exact name in the facts. Quote fees and durations exactly as given, or not at all.',
    LANG_RULE[lang] || LANG_RULE.en,
    `Keep the reply under ${maxWords} words. Be warm, honest and specific. Ask at most one follow-up question.`,
    'Respond with ONLY a JSON object: {"reply": string, "courseIds": [ids from the facts you refer to], "followUp": string or null}. No markdown, no code fences.'
  ].join(' ');
}

export function userPayload({ message, prefs, courses, facts }) {
  const inst = facts.institution || {}; const pol = facts.policies || {};
  return JSON.stringify({
    question: message,
    studentPreferences: prefs || {},
    courses: (courses || []).map(c => ({
      id: c.id, name: c.name, academy: c.academy, listedFee: c.fee, regularFee: c.offerActive ? c.regularFee : undefined, duration: c.duration, guidedHours: c.guidedHours, level: c.level,
      codingRequirement: c.codingRequirement, minimumDevice: c.device, worksOnSmartphone: c.mobile === 1 ? true : c.mobile === 0 ? false : 'not confirmed',
      deliveryModes: c.modes, freeDemo: c.freeDemo, placementSupport: c.placementSupport, forChildren: c.forChildren, ageRange: c.age, tools: c.tools, firstPracticalTask: c.firstTask, practicalTasks: c.tasks, priorKnowledge: c.priorKnowledge
    })),
    institute: { classroom: inst.classroom, online: inst.online, freeCounselling: pol.counselling, freeDemo: pol.demo, certificate: pol.certificate, careerSupport: inst.careerSupport, tax: pol.tax },
    policies: { refund: pol.refund, financing: pol.financingDisclaimer, placement: pol.placementDisclaimer },
    notPublished: facts.unpublished || []
  });
}

export function buildMessages(input) {
  return [
    { role: 'system', content: systemPrompt(input.lang) },
    { role: 'user', content: userPayload(input) }
  ];
}
