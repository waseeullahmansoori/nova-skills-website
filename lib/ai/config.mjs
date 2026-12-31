/**
 * Phase 05F — counsellor configuration. Every flag defaults to the safe value (external inference OFF).
 * Values come from Pages environment variables (plain text) — never from the browser, never from the repo.
 * `.dev.vars.example` documents them without values; `.dev.vars` (ignored by git) carries local overrides.
 */
export const DEFAULTS = Object.freeze({
  AI_COUNSELLOR_ENABLED: false,          // master switch for external inference; false → every request answers locally
  AI_PRIMARY_PROVIDER: 'cloudflare',     // only provider enabled by this phase (native binding, no key, 10k Neurons/day free)
  AI_SECONDARY_PROVIDER: 'groq',         // adapter present; used only when AI_EXTERNAL_FALLBACK_ENABLED=true
  AI_EXTERNAL_FALLBACK_ENABLED: false,   // Groq needs the owner's legal confirmation first (BC-05F-01) AND a privacy-policy revision: §5/§6/§8 name Cloudflare Workers AI only (review 05I-B-06)
  AI_ALLOW_PAID_USAGE: false,            // must stay false (brief §12); the router refuses to start when true
  AI_MAX_OUTPUT_TOKENS: 350,
  AI_REQUEST_TIMEOUT_MS: 15000,          // 05I smoke tests: Gemma 4 26B needed 5.6 s for a Hinglish reply and > 8 s for Hindi; 8 s timed out twice. 15 s = HARD_MAX; the client waits 20 s
  AI_MAX_INPUT_CHARS: 1000,
  AI_SESSION_PER_MINUTE: 5,
  AI_SESSION_TOTAL: 15,
  AI_IP_DAILY_REQUESTS: 20,              // per client address per UTC day (hashed, never stored raw); a session id is client-chosen, so this bounds abuse of the global cap
  AI_GLOBAL_DAILY_REQUESTS: 150,         // global ceiling across providers; bound by KV writes (3 per admitted request) well before Neurons — see 05G 04/05
  AI_KV_DAILY_WRITE_BUDGET: 500,         // KV writes the counsellor may spend per UTC day: half of the Free plan's 1,000/day, the rest stays for failures, lag and other uses of the account
  AI_CLOUDFLARE_MODEL: '@cf/google/gemma-4-26b-a4b-it',
  AI_CLOUDFLARE_DAILY_NEURONS: 5000,     // half of the 10,000 free Neurons/day (hard stop, no billing on Free): the rest covers KV lag and any other Workers AI use on the account
  AI_GROQ_MODEL: 'openai/gpt-oss-20b',
  AI_GROQ_DAILY_REQUESTS: 80,            // below the documented 100 requests/day Developer-plan figure; free plan unverified
  AI_GROQ_DAILY_TOKENS: 150000,          // below the documented 200K tokens/day
  AI_BREAKER_FAILURES: 3,
  AI_BREAKER_OPEN_MS: 300000,
  AI_ALLOWED_ORIGINS: 'https://novaskills.in,https://www.novaskills.in',
  // Phase 05I activation boundary (lib/ai/activation.mjs): all REQUIRED when AI_COUNSELLOR_ENABLED, else inference stays off
  AI_ACTIVATION_HOSTS: '',               // exact hostnames allowed to run inference (comma-separated); production hosts are refused even if listed
  AI_ACTIVATION_EXPIRES: '',             // ISO-8601 UTC instant after which inference is off again (max 7 days ahead)
  AI_ACTIVATION_BRANCH: ''               // optional: must equal CF_PAGES_BRANCH when the runtime exposes it
});

const BOOL = new Set(['AI_COUNSELLOR_ENABLED', 'AI_EXTERNAL_FALLBACK_ENABLED', 'AI_ALLOW_PAID_USAGE']);
// 05G review P1-15: a dashboard typo must not be able to lift a ceiling above what the Free plan tolerates
export const HARD_MAX = Object.freeze({ AI_MAX_OUTPUT_TOKENS: 500, AI_REQUEST_TIMEOUT_MS: 15000, AI_MAX_INPUT_CHARS: 2000, AI_SESSION_PER_MINUTE: 10, AI_SESSION_TOTAL: 30, AI_IP_DAILY_REQUESTS: 60, AI_GLOBAL_DAILY_REQUESTS: 300, AI_KV_DAILY_WRITE_BUDGET: 900, AI_CLOUDFLARE_DAILY_NEURONS: 9000, AI_GROQ_DAILY_REQUESTS: 100, AI_GROQ_DAILY_TOKENS: 200000, AI_BREAKER_FAILURES: 10, AI_BREAKER_OPEN_MS: 3600000 });
// 05G review P1-03: only Workers AI may be primary; Groq runs only as the explicitly enabled secondary. Nothing else exists.
export const ALLOWED_PRIMARY = Object.freeze(['cloudflare']);
export const ALLOWED_SECONDARY = Object.freeze(['groq']);

export function readConfig(env) {
  const out = {};
  for (const key of Object.keys(DEFAULTS)) {
    const raw = env && env[key];
    const def = DEFAULTS[key];
    if (raw === undefined || raw === null || raw === '') { out[key] = def; continue; }
    if (BOOL.has(key)) out[key] = /^(1|true|yes|on)$/i.test(String(raw).trim());
    else if (typeof def === 'number') { const n = Number(raw); out[key] = Number.isFinite(n) && n >= 0 ? (HARD_MAX[key] !== undefined ? Math.min(n, HARD_MAX[key]) : n) : def; }
    else out[key] = String(raw).trim();
  }
  out.allowedOrigins = out.AI_ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean);
  return out;
}

/**
 * The ONE provider list the router runs and the status reports (05G review P1-03). An entry is `runnable` only when it
 * is allowed in its role, enabled and bound/keyed; `AI_PRIMARY_PROVIDER=groq` or a typo can therefore never run anything.
 */
export function resolveProviders(cfg, env) {
  const cloudflareBound = !!(env && env.AI && typeof env.AI.run === 'function');
  const groqKeyPresent = !!(env && typeof env.GROQ_API_KEY === 'string' && env.GROQ_API_KEY.length > 0);
  const primaryOk = ALLOWED_PRIMARY.includes(cfg.AI_PRIMARY_PROVIDER);
  const secondaryOk = ALLOWED_SECONDARY.includes(cfg.AI_SECONDARY_PROVIDER) && cfg.AI_SECONDARY_PROVIDER !== cfg.AI_PRIMARY_PROVIDER;
  const list = [
    { id: 'cloudflare', label: 'Cloudflare Workers AI', role: 'primary', allowed: primaryOk && cfg.AI_PRIMARY_PROVIDER === 'cloudflare', enabled: true, configured: cloudflareBound, model: cfg.AI_CLOUDFLARE_MODEL },
    { id: 'groq', label: 'Groq', role: 'secondary', allowed: secondaryOk && cfg.AI_SECONDARY_PROVIDER === 'groq', enabled: cfg.AI_EXTERNAL_FALLBACK_ENABLED, configured: groqKeyPresent, model: cfg.AI_GROQ_MODEL }
  ];
  list.forEach(p => { p.runnable = !!(p.allowed && p.enabled && p.configured); if (!primaryOk && p.role === 'primary') p.reason = 'primary_not_allowed'; });
  return list;
}

/** Public, secret-free view of the configuration for GET /api/counsellor. `activation` comes from evaluateActivation (05I). */
export function publicStatus(cfg, env, activation) {
  const usageStoreBound = !!(env && env.AI_USAGE && typeof env.AI_USAGE.get === 'function');
  const providers = resolveProviders(cfg, env);
  const runnable = providers.filter(p => p.runnable);
  const act = activation && typeof activation === 'object' ? activation : { active: false, reason: 'activation_not_evaluated' };
  // 05I: `live` is also false wherever the activation boundary is closed, so the consent notice is never shown where inference cannot run
  const live = cfg.AI_COUNSELLOR_ENABLED && !cfg.AI_ALLOW_PAID_USAGE && usageStoreBound && runnable.length > 0 && act.active === true;
  return {
    enabled: cfg.AI_COUNSELLOR_ENABLED,
    live,
    activation: { active: act.active === true, reason: act.reason || null, hostAllowed: !!act.hostAllowed, expiresAt: act.expiresAt || null, expired: !!act.expired, branchObserved: !!act.branchObserved, branchMatch: act.branchMatch === null || act.branchMatch === undefined ? null : !!act.branchMatch, killSwitch: !!act.killSwitch, config: act.config && typeof act.config === 'object' ? { hosts: String(act.config.hosts), expires: String(act.config.expires), branch: String(act.config.branch) } : null },
    // `live` is a CONFIGURATION state (flag on, usage store bound, a provider bound). It is not evidence that an
    // inference has ever succeeded; that is established only by the owner's smoke test (05G 12) and is not tracked here.
    liveMeaning: 'configuration_only',
    providerVerified: null,
    consentRequired: true,
    mode: live ? 'live' : 'local_only',
    providers: providers.map(p => ({ id: p.id, label: p.label, role: p.role, enabled: p.enabled, configured: p.configured, runnable: p.runnable, model: p.model })),
    usageStore: usageStoreBound,
    paidUsageAllowed: cfg.AI_ALLOW_PAID_USAGE,
    limits: { maxInputChars: cfg.AI_MAX_INPUT_CHARS, perMinute: cfg.AI_SESSION_PER_MINUTE, perSession: cfg.AI_SESSION_TOTAL, maxOutputTokens: cfg.AI_MAX_OUTPUT_TOKENS, timeoutMs: cfg.AI_REQUEST_TIMEOUT_MS },
    // the processor named to the student is derived from the SAME resolved list the router uses; both are named when both can run
    processor: runnable.length ? runnable.map(p => p.label).join(' / ') : null
  };
}
