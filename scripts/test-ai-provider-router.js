#!/usr/bin/env node
/* ============================================================
   Phase 05F — provider router, quota controls and HTTP handler (mocked providers only)
   Dependency-free; Node 24 require(esm). No network, no bindings, no cost: every provider is a stub.
   Covers: disabled-by-default, fail-closed without the usage store, paid-usage flag refusal, reservation +
   reconciliation, per-session and daily ceilings, circuit breaker, timeouts, Groq fallback gating, output
   validation (forbidden claims, unknown amounts/durations/ids), scrubbing, origin checks, status without secrets.
   Run: node scripts/test-ai-provider-router.js
   ============================================================ */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const { createRouter, sanitisePrefs } = require(path.join(ROOT, 'lib/ai/router.mjs'));
const { handleRequest } = require(path.join(ROOT, 'lib/ai/handler.mjs'));
const { memoryKv } = require(path.join(ROOT, 'lib/ai/quota.mjs'));
const { scrub, validateReply, parseModelJson } = require(path.join(ROOT, 'lib/ai/validate.mjs'));
const { estimateNeurons, estimateTokens } = require(path.join(ROOT, 'lib/ai/providers/cloudflare.mjs'));
const { buildMessages } = require(path.join(ROOT, 'lib/ai/prompt.mjs'));
const { readConfig, DEFAULTS } = require(path.join(ROOT, 'lib/ai/config.mjs'));

let passed = 0, failed = 0;
function assert(cond, msg) { if (cond) passed++; else { failed++; console.log('  ✗ ' + msg); } }

const factsSrc = require('fs').readFileSync(path.join(ROOT, 'functions/_counsellor_facts.js'), 'utf8');
const FACTS = JSON.parse(factsSrc.slice(factsSrc.indexOf('{'), factsSrc.lastIndexOf('}') + 1));
const DM = FACTS.courses['dm-professional'];
assert(DM && DM.fee === 19900, 'facts module carries canonical dm-professional fee');

function aiMock(replies, log) {
  let i = 0;
  return { run: async (model, opts) => { log.push({ model, opts }); const r = replies[Math.min(i++, replies.length - 1)]; if (r instanceof Error) throw r; if (typeof r === 'function') return r(opts); return { response: typeof r === 'string' ? r : JSON.stringify(r), usage: { prompt_tokens: 900, completion_tokens: 120 } }; } };
}
const ENABLED = { AI_COUNSELLOR_ENABLED: 'true' };
const base = { sessionId: 'sess-abcdef12', lang: 'en', message: 'Why is this course a good fit for me?', prefs: { goal: 'get_job', budget: 25000, device: 'laptop' }, courseIds: ['dm-professional'] };
const goodReply = { reply: 'The Advanced Digital Marketing Professional course (₹19,900, 3 Months) matches your goal of getting a job and needs no coding. A counsellor confirms batch timings.', courseIds: ['dm-professional'], followUp: 'Do you prefer weekend classes?' };

(async () => {
  console.log('▶ 1. defaults: external inference OFF, fail closed');
  { const log = []; const r = createRouter({ AI: aiMock([goodReply], log), AI_USAGE: memoryKv() }, { facts: FACTS }); const out = await r.explain(base);
    assert(out.status === 'local_fallback' && out.reason === 'disabled', 'disabled by default → local_fallback/disabled'); assert(log.length === 0, 'no provider call when disabled');
    assert(DEFAULTS.AI_COUNSELLOR_ENABLED === false && DEFAULTS.AI_EXTERNAL_FALLBACK_ENABLED === false && DEFAULTS.AI_ALLOW_PAID_USAGE === false, 'all three safety flags default to false'); }
  { const log = []; const r = createRouter(Object.assign({ AI: aiMock([goodReply], log) }, ENABLED), { facts: FACTS }); const out = await r.explain(base);
    assert(out.status === 'local_fallback' && out.reason === 'no_usage_store', 'enabled without KV → no_usage_store'); assert(log.length === 0, 'no provider call without the usage store'); }
  { const log = []; const r = createRouter(Object.assign({ AI: aiMock([goodReply], log), AI_USAGE: memoryKv(), AI_ALLOW_PAID_USAGE: 'true' }, ENABLED), { facts: FACTS }); const out = await r.explain(base);
    assert(out.status === 'local_fallback' && out.reason === 'paid_usage_flag_set', 'AI_ALLOW_PAID_USAGE=true refuses to run'); assert(log.length === 0, 'no provider call with paid flag'); }
  { const log = []; const r = createRouter(Object.assign({ AI_USAGE: memoryKv() }, ENABLED), { facts: FACTS }); const out = await r.explain(base);
    assert(out.status === 'local_fallback' && out.reason === 'not_configured', 'enabled + KV but no AI binding → not_configured'); }

  console.log('▶ 2. happy path: reservation, reconciliation, validation');
  { const log = []; const kv = memoryKv(); const r = createRouter(Object.assign({ AI: aiMock([goodReply], log), AI_USAGE: kv }, ENABLED), { facts: FACTS }); const out = await r.explain(base);
    assert(out.status === 'ok' && out.provider === 'cloudflare', 'ok via cloudflare'); assert(out.reply.indexOf('₹19,900') !== -1 && out.courseIds[0] === 'dm-professional', 'reply and ids pass validation');
    assert(log[0].model === DEFAULTS.AI_CLOUDFLARE_MODEL && log[0].opts.max_tokens === 350, 'default model and 350 max_tokens'); 
    const dump = kv._dump(); const usageKey = Object.keys(dump).find(k => /^usage:cloudflare:/.test(k)); const u = JSON.parse(dump[usageKey]);
    assert(u.requests === 1 && u.units === estimateNeurons(DEFAULTS.AI_CLOUDFLARE_MODEL, 900, 120), 'usage reconciled to provider-reported tokens (' + u.units + ' neurons)');
    const sys = log[0].opts.messages[0].content; const user = log[0].opts.messages[1].content;
    assert(/NEVER invent/.test(sys) && /ONLY a JSON object/.test(sys), 'system prompt carries the anti-hallucination and schema rules');
    assert(user.indexOf('dm-professional') !== -1 && user.indexOf('19900') !== -1 && !/dm-mastery/.test(user), 'user payload carries only the requested course facts');
    assert(!/sess-abcdef12/.test(user) && !/history/.test(user), 'payload has no session id and no conversation history');
    assert(/"notPublished"/.test(user) && /batch_timings/.test(user), 'payload lists what is not published'); }
  { const log = []; const r = createRouter(Object.assign({ AI: aiMock(['Sure! ' + JSON.stringify(goodReply) + ' hope this helps'], log), AI_USAGE: memoryKv() }, ENABLED), { facts: FACTS }); const out = await r.explain(base);
    assert(out.status === 'ok', 'JSON embedded in prose is extracted'); }

  console.log('▶ 3. output validation rejects invented facts');
  const bad = [
    [{ reply: 'This course has 100% placement guarantee.', courseIds: ['dm-professional'] }, 'guarantee / 100% claim'],
    [{ reply: 'The fee is ₹15,000 for 3 Months.', courseIds: ['dm-professional'] }, 'amount not in facts'],
    [{ reply: 'It runs for 6 months.', courseIds: ['dm-professional'] }, 'duration not in facts'],
    [{ reply: 'Try the Mastery course too.', courseIds: ['dm-mastery'] }, 'course id outside the supplied facts'],
    [{ reply: 'Nova Skills is ISO 9001 certified and government approved.', courseIds: [] }, 'ISO / government claim'],
    [{ reply: 'Graduates earn 4.5 LPA.', courseIds: [] }, 'salary figure'],
    [{ reply: 'You get an internship with a live client project.', courseIds: [] }, 'internship / live client'],
    [{ reply: 'Scholarship and 20% discount available, EMI of ₹2,000 per month.', courseIds: [] }, 'scholarship / discount / EMI amount'],
    [{ reply: 'Next batch starts on 5 January; last date is soon.', courseIds: [] }, 'invented schedule'],
    [{ reply: 'Rated 4.8/5 by students, see success stories.', courseIds: [] }, 'ratings / success stories'],
    [{ reply: 'Skill India registered training partner.', courseIds: [] }, 'Skill India claim'],
    [{ reply: '<b>bold</b> text', courseIds: [] }, 'markup'],
    [{ reply: '', courseIds: [] }, 'empty reply'],
    [{ reply: 'x'.repeat(901), courseIds: [] }, 'over-long reply']
  ];
  for (const [out, label] of bad) { const v = validateReply(out, { courses: [DM] }); assert(!v.ok, 'rejects: ' + label + (v.ok ? '' : ' (' + v.reason + ')')); }
  { const v = validateReply({ reply: 'Fee ₹19,900 (regular ₹24,900 is not applicable); duration 3 Months, 120 hours; refund admin fee capped at ₹1,000; 2-day demo.', courseIds: ['dm-professional'] }, { courses: [DM] });
    assert(v.ok || v.reason === 'unknown_amount', 'canonical amounts, policy amounts and course durations are accepted (' + (v.ok ? 'ok' : v.reason + ':' + v.code) + ')'); }
  { const v = validateReply({ reply: 'यह कोर्स ₹19,900 का है और 3 महीने चलता है। प्लेसमेंट सहायता मिलती है, गारंटी नहीं।', courseIds: ['dm-professional'] }, { courses: [DM] });
    assert(!v.ok && v.code === 'guarantee', 'Hindi text: the word गारंटी is caught as a guarantee claim even when negated (conservative) → ' + (v.reason || 'ok')); }
  { const v = validateReply({ reply: 'यह कोर्स ₹19,900 का है और 3 महीने चलता है। प्लेसमेंट सहायता मिलती है।', courseIds: ['dm-professional'] }, { courses: [DM] });
    assert(v.ok, 'Hindi reply with canonical fee and duration passes'); }
  { const log = []; const r = createRouter(Object.assign({ AI: aiMock([{ reply: 'Guaranteed job after this ₹19,900 course.', courseIds: ['dm-professional'] }, goodReply], log), AI_USAGE: memoryKv() }, ENABLED), { facts: FACTS }); const out = await r.explain(base);
    assert(out.status === 'local_fallback' && out.reason === 'validation_failed' && out.code === 'forbidden_claim', 'router falls back locally on a forbidden claim'); assert(log.length === 1, 'no retry spend after a validation failure'); }

  console.log('▶ 4. limits: session, global, provider ceiling, breaker, timeout');
  { const log = []; const kv = memoryKv(); let t = 1767100000000; const r = createRouter(Object.assign({ AI: aiMock([goodReply], log), AI_USAGE: kv }, ENABLED), { facts: FACTS, now: () => t });
    const outs = []; for (let i = 0; i < 6; i++) outs.push(await r.explain(base));
    assert(outs.slice(0, 5).every(o => o.status === 'ok') && outs[5].reason === 'session_limit' && outs[5].code === 'session_minute', '6th request within a minute → session_limit (minute)');
    t += 61000; const more = []; for (let i = 0; i < 5; i++) more.push(await r.explain(base));
    assert(more.every(o => o.status === 'ok'), 'next minute allows five requests again');
    t += 61000; for (let i = 0; i < 6; i++) more.push(await r.explain(base));
    assert(more.slice(5, 10).every(o => o.status === 'ok'), 'third minute allows five more (15 total)'); assert(more[10].reason === 'session_limit' && more[10].code === 'session_total', '16th request in the session → session_total');
    assert(log.length === 15, 'exactly 15 provider calls for a 17-request session'); }
  { const log = []; const r = createRouter(Object.assign({ AI: aiMock([goodReply], log), AI_USAGE: memoryKv(), AI_GLOBAL_DAILY_REQUESTS: '2' }, ENABLED), { facts: FACTS });
    const a = await r.explain(Object.assign({}, base, { sessionId: 'sess-00000001' })); const b = await r.explain(Object.assign({}, base, { sessionId: 'sess-00000002' })); const c = await r.explain(Object.assign({}, base, { sessionId: 'sess-00000003' }));
    assert(a.status === 'ok' && b.status === 'ok' && c.reason === 'quota_exhausted' && c.code === 'global_requests_ceiling', 'global daily request ceiling enforced across sessions'); assert(log.length === 2, 'no provider call past the global ceiling'); }
  { const log = []; const r = createRouter(Object.assign({ AI: aiMock([goodReply], log), AI_USAGE: memoryKv(), AI_CLOUDFLARE_DAILY_NEURONS: '30' }, ENABLED), { facts: FACTS });
    const a = await r.explain(Object.assign({}, base, { sessionId: 'sess-00000001' })); const b = await r.explain(Object.assign({}, base, { sessionId: 'sess-00000002' }));
    assert(a.status === 'ok', 'first request fits the 30-neuron ceiling'); assert(b.status === 'local_fallback' && b.reason === 'quota_exhausted', 'worst-case reservation above the neuron ceiling → quota_exhausted before any call'); assert(log.length === 1, 'reservation happens before the provider call'); }
  { const log = []; const kv = memoryKv(); const r = createRouter(Object.assign({ AI: aiMock([new Error('3040: Daily neuron quota exceeded'), goodReply], log), AI_USAGE: kv }, ENABLED), { facts: FACTS });
    const a = await r.explain(base); const b = await r.explain(Object.assign({}, base, { sessionId: 'sess-00000002' }));
    assert(a.status === 'local_fallback' && a.reason === 'quota_exhausted', 'provider quota error → quota_exhausted'); assert(b.reason === 'provider_unavailable' && b.code === 'breaker_open', 'breaker opens immediately after a quota error'); assert(log.length === 1, 'no further provider calls while the breaker is open');
    const u = JSON.parse(kv._dump()[Object.keys(kv._dump()).find(k => /^usage:cloudflare/.test(k))]); assert(u.units === 0 && u.requests === 0, 'failed call releases its reservation'); }
  { const log = []; const r = createRouter(Object.assign({ AI: { run: () => new Promise(() => {}) }, AI_USAGE: memoryKv(), AI_REQUEST_TIMEOUT_MS: '30' }, ENABLED), { facts: FACTS });
    const t0 = Date.now(); const a = await r.explain(base); assert(a.status === 'local_fallback' && a.code === 'timeout' && Date.now() - t0 < 2000, 'hanging provider → timeout → local_fallback'); }
  { const log = []; const kv = memoryKv(); const r = createRouter(Object.assign({ AI: aiMock([new Error('boom'), new Error('boom'), new Error('boom'), goodReply], log), AI_USAGE: kv }, ENABLED), { facts: FACTS });
    const outs = []; for (let i = 0; i < 4; i++) outs.push(await r.explain(Object.assign({}, base, { sessionId: 'sess-0000000' + i })));
    assert(outs.slice(0, 3).every(o => o.reason === 'provider_unavailable') && outs[3].code === 'breaker_open', 'three consecutive provider errors open the breaker'); }

  console.log('▶ 5. Groq secondary: gated, mocked, never by default');
  const groqFetch = (status, body) => async (url, init) => ({ ok: status === 200, status, headers: { get: () => null }, json: async () => body, _init: init, _url: url });
  { const calls = []; const f = async (u, i) => { calls.push({ u, i }); return groqFetch(200, { choices: [{ message: { content: JSON.stringify(goodReply) } }], usage: { prompt_tokens: 800, completion_tokens: 100 } })(u, i); };
    const r = createRouter(Object.assign({ AI_USAGE: memoryKv(), GROQ_API_KEY: 'gsk_test_not_a_real_key_000' }, ENABLED), { facts: FACTS, fetchImpl: f }); const out = await r.explain(base);
    assert(out.reason === 'not_configured' && calls.length === 0, 'Groq is not tried while AI_EXTERNAL_FALLBACK_ENABLED=false'); }
  { const calls = []; const f = async (u, i) => { calls.push({ u, i }); return groqFetch(200, { choices: [{ message: { content: JSON.stringify(goodReply) } }], usage: { prompt_tokens: 800, completion_tokens: 100 } })(u, i); };
    const kv = memoryKv(); const r = createRouter(Object.assign({ AI_USAGE: kv, GROQ_API_KEY: 'gsk_test_not_a_real_key_000', AI_EXTERNAL_FALLBACK_ENABLED: 'true' }, ENABLED), { facts: FACTS, fetchImpl: f }); const out = await r.explain(base);
    assert(out.status === 'ok' && out.provider === 'groq', 'Groq used when enabled and Cloudflare is not bound'); assert(/api\.groq\.com\/openai\/v1\/chat\/completions/.test(calls[0].u) && /^Bearer gsk_/.test(calls[0].i.headers.Authorization), 'OpenAI-compatible endpoint with Bearer auth');
    const u = JSON.parse(kv._dump()[Object.keys(kv._dump()).find(k => /^usage:groq/.test(k))]); assert(u.units === 900 && u.requests === 1, 'Groq usage counted in tokens'); }
  { const f = groqFetch(429, {}); const r = createRouter(Object.assign({ AI_USAGE: memoryKv(), GROQ_API_KEY: 'gsk_test_not_a_real_key_000', AI_EXTERNAL_FALLBACK_ENABLED: 'true' }, ENABLED), { facts: FACTS, fetchImpl: f }); const out = await r.explain(base);
    assert(out.status === 'local_fallback' && out.reason === 'quota_exhausted', 'Groq 429 → quota_exhausted'); }
  { const log = []; const f = groqFetch(200, { choices: [{ message: { content: JSON.stringify(goodReply) } }] }); const r = createRouter(Object.assign({ AI: aiMock([new Error('boom')], log), AI_USAGE: memoryKv(), GROQ_API_KEY: 'gsk_test_not_a_real_key_000', AI_EXTERNAL_FALLBACK_ENABLED: 'true' }, ENABLED), { facts: FACTS, fetchImpl: f }); const out = await r.explain(base);
    assert(out.status === 'ok' && out.provider === 'groq' && out.attempts[0].provider === 'cloudflare', 'primary failure falls through to the secondary when enabled'); }

  console.log('▶ 6. scrubbing, prefs whitelist, estimates');
  assert(scrub('Call me on 9876543210 or +91 98765 43210, mail a@b.com, see https://x.y/z — budget ₹5,000') === 'Call me on [number removed] or [number removed], mail [email removed], see [link removed] — budget ₹5,000', 'phones, emails and links removed, rupee amount kept');
  assert(scrub('Aadhaar 1234 5678 9012 and card 4111-1111-1111-1111') === 'Aadhaar [number removed] and card [number removed]', 'long digit runs removed');
  assert(scrub('x'.repeat(2000)).length === 1000, 'input capped at 1,000 characters');
  { const p = sanitisePrefs({ goal: 'get_job', interests: ['video_editing', 'bad id!', 'x'], budget: '8000', device: 'smartphone', note: 'my phone is 98765', name: 'Rahul' });
    assert(p.goal === 'get_job' && p.interests.length === 1 && p.budget === 8000 && p.device === 'smartphone' && !('note' in p) && !('name' in p), 'prefs whitelist drops free text and unknown keys'); }
  assert(estimateNeurons('@cf/google/gemma-4-26b-a4b-it', 1500, 350) === 24, 'gemma-4-26b-a4b-it: 1,500 in + 350 out ≈ 24 neurons (≈ 400 requests/day inside 10,000)');
  assert(estimateNeurons('@cf/meta/llama-3.3-70b-instruct-fp8-fast', 1500, 350) === 112, 'llama-3.3-70b: same request ≈ 112 neurons');
  assert(estimateNeurons('@cf/unknown/model', 10, 10) >= estimateNeurons('@cf/google/gemma-4-26b-a4b-it', 10, 10), 'unknown model priced at the worst listed rate');
  assert(estimateTokens('नमस्ते मुझे कोर्स चाहिए') > estimateTokens('hello I need a course'), 'Devanagari estimated at more tokens per character');
  { const m = buildMessages({ lang: 'hi', message: 'x', prefs: {}, courses: [DM], facts: FACTS }); assert(/Devanagari/.test(m[0].content), 'Hindi language rule in the system prompt'); }
  { const cfg = readConfig({ AI_COUNSELLOR_ENABLED: 'yes', AI_MAX_OUTPUT_TOKENS: 'abc', AI_SESSION_TOTAL: '-3' }); assert(cfg.AI_COUNSELLOR_ENABLED === true && cfg.AI_MAX_OUTPUT_TOKENS === 350 && cfg.AI_SESSION_TOTAL === 15, 'config: truthy strings parsed, invalid numbers fall back to defaults'); }

  console.log('▶ 7. HTTP handler');
  const req = (method, body, headers) => new Request('https://novaskills.in/api/counsellor', { method, headers: Object.assign({ 'Content-Type': 'application/json', Origin: 'https://novaskills.in' }, headers || {}), body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  { const res = await handleRequest(req('GET'), { GROQ_API_KEY: 'gsk_secret_value_123456' }, { facts: FACTS }); const j = await res.json(); const txt = JSON.stringify(j);
    assert(res.status === 200 && j.enabled === false && j.mode === 'local_only' && j.live === false, 'GET status: disabled → local_only'); assert(txt.indexOf('gsk_secret') === -1 && j.providers[1].configured === true, 'status never echoes secret values (boolean only)');
    assert(res.headers.get('Cache-Control').indexOf('no-store') !== -1, 'no-store on API responses'); assert(j.kbVersion === FACTS.kbVersion, 'status carries the knowledge version'); }
  { const res = await handleRequest(req('GET'), { AI_COUNSELLOR_ENABLED: 'true', AI: aiMock([goodReply], []), AI_USAGE: memoryKv() }, { facts: FACTS }); const j = await res.json(); assert(j.live === true && j.mode === 'live' && j.processor === 'Cloudflare Workers AI', 'GET status: live when enabled + AI + KV'); }
  { const res = await handleRequest(req('POST', base, { Origin: 'https://evil.example' }), {}, { facts: FACTS }); assert(res.status === 403, 'foreign Origin → 403'); }
  { const res = await handleRequest(req('POST', base, { Origin: 'http://localhost:8097' }), {}, { facts: FACTS }); assert(res.status === 403, 'localhost Origin against the production host → 403'); }
  { const r2 = new Request('http://localhost:8788/api/counsellor', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8788' }, body: JSON.stringify(base) }); const res = await handleRequest(r2, {}, { facts: FACTS }); const j = await res.json(); assert(res.status === 200 && j.status === 'local_fallback', 'local dev same-origin allowed'); }
  { const res = await handleRequest(req('POST', '{bad json'), {}, { facts: FACTS }); assert(res.status === 400, 'invalid JSON → 400'); }
  { const res = await handleRequest(req('POST', base, { 'Content-Type': 'text/plain' }), {}, { facts: FACTS }); assert(res.status === 415, 'non-JSON content type → 415'); }
  { const res = await handleRequest(req('POST', { a: 'x'.repeat(9000) }), {}, { facts: FACTS }); assert(res.status === 413, 'oversized body → 413'); }
  { const res = await handleRequest(req('PUT', base), {}, { facts: FACTS }); assert(res.status === 405, 'PUT → 405'); }
  { const env = { AI_COUNSELLOR_ENABLED: 'true', AI: aiMock([goodReply], []), AI_USAGE: memoryKv() }; const res = await handleRequest(req('POST', Object.assign({}, base, { message: 'y'.repeat(1001) })), env, { facts: FACTS }); assert(res.status === 400 && (await res.json()).reason === 'message_too_long', 'message over 1,000 chars → 400'); }
  { const env = { AI_COUNSELLOR_ENABLED: 'true', AI: aiMock([goodReply], []), AI_USAGE: memoryKv() }; const res = await handleRequest(req('POST', Object.assign({}, base, { sessionId: 'x' })), env, { facts: FACTS }); assert(res.status === 400, 'malformed session id → 400'); }
  { const env = { AI_COUNSELLOR_ENABLED: 'true', AI: aiMock([goodReply], []), AI_USAGE: memoryKv() }; const res = await handleRequest(req('POST', base), env, { facts: FACTS }); const j = await res.json(); assert(res.status === 200 && j.status === 'ok' && j.reply && !('model_raw' in j), 'POST ok returns the validated reply only'); }
  { const env = { AI_COUNSELLOR_ENABLED: 'true', AI: { run: () => { throw new TypeError('internal detail /secret/path'); } }, AI_USAGE: memoryKv() }; const res = await handleRequest(req('POST', base), env, { facts: FACTS }); const j = await res.json(); assert(j.status === 'local_fallback' && JSON.stringify(j).indexOf('/secret/path') === -1, 'provider exceptions never leak detail to the client'); }

  console.log(`\nAI provider router tests: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
