/**
 * Phase 05F — provider router with zero-cost safeguards (brief §15–16).
 * Order of checks for every external request:
 *   enabled? → paid usage flag off? → usage store bound? → input valid? → session limits → global daily cap →
 *   per provider: breaker closed? configured? reserve worst-case units → call with timeout → reconcile → validate reply.
 * Any failure returns {status:'local_fallback', reason} so the browser answers from the deterministic engine.
 */
import { readConfig } from './config.mjs';
import { createUsageStore } from './quota.mjs';
import { buildMessages } from './prompt.mjs';
import { scrub, parseModelJson, validateReply } from './validate.mjs';
import * as cloudflare from './providers/cloudflare.mjs';
import * as groq from './providers/groq.mjs';

const PROVIDERS = { cloudflare, groq };
const SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;
const LANGS = new Set(['en', 'hi', 'hinglish']);
const PREF_KEYS = ['goal', 'interests', 'budget', 'budgetPeriod', 'device', 'mode', 'experience', 'background', 'audience', 'coding', 'schedule', 'language', 'time', 'forChild', 'childAge', 'undecided', 'city'];
// Enumerated vocabularies: preferences are tokens produced by the NLU, never free text (review R1-07)
const GOALS = new Set(['become_creator', 'change_career', 'creative_skills', 'explore_options', 'get_job', 'grow_business', 'learn_ai_automation', 'learn_for_kids', 'start_business', 'start_freelancing', 'upgrade_skills', 'work_from_home', 'workplace_productivity']);
const TOKEN_RE = /^[a-z][a-z0-9_]{1,30}$/;

function fallback(reason, extra) { return Object.assign({ status: 'local_fallback', reason }, extra || {}); }

/** Whitelist + size-limit the structured preferences (never free text) */
export function sanitisePrefs(prefs) {
  const out = {};
  if (!prefs || typeof prefs !== 'object') return out;
  for (const k of PREF_KEYS) {
    const v = prefs[k];
    if (v === undefined || v === null || v === '') continue;
    if (k === 'interests') { if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string' && /^[a-z_]{2,40}$/.test(x)).slice(0, 3); continue; }
    if (k === 'budget') { const n = Number(v); if (Number.isFinite(n) && n >= 0 && n <= 1000000) out[k] = Math.round(n); continue; }
    if (k === 'childAge') { const n = Number(v); if (Number.isFinite(n) && n >= 4 && n <= 18) out[k] = Math.round(n); continue; }
    if (k === 'undecided' || k === 'forChild') { out[k] = !!v; continue; }
    if (k === 'goal') { if (typeof v === 'string' && GOALS.has(v)) out[k] = v; continue; }
    if (k === 'city') { if (typeof v === 'string' && /^[a-z][a-z-]{1,40}$/.test(v)) out[k] = v; continue; }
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
    if (id === 'cloudflare') return { model: cfg.AI_CLOUDFLARE_MODEL, ceilings: { units: cfg.AI_CLOUDFLARE_DAILY_NEURONS }, estimateUnits: (inTok, outTok) => cloudflare.estimateNeurons(cfg.AI_CLOUDFLARE_MODEL, inTok, outTok) };
    if (id === 'groq') return { model: cfg.AI_GROQ_MODEL, ceilings: { units: cfg.AI_GROQ_DAILY_TOKENS, requests: cfg.AI_GROQ_DAILY_REQUESTS }, estimateUnits: (inTok, outTok) => inTok + outTok };
    return null;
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
    const prefs = sanitisePrefs(input.prefs);
    const ids = Array.isArray(input.courseIds) ? input.courseIds.filter(id => typeof id === 'string' && facts.courses[id]).slice(0, 3) : [];
    const courses = ids.map(id => facts.courses[id]);

    const sess = await store.sessionAllow(sessionId, cfg.AI_SESSION_PER_MINUTE, cfg.AI_SESSION_TOTAL);
    if (!sess.ok) return fallback('session_limit', { code: sess.reason });
    const client = await store.clientAllow(meta.clientHash || null, cfg.AI_IP_DAILY_REQUESTS);
    if (!client.ok) return fallback('session_limit', { code: client.reason });
    const glob = await store.globalReserve(cfg.AI_GLOBAL_DAILY_REQUESTS);
    if (!glob.ok) return fallback('quota_exhausted', { code: glob.reason });

    const messages = buildMessages({ lang, message, prefs, courses, facts });
    const inTokens = messages.reduce((n, m) => n + cloudflare.estimateTokens(m.content), 0);
    const order = [cfg.AI_PRIMARY_PROVIDER].concat(cfg.AI_EXTERNAL_FALLBACK_ENABLED && cfg.AI_SECONDARY_PROVIDER !== cfg.AI_PRIMARY_PROVIDER ? [cfg.AI_SECONDARY_PROVIDER] : []);
    const attempts = [];

    for (const id of order) {
      const provider = PROVIDERS[id]; const pc = providerConfig(id);
      if (!provider || !pc) { attempts.push({ provider: id, outcome: 'unknown_provider' }); continue; }
      if (!provider.isConfigured(env)) { attempts.push({ provider: id, outcome: 'not_configured' }); continue; }
      if (await store.breakerOpen(id)) { attempts.push({ provider: id, outcome: 'breaker_open' }); continue; }
      const worstUnits = pc.estimateUnits(inTokens, cfg.AI_MAX_OUTPUT_TOKENS);
      const r = await store.reserve(id, worstUnits, pc.ceilings);
      if (!r.ok) { attempts.push({ provider: id, outcome: 'quota_exhausted', code: r.reason }); continue; }
      const t0 = now();
      const res = await provider.run(env, { model: pc.model, messages, maxTokens: cfg.AI_MAX_OUTPUT_TOKENS, timeoutMs: cfg.AI_REQUEST_TIMEOUT_MS, fetchImpl: deps.fetchImpl });
      const latencyMs = now() - t0;
      if (!res.ok) {
        // a timed-out inference may still complete and bill Neurons: keep the worst-case reservation (review R1-05)
        const timedOut = res.error === 'timeout';
        await store.reconcile(r.key, worstUnits, res.usage ? res.usage.units : (timedOut ? worstUnits : 0), { releaseRequest: !res.usage && !timedOut });
        if (res.error === 'quota_exhausted' || res.error === 'rate_limited') await store.recordFailure(id, 1, cfg.AI_BREAKER_OPEN_MS); // open immediately for the breaker window
        else await store.recordFailure(id, cfg.AI_BREAKER_FAILURES, cfg.AI_BREAKER_OPEN_MS);
        attempts.push({ provider: id, outcome: res.error, latencyMs }); continue;
      }
      await store.reconcile(r.key, worstUnits, res.usage.units);
      await store.recordSuccess(id);
      const v = validateReply(parseModelJson(res.text), { courses });
      if (!v.ok) { attempts.push({ provider: id, outcome: 'validation_failed', code: v.reason + (v.code ? ':' + v.code : ''), latencyMs }); return fallback('validation_failed', { code: v.reason, attempts }); }
      return { status: 'ok', provider: id, model: pc.model, reply: v.reply, courseIds: v.courseIds, followUp: v.followUp, usage: res.usage, latencyMs, attempts };
    }
    const last = attempts[attempts.length - 1] || {};
    const skipped = a => a.outcome === 'not_configured' || a.outcome === 'unknown_provider';
    const tried = attempts.filter(a => !skipped(a));
    const reason = tried.length && tried.every(a => a.outcome === 'quota_exhausted' || a.outcome === 'rate_limited') ? 'quota_exhausted'
      : !tried.length && attempts.every(skipped) ? 'not_configured'
      : 'provider_unavailable';
    return fallback(reason, { code: last.outcome, attempts });
  }

  return { cfg, store, explain };
}
