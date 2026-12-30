/**
 * Phase 05F — counsellor configuration. Every flag defaults to the safe value (external inference OFF).
 * Values come from Pages environment variables (plain text) — never from the browser, never from the repo.
 * `.dev.vars.example` documents them without values; `.dev.vars` (ignored by git) carries local overrides.
 */
export const DEFAULTS = Object.freeze({
  AI_COUNSELLOR_ENABLED: false,          // master switch for external inference; false → every request answers locally
  AI_PRIMARY_PROVIDER: 'cloudflare',     // only provider enabled by this phase (native binding, no key, 10k Neurons/day free)
  AI_SECONDARY_PROVIDER: 'groq',         // adapter present; used only when AI_EXTERNAL_FALLBACK_ENABLED=true
  AI_EXTERNAL_FALLBACK_ENABLED: false,   // Groq needs the owner's legal confirmation first (BC-05F-01)
  AI_ALLOW_PAID_USAGE: false,            // must stay false (brief §12); the router refuses to start when true
  AI_MAX_OUTPUT_TOKENS: 350,
  AI_REQUEST_TIMEOUT_MS: 8000,
  AI_MAX_INPUT_CHARS: 1000,
  AI_SESSION_PER_MINUTE: 5,
  AI_SESSION_TOTAL: 15,
  AI_IP_DAILY_REQUESTS: 40,              // per client address per UTC day (hashed, never stored raw); a session id is client-chosen, so this bounds abuse of the global cap
  AI_GLOBAL_DAILY_REQUESTS: 400,         // global ceiling across providers (cold-cache estimate: ~23 Neurons/request on gemma-4-26b-a4b-it)
  AI_CLOUDFLARE_MODEL: '@cf/google/gemma-4-26b-a4b-it',
  AI_CLOUDFLARE_DAILY_NEURONS: 7000,     // 70% of the 10,000 free Neurons/day: the remainder is the safety reserve for KV lag + other Workers AI use
  AI_GROQ_MODEL: 'openai/gpt-oss-20b',
  AI_GROQ_DAILY_REQUESTS: 80,            // below the documented 100 requests/day Developer-plan figure; free plan unverified
  AI_GROQ_DAILY_TOKENS: 150000,          // below the documented 200K tokens/day
  AI_BREAKER_FAILURES: 3,
  AI_BREAKER_OPEN_MS: 300000,
  AI_ALLOWED_ORIGINS: 'https://novaskills.in,https://www.novaskills.in'
});

const BOOL = new Set(['AI_COUNSELLOR_ENABLED', 'AI_EXTERNAL_FALLBACK_ENABLED', 'AI_ALLOW_PAID_USAGE']);

export function readConfig(env) {
  const out = {};
  for (const key of Object.keys(DEFAULTS)) {
    const raw = env && env[key];
    const def = DEFAULTS[key];
    if (raw === undefined || raw === null || raw === '') { out[key] = def; continue; }
    if (BOOL.has(key)) out[key] = /^(1|true|yes|on)$/i.test(String(raw).trim());
    else if (typeof def === 'number') { const n = Number(raw); out[key] = Number.isFinite(n) && n >= 0 ? n : def; }
    else out[key] = String(raw).trim();
  }
  out.allowedOrigins = out.AI_ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean);
  return out;
}

/** Public, secret-free view of the configuration for GET /api/counsellor. */
export function publicStatus(cfg, env) {
  const cloudflareBound = !!(env && env.AI && typeof env.AI.run === 'function');
  const usageStoreBound = !!(env && env.AI_USAGE && typeof env.AI_USAGE.get === 'function');
  const groqKeyPresent = !!(env && typeof env.GROQ_API_KEY === 'string' && env.GROQ_API_KEY.length > 0);
  const live = cfg.AI_COUNSELLOR_ENABLED && !cfg.AI_ALLOW_PAID_USAGE && usageStoreBound && (cloudflareBound || (cfg.AI_EXTERNAL_FALLBACK_ENABLED && groqKeyPresent));
  return {
    enabled: cfg.AI_COUNSELLOR_ENABLED,
    live,
    mode: live ? 'live' : 'local_only',
    providers: [
      { id: 'cloudflare', role: 'primary', configured: cloudflareBound, model: cfg.AI_CLOUDFLARE_MODEL },
      { id: 'groq', role: 'secondary', enabled: cfg.AI_EXTERNAL_FALLBACK_ENABLED, configured: groqKeyPresent, model: cfg.AI_GROQ_MODEL }
    ],
    usageStore: usageStoreBound,
    paidUsageAllowed: cfg.AI_ALLOW_PAID_USAGE,
    limits: { maxInputChars: cfg.AI_MAX_INPUT_CHARS, perMinute: cfg.AI_SESSION_PER_MINUTE, perSession: cfg.AI_SESSION_TOTAL, perClientDay: cfg.AI_IP_DAILY_REQUESTS, maxOutputTokens: cfg.AI_MAX_OUTPUT_TOKENS, timeoutMs: cfg.AI_REQUEST_TIMEOUT_MS },
    processor: cloudflareBound ? 'Cloudflare Workers AI' : null
  };
}
