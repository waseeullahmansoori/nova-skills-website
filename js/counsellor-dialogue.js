/* ============================================================
   Nova Skills Career Counsellor — dialogue manager (Phase 05F)
   UMD, dependency-free. Owns the conversation state, asks one question at a time, calls the deterministic
   Career Advisor engine for every recommendation / comparison / roadmap / skill-gap answer, answers policy and
   institute questions from the generated knowledge file, and prepares the student-approved handoff summary.

   Authority (brief §20): eligibility, budget, device, mode, prerequisites, ranking, fees and availability come
   ONLY from js/career-advisor-engine.js + js/advisor-index.js. Optional AI text (deps.explain) may add an
   explanation under a local answer; it never changes which courses are shown.

   create(deps) → { start, handle, reset, setLang, setConsent, getState, restore, summary, version }
     deps: { kb, index, engine, nlu, lang, context:{courseId, compareIds, city, page}, fetchDetail(id)→Promise,
             explain(payload)→Promise(result)|null, track(name, params), now() }
     handle(input) → Promise<Turn>; input is a string or a quick reply {label, set|send|action}
     Turn = { messages:[...], quickReplies:[...], state, events }
   Message types: text {text, ai?}, options {mode, options[], title}, discovery {clusters}, compare {rows},
                  roadmap {course, stages…}, skillgap {...}, faq {id,text}, nomatch {...}, handoff {summaryEn, summaryHi, …},
                  profile {fields}, actions {items}
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NovaCounsellorDialogue = factory();
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var VERSION = '2026.12.30-a';
  var MAX_HISTORY = 20;

  function inr(n) { n = Number(n); if (!isFinite(n)) return ''; var s = String(Math.round(n)); var last3 = s.slice(-3), rest = s.slice(0, -3); return (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last3; }
  function fmt(s, params) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return params && params[k] != null ? params[k] : ''; }); }
  function uniq(a) { var seen = {}; return (a || []).filter(function (x) { if (seen[x]) return false; seen[x] = true; return true; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------------- bilingual strings (en + hi; Hinglish users read en) ---------------- */
  var T = {
    en: {
      welcome: 'Hi! I am the {name}, an automated assistant. I can help you find a course that fits your goal, budget and device, compare courses, and explain fees, demos and refunds from Nova Skills\u2019 published information. What would you like to do?',
      welcomeCourse: 'Hi! You are looking at {course}. Ask me anything about it, or tell me your goal and budget and I will check whether it fits you.',
      welcomeCompare: 'Hi! You are comparing {n} courses. Tell me your goal, budget and device and I will help you decide.',
      welcomeZero: 'Hi! No course matched that search. Tell me in your own words what you want to learn, and I will look through all {total} courses.',
      welcomeCity: 'Hi! Live online classes are available in {city} (subject to course availability); classroom training is only at our Siddharth Nagar campus in Uttar Pradesh. Tell me what you want to learn and I will find online courses for you.',
      qr_find: 'Find a course for me', qr_undecided: 'I\u2019m not sure what to learn', qr_fees: 'Fees & EMI', qr_demo: 'Free demo', qr_talk: 'Talk to a counsellor', qr_compare: 'Compare courses', qr_hindi: '\u0939\u093f\u0902\u0926\u0940 \u092e\u0947\u0902', qr_english: 'English',
      askGoal: 'What is your main goal right now?', askInterest: 'What would you like to learn? You can name a skill (for example video editing, Excel, digital marketing) or say you are not sure.',
      askBudget: 'What is the most you can spend on the whole course? We compare it with the listed fee only.', askDevice: 'Which device will you learn on?', askExperience: 'How much experience do you have in this area?', askMode: 'How would you like to learn?',
      askChildAge: 'How old is your child?', askBudgetPeriod: 'Is \u20b9{n} the total for the course, or what you can pay per month?', askBudgetMax: 'Thanks. Up to how much can you spend on the whole course?',
      qr_total: '\u20b9{n} in total', qr_monthly: 'Per month \u2014 let me give a total', qr_notsure_budget: 'Not sure yet', qr_flexible: 'Budget is flexible',
      g_get_job: 'Get a job', g_start_freelancing: 'Start freelancing', g_work_from_home: 'Work from home', g_start_business: 'Start a business', g_grow_business: 'Grow my business', g_become_creator: 'Become a creator', g_creative_skills: 'Learn a creative skill', g_upgrade_skills: 'Upgrade my skills', g_learn_ai_automation: 'Learn AI & automation', g_workplace_productivity: 'Work faster at my job', g_change_career: 'Change career', g_explore_options: 'Explore options', g_learn_for_kids: 'A course for my child',
      d_smartphone: 'Smartphone only', d_laptop: 'Laptop / desktop', d_shared_computer: 'Shared computer', d_planning_to_buy: 'Planning to buy a laptop', d_tablet: 'Tablet', d_not_sure: 'Not sure',
      e_complete_beginner: 'Complete beginner', e_basic_knowledge: 'Basic knowledge', e_intermediate: 'Intermediate', e_experienced: 'Experienced', e_unsure: 'Not sure',
      m_online: 'Live online', m_classroom: 'Classroom (Siddharth Nagar)', m_either: 'Either',
      noted: 'Noted: {items}.', updated: 'Updated: {items}.', f_goal: 'goal {v}', f_interests: 'interest {v}', f_budget: 'budget up to \u20b9{v}', f_budget_flex: 'flexible budget', f_device: 'device {v}', f_experience: 'level {v}', f_mode: 'mode {v}', f_background: 'background {v}', f_schedule: 'schedule {v}', f_coding: 'coding: {v}', f_child: 'for your child (age {v})', f_age: 'age {v}', f_city: 'city {v}',
      c_avoid: 'prefer to avoid', c_open: 'a little is fine', c_want: 'want to learn',
      resultsIntro: 'Based on what you told me, here is what fits from our {total} courses. Listed fees and durations are from the course pages; anything not published is marked for a counsellor to confirm.',
      resultsNearest: 'No course matches everything exactly. These are the nearest options \u2014 each is shown with what does not match.',
      slot_BEST_FIT: 'Best fit', slot_LOWER_COST: 'Lower-cost alternative', slot_ALTERNATIVE: 'Advanced or different path', slot_NEAREST: 'Nearest option', slot_NEAREST_ALTERNATIVE: 'Another nearby option', slot_DISCOVERY: 'Starter course', slot_NEAR_MISS: 'Close, but one thing blocks it', slot_ABOVE_BUDGET: 'Above your budget',
      lb_STRONG_FIT: 'Strong fit', lb_SUITABLE_OPTION: 'Suitable option', lb_EXPLORE_OPTION: 'Worth exploring', lb_NEEDS_CONFIRMATION: 'Needs confirmation',
      fee: 'Listed fee', regular: 'regular', duration: 'Duration', device: 'Device', mobileOk: 'works on a smartphone', mobileNo: 'needs a computer', mobileUnknown: 'smartphone use not confirmed', noCoding: 'no coding', codingOptional: 'coding optional', codingLight: 'light coding', codingCore: 'coding is central', demoYes: 'free demo available', placementYes: 'placement support included', firstTask: 'First practical task: {v}',
      discoveryIntro: 'You said you are still deciding \u2014 that is fine. Within your budget and device, these learning areas each have a starter course. Pick one to explore, or tell me what you enjoy doing.',
      noMatch: 'No course meets every one of your current requirements, so I have not marked a best fit yet.', nm_budget: '{n} courses are blocked only by budget.', nm_device: '{n} courses need a computer.', nm_raise: 'Raising your budget to about \u20b9{target} would open {opens} more course(s).', nm_online: 'Switching to live online classes would open {opens} more.', nm_device_access: 'Access to a basic laptop (even shared) would open {opens} more.', nm_near: 'Closest options (one requirement blocks each):',
      blocked_budget: 'blocked by budget (\u20b9{fee})', blocked_device: 'needs a computer', blocked_location: 'classroom only (Siddharth Nagar)', blocked_coding: 'coding is central', blocked_existing_skill: 'needs an existing skill',
      why: 'Why this fits', keepInMind: 'Keep in mind', confirm: 'To confirm with a counsellor',
      r_GOAL_PRIMARY: 'matches your goal', r_GOAL_SECONDARY: 'supports your goal', r_INTEREST_PRIMARY: 'matches your interest', r_INTEREST_RELATED: 'related to your interest', r_WITHIN_BUDGET: 'within your budget', r_WORKS_ON_PHONE: 'works on your phone', r_DEVICE_ACCESS: 'runs on your device', r_NO_CODING_NEEDED: 'no coding needed', r_CODING_OPTIONAL: 'coding is optional', r_BEGINNER_FRIENDLY: 'beginner-friendly', r_LEVEL_OK: 'fits your level', r_PRACTICAL_TASKS: 'hands-on: {task}', r_TIME_FITS: 'fits your weekly time', r_DEPTH_MATCH: 'matches how deep you want to go', r_ONLINE_AVAILABLE: 'available live online', r_CLASSROOM_AVAILABLE: 'available in the classroom', r_EXPLORING: 'a good way to explore this area', r_GOAL_ONLY_PARTIAL: 'related to your goal, not to your stated interest',
      k_PRIOR_KNOWLEDGE: 'expected before you start: {text}', k_CODING_CORE: 'coding is a central part', k_CODING_GAP: 'you said you want to avoid coding; this course needs some', k_LEVEL_GAP: 'pitched above your stated level', k_STRETCH_LEVEL: 'a stretch for your level', k_TIME_HEAVY: 'needs more weekly hours than you have', k_TIME_TIGHT: 'tight on weekly hours', k_HIGH_SPEC_DEVICE: 'needs a higher-spec computer', k_MOBILE_UNKNOWN: 'smartphone use not confirmed', k_EXISTING_SKILL_NEEDED: 'designed for people who already have a skill to sell', k_AGE_RANGE_UNCONFIRMED: 'age range to confirm', k_START_WITH_FOUNDATION: 'consider the foundation course first',
      cf_schedule: 'class timings', cf_language: 'teaching language', cf_software: 'software access', cf_location: 'classroom attendance', cf_age: 'age suitability', cf_device: 'your device', cf_prerequisite: 'prerequisite', cf_existing_skill: 'your existing skill', cf_coding: 'coding comfort',
      unknownLine: 'Not published for this course: {items} \u2014 a counsellor confirms them.',
      compareIntro: 'Side by side, from the published facts:', compareNeedTwo: 'Tell me which two or three courses to compare \u2014 for example \u201ccompare Reels editing and Premiere Pro\u201d.', openCompare: 'Open full comparison',
      roadmapIntro: '{course} \u2014 {duration}, about {hours} guided hours ({weekly} h/week average). Built from the course\u2019s own modules; dates and weekly schedules are not published.', roadmapStage: 'Stage {n}: {title}', roadmapProjects: 'Portfolio work: {v}', roadmapNext: 'After this course: {v}', roadmapNotCovered: 'Not covered: {v}', roadmapCareers: 'Directions you could explore (learning outcomes, not job promises): {v}',
      skillIntro: 'Readiness check for {course}:', sg_ready: 'You are ready on: {items}.', sg_gaps: 'To prepare: {items}.', sg_prep: 'A gentler start would be: {items}.', sg_first: 'Your first practical task would be: {v}.', sg_LEVEL_OK: 'level', sg_NO_CODING_NEEDED: 'no coding needed', sg_CODING_OPTIONAL: 'coding optional', sg_DEVICE_ACCESS: 'device',
      courseFacts: '{course}: listed fee \u20b9{fee}{regular}, {duration}, {level}. {device}. {coding}. {demo}{placement}{tax}', regularFmt: ' (regular \u20b9{v}, offer price shown)', demoFmt: 'A 2-Day Free Demo is available. ', noDemoFmt: 'This course does not have a free demo; a counsellor can walk you through it. ', placementFmt: 'Placement support is included (support, not a guarantee). ', noPlacementFmt: 'Practical portfolio and capstone support is included. ',
      demoCourse: '{course} has a 2-Day Free Demo. I can open the request form with the course pre-filled \u2014 nothing is sent until you submit it.', demoNoCourse: '{course} does not have a free demo. You can book free counselling instead and ask for a walkthrough.', demoWhich: 'Which course would you like a demo for? Tell me the course, or pick from your results.',
      feeCourse: '{course}: listed fee \u20b9{fee}{regular}. {tax}', feeWhich: 'Which course\u2019s fee would you like? Tell me the course name.',
      placementCourse: '{course}: {v}', placementIncluded: 'placement support is included \u2014 resume and portfolio guidance, mock interviews and introductions to hiring connections. It is support, not a guarantee; we do not publish placement rates or salaries.', placementNot: 'this course does not include placement support; it includes practical portfolio and capstone support.',
      deviceCourse: '{course} needs: {min}. {mobile}.', dev_smartphone_ok: 'a smartphone is enough', dev_basic_computer: 'a basic laptop or desktop', dev_standard_computer: 'a standard laptop (about 8 GB RAM)', dev_performance_computer: 'a performance laptop or desktop', dev_workstation: 'a high-end workstation', dev_unknown: 'device requirement not published',
      scheduleCourse: '{course} runs {duration} (about {hours} guided hours). Batch dates and timings are not published; a counsellor confirms the next batch.',
      locationCity: 'We do not have a campus in {city}. Live online classes are available there (subject to course availability); classroom training is only at our Siddharth Nagar campus in Uttar Pradesh.',
      handoffIntro: 'Here is a summary you can send to a counsellor. Edit anything, then choose how to send it. Nothing is sent automatically.', handoffEmpty: 'Hi Nova Skills, I would like free career counselling to help me choose the right course.',
      s_goal: 'Goal', s_interests: 'Interests', s_budget: 'Budget', s_device: 'Device', s_mode: 'Preferred mode', s_level: 'Experience', s_background: 'Background', s_schedule: 'Preferred timing', s_city: 'City', s_options: 'Courses discussed', s_questions: 'My questions', s_child: 'For my child (age {v})', s_intent: 'I would like', s_intent_v: 'free career counselling', s_header: 'Hello Nova Skills, I used the Career Counsellor on your website.',
      restart: 'Cleared. We can start again whenever you like.', langSwitched: 'Okay, I will continue in English.', thanks: 'You are welcome! Ask me anything else, or talk to a counsellor when you are ready.', greeting: 'Hello! Tell me what you want to learn, or your goal and budget, and I will find courses for you.',
      outOfScope: 'I can help with Nova Skills courses, fees, demos, refunds and admissions. Could you tell me what you would like to learn, or ask about a course?', abuse: 'I am here to help with courses and admissions. Let me know what you would like to learn.',
      affirmNoContext: 'Great. What would you like to do next?', denyNoContext: 'No problem. Tell me if you want to look at other courses or ask something else.',
      aiNote: 'Written by AI and may contain mistakes. The course cards and policy answers come from Nova Skills\u2019 records.', aiUnavailable: '',
      more: 'More options', alsoAnswers: 'Also:', editAnswers: 'Change my answers', refine: 'Refine', viewCourse: 'View course', askCounsellor: 'Ask a counsellor', requestDemo: 'Request free demo', openWhatsApp: 'Open WhatsApp', callUs: 'Call {phone}', bookCounselling: 'Request a call back', compareThese: 'Compare these', roadmapFor: 'Roadmap', readiness: 'Am I ready?', showAbove: 'Show options above my budget',
      childNote: 'For children we only show courses designed for their age group.', selfMinorNote: 'Since you are under 18, please involve a parent or guardian; a counsellor will confirm which courses suit your age before enrolment.', monthlyNote: 'Listed fees are for the whole course; exact instalment terms are confirmed by a counsellor.',
      teenNote: 'Our children\u2019s courses are designed for ages 8\u201316, so for a {age}-year-old I look at the regular beginner courses instead.', youngNote: 'Our children\u2019s courses start at age 8 (ages 8\u201316). There is no course for a {age}-year-old yet; a counsellor can suggest when to start.',
      identity: 'I am an automated assistant on the Nova Skills website, not a person. My answers come from Nova Skills\u2019 published course data. A human counsellor is one tap away whenever you want one.',
      emptyInput: 'I could not read that. Type a question in English, Hindi or Hinglish, or pick an option below.',
      placementPrep: 'this course includes Career Preparation & Portfolio Review as its placement support \u2014 resume formatting review, portfolio assembly guidance, a mock domain interview and referral sharing for specialist openings. It is support, not a guarantee; we do not publish placement rates or salaries.', placementKids: 'this is a children\u2019s course: it ends with a project showcase and a completion certificate, and has no placement or employer forwarding.',
      placementPrepFmt: 'Career Preparation & Portfolio Review is included (support, not a guarantee). ', placementKidsFmt: 'Ends with a project showcase and a completion certificate (no placement). ', placementPrepChip: 'career preparation included', placementKidsChip: 'project showcase',
      deviceCourseShort: '{course} needs: {min}.'
    },
    hi: {
      welcome: '\u0928\u092e\u0938\u094d\u0924\u0947! \u092e\u0948\u0902 {name} \u0939\u0942\u0901, \u090f\u0915 \u0938\u094d\u0935\u091a\u093e\u0932\u093f\u0924 \u0938\u0939\u093e\u092f\u0915\u0964 \u0906\u092a\u0915\u0947 \u0932\u0915\u094d\u0937\u094d\u092f, \u092c\u091c\u091f \u0914\u0930 \u0921\u093f\u0935\u093e\u0907\u0938 \u0915\u0947 \u0905\u0928\u0941\u0938\u093e\u0930 \u0915\u094b\u0930\u094d\u0938 \u0916\u094b\u091c\u0928\u0947, \u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u0924\u0941\u0932\u0928\u093e \u0915\u0930\u0928\u0947 \u0914\u0930 \u092b\u0940\u0938, \u0921\u0947\u092e\u094b \u0935 \u0930\u093f\u092b\u0902\u0921 \u0938\u092e\u091d\u0928\u0947 \u092e\u0947\u0902 \u092e\u0941\u091d\u0938\u0947 \u092e\u0926\u0926 \u0932\u0947\u0902 \u2014 \u0938\u093f\u0930\u094d\u092b\u093c Nova Skills \u0915\u0940 \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u0938\u0947\u0964 \u0906\u092a \u0915\u094d\u092f\u093e \u0915\u0930\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947?',
      welcomeCourse: '\u0928\u092e\u0938\u094d\u0924\u0947! \u0906\u092a {course} \u0926\u0947\u0916 \u0930\u0939\u0947 \u0939\u0948\u0902\u0964 \u0907\u0938\u0915\u0947 \u092c\u093e\u0930\u0947 \u092e\u0947\u0902 \u0915\u0941\u091b \u092d\u0940 \u092a\u0942\u091b\u0947\u0902, \u092f\u093e \u0905\u092a\u0928\u093e \u0932\u0915\u094d\u0937\u094d\u092f \u0914\u0930 \u092c\u091c\u091f \u092c\u0924\u093e\u090f\u0901 \u2014 \u091c\u093e\u0901\u091a \u0939\u094b \u091c\u093e\u090f\u0917\u0940 \u0915\u093f \u092f\u0939 \u0906\u092a\u0915\u0947 \u0932\u093f\u090f \u0938\u0939\u0940 \u0939\u0948 \u092f\u093e \u0928\u0939\u0940\u0902\u0964',
      welcomeCompare: '\u0928\u092e\u0938\u094d\u0924\u0947! \u0906\u092a {n} \u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u0924\u0941\u0932\u0928\u093e \u0915\u0930 \u0930\u0939\u0947 \u0939\u0948\u0902\u0964 \u0905\u092a\u0928\u093e \u0932\u0915\u094d\u0937\u094d\u092f, \u092c\u091c\u091f \u0914\u0930 \u0921\u093f\u0935\u093e\u0907\u0938 \u092c\u0924\u093e\u090f\u0901, \u091a\u0941\u0928\u0928\u0947 \u092e\u0947\u0902 \u092e\u0926\u0926 \u092e\u093f\u0932\u0947\u0917\u0940\u0964',
      welcomeZero: '\u0928\u092e\u0938\u094d\u0924\u0947! \u0907\u0938 \u0916\u094b\u091c \u0938\u0947 \u0915\u094b\u0908 \u0915\u094b\u0930\u094d\u0938 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e\u0964 \u0905\u092a\u0928\u0947 \u0936\u092c\u094d\u0926\u094b\u0902 \u092e\u0947\u0902 \u092c\u0924\u093e\u0907\u090f \u0915\u093f \u0906\u092a \u0915\u094d\u092f\u093e \u0938\u0940\u0916\u0928\u093e \u091a\u093e\u0939\u0924\u0947 \u0939\u0948\u0902, \u0938\u092d\u0940 {total} \u0915\u094b\u0930\u094d\u0938 \u092e\u0947\u0902 \u0916\u094b\u091c \u0915\u0940 \u091c\u093e\u090f\u0917\u0940\u0964',
      welcomeCity: '\u0928\u092e\u0938\u094d\u0924\u0947! {city} \u092e\u0947\u0902 \u0932\u093e\u0907\u0935 \u0911\u0928\u0932\u093e\u0907\u0928 \u0915\u094d\u0932\u093e\u0938\u0947\u0902 \u0909\u092a\u0932\u092c\u094d\u0927 \u0939\u0948\u0902 (\u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u0909\u092a\u0932\u092c\u094d\u0927\u0924\u093e \u0915\u0947 \u0905\u0928\u0941\u0938\u093e\u0930); \u0915\u094d\u0932\u093e\u0938\u0930\u0942\u092e \u091f\u094d\u0930\u0947\u0928\u093f\u0902\u0917 \u0938\u093f\u0930\u094d\u092b\u093c \u0909\u0924\u094d\u0924\u0930 \u092a\u094d\u0930\u0926\u0947\u0936 \u0915\u0947 \u0938\u093f\u0926\u094d\u0927\u093e\u0930\u094d\u0925 \u0928\u0917\u0930 \u0915\u0948\u0902\u092a\u0938 \u092e\u0947\u0902 \u0939\u0948\u0964 \u092c\u0924\u093e\u0907\u090f \u0906\u092a \u0915\u094d\u092f\u093e \u0938\u0940\u0916\u0928\u093e \u091a\u093e\u0939\u0924\u0947 \u0939\u0948\u0902, \u0906\u092a\u0915\u0947 \u0932\u093f\u090f \u0911\u0928\u0932\u093e\u0907\u0928 \u0915\u094b\u0930\u094d\u0938 \u0916\u094b\u091c\u0947 \u091c\u093e\u090f\u0901\u0917\u0947\u0964',
      qr_find: '\u092e\u0947\u0930\u0947 \u0932\u093f\u090f \u0915\u094b\u0930\u094d\u0938 \u0916\u094b\u091c\u0947\u0902', qr_undecided: '\u092a\u0915\u094d\u0915\u093e \u0928\u0939\u0940\u0902 \u0915\u093f \u0915\u094d\u092f\u093e \u0938\u0940\u0916\u0942\u0901', qr_fees: '\u092b\u0940\u0938 \u0914\u0930 EMI', qr_demo: '\u092b\u094d\u0930\u0940 \u0921\u0947\u092e\u094b', qr_talk: '\u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0938\u0947 \u092c\u093e\u0924', qr_compare: '\u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u0924\u0941\u0932\u0928\u093e', qr_hindi: '\u0939\u093f\u0902\u0926\u0940 \u092e\u0947\u0902', qr_english: 'English',
      askGoal: '\u0905\u092d\u0940 \u0906\u092a\u0915\u093e \u092e\u0941\u0916\u094d\u092f \u0932\u0915\u094d\u0937\u094d\u092f \u0915\u094d\u092f\u093e \u0939\u0948?', askInterest: '\u0906\u092a \u0915\u094d\u092f\u093e \u0938\u0940\u0916\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947? \u0915\u094b\u0908 \u0938\u094d\u0915\u093f\u0932 \u092c\u0924\u093e\u0907\u090f (\u091c\u0948\u0938\u0947 \u0935\u0940\u0921\u093f\u092f\u094b \u090f\u0921\u093f\u091f\u093f\u0902\u0917, Excel, \u0921\u093f\u091c\u093f\u091f\u0932 \u092e\u093e\u0930\u094d\u0915\u0947\u091f\u093f\u0902\u0917) \u092f\u093e \u0915\u0939\u093f\u090f \u0915\u093f \u092a\u0915\u094d\u0915\u093e \u0928\u0939\u0940\u0902\u0964',
      askBudget: '\u092a\u0942\u0930\u0947 \u0915\u094b\u0930\u094d\u0938 \u092a\u0930 \u0906\u092a \u0905\u0927\u093f\u0915\u0924\u092e \u0915\u093f\u0924\u0928\u093e \u0916\u0930\u094d\u091a \u0915\u0930 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902? \u0939\u092e \u0907\u0938\u0947 \u0938\u093f\u0930\u094d\u092b\u093c \u0938\u0942\u091a\u0940\u092c\u0926\u094d\u0927 \u092b\u0940\u0938 \u0938\u0947 \u092e\u093f\u0932\u093e\u0924\u0947 \u0939\u0948\u0902\u0964', askDevice: '\u0906\u092a \u0915\u093f\u0938 \u0921\u093f\u0935\u093e\u0907\u0938 \u092a\u0930 \u0938\u0940\u0916\u0947\u0902\u0917\u0947?', askExperience: '\u0907\u0938 \u0915\u094d\u0937\u0947\u0924\u094d\u0930 \u092e\u0947\u0902 \u0906\u092a\u0915\u094b \u0915\u093f\u0924\u0928\u093e \u0905\u0928\u0941\u092d\u0935 \u0939\u0948?', askMode: '\u0906\u092a \u0915\u0948\u0938\u0947 \u0938\u0940\u0916\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947?',
      askChildAge: '\u0906\u092a\u0915\u0947 \u092c\u091a\u094d\u091a\u0947 \u0915\u0940 \u0909\u092e\u094d\u0930 \u0915\u093f\u0924\u0928\u0940 \u0939\u0948?', askBudgetPeriod: '\u20b9{n} \u092a\u0942\u0930\u0947 \u0915\u094b\u0930\u094d\u0938 \u0915\u0947 \u0932\u093f\u090f \u0939\u0948 \u092f\u093e \u0939\u0930 \u092e\u0939\u0940\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f?', askBudgetMax: '\u0927\u0928\u094d\u092f\u0935\u093e\u0926\u0964 \u092a\u0942\u0930\u0947 \u0915\u094b\u0930\u094d\u0938 \u092a\u0930 \u0906\u092a \u0905\u0927\u093f\u0915\u0924\u092e \u0915\u093f\u0924\u0928\u093e \u0916\u0930\u094d\u091a \u0915\u0930 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902?',
      qr_total: '\u0915\u0941\u0932 \u20b9{n}', qr_monthly: '\u0939\u0930 \u092e\u0939\u0940\u0928\u0947 \u0915\u093e \u0925\u093e \u2014 \u0915\u0941\u0932 \u092c\u091c\u091f \u092c\u0924\u093e\u090a\u0901', qr_notsure_budget: '\u0905\u092d\u0940 \u092a\u0915\u094d\u0915\u093e \u0928\u0939\u0940\u0902', qr_flexible: '\u092c\u091c\u091f \u0932\u091a\u0940\u0932\u093e \u0939\u0948',
      g_get_job: '\u0928\u094c\u0915\u0930\u0940 \u092a\u093e\u0928\u093e', g_start_freelancing: '\u092b\u094d\u0930\u0940\u0932\u093e\u0902\u0938\u093f\u0902\u0917 \u0936\u0941\u0930\u0942 \u0915\u0930\u0928\u093e', g_work_from_home: '\u0918\u0930 \u0938\u0947 \u0915\u093e\u092e', g_start_business: '\u092c\u093f\u091c\u093c\u0928\u0947\u0938 \u0936\u0941\u0930\u0942 \u0915\u0930\u0928\u093e', g_grow_business: '\u0905\u092a\u0928\u093e \u092c\u093f\u091c\u093c\u0928\u0947\u0938 \u092c\u0922\u093c\u093e\u0928\u093e', g_become_creator: '\u0915\u094d\u0930\u093f\u090f\u091f\u0930 \u092c\u0928\u0928\u093e', g_creative_skills: '\u0915\u094d\u0930\u093f\u090f\u091f\u093f\u0935 \u0938\u094d\u0915\u093f\u0932', g_upgrade_skills: '\u0938\u094d\u0915\u093f\u0932 \u0905\u092a\u0917\u094d\u0930\u0947\u0921', g_learn_ai_automation: 'AI \u0914\u0930 \u0911\u091f\u094b\u092e\u0947\u0936\u0928', g_workplace_productivity: '\u0911\u092b\u093c\u093f\u0938 \u0915\u093e \u0915\u093e\u092e \u0924\u0947\u091c\u093c', g_change_career: '\u0915\u0930\u093f\u092f\u0930 \u092c\u0926\u0932\u0928\u093e', g_explore_options: '\u0935\u093f\u0915\u0932\u094d\u092a \u0926\u0947\u0916\u0928\u093e', g_learn_for_kids: '\u092c\u091a\u094d\u091a\u0947 \u0915\u0947 \u0932\u093f\u090f \u0915\u094b\u0930\u094d\u0938',
      d_smartphone: '\u0938\u093f\u0930\u094d\u092b\u093c \u0938\u094d\u092e\u093e\u0930\u094d\u091f\u092b\u093c\u094b\u0928', d_laptop: '\u0932\u0948\u092a\u091f\u0949\u092a / \u0921\u0947\u0938\u094d\u0915\u091f\u0949\u092a', d_shared_computer: '\u0938\u093e\u091d\u093e \u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930', d_planning_to_buy: '\u0932\u0948\u092a\u091f\u0949\u092a \u0932\u0947\u0928\u0947 \u0935\u093e\u0932\u093e/\u0935\u093e\u0932\u0940 \u0939\u0942\u0901', d_tablet: '\u091f\u0948\u092c\u0932\u0947\u091f', d_not_sure: '\u092a\u0915\u094d\u0915\u093e \u0928\u0939\u0940\u0902',
      e_complete_beginner: '\u092c\u093f\u0932\u094d\u0915\u0941\u0932 \u0936\u0941\u0930\u0941\u0906\u0924\u0940', e_basic_knowledge: '\u092c\u0941\u0928\u093f\u092f\u093e\u0926\u0940 \u091c\u093e\u0928\u0915\u093e\u0930\u0940', e_intermediate: '\u092e\u0927\u094d\u092f\u092e', e_experienced: '\u0905\u0928\u0941\u092d\u0935\u0940', e_unsure: '\u092a\u0915\u094d\u0915\u093e \u0928\u0939\u0940\u0902',
      m_online: '\u0932\u093e\u0907\u0935 \u0911\u0928\u0932\u093e\u0907\u0928', m_classroom: '\u0915\u094d\u0932\u093e\u0938\u0930\u0942\u092e (\u0938\u093f\u0926\u094d\u0927\u093e\u0930\u094d\u0925 \u0928\u0917\u0930)', m_either: '\u0926\u094b\u0928\u094b\u0902 \u091a\u0932\u0947\u0902\u0917\u0947',
      noted: '\u0928\u094b\u091f \u0915\u093f\u092f\u093e: {items}\u0964', updated: '\u092c\u0926\u0932 \u0926\u093f\u092f\u093e: {items}\u0964', f_goal: '\u0932\u0915\u094d\u0937\u094d\u092f {v}', f_interests: '\u0930\u0941\u091a\u093f {v}', f_budget: '\u092c\u091c\u091f \u20b9{v} \u0924\u0915', f_budget_flex: '\u0932\u091a\u0940\u0932\u093e \u092c\u091c\u091f', f_device: '\u0921\u093f\u0935\u093e\u0907\u0938 {v}', f_experience: '\u0938\u094d\u0924\u0930 {v}', f_mode: '\u092e\u094b\u0921 {v}', f_background: '\u092a\u0943\u0937\u094d\u0920\u092d\u0942\u092e\u093f {v}', f_schedule: '\u0938\u092e\u092f {v}', f_coding: '\u0915\u094b\u0921\u093f\u0902\u0917: {v}', f_child: '\u0906\u092a\u0915\u0947 \u092c\u091a\u094d\u091a\u0947 \u0915\u0947 \u0932\u093f\u090f (\u0909\u092e\u094d\u0930 {v})', f_age: '\u0909\u092e\u094d\u0930 {v}', f_city: '\u0936\u0939\u0930 {v}',
      c_avoid: '\u0928\u0939\u0940\u0902 \u091a\u093e\u0939\u093f\u090f', c_open: '\u0925\u094b\u0921\u093c\u0940 \u0920\u0940\u0915 \u0939\u0948', c_want: '\u0938\u0940\u0916\u0928\u093e \u0939\u0948',
      resultsIntro: '\u0906\u092a\u0915\u0940 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u0915\u0947 \u0906\u0927\u093e\u0930 \u092a\u0930 \u0939\u092e\u093e\u0930\u0947 {total} \u0915\u094b\u0930\u094d\u0938 \u092e\u0947\u0902 \u0938\u0947 \u092f\u0947 \u0909\u092a\u092f\u0941\u0915\u094d\u0924 \u0939\u0948\u0902\u0964 \u092b\u0940\u0938 \u0914\u0930 \u0905\u0935\u0927\u093f \u0915\u094b\u0930\u094d\u0938 \u092a\u0947\u091c \u0938\u0947 \u0939\u0948\u0902; \u091c\u094b \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948 \u0909\u0938\u0947 \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0938\u0947 \u092a\u0941\u0937\u094d\u091f\u093f \u0915\u0947 \u0932\u093f\u090f \u091a\u093f\u0939\u094d\u0928\u093f\u0924 \u0915\u093f\u092f\u093e \u0917\u092f\u093e \u0939\u0948\u0964',
      resultsNearest: '\u0915\u094b\u0908 \u0915\u094b\u0930\u094d\u0938 \u0939\u0930 \u092c\u093e\u0924 \u092a\u0930 \u092a\u0942\u0930\u093e \u0928\u0939\u0940\u0902 \u0909\u0924\u0930\u0924\u093e\u0964 \u092f\u0947 \u0938\u092c\u0938\u0947 \u0928\u091c\u093c\u0926\u0940\u0915\u0940 \u0935\u093f\u0915\u0932\u094d\u092a \u0939\u0948\u0902 \u2014 \u0939\u0930 \u090f\u0915 \u0915\u0947 \u0938\u093e\u0925 \u092c\u0924\u093e\u092f\u093e \u0939\u0948 \u0915\u093f \u0915\u094d\u092f\u093e \u092e\u0947\u0932 \u0928\u0939\u0940\u0902 \u0916\u093e\u0924\u093e\u0964',
      slot_BEST_FIT: '\u0938\u092c\u0938\u0947 \u0909\u092a\u092f\u0941\u0915\u094d\u0924', slot_LOWER_COST: '\u0915\u092e \u092b\u0940\u0938 \u0935\u093e\u0932\u093e \u0935\u093f\u0915\u0932\u094d\u092a', slot_ALTERNATIVE: '\u090f\u0921\u0935\u093e\u0902\u0938\u094d\u0921 \u092f\u093e \u0905\u0932\u0917 \u0930\u093e\u0938\u094d\u0924\u093e', slot_NEAREST: '\u0938\u092c\u0938\u0947 \u0928\u091c\u093c\u0926\u0940\u0915\u0940 \u0935\u093f\u0915\u0932\u094d\u092a', slot_NEAREST_ALTERNATIVE: '\u090f\u0915 \u0914\u0930 \u0928\u091c\u093c\u0926\u0940\u0915\u0940 \u0935\u093f\u0915\u0932\u094d\u092a', slot_DISCOVERY: '\u0936\u0941\u0930\u0941\u0906\u0924\u0940 \u0915\u094b\u0930\u094d\u0938', slot_NEAR_MISS: '\u0915\u0930\u0940\u092c, \u092a\u0930 \u090f\u0915 \u092c\u093e\u0924 \u0930\u094b\u0915\u0924\u0940 \u0939\u0948', slot_ABOVE_BUDGET: '\u0906\u092a\u0915\u0947 \u092c\u091c\u091f \u0938\u0947 \u090a\u092a\u0930',
      lb_STRONG_FIT: '\u092c\u0939\u0941\u0924 \u0909\u092a\u092f\u0941\u0915\u094d\u0924', lb_SUITABLE_OPTION: '\u0909\u092a\u092f\u0941\u0915\u094d\u0924 \u0935\u093f\u0915\u0932\u094d\u092a', lb_EXPLORE_OPTION: '\u0926\u0947\u0916\u0928\u0947 \u092f\u094b\u0917\u094d\u092f', lb_NEEDS_CONFIRMATION: '\u092a\u0941\u0937\u094d\u091f\u093f \u091c\u093c\u0930\u0942\u0930\u0940',
      fee: '\u0938\u0942\u091a\u0940\u092c\u0926\u094d\u0927 \u092b\u0940\u0938', regular: '\u0928\u093f\u092f\u092e\u093f\u0924', duration: '\u0905\u0935\u0927\u093f', device: '\u0921\u093f\u0935\u093e\u0907\u0938', mobileOk: '\u0938\u094d\u092e\u093e\u0930\u094d\u091f\u092b\u093c\u094b\u0928 \u092a\u0930 \u091a\u0932\u0924\u093e \u0939\u0948', mobileNo: '\u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u091a\u093e\u0939\u093f\u090f', mobileUnknown: '\u0938\u094d\u092e\u093e\u0930\u094d\u091f\u092b\u093c\u094b\u0928 \u092a\u0930 \u092a\u0941\u0937\u094d\u091f\u093f \u0928\u0939\u0940\u0902', noCoding: '\u0915\u094b\u0921\u093f\u0902\u0917 \u0928\u0939\u0940\u0902', codingOptional: '\u0915\u094b\u0921\u093f\u0902\u0917 \u0935\u0948\u0915\u0932\u094d\u092a\u093f\u0915', codingLight: '\u0939\u0932\u094d\u0915\u0940 \u0915\u094b\u0921\u093f\u0902\u0917', codingCore: '\u0915\u094b\u0921\u093f\u0902\u0917 \u092e\u0941\u0916\u094d\u092f \u0939\u0948', demoYes: '\u092b\u094d\u0930\u0940 \u0921\u0947\u092e\u094b \u0909\u092a\u0932\u092c\u094d\u0927', placementYes: '\u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u0938\u0939\u093e\u092f\u0924\u093e \u0936\u093e\u092e\u093f\u0932', firstTask: '\u092a\u0939\u0932\u093e \u092a\u094d\u0930\u0948\u0915\u094d\u091f\u093f\u0915\u0932 \u0915\u093e\u092e: {v}',
      discoveryIntro: '\u0906\u092a\u0928\u0947 \u0915\u0939\u093e \u0915\u093f \u0905\u092d\u0940 \u0924\u092f \u0915\u0930 \u0930\u0939\u0947 \u0939\u0948\u0902 \u2014 \u0915\u094b\u0908 \u092c\u093e\u0924 \u0928\u0939\u0940\u0902\u0964 \u0906\u092a\u0915\u0947 \u092c\u091c\u091f \u0914\u0930 \u0921\u093f\u0935\u093e\u0907\u0938 \u092e\u0947\u0902 \u0907\u0928 \u0915\u094d\u0937\u0947\u0924\u094d\u0930\u094b\u0902 \u092e\u0947\u0902 \u0936\u0941\u0930\u0941\u0906\u0924\u0940 \u0915\u094b\u0930\u094d\u0938 \u0939\u0948\u0902\u0964 \u090f\u0915 \u091a\u0941\u0928\u0947\u0902, \u092f\u093e \u092c\u0924\u093e\u090f\u0901 \u0915\u093f \u0906\u092a\u0915\u094b \u0915\u094d\u092f\u093e \u0915\u0930\u0928\u093e \u0905\u091a\u094d\u091b\u093e \u0932\u0917\u0924\u093e \u0939\u0948\u0964',
      noMatch: '\u0915\u094b\u0908 \u0915\u094b\u0930\u094d\u0938 \u0906\u092a\u0915\u0940 \u0938\u092d\u0940 \u092e\u094c\u091c\u0942\u0926\u093e \u0936\u0930\u094d\u0924\u094b\u0902 \u092a\u0930 \u092a\u0942\u0930\u093e \u0928\u0939\u0940\u0902 \u0909\u0924\u0930\u0924\u093e, \u0907\u0938\u0932\u093f\u090f \u0905\u092d\u0940 \u0915\u094b\u0908 \u201c\u0938\u092c\u0938\u0947 \u0909\u092a\u092f\u0941\u0915\u094d\u0924\u201d \u0928\u0939\u0940\u0902 \u091a\u0941\u0928\u093e \u0917\u092f\u093e \u0939\u0948\u0964', nm_budget: '{n} \u0915\u094b\u0930\u094d\u0938 \u0938\u093f\u0930\u094d\u092b\u093c \u092c\u091c\u091f \u0915\u0940 \u0935\u091c\u0939 \u0938\u0947 \u0930\u0941\u0915\u0947 \u0939\u0948\u0902\u0964', nm_device: '{n} \u0915\u094b\u0930\u094d\u0938 \u0915\u0947 \u0932\u093f\u090f \u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u091a\u093e\u0939\u093f\u090f\u0964', nm_raise: '\u092c\u091c\u091f \u0932\u0917\u092d\u0917 \u20b9{target} \u0915\u0930\u0928\u0947 \u092a\u0930 {opens} \u0914\u0930 \u0915\u094b\u0930\u094d\u0938 \u0916\u0941\u0932\u0947\u0902\u0917\u0947\u0964', nm_online: '\u0932\u093e\u0907\u0935 \u0911\u0928\u0932\u093e\u0907\u0928 \u091a\u0941\u0928\u0928\u0947 \u092a\u0930 {opens} \u0914\u0930 \u0916\u0941\u0932\u0947\u0902\u0917\u0947\u0964', nm_device_access: '\u090f\u0915 \u0938\u093e\u0927\u093e\u0930\u0923 \u0932\u0948\u092a\u091f\u0949\u092a (\u0938\u093e\u091d\u093e \u092d\u0940 \u091a\u0932\u0947\u0917\u093e) \u0938\u0947 {opens} \u0914\u0930 \u0916\u0941\u0932\u0947\u0902\u0917\u0947\u0964', nm_near: '\u0938\u092c\u0938\u0947 \u0928\u091c\u093c\u0926\u0940\u0915\u0940 \u0935\u093f\u0915\u0932\u094d\u092a (\u0939\u0930 \u090f\u0915 \u0938\u093f\u0930\u094d\u092b\u093c \u090f\u0915 \u0936\u0930\u094d\u0924 \u0938\u0947 \u0930\u0941\u0915\u093e \u0939\u0948):',
      blocked_budget: '\u092c\u091c\u091f \u0938\u0947 \u0930\u0941\u0915\u093e (\u20b9{fee})', blocked_device: '\u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u091a\u093e\u0939\u093f\u090f', blocked_location: '\u0938\u093f\u0930\u094d\u092b\u093c \u0915\u094d\u0932\u093e\u0938\u0930\u0942\u092e (\u0938\u093f\u0926\u094d\u0927\u093e\u0930\u094d\u0925 \u0928\u0917\u0930)', blocked_coding: '\u0915\u094b\u0921\u093f\u0902\u0917 \u092e\u0941\u0916\u094d\u092f \u0939\u0948', blocked_existing_skill: '\u092a\u0939\u0932\u0947 \u0938\u0947 \u0938\u094d\u0915\u093f\u0932 \u091a\u093e\u0939\u093f\u090f',
      why: '\u0915\u094d\u092f\u094b\u0902 \u0909\u092a\u092f\u0941\u0915\u094d\u0924', keepInMind: '\u0927\u094d\u092f\u093e\u0928 \u0930\u0916\u0947\u0902', confirm: '\u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0938\u0947 \u092a\u0941\u0937\u094d\u091f\u093f \u0915\u0930\u0947\u0902',
      r_GOAL_PRIMARY: '\u0906\u092a\u0915\u0947 \u0932\u0915\u094d\u0937\u094d\u092f \u0938\u0947 \u092e\u0947\u0932', r_GOAL_SECONDARY: '\u0906\u092a\u0915\u0947 \u0932\u0915\u094d\u0937\u094d\u092f \u092e\u0947\u0902 \u0938\u0939\u093e\u092f\u0915', r_INTEREST_PRIMARY: '\u0906\u092a\u0915\u0940 \u0930\u0941\u091a\u093f \u0938\u0947 \u092e\u0947\u0932', r_INTEREST_RELATED: '\u0906\u092a\u0915\u0940 \u0930\u0941\u091a\u093f \u0938\u0947 \u091c\u0941\u0921\u093c\u093e', r_WITHIN_BUDGET: '\u0906\u092a\u0915\u0947 \u092c\u091c\u091f \u092e\u0947\u0902', r_WORKS_ON_PHONE: '\u0906\u092a\u0915\u0947 \u092b\u093c\u094b\u0928 \u092a\u0930 \u091a\u0932\u0924\u093e \u0939\u0948', r_DEVICE_ACCESS: '\u0906\u092a\u0915\u0947 \u0921\u093f\u0935\u093e\u0907\u0938 \u092a\u0930 \u091a\u0932\u0924\u093e \u0939\u0948', r_NO_CODING_NEEDED: '\u0915\u094b\u0921\u093f\u0902\u0917 \u0928\u0939\u0940\u0902 \u091a\u093e\u0939\u093f\u090f', r_CODING_OPTIONAL: '\u0915\u094b\u0921\u093f\u0902\u0917 \u0935\u0948\u0915\u0932\u094d\u092a\u093f\u0915', r_BEGINNER_FRIENDLY: '\u0936\u0941\u0930\u0941\u0906\u0924\u0940 \u0915\u0947 \u0932\u093f\u090f \u0920\u0940\u0915', r_LEVEL_OK: '\u0906\u092a\u0915\u0947 \u0938\u094d\u0924\u0930 \u0915\u0947 \u0905\u0928\u0941\u0938\u093e\u0930', r_PRACTICAL_TASKS: '\u092a\u094d\u0930\u0948\u0915\u094d\u091f\u093f\u0915\u0932: {task}', r_TIME_FITS: '\u0906\u092a\u0915\u0947 \u0938\u093e\u092a\u094d\u0924\u093e\u0939\u093f\u0915 \u0938\u092e\u092f \u092e\u0947\u0902', r_DEPTH_MATCH: '\u0906\u092a\u0915\u0940 \u0917\u0939\u0930\u093e\u0908 \u0915\u0940 \u092a\u0938\u0902\u0926 \u0938\u0947 \u092e\u0947\u0932', r_ONLINE_AVAILABLE: '\u0932\u093e\u0907\u0935 \u0911\u0928\u0932\u093e\u0907\u0928 \u0909\u092a\u0932\u092c\u094d\u0927', r_CLASSROOM_AVAILABLE: '\u0915\u094d\u0932\u093e\u0938\u0930\u0942\u092e \u092e\u0947\u0902 \u0909\u092a\u0932\u092c\u094d\u0927', r_EXPLORING: '\u0907\u0938 \u0915\u094d\u0937\u0947\u0924\u094d\u0930 \u0915\u094b \u091c\u093e\u0928\u0928\u0947 \u0915\u093e \u0905\u091a\u094d\u091b\u093e \u0924\u0930\u0940\u0915\u093e', r_GOAL_ONLY_PARTIAL: '\u0932\u0915\u094d\u0937\u094d\u092f \u0938\u0947 \u091c\u0941\u0921\u093c\u093e, \u092c\u0924\u093e\u0908 \u0917\u0908 \u0930\u0941\u091a\u093f \u0938\u0947 \u0928\u0939\u0940\u0902',
      k_PRIOR_KNOWLEDGE: '\u0936\u0941\u0930\u0942 \u0938\u0947 \u092a\u0939\u0932\u0947 \u0905\u092a\u0947\u0915\u094d\u0937\u093f\u0924: {text}', k_CODING_CORE: '\u0915\u094b\u0921\u093f\u0902\u0917 \u092e\u0941\u0916\u094d\u092f \u0939\u093f\u0938\u094d\u0938\u093e \u0939\u0948', k_CODING_GAP: '\u0906\u092a \u0915\u094b\u0921\u093f\u0902\u0917 \u0938\u0947 \u092c\u091a\u0928\u093e \u091a\u093e\u0939\u0924\u0947 \u0939\u0948\u0902; \u0907\u0938\u092e\u0947\u0902 \u0915\u0941\u091b \u0915\u094b\u0921\u093f\u0902\u0917 \u0939\u0948', k_LEVEL_GAP: '\u0906\u092a\u0915\u0947 \u092c\u0924\u093e\u090f \u0938\u094d\u0924\u0930 \u0938\u0947 \u090a\u092a\u0930', k_STRETCH_LEVEL: '\u0906\u092a\u0915\u0947 \u0938\u094d\u0924\u0930 \u0915\u0947 \u0932\u093f\u090f \u091a\u0941\u0928\u094c\u0924\u0940', k_TIME_HEAVY: '\u0906\u092a\u0915\u0947 \u0938\u093e\u092a\u094d\u0924\u093e\u0939\u093f\u0915 \u0938\u092e\u092f \u0938\u0947 \u091c\u093c\u094d\u092f\u093e\u0926\u093e \u091a\u093e\u0939\u093f\u090f', k_TIME_TIGHT: '\u0938\u093e\u092a\u094d\u0924\u093e\u0939\u093f\u0915 \u0938\u092e\u092f \u0915\u092e \u092a\u0921\u093c \u0938\u0915\u0924\u093e \u0939\u0948', k_HIGH_SPEC_DEVICE: '\u092c\u0947\u0939\u0924\u0930 \u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u091a\u093e\u0939\u093f\u090f', k_MOBILE_UNKNOWN: '\u0938\u094d\u092e\u093e\u0930\u094d\u091f\u092b\u093c\u094b\u0928 \u092a\u0930 \u092a\u0941\u0937\u094d\u091f\u093f \u0928\u0939\u0940\u0902', k_EXISTING_SKILL_NEEDED: '\u0909\u0928\u0915\u0947 \u0932\u093f\u090f \u091c\u093f\u0928\u0915\u0947 \u092a\u093e\u0938 \u092a\u0939\u0932\u0947 \u0938\u0947 \u0938\u094d\u0915\u093f\u0932 \u0939\u0948', k_AGE_RANGE_UNCONFIRMED: '\u0906\u092f\u0941 \u0938\u0940\u092e\u093e \u0915\u0940 \u092a\u0941\u0937\u094d\u091f\u093f \u091c\u093c\u0930\u0942\u0930\u0940', k_START_WITH_FOUNDATION: '\u092a\u0939\u0932\u0947 \u092b\u093c\u093e\u0909\u0902\u0921\u0947\u0936\u0928 \u0915\u094b\u0930\u094d\u0938 \u0926\u0947\u0916\u0947\u0902',
      cf_schedule: '\u0915\u094d\u0932\u093e\u0938 \u0915\u093e \u0938\u092e\u092f', cf_language: '\u092a\u0922\u093c\u093e\u0928\u0947 \u0915\u0940 \u092d\u093e\u0937\u093e', cf_software: '\u0938\u0949\u092b\u093c\u094d\u091f\u0935\u0947\u092f\u0930 \u0915\u0940 \u0909\u092a\u0932\u092c\u094d\u0927\u0924\u093e', cf_location: '\u0915\u094d\u0932\u093e\u0938\u0930\u0942\u092e \u0906\u0928\u093e', cf_age: '\u0906\u092f\u0941 \u0909\u092a\u092f\u0941\u0915\u094d\u0924\u0924\u093e', cf_device: '\u0906\u092a\u0915\u093e \u0921\u093f\u0935\u093e\u0907\u0938', cf_prerequisite: '\u092a\u0942\u0930\u094d\u0935-\u0906\u0935\u0936\u094d\u092f\u0915\u0924\u093e', cf_existing_skill: '\u0906\u092a\u0915\u093e \u092e\u094c\u091c\u0942\u0926\u093e \u0938\u094d\u0915\u093f\u0932', cf_coding: '\u0915\u094b\u0921\u093f\u0902\u0917 \u0915\u0940 \u0938\u0939\u091c\u0924\u093e',
      unknownLine: '\u0907\u0938 \u0915\u094b\u0930\u094d\u0938 \u0915\u0947 \u0932\u093f\u090f \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902: {items} \u2014 \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u092a\u0941\u0937\u094d\u091f\u093f \u0915\u0930\u0924\u0947 \u0939\u0948\u0902\u0964',
      compareIntro: '\u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0924\u0925\u094d\u092f\u094b\u0902 \u0938\u0947 \u0906\u092e\u0928\u0947-\u0938\u093e\u092e\u0928\u0947:', compareNeedTwo: '\u092c\u0924\u093e\u0907\u090f \u0915\u093f\u0928 \u0926\u094b \u092f\u093e \u0924\u0940\u0928 \u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u0924\u0941\u0932\u0928\u093e \u0915\u0930\u0928\u0940 \u0939\u0948 \u2014 \u091c\u0948\u0938\u0947 \u201cReels editing \u0914\u0930 Premiere Pro\u201d\u0964', openCompare: '\u092a\u0942\u0930\u0940 \u0924\u0941\u0932\u0928\u093e \u0916\u094b\u0932\u0947\u0902',
      roadmapIntro: '{course} \u2014 {duration}, \u0932\u0917\u092d\u0917 {hours} \u0917\u093e\u0907\u0921\u0947\u0921 \u0918\u0902\u091f\u0947 (\u0914\u0938\u0924 {weekly} \u0918\u0902\u091f\u0947/\u0938\u092a\u094d\u0924\u093e\u0939)\u0964 \u0915\u094b\u0930\u094d\u0938 \u0915\u0947 \u0905\u092a\u0928\u0947 \u092e\u0949\u0921\u094d\u092f\u0942\u0932 \u0938\u0947 \u092c\u0928\u093e\u092f\u093e \u0917\u092f\u093e; \u0924\u093e\u0930\u0940\u0916\u093c\u0947\u0902 \u0914\u0930 \u0938\u093e\u092a\u094d\u0924\u093e\u0939\u093f\u0915 \u0936\u0947\u0921\u094d\u092f\u0942\u0932 \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948\u0902\u0964', roadmapStage: '\u091a\u0930\u0923 {n}: {title}', roadmapProjects: '\u092a\u094b\u0930\u094d\u091f\u092b\u093c\u094b\u0932\u093f\u092f\u094b \u0915\u093e\u092e: {v}', roadmapNext: '\u0907\u0938 \u0915\u094b\u0930\u094d\u0938 \u0915\u0947 \u092c\u093e\u0926: {v}', roadmapNotCovered: '\u0907\u0938\u092e\u0947\u0902 \u0936\u093e\u092e\u093f\u0932 \u0928\u0939\u0940\u0902: {v}', roadmapCareers: '\u0938\u0902\u092d\u093e\u0935\u093f\u0924 \u0926\u093f\u0936\u093e\u090f\u0901 (\u0938\u0940\u0916\u0928\u0947 \u0915\u0947 \u092a\u0930\u093f\u0923\u093e\u092e, \u0928\u094c\u0915\u0930\u0940 \u0915\u093e \u0935\u093e\u0926\u093e \u0928\u0939\u0940\u0902): {v}',
      skillIntro: '{course} \u0915\u0947 \u0932\u093f\u090f \u0924\u0948\u092f\u093e\u0930\u0940 \u0915\u0940 \u091c\u093e\u0901\u091a:', sg_ready: '\u0906\u092a \u0924\u0948\u092f\u093e\u0930 \u0939\u0948\u0902: {items}\u0964', sg_gaps: '\u0924\u0948\u092f\u093e\u0930\u0940 \u0915\u0947 \u0932\u093f\u090f: {items}\u0964', sg_prep: '\u0906\u0938\u093e\u0928 \u0936\u0941\u0930\u0941\u0906\u0924 \u0939\u094b\u0917\u0940: {items}\u0964', sg_first: '\u0906\u092a\u0915\u093e \u092a\u0939\u0932\u093e \u092a\u094d\u0930\u0948\u0915\u094d\u091f\u093f\u0915\u0932 \u0915\u093e\u092e \u0939\u094b\u0917\u093e: {v}\u0964', sg_LEVEL_OK: '\u0938\u094d\u0924\u0930', sg_NO_CODING_NEEDED: '\u0915\u094b\u0921\u093f\u0902\u0917 \u0928\u0939\u0940\u0902 \u091a\u093e\u0939\u093f\u090f', sg_CODING_OPTIONAL: '\u0915\u094b\u0921\u093f\u0902\u0917 \u0935\u0948\u0915\u0932\u094d\u092a\u093f\u0915', sg_DEVICE_ACCESS: '\u0921\u093f\u0935\u093e\u0907\u0938',
      courseFacts: '{course}: \u0938\u0942\u091a\u0940\u092c\u0926\u094d\u0927 \u092b\u0940\u0938 \u20b9{fee}{regular}, {duration}, {level}\u0964 {device}\u0964 {coding}\u0964 {demo}{placement}{tax}', regularFmt: ' (\u0928\u093f\u092f\u092e\u093f\u0924 \u20b9{v}, \u0911\u092b\u093c\u0930 \u092e\u0942\u0932\u094d\u092f \u0926\u093f\u0916\u093e\u092f\u093e \u0917\u092f\u093e)', demoFmt: '2-\u0926\u093f\u0928 \u0915\u093e \u092b\u094d\u0930\u0940 \u0921\u0947\u092e\u094b \u0909\u092a\u0932\u092c\u094d\u0927 \u0939\u0948\u0964 ', noDemoFmt: '\u0907\u0938 \u0915\u094b\u0930\u094d\u0938 \u092e\u0947\u0902 \u092b\u094d\u0930\u0940 \u0921\u0947\u092e\u094b \u0928\u0939\u0940\u0902 \u0939\u0948; \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0906\u092a\u0915\u094b \u0938\u092e\u091d\u093e \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964 ', placementFmt: '\u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u0938\u0939\u093e\u092f\u0924\u093e \u0936\u093e\u092e\u093f\u0932 \u0939\u0948 (\u0938\u0939\u093e\u092f\u0924\u093e, \u0917\u093e\u0930\u0902\u091f\u0940 \u0928\u0939\u0940\u0902)\u0964 ', noPlacementFmt: '\u092a\u094d\u0930\u0948\u0915\u094d\u091f\u093f\u0915\u0932 \u092a\u094b\u0930\u094d\u091f\u092b\u093c\u094b\u0932\u093f\u092f\u094b \u0914\u0930 \u0915\u0948\u092a\u0938\u094d\u091f\u094b\u0928 \u0938\u0939\u093e\u092f\u0924\u093e \u0936\u093e\u092e\u093f\u0932 \u0939\u0948\u0964 ',
      demoCourse: '{course} \u092e\u0947\u0902 2-\u0926\u093f\u0928 \u0915\u093e \u092b\u094d\u0930\u0940 \u0921\u0947\u092e\u094b \u0939\u0948\u0964 \u0915\u094b\u0930\u094d\u0938 \u092a\u0939\u0932\u0947 \u0938\u0947 \u092d\u0930\u093e \u0939\u0941\u0906 \u0905\u0928\u0941\u0930\u094b\u0927 \u092b\u093c\u0949\u0930\u094d\u092e \u0916\u094b\u0932\u093e \u091c\u093e \u0938\u0915\u0924\u093e \u0939\u0948 \u2014 \u0906\u092a\u0915\u0947 \u0938\u092c\u092e\u093f\u091f \u0915\u093f\u090f \u092c\u093f\u0928\u093e \u0915\u0941\u091b \u0928\u0939\u0940\u0902 \u092d\u0947\u091c\u093e \u091c\u093e\u0924\u093e\u0964', demoNoCourse: '{course} \u092e\u0947\u0902 \u092b\u094d\u0930\u0940 \u0921\u0947\u092e\u094b \u0928\u0939\u0940\u0902 \u0939\u0948\u0964 \u0906\u092a \u092b\u094d\u0930\u0940 \u0915\u093e\u0909\u0902\u0938\u0932\u093f\u0902\u0917 \u092c\u0941\u0915 \u0915\u0930 \u0935\u0949\u0915\u0925\u094d\u0930\u0942 \u092e\u093e\u0901\u0917 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964', demoWhich: '\u0915\u093f\u0938 \u0915\u094b\u0930\u094d\u0938 \u0915\u093e \u0921\u0947\u092e\u094b \u091a\u093e\u0939\u093f\u090f? \u0915\u094b\u0930\u094d\u0938 \u092c\u0924\u093e\u0907\u090f \u092f\u093e \u0928\u0924\u0940\u091c\u094b\u0902 \u092e\u0947\u0902 \u0938\u0947 \u091a\u0941\u0928\u0947\u0902\u0964',
      feeCourse: '{course}: \u0938\u0942\u091a\u0940\u092c\u0926\u094d\u0927 \u092b\u0940\u0938 \u20b9{fee}{regular}\u0964 {tax}', feeWhich: '\u0915\u093f\u0938 \u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u092b\u0940\u0938 \u091c\u093e\u0928\u0928\u0940 \u0939\u0948? \u0915\u094b\u0930\u094d\u0938 \u0915\u093e \u0928\u093e\u092e \u092c\u0924\u093e\u0907\u090f\u0964',
      placementCourse: '{course}: {v}', placementIncluded: '\u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u0938\u0939\u093e\u092f\u0924\u093e \u0936\u093e\u092e\u093f\u0932 \u0939\u0948 \u2014 \u0930\u093f\u091c\u093c\u094d\u092f\u0942\u092e\u0947 \u0914\u0930 \u092a\u094b\u0930\u094d\u091f\u092b\u093c\u094b\u0932\u093f\u092f\u094b \u092e\u093e\u0930\u094d\u0917\u0926\u0930\u094d\u0936\u0928, \u092e\u0949\u0915 \u0907\u0902\u091f\u0930\u0935\u094d\u092f\u0942 \u0914\u0930 \u0939\u093e\u092f\u0930\u093f\u0902\u0917 \u0938\u0902\u092a\u0930\u094d\u0915\u094b\u0902 \u0938\u0947 \u092a\u0930\u093f\u091a\u092f\u0964 \u092f\u0939 \u0938\u0939\u093e\u092f\u0924\u093e \u0939\u0948, \u0917\u093e\u0930\u0902\u091f\u0940 \u0928\u0939\u0940\u0902; \u0939\u092e \u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u092a\u094d\u0930\u0924\u093f\u0936\u0924 \u092f\u093e \u0935\u0947\u0924\u0928 \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902 \u0915\u0930\u0924\u0947\u0964', placementNot: '\u0907\u0938 \u0915\u094b\u0930\u094d\u0938 \u092e\u0947\u0902 \u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u0938\u0939\u093e\u092f\u0924\u093e \u0936\u093e\u092e\u093f\u0932 \u0928\u0939\u0940\u0902 \u0939\u0948; \u092a\u094d\u0930\u0948\u0915\u094d\u091f\u093f\u0915\u0932 \u092a\u094b\u0930\u094d\u091f\u092b\u093c\u094b\u0932\u093f\u092f\u094b \u0914\u0930 \u0915\u0948\u092a\u0938\u094d\u091f\u094b\u0928 \u0938\u0939\u093e\u092f\u0924\u093e \u0936\u093e\u092e\u093f\u0932 \u0939\u0948\u0964',
      deviceCourse: '{course} \u0915\u0947 \u0932\u093f\u090f \u091a\u093e\u0939\u093f\u090f: {min}\u0964 {mobile}\u0964', dev_smartphone_ok: '\u0938\u094d\u092e\u093e\u0930\u094d\u091f\u092b\u093c\u094b\u0928 \u0915\u093e\u092b\u093c\u0940 \u0939\u0948', dev_basic_computer: '\u0938\u093e\u0927\u093e\u0930\u0923 \u0932\u0948\u092a\u091f\u0949\u092a \u092f\u093e \u0921\u0947\u0938\u094d\u0915\u091f\u0949\u092a', dev_standard_computer: '\u0938\u094d\u091f\u0948\u0902\u0921\u0930\u094d\u0921 \u0932\u0948\u092a\u091f\u0949\u092a (\u0932\u0917\u092d\u0917 8 GB RAM)', dev_performance_computer: '\u092a\u0930\u092b\u093c\u0949\u0930\u094d\u092e\u0947\u0902\u0938 \u0932\u0948\u092a\u091f\u0949\u092a \u092f\u093e \u0921\u0947\u0938\u094d\u0915\u091f\u0949\u092a', dev_workstation: '\u0939\u093e\u0908-\u090f\u0902\u0921 \u0935\u0930\u094d\u0915\u0938\u094d\u091f\u0947\u0936\u0928', dev_unknown: '\u0921\u093f\u0935\u093e\u0907\u0938 \u0915\u0940 \u091c\u093c\u0930\u0942\u0930\u0924 \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902',
      scheduleCourse: '{course} {duration} \u0915\u093e \u0939\u0948 (\u0932\u0917\u092d\u0917 {hours} \u0917\u093e\u0907\u0921\u0947\u0921 \u0918\u0902\u091f\u0947)\u0964 \u092c\u0948\u091a \u0915\u0940 \u0924\u093e\u0930\u0940\u0916\u093c\u0947\u0902 \u0914\u0930 \u0938\u092e\u092f \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948\u0902; \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0905\u0917\u0932\u0947 \u092c\u0948\u091a \u0915\u0940 \u092a\u0941\u0937\u094d\u091f\u093f \u0915\u0930\u0924\u0947 \u0939\u0948\u0902\u0964',
      locationCity: '{city} \u092e\u0947\u0902 \u0939\u092e\u093e\u0930\u093e \u0915\u0948\u0902\u092a\u0938 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964 \u0935\u0939\u093e\u0901 \u0932\u093e\u0907\u0935 \u0911\u0928\u0932\u093e\u0907\u0928 \u0915\u094d\u0932\u093e\u0938\u0947\u0902 \u0909\u092a\u0932\u092c\u094d\u0927 \u0939\u0948\u0902 (\u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u0909\u092a\u0932\u092c\u094d\u0927\u0924\u093e \u0915\u0947 \u0905\u0928\u0941\u0938\u093e\u0930); \u0915\u094d\u0932\u093e\u0938\u0930\u0942\u092e \u091f\u094d\u0930\u0947\u0928\u093f\u0902\u0917 \u0938\u093f\u0930\u094d\u092b\u093c \u0909\u0924\u094d\u0924\u0930 \u092a\u094d\u0930\u0926\u0947\u0936 \u0915\u0947 \u0938\u093f\u0926\u094d\u0927\u093e\u0930\u094d\u0925 \u0928\u0917\u0930 \u0915\u0948\u0902\u092a\u0938 \u092e\u0947\u0902 \u0939\u0948\u0964',
      handoffIntro: '\u092f\u0939 \u0938\u093e\u0930\u093e\u0902\u0936 \u0906\u092a \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0915\u094b \u092d\u0947\u091c \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964 \u0915\u0941\u091b \u092d\u0940 \u092c\u0926\u0932\u0947\u0902, \u092b\u093f\u0930 \u092d\u0947\u091c\u0928\u0947 \u0915\u093e \u0924\u0930\u0940\u0915\u093e \u091a\u0941\u0928\u0947\u0902\u0964 \u0915\u0941\u091b \u092d\u0940 \u0905\u092a\u0928\u0947 \u0906\u092a \u0928\u0939\u0940\u0902 \u092d\u0947\u091c\u093e \u091c\u093e\u0924\u093e\u0964', handoffEmpty: '\u0928\u092e\u0938\u094d\u0924\u0947 Nova Skills, \u092e\u0941\u091d\u0947 \u0938\u0939\u0940 \u0915\u094b\u0930\u094d\u0938 \u091a\u0941\u0928\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u092b\u094d\u0930\u0940 \u0915\u0930\u093f\u092f\u0930 \u0915\u093e\u0909\u0902\u0938\u0932\u093f\u0902\u0917 \u091a\u093e\u0939\u093f\u090f\u0964',
      s_goal: '\u0932\u0915\u094d\u0937\u094d\u092f', s_interests: '\u0930\u0941\u091a\u093f\u092f\u093e\u0901', s_budget: '\u092c\u091c\u091f', s_device: '\u0921\u093f\u0935\u093e\u0907\u0938', s_mode: '\u092a\u0938\u0902\u0926\u0940\u0926\u093e \u092e\u094b\u0921', s_level: '\u0905\u0928\u0941\u092d\u0935', s_background: '\u092a\u0943\u0937\u094d\u0920\u092d\u0942\u092e\u093f', s_schedule: '\u092a\u0938\u0902\u0926\u0940\u0926\u093e \u0938\u092e\u092f', s_city: '\u0936\u0939\u0930', s_options: '\u091c\u093f\u0928 \u0915\u094b\u0930\u094d\u0938 \u092a\u0930 \u092c\u093e\u0924 \u0939\u0941\u0908', s_questions: '\u092e\u0947\u0930\u0947 \u0938\u0935\u093e\u0932', s_child: '\u092e\u0947\u0930\u0947 \u092c\u091a\u094d\u091a\u0947 \u0915\u0947 \u0932\u093f\u090f (\u0909\u092e\u094d\u0930 {v})', s_intent: '\u092e\u0941\u091d\u0947 \u091a\u093e\u0939\u093f\u090f', s_intent_v: '\u092b\u094d\u0930\u0940 \u0915\u0930\u093f\u092f\u0930 \u0915\u093e\u0909\u0902\u0938\u0932\u093f\u0902\u0917', s_header: '\u0928\u092e\u0938\u094d\u0924\u0947 Nova Skills, \u092e\u0948\u0902\u0928\u0947 \u0906\u092a\u0915\u0940 \u0935\u0947\u092c\u0938\u093e\u0907\u091f \u092a\u0930 Career Counsellor \u0907\u0938\u094d\u0924\u0947\u092e\u093e\u0932 \u0915\u093f\u092f\u093e\u0964',
      restart: '\u0938\u093e\u092b\u093c \u0915\u0930 \u0926\u093f\u092f\u093e\u0964 \u091c\u092c \u091a\u093e\u0939\u0947\u0902 \u092b\u093f\u0930 \u0938\u0947 \u0936\u0941\u0930\u0942 \u0915\u0930\u0947\u0902\u0964', langSwitched: '\u0920\u0940\u0915 \u0939\u0948, \u0905\u092c \u092c\u093e\u0924\u091a\u0940\u0924 \u0939\u093f\u0902\u0926\u0940 \u092e\u0947\u0902 \u0939\u094b\u0917\u0940\u0964', thanks: '\u0906\u092a\u0915\u093e \u0938\u094d\u0935\u093e\u0917\u0924 \u0939\u0948! \u0915\u0941\u091b \u0914\u0930 \u092a\u0942\u091b\u0947\u0902, \u092f\u093e \u0924\u0948\u092f\u093e\u0930 \u0939\u094b\u0902 \u0924\u094b \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0938\u0947 \u092c\u093e\u0924 \u0915\u0930\u0947\u0902\u0964', greeting: '\u0928\u092e\u0938\u094d\u0924\u0947! \u092c\u0924\u093e\u0907\u090f \u0915\u094d\u092f\u093e \u0938\u0940\u0916\u0928\u093e \u0939\u0948, \u092f\u093e \u0905\u092a\u0928\u093e \u0932\u0915\u094d\u0937\u094d\u092f \u0914\u0930 \u092c\u091c\u091f \u2014 \u0909\u0938\u0915\u0947 \u0905\u0928\u0941\u0938\u093e\u0930 \u0915\u094b\u0930\u094d\u0938 \u0916\u094b\u091c\u0947 \u091c\u093e\u090f\u0901\u0917\u0947\u0964',
      outOfScope: 'Nova Skills \u0915\u0947 \u0915\u094b\u0930\u094d\u0938, \u092b\u0940\u0938, \u0921\u0947\u092e\u094b, \u0930\u093f\u092b\u0902\u0921 \u0914\u0930 \u090f\u0921\u092e\u093f\u0936\u0928 \u0915\u0947 \u092c\u093e\u0930\u0947 \u092e\u0947\u0902 \u092e\u0941\u091d\u0938\u0947 \u092a\u0942\u091b\u0947\u0902\u0964 \u092c\u0924\u093e\u0907\u090f \u0906\u092a \u0915\u094d\u092f\u093e \u0938\u0940\u0916\u0928\u093e \u091a\u093e\u0939\u0924\u0947 \u0939\u0948\u0902, \u092f\u093e \u0915\u093f\u0938\u0940 \u0915\u094b\u0930\u094d\u0938 \u0915\u0947 \u092c\u093e\u0930\u0947 \u092e\u0947\u0902 \u092a\u0942\u091b\u0947\u0902\u0964', abuse: '\u092e\u0948\u0902 \u0915\u094b\u0930\u094d\u0938 \u0914\u0930 \u090f\u0921\u092e\u093f\u0936\u0928 \u092e\u0947\u0902 \u092e\u0926\u0926 \u0915\u0947 \u0932\u093f\u090f \u0939\u0942\u0901\u0964 \u092c\u0924\u093e\u0907\u090f \u0915\u094d\u092f\u093e \u0938\u0940\u0916\u0928\u093e \u0939\u0948\u0964',
      affirmNoContext: '\u092c\u0922\u093c\u093f\u092f\u093e\u0964 \u0905\u092c \u0906\u092a \u0915\u094d\u092f\u093e \u0915\u0930\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947?', denyNoContext: '\u0915\u094b\u0908 \u092c\u093e\u0924 \u0928\u0939\u0940\u0902\u0964 \u0926\u0942\u0938\u0930\u0947 \u0915\u094b\u0930\u094d\u0938 \u0926\u0947\u0916\u0928\u0947 \u0939\u094b\u0902 \u092f\u093e \u0915\u0941\u091b \u092a\u0942\u091b\u0928\u093e \u0939\u094b \u0924\u094b \u092c\u0924\u093e\u0907\u090f\u0964',
      aiNote: '\u092f\u0939 AI \u0928\u0947 \u0932\u093f\u0916\u093e \u0939\u0948 \u0914\u0930 \u0907\u0938\u092e\u0947\u0902 \u0917\u0932\u0924\u0940 \u0939\u094b \u0938\u0915\u0924\u0940 \u0939\u0948\u0964 \u0915\u094b\u0930\u094d\u0938 \u0915\u093e\u0930\u094d\u0921 \u0914\u0930 \u0928\u0940\u0924\u093f \u0915\u0947 \u091c\u0935\u093e\u092c Nova Skills \u0915\u0947 \u0930\u093f\u0915\u0949\u0930\u094d\u0921 \u0938\u0947 \u0939\u0948\u0902\u0964', selfMinorNote: '18 \u0938\u0947 \u0915\u092e \u0909\u092e\u094d\u0930 \u0939\u094b\u0928\u0947 \u092a\u0930 \u0915\u0943\u092a\u092f\u093e \u092e\u093e\u0924\u093e-\u092a\u093f\u0924\u093e \u092f\u093e \u0905\u092d\u093f\u092d\u093e\u0935\u0915 \u0915\u094b \u0938\u093e\u0925 \u0930\u0916\u0947\u0902; \u0928\u093e\u092e\u093e\u0902\u0915\u0928 \u0938\u0947 \u092a\u0939\u0932\u0947 \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u092a\u0941\u0937\u094d\u091f\u093f \u0915\u0930\u0947\u0902\u0917\u0947 \u0915\u093f \u0915\u094c\u0928 \u0938\u0947 \u0915\u094b\u0930\u094d\u0938 \u0906\u092a\u0915\u0940 \u0909\u092e\u094d\u0930 \u0915\u0947 \u0932\u093f\u090f \u0909\u092a\u092f\u0941\u0915\u094d\u0924 \u0939\u0948\u0902\u0964', aiUnavailable: '',
      more: '\u0914\u0930 \u0935\u093f\u0915\u0932\u094d\u092a', alsoAnswers: '\u0938\u093e\u0925 \u0939\u0940:', editAnswers: '\u0905\u092a\u0928\u0947 \u091c\u0935\u093e\u092c \u092c\u0926\u0932\u0947\u0902', refine: '\u0914\u0930 \u0938\u091f\u0940\u0915 \u0915\u0930\u0947\u0902', viewCourse: '\u0915\u094b\u0930\u094d\u0938 \u0926\u0947\u0916\u0947\u0902', askCounsellor: '\u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0938\u0947 \u092a\u0942\u091b\u0947\u0902', requestDemo: '\u092b\u094d\u0930\u0940 \u0921\u0947\u092e\u094b \u092e\u093e\u0901\u0917\u0947\u0902', openWhatsApp: 'WhatsApp \u0916\u094b\u0932\u0947\u0902', callUs: '{phone} \u092a\u0930 \u0915\u0949\u0932 \u0915\u0930\u0947\u0902', bookCounselling: '\u0915\u0949\u0932 \u092c\u0948\u0915 \u092e\u093e\u0901\u0917\u0947\u0902', compareThese: '\u0907\u0928\u0915\u0940 \u0924\u0941\u0932\u0928\u093e \u0915\u0930\u0947\u0902', roadmapFor: '\u0930\u094b\u0921\u092e\u0948\u092a', readiness: '\u0915\u094d\u092f\u093e \u092e\u0948\u0902 \u0924\u0948\u092f\u093e\u0930 \u0939\u0942\u0901?', showAbove: '\u092c\u091c\u091f \u0938\u0947 \u090a\u092a\u0930 \u0915\u0947 \u0935\u093f\u0915\u0932\u094d\u092a \u0926\u093f\u0916\u093e\u090f\u0901',
      childNote: '\u092c\u091a\u094d\u091a\u094b\u0902 \u0915\u0947 \u0932\u093f\u090f \u0939\u092e \u0938\u093f\u0930\u094d\u092b\u093c \u0909\u0928\u0915\u0940 \u0906\u092f\u0941 \u0915\u0947 \u0932\u093f\u090f \u092c\u0928\u0947 \u0915\u094b\u0930\u094d\u0938 \u0926\u093f\u0916\u093e\u0924\u0947 \u0939\u0948\u0902\u0964', monthlyNote: '\u0938\u0942\u091a\u0940\u092c\u0926\u094d\u0927 \u092b\u0940\u0938 \u092a\u0942\u0930\u0947 \u0915\u094b\u0930\u094d\u0938 \u0915\u0940 \u0939\u0948; \u0915\u093f\u0938\u094d\u0924 \u0915\u0940 \u0938\u091f\u0940\u0915 \u0936\u0930\u094d\u0924\u0947\u0902 \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u092c\u0924\u093e\u0924\u0947 \u0939\u0948\u0902\u0964',
      teenNote: '\u092c\u091a\u094d\u091a\u094b\u0902 \u0915\u0947 \u0915\u094b\u0930\u094d\u0938 8\u201316 \u0935\u0930\u094d\u0937 \u0915\u0947 \u0932\u093f\u090f \u092c\u0928\u0947 \u0939\u0948\u0902, \u0907\u0938\u0932\u093f\u090f {age} \u0935\u0930\u094d\u0937 \u0915\u0947 \u0932\u093f\u090f \u0928\u093f\u092f\u092e\u093f\u0924 \u0936\u0941\u0930\u0941\u0906\u0924\u0940 \u0915\u094b\u0930\u094d\u0938 \u0926\u0947\u0916\u0947 \u091c\u093e\u0924\u0947 \u0939\u0948\u0902\u0964', youngNote: '\u092c\u091a\u094d\u091a\u094b\u0902 \u0915\u0947 \u0915\u094b\u0930\u094d\u0938 8 \u0935\u0930\u094d\u0937 \u0938\u0947 \u0936\u0941\u0930\u0942 \u0939\u094b\u0924\u0947 \u0939\u0948\u0902 (8\u201316 \u0935\u0930\u094d\u0937)\u0964 {age} \u0935\u0930\u094d\u0937 \u0915\u0947 \u0932\u093f\u090f \u0905\u092d\u0940 \u0915\u094b\u0908 \u0915\u094b\u0930\u094d\u0938 \u0928\u0939\u0940\u0902 \u0939\u0948; \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u092c\u0924\u093e \u0938\u0915\u0924\u0947 \u0939\u0948\u0902 \u0915\u093f \u0915\u092c \u0936\u0941\u0930\u0942 \u0915\u0930\u0947\u0902\u0964',
      identity: '\u092e\u0948\u0902 Nova Skills \u0935\u0947\u092c\u0938\u093e\u0907\u091f \u0915\u093e \u090f\u0915 \u0938\u094d\u0935\u091a\u093e\u0932\u093f\u0924 \u0938\u0939\u093e\u092f\u0915 \u0939\u0942\u0901, \u0907\u0902\u0938\u093e\u0928 \u0928\u0939\u0940\u0902\u0964 \u092e\u0947\u0930\u0947 \u091c\u0935\u093e\u092c Nova Skills \u0915\u0940 \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0915\u094b\u0930\u094d\u0938 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u0938\u0947 \u0906\u0924\u0947 \u0939\u0948\u0902\u0964 \u091c\u092c \u091a\u093e\u0939\u0947\u0902, \u0905\u0938\u0932\u0940 \u0915\u093e\u0909\u0902\u0938\u0932\u0930 \u0938\u0947 \u092c\u093e\u0924 \u090f\u0915 \u091f\u0948\u092a \u0926\u0942\u0930 \u0939\u0948\u0964',
      emptyInput: '\u092f\u0939 \u0938\u092e\u091d \u0928\u0939\u0940\u0902 \u0906\u092f\u093e\u0964 \u0905\u0902\u0917\u094d\u0930\u0947\u091c\u093c\u0940, \u0939\u093f\u0902\u0926\u0940 \u092f\u093e \u0939\u093f\u0902\u0917\u094d\u0932\u093f\u0936 \u092e\u0947\u0902 \u0938\u0935\u093e\u0932 \u0932\u093f\u0916\u0947\u0902, \u092f\u093e \u0928\u0940\u091a\u0947 \u0938\u0947 \u0915\u094b\u0908 \u0935\u093f\u0915\u0932\u094d\u092a \u091a\u0941\u0928\u0947\u0902\u0964',
      placementPrep: '\u0907\u0938 \u0915\u094b\u0930\u094d\u0938 \u092e\u0947\u0902 \u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u0938\u0939\u093e\u092f\u0924\u093e \u0915\u0947 \u0930\u0942\u092a \u092e\u0947\u0902 \u0915\u0930\u093f\u092f\u0930 \u0924\u0948\u092f\u093e\u0930\u0940 \u0914\u0930 \u092a\u094b\u0930\u094d\u091f\u092b\u093c\u094b\u0932\u093f\u092f\u094b \u0938\u092e\u0940\u0915\u094d\u0937\u093e \u0936\u093e\u092e\u093f\u0932 \u0939\u0948 \u2014 \u0930\u093f\u091c\u093c\u094d\u092f\u0942\u092e\u0947 \u0938\u092e\u0940\u0915\u094d\u0937\u093e, \u092a\u094b\u0930\u094d\u091f\u092b\u093c\u094b\u0932\u093f\u092f\u094b \u092e\u093e\u0930\u094d\u0917\u0926\u0930\u094d\u0936\u0928, \u092e\u0949\u0915 \u0907\u0902\u091f\u0930\u0935\u094d\u092f\u0942 \u0914\u0930 \u0935\u093f\u0936\u0947\u0937\u091c\u094d\u091e \u092a\u0926\u094b\u0902 \u0915\u0947 \u0932\u093f\u090f \u0930\u0947\u092b\u093c\u0930\u0932 \u0938\u093e\u091d\u093e \u0915\u0930\u0928\u093e\u0964 \u092f\u0939 \u0938\u0939\u093e\u092f\u0924\u093e \u0939\u0948, \u0917\u093e\u0930\u0902\u091f\u0940 \u0928\u0939\u0940\u0902; \u0939\u092e \u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u0926\u0930 \u092f\u093e \u0938\u0948\u0932\u0930\u0940 \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0928\u0939\u0940\u0902 \u0915\u0930\u0924\u0947\u0964', placementKids: '\u092f\u0939 \u092c\u091a\u094d\u091a\u094b\u0902 \u0915\u093e \u0915\u094b\u0930\u094d\u0938 \u0939\u0948: \u092f\u0939 \u092a\u094d\u0930\u094b\u091c\u0947\u0915\u094d\u091f \u0936\u094b\u0915\u0947\u0938 \u0914\u0930 \u092a\u0942\u0930\u094d\u0923\u0924\u093e \u092a\u094d\u0930\u092e\u093e\u0923\u092a\u0924\u094d\u0930 \u0915\u0947 \u0938\u093e\u0925 \u092a\u0942\u0930\u093e \u0939\u094b\u0924\u093e \u0939\u0948; \u0907\u0938\u092e\u0947\u0902 \u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u092f\u093e \u0928\u093f\u092f\u094b\u0915\u094d\u0924\u093e \u0938\u0902\u092a\u0930\u094d\u0915 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964',
      placementPrepFmt: '\u0915\u0930\u093f\u092f\u0930 \u0924\u0948\u092f\u093e\u0930\u0940 \u0914\u0930 \u092a\u094b\u0930\u094d\u091f\u092b\u093c\u094b\u0932\u093f\u092f\u094b \u0938\u092e\u0940\u0915\u094d\u0937\u093e \u0936\u093e\u092e\u093f\u0932 \u0939\u0948 (\u0938\u0939\u093e\u092f\u0924\u093e, \u0917\u093e\u0930\u0902\u091f\u0940 \u0928\u0939\u0940\u0902)\u0964 ', placementKidsFmt: '\u092a\u094d\u0930\u094b\u091c\u0947\u0915\u094d\u091f \u0936\u094b\u0915\u0947\u0938 \u0914\u0930 \u092a\u0942\u0930\u094d\u0923\u0924\u093e \u092a\u094d\u0930\u092e\u093e\u0923\u092a\u0924\u094d\u0930 \u0915\u0947 \u0938\u093e\u0925 \u092a\u0942\u0930\u093e \u0939\u094b\u0924\u093e \u0939\u0948 (\u092a\u094d\u0932\u0947\u0938\u092e\u0947\u0902\u091f \u0928\u0939\u0940\u0902)\u0964 ', placementPrepChip: '\u0915\u0930\u093f\u092f\u0930 \u0924\u0948\u092f\u093e\u0930\u0940 \u0936\u093e\u092e\u093f\u0932', placementKidsChip: '\u092a\u094d\u0930\u094b\u091c\u0947\u0915\u094d\u091f \u0936\u094b\u0915\u0947\u0938',
      deviceCourseShort: '{course} \u0915\u0947 \u0932\u093f\u090f \u091a\u093e\u0939\u093f\u090f: {min}\u0964'
    }
  };

  function create(deps) {
    deps = deps || {};
    var kb = deps.kb, index = deps.index, E = deps.engine, nlu = deps.nlu;
    if (!kb || !index || !E || !nlu) throw new Error('counsellor dialogue: kb, index, engine and nlu are required');
    var track = typeof deps.track === 'function' ? deps.track : function () {};
    var now = deps.now || function () { return Date.now(); };
    var courseById = {}; index.courses.forEach(function (c) { courseById[c.id] = c; });
    var academyName = function (id) { return (index.academies[id] || {}).n || id; };
    var total = index.courses.length;

    var S; // state
    function fresh() {
      return { lang: deps.lang || 'en', consent: !!deps.consent, profile: {}, expect: null, pendingBudget: null, lastResult: null, lastOptions: [], lastCourseId: (deps.context && deps.context.courseId) || null, compareIds: (deps.context && deps.context.compareIds) || [], city: (deps.context && deps.context.city) || null, page: (deps.context && deps.context.page) || null, history: [], questions: [], leadIntent: 'exploring', turns: 0, started: now() };
    }
    S = fresh();
    function L() { return S.lang === 'hi' ? 'hi' : 'en'; }
    function t(key, params) { var d = T[L()]; var s = d[key] != null ? d[key] : (T.en[key] != null ? T.en[key] : key); return fmt(s, params); }
    function labelGoal(g) { return (kb.labels.goals[g] || {})[L()] || t('g_' + g) || g; }
    function labelInterest(i) { return (kb.labels.interests[i] || {})[L()] || i; }
    function remember(role, text) { S.history.push({ role: role, text: String(text).slice(0, 300), at: now() }); if (S.history.length > MAX_HISTORY) S.history.shift(); }

    /* ---------------- profile → engine input ---------------- */
    function engineInput() {
      var p = S.profile; var inp = {};
      if (p.undecided) inp.undecided = true;
      if (p.goal) inp.goal = p.goal;
      if (p.interests && p.interests.length) inp.interests = p.interests.slice(0, 3);
      if (p.budget) { if (p.budget.flexible) inp.budget = { band: 'flexible' }; else if (p.budget.max) inp.budget = { band: 'custom', max: p.budget.max, min: p.budget.min || 0 }; }
      ['device', 'mode', 'experience', 'background', 'audience', 'coding', 'schedule', 'time', 'language', 'learningPreference', 'hasSkill'].forEach(function (k) { if (p[k]) inp[k] = p[k]; });
      if (p.forChild && p.childAge > 16) { inp.audience = 'student'; if (inp.interests) inp.interests = inp.interests.map(function (i) { return i === 'kids_coding' ? 'programming' : i; }); if (inp.goal === 'learn_for_kids') inp.goal = 'upgrade_skills'; }
      else if (p.forChild) { inp.forChild = true; inp.audience = 'child'; if (p.childAge) inp.childAge = p.childAge; }
      if (p.includeAboveBudget) inp.includeAboveBudget = true;
      if (S.city && !inp.city) inp.city = S.city.slug || S.city;
      return inp;
    }
    function ready() { var p = S.profile; var topic = p.undecided || (p.interests && p.interests.length) || p.forChild || p.goal === 'explore_options'; var budget = !!p.budget; var device = !!p.device; return topic && budget && device && !S.pendingBudget; }
    function nextQuestion() {
      var p = S.profile;
      if (S.pendingBudget === 'period') return { key: 'askBudgetPeriod', params: { n: inr(p.budget.raw) }, expect: 'budget_period', quick: [{ label: t('qr_total', { n: inr(p.budget.raw) }), set: { budgetPeriod: 'total' } }, { label: t('qr_monthly'), set: { budgetPeriod: 'monthly' } }] };
      if (S.pendingBudget === 'min') return { key: 'askBudgetMax', expect: 'budget', quick: budgetQuick() };
      if (p.forChild && !p.childAge) return { key: 'askChildAge', expect: 'child_age', quick: [8, 10, 12, 14, 16].map(function (a) { return { label: String(a), set: { childAge: a } }; }) };
      if (!p.undecided && !p.goal && !(p.interests && p.interests.length) && !p.forChild) return { key: 'askGoal', expect: 'goal', quick: ['get_job', 'start_freelancing', 'work_from_home', 'learn_ai_automation', 'creative_skills', 'upgrade_skills', 'learn_for_kids', 'explore_options'].map(function (g) { return { label: labelGoal(g), set: g === 'explore_options' ? { undecided: true } : { goal: g } }; }) };
      if (!p.undecided && !(p.interests && p.interests.length) && !p.forChild && p.goal !== 'explore_options') return { key: 'askInterest', expect: 'interest', quick: ['digital_marketing', 'video_editing', 'graphic_design', 'artificial_intelligence', 'office_administration', 'web_development', 'communication'].map(function (i) { return { label: labelInterest(i), set: { interests: [i] } }; }).concat([{ label: t('qr_undecided'), set: { undecided: true } }]) };
      if (!p.budget) return { key: 'askBudget', expect: 'budget', quick: budgetQuick() };
      if (!p.device) return { key: 'askDevice', expect: 'device', quick: ['smartphone', 'laptop', 'shared_computer', 'planning_to_buy', 'not_sure'].map(function (d) { return { label: t('d_' + d), set: { device: d } }; }) };
      return null;
    }
    function budgetQuick() { return [{ label: '\u20b9 5,000', set: { budget: { max: 5000 } } }, { label: '\u20b9 10,000', set: { budget: { max: 10000 } } }, { label: '\u20b9 20,000', set: { budget: { max: 20000 } } }, { label: '\u20b9 50,000', set: { budget: { max: 50000 } } }, { label: t('qr_flexible'), set: { budget: { flexible: true } } }]; }

    /* ---------------- applying extracted entities ---------------- */
    function apply(ent, isCorrection) {
      var p = S.profile; var changed = [];
      if (ent.undecided) { p.undecided = true; p.interests = []; changed.push(t('qr_undecided')); }
      if (ent.goal && ent.goal !== p.goal) { p.goal = ent.goal; if (ent.goal !== 'explore_options') delete p.undecided; changed.push(t('f_goal', { v: labelGoal(ent.goal) })); }
      if (ent.interests && ent.interests.length) { var merged = isCorrection ? ent.interests.slice() : uniq((p.interests || []).concat(ent.interests)).slice(0, 3); p.interests = merged; delete p.undecided; changed.push(t('f_interests', { v: ent.interests.map(labelInterest).join(', ') })); }
      if (ent.budget) {
        if (ent.budget.flexible) { p.budget = { flexible: true }; S.pendingBudget = null; changed.push(t('f_budget_flex')); }
        else {
          var prevMonthly = p.budget && p.budget.monthly && S.pendingBudget === 'min' ? p.budget.monthly : null;
          p.budget = { max: ent.budget.max || null, min: ent.budget.min || null, raw: ent.budget.raw, period: ent.budget.period };
          if (prevMonthly) p.budget.monthly = prevMonthly;
          S.pendingBudget = ent.budget.period === 'monthly' ? (ent.budget.confirmedMonthly ? 'min' : 'period') : (!ent.budget.max && ent.budget.min ? 'min' : null);
          if (ent.budget.confirmedMonthly) p.budget.monthly = ent.budget.raw;
          if (p.budget.max && !S.pendingBudget) changed.push(t('f_budget', { v: inr(p.budget.max) }));
        }
      }
      if (ent.budgetPeriod === 'total' && p.budget) { S.pendingBudget = null; p.budget.max = p.budget.max || p.budget.raw; p.budget.period = 'total'; changed.push(t('f_budget', { v: inr(p.budget.max) })); }
      if (ent.budgetPeriod === 'monthly' && p.budget) { S.pendingBudget = 'min'; p.budget.period = 'monthly'; p.budget.monthly = p.budget.raw; p.budget.max = null; }
      if (ent.device) { p.device = ent.device; changed.push(t('f_device', { v: t('d_' + ent.device) })); }
      if (ent.mode) { p.mode = ent.mode; changed.push(t('f_mode', { v: t('m_' + ent.mode) })); }
      if (ent.experience) { p.experience = ent.experience; changed.push(t('f_experience', { v: t('e_' + ent.experience) })); }
      if (ent.background) { p.background = ent.background; }
      if (ent.audience && ent.audience !== 'child') { p.audience = ent.audience; }
      if (ent.coding) { p.coding = ent.coding; changed.push(t('f_coding', { v: t('c_' + ent.coding) })); }
      if (ent.schedule) { p.schedule = ent.schedule; }
      if (ent.time) p.time = ent.time;
      if (ent.learningPreference) p.learningPreference = ent.learningPreference;
      if (ent.language) p.language = ent.language;
      // review P2-07: "for me / mere liye" or a self-stated adult age ends a child pathway that an earlier turn opened
      if ((ent.forSelf && !ent.forChild) || (ent.selfAge && ent.selfAge >= 18)) clearChildPathway(p);
      if (ent.goal === 'learn_for_kids' && !ent.forChild && !p.forChild) { p.forChild = true; p.audience = 'child'; if (!p.interests || !p.interests.length) p.interests = ['kids_coding']; } // the goal chip is a child cue too (review P1-04)
      if (ent.forChild) { p.forChild = true; p.audience = 'child'; delete p.selfAge; if (!p.goal) p.goal = 'learn_for_kids'; if (!p.interests || !p.interests.length) p.interests = ['kids_coding']; }
      if (ent.childAge) { p.childAge = ent.childAge; if (ent.childAge > 16 && !p.forChild) { /* teen without 'child' cue: treat as a regular learner */ } changed.push(t('f_child', { v: ent.childAge })); }
      if (ent.selfAge && !ent.forChild) { p.selfAge = ent.selfAge; changed.push(t('f_age', { v: ent.selfAge })); }
      if (ent.minorCue) p.minorCue = true;
      if (ent.city) { S.city = ent.city; }
      if (ent.includeAboveBudget) p.includeAboveBudget = true;
      if (ent.wantsCheap) p.wantsCheap = true;
      return changed;
    }

    /* ---------------- rendering helpers ---------------- */
    function optionCard(o) {
      var reasons = (o.reasons || []).slice(0, 3).map(function (r) { var k = 'r_' + r.code; var s = T[L()][k] || T.en[k]; return s ? fmt(s, { goal: labelGoal(r.goal), interest: labelInterest(r.interest), task: r.task }) : null; }).filter(Boolean);
      var cautions = (o.cautions || []).slice(0, 2).map(function (c) { var k = 'k_' + c.code; var s = T[L()][k] || T.en[k]; return s ? fmt(s, { text: c.text }) : null; }).filter(Boolean);
      var confirms = uniq((o.constraints || []).filter(function (c) { return c.status === 'NEEDS_CONFIRMATION'; }).map(function (c) { return t('cf_' + c.code); }));
      var mobile = o.device && o.device.mobile === 1 ? t('mobileOk') : o.device && o.device.mobile === 0 ? t('mobileNo') : t('mobileUnknown');
      return {
        id: o.courseId, name: o.name, simpleName: o.simpleName, academy: academyName(o.academyId), slot: o.slot, slotLabel: t('slot_' + o.slot) || o.slot, label: o.label, labelText: o.label ? t('lb_' + o.label) : null,
        fee: o.fee, feeText: '\u20b9' + inr(o.fee), regularFee: o.offerActive && o.regularFee > o.fee ? o.regularFee : null, duration: o.duration, level: o.level, mobile: mobile, coding: o.codingRequirement, freeDemo: !!o.freeDemo, placementSupport: !!o.placementSupport, placementTier: placementTier(o.courseId),
        explanation: o.explanation, reasons: reasons, cautions: cautions, confirmations: confirms, firstTask: o.firstPracticalTask, url: '/course-detail.html?id=' + o.courseId,
        blockedBy: o.blockedBy ? (t('blocked_' + o.blockedBy, { fee: inr(o.fee) }) || o.blockedBy) : null, overBudgetBy: o.overBudgetBy || null
      };
    }
    function courseLine(c) { // from index record
      var dev = c.dev ? t('dev_' + c.dev) : t('dev_unknown');
      return t('courseFacts', { course: c.n, fee: inr(c.fee), regular: c.off && c.reg > c.fee ? t('regularFmt', { v: inr(c.reg) }) : '', duration: c.dur, level: c.lvl, device: dev.charAt(0).toUpperCase() + dev.slice(1), coding: t(c.cr === 'none' ? 'noCoding' : c.cr === 'optional' ? 'codingOptional' : c.cr === 'light' ? 'codingLight' : 'codingCore'), demo: t(c.demo ? 'demoFmt' : 'noDemoFmt'), placement: placementText(c.id, 'fmt'), tax: kb.policies.tax }).replace(/\s+/g, ' ').trim();
    }
    function courseActions(id) {
      var c = courseById[id]; if (!c) return [];
      var a = [{ label: t('viewCourse'), action: 'view_course', courseId: id }];
      if (c.demo) a.push({ label: t('requestDemo'), action: 'open_demo', courseId: id });
      a.push({ label: t('roadmapFor'), send: null, action: 'roadmap', courseId: id });
      a.push({ label: t('readiness'), action: 'skill_gap', courseId: id });
      a.push({ label: t('askCounsellor'), action: 'handoff', courseId: id });
      return a;
    }
    function resolveCourse(parsed) {
      if (parsed.courseRefs && parsed.courseRefs.length) return parsed.courseRefs[0].id;
      if (S.lastCourseId) return S.lastCourseId;
      if (S.lastOptions.length) return S.lastOptions[0].id;
      return null;
    }
    function placementTier(id) { var c = courseById[id]; if (!c) return 'C'; if (c.kids) return 'D'; var m = (kb.policies && kb.policies.placementTierOf) || {}; return m[id] || (c.pl ? 'A' : 'C'); }
    function placementText(id, kind) { var tier = placementTier(id); if (kind === 'fmt') return t(tier === 'A' ? 'placementFmt' : tier === 'B' ? 'placementPrepFmt' : tier === 'D' ? 'placementKidsFmt' : 'noPlacementFmt'); return t(tier === 'A' ? 'placementIncluded' : tier === 'B' ? 'placementPrep' : tier === 'D' ? 'placementKids' : 'placementNot'); }
    function faqAnswer(intent) { var f = (kb.faq || []).filter(function (x) { return x.intents.indexOf(intent) !== -1; })[0]; return f ? { type: 'faq', id: f.id, text: f[L()] || f.en } : null; }

    /* ---------------- core: recommendation ---------------- */
    function recommendTurn(out, isUpdate) {
      var inp = engineInput(); var r;
      try { r = E.recommend(inp, index); } catch (e) { out.messages.push({ type: 'text', text: t('outOfScope') }); return out; }
      S.lastResult = { mode: r.mode, options: r.options.map(function (o) { return o.courseId; }), at: now() };
      S.leadIntent = 'considering';
      if (r.mode === 'discovery' && r.discovery && r.discovery.clusters && r.discovery.clusters.length) {
        var clusters = r.discovery.clusters.slice(0, 6).map(function (c) { return { interest: c.interest, label: labelInterest(c.interest), courseCount: c.courseCount, starter: c.starter ? optionCard(c.starter) : null }; });
        S.lastOptions = clusters.map(function (c) { return c.starter; }).filter(Boolean);
        out.messages.push({ type: 'text', text: t('discoveryIntro') });
        out.messages.push({ type: 'discovery', clusters: clusters });
        out.quickReplies = clusters.slice(0, 6).map(function (c) { return { label: labelInterest(c.interest), set: { interests: [c.interest] } }; }).concat([{ label: t('qr_talk'), action: 'handoff' }]);
        track('ai_course_discovery', { mode: 'discovery', clusters: clusters.length, lang: S.lang });
        return out;
      }
      if (!r.options.length) {
        var rec = r.recovery || {}; var lines = [t('noMatch')];
        if (rec.blockedBy && rec.blockedBy.budget) lines.push(t('nm_budget', { n: rec.blockedBy.budget }));
        if (rec.blockedBy && rec.blockedBy.device) lines.push(t('nm_device', { n: rec.blockedBy.device }));
        (rec.suggestions || []).forEach(function (s) { if (s.code === 'RAISE_BUDGET') lines.push(t('nm_raise', { target: inr(s.target), opens: s.opens })); if (s.code === 'TRY_ONLINE') lines.push(t('nm_online', { opens: s.opens })); if (s.code === 'DEVICE_ACCESS') lines.push(t('nm_device_access', { opens: s.opens })); });
        var near = (rec.nearMisses || []).slice(0, 3).map(optionCard);
        S.lastOptions = near;
        out.messages.push({ type: 'nomatch', text: lines.join(' '), nearTitle: near.length ? t('nm_near') : null, options: near });
        var qr = [];
        (rec.suggestions || []).forEach(function (s) { if (s.code === 'RAISE_BUDGET') qr.push({ label: '\u20b9' + inr(s.target), set: { budget: { max: s.target } } }); if (s.code === 'TRY_ONLINE') qr.push({ label: t('m_online'), set: { mode: 'online' } }); if (s.code === 'DEVICE_ACCESS') qr.push({ label: t('d_shared_computer'), set: { device: 'shared_computer' } }); });
        qr.push({ label: t('editAnswers'), action: 'edit' }); qr.push({ label: t('qr_talk'), action: 'handoff' });
        out.quickReplies = qr;
        track('ai_course_discovery', { mode: 'no_match', lang: S.lang });
        return out;
      }
      var cards = r.options.slice(0, 3).map(optionCard);
      S.lastOptions = cards; S.lastCourseId = cards[0].id;
      out.messages.push({ type: 'text', text: t(r.mode === 'nearest' ? 'resultsNearest' : 'resultsIntro', { total: total }) + (S.profile.forChild ? ' ' + (S.profile.childAge > 16 ? t('teenNote', { age: S.profile.childAge }) : S.profile.childAge && S.profile.childAge < 8 ? t('youngNote', { age: S.profile.childAge }) : t('childNote')) : (S.profile.selfAge && S.profile.selfAge < 18 ? ' ' + t('selfMinorNote') : '')) + (S.profile.budget && S.profile.budget.monthly ? ' ' + t('monthlyNote') : '') });
      out.messages.push({ type: 'options', mode: r.mode, options: cards, weak: !!r.weakMatch });
      var gapItems = (r.skillGap && r.skillGap.gaps ? r.skillGap.gaps : []).map(function (g) { if (g.text && !/^none\.?$/i.test(String(g.text).trim())) return g.text; var tpl = T[L()]['k_' + g.code] || T.en['k_' + g.code]; return tpl && !/\{text\}/.test(tpl) ? t('k_' + g.code) : null; }).filter(Boolean);
      if (gapItems.length) out.messages.push({ type: 'text', text: t('sg_gaps', { items: gapItems.join('; ') }) });
      var qr2 = [];
      if (cards.length >= 2) qr2.push({ label: t('compareThese'), action: 'compare', courseIds: cards.map(function (c) { return c.id; }) });
      if (cards[0].freeDemo) qr2.push({ label: t('requestDemo'), action: 'open_demo', courseId: cards[0].id });
      qr2.push({ label: t('roadmapFor'), action: 'roadmap', courseId: cards[0].id });
      if (!S.profile.includeAboveBudget && S.profile.budget && S.profile.budget.max) qr2.push({ label: t('showAbove'), set: { includeAboveBudget: true } });
      qr2.push({ label: t('editAnswers'), action: 'edit' }); qr2.push({ label: t('qr_talk'), action: 'handoff' });
      out.quickReplies = qr2;
      track('ai_recommendation_view', { mode: r.mode, count: cards.length, best: cards[0].id, label: cards[0].label || '', lang: S.lang });
      return out;
    }

    function compareTurn(out, ids) {
      ids = uniq(ids.filter(function (id) { return courseById[id]; })).slice(0, 3);
      if (ids.length < 2) { out.messages.push({ type: 'text', text: t('compareNeedTwo') }); return out; }
      var rows = E.compare(ids, index).map(optionCard);
      S.lastOptions = rows; S.compareIds = ids;
      out.messages.push({ type: 'text', text: t('compareIntro') });
      out.messages.push({ type: 'compare', options: rows, openLabel: t('openCompare'), courseIds: ids });
      out.quickReplies = rows.map(function (r) { return { label: t('roadmapFor') + ': ' + (r.simpleName || r.name), action: 'roadmap', courseId: r.id }; }).concat([{ label: t('qr_talk'), action: 'handoff' }]);
      track('ai_course_compare', { count: ids.length, ids: ids.join(','), lang: S.lang });
      return out;
    }

    function roadmapTurn(out, id) {
      var c = courseById[id]; if (!c) { out.messages.push({ type: 'text', text: t('compareNeedTwo') }); return Promise.resolve(out); }
      var fetchDetail = deps.fetchDetail;
      var p = fetchDetail ? fetchDetail(id) : Promise.resolve(null);
      return Promise.resolve(p).then(function (detail) {
        var rm = detail ? E.roadmap(detail) : null;
        if (!rm) { out.messages.push({ type: 'text', text: courseLine(c) + ' ' + t('firstTask', { v: c.first || '' }) }); out.quickReplies = courseActions(id).filter(function (a) { return a.action !== 'roadmap'; }); return out; }
        var stages = (rm.stages || []).slice(0, 8).map(function (s) { return { n: s.order, title: s.title, focus: s.focus || null, lessons: s.lessons || null }; });
        var nextIds = Array.isArray(rm.nextSteps) ? rm.nextSteps : (rm.nextSteps && rm.nextSteps.courses) || [];
        var nextNames = nextIds.map(function (nid) { return typeof nid === 'string' && courseById[nid] ? courseById[nid].n : (typeof nid === 'string' ? nid : null); }).filter(Boolean).slice(0, 3);
        var confirmLabels = uniq((rm.confirmations || []).map(function (k) { k = String(k); if (/software/i.test(k)) return t('cf_software'); if (/weeklyhours|batchtiming|schedule/i.test(k)) return t('cf_schedule'); if (/language/i.test(k)) return t('cf_language'); if (/device/i.test(k)) return t('cf_device'); return null; }).filter(Boolean));
        out.messages.push({ type: 'roadmap', course: c.n, courseId: id, intro: t('roadmapIntro', { course: c.n, duration: rm.duration, hours: rm.guidedHours, weekly: rm.indicativeWeeklyHours }), firstTask: rm.firstPracticalTask, stages: stages, projects: (Array.isArray(rm.projects) ? rm.projects : []).slice(0, 4), nextSteps: nextNames, notCovered: (Array.isArray(rm.notCovered) ? rm.notCovered : []).slice(0, 3), careers: (Array.isArray(rm.careers) ? rm.careers : []).slice(0, 4), careersNote: t('roadmapCareers', { v: '' }).replace(/:\s*$/, ''), certification: typeof rm.certification === 'string' ? rm.certification : kb.policies.certificate, confirmations: confirmLabels });
        out.quickReplies = courseActions(id).filter(function (a) { return a.action !== 'roadmap'; });
        track('ai_course_detail_click', { course_id: id, view: 'roadmap', lang: S.lang });
        return out;
      }).catch(function () { out.messages.push({ type: 'text', text: courseLine(c) }); return out; });
    }

    function skillGapTurn(out, id) {
      var c = courseById[id]; if (!c) return out;
      var opt = E.compare([id], index)[0]; var p = E.normaliseProfile(engineInput(), index);
      var sg = E.skillGap(opt, p, index) || {};
      var lines = [t('skillIntro', { course: c.n })];
      if (sg.ready && sg.ready.length) lines.push(t('sg_ready', { items: sg.ready.map(function (r) { return t('sg_' + r.code) || r.code; }).join(', ') }));
      var sgItems = (sg.gaps || []).map(function (g) { if (g.text && !/^none\.?$/i.test(String(g.text).trim())) return g.text; var tpl = T[L()]['k_' + g.code] || T.en['k_' + g.code]; return tpl && !/\{text\}/.test(tpl) ? t('k_' + g.code) : null; }).filter(Boolean);
      if (sgItems.length) lines.push(t('sg_gaps', { items: sgItems.join('; ') }));
      if (sg.preparatoryCourses && sg.preparatoryCourses.length) lines.push(t('sg_prep', { items: sg.preparatoryCourses.map(function (pid) { return courseById[pid] ? courseById[pid].n : pid; }).join(', ') }));
      if (sg.firstPracticalTask) lines.push(t('sg_first', { v: sg.firstPracticalTask }));
      out.messages.push({ type: 'skillgap', courseId: id, text: lines.join(' '), gaps: sg.gaps || [], ready: sg.ready || [], preparatory: sg.preparatoryCourses || [] });
      out.quickReplies = courseActions(id).filter(function (a) { return a.action !== 'skill_gap'; });
      return out;
    }

    /* ---------------- handoff summary (student-approved, editable) ---------------- */
    function summaryText(lang) {
      var d = T[lang === 'hi' ? 'hi' : 'en']; var p = S.profile; var lines = [d.s_header, ''];
      var lab = function (k, v) { if (v) lines.push(k + ': ' + v); };
      lab(d.s_goal, p.goal ? ((kb.labels.goals[p.goal] || {})[lang === 'hi' ? 'hi' : 'en'] || p.goal) : (p.undecided ? d.qr_undecided : null));
      lab(d.s_interests, p.interests && p.interests.length ? p.interests.map(function (i) { return (kb.labels.interests[i] || {})[lang === 'hi' ? 'hi' : 'en'] || i; }).join(', ') : null);
      lab(d.s_budget, p.budget ? (p.budget.flexible ? d.f_budget_flex : (p.budget.max ? '\u20b9' + inr(p.budget.max) : null)) : null);
      lab(d.s_device, p.device ? d['d_' + p.device] : null);
      lab(d.s_mode, p.mode ? d['m_' + p.mode] : null);
      lab(d.s_level, p.experience ? d['e_' + p.experience] : null);
      lab(d.s_schedule, p.schedule ? (lang === 'hi' ? { weekend: '\u0935\u0940\u0915\u0947\u0902\u0921', weekday: '\u0938\u092a\u094d\u0924\u093e\u0939 \u0915\u0947 \u0926\u093f\u0928 \u0936\u093e\u092e', flexible: '\u0932\u091a\u0940\u0932\u093e' } : { weekend: 'weekends', weekday: 'weekday evenings', flexible: 'flexible' })[p.schedule] : null);
      if (p.forChild) lines.push(fmt(d.s_child, { v: p.childAge || '-' }));
      lab(d.s_city, S.city ? (S.city.city || S.city) : null);
      if (S.lastOptions.length) lab(d.s_options, S.lastOptions.slice(0, 3).map(function (o) { return o.name + ' (\u20b9' + inr(o.fee) + ', ' + o.duration + ')'; }).join('; '));
      if (S.questions.length) lab(d.s_questions, uniq(S.questions).slice(0, 3).join('; '));
      lines.push(''); lines.push(d.s_intent + ': ' + d.s_intent_v + '.');
      return lines.join('\n');
    }
    function handoffTurn(out, courseId) {
      S.leadIntent = 'ready_to_talk';
      var course = courseId ? courseById[courseId] : (S.lastOptions[0] ? courseById[S.lastOptions[0].id] : null);
      out.messages.push({ type: 'text', text: t('handoffIntro') });
      out.messages.push({ type: 'handoff', summaryEn: summaryText('en'), summaryHi: summaryText('hi'), lang: S.lang, courseId: course ? course.id : null, courseName: course ? course.n : null, demoEligible: !!(course && course.demo), phone: kb.institution.contact.phone, phoneTel: kb.institution.contact.phoneTel, whatsapp: kb.institution.contact.whatsapp, hours: (L() === 'hi' && kb.institution.contact.hoursHi) || kb.institution.contact.hours, labels: { whatsapp: t('openWhatsApp'), call: t('callUs', { phone: kb.institution.contact.phone }), counselling: t('bookCounselling'), demo: t('requestDemo') }, leadIntent: S.leadIntent });
      out.quickReplies = [];
      track('ai_human_handoff', { stage: 'summary_shown', course_id: course ? course.id : '', lead_intent: S.leadIntent, lang: S.lang });
      return out;
    }

    function clearChildPathway(p) { delete p.forChild; delete p.childAge; delete p.minorCue; if (p.audience === 'child') delete p.audience; if (p.goal === 'learn_for_kids') delete p.goal; if (p.interests) { p.interests = p.interests.filter(function (i) { return i !== 'kids_coding'; }); } S.lastResult = null; }

    /* ---------------- optional AI explanation ---------------- */
    // 05G §14 (review P1-04, P2-01..03): any sign that the conversation is, or may be, about a learner under 18 keeps it
    // local — profile flags, a self-stated or stated age under 18, a school/class cue, the children's goal or interest,
    // the audience, a children's course among the ones being explained, or an age pattern in the message itself.
    // The server applies the same rule independently (lib/ai/minor.mjs).
    function minorPathway(courseIds, rawText) {
      var p = S.profile;
      if (p.forChild || p.minorCue || (p.childAge && p.childAge < 18) || (p.selfAge && p.selfAge < 18)) return true;
      if (p.goal === 'learn_for_kids' || p.audience === 'child' || p.audience === 'school_student') return true;
      if ((p.interests || []).indexOf('kids_coding') !== -1) return true;
      if ((courseIds || []).some(function (id) { var c = courseById[id]; return !!(c && c.kids); })) return true;
      if (rawText && typeof nlu.ageSignals === 'function') { var a = nlu.ageSignals(rawText); if (a.minorCue || (a.anyAge && a.anyAge < 18)) return true; }
      return false;
    }
    function maybeExplain(out, parsed, courseIds) {
      if (!S.consent || typeof deps.explain !== 'function') return Promise.resolve(out);
      if (minorPathway(courseIds, parsed.raw)) { track('ai_local_fallback', { reason: 'minor_pathway', lang: S.lang }); return Promise.resolve(out); }
      var payload = { message: parsed.raw, lang: parsed.lang === 'hinglish' && S.lang !== 'hi' ? 'hinglish' : S.lang, prefs: publicPrefs(), courseIds: (courseIds || []).slice(0, 3) };
      // review P1-11: the deterministic answer is returned at once; the explanation arrives later through `out.pendingAi`
      // (an array of extra messages, or null). Review P1-09: a withdrawal while the request is in flight drops the reply.
      out.pendingAi = Promise.resolve().then(function () { return deps.explain(payload); }).then(function (res) {
        if (!S.consent) { track('ai_local_fallback', { reason: 'consent_withdrawn', lang: S.lang }); return null; }
        if (res && res.status === 'ok' && res.reply) { var extra = [{ type: 'text', text: res.reply, ai: true, provider: res.provider || null, note: t('aiNote') }]; if (res.followUp) extra.push({ type: 'text', text: res.followUp, ai: true }); track('ai_explanation_shown', { provider: res.provider || '', lang: S.lang }); extra.forEach(function (m) { remember('bot', m.text); }); return extra; }
        track(res && (res.reason === 'quota_exhausted') ? 'ai_quota_exhausted' : res && (res.reason === 'provider_unavailable' || res.reason === 'not_configured' || res.reason === 'disabled') ? 'ai_provider_unavailable' : 'ai_local_fallback', { reason: res ? (res.reason || res.status || 'none') : 'no_response', lang: S.lang });
        return null;
      }).catch(function () { track('ai_local_fallback', { reason: 'network', lang: S.lang }); return null; });
      return Promise.resolve(out);
    }
    function publicPrefs() { var p = S.profile; var o = {}; ['goal', 'device', 'mode', 'experience', 'background', 'audience', 'coding', 'schedule', 'language', 'time'].forEach(function (k) { if (p[k]) o[k] = p[k]; }); if (p.interests && p.interests.length) o.interests = p.interests.slice(0, 3); if (p.budget && p.budget.max) o.budget = p.budget.max; if (p.forChild) { o.forChild = true; if (p.childAge >= 4 && p.childAge <= 18) o.ageBand = p.childAge <= 12 ? 'child_8_12' : 'teen_13_16'; } if (p.undecided) o.undecided = true; return o; }

    /* ---------------- turn handling ---------------- */
    function askNext(out) {
      var q = nextQuestion();
      if (!q) return recommendTurn(out);
      S.expect = q.expect;
      out.messages.push({ type: 'text', text: t(q.key, q.params) });
      out.quickReplies = q.quick || [];
      return out;
    }
    function start() {
      var out = { messages: [], quickReplies: [], events: [] };
      var ctx = deps.context || {};
      if (ctx.courseId && courseById[ctx.courseId]) { S.lastCourseId = ctx.courseId; out.messages.push({ type: 'text', text: t('welcomeCourse', { course: courseById[ctx.courseId].n }) }); out.quickReplies = [{ label: t('qr_fees'), send: t('qr_fees') }, { label: t('readiness'), action: 'skill_gap', courseId: ctx.courseId }, { label: t('roadmapFor'), action: 'roadmap', courseId: ctx.courseId }, { label: t('qr_find'), action: 'find' }, { label: t('qr_talk'), action: 'handoff', courseId: ctx.courseId }]; }
      else if (ctx.compareIds && ctx.compareIds.length >= 2) { out.messages.push({ type: 'text', text: t('welcomeCompare', { n: ctx.compareIds.length }) }); out.quickReplies = [{ label: t('qr_find'), action: 'find' }, { label: t('compareThese'), action: 'compare', courseIds: ctx.compareIds }, { label: t('qr_talk'), action: 'handoff' }]; }
      else if (ctx.page === 'zero_results') { out.messages.push({ type: 'text', text: t('welcomeZero', { total: total }) }); out.quickReplies = [{ label: t('qr_undecided'), set: { undecided: true } }, { label: t('qr_talk'), action: 'handoff' }]; }
      else if (ctx.city) { out.messages.push({ type: 'text', text: t('welcomeCity', { city: ctx.city.city || ctx.city }) }); out.quickReplies = [{ label: t('qr_find'), action: 'find' }, { label: t('qr_undecided'), set: { undecided: true } }, { label: t('qr_talk'), action: 'handoff' }]; }
      else { out.messages.push({ type: 'text', text: t('welcome', { name: (typeof deps.assistantName === 'function' ? deps.assistantName() : deps.assistantName) || 'Nova Skills Career Advisor' }) }); out.quickReplies = [{ label: t('qr_find'), action: 'find' }, { label: t('qr_undecided'), set: { undecided: true } }, { label: t('qr_fees'), send: t('qr_fees') }, { label: t('qr_demo'), send: t('qr_demo') }, { label: t('qr_talk'), action: 'handoff' }]; }
      out.quickReplies.push(S.lang === 'hi' ? { label: t('qr_english'), action: 'lang', lang: 'en' } : { label: t('qr_hindi'), action: 'lang', lang: 'hi' });
      return out;
    }

    function handle(input) {
      var out = { messages: [], quickReplies: [], events: [] };
      S.turns++;
      if (S.turns === 1) track('ai_conversation_start', { lang: S.lang, page: S.page || '' });
      if (input && typeof input === 'object') {
        track('ai_quick_reply_select', { action: input.action || (input.set ? 'set:' + Object.keys(input.set).join('+') : 'send'), lang: S.lang });
        if (input.action === 'lang') { setLang(input.lang); out.messages.push({ type: 'text', text: t('langSwitched') }); return Promise.resolve(S.lastOptions.length ? out : askOrWelcome(out)); }
        if (input.action === 'find') return Promise.resolve(askNext(out));
        if (input.action === 'handoff') return Promise.resolve(handoffTurn(out, input.courseId));
        if (input.action === 'compare') return Promise.resolve(compareTurn(out, (input.courseIds && input.courseIds.length >= 2) ? input.courseIds : (S.compareIds.length >= 2 ? S.compareIds : S.lastOptions.map(function (o) { return o.id; }))));
        if (input.action === 'roadmap') return roadmapTurn(out, input.courseId || S.lastCourseId);
        if (input.action === 'skill_gap') return Promise.resolve(skillGapTurn(out, input.courseId || S.lastCourseId));
        if (input.action === 'edit') { S.expect = null; out.messages.push({ type: 'profile', fields: editableProfile(), text: t('editAnswers') }); out.quickReplies = [{ label: t('qr_find'), action: 'find' }]; return Promise.resolve(out); }
        if (input.action === 'restart') return Promise.resolve(resetTurn(out));
        if (input.action === 'reask') { var slot = String(input.slot || ''); if (slot === 'interests') { S.profile.interests = []; delete S.profile.undecided; } else if (['goal', 'budget', 'device', 'mode', 'experience', 'schedule'].indexOf(slot) !== -1) delete S.profile[slot]; S.pendingBudget = null; S.lastResult = null; return Promise.resolve(askNext(out)); }
        if (input.set) { var changedQ = apply(input.set, false); if (changedQ.length) out.messages.push({ type: 'text', text: t('noted', { items: changedQ.join(', ') }) }); return Promise.resolve(S.lastResult && ready() ? recommendTurn(out, true) : askNext(out)); }
        if (input.send) input = input.send; else return Promise.resolve(out);
      }
      var text = String(input || '').slice(0, 1000);
      remember('user', text);
      var parsed = nlu.parse(text, { index: index, expect: S.expect, lastCourseId: S.lastCourseId, preferIds: S.lastOptions.map(function (o) { return o.id; }).concat(S.compareIds, S.lastCourseId ? [S.lastCourseId] : []) });
      if (parsed.intent === 'course_discovery' && !parsed.entities.interests.length && parsed.courseRefs.length && !parsed.entities.undecided) { var refC = courseById[parsed.courseRefs[0].id]; var refInts = refC && refC.int ? (Array.isArray(refC.int) ? refC.int : String(refC.int).split(',')) : []; if (refInts.length) parsed.entities.interests = [refInts[0]]; }
      if (parsed.intent === 'correction' && !parsed.entities.interests.length && parsed.courseRefs.length) { var refC2 = courseById[parsed.courseRefs[0].id]; var refInts2 = refC2 && refC2.int ? (Array.isArray(refC2.int) ? refC2.int : String(refC2.int).split(',')) : []; if (refInts2.length) parsed.entities.interests = [refInts2[0]]; }
      parsed.raw = text;
      if (parsed.lang === 'hi' && S.lang !== 'hi' && !parsed.entities.language) { /* auto-follow Devanagari input */ setLang('hi'); }
      var intent = parsed.intent; var ent = parsed.entities;
      track('ai_intent', { intent: intent, lang: parsed.lang });

      if (intent === 'empty') { if (text.trim()) { out.messages.push({ type: 'text', text: t('emptyInput') }); out.quickReplies = start().quickReplies; } return Promise.resolve(out); }
      if (intent === 'abuse') { out.messages.push({ type: 'text', text: t('abuse') }); out.quickReplies = start().quickReplies; return Promise.resolve(out); }
      if (intent === 'identity') { out.messages.push({ type: 'text', text: t('identity') }); out.quickReplies = start().quickReplies; return Promise.resolve(out); }
      if (intent === 'restart') return Promise.resolve(resetTurn(out));
      if (intent === 'switch_language') { setLang(ent.language === 'hindi' ? 'hi' : 'en'); out.messages.push({ type: 'text', text: t('langSwitched') }); return Promise.resolve(S.lastOptions.length ? out : askOrWelcome(out)); }
      if (intent === 'human_handoff') return Promise.resolve(handoffTurn(out, resolveCourse(parsed)));

      /* pending clarifications */
      if (S.expect === 'budget_period') {
        var lowT = text.toLowerCase();
        var saysMonthly = /\b(month|monthly|mahine|mahina|mahino|per month|pm)\b|\u092e\u0939\u0940\u0928|\u092e\u093e\u0939/.test(lowT);
        var saysTotal = /\b(total|whole|overall|kul|pura|poora|one ?time|ek baar|full|lump ?sum)\b|\u0915\u0941\u0932|\u092a\u0942\u0930\u093e|\u092a\u0942\u0930\u0947|\u090f\u0915 \u092c\u093e\u0930/.test(lowT);
        var numM = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazar|hazaar|hajar|lakh|lac)?\b/i.exec(text); var newN = null;
        if (numM) { newN = Number(numM[1].replace(/,/g, '')); if (numM[2]) newN *= /^(k|thousand|hazar|hazaar|hajar)$/i.test(numM[2]) ? 1000 : 100000; if (!(newN >= 500 && newN <= 500000)) newN = null; }
        if (newN) { ent.budget = { raw: newN, max: saysMonthly && !saysTotal ? null : newN, period: saysMonthly && !saysTotal ? 'monthly' : 'total', confirmedMonthly: saysMonthly && !saysTotal }; delete ent.budgetPeriod; }
        else if (saysMonthly && !saysTotal) ent.budgetPeriod = 'monthly';
        else if (saysTotal || intent === 'affirm') ent.budgetPeriod = 'total';
        else if (intent === 'deny') ent.budgetPeriod = 'monthly';
        if ((ent.budget || ent.budgetPeriod) && ['restart', 'human_handoff', 'switch_language', 'identity'].indexOf(intent) === -1) intent = 'course_discovery';
      }
      if (S.expect === 'child_age' && !ent.childAge) { var m = /\b(\d{1,2})\b/.exec(text); if (m && +m[1] >= 3 && +m[1] <= 19) ent.childAge = +m[1]; }
      /* a question about a course does not change the student's own mode / device / schedule ("is it online?" is not "I want online") */
      var INFO_Q = ['fee_question', 'emi_question', 'refund_question', 'demo_request', 'placement_question', 'govt_recognition', 'certificate_question', 'location_question', 'online_question', 'schedule_question', 'language_question', 'trainer_question', 'scholarship_question', 'device_question', 'about_institute', 'course_details', 'roadmap', 'skill_gap', 'internship_question', 'deadline_question', 'rating_question', 'free_course_question'];
      var ownsCue = /\b(i have|i've|i ve|mere paas|mere pass|maine|i use|i own|i prefer|i want|i can|chahiye|prefer|pasand|laptop hai|phone hai|mobile hai|only|sirf|i am|i'm|main|mai|hu|hun|hoon|my phone|my mobile|my laptop|my computer|mere phone|mere mobile|mere laptop|apne phone|apne laptop)\b|\u092e\u0947\u0930\u0947 \u092a\u093e\u0938|\u091a\u093e\u0939\u093f\u090f|\u0939\u0948 \u092e\u0947\u0930\u0947/i.test(text);
      if ((parsed.isQuestion || /\?/.test(text)) && !ownsCue && (INFO_Q.indexOf(intent) !== -1 || parsed.courseRefs.length)) { delete ent.mode; delete ent.device; delete ent.schedule; delete ent.experience; }

      if (!ent.budget && !S.profile.budget && S.expect !== 'child_age' && S.expect !== 'budget_period') { var bareM = /^\s*(?:rs\.?|\u20b9|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazar|hazaar|hajar|lakh|lac)?\s*(?:rs|rupees|rupay|rupaye|\u0930\u0941\u092a\u092f\u0947|\u0930\u0941|tak|only|max)?\s*$/i.exec(text); if (bareM) { var bareN = Number(bareM[1].replace(/,/g, '')); if (bareM[2]) bareN *= /^(k|thousand|hazar|hazaar|hajar)$/i.test(bareM[2]) ? 1000 : 100000; if (bareN >= 500 && bareN <= 500000) { ent.budget = { raw: bareN, max: bareN, period: 'total' }; if (intent === 'out_of_scope' || intent === 'course_details') intent = 'course_discovery'; } } }
      var isCorrection = intent === 'correction';
      var changed = apply(ent, isCorrection);
      if (changed.length) out.messages.push({ type: 'text', text: t(isCorrection ? 'updated' : 'noted', { items: changed.join(', ') }) });

      /* informational intents: answered locally from the knowledge file / index; several at once are allowed */
      var infoIntents = parsed.intents.filter(function (i) { return ['fee_question', 'emi_question', 'refund_question', 'demo_request', 'placement_question', 'govt_recognition', 'certificate_question', 'location_question', 'online_question', 'schedule_question', 'language_question', 'trainer_question', 'scholarship_question', 'device_question', 'about_institute', 'kids_question', 'skill_gap', 'roadmap', 'course_details', 'compare', 'counselling_question', 'internship_question', 'deadline_question', 'rating_question', 'free_course_question'].indexOf(i) !== -1; });
      if (infoIntents.indexOf(intent) === -1 && ['course_discovery', 'undecided', 'correction', 'affirm', 'deny', 'greeting', 'thanks', 'out_of_scope'].indexOf(intent) !== -1) infoIntents = [];
      if (intent === 'compare' || (intent !== 'course_discovery' && parsed.courseRefs.length >= 2 && parsed.intents.indexOf('compare') !== -1)) {
        var ids = parsed.courseRefs.map(function (r) { return r.id; }); if (ids.length < 2) ids = ids.concat(S.lastOptions.map(function (o) { return o.id; })); if (ids.length < 2) ids = ids.concat(S.compareIds);
        compareTurn(out, ids); return maybeExplain(out, parsed, ids.slice(0, 3));
      }
      if (intent === 'roadmap') return roadmapTurn(out, resolveCourse(parsed));
      if (intent === 'skill_gap') { var sid = resolveCourse(parsed); if (sid) { skillGapTurn(out, sid); return maybeExplain(out, parsed, [sid]); } var fp = faqAnswer('prerequisite_question'); if (fp) { out.messages.push(fp); out.quickReplies = [{ label: t('qr_find'), action: 'find' }, { label: t('qr_talk'), action: 'handoff' }]; return Promise.resolve(out); } return Promise.resolve(askNext(out)); }

      if (infoIntents.length) {
        var answered = 0;
        var cid = resolveCourse(parsed); var c = cid ? courseById[cid] : null;
        infoIntents.slice(0, 3).forEach(function (i) {
          S.questions.push(i.replace(/_question$/, '').replace(/_/g, ' '));
          if (i === 'fee_question' && c) { out.messages.push({ type: 'text', text: t('feeCourse', { course: c.n, fee: inr(c.fee), regular: c.off && c.reg > c.fee ? t('regularFmt', { v: inr(c.reg) }) : '', tax: kb.policies.tax }) }); answered++; return; }
          if (i === 'demo_request') { if (c) { out.messages.push({ type: 'text', text: t(c.demo ? 'demoCourse' : 'demoNoCourse', { course: c.n }) }); out.quickReplies.push(c.demo ? { label: t('requestDemo'), action: 'open_demo', courseId: c.id } : { label: t('bookCounselling'), action: 'handoff', courseId: c.id }); track('ai_demo_request', { course_id: c.id, eligible: c.demo ? 1 : 0, stage: 'offered', lang: S.lang }); } else { var f0 = faqAnswer('demo_request'); if (f0) out.messages.push(f0); out.messages.push({ type: 'text', text: t('demoWhich') }); } answered++; return; }
          if (i === 'placement_question' && c) { out.messages.push({ type: 'text', text: t('placementCourse', { course: c.n, v: placementText(c.id, 'text') }) }); answered++; return; }
          if (i === 'device_question' && (c || S.compareIds.length >= 2)) { var devIds = !parsed.courseRefs.length && S.compareIds.length >= 2 ? S.compareIds : [c.id]; devIds.forEach(function (did) { var dc = courseById[did]; if (dc) out.messages.push({ type: 'text', text: t(dc.dev === 'smartphone_ok' ? 'deviceCourseShort' : 'deviceCourse', { course: dc.n, min: t('dev_' + (dc.dev || 'unknown')), mobile: dc.mob === 1 ? t('mobileOk') : dc.mob === 0 ? t('mobileNo') : t('mobileUnknown') }) }); }); answered++; return; }
          if (i === 'schedule_question' && c) { out.messages.push({ type: 'text', text: t('scheduleCourse', { course: c.n, duration: c.dur, hours: c.h || '-' }) }); answered++; return; }
          var cityRef = ent.city || (/\b(near me|my city|mere? (shehar|sheher|sahar|city)|yahan|yaha|idhar|hamare (shehar|city))\b|\u092e\u0947\u0930\u0947 \u0936\u0939\u0930|\u092f\u0939\u093e\u0901|\u092f\u0939\u093e\u0902/i.test(text) ? S.city : null);
          if (i === 'location_question' && cityRef && cityRef.city !== 'Siddharth Nagar') { out.messages.push({ type: 'text', text: t('locationCity', { city: cityRef.city }) }); answered++; return; }
          if (i === 'course_details' && c) { out.messages.push({ type: 'text', text: courseLine(c) }); S.lastCourseId = c.id; out.quickReplies = courseActions(c.id); track('ai_course_detail_click', { course_id: c.id, view: 'facts', lang: S.lang }); answered++; return; }
          var f = faqAnswer(i); if (f) { out.messages.push(f); answered++; }
        });
        if (!answered) out.messages.push({ type: 'text', text: t('outOfScope') });
        if (!out.quickReplies.length) out.quickReplies = S.lastOptions.length ? [{ label: t('qr_talk'), action: 'handoff' }, { label: t('editAnswers'), action: 'edit' }] : [{ label: t('qr_find'), action: 'find' }, { label: t('qr_talk'), action: 'handoff' }];
        return maybeExplain(out, parsed, c ? [c.id] : []);
      }

      if (intent === 'greeting') { out.messages.push({ type: 'text', text: t('greeting') }); out.quickReplies = start().quickReplies; return Promise.resolve(out); }
      if (intent === 'thanks') { out.messages.push({ type: 'text', text: t('thanks') }); out.quickReplies = [{ label: t('qr_talk'), action: 'handoff' }]; return Promise.resolve(out); }
      if (intent === 'out_of_scope' && !changed.length) {
        out.messages.push({ type: 'text', text: t('outOfScope') }); out.quickReplies = start().quickReplies;
        return maybeExplain(out, parsed, S.lastOptions.slice(0, 2).map(function (o) { return o.id; }));
      }
      if ((intent === 'affirm' || intent === 'deny') && !changed.length) {
        if (S.expect && S.expect !== 'budget_period') return Promise.resolve(askNext(out));
        out.messages.push({ type: 'text', text: t(intent === 'affirm' ? 'affirmNoContext' : 'denyNoContext') }); out.quickReplies = start().quickReplies; return Promise.resolve(out);
      }
      /* discovery flow: ask the next question or recommend */
      S.expect = null;
      if (ready()) { recommendTurn(out, isCorrection || !!S.lastResult); return maybeExplain(out, parsed, S.lastOptions.slice(0, 3).map(function (o) { return o.id; })); }
      return Promise.resolve(askNext(out));
    }
    function askOrWelcome(out) { var w = start(); out.messages = out.messages.concat(w.messages); out.quickReplies = w.quickReplies; return out; }
    function resetTurn(out) { var lang = S.lang; S = fresh(); S.lang = lang; out.messages.push({ type: 'text', text: t('restart') }); out.quickReplies = start().quickReplies; track('ai_conversation_clear', { lang: S.lang }); return out; }
    function editableProfile() { var p = S.profile; return { goal: p.goal || null, interests: p.interests || [], budget: p.budget || null, device: p.device || null, mode: p.mode || null, experience: p.experience || null, schedule: p.schedule || null, forChild: !!p.forChild, childAge: p.childAge || null }; }
    function setLang(l) { S.lang = l === 'hi' ? 'hi' : 'en'; }
    function setConsent(b) { S.consent = !!b; }
    function getState() { return { lang: S.lang, consent: S.consent, profile: clone(S.profile), lastCourseId: S.lastCourseId, compareIds: S.compareIds.slice(), city: S.city, leadIntent: S.leadIntent, turns: S.turns, expect: S.expect, lastOptions: S.lastOptions.map(function (o) { return o.id; }) }; }
    function restore(state) { if (!state) return; S.lang = state.lang === 'hi' ? 'hi' : 'en'; S.consent = !!state.consent; S.profile = clone(state.profile || {}); S.lastCourseId = state.lastCourseId || S.lastCourseId; S.compareIds = state.compareIds || []; S.city = state.city || S.city; S.leadIntent = state.leadIntent || 'exploring'; }
    function reset() { var lang = S.lang; S = fresh(); S.lang = lang; }

    return { start: start, handle: handle, reset: reset, setLang: setLang, setConsent: setConsent, getState: getState, restore: restore, summary: summaryText, strings: function () { return T[L()]; }, version: VERSION };
  }

  return { create: create, version: VERSION, strings: T, inr: inr };
});
