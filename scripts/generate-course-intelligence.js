#!/usr/bin/env node
'use strict';
/**
 * Course Intelligence generator (Phase 04A).
 *
 * Builds the decision-support data layer used by the Nova Skills Career Advisor from the
 * canonical sources, without copying commercial truth into hand-maintained files:
 *   data/courses.json               canonical facts (fees, duration, delivery, eligibility, tools)
 *   data/curricula/<id>.json        curriculum evidence (prerequisites, projects, outcomes, careers)
 *   data/course-taxonomy.json       controlled vocabularies (goals, interests, levels, devices)
 *   data/course-editorial/*.json    reviewed editorial classifications (one file per academy)
 *   data/placement-support.json     placement tiers, data/tools-and-services.json tool access models,
 *   data/financing-options.json     payment-plan policy, data/institutional-facts.json delivery facts
 *
 * Outputs (deterministic, no timestamps):
 *   data/course-intelligence.json            full records with field-level evidence states
 *   data/course-intelligence/<id>.json       per-course detail loaded on demand by the result page
 *   js/advisor-index.js                      compact index loaded when the advisor opens
 *
 * Every derived value carries an evidence state from the taxonomy:
 *   VERIFIED | DERIVED_FROM_CURRICULUM | EDITORIAL_CLASSIFICATION | UNKNOWN |
 *   REQUIRES_BUSINESS_CONFIRMATION | NOT_APPLICABLE
 * Unknown facts stay unknown: nothing here invents a language, schedule, device or price.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const read = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const FACTS = require('../lib/build/institutional-facts').getPublicFacts();

const SCHEMA_VERSION = '1.0.0';
const ALGORITHM_VERSION = '2026.12.30-a';
const E = {
  VERIFIED: 'VERIFIED', DERIVED: 'DERIVED_FROM_CURRICULUM', EDITORIAL: 'EDITORIAL_CLASSIFICATION',
  UNKNOWN: 'UNKNOWN', CONFIRM: 'REQUIRES_BUSINESS_CONFIRMATION', NA: 'NOT_APPLICABLE'
};

/* ---------- load ---------- */
const canon = read('data/courses.json');
const courses = canon.courses.slice().sort((a, b) => a.courseNumber - b.courseNumber);
const academies = Object.fromEntries(read('data/academies.json').academies.map(a => [a.id, a]));
const taxonomy = read('data/course-taxonomy.json');
const placement = read('data/placement-support.json');
const toolsRegistry = read('data/tools-and-services.json');
const financing = read('data/financing-options.json');

const editorialDir = path.join(ROOT, 'data', 'course-editorial');
const editorial = {};
const editorialMeta = {};
for (const f of fs.readdirSync(editorialDir).filter(f => f.endsWith('.json')).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(editorialDir, f), 'utf8'));
  for (const [id, entry] of Object.entries(j.courses || {})) {
    if (editorial[id]) throw new Error(`Editorial entry for ${id} appears in more than one file (${f})`);
    editorial[id] = entry;
    editorialMeta[id] = { file: `data/course-editorial/${f}`, reviewedOn: j.reviewedOn || null, academyId: j.academyId };
  }
}
const curricula = {};
for (const c of courses) {
  const p = path.join(ROOT, 'data', 'curricula', `${c.id}.json`);
  curricula[c.id] = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}
const placementTier = {};
for (const [key, tier] of Object.entries(placement.tiers)) for (const id of tier.courseIds || []) placementTier[id] = { key, level: tier.placementLevel };

/* ---------- helpers ---------- */
const t = v => (v == null ? '' : Array.isArray(v) ? v.filter(Boolean).join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/\s+/g, ' ').trim();
const uniq = arr => Array.from(new Set(arr.filter(Boolean)));
const splitList = s => t(s).split(/,|;|\band\b(?=\s+[A-Z])/).map(x => x.trim()).filter(x => x && x.length < 90);
const field = (value, evidence, source, note) => {
  const o = { value: value === undefined ? null : value, evidence };
  if (source) o.source = source;
  if (note) o.note = note;
  return o;
};
const idExists = id => courses.some(c => c.id === id);

const COMPUTER_TOOL_RE = /photoshop|illustrator|indesign|premiere|after effects|davinci|audition|media encoder|3ds max|blender|cinema 4d|unreal|rhino|matrixgold|coreldraw|v-ray|twinmotion|autocad|substance|tallyprime|visual studio code|vs code|thonny|power bi|power query|power pivot|microsoft excel|microsoft word|microsoft powerpoint|postgresql|dbeaver|pgadmin|node\.js|git\b|terminal|docker|webflow designer|figma dev mode|unity|localwp|screaming frog/i;
const SMARTPHONE_RE = /smartphone|android|ios\b|mobile phone/i;
const DESKTOP_REQUIRED_RE = /desktop required|requires? a desktop|desktop or laptop computer \(desktop required/i;

function classifyHardware(text) {
  const s = t(text);
  if (!s) return null;
  if (SMARTPHONE_RE.test(s) && /\bor\b/i.test(s)) return 'smartphone_ok';
  if (/rtx|vram|dedicated nvidia|workstation|64 ?gb|32 ?gb/i.test(s)) return 'workstation';
  if (/16 ?gb|dedicated (gpu|graphics)|graphics card|core i5|ryzen 5|apple silicon|m1\/m2|6-core/i.test(s)) return 'performance_computer';
  if (/8 ?gb/i.test(s)) return 'standard_computer';
  if (/4 ?gb|chromebook|tablet|any (modern )?(laptop|computer)|standard (laptop|desktop|pc)|modern (laptop|desktop)|desktop or laptop|laptop or desktop|desktop, laptop/i.test(s)) return 'basic_computer';
  if (/laptop|desktop|pc\b|computer/i.test(s)) return 'basic_computer';
  return null;
}

function deriveDevice(c, cur, pre) {
  const rawSys = (c.eligibility && c.eligibility.systemRequirements) || {};
  const sys = Object.keys(rawSys).some(k => /^\d+$/.test(k)) ? { hardware: Object.values(rawSys).map(t).join(', ') } : rawSys;
  const curSys = (pre && pre.system_requirements) || {};
  const hardwareText = t(strs(sys.hardware).join(', ') || strs(curSys.hardware).join(', ') || [sys.processor, sys.memory_ram || sys.ram, sys.graphics_gpu || sys.gpu, sys.storage].filter(Boolean).join(', '));
  const software = t(strs(sys.software_accounts || sys.accounts || curSys.software_accounts || curSys.software_and_subscriptions).join('; '));
  const notFor = t(strs(normAudience(cur && cur.target_audience).not_for));
  const reqText = t(strs(pre && pre.required));
  const ed = editorial[c.id] || {};
  const tools = c.tools || [];
  const computerTools = tools.filter(x => COMPUTER_TOOL_RE.test(x));

  let deviceClass = classifyHardware(hardwareText);
  let evidence = deviceClass ? E.VERIFIED : null;
  let source = deviceClass ? 'eligibility.systemRequirements / curriculum prerequisites.system_requirements' : null;
  if (!deviceClass && computerTools.length) {
    deviceClass = 'basic_computer';
    evidence = E.DERIVED;
    source = `curriculum tools require a computer: ${computerTools.slice(0, 3).join(', ')}`;
  }
  if (!deviceClass) { deviceClass = 'unknown'; evidence = E.UNKNOWN; source = 'no hardware statement in canonical or curriculum data'; }

  const desktopRequired = DESKTOP_REQUIRED_RE.test(hardwareText);
  // mobile compatibility: only an explicit statement counts as "yes"
  let mobile;
  if (deviceClass === 'smartphone_ok' || /smartphone or computer/i.test(reqText)) mobile = field(true, E.VERIFIED, 'hardware / prerequisite statement names a smartphone as sufficient');
  else if (/mobile phone|on mobile|exclusively on mobile/i.test(notFor)) mobile = field(false, E.VERIFIED, 'curriculum target_audience.not_for excludes mobile-only learners');
  else if (desktopRequired || deviceClass === 'workstation' || deviceClass === 'performance_computer' || (deviceClass !== 'unknown' && evidence === E.VERIFIED)) mobile = field(false, E.VERIFIED, 'hardware statement requires a laptop/desktop');
  else if (evidence === E.DERIVED) mobile = field(false, E.DERIVED, source);
  else mobile = field(null, E.UNKNOWN, 'no evidence either way; smartphone-only learners must confirm with a counsellor');
  if (ed.mobileCompatibilityNote) mobile.note = ed.mobileCompatibilityNote;

  // software cost from the institute tool registry
  const reg = toolsRegistry.toolsRegistry || {};
  const regKeys = Object.keys(reg);
  const matched = [], unmatched = [];
  for (const tool of tools) {
    const key = regKeys.find(k => tool.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(tool.toLowerCase().split(' (')[0]));
    if (key) matched.push({ tool, accessModel: reg[key].accessModel, studentCost: reg[key].estimatedStudentCost, alternative: reg[key].zeroCostAlternative });
    else unmatched.push(tool);
  }
  const paidModels = matched.filter(m => !/free|no additional cost|institute provided|student licen/i.test(m.accessModel));
  const paidSoftware = field(
    { policy: toolsRegistry.principles[0], toolsWithRegistryEntry: matched.length, toolsWithoutRegistryEntry: unmatched.length, premiumToolsListed: paidModels.map(m => m.tool), zeroCostAlternatives: paidModels.map(m => m.alternative).filter(Boolean) },
    matched.length === tools.length ? E.VERIFIED : E.CONFIRM,
    'data/tools-and-services.json',
    matched.length === tools.length ? 'every listed tool has a registry access model' : `${unmatched.length} tool(s) have no registry entry; the institute policy states no mandatory software purchase, but per-tool access for these is unconfirmed`
  );

  const equipment = /micro:bit|breadboard|arduino|camera|microphone|headset|webcam/i.test(tools.join(' ') + ' ' + hardwareText)
    ? field(uniq((tools.join(', ') + ', ' + hardwareText).match(/micro:bit[^,]*|breadboard[^,]*|webcam|microphone|headset|camera/gi) || []).slice(0, 5), E.CONFIRM, 'tool list / hardware statement', ed.equipmentNote || 'whether the institute provides this equipment is not stated')
    : field([], E.NA);

  const onlineLive = (c.delivery.modes || []).includes('online-live');
  const internet = /broadband|internet|mbps/i.test(hardwareText)
    ? field(t(hardwareText.match(/[^,.]*(?:broadband|internet|mbps)[^,.]*/i)), E.VERIFIED, 'hardware statement')
    : onlineLive ? field('Stable internet connection for live online classes', E.DERIVED, 'delivery.modes includes online-live') : field(null, E.UNKNOWN);

  return {
    minimumDevice: field(deviceClass, evidence, source),
    recommendedDevice: field(hardwareText || null, hardwareText ? E.VERIFIED : E.UNKNOWN, hardwareText ? 'hardware statement (verbatim)' : undefined),
    mobileCompatibility: mobile,
    laptopRequirement: field(deviceClass === 'unknown' ? null : deviceClass !== 'smartphone_ok', deviceClass === 'unknown' ? E.UNKNOWN : evidence, source),
    desktopRequired: field(desktopRequired, desktopRequired ? E.VERIFIED : E.NA, desktopRequired ? 'hardware statement' : undefined),
    operatingSystemRequirements: field(t(sys.operating_system || sys.os || (hardwareText.match(/\((Windows[^)]*|macOS[^)]*)\)/) || [])[1]) || null, (sys.operating_system || sys.os || /windows|macos|linux/i.test(hardwareText)) ? E.VERIFIED : E.UNKNOWN),
    necessarySoftware: field(tools.slice(0, 12), E.VERIFIED, 'canonical tools list'),
    optionalSoftware: field(tools.filter(x => /optional|where licensed|supporting/i.test(x)), E.VERIFIED, 'tool names marked optional'),
    paidSoftwareRequirements: paidSoftware,
    softwareAccountsStatement: field(software || null, software ? E.VERIFIED : E.UNKNOWN),
    internetRequirements: internet,
    equipmentRequirements: equipment
  };
}

function normaliseLevel(raw) {
  const s = t(raw).toLowerCase();
  if (/^beginner|^foundation|coding foundation|professional foundation|^career mastery|^steam|applied marketplace|applied visual|applied e-commerce|age-adaptive/.test(s)) return 'beginner_entry';
  if (/^intermediate/.test(s)) return 'intermediate_entry';
  if (/applied specialization|specialist|professional specialization|professional \/|^applied$|^professional$|applied ai workplace|applied professional specialization|career specialization|specialization/.test(s)) return 'applied_or_specialised';
  return 'unclassified';
}

function weeks(c) { return c.duration.weeksEquivalent || (c.duration.unit === 'months' ? c.duration.value * 4 : c.duration.value); }

function financingTier(c) {
  const w = weeks(c);
  if (w <= 6) return financing.policies.tier1ShortCourses;
  if (w <= 17) return financing.policies.tier2MediumPrograms;
  return financing.policies.tier3MasteryPrograms;
}


/* ---------- curriculum shape normalisers (109 files, ~20 shapes) ---------- */
const PICK_KEYS = ['title', 'name', 'project', 'deliverable', 'role', 'service', 'stage', 'phase', 'capstone_title', 'sector', 'business_problem', 'output', 'focus', 'recommended_next', 'recommended_next_course', 'recommended_course_name'];
const SALARY_RE = /salary|earning|package|lpa|₹|\$\s?\d|rs\.?\s?\d|per (month|annum|store|project)|\d\s?-\s?\$/i;
function strs(v, depth = 0) {
  if (v == null || depth > 3) return [];
  if (typeof v === 'string' || typeof v === 'number') return [t(v)].filter(Boolean);
  if (Array.isArray(v)) return v.flatMap(x => strs(x, depth + 1));
  if (typeof v === 'object') {
    const k = PICK_KEYS.find(k => typeof v[k] === 'string');
    if (k) return [t(v[k])];
    return Object.entries(v).filter(([key]) => !SALARY_RE.test(key)).flatMap(([, x]) => strs(x, depth + 1));
  }
  return [];
}
const pick = (obj, keys) => { if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return undefined; for (const k of keys) if (obj[k] != null) return obj[k]; return undefined; };
function normPrereq(pre) {
  if (!pre) return {};
  if (typeof pre === 'string' || Array.isArray(pre)) return { required: pre, system_requirements: {} };
  const sys = pick(pre, ['system_requirements', 'hardware_software', 'hardware_and_software', 'hardware_requirements', 'software_and_subscriptions', 'software_licensing']);
  const sysObj = sys && typeof sys === 'object' && !Array.isArray(sys) ? sys : { hardware: sys };
  if (pre.hardware && !sysObj.hardware) sysObj.hardware = pre.hardware;
  if (pre.software_accounts && !sysObj.software_accounts) sysObj.software_accounts = pre.software_accounts;
  return {
    required: pick(pre, ['required', 'required_foundations', 'eligibility', 'experience_level', 'mandatory_prerequisites', 'mandatory_prerequisite']),
    recommended: pick(pre, ['recommended', 'recommended_background', 'recommended_preparation', 'recommended_pathway', 'technical_readiness', 'foundation_bridge']),
    not_required: pre.not_required,
    system_requirements: sysObj
  };
}
function normAudience(ta) {
  if (!ta) return {};
  if (typeof ta === 'string' || Array.isArray(ta)) return { best_for: ta };
  return {
    best_for: pick(ta, ['best_for', 'ideal_for']),
    not_for: pick(ta, ['not_for', 'not_designed_for']),
    who_should_take_foundation_first: pick(ta, ['who_should_take_foundation_first', 'who_should_take', 'beginner_pathway', 'recommended_preparation', 'recommended_entry_level', 'recommended_entry_ability'])
  };
}
function normCareers(cp) {
  if (!cp) return {};
  if (typeof cp === 'string' || Array.isArray(cp)) return { entry_roles: cp };
  const entry = pick(cp, ['entry_roles', 'target_roles', 'common_roles', 'potential_roles', 'approved_pathways', 'path_a_roles', 'progression_pathways', 'future_stem_pathways', 'supported_specialization_tracks']);
  return { entry_roles: entry, mid_roles: cp.mid_roles, specialist_roles: cp.specialist_roles, freelance_roles: pick(cp, ['freelance_roles', 'freelance_opportunities', 'freelance_applications', 'employment_models']) };
}
function normFreelance(fa) {
  if (!fa) return {};
  if (typeof fa === 'string' || Array.isArray(fa)) return { services_offered: fa };
  return { services_offered: pick(fa, ['services_offered', 'services', 'typical_deliverables']) };
}
function normNext(np) {
  if (!np) return {};
  if (typeof np === 'string') return { recommended_next: np };
  if (Array.isArray(np)) return { recommended_next: strs(np).slice(0, 3).join('; ') };
  return { recommended_next: t(pick(np, ['recommended_next', 'recommended_next_course', 'recommended_course_name'])) };
}
function normJourney(lj) {
  if (!lj) return [];
  const stages = Array.isArray(lj) ? lj : Array.isArray(lj.stages) ? lj.stages : Object.entries(lj).map(([k, v]) => (typeof v === 'object' ? { stage: v.title || v.stage || k.replace(/_/g, ' '), focus: v.focus || v.description || strs(v).slice(0, 2).join('; ') } : { stage: k.replace(/_/g, ' '), focus: t(v) }));
  return stages.map(s => (typeof s === 'string' ? { stage: s, focus: '' } : { stage: t(s.stage || s.title || s.phase || s.name), focus: t(s.focus || s.description || s.outcome) })).filter(s => s.stage);
}

/* ---------- build records ---------- */
const records = [];
const problems = [];
for (const c of courses) {
  const cur = curricula[c.id];
  const ed = editorial[c.id];
  if (!ed) { problems.push(`No editorial classification for ${c.id}`); continue; }
  if (editorialMeta[c.id].academyId !== c.academyId) problems.push(`${c.id}: editorial file academy ${editorialMeta[c.id].academyId} != canonical ${c.academyId}`);
  const elig = c.eligibility || {};
  const pre = normPrereq(cur && cur.prerequisites);
  const ta = normAudience(cur && cur.target_audience);
  const careers = normCareers(cur && cur.career_paths);
  const freelance = normFreelance(cur && cur.freelance_applications);
  const nextPath = normNext(cur && cur.next_learning_path);
  const isKids = c.academyId === 'kids';

  // mandatory prerequisite courses: editorial must be backed by the curriculum's required text
  const mandatory = (ed.mandatoryPrerequisiteCourses || []).map(group => {
    const reqText = t(pre.required).toLowerCase();
    const backed = group.every(id => { const cc = courses.find(x => x.id === id); return cc && (reqText.includes(id.toLowerCase()) || reqText.includes(cc.title.toLowerCase()) || reqText.includes(`course ${cc.courseNumber}`)); });
    if (!backed) problems.push(`${c.id}: mandatory prerequisite ${group.join('|')} not backed by curriculum prerequisites.required ("${t(pre.required)}")`);
    return group;
  });

  const device = deriveDevice(c, cur, pre);
  const w = weeks(c);
  const hours = Number(c.guidedHours) || null;
  const placementInfo = placementTier[c.id];
  const fin = financingTier(c);

  const roleSplit = x => { const base = x.replace(/\s*\([^)]*\)/g, '').trim(); return base.length > 60 && /,|;/.test(base) ? base.split(/,|;/).map(y => y.trim()).filter(Boolean) : [base]; };
  const roles = isKids ? [] : uniq([...strs(careers.entry_roles), ...strs(careers.freelance_roles)].flatMap(roleSplit)).filter(x => x && x.length <= 70 && !SALARY_RE.test(x)).slice(0, 8);
  const midRoles = isKids ? [] : uniq(strs(careers.mid_roles).flatMap(roleSplit)).filter(x => x && x.length <= 70 && !SALARY_RE.test(x)).slice(0, 4);
  const services = uniq(strs(freelance.services_offered)).slice(0, 6);
  const projects = uniq(strs(cur && cur.what_you_will_build)).slice(0, 6);
  const deliverables = uniq(strs(cur && cur.final_deliverables)).slice(0, 6);
  const outcomes = uniq(strs(c.learningOutcomes && c.learningOutcomes.length ? c.learningOutcomes : cur && cur.learning_outcomes)).slice(0, 10);
  const modules = (c.modulesSummary || []).map(m => ({ module: m.module, title: m.title, lessons: m.lessons }));
  const journey = normJourney(cur && cur.learning_journey);
  const businessUses = uniq(strs(cur && cur.business_use_cases)).slice(0, 4);

  const record = {
    schemaVersion: SCHEMA_VERSION,
    identity: {
      courseId: c.id,
      canonicalName: c.title,
      simpleDisplayName: field(ed.simpleDisplayName, E.EDITORIAL),
      plainExplanation: field(ed.plainExplanation, E.EDITORIAL),
      academyId: c.academyId,
      academyName: c.academyName,
      category: c.classification.category,
      canonicalUrl: c.seo.canonicalUrl,
      coursePath: `/course-detail.html?id=${c.id}`,
      activeStatus: c.status,
      programmeType: c.classification.programType,
      courseLevel: { raw: c.classification.level, normalised: normaliseLevel(c.classification.level), evidence: E.DERIVED },
      specialisation: c.classification.courseRole,
      forChildren: !!ed.forChildren
    },
    careerMapping: {
      primaryCareerGoals: field(ed.primaryCareerGoals, E.EDITORIAL),
      secondaryCareerGoals: field(ed.secondaryCareerGoals || [], E.EDITORIAL),
      relevantInterests: field(ed.interests, E.EDITORIAL),
      learningType: field(ed.learningType, E.EDITORIAL),
      audiences: field(ed.audiences || [], E.EDITORIAL),
      practicalTasks: field(ed.practicalTasks || [], E.EDITORIAL, 'summarised from curriculum what_you_will_build / modules'),
      learningObjectives: field(outcomes, outcomes.length ? E.VERIFIED : E.UNKNOWN, 'canonical learningOutcomes'),
      possibleCareerDirections: isKids ? field([], E.NA, 'children\'s courses: no career directions are presented') : field(roles, roles.length ? E.DERIVED : E.UNKNOWN, 'curriculum career_paths (entry and freelance roles); exploration only, no employment promise'),
      laterCareerDirections: field(midRoles, midRoles.length ? E.DERIVED : E.NA, 'curriculum career_paths.mid_roles'),
      freelanceServiceExamples: field(services, services.length ? E.DERIVED : E.UNKNOWN, 'curriculum freelance_applications.services_offered'),
      businessApplications: field(businessUses, businessUses.length ? E.DERIVED : E.UNKNOWN, 'curriculum business_use_cases'),
      portfolioOutputs: field(projects.length ? projects : deliverables, (projects.length || deliverables.length) ? E.DERIVED : E.UNKNOWN, 'curriculum what_you_will_build / final_deliverables'),
            industryApplications: field(uniq((Array.isArray(cur && cur.business_use_cases) ? cur.business_use_cases : []).map(b => t(b && b.sector)).filter(Boolean)), E.DERIVED)
    },
    studentReadiness: {
      minimumQualification: isKids
        ? field(`Age ${elig.minimumAge}–${elig.maximumAge} with guardian consent`, E.VERIFIED, 'canonical eligibility.minimumAge/maximumAge', t(pre.required) && !t(pre.required).includes(`${elig.minimumAge}`) ? `curriculum text says "${t(pre.required).slice(0, 60)}" — age range needs business confirmation` : undefined)
        : field(null, E.UNKNOWN, 'no formal qualification requirement is stated anywhere; the stated requirement is in requiredPriorKnowledge'),
      recommendedQualification: field(null, E.UNKNOWN),
      beginnerSuitability: field(ed.beginnerSuitability, E.EDITORIAL, 'reviewed against curriculum prerequisites and target_audience'),
      requiredPriorKnowledge: field(t(pre.required) || (elig.prerequisites || []).join('; ') || null, (t(pre.required) || (elig.prerequisites || []).length) ? E.VERIFIED : E.UNKNOWN, 'curriculum prerequisites.required / canonical eligibility.prerequisites'),
      recommendedPriorKnowledge: field(t(pre.recommended) || (elig.recommendedBackground || []).join('; ') || null, (t(pre.recommended) || (elig.recommendedBackground || []).length) ? E.VERIFIED : E.UNKNOWN),
      notRequired: field(t(pre.not_required) || (elig.notRequired || []).join('; ') || null, (t(pre.not_required) || (elig.notRequired || []).length) ? E.VERIFIED : E.UNKNOWN),
      mandatoryPrerequisiteCourses: field(mandatory, mandatory.length ? E.VERIFIED : E.NA, mandatory.length ? 'curriculum prerequisites.required names the course' : undefined),
      requiresExistingSkill: field(!!ed.requiresExistingSkill, ed.requiresExistingSkill ? E.VERIFIED : E.NA, ed.requiresExistingSkill ? 'curriculum prerequisites.required demands an existing marketable skill' : undefined),
      optionalPreparation: field(t(ta.who_should_take_foundation_first) || null, t(ta.who_should_take_foundation_first) ? E.VERIFIED : E.UNKNOWN, 'curriculum target_audience.who_should_take_foundation_first'),
      bestFor: field(uniq(strs(ta.best_for).length ? strs(ta.best_for) : strs(elig.bestFor)).slice(0, 6), (strs(ta.best_for).length || strs(elig.bestFor).length) ? E.VERIFIED : E.UNKNOWN),
      notFor: field(uniq(strs(ta.not_for)).slice(0, 6), strs(ta.not_for).length ? E.VERIFIED : E.UNKNOWN),
      codingRequirement: field(ed.codingRequirement, E.EDITORIAL, /coding|programming/i.test(t(pre.not_required)) ? `supported by curriculum: not required = "${t(pre.not_required).slice(0, 80)}"` : undefined),
      technicalDifficulty: field(ed.technicalDifficulty, E.EDITORIAL, '1 (easy) – 5 (demanding)'),
      learningComplexity: field(taxonomy.learningTypes[ed.learningType] ? taxonomy.learningTypes[ed.learningType].rank : null, E.EDITORIAL)
    },
    deviceAndSoftware: device,
    learningPracticalities: {
      duration: field({ value: c.duration.value, unit: c.duration.unit, displayLabel: c.duration.displayLabel, weeksEquivalent: w }, E.VERIFIED, 'canonical duration'),
      guidedHours: field(hours, hours ? E.VERIFIED : E.UNKNOWN, 'canonical guidedHours'),
      indicativeWeeklyHours: field(hours && w ? Math.round((hours / w) * 10) / 10 : null, hours && w ? E.DERIVED : E.UNKNOWN, 'guidedHours ÷ weeksEquivalent — an average, not a timetable'),
      confirmedWeeklyHours: field(null, E.CONFIRM, 'class days and hours per week are not published'),
      deliveryModes: field(c.delivery.modes, E.VERIFIED, 'canonical delivery.modes'),
      classroomAvailability: field((c.delivery.modes || []).includes('classroom') ? FACTS.delivery.classroom.statement : 'Not offered in a classroom', E.VERIFIED, 'canonical delivery.modes + institutional facts'),
      onlineAvailability: field((c.delivery.modes || []).includes('online-live') ? FACTS.delivery.online.statement : 'Not offered online', E.VERIFIED, 'canonical delivery.modes + institutional facts'),
      languageOfInstruction: field(null, E.CONFIRM, 'not published for any course'),
      batchTiming: field(null, E.CONFIRM, 'not published for any course'),
      weekendAvailability: field(null, E.CONFIRM, 'not published for any course'),
      liveAttendanceRequirements: field((c.delivery.modes || []).includes('online-live') ? 'Live online classes; attendance expectations to be confirmed' : null, E.CONFIRM),
      recordedSessionAvailability: field(null, E.CONFIRM, 'not published; ask a counsellor'),
      freeDemo: field(!!c.delivery.freeDemo, E.VERIFIED, 'canonical delivery.freeDemo'),
      placementSupport: field(c.delivery.placementSupport ? (placementInfo ? placementInfo.level : 'Placement assistance on eligible courses') : 'Not included', E.VERIFIED, 'canonical delivery.placementSupport + data/placement-support.json', placement.legalDisclaimer.officialStatement)
    },
    commercialInformation: {
      canonicalListedFee: field({ currency: 'INR', currentPrice: c.pricing.currentPrice, regularPrice: c.pricing.regularPrice, offerActive: !!c.pricing.offerActive, discountPercent: c.pricing.offerActive ? c.pricing.discountPercent : 0 }, E.VERIFIED, 'canonical pricing (approved master mapping)'),
      confirmedTotalFee: field(null, E.UNKNOWN, 'final payable incl. taxes is shown before payment; not published'),
      confirmedAdditionalCosts: field(toolsRegistry.principles[0], E.VERIFIED, 'data/tools-and-services.json principle'),
      unknownAdditionalExpenses: field(device.paidSoftwareRequirements.evidence === E.VERIFIED && device.equipmentRequirements.evidence === E.NA ? [] : uniq([device.paidSoftwareRequirements.evidence !== E.VERIFIED ? 'software access for tools without a registry entry' : null, device.equipmentRequirements.evidence === E.CONFIRM ? 'hardware equipment (kit) provision' : null]), E.CONFIRM),
      taxInformation: field(c.pricing.gst && c.pricing.gst.uiDisplayLabel || null, E.CONFIRM, 'pricing.gst.treatment = pending-approval'),
      instalmentAvailability: field({ statedAvailable: !!(c.pricing.installment && c.pricing.installment.available), providerVerified: !!(c.pricing.installment && c.pricing.installment.providerVerified), policyTier: fin.policyType, policyStatement: fin.statement }, E.CONFIRM, 'canonical pricing.installment + data/financing-options.json', 'EMI/no-cost EMI terms are not confirmed; never presented as guaranteed'),
      feeVerificationStatus: field('listed_fee_verified_total_pending', E.VERIFIED)
    },
    practicalLearning: {
      skillsTaught: field(outcomes, outcomes.length ? E.VERIFIED : E.UNKNOWN, 'canonical learningOutcomes'),
      actualProjects: field(projects, projects.length ? E.VERIFIED : E.UNKNOWN, 'curriculum what_you_will_build'),
      projectCount: field(c.projects && c.projects.suppressNumericBadge ? null : (c.projects && c.projects.primaryCount) || null, c.projects && !c.projects.suppressNumericBadge ? E.VERIFIED : E.CONFIRM, c.projects && c.projects.displayLabel),
      firstPracticalTask: field(ed.firstPracticalTask || null, ed.firstPracticalTask ? E.EDITORIAL : E.UNKNOWN, 'derived from the first module / learning journey stage'),
      practicalAssignments: field(deliverables, deliverables.length ? E.VERIFIED : E.UNKNOWN, 'curriculum final_deliverables'),
      expectedPortfolioWork: field(projects.length ? projects : deliverables, (projects.length || deliverables.length) ? E.VERIFIED : E.UNKNOWN),
      toolsUsed: field(c.tools || [], E.VERIFIED, 'canonical tools'),
      foundationalSkills: field(uniq([t(pre.required), t(pre.recommended)]).filter(Boolean), (t(pre.required) || t(pre.recommended)) ? E.VERIFIED : E.UNKNOWN),
      modules: field(modules, modules.length ? E.VERIFIED : E.UNKNOWN, 'canonical modulesSummary'),
      learningJourney: field(journey, journey.length ? E.VERIFIED : E.UNKNOWN, 'curriculum learning_journey.stages'),
      notCovered: field(t(cur && cur.not_covered) || null, t(cur && cur.not_covered) ? E.VERIFIED : E.UNKNOWN),
      relevantNextSteps: field({ courses: uniq([...(ed.relationships && ed.relationships.nextSteps || []), ...(ed.relationships && ed.relationships.advanced || [])]), statement: t(nextPath.recommended_next) || null }, E.EDITORIAL, 'editorial relationships + curriculum next_learning_path'),
      certification: field(c.certificate && c.certificate.description || null, c.certificate ? E.VERIFIED : E.UNKNOWN, 'canonical certificate (Nova Skills completion certificate; no external accreditation)')
    },
    relationships: { explicit: ed.relationships || {}, differenceNote: ed.differenceNote || null, derived: {} },
    dataGovernance: {
      sourceReference: uniq(['data/courses.json', cur ? `data/curricula/${c.id}.json` : null, editorialMeta[c.id].file, 'data/course-taxonomy.json', placementInfo ? 'data/placement-support.json' : null, 'data/tools-and-services.json', 'data/financing-options.json']),
      evidenceType: 'mixed',
      verificationStatus: null, missingFields: [], knownLimitations: [],
      schemaVersion: SCHEMA_VERSION,
      reviewStatus: { editorialReviewedOn: editorialMeta[c.id].reviewedOn, canonicalDataQuality: c.dataQuality && c.dataQuality.status, canonicalApproval: c.ui && c.ui.approvalStatus }
    }
  };
  records.push(record);
}
if (problems.length) { console.error('✖ Course intelligence cannot be generated:\n  - ' + problems.join('\n  - ')); process.exit(1); }

/* ---------- derived relationships (computed, deterministic) ---------- */
const byId = Object.fromEntries(records.map(r => [r.identity.courseId, r]));
const canonById = Object.fromEntries(courses.map(c => [c.id, c]));
const rank = r => taxonomy.learningTypes[r.careerMapping.learningType.value].rank;
const primaryInterest = r => r.careerMapping.relevantInterests.value[0];
const fee = r => canonById[r.identity.courseId].pricing.currentPrice;
for (const r of records) {
  const id = r.identity.courseId;
  const ex = r.relationships.explicit;
  for (const [k, ids] of Object.entries(ex)) for (const x of ids) if (!byId[x]) problems.push(`${id}: relationship ${k} points to unknown course ${x}`);
  const same = records.filter(o => o !== r && o.identity.forChildren === r.identity.forChildren && (primaryInterest(o) === primaryInterest(r) || o.careerMapping.relevantInterests.value.includes(primaryInterest(r))));
  const lower = same.filter(o => fee(o) < fee(r) && rank(o) <= rank(r)).sort((a, b) => fee(b) - fee(a) || a.identity.courseId.localeCompare(b.identity.courseId)).slice(0, 4).map(o => o.identity.courseId);
  const higher = same.filter(o => rank(o) > rank(r)).sort((a, b) => fee(a) - fee(b) || a.identity.courseId.localeCompare(b.identity.courseId)).slice(0, 3).map(o => o.identity.courseId);
  const similar = same.filter(o => Math.abs(rank(o) - rank(r)) <= 1).sort((a, b) => Math.abs(fee(a) - fee(r)) - Math.abs(fee(b) - fee(r)) || a.identity.courseId.localeCompare(b.identity.courseId)).slice(0, 4).map(o => o.identity.courseId);
  r.relationships.derived = { lowerCostAlternatives: lower, advancedAlternatives: higher, similarCourses: similar, basis: 'shared primary interest; fee and learning-type rank from canonical data' };
  r.relationships.resolved = {
    similar: uniq([...(ex.similar || []), ...similar]).slice(0, 5),
    beginnerAlternatives: uniq([...(ex.foundation || []), ...(ex.lowerCost || []).filter(x => byId[x].studentReadiness.beginnerSuitability.value === 'complete_beginner')]).slice(0, 4),
    lowerCost: uniq([...(ex.lowerCost || []), ...lower]).slice(0, 5),
    advanced: uniq([...(ex.advanced || []), ...higher]).slice(0, 4),
    foundation: uniq(ex.foundation || []),
    complementary: uniq(ex.complementary || []).slice(0, 5),
    nextSteps: uniq([...(ex.nextSteps || []), ...(ex.advanced || [])]).slice(0, 4),
    genuinePrerequisites: r.studentReadiness.mandatoryPrerequisiteCourses.value
  };
}
// circular mandatory prerequisites
for (const r of records) {
  const seen = new Set();
  const walk = (id, trail) => {
    if (seen.has(id)) return;
    for (const group of byId[id].studentReadiness.mandatoryPrerequisiteCourses.value) for (const p of group) {
      if (trail.includes(p)) problems.push(`circular mandatory prerequisite: ${[...trail, p].join(' -> ')}`);
      else walk(p, [...trail, p]);
    }
    seen.add(id);
  };
  walk(r.identity.courseId, [r.identity.courseId]);
}
if (problems.length) { console.error('✖ Relationship problems:\n  - ' + problems.join('\n  - ')); process.exit(1); }

/* ---------- governance roll-up ---------- */
const FIELD_GROUPS = ['careerMapping', 'studentReadiness', 'deviceAndSoftware', 'learningPracticalities', 'commercialInformation', 'practicalLearning'];
const completeness = {};
for (const r of records) {
  const missing = [], limits = [];
  const states = {};
  for (const g of FIELD_GROUPS) for (const [k, v] of Object.entries(r[g])) {
    if (!v || typeof v !== 'object' || !('evidence' in v)) continue;
    states[`${g}.${k}`] = v.evidence;
    const key = `${g}.${k}`;
    completeness[key] = completeness[key] || { VERIFIED: 0, DERIVED_FROM_CURRICULUM: 0, EDITORIAL_CLASSIFICATION: 0, UNKNOWN: 0, REQUIRES_BUSINESS_CONFIRMATION: 0, NOT_APPLICABLE: 0 };
    completeness[key][v.evidence]++;
    if (v.evidence === E.UNKNOWN) missing.push(key);
    if (v.evidence === E.CONFIRM) limits.push(key);
  }
  r.dataGovernance.fieldEvidence = states;
  r.dataGovernance.missingFields = missing;
  r.dataGovernance.knownLimitations = limits;
  r.dataGovernance.verificationStatus = missing.length === 0 && limits.length === 0 ? 'complete' : 'partial';
}

/* ---------- write full + per-course ---------- */
const full = {
  schemaVersion: SCHEMA_VERSION,
  algorithmVersion: ALGORITHM_VERSION,
  canonicalDataVersion: canon.version,
  totalCourses: records.length,
  evidenceStates: taxonomy.evidenceStates,
  completenessByField: completeness,
  courses: records
};
const stable = (obj) => JSON.stringify(obj, null, 1) + '\n';
fs.writeFileSync(path.join(ROOT, 'data', 'course-intelligence.json'), stable(full), 'utf8');
const perDir = path.join(ROOT, 'data', 'course-intelligence');
fs.mkdirSync(perDir, { recursive: true });
const keep = new Set();
for (const r of records) {
  const f = `${r.identity.courseId}.json`;
  keep.add(f);
  fs.writeFileSync(path.join(perDir, f), stable(r), 'utf8');
}
for (const f of fs.readdirSync(perDir)) if (!keep.has(f) && f.endsWith('.json')) fs.unlinkSync(path.join(perDir, f));

/* ---------- compact advisor index ---------- */
const short = (s, n) => { s = t(s); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const index = {
  v: ALGORITHM_VERSION,
  schema: SCHEMA_VERSION,
  data: canon.version,
  counts: { courses: records.length, academies: Object.keys(academies).length },
  academies: Object.fromEntries(Object.values(academies).map(a => [a.id, { n: a.name, p: a.routePath }])),
  bands: taxonomy.budgetBands,
  experienceRank: Object.fromEntries(Object.entries(taxonomy.experienceLevels).map(([k, v]) => [k, v.rank])),
  learningTypeRank: Object.fromEntries(Object.entries(taxonomy.learningTypes).map(([k, v]) => [k, v.rank])),
  deviceRank: Object.fromEntries(Object.entries(taxonomy.deviceClasses).map(([k, v]) => [k, v.rank])),
  studentDeviceRank: Object.fromEntries(Object.entries(taxonomy.studentDevices).map(([k, v]) => [k, v.rank])),
  courses: records.map(r => {
    const c = canonById[r.identity.courseId];
    const d = r.deviceAndSoftware;
    return {
      id: c.id, n: c.title, s: r.identity.simpleDisplayName.value, a: c.academyId,
      x: short(r.identity.plainExplanation.value, 170),
      fee: c.pricing.currentPrice, reg: c.pricing.regularPrice, off: c.pricing.offerActive ? 1 : 0,
      dur: c.duration.displayLabel, w: weeks(c), h: Number(c.guidedHours) || null,
      lvl: r.identity.courseLevel.raw,
      lt: r.careerMapping.learningType.value, bs: r.studentReadiness.beginnerSuitability.value,
      cr: r.studentReadiness.codingRequirement.value, td: r.studentReadiness.technicalDifficulty.value,
      dev: d.minimumDevice.value, devE: d.minimumDevice.evidence[0], mob: d.mobileCompatibility.value === null ? null : (d.mobileCompatibility.value ? 1 : 0), mobE: d.mobileCompatibility.evidence[0],
      g1: r.careerMapping.primaryCareerGoals.value, g2: r.careerMapping.secondaryCareerGoals.value,
      int: r.careerMapping.relevantInterests.value, aud: r.careerMapping.audiences.value,
      modes: c.delivery.modes, demo: c.delivery.freeDemo ? 1 : 0, pl: c.delivery.placementSupport ? 1 : 0,
      kids: r.identity.forChildren ? 1 : 0, age: c.eligibility && c.eligibility.minimumAge ? [c.eligibility.minimumAge, c.eligibility.maximumAge] : null, ageU: r.studentReadiness.minimumQualification.note ? 1 : 0,
      pre: r.studentReadiness.mandatoryPrerequisiteCourses.value, skill: r.studentReadiness.requiresExistingSkill.value ? 1 : 0,
      req: short(r.studentReadiness.requiredPriorKnowledge.value, 110) || null,
      tools: (c.tools || []).slice(0, 4),
      tasks: r.careerMapping.practicalTasks.value.slice(0, 3), first: r.practicalLearning.firstPracticalTask.value,
      sw: d.paidSoftwareRequirements.evidence[0],
      rel: { lc: r.relationships.resolved.lowerCost.slice(0, 3), adv: r.relationships.resolved.advanced.slice(0, 3), sim: r.relationships.resolved.similar.slice(0, 3), comp: r.relationships.resolved.complementary.slice(0, 3), fnd: r.relationships.resolved.foundation.slice(0, 2), next: r.relationships.resolved.nextSteps.slice(0, 2) },
      diff: r.relationships.differenceNote ? short(r.relationships.differenceNote, 220) : null,
      unk: r.dataGovernance.missingFields.length, conf: r.dataGovernance.knownLimitations.length
    };
  })
};
const indexJs = `/* Generated by scripts/generate-course-intelligence.js — do not edit. Compact Career Advisor index (algorithm ${ALGORITHM_VERSION}). */\n` +
  `window.NS_ADVISOR_INDEX=${JSON.stringify(index)};\n`;
fs.writeFileSync(path.join(ROOT, 'js', 'advisor-index.js'), indexJs, 'utf8');

/* ---------- compact catalogue search index (Phase 05A) ----------
   Student-facing search and filters on /courses run entirely in the browser over this index.
   Vocabulary (synonyms, Hinglish and Hindi phrases, intent hints) lives in data/search-synonyms.json. */
const synonyms = read('data/search-synonyms.json');
const TOOL_ALIASES = {
  'VS Code': 'Visual Studio Code', 'Gemini': 'Google Gemini', 'GA4': 'Google Analytics 4', 'Google Analytics': 'Google Analytics 4',
  'Excel': 'Microsoft Excel', 'MS Excel': 'Microsoft Excel', 'Word': 'Microsoft Word', 'MS Word': 'Microsoft Word', 'PowerPoint': 'Microsoft PowerPoint',
  'MS PowerPoint': 'Microsoft PowerPoint', 'Premiere Pro': 'Adobe Premiere Pro', 'After Effects': 'Adobe After Effects', 'Photoshop': 'Adobe Photoshop',
  'Illustrator': 'Adobe Illustrator', 'Microsoft Copilot': 'Microsoft 365 Copilot', 'Copilot': 'Microsoft 365 Copilot', 'Tally': 'TallyPrime', 'Tally Prime': 'TallyPrime',
  'Make.com': 'Make', 'Google Sheet': 'Google Sheets', 'Looker': 'Looker Studio', 'Meta Business Suite (Facebook & Instagram)': 'Meta Business Suite'
};
const normaliseTool = (raw) => {
  let s = t(raw).replace(/\s*\((?:[^()]|\([^()]*\))*\)\s*$/, '').replace(/\s*[–—-]\s*(free|paid|optional|trial|basic|premium)\b.*$/i, '').trim();
  if (!s) return null;
  if (TOOL_ALIASES[s]) s = TOOL_ALIASES[s];
  return s.length > 48 ? null : s;
};
const toolCounts = {};
const searchRecords = records.map((r, i) => {
  const c = canonById[r.identity.courseId];
  const d = r.deviceAndSoftware;
  const cur = curricula[c.id];
  const tools = uniq((c.tools || []).map(normaliseTool));
  tools.forEach(tool => { toolCounts[tool] = (toolCounts[tool] || 0) + 1; });
  const topics = uniq(((cur && cur.modules) || []).map(m => short(m.module_title || m.title || '', 70))).slice(0, 14);
  const buildSrc = cur && cur.what_you_will_build;
  const buildList = Array.isArray(buildSrc) ? buildSrc : buildSrc && typeof buildSrc === 'object' ? [buildSrc.capstone_title, buildSrc.capstone && buildSrc.capstone.title].concat((buildSrc.capstone_options || []).map(o => o && o.title)) : [];
  const builds = uniq(buildList.map(b => short(typeof b === 'string' ? b.replace(/^Deliverable \d+:\s*/i, '') : (b && (b.title || b.name || b.deliverable)) || '', 70))).slice(0, 6);
  return {
    id: c.id, o: i, n: c.title, s: r.identity.simpleDisplayName.value, a: c.academyId,
    x: short(r.identity.plainExplanation.value, 170),
    pl: c.classification.programLevel, lvl: r.identity.courseLevel.raw, cat: c.classification.category || null,
    fee: c.pricing.currentPrice, reg: c.pricing.regularPrice, off: c.pricing.offerActive ? 1 : 0,
    dur: c.duration.displayLabel, w: weeks(c), h: Number(c.guidedHours) || null,
    bs: r.studentReadiness.beginnerSuitability.value, cr: r.studentReadiness.codingRequirement.value,
    dev: d.minimumDevice.value, mob: d.mobileCompatibility.value === null ? null : (d.mobileCompatibility.value ? 1 : 0), mobE: d.mobileCompatibility.evidence[0],
    modes: c.delivery.modes, demo: c.delivery.freeDemo ? 1 : 0, ps: c.delivery.placementSupport ? 1 : 0,
    kids: r.identity.forChildren ? 1 : 0, feat: c.ui && c.ui.featured ? 1 : 0,
    g1: r.careerMapping.primaryCareerGoals.value, g2: r.careerMapping.secondaryCareerGoals.value,
    int: r.careerMapping.relevantInterests.value, aud: r.careerMapping.audiences.value,
    tools, topics, builds,
    tasks: r.careerMapping.practicalTasks.value.slice(0, 3)
  };
});
const labelMap = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, { en: v.en, hi: v.hi }]));
const searchIndex = {
  v: ALGORITHM_VERSION, schema: SCHEMA_VERSION, data: canon.version, vocab: synonyms.version,
  counts: { courses: searchRecords.length, academies: Object.keys(academies).length },
  academies: Object.fromEntries(Object.values(academies).map(a => [a.id, { n: a.name, p: a.routePath, slug: a.slug, icon: a.icon || null }])),
  labels: {
    goals: labelMap(taxonomy.careerGoals), interests: labelMap(taxonomy.interests), experience: labelMap(taxonomy.experienceLevels),
    coding: labelMap(taxonomy.codingRequirement), devices: labelMap(taxonomy.deviceClasses), audiences: labelMap(taxonomy.audiences)
  },
  bands: taxonomy.budgetBands,
  durationBands: [
    { id: 'u1', en: 'Up to 1 month', hi: '1 महीने तक', maxW: 4.5 },
    { id: 'm1_3', en: '1 – 3 months', hi: '1 – 3 महीने', minW: 4.5, maxW: 13 },
    { id: 'm3_6', en: '3 – 6 months', hi: '3 – 6 महीने', minW: 13, maxW: 26 },
    { id: 'm6p', en: '6 months or longer', hi: '6 महीने या अधिक', minW: 26 }
  ],
  tools: Object.entries(toolCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => [name, count]),
  stop: synonyms.stopwords,
  syn: synonyms.entries,
  courses: searchRecords
};
const searchIndexJs = `/* Generated by scripts/generate-course-intelligence.js — do not edit. Compact catalogue search index (algorithm ${ALGORITHM_VERSION}, vocabulary ${synonyms.version}). */\n` +
  `window.NS_SEARCH_INDEX=${JSON.stringify(searchIndex)};\n`;
fs.writeFileSync(path.join(ROOT, 'js', 'course-search-index.js'), searchIndexJs, 'utf8');

const sizes = { index: Buffer.byteLength(indexJs), full: Buffer.byteLength(stable(full)), search: Buffer.byteLength(searchIndexJs) };
console.log(`✅ Course intelligence: ${records.length} courses → data/course-intelligence.json (${(sizes.full / 1024).toFixed(0)} KB), ${records.length} detail files, js/advisor-index.js (${(sizes.index / 1024).toFixed(1)} KB), js/course-search-index.js (${(sizes.search / 1024).toFixed(1)} KB)`);
const unknownTotal = Object.values(completeness).reduce((a, v) => a + v.UNKNOWN, 0);
const confirmTotal = Object.values(completeness).reduce((a, v) => a + v.REQUIRES_BUSINESS_CONFIRMATION, 0);
console.log(`   evidence cells: UNKNOWN ${unknownTotal}, REQUIRES_BUSINESS_CONFIRMATION ${confirmTotal} across ${Object.keys(completeness).length} fields`);
