/**
 * Phase 05F — HTTP handler for /api/counsellor (used by functions/api/counsellor.js; testable in Node 24).
 *   GET  → public, secret-free status (is external inference live? which processor? limits?) for the consent notice.
 *   POST → {sessionId, lang, message, prefs, courseIds} → router.explain → JSON. Same-origin only.
 * The handler is deliberately not a general proxy: the model, prompt and output schema are fixed server-side.
 */
import { readConfig, publicStatus } from './config.mjs';
import { createRouter } from './router.mjs';

const MAX_BODY = 8 * 1024;
const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };

function json(body, status = 200, extra) { return new Response(JSON.stringify(body), { status, headers: Object.assign({}, JSON_HEADERS, extra || {}) }); }

export function originAllowed(request, cfg) {
  const origin = request.headers.get('Origin');
  const self = new URL(request.url).origin;
  if (!origin) { // same-origin GET/POST from older browsers sends no Origin; require a same-site Referer or none
    const ref = request.headers.get('Referer');
    if (!ref) return true;
    try { return new URL(ref).origin === self || cfg.allowedOrigins.includes(new URL(ref).origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(new URL(ref).origin); } catch (e) { return false; }
  }
  if (origin === self) return true;
  if (cfg.allowedOrigins.includes(origin)) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(self);
}

export async function handleRequest(request, env, deps = {}) {
  const cfg = readConfig(env);
  if (!originAllowed(request, cfg)) return json({ error: 'forbidden_origin' }, 403);

  if (request.method === 'GET') {
    const status = publicStatus(cfg, env);
    status.kbVersion = deps.facts && deps.facts.kbVersion ? deps.facts.kbVersion : null;
    status.dataVersion = deps.facts && deps.facts.dataVersion ? deps.facts.dataVersion : null;
    return json(status, 200);
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
  const ct = request.headers.get('Content-Type') || '';
  if (!/application\/json/i.test(ct)) return json({ error: 'unsupported_media_type' }, 415);
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > MAX_BODY) return json({ error: 'payload_too_large' }, 413);
  let raw;
  try { raw = await request.text(); } catch (e) { return json({ error: 'unreadable_body' }, 400); }
  if (raw.length > MAX_BODY) return json({ error: 'payload_too_large' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch (e) { return json({ error: 'invalid_json' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'invalid_json' }, 400);

  const router = createRouter(env, deps);
  let result;
  try { result = await router.explain(body); }
  catch (e) { result = { status: 'local_fallback', reason: 'handler_error' }; } // never leak internals (brief §38)
  if (result.status === 'bad_request') return json({ status: 'bad_request', reason: result.reason }, 400);
  // attempts carry provider ids and outcomes only (no prompts, no keys); they help the owner's monitoring and the mocked tests
  return json(result, 200);
}
