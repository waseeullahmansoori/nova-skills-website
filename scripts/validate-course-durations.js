#!/usr/bin/env node
'use strict';

/**
 * Course-duration consistency gate (Phase 03A, NS-013).
 *
 * Every public surface that prints a course duration must agree with the canonical record in
 * data/courses.json (`duration`, `guidedHours`):
 *   - catalogue cards (courses.html) and academy cards (academies/<slug>/index.html);
 *   - pre-rendered course pages ("Duration: X (Y Hours)", CourseInstance.duration, courseWorkload);
 *   - city pages (branches/<city>/index.html): course cards, decision panels, comparison tables.
 * The check is output-based: it parses the generated HTML, so a regression in any generator or
 * hand-typed config shows up regardless of where the text came from.
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const CourseData = require('../js/course-data.js');

const courses = new Map(CourseData.getPublishedCourses().map(c => [c.id, c]));
const failures = [];
let checks = 0;
const rel = p => path.relative(ROOT, p).split(path.sep).join('/');
const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
// Case-sensitive on purpose: uppercase section tags such as "6–12 MONTH TRANSFORMATION" are ranges, not course durations.
// A match preceded by an en dash/hyphen ("6–12 Months") is a range and is skipped.
const DUR_RE = /(?<![–\-\d])(\d+(?:\.\d+)?)\s*[- ]?(Months?|Weeks?)\b(?:\s*(?:\(|\/)\s*(\d+)\s*\+?\s*(?:guided\s*)?(?:hrs?|Hours|hours)\b)?/g;

/** Accepted spellings of a canonical duration: "8 Weeks (2 Months)" may be printed as "8 Weeks (2 Months)", "8 Weeks" or "2 Months". */
function canonicalVariants(c) {
  const full = norm(c.duration);
  const variants = new Set([full]);
  const m = full.match(/^([^()]+?)\s*\((\d+(?:\.\d+)?\s*(?:months?|weeks?))\)$/);
  if (m) { variants.add(m[1].trim()); variants.add(m[2].trim()); }
  return variants;
}
function canonicalDuration(c) { return norm(c.duration); }

/** Compare one printed duration phrase (and optional hours) against the canonical course. */
function compare(file, surface, course, phrase, hours) {
  checks++;
  const printed = norm(phrase.replace(/-/g, ' '));
  const canon = canonicalDuration(course);
  if (!canonicalVariants(course).has(printed)) {
    failures.push(`${rel(file)} [${surface}] ${course.id}: prints "${phrase}" but canonical duration is "${course.duration}"`);
    return;
  }
  if (hours !== null && hours !== undefined && Number(hours) !== Number(course.guidedHours)) {
    failures.push(`${rel(file)} [${surface}] ${course.id}: prints ${hours} hours but canonical guidedHours is ${course.guidedHours}`);
  }
}

/** Split HTML into chunks that each describe one course (cards, panels, rows) and check durations inside. */
function checkChunks(file, html, splitRe, surface) {
  const parts = html.split(splitRe);
  for (const rawChunk of parts.slice(1)) {
    // A chunk ends where the next page section starts, so the last card/panel/row never swallows the
    // comparison table or the following section.
    const cut = rawChunk.search(/<section\b|<\/section>|<table\b|<\/table>|<footer\b/);
    const chunk = cut === -1 ? rawChunk : rawChunk.slice(0, cut);
    const ids = [...new Set([...chunk.matchAll(/course-detail\.html\?id=([a-z0-9-]+)/g)].map(m => m[1]))];
    if (ids.length !== 1) continue;
    const course = courses.get(ids[0]);
    if (!course) continue;
    let m;
    const re = new RegExp(DUR_RE.source, 'g');
    while ((m = re.exec(chunk)) !== null) {
      compare(file, surface, course, `${m[1]} ${m[2]}`, m[3] ? Number(m[3]) : null);
    }
  }
}

// 1. Catalogue + academy cards
const cardSplit = /<(?:article|div) class="course-card[^"]*"/;
const cataloguePath = path.join(ROOT, 'courses.html');
if (fs.existsSync(cataloguePath)) checkChunks(cataloguePath, fs.readFileSync(cataloguePath, 'utf8'), cardSplit, 'catalogue card');
const acadDir = path.join(ROOT, 'academies');
if (fs.existsSync(acadDir)) {
  for (const d of fs.readdirSync(acadDir)) {
    const f = path.join(acadDir, d, 'index.html');
    if (fs.existsSync(f)) checkChunks(f, fs.readFileSync(f, 'utf8'), cardSplit, 'academy card');
  }
}

// 2. Pre-rendered course pages
for (const [id, c] of courses) {
  const f = path.join(ROOT, '_rendered_courses', `${id}.html`);
  if (!fs.existsSync(f)) { failures.push(`_rendered_courses/${id}.html is missing`); continue; }
  const html = fs.readFileSync(f, 'utf8');
  const meta = html.match(/Duration:\s*([^<]+?)\s*<\/div>/);
  if (meta) {
    checks++;
    const text = norm(meta[1]);
    const hours = (meta[1].match(/\((\d+)\s*Hours\)/) || [])[1];
    if (!text.startsWith(canonicalDuration(c))) failures.push(`${rel(f)} [course page meta] ${id}: prints "${meta[1].trim()}" but canonical duration is "${c.duration}"`);
    else if (hours && Number(hours) !== Number(c.guidedHours)) failures.push(`${rel(f)} [course page meta] ${id}: prints ${hours} hours but canonical guidedHours is ${c.guidedHours}`);
  } else failures.push(`${rel(f)} [course page meta]: no "Duration:" line found`);
  const inst = html.match(/"hasCourseInstance":\s*\{[\s\S]*?"duration":\s*"([^"]+)"/);
  if (inst) { checks++; if (norm(inst[1]) !== canonicalDuration(c)) failures.push(`${rel(f)} [CourseInstance.duration] ${id}: "${inst[1]}" ≠ "${c.duration}"`); }
  const wl = html.match(/"courseWorkload":\s*"(\d+)\s*Hours"/);
  if (wl) { checks++; if (Number(wl[1]) !== Number(c.guidedHours)) failures.push(`${rel(f)} [courseWorkload] ${id}: ${wl[1]} ≠ ${c.guidedHours}`); }
}

// 3. City pages
const branchesDir = path.join(ROOT, 'branches');
if (fs.existsSync(branchesDir)) {
  for (const d of fs.readdirSync(branchesDir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const f = path.join(branchesDir, d.name, 'index.html');
    if (!fs.existsSync(f)) continue;
    const html = fs.readFileSync(f, 'utf8');
    checkChunks(f, html, /<article class="city-course-card"/, 'city card');
    checkChunks(f, html, /<div class="city-decision-panel\b/, 'city decision panel');
    checkChunks(f, html, /<tr>/, 'city comparison row');
    checkChunks(f, html, /<article class="city-course-(?:option|card)[^"]*"/, 'city course option');
  }
}

console.log(`Checked ${checks} printed durations against data/courses.json.`);
if (failures.length) {
  console.error(`❌ ${failures.length} duration mismatch(es):`);
  failures.slice(0, 80).forEach(x => console.error('   - ' + x));
  if (failures.length > 80) console.error(`   … and ${failures.length - 80} more`);
  process.exit(1);
}
console.log('✅ Every printed course duration matches the canonical record.');
