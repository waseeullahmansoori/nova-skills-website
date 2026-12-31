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
  function saveState() { var s = storage(); if (!s || !dialogue) return; try { var st = dialogue.getState(); s.setItem(STATE_KEY, JSON.stringify({ lang: st.lang, consent: st.consent, profile: st.profile, lastCourseId: st.lastCourseId, minorLock: !!st.minorLock, compareIds: st.compareIds, leadIntent: st.leadIntent })); } catch (e) { /* quota */ } }
  function clearState() { var s = storage(); if (s) { try { s.removeItem(STATE_KEY); } catch (e) { /* noop */ } } }
  function sessionId() { if (sid) return sid; var s = storage(); try { sid = s && s.getItem(SID_KEY); } catch (e) { sid = null; } if (!sid) { var a = new Uint8Array(12); if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a); else for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); sid = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); try { if (s) s.setItem(SID_KEY, sid); } catch (e) { /* noop */ } } return sid; }
  /* mirrors lib/ai/validate.mjs scrub(): Devanagari digits normalised; Indian mobiles with any separator, long digit runs, e-mails incl. "at/dot" spellings, links and bare domains never leave the browser. Pattern-based, not exhaustive. */
  function scrubClient(text) { var t = String(text || '').replace(/[\u0966-\u096F]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48); }).replace(/\s+/g, ' ');
    t = t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]').replace(/\b[A-Z0-9._-]{2,}\s*(?:\(at\)|\[at\]|\sat\s|@)\s*[A-Z0-9-]{2,}(?:\s*(?:\.|\(dot\)|\[dot\]|\sdot\s)\s*[A-Z]{2,})+\b/gi, '[email]');
    t = t.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]').replace(/\b[A-Z0-9-]+\.(?:com|in|org|net|co|io|me|info|app|xyz|biz|online|site|shop)(?:\.[A-Z]{2})?(?:\/\S*)?/gi, '[link]');
    // 05J.11: self-introductions are removed before the text leaves the browser (mirrors lib/ai/validate.mjs scrub)
    t = t.replace(/(^|[^A-Za-z])([Mm]y name is|[Mm]y name's|I am|I'm|I m|Im|[Tt]his is|[Mm]yself|[Nn]ame is|[Nn]ame:)\s+((?:[A-Z][a-z]+\.?\s?){1,3})(?=$|[\s,.;!?]|\bfrom\b)/g, function (m, pre, cue, name) { return /^(A|An|The|Not|Also|Only|Just|From|In|At|On|Very|Still|Now|Currently|Working|Looking|Interested|Confused|New|Indian|Ready|Sure|Fine|Okay|Ok|Here|Done|Graduate|Student|Teacher|Housewife|Homemaker|Engineer|Doctor|Nurse|Farmer|Fresher|Beginner|Learner|Freelancer|Hindi|English|Canva|Excel|Figma|Blender|Photoshop|Digital|Video|Graphic|Nova|Skills|Google|Microsoft|Adobe|Scratch|Python|Java|Business|Marketing|Design|Data|Web|Content|Social|Office|Class|Course|Unemployed|Married|Single|Working|Studying|Learning|Trying|Planning|Thinking|Asking|Sorry|Thanks|Thank|Hello|Hi|Good|Bad|Happy|Free|Busy|Able|Unable|Open|Based|Located|Living|Staying|Pass|Passed|Complete|Completed|Doing|Done|Already|Always|Never|Really|Totally|Completely|Mostly|Quite|Pretty|Too|So|Much|More|Most|Less|Least|Back|Again|Yes|No|Yeah|Nope|Okay)\b/.test(name.replace(/\s+$/, '')) ? m : pre + cue + ' [name] '; });
    t = t.replace(/\b(mera naam|mera nam|mera name|meri naam|my naam|naam mera|name mera)\s+((?:[A-Za-z]+\s?){1,3}?)\s*(hai|h|he|hain|hu|hoon)\b/gi, function (m, cue, name, tail) { return cue + ' [name] ' + tail; });
    t = t.replace(/(\u092e\u0947\u0930\u093e \u0928\u093e\u092e)\s+((?:[\u0900-\u097F]+\s?){1,3}?)\s*(\u0939\u0948|\u0939\u0942\u0901|\u0939\u0942\u0902)/g, function (m, cue, name, tail) { return cue + ' [name] ' + tail; });
    t = t.replace(/(\+?91[\s.\-]?)?\b\(?[6-9](?:[\s.\-\/(),]?\d){9}\b/g, function (m) { return /₹|rs\.?|inr/i.test(m) ? m : '[number]'; }).replace(/\b\d[\d\s.\-]{8,}\d\b/g, '[number]');
    return t.slice(0, 1000); }
  function processorName() { var p = status && typeof status.processor === 'string' && status.processor ? status.processor : (status && status.providers && status.providers.length && typeof status.providers[0].label === 'string' ? status.providers[0].label : ''); return p || (lang === 'hi' ? 'कॉन्फ़िगर किए गए AI प्रदाता' : 'the configured AI provider'); }
  // 05G §13/§15 (review P2-04): optional, off by default, names the processor from the live status, says what may be sent while it is on and why,
  // what not to type, that scrubbing is best-effort, the vendor's training statement only for that vendor, that replies may be wrong, 18+ only, off any time
  function consentSentence() { var p = processorName(); var cf = /cloudflare/i.test(p); return lang === 'hi'
    ? 'AI व्याख्या चालू करें (वैकल्पिक)। इसके चालू रहने पर आपके लिखे प्रश्न और इस बातचीत में नोट की गई पसंद (जैसे लक्ष्य, बजट और डिवाइस) अतिरिक्त व्याख्या तैयार करने के लिए ' + p + ' को भेजी जा सकती हैं। नाम, फ़ोन नंबर, ईमेल, घर का पता या अन्य निजी जानकारी न लिखें; फ़ोन नंबर और ईमेल हटाने की कोशिश की जाती है, पर कुछ छूट सकते हैं। ' + (cf ? 'Cloudflare के अनुसार इस सामग्री का उपयोग AI मॉडल को ट्रेन करने में नहीं होता। ' : '') + 'AI व्याख्या में गलती हो सकती है; फ़ीस और पात्रता काउंसलर से पक्की करें। यह विकल्प 18 वर्ष या उससे अधिक उम्र वालों के लिए है; उम्र 18 से कम हो तो इसे बंद रखें। इसे कभी भी बंद किया जा सकता है।'
    : 'Turn on AI explanations (optional). While this is on, the questions you type and the preferences noted in this chat (such as goal, budget and device) may be sent to ' + p + ' to write an extra explanation. Do not type names, phone numbers, e-mail addresses, your address or other private details; we try to remove phone numbers and e-mails, but some can be missed. ' + (cf ? 'Cloudflare states that it does not use this content to train AI models. ' : '') + 'AI explanations can be wrong; confirm fees and eligibility with a counsellor. This option is for learners aged 18 or over; if you are under 18, please leave it off. You can switch it off at any time.'; }
  var UI = { en: { close: 'Close', clear: 'Clear conversation', send: 'Send', placeholder: 'Type your question\u2026', suggested: 'Suggested replies', yourMessage: 'Your message', toHindi: 'Switch language: Hindi', toEnglish: 'Switch language: English', policy: 'Published policy', level: 'Level', coding: 'Coding', demo: 'Demo', placement: 'Placement support', comparison: 'Course comparison', edit: '(edit)', editLabel: 'Change', footer: 'Answers come from Nova Skills\u2019 published course data. Fees, batches and anything unpublished are confirmed by a counsellor. ', footerLive: 'Messages marked \u201cAI\u201d are written by an AI service. ', privacy: 'Privacy', handoffMsg: 'Message to the counsellor (editable)', handoffHint: 'Edit anything before sending. You do not need to add a phone number or personal details here.', prep: 'prep' }, hi: { close: 'बंद करें', clear: 'बातचीत साफ़ करें', send: 'भेजें', placeholder: 'अपना सवाल लिखें\u2026', suggested: 'सुझाए गए जवाब', yourMessage: 'आपका संदेश', toHindi: 'भाषा बदलें: हिंदी', toEnglish: 'भाषा बदलें: अंग्रेज़ी', policy: 'प्रकाशित नीति', level: 'स्तर', coding: 'कोडिंग', demo: 'डेमो', placement: 'प्लेसमेंट सहायता', comparison: 'कोर्स तुलना', edit: '(बदलें)', editLabel: 'बदलें', footerLive: '\u201cAI\u201d चिह्न वाले संदेश AI सेवा द्वारा लिखे जाते हैं। ', footer: 'जवाब Nova Skills की प्रकाशित कोर्स जानकारी से आते हैं। फीस, बैच और अप्रकाशित जानकारी की पुष्टि काउंसलर करते हैं। ', privacy: 'गोपनीयता', handoffMsg: 'काउंसलर के लिए संदेश (संपादन योग्य)', handoffHint: 'भेजने से पहले कुछ भी बदलें। फ़ोन नंबर या निजी जानकारी जोड़ना ज़रूरी नहीं है।', prep: 'तैयारी' } };
  function ui(k) { return (UI[lang === 'hi' ? 'hi' : 'en'][k] != null ? UI[lang === 'hi' ? 'hi' : 'en'][k] : UI.en[k]); }
  var footTextEl = null, privLinkEl = null, labEl = null, consentTextEl = null, inflight = null, aiTypingEl = null, aiSlowTimer = null;
  function assistantName() { return status && status.live ? 'Nova Skills AI Career Counsellor' : 'Nova Skills Career Advisor'; }
  function strings() { return dialogue ? dialogue.strings() : D.strings.en; }
  function inr(n) { return D.inr(n); }

  /* ---------------- optional AI explanation (consent only) ---------------- */
  function explain(payload) {
    if (!consent || !status || !status.live) return Promise.resolve({ status: 'local_fallback', reason: status && status.enabled === false ? 'disabled' : 'not_live' });
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null; inflight = ctrl; var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 20000) : null; // 05I: server inference limit 15 s + store/edge overhead; the local answer is already on screen meanwhile
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify({ sessionId: sessionId(), message: scrubClient(payload.message), lang: payload.lang, prefs: payload.prefs, courseIds: payload.courseIds }) })
      .then(function (r) { return r.json().catch(function () { return { status: 'local_fallback', reason: 'bad_response' }; }); })
      .then(function (j) { if (timer) clearTimeout(timer); if (inflight === ctrl) inflight = null; return j; })
      .catch(function () { if (timer) clearTimeout(timer); if (inflight === ctrl) inflight = null; return { status: 'local_fallback', reason: 'network' }; });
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
    if (consentTextEl) consentTextEl.textContent = consentSentence();
    if (!live) { consent = false; consentBox.checked = false; if (dialogue) dialogue.setConsent(false); }
    panel.setAttribute('lang', lang === 'hi' ? 'hi' : 'en');
    var closeB = panel.querySelector('.ns-c-close'), clearB = panel.querySelector('.ns-c-clear');
    if (closeB) { closeB.setAttribute('aria-label', ui('close')); closeB.title = ui('close'); }
    if (clearB) { clearB.setAttribute('aria-label', ui('clear')); clearB.title = ui('clear'); }
    if (sendBtn) sendBtn.setAttribute('aria-label', ui('send'));
    if (input) input.placeholder = ui('placeholder');
    if (quick) quick.setAttribute('aria-label', ui('suggested'));
    if (labEl) labEl.textContent = ui('yourMessage');
    if (langBtn) { langBtn.textContent = lang === 'hi' ? 'EN' : 'हिं'; langBtn.setAttribute('aria-label', lang === 'hi' ? ui('toEnglish') : ui('toHindi')); langBtn.setAttribute('lang', lang === 'hi' ? 'en' : 'hi'); }
    if (footTextEl) footTextEl.textContent = ui('footer') + (status && status.live ? ui('footerLive') : '');
    if (privLinkEl) privLinkEl.textContent = ui('privacy');
  }
  function isFullscreen() { try { return !!(window.matchMedia && window.matchMedia('(max-width: 560px)').matches); } catch (e) { return false; } }
  function focusables() { return [].slice.call(panel.querySelectorAll('button:not([disabled]), a[href], textarea, input:not([type=hidden]), [tabindex]:not([tabindex="-1"])')).filter(function (x) { return !x.hidden && x.offsetParent !== null && !x.closest('[hidden]'); }); }

  /* ---------------- panel construction ---------------- */
  function build() {
    panel = el('div', 'nova-ai-panel ns-counsellor'); panel.id = 'nova-ai-widget-container'; panel.setAttribute('data-clarity-mask', 'true'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'ns-c-title'); panel.hidden = true;
    var head = el('header', 'ns-c-head');
    var brand = el('div', 'ns-c-brand'); brand.appendChild(el('span', 'ns-c-logo', 'N'));
    var tw = el('div'); titleEl = el('h2', null, assistantName()); titleEl.id = 'ns-c-title'; var sub = el('p', 'ns-c-sub'); modeDot = el('span', 'ns-c-dot'); modeDot.setAttribute('aria-hidden', 'true'); modeText = el('span', null, ''); sub.appendChild(modeDot); sub.appendChild(modeText); tw.appendChild(titleEl); tw.appendChild(sub); brand.appendChild(tw);
    var tools = el('div', 'ns-c-tools');
    langBtn = el('button', 'ns-c-lang', 'हिं'); langBtn.type = 'button'; langBtn.setAttribute('aria-label', 'Switch language: Hindi'); langBtn.setAttribute('lang', 'hi');
    var clearBtn = el('button', 'ns-c-clear', '↺'); clearBtn.type = 'button'; clearBtn.setAttribute('aria-label', 'Clear conversation'); clearBtn.title = 'Clear conversation';
    var closeBtn = el('button', 'ns-c-close', '×'); closeBtn.type = 'button'; closeBtn.setAttribute('aria-label', 'Close'); closeBtn.title = 'Close';
    tools.appendChild(langBtn); tools.appendChild(clearBtn); tools.appendChild(closeBtn);
    head.appendChild(brand); head.appendChild(tools);
    log = el('div', 'ns-c-log'); log.id = 'ns-c-log'; log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-relevant', 'additions'); log.tabIndex = 0;
    quick = el('div', 'ns-c-quick'); quick.id = 'ns-c-quick'; quick.setAttribute('role', 'group'); quick.setAttribute('aria-label', 'Suggested replies');
    var form = el('form', 'ns-c-compose'); form.setAttribute('novalidate', '');
    var lab = el('label', 'ns-c-sr', 'Your message'); lab.htmlFor = 'ns-c-input'; labEl = lab;
    input = el('textarea'); input.id = 'ns-c-input'; input.rows = 1; input.maxLength = 1000; input.placeholder = 'Type your question…'; input.setAttribute('autocomplete', 'off'); input.setAttribute('enterkeyhint', 'send');
    sendBtn = el('button', 'ns-c-send'); sendBtn.type = 'submit'; sendBtn.setAttribute('aria-label', 'Send'); sendBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4Z"/></svg>';
    form.appendChild(lab); form.appendChild(input); form.appendChild(sendBtn);
    countEl = el('div', 'ns-c-count', ''); countEl.setAttribute('aria-live', 'polite');
    var foot = el('footer', 'ns-c-foot');
    consentWrap = el('label', 'ns-c-consent'); consentWrap.hidden = true; consentBox = el('input'); consentBox.type = 'checkbox'; consentBox.id = 'ns-c-consent';
    var consentText = el('span', null, consentSentence()); consentTextEl = consentText;
    consentWrap.appendChild(consentBox); consentWrap.appendChild(consentText);
    var priv = el('p'); footTextEl = document.createTextNode(ui('footer')); priv.appendChild(footTextEl); var pl = el('a', null, ui('privacy')); pl.href = '/privacy-policy/'; priv.appendChild(pl); priv.style.margin = '0'; privLinkEl = pl;
    foot.appendChild(consentWrap); foot.appendChild(priv);
    panel.appendChild(head); panel.appendChild(log); panel.appendChild(quick); panel.appendChild(form); panel.appendChild(countEl); panel.appendChild(foot);
    document.body.appendChild(panel);

    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
    input.addEventListener('input', function () { autosize(); var n = input.value.length; countEl.textContent = n > 850 ? n + ' / 1000' : ''; countEl.className = 'ns-c-count' + (n > 950 ? ' warn' : ''); });
    closeBtn.addEventListener('click', close);
    clearBtn.addEventListener('click', function () { // review P2-08: the transcript, the consent box, the session id and the saved state all go
      if (busy) return; dropPendingAi(); log.textContent = ''; consent = false; consentBox.checked = false; if (dialogue) dialogue.setConsent(false);
      sid = null; try { var st = storage(); if (st) { st.removeItem(SID_KEY); st.removeItem(STATE_KEY); } } catch (e) { /* ignore */ }
      run({ label: 'Clear', action: 'restart' }); });
    langBtn.addEventListener('click', function () { run({ label: 'Language', action: 'lang', lang: lang === 'hi' ? 'en' : 'hi' }); });
    consentBox.addEventListener('change', function () { consent = !!consentBox.checked; if (dialogue) dialogue.setConsent(consent); if (!consent && inflight) { try { inflight.abort(); } catch (e) { /* ignore */ } inflight = null; } /* review P1-09: withdrawal stops a request already in flight */ track(consent ? 'ai_consent_on' : 'ai_consent_off', {}); saveState(); });
    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key === 'Tab' && isFullscreen()) { var f = focusables(); if (!f.length) return; var first = f[0], last = f[f.length - 1]; if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    });
    quick.addEventListener('click', function (e) { var b = e.target.closest('button[data-qr]'); if (!b) return; var qr = quickReplies[Number(b.getAttribute('data-qr'))]; if (!qr) return; if (qr.action === 'open_demo') { track('ai_quick_reply_select', { action: 'open_demo' }); openDemo(qr.courseId || ''); return; } if (qr.action === 'view_course') { track('ai_course_detail_click', { course_id: qr.courseId || '', view: 'page' }); window.location.href = '/course-detail.html?id=' + encodeURIComponent(qr.courseId || ''); return; } appendUser(qr.label); run(qr); });
    log.addEventListener('click', onLogClick);
  }
  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; }

  /* ---------------- rendering ---------------- */
  var quickReplies = [];
  function appendUser(text) { var m = el('div', 'ns-c-msg user', text); log.appendChild(m); scrollEnd(); }
  function appendBot(text, opts) { var m = el('div', 'ns-c-msg bot' + (opts && opts.ai ? ' ai' : '')); m.setAttribute('lang', /[\u0900-\u097F]/.test(String(text)) ? 'hi' : 'en'); if (opts && opts.badge) m.appendChild(el('span', 'ns-c-badge', opts.badge)); m.appendChild(document.createTextNode(text)); if (opts && opts.note) m.appendChild(el('small', 'ns-c-note', opts.note)); log.appendChild(m); return m; }
  function providerLabel(p) { if (!p) return ''; if (status && status.providers && status.providers.length) { var hit = status.providers.filter(function (x) { return x && (x.id === p || x.name === p); })[0]; if (hit && (hit.label || hit.processor)) return hit.label || hit.processor; } return p === 'cloudflare' ? 'Cloudflare Workers AI' : p === 'groq' ? 'Groq' : String(p); }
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
    var chips = el('div', 'ns-c-chips'); chips.appendChild(el('span', 'ns-c-chip', card.mobile)); chips.appendChild(el('span', 'ns-c-chip', S[card.coding === 'none' ? 'noCoding' : card.coding === 'optional' ? 'codingOptional' : card.coding === 'light' ? 'codingLight' : 'codingCore'])); if (card.freeDemo) chips.appendChild(el('span', 'ns-c-chip', S.demoYes)); if (card.placementTier === 'A') chips.appendChild(el('span', 'ns-c-chip', S.placementYes)); else if (card.placementTier === 'B') chips.appendChild(el('span', 'ns-c-chip', S.placementPrepChip)); else if (card.placementTier === 'D') chips.appendChild(el('span', 'ns-c-chip', S.placementKidsChip)); c.appendChild(chips);
    if (card.reasons && card.reasons.length) { c.appendChild(el('div', 'ns-c-lbl', S.why)); var ul = el('ul'); card.reasons.forEach(function (r) { ul.appendChild(el('li', null, r)); }); c.appendChild(ul); }
    if (card.cautions && card.cautions.length) { c.appendChild(el('div', 'ns-c-lbl', S.keepInMind)); var ul2 = el('ul'); card.cautions.forEach(function (r) { ul2.appendChild(el('li', null, r)); }); c.appendChild(ul2); }
    if (card.confirmations && card.confirmations.length) { var cc = el('div', 'ns-c-chips'); card.confirmations.forEach(function (x) { cc.appendChild(el('span', 'ns-c-chip warn', S.confirm + ': ' + x)); }); c.appendChild(cc); }
    if (card.firstTask) c.appendChild(el('p', 'ns-c-note', S.firstTask.replace('{v}', card.firstTask)));
    c.appendChild(actionsFor(card, S));
    return c;
  }
  function renderMessage(m) {
    var S = strings();
    if (m.type === 'text') { appendBot(m.text, m.ai ? { ai: true, badge: 'AI', note: m.note ? m.note + (m.provider ? ' \u00b7 ' + providerLabel(m.provider) : '') : null } : null); return; }
    if (m.type === 'faq') { appendBot(m.text, { badge: ui('policy') }); return; }
    if (m.type === 'options') { var wrap = el('div', 'ns-c-cards'); (m.options || []).forEach(function (o) { wrap.appendChild(renderCard(o, S, m.mode)); }); log.appendChild(wrap); return; }
    if (m.type === 'nomatch') { appendBot(m.text); if (m.options && m.options.length) { if (m.nearTitle) appendBot(m.nearTitle); var w2 = el('div', 'ns-c-cards'); m.options.forEach(function (o) { w2.appendChild(renderCard(o, S)); }); log.appendChild(w2); } return; }
    if (m.type === 'discovery') { var g = el('div', 'ns-c-cluster'); (m.clusters || []).forEach(function (c, i) { var b = el('button'); b.type = 'button'; b.setAttribute('data-act', 'cluster'); b.setAttribute('data-interest', c.interest); b.appendChild(el('b', null, c.label)); b.appendChild(el('span', null, (c.starter ? c.starter.name + ' · ' + c.starter.feeText : c.courseCount + ' courses'))); g.appendChild(b); }); log.appendChild(g); return; }
    if (m.type === 'compare') {
      var rows = m.options || []; var tw = el('div', 'ns-c-table-wrap'); tw.tabIndex = 0; tw.setAttribute('role', 'region'); tw.setAttribute('aria-label', ui('comparison')); var tbl = el('table', 'ns-c-table'); var cap = el('caption', 'ns-c-sr', ui('comparison')); tbl.appendChild(cap);
      var thead = el('thead'); var hr = el('tr'); hr.appendChild(el('th', null, '')); rows.forEach(function (r) { hr.appendChild(el('th', null, r.simpleName || r.name)); }); thead.appendChild(hr); tbl.appendChild(thead);
      var tb = el('tbody');
      [[S.fee, function (r) { return r.feeText + (r.regularFee ? ' (' + S.regular + ' ₹' + inr(r.regularFee) + ')' : ''); }], [S.duration, function (r) { return r.duration; }], [ui('level'), function (r) { return r.level; }], [S.device, function (r) { return r.mobile; }], [ui('coding'), function (r) { return S[r.coding === 'none' ? 'noCoding' : r.coding === 'optional' ? 'codingOptional' : r.coding === 'light' ? 'codingLight' : 'codingCore']; }], [ui('demo'), function (r) { return r.freeDemo ? '✓' : '—'; }], [ui('placement'), function (r) { return r.placementTier === 'A' ? '✓' : r.placementTier === 'B' ? S.placementPrepChip : '—'; }]].forEach(function (row) { var tr = el('tr'); tr.appendChild(el('th', null, row[0])); rows.forEach(function (r) { tr.appendChild(el('td', null, row[1](r))); }); tb.appendChild(tr); });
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
    if (m.type === 'profile') { var pf = el('div', 'ns-c-profile'); var f = m.fields || {}; var items = [['goal', f.goal ? S.f_goal.replace('{v}', (kb.labels.goals[f.goal] || {})[lang === 'hi' ? 'hi' : 'en'] || f.goal) : null], ['interests', f.interests && f.interests.length ? S.f_interests.replace('{v}', f.interests.map(function (i) { return (kb.labels.interests[i] || {})[lang === 'hi' ? 'hi' : 'en'] || i; }).join(', ')) : null], ['budget', f.budget ? (f.budget.flexible ? S.f_budget_flex : S.f_budget.replace('{v}', inr(f.budget.max))) : null], ['device', f.device ? S.f_device.replace('{v}', S['d_' + f.device]) : null], ['mode', f.mode ? S.f_mode.replace('{v}', S['m_' + f.mode]) : null], ['experience', f.experience ? S.f_experience.replace('{v}', S['e_' + f.experience]) : null]]; items.forEach(function (it) { if (!it[1]) return; var b = el('button', null, it[1] + ' ' + ui('edit')); b.type = 'button'; b.setAttribute('aria-label', ui('editLabel') + ': ' + it[1]); b.setAttribute('data-act', 'reask'); b.setAttribute('data-slot', it[0]); pf.appendChild(b); }); appendBot(m.text); log.appendChild(pf); return; }
    if (m.type === 'handoff') { renderHandoff(m, S); return; }
    if (m.text) appendBot(m.text);
  }
  function renderHandoff(m, S) {
    var card = el('div', 'ns-c-card ns-c-handoff'); card.appendChild(el('div', 'ns-c-slot', S.qr_talk));
    var hid = 'ns-c-ho-' + Math.random().toString(36).slice(2, 8);
    var tabs = el('div', 'ns-c-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', ui('handoffMsg')); var tEn = el('button', null, 'English'); tEn.type = 'button'; tEn.setAttribute('role', 'tab'); tEn.id = hid + '-en'; tEn.setAttribute('lang', 'en'); var tHi = el('button', null, 'हिंदी'); tHi.type = 'button'; tHi.setAttribute('role', 'tab'); tHi.id = hid + '-hi'; tHi.setAttribute('lang', 'hi'); tabs.appendChild(tEn); tabs.appendChild(tHi); card.appendChild(tabs);
    var pane = el('div'); pane.setAttribute('role', 'tabpanel'); pane.id = hid + '-panel'; tEn.setAttribute('aria-controls', pane.id); tHi.setAttribute('aria-controls', pane.id);
    var ta = el('textarea'); ta.setAttribute('aria-label', ui('handoffMsg')); ta.maxLength = 1500; pane.appendChild(ta); card.appendChild(pane);
    var useHi = m.lang === 'hi'; function setTab(hi, focus) { useHi = hi; tEn.setAttribute('aria-selected', hi ? 'false' : 'true'); tHi.setAttribute('aria-selected', hi ? 'true' : 'false'); tEn.tabIndex = hi ? -1 : 0; tHi.tabIndex = hi ? 0 : -1; pane.setAttribute('aria-labelledby', hi ? tHi.id : tEn.id); pane.setAttribute('lang', hi ? 'hi' : 'en'); ta.value = hi ? m.summaryHi : m.summaryEn; if (focus) (hi ? tHi : tEn).focus(); }
    tEn.addEventListener('click', function () { setTab(false); }); tHi.addEventListener('click', function () { setTab(true); });
    tabs.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') { e.preventDefault(); setTab(e.key === 'ArrowRight' || e.key === 'End' ? true : e.key === 'ArrowLeft' || e.key === 'Home' ? false : !useHi, true); } });
    setTab(useHi);
    card.appendChild(el('p', 'ns-c-hint', ui('handoffHint')));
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
  function openDemo(id) {
    id = id || '';
    var course = id ? index.courses.filter(function (c) { return c.id === id; })[0] : null;
    track('ai_demo_request', { course_id: id || '', stage: 'modal_opened' });
    if (typeof window.openDemoModal === 'function') window.openDemoModal({ courseId: id, courseName: course ? course.n : '', academyName: course ? ((index.academies[course.a] || {}).n || '') : '', sourceCta: 'ai_counsellor' });
    else window.location.href = course ? '/course-detail.html?id=' + encodeURIComponent(id) : '/contact.html';
  }
  function onLogClick(e) {
    var t = e.target.closest('[data-act]'); if (!t) return; var act = t.getAttribute('data-act'); var id = t.getAttribute('data-id') || '';
    var course = id ? index.courses.filter(function (c) { return c.id === id; })[0] : null;
    if (act === 'view') { track('ai_course_detail_click', { course_id: id, view: 'page' }); return; }
    e.preventDefault();
    if (act === 'demo') { openDemo(id); return; }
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
    dropPendingAi(); // 05J.07/09: a new turn supersedes an explanation still in flight; the dialogue ignores its late result
    return dialogue.handle(inputValue).then(function (out) {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      (out.messages || []).forEach(renderMessage); renderQuick(out.quickReplies || []);
      var st = dialogue.getState(); if (st.lang !== lang) { lang = st.lang; applyStatus(); }
      saveState(); scrollEnd();
      if (out.pendingAi) watchAi(out.pendingAi); // review P1-11 / 05J.09: the local answer is on screen and the input is free again; the AI explanation is appended when (and if) it arrives
    }).catch(function () { if (typing.parentNode) typing.parentNode.removeChild(typing); appendBot(strings().outOfScope); }).then(function () { busy = false; sendBtn.disabled = false; });
  }
  function dropPendingAi() {
    if (aiSlowTimer) { clearTimeout(aiSlowTimer); aiSlowTimer = null; }
    if (aiTypingEl && aiTypingEl.parentNode) aiTypingEl.parentNode.removeChild(aiTypingEl); aiTypingEl = null;
    if (inflight) { try { inflight.abort(); } catch (e) { /* ignore */ } inflight = null; }
  }
  function watchAi(pending) {
    var aiTyping = el('div', 'ns-c-typing ai', '…'); aiTyping.setAttribute('aria-hidden', 'true'); log.appendChild(aiTyping); scrollEnd(); aiTypingEl = aiTyping;
    // 05J.09/13: after 6 s the indicator says, in words, that the AI explanation is still on its way (the local answer is already shown)
    aiSlowTimer = setTimeout(function () { if (aiTyping.parentNode) { aiTyping.textContent = strings().aiWaiting || '…'; aiTyping.removeAttribute('aria-hidden'); aiTyping.setAttribute('role', 'status'); scrollEnd(); } }, 6000);
    var done = function (extra) { if (aiSlowTimer) { clearTimeout(aiSlowTimer); aiSlowTimer = null; } if (aiTyping.parentNode) aiTyping.parentNode.removeChild(aiTyping); if (aiTypingEl === aiTyping) aiTypingEl = null; (extra || []).forEach(renderMessage); if (extra && extra.length) { saveState(); scrollEnd(); } };
    Promise.resolve(pending).then(done, function () { done(null); });
  }
  function submit() { var text = input.value.trim(); if (!text || busy) return; input.value = ''; autosize(); countEl.textContent = ''; appendUser(text); run(text); }

  /* ---------------- open / close ---------------- */
  function open(ctx) {
    context = ctx || {}; opener = document.activeElement;
    if (!panel) build();
    if (!dialogue) {
      var saved = loadState(); lang = saved && saved.lang ? (saved.lang === 'hi' ? 'hi' : 'en') : ((document.documentElement.lang || '').toLowerCase().indexOf('hi') === 0 ? 'hi' : 'en'); consent = false;
      // NEW-P05H-11: a course saved from an earlier page is NOT restored as the current context. It is offered as a
      // "Continue with <course>" quick reply (dialogue start) and only becomes the context when the student taps it.
      var resumeId = !context.courseId && saved && typeof saved.lastCourseId === 'string' ? saved.lastCourseId : null;
      var ctxForDialogue = resumeId ? Object.assign({}, context, { resumeCourseId: resumeId }) : context;
      dialogue = D.create({ kb: kb, index: index, engine: E, nlu: NLU.create(kb), lang: lang, context: ctxForDialogue, consent: false, track: track, assistantName: assistantName,
        fetchDetail: function (id) { return fetch('/data/course-intelligence/' + encodeURIComponent(id) + '.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); },
        explain: explain });
      if (saved) { dialogue.restore({ lang: saved.lang, consent: false, profile: saved.profile, lastCourseId: context.courseId || null, compareIds: context.compareIds || saved.compareIds, leadIntent: saved.leadIntent, minorLock: !!saved.minorLock }); }
    }
    panel.hidden = false; panel.classList.add('open'); document.body.classList.add('ns-counsellor-open'); panel.setAttribute('aria-modal', isFullscreen() ? 'true' : 'false');
    var lb = document.getElementById('nova-ai-float-btn'); if (lb) lb.setAttribute('aria-expanded', 'true');
    applyStatus();
    if (!started) {
      var begin = function () { if (started) return; started = true; applyStatus(); var first = dialogue.start(); (first.messages || []).forEach(renderMessage); renderQuick(first.quickReplies || []); scrollEnd(); };
      if (status) begin(); else { Promise.resolve(fetchStatus()).then(begin, begin); setTimeout(begin, 1500); }
    } else if (!status) fetchStatus();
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

  window.NovaCounsellorUI = { open: open, close: close, toggle: toggle, isOpen: isOpen, clearState: clearState, version: '2026.12.31-a' };
  document.dispatchEvent(new CustomEvent('ns:counsellor-ready'));
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
