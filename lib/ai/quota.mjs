/**
 * Phase 05F/05G — shared usage controls on a KV namespace (binding `AI_USAGE`), designed for the Workers KV Free plan.
 *
 * Free-plan facts this design is built around (developers.cloudflare.com/kv/platform/limits/, read 2026-12-30):
 *   1,000 writes/day across the account, 100,000 reads/day, at most 1 write per second to the SAME key (else 429),
 *   eventual consistency (a write can take up to ~60 s to be visible at other locations), minimum TTL 60 s.
 *
 * What KV can and cannot give (brief 05G §07): it gives neither atomic counters nor a precise global cap. Concurrent
 * admissions at different locations can each read the same stale record, so every ceiling below is BEST-EFFORT and
 * can be exceeded by the number of requests admitted inside the consistency window. The per-client and per-session
 * caps bound that burst; the Workers Free plan's hard stop (errors, never invoices) is the final backstop, which is
 * why "account on Workers Free" is an activation gate (05G 10). A firm cap would need a Durable Object (05G 04 §4).
 *
 * Economy: an admitted request costs exactly THREE writes (day record, session key, client key — in that order, so
 * the shared record is written before anything else and a failure after it only ever over-counts), a refusal costs
 * NONE, and the day record tracks how many writes the counsellor has spent so the KV write budget is enforced like
 * any other ceiling. Provider cost is reserved at the WORST CASE and never reconciled downwards. The circuit breaker
 * lives in its own key so that a fast provider failure never writes the day record twice within one second, and a
 * success never rewrites the shared record from a stale copy. If a read or write fails (429, outage, corrupt value)
 * the request is answered locally: usage enforcement unavailable → no external inference.
 *
 * Keys (UTC day, computed ONCE per admission so a request that straddles midnight never copies yesterday's totals):
 *   day:<YYYY-MM-DD>   {date, requests, kvWrites, units:{<provider>:n}, providerRequests:{<provider>:n}}   TTL 36 h
 *   sess:<sessionId>   {total, minuteStart, minuteCount}                                                  TTL 24 h
 *   ip:<hash>:<day>    {requests}                                                                         TTL 36 h
 *   brk:<provider>     {failures, openUntil}                       written on failure, and once to clear   TTL 1 h
 */
export const WRITES_PER_ADMITTED_REQUEST = 3;   // day + sess + ip
export const WRITES_PER_FAILURE = 1;            // breaker key; not counted in the day record, covered by the admission margin
const DAY_TTL = 60 * 60 * 36;
const SESSION_TTL = 60 * 60 * 24;
const BREAKER_TTL = 60 * 60;

export function utcDay(now) { return new Date(now).toISOString().slice(0, 10); }

export function createUsageStore(kv, options = {}) {
  if (!kv || typeof kv.get !== 'function' || typeof kv.put !== 'function') return null;
  const now = options.now || (() => Date.now());
  const memBreaker = {}; // isolate-local mirror of brk:<provider>, so a breaker that could not be written still holds in this isolate

  async function readJson(key, fallback) {
    const raw = await kv.get(key); // a failing read throws → caller answers locally
    if (!raw) return fallback;
    try { const v = JSON.parse(raw); if (v && typeof v === 'object') return v; } catch (e) { /* fall through */ }
    throw new Error('corrupt_record:' + key); // a non-empty, unreadable record must not reset the counters (fail closed)
  }
  async function writeJson(key, value, ttl) { await kv.put(key, JSON.stringify(value), ttl ? { expirationTtl: ttl } : undefined); }
  const emptyDay = date => ({ date, requests: 0, kvWrites: 0, units: {}, providerRequests: {} });
  const n = v => Number(v) || 0;
  const writeCode = e => (/429|too many/i.test(String(e && e.message)) ? 'write_rate_limited' : 'write_failed');
  const readCode = e => (/corrupt_record/.test(String(e && e.message)) ? 'corrupt_record' : 'read_failed');
  function breakerOpen(provider, b, t) { return (b && n(b.openUntil) > t) || n(memBreaker[provider]) > t; }

  return {
    /**
     * Admit one external request for `provider`, or refuse it. Reads first (4 reads), decides, and only then writes
     * (3 writes) — a refusal never writes. Returns {ok:true, date, day, breaker} or {ok:false, reason, code}.
     *   limits: {perMinute, total, clientDaily, globalRequests, kvWriteBudget, providerUnits, providerRequests}
     */
    async admit({ sessionId, clientHash, provider, worstUnits, limits }) {
      const t = now(); const date = utcDay(t);
      let day, brk, sess, client;
      try {
        // 05J.09: the four records are independent, so they are read in parallel (one KV round trip instead of four);
        // every decision below still happens before any write and before the provider is called
        [day, brk, sess, client] = await Promise.all([
          readJson(`day:${date}`, emptyDay(date)),
          readJson(`brk:${provider}`, null),
          readJson(`sess:${sessionId}`, null),
          clientHash ? readJson(`ip:${clientHash}:${date}`, { requests: 0 }) : Promise.resolve(null)
        ]);
        if (day.date && day.date !== date) day = emptyDay(date); // never trust a record written for another day
      } catch (e) { return { ok: false, reason: 'usage_store_error', code: readCode(e) }; }

      // shared ceilings first: they are the ones that must never write when refusing
      if (n(day.requests) + 1 > limits.globalRequests) return { ok: false, reason: 'quota_exhausted', code: 'global_requests_ceiling' };
      if (n(day.kvWrites) + WRITES_PER_ADMITTED_REQUEST + WRITES_PER_FAILURE > limits.kvWriteBudget) return { ok: false, reason: 'quota_exhausted', code: 'kv_write_budget' };
      if (breakerOpen(provider, brk, t)) return { ok: false, reason: 'provider_unavailable', code: 'breaker_open' };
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

      // admitted: three writes, the shared record FIRST — if it cannot be written nothing else is, and a later failure
      // leaves the shared record over-counted (the safe direction) while the request is still answered locally
      const nextDay = { date, requests: n(day.requests) + 1, kvWrites: n(day.kvWrites) + WRITES_PER_ADMITTED_REQUEST, units: Object.assign({}, day.units, { [provider]: units }), providerRequests: Object.assign({}, day.providerRequests, { [provider]: preq }) };
      try {
        await writeJson(`day:${date}`, nextDay, DAY_TTL);
      } catch (e) { return { ok: false, reason: 'usage_store_error', code: writeCode(e), writes: 0 }; }
      try {
        await writeJson(`sess:${sessionId}`, { total: n(s.total) + 1, minuteStart: sameMinute ? s.minuteStart : t, minuteCount: minuteCount + 1 }, SESSION_TTL);
        if (client) await writeJson(`ip:${clientHash}:${date}`, { requests: n(client.requests) + 1 }, DAY_TTL);
      } catch (e) { return { ok: false, reason: 'usage_store_error', code: writeCode(e), writes: 1 }; }
      return { ok: true, date, day: nextDay, breaker: brk, reserved: n(worstUnits) };
    },

    /** Reserve worst-case units for an additional provider inside an already admitted request (2 reads, 1 write). */
    async reserveMore(provider, worstUnits, limits) {
      const t = now(); const date = utcDay(t);
      try {
        const day = await readJson(`day:${date}`, emptyDay(date));
        const brk = await readJson(`brk:${provider}`, null);
        if (breakerOpen(provider, brk, t)) return { ok: false, code: 'breaker_open' };
        const units = n((day.units || {})[provider]) + n(worstUnits); const preq = n((day.providerRequests || {})[provider]) + 1;
        if (limits.providerUnits !== undefined && units > limits.providerUnits) return { ok: false, code: 'provider_units_ceiling' };
        if (limits.providerRequests !== undefined && preq > limits.providerRequests) return { ok: false, code: 'provider_requests_ceiling' };
        if (n(day.kvWrites) + 1 + WRITES_PER_FAILURE > limits.kvWriteBudget) return { ok: false, code: 'kv_write_budget' };
        await writeJson(`day:${date}`, Object.assign({}, day, { date, kvWrites: n(day.kvWrites) + 1, units: Object.assign({}, day.units, { [provider]: units }), providerRequests: Object.assign({}, day.providerRequests, { [provider]: preq }) }), DAY_TTL);
        return { ok: true, breaker: brk };
      } catch (e) { return { ok: false, code: 'usage_store_error' }; }
    },

    /** Circuit breaker in its own key (1 read + 1 write, failures only). Never touches the day record. */
    async recordFailure(provider, threshold, openMs) {
      const t = now();
      let failures = 1, openUntil = 0;
      try {
        const b = (await readJson(`brk:${provider}`, null)) || { failures: 0, openUntil: 0 };
        failures = n(b.failures) + 1; openUntil = failures >= threshold ? t + openMs : 0;
        if (openUntil) memBreaker[provider] = openUntil;
        await writeJson(`brk:${provider}`, { failures: openUntil ? 0 : failures, openUntil }, BREAKER_TTL);
        return { failures, openUntil };
      } catch (e) {
        // the write (or read) failed: hold the breaker in this isolate at least, so repeated fast failures stop here
        if (threshold <= 1) memBreaker[provider] = t + openMs;
        return { failures, openUntil: n(memBreaker[provider]), error: true };
      }
    },
    /** A success writes only when the breaker seen at admission had something to clear (keeps KV quiet); it re-reads
     *  the breaker key first and never writes the shared day record. */
    async recordSuccess(provider, breakerHint) {
      delete memBreaker[provider];
      if (!breakerHint || (!n(breakerHint.failures) && !n(breakerHint.openUntil))) return false;
      try {
        const b = await readJson(`brk:${provider}`, null);
        if (!b || (!n(b.failures) && !n(b.openUntil))) return false;
        await writeJson(`brk:${provider}`, { failures: 0, openUntil: 0 }, BREAKER_TTL);
        return true;
      } catch (e) { return false; }
    },
    /** Owner-facing snapshot of today's record (never exposed publicly; 1 read). */
    async snapshot() { const date = utcDay(now()); try { return Object.assign({ day: date }, await readJson(`day:${date}`, emptyDay(date))); } catch (e) { return null; } }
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
