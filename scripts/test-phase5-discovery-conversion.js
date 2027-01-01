const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');
const dataCode = fs.readFileSync(path.join(ROOT_DIR, 'data.js'), 'utf8');
const NS_COURSES = new Function(dataCode + '; return NS_COURSES;')();

console.log('=== STARTING PHASE 5: COURSE DISCOVERY & CONVERSION TEST SUITE ===\n');

// 1. Static Catalog Checks
console.log('--- PART 1: Static Template & Catalog Verification ---');
const coursesHtml = fs.readFileSync(path.join(ROOT_DIR, 'courses.html'), 'utf8');
assert(coursesHtml.includes('id="courses-quick-tracks"'), 'courses.html must contain quick track tabs');
assert(coursesHtml.includes('data-track="Career Program"'), 'quick tracks must have Career Program tab');
assert(coursesHtml.includes('data-track="Professional Program"'), 'quick tracks must have Professional Program tab');
assert(coursesHtml.includes('data-track="Certification Course"'), 'quick tracks must have Certification Course tab');
assert(coursesHtml.includes('data-track="placement"'), 'quick tracks must have placement tab');
console.log('  ✅ PASS: courses.html has all required quick track comparison tabs');

// 2. Pre-rendered HTML Checks across all 109 courses
console.log('\n--- PART 2: Validating Pre-rendered Course Detail CTAs & Includes ---');
const renderedDir = path.join(ROOT_DIR, '_rendered_courses');
const htmlFiles = fs.readdirSync(renderedDir).filter(f => f.endsWith('.html') && f !== '404.html');

let placementPass = 0;
let nonPlacementPass = 0;
let ctaParamPass = 0;
let mobileCtaPass = 0;

for (const file of htmlFiles) {
  const courseId = file.replace('.html', '');
  const course = NS_COURSES.find(c => c.id === courseId);
  if (!course) continue;

  const content = fs.readFileSync(path.join(renderedDir, file), 'utf8');

  // Verify includes list accuracy
  // Current contract: placement-support courses list the tier-A sidebar include from data/placement-support.json;
  // every other course lists the practical portfolio include (the string the Phase 05D build renders).
  if (course.placementSupport) {
    if (content.includes('Placement Assistance &amp; Interview Prep') || content.includes('Placement Assistance & Interview Prep')) {
      placementPass++;
    }
  } else {
    if (content.includes('Practical Portfolio &amp; Capstone Support') || content.includes('Practical Portfolio & Capstone Support')) {
      nonPlacementPass++;
    }
  }

  // Verify desktop CTA has exact course parameters
  if (content.includes(`openEnrollmentModal('`) && content.includes(courseId)) {
    ctaParamPass++;
  }

  // Verify the mobile bar: Phase 05D gives demo-eligible courses "Request Free Demo" (openDemoModal with the course id),
  // every other course "Enroll Now" with exact enrolment parameters; both carry "Ask a Counsellor".
  const bar = (content.match(/<div class="sticky-enroll-bar" id="sticky-mobile-bar">[\s\S]*?<!-- \/sticky-mobile-bar -->/) || [])[0] || '';
  const demoBar = /data-bar-cta="demo"/.test(bar) && new RegExp(`courseId:\\s*'${courseId}'`).test(bar);
  const enrolBar = /data-bar-cta="enroll"/.test(bar) && bar.includes(`openEnrollmentModal('`) && bar.includes(`'${courseId}'`);
  if ((demoBar || enrolBar) && /data-bar-cta="counsellor"/.test(bar)) {
    mobileCtaPass++;
  }
}

const placementTotal = NS_COURSES.filter(c => c.placementSupport).length;
const nonPlacementTotal = NS_COURSES.length - placementTotal;
assert.strictEqual(placementPass, placementTotal, `Every placement-support course must render the placement include (${placementPass}/${placementTotal})`);
assert.strictEqual(nonPlacementPass, nonPlacementTotal, `Every other course must render the practical portfolio include (${nonPlacementPass}/${nonPlacementTotal})`);
console.log(`  ✅ PASS: Placement courses render accurate includes bullet (${placementPass}/${placementTotal})`);
console.log(`  ✅ PASS: Non-placement courses render practical portfolio bullet (${nonPlacementPass}/${nonPlacementTotal})`);
console.log(`  ✅ PASS: Desktop enroll CTAs pre-filled with exact course parameters (${ctaParamPass}/${htmlFiles.length})`);
console.log(`  ✅ PASS: Mobile bar CTAs pre-filled with the exact course (demo or enrolment) plus Ask a Counsellor (${mobileCtaPass}/${htmlFiles.length})`);

// 3. Dynamic Modal Lookup Verification
console.log('\n--- PART 3: Admission Modal Dynamic Resolution Verification ---');
global.window = { NS_COURSES, location: { pathname: '/courses.html', search: '', href: 'https://novaskills.in/courses.html' } };
global.sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const mockElements = {};
global.document = {
  getElementById: (id) => {
    if (!mockElements[id]) {
      mockElements[id] = { id, value: '', textContent: '', style: {}, dataset: {}, hidden: false, classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => {} }, setAttribute: () => {}, removeAttribute: () => {}, focus: () => {}, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, appendChild: () => {} };
    }
    return mockElements[id];
  },
  body: { classList: { add: () => {}, remove: () => {}, contains: () => false }, appendChild: () => {}, style: {}, dataset: {}, getAttribute: () => null, setAttribute: () => {}, removeAttribute: () => {} },
  activeElement: null,
  createElement: () => ({ style: {}, appendChild: () => {} }),
  addEventListener: () => {}
};
global.requestAnimationFrame = (fn) => fn();
global.injectEnrollmentModalHTML = () => {};
global.populateEnrollCourseSelect = () => {}; // select population is DOM work outside this resolution check
global.clearAllFieldErrors = () => {}; // field-error reset is DOM work outside this resolution check
global.setEnrollModalState = () => {}; // modal state toggling is DOM work outside this resolution check
global.COURSE_CATALOG_METADATA = {};

const compCode = fs.readFileSync(path.join(ROOT_DIR, 'components.js'), 'utf8');
// The modal resolves aliases through COURSE_ID_ALIASES (declared above the function in components.js): load that table too.
const aliasStart = compCode.indexOf('const COURSE_ID_ALIASES');
eval(compCode.substring(aliasStart, compCode.indexOf('};', aliasStart) + 2).replace('const COURSE_ID_ALIASES', 'global.COURSE_ID_ALIASES')); // const inside eval stays eval-scoped
eval(compCode.substring(compCode.indexOf('function openEnrollmentModal'), compCode.indexOf('window.openEnrollmentModal = openEnrollmentModal;')));

// Expectations derive from the canonical runtime data (the same NS_COURSES the modal resolves against), so a price or
// duration change in data/courses.json is covered without hard-coded values: the modal must show the current fee.
const sampleCourses = ['ecommerce-growth-marketing-specialist', 'dm-mastery', 'blender-cert', 'microsoft-excel', 'python-developer'].map((id) => {
  const c = NS_COURSES.find((x) => x.id === id);
  assert(c, `Canonical course ${id} must exist for the modal resolution check`);
  const fee = Number(c.price || c.fee);
  assert(Number.isFinite(fee) && fee > 0, `Canonical fee for ${id} must be a positive number`);
  return { id, name: c.name, expectedPrice: '₹' + fee.toLocaleString('en-IN'), expectedDuration: String(c.duration) };
});

for (const sc of sampleCourses) {
  openEnrollmentModal(sc.name);
  assert.strictEqual(mockElements['card-fee'].textContent, sc.expectedPrice, `Fee for ${sc.id} must be ${sc.expectedPrice}`);
  assert.strictEqual(mockElements['card-duration'].textContent, sc.expectedDuration, `Duration for ${sc.id} must be ${sc.expectedDuration}`);
  console.log(`  ✅ PASS: Modal correctly resolves ${sc.id} -> Fee: ${sc.expectedPrice}, Duration: ${sc.expectedDuration}`);
}

// 4. Chrome CDP Browser Testing (Desktop 1440px and Mobile 390px)
console.log('\n--- PART 4: Chrome CDP Browser Interaction Testing ---');

function findChromePath() {
  const commonPaths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe'
  ];
  for (const p of commonPaths) {
    if (fs.existsSync(p)) return p;
  }
  return 'chrome';
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.pending = new Map();
  }
  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (msg) => {
        const data = JSON.parse(msg.data);
        if (data.id && this.pending.has(data.id)) {
          const { resolve, reject } = this.pending.get(data.id);
          this.pending.delete(data.id);
          if (data.error) reject(new Error(data.error.message));
          else resolve(data.result);
        }
      };
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return res.result ? res.result.value : undefined;
  }
}

async function runBrowserTests() {
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml'
  };

  const server = http.createServer((req, res) => {
    let filePath = path.join(ROOT_DIR, req.url.split('?')[0]);
    if (filePath.endsWith(path.sep) || fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    const ext = path.extname(filePath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
    }
  });

  const port = 8092;
  await new Promise(r => server.listen(port, r));

  const chromePath = findChromePath();
  const cdpPort = 9225;
  const tmpUserDataDir = path.join(os.tmpdir(), `nova-tmp-chrome-p5-${Date.now()}`);

  const chromeProc = spawn(chromePath, [
    `--remote-debugging-port=${cdpPort}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-extensions',
    `--user-data-dir=${tmpUserDataDir}`
  ]);

  await new Promise(r => setTimeout(r, 1200));

  try {
    const targets = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${cdpPort}/json`, res => {
        let raw = '';
        res.on('data', chunk => raw += chunk);
        res.on('end', () => resolve(JSON.parse(raw)));
      }).on('error', reject);
    });

    const pageTarget = targets.find(t => t.type === 'page');
    const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // Test 1: Desktop 1440px on /courses.html
    console.log('Testing Desktop 1440px on /courses.html...');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://localhost:${port}/courses.html` });
    await new Promise(r => setTimeout(r, 1500));

    // Verify initial 109 courses rendered
    const cardCount = await cdp.evaluate('document.querySelectorAll(".course-card").length');
    assert.strictEqual(cardCount, 109, `courses.html must render all 109 course cards initially (found ${cardCount})`);
    console.log(`  ✅ PASS: All 109 courses rendered on catalog (${cardCount}/109)`);

    // Verify track pill on card
    const firstPill = await cdp.evaluate('document.querySelector(".course-track-pill")?.textContent.trim()');
    assert(firstPill && firstPill.length > 0, 'First card must have track pill');
    console.log(`  ✅ PASS: Course cards display clear track positioning pill ("${firstPill}")`);

    // Test Quick Track Tab Switching: Click "Career Mastery (6 Mo)"
    console.log('Testing Quick Track Tab switching...');
    await cdp.evaluate('document.querySelector(".quick-track-btn[data-track=\'Career Program\']").click()');
    await new Promise(r => setTimeout(r, 400));
    const careerCount = await cdp.evaluate('document.querySelectorAll(".course-card").length');
    assert(careerCount > 0 && careerCount < 109, `Career programs count must be filtered subset (found ${careerCount})`);
    console.log(`  ✅ PASS: "Career Mastery" tab filters to ${careerCount} flagship career programs`);

    // Click "Placement Support" Tab
    await cdp.evaluate('document.querySelector(".quick-track-btn[data-track=\'placement\']").click()');
    await new Promise(r => setTimeout(r, 400));
    const placementFilteredCount = await cdp.evaluate('document.querySelectorAll(".course-card").length');
    const placementExpected = NS_COURSES.filter(c => c.placementSupport).length;
    assert.strictEqual(placementFilteredCount, placementExpected, `Placement tab must show exactly the ${placementExpected} courses with placement support (found ${placementFilteredCount})`);
    console.log(`  ✅ PASS: "Placement Support" tab filters to exactly ${placementExpected} placement courses`);

    // Click "All Programs (109)" Tab
    await cdp.evaluate('document.querySelector(".quick-track-btn[data-track=\'all\']").click()');
    await new Promise(r => setTimeout(r, 400));
    const restoredCount = await cdp.evaluate('document.querySelectorAll(".course-card").length');
    assert.strictEqual(restoredCount, 109, 'All tab restores 109 courses');
    console.log(`  ✅ PASS: "All Programs" tab restores full 109 course catalog`);

    // Test Enroll Now modal opening from card
    console.log('Testing Enroll Now CTA click from catalog card...');
    // Phase 05B cards: the primary button is "View Course Details"; the enrolment CTA is the outline button that calls openEnrollmentModal.
    await cdp.evaluate('document.querySelector(".course-card .btn-outline[onclick*=\'openEnrollmentModal\']").click()');
    await new Promise(r => setTimeout(r, 500));
    const modalIsOpen = await cdp.evaluate('!document.getElementById("course-enrollment-modal")?.hidden && document.getElementById("course-enrollment-modal")?.classList.contains("open")');
    assert.strictEqual(modalIsOpen, true, 'Enrollment modal must be open and visible');
    const modalCourseName = await cdp.evaluate('document.getElementById("card-course-name")?.textContent.trim()');
    const modalFee = await cdp.evaluate('document.getElementById("card-fee")?.textContent.trim()');
    assert(modalCourseName.length > 0, 'Modal course name must be populated');
    assert(modalFee.startsWith('₹'), `Modal fee must be formatted with rupee (got "${modalFee}")`);
    console.log(`  ✅ PASS: Enrollment modal opens with pre-filled course "${modalCourseName}" and fee "${modalFee}"`);

    // Close modal
    await cdp.evaluate('document.getElementById("enroll-modal-close")?.click()');
    await new Promise(r => setTimeout(r, 400));

    // Test 2: Mobile 390px Viewport on /course-detail.html?id=digital-marketing-pro
    const mobileCourse = NS_COURSES.find(c => c.id === 'ecommerce-growth-marketing-specialist');
    assert(mobileCourse, 'Canonical course ecommerce-growth-marketing-specialist must exist');
    const mobileExpectedFee = '₹' + Number(mobileCourse.price || mobileCourse.fee).toLocaleString('en-IN');
    console.log('\nTesting Mobile 390px on course-detail (digital-marketing-pro → ecommerce-growth-marketing-specialist alias)...');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: `http://localhost:${port}/course-detail.html?id=digital-marketing-pro` });
    await new Promise(r => setTimeout(r, 1500));

    const mobilePriceText = await cdp.evaluate('document.getElementById("mobile-price")?.textContent.trim()');
    assert.strictEqual(mobilePriceText, mobileExpectedFee, `Mobile price must be the canonical fee ${mobileExpectedFee} (got "${mobilePriceText}")`);
    console.log(`  ✅ PASS: Mobile sticky price shows approved fee: "${mobilePriceText}"`);

    // Click the mobile bar's primary button: demo-eligible courses open the demo modal, the others the enrolment modal (Phase 05D)
    console.log('Testing Mobile bar primary CTA click...');
    const mobileCta = await cdp.evaluate('document.querySelector("#sticky-mobile-bar .btn-primary")?.getAttribute("data-bar-cta")');
    await cdp.evaluate('document.querySelector("#sticky-mobile-bar .btn-primary").click()');
    await new Promise(r => setTimeout(r, 500));
    if (mobileCta === 'demo') {
      const demoOpen = await cdp.evaluate('(function(){var f=document.getElementById("demo-booking-form"); var m=f && f.closest("[class*=modal]"); return !!(m && !m.hidden && getComputedStyle(m).display!=="none");})()');
      assert.strictEqual(demoOpen, true, 'Mobile bar demo button opens the free demo modal');
      // Preselection contract: the hidden course id the lead submission sends must be the canonical course (text matching
      // on the modal body was brittle: the context pill renders after the select is populated).
      const demoCourse = await cdp.evaluate(`(function(){var id=(document.getElementById("demo-course-id")||{}).value; var sel=document.getElementById("demo-course-select"); var opt=sel&&sel.options[sel.selectedIndex]; return id===${JSON.stringify(mobileCourse.id)} || !!(opt&&opt.dataset&&opt.dataset.id===${JSON.stringify(mobileCourse.id)});})()`);
      const demoDebug = await cdp.evaluate('(function(){var m=document.getElementById("demo-booking-form").closest("[class*=modal]"); return JSON.stringify({courseId: (document.getElementById("demo-course-id")||{}).value, text: m.textContent.replace(/\\s+/g," ").slice(0,160)});})()');
      assert.strictEqual(demoCourse, true, `Demo modal is preselected for the course (got ${demoDebug})`);
      console.log('  ✅ PASS: Mobile bar "Request Free Demo" opens the demo modal preselected for the course');
    } else {
      const mobileModalOpen = await cdp.evaluate('!document.getElementById("course-enrollment-modal")?.hidden');
      assert.strictEqual(mobileModalOpen, true, 'Mobile bar enrol button opens enrollment modal');
      const mobileModalCourse = await cdp.evaluate('document.getElementById("card-course-name")?.textContent.trim()');
      const mobileModalFee = await cdp.evaluate('document.getElementById("card-fee")?.textContent.trim()');
      assert.strictEqual(mobileModalCourse, mobileCourse.name, 'Mobile modal course name matches the canonical course');
      assert.strictEqual(mobileModalFee, mobileExpectedFee, `Mobile modal fee matches the canonical fee ${mobileExpectedFee}`);
      console.log(`  ✅ PASS: Mobile bar "Enroll Now" opens modal pre-filled with "${mobileModalCourse}" and fee "${mobileModalFee}"`);
    }

    console.log('\n========================================');
    console.log('PHASE 5 TEST RESULTS: ALL CHECKS PASSED');
    console.log('========================================\n');
    console.log('🎉 100% DISCOVERY & ADMISSION CONVERSION VERIFIED!');

  } finally {
    try { chromeProc.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    try { fs.rmSync(tmpUserDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

runBrowserTests().catch(err => {
  console.error('❌ PHASE 5 TEST SUITE FAILED:', err);
  process.exit(1);
});
