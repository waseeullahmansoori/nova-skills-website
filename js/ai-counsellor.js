/* ============================================================
   Nova Skills Career Counsellor — panel UI (Phase 05F)
   Loaded lazily by js/ai-counsellor-launcher.js after the engine, index, knowledge, NLU and dialogue files.
   Renders the dialogue manager's turns with safe DOM construction (no innerHTML with user or model text),
   keeps only minimal state in sessionStorage (language, consent, extracted preferences; never the transcript,
   never phone numbers), and calls /api/counsellor only when the student has switched AI explanations on.
   ============================================================ */
(function (window, document) {
  'use strict';
  if (!window || !document || window.NovaCounsellorUI) return;
  var STATE_KEY = 'ns_counsellor_state_v1', SID_KEY = 'ns_counsellor_sid_v1';
  var API = '/api/counsellor';
  var kb = window.NS_COUNSELLOR_KB, index = window.NS_ADVISOR_INDEX, E = window.NovaAdvisorEngine, NLU = window.NovaCounsellorNLU, D = window.NovaCounsellorDialogue;
  if (!kb || !index || !E || !NLU || !D) { try { console.warn('[counsellor] dependencies missing'); } catch (e) { /* noop */ } return; }

  var panel = null, log = null, quick = null, input = null, sendBtn = null, consentBox = null, consentWrap = null, modeDot = null, modeText = null, titleEl = null, langBtn = null, countEl = null;
  var dialogue = null, status = null, busy = false, opener = null, context = {}, lang = 'en', consent = false, sid = null, started = false;

  /* ---------------- helpers ---------------- */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; }
  function track(name, params) { try { if (window.NovaAnalytics && typeof window.NovaAnalytics.trackEvent === 'function') window.NovaAnalytics.trackEvent(name, Object.assign({ surface: 'ai_counsellor' }, params || {})); } catch (e) { /* analytics must never break the UI */ } }
  function storage() { try { return window.sessionStorage; } catch (e) { return null; } }
  function loadState() { var s = storage(); if (!s) return null; try { return JSON.parse(s.getItem(STATE_KEY) || 'null'); } catch (e) { return null; } }
  function saveState() { var s = storage(); if (!s || !dialogue) return; try { var st = dialogue.getState(); s.setItem(STATE_KEY, JSON.stringify({ lang: st.lang, consent: st.consent, profile: st.profile, lastCourseId: st.lastCourseId, compareIds: st.compareIds, leadIntent: st.leadIntent })); } catch (e) { /* quota */ } }
  function clearState() { var s = storage(); if (s) { try { s.removeItem(STATE_KEY); } catch (e) { /* noop */ } } }
  function sessionId() { if (sid) return sid; var s = storage(); try { sid = s && s.getItem(SID_KEY); } catch (e) { sid = null; } if (!sid) { var a = new Uint8Array(12); if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a); else for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); sid = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); try { if (s) s.setItem(SID_KEY, sid); } catch (e) { /* noop */ } } return sid; }
  function scrubClient(text) { return String(text || '').replace(/(\+?91[\s-]?)?[6-9]\d{9}/g, '[number]').replace(/\d{10,}/g, '[number]').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').slice(0, 1000); }
  function assistantName() { return status && status.live ? 'Nova Skills AI Career Counsellor' : 'Nova Skills Career Advisor'; }
  function strings() { return dialogue ? dialogue.strings() : D.strings.en; }
  function inr(n) { return D.inr(n); }

  /* ---------------- optional AI explanation (consent only) ---------------- */
  function explain(payload) {
    if (!consent || !status || !status.live) return Promise.resolve({ status: 'local_fallback', reason: status && status.enabled === false ? 'disabled' : 'not_live' });
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null; var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 9000) : null;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify({ sessionId: sessionId(), message: scrubClient(payload.message), lang: payload.lang, prefs: payload.prefs, courseIds: payload.courseIds }) })
      .then(function (r) { return r.json().catch(function () { return { status: 'local_fallback', reason: 'bad_response' }; }); })
      .then(function (j) { if (timer) clearTimeout(timer); return j; })
      .catch(function () { if (timer) clearTimeout(timer); return { status: 'local_fallback', reason: 'network' }; });
  }
  function fetchStatus() {
    return fetch(API, { method: 'GET', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (j) { status = j && typeof j === 'object' ? j : { enabled: false, live: false, mode: 'local_only' }; applyStatus(); return status; });
  }
  function applyStatus() {
    if (!panel) return;
    var live = !!(status && status.live);
    titleEl.textContent = assistantName();
    modeDot.className = 'ns-c-dot' + (live ? ' live' : '');
    modeText.textContent = live ? (lang === 'hi' ? 'AI व्याख्या उपलब्ध (सहमति से)' : 'AI explanations available (with your consent)') : (lang === 'hi' ? 'प्रकाशित जानकारी से उत्तर' : 'Answers from published information');
    consentWrap.hidden = !live;
    if (!live) { consent = false; consentBox.checked = false; if (dialogue) dialogue.setConsent(false); }
  }

  /* ---------------- panel construction ---------------- */
  function build() {
    panel = el('div', 'nova-ai-panel ns-counsellor'); panel.id = 'nova-ai-widget-container'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'ns-c-title'); panel.hidden = true;
    var head = el('header', 'ns-c-head');
    var brand = el('div', 'ns-c-brand'); brand.appendChild(el('span', 'ns-c-logo', 'N'));
    var tw = el('div'); titleEl = el('h2', null, assistantName()); titleEl.id = 'ns-c-title'; var sub = el('p', 'ns-c-sub'); modeDot = el('span', 'ns-c-dot'); modeDot.setAttribute('aria-hidden', 'true'); modeText = el('span', null, ''); sub.appendChild(modeDot); sub.appendChild(modeText); tw.appendChild(titleEl); tw.appendChild(sub); brand.appendChild(tw);
    var tools = el('div', 'ns-c-tools');
    langBtn = el('button', 'ns-c-lang', 'हिं'); langBtn.type = 'button'; langBtn.setAttribute('aria-label', 'Switch language: Hindi'); langBtn.setAttribute('aria-pressed', 'false');
    var clearBtn = el('button', 'ns-c-clear', '↺'); clearBtn.type = 'button'; clearBtn.setAttribute('aria-label', 'Clear conversation'); clearBtn.title = 'Clear conversation';
    var closeBtn = el('button', 'ns-c-close', '×'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Close'); closeBtn.title = 'Close';
    tools.appendChild(langBtn); tools.appendChild(clearBtn); tools.appendChild(closeBtn);
    head.appendChild(brand); head.appendChild(tools);
    log = el('div', 'ns-c-log'); log.id = 'ns-c-log'; log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-relevant', 'additions'); log.tabIndex = 0;
    quick = el('div', 'ns-c-quick'); quick.id = 'ns-c-quick'; quick.setAttribute('role', 'group'); quick.setAttribute('aria-label', 'Suggested replies');
    var form = el('form', 'ns-c-compose'); form.setAttribute('novalidate', '');
    var lab = el('label', 'ns-c-sr', 'Your message'); lab.htmlFor = 'ns-c-input';
    input = el('textarea'); input.id = 'ns-c-input'; input.rows = 1; input.maxLength = 1000; input.placeholder = 'Type your question…'; input.setAttribute('autocomplete', 'off'); input.setAttribute('enterkeyhint', 'send');
    sendBtn = el('button', 'ns-c-send'); sendBtn.type = 'submit'; sendBtn.setAttribute('aria-label', 'Send'); sendBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/></svg>';
    form.appendChild(lab); form.appendChild(input); form.appendChild(sendBtn);
    countEl = el('div', 'ns-c-count', ''); countEl.setAttribute('aria-live', 'polite');
    var foot = el('footer', 'ns-c-foot');
    consentWrap = el('label', 'ns-c-consent'); consentWrap.hidden = true; consentBox = el('input'); consentBox.type = 'checkbox'; consentBox.id = 'ns-c-consent';
    var consentText = el('span', null, 'Allow AI explanations. Your message (with personal details removed) and your preferences are sent to Cloudflare Workers AI; nothing is used for training.');
    consentWrap.appendChild(consentBox); consentWrap.appendChild(consentText);
    var priv = el('p', null, 'Answers come from Nova Skills’ published course data. Fees, batches and anything unpublished are confirmed by a counsellor. '); var pl = el('a', null, 'Privacy'); pl.href = '/privacy-policy/'; priv.appendChild(pl); priv.style.margin = '0';
    foot.appendChild(consentWrap); foot.appendChild(priv);
    panel.appendChild(head); panel.appendChild(log); panel.appendChild(quick); panel.appendChild(form); panel.appendChild(countEl); panel.appendChild(foot);
    document.body.appendChild(panel);

    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
    input.addEventListener('input', function () { autosize(); var n = input.value.length; countEl.textContent = n > 850 ? n + ' / 1000' : ''; countEl.className = 'ns-c-count' + (n > 950 ? ' warn' : ''); });
    closeBtn.addEventListener('click', close);
    clearBtn.addEventListener('click', function () { run({ label: 'Clear', action: 'restart' }); });
    langBtn.addEventListener('click', function () { run({ label: 'Language', action: 'lang', lang: lang === 'hi' ? 'en' : 'hi' }); });
    consentBox.addEventListener('change', function () { consent = !!consentBox.checked; if (dialogue) dialogue.setConsent(consent); track(consent ? 'ai_consent_on' : 'ai_consent_off', {}); saveState(); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    quick.addEventListener('click', function (e) { var b = e.target.closest('button[data-qr]'); if (!b) return; var qr = quickReplies[Number(b.getAttribute('data-qr'))]; if (qr) { appendUser(qr.label); run(qr); } });
    log.addEventListener('click', onLogClick);
  }
  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; }

  /* ---------------- rendering ---------------- */
  var quickReplies = [];
  function appendUser(text) { var m = el('div', 'ns-c-msg user', text); log.appendChild(m); scrollEnd(); }
  function appendBot(text, opts) { var m = el('div', 'ns-c-msg bot' + (opts && opts.ai ? ' ai' : '')); if (opts && opts.badge) m.appendChild(el('span', 'ns-c-badge', opts.badge)); m.appendChild(document.createTextNode(text)); if (opts && opts.note) m.appendChild(el('small', 'ns-c-note', opts.note)); log.appendChild(m); return m; }
  function scrollEnd() { try { log.scrollTop = log.scrollHeight; } catch (e) { /* noop */ } }
  function renderQuick(list) { quickReplies = list || []; quick.textContent = ''; quickReplies.forEach(function (q, i) { var b = el('button', null, q.label); b.type = 'button'; b.setAttribute('data-qr', String(i)); quick.appendChild(b); }); }
  function actionsFor(card, S) {
    var wrap = el('div', 'ns-c-actions');
    var view = el('a', null, S.viewCourse); view.href = card.url; view.setAttribute('data-act', 'view'); view.setAttribute('data-id', card.id); wrap.appendChild(view);
    if (card.freeDemo) { var demo = el('button', 'primary', S.requestDemo); demo.type = 'button'; demo.setAttribute('data-act', 'demo'); demo.setAttribute('data-id', card.id); wrap.appendChild(demo); }
    var road = el('button', null, S.roadmapFor); road.type = 'button'; road.setAttribute('data-act', 'roadmap'); road.setAttribute('data-id', card.id); wrap.appendChild(road);
    var ready = el('button', null, S.readiness); ready.type = 'button'; ready.setAttribute('data-act', 'skill_gap'); ready.setAttribute('data-id', card.id); wrap.appendChild(ready);
    var ask = el('button', null, S.askCounsellor); ask.type = 'button'; ask.setAttribute('data-act', 'handoff'); ask.setAttribute('data-id', card.id); wrap.appendChild(ask);
    return wrap;
  }
  function renderCard(card, S, mode) {
    var c = el('article', 'ns-c-card' + (card.slot === 'BEST_FIT' ? ' best' : '') + (card.blockedBy ? ' blocked' : ''));
    c.appendChild(el('div', 'ns-c-slot', card.slotLabel));
    c.appendChild(el('h3', null, card.name));
    c.appendChild(el('div', 'ns-c-academy', card.academy));
    if (card.labelText && !card.blockedBy) c.appendChild(el('span', 'ns-c-fit ' + (card.label || ''), card.labelText));
    if (card.blockedBy) c.appendChild(el('span', 'ns-c-fit NEEDS_CONFIRMATION', card.blockedBy));
    var facts = el('div', 'ns-c-facts');
    var fee = el('span'); fee.appendChild(el('b', null, card.feeText)); if (card.regularFee) { fee.appendChild(document.createTextNode(' ')); fee.appendChild(el('s', null, '₹' + inr(card.regularFee))); } facts.appendChild(fee);
    facts.appendChild(el('span', null, card.duration)); facts.appendChild(el('span', null, card.level));
    c.appendChild(facts);
    var chips = el('div', 'ns-c-chips'); chips.appendChild(el('span', 'ns-c-chip', card.mobile)); chips.appendChild(el('span', 'ns-c-chip', S[card.coding === 'none' ? 'noCoding' : card.coding === 'optional' ? 'codingOptional' : card.coding === 'light' ? 'codingLight' : 'codingCore'])); if (card.freeDemo) chips.appendChild(el('span', 'ns-c-chip', S.demoYes)); if (card.placementSupport) chips.appendChild(el('span', 'ns-c-chip', S.placementYes)); c.appendChild(chips);
    if (card.reasons && card.reasons.length) { c.appendChild(el('div', 'ns-c-lbl', S.why)); var ul = el('ul'); card.reasons.forEach(function (r) { ul.appendChild(el('li', null, r)); }); c.appendChild(ul); }
    if (card.cautions && card.cautions.length) { c.appendChild(el('div', 'ns-c-lbl', S.keepInMind)); var ul2 = el('ul'); card.cautions.forEach(function (r) { ul2.appendChild(el('li', null, r)); }); c.appendChild(ul2); }
    if (card.confirmations && card.confirmations.length) { var cc = el('div', 'ns-c-chips'); card.confirmations.forEach(function (x) { cc.appendChild(el('span', 'ns-c-chip warn', S.confirm + ': ' + x)); }); c.appendChild(cc); }
    if (card.firstTask) c.appendChild(el('p', 'ns-c-note', S.firstTask.replace('{v}', card.firstTask)));
    c.appendChild(actionsFor(card, S));
    return c;
  }
  function renderMessage(m) {
    var S = strings();
    if (m.type === 'text') { appendBot(m.text, m.ai ? { ai: true, badge: 'AI', note: m.note } : null); return; }
    if (m.type === 'faq') { appendBot(m.text, { badge: lang === 'hi' ? 'प्रकाशित नीति' : 'Published policy' }); return; }
    if (m.type === 'options') { var wrap = el('div', 'ns-c-cards'); (m.options || []).forEach(function (o) { wrap.appendChild(renderCard(o, S, m.mode)); }); log.appendChild(wrap); return; }
    if (m.type === 'nomatch') { appendBot(m.text); if (m.options && m.options.length) { if (m.nearTitle) appendBot(m.nearTitle); var w2 = el('div', 'ns-c-cards'); m.options.forEach(function (o) { w2.appendChild(renderCard(o, S)); }); log.appendChild(w2); } return; }
    if (m.type === 'discovery') { var g = el('div', 'ns-c-cluster'); (m.clusters || []).forEach(function (c, i) { var b = el('button'); b.type = 'button'; b.setAttribute('data-act', 'cluster'); b.setAttribute('data-interest', c.interest); b.appendChild(el('b', null, c.label)); b.appendChild(el('span', null, (c.starter ? c.starter.name + ' · ' + c.starter.feeText : c.courseCount + ' courses'))); g.appendChild(b); }); log.appendChild(g); return; }
    if (m.type === 'compare') {
      var rows = m.options || []; var tw = el('div', 'ns-c-table-wrap'); var tbl = el('table', 'ns-c-table'); var cap = el('caption', 'ns-c-sr', 'Course comparison'); tbl.appendChild(cap);
      var thead = el('thead'); var hr = el('tr'); hr.appendChild(el('th', null, '')); rows.forEach(function (r) { hr.appendChild(el('th', null, r.simpleName || r.name)); }); thead.appendChild(hr); tbl.appendChild(thead);
      var tb = el('tbody');
      [[S.fee, function (r) { return r.feeText + (r.regularFee ? ' (' + S.regular + ' ₹' + inr(r.regularFee) + ')' : ''); }], [S.duration, function (r) { return r.duration; }], ['Level', function (r) { return r.level; }], [S.device, function (r) { return r.mobile; }], ['Coding', function (r) { return S[r.coding === 'none' ? 'noCoding' : r.coding === 'optional' ? 'codingOptional' : r.coding === 'light' ? 'codingLight' : 'codingCore']; }], ['Demo', function (r) { return r.freeDemo ? '✓' : '—'; }], ['Placement support', function (r) { return r.placementSupport ? '✓' : '—'; }]].forEach(function (row) { var tr = el('tr'); tr.appendChild(el('th', null, row[0])); rows.forEach(function (r) { tr.appendChild(el('td', null, row[1](r))); }); tb.appendChild(tr); });
      tbl.appendChild(tb); tw.appendChild(tbl); log.appendChild(tw);
      var acts = el('div', 'ns-c-actions'); rows.forEach(function (r) { var a = el('a', null, S.viewCourse + ': ' + (r.simpleName || r.name)); a.href = r.url; a.setAttribute('data-act', 'view'); a.setAttribute('data-id', r.id); acts.appendChild(a); });
      if (window.NovaShortlist && typeof window.NovaShortlist.openCompare === 'function') { var oc = el('button', 'primary', m.openLabel); oc.type = 'button'; oc.setAttribute('data-act', 'open_compare'); oc.setAttribute('data-ids', (m.courseIds || []).join(',')); acts.appendChild(oc); }
      log.appendChild(acts); return;
    }
    if (m.type === 'roadmap') {
      var rd = el('div', 'ns-c-card ns-c-road'); rd.appendChild(el('div', 'ns-c-slot', S.roadmapFor)); rd.appendChild(el('h3', null, m.course)); rd.appendChild(el('p', null, m.intro));
      if (m.firstTask) rd.appendChild(el('p', 'ns-c-note', S.firstTask.replace('{v}', m.firstTask)));
      var ol = el('ol'); (m.stages || []).forEach(function (s) { ol.appendChild(el('li', null, s.title + (s.lessons ? ' (' + s.lessons + ' lessons)' : ''))); }); rd.appendChild(ol);
      if (m.projects && m.projects.length) rd.appendChild(el('p', null, S.roadmapProjects.replace('{v}', m.projects.join('; '))));
      if (m.nextSteps && m.nextSteps.length) rd.appendChild(el('p', null, S.roadmapNext.replace('{v}', m.nextSteps.join(', '))));
      if (m.careers && m.careers.length) rd.appendChild(el('p', 'ns-c-note', S.roadmapCareers.replace('{v}', m.careers.join(', '))));
      if (m.confirmations && m.confirmations.length) rd.appendChild(el('p', 'ns-c-note', S.unknownLine.replace('{items}', m.confirmations.join(', '))));
      if (m.certification) rd.appendChild(el('p', 'ns-c-note', m.certification));
      log.appendChild(rd); return;
    }
    if (m.type === 'skillgap') { appendBot(m.text); return; }
    if (m.type === 'profile') { var pf = el('div', 'ns-c-profile'); var f = m.fields || {}; var items = [['goal', f.goal ? S.f_goal.replace('{v}', (kb.labels.goals[f.goal] || {})[lang === 'hi' ? 'hi' : 'en'] || f.goal) : null], ['interests', f.interests && f.interests.length ? S.f_interests.replace('{v}', f.interests.map(function (i) { return (kb.labels.interests[i] || {})[lang === 'hi' ? 'hi' : 'en'] || i; }).join(', ')) : null], ['budget', f.budget ? (f.budget.flexible ? S.f_budget_flex : S.f_budget.replace('{v}', inr(f.budget.max))) : null], ['device', f.device ? S.f_device.replace('{v}', S['d_' + f.device]) : null], ['mode', f.mode ? S.f_mode.replace('{v}', S['m_' + f.mode]) : null], ['experience', f.experience ? S.f_experience.replace('{v}', S['e_' + f.experience]) : null]]; items.forEach(function (it) { if (!it[1]) return; var b = el('button', null, it[1] + ' ✎'); b.type = 'button'; b.setAttribute('data-act', 'reask'); b.setAttribute('data-slot', it[0]); pf.appendChild(b); }); appendBot(m.text); log.appendChild(pf); return; }
    if (m.type === 'handoff') { renderHandoff(m, S); return; }
    if (m.text) appendBot(m.text);
  }
  function renderHandoff(m, S) {
    var card = el('div', 'ns-c-card ns-c-handoff'); card.appendChild(el('div', 'ns-c-slot', S.qr_talk));
    var tabs = el('div', 'ns-c-tabs'); tabs.setAttribute('role', 'tablist'); var tEn = el('button', null, 'English'); tEn.type = 'button'; tEn.setAttribute('role', 'tab'); var tHi = el('button', null, 'हिंदी'); tHi.type = 'button'; tHi.setAttribute('role', 'tab'); tabs.appendChild(tEn); tabs.appendChild(tHi); card.appendChild(tabs);
    var ta = el('textarea'); ta.setAttribute('aria-label', 'Message to the counsellor (editable)'); ta.maxLength = 1500; card.appendChild(ta);
    var useHi = m.lang === 'hi'; function setTab(hi) { useHi = hi; tEn.setAttribute('aria-selected', hi ? 'false' : 'true'); tHi.setAttribute('aria-selected', hi ? 'true' : 'false'); ta.value = hi ? m.summaryHi : m.summaryEn; }
    tEn.addEventListener('click', function () { setTab(false); }); tHi.addEventListener('click', function () { setTab(true); }); setTab(useHi);
    card.appendChild(el('p', 'ns-c-hint', lang === 'hi' ? 'भेजने से पहले कुछ भी बदलें। फ़ोन नंबर या निजी जानकारी जोड़ना ज़रूरी नहीं है।' : 'Edit anything before sending. You do not need to add a phone number or personal details here.'));
    var acts = el('div', 'ns-c-actions');
    var wa = el('a', 'primary', m.labels.whatsapp); wa.href = 'https://wa.me/' + m.whatsapp; wa.target = '_blank'; wa.rel = 'noopener noreferrer'; wa.setAttribute('data-act', 'whatsapp');
    wa.addEventListener('click', function () { wa.href = 'https://wa.me/' + m.whatsapp + '?text=' + encodeURIComponent(ta.value.slice(0, 1500)); track('ai_whatsapp_click', { course_id: m.courseId || '', lead_intent: m.leadIntent || '' }); track('ai_human_handoff', { stage: 'whatsapp', course_id: m.courseId || '' }); });
    acts.appendChild(wa);
    var cb = el('button', null, m.labels.counselling); cb.type = 'button'; cb.setAttribute('data-act', 'counselling'); cb.setAttribute('data-id', m.courseId || ''); cb.setAttribute('data-name', m.courseName || ''); acts.appendChild(cb);
    if (m.demoEligible && m.courseId) { var db = el('button', null, m.labels.demo); db.type = 'button'; db.setAttribute('data-act', 'demo'); db.setAttribute('data-id', m.courseId); acts.appendChild(db); }
    var call = el('a', null, m.labels.call); call.href = 'tel:' + m.phoneTel; call.setAttribute('data-act', 'call'); acts.appendChild(call);
    card.appendChild(acts); card.appendChild(el('p', 'ns-c-hint', m.hours));
    log.appendChild(card);
  }
  function onLogClick(e) {
    var t = e.target.closest('[data-act]'); if (!t) return; var act = t.getAttribute('data-act'); var id = t.getAttribute('data-id') || '';
    var course = id ? index.courses.filter(function (c) { return c.id === id; })[0] : null;
    if (act === 'view') { track('ai_course_detail_click', { course_id: id, view: 'page' }); return; }
    e.preventDefault();
    if (act === 'demo') { track('ai_demo_request', { course_id: id, stage: 'modal_opened' }); if (typeof window.openDemoModal === 'function') window.openDemoModal({ courseId: id, courseName: course ? course.n : '', academyName: course ? ((index.academies[course.a] || {}).n || '') : '', sourceCta: 'ai_counsellor' }); else window.location.href = course ? '/course-detail.html?id=' + id : '/contact.html'; return; }
    if (act === 'counselling') { track('ai_human_handoff', { stage: 'callback_modal', course_id: id }); if (typeof window.openCounsellingModal === 'function') window.openCounsellingModal({ courseId: id, courseName: t.getAttribute('data-name') || '', sourceCta: 'ai_counsellor_handoff' }); else window.location.href = '/contact.html'; return; }
    if (act === 'call') { track('ai_human_handoff', { stage: 'call', course_id: id }); window.location.href = t.getAttribute('href'); return; }
    if (act === 'open_compare') { var ids = (t.getAttribute('data-ids') || '').split(',').filter(Boolean); try { if (window.NovaShortlist && window.NovaShortlist.compare && typeof window.NovaShortlist.compare.set === 'function') window.NovaShortlist.compare.set(ids); else if (window.NovaShortlist && window.NovaShortlist.compare && typeof window.NovaShortlist.compare.add === 'function') ids.forEach(function (x) { window.NovaShortlist.compare.add(x); }); window.NovaShortlist.openCompare('ai_counsellor'); } catch (err) { window.location.href = '/courses.html'; } return; }
    if (act === 'cluster') { var interest = t.getAttribute('data-interest'); var label = (kb.labels.interests[interest] || {})[lang === 'hi' ? 'hi' : 'en'] || interest; appendUser(label); run({ label: label, set: { interests: [interest] } }); return; }
    if (act === 'reask') { run({ label: 'edit', action: 'reask', slot: t.getAttribute('data-slot') }); return; }
    if (act === 'roadmap' || act === 'skill_gap' || act === 'handoff') { appendUser(t.textContent); run({ label: t.textContent, action: act, courseId: id }); }
  }

  /* ---------------- turn execution ---------------- */
  function run(inputValue) {
    if (!dialogue || busy) return Promise.resolve();
    busy = true; sendBtn.disabled = true; renderQuick([]);
    var typing = el('div', 'ns-c-typing', '…'); typing.setAttribute('aria-hidden', 'true'); log.appendChild(typing); scrollEnd();
    return dialogue.handle(inputValue).then(function (out) {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      (out.messages || []).forEach(renderMessage); renderQuick(out.quickReplies || []);
      var st = dialogue.getState(); if (st.lang !== lang) { lang = st.lang; langBtn.textContent = lang === 'hi' ? 'EN' : 'हिं'; langBtn.setAttribute('aria-label', lang === 'hi' ? 'Switch language: English' : 'Switch language: Hindi'); langBtn.setAttribute('aria-pressed', lang === 'hi' ? 'true' : 'false'); input.placeholder = lang === 'hi' ? 'अपना सवाल लिखें…' : 'Type your question…'; applyStatus(); }
      saveState(); scrollEnd();
    }).catch(function () { if (typing.parentNode) typing.parentNode.removeChild(typing); appendBot(strings().outOfScope); }).then(function () { busy = false; sendBtn.disabled = false; });
  }
  function submit() { var text = input.value.trim(); if (!text || busy) return; input.value = ''; autosize(); countEl.textContent = ''; appendUser(text); run(text); }

  /* ---------------- open / close ---------------- */
  function open(ctx) {
    context = ctx || {}; opener = document.activeElement;
    if (!panel) build();
    if (!dialogue) {
      var saved = loadState(); lang = (saved && saved.lang) || (document.documentElement.lang || '').toLowerCase().indexOf('hi') === 0 ? 'hi' : 'en'; consent = false;
      dialogue = D.create({ kb: kb, index: index, engine: E, nlu: NLU.create(kb), lang: lang, context: context, consent: false, track: track, assistantName: assistantName(),
        fetchDetail: function (id) { return fetch('/data/course-intelligence/' + encodeURIComponent(id) + '.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); },
        explain: explain });
      if (saved) { dialogue.restore({ lang: saved.lang, consent: false, profile: saved.profile, lastCourseId: context.courseId || saved.lastCourseId, compareIds: context.compareIds || saved.compareIds, leadIntent: saved.leadIntent }); }
      langBtn.textContent = lang === 'hi' ? 'EN' : 'हिं'; langBtn.setAttribute('aria-pressed', lang === 'hi' ? 'true' : 'false');
    }
    panel.hidden = false; panel.classList.add('open'); document.body.classList.add('ns-counsellor-open');
    var lb = document.getElementById('nova-ai-float-btn'); if (lb) lb.setAttribute('aria-expanded', 'true');
    applyStatus(); if (!status) fetchStatus();
    if (!started) { started = true; var first = dialogue.start(); (first.messages || []).forEach(renderMessage); renderQuick(first.quickReplies || []); }
    track('ai_counsellor_open', { page: context.page || 'generic', course_id: context.courseId || '', lang: lang });
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { /* noop */ } }, 50);
  }
  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true; panel.classList.remove('open'); document.body.classList.remove('ns-counsellor-open');
    track('ai_counsellor_close', { turns: dialogue ? dialogue.getState().turns : 0, lead_intent: dialogue ? dialogue.getState().leadIntent : '' });
    var launcher = document.getElementById('nova-ai-float-btn'); if (launcher) launcher.setAttribute('aria-expanded', 'false');
    var back = opener && opener !== document.body && opener.isConnected && typeof opener.focus === 'function' && !panel.contains(opener) ? opener : (launcher || document.body);
    try { back.focus({ preventScroll: true }); } catch (e) { /* noop */ }
  }
  function toggle(ctx) { if (panel && !panel.hidden) close(); else open(ctx); }
  function isOpen() { return !!(panel && !panel.hidden); }

  window.NovaCounsellorUI = { open: open, close: close, toggle: toggle, isOpen: isOpen, clearState: clearState, version: '2026.12.30-a' };
  document.dispatchEvent(new CustomEvent('ns:counsellor-ready'));
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
