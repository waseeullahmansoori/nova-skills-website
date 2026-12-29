#!/usr/bin/env node
'use strict';

/**
 * Cache-version consistency gate.
 *
 * Fails (exit 1) when any publicly served page, the pre-rendered course snapshots, the edge
 * bundle (functions/_rendered_courses.js) or components.js references a local .js/.css asset
 *   - with a version string that is not the asset's current content hash, or
 *   - without any version string (immutable 1-year caching makes that un-refreshable), or
 *   - that does not exist in the repository (broken asset).
 */

const fs = require('fs');
const path = require('path');
const av = require('../lib/build/asset-versions');

const failures = [];
const stats = { files: 0, refs: 0, assets: new Map() };

function rel(p) { return av.toPosix(path.relative(av.ROOT, p)); }

function checkRef(file, urlPath, query, fromDir) {
  stats.refs++;
  const abs = av.resolveAsset(urlPath, fromDir);
  if (!abs) {
    if (!/^(?:[a-z]+:)?\/\//i.test(urlPath)) failures.push(`${rel(file)}: references missing asset ${urlPath}${query || ''}`);
    return;
  }
  const expected = av.hashFile(abs);
  const actual = query ? query.slice(3) : '';
  const key = rel(abs);
  stats.assets.set(key, (stats.assets.get(key) || 0) + 1);
  if (actual !== expected) {
    failures.push(`${rel(file)}: ${urlPath}${query || '(unversioned)'} → expected ?v=${expected}`);
  }
}

function checkHtmlFile(file) {
  stats.files++;
  const html = fs.readFileSync(file, 'utf8');
  const fromDir = path.dirname(file);
  const re = new RegExp(av.ATTR_REF_RE.source, 'g');
  let m;
  while ((m = re.exec(html)) !== null) checkRef(file, m[2], m[3], fromDir);
}

function checkEdgeBundle() {
  const bundle = path.join(av.ROOT, 'functions', '_rendered_courses.js');
  if (!fs.existsSync(bundle)) { failures.push('functions/_rendered_courses.js is missing'); return; }
  stats.files++;
  const text = fs.readFileSync(bundle, 'utf8');
  // Inside the bundle the HTML is JSON-encoded, so quotes appear as \"
  const re = /(?:src|href)=\\"([^"\\?#\s]+\.(?:js|css))(\?v=[^"\\#\s]*)?(?=\\")/g;
  let m;
  while ((m = re.exec(text)) !== null) checkRef(bundle, m[1], m[2], path.join(av.ROOT, '_rendered_courses'));
}

function checkJsLiterals() {
  for (const relPath of ['components.js', 'js/components.min.js']) {
    const file = path.join(av.ROOT, relPath);
    if (!fs.existsSync(file)) continue;
    stats.files++;
    const text = fs.readFileSync(file, 'utf8');
    const re = new RegExp(av.JS_LITERAL_RE.source, 'g');
    let m;
    while ((m = re.exec(text)) !== null) checkRef(file, m[2], m[3], av.ROOT);
  }
}

function main() {
  av.clearCache();
  av.listServedHtmlFiles().forEach(checkHtmlFile);
  checkEdgeBundle();
  checkJsLiterals();

  console.log(`Checked ${stats.refs} asset references in ${stats.files} files; ${stats.assets.size} distinct local assets referenced.`);
  if (failures.length) {
    console.error(`❌ ${failures.length} cache-version problem(s):`);
    failures.slice(0, 60).forEach((f) => console.error('   - ' + f));
    if (failures.length > 60) console.error(`   … and ${failures.length - 60} more`);
    process.exit(1);
  }
  console.log('✅ Every local .js/.css reference carries its current content hash.');
}

if (require.main === module) main();
module.exports = { main };
