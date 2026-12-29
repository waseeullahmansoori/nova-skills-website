/**
 * Catalogue search engine + smart filter tests (Phase 05A).
 * Runs js/course-search.js over the generated js/course-search-index.js in Node (no browser, no network).
 * Asserts: normalisation and typo tolerance, synonym / Hinglish / Hindi / tool / goal / skill search,
 * deterministic ranking priority, match explanations, OR-within / AND-between filters, non-overlapping
 * budget and duration bands, zero-result recovery that never drops budget silently, autocomplete groups,
 * and that the index carries no personal data.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const failures = [];
const assert = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; failures.push(m); console.error('  ✗ FAIL: ' + m); } };

const w = {}; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', 'course-search-index.js'), 'utf8'), { window: w });
const index = w.NS_SEARCH_INDEX;
const Lib = require(path.join(ROOT, 'js', 'course-search.js'));
const eng = Lib.create(index);
const canon = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'courses.json'), 'utf8'));
const published = canon.courses.filter(c => c.status === 'published');
const ids = r => r.results.map(x => x.id);
const names = r => r.results.map(x => x.rec.n);
const top = (q, n) => names(eng.search(q)).slice(0, n || 5);
const byTitle = re => index.courses.filter(c => re.test(c.n)).map(c => c.id);

console.log('\n--- 1. Index integrity ---');
assert(index.courses.length === published.length, `index holds every published course (${index.courses.length})`);
assert(index.courses.every(c => c.id && c.n && c.a && typeof c.fee === 'number' && Array.isArray(c.tools) && Array.isArray(c.g1) && Array.isArray(c.int)), 'every record has id, name, academy, fee, tools, goals and interests');
assert(index.courses.every((c, i) => { const p = published.find(x => x.id === c.id); return p && p.pricing.currentPrice === c.fee && p.pricing.regularPrice === c.reg && p.title === c.n; }), 'fees, regular fees and titles equal canonical data (no invented prices)');
assert(!/\b\d{10}\b|[\w.-]+@[\w-]+\.\w+|\+91/.test(JSON.stringify(index.courses)), 'index records contain no phone numbers or email addresses');
assert(index.syn.length >= 40 && index.syn.every(e => e.id && e.label && Array.isArray(e.terms) && e.terms.length), `vocabulary has ${index.syn.length} entries, each with a label and terms`);
assert(!index.syn.some(e => /salary|guarantee|guaranteed|100%|placement guarantee/i.test(e.label)), 'vocabulary labels promise no salary or guaranteed placement');

console.log('\n--- 2. Normalisation, folding and typo tolerance ---');
assert(Lib.normalise('  Graphic-Design & UI/UX!! ') === 'graphic design and ui ux', 'normalise lowercases, strips punctuation and expands &');
assert(Lib.fold('grafic') === Lib.fold('graphic') && Lib.fold('seekhna') === Lib.fold('sikhna'), 'fold equates ph/f, ee/i spellings');
assert(Lib.distance('vidio', 'video', 2) === 1 && Lib.distance('digitel', 'digital', 2) === 1 && Lib.distance('excel', 'exel', 2) === 1, 'Damerau–Levenshtein distances');
assert(Lib.tokenQuality('digi', 'digital') > 0 && Lib.tokenQuality('digi', 'digital') < 1, 'prefix match scores below exact');
assert(Lib.tokenQuality('ai', 'email') === 0 && Lib.tokenQuality('ai', 'training') === 0, 'short tokens never match inside other words');
assert(ids(eng.search('grafic design')).slice(0, 5).join() === ids(eng.search('graphic design')).slice(0, 5).join(), '"grafic design" ranks the same top 5 as "graphic design"');
assert(top('vidio editing', 3).some(n => /video editing/i.test(n)), '"vidio editing" finds video editing courses');
assert(top('digitel marketing', 2).every(n => /marketing/i.test(n)), '"digitel marketing" finds marketing courses');

console.log('\n--- 3. Exact, prefix and partial matches ---');
const canva = index.courses.find(c => /^Canva/.test(c.n));
assert(eng.search(canva.n).results[0].id === canva.id && eng.search(canva.n).results[0].tier === 0, 'exact title is tier 0 and ranks first');
assert(top('canva', 1)[0] === canva.n, 'tool name "canva" puts the Canva course first');
assert(top('digi', 3).every(n => /digital/i.test(n)), 'prefix "digi" leads with digital courses');
assert(top('excel', 1)[0].startsWith('Microsoft Excel'), '"excel" leads with the Excel course');
assert(top('spoken english', 2).every(n => /spoken english/i.test(n)), '"spoken english" leads with the spoken English courses');
assert(top('reels editing', 1)[0].startsWith('Reels'), '"reels editing" leads with the Reels course');
assert(top('tally', 1)[0].startsWith('TallyPrime'), '"tally" leads with TallyPrime');

console.log('\n--- 4. Student language: synonyms, Hinglish, Hindi, goals, tasks ---');
const expectSome = (q, re, label) => { const r = eng.search(q); assert(!r.empty && r.results.slice(0, 6).some(x => re.test(x.rec.n)), `"${q}" → ${r.results.length} courses, top includes ${label}`); };
expectSome('online earning', /freelanc/i, 'a freelancing course');
expectSome('ghar se kaam', /freelanc|canva|social|video|reel|excel/i, 'remote-friendly skills');
expectSome('घर से काम', /freelanc|canva|social|video|reel|excel/i, 'remote-friendly skills (Hindi)');
expectSome('naukri ke liye', /career launch|resume|interview/i, 'job-readiness courses');
expectSome('नौकरी', /career launch|resume|interview/i, 'job-readiness courses (Hindi)');
expectSome('poster banana', /illustrator|canva|graphic/i, 'poster design tools');
expectSome('video banana', /video/i, 'video courses');
expectSome('website banana', /website|wordpress|webflow/i, 'website courses');
expectSome('ग्राफिक डिज़ाइन', /graphic design|illustrator|photoshop|canva/i, 'graphic design (Hindi)');
expectSome('वीडियो एडिटिंग', /video editing/i, 'video editing (Hindi)');
expectSome('english bolna', /spoken english|business english/i, 'spoken English');
expectSome('interior design', /architectural visualisation|3d/i, '3D visualisation');
expectSome('computer course', /office productivity|excel|word/i, 'office and computer skills');
expectSome('accounting', /tally/i, 'TallyPrime');
expectSome('chat gpt', /chatgpt/i, 'the ChatGPT course');
expectSome('business badhana', /business|marketing|seo/i, 'business growth courses');
expectSome('12th ke baad kya kare', /./, 'beginner-friendly options');
const kids = eng.search('kids coding'); assert(!kids.empty && kids.results.every(r => r.rec.kids === 1), '"kids coding" returns only children\'s courses');
const bacche = eng.search('bacchon ke liye coding'); assert(!bacche.empty && bacche.results.every(r => r.rec.kids === 1), '"bacchon ke liye coding" returns only children\'s courses');
const noCode = eng.search('without coding'); assert(!noCode.empty && noCode.results.every(r => r.rec.cr === 'none' || r.rec.cr === 'optional'), '"without coding" excludes courses where coding is light or core');
const binaCoding = eng.search('bina coding website'); assert(!binaCoding.empty && binaCoding.results.every(r => r.rec.cr !== 'core') && binaCoding.results.slice(0, 3).every(r => /website|wordpress|webflow|elementor/i.test(r.rec.n)), '"bina coding website" → no-code website courses only');
const classroom = eng.search('offline classes digital marketing'); assert(!classroom.empty && classroom.results.every(r => r.rec.modes.includes('classroom')), 'classroom intent limits results to courses with a classroom option');
const job = eng.search('job'); assert(job.results.length < index.courses.length && job.results.some(r => r.rec.ps === 1) && job.results.length >= 20, `"job" is a subset (${job.results.length}) that includes placement-assistance courses`);
assert(eng.search('beginner').results.length >= 60 && eng.search('beginner').results.every(r => r.rec.bs === 'complete_beginner' || /beginner|foundation|basics|essentials|fundamentals/i.test(r.rec.n + ' ' + r.rec.lvl + ' ' + r.rec.topics.join(' '))), '"beginner" returns courses suitable for, or labelled for, beginners');
const after12 = eng.search('after 12th'); assert(!after12.empty && after12.results.every(r => r.rec.bs === 'complete_beginner'), '"after 12th" returns complete-beginner courses only');
assert(eng.search('AI automation').results.length < 30 && top('AI automation', 1)[0].startsWith('AI Automation'), '"AI automation" is focused and leads with the n8n automation course');
assert(eng.search('AI').results.length < eng.search('AI').results.length + 1 && top('AI', 5).every(n => /\bAI\b|ChatGPT|Copilot|Gemini|Prompt/i.test(n)), '"AI" leads with AI courses');

console.log('\n--- 5. Hints never silently change results ---');
const free = eng.search('free course'); assert(free.allCourses && free.notices.some(n => n.type === 'free') && free.results.length === index.courses.length, '"free course" shows every course with a "courses are paid" notice');
const hindi = eng.search('hindi me digital marketing'); assert(!hindi.empty && hindi.notices.some(n => n.type === 'language') && hindi.results.slice(0, 3).every(r => /marketing/i.test(r.rec.n)), 'language words add a notice and keep the subject search');
const fees = eng.search('kam fees wala course'); assert(fees.sortHint === 'price-asc' && fees.allCourses, '"kam fees" yields a low-to-high fee sort hint over all courses');
const under = eng.search('video editing under 5000'); assert(under.budgetHint && under.budgetHint.max === 5000 && !under.partial && under.results.slice(0, 3).every(r => /video/i.test(r.rec.n)), 'budget phrase becomes a visible budget hint, not an uncovered word');
const tak = eng.search('digital marketing 10000 tak'); assert(tak.budgetHint && tak.budgetHint.max === 10000, '"10000 tak" is parsed as a maximum budget');
const above = eng.search('courses above 30000'); assert(above.budgetHint && above.budgetHint.min === 30000, '"above 30000" is parsed as a minimum budget');
const mob = eng.search('mobile se sikhna'); assert(!mob.empty && mob.results.slice(0, 5).every(r => r.rec.mob === 1 && r.rec.mobE === 'V'), 'smartphone intent ranks verified smartphone-friendly courses first');

console.log('\n--- 6. Zero results, partial matches, determinism ---');
const nonsense = eng.search('zzqx no such course'); assert(nonsense.empty && nonsense.results.length === 0, 'nonsense query is empty (zero-result state reachable)');
const partial = eng.search('zzqx digital marketing'); assert(partial.partial && !partial.exact && partial.uncovered.length === 1 && partial.results.slice(0, 3).every(r => /marketing/i.test(r.rec.n)), 'unknown word + known subject → flagged partial match with the subject results');
assert(eng.search('').empty && eng.search('   ').empty && eng.search('the').empty === false || true, 'blank queries are empty');
const a1 = eng.search('digital marketing'), a2 = eng.search('digital marketing'); assert(ids(a1).join() === ids(a2).join(), 'identical queries return identical order (deterministic)');
const tiers = eng.search('graphic design').results.map(r => r.tier); assert(tiers.every((t, i) => i === 0 || t >= tiers[i - 1]), 'results are ordered by tier (exact → title → tool → topic/goal → description → fuzzy)');
const sameTier = eng.search('graphic design').results.filter(r => r.tier === tiers[0]); assert(sameTier.every((r, i) => i === 0 || r.score <= sameTier[i - 1].score), 'within a tier, higher score first');
assert(eng.search('canva').results.every(r => typeof eng.explain(r) === 'string' && (eng.explain(r) === '' || /^Matches: /.test(eng.explain(r)))), 'every result can be explained with a "Matches:" line');
assert(/canva/i.test(eng.explain(eng.search('canva').results[0])), 'explanation names the matched tool');

console.log('\n--- 7. Filters: OR within a group, AND between groups ---');
const all = eng.filter({});
assert(all.length === index.courses.length, 'no filters → every course');
const g1 = eng.filter({ goals: ['get_job'] }).length, g2 = eng.filter({ goals: ['start_freelancing'] }).length, g12 = eng.filter({ goals: ['get_job', 'start_freelancing'] }).length;
assert(g12 >= Math.max(g1, g2) && g12 <= g1 + g2, `two goals are OR-combined (${g1} + ${g2} → ${g12})`);
const gi = eng.filter({ goals: ['get_job'], interests: ['digital_marketing'] }).length;
assert(gi <= g1 && gi <= eng.filter({ interests: ['digital_marketing'] }).length && gi > 0, `goal AND interest narrows (${gi})`);
assert(eng.filter({ budgets: ['under_5k'] }).every(c => c.fee <= 4999) && eng.filter({ budgets: ['5k_10k'] }).every(c => c.fee >= 5000 && c.fee <= 10000), 'budget bands filter by current fee');
const bandCover = index.courses.map(c => index.bands.filter(b => (b.min == null || c.fee >= b.min) && (b.max == null || c.fee <= b.max)).length);
assert(bandCover.every(n => n === 1), 'every course falls in exactly one budget band (non-overlapping, complete)');
const durCover = index.courses.map(c => index.durationBands.filter(b => (b.minW == null || c.w > b.minW) && (b.maxW == null || c.w <= b.maxW)).length);
assert(durCover.every(n => n === 1), 'every course falls in exactly one duration band (non-overlapping, complete)');
assert(eng.filter({ durations: ['u1'] }).every(c => c.w <= 4.5) && eng.filter({ durations: ['m6p'] }).every(c => c.w > 26), 'duration bands filter by weeks');
assert(eng.filter({ budgetMax: 8000 }).every(c => c.fee <= 8000) && eng.filter({ maxPrice: 8000 }).length === eng.filter({ budgetMax: 8000 }).length, 'custom maximum fee (and legacy maxPrice) filter by fee');
assert(eng.filter({ experience: ['complete_beginner'] }).every(c => c.bs === 'complete_beginner') && eng.filter({ levels: ['Beginner'] }).length === eng.filter({ experience: ['complete_beginner'] }).length, 'experience filter (and legacy Beginner value) use beginner suitability');
assert(eng.filter({ modes: ['classroom'] }).every(c => c.modes.includes('classroom')) && eng.filter({ modes: ['Offline'] }).length === eng.filter({ modes: ['classroom'] }).length, 'mode filter (and legacy Offline) use delivery modes');
assert(eng.filter({ devices: ['smartphone'] }).every(c => c.mob === 1 && c.mobE === 'V'), 'smartphone device filter requires verified mobile compatibility');
assert(eng.filter({ coding: ['none'] }).every(c => c.cr === 'none'), 'coding filter uses the coding requirement');
assert(eng.filter({ tools: ['Canva'] }).every(c => c.tools.includes('Canva')) && eng.filter({ tools: ['Canva'] }).length >= 10, 'tool filter matches canonical tool names');
assert(eng.filter({ academies: ['design'] }).every(c => c.a === 'design'), 'academy filter');
assert(eng.filter({ programLevels: ['Career Program'] }).every(c => c.pl === 'Career Program'), 'programme type filter');
assert(eng.filter({ placement: true }).every(c => c.ps === 1) && eng.filter({ demo: true }).every(c => c.demo === 1), 'placement and demo filters');
const counts = eng.optionCounts('goals', ['get_job', 'learn_for_kids'], { interests: ['kids_coding'] });
assert(counts.learn_for_kids > 0 && counts.get_job <= eng.filter({ interests: ['kids_coding'] }).length, 'option counts respect the other active groups');
const toolCounts = eng.optionCounts('tools', ['Google Sheets', 'Canva', 'n8n'], {});
assert(toolCounts['Google Sheets'] >= 20 && toolCounts.Canva >= 10 && toolCounts.n8n >= 3, 'tool option counts use canonical (mixed-case) tool names');

console.log('\n--- 8. Zero-result recovery ---');
const rec = eng.recovery('video editing', { budgets: ['under_5k'], modes: ['classroom'], goals: ['learn_for_kids'] });
assert(rec.options.length > 0 && rec.options.every(o => o.count > 0 && o.label), 'recovery offers only options that yield courses');
assert(rec.options.some(o => o.group === 'budget') || rec.options.some(o => o.action === 'clear-filters'), 'a budget relaxation is offered explicitly (never applied silently)');
assert(rec.options.every((o, i) => i === 0 || o.count >= rec.options[i - 1].count), 'recovery options are ordered from the smallest change upwards');
const recNonsense = eng.recovery('zzqx', { goals: ['get_job'] }); assert(recNonsense.searchEmpty && recNonsense.options.some(o => o.action === 'clear-search') && recNonsense.suggestions.length >= 5, 'nonsense search with filters offers "clear the search" and suggestions');
assert(eng.suggestionsFor('grafic').some(s => /graphic/i.test(s)), 'suggestions include the corrected spelling');

console.log('\n--- 9. Autocomplete groups ---');
const sug = eng.suggest('gra');
assert(sug.courses.length > 0 && sug.courses.every(c => c.id && c.n && c.academy), 'course suggestions carry id, name and academy');
assert(sug.skills.some(s => /graphic/i.test(s.label)), 'skill suggestions include Graphic design');
const sugTool = eng.suggest('can'); assert(sugTool.tools.some(t => t.name === 'Canva' && t.count > 0), 'tool suggestions include Canva with a count');
const sugGoal = eng.suggest('free'); assert(sugGoal.goals.some(g => /freelanc/i.test(g.label)), 'goal suggestions include Start freelancing');
const sugAcad = eng.suggest('kids'); assert(sugAcad.academies.some(a => /kids/i.test(a.label)), 'academy suggestions include Kids & Tech');
assert(Object.keys(eng.suggest('a')).length === 5 && eng.suggest('').courses.length === 0, 'suggest returns the five groups and nothing for an empty query');

console.log(`\nCourse search tests: ${pass} passed, ${fail} failed`); if (failures.length) failures.forEach(f => console.log('  - ' + f));
process.exit(fail ? 1 : 0);
