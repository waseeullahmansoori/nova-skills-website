/**
 * Technical SEO Phase 1 Pilot Audit Script
 * Validates pre-rendered HTML, SEO metadata, JSON-LD schema, and hydration compatibility.
 *
 * History: the original pilot asserted against the one-day static directory courses/digital-marketing-pro/index.html
 * (ecdccb5), which was removed the same day by f1e8a19 when edge rendering of _rendered_courses/ superseded it.
 * `digital-marketing-pro` survives only as a course-id alias (js/course-data.js COURSE_ID_ALIASES). The pilot now
 * audits the successor's pre-rendered page and derives every expectation from canonical course data instead of
 * literals, so it can never again point at a page that does not exist.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const NovaCourseData = require('../js/course-data.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const PILOT_COURSE_ALIAS = 'digital-marketing-pro';
const SITE_ORIGIN = 'https://novaskills.in';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Generated markup escapes entities; tolerate either form when matching text content.
function htmlIncludes(html, text) {
  return html.includes(escapeHtml(text)) || html.includes(text);
}

function finish() {
  console.log(`\n========================================`);
  console.log(`PILOT AUDIT RESULTS: ${passedTests}/${totalTests} Passed (${failedTests} Failed)`);
  console.log(`========================================\n`);
  if (failedTests > 0) {
    process.exit(1);
  }
  console.log('🎉 STATIC PILOT AUDIT PASSED 100%!');
}

console.log('=== TECHNICAL SEO PHASE 1 PILOT AUDIT ===\n');

// 1. Resolve the pilot course through the canonical data layer (alias → successor) and locate its pre-rendered page
const course = NovaCourseData.getCourseById(PILOT_COURSE_ALIAS);
assert(!!course && !!course.id, `Pilot course id "${PILOT_COURSE_ALIAS}" resolves through js/course-data.js (→ ${course ? course.id : 'unresolved'})`);
if (!course) {
  finish();
  return;
}

const PILOT_HTML_PATH = path.join(ROOT_DIR, '_rendered_courses', `${course.id}.html`);
const pilotExists = fs.existsSync(PILOT_HTML_PATH);
assert(pilotExists, `Pre-rendered page _rendered_courses/${course.id}.html exists`);
if (!pilotExists) {
  // Never read a path whose existence just failed an assertion — report the summary instead of crashing.
  finish();
  return;
}

const html = fs.readFileSync(PILOT_HTML_PATH, 'utf8').replace(/\r\n/g, '\n');
const courseName = course.name || course.title;
const canonicalUrl = `${SITE_ORIGIN}/course-detail.html?id=${course.id}`;
const priceFormatted = `₹${Number(course.price).toLocaleString('en-IN')}`;
const hasOffer = typeof course.originalPrice === 'number' && course.originalPrice > course.price;
const guidedHours = course.guidedHours || course.hours;

// 2. Title & H1
const titleMatch = html.match(/<title id="page-title">([^<]+)<\/title>/i);
assert(titleMatch && htmlIncludes(titleMatch[1], courseName), `Page title contains canonical course name: "${titleMatch ? titleMatch[1] : 'NONE'}"`);

const h1Match = html.match(/<h1[^>]*id="detail-title"[^>]*>([\s\S]*?)<\/h1>/i);
assert(h1Match && h1Match[1].trim() === escapeHtml(courseName), `H1 is exact canonical name: "${h1Match ? h1Match[1].trim() : 'NONE'}"`);

// 3. Meta Description & Canonical
const metaDescMatch = html.match(/<meta\s+name="description"\s+id="page-meta-desc"\s+content="([^"]+)"/i);
assert(metaDescMatch && htmlIncludes(metaDescMatch[1], courseName), `Meta description populated with course name: "${metaDescMatch ? metaDescMatch[1].slice(0, 80) : 'NONE'}…"`);

const canonMatch = html.match(/<link\s+rel="canonical"\s+id="page-canonical"\s+href="([^"]+)"/i);
assert(canonMatch && canonMatch[1] === canonicalUrl, `Canonical URL is the course-detail canonical: "${canonMatch ? canonMatch[1] : 'NONE'}"`);

// 4. Meta tags for course-id and prerendered
assert(html.includes(`<meta name="course-id" content="${course.id}" />`), `Meta course-id is ${course.id}`);
assert(html.includes('<meta name="prerendered" content="true" />'), 'Meta prerendered is true');

// 5. Open Graph & Twitter
assert(html.includes(`<meta property="og:url" id="og-url" content="${canonicalUrl}" />`), 'OG URL matches the canonical URL');
const ogTitle = (html.match(/<meta property="og:title" id="og-title" content="([^"]+)"/i) || [])[1] || '';
const twTitle = (html.match(/<meta name="twitter:title" id="tw-title" content="([^"]+)"/i) || [])[1] || '';
assert(htmlIncludes(ogTitle, courseName), `OG title is course-specific: "${ogTitle.slice(0, 80)}"`);
assert(htmlIncludes(twTitle, courseName), `Twitter title is course-specific: "${twTitle.slice(0, 80)}"`);

// 6. Pricing & Commercial Values (derived from canonical data — launch offers render strike-through + badge, others must not)
assert(html.includes(priceFormatted), `Selling price ${priceFormatted} is pre-rendered in HTML`);
if (hasOffer) {
  const originalFormatted = `₹${Number(course.originalPrice).toLocaleString('en-IN')}`;
  assert(html.includes(originalFormatted), `Original price ${originalFormatted} is pre-rendered in HTML`);
  assert(html.includes(`${course.discount}% OFF`), `Discount badge ${course.discount}% OFF is pre-rendered in HTML`);
} else {
  assert(!/\d+% OFF/.test(html), 'No discount badge rendered for a course without an approved launch offer');
}
assert(html.includes(`${course.duration} (${guidedHours} Hours)`), `Duration ${course.duration} (${guidedHours} Hours) is pre-rendered`);

// 7. Curriculum & Lessons
const curriculum = Array.isArray(course.curriculum) ? course.curriculum : [];
assert(curriculum.length > 0, `Canonical curriculum has modules (found ${curriculum.length})`);
curriculum.forEach((mod, i) => {
  const modTitle = mod.title || mod.module || mod.name || '';
  assert(modTitle && htmlIncludes(html, modTitle), `Module ${i + 1} title pre-rendered: "${modTitle}"`);
});
const moduleTitleCount = (html.match(/class="module-title"/g) || []).length;
assert(moduleTitleCount === curriculum.length, `Rendered module count (${moduleTitleCount}) equals canonical curriculum length (${curriculum.length})`);

// 8. Tools
const tools = Array.isArray(course.tools) ? course.tools : [];
assert(tools.length > 0, `Canonical course lists tools (found ${tools.length})`);
tools.forEach(tool => {
  assert(htmlIncludes(html, tool), `Core tool pre-rendered: ${tool}`);
});

// 9. Structured Data JSON-LD Schema
const schemaMatch = html.match(/<script type="application\/ld\+json" id="ns-dynamic-course-schema">([\s\S]*?)<\/script>/i);
assert(!!schemaMatch, 'Schema.org JSON-LD script is present in raw HTML');

if (schemaMatch) {
  try {
    const schema = JSON.parse(schemaMatch[1]);
    const graph = schema['@graph'] || [];
    assert(graph.some(e => e['@type'] === 'EducationalOrganization'), 'Schema has EducationalOrganization');
    assert(graph.some(e => e['@type'] === 'BreadcrumbList'), 'Schema has BreadcrumbList');

    const courseItem = graph.find(e => e['@type'] === 'Course');
    assert(!!courseItem, 'Schema has Course entity');
    if (courseItem) {
      assert(courseItem.name === courseName, `Course schema name is exact: "${courseItem.name}"`);
      assert(courseItem.offers && courseItem.offers.price === course.price, `Course schema offers price is ${priceFormatted} (found ${courseItem.offers ? courseItem.offers.price : 'none'})`);
      assert(courseItem.offers && courseItem.offers.url === canonicalUrl, 'Course schema offer URL is the canonical URL');
      const instance = Array.isArray(courseItem.hasCourseInstance) ? courseItem.hasCourseInstance[0] : courseItem.hasCourseInstance;
      assert(instance && instance.courseWorkload === `${guidedHours} Hours`, `Course schema workload is ${guidedHours} Hours (found ${instance ? instance.courseWorkload : 'none'})`);
      assert(Array.isArray(courseItem.syllabusSections) && courseItem.syllabusSections.length === curriculum.length, `Course schema has ${curriculum.length} syllabus sections (found ${Array.isArray(courseItem.syllabusSections) ? courseItem.syllabusSections.length : 0})`);
    }

    const faqItem = graph.find(e => e['@type'] === 'FAQPage');
    assert(!!faqItem, 'Schema has FAQPage entity');
    if (faqItem) {
      assert(Array.isArray(faqItem.mainEntity) && faqItem.mainEntity.length >= 3, `FAQPage schema has ${Array.isArray(faqItem.mainEntity) ? faqItem.mainEntity.length : 0} Q&As`);
    }
  } catch (err) {
    assert(false, `Schema JSON parsing failed: ${err.message}`);
  }
}

// 10. Check that NO skeleton placeholder classes remain
const skeletonCount = (html.match(/course-skeleton/g) || []).length;
assert(skeletonCount === 0, `Raw HTML contains ZERO skeleton placeholder classes (found ${skeletonCount})`);

// 11. Breadcrumbs Home link is root-relative
assert(html.includes('<a href="/">Home</a>'), 'Breadcrumbs Home link points to root "/"');

finish();
