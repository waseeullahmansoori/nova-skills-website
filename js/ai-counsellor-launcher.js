/* Nova Skills Career Counsellor — launcher (Phase 05F). Tiny by design: draws the floating button and the
   contextual entry points, and loads the counsellor bundle (stylesheet, advisor index, engine, knowledge,
   NLU, dialogue, UI) only on the first click. Nothing auto-opens and no model is downloaded to the device. */
(function (window, document) {
  'use strict';
  if (!window || !document || window.__nsCounsellorLauncher) return;
  window.__nsCounsellorLauncher = true;
  if (document.body.classList.contains('ca-in-advisor') || /\/assessment\.html$/.test(location.pathname)) return; // the Career Advisor page is itself the advisor
  var ASSETS = {
    css: '/css/ai-counsellor.css?v=75947ff18e',
    scripts: [
      ['NS_ADVISOR_INDEX', '/js/advisor-index.js?v=909d30c610'],
      ['NovaAdvisorEngine', '/js/career-advisor-engine.js?v=ffa3a8254c'],
      ['NS_COUNSELLOR_KB', '/js/counsellor-knowledge.js?v=44151722ce'],
      ['NovaCounsellorNLU', '/js/counsellor-nlu.min.js?v=75d56cd8fb'],
      ['NovaCounsellorDialogue', '/js/counsellor-dialogue.min.js?v=1a7ae065f6'],
      ['NovaCounsellorUI', '/js/ai-counsellor.min.js?v=9b8a4e99c3']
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
  /* Page-type resolution (Phase 05H.1, NEW-P05H-11). The page type comes from the route and explicit page metadata only.
     A course is in context ONLY on the course-detail route (validated id from course-detail.js, else the id/course parameter,
     which the dialogue validates against the course index). Nothing is ever inferred from course cards, related-course
     widgets, footer links or any other DOM element, so list pages (home, catalogue, academy, location) never open as a course. */
  function normalisePath(path) { return String(path || '/').replace(/\/index\.html$/, '/').replace(/\.html$/, '').replace(/\/{2,}/g, '/'); }
  function pageType(path) {
    var marker = document.body.getAttribute('data-ns-page'); if (marker === '404') return 'notfound';
    var p = normalisePath(path);
    if (p === '/' || p === '') return 'home';
    if (p === '/courses') return 'catalogue';
    if (p === '/course-detail') return 'course';
    if (p === '/academies' || p === '/academies/') return 'academies';
    if (/^\/academies\/[a-z0-9-]+\/?$/.test(p)) return 'academy';
    if (p === '/branches' || p === '/branches/') return 'location_directory';
    if (/^\/branches\/[a-z0-9-]+\/?$/.test(p)) return 'city';
    if (p === '/blog' || p === '/blog/') return 'blog';
    if (/^\/blog\/[a-z0-9-]+\/?$/.test(p)) return 'article';
    if (p === '/assessment') return 'assessment';
    if (p === '/contact') return 'contact';
    if (p === '/about') return 'about';
    if (/^\/(privacy-policy|terms-and-conditions|refund-policy|msme-registration)\/?$/.test(p)) return 'legal';
    if (/^\/(thank-you|lead-success)\/?$/.test(p)) return 'confirmation';
    return 'generic';
  }
  function courseIdFromRoute() {
    var cur = window.currentCourse && typeof window.currentCourse.id === 'string' ? window.currentCourse.id : null; // set by course-detail.js from the validated course record
    if (cur) return cur;
    var qs = new URLSearchParams(location.search); var raw = (qs.get('id') || qs.get('course') || '').trim();
    return /^[a-z0-9][a-z0-9-]{1,60}$/i.test(raw) ? raw : null;
  }
  function pageContext(entry) {
    var path = location.pathname; var type = pageType(path); var ctx = { page: type };
    if (type === 'course') { var courseId = courseIdFromRoute(); if (courseId) ctx.courseId = courseId; else ctx.page = 'course_unknown'; }
    if (type === 'academy') { var slug = /^\/academies\/([a-z0-9-]+)/.exec(normalisePath(path))[1]; var acs = (window.NS_ADVISOR_INDEX && window.NS_ADVISOR_INDEX.academies) || {}; var hit = null; Object.keys(acs).forEach(function (k) { if (!hit && acs[k] && acs[k].p === '/academies/' + slug + '/') hit = { id: k, name: acs[k].n }; }); if (hit) ctx.academy = hit; }
    if (type === 'city') { var city = /^\/branches\/([a-z0-9-]+)/.exec(normalisePath(path)); var rec = city && window.NS_COUNSELLOR_KB ? (window.NS_COUNSELLOR_KB.cities || []).filter(function (c) { return c.slug === city[1]; })[0] : null; ctx.city = rec || (city ? { slug: city[1], city: city[1].replace(/-/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }) } : null); if (!ctx.city) ctx.page = 'generic'; }
    try { if (window.NovaShortlist && window.NovaShortlist.compare) { var ids = window.NovaShortlist.compare.list(); if (ids && ids.length >= 2) ctx.compareIds = ids; } } catch (e) { /* noop */ }
    if (entry === 'compare' && ctx.compareIds) ctx.page = 'compare';
    if (entry === 'zero_results' || (type === 'catalogue' && document.querySelector('#no-results:not([hidden])'))) ctx.page = 'zero_results';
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
    style.textContent = '#nova-ai-float-btn{position:fixed;right:28px;bottom:104px;z-index:var(--z-float,200);display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:11px 16px;border:0;border-radius:999px;background:linear-gradient(135deg,#011731 0%,#0a2a4d 55%,#047884 100%);color:#fff;font:600 14px/1 var(--font-primary,system-ui,sans-serif);box-shadow:0 10px 28px rgba(1,23,49,.32);cursor:pointer;transition:transform .2s ease,box-shadow .2s ease}#nova-ai-float-btn:hover{transform:translateY(-2px);box-shadow:0 14px 32px rgba(1,23,49,.38)}#nova-ai-float-btn:focus-visible{outline:3px solid #011731;outline-offset:3px}#nova-ai-float-btn svg{width:20px;height:20px;flex:0 0 20px}#nova-ai-float-btn.is-loading{opacity:.75;cursor:progress}#nova-ai-float-btn.is-parked{opacity:0;visibility:hidden;pointer-events:none;transform:translateY(12px)}@media (max-width:640px){#nova-ai-float-btn{right:14px;bottom:calc(88px + env(safe-area-inset-bottom,0px));padding:10px 14px;font-size:13px}}@media (prefers-reduced-motion:reduce){#nova-ai-float-btn{transition:none}}';
    document.head.appendChild(style);
    var b = document.createElement('button'); b.type = 'button'; b.id = 'nova-ai-float-btn'; b.className = 'nova-ai-float-btn ns-counsellor-launcher'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'nova-ai-widget-container'); b.setAttribute('aria-label', 'Open the Nova Skills Career Advisor');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/></svg><span></span>';
    var launcherLabel = pageType(location.pathname) === 'course' ? 'Course help' : 'Career Advisor'; b.querySelector('span').textContent = launcherLabel; b.setAttribute('aria-label', launcherLabel + ': open the Nova Skills Career Advisor');
    b.addEventListener('click', function () { if (window.NovaCounsellorUI && window.NovaCounsellorUI.isOpen()) { window.NovaCounsellorUI.close(); b.setAttribute('aria-expanded', 'false'); return; } openWith('launcher'); });
    document.body.appendChild(b);
    /* Phase 06 (NS-017, brief §13): on the homepage the launcher stays parked while the hero is in view so it never covers
       the hero calls to action on small screens; it appears once the visitor scrolls past the hero. */
    if (pageType(location.pathname) === 'home' && 'IntersectionObserver' in window) {
      var hero = document.getElementById('hero');
      if (hero) {
        b.classList.add('is-parked'); b.setAttribute('data-ns-parked', 'true');
        try { new IntersectionObserver(function (entries) { var onHero = entries.some(function (en) { return en.isIntersecting; }); b.classList.toggle('is-parked', onHero); if (onHero) b.setAttribute('data-ns-parked', 'true'); else b.removeAttribute('data-ns-parked'); }, { threshold: 0.12 }).observe(hero); } catch (e) { b.classList.remove('is-parked'); b.removeAttribute('data-ns-parked'); }
      }
    }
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
  window.NovaCounsellorLauncher = { open: openWith, context: pageContext, pageType: pageType };
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
