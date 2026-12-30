/* Nova Skills Career Counsellor — launcher (Phase 05F). Tiny by design: draws the floating button and the
   contextual entry points, and loads the counsellor bundle (stylesheet, advisor index, engine, knowledge,
   NLU, dialogue, UI) only on the first click. Nothing auto-opens and no model is downloaded to the device. */
(function (window, document) {
  'use strict';
  if (!window || !document || window.__nsCounsellorLauncher) return;
  window.__nsCounsellorLauncher = true;
  if (document.body.classList.contains('ca-in-advisor') || /\/assessment\.html$/.test(location.pathname)) return; // the Career Advisor page is itself the advisor
  var ASSETS = {
    css: '/css/ai-counsellor.css?v=f2eb08a616',
    scripts: [
      ['NS_ADVISOR_INDEX', '/js/advisor-index.js?v=859075a2a1'],
      ['NovaAdvisorEngine', '/js/career-advisor-engine.js?v=7246e3a107'],
      ['NS_COUNSELLOR_KB', '/js/counsellor-knowledge.js?v=4a45472a2d'],
      ['NovaCounsellorNLU', '/js/counsellor-nlu.min.js?v=bb38c8b6bc'],
      ['NovaCounsellorDialogue', '/js/counsellor-dialogue.min.js?v=521ad04ad7'],
      ['NovaCounsellorUI', '/js/ai-counsellor.min.js?v=b7ff6bf3f2']
    ]
  };
  var loading = null;
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.defer = true; s.onload = res; s.onerror = function () { rej(new Error('load ' + src)); }; document.head.appendChild(s); }); }
  function loadCss(href) { if (document.querySelector('link[data-ns-counsellor-css]')) return; var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-ns-counsellor-css', '1'); document.head.appendChild(l); }
  function ensure() {
    if (window.NovaCounsellorUI) return Promise.resolve();
    if (loading) return loading;
    loadCss(ASSETS.css);
    loading = ASSETS.scripts.reduce(function (p, item) { return p.then(function () { return window[item[0]] ? null : loadScript(item[1]); }); }, Promise.resolve()).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  function pageContext(entry) {
    var ctx = { page: 'generic' }; var path = location.pathname;
    var qs = new URLSearchParams(location.search);
    var idFromUrl = /course-detail\.html$/.test(path) ? qs.get('id') : null;
    var cur = window.currentCourse && window.currentCourse.id ? window.currentCourse.id : null;
    var bodyId = document.body.getAttribute('data-course-id') || (document.querySelector('main[data-course-id], article[data-course-id], #course-detail-root[data-course-id]') || {}).getAttribute && (document.querySelector('main[data-course-id], article[data-course-id], #course-detail-root[data-course-id]') || { getAttribute: function () { return null; } }).getAttribute('data-course-id');
    var courseId = cur || idFromUrl || bodyId || null;
    if (courseId) { ctx.page = 'course'; ctx.courseId = courseId; }
    var city = /^\/branches\/([a-z0-9-]+)\/?/.exec(path); if (city && city[1] && window.NS_COUNSELLOR_KB) { var rec = (window.NS_COUNSELLOR_KB.cities || []).filter(function (c) { return c.slug === city[1]; })[0]; if (rec) { ctx.page = 'city'; ctx.city = rec; } } else if (city && city[1]) { ctx.page = 'city'; ctx.city = { slug: city[1], city: city[1].replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }) }; }
    try { if (window.NovaShortlist && window.NovaShortlist.compare) { var ids = window.NovaShortlist.compare.list(); if (ids && ids.length >= 2) ctx.compareIds = ids; } } catch (e) { /* noop */ }
    if (entry === 'compare' && ctx.compareIds) ctx.page = 'compare';
    if (entry === 'zero_results' || (/courses\.html$/.test(path) && document.querySelector('#no-results:not([hidden])'))) ctx.page = 'zero_results';
    return ctx;
  }
  function openWith(entry) {
    var btn = document.getElementById('nova-ai-float-btn'); if (btn) { btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true'); }
    return ensure().then(function () { if (btn) { btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy'); btn.setAttribute('aria-expanded', 'true'); } window.NovaCounsellorUI.open(pageContext(entry)); })
      .catch(function () { if (btn) { btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy'); } var w = document.getElementById('whatsapp-btn'); if (w) w.focus(); });
  }
  /* launcher button: keeps the long-standing #nova-ai-float-btn hook so the sticky bar, compare tray, filter sheet and modal rules in main.css keep positioning it */
  if (!document.getElementById('nova-ai-float-btn')) {
    var style = document.createElement('style'); style.id = 'ns-counsellor-launcher-style';
    style.textContent = '#nova-ai-float-btn{position:fixed;right:28px;bottom:104px;z-index:var(--z-float,200);display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:11px 16px;border:0;border-radius:999px;background:linear-gradient(135deg,#011731 0%,#0a2a4d 55%,#047884 100%);color:#fff;font:600 14px/1 var(--font-primary,system-ui,sans-serif);box-shadow:0 10px 28px rgba(1,23,49,.32);cursor:pointer;transition:transform .2s ease,box-shadow .2s ease}#nova-ai-float-btn:hover{transform:translateY(-2px);box-shadow:0 14px 32px rgba(1,23,49,.38)}#nova-ai-float-btn:focus-visible{outline:3px solid #75d766;outline-offset:3px}#nova-ai-float-btn svg{width:20px;height:20px;flex:0 0 20px}#nova-ai-float-btn .ns-l-dot{position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:50%;background:#75d766;border:2px solid #fff}#nova-ai-float-btn.is-loading{opacity:.75;cursor:progress}@media (max-width:640px){#nova-ai-float-btn{right:14px;bottom:calc(88px + env(safe-area-inset-bottom,0px));padding:10px 14px;font-size:13px}}@media (prefers-reduced-motion:reduce){#nova-ai-float-btn{transition:none}}';
    document.head.appendChild(style);
    var b = document.createElement('button'); b.type = 'button'; b.id = 'nova-ai-float-btn'; b.className = 'nova-ai-float-btn ns-counsellor-launcher'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'nova-ai-widget-container'); b.setAttribute('aria-label', 'Open the Nova Skills Career Advisor');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/></svg><span>Course help</span><span class="ns-l-dot" aria-hidden="true"></span>';
    b.addEventListener('click', function () { if (window.NovaCounsellorUI && window.NovaCounsellorUI.isOpen()) { window.NovaCounsellorUI.close(); b.setAttribute('aria-expanded', 'false'); return; } openWith('launcher'); });
    document.body.appendChild(b);
  }
  /* contextual entry points (brief §35) */
  function entryButton(kind, label) { var e = document.createElement('button'); e.type = 'button'; e.className = 'ns-counsellor-entry'; e.setAttribute('data-ns-counsellor-entry', kind); e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z"/></svg>'; e.appendChild(document.createTextNode(label)); return e; }
  function placeEntries() {
    var card = document.querySelector('#detail-enroll-card .course-card-body'); if (card && !card.querySelector('[data-ns-counsellor-entry]')) { var demoBtn = card.querySelector('#btn-detail-book-demo'); var eb = entryButton('course', 'Ask about this course'); if (demoBtn && demoBtn.parentNode === card) demoBtn.insertAdjacentElement('afterend', eb); else card.appendChild(eb); }
    var cityRow = document.querySelector('.city-hero-cta-row'); if (cityRow && !cityRow.querySelector('[data-ns-counsellor-entry]')) { var cb = entryButton('city', 'Explore online courses available to you'); cb.classList.add('city-btn'); cityRow.appendChild(cb); }
    var zero = document.querySelector('#no-results'); if (zero && !zero.querySelector('[data-ns-counsellor-entry]')) { var opts = zero.querySelector('#no-results-options') || zero; var zb = entryButton('zero_results', 'Tell me what you want to learn'); (opts.parentNode || zero).insertBefore(zb, opts.nextSibling); }
  }
  document.addEventListener('click', function (e) { var t = e.target.closest('[data-ns-counsellor-entry]'); if (!t) return; e.preventDefault(); openWith(t.getAttribute('data-ns-counsellor-entry')); }, true);
  placeEntries();
  var mo = new MutationObserver(function () { placeEntries(); }); try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) { /* noop */ }
  window.NovaCounsellorLauncher = { open: openWith, context: pageContext };
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
