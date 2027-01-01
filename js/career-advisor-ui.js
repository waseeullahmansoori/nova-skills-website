/* ============================================================================
   Nova Skills Career Advisor — interface controller (Phase 04C)
   Depends on: js/advisor-index.js (window.NS_ADVISOR_INDEX), js/career-advisor-engine.js (window.NovaAdvisorEngine),
   optionally components.js (openCounsellingModal, openDemoModal, NovaAnalytics).
   - Adaptive questionnaire, nothing pre-selected, Back / Edit / Restart / Resume.
   - English + Hindi interface (selections preserved on switch). Official course names stay in English.
   - Versioned session storage; no answers in URLs; restoring never submits an enquiry.
   - Deterministic engine renders results; per-course detail JSON is fetched on demand only.
   - Optional AI explanations stay disabled unless window.NS_ADVISOR_CONFIG.aiExplanations === true (see 15_AI_INTEGRATION_STATUS).
   ============================================================================ */
var NS_CAMPUS_TEXT = (typeof window !== 'undefined' && window.NS_CANONICAL_META && window.NS_CANONICAL_META.institution && window.NS_CANONICAL_META.institution.classroomCities) || 'Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar';
(function () {
  'use strict';
  var STATE_KEY = 'ns_career_advisor_v1';
  var LANG_KEY = 'ns_advisor_lang';
  var STATE_VERSION = 1;
  var WA_NUMBER = '919695904440'; // verified admissions WhatsApp (data/institutional-facts.json contact.whatsapp)
  var CFG = window.NS_ADVISOR_CONFIG || {};
  var ENGINE = window.NovaAdvisorEngine;
  var INDEX = window.NS_ADVISOR_INDEX;
  var detailCache = {};
  var lang = 'en';
  var state = { v: STATE_VERSION, indexVersion: INDEX ? INDEX.v : null, answers: {}, step: 0, view: 'landing', compare: [], showAbove: false, wa: { alt: false, mode: false, budget: false, q: '' } };
  var lastResult = null; var lastMore = []; var rankedRows = []; var detailNum = 0;
  var firedEvents = {};

  /* ---------------- i18n ---------------- */
  var T = {
    en: {
      advisor: 'Nova Skills Career Advisor', free: 'Free', step: 'Question {n} of {t}', back: 'Back', next: 'Continue', skip: 'Skip this question', results: 'See my results', restart: 'Restart', restartConfirm: 'Clear your answers and start again?', edit: 'Edit answers', editThis: 'Edit', resume: 'Resume my answers', startNew: 'Start fresh', yourAnswers: 'Your answers', notAnswered: 'Not answered',
      lang: 'Language', required: 'Please choose an option, or skip if you are not sure.', maxInterests: 'You can choose up to 3 interests.', customBudgetLabel: 'My maximum budget (₹)', customBudgetHelp: 'Enter the most you can spend on one course. Listed fees are compared with this amount.', customBudgetError: 'Enter an amount in rupees greater than 0.',
      // questions
      q_goal: 'What would you like to achieve?', q_goal_h: 'Choose the goal that matters most right now. You can change it later.',
      q_interests: 'What interests you most?', q_interests_h: 'Pick up to three. Not sure? Choose “I haven’t decided yet”.',
      q_create: 'What would you enjoy creating?', q_create_h: 'There is no wrong answer. Pick what sounds fun.',
      q_work: 'What type of work sounds interesting?', q_work_h: 'Think about how you like to spend your time.',
      q_background: 'What is your current learning background?', q_background_h: 'This is only to explain courses in a way that suits you. It does not change which courses you can take.',
      q_occupation: 'What describes you best right now?', q_occupation_h: 'Optional. Helps us talk about learning time and schedules.',
      q_experience: 'How much experience do you have in this area?', q_experience_h: 'Be honest. Beginner-friendly courses exist for every interest.',
      q_budget: 'What is your comfortable course budget?', q_budget_h: 'We compare the listed course fee with this amount. Final payable amounts are confirmed before enrolment.',
      q_device: 'Which device can you use for learning?', q_device_h: 'Some courses need a laptop or desktop. We will tell you exactly which.',
      q_mode: 'How would you prefer to learn?', q_mode_h: 'Classroom training is available at our campuses in ' + NS_CAMPUS_TEXT + '.',
      q_campus: 'Can you attend classes at one of our campuses?', q_campus_h: 'Campuses in ' + NS_CAMPUS_TEXT + '. Live online classes are available across India.',
      q_coding: 'How do you feel about coding?', q_coding_h: 'Many courses need no coding at all. Tell us your comfort level.',
      q_time: 'How much time can you give each week?', q_time_h: 'An estimate is fine. We compare it with each course’s average guided hours.',
      q_depth: 'How deep do you want to go?', q_depth_h: 'A single tool, a short skill, a foundation, or a full job-ready programme.',
      q_skill: 'Do you already have a skill you can sell to clients?', q_skill_h: 'For example design, video editing, writing, marketing or coding. Freelancing courses teach you to sell a skill you already have.',
      q_language: 'Which language do you prefer for explanations?', q_language_h: 'This sets how we explain things here. Teaching language for each course is confirmed by a counsellor.',
      q_schedule: 'When could you attend classes?', q_schedule_h: 'Class timings are confirmed by a counsellor; we will show this as something to check.',
      // options
      o_get_job: 'Get a job', o_get_job_s: 'Prepare for employment', o_start_freelancing: 'Start freelancing', o_start_freelancing_s: 'Earn from clients online', o_work_from_home: 'Work from home', o_work_from_home_s: 'Skills you can use remotely', o_grow_business: 'Grow my business', o_grow_business_s: 'Marketing, sales, automation', o_start_business: 'Start a business', o_start_business_s: 'Build something of your own', o_become_creator: 'Become a content creator', o_become_creator_s: 'YouTube, reels, podcasts', o_upgrade_skills: 'Upgrade my skills', o_upgrade_skills_s: 'Get better at what I do', o_learn_ai_automation: 'Learn AI and automation', o_learn_ai_automation_s: 'Use AI tools at work', o_explore_options: 'Explore career options', o_explore_options_s: 'I am still deciding', o_learn_for_kids: 'A course for my child', o_learn_for_kids_s: 'Kids Tech Academy (with guardian consent)',
      o_undecided: 'I haven’t decided yet', o_undecided_s: 'We will help you discover',
      g_marketing: 'Marketing & business', g_design: 'Design & video', g_tech: 'Tech & AI', g_office: 'Office & data', g_career: 'Career & communication', g_creator: 'Content creation',
      i_digital_marketing: 'Digital marketing', i_digital_marketing_s: 'Promote brands online', i_social_media: 'Social media', i_social_media_s: 'Instagram, Facebook, content', i_seo_search: 'SEO & search', i_seo_search_s: 'Get websites found on Google', i_paid_ads: 'Paid ads', i_paid_ads_s: 'Google & Meta campaigns', i_ecommerce: 'E-commerce', i_ecommerce_s: 'Online stores, Shopify', i_business_operations: 'Running a business', i_business_operations_s: 'Agency, operations, growth',
      i_graphic_design: 'Graphic design', i_graphic_design_s: 'Posters, logos, branding', i_ui_ux_design: 'UI/UX design', i_ui_ux_design_s: 'App and website screens', i_video_editing: 'Video editing', i_video_editing_s: 'Reels, YouTube, films', i_motion_graphics: 'Motion graphics', i_motion_graphics_s: 'Animated titles and ads', i_3d_visualisation: '3D & architecture', i_3d_visualisation_s: 'Interiors, products, renders', i_ai_content_creation: 'AI content creation', i_ai_content_creation_s: 'Images and videos with AI',
      i_artificial_intelligence: 'Artificial intelligence', i_artificial_intelligence_s: 'ChatGPT, Gemini, Copilot', i_business_automation: 'Business automation', i_business_automation_s: 'Connect apps, save hours', i_web_development: 'Web development', i_web_development_s: 'Build websites with code', i_no_code_websites: 'No-code websites', i_no_code_websites_s: 'WordPress, Webflow, Framer', i_programming: 'Programming', i_programming_s: 'Python, JavaScript, apps', i_data_analytics: 'Data & analytics', i_data_analytics_s: 'Excel, Power BI, SQL',
      i_office_administration: 'Office administration', i_office_administration_s: 'Word, Excel, PowerPoint', i_accounting: 'Accounting & GST', i_accounting_s: 'TallyPrime, books, invoices', i_project_management: 'Project management', i_project_management_s: 'Notion, ClickUp, teams',
      i_communication: 'Communication & English', i_communication_s: 'Speaking, presenting, writing', i_freelancing_skills: 'Freelancing platforms', i_freelancing_skills_s: 'Upwork, Fiverr, clients', i_job_readiness: 'Job readiness', i_job_readiness_s: 'Resume, LinkedIn, interviews', i_personal_branding: 'Personal branding', i_personal_branding_s: 'Be known for your skill',
      i_youtube_content: 'YouTube', i_youtube_content_s: 'Channel growth, thumbnails', i_podcasting: 'Podcasting', i_podcasting_s: 'Record, edit, publish', i_kids_coding: 'Coding for kids', i_kids_coding_s: 'Scratch, Python, robotics',
      c_social_poster: 'A social media poster', c_short_video: 'An engaging short video', c_website: 'A website', c_marketing_campaign: 'A marketing campaign', c_business_automation: 'A business automation', c_spreadsheet_report: 'A spreadsheet or report', c_3d_scene: 'A 3D scene or interior', c_undecided: 'I haven’t decided yet',
      w_creative: 'Creative work', w_people: 'Talking to people', w_numbers: 'Working with numbers', w_technical: 'Solving technical problems', w_organising: 'Organising information', w_business_growth: 'Helping businesses grow', w_exploring: 'Exploring different skills',
      b_school_student: 'School student', b_school_10: '10th pass', b_school_12: '12th pass', b_college_student: 'College student', b_graduate: 'Graduate', b_postgraduate: 'Postgraduate', b_other: 'Other', b_prefer_not_to_say: 'Prefer not to say',
      a_school_student: 'School student', a_college_student: 'College student', a_graduate: 'Recent graduate / job seeker', a_working_professional: 'Working professional', a_homemaker: 'Homemaker', a_freelancer: 'Freelancer', a_business_owner: 'Business owner', a_creator: 'Content creator', a_prefer_not_to_say: 'Prefer not to say',
      e_complete_beginner: 'Complete beginner', e_complete_beginner_s: 'Starting from zero', e_basic_knowledge: 'Basic knowledge', e_basic_knowledge_s: 'I have tried a little', e_intermediate: 'Intermediate', e_intermediate_s: 'I can do simple work', e_experienced: 'Experienced', e_experienced_s: 'I work in this area', e_unsure: 'Not sure',
      bd_under_5k: 'Below ₹5,000', bd_5k_10k: '₹5,000 – ₹10,000', bd_10k_20k: '₹10,001 – ₹20,000', bd_20k_30k: '₹20,001 – ₹30,000', bd_30k_50k: '₹30,001 – ₹50,000', bd_above_50k: 'Above ₹50,000', bd_custom: 'Enter my maximum budget', bd_flexible: 'Flexible budget', bd_flexible_s: 'Show me the best fit first', bd_guidance: 'I need guidance', bd_guidance_s: 'Help me understand fees', bd_meaning: 'We treat your choice as the maximum total you want to spend on one course (listed fee). It is not a monthly instalment amount.',
      d_smartphone: 'Smartphone only', d_laptop: 'Laptop', d_desktop: 'Desktop computer', d_tablet: 'Tablet', d_shared_computer: 'Shared computer', d_shared_computer_s: 'Family, cyber café or college PC', d_planning_to_buy: 'Planning to purchase a device', d_not_sure: 'Not sure',
      m_online: 'Live online', m_online_s: 'From anywhere in India', m_classroom: 'Classroom at a campus', m_classroom_s: 'Navi Mumbai · Lucknow · Siddharth Nagar', m_either: 'Either', m_either_s: 'Show both',
      y_yes: 'Yes', y_no: 'No, not possible', y_unsure: 'Not sure yet',
      cd_avoid: 'I want to avoid coding', cd_open: 'A little coding is fine', cd_want: 'I want to learn coding',
      t_under_5: 'Under 5 hours', t_5_10: '5 – 10 hours', t_10_20: '10 – 20 hours', t_20_plus: 'More than 20 hours', t_unsure: 'Not sure',
      dp_single_tool: 'One software tool', dp_single_tool_s: 'e.g. Excel, Canva, Premiere Pro', dp_short_course: 'A short practical skill', dp_short_course_s: 'A few weeks', dp_foundation: 'A solid foundation', dp_foundation_s: '2 – 4 months', dp_job_ready_programme: 'A job-ready programme', dp_job_ready_programme_s: '4 – 8 months, portfolio', dp_unsure: 'Not sure',
      s_yes: 'Yes, I have a skill', s_no: 'No, not yet', s_unsure: 'Not sure',
      l_hindi: 'Hindi', l_english: 'English', l_either: 'Either is fine',
      sc_weekday: 'Weekday evenings', sc_weekend: 'Weekends', sc_flexible: 'Flexible',
      // results
      r_title: 'Your course recommendation', r_direction: 'Your career direction', r_goal: 'Goal', r_interests: 'Interests', r_mode: 'Learning mode', r_budget: 'Budget', r_device: 'Device', r_level: 'Experience',
      s1: 'Your career direction', s2: 'Your recommended course', s3: 'Why this course fits you', s2_near: 'Closest course to your answers (not an exact match)', s3_near: 'Why it comes closest', s2_disc: 'A starter course to explore', s3_disc: 'Why it is worth exploring', wa_rec: 'The recommended course is {course}.', wa_rec_near: 'No course matched all my answers; the closest course shown was {course}.', wa_rec_disc: 'I am still deciding; the starter course shown was {course}.', nm_overlap: 'A course can fail more than one requirement, so these counts overlap.', kids_adult_note: 'Kids Tech Academy courses are for children only and are not recommended to adult learners; choose “A course for my child” as the goal to see them.', rp_answers: 'Answers used', rp_label_meaning: 'What the label means', s4: 'Fees and duration', s5: 'Device and learning requirements', s6: 'Skills you will learn', s7: 'Projects you can build', s8: 'Your personalised roadmap', s9: 'Other suitable options', s10: 'Compare your options', s11: 'Things to confirm before enrolling', s12: 'Talk to a career counsellor', sParent: 'Parent-friendly summary', sReport: 'My Nova Skills Career Recommendation',
      slot_BEST_FIT: 'Best fit', slot_LOWER_COST: 'Lower-cost alternative', slot_ALTERNATIVE: 'Advanced or alternative path', slot_NEAREST: 'Nearest option', slot_NEAREST_ALTERNATIVE: 'Another nearby option', slot_ABOVE_BUDGET: 'Above your budget', slot_DISCOVERY: 'Starter course', slot_NEAR_MISS: 'Blocked by one requirement', slot_MORE: 'Also fits your answers', more_title: 'More courses that also fit your answers',
      lb_STRONG_FIT: 'Strong Fit', lb_SUITABLE_OPTION: 'Suitable Option', lb_EXPLORE_OPTION: 'Explore This Option', lb_NEEDS_CONFIRMATION: 'Needs Confirmation',
      f_fee: 'Listed fee', f_regular: 'Regular fee', f_duration: 'Duration', f_hours: 'Guided hours', f_weekly: 'Average per week', f_weekly_note: 'Guided hours divided by weeks. Not a timetable.', f_modes: 'Delivery', f_device: 'Minimum device', f_mobile: 'Smartphone only?', f_coding: 'Coding', f_level: 'Level', f_demo: 'Free demo', f_placement: 'Placement support', f_total: 'Final payable', f_total_v: 'Told to you by the institute before enrolment; whether tax is added on top is not yet published', f_extra: 'Additional expenses', f_extra_v: 'Institute policy: no mandatory software purchase. Which tools need paid access is not yet confirmed; ask the counsellor', f_plan: 'Payment plan', f_plan_v: 'Ask admissions; instalment terms are not confirmed', f_eligibility: 'Prior knowledge', f_none: 'No formal qualification is listed for this course',
      mob_yes: 'Yes, works on a smartphone', mob_no: 'No, a computer is needed', mob_unknown: 'Not confirmed — ask a counsellor',
      cr_none: 'No coding', cr_optional: 'Coding optional', cr_light: 'Light coding', cr_core: 'Coding is central',
      dev_smartphone_ok: 'Smartphone or computer', dev_basic_computer: 'Basic laptop or desktop', dev_standard_computer: 'Standard laptop (8 GB RAM)', dev_performance_computer: 'Performance laptop or desktop', dev_workstation: 'High-spec workstation (GPU)', dev_unknown: 'Not stated by the course',
      yes: 'Yes', no: 'No', viewCourse: 'View course details', pick: 'Compare', picked: 'Selected for comparison', compareMax: 'You can compare up to 3 courses.', compareEmpty: 'Select two or three courses above to compare them side by side.', compareNow: 'Compare selected', diffNote: 'Highlighted cells differ between courses.',
      showAbove: 'Show options above my budget', hideAbove: 'Hide above-budget options', aboveNote: 'These courses cost more than your stated budget. They are shown only because you asked.', over: '₹{n} over your budget',
      reasons: 'Why it fits', cautions: 'Keep in mind', confirmations: 'To confirm with a counsellor', noConfirm: 'Nothing outstanding for this course beyond the general fee confirmation.',
      why_GOAL_PRIMARY: 'Matches your goal: {goal}.', why_GOAL_SECONDARY: 'Supports your goal: {goal}.', why_GOAL_ONLY_PARTIAL: 'Related to your goal, but not to the interests you chose.', why_EXPLORING: 'A good way to explore this area without a long commitment.', why_INTEREST_PRIMARY: 'Built around your interest in {interest}.', why_INTEREST_RELATED: 'Related to your interest in {interest}.', why_PRACTICAL_TASKS: 'Includes relevant practical work, for example: {task}.', why_BEGINNER_FRIENDLY: 'Suitable for complete beginners.', why_LEVEL_MATCH: 'Matches your experience level.', why_STRETCH_LEVEL: 'A step up from your current level — expect to work hard.', why_DEPTH_MATCH: 'The depth of learning you asked for.', why_TIME_FITS: 'About {hours} guided hours a week on average fits your available time.', why_TIME_TIGHT: 'About {hours} guided hours a week — a little more than you planned.', why_TIME_HEAVY: 'About {hours} guided hours a week — more than the time you said you have.', why_WORKS_ON_PHONE: 'Can be followed on a smartphone.', why_CLASSROOM_AVAILABLE: 'Available in the Siddharth Nagar classroom.', why_ONLINE_AVAILABLE: 'Available as live online classes.', why_WITHIN_BUDGET: 'Listed fee ₹{fee} is within your budget of ₹{max}.',
      c_PRIOR_KNOWLEDGE: 'Expected before you start: {text}', c_EXISTING_SKILL_NEEDED: 'Designed for learners who already have a skill to offer clients.', c_CODING_CORE: 'Coding is a central part of this course.', c_HIGH_SPEC_DEVICE: 'Needs a high-specification computer.', c_MOBILE_UNKNOWN: 'The course does not state whether a smartphone is enough.', c_AGE_RANGE_UNCONFIRMED: 'Suitable age range to be confirmed by the institute.',
      k_age: 'Age suitability for your child', k_budget: 'Budget', k_device: 'Whether your device is enough for this course', k_mode: 'Learning mode', k_location: 'Classroom location (whether you can attend the Siddharth Nagar campus)', k_audience: 'Intended age group', k_prerequisite: 'Prerequisite knowledge ({groups})', k_existing_skill: 'Whether your existing skill fits this course', k_coding: 'The small amount of coding involved', k_language: 'Language of instruction (you asked for {wanted})', k_schedule: 'Class timings ({wanted})', k_software: 'Access to some of the listed software',
      lang_hindi: 'Hindi', lang_english: 'English', lang_either: 'either language', sch_weekday: 'weekday evenings', sch_weekend: 'weekends',
      roadmapNote: 'Built from the course’s own modules and projects. Dates and weekly schedules are not published; a counsellor confirms them.', rmStart: 'Getting started', rmFirst: 'First practical task', rmProjects: 'Portfolio or final project', rmNext: 'Relevant next steps', rmCert: 'Certificate', loading: 'Loading course details…', loadFail: 'Course details could not be loaded. Check your connection and retry.', retry: 'Retry',
      careers: 'Possible directions to explore', careersNote: 'Learning outcomes, not job promises. Roles depend on your portfolio, effort and the market.', freelance: 'Freelance services you could learn to offer', notCovered: 'Not covered by this course',
      disc_title: 'Learning areas that match what you enjoy', disc_note: 'You said you are still deciding. Each area below shows a starter course, its suitability label and what you would actually do. Pick one to explore, or talk to a counsellor — both are fine.', disc_count: '{n} courses in this area', disc_from: 'from ₹{fee}', disc_daily: 'What you would do', disc_pick: 'Explore this area',
      nm_title: 'We couldn’t confirm a course that meets all your current requirements.', nm_body: 'This is about matching facts, not about you. Here is what limited the options and what you can do next.', nm_reason_budget: '{n} courses cost more than your budget.', nm_reason_device: '{n} courses need a laptop or desktop.', nm_reason_mode: '{n} courses are not offered in your chosen mode.', nm_reason_location: 'Classroom training exists only at Siddharth Nagar; all {n} courses were excluded for your location.', nm_reason_coding: '{n} courses have coding at their core.', nm_reason_prerequisite: '{n} courses are usually taken after a foundation course (not a block; confirm with a counsellor).', nm_reason_audience: '{n} courses are for a different age group.', nm_reason_existing_skill: '{n} courses need an existing skill.',
      sg_RAISE_BUDGET: 'The cheapest course blocked only by your budget is ₹{fee}. Raising your budget to about ₹{target} would open {opens} more.', sg_TRY_ONLINE: 'Switching to live online classes would open {opens} courses.', sg_DEVICE_ACCESS: 'Access to a laptop (shared or borrowed) would open {opens} courses.', sg_CODING_OPTIONAL: 'Allowing a little coding would open {opens} courses.', sg_START_WITH_FOUNDATION: 'A foundation course is the usual starting point: {courses}. You can still enrol directly after talking to a counsellor.', sg_TALK_TO_COUNSELLOR: 'Ask a counsellor', sg_BROWSE_CATALOGUE: 'Browse all courses', sg_EDIT: 'Edit my answers', sg_LOWER: 'View lower-cost courses', sg_RELATED: 'Explore related skills',
      near_title: 'Closest options (one requirement blocks each)', near_blocked: 'Blocked by: {k}',
      weak_title: 'No course matches your interest and goal exactly', weak_body: 'The options below are the nearest matches. You can edit your answers, explore related skills or ask a counsellor.',
      cta_discuss: 'Discuss my recommendation', cta_demo: 'Request a free demo', cta_view: 'View course details', cta_compare: 'Compare my options', cta_edit: 'Edit my answers', cta_print: 'Print / Save as PDF', cta_wa: 'Open WhatsApp with this message', cta_parent: 'Show parent-friendly summary', cta_parent_hide: 'Hide parent-friendly summary',
      enq_summary: 'Your enquiry summary (you can edit it in the form)', enq_course: 'Course', enq_alt: 'Alternative', enq_mode: 'Preferred mode', enq_intent: 'Intent', enq_counselling: 'Career counselling', enq_demo: 'Free demo request', enq_status: 'Submitting the form sends an enquiry to the admissions team. It is not an admission or a confirmed booking.',
      wa_title: 'Message a counsellor on WhatsApp', wa_help: 'Edit the message before sending. WhatsApp opens only when you tap the button; nothing is sent automatically.', wa_alt: 'Include alternative course', wa_mode: 'Include learning mode', wa_budget: 'Include budget range', wa_q: 'Add a specific question (optional)',
      wa_msg: 'Hello Nova Skills,\n\nI completed the Career Advisor assessment.\n\nMy goal: {goal}.\n\n{rec}\n{alt}{mode}{budget}\nI would like to understand the course fees, class timings, eligibility and free demo options.\n{q}\nPlease guide me.', wa_alt_line: 'Alternative course: {alt}.\n', wa_mode_line: 'Preferred learning mode: {mode}.\n', wa_budget_line: 'Budget range: {budget}.\n', wa_q_line: '\nMy question: {q}\n',
      parent_intro: 'A plain summary to discuss at home.', p_course: 'Recommended course', p_why: 'Why it was recommended', p_duration: 'Duration', p_fee: 'Listed fee', p_money: 'Other financial points', p_money_v: 'Final payable amount including taxes is confirmed before enrolment. Instalment or EMI terms are not confirmed. The institute policy is no mandatory software purchase.', p_mode: 'Learning mode', p_elig: 'Eligibility', p_work: 'Expected practical work', p_device: 'Device needed', p_cert: 'Certificate', p_cert_v: 'Nova Skills course completion certificate. No external accreditation is claimed.', p_place: 'Placement assistance', p_place_v_yes: 'Placement assistance is offered for this course. Enrolment does not guarantee a job, salary or employment outcome.', p_place_v_no: 'Not included for this course.', p_ask: 'Questions to confirm before admission', p_contact: 'Official contact', p_contact_v: 'WhatsApp +91 96959 04440 · novaskills.in/contact',
      rp_date: 'Generated on', rp_goal: 'Career goals', rp_interests: 'Interests', rp_rec: 'Recommended course', rp_why: 'Reasons', rp_alt: 'Alternative options', rp_compare: 'Comparison', rp_fees: 'Fees and duration', rp_device: 'Device requirements', rp_roadmap: 'Learning roadmap', rp_open: 'Outstanding questions', rp_links: 'Course links', rp_counsel: 'Counselling', rp_limits: 'Limitations of this recommendation', rp_limits_v: 'This recommendation is generated from your answers and the published course information using fixed rules. It is not a guarantee of admission, employment, salary or outcome. Fees shown are listed fees; the final payable amount, class timings and language of instruction are confirmed by the institute. No personal details were collected to produce this report.', rp_none: 'None', rp_notstated: 'Not stated',
      ai_off: '', ai_note: '',
      toast_saved: 'Your answers are saved in this browser tab.', toast_restored: 'Your previous answers were restored.', toast_cleared: 'Answers cleared.', toast_compare: 'Course added to comparison.', toast_compare_full: 'You can compare up to 3 courses. Remove one first.',
      stepOf: 'Step', of: 'of', nojs: 'This advisor needs JavaScript. You can browse all courses or contact a counsellor instead.',
      labelExplain_STRONG_FIT: 'Matches your goal and interest, fits your level and budget, with at most one small point left to confirm.', labelExplain_SUITABLE_OPTION: 'A good match on most of your answers; one or two points to check.', labelExplain_EXPLORE_OPTION: 'Worth a look, though it matches fewer of your answers.', labelExplain_NEEDS_CONFIRMATION: 'Could fit, but an important fact (device, prerequisite or skill) must be confirmed first.',
      unknownMore: 'Some course details are not yet published; counsellors can confirm them.'
    },
    hi: {
      advisor: 'Nova Skills Career Advisor', free: 'निःशुल्क', step: 'प्रश्न {n} / {t}', back: 'पीछे', next: 'आगे बढ़ें', skip: 'यह प्रश्न छोड़ें', results: 'मेरे परिणाम देखें', restart: 'फिर से शुरू करें', restartConfirm: 'क्या आप अपने उत्तर हटाकर फिर से शुरू करना चाहते हैं?', edit: 'उत्तर बदलें', editThis: 'बदलें', resume: 'पिछले उत्तर जारी रखें', startNew: 'नए सिरे से शुरू करें', yourAnswers: 'आपके उत्तर', notAnswered: 'उत्तर नहीं दिया',
      lang: 'भाषा', required: 'कृपया एक विकल्प चुनें, या पक्का न हो तो छोड़ दें।', maxInterests: 'आप अधिकतम 3 रुचियाँ चुन सकते हैं।', customBudgetLabel: 'मेरा अधिकतम बजट (₹)', customBudgetHelp: 'एक कोर्स पर आप अधिकतम कितना खर्च कर सकते हैं। कोर्स की सूचीबद्ध फीस इसी से मिलाई जाती है।', customBudgetError: '0 से अधिक राशि रुपये में लिखें।',
      q_goal: 'आप क्या हासिल करना चाहते हैं?', q_goal_h: 'जो लक्ष्य अभी सबसे ज़रूरी है वह चुनें। बाद में बदल सकते हैं।',
      q_interests: 'आपकी सबसे ज़्यादा रुचि किसमें है?', q_interests_h: 'अधिकतम तीन चुनें। पक्का नहीं? “अभी तय नहीं किया” चुनें।',
      q_create: 'आपको क्या बनाने में मज़ा आएगा?', q_create_h: 'कोई गलत जवाब नहीं है। जो मज़ेदार लगे वह चुनें।',
      q_work: 'किस तरह का काम दिलचस्प लगता है?', q_work_h: 'सोचिए आप अपना समय कैसे बिताना पसंद करते हैं।',
      q_background: 'आपकी वर्तमान पढ़ाई की पृष्ठभूमि क्या है?', q_background_h: 'यह सिर्फ़ समझाने के तरीके के लिए है। इससे यह तय नहीं होता कि आप कौन सा कोर्स कर सकते हैं।',
      q_occupation: 'अभी आप खुद को कैसे बताएँगे?', q_occupation_h: 'वैकल्पिक। इससे समय और शेड्यूल की बात करना आसान होता है।',
      q_experience: 'इस क्षेत्र में आपको कितना अनुभव है?', q_experience_h: 'सच बताएँ। हर रुचि के लिए शुरुआती कोर्स मौजूद हैं।',
      q_budget: 'कोर्स के लिए आपका सुविधाजनक बजट क्या है?', q_budget_h: 'हम कोर्स की सूचीबद्ध फीस की तुलना इस राशि से करते हैं। अंतिम देय राशि दाखिले से पहले बताई जाती है।',
      q_device: 'पढ़ाई के लिए आप कौन सा डिवाइस इस्तेमाल कर सकते हैं?', q_device_h: 'कुछ कोर्स के लिए लैपटॉप या डेस्कटॉप ज़रूरी है। हम साफ़ बताएँगे कौन से।',
      q_mode: 'आप कैसे सीखना पसंद करेंगे?', q_mode_h: 'क्लासरूम ट्रेनिंग सिर्फ़ हमारे सिद्धार्थ नगर (उत्तर प्रदेश) कैंपस में उपलब्ध है।',
      q_campus: 'क्या आप सिद्धार्थ नगर कैंपस में क्लास कर सकते हैं?', q_campus_h: 'यह हमारा एकमात्र क्लासरूम स्थान है। लाइव ऑनलाइन क्लास पूरे भारत में उपलब्ध हैं।',
      q_coding: 'कोडिंग के बारे में आप क्या सोचते हैं?', q_coding_h: 'कई कोर्स में कोडिंग बिल्कुल नहीं है। अपनी सहजता बताएँ।',
      q_time: 'हर हफ़्ते आप कितना समय दे सकते हैं?', q_time_h: 'अनुमान काफ़ी है। हम इसे हर कोर्स के औसत गाइडेड घंटों से मिलाते हैं।',
      q_depth: 'आप कितनी गहराई तक सीखना चाहते हैं?', q_depth_h: 'एक सॉफ़्टवेयर, एक छोटा स्किल, एक फ़ाउंडेशन, या पूरा जॉब-रेडी प्रोग्राम।',
      q_skill: 'क्या आपके पास पहले से कोई ऐसा स्किल है जो क्लाइंट को बेच सकें?', q_skill_h: 'जैसे डिज़ाइन, वीडियो एडिटिंग, लेखन, मार्केटिंग या कोडिंग। फ्रीलांसिंग कोर्स आपके मौजूदा स्किल को बेचना सिखाते हैं।',
      q_language: 'समझाने के लिए आप कौन सी भाषा पसंद करेंगे?', q_language_h: 'यह यहाँ समझाने की भाषा तय करता है। हर कोर्स की पढ़ाने की भाषा काउंसलर बताते हैं।',
      q_schedule: 'आप कब क्लास कर सकते हैं?', q_schedule_h: 'क्लास का समय काउंसलर पुष्टि करते हैं; हम इसे “जाँचने योग्य” बताएँगे।',
      o_get_job: 'नौकरी पाना', o_get_job_s: 'रोज़गार की तैयारी', o_start_freelancing: 'फ्रीलांसिंग शुरू करना', o_start_freelancing_s: 'ऑनलाइन क्लाइंट से कमाई', o_work_from_home: 'घर से काम', o_work_from_home_s: 'ऐसे स्किल जो घर से चलें', o_grow_business: 'अपना बिज़नेस बढ़ाना', o_grow_business_s: 'मार्केटिंग, सेल्स, ऑटोमेशन', o_start_business: 'बिज़नेस शुरू करना', o_start_business_s: 'अपना कुछ बनाना', o_become_creator: 'कंटेंट क्रिएटर बनना', o_become_creator_s: 'YouTube, Reels, Podcast', o_upgrade_skills: 'अपने स्किल बढ़ाना', o_upgrade_skills_s: 'अपने काम में बेहतर होना', o_learn_ai_automation: 'AI और ऑटोमेशन सीखना', o_learn_ai_automation_s: 'काम में AI टूल्स का उपयोग', o_explore_options: 'करियर विकल्प समझना', o_explore_options_s: 'अभी तय कर रहा/रही हूँ', o_learn_for_kids: 'मेरे बच्चे के लिए कोर्स', o_learn_for_kids_s: 'Kids Tech Academy (अभिभावक की सहमति से)',
      o_undecided: 'अभी तय नहीं किया', o_undecided_s: 'हम खोजने में मदद करेंगे',
      g_marketing: 'मार्केटिंग और बिज़नेस', g_design: 'डिज़ाइन और वीडियो', g_tech: 'टेक और AI', g_office: 'ऑफ़िस और डेटा', g_career: 'करियर और कम्युनिकेशन', g_creator: 'कंटेंट क्रिएशन',
      i_digital_marketing: 'डिजिटल मार्केटिंग', i_digital_marketing_s: 'ब्रांड को ऑनलाइन बढ़ाना', i_social_media: 'सोशल मीडिया', i_social_media_s: 'Instagram, Facebook, कंटेंट', i_seo_search: 'SEO और सर्च', i_seo_search_s: 'वेबसाइट को Google पर दिखाना', i_paid_ads: 'पेड ऐड्स', i_paid_ads_s: 'Google और Meta कैंपेन', i_ecommerce: 'ई-कॉमर्स', i_ecommerce_s: 'ऑनलाइन स्टोर, Shopify', i_business_operations: 'बिज़नेस चलाना', i_business_operations_s: 'एजेंसी, ऑपरेशन, ग्रोथ',
      i_graphic_design: 'ग्राफ़िक डिज़ाइन', i_graphic_design_s: 'पोस्टर, लोगो, ब्रांडिंग', i_ui_ux_design: 'UI/UX डिज़ाइन', i_ui_ux_design_s: 'ऐप और वेबसाइट स्क्रीन', i_video_editing: 'वीडियो एडिटिंग', i_video_editing_s: 'Reels, YouTube, फ़िल्म', i_motion_graphics: 'मोशन ग्राफ़िक्स', i_motion_graphics_s: 'एनिमेटेड टाइटल और ऐड', i_3d_visualisation: '3D और आर्किटेक्चर', i_3d_visualisation_s: 'इंटीरियर, प्रोडक्ट, रेंडर', i_ai_content_creation: 'AI कंटेंट क्रिएशन', i_ai_content_creation_s: 'AI से इमेज और वीडियो',
      i_artificial_intelligence: 'आर्टिफ़िशियल इंटेलिजेंस', i_artificial_intelligence_s: 'ChatGPT, Gemini, Copilot', i_business_automation: 'बिज़नेस ऑटोमेशन', i_business_automation_s: 'ऐप्स जोड़ें, घंटे बचाएँ', i_web_development: 'वेब डेवलपमेंट', i_web_development_s: 'कोड से वेबसाइट बनाना', i_no_code_websites: 'नो-कोड वेबसाइट', i_no_code_websites_s: 'WordPress, Webflow, Framer', i_programming: 'प्रोग्रामिंग', i_programming_s: 'Python, JavaScript, ऐप्स', i_data_analytics: 'डेटा और एनालिटिक्स', i_data_analytics_s: 'Excel, Power BI, SQL',
      i_office_administration: 'ऑफ़िस का कामकाज', i_office_administration_s: 'Word, Excel, PowerPoint', i_accounting: 'अकाउंटिंग और GST', i_accounting_s: 'TallyPrime, बही-खाता, इनवॉइस', i_project_management: 'प्रोजेक्ट मैनेजमेंट', i_project_management_s: 'Notion, ClickUp, टीम',
      i_communication: 'कम्युनिकेशन और अंग्रेज़ी', i_communication_s: 'बोलना, प्रेज़ेंट करना, लिखना', i_freelancing_skills: 'फ्रीलांसिंग प्लेटफ़ॉर्म', i_freelancing_skills_s: 'Upwork, Fiverr, क्लाइंट', i_job_readiness: 'जॉब की तैयारी', i_job_readiness_s: 'Resume, LinkedIn, इंटरव्यू', i_personal_branding: 'पर्सनल ब्रांडिंग', i_personal_branding_s: 'अपने स्किल के लिए पहचान',
      i_youtube_content: 'YouTube', i_youtube_content_s: 'चैनल ग्रोथ, थंबनेल', i_podcasting: 'पॉडकास्टिंग', i_podcasting_s: 'रिकॉर्ड, एडिट, पब्लिश', i_kids_coding: 'बच्चों के लिए कोडिंग', i_kids_coding_s: 'Scratch, Python, रोबोटिक्स',
      c_social_poster: 'सोशल मीडिया पोस्टर', c_short_video: 'एक आकर्षक छोटा वीडियो', c_website: 'एक वेबसाइट', c_marketing_campaign: 'एक मार्केटिंग कैंपेन', c_business_automation: 'एक बिज़नेस ऑटोमेशन', c_spreadsheet_report: 'स्प्रेडशीट या रिपोर्ट', c_3d_scene: '3D सीन या इंटीरियर', c_undecided: 'अभी तय नहीं किया',
      w_creative: 'क्रिएटिव काम', w_people: 'लोगों से बात करना', w_numbers: 'अंकों के साथ काम', w_technical: 'तकनीकी समस्याएँ सुलझाना', w_organising: 'जानकारी व्यवस्थित करना', w_business_growth: 'बिज़नेस बढ़ाने में मदद', w_exploring: 'अलग-अलग स्किल आज़माना',
      b_school_student: 'स्कूल छात्र/छात्रा', b_school_10: '10वीं पास', b_school_12: '12वीं पास', b_college_student: 'कॉलेज छात्र/छात्रा', b_graduate: 'ग्रेजुएट', b_postgraduate: 'पोस्टग्रेजुएट', b_other: 'अन्य', b_prefer_not_to_say: 'बताना नहीं चाहते',
      a_school_student: 'स्कूल छात्र/छात्रा', a_college_student: 'कॉलेज छात्र/छात्रा', a_graduate: 'हाल में ग्रेजुएट / नौकरी की तलाश', a_working_professional: 'कामकाजी प्रोफ़ेशनल', a_homemaker: 'गृहिणी / घर संभालने वाले', a_freelancer: 'फ्रीलांसर', a_business_owner: 'बिज़नेस मालिक', a_creator: 'कंटेंट क्रिएटर', a_prefer_not_to_say: 'बताना नहीं चाहते',
      e_complete_beginner: 'बिल्कुल शुरुआती', e_complete_beginner_s: 'शून्य से शुरू', e_basic_knowledge: 'बुनियादी जानकारी', e_basic_knowledge_s: 'थोड़ा आज़माया है', e_intermediate: 'मध्यम स्तर', e_intermediate_s: 'साधारण काम कर लेता/लेती हूँ', e_experienced: 'अनुभवी', e_experienced_s: 'इसी क्षेत्र में काम करता/करती हूँ', e_unsure: 'पक्का नहीं',
      bd_under_5k: '₹5,000 से कम', bd_5k_10k: '₹5,000 – ₹10,000', bd_10k_20k: '₹10,001 – ₹20,000', bd_20k_30k: '₹20,001 – ₹30,000', bd_30k_50k: '₹30,001 – ₹50,000', bd_above_50k: '₹50,000 से अधिक', bd_custom: 'अपना अधिकतम बजट लिखें', bd_flexible: 'बजट लचीला है', bd_flexible_s: 'पहले सबसे उपयुक्त कोर्स दिखाएँ', bd_guidance: 'मुझे मार्गदर्शन चाहिए', bd_guidance_s: 'फीस समझने में मदद करें', bd_meaning: 'आपका चुनाव हम एक कोर्स पर अधिकतम कुल खर्च (सूचीबद्ध फीस) मानते हैं। यह मासिक किस्त की राशि नहीं है।',
      d_smartphone: 'सिर्फ़ स्मार्टफ़ोन', d_laptop: 'लैपटॉप', d_desktop: 'डेस्कटॉप कंप्यूटर', d_tablet: 'टैबलेट', d_shared_computer: 'साझा कंप्यूटर', d_shared_computer_s: 'परिवार, साइबर कैफ़े या कॉलेज का PC', d_planning_to_buy: 'डिवाइस खरीदने की योजना है', d_not_sure: 'पक्का नहीं',
      m_online: 'लाइव ऑनलाइन', m_online_s: 'भारत में कहीं से भी', m_classroom: 'सिद्धार्थ नगर में क्लासरूम', m_classroom_s: 'उत्तर प्रदेश कैंपस', m_either: 'दोनों ठीक हैं', m_either_s: 'दोनों दिखाएँ',
      y_yes: 'हाँ', y_no: 'नहीं, संभव नहीं', y_unsure: 'अभी पक्का नहीं',
      cd_avoid: 'मैं कोडिंग से बचना चाहता/चाहती हूँ', cd_open: 'थोड़ी कोडिंग ठीक है', cd_want: 'मैं कोडिंग सीखना चाहता/चाहती हूँ',
      t_under_5: '5 घंटे से कम', t_5_10: '5 – 10 घंटे', t_10_20: '10 – 20 घंटे', t_20_plus: '20 घंटे से अधिक', t_unsure: 'पक्का नहीं',
      dp_single_tool: 'एक सॉफ़्टवेयर टूल', dp_single_tool_s: 'जैसे Excel, Canva, Premiere Pro', dp_short_course: 'एक छोटा व्यावहारिक स्किल', dp_short_course_s: 'कुछ हफ़्ते', dp_foundation: 'मज़बूत फ़ाउंडेशन', dp_foundation_s: '2 – 4 महीने', dp_job_ready_programme: 'जॉब-रेडी प्रोग्राम', dp_job_ready_programme_s: '4 – 8 महीने, पोर्टफ़ोलियो', dp_unsure: 'पक्का नहीं',
      s_yes: 'हाँ, मेरे पास स्किल है', s_no: 'नहीं, अभी नहीं', s_unsure: 'पक्का नहीं',
      l_hindi: 'हिंदी', l_english: 'अंग्रेज़ी', l_either: 'दोनों ठीक हैं',
      sc_weekday: 'सप्ताह के दिनों में शाम', sc_weekend: 'वीकेंड', sc_flexible: 'लचीला',
      r_title: 'आपके लिए कोर्स की सिफ़ारिश', r_direction: 'आपकी करियर दिशा', r_goal: 'लक्ष्य', r_interests: 'रुचियाँ', r_mode: 'सीखने का तरीका', r_budget: 'बजट', r_device: 'डिवाइस', r_level: 'अनुभव',
      s1: 'आपकी करियर दिशा', s2: 'आपके लिए सुझाया गया कोर्स', s3: 'यह कोर्स आपके लिए क्यों सही है', s2_near: 'आपके उत्तरों के सबसे नज़दीक कोर्स (पूरा मेल नहीं)', s3_near: 'यह सबसे नज़दीक क्यों है', s2_disc: 'शुरुआत के लिए एक कोर्स देखें', s3_disc: 'इसे देखना क्यों ठीक है', wa_rec: 'सुझाया गया कोर्स: {course}।', wa_rec_near: 'मेरे सभी उत्तरों से कोई कोर्स पूरा मेल नहीं खाया; सबसे नज़दीक कोर्स {course} दिखाया गया।', wa_rec_disc: 'मैं अभी तय कर रहा/रही हूँ; शुरुआत के लिए {course} दिखाया गया।', nm_overlap: 'एक कोर्स एक से ज़्यादा शर्तों पर अटक सकता है, इसलिए ये संख्याएँ आपस में मिलती हैं।', kids_adult_note: 'Kids Tech Academy के कोर्स सिर्फ़ बच्चों के लिए हैं और वयस्कों को नहीं सुझाए जाते; उन्हें देखने के लिए लक्ष्य में “मेरे बच्चे के लिए कोर्स” चुनें।', rp_answers: 'इस्तेमाल किए गए उत्तर', rp_label_meaning: 'लेबल का मतलब', s4: 'फीस और अवधि', s5: 'डिवाइस और सीखने की ज़रूरतें', s6: 'आप क्या स्किल सीखेंगे', s7: 'आप क्या प्रोजेक्ट बना सकेंगे', s8: 'आपका व्यक्तिगत रोडमैप', s9: 'अन्य उपयुक्त विकल्प', s10: 'अपने विकल्पों की तुलना करें', s11: 'दाखिले से पहले पुष्टि करने योग्य बातें', s12: 'करियर काउंसलर से बात करें', sParent: 'अभिभावकों के लिए सरल सारांश', sReport: 'मेरी Nova Skills करियर सिफ़ारिश',
      slot_BEST_FIT: 'सबसे उपयुक्त', slot_LOWER_COST: 'कम फीस वाला विकल्प', slot_ALTERNATIVE: 'एडवांस्ड या वैकल्पिक रास्ता', slot_NEAREST: 'सबसे नज़दीकी विकल्प', slot_NEAREST_ALTERNATIVE: 'एक और नज़दीकी विकल्प', slot_ABOVE_BUDGET: 'आपके बजट से ऊपर', slot_DISCOVERY: 'शुरुआती कोर्स', slot_NEAR_MISS: 'एक शर्त से रुका हुआ', slot_MORE: 'आपके उत्तरों से भी मेल खाता है', more_title: 'और कोर्स जो आपके उत्तरों से मेल खाते हैं',
      lb_STRONG_FIT: 'Strong Fit — बहुत उपयुक्त', lb_SUITABLE_OPTION: 'Suitable Option — उपयुक्त विकल्प', lb_EXPLORE_OPTION: 'Explore — देखने योग्य विकल्प', lb_NEEDS_CONFIRMATION: 'Needs Confirmation — पुष्टि ज़रूरी',
      f_fee: 'सूचीबद्ध फीस', f_regular: 'नियमित फीस', f_duration: 'अवधि', f_hours: 'गाइडेड घंटे', f_weekly: 'प्रति सप्ताह औसत', f_weekly_note: 'गाइडेड घंटे ÷ हफ़्ते। यह टाइमटेबल नहीं है।', f_modes: 'माध्यम', f_device: 'न्यूनतम डिवाइस', f_mobile: 'सिर्फ़ स्मार्टफ़ोन से?', f_coding: 'कोडिंग', f_level: 'स्तर', f_demo: 'फ्री डेमो', f_placement: 'प्लेसमेंट सहायता', f_total: 'अंतिम देय राशि', f_total_v: 'दाखिले से पहले संस्थान बताता है; टैक्स अलग से लगेगा या नहीं, यह अभी प्रकाशित नहीं है', f_extra: 'अतिरिक्त खर्च', f_extra_v: 'संस्थान की नीति: कोई अनिवार्य सॉफ़्टवेयर खरीद नहीं। किन टूल्स के लिए पैसे देने होंगे, यह अभी पक्का नहीं है; काउंसलर से पूछें', f_plan: 'भुगतान योजना', f_plan_v: 'एडमिशन टीम से पूछें; किस्त की शर्तें पुष्ट नहीं हैं', f_eligibility: 'पहले से अपेक्षित जानकारी', f_none: 'इस कोर्स के लिए कोई औपचारिक योग्यता सूचीबद्ध नहीं है',
      mob_yes: 'हाँ, स्मार्टफ़ोन पर चलता है', mob_no: 'नहीं, कंप्यूटर ज़रूरी है', mob_unknown: 'पुष्टि नहीं — काउंसलर से पूछें',
      cr_none: 'कोडिंग नहीं', cr_optional: 'कोडिंग वैकल्पिक', cr_light: 'हल्की कोडिंग', cr_core: 'कोडिंग मुख्य है',
      dev_smartphone_ok: 'स्मार्टफ़ोन या कंप्यूटर', dev_basic_computer: 'साधारण लैपटॉप या डेस्कटॉप', dev_standard_computer: 'स्टैंडर्ड लैपटॉप (8 GB RAM)', dev_performance_computer: 'परफ़ॉर्मेंस लैपटॉप या डेस्कटॉप', dev_workstation: 'हाई-स्पेक वर्कस्टेशन (GPU)', dev_unknown: 'कोर्स में नहीं बताया गया',
      yes: 'हाँ', no: 'नहीं', viewCourse: 'कोर्स विवरण देखें', pick: 'तुलना करें', picked: 'तुलना के लिए चुना गया', compareMax: 'आप अधिकतम 3 कोर्स की तुलना कर सकते हैं।', compareEmpty: 'साथ-साथ तुलना के लिए ऊपर दो या तीन कोर्स चुनें।', compareNow: 'चुने हुए की तुलना करें', diffNote: 'हाइलाइट किए गए सेल कोर्स के बीच अलग हैं।',
      showAbove: 'मेरे बजट से ऊपर के विकल्प दिखाएँ', hideAbove: 'बजट से ऊपर के विकल्प छिपाएँ', aboveNote: 'इन कोर्स की फीस आपके बताए बजट से अधिक है। ये सिर्फ़ इसलिए दिख रहे हैं क्योंकि आपने माँगा।', over: 'आपके बजट से ₹{n} अधिक',
      reasons: 'क्यों उपयुक्त है', cautions: 'ध्यान रखें', confirmations: 'काउंसलर से पुष्टि करें', noConfirm: 'सामान्य फीस पुष्टि के अलावा इस कोर्स के लिए कुछ बाकी नहीं है।',
      why_GOAL_PRIMARY: 'आपके लक्ष्य “{goal}” से मेल खाता है।', why_GOAL_SECONDARY: 'आपके लक्ष्य “{goal}” में सहायक है।', why_GOAL_ONLY_PARTIAL: 'आपके लक्ष्य से जुड़ा है, पर चुनी हुई रुचियों से नहीं।', why_EXPLORING: 'कम समय में इस क्षेत्र को समझने का अच्छा तरीका।', why_INTEREST_PRIMARY: 'आपकी रुचि “{interest}” पर आधारित है।', why_INTEREST_RELATED: 'आपकी रुचि “{interest}” से जुड़ा है।', why_PRACTICAL_TASKS: 'प्रासंगिक व्यावहारिक काम शामिल है, जैसे: {task}।', why_BEGINNER_FRIENDLY: 'बिल्कुल शुरुआती लोगों के लिए उपयुक्त।', why_LEVEL_MATCH: 'आपके अनुभव स्तर से मेल खाता है।', why_STRETCH_LEVEL: 'आपके मौजूदा स्तर से एक कदम ऊपर — मेहनत लगेगी।', why_DEPTH_MATCH: 'उतनी ही गहराई जितनी आपने चाही।', why_TIME_FITS: 'औसतन लगभग {hours} गाइडेड घंटे प्रति सप्ताह आपके समय में फिट हैं।', why_TIME_TIGHT: 'लगभग {hours} गाइडेड घंटे प्रति सप्ताह — आपकी योजना से थोड़ा ज़्यादा।', why_TIME_HEAVY: 'लगभग {hours} गाइडेड घंटे प्रति सप्ताह — आपके बताए समय से अधिक।', why_WORKS_ON_PHONE: 'स्मार्टफ़ोन से भी किया जा सकता है।', why_CLASSROOM_AVAILABLE: 'सिद्धार्थ नगर क्लासरूम में उपलब्ध।', why_ONLINE_AVAILABLE: 'लाइव ऑनलाइन क्लास में उपलब्ध।', why_WITHIN_BUDGET: 'सूचीबद्ध फीस ₹{fee} आपके ₹{max} के बजट में है।',
      c_PRIOR_KNOWLEDGE: 'शुरू करने से पहले अपेक्षित: {text}', c_EXISTING_SKILL_NEEDED: 'उन लोगों के लिए जिनके पास क्लाइंट को देने लायक स्किल पहले से है।', c_CODING_CORE: 'इस कोर्स में कोडिंग मुख्य हिस्सा है।', c_HIGH_SPEC_DEVICE: 'हाई-स्पेसिफ़िकेशन कंप्यूटर चाहिए।', c_MOBILE_UNKNOWN: 'कोर्स में नहीं बताया गया कि स्मार्टफ़ोन काफ़ी है या नहीं।', c_AGE_RANGE_UNCONFIRMED: 'उपयुक्त आयु सीमा की पुष्टि संस्थान करेगा।',
      k_age: 'आपके बच्चे के लिए आयु उपयुक्तता', k_budget: 'बजट', k_device: 'क्या आपका डिवाइस इस कोर्स के लिए पर्याप्त है', k_mode: 'सीखने का तरीका', k_location: 'क्लासरूम का स्थान (क्या आप सिद्धार्थ नगर कैंपस आ सकते हैं)', k_audience: 'किस आयु वर्ग के लिए है', k_prerequisite: 'पूर्व-ज्ञान ({groups})', k_existing_skill: 'क्या आपका मौजूदा स्किल इस कोर्स के लिए सही है', k_coding: 'इसमें शामिल थोड़ी-सी कोडिंग', k_language: 'पढ़ाने की भाषा (आपने {wanted} माँगी)', k_schedule: 'क्लास का समय ({wanted})', k_software: 'कुछ सूचीबद्ध सॉफ़्टवेयर तक पहुँच',
      lang_hindi: 'हिंदी', lang_english: 'अंग्रेज़ी', lang_either: 'कोई भी भाषा', sch_weekday: 'सप्ताह के दिनों में शाम', sch_weekend: 'वीकेंड',
      roadmapNote: 'कोर्स के अपने मॉड्यूल और प्रोजेक्ट से बनाया गया। तारीख़ें और साप्ताहिक शेड्यूल प्रकाशित नहीं हैं; काउंसलर पुष्टि करते हैं।', rmStart: 'शुरुआत', rmFirst: 'पहला व्यावहारिक काम', rmProjects: 'पोर्टफ़ोलियो या अंतिम प्रोजेक्ट', rmNext: 'आगे के प्रासंगिक कदम', rmCert: 'प्रमाणपत्र', loading: 'कोर्स विवरण लोड हो रहा है…', loadFail: 'कोर्स विवरण लोड नहीं हो सका। कनेक्शन जाँचें और फिर कोशिश करें।', retry: 'फिर कोशिश करें',
      careers: 'खोजने योग्य संभावित दिशाएँ', careersNote: 'ये सीखने के परिणाम हैं, नौकरी का वादा नहीं। भूमिकाएँ आपके पोर्टफ़ोलियो, मेहनत और बाज़ार पर निर्भर करती हैं।', freelance: 'फ्रीलांस सेवाएँ जो आप देना सीख सकते हैं', notCovered: 'इस कोर्स में शामिल नहीं',
      disc_title: 'वे क्षेत्र जो आपकी पसंद से मेल खाते हैं', disc_note: 'आपने कहा कि अभी तय कर रहे हैं। नीचे हर क्षेत्र में एक शुरुआती कोर्स, उसका उपयुक्तता लेबल और उसमें आप वास्तव में क्या करेंगे, दिखाया गया है। कोई एक चुनें या काउंसलर से बात करें — दोनों ठीक हैं।', disc_count: 'इस क्षेत्र में {n} कोर्स', disc_from: '₹{fee} से', disc_daily: 'आप क्या करेंगे', disc_pick: 'यह क्षेत्र देखें',
      nm_title: 'हम ऐसा कोर्स पक्का नहीं कर पाए जो आपकी सभी मौजूदा शर्तों पर खरा उतरे।', nm_body: 'यह तथ्यों के मिलान की बात है, आपके बारे में नहीं। नीचे बताया है कि विकल्प क्यों सीमित हुए और आगे क्या कर सकते हैं।', nm_reason_budget: '{n} कोर्स की फीस आपके बजट से अधिक है।', nm_reason_device: '{n} कोर्स के लिए लैपटॉप या डेस्कटॉप चाहिए।', nm_reason_mode: '{n} कोर्स आपके चुने माध्यम में उपलब्ध नहीं हैं।', nm_reason_location: 'क्लासरूम ट्रेनिंग सिर्फ़ सिद्धार्थ नगर में है; आपके स्थान के कारण सभी {n} कोर्स बाहर हो गए।', nm_reason_coding: '{n} कोर्स में कोडिंग मुख्य है।', nm_reason_prerequisite: '{n} कोर्स आम तौर पर फ़ाउंडेशन कोर्स के बाद किए जाते हैं (रोक नहीं; काउंसलर से पुष्टि करें)।', nm_reason_audience: '{n} कोर्स किसी और आयु वर्ग के लिए हैं।', nm_reason_existing_skill: '{n} कोर्स के लिए पहले से स्किल चाहिए।',
      sg_RAISE_BUDGET: 'सिर्फ़ बजट की वजह से रुका सबसे सस्ता कोर्स ₹{fee} का है। बजट लगभग ₹{target} करने पर {opens} और कोर्स खुलेंगे।', sg_TRY_ONLINE: 'लाइव ऑनलाइन चुनने पर {opens} कोर्स खुलेंगे।', sg_DEVICE_ACCESS: 'लैपटॉप (साझा या उधार) मिलने पर {opens} कोर्स खुलेंगे।', sg_CODING_OPTIONAL: 'थोड़ी कोडिंग स्वीकार करने पर {opens} कोर्स खुलेंगे।', sg_START_WITH_FOUNDATION: 'आम तौर पर शुरुआत फ़ाउंडेशन कोर्स से होती है: {courses}। काउंसलर से बात करके सीधे दाखिला भी ले सकते हैं।', sg_TALK_TO_COUNSELLOR: 'काउंसलर से पूछें', sg_BROWSE_CATALOGUE: 'सभी कोर्स देखें', sg_EDIT: 'मेरे उत्तर बदलें', sg_LOWER: 'कम फीस वाले कोर्स देखें', sg_RELATED: 'संबंधित स्किल देखें',
      near_title: 'सबसे नज़दीकी विकल्प (हर एक सिर्फ़ एक शर्त से रुका है)', near_blocked: 'रुकावट: {k}',
      weak_title: 'आपकी रुचि और लक्ष्य से बिल्कुल मेल खाता कोर्स नहीं मिला', weak_body: 'नीचे के विकल्प सबसे नज़दीकी हैं। आप उत्तर बदल सकते हैं, संबंधित स्किल देख सकते हैं या काउंसलर से पूछ सकते हैं।',
      cta_discuss: 'अपनी सिफ़ारिश पर बात करें', cta_demo: 'फ्री डेमो माँगें', cta_view: 'कोर्स विवरण देखें', cta_compare: 'विकल्पों की तुलना करें', cta_edit: 'मेरे उत्तर बदलें', cta_print: 'प्रिंट / PDF सेव करें', cta_wa: 'इस संदेश के साथ WhatsApp खोलें', cta_parent: 'अभिभावकों के लिए सारांश दिखाएँ', cta_parent_hide: 'अभिभावकों का सारांश छिपाएँ',
      enq_summary: 'आपकी पूछताछ का सारांश (फ़ॉर्म में बदल सकते हैं)', enq_course: 'कोर्स', enq_alt: 'विकल्प', enq_mode: 'पसंदीदा माध्यम', enq_intent: 'उद्देश्य', enq_counselling: 'करियर काउंसलिंग', enq_demo: 'फ्री डेमो अनुरोध', enq_status: 'फ़ॉर्म भेजने से एडमिशन टीम को पूछताछ जाती है। यह दाखिला या पक्की बुकिंग नहीं है।',
      wa_title: 'WhatsApp पर काउंसलर को संदेश भेजें', wa_help: 'भेजने से पहले संदेश बदल सकते हैं। WhatsApp सिर्फ़ बटन दबाने पर खुलेगा; कुछ भी अपने-आप नहीं भेजा जाता।', wa_alt: 'वैकल्पिक कोर्स जोड़ें', wa_mode: 'सीखने का तरीका जोड़ें', wa_budget: 'बजट सीमा जोड़ें', wa_q: 'कोई खास सवाल जोड़ें (वैकल्पिक)',
      wa_msg: 'नमस्ते Nova Skills,\n\nमैंने Career Advisor असेसमेंट पूरा किया है।\n\nमेरा लक्ष्य: {goal}।\n\n{rec}\n{alt}{mode}{budget}\nमैं कोर्स की फीस, क्लास का समय, योग्यता और फ्री डेमो के बारे में जानना चाहता/चाहती हूँ।\n{q}\nकृपया मार्गदर्शन करें।', wa_alt_line: 'वैकल्पिक कोर्स: {alt}।\n', wa_mode_line: 'पसंदीदा माध्यम: {mode}।\n', wa_budget_line: 'बजट सीमा: {budget}।\n', wa_q_line: '\nमेरा सवाल: {q}\n',
      parent_intro: 'घर पर चर्चा के लिए सरल सारांश।', p_course: 'सुझाया गया कोर्स', p_why: 'क्यों सुझाया गया', p_duration: 'अवधि', p_fee: 'सूचीबद्ध फीस', p_money: 'अन्य वित्तीय बातें', p_money_v: 'टैक्स सहित अंतिम देय राशि दाखिले से पहले बताई जाती है। किस्त या EMI की शर्तें पुष्ट नहीं हैं। संस्थान की नीति है कि कोई अनिवार्य सॉफ़्टवेयर खरीद नहीं।', p_mode: 'सीखने का तरीका', p_elig: 'योग्यता', p_work: 'अपेक्षित व्यावहारिक काम', p_device: 'ज़रूरी डिवाइस', p_cert: 'प्रमाणपत्र', p_cert_v: 'Nova Skills कोर्स पूर्णता प्रमाणपत्र। किसी बाहरी मान्यता का दावा नहीं किया जाता।', p_place: 'प्लेसमेंट सहायता', p_place_v_yes: 'इस कोर्स में प्लेसमेंट सहायता दी जाती है। दाखिला नौकरी, वेतन या रोज़गार की गारंटी नहीं है।', p_place_v_no: 'इस कोर्स में शामिल नहीं।', p_ask: 'दाखिले से पहले पुष्टि करने योग्य सवाल', p_contact: 'आधिकारिक संपर्क', p_contact_v: 'WhatsApp +91 96959 04440 · novaskills.in/contact',
      rp_date: 'तैयार किया गया', rp_goal: 'करियर लक्ष्य', rp_interests: 'रुचियाँ', rp_rec: 'सुझाया गया कोर्स', rp_why: 'कारण', rp_alt: 'वैकल्पिक विकल्प', rp_compare: 'तुलना', rp_fees: 'फीस और अवधि', rp_device: 'डिवाइस की ज़रूरतें', rp_roadmap: 'सीखने का रोडमैप', rp_open: 'बाकी सवाल', rp_links: 'कोर्स लिंक', rp_counsel: 'काउंसलिंग', rp_limits: 'इस सिफ़ारिश की सीमाएँ', rp_limits_v: 'यह सिफ़ारिश आपके उत्तरों और प्रकाशित कोर्स जानकारी से तय नियमों द्वारा बनाई गई है। यह दाखिले, नौकरी, वेतन या परिणाम की गारंटी नहीं है। दिखाई गई फीस सूचीबद्ध फीस है; अंतिम देय राशि, क्लास का समय और पढ़ाने की भाषा संस्थान पुष्टि करता है। यह रिपोर्ट बनाने के लिए कोई व्यक्तिगत जानकारी नहीं ली गई।', rp_none: 'कोई नहीं', rp_notstated: 'नहीं बताया गया',
      ai_off: '', ai_note: '',
      toast_saved: 'आपके उत्तर इस ब्राउज़र टैब में सहेजे गए हैं।', toast_restored: 'आपके पिछले उत्तर वापस लाए गए।', toast_cleared: 'उत्तर हटा दिए गए।', toast_compare: 'कोर्स तुलना में जोड़ा गया।', toast_compare_full: 'अधिकतम 3 कोर्स की तुलना हो सकती है। पहले एक हटाएँ।',
      stepOf: 'चरण', of: '/', nojs: 'इस सलाहकार के लिए JavaScript ज़रूरी है। आप सभी कोर्स देख सकते हैं या काउंसलर से संपर्क कर सकते हैं।',
      labelExplain_STRONG_FIT: 'आपके लक्ष्य और रुचि से मेल, आपके स्तर और बजट में फिट; ज़्यादा से ज़्यादा एक छोटी बात पुष्टि के लिए बाकी।', labelExplain_SUITABLE_OPTION: 'आपके अधिकतर उत्तरों से अच्छा मेल; एक-दो बातें जाँचनी हैं।', labelExplain_EXPLORE_OPTION: 'देखने लायक है, पर आपके जवाबों से कम मेल खाता है।', labelExplain_NEEDS_CONFIRMATION: 'उपयुक्त हो सकता है, पर पहले एक ज़रूरी तथ्य (डिवाइस, पूर्व-ज्ञान या स्किल) की पुष्टि चाहिए।',
      unknownMore: 'कुछ कोर्स विवरण अभी प्रकाशित नहीं हैं; काउंसलर पुष्टि कर सकते हैं।'
    }
  };
  Object.assign(T.en, {
    hero_headline: 'Confused About Which Course to Choose?', hero_h1: 'Find the Right Course for Your Career Goals', hero_lede: 'Discover courses that fit your interests, experience, budget and career goals.', cta_start: 'Find My Right Course', cta_explore: 'Explore All Courses', reassure: 'No phone number required to see your results.',
    how_title: 'How it works', how_1: 'Answer short questions about your goal, interests, budget, device and how you prefer to learn.', how_2: 'Fixed rules compare your answers with the published facts of all 109 Nova Skills courses.', how_3: 'See your best fit and, where the catalogue has them, a lower-cost alternative and an advanced path, each with the reasons.', how_4: 'Compare, print your report, or message a counsellor — only when you choose to.',
    quiz_title: 'Career Advisor questions', results_title: 'Your results', side_title: 'Why we ask', side_1: 'Your answers narrow the list of 109 courses using published facts only.', side_2: 'Nothing is pre-selected. Skip anything you are unsure about.', side_3: 'Your answers stay in this browser tab until you clear them.', side_4: 'No name or phone number is needed to see results.'
  });
  Object.assign(T.hi, {
    hero_headline: 'समझ नहीं आ रहा कि कौन सा कोर्स चुनें?', hero_h1: 'अपने करियर लक्ष्य के लिए सही कोर्स खोजें', hero_lede: 'अपनी रुचि, अनुभव, बजट और करियर लक्ष्य के अनुसार कोर्स खोजें।', cta_start: 'मेरा सही कोर्स खोजें', cta_explore: 'सभी कोर्स देखें', reassure: 'परिणाम देखने के लिए फ़ोन नंबर की ज़रूरत नहीं।',
    how_title: 'यह कैसे काम करता है', how_1: 'अपने लक्ष्य, रुचि, बजट, डिवाइस और सीखने के तरीके पर छोटे सवालों के जवाब दें।', how_2: 'तय नियम आपके जवाबों की तुलना Nova Skills के सभी 109 कोर्स की प्रकाशित जानकारी से करते हैं।', how_3: 'अपना सबसे उपयुक्त कोर्स और, जहाँ कैटलॉग में हों, कम फीस वाला विकल्प और एडवांस्ड रास्ता कारणों सहित देखें।', how_4: 'तुलना करें, रिपोर्ट प्रिंट करें, या काउंसलर को संदेश भेजें — सिर्फ़ तब जब आप चाहें।',
    quiz_title: 'Career Advisor के प्रश्न', results_title: 'आपके परिणाम', side_title: 'हम यह क्यों पूछते हैं', side_1: 'आपके जवाब सिर्फ़ प्रकाशित तथ्यों के आधार पर 109 कोर्स की सूची को छोटा करते हैं।', side_2: 'कुछ भी पहले से चुना हुआ नहीं है। जिसमें पक्का न हों उसे छोड़ दें।', side_3: 'आपके जवाब इस ब्राउज़र टैब में तब तक रहते हैं जब तक आप हटा न दें।', side_4: 'परिणाम देखने के लिए नाम या फ़ोन नंबर की ज़रूरत नहीं।'
  });
  function t(key, params) {
    var s = (T[lang] && T[lang][key] != null) ? T[lang][key] : (T.en[key] != null ? T.en[key] : key);
    if (params) Object.keys(params).forEach(function (k) { s = s.split('{' + k + '}').join(params[k]); });
    return s;
  }
  function inr(n) { return typeof n === 'number' ? n.toLocaleString('en-IN') : ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------------- taxonomy helpers (mirrors data/course-taxonomy.json) ---------------- */
  var CREATE_MAP = { social_poster: ['graphic_design', 'social_media'], short_video: ['video_editing', 'social_media'], website: ['no_code_websites', 'web_development'], marketing_campaign: ['digital_marketing', 'paid_ads'], business_automation: ['business_automation', 'artificial_intelligence'], spreadsheet_report: ['data_analytics', 'office_administration'], '3d_scene': ['3d_visualisation'] };
  var WORK_MAP = { creative: ['graphic_design', 'video_editing', 'ui_ux_design'], people: ['communication', 'digital_marketing', 'job_readiness'], numbers: ['data_analytics', 'accounting', 'office_administration'], technical: ['programming', 'web_development', 'business_automation'], organising: ['project_management', 'office_administration'], business_growth: ['digital_marketing', 'business_operations', 'ecommerce'] };
  var INTEREST_GROUPS = [
    ['g_marketing', ['digital_marketing', 'social_media', 'seo_search', 'paid_ads', 'ecommerce', 'business_operations']],
    ['g_design', ['graphic_design', 'ui_ux_design', 'video_editing', 'motion_graphics', '3d_visualisation', 'ai_content_creation']],
    ['g_tech', ['artificial_intelligence', 'business_automation', 'web_development', 'no_code_websites', 'programming', 'data_analytics']],
    ['g_office', ['office_administration', 'accounting', 'project_management']],
    ['g_career', ['communication', 'freelancing_skills', 'job_readiness', 'personal_branding']],
    ['g_creator', ['youtube_content', 'podcasting']]
  ];
  var TECH_INTERESTS = ['programming', 'web_development', 'artificial_intelligence', 'business_automation', 'data_analytics', 'no_code_websites'];
  var ICONS = { get_job: '💼', start_freelancing: '🧑‍💻', work_from_home: '🏠', grow_business: '📈', start_business: '🚀', become_creator: '🎬', upgrade_skills: '⬆️', learn_ai_automation: '🤖', explore_options: '🧭', learn_for_kids: '🧒', undecided: '❓' };

  /* ---------------- questions ---------------- */
  var Q = [
    { id: 'goal', type: 'single', opts: ['get_job', 'start_freelancing', 'work_from_home', 'grow_business', 'start_business', 'become_creator', 'upgrade_skills', 'learn_ai_automation', 'explore_options', 'learn_for_kids'], key: 'o_', when: function () { return true; }, skippable: false },
    { id: 'interests', type: 'multi', max: 3, key: 'i_', when: function (a) { return a.goal !== 'learn_for_kids'; }, skippable: false },
    { id: 'create', type: 'single', opts: ['social_poster', 'short_video', 'website', 'marketing_campaign', 'business_automation', 'spreadsheet_report', '3d_scene', 'undecided'], key: 'c_', when: function (a) { return a.goal !== 'learn_for_kids' && isUndecided(a); } },
    { id: 'work', type: 'single', opts: ['creative', 'people', 'numbers', 'technical', 'organising', 'business_growth', 'exploring'], key: 'w_', when: function (a) { return a.goal !== 'learn_for_kids' && isUndecided(a); } },
    { id: 'background', type: 'single', opts: ['school_student', 'school_10', 'school_12', 'college_student', 'graduate', 'postgraduate', 'other', 'prefer_not_to_say'], key: 'b_', when: function (a) { return a.goal !== 'learn_for_kids'; } },
    { id: 'occupation', type: 'single', opts: ['school_student', 'college_student', 'graduate', 'working_professional', 'homemaker', 'freelancer', 'business_owner', 'creator', 'prefer_not_to_say'], key: 'a_', when: function (a) { return a.goal !== 'learn_for_kids'; } },
    { id: 'experience', type: 'single', opts: ['complete_beginner', 'basic_knowledge', 'intermediate', 'experienced', 'unsure'], key: 'e_', when: function (a) { return a.goal !== 'learn_for_kids'; } },
    { id: 'budget', type: 'budget', opts: ['under_5k', '5k_10k', '10k_20k', '20k_30k', '30k_50k', 'above_50k', 'custom', 'flexible', 'guidance'], key: 'bd_', when: function () { return true; } },
    { id: 'device', type: 'single', opts: ['smartphone', 'laptop', 'desktop', 'tablet', 'shared_computer', 'planning_to_buy', 'not_sure'], key: 'd_', when: function () { return true; } },
    { id: 'mode', type: 'single', opts: ['online', 'classroom', 'either'], key: 'm_', when: function () { return true; } },
    { id: 'campus', type: 'single', opts: ['yes', 'no', 'unsure'], key: 'y_', when: function (a) { return a.mode === 'classroom'; } },
    { id: 'coding', type: 'single', opts: ['avoid', 'open', 'want'], key: 'cd_', when: function (a) { return a.goal !== 'learn_for_kids' && (a.goal === 'learn_ai_automation' || isUndecided(a) || (a.interests || []).some(function (i) { return TECH_INTERESTS.indexOf(i) >= 0; })); } },
    { id: 'time', type: 'single', opts: ['under_5', '5_10', '10_20', '20_plus', 'unsure'], key: 't_', when: function (a) { return a.goal !== 'learn_for_kids'; } },
    { id: 'depth', type: 'single', opts: ['single_tool', 'short_course', 'foundation', 'job_ready_programme', 'unsure'], key: 'dp_', when: function (a) { return a.goal !== 'learn_for_kids'; } },
    { id: 'skill', type: 'single', opts: ['yes', 'no', 'unsure'], key: 's_', when: function (a) { return a.goal === 'start_freelancing' || (a.interests || []).indexOf('freelancing_skills') >= 0 || a.occupation === 'freelancer'; } },
    { id: 'language', type: 'single', opts: ['hindi', 'english', 'either'], key: 'l_', when: function () { return true; } },
    { id: 'schedule', type: 'single', opts: ['weekday', 'weekend', 'flexible'], key: 'sc_', when: function (a) { return a.goal !== 'learn_for_kids' && ['working_professional', 'college_student', 'school_student', 'business_owner'].indexOf(a.occupation) >= 0; } }
  ];
  function isUndecided(a) { return !a.interests || a.interests.length === 0 || a.interests.indexOf('undecided') >= 0; }
  function activeQuestions() { return Q.filter(function (q) { return q.when(state.answers); }); }

  function buildProfile() {
    // only answers to questions that are still active count; a hidden, outdated answer (e.g. coding after switching to the kids goal) must not constrain the result
    var active = {}; activeQuestions().forEach(function (q) { active[q.id] = true; });
    var a = {}; Object.keys(state.answers).forEach(function (k) { if (active[k] || k === 'budgetCustom') a[k] = state.answers[k]; });
    var interests = (a.interests || []).filter(function (x) { return x !== 'undecided'; });
    if (!interests.length) {
      if (a.create && CREATE_MAP[a.create]) interests = interests.concat(CREATE_MAP[a.create]);
      if (a.work && WORK_MAP[a.work]) interests = interests.concat(WORK_MAP[a.work]);
    }
    if (a.goal === 'learn_for_kids') interests = ['kids_coding'];
    var budget = null;
    if (a.budget === 'custom') budget = { band: 'custom', max: Number(a.budgetCustom) };
    else if (a.budget) budget = { band: a.budget };
    return {
      goal: a.goal || null,
      interests: interests.length ? dedupe(interests) : (isUndecided(a) && a.goal !== 'learn_for_kids' ? ['undecided'] : []),
      background: a.background && a.background !== 'school_student' ? a.background : (a.background === 'school_student' ? 'other' : null),
      audience: a.occupation && a.occupation !== 'prefer_not_to_say' ? a.occupation : null,
      experience: a.experience || null,
      budget: budget,
      device: a.device || null,
      mode: a.mode || null,
      city: a.mode === 'classroom' ? (a.campus === 'no' ? 'other' : a.campus === 'yes' ? 'siddharth nagar' : null) : null,
      coding: a.coding || null,
      time: a.time || null,
      learningPreference: a.depth || null,
      hasSkill: a.skill || null,
      language: a.language && a.language !== 'either' ? a.language : null,
      schedule: a.schedule || null,
      includeAboveBudget: !!state.showAbove
    };
  }
  function dedupe(arr) { var s = {}; return arr.filter(function (x) { if (s[x]) return false; s[x] = 1; return true; }); }

  /* ---------------- storage ---------------- */
  function save() {
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable: continue in memory */ }
  }
  function load() {
    try {
      var raw = sessionStorage.getItem(STATE_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || s.v !== STATE_VERSION || !INDEX || s.indexVersion !== INDEX.v) { sessionStorage.removeItem(STATE_KEY); return null; } // incompatible data is dropped safely
      if (typeof s.answers !== 'object' || s.answers === null) return null;
      return s;
    } catch (e) { return null; }
  }
  function clearState() {
    try { sessionStorage.removeItem(STATE_KEY); sessionStorage.removeItem('ns_advisor_ranking_v1'); } catch (e) { /* ignore */ }
    state = { v: STATE_VERSION, indexVersion: INDEX ? INDEX.v : null, answers: {}, step: 0, view: 'landing', compare: [], showAbove: false, wa: { alt: false, mode: false, budget: false, q: '' } };
  }

  /* ---------------- analytics (routed through the existing choke point; no PII) ---------------- */
  function track(name, params, once) {
    if (once) { var k = name + ':' + JSON.stringify(params || {}); if (firedEvents[k]) return; firedEvents[k] = 1; }
    try {
      if (window.NovaAnalytics && typeof window.NovaAnalytics.trackEvent === 'function') window.NovaAnalytics.trackEvent(name, Object.assign({ advisor_version: ENGINE ? ENGINE.VERSION : '', ui_lang: lang }, params || {}));
    } catch (e) { /* analytics must never break the advisor */ }
  }

  /* ---------------- DOM ---------------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var root, els = {};
  function announce(msg) { var live = $('#ca-live'); if (live) { live.textContent = ''; setTimeout(function () { live.textContent = msg; }, 30); } }
  function toast(msg) { var el = $('#ca-toast'); if (!el) return; el.textContent = msg; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, 3200); }

  function setLang(l, silent) {
    lang = l === 'hi' ? 'hi' : 'en';
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ }
    document.documentElement.setAttribute('data-advisor-lang', lang);
    Array.prototype.forEach.call(document.querySelectorAll('[data-ca-lang]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-ca-lang') === lang ? 'true' : 'false'); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    if (!silent) render();
  }

  function show(view) {
    state.view = view; save();
    ['landing', 'quiz', 'results'].forEach(function (v) { var el = $('#ca-view-' + v); if (el) el.hidden = v !== view; });
    var explain = $('#ca-explainer'); if (explain) explain.hidden = view !== 'landing';
    document.body.classList.toggle('ca-in-advisor', view !== 'landing');
    window.scrollTo({ top: view === 'landing' ? 0 : (($('#ca-top') || {}).offsetTop || 0) - 60, behavior: 'auto' });
  }

  /* ---------------- questionnaire rendering ---------------- */
  function render() {
    if (state.view === 'quiz') renderQuestion();
    else if (state.view === 'results') renderResults();
    else renderLanding();
  }
  function renderLanding() {
    var resumeBtn = $('#ca-resume');
    var saved = load();
    if (resumeBtn) resumeBtn.hidden = !(saved && saved.answers && Object.keys(saved.answers).length);
  }
  function renderQuestion() {
    var qs = activeQuestions();
    if (state.step >= qs.length) { state.step = qs.length - 1; }
    if (state.step < 0) state.step = 0;
    var q = qs[state.step];
    var a = state.answers;
    var html = '';
    html += '<div class="ca-progress"><div class="ca-progress-meta"><span>' + esc(t('step', { n: state.step + 1, t: qs.length })) + '</span><span>' + Math.round(((state.step) / qs.length) * 100) + '%</span></div>' +
      '<div class="ca-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + qs.length + '" aria-valuenow="' + (state.step + 1) + '" aria-label="' + esc(t('step', { n: state.step + 1, t: qs.length })) + '"><span style="width:' + Math.round(((state.step) / qs.length) * 100) + '%"></span></div></div>';
    html += '<fieldset class="ca-fieldset" id="ca-fieldset"><legend class="ca-legend" id="ca-legend">' + esc(t('q_' + q.id)) + '</legend><p class="ca-help" id="ca-help">' + esc(t('q_' + q.id + '_h')) + '</p>';
    if (q.id === 'budget') html += '<p class="ca-note">' + esc(t('bd_meaning')) + '</p>';
    if (q.id === 'interests') {
      html += '<ul class="ca-options" style="margin-bottom:14px">' + option('interests', 'undecided', 'checkbox', (a.interests || []).indexOf('undecided') >= 0, t('o_undecided'), t('o_undecided_s'), ICONS.undecided) + '</ul>';
      INTEREST_GROUPS.forEach(function (g) {
        html += '<h3 style="font-size:.95rem;color:var(--text-muted);margin:14px 0 8px;text-transform:uppercase;letter-spacing:.05em">' + esc(t(g[0])) + '</h3><ul class="ca-options">';
        g[1].forEach(function (v) { html += option('interests', v, 'checkbox', (a.interests || []).indexOf(v) >= 0, t('i_' + v), t('i_' + v + '_s'), null); });
        html += '</ul>';
      });
    } else {
      html += '<ul class="ca-options">';
      q.opts.forEach(function (v) {
        var sub = T.en[q.key + v + '_s'] != null ? t(q.key + v + '_s') : '';
        html += option(q.id, v, 'radio', a[q.id] === v, t(q.key + v), sub, ICONS[v] || null);
      });
      html += '</ul>';
      if (q.id === 'budget') {
        html += '<div class="ca-custom" id="ca-custom-budget"' + (a.budget === 'custom' ? '' : ' hidden') + '><label for="ca-budget-max">' + esc(t('customBudgetLabel')) + '</label><div class="ca-inr"><span aria-hidden="true">₹</span><input id="ca-budget-max" type="number" inputmode="numeric" min="1" step="100" value="' + esc(a.budgetCustom || '') + '" aria-describedby="ca-budget-help" /></div><p class="ca-note" id="ca-budget-help">' + esc(t('customBudgetHelp')) + '</p></div>';
      }
    }
    html += '<p class="ca-error" id="ca-error" role="alert" hidden></p></fieldset>';
    html += '<div class="ca-nav"><div>' + (state.step > 0 ? '<button type="button" class="ca-btn ca-btn-outline" id="ca-back">← ' + esc(t('back')) + '</button>' : '<a class="ca-btn ca-btn-outline" href="#ca-top" id="ca-back-landing">← ' + esc(t('back')) + '</a>') + '</div>' +
      '<div class="ca-nav-right"><button type="button" class="ca-btn-link" id="ca-restart-quiz">' + esc(t('restart')) + '</button>' + (q.skippable !== false ? '<button type="button" class="ca-btn-link" id="ca-skip">' + esc(t('skip')) + '</button>' : '') +
      '<button type="button" class="ca-btn ca-btn-primary" id="ca-next">' + esc(state.step === qs.length - 1 ? t('results') : t('next')) + ' →</button></div></div>';
    $('#ca-question').innerHTML = html;
    renderSummary();
    bindQuestion(q);
    var legend = $('#ca-legend'); if (legend) { legend.setAttribute('tabindex', '-1'); legend.focus({ preventScroll: true }); }
    announce(t('step', { n: state.step + 1, t: qs.length }) + '. ' + t('q_' + q.id));
  }
  function option(name, value, type, checked, title, sub, icon) {
    var id = 'ca-' + name + '-' + value;
    return '<li class="ca-option"><input type="' + type + '" id="' + id + '" name="' + esc(name) + '" value="' + esc(value) + '"' + (checked ? ' checked' : '') + ' /><label for="' + id + '">' + (icon ? '<span class="ca-ico" aria-hidden="true">' + icon + '</span>' : '') + '<span class="ca-opt-text"><span class="ca-opt-title">' + esc(title) + '</span>' + (sub ? '<span class="ca-opt-sub">' + esc(sub) + '</span>' : '') + '</span><span class="ca-check" aria-hidden="true">✓</span></label></li>';
  }
  var currentQ = null;
  function onQuestionChange(e) {
    var q = currentQ; if (!q) return;
    var wrap = $('#ca-question');
    var inp = e.target; if (!inp || !inp.name) return;
    if (q.id === 'interests' && inp.name === 'interests') {
      var checked = Array.prototype.map.call(wrap.querySelectorAll('input[name="interests"]:checked'), function (i) { return i.value; });
      if (inp.value === 'undecided' && inp.checked) { checked = ['undecided']; wrap.querySelectorAll('input[name="interests"]').forEach(function (i) { i.checked = i.value === 'undecided'; }); }
      else if (inp.checked) { checked = checked.filter(function (v) { return v !== 'undecided'; }); var u = wrap.querySelector('input[value="undecided"]'); if (u) u.checked = false; }
      if (checked.filter(function (v) { return v !== 'undecided'; }).length > (q.max || 3)) { inp.checked = false; checked = checked.filter(function (v) { return v !== inp.value; }); showError(t('maxInterests')); } else hideError();
      state.answers.interests = checked;
    } else if (inp.name === q.id) {
      state.answers[q.id] = inp.value;
      if (q.id === 'budget') { var cb = $('#ca-custom-budget'); if (cb) { cb.hidden = inp.value !== 'custom'; if (inp.value === 'custom') { var f = $('#ca-budget-max'); if (f) f.focus(); } } }
      hideError();
    } else return;
    save(); renderSummary();
  }
  function bindQuestion(q) {
    currentQ = q;
    var maxInp = $('#ca-budget-max'); if (maxInp) maxInp.addEventListener('input', function () { state.answers.budgetCustom = maxInp.value; save(); renderSummary(); });
    var back = $('#ca-back'); if (back) back.addEventListener('click', function () { track('career_advisor_back', { step: q.id }); state.step--; save(); renderQuestion(); });
    var bl = $('#ca-back-landing'); if (bl) bl.addEventListener('click', function (e) { e.preventDefault(); show('landing'); render(); });
    var rq = $('#ca-restart-quiz'); if (rq) rq.addEventListener('click', doRestart);
    var skip = $('#ca-skip'); if (skip) skip.addEventListener('click', function () { delete state.answers[q.id]; if (q.id === 'budget') delete state.answers.budgetCustom; advance(q, true); });
    $('#ca-next').addEventListener('click', function () { advance(q, false); });
  }
  function showError(msg) { var e = $('#ca-error'); if (e) { e.textContent = msg; e.hidden = false; } announce(msg); }
  function hideError() { var e = $('#ca-error'); if (e) e.hidden = true; }
  function advance(q, skipped) {
    var a = state.answers;
    if (!skipped) {
      if (q.id === 'interests' && (!a.interests || !a.interests.length)) return showError(t('required'));
      if (q.id !== 'interests' && q.skippable === false && !a[q.id]) return showError(t('required'));
      if (q.id === 'budget' && a.budget === 'custom') { var v = Number(a.budgetCustom); if (!(v > 0)) return showError(t('customBudgetError')); }
    }
    track('career_advisor_step_complete', { step: q.id, skipped: skipped ? 1 : 0 });
    var qs = activeQuestions();
    var idx = qs.indexOf(q);
    if (idx >= qs.length - 1) { finish(); return; }
    state.step = idx + 1; save(); renderQuestion();
  }
  function renderSummary() {
    var el = $('#ca-summary'); if (!el) return;
    var qs = activeQuestions(); var a = state.answers; var html = '';
    qs.forEach(function (q, i) {
      var v = a[q.id]; var label;
      if (q.id === 'interests') label = (v && v.length) ? v.map(function (x) { return x === 'undecided' ? t('o_undecided') : t('i_' + x); }).join(', ') : null;
      else if (q.id === 'budget' && v === 'custom') label = a.budgetCustom ? '₹' + inr(Number(a.budgetCustom)) : t('bd_custom');
      else label = v ? t(q.key + v) : null;
      html += '<li><span class="ca-sum-k">' + esc(t('q_' + q.id)) + '</span><span class="ca-sum-v">' + (label ? esc(label) : '<em style="color:var(--text-light);font-weight:400">' + esc(t('notAnswered')) + '</em>') + (i !== state.step ? ' <button type="button" class="ca-btn-link" data-goto="' + i + '">' + esc(t('editThis')) + '</button>' : '') + '</span></li>';
    });
    el.innerHTML = html;
    el.querySelectorAll('[data-goto]').forEach(function (b) { b.addEventListener('click', function () { state.step = Number(b.getAttribute('data-goto')); save(); if (state.view !== 'quiz') show('quiz'); renderQuestion(); }); });
  }
  function finish() {
    state.view = 'results'; save();
    show('results'); renderResults();
  }

  /* ---------------- results ---------------- */
  function labelHtml(label) { return label ? '<span class="ca-label ca-label-' + esc(label) + '" title="' + esc(t('labelExplain_' + label)) + '">' + esc(t('lb_' + label)) + '</span>' : ''; }
  function goalLabel(g) { return g ? t('o_' + g) : '—'; }
  function interestLabels(list) { return (list || []).map(function (i) { return t('i_' + i); }).join(', '); }
  function reasonText(r) {
    var p = {}; Object.keys(r).forEach(function (k) { p[k] = r[k]; });
    if (r.goal) p.goal = goalLabel(r.goal); if (r.interest) p.interest = t('i_' + r.interest); if (r.fee != null) p.fee = inr(r.fee); if (r.max != null) p.max = inr(r.max);
    return t('why_' + r.code, p);
  }
  function cautionText(c) { return t('c_' + c.code, { text: c.text || '' }); }
  function confirmText(c) {
    var p = c.params || {}; var wanted = p.wanted ? (c.code === 'language' ? t('lang_' + p.wanted) : t('sch_' + p.wanted)) : '';
    return t('k_' + c.code, { wanted: wanted, groups: (p.groups || []).map(function (g) { return g.map(courseName).join(' / '); }).join('; ') });
  }
  function courseName(id) { var c = INDEX.courses.filter(function (x) { return x.id === id; })[0]; return c ? c.n : id; }
  function modeLabels(modes) { return (modes || []).map(function (m) { return m === 'online-live' ? t('m_online') : m === 'classroom' ? t('m_classroom') : m; }).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).join(' · '); }
  function courseCard(o, opts) {
    opts = opts || {};
    var picked = state.compare.indexOf(o.courseId) >= 0;
    return '<article class="ca-course-card' + (opts.best ? ' is-best' : '') + '" data-course="' + esc(o.courseId) + '">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><span class="ca-slot">' + esc(t('slot_' + o.slot)) + '</span>' + labelHtml(o.label) + (o.slot === 'ABOVE_BUDGET' ? '<span class="ca-label ca-label-ABOVE_BUDGET">' + esc(t('over', { n: inr(o.overBudgetBy) })) + '</span>' : '') + '</div>' +
      '<h4>' + esc(o.name) + '</h4><div class="ca-academy">' + esc(INDEX.academies[o.academyId] ? INDEX.academies[o.academyId].n : o.academyId) + '</div>' +
      '<p class="ca-explain">' + esc(o.explanation) + '</p>' +
      '<ul class="ca-facts"><li><span class="k">' + esc(t('f_fee')) + '</span><span class="v">₹' + inr(o.fee) + '</span></li><li><span class="k">' + esc(t('f_duration')) + '</span><span class="v">' + esc(o.duration) + '</span></li><li><span class="k">' + esc(t('f_modes')) + '</span><span class="v">' + esc(modeLabels(o.modes)) + '</span></li><li><span class="k">' + esc(t('f_coding')) + '</span><span class="v">' + esc(t('cr_' + o.codingRequirement)) + '</span></li></ul>' +
      (opts.reasons ? '<ul class="ca-list ticks">' + o.reasons.slice(0, 3).map(function (r) { return '<li>' + esc(reasonText(r)) + '</li>'; }).join('') + '</ul>' : '') +
      (o.differenceNote && opts.diff ? '<p class="ca-note">' + esc(o.differenceNote) + '</p>' : '') +
      '<div class="ca-card-actions"><a class="ca-btn ca-btn-outline ca-btn-sm" href="' + esc(o.coursePath) + '" data-track="recommendation_course_click" data-course="' + esc(o.courseId) + '">' + esc(t('viewCourse')) + '</a>' +
      '<label class="ca-compare-pick"><input type="checkbox" data-compare="' + esc(o.courseId) + '"' + (picked ? ' checked' : '') + ' /> ' + esc(t('pick')) + '</label></div></article>';
  }

  function renderResults() {
    if (state.answers.budget === 'custom' && !(Number(state.answers.budgetCustom) > 0)) { // a blank custom amount must not silently remove the budget ceiling
      var qs0 = activeQuestions(); for (var bi = 0; bi < qs0.length; bi++) if (qs0[bi].id === 'budget') { state.step = bi; break; }
      state.view = 'quiz'; save(); show('quiz'); renderQuestion(); showError(t('customBudgetError')); return;
    }
    var profile = buildProfile();
    var secNo = 0; var N = function () { return ++secNo; }; detailNum = 0;
    var r;
    try { r = ENGINE.recommend(profile, INDEX); } catch (e) { $('#ca-results').innerHTML = '<div class="ca-banner"><h3>' + esc(t('loadFail')) + '</h3></div>'; return; }
    lastResult = r;
    try { // compact ranking for the catalogue's "Recommended for You" sort (ids only, no answers)
      rankedRows = ENGINE.evaluateAll(ENGINE.normaliseProfile(profile, INDEX), INDEX).filter(function (x) { return x.eligible; });
      var ranked = rankedRows.map(function (x) { return x.course.id; });
      var rankedLabels = {}; rankedRows.forEach(function (x) { rankedLabels[x.course.id] = x.label; }); // lets a course page say how it fits (Phase 05D); still no answers stored
      if (ranked.length) sessionStorage.setItem('ns_advisor_ranking_v1', JSON.stringify({ v: 1, engine: ENGINE.VERSION, ids: ranked, labels: rankedLabels })); else sessionStorage.removeItem('ns_advisor_ranking_v1');
    } catch (e) { /* storage unavailable */ }
    // compare picks that no longer appear in this result (answers were edited) are dropped, so nothing stale is compared
    // up to three further eligible courses in rank order (beyond best / lower-cost / alternative), so a learner with several interests can compare more than two
    var shownIds = r.options.concat(r.aboveBudget || []).map(function (o) { return o.courseId; });
    lastMore = r.mode === 'recommendation' ? rankedRows.filter(function (x) { return shownIds.indexOf(x.course.id) < 0 && (x.label === 'STRONG_FIT' || x.label === 'SUITABLE_OPTION') && x.score && x.score.breakdown && x.score.breakdown.interest > 0; }).slice(0, 3).map(function (x) { var o = ENGINE.compare([x.course.id], INDEX)[0]; if (!o) return null; o.slot = 'MORE'; o.label = x.label; o.reasons = (x.score && x.score.reasons) || []; o.constraints = x.constraints || []; o.confirmations = (x.constraints || []).filter(function (c) { return c.status === ENGINE.STATUS.CONFIRM; }); return o; }).filter(Boolean) : [];
    var visibleIds = r.options.concat(r.aboveBudget || [], lastMore, (r.recovery && r.recovery.nearMisses) || []).map(function (o) { return o.courseId; });
    var keptCompare = state.compare.filter(function (id) { return visibleIds.indexOf(id) >= 0; });
    if (keptCompare.length !== state.compare.length) { state.compare = keptCompare; save(); }
    var best = r.options[0] || null;
    var a = state.answers;
    var html = '';
    html += '<div class="ca-results-head"><div><p class="ca-eyebrow" style="color:var(--teal-text)">' + esc(t('advisor')) + '</p><h2 id="ca-results-title" tabindex="-1">' + esc(t('r_title')) + '</h2>' +
      '<div class="ca-direction" aria-label="' + esc(t('s1')) + '">' + (profile.goal ? '<span class="ca-chip navy">' + esc(t('r_goal')) + ': ' + esc(goalLabel(profile.goal)) + '</span>' : '') +
      (profile.interests.length && profile.interests[0] !== 'undecided' ? '<span class="ca-chip">' + esc(t('r_interests')) + ': ' + esc(interestLabels(profile.interests)) + '</span>' : '') +
      (a.mode ? '<span class="ca-chip">' + esc(t('r_mode')) + ': ' + esc(t('m_' + a.mode)) + '</span>' : '') +
      (a.budget ? '<span class="ca-chip">' + esc(t('r_budget')) + ': ' + esc(a.budget === 'custom' ? '₹' + inr(Number(a.budgetCustom)) : t('bd_' + a.budget)) + '</span>' : '') +
      (a.device ? '<span class="ca-chip">' + esc(t('r_device')) + ': ' + esc(t('d_' + a.device)) + '</span>' : '') + '</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="ca-btn ca-btn-outline ca-btn-sm" id="ca-edit">' + esc(t('cta_edit')) + '</button><button type="button" class="ca-btn ca-btn-outline ca-btn-sm" id="ca-restart">' + esc(t('restart')) + '</button></div></div>';

    if ((state.answers.interests || []).indexOf('kids_coding') >= 0 && a.goal !== 'learn_for_kids') html += '<p class="ca-note" style="margin:0 0 14px">' + esc(t('kids_adult_note')) + '</p>';
    if (r.mode === 'discovery' && r.discovery) html += discoveryHtml(r, N());
    if (r.mode === 'no_match') html += noMatchHtml(r);
    if (r.mode === 'nearest') html += '<div class="ca-banner" style="margin-bottom:16px"><h3>' + esc(t('weak_title')) + '</h3><p>' + esc(t('weak_body')) + '</p></div>' + recoveryHtml(r, true);

    if (best) {
      var s2k = r.mode === 'nearest' ? 's2_near' : r.mode === 'discovery' ? 's2_disc' : 's2', s3k = r.mode === 'nearest' ? 's3_near' : r.mode === 'discovery' ? 's3_disc' : 's3';
      html += '<section class="ca-section" aria-labelledby="ca-s2"><h3 id="ca-s2"><span class="ca-num">' + N() + '</span>' + esc(t(s2k)) + '</h3><div class="ca-best">' + courseCard(best, { best: true }) +
        '<div class="ca-card"><h3 style="margin-top:0;font-size:1.05rem;color:var(--navy)">' + esc(t(s3k)) + '</h3><ul class="ca-list ticks">' + best.reasons.map(function (x) { return '<li>' + esc(reasonText(x)) + '</li>'; }).join('') + '</ul>' +
        (best.cautions.length ? '<h4 style="font-size:.95rem;margin:14px 0 6px">' + esc(t('cautions')) + '</h4><ul class="ca-list ticks warn">' + best.cautions.map(function (c) { return '<li>' + esc(cautionText(c)) + '</li>'; }).join('') + '</ul>' : '') +
        '<p class="ca-note">' + esc(t('labelExplain_' + best.label)) + '</p></div></div></section>';
      html += '<section class="ca-section" aria-labelledby="ca-s4"><h3 id="ca-s4"><span class="ca-num">' + N() + '</span>' + esc(t('s4')) + '</h3><div class="ca-card"><ul class="ca-facts">' +
        '<li><span class="k">' + esc(t('f_fee')) + '</span><span class="v">₹' + inr(best.fee) + '</span></li>' +
        '<li><span class="k">' + esc(t('f_duration')) + '</span><span class="v">' + esc(best.duration) + '</span></li><li><span class="k">' + esc(t('f_hours')) + '</span><span class="v">' + (best.guidedHours || '—') + '</span></li>' +
        '<li><span class="k">' + esc(t('f_weekly')) + '</span><span class="v">' + (best.indicativeWeeklyHours || '—') + ' <small>h</small></span></li><li><span class="k">' + esc(t('f_demo')) + '</span><span class="v">' + esc(best.freeDemo ? t('yes') : t('no')) + '</span></li></ul>' +
        '<p class="ca-note">' + esc(t('f_weekly_note')) + '</p><dl style="margin:14px 0 0;display:grid;gap:6px"><div><dt style="font-weight:700;display:inline">' + esc(t('f_total')) + ':</dt> <dd style="display:inline;margin:0">' + esc(t('f_total_v')) + '</dd></div><div><dt style="font-weight:700;display:inline">' + esc(t('f_extra')) + ':</dt> <dd style="display:inline;margin:0">' + esc(t('f_extra_v')) + '</dd></div><div><dt style="font-weight:700;display:inline">' + esc(t('f_plan')) + ':</dt> <dd style="display:inline;margin:0">' + esc(t('f_plan_v')) + '</dd></div></dl></div></section>';
      html += '<section class="ca-section" aria-labelledby="ca-s5"><h3 id="ca-s5"><span class="ca-num">' + N() + '</span>' + esc(t('s5')) + '</h3><div class="ca-card"><ul class="ca-facts">' +
        '<li><span class="k">' + esc(t('f_device')) + '</span><span class="v">' + esc(t('dev_' + best.device.minimum)) + '</span></li><li><span class="k">' + esc(t('f_mobile')) + '</span><span class="v">' + esc(best.device.mobile === 1 ? t('mob_yes') : best.device.mobile === 0 ? t('mob_no') : t('mob_unknown')) + '</span></li>' +
        '<li><span class="k">' + esc(t('f_modes')) + '</span><span class="v">' + esc(modeLabels(best.modes)) + '</span></li><li><span class="k">' + esc(t('f_coding')) + '</span><span class="v">' + esc(t('cr_' + best.codingRequirement)) + '</span></li><li><span class="k">' + esc(t('f_level')) + '</span><span class="v">' + esc(t('e_' + best.beginnerSuitability)) + '</span></li></ul>' +
        '<p style="margin:14px 0 0"><strong>' + esc(t('f_eligibility')) + ':</strong> ' + esc((best.cautions.filter(function (c) { return c.code === 'PRIOR_KNOWLEDGE'; })[0] || {}).text || t('f_none')) + '</p>' +
        (best.tools && best.tools.length ? '<p class="ca-note">' + esc(best.tools.join(' · ')) + '</p>' : '') + '</div></section>';
      html += '<div id="ca-detail-sections" data-course="' + esc(best.courseId) + '"><section class="ca-section"><div class="ca-card" id="ca-detail-loading">' + esc(t('loading')) + '</div></section></div>';
    }

    var others = r.options.slice(1);
    if (best) { detailNum = secNo; secNo += 3; } // sections rendered later by renderDetailSections (skills, projects, roadmap)
    var aboveAvailable = budgetCapped(profile) && r.aboveBudget.length > 0;
    if (others.length || lastMore.length || aboveAvailable) html += '<section class="ca-section" aria-labelledby="ca-s9"><h3 id="ca-s9"><span class="ca-num">' + N() + '</span>' + esc(t('s9')) + '</h3>' +
      (others.length ? '<div class="ca-options-grid">' + others.map(function (o) { return courseCard(o, { reasons: true, diff: true }); }).join('') + '</div>' : '<p class="ca-note">' + esc(t('compareEmpty')) + '</p>') +
      (lastMore.length ? '<h4 style="margin:18px 0 8px">' + esc(t('more_title')) + '</h4><div class="ca-options-grid">' + lastMore.map(function (o) { return courseCard(o, { reasons: true }); }).join('') + '</div>' : '') +
      (aboveAvailable ? '<div style="margin-top:14px"><button type="button" class="ca-btn ca-btn-outline ca-btn-sm" id="ca-toggle-above" aria-expanded="' + (state.showAbove ? 'true' : 'false') + '">' + esc(state.showAbove ? t('hideAbove') : t('showAbove')) + '</button></div>' : '') +
      (state.showAbove && r.aboveBudget.length ? '<p class="ca-note" style="margin:12px 0">' + esc(t('aboveNote')) + '</p><div class="ca-options-grid">' + r.aboveBudget.map(function (o) { return courseCard(o, { reasons: true }); }).join('') + '</div>' : '') + '</section>';

    var comparePool = (best ? 1 : 0) + others.length + lastMore.length + (state.showAbove ? r.aboveBudget.length : 0) + ((r.recovery && r.recovery.nearMisses) || []).length;
    if (comparePool >= 2) html += '<section class="ca-section" aria-labelledby="ca-s10"><h3 id="ca-s10"><span class="ca-num">' + N() + '</span>' + esc(t('s10')) + '</h3><div id="ca-compare"></div></section>';

    if (best) {
      var confirms = best.confirmations;
      html += '<section class="ca-section" aria-labelledby="ca-s11"><h3 id="ca-s11"><span class="ca-num">' + N() + '</span>' + esc(t('s11')) + '</h3><div class="ca-card">' +
        (confirms.length ? '<ul class="ca-list ticks info">' + confirms.map(function (c) { return '<li>' + esc(confirmText(c)) + '</li>'; }).join('') + '</ul>' : '<p>' + esc(t('noConfirm')) + '</p>') +
        '<p class="ca-note">' + esc(t('f_total')) + ': ' + esc(t('f_total_v')) + '. ' + esc(t('f_plan')) + ': ' + esc(t('f_plan_v')) + '.' + (best.evidence.unknownFields ? ' ' + esc(t('unknownMore')) : '') + '</p></div></section>';
      html += '<section class="ca-section" aria-labelledby="ca-s12"><h3 id="ca-s12"><span class="ca-num">' + N() + '</span>' + esc(t('s12')) + '</h3><div class="ca-card">' +
        '<p><strong>' + esc(t('enq_summary')) + '</strong></p><ul class="ca-list" id="ca-enq-summary"><li>' + esc(t('enq_course')) + ': ' + esc(best.name) + '</li>' + (others[0] ? '<li>' + esc(t('enq_alt')) + ': ' + esc(others[0].name) + '</li>' : '') + (a.mode ? '<li>' + esc(t('enq_mode')) + ': ' + esc(t('m_' + a.mode)) + '</li>' : '') + '<li>' + esc(t('enq_intent')) + ': ' + esc(t('enq_counselling')) + '</li></ul>' +
        '<p class="ca-note">' + esc(t('enq_status')) + '</p>' +
        '<div class="ca-cta-grid" style="margin-top:14px"><button type="button" class="ca-btn ca-btn-primary" id="ca-counsel">' + esc(t('cta_discuss')) + '</button>' + (best.freeDemo ? '<button type="button" class="ca-btn ca-btn-navy" id="ca-demo">' + esc(t('cta_demo')) + '</button>' : '') + '<a class="ca-btn ca-btn-outline" href="' + esc(best.coursePath) + '" data-track="recommendation_course_click" data-course="' + esc(best.courseId) + '">' + esc(t('cta_view')) + '</a><button type="button" class="ca-btn ca-btn-outline" id="ca-print">' + esc(t('cta_print')) + '</button></div>' +
        '<div class="ca-wa" style="margin-top:22px"><h4 style="margin:0">' + esc(t('wa_title')) + '</h4><p class="ca-note" style="margin:0">' + esc(t('wa_help')) + '</p><div class="ca-wa-opts">' + (others[0] ? '<label><input type="checkbox" id="ca-wa-alt"' + (state.wa.alt ? ' checked' : '') + ' /> ' + esc(t('wa_alt')) + '</label>' : '') + (a.mode ? '<label><input type="checkbox" id="ca-wa-mode"' + (state.wa.mode ? ' checked' : '') + ' /> ' + esc(t('wa_mode')) + '</label>' : '') + (a.budget ? '<label><input type="checkbox" id="ca-wa-budget"' + (state.wa.budget ? ' checked' : '') + ' /> ' + esc(t('wa_budget')) + '</label>' : '') + '</div>' +
        '<label for="ca-wa-q" style="font-weight:600;font-size:.92rem">' + esc(t('wa_q')) + '</label><input id="ca-wa-q" type="text" maxlength="200" value="' + esc(state.wa.q || '') + '" style="min-height:44px;border:2px solid #cbd5e1;border-radius:12px;padding:0 12px;font:inherit" />' +
        '<label for="ca-wa-text" class="sr-only">WhatsApp message</label><textarea id="ca-wa-text"></textarea><a class="ca-btn ca-btn-primary" id="ca-wa-link" href="https://wa.me/' + WA_NUMBER + '" data-wa-url="" rel="noopener">' + esc(t('cta_wa')) + '</a></div>' +
        '</div></section>';
      html += '<section class="ca-section" aria-labelledby="ca-sp"><details class="ca-details" id="ca-parent-details"><summary id="ca-sp">' + esc(t('sParent')) + '</summary><div class="ca-details-body">' + parentHtml(best, others, profile) + '</div></details></section>';
    }
    $('#ca-results').innerHTML = html;
    bindResults(r, best, others, profile);
    renderCompare();
    if (best) loadDetail(best.courseId).then(function (d) { renderDetailSections(best, d); }).catch(function () { renderDetailError(best); });
    var title = $('#ca-results-title'); if (title) title.focus({ preventScroll: true });
    if (best && window.NovaAnalytics && typeof window.NovaAnalytics.trackCareerAdvisorComplete === 'function') {
      try { window.NovaAnalytics.trackCareerAdvisorComplete({ recommended_course_id: best.courseId, recommended_academy_id: best.academyId, assessment_type: 'career_advisor_v2' }); } catch (e) { /* ignore */ }
    }
    if (r.mode === 'no_match') track('career_advisor_no_match', { blocked_by: Object.keys(r.recovery.blockedBy).join(',') }, true);
    track('recommendation_view', { course_id: best ? best.courseId : '', label: best ? best.label : '', mode: r.mode }, true);
  }
  function budgetCapped(profile) { return profile.budget && (profile.budget.band === 'custom' || ['under_5k', '5k_10k', '10k_20k', '20k_30k', '30k_50k'].indexOf(profile.budget.band) >= 0); }

  function discoveryHtml(r, num) {
    return '<section class="ca-section" aria-labelledby="ca-disc"><h3 id="ca-disc"><span class="ca-num">' + num + '</span>' + esc(t('disc_title')) + '</h3><p class="ca-note" style="margin:0 0 12px">' + esc(t('disc_note')) + '</p><div class="ca-clusters">' +
      r.discovery.clusters.map(function (c) {
        var s = c.starter;
        return '<div class="ca-cluster"><h4>' + esc(t('i_' + c.interest)) + '</h4><div class="ca-cl-ex">' + esc(t('i_' + c.interest + '_s')) + ' · ' + esc(t('disc_count', { n: c.courseCount })) + ' · ' + esc(t('disc_from', { fee: inr(c.cheapestFee) })) + '</div>' +
          '<div class="ca-cl-course"><strong>' + esc(t('slot_DISCOVERY')) + ':</strong> ' + esc(s.name) + ' — ₹' + inr(s.fee) + ', ' + esc(s.duration) + ' ' + labelHtml(s.label) + '</div>' +
          ((s.confirmations || []).length ? '<div class="ca-cl-ex"><strong>' + esc(t('confirmations')) + ':</strong> ' + esc(s.confirmations.map(confirmText).join('; ')) + '</div>' : '') +
          (s.firstPracticalTask ? '<div class="ca-cl-ex"><strong>' + esc(t('disc_daily')) + ':</strong> ' + esc(s.firstPracticalTask) + (s.practicalTasks[0] ? '; ' + esc(s.practicalTasks[0]) : '') + '</div>' : '') +
          '<button type="button" class="ca-btn ca-btn-outline ca-btn-sm" data-explore="' + esc(c.interest) + '">' + esc(t('disc_pick')) + '</button></div>';
      }).join('') + '</div></section>';
  }
  function noMatchHtml(r) { return '<div class="ca-banner" style="margin-bottom:16px"><h3>' + esc(t('nm_title')) + '</h3><p>' + esc(t('nm_body')) + '</p></div>' + recoveryHtml(r, false); }
  function recoveryHtml(r, nearest) {
    var rec = r.recovery; if (!rec) return '';
    var reasons = Object.keys(rec.blockedBy).filter(function (k) { return k !== 'audience' || state.answers.goal === 'learn_for_kids'; }).map(function (k) { return '<li>' + esc(t('nm_reason_' + k, { n: rec.blockedBy[k] })) + '</li>'; }).join('');
    if (reasons) reasons += '<li class="ca-note">' + esc(t('nm_overlap')) + '</li>';
    var sugg = rec.suggestions.filter(function (s) { return ['RAISE_BUDGET', 'TRY_ONLINE', 'DEVICE_ACCESS', 'CODING_OPTIONAL', 'START_WITH_FOUNDATION'].indexOf(s.code) >= 0; }).map(function (s) {
      return '<li>' + esc(t('sg_' + s.code, { fee: inr(s.cheapestBlocked || 0), target: inr(s.target || 0), opens: s.opens, courses: (s.courses || []).map(courseName).join(', ') })) + '</li>';
    }).join('');
    var minFee = Math.min.apply(null, INDEX.courses.map(function (c) { return c.fee; }));
    var near = rec.nearMisses.length ? '<h4 style="margin:16px 0 8px">' + esc(t('near_title')) + '</h4><div class="ca-options-grid">' + rec.nearMisses.map(function (o) { return courseCard(o, {}).replace('</article>', '<p class="ca-note">' + esc(t('near_blocked', { k: t('k_' + o.blockedBy, { wanted: '', groups: '' }) })) + '</p></article>'); }).join('') + '</div>' : '';
    return '<section class="ca-section"><div class="ca-card">' + (reasons ? '<ul class="ca-list">' + reasons + '</ul>' : '') + (sugg ? '<ul class="ca-list ticks info" style="margin-top:10px">' + sugg + '</ul>' : '') +
      '<div class="ca-cta-grid" style="margin-top:16px"><button type="button" class="ca-btn ca-btn-primary" data-act="edit">' + esc(t('sg_EDIT')) + '</button><a class="ca-btn ca-btn-outline" href="/courses.html?sort=price-asc">' + esc(t('sg_LOWER')) + '</a><button type="button" class="ca-btn ca-btn-outline" data-act="related">' + esc(t('sg_RELATED')) + '</button><button type="button" class="ca-btn ca-btn-outline" data-act="counsel">' + esc(t('sg_TALK_TO_COUNSELLOR')) + '</button><a class="ca-btn ca-btn-outline" href="/courses.html">' + esc(t('sg_BROWSE_CATALOGUE')) + '</a></div>' + (nearest ? '' : near) + '</div></section>';
  }
  function parentHtml(best, others, profile) {
    var rows = [[t('p_course'), best.name + ' (' + (INDEX.academies[best.academyId] || {}).n + ')'], [t('p_why'), best.reasons.slice(0, 3).map(reasonText).join(' ')], [t('p_duration'), best.duration + (best.guidedHours ? ' · ' + best.guidedHours + ' h' : '')], [t('p_fee'), '₹' + inr(best.fee)], [t('p_money'), t('p_money_v')], [t('p_mode'), modeLabels(best.modes)], [t('p_elig'), (best.cautions.filter(function (c) { return c.code === 'PRIOR_KNOWLEDGE'; })[0] || {}).text || t('f_none')], [t('p_work'), best.practicalTasks.join('; ')], [t('p_device'), t('dev_' + best.device.minimum) + ' · ' + (best.device.mobile === 1 ? t('mob_yes') : best.device.mobile === 0 ? t('mob_no') : t('mob_unknown'))], [t('p_cert'), t('p_cert_v')], [t('p_place'), best.placementSupport ? t('p_place_v_yes') : t('p_place_v_no')], [t('p_ask'), best.confirmations.map(confirmText).concat([t('f_total_v')]).join('; ')], [t('p_contact'), t('p_contact_v')]];
    return '<p class="ca-note" style="margin-top:0">' + esc(t('parent_intro')) + '</p><div class="ca-parent" style="border:0;padding:0"><dl>' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl></div>';
  }

  function bindResults(r, best, others, profile) {
    var wrap = $('#ca-results');
    var edit = $('#ca-edit'); if (edit) edit.addEventListener('click', goEdit);
    var restart = $('#ca-restart'); if (restart) restart.addEventListener('click', doRestart);
    wrap.querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { var act = b.getAttribute('data-act'); if (act === 'edit') goEdit(); if (act === 'counsel') openCounselling(best, others[0]); if (act === 'related') { state.answers.interests = ['undecided']; delete state.answers.create; delete state.answers.work; state.step = Math.max(0, activeQuestions().findIndex(function (q) { return q.id === 'create'; })); save(); show('quiz'); renderQuestion(); } }); });
    wrap.querySelectorAll('[data-explore]').forEach(function (b) { b.addEventListener('click', function () { state.answers.interests = [b.getAttribute('data-explore')]; delete state.answers.create; delete state.answers.work; save(); track('recommendation_alternative_view', { interest: b.getAttribute('data-explore') }); renderResults(); }); });
    wrap.querySelectorAll('[data-track="recommendation_course_click"]').forEach(function (l) { l.addEventListener('click', function () { track('recommendation_course_click', { course_id: l.getAttribute('data-course') }); }); });
    var above = $('#ca-toggle-above'); if (above) above.addEventListener('click', function () { state.showAbove = !state.showAbove; save(); track('recommendation_alternative_view', { above_budget: state.showAbove ? 1 : 0 }); renderResults(); setTimeout(function () { var b = $('#ca-toggle-above'); if (b) b.focus(); }, 0); });
    var counsel = $('#ca-counsel'); if (counsel) counsel.addEventListener('click', function () { openCounselling(best, others[0]); });
    var demo = $('#ca-demo'); if (demo) demo.addEventListener('click', function () { openDemo(best); });
    var print = $('#ca-print'); if (print) print.addEventListener('click', function () { printReport(r, best, others, profile); });
    ['ca-wa-alt', 'ca-wa-mode', 'ca-wa-budget'].forEach(function (id) { var el = $('#' + id); if (el) el.addEventListener('change', function () { state.wa[id.replace('ca-wa-', '')] = el.checked; save(); updateWhatsApp(best, others[0]); }); });
    var q = $('#ca-wa-q'); if (q) q.addEventListener('input', function () { state.wa.q = q.value.slice(0, 200); save(); updateWhatsApp(best, others[0]); });
    var waText = $('#ca-wa-text'); if (waText) waText.addEventListener('input', function () { var link = $('#ca-wa-link'); if (link) link.setAttribute('data-wa-url', 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(waText.value)); });
    // the message is never placed in the anchor's href (outbound-click analytics would capture it); it is opened only on click
    var waLink = $('#ca-wa-link'); if (waLink) waLink.addEventListener('click', function (e) { e.preventDefault(); track('advisor_whatsapp_click', { course_id: best ? best.courseId : '' }); var u = waLink.getAttribute('data-wa-url') || ('https://wa.me/' + WA_NUMBER); window.open(u, '_blank', 'noopener'); });
    if (best) updateWhatsApp(best, others[0]);
    var pd = $('#ca-parent-details'); if (pd) pd.addEventListener('toggle', function () { if (pd.open) track('recommendation_parent_summary_view', { course_id: best.courseId }, true); });
  }
  function onCompareChange(e) {
    var cb = e.target; if (!cb || !cb.hasAttribute('data-compare')) return;
    var id = cb.getAttribute('data-compare');
    if (cb.checked) { if (state.compare.length >= 3) { cb.checked = false; toast(t('toast_compare_full')); return; } if (state.compare.indexOf(id) < 0) state.compare.push(id); track('recommendation_compare', { course_id: id, count: state.compare.length }); toast(t('toast_compare')); }
    else state.compare = state.compare.filter(function (x) { return x !== id; });
    save(); renderCompare();
  }
  function goEdit() { track('recommendation_edit', {}); state.step = 0; save(); show('quiz'); renderQuestion(); }
  function doRestart() { if (!window.confirm(t('restartConfirm'))) return; clearState(); save(); show('landing'); render(); toast(t('toast_cleared')); }

  function updateWhatsApp(best, alt) {
    var a = state.answers; var ta = $('#ca-wa-text'); var link = $('#ca-wa-link'); if (!ta || !link) return;
    var nearMode = lastResult && lastResult.mode === 'nearest'; var discMode = lastResult && lastResult.mode === 'discovery';
    var msg = t('wa_msg', {
      rec: t(nearMode ? 'wa_rec_near' : discMode ? 'wa_rec_disc' : 'wa_rec', { course: best.name }),
      goal: a.goal ? goalLabel(a.goal) : (lang === 'hi' ? 'करियर मार्गदर्शन' : 'career guidance'),
      course: best.name,
      alt: state.wa.alt && alt ? t('wa_alt_line', { alt: alt.name }) : '',
      mode: state.wa.mode && a.mode ? t('wa_mode_line', { mode: t('m_' + a.mode) }) : '',
      budget: state.wa.budget && a.budget ? t('wa_budget_line', { budget: a.budget === 'custom' ? '₹' + inr(Number(a.budgetCustom)) : t('bd_' + a.budget) }) : '',
      q: state.wa.q ? t('wa_q_line', { q: state.wa.q }) : ''
    }).replace(/\n{3,}/g, '\n\n');
    ta.value = msg;
    link.setAttribute('data-wa-url', 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(msg));
  }

  function openCounselling(best, alt) {
    if (!best) { if (typeof window.openCounsellingModal === 'function') window.openCounsellingModal({ sourceCta: 'career_advisor_no_match', sourcePage: '/assessment' }); return; }
    track('advisor_counselling_click', { course_id: best.courseId });
    if (typeof window.openCounsellingModal !== 'function') { window.location.href = '/contact/'; return; }
    window.openCounsellingModal({ courseId: best.courseId, courseName: best.name, academyId: best.academyId, academyName: (INDEX.academies[best.academyId] || {}).n || '', sourceCta: 'career_advisor_result', sourcePage: '/assessment' });
    prefillModal('counselling', best, alt, 'counselling');
  }
  function openDemo(best) {
    track('advisor_demo_request', { course_id: best.courseId });
    if (typeof window.openDemoModal !== 'function') { openCounselling(best); return; }
    window.openDemoModal({ courseId: best.courseId, courseName: best.name, academyId: best.academyId, academyName: (INDEX.academies[best.academyId] || {}).n || '', sourceCta: 'career_advisor_demo', sourcePage: '/assessment' });
    prefillModal('demo', best, null, 'demo');
  }
  // Pre-fills the editable summary in the existing modal (message + mode). Nothing is submitted here.
  function prefillModal(kind, best, alt, intent) {
    setTimeout(function () {
      var a = state.answers;
      var msg = document.getElementById(kind + '-message') || document.querySelector('#' + kind + '-booking-form textarea');
      var summary = ['Career Advisor: ' + (intent === 'demo' ? 'free demo request' : 'discuss recommendation'), 'Recommended: ' + best.name + ' (' + best.courseId + ')', alt ? 'Alternative: ' + alt.name : '', a.mode ? 'Mode: ' + t('m_' + a.mode) : '', a.goal ? 'Goal: ' + T.en['o_' + a.goal] : ''].filter(Boolean).join(' | ');
      if (msg && !msg.value) msg.value = summary.slice(0, 480);
      var modeSel = document.getElementById(kind + '-mode-select');
      if (modeSel && a.mode) { var want = a.mode === 'classroom' ? /classroom/i : a.mode === 'online' ? /online/i : null; if (want) Array.prototype.some.call(modeSel.options, function (o) { if (want.test(o.textContent) || want.test(o.value)) { modeSel.value = o.value; return true; } return false; }); }
    }, 60);
  }

  /* ---------------- detail sections (lazy) ---------------- */
  function loadDetail(id) {
    if (detailCache[id]) return Promise.resolve(detailCache[id]);
    if (!/^[a-z0-9-]+$/.test(id)) return Promise.reject(new Error('bad id'));
    return fetch('/data/course-intelligence/' + id + '.json', { credentials: 'omit' }).then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); }).then(function (d) { detailCache[id] = d; return d; });
  }
  function renderDetailError(best) {
    var wrap = $('#ca-detail-sections'); if (!wrap) return;
    wrap.innerHTML = '<section class="ca-section"><div class="ca-banner"><p>' + esc(t('loadFail')) + '</p><button type="button" class="ca-btn ca-btn-outline ca-btn-sm" id="ca-retry" style="margin-top:10px">' + esc(t('retry')) + '</button></div></section>';
    var b = $('#ca-retry'); if (b) b.addEventListener('click', function () { wrap.innerHTML = '<section class="ca-section"><div class="ca-card">' + esc(t('loading')) + '</div></section>'; loadDetail(best.courseId).then(function (d) { renderDetailSections(best, d); }, function () { renderDetailError(best); }); });
  }
  function renderDetailSections(best, d) {
    var wrap = $('#ca-detail-sections'); if (!wrap || wrap.getAttribute('data-course') !== best.courseId) return;
    var rm = ENGINE.roadmap(d) || {};
    var skills = (d.practicalLearning.skillsTaught.value || []).slice(0, 8);
    var projects = (d.practicalLearning.actualProjects.value && d.practicalLearning.actualProjects.value.length ? d.practicalLearning.actualProjects.value : best.practicalTasks).slice(0, 6);
    var stages = (rm.stages || []).slice(0, 8);
    var html = '';
    html += '<section class="ca-section" aria-labelledby="ca-s6"><h3 id="ca-s6"><span class="ca-num">' + (detailNum + 1) + '</span>' + esc(t('s6')) + '</h3><div class="ca-card">' + (skills.length ? '<ul class="ca-list ticks">' + skills.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '<p class="ca-note">' + esc(t('unknownMore')) + '</p>') + '</div></section>';
    html += '<section class="ca-section" aria-labelledby="ca-s7"><h3 id="ca-s7"><span class="ca-num">' + (detailNum + 2) + '</span>' + esc(t('s7')) + '</h3><div class="ca-card">' + (projects.length ? '<ul class="ca-list">' + projects.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '<p class="ca-note">' + esc(t('unknownMore')) + '</p>') + (d.practicalLearning.notCovered.value ? '<p class="ca-note"><strong>' + esc(t('notCovered')) + ':</strong> ' + esc(String(d.practicalLearning.notCovered.value).slice(0, 300)) + '</p>' : '') + '</div></section>';
    html += '<section class="ca-section" aria-labelledby="ca-s8"><h3 id="ca-s8"><span class="ca-num">' + (detailNum + 3) + '</span>' + esc(t('s8')) + '</h3><div class="ca-card"><ol class="ca-roadmap">' +
      '<li><div class="t">' + esc(t('rmStart')) + '</div><div class="d">' + esc(rm.duration || best.duration) + (rm.indicativeWeeklyHours ? ' · ~' + rm.indicativeWeeklyHours + ' h/' + (lang === 'hi' ? 'सप्ताह' : 'week') : '') + (rm.firstPracticalTask ? ' · ' + esc(t('rmFirst')) + ': ' + esc(rm.firstPracticalTask) : '') + '</div></li>' +
      stages.map(function (s) { return '<li><div class="t">' + esc(s.title) + '</div>' + (s.focus ? '<div class="d">' + esc(s.focus) + '</div>' : (s.lessons ? '<div class="d">' + s.lessons + (lang === 'hi' ? ' पाठ' : ' lessons') + '</div>' : '')) + '</li>'; }).join('') +
      (projects.length ? '<li><div class="t">' + esc(t('rmProjects')) + '</div><div class="d">' + esc(projects.slice(0, 2).join('; ')) + '</div></li>' : '') +
      '<li><div class="t">' + esc(t('rmNext')) + '</div><div class="d">' + esc(((rm.nextSteps && rm.nextSteps.courses) || []).map(courseName).join(', ') || (rm.nextSteps && rm.nextSteps.statement) || '—') + '</div></li></ol>' +
      '<p class="ca-note">' + esc(t('roadmapNote')) + (rm.certification ? ' ' + esc(t('rmCert')) + ': ' + esc(String(rm.certification).slice(0, 160)) : '') + '</p></div></section>';
    var careers = rm.careers || []; var fl = rm.freelance || [];
    if (careers.length || fl.length) html += '<section class="ca-section"><details class="ca-details"><summary>' + esc(t('careers')) + '</summary><div class="ca-details-body">' + (careers.length ? '<ul class="ca-list">' + careers.slice(0, 8).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '') + (fl.length ? '<h4 style="font-size:.95rem;margin:12px 0 6px">' + esc(t('freelance')) + '</h4><ul class="ca-list">' + fl.slice(0, 6).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '') + '<p class="ca-note">' + esc(t('careersNote')) + '</p></div></details></section>';
    wrap.innerHTML = html;
  }

  /* ---------------- compare (reusable: window.NovaCourseCompare) ---------------- */
  var COMPARE_ROWS = [
    ['purpose', function (o) { return o.explanation; }],
    ['audience', function (o) { return (o.aud || []).map(function (x) { return t('a_' + x); }).join(', '); }],
    ['level', function (o) { return t('e_' + o.beginnerSuitability) + ' · ' + o.level; }],
    ['fee', function (o) { return '₹' + inr(o.fee); }],
    ['total', function () { return t('f_total_v'); }],
    ['duration', function (o) { return o.duration + (o.guidedHours ? ' · ' + o.guidedHours + ' h' : ''); }],
    ['eligibility', function (o) { return o.req || t('f_none'); }],
    ['coding', function (o) { return t('cr_' + o.codingRequirement); }],
    ['device', function (o) { return t('dev_' + o.device.minimum) + ' · ' + (o.device.mobile === 1 ? t('mob_yes') : o.device.mobile === 0 ? t('mob_no') : t('mob_unknown')); }],
    ['software', function (o) { return o.swEvidence === 'V' ? t('f_extra_v').split(';')[0] : t('k_software'); }],
    ['mode', function (o) { return modeLabels(o.modes); }],
    ['outcomes', function (o) { return (o.practicalTasks || []).join('; '); }],
    ['careers', function (o) { var d = detailCache[o.courseId]; return d ? (d.careerMapping.possibleCareerDirections.value || []).slice(0, 4).join(', ') || '—' : '…'; }],
    ['confirm', function (o) { return (o.confirmations || []).map(confirmText).join('; ') || t('rp_none'); }]
  ];
  var COMPARE_LABELS = { en: { purpose: 'Main purpose', audience: 'Suitable for', level: 'Learning level', fee: 'Listed fee', total: 'Known total cost', duration: 'Duration', eligibility: 'Eligibility / prior knowledge', coding: 'Coding', device: 'Device', software: 'Software expenses', mode: 'Learning mode', outcomes: 'Practical outcomes', careers: 'Possible career directions', confirm: 'Needs confirmation' }, hi: { purpose: 'मुख्य उद्देश्य', audience: 'किनके लिए', level: 'सीखने का स्तर', fee: 'सूचीबद्ध फीस', total: 'ज्ञात कुल लागत', duration: 'अवधि', eligibility: 'योग्यता / पूर्व-ज्ञान', coding: 'कोडिंग', device: 'डिवाइस', software: 'सॉफ़्टवेयर खर्च', mode: 'सीखने का तरीका', outcomes: 'व्यावहारिक परिणाम', careers: 'संभावित करियर दिशाएँ', confirm: 'पुष्टि ज़रूरी' } };
  function compareOptions() {
    var pool = lastResult ? lastResult.options.concat(lastResult.aboveBudget || [], lastMore || [], (lastResult.recovery && lastResult.recovery.nearMisses) || []) : [];
    return state.compare.map(function (id) {
      var o = pool.filter(function (x) { return x.courseId === id; })[0];
      if (!o) { var c = ENGINE.compare([id], INDEX)[0]; if (!c) return null; o = c; }
      var idxC = INDEX.courses.filter(function (x) { return x.id === id; })[0] || {};
      o.aud = idxC.aud; o.req = idxC.req; o.swEvidence = idxC.sw; return o;
    }).filter(Boolean);
  }
  function renderCompare() {
    var el = $('#ca-compare'); if (!el) return;
    var opts = compareOptions();
    if (opts.length < 2) { el.innerHTML = '<p class="ca-note">' + esc(t('compareEmpty')) + ' (' + opts.length + '/3)</p>'; return; }
    el.innerHTML = window.NovaCourseCompare.renderHtml(opts, { lang: lang });
    opts.forEach(function (o) { if (!detailCache[o.courseId]) loadDetail(o.courseId).then(function () { renderCompare(); }, function () { /* leave placeholder */ }); });
  }
  window.NovaCourseCompare = {
    rows: COMPARE_ROWS,
    renderHtml: function (opts, cfg) {
      var l = (cfg && cfg.lang) || 'en'; var L = COMPARE_LABELS[l] || COMPARE_LABELS.en;
      var table = '<div class="ca-table-wrap"><table class="ca-table"><caption class="sr-only">' + esc(t('s10')) + '</caption><thead><tr><th scope="col"></th>' + opts.map(function (o) { return '<th scope="col">' + esc(o.name) + '<br><span style="font-weight:500;color:var(--text-muted)">' + esc((INDEX.academies[o.academyId] || {}).n || '') + '</span></th>'; }).join('') + '</tr></thead><tbody>';
      var cards = opts.map(function (o) { return '<div class="ca-card"><h4 style="margin:0 0 10px;color:var(--navy)">' + esc(o.name) + '</h4><dl style="margin:0;display:grid;gap:8px">'; });
      COMPARE_ROWS.forEach(function (row) {
        var vals = opts.map(function (o) { return row[1](o); });
        var differs = vals.some(function (v) { return v !== vals[0]; });
        table += '<tr><th scope="row">' + esc(L[row[0]]) + '</th>' + vals.map(function (v) { return '<td' + (differs ? ' class="diff"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>';
        vals.forEach(function (v, i) { cards[i] += '<div><dt style="font-size:.8rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em">' + esc(L[row[0]]) + (differs ? ' ◆' : '') + '</dt><dd style="margin:0">' + esc(v) + '</dd></div>'; });
      });
      table += '</tbody></table></div>';
      return table + '<div class="ca-cards-compare">' + cards.map(function (c) { return c + '</dl></div>'; }).join('') + '</div><p class="ca-note">' + esc(t('diffNote')) + '</p>';
    }
  };

  /* ---------------- printable report ---------------- */
  function printReport(r, best, others, profile) {
    track('career_report_print', { course_id: best.courseId });
    var rep = $('#ca-report'); if (!rep) return;
    rep.setAttribute('lang', lang === 'hi' ? 'hi' : 'en');
    var a = state.answers;
    var detail = detailCache[best.courseId]; var rm = detail ? ENGINE.roadmap(detail) : null;
    var cmpOpts = compareOptions();
    var date = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    var sec = function (title, body) { return '<section><h2>' + esc(title) + '</h2>' + body + '</section>'; };
    var html = '<div class="rp-head"><img src="/branding%20content/Horizontal%20Logo.svg" alt="Nova Skills" /><div class="rp-muted">' + esc(t('rp_date')) + ': ' + esc(date) + '</div></div>' +
      '<h1>' + esc(t('sReport')) + '</h1><p class="rp-muted">' + esc(t('advisor')) + ' · novaskills.in/assessment</p>' +
      sec(t('rp_goal'), '<p>' + esc(goalLabel(profile.goal)) + '</p>') +
      sec(t('rp_interests'), '<p>' + esc(profile.interests[0] === 'undecided' ? t('o_undecided') : interestLabels(profile.interests)) + '</p>') +
      sec(t('rp_answers'), '<p>' + esc([a.mode ? t('r_mode') + ': ' + t('m_' + a.mode) : '', a.budget ? t('r_budget') + ': ' + (a.budget === 'custom' ? '₹' + inr(Number(a.budgetCustom)) : t('bd_' + a.budget)) : '', a.device ? t('r_device') + ': ' + t('d_' + a.device) : '', a.experience ? t('q_experience') + ' ' + t('o_' + a.experience) : ''].filter(Boolean).join(' · ') || t('notAnswered')) + '</p>') +
      sec(t('rp_rec'), '<div class="rp-box"><strong>' + esc(best.name) + '</strong> — ' + esc((INDEX.academies[best.academyId] || {}).n || '') + '<br>' + esc(t('lb_' + best.label)) + ' — ' + esc(t('labelExplain_' + best.label)) + '<br>' + esc(best.explanation) + '</div>') +
      sec(t('rp_why'), '<ul>' + best.reasons.map(function (x) { return '<li>' + esc(reasonText(x)) + '</li>'; }).join('') + best.cautions.map(function (c) { return '<li>' + esc(cautionText(c)) + '</li>'; }).join('') + '</ul>') +
      sec(t('rp_alt'), others.length ? '<ul>' + others.map(function (o) { return '<li><strong>' + esc(o.name) + '</strong> (' + esc(t('slot_' + o.slot)) + ') — ₹' + inr(o.fee) + ', ' + esc(o.duration) + (o.differenceNote ? '. ' + esc(o.differenceNote) : '') + '</li>'; }).join('') + '</ul>' : '<p>' + esc(t('rp_none')) + '</p>') +
      (cmpOpts.length >= 2 ? sec(t('rp_compare'), '<table><thead><tr><th></th>' + cmpOpts.map(function (o) { return '<th>' + esc(o.name) + '</th>'; }).join('') + '</tr></thead><tbody>' + COMPARE_ROWS.filter(function (row) { return ['fee', 'duration', 'level', 'coding', 'device', 'mode', 'confirm'].indexOf(row[0]) >= 0; }).map(function (row) { return '<tr><th>' + esc((COMPARE_LABELS[lang] || COMPARE_LABELS.en)[row[0]]) + '</th>' + cmpOpts.map(function (o) { return '<td>' + esc(row[1](o)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>') : '') +
      sec(t('rp_fees'), '<table><tbody><tr><th>' + esc(t('f_fee')) + '</th><td>₹' + inr(best.fee) + '</td></tr><tr><th>' + esc(t('f_duration')) + '</th><td>' + esc(best.duration) + (best.guidedHours ? ' · ' + best.guidedHours + ' h' : '') + '</td></tr><tr><th>' + esc(t('f_total')) + '</th><td>' + esc(t('f_total_v')) + '</td></tr><tr><th>' + esc(t('f_plan')) + '</th><td>' + esc(t('f_plan_v')) + '</td></tr><tr><th>' + esc(t('f_extra')) + '</th><td>' + esc(t('f_extra_v')) + '</td></tr></tbody></table>') +
      sec(t('rp_device'), '<p>' + esc(t('dev_' + best.device.minimum)) + ' · ' + esc(best.device.mobile === 1 ? t('mob_yes') : best.device.mobile === 0 ? t('mob_no') : t('mob_unknown')) + ' · ' + esc(t('cr_' + best.codingRequirement)) + '</p>') +
      sec(t('rp_roadmap'), rm ? '<ol>' + rm.stages.slice(0, 8).map(function (s) { return '<li>' + esc(s.title) + (s.focus ? ' — ' + esc(s.focus) : '') + '</li>'; }).join('') + '</ol><p class="rp-muted">' + esc(t('roadmapNote')) + '</p>' : '<p>' + esc(best.practicalTasks.join('; ')) + '</p>') +
      sec(t('rp_open'), '<ul>' + best.confirmations.map(function (c) { return '<li>' + esc(confirmText(c)) + '</li>'; }).join('') + '<li>' + esc(t('f_total')) + ': ' + esc(t('f_total_v')) + '</li></ul>') +
      sec(t('rp_links'), '<ul>' + [best].concat(others).map(function (o) { return '<li><a href="https://novaskills.in' + esc(o.coursePath) + '">' + esc(o.name) + '</a> — https://novaskills.in' + esc(o.coursePath) + '</li>'; }).join('') + '</ul>') +
      sec(t('rp_counsel'), '<p>' + esc(t('p_contact_v')) + '</p>') +
      sec(t('rp_limits'), '<p class="rp-muted">' + esc(t('rp_limits_v')) + '</p>');
    rep.innerHTML = html;
    document.body.classList.add('ca-printing');
    var done = function () { document.body.classList.remove('ca-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(function () { window.print(); setTimeout(done, 60000); }, 50); // afterprint normally fires first; the fallback only guards browsers without it
  }

  /* ---------------- boot ---------------- */
  function init() {
    root = $('#career-advisor'); if (!root || !ENGINE || !INDEX) return;
    try { lang = localStorage.getItem(LANG_KEY) === 'hi' ? 'hi' : 'en'; } catch (e) { lang = 'en'; }
    var saved = load();
    if (saved) { state = saved; state.wa = state.wa || { alt: false, mode: false, budget: false, q: '' }; state.compare = state.compare || []; }
    document.querySelectorAll('[data-ca-lang]').forEach(function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-ca-lang')); track('career_advisor_language', { ui_lang: lang }); }); });
    var start = $('#ca-start'); if (start) start.addEventListener('click', function () { if (saved && Object.keys(saved.answers).length && saved.view !== 'landing') { /* fresh start requested explicitly */ } clearState(); track('career_advisor_start', {}); show('quiz'); renderQuestion(); });
    // Direct start (homepage "Find My Course" → /assessment.html?start=1): open the first question straight away. The landing
    // page stays available (the first question's "back to intro" link and a plain /assessment.html visit), and a visitor who
    // already has answers saved keeps them (the resume flow below is offered instead of a silent reset).
    var directStart = /[?&]start=1(?:&|$)/.test(window.location.search);
    var directStarted = false;
    if (directStart && start && !(saved && Object.keys(saved.answers || {}).length)) { clearState(); saved = null; directStarted = true; track('career_advisor_start', { entry: 'direct' }); }
    var resume = $('#ca-resume'); if (resume) resume.addEventListener('click', function () { var s = load(); if (!s) return; state = s; track('career_advisor_resume', { step: state.step }); if (state.view === 'results') { show('results'); renderResults(); } else { show('quiz'); renderQuestion(); } toast(t('toast_restored')); });
    // advisor_enquiry_success: observe the existing submit path (components.js) without changing it
    if (typeof window.submitNovaForm === 'function' && !window.submitNovaForm.__advisorWrapped) {
      var origSubmit = window.submitNovaForm;
      var wrappedSubmit = function () {
        var args = arguments;
        return Promise.resolve(origSubmit.apply(this, args)).then(function (ok) {
          try { var d = (args[0] && args[0].data) || {}; if (ok && /career_advisor/.test(String(d.message || '') + String(d.source_cta || '') + String(d.sourceCta || ''))) track('advisor_enquiry_success', { form_type: d.formType || (args[0] && args[0].formName) || '', course_id: d.course_id || '' }); } catch (e) { /* ignore */ }
          return ok;
        });
      };
      wrappedSubmit.__advisorWrapped = true; window.submitNovaForm = wrappedSubmit;
    }
    $('#ca-question').addEventListener('change', onQuestionChange);
    $('#ca-results').addEventListener('change', onCompareChange);
    setLang(lang, true);
    track('career_advisor_view', {}, true);
    if (directStarted) { state.view = 'quiz'; show('quiz'); renderQuestion(); }
    else if (saved && saved.view && saved.view !== 'landing') { state.view = saved.view; show(saved.view); render(); toast(t('toast_restored')); }
    else { state.view = 'landing'; show('landing'); renderLanding(); }
    window.NovaCareerAdvisor = { getState: function () { return JSON.parse(JSON.stringify(state)); }, getResult: function () { return lastResult; }, setLang: setLang, buildProfile: buildProfile, version: ENGINE.VERSION, aiEnabled: CFG.aiExplanations === true };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
