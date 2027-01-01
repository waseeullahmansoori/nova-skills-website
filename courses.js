function escapeHTML(str) {
  if (typeof str !== 'string') return String(str || '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ============================================================
   NOVA SKILLS — Courses Page Logic (Phase 05A)
   Handles: intelligent search (js/course-search.js over js/course-search-index.js),
            smart filters (OR within a group, AND between groups), URL state with
            back/forward support, accessible autocomplete, zero-result recovery,
            sorting, rendering, mobile filter toolbar & bottom sheet.
   ============================================================ */

'use strict';

let currentCourses = [];
window._activeChips = [];

function normalizeProgramLevel(level) {
  if (!level) return '';
  const str = String(level).trim().toLowerCase();
  if (str.includes('career')) return 'Career Program';
  if (str.includes('cert')) return 'Certification Course';
  if (str.includes('professional') || str.includes('pro')) return 'Professional Program';
  return level;
}
window.normalizeProgramLevel = normalizeProgramLevel;

function getCoursesData() {
  if (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function') {
    return window.NovaCourseData.getPublishedCourses();
  }
  if (typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES)) return NS_COURSES;
  if (typeof window !== 'undefined' && Array.isArray(window.NS_COURSES)) return window.NS_COURSES;
  return [];
}

function getAcademiesData() {
  if (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getAllAcademies === 'function') {
    return window.NovaCourseData.getAllAcademies();
  }
  if (typeof NS_ACADEMIES !== 'undefined' && Array.isArray(NS_ACADEMIES)) return NS_ACADEMIES;
  if (typeof window !== 'undefined' && Array.isArray(window.NS_ACADEMIES)) return window.NS_ACADEMIES;
  return [];
}

/* ---- search engine (optional: the page degrades to a plain text filter if the index failed to load) ---- */
let _searchEngine = null;
function getSearchEngine() {
  if (_searchEngine) return _searchEngine;
  try {
    const lib = (typeof window !== 'undefined' && window.NovaCourseSearch) || null;
    const idx = (typeof window !== 'undefined' && window.NS_SEARCH_INDEX) || null;
    if (lib && idx) _searchEngine = lib.create(idx);
  } catch (e) { _searchEngine = null; }
  return _searchEngine;
}
window.getSearchEngine = getSearchEngine;

let _courseById = null;
function courseById(id) {
  if (!_courseById) { _courseById = {}; getCoursesData().forEach(c => { _courseById[c.id] = c; }); }
  return _courseById[id] || null;
}

/* ---- analytics (never the raw query: lengths and counts only) ---- */
function emitCatalogueEvent(name, params) {
  try {
    if (typeof window !== 'undefined' && window.NovaAnalytics && typeof window.NovaAnalytics.trackEvent === 'function') {
      window.NovaAnalytics.trackEvent(name, Object.assign({ page: 'courses' }, params || {}));
    }
  } catch (e) { /* analytics must never break the page */ }
}

/* ============================================================
   FILTER MODEL
   One definition drives the desktop sidebar, the mobile sheet, the chips and the URL.
   Static groups keep their original input names so existing tests and links keep working.
   ============================================================ */
const FILTER_GROUPS = [
  { key: 'goals', param: 'goal', label: 'Career goal', dynamic: true, labelKind: 'goals' },
  { key: 'interests', param: 'interest', label: 'Interest area', dynamic: true, labelKind: 'interests', showTop: 8 },
  { key: 'budgets', param: 'budget', label: 'Budget', dynamic: true, labelKind: 'bands' },
  { key: 'durations', param: 'duration', label: 'Duration', inputName: 'duration', labelKind: 'durationBands' },
  { key: 'experience', param: 'exp', label: 'Experience level', inputName: 'level', labelKind: 'experience' },
  { key: 'modes', param: 'mode', label: 'Learning mode', inputName: 'mode', labelKind: 'modes' },
  { key: 'devices', param: 'device', label: 'Device you have', dynamic: true, labelKind: 'devices' },
  { key: 'coding', param: 'coding', label: 'Coding', dynamic: true, labelKind: 'coding' },
  { key: 'tools', param: 'tool', label: 'Tools', dynamic: true, labelKind: 'tools', showTop: 10 },
  { key: 'academies', param: 'academy', label: 'Academy', dynamic: true, labelKind: 'academies' },
  { key: 'programLevels', param: 'type', label: 'Programme type', inputName: 'programLevel', labelKind: 'programLevels' }
];
const GROUP_BY_KEY = {};
FILTER_GROUPS.forEach(g => { GROUP_BY_KEY[g.key] = g; });
const MODE_LABELS = { 'online-live': 'Live online (across India)', classroom: 'Classroom (Navi Mumbai · Lucknow · Siddharth Nagar)', hybrid: 'Hybrid (online + classroom)' };
const DEVICE_LABELS = { smartphone: 'Smartphone is enough (verified)', basic_computer: 'Any working laptop or desktop', standard_computer: 'Laptop or desktop with 8 GB RAM', performance_computer: 'Higher-performance computer', workstation: 'Workstation-class computer', unknown: 'Device needs not yet verified' };
const EXPERIENCE_LABELS = { complete_beginner: 'Complete beginner', basic_knowledge: 'Some basics needed', intermediate: 'Intermediate', experienced: 'Experienced' };
const CODING_LABELS = { none: 'No coding', optional: 'Coding optional', light: 'Some light coding or formulas', core: 'Coding is the core skill' };
const PROGRAM_LEVEL_LABELS = { 'Career Program': 'Career programme', 'Professional Program': 'Professional programme', 'Certification Course': 'Certification course' };

function inputName(group, scope) { const base = group.inputName || group.key; return scope === 'sheet' ? 'sheet-' + base : base; }
function scopeRoot(scope) { return document.getElementById(scope === 'sheet' ? 'mobile-filter-sheet' : 'filters-sidebar'); }
function priceInput(scope) { return document.getElementById(scope === 'sheet' ? 'sheet-price-range' : 'filter-price-range'); }
function placementInput(scope) { return document.getElementById(scope === 'sheet' ? 'sheet-placement-support' : 'filter-placement'); }
function demoInput(scope) { return document.getElementById(scope === 'sheet' ? 'sheet-free-demo' : 'filter-demo'); }
function searchInput(scope) { return document.getElementById(scope === 'sheet' ? 'sheet-search-input' : 'filter-search-input'); }
const PRICE_CEILING = 90000;
const PRICE_UNSET = 85000;

function valueLabel(group, value) {
  const eng = getSearchEngine();
  const L = eng ? eng.labels : {};
  switch (group.labelKind) {
    case 'goals': return ((L.goals || {})[value] || {}).en || value;
    case 'interests': return ((L.interests || {})[value] || {}).en || value;
    case 'bands': { const b = eng ? eng.bands.find(x => x.id === value) : null; return b ? b.en : value; }
    case 'durationBands': { const b = eng ? eng.durationBands.find(x => x.id === value) : null; return b ? b.en : ({ '1-2': '1–2 months', '3-6': '3–6 months', '6-12': '6–12 months' })[value] || value; }
    case 'experience': return EXPERIENCE_LABELS[value] || value;
    case 'modes': return MODE_LABELS[value] || value;
    case 'devices': return DEVICE_LABELS[value] || value;
    case 'coding': return CODING_LABELS[value] || value;
    case 'academies': { const a = getAcademiesData().find(x => x.id === value); return a ? a.name : value; }
    case 'programLevels': return PROGRAM_LEVEL_LABELS[normalizeProgramLevel(value)] || value;
    default: return value;
  }
}

function emptyState() {
  const s = { search: '', budgetMax: null, placement: false, demo: false, sort: 'featured' };
  FILTER_GROUPS.forEach(g => { s[g.key] = []; });
  return s;
}

/* Read the applied (desktop) or draft (sheet) state from the DOM */
function readStateFrom(scope) {
  const root = scopeRoot(scope);
  const s = emptyState();
  if (!root) return s;
  s.search = (searchInput(scope)?.value || '').trim();
  FILTER_GROUPS.forEach(g => {
    s[g.key] = Array.from(root.querySelectorAll(`input[name="${inputName(g, scope)}"]:checked`)).map(cb => cb.value);
  });
  const price = priceInput(scope);
  const pv = price ? parseInt(price.value, 10) : NaN;
  s.budgetMax = Number.isFinite(pv) && pv < PRICE_UNSET ? pv : null;
  s.placement = !!placementInput(scope)?.checked;
  s.demo = !!demoInput(scope)?.checked;
  s.sort = document.getElementById('sort-select')?.value || document.getElementById('mobile-sort-select')?.value || 'featured';
  return s;
}

/* Write a state into the DOM for one scope (desktop applied filters or sheet draft) */
function applyStateTo(scope, s) {
  const root = scopeRoot(scope);
  if (!root) return;
  const inp = searchInput(scope);
  if (inp) inp.value = s.search || '';
  if (scope === 'sheet') { const clr = document.getElementById('sheet-search-clear'); if (clr) clr.style.display = s.search ? 'flex' : 'none'; }
  FILTER_GROUPS.forEach(g => {
    const vals = (s[g.key] || []).map(String);
    root.querySelectorAll(`input[name="${inputName(g, scope)}"]`).forEach(cb => { cb.checked = vals.includes(cb.value); });
  });
  const price = priceInput(scope);
  if (price) { price.value = s.budgetMax != null ? s.budgetMax : PRICE_CEILING; updatePriceDisplay(scope); }
  const pl = placementInput(scope); if (pl) pl.checked = !!s.placement;
  const dm = demoInput(scope); if (dm) dm.checked = !!s.demo;
}

function updatePriceDisplay(scope) {
  const price = priceInput(scope);
  if (!price) return;
  const v = parseInt(price.value, 10);
  const text = v >= PRICE_UNSET ? 'Any fee' : `Up to ₹${v.toLocaleString('en-IN')}`;
  const el = document.getElementById(scope === 'sheet' ? 'sheet-price-badge' : 'price-max-display');
  if (el) el.textContent = text;
}

function stateHasFilters(s) {
  return FILTER_GROUPS.some(g => (s[g.key] || []).length) || s.budgetMax != null || s.placement || s.demo;
}
function stateIsEmpty(s) { return !s.search && !stateHasFilters(s); }

/* ============================================================
   URL STATE  (?q=…&goal=…&budget=…  — never personal data, only catalogue facets)
   ============================================================ */
const URL_DEFAULT_SORT = 'featured';
function stateToParams(s) {
  const p = new URLSearchParams();
  if (s.search) p.set('q', s.search);
  FILTER_GROUPS.forEach(g => { if ((s[g.key] || []).length) p.set(g.param, s[g.key].join(',')); });
  if (s.budgetMax != null) p.set('maxfee', String(s.budgetMax));
  if (s.placement) p.set('placement', '1');
  if (s.demo) p.set('demo', '1');
  if (s.sort && s.sort !== URL_DEFAULT_SORT && s.sort !== 'relevance') p.set('sort', s.sort);
  if (_page === 'all') p.set('page', 'all'); else if (_page > 1) p.set('page', String(_page));
  return p;
}
/* Pagination (Phase 05B): every card is in the HTML; the page reveals them in groups of PAGE_SIZE. */
const PAGE_SIZE = 24;
let _page = 1, _lastRenderSig = null, _pageFromUrl = false;
function parsePage(v) { if (v === 'all') return 'all'; const n = parseInt(v || '1', 10); return Number.isFinite(n) && n > 1 ? n : 1; }
function pageUrl(page) {
  const p = stateToParams(readStateFrom('desktop')); p.delete('page');
  if (page === 'all') p.set('page', 'all'); else if (page > 1) p.set('page', String(page));
  const qs = p.toString();
  return location.pathname + (qs ? '?' + qs : '') + '#all-courses';
}
function applyPagination(total) {
  const grid = document.getElementById('courses-grid-page');
  const nav = document.getElementById('catalogue-pagination');
  const status = document.getElementById('catalogue-pagination-status');
  const more = document.getElementById('courses-load-more');
  const all = document.getElementById('courses-show-all');
  if (!grid) return;
  const limit = _page === 'all' ? Infinity : _page * PAGE_SIZE;
  const cards = grid.querySelectorAll('.course-card');
  cards.forEach((el, i) => el.classList.toggle('is-paged-out', i >= limit));
  const shown = Math.min(total, limit);
  if (!nav) return;
  if (total === 0 || shown >= total) { nav.setAttribute('hidden', ''); return; }
  nav.removeAttribute('hidden');
  if (status) status.textContent = `Showing ${shown} of ${total} courses`;
  if (more) more.textContent = `Show ${Math.min(PAGE_SIZE, total - shown)} more courses`;
  if (all) all.setAttribute('href', pageUrl('all'));
}
function initPagination() {
  const more = document.getElementById('courses-load-more');
  const all = document.getElementById('courses-show-all');
  if (more) more.addEventListener('click', () => {
    const grid = document.getElementById('courses-grid-page');
    const firstNew = grid ? grid.querySelectorAll('.course-card')[_page === 'all' ? 0 : _page * PAGE_SIZE] : null;
    _page = _page === 'all' ? 'all' : _page + 1;
    applyPagination(_lastRender.count);
    syncUrl('replace');
    emitCatalogueEvent('catalogue_load_more', { page: _page === 'all' ? 0 : _page, result_count: _lastRender.count });
    const link = firstNew ? firstNew.querySelector('.course-title a') : null;
    if (link) { link.focus({ preventScroll: true }); firstNew.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    announce(`Showing ${Math.min(_lastRender.count, _page === 'all' ? _lastRender.count : _page * PAGE_SIZE)} of ${_lastRender.count} courses`);
  });
  if (all) all.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // let modifier clicks open the link normally
    e.preventDefault();
    _page = 'all';
    applyPagination(_lastRender.count);
    syncUrl('replace');
    emitCatalogueEvent('catalogue_load_more', { page: 0, result_count: _lastRender.count });
    announce(`Showing all ${_lastRender.count} courses`);
  });
}
function scrollToCatalogue() {
  const el = document.getElementById('all-courses');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const LEGACY_DURATION = { '1-2': ['u1', 'm1_3'], '2': ['u1', 'm1_3'], '3-6': ['m3_6'], '3': ['m3_6'], '6-12': ['m6p'], '6': ['m6p'] };
const LEGACY_LEVEL = { beginner: ['complete_beginner'], intermediate: ['basic_knowledge', 'intermediate'], advanced: ['experienced', 'intermediate'] };
const LEGACY_MODE = { online: 'online-live', 'online live': 'online-live', offline: 'classroom', hybrid: 'hybrid' };
function paramsToState(p) {
  const s = emptyState();
  const list = (k) => (p.get(k) || '').split(',').map(x => x.trim()).filter(Boolean);
  s.search = (p.get('q') || p.get('search') || '').trim();
  FILTER_GROUPS.forEach(g => { s[g.key] = list(g.param); });
  // legacy links: ?programLevel=Career Program, ?level=Beginner, ?duration=1-2, ?mode=Online
  const legacyLevel = p.get('programLevel') || p.get('program_level') || p.get('level');
  if (legacyLevel) {
    const norm = normalizeProgramLevel(legacyLevel);
    if (['Career Program', 'Professional Program', 'Certification Course'].includes(norm)) { if (!s.programLevels.includes(norm)) s.programLevels.push(norm); }
    else if (LEGACY_LEVEL[legacyLevel.toLowerCase()]) LEGACY_LEVEL[legacyLevel.toLowerCase()].forEach(v => { if (!s.experience.includes(v)) s.experience.push(v); });
  }
  s.durations = s.durations.flatMap(v => LEGACY_DURATION[v] || [v]);
  s.experience = s.experience.flatMap(v => LEGACY_LEVEL[v.toLowerCase()] || [v]);
  s.modes = s.modes.map(v => LEGACY_MODE[v.toLowerCase()] || v);
  s.programLevels = s.programLevels.map(normalizeProgramLevel);
  const maxfee = parseInt(p.get('maxfee') || p.get('maxPrice') || '', 10);
  s.budgetMax = Number.isFinite(maxfee) && maxfee > 0 && maxfee < PRICE_UNSET ? maxfee : null;
  s.placement = p.get('placement') === '1' || p.get('placement') === 'true';
  s.demo = p.get('demo') === '1' || p.get('demo') === 'true';
  s.sort = p.get('sort') || URL_DEFAULT_SORT;
  return s;
}
let _lastPushedUrl = null;
function syncUrl(mode) {
  if (typeof history === 'undefined' || !history.replaceState) return;
  try {
    const s = readStateFrom('desktop');
    const qs = stateToParams(s).toString();
    const url = location.pathname + (qs ? '?' + qs : '') + location.hash;
    const current = location.pathname + location.search + location.hash;
    if (url === current) return;
    if (mode === 'push' && _lastPushedUrl !== url) { history.pushState({ nsCatalogue: true }, '', url); _lastPushedUrl = url; }
    else history.replaceState({ nsCatalogue: true }, '', url);
  } catch (e) { /* ignore */ }
}
function readUrlParamsAndApply() {
  const params = new URLSearchParams(window.location.search);
  const s = paramsToState(params);
  _page = parsePage(params.get('page')); _pageFromUrl = true;
  applyStateTo('desktop', s);
  const hero = document.getElementById('hero-search-input');
  if (hero && s.search) hero.value = s.search;
  if (s.sort === 'recommended') initRecommendedSort(); // the option only exists once the advisor ranking is known
  const sel = document.getElementById('sort-select');
  const mob = document.getElementById('mobile-sort-select');
  if (sel && sel.querySelector(`option[value="${s.sort}"]`)) sel.value = s.sort;
  if (mob && mob.querySelector(`option[value="${s.sort}"]`)) mob.value = s.sort;
  if (s.sort && s.sort !== URL_DEFAULT_SORT) _userPickedSort = true;
}

/* ============================================================
   BOOT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  if (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.hydrateDOM === 'function') {
    window.NovaCourseData.hydrateDOM();
  }
  currentCourses = [...getCoursesData()];
  const sheetPreview = document.getElementById('sheet-preview-count');
  if (sheetPreview) sheetPreview.textContent = String(currentCourses.length);
  const allTrackBtn = document.querySelector('.quick-track-btn[data-track="all"]');
  if (allTrackBtn) allTrackBtn.textContent = `All Programs (${currentCourses.length})`;
  initAcademyFilterOptions();
  initDynamicFilterOptions('desktop');
  initDynamicFilterOptions('sheet');
  readUrlParamsAndApply();
  initQuickTrackTabs();
  initMobileSortSync();
  initMobileFilterSheet();
  bindFilterEvents();
  initAutocomplete();
  initHeroSearch();
  initExploreCards();
  initPagination();
  initPersonalSections();
  window.addEventListener('popstate', () => {
    const params = new URLSearchParams(window.location.search);
    const s = paramsToState(params);
    _page = parsePage(params.get('page')); _pageFromUrl = true;
    applyStateTo('desktop', s);
    if (s.sort === 'recommended') initRecommendedSort();
    const sel = document.getElementById('sort-select'); if (sel && sel.querySelector(`option[value="${s.sort}"]`)) sel.value = s.sort;
    const mob = document.getElementById('mobile-sort-select'); if (mob) mob.value = sel ? sel.value : s.sort;
    renderCourses({ history: 'none' });
  });
  renderCourses({ history: 'replace' });
});

/* Academy checkboxes for desktop & sheet (counts from canonical data) */
function initAcademyFilterOptions() {
  const desktopContainer = document.getElementById('filter-academy-options');
  const sheetContainer = document.getElementById('sheet-academy-options');
  const academies = getAcademiesData();
  const courses = getCoursesData();

  if (desktopContainer) {
    desktopContainer.innerHTML = academies.map(acad => {
      const count = courses.filter(c => c.academyId === acad.id).length;
      return `
        <label class="filter-option">
          <input type="checkbox" name="academies" value="${acad.id}" />
          <span>${acad.icon} ${escapeHTML(acad.name)}</span>
          <span class="filter-badge">${count}</span>
        </label>
      `;
    }).join('');
  }

  if (sheetContainer) {
    sheetContainer.innerHTML = academies.map(acad => {
      const count = courses.filter(c => c.academyId === acad.id).length;
      return `
        <label class="sheet-academy-item">
          <input type="checkbox" name="sheet-academies" value="${acad.id}" />
          <span class="sheet-academy-box">
            <span class="sheet-acad-icon">${acad.icon}</span>
            <span class="sheet-acad-name">${escapeHTML(acad.name)}</span>
            <span class="sheet-acad-badge">${count}</span>
          </span>
        </label>
      `;
    }).join('');
  }
}

/* Options for the index-driven groups (goal, interest, budget, device, coding, tools), with live counts */
function dynamicOptionValues(group) {
  const eng = getSearchEngine();
  if (!eng) return [];
  const facets = eng.facetValues();
  const vals = facets[group.key] || [];
  const counts = eng.optionCounts(group.key, vals, {});
  let items = vals.map(v => ({ value: v, label: valueLabel(group, v), count: counts[v] || 0 }));
  if (group.key === 'interests' || group.key === 'tools') items = items.filter(i => i.count > 0).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  if (group.key === 'goals') items = items.filter(i => i.count > 0);
  return items;
}
function initDynamicFilterOptions(scope) {
  const root = scopeRoot(scope);
  if (!root) return;
  FILTER_GROUPS.filter(g => g.dynamic && g.key !== 'academies').forEach(group => {
    const box = root.querySelector(`[data-filter-group="${group.key}"]`);
    if (!box) return;
    const items = dynamicOptionValues(group);
    const name = inputName(group, scope);
    if (!items.length) { box.closest('.filter-group, .sheet-filter-group')?.setAttribute('hidden', ''); return; }
    const top = group.showTop || items.length;
    const html = items.map((it, i) => scope === 'sheet'
      ? `<label class="sheet-tag-item${i >= top ? ' is-extra' : ''}"><input type="checkbox" name="${name}" value="${escapeHTML(it.value)}" /><span class="tag-box">${escapeHTML(it.label)} <span class="tag-count">${it.count}</span></span></label>`
      : `<label class="filter-option${i >= top ? ' is-extra' : ''}"><input type="checkbox" name="${name}" value="${escapeHTML(it.value)}" /><span>${escapeHTML(it.label)}</span><span class="filter-badge">${it.count}</span></label>`
    ).join('');
    const more = items.length > top ? `<button type="button" class="filter-show-more" data-expanded="false" aria-expanded="false">Show all ${items.length} ${group.label.toLowerCase()}</button>` : '';
    box.innerHTML = html + more;
    if (items.length > top) box.classList.add('has-extra');
    const btn = box.querySelector('.filter-show-more');
    btn?.addEventListener('click', () => {
      const open = btn.getAttribute('data-expanded') !== 'true';
      btn.setAttribute('data-expanded', String(open)); btn.setAttribute('aria-expanded', String(open));
      box.classList.toggle('is-expanded', open);
      btn.textContent = open ? 'Show fewer' : `Show all ${items.length} ${group.label.toLowerCase()}`;
    });
  });
}

/* ============================================================
   RENDER
   ============================================================ */
let _lastRender = { state: null, search: null, count: 0 };
window.getCatalogueState = () => _lastRender;

function renderCourses(opts) {
  opts = opts || {};
  const grid = document.getElementById('courses-grid-page');
  const countDesktop = document.getElementById('courses-showing-count');
  const countMobile = document.getElementById('mobile-results-number');
  const noResults = document.getElementById('no-results');

  syncSortWithSearch();
  const filtered = filterAndSortCourses();
  const meta = _lastRender;

  if (countDesktop) countDesktop.textContent = filtered.length;
  if (countMobile) countMobile.textContent = filtered.length;
  renderResultsSummary(filtered.length, meta);
  renderNotices(meta);

  const sig = JSON.stringify([meta.state, meta.sortKey]);
  if (_lastRenderSig !== null && sig !== _lastRenderSig && !_pageFromUrl) _page = 1;
  _pageFromUrl = false; _lastRenderSig = sig;

  if (filtered.length === 0) {
    if (grid) grid.innerHTML = '';
    applyPagination(0);
    if (noResults) { noResults.removeAttribute('hidden'); renderZeroResults(meta); }
    emitCatalogueEvent('catalogue_zero_results', { has_search: !!(meta.state && meta.state.search), filter_groups: meta.state ? activeGroupKeys(meta.state).length : 0 });
  } else {
    if (noResults) noResults.setAttribute('hidden', '');
    if (grid) {
      const whyById = {};
      if (meta.search && meta.search.results) meta.search.results.forEach(r => { whyById[r.id] = r; });
      grid.innerHTML = filtered.map((c, idx) => buildCourseCardHTML(c, idx, whyById[c.id])).join('');
      if (window.NovaShortlist) window.NovaShortlist.enableCards(grid);
    }
    applyPagination(filtered.length);
  }

  updateActiveFilterChips();
  syncQuickTrackTabState();
  if (opts.history !== 'none') syncUrl(opts.history === 'push' ? 'push' : 'replace');
}

function activeGroupKeys(s) {
  const keys = FILTER_GROUPS.filter(g => (s[g.key] || []).length).map(g => g.key);
  if (s.budgetMax != null) keys.push('budget');
  if (s.placement) keys.push('placement');
  if (s.demo) keys.push('demo');
  return keys;
}

function renderResultsSummary(count, meta) {
  const el = document.getElementById('catalogue-results-summary');
  if (!el) return;
  const s = meta.state || emptyState();
  if (!s.search && !stateHasFilters(s)) { el.textContent = ''; el.setAttribute('hidden', ''); return; }
  el.removeAttribute('hidden');
  let text = `${count} ${count === 1 ? 'course' : 'courses'}`;
  if (s.search) text += ` for “${s.search}”`;
  const groups = activeGroupKeys(s);
  if (groups.length) text += ` with ${groups.length} ${groups.length === 1 ? 'filter' : 'filters'} applied`;
  el.textContent = text;
}

function renderNotices(meta) {
  const box = document.getElementById('catalogue-notices');
  if (!box) return;
  const notes = [];
  const r = meta.search;
  if (r && r.partial && r.uncovered && r.uncovered.length) {
    notes.push({ kind: 'partial', text: `We couldn't find an exact match for “${r.uncovered.join(' ')}”. Showing the closest courses for the rest of your search.` });
  }
  if (r && r.budgetHint) {
    const b = r.budgetHint;
    notes.push({ kind: 'budget', text: b.max != null ? `Showing courses with a fee up to ₹${b.max.toLocaleString('en-IN')} because your search mentioned a budget. Remove the amount from the search to see every fee.` : `Showing courses with a fee above ₹${b.min.toLocaleString('en-IN')} because your search mentioned a budget.` });
  }
  if (r && r.sortHint && !_userPickedSort) notes.push({ kind: 'sort', text: 'Sorted by fee, low to high, because your search asked for lower fees.' });
  (r && r.notices || []).forEach(n => {
    const text = n.type === 'free' ? 'All courses are paid programmes. A 2-day free demo and free career counselling are available for eligible courses.'
      : n.type === 'language' ? 'The language of instruction is confirmed by the counsellor for each batch, so all matching courses are shown.'
      : n.type === 'schedule' ? 'Batch timings are confirmed by the counsellor, so all matching courses are shown.'
      : n.text;
    notes.push({ kind: n.type, text });
  });
  if (!notes.length) { box.innerHTML = ''; box.setAttribute('hidden', ''); return; }
  box.removeAttribute('hidden');
  box.innerHTML = notes.map(n => `<p class="catalogue-notice catalogue-notice-${escapeHTML(n.kind)}">${escapeHTML(n.text)}</p>`).join('');
}

function getCourseUrl(course) {
  return `/course-detail.html?id=${course.id}`;
}

// Cards come from the shared component (js/course-card.js) so the catalogue, academy pages, related courses
// and the homepage render the same markup. Evidence flags for badges come from the search index record.
function buildCourseCardHTML(course, cardIndex = 0, match) {
  const eng = getSearchEngine();
  const rec = eng && eng.byId ? eng.byId[course.id] : null;
  const facts = rec ? { beginner: rec.bs === 'complete_beginner', smartphone: rec.mob === 1 && rec.mobE === 'V' } : undefined;
  const whyText = match && eng ? eng.explain(match) : '';
  if (typeof NovaCourseCard === 'undefined' || !NovaCourseCard.render) return legacyCardHTML(course);
  return NovaCourseCard.render(course, { index: cardIndex, sourceCta: 'catalogue_card_demo', facts, whyText });
}
// Minimal fallback if the component script failed to load: title, fee and the detail link only (no invented data).
function legacyCardHTML(course) {
  const url = getCourseUrl(course);
  return `<div class="course-card" data-category="${escapeHTML(course.academyId)}" data-course-id="${escapeHTML(course.id)}"><div class="course-body"><h3 class="course-title"><a href="${escapeHTML(url)}">${escapeHTML(course.name)}</a></h3><p class="course-desc">${escapeHTML(course.shortDesc || '')}</p><div class="course-footer course-footer-stack"><div class="course-pricing course-pricing-row"><div><span class="price-current">₹${(course.price || 0).toLocaleString('en-IN')}</span></div></div><div class="course-card-actions"><a href="${escapeHTML(url)}" class="btn btn-primary btn-sm">View Course Details →</a></div></div></div></div>`;
}

/* ============================================================
   SORTING (Phase 04C): transparent and stable. The data holds no popularity or rating figures,
   so no sort may imply them. 'popular'/'latest'/'rating' are legacy keys kept as aliases for old links.
   ============================================================ */
const SORT_ALIASES = { popular: 'featured', latest: 'name-asc', rating: 'featured' };
function normaliseSortKey(v) { v = String(v || 'featured'); return SORT_ALIASES[v] || v; }
function courseFee(c) { const n = Number(c && c.price); return Number.isFinite(n) && n > 0 ? n : null; }
function durationToWeeks(c) {
  if (c && Number.isFinite(c.durationWeeks) && c.durationWeeks > 0) return c.durationWeeks;
  const m = String((c && c.duration) || '').match(/(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?\s*(day|week|month|year)/i);
  if (!m) return null;
  const n = m[2] ? (Number(m[1]) + Number(m[2])) / 2 : Number(m[1]);
  const unit = m[3].toLowerCase();
  return unit.indexOf('day') === 0 ? n / 7 : unit.indexOf('week') === 0 ? n : unit.indexOf('month') === 0 ? n * 4.345 : n * 52;
}
function beginnerRank(c) {
  const l = String((c && c.level) || '').toLowerCase();
  if (!l) return 4;
  if (/^(beginner|foundation|coding foundation)/.test(l)) return 0;
  if (/beginner|foundation/.test(l)) return 1;
  if (/intermediate/.test(l)) return 2;
  return 3;
}
function byName(a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'en', { sensitivity: 'base' }); }
function nullsLast(va, vb, dir) { if (va == null && vb == null) return 0; if (va == null) return 1; if (vb == null) return -1; return dir * (va - vb); }
function getAdvisorRanking() {
  try { const raw = sessionStorage.getItem('ns_advisor_ranking_v1'); if (!raw) return null; const r = JSON.parse(raw); return r && Array.isArray(r.ids) && r.ids.length ? r.ids : null; } catch (e) { return null; }
}
const SORTERS = {
  featured: (a, b) => ((b.featured ? 1 : 0) - (a.featured ? 1 : 0)) || byName(a, b),
  'name-asc': byName,
  'name-desc': (a, b) => byName(b, a),
  'price-asc': (a, b) => nullsLast(courseFee(a), courseFee(b), 1) || byName(a, b),
  'price-desc': (a, b) => nullsLast(courseFee(a), courseFee(b), -1) || byName(a, b),
  'duration-asc': (a, b) => nullsLast(durationToWeeks(a), durationToWeeks(b), 1) || byName(a, b),
  beginner: (a, b) => (beginnerRank(a) - beginnerRank(b)) || nullsLast(courseFee(a), courseFee(b), 1) || byName(a, b),
  recommended: (a, b) => {
    const ids = getAdvisorRanking() || [];
    const ia = ids.indexOf(a.id), ib = ids.indexOf(b.id);
    const ra = ia < 0 ? Infinity : ia, rb = ib < 0 ? Infinity : ib;
    return (ra === rb ? 0 : ra - rb) || SORTERS.featured(a, b);
  }
};
function sortCourses(list, sortVal) {
  const key = normaliseSortKey(sortVal);
  if (key === 'relevance') return list.slice();
  const cmp = SORTERS[key] || SORTERS.featured;
  return list.map((c, i) => ({ c, i })).sort((x, y) => cmp(x.c, y.c) || x.i - y.i).map(x => x.c);
}

/* ============================================================
   FILTER + SEARCH PIPELINE
   filterAndSortCourses(overrideState) — override keys (all optional):
     search, goals, interests, budgets, budgetMax | maxPrice, durations, experience | levels,
     modes, devices, coding, tools, academies, programLevels, placement, demo, sort
   ============================================================ */
function canonicaliseOverride(o) {
  const s = emptyState();
  s.search = String(o.search || '').trim();
  FILTER_GROUPS.forEach(g => { s[g.key] = Array.isArray(o[g.key]) ? o[g.key].slice() : []; });
  if (Array.isArray(o.levels)) o.levels.forEach(v => (LEGACY_LEVEL[String(v).toLowerCase()] || [v]).forEach(x => { if (!s.experience.includes(x)) s.experience.push(x); }));
  s.modes = s.modes.map(v => LEGACY_MODE[String(v).toLowerCase()] || v);
  s.durations = s.durations.flatMap(v => LEGACY_DURATION[v] || [v]);
  s.programLevels = s.programLevels.map(normalizeProgramLevel);
  if (typeof o.budgetMax === 'number' && o.budgetMax > 0) s.budgetMax = o.budgetMax;
  if (typeof o.maxPrice === 'number' && o.maxPrice > 0 && o.maxPrice < PRICE_UNSET) s.budgetMax = s.budgetMax == null ? o.maxPrice : Math.min(s.budgetMax, o.maxPrice);
  s.placement = !!o.placement;
  s.demo = !!o.demo;
  s.sort = o.sort || 'featured';
  return s;
}

/* plain fallback when the search module is unavailable: substring over name, descriptions, academy and tools */
function fallbackSearchMatch(c, q) {
  const hay = [c.name, c.shortDesc, c.fullDesc, c.academy, c.programLevel, c.level].concat(c.tools || []).map(v => String(v || '').toLowerCase()).join(' | ');
  return q.split(/\s+/).filter(Boolean).every(t => hay.includes(t));
}
function fallbackFilter(c, s) {
  if (s.academies.length && !s.academies.includes(c.academyId)) return false;
  if (s.programLevels.length && !s.programLevels.includes(normalizeProgramLevel(c.programLevel))) return false;
  if (s.budgetMax != null && !(c.price <= s.budgetMax)) return false;
  if (s.placement && !c.placementSupport) return false;
  if (s.demo && !c.freeDemo) return false;
  if (s.modes.length && !s.modes.some(m => (c.deliveryModes || []).includes(m))) return false;
  return true;
}

function filterAndSortCourses(overrideState) {
  const s = overrideState ? canonicaliseOverride(overrideState) : readStateFrom('desktop');
  const eng = getSearchEngine();
  let searchRes = null;
  let result;

  if (eng) {
    const filters = Object.assign({}, s);
    if (s.search) {
      searchRes = eng.search(s.search);
      if (searchRes.budgetHint) {
        if (searchRes.budgetHint.max != null && filters.budgetMax == null && !filters.budgets.length) filters.budgetMax = searchRes.budgetHint.max;
        if (searchRes.budgetHint.min != null && !filters.budgets.length) filters.budgetMin = searchRes.budgetHint.min;
      }
    }
    let records = eng.filter(filters);
    if (searchRes) {
      if (searchRes.empty) records = [];
      else {
        const rank = {};
        searchRes.results.forEach((r, i) => { rank[r.id] = i; });
        records = records.filter(r => rank[r.id] !== undefined);
      }
    }
    result = records.map(r => courseById(r.id)).filter(Boolean);
  } else {
    const q = s.search.toLowerCase();
    result = getCoursesData().filter(c => (!q || fallbackSearchMatch(c, q)) && fallbackFilter(c, s));
  }

  let sortKey = normaliseSortKey(s.sort);
  if (searchRes && !searchRes.empty) {
    if ((sortKey === 'featured' || (sortKey === 'recommended' && !_userPickedSort)) && !overrideState) sortKey = 'relevance'; /* Phase 06.6: a typed search ranks by relevance unless the visitor chose a sort themselves (the Career Advisor ranking still drives the default order without a query) */
    if (searchRes.sortHint && !_userPickedSort && (sortKey === 'relevance' || sortKey === 'featured')) sortKey = searchRes.sortHint;
    if (sortKey === 'relevance') {
      const rank = {}; searchRes.results.forEach((r, i) => { rank[r.id] = i; });
      result = result.slice().sort((a, b) => rank[a.id] - rank[b.id]);
    }
  } else if (sortKey === 'relevance') sortKey = 'featured';
  result = sortCourses(result, sortKey);

  if (!overrideState) _lastRender = { state: s, search: searchRes, count: result.length, sortKey };
  return result;
}

/* ============================================================
   ZERO-RESULT RECOVERY — every option says what it changes and how many courses that gives.
   Budget is never dropped silently.
   ============================================================ */
function renderZeroResults(meta) {
  const s = meta.state || readStateFrom('desktop');
  const eng = getSearchEngine();
  const title = document.getElementById('no-results-title');
  const lead = document.getElementById('no-results-lead');
  const options = document.getElementById('no-results-options');
  if (title) title.textContent = s.search ? 'We couldn\'t find an exact match.' : 'No courses match this combination of filters.';
  if (lead) {
    lead.textContent = s.search
      ? `Nothing in the catalogue matches “${s.search}”${stateHasFilters(s) ? ' together with your filters' : ''}. Try one of these:`
      : 'Loosen one filter at a time, or search by what you want to do:';
  }
  if (options) {
    options.innerHTML = '';
    if (eng) {
      const rec = eng.recovery(s.search, s);
      // A budget written into the query ("course under 500") can empty the result on its own: offer the same search without the fee limit.
      const sr = s.search ? eng.search(s.search) : null;
      const budgetFree = sr && sr.budgetHint ? stripBudgetWords(s.search) : '';
      if (budgetFree && budgetFree !== s.search) {
        const n = filterAndSortCourses(Object.assign({}, s, { search: budgetFree })).length;
        if (n > 0) rec.options.push({ action: 'drop-budget-words', group: '', label: `Search “${budgetFree}” without the fee limit`, count: n });
      }
      options.innerHTML = rec.options.map((o, i) => `<button type="button" class="recovery-option" data-action="${escapeHTML(o.action)}" data-group="${escapeHTML(o.group || '')}" data-index="${i}"><span>${escapeHTML(o.label)}</span><span class="recovery-count">${o.count} ${o.count === 1 ? 'course' : 'courses'}</span></button>`).join('');
      options.onclick = (e) => {
        const btn = e.target.closest('.recovery-option');
        if (!btn) return;
        applyRecovery(btn.getAttribute('data-action'), btn.getAttribute('data-group'));
      };
    }
  }
  renderNoResultsSuggestions(s.search);
}
/* Removes the budget phrase the search engine recognised ("under 5000", "10000 tak", "₹5k") from a query. */
function stripBudgetWords(q) {
  return String(q || '')
    .replace(/₹\s*\d[\d,]*\s*k?/gi, ' ')
    .replace(/\b(under|below|less than|upto|up to|within|max|maximum|around|about|above|over|more than|budget of|budget|se kam|ke andar|tak|rs\.?|inr|rupees?)\b/gi, ' ')
    .replace(/\b\d{3,6}\s*k?\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function clearGroup(group) {
  const s = readStateFrom('desktop');
  if (group === 'budget') { s.budgetMax = null; s.budgets = []; }
  else if (group === 'placement' || group === 'demo') s[group] = false;
  else if (group === 'budgets') s.budgets = [];
  else if (s[group]) s[group] = [];
  applyStateTo('desktop', s);
}
function applyRecovery(action, group) {
  emitCatalogueEvent('catalogue_recovery_action', { action: action, group: group || '' });
  if (action === 'remove-filter') clearGroup(group);
  else if (action === 'clear-filters') { const s = readStateFrom('desktop'); const q = s.search; const e = emptyState(); e.search = q; e.sort = s.sort; applyStateTo('desktop', e); }
  else if (action === 'clear-search') { const inp = searchInput('desktop'); if (inp) inp.value = ''; }
  else if (action === 'drop-budget-words') { const q = stripBudgetWords(readStateFrom('desktop').search); ['desktop', 'sheet'].forEach(sc => { const i = searchInput(sc); if (i) i.value = q; }); const hero = document.getElementById('hero-search-input'); if (hero) hero.value = q; }
  renderCourses({ history: 'push' });
  document.getElementById('courses-grid-page')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* Related phrases + advisor entry point (never a job listing) */
function renderNoResultsSuggestions(query) {
  const box = document.getElementById('no-results-suggestions');
  if (!box) return;
  const eng = getSearchEngine();
  const list = eng ? eng.suggestionsFor(query || '') : ['job', 'work from home', 'without coding', 'after 12th', 'AI', 'Excel', 'video editing', 'digital marketing'];
  box.innerHTML = list.map(p => `<button type="button" class="no-results-chip" data-search="${escapeHTML(p)}">${escapeHTML(p)}</button>`).join('');
  if (!box._bound) {
    box._bound = true;
    box.addEventListener('click', e => {
      const btn = e.target.closest('[data-search]');
      if (!btn) return;
      const s = emptyState(); s.search = btn.getAttribute('data-search'); s.sort = readStateFrom('desktop').sort;
      applyStateTo('desktop', s);
      renderCourses({ history: 'push' });
      searchInput('desktop')?.focus();
    });
  }
}

/* ============================================================
   SORT CONTROLS
   ============================================================ */
let _userPickedSort = false;
function syncSortWithSearch() {
  const q = (searchInput('desktop')?.value || '').trim();
  ['sort-select', 'mobile-sort-select'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const rel = sel.querySelector('option[value="relevance"]');
    if (rel) { rel.disabled = !q; rel.hidden = !q; }
    if (q && !_userPickedSort && sel.value === 'featured' && rel) sel.value = 'relevance';
    if (!q && sel.value === 'relevance') sel.value = 'featured';
  });
}
/* "Recommended for You" appears only when a Career Advisor ranking exists in this browser session */
function initRecommendedSort() {
  const ids = getAdvisorRanking();
  if (!ids) return;
  ['sort-select', 'mobile-sort-select'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel || sel.querySelector('option[value="recommended"]')) return;
    const opt = document.createElement('option');
    opt.value = 'recommended';
    opt.textContent = 'Recommended for You';
    sel.insertBefore(opt, sel.firstChild);
    if (!_userPickedSort && !new URLSearchParams(location.search).get('sort')) sel.value = 'recommended';
  });
}

/* ============================================================
   EVENTS
   ============================================================ */
function bindFilterEvents() {
  initRecommendedSort();
  const desk = searchInput('desktop');
  let typingTimer = null;
  desk?.addEventListener('input', () => {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => renderCourses({ history: 'replace' }), 160);
  });
  desk?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commitSearch('desktop'); } });
  desk?.addEventListener('blur', () => { if (desk.value.trim()) commitSearch('desktop', true); });
  document.getElementById('filter-search-clear')?.addEventListener('click', () => { if (desk) { desk.value = ''; desk.focus(); } renderCourses({ history: 'push' }); });

  document.getElementById('sort-select')?.addEventListener('change', (e) => {
    _userPickedSort = true;
    const mobSort = document.getElementById('mobile-sort-select');
    if (mobSort) mobSort.value = e.target.value;
    emitCatalogueEvent('catalogue_sort_change', { sort: e.target.value });
    renderCourses({ history: 'push' });
  });

  document.querySelectorAll('#filters-sidebar input').forEach(input => {
    if (input.type === 'text' || input.type === 'search') return;
    const evt = input.type === 'range' ? 'input' : 'change';
    input.addEventListener(evt, () => {
      if (input.id === 'filter-price-range') updatePriceDisplay('desktop');
      renderCourses({ history: input.type === 'range' ? 'replace' : 'push' });
      const group = FILTER_GROUPS.find(g => inputName(g, 'desktop') === input.name);
      emitCatalogueEvent('catalogue_filter_change', { group: group ? group.key : (input.id || 'other'), result_count: _lastRender.count });
    });
    if (input.type === 'range') input.addEventListener('change', () => syncUrl('push'));
  });

  document.getElementById('clear-all-filters')?.addEventListener('click', resetAllFilters);
  document.getElementById('mobile-clear-all')?.addEventListener('click', resetAllFilters);
}
let _lastCommittedSearch = '';
function commitSearch(scope, soft) {
  const q = (searchInput(scope)?.value || '').trim();
  if (q === _lastCommittedSearch && soft) return;
  _lastCommittedSearch = q;
  renderCourses({ history: 'push' });
  const r = _lastRender.search;
  if (q) emitCatalogueEvent('catalogue_search', { query_length: q.length, token_count: r ? r.tokens.length : 0, result_count: _lastRender.count, exact: r ? !!r.exact : null, partial: r ? !!r.partial : null, concept_count: r ? r.concepts.length : 0, has_filters: stateHasFilters(_lastRender.state || emptyState()) });
}

/* Synchronize Mobile and Desktop Sort Selects */
function initMobileSortSync() {
  const mobSort = document.getElementById('mobile-sort-select');
  const deskSort = document.getElementById('sort-select');
  if (mobSort) {
    mobSort.addEventListener('change', () => {
      _userPickedSort = true;
      if (deskSort) deskSort.value = mobSort.value;
      renderCourses({ history: 'push' });
    });
  }
}

function resetAllFilters() {
  const keepSort = readStateFrom('desktop').sort;
  const e = emptyState(); e.sort = keepSort;
  applyStateTo('desktop', e);
  applyStateTo('sheet', e);
  const quickTracks = document.getElementById('courses-quick-tracks');
  if (quickTracks) {
    quickTracks.querySelectorAll('.quick-track-btn').forEach(b => b.classList.remove('active'));
    quickTracks.querySelector('.quick-track-btn[data-track="all"]')?.classList.add('active');
  }
  emitCatalogueEvent('catalogue_filters_cleared', {});
  renderCourses({ history: 'push' });
}
window.resetAllFilters = resetAllFilters;

/* ============================================================
   ACTIVE FILTER CHIPS (desktop + mobile), generated from the state model
   ============================================================ */
function updateActiveFilterChips() {
  const desktopBar = document.getElementById('active-filters-bar');
  const mobileBar = document.getElementById('mobile-active-chips');
  const mobileClearBtn = document.getElementById('mobile-clear-all');
  const badge = document.getElementById('mobile-filter-count-badge');
  const s = readStateFrom('desktop');
  const chips = [];
  const rerender = () => renderCourses({ history: 'push' });

  if (s.search) chips.push({ label: `“${s.search}”`, clear: () => { const i = searchInput('desktop'); if (i) i.value = ''; rerender(); } });
  FILTER_GROUPS.forEach(g => {
    (s[g.key] || []).forEach(v => {
      chips.push({ label: valueLabel(g, v), group: g.label, clear: () => { const cb = scopeRoot('desktop')?.querySelector(`input[name="${inputName(g, 'desktop')}"][value="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : v}"]`); if (cb) cb.checked = false; rerender(); } });
    });
  });
  if (s.budgetMax != null) chips.push({ label: `Up to ₹${s.budgetMax.toLocaleString('en-IN')}`, group: 'Budget', clear: () => { const p = priceInput('desktop'); if (p) { p.value = PRICE_CEILING; updatePriceDisplay('desktop'); } rerender(); } });
  if (s.placement) chips.push({ label: '🎯 Placement assistance', clear: () => { const cb = placementInput('desktop'); if (cb) cb.checked = false; rerender(); } });
  if (s.demo) chips.push({ label: '2-Day free demo', clear: () => { const cb = demoInput('desktop'); if (cb) cb.checked = false; rerender(); } });

  window._activeChips = chips;
  const chipHtml = (cls, removeCls) => chips.map((c, i) => `
        <span class="${cls}">
          <span>${escapeHTML(c.label)}</span>
          <button type="button" class="${removeCls}" onclick="removeChip(${i})" aria-label="Remove filter ${escapeHTML(c.label)}">✕</button>
        </span>`).join('');

  if (desktopBar) {
    if (chips.length === 0) { desktopBar.innerHTML = ''; desktopBar.setAttribute('hidden', ''); }
    else { desktopBar.removeAttribute('hidden'); desktopBar.innerHTML = chipHtml('filter-chip', 'filter-chip-remove') + (chips.length > 1 ? '<button type="button" class="filter-chip filter-chip-clear" onclick="resetAllFilters()">Clear all</button>' : ''); }
  }
  if (mobileBar) {
    if (chips.length === 0) { mobileBar.innerHTML = ''; mobileBar.style.display = 'none'; }
    else { mobileBar.style.display = 'flex'; mobileBar.innerHTML = chipHtml('mobile-chip', 'mobile-chip-remove'); }
  }
  if (mobileClearBtn) mobileClearBtn.style.display = chips.length > 0 ? 'inline-block' : 'none';
  if (badge) {
    const n = chips.length - (s.search ? 1 : 0);
    if (n > 0) { badge.textContent = n; badge.style.display = 'inline-flex'; } else badge.style.display = 'none';
  }
}

window.removeChip = (index) => {
  if (window._activeChips && window._activeChips[index]) {
    window._activeChips[index].clear();
  }
};

/* ============================================================
   AUTOCOMPLETE — accessible combobox over the search engine's suggestions,
   grouped Courses / Skills / Tools / Career goals / Academies.
   ============================================================ */
function initAutocomplete() {
  const eng = getSearchEngine();
  if (!eng) return;
  attachAutocomplete(searchInput('desktop'), 'desktop');
  attachAutocomplete(searchInput('sheet'), 'sheet');
  attachAutocomplete(document.getElementById('hero-search-input'), 'hero');
}
/* Hero search (Phase 05B): same engine and state as the sidebar; submitting scrolls to the results. */
/* ============================================================
   PHASE 05C — PERSONAL SECTIONS
   "Courses That Match Your Goals" (Career Advisor ranking kept in
   sessionStorage by Phase 04), saved courses and recently viewed.
   Everything is read from this browser only; nothing is sent.
   ============================================================ */
function courseMap() {
  const m = new Map();
  getCoursesData().forEach(c => { if (c && c.id) m.set(c.id, c); });
  return m;
}
function renderMatchedSection(map) {
  const section = document.getElementById('matched-courses');
  const grid = document.getElementById('matched-courses-grid');
  if (!section || !grid) return false;
  const ids = getAdvisorRanking() || [];
  const courses = ids.map(id => map.get(id)).filter(Boolean).slice(0, 6);
  if (!courses.length) { section.setAttribute('hidden', ''); grid.innerHTML = ''; return false; }
  grid.innerHTML = courses.map((c, idx) => buildCourseCardHTML(c, idx + 3)).join('');
  const lead = document.getElementById('matched-courses-lead');
  if (lead) lead.textContent = `Your top ${courses.length} of ${ids.length} eligible courses, ranked by the Career Advisor from the answers you gave in this session. Nothing here is stored on our servers.`;
  section.removeAttribute('hidden');
  if (window.NovaShortlist) window.NovaShortlist.enableCards(grid);
  return true;
}
function renderSavedSection(map) {
  const section = document.getElementById('saved-courses');
  const grid = document.getElementById('saved-courses-grid');
  const actions = document.getElementById('saved-courses-actions');
  if (!section || !grid || !window.NovaShortlist) return false;
  const ids = window.NovaShortlist.saved.list();
  const courses = ids.map(id => map.get(id)).filter(Boolean);
  if (!courses.length) { section.setAttribute('hidden', ''); grid.innerHTML = ''; if (actions) actions.innerHTML = ''; return false; }
  grid.innerHTML = courses.map((c, idx) => buildCourseCardHTML(c, idx + 3)).join('');
  if (actions) {
    const compareIds = courses.slice(0, 3).map(c => c.id);
    actions.innerHTML = (courses.length >= 2
      ? `<button type="button" class="btn btn-primary btn-sm" data-compare-open="${escapeHTML(compareIds.join(','))}">Compare ${courses.length > 3 ? 'first 3' : 'saved'} (${compareIds.length})</button>`
      : '<span class="catalogue-personal-hint">Save one more course to compare them side by side.</span>') +
      '<button type="button" class="btn btn-ghost btn-sm" data-saved-clear>Clear saved</button>';
  }
  section.removeAttribute('hidden');
  window.NovaShortlist.enableCards(grid);
  return true;
}
function renderRecentSection(map) {
  const section = document.getElementById('recent-courses');
  const list = document.getElementById('recent-courses-list');
  if (!section || !list || !window.NovaShortlist) return false;
  const courses = window.NovaShortlist.recent.list().map(id => map.get(id)).filter(Boolean);
  if (!courses.length) { section.setAttribute('hidden', ''); list.innerHTML = ''; return false; }
  list.innerHTML = courses.map(c => `<li class="recent-course-item"><a href="/course-detail.html?id=${encodeURIComponent(c.id)}" class="recent-course-link"><span class="recent-course-name">${escapeHTML(c.name)}</span><span class="recent-course-meta">${escapeHTML(c.academy || '')}${c.duration ? ' · ' + escapeHTML(c.duration) : ''}${c.price ? ' · ₹' + Number(c.price).toLocaleString('en-IN') : ''}</span></a></li>`).join('');
  section.removeAttribute('hidden');
  return true;
}
function initPersonalSections() {
  const host = document.getElementById('personal-sections');
  if (!host) return;
  const render = () => {
    // Remember where keyboard focus was: a save/compare click inside these grids re-renders them and must not drop focus to <body>.
    const act = document.activeElement;
    const focusInfo = act && host.contains(act) ? {
      attr: ['data-shortlist-toggle', 'data-compare-toggle', 'data-saved-clear', 'data-matched-clear', 'data-compare-open'].find(a => act.hasAttribute(a)) || null,
      id: act.getAttribute('data-shortlist-toggle') || act.getAttribute('data-compare-toggle') || '',
      section: act.closest('section') ? act.closest('section').id : ''
    } : null;
    const map = courseMap();
    const any = [renderMatchedSection(map), renderSavedSection(map), renderRecentSection(map)].some(Boolean);
    if (any) host.removeAttribute('hidden'); else host.setAttribute('hidden', '');
    if (focusInfo && document.activeElement === document.body) {
      const sec = focusInfo.section ? document.getElementById(focusInfo.section) : null;
      const scope = sec && !sec.hasAttribute('hidden') ? sec : host;
      let el = focusInfo.attr && focusInfo.id ? scope.querySelector(`[${focusInfo.attr}="${CSS.escape(focusInfo.id)}"]`) : null;
      if (!el && focusInfo.attr) el = scope.querySelector(`[${focusInfo.attr}]`);
      if (!el) el = (any ? host : (document.getElementById('all-courses') || host)).querySelector('a[href], button:not([disabled])');
      if (el) el.focus({ preventScroll: true });
    }
  };
  render();
  if (window.NovaShortlist) window.NovaShortlist.on(kind => { if (kind === 'saved' || kind === 'recent' || kind === 'external') render(); });
  host.addEventListener('click', e => {
    const clear = e.target.closest('[data-matched-clear]');
    const restart = e.target.closest('[data-matched-restart]');
    if (clear || restart) {
      try { sessionStorage.removeItem('ns_advisor_ranking_v1'); if (restart) sessionStorage.removeItem('ns_career_advisor_v1'); } catch (err) { /* storage unavailable */ }
      ['sort-select', 'mobile-sort-select'].forEach(id => {
        const sel = document.getElementById(id); const opt = sel && sel.querySelector('option[value="recommended"]');
        if (opt) { if (sel.value === 'recommended') sel.value = 'featured'; opt.remove(); }
      });
      emitCatalogueEvent(restart ? 'matched_courses_restart' : 'matched_courses_cleared', {});
      if (clear) {
        e.preventDefault();
        const sel = document.getElementById('sort-select');
        if (sel && normaliseSortKey(sel.value) === 'recommended') sel.value = 'featured';
        render();
        renderCourses({ history: 'replace' });
      }
    }
  });
}

function initHeroSearch() {
  const form = document.getElementById('hero-search-form');
  const input = document.getElementById('hero-search-input');
  if (!form || !input) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    const desk = searchInput('desktop'); if (desk) desk.value = q;
    const sheet = searchInput('sheet'); if (sheet) sheet.value = q;
    commitSearch('desktop');
    scrollToCatalogue();
    announce(q ? `${_lastRender.count} courses for ${q}` : `${_lastRender.count} courses`);
  });
}
/* Explore cards (Phase 05B): goal cards apply the goal filter in place; counts come from the live data. */
function initExploreCards() {
  const eng = getSearchEngine();
  document.querySelectorAll('.explore-goal-card[data-goals]').forEach(card => {
    const goals = (card.getAttribute('data-goals') || '').split(',').map(x => x.trim()).filter(Boolean);
    if (!goals.length) return;
    if (eng) { const n = eng.filter({ goals }).length; const strong = card.querySelector('.explore-goal-count strong'); if (strong && n) strong.textContent = String(n); }
    card.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
      e.preventDefault();
      const keepSort = readStateFrom('desktop').sort;
      const s = emptyState(); s.sort = keepSort; s.goals = goals.slice();
      applyStateTo('desktop', s); applyStateTo('sheet', s);
      const hero = document.getElementById('hero-search-input'); if (hero) hero.value = '';
      _userPickedSort = false;
      renderCourses({ history: 'push' });
      emitCatalogueEvent('catalogue_goal_card', { goals: goals.length, result_count: _lastRender.count });
      scrollToCatalogue();
      announce(`${_lastRender.count} courses for this goal`);
    });
  });
  const courses = getCoursesData();
  document.querySelectorAll('[data-academy-count]').forEach(el => { const id = el.getAttribute('data-academy-count'); const n = courses.filter(c => c.academyId === id).length; if (n) el.textContent = String(n); });
  document.querySelectorAll('[data-academy-from]').forEach(el => { const id = el.getAttribute('data-academy-from'); const fees = courses.filter(c => c.academyId === id && Number(c.price) > 0).map(c => Number(c.price)); if (fees.length) el.textContent = '₹' + Math.min(...fees).toLocaleString('en-IN'); });
}
function attachAutocomplete(input, scope) {
  if (!input) return;
  const wrap = input.parentElement;
  if (!wrap) return;
  wrap.classList.add('has-suggest');
  const listId = `${input.id}-listbox`;
  const list = document.createElement('ul');
  list.id = listId; list.className = 'search-suggest'; list.setAttribute('role', 'listbox'); list.hidden = true;
  wrap.appendChild(list);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', listId);
  input.setAttribute('aria-haspopup', 'listbox');
  input.setAttribute('autocomplete', 'off');
  let items = [], active = -1, timer = null;

  const close = () => { list.hidden = true; list.innerHTML = ''; items = []; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const setActive = (i) => {
    active = i;
    list.querySelectorAll('[role="option"]').forEach((el, k) => { el.classList.toggle('is-active', k === i); el.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    if (i >= 0) { const el = list.querySelector(`#${listId}-opt-${i}`); if (el) { input.setAttribute('aria-activedescendant', el.id); el.scrollIntoView({ block: 'nearest' }); } }
    else input.removeAttribute('aria-activedescendant');
  };
  const render = () => {
    const q = input.value.trim();
    if (q.length < 2) { close(); return; }
    const eng = getSearchEngine();
    const g = eng.suggest(q, { courses: 5, skills: 4, tools: 4, goals: 3, academies: 2 });
    items = [];
    const groups = [
      ['Courses', g.courses.map(c => ({ kind: 'course', id: c.id, label: c.n, sub: c.academy, why: c.why, href: `/course-detail.html?id=${encodeURIComponent(c.id)}` }))],
      ['Skills', g.skills.map(x => ({ kind: 'skill', label: x.label, apply: x.apply }))],
      ['Tools', g.tools.map(x => ({ kind: 'tool', label: x.name, sub: `${x.count} ${x.count === 1 ? 'course' : 'courses'}`, apply: x.apply }))],
      ['Career goals', g.goals.map(x => ({ kind: 'goal', label: x.label, apply: x.apply }))],
      ['Academies', g.academies.map(x => ({ kind: 'academy', label: x.label, apply: x.apply }))]
    ];
    let html = '';
    groups.forEach(([title, arr]) => {
      if (!arr.length) return;
      html += `<li role="presentation" class="search-suggest-group">${title}</li>`;
      arr.forEach(it => {
        const i = items.length; items.push(it);
        html += `<li role="option" id="${listId}-opt-${i}" class="search-suggest-item search-suggest-${it.kind}" data-index="${i}" aria-selected="false"><span class="search-suggest-label">${escapeHTML(it.label)}</span>${it.sub ? `<span class="search-suggest-sub">${escapeHTML(it.sub)}</span>` : ''}${it.why ? `<span class="search-suggest-why">${escapeHTML(it.why)}</span>` : ''}</li>`;
      });
    });
    if (!items.length) { close(); return; }
    list.innerHTML = html; list.hidden = false; input.setAttribute('aria-expanded', 'true'); setActive(-1);
  };
  const choose = (i) => {
    const it = items[i];
    if (!it) return;
    emitCatalogueEvent('catalogue_suggestion_select', { kind: it.kind, scope });
    if (it.kind === 'course') { close(); window.location.href = it.href; return; }
    const apply = it.apply || {};
    const sc = scope === 'hero' ? 'desktop' : scope;
    if (apply.search) {
      input.value = apply.search; close();
      if (scope === 'hero') { const d = searchInput('desktop'); if (d) d.value = apply.search; const sh = searchInput('sheet'); if (sh) sh.value = apply.search; commitSearch('desktop'); scrollToCatalogue(); }
      else if (scope === 'desktop') commitSearch('desktop');
      else input.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const s = readStateFrom(sc);
    s.search = '';
    Object.keys(apply).forEach(k => { if (Array.isArray(apply[k]) && s[k]) apply[k].forEach(v => { if (!s[k].includes(v)) s[k].push(v); }); });
    applyStateTo(sc, s);
    close();
    if (sc === 'desktop') { if (scope === 'hero') input.value = ''; renderCourses({ history: 'push' }); announce(`Filtered by ${it.label}: ${_lastRender.count} courses`); if (scope === 'hero') scrollToCatalogue(); }
    else input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 120); });
  input.addEventListener('focus', () => { if (input.value.trim().length >= 2) render(); });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) { if (e.key === 'ArrowDown' && input.value.trim().length >= 2) { render(); e.preventDefault(); } return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(items.length - 1, active + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(-1, active - 1)); }
    else if (e.key === 'Enter') { if (active >= 0) { e.preventDefault(); e.stopPropagation(); choose(active); } else close(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close();
  });
  list.addEventListener('mousedown', (e) => { e.preventDefault(); });
  list.addEventListener('click', (e) => { const li = e.target.closest('[role="option"]'); if (li) choose(parseInt(li.getAttribute('data-index'), 10)); });
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) close(); });
}
function announce(text) {
  const el = document.getElementById('catalogue-live');
  if (el) { el.textContent = ''; setTimeout(() => { el.textContent = text; }, 30); }
}

/* ============================================================
   MOBILE FILTER BOTTOM SHEET CONTROLLER
   Draft state, live preview count, apply, reset, focus trap
   ============================================================ */
function initMobileFilterSheet() {
  const openBtn = document.getElementById('open-mobile-filters');
  const closeBtn = document.getElementById('close-mobile-filters');
  const backdrop = document.getElementById('mobile-sheet-backdrop');
  const sheet = document.getElementById('mobile-filter-sheet');
  const resetBtn = document.getElementById('sheet-reset-btn');
  const applyBtn = document.getElementById('sheet-apply-btn');
  const previewCountEl = document.getElementById('sheet-preview-count');
  const sheetSearch = document.getElementById('sheet-search-input');
  const sheetSearchClear = document.getElementById('sheet-search-clear');
  const sheetPriceRange = document.getElementById('sheet-price-range');

  if (!openBtn || !sheet) return;

  function updateSheetPreviewCount() {
    if (!previewCountEl) return;
    const draft = readStateFrom('sheet');
    previewCountEl.textContent = filterAndSortCourses(draft).length;
  }
  function syncDraftFromApplied() { applyStateTo('sheet', readStateFrom('desktop')); updateSheetPreviewCount(); }

  function openSheet() {
    syncDraftFromApplied();
    backdrop?.classList.add('open');
    sheet?.classList.add('open');
    openBtn.setAttribute('aria-expanded', 'true');
    sheet.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    document.body.classList.add('filter-sheet-open');
    setInertBehindSheet(true);
    setTimeout(() => { sheet.querySelector('input, button')?.focus(); }, 100);
  }
  // While the sheet is open the page behind it is a modal background: keyboard and screen-reader users must not reach it.
  function setInertBehindSheet(on) {
    Array.from(document.body.children).forEach(el => {
      if (el === sheet || el === backdrop || el.contains(sheet) || /^(SCRIPT|STYLE|LINK)$/.test(el.tagName)) return;
      if (on) { if (!el.hasAttribute('inert')) { el.setAttribute('inert', ''); el.setAttribute('data-ns-sheet-inert', '1'); } }
      else if (el.getAttribute('data-ns-sheet-inert') === '1') { el.removeAttribute('inert'); el.removeAttribute('data-ns-sheet-inert'); }
    });
  }
  function closeSheet() {
    backdrop?.classList.remove('open');
    sheet?.classList.remove('open');
    openBtn.setAttribute('aria-expanded', 'false');
    sheet.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    document.body.classList.remove('filter-sheet-open');
    setInertBehindSheet(false);
    openBtn.focus();
  }
  function applyDraftFilters() {
    const draft = readStateFrom('sheet');
    applyStateTo('desktop', draft);
    closeSheet();
    emitCatalogueEvent('catalogue_sheet_apply', { filter_groups: activeGroupKeys(draft).length, has_search: !!draft.search });
    renderCourses({ history: 'push' });
  }
  function resetDraftFilters() {
    applyStateTo('sheet', emptyState());
    updateSheetPreviewCount();
  }

  openBtn.addEventListener('click', openSheet);
  closeBtn?.addEventListener('click', closeSheet);
  backdrop?.addEventListener('click', closeSheet);
  resetBtn?.addEventListener('click', resetDraftFilters);
  applyBtn?.addEventListener('click', applyDraftFilters);

  sheet.addEventListener('change', (e) => { if (e.target && e.target.matches('input[type="checkbox"]')) updateSheetPreviewCount(); });
  sheetPriceRange?.addEventListener('input', () => { updatePriceDisplay('sheet'); updateSheetPreviewCount(); });
  sheetSearch?.addEventListener('change', updateSheetPreviewCount); // a picked suggestion applies filters and fires change
  sheetSearch?.addEventListener('input', (e) => {
    if (sheetSearchClear) sheetSearchClear.style.display = e.target.value ? 'flex' : 'none';
    updateSheetPreviewCount();
  });
  sheetSearchClear?.addEventListener('click', () => {
    if (sheetSearch) sheetSearch.value = '';
    sheetSearchClear.style.display = 'none';
    updateSheetPreviewCount();
    sheetSearch?.focus();
  });

  // Keyboard accessibility (ESC closes, focus trap)
  document.addEventListener('keydown', (e) => {
    if (!sheet.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(); return; }
    if (e.key === 'Tab') {
      const focusables = Array.from(sheet.querySelectorAll('button, input, [tabindex="0"]')).filter(el => !el.disabled && el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) { if (document.activeElement === first) { e.preventDefault(); last.focus(); } }
      else if (document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}

/* Quick Program Track Tabs logic (Desktop) */
function initQuickTrackTabs() {
  const container = document.getElementById('courses-quick-tracks');
  if (!container) return;

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.quick-track-btn');
    if (!btn) return;
    container.querySelectorAll('.quick-track-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const track = btn.dataset.track;
    document.querySelectorAll('#filters-sidebar input[name="programLevel"]').forEach(cb => cb.checked = false);
    const placementCb = document.getElementById('filter-placement');
    if (placementCb) placementCb.checked = false;
    if (track === 'all') {
      // nothing checked → every programme
    } else if (track === 'placement') {
      if (placementCb) placementCb.checked = true;
    } else {
      const matchCb = Array.from(document.querySelectorAll('#filters-sidebar input[name="programLevel"]')).find(cb => cb.value.includes(track) || track.includes(cb.value));
      if (matchCb) matchCb.checked = true;
    }
    renderCourses({ history: 'push' });
  });
}

function syncQuickTrackTabState() {
  const container = document.getElementById('courses-quick-tracks');
  if (!container) return;
  const checkedLevels = Array.from(document.querySelectorAll('#filters-sidebar input[name="programLevel"]:checked')).map(cb => cb.value);
  const placementChecked = document.getElementById('filter-placement')?.checked || false;
  container.querySelectorAll('.quick-track-btn').forEach(b => b.classList.remove('active'));
  if (placementChecked && checkedLevels.length === 0) {
    container.querySelector('.quick-track-btn[data-track="placement"]')?.classList.add('active');
  } else if (checkedLevels.length === 1) {
    const lvl = checkedLevels[0];
    const matchBtn = Array.from(container.querySelectorAll('.quick-track-btn')).find(b => b.dataset.track && (lvl.includes(b.dataset.track) || b.dataset.track.includes(lvl)));
    if (matchBtn) matchBtn.classList.add('active');
    else container.querySelector('.quick-track-btn[data-track="all"]')?.classList.add('active');
  } else {
    container.querySelector('.quick-track-btn[data-track="all"]')?.classList.add('active');
  }
}
