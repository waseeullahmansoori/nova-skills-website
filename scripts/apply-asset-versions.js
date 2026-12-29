#!/usr/bin/env node
'use strict';

/**
 * Rewrites every local .js/.css reference in the publicly served HTML to its content-hash
 * URL (`?v=<sha256 prefix>`), using lib/build/asset-versions.js as the single source of truth.
 *
 * Runs at the end of `npm run build` so hand-maintained pages (index.html, assessment.html,
 * contact/, blog/, policies, …) are kept in step with the generated ones. Idempotent: a second
 * run changes nothing unless an asset's contents changed.
 */

const fs = require('fs');
const path = require('path');
const av = require('../lib/build/asset-versions');

function main() {
  av.clearCache();
  const files = av.listServedHtmlFiles();
  let changedFiles = 0;
  let totalChanges = 0;
  const unresolved = new Map();

  for (const file of files) {
    const html = fs.readFileSync(file, 'utf8');
    const result = av.rewriteAssetVersions(html, file);
    if (result.html !== html) {
      fs.writeFileSync(file, result.html, 'utf8');
      changedFiles++;
      totalChanges += result.changes.length;
    }
    for (const u of result.unresolved) {
      const key = `${u}  (in ${av.toPosix(path.relative(av.ROOT, file))})`;
      unresolved.set(key, (unresolved.get(key) || 0) + 1);
    }
  }

  console.log(`✅ Asset versions applied: ${changedFiles} of ${files.length} served HTML files updated (${totalChanges} references rewritten)`);
  if (unresolved.size) {
    console.warn(`⚠  ${unresolved.size} reference(s) to local .js/.css files that do not exist were left untouched:`);
    for (const [k, n] of unresolved) console.warn(`   - ${k}${n > 1 ? ` ×${n}` : ''}`);
  }
}

if (require.main === module) main();
module.exports = { main };
