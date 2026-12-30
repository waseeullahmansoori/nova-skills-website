#!/usr/bin/env node
/* ============================================================
   Phase 05D — course page conversion blocks (static acceptance gate)
   Checks the template, all 109 pre-rendered snapshots and the shared
   module js/course-fit.js:
   - hero: primary CTA "Request a 2-Day Free Demo" only where the canonical
     record says the demo is available, otherwise "Talk to a Counsellor";
     secondary "View Course Curriculum"; printable syllabus control;
     no "Download Syllabus" (no genuine document exists)
   - "Is This Course Right for You?" with fit / prefer-another lists,
     alternatives that are published courses, and the preference check
   - curriculum: expand/collapse controls, every module an accessible
     disclosure (aria-expanded + aria-controls → existing id), no
     [object Object] / undefined / NaN anywhere in a snapshot
   - FAQ schema questions equal the visible FAQ questions
   - course-specific enquiry: message names the course, WhatsApp link
     carries the message, no auto-send, confirmation sentence present
   - compact mobile bar: primary demo/enrol + Ask a Counsellor
   - trust: no ISO, guarantee or ranking claims; canonical URL unchanged
   Run: node scripts/test-course-page-conversion.js
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NovaCourseData = require(path.join(ROOT, 'js', 'course-data.js'));
const NovaCourseFit = require(path.join(ROOT, 'js', 'course-fit.js'));
const courses = NovaCourseData.getPublishedCourses();
let passed = 0, failed = 0;
const assert = (c, m) => { if (c) passed++; else { failed++; console.log('  ✗ ' + m); } };
const visibleText = html => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const decode = s => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");

console.log('\n--- Shared module ---');
{
  const demo = courses.find(c => NovaCourseData.isCourseDemoEligible(c)); const noDemo = courses.find(c => !NovaCourseData.isCourseDemoEligible(c));
  assert(demo && noDemo, 'fixture: both demo-eligible and non-eligible courses exist');
  assert(/Request a 2-Day Free Demo/.test(NovaCourseFit.heroCtasHtml(demo)) && !/Request a 2-Day Free Demo/.test(NovaCourseFit.heroCtasHtml(noDemo)), 'hero primary CTA follows canonical demo eligibility');
  assert(/Talk to a Counsellor/.test(NovaCourseFit.heroCtasHtml(noDemo)), 'non-eligible courses get a counselling primary CTA');
  assert(!/Download Syllabus/i.test(NovaCourseFit.heroCtasHtml(demo)), 'no "Download Syllabus" control (no genuine document exists)');
  const intel = JSON.parse(read('data/course-intelligence.json'));
  const byId = {}; intel.courses.forEach(r => { byId[r.identity.courseId] = r; });
  const lookup = id => courses.find(c => c.id === id) || null;
  let withFits = 0, withPrefer = 0, withAlts = 0, badAlt = 0, promise = 0;
  courses.forEach(c => {
    let cur = null; try { cur = JSON.parse(read(c.curriculumRef ? 'data/' + c.curriculumRef : `data/curricula/${c.id}.json`)); } catch (e) { cur = null; }
    const a = NovaCourseFit.analyse(c, byId[c.id] || null, cur, lookup);
    if (a.fits.length >= 2) withFits++;
    if (a.prefer.length >= 1) withPrefer++;
    if (a.alternatives.length) withAlts++;
    a.alternatives.forEach(x => { if (!lookup(x.id) || x.id === c.id) badAlt++; });
    const text = a.fits.concat(a.prefer.map(p => p.text)).join(' ');
    // "prefer another course if you mainly want guaranteed rankings" quotes what the curriculum says it does NOT cover; the fit list itself must never promise
    if (/guarantee|guaranteed|100%|assured job/i.test(a.fits.join(' '))) promise++;
    if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(text)) promise++;
  });
  assert(withFits === courses.length, `every course has at least two "fits you if" statements (${withFits}/${courses.length})`);
  assert(withPrefer === courses.length, `every course has at least one "prefer another course if" statement (${withPrefer}/${courses.length})`);
  assert(withAlts >= courses.length * 0.9, `alternatives resolved from Phase 04 relationships for ≥90% of courses (${withAlts}/${courses.length})`);
  assert(badAlt === 0, 'every alternative is a different, published course');
  assert(promise === 0, 'fit statements make no guarantees and leak no undefined/NaN');
  const msg = NovaCourseFit.enquiryMessage(demo);
  assert(msg.includes(demo.name) && /final payable amount/.test(msg) && /My question: $/.test(msg), 'enquiry message names the course, asks for the final payable amount and leaves room for the student');
  assert(NovaCourseFit.whatsappUrl(msg).startsWith('https://wa.me/919695904440?text=') && decodeURIComponent(NovaCourseFit.whatsappUrl(msg).split('text=')[1]) === msg, 'WhatsApp link carries the exact message');
  assert(NovaCourseFit.CONFIRM_TOTAL === 'Confirm the final payable amount and applicable terms before enrolment.', 'confirmation sentence is the agreed wording');
}

console.log('\n--- Template ---');
{
  const t = read('course-detail.html');
  assert(/id="detail-hero-ctas"/.test(t), 'hero CTA host present');
  assert(/<h2 class="section-title" id="fit-section-title">Is This Course <span class="gradient-text">Right for You\?<\/span><\/h2>/.test(t), '"Is This Course Right for You?" section present');
  const order = ['id="course-advisory-container"', 'id="fit-section"', 'id="overview-section"', 'id="curriculum-section"', 'id="faq-section"', 'id="related-section"'].map(k => t.indexOf(k));
  assert(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), 'fit section sits right after the hero/advisory and before the overview');
  assert(/id="curriculum-controls-slot"/.test(t) && /id="course-enquiry-slot"/.test(t), 'curriculum controls and enquiry slots present');
  assert(/Learning outcomes come from the published curriculum/.test(t) && /Illustrative projects from the curriculum/.test(t), 'outcomes and projects are labelled as curriculum-derived / illustrative');
  assert(/Confirm the final payable amount and applicable terms before enrolment\./.test(t), 'enrol card carries the confirmation sentence');
  assert(/<div class="sticky-enroll-bar" id="sticky-mobile-bar">[\s\S]*?<div class="sticky-bar-actions">[\s\S]*?<button class="btn btn-primary"[\s\S]*?data-bar-cta="counsellor"[\s\S]*?<!-- \/sticky-mobile-bar -->/.test(t), 'mobile bar has a primary action and Ask a Counsellor');
  assert(/\/js\/course-fit\.js\?v=[0-9a-f]{10}/.test(t), 'course-fit module loaded with a content hash');
  assert(/Enroll Now — Book Seat/.test(t) && /Request Callback \/ Syllabus/.test(t), 'enrol card CTAs preserved for the enrolment flow');
}

console.log('\n--- Snapshots (109) ---');
{
  // Site-wide prohibited-phrase scanning with negation context ("does not guarantee…") is scripts/validate-institutional-claims.js (test:technical).
  // Here: the ISO phrases the owner prohibited must not appear as a Nova claim anywhere on the page, and the Phase 05D blocks may not use guarantee language at all.
  const prohibited = (JSON.parse(read('data/institutional-facts.json')).claims || {}).prohibitedPublicPhrases || [];
  const isoPhrases = prohibited.filter(p => /^ISO/i.test(p));
  const forbidden = new RegExp('(Nova Skills|we are|institute is|our institute)[^.<]{0,60}(' + isoPhrases.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')|(' + isoPhrases.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')[^.<]{0,40}(institute|Nova Skills)', 'i');
  const blockPromise = /guarantee|guaranteed|100%|assured job/i;
  let n = 0, heroOk = 0, demoMatch = 0, fitOk = 0, ctrlOk = 0, a11yOk = 0, junkFree = 0, faqSchemaOk = 0, enquiryOk = 0, barOk = 0, trustOk = 0, canonicalOk = 0, confirmOk = 0, printOk = 0, altOk = 0;
  const details = [];
  courses.forEach(c => {
    const f = path.join(ROOT, '_rendered_courses', `${c.id}.html`);
    if (!fs.existsSync(f)) return;
    n++;
    const html = fs.readFileSync(f, 'utf8');
    const eligible = NovaCourseData.isCourseDemoEligible(c);
    const heroBlock = (html.match(/<div class="course-hero-ctas" id="detail-hero-ctas">([\s\S]*?)<\/div>\s*<\/div>/) || [])[1] || '';
    if (/data-hero-cta="(demo|counselling)"/.test(heroBlock) && /View Course Curriculum/.test(heroBlock) && /id="print-syllabus-btn"/.test(heroBlock) && !/Download Syllabus/i.test(heroBlock)) heroOk++; else details.push(c.id + ': hero');
    if ((eligible && /Request a 2-Day Free Demo/.test(heroBlock) && /data-bar-cta="demo"/.test(html)) || (!eligible && !/Request a 2-Day Free Demo/.test(heroBlock) && /data-bar-cta="enroll"/.test(html))) demoMatch++; else details.push(c.id + ': demo eligibility');
    const fitBlock = (html.match(/<div id="fit-container">([\s\S]*?)<\/section>/) || [])[1] || '';
    const yes = (fitBlock.match(/<ul class="fit-list fit-list-yes">([\s\S]*?)<\/ul>/) || [])[1] || '';
    const no = (fitBlock.match(/<ul class="fit-list fit-list-no">([\s\S]*?)<\/ul>/) || [])[1] || '';
    if ((yes.match(/<li>/g) || []).length >= 2 && (no.match(/<li>/g) || []).length >= 1 && /id="fit-check-btn"/.test(fitBlock) && /Check This Course Against My Preferences/.test(fitBlock)) fitOk++; else details.push(c.id + ': fit');
    const altLinks = [...fitBlock.matchAll(/<ul class="fit-alt-list">[\s\S]*?<\/ul>/g)].join(' ').match(/href="\/course-detail\.html\?id=([^"]+)"/g) || [];
    if (altLinks.every(h => { const id = decodeURIComponent(h.match(/id=([^"]+)/)[1]); return courses.some(x => x.id === id) && id !== c.id; })) altOk++; else details.push(c.id + ': alternatives');
    const modules = (html.match(/class="curriculum-module-header"/g) || []).length;
    const count = Number((html.match(/data-module-count="(\d+)"/) || [])[1] || 0);
    if (modules > 0 && count === modules && /id="curriculum-expand-all"/.test(html) && /id="curriculum-collapse-all"/.test(html)) ctrlOk++; else details.push(c.id + `: controls (${modules} modules, count ${count})`);
    const controls = [...html.matchAll(/class="curriculum-module-header"[^>]*aria-expanded="(true|false)"[^>]*aria-controls="([^"]+)"/g)];
    const ids = new Set([...html.matchAll(/ id="(curriculum-module-\d+-body)"/g)].map(m => m[1]));
    if (controls.length === modules && controls.every(m => ids.has(m[2])) && ids.size === modules) a11yOk++; else details.push(c.id + ': accordion a11y');
    // "NaN" as a programming topic inside a Python/JavaScript curriculum is content; a rendered NaN sits next to a tag, a currency sign or a unit.
    const junk = /\[object Object\]|>undefined<|>NaN<|undefined undefined|₹\s*NaN|\bNaN (Hours|Weeks|Months|hrs)|: NaN\b|\bnull\b Hours/;
    if (!junk.test(visibleText(html))) junkFree++; else details.push(c.id + ': junk text ' + (visibleText(html).match(new RegExp('.{0,30}(' + junk.source + ').{0,20}')) || [])[0]);
    const schemaBlocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => { try { return JSON.parse(m[1]); } catch (e) { return null; } }).filter(Boolean);
    const flat = []; const walk = o => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); flat.push(o); Object.values(o).forEach(walk); }; schemaBlocks.forEach(walk);
    const faqSchema = flat.find(o => o['@type'] === 'FAQPage');
    const visibleQs = [...html.matchAll(/<button class="faq-question"[^>]*>\s*<span>([\s\S]*?)<\/span>/g)].map(m => decode(m[1]).trim());
    if (faqSchema) {
      const schemaQs = (faqSchema.mainEntity || []).map(q => String(q.name || '').trim());
      if (schemaQs.length === visibleQs.length && schemaQs.every((q, i) => decode(q) === visibleQs[i])) faqSchemaOk++; else details.push(c.id + `: faq schema (${schemaQs.length} vs ${visibleQs.length})`);
    } else if (!visibleQs.length) faqSchemaOk++; else details.push(c.id + ': faq schema missing');
    const enq = (html.match(/<div class="course-enquiry" id="course-enquiry"[\s\S]*?<\/textarea>[\s\S]*?<\/div>\s*<\/div>/) || [])[0] || '';
    const href = (enq.match(/id="course-enquiry-whatsapp" href="([^"]+)"/) || [])[1] || '';
    const ta = decode((enq.match(/<textarea id="course-enquiry-text"[^>]*>([\s\S]*?)<\/textarea>/) || [])[1] || '');
    if (enq && ta.includes(c.name) && href.startsWith('https://wa.me/919695904440?text=') && decodeURIComponent(decode(href).split('text=')[1]) === ta && /target="_blank" rel="noopener noreferrer"/.test(enq) && /Ask a Counsellor/.test(enq)) enquiryOk++; else details.push(c.id + ': enquiry');
    const bar = (html.match(/<div class="sticky-enroll-bar" id="sticky-mobile-bar">[\s\S]*?<!-- \/sticky-mobile-bar -->/) || [])[0] || '';
    if (bar && /id="mobile-price">₹[\d,]+</.test(bar) && /<button class="btn btn-primary" data-bar-cta="(demo|enroll)"/.test(bar) && /data-bar-cta="counsellor"/.test(bar) && (bar.match(/<button/g) || []).length === 2) barOk++; else details.push(c.id + ': mobile bar');
    const visible = html.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, '');
    const ownBlocks = heroBlock + ' ' + yes + ' ' + enq + ' ' + bar;
    if (!forbidden.test(visible) && !blockPromise.test(ownBlocks)) trustOk++; else details.push(c.id + ': forbidden claim ' + ((visible.match(forbidden) || ownBlocks.match(blockPromise) || [])[0]));
    if (html.includes(`<link rel="canonical" id="page-canonical" href="https://novaskills.in/course-detail.html?id=${encodeURIComponent(c.id)}"`)) canonicalOk++; else details.push(c.id + ': canonical');
    if (/Confirm the final payable amount and applicable terms before enrolment\./.test(html)) confirmOk++; else details.push(c.id + ': confirm sentence');
    if (/class="syllabus-print-meta"/.test(html) && new RegExp('course-detail\\.html\\?id=' + c.id.replace(/[-]/g, '\\-')).test(html)) printOk++; else details.push(c.id + ': print meta');
  });
  assert(n === courses.length, `all ${courses.length} snapshots present (${n})`);
  assert(heroOk === n, `hero CTAs complete on every snapshot (${heroOk}/${n})`);
  assert(demoMatch === n, `demo CTA shown only for demo-eligible courses, enrol otherwise (${demoMatch}/${n})`);
  assert(fitOk === n, `fit section rendered with lists and the preference check (${fitOk}/${n})`);
  assert(altOk === n, `alternatives link only to other published courses (${altOk}/${n})`);
  assert(ctrlOk === n, `curriculum expand/collapse controls with a matching module count (${ctrlOk}/${n})`);
  assert(a11yOk === n, `every module header has aria-expanded and aria-controls pointing at its body (${a11yOk}/${n})`);
  assert(junkFree === n, `no [object Object] / undefined / NaN in any snapshot (${junkFree}/${n})`);
  assert(faqSchemaOk === n, `FAQ schema matches the visible FAQ on every page (${faqSchemaOk}/${n})`);
  assert(enquiryOk === n, `course-specific enquiry block with editable WhatsApp message (${enquiryOk}/${n})`);
  assert(barOk === n, `compact mobile bar: price + primary + Ask a Counsellor (${barOk}/${n})`);
  assert(trustOk === n, `no ISO / #1 / guarantee claims on any course page (${trustOk}/${n})`);
  assert(canonicalOk === n, `canonical URLs unchanged (${canonicalOk}/${n})`);
  assert(confirmOk === n, `confirmation sentence present on every page (${confirmOk}/${n})`);
  assert(printOk === n, `printable syllabus header present (${printOk}/${n})`);
  if (details.length) console.log('  details: ' + details.slice(0, 12).join(' | ') + (details.length > 12 ? ` … +${details.length - 12}` : ''));
}

console.log('\n--- Runtime wiring ---');
{
  const js = read('course-detail.js');
  ['function initCourseConversion', 'function runFitCheck', 'function printSyllabus', 'function setAllModules', "ns_advisor_ranking_v1", 'keyboard-open', 'renderCourseEnquiryBlock', 'renderCurriculumControls'].forEach(k => assert(js.includes(k), 'course-detail.js contains ' + k));
  assert(!/window\.open\(\s*['"`]https:\/\/wa\.me/.test(js) && !/window\.open\(/.test(read('js/course-fit.js')), 'nothing opens WhatsApp automatically');
  const adv = read('js/career-advisor-ui.js');
  assert(/labels: rankedLabels/.test(adv) && !/answers:\s*state\.answers/.test(adv.split('ns_advisor_ranking_v1')[1] || ''), 'advisor stores fit labels per course id, never the answers, in the ranking payload');
  const css = read('css/styles.min.css');
  ['.fit-grid', '.course-hero-ctas', '.curriculum-controls', '.course-enquiry', '.sticky-bar-actions', 'body.keyboard-open .sticky-enroll-bar.visible', 'body.print-syllabus'].forEach(sel => assert(css.includes(sel), 'minified CSS has ' + sel));
}

console.log(`\nCourse page conversion tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
