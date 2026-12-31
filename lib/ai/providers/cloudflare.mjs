/**
 * Phase 05F — Cloudflare Workers AI adapter (primary). Uses the native `env.AI` binding: no key, no URL.
 * Costs are Neurons; rates below are the per-million-token figures from developers.cloudflare.com/workers-ai/platform/pricing/
 * (fetched 2026-12-30). Unknown models fall back to the most expensive listed rate so the reservation is never optimistic.
 */
export const ID = 'cloudflare';

export const NEURON_RATES = Object.freeze({
  '@cf/google/gemma-4-26b-a4b-it': { in: 9091, out: 27273 },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { in: 26668, out: 204805 },
  '@cf/meta/llama-3.2-3b-instruct': { in: 4625, out: 30475 },
  '@cf/meta/llama-3.2-1b-instruct': { in: 2457, out: 18252 },
  '@cf/meta/llama-3.1-8b-instruct-fp8-fast': { in: 4119, out: 34868 },
  '@cf/google/gemma-3-12b-it': { in: 31371, out: 50560 },
  '@cf/mistralai/mistral-small-3.1-24b-instruct': { in: 31876, out: 50488 },
  '@cf/qwen/qwen3-30b-a3b-fp8': { in: 4625, out: 30475 },
  '@cf/openai/gpt-oss-20b': { in: 18182, out: 27273 },
  '@cf/openai/gpt-oss-120b': { in: 31818, out: 68182 }
});
const WORST = { in: 31876, out: 204805 };

/** Conservative token estimate (review P1-14): every non-ASCII code unit (Devanagari, Tamil, emoji…) and every digit
 *  counts as one token; remaining ASCII at 3.5 characters per token. Over-estimation is the intended direction. */
export function estimateTokens(text) {
  const s = String(text || '');
  const nonAscii = (s.match(/[^\x00-\x7F]/g) || []).length;
  const digits = (s.match(/[0-9]/g) || []).length;
  const other = s.length - nonAscii - digits;
  return Math.ceil(other / 3.5) + nonAscii + digits + 4;
}

/** Only models with a published rate may be reserved for; an unlisted model is refused by the router (P1-14). */
export function isRatedModel(model) { return Object.hasOwn(NEURON_RATES, String(model || '')); }

export function estimateNeurons(model, inTokens, outTokens) {
  const r = NEURON_RATES[model] || WORST;
  return Math.ceil((inTokens * r.in + outTokens * r.out) / 1e6);
}

export function isConfigured(env) { return !!(env && env.AI && typeof env.AI.run === 'function'); }

/**
 * Run a chat completion. Returns {ok:true, text, usage:{inTokens,outTokens,units}} or {ok:false, error, retryable}.
 * `units` are Neurons computed from the reported token usage when the binding returns it, else from the estimate.
 */
export async function run(env, { model, messages, maxTokens, timeoutMs }) {
  if (!isConfigured(env)) return { ok: false, error: 'not_configured', retryable: false };
  const inTokens = messages.reduce((n, m) => n + estimateTokens(m.content), 0);
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs); });
  try {
    // 05I smoke test 01 (Preview): the configured Gemma 4 model is a REASONING model whose thinking is ON by default
    // (schema: chat_template_kwargs.enable_thinking default true). With a 350-token completion cap and an 8 s timeout the
    // answer never arrived. Thinking is switched off (this is a short JSON explainer, not a reasoning task), the cap is
    // sent under both the current and the deprecated name, and JSON mode is requested because the prompt demands a JSON object.
    const params = { messages, max_tokens: maxTokens, max_completion_tokens: maxTokens, chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_object' } };
    const result = await Promise.race([env.AI.run(model, params), timeout]);
    clearTimeout(timer);
    const choice = result && result.choices && result.choices[0];
    const text = typeof result === 'string' ? result : (result && (result.response || (choice && choice.message && choice.message.content))) || '';
    const usage = result && result.usage ? result.usage : null;
    const actualIn = usage && Number.isFinite(Number(usage.prompt_tokens)) ? Number(usage.prompt_tokens) : inTokens;
    const actualOut = usage && Number.isFinite(Number(usage.completion_tokens)) ? Number(usage.completion_tokens) : estimateTokens(text);
    const reasoningTokens = usage && usage.completion_tokens_details && Number.isFinite(Number(usage.completion_tokens_details.reasoning_tokens)) ? Number(usage.completion_tokens_details.reasoning_tokens) : undefined;
    const finish = choice && choice.finish_reason ? String(choice.finish_reason) : undefined;
    const use = { inTokens: actualIn, outTokens: actualOut, units: estimateNeurons(model, actualIn, actualOut) };
    if (reasoningTokens !== undefined) use.reasoningTokens = reasoningTokens;
    if (finish) use.finishReason = finish;
    if (!text) return { ok: false, error: 'empty_response', detail: 'no content' + (finish ? ' (finish_reason ' + finish + ')' : ''), retryable: true, usage: use };
    return { ok: true, text: String(text), usage: use };
  } catch (e) {
    clearTimeout(timer);
    const msg = String(e && e.message || e);
    // Free-plan daily allowance exhausted or paid-only model → not retryable today; quota handling lives in the router.
    const quota = /quota|limit|exceeded|insufficient|403|neuron/i.test(msg);
    return { ok: false, error: quota ? 'quota_exhausted' : (msg === 'timeout' ? 'timeout' : 'provider_error'), detail: msg.slice(0, 200), retryable: !quota };
  }
}
