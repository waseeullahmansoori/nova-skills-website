/* ============================================================
   NOVA SKILLS — COURSE SHORTLIST, RECENTLY VIEWED AND COMPARISON
   Phase 05C. One module, loaded on the catalogue, academy pages,
   course pages and the Career Advisor.

   - Saved courses ("shortlist"): localStorage, stable course ids,
     validated against the published catalogue on every read.
   - Recently viewed: last 8 course ids, clearable.
   - Comparison: up to 3 courses, from any surface, with a
     "Show differences" toggle and an editable "Help Me Decide"
     WhatsApp message that is never sent automatically.
   - Works without storage (in-memory fallback, no errors).
   - No personal data in URLs, events or messages beyond the
     course ids / names the student chose.
   Served raw (not minified). UMD so the Node tests can load it.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.NovaShortlist = factory(root);
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var VERSION = '2026.12.30-c1';
  var KEYS = { saved: 'ns_saved_courses_v1', recent: 'ns_recent_courses_v1', compare: 'ns_compare_courses_v1' };
  var LIMITS = { recent: 8, compare: 3 };
  var CONFIRM_TOTAL = 'Confirm the final payable amount and applicable terms before enrolment.';

  /* ---------------- storage (graceful without localStorage) ---------------- */
  var memory = {};
  var storageState = null; // null = untested, true = usable, false = unavailable
  function storageUsable() {
    if (storageState !== null) return storageState;
    try {
      var s = root.localStorage; var probe = '__ns_probe__';
      s.setItem(probe, '1'); s.removeItem(probe);
      storageState = true;
    } catch (e) { storageState = false; }
    return storageState;
  }
  function readIds(key) {
    var raw = null;
    try { raw = storageUsable() ? root.localStorage.getItem(key) : (memory[key] || null); } catch (e) { raw = memory[key] || null; }
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      var ids = parsed && Array.isArray(parsed.ids) ? parsed.ids : (Array.isArray(parsed) ? parsed : []);
      return ids.filter(function (id) { return typeof id === 'string' && id.length && id.length < 80; });
    } catch (e) { return []; }
  }
  function writeIds(key, ids) {
    var payload = JSON.stringify({ v: 1, ids: ids });
    memory[key] = payload;
    try { if (storageUsable()) root.localStorage.setItem(key, payload); } catch (e) { /* quota or privacy mode: memory copy keeps the session working */ }
  }
  function removeKey(key) {
    delete memory[key];
    try { if (storageUsable()) root.localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  /* ---------------- catalogue lookup ---------------- */
  var catalogueCache = null;
  function indexRecordToCourse(r, idx) {
    var ac = idx && idx.academies && idx.academies[r.a];
    return {
      id: r.id, name: r.n, shortDesc: r.x || '', academy: ac ? ac.n : r.a, academyId: r.a,
      programLevel: r.pl, level: r.lvl, duration: r.dur, price: r.fee, originalPrice: r.reg || null,
      deliveryModes: r.modes || [], tools: r.tools || [], placementSupport: !!r.ps, freeDemo: !!r.demo,
      featured: !!r.feat, _fromIndex: true
    };
  }
  function catalogue() {
    if (catalogueCache) return catalogueCache;
    var list = null;
    try {
      if (root.NovaCourseData && typeof root.NovaCourseData.getPublishedCourses === 'function') list = root.NovaCourseData.getPublishedCourses();
      else if (Array.isArray(root.NS_COURSES)) list = root.NS_COURSES;
      else if (typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES)) list = NS_COURSES; // eslint-disable-line no-undef
      else if (root.NS_SEARCH_INDEX && Array.isArray(root.NS_SEARCH_INDEX.courses)) list = root.NS_SEARCH_INDEX.courses.map(function (r) { return indexRecordToCourse(r, root.NS_SEARCH_INDEX); });
    } catch (e) { list = null; }
    if (!list || !list.length) return null; // catalogue not loaded yet: do not cache, do not prune
    var map = {};
    list.forEach(function (c) { if (c && c.id) map[c.id] = c; });
    catalogueCache = { list: list, map: map };
    return catalogueCache;
  }
  function known(id) { var cat = catalogue(); return cat ? !!cat.map[id] : true; }
  function course(id) { var cat = catalogue(); return cat ? cat.map[id] || null : null; }
  function prune(ids) { var cat = catalogue(); if (!cat) return ids; return ids.filter(function (id) { return !!cat.map[id]; }); }
  function facts(id) {
    var idx = root.NS_SEARCH_INDEX;
    if (!idx || !Array.isArray(idx.courses)) return null;
    for (var i = 0; i < idx.courses.length; i++) if (idx.courses[i].id === id) return idx.courses[i];
    return null;
  }

  /* ---------------- events ---------------- */
  var listeners = [];
  function on(fn) { if (typeof fn === 'function') listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
  function emit(kind, detail) {
    listeners.forEach(function (fn) { try { fn(kind, detail || {}); } catch (e) { /* listener errors never break the page */ } });
  }
  function track(name, params) {
    try {
      if (root.NovaAnalytics && typeof root.NovaAnalytics.trackEvent === 'function') root.NovaAnalytics.trackEvent(name, params || {});
    } catch (e) { /* analytics is optional */ }
  }

  /* ---------------- saved courses ---------------- */
  var saved = {
    list: function () { var ids = prune(readIds(KEYS.saved)); return ids; },
    has: function (id) { return saved.list().indexOf(id) >= 0; },
    add: function (id, source) {
      if (!id || !known(id)) return false;
      var ids = saved.list(); if (ids.indexOf(id) >= 0) return true;
      ids.push(id); writeIds(KEYS.saved, ids);
      track('course_saved', { course_id: id, saved_count: ids.length, source: source || 'card' });
      emit('saved', { id: id, ids: ids }); return true;
    },
    remove: function (id, source) {
      var ids = saved.list(); if (ids.indexOf(id) < 0) return false;
      ids = ids.filter(function (x) { return x !== id; }); writeIds(KEYS.saved, ids);
      track('course_unsaved', { course_id: id, saved_count: ids.length, source: source || 'card' });
      emit('saved', { id: id, ids: ids }); return true;
    },
    toggle: function (id, source) { return saved.has(id) ? (saved.remove(id, source), false) : saved.add(id, source); },
    clear: function (source) {
      var n = saved.list().length; removeKey(KEYS.saved);
      track('saved_courses_cleared', { saved_count: n, source: source || 'section' });
      emit('saved', { ids: [] });
    }
  };

  /* ---------------- recently viewed ---------------- */
  var recent = {
    list: function () { return prune(readIds(KEYS.recent)).slice(0, LIMITS.recent); },
    record: function (id) {
      if (!id || !known(id)) return false;
      var ids = readIds(KEYS.recent).filter(function (x) { return x !== id; });
      ids.unshift(id); ids = ids.slice(0, LIMITS.recent); writeIds(KEYS.recent, ids);
      emit('recent', { id: id, ids: ids }); return true;
    },
    clear: function (source) {
      var n = recent.list().length; removeKey(KEYS.recent);
      track('recent_courses_cleared', { recent_count: n, source: source || 'section' });
      emit('recent', { ids: [] });
    }
  };

  /* ---------------- comparison ---------------- */
  var compare = {
    max: LIMITS.compare,
    list: function () { return prune(readIds(KEYS.compare)).slice(0, LIMITS.compare); },
    has: function (id) { return compare.list().indexOf(id) >= 0; },
    isFull: function () { return compare.list().length >= LIMITS.compare; },
    add: function (id, source) {
      if (!id || !known(id)) return { ok: false, reason: 'unknown' };
      var ids = compare.list(); if (ids.indexOf(id) >= 0) return { ok: true, ids: ids };
      if (ids.length >= LIMITS.compare) { emit('compare-full', { id: id, ids: ids }); return { ok: false, reason: 'full', ids: ids }; }
      ids.push(id); writeIds(KEYS.compare, ids);
      track('compare_course_added', { course_id: id, compare_count: ids.length, source: source || 'card' });
      emit('compare', { id: id, ids: ids }); return { ok: true, ids: ids };
    },
    remove: function (id, source) {
      var ids = compare.list(); if (ids.indexOf(id) < 0) return false;
      ids = ids.filter(function (x) { return x !== id; }); writeIds(KEYS.compare, ids);
      track('compare_course_removed', { course_id: id, compare_count: ids.length, source: source || 'card' });
      emit('compare', { id: id, ids: ids }); return true;
    },
    toggle: function (id, source) { return compare.has(id) ? (compare.remove(id, source), { ok: true, removed: true }) : compare.add(id, source); },
    set: function (ids, source) {
      ids = prune((ids || []).filter(function (x, i, a) { return a.indexOf(x) === i; })).slice(0, LIMITS.compare);
      writeIds(KEYS.compare, ids); track('compare_set', { compare_count: ids.length, source: source || 'section' }); emit('compare', { ids: ids }); return ids;
    },
    clear: function (source) {
      var n = compare.list().length; removeKey(KEYS.compare);
      track('compare_cleared', { compare_count: n, source: source || 'tray' });
      emit('compare', { ids: [] });
    }
  };

  /* ---------------- comparison rows ---------------- */
  function inr(n) { n = Number(n); if (!isFinite(n)) return ''; return n.toLocaleString('en-IN'); }
  function text(v, fallback) { if (v === null || v === undefined || v === '' || (typeof v === 'number' && !isFinite(v))) return fallback || '—'; return String(v); }
  function modeLabel(modes) {
    modes = Array.isArray(modes) ? modes : [];
    var online = modes.indexOf('online-live') >= 0, classroom = modes.indexOf('classroom') >= 0, hybrid = modes.indexOf('hybrid') >= 0;
    if (hybrid && !online && !classroom) return 'Hybrid (online + classroom)';
    if (online && (classroom || hybrid)) return 'Live online or classroom';
    if (online) return 'Live online';
    if (classroom) return 'Classroom (Siddharth Nagar)';
    return '—';
  }
  function labelFrom(map, key) {
    if (!map || !key) return null;
    var entry = map[key];
    if (!entry) return null;
    if (typeof entry === 'string') return entry;
    return entry.en || entry.label || null;
  }
  /* Fallback labels mirror data/course-taxonomy.json (used only when the search index labels are not loaded). */
  var LEVEL_LABELS = { complete_beginner: 'Complete beginners welcome', basic_knowledge: 'Some basic knowledge helps', intermediate: 'Intermediate learners', experienced: 'Experienced learners', advanced: 'Advanced learners' };
  var CODING_LABELS = { none: 'No coding needed', optional: 'Coding optional (not needed to complete the course)', light: 'Some light coding or formulas', core: 'Coding is the core skill' };
  var DEVICE_LABELS = { smartphone: 'Smartphone is enough', smartphone_ok: 'Smartphone is enough', basic_computer: 'Any working laptop or desktop', standard_computer: 'Laptop or desktop with 8 GB RAM', performance_computer: 'Laptop or desktop with 16 GB RAM or a graphics card', workstation: 'High-end workstation with dedicated GPU' };
  function deviceText(f) {
    if (!f) return '—';
    var labels = root.NS_SEARCH_INDEX && root.NS_SEARCH_INDEX.labels;
    var base = labelFrom(labels && labels.devices, f.dev) || DEVICE_LABELS[f.dev] || text(f.dev);
    if (f.mob === 1 && f.mobE === 'V') base += ' · verified smartphone compatible';
    else if (f.mob === 0) base += ' · not suitable for smartphone-only study';
    return base;
  }
  function rows(ids) {
    var labels = root.NS_SEARCH_INDEX && root.NS_SEARCH_INDEX.labels;
    var items = ids.map(function (id) { return { course: course(id), facts: facts(id), id: id }; }).filter(function (x) { return x.course; });
    var defs = [
      ['Academy', function (x) { return text(x.course.academy); }],
      ['What you learn', function (x) { return text(x.course.shortDesc); }],
      ['Programme type', function (x) { return text(x.course.programLevel); }],
      ['Learning level', function (x) { var f = x.facts; var bs = f ? (labelFrom(labels && labels.experience, f.bs) || LEVEL_LABELS[f.bs]) : null; return text(bs ? bs + ' · ' + text(x.course.level) : x.course.level); }],
      ['Duration', function (x) { return text(x.course.duration); }],
      ['Learning mode', function (x) { return modeLabel(x.course.deliveryModes); }],
      ['Current course fee', function (x) { return x.course.price ? '₹' + inr(x.course.price) : '—'; }],
      ['Regular fee', function (x) { return x.course.originalPrice && x.course.originalPrice > x.course.price ? '₹' + inr(x.course.originalPrice) + ' (save ₹' + inr(x.course.originalPrice - x.course.price) + ')' : 'No separate regular fee listed'; }],
      ['Final payable amount', function () { return CONFIRM_TOTAL; }],
      ['Coding needed', function (x) { var f = x.facts; return f ? text(labelFrom(labels && labels.coding, f.cr) || CODING_LABELS[f.cr] || f.cr) : '—'; }],
      ['Device', function (x) { return deviceText(x.facts); }],
      ['Key tools', function (x) { var t = x.course.tools || []; return t.length ? t.slice(0, 5).join(', ') + (t.length > 5 ? ' +' + (t.length - 5) + ' more' : '') : '—'; }],
      ['2-Day Free Demo', function (x) { return x.course.freeDemo ? 'Available' : 'Not offered for this course (free counselling is available)'; }],
      ['Placement assistance', function (x) { return x.course.placementSupport ? 'Included (assistance, not a guarantee)' : 'Not part of this course'; }],
      ['Certificate', function () { return 'Verifiable certificate on completion'; }]
    ];
    return defs.map(function (d) {
      var vals = items.map(function (x) { var v; try { v = d[1](x); } catch (e) { v = '—'; } return text(v); });
      var differs = vals.some(function (v) { return v !== vals[0]; });
      return { label: d[0], values: vals, differs: differs };
    });
  }

  /* ---------------- Help Me Decide message (editable, never auto-sent) ---------------- */
  function helpMessage(ids) {
    var names = ids.map(function (id) { var c = course(id); return c ? c.name + ' (' + text(c.duration) + (c.price ? ', ₹' + inr(c.price) : '') + ')' : null; }).filter(Boolean);
    if (!names.length) return 'Hi Nova Skills, I am comparing courses and would like help deciding. Please guide me.';
    return 'Hi Nova Skills, I am comparing these courses and would like help deciding:\n' +
      names.map(function (n, i) { return (i + 1) + '. ' + n; }).join('\n') +
      '\n\nMy goal: \nMy background: \n\nPlease suggest which one suits me and share the next batch details.';
  }
  function whatsappUrl(message) {
    var number = '919695904440';
    try { if (root.CONTACT_CONFIG && root.CONTACT_CONFIG.admissions && root.CONTACT_CONFIG.admissions.whatsappNumber) number = String(root.CONTACT_CONFIG.admissions.whatsappNumber); } catch (e) { /* default */ }
    return 'https://wa.me/' + number + '?text=' + encodeURIComponent(message || '');
  }

  /* ---------------- DOM helpers (browser only) ---------------- */
  var doc = root.document;
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function qsa(sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); }
  function announce(msg) {
    if (!doc) return;
    var live = doc.getElementById('ns-shortlist-live');
    if (!live) { live = doc.createElement('div'); live.id = 'ns-shortlist-live'; live.className = 'sr-only'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); doc.body.appendChild(live); }
    live.textContent = ''; setTimeout(function () { live.textContent = msg; }, 30);
  }
  /* Visible toast only for the few moments that need attention; routine confirmations go to the live region
     (the button state already changes), so repeated saves never pile toasts over the content. */
  function toast(title, message, visible) {
    if (visible) { try { if (typeof root.showToastNotification === 'function') { root.showToastNotification({ title: title, message: message, type: 'success' }); } } catch (e) { /* fall through */ } }
    announce(title + '. ' + (message || ''));
  }

  /* Card controls: unhide and sync every .course-card-tools inside root. */
  function syncCard(card) {
    var id = card.getAttribute('data-course-id'); if (!id) return;
    var tools = card.querySelector('[data-course-tools]'); if (tools) tools.removeAttribute('hidden');
    var s = card.querySelector('[data-shortlist-toggle]'); var c = card.querySelector('[data-compare-toggle]');
    var name = (card.querySelector('.course-title') || {}).textContent || id;
    if (s) { var isSaved = saved.has(id); s.setAttribute('aria-pressed', isSaved ? 'true' : 'false'); var sl = s.querySelector('.course-tool-label'); if (sl) sl.textContent = isSaved ? 'Saved' : 'Save'; s.setAttribute('aria-label', (isSaved ? 'Saved: ' : 'Save: ') + name.trim() + (isSaved ? ' (remove from my saved courses)' : ' (add to my saved courses)')); }
    if (c) { var inCmp = compare.has(id); c.setAttribute('aria-pressed', inCmp ? 'true' : 'false'); var cl = c.querySelector('.course-tool-label'); if (cl) cl.textContent = inCmp ? 'Comparing' : 'Compare'; c.setAttribute('aria-label', (inCmp ? 'Comparing: ' : 'Compare: ') + name.trim() + (inCmp ? ' (remove from comparison)' : ' (add to comparison)')); }
  }
  function enableCards(scope) {
    if (!doc) return 0;
    var cards = qsa('.course-card[data-course-id]', scope || doc);
    cards.forEach(syncCard);
    return cards.length;
  }
  function syncAll() { if (doc) qsa('.course-card[data-course-id]').forEach(syncCard); qsa('[data-shortlist-toggle]:not(.course-save-btn), [data-compare-toggle]:not(.course-compare-btn)').forEach(syncStandalone); }

  /* Standalone buttons (course page hero, advisor cards): same data attributes, own labels. */
  function syncStandalone(btn) {
    var id = btn.getAttribute('data-shortlist-toggle') || btn.getAttribute('data-compare-toggle');
    if (!id) return;
    if (btn.hasAttribute('data-shortlist-toggle')) {
      var isSaved = saved.has(id); btn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
      var l = btn.querySelector('.course-tool-label'); if (l) l.textContent = isSaved ? 'Saved' : btn.getAttribute('data-label-off') || 'Save course';
    } else {
      var inCmp = compare.has(id); btn.setAttribute('aria-pressed', inCmp ? 'true' : 'false');
      var l2 = btn.querySelector('.course-tool-label'); if (l2) l2.textContent = inCmp ? 'In comparison' : btn.getAttribute('data-label-off') || 'Compare';
    }
  }
  function actionButtonsHtml(id, opts) {
    opts = opts || {};
    var c = course(id); var name = c ? c.name : id;
    var isSaved = saved.has(id), inCmp = compare.has(id);
    return '<button type="button" class="course-tool-btn ns-shortlist-action" data-shortlist-toggle="' + esc(id) + '" data-label-off="' + esc(opts.saveLabel || 'Save course') + '" aria-pressed="' + (isSaved ? 'true' : 'false') + '" aria-label="' + esc((isSaved ? 'Saved: ' : 'Save course: ') + name + (isSaved ? ' (remove from my saved courses)' : ' (add to my saved courses)')) + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg><span class="course-tool-label">' + esc(isSaved ? 'Saved' : (opts.saveLabel || 'Save course')) + '</span></button>' +
      '<button type="button" class="course-tool-btn ns-shortlist-action" data-compare-toggle="' + esc(id) + '" data-label-off="' + esc(opts.compareLabel || 'Compare') + '" aria-pressed="' + (inCmp ? 'true' : 'false') + '" aria-label="' + esc((inCmp ? 'In comparison: ' : 'Compare: ') + name + (inCmp ? ' (remove from comparison)' : ' (add to comparison)')) + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/></svg><span class="course-tool-label">' + esc(inCmp ? 'In comparison' : (opts.compareLabel || 'Compare')) + '</span></button>';
  }

  /* ---------------- compare tray ---------------- */
  var trayEl = null;
  function renderTray() {
    if (!doc || !doc.body) return;
    var ids = compare.list();
    if (!trayEl) {
      trayEl = doc.createElement('div'); trayEl.id = 'ns-compare-tray'; trayEl.className = 'ns-compare-tray'; trayEl.setAttribute('role', 'region'); trayEl.setAttribute('aria-label', 'Courses selected for comparison'); trayEl.hidden = true;
      doc.body.appendChild(trayEl);
    }
    if (!ids.length) { trayEl.hidden = true; trayEl.innerHTML = ''; doc.body.classList.remove('has-compare-tray'); return; }
    var chips = ids.map(function (id) { var c = course(id); return '<li class="ns-compare-chip"><span class="ns-compare-chip-name">' + esc(c ? c.name : id) + '</span><button type="button" class="ns-compare-chip-remove" data-compare-remove="' + esc(id) + '" aria-label="Remove ' + esc(c ? c.name : id) + ' from comparison">×</button></li>'; }).join('');
    var slots = LIMITS.compare - ids.length;
    trayEl.innerHTML = '<div class="ns-compare-tray-inner">' +
      '<div class="ns-compare-tray-head"><strong>Compare courses</strong> <span class="ns-compare-tray-count">' + ids.length + ' of ' + LIMITS.compare + ' selected' + (slots > 0 ? ' · add ' + slots + ' more' : '') + '</span></div>' +
      '<ul class="ns-compare-chips">' + chips + '</ul>' +
      '<div class="ns-compare-tray-actions">' +
      '<button type="button" class="btn btn-primary btn-sm" id="ns-compare-open"' + (ids.length < 2 ? ' disabled aria-disabled="true"' : '') + '>Compare' + (ids.length >= 2 ? ' (' + ids.length + ')' : '') + '</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="ns-compare-clear">Clear</button>' +
      '</div></div>' +
      (ids.length < 2 ? '<p class="ns-compare-tray-hint">Add one more course to compare side by side.</p>' : '');
    trayEl.hidden = false; doc.body.classList.add('has-compare-tray');
    try { doc.documentElement.style.setProperty('--ns-tray-h', trayEl.offsetHeight + 'px'); } catch (e) { /* layout not ready */ }
  }

  /* ---------------- compare dialog ---------------- */
  var dialogEl = null, lastFocus = null, showDiffOnly = false;
  function closeDialog() {
    if (!dialogEl) return;
    dialogEl.hidden = true; dialogEl.innerHTML = ''; doc.body.classList.remove('ns-compare-open');
    doc.removeEventListener('keydown', onDialogKey);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* ignore */ } }
  }
  function onDialogKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); closeDialog(); return; }
    if (e.key === 'Tab' && dialogEl && !dialogEl.hidden) {
      var f = qsa('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])', dialogEl).filter(function (el) { return !el.disabled && el.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  function dialogHtml(ids) {
    var items = ids.map(course).filter(Boolean);
    var rs = rows(ids);
    var head = '<tr><th scope="col" class="ns-cmp-rowhead">Course</th>' + items.map(function (c) {
      return '<th scope="col"><div class="ns-cmp-course"><a href="/course-detail.html?id=' + esc(c.id) + '" class="ns-cmp-course-name">' + esc(c.name) + '</a><span class="ns-cmp-course-academy">' + esc(c.academy || '') + '</span><button type="button" class="ns-compare-chip-remove ns-cmp-remove" data-compare-remove="' + esc(c.id) + '" aria-label="Remove ' + esc(c.name) + ' from comparison">Remove</button></div></th>';
    }).join('') + '</tr>';
    var body = rs.map(function (r) {
      return '<tr class="' + (r.differs ? 'is-diff' : 'is-same') + '"' + (showDiffOnly && !r.differs ? ' hidden' : '') + '><th scope="row">' + esc(r.label) + (r.differs ? ' <span class="ns-cmp-diff-mark" aria-label="differs">◆</span>' : '') + '</th>' + r.values.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>';
    }).join('');
    var diffCount = rs.filter(function (r) { return r.differs; }).length;
    return '<div class="ns-compare-dialog-backdrop" data-compare-close></div>' +
      '<div class="ns-compare-dialog" role="dialog" aria-modal="true" aria-labelledby="ns-compare-title">' +
      '<div class="ns-compare-dialog-head"><h2 id="ns-compare-title">Compare courses</h2>' +
      '<div class="ns-compare-dialog-controls"><label class="ns-cmp-toggle"><input type="checkbox" id="ns-compare-diff"' + (showDiffOnly ? ' checked' : '') + ' /> Show differences only <span class="ns-cmp-toggle-count">(' + diffCount + ')</span></label>' +
      '<button type="button" class="ns-compare-close" data-compare-close aria-label="Close comparison">×</button></div></div>' +
      '<p class="ns-compare-note">Fees are the current course fees from the official fee list. ' + esc(CONFIRM_TOTAL) + ' Placement assistance is support, not a guarantee.</p>' +
      '<div class="ns-compare-table-wrap"><table class="ns-compare-table"><caption class="sr-only">Side-by-side comparison of ' + items.length + ' courses</caption><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="ns-compare-help">' +
      '<button type="button" class="btn btn-cta btn-sm" id="ns-compare-help-btn" aria-expanded="false" aria-controls="ns-compare-help-panel">Help Me Decide</button>' +
      '<div class="ns-compare-help-panel" id="ns-compare-help-panel" hidden>' +
      '<label for="ns-compare-help-text"><strong>Your message to the admissions team</strong> — edit it before you open WhatsApp. Nothing is sent until you press Send in WhatsApp.</label>' +
      '<textarea id="ns-compare-help-text" rows="8">' + esc(helpMessage(ids)) + '</textarea>' +
      '<div class="ns-compare-help-actions"><a class="btn btn-primary btn-sm" id="ns-compare-help-open" href="' + esc(whatsappUrl(helpMessage(ids))) + '" target="_blank" rel="noopener noreferrer">Open WhatsApp with this message</a>' +
      '<button type="button" class="btn btn-outline btn-sm" id="ns-compare-help-copy">Copy message</button>' +
      '<button type="button" class="btn btn-outline btn-sm" data-ns-counsellor-entry="compare">Help me decide with the Career Advisor</button></div>' +
      '<p class="ns-compare-help-status" id="ns-compare-help-status" role="status"></p>' +
      '</div></div></div>';
  }
  function openCompare(source) {
    if (!doc) return false;
    var ids = compare.list();
    if (ids.length < 2) { toast('Pick at least two courses', 'Use the Compare button on any course card.', true); return false; }
    lastFocus = doc.activeElement;
    if (!dialogEl) { dialogEl = doc.createElement('div'); dialogEl.id = 'ns-compare-modal'; dialogEl.className = 'ns-compare-modal'; doc.body.appendChild(dialogEl); }
    dialogEl.innerHTML = dialogHtml(ids); dialogEl.hidden = false; doc.body.classList.add('ns-compare-open');
    doc.addEventListener('keydown', onDialogKey);
    track('compare_opened', { compare_count: ids.length, source: source || 'tray' });
    var closeBtn = dialogEl.querySelector('.ns-compare-close'); if (closeBtn) closeBtn.focus();
    return true;
  }
  function refreshDialog() {
    if (!dialogEl || dialogEl.hidden) return;
    var ids = compare.list();
    if (ids.length < 2) { closeDialog(); return; }
    // Keep what the student was doing: an open Help Me Decide panel and any edits to the message survive removing a course.
    var oldPanel = doc.getElementById('ns-compare-help-panel'), oldTa = doc.getElementById('ns-compare-help-text');
    var helpOpen = !!(oldPanel && !oldPanel.hasAttribute('hidden'));
    var edited = oldTa && oldTa.value !== oldTa.defaultValue ? oldTa.value : null;
    dialogEl.innerHTML = dialogHtml(ids);
    if (helpOpen) {
      var panel = doc.getElementById('ns-compare-help-panel'), btn = doc.getElementById('ns-compare-help-btn');
      if (panel) panel.removeAttribute('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      var ta = doc.getElementById('ns-compare-help-text');
      if (ta && edited !== null) ta.value = edited;
      if (ta) { ta.focus(); return; }
    }
    var closeBtn = dialogEl.querySelector('.ns-compare-close'); if (closeBtn) closeBtn.focus();
  }

  /* ---------------- delegated clicks ---------------- */
  var bound = false;
  function onClick(e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var el;
    if ((el = t.closest('[data-shortlist-toggle]'))) {
      e.preventDefault();
      var sid = el.getAttribute('data-shortlist-toggle'); var src = el.closest('[data-shortlist-source]'); var source = src ? src.getAttribute('data-shortlist-source') : (el.classList.contains('course-save-btn') ? 'card' : 'page');
      var nowSaved = saved.toggle(sid, source);
      var c = course(sid);
      toast(nowSaved ? 'Saved to your courses' : 'Removed from saved courses', c ? c.name : '');
      return;
    }
    if ((el = t.closest('[data-compare-toggle]'))) {
      e.preventDefault();
      var cid = el.getAttribute('data-compare-toggle'); var csrc = el.closest('[data-shortlist-source]'); var csource = csrc ? csrc.getAttribute('data-shortlist-source') : (el.classList.contains('course-compare-btn') ? 'card' : 'page');
      var r = compare.toggle(cid, csource);
      if (r && r.ok === false && r.reason === 'full') { toast('You can compare up to 3 courses', 'Remove one from the comparison bar first.', true); }
      else if (r && r.removed) { toast('Removed from comparison', ''); }
      else if (r && r.ok) { var cc = course(cid); var n = compare.list().length; toast('Added to comparison', (cc ? cc.name : '') + (n >= 2 ? ' · Compare (' + n + ') is ready' : ' · add one more to compare')); }
      return;
    }
    if ((el = t.closest('[data-compare-remove]'))) { e.preventDefault(); compare.remove(el.getAttribute('data-compare-remove'), 'tray'); return; }
    if (t.closest('#ns-compare-open')) { e.preventDefault(); openCompare('tray'); return; }
    if (t.closest('#ns-compare-clear')) { e.preventDefault(); compare.clear('tray'); return; }
    if (t.closest('[data-compare-open]')) { e.preventDefault(); var ids = (t.closest('[data-compare-open]').getAttribute('data-compare-open') || '').split(',').filter(Boolean); if (ids.length >= 2) compare.set(ids, 'section'); openCompare('section'); return; }
    if (t.closest('[data-compare-close]')) { e.preventDefault(); closeDialog(); return; }
    if (t.closest('#ns-compare-help-btn')) {
      e.preventDefault();
      var panel = doc.getElementById('ns-compare-help-panel'); var btn = doc.getElementById('ns-compare-help-btn');
      var open = panel.hasAttribute('hidden'); if (open) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { track('compare_help_me_decide', { compare_count: compare.list().length }); var ta = doc.getElementById('ns-compare-help-text'); if (ta) ta.focus(); }
      return;
    }
    if (t.closest('#ns-compare-help-open')) {
      // Build the link from the edited text at click time; the browser then opens WhatsApp, where the student presses Send.
      var link = t.closest('#ns-compare-help-open'); var ta2 = doc.getElementById('ns-compare-help-text');
      if (ta2) link.setAttribute('href', whatsappUrl(ta2.value));
      track('compare_whatsapp_opened', { compare_count: compare.list().length });
      return;
    }
    if (t.closest('#ns-compare-help-copy')) {
      e.preventDefault();
      var ta3 = doc.getElementById('ns-compare-help-text'); var status = doc.getElementById('ns-compare-help-status');
      var done = function (ok) { if (status) status.textContent = ok ? 'Message copied. Paste it in WhatsApp or email.' : 'Copy is not available here. Select the text and copy it manually.'; };
      try { if (root.navigator && root.navigator.clipboard && ta3) root.navigator.clipboard.writeText(ta3.value).then(function () { done(true); }, function () { done(false); }); else done(false); } catch (err) { done(false); }
      return;
    }
    if ((el = t.closest('[data-saved-clear]'))) { e.preventDefault(); saved.clear('section'); toast('Saved courses cleared', ''); return; }
    if ((el = t.closest('[data-recent-clear]'))) { e.preventDefault(); recent.clear('section'); return; }
  }
  function onChange(e) {
    if (e.target && e.target.id === 'ns-compare-diff') {
      showDiffOnly = !!e.target.checked;
      qsa('.ns-compare-table tbody tr.is-same').forEach(function (tr) { if (showDiffOnly) tr.setAttribute('hidden', ''); else tr.removeAttribute('hidden'); });
      track('compare_differences_toggled', { show_differences: showDiffOnly ? 1 : 0 });
    }
  }
  function onInput(e) {
    if (e.target && e.target.id === 'ns-compare-help-text') { var link = doc.getElementById('ns-compare-help-open'); if (link) link.setAttribute('href', whatsappUrl(e.target.value)); }
  }
  function bind() {
    if (bound || !doc) return;
    bound = true;
    doc.addEventListener('click', onClick);
    doc.addEventListener('change', onChange);
    doc.addEventListener('input', onInput);
    on(function (kind) {
      if (kind === 'compare') { renderTray(); refreshDialog(); }
      syncAll();
    });
    // Another tab changed the shortlist: keep this one in step.
    try { root.addEventListener('storage', function (ev) { if (ev && ev.key && (ev.key === KEYS.saved || ev.key === KEYS.compare || ev.key === KEYS.recent)) { renderTray(); syncAll(); emit('external', { key: ev.key }); } }); } catch (e) { /* ignore */ }
  }

  /* ---------------- Career Advisor hook: Save on each recommended course ---------------- */
  function decorateAdvisorCards() {
    if (!doc) return 0;
    var n = 0;
    qsa('.ca-course-card[data-course]:not([data-shortlist-ready])').forEach(function (card) {
      var id = card.getAttribute('data-course'); if (!known(id)) return;
      card.setAttribute('data-shortlist-ready', '1');
      var actions = card.querySelector('.ca-card-actions'); if (!actions) return;
      var wrap = doc.createElement('span'); wrap.className = 'ns-advisor-save'; wrap.setAttribute('data-shortlist-source', 'advisor');
      var c = course(id); var isSaved = saved.has(id);
      wrap.innerHTML = '<button type="button" class="ca-btn ca-btn-outline ca-btn-sm ns-shortlist-action" data-shortlist-toggle="' + esc(id) + '" data-label-off="Save" aria-pressed="' + (isSaved ? 'true' : 'false') + '" aria-label="' + esc((isSaved ? 'Remove ' : 'Save ') + (c ? c.name : id) + (isSaved ? ' from my saved courses' : ' to my saved courses')) + '"><span class="course-tool-label">' + (isSaved ? 'Saved' : 'Save') + '</span></button>';
      actions.appendChild(wrap); n++;
    });
    return n;
  }
  var advisorObserver = null;
  function watchAdvisor() {
    if (!doc || advisorObserver || typeof MutationObserver === 'undefined') return;
    var host = doc.getElementById('ca-results') || doc.getElementById('career-advisor') || doc.body;
    if (!host) return;
    decorateAdvisorCards();
    advisorObserver = new MutationObserver(function () { decorateAdvisorCards(); });
    advisorObserver.observe(host, { childList: true, subtree: true });
  }

  /* ---------------- init ---------------- */
  function init() {
    if (!doc) return;
    bind();
    enableCards();
    syncAll();
    renderTray();
    if (doc.getElementById('ca-results') || doc.querySelector('.ca-course-card')) watchAdvisor();
  }
  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
  }

  return {
    VERSION: VERSION, KEYS: KEYS, LIMITS: LIMITS, CONFIRM_TOTAL: CONFIRM_TOTAL,
    saved: saved, recent: recent, compare: compare,
    rows: rows, helpMessage: helpMessage, whatsappUrl: whatsappUrl, modeLabel: modeLabel,
    course: course, known: known, storageUsable: storageUsable,
    enableCards: enableCards, syncAll: syncAll, actionButtonsHtml: actionButtonsHtml, renderTray: renderTray, openCompare: openCompare, closeCompare: closeDialog,
    decorateAdvisorCards: decorateAdvisorCards, on: on, init: init,
    _resetForTests: function () { catalogueCache = null; storageState = null; memory = {}; listeners = []; }
  };
});
