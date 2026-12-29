#!/usr/bin/env node
'use strict';

/**
 * Source ↔ generated-output consistency gate (Phase 03A).
 *
 * Verifies, without writing anything, that the committed generated artefacts match what the
 * generators would produce from the current sources:
 *   1. js/*.min.js are fresh relative to their sources (scripts/build_min_js.js logic);
 *   2. the index.html server-rendered header equals components.js' buildHeaderHTML('home');
 *   3. _rendered_courses/<id>.html exists for every published course, nothing extra, and each
 *      snapshot is byte-identical to the copy embedded in functions/_rendered_courses.js;
 *   4. the edge bundle's valid-id set equals the published ids and every alias target exists;
 *   5. template markers (MSME registration block) present in course-detail.html are present
 *      in every snapshot and in the bundle;
 *   6. course ids are unique; every location in the registry has a generated page;
 *   7. no developer-facing debug text or unrendered values leak into public HTML;
 *   8. every sitemap <loc> maps to an existing page / valid course id.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const av = require('../lib/build/asset-versions');
const minjs = require('./build_min_js');
const CourseData = require('../js/course-data.js');

const failures = [];
let checks = 0;
function check(ok, msg) { checks++; if (!ok) failures.push(msg); }
function lf(s) { return s.replace(/\r\n/g, '\n'); }
function rel(p) { return av.toPosix(path.relative(ROOT, p)); }

// 1. Minified bundle freshness
for (const t of minjs.listTargets()) {
  const expected = minjs.renderMinified(t);
  const actual = fs.existsSync(t.out) ? lf(fs.readFileSync(t.out, 'utf8')) : null;
  check(actual !== null, `${rel(t.out)} is missing (run node scripts/build_min_js.js)`);
  if (actual !== null) check(lf(expected) === actual, `${rel(t.out)} is stale relative to ${t.id} (run node scripts/build_min_js.js)`);
}

// 2. Home header SSR slot freshness
{
  const indexPath = path.join(ROOT, 'index.html');
  const indexHtml = fs.readFileSync(indexPath, 'utf8');
  const header = minjs.renderHomeHeader();
  check(!!header, 'components.js: buildHeaderHTML/buildAnnouncementBarHTML block not found');
  if (header) check(lf(minjs.applyHomeHeader(indexHtml, header)) === lf(indexHtml), 'index.html #ns-header slot is stale relative to components.js');
}

// 3/4/5. Course snapshots ↔ edge bundle
const published = CourseData.getPublishedCourses();
const publishedIds = published.map(c => c.id);
{
  const ids = new Set();
  for (const id of publishedIds) { check(!ids.has(id), `duplicate course id: ${id}`); ids.add(id); }
  const slugs = new Set();
  for (const c of published) { if (c.slug) { check(!slugs.has(c.slug), `duplicate course slug: ${c.slug}`); slugs.add(c.slug); } }
}
const snapDir = path.join(ROOT, '_rendered_courses');
const bundlePath = path.join(ROOT, 'functions', '_rendered_courses.js');
let bundle = null;
if (fs.existsSync(bundlePath)) {
  const text = fs.readFileSync(bundlePath, 'utf8');
  const grab = (name) => {
    const m = text.match(new RegExp(`^export const ${name} = (.*);$`, 'm'));
    if (!m) return undefined;
    let v = m[1].trim();
    if (v.startsWith('new Set(')) v = v.slice('new Set('.length, -1);
    return JSON.parse(v);
  };
  try {
    bundle = { RENDERED_COURSES: grab('RENDERED_COURSES'), ALL_VALID_COURSE_IDS: grab('ALL_VALID_COURSE_IDS'), COURSE_ALIASES: grab('COURSE_ALIASES'), COURSE_NOT_FOUND_HTML: grab('COURSE_NOT_FOUND_HTML') };
  } catch (e) { failures.push(`functions/_rendered_courses.js could not be parsed: ${e.message}`); }
} else {
  failures.push('functions/_rendered_courses.js is missing');
}
const templateHtml = lf(fs.readFileSync(path.join(ROOT, 'course-detail.html'), 'utf8'));
const TEMPLATE_MARKERS = [
  { label: 'MSME registration block link', test: (h) => h.includes('href="/msme-registration/"') }
];
const activeMarkers = TEMPLATE_MARKERS.filter(m => m.test(templateHtml));

const snapshotFiles = fs.existsSync(snapDir) ? fs.readdirSync(snapDir).filter(f => f.endsWith('.html')) : [];
check(snapshotFiles.includes('404.html'), '_rendered_courses/404.html is missing');
for (const f of snapshotFiles) {
  const id = f.replace(/\.html$/, '');
  if (id === '404') continue;
  check(publishedIds.includes(id), `_rendered_courses/${f} has no published course (stale snapshot)`);
}
for (const id of publishedIds) {
  const file = path.join(snapDir, `${id}.html`);
  const exists = fs.existsSync(file);
  check(exists, `_rendered_courses/${id}.html is missing (run node scripts/build-course-pages.js)`);
  if (!exists) continue;
  const html = lf(fs.readFileSync(file, 'utf8'));
  for (const m of activeMarkers) check(m.test(html), `_rendered_courses/${id}.html lacks template marker: ${m.label}`);
  if (bundle && bundle.RENDERED_COURSES) {
    const embedded = bundle.RENDERED_COURSES[id];
    check(typeof embedded === 'string', `edge bundle has no entry for ${id}`);
    if (typeof embedded === 'string') check(lf(embedded) === html, `edge bundle entry for ${id} differs from _rendered_courses/${id}.html (rebuild)`);
  }
}
if (bundle) {
  const bundleIds = Array.isArray(bundle.ALL_VALID_COURSE_IDS) ? bundle.ALL_VALID_COURSE_IDS : [];
  check(bundleIds.length === publishedIds.length && publishedIds.every(id => bundleIds.includes(id)), `edge bundle ALL_VALID_COURSE_IDS (${bundleIds.length}) ≠ published courses (${publishedIds.length})`);
  for (const [alias, target] of Object.entries(bundle.COURSE_ALIASES || {})) check(publishedIds.includes(target), `edge bundle alias ${alias} → ${target} points at an unknown course`);
  const nf = path.join(snapDir, '404.html');
  if (fs.existsSync(nf) && typeof bundle.COURSE_NOT_FOUND_HTML === 'string') check(lf(bundle.COURSE_NOT_FOUND_HTML) === lf(fs.readFileSync(nf, 'utf8')), 'edge bundle COURSE_NOT_FOUND_HTML differs from _rendered_courses/404.html');
  for (const m of activeMarkers) check(Object.values(bundle.RENDERED_COURSES || {}).every(h => m.test(h)), `edge bundle: some course entries lack template marker: ${m.label}`);
}

// 6. Location pages
try {
  const { getAllLocations } = require('../lib/locations');
  const locs = getAllLocations();
  for (const loc of locs) check(fs.existsSync(path.join(ROOT, 'branches', loc.slug, 'index.html')), `branches/${loc.slug}/index.html is missing for registry location ${loc.slug}`);
  const slugSet = new Set(locs.map(l => l.slug));
  for (const d of fs.readdirSync(path.join(ROOT, 'branches'), { withFileTypes: true })) {
    if (d.isDirectory()) check(slugSet.has(d.name), `branches/${d.name}/ exists but is not in the location registry`);
  }
} catch (e) { failures.push(`location registry could not be loaded: ${e.message}`); }

// 7. Public debug text / unrendered values
const DEBUG_PATTERNS = [
  { re: /Location ID\s*[•·:]/i, label: 'developer "Location ID" line' },
  { re: />\s*(?:undefined|NaN|\[object Object\])\s*</, label: 'rendered undefined/NaN/[object Object]' },
  { re: /\bnull (?:Live Projects|Modules|Hours)\b/, label: 'rendered null value' }
];
for (const file of av.listServedHtmlFiles()) {
  const html = fs.readFileSync(file, 'utf8');
  for (const p of DEBUG_PATTERNS) check(!p.re.test(html), `${rel(file)}: ${p.label}`);
}

// 8. Sitemap entries resolve
{
  const sm = path.join(ROOT, 'sitemap.xml');
  if (fs.existsSync(sm)) {
    const xml = fs.readFileSync(sm, 'utf8');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'));
    check(locs.length > 0, 'sitemap.xml has no <loc> entries');
    for (const loc of locs) {
      const u = new URL(loc);
      let ok = false;
      if (u.pathname === '/course-detail.html' || u.pathname === '/course-detail') {
        ok = publishedIds.includes(u.searchParams.get('id'));
      } else if (u.pathname.endsWith('/')) {
        ok = fs.existsSync(path.join(ROOT, u.pathname, 'index.html'));
      } else {
        ok = fs.existsSync(path.join(ROOT, `${u.pathname}.html`)) || fs.existsSync(path.join(ROOT, u.pathname));
      }
      check(ok, `sitemap.xml entry does not resolve to a page: ${loc}`);
    }
  } else failures.push('sitemap.xml is missing');
}

console.log(`Ran ${checks} consistency checks.`);
if (failures.length) {
  console.error(`❌ ${failures.length} failure(s):`);
  failures.slice(0, 80).forEach(f => console.error('   - ' + f));
  if (failures.length > 80) console.error(`   … and ${failures.length - 80} more`);
  process.exit(1);
}
console.log('✅ Generated outputs are consistent with their sources.');
