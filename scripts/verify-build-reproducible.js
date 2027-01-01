#!/usr/bin/env node
'use strict';

/**
 * Build reproducibility check (Phase 03A).
 *
 * Snapshots every tracked (and untracked, non-ignored) file, runs `npm run build` twice and
 * compares the snapshots:
 *   - run 1 vs committed state  → "drift": generated files that were out of date in git (reported);
 *   - run 2 vs run 1            → nondeterminism: must be empty, otherwise exit 1.
 * File contents are compared after CRLF→LF normalisation (what git stores).
 * NOTE: this runs the real build and therefore modifies the working tree like `npm run build` does.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const failOnDrift = process.argv.includes('--fail-on-drift');
// Optional pause between the two builds (ms). On Windows the real-time file scanner can still hold a file the
// first build has just written, and the second build then fails to open it with UNKNOWN/EBUSY; a short settle
// removes that race without changing what is compared. Default 0 (no pause).  e.g. REPRO_SETTLE_MS=8000
const settleMs = Math.max(0, Number(process.env.REPRO_SETTLE_MS || 0) || 0);

function listFiles() {
  const out = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\0').filter(Boolean);
}

function snapshot() {
  const map = new Map();
  for (const f of listFiles()) {
    const abs = path.join(ROOT, f);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    const buf = fs.readFileSync(abs);
    const isText = !buf.slice(0, 8000).includes(0);
    const data = isText ? Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : buf;
    map.set(f, crypto.createHash('sha1').update(data).digest('hex'));
  }
  return map;
}

function diff(a, b) {
  const changed = [];
  for (const [f, h] of b) if (a.get(f) !== h) changed.push(f);
  for (const f of a.keys()) if (!b.has(f)) changed.push(f + ' (deleted)');
  return changed.sort();
}

function runBuild(label) {
  console.log(`\n▶ ${label}: npm run build`);
  const t0 = Date.now();
  // npm is a shell script on Windows (npm.cmd), so run the fixed command string through the shell.
  execSync('npm run build', { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

const s0 = snapshot();
runBuild('Build 1');
const s1 = snapshot();
if (settleMs) { console.log(`  settling ${settleMs} ms before build 2 (REPRO_SETTLE_MS)`); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, settleMs); }
runBuild('Build 2');
const s2 = snapshot();

const drift = diff(s0, s1);
const nondeterministic = diff(s1, s2);

console.log(`\nDrift (committed/working state → build 1): ${drift.length} file(s)`);
drift.slice(0, 40).forEach(f => console.log('   ~ ' + f));
if (drift.length > 40) console.log(`   … and ${drift.length - 40} more`);

console.log(`\nNondeterminism (build 1 → build 2): ${nondeterministic.length} file(s)`);
nondeterministic.forEach(f => console.log('   ✗ ' + f));

if (nondeterministic.length || (failOnDrift && drift.length)) {
  console.error('\n❌ Build is not reproducible' + (nondeterministic.length ? '' : ' (drift present and --fail-on-drift set)'));
  process.exit(1);
}
console.log('\n✅ Two consecutive builds produced identical outputs.');
