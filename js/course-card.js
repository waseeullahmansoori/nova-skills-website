/**
 * Nova Skills — shared course card component (Phase 05B).
 *
 * One renderer for every surface that shows a course card: the catalogue (pre-rendered by
 * scripts/build-courses-page.js and re-rendered by courses.js), academy pages (build-academy-pages.js
 * and academy-detail.js), related courses on course pages (build-course-pages.js and course-detail.js)
 * and the homepage featured grid (build-homepage-featured.js).
 *
 * Works in Node (module.exports) and in the browser (window.NovaCourseCard). It reads only the
 * canonical runtime course record (data.js / js/course-data.js): nothing on the card is invented.
 *   - fee lines: "Regular fee" + "Current course fee" + "Save ₹X (NN% OFF)" only when the canonical
 *     record carries a genuine regular price above the current fee; otherwise a single "Course fee".
 *   - badges: only facts present in the record (placement assistance flag, classroom delivery mode,
 *     verified smartphone compatibility / beginner suitability when the caller passes them).
 *   - no countdowns, deadlines, seat counts, popularity or rating claims.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NovaCourseCard = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = '2026.12.30-c1+compact';

  function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // Matches the escaping the enrolment modal bindings have always used (and that the data-integrity suite checks).
  function escapeAttrJs(str) { return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function formatINR(n) { var num = typeof n === 'number' ? n : parseInt(String(n || '0').replace(/\D/g, ''), 10) || 0; return '₹' + num.toLocaleString('en-IN'); }
  function g() { return typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}); }

  var MODE_LABELS = { 'online-live': 'Live online', classroom: 'Classroom', hybrid: 'Hybrid' };
  function modeLabel(course) {
    var modes = Array.isArray(course.deliveryModes) ? course.deliveryModes : [];
    var hasOnline = modes.indexOf('online-live') >= 0, hasClass = modes.indexOf('classroom') >= 0, hasHybrid = modes.indexOf('hybrid') >= 0;
    if (hasOnline && hasClass) return 'Live online or classroom';
    if (hasHybrid && !hasOnline && !hasClass) return 'Hybrid (online + classroom)';
    if (hasOnline) return 'Live online';
    if (hasClass) return 'Classroom';
    if (modes.length) return modes.map(function (m) { return MODE_LABELS[m] || m; }).join(' / ');
    return course.mode ? String(course.mode) : 'Live online';
  }

  function projectLabel(course, deps) {
    if (deps.courseData && typeof deps.courseData.getCourseProjectLabel === 'function') return deps.courseData.getCourseProjectLabel(course);
    if (course.projectDisplayLabel) return course.projectDisplayLabel;
    if (course.projectsMeta && course.projectsMeta.displayLabel) return course.projectsMeta.displayLabel;
    if (course.projectSuppressNumeric) return 'Hands-On Portfolio Projects';
    if (typeof course.liveProjects === 'number' && course.liveProjects > 0) return course.liveProjects + ' Project' + (course.liveProjects === 1 ? '' : 's');
    return 'Portfolio Projects';
  }
  function demoEligible(course, deps) {
    if (deps.courseData && typeof deps.courseData.isCourseDemoEligible === 'function') return !!deps.courseData.isCourseDemoEligible(course);
    if (typeof course.freeDemo === 'boolean') return course.freeDemo;
    if (typeof course.demo_available === 'boolean') return course.demo_available;
    return false;
  }
  function courseUrl(course, deps) {
    if (deps.courseData && typeof deps.courseData.getCourseDetailUrl === 'function') return deps.courseData.getCourseDetailUrl(course);
    return '/course-detail.html?id=' + encodeURIComponent(course.id);
  }
  function iconHtml(course, deps, size) {
    var icons = deps.icons || g().NovaIcons;
    if (icons && typeof icons.renderCourseIcon === 'function') return icons.renderCourseIcon(course.icon || course, size ? { fontSize: size } : undefined);
    return '<span style="font-size:' + (size || '3.5rem') + '; filter:drop-shadow(0 8px 16px rgba(0,0,0,0.2));">' + escapeHTML(course.icon || '🎓') + '</span>';
  }
  function academyTagHtml(course, deps) {
    var icons = deps.icons || g().NovaIcons;
    if (icons && typeof icons.renderAcademyTagHtml === 'function') return icons.renderAcademyTagHtml(course.academyId || course.academy);
    return escapeHTML(course.academy || 'Academy');
  }
  function mediaHtml(course, deps, opts) {
    var rec = opts.image || (course.images && course.images.card) || null;
    if (!rec || !rec.desktop) return { cls: '', inner: iconHtml(course, deps, opts.iconSize) };
    var loading = opts.loading || (typeof opts.index === 'number' && opts.index < 3 ? 'eager' : 'lazy');
    var mobile = rec.mobile || rec.desktop;
    return {
      cls: ' has-course-visual',
      inner: '<picture class="course-thumb-picture"><source media="(min-width: 768px)" srcset="' + escapeHTML(rec.desktop) + '" type="' + escapeHTML(rec.mimeType || 'image/webp') + '" width="' + (rec.width || 800) + '" height="' + (rec.height || 600) + '" /><img src="' + escapeHTML(mobile) + '" alt="' + escapeHTML(rec.alt || course.name) + '" class="course-thumb-img" width="' + (rec.mobileWidth || 600) + '" height="' + (rec.mobileHeight || 450) + '" loading="' + loading + '" decoding="async" /></picture>'
    };
  }

  var ICON = {
    clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>',
    level: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20h4V10H4zM10 20h4V4h-4zM16 20h4v-7h-4z"></path></svg>',
    mode: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"></rect><path d="M8 20h8M12 16v4"></path></svg>',
    heart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg>',
    compare: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 3v18M15 3v18M3 9h18M3 15h18"></path></svg>',
    calendar: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><path d="m9 16 2 2 4-4"></path></svg>'
  };

  function trackClass(progLevel) { if (/Career/.test(progLevel)) return 'track-career'; if (/Professional/.test(progLevel)) return 'track-pro'; return 'track-cert'; }

  /**
   * Evidence-based badges. Each one maps to a field of the canonical record (or to a fact the caller
   * passes in `opts.facts`, e.g. from the search index: { beginner: true, smartphone: true }).
   */
  function badgeList(course, opts) {
    var out = [];
    var modes = Array.isArray(course.deliveryModes) ? course.deliveryModes : [];
    if (course.placementSupport) out.push({ k: 'placement', t: 'Placement assistance' });
    if (modes.indexOf('classroom') >= 0 || modes.indexOf('hybrid') >= 0) out.push({ k: 'classroom', t: 'Classroom option' });
    var f = opts.facts || {};
    if (f.smartphone) out.push({ k: 'smartphone', t: 'Works on a smartphone' });
    if (f.beginner) out.push({ k: 'beginner', t: 'Beginner-friendly' });
    return out.slice(0, 3);
  }

  function pricingHtml(course) {
    var fee = typeof course.price === 'number' ? course.price : 0;
    var regular = typeof course.originalPrice === 'number' ? course.originalPrice : 0;
    var hasOffer = regular > fee && fee > 0;
    var pct = hasOffer ? Math.round(((regular - fee) / regular) * 100) : 0; // always computed from the two canonical prices
    var html = '<div class="course-pricing course-pricing-row">\n            <div class="course-price-block">';
    if (hasOffer) html += '\n              <span class="price-line price-line-regular"><span class="price-label">Regular fee</span> <span class="price-original">' + formatINR(regular) + '</span></span>';
    html += '\n              <span class="price-line price-line-current"><span class="price-label">' + (hasOffer ? 'Current course fee' : 'Course fee') + '</span> <span class="price-current">' + formatINR(fee) + '</span></span>\n            </div>';
    if (hasOffer) html += '\n            <span class="price-off">Save ' + formatINR(regular - fee) + ' (' + pct + '% OFF)</span>';
    html += '\n          </div>';
    return html;
  }

  /**
   * render(course, opts)
   *   opts.index        position in a grid (first three images load eagerly)
   *   opts.sourceCta    analytics label for the demo chip (e.g. 'catalogue_card_demo')
   *   opts.whyText      "Matches: …" explanation line (catalogue search)
   *   opts.facts        { beginner, smartphone, noCoding } evidence flags from the search index
   *   opts.extraClass   extra classes on the root element
   *   opts.tag          root element tag ('div' default, 'article' on the homepage)
   *   opts.id           id attribute on the root element
   *   opts.headingTag   'h3' (default) or 'h4'
   *   opts.hotTag       text for the corner tag (defaults to '★ Featured' when the record is featured)
   *   opts.levelBadge   overrides the level text in the image overlay
   *   opts.image        overrides images.card ({desktop, mobile, alt, width, height, mimeType})
   *   opts.features     overrides the feature pills ([text, …])
   *   opts.dataAttrs    extra data attributes ({ level: 'beginner' } → data-level="beginner")
   *   opts.thumbHeight  inline height for the thumbnail (related-course cards)
   *   opts.deps         { courseData, icons } (Node builders pass them; the browser uses globals)
   */
  /* Compact variant (homepage featured courses, Phase 06.6): artwork, name, one outcome, duration, level, mode, verified fee,
     View Course, plus the shared Save / Compare tools. opts.outcome (text), opts.rank (1-based order label), opts.levelBadge. */
  function demoChipHtml(course, deps, sourceCta) {
    if (!demoEligible(course, deps)) return '';
    var safeId = escapeAttrJs(course.id), safeName = escapeAttrJs(course.name), safeAcademy = escapeAttrJs(course.academy);
    return '\n          <div class="course-demo-indicator">\n            <button type="button" class="course-demo-chip" onclick="if(typeof NovaAnalytics!==\'undefined\'&&NovaAnalytics.trackCourseSelect){NovaAnalytics.trackCourseSelect(\'' + safeId + '\',\'' + escapeAttrJs(sourceCta) + '\');}if(typeof openDemoModal===\'function\'){openDemoModal({courseId:\'' + safeId + '\', courseName:\'' + safeName + '\', academyName:\'' + safeAcademy + '\', sourceCta:\'' + escapeAttrJs(sourceCta) + '\'});}">\n              ' + ICON.calendar + '\n              <span class="demo-chip-text">2-Day Free Demo Available</span>\n            </button>\n          </div>';
  }

  function renderCompact(course, opts) {
    var deps = opts.deps || { courseData: g().NovaCourseData, icons: g().NovaIcons };
    var url = courseUrl(course, deps);
    var progLevel = course.programLevel || 'Certification Course';
    var media = mediaHtml(course, deps, opts);
    var hTag = opts.headingTag || 'h3';
    var dataAttrs = '';
    Object.keys(opts.dataAttrs || {}).forEach(function (k) { dataAttrs += ' data-' + k + '="' + escapeHTML(opts.dataAttrs[k]) + '"'; });
    var tag = opts.tag || 'article';
    var rank = opts.rank ? String(opts.rank).padStart(2, '0') : '';
    return '\n    <' + tag + ' class="course-card course-card-compact' + (opts.extraClass ? ' ' + opts.extraClass : '') + '" data-category="' + escapeHTML(course.academyId) + '" data-course-id="' + escapeHTML(course.id) + '"' + (opts.id ? ' id="' + escapeHTML(opts.id) + '"' : '') + dataAttrs + '>' +
      (rank ? '\n      <span class="featured-rank" aria-hidden="true">' + rank + '</span>' : '') +
      '\n      <div class="course-thumbnail' + media.cls + '">' +
      '\n        <div class="course-thumb-bg' + media.cls + '" style="background:' + escapeHTML(opts.thumbBg || course.color || 'linear-gradient(135deg, #0599a8, #011731)') + '">\n          ' + media.inner + '\n        </div>' +
      '\n        <div class="course-duration-badge">' + ICON.clock + ' ' + escapeHTML(course.duration || 'Flexible') + '</div>\n      </div>' +
      '\n      <div class="course-body">' +
      '\n        <div class="course-meta-header">\n          <div class="course-academy-tag">' + academyTagHtml(course, deps) + '</div>\n          <span class="course-track-pill ' + trackClass(progLevel) + '">' + escapeHTML(progLevel) + '</span>\n        </div>' +
      '\n        <' + hTag + ' class="course-title"><a href="' + escapeHTML(url) + '">' + escapeHTML(course.name) + '</a></' + hTag + '>' +
      (opts.outcome ? '\n        <p class="course-outcome">' + escapeHTML(opts.outcome) + '</p>' : '') +
      '\n        <ul class="course-facts" aria-label="Duration, level and learning mode">' +
      '\n          <li class="course-fact">' + ICON.clock + '<span>' + escapeHTML(course.duration || 'Flexible') + '</span></li>' +
      '\n          <li class="course-fact">' + ICON.level + '<span>' + escapeHTML(opts.levelBadge || course.level || 'All levels') + '</span></li>' +
      '\n          <li class="course-fact">' + ICON.mode + '<span>' + escapeHTML(modeLabel(course)) + '</span></li>\n        </ul>' +
      '\n        <div class="course-footer course-footer-stack">' + demoChipHtml(course, deps, opts.sourceCta || 'course_card_demo') +
      '\n          ' + pricingHtml(course) +
      '\n          <div class="course-card-actions">' +
      '\n            <a href="' + escapeHTML(url) + '" class="btn btn-primary btn-sm">View Course →</a>' +
      '\n          </div>' +
      '\n          <div class="course-card-tools" data-course-tools hidden>' +
      '\n            <button type="button" class="course-tool-btn course-save-btn" data-shortlist-toggle="' + escapeHTML(course.id) + '" aria-pressed="false" aria-label="Save course: ' + escapeHTML(course.name) + '">' + ICON.heart + '<span class="course-tool-label">Save course</span></button>' +
      '\n            <button type="button" class="course-tool-btn course-compare-btn" data-compare-toggle="' + escapeHTML(course.id) + '" aria-pressed="false" aria-label="Compare: ' + escapeHTML(course.name) + '">' + ICON.compare + '<span class="course-tool-label">Compare</span></button>' +
      '\n          </div>' +
      '\n        </div>\n      </div>\n    </' + tag + '>';
  }

  function render(course, opts) {
    opts = opts || {};
    if (opts.variant === 'compact') return renderCompact(course, opts);
    var deps = opts.deps || { courseData: g().NovaCourseData, icons: g().NovaIcons };
    var url = courseUrl(course, deps);
    var progLevel = course.programLevel || 'Certification Course';
    var safeName = escapeAttrJs(course.name), safeAcademy = escapeAttrJs(course.academy), safeDuration = escapeAttrJs(course.duration || '');
    var safePrice = formatINR(course.price), safeId = escapeAttrJs(course.id);
    var media = mediaHtml(course, deps, opts);
    var hTag = opts.headingTag || 'h3';
    var hotTag = opts.hotTag !== undefined ? opts.hotTag : (course.featured ? '★ Featured' : null);
    var tools = Array.isArray(course.tools) ? course.tools.slice(0, 3) : [];
    var badges = badgeList(course, opts);
    var features = Array.isArray(opts.features) ? opts.features : [projectLabel(course, deps), 'Verifiable certificate'];
    var dataAttrs = '';
    Object.keys(opts.dataAttrs || {}).forEach(function (k) { dataAttrs += ' data-' + k + '="' + escapeHTML(opts.dataAttrs[k]) + '"'; });
    var tag = opts.tag || 'div';
    var demo = demoEligible(course, deps);
    var sourceCta = opts.sourceCta || 'course_card_demo';

    return '\n    <' + tag + ' class="course-card' + (opts.extraClass ? ' ' + opts.extraClass : '') + '" data-category="' + escapeHTML(course.academyId) + '" data-course-id="' + escapeHTML(course.id) + '"' + (opts.id ? ' id="' + escapeHTML(opts.id) + '"' : '') + dataAttrs + '>' +
      (hotTag ? '\n      <span class="course-hot-tag">' + escapeHTML(hotTag) + '</span>' : '') +
      '\n      <div class="course-thumbnail' + media.cls + '"' + (opts.thumbHeight ? ' style="height:' + escapeHTML(opts.thumbHeight) + ';"' : '') + '>' +
      '\n        <div class="course-thumb-bg' + media.cls + '" style="background:' + escapeHTML(opts.thumbBg || course.color || 'linear-gradient(135deg, #0599a8, #011731)') + '">\n          ' + media.inner + '\n        </div>' +
      '\n        <div class="course-badge-overlay">\n          <span class="course-level-badge">' + escapeHTML(opts.levelBadge || course.level || 'All Levels') + '</span>\n        </div>' +
      '\n        <div class="course-duration-badge">⏱️ ' + escapeHTML(course.duration || 'Flexible') + '</div>\n      </div>' +
      '\n      <div class="course-body">' +
      '\n        <div class="course-meta-header">\n          <div class="course-academy-tag">' + academyTagHtml(course, deps) + '</div>\n          <span class="course-track-pill ' + trackClass(progLevel) + '">' + escapeHTML(progLevel) + '</span>\n        </div>' +
      '\n        <' + hTag + ' class="course-title"><a href="' + escapeHTML(url) + '">' + escapeHTML(course.name) + '</a></' + hTag + '>' +
      '\n        <p class="course-desc">' + escapeHTML(course.shortDesc || '') + '</p>' +
      (opts.whyText ? '\n        <p class="course-match-why">' + escapeHTML(opts.whyText) + '</p>' : '') +
      '\n        <ul class="course-facts" aria-label="Duration, level and learning mode">' +
      '\n          <li class="course-fact">' + ICON.clock + '<span>' + escapeHTML(course.duration || 'Flexible') + '</span></li>' +
      '\n          <li class="course-fact">' + ICON.level + '<span>' + escapeHTML(opts.levelBadge || course.level || 'All levels') + '</span></li>' +
      '\n          <li class="course-fact">' + ICON.mode + '<span>' + escapeHTML(modeLabel(course)) + '</span></li>\n        </ul>' +
      (badges.length ? '\n        <div class="course-badges">' + badges.map(function (b) { return '<span class="course-badge course-badge-' + b.k + '">' + escapeHTML(b.t) + '</span>'; }).join('') + '</div>' : '') +
      (tools.length ? '\n        <div class="course-tools-preview"><span class="tools-label">Key Tools:</span><div class="tools-tag-list">' + tools.map(function (t) { return '<span class="tool-tag">' + escapeHTML(t) + '</span>'; }).join(' ') + '</div></div>' : '') +
      '\n        <div class="course-features">' + features.map(function (f) { return '<span class="feature-item">' + escapeHTML(f) + '</span>'; }).join('') + '</div>' +
      '\n        <div class="course-footer course-footer-stack">' +
      (demo ? '\n          <div class="course-demo-indicator">\n            <button type="button" class="course-demo-chip" onclick="if(typeof NovaAnalytics!==\'undefined\'&&NovaAnalytics.trackCourseSelect){NovaAnalytics.trackCourseSelect(\'' + safeId + '\',\'' + escapeAttrJs(sourceCta) + '\');}if(typeof openDemoModal===\'function\'){openDemoModal({courseId:\'' + safeId + '\', courseName:\'' + safeName + '\', academyName:\'' + safeAcademy + '\', sourceCta:\'' + escapeAttrJs(sourceCta) + '\'});}">\n              ' + ICON.calendar + '\n              <span class="demo-chip-text">2-Day Free Demo Available</span>\n            </button>\n          </div>' : '') +
      '\n          ' + pricingHtml(course) +
      '\n          <div class="course-card-actions">' +
      '\n            <a href="' + escapeHTML(url) + '" class="btn btn-primary btn-sm">View Course Details →</a>' +
      '\n            <button type="button" class="btn btn-outline btn-sm" onclick="openEnrollmentModal(\'' + safeName + '\', \'' + safeAcademy + '\', \'' + safeDuration + '\', \'' + safePrice + '\', \'' + safeId + '\')">Enroll Now →</button>' +
      '\n          </div>' +
      '\n          <div class="course-card-tools" data-course-tools hidden>' +
      '\n            <button type="button" class="course-tool-btn course-save-btn" data-shortlist-toggle="' + escapeHTML(course.id) + '" aria-pressed="false" aria-label="Save course: ' + escapeHTML(course.name) + '">' + ICON.heart + '<span class="course-tool-label">Save</span></button>' +
      '\n            <button type="button" class="course-tool-btn course-compare-btn" data-compare-toggle="' + escapeHTML(course.id) + '" aria-pressed="false" aria-label="Compare: ' + escapeHTML(course.name) + '">' + ICON.compare + '<span class="course-tool-label">Compare</span></button>' +
      '\n          </div>' +
      '\n        </div>\n      </div>\n    </' + tag + '>';
  }

  return { VERSION: VERSION, render: render, modeLabel: modeLabel, badgeList: badgeList, pricingHtml: pricingHtml, formatINR: formatINR, escapeHTML: escapeHTML };
});
