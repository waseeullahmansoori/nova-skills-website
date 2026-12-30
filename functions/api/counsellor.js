/**
 * Cloudflare Pages Function — POST/GET /api/counsellor (Phase 05F).
 * Thin wrapper: all logic lives in lib/ai/*.mjs (unit-tested in Node); canonical facts come from the generated
 * functions/_counsellor_facts.js. Bindings expected on the Pages project: AI (Workers AI), AI_USAGE (KV namespace).
 * With no bindings or AI_COUNSELLOR_ENABLED unset the route answers {status:"local_fallback"} and costs nothing.
 */
import { handleRequest } from '../../lib/ai/handler.mjs';
import { COUNSELLOR_FACTS } from '../_counsellor_facts.js';

export async function onRequest(context) {
  return handleRequest(context.request, context.env, { facts: COUNSELLOR_FACTS });
}
