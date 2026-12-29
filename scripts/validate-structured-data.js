'use strict';

/**
 * Structured Data (JSON-LD) Technical Validator (Phase 03A technical foundation)
 *
 * Read-only: for every public HTML file in the Cloudflare Pages output (repo root)
 * extracts each <script type="application/ld+json"> block, JSON.parses it and checks
 * TECHNICAL validity only (never the truthfulness of the content):
 *
 *   - block parses as JSON
 *   - every node object has @type (pure {"@id"} references are allowed)
 *   - description / name / headline are strings when present (not objects/arrays)
 *   - FAQPage.mainEntity[] : Question with non-empty name + non-empty acceptedAnswer.text
 *   - Course has provider
 *   - BreadcrumbList.itemListElement[].position sequential 1..n
 *   - Offer.price numeric (number or numeric string) with priceCurrency
 *   - url / @id / sameAs / image / logo / item (string) are absolute https URLs
 *   - AggregateRating has ratingValue and ratingCount or reviewCount
 *   - date fields are ISO-8601 and real calendar dates
 *   - no empty-string values for required fields
 *   - sameAs is an array of URLs
 *
 * Exit code 1 on any error.
 *
 * Usage:
 *   node scripts/validate-structured-data.js [--report <csv path>] [--quiet]
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const EXCLUDED_DIRS = new Set([
  '.git', '.github', '.vscode', '.claude', 'node_modules', 'docs', 'scratch', 'worker',
  'cloudflare-worker', 'supabase', 'public', '_work', 'scripts', 'functions', 'database',
  'downloads', 'google-apps-script', 'artifacts', 'lib', 'data', 'css', 'js', 'images',
  'branding content'
]);

const args = process.argv.slice(2);
const QUIET = args.includes('--quiet');
const reportIdx = args.indexOf('--report');
const REPORT_PATH = reportIdx !== -1 ? args[reportIdx + 1] : null;

const LD_RE = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const URL_KEYS = new Set(['url', '@id', 'logo', 'image', 'contentUrl', 'thumbnailUrl', 'embedUrl', 'acquireLicensePage', 'license', 'mainEntityOfPage', 'target', 'significantLink', 'relatedLink']);
const DATE_KEYS = new Set(['datePublished', 'dateModified', 'dateCreated', 'startDate', 'endDate', 'validFrom', 'validThrough', 'priceValidUntil', 'uploadDate', 'expires', 'foundingDate', 'dateIssued']);
const STRING_ONLY_KEYS = new Set(['description', 'name', 'headline']);
const REQUIRED_NONEMPTY = new Set(['@type', 'name', 'headline', 'description', 'url', '@id', 'text', 'price', 'priceCurrency', 'ratingValue', 'ratingCount', 'reviewCount', 'item', 'telephone', 'email', 'image', 'logo', 'contentUrl', 'thumbnailUrl', 'datePublished', 'dateModified', 'uploadDate', 'inLanguage', 'courseMode', 'position', 'addressLocality', 'addressRegion', 'postalCode', 'addressCountry', 'streetAddress']);
const ABS_HTTPS_RE = /^https:\/\/[^\s"'<>]+$/i;
const ISO_DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?)?)?$/;

const problems = []; // { file, type, path, problem, value }
const byProblem = {};
const byFile = {};
let blocksParsed = 0;
let nodesChecked = 0;
let filesWithLd = 0;

function report(file, type, p, problem, value) {
  const v = value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  problems.push({ file, type: type || '', path: p, problem, value: v.length > 160 ? v.slice(0, 157) + '…' : v });
  byProblem[problem] = (byProblem[problem] || 0) + 1;
  byFile[file] = (byFile[file] || 0) + 1;
}

function walkHtml(dirAbs, relDir, out) {
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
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

function typeOf(node) {
  const t = node && node['@type'];
  return Array.isArray(t) ? t.join('|') : (typeof t === 'string' ? t : '');
}
function hasType(node, name) {
  const t = node && node['@type'];
  return Array.isArray(t) ? t.includes(name) : t === name;
}
function isRefOnly(node) {
  const keys = Object.keys(node);
  return keys.length === 1 && keys[0] === '@id';
}
function validDate(str) {
  const m = ISO_DATE_RE.exec(str);
  if (!m) return false;
  const y = +m[1];
  const mo = m[2] ? +m[2] : 1;
  const d = m[3] ? +m[3] : 1;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return false;
  if (m[4] !== undefined && (+m[4] > 23 || +m[5] > 59 || (m[6] !== undefined && +m[6] > 59))) return false;
  return true;
}
function checkUrl(file, type, p, key, value) {
  if (typeof value !== 'string') return;
  if (value === '') return; // reported as empty required field
  if (!ABS_HTTPS_RE.test(value)) report(file, type, p, `${key} is not an absolute https URL`, value);
}

function checkNode(node, p, file, ctx) {
  if (Array.isArray(node)) { node.forEach((n, i) => checkNode(n, `${p}[${i}]`, file, ctx)); return; }
  if (!node || typeof node !== 'object') return;

  const parentKey = ctx.key || '';
  if (parentKey === '@context') return; // JSON-LD context object, not a schema node

  nodesChecked++;
  const type = typeOf(node);

  if (!node['@type'] && !isRefOnly(node)) report(file, ctx.parentType, p, 'Node missing @type', Object.keys(node).slice(0, 6).join(','));
  if (node['@type'] !== undefined && typeof node['@type'] !== 'string' && !Array.isArray(node['@type'])) report(file, type, `${p}.@type`, '@type is not a string/array', node['@type']);

  for (const [key, value] of Object.entries(node)) {
    const kp = `${p}.${key}`;

    if (STRING_ONLY_KEYS.has(key) && value !== undefined && typeof value !== 'string') {
      report(file, type, kp, `${key} must be a string (got ${Array.isArray(value) ? 'array' : typeof value})`, value);
    }
    if (REQUIRED_NONEMPTY.has(key) && typeof value === 'string' && value.trim() === '') {
      report(file, type, kp, `Empty string for required field ${key}`, '""');
    }
    if (URL_KEYS.has(key)) {
      if (typeof value === 'string') checkUrl(file, type, kp, key, value);
      else if (Array.isArray(value)) value.forEach((v, i) => checkUrl(file, type, `${kp}[${i}]`, key, v));
    }
    if (key === 'sameAs') {
      if (!Array.isArray(value)) report(file, type, kp, 'sameAs is not an array', value);
      else value.forEach((v, i) => {
        if (typeof v !== 'string') report(file, type, `${kp}[${i}]`, 'sameAs entry is not a string', v);
        else if (!ABS_HTTPS_RE.test(v)) report(file, type, `${kp}[${i}]`, 'sameAs entry is not an absolute https URL', v);
      });
    }
    if (DATE_KEYS.has(key) && typeof value === 'string' && value.trim() !== '' && !validDate(value.trim())) {
      report(file, type, kp, `${key} is not a valid ISO-8601 date`, value);
    }
    if (DATE_KEYS.has(key) && value !== undefined && typeof value !== 'string') {
      report(file, type, kp, `${key} must be an ISO-8601 string`, value);
    }
    if (key === 'item' && hasType(node, 'ListItem')) {
      if (typeof value === 'string') checkUrl(file, type, kp, 'item', value);
      else if (value && typeof value === 'object' && !value['@id'] && !value.url) report(file, type, kp, 'ListItem.item object lacks @id/url', value);
    }
    if (key === 'position' && hasType(node, 'ListItem') && !(Number.isInteger(value) || /^\d+$/.test(String(value)))) {
      report(file, type, kp, 'ListItem.position is not an integer', value);
    }
  }

  // ---- type-specific rules ----
  if (hasType(node, 'FAQPage')) {
    const me = node.mainEntity;
    if (!Array.isArray(me) || me.length === 0) report(file, type, `${p}.mainEntity`, 'FAQPage.mainEntity missing or empty', me);
    else me.forEach((q, i) => {
      const qp = `${p}.mainEntity[${i}]`;
      if (!q || typeof q !== 'object') { report(file, type, qp, 'FAQ entry is not an object', q); return; }
      if (!hasType(q, 'Question')) report(file, type, `${qp}.@type`, 'FAQ entry is not @type Question', q['@type']);
      if (typeof q.name !== 'string' || q.name.trim() === '') report(file, type, `${qp}.name`, 'FAQ Question.name empty or not a string', q.name);
      const answers = Array.isArray(q.acceptedAnswer) ? q.acceptedAnswer : [q.acceptedAnswer];
      if (!q.acceptedAnswer) report(file, type, `${qp}.acceptedAnswer`, 'FAQ Question.acceptedAnswer missing', '');
      else answers.forEach((a, j) => {
        const ap = Array.isArray(q.acceptedAnswer) ? `${qp}.acceptedAnswer[${j}]` : `${qp}.acceptedAnswer`;
        if (!a || typeof a !== 'object') report(file, type, ap, 'acceptedAnswer is not an object', a);
        else if (typeof a.text !== 'string' || a.text.trim() === '') report(file, type, `${ap}.text`, 'FAQ acceptedAnswer.text empty or not a string', a.text);
      });
    });
  }

  if (hasType(node, 'Course')) {
    if (!node.provider) report(file, type, `${p}.provider`, 'Course missing provider', '');
    else if (typeof node.provider === 'object' && !Array.isArray(node.provider) && !node.provider['@type'] && !node.provider['@id']) report(file, type, `${p}.provider`, 'Course.provider lacks @type', node.provider);
  }

  if (hasType(node, 'BreadcrumbList')) {
    const items = node.itemListElement;
    if (!Array.isArray(items) || items.length === 0) report(file, type, `${p}.itemListElement`, 'BreadcrumbList.itemListElement missing or empty', items);
    else items.forEach((li, i) => {
      const pos = li && li.position;
      if (Number(pos) !== i + 1) report(file, type, `${p}.itemListElement[${i}].position`, `BreadcrumbList position not sequential (expected ${i + 1})`, pos);
    });
  }

  if (hasType(node, 'Offer') || hasType(node, 'AggregateOffer')) {
    const priceKeys = hasType(node, 'AggregateOffer') ? ['lowPrice', 'highPrice'] : ['price'];
    for (const pk of priceKeys) {
      const price = node[pk];
      if (price === undefined) { if (pk === 'price') report(file, type, `${p}.price`, 'Offer missing price', ''); continue; }
      const ok = typeof price === 'number' ? Number.isFinite(price) && price >= 0 : (typeof price === 'string' && /^\d+(\.\d+)?$/.test(price.trim()));
      if (!ok) report(file, type, `${p}.${pk}`, `${pk} is not a numeric value (number or numeric string)`, price);
    }
    if (!node.priceCurrency || typeof node.priceCurrency !== 'string' || !/^[A-Z]{3}$/.test(node.priceCurrency)) report(file, type, `${p}.priceCurrency`, 'Offer missing/invalid priceCurrency (ISO-4217 code)', node.priceCurrency);
  }

  if (hasType(node, 'AggregateRating')) {
    if (node.ratingValue === undefined || node.ratingValue === '') report(file, type, `${p}.ratingValue`, 'AggregateRating missing ratingValue', '');
    else if (!/^\d+(\.\d+)?$/.test(String(node.ratingValue).trim())) report(file, type, `${p}.ratingValue`, 'AggregateRating.ratingValue not numeric', node.ratingValue);
    if ((node.ratingCount === undefined || node.ratingCount === '') && (node.reviewCount === undefined || node.reviewCount === '')) report(file, type, `${p}`, 'AggregateRating missing ratingCount/reviewCount', '');
  }

  // recurse
  for (const [key, value] of Object.entries(node)) {
    if (value && typeof value === 'object') checkNode(value, `${p}.${key}`, file, { key, parentType: type });
  }
}

for (const rel of PUBLIC_HTML) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  let m;
  let idx = 0;
  let any = false;
  LD_RE.lastIndex = 0;
  while ((m = LD_RE.exec(html)) !== null) {
    any = true;
    const raw = m[1].trim();
    const bp = `block[${idx}]`;
    idx++;
    if (!raw) { report(rel, '', bp, 'Empty JSON-LD block', ''); continue; }
    let data;
    try { data = JSON.parse(raw); } catch (e) {
      report(rel, '', bp, 'JSON parse error', e.message);
      continue;
    }
    blocksParsed++;
    if (Array.isArray(data)) data.forEach((n, i) => checkNode(n, `${bp}[${i}]`, rel, { key: '', parentType: '' }));
    else if (data && typeof data === 'object') {
      if (!data['@context']) report(rel, typeOf(data), bp, 'Root node missing @context', '');
      if (Array.isArray(data['@graph'])) {
        data['@graph'].forEach((n, i) => checkNode(n, `${bp}.@graph[${i}]`, rel, { key: '', parentType: '' }));
        // other root keys besides @graph/@context are checked too
        const rest = { ...data }; delete rest['@graph']; delete rest['@context'];
        if (Object.keys(rest).length) checkNode(rest, bp, rel, { key: '', parentType: '' });
      } else {
        checkNode(data, bp, rel, { key: '', parentType: '' });
      }
    } else report(rel, '', bp, 'JSON-LD root is not an object/array', data);
  }
  if (any) filesWithLd++;
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
console.log('================================================================');
console.log('🧩 STRUCTURED DATA (JSON-LD) TECHNICAL VALIDATION');
console.log('================================================================');
console.log(`Public HTML files scanned : ${PUBLIC_HTML.length}`);
console.log(`Files with JSON-LD        : ${filesWithLd}  (${PUBLIC_HTML.length - filesWithLd} without any structured data)`);
console.log(`Blocks parsed OK          : ${blocksParsed}`);
console.log(`Nodes checked             : ${nodesChecked}`);
console.log(`Problems found            : ${problems.length}\n`);

if (problems.length) {
  console.log('Problems by type:');
  Object.entries(byProblem).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ❌ ${String(v).padStart(5)}  ${k}`));
  console.log('\nFiles affected (top 25):');
  Object.entries(byFile).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(`  ${String(v).padStart(5)}  ${k}`));
  if (!QUIET) {
    console.log('\nDetail (first 150):');
    problems.slice(0, 150).forEach(pr => console.log(`  ❌ ${pr.file}  [${pr.type}]  ${pr.path}: ${pr.problem}  ${pr.value ? '→ ' + pr.value : ''}`));
    if (problems.length > 150) console.log(`  … ${problems.length - 150} more (see --report CSV)`);
  }
}

if (REPORT_PATH) {
  const esc = v => `"${String(v).replace(/"/g, '""')}"`;
  const csv = ['File,Schema type,Path,Problem,Value']
    .concat(problems.map(pr => [pr.file, pr.type, pr.path, pr.problem, pr.value].map(esc).join(',')))
    .join('\n') + '\n';
  fs.mkdirSync(path.dirname(path.resolve(REPORT_PATH)), { recursive: true });
  fs.writeFileSync(path.resolve(REPORT_PATH), csv, 'utf8');
  console.log(`\n📄 CSV report written: ${path.resolve(REPORT_PATH)} (${problems.length} rows)`);
}

if (problems.length > 0) {
  console.error(`\n❌ STRUCTURED DATA VALIDATION FAILED — ${problems.length} problem(s) in ${Object.keys(byFile).length} file(s)`);
  process.exit(1);
}
console.log('\n✅ STRUCTURED DATA VALIDATION PASSED (0 technical errors)');
