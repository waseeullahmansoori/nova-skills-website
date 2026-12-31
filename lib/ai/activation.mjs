/**
 * Phase 05I — fail-closed activation boundary for external inference.
 * Every condition must hold for every request; any failure answers locally with a reason and performs no provider call.
 *   1. AI_ACTIVATION_HOSTS: exact hostnames allowed to run inference. REQUIRED when AI_COUNSELLOR_ENABLED. Production
 *      hostnames and the project alias are refused even if listed (owner decision 06: production is never enabled here).
 *   2. AI_ACTIVATION_EXPIRES: ISO-8601 UTC instant. REQUIRED. Past → off. More than MAX_WINDOW_MS ahead → off, so a
 *      forgotten variable cannot leave an old deployment live. Old deployments switch themselves off at expiry.
 *   3. AI_ACTIVATION_BRANCH (optional): when the runtime exposes CF_PAGES_BRANCH they must match. When the runtime does
 *      not expose it the check is reported as unobserved and the host rule stands alone (documented limitation).
 *   4. Kill switch: KV key `ctl:kill` in AI_USAGE — any value turns inference off for every deployment that shares the
 *      namespace, without a redeploy. A failing KV read is treated as killed (fail closed).
 * Nothing here returns a configured value to the browser: the status endpoint gets booleans and the expiry instant only.
 */
export const KILL_KEY = 'ctl:kill';
export const MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// never activatable, whatever the dashboard says
export const PRODUCTION_HOSTS = Object.freeze(['novaskills.in', 'www.novaskills.in', 'nova-skills-website.pages.dev']);
// a dotted hostname, or an explicit `localhost` / IPv4 literal for `wrangler pages dev` (never implicit)
const HOST_RE = /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)$/i;

export function parseHosts(raw) {
  if (typeof raw !== 'string') return [];
  return raw.split(',').map(s => s.trim().toLowerCase()).filter(h => h && HOST_RE.test(h));
}

export function parseExpiry(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const t = Date.parse(raw.trim());
  return Number.isFinite(t) ? t : null;
}

function off(reason, partial) { return Object.assign({ active: false, reason }, partial); }

/**
 * @param {object} args { env, hostname, now, kv }  kv: the AI_USAGE binding (may be null)
 * @returns {Promise<{active:boolean, reason:string|null, hostAllowed:boolean, expiresAt:string|null, expired:boolean,
 *           branchObserved:boolean, branchMatch:boolean|null, killSwitch:boolean}>}
 */
export async function evaluateActivation({ env, hostname, now, kv }) {
  const t = typeof now === 'function' ? now() : (typeof now === 'number' ? now : Date.now());
  const host = String(hostname || '').toLowerCase();
  const hosts = parseHosts(env && env.AI_ACTIVATION_HOSTS);
  const expiresMs = parseExpiry(env && env.AI_ACTIVATION_EXPIRES);
  const expiresAt = expiresMs ? new Date(expiresMs).toISOString() : null;
  const base = { hostAllowed: false, expiresAt, expired: expiresMs ? t >= expiresMs : true, branchObserved: false, branchMatch: null, killSwitch: false };

  if (!hosts.length) return off('activation_hosts_missing', base);
  if (!host || PRODUCTION_HOSTS.includes(host) || !hosts.includes(host)) return off('activation_host_refused', base);
  base.hostAllowed = true;
  if (!expiresMs) return off('activation_expiry_missing', base);
  if (t >= expiresMs) return off('activation_expired', base);
  if (expiresMs - t > MAX_WINDOW_MS) return off('activation_window_too_long', base);

  const pinned = env && typeof env.AI_ACTIVATION_BRANCH === 'string' ? env.AI_ACTIVATION_BRANCH.trim() : '';
  const observed = env && typeof env.CF_PAGES_BRANCH === 'string' && env.CF_PAGES_BRANCH ? env.CF_PAGES_BRANCH : null;
  base.branchObserved = !!observed;
  if (pinned && observed) { base.branchMatch = observed === pinned; if (!base.branchMatch) return off('activation_branch_mismatch', base); }

  if (!kv || typeof kv.get !== 'function') return off('activation_no_store', base);
  try {
    const k = await kv.get(KILL_KEY);
    if (k !== null && k !== undefined && k !== '') { base.killSwitch = true; return off('activation_killed', base); }
  } catch (e) { base.killSwitch = true; return off('activation_store_error', base); }

  return Object.assign({ active: true, reason: null }, base);
}

/** Secret-free runtime facts for the status endpoint (booleans only). */
export function runtimeFacts(env) {
  return {
    cfPagesBranchVisible: !!(env && typeof env.CF_PAGES_BRANCH === 'string' && env.CF_PAGES_BRANCH),
    cfPagesCommitVisible: !!(env && typeof env.CF_PAGES_COMMIT_SHA === 'string' && env.CF_PAGES_COMMIT_SHA),
    commitShort: env && typeof env.CF_PAGES_COMMIT_SHA === 'string' && /^[0-9a-f]{7,40}$/i.test(env.CF_PAGES_COMMIT_SHA) ? env.CF_PAGES_COMMIT_SHA.slice(0, 8) : null
  };
}
