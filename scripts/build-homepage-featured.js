'use strict';

/**
 * Homepage generator (Phase 06). Fills the data-driven regions of index.html from canonical sources only:
 *   - hero goal panel            <!-- HOME:GOAL-PANEL:START --> … <!-- HOME:GOAL-PANEL:END -->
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

function buildGoalCards() {
  return GOAL_CARDS.map(g => {
    let count, from, href, meta;
    if (g.kids) {
      const kids = IDX_COURSES.filter(c => c.a === 'kids');
      count = kids.length; from = Math.min(...kids.map(c => c.fee)); href = g.href;
      meta = `${count} courses · ages listed per course`;
    } else {
      const m = g.filter ? IDX_COURSES.filter(g.filter) : IDX_COURSES.filter(c => hasGoal(c, g.goals) && !c.kids);
      count = m.length; from = Math.min(...m.map(c => c.fee));
      href = `/courses.html?goal=${g.goals.join(',')}${g.extraParam || ''}#all-courses`;
      meta = `${count} courses · from ${inr(from)}`;
    }
    return `          <a class="goal-card" id="goal-${g.id}" href="${escHtml(href)}" data-goal-card="${g.id}">
            <span class="goal-card-title">${escHtml(g.title)}</span>
            <span class="goal-card-text">${escHtml(g.text)}</span>
            <span class="goal-card-meta">${escHtml(meta)}<span class="goal-card-arrow" aria-hidden="true">→</span></span>
          </a>`;
  }).join('\n');
}

const PANEL_GOALS = [
  { goals: ['get_job'], label: GOAL_LABELS.get_job.en },
  { goals: ['start_freelancing'], label: GOAL_LABELS.start_freelancing.en },
  { goals: ['grow_business', 'start_business'], label: 'Grow or start a business' },
  { goals: ['learn_ai_automation'], label: GOAL_LABELS.learn_ai_automation.en }
];
function buildGoalPanel() {
  return PANEL_GOALS.map(p => {
    const s = goalStats(p.goals);
    return `            <li><a class="hero-goal-row" href="${escHtml(catalogueGoalUrl(p.goals))}"><span class="hero-goal-label">${escHtml(p.label)}</span><span class="hero-goal-meta">${s.count} courses · from ${inr(s.from)}</span><span class="hero-goal-arrow" aria-hidden="true">→</span></a></li>`;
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
  return CourseData.getAllAcademies().map(a => {
    const count = CourseData.getAcademyCourseCount(a.id);
    const from = CourseData.getAcademyStartingPrice(a.id);
    const intro = ACADEMY_INTRO[a.id] || a.description || '';
    return `          <a class="academy-card home-academy-card" id="academy-${escHtml(a.id)}" href="${escHtml(a.routePath)}">
            <span class="academy-icon home-academy-icon" aria-hidden="true">${NovaIcons.getAcademyIcon(a.id)}</span>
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
  return `            <li class="hero-fact-tiers">Fees: ${part('Certification Course', 'certification courses')} · ${part('Professional Program', 'professional programmes')} · ${part('Career Program', 'career programmes')}</li>`;
}

/* ---------------------------------------------------- recommended courses */
// Six need-based groups (brief §16). Each group takes the median-fee course of its candidates (ties broken by name) so the
// selection is representative of the group rather than its costliest or cheapest member.
function median(list) { const s = list.slice().sort((a, b) => a.price - b.price || a.name.localeCompare(b.name)); return s[Math.floor((s.length - 1) / 2)]; }
const idx = (id) => IDX_COURSES.find(c => c.id === id) || {};
const COURSE_GROUPS = [
  { key: 'beginner', label: 'Beginner-friendly', pick: median, filter: c => idx(c.id).bs === 'complete_beginner' && idx(c.id).cr === 'none' && c.programLevel === 'Professional Program' && c.academyId !== 'kids' },
  { key: 'short', label: 'Short course', pick: median, filter: c => c.durationWeeks > 0 && c.durationWeeks <= 6 && c.academyId !== 'kids' && CourseData.isCourseDemoEligible(c) },
  { key: 'budget', label: 'Within a small budget', pick: median, filter: c => c.price <= 5000 && c.academyId !== 'kids' && c.academyId !== 'career' },
  { key: 'career', label: 'Career programme', pick: median, filter: c => c.programLevel === 'Career Program' },
  { key: 'ai', label: 'AI skills', pick: median, filter: c => c.academyId === 'ai' && c.programLevel !== 'Career Program' },
  { key: 'creative', label: 'Creative', pick: median, filter: c => ['design', 'video', '3d'].includes(c.academyId) && c.programLevel === 'Professional Program' }
];
function selectGroupCourses() {
  const all = CourseData.getPublishedCourses();
  const taken = new Set(); const out = [];
  for (const g of COURSE_GROUPS) {
    const candidates = all.filter(c => !taken.has(c.id) && g.filter(c));
    if (!candidates.length) throw new Error(`Homepage course group "${g.key}" has no candidates`);
    const c = g.pick(candidates); taken.add(c.id); out.push({ group: g, course: c });
  }
  return out;
}
function renderGroupCard({ group, course }) {
  return `          <!-- ${escHtml(course.name)} (${course.id}) — ${escHtml(group.label)} -->\n` + NovaCourseCard.render(course, {
    tag: 'article', id: `home-course-${group.key}`, extraClass: 'home-course-card', hotTag: null,
    levelBadge: course.level, loading: 'lazy', sourceCta: 'home_featured_card',
    dataAttrs: { 'home-group': group.key, 'home-group-label': group.label },
    deps: { courseData: CourseData, icons: NovaIcons }
  }).trim().replace('<article class="course-card', `<article aria-label="${escHtml(group.label)}: ${escHtml(course.name)}" class="course-card`)
    .replace('<div class="course-thumbnail', `<span class="home-group-label">${escHtml(group.label)}</span>\n      <div class="course-thumbnail`);
}

/* ------------------------------------------------------------- fee tiers */
// Prose is built from the same computed range as the duration cell so the two cannot disagree (Reviewer A RA-04 / B RB-03).
const TIER_WORDING = {
  'Certification Course': d => `Single-skill courses of ${d}. Good for adding one tool or skill.`,
  'Professional Program': d => `Programmes of ${d} with course projects. The usual route into a new role.`,
  'Career Program': d => `Programmes of ${d} covering a whole job role end to end.`
};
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

  html = replaceBetween(html, '<!-- HOME:GOAL-PANEL:START -->', '<!-- HOME:GOAL-PANEL:END -->', buildGoalPanel(), '            ');
  html = replaceBetween(html, '<!-- HOME:GOALS:START -->', '<!-- HOME:GOALS:END -->', buildGoalCards(), '          ');
  html = replaceBetween(html, '<!-- HOME:ACADEMIES:START -->', '<!-- HOME:ACADEMIES:END -->', buildAcademyCards(), '          ');
  html = replaceBetween(html, '<!-- HOME:FEE-TIERS:START -->', '<!-- HOME:FEE-TIERS:END -->', buildFeeTiers(), '            ');
  html = replaceBetween(html, '<!-- HOME:LD-ACADEMIES:START -->', '<!-- HOME:LD-ACADEMIES:END -->', buildAcademyItemList(), '  ');
  html = replaceBetween(html, '<!-- HOME:TIER-LINE:START -->', '<!-- HOME:TIER-LINE:END -->', buildTierLine(), '            ');
  html = replaceBetween(html, '<!-- HOME:ACADEMY-OPTIONS:START -->', '<!-- HOME:ACADEMY-OPTIONS:END -->', buildAcademyOptions(), '                      ');

  const cardsHtml = selectGroupCourses().map(renderGroupCard).join('\n\n');
  const gridRegex = /(<div class="courses-grid" id="courses-grid">)[\s\S]*?(?=<\/div>\s*\r?\n\s*<!-- View All CTA -->)/;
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
  console.log(`✅ Updated index.html (${totalCount} courses, ${academyCount} academies, 8 goal cards, 6 need-based course cards, fee tiers, academy ItemList)`);
}

updateHomepage();
