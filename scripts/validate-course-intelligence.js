#!/usr/bin/env node
'use strict';
/**
 * Validates the Course Intelligence layer (Phase 04A acceptance gate).
 * Run: node scripts/validate-course-intelligence.js            (exit 1 on any failure)
 *      node scripts/validate-course-intelligence.js --report   (also prints the completeness table)
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..');
const read = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const failures = [];
const warnings = [];
const fail = m => failures.push(m);
const warn = m => warnings.push(m);

const canon = read('data/courses.json');
const published = canon.courses.filter(c => !c.status || c.status === 'published');
const taxonomy = read('data/course-taxonomy.json');
const full = read('data/course-intelligence.json');
const indexSrc = fs.readFileSync(path.join(ROOT, 'js', 'advisor-index.js'), 'utf8');
let index;
try { index = JSON.parse(indexSrc.slice(indexSrc.indexOf('{'), indexSrc.lastIndexOf('}') + 1)); } catch (e) { fail(`js/advisor-index.js is not parseable JSON payload: ${e.message}`); }

const EVIDENCE = new Set(taxonomy.evidenceStates);
const codes = key => new Set(Object.keys(taxonomy[key]));
const GOALS = codes('careerGoals'), INTERESTS = codes('interests'), LTYPES = codes('learningTypes'), LEVELS = codes('experienceLevels'), CODING = codes('codingRequirement'), DEVICES = codes('deviceClasses'), AUDIENCES = codes('audiences');
const FORBIDDEN_PUBLIC = /\b(guarantee[ds]?|ISO\s?9001|no[- ]cost EMI|100% placement|#1|ranked|government[- ]recognised|top[- ]rated)\b/i;

/* 1. coverage */
const recIds = full.courses.map(r => r.identity.courseId);
if (new Set(recIds).size !== recIds.length) fail('duplicate course ids in course-intelligence.json');
for (const c of published) if (!recIds.includes(c.id)) fail(`published course ${c.id} has no intelligence record`);
for (const id of recIds) if (!published.some(c => c.id === id)) fail(`intelligence record ${id} is not a published canonical course`);
if (full.totalCourses !== full.courses.length) fail('totalCourses does not match records');
if (full.canonicalDataVersion !== canon.version) fail(`canonicalDataVersion ${full.canonicalDataVersion} != data/courses.json version ${canon.version}`);

/* 2. per-record checks */
const byId = Object.fromEntries(full.courses.map(r => [r.identity.courseId, r]));
const canonById = Object.fromEntries(published.map(c => [c.id, c]));
const CONFIRM_ONLY = ['learningPracticalities.languageOfInstruction', 'learningPracticalities.batchTiming', 'learningPracticalities.weekendAvailability', 'learningPracticalities.confirmedWeeklyHours'];
for (const r of full.courses) {
  const id = r.identity.courseId;
  const c = canonById[id];
  if (!c) continue;
  const cm = r.careerMapping, sr = r.studentReadiness;
  if (!cm.primaryCareerGoals.value.length) fail(`${id}: no primary career goal`);
  for (const g of [...cm.primaryCareerGoals.value, ...cm.secondaryCareerGoals.value]) if (!GOALS.has(g)) fail(`${id}: unknown career goal "${g}"`);
  if (!cm.relevantInterests.value.length) fail(`${id}: no interests`);
  for (const i of cm.relevantInterests.value) if (!INTERESTS.has(i)) fail(`${id}: unknown interest "${i}"`);
  if (!LTYPES.has(cm.learningType.value)) fail(`${id}: unknown learning type "${cm.learningType.value}"`);
  if (!LEVELS.has(sr.beginnerSuitability.value) || sr.beginnerSuitability.value === 'unsure') fail(`${id}: invalid beginnerSuitability "${sr.beginnerSuitability.value}"`);
  if (!CODING.has(sr.codingRequirement.value)) fail(`${id}: invalid codingRequirement "${sr.codingRequirement.value}"`);
  if (!(sr.technicalDifficulty.value >= 1 && sr.technicalDifficulty.value <= 5)) fail(`${id}: technicalDifficulty out of range`);
  for (const a of cm.audiences.value) if (!AUDIENCES.has(a)) fail(`${id}: unknown audience "${a}"`);
  if (!DEVICES.has(r.deviceAndSoftware.minimumDevice.value)) fail(`${id}: unknown device class "${r.deviceAndSoftware.minimumDevice.value}"`);
  if (cm.practicalTasks.value.length < 2) fail(`${id}: fewer than two practical tasks`);
  if (!r.identity.plainExplanation.value || r.identity.plainExplanation.value.length > 240) fail(`${id}: plainExplanation missing or longer than 240 chars`);
  if (/₹|\b\d{4,}\b/.test(r.identity.plainExplanation.value)) fail(`${id}: plainExplanation contains a number that looks like a price`);
  for (const k of ['simpleDisplayName', 'plainExplanation']) if (FORBIDDEN_PUBLIC.test(r.identity[k].value)) fail(`${id}: identity.${k} contains forbidden public wording`);
  if (r.relationships.differenceNote && FORBIDDEN_PUBLIC.test(r.relationships.differenceNote)) fail(`${id}: differenceNote contains forbidden public wording`);
  if ((r.identity.forChildren) !== (c.academyId === 'kids')) fail(`${id}: forChildren flag disagrees with the Kids academy`);
  if (c.academyId === 'kids' && !cm.primaryCareerGoals.value.includes('learn_for_kids')) fail(`${id}: kids course without learn_for_kids goal`);
  if (c.academyId !== 'kids' && cm.primaryCareerGoals.value.includes('learn_for_kids')) fail(`${id}: non-kids course tagged learn_for_kids`);
  // evidence states
  for (const group of ['careerMapping', 'studentReadiness', 'deviceAndSoftware', 'learningPracticalities', 'commercialInformation', 'practicalLearning']) {
    for (const [k, v] of Object.entries(r[group])) {
      if (!v || typeof v !== 'object' || !('evidence' in v)) continue;
      if (!EVIDENCE.has(v.evidence)) fail(`${id}: ${group}.${k} has invalid evidence "${v.evidence}"`);
      const empty = v.value === null || v.value === 'unknown' || (Array.isArray(v.value) && v.value.length === 0);
      if (v.evidence === 'UNKNOWN' && !empty) fail(`${id}: ${group}.${k} is UNKNOWN but carries a value`);
      if (CONFIRM_ONLY.includes(`${group}.${k}`) && v.value !== null) fail(`${id}: ${group}.${k} must stay null until the business confirms it`);
      if (v.evidence === 'EDITORIAL_CLASSIFICATION') {
        const text = JSON.stringify(v.value || '');
        if (FORBIDDEN_PUBLIC.test(text)) fail(`${id}: ${group}.${k} (editorial) contains forbidden public wording: ${text.match(FORBIDDEN_PUBLIC)[0]}`);
      }
    }
  }
  // commercial truth mirrors canonical
  const fee = r.commercialInformation.canonicalListedFee.value;
  if (fee.currentPrice !== c.pricing.currentPrice || fee.regularPrice !== c.pricing.regularPrice || fee.offerActive !== !!c.pricing.offerActive) fail(`${id}: listed fee does not mirror canonical pricing`);
  if (r.commercialInformation.confirmedTotalFee.value !== null) fail(`${id}: confirmedTotalFee must be null (GST pending approval)`);
  if (r.commercialInformation.instalmentAvailability.evidence !== 'REQUIRES_BUSINESS_CONFIRMATION') fail(`${id}: instalment availability must be REQUIRES_BUSINESS_CONFIRMATION`);
  if (JSON.stringify(r.learningPracticalities.deliveryModes.value) !== JSON.stringify(c.delivery.modes)) fail(`${id}: delivery modes drift`);
  // relationships
  for (const [k, ids] of Object.entries(r.relationships.resolved)) {
    const list = k === 'genuinePrerequisites' ? ids.flat() : ids;
    for (const x of list) { if (!byId[x]) fail(`${id}: relationship ${k} -> unknown course ${x}`); if (x === id) fail(`${id}: relationship ${k} points to itself`); }
  }
  for (const x of r.relationships.resolved.lowerCost) if (byId[x] && canonById[x].pricing.currentPrice >= c.pricing.currentPrice && !(r.relationships.explicit.lowerCost || []).includes(x)) fail(`${id}: derived lower-cost alternative ${x} is not cheaper`);
  if (r.identity.forChildren) for (const [k, ids] of Object.entries(r.relationships.resolved)) for (const x of ids.flat()) if (byId[x] && !byId[x].identity.forChildren && k !== 'advanced' && k !== 'nextSteps') fail(`${id}: kids course related (${k}) to adult course ${x}`);
  if (!r.identity.forChildren) for (const [k, ids] of Object.entries(r.relationships.resolved)) for (const x of ids.flat()) if (byId[x] && byId[x].identity.forChildren) fail(`${id}: adult course related (${k}) to kids course ${x}`);
  // governance
  if (!Array.isArray(r.dataGovernance.sourceReference) || !r.dataGovernance.sourceReference.includes('data/courses.json')) fail(`${id}: missing source reference`);
}
// circular mandatory prerequisites
for (const r of full.courses) {
  const walk = (id, trail) => {
    for (const group of byId[id].studentReadiness.mandatoryPrerequisiteCourses.value) for (const p of group) {
      if (trail.includes(p)) { fail(`circular prerequisite ${[...trail, p].join(' -> ')}`); return; }
      if (byId[p]) walk(p, [...trail, p]);
    }
  };
  walk(r.identity.courseId, [r.identity.courseId]);
}

/* 3. per-course detail files */
const detailDir = path.join(ROOT, 'data', 'course-intelligence');
const detailFiles = fs.existsSync(detailDir) ? fs.readdirSync(detailDir).filter(f => f.endsWith('.json')) : [];
for (const id of recIds) if (!detailFiles.includes(`${id}.json`)) fail(`missing detail file data/course-intelligence/${id}.json`);
for (const f of detailFiles) if (!recIds.includes(f.replace(/\.json$/, ''))) fail(`stale detail file ${f}`);

/* 4. compact index */
if (index) {
  if (index.v !== full.algorithmVersion) fail(`index version ${index.v} != ${full.algorithmVersion}`);
  if (index.courses.length !== published.length) fail(`index has ${index.courses.length} courses, expected ${published.length}`);
  for (const e of index.courses) {
    const c = canonById[e.id];
    if (!c) { fail(`index course ${e.id} unknown`); continue; }
    if (e.fee !== c.pricing.currentPrice || e.reg !== c.pricing.regularPrice) fail(`index fee drift for ${e.id}`);
    if (e.n !== c.title) fail(`index title drift for ${e.id}`);
    if (!e.g1.length || !e.int.length) fail(`index ${e.id} lacks goals/interests`);
    for (const list of Object.values(e.rel)) for (const x of list) if (!canonById[x]) fail(`index ${e.id} relationship -> ${x}`);
    if (e.kids !== (c.academyId === 'kids' ? 1 : 0)) fail(`index kids flag for ${e.id}`);
    const editorialText = JSON.stringify([e.s, e.x, e.tasks, e.first, e.diff]);
    if (FORBIDDEN_PUBLIC.test(editorialText)) fail(`index ${e.id} contains forbidden wording in editorial text`);
  }
  const raw = Buffer.byteLength(indexSrc), gz = zlib.gzipSync(indexSrc).length;
  if (raw > 200 * 1024) fail(`index raw size ${raw} B exceeds 200 KB budget`);
  if (gz > 45 * 1024) fail(`index gzip size ${gz} B exceeds 45 KB budget`);
  if (!/^\/\* Generated by scripts\/generate-course-intelligence\.js/.test(indexSrc)) fail('index missing generated header');
  console.log(`index size: ${(raw / 1024).toFixed(1)} KB raw, ${(gz / 1024).toFixed(1)} KB gzip (budget 200 / 45)`);
}

/* 5. completeness report */
if (process.argv.includes('--report')) {
  const rows = Object.entries(full.completenessByField).map(([k, v]) => {
    const n = Object.values(v).reduce((a, b) => a + b, 0);
    const pct = x => `${Math.round((x / n) * 100)}%`;
    return `${k.padEnd(52)} V ${pct(v.VERIFIED).padStart(4)}  D ${pct(v.DERIVED_FROM_CURRICULUM).padStart(4)}  E ${pct(v.EDITORIAL_CLASSIFICATION).padStart(4)}  U ${pct(v.UNKNOWN).padStart(4)}  C ${pct(v.REQUIRES_BUSINESS_CONFIRMATION).padStart(4)}  NA ${pct(v.NOT_APPLICABLE).padStart(4)}`;
  });
  console.log(rows.join('\n'));
}

for (const w of warnings) console.log('⚠ ' + w);
if (failures.length) {
  console.error(`✖ Course intelligence validation failed (${failures.length}):\n  - ` + failures.slice(0, 60).join('\n  - ') + (failures.length > 60 ? `\n  … ${failures.length - 60} more` : ''));
  process.exit(1);
}
console.log(`✅ Course intelligence valid: ${full.courses.length} records, ${detailFiles.length} detail files, index ${index ? index.courses.length : 0} courses, 0 failures`);
