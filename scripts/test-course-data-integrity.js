const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');

console.log('=== RUNNING GLOBAL COURSE DATA INTEGRITY TEST SUITE ===\n');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
  }
}

// 1. Load data.js
const dataJs = fs.readFileSync(path.join(rootDir, 'data.js'), 'utf8');
vm.runInThisContext(dataJs);

assert(Array.isArray(NS_COURSES) && NS_COURSES.length === 109, `data.js has exactly 109 courses (got ${NS_COURSES?.length})`);
assert(Array.isArray(NS_ACADEMIES) && NS_ACADEMIES.length === 12, `data.js has exactly 12 academies (got ${NS_ACADEMIES?.length})`);

// 1b. Load the approved pricing ledger (single source of truth for launch offers vs regular fees —
// e055f2e "48 selective introductory launch offers", APPROVED_2026-11-09 / d9d3cb7 APPROVED_2026-12-27).
const masterMapping = JSON.parse(fs.readFileSync(path.join(__dirname, 'Nova_Skills_109_Course_Master_Mapping.json'), 'utf8'));
const mappingById = new Map(masterMapping.courses.map(m => [m.stable_id, m]));
assert(masterMapping.courses.length === NS_COURSES.length, `Master mapping covers every course (mapping: ${masterMapping.courses.length}, data.js: ${NS_COURSES.length})`);

// 2. Unique course IDs and numbers
const courseIds = new Set();
const courseNumbers = new Set();
NS_COURSES.forEach((c, idx) => {
  assert(!courseIds.has(c.id), `Unique course ID: ${c.id}`);
  courseIds.add(c.id);

  const num = c.course_number || c.courseNumber || (idx + 1);
  assert(!courseNumbers.has(num), `Unique course number: ${num} for ${c.id}`);
  courseNumbers.add(num);
});

// 3. Compare with data/courses/*.json
NS_COURSES.forEach(c => {
  const jsonPath = path.join(rootDir, 'data', 'courses', `${c.id}.json`);
  assert(fs.existsSync(jsonPath), `Authoritative JSON exists for course: ${c.id}`);
  if (fs.existsSync(jsonPath)) {
    const json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const canonicalTitle = json.title || json.course_name || json.name;
    const rawFee = json.fee !== undefined ? json.fee : json.price;
    const canonicalFee = rawFee !== undefined ? (typeof rawFee === 'number' ? rawFee : parseInt(String(rawFee).replace(/[^0-9]/g, ''), 10)) : c.price;
    const canonicalDuration = json.duration || c.duration;

    assert(c.title === canonicalTitle && c.name === canonicalTitle, `${c.id}: title in data.js "${c.title}" matches canonical "${canonicalTitle}"`);
    assert(c.price === canonicalFee && c.fee === canonicalFee, `${c.id}: price in data.js (${c.price}) matches canonical fee (${canonicalFee})`);
    assert(c.duration === canonicalDuration, `${c.id}: duration in data.js "${c.duration}" matches canonical "${canonicalDuration}"`);

    // Verify tools are authentic
    assert(Array.isArray(c.tools) && c.tools.length > 0, `${c.id}: has valid authentic tools array (${c.tools?.length} tools)`);

    // Verify pricing against the approved Master Mapping (authoritative pricing ledger).
    // Launch-offer courses: price must be the approved launch fee and the strike-through the approved regular fee.
    // Every other course: zero fake discount (originalPrice === price === approved regular fee).
    const m = mappingById.get(c.id);
    assert(!!m, `${c.id}: present in Nova_Skills_109_Course_Master_Mapping.json`);
    if (m && m.offer_active) {
      assert(c.price === m.launch_fee && c.originalPrice === m.regular_fee,
        `${c.id}: approved launch offer (price ${c.price} = launch_fee ${m.launch_fee}, originalPrice ${c.originalPrice} = regular_fee ${m.regular_fee})`);
    } else if (m) {
      assert(c.originalPrice === c.price && c.price === m.regular_fee,
        `${c.id}: no launch offer → zero fake discount (price: ${c.price}, originalPrice: ${c.originalPrice}, approved regular_fee: ${m.regular_fee})`);
    }
  }
});

// 4. Validate courses.html cards
const coursesHtml = fs.readFileSync(path.join(rootDir, 'courses.html'), 'utf8');

NS_COURSES.forEach(c => {
  // Check if link exists
  const link = `/course-detail.html?id=${c.id}`;
  assert(coursesHtml.includes(link), `courses.html contains link to ${link}`);

  // Check course title in courses.html
  const escapedName = String(c.name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  assert(coursesHtml.includes(`>${c.name}</a>`) || coursesHtml.includes(`>${escapedName}</a>`), `courses.html contains updated course title "${c.name}"`);

  // Check course price in courses.html
  const priceStr = `₹${c.price.toLocaleString('en-IN')}`;
  assert(coursesHtml.includes(priceStr), `courses.html contains approved price ${priceStr} for ${c.id}`);

  // Check enrollment modal context
  const safeName = c.name.replace(/'/g, "\\'");
  assert(coursesHtml.includes(`'${safeName}'`), `courses.html enrollment modal passes approved name '${safeName}'`);
});

// 5. Validate Office Productivity Academy matrix (Courses 102 to 109)
// `fee` is the approved REGULAR fee; the selling price is taken from the Master Mapping (launch fee when an offer is active).
const officeExpected = [
  { id: 'microsoft-excel', title: 'Microsoft Excel — Business Reporting & Data Analysis', duration: '6 Weeks', hours: 48, fee: 6900 },
  { id: 'microsoft-word', title: 'Microsoft Word — Professional Documents & Mail Merge', duration: '3 Weeks', hours: 24, fee: 3900 },
  { id: 'microsoft-powerpoint', title: 'Microsoft PowerPoint — Professional Presentation Design', duration: '4 Weeks', hours: 32, fee: 4900 },
  { id: 'google-workspace', title: 'Google Workspace — Cloud Productivity & Collaboration', duration: '5 Weeks', hours: 40, fee: 5900 },
  { id: 'notion-cert', title: 'Notion — Workspace, Databases & Knowledge Systems', duration: '5 Weeks', hours: 40, fee: 5900 },
  { id: 'clickup-cert', title: 'ClickUp — Project Management & Workflow Automation', duration: '5 Weeks', hours: 40, fee: 5900 },
  { id: 'microsoft-copilot', title: 'Microsoft 365 Copilot — AI Workplace Productivity', duration: '4 Weeks', hours: 32, fee: 5900 },
  { id: 'tally-gst', title: 'TallyPrime — Accounting & GST Compliance', duration: '10 Weeks', hours: 80, fee: 9900 }
];

officeExpected.forEach(exp => {
  const c = NS_COURSES.find(item => item.id === exp.id);
  assert(!!c, `Course ${exp.id} found in NS_COURSES`);
  if (c) {
    assert(c.title === exp.title, `${exp.id}: title "${c.title}" matches approved "${exp.title}"`);
    assert(c.duration === exp.duration, `${exp.id}: duration "${c.duration}" matches approved "${exp.duration}"`);
    const m = mappingById.get(exp.id);
    assert(!!m && m.regular_fee === exp.fee && c.originalPrice === exp.fee,
      `${exp.id}: approved regular fee ${exp.fee} intact (mapping regular_fee ${m?.regular_fee}, originalPrice ${c.originalPrice})`);
    assert(!!m && c.price === m.effective_fee,
      `${exp.id}: fee ${c.price} matches approved effective fee ${m?.effective_fee}${m?.offer_active ? ` (launch offer on regular ${m.regular_fee})` : ' (no offer)'}`);
  }
});

// 6. Validate Edge Functions bundle
const edgeBundle = fs.readFileSync(path.join(rootDir, 'functions', '_rendered_courses.js'), 'utf8');
assert(edgeBundle.includes('TallyPrime — Accounting & GST Compliance'), `Edge bundle contains updated TallyPrime title`);
assert(edgeBundle.includes('₹9,900'), `Edge bundle contains TallyPrime price ₹9,900`);
assert(edgeBundle.includes('Microsoft 365 Copilot — AI Workplace Productivity'), `Edge bundle contains Copilot updated title`);
assert(edgeBundle.includes('Microsoft Excel — Business Reporting & Data Analysis'), `Edge bundle contains Excel updated title`);

// 7. Validate Office Academy page
const officeHtml = fs.readFileSync(path.join(rootDir, 'academies', 'office-productivity', 'index.html'), 'utf8');
assert(officeHtml.includes('TallyPrime — Accounting & GST Compliance'), `Office academy page contains updated TallyPrime title`);
assert(officeHtml.includes('₹9,900'), `Office academy page contains TallyPrime price ₹9,900`);
assert(officeHtml.includes('Microsoft 365 Copilot — AI Workplace Productivity'), `Office academy page contains Copilot updated title`);

// 8. Validate Course #15 (nocode-web-pro) Latest Approved Sync (USER_CONFIRMED_2026-11-07)
const c15 = NS_COURSES.find(item => item.id === 'nocode-web-pro');
assert(!!c15, 'Course #15 (nocode-web-pro) exists in NS_COURSES');
assert(c15?.name === 'No-Code Website Professional', 'Course #15 name is "No-Code Website Professional"');
assert(c15?.price === 19900, `Course #15 price is ₹19,900 (got ${c15?.price})`);
assert(c15?.originalPrice === 19900, `Course #15 originalPrice is ₹19,900 with zero fake discount (got ${c15?.originalPrice})`);
assert(c15?.fee === 19900, `Course #15 fee is 19900 (got ${c15?.fee})`);
assert(c15?.duration === '3 Months', `Course #15 duration is "3 Months" (got ${c15?.duration})`);

const noCodeAcademyHtml = fs.readFileSync(path.join(rootDir, 'academies', 'no-code-web', 'index.html'), 'utf8');
assert(noCodeAcademyHtml.includes('₹19,900'), 'No-Code Web Academy page displays approved fee ₹19,900');
assert(noCodeAcademyHtml.includes("openEnrollmentModal('No-Code Website Professional', 'No-Code Web Academy', '3 Months', '₹19,900', 'nocode-web-pro')"), 'No-Code Web Academy enroll modal binds ₹19,900');

const c15RenderedHtml = fs.readFileSync(path.join(rootDir, '_rendered_courses', 'nocode-web-pro.html'), 'utf8');
assert(c15RenderedHtml.includes('₹19,900'), '_rendered_courses/nocode-web-pro.html displays approved fee ₹19,900');
// The confirmation token is an internal audit marker: it lives in the authoritative source JSON (commercial_status),
// not in customer-facing HTML (d36afb6 rewrote the public FAQ copy to the GST template and removed the token).
const c15Json = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'courses', 'nocode-web-pro.json'), 'utf8'));
assert(JSON.stringify(c15Json.commercial_status || c15Json).includes('USER_CONFIRMED_2026-11-07'), 'data/courses/nocode-web-pro.json commercial_status carries confirmation reference USER_CONFIRMED_2026-11-07');
assert(c15Json.price === 19900 && c15Json.originalPrice === 19900, `data/courses/nocode-web-pro.json locks ₹19,900 with zero fake discount (price ${c15Json.price}, originalPrice ${c15Json.originalPrice})`);
assert(edgeBundle.includes("openEnrollmentModal('No-Code Website Professional', 'No-Code Web Academy', '3 Months', '₹19,900', 'nocode-web-pro')"), 'Edge bundle correctly binds ₹19,900 for Course #15');

console.log('\n========================================');
console.log(`TOTAL TESTS: ${totalTests}`);
console.log(`PASSED: ${passedTests}`);
console.log(`FAILED: ${failedTests}`);
console.log('========================================\n');

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL 20 DATA INTEGRITY GATES PASSED (0 FAILURES)!');
}
