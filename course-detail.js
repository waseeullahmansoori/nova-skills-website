/* ── Specialization Validation & Helper Engine ── */
function showSpecializationRequired() {
  const tracksSection = document.getElementById('specialization-tracks-section');
  if (tracksSection) {
    tracksSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const alertEl = document.getElementById('specialization-selection-alert');
    if (alertEl) {
      alertEl.style.display = 'block';
      alertEl.classList.remove('pulse-animation');
      void alertEl.offsetWidth;
      alertEl.classList.add('pulse-animation');
    }
    const firstCard = tracksSection.querySelector('.specialization-selector-card');
    if (firstCard) firstCard.focus();
  }
  if (typeof showToastNotification === 'function') {
    showToastNotification({
      title: 'Specialization Required',
      message: 'Please select one specialization to continue.',
      type: 'error'
    });
  }
}

function updateWhatsAppCourseLink(courseName, pathTitle) {
  const waBtn = document.getElementById('whatsapp-btn') || document.querySelector('.whatsapp-float');
  if (waBtn) {
    const cName = courseName || (typeof currentCourse !== 'undefined' && currentCourse && currentCourse.name) || 'AI-Assisted Full Stack Web Development';
    const spec = pathTitle ? ` (Specialization: ${pathTitle})` : '';
    const msg = `Hi Nova Skills, I am interested in the ${cName}${spec} course. Please share the syllabus, fees and upcoming batch information.`;
    waBtn.href = `https://wa.me/919695904440?text=${encodeURIComponent(msg)}`;
    waBtn.setAttribute('data-course-id', (typeof currentCourse !== 'undefined' && currentCourse && currentCourse.id) || '');
    waBtn.setAttribute('data-academy-id', (typeof currentCourse !== 'undefined' && currentCourse && currentCourse.academyId) || '');
    waBtn.setAttribute('data-source-component', 'floating_whatsapp_btn');
  }
}

// Initialize specialization selection state (fresh visit has NO default selection unless valid explicit path supplied in URL)
if (typeof window !== 'undefined') {
  try {
    const _p = new URLSearchParams(window.location.search).get('path');
    const _valid = ['agency-website', 'ecommerce-developer', 'ai-saas-developer'];
    window.novaSelectedSpecialization = (_p && _valid.includes(_p)) ? _p : null;
  } catch (e) {
    window.novaSelectedSpecialization = null;
  }
}

/* ============================================================
   NOVA SKILLS — Course Detail Page Dynamic Controller (Step 7 QA Hardened)
   Supports Templates A, B, C · Real-Time Modular Loading
   JSON-LD Schema.org (@graph) · Domain Mentors · Truthful Claims
   ============================================================ */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const isPrerendered = !!document.querySelector('meta[name="prerendered"][content="true"]');
  const course = getTargetCourse();
  if (course) {
    if (isPrerendered) {
      hydratePrerenderedCourse(course);
    } else {
      populateCourseDetail(course);
      renderRelatedCourses(course);
      loadDetailedCourseData(course);
    }
    initCourseShortlist(course);
    initCourseConversion(course);
    initStickyEnrollBarObserver();
  } else {
    renderCourseNotFound();
  }
});

const COURSE_ALIASES = {
  'digital-marketing-pro': 'ecommerce-growth-marketing-specialist',
  'perf-marketing-pro': 'performance-marketing-specialist',
  'dm-master': 'dm-mastery',
  'full-stack': 'fullstack-foundation',
  'design-mastery': 'creative-design',
  'video-editing': 'video-pro',
  'digital-marketing': 'dm-mastery',
  'ai-master': 'ai-mastery',
  'python-dev': 'python-developer',
  'ai-web-dev-pro': 'ai-assisted-full-stack-web-development',
  'prompt-engineering-mastery': 'prompt-engineering',
  'freelance-agency-master': 'agency-building',
  'freelance-agency-mastery': 'agency-building',
  'freelance-mastery': 'freelancing-client-acquisition-professional',
  'freelancing-mastery': 'freelancing-client-acquisition-professional',
  'career-launch': 'career-launch-placement-readiness-professional',
  'career-launch-program': 'career-launch-placement-readiness-professional',
  'motion-mastery': 'ai-integrated-video-editing-motion-graphics-professional',
  'ai-video-pro': 'generative-ai-video-production-professional'
};

const ACADEMY_SLUG_MAP = {
  'digital-marketing': 'digital-marketing',
  'ai': 'ai',
  'design': 'design',
  'programming': 'programming',
  'nocode': 'no-code-web',
  'no-code-web': 'no-code-web',
  'video': 'video-motion',
  'video-motion': 'video-motion',
  '3d': '3d',
  'career': 'career-freelancing',
  'career-freelancing': 'career-freelancing',
  'communication': 'communication',
  'kids': 'kids-tech',
  'kids-tech': 'kids-tech',
  'creator': 'creator',
  'office': 'office-productivity',
  'office-productivity': 'office-productivity'
};

function getAcademySlug(id) {
  return ACADEMY_SLUG_MAP[id] || id || '';
}

function getTargetCourse() {
  const courses = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
    ? window.NovaCourseData.getPublishedCourses()
    : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
      ? NS_COURSES
      : (typeof window !== 'undefined' && Array.isArray(window.NS_COURSES) ? window.NS_COURSES : []));

  // 1. Check meta tag (pre-rendered course pages)
  const metaCourseEl = document.querySelector('meta[name="course-id"]');
  const metaCourseId = metaCourseEl ? metaCourseEl.getAttribute('content') : null;
  if (metaCourseId) {
    const match = courses.find(c => c.id === metaCourseId);
    if (match) return match;
  }

  // 2. Check path pattern /courses/<course-id>/
  const pathMatch = window.location.pathname.match(/\/courses\/([a-z0-9-]+)/i);
  if (pathMatch && pathMatch[1]) {
    const pathId = pathMatch[1].toLowerCase();
    const resolved = COURSE_ALIASES[pathId] || pathId;
    const match = courses.find(c => c.id === resolved || c.slug === resolved);
    if (match) return match;
  }

  // 3. Check query parameter (?id= or ?course=)
  const params = new URLSearchParams(window.location.search);
  const rawId = (params.get('id') || params.get('course') || '').trim();

  if (!rawId) {
    // If no course specified in URL, load default flagship course dm-mastery
    return courses.find(c => c.id === 'dm-mastery') || courses[0] || null;
  }

  const id = COURSE_ALIASES[rawId] || rawId;

  // Search exact id or slug
  const match = courses.find(c => c.id === id || c.slug === id) ||
                courses.find(c => c.id === rawId || c.slug === rawId);

  return match || null;
}

function renderCourseNotFound() {
  document.title = 'Course Not Found — Nova Skills';
  const pageTitle = document.getElementById('page-title');
  if (pageTitle) pageTitle.textContent = 'Course Not Found — Nova Skills';

  const robotsMeta = document.getElementById('page-robots') || document.querySelector('meta[name="robots"]');
  if (robotsMeta) robotsMeta.setAttribute('content', 'noindex, follow');

  const main = document.getElementById('course-detail-main');
  if (main) {
    main.innerHTML = `
      <div class="container" style="padding-top:40px; padding-bottom:80px;">
        <div class="course-error-state">
          <div style="font-size:3.5rem; margin-bottom:16px;">🔍</div>
          <h2>Course Not Found</h2>
          <p>
            The program you are looking for may have been modernized, renamed, or relocated.
            Explore our catalog of <span class="canonical-courses-count">109+</span> industry-standard career courses across <span class="canonical-academies-count">12</span> academies.
          </p>
          <div class="course-error-actions">
            <a href="/courses.html" class="btn btn-primary">Browse All Courses →</a>
            <a href="/index.html" class="btn btn-outline">Back to Home</a>
          </div>
        </div>
      </div>
    `;
  }

  const stickyBar = document.getElementById('sticky-mobile-bar');
  if (stickyBar) stickyBar.style.display = 'none';
}


/* ============================================================
   1. SEO / GEO DYNAMIC METADATA ENGINE & IMMEDIATE RENDER
   ============================================================ */
function getCourseSeoTitle(course) {
  const type = (course.courseType || course.course_type || course.type || '').toUpperCase();
  const name = course.name || course.course_name;

  if (type === 'MASTER') {
    return `${name} — Flagship Career Program | Nova Skills`;
  } else if (type === 'PROFESSIONAL') {
    return `${name} — Professional Certification Course | Nova Skills`;
  } else if (type === 'SPECIALIZATION') {
    return `${name} Specialization Course | Hands-on Labs | Nova Skills`;
  } else if (type === 'MICRO') {
    return `${name} Practical Certification | Live Projects | Nova Skills`;
  } else if (type === 'MODULE') {
    return `${name} Practical Skill Module | Guided Labs | Nova Skills`;
  } else if (type === 'REPOSITION') {
    return `${name} Training — Industry Aligned Course | Nova Skills`;
  } else if (type === 'MERGE') {
    return `${name} Course | Practical Curriculum Module | Nova Skills`;
  } else if (type === 'RETIRE') {
    return `${name} Training | Modernized Curriculum Advisory | Nova Skills`;
  }
  return `${name} — Professional Certification Course | Nova Skills`;
}

function getCourseMetaDescription(course, detailData = null) {
  let tools = '';
  if (detailData && detailData.hands_on_tech && Array.isArray(detailData.hands_on_tech.core_tools)) {
    tools = detailData.hands_on_tech.core_tools.map(t => (t.tool || t.name || t)).slice(0, 3).join(', ');
  } else if (course.tools && Array.isArray(course.tools)) {
    tools = course.tools.slice(0, 3).join(', ');
  }
  const toolClause = tools ? ` using ${tools}` : '';
  const duration = course.duration || 'flexible duration';
  const hours = (detailData && detailData.learning_hours) || course.learningHours;
  const hoursClause = hours ? ` (${hours} hrs)` : '';
  const rawAudience = (detailData && detailData.target_audience && detailData.target_audience.best_for && detailData.target_audience.best_for[0]) || 'aspiring professionals';
  const role = rawAudience.replace(/\.$/, '').split(' seeking ')[0].split(' wanting ')[0].split(' aiming ')[0].trim();
  const name = course.name || course.course_name;

  let desc = `Learn ${name} at Nova Skills${toolClause}. ${duration}${hoursClause} practical training for ${role} with live projects and certification.`;
  if (desc.length > 160) {
    desc = `Master ${name} at Nova Skills${toolClause}. ${duration} training for ${role} with live portfolio projects.`;
  }
  if (desc.length > 160) {
    desc = `Learn ${name} at Nova Skills. ${duration}${hoursClause} practical training for ${role} with live projects and certification.`;
  }
  if (desc.length > 160) {
    desc = desc.substring(0, 157) + '...';
  }
  return desc;
}

function populateCourseDetail(course) {
  const pageTitleText = getCourseSeoTitle(course);
  document.title = pageTitleText;
  const pageTitle = document.getElementById('page-title');
  if (pageTitle) pageTitle.textContent = pageTitleText;

  const canonicalUrl = `https://novaskills.in/course-detail.html?id=${encodeURIComponent(course.id)}`;
  const canonicalEl = document.getElementById('page-canonical') || document.querySelector('link[rel="canonical"]');
  if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);

  const robotsMeta = document.getElementById('page-robots') || document.querySelector('meta[name="robots"]');
  if (robotsMeta) robotsMeta.setAttribute('content', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');

  const metaDescText = getCourseMetaDescription(course);
  const metaDesc = document.getElementById('page-meta-desc') || document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', metaDescText);

  const courseImg = 'https://novaskills.in/public/images/seo/og-banner.png?v=2026';

  // Open Graph Updates
  const ogUrl = document.getElementById('og-url') || document.querySelector('meta[property="og:url"]');
  if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);
  const ogTitle = document.getElementById('og-title') || document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', pageTitleText);
  const ogDesc = document.getElementById('og-desc') || document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', metaDescText);
  const ogImg = document.getElementById('og-image') || document.querySelector('meta[property="og:image"]');
  if (ogImg) ogImg.setAttribute('content', courseImg);

  // Twitter (X) Card Updates
  const twTitle = document.getElementById('tw-title') || document.querySelector('meta[name="twitter:title"]');
  if (twTitle) twTitle.setAttribute('content', pageTitleText);
  const twDesc = document.getElementById('tw-desc') || document.querySelector('meta[name="twitter:description"]');
  if (twDesc) twDesc.setAttribute('content', metaDescText);
  const twImg = document.getElementById('tw-image') || document.querySelector('meta[name="twitter:image"]');
  if (twImg) twImg.setAttribute('content', courseImg);

  // Breadcrumb & Hero Silo Linking
  const bcAcademy = document.getElementById('breadcrumb-academy-link') || document.querySelector('.course-detail-breadcrumb a:nth-of-type(2)');
  const acadSlug = getAcademySlug(course.academyId);
  const acadUrl = acadSlug ? `/academies/${acadSlug}/` : '/academies/';
  if (bcAcademy) {
    bcAcademy.textContent = course.academy || 'Courses';
    bcAcademy.setAttribute('href', acadUrl);
  }

  const bc = document.getElementById('breadcrumb-course-name');
  if (bc) bc.textContent = course.name;

  const tag = document.getElementById('detail-academy-tag');
  if (tag) {
    const acadTagHtml = (typeof NovaIcons !== 'undefined' && NovaIcons.renderAcademyTagHtml) ? NovaIcons.renderAcademyTagHtml(course.academyId || course.academy) : `${course.academy || 'Academy'}`;
    tag.innerHTML = `<a href="${acadUrl}" style="color:inherit; text-decoration:none; display:inline-flex; align-items:center; gap:6px;">${acadTagHtml}</a>`;
  }

  const title = document.getElementById('detail-title');
  if (title) title.textContent = course.name;

  const desc = document.getElementById('detail-desc');
  if (desc) desc.textContent = (course.id === 'ai-jewellery-design-cad-pro' && course.fullDesc) ? course.fullDesc : (course.positioning || course.shortDesc || course.fullDesc);

  // Meta Badges
  const meta = document.getElementById('detail-meta');
  if (meta) {
    const hours = course.learningHours ? `${course.learningHours} Hours` : (course.duration || 'Flexible');
    const projectLabel = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getCourseProjectLabel === 'function')
      ? window.NovaCourseData.getCourseProjectLabel(course)
      : (course.projectDisplayLabel || `${course.liveProjects || 2} Projects`);
    meta.innerHTML = `
      <div class="course-meta-item"><span class="meta-icon">⏱️</span> Duration: ${course.duration || 'Flexible'} (${hours})</div>
      <div class="course-meta-item"><span class="meta-icon">📶</span> Level: ${course.level || 'All Levels'}</div>
      <div class="course-meta-item"><span class="meta-icon">💻</span> Mode: ${course.mode || 'Hybrid'}</div>
      <div class="course-meta-item"><span class="meta-icon">🚀</span> ${projectLabel}</div>
      ${course.academyId === 'kids-tech'
        ? '<div class="course-meta-item"><span class="meta-icon">🌟</span> Junior Project Showcase & Certificate</div>'
        : (course.placementSupport
            ? '<div class="course-meta-item" style="color:var(--green-light); font-weight:700;"><span class="meta-icon">🎯</span> Placement Assistance Included</div>'
            : '<div class="course-meta-item"><span class="meta-icon">💼</span> Practical Portfolio & Capstone Support</div>')}
    `;
  }

  // Credibility row: no course-level star rating is published until the review source is confirmed
  // (see data/institutional-facts.json → reviews). Genuine feedback is shown in the testimonials section.
  const ratingRow = document.getElementById('detail-rating-row');
  if (ratingRow) {
    let hasFeedback = false;
    if (typeof NovaCredibility !== 'undefined' && typeof NovaCredibility.getCourseTestimonials === 'function') {
      const cTestimonials = NovaCredibility.getCourseTestimonials(course.id);
      hasFeedback = !!(cTestimonials && cTestimonials.length > 0);
    }
    if (hasFeedback) {
      ratingRow.innerHTML = `
        <span class="rating-stars" style="color:var(--teal);">💬</span>
        <span class="rating-num" style="color:var(--teal);">Student Feedback</span>
        <span class="rating-count"><a href="#testimonials-slot" style="color:inherit;">Read learner experiences</a></span>
        <span class="student-count">• Portfolio Capstone Included</span>
      `;
    } else {
      ratingRow.innerHTML = `
        <span class="rating-stars" style="color:var(--teal);">🛡️</span>
        <span class="rating-num" style="color:var(--teal);">Project-Based Curriculum</span>
        <span class="rating-count">• Verifiable Certificate</span>
      `;
    }
  }

  // Enroll Card
  const thumb = document.getElementById('detail-card-thumb');
  if (thumb) {
    thumb.style.background = course.color || 'var(--grad-hero)';
    const bannerHtml = (typeof NovaIcons !== 'undefined' && NovaIcons.renderCourseIcon) ? NovaIcons.renderCourseIcon(course.icon || course, { fontSize: '4rem', filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.3))' }) : `<span style="font-size:4rem; filter:drop-shadow(0 10px 20px rgba(0,0,0,0.3));">${course.icon || '🎓'}</span>`;
    thumb.innerHTML = bannerHtml;
  }

  const price = document.getElementById('detail-price');
  if (price) price.textContent = `₹${(course.price || 0).toLocaleString('en-IN')}`;

  const origPrice = document.getElementById('detail-original-price');
  const discount = document.getElementById('detail-discount');
  if (course.originalPrice && course.originalPrice > course.price) {
    if (origPrice) {
      origPrice.textContent = '₹' + course.originalPrice.toLocaleString('en-IN');
      origPrice.style.display = '';
    }
    if (discount) {
      const pct = Math.round(((course.originalPrice - course.price) / course.originalPrice) * 100);
      discount.textContent = pct + '% OFF';
      discount.style.display = '';
    }
  } else {
    if (origPrice) origPrice.style.display = 'none';
    if (discount) discount.style.display = 'none';
  }

  // Dynamic EMI & Tax Disclosure (P1-6 & P1-7 Duration-Tiered)
  const durLower = (course.duration || '').toLowerCase();
  const durationMonths = (typeof course.durationMonths === 'number' && course.durationMonths > 0)
    ? course.durationMonths
    : (parseInt(course.duration, 10) || 1);
  const taxDisclosure = (typeof NovaCourseData !== 'undefined' && typeof NovaCourseData.getGstDisclosure === 'function')
    ? NovaCourseData.getGstDisclosure(course)
    : 'The final payable amount, including any applicable taxes, will be clearly displayed before payment.';

  const isTier1 = durLower.includes('week') || durationMonths <= 1.5;
  const isTier3 = durationMonths >= 5;
  // Instalment plans are not provider-verified (pricing.installment.providerVerified is false everywhere): never state terms.
  let emiPrefix = '💳 Instalment options may be available — confirm with the admissions team';
  if (isTier1) {
    emiPrefix = '💳 One-time course enrollment fee';
  }

  const emiEl = document.getElementById('detail-emi');
  if (emiEl) {
    emiEl.innerHTML = `${emiPrefix} · ${taxDisclosure}`;
  }

  // Mobile sticky price
  const mobPrice = document.getElementById('mobile-price');
  if (mobPrice) mobPrice.textContent = `₹${(course.price || 0).toLocaleString('en-IN')}`;
  const mobOrig = document.getElementById('mobile-orig-price');
  if (mobOrig) {
    if (course.originalPrice && course.originalPrice > course.price) {
      mobOrig.textContent = '₹' + course.originalPrice.toLocaleString('en-IN');
      mobOrig.style.display = '';
    } else {
      mobOrig.style.display = 'none';
    }
  }

  const certDisplay = document.getElementById('cert-course-display');
  if (certDisplay) certDisplay.textContent = course.name;

  // Dynamically populate Enroll Card "This Course Includes" Checklist based on course type & placementSupport
  populateEnrollIncludes(course);

  // Bind High-Conversion CTAs to pre-fill enrollment modal with course & academy
  updateWhatsAppCourseLink(course.name);
  bindCourseCtas(course);

  // Initial Curriculum rendering while fetch loads
  const curr = document.getElementById('curriculum-container');
  if (curr && course.curriculum && Array.isArray(course.curriculum)) {
    curr.innerHTML = course.curriculum.map((mod, idx) => `
      <div class="curriculum-module ${idx === 0 ? 'open' : ''}">
        <div class="curriculum-module-header" role="button" tabindex="0">
          <span class="module-label">${mod.module || `Phase ${idx+1}`}</span>
          <span class="module-title">${mod.title}</span>
          <span class="module-lessons-count">${mod.lessons || 4} Lessons</span>
          <span class="module-chevron">⌄</span>
        </div>
        <div class="curriculum-module-body">
          <div class="module-purpose-box">Comprehensive practical training session and hands-on lab.</div>
          ${Array.isArray(mod.topics) && mod.topics.length > 0 ? `
              <div class="module-topics-list" style="margin: 12px 0 16px 0; padding: 12px 16px; background: rgba(0, 70, 114, 0.03); border-radius: 8px; border: 1px solid rgba(0, 70, 114, 0.08);">
                <strong style="font-size: 0.84rem; color: var(--navy); text-transform: uppercase; letter-spacing: 0.05em; display: block; margin-bottom: 8px;">Key Topics Covered (${mod.topics.length}):</strong>
                <ul style="margin: 0 0 0 16px; padding: 0; list-style-type: disc; font-size: 0.85rem; line-height: 1.6; color: var(--text-secondary);">
                  ${mod.topics.map(t => `<li>${escapeHTML(t)}</li>`).join("")}
                </ul>
              </div>
            ` : ""}
          <div class="lessons-timeline">
            <div class="lesson-card">
              <div class="lesson-card-header">
                <span class="lesson-num-badge">Lesson 1</span>
                <span class="lesson-title-text">${mod.title} Core Fundamentals</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `).join('');
    bindAccordionEvents();
  }

  // Initial Tools rendering
  const tools = document.getElementById('tools-container');
  if (tools && course.tools && Array.isArray(course.tools)) {
    tools.innerHTML = `
      <div class="tool-pills-row">
        ${course.tools.map(t => `<span class="tool-pill-badge">🛠️ ${escapeHTML(t)}</span>`).join('')}
      </div>
    `;
  }

  if (course.id === 'ai-jewellery-design-cad-pro') {
    const editionEl = document.getElementById('detail-academy-tag');
    if (editionEl && !editionEl.textContent.includes('2027 Edition')) {
      editionEl.style.cssText = 'display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px;';
      const aEl = editionEl.querySelector('a');
      if (aEl) aEl.style.whiteSpace = 'nowrap';
      const span = document.createElement('span');
      span.style.cssText = 'display:inline-block;padding:2px 10px;border-radius:999px;background:rgba(5,153,168,0.16);border:1px solid rgba(5,153,168,0.35);color:#75d766;font-size:0.72rem;font-weight:700;white-space:nowrap;';
      span.textContent = '2027 Edition · Updated 2026-12-27';
      editionEl.appendChild(span);
    }
  }

  // Tailor Mentors and Testimonials based on Academy
  populateDomainMentors(course, null);
  populateTestimonials(course, null);

  // Inject Base Schema.org
  injectCourseSchema(course, courseImg, canonicalUrl);
}

/* Progressive Hydration for Pre-rendered Course Pages */
function hydratePrerenderedCourse(course) {
  bindCourseCtas(course);
  bindAccordionEvents();
  bindFaqEvents();
  if (course.id === 'ai-jewellery-design-cad-pro') {
    populateTestimonials(course, { hideStudentExperience: true });
  }

  const showcaseContainer = document.getElementById('project-showcase-container');
  if (showcaseContainer && showcaseContainer.children.length === 0) {
    renderCourseProjectShowcase(course, null);
  }
  renderCourseSectionVisuals(course);

  const costContainer = document.getElementById('cost-transparency-container');
  if (costContainer && costContainer.children.length === 0) {
    renderClientCostTransparency(course, null);
  }

  const relatedContainer = document.getElementById('related-courses-grid');
  if (relatedContainer && relatedContainer.children.length === 0) {
    renderRelatedCourses(course);
  }
}

/* Bind High-Conversion CTAs to pre-fill enrollment modal with course & academy */
function bindCourseCtas(course) {
  updateWhatsAppCourseLink(course.name);
  if (typeof NovaAnalytics !== 'undefined' && typeof NovaAnalytics.trackCourseView === 'function') {
    NovaAnalytics.trackCourseView(course);
  } else if (typeof sendGA4Event === 'function') {
    sendGA4Event('view_course', {
      course_id: course.id,
      course_name: course.name,
      academy_id: course.academyId || course.academy || '',
      page_type: 'course_detail'
    });
  }
  window.currentCourse = course;
  if (typeof NovaCourseFit !== 'undefined') {
    const heroCtas = document.getElementById('detail-hero-ctas');
    if (heroCtas && !heroCtas.children.length) heroCtas.innerHTML = NovaCourseFit.heroCtasHtml(course);
    renderCourseFit(course, null);
    renderCourseEnquiryBlock(course);
    const bar = document.getElementById('sticky-mobile-bar');
    if (bar && !bar.querySelector('[data-bar-cta="demo"]') && NovaCourseFit.demoEligible(course)) {
      const priceHtml = '₹' + (course.price ? course.price.toLocaleString('en-IN') : '');
      const origHtml = (course.originalPrice && course.originalPrice > course.price) ? `<span class="price-original" id="mobile-orig-price">₹${course.originalPrice.toLocaleString('en-IN')}</span>` : '<span class="price-original" id="mobile-orig-price" style="display:none;"></span>';
      bar.outerHTML = NovaCourseFit.mobileBarHtml(course, priceHtml, origHtml);
    }
  }
  const safeFee = '₹' + (course.price ? course.price.toLocaleString('en-IN') : '');
  const enrollBtn = document.querySelector('.btn-enroll-full');
  if (enrollBtn) {
    enrollBtn.onclick = () => {
      if (typeof openEnrollmentModal === 'function') {
        openEnrollmentModal(course.name, course.academy, course.duration, safeFee, course.id);
      } else if (typeof openConsultationPopup === 'function') {
        openConsultationPopup(course.name);
      }
    };
  }

  const demoBtn = document.querySelector('#btn-detail-book-demo');
  if (demoBtn) {
    const isDemoEligible = (typeof isCourseDemoEligible === 'function') ? isCourseDemoEligible(course) : true;
    if (!isDemoEligible) {
      demoBtn.style.display = 'none';
      const demoItem = document.getElementById('detail-demo-item');
      if (demoItem) demoItem.style.display = 'none';
    } else {
      demoBtn.style.display = '';
      demoBtn.onclick = () => {
        if (typeof openDemoModal === 'function') {
          openDemoModal({
            courseId: course.id,
            courseName: course.name,
            academyName: course.academy,
            academyId: course.academyId,
            sourceCta: 'course_detail_sidebar'
          });
        }
      };
    }
  }

  const consultBtn = document.querySelector('.btn-consult-full');
  if (consultBtn) {
    consultBtn.onclick = () => {
      if (typeof openCounsellingModal === 'function') {
        openCounsellingModal({
          courseId: course.id,
          courseName: course.name,
          academyName: course.academy,
          academyId: course.academyId,
          sourceCta: 'course_detail_sidebar'
        });
      } else if (typeof openConsultationPopup === 'function') {
        openConsultationPopup(course.name);
      }
    };
  }

  // Phase 05D renders the bar's primary button as "Request Free Demo" (data-bar-cta="demo") on demo-eligible courses and
  // "Enroll Now" (data-bar-cta="enroll") elsewhere. Bind by that contract: the old unconditional enrolment binding sent
  // demo requests from the mobile bar into the enrolment modal (NEW-P05F-01).
  const mobileEnrollBtn = document.querySelector('#sticky-mobile-bar .btn-primary');
  if (mobileEnrollBtn) {
    const barCta = mobileEnrollBtn.getAttribute('data-bar-cta');
    mobileEnrollBtn.onclick = () => {
      if (barCta === 'demo' && typeof openDemoModal === 'function') {
        openDemoModal({ courseId: course.id, courseName: course.name, academyName: course.academy, sourceCta: 'mobile_bar_demo' });
      } else if (typeof openEnrollmentModal === 'function') {
        openEnrollmentModal(course.name, course.academy, course.duration, safeFee, course.id);
      } else if (typeof openConsultationPopup === 'function') {
        openConsultationPopup(course.name);
      }
    };
  }
}

/* Dynamically tailor the "This Course Includes" checklist without unsupported placement promises */
function populateEnrollIncludes(course) {
  const includesList = document.getElementById('detail-includes-list');
  if (!includesList) return;

  if (course.academyId === 'kids-tech') {
    includesList.innerHTML = `
      <li><span class="include-icon">🎥</span> Interactive Live Mentorship</li>
      <li><span class="include-icon">💻</span> Fun Creative Hands-on Projects</li>
      <li><span class="include-icon">👤</span> 1-on-1 Dedicated Support</li>
      <li><span class="include-icon">📜</span> Young Creator Certificate</li>
      <li><span class="include-icon">🛡️</span> Safe, Supervised Learning Environment</li>
      <li><span class="include-icon">♾️</span> Access to Playground Projects</li>
    `;
  } else if (course.placementSupport) {
    includesList.innerHTML = `
      <li><span class="include-icon">🎥</span> Live Interactive Classes & Labs</li>
      <li><span class="include-icon">💻</span> Real Commercial Client Projects</li>
      <li><span class="include-icon">👤</span> 1-on-1 Senior Mentor Reviews</li>
      <li><span class="include-icon">📜</span> Verifiable Certificate of Completion</li>
      <li><span class="include-icon">🎯</span> Placement Assistance & Interview Prep</li>
      <li><span class="include-icon">♾️</span> Lifetime Practitioner Community Access</li>
    `;
  } else {
    includesList.innerHTML = `
      <li><span class="include-icon">🎥</span> Practical Interactive Labs</li>
      <li><span class="include-icon">💻</span> Production Asset Deliverables</li>
      <li><span class="include-icon">👤</span> Mentor Code & Strategy Critiques</li>
      <li><span class="include-icon">📜</span> Verifiable Professional Credential</li>
      <li><span class="include-icon">🛠️</span> Modern Toolchain Prompts & Templates</li>
      <li><span class="include-icon">♾️</span> Lifetime Community Access</li>
    `;
  }
}

/* Dynamically tailor Domain Mentors based on Academy */
function populateDomainMentors(course) {
  const mentorsContainer = document.getElementById('mentors-container');
  if (!mentorsContainer) return;

  if (typeof NovaCredibility !== 'undefined' && typeof NovaCredibility.renderMentorCardsForCourse === 'function') {
    mentorsContainer.innerHTML = NovaCredibility.renderMentorCardsForCourse(course.academyId, arguments[1]?.custom_mentors || null);
    return;
  }

  // Self-contained fallback covering canonical academy IDs and aliases
  const academyMentors = {
    'digital-marketing': { lead: 'Growth & Ads Lead Mentor', role: 'Head of Performance & GEO Strategy', bio: 'Specialist in omnichannel growth funnels, AI search optimization (GEO), and programmatic ad architecture.', initials: 'DM' },
    'marketing': { lead: 'Growth & Ads Lead Mentor', role: 'Head of Performance & GEO Strategy', bio: 'Specialist in omnichannel growth funnels, AI search optimization (GEO), and programmatic ad architecture.', initials: 'DM' },
    'ai': { lead: 'Principal AI Architect', role: 'Applied Generative AI & Agents Lead', bio: 'Specialist in multi-agent orchestration, LLM application pipelines, workflow automation, and enterprise deployment.', initials: 'AI' },
    'ai-academy': { lead: 'Principal AI Architect', role: 'Applied Generative AI & Agents Lead', bio: 'Specialist in multi-agent orchestration, LLM application pipelines, workflow automation, and enterprise deployment.', initials: 'AI' },
    'design': { lead: 'Design Director & UI Lead', role: 'Product Design & Brand Architect', bio: 'Specialist in design systems, micro-interactions, commercial packaging, and user experience psychology.', initials: 'DS' },
    'design-academy': { lead: 'Design Director & UI Lead', role: 'Product Design & Brand Architect', bio: 'Specialist in design systems, micro-interactions, commercial packaging, and user experience psychology.', initials: 'DS' },
    'programming': { lead: 'Senior Full Stack Lead', role: 'Systems Architecture & Backend Mentor', bio: 'Specialist in cloud architectures, modern React/Node toolchains, database scaling, and production code reviews.', initials: 'FS' },
    'programming-academy': { lead: 'Senior Full Stack Lead', role: 'Systems Architecture & Backend Mentor', bio: 'Specialist in cloud architectures, modern React/Node toolchains, database scaling, and production code reviews.', initials: 'FS' },
    'nocode': { lead: 'Lead No-Code Architect', role: 'Enterprise Webflow & Shopify Lead', bio: 'Specialist in scalable headless web systems, e-commerce conversion pipelines, and workflow automation.', initials: 'NC' },
    'no-code-web': { lead: 'Lead No-Code Architect', role: 'Enterprise Webflow & Shopify Lead', bio: 'Specialist in scalable headless web systems, e-commerce conversion pipelines, and workflow automation.', initials: 'NC' },
    'nocode-academy': { lead: 'Lead No-Code Architect', role: 'Enterprise Webflow & Shopify Lead', bio: 'Specialist in scalable headless web systems, e-commerce conversion pipelines, and workflow automation.', initials: 'NC' },
    'video': { lead: 'Post-Production Director', role: 'Senior Video Editor & Motion Lead', bio: 'Specialist in high-retention commercial storytelling, color grading, dynamic motion graphics, and audio mastering.', initials: 'VM' },
    'video-motion': { lead: 'Post-Production Director', role: 'Senior Video Editor & Motion Lead', bio: 'Specialist in high-retention commercial storytelling, color grading, dynamic motion graphics, and audio mastering.', initials: 'VM' },
    'video-academy': { lead: 'Post-Production Director', role: 'Senior Video Editor & Motion Lead', bio: 'Specialist in high-retention commercial storytelling, color grading, dynamic motion graphics, and audio mastering.', initials: 'VM' },
    '3d': { lead: 'Senior 3D & Technical Artist', role: 'Real-Time Pipeline & ArchViz Lead', bio: 'Specialist in Blender, Unreal Engine 5 Lumen/Nanite workflows, architectural visualization, and photorealistic asset creation.', initials: '3D' },
    '3d-academy': { lead: 'Senior 3D & Technical Artist', role: 'Real-Time Pipeline & ArchViz Lead', bio: 'Specialist in Blender, Unreal Engine 5 Lumen/Nanite workflows, architectural visualization, and photorealistic asset creation.', initials: '3D' },
    'career': { lead: 'Agency Strategist & Founder', role: 'Freelance & Retainer Monetization Mentor', bio: 'Specialist in international client acquisition, proposal engineering, high-ticket packaging, and business operations.', initials: 'CF' },
    'career-freelancing': { lead: 'Agency Strategist & Founder', role: 'Freelance & Retainer Monetization Mentor', bio: 'Specialist in international client acquisition, proposal engineering, high-ticket packaging, and business operations.', initials: 'CF' },
    'career-academy': { lead: 'Agency Strategist & Founder', role: 'Freelance & Retainer Monetization Mentor', bio: 'Specialist in international client acquisition, proposal engineering, high-ticket packaging, and business operations.', initials: 'CF' },
    'communication': { lead: 'Executive Voice Coach', role: 'Leadership Communication & Pitch Specialist', bio: 'Specialist in executive presence, persuasive presentations, high-stakes stakeholder meetings, and corporate dialogue.', initials: 'EC' },
    'comm-academy': { lead: 'Executive Voice Coach', role: 'Leadership Communication & Pitch Specialist', bio: 'Specialist in executive presence, persuasive presentations, high-stakes stakeholder meetings, and corporate dialogue.', initials: 'EC' },
    'kids': { lead: 'Certified STEM Educator', role: 'Creative Computing & Logic Mentor', bio: 'Dedicated educator specializing in gamified algorithmic thinking, beginner Python, and interactive digital creation.', initials: 'KT' },
    'kids-tech': { lead: 'Certified STEM Educator', role: 'Creative Computing & Logic Mentor', bio: 'Dedicated educator specializing in gamified algorithmic thinking, beginner Python, and interactive digital creation.', initials: 'KT' },
    'creator': { lead: 'Creator Economy Strategist', role: 'YouTube Production & Distribution Lead', bio: 'Specialist in audience analytics, algorithmic retention optimization, content monetization, and personal branding.', initials: 'CR' },
    'creator-academy': { lead: 'Creator Economy Strategist', role: 'YouTube Production & Distribution Lead', bio: 'Specialist in audience analytics, algorithmic retention optimization, content monetization, and personal branding.', initials: 'CR' },
    'office': { lead: 'Business Intelligence Lead', role: 'Data Analytics & Copilot Specialist', bio: 'Specialist in automated spreadsheet models, executive dashboards, power automation, and enterprise Copilot integration.', initials: 'OP' },
    'office-productivity': { lead: 'Business Intelligence Lead', role: 'Data Analytics & Copilot Specialist', bio: 'Specialist in automated spreadsheet models, executive dashboards, power automation, and enterprise Copilot integration.', initials: 'OP' },
    'office-academy': { lead: 'Business Intelligence Lead', role: 'Data Analytics & Copilot Specialist', bio: 'Specialist in automated spreadsheet models, executive dashboards, power automation, and enterprise Copilot integration.', initials: 'OP' }
  };

  const domain = academyMentors[course.academyId] || academyMentors['digital-marketing'];

  mentorsContainer.innerHTML = `
    <div class="mentor-card">
      <div class="mentor-avatar" style="background:var(--grad-hero);"><span class="mentor-initials">${domain.initials || domain.lead.slice(0, 2).toUpperCase()}</span></div>
      <h3 class="mentor-name">${escapeHTML(domain.lead)}</h3>
      <div class="mentor-role">${escapeHTML(domain.role)}</div>
      <span class="mentor-exp">Industry Practitioner Mentorship</span>
      <p class="mentor-bio">${escapeHTML(domain.bio)}</p>
    </div>

    <div class="mentor-card">
      <div class="mentor-avatar" style="background:var(--grad-teal-green);"><span class="mentor-initials">PR</span></div>
      <h3 class="mentor-name">Lab &amp; Portfolio Review Mentor</h3>
      <div class="mentor-role">Hands-On Lab &amp; Critique Mentor</div>
      <span class="mentor-exp">Live Project Mentorship</span>
      <p class="mentor-bio">Dedicated to portfolio asset building, iterative project critiques, industry toolchains, and commercial quality assurance.</p>
    </div>
  `;
}

/* Dynamically tailor Student Testimonials / Social Proof based on Course */
function populateTestimonials(course, detailData = null) {
  const testimonialsSlot = document.getElementById('testimonials-slot');
  const existingSection = document.getElementById('testimonials-section');
  if (!testimonialsSlot && !existingSection) return;

  if (detailData?.hideStudentExperience || course.id === 'ai-jewellery-design-cad-pro') {
    if (testimonialsSlot) testimonialsSlot.innerHTML = '';
    if (existingSection) existingSection.remove();
    return;
  }

  if (typeof NovaCredibility !== 'undefined' && typeof NovaCredibility.renderTestimonialsSectionForCourse === 'function') {
    const rendered = NovaCredibility.renderTestimonialsSectionForCourse(course.id, course.name);
    if (testimonialsSlot) {
      testimonialsSlot.outerHTML = rendered;
    } else if (existingSection) {
      existingSection.outerHTML = rendered;
    }
  }
}

/* ============================================================
   2. ASYNCHRONOUS DEEP DATA LOADER
   ============================================================ */
async function loadDetailedCourseData(baseCourse) {
  let detailData = null;

  try {
    const curriculumRef = baseCourse.curriculumRef ? `/data/${baseCourse.curriculumRef}` : `/data/curricula/${encodeURIComponent(baseCourse.id)}.json`;
    let res = await fetch(curriculumRef);
    if (!res.ok) {
      res = await fetch(`/data/courses/${encodeURIComponent(baseCourse.id)}.json`);
    }
    if (res.ok) {
      detailData = await res.json();
    }
  } catch (e) {
    console.warn('Individual course file fetch failed, falling back to master content', e);
  }

  if (!detailData) {
    try {
      const res = await fetch('/nova-skills-109-course-content.json');
      if (res.ok) {
        const all = await res.json();
        detailData = all.find(c => c.course_id === baseCourse.id);
      }
    } catch (e) {
      console.warn('Master content fetch failed, using base data', e);
    }
  }

  if (detailData) {
    renderEnrichedCourseDetail(baseCourse, detailData);
  }
}

/* ============================================================
   3. RENDER ENRICHED COURSE DETAIL (TEMPLATES A, B, C)
   ============================================================ */

/* ============================================================
   PHASE D: AUTHENTIC COURSE PROJECT SHOWCASE REGISTRY & ENGINE
   Strictly gates rendering ONLY to courses with approved evidence.
   ============================================================ */
const COURSE_PROJECT_REGISTRY = {
  "dm-professional": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Learn to Create</span>",
    "sectionSubtitle": "Curriculum-aligned digital marketing workflows showing multi-channel campaign planning and sanitized analytics interpretation.",
    "ctaHeading": "Ready to Master Data-Driven Digital Marketing?",
    "ctaSubtitle": "Attend our interactive 2-day free demo before making an enrollment decision.",
    "projects": [
      {
        "id": "ns-proj-dm-01",
        "role": "featured",
        "category": "Campaign Planning & Funnel Strategy",
        "title": "Sanitized Media Plan & Acquisition Funnel Architecture",
        "badge": "Curriculum Demonstration",
        "description": "Structured performance campaign planning matrix pairing awareness hooks, retargeting sequences, creative tests, and channel budget allocation.",
        "skills": [
          "Media Mix Planning",
          "Funnel Segmentation",
          "Creative Testing Cadence",
          "Target CPA Modeling"
        ],
        "tools": [
          "Google Ads",
          "Meta Ads Manager",
          "Looker Studio"
        ],
        "moduleRef": "Campaign Planning & Acquisition Strategy Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-056.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-056.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-056.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Curriculum demonstration showing sanitized digital marketing campaign media plan and funnel stages"
        }
      },
      {
        "id": "ns-proj-dm-02",
        "role": "supporting",
        "category": "Sanitized Analytics & Attribution",
        "title": "GA4 Traffic Quality & Conversion Analysis Walkthrough",
        "badge": "Curriculum Demonstration",
        "description": "Instructor-guided demonstration breaking down clean traffic source hygiene, UTM taxonomy, engagement benchmarks, and action recommendations.",
        "skills": [
          "GA4 Event Tracking",
          "UTM Taxonomy",
          "Attribution Interpretation",
          "Performance Auditing"
        ],
        "tools": [
          "Google Analytics 4",
          "Google Tag Manager",
          "Search Console"
        ],
        "moduleRef": "Analytics, Tracking & Optimization Labs",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-056.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-056.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-056.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Sanitized GA4 web analytics and conversion tracking walkthrough visualization"
        }
      }
    ]
  },
  "graphic-design-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Learn to Create</span>",
    "sectionSubtitle": "Curriculum workflow demonstrations covering brand systems, print packaging dielines, social layouts, and retouching pipelines.",
    "ctaHeading": "Ready to Build Commercial Design Portfolio Systems?",
    "ctaSubtitle": "Explore hands-on studio critiques with mentor guidance during a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-gd-01",
        "role": "featured",
        "category": "Brand Guide & Packaging Identity",
        "title": "Complete Visual Identity Manual & Packaging Collateral",
        "badge": "Curriculum Demonstration",
        "description": "Unified brand book showing logo spacing rules, structured color systems, packaging wraps, and cohesive print typography.",
        "skills": [
          "Logo Systems",
          "Typography Scales",
          "Packaging Grid",
          "Print Specifications"
        ],
        "tools": [
          "Adobe Illustrator",
          "Adobe InDesign",
          "Adobe Photoshop"
        ],
        "moduleRef": "Modules 01–06 (Brand Systems & Print Layouts)",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-057.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-057.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-057.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Brand style guide and commercial packaging design deliverables portfolio demonstration"
        }
      },
      {
        "id": "ns-proj-gd-02",
        "role": "supporting",
        "category": "Social Creative & Photo Retouching",
        "title": "Multi-Format Print, Social & PSD Layer Workflow",
        "badge": "Curriculum Demonstration",
        "description": "Non-destructive Photoshop compositing workflows adapted cleanly across print posters, digital banners, and social campaign aspect ratios.",
        "skills": [
          "Non-Destructive Retouching",
          "Lighting Integration",
          "Social Ad Adaptation",
          "Color Proofing"
        ],
        "tools": [
          "Adobe Photoshop",
          "Illustrator",
          "CorelDRAW"
        ],
        "moduleRef": "Modules 07–10 (Compositing & Production Suites)",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-057.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-057.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-057.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Layered image editing and multi-format brand creative composition preview"
        }
      }
    ]
  },
  "video-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Learn to Edit</span>",
    "sectionSubtitle": "Post-production timeline organization, pacing rhythms, LUT color balancing, and broadcast audio polishing.",
    "ctaHeading": "Master Industry Post-Production Workflows",
    "ctaSubtitle": "Experience live Premiere Pro & DaVinci Resolve demonstrations in a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-vid-01",
        "role": "featured",
        "category": "Multi-Track Timeline Architecture",
        "title": "Commercial Multi-Track Sequence & Sound Mixing",
        "badge": "Curriculum Demonstration",
        "description": "Structured narrative assembly featuring A-roll/B-roll synchronization, J/L cuts, motion overlays, and dialogue ducking.",
        "skills": [
          "Narrative Pacing",
          "Multi-Track Audio Mixing",
          "Keyframe Motion",
          "Export Encoding"
        ],
        "tools": [
          "Adobe Premiere Pro",
          "After Effects"
        ],
        "moduleRef": "Timeline Editing & Sound Design Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-058.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-058.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-058.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Non-linear multi-track video editing timeline with layered audio and graphics tracks"
        }
      },
      {
        "id": "ns-proj-vid-02",
        "role": "supporting",
        "category": "Color Grading & LUT Calibration",
        "title": "Log-to-Rec.709 Before/After Color Comparison",
        "badge": "Curriculum Demonstration",
        "description": "Node-based color grading pipeline converting flat camera profiles into cinematic commercial color balance with scopes verification.",
        "skills": [
          "Scopes Reading",
          "Primary Color Correction",
          "Skin Tone Isolation",
          "LUT Styling"
        ],
        "tools": [
          "DaVinci Resolve",
          "Lumetri Color"
        ],
        "moduleRef": "Color Correction & Finishing Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-058.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-058.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-058.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Before and after color grading waveform and frame calibration demonstration"
        }
      }
    ]
  },
  "ai-mastery": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Engineer</span>",
    "sectionSubtitle": "Agentic AI system design highlighting structured tool-calling, retrieval grounding, and automated verification guardrails.",
    "ctaHeading": "Build Reliable Production AI Systems",
    "ctaSubtitle": "See live agent orchestration and RAG evaluation walkthroughs in a free demo.",
    "projects": [
      {
        "id": "ns-proj-ai-01",
        "role": "featured",
        "category": "Agent Orchestration Graph",
        "title": "Multi-Step Tool Routing & Human-in-the-Loop Automation",
        "badge": "Curriculum Demonstration",
        "description": "Node orchestration graph connecting webhook triggers, structured schema prompts, fallback routing, and audit logging.",
        "skills": [
          "Agent State Machines",
          "Structured Outputs",
          "API Tool Calling",
          "Error Handling"
        ],
        "tools": [
          "LangGraph",
          "n8n",
          "OpenAI / Claude APIs"
        ],
        "moduleRef": "Agentic Orchestration & Workflows",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-059.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-059.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-059.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "AI agent node graph orchestration architecture and evaluation trace preview"
        }
      },
      {
        "id": "ns-proj-ai-02",
        "role": "supporting",
        "category": "RAG & Grounding Evaluation",
        "title": "Vector Knowledge Retrieval & Response Verification",
        "badge": "Curriculum Demonstration",
        "description": "Retrieval-Augmented Generation pipeline indexing source documents cleanly and scoring grounded citation accuracy.",
        "skills": [
          "Document Chunking",
          "Semantic Retrieval",
          "Hallucination Checks",
          "Prompt Evals"
        ],
        "tools": [
          "Python",
          "Vector DB",
          "MCP Toolchains"
        ],
        "moduleRef": "RAG Architecture & Verification Labs",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-059.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-059.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-059.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "RAG retrieval pipeline and knowledge verification workflow illustration"
        }
      }
    ]
  },
  "ai-for-business-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Automate</span>",
    "sectionSubtitle": "Practical AI business operations covering CRM lead workflows, internal documentation summaries, and process reporting.",
    "ctaHeading": "Automate Real Business Operations Without Guesswork",
    "ctaSubtitle": "Explore hands-on workflow builders during a free interactive demo session.",
    "projects": [
      {
        "id": "ns-proj-aibiz-01",
        "role": "featured",
        "category": "CRM Pipeline Automation",
        "title": "Automated Lead Routing & Follow-Up Workflows",
        "badge": "Curriculum Demonstration",
        "description": "CRM kanban pipeline connecting inquiry webhooks, qualification tags, and template follow-ups with manual approval checkpoints.",
        "skills": [
          "CRM Integration",
          "Lead Scoring Logic",
          "Workflow Triggers",
          "Team Handoff Specs"
        ],
        "tools": [
          "Make / Zapier / n8n",
          "CRM Pipelines",
          "AI Assistants"
        ],
        "moduleRef": "Business Process Automation Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-060.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-060.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-060.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "CRM automation kanban workflow connecting client stages and automated follow-ups"
        }
      },
      {
        "id": "ns-proj-aibiz-02",
        "role": "supporting",
        "category": "Operational Decision Reporting",
        "title": "AI-Assisted Operations & SOP Summarization Flow",
        "badge": "Curriculum Demonstration",
        "description": "Converting meeting inputs and spreadsheet CSV rows into structured operational briefs and clear action trackers.",
        "skills": [
          "SOP Design",
          "Structured Prompting",
          "Executive Reporting",
          "Data Hygiene"
        ],
        "tools": [
          "Claude / ChatGPT",
          "Google Workspace",
          "No-Code Automations"
        ],
        "moduleRef": "Enterprise AI Operations Labs",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-060.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-060.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-060.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Business process mapping and operational automation summary preview"
        }
      }
    ]
  },
  "uiux-design-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Design</span>",
    "sectionSubtitle": "Structured UX discovery progressing from wireframes and token design systems to clickable multi-device Figma prototypes.",
    "ctaHeading": "Design User-Centric Digital Products",
    "ctaSubtitle": "Inspect real Figma design-system critiques inside a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-uiux-01",
        "role": "featured",
        "category": "Design Systems & Tokens",
        "title": "Figma Component Library, Tokens & Wireframe Flow",
        "badge": "Curriculum Demonstration",
        "description": "Systematic auto-layout component hierarchy pairing low-fidelity wireframes with responsive UI tokens and accessibility checks.",
        "skills": [
          "Information Architecture",
          "Figma Auto-Layout",
          "Design Tokens",
          "WCAG Contrast"
        ],
        "tools": [
          "Figma",
          "FigJam",
          "Maze"
        ],
        "moduleRef": "Design Systems & UI Architecture",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-061.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-061.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-061.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Figma wireframe-to-UI component system showing typography, tokens, and screens"
        }
      },
      {
        "id": "ns-proj-uiux-02",
        "role": "supporting",
        "category": "Interactive Prototyping",
        "title": "Tested Responsive Desktop & Mobile Screen Flows",
        "badge": "Curriculum Demonstration",
        "description": "Connected screen states and interactive micro-transitions ready for usability walkthroughs and developer handoff.",
        "skills": [
          "Interactive Flows",
          "Responsive Grids",
          "Usability Heuristics",
          "Developer Handoff"
        ],
        "tools": [
          "Figma Dev Mode",
          "Prototype Triggers"
        ],
        "moduleRef": "Prototyping & Usability Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-061.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-061.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-061.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Tested interactive Figma mobile and desktop responsive interface screens"
        }
      }
    ]
  },
  "fullstack-foundation": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Develop</span>",
    "sectionSubtitle": "End-to-end engineering labs uniting semantic responsive front-ends, REST API endpoints, SQL storage, and Git testing.",
    "ctaHeading": "Build & Deploy Full-Stack Web Applications",
    "ctaSubtitle": "See code structure, database schemas, and mentor code review in a free demo.",
    "projects": [
      {
        "id": "ns-proj-fs-01",
        "role": "featured",
        "category": "Responsive Web Interface",
        "title": "Modern Full-Stack Dashboard UI & State Management",
        "badge": "Curriculum Demonstration",
        "description": "Clean front-end web application built with semantic HTML/CSS, modular JavaScript state, and accessible form workflows.",
        "skills": [
          "Semantic HTML/CSS",
          "ES6+ JavaScript",
          "DOM State Management",
          "Responsive Layouts"
        ],
        "tools": [
          "HTML5",
          "CSS3",
          "JavaScript",
          "Git"
        ],
        "moduleRef": "Front-End Engineering Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-062.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-062.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-062.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Full-stack web interface and modular front-end component preview"
        }
      },
      {
        "id": "ns-proj-fs-02",
        "role": "supporting",
        "category": "Backend API & Database Integration",
        "title": "REST Endpoint Design & Automated Data Persistence",
        "badge": "Curriculum Demonstration",
        "description": "Backend API layer handling input validation, relational SQL/database queries, auth patterns, and automated integration checks.",
        "skills": [
          "REST APIs",
          "SQL Database Design",
          "Input Validation",
          "Debugging & Testing"
        ],
        "tools": [
          "Python / Node.js",
          "SQL",
          "REST Postman"
        ],
        "moduleRef": "Backend & Database Engineering Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-062.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-062.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-062.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Full-stack API request lifecycle and SQL database testing diagram"
        }
      }
    ]
  },
  "python-developer": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Code</span>",
    "sectionSubtitle": "Structured Python development covering clean functions, file automation, API integration, and test-driven scripting.",
    "ctaHeading": "Write Clean, Production-Minded Python Software",
    "ctaSubtitle": "Preview hands-on Python walkthroughs and problem solving in our free demo.",
    "projects": [
      {
        "id": "ns-proj-py-01",
        "role": "featured",
        "category": "Core Software Architecture",
        "title": "Structured Python Scripts & Input-Output Validation",
        "badge": "Curriculum Demonstration",
        "description": "Modular Python scripts demonstrating object-oriented structure, structured error handling, CLI args, and predictable unit outputs.",
        "skills": [
          "Python Syntax & OOP",
          "Error Handling",
          "CLI Tooling",
          "Unit Testing"
        ],
        "tools": [
          "Python 3",
          "VS Code",
          "PyTest"
        ],
        "moduleRef": "Core Python & OOP Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-063.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-063.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-063.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Python code module showing clean function architecture and verified console input-output"
        }
      },
      {
        "id": "ns-proj-py-02",
        "role": "supporting",
        "category": "Data & API Automation",
        "title": "API Data Parsing, JSON Transformation & Persistence",
        "badge": "Curriculum Demonstration",
        "description": "Automated data ingestion script fetching external API records, normalizing schemas, and writing clean structured exports.",
        "skills": [
          "API Requests",
          "JSON/CSV Parsing",
          "Environment Safety",
          "Automation Scripts"
        ],
        "tools": [
          "Requests",
          "Pandas Basics",
          "JSON / CSV"
        ],
        "moduleRef": "Automation & Applied Python Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-063.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-063.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-063.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Python API automation script and structured data pipeline walkthrough"
        }
      }
    ]
  },
  "nocode-web-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Launch</span>",
    "sectionSubtitle": "Production no-code architecture uniting visual Webflow/WordPress canvas control, mobile adaptation, and CMS collections.",
    "ctaHeading": "Ship Agency-Grade Websites Without Boilerplate",
    "ctaSubtitle": "Explore visual CMS & Webflow builds live in our 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-nc-01",
        "role": "featured",
        "category": "Visual Layout & Typography Hierarchy",
        "title": "High-Converting Homepage Build in Framer & WordPress",
        "badge": "Curriculum Demonstration",
        "description": "Modern responsive marketing layout utilizing clean section spacing, semantic headings, reusable CTA classes, and fast media.",
        "skills": [
          "Visual Flexbox/Grid",
          "Component Reuse",
          "Web Performance",
          "On-Page SEO"
        ],
        "tools": [
          "WordPress",
          "Elementor",
          "Framer",
          "Webflow"
        ],
        "moduleRef": "Visual Site Architecture Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-064.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-064.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-064.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Responsive WordPress and Framer landing page architecture preview"
        }
      },
      {
        "id": "ns-proj-nc-02",
        "role": "supporting",
        "category": "Mobile Breakpoint & CMS Sync",
        "title": "Multi-Breakpoint Mobile Layout & Dynamic CMS Collections",
        "badge": "Curriculum Demonstration",
        "description": "Dynamic CMS collections powering repeatable service/portfolio templates across tablet and mobile viewports effortlessly.",
        "skills": [
          "Mobile Adaptation",
          "CMS Modeling",
          "Contact Forms",
          "Client Handoff"
        ],
        "tools": [
          "Webflow CMS",
          "WordPress Custom Types"
        ],
        "moduleRef": "Responsive & CMS Scaling Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-064.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-064.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-064.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Mobile responsive no-code website preview alongside CMS collection layout"
        }
      }
    ]
  },
  "ecommerce-mastery": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Launch</span>",
    "sectionSubtitle": "Full D2C storefront engineering from category merchandising and product variants to streamlined cart and checkout conversion.",
    "ctaHeading": "Build High-Trust Online Stores End to End",
    "ctaSubtitle": "Preview store optimization & catalog structure in a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-ec-01",
        "role": "featured",
        "category": "Catalog Merchandising & Variant UX",
        "title": "Storefront Collection Page & High-Detail Product View",
        "badge": "Curriculum Demonstration",
        "description": "Structured catalog architecture with attribute filters, crisp variant selectors, shipping clarity, and mobile product galleries.",
        "skills": [
          "Catalog Architecture",
          "SKU Variants",
          "Trust Merchandising",
          "Site Search UX"
        ],
        "tools": [
          "Shopify / WooCommerce",
          "Elementor"
        ],
        "moduleRef": "Store Setup & Merchandising Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-065.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-065.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-065.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "E-commerce storefront catalog grid and variant selection interface demonstration"
        }
      },
      {
        "id": "ns-proj-ec-02",
        "role": "supporting",
        "category": "Cart & Conversion Checkout Flow",
        "title": "Slide-Out Cart Upsells & Friction-Free Checkout Process",
        "badge": "Curriculum Demonstration",
        "description": "Configured cart state handling discount validation, shipping calculation clarity, payment gateway testing, and order emails.",
        "skills": [
          "Cart CRO",
          "Payment Gateway Config",
          "Tax/Shipping Rules",
          "Order Workflows"
        ],
        "tools": [
          "Shopify Payments",
          "WooCommerce Checkout"
        ],
        "moduleRef": "Checkout & Conversion Optimization",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-065.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-065.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-065.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "E-commerce shopping cart to streamlined checkout flow demonstration"
        }
      }
    ]
  },
  "creative-design": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Create</span>",
    "sectionSubtitle": "Unified creative discipline combining visual identity systems, physical packaging deliverables, and digital UI layouts.",
    "ctaHeading": "Build a Multi-Disciplinary Creative Design Portfolio",
    "ctaSubtitle": "Experience mentor-led studio reviews live in a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-cd-01",
        "role": "featured",
        "category": "Brand Identity & Packaging Deliverables",
        "title": "Print Packaging Dielines & Visual System Presentation",
        "badge": "Curriculum Demonstration",
        "description": "Cohesive physical packaging and print suite governed by consistent grid proportions, color contrast, and custom marks.",
        "skills": [
          "Identity Systems",
          "Packaging Layout",
          "Color Calibration",
          "Print Mockups"
        ],
        "tools": [
          "Illustrator",
          "Photoshop",
          "InDesign"
        ],
        "moduleRef": "Brand Identity & Packaging Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-066.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-066.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-066.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Brand identity packaging deliverables and typography system showcase"
        }
      },
      {
        "id": "ns-proj-cd-02",
        "role": "supporting",
        "category": "Digital UI & Editorial Craft",
        "title": "Digital Campaign Interfaces & Editorial Spreads",
        "badge": "Curriculum Demonstration",
        "description": "Translating brand identity rules cleanly onto interactive digital screens and modern responsive campaign landing visuals.",
        "skills": [
          "Digital Product UI",
          "Editorial Typography",
          "Social Collateral",
          "Visual Hierarchy"
        ],
        "tools": [
          "Figma",
          "Illustrator",
          "Photoshop"
        ],
        "moduleRef": "UI & Editorial Application Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-066.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-066.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-066.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Digital interface screens paired with cohesive editorial brand collateral"
        }
      }
    ]
  },
  "ai-productivity": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Achieve</span>",
    "sectionSubtitle": "Source-verified AI document synthesis, research structuring, and before/after editorial transformation workflows.",
    "ctaHeading": "Turn AI Tools into Reliable Daily Office Leverage",
    "ctaSubtitle": "See practical fact-checked prompt workflows during a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-aip-01",
        "role": "featured",
        "category": "Validated Document Workflows",
        "title": "Source-Referenced Briefing & Fact-Checking Process",
        "badge": "Curriculum Demonstration",
        "description": "Structured prompting framework pairing source citations alongside summary synthesis to prevent hallucinated numbers.",
        "skills": [
          "Source Citation Prompts",
          "Verification Rubrics",
          "Executive Summaries",
          "Privacy Hygiene"
        ],
        "tools": [
          "ChatGPT",
          "Claude",
          "Perplexity",
          "Docs"
        ],
        "moduleRef": "Research & Source Verification Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-067.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-067.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-067.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Source-verified AI research and executive document preparation workflow preview"
        }
      },
      {
        "id": "ns-proj-aip-02",
        "role": "supporting",
        "category": "Before / After Content Restructuring",
        "title": "Raw Notes to Structured Business Deliverables",
        "badge": "Curriculum Demonstration",
        "description": "Transforming unstructured notes into clean action tables, formatted stakeholder memos, and presentation outlines.",
        "skills": [
          "Structured Extraction",
          "Memo Formatting",
          "Slide Drafting",
          "QA Review"
        ],
        "tools": [
          "Copilot",
          "Notion AI",
          "Google Workspace"
        ],
        "moduleRef": "Workplace Document Transformation Labs",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-067.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-067.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-067.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Before and after AI document transformation from raw notes to structured executive brief"
        }
      }
    ]
  },
  "archviz-mastery": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Render</span>",
    "sectionSubtitle": "Photorealistic architectural pipeline advancing from CAD wireframe topology and clay lighting studies to final interiors.",
    "ctaHeading": "Master Architectural 3D Modeling & Photoreal Lighting",
    "ctaSubtitle": "Experience interior rendering workflow walkthroughs inside a free demo.",
    "projects": [
      {
        "id": "ns-proj-av-01",
        "role": "featured",
        "category": "Geometry & Clay Lighting Study",
        "title": "Architectural Wireframe Topology to Clay Override Pass",
        "badge": "Curriculum Demonstration",
        "description": "Precision architectural room proportions converted from clean CAD plans into greyscale clay studies checking daylight bounces.",
        "skills": [
          "CAD Plan Import",
          "Architectural Modeling",
          "Camera Composition",
          "Natural Light Ratios"
        ],
        "tools": [
          "3ds Max",
          "V-Ray / Corona",
          "AutoCAD"
        ],
        "moduleRef": "Structural Modeling & Lighting Stages",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-068.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-068.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-068.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "3D architectural interior wireframe mesh transitioning into clean clay light study"
        }
      },
      {
        "id": "ns-proj-av-02",
        "role": "supporting",
        "category": "Photoreal Interior Visualization",
        "title": "PBR Materials, Artificial Fixtures & Final Render Output",
        "badge": "Curriculum Demonstration",
        "description": "Layered wood, fabric, glass shaders with warm architectural fixtures rendered with V-Ray denoiser and compositor passes.",
        "skills": [
          "PBR Shading",
          "IES Fixture Lighting",
          "Post-Render Compositing",
          "Color Tone Mapping"
        ],
        "tools": [
          "Chaos V-Ray",
          "3ds Max",
          "Photoshop"
        ],
        "moduleRef": "Materials & Final Rendering Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-068.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-068.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-068.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Completed photorealistic interior architectural visualization with balanced daylight and warm lamps"
        }
      }
    ]
  },
  "ai-jewellery-design-cad-pro": {
    "curriculum": [
      {
        "id": "IMG-JEWELLERY-LAB-01",
        "tag": "STONE SETTING & METAL FINISH LAB PREVIEW",
        "title": "Stone Setting & Metal Finish Lab Preview",
        "desc": "Compare prong, bezel and pavé settings on the same centre stone in yellow gold, rose gold and platinum finishes.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/unit-01/ai-jewellery-setting-finish-lab.webp",
        "card": "/public/assets/nova-images/desktop/unit-01/ai-jewellery-setting-finish-lab.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-01/ai-jewellery-setting-finish-lab.webp",
        "width": 1600,
        "height": 900,
        "mobileWidth": 960,
        "mobileHeight": 540,
        "alt": "Three versions of one ring showing prong, bezel and pavé settings in yellow gold, rose gold and platinum"
      }
    ]
  },
  "ai-jewellery-design-cad-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Design &amp; Model</span>",
    "sectionSubtitle": "From dimensioned 2D layouts and Rhino wireframe construction to photoreal Indian bridal CAD renders.",
    "ctaHeading": "See the Jewellery CAD Pipeline Live",
    "ctaSubtitle": "Preview 2D-to-CAD workflows and stone-setting techniques in a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-jewellery-01",
        "role": "featured",
        "category": "Design to CAD",
        "title": "Sketch-to-CAD Wireframe Study",
        "badge": "Curriculum Demonstration",
        "description": "A solitaire ring taken from a dimensioned 2D layout to clean Rhino curves and a MatrixGold wireframe model with a built head.",
        "skills": [
          "Technical Drawing",
          "Rail & Profile Curves",
          "Parametric Ring",
          "Prong Head"
        ],
        "tools": [
          "CorelDRAW",
          "Rhino 3D",
          "MatrixGold"
        ],
        "moduleRef": "Modules 9, 14 and 21",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/ai-jewellery-sketch-to-cad.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/ai-jewellery-sketch-to-cad.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/ai-jewellery-sketch-to-cad.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Solitaire ring shown as a 2D technical layout turning into a 3D CAD wireframe model"
        }
      },
      {
        "id": "ns-proj-jewellery-02",
        "role": "supporting",
        "category": "Render & Present",
        "title": "Photoreal Bridal Jewellery Render",
        "badge": "Curriculum Demonstration",
        "description": "An Indian bridal necklace and jhumka set modelled in CAD and rendered with accurate gold, kundan and gemstone materials under studio lighting.",
        "skills": [
          "PBR Metals",
          "Gemstone Refraction",
          "Studio Lighting",
          "Catalogue Output"
        ],
        "tools": [
          "Rhino 3D",
          "MatrixGold",
          "Adobe Photoshop"
        ],
        "moduleRef": "Modules 29 and 35",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/ai-jewellery-bridal-render.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/ai-jewellery-bridal-render.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/ai-jewellery-bridal-render.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Photorealistic render of an Indian bridal necklace and jhumka set in gold with gemstones on a dark background"
        }
      }
    ]
  },
  "3d-viz-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Model & Shade</span>",
    "sectionSubtitle": "Clean quad topology, UV unwrapping, surface material look-dev, and three-point product studio lighting.",
    "ctaHeading": "Train on Studio-Ready 3D Look-Dev Pipelines",
    "ctaSubtitle": "Inspect material node setups live in a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-3d-01",
        "role": "featured",
        "category": "Modeling & UV Progression",
        "title": "Clean Subdivision Topology & Shader Breakdown",
        "badge": "Curriculum Demonstration",
        "description": "Structured progression from low-poly silhouettes to clean subdivision bevels, distortion-free UV layouts, and procedural wear.",
        "skills": [
          "Quad Topology",
          "Sub-D Beveling",
          "UV Unwrapping",
          "Look-Dev Iteration"
        ],
        "tools": [
          "Blender",
          "3ds Max",
          "Substance Painter"
        ],
        "moduleRef": "3D Modeling & Material Progression",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-069.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-069.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-069.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "3D object topology, UV texture maps, and look-dev progression showcase"
        }
      },
      {
        "id": "ns-proj-3d-02",
        "role": "supporting",
        "category": "Studio Lighting & Look-Dev",
        "title": "Three-Point Key/Rim Lighting & Final Render Compositing",
        "badge": "Curriculum Demonstration",
        "description": "Studio lighting rigs separating product silhouettes clearly alongside subtle AO, specular reflections, and final color grading.",
        "skills": [
          "Studio Lighting Rigs",
          "Roughness/Metalness PBR",
          "Cycles/Arnold Renders",
          "Render Passes"
        ],
        "tools": [
          "Blender Cycles",
          "V-Ray",
          "Compositor"
        ],
        "moduleRef": "Lighting & Rendering Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-069.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-069.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-069.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Studio-lit 3D render demonstration showcasing metallic and matte surface reflections"
        }
      }
    ]
  },
  "content-creator-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Produce</span>",
    "sectionSubtitle": "Repeatable creator workflow moving from retention scripts and thumbnail ideation to filmed A-roll and packaged short-form reels.",
    "ctaHeading": "Turn Video Ideas into Repeatable Channel Systems",
    "ctaSubtitle": "See creator scripting & thumbnail design workflows in a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-cc-01",
        "role": "featured",
        "category": "Pre-Production & Thumbnail Strategy",
        "title": "Storyboarding, Hook Structure & High-Contrast Thumbnails",
        "badge": "Curriculum Demonstration",
        "description": "Framing video titles and visual thumbnail hierarchy before recording so editing cuts deliver clear narrative retention.",
        "skills": [
          "Retention Scripting",
          "Visual Storyboards",
          "Thumbnail Composition",
          "Studio Framing"
        ],
        "tools": [
          "Notion",
          "Canva / Figma",
          "Camera Setup"
        ],
        "moduleRef": "Content Strategy & Packaging Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-070.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-070.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-070.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Creator storyboard, script outline, and high-contrast video thumbnail design workflow"
        }
      },
      {
        "id": "ns-proj-cc-02",
        "role": "supporting",
        "category": "Editing & Cross-Platform Delivery",
        "title": "Recorded A-Roll Assembly to Finished Vertical & 16:9 Cuts",
        "badge": "Curriculum Demonstration",
        "description": "Packaging long-form YouTube episodes alongside crisp vertical Reels/Shorts cutdowns with clean captions and B-roll overlays.",
        "skills": [
          "Creator Pacing",
          "Vertical Formatting",
          "Audio Cleanup",
          "Publishing Metadata"
        ],
        "tools": [
          "Premiere Pro / CapCut",
          "YouTube Studio"
        ],
        "moduleRef": "Production & Post-Workflow Labs",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-070.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-070.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-070.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Video recording footage transformed into finished published social reel preview"
        }
      }
    ]
  },
  "biz-productivity": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Analyze</span>",
    "sectionSubtitle": "Clean enterprise MIS workflows transforming messy raw datasets via Power Query ETL steps into decision-grade KPI dashboards.",
    "ctaHeading": "Master Power Query & Business Intelligence Reporting",
    "ctaSubtitle": "Inspect live Excel-to-Power BI transformations inside a free demo.",
    "projects": [
      {
        "id": "ns-proj-bi-01",
        "role": "featured",
        "category": "Data Cleaning & ETL Steps",
        "title": "Power Query Schema Normalization & Data Hygiene Pipeline",
        "badge": "Curriculum Demonstration",
        "description": "Repeatable ETL transformation pipeline handling header promotion, type normalization, lookup merges, and auditable step history.",
        "skills": [
          "Power Query ETL",
          "Type Safety",
          "Data Deduplication",
          "Star Schema Prep"
        ],
        "tools": [
          "Microsoft Excel",
          "Power Query",
          "CSV Datasets"
        ],
        "moduleRef": "Power Query & Data Transformation Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-071.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-071.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-071.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Power Query interface cleaning and typing structured business order datasets"
        }
      },
      {
        "id": "ns-proj-bi-02",
        "role": "supporting",
        "category": "Interactive BI Visualization",
        "title": "Executive KPI Scorecards & Regional Performance Reports",
        "badge": "Curriculum Demonstration",
        "description": "DAX measures and slicers empowering stakeholders to inspect category margins, trends, and regional breakdowns dynamically.",
        "skills": [
          "DAX Measures",
          "KPI Visual Hierarchy",
          "Cross-Filter Slicers",
          "MIS Decks"
        ],
        "tools": [
          "Power BI Desktop",
          "Excel PivotTables"
        ],
        "moduleRef": "MIS Dashboards & BI Visualization Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-071.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-071.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-071.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Interactive business intelligence KPI dashboard displaying clean trend and regional charts"
        }
      }
    ]
  },
  "kids-mastery": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What Young Learners <span class=\"gradient-text\">Build</span>",
    "sectionSubtitle": "Guardian-safe creative coding exercises introducing algorithmic thinking, visual storytelling, and safe problem solving.",
    "ctaHeading": "Inspire Confident Computational Thinking",
    "ctaSubtitle": "Experience a supervised, engaging 2-day free youth demo with parents invited.",
    "projects": [
      {
        "id": "ns-proj-kids-01",
        "role": "featured",
        "category": "Visual Block Logic & Mini-Games",
        "title": "Interactive Scratch Sprite Logic, Loops & Score Mechanics",
        "badge": "Curriculum Demonstration",
        "description": "Structured Scratch puzzles teaching events, conditionals, variables, and debug problem-solving in a supportive environment.",
        "skills": [
          "Event Loops",
          "Conditional Logic",
          "Variable Scoring",
          "Step-by-Step Debugging"
        ],
        "tools": [
          "Scratch 3.0",
          "Visual Block Editors"
        ],
        "moduleRef": "Creative Coding Fundamentals",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-072.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-072.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-072.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Supervised youth visual block programming game scene with clean Scratch logic blocks"
        }
      },
      {
        "id": "ns-proj-kids-02",
        "role": "supporting",
        "category": "Guided AI Literacy & Digital Stories",
        "title": "Safe Creative Storytelling & Foundational Python Transitions",
        "badge": "Curriculum Demonstration",
        "description": "Bridging block programming concepts into clear animated stories and guardian-supervised responsible AI exploration.",
        "skills": [
          "Storyboarding",
          "Algorithmic Sequencing",
          "Digital Safety",
          "Beginner Logic"
        ],
        "tools": [
          "Scratch Studio",
          "Guided Learning Workbooks"
        ],
        "moduleRef": "Digital Creativity & Safe Tech Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-072.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-072.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-072.webp",
          "width": 1600,
          "height": 1000,
          "mobileWidth": 900,
          "mobileHeight": 675,
          "alt": "Student-friendly coding interface and digital storytelling project preview"
        }
      }
    ]
  },
  "business-english": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See How You'll <span class=\"gradient-text\">Practice</span>",
    "sectionSubtitle": "Concept illustrations of structured presentation delivery, meeting diplomacy, and interactive English speaking drills.",
    "ctaHeading": "Speak With Clarity & Workplace Confidence",
    "ctaSubtitle": "Experience a guided communication practice session inside a free demo.",
    "projects": [
      {
        "id": "ns-proj-eng-01",
        "role": "featured",
        "faceSafe": true,
        "category": "Presentation Structure Concept",
        "title": "Structured Slide Delivery & Audience Engagement Practice",
        "badge": "Curriculum Illustration",
        "description": "Editorial concept illustrating pacing checklists, clear signpost transitions, and confident executive presentation habits.",
        "skills": [
          "Structured Presentations",
          "Vocal Pacing",
          "Signposting Language",
          "Q&A Clarity"
        ],
        "tools": [
          "Speaking Rubrics",
          "Slide Prompts",
          "Feedback Frameworks"
        ],
        "moduleRef": "Executive Speaking & Presentation Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-073.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-073.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-073.webp",
          "width": 1400,
          "height": 1050,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Editorial illustration depicting structured workplace presentation delivery and speaking practice"
        }
      },
      {
        "id": "ns-proj-eng-02",
        "role": "supporting",
        "faceSafe": true,
        "category": "Workplace Role-Play Concept",
        "title": "Professional Conversation, Active Listening & Critique Drills",
        "badge": "Curriculum Illustration",
        "description": "Interactive roleplay scenarios building comfort across team standups, client check-ins, and structured written follow-ups.",
        "skills": [
          "Workplace Diplomacy",
          "Active Listening",
          "Email Clarity",
          "Confidence Building"
        ],
        "tools": [
          "Role-Play Cards",
          "Communication Rubrics"
        ],
        "moduleRef": "Applied Corporate Dialogue Labs",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-073.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-073.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-073.webp",
          "width": 1400,
          "height": 1050,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Editorial illustration showing a collaborative one-on-one professional English communication exercise"
        }
      }
    ]
  },
  "freelancing-client-acquisition-professional": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Prepare</span>",
    "sectionSubtitle": "Client-ready scoping proposals, milestone delivery checklists, redacted portfolio case studies, and onboarding standards.",
    "ctaHeading": "Build High-Trust Freelancing & Consulting Systems",
    "ctaSubtitle": "See proposal structuring and portfolio positioning inside a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-free-01",
        "role": "featured",
        "category": "Scoping & Proposal Craft",
        "title": "Structured Project Proposal, Milestones & Scope of Work",
        "badge": "Curriculum Demonstration",
        "description": "Clear client proposal template aligning problem framing, phased deliverables, revision boundaries, and transparent timelines.",
        "skills": [
          "Scope Definition",
          "Value-Based Pricing",
          "Milestone Timelines",
          "Revision Guardrails"
        ],
        "tools": [
          "Notion / Google Docs",
          "Proposal Systems"
        ],
        "moduleRef": "Proposals, Pricing & Client Discovery Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-074.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-074.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-074.webp",
          "width": 1400,
          "height": 1050,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Structured freelance project proposal folder showing overview, scope of work, and milestone timeline"
        }
      },
      {
        "id": "ns-proj-free-02",
        "role": "supporting",
        "category": "Portfolio Case Study Packaging",
        "title": "Outcome-Focused Case Studies & Client Delivery Handoff",
        "badge": "Curriculum Demonstration",
        "description": "Turning completed work into honest case-study narratives alongside clean asset handoff documentation for repeat referrals.",
        "skills": [
          "Case Study Writing",
          "Discovery Calls",
          "Delivery Checklists",
          "Client Retention"
        ],
        "tools": [
          "Portfolio Templates",
          "Delivery Sops"
        ],
        "moduleRef": "Portfolio Packaging & Delivery Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-074.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-074.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-074.webp",
          "width": 1400,
          "height": 1050,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Sample freelance case study layout and delivery documentation template"
        }
      }
    ]
  },
  "office-pro": {
    "sectionTag": "CURRICULUM DEMONSTRATION",
    "sectionTitle": "See What You'll <span class=\"gradient-text\">Deliver</span>",
    "sectionSubtitle": "Everyday workplace fluency uniting automated spreadsheet reporting workbooks with branded executive decks and clean documents.",
    "ctaHeading": "Elevate Workplace Speed, Accuracy & Presentation Quality",
    "ctaSubtitle": "Explore hands-on Excel formulas and deck design in a 2-day free demo.",
    "projects": [
      {
        "id": "ns-proj-off-01",
        "role": "featured",
        "category": "Excel Modeling & Business Sheets",
        "title": "Dynamic Formulas, Conditional Logic & Summary Tables",
        "badge": "Curriculum Demonstration",
        "description": "Clean spreadsheet design using XLOOKUP/INDEX-MATCH, Pivot summaries, validation dropdowns, and printable report formatting.",
        "skills": [
          "Lookup Formulas",
          "Pivot Analysis",
          "Data Validation",
          "Print Layout Hygiene"
        ],
        "tools": [
          "Microsoft Excel",
          "Google Sheets"
        ],
        "moduleRef": "Spreadsheet Analytics & Formula Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-075.webp",
          "card": "/public/assets/nova-images/desktop/unit-01/IMG-075.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-075.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Clean Excel business worksheet featuring formatted summary metrics and structured charts"
        }
      },
      {
        "id": "ns-proj-off-02",
        "role": "supporting",
        "category": "Executive Presentations & Docs",
        "title": "Branded Presentation Decks & Formatted Operational Documents",
        "badge": "Curriculum Demonstration",
        "description": "Mastering Slide Masters, crisp chart labeling, typography consistency, and automated multi-page business proposal documents.",
        "skills": [
          "Slide Masters",
          "Chart Narrative",
          "Document Styles",
          "PDF Distribution"
        ],
        "tools": [
          "Microsoft PowerPoint",
          "Microsoft Word",
          "Google Slides"
        ],
        "moduleRef": "Presentations & Documentation Modules",
        "moduleHref": "#curriculum-section",
        "image": {
          "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-075.webp",
          "card": "/public/assets/nova-images/desktop/unit-02/IMG-075.webp",
          "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-075.webp",
          "width": 1600,
          "height": 900,
          "mobileWidth": 960,
          "mobileHeight": 540,
          "alt": "Branded executive slide presentation and clean business document templates"
        }
      }
    ]
  }
};

const COURSE_SECTION_VISUALS = {
  "graphic-design-pro": {
    "overview": [
      {
        "id": "IMG-050",
        "tag": "OUTCOME SPECTRUM",
        "title": "From Print Books to Interfaces & Brand Mockups",
        "desc": "See how brand guidelines translate consistently across editorial print, mobile UI screens, and 3D presentation mockups.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/IMG-050.webp",
        "card": "/public/assets/nova-images/desktop/IMG-050.webp",
        "mobile": "/public/assets/nova-images/mobile/IMG-050.webp",
        "width": 1200,
        "height": 750,
        "mobileWidth": 800,
        "mobileHeight": 600,
        "alt": "Editorial book spread paired with responsive phone UI and architectural showcase model"
      }
    ],
    "buildOutcomes": [
      {
        "id": "IMG-051-u1",
        "tag": "BUILD TARGET 01",
        "title": "Commercial Brand Guide & Packaging System",
        "desc": "Structured logo rules, packaging dielines, and surface print collateral built from brief to press-ready proof.",
        "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-051.webp",
        "card": "/public/assets/nova-images/desktop/unit-01/IMG-051.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-051.webp",
        "width": 1600,
        "height": 1000,
        "mobileWidth": 900,
        "mobileHeight": 675,
        "alt": "Packaging dieline box and coordinated brand identity booklet preview"
      },
      {
        "id": "IMG-051-u3",
        "tag": "BUILD TARGET 02",
        "title": "Digital Campaign & Studio Component Boards",
        "desc": "Modular screen components paired cleanly with consistent palette tokens and visual hierarchy.",
        "desktop": "/public/assets/nova-images/desktop/unit-03/IMG-051.webp",
        "card": "/public/assets/nova-images/desktop/unit-03/IMG-051.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-03/IMG-051.webp",
        "width": 1600,
        "height": 1000,
        "mobileWidth": 900,
        "mobileHeight": 675,
        "alt": "Dark-navy UI design layout and studio presentation components preview"
      }
    ],
    "tools": [
      {
        "id": "IMG-054",
        "tag": "TOOLCHAIN INTERFACE",
        "title": "Precision Vector Bezier Paths & Layered Asset Organization",
        "desc": "Hands-on mastery of pen-tool curvature, artboard grids, swatch libraries, and non-destructive editing panels.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/IMG-054.webp",
        "card": "/public/assets/nova-images/desktop/IMG-054.webp",
        "mobile": "/public/assets/nova-images/mobile/IMG-054.webp",
        "width": 1200,
        "height": 800,
        "mobileWidth": 900,
        "mobileHeight": 600,
        "alt": "Vector graphic editor showing pen tool bezier paths, asset folders, drawing tablet, and sketchpad"
      }
    ],
    "projects": [
      {
        "id": "IMG-053-u1",
        "tag": "FEATURED CASE STUDY",
        "title": "End-to-End Identity Suite Across Media",
        "desc": "Flagship visual case study unifying brand mark rules, packaging surfaces, print spreads, and responsive web mockups.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-053.webp",
        "card": "/public/assets/nova-images/desktop/unit-01/IMG-053.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-053.webp",
        "width": 1600,
        "height": 1000,
        "mobileWidth": 900,
        "mobileHeight": 675,
        "alt": "Mountain brand identity deliverable unifying print guide, packaging, and web layout"
      },
      {
        "id": "IMG-053-u2",
        "tag": "PROCESS FRAME 01",
        "title": "Geometric Construction Grid & Vector Editing",
        "desc": "Modular 8x/4x grid construction and anchor optimization turning rough pencil sketches into scalable vector marks.",
        "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-053.webp",
        "card": "/public/assets/nova-images/desktop/unit-02/IMG-053.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-053.webp",
        "width": 1600,
        "height": 1000,
        "mobileWidth": 900,
        "mobileHeight": 675,
        "alt": "Geometric circular grid construction diagram and vector node editing screen"
      },
      {
        "id": "IMG-053-u3",
        "tag": "PROCESS FRAME 02",
        "title": "Editorial Print & Multi-Device Mockup",
        "desc": "Adapting primary brand typography across travel editorial covers, digital tablet websites, and physical leather collateral.",
        "desktop": "/public/assets/nova-images/desktop/unit-03/IMG-053.webp",
        "card": "/public/assets/nova-images/desktop/unit-03/IMG-053.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-03/IMG-053.webp",
        "width": 1600,
        "height": 1000,
        "mobileWidth": 900,
        "mobileHeight": 675,
        "alt": "Travel print editorial magazine paired with responsive tablet UI and custom collateral"
      }
    ]
  },
  "uiux-design-pro": {
    "buildOutcomes": [
      {
        "id": "IMG-051-u2",
        "tag": "MOBILE PRODUCT UI TARGET",
        "title": "Interactive Mobile Product Screens & Micro-States",
        "desc": "Build clean dashboard telemetry, card states, and thumb-friendly mobile navigation in Figma.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-051.webp",
        "card": "/public/assets/nova-images/desktop/unit-02/IMG-051.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-051.webp",
        "width": 1600,
        "height": 1000,
        "mobileWidth": 900,
        "mobileHeight": 675,
        "alt": "Mobile fitness application interface screens displaying charts, typography, and component balance"
      }
    ]
  },
  "ai-jewellery-design-cad-pro": {
    "curriculum": [
      {
        "id": "IMG-JEWELLERY-LAB-01",
        "tag": "STONE SETTING & METAL FINISH LAB PREVIEW",
        "title": "Stone Setting & Metal Finish Lab Preview",
        "desc": "Compare prong, bezel and pavé settings on the same centre stone in yellow gold, rose gold and platinum finishes.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/unit-01/ai-jewellery-setting-finish-lab.webp",
        "card": "/public/assets/nova-images/desktop/unit-01/ai-jewellery-setting-finish-lab.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-01/ai-jewellery-setting-finish-lab.webp",
        "width": 1600,
        "height": 900,
        "mobileWidth": 960,
        "mobileHeight": 540,
        "alt": "Three versions of one ring showing prong, bezel and pavé settings in yellow gold, rose gold and platinum"
      }
    ]
  },
  "3d-viz-pro": {
    "curriculum": [
      {
        "id": "IMG-052-u1",
        "tag": "SHADER & MATERIAL LAB PREVIEW",
        "title": "Physically-Based Surface Look-Dev Across Material Classes",
        "desc": "Study specular response, anisotropic reflections, wood grain bump maps, and transmission shaders systematically in studio HDRI light.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/unit-01/IMG-052.webp",
        "card": "/public/assets/nova-images/desktop/unit-01/IMG-052.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-01/IMG-052.webp",
        "width": 1600,
        "height": 900,
        "mobileWidth": 960,
        "mobileHeight": 540,
        "alt": "Array of 3D physically-based material spheres demonstrating metallic, wood, glass, fabric, and stone shaders"
      }
    ]
  },
  "nocode-web-pro": {
    "curriculum": [
      {
        "id": "IMG-052-u2",
        "tag": "VISUAL BUILDER LAB PREVIEW",
        "title": "Component Tree, Spacing Controls & Live Responsive Canvas",
        "desc": "Master navigator hierarchy, style panels, flex/grid alignment, and cross-breakpoint previews without manual CSS boilerplate.",
        "wide": true,
        "desktop": "/public/assets/nova-images/desktop/unit-02/IMG-052.webp",
        "card": "/public/assets/nova-images/desktop/unit-02/IMG-052.webp",
        "mobile": "/public/assets/nova-images/mobile/unit-02/IMG-052.webp",
        "width": 1600,
        "height": 900,
        "mobileWidth": 960,
        "mobileHeight": 540,
        "alt": "Visual website builder interface showing component tree navigator, live canvas, and style inspector"
      }
    ]
  }
};

function renderSectionVisualStripHtml(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return '<div class="course-section-visual-strip"><div class="course-section-visual-grid">' +
    items.map(function(item) {
      return '<figure class="course-section-visual-card' + (item.wide ? ' featured-wide' : '') + '">' +
        '<picture>' +
          '<source media="(min-width: 768px)" srcset="' + item.desktop + '" type="image/webp" width="' + item.width + '" height="' + item.height + '" />' +
          '<img src="' + item.mobile + '" alt="' + escapeHTML(item.alt) + '" width="' + (item.mobileWidth || item.width) + '" height="' + (item.mobileHeight || item.height) + '" loading="lazy" decoding="async" />' +
        '</picture>' +
        '<figcaption class="course-section-visual-caption">' +
          '<span class="course-section-visual-tag">' + escapeHTML(item.tag || 'PREVIEW') + '</span>' +
          '<h4>' + escapeHTML(item.title || '') + '</h4>' +
          '<p>' + escapeHTML(item.desc || '') + '</p>' +
        '</figcaption>' +
      '</figure>';
    }).join('') +
  '</div></div>';
}

function renderCourseSectionVisuals(baseCourse) {
  const courseId = baseCourse && baseCourse.id ? baseCourse.id : '';
  const cfg = COURSE_SECTION_VISUALS[courseId];
  if (!cfg) return;

  const appendStrip = function(sectionId, containerId, items, showSection) {
    if (!items || !items.length) return;
    const sectionEl = document.getElementById(sectionId);
    const target = document.getElementById(containerId);
    if (!sectionEl || !target) return;
    if (sectionEl.querySelector('.course-section-visual-strip')) return;
    if (showSection) sectionEl.style.display = 'block';
    target.insertAdjacentHTML('beforeend', renderSectionVisualStripHtml(items));
  };

  appendStrip('overview-section', 'overview-section', cfg.overview, false);
  appendStrip('build-outcomes-section', 'build-outcomes-container', cfg.buildOutcomes, true);
  appendStrip('curriculum-section', 'curriculum-section', cfg.curriculum, false);
  appendStrip('tools-section', 'tools-section', cfg.tools, false);
  appendStrip('projects-section', 'projects-section', cfg.projects, false);
}

function renderCourseProjectShowcase(baseCourse, data) {
  const showcaseSection = document.getElementById('project-showcase-section');
  const showcaseContainer = document.getElementById('project-showcase-container');
  if (!showcaseSection || !showcaseContainer) return;

  const courseId = (baseCourse && baseCourse.id) ? baseCourse.id : (data && data.course_id ? data.course_id : '');
  const registryEntry = COURSE_PROJECT_REGISTRY[courseId];

  // STRICT ZERO-REGRESSION GATE: Only display if an approved published entry exists!
  if (!registryEntry || !Array.isArray(registryEntry.projects) || registryEntry.projects.length === 0) {
    showcaseSection.style.display = 'none';
    showcaseContainer.innerHTML = '';
    return;
  }

  showcaseSection.style.display = 'block';

  // Update section title/subtitle if customized
  const tagEl = document.getElementById('showcase-tag');
  const titleEl = showcaseSection.querySelector('.section-title');
  const subtitleEl = document.getElementById('showcase-subtitle');
  if (tagEl && registryEntry.sectionTag) tagEl.textContent = registryEntry.sectionTag;
  if (titleEl && registryEntry.sectionTitle) titleEl.innerHTML = registryEntry.sectionTitle;
  if (subtitleEl && registryEntry.sectionSubtitle) subtitleEl.textContent = registryEntry.sectionSubtitle;

  const featured = registryEntry.projects.find(p => p.role === 'featured') || registryEntry.projects[0];
  const supporting = registryEntry.projects.filter(p => p !== featured);

  let html = '<div class="project-showcase-grid">';

  // 1. Featured Project Card
  if (featured) {
    html += `
      <div class="project-evidence-card project-card-featured" id="card-${featured.id}">
        <div class="project-img-wrap${featured.faceSafe ? ' face-safe' : ''}" onclick="openProjectLightbox('${featured.id}')" tabindex="0" role="button" aria-label="Inspect ${escapeHTML(featured.title)} Preview" onkeydown="if(event.key==='Enter'||event.key===' ')openProjectLightbox('${featured.id}')">
          <picture>
            <source media="(min-width: 1024px)" srcset="${featured.image.desktop}" />
            <source media="(min-width: 641px)" srcset="${featured.image.card}" />
            <img src="${featured.image.mobile}" alt="${escapeHTML(featured.image.alt)}" width="${featured.image.width}" height="${featured.image.height}" loading="lazy" decoding="async" />
          </picture>
          <span class="project-badge"><span class="project-badge-dot" aria-hidden="true"></span> ${escapeHTML(featured.badge)}</span>
          <button type="button" class="project-inspect-btn" onclick="event.stopPropagation(); openProjectLightbox('${featured.id}')" aria-label="Inspect full preview for ${escapeHTML(featured.title)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
            Inspect Preview
          </button>
        </div>
        <div class="project-content">
          <div>
            <div class="project-category">${escapeHTML(featured.category)}</div>
            <h3 class="project-title">${escapeHTML(featured.title)}</h3>
            <p class="project-desc">${escapeHTML(featured.description)}</p>
            <div class="project-skills-list" aria-label="Skills demonstrated">
              ${featured.skills.map(s => `<span class="project-skill-tag">${escapeHTML(s)}</span>`).join('')}
            </div>
          </div>
          <div>
            <div class="project-tools-row">
              <span>🛠️ Tools Used:</span> <strong>${escapeHTML(featured.tools.join(', '))}</strong>
            </div>
            <a href="${featured.moduleHref || '#curriculum-section'}" class="project-module-link">
              📚 Curriculum Reference: ${escapeHTML(featured.moduleRef)} →
            </a>
          </div>
        </div>
      </div>
    `;
  }

  // 2. Supporting Projects Subgrid
  if (supporting.length > 0) {
    html += supporting.length === 1 ? '<div class="project-subgrid single-item">' : '<div class="project-subgrid">';
    supporting.forEach(proj => {
      html += `
        <div class="project-evidence-card" id="card-${proj.id}">
          <div class="project-img-wrap${proj.faceSafe ? ' face-safe' : ''}" onclick="openProjectLightbox('${proj.id}')" tabindex="0" role="button" aria-label="Inspect ${escapeHTML(proj.title)} Preview" onkeydown="if(event.key==='Enter'||event.key===' ')openProjectLightbox('${proj.id}')">
            <picture>
              <source media="(min-width: 1024px)" srcset="${proj.image.desktop}" />
              <source media="(min-width: 641px)" srcset="${proj.image.card}" />
              <img src="${proj.image.mobile}" alt="${escapeHTML(proj.image.alt)}" width="${proj.image.width}" height="${proj.image.height}" loading="lazy" decoding="async" />
            </picture>
            <span class="project-badge"><span class="project-badge-dot" aria-hidden="true"></span> ${escapeHTML(proj.badge)}</span>
            <button type="button" class="project-inspect-btn" onclick="event.stopPropagation(); openProjectLightbox('${proj.id}')" aria-label="Inspect full preview for ${escapeHTML(proj.title)}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
              Inspect Preview
            </button>
          </div>
          <div class="project-content">
            <div>
              <div class="project-category">${escapeHTML(proj.category)}</div>
              <h3 class="project-title">${escapeHTML(proj.title)}</h3>
              <p class="project-desc">${escapeHTML(proj.description)}</p>
              <div class="project-skills-list" aria-label="Skills demonstrated">
                ${proj.skills.map(s => `<span class="project-skill-tag">${escapeHTML(s)}</span>`).join('')}
              </div>
            </div>
            <div>
              <div class="project-tools-row">
                <span>🛠️ Tools Used:</span> <strong>${escapeHTML(proj.tools.join(', '))}</strong>
              </div>
              <a href="${proj.moduleHref || '#curriculum-section'}" class="project-module-link">
                📚 Curriculum Reference: ${escapeHTML(proj.moduleRef)} →
              </a>
            </div>
          </div>
        </div>
      `;
    });
    html += '</div>';
  }

  // 3. Showcase Conversion Banner
  html += `
    <div class="project-showcase-cta">
      <div class="project-showcase-cta-text">
        <h3>${escapeHTML(registryEntry.ctaHeading || 'Ready to Build Commercial Portfolio Projects Like This?')}</h3>
        <p>${escapeHTML(registryEntry.ctaSubtitle || 'Experience our hands-on studio approach with personal mentor feedback before enrolling.')}</p>
      </div>
      <div class="project-showcase-cta-actions">
        <button type="button" class="btn-showcase-demo" onclick="if(typeof openDemoModal==='function'){const c=(typeof currentCourse!=='undefined'&&currentCourse)?currentCourse:(typeof course!=='undefined'?course:null);if(c)openDemoModal({courseId:c.id,courseName:c.name,academyName:c.academy,academyId:c.academyId,sourceCta:'showcase_banner'});else openDemoModal({sourceCta:'showcase_banner'});}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><path d="m9 16 2 2 4-4"></path></svg>
          <span>Book 2 Days Free Demo</span>
        </button>
        <button type="button" class="btn-showcase-enroll" onclick="if(typeof openEnrollmentModal==='function'){const c=(typeof currentCourse!=='undefined'&&currentCourse)?currentCourse:(typeof course!=='undefined'?course:null);if(c)openEnrollmentModal(c.name,c.academy,c.duration,'₹'+(c.price?c.price.toLocaleString('en-IN'):''),c.id);else openEnrollmentModal();}">
          Enroll Now →
        </button>
      </div>
    </div>
  `;

  html += '</div>';
  showcaseContainer.innerHTML = html;
}

// Lightbox Modal Handlers
window.openProjectLightbox = function(projectId) {
  let found = null;
  for (const cId in COURSE_PROJECT_REGISTRY) {
    const list = COURSE_PROJECT_REGISTRY[cId].projects || [];
    const item = list.find(p => p.id === projectId);
    if (item) { found = item; break; }
  }
  if (!found) return;

  const modal = document.getElementById('project-lightbox-modal');
  const imgEl = document.getElementById('project-lightbox-img');
  const infoEl = document.getElementById('project-lightbox-info');
  if (!modal || !imgEl || !infoEl) return;

  imgEl.src = found.image.desktop || found.image.card;
  imgEl.alt = found.image.alt || found.title;

  infoEl.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:8px; flex-wrap:wrap;">
      <span class="project-category" style="margin:0;">${escapeHTML(found.category)}</span>
      <span class="project-badge" style="position:static; display:inline-flex;"><span class="project-badge-dot" aria-hidden="true"></span> ${escapeHTML(found.badge)}</span>
    </div>
    <h3 class="project-title" style="margin-bottom:8px;">${escapeHTML(found.title)}</h3>
    <p class="project-desc" style="margin-bottom:14px;">${escapeHTML(found.description)}</p>
    <div class="project-skills-list" style="margin-bottom:14px;">
      ${found.skills.map(s => `<span class="project-skill-tag">${escapeHTML(s)}</span>`).join('')}
    </div>
    <div class="project-tools-row" style="margin-top:0; padding-top:10px;">
      <span>🛠️ Tools Used:</span> <strong>${escapeHTML(found.tools.join(', '))}</strong>
    </div>
  `;

  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  // GA4 Event
  if (typeof gtag === 'function') {
    gtag('event', 'project_preview_zoom', {
      project_id: found.id,
      project_title: found.title,
      course_id: (typeof currentCourse !== 'undefined' && currentCourse ? currentCourse.id : '')
    });
  }
};

window.closeProjectLightbox = function() {
  const modal = document.getElementById('project-lightbox-modal');
  if (!modal) return;
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
};

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      window.closeProjectLightbox();
    }
  });

  document.addEventListener('click', function(e) {
    const modal = document.getElementById('project-lightbox-modal');
    if (modal && modal.classList.contains('active')) {
      if (e.target === modal || e.target.id === 'project-lightbox-close') {
        window.closeProjectLightbox();
      }
    }
  });
}


function renderClientCostTransparency(baseCourse, detailData) {
  const container = document.getElementById('cost-transparency-container');
  const banner = document.getElementById('financing-policy-banner');
  if (!container && !banner) return;

  const isCustomCostTransparency = Boolean((detailData && detailData.cost_transparency_custom) || baseCourse.id === 'ai-jewellery-design-cad-pro');

  const duration = baseCourse.duration || (detailData && detailData.duration) || '3 Months';
  const durationMonths = baseCourse.durationMonths || (parseInt(baseCourse.duration, 10) || 1);
  const durLower = duration.toLowerCase();
  const isTier1 = durLower.includes('week') || durationMonths <= 1.5;
  const isTier3 = durationMonths >= 5;
  const tier = isTier1 ? 'tier1' : (isTier3 ? 'tier3' : 'tier2');

  const guidedHours = baseCourse.learningHours || (detailData && (detailData.guidedHours || detailData.learning_hours)) || 64;
  const launchFee = baseCourse.price || 9900;

  const ht = (detailData && detailData.hands_on_tech) || {};
  const allTools = [
    ...(ht.core_tools || []),
    ...(ht.supporting_tools || []),
    ...(baseCourse.tools || [])
  ];

  const toolNames = allTools.map(t => typeof t === 'string' ? t : (t.tool || t.name)).filter(Boolean);
  const uniqueTools = Array.from(new Set(toolNames)).slice(0, 6);

  let p2ToolsHtml = '';
  if (uniqueTools.length > 0) {
    p2ToolsHtml = uniqueTools.map(t => `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-free">✓</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">${escapeHTML(t)}</span>
          <span class="cost-tool-badge badge-confirm">Access &amp; cost: confirm before enrolment</span>
        </div>
      </li>
    `).join('');
  } else {
    p2ToolsHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-free">✓</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Standard Industry Tools</span>
          <span class="cost-tool-badge badge-confirm">Access &amp; cost: confirm before enrolment</span>
        </div>
      </li>
    `;
  }

  const courseStr = (baseCourse.name + ' ' + (baseCourse.academy || '')).toLowerCase();
  const isDesignOrVideo = /design|video|motion|3d|graphics|animation|editing|vfx/.test(courseStr);
  const isAIOrTech = /ai|artificial|developer|stack|python|coding|software|prompt|automation/.test(courseStr);
  const isMarketing = /marketing|seo|ads|growth|social/.test(courseStr);

  let p3OptionalHtml = '';
  if (isDesignOrVideo) {
    p3OptionalHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-opt">◈</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Commercial Design Licenses</span>
          <span class="cost-subtext">Optional. Ask which tools this course uses and whether a trial, a subscription or a free alternative applies.</span>
        </div>
      </li>
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-opt">◈</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Stock Media Subscriptions</span>
          <span class="cost-subtext">Optional. Unsplash, Pexels &amp; free classroom media libraries provided.</span>
        </div>
      </li>
    `;
  } else if (isAIOrTech) {
    p3OptionalHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-opt">◈</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Cursor Pro / Copilot Pro</span>
          <span class="cost-subtext">Optional. Free VS Code and free API or student tiers are used in class.</span>
        </div>
      </li>
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-opt">◈</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">ChatGPT Plus / Claude Pro</span>
          <span class="cost-subtext">Optional ($20/mo). Free web tiers &amp; Google AI Studio are used in class.</span>
        </div>
      </li>
    `;
  } else if (isMarketing) {
    p3OptionalHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-opt">◈</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">SEMrush / Ahrefs Paid Plans</span>
          <span class="cost-subtext">Optional. Google Search Console &amp; free keyword tools are used for assignments.</span>
        </div>
      </li>
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-opt">◈</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Canva Pro / Paid Templates</span>
          <span class="cost-subtext">Optional. Canva Free plan &amp; free asset libraries are used in class.</span>
        </div>
      </li>
    `;
  } else {
    p3OptionalHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-opt">◈</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Paid SaaS Tool Tiers</span>
          <span class="cost-subtext">Optional. Assignments are designed around free or educational plans where these exist.</span>
        </div>
      </li>
    `;
  }

  let p4ExternalHtml = '';
  if (isAIOrTech) {
    p4ExternalHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-ext">⚙</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Cloud API Credits</span>
          <span class="cost-subtext">₹0 using Google AI Studio &amp; local Ollama. Optional commercial API spend: ₹200–₹500.</span>
        </div>
      </li>
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-ext">⚙</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Cloud Hosting &amp; Staging</span>
          <span class="cost-subtext">₹0 via Vercel / Netlify / Render free tiers. Custom domain (~₹800/yr) is optional.</span>
        </div>
      </li>
    `;
  } else if (isMarketing) {
    p4ExternalHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-ext">⚙</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Live Ad Spend Budget</span>
          <span class="cost-subtext">₹0 mandatory. All ad setups are practiced in mock environments / sandbox ad accounts.</span>
        </div>
      </li>
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-ext">⚙</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">Domain &amp; Web Staging</span>
          <span class="cost-subtext">₹0 via free staging environments (LocalWP / free subdomains).</span>
        </div>
      </li>
    `;
  } else {
    p4ExternalHtml = `
      <li class="cost-pillar-item">
        <span class="cost-item-bullet bullet-ext">⚙</span>
        <div class="cost-item-text">
          <span class="cost-tool-name">External Infrastructure Costs</span>
          <span class="cost-subtext">₹0. No external hosting, domain or third-party API spend required.</span>
        </div>
      </li>
    `;
  }

  let financingBadge = '';
  let financingTitle = '';
  let financingDesc = '';

  if (tier === 'tier1') {
    financingBadge = 'Single-Payment Enrollment';
    financingTitle = 'Transparent Payment Policy: Intensive Certification Course';
    financingDesc = `As an intensive short-format course (${duration}), tuition is payable as a one-time enrollment fee of ₹${launchFee.toLocaleString('en-IN')}. The final payable amount, including any applicable taxes, will be clearly displayed before payment. Confirm the final payable amount and applicable terms before enrolment.`;
  } else if (tier === 'tier2') {
    financingBadge = 'Payment options: ask admissions';
    financingTitle = 'Payment options for this programme';
    financingDesc = `For this ${duration} program (current course fee ₹${launchFee.toLocaleString('en-IN')}), instalment options may be available. The admissions team confirms the available options, any applicable terms and the final payable amount before enrolment. The final payable amount, including any applicable taxes, will be clearly displayed before payment.`;
  } else {
    financingBadge = 'Payment options: ask admissions';
    financingTitle = 'Payment options for this programme';
    financingDesc = `For this ${duration} programme (current course fee ₹${launchFee.toLocaleString('en-IN')}), instalment options may be available. The admissions team confirms the available options, any applicable terms and the final payable amount before enrolment. The final payable amount, including any applicable taxes, will be clearly displayed before payment.`;
  }

  if (container && isCustomCostTransparency) {
    const origFeeNum = baseCourse.originalPrice || (detailData && detailData.original_price) || 49900;
    container.innerHTML = `
      <div class="cost-pillar-card pillar-tuition">
        <div class="cost-pillar-header">
          <div class="pillar-number">1</div>
          <h3 class="pillar-title">Included in Tuition</h3>
          <p class="pillar-desc">Covered by your program fee</p>
        </div>
        <div class="pillar-fee-box">
          <div class="fee-row fee-main">
            <span class="fee-label">Program Fee (10% OFF):</span>
            <span class="fee-val">₹${launchFee.toLocaleString('en-IN')} <small style="text-decoration:line-through;opacity:0.65;">₹${origFeeNum.toLocaleString('en-IN')}</small></span>
          </div>
          <div class="fee-row fee-tax">
            <span class="fee-label">Taxes:</span>
            <span class="fee-val">Disclosed before payment</span>
          </div>
        </div>
        <ul class="cost-pillar-list">
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">${guidedHours} hours of live online instruction across 36 modules (144 lessons)</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">Reviews on 108 module practical tasks, 3 integrated industry projects &amp; final portfolio</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">Nova Skills Certificate of Completion with online QR verification</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">Recorded session archive, project briefs &amp; portfolio presentation guidance</div>
          </li>
        </ul>
        <div class="pillar-footer text-emerald">
          <span class="footer-icon">✓</span> Valid GST invoice with Input Tax Credit (ITC) provided
        </div>
      </div>

      <div class="cost-pillar-card pillar-free">
        <div class="cost-pillar-header">
          <div class="pillar-number pillar-number-emerald">2</div>
          <h3 class="pillar-title">Workstation &amp; Tool Readiness</h3>
          <p class="pillar-desc">Confirm computer &amp; software requirements before joining</p>
        </div>
        <ul class="cost-pillar-list">
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">•</span>
            <div class="cost-item-text"><span class="cost-tool-name">Core Jewellery &amp; Design Suite</span> — CorelDRAW, Adobe Photoshop, Rhino 3D, Grasshopper &amp; MatrixGold</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">•</span>
            <div class="cost-item-text"><span class="cost-tool-name">Windows System Requirement</span> — Windows computer capable of running Rhino 3D and MatrixGold (ask counsellor for current spec)</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">•</span>
            <div class="cost-item-text"><span class="cost-tool-name">Research &amp; Supporting Workflows</span> — Canva, Pinterest, Google Sheets &amp; free-tier AI concept research tools</div>
          </li>
        </ul>
        <div class="pillar-guarantee-box">
          <strong>Admissions Guidance:</strong> Speak with our admissions counsellor on <a href="/contact/">/contact/</a> or test compatibility during your 2-day free demo before enrolling.
        </div>
      </div>
    `;
  } else if (container) {
    container.innerHTML = `
      <!-- Pillar 1: Included in Tuition -->
      <div class="cost-pillar-card pillar-tuition">
        <div class="cost-pillar-header">
          <div class="pillar-number">1</div>
          <h3 class="pillar-title">Included in Tuition</h3>
          <p class="pillar-desc">100% covered by your course fee</p>
        </div>
        <div class="pillar-fee-box">
          <div class="fee-row fee-main">
            <span class="fee-label">Current course fee:</span>
            <span class="fee-val">₹${launchFee.toLocaleString('en-IN')}</span>
          </div>
          <div class="fee-row fee-tax">
            <span class="fee-label">Taxes:</span>
            <span class="fee-val">Disclosed before payment</span>
          </div>
        </div>
        <ul class="cost-pillar-list">
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">${guidedHours} guided training hours of live mentor instruction</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">Individual portfolio reviews, code evaluations &amp; capstone grading</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">Official Nova Skills Certificate of Completion with secure QR verification</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">Course templates, slides &amp; study materials</div>
          </li>
          <li class="cost-pillar-item">
            <span class="cost-item-bullet bullet-included">✓</span>
            <div class="cost-item-text">1-on-1 career counselling, portfolio guidance &amp; mock interviews</div>
          </li>
        </ul>
        <div class="pillar-footer text-emerald">
          <span class="footer-icon">✓</span> Valid GST invoice with Input Tax Credit (ITC) provided
        </div>
      </div>

      <!-- Pillar 2: Free Tools & Accounts -->
      <div class="cost-pillar-card pillar-free">
        <div class="pillar-tag-top">Tools &amp; Accounts</div>
        <div class="cost-pillar-header">
          <div class="pillar-number pillar-number-emerald">2</div>
          <h3 class="pillar-title">Free Tools &amp; Accounts</h3>
          <p class="pillar-desc">Which tools need a paid plan is confirmed before enrolment</p>
        </div>
        <ul class="cost-pillar-list">
          ${p2ToolsHtml}
        </ul>
        <div class="pillar-guarantee-box">
          <strong>Tool access:</strong> Assignments use free tiers, trials, open-source software or educational accounts wherever these exist. Some professional tools may need a paid subscription or a trial. Ask the admissions team what you will need before enrolling.
        </div>
      </div>

      <!-- Pillar 3: Optional Premium Services -->
      <div class="cost-pillar-card pillar-optional">
        <div class="cost-pillar-header">
          <div class="pillar-number pillar-number-purple">3</div>
          <h3 class="pillar-title">Optional Premium Upgrades</h3>
          <p class="pillar-desc">Explored in class · Never mandatory to graduate</p>
        </div>
        <ul class="cost-pillar-list">
          ${p3OptionalHtml}
        </ul>
        <div class="pillar-footer text-purple">
          <span class="footer-icon">◈</span> Alternatives are discussed in class where they exist
        </div>
      </div>

      <!-- Pillar 4: External / API Expenses -->
      <div class="cost-pillar-card pillar-external">
        <div class="cost-pillar-header">
          <div class="pillar-number pillar-number-amber">4</div>
          <h3 class="pillar-title">External / Usage Costs</h3>
          <p class="pillar-desc">Applicable only if student deploys live commercial apps</p>
        </div>
        <ul class="cost-pillar-list">
          ${p4ExternalHtml}
        </ul>
        <div class="pillar-footer text-amber">
          <span class="footer-icon">⚙</span> Free sandbox tiers are used for coursework wherever available
        </div>
      </div>
    `;
  }

  if (banner) {
    banner.innerHTML = `
      <div class="financing-banner-content">
        <div class="financing-badge">${financingBadge}</div>
        <h4 class="financing-banner-title">${financingTitle}</h4>
        <p class="financing-banner-desc">${financingDesc}</p>
      </div>
      <div class="financing-banner-cta">
        <a href="/contact/" class="btn btn-secondary btn-sm">Speak with Admissions</a>
      </div>
    `;
  }
}

function renderEnrichedCourseDetail(baseCourse, data) {
  const courseType = (data.course_type || baseCourse.courseType || '').toUpperCase();
  const isMaster = courseType === 'MASTER';
  const isProOrSpec = courseType === 'PROFESSIONAL' || courseType === 'SPECIALIZATION' || courseType === 'REPOSITION' || courseType === 'MERGE';
  const isTemplateA = courseType === 'MICRO' || courseType === 'MODULE';

  // --- Advisory Banner (Merge / Retire) ---
  const advisoryContainer = document.getElementById('course-advisory-container');
  if (advisoryContainer) {
    if (courseType === 'MERGE') {
      const parentId = data.next_learning_path?.recommended_next?.match(/id=([a-z0-9-]+)/)?.[1] || 'dm-mastery';
      advisoryContainer.innerHTML = `
        <div class="course-advisory-banner">
          <span class="advisory-icon">🔄</span>
          <div class="advisory-content">
            <h4>Curriculum Integration Pathway Notice</h4>
            <p>
              This program is an integrated specialization module. If you are seeking complete career mastery,
              this entire curriculum is also included in our flagship career track:
              <a href="/course-detail.html?id=${parentId}" class="advisory-link">Explore Parent Career Program →</a>
            </p>
          </div>
        </div>
      `;
    } else if (courseType === 'RETIRE') {
      advisoryContainer.innerHTML = `
        <div class="course-advisory-banner retire">
          <span class="advisory-icon">⚠️</span>
          <div class="advisory-content">
            <h4>Modernization & Successor Notice</h4>
            <p>
              This curriculum is scheduled for modernization to reflect 2026/27 workplace standards.
              We recommend reviewing our modernized flagship alternatives for maximum job market impact.
            </p>
          </div>
        </div>
      `;
    } else {
      advisoryContainer.innerHTML = '';
    }
  }

  // --- Overview & Positioning ---
  const overviewEl = document.getElementById('overview-content');
  if (overviewEl && data.overview) {
    const overviewProjLabel = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getCourseProjectLabel === 'function')
      ? window.NovaCourseData.getCourseProjectLabel(baseCourse)
      : `${data.what_you_will_build ? data.what_you_will_build.length : (baseCourse.liveProjects || 2)} Portfolio Projects`;
    const answerHtml = data.overview.answer_summary
      ? `<p style="font-size:1.0625rem; font-weight:600; color:var(--navy); background:rgba(5,153,168,0.06); border-left:4px solid var(--teal); padding:14px 18px; border-radius:0 10px 10px 0; margin-bottom:20px; line-height:1.65;">${escapeHTML(data.overview.answer_summary)}</p>`
      : '';
    if (Array.isArray(data.overview.paragraphs) && data.overview.paragraphs.length > 0) {
      overviewEl.innerHTML = answerHtml + data.overview.paragraphs.map((p, idx) =>
        `<p style="${idx === data.overview.paragraphs.length - 1 ? 'margin-bottom:0;' : 'margin-bottom:16px;'}">${escapeHTML(p)}</p>`
      ).join('');
    } else {
      overviewEl.innerHTML = `
        ${answerHtml}
        <p style="font-size:1.15rem; font-weight:700; color:var(--navy); margin-bottom:14px; line-height:1.5;">
          ${escapeHTML(data.overview.positioning || '')}
        </p>
        <p style="margin-bottom:16px;">${escapeHTML(data.overview.short_description || '')}</p>
        <p style="margin-bottom:0;">
          Designed and delivered by senior practitioners, this curriculum delivers deep practical execution through
          <strong>${escapeHTML(overviewProjLabel)}</strong>, live interactive labs,
          code/design critiques, and commercial delivery standards.
        </p>
      `;
    }
  }

  // --- Why Learn This Now (Templates B & C) ---
  const whyNowContainer = document.getElementById('why-now-container');
  if (whyNowContainer) {
    if ((isMaster || isProOrSpec) && data.why_now) {
      whyNowContainer.style.display = 'block';
      whyNowContainer.innerHTML = `
        <div class="why-now-card">
          <div class="why-now-header">
            <span>⚡</span>
            <span>Why Learn This Now?</span>
            <span class="why-now-badge">2026/27 Industry Shift</span>
          </div>
          <p class="why-now-text">${escapeHTML(data.why_now.industry_shift || '')}</p>
          ${(data.why_now.ai_impact || data.why_now.business_demand) ? `<p class="why-now-text" style="margin-top:10px; margin-bottom:0;">${escapeHTML(data.why_now.ai_impact || data.why_now.business_demand)}</p>` : ''}
        </div>
      `;
    } else {
      whyNowContainer.style.display = 'none';
    }
  }

  // --- What You Will Be Able to Build (Outcome Cards) ---
  const buildSection = document.getElementById('build-outcomes-section');
  const buildContainer = document.getElementById('build-outcomes-container');
  if (buildSection && buildContainer) {
    if (data.what_you_will_be_able_to_build && Array.isArray(data.what_you_will_be_able_to_build) && data.what_you_will_be_able_to_build.length > 0) {
      buildSection.style.display = 'block';
      buildContainer.innerHTML = `
        <div class="build-outcomes-grid">
          ${data.what_you_will_be_able_to_build.map(item => `
            <div class="build-outcome-card">
              <div class="build-outcome-header">
                <span class="build-outcome-icon">${item.icon || '🚀'}</span>
                <span class="build-outcome-tag">${escapeHTML(item.tag || 'BUILD')}</span>
              </div>
              <div class="build-outcome-title">${escapeHTML(item.title || '')}</div>
              <p class="build-outcome-desc">${escapeHTML(item.description || '')}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      buildSection.style.display = 'none';
    }
  }

  // --- Specialization Tracks & Interactive Path Selector ---
  const tracksSection = document.getElementById('specialization-tracks-section');
  const tracksContainer = document.getElementById('specialization-tracks-container');
  if (tracksSection && tracksContainer) {
    if (data.specialization_selector_config) {
      const cfg = data.specialization_selector_config;
      tracksSection.style.display = 'block';

      // Update Section Header for Specialization Selector
      const tagEl = tracksSection.querySelector('.section-tag');
      const titleEl = tracksSection.querySelector('.section-title');
      if (tagEl) tagEl.textContent = 'CAREER SPECIALIZATION';
      if (titleEl) titleEl.innerHTML = `${escapeHTML(cfg.heading || 'Choose Your Specialization')}`;

      function renderSelectorHTML() {
        const curPath = window.novaSelectedSpecialization;
        const pathTitleMap = {
          'agency-website': 'Path A: Agency Website Developer (20h)',
          'ecommerce-developer': 'Path B: E-commerce Developer (20h)',
          'ai-saas-developer': 'Path C: AI Web App & SaaS Developer (20h)'
        };

        tracksContainer.innerHTML = `
          <p style="font-size:1.0625rem; line-height:1.6; color:var(--text-secondary); margin-bottom:12px; max-width:860px;">
            ${escapeHTML(cfg.subheading || 'Complete the common full-stack curriculum, then specialize in one career-focused pathway.')}
          </p>
          <div style="background: rgba(5, 153, 168, 0.05); border: 1px solid rgba(5, 153, 168, 0.2); border-radius: var(--radius-md, 12px); padding: 12px 18px; margin-bottom: 24px; font-size: 0.9rem; color: var(--navy); line-height: 1.5;">
            <strong>Specialization Policy:</strong> 300 Hours Common Core + 20 Hours Selected Pathway = <strong>320 Total Guided Hours</strong>. Tuition is <strong>INR 64,900</strong> across all options. Exactly <strong>ONE</strong> specialization track is included per enrollment.
          </div>

          <div id="specialization-selection-alert" style="display:none; margin-bottom: 20px; padding: 12px 18px; border-radius: var(--radius-md, 12px); background: #fef2f2; border: 1px solid #f87171; color: #b91c1c; font-weight: 700; font-size: 0.95rem;">
            ⚠️ Please select one specialization to continue.
          </div>

          <div class="specialization-tracks-grid" role="radiogroup" aria-label="Choose Your Specialization">
            ${cfg.paths.map((p, idx) => {
              const isSelected = curPath === p.id;
              return `
                <div class="specialization-track-card specialization-selector-card ${isSelected ? 'selected-track' : ''}"
                     role="radio"
                     aria-checked="${isSelected ? 'true' : 'false'}"
                     tabindex="0"
                     data-path-id="${p.id}">

                  <div class="track-badge-row" style="display:flex; justify-content:space-between; align-items:center;">
                    <span class="track-pill">${escapeHTML(p.path_code)}</span>
                    <span class="track-focus-badge" style="background:${isSelected ? 'var(--teal)' : 'rgba(5, 153, 168, 0.15)'}; color:${isSelected ? '#ffffff' : 'var(--teal)'};">
                      ${escapeHTML(p.duration)}
                    </span>
                  </div>

                  <div class="track-title" style="margin-top:8px;">${escapeHTML(p.name)}</div>
                  <p class="track-focus-text">${escapeHTML(p.description || '')}</p>

                  <div style="margin-bottom:12px; font-size:0.86rem; color:var(--text-secondary);">
                    <strong style="color:var(--navy);">Career Direction:</strong> ${escapeHTML(p.suitable_career_direction)}
                  </div>

                  <div style="margin-bottom:12px;">
                    <div style="font-size:0.82rem; font-weight:700; color:var(--navy); margin-bottom:6px;">Primary Tools:</div>
                    <div class="track-roles-pills">
                      ${(p.primary_tools || []).map(t => `<span class="track-role-tag">${escapeHTML(t)}</span>`).join('')}
                    </div>
                  </div>

                  <div style="margin-bottom:14px; font-size:0.85rem; color:var(--text-secondary);">
                    <strong style="color:var(--navy);">Practical Project:</strong> ${escapeHTML(p.practical_project)}
                  </div>

                  <div style="margin-top:auto; padding-top:16px;">
                    <button type="button" class="btn ${isSelected ? 'btn-primary' : 'btn-outline'} btn-block select-path-btn" style="width:100%; font-weight:700;">
                      ${isSelected ? 'Selected Pathway ✓' : 'Select Pathway →'}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <!-- Bottom Selection Status & Action Bar -->
          <div id="selector-status-bar" style="margin-top: 24px; padding: 18px 24px; border-radius: var(--radius-lg, 16px); background: ${curPath ? 'rgba(5, 153, 168, 0.08)' : '#f8fafc'}; border: 1px solid ${curPath ? 'rgba(5, 153, 168, 0.3)' : '#e2e8f0'}; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 14px;">
            <div>
              <div style="font-size:0.82rem; text-transform:uppercase; letter-spacing:0.05em; font-weight:800; color:${curPath ? 'var(--teal)' : 'var(--text-secondary)'};">
                ${curPath ? 'ACTIVE SPECIALIZATION SELECTION' : 'SPECIALIZATION STATUS'}
              </div>
              <div style="font-size:1.05rem; font-weight:800; color:var(--navy); margin-top:2px;">
                ${curPath ? `${pathTitleMap[curPath]} (Total Program: 8 Months | 320h | ₹64,900)` : 'No pathway selected yet. Please select one of the 3 tracks above.'}
              </div>
            </div>
            <div style="display:flex; gap:10px; align-items:center;">
              ${curPath ? `
                <button type="button" class="btn btn-outline btn-sm" id="btn-change-path" style="font-weight:700;">
                  Change Path
                </button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-enroll-selected-path" style="font-weight:700;">
                  Enroll with This Path →
                </button>
              ` : `
                <span style="font-size:0.88rem; color:var(--text-secondary);">Click any pathway above to select</span>
              `}
            </div>
          </div>
        `;

        // Bind Card Selection Events
        tracksContainer.querySelectorAll('.specialization-selector-card').forEach(card => {
          const pathId = card.getAttribute('data-path-id');
          const onSelect = () => {
            selectPath(pathId);
          };
          card.onclick = (e) => {
            onSelect();
          };
          card.onkeydown = (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect();
            }
          };
        });

        // Bind Change Path & Enroll buttons
        document.getElementById('btn-change-path')?.addEventListener('click', (e) => {
          e.preventDefault();
          selectPath(null);
        });

        document.getElementById('btn-enroll-selected-path')?.addEventListener('click', (e) => {
          e.preventDefault();
          if (typeof openEnrollmentModal === 'function') {
            openEnrollmentModal(baseCourse.name, baseCourse.academy, {
              selectedPath: window.novaSelectedSpecialization,
              pathTitle: pathTitleMap[window.novaSelectedSpecialization] || '',
              courseId: baseCourse.id
            });
          }
        });
      }

      function selectPath(pathId) {
        window.novaSelectedSpecialization = pathId;
        const pathTitleMap = {
          'agency-website': 'Path A: Agency Website Developer (20h)',
          'ecommerce-developer': 'Path B: E-commerce Developer (20h)',
          'ai-saas-developer': 'Path C: AI Web App & SaaS Developer (20h)'
        };
        const title = pathTitleMap[pathId] || '';

        // Update WhatsApp Link
        updateWhatsAppCourseLink(baseCourse.name, title);

        // Update URL query parameter cleanly without reload (preserves single canonical SEO URL)
        try {
          const url = new URL(window.location.href);
          if (pathId) {
            url.searchParams.set('path', pathId);
          } else {
            url.searchParams.delete('path');
          }
          window.history.replaceState({}, '', url.toString());
        } catch (e) {}

        renderSelectorHTML();
        renderModule10();
      }

      renderSelectorHTML();
    } else if (data.specialization_tracks && Array.isArray(data.specialization_tracks) && data.specialization_tracks.length > 0) {
      tracksSection.style.display = 'block';
      tracksContainer.innerHTML = `
        <div class="specialization-tracks-grid">
          ${data.specialization_tracks.map((track, tIdx) => `
            <div class="specialization-track-card ${tIdx === 1 ? 'featured-track' : ''}">
              <div class="track-badge-row">
                <span class="track-pill">${escapeHTML(track.track || `Track ${tIdx + 1}`)}</span>
                <span class="track-focus-badge">${escapeHTML(track.badge || 'SPECIALIZATION')}</span>
              </div>
              <div class="track-title">${escapeHTML(track.title || '')}</div>
              <p class="track-focus-text">${escapeHTML(track.focus || '')}</p>
              ${track.modules_ref ? `<div class="track-ideal-for"><strong>Scope:</strong> ${escapeHTML(track.modules_ref)}</div>` : ''}
              ${track.ideal_for ? `<div class="track-ideal-for"><strong>Ideal For:</strong> ${escapeHTML(track.ideal_for)}</div>` : ''}
              ${track.target_roles && Array.isArray(track.target_roles) ? `
                <div class="track-roles-list">
                  <div class="track-roles-label">Target Roles:</div>
                  <div class="track-roles-pills">
                    ${track.target_roles.map(r => `<span class="track-role-tag">${escapeHTML(r)}</span>`).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      `;
    } else {
      tracksSection.style.display = 'none';
    }
  }

  // --- Target Audience & Prerequisites ---
  const audienceContainer = document.getElementById('audience-container');
  if (audienceContainer && data.target_audience) {
    const bestFor = data.target_audience.best_for || [];
    const notFor = data.target_audience.not_for || data.target_audience.who_is_this_not_for || [];
    audienceContainer.innerHTML = `
      <div class="audience-grid">
        ${bestFor.length > 0 ? `
        <div class="audience-card best-for">
          <h3><span style="color:var(--green)">✓</span> Ideal For (Best For)</h3>
          <ul class="audience-list">
            ${bestFor.map(item => `<li><span class="bullet-icon">✓</span><span>${escapeHTML(item)}</span></li>`).join('')}
          </ul>
        </div>` : ''}
        ${(isMaster || isProOrSpec) && notFor.length > 0 ? `
          <div class="audience-card not-for">
            <h3><span style="color:var(--orange)">✕</span> Who Is This NOT For</h3>
            <ul class="audience-list">
              ${notFor.map(item => `<li><span class="bullet-icon">✕</span><span>${escapeHTML(item)}</span></li>`).join('')}
            </ul>
          </div>
        ` : ''}
      </div>
    `;
  }

  // --- Prerequisites ---
  const prereqContainer = document.getElementById('prerequisites-container');
  if (prereqContainer && data.prerequisites) {
    prereqContainer.innerHTML = `
      <div class="prerequisites-box">
        <div class="prereq-item">
          <h4>Required Prerequisites</h4>
          <p>${escapeHTML(data.prerequisites.required || 'Basic computer literacy and internet access.')}</p>
        </div>
        <div class="prereq-item">
          <h4>Recommended Background</h4>
          <p>${escapeHTML(data.prerequisites.recommended || 'Curiosity and enthusiasm for hands-on project creation.')}</p>
        </div>
      </div>
    `;
  }

  // --- Learning Outcomes ---
  const outcomesContainer = document.getElementById('outcomes-container');
  if (outcomesContainer && data.learning_outcomes) {
    outcomesContainer.innerHTML = `
      <div class="outcomes-grid">
        ${data.learning_outcomes.map(outcome => {
          const colonIdx = outcome.indexOf(':');
          let verb = 'ACHIEVE';
          let rest = outcome;
          if (colonIdx > 0 && colonIdx < 15) {
            verb = outcome.substring(0, colonIdx).trim();
            rest = outcome.substring(colonIdx + 1).trim();
          }
          return `
            <div class="outcome-item">
              <span class="outcome-verb-badge">${escapeHTML(verb)}</span>
              <p class="outcome-text">${escapeHTML(rest)}</p>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- Authentic Course Project Showcase (Phase D Pilot) ---
  renderCourseProjectShowcase(baseCourse, data);
  renderCourseSectionVisuals(baseCourse);

  // --- Learning Journey (Curriculum Architecture Stages) ---
  const journeySection = document.getElementById('journey-section');
  const journeyContainer = document.getElementById('journey-container');
  if (journeySection && journeyContainer) {
    if (data.learning_journey && Array.isArray(data.learning_journey.stages) && data.learning_journey.stages.length > 0 && (isMaster || isProOrSpec)) {
      journeySection.style.display = 'block';
      journeyContainer.innerHTML = `
        <div class="workflow-stages-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
          ${data.learning_journey.stages.map((stage, sIdx) => `
            <div class="workflow-step-card" style="border-top: 3px solid var(--teal);">
              <div class="workflow-step-badge">${sIdx + 1}</div>
              <div class="workflow-step-name">${escapeHTML(stage.stage || `Stage ${sIdx+1}`)}</div>
              <p class="workflow-step-desc">${escapeHTML(stage.focus || stage.description || '')}</p>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      journeySection.style.display = 'none';
    }
  }

  // --- Step-by-Step Modules & Lessons Accordion ---
  const currContainer = document.getElementById('curriculum-container');

  function renderModule10() {
    const mod10Container = document.getElementById('curriculum-module-10-body');
    const mod10HeaderTitle = document.getElementById('curriculum-module-10-title');
    const mod10LessonCount = document.getElementById('curriculum-module-10-lessons-count');
    if (!mod10Container || !data.modules || !data.modules[9]) return;

    const mod10 = data.modules[9];
    const curPath = window.novaSelectedSpecialization;
    const paths = mod10.specialization_paths || {};

    const pathKeyMap = {
      'agency-website': 'path_a_agency',
      'ecommerce-developer': 'path_b_ecommerce',
      'ai-saas-developer': 'path_c_saas'
    };
    const activeKey = curPath ? pathKeyMap[curPath] : null;
    const activePathData = activeKey ? paths[activeKey] : null;

    if (activePathData) {
      if (mod10HeaderTitle) mod10HeaderTitle.textContent = `Selected Specialization: ${activePathData.path_title || 'Chosen Pathway'} (20 Hours)`;
      if (mod10LessonCount) mod10LessonCount.textContent = `${activePathData.lessons ? activePathData.lessons.length : 5} Lessons (20h)`;

      mod10Container.innerHTML = `
        <div style="background: rgba(5, 153, 168, 0.06); border: 1px solid rgba(5, 153, 168, 0.25); border-radius: var(--radius-md, 12px); padding: 16px 20px; margin-bottom: 20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <span style="font-size:0.75rem; font-weight:800; text-transform:uppercase; color:var(--teal); letter-spacing:0.05em;">ACTIVE SPECIALIZATION ENROLLMENT</span>
              <h4 style="margin:4px 0 0; color:var(--navy); font-size:1.15rem; font-weight:800;">${escapeHTML(activePathData.path_title)}</h4>
            </div>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('specialization-tracks-section')?.scrollIntoView({behavior:'smooth'});" style="font-weight:700;">
              Change Specialization Track
            </button>
          </div>
          <p style="margin:10px 0 0; font-size:0.9rem; line-height:1.5; color:var(--text-secondary);">
            ${escapeHTML(activePathData.focus || '')}
          </p>
          <div style="margin-top:10px; font-size:0.82rem; color:var(--navy);">
            <strong>Included in Program:</strong> 20 guided instructional hours. No additional tuition fee. Alternate tracks are available for selection prior to enrollment.
          </div>
        </div>

        <div class="lessons-timeline">
          ${(activePathData.lessons || []).map(lesson => `
            <div class="lesson-card">
              <div class="lesson-card-header">
                <span class="lesson-num-badge">${escapeHTML(lesson.lesson_number || 'Lab')}</span>
                <span class="lesson-title-text">${escapeHTML(lesson.lesson_title || '')}</span>
              </div>
              <div class="lesson-meta-grid">
                <div class="lesson-meta-item">
                  <strong>Taught:</strong> ${escapeHTML(lesson.what_is_taught || '')}
                  ${Array.isArray(lesson.subtopics) && lesson.subtopics.length > 0 ? `
                    <ul style="margin: 6px 0 0 16px; padding: 0; list-style-type: disc; font-size: 0.8rem; line-height: 1.45; color: var(--text-secondary);">
                      ${lesson.subtopics.map(st => `<li>${escapeHTML(st)}</li>`).join('')}
                    </ul>
                  ` : ''}
                </div>
                ${lesson.what_learner_does ? `<div class="lesson-meta-item"><strong>Learner Lab:</strong> ${escapeHTML(lesson.what_learner_does)}</div>` : ''}
                ${lesson.why_it_matters ? `<div class="lesson-meta-item"><strong>Why It Matters:</strong> ${escapeHTML(lesson.why_it_matters)}</div>` : ''}
                ${lesson.expected_outcome ? `<div class="lesson-meta-item"><strong>Expected Deliverable:</strong> ${escapeHTML(lesson.expected_outcome)}</div>` : ''}
              </div>
            </div>
          `).join('')}
        </div>

        <div class="module-footer-meta" style="margin-top:20px;">
          <div><strong>🎯 Practical Project Deliverable:</strong> ${escapeHTML(activePathData.practical_assignment || '')}</div>
        </div>
      `;
    } else {
      if (mod10HeaderTitle) mod10HeaderTitle.textContent = 'Module 10: Selected Commercial Specialization (20 Hours) — Choose Pathway Above';
      if (mod10LessonCount) mod10LessonCount.textContent = '3 Options Available';

      mod10Container.innerHTML = `
        <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: var(--radius-md, 12px); padding: 24px; text-align: center; margin-bottom: 20px;">
          <div style="font-size: 1.8rem; margin-bottom: 8px;">🎯</div>
          <h4 style="color:var(--navy); font-size:1.15rem; font-weight:800; margin-bottom:6px;">Choose Your Specialization Pathway</h4>
          <p style="color:var(--text-secondary); font-size:0.92rem; max-width:600px; margin:0 auto 16px; line-height:1.5;">
            Every student completes 300 hours of common full-stack development, followed by 20 hours in their selected commercial specialization. Select a pathway above to preview its detailed syllabus:
          </p>
          <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" onclick="window.novaSelectPathAndScroll('agency-website')">Path A: Agency Website</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="window.novaSelectPathAndScroll('ecommerce-developer')">Path B: E-commerce</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="window.novaSelectPathAndScroll('ai-saas-developer')">Path C: AI Web App & SaaS</button>
          </div>
        </div>
      `;
    }
  }

  // Global helper for in-page buttons
  if (typeof window !== 'undefined') {
    window.novaSelectPathAndScroll = function(pathId) {
      window.novaSelectedSpecialization = pathId;
      const tracksSection = document.getElementById('specialization-tracks-section');
      if (tracksSection) {
        tracksSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const card = document.querySelector(`[data-path-id="${pathId}"]`);
      if (card) {
        card.click();
      }
    };
  }

  if (currContainer && data.modules && Array.isArray(data.modules)) {
    const startAllCollapsed = baseCourse && baseCourse.id === 'ai-jewellery-design-cad-pro';
    currContainer.innerHTML = data.modules.map((mod, idx) => {
      const isOpenInit = !startAllCollapsed && idx === 0;
      return `
      <div class="curriculum-module ${isOpenInit ? 'open' : ''}">
        <div class="curriculum-module-header" role="button" tabindex="0" aria-expanded="${isOpenInit}" ${(typeof NovaCourseFit !== 'undefined') ? NovaCourseFit.moduleAttrs(baseCourse && baseCourse.id, idx).headerAttrs : ''}>
          <span class="module-label">${String(mod.module_number || 'Module ' + (idx + 1)).replace(/^Module\s*/i, 'Module ')}</span>
          <span class="module-title" ${idx === 9 && mod.specialization_paths ? 'id="curriculum-module-10-title"' : ''}>${escapeHTML(mod.module_title || mod.title || 'Module Overview')}</span>
          <span class="module-lessons-count" ${idx === 9 && mod.specialization_paths ? 'id="curriculum-module-10-lessons-count"' : ''}>${Array.isArray(mod.lessons) ? mod.lessons.length : (typeof mod.lessons === "number" ? mod.lessons : (mod.lesson_count || (Array.isArray(mod.topics) ? mod.topics.length : 4)))} Lessons</span>
          <span class="module-chevron">⌄</span>
        </div>
        <div class="curriculum-module-body" ${idx === 9 && mod.specialization_paths ? 'id="curriculum-module-10-body"' : ((typeof NovaCourseFit !== 'undefined') ? NovaCourseFit.moduleAttrs(baseCourse && baseCourse.id, idx).bodyAttrs : '')}>
          <div class="module-purpose-box">
            <strong>Module Focus:</strong> ${escapeHTML(typeof mod.module_purpose === 'string' ? mod.module_purpose : (typeof mod.objective === 'string' ? mod.objective : (typeof mod.what_you_will_learn === 'string' ? mod.what_you_will_learn : 'Practical implementation and commercial standards.')))}
            ${Array.isArray(mod.what_you_will_learn) && mod.what_you_will_learn.length > 0 ? `
              <ul style="margin: 8px 0 0 18px; padding: 0; list-style-type: disc; font-size: 0.88rem; line-height: 1.5; color: var(--text-secondary);">
                ${mod.what_you_will_learn.map(item => `<li>${escapeHTML(item)}</li>`).join('')}
              </ul>
            ` : ''}
            ${Array.isArray(mod.key_concepts) && mod.key_concepts.length > 0 ? `
              <div style="margin-top: 10px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
                <span style="font-size: 0.78rem; font-weight: 700; color: var(--navy);">Key Concepts:</span>
                ${mod.key_concepts.map(k => `<span style="background: rgba(5, 153, 168, 0.08); color: var(--teal); border: 1px solid rgba(5, 153, 168, 0.2); font-size: 0.75rem; font-weight: 600; padding: 2px 8px; border-radius: var(--radius-full);">${escapeHTML(k)}</span>`).join('')}
              </div>
            ` : ''}
          </div>

          <div class="lessons-timeline">
            ${(Array.isArray(mod.lessons) ? mod.lessons : []).map(lesson => `
              <div class="lesson-card">
                <div class="lesson-card-header">
                  <span class="lesson-num-badge">${escapeHTML(lesson.lesson_number || 'Lab')}</span>
                  <span class="lesson-title-text">${escapeHTML(lesson.lesson_title || '')}</span>
                </div>
                <div class="lesson-meta-grid">
                  <div class="lesson-meta-item">
                    <strong>Taught:</strong> ${escapeHTML(lesson.what_is_taught || '')}
                    ${Array.isArray(lesson.subtopics) && lesson.subtopics.length > 0 ? `
                      <ul style="margin: 6px 0 0 16px; padding: 0; list-style-type: disc; font-size: 0.8rem; line-height: 1.45; color: var(--text-secondary);">
                        ${lesson.subtopics.map(st => `<li>${escapeHTML(st)}</li>`).join('')}
                      </ul>
                    ` : ''}
                  </div>
                  <div class="lesson-meta-item"><strong>Learner Lab:</strong> ${escapeHTML(lesson.what_learner_does || '')}</div>
                  <div class="lesson-meta-item"><strong>Why It Matters:</strong> ${escapeHTML(lesson.why_it_matters || '')}</div>
                  <div class="lesson-meta-item"><strong>Expected Deliverable:</strong> ${escapeHTML(lesson.expected_outcome || '')}</div>
                  ${lesson.example ? `<div class="lesson-meta-item" style="grid-column: 1 / -1;"><strong>Industry Example:</strong> ${escapeHTML(lesson.example)}</div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>

          <div class="module-footer-meta">
            ${mod.hands_on_practice ? `<div><strong>🛠️ Hands-on Lab:</strong> ${escapeHTML(mod.hands_on_practice)}</div>` : ''}
            ${mod.assignment ? `<div><strong>📝 Practical Assignment:</strong> ${escapeHTML(formatAssignmentText(mod.assignment))}</div>` : ''}
            ${mod.business_application ? `<div><strong>💼 Commercial Application:</strong> ${escapeHTML(mod.business_application)}</div>` : ''}
            ${mod.expected_outcome ? `<div><strong>🎯 Expected Outcome:</strong> ${escapeHTML(mod.expected_outcome)}</div>` : ''}
          </div>
        </div>
      </div>
    `;}).join('');
    bindAccordionEvents();
  }

  // --- Hands-on Tech Categorized ---
  const toolsContainer = document.getElementById('tools-container');
  if (toolsContainer && data.hands_on_tech) {
    const core = data.hands_on_tech.core_tools || [];
    const supp = data.hands_on_tech.supporting_tools || [];
    const emerging = data.hands_on_tech.emerging_tools || [];

    toolsContainer.innerHTML = `
      <div class="tools-ecosystem-wrapper">
        ${core.length > 0 ? `
          <div class="tool-category-block">
            <div class="tool-category-title">
              <span class="tool-tier-badge tier-core">Core Software</span>
              <span>Industry-Standard Production Toolchain</span>
            </div>
            <div class="tools-cards-grid">
              ${core.map(t => `
                <div class="tool-item-card">
                  <div class="tool-item-name">🛠️ ${escapeHTML(t.tool || t)}</div>
                  <p class="tool-item-desc">${escapeHTML(t.purpose || 'Primary software used for core project deliverables.')}</p>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${supp.length > 0 ? `
          <div class="tool-category-block">
            <div class="tool-category-title">
              <span class="tool-tier-badge tier-supporting">Supporting Stack</span>
              <span>Workflow Accelerators & Libraries</span>
            </div>
            <div class="tool-pills-row">
              ${supp.map(t => `<span class="tool-pill-badge">⚡ ${escapeHTML(t.tool || t)}</span>`).join('')}
            </div>
          </div>
        ` : ''}

        ${emerging.length > 0 ? `
          <div class="tool-category-block">
            <div class="tool-category-title">
              <span class="tool-tier-badge tier-emerging">2026/27 Emerging Tech</span>
              <span>Next-Gen AI & Automation Tools</span>
            </div>
            <div class="tool-pills-row">
              ${emerging.map(t => `<span class="tool-pill-badge">🚀 ${escapeHTML(t.tool || t)}</span>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  // --- 10-Step Industry Workflow Pipeline (Templates B & C) ---
  const workflowSection = document.getElementById('workflow-section');
  const workflowContainer = document.getElementById('workflow-container');
  if (workflowSection && workflowContainer) {
    if ((isMaster || isProOrSpec) && data.industry_workflow && data.industry_workflow.stages) {
      workflowSection.style.display = 'block';
      workflowContainer.innerHTML = `
        <div class="workflow-pipeline-container">
          <p class="course-section-intro">${escapeHTML(data.industry_workflow.overview || 'How senior practitioners execute client deliverables in 2026/27:')}</p>
          <div class="workflow-stages-grid">
            ${data.industry_workflow.stages.map(step => `
              <div class="workflow-step-card">
                <div class="workflow-step-badge">${step.step || '•'}</div>
                <div class="workflow-step-name">${escapeHTML(step.name || '')}</div>
                <p class="workflow-step-desc">${escapeHTML(step.desc || '')}</p>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      workflowSection.style.display = 'none';
    }
  }

  // --- Business Use Cases (Templates B & C) ---
  const usecasesSection = document.getElementById('usecases-section');
  const usecasesContainer = document.getElementById('usecases-container');
  if (usecasesSection && usecasesContainer) {
    if ((isMaster || isProOrSpec) && data.business_use_cases && data.business_use_cases.length > 0) {
      usecasesSection.style.display = 'block';
      usecasesContainer.innerHTML = `
        <div class="usecases-grid">
          ${data.business_use_cases.map(uc => `
            <div class="usecase-card">
              <span class="usecase-sector-badge">${escapeHTML(uc.sector || 'Commercial Sector')}</span>
              <div class="usecase-problem">Problem: ${escapeHTML(uc.business_problem || '')}</div>
              <div class="usecase-detail-row"><strong>Approach:</strong> ${escapeHTML(uc.approach || '')}</div>
              <div class="usecase-detail-row"><strong>Toolset:</strong> ${escapeHTML(uc.toolset || '')}</div>
              <div class="usecase-detail-row"><strong>Output:</strong> ${escapeHTML(uc.output || '')}</div>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      usecasesSection.style.display = 'none';
    }
  }

  // --- Practical Assignments, Projects & Capstone ---
  const projectsContainer = document.getElementById('projects-container');
  if (projectsContainer) {
    const builds = data.what_you_will_build || [];
    const deliverables = data.final_deliverables || [];
    const isStructured = (baseCourse && baseCourse.id === 'ai-assisted-full-stack-web-development') ||
      (data && (data.portfolioStructure || data.course_id === 'ai-assisted-full-stack-web-development'));

    if (isStructured && builds.length === 8) {
      const commonBuilds = builds.slice(0, 4);
      const specBuilds = builds.slice(4, 7);
      const capstoneBuild = builds[7];

      const renderCard = (b, defaultBadge, extraClass = '') => {
        const title = typeof b === 'object' ? (b.title || b.project_title || b.name || '') : b;
        const isCap = title.toLowerCase().includes('capstone') || (typeof b === 'object' && b.type === 'capstone');
        const badge = (typeof b === 'object' && b !== null && b.badge) ? b.badge : defaultBadge;
        const desc = typeof b === 'object' ? (b.client_brief || b.description || b.business_problem || '') : '';
        const deliverable = typeof b === 'object' ? (Array.isArray(b.deliverables) ? b.deliverables[0] : (b.deliverables || '')) : (deliverables[0] || 'Production ready asset in student portfolio');

        return `
          <div class="portfolio-project-card ${isCap ? 'capstone' : ''} ${extraClass}">
            <span class="project-tag-badge">${escapeHTML(badge)}</span>
            <div class="project-card-title">${escapeHTML(title)}</div>
            <p class="project-card-desc">
              ${escapeHTML(desc)}
            </p>
            <div class="project-deliverable-badge">
              <span>📁</span> Deliverable: ${escapeHTML(deliverable)}
            </div>
          </div>
        `;
      };

      projectsContainer.innerHTML = `
        <div class="project-group-block">
          <div class="project-group-heading" style="margin-bottom:18px;">
            <div style="font-size:0.75rem; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; color:var(--teal); margin-bottom:4px;">COMMON CORE — REQUIRED FOR EVERY STUDENT</div>
            <h3 style="font-size:1.25rem; font-weight:800; color:var(--navy); margin:0 0 6px;">Common Projects (Modules 01–12)</h3>
            <p style="font-size:0.92rem; color:var(--text-secondary); margin:0;">Four foundational production applications completed by every student in the program.</p>
          </div>
          <div class="projects-suite-grid">
            ${commonBuilds.map((b, idx) => renderCard(b, `Production Project ${idx + 1}`)).join('')}
          </div>
        </div>

        <div class="project-group-block" style="margin-top:36px;">
          <div class="project-group-heading" style="margin-bottom:18px;">
            <div style="font-size:0.75rem; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; color:var(--teal); margin-bottom:4px;">CAREER SPECIALIZATION — SELECT ONE</div>
            <h3 style="font-size:1.25rem; font-weight:800; color:var(--navy); margin:0 0 6px;">Specialization Project (Module 10)</h3>
            <p style="font-size:0.92rem; color:var(--text-secondary); margin:0;">Each student completes exactly ONE 20-hour commercial track project aligned with their chosen career pathway. Tracks are mutually exclusive; all three options are presented below for comparison.</p>
          </div>
          <div class="projects-suite-grid">
            ${specBuilds.map((b, idx) => renderCard(b, `Specialization Project — Option ${String.fromCharCode(65 + idx)}`)).join('')}
          </div>
        </div>

        <div class="project-group-block" style="margin-top:36px;">
          <div class="project-group-heading" style="margin-bottom:18px;">
            <div style="font-size:0.75rem; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; color:var(--green); margin-bottom:4px;">FINAL CAPSTONE & DEFENSE — REQUIRED FOR EVERY STUDENT</div>
            <h3 style="font-size:1.25rem; font-weight:800; color:var(--navy); margin:0 0 6px;">Final Project: Enterprise Commercial Capstone & Viva Voce (Modules 13–14)</h3>
            <p style="font-size:0.92rem; color:var(--text-secondary); margin:0;">Culminating enterprise commercial engagement synthesized with your chosen specialization stack, featuring automated tests, CI/CD, documentation, and oral technical defense.</p>
          </div>
          <div class="projects-suite-grid">
            ${renderCard(capstoneBuild, 'Portfolio Project 6 — Enterprise Capstone')}
          </div>
        </div>
      `.trim();
    } else {
      projectsContainer.innerHTML = `
        <div class="projects-suite-grid">
          ${builds.map((b, bIdx) => {
            const title = typeof b === 'object' ? (b.title || b.project_title || b.name || '') : b;
            const isCapstone = (typeof b === 'object' ? (b.badge || b.title || '') : String(b)).toLowerCase().includes('capstone');
            const desc = typeof b === 'object' ? (b.client_brief || b.business_problem || '') : (data.modules?.[bIdx]?.assignment || data.modules?.[bIdx]?.hands_on_practice || 'Built to professional standards, verified through peer critique and mentor review.');
            const deliverable = typeof b === 'object' ? (Array.isArray(b.deliverables) ? b.deliverables[0] : (b.deliverables || '')) : (deliverables[bIdx] || 'Production ready asset in student portfolio');
            return `
              <div class="portfolio-project-card ${isCapstone ? 'capstone' : ''}">
                <span class="project-tag-badge">${isCapstone ? 'Enterprise Capstone Project' : (typeof b === 'object' && b.badge ? escapeHTML(b.badge) : `Production Project ${bIdx + 1}`)}</span>
                <div class="project-card-title">${escapeHTML(title)}</div>
                <p class="project-card-desc">
                  ${escapeHTML(desc)}
                </p>
                <div class="project-deliverable-badge">
                  <span>📁</span> Deliverable: ${escapeHTML(deliverable)}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  // --- AI Integration Matrix (Templates B & C) ---
  const aiSection = document.getElementById('ai-integration-section');
  const aiContainer = document.getElementById('ai-integration-container');
  if (aiSection && aiContainer) {
    if ((isMaster || isProOrSpec) && data.ai_integration) {
      aiSection.style.display = 'block';
      const ai = data.ai_integration;
      if (Array.isArray(ai.items) && ai.items.length > 0) {
        aiContainer.innerHTML = `
          <div class="ai-integration-card">
            <div class="ai-matrix-grid">
              ${ai.items.map(it => `
                <div class="ai-matrix-item">
                  <h4>${escapeHTML(it.title || '')}</h4>
                  <p>${escapeHTML(it.desc || '')}</p>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      } else {
        aiContainer.innerHTML = `
        <div class="ai-integration-card">
          <div class="ai-role-badge-row">
            <span class="ai-role-badge">${escapeHTML(ai.role_classification || 'AI-AUGMENTED')}</span>
            <span style="font-size:0.92rem; color:var(--text-secondary); font-weight:600;">Rigorous integration guidelines balancing automation speed with human domain judgment.</span>
          </div>
          <div class="ai-matrix-grid">
            <div class="ai-matrix-item">
              <h4>⚡ What AI Can Assist With</h4>
              <p>${escapeHTML(ai.ai_can_assist_with || 'Drafting variations, error diagnostics, and preliminary formatting.')}</p>
            </div>
            <div class="ai-matrix-item">
              <h4>🤖 What AI Can Automate</h4>
              <p>${escapeHTML(ai.ai_can_automate || 'Repetitive boilerplate generation, syntax linting, and initial scaffolding.')}</p>
            </div>
            <div class="ai-matrix-item">
              <h4>🧠 Human Expertise Required</h4>
              <p>${escapeHTML(ai.human_expertise_required || 'Architectural judgment, brand taste, commercial empathy, and final QA.')}</p>
            </div>
            <div class="ai-matrix-item">
              <h4>🛡️ Validation & QA Protocol</h4>
              <p>${escapeHTML(ai.validation_protocol || 'All AI outputs must be verified against security, performance, and brand guidelines.')}</p>
            </div>
          </div>
        </div>
      `;
      }
    } else {
      aiSection.style.display = 'none';
    }
  }

  // --- Career Paths & Freelance Applications (Templates B & C) ---
  const careerSection = document.getElementById('career-section');
  const careerContainer = document.getElementById('career-container');
  if (careerSection && careerContainer) {
    if ((isMaster || isProOrSpec) && (data.career_paths || data.freelance_applications)) {
      careerSection.style.display = 'block';
      const cp = data.career_paths || {};
      const fa = data.freelance_applications || {};
      careerContainer.innerHTML = `
        <div class="career-freelance-grid">
          <div class="career-card">
            <h3><span>💼</span> Target Employment Roles</h3>
            <div class="roles-stack">
              ${cp.entry_roles ? `<div class="role-tier"><strong>Entry-Level:</strong> ${escapeHTML(cp.entry_roles)}</div>` : ''}
              ${cp.mid_roles ? `<div class="role-tier"><strong>Mid-Level:</strong> ${escapeHTML(cp.mid_roles)}</div>` : ''}
              ${cp.specialist_roles ? `<div class="role-tier"><strong>Specialist Roles:</strong> ${escapeHTML(cp.specialist_roles)}</div>` : ''}
              ${!cp.entry_roles && Array.isArray(cp.approved_pathways) && cp.approved_pathways.length > 0 ? `
                <div class="role-tier">
                  <strong>Target Roles:</strong>
                  <ul style="list-style:disc; margin-left:20px; margin-top:6px;">
                    ${cp.approved_pathways.map(r => `<li>${escapeHTML(r)}</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
            </div>
          </div>
          <div class="career-card">
            <h3><span>🌐</span> Freelance & Client Monetization</h3>
            <div class="roles-stack">
              ${fa.services_offered && Array.isArray(fa.services_offered) ? `
                <div class="role-tier">
                  <strong>Services You Can Offer:</strong>
                  <ul style="list-style:disc; margin-left:20px; margin-top:6px;">
                    ${fa.services_offered.map(s => `<li>${escapeHTML(s)}</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
        <div class="career-disclaimer-note" style="margin-top:16px; padding:12px 16px; background:#f1f5f9; border-left:3px solid #0599a8; border-radius:6px; font-size:0.8125rem; color:#475569; line-height:1.5;">
          ⚖️ <strong>Career &amp; Placement Transparency:</strong> Roles and freelance services listed represent typical target career paths based on curriculum skills. Enrolment does not guarantee a job offer, interview, specific salary, or client contract. Placement assistance is provided for eligible career and professional programs subject to academic performance and employer criteria.
        </div>
      `;
    } else {
      careerSection.style.display = 'none';
    }
  }

  // --- Program Comparison Matrix (Why This Is Different) ---
  const compSection = document.getElementById('course-comparison-section');
  const compContainer = document.getElementById('course-comparison-container');
  if (compSection && compContainer) {
    if (data.course_comparison && Array.isArray(data.course_comparison.rows) && data.course_comparison.rows.length > 0) {
      const headers = data.course_comparison.column_headers || ['Area', 'Typical jewellery CAD course', 'This program'];
      compSection.style.display = 'block';
      compContainer.innerHTML = `
        <div class="comparison-matrix-wrapper">
          <div class="table-wrapper">
            <table class="comparison-table">
              <thead>
                <tr>
                  <th>${escapeHTML(headers[0])}</th>
                  <th>${escapeHTML(headers[1])}</th>
                  <th class="col-nova">${escapeHTML(headers[2])}</th>
                </tr>
              </thead>
              <tbody>
                ${data.course_comparison.rows.map(r => `
                  <tr>
                    <td><strong>${escapeHTML(r.area)}</strong></td>
                    <td>${escapeHTML(r.typical)}</td>
                    <td class="col-nova">${escapeHTML(r.program)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (data.course_comparison && data.course_comparison.typical_course && data.course_comparison.novaskills_mastery) {
      compSection.style.display = 'block';
      const typical = data.course_comparison.typical_course;
      const nova = data.course_comparison.novaskills_mastery;
      const rowCount = Math.max(typical.length, nova.length);

      let rowsHtml = '';
      for (let r = 0; r < rowCount; r++) {
        rowsHtml += `
          <tr>
            <td>${typical[r] ? `✕ ${escapeHTML(typical[r])}` : ''}</td>
            <td class="col-nova">${nova[r] ? `✓ ${escapeHTML(nova[r])}` : ''}</td>
          </tr>
        `;
      }

      compContainer.innerHTML = `
        <div class="comparison-matrix-wrapper">
          <div class="table-wrapper">
            <table class="comparison-table">
              <thead>
                <tr>
                  <th style="width:50%;">Typical AI Courses</th>
                  <th class="col-nova" style="width:50%;">Nova Skills AI Mastery</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      compSection.style.display = 'none';
    }
  }

  // --- Portfolio Specifications ---
  const portSection = document.getElementById('portfolio-specs-section');
  const portContainer = document.getElementById('portfolio-specs-container');
  if (portSection && portContainer) {
    if (data.portfolio_specs) {
      portSection.style.display = 'block';
      const ps = data.portfolio_specs;
      portContainer.innerHTML = `
        <div class="portfolio-specs-card">
          <p style="font-size:1.02rem; color:var(--text-secondary); margin-bottom:16px; line-height:1.6;">
            ${escapeHTML(ps.description || 'Graduates leave with an employer-ready proof-of-work portfolio hosted on GitHub:')}
          </p>
          ${ps.deliverables && Array.isArray(ps.deliverables) ? `
            <div class="portfolio-deliverables-grid">
              ${ps.deliverables.map(d => `
                <div class="portfolio-deliverable-item">
                  <span style="font-size:1.2rem;">📁</span>
                  <span>${escapeHTML(d)}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
          ${ps.case_study_structure && Array.isArray(ps.case_study_structure) ? `
            <div style="margin-top:24px;">
              <div style="font-size:0.95rem; font-weight:800; color:var(--navy); margin-bottom:10px;">
                Standardized 8-Part Case Study Architecture:
              </div>
              <div class="case-study-steps-grid">
                ${ps.case_study_structure.map(step => `
                  <div class="case-study-step-item">${escapeHTML(step)}</div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    } else {
      portSection.style.display = 'none';
    }
  }

  // --- Practical Assessment Model ---
  const assessSection = document.getElementById('assessment-model-section');
  const assessContainer = document.getElementById('assessment-model-container');
  if (assessSection && assessContainer) {
    if (data.assessment_model && data.assessment_model.breakdown) {
      assessSection.style.display = 'block';
      assessContainer.innerHTML = `
        <div class="assessment-model-card">
          <div class="assessment-tiers-grid">
            ${data.assessment_model.breakdown.map(tier => `
              <div class="assessment-tier-card">
                <div class="assessment-tier-header">
                  <span class="assessment-tier-name">${escapeHTML(tier.item)}</span>
                  ${tier.weight ? `<span class="assessment-tier-weight">${escapeHTML(tier.weight)}</span>` : ''}
                </div>
                <p class="assessment-tier-desc">${escapeHTML(tier.desc || '')}</p>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (data.assessment && (data.assessment.model || data.assessment.criteria)) {
      assessSection.style.display = 'block';
      assessContainer.innerHTML = `
        <div class="assessment-model-card">
          <div class="assessment-tiers-grid" style="grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));">
            ${data.assessment.model ? `
              <div class="assessment-tier-card">
                <div class="assessment-tier-header">
                  <span class="assessment-tier-name">Evaluation Model</span>
                  <span class="assessment-tier-weight">Weighting</span>
                </div>
                <p class="assessment-tier-desc">${escapeHTML(data.assessment.model)}</p>
              </div>
            ` : ''}
            ${data.assessment.criteria ? `
              <div class="assessment-tier-card">
                <div class="assessment-tier-header">
                  <span class="assessment-tier-name">Evaluation Standards</span>
                  <span class="assessment-tier-weight">Criteria</span>
                </div>
                <p class="assessment-tier-desc">${escapeHTML(data.assessment.criteria)}</p>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    } else {
      assessSection.style.display = 'none';
    }
  }

  // --- Certification ---
  const certDesc = document.getElementById('cert-desc');
  if (certDesc && data.certification) {
    certDesc.innerHTML = `
      Upon completing this program and defending your portfolio projects, you earn the
      <strong>${escapeHTML(data.certification.title || baseCourse.name)}</strong> credential from Nova Skills —
      verifiable online through permanent QR-code validation.
    `;
  }

  // --- Course Boundaries ---
  const boundariesContainer = document.getElementById('boundaries-container');
  const notCoveredText = Array.isArray(data.not_covered) ? data.not_covered.filter(Boolean).join(' ') : String(data.not_covered || '').trim();
  if (boundariesContainer && notCoveredText) {
    boundariesContainer.innerHTML = `
      <div class="course-boundaries-card">
        <div class="boundaries-header">
          <span>🎯</span>
          <span>Clear Boundaries: What This Course Focuses On & What Is NOT Covered</span>
        </div>
        <p class="boundaries-text">${escapeHTML(notCoveredText)}</p>
      </div>
    `;
  }

  // Phase 05D: curriculum controls, fit block and enquiry block from the shared module
  renderCurriculumControls(data);
  renderCourseFit(baseCourse, data);
  renderCourseEnquiryBlock(baseCourse);

  // --- Course-Specific FAQs (Enriched with project names) ---
  const faqGrid = document.getElementById('course-faq-grid');
  if (faqGrid && data.faq && Array.isArray(data.faq) && data.faq.length > 0) {
    const builds = data.what_you_will_build || [];
    faqGrid.innerHTML = data.faq.map((item, fIdx) => {
      const buildNames = builds.map(b => typeof b === 'object' ? (b.title || b.name || '') : b);
      let answer = item.answer || (buildNames.length > 0 ? `You will build production-grade projects: ${buildNames.slice(0, 2).join(' and ')}, resulting in portfolio-ready case studies.` : '');
      return `
        <div class="faq-item">
          <button class="faq-question" aria-expanded="${fIdx === 0 ? 'true' : 'false'}">
            <span>${escapeHTML(item.question)}</span>
            <span class="faq-icon">${fIdx === 0 ? '−' : '+'}</span>
          </button>
          <div class="faq-answer" ${fIdx === 0 ? '' : 'hidden'}>
            <p>${escapeHTML(answer)}</p>
          </div>
        </div>
      `;
    }).join('');
    bindFaqEvents();
  }

  // --- Next Learning Path Roadmap (with alias resolution & terminal milestone handling) ---
  const nextPathContainer = document.getElementById('next-path-container');
  if (nextPathContainer && data.next_learning_path) {
    const nextText = data.next_learning_path.recommended_next || '';

    // Find potential course ID
    const words = nextText.match(/[a-z0-9]+-[a-z0-9-]+/gi) || [];
    let nextCourseId = null;
    const courses = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
      ? window.NovaCourseData.getPublishedCourses()
      : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
        ? NS_COURSES
        : (typeof window !== 'undefined' && Array.isArray(window.NS_COURSES) ? window.NS_COURSES : []));
    const validIds = new Set(courses.map(c => c.id));

    for (const w of words) {
      const clean = w.toLowerCase().replace(/[^a-z0-9-]/g, '');
      const resolved = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.resolveCanonicalCourseId === 'function')
        ? window.NovaCourseData.resolveCanonicalCourseId(clean)
        : (COURSE_ALIASES[clean] || clean);
      if (validIds.has(resolved) && resolved !== baseCourse.id) {
        nextCourseId = resolved;
        break;
      }
    }

    const isTerminal = nextText.toLowerCase().includes('none') || !nextCourseId;

    nextPathContainer.innerHTML = `
      <div class="next-path-card">
        <div style="font-weight:700; color:var(--navy); font-size:1.05rem;">
          Your Progressive Learning Journey
        </div>
        <div class="next-path-flow">
          <div class="flow-node active">${escapeHTML(baseCourse.name)} (Current)</div>
          <span class="flow-arrow">→</span>
          <div class="flow-node target">
            ${isTerminal ? '🎓 Career Milestone (Ready for Direct Industry Practice)' : escapeHTML(nextText)}
          </div>
        </div>
        <div class="next-path-actions">
          ${nextCourseId ? `
            <a href="/course-detail.html?id=${encodeURIComponent(nextCourseId)}" class="btn btn-primary btn-sm">
              Advance to Next Program →
            </a>
          ` : `
            <a href="/academies/${getAcademySlug(baseCourse.academyId)}/" class="btn btn-outline btn-sm">
              Explore Advanced Programs in ${escapeHTML(baseCourse.academy)} →
            </a>
          `}
        </div>
      </div>
    `;
  }

  // Apply Custom SEO Title & Meta Description if provided
  if (data.seo_title) {
    document.title = data.seo_title;
    const pageTitle = document.getElementById('page-title');
    if (pageTitle) pageTitle.textContent = data.seo_title;
    const ogTitle = document.getElementById('og-title') || document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', data.seo_title);
    const twTitle = document.getElementById('tw-title') || document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute('content', data.seo_title);
  }

  populateDomainMentors(baseCourse, data);
  populateTestimonials(baseCourse, data);
  renderRelatedCourses(baseCourse, data);

  // Refresh meta description with specific hands-on tools & target audience from deep curriculum data
  const updatedDesc = data.seo_description || getCourseMetaDescription(baseCourse, data);
  const metaDesc = document.getElementById('page-meta-desc') || document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', updatedDesc);
  const ogDesc = document.getElementById('og-desc') || document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', updatedDesc);
  const twDesc = document.getElementById('tw-desc') || document.querySelector('meta[name="twitter:description"]');
  if (twDesc) twDesc.setAttribute('content', updatedDesc);

  // Apply Eyebrow if present
  if (data.eyebrow) {
    const academyTag = document.getElementById('detail-academy-tag');
    if (academyTag) {
      academyTag.innerHTML = `
        <span style="display:inline-flex; align-items:center; gap:8px;">
          <a href="/academies/${getAcademySlug(baseCourse.academyId)}/" style="color:inherit; text-decoration:none;">${baseCourse.icon || '🎓'} ${baseCourse.academy || 'Academy'}</a>
          <span style="opacity:0.4;">|</span>
          <span style="font-weight:800; letter-spacing:0.04em; color:var(--teal);">${escapeHTML(data.eyebrow)}</span>
        </span>
      `;
    }
  }

  // Update Dynamic JSON-LD with Schema.org @graph
  renderClientCostTransparency(baseCourse, data);
  injectCourseSchema(baseCourse, 'https://novaskills.in/public/images/seo/og-banner.png?v=2026', `https://novaskills.in/course-detail.html?id=${encodeURIComponent(baseCourse.id)}`, data);
}

/* ============================================================
   4. EVENT HANDLERS & ACCORDIONS
   ============================================================ */
function bindAccordionEvents() {
  document.querySelectorAll('.curriculum-module-header').forEach(header => {
    header.onclick = () => {
      const module = header.closest('.curriculum-module');
      const isOpen = module.classList.contains('open');
      module.classList.toggle('open');
      header.setAttribute('aria-expanded', !isOpen);
    };
    header.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        header.click();
      }
    };
  });
}

function bindFaqEvents() {
  document.querySelectorAll('.faq-question').forEach(btn => {
    btn.onclick = () => {
      const isExpanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', !isExpanded);
      const answer = btn.nextElementSibling;
      if (answer) {
        if (isExpanded) {
          answer.hidden = true;
          btn.querySelector('.faq-icon').textContent = '+';
        } else {
          answer.hidden = false;
          btn.querySelector('.faq-icon').textContent = '−';
        }
      }
    };
  });
}

/* ============================================================
   STICKY MOBILE BAR & FLOATING WIDGETS INTERSECTION OBSERVER
   ============================================================ */
function initStickyEnrollBarObserver() {
  const stickyBar = document.getElementById('sticky-mobile-bar');
  if (!stickyBar) return;

  const enrollCard = document.getElementById('detail-enroll-card') || document.querySelector('.course-enroll-card');
  const footer = document.getElementById('ns-footer') || document.querySelector('footer');

  let heroCardVisible = true;
  let footerVisible = false;

  function updateStickyBarState() {
    if (window.innerWidth > 1024) {
      stickyBar.classList.remove('visible');
      document.body.classList.remove('sticky-bar-active');
      return;
    }
    // Only show if hero enroll card is scrolled out of view AND footer is not in view
    if (!heroCardVisible && !footerVisible) {
      stickyBar.classList.add('visible');
      document.body.classList.add('sticky-bar-active');
    } else {
      stickyBar.classList.remove('visible');
      document.body.classList.remove('sticky-bar-active');
    }
  }

  if ('IntersectionObserver' in window) {
    if (enrollCard) {
      const heroObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          heroCardVisible = entry.isIntersecting;
          updateStickyBarState();
        });
      }, { threshold: 0.1 });
      heroObserver.observe(enrollCard);
    } else {
      heroCardVisible = false;
    }

    if (footer) {
      const footerObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          footerVisible = entry.isIntersecting;
          updateStickyBarState();
        });
      }, { threshold: 0.05 });
      footerObserver.observe(footer);
    }
  } else {
    window.addEventListener('scroll', () => {
      if (enrollCard) {
        const rect = enrollCard.getBoundingClientRect();
        heroCardVisible = (rect.bottom > 0 && rect.top < window.innerHeight);
      }
      if (footer) {
        const footRect = footer.getBoundingClientRect();
        footerVisible = (footRect.top < window.innerHeight);
      }
      updateStickyBarState();
    }, { passive: true });
  }

  window.addEventListener('resize', updateStickyBarState, { passive: true });
  updateStickyBarState();
}

/* ============================================================
   5. RELATED COURSES ALGORITHM
   ============================================================ */
/* ============================================================
   PHASE 05D — CONVERSION BLOCKS (shared with scripts/build-course-pages.js via js/course-fit.js)
   ============================================================ */
function renderCourseFit(course, data) {
  if (typeof NovaCourseFit === 'undefined' || !course) return;
  const host = document.getElementById('fit-container');
  if (!host) return;
  // Pre-rendered pages already carry the generated block (with Phase 04 intelligence): never overwrite it.
  // On the template path the first render has only the course record; it is replaced once the curriculum arrives.
  if (host.querySelector('#fit-check') && (host.getAttribute('data-fit-source') !== 'record' || !data)) return;
  const lookup = id => {
    const list = (window.NovaCourseData && NovaCourseData.getPublishedCourses) ? NovaCourseData.getPublishedCourses() : (typeof NS_COURSES !== 'undefined' ? NS_COURSES : []);
    return list.find(c => c.id === id) || null;
  };
  const intel = (window.NS_SEARCH_INDEX && Array.isArray(NS_SEARCH_INDEX.courses)) ? (() => {
    const r = NS_SEARCH_INDEX.courses.find(x => x.id === course.id); if (!r) return null;
    return { careerMapping: { primaryCareerGoals: r.g1, audiences: r.aud, practicalTasks: r.tasks }, studentReadiness: { beginnerSuitability: r.bs, codingRequirement: r.cr }, deviceAndSoftware: { minimumDevice: r.dev, mobileCompatibility: { value: r.mob === 1 ? true : (r.mob === 0 ? false : null), evidence: r.mobE === 'V' ? 'VERIFIED' : 'UNKNOWN' } }, learningPracticalities: { duration: { weeksEquivalent: r.w }, indicativeWeeklyHours: r.h && r.w ? Math.round(r.h / r.w) : null } };
  })() : null;
  host.setAttribute('data-fit-source', data ? 'curriculum' : 'record');
  host.innerHTML = NovaCourseFit.fitSectionHtml(course, NovaCourseFit.analyse(course, intel, data || null, lookup));
}
function renderCourseEnquiryBlock(course) {
  if (typeof NovaCourseFit === 'undefined' || !course) return;
  const slot = document.getElementById('course-enquiry-slot');
  if (slot && !slot.querySelector('#course-enquiry')) slot.innerHTML = NovaCourseFit.enquiryBlockHtml(course);
}
function renderCurriculumControls(data) {
  if (typeof NovaCourseFit === 'undefined') return;
  const slot = document.getElementById('curriculum-controls-slot');
  const count = data && Array.isArray(data.modules) ? data.modules.length : document.querySelectorAll('#curriculum-container .curriculum-module').length;
  if (slot && !slot.querySelector('#curriculum-controls') && count) slot.innerHTML = NovaCourseFit.curriculumControlsHtml(count);
}
function setAllModules(open) {
  document.querySelectorAll('#curriculum-container .curriculum-module').forEach(m => {
    m.classList.toggle('open', open);
    const h = m.querySelector('.curriculum-module-header'); if (h) h.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
}
function printSyllabus(course) {
  document.body.classList.add('print-syllabus');
  setAllModules(true);
  document.querySelectorAll('#course-faq-grid .faq-question[aria-expanded="false"]').forEach(btn => { /* FAQ stays as is: not part of the syllabus */ });
  const cleanup = () => { document.body.classList.remove('print-syllabus'); window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  try { if (window.NovaAnalytics && NovaAnalytics.trackEvent) NovaAnalytics.trackEvent('syllabus_print', { course_id: course ? course.id : '' }); } catch (e) { /* optional */ }
  try { window.print(); } catch (e) { cleanup(); }
  setTimeout(cleanup, 60000);
}
function runFitCheck(course) {
  const out = document.getElementById('fit-check-result');
  if (!out || !course) return;
  const LABELS = { STRONG_FIT: 'Strong fit', SUITABLE_OPTION: 'Suitable option', EXPLORE_OPTION: 'Worth exploring', NEEDS_CONFIRMATION: 'Needs confirmation' };
  let ranking = null;
  try { ranking = JSON.parse(sessionStorage.getItem('ns_advisor_ranking_v1') || 'null'); } catch (e) { ranking = null; }
  const edit = '<a href="/assessment.html" class="btn btn-outline btn-sm">Edit my answers</a>';
  let result = 'no_answers', html;
  if (!ranking || !Array.isArray(ranking.ids) || !ranking.ids.length) {
    html = `<p><strong>You have not answered the Career Advisor's questions in this session yet.</strong> It takes about two minutes and nothing you enter leaves this browser.</p><a href="/assessment.html" class="btn btn-primary btn-sm">Answer the questions</a>`;
  } else {
    const pos = ranking.ids.indexOf(course.id);
    const label = ranking.labels && ranking.labels[course.id] ? LABELS[ranking.labels[course.id]] || null : null;
    if (pos >= 0) {
      result = 'ranked';
      html = `<p><strong>${label ? label + '. ' : ''}This course ranked #${pos + 1} of ${ranking.ids.length} eligible courses for the answers you gave.</strong> ${pos < 3 ? 'It is among your top matches.' : 'Other courses matched your answers more closely — compare them before you decide.'}</p><div class="fit-check-actions"><a href="/courses.html?sort=recommended#all-courses" class="btn btn-primary btn-sm">See all my matches</a>${edit}</div>`;
    } else {
      result = 'not_ranked';
      html = `<p><strong>Based on your answers, this course was not among your eligible matches.</strong> A budget, device, coding or prerequisite answer may rule it out. If your situation has changed, edit your answers; otherwise a counsellor can explain the difference.</p><div class="fit-check-actions">${edit}<a href="/courses.html?sort=recommended#all-courses" class="btn btn-outline btn-sm">See my matches</a></div>`;
    }
  }
  out.innerHTML = html;
  out.classList.add('has-result');
  try { if (window.NovaAnalytics && NovaAnalytics.trackEvent) NovaAnalytics.trackEvent('course_fit_checked', { course_id: course.id, result: result }); } catch (e) { /* optional */ }
}
function initCourseConversion(course) {
  if (!course) return;
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#curriculum-expand-all')) { e.preventDefault(); setAllModules(true); return; }
    if (t.closest('#curriculum-collapse-all')) { e.preventDefault(); setAllModules(false); return; }
    if (t.closest('#print-syllabus-btn')) { e.preventDefault(); printSyllabus(course); return; }
    if (t.closest('#fit-check-btn')) { e.preventDefault(); runFitCheck(course); return; }
    if (t.closest('#course-enquiry-whatsapp')) {
      const ta = document.getElementById('course-enquiry-text'); const link = t.closest('#course-enquiry-whatsapp');
      if (ta && typeof NovaCourseFit !== 'undefined') link.setAttribute('href', NovaCourseFit.whatsappUrl(ta.value));
      try { if (window.NovaAnalytics && NovaAnalytics.trackEvent) NovaAnalytics.trackEvent('course_enquiry_whatsapp', { course_id: course.id }); } catch (err) { /* optional */ }
    }
  });
  document.addEventListener('input', e => {
    if (e.target && e.target.id === 'course-enquiry-text' && typeof NovaCourseFit !== 'undefined') {
      const link = document.getElementById('course-enquiry-whatsapp'); if (link) link.setAttribute('href', NovaCourseFit.whatsappUrl(e.target.value));
    }
  });
  // The compact mobile bar must never sit over the keyboard: hide it while a text field has focus.
  const isTextField = el => el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range|file|hidden)$/i.test(el.type || 'text')));
  document.addEventListener('focusin', e => { if (isTextField(e.target)) document.body.classList.add('keyboard-open'); });
  document.addEventListener('focusout', e => { if (isTextField(e.target)) setTimeout(() => { if (!isTextField(document.activeElement)) document.body.classList.remove('keyboard-open'); }, 80); });
  renderCurriculumControls(null);
}

/* Phase 05C: remember this visit, offer Save / Compare in the hero and on the related cards. */
function initCourseShortlist(course) {
  if (!course || !course.id || !window.NovaShortlist) return;
  const S = window.NovaShortlist;
  try { S.recent.record(course.id); } catch (e) { /* storage unavailable */ }
  const host = document.getElementById('detail-shortlist');
  if (host && !host.children.length) host.innerHTML = S.actionButtonsHtml(course.id, { saveLabel: 'Save course', compareLabel: 'Compare' });
  const related = document.getElementById('related-courses-grid');
  if (related) S.enableCards(related);
  S.syncAll();
}

function renderRelatedCourses(currentCourse, detailData = null) {
  const container = document.getElementById('related-courses-grid');
  if (!container) return;

  const courses = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
    ? window.NovaCourseData.getPublishedCourses()
    : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
      ? NS_COURSES
      : (typeof window !== 'undefined' && Array.isArray(window.NS_COURSES) ? window.NS_COURSES : []));

  const preferredIds = (detailData && detailData.next_learning_path && Array.isArray(detailData.next_learning_path.related_program_ids))
    ? detailData.next_learning_path.related_program_ids
    : [];
  const preferredCourses = preferredIds.map(id => courses.find(c => c.id === id)).filter(Boolean);
  const sameAcademyCourses = courses.filter(c => c.id !== currentCourse.id && c.academyId === currentCourse.academyId);
  const otherAcademyCourses = courses.filter(c => c.id !== currentCourse.id && c.academyId !== currentCourse.academyId);

  const recommendationPool = [...preferredCourses, ...sameAcademyCourses, ...otherAcademyCourses];
  const uniqueRelated = [];
  const seenIds = new Set([currentCourse.id]);

  for (const c of recommendationPool) {
    if (c && !seenIds.has(c.id)) {
      seenIds.add(c.id);
      uniqueRelated.push(c);
    }
    if (uniqueRelated.length >= 3) break;
  }

  container.setAttribute('data-shortlist-source', 'related_courses');
  container.innerHTML = uniqueRelated.map(c => (typeof NovaCourseCard !== 'undefined' && NovaCourseCard.render)
    ? NovaCourseCard.render(c, { headingTag: 'h4', loading: 'lazy', sourceCta: 'related_course_card' })
    : `<div class="course-card" data-category="${c.academyId}" data-course-id="${c.id}"><div class="course-body"><h4 class="course-title"><a href="/course-detail.html?id=${encodeURIComponent(c.id)}">${escapeHTML(c.name)}</a></h4><p class="course-desc">${escapeHTML(c.shortDesc || '')}</p><div class="course-footer course-footer-stack"><div class="course-pricing course-pricing-row"><div><span class="price-current">₹${(c.price || 0).toLocaleString('en-IN')}</span></div></div><div class="course-card-actions"><a href="/course-detail.html?id=${encodeURIComponent(c.id)}" class="btn btn-primary btn-sm">View Course Details →</a></div></div></div></div>`
  ).join('').trim();
  if (window.NovaShortlist) window.NovaShortlist.enableCards(container);
}

/* ============================================================
   6. JSON-LD STRUCTURED DATA INJECTION (@graph)
   ============================================================ */
function injectCourseSchema(course, courseImg, canonicalUrl, detailData = null) {
  const existingScript = document.getElementById('ns-dynamic-course-schema');
  if (existingScript) existingScript.remove();

  const orgSchema = {
    "@type": "EducationalOrganization",
    "@id": "https://novaskills.in/#organization",
    "name": "Nova Skills",
    "url": "https://novaskills.in/",
    "logo": "https://novaskills.in/public/images/seo/og-banner.png?v=2026",
    "sameAs": [
      "https://www.facebook.com/NovaSkillsOfficial/",
      "https://www.instagram.com/NovaSkillsOfficial/",
      "https://www.linkedin.com/company/novaskillsofficial",
      "https://www.youtube.com/@novaskillsofficial",
      "https://x.com/NovaSkillsPro",
      "https://in.pinterest.com/novaskillsofficial/",
      "https://www.tumblr.com/blog/novaskillsofficial"
    ],
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "Nova Skills Institute Campus",
      "addressLocality": "Siddharth Nagar",
      "addressRegion": "Uttar Pradesh",
      "postalCode": "272153",
      "addressCountry": "IN"
    }
  };

  const breadcrumbSchema = {
    "@type": "BreadcrumbList",
    "@id": `${canonicalUrl}#breadcrumb`,
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://novaskills.in/"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": course.academy || "Academy",
        "item": `https://novaskills.in/academies/${getAcademySlug(course.academyId)}/`
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": course.name,
        "item": canonicalUrl
      }
    ]
  };

  let teachesSkills = [];
  if (detailData && Array.isArray(detailData.learning_outcomes) && detailData.learning_outcomes.length > 0) {
    teachesSkills = detailData.learning_outcomes.map(o => String(o).replace(/^ACHIEVE:\s*/i, '').trim());
  } else if (detailData && detailData.hands_on_tech && Array.isArray(detailData.hands_on_tech.core_tools)) {
    teachesSkills = detailData.hands_on_tech.core_tools.map(t => (t.tool || t.name || t));
  } else if (course.tools && course.tools.length > 0) {
    teachesSkills = course.tools;
  } else {
    teachesSkills = [course.name, course.academy, 'Practical Training', 'Industry Projects'];
  }

  const resolvedHours = (detailData && detailData.learning_hours) || course.learningHours || 40;
  const isoWorkload = `PT${resolvedHours}H`;

  const courseSchema = {
    "@type": "Course",
    "@id": `${canonicalUrl}#course`,
    "name": course.name,
    "description": course.shortDesc || course.fullDesc,
    "url": canonicalUrl,
    "image": courseImg,
    "courseCode": course.id,
    "inLanguage": "en",
    "educationalLevel": course.level || "Beginner to Professional",
    "courseMode": course.mode || "Hybrid",
    "educationalCredentialAwarded": "Professional Certificate of Completion by Nova Skills",
    "teaches": teachesSkills,
    ...(detailData && detailData.last_updated ? { "dateModified": detailData.last_updated } : {}),
    "provider": {
      "@type": "EducationalOrganization",
      "@id": "https://novaskills.in/#organization",
      "name": "Nova Skills",
      "url": "https://novaskills.in/"
    },
    "offers": {
      "@type": "Offer",
      "category": "Paid",
      "price": course.price || 0,
      "priceCurrency": "INR",
      "url": canonicalUrl,
      "availability": "https://schema.org/InStock"
    },
    "hasCourseInstance": {
      "@type": "CourseInstance",
      "courseMode": course.mode || "Hybrid",
      "duration": course.duration || "3 Months",
      "courseWorkload": isoWorkload,
      "instructor": {
        "@type": "Organization",
        "name": "Nova Skills Faculty & Industry Mentors"
      }
    }
  };

  if (detailData && detailData.modules && Array.isArray(detailData.modules)) {
    courseSchema.syllabusSections = detailData.modules.map(m => ({
      "@type": "Syllabus",
      "name": m.module_title,
      "description": m.module_purpose || m.what_you_will_learn
    }));
  }

  const graphItems = [orgSchema, breadcrumbSchema, courseSchema];

  // Ingest FAQPage Schema if FAQs exist
  if (detailData && detailData.faq && Array.isArray(detailData.faq) && detailData.faq.length > 0) {
    const builds = detailData.what_you_will_build || [];
    const faqSchema = {
      "@type": "FAQPage",
      "@id": `${canonicalUrl}#faq`,
      "mainEntity": detailData.faq.map((item, fIdx) => {
        let ans = item.answer;
        if (!ans && fIdx === 1 && builds.length > 0) {
          const bNames = builds.map(b => typeof b === 'object' ? (b.title || b.name || '') : b);
          ans = `You will build production-grade projects: ${bNames.slice(0, 2).join(' and ')}, resulting in portfolio-ready case studies rather than trivial homework exercises.`;
        }
        return {
          "@type": "Question",
          "name": item.question,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": ans
          }
        };
      })
    };
    graphItems.push(faqSchema);
  }

  const rootSchema = {
    "@context": "https://schema.org",
    "@graph": graphItems
  };

  const scriptTag = document.createElement('script');
  scriptTag.id = 'ns-dynamic-course-schema';
  scriptTag.type = 'application/ld+json';
  scriptTag.textContent = JSON.stringify(rootSchema, null, 2);
  document.head.appendChild(scriptTag);
}

/** Curricula store module assignments either as a string or as { title, description, deliverables } (NEW-19). */
function formatAssignmentText(assignment) {
  if (!assignment) return '';
  if (typeof assignment === 'string') return assignment;
  if (typeof assignment === 'object') {
    const parts = [assignment.title, assignment.description || assignment.task || assignment.brief].filter(Boolean);
    const deliverables = Array.isArray(assignment.deliverables) ? assignment.deliverables.filter(Boolean) : [];
    let text = parts.join(': ');
    if (deliverables.length) text += (text ? ' Deliverables: ' : 'Deliverables: ') + deliverables.join('; ');
    return text;
  }
  return String(assignment);
}

function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
