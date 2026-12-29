/**
 * Nova Skills — Modular Renderer for 33 Regional Live-Online City Pages
 * Renders 5 distinct task layouts (project_walkthrough, worked_example,
 * career_comparison, portfolio_critique, checklist) with SSR/SSG semantic HTML,
 * strict physical vs online disclosure, verified course pricing/prerequisites,
 * complete worked exercises, dated evidence links, and compliant Schema.org JSON-LD.
 */

'use strict';
const { assetUrl } = require('../build/asset-versions');

/** ISO date (YYYY-MM-DD) → "22 Dec 2026"; dates come only from data/locations/locations.json. */
function formatDisplayDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) throw new Error(`Location is missing a valid ISO dateModified/datePublished: ${iso}`);
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../..');
const academiesJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/academies.json'), 'utf8')).academies;
const mentorsJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/mentors.json'), 'utf8')).mentors;
const coursesCatalog = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/courses.json'), 'utf8')).courses;

const academyMap = new Map(academiesJson.map(a => [a.id, a]));
const catalogById = new Map(coursesCatalog.map(c => [c.id, c]));
const mentorByAcademy = new Map();
for (const m of mentorsJson) {
  for (const aid of (m.assignedAcademyIds || [])) {
    if (!mentorByAcademy.has(aid)) mentorByAcademy.set(aid, m);
  }
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeJsStr(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function formatInr(num) {
  const n = Number(num) || 0;
  return '₹' + n.toLocaleString('en-IN');
}

function getCourseSpecs(courseId) {
  const cat = catalogById.get(courseId);
  if (!cat) throw new Error(`Course ID not found in catalog: ${courseId}`);
  let detail = {};
  const detailPath = path.join(ROOT_DIR, 'data', 'courses', `${courseId}.json`);
  if (fs.existsSync(detailPath)) {
    detail = JSON.parse(fs.readFileSync(detailPath, 'utf8'));
  }
  const pricing = cat.pricing || {};
  const currentPrice = pricing.currentPrice || (pricing.offerActive && pricing.launchPrice ? pricing.launchPrice : pricing.regularPrice);
  const regularPrice = pricing.regularPrice || currentPrice;
  const offerActive = Boolean(pricing.offerActive && currentPrice < regularPrice);
  const durationLabel = (cat.duration && typeof cat.duration === 'object' ? cat.duration.displayLabel : cat.duration)
    || (detail.duration && typeof detail.duration === 'object' ? detail.duration.displayLabel : detail.duration)
    || 'Flexible';
  const taxDisclosure = (pricing.gst && pricing.gst.uiDisplayLabel)
    || (pricing.tax && pricing.tax.disclosure)
    || 'The final payable amount, including any applicable taxes, will be clearly displayed before payment.';
  const acad = academyMap.get(cat.academyId) || {};
  return {
    id: cat.id,
    courseNumber: cat.courseNumber,
    title: cat.title || cat.shortTitle,
    // Canonical `description` is an object {card, overview, full}; JSON-LD and HTML need a string (NEW-09)
    description: typeof cat.description === 'string'
      ? cat.description
      : ((cat.description && (cat.description.card || cat.description.overview || cat.description.full)) || ''),
    academyId: cat.academyId,
    academyName: cat.academyName || acad.name || 'Nova Skills',
    academySlug: acad.slug || cat.academySlug || cat.academyId,
    duration: durationLabel,
    guidedHours: cat.guidedHours || detail.guidedHours || 0,
    price: currentPrice,
    regularPrice,
    launchOfferActive: offerActive,
    taxDisclosure,
    freeDemo: Boolean(cat.delivery && cat.delivery.freeDemo),
    modes: (cat.delivery && cat.delivery.modes) || ['online-live'],
    prerequisites: Array.isArray(cat.eligibility && cat.eligibility.prerequisites) && cat.eligibility.prerequisites.length > 0
      ? cat.eligibility.prerequisites[0]
      : 'Basic computer literacy and stable internet access.',
    hardware: (detail.requirements && detail.requirements.hardware) || (cat.eligibility && cat.eligibility.hardware) || 'Desktop or laptop with 8GB RAM (recommended) and webcam/headset for live interactive sessions.',
    projectsSummary: (cat.projects && cat.projects.summary) || 'Practical Portfolio Capstone',
    placementSupport: Boolean(cat.delivery && cat.delivery.placementSupport),
    canonicalUrl: `https://novaskills.in/course-detail.html?id=${cat.id}`,
    relativeSyllabusUrl: `/course-detail.html?id=${cat.id}`
  };
}

function renderEvidenceSection(loc, ed) {
  const confidenceClass = ed.confidence.toLowerCase().includes('contextual') ? 'contextual' : '';
  return `
    <section class="city-section-band alt" id="local-context" aria-labelledby="local-context-title">
      <div class="city-container">
        <div class="city-band-header">
          <span class="city-band-tag">Regional Context &amp; Verification</span>
          <h2 class="city-band-title" id="local-context-title">${escapeHtml(ed.contextHeading)}</h2>
          <span class="city-confidence-pill ${confidenceClass}">Evidence Scope: ${escapeHtml(ed.scope)} &bull; Confidence: ${escapeHtml(ed.confidence)}</span>
          <p class="city-band-lead">${escapeHtml(ed.contextSummary)}</p>
        </div>
        <div class="city-evidence-grid">
          ${ed.sources.map(s => `
            <article class="city-source-card">
              <p style="margin:0 0 6px; font-size:0.78rem; font-weight:700; color:#475569; text-transform:uppercase;">${escapeHtml(s.scope)} Source &bull; ${escapeHtml(s.date)}</p>
              <h3 style="margin:0 0 8px; font-size:1.02rem; color:#011731;">
                <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} &nearr;</a>
              </h3>
              <p style="margin:0; font-size:0.88rem; color:#334155; line-height:1.5;">${escapeHtml(s.signal)}</p>
            </article>
          `).join('\n')}
        </div>
      </div>
    </section>`;
}

function renderDecisionMatrix(loc, ed, courses) {
  return `
    <section class="city-section-band" id="course-decision" aria-labelledby="decision-title">
      <div class="city-container">
        <div class="city-band-header">
          <span class="city-band-tag">Side-by-Side Decision Aid</span>
          <h2 class="city-band-title" id="decision-title">${escapeHtml(ed.decisionHeading)}</h2>
          <p class="city-band-lead">${escapeHtml(ed.decisionIntro)}</p>
        </div>

        <div class="city-decision-table-wrap">
          <table class="city-decision-table">
            <thead>
              <tr>
                <th>Course Option</th>
                <th>Duration &amp; Hours</th>
                <th>Verified Course Fee</th>
                <th>Prerequisites &amp; Practice</th>
                <th>Who It Suits vs Who Should Skip</th>
                <th>Official Syllabus</th>
              </tr>
            </thead>
            <tbody>
              ${courses.map(c => {
                const d = (ed.courseDecisions && ed.courseDecisions[c.id]) || {};
                const hrsStr = c.guidedHours ? `${c.duration} (${c.guidedHours} hrs)` : c.duration;
                return `
                  <tr>
                    <td>
                      <strong>${escapeHtml(c.title)}</strong><br/>
                      <span style="font-size:0.78rem; color:#475569;">${escapeHtml(c.academyName)} &bull; ${c.freeDemo ? '2-Day Free Demo Eligible' : 'Direct Modular Admission'}</span>
                    </td>
                    <td>${escapeHtml(hrsStr)}</td>
                    <td>
                      <strong>${formatInr(c.price)}</strong>${c.launchOfferActive ? ` <span style="text-decoration:line-through; color:#64748B; font-size:0.8em;">${formatInr(c.regularPrice)}</span>` : ''}<br/>
                      <span style="font-size:0.75rem; color:#475569;">Applicable taxes shown before payment</span>
                    </td>
                    <td>
                      <div>${escapeHtml(c.prerequisites)}</div>
                      <div style="margin-top:4px; font-size:0.8rem; color:#004672;"><strong>Output:</strong> ${escapeHtml(d.expectedPractice || c.projectsSummary)}</div>
                    </td>
                    <td>
                      <div><strong>Fits:</strong> ${escapeHtml(d.whoSuits || c.description)}</div>
                      <div style="margin-top:6px;"><span class="city-skip-callout">Skip if: ${escapeHtml(d.skipIf || 'You already ship this workflow professionally.')}</span></div>
                    </td>
                    <td>
                      <a href="${escapeHtml(c.relativeSyllabusUrl)}" class="city-btn-editorial secondary" data-syllabus-link="true" data-course-id="${escapeHtml(c.id)}" data-course-name="${escapeHtml(c.title)}" style="min-height:36px; padding:6px 12px; font-size:0.8rem;">View Syllabus &rarr;</a>
                    </td>
                  </tr>`;
              }).join('\n')}
            </tbody>
          </table>
        </div>
      </div>
    </section>`;
}

function renderCourseCards(loc, ed, courses) {
  return `
    <section class="city-section-band alt" id="recommended-courses" aria-labelledby="courses-heading">
      <div class="city-container">
        <div class="city-band-header">
          <span class="city-band-tag">Verified Live Online Courses (${courses.length} Curated Matches)</span>
          <h2 class="city-band-title" id="courses-heading">${escapeHtml(ed.coursesHeading)}</h2>
          <p class="city-band-lead">All options below run live interactive online with instruction in English; ask our counsellors about current batch timings. ${escapeHtml(courses[0].taxDisclosure)}</p>
        </div>

        <div class="city-course-grid-editorial">
          ${courses.map(c => {
            const d = (ed.courseDecisions && ed.courseDecisions[c.id]) || {};
            const actionBtn = c.freeDemo
              ? `<button type="button" class="city-btn-editorial primary" onclick="window.openCityCourseDemo('${escapeHtml(escapeJsStr(c.id))}', '${escapeHtml(escapeJsStr(c.title))}')">Book Live Online Demo</button>`
              : `<button type="button" class="city-btn-editorial primary" onclick="window.openCityConsultation('${escapeHtml(escapeJsStr(c.id))}', '${escapeHtml(escapeJsStr(c.title))}')">Book Course Counselling</button>`;
            return `
              <article class="city-editorial-course-card">
                <div style="font-size:0.78rem; font-weight:700; color:#0599a8; text-transform:uppercase; letter-spacing:0.04em;">${escapeHtml(c.academyName)}</div>
                <h3>${escapeHtml(c.title)}</h3>
                <div class="city-course-price-row">
                  <span class="city-course-fee">${formatInr(c.price)}</span>
                  ${c.launchOfferActive ? `<span style="text-decoration:line-through; color:#64748B; font-size:0.9rem;">${formatInr(c.regularPrice)}</span>` : ''}
                  <span class="city-course-gst-note">&bull; ${escapeHtml(c.duration)}${c.guidedHours ? ' (' + c.guidedHours + ' guided hrs)' : ''}</span>
                </div>
                <div style="font-size:0.76rem; color:#475569; margin-top:-6px;">${escapeHtml(c.taxDisclosure)}</div>
                <p style="margin:0; font-size:0.9rem; color:#334155; line-height:1.55;">${escapeHtml(d.tradeoff || c.description)}</p>
                <ul class="city-course-spec-list">
                  <li><strong>Prerequisites:</strong> ${escapeHtml(c.prerequisites)}</li>
                  <li><strong>System Spec:</strong> ${escapeHtml(c.hardware)}</li>
                  <li><strong>Delivery:</strong> Live Interactive Online (English instruction)</li>
                  <li><strong>Skip this if:</strong> ${escapeHtml(d.skipIf || 'Your current workflow needs a shorter tool sprint.')}</li>
                </ul>
                <div class="city-course-actions">
                  ${actionBtn}
                  <a href="${escapeHtml(c.relativeSyllabusUrl)}" class="city-btn-editorial secondary" data-syllabus-link="true" data-course-id="${escapeHtml(c.id)}" data-course-name="${escapeHtml(c.title)}">Full Syllabus &rarr;</a>
                </div>
              </article>`;
          }).join('\n')}
        </div>
      </div>
    </section>`;
}

function renderExerciseBlock(loc, ed) {
  const ex = ed.exercise;
  const checkId = `ex-check-${loc.slug}`;
  const downloadBtn = ex.downloadUrl
    ? `<a href="${escapeHtml(ex.downloadUrl)}" class="city-btn-editorial secondary" download>${escapeHtml(ex.downloadLabel || 'Download Starter Worksheet (CSV)')} &darr;</a>`
    : '';

  const tableHtml = (ex.sampleTable && Array.isArray(ex.sampleTable.rows))
    ? `<div class="city-ex-table-wrap">
        <table class="city-ex-table">
          <thead><tr>${ex.sampleTable.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
          <tbody>${ex.sampleTable.rows.map(r => `<tr>${r.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>`
    : '';

  const critiqueDiffHtml = (ed.layoutType === 'portfolio_critique' && ex.beforeAfter)
    ? `<div class="city-ex-grid">
        <div class="city-ex-subpanel diff-bad">
          <h4>Before: Common Flawed Draft</h4>
          <p style="margin:0; font-size:0.9rem; color:#334155;">${escapeHtml(ex.beforeAfter.before)}</p>
        </div>
        <div class="city-ex-subpanel output">
          <h4>After: Revised Portfolio Spec</h4>
          <p style="margin:0; font-size:0.9rem; color:#0F172A;">${escapeHtml(ex.beforeAfter.after)}</p>
        </div>
      </div>`
    : '';

  const checklistHtml = (ed.layoutType === 'checklist' && Array.isArray(ex.checklistItems))
    ? `<div class="city-ex-subpanel" style="margin-top:16px;">
        <h3>Actionable Verification Checklist</h3>
        <ul style="margin:8px 0 0; padding:0; list-style:none; display:grid; gap:10px;">
          ${ex.checklistItems.map((item, idx) => `
            <li style="display:flex; align-items:flex-start; gap:10px;">
              <input type="checkbox" id="chk-${loc.slug}-${idx}" style="margin-top:4px; width:18px; height:18px;" />
              <label for="chk-${loc.slug}-${idx}" style="font-size:0.92rem; color:#0F172A; cursor:pointer;">${escapeHtml(item)}</label>
            </li>
          `).join('\n')}
        </ul>
      </div>`
    : '';

  return `
    <section class="city-section-band" id="worked-exercise" aria-labelledby="exercise-title">
      <div class="city-container">
        <div class="city-band-header">
          <span class="city-band-tag">Hands-On Un-Gated Exercise &bull; ${escapeHtml(ex.formatBadge || 'Step-by-Step Practical')}</span>
          <h2 class="city-band-title" id="exercise-title">${escapeHtml(ex.title)}</h2>
          <p class="city-band-lead">${escapeHtml(ex.intro)}</p>
        </div>

        <div class="city-exercise-box">
          <span class="city-mock-disclosure">&#9888;&#65039; Illustrative Training Exercise (Mock Data &amp; Sample Workflow — Not Student Work or a Local Client Project)</span>

          <div class="city-ex-subpanel" style="margin-bottom:18px;">
            <h3>1. Starter Inputs</h3>
            <p style="margin:0 0 8px; font-size:0.92rem; color:#1E293B;">${escapeHtml(ex.starterDescription)}</p>
            ${tableHtml}
          </div>

          ${critiqueDiffHtml}

          <div class="city-ex-grid">
            <div class="city-ex-subpanel">
              <h3>2. Execution Steps</h3>
              <ol class="city-ex-steps">
                ${ex.steps.map(st => `<li>${escapeHtml(st)}</li>`).join('\n')}
              </ol>
            </div>

            <div class="city-ex-subpanel output" id="worked-output-${loc.slug}">
              <h3>3. Worked Output</h3>
              <p style="margin:0 0 10px; font-size:0.92rem; color:#0F172A; line-height:1.55;">${escapeHtml(ex.workedOutput)}</p>
              ${ex.workedBullets && ex.workedBullets.length ? `<ul style="margin:0; padding-left:18px; display:grid; gap:6px; font-size:0.88rem; color:#064E3B;">${ex.workedBullets.map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}
            </div>
          </div>

          ${checklistHtml}

          <div class="city-ex-subpanel check">
            <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
              <h3 style="margin:0;">4. How to Check Your Work</h3>
              <button type="button" class="city-btn-editorial secondary" data-ex-check-trigger="true" aria-expanded="true" aria-controls="${checkId}" style="min-height:36px; padding:6px 14px; font-size:0.82rem;">Toggle Audit Pass Rule</button>
            </div>
            <div id="${checkId}" style="margin-top:10px;">
              <p style="margin:0; font-size:0.92rem; color:#1E293B; line-height:1.55;">${escapeHtml(ex.verificationCheck)}</p>
            </div>
          </div>

          <div class="city-ex-takeaway">
            <strong>Practical Takeaway:</strong> ${escapeHtml(ex.takeaway)}
          </div>

          <div class="city-ex-actions-bar">
            ${downloadBtn}
            <button type="button" class="city-btn-editorial secondary" data-copy-target="worked-output-${loc.slug}">Copy Worked Output Summary</button>
          </div>
        </div>
      </div>
    </section>`;
}

function renderQnASection(loc, ed) {
  return `
    <section class="city-section-band alt" id="task-qna" aria-labelledby="qna-title">
      <div class="city-container">
        <div class="city-band-header">
          <span class="city-band-tag">Learner Preparation &amp; Constraints</span>
          <h2 class="city-band-title" id="qna-title">Practical Questions for ${escapeHtml(loc.city)} Learners</h2>
        </div>
        <div class="city-qna-list">
          ${ed.qna.map(q => `
            <article class="city-qna-item">
              <h3>${escapeHtml(q.question)}</h3>
              <p>${escapeHtml(q.answer)}</p>
            </article>
          `).join('\n')}
        </div>
      </div>
    </section>`;
}

function renderAttributionAndPathway(loc, ed, totalCitiesCount, waLink) {
  const reviewer = ed.reviewer;
  return `
    <section class="city-section-band" id="pathway-and-review" aria-labelledby="pathway-heading">
      <div class="city-container">
        <div class="city-pathway-banner" style="margin-bottom:32px;">
          <div style="max-width:650px;">
            <span class="city-band-tag" style="margin-bottom:6px;">Next Learning Step</span>
            <h2 class="city-band-title" id="pathway-heading" style="margin-bottom:6px;">${escapeHtml(ed.pathway.title)}</h2>
            <p style="margin:0; font-size:0.95rem; color:#334155; line-height:1.55;">${escapeHtml(ed.pathway.description)}</p>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:10px;">
            <a href="${escapeHtml(ed.pathway.href)}" class="city-btn-editorial primary">${escapeHtml(ed.pathway.ctaLabel)} &rarr;</a>
            <a href="/branches/" class="city-btn-editorial secondary">&larr; All ${totalCitiesCount} Learning Locations</a>
          </div>
        </div>

        <div class="city-attribution-card" aria-label="Editorial Review and Policy Disclosures">
          <div>
            <strong>Editorial Author</strong><br/>
            <a href="/blog/waseeullah-mansoori/" style="color:#004672; text-decoration:underline; font-weight:700;">Waseeullah Mansoori</a><br/>
            Founder &amp; Chief Mentor, Nova Skills
          </div>
          <div>
            <strong>Discipline Review</strong><br/>
            <span>${escapeHtml(reviewer.name)}</span><br/>
            <span style="font-size:0.84rem; color:#475569;">${escapeHtml(reviewer.designation)}</span>
          </div>
          <div>
            <strong>Verification &amp; Campus Truth</strong><br/>
            Updated: <time datetime="${escapeHtml(loc.dateModified)}">${escapeHtml(formatDisplayDate(loc.dateModified))}</time><br/>
            <span style="font-size:0.82rem; color:#475569;">Classroom training: Siddharth Nagar, UP (272153) only.</span>
          </div>
          <div>
            <strong>Admissions &amp; Policies</strong><br/>
            <a href="${escapeHtml(waLink)}" target="_blank" rel="noopener noreferrer" data-contact-channel="whatsapp" style="color:#004672; text-decoration:underline; font-weight:700;">WhatsApp Admissions</a> &bull;
            <a href="/contact/" style="color:#004672; text-decoration:underline;">Enquiry Form</a><br/>
            <a href="/privacy-policy/" style="color:#475569; text-decoration:underline;">Privacy Policy</a> &bull;
            <a href="/refund-policy/" style="color:#475569; text-decoration:underline;">Refund Policy</a>
          </div>
        </div>
      </div>
    </section>`;
}

function renderNewCityHtml({ loc, editorial, totalCitiesCount }) {
  const ed = editorial;
  const courses = (loc.selectedCourseIds || []).map(getCourseSpecs);
  const firstCourse = courses[0];
  const firstDemoCourse = courses.find(c => c.freeDemo);
  const acad = academyMap.get(firstCourse.academyId) || {};
  const reviewer = mentorByAcademy.get(firstCourse.academyId) || mentorsJson[0];
  ed.reviewer = {
    id: reviewer.mentorId,
    name: reviewer.displayName,
    designation: reviewer.designation
  };

  if (!ed.pathway) {
    ed.pathway = {
      title: `Explore the ${firstCourse.academyName} Track`,
      description: `See how foundational modules progress into multi-month project certifications and free career assessment.`,
      href: `/academies/${acad.slug || firstCourse.academySlug}/`,
      ctaLabel: `Visit ${firstCourse.academyName}`
    };
  }

  const canonicalUrl = `https://novaskills.in/branches/${loc.slug}/`;
  const heroDesktopWebp = `/images/locations/${loc.slug}/hero-desktop-900w.webp`;
  const heroMobileWebp = `/images/locations/${loc.slug}/hero-mobile-480w.webp`;
  const ogShareUrl = `https://novaskills.in/images/locations/${loc.slug}/og-share-1200x630.jpg`;
  const waMessage = encodeURIComponent(`Hi Nova Skills, I am interested in your online learning options for ${loc.city}. Please share available courses and counselling details.`);
  const waLink = `https://wa.me/919695904440?text=${waMessage}`;

  const primaryCtaHtml = firstDemoCourse
    ? `<button type="button" class="city-btn city-btn-primary" onclick="window.openCityCourseDemo('${escapeHtml(escapeJsStr(firstDemoCourse.id))}', '${escapeHtml(escapeJsStr(firstDemoCourse.title))}')">Book a Live Online Demo &rarr;</button>`
    : `<button type="button" class="city-btn city-btn-primary" onclick="window.openCityConsultation('${escapeHtml(escapeJsStr(firstCourse.id))}', '${escapeHtml(escapeJsStr(firstCourse.title))}')">Book Live Online Counselling &rarr;</button>`;

  const secondaryCtaHtml = firstDemoCourse
    ? `<button type="button" class="city-btn city-btn-secondary" onclick="window.openCityConsultation()">Unsure? Get Free Counselling</button>`
    : `<a href="#worked-exercise" class="city-btn city-btn-secondary">Try the Worked Exercise &darr;</a>`;

  const schemaJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "EducationalOrganization",
        "@id": "https://novaskills.in/#organization",
        "name": "Nova Skills",
        "url": "https://novaskills.in/",
        "logo": "https://novaskills.in/branding%20content/Primary%20Logo.png",
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "Nova Skills Institute Campus",
          "addressLocality": "Siddharth Nagar",
          "addressRegion": "Uttar Pradesh",
          "postalCode": "272153",
          "addressCountry": "IN"
        }
      },
      {
        "@type": "WebPage",
        "@id": `${canonicalUrl}#webpage`,
        "url": canonicalUrl,
        "name": ed.pageTitle,
        "description": ed.metaDescription,
        "inLanguage": "en",
        "datePublished": loc.datePublished,
        "dateModified": loc.dateModified,
        "isPartOf": { "@type": "WebSite", "@id": "https://novaskills.in/#website", "name": "Nova Skills", "url": "https://novaskills.in/" },
        "primaryImageOfPage": {
          "@type": "ImageObject",
          "url": `https://novaskills.in${heroDesktopWebp}`,
          "width": 900,
          "height": 600
        }
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://novaskills.in/" },
          { "@type": "ListItem", "position": 2, "name": "Learning Locations", "item": "https://novaskills.in/branches/" },
          { "@type": "ListItem", "position": 3, "name": `${loc.city}, ${loc.state}`, "item": canonicalUrl }
        ]
      },
      {
        "@type": "ItemList",
        "name": `Curated Live Online Courses for ${loc.city}`,
        "numberOfItems": courses.length,
        "itemListElement": courses.map((c, idx) => ({
          "@type": "ListItem",
          "position": idx + 1,
          "item": {
            "@type": "Course",
            "name": c.title,
            "description": c.description,
            "url": c.canonicalUrl,
            "courseCode": c.id,
            "inLanguage": "en",
            "courseMode": "Online",
            "provider": { "@type": "EducationalOrganization", "@id": "https://novaskills.in/#organization" },
            "offers": {
              "@type": "Offer",
              "price": c.price,
              "priceCurrency": "INR",
              "availability": "https://schema.org/InStock"
            }
          }
        }))
      }
    ]
  };

  // Assemble varied sections in layoutType order
  let mainSectionsHtml = '';
  if (ed.layoutType === 'worked_example') {
    mainSectionsHtml = [
      renderEvidenceSection(loc, ed),
      renderExerciseBlock(loc, ed),
      renderDecisionMatrix(loc, ed, courses),
      renderCourseCards(loc, ed, courses),
      renderQnASection(loc, ed),
      renderAttributionAndPathway(loc, ed, totalCitiesCount, waLink)
    ].join('\n');
  } else if (ed.layoutType === 'career_comparison') {
    mainSectionsHtml = [
      renderDecisionMatrix(loc, ed, courses),
      renderExerciseBlock(loc, ed),
      renderEvidenceSection(loc, ed),
      renderCourseCards(loc, ed, courses),
      renderQnASection(loc, ed),
      renderAttributionAndPathway(loc, ed, totalCitiesCount, waLink)
    ].join('\n');
  } else if (ed.layoutType === 'portfolio_critique') {
    mainSectionsHtml = [
      renderExerciseBlock(loc, ed),
      renderEvidenceSection(loc, ed),
      renderCourseCards(loc, ed, courses),
      renderDecisionMatrix(loc, ed, courses),
      renderQnASection(loc, ed),
      renderAttributionAndPathway(loc, ed, totalCitiesCount, waLink)
    ].join('\n');
  } else if (ed.layoutType === 'checklist') {
    mainSectionsHtml = [
      renderExerciseBlock(loc, ed),
      renderDecisionMatrix(loc, ed, courses),
      renderEvidenceSection(loc, ed),
      renderCourseCards(loc, ed, courses),
      renderQnASection(loc, ed),
      renderAttributionAndPathway(loc, ed, totalCitiesCount, waLink)
    ].join('\n');
  } else {
    // project_walkthrough default
    mainSectionsHtml = [
      renderEvidenceSection(loc, ed),
      renderCourseCards(loc, ed, courses),
      renderExerciseBlock(loc, ed),
      renderDecisionMatrix(loc, ed, courses),
      renderQnASection(loc, ed),
      renderAttributionAndPathway(loc, ed, totalCitiesCount, waLink)
    ].join('\n');
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <!-- Microsoft Clarity -->
  <script type="text/javascript">
      (function(c,l,a,r,i,t,y){
          c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
          t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
          y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
      })(window, document, "clarity", "script", "zjqpcoerb8");
  </script>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-9WN9N2KF12"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-9WN9N2KF12');
  </script>

  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(ed.pageTitle)}</title>
  <meta name="description" content="${escapeHtml(ed.metaDescription)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />

  <!-- OpenGraph Metadata -->
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Nova Skills" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(ed.pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(ed.metaDescription)}" />
  <meta property="og:image" content="${escapeHtml(ogShareUrl)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="en_IN" />

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@NovaSkillsPro" />
  <meta name="twitter:title" content="${escapeHtml(ed.pageTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(ed.metaDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(ogShareUrl)}" />

  <link rel="icon" type="image/x-icon" href="/favicon.ico" />
  <link rel="preload" href="/public/fonts/PlusJakartaSans-700.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/public/fonts/Inter-400.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="${assetUrl('/css/styles.min.css')}" />
  <link rel="stylesheet" href="${assetUrl('/css/locations-city.css')}" />

  <script type="application/ld+json">
${JSON.stringify(schemaJsonLd, null, 2)}
  </script>
</head>
<body class="city-location-page" data-city-slug="${escapeHtml(loc.slug)}" data-city-name="${escapeHtml(loc.city)}" data-city-state="${escapeHtml(loc.state)}" data-layout-type="${escapeHtml(ed.layoutType)}">
  <div id="ns-header"></div>

  <nav class="city-breadcrumb-wrap" aria-label="Breadcrumb">
    <div class="city-container">
      <ol class="city-breadcrumb-list">
        <li class="city-breadcrumb-item"><a href="/">Home</a></li>
        <li class="city-breadcrumb-sep">/</li>
        <li class="city-breadcrumb-item"><a href="/branches/">Learning Locations (${totalCitiesCount})</a></li>
        <li class="city-breadcrumb-sep">/</li>
        <li class="city-breadcrumb-current" aria-current="page">${escapeHtml(loc.city)}, ${escapeHtml(loc.state)}</li>
      </ol>
    </div>
  </nav>

  <main id="main-content" class="city-page-main">
    <section class="city-hero-section" id="hero" aria-labelledby="hero-title">
      <div class="city-container">
        <div class="city-hero-grid has-visual">
          <div class="city-hero-content">
            <div class="city-hero-eyebrow">
              <span>💻</span> LIVE ONLINE TRAINING &bull; ${escapeHtml(loc.city.toUpperCase())}, ${escapeHtml(loc.state.toUpperCase())}
            </div>
            <h1 class="city-hero-title" id="hero-title">${escapeHtml(ed.h1)}</h1>
            <p class="city-hero-subtitle">${escapeHtml(ed.heroSubtitle)}</p>

            <div class="city-first-answer-card">
              <strong>Live Online Answer:</strong> ${escapeHtml(ed.firstScreenAnswer)}
            </div>

            <div class="city-hero-cta-row">
              ${primaryCtaHtml}
              ${secondaryCtaHtml}
            </div>

            <div class="city-service-disclosure" role="note">
              <strong>Service Mode Notice:</strong> Physical classroom sessions run exclusively at Nova Skills&rsquo; Siddharth Nagar, Uttar Pradesh campus. There is no walk-in branch office or local trainer in ${escapeHtml(loc.city)}${loc.district && !loc.city.includes(loc.district) ? ' (' + escapeHtml(loc.district) + ' district)' : ''}; all listed programmes here are delivered live online.
            </div>
          </div>

          <div class="city-hero-visual-col">
            <div class="city-hero-card city-editorial-hero-card">
              <picture>
                <source media="(max-width: 600px)" srcset="${escapeHtml(heroMobileWebp)}" />
                <img src="${escapeHtml(heroDesktopWebp)}" alt="${escapeHtml(ed.heroAlt)}" width="900" height="600" class="city-hero-img city-editorial-hero-img" fetchpriority="high" decoding="async" />
              </picture>
              <div class="city-hero-card-badge">
                <span class="city-hero-badge-dot" aria-hidden="true"></span>
                <span>${escapeHtml(ed.heroCaption)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    ${mainSectionsHtml}
  </main>

  <div id="ns-footer"></div>

  <script src="${assetUrl('/js/data.min.js')}" defer></script>
  <script src="${assetUrl('/js/components.min.js')}" defer></script>
  <script src="${assetUrl('/js/icon-system.js')}" defer></script>
  <script src="${assetUrl('/js/locations-city.js')}" defer></script>
</body>
</html>`;
}

module.exports = {
  renderNewCityHtml,
  getCourseSpecs
};
