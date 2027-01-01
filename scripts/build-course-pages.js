
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const { renderCourseIcon, renderAcademyTagHtml } = require(path.join(ROOT_DIR, 'js', 'icon-system.js'));
const NovaCourseData = require(path.join(ROOT_DIR, 'js', 'course-data.js'));
const NovaCourseCard = require(path.join(ROOT_DIR, 'js', 'course-card.js'));
const NovaCredibility = require(path.join(ROOT_DIR, 'js', 'credibility-data.js'));
const NovaCourseFit = require(path.join(ROOT_DIR, 'js', 'course-fit.js'));
// Phase 04 course intelligence feeds the "Is this course right for you?" block and the alternatives.
const COURSE_INTEL = (() => {
  const map = {};
  try {
    const ci = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data', 'course-intelligence.json'), 'utf8'));
    (ci.courses || []).forEach(r => { if (r && r.identity && r.identity.courseId) map[r.identity.courseId] = r; });
  } catch (e) { /* intelligence optional: the block degrades to curriculum-only facts */ }
  return map;
})();
const { rewriteAssetVersions } = require(path.join(ROOT_DIR, 'lib', 'build', 'asset-versions.js'));
const FACTS = require(path.join(ROOT_DIR, 'lib', 'build', 'institutional-facts.js')).getPublicFacts();

const NS_COURSES = NovaCourseData.getPublishedCourses();
const NS_ACADEMIES = NovaCourseData.getAllAcademies();
const courseLookup = id => NS_COURSES.find(c => c.id === id) || null;
courseLookup.smartphoneFriendly = course => {
  const intelOf = c => COURSE_INTEL[c.id];
  const verifiedMobile = c => { const i = intelOf(c); const m = i && i.deviceAndSoftware && i.deviceAndSoftware.mobileCompatibility; return !!(m && m.value === true && m.evidence === 'VERIFIED'); };
  return NS_COURSES.find(c => c.id !== course.id && c.academyId === course.academyId && verifiedMobile(c)) || null;
};
const COURSE_ALIASES = NovaCourseData.COURSE_ID_ALIASES;

function isCourseDemoEligible(course) {
  return NovaCourseData.isCourseDemoEligible(course);
}

const COURSE_VISUALS_DATA = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'data', 'visual-assets', 'course-visuals.json'), 'utf8')
);

function buildStaticSectionVisualStripHtml(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return '\n      <div class="course-section-visual-strip">\n        <div class="course-section-visual-grid">\n          ' +
    items.map(item => `
            <figure class="course-section-visual-card${item.wide ? ' featured-wide' : ''}">
              <picture>
                <source media="(min-width: 768px)" srcset="${item.desktop}" type="image/webp" width="${item.width}" height="${item.height}" />
                <img src="${item.mobile}" alt="${escapeHTML(item.alt)}" width="${item.mobileWidth || item.width}" height="${item.mobileHeight || item.height}" loading="lazy" decoding="async" />
              </picture>
              <figcaption class="course-section-visual-caption">
                <span class="course-section-visual-tag">${escapeHTML(item.tag || 'PREVIEW')}</span>
                <h4>${escapeHTML(item.title || '')}</h4>
                <p>${escapeHTML(item.desc || '')}</p>
              </figcaption>
            </figure>
          `).join('') + '\n        </div>\n      </div>';
}

function buildStaticProjectShowcaseHtml(courseId) {
  const entry = COURSE_VISUALS_DATA.showcaseByCourse[courseId];
  if (!entry || !Array.isArray(entry.projects) || entry.projects.length === 0) return null;
  const featured = entry.projects.find(p => p.role === 'featured') || entry.projects[0];
  const supporting = entry.projects.filter(p => p !== featured);

  const renderCard = (proj, isFeatured) => `
      <div class="project-evidence-card${isFeatured ? ' project-card-featured' : ''}" id="card-${proj.id}">
        <div class="project-img-wrap${proj.faceSafe ? ' face-safe' : ''}" onclick="openProjectLightbox('${proj.id}')">
          <picture>
            <source media="(min-width: 1024px)" srcset="${proj.image.desktop}" type="image/webp" width="${proj.image.width}" height="${proj.image.height}" />
            <source media="(min-width: 641px)" srcset="${proj.image.card}" type="image/webp" width="${proj.image.width}" height="${proj.image.height}" />
            <img src="${proj.image.mobile}" alt="${escapeHTML(proj.image.alt)}" width="${proj.image.mobileWidth || proj.image.width}" height="${proj.image.mobileHeight || proj.image.height}" loading="lazy" decoding="async" />
          </picture>
          <span class="project-badge"><span class="project-badge-dot" aria-hidden="true"></span> ${escapeHTML(proj.badge)}</span>
          <button type="button" class="project-inspect-btn" onclick="event.stopPropagation(); openProjectLightbox('${proj.id}')" aria-label="Inspect Preview: ${escapeHTML(proj.title)}">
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
      </div>`;

  let inner = '<div class="project-showcase-grid">';
  if (featured) inner += renderCard(featured, true);
  if (supporting.length > 0) {
    inner += `<div class="project-subgrid${supporting.length === 1 ? ' single-item' : ''}">`;
    supporting.forEach(p => { inner += renderCard(p, false); });
    inner += '</div>';
  }
  inner += `
    <div class="project-showcase-cta">
      <div class="project-showcase-cta-text">
        <h3>${escapeHTML(entry.ctaHeading || 'Ready to Build Commercial Portfolio Projects Like This?')}</h3>
        <p>${escapeHTML(entry.ctaSubtitle || 'Experience our hands-on studio approach with personal mentor feedback before enrolling.')}</p>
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
    </div>`;
  inner += '</div>';

  return `<section class="container course-body-section" id="project-showcase-section" style="display:block;">
      <div class="section-header" style="text-align:left; margin-bottom:32px;">
        <span class="section-tag" id="showcase-tag">${escapeHTML(entry.sectionTag || 'CURRICULUM DEMONSTRATION')}</span>
        <h2 class="section-title">${entry.sectionTitle || 'See What You\'ll <span class="gradient-text">Learn to Create</span>'}</h2>
        <p class="section-subtitle" style="text-align:left; margin:0;" id="showcase-subtitle">${escapeHTML(entry.sectionSubtitle || '')}</p>
      </div>
      <div class="project-showcase-container" id="project-showcase-container">
        ${inner}
      </div>
    </section>`;
}

// Canonical data loaded via NovaCourseData (js/course-data.js)
const BATCHES = NS_ACADEMIES.map((a, idx) => ({
  batchNum: idx + 1,
  academyId: a.id,
  name: a.name
}));

const ACADEMY_SLUG_MAP = {
  'digital-marketing': 'digital-marketing',
  'ai': 'ai',
  'ai-academy': 'ai',
  'design': 'design',
  'design-academy': 'design',
  'programming': 'programming',
  'programming-academy': 'programming',
  'nocode': 'no-code-web',
  'nocode-academy': 'no-code-web',
  'no-code-web': 'no-code-web',
  'video': 'video-motion',
  'video-academy': 'video-motion',
  'video-motion': 'video-motion',
  '3d': '3d',
  '3d-academy': '3d',
  'career': 'career-freelancing',
  'career-academy': 'career-freelancing',
  'career-freelancing': 'career-freelancing',
  'communication': 'communication',
  'comm-academy': 'communication',
  'kids': 'kids-tech',
  'kids-tech': 'kids-tech',
  'creator': 'creator',
  'creator-academy': 'creator',
  'office': 'office-productivity',
  'office-academy': 'office-productivity',
  'office-productivity': 'office-productivity'
};

function getAcademySlug(id) {
  return ACADEMY_SLUG_MAP[id] || id || '';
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
  if (typeof str !== 'string') return String(str || '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCourseSeoTitle(course, detailData = null) {
  if (detailData && detailData.seo_title) {
    return detailData.seo_title;
  }
  let rawName = course.title || course.name || course.course_name || course.id;
  // If title has a dash/subtitle and is long, split on dash to preserve core subject
  if (rawName.includes('—')) {
    const mainPart = rawName.split('—')[0].trim();
    if (mainPart.length >= 5) rawName = mainPart;
  } else if (rawName.includes('–')) {
    const mainPart = rawName.split('–')[0].trim();
    if (mainPart.length >= 5) rawName = mainPart;
  }
  
  let candidate = `${rawName} Course | Nova Skills`;
  if (escapeHTML(candidate).length <= 60) return candidate;

  // If over 60, try shortTitle
  if (course.shortTitle) {
    let shortCandidate = `${course.shortTitle} Course | Nova Skills`;
    if (escapeHTML(shortCandidate).length <= 60) return shortCandidate;
    shortCandidate = `${course.shortTitle} | Nova Skills`;
    if (escapeHTML(shortCandidate).length <= 60) return shortCandidate;
  }

  // Fallback to rawName | Nova Skills
  if (escapeHTML(`${rawName} | Nova Skills`).length <= 60) {
    return `${rawName} | Nova Skills`;
  }

  // Word-boundary truncation keeping | Nova Skills
  const suffix = ' | Nova Skills';
  const targetMax = 60 - escapeHTML(suffix).length;
  const words = rawName.split(' ');
  let acc = '';
  for (const w of words) {
    const next = acc ? `${acc} ${w}` : w;
    if (escapeHTML(next).length > targetMax) break;
    acc = next;
  }
  if (acc && escapeHTML(`${acc}${suffix}`).length <= 60) {
    return `${acc}${suffix}`;
  }

  // Ultimate fallback
  let truncated = rawName;
  while (truncated.length > 0 && escapeHTML(`${truncated}...${suffix}`).length > 60) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...${suffix}`;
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
  const hours = course.learningHours || (detailData && detailData.learning_hours);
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

const CAMPUSES_PUBLIC = (FACTS.delivery && Array.isArray(FACTS.delivery.campuses)) ? FACTS.delivery.campuses : [];
if (!CAMPUSES_PUBLIC.length) throw new Error('build-course-pages: no publishable campus in institutional facts');
function buildCampusPostalAddress(c) { return { "@type": "PostalAddress", "streetAddress": c.streetAddress, "addressLocality": c.addressLocality, "addressRegion": c.addressRegion, "postalCode": c.postalCode, "addressCountry": c.addressCountry || "IN" }; }
function buildCourseSchema(course, canonicalUrl, detailData) {
  const orgSchema = {
    "@type": "EducationalOrganization",
    "@id": "https://novaskills.in/#organization",
    "name": "Nova Skills",
    "url": "https://novaskills.in/",
    "logo": "https://novaskills.in/public/images/seo/og-banner.png?v=2026",
    "sameAs": FACTS.social.profiles.slice(),
    "address": buildCampusPostalAddress(CAMPUSES_PUBLIC.find(c => c.headOffice) || CAMPUSES_PUBLIC[0]),
    "location": CAMPUSES_PUBLIC.map(c => {
      const place = { "@type": "Place", "name": `Nova Skills Campus — ${c.shortName}`, "address": buildCampusPostalAddress(c) };
      if (c.geo && c.geo.latitude) place.geo = { "@type": "GeoCoordinates", "latitude": c.geo.latitude, "longitude": c.geo.longitude };
      if (c.mapUrl) place.hasMap = c.mapUrl;
      return place;
    })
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
  if (course.id === 'ai-jewellery-design-cad-pro' && detailData && Array.isArray(detailData.learning_outcomes) && detailData.learning_outcomes.length > 0) {
    teachesSkills = detailData.learning_outcomes.map(o => String(o).replace(/^ACHIEVE:\s*/i, '').trim());
  } else if (detailData && detailData.hands_on_tech && Array.isArray(detailData.hands_on_tech.core_tools)) {
    teachesSkills = detailData.hands_on_tech.core_tools.map(t => (t.tool || t.name || t));
  } else if (course.tools && course.tools.length > 0) {
    teachesSkills = course.tools;
  } else {
    teachesSkills = [course.name, course.academy, 'Practical Training', 'Industry Projects'];
  }

  const ssrHours = course.learningHours || (detailData && (detailData.guidedHours || detailData.learning_hours)) || 40;
  const courseSchema = {
    "@type": "Course",
    "@id": `${canonicalUrl}#course`,
    "name": course.name,
    "description": (detailData && detailData.seo_description) || course.shortDesc || course.fullDesc,
    "url": canonicalUrl,
    "image": "https://novaskills.in/public/images/seo/og-banner.png?v=2026",
    "courseCode": course.id,
    "inLanguage": "en",
    "educationalLevel": course.level || "Beginner to Professional",
    "courseMode": course.mode || "Online",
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
      "courseMode": course.mode || "Online",
      "duration": course.duration || "3 Months",
      "instructor": {
        "@type": "Organization",
        "name": "Nova Skills Faculty & Industry Mentors"
      }
    }
  };

  if (detailData && detailData.modules && Array.isArray(detailData.modules)) {
    courseSchema.hasCourseInstance.courseWorkload = course.id === 'ai-jewellery-design-cad-pro' ? `PT${ssrHours}H` : `${ssrHours} Hours`;
    courseSchema.syllabusSections = detailData.modules.map(m => ({
      "@type": "Syllabus",
      "name": m.module_title,
      "description": m.module_purpose || (Array.isArray(m.what_you_will_learn) ? m.what_you_will_learn.join(', ') : m.what_you_will_learn)
    }));
  }

  const graphItems = [orgSchema, breadcrumbSchema, courseSchema];

  // Ingest FAQPage Schema if FAQs exist
  if (detailData && detailData.faq && Array.isArray(detailData.faq) && detailData.faq.length > 0) {
    const faqSchema = {
      "@type": "FAQPage",
      "@id": `${canonicalUrl}#faq`,
      "mainEntity": detailData.faq.map(item => ({
        "@type": "Question",
        "name": item.question || item.q,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": item.answer || item.a
        }
      }))
    };
    graphItems.push(faqSchema);
  }

  return {
    "@context": "https://schema.org",
    "@graph": graphItems
  };
}

function generateStaticCourseHtml(courseId, templateHtml) {
  const baseCourse = NS_COURSES.find(c => c.id === courseId);
  if (!baseCourse) {
    throw new Error(`Course not found in NS_COURSES: ${courseId}`);
  }

  let detailData = null;
  const canonicalCurPath = baseCourse.curriculumRef
    ? path.join(ROOT_DIR, 'data', baseCourse.curriculumRef)
    : path.join(ROOT_DIR, 'data', 'curricula', `${courseId}.json`);
  const legacyDetailPath = path.join(ROOT_DIR, 'data', 'courses', `${courseId}.json`);
  if (fs.existsSync(canonicalCurPath)) {
    detailData = JSON.parse(fs.readFileSync(canonicalCurPath, 'utf8'));
  } else if (fs.existsSync(legacyDetailPath)) {
    detailData = JSON.parse(fs.readFileSync(legacyDetailPath, 'utf8'));
  }

  // Preserve existing canonical public URL
  const canonicalUrl = `https://novaskills.in/course-detail.html?id=${encodeURIComponent(courseId)}`;
  const pageTitleText = getCourseSeoTitle(baseCourse, detailData);
  const metaDescText = (detailData && detailData.seo_description) || getCourseMetaDescription(baseCourse, detailData);

  // Compute pricing values
  const priceFormatted = `₹${(baseCourse.price || 0).toLocaleString('en-IN')}`;
  const hasDiscount = (typeof baseCourse.originalPrice === 'number' && baseCourse.originalPrice > baseCourse.price);
  const origPriceFormatted = hasDiscount ? `₹${baseCourse.originalPrice.toLocaleString('en-IN')}` : '';
  const discountPct = (baseCourse.originalPrice && baseCourse.originalPrice > baseCourse.price)
    ? `${Math.round(((baseCourse.originalPrice - baseCourse.price) / baseCourse.originalPrice) * 100)}% OFF`
    : '';

  const durationMonths = (typeof baseCourse.durationMonths === 'number' && baseCourse.durationMonths > 0)
    ? baseCourse.durationMonths
    : (parseInt(baseCourse.duration, 10) || 1);
  const taxDisclosure = (typeof NovaCourseData !== 'undefined' && typeof NovaCourseData.getGstDisclosure === 'function')
    ? NovaCourseData.getGstDisclosure(baseCourse)
    : 'The final payable amount, including any applicable taxes, will be clearly displayed before payment.';

  const durLower = (baseCourse.duration || '').toLowerCase();
  const isTier1 = durLower.includes('week') || durationMonths <= 1.5;
  const isTier3 = durationMonths >= 5;
  // Instalment plans are not provider-verified (pricing.installment.providerVerified is false everywhere): never state terms.
  let emiPrefix = '💳 Instalment options may be available — confirm with the admissions team';
  if (isTier1) {
    emiPrefix = '💳 One-time course enrollment fee';
  }
  const emiText = `${emiPrefix} · ${taxDisclosure}`;

  const acadSlug = getAcademySlug(baseCourse.academyId);
  const acadUrl = acadSlug ? `/academies/${acadSlug}/` : '/academies/';

  // Hours and project label (canonical NovaCourseData)
  const hours = baseCourse.learningHours || (detailData && (detailData.guidedHours || detailData.learning_hours)) || 40;
  const projectLabel = NovaCourseData.getCourseProjectLabel(baseCourse);

  // Render Meta Badges
  const metaBadgesHtml = `
    <div class="course-meta-item"><span class="meta-icon">⏱️</span> Duration: ${baseCourse.duration || 'Flexible'} (${hours} Hours)</div>
    <div class="course-meta-item"><span class="meta-icon">📶</span> Level: ${baseCourse.level || 'Beginner'}</div>
    <div class="course-meta-item"><span class="meta-icon">💻</span> Mode: ${baseCourse.mode || 'Online'}</div>
    <div class="course-meta-item"><span class="meta-icon">🚀</span> ${projectLabel}</div>
    ${baseCourse.academyId === 'kids-tech'
      ? '<div class="course-meta-item"><span class="meta-icon">🌟</span> Junior Project Showcase & Certificate</div>'
      : (baseCourse.placementSupport
          ? '<div class="course-meta-item" style="color:var(--green-light); font-weight:700;"><span class="meta-icon">🎯</span> Placement Assistance Included</div>'
          : '<div class="course-meta-item"><span class="meta-icon">💼</span> Practical Portfolio & Capstone Support</div>')}
  `.trim();

  // Credibility row: no course-level star rating is published until the owner confirms the review source
  // (data/institutional-facts.json → reviews). Genuine student feedback stays in the testimonials section.
  const courseTestimonials = NovaCredibility.getCourseTestimonials(baseCourse.id);
  let ratingRowHtml;
  if (courseTestimonials && courseTestimonials.length > 0) {
    ratingRowHtml = `
    <span class="rating-stars" style="color:var(--teal);">💬</span>
    <span class="rating-num" style="color:var(--teal);">Student Feedback</span>
    <span class="rating-count"><a href="#testimonials-slot" style="color:inherit;">Read learner experiences</a></span>
    <span class="student-count">• Portfolio Capstone Included</span>
  `.trim();
  } else {
    ratingRowHtml = `
    <span class="rating-stars" style="color:var(--teal);">🛡️</span>
    <span class="rating-num" style="color:var(--teal);">Project-Based Curriculum</span>
    <span class="rating-count">• Verifiable Certificate</span>
  `.trim();
  }

  // Render Thumb
  const thumbHtml = renderCourseIcon(baseCourse.icon || baseCourse, { fontSize: '4rem', filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.3))' });

  // Advisory Banner (MERGE notice)
  let advisoryHtml = '';
  if (baseCourse.courseType === 'MERGE' || (detailData && detailData.course_type === 'MERGE')) {
    advisoryHtml = `
      <div class="course-advisory-banner">
        <span class="advisory-icon">🔄</span>
        <div class="advisory-content">
          <h4>Curriculum Integration Pathway Notice</h4>
          <p>
            This program is an integrated specialization module. If you are seeking complete career mastery,
            this entire curriculum is also included in our flagship career track:
            <a href="/course-detail.html?id=dm-mastery" class="advisory-link">Explore Parent Career Program →</a>
          </p>
        </div>
      </div>
    `.trim();
  }

  // Program Overview
  let overviewHtml = '';
  if (detailData && detailData.overview) {
    const answerHtml = detailData.overview.answer_summary
      ? `<p style="font-size:1.0625rem; font-weight:600; color:var(--navy); background:rgba(5,153,168,0.06); border-left:4px solid var(--teal); padding:14px 18px; border-radius:0 10px 10px 0; margin-bottom:20px; line-height:1.65;">${escapeHTML(detailData.overview.answer_summary)}</p>`
      : '';
    if (Array.isArray(detailData.overview.paragraphs) && detailData.overview.paragraphs.length > 0) {
      overviewHtml = (
        answerHtml +
        detailData.overview.paragraphs.map((p, idx) =>
          `<p style="${idx === detailData.overview.paragraphs.length - 1 ? 'margin-bottom:0;' : 'margin-bottom:16px;'}">${escapeHTML(p)}</p>`
        ).join('')
      ).trim();
    } else {
      overviewHtml = `
        ${answerHtml}
        <p style="font-size:1.15rem; font-weight:700; color:var(--navy); margin-bottom:14px; line-height:1.5;">
          ${escapeHTML(detailData.overview.positioning || baseCourse.positioning || '')}
        </p>
        <p style="margin-bottom:16px;">${escapeHTML(detailData.overview.short_description || baseCourse.shortDesc || '')}</p>
        <p style="margin-bottom:0;">
          Designed and delivered by senior practitioners, this curriculum delivers deep practical execution through
          <strong>${escapeHTML(projectLabel)}</strong>, live interactive labs,
          code/design critiques, and commercial delivery standards.
        </p>
      `.trim();
    }
  }

  // Why Learn Now
  let whyNowHtml = '';
  if (detailData && detailData.why_now) {
    whyNowHtml = `
      <div class="why-now-card">
        <div class="why-now-header">
          <span>⚡</span>
          <span>Why Learn This Now?</span>
          <span class="why-now-badge">2026/27 Industry Shift</span>
        </div>
        <p class="why-now-text">${escapeHTML(detailData.why_now.industry_shift || '')}</p>
        ${(detailData.why_now.ai_impact || detailData.why_now.business_demand) ? `<p class="why-now-text" style="margin-top:10px; margin-bottom:0;">${escapeHTML(detailData.why_now.ai_impact || detailData.why_now.business_demand)}</p>` : ''}
      </div>
    `.trim();
  }

  // Target Audience & Prerequisites
  let audienceHtml = '';
  if (detailData && detailData.target_audience) {
    let bestFor = Array.isArray(detailData.target_audience.best_for) ? detailData.target_audience.best_for : (detailData.target_audience.best_for ? [detailData.target_audience.best_for] : []);
    let notFor = Array.isArray(detailData.target_audience.not_for) ? detailData.target_audience.not_for : (detailData.target_audience.not_for ? [detailData.target_audience.not_for] : []);
    audienceHtml = `
      <div class="audience-grid">
        ${bestFor.length > 0 ? `
        <div class="audience-card best-for">
          <h3><span style="color:var(--green)">✓</span> Ideal For (Best For)</h3>
          <ul class="audience-list">
            ${bestFor.map(item => `<li><span class="bullet-icon">✓</span><span>${escapeHTML(item)}</span></li>`).join('')}
          </ul>
        </div>` : ''}
        ${notFor.length > 0 ? `
          <div class="audience-card not-for">
            <h3><span style="color:var(--orange)">✕</span> Who Is This NOT For</h3>
            <ul class="audience-list">
              ${notFor.map(item => `<li><span class="bullet-icon">✕</span><span>${escapeHTML(item)}</span></li>`).join('')}
            </ul>
          </div>
        ` : ''}
      </div>
    `.trim();
  }

  let prereqHtml = '';
  if (detailData && detailData.prerequisites) {
    prereqHtml = `
      <div class="prerequisites-box">
        <div class="prereq-item">
          <h4>Required Prerequisites</h4>
          <p>${escapeHTML(detailData.prerequisites.required || 'Basic computer literacy and internet access.')}</p>
        </div>
        <div class="prereq-item">
          <h4>Recommended Background</h4>
          <p>${escapeHTML(detailData.prerequisites.recommended || 'Curiosity and enthusiasm for hands-on project creation.')}</p>
        </div>
      </div>
    `.trim();
  }

  // Learning Outcomes
  let outcomesHtml = '';
  if (detailData && detailData.learning_outcomes) {
    outcomesHtml = `
      <div class="outcomes-grid">
        ${detailData.learning_outcomes.map(outcome => {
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
    `.trim();
  }

  // Curriculum Accordion

  // Specialization Tracks Pre-rendering
  let specTracksHtml = '';
  let showSpecSection = false;
  if (detailData && detailData.specialization_selector_config) {
    showSpecSection = true;
    const cfg = detailData.specialization_selector_config;
    specTracksHtml = `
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
        ${cfg.paths.map((p, idx) => `
          <div class="specialization-track-card specialization-selector-card"
               role="radio"
               aria-checked="false"
               tabindex="0"
               data-path-id="${p.id}">
            <div class="track-badge-row" style="display:flex; justify-content:space-between; align-items:center;">
              <span class="track-pill">${escapeHTML(p.path_code)}</span>
              <span class="track-focus-badge" style="background:rgba(5, 153, 168, 0.15); color:var(--teal);">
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
              <button type="button" class="btn btn-outline btn-block select-path-btn" style="width:100%; font-weight:700;">
                Select Pathway →
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (detailData && !detailData.specialization_selector_config && Array.isArray(detailData.specialization_tracks) && detailData.specialization_tracks.length > 0 && courseId === 'ai-jewellery-design-cad-pro') {
    showSpecSection = true;
    specTracksHtml = `
      <div class="specialization-tracks-grid">
        ${detailData.specialization_tracks.map((track, tIdx) => `
          <div class="specialization-track-card ${tIdx === 1 ? 'featured-track' : ''}">
            <div class="track-badge-row">
              <span class="track-pill">${escapeHTML(track.track || `Track ${tIdx + 1}`)}</span>
              <span class="track-focus-badge">${escapeHTML(track.badge || 'FOCUS TRACK')}</span>
            </div>
            <div class="track-title">${escapeHTML(track.title || '')}</div>
            <p class="track-focus-text">${escapeHTML(track.focus || '')}</p>
            ${track.modules_ref ? `<div class="track-ideal-for"><strong>Scope:</strong> ${escapeHTML(track.modules_ref)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    `.trim();
  }

  let curriculumHtml = '';
  if (detailData && detailData.modules && Array.isArray(detailData.modules)) {
    const startAllCollapsed = courseId === 'ai-jewellery-design-cad-pro';
    curriculumHtml = detailData.modules.map((mod, idx) => {
      const isOpenInit = !startAllCollapsed && idx === 0;
      return `
      <div class="curriculum-module ${isOpenInit ? 'open' : ''}">
        <div class="curriculum-module-header" role="button" tabindex="0" aria-expanded="${isOpenInit}" ${NovaCourseFit.moduleAttrs(courseId, idx).headerAttrs}>
          <span class="module-label">${String(mod.module_number || 'Module ' + (idx + 1)).replace(/^Module\s*/i, 'Module ')}</span>
          <span class="module-title">${escapeHTML(mod.module_title || mod.title || 'Module Overview')}</span>
          <span class="module-lessons-count">${Array.isArray(mod.lessons) ? mod.lessons.length : (typeof mod.lessons === "number" ? mod.lessons : (mod.lesson_count || (Array.isArray(mod.topics) ? mod.topics.length : 4)))} Lessons</span>
          <span class="module-chevron">⌄</span>
        </div>
        <div class="curriculum-module-body" ${NovaCourseFit.moduleAttrs(courseId, idx).bodyAttrs}>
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

          ${Array.isArray(mod.topics) && mod.topics.length > 0 ? `
              <div class="module-topics-list" style="margin: 12px 0 16px 0; padding: 12px 16px; background: rgba(0, 70, 114, 0.03); border-radius: 8px; border: 1px solid rgba(0, 70, 114, 0.08);">
                <strong style="font-size: 0.84rem; color: var(--navy); text-transform: uppercase; letter-spacing: 0.05em; display: block; margin-bottom: 8px;">Key Topics Covered (${mod.topics.length}):</strong>
                <ul style="margin: 0 0 0 16px; padding: 0; list-style-type: disc; font-size: 0.85rem; line-height: 1.6; color: var(--text-secondary);">
                  ${mod.topics.map(t => `<li>${escapeHTML(t)}</li>`).join("")}
                </ul>
              </div>
            ` : ""}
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
    `;}).join('').trim();
  }

  // Tools
  let toolsHtml = '';
  if (detailData && detailData.hands_on_tech) {
    const core = detailData.hands_on_tech.core_tools || [];
    const supp = detailData.hands_on_tech.supporting_tools || [];
    const emerging = detailData.hands_on_tech.emerging_tools || [];
    toolsHtml = `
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
    `.trim();
  }

  // Projects
  let projectsHtml = '';
  let builds = [];
  if (detailData) {
    if (Array.isArray(detailData.what_you_will_build)) {
      builds = detailData.what_you_will_build;
    } else if (detailData.what_you_will_build && Array.isArray(detailData.what_you_will_build.capstone_options)) {
      builds = detailData.what_you_will_build.capstone_options;
    } else if (Array.isArray(detailData.portfolio)) {
      builds = detailData.portfolio;
    } else if (Array.isArray(detailData.portfolio_projects)) {
      builds = detailData.portfolio_projects;
    } else if (Array.isArray(detailData.core_projects)) {
      builds = detailData.core_projects;
    }
  }
  if (builds.length > 0) {
    const deliverables = (detailData && detailData.final_deliverables) || [];
    const isStructured = (baseCourse && baseCourse.id === 'ai-assisted-full-stack-web-development') ||
      (detailData && (detailData.portfolioStructure || (detailData.course_id === 'ai-assisted-full-stack-web-development')));

    if (isStructured && builds.length === 8) {
      const commonBuilds = builds.slice(0, 4);
      const specBuilds = builds.slice(4, 7);
      const capstoneBuild = builds[7];

      const renderCard = (b, defaultBadge, extraClass = '') => {
        const bTitle = (typeof b === 'object' && b !== null) ? (b.title || b.project_title || b.name || '') : String(b);
        const isCap = bTitle.toLowerCase().includes('capstone') || (typeof b === 'object' && b.type === 'capstone');
        const bBadge = (typeof b === 'object' && b !== null && b.badge) ? b.badge : defaultBadge;
        const bDesc = (typeof b === 'object' && b !== null) ? (b.client_brief || b.description || b.business_brief || '') : '';
        const bDeliverable = (typeof b === 'object' && b !== null && Array.isArray(b.deliverables))
          ? b.deliverables[0]
          : ((typeof b === 'object' && b !== null && b.deliverables) ? b.deliverables : (deliverables[0] || 'Production ready asset in student portfolio'));

        return `
          <div class="portfolio-project-card ${isCap ? 'capstone' : ''} ${extraClass}">
            <span class="project-tag-badge">${escapeHTML(bBadge)}</span>
            <div class="project-card-title">${escapeHTML(bTitle)}</div>
            <p class="project-card-desc">
              ${escapeHTML(bDesc)}
            </p>
            <div class="project-deliverable-badge">
              <span>📁</span> Deliverable: ${escapeHTML(bDeliverable)}
            </div>
          </div>
        `;
      };

      projectsHtml = `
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
      projectsHtml = `
      <div class="projects-suite-grid">
        ${builds.map((b, bIdx) => {
          const bTitle = (typeof b === 'object' && b !== null) ? (b.title || b.name || '') : String(b);
          const isCapstone = bTitle.toLowerCase().includes('capstone');
          const bDesc = (typeof b === 'object' && b !== null) ? (b.description || b.business_brief || '') : (detailData.modules?.[bIdx]?.assignment || detailData.modules?.[bIdx]?.hands_on_practice || 'Built to professional standards, verified through peer critique and mentor review.');
          const bDeliverable = (typeof b === 'object' && b !== null && Array.isArray(b.deliverables)) ? b.deliverables[0] : (deliverables[bIdx] || 'Production ready asset in student portfolio');
          return `
            <div class="portfolio-project-card ${isCapstone ? 'capstone' : ''}">
              <span class="project-tag-badge">${isCapstone ? 'Enterprise Capstone Project' : `Production Project ${bIdx + 1}`}</span>
              <div class="project-card-title">${escapeHTML(bTitle)}</div>
              <p class="project-card-desc">
                ${escapeHTML(bDesc)}
              </p>
              <div class="project-deliverable-badge">
                <span>📁</span> Deliverable: ${escapeHTML(bDeliverable)}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `.trim();
    }
  }

  // Domain Mentors
  const mentorsHtml = NovaCredibility.renderMentorCardsForCourse(baseCourse.academyId, detailData?.custom_mentors);

  // Testimonials
  const testimonialsHtml = NovaCredibility.renderTestimonialsSectionForCourse(baseCourse.id, baseCourse.name, { hide: Boolean(detailData?.hideStudentExperience) });

  // Boundaries
  let boundariesHtml = '';
  const notCoveredText = detailData ? (Array.isArray(detailData.not_covered) ? detailData.not_covered.filter(Boolean).join(' ') : String(detailData.not_covered || '').trim()) : '';
  if (notCoveredText) {
    boundariesHtml = `
      <div class="course-boundaries-card">
        <div class="boundaries-header">
          <span>🎯</span>
          <span>Clear Boundaries: What This Course Focuses On &amp; What Is NOT Covered</span>
        </div>
        <p class="boundaries-text">${escapeHTML(notCoveredText)}</p>
      </div>
    `.trim();
  }

  // FAQs
  let faqHtml = '';
  if (detailData && detailData.faq && Array.isArray(detailData.faq)) {
    let buildsArray = [];
    if (Array.isArray(detailData.what_you_will_build)) buildsArray = detailData.what_you_will_build;
    else if (detailData.what_you_will_build && Array.isArray(detailData.what_you_will_build.capstone_options)) buildsArray = detailData.what_you_will_build.capstone_options;
    else if (Array.isArray(detailData.portfolio)) buildsArray = detailData.portfolio;
    const buildTitles = buildsArray.map(b => (typeof b === 'object' && b !== null) ? (b.title || b.name || '') : String(b));
    faqHtml = detailData.faq.map((item, fIdx) => {
      // Some curricula use short keys (q/a) for FAQ entries (archviz-mastery, microsoft-copilot, tally-gst)
      const question = item.question || item.q || '';
      let answer = item.answer || item.a || (buildTitles.length > 0 ? `You will build production-grade projects: ${buildTitles.slice(0, 2).join(' and ')}, resulting in portfolio-ready case studies.` : '');
      return `
        <div class="faq-item">
          <button class="faq-question" aria-expanded="${fIdx === 0 ? 'true' : 'false'}">
            <span>${escapeHTML(question)}</span>
            <span class="faq-icon">${fIdx === 0 ? '−' : '+'}</span>
          </button>
          <div class="faq-answer" ${fIdx === 0 ? '' : 'hidden'}>
            <p>${escapeHTML(answer)}</p>
          </div>
        </div>
      `;
    }).join('').trim();
  }

  // Related Courses (3 courses)
  let relatedCourses = [];
  const preferredRelIds = detailData?.next_learning_path?.related_program_ids;
  if (Array.isArray(preferredRelIds) && preferredRelIds.length > 0) {
    relatedCourses = preferredRelIds.map(id => NS_COURSES.find(c => c.id === id)).filter(Boolean).slice(0, 3);
  }
  if (relatedCourses.length < 3) {
    const fallback = NS_COURSES.filter(c => c.id !== baseCourse.id && c.academyId === baseCourse.academyId && !relatedCourses.some(r => r.id === c.id));
    relatedCourses = [...relatedCourses, ...fallback].slice(0, 3);
  }
  let relatedHtml = relatedCourses.map(c => NovaCourseCard.render(c, {
    headingTag: 'h3', loading: 'lazy', sourceCta: 'related_course_card',
    deps: { courseData: NovaCourseData, icons: { renderCourseIcon, renderAcademyTagHtml } }
  })).join('').trim();

  // Build JSON-LD Schema
  const schemaObj = buildCourseSchema(baseCourse, canonicalUrl, detailData);
  const schemaScriptTag = `<script type="application/ld+json" id="ns-dynamic-course-schema">\n${JSON.stringify(schemaObj, null, 2)}\n  </script>`;

  // Perform DOM replacements in master template using robust regex
  let html = templateHtml;

  // Title
  html = html.replace(/<title id="page-title">[\s\S]*?<\/title>/i, `<title id="page-title">${escapeHTML(pageTitleText)}</title>`);

  // Meta Description
  html = html.replace(/<meta\s+name="description"\s+id="page-meta-desc"\s+content="[\s\S]*?"\s*\/>/i, `<meta name="description" id="page-meta-desc" content="${escapeHTML(metaDescText)}" />`);

  // Canonical
  html = html.replace(/<link\s+rel="canonical"\s+id="page-canonical"\s+href="[\s\S]*?"\s*\/>/i, `<link rel="canonical" id="page-canonical" href="${canonicalUrl}" />`);

  // Remove the dynamic canonical script in pre-rendered page to prevent URL overriding
  html = html.replace(/<script>\s*\(function\(\)\s*\{\s*try\s*\{\s*var params = new URLSearchParams[\s\S]*?<\/script>/i, '');

  // Meta tags for Course ID and Pre-rendered flag
  const metaCourseTags = `  <meta name="course-id" content="${escapeHTML(courseId)}" />\n  <meta name="prerendered" content="true" />`;
  html = html.replace(/<!-- Canonical Link -->/i, `<!-- Canonical Link -->\n${metaCourseTags}`);

  // Open Graph
  html = html.replace(/<meta\s+property="og:url"\s+id="og-url"\s+content="[\s\S]*?"\s*\/>/i, `<meta property="og:url" id="og-url" content="${canonicalUrl}" />`);
  html = html.replace(/<meta\s+property="og:title"\s+id="og-title"\s+content="[\s\S]*?"\s*\/>/i, `<meta property="og:title" id="og-title" content="${escapeHTML(pageTitleText)}" />`);
  html = html.replace(/<meta\s+property="og:description"\s+id="og-desc"\s+content="[\s\S]*?"\s*\/>/i, `<meta property="og:description" id="og-desc" content="${escapeHTML(metaDescText)}" />`);
  html = html.replace(/<meta\s+property="og:image:alt"\s+id="og-image-alt"\s+content="[\s\S]*?"\s*\/>/i, `<meta property="og:image:alt" id="og-image-alt" content="${escapeHTML(pageTitleText)}" />`);

  // Twitter
  html = html.replace(/<meta\s+name="twitter:title"\s+id="tw-title"\s+content="[\s\S]*?"\s*\/>/i, `<meta name="twitter:title" id="tw-title" content="${escapeHTML(pageTitleText)}" />`);
  html = html.replace(/<meta\s+name="twitter:description"\s+id="tw-desc"\s+content="[\s\S]*?"\s*\/>/i, `<meta name="twitter:description" id="tw-desc" content="${escapeHTML(metaDescText)}" />`);
  html = html.replace(/<meta\s+name="twitter:image:alt"\s+id="tw-image-alt"\s+content="[\s\S]*?"\s*\/>/i, `<meta name="twitter:image:alt" id="tw-image-alt" content="${escapeHTML(pageTitleText)}" />`);

  // Inject Schema.org JSON-LD before </head>
  html = html.replace('</head>', `  ${schemaScriptTag}\n</head>`);

  // Breadcrumbs: Fix Home link to root '/'
  html = html.replace(/<a\s+href="index\.html">Home<\/a>/i, '<a href="/">Home</a>');
  html = html.replace(/<a\s+href="\/courses\.html"\s+id="breadcrumb-academy-link">Courses<\/a>/i, `<a href="${acadUrl}" id="breadcrumb-academy-link">${escapeHTML(baseCourse.academy)}</a>`);
  html = html.replace(/<span\s+id="breadcrumb-course-name">[\s\S]*?<\/span>/i, `<span id="breadcrumb-course-name">${escapeHTML(baseCourse.name)}</span>`);

  // Academy Tag
  const editionBadgeHtml = (detailData && (detailData.edition || detailData.last_updated) && courseId === 'ai-jewellery-design-cad-pro')
    ? `<span style="display:inline-block;padding:2px 10px;border-radius:999px;background:rgba(5,153,168,0.16);border:1px solid rgba(5,153,168,0.35);color:#75d766;font-size:0.72rem;font-weight:700;white-space:nowrap;">${escapeHTML(detailData.edition || '2027 Edition')}${detailData.last_updated ? ` · Updated ${escapeHTML(detailData.last_updated)}` : ''}</span>`
    : '';
  const academyTagStyle = editionBadgeHtml ? ' style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px;"' : '';
  html = html.replace(/<div\s+class="course-detail-academy-tag"\s+id="detail-academy-tag">[\s\S]*?<\/div>/i, `<div class="course-detail-academy-tag" id="detail-academy-tag"${academyTagStyle}>\n            <a href="${acadUrl}" style="color:inherit; text-decoration:none; display:inline-flex; align-items:center; gap:6px; white-space:nowrap;">${renderAcademyTagHtml(baseCourse.academyId || baseCourse.academy)}</a>${editionBadgeHtml}\n          </div>`);

  // Detail Title (H1)
  html = html.replace(/<h1\s+class="course-detail-title"\s+id="detail-title">[\s\S]*?<\/h1>/i, `<h1 class="course-detail-title" id="detail-title">${escapeHTML(baseCourse.name)}</h1>`);

  // Detail Desc (use detailData.tagline when present on new Jewellery CAD program)
  const heroDescText = (courseId === 'ai-jewellery-design-cad-pro' && detailData && detailData.tagline) ? detailData.tagline : (baseCourse.positioning || baseCourse.shortDesc);
  html = html.replace(/<p\s+class="course-detail-desc"\s+id="detail-desc">[\s\S]*?<\/p>/i, `<p class="course-detail-desc" id="detail-desc">${escapeHTML(heroDescText)}</p>`);

  // Detail Meta
  html = html.replace(/<div\s+class="course-detail-meta"\s+id="detail-meta">[\s\S]*?<\/div>/i, `<div class="course-detail-meta" id="detail-meta">\n            ${metaBadgesHtml}\n          </div>`);

  // Rating Row
  html = html.replace(/<div\s+class="course-rating-row"\s+id="detail-rating-row">[\s\S]*?<\/div>/i, `<div class="course-rating-row" id="detail-rating-row">\n            ${ratingRowHtml}\n          </div>`);

  // Enroll Card Thumb
  html = html.replace(/<div\s+class="course-card-thumb"\s+id="detail-card-thumb">[\s\S]*?<\/div>/i, `<div class="course-card-thumb" id="detail-card-thumb" style="background:${baseCourse.color || 'var(--grad-hero)'};">\n            ${thumbHtml}\n          </div>`);

  // Enroll Card Pricing
  const origPriceHtml = origPriceFormatted
    ? `<span class="enroll-original" id="detail-original-price">${origPriceFormatted}</span>`
    : `<span class="enroll-original" id="detail-original-price" style="display:none;"></span>`;
  const discountHtml = discountPct
    ? `<span class="enroll-discount" id="detail-discount">${discountPct}</span>`
    : `<span class="enroll-discount" id="detail-discount" style="display:none;"></span>`;

  const pricingBlockHtml = `<div class="course-card-pricing">\n              <span class="enroll-price" id="detail-price">${priceFormatted}</span>\n              ${origPriceHtml}\n              ${discountHtml}\n            </div>`;
  html = html.replace(/<div\s+class="course-card-pricing">[\s\S]*?<\/div>/i, pricingBlockHtml);
  html = html.replace(/<p\s+class="enroll-emi"\s+id="detail-emi">[\s\S]*?<\/p>/i, `<p class="enroll-emi" id="detail-emi">${emiText}</p>`);

  // Advisory Banner
  if (advisoryHtml) {
    html = html.replace(/<div\s+class="container"\s+id="course-advisory-container"><\/div>/i, `<div class="container" id="course-advisory-container">\n      ${advisoryHtml}\n    </div>`);
  }

  // Overview
  if (overviewHtml) {
    html = html.replace(/<div\s+id="overview-content"[\s\S]*?<\/div>/i, `<div id="overview-content" style="font-size:1.0625rem; line-height:1.8; color:var(--text-secondary); max-width:860px; margin-bottom:24px;">\n        ${overviewHtml}\n      </div>`);
  }

  // Why Learn Now
  if (whyNowHtml) {
    html = html.replace(/<div\s+id="why-now-container"[\s\S]*?<\/div>/i, `<div id="why-now-container" style="max-width:860px; display:block;">\n        ${whyNowHtml}\n      </div>`);
  }

  // Target Audience & Prerequisites
  if (audienceHtml) {
    html = html.replace(/<div\s+id="audience-container"[\s\S]*?<\/div>/i, `<div id="audience-container" style="max-width:860px;">\n        ${audienceHtml}\n      </div>`);
  }
  if (prereqHtml) {
    html = html.replace(/<div\s+id="prerequisites-container"[\s\S]*?<\/div>/i, `<div id="prerequisites-container" style="max-width:860px;">\n        ${prereqHtml}\n      </div>`);
  }

  // Outcomes
  if (outcomesHtml) {
    html = html.replace(/<div\s+id="outcomes-container"[\s\S]*?<\/div>/i, `<div id="outcomes-container" style="max-width:860px;">\n        ${outcomesHtml}\n      </div>`);
  }

  // Curriculum
  if (showSpecSection && specTracksHtml) {
    html = html.replace(
      /<section class="container course-body-section" id="specialization-tracks-section" style="display:none;">[\s\S]*?<div id="specialization-tracks-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
      `<section class="container course-body-section" id="specialization-tracks-section" style="display:block;">
      <div class="section-header" style="text-align:left; margin-bottom:32px;">
        <span class="section-tag">CAREER SPECIALIZATION</span>
        <h2 class="section-title">Choose Your Specialization</h2>
      </div>
      <div id="specialization-tracks-container" style="max-width:860px;">
        ${specTracksHtml}
      </div>
    </section>`
    );
  }

  if (curriculumHtml) {
    html = html.replace(/<div\s+class="curriculum-modules"\s+id="curriculum-container"[\s\S]*?<\/div>/i, `<div class="curriculum-modules" id="curriculum-container" style="max-width:860px;">\n        ${curriculumHtml}\n      </div>`);
  }

  // Tools
  if (toolsHtml) {
    html = html.replace(/<div\s+id="tools-container"[\s\S]*?<\/div>/i, `<div id="tools-container" style="max-width:860px;">\n        ${toolsHtml}\n      </div>`);
  }

  // Projects
  if (projectsHtml) {
    html = html.replace(/<div\s+id="projects-container"[\s\S]*?<\/div>/i, `<div id="projects-container" style="max-width:860px;">\n        ${projectsHtml}\n      </div>`);
  }

  // Static Project Showcase & Section Visual Strips (IMG-050..IMG-075)
  const showcaseStaticHtml = buildStaticProjectShowcaseHtml(courseId);
  if (showcaseStaticHtml) {
    html = html.replace(/<section class="container course-body-section" id="project-showcase-section" style="display:none;">[\s\S]*?<\/section>/i, showcaseStaticHtml);
  }
  const secVisuals = COURSE_VISUALS_DATA.sectionVisualsByCourse[courseId];
  if (secVisuals) {
    if (secVisuals.overview && secVisuals.overview.length) {
      html = html.replace(/(<section class="container course-body-section" id="overview-section">[\s\S]*?)(<\/section>)/i, (_, body, close) => body + buildStaticSectionVisualStripHtml(secVisuals.overview) + '\n    ' + close);
    }
    if (secVisuals.buildOutcomes && secVisuals.buildOutcomes.length) {
      html = html.replace(/<section class="container course-body-section" id="build-outcomes-section" style="display:none;">([\s\S]*?<div id="build-outcomes-container"[^>]*>)([\s\S]*?)(<\/div>\s*<\/section>)/i, (_, head, inner, tail) => '<section class="container course-body-section" id="build-outcomes-section" style="display:block;">' + head + inner + buildStaticSectionVisualStripHtml(secVisuals.buildOutcomes) + tail);
    }
    if (secVisuals.curriculum && secVisuals.curriculum.length) {
      html = html.replace(/(<section class="container course-body-section" id="curriculum-section">[\s\S]*?)(<\/section>)/i, (_, body, close) => body + buildStaticSectionVisualStripHtml(secVisuals.curriculum) + '\n    ' + close);
    }
    if (secVisuals.tools && secVisuals.tools.length) {
      html = html.replace(/(<section class="container course-body-section" id="tools-section">[\s\S]*?)(<\/section>)/i, (_, body, close) => body + buildStaticSectionVisualStripHtml(secVisuals.tools) + '\n    ' + close);
    }
    if (secVisuals.projects && secVisuals.projects.length) {
      html = html.replace(/(<section class="container course-body-section" id="projects-section">[\s\S]*?)(<\/section>)/i, (_, body, close) => body + buildStaticSectionVisualStripHtml(secVisuals.projects) + '\n    ' + close);
    }
  }

  // Mentors
  html = html.replace(/<div\s+class="mentors-grid"\s+id="mentors-container">[\s\S]*?<\/section>/i, `<div class="mentors-grid" id="mentors-container">\n        ${mentorsHtml}\n      </div>\n    </section>`);

  // Testimonials
  if (testimonialsHtml) {
    if (html.includes('id="testimonials-slot"')) {
      html = html.replace(/<div\s+id="testimonials-slot">[\s\S]*?<\/div>/i, testimonialsHtml);
    } else {
      html = html.replace(/<!-- REVIEWS \/ TESTIMONIALS -->[\s\S]*?<section\s+class="container\s+course-body-section"\s+id="testimonials-section">[\s\S]*?<\/section>/i, `<!-- REVIEWS / TESTIMONIALS -->\n    ${testimonialsHtml}`);
    }
  } else {
    html = html.replace(/<div\s+id="testimonials-slot">[\s\S]*?<\/div>/i, '');
    html = html.replace(/<!-- REVIEWS \/ TESTIMONIALS -->[\s\S]*?<section\s+class="container\s+course-body-section"\s+id="testimonials-section">[\s\S]*?<\/section>/i, '');
  }

  // Boundaries
  if (boundariesHtml) {
    html = html.replace(/<div\s+id="boundaries-container"[\s\S]*?<\/div>/i, `<div id="boundaries-container" style="max-width:860px;">\n        ${boundariesHtml}\n      </div>`);
  }

  // Phase 05D: conversion blocks generated from verified data (same module as the runtime)
  const fitAnalysis = NovaCourseFit.analyse(baseCourse, COURSE_INTEL[baseCourse.id] || null, detailData, courseLookup);
  html = html.replace(/<div\s+class="course-hero-ctas"\s+id="detail-hero-ctas"><\/div>/i, `<div class="course-hero-ctas" id="detail-hero-ctas">${NovaCourseFit.heroCtasHtml(baseCourse)}</div>`);
  html = html.replace(/<div\s+id="fit-container">[\s\S]*?<\/div>\s*<\/section>/i, `<div id="fit-container">\n        ${NovaCourseFit.fitSectionHtml(baseCourse, fitAnalysis)}\n      </div>\n    </section>`);
  if (detailData && Array.isArray(detailData.modules) && detailData.modules.length) {
    html = html.replace(/<div\s+id="curriculum-controls-slot"\s+style="max-width:860px;"><\/div>/i, `<div id="curriculum-controls-slot" style="max-width:860px;">${NovaCourseFit.curriculumControlsHtml(detailData.modules.length)}</div>`);
  }
  html = html.replace(/<div\s+id="course-enquiry-slot"\s+style="max-width:860px;"><\/div>/i, `<div id="course-enquiry-slot" style="max-width:860px;">\n        ${NovaCourseFit.enquiryBlockHtml(baseCourse)}\n      </div>`);

  // FAQs
  if (faqHtml) {
    html = html.replace(/<div\s+class="faq-grid"[\s\S]*?id="course-faq-grid">[\s\S]*?<\/div>/i, `<div class="faq-grid" style="max-width:860px; margin:0;" id="course-faq-grid">\n        ${faqHtml}\n      </div>`);
  }

  // Related Courses
  if (relatedHtml) {
    html = html.replace(/<div\s+class="related-grid"\s+id="related-courses-grid">[\s\S]*?<\/div>/i, `<div class="related-grid" id="related-courses-grid">\n        ${relatedHtml}\n      </div>`);
  }

  // Rich Extended SSR Pre-render (Production Outcomes, Journey Stages, Workflow, Use Cases, AI Protocols, Career, Comparison Table, Portfolio Specs, Assessment, Cost Transparency, Next Path)
  if (detailData && courseId === 'ai-jewellery-design-cad-pro') {
    if (Array.isArray(detailData.what_you_will_be_able_to_build) && detailData.what_you_will_be_able_to_build.length > 0) {
      const buildGridHtml = `<div class="build-outcomes-grid">${detailData.what_you_will_be_able_to_build.map(item => `
        <div class="build-outcome-card">
          <div class="build-outcome-header"><span class="build-outcome-icon">${item.icon || '🚀'}</span><span class="build-outcome-tag">${escapeHTML(item.tag || 'BUILD')}</span></div>
          <div class="build-outcome-title">${escapeHTML(item.title || '')}</div>
          <p class="build-outcome-desc">${escapeHTML(item.description || '')}</p>
        </div>`).join('')}</div>`;
      html = html.replace(
        /<section class="container course-body-section" id="build-outcomes-section" style="display:none;">[\s\S]*?<div id="build-outcomes-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="build-outcomes-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">PRODUCTION OUTCOMES</span>\n        <h2 class="section-title">What You Will Be <span class="gradient-text">Able to Build</span></h2>\n      </div>\n      <div id="build-outcomes-container" style="max-width:860px;">\n        ${buildGridHtml}\n      </div>\n    </section>`
      );
    }

    if (detailData.learning_journey && Array.isArray(detailData.learning_journey.stages) && detailData.learning_journey.stages.length > 0) {
      const jHtml = `<div class="workflow-stages-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">${detailData.learning_journey.stages.map((s, sIdx) => `
        <div class="workflow-step-card" style="border-top: 3px solid var(--teal);">
          <div class="workflow-step-badge">${sIdx + 1}</div>
          <div class="workflow-step-name">${escapeHTML(s.stage || '')}</div>
          <p class="workflow-step-desc">${escapeHTML(s.focus || '')}</p>
        </div>`).join('')}</div>`;
      html = html.replace(
        /<section class="container course-body-section" id="journey-section" style="display:none;">[\s\S]*?<div id="journey-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="journey-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">CURRICULUM ARCHITECTURE</span>\n        <h2 class="section-title">Multi-Stage <span class="gradient-text">Learning Journey</span></h2>\n      </div>\n      <div id="journey-container" style="max-width:860px;">\n        ${jHtml}\n      </div>\n    </section>`
      );
    }

    if (detailData.industry_workflow && Array.isArray(detailData.industry_workflow.stages) && detailData.industry_workflow.stages.length > 0) {
      const wfHtml = `<div class="workflow-pipeline-container"><p class="course-section-intro">${escapeHTML(detailData.industry_workflow.overview || '')}</p><div class="workflow-stages-grid">${detailData.industry_workflow.stages.map(st => `
        <div class="workflow-step-card">
          <div class="workflow-step-badge">${st.step || '•'}</div>
          <div class="workflow-step-name">${escapeHTML(st.name || '')}</div>
          <p class="workflow-step-desc">${escapeHTML(st.desc || '')}</p>
        </div>`).join('')}</div></div>`;
      html = html.replace(
        /<section class="container course-body-section" id="workflow-section" style="display:none;">[\s\S]*?<div id="workflow-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="workflow-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">PRODUCTION PIPELINE</span>\n        <h2 class="section-title">10-Step Professional <span class="gradient-text">Industry Workflow</span></h2>\n      </div>\n      <div id="workflow-container" style="max-width:860px;">\n        ${wfHtml}\n      </div>\n    </section>`
      );
    }

    if (Array.isArray(detailData.business_use_cases) && detailData.business_use_cases.length > 0) {
      const ucHtml = `<div class="usecases-grid">${detailData.business_use_cases.map(uc => `
        <div class="usecase-card">
          <span class="usecase-sector-badge">${escapeHTML(uc.sector || '')}</span>
          <div class="usecase-problem">${escapeHTML(uc.business_problem || '')}</div>
          <div class="usecase-detail-row">${escapeHTML(uc.approach || '')}</div>
        </div>`).join('')}</div>`;
      html = html.replace(
        /<section class="container course-body-section" id="usecases-section" style="display:none;">[\s\S]*?<div id="usecases-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="usecases-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">COMMERCIAL IMPACT</span>\n        <h2 class="section-title">Real-World <span class="gradient-text">Business Use Cases</span></h2>\n      </div>\n      <div id="usecases-container" style="max-width:860px;">\n        ${ucHtml}\n      </div>\n    </section>`
      );
    }

    if (detailData.ai_integration && Array.isArray(detailData.ai_integration.items) && detailData.ai_integration.items.length > 0) {
      const aiHtml = `<div class="ai-integration-card"><div class="ai-matrix-grid">${detailData.ai_integration.items.map(it => `
        <div class="ai-matrix-item">
          <h4>${escapeHTML(it.title || '')}</h4>
          <p>${escapeHTML(it.desc || '')}</p>
        </div>`).join('')}</div></div>`;
      html = html.replace(
        /<section class="container course-body-section" id="ai-integration-section" style="display:none;">[\s\S]*?<div id="ai-integration-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="ai-integration-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">AI AUGMENTATION</span>\n        <h2 class="section-title">AI Integration &amp; <span class="gradient-text">Quality Protocols</span></h2>\n      </div>\n      <div id="ai-integration-container" style="max-width:860px;">\n        ${aiHtml}\n      </div>\n    </section>`
      );
    }

    if (detailData.career_paths || detailData.freelance_applications) {
      const cp = detailData.career_paths || {};
      const fa = detailData.freelance_applications || {};
      const crHtml = `
        <div class="career-freelance-grid">
          <div class="career-card">
            <h3><span>💼</span> Target Roles</h3>
            <div class="roles-stack">
              <div class="role-tier">
                <ul style="list-style:disc; margin-left:20px; margin-top:6px;">
                  ${(cp.approved_pathways || []).map(r => `<li>${escapeHTML(r)}</li>`).join('')}
                </ul>
              </div>
            </div>
          </div>
          <div class="career-card">
            <h3><span>🌐</span> Client Services You Can Offer</h3>
            <div class="roles-stack">
              <div class="role-tier">
                <ul style="list-style:disc; margin-left:20px; margin-top:6px;">
                  ${(fa.services_offered || []).map(s => `<li>${escapeHTML(s)}</li>`).join('')}
                </ul>
              </div>
            </div>
          </div>
        </div>
        <div class="career-disclaimer-note" style="margin-top:16px; padding:12px 16px; background:#f1f5f9; border-left:3px solid #0599a8; border-radius:6px; font-size:0.8125rem; color:#475569; line-height:1.5;">
          ⚖️ <strong>Career &amp; Placement Transparency:</strong> Roles and client services listed represent typical target paths based on curriculum skills. Enrolment does not guarantee a job offer, interview, specific income, or client contract.
        </div>`;
      html = html.replace(
        /<section class="container course-body-section" id="career-section" style="display:none;">[\s\S]*?<div id="career-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="career-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">CAREER &amp; MONETIZATION</span>\n        <h2 class="section-title">Target Roles &amp; <span class="gradient-text">Client Services</span></h2>\n      </div>\n      <div id="career-container" style="max-width:860px;">\n        ${crHtml}\n      </div>\n    </section>`
      );
    }

    if (detailData.course_comparison && Array.isArray(detailData.course_comparison.rows)) {
      const headers = detailData.course_comparison.column_headers || ['Area', 'Typical jewellery CAD course', 'This program'];
      const cmpHtml = `<div class="comparison-matrix-wrapper"><div class="table-wrapper"><table class="comparison-table"><thead><tr><th>${escapeHTML(headers[0])}</th><th>${escapeHTML(headers[1])}</th><th class="col-nova">${escapeHTML(headers[2])}</th></tr></thead><tbody>${detailData.course_comparison.rows.map(r => `<tr><td><strong>${escapeHTML(r.area)}</strong></td><td>${escapeHTML(r.typical)}</td><td class="col-nova">${escapeHTML(r.program)}</td></tr>`).join('')}</tbody></table></div></div>`;
      html = html.replace(
        /<section class="container course-body-section" id="course-comparison-section" style="display:none;">[\s\S]*?<div id="course-comparison-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="course-comparison-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">PROGRAM COMPARISON</span>\n        <h2 class="section-title">Why This Program Is <span class="gradient-text">Radically Different</span></h2>\n      </div>\n      <div id="course-comparison-container" style="max-width:860px;">\n        ${cmpHtml}\n      </div>\n    </section>`
      );
    }

    if (detailData.portfolio_specs) {
      const ps = detailData.portfolio_specs;
      const psHtml = `<div class="portfolio-specs-card"><p style="font-size:1.02rem; color:var(--text-secondary); margin-bottom:16px; line-height:1.6;">${escapeHTML(ps.description || '')}</p><div class="portfolio-deliverables-grid">${(ps.deliverables || []).map(d => `<div class="portfolio-deliverable-item"><span style="font-size:1.2rem;">📁</span><span>${escapeHTML(d)}</span></div>`).join('')}</div></div>`;
      html = html.replace(
        /<section class="container course-body-section" id="portfolio-specs-section" style="display:none;">[\s\S]*?<div id="portfolio-specs-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="portfolio-specs-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">PROOF OF WORK</span>\n        <h2 class="section-title" id="portfolio-specs-title">Your Production <span class="gradient-text">Portfolio Specs</span></h2>\n      </div>\n      <div id="portfolio-specs-container" style="max-width:860px;">\n        ${psHtml}\n      </div>\n    </section>`
      );
    }

    if (detailData.assessment_model && Array.isArray(detailData.assessment_model.breakdown)) {
      const amHtml = `<div class="assessment-model-card"><div class="assessment-tiers-grid">${detailData.assessment_model.breakdown.map(t => `<div class="assessment-tier-card"><div class="assessment-tier-header"><span class="assessment-tier-name">${escapeHTML(t.item)}</span></div><p class="assessment-tier-desc">${escapeHTML(t.desc || '')}</p></div>`).join('')}</div></div>`;
      html = html.replace(
        /<section class="container course-body-section" id="assessment-model-section" style="display:none;">[\s\S]*?<div id="assessment-model-container"[^>]*>[\s\S]*?<\/div>\s*<\/section>/i,
        `<section class="container course-body-section" id="assessment-model-section" style="display:block;">\n      <div class="section-header" style="text-align:left; margin-bottom:32px;">\n        <span class="section-tag">EVALUATION MODEL</span>\n        <h2 class="section-title" id="assessment-model-title">Practical Assessment &amp; <span class="gradient-text">Competency Model</span></h2>\n      </div>\n      <div id="assessment-model-container" style="max-width:860px;">\n        ${amHtml}\n      </div>\n    </section>`
      );
    }

    // Cost Transparency static SSR (without false free-tier or software-licence claims)
    const costCardsHtml = `
      <div class="cost-pillar-card pillar-tuition">
        <div class="cost-pillar-header"><div class="pillar-number">1</div><h3 class="pillar-title">Included in Tuition</h3><p class="pillar-desc">Covered by your program fee</p></div>
        <div class="pillar-fee-box">
          <div class="fee-row fee-main"><span class="fee-label">Program Fee (10% OFF):</span><span class="fee-val">₹45,000 <small style="text-decoration:line-through;opacity:0.65;">₹49,900</small></span></div>
          <div class="fee-row fee-tax"><span class="fee-label">Taxes:</span><span class="fee-val">Disclosed before payment</span></div>
        </div>
        <ul class="cost-pillar-list">
          <li class="cost-pillar-item"><span class="cost-item-bullet bullet-included">✓</span><div class="cost-item-text">${hours} hours of live online instruction across 36 modules (144 lessons)</div></li>
          <li class="cost-pillar-item"><span class="cost-item-bullet bullet-included">✓</span><div class="cost-item-text">Reviews on 108 module practical tasks, 3 integrated industry projects &amp; final portfolio</div></li>
          <li class="cost-pillar-item"><span class="cost-item-bullet bullet-included">✓</span><div class="cost-item-text">Nova Skills Certificate of Completion with online QR verification</div></li>
          <li class="cost-pillar-item"><span class="cost-item-bullet bullet-included">✓</span><div class="cost-item-text">Recorded session archive, project briefs &amp; portfolio presentation guidance</div></li>
        </ul>
        <div class="pillar-footer text-emerald"><span class="footer-icon">✓</span> Valid GST invoice with Input Tax Credit (ITC) provided</div>
      </div>
      <div class="cost-pillar-card pillar-free">
        <div class="cost-pillar-header"><div class="pillar-number pillar-number-emerald">2</div><h3 class="pillar-title">Workstation &amp; Tool Readiness</h3><p class="pillar-desc">Confirm computer &amp; software requirements before joining</p></div>
        <ul class="cost-pillar-list">
          <li class="cost-pillar-item"><span class="cost-item-bullet bullet-included">•</span><div class="cost-item-text"><span class="cost-tool-name">Core Jewellery &amp; Design Suite</span> — CorelDRAW, Adobe Photoshop, Rhino 3D, Grasshopper &amp; MatrixGold</div></li>
          <li class="cost-pillar-item"><span class="cost-item-bullet bullet-included">•</span><div class="cost-item-text"><span class="cost-tool-name">Windows System Requirement</span> — Windows computer capable of running Rhino 3D and MatrixGold (ask counsellor for current spec)</div></li>
          <li class="cost-pillar-item"><span class="cost-item-bullet bullet-included">•</span><div class="cost-item-text"><span class="cost-tool-name">Research &amp; Supporting Workflows</span> — Canva, Pinterest, Google Sheets &amp; free-tier AI concept research tools</div></li>
        </ul>
        <div class="pillar-guarantee-box"><strong>Admissions Guidance:</strong> Speak with our admissions counsellor on <a href="/contact/">/contact/</a> or test compatibility during your 2-day free demo before enrolling.</div>
      </div>`;
    const finBannerHtml = `
      <div class="financing-banner-content">
        <div class="financing-badge">Structured 3-Stage Milestone / Partner EMI</div>
        <h4 class="financing-banner-title">Financing &amp; Installment Plans: Comprehensive 6-Month Program</h4>
        <p class="financing-banner-desc">For this 6 Months program (current fee ₹45,000, regular ₹49,900), students can access a structured 3-stage milestone payment schedule upon admissions approval, as well as institutional 6 to 9-month EMI plans through partner payment gateways. The final payable amount, including any applicable taxes, will be clearly displayed before payment. All financing terms are subject to standard verification and lender approval.</p>
      </div>
      <div class="financing-banner-cta"><a href="/contact/" class="btn btn-secondary btn-sm">Speak with Admissions</a></div>`;

    html = html.replace(/<div class="cost-transparency-grid" id="cost-transparency-container">[\s\S]*?<\/div>/i, `<div class="cost-transparency-grid" id="cost-transparency-container">\n        ${costCardsHtml}\n      </div>`);
    html = html.replace(/<div class="financing-policy-banner" id="financing-policy-banner">[\s\S]*?<\/div>/i, `<div class="financing-policy-banner" id="financing-policy-banner">\n        ${finBannerHtml}\n      </div>`);

    // Next learning path
    if (detailData.next_learning_path) {
      const nextHtml = `
        <div class="next-path-card">
          <div style="font-weight:700; color:var(--navy); font-size:1.05rem;">Your Progressive Learning Journey</div>
          <div class="next-path-flow">
            <div class="flow-node active">${escapeHTML(baseCourse.name)} (Current)</div>
            <span class="flow-arrow">→</span>
            <div class="flow-node target">${escapeHTML(detailData.next_learning_path.recommended_next || '')}</div>
          </div>
          <div class="next-path-actions">
            <a href="/course-detail.html?id=3d-viz-pro" class="btn btn-primary btn-sm">Advance to Next Program →</a>
          </div>
        </div>`;
      html = html.replace(/<div id="next-path-container"[^>]*>[\s\S]*?<\/div>/i, `<div id="next-path-container" style="max-width:860px;">\n        ${nextHtml}\n      </div>`);
    }
  }

  // Dynamic Includes List
  let placementIncludeItem;
  if (baseCourse.academyId === 'kids-tech') {
    placementIncludeItem = `<li><span class="include-icon">🌟</span> Junior Project Showcase & Certificate</li>`;
  } else if (baseCourse.placementSupport) {
    placementIncludeItem = `<li><span class="include-icon">🎯</span> Placement Assistance & Interview Prep</li>`;
  } else {
    placementIncludeItem = `<li><span class="include-icon">💼</span> Practical Portfolio & Capstone Support</li>`;
  }

  const includesHtml = `
              <ul id="detail-includes-list">
                <li><span class="include-icon">🎥</span> Live Interactive Classes</li>
                <li><span class="include-icon">💻</span> Hands-on Live Projects</li>
                <li><span class="include-icon">👤</span> 1-on-1 Mentor Guidance</li>
                <li><span class="include-icon">📜</span> Verifiable Certificate of Completion</li>
                ${placementIncludeItem}
                <li><span class="include-icon">♾️</span> Lifetime Community Access</li>
              </ul>
  `.trim();
  html = html.replace(/<ul\s+id="detail-includes-list">[\s\S]*?<\/ul>/i, includesHtml);

  // High-Conversion CTAs with exact pre-filled parameters
  const safeName = baseCourse.name.replace(/'/g, "\\'");
  const safeAcademy = (baseCourse.academy || '').replace(/'/g, "\\'");
  const safeDuration = baseCourse.duration || '';
  const safePrice = priceFormatted;
  const safeId = baseCourse.id;

  html = html.replace(
    /<button\s+class="btn\s+btn-primary\s+btn-enroll-full"[^>]*>[\s\S]*?<\/button>/i,
    `<button class="btn btn-primary btn-enroll-full" onclick="openEnrollmentModal('${safeName}', '${safeAcademy}', '${safeDuration}', '${safePrice}', '${safeId}')">Enroll Now — Book Seat →</button>`
  );

  const isDemoEligible = isCourseDemoEligible(baseCourse);

  if (isDemoEligible) {
    html = html.replace(
      /<button\s+type="button"\s+class="btn-book-demo-secondary"\s+id="btn-detail-book-demo"[^>]*>[\s\S]*?<\/button>/i,
      `<button type="button" class="btn-book-demo-secondary" id="btn-detail-book-demo" onclick="openDemoModal({courseId:'${safeId}',courseName:'${safeName}',academyName:'${safeAcademy}',academyId:'${baseCourse.academyId || ''}',sourceCta:'course_detail_sidebar'})"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px;max-width:18px;max-height:18px;display:block;flex-shrink:0;"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><path d="m9 16 2 2 4-4"></path></svg> <span>Book Your Free Demo</span></button>`
    );
  } else {
    html = html.replace(
      /<button\s+type="button"\s+class="btn-book-demo-secondary"\s+id="btn-detail-book-demo"[^>]*>[\s\S]*?<\/button>/i,
      ''
    );
    html = html.replace(
      /(<div\s+class="demo-benefit-item"\s+id="detail-demo-item"[^>]*>)/i,
      '<div class="demo-benefit-item" id="detail-demo-item" style="display:none;">'
    );
  }

  html = html.replace(
    /<button\s+class="btn-consult-full"[^>]*>[\s\S]*?<\/button>/i,
    `<button class="btn-consult-full" onclick="openConsultationPopup('${safeName}')">📞 Request Callback / Syllabus</button>`
  );

  // Sticky Mobile Bar
  html = html.replace(
    /<div\s+class="sticky-enroll-bar"\s+id="sticky-mobile-bar">[\s\S]*?<!-- \/sticky-mobile-bar -->/i,
    NovaCourseFit.mobileBarHtml(baseCourse, priceFormatted, origPriceFormatted ? `<span class="price-original" id="mobile-orig-price">${origPriceFormatted}</span>` : '<span class="price-original" id="mobile-orig-price" style="display:none;"></span>') + '<!-- /sticky-mobile-bar -->'
  );

  // Cert Course Display Name
  html = html.replace(/<div\s+class="cert-course-name"\s+id="cert-course-display"[\s\S]*?<\/div>/i, `<div class="cert-course-name" id="cert-course-display" style="font-size:0.8rem; padding:4px 12px;">${escapeHTML(baseCourse.name)}</div>`);

  if (courseId === 'ai-jewellery-design-cad-pro') {
    html = html.replace(
      '</style>',
      '.course-body-section{content-visibility:auto;contain-intrinsic-size:1px 650px}.curriculum-module:not(.open) .curriculum-module-body{display:none!important}</style>'
    );
    return html.replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n');
  }

  return html.replace(/[ \t]+$/gm, '');
}

function generateNotFoundHtml(templateHtml) {
  let html = templateHtml;
  html = html.replace(/<title id="page-title">[\s\S]*?<\/title>/i, '<title id="page-title">Course Not Found — Nova Skills</title>');
  html = html.replace(/<meta\s+name="robots"[\s\S]*?\/>/i, '<meta name="robots" id="page-robots" content="noindex, follow" />');
  // Remove canonical link tag on 404 error page
  html = html.replace(/<link\s+rel="canonical"[\s\S]*?\/>/i, '');
  // Remove dynamic client canonical script on 404 error page
  html = html.replace(/<script>\s*\(function\(\)\s*\{\s*try\s*\{\s*var params = new URLSearchParams[\s\S]*?<\/script>/i, '');
  html = html.replace(/<main id="course-detail-main">[\s\S]*?<\/main>/i, `
    <main id="course-detail-main">
      <div class="container" style="padding-top:40px; padding-bottom:80px;">
        <div class="course-error-state" style="text-align:center; padding:60px 20px; background:white; border-radius:24px; max-width:640px; margin:40px auto; box-shadow:var(--shadow-md);">
          <div style="font-size:3.5rem; margin-bottom:16px;">🔍</div>
          <h1 style="font-size:2rem; font-weight:800; color:var(--navy); margin-bottom:12px;">Course Not Found</h1>
          <p style="color:var(--text-muted); font-size:1.05rem; margin-bottom:24px; line-height:1.6;">
            The program you are looking for may have been modernized, renamed, or relocated.
            Explore our catalog of ${FACTS.counts.coursesDisplay} industry-standard career courses across ${FACTS.counts.academies} academies.
          </p>
          <div class="course-error-actions" style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
            <a href="/courses" class="btn btn-primary">Browse All Courses →</a>
            <a href="/" class="btn btn-outline">Back to Home</a>
          </div>
        </div>
      </div>
    </main>
  `);
  html = html.replace(/<div\s+class="sticky-enroll-bar"[\s\S]*?<\/button>\s*<\/div>/i, '');
  return html.replace(/[ \t]+$/gm, '');
}

function validateCourseHtml(baseCourse, html) {
  if (!html || typeof html !== 'string') throw new Error(`Empty HTML for course ${baseCourse.id}`);
  if (html.length < 5000) throw new Error(`HTML unusually short (${html.length} chars) for ${baseCourse.id}`);

  // 1. Title
  if (!html.includes('<title id="page-title">')) {
    throw new Error(`Missing page title tag for ${baseCourse.id}`);
  }

  // 2. H1
  if (!html.includes('<h1 class="course-detail-title" id="detail-title">')) {
    throw new Error(`Missing H1 title tag for ${baseCourse.id}`);
  }

  // 3. Canonical
  const expectedCanonical = `https://novaskills.in/course-detail.html?id=${encodeURIComponent(baseCourse.id)}`;
  if (!html.includes(`href="${expectedCanonical}"`)) {
    throw new Error(`Missing or incorrect canonical for ${baseCourse.id}: expected ${expectedCanonical}`);
  }

  // 4. Meta prerendered & course-id
  if (!html.includes(`content="${baseCourse.id}"`) || !html.includes('content="true"')) {
    throw new Error(`Missing prerendered meta tags for ${baseCourse.id}`);
  }

  // 5. Meta description
  if (!html.includes('id="page-meta-desc"')) {
    throw new Error(`Missing meta description tag for ${baseCourse.id}`);
  }

  // 6. Schema.org
  if (!html.includes('id="ns-dynamic-course-schema"')) {
    throw new Error(`Missing Schema.org JSON-LD tag for ${baseCourse.id}`);
  }

  // 7. Commercial pricing
  const expectedPrice = `₹${(baseCourse.price || 0).toLocaleString('en-IN')}`;
  if (!html.includes(expectedPrice)) {
    throw new Error(`Missing approved price ${expectedPrice} in HTML for ${baseCourse.id}`);
  }

  // 8. Duration
  if (!html.includes(baseCourse.duration)) {
    throw new Error(`Missing duration ${baseCourse.duration} in HTML for ${baseCourse.id}`);
  }

  // 9. Zero skeletons
  if (html.includes('course-skeleton')) {
    throw new Error(`Unrendered course-skeleton found in HTML for ${baseCourse.id}`);
  }

  return true;
}

function runBuild() {
  console.log('=== FULL 109-COURSE SEO ROLLOUT (12 BATCHES) ===\n');

  const TEMPLATE_PATH = path.join(ROOT_DIR, 'course-detail.html');
  const templateHtml = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const renderedMap = {};
  const staticOutDir = path.join(ROOT_DIR, '_rendered_courses');
  fs.mkdirSync(staticOutDir, { recursive: true });

  const validHtmlFiles = new Set(NS_COURSES.map(c => c.id + '.html'));
  validHtmlFiles.add('404.html');
  fs.readdirSync(staticOutDir).forEach(f => {
    if (f.endsWith('.html') && !validHtmlFiles.has(f)) {
      fs.unlinkSync(path.join(staticOutDir, f));
      console.log('Cleaned up stale pre-rendered course file: ' + f);
    }
  });

  let totalCoursesProcessed = 0;

  for (const batch of BATCHES) {
    const batchCourses = NS_COURSES.filter(c => c.academyId === batch.academyId);
    console.log(`\n------------------------------------------------------------`);
    console.log(`▶ BATCH ${batch.batchNum}/12: ${batch.name} (${batchCourses.length} courses)`);
    console.log(`------------------------------------------------------------`);

    for (const course of batchCourses) {
      const html = rewriteAssetVersions(generateStaticCourseHtml(course.id, templateHtml), TEMPLATE_PATH).html;
      validateCourseHtml(course, html);

      renderedMap[course.id] = html;
      const outFile = path.join(staticOutDir, `${course.id}.html`);
      fs.writeFileSync(outFile, html, 'utf8');

      totalCoursesProcessed++;
      console.log(`  [${String(totalCoursesProcessed).padStart(3, ' ')}/109] ✅ ${course.id} (${(html.length / 1024).toFixed(1)} KB)`);
    }

    console.log(`✔ BATCH ${batch.batchNum} VERIFIED: All ${batchCourses.length} courses passed validation.`);
  }

  if (totalCoursesProcessed !== FACTS.counts.courses) {
    throw new Error(`Expected ${FACTS.counts.courses} published courses, but processed ${totalCoursesProcessed}!`);
  }

  // Generate 404 page
  const notFoundHtml = rewriteAssetVersions(generateNotFoundHtml(templateHtml), TEMPLATE_PATH).html;
  fs.writeFileSync(path.join(staticOutDir, '404.html'), notFoundHtml, 'utf8');

  // Build functions/ directory for Cloudflare Pages Functions
  const functionsDir = path.join(ROOT_DIR, 'functions');
  fs.mkdirSync(functionsDir, { recursive: true });

  const allValidCourseIds = NS_COURSES.map(c => c.id);

  // Write functions/_rendered_courses.js
  const renderedJsPath = path.join(functionsDir, '_rendered_courses.js');
  const renderedJsContent = `/**
 * Pre-rendered Course HTML Dictionary for Cloudflare Pages Edge Middleware
 * Generated by scripts/build-course-pages.js from data/courses.json (deterministic: no build timestamp)
 * Total Pre-rendered Courses: ${totalCoursesProcessed}
 */

export const RENDERED_COURSES = ${JSON.stringify(renderedMap)};

export const ALL_VALID_COURSE_IDS = new Set(${JSON.stringify(allValidCourseIds)});

export const COURSE_ALIASES = ${JSON.stringify(COURSE_ALIASES)};

export const COURSE_NOT_FOUND_HTML = ${JSON.stringify(notFoundHtml)};
`;
  const tmpPath = renderedJsPath + '.tmp';
  fs.writeFileSync(tmpPath, renderedJsContent, 'utf8');
  if (fs.existsSync(renderedJsPath)) {
    fs.unlinkSync(renderedJsPath);
  }
  fs.renameSync(tmpPath, renderedJsPath);
  console.log(`\n✅ Generated Edge Functions bundle: functions/_rendered_courses.js (${(renderedJsContent.length / (1024 * 1024)).toFixed(2)} MB)`);

  // Write functions/_middleware.js
  const middlewarePath = path.join(functionsDir, '_middleware.js');
  const middlewareContent = `/**
 * Cloudflare Pages Edge Middleware for Course-Specific Initial HTML
 * Intercepts /course-detail and /course-detail.html to serve course-specific initial HTML
 * before client JavaScript execution, preserving existing public URLs.
 */

import { RENDERED_COURSES, ALL_VALID_COURSE_IDS, COURSE_ALIASES, COURSE_NOT_FOUND_HTML } from './_rendered_courses.js';

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\\/$/, '');
  // Redirect base (NEW-P05H-04): stay on the deployment that served the request when it is a known Nova Skills host
  // (production, a Pages preview / branch alias, or a local dev server); anything else goes to production.
  const KNOWN_HOST = /^(?:(?:www\\.)?novaskills\\.in|(?:[a-z0-9-]+\\.)?nova-skills-website\\.pages\\.dev|localhost|127\\.0\\.0\\.1)$/i;
  const base = KNOWN_HOST.test(url.hostname) ? url.origin : 'https://novaskills.in';

  // Intercept /course-detail and /course-detail.html
  if (pathname === '/course-detail' || pathname === '/course-detail.html') {
    const rawId = (url.searchParams.get('id') || url.searchParams.get('course') || '').trim();

    // 1. If no course ID is specified, redirect permanently to course catalog
    if (!rawId) {
      return Response.redirect(base + '/courses', 301);
    }
    const retiredCourseRedirects = {
      'twinmotion-cert': '/academies/3d/'
    };
    if (Object.prototype.hasOwnProperty.call(retiredCourseRedirects, rawId.toLowerCase())) {
      return Response.redirect(base + retiredCourseRedirects[rawId.toLowerCase()], 301);
    }

    // 2. Resolve alias or legacy parameter
    const id = COURSE_ALIASES[rawId] || rawId;
    const hasLegacyCourseParam = url.searchParams.has('course');
    const isAliased = Boolean(COURSE_ALIASES[rawId] && COURSE_ALIASES[rawId] !== rawId);
    const isCleanPath = pathname === '/course-detail.html';

    // 3. Permanent 301 redirect if using legacy parameter, alias ID, or path without .html
    if (hasLegacyCourseParam || isAliased || !isCleanPath) {
      const redirectUrl = new URL(base + '/course-detail.html');
      redirectUrl.searchParams.set('id', id);
      for (const [key, value] of url.searchParams.entries()) {
        if (key !== 'id' && key !== 'course') {
          redirectUrl.searchParams.set(key, value);
        }
      }
      return Response.redirect(redirectUrl.toString(), 301);
    }

    // 4. Environment-specific robots tag (production index vs preview noindex)
    const isProduction = url.hostname === 'novaskills.in' || url.hostname === 'www.novaskills.in';
    const robotsTag = isProduction ? 'index, follow' : 'noindex, nofollow';

    // 5. If pre-rendered, return course-specific HTML with status 200 OK
    if (RENDERED_COURSES[id]) {
      return new Response(RENDERED_COURSES[id], {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate',
          'X-Robots-Tag': robotsTag
        }
      });
    }

    // 6. If unknown/invalid course ID, return 404 Not Found response
    if (!ALL_VALID_COURSE_IDS.has(id)) {
      return new Response(COURSE_NOT_FOUND_HTML, {
        status: 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Robots-Tag': 'noindex, follow'
        }
      });
    }

    // 7. For any other course ID, pass through to shared client template
    return context.next();
  }

  return context.next();
}
`;
  fs.writeFileSync(middlewarePath, middlewareContent, 'utf8');
  console.log(`✅ Generated Cloudflare Pages Middleware: functions/_middleware.js`);
  console.log(`\n🎉 BUILD COMPLETE FOR ALL 109 COURSES ACROSS 12 ACADEMIES.`);
}

runBuild();
