/**
 * Phase 05F — shared usage controls on a KV namespace (binding `AI_USAGE`).
 *
 * Why KV: it is the only free, shared, server-side store already available to a Pages project (brief §16 rules out
 * browser storage and per-isolate memory as the sole control, and forbids paid persistence). KV is eventually
 * consistent, so the daily ceilings are set with a safety reserve (AI_CLOUDFLARE_DAILY_NEURONS = 70% of the free
 * allowance) and every request reserves its worst-case cost BEFORE the provider call and reconciles afterwards.
 * Without the binding the router fails closed (no external inference at all).
 *
 * Keys (all UTC, Cloudflare resets its allowance at 00:00 UTC):
 *   usage:<provider>:<YYYY-MM-DD>  {units, requests}   provider units (Neurons for Cloudflare, tokens for Groq)
 *   usage:global:<YYYY-MM-DD>      {requests}           global request ceiling
 *   sess:<sessionId>               {total, minuteStart, minuteCount}  per-session limits (TTL 24 h)
 *   ip:<sha256(ip+day)>:<YYYY-MM-DD> {requests}          per-client daily cap (hash only, never the address)
 *   breaker:<provider>             {failures, openUntil}              circuit breaker
 */
const DAY_TTL = 60 * 60 * 36;
const SESSION_TTL = 60 * 60 * 24;

export function utcDay(now) { return new Date(now).toISOString().slice(0, 10); }

export function createUsageStore(kv, options = {}) {
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function') return null;
  const now = options.now || (() => Date.now());

  async function readJson(key, fallback) {
    try { const raw = await kv.get(key); if (!raw) return fallback; const v = JSON.parse(raw); return v && typeof v === 'object' ? v : fallback; }
    catch (e) { return fallback; }
  }
  async function writeJson(key, value, ttl) { await kv.put(key, JSON.stringify(value), ttl ? { expirationTtl: ttl } : undefined); }

  return {
    /** Reserve worst-case units for a provider today. Returns {ok, key, used} and never exceeds the ceiling. */
    async reserve(provider, units, ceilings) {
      const key = `usage:${provider}:${utcDay(now())}`;
      const cur = await readJson(key, { units: 0, requests: 0 });
      const nextUnits = (Number(cur.units) || 0) + units;
      const nextRequests = (Number(cur.requests) || 0) + 1;
      if (ceilings.units !== undefined && nextUnits > ceilings.units) return { ok: false, reason: 'provider_units_ceiling', key, used: cur };
      if (ceilings.requests !== undefined && nextRequests > ceilings.requests) return { ok: false, reason: 'provider_requests_ceiling', key, used: cur };
      await writeJson(key, { units: nextUnits, requests: nextRequests }, DAY_TTL);
      return { ok: true, key, reserved: units, used: { units: nextUnits, requests: nextRequests } };
    },
    /** Replace a reservation with the provider-reported cost (or release it entirely on failure). */
    async reconcile(key, reservedUnits, actualUnits, options = {}) {
      const cur = await readJson(key, { units: 0, requests: 0 });
      const delta = (Number(actualUnits) || 0) - (Number(reservedUnits) || 0);
      const next = { units: Math.max(0, (Number(cur.units) || 0) + delta), requests: Math.max(0, (Number(cur.requests) || 0) - (options.releaseRequest ? 1 : 0)) };
      await writeJson(key, next, DAY_TTL);
      return next;
    },
    async globalReserve(maxRequests) {
      const key = `usage:global:${utcDay(now())}`;
      const cur = await readJson(key, { requests: 0 });
      const next = (Number(cur.requests) || 0) + 1;
      if (next > maxRequests) return { ok: false, reason: 'global_requests_ceiling', used: cur.requests || 0 };
      await writeJson(key, { requests: next }, DAY_TTL);
      return { ok: true, used: next };
    },
    /** Per-session sliding minute window + lifetime total. */
    async sessionAllow(sessionId, perMinute, total) {
      const key = `sess:${sessionId}`;
      const t = now();
      const cur = await readJson(key, { total: 0, minuteStart: t, minuteCount: 0 });
      const sameMinute = t - (Number(cur.minuteStart) || 0) < 60000;
      const minuteCount = sameMinute ? (Number(cur.minuteCount) || 0) : 0;
      if ((Number(cur.total) || 0) >= total) return { ok: false, reason: 'session_total' };
      if (minuteCount >= perMinute) return { ok: false, reason: 'session_minute' };
      await writeJson(key, { total: (Number(cur.total) || 0) + 1, minuteStart: sameMinute ? cur.minuteStart : t, minuteCount: minuteCount + 1 }, SESSION_TTL);
      return { ok: true };
    },
    /** Per-client daily cap keyed on a hash of the address (the raw address is never written). */
    async clientAllow(clientHash, maxRequests) {
      if (!clientHash) return { ok: true, skipped: true };
      const key = `ip:${clientHash}:${utcDay(now())}`;
      const cur = await readJson(key, { requests: 0 });
      const next = (Number(cur.requests) || 0) + 1;
      if (next > maxRequests) return { ok: false, reason: 'client_daily' };
      await writeJson(key, { requests: next }, DAY_TTL);
      return { ok: true, used: next };
    },
    async breakerOpen(provider) {
      const b = await readJson(`breaker:${provider}`, { failures: 0, openUntil: 0 });
      return (Number(b.openUntil) || 0) > now();
    },
    async recordFailure(provider, threshold, openMs) {
      const key = `breaker:${provider}`;
      const b = await readJson(key, { failures: 0, openUntil: 0 });
      const failures = (Number(b.failures) || 0) + 1;
      const openUntil = failures >= threshold ? now() + openMs : 0;
      await writeJson(key, { failures: openUntil ? 0 : failures, openUntil }, DAY_TTL);
      return { failures, openUntil };
    },
    async recordSuccess(provider) { await writeJson(`breaker:${provider}`, { failures: 0, openUntil: 0 }, DAY_TTL); },
    /** Owner-facing snapshot (not exposed publicly). */
    async snapshot(providers) {
      const day = utcDay(now());
      const out = { day, global: await readJson(`usage:global:${day}`, { requests: 0 }), providers: {} };
      for (const p of providers) out.providers[p] = { usage: await readJson(`usage:${p}:${day}`, { units: 0, requests: 0 }), breaker: await readJson(`breaker:${p}`, { failures: 0, openUntil: 0 }) };
      return out;
    }
  };
}

/** In-memory KV stand-in for tests and `wrangler pages dev` without a namespace (never used in production). */
export function memoryKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    async get(key) { return store.has(key) ? store.get(key) : null; },
    async put(key, value) { store.set(key, String(value)); },
    async delete(key) { store.delete(key); },
    _dump() { return Object.fromEntries(store); }
  };
}
