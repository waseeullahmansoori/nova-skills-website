/**
 * Phase 05F — HTTP handler for /api/counsellor (used by functions/api/counsellor.js; testable in Node 24).
 *   GET  → public, secret-free status (is external inference live? which processor? limits?) for the consent notice.
 *   POST → {sessionId, lang, message, prefs, courseIds} → router.explain → JSON. Same-origin only.
 * The handler is deliberately not a general proxy: the model, prompt and output schema are fixed server-side.
 */
import { readConfig, publicStatus } from './config.mjs';
import { createRouter, DIAG_KEY } from './router.mjs';
import { evaluateActivation, runtimeFacts } from './activation.mjs';

const MAX_BODY = 8 * 1024;
// Pages Functions do NOT inherit `_headers` rules (developers.cloudflare.com/pages/configuration/headers/), so every
// response built here carries its own headers — success and failure paths alike (05G §09).
export const JSON_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'Pragma': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin'
});

function json(body, status = 200, extra) { return new Response(JSON.stringify(body), { status, headers: Object.assign({}, JSON_HEADERS, extra || {}) }); }

export function originAllowed(request, cfg) {
  const origin = request.headers.get('Origin');
  const self = new URL(request.url).origin;
  if (!origin) { // same-origin GET/POST from older browsers sends no Origin; require a same-site Referer or none
    const ref = request.headers.get('Referer');
    if (!ref) return true;
    try { const ro = new URL(ref).origin; return ro === self || cfg.allowedOrigins.includes(ro) || (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(ro) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(self)); } catch (e) { return false; }
  }
  if (origin === self) return true;
  if (cfg.allowedOrigins.includes(origin)) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(self);
}

/**
 * Keyed hash of the client address + UTC day: lets the router cap one client per day without ever storing the address.
 * With the optional secret `AI_CLIENT_HASH_SECRET` (dashboard, type Secret) this is an HMAC and cannot be reversed by
 * enumerating addresses; without it, it is a plain SHA-256 and the value is PSEUDONYMOUS, not anonymous (review P1-13).
 * Either way the value lives at most 36 h and is never returned to anyone.
 */
async function clientHash(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (!ip || typeof crypto === 'undefined' || !crypto.subtle) return null;
  const day = new Date().toISOString().slice(0, 10);
  const data = new TextEncoder().encode(ip + '|' + day);
  const secret = env && typeof env.AI_CLIENT_HASH_SECRET === 'string' && env.AI_CLIENT_HASH_SECRET.length >= 16 ? env.AI_CLIENT_HASH_SECRET : null;
  let buf;
  if (secret) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    buf = await crypto.subtle.sign('HMAC', key, data);
  } else buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function readLastAttempt(env) {
  const kv = env && env.AI_USAGE;
  if (!kv || typeof kv.get !== 'function') return null;
  try {
    const raw = await kv.get(DIAG_KEY); if (!raw) return null;
    const d = JSON.parse(raw); const out = {};
    for (const k of ['at', 'provider', 'model', 'outcome', 'code', 'detail', 'latencyMs', 'replyChars', 'courseIds']) if (d[k] !== undefined) out[k] = d[k];
    if (d.usage && typeof d.usage === 'object') { out.usage = { inTokens: d.usage.inTokens, outTokens: d.usage.outTokens, units: d.usage.units }; if (d.usage.reasoningTokens !== undefined) out.usage.reasoningTokens = d.usage.reasoningTokens; if (d.usage.finishReason !== undefined) out.usage.finishReason = d.usage.finishReason; }
    return out;
  } catch (e) { return null; }
}

export async function handleRequest(request, env, deps = {}) {
  const cfg = readConfig(env);
  if (!originAllowed(request, cfg)) return json({ error: 'forbidden_origin' }, 403);

  // 05I: the activation boundary is evaluated from the request's own hostname (set by the edge for the deployment that
  // received it), the configured window, the optional branch pin and the KV kill switch. GET evaluates it here for the
  // status; POST hands the hostname to the router, which evaluates it AFTER the pure checks (method, body, validation,
  // minor rule) so a refused or children's request costs no KV read (review 05I-A-02). Fail closed either way.
  const hostname = new URL(request.url).hostname;

  if (request.method === 'GET') {
    let activation;
    try { activation = cfg.AI_COUNSELLOR_ENABLED ? await evaluateActivation({ env, hostname, now: deps.now, kv: env && env.AI_USAGE }) : { active: false, reason: 'disabled' }; }
    catch (e) { activation = { active: false, reason: 'activation_error' }; }
    const status = publicStatus(cfg, env, activation);
    status.runtime = runtimeFacts(env);
    // 05I smoke-test evidence: on an activation-listed host (never production, which the boundary refuses) show the last
    // provider attempt's outcome/latency/usage — allow-listed fields only, no message or reply text (see router noteAttempt)
    if (activation && activation.hostAllowed === true) status.lastAttempt = await readLastAttempt(env);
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
  try { result = await router.explain(body, { clientHash: await clientHash(request, env), hostname }); }
  catch (e) { result = { status: 'local_fallback', reason: 'handler_error' }; } // never leak internals (brief §38)
  if (result.status === 'bad_request') return json({ status: 'bad_request', reason: result.reason }, 400);
  // the browser gets the validated reply and a reason code only; attempts, usage and latency stay server-side (review R1-12)
  const pub = { status: result.status };
  if (result.reason) pub.reason = result.reason;
  if (result.status === 'ok') { pub.provider = result.provider; pub.reply = result.reply; pub.courseIds = result.courseIds || []; pub.followUp = result.followUp || null; }
  return json(pub, 200);
}
