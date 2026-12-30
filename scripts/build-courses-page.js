
function isCourseDemoEligible(course) {
  if (!course) return false;
  if (typeof course.demo_available === 'boolean') return course.demo_available;
  const type = (course.course_type || course.type || course.programLevel || '').toUpperCase();
  if (['MASTER', 'PROFESSIONAL', 'SPECIALIZATION', 'FOUNDATION', 'CAREER'].some(t => type.includes(t))) {
    return true;
  }
  const price = Math.max(
    typeof course.originalPrice === 'number' ? course.originalPrice : 0,
    typeof course.price === 'number' ? course.price : parseInt(String(course.price || '').replace(/\D/g, ''), 10) || 0
  );
  if (price >= 12000) return true;
  return false;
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

/**
 * Build Static Pre-rendered Course Catalog for courses.html
 * 
 * Pre-renders all 109 courses into initial HTML so crawlers without JavaScript
 * (OAI-SearchBot, Googlebot, Perplexity) see full course listings, links, titles,
 * prices, and structured data instead of 0 programs.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { assetUrl, rewriteAssetVersions } = require('../lib/build/asset-versions');
const FACTS = require('../lib/build/institutional-facts').getPublicFacts();
const vm = require('vm');

const ROOT_DIR = path.resolve(__dirname, '..');
const { renderCourseIcon, renderAcademyTagHtml } = require(path.join(ROOT_DIR, 'js', 'icon-system.js'));
const NovaCourseData = require(path.join(ROOT_DIR, 'js', 'course-data.js'));
const NovaCourseCard = require(path.join(ROOT_DIR, 'js', 'course-card.js'));
// Phase 05B: evidence flags for card badges and verified counts for the "Explore" sections come from the
// generated search index (scripts/generate-course-intelligence.js) through the same engine the page uses.
const SEARCH_INDEX = (() => { const w = {}; vm.runInNewContext(fs.readFileSync(path.join(ROOT_DIR, 'js', 'course-search-index.js'), 'utf8'), { window: w }); return w.NS_SEARCH_INDEX; })();
const SEARCH_ENGINE = require(path.join(ROOT_DIR, 'js', 'course-search.js')).create(SEARCH_INDEX);
const CARD_FACTS = {};
SEARCH_INDEX.courses.forEach(r => { CARD_FACTS[r.id] = { beginner: r.bs === 'complete_beginner', smartphone: r.mob === 1 && r.mobE === 'V' }; });
const CARD_DEPS = { courseData: NovaCourseData, icons: { renderCourseIcon, renderAcademyTagHtml } };
const ACADEMY_RECORDS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data', 'academies.json'), 'utf8')).academies;

/* ---------- Phase 05B: "Explore by career goal" and "Explore by academy" ----------
   Counts are computed from the same filter the catalogue applies when the card is followed, so a card
   never promises more (or fewer) courses than its destination shows. */
const GOAL_CARDS = [
  { goals: ['get_job'], icon: '💼' },
  { goals: ['start_freelancing'], icon: '🧑‍💻' },
  { goals: ['work_from_home'], icon: '🏠' },
  { goals: ['start_business', 'grow_business'], icon: '📈', label: 'Start or grow a business', hi: 'बिज़नेस शुरू करना या बढ़ाना' },
  { goals: ['become_creator'], icon: '🎥' },
  { goals: ['creative_skills'], icon: '🎨' },
  { goals: ['learn_ai_automation'], icon: '🤖' },
  { goals: ['learn_for_kids'], icon: '🧒' }
];
function buildGoalCardsHtml() {
  return GOAL_CARDS.map(card => {
    const label = card.label || SEARCH_INDEX.labels.goals[card.goals[0]].en;
    const hi = card.hi || SEARCH_INDEX.labels.goals[card.goals[0]].hi;
    const count = SEARCH_ENGINE.filter({ goals: card.goals }).length;
    if (!count) return '';
    const href = `/courses.html?goal=${card.goals.join(',')}#all-courses`;
    return `
        <a class="explore-goal-card" href="${href}" data-goals="${escapeHTML(card.goals.join(','))}">
          <span class="explore-goal-icon" aria-hidden="true">${card.icon}</span>
          <span class="explore-goal-label">${escapeHTML(label)}</span>
          <span class="explore-goal-hi" lang="hi">${escapeHTML(hi)}</span>
          <span class="explore-goal-count"><strong>${count}</strong> ${count === 1 ? 'course' : 'courses'}</span>
        </a>`;
  }).join('');
}
function buildAcademyCardsHtml() {
  return ACADEMY_RECORDS.filter(a => a.status === 'active').map(acad => {
    const list = PUBLISHED_COURSES.filter(c => c.academyId === acad.id && typeof c.price === 'number' && c.price > 0);
    const count = PUBLISHED_COURSES.filter(c => c.academyId === acad.id).length;
    const minFee = list.length ? Math.min(...list.map(c => c.price)) : null;
    return `
        <a class="explore-academy-card" href="${escapeHTML(acad.routePath)}" data-academy="${escapeHTML(acad.id)}" aria-label="${escapeHTML(acad.name)}: ${count} courses${minFee ? ', from ' + NovaCourseData.formatPriceINR(minFee) : ''}">
          <span class="explore-academy-icon" aria-hidden="true">${acad.icon || '🎓'}</span>
          <span class="explore-academy-name">${escapeHTML(acad.name)}</span>
          <span class="explore-academy-meta"><span><strong data-academy-count="${escapeHTML(acad.id)}">${count}</strong> ${count === 1 ? 'course' : 'courses'}</span>${minFee ? `<span>From <strong data-academy-from="${escapeHTML(acad.id)}">${NovaCourseData.formatPriceINR(minFee)}</strong></span>` : ''}</span>
        </a>`;
  }).join('');
}
function renderExploreSections(html) {
  const fill = (h, tag, body) => {
    const re = new RegExp(`(<!-- EXPLORE:${tag} -->)[\\s\\S]*?(<!-- /EXPLORE:${tag} -->)`);
    if (!re.test(h)) throw new Error(`courses.html is missing the EXPLORE:${tag} markers`);
    return h.replace(re, `$1${body}\n        $2`);
  };
  html = fill(html, 'GOALS', buildGoalCardsHtml());
  html = fill(html, 'ACADEMIES', buildAcademyCardsHtml());
  return html;
}

// 1. Load canonical course data
const PUBLISHED_COURSES = NovaCourseData.getPublishedCourses();
const ACADEMIES = NovaCourseData.getAllAcademies();

if (!Array.isArray(PUBLISHED_COURSES) || PUBLISHED_COURSES.length === 0) {
  console.error('❌ Failed to load canonical courses from NovaCourseData');
  process.exit(1);
}

console.log(`Loaded ${PUBLISHED_COURSES.length} courses from NovaCourseData`);

function renderCourseCardMediaHtml(course, bannerIconHtml, cardIndex = 0) {
  const rec = course && course.images && course.images.card ? course.images.card : null;
  if (!rec) {
    return {
      hasVisualClass: '',
      innerHtml: bannerIconHtml
    };
  }
  const loadingAttr = cardIndex < 3 ? 'eager' : 'lazy';
  return {
    hasVisualClass: ' has-course-visual',
    innerHtml: `<picture class="course-thumb-picture"><source media="(min-width: 768px)" srcset="${escapeHTML(rec.desktop)}" type="${escapeHTML(rec.mimeType || 'image/webp')}" width="${rec.width || 800}" height="${rec.height || 600}" /><img src="${escapeHTML(rec.mobile)}" alt="${escapeHTML(rec.alt || course.name)}" class="course-thumb-img" width="${rec.mobileWidth || 600}" height="${rec.mobileHeight || 450}" loading="${loadingAttr}" decoding="async" /></picture>`
  };
}

function buildCourseCardHTML(course, cardIndex = 0) {
  return NovaCourseCard.render(course, { index: cardIndex, sourceCta: 'catalogue_card_demo', facts: CARD_FACTS[course.id], deps: CARD_DEPS });
}

function generateCatalogSchema(courses) {
  const itemList = courses.map((c, idx) => ({
    "@type": "ListItem",
    "position": idx + 1,
    "item": {
      "@type": "Course",
      "@id": `https://novaskills.in/course-detail.html?id=${c.id}#course`,
      "name": c.name,
      "description": c.shortDesc || c.fullDesc || c.name,
      "url": `https://novaskills.in/course-detail.html?id=${c.id}`,
      "provider": {
        "@type": "EducationalOrganization",
        "name": "Nova Skills",
        "url": "https://novaskills.in"
      },
      "offers": {
        "@type": "Offer",
        "price": c.price,
        "priceCurrency": "INR",
        "category": c.programLevel || "Certification Course",
        "availability": "https://schema.org/InStock"
      }
    }
  }));

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": "https://novaskills.in/courses#webpage",
        "url": "https://novaskills.in/courses",
        "name": "109+ Job-Oriented Courses Across 12 Academies | Nova Skills",
        "description": "Explore 109+ job-oriented courses across 12 academies at Nova Skills — Digital Marketing, Coding, AI, Design, and Video Editing with placement assistance.",
        "breadcrumb": {
          "@type": "BreadcrumbList",
          "@id": "https://novaskills.in/courses#breadcrumb",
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
              "name": "Courses",
              "item": "https://novaskills.in/courses"
            }
          ]
        },
        "mainEntity": {
          "@type": "ItemList",
          "name": "Nova Skills Complete Course Catalog",
          "numberOfItems": courses.length,
          "itemListElement": itemList
        }
      }
    ]
  };

  return `<script type="application/ld+json" id="courses-catalog-jsonld">\n${JSON.stringify(schema, null, 2)}\n</script>`;
}

function updateCoursesPage() {
  const coursesPath = path.join(ROOT_DIR, 'courses.html');
  let html = fs.readFileSync(coursesPath, 'utf8');

  // 1. Update canonical & og:url to clean URL
  html = html.replace(/<link rel="canonical" href="[^"]*courses(\.html)?" \/>/g, '<link rel="canonical" href="https://novaskills.in/courses" />');
  html = html.replace(/<meta property="og:url" content="[^"]*courses(\.html)?" \/>/g, '<meta property="og:url" content="https://novaskills.in/courses" />');

  // 2. Update dynamic canonical counts
  html = html.replace(/<strong id="courses-showing-count">\d+<\/strong>/g, `<strong id="courses-showing-count">${PUBLISHED_COURSES.length}</strong>`);
  html = html.replace(/<strong id="mobile-results-number">\d+<\/strong>/g, `<strong id="mobile-results-number">${PUBLISHED_COURSES.length}</strong>`);
  html = html.replace(/<span id="sheet-preview-count">\d+<\/span>/g, `<span id="sheet-preview-count">${PUBLISHED_COURSES.length}</span>`);
  html = html.replace(/<span class="canonical-courses-count">[^<]+<\/span>/g, `<span class="canonical-courses-count">${PUBLISHED_COURSES.length}+</span>`);
  html = html.replace(/<span class="canonical-academies-count">[^<]+<\/span>/g, `<span class="canonical-academies-count">${ACADEMIES.length}</span>`);
  html = html.replace(/All Programs \(\d+\)/g, `All Programs (${PUBLISHED_COURSES.length})`);
  html = renderExploreSections(html);
  // Title and descriptions carry the live course/academy counts (approved wording, no superlatives)
  const n = FACTS.counts.coursesDisplay, a = FACTS.counts.academies;
  const title = `${n} Job-Oriented Courses Across ${a} Academies | Nova Skills`;
  const desc = `Explore ${n} job-oriented courses across ${a} academies at Nova Skills — Digital Marketing, Coding, AI, Design, and Video Editing with placement assistance on eligible courses.`;
  const social = `${a} Academies, ${n} practical courses with placement assistance on eligible courses. Find your ideal program.`;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
  html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${desc}$2`);
  html = html.replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${social}$2`);
  html = html.replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${social}$2`);
  html = html.replace(/(<meta (?:property="og:image:alt"|name="twitter:image:alt") content=")[^"]*(")/g, `$1Explore ${n} Career Courses — Nova Skills$2`);
  html = html.replace(/("name": ")109\+ Job-Oriented Courses Across 12 Academies \| Nova Skills(")/, `$1${title}$2`);
  html = html.replace(/("description": ")Explore 109\+ job-oriented courses across 12 academies at Nova Skills[^"]*(")/, `$1${desc}$2`);

  // 3. Inject JSON-LD schema into <head>
  const schemaTag = generateCatalogSchema(PUBLISHED_COURSES);
  if (html.includes('id="courses-catalog-jsonld"')) {
    html = html.replace(/<script type="application\/ld\+json" id="courses-catalog-jsonld">[\s\S]*?<\/script>/, schemaTag);
  } else {
    html = html.replace('</head>', `  ${schemaTag}\n</head>`);
  }

    // 4. Critical CSS injection for Course Card Demo Badge & CSS cache busting
  const badgeCriticalCss = `
.course-demo-indicator{display:block;width:100%;margin:10px 0 8px 0;box-sizing:border-box}
.course-demo-chip{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:8px!important;width:100%!important;max-width:100%!important;box-sizing:border-box!important;background:rgba(5,153,168,0.08)!important;border:1px solid rgba(5,153,168,0.22)!important;border-radius:6px!important;padding:7px 12px!important;font-family:inherit!important;font-size:0.8125rem!important;font-weight:600!important;color:#012B46!important;text-align:left!important;line-height:1.25!important;cursor:pointer;transition:background .15s ease,border-color .15s ease,transform .15s ease;white-space:nowrap!important;text-decoration:none!important}
.course-demo-chip:hover,.course-demo-chip:focus-visible{background:rgba(5,153,168,0.14)!important;border-color:rgba(5,153,168,0.45)!important;color:#012B46!important;outline:none!important}
.course-demo-chip svg{width:15px!important;height:15px!important;min-width:15px!important;min-height:15px!important;max-width:15px!important;max-height:15px!important;color:#0599a8!important;stroke:#0599a8!important;fill:none!important;flex-shrink:0!important;display:block!important}
.course-demo-chip span,.course-demo-chip .demo-chip-text{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#012B46!important;font-weight:600!important}
`;
  if (!html.includes('.course-demo-chip')) {
    html = html.replace('</style>', badgeCriticalCss + '\n</style>');
  }
  // Cache-busting: every local bundle reference is rewritten to its content hash (lib/build/asset-versions.js)
  html = rewriteAssetVersions(html, coursesPath).html;

  // 5. Pre-render course cards inside #courses-grid-page
  const cardsHtml = PUBLISHED_COURSES.map((c, idx) => buildCourseCardHTML(c, idx)).join('\n');
  const gridRegex = /<div class="courses-grid-page" id="courses-grid-page">[\s\S]*?(?=\s*<!-- No results container -->)/;
  const replacementGrid = `<div class="courses-grid-page" id="courses-grid-page">\n${cardsHtml}\n        </div>`;

  if (!gridRegex.test(html)) {
    console.error('❌ Could not find <div class="courses-grid-page" id="courses-grid-page"> in courses.html');
    process.exit(1);
  }

  html = html.replace(gridRegex, replacementGrid);
  if (!html.includes('/js/icon-system.js')) {
    html = html.replace(/<script src="\/js\/courses\.min\.js\?v=[^"]*"/, (m) => `<script src="${assetUrl('/js/icon-system.js')}" defer></script>\n  ${m}`);
  }

  fs.writeFileSync(coursesPath, html, 'utf8');
  console.log(`✅ Successfully updated courses.html with ${PUBLISHED_COURSES.length} pre-rendered course cards, clean canonical & CollectionPage schema.`);
}

updateCoursesPage();
