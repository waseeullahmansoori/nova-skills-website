/**
 * Phase 05F/05G — provider router with zero-cost safeguards (brief 05F §15–16, 05G §06–07).
 * Order of checks for every external request:
 *   enabled? → paid usage flag off? → usage store bound? → input valid? → minor context (raw prefs + message + courses)? →
 *   activation boundary open (05I: host, window, branch, kill switch; 1 KV read)? →
 *   ONE admission (4 KV reads, then 3 KV writes only if admitted): global daily cap, KV write budget, breaker,
 *   worst-case provider units, per-session and per-client limits → call with timeout → validate reply.
 * Worst-case units are reserved and never reconciled downwards; a KV failure answers locally (fail closed).
 * Any failure returns {status:'local_fallback', reason} so the browser answers from the deterministic engine.
 */
import { readConfig, resolveProviders } from './config.mjs';
import { evaluateActivation } from './activation.mjs';
import { isMinorContext } from './minor.mjs';
import { createUsageStore } from './quota.mjs';
import { buildMessages } from './prompt.mjs';
import { scrub, parseModelJson, validateReply, studentAmountsFrom, policyPercentsFrom } from './validate.mjs';
import * as cloudflare from './providers/cloudflare.mjs';
import * as groq from './providers/groq.mjs';

const PROVIDERS = { cloudflare, groq };
const SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;
const LANGS = new Set(['en', 'hi', 'hinglish']);
// 05J.11: `city` is no longer forwarded — the browser never sends it and every location answer is deterministic, so the
// provider has no use for it (payload minimisation; a place name is also the most identifying preference a student states)
const PREF_KEYS = ['goal', 'interests', 'budget', 'budgetPeriod', 'device', 'mode', 'experience', 'background', 'audience', 'coding', 'schedule', 'language', 'time', 'forChild', 'ageBand', 'undecided'];
// 05G §14: an exact child age is never accepted; only a coarse band (and the kids pathway is answered locally anyway)
const AGE_BANDS = new Set(['child_8_12', 'teen_13_16']);
// Enumerated vocabularies: preferences are tokens produced by the NLU, never free text (review R1-07)
const GOALS = new Set(['become_creator', 'change_career', 'creative_skills', 'explore_options', 'get_job', 'grow_business', 'learn_ai_automation', 'learn_for_kids', 'start_business', 'start_freelancing', 'upgrade_skills', 'work_from_home', 'workplace_productivity']);
const TOKEN_RE = /^[a-z][a-z0-9_]{1,30}$/;

function fallback(reason, extra) { return Object.assign({ status: 'local_fallback', reason }, extra || {}); }

// 05I smoke-test diagnostics: the LAST provider attempt (outcome, adapter error detail, latency, token usage — never the
// message, the prompt or the reply) is kept in KV for one hour so GET /api/counsellor can show it on an activation-listed
// host. Production hosts never reach this code (the activation boundary refuses them), and the write never affects the answer.
export const DIAG_KEY = 'diag:last';
async function noteAttempt(env, info) {
  const rec = Object.assign({ v: 1 }, info);
  if (rec.detail !== undefined && rec.detail !== null) rec.detail = String(rec.detail).slice(0, 200);
  try { console.warn('[counsellor] attempt ' + JSON.stringify(rec)); } catch (e) { /* noop */ }
  const kv = env && env.AI_USAGE;
  if (!kv || typeof kv.put !== 'function') return;
  try { await kv.put(DIAG_KEY, JSON.stringify(rec), { expirationTtl: 3600 }); } catch (e) { /* diagnostics never fail a request */ }
}

/** Whitelist + size-limit the structured preferences (never free text) */
export function sanitisePrefs(prefs) {
  const out = {};
  if (!prefs || typeof prefs !== 'object') return out;
  for (const k of PREF_KEYS) {
    const v = prefs[k];
    if (v === undefined || v === null || v === '') continue;
    if (k === 'interests') { if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string' && /^[a-z_]{2,40}$/.test(x)).slice(0, 3); continue; }
    if (k === 'budget') { const n = Number(v); if (Number.isFinite(n) && n >= 0 && n <= 1000000) out[k] = Math.round(n); continue; }
    if (k === 'childAge') continue;
    if (k === 'ageBand') { if (typeof v === 'string' && AGE_BANDS.has(v)) out[k] = v; continue; }
    if (k === 'undecided' || k === 'forChild') { out[k] = !!v; continue; }
    if (k === 'goal') { if (typeof v === 'string' && GOALS.has(v)) out[k] = v; continue; }
    if (typeof v === 'string' && TOKEN_RE.test(v)) out[k] = v;
  }
  return out;
}

export function createRouter(env, deps = {}) {
  const cfg = readConfig(env);
  const facts = deps.facts || { courses: {}, institution: {}, policies: {}, unpublished: [] };
  const store = createUsageStore(env && env.AI_USAGE, { now: deps.now });
  const now = deps.now || (() => Date.now());

  function providerConfig(id) {
    if (id === 'cloudflare') return { model: cfg.AI_CLOUDFLARE_MODEL, rated: cloudflare.isRatedModel(cfg.AI_CLOUDFLARE_MODEL), providerUnits: cfg.AI_CLOUDFLARE_DAILY_NEURONS, providerRequests: undefined, estimateUnits: (inTok, outTok) => cloudflare.estimateNeurons(cfg.AI_CLOUDFLARE_MODEL, inTok, outTok) };
    if (id === 'groq') return { model: cfg.AI_GROQ_MODEL, rated: true, providerUnits: cfg.AI_GROQ_DAILY_TOKENS, providerRequests: cfg.AI_GROQ_DAILY_REQUESTS, estimateUnits: (inTok, outTok) => inTok + outTok };
    return null;
  }
  function limitsFor(pc) {
    return { perMinute: cfg.AI_SESSION_PER_MINUTE, total: cfg.AI_SESSION_TOTAL, clientDaily: cfg.AI_IP_DAILY_REQUESTS, globalRequests: cfg.AI_GLOBAL_DAILY_REQUESTS, kvWriteBudget: cfg.AI_KV_DAILY_WRITE_BUDGET, providerUnits: pc.providerUnits, providerRequests: pc.providerRequests };
  }

  async function explain(input, meta = {}) {
    if (!cfg.AI_COUNSELLOR_ENABLED) return fallback('disabled');
    if (cfg.AI_ALLOW_PAID_USAGE) return fallback('paid_usage_flag_set'); // brief §12: never run with paid usage permitted
    if (!store) return fallback('no_usage_store');

    const sessionId = typeof input.sessionId === 'string' && SESSION_RE.test(input.sessionId) ? input.sessionId : null;
    if (!sessionId) return { status: 'bad_request', reason: 'invalid_session' };
    const message = scrub(input.message, cfg.AI_MAX_INPUT_CHARS);
    if (!message || message.length < 2) return { status: 'bad_request', reason: 'empty_message' };
    if (String(input.message || '').length > cfg.AI_MAX_INPUT_CHARS) return { status: 'bad_request', reason: 'message_too_long' };
    const lang = LANGS.has(input.lang) ? input.lang : 'en';
    const ids = Array.isArray(input.courseIds) ? input.courseIds.filter(id => typeof id === 'string' && Object.hasOwn(facts.courses || {}, id)).slice(0, 3) : [];
    const courses = ids.map(id => facts.courses[id]);
    // 05G §14: the kids/teen pathway is answered by the deterministic engine only — evaluated on the RAW preferences, the
    // message text and the resolved courses, before whitelisting, before any KV operation (review P1-04 / P2-01..03)
    if (isMinorContext(input.prefs, input.message, courses)) return fallback('minor_pathway');
    // 05I activation boundary (lib/ai/activation.mjs): host allowlist, expiry window, optional branch pin, KV kill switch —
    // after the pure checks (so a refused or children's request costs no KV read) and before the first KV write or provider
    // call. The handler passes the request's hostname (meta.hostname); a direct caller gives the host it serves (deps.requestHost);
    // meta.activation is honoured only when a trusted caller has already evaluated it. Fail closed.
    let act = meta.activation;
    if (!act) { try { act = await evaluateActivation({ env, hostname: meta.hostname || deps.requestHost || '', now, kv: env && env.AI_USAGE }); } catch (e) { act = { active: false, reason: 'activation_error' }; } }
    if (act.active !== true) return fallback(act.reason || 'activation_closed');
    const prefs = sanitisePrefs(input.prefs);

    const tReq = now(); // 05J.09: per-stage timings (admission, provider, validation) go to the diagnostic record as numbers only
    let admitMs = 0;
    const messages = buildMessages({ lang, message, prefs, courses, facts });
    const inTokens = messages.reduce((n, m) => n + cloudflare.estimateTokens(m.content), 0);
    // the same resolved list the status endpoint reports: an unlisted or disallowed provider can never run (P1-03)
    const resolved = resolveProviders(cfg, env);
    const attempts = [];
    let admitted = false; let admittedBreaker = null;

    for (const entry of resolved) {
      const id = entry.id; const provider = PROVIDERS[id]; const pc = providerConfig(id);
      if (!entry.enabled && entry.role !== 'primary') continue; // a disabled secondary is simply absent
      if (!provider || !pc || !entry.allowed) { attempts.push({ provider: id, outcome: 'unknown_provider', code: entry.reason || 'not_allowed' }); continue; }
      if (!entry.runnable || !provider.isConfigured(env)) { attempts.push({ provider: id, outcome: 'not_configured' }); continue; }
      if (!pc.rated) { attempts.push({ provider: id, outcome: 'not_configured', code: 'model_not_rated' }); continue; } // no price table → no reservation → no call
      const worstUnits = pc.estimateUnits(inTokens, cfg.AI_MAX_OUTPUT_TOKENS);
      if (!admitted) {
        const tA = now();
        const a = await store.admit({ sessionId, clientHash: meta.clientHash || null, provider: id, worstUnits, limits: limitsFor(pc) });
        admitMs = now() - tA;
        if (!a.ok) {
          if (a.reason === 'provider_unavailable') { attempts.push({ provider: id, outcome: 'breaker_open' }); continue; } // another provider may still be admitted
          return fallback(a.reason, { code: a.code });
        }
        admitted = true; admittedBreaker = a.breaker;
      } else {
        const r = await store.reserveMore(id, worstUnits, limitsFor(pc));
        if (!r.ok) { attempts.push({ provider: id, outcome: r.code === 'breaker_open' ? 'breaker_open' : 'quota_exhausted', code: r.code }); continue; }
      }
      const t0 = now();
      const res = await provider.run(env, { model: pc.model, messages, maxTokens: cfg.AI_MAX_OUTPUT_TOKENS, timeoutMs: cfg.AI_REQUEST_TIMEOUT_MS, fetchImpl: deps.fetchImpl });
      const latencyMs = now() - t0;
      if (!res.ok) {
        // the worst-case reservation stays (a timed-out inference may still complete and bill; a failed one is a rounding error against the reserve)
        if (res.error === 'quota_exhausted' || res.error === 'rate_limited') await store.recordFailure(id, 1, cfg.AI_BREAKER_OPEN_MS); // open immediately for the breaker window
        else await store.recordFailure(id, cfg.AI_BREAKER_FAILURES, cfg.AI_BREAKER_OPEN_MS);
        await noteAttempt(env, { at: new Date(now()).toISOString(), provider: id, model: pc.model, outcome: res.error, detail: res.detail || null, latencyMs, usage: res.usage || null, stageMs: { admit: admitMs, provider: latencyMs, total: now() - tReq } });
        attempts.push({ provider: id, outcome: res.error, latencyMs }); continue;
      }
      await store.recordSuccess(id, admittedBreaker);
      // 05I smoke test 02: the student's own stated amounts (budget preference, figures typed in the message) may be echoed
      const tV = now();
      const v = validateReply(parseModelJson(res.text), { courses, studentAmounts: studentAmountsFrom(prefs, message), lang, policyPercents: policyPercentsFrom(facts.policies) });
      const validateMs = now() - tV;
      const stageMs = { admit: admitMs, provider: latencyMs, validate: validateMs, total: now() - tReq };
      if (!v.ok) { await noteAttempt(env, { at: new Date(now()).toISOString(), provider: id, model: pc.model, outcome: 'validation_failed', code: v.reason + (v.code ? ':' + v.code : ''), latencyMs, usage: res.usage || null, replyChars: String(res.text || '').length, stageMs });
        attempts.push({ provider: id, outcome: 'validation_failed', code: v.reason + (v.code ? ':' + v.code : ''), latencyMs }); return fallback('validation_failed', { code: v.reason, attempts }); }
      await noteAttempt(env, { at: new Date(now()).toISOString(), provider: id, model: pc.model, outcome: 'ok', latencyMs, usage: res.usage || null, replyChars: String(res.text || '').length, courseIds: v.courseIds, stageMs });
      return { status: 'ok', provider: id, model: pc.model, reply: v.reply, courseIds: v.courseIds, followUp: v.followUp, usage: res.usage, latencyMs, attempts };
    }
    const last = attempts[attempts.length - 1] || {};
    const skipped = a => a.outcome === 'not_configured' || a.outcome === 'unknown_provider';
    if (!attempts.length) return fallback('not_configured');
    const tried = attempts.filter(a => !skipped(a));
    const reason = tried.length && tried.every(a => a.outcome === 'quota_exhausted' || a.outcome === 'rate_limited') ? 'quota_exhausted'
      : !tried.length && attempts.length && attempts.every(skipped) ? 'not_configured'
      : 'provider_unavailable';
    return fallback(reason, { code: last.outcome, attempts });
  }

  return { cfg, store, explain };
}
