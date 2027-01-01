'use strict';

/**
 * Compiles canonical data/courses.json + data/academies.json into runtime data.js
 * Guarantees:
 *   1. ZERO duplicated course objects inside NS_ACADEMIES (academies link to NS_COURSES objects by reference).
 *   2. ZERO bloated lesson-by-lesson curriculum payloads in catalog downloads (curricula stay in data/curricula/).
 *   3. 100% compatibility with existing globals NS_COURSES, NS_ACADEMIES, and NovaCourseData.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const courseDataLayer = require(path.join(ROOT, 'js', 'course-data.js'));

const canonicalMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'courses.json'), 'utf8'));
const academiesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'academies.json'), 'utf8'));
const blogPostsPath = path.join(ROOT, 'data', 'blog-posts.json');
const blogPostsRaw = fs.existsSync(blogPostsPath)
  ? (JSON.parse(fs.readFileSync(blogPostsPath, 'utf8')).posts || [])
  : [];

const seenBlogSlugs = new Set();
const blogPostsList = [];
for (const post of blogPostsRaw) {
  const key = (post && (post.slug || post.id) || '').toString();
  if (key && !seenBlogSlugs.has(key)) {
    seenBlogSlugs.add(key);
    blogPostsList.push(post);
  }
}

const runtimeCourses = courseDataLayer.getAllCourses();
// Public institutional facts for runtime components (footer, announcement bar, AI widget, counters).
// Source: data/institutional-facts.json via lib/build/institutional-facts.js (public projection only).
const institutionalFacts = require('../lib/build/institutional-facts').getPublicFacts();
const runtimeInstitution = {
  name: institutionalFacts.brand.name,
  website: institutionalFacts.brand.website,
  studentsTrained: institutionalFacts.students.trained.display,
  studentsTrainedLabel: institutionalFacts.students.trained.label,
  msmeLabel: institutionalFacts.msme.label,
  msmePageUrl: institutionalFacts.msme.pageUrl,
  classroomCity: institutionalFacts.delivery.classroom.city,
  classroomState: institutionalFacts.delivery.classroom.state,
  classroomCities: institutionalFacts.delivery.classroom.citiesSummary,
  classroomCitiesShort: institutionalFacts.delivery.classroom.citiesShort,
  campuses: institutionalFacts.delivery.campuses,
  classroomStatement: institutionalFacts.delivery.classroom.statement,
  onlineStatement: institutionalFacts.delivery.online.statement,
  courseSelectionClarification: institutionalFacts.courseSelection.clarification,
  careerSupportLabel: institutionalFacts.careerSupport.label,
  phone: institutionalFacts.contact.phone,
  email: institutionalFacts.contact.email,
  aggregateRatingPublishable: institutionalFacts.reviews.aggregateRatingPublishable,
  perCourseRatingPublishable: institutionalFacts.reviews.perCourseRatingPublishable,
  perCourseEnrolmentCountsPublishable: institutionalFacts.perCourseEnrolmentCountsPublishable
};
const academyMetaList = (academiesJson.academies || []).map(a => ({ ...a }));

// Phase 06.6: components.js renders the footer campus list and the campus selects at runtime before the data bundle is
// guaranteed to be present, so the canonical campus list is written into it between markers (same pattern as the index header sync).
(function syncComponentsCampuses() {
  const compPath = path.join(__dirname, '..', 'components.js');
  const src = fs.readFileSync(compPath, 'utf8');
  const start = '/* NS:CAMPUSES:START (generated from data/institutional-facts.json by scripts/build-canonical-data.js — do not edit) */';
  const end = '/* NS:CAMPUSES:END */';
  const a = src.indexOf(start), b = src.indexOf(end);
  if (a === -1 || b === -1) throw new Error('components.js is missing the NS:CAMPUSES markers');
  const eol = /\r\n/.test(src) ? '\r\n' : '\n';
  const body = eol + 'const NS_CAMPUSES = ' + JSON.stringify(institutionalFacts.delivery.campuses) + ';' + eol + 'const NS_CLASSROOM_CITIES = ' + JSON.stringify(institutionalFacts.delivery.classroom.citiesSummary) + ';' + eol + 'const NS_CLASSROOM_CITIES_SHORT = ' + JSON.stringify(institutionalFacts.delivery.classroom.citiesShort) + ';' + eol;
  const next = src.slice(0, a + start.length) + body + src.slice(b);
  if (next !== src) { fs.writeFileSync(compPath, next); console.log('   ↳ components.js NS_CAMPUSES block synced from institutional facts'); }
})();

const headerComment = `// ============================================================================
// AUTO-GENERATED RUNTIME DATA BUNDLE (DO NOT EDIT MANUALLY)
// Source of Truth: data/courses.json + data/academies.json + data/blog-posts.json + data/curricula/*.json
// Rebuild via: node scripts/build-canonical-data.js
// ============================================================================
`;

const output = `${headerComment}
const NS_CANONICAL_META = ${JSON.stringify({
  version: canonicalMeta.version,
  schemaVersion: canonicalMeta.schemaVersion,
  totalCourses: runtimeCourses.length,
  approvedStartingPrice: canonicalMeta.approvedStartingPrice,
  institution: runtimeInstitution
})};

const NS_COURSES = ${JSON.stringify(runtimeCourses, null, 2)};

const NS_ACADEMIES = ${JSON.stringify(academyMetaList, null, 2)};

// Derive NS_ACADEMIES[].courses dynamically by reference from NS_COURSES (zero duplication)
NS_ACADEMIES.forEach(function (academy) {
  academy.courses = NS_COURSES.filter(function (c) {
    return c.academyId === academy.id;
  });
});

const NS_BLOG_POSTS = ${JSON.stringify(blogPostsList, null, 2)};

if (typeof window !== 'undefined') {
  window.NS_CANONICAL_META = NS_CANONICAL_META;
  window.NS_COURSES = NS_COURSES;
  window.NS_ACADEMIES = NS_ACADEMIES;
  window.NS_BLOG_POSTS = NS_BLOG_POSTS;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NS_ACADEMIES: NS_ACADEMIES, NS_COURSES: NS_COURSES, NS_CANONICAL_META: NS_CANONICAL_META, NS_BLOG_POSTS: NS_BLOG_POSTS };
}
`;

fs.writeFileSync(path.join(ROOT, 'data.js'), output, 'utf8');
const kb = (Buffer.byteLength(output, 'utf8') / 1024).toFixed(1);
console.log(`✅ Built canonical data.js (${runtimeCourses.length} courses, ${academyMetaList.length} academies, ${blogPostsList.length} blog posts, zero duplicate courses, ${kb} KB)`);
