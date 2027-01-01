'use strict';

/**
 * Internal Link Validator (Phase 03A technical foundation)
 *
 * Read-only: scans every public HTML file in the Cloudflare Pages output
 * (repo root) plus the header/footer injected by components.js, extracts
 * internal URLs and resolves each against:
 *   - the filesystem (case-sensitive, mirroring Cloudflare Pages)
 *   - _redirects rules (exact + splat, 301/302 redirects and 200 rewrites)
 *   - functions/_middleware.js behaviour for /course-detail(.html)?id=<id>
 *   - Cloudflare Pages conventions:
 *       /foo.html        -> 308 -> /foo            (when foo.html exists)
 *       /dir/index.html  -> 308 -> /dir/           (when dir/index.html exists)
 *       /dir             -> 308 -> /dir/           (when dir/index.html exists)
 *       /dir/            -> serves dir/index.html
 *       /foo             -> serves foo.html
 *
 * Statuses:
 *   OK                 resolves to a served file (200)
 *   REDIRECT           link works but hits a 301/308 (non-canonical URL)
 *   BROKEN             no file, no redirect, no middleware route (404)
 *   FRAGMENT-ONLY      href="#..." / href=""
 *   EXTERNAL           other host or non-http scheme (not checked)
 *   COURSE-ID-INVALID  /course-detail(.html)?id=<unknown id>
 *
 * Exit code 1 if any BROKEN or COURSE-ID-INVALID (or any REDIRECT with --strict).
 *
 * Usage:
 *   node scripts/validate-internal-links.js [--report <csv path>] [--strict] [--quiet]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE_HOSTS = new Set(['novaskills.in', 'www.novaskills.in']);

// Directories that are never part of the public Pages output (or are tooling).
const EXCLUDED_DIRS = new Set([
  '.git', '.github', '.vscode', '.claude', 'node_modules', 'docs', 'scratch', 'worker',
  'cloudflare-worker', 'supabase', 'public', '_work', 'scripts', 'functions', 'database',
  'downloads', 'google-apps-script', 'artifacts', 'lib', 'data', 'css', 'js', 'images',
  'branding content'
]);

const args = process.argv.slice(2);
const STRICT = args.includes('--strict');
const QUIET = args.includes('--quiet');
const reportIdx = args.indexOf('--report');
const REPORT_PATH = reportIdx !== -1 ? args[reportIdx + 1] : null;

// ---------------------------------------------------------------------------
// Course ids (canonical data layer) + middleware aliases
// ---------------------------------------------------------------------------
let PUBLISHED_IDS = new Set();
let COURSE_ALIASES = {};
let RETIRED_COURSE_IDS = new Set(['twinmotion-cert']);
try {
  const CourseData = require(path.join(ROOT, 'js', 'course-data.js'));
  PUBLISHED_IDS = new Set(CourseData.getPublishedCourses().map(c => c.id));
} catch (e) {
  console.error(`❌ Could not load js/course-data.js: ${e.message}`);
  process.exit(1);
}
try {
  const src = fs.readFileSync(path.join(ROOT, 'functions', '_rendered_courses.js'), 'utf8');
  const m = src.match(/COURSE_ALIASES\s*=\s*(\{[^}]*\})/);
  if (m) COURSE_ALIASES = JSON.parse(m[1]);
} catch (_) { /* aliases optional */ }
try {
  const mw = fs.readFileSync(path.join(ROOT, 'functions', '_middleware.js'), 'utf8');
  const block = mw.match(/retiredCourseRedirects\s*=\s*\{([\s\S]*?)\}/);
  if (block) {
    RETIRED_COURSE_IDS = new Set();
    const re = /['"]([a-z0-9-]+)['"]\s*:/g;
    let mm;
    while ((mm = re.exec(block[1])) !== null) RETIRED_COURSE_IDS.add(mm[1]);
  }
} catch (_) { /* optional */ }

// ---------------------------------------------------------------------------
// _redirects parsing
// ---------------------------------------------------------------------------
function parseRedirects() {
  const file = path.join(ROOT, '_redirects');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(l => {
      const parts = l.split(/\s+/);
      const from = parts[0];
      const to = parts[1];
      const status = parts[2] ? parseInt(parts[2], 10) : 301;
      let regex = null;
      if (from.includes('*') || from.includes(':')) {
        const escaped = from.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '(.*)')
          .replace(/:[a-zA-Z0-9_]+/g, '([^/]+)');
        regex = new RegExp('^' + escaped + '$');
      }
      return { from, to, status, regex };
    });
}
const REDIRECT_RULES = parseRedirects();

function matchRedirect(pathname) {
  for (const rule of REDIRECT_RULES) {
    if (rule.regex) {
      const m = pathname.match(rule.regex);
      if (m) {
        let target = rule.to;
        if (m[1] !== undefined) target = target.replace(/:splat|\*/g, m[1]);
        return { ...rule, target };
      }
    } else if (rule.from === pathname) {
      return { ...rule, target: rule.to };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Case-sensitive filesystem lookup (Windows FS is case-insensitive; Pages is not)
// ---------------------------------------------------------------------------
const dirCache = new Map();
function listDir(absDir) {
  if (dirCache.has(absDir)) return dirCache.get(absDir);
  let entries = null;
  try {
    entries = new Map(fs.readdirSync(absDir, { withFileTypes: true }).map(d => [d.name, d.isDirectory() ? 'dir' : 'file']));
  } catch (_) { entries = null; }
  dirCache.set(absDir, entries);
  return entries;
}
/** Returns 'file' | 'dir' | null for a URL path like /a/b/c.html, case-sensitively. */
function fsKind(urlPath) {
  const segs = urlPath.split('/').filter(Boolean);
  if (segs.length === 0) return 'dir';
  let cur = ROOT;
  for (let i = 0; i < segs.length; i++) {
    const entries = listDir(cur);
    if (!entries) return null;
    const kind = entries.get(segs[i]);
    if (!kind) return null;
    if (i === segs.length - 1) return kind;
    if (kind !== 'dir') return null;
    cur = path.join(cur, segs[i]);
  }
  return null;
}
function fileExists(urlPath) { return fsKind(urlPath) === 'file'; }
function dirIndexExists(urlPath) {
  const p = urlPath.endsWith('/') ? urlPath : urlPath + '/';
  return fileExists(p + 'index.html');
}

// ---------------------------------------------------------------------------
// Public HTML enumeration
// ---------------------------------------------------------------------------
function walkHtml(dirAbs, relDir, out) {
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  for (const e of entries) {
    if (e.isDirectory()) {
      if (EXCLUDED_DIRS.has(e.name) || e.name.startsWith('.')) continue;
      walkHtml(path.join(dirAbs, e.name), relDir ? `${relDir}/${e.name}` : e.name, out);
    } else if (e.isFile() && /\.html?$/i.test(e.name)) {
      out.push(relDir ? `${relDir}/${e.name}` : e.name);
    }
  }
  return out;
}
const PUBLIC_HTML = walkHtml(ROOT, '', []).sort();

/** URL directory (with trailing slash) used to resolve relative links from a given file. */
function baseDirFor(relFile) {
  if (relFile.startsWith('_rendered_courses/')) return '/'; // served at /course-detail.html?id=
  const dir = path.posix.dirname(relFile.replace(/\\/g, '/'));
  return dir === '.' ? '/' : `/${dir}/`;
}

// ---------------------------------------------------------------------------
// Link extraction
// ---------------------------------------------------------------------------
// (?<![\w-]) prevents data-action="enroll" / formaction= from matching `action`
const ATTR_RE = /(?<![\w-])(href|src|action|data-href|poster|content)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const TAG_RE = /<(a|link|script|img|source|form|iframe|video|audio|meta|area|base|use|image|track|embed|object)\b([^>]*)>/gi;
const SRCSET_RE = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const LD_RE = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const META_URL_PROPS = /^(og:image|og:image:secure_url|og:url|twitter:image|twitter:url|og:video|og:audio)$/i;

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

function extractLinks(html) {
  const links = []; // { url, attr }
  let m;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(html)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    if (tag === 'meta') {
      const prop = (attrs.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1];
      const content = (attrs.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i) || []);
      const val = content[1] !== undefined ? content[1] : content[2];
      if (prop && META_URL_PROPS.test(prop) && val) links.push({ url: decodeEntities(val), attr: `meta:${prop.toLowerCase()}` });
      continue;
    }
    ATTR_RE.lastIndex = 0;
    let a;
    while ((a = ATTR_RE.exec(attrs)) !== null) {
      const name = a[1].toLowerCase();
      if (name === 'content') continue;
      const val = a[2] !== undefined ? a[2] : a[3];
      if (val === undefined) continue;
      let attrLabel = name;
      if (tag === 'link') {
        const rel = (attrs.match(/\brel\s*=\s*["']([^"']+)["']/i) || [])[1];
        attrLabel = `link:${(rel || 'href').toLowerCase()}`;
      }
      links.push({ url: decodeEntities(val.trim()), attr: attrLabel });
    }
    SRCSET_RE.lastIndex = 0;
    let s;
    while ((s = SRCSET_RE.exec(attrs)) !== null) {
      const val = s[1] !== undefined ? s[1] : s[2];
      if (/^\s*data:/i.test(val)) continue; // inline data URI source (the hero picture's 1-px phone source) is not a link
      val.split(',').map(c => c.trim().split(/\s+/)[0]).filter(Boolean)
        .filter(u => !/^data:/i.test(u)) // inline data URIs (e.g. the 1-px phone source of the hero picture) are not links
        .forEach(u => links.push({ url: decodeEntities(u), attr: 'srcset' }));
    }
  }
  // JSON-LD: every string value that is an absolute URL on the site host (any key —
  // url, @id, image, logo, item, acquireLicensePage, contentUrl …). External URLs ignored.
  LD_RE.lastIndex = 0;
  while ((m = LD_RE.exec(html)) !== null) {
    let data;
    try { data = JSON.parse(m[1]); } catch (_) { continue; }
    (function walk(node, key) {
      if (Array.isArray(node)) return node.forEach(x => walk(x, key));
      if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node)) walk(v, k);
        return;
      }
      if (typeof node === 'string' && /^https?:\/\/(www\.)?novaskills\.in(\/|$)/i.test(node) && key !== '@context') {
        links.push({ url: node, attr: `ld+json:${key}` });
      }
    })(data, '');
  }
  return links;
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------
function safeDecode(s) { try { return decodeURIComponent(s); } catch (_) { return s; } }

/**
 * @returns {{status:string, target:string}}
 */
function resolveLink(rawUrl, baseDir) {
  const url = rawUrl.trim();
  if (url === '' || url.startsWith('#')) return { status: 'FRAGMENT-ONLY', target: url };
  if (/^(mailto|tel|sms|javascript|whatsapp|data|blob|intent|geo):/i.test(url)) return { status: 'EXTERNAL', target: url };
  if (url.startsWith('{{') || url.includes('${')) return { status: 'EXTERNAL', target: url }; // template placeholder

  let pathname;
  let search = '';
  let hash = '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url) || url.startsWith('//')) {
    let u;
    try { u = new URL(url.startsWith('//') ? 'https:' + url : url); } catch (_) { return { status: 'BROKEN', target: '(unparseable URL)' }; }
    if (!SITE_HOSTS.has(u.hostname.toLowerCase())) return { status: 'EXTERNAL', target: url };
    pathname = u.pathname; search = u.search; hash = u.hash;
  } else {
    const hi = url.indexOf('#');
    let rest = url;
    if (hi !== -1) { hash = url.slice(hi); rest = url.slice(0, hi); }
    const qi = rest.indexOf('?');
    if (qi !== -1) { search = rest.slice(qi); rest = rest.slice(0, qi); }
    pathname = rest.startsWith('/') ? rest : path.posix.normalize(baseDir + rest);
    if (rest === '' && search === '') return { status: 'FRAGMENT-ONLY', target: hash };
    if (rest === '') pathname = baseDir; // "?x=y" or same-page query
  }
  pathname = safeDecode(pathname).replace(/\/{2,}/g, '/');
  const params = new URLSearchParams(search);

  // --- functions/_middleware.js: /course-detail and /course-detail.html ---
  const mwPath = pathname.replace(/\/$/, '');
  if (mwPath === '/course-detail' || mwPath === '/course-detail.html') {
    const rawId = (params.get('id') || params.get('course') || '').trim();
    if (!rawId) return { status: 'REDIRECT', target: '/courses (301: missing course id)' };
    if (RETIRED_COURSE_IDS.has(rawId.toLowerCase())) return { status: 'REDIRECT', target: `(301: retired course ${rawId})` };
    const id = COURSE_ALIASES[rawId] || rawId;
    const isAliased = Boolean(COURSE_ALIASES[rawId] && COURSE_ALIASES[rawId] !== rawId);
    if (!PUBLISHED_IDS.has(id)) return { status: 'COURSE-ID-INVALID', target: `/course-detail.html?id=${id} (404: unknown course id)` };
    if (params.has('course') || isAliased || mwPath !== '/course-detail.html' || pathname.endsWith('/')) {
      return { status: 'REDIRECT', target: `/course-detail.html?id=${id} (301 middleware)` };
    }
    const rendered = `/_rendered_courses/${id}.html`;
    return { status: 'OK', target: fileExists(rendered) ? rendered : '/course-detail.html (client template)' };
  }

  // --- _redirects ---
  const rule = matchRedirect(pathname);
  if (rule && rule.status !== 200) return { status: 'REDIRECT', target: `${rule.target} (${rule.status} _redirects)` };

  // --- static file / Pages conventions ---
  if (pathname === '/' || pathname === '') return { status: 'OK', target: '/index.html' };

  if (pathname.endsWith('/')) {
    if (dirIndexExists(pathname)) return { status: 'OK', target: `${pathname}index.html` };
    const noSlash = pathname.slice(0, -1);
    if (fileExists(noSlash + '.html')) return { status: 'REDIRECT', target: `${noSlash} (308: ${noSlash}.html)` };
  } else {
    const kind = fsKind(pathname);
    if (/\.html?$/i.test(pathname) && kind === 'file') {
      // Pages strips .html / index.html
      if (/\/index\.html$/i.test(pathname)) {
        const dir = pathname.replace(/index\.html$/i, '');
        return { status: 'REDIRECT', target: `${dir} (308: index.html clean-up)` };
      }
      return { status: 'REDIRECT', target: `${pathname.replace(/\.html?$/i, '')} (308: .html clean-up)` };
    }
    if (kind === 'file') return { status: 'OK', target: pathname };
    if (kind === 'dir' && dirIndexExists(pathname)) return { status: 'REDIRECT', target: `${pathname}/ (308: trailing slash)` };
    if (!path.posix.extname(pathname) && fileExists(pathname + '.html')) return { status: 'OK', target: `${pathname}.html` };
  }

  // --- _redirects 200 rewrites (e.g. /academies/* -> /academies/index.html) ---
  if (rule && rule.status === 200) {
    if (fileExists(rule.target)) return { status: 'OK', target: `${rule.target} (200 rewrite via _redirects: ${rule.from})` };
    return { status: 'BROKEN', target: `${rule.target} (rewrite target missing)` };
  }

  return { status: 'BROKEN', target: '(404: no file, redirect or route)' };
}

// ---------------------------------------------------------------------------
// Scan
// ---------------------------------------------------------------------------
const results = new Map(); // key -> { source, link, target, status, attr, count }
const byStatus = {};
const byAttr = {};
const brokenTargets = new Map();
const redirectTargets = new Map();
const invalidIds = new Map();
let rewriteHits = 0;

function record(source, link, attr, res) {
  const key = `${source}\u0000${link}`;
  const entry = results.get(key);
  if (entry) { entry.count++; return; }
  results.set(key, { source, link, target: res.target, status: res.status, attr, count: 1 });
  byStatus[res.status] = (byStatus[res.status] || 0) + 1;
  if (res.status !== 'EXTERNAL' && res.status !== 'FRAGMENT-ONLY') {
    byAttr[attr] = byAttr[attr] || {};
    byAttr[attr][res.status] = (byAttr[attr][res.status] || 0) + 1;
  }
  if (res.status === 'BROKEN') brokenTargets.set(link, (brokenTargets.get(link) || 0) + 1);
  if (res.status === 'REDIRECT') redirectTargets.set(link, (redirectTargets.get(link) || 0) + 1);
  if (res.status === 'COURSE-ID-INVALID') invalidIds.set(link, (invalidIds.get(link) || 0) + 1);
  if (res.status === 'OK' && /200 rewrite/.test(res.target)) rewriteHits++;
}

function scanSource(label, html, baseDir) {
  for (const { url, attr } of extractLinks(html)) {
    record(label, url, attr, resolveLink(url, baseDir));
  }
}

for (const rel of PUBLIC_HTML) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  scanSource(rel, html, baseDirFor(rel));
}

// Header / footer / announcement bar / modals injected sitewide by components.js
const componentsPath = path.join(ROOT, 'components.js');
if (fs.existsSync(componentsPath)) {
  const js = fs.readFileSync(componentsPath, 'utf8');
  // Only literal URLs inside the HTML template strings (skip `${...}` interpolations)
  const literals = [];
  const re = /(?<![\w-])(href|src|action|data-href)\s*=\s*(?:"([^"$]*)"|'([^'$]*)')/g;
  let m;
  while ((m = re.exec(js)) !== null) {
    const val = (m[2] !== undefined ? m[2] : m[3]).trim();
    if (!val || val.includes('${')) continue;
    literals.push({ url: decodeEntities(val), attr: m[1].toLowerCase() });
  }
  for (const { url, attr } of literals) record('components.js (injected sitewide)', url, attr, resolveLink(url, '/'));
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
const ORDER = ['OK', 'REDIRECT', 'BROKEN', 'COURSE-ID-INVALID', 'FRAGMENT-ONLY', 'EXTERNAL'];
const rows = [...results.values()].sort((a, b) =>
  ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.source.localeCompare(b.source) || a.link.localeCompare(b.link));

console.log('================================================================');
console.log('🔗 INTERNAL LINK VALIDATION');
console.log('================================================================');
console.log(`Public HTML files scanned : ${PUBLIC_HTML.length} (+ components.js header/footer)`);
console.log(`Published course ids      : ${PUBLISHED_IDS.size}  | aliases: ${Object.keys(COURSE_ALIASES).length} | _redirects rules: ${REDIRECT_RULES.length}`);
console.log(`Unique (source, link) pairs: ${rows.length}\n`);
console.log('Status totals (unique source+link pairs / raw occurrences):');
for (const st of ORDER) {
  const uniq = byStatus[st] || 0;
  const raw = rows.filter(r => r.status === st).reduce((n, r) => n + r.count, 0);
  const icon = st === 'BROKEN' || st === 'COURSE-ID-INVALID' ? (uniq ? '❌' : '✅') : st === 'REDIRECT' ? (uniq ? '⚠️ ' : '✅') : '  ';
  console.log(`  ${icon} ${st.padEnd(18)} ${String(uniq).padStart(5)} / ${raw}`);
}
if (rewriteHits) console.log(`  ℹ️  ${rewriteHits} OK link(s) are served only via the /academies/* 200 rewrite (no real file at that path).`);

console.log('\nBy attribute (internal only):');
for (const [attr, m] of Object.entries(byAttr).sort()) {
  console.log(`  ${attr.padEnd(26)} ${Object.entries(m).map(([k, v]) => `${k}=${v}`).join('  ')}`);
}

function printTop(title, map, limit) {
  if (!map.size) return;
  console.log(`\n${title}`);
  [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).forEach(([link, n]) => {
    const ex = rows.find(r => r.link === link && map === (r.status === 'BROKEN' ? brokenTargets : r.status === 'REDIRECT' ? redirectTargets : invalidIds));
    console.log(`  ${String(n).padStart(4)} file(s)  ${link}   → ${ex ? ex.target : ''}`);
  });
}
printTop('❌ BROKEN targets (files affected):', brokenTargets, 40);
printTop('❌ COURSE-ID-INVALID targets (files affected):', invalidIds, 40);
printTop('⚠️  REDIRECT targets (files affected) — internal links pointing at redirecting URLs:', redirectTargets, 40);

if (!QUIET) {
  const bad = rows.filter(r => r.status === 'BROKEN' || r.status === 'COURSE-ID-INVALID');
  if (bad.length) {
    console.log('\nBroken / invalid link detail (source → link):');
    bad.slice(0, 200).forEach(r => console.log(`  ❌ ${r.source}  [${r.attr}]  ${r.link}  (x${r.count})`));
    if (bad.length > 200) console.log(`  … ${bad.length - 200} more (see --report CSV)`);
  }
}

if (REPORT_PATH) {
  const esc = v => `"${String(v).replace(/"/g, '""')}"`;
  const csv = ['Source file,Link,Resolved target,Status,Count']
    .concat(rows.map(r => [r.source, r.link, r.target, r.status, r.count].map(esc).join(',')))
    .join('\n') + '\n';
  fs.mkdirSync(path.dirname(path.resolve(REPORT_PATH)), { recursive: true });
  fs.writeFileSync(path.resolve(REPORT_PATH), csv, 'utf8');
  console.log(`\n📄 CSV report written: ${path.resolve(REPORT_PATH)} (${rows.length} rows)`);
}

const brokenCount = (byStatus['BROKEN'] || 0) + (byStatus['COURSE-ID-INVALID'] || 0);
const redirectCount = byStatus['REDIRECT'] || 0;
if (brokenCount > 0 || (STRICT && redirectCount > 0)) {
  console.error(`\n❌ INTERNAL LINK VALIDATION FAILED — ${brokenCount} broken/invalid${STRICT ? `, ${redirectCount} redirecting (strict)` : ''}`);
  process.exit(1);
}
if (redirectCount > 0) console.log(`\n⚠️  ${redirectCount} internal link(s) point at redirecting URLs (warning only; use --strict to fail).`);
console.log('\n✅ INTERNAL LINK VALIDATION PASSED (0 broken links, 0 invalid course ids)');
