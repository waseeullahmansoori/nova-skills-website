/**
 * Phase 05F — Groq adapter (secondary, DISABLED by default). OpenAI-compatible HTTPS API, Bearer key from the
 * Pages secret GROQ_API_KEY. Units are total tokens (Groq limits are expressed in requests/day and tokens/day).
 * Enabling requires AI_EXTERNAL_FALLBACK_ENABLED=true AND the owner's legal confirmation (BC-05F-01): the Groq
 * Services Agreement is 18+ and "not for consumer use".
 */
export const ID = 'groq';
export const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

export function isConfigured(env) { return !!(env && typeof env.GROQ_API_KEY === 'string' && env.GROQ_API_KEY.length > 10); }

export function estimateTokens(text) {
  const s = String(text || '');
  const devanagari = (s.match(/[\u0900-\u097F]/g) || []).length;
  return Math.ceil((s.length - devanagari) / 3.5 + devanagari / 1.5) + 4;
}

export async function run(env, { model, messages, maxTokens, timeoutMs, fetchImpl }) {
  if (!isConfigured(env)) return { ok: false, error: 'not_configured', retryable: false };
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!f) return { ok: false, error: 'no_fetch', retryable: false };
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  const inTokens = messages.reduce((n, m) => n + estimateTokens(m.content), 0);
  try {
    const res = await f(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.2, response_format: { type: 'json_object' } }),
      signal: controller ? controller.signal : undefined
    });
    if (timer) clearTimeout(timer);
    if (res.status === 429) return { ok: false, error: 'rate_limited', retryable: false, retryAfter: res.headers && res.headers.get ? res.headers.get('retry-after') : null };
    if (res.status === 401 || res.status === 403) return { ok: false, error: 'auth_error', retryable: false };
    if (!res.ok) return { ok: false, error: 'provider_error', detail: `http_${res.status}`, retryable: res.status >= 500 };
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message ? String(data.choices[0].message.content || '') : '';
    const u = data && data.usage ? data.usage : {};
    const actualIn = Number.isFinite(Number(u.prompt_tokens)) ? Number(u.prompt_tokens) : inTokens;
    const actualOut = Number.isFinite(Number(u.completion_tokens)) ? Number(u.completion_tokens) : estimateTokens(text);
    if (!text) return { ok: false, error: 'empty_response', retryable: true, usage: { inTokens: actualIn, outTokens: actualOut, units: actualIn + actualOut } };
    return { ok: true, text, usage: { inTokens: actualIn, outTokens: actualOut, units: actualIn + actualOut } };
  } catch (e) {
    if (timer) clearTimeout(timer);
    const aborted = e && (e.name === 'AbortError' || /abort/i.test(String(e.message)));
    return { ok: false, error: aborted ? 'timeout' : 'network_error', detail: String(e && e.message || e).slice(0, 200), retryable: true };
  }
}
