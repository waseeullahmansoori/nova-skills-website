'use strict';

/**
 * Homepage generator (Phase 06). Fills the data-driven regions of index.html from canonical sources only:
 *   - goal pathway cards         <!-- HOME:GOALS:START --> … <!-- HOME:GOALS:END -->
 *   - academy grid               <!-- HOME:ACADEMIES:START --> … <!-- HOME:ACADEMIES:END -->
 *   - recommended course cards   <div class="courses-grid" id="courses-grid"> … <!-- View All CTA -->
 *   - fee tier table             <!-- HOME:FEE-TIERS:START --> … <!-- HOME:FEE-TIERS:END -->
 *   - academy ItemList JSON-LD   <!-- HOME:LD-ACADEMIES:START --> … <!-- HOME:LD-ACADEMIES:END -->
 *   - canonical count / price spans
 * Every number on the page that describes the catalogue is derived here; nothing is hard-coded.
 * Idempotent: repeated runs produce byte-identical output.
 */

const fs = require('fs');
const path = require('path');
const CourseData = require('../js/course-data.js');
const NovaCourseCard = require('../js/course-card.js');
const NovaIcons = require('../js/icon-system.js');

const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'index.html');

// Search index (goal vocabulary + per-course goal flags). Loaded the same way the browser does.
global.window = global.window || {};
require('../js/course-search-index.js');
const SEARCH = global.window.NS_SEARCH_INDEX;
const FACTS = require('../lib/build/institutional-facts').getPublicFacts();
const FULL_FACTS = require('../lib/build/institutional-facts').getFacts();
const PUBLIC_CAMPUSES = require('../lib/build/institutional-facts').getPublicFacts().delivery.campuses || [];
function buildCampusOptions() { return PUBLIC_CAMPUSES.map(c => `<option value="${escHtml(c.id)}">${escHtml(c.shortName)}${c.headOffice ? ' (head office)' : ''} — ${escHtml(c.postalCode)}</option>`).join('\n'); }
function buildFooterCampuses() { return '<ul class="footer-campus-list">' + PUBLIC_CAMPUSES.map(c => `<li><strong>${c.headOffice ? 'Head office &amp; classes' : 'Classes'} · ${escHtml(c.shortName)}</strong><br />${escHtml(c.streetAddress)}, ${escHtml(c.addressLocality)}, ${escHtml(c.addressRegion)} – ${escHtml(c.postalCode)}${c.mapUrl ? ` <a href="${escHtml(c.mapUrl)}" target="_blank" rel="noopener noreferrer">Map ↗</a>` : ''}</li>`).join('') + '</ul>'; } // build-time only: read to decide whether a gated credential may render
const factAt = key => key.split('.').reduce((o, k) => (o && o[k] !== undefined ? o[k] : undefined), FACTS);
const ldScript = obj => `  <script type="application/ld+json">\n  ${JSON.stringify(obj, null, 2).replace(/</g, '\\u003c').replace(/\n/g, '\n  ')}\n  </script>`;
const IDX_COURSES = Array.isArray(SEARCH.courses) ? SEARCH.courses : Object.values(SEARCH.courses);
const GOAL_LABELS = SEARCH.labels.goals;

function escHtml(str) {
  return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const inr = (n) => CourseData.formatPriceINR(n);

/* ------------------------------------------------------------------ goals */
function hasGoal(c, goals) { return goals.some(g => (c.g1 || []).includes(g) || (c.g2 || []).includes(g)); }
function goalStats(goals) {
  const m = IDX_COURSES.filter(c => hasGoal(c, goals) && !c.kids);
  return { count: m.length, from: m.length ? Math.min(...m.map(c => c.fee)) : null };
}
function catalogueGoalUrl(goals) { return `/courses.html?goal=${goals.join(',')}#all-courses`; }

// Eight pathways (brief §14). Copy is written for a first-time visitor; counts come from the index at build time.
const GOAL_CARDS = [
  { id: 'start-career', goals: ['get_job', 'change_career'], title: 'Start my career', text: 'Job-focused courses for freshers and career changers.' },
  { id: 'job-ready', goals: ['get_job'], extraParam: '&type=Professional%20Program', filter: c => hasGoal(c, ['get_job']) && c.pl === 'Professional Program', title: 'Get job-ready skills', text: 'Professional programmes with portfolio work.' },
  { id: 'freelancing', goals: ['start_freelancing'], title: 'Start freelancing', text: 'Skills you can sell to clients, plus how to find them.' },
  { id: 'business', goals: ['grow_business', 'start_business'], title: 'Grow my business', text: 'Marketing, websites and automation for owners and teams.' },
  { id: 'ai', goals: ['learn_ai_automation'], title: 'Learn AI and automation', text: 'Practical AI tools and workflows, no coding required to begin.' },
  { id: 'creator', goals: ['become_creator'], title: 'Become a content creator', text: 'Video, YouTube, podcasting and personal branding.' },
  { id: 'upgrade', goals: ['upgrade_skills'], title: 'Upgrade my existing skills', text: 'Short courses that add one tool or skill to what you already do.' },
  { id: 'child', kids: true, title: 'A course for my child', text: 'Kids Tech Academy — age suitability is shown on each course page.', href: '/academies/kids-tech/' }
];

// Owner-selected flagship courses (brief §06.3, in this order). Used as the "best fit" of a pathway when one of them serves that goal.
const FLAGSHIP_IDS = ['generative-ai-video-production-professional', 'dm-professional', 'ai-for-business-pro', 'ai-jewellery-design-cad-pro', 'archviz-mastery', 'ai-assisted-full-stack-web-development', 'youtube-mastery'];
const RELATED_PATHWAY = { 'start-career': 'job-ready', 'job-ready': 'upgrade', freelancing: 'creator', business: 'ai', ai: 'business', creator: 'freelancing', upgrade: 'start-career', child: 'upgrade' };
const courseHref = c => `/course-detail.html?id=${encodeURIComponent(c.id)}`;
function pathwayPicks(g) {
  const pool = g.kids ? IDX_COURSES.filter(c => c.a === 'kids') : (g.filter ? IDX_COURSES.filter(g.filter) : IDX_COURSES.filter(c => hasGoal(c, g.goals) && !c.kids));
  const primary = g.kids ? pool : pool.filter(c => g.goals.some(x => (c.g1 || []).includes(x)));
  const byFee = arr => [...arr].sort((a, b) => a.fee - b.fee || a.n.localeCompare(b.n));
  // best fit: the first flagship (in owner order) that serves the goal as a primary goal, else any flagship in the pool,
  // else the median-fee professional/career programme among primary matches (the Phase 06 rule)
  let best = FLAGSHIP_IDS.map(id => primary.find(c => c.id === id)).find(Boolean) || FLAGSHIP_IDS.map(id => pool.find(c => c.id === id)).find(Boolean);
  if (!best) { const prog = byFee((primary.length ? primary : pool).filter(c => /Professional|Career/.test(c.pl))); best = prog[Math.floor(prog.length / 2)] || byFee(primary.length ? primary : pool)[0]; }
  const affordable = byFee(pool.filter(c => c.id !== best.id))[0] || null;
  return { pool, best, affordable };
}
function buildGoalCards() {
  return GOAL_CARDS.map((g, i) => {
    const { pool, best, affordable } = pathwayPicks(g);
    const count = pool.length;
    const allHref = g.kids ? g.href : `/courses.html?goal=${g.goals.join(',')}${g.extraParam || ''}#all-courses`;
    const allLabel = g.kids ? `Explore all ${count} Kids Tech courses` : `Explore all ${count} matching courses`;
    const rel = GOAL_CARDS.find(x => x.id === RELATED_PATHWAY[g.id]);
    const pick = (label, c) => c ? `            <div class="goal-pick"><dt>${label}</dt><dd><a href="${escHtml(courseHref(c))}">${escHtml(c.n)}</a><span class="goal-pick-fee">${escHtml(inr(c.fee))}${g.kids ? '' : ''}</span></dd></div>` : '';
    return `          <article class="goal-card${i >= 4 ? ' goal-card-more' : ''}" id="goal-${g.id}" data-goal-card="${g.id}">
            <h3 class="goal-card-title">${escHtml(g.title)}</h3>
            <p class="goal-card-text">${escHtml(g.text)}</p>
            <dl class="goal-picks">
${pick('Best fit', best)}
${pick(g.kids ? 'Also consider' : 'Affordable alternative', affordable)}
            </dl>
            <p class="goal-card-related">Another pathway: <a href="#goal-${rel.id}">${escHtml(rel.title)}</a></p>
            <a class="goal-card-meta goal-card-all" href="${escHtml(allHref)}">${escHtml(allLabel)}<span class="goal-card-arrow" aria-hidden="true">→</span></a>
          </article>`;
  }).join('\n');
}

/* -------------------------------------------------------------- academies */
// One plain-language line per academy for a first-time visitor (brief §15). Names, routes and counts come from data.
const ACADEMY_INTRO = {
  'digital-marketing': 'Run marketing for a business or clients: SEO, social media, Google and Meta ads, analytics.',
  ai: 'Use AI tools and automation at work, from prompts to agents, without needing a technical background to start.',
  design: 'Graphic, brand and UI/UX design with Photoshop, Illustrator, Figma and Canva.',
  programming: 'Learn to code and build software: Python, web development, APIs and databases.',
  nocode: 'Build websites and online stores without code: WordPress, Shopify, Webflow, Framer.',
  video: 'Edit video and create motion graphics with Premiere Pro, After Effects and DaVinci Resolve.',
  '3d': '3D modelling, architectural visualisation and rendering with 3ds Max, Blender and Cinema 4D.',
  career: 'Find clients and jobs: freelancing, proposals, resumes, LinkedIn and interview preparation.',
  communication: 'Spoken English, business communication, presentations and public speaking.',
  kids: 'Coding, robotics, AI basics and web design for school-age learners; ages are listed per course.',
  creator: 'Grow on YouTube and short video, start a podcast, build a personal brand.',
  office: 'Work faster with Excel, Word, PowerPoint, Google Workspace, Notion and Tally.'
};
function buildAcademyCards() {
  return CourseData.getAllAcademies().map((a, i) => {
    const count = CourseData.getAcademyCourseCount(a.id);
    const from = CourseData.getAcademyStartingPrice(a.id);
    const intro = ACADEMY_INTRO[a.id] || a.description || '';
    return `          <a class="academy-card home-academy-card${i >= 6 ? ' academy-more' : ''}" id="academy-${escHtml(a.id)}" href="${escHtml(a.routePath)}">
            <span class="academy-icon home-academy-icon" aria-hidden="true">${NovaIcons.renderAcademyIcon(a.id, 22)}</span>
            <span class="academy-name">${escHtml(a.name)}</span>
            <span class="academy-desc">${escHtml(intro)}</span>
            <span class="academy-meta">
              <span class="meta-badge" data-academy-course-badge="${escHtml(a.id)}">${count} Courses</span>
              <span class="meta-badge" data-academy-price-badge="${escHtml(a.id)}">From ${inr(from)}</span>
            </span>
            <span class="academy-link"><span>Explore academy</span><span class="arrow-icon" aria-hidden="true">→</span></span>
          </a>`;
  }).join('\n');
}
function buildAcademyItemList() {
  const items = CourseData.getAllAcademies().map((a, i) => ({
    '@type': 'ListItem', position: i + 1, name: a.name, url: `https://novaskills.in${a.routePath}`
  }));
  const ld = { '@context': 'https://schema.org', '@type': 'ItemList', '@id': 'https://novaskills.in/#academies', name: 'Nova Skills academies', numberOfItems: items.length, itemListElement: items };
  return ldScript(ld);
}

/* FAQPage JSON-LD is generated from the rendered accordion so the two can never drift (Reviewer A RA-02). data-fact spans are
   resolved from the facts file and canonical spans have already been rewritten when this runs. */
function buildFaqLd(html) {
  const items = [];
  const re = /<button class="faq-question"[^>]*>([\s\S]*?)<span class="faq-icon"[\s\S]*?<div class="faq-answer"[^>]*>\s*<p>([\s\S]*?)<\/p>/g;
  let m;
  while ((m = re.exec(html))) {
    const resolve = s => s.replace(/<span data-fact="([^"]+)">[\s\S]*?<\/span>/g, (_, k) => { const v = factAt(k); return v === undefined ? '' : String(v); });
    const text = s => resolve(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
    items.push({ '@type': 'Question', name: text(m[1]), acceptedAnswer: { '@type': 'Answer', text: text(m[2]) } });
  }
  if (items.length < 5) throw new Error('FAQ accordion not found for FAQPage JSON-LD');
  return ldScript({ '@context': 'https://schema.org', '@type': 'FAQPage', '@id': 'https://novaskills.in/#faq', mainEntity: items });
}
function buildAcademyOptions() {
  return CourseData.getAllAcademies().map(a => `                      <option value="${escHtml(a.id)}">${escHtml(a.name)}</option>`).join('\n');
}
function monthsOf(c) { const m = String(c.duration || '').match(/(\d+)\s*month/i); return m ? Number(m[1]) : Math.round((c.durationWeeks || 0) / 4.345); }
function buildTierLine() {
  const all = CourseData.getPublishedCourses();
  const part = (level, label) => { const fees = all.filter(c => c.programLevel === level).map(c => c.price); return `${label} ${inr(Math.min(...fees))}–${inr(Math.max(...fees))}`; };
  return `          <p class="fee-tier-line">Fees: ${part('Certification Course', 'certification courses')} · ${part('Professional Program', 'professional programmes')} · ${part('Career Program', 'career programmes')}</p>`;
}

/* ------------------------------------------------------ featured courses */
// Exactly the seven owner-selected flagship courses, in the owner's order (brief §06.3). Names, fees, durations, levels and
// modes come from the canonical course data; the one-line outcome is an editorial summary of that course's published
// learning outcomes (data/courses.json → learningOutcomes) and the short level label is a faithful shortening of course.level.
const FLAGSHIPS = [
  { id: 'generative-ai-video-production-professional', outcome: 'Turn a brief into scripts, shot plans and AI-generated video with Firefly, Veo, Kling and Runway.', level: 'Professional' },
  { id: 'dm-professional', outcome: 'Run SEO, Google Ads and Meta Ads campaigns and report the results in Google Analytics 4.', level: 'Beginner+' },
  { id: 'ai-for-business-pro', outcome: 'Find the repetitive work in a business and automate it with n8n, a CRM and AI tools.', level: 'Professional' },
  { id: 'ai-jewellery-design-cad-pro', outcome: 'Design jewellery and produce dimensioned 3D CAD models in Rhino and MatrixGold.', level: 'Beginner to Professional' },
  { id: 'archviz-mastery', outcome: 'Model interiors and exteriors in 3ds Max and render them with V-Ray and Twinmotion.', level: 'Career Mastery' },
  { id: 'ai-assisted-full-stack-web-development', outcome: 'Build and deploy production web applications with Next.js, React, TypeScript and PostgreSQL.', level: 'Intermediate to Professional' },
  { id: 'youtube-mastery', outcome: 'Research a niche, position a channel and grow it with YouTube Studio and Analytics.', level: 'Professional' }
];
function selectFlagships() {
  return FLAGSHIPS.map((f, i) => {
    const course = CourseData.getCourseById(f.id);
    if (!course || course.status !== 'published') throw new Error(`Flagship course "${f.id}" is missing or not published`);
    return { spec: f, course, rank: i + 1 };
  });
}
function renderFlagshipCard({ spec, course, rank }) {
  return `          <!-- ${String(rank).padStart(2, '0')} ${escHtml(course.name)} (${course.id}) -->\n` + NovaCourseCard.render(course, {
    tag: 'article', variant: 'compact', id: `featured-${course.id}`, extraClass: 'home-course-card home-featured-card' + (rank > 3 ? ' featured-more' : ''), hotTag: null,
    levelBadge: spec.level, outcome: spec.outcome, rank, loading: 'lazy', sourceCta: 'home_featured_card',
    dataAttrs: { 'featured-rank': String(rank) },
    deps: { courseData: CourseData, icons: NovaIcons }
  }).trim();
}

const TIER_WORDING = {
  'Certification Course': d => `Single-skill courses of ${d}. Good for adding one tool or skill.`,
  'Professional Program': d => `Programmes of ${d} with course projects. The usual route into a new role.`,
  'Career Program': d => `Programmes of ${d} covering a whole job role end to end.`
};
/* ------------------------------------------------------- Skill India gate */
// The Skill India credential renders ONLY when the facts oracle says the public claim is allowed AND a verified certificate
// asset is on file. Until then the slot stays empty (an HTML comment); no placeholder, no wording, no badge.
function buildSkillIndia() {
  const si = (FULL_FACTS && FULL_FACTS.skillIndia) || {};
  const ok = si.publishable === true && si.publicClaimAllowed === true && typeof si.approvedWording === 'string' && si.approvedWording.trim() && si.certificateThumbnail && si.pageUrl;
  if (!ok) return `<!-- Skill India credential withheld: facts.skillIndia.publicClaimAllowed=${si.publicClaimAllowed === true} (verification status: ${escHtml(si.verificationStatus || 'unknown')}) -->`;
  return `<div class="home-msme home-credential" id="skill-india">
          <a class="home-msme-thumb" href="${escHtml(si.pageUrl)}" aria-label="View the Skill India registration certificate">
            <img src="${escHtml(si.certificateThumbnail)}" alt="Thumbnail of the Skill India registration certificate" width="160" height="113" loading="lazy" decoding="async" />
          </a>
          <div class="home-msme-body">
            <h3>${escHtml(si.approvedWording)}</h3>
            ${si.registrationIdentifier ? `<p class="home-msme-number">Registration: ${escHtml(si.registrationIdentifier)}</p>` : ''}
            ${si.disclaimer ? `<p class="home-msme-disclaimer">${escHtml(si.disclaimer)}</p>` : ''}
            <a class="home-msme-link" href="${escHtml(si.pageUrl)}">View Skill India Registration</a>
          </div>
        </div>`;
}

function buildFeeTiers() {
  const all = CourseData.getPublishedCourses();
  const order = ['Certification Course', 'Professional Program', 'Career Program'];
  const rows = order.map(level => {
    const list = all.filter(c => c.programLevel === level);
    const fees = list.map(c => c.price); const weeks = list.map(c => c.durationWeeks).filter(Boolean); const months = list.map(monthsOf).filter(Boolean);
    const dur = level === 'Certification Course' ? `${Math.min(...weeks)}–${Math.max(...weeks)} weeks` : `${Math.min(...months)}–${Math.max(...months)} months`;
    const prose = level === 'Certification Course' ? `${Math.min(...weeks)} to ${Math.max(...weeks)} weeks` : `${Math.min(...months)} to ${Math.max(...months)} months`;
    return `            <tr>
              <th scope="row">${escHtml(level)}s</th>
              <td data-label="Courses">${list.length}</td>
              <td data-label="Duration">${escHtml(dur)}</td>
              <td data-label="Current fee range">${inr(Math.min(...fees))} – ${inr(Math.max(...fees))}</td>
              <td data-label="What it is for">${escHtml(TIER_WORDING[level](prose))}</td>
            </tr>`;
  });
  return rows.join('\n');
}

/* ------------------------------------------------------------------ apply */
function replaceBetween(html, startMarker, endMarker, body, indentEnd) {
  const re = new RegExp(`(${startMarker.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})[\\s\\S]*?(${endMarker.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})`);
  if (!re.test(html)) throw new Error(`Marker pair not found in index.html: ${startMarker}`);
  return html.replace(re, (m, a, b) => `${a}\n${body}\n${indentEnd || ''}${b}`);
}

function updateHomepage() {
  let html = fs.readFileSync(INDEX_PATH, 'utf8');
  const totalCount = CourseData.getGlobalCourseCount();
  const academyCount = CourseData.getTotalAcademiesCount();
  const startingPrice = CourseData.getCanonicalStartingPrice();

  html = replaceBetween(html, '<!-- HOME:GOALS:START -->', '<!-- HOME:GOALS:END -->', buildGoalCards(), '          ');
  html = replaceBetween(html, '<!-- HOME:ACADEMIES:START -->', '<!-- HOME:ACADEMIES:END -->', buildAcademyCards(), '          ');
  html = replaceBetween(html, '<!-- HOME:FEE-TIERS:START -->', '<!-- HOME:FEE-TIERS:END -->', buildFeeTiers(), '            ');
  html = replaceBetween(html, '<!-- HOME:LD-ACADEMIES:START -->', '<!-- HOME:LD-ACADEMIES:END -->', buildAcademyItemList(), '  ');
  html = replaceBetween(html, '<!-- HOME:CAMPUS-OPTIONS:START -->', '<!-- HOME:CAMPUS-OPTIONS:END -->', buildCampusOptions(), '                      ');
  html = replaceBetween(html, '<!-- HOME:CAMPUSES:START -->', '<!-- HOME:CAMPUSES:END -->', buildFooterCampuses(), '');
  html = replaceBetween(html, '<!-- HOME:TIER-LINE:START -->', '<!-- HOME:TIER-LINE:END -->', buildTierLine(), '            ');
  html = replaceBetween(html, '<!-- HOME:SKILL-INDIA:START -->', '<!-- HOME:SKILL-INDIA:END -->', buildSkillIndia(), '        ');
  html = replaceBetween(html, '<!-- HOME:ACADEMY-OPTIONS:START -->', '<!-- HOME:ACADEMY-OPTIONS:END -->', buildAcademyOptions(), '                      ');

  const cardsHtml = selectFlagships().map(renderFlagshipCard).join('\n\n');
  const gridRegex = /(<div class="courses-grid[^"]*" id="courses-grid">)[\s\S]*?(?=<\/div>\s*\r?\n\s*<!-- View All CTA -->)/;
  if (!gridRegex.test(html)) throw new Error('Could not locate #courses-grid inside index.html');
  html = html.replace(gridRegex, (m, open) => `${open}\n\n${cardsHtml}\n        `);

  html = html.replace(/(<span class="canonical-courses-count">)[^<]*(<\/span>)/g, `$1${totalCount}+$2`);
  html = html.replace(/(<span class="canonical-courses-exact">)[^<]*(<\/span>)/g, `$1${totalCount}$2`);
  html = html.replace(/(<span class="canonical-academies-count">)[^<]*(<\/span>)/g, `$1${academyCount}$2`);
  html = html.replace(/(<span class="canonical-starting-price">)[^<]*(<\/span>)/g, `$1${inr(startingPrice)}$2`);
  html = html.replace(/(<span class="canonical-max-price">)[^<]*(<\/span>)/g, `$1${inr(Math.max(...CourseData.getPublishedCourses().map(c => c.price)))}$2`);
  const published = CourseData.getPublishedCourses();
  html = html.replace(/(<span class="canonical-demo-count">)[^<]*(<\/span>)/g, `$1${published.filter(c => CourseData.isCourseDemoEligible(c)).length}$2`);
  html = html.replace(/(<span class="canonical-placement-count">)[^<]*(<\/span>)/g, `$1${published.filter(c => c.placementSupport).length}$2`);
  // FAQPage JSON-LD last, from the rendered accordion (after every span above has been rewritten)
  html = replaceBetween(html, '<!-- HOME:LD-FAQ:START -->', '<!-- HOME:LD-FAQ:END -->', buildFaqLd(html), '  ');

  fs.writeFileSync(INDEX_PATH, html, 'utf8');
  console.log(`✅ Updated index.html (${totalCount} courses, ${academyCount} academies, 8 goal cards, 7 flagship course cards, fee tiers, academy ItemList)`);
}

updateHomepage();
