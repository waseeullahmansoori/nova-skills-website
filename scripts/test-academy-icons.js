#!/usr/bin/env node
'use strict';
// The academy SVG icon family is defined once in js/icon-system.js and mirrored in components.js (the header's mega menu
// cannot load the icon module). This test fails when the two copies drift, when an academy has no icon, or when a
// homepage academy card or a mega-menu item still carries an emoji.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const icons = require(path.join(ROOT, 'js', 'icon-system.js'));
const comp = fs.readFileSync(path.join(ROOT, 'components.js'), 'utf8');
const m = comp.match(/const NS_ACADEMY_SVG_PATHS = (\{.*?\});\n/);
let fails = 0; const check = (ok, msg) => { console.log((ok ? '✅ ' : '❌ ') + msg); if (!ok) fails++; };
check(!!m, 'components.js carries NS_ACADEMY_SVG_PATHS');
const mirror = m ? JSON.parse(m[1]) : {};
check(JSON.stringify(mirror) === JSON.stringify(icons.ACADEMY_SVG_PATHS), 'components.js mirror equals js/icon-system.js ACADEMY_SVG_PATHS');
const academies = require(path.join(ROOT, 'data', 'academies.json')); const list = academies.academies || academies;
list.forEach(a => check(!!icons.ACADEMY_SVG_PATHS[a.id], 'academy ' + a.id + ' has an SVG icon'));
const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const cards = home.match(/<span class="academy-icon home-academy-icon" aria-hidden="true">[\s\S]*?<\/span>/g) || [];
check(cards.length === list.length && cards.every(x => /<svg class="academy-svg/.test(x)), 'every homepage academy card uses the SVG family (' + cards.length + ')');
const menu = comp.match(/<span class="mega-icon">[\s\S]*?<\/span>/g) || [];
check(menu.length >= 6 && menu.every(x => /<svg class="academy-svg/.test(x)), 'every mega-menu academy item uses the SVG family (' + menu.length + ')');
console.log(fails ? fails + ' check(s) failed' : 'all academy icon checks passed'); process.exit(fails ? 1 : 0);
