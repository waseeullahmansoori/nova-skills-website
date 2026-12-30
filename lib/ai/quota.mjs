/**
 * Phase 05F/05G — shared usage controls on a KV namespace (binding `AI_USAGE`), designed for the Workers KV Free plan.
 *
 * Free-plan facts this design is built around (developers.cloudflare.com/kv/platform/limits/, read 2026-12-30):
 *   1,000 writes/day across the account, 100,000 reads/day, at most 1 write per second to the SAME key (else 429),
 *   eventual consistency (a write can take up to ~60 s to be visible at other locations), minimum TTL 60 s.
 * KV therefore gives neither atomic counters nor a precise global cap. What it can give cheaply is a conservative
 * shared budget: every admitted request costs exactly THREE writes (session key, client key, one daily record), a
 * rejected request costs NONE, and the daily record itself tracks how many writes the counsellor has spent so the
 * KV write budget is enforced like any other ceiling. Provider cost is reserved at the WORST CASE and never
 * reconciled downwards (one write fewer, and never optimistic). If a write fails (429 on the shared key, outage)
 * the request is answered locally: usage enforcement unavailable → no external inference (brief 05G §07).
 *
 * Keys (UTC day; Cloudflare allowances reset at 00:00 UTC):
 *   day:<YYYY-MM-DD>   {requests, kvWrites, units:{<provider>:n}, providerRequests:{<provider>:n},
 *                       breaker:{<provider>:{failures, openUntil}}}      ONE shared record, written once per admitted request
 *   sess:<sessionId>   {total, minuteStart, minuteCount}                  per-session limits (TTL 24 h)
 *   ip:<hash>:<day>    {requests}                                         per-client daily cap (hash only, never the address)
 */
export const WRITES_PER_ADMITTED_REQUEST = 3;   // sess + ip + day
export const WRITES_PER_FAILURE = 1;            // breaker update in the day record
const DAY_TTL = 60 * 60 * 36;
const SESSION_TTL = 60 * 60 * 24;

export function utcDay(now) { return new Date(now).toISOString().slice(0, 10); }

export function createUsageStore(kv, options = {}) {
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function') return null;
  const now = options.now || (() => Date.now());

  async function readJson(key, fallback) {
    const raw = await kv.get(key); // a failing read throws → caller answers locally
    if (!raw) return fallback;
    try { const v = JSON.parse(raw); return v && typeof v === 'object' ? v : fallback; } catch (e) { return fallback; }
  }
  async function writeJson(key, value, ttl) { await kv.put(key, JSON.stringify(value), ttl ? { expirationTtl: ttl } : undefined); }
  const dayKey = () => `day:${utcDay(now())}`;
  const emptyDay = () => ({ requests: 0, kvWrites: 0, units: {}, providerRequests: {}, breaker: {} });
  const n = v => Number(v) || 0;

  return {
    /**
     * Admit one external request for `provider`, or refuse it. Reads first (3 reads), decides, and only then writes
     * (3 writes) — a refusal never writes. Returns {ok:true, day} or {ok:false, reason, code}.
     *   limits: {perMinute, total, clientDaily, globalRequests, kvWriteBudget, providerUnits, providerRequests, breakerNow}
     */
    async admit({ sessionId, clientHash, provider, worstUnits, limits }) {
      let day, sess, client;
      try {
        day = await readJson(dayKey(), emptyDay());
        sess = await readJson(`sess:${sessionId}`, null);
        client = clientHash ? await readJson(`ip:${clientHash}:${utcDay(now())}`, { requests: 0 }) : null;
      } catch (e) { return { ok: false, reason: 'usage_store_error', code: 'read_failed' }; }

      const t = now();
      // shared ceilings first: they are the ones that must never write when refusing
      if (n(day.requests) + 1 > limits.globalRequests) return { ok: false, reason: 'quota_exhausted', code: 'global_requests_ceiling' };
      if (n(day.kvWrites) + WRITES_PER_ADMITTED_REQUEST + WRITES_PER_FAILURE > limits.kvWriteBudget) return { ok: false, reason: 'quota_exhausted', code: 'kv_write_budget' };
      const b = (day.breaker || {})[provider];
      if (b && n(b.openUntil) > t) return { ok: false, reason: 'provider_unavailable', code: 'breaker_open' };
      const units = n((day.units || {})[provider]) + n(worstUnits);
      if (limits.providerUnits !== undefined && units > limits.providerUnits) return { ok: false, reason: 'quota_exhausted', code: 'provider_units_ceiling' };
      const preq = n((day.providerRequests || {})[provider]) + 1;
      if (limits.providerRequests !== undefined && preq > limits.providerRequests) return { ok: false, reason: 'quota_exhausted', code: 'provider_requests_ceiling' };
      // per-session and per-client
      const s = sess || { total: 0, minuteStart: t, minuteCount: 0 };
      const sameMinute = t - n(s.minuteStart) < 60000;
      const minuteCount = sameMinute ? n(s.minuteCount) : 0;
      if (n(s.total) >= limits.total) return { ok: false, reason: 'session_limit', code: 'session_total' };
      if (minuteCount >= limits.perMinute) return { ok: false, reason: 'session_limit', code: 'session_minute' };
      if (client && n(client.requests) + 1 > limits.clientDaily) return { ok: false, reason: 'session_limit', code: 'client_daily' };

      // admitted: three writes, the shared record last so it only ever counts requests that will reach the provider
      const nextDay = Object.assign({}, day, { requests: n(day.requests) + 1, kvWrites: n(day.kvWrites) + WRITES_PER_ADMITTED_REQUEST, units: Object.assign({}, day.units, { [provider]: units }), providerRequests: Object.assign({}, day.providerRequests, { [provider]: preq }) });
      try {
        await writeJson(`sess:${sessionId}`, { total: n(s.total) + 1, minuteStart: sameMinute ? s.minuteStart : t, minuteCount: minuteCount + 1 }, SESSION_TTL);
        if (client) await writeJson(`ip:${clientHash}:${utcDay(now())}`, { requests: n(client.requests) + 1 }, DAY_TTL);
        await writeJson(dayKey(), nextDay, DAY_TTL);
      } catch (e) { return { ok: false, reason: 'usage_store_error', code: /429|too many/i.test(String(e && e.message)) ? 'write_rate_limited' : 'write_failed' }; }
      return { ok: true, day: nextDay, reserved: n(worstUnits) };
    },

    /** Reserve worst-case units for an additional provider inside an already admitted request (1 read, 1 write). */
    async reserveMore(provider, worstUnits, limits) {
      try {
        const day = await readJson(dayKey(), emptyDay());
        const units = n((day.units || {})[provider]) + n(worstUnits); const preq = n((day.providerRequests || {})[provider]) + 1;
        const b = (day.breaker || {})[provider]; if (b && n(b.openUntil) > now()) return { ok: false, code: 'breaker_open' };
        if (limits.providerUnits !== undefined && units > limits.providerUnits) return { ok: false, code: 'provider_units_ceiling' };
        if (limits.providerRequests !== undefined && preq > limits.providerRequests) return { ok: false, code: 'provider_requests_ceiling' };
        if (n(day.kvWrites) + 1 > limits.kvWriteBudget) return { ok: false, code: 'kv_write_budget' };
        await writeJson(dayKey(), Object.assign({}, day, { kvWrites: n(day.kvWrites) + 1, units: Object.assign({}, day.units, { [provider]: units }), providerRequests: Object.assign({}, day.providerRequests, { [provider]: preq }) }), DAY_TTL);
        return { ok: true };
      } catch (e) { return { ok: false, code: 'usage_store_error' }; }
    },

    /** Circuit breaker, kept inside the day record (1 read + 1 write, failures only). */
    async recordFailure(provider, threshold, openMs) {
      try {
        const day = await readJson(dayKey(), emptyDay());
        const b = (day.breaker || {})[provider] || { failures: 0, openUntil: 0 };
        const failures = n(b.failures) + 1; const openUntil = failures >= threshold ? now() + openMs : 0;
        await writeJson(dayKey(), Object.assign({}, day, { kvWrites: n(day.kvWrites) + WRITES_PER_FAILURE, breaker: Object.assign({}, day.breaker, { [provider]: { failures: openUntil ? 0 : failures, openUntil } }) }), DAY_TTL);
        return { failures, openUntil };
      } catch (e) { return { failures: 0, openUntil: 0, error: true }; }
    },
    /** A success only writes when there were failures to clear (keeps the hot key quiet). `dayHint` is the record
     *  returned by admit(), so the common case costs no KV operation at all. */
    async recordSuccess(provider, dayHint) {
      try {
        const day = dayHint || await readJson(dayKey(), emptyDay());
        const b = (day.breaker || {})[provider];
        if (!b || (!n(b.failures) && !n(b.openUntil))) return false;
        await writeJson(dayKey(), Object.assign({}, day, { kvWrites: n(day.kvWrites) + 1, breaker: Object.assign({}, day.breaker, { [provider]: { failures: 0, openUntil: 0 } }) }), DAY_TTL);
        return true;
      } catch (e) { return false; }
    },
    /** Owner-facing snapshot of today's record (never exposed publicly; 1 read). */
    async snapshot() { try { return Object.assign({ day: utcDay(now()) }, await readJson(dayKey(), emptyDay())); } catch (e) { return null; } }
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
