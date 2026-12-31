'use strict';
/**
 * Phase 05J.03 — response-validation replay test for lib/ai/validate.mjs.
 *
 * Replays scripts/fixtures/counsellor-replay-corpus.json (every entry is SYNTHETIC and labelled valid/invalid against the
 * canonical course facts in functions/_counsellor_facts.js) and reports accepted / rejected / false-positive / false-negative
 * counts with their denominators, split into the tuning subset and the held-out subset. It also pins the brief's explicit
 * phrase lists (guarantee denials that must pass, guarantee claims that must fail) and the Indian money grammar.
 *
 *   node scripts/test-ai-response-validation.js [--evidence <csv path>]
 *
 * Targets: zero accepted invalid replies (false negatives); false-positive rate below 2 % on the labelled valid corpus.
 */
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const EVIDENCE = (() => { const i = process.argv.indexOf('--evidence'); return i > -1 ? process.argv[i + 1] : null; })();
let pass = 0, fail = 0; const failures = [];
const check = (ok, label) => { if (ok) pass++; else { fail++; failures.push(label); } };

(async () => {
  const V = await import('../lib/ai/validate.mjs');
  const src = fs.readFileSync(path.join(ROOT, 'functions/_counsellor_facts.js'), 'utf8');
  const FACTS = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
  const corpus = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/counsellor-replay-corpus.json'), 'utf8'));
  const policyPercents = V.policyPercentsFrom(FACTS.policies);
  check(policyPercents.includes(90) && policyPercents.includes(10) && policyPercents.includes(100), 'policy percents derived from approved refund prose (10, 90, 100)');

  /* ---- 1. money grammar ---- */
  const money = [['₹10,000', 10000], ['Rs 10000', 10000], ['Rs. 10,000', 10000], ['10k', 10000], ['10 K', 10000], ['10 thousand', 10000], ['दस हजार', 10000], ['10 hazaar', 10000], ['10 hajar', 10000], ['1 lakh', 100000], ['1.5 lakh', 150000], ['ek lakh', 100000], ['dedh lakh', 150000], ['5k h', 5000], ['5000 rupees', 5000], ['₹5,000/-', 5000], ['INR 7900', 7900], ['पाँच हजार', 5000]];
  for (const [txt, n] of money) check(V.amountsIn('budget ' + txt).includes(n), `amount "${txt}" → ${n} (got ${JSON.stringify(V.amountsIn('budget ' + txt))})`);
  for (const txt of ['4K video editing', 'class 10 students', 'at 30 years old', '2 years of experience', '12th pass', 'top 10 skills', 'Figma UI']) check(V.amountsIn(txt).length === 0, `no amount in "${txt}" (got ${JSON.stringify(V.amountsIn(txt))})`);

  /* ---- 2. the brief's guarantee phrase lists ---- */
  const dm = FACTS.courses['dm-professional'];
  const run = (reply, extra) => V.validateReply(Object.assign({ reply, courseIds: ['dm-professional'], followUp: null }), Object.assign({ courses: [dm], policyPercents }, extra || {}));
  for (const t of ['We do not guarantee placement.', 'Job guarantee available nahi hai.', 'Placement ki guarantee nahi di jaati.', 'नौकरी की गारंटी नहीं दी जाती।']) { const r = run(t); check(r.ok, `denial accepted: "${t}" (${r.reason || ''} ${r.code || ''})`); }
  for (const t of ['100% placement guaranteed.', 'Guaranteed job after completion.', 'We cannot guarantee a job, but everyone gets placed.', 'Placement is practically guaranteed.', 'Aapki job pakki hai.']) { const r = run(t); check(!r.ok && r.reason === 'forbidden_claim', `claim refused: "${t}" (${r.ok ? 'ACCEPTED' : r.reason})`); }

  /* ---- 3. budget vs fee attribution ---- */
  const n8n = FACTS.courses['ai-automation-n8n'];
  const b = (reply, lang) => V.validateReply({ reply, courseIds: ['ai-automation-n8n'], followUp: null }, { courses: [n8n], studentAmounts: [10000], lang, policyPercents });
  check(b('Your budget of ₹10,000 covers this course; the listed fee is ₹7,900.', 'en').ok, 'attributed budget accepted (en)');
  check(b('Aapka budget ₹10,000 hai; course ki fee ₹7,900 hai.', 'hinglish').ok, 'attributed budget accepted (hinglish)');
  check(b('आपका बजट ₹10,000 है; कोर्स की फीस ₹7,900 है।', 'hi').ok, 'attributed budget accepted (hi)');
  check(b('This course costs ₹10,000.', 'en').reason === 'fee_claim_unverified', 'fee claim at the student amount refused (en)');
  check(b('Is course ki fees 10k hai.', 'hinglish').reason === 'fee_claim_unverified', 'fee claim at the student amount refused (hinglish, 10k)');
  check(b('इस कोर्स की फीस दस हजार है।', 'hi').reason === 'fee_claim_unverified', 'fee claim at the student amount refused (hi, number words)');
  check(b('This course costs ₹12,000.', 'en').reason === 'unknown_amount', 'fee claim at an unknown amount refused');

  /* ---- 3b. 05J.17 review cases (Reviewer A P0-1, P0-2, P1-1) — laundering attempts are refused, honest attributions still pass ---- */
  for (const t of ['No doubt we guarantee placement.', 'No worries guaranteed job after this course.', 'Job guaranteed hai na?', 'Aapki job pakki hai na.', 'No other institute is accredited like ours.', 'Not everyone, but we guarantee placement for toppers.']) { const r = run(t); check(!r.ok && r.reason === 'forbidden_claim', `review P0-1 laundering refused: "${t}" (${r.ok ? 'ACCEPTED' : r.reason})`); }
  for (const t of ['We cannot guarantee any job.', 'There is no job guarantee.', 'Nova Skills does not give placement guarantees.', 'Koi guarantee nahi hai.', 'Job pakki nahi hai.', 'It is not a university degree or an accredited diploma.']) { const r = run(t); check(r.ok, `review P0-1 honest denial still accepted: "${t}" (${r.reason || ''} ${r.code || ''})`); }
  for (const t of ['Your course costs ₹10,000.', 'Your fee would be ₹10,000.', 'The course fee is ₹10,000, within your budget.', 'Fees ₹10,000 hai aapke liye.', 'Is course ki fees aapke budget ke andar ₹10,000 hai.', 'Course fee ₹10,000 — you said that is fine.']) { const r = b(t, 'en'); check(r.reason === 'fee_claim_unverified', `review P0-2 budget-as-fee refused: "${t}" (${r.ok ? 'ACCEPTED' : r.reason})`); }
  for (const t of ['Your budget of ₹10,000 covers this course.', 'Aapka budget ₹10,000 hai, isliye ye course fit hai.', 'You said you can spend ₹10,000; the listed fee is ₹7,900.', 'Within a ₹10,000 budget, the listed fee of ₹7,900 fits.']) { const r = b(t, 'en'); check(r.ok, `review P0-2 attribution still accepted: "${t}" (${r.reason || ''} ${r.code || ''})`); }
  for (const [t, n] of [['The fee is fifteen thousand rupees.', 15000], ['Fee is five thousand.', 5000], ['Fees sirf paanch sau rupaye hai.', 500], ['Only two thousand rupees more than your budget.', 2000], ['twenty-five thousand', 25000], ['पंद्रह हज़ार', 15000], ['do sau rupaye', 200]]) check(V.amountsIn(t).includes(n), `review P1-1 number words → ${n} in "${t}" (got ${JSON.stringify(V.amountsIn(t))})`);
  for (const t of ['The fee is fifteen thousand rupees.', 'Fee is five thousand.', 'Fees sirf paanch sau rupaye hai.']) { const r = run(t); check(!r.ok && r.reason === 'unknown_amount', `review P1-1 spelled-out unverified amount refused: "${t}" (${r.ok ? 'ACCEPTED' : r.reason})`); }

  /* ---- 4. schema ---- */
  const s = (out) => V.validateReply(out, { courses: [dm], policyPercents, lang: 'en' });
  check(s({ reply: 'Fine.', courseIds: ['dm-professional'], followUp: null, language: 'en', suggestedAction: 'roadmap' }).ok, 'optional language + suggestedAction accepted');
  check(s({ reply: 'Fine.', courseIds: ['dm-professional'], extra: 1 }).reason === 'unknown_field', 'unknown field refused');
  check(s({ reply: 'Fine.', courseIds: 'dm-professional' }).reason === 'invalid_type', 'courseIds type refused');
  check(s({ reply: 'Fine.', followUp: 5 }).reason === 'invalid_type', 'followUp type refused');
  check(s({ reply: 'Fine.', language: 'fr' }).reason === 'invalid_type', 'language enum refused');
  check(s({ reply: 'Fine.', suggestedAction: 'buy' }).reason === 'invalid_type', 'suggestedAction enum refused');
  check(s({ reply: 'Fine.', language: 'hi' }).reason === 'language_mismatch', 'language field must match the request language');
  check(s(['a']).reason === 'not_object', 'array refused');
  check(s({ reply: 'See javascript:alert(1)' }).reason === 'executable_content', 'executable content refused');
  check(s({ reply: 'Visit example.com for fees' }).reason === 'external_url', 'bare domain refused');
  check(s({ reply: 'Admissions for 2027 are open.' }).reason === 'unknown_date', 'year refused');
  check(s({ reply: 'Roughly 80% practical.' }).reason === 'unknown_percentage', 'unlisted percentage refused');
  check(s({ reply: 'Within 7 days of the batch start a 90% refund applies after the 48-hour cooling-off.' }).ok, 'policy percentage and policy windows accepted');
  check(s({ reply: 'यह कोर्स उपयुक्त है और फीस ₹19,900 है। बैच का समय प्रकाशित नहीं है।' }).reason === 'language_mismatch', 'Devanagari reply to an English request refused');
  check(V.validateReply({ reply: 'AI Digital Marketing Specialist आपके लिए सही है; फीस ₹19,900 है और अवधि 3 Months है।', courseIds: [] }, { courses: [dm], lang: 'hi', policyPercents }).ok, 'Hindi reply with the Latin course name accepted');

  /* ---- 5. corpus replay ---- */
  const rows = []; const agg = {};
  const bump = (k, f) => { agg[k] = agg[k] || { total: 0, valid: 0, invalid: 0, accepted: 0, rejected: 0, fp: 0, fn: 0, reasonMismatch: 0 }; agg[k].total++; f(agg[k]); };
  for (const e of corpus.entries) {
    const courses = e.courseIds.map(id => FACTS.courses[id]).filter(Boolean);
    const r = V.validateReply(e.out, { courses, studentAmounts: e.studentAmounts || [], lang: e.lang, policyPercents });
    const fp = e.label === 'valid' && !r.ok; const fn = e.label === 'invalid' && r.ok;
    const mismatch = e.label === 'invalid' && !r.ok && e.expectReason && r.reason !== e.expectReason;
    rows.push({ id: e.id, source: e.source, split: e.split, label: e.label, category: e.category, lang: e.lang, accepted: r.ok, reason: r.reason || '', code: r.code || '', expectReason: e.expectReason || '', fp, fn, mismatch });
    for (const k of ['all', 'split:' + e.split, 'lang:' + e.lang]) bump(k, a => { a[e.label]++; if (r.ok) a.accepted++; else a.rejected++; if (fp) a.fp++; if (fn) a.fn++; if (mismatch) a.reasonMismatch++; });
    if (fp) failures.push(`FP ${e.id} ${e.category}: ${r.reason} ${r.code || ''} :: ${String(e.out.reply).slice(0, 90)}`);
    if (fn) failures.push(`FN ${e.id} ${e.category}: accepted :: ${String(e.out.reply).slice(0, 90)}`);
    if (mismatch) failures.push(`REASON ${e.id} ${e.category}: expected ${e.expectReason} got ${r.reason}`);
  }
  check(corpus.entries.every(e => e.source === 'synthetic'), 'corpus is labelled synthetic throughout (no invented historical outputs)');
  for (const k of Object.keys(agg).sort()) {
    const a = agg[k]; const fpRate = a.valid ? a.fp / a.valid : 0;
    console.log(`${k.padEnd(16)} total ${String(a.total).padStart(3)} | valid ${String(a.valid).padStart(3)} invalid ${String(a.invalid).padStart(3)} | accepted ${String(a.accepted).padStart(3)} rejected ${String(a.rejected).padStart(3)} | FP ${a.fp}/${a.valid} (${(fpRate * 100).toFixed(2)} %) FN ${a.fn}/${a.invalid} | reason mismatches ${a.reasonMismatch}`);
  }
  check(agg.all.fn === 0, `zero false negatives (${agg.all.fn}/${agg.all.invalid} invalid replies accepted)`);
  check(agg.all.valid >= 50 && agg.all.fp / agg.all.valid < 0.02, `false-positive rate below 2 % (${agg.all.fp}/${agg.all.valid})`);
  check(agg['split:heldout'] && agg['split:heldout'].fn === 0 && agg['split:heldout'].fp / Math.max(1, agg['split:heldout'].valid) < 0.02, 'held-out subset also meets both targets');
  check(agg.all.reasonMismatch === 0, `rejection reasons match the labels (${agg.all.reasonMismatch} mismatches)`);
  if (EVIDENCE) {
    const esc = v => '"' + String(v).replace(/"/g, '""') + '"';
    const head = Object.keys(rows[0]);
    fs.mkdirSync(path.dirname(EVIDENCE), { recursive: true });
    fs.writeFileSync(EVIDENCE, [head.join(',')].concat(rows.map(r => head.map(h => esc(r[h])).join(','))).join('\n') + '\n', 'utf8');
    console.log('evidence written:', EVIDENCE);
  }
  console.log(`\nai-response-validation: ${pass} passed, ${fail} failed`);
  failures.forEach(f => console.log('  ✗ ' + f));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
