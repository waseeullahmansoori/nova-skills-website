'use strict';

/**
 * Content-hash asset versioning (single source of truth for every `?v=` query string).
 *
 * Why: `/js/*` and `/css/*` are served with `Cache-Control: immutable, max-age=31536000`
 * (see `_headers`). A hand-maintained version string that is bumped in some generators
 * and not others leaves pages pointing at bundles that Cloudflare has cached for a year.
 * Deriving the version from the file contents guarantees that every page references the
 * bundle that is actually in the repository, that unchanged assets keep their URL, and
 * that changed assets automatically get a new one.
 *
 * Usage (generators):
 *   const { assetUrl, rewriteAssetVersions } = require('../lib/build/asset-versions');
 *   `<script src="${assetUrl('/js/components.min.js')}" defer></script>`
 *   html = rewriteAssetVersions(html, absolutePathOfHtmlFile).html;
 *
 * Hashes are computed on LF-normalised bytes so a CRLF checkout (Windows, core.autocrlf)
 * produces the same version as the committed LF file.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const HASH_LENGTH = 10;
const VERSIONED_EXTENSIONS = new Set(['.js', '.css']);

const hashCache = new Map();

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function clearCache() {
  hashCache.clear();
}

function hashContent(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, HASH_LENGTH);
}

function hashFile(absPath) {
  const key = path.resolve(absPath);
  if (hashCache.has(key)) return hashCache.get(key);
  const text = fs.readFileSync(key, 'utf8').replace(/\r\n/g, '\n');
  const hash = hashContent(text);
  hashCache.set(key, hash);
  return hash;
}

/**
 * Resolve a URL path (root-relative or relative to `fromDir`) to an existing file inside the repo.
 * Returns null for external URLs, missing files and files outside the repository root.
 */
function resolveAsset(urlPath, fromDir) {
  if (!urlPath || /^(?:[a-z]+:)?\/\//i.test(urlPath) || urlPath.startsWith('data:')) return null;
  const clean = urlPath.split('?')[0].split('#')[0];
  if (!clean) return null;
  const ext = path.extname(clean).toLowerCase();
  if (!VERSIONED_EXTENSIONS.has(ext)) return null;
  const abs = clean.startsWith('/')
    ? path.join(ROOT, clean)
    : path.resolve(fromDir || ROOT, clean);
  const rel = path.relative(ROOT, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  try {
    return fs.statSync(abs).isFile() ? abs : null;
  } catch (_) {
    return null;
  }
}

/** `/js/components.min.js` → `/js/components.min.js?v=<hash>` (throws if the asset does not exist). */
function assetUrl(urlPath) {
  const clean = urlPath.split('?')[0].split('#')[0];
  const abs = resolveAsset(clean, ROOT);
  if (!abs) throw new Error(`assetUrl: unknown asset "${urlPath}" (expected a local .js/.css file)`);
  return `${clean}?v=${hashFile(abs)}`;
}

/** Version string for an asset path, or null if the asset does not exist. */
function assetVersion(urlPath) {
  const abs = resolveAsset(urlPath, ROOT);
  return abs ? hashFile(abs) : null;
}

// src="/js/x.js?v=1" | href='/css/x.css' | this.src='courses.js?v=1'
const ATTR_REF_RE = /((?:\b(?:src|href)=|this\.src=)["'])([^"'?#\s]+\.(?:js|css))(\?v=[^"'#\s]*)?(?=["'])/g;

/**
 * Rewrite every local .js/.css reference in an HTML string to its content-hash URL.
 * Adds `?v=` to unversioned local references (they are otherwise cached for a year without
 * any way to refresh) and leaves external URLs and non-existent files untouched (reported).
 */
function rewriteAssetVersions(html, htmlFilePath) {
  const fromDir = htmlFilePath ? path.dirname(htmlFilePath) : ROOT;
  const changes = [];
  const unresolved = [];
  const out = html.replace(ATTR_REF_RE, (full, prefix, urlPath, oldQuery) => {
    const abs = resolveAsset(urlPath, fromDir);
    if (!abs) {
      if (!/^(?:[a-z]+:)?\/\//i.test(urlPath)) unresolved.push(urlPath + (oldQuery || ''));
      return full;
    }
    const next = `${urlPath}?v=${hashFile(abs)}`;
    if (next !== urlPath + (oldQuery || '')) changes.push({ from: urlPath + (oldQuery || ''), to: next });
    return `${prefix}${next}`;
  });
  return { html: out, changes, unresolved };
}

// String literals inside JavaScript that point at other bundles, e.g. aiScript.src = '/js/nova-ai-widget.min.js'
const JS_LITERAL_RE = /(["'])(\/(?:js|css)\/[A-Za-z0-9_.\-]+\.(?:js|css))(\?v=[^"'\s]*)?\1/g;

/** Rewrite root-relative bundle references inside a JavaScript source string. */
function rewriteJsAssetLiterals(js) {
  const changes = [];
  const out = js.replace(JS_LITERAL_RE, (full, quote, urlPath, oldQuery) => {
    const abs = resolveAsset(urlPath, ROOT);
    if (!abs) return full;
    const next = `${urlPath}?v=${hashFile(abs)}`;
    if (next !== urlPath + (oldQuery || '')) changes.push({ from: urlPath + (oldQuery || ''), to: next });
    return `${quote}${next}${quote}`;
  });
  return { js: out, changes };
}

/** Directories (relative to repo root) whose HTML is publicly served and must be rewritten/checked. */
const SERVED_HTML_DIRS = [
  '.', 'academies', 'admin', 'blog', 'branches', 'contact', 'lead-success', 'msme-registration',
  'privacy-policy', 'refund-policy', 'terms-and-conditions', 'thank-you', 'verify', '_rendered_courses'
];

function listServedHtmlFiles() {
  const results = [];
  const seen = new Set();
  const walk = (dir, recurse) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (recurse && !['node_modules', '.git'].includes(e.name)) walk(abs, true);
      } else if (e.isFile() && e.name.endsWith('.html') && !seen.has(abs)) {
        seen.add(abs);
        results.push(abs);
      }
    }
  };
  for (const d of SERVED_HTML_DIRS) {
    const abs = path.join(ROOT, d);
    walk(abs, d !== '.');
  }
  return results.sort();
}

module.exports = {
  ROOT,
  HASH_LENGTH,
  SERVED_HTML_DIRS,
  ATTR_REF_RE,
  JS_LITERAL_RE,
  assetUrl,
  assetVersion,
  resolveAsset,
  hashFile,
  clearCache,
  rewriteAssetVersions,
  rewriteJsAssetLiterals,
  listServedHtmlFiles,
  toPosix
};
