/* ============================================================
   NOVA SKILLS — COURSE FIT, CONVERSION BLOCKS AND SYLLABUS FACTS
   Phase 05D. Shared by scripts/build-course-pages.js (static
   snapshots) and course-detail.js (runtime), so every course page
   says the same thing whichever path rendered it.

   Everything here is derived from verified data: the canonical
   course record, data/course-intelligence.json (Phase 04) and the
   course's curriculum file. No promises, no invented numbers.
   UMD; served raw.
   ============================================================ */
var NS_CAMPUS_TEXT = (typeof window !== 'undefined' && window.NS_CANONICAL_META && window.NS_CANONICAL_META.institution && window.NS_CANONICAL_META.institution.classroomCities) || 'Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar';
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NovaCourseFit = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var VERSION = '2026.12.30-d1';
  var CONFIRM_TOTAL = 'Confirm the final payable amount and applicable terms before enrolment.';
  var WHATSAPP_NUMBER = '919695904440';

  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function val(x) { return x && typeof x === 'object' && 'value' in x ? x.value : x; }
  function arr(x) { x = val(x); return Array.isArray(x) ? x.filter(function (v) { return v !== null && v !== undefined && v !== ''; }) : []; }
  function str(x, fallback) { x = val(x); if (x === null || x === undefined || x === '' || (typeof x === 'number' && !isFinite(x))) return fallback === undefined ? '' : fallback; return String(x); }
  function inr(n) { n = Number(n); return isFinite(n) ? n.toLocaleString('en-IN') : ''; }
  function demoEligible(course) {
    if (!course) return false;
    if (typeof course.freeDemo === 'boolean') return course.freeDemo;
    if (course.delivery && typeof course.delivery.freeDemo === 'boolean') return course.delivery.freeDemo;
    return false;
  }
  function modes(course) {
    var m = course && (course.deliveryModes || (course.delivery && course.delivery.modes)) || [];
    return Array.isArray(m) ? m : [];
  }
  function modeSentence(course) {
    var m = modes(course);
    var online = m.indexOf('online-live') >= 0, classroom = m.indexOf('classroom') >= 0, hybrid = m.indexOf('hybrid') >= 0;
    if (online && (classroom || hybrid)) return 'You can learn live online from anywhere in India or in the classroom at one of our campuses (' + NS_CAMPUS_TEXT + ').';
    if (online) return 'You can learn live online from anywhere in India.';
    if (classroom) return 'Classes run in the classroom at our campuses in ' + NS_CAMPUS_TEXT + '.';
    if (hybrid) return 'Classes combine live online sessions with classroom practice at one of our campuses (' + NS_CAMPUS_TEXT + ').';
    return '';
  }

  var AUDIENCE_LABEL = { school_student: 'school students', college_student: 'college students', graduate: 'fresh graduates', working_professional: 'working professionals', freelancer: 'freelancers', business_owner: 'business owners', homemaker: 'homemakers returning to work', creator: 'content creators', parent: 'parents choosing for a child', job_seeker: 'job seekers', career_changer: 'career changers' };
  var GOAL_LABEL = { get_job: 'get a job', start_freelancing: 'start freelancing', work_from_home: 'work from home', start_business: 'start a business', grow_business: 'grow an existing business', become_creator: 'become a content creator', creative_skills: 'develop creative skills', upgrade_skills: 'upgrade your professional skills', learn_ai_automation: 'learn AI and automation', learn_for_kids: 'find a course for your child', change_career: 'change career', improve_productivity: 'improve workplace productivity', personal_interest: 'learn for personal interest' };
  var DEVICE_LABEL = { smartphone: 'a smartphone is enough', smartphone_ok: 'a smartphone is enough', basic_computer: 'any working laptop or desktop', standard_computer: 'a laptop or desktop with 8 GB RAM', performance_computer: 'a laptop or desktop with 16 GB RAM or a graphics card', workstation: 'a high-end workstation with a dedicated graphics card' };
  var BEGINNER_LABEL = { complete_beginner: 'complete beginners', basic_knowledge: 'learners with some basic knowledge', intermediate: 'learners with intermediate experience', experienced: 'experienced learners', advanced: 'advanced learners' };
  /* Keys follow data/course-taxonomy.json codingRequirement (none / optional / light / core). */
  var CODING_LABEL = { none: 'No coding is needed.', optional: 'Coding is optional: you can complete the course without it.', light: 'Only some light coding or formulas are involved.', core: 'Coding is the core skill of this course.' };

  function list(xs, max) { xs = xs.slice(0, max || 3); if (!xs.length) return ''; if (xs.length === 1) return xs[0]; return xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  /* Lower-cases a leading capital only when it starts an ordinary word ("Students who…" → "students who…"), never an acronym or product name ("SEO", "FastAPI", "Full-Stack"). */
  function lowerStart(s) { s = String(s || '').replace(/\.$/, ''); return /^[A-Z][a-z]+(\s|$|,|-[a-z])/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }

  /* ---------------- fit analysis ---------------- */
  /**
   * @param course      canonical runtime record (name, duration, price, placementSupport, freeDemo, deliveryModes, level…)
   * @param intel       data/course-intelligence.json record for the course (may be null)
   * @param curriculum  data/curricula/<id>.json (may be null)
   * @param lookup      optional function(id) → { id, name } for alternatives
   */
  function analyse(course, intel, curriculum, lookup) {
    intel = intel || {}; curriculum = curriculum || {};
    var cm = intel.careerMapping || {}, sr = intel.studentReadiness || {}, dv = intel.deviceAndSoftware || {}, lp = intel.learningPracticalities || {}, rel = (intel.relationships && intel.relationships.resolved) || {};
    var fits = [], prefer = [], alternatives = [];
    var name = course.name || str(intel.identity && intel.identity.canonicalName, 'this course');
    var kids = val(intel.identity && intel.identity.forChildren) === true || course.academyId === 'kids';

    var goals = arr(cm.primaryCareerGoals).map(function (g) { return GOAL_LABEL[g]; }).filter(Boolean);
    if (goals.length) fits.push('You want to ' + list(goals, 3) + '.');
    var audiences = arr(cm.audiences).map(function (a) { return AUDIENCE_LABEL[a]; }).filter(Boolean);
    if (audiences.length) fits.push('You are one of the people this course was written for: ' + list(audiences, 4) + '.');
    var ta = arr(curriculum.target_audience);
    if (!audiences.length && ta.length) fits.push('You are ' + lowerStart(ta[0]) + '.');
    var bs = str(sr.beginnerSuitability);
    if (bs === 'complete_beginner') fits.push('You are starting from zero: this course is structured for complete beginners.');
    else if (BEGINNER_LABEL[bs]) fits.push('You already have the basics: it is written for ' + BEGINNER_LABEL[bs] + '.');
    var cr = str(sr.codingRequirement || (intel.identity && intel.identity.codingRequirement));
    if (CODING_LABEL[cr]) fits.push(CODING_LABEL[cr]);
    var tasks = arr(cm.practicalTasks);
    if (tasks.length) fits.push('You want to be able to make things like ' + list(tasks.map(lowerStart), 3) + '.');
    var mode = modeSentence(course); if (mode) fits.push(mode);
    var weekly = val(lp.indicativeWeeklyHours);
    if (typeof weekly === 'number' && weekly > 0) { var wk = Math.round(weekly); fits.push((kids ? 'Your child can give it about ' : 'You can give it about ') + (wk < 2 ? 'an hour' : wk + ' hours') + ' a week for ' + str(course.duration, 'the course') + ' (an average, not a fixed timetable).'); }

    // You may prefer another course if…
    var mob = val(dv.mobileCompatibility), mobE = dv.mobileCompatibility && dv.mobileCompatibility.evidence;
    var minDevice = str(dv.minimumDevice);
    if (mob === false) prefer.push({ text: 'You can only study on a smartphone — this course needs ' + (DEVICE_LABEL[minDevice] || 'a laptop or desktop') + '.', kind: 'device' });
    else if (mob === true && mobE === 'VERIFIED') fits.push('You only have a smartphone: the tools in this course work on one (verified).');
    if (cr === 'core') prefer.push({ text: 'You want to avoid coding altogether.', kind: 'coding' });
    if (bs === 'intermediate' || bs === 'advanced' || bs === 'experienced') prefer.push({ text: 'You are a complete beginner — a foundation course first would make this easier.', kind: 'level' });
    var required = str(sr.requiredPriorKnowledge);
    if (kids) {
      // Children's courses: the recorded prerequisite is an age range plus mouse/keyboard comfort, not professional prior knowledge.
      var ageM = /recommended age:\s*([^;.]+)/i.exec(required);
      if (ageM) { fits.unshift('Your child is in the recommended age group (' + ageM[1].trim() + ').'); prefer.push({ text: 'Your child is outside the recommended age range (' + ageM[1].trim() + ') \u2014 ask us which course suits their age.', kind: 'level' }); }
      if (mob !== false && /desktop or laptop|laptop or desktop/i.test(required)) prefer.push({ text: 'Your child only has a smartphone \u2014 this course needs a laptop or desktop computer.', kind: 'device' });
      if (/mouse|keyboard/i.test(required)) prefer.push({ text: 'Your child is not yet comfortable using a mouse and keyboard \u2014 ask us about the easiest starting point.', kind: 'prerequisite' });
    } else if (required && /experience|proficien|knowledge of|familiar/i.test(required) && !/no (prior|advanced|previous)/i.test(required.split(';')[0])) prefer.push({ text: 'You do not yet have the stated prior knowledge: ' + required.split(';')[0].trim() + '.', kind: 'prerequisite' });
    var classroomOnly = modes(course).length === 1 && modes(course)[0] === 'classroom';
    if (classroomOnly) prefer.push({ text: 'You cannot attend in person at one of our campuses (' + NS_CAMPUS_TEXT + ') — this course is classroom only.', kind: 'mode' });
    if (!course.placementSupport && !kids) prefer.push({ text: 'Placement assistance is essential for you — this course does not include it (several career programmes do).', kind: 'placement' });
    var notCovered = arr(curriculum.not_covered);
    if (notCovered.length) prefer.push({ text: 'You mainly want ' + lowerStart(notCovered[0]) + ' — that is outside this course\u2019s scope.', kind: 'scope' });
    var weeks = val(lp.duration) && val(lp.duration).weeksEquivalent;
    if (typeof weeks === 'number' && weeks >= 20) prefer.push({ text: 'You need a short course you can finish in a few weeks — this is a ' + str(course.duration) + ' programme.', kind: 'duration' });
    if (typeof weeks === 'number' && weeks <= 6 && !kids) prefer.push({ text: 'You want a complete career programme rather than one focused skill.', kind: 'duration' });

    // Alternatives (Phase 04 relationships, resolved) with a reason each
    var seen = {};
    function addAlt(ids, reason) {
      arr(ids).forEach(function (id) {
        if (seen[id] || id === course.id) return;
        var c = lookup ? lookup(id) : null; if (!c) return;
        seen[id] = true; alternatives.push({ id: id, name: c.name, reason: reason, href: '/course-detail.html?id=' + encodeURIComponent(id) });
      });
    }
    addAlt(rel.beginnerAlternatives, 'Easier starting point');
    addAlt(rel.lowerCost, 'Lower fee, related area');
    addAlt(rel.similar, 'Similar course');
    addAlt(rel.foundation, 'Foundation to take first');
    addAlt(rel.advanced, 'Goes further');
    addAlt(rel.complementary, 'Pairs well with this course');
    if (mob === false && lookup && lookup.smartphoneFriendly) {
      var sf = lookup.smartphoneFriendly(course); if (sf) { seen[sf.id] = true; alternatives.unshift({ id: sf.id, name: sf.name, reason: 'Works on a smartphone', href: '/course-detail.html?id=' + encodeURIComponent(sf.id) }); }
    }
    return { fits: fits.slice(0, 6), prefer: prefer.slice(0, 5), alternatives: alternatives.slice(0, 4), nextSteps: arr(rel.nextSteps), device: minDevice, mobile: mob, coding: cr, beginner: bs };
  }

  /* ---------------- HTML blocks ---------------- */
  function fitSectionHtml(course, analysis) {
    var a = analysis;
    var fitsLi = a.fits.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    var preferLi = a.prefer.map(function (p) { return '<li>' + esc(p.text) + '</li>'; }).join('');
    var alts = a.alternatives.length ? '<div class="fit-alternatives"><h3 class="fit-alt-title">Courses to look at instead or as well</h3><ul class="fit-alt-list">' + a.alternatives.map(function (x) { return '<li><a href="' + esc(x.href) + '">' + esc(x.name) + '</a> <span class="fit-alt-reason">' + esc(x.reason) + '</span></li>'; }).join('') + '</ul></div>' : '';
    return '<div class="fit-grid">' +
      '<div class="fit-col fit-col-yes"><h3>This course fits you if…</h3><ul class="fit-list fit-list-yes">' + (fitsLi || '<li>Ask a counsellor: the fit details for this course are being confirmed.</li>') + '</ul></div>' +
      '<div class="fit-col fit-col-no"><h3>You may prefer another course if…</h3><ul class="fit-list fit-list-no">' + (preferLi || '<li>No specific counter-indications are recorded for this course. A short conversation with a counsellor settles any doubt.</li>') + '</ul>' + alts + '</div>' +
      '</div>' +
      '<div class="fit-check" id="fit-check" data-course-id="' + esc(course.id) + '">' +
      '<button type="button" class="btn btn-primary" id="fit-check-btn" aria-describedby="fit-check-help">Check This Course Against My Preferences</button>' +
      '<p class="fit-check-help" id="fit-check-help">Uses the answers you gave the Career Advisor in this session. Nothing is sent anywhere. <a href="/assessment.html">Open the Career Advisor</a> if you have not answered yet.</p>' +
      '<div class="fit-check-result" id="fit-check-result" role="status" aria-live="polite"></div>' +
      '</div>';
  }

  function heroCtasHtml(course) {
    var demo = demoEligible(course);
    var safe = function (s) { return esc(String(s || '').replace(/'/g, '\u2019')); };
    var primary = demo
      ? '<button type="button" class="btn btn-cta btn-lg course-hero-primary" data-hero-cta="demo" onclick="if(typeof openDemoModal===\'function\'){openDemoModal({courseId:\'' + safe(course.id) + '\',courseName:\'' + safe(course.name) + '\',academyName:\'' + safe(course.academy) + '\',sourceCta:\'course_hero_demo\'});}">Request a 2-Day Free Demo</button>'
      : '<button type="button" class="btn btn-cta btn-lg course-hero-primary" data-hero-cta="counselling" onclick="if(typeof openCounsellingModal===\'function\'){openCounsellingModal({sourceCta:\'course_hero_counselling\',courseId:\'' + safe(course.id) + '\',courseName:\'' + safe(course.name) + '\'});}else if(typeof openConsultationPopup===\'function\'){openConsultationPopup(\'' + safe(course.name) + '\');}">Talk to a Counsellor (Free)</button>';
    var fee = course.price ? 'Current course fee \u20B9' + inr(course.price) : '';
    var reg = (course.originalPrice && course.originalPrice > course.price) ? ' \u00B7 Regular fee \u20B9' + inr(course.originalPrice) : '';
    return primary +
      '<a href="#curriculum-section" class="btn btn-outline-light btn-lg course-hero-secondary" data-hero-cta="curriculum">View Course Curriculum</a>' +
      '<button type="button" class="course-hero-link" id="print-syllabus-btn" data-hero-cta="print-syllabus">Print or save the syllabus</button>' +
      '<div class="syllabus-print-meta" aria-hidden="true">Nova Skills \u00B7 ' + esc(course.academy || '') + ' \u00B7 ' + esc(str(course.duration)) + (course.learningHours ? ' \u00B7 ' + esc(String(course.learningHours)) + ' guided hours' : '') + '<br>' + esc(fee + reg) + '<br>' + esc(CONFIRM_TOTAL) + '<br>https://novaskills.in/course-detail.html?id=' + esc(course.id) + '</div>';
  }

  function enquiryMessage(course) {
    return 'Hi Nova Skills, I am interested in the ' + (course.name || 'course') + ' course (' + str(course.duration, '') + (course.price ? ', current fee \u20B9' + inr(course.price) : '') + '). Please share the next batch dates, the class timings and what the final payable amount would be.\nMy question: ';
  }
  /* Admissions WhatsApp number: the site-wide CONTACT_CONFIG when present (browser), else the canonical constant (build). */
  function whatsappNumber() {
    var g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {});
    var c = g.CONTACT_CONFIG && g.CONTACT_CONFIG.admissions && g.CONTACT_CONFIG.admissions.whatsappNumber;
    var digits = String(c || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits : WHATSAPP_NUMBER;
  }
  function whatsappUrl(message) { return 'https://wa.me/' + whatsappNumber() + '?text=' + encodeURIComponent(message || ''); }

  function enquiryBlockHtml(course) {
    var demo = demoEligible(course);
    var msg = enquiryMessage(course);
    var safe = function (s) { return esc(String(s || '').replace(/'/g, '\u2019')); };
    return '<div class="course-enquiry" id="course-enquiry" data-course-id="' + esc(course.id) + '">' +
      '<div class="course-enquiry-head"><h3>Still deciding? Ask about ' + esc(course.name) + '</h3><p>' + (demo ? 'Talk to a counsellor, request a demo or send your own question on WhatsApp.' : 'Talk to a counsellor or send your own question on WhatsApp.') + ' You press Send; nothing goes out automatically.</p></div>' +
      '<div class="course-enquiry-actions">' +
      (demo ? '<button type="button" class="btn btn-cta" onclick="if(typeof openDemoModal===\'function\'){openDemoModal({courseId:\'' + safe(course.id) + '\',courseName:\'' + safe(course.name) + '\',academyName:\'' + safe(course.academy) + '\',sourceCta:\'course_enquiry_demo\'});}">Request a 2-Day Free Demo</button>' : '') +
      '<button type="button" class="btn btn-outline" onclick="if(typeof openCounsellingModal===\'function\'){openCounsellingModal({sourceCta:\'course_enquiry_counselling\',courseId:\'' + safe(course.id) + '\',courseName:\'' + safe(course.name) + '\'});}else if(typeof openConsultationPopup===\'function\'){openConsultationPopup(\'' + safe(course.name) + '\');}">Ask a Counsellor</button>' +
      '</div>' +
      '<label class="course-enquiry-label" for="course-enquiry-text">Your WhatsApp message (edit it first)</label>' +
      '<textarea id="course-enquiry-text" class="course-enquiry-text" rows="5">' + esc(msg) + '</textarea>' +
      '<div class="course-enquiry-actions">' +
      '<a class="btn btn-primary" id="course-enquiry-whatsapp" href="' + esc(whatsappUrl(msg)) + '" target="_blank" rel="noopener noreferrer" data-source-component="course_enquiry_whatsapp">Open WhatsApp with this message</a>' +
      '<span class="course-enquiry-note">Free Career Counselling · Free Personalised Course Guidance · ' + esc(CONFIRM_TOTAL) + '</span>' +
      '</div></div>';
  }

  function mobileBarHtml(course, priceHtml, origHtml) {
    var demo = demoEligible(course);
    var safe = function (s) { return esc(String(s || '').replace(/'/g, '\u2019')); };
    var fee = course.price ? '\u20B9' + inr(course.price) : '';
    var primary = demo
      ? '<button class="btn btn-primary" data-bar-cta="demo" onclick="if(typeof openDemoModal===\'function\'){openDemoModal({courseId:\'' + safe(course.id) + '\',courseName:\'' + safe(course.name) + '\',academyName:\'' + safe(course.academy) + '\',sourceCta:\'mobile_bar_demo\'});}">Request Free Demo</button>'
      : '<button class="btn btn-primary" data-bar-cta="enroll" onclick="if(typeof openEnrollmentModal===\'function\'){openEnrollmentModal(\'' + safe(course.name) + '\', \'' + safe(course.academy) + '\', \'' + safe(course.duration) + '\', \'' + safe(fee) + '\', \'' + safe(course.id) + '\');}">Enroll Now</button>';
    return '<div class="sticky-enroll-bar" id="sticky-mobile-bar">\n    <div class="price-group">\n      <span class="price-current" id="mobile-price">' + priceHtml + '</span>\n      ' + origHtml + '\n    </div>\n    <div class="sticky-bar-actions">' + primary +
      '<button type="button" class="btn btn-outline" data-bar-cta="counsellor" onclick="if(typeof openCounsellingModal===\'function\'){openCounsellingModal({sourceCta:\'mobile_bar_counselling\',courseId:\'' + safe(course.id) + '\',courseName:\'' + safe(course.name) + '\'});}else if(typeof openConsultationPopup===\'function\'){openConsultationPopup(\'' + safe(course.name) + '\');}">Ask a Counsellor</button></div>\n  </div>';
  }

  /* Curriculum module header + body attributes so every module is an accessible disclosure. */
  function moduleAttrs(courseId, idx) {
    var id = 'curriculum-module-' + (idx + 1);
    return { headerAttrs: 'id="' + id + '-header" aria-controls="' + id + '-body"', bodyAttrs: 'id="' + id + '-body" role="region" aria-labelledby="' + id + '-header"' };
  }
  function curriculumControlsHtml(count) {
    return '<div class="curriculum-controls" id="curriculum-controls" data-module-count="' + count + '">' +
      '<span class="curriculum-controls-count">' + count + ' module' + (count === 1 ? '' : 's') + '</span>' +
      '<button type="button" class="btn btn-outline btn-sm" id="curriculum-expand-all">Expand all</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="curriculum-collapse-all">Collapse all</button>' +
      '</div>';
  }

  /* Syllabus facts for the printable view and the private inventory. */
  function syllabusFacts(course, curriculum) {
    curriculum = curriculum || {};
    var mods = Array.isArray(curriculum.modules) ? curriculum.modules : [];
    var lessons = 0, hours = 0;
    mods.forEach(function (m) {
      var l = Array.isArray(m.lessons) ? m.lessons.length : (typeof m.lessons === 'number' ? m.lessons : (m.lesson_count || (Array.isArray(m.topics) ? m.topics.length : 0)));
      lessons += Number(l) || 0; hours += Number(m.hours) || 0;
    });
    return { courseId: course.id, name: course.name, academy: course.academy, duration: str(course.duration), guidedHours: course.learningHours || curriculum.guidedHours || curriculum.learning_hours || null, modules: mods.length, lessons: lessons, moduleHours: hours || null, outcomes: arr(curriculum.learning_outcomes).length, faq: arr(curriculum.faq).length, hasGenuineDocument: false, printable: mods.length > 0 };
  }

  return { VERSION: VERSION, CONFIRM_TOTAL: CONFIRM_TOTAL, analyse: analyse, fitSectionHtml: fitSectionHtml, heroCtasHtml: heroCtasHtml, enquiryBlockHtml: enquiryBlockHtml, enquiryMessage: enquiryMessage, whatsappUrl: whatsappUrl, mobileBarHtml: mobileBarHtml, moduleAttrs: moduleAttrs, curriculumControlsHtml: curriculumControlsHtml, syllabusFacts: syllabusFacts, demoEligible: demoEligible, esc: esc };
});
