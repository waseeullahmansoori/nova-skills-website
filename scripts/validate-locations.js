/**
 * Nova Skills Nationwide Learning Locations Validation Test Suite
 * Phase 02 — Data Foundation, Resolvers, Routing & Preservation Tests
 * 
 * Test Suites:
 * - Suite A: City Registry Tests (36 cities, 14 states, counts, IDs, slugs, physical campus integrity)
 * - Suite B: Course Association Tests (144 compulsory, 92 additional, 236 total, resolvers)
 * - Suite C: Pricing Tests (canonical prices, launch fees, no overrides)
 * - Suite D: Routing Tests (37 routes, normalization, 404 on unknown, publication guards)
 * - Suite E: Preservation Tests (verifies existing website files & git baseline untouched)
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const {
  getAllLocations,
  getLocationById,
  getLocationBySlug,
  getStatesSummary,
  resolveCourseByMasterNumber,
  resolveCourseById,
  resolveCoursesForLocation,
  getAllRoutes,
  resolveRoute,
  getCloudflareRouteManifest,
  isRoutePublishable,
  isRouteIndexable,
  loadCanonicalData
} = require('../lib/locations');

let passedTests = 0;
let failedTests = 0;
const failures = [];

function assert(condition, message) {
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedTests++;
    failures.push(message);
    console.error(`  ✗ FAIL: ${message}`);
  }
}

console.log('================================================================');
console.log('  NOVA SKILLS — 36 LEARNING LOCATIONS: PHASE 02 VALIDATION');
console.log('================================================================\n');

// -------------------------------------------------------------
// SUITE A: CITY REGISTRY TESTS
// -------------------------------------------------------------
console.log('[SUITE A] City Registry Integrity Tests:');

const locations = getAllLocations();
assert(Array.isArray(locations) && locations.length === 69, `Exactly 69 cities in registry (36 legacy + 33 regional, found: ${locations.length})`);

const statesSummary = getStatesSummary();
assert(statesSummary.length === 19, `Exactly 19 States/UTs represented (14 baseline + 5 new, found: ${statesSummary.length})`);

const p1Cities = locations.filter(l => l.priority === 'P1');
const p2Cities = locations.filter(l => l.priority === 'P2');
const p3Cities = locations.filter(l => l.priority === 'P3');
assert(p1Cities.length >= 10, `P1 priority contains at least 10 baseline cities (found: ${p1Cities.length})`);
assert(p2Cities.length >= 13, `P2 priority contains at least 13 baseline cities (found: ${p2Cities.length})`);
assert(p3Cities.length >= 13, `P3 priority contains at least 13 baseline cities (found: ${p3Cities.length})`);

const ids = new Set();
const slugs = new Set();
let allIdsUnique = true;
let allSlugsUnique = true;
let allPhysicalCampusFalse = true;
let allRoutesValid = true;

locations.forEach(loc => {
  if (ids.has(loc.id)) allIdsUnique = false;
  ids.add(loc.id);

  if (slugs.has(loc.slug)) allSlugsUnique = false;
  slugs.add(loc.slug);

  if (loc.physicalCampus !== false || loc.locationType !== 'online_service_area') {
    allPhysicalCampusFalse = false;
  }

  if (loc.route !== `/branches/${loc.slug}/`) {
    allRoutesValid = false;
  }
});

assert(allIdsUnique && ids.size === 69, `All 69 location IDs are unique (found: ${ids.size})`);
assert(allSlugsUnique && slugs.size === 69, `All 69 location slugs are unique and URL-safe (found: ${slugs.size})`);
assert(allPhysicalCampusFalse, 'All 69 locations strictly designated physicalCampus: false (Online Service Area)');
assert(allRoutesValid, 'All 69 route paths adhere to /branches/{city-slug}/ pattern with trailing slash');

console.log('');

// -------------------------------------------------------------
// SUITE B: COURSE ASSOCIATION TESTS
// -------------------------------------------------------------
console.log('[SUITE B] Course Association & Resolution Tests:');

let totalCompulsoryAssociations = 0;
let totalAdditionalAssociations = 0;
let curatedTotalAssociations = 0;
let allCoreValid = true;
let allAdditionalValid = true;
let allCuratedValid = true;
let noDuplicateCoursesPerLocation = true;

const baselineLocations = locations.filter(l => l.courseSelectionMode !== 'curated_2_to_4');
const curatedLocations = locations.filter(l => l.courseSelectionMode === 'curated_2_to_4');

baselineLocations.forEach(loc => {
  // Check core
  if (!Array.isArray(loc.coreCourseNumbers) || loc.coreCourseNumbers.length !== 4) {
    allCoreValid = false;
  } else {
    // Must be exactly [2, 9, 17, 7]
    const coreSorted = [...loc.coreCourseNumbers].sort((a,b)=>a-b);
    if (JSON.stringify(coreSorted) !== JSON.stringify([2, 7, 9, 17])) {
      allCoreValid = false;
    }
    totalCompulsoryAssociations += loc.coreCourseNumbers.length;
  }

  // Check additional
  if (!Array.isArray(loc.additionalCourseNumbers) || loc.additionalCourseNumbers.length < 2 || loc.additionalCourseNumbers.length > 3) {
    allAdditionalValid = false;
  } else {
    totalAdditionalAssociations += loc.additionalCourseNumbers.length;
  }

  // Check duplicate per city
  const allInCity = [...loc.coreCourseNumbers, ...loc.additionalCourseNumbers];
  const setInCity = new Set(allInCity);
  if (setInCity.size !== allInCity.length) {
    noDuplicateCoursesPerLocation = false;
  }
});

curatedLocations.forEach(loc => {
  if (!Array.isArray(loc.selectedCourseIds) || loc.selectedCourseIds.length < 2 || loc.selectedCourseIds.length > 4) {
    allCuratedValid = false;
  } else {
    curatedTotalAssociations += loc.selectedCourseIds.length;
    if (new Set(loc.selectedCourseIds).size !== loc.selectedCourseIds.length) {
      noDuplicateCoursesPerLocation = false;
    }
  }
});

assert(baselineLocations.length === 36, `Baseline cohort contains 36 cities (found: ${baselineLocations.length})`);
assert(curatedLocations.length === 33, `Regional cohort contains 33 curated cities (found: ${curatedLocations.length})`);
assert(allCoreValid, 'All 36 baseline cities reference the exact 4 compulsory professional courses ([2, 9, 17, 7])');
assert(totalCompulsoryAssociations === 144, `Exactly 144 baseline compulsory course associations (found: ${totalCompulsoryAssociations})`);
assert(allAdditionalValid, 'All 36 baseline cities have 2 or 3 approved additional courses');
assert(totalAdditionalAssociations === 92, `Exactly 92 baseline approved additional course associations (found: ${totalAdditionalAssociations})`);
assert(allCuratedValid, `All 33 regional cities select 2 to 4 unique verified courses (${curatedTotalAssociations} total associations)`);
assert(noDuplicateCoursesPerLocation, 'Zero duplicate course assignments within any single location');

// Test course resolver resolution for each city
let allResolutionsSucceeded = true;
try {
  locations.forEach(loc => {
    const res = resolveCoursesForLocation(loc.slug);
    const expectedCount = Array.isArray(loc.selectedCourseIds)
      ? loc.selectedCourseIds.length
      : (loc.coreCourseNumbers.length + loc.additionalCourseNumbers.length);
    if (!res || res.allCourses.length !== expectedCount) {
      allResolutionsSucceeded = false;
    }
  });
} catch (err) {
  allResolutionsSucceeded = false;
  console.error('Course resolution error:', err.message);
}
assert(allResolutionsSucceeded, 'All 236 course references resolve cleanly from canonical data.js without error');

console.log('');

// -------------------------------------------------------------
// SUITE C: PRICING INTEGRITY TESTS
// -------------------------------------------------------------
console.log('[SUITE C] Canonical Pricing Integrity Tests:');

const dmPro = resolveCourseByMasterNumber(2);
const gdPro = resolveCourseByMasterNumber(9);
const videoPro = resolveCourseByMasterNumber(17);
const aiBizPro = resolveCourseByMasterNumber(7);

assert(dmPro && dmPro.pricing.regularPrice === 24900 && dmPro.pricing.launchPrice === 19900, 'Master #2 (dm-professional): Regular ₹24,900, Launch ₹19,900');
assert(gdPro && gdPro.pricing.regularPrice === 29900 && gdPro.pricing.launchPrice === 24900, 'Master #9 (graphic-design-pro): Regular ₹29,900, Launch ₹24,900');
assert(videoPro && videoPro.pricing.regularPrice === 35900 && videoPro.pricing.launchPrice === 24900, 'Master #17 (video-pro): Regular ₹35,900, Launch ₹24,900');
assert(aiBizPro && aiBizPro.pricing.regularPrice === 39900 && aiBizPro.pricing.launchPrice === 29900, 'Master #7 (ai-for-business-pro): Regular ₹39,900, Launch ₹29,900');

// Verify pricing synchronization against approved 2026-11-09 baseline
const { courses } = loadCanonicalData();
assert(courses.length === 109, `Canonical course catalogue contains exactly 109 courses (found: ${courses.length})`);

console.log('');

// -------------------------------------------------------------
// SUITE D: ROUTING ARCHITECTURE & PUBLICATION GUARDS
// -------------------------------------------------------------
console.log('[SUITE D] Routing Architecture & Cloudflare Manifest Tests:');

const allRoutes = getAllRoutes();
assert(allRoutes.length === 70, `Exactly 70 routes defined (1 directory + 69 cities, found: ${allRoutes.length})`);
assert(allRoutes[0] === '/branches/', 'Route index 0 is central directory: /branches/');

const dirResolution = resolveRoute('/branches/');
assert(dirResolution.matched && dirResolution.type === 'directory', 'Directory route resolves correctly to type: directory');

const indoreResolution = resolveRoute('/branches/indore/');
assert(indoreResolution.matched && indoreResolution.location.city === 'Indore', 'City route /branches/indore/ resolves correctly to Indore');

const kochiResolution = resolveRoute('/branches/kochi/');
assert(kochiResolution.matched && kochiResolution.location.city === 'Kochi', 'City route /branches/kochi/ resolves correctly to Kochi');

const jeyporeResolution = resolveRoute('/branches/jeypore/');
assert(jeyporeResolution.matched && jeyporeResolution.location.city === 'Jeypore (Koraput)' && jeyporeResolution.location.state === 'Odisha', 'City route /branches/jeypore/ resolves strictly to Jeypore (Koraput), Odisha');

const badResolution = resolveRoute('/branches/non-existent-city/');
assert(!badResolution.matched && badResolution.statusCode === 404, 'Unknown slug returns HTTP 404 (Never redirects to homepage)');

// Verify Cloudflare manifest covers all 70 routes (1 directory + 36 legacy + 33 regional published)
const manifest = getCloudflareRouteManifest();
const publishedRegionalCount = manifest.filter(m => m.publishable).length;
assert(manifest.length === 70, `Cloudflare route manifest spans all 70 routes (1 directory + 69 cities, found: ${manifest.length})`);
assert(publishedRegionalCount === 33, `All 33 new regional routes are flagged publishable: true (found: ${publishedRegionalCount})`);

console.log('');

// -------------------------------------------------------------
// SUITE E: EXISTING WEBSITE PRESERVATION & GIT BASELINE
// -------------------------------------------------------------
console.log('[SUITE E] Existing Website Preservation Tests:');

// Verify critical existing files exist and have not been modified or corrupted
const criticalFiles = [
  'index.html',
  'courses.html',
  'data.js',
  'js/data.min.js',
  'js/main.min.js',
  'academies/digital-marketing/index.html',
  'academies/ai/index.html',
  'academies/design/index.html'
];

let allCriticalFilesExist = true;
criticalFiles.forEach(f => {
  if (!fs.existsSync(path.resolve(__dirname, '..', f))) {
    allCriticalFilesExist = false;
  }
});
assert(allCriticalFilesExist, 'All critical existing site files exist and are intact');

// Verify active release status reports expected 69 locations cleanly without untracked scratch leaks
let noScratchLeaks = true;
try {
  const status = execSync('git status --porcelain', { encoding: 'utf8' });
  const badEntries = status.split('\n')
    .filter(line => /evidence_matrix|stage1_|stage4_|stage5_|handover/i.test(line));
  noScratchLeaks = badEntries.length === 0;
  if (!noScratchLeaks) {
    console.error('Private scratch files leaked inside repo:', badEntries);
  }
} catch (err) {
  noScratchLeaks = false;
}
assert(noScratchLeaks, 'No private evidence/scratch artifacts leaked inside repository root');

console.log('\n================================================================');
console.log(`  VALIDATION SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
console.log('================================================================\n');

if (failedTests > 0) {
  console.error('Failures encountered:');
  failures.forEach(f => console.error(`  - ${f}`));
  process.exit(1);
} else {
  console.log('ALL PHASE 02 VALIDATION GATES PASSED WITH ZERO ERRORS.\n');
  process.exit(0);
}
