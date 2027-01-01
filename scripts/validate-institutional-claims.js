#!/usr/bin/env node
'use strict';
/**
 * validate-institutional-claims.js — credibility gate (Phase 03B).
 *
 * Checks every served HTML page, the course snapshots and the shared runtime scripts against the
 * approved facts in data/institutional-facts.json:
 *   - institution-wide student counts other than the approved figure
 *   - ISO / accreditation / government-approval / ranking / guarantee wording
 *   - "compulsory programme" bundle language
 *   - aggregate ratings (visible or JSON-LD) and review-platform attribution that are not approved
 *   - unpublished claims (Skill India, NSDC) leaking into HTML
 *   - public business facts (phone, e-mail, Udyam number, postal code, entity name) that contradict the record
 *   - JSON-LD foundingDate while the founding date is unconfirmed; sameAs outside the approved profile list
 *   - physical-presence wording on city pages for any city other than the classroom campus
 *
 * Contextual rules: negative disclaimers ("does not guarantee …") are ignored; curated exemptions live
 * in scripts/institutional-claims.allowlist.json and must still match something (stale entries fail).
 * Findings on blog articles are reported for manual review (severity REVIEW) instead of failing,
 * because editorial text legitimately discusses other institutions and standards.
 *
 * Usage:
 *   node scripts/validate-institutional-claims.js [--report out.csv] [--self-test]
 */
const fs = require('fs');
const path = require('path');
const facts = require('../lib/build/institutional-facts');
const { listServedHtmlFiles, toPosix, ROOT } = require('../lib/build/asset-versions');

const PUBLIC = facts.getPublicFacts();
const FULL = facts.getFacts();
const ALLOWLIST_PATH = path.join(__dirname, 'institutional-claims.allowlist.json');
const FIXTURES_PATH = path.join(__dirname, 'fixtures', 'institutional-claims.fixtures.json');
// Phase 06.6: four official campuses (data/institutional-facts.json delivery.campuses); schema addresses and physical-presence wording may name any of them
const CAMPUS_LIST = () => (PUBLIC.delivery.campuses || []).concat([{ addressLocality: PUBLIC.delivery.classroom.city, postalCode: PUBLIC.delivery.classroom.postalCode }]);
const CAMPUS_POSTCODES = { has: (v) => CAMPUS_LIST().some(c => String(c.postalCode) === String(v)) };
const CAMPUS_LOCALITIES = { has: (v) => CAMPUS_LIST().some(c => c.addressLocality === v) };
const CAMPUS_CITY_WORDS = { has: (v) => ['Ulwe', 'Vashi', 'Navi Mumbai', 'Lucknow', 'Siddharth Nagar'].includes(v) };
const RUNTIME_SCRIPTS = ['components.js', 'js/counsellor-dialogue.js', 'js/ai-counsellor.js', 'js/ai-counsellor-launcher.js', 'course-detail.js', 'courses.js', 'academy-detail.js', 'js/career-advisor-ui.js', 'js/career-advisor-engine.js', 'main.js', 'js/locations-city.js'];

const args = process.argv.slice(2);
const reportIdx = args.indexOf('--report');
const REPORT = reportIdx !== -1 ? args[reportIdx + 1] : null;
const SELF_TEST = args.includes('--self-test');

// ---------------------------------------------------------------- helpers
function decode(s) {
  return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&rsquo;/g, '’').replace(/&bull;/g, '•').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–');
}
function extractJsonLd(html) {
  const out = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(html))) { try { out.push(JSON.parse(m[1])); } catch (e) { /* schema validator covers syntax */ } }
  return out;
}
/** Visible text plus meta/alt/title attribute values, with scripts, styles and comments removed. */
function textOf(html) {
  let s = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const attrs = [];
  s = s.replace(/<meta\b[^>]*\bcontent="([^"]*)"[^>]*>/gi, (m, c) => { attrs.push(c); return ' '; });
  s = s.replace(/\b(?:alt|title|aria-label|placeholder)="([^"]*)"/gi, (m, c) => { attrs.push(c); return ' '; });
  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  s = s.replace(/<\/(?:p|div|li|h[1-6]|section|article|td|th|tr|br|figcaption|blockquote|span|a|strong|em|small|button|label|option|dd|dt)>/gi, '\n').replace(/<[^>]+>/g, ' ');
  return decode(s + '\n' + attrs.join('\n')).replace(/[ \t]+/g, ' ');
}
function walk(node, fn, pathStr = '$') {
  if (Array.isArray(node)) node.forEach((n, i) => walk(n, fn, `${pathStr}[${i}]`));
  else if (node && typeof node === 'object') { fn(node, pathStr); for (const k of Object.keys(node)) walk(node[k], fn, `${pathStr}.${k}`); }
}
const NEGATIVE_RE = /\b(?:not|no|never|without|neither|nor|cannot|can't|doesn't|does not|do not|don't|isn't|is not|aren't|are not|rather than|instead of|avoid|misleading|false|fake|beware|warn|claims? of|so-called|unlike|unverified|unsubstantiated|unrealistic|refrain|illegal|promises|quotas|shortcuts|schemes|prohibited)\b/i;
const COURSE_CONTENT_RE = /polic|integration|workflow|template|collection|request|respon|strateg|module|lesson|\blab\b|hands-on|learn|how to|aggregator|courier|marketplace|platform|tool|software|plugin|app\b|badge|swatch|popup|cross-sell|win-back|consent|why it matters|storefront|shopify|checkout|customer|product page/i;
const FORWARD_NEGATIVE_RE = /\b(?:promises?|quotas?|shortcuts?|schemes?|unrealistic|illegal|fake|unverified|unsubstantiated|prohibited|not|never|refrain)\b/i;
function isQuestion(text, idx) { const rest = text.slice(idx, idx + 220); const m = rest.match(/[.!?\n]/); return !!(m && m[0] === '?'); }
function isCourseContent(text, idx, len) { return COURSE_CONTENT_RE.test(text.slice(Math.max(0, idx - 90), idx + len + 90)); }
function isNegated(text, idx) {
  const before = text.slice(Math.max(0, idx - 90), idx);
  const sentenceStart = Math.max(before.lastIndexOf('. '), before.lastIndexOf('\n'), before.lastIndexOf('! '), before.lastIndexOf('? '));
  if (NEGATIVE_RE.test(before.slice(sentenceStart + 1))) return true;
  const after = text.slice(idx, idx + 160); const endM = after.match(/[.!?\n]/); const rest = endM ? after.slice(0, endM.index) : after;
  return FORWARD_NEGATIVE_RE.test(rest);
}
const TECHNICAL_ISO_RE = /PDF\/?X|prepress|print|paper|A-series|A4|ISO Coated|Standard Operating Procedure|\bSOP\b|camera|exposure|shutter|aperture|noise|grain|sensor|film|ISO[- ]8601|date format|LAYISO/i;
const NOT_FOR_HEADING_RE = /\b(?:not|isn't|is not)\s+(?:for|suitable|right)\b|who (?:is|isn't|is not) this (?:not )?for|\bwho should not\b|\bavoid if\b|\bred flags?\b|\bbeware\b|\bwarning signs?\b|\bwe do not\b|\bnever\b/i;
function inNotForContext(text, idx) { return NOT_FOR_HEADING_RE.test(text.slice(Math.max(0, idx - 260), idx)); }
function isTechnicalIso(text, idx, len) { return TECHNICAL_ISO_RE.test(text.slice(Math.max(0, idx - 80), idx + len + 80)); }
function snippet(text, idx, len) { return text.slice(Math.max(0, idx - 60), idx + len + 60).replace(/\s+/g, ' ').trim(); }

// ---------------------------------------------------------------- rules
const approvedCount = PUBLIC.students.trained.value;
const RULES = [];
function rule(id, fn) { RULES.push({ id, fn }); }

rule('student_count', (ctx, add) => {
  const re = /(\d{1,3}(?:,\d{3})+|\d{3,6})\s*\+?\s*(?:ambitious |successful |happy |active )?(students|learners|graduates|alumni)\b(?:\s+(trained|mentored|enrolled|taught|placed))?/gi; let m;
  while ((m = re.exec(ctx.text))) {
    const n = Number(m[1].replace(/,/g, ''));
    if (n === approvedCount) continue;
    if (n < 100) continue; // "3 students per mentor" style copy
    add('student_count', `institution-wide ${m[0].trim()} (approved figure is ${PUBLIC.students.trained.display})`, snippet(ctx.text, m.index, m[0].length));
  }
});
rule('iso', (ctx, add) => {
  const re = /\bISO[ -]?9001(?::\d{4})?\b[^.\n]{0,70}?\b(?:certif|accredit|verified|credential|diploma|institut|standards?|quality)|\b(?:certif|accredit|verified|credential|diploma|institut|standards?)[^.\n]{0,70}?\bISO[ -]?9001(?::\d{4})?\b|\bISO[- ](?:certified|accredited|approved|verified|certification|recogni[sz]ed)\b|\bISO[- ]compliant\b|\bISO\s+(?:certificate|credential|verification|verified)\b/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index) || isTechnicalIso(ctx.text, m.index, m[0].length) || inNotForContext(ctx.text, m.index)) continue; add('iso', `ISO certification wording while status is "${FULL.iso.status}"`, snippet(ctx.text, m.index, m[0].length)); }
});
rule('ranking', (ctx, add) => {
  const re = /\b(?:India'?s|Indias|India’s)\s+(?:#\s?1|No\.?\s?1|number one|best|leading|top|premier|premium|most trusted)\b[^.\n]{0,30}?\b(?:institute|institution|academy|training|education|skill|course|coaching|learning|bootcamp)\b|\b(?:#\s?1|No\.?\s?1)\s+(?:practical skills |training |skill |education )?institute\b|\b(?:premier|premium|leading|most trusted|best)\s+(?:skill(?:s)?|training|education|practical skills)\s+(?:institute|center|centre|academy)\b/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index) || inNotForContext(ctx.text, m.index)) continue; add('ranking', 'unverified ranking / superlative institutional claim', snippet(ctx.text, m.index, m[0].length)); }
});
rule('government_wording', (ctx, add) => {
  const re = /\b(?:government|govt\.?|govt)[- ](?:recogni[sz]ed|approved|certified|accredited|authori[sz]ed)\b|\b(?:recogni[sz]ed|accredited|certified)\s+by\s+(?:the\s+)?government\b|\bMSME\b[^.\n]{0,80}?\b(?:approved courses|accredited|government[- ]certified|government[- ]approved|recogni[sz]ed qualification|government[- ]issued)/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index) || inNotForContext(ctx.text, m.index)) continue; add('government_wording', 'wording implies government approval / recognition of training', snippet(ctx.text, m.index, m[0].length)); }
});
rule('global_recognition', (ctx, add) => {
  const re = /\b(?:recogni[sz]ed|accredited|certified)\s+(?:globally|internationally|worldwide)\b|\b(?:globally|internationally)\s+(?:recogni[sz]ed|accredited|certified)\b|\bindustry[- ]certified\b|\bglobal(?:ly)? accredit\w*/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index) || inNotForContext(ctx.text, m.index)) continue; add('global_recognition', 'unsupported recognition / accreditation claim', snippet(ctx.text, m.index, m[0].length)); }
});
rule('guarantee', (ctx, add) => {
  const re = /\b(?:guaranteed?|assured|assurance of|100%)\s+(?:job|jobs|placement|placements|salary|income|earnings|career success|success rate|employment|hiring|internship)s?\b|\b(?:job|placement|salary|income|employment)\s+(?:guarantee|guaranteed|assured)\b/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index) || inNotForContext(ctx.text, m.index) || isQuestion(ctx.text, m.index)) continue; add('guarantee', 'outcome guarantee', snippet(ctx.text, m.index, m[0].length)); }
});
rule('compulsory_bundle', (ctx, add) => {
  const re = /\b(?:compulsory|mandatory)\s+(?:professional\s+)?(?:programs?|programmes?|courses?|certification tracks?|professional)\b(?!\s+(?:deliverable|module|assignment|project|component|element|requirement|outcome|workflow)s?\b)|\bfour\s+(?:compulsory|mandatory)\s+(?:professional\s+)?(?:programs?|programmes?|courses?|tracks?)\b|\b(?:must|required to|need to)\s+(?:enrol|enroll|purchase|buy)\s+in\s+all\b/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index)) continue; add('compulsory_bundle', 'language implies a bundled enrolment requirement', snippet(ctx.text, m.index, m[0].length)); }
});
rule('aggregate_rating', (ctx, add) => {
  if (PUBLIC.reviews.aggregateRatingPublishable) return;
  const re = /\b([1-5](?:\.\d)?)\s*(?:★|\/\s*5|stars?)\b[^.\n]{0,40}?(?:average|rating|rated)|\baverage rating\b|\brated\s+[1-5](?:\.\d)?\b|\b[1-5]\.\d\s*\(\s*\d{2,}\s*(?:reviews?)?\s*\)/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index)) continue; add('aggregate_rating', 'aggregate rating shown without an approved source', snippet(ctx.text, m.index, m[0].length)); }
  for (const doc of ctx.jsonld) walk(doc, (n, p) => {
    if (n.aggregateRating) add('aggregate_rating', `JSON-LD aggregateRating at ${p}`, JSON.stringify(n.aggregateRating).slice(0, 120));
    if (n['@type'] === 'Review' || (Array.isArray(n.review) && n.review.length)) add('aggregate_rating', `JSON-LD review markup at ${p}`, JSON.stringify(n.review || n).slice(0, 120));
  });
});
rule('platform_attribution', (ctx, add) => {
  if (PUBLIC.reviews.platformAttributionAllowed) return;
  const re = /\b(?:google|trustpilot|justdial|facebook)\s+(?:verified\s+)?reviews?\b|\bverified\s+(?:course\s+)?(?:review|purchase|student review)\b|\bindependently verified\b|\bcertified student review\b/gi; let m;
  while ((m = re.exec(ctx.text))) { const labelled = ctx.text[m.index - 1] === '(' || ctx.text[m.index + m[0].length] === ')' || /google verified|certified student review|verified course review|independently verified|verified purchase|verified student review/i.test(m[0]); if (!labelled && (isNegated(ctx.text, m.index) || inNotForContext(ctx.text, m.index) || isCourseContent(ctx.text, m.index, m[0].length))) continue; if (labelled && /^(?:google|trustpilot|justdial|facebook)\s+reviews?$/i.test(m[0]) && isCourseContent(ctx.text, m.index, m[0].length)) continue; add('platform_attribution', 'review attribution / verification label without evidence', snippet(ctx.text, m.index, m[0].length)); }
});
rule('unpublished_claim', (ctx, add) => {
  const re = /\bSkill India\b[^.\n]{0,60}?\b(?:partner|registered|affiliat|certified|approved)|\b(?:registered|certified)\s+training partner\b|\bNSDC\b/gi; let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index) || inNotForContext(ctx.text, m.index)) continue; add('unpublished_claim', 'claim is not yet publishable (verification pending)', snippet(ctx.text, m.index, m[0].length)); }
});
rule('business_facts', (ctx, add) => {
  const phoneDigits = PUBLIC.contact.phone.replace(/\D/g, '');
  const telRe = /href="tel:([+\d\s-]+)"/gi; let m;
  while ((m = telRe.exec(ctx.html))) { const d = m[1].replace(/\D/g, ''); if (!d.endsWith(phoneDigits.slice(-10))) add('business_facts', `tel: link ${m[1]} differs from approved phone ${PUBLIC.contact.phone}`, m[0]); }
  const mailRe = /href="mailto:([^"?]+)/gi;
  const approvedMails = (PUBLIC.contact.emails || [PUBLIC.contact.email]).map(e => e.toLowerCase());
  while ((m = mailRe.exec(ctx.html))) { if (!approvedMails.includes(m[1].toLowerCase())) add('business_facts', `mailto ${m[1]} is not an approved e-mail address`, m[0]); }
  const udyamRe = /UDYAM-[A-Z]{2}-\d{2}-\d{7}/g;
  while ((m = udyamRe.exec(ctx.text))) { if (m[0] !== PUBLIC.msme.udyamRegistrationNumber) add('business_facts', `Udyam number ${m[0]} differs from the registered number`, m[0]); }
  for (const doc of ctx.jsonld) walk(doc, (n, p) => {
    const t = Array.isArray(n['@type']) ? n['@type'].join(',') : n['@type'];
    if (/Organization|LocalBusiness|EducationalOrganization/.test(String(t || ''))) {
      if (n.name && ![PUBLIC.brand.name, PUBLIC.brand.alternateName, 'Nova Skills Faculty & Industry Mentors'].includes(n.name) && !/^Nova Skills\b/.test(n.name)) add('business_facts', `organisation name "${n.name}" at ${p}`, n.name);
      if (n.legalName && n.legalName !== PUBLIC.brand.legalName) add('business_facts', `legalName "${n.legalName}" at ${p} (registered: ${PUBLIC.brand.legalName})`, n.legalName);
      if (n.foundingDate && !PUBLIC.foundingDatePublishable) add('business_facts', `foundingDate "${n.foundingDate}" at ${p} is unconfirmed (remove until the owner confirms)`, String(n.foundingDate));
      if (n.address && typeof n.address === 'object' && n.address.postalCode && !CAMPUS_POSTCODES.has(String(n.address.postalCode))) add('business_facts', `postal code ${n.address.postalCode} at ${p}`, JSON.stringify(n.address).slice(0, 100));
      if (n.address && typeof n.address === 'object' && n.address.addressLocality && !CAMPUS_LOCALITIES.has(n.address.addressLocality)) add('business_facts', `address locality "${n.address.addressLocality}" at ${p} (only campus: ${PUBLIC.delivery.classroom.city})`, JSON.stringify(n.address).slice(0, 100));
      if (Array.isArray(n.sameAs) && PUBLIC.social.profiles.length) {
        for (const u of n.sameAs) if (!PUBLIC.social.profiles.includes(u) && !/maps\.app\.goo\.gl|share\.google|google\.com\/maps|business\.google/.test(u)) add('business_facts', `sameAs ${u} is not in the approved profile list`, u);
      }
    }
  });
});
rule('physical_presence', (ctx, add) => {
  if (!/^branches\/[^/]+\/index\.html$/.test(ctx.rel) && !ctx.fixtureCity) return;
  const city = ctx.fixtureCity || (ctx.html.match(/data-city-name="([^"]+)"/) || [])[1];
  if (!city || CAMPUS_LOCALITIES.has(city) || CAMPUS_CITY_WORDS.has(city)) return; // campus cities may state a physical presence
  const c = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b(?:campus|centre|center|classroom|classrooms|office|branch office|training center|training centre|institute)\\s+(?:in|at|near)\\s+${c}\\b|\\b${c}\\s+(?:campus|centre|center|branch office|office)\\b|\\bvisit us in ${c}\\b|\\blocal trainers? in ${c}\\b`, 'gi'); let m;
  while ((m = re.exec(ctx.text))) { if (isNegated(ctx.text, m.index) || isQuestion(ctx.text, m.index)) continue; add('physical_presence', `implies a physical presence in ${city}`, snippet(ctx.text, m.index, m[0].length)); }
});

// ---------------------------------------------------------------- runner
function scan(rel, html, opts = {}) {
  const ctx = { rel, html, text: textOf(html), jsonld: extractJsonLd(html), fixtureCity: opts.fixtureCity };
  const findings = [];
  const add = (r, message, evidence) => findings.push({ file: rel, rule: r, message, evidence });
  for (const r of RULES) r.fn(ctx, add);
  return findings;
}

function runSelfTest() {
  const fx = JSON.parse(fs.readFileSync(FIXTURES_PATH, 'utf8'));
  let failed = 0;
  for (const f of fx.positive) {
    const city = (f.html.match(/data-city-name="([^"]+)"/) || [])[1];
    const res = scan(f.file || 'fixture.html', f.html, { fixtureCity: city });
    if (!res.length) { failed++; console.log(`  ❌ positive fixture produced no finding: ${f.name}`); } else console.log(`  ✅ ${f.name} → ${res.map(r => r.rule).join(', ')}`);
  }
  for (const f of fx.negative) {
    const city = (f.html.match(/data-city-name="([^"]+)"/) || [])[1];
    const res = scan(f.file || 'fixture.html', f.html, { fixtureCity: city });
    if (res.length) { failed++; console.log(`  ❌ negative fixture flagged: ${f.name} → ${res.map(r => `${r.rule}: ${r.evidence}`).join(' | ')}`); } else console.log(`  ✅ ${f.name} (clean)`);
  }
  console.log(failed ? `❌ ${failed} fixture(s) failed` : `✅ ${fx.positive.length + fx.negative.length} fixtures behave as expected`);
  return failed === 0;
}

function main() {
  if (SELF_TEST) { process.exit(runSelfTest() ? 0 : 1); }
  const allow = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8')).entries || [];
  const used = new Set();
  const files = listServedHtmlFiles().map(f => toPosix(path.relative(ROOT, f)));
  for (const s of RUNTIME_SCRIPTS) if (fs.existsSync(path.join(ROOT, s))) files.push(s);
  const findings = [];
  for (const rel of files) {
    const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const html = rel.endsWith('.js') ? raw.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ') : raw;
    for (const f of scan(rel, html)) {
      const hit = allow.find(a => a.file === f.file && a.rule === f.rule && (!a.contains || f.evidence.includes(a.contains)));
      if (hit) { used.add(hit); continue; }
      f.severity = /^blog\//.test(rel) ? 'REVIEW' : 'FAIL';
      findings.push(f);
    }
  }
  const stale = allow.filter(a => !used.has(a));
  const fails = findings.filter(f => f.severity === 'FAIL');
  const reviews = findings.filter(f => f.severity === 'REVIEW');
  const byRule = {}; for (const f of findings) byRule[f.rule] = (byRule[f.rule] || 0) + 1;
  console.log(`Institutional claims: scanned ${files.length} file(s); ${fails.length} failure(s), ${reviews.length} item(s) for manual review.`);
  for (const f of findings) console.log(`  [${f.severity}] ${f.file} · ${f.rule}: ${f.message}\n         ${f.evidence}`);
  if (Object.keys(byRule).length) console.log('By rule: ' + Object.entries(byRule).map(([k, v]) => `${k}=${v}`).join(', '));
  if (stale.length) console.log(`❌ ${stale.length} stale allowlist entr${stale.length === 1 ? 'y' : 'ies'}: ${stale.map(a => `${a.file} (${a.rule})`).join('; ')}`);
  if (REPORT) {
    const rows = [['severity', 'file', 'rule', 'message', 'evidence']].concat(findings.map(f => [f.severity, f.file, f.rule, f.message, f.evidence]));
    fs.writeFileSync(REPORT, '\ufeff' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n') + '\n', 'utf8');
    console.log(`Report written: ${REPORT}`);
  }
  if (fails.length || stale.length) { console.log('❌ INSTITUTIONAL CLAIMS VALIDATION FAILED'); process.exit(1); }
  console.log('✅ INSTITUTIONAL CLAIMS VALIDATION PASSED');
}
main();
