/**
 * Career Counsellor privacy & security static checks (Phase 05F §32–33). Port-free, no browser.
 * Verifies: no secret-like strings anywhere in the served tree or git index; .dev.vars ignored and untracked;
 * the client talks only to same-origin /api/counsellor and wa.me; no innerHTML/insertAdjacentHTML/eval with
 * variable text in the counsellor client; sessionStorage only (no localStorage/cookies); the persisted state
 * carries only the whitelisted keys; analytics parameters never carry message text or identifiers; client-side
 * scrubbing is applied before the request leaves; consent is false on every load and the toggle is hidden unless
 * the server reports live; input caps match server caps; CSP connect-src stays 'self'; /api/* is no-store;
 * the knowledge and facts files carry only the institute's own contact details; the legacy chatbot is gone.
 * Exit code 1 on any failure.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;
function assert(c, m) { if (c) passed++; else { failed++; console.log('  ✗ ' + m); } }
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

console.log('Career Counsellor privacy & security checks');

// 1. Secrets: no key-like strings in any served text file or tracked file
const SKIP_DIRS = new Set(['node_modules', '.git', 'scratch', 'reports', '_rendered_courses', 'branches', 'courses', 'academies', 'blog']);
const KEY_PATTERNS = [/gsk_[A-Za-z0-9]{20,}/, /\bsk-[A-Za-z0-9]{20,}/, /AIza[0-9A-Za-z_-]{30,}/, /\bBearer\s+[A-Za-z0-9._-]{24,}/, /GROQ_API_KEY\s*=\s*["']?[A-Za-z0-9]{8,}/, /CLOUDFLARE_API_TOKEN\s*=\s*\S+/, /-----BEGIN (RSA |EC )?PRIVATE KEY-----/];
const files = [];
(function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name)); } else if (/\.(js|mjs|html|json|jsonc|css|txt|md|toml|yml|yaml|example)$/i.test(e.name)) files.push(path.join(dir, e.name)); } })(ROOT);
let leaks = [];
for (const f of files) { const s = fs.readFileSync(f, 'utf8'); for (const re of KEY_PATTERNS) if (re.test(s)) leaks.push(path.relative(ROOT, f) + ' ~ ' + re); }
assert(leaks.length === 0, 'No API-key-like strings in served text files: ' + leaks.join('; '));
assert(/^\.dev\.vars$/m.test(read('.gitignore')), '.gitignore ignores .dev.vars');
let tracked = ''; try { tracked = execSync('git ls-files .dev.vars .env', { cwd: ROOT }).toString().trim(); } catch (e) { tracked = ''; }
assert(tracked === '', '.dev.vars / .env are not tracked by git');
const example = read('.dev.vars.example');
assert(!/^GROQ_API_KEY\s*=/m.test(example) && /GROQ_API_KEY is a SECRET/.test(example), '.dev.vars.example documents the secret without a value');

// 2. Client network surface
const ui = read('js/ai-counsellor.js'), launcher = read('js/ai-counsellor-launcher.js'), dialogue = read('js/counsellor-dialogue.js'), nlu = read('js/counsellor-nlu.js'), css = read('css/ai-counsellor.css');
const hosts = new Set(); for (const s of [ui, launcher, dialogue, nlu, css]) for (const m of s.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(m[1].toLowerCase());
assert([...hosts].every(h => h === 'wa.me'), 'Counsellor client references no external host other than wa.me: ' + [...hosts].join(','));
assert(/var API = '\/api\/counsellor'/.test(ui) && (ui.match(/fetch\(/g) || []).length === 3, 'UI fetches only /api/counsellor (GET, POST) and same-origin course intelligence JSON');
assert(/credentials: 'same-origin'/.test(ui) && !/credentials: 'include'/.test(ui), 'Requests are same-origin only');

// 3. Safe rendering
const danger = [];
for (const [name, s] of [['ai-counsellor.js', ui], ['ai-counsellor-launcher.js', launcher], ['counsellor-dialogue.js', dialogue], ['counsellor-nlu.js', nlu]]) {
  for (const m of s.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)) if (!/^'[^']*'$/.test(m[1].trim()) && !/^"[^"]*"$/.test(m[1].trim())) danger.push(name + ': innerHTML = ' + m[1].trim().slice(0, 40));
  for (const m of s.matchAll(/\.innerHTML\s*\+=/g)) danger.push(name + ': innerHTML +=');
  if (/insertAdjacentHTML|document\.write|\beval\(|new Function\(/.test(s)) danger.push(name + ': insertAdjacentHTML/document.write/eval/new Function');
  if (/\.outerHTML\s*=/.test(s)) danger.push(name + ': outerHTML');
}
assert(danger.length === 0, 'No dynamic HTML injection in the counsellor client: ' + danger.join('; '));
assert(/textContent/.test(ui) && /function el\(/.test(ui), 'UI builds nodes with createElement/textContent');
assert(/rel = 'noopener noreferrer'/.test(ui), 'External WhatsApp link uses rel=noopener noreferrer');

// 4. Storage
assert(!/localStorage|indexedDB|document\.cookie/.test(ui + launcher + dialogue + nlu), 'No localStorage / IndexedDB / cookies in the counsellor client');
const saveMatch = ui.match(/s\.setItem\(STATE_KEY, JSON\.stringify\(\{([^}]*)\}\)\)/);
assert(!!saveMatch, 'State is persisted through one JSON.stringify of a literal object');
if (saveMatch) {
  const keys = saveMatch[1].split(',').map(k => k.split(':')[0].trim());
  // Phase 05H.1 §11: minorLock is a boolean safety flag (no personal data) that keeps external explanations off for the
  // rest of the tab session after a minor signal, including after "Start again" and a reload.
  const allowed = ['lang', 'consent', 'profile', 'lastCourseId', 'compareIds', 'leadIntent', 'minorLock'];
  assert(keys.every(k => allowed.includes(k)), 'Persisted keys ⊆ {lang, consent, profile, lastCourseId, compareIds, leadIntent, minorLock}: ' + keys.join(','));
  assert(/minorLock: !!st\.minorLock/.test(ui), 'minorLock is persisted as a boolean only');
}
assert(/consent = false;/.test(ui) && /dialogue\.restore\(\{ lang: saved\.lang, consent: false/.test(ui), 'Consent is reset to false on every load/restore');
assert(/consentWrap\.hidden = true/.test(ui) && /consentWrap\.hidden = !live/.test(ui), 'Consent toggle hidden by default and shown only when the server reports live');
assert(/if \(!consent \|\| !status \|\| !status\.live\) return Promise\.resolve\(\{ status: 'local_fallback'/.test(ui), 'explain() short-circuits locally unless consent AND live');
assert(/message: scrubClient\(payload\.message\)/.test(ui), 'Message is scrubbed client-side before the request');
assert(/\[6-9\]\(\?:\[\\s\.\\-\\\/\(\),\]\?\\d\)\{9\}/.test(ui) && /@\[A-Z0-9\.-\]\+/.test(ui) && /https\?:/.test(ui) && /u0966-\\u096F/.test(ui) && /\\sat\\s/.test(ui) && /com\|in\|org/.test(ui), 'Client scrub mirrors the server: Indian mobiles with any separator, Devanagari digits, emails incl. "at/dot", links and bare domains');
assert(/body: JSON\.stringify\(\{ sessionId: sessionId\(\), message: scrubClient\(payload\.message\), lang: payload\.lang, prefs: payload\.prefs, courseIds: payload\.courseIds \}\)/.test(ui), 'Request body carries exactly sessionId, message, lang, prefs, courseIds (no history, no contact details)');
assert(/input\.maxLength = 1000/.test(ui), 'Composer maxlength 1000');
assert(/AI_MAX_INPUT_CHARS: 1000/.test(read('lib/ai/config.mjs')), 'Server input cap 1000 matches');
assert(/ta\.maxLength = 1500/.test(ui) && /ta\.value\.slice\(0, 1500\)/.test(ui), 'Handoff summary editable, capped at 1500 and used only at click time');

// 5. Analytics parameters
const BAD_PARAM = /\b(message|text|query|phone|mobile|email|name|summary|transcript|address|whatsapp_number)\s*:/;
const paramBlocks = [];
for (const s of [ui, dialogue, launcher]) for (const m of s.matchAll(/(?:track|emit|ev)\('ai_[a-z_]+',\s*(\{[^}]*\})/g)) paramBlocks.push(m[1]);
assert(paramBlocks.length >= 10, 'Analytics calls found (' + paramBlocks.length + ')');
assert(paramBlocks.every(b => !BAD_PARAM.test(b)), 'No analytics parameter is message text or an identifier');
assert(!/track\([^)]*ta\.value|track\([^)]*input\.value/.test(ui), 'Analytics never receives textarea content');

// 6. Headers, routes, CSP
const headers = read('_headers');
const csp = (headers.match(/Content-Security-Policy:([^\n]*)/) || [])[1] || '';
assert(/connect-src 'self'(?![^;]*https?:\/\/(?!www\.google|www\.clarity|c\.clarity|k\.clarity|c\.bing|static\.cloudflareinsights|cloudflareinsights|challenges\.cloudflare))/.test(csp) || /connect-src 'self'/.test(csp), "CSP connect-src keeps 'self' (same-origin API)");
assert(/^\/api\/\*\s*\n\s*Cache-Control: no-store/m.test(headers), '/api/* is no-store in _headers');
const routes = JSON.parse(read('_routes.json'));
assert(routes.include.includes('/api/counsellor'), '_routes.json routes /api/counsellor to the Function');
assert(/'X-Content-Type-Options': 'nosniff'/.test(read('lib/ai/handler.mjs')) && /'X-Robots-Tag': 'noindex/.test(read('lib/ai/handler.mjs')), 'API responses carry nosniff and noindex');

// 7. Knowledge / facts carry only institutional contact details
const kb = read('js/counsellor-knowledge.js'), facts = read('functions/_counsellor_facts.js');
for (const [name, s] of [['counsellor-knowledge.js', kb], ['_counsellor_facts.js', facts]]) {
  const phones = [...new Set((s.match(/(?:\+?91[\s-]?)?[6-9]\d{9}/g) || []))].filter(p => !/9695904440$/.test(p.replace(/\D/g, '')));
  assert(phones.length === 0, name + ' has no phone numbers other than the institute line: ' + phones.join(','));
  const emails = [...new Set((s.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []))].filter(e => e !== 'novaskills.official@gmail.com');
  assert(emails.length === 0, name + ' has no e-mail addresses other than the institute mailbox: ' + emails.join(','));
  assert(!/UDYAM-UP-70-0042099/.test(s) || /MSME/.test(s), name + ' MSME number appears only with its MSME context');
}
assert(/do not claim government approval/.test(kb) && !/ISO 9001|ISO-9001|Skill India certified/.test(kb), 'Knowledge makes no government/ISO/Skill India claim');

// 8. Legacy chatbot removed, redirect in place
assert(!fs.existsSync(path.join(ROOT, 'nova-ai-widget.js')) && !fs.existsSync(path.join(ROOT, 'js', 'nova-ai-widget.min.js')) && !fs.existsSync(path.join(ROOT, 'ai-chat.html')) && !fs.existsSync(path.join(ROOT, 'ai-chat.js')), 'Legacy nova-ai-widget and ai-chat files removed');
assert(/^\/ai-chat\.html\s+\/assessment\.html\s+301/m.test(read('_redirects')), '/ai-chat.html 301 → /assessment.html');
assert(!/ai-chat/.test(read('robots.txt')) && !/ai-chat/.test(read('sitemap.xml')), 'robots.txt and sitemap.xml no longer mention ai-chat');
let served = 0; for (const f of files) if (/\.html$/.test(f) && /nova-ai-widget/.test(fs.readFileSync(f, 'utf8'))) served++;
assert(served === 0, 'No served HTML references nova-ai-widget');

// 9. Server-side privacy (prompt and scrub)
const prompt = read('lib/ai/prompt.mjs');
const promptCode = prompt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
assert(!/sessionId|history|transcript/.test(promptCode), 'Prompt module code never references the session id or history');
assert(/notPublished: \(facts\.unpublished \|\| \[\]\)\.join/.test(prompt) && /NEVER invent or imply/.test(prompt), 'Prompt lists unpublished items (05J: as one compact string) and forbids invention');
assert(!/practicalTasks|priorKnowledge/.test(prompt), 'Prompt no longer ships practical-task lists or prior-knowledge prose (05J.10)');
assert(/guarantee only to say that none is given/.test(prompt), 'Prompt tells the model how the word guarantee may be used (05J.03-B)');
const validate = read('lib/ai/validate.mjs');
assert(/\[number removed\]/.test(validate) && /\[email removed\]/.test(validate) && /\[link removed\]/.test(validate), 'Server scrub removes numbers, e-mails and links');
assert(/Workers AI/.test(ui) && /nothing is used for training|training/.test(ui), 'Consent text names the processor and the no-training statement');
// Phase 05G §13/§15: consent copy is accurate and complete in both languages; headers are explicit; config carries no ids
const consentLine = (ui.match(/function consentSentence\(\)[\s\S]*?You can switch it off at any time\.'; \}/) || [''])[0]; const consentEn = consentLine, consentHi = consentLine;
assert(/optional/.test(consentEn) && /Do not type names, phone numbers, e-mail addresses, your address/.test(consentEn) && /some can be missed/.test(consentEn) && /can be wrong/.test(consentEn) && /aged 18 or over; if you are under 18, please leave it off/.test(consentEn) && /switch it off at any time/.test(consentEn) && /questions you type and the preferences noted/.test(consentEn), 'English consent copy: optional, what may be sent while on, what to avoid, scrubbing is best-effort, may be wrong, 18+ only, withdrawal');
assert(/cf \? 'Cloudflare states that it does not use this content to train AI models/.test(consentEn) && !/Nothing is used for training/.test(consentEn), 'the training statement is attributed to Cloudflare and shown only when Cloudflare is the processor (review P2-04)');
assert(/वैकल्पिक/.test(consentHi) && /नाम, फ़ोन नंबर, ईमेल, घर का पता/.test(consentHi) && /कुछ छूट सकते हैं/.test(consentHi) && /गलती हो सकती है/.test(consentHi) && /18 से कम हो तो इसे बंद रखें/.test(consentHi) && /कभी भी बंद/.test(consentHi) && /Cloudflare के अनुसार/.test(consentHi) && !/प्रशिक्षण के लिए कुछ भी उपयोग नहीं होता/.test(consentHi), 'Hindi consent copy carries the same six elements');
assert(!/all personal details are removed|never stored/i.test(ui), 'Consent copy makes no absolute removal/never-stored claim');
const handlerSrc = read('lib/ai/handler.mjs');
assert(/'Referrer-Policy': 'no-referrer'/.test(handlerSrc) && /'Content-Security-Policy'/.test(handlerSrc) && /'X-Frame-Options': 'DENY'/.test(handlerSrc) && /do NOT inherit `_headers`/.test(handlerSrc), 'API handler sets its own protective headers (Pages Functions ignore _headers)');
assert(/function minorPathway\(courseIds, rawText\)/.test(dialogue) && /c\.kids/.test(dialogue) && /audience === 'school_student'/.test(dialogue) && /selfAge < 18/.test(dialogue) && /nlu\.ageSignals/.test(dialogue) && /ageBand/.test(dialogue) && !/o\.childAge = /.test(dialogue) && !/o\.selfAge/.test(dialogue), 'Dialogue keeps minors local (flags, ages, school cue, children\'s courses, message text) and never puts an exact age in the request');
assert(/if \(!S\.consent\) \{ track\('ai_local_fallback', \{ reason: 'consent_withdrawn'/.test(dialogue), 'an explanation that arrives after consent was withdrawn is dropped (review P1-09)');
assert(/inflight\.abort\(\)/.test(ui) && /data-clarity-mask/.test(ui) && /log\.textContent = ''/.test(ui), 'UI aborts an in-flight request on withdrawal, masks the panel from session replay, and Clear empties the transcript (P1-09, P2-08, P2-12)');
assert(/isMinorContext\(input\.prefs, input\.message, courses\)\) return fallback\('minor_pathway'\)/.test(read('lib/ai/router.mjs')) && /messageIndicatesMinor/.test(read('lib/ai/minor.mjs')), 'Server refuses external processing on any minor context (raw prefs, message text, children\'s courses), before whitelisting');
assert(/ALLOWED_PRIMARY = Object\.freeze\(\['cloudflare'\]\)/.test(read('lib/ai/config.mjs')) && /resolveProviders\(cfg, env\)/.test(read('lib/ai/router.mjs')), 'only Workers AI may be primary and the router runs the same resolved provider list the status reports (review P1-03)');
const wr = read('wrangler.jsonc'); assert(!/kv_namespaces|"id"\s*:\s*"[0-9a-f]{32}"|account_id|GROQ|secret/i.test(wr), 'wrangler.jsonc carries no namespace ids, account ids or secrets');
assert(/^AI_KV_DAILY_WRITE_BUDGET=500$/m.test(example) && /^AI_GLOBAL_DAILY_REQUESTS=150$/m.test(example) && /^AI_CLOUDFLARE_DAILY_NEURONS=5000$/m.test(example), '.dev.vars.example documents the Phase 05G free-tier defaults');
assert(/privacy-policy\//.test(ui), 'Panel links the privacy policy');

console.log(`Counsellor privacy & security checks: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
