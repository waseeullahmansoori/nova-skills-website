'use strict';

/**
 * Minifies the runtime bundles into js/*.min.js and syncs two derived artefacts:
 *   - bundle references inside components.js (lazy-loaded AI widget) → content-hash URLs;
 *   - the server-rendered header shell in index.html (<div id="ns-header">) from components.js.
 *
 * Exports `renderMinified(target)` / `renderHomeHeader()` so validators can verify freshness
 * without writing anything (scripts/validate-build-consistency.js).
 */

const fs = require('fs');
const path = require('path');

const BASE_DIR = path.resolve(__dirname, '..');
const JS_DIR = path.join(BASE_DIR, 'js');

function simpleJsMinify(code) {
  // Remove block comments /* ... */
  code = code.replace(/\/\*[\s\S]*?\*\//g, '');
  // Remove single line comments // ...
  const lines = code.split('\n');
  const cleaned = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('//')) continue;
    if (trimmed.includes('console.log(') && !trimmed.includes('color:')) {
      // remove simple console.log
      cleaned.push(line.replace(/console\.log\([^;]+\);?/g, ''));
    } else {
      cleaned.push(line);
    }
  }
  return cleaned.join('\n').replace(/\n\s*\n/g, '\n').trim();
}

function readLf(p) {
  return fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
}

// Root runtime sources → js/<name>.min.js (order matters: nova-ai-widget before components is not
// required because the components.js literal sync below runs after every bundle is written).
const ROOT_SOURCES = ['data.js', 'components.js', 'main.js', 'blog.js', 'blog-detail.js', 'academy-detail.js', 'course-detail.js', 'courses.js'];
// Career Counsellor bundle (Phase 05F): minified in js/, loaded lazily by the launcher. The launcher is listed last so the
// literal sync below can point it at the hashed URLs of the files before it.
const COUNSELLOR_SOURCES = ['js/counsellor-nlu.js', 'js/counsellor-dialogue.js', 'js/ai-counsellor.js', 'js/ai-counsellor-launcher.js'];

/** Every minification target: { id, src (abs), out (abs), kind } */
function listTargets() {
  const targets = [];
  const cfgSrc = path.join(JS_DIR, 'contact-config.js');
  if (fs.existsSync(cfgSrc)) targets.push({ id: 'js/contact-config.js', src: cfgSrc, out: path.join(JS_DIR, 'contact-config.min.js'), kind: 'plain' });
  for (const f of ROOT_SOURCES) {
    const src = path.join(BASE_DIR, f);
    if (!fs.existsSync(src)) continue;
    targets.push({ id: f, src, out: path.join(JS_DIR, f.replace('.js', '.min.js')), kind: f === 'data.js' ? 'data' : 'plain' });
  }
  const courseDataSrc = path.join(JS_DIR, 'course-data.js');
  if (fs.existsSync(courseDataSrc)) targets.push({ id: 'js/course-data.js', src: courseDataSrc, out: path.join(JS_DIR, 'course-data.min.js'), kind: 'plain' });
  const iconSrc = path.join(JS_DIR, 'icon-system.js');
  if (fs.existsSync(iconSrc)) targets.push({ id: 'js/icon-system.js', src: iconSrc, out: path.join(JS_DIR, 'icon-system.min.js'), kind: 'plain' });
  const analyticsSrc = path.join(JS_DIR, 'ns-analytics.js'); // Phase 05H.1 shared analytics loader (every page head + every generator)
  if (fs.existsSync(analyticsSrc)) targets.push({ id: 'js/ns-analytics.js', src: analyticsSrc, out: path.join(JS_DIR, 'ns-analytics.min.js'), kind: 'plain' });
  for (const rel of COUNSELLOR_SOURCES) {
    const src = path.join(BASE_DIR, rel);
    if (fs.existsSync(src)) targets.push({ id: rel, src, out: src.replace(/\.js$/, '.min.js'), kind: 'plain' });
  }
  const credSrc = path.join(JS_DIR, 'credibility-data.js');
  if (fs.existsSync(credSrc)) targets.push({ id: 'js/credibility-data.js', src: credSrc, out: path.join(JS_DIR, 'credibility-data.min.js'), kind: 'credibility' });
  return targets;
}

/** Render the minified content for one target without writing it. */
function renderMinified(target) {
  if (target.kind === 'data') {
    // Compact canonical data safely via runtime evaluation instead of regex comment stripping (preserves string literals like "/*")
    delete require.cache[require.resolve(target.src)];
    const loaded = require(target.src);
    const metaMeta = JSON.stringify(loaded.NS_CANONICAL_META || {});
    const coursesCompact = JSON.stringify(loaded.NS_COURSES || []);
    const acadsCompact = JSON.stringify((loaded.NS_ACADEMIES || []).map(a => {
      const copy = Object.assign({}, a);
      delete copy.courses;
      return copy;
    }));
    const blogPostsCompact = JSON.stringify(loaded.NS_BLOG_POSTS || []);
    const dataCompact = [
      `var NS_CANONICAL_META=${metaMeta};`,
      `var NS_COURSES=${coursesCompact};`,
      `var NS_ACADEMIES=${acadsCompact};`,
      `var NS_BLOG_POSTS=${blogPostsCompact};`,
      `NS_ACADEMIES.forEach(function(a){a.courses=NS_COURSES.filter(function(c){return c.academyId===a.id});});`,
      `if(typeof window!=='undefined'){window.NS_CANONICAL_META=NS_CANONICAL_META;window.NS_COURSES=NS_COURSES;window.NS_ACADEMIES=NS_ACADEMIES;window.NS_BLOG_POSTS=NS_BLOG_POSTS;}`
    ].join('\n');
    const cdPath = path.join(JS_DIR, 'course-data.js');
    const cdMin = fs.existsSync(cdPath) ? ('\n' + simpleJsMinify(readLf(cdPath))) : '';
    return dataCompact + cdMin;
  }
  if (target.kind === 'credibility') {
    // Embedded data for zero-latency client usage (P1-5)
    const projectsJson = fs.readFileSync(path.join(BASE_DIR, 'data', 'student-projects.json'), 'utf8');
    const testimonialsJson = fs.readFileSync(path.join(BASE_DIR, 'data', 'student-testimonials.json'), 'utf8');
    const mentorsJson = fs.readFileSync(path.join(BASE_DIR, 'data', 'mentors.json'), 'utf8');
    return [
      `var NS_STUDENT_PROJECTS = ${JSON.stringify(JSON.parse(projectsJson))};`,
      `var NS_STUDENT_TESTIMONIALS = ${JSON.stringify(JSON.parse(testimonialsJson))};`,
      `var NS_MENTORS = ${JSON.stringify(JSON.parse(mentorsJson))};`,
      `if(typeof window !== 'undefined'){ window.NS_STUDENT_PROJECTS = NS_STUDENT_PROJECTS; window.NS_STUDENT_TESTIMONIALS = NS_STUDENT_TESTIMONIALS; window.NS_MENTORS = NS_MENTORS; }`,
      simpleJsMinify(readLf(target.src))
    ].join('\n');
  }
  return simpleJsMinify(readLf(target.src));
}

/** Server-rendered home header, built from components.js (single source of truth). */
function renderHomeHeader() {
  const compCode = readLf(path.join(BASE_DIR, 'components.js'));
  const bStart = compCode.indexOf('function buildAnnouncementBarHTML');
  const bEnd = compCode.indexOf('/* ─────────────────────────────────────────────', compCode.indexOf('function buildHeaderHTML'));
  if (bStart === -1 || bEnd === -1) return null;
  const buildHeaderFn = new Function(compCode.substring(bStart, bEnd) + '; return buildHeaderHTML("home");');
  return buildHeaderFn().trim().replace(/[ \t]+$/gm, '');
}

/** Replace the <div id="ns-header"> slot in an index.html string; returns the new string (or the input if the slot is missing). */
function applyHomeHeader(indexHtml, renderedHeader) {
  const eol = indexHtml.includes('\r\n') ? '\r\n' : '\n';
  const slotStartTag = '<div id="ns-header">';
  const startIdx = indexHtml.indexOf(slotStartTag);
  const closeHeaderIdx = indexHtml.indexOf('</header>', startIdx);
  const slotEndIdx = indexHtml.indexOf('</div>', closeHeaderIdx);
  if (startIdx === -1 || closeHeaderIdx === -1 || slotEndIdx === -1) return indexHtml;
  const replacement = `${slotStartTag}${eol}${renderedHeader.replace(/\r?\n/g, eol)}${eol}  </div>`;
  const next = indexHtml.substring(0, startIdx) + replacement + indexHtml.substring(slotEndIdx + '</div>'.length);
  return next.replace(/[ \t]+$/gm, '');
}

function build() {
  fs.mkdirSync(JS_DIR, { recursive: true });
  const targets = listTargets();
  for (const t of targets) {
    const minified = renderMinified(t);
    fs.writeFileSync(t.out, minified, 'utf8');
    console.log(`✅ Built ${path.relative(BASE_DIR, t.out).split(path.sep).join('/')} (${(minified.length / 1024).toFixed(1)} KB)`);
  }

  // Sync bundle references inside components.js (e.g. the lazily injected AI widget) to the content
  // hashes of the bundles just written, then re-minify so js/components.min.js matches its source.
  const { rewriteJsAssetLiterals, clearCache } = require('../lib/build/asset-versions');
  clearCache();
  const compPath = path.join(BASE_DIR, 'components.js');
  if (fs.existsSync(compPath)) {
    const raw = fs.readFileSync(compPath, 'utf8');
    const { js, changes } = rewriteJsAssetLiterals(raw);
    if (changes.length) {
      fs.writeFileSync(compPath, js, 'utf8');
      const compTarget = targets.find(t => t.id === 'components.js');
      if (compTarget) fs.writeFileSync(compTarget.out, renderMinified(compTarget), 'utf8');
      console.log(`✅ Synced ${changes.length} bundle reference(s) inside components.js to content hashes: ${changes.map(c => c.to).join(', ')}`);
    }
    clearCache();
  }

  // Sync the counsellor launcher's lazy-load literals (index, engine, knowledge, NLU, dialogue, UI, stylesheet) to content hashes.
  const launcherPath = path.join(BASE_DIR, 'js', 'ai-counsellor-launcher.js');
  if (fs.existsSync(launcherPath)) {
    const rawL = fs.readFileSync(launcherPath, 'utf8');
    const { js: jsL, changes: chL } = rewriteJsAssetLiterals(rawL);
    if (chL.length) {
      fs.writeFileSync(launcherPath, jsL, 'utf8');
      const lTarget = targets.find(t => t.id === 'js/ai-counsellor-launcher.js');
      if (lTarget) fs.writeFileSync(lTarget.out, renderMinified(lTarget), 'utf8');
      console.log(`✅ Synced ${chL.length} bundle reference(s) inside js/ai-counsellor-launcher.js to content hashes`);
    }
    clearCache();
  }

  // Sync Homepage SSR Header Shell (<div id="ns-header">...</div>) directly from components.js (Single Source of Truth)
  const indexPath = path.join(BASE_DIR, 'index.html');
  const renderedHeader = renderHomeHeader();
  if (renderedHeader && fs.existsSync(indexPath)) {
    const indexHtml = fs.readFileSync(indexPath, 'utf8');
    const next = applyHomeHeader(indexHtml, renderedHeader);
    if (next !== indexHtml) fs.writeFileSync(indexPath, next, 'utf8');
    console.log('✅ Synced index.html #ns-header SSR snapshot from single source components.js');
  }
}

if (require.main === module) build();

module.exports = { simpleJsMinify, listTargets, renderMinified, renderHomeHeader, applyHomeHeader, build, BASE_DIR, JS_DIR };
