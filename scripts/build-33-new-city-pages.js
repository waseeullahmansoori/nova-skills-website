/**
 * Nova Skills — Build Script for 33 Regional Live-Online City Pages
 * Reads data/locations/locations.json (entries with courseSelectionMode === 'curated_2_to_4')
 * and compiles only cities present in data/locations/editorial/index.js.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { getAllLocations } = require('../lib/locations');
const { renderNewCityHtml } = require('../lib/locations/new-city-page-renderer');
const editorialMap = require('../data/locations/editorial');

const ROOT_DIR = path.resolve(__dirname, '..');

function compileRegionalCities() {
  const allLocations = getAllLocations();
  const totalCitiesCount = allLocations.length;
  const targetLocations = allLocations.filter(
    loc => loc.courseSelectionMode === 'curated_2_to_4' && editorialMap[loc.slug]
  );

  console.log('====================================================');
  console.log(`  COMPILING REGIONAL CITY PAGES (${targetLocations.length} / Total Registry ${totalCitiesCount})`);
  console.log('====================================================');

  for (const loc of targetLocations) {
    const ed = editorialMap[loc.slug];
    const html = renderNewCityHtml({
      loc,
      editorial: ed,
      totalCitiesCount
    });
    const outDir = path.join(ROOT_DIR, 'branches', loc.slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
    console.log(`  ✓ [${ed.layoutType}] branches/${loc.slug}/index.html (${(html.length / 1024).toFixed(2)} KB)`);
  }

  console.log(`Done: ${targetLocations.length} regional pages built.\n`);
  return targetLocations.length;
}

if (require.main === module) {
  compileRegionalCities();
}

module.exports = { compileRegionalCities };
