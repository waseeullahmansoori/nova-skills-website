/* ============================================================
   NOVA SKILLS – Shared Components
   Injects: Header, Footer, WhatsApp Button, Consultation Popup,
            Announcement Bar, Scroll Progress
   ============================================================ */

'use strict';

/* ============================================================
   NOVA SKILLS — Centralized Backend Submission & UX Engine
   Endpoint: https://script.google.com/macros/s/AKfycbzRHK2n1D0WjWw4NxcwtH7FQb7eRsZxVagFnYtiz5quAFec2BLfwgJ26C0OG6FTKcPB/exec
   ============================================================ */

const NS_SCRIPT_ENDPOINT = 'https://script.google.com/macros/s/AKfycbzRHK2n1D0WjWw4NxcwtH7FQb7eRsZxVagFnYtiz5quAFec2BLfwgJ26C0OG6FTKcPB/exec';

/* NS:CAMPUSES:START (generated from data/institutional-facts.json by scripts/build-canonical-data.js — do not edit) */
const NS_CAMPUSES = [{"id":"ulwe","headOffice":true,"label":"Head Office & Offline Classes","name":"Nova Skills Campus — Ulwe, Navi Mumbai","shortName":"Ulwe, Navi Mumbai","cityLabel":"Navi Mumbai (Ulwe)","streetAddress":"Plot No. 224, Sector 17, Ulwe","addressLocality":"Navi Mumbai","addressRegion":"Maharashtra","postalCode":"410206","addressCountry":"IN","displayAddress":"Nova Skills Campus, Plot No. 224, Sector 17, Ulwe, Maharashtra – 410206","mapUrl":null,"geo":null,"registryLocationId":null},{"id":"siddharth-nagar","headOffice":false,"label":"Offline Classes","name":"Nova Skills Campus — Siddharth Nagar","shortName":"Siddharth Nagar","cityLabel":"Siddharth Nagar","streetAddress":"Nova Skills Campus","addressLocality":"Siddharth Nagar","addressRegion":"Uttar Pradesh","postalCode":"272153","addressCountry":"IN","displayAddress":"Nova Skills Campus, Siddharth Nagar, Uttar Pradesh – 272153","mapUrl":"https://maps.app.goo.gl/tgHGkJ2NXf1ckZwS8","geo":{"latitude":"27.2713","longitude":"83.0722"},"registryLocationId":null},{"id":"vashi","headOffice":false,"label":"Offline Classes","name":"Nova Skills Campus — Vashi, Navi Mumbai","shortName":"Vashi, Navi Mumbai","cityLabel":"Navi Mumbai (Vashi)","streetAddress":"Krushnakunj, Sector 28, Vashi","addressLocality":"Navi Mumbai","addressRegion":"Maharashtra","postalCode":"400703","addressCountry":"IN","displayAddress":"Nova Skills Campus, Krushnakunj, Sector 28, Vashi, Navi Mumbai, Maharashtra – 400703","mapUrl":null,"geo":null,"registryLocationId":null},{"id":"lucknow","headOffice":false,"label":"Offline Classes","name":"Nova Skills Campus — Lucknow","shortName":"Lucknow","cityLabel":"Lucknow","streetAddress":"Mall Road, Dubagga – IIM Bypass","addressLocality":"Lucknow","addressRegion":"Uttar Pradesh","postalCode":"226101","addressCountry":"IN","displayAddress":"Nova Skills Campus, Mall Road, Dubagga – IIM Bypass, Lucknow, Uttar Pradesh – 226101","mapUrl":null,"geo":null,"registryLocationId":"loc-002"}];
const NS_CLASSROOM_CITIES = "Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar";
const NS_CLASSROOM_CITIES_SHORT = "Navi Mumbai, Lucknow and Siddharth Nagar";
/* NS:CAMPUSES:END */
function nsEscapeHtml(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function nsSelectedCampus(selectId, learningMode) {
  var s = document.getElementById(selectId);
  if (!s || learningMode !== 'Classroom') return { id: '', label: '' };
  var o = s.options[s.selectedIndex];
  return { id: s.value || '', label: o ? o.text : '' };
}
function nsCampusOptionsHtml() { return NS_CAMPUSES.map(c => `<option value="${nsEscapeHtml(c.id)}">${nsEscapeHtml(c.shortName)}${c.headOffice ? ' (head office)' : ''} — ${nsEscapeHtml(c.postalCode)}</option>`).join(''); }
function nsFooterCampusListHtml() {
  return '<ul class="footer-campus-list">' + NS_CAMPUSES.map(c => `<li><strong>${c.headOffice ? 'Head office &amp; classes' : 'Classes'} · ${nsEscapeHtml(c.shortName)}</strong><br />${nsEscapeHtml(c.streetAddress)}, ${nsEscapeHtml(c.addressLocality)}, ${nsEscapeHtml(c.addressRegion)} – ${nsEscapeHtml(c.postalCode)}${c.mapUrl ? ` <a href="${nsEscapeHtml(c.mapUrl)}" target="_blank" rel="noopener noreferrer">Map ↗</a>` : ''}</li>`).join('') + '</ul>';
}

/* ============================================================
   NOVA SKILLS — Centralized Admissions Contact Engine (P1-4)
   Single Source of Truth for Helpline, WhatsApp, and Protocols
   ============================================================ */

const CONTACT_CONFIG = (typeof window !== 'undefined' && window.CONTACT_CONFIG) || {
  admissions: {
    displayNumber: "+91 9695904440",
    phoneNumber: "+919695904440",
    whatsappNumber: "919695904440",
    email: "novaskills.official@gmail.com",
    campusAddress: ((NS_CAMPUSES.find(c => c.headOffice) || NS_CAMPUSES[0] || {}).displayAddress || ''), // head office (generated list below the endpoint constant)
    operatingHours: {
      days: "Monday to Saturday",
      opening: "09:00",
      closing: "19:00",
      timezone: "Asia/Kolkata"
    }
  }
};

const NovaContact = (typeof window !== 'undefined' && window.NovaContact) || (function () {
  'use strict';

  function getAdmissionsPhoneLink() {
    return `tel:${CONTACT_CONFIG.admissions.phoneNumber}`;
  }

  function formatAdmissionsPhoneNumber() {
    return CONTACT_CONFIG.admissions.displayNumber;
  }

  function validateContactNumber(num) {
    if (!num || typeof num !== 'string') return false;
    const clean = num.replace(/\D/g, '');
    return clean === '919695904440' || clean === '9695904440';
  }

  function getWhatsAppMessage(context = {}) {
    if (typeof context === 'string') {
      if (context === 'counselling') {
        return 'Hi Nova Skills, I would like free career counselling to help me choose the right course.';
      }
      if (context === 'demo') {
        return 'Hi Nova Skills, I would like to enquire about the 2-Day Free Demo. Please share the eligibility and upcoming schedule.';
      }
      context = { courseName: context };
    }

    if (context.intent === 'demo') {
      const courseName = context.courseName || context.courseTitle;
      if (courseName) {
        return `Hi Nova Skills, I would like to enquire about the 2-Day Free Demo for ${courseName}. Please share the eligibility and upcoming schedule.`;
      }
      return 'Hi Nova Skills, I would like to enquire about the 2-Day Free Demo. Please share the eligibility and upcoming schedule.';
    }

    if (context.intent === 'counselling') {
      if (context.courseName || context.courseTitle) {
        return `Hi Nova Skills, I would like free career counselling for the ${context.courseName || context.courseTitle} course.`;
      }
      return 'Hi Nova Skills, I would like free career counselling to help me choose the right course.';
    }

    if (context.courseName || context.courseTitle) {
      const courseName = (context.courseName || context.courseTitle).trim();
      const spec = context.specialization ? ` (Specialization: ${context.specialization.trim()})` : '';
      return `Hi Nova Skills, I am interested in the ${courseName}${spec} course. Please share the syllabus, fees and upcoming batch information.`;
    }

    if (context.academyName) {
      const acadName = context.academyName.includes('Academy')
        ? context.academyName.trim()
        : `${context.academyName.trim()} Academy`;
      return `Hi Nova Skills, I am interested in your ${acadName}. Please help me explore the available courses and learning options.`;
    }

    if (context.city) {
      return `Hi Nova Skills, I am interested in your online learning options for ${context.city.trim()}. Please share available courses and counselling details.`;
    }

    return 'Hi Nova Skills, I am interested in your courses. Please help me with course details, fees and upcoming batch information.';
  }

  function getAdmissionsWhatsAppLink(context = {}) {
    const message = getWhatsAppMessage(context);
    return `https://wa.me/${CONTACT_CONFIG.admissions.whatsappNumber}?text=${encodeURIComponent(message)}`;
  }

  function resolveCurrentPageContactContext() {
    if (typeof window === 'undefined') return { pageType: 'general' };

    if (window.currentCourse && window.currentCourse.name) {
      return {
        courseId: window.currentCourse.id || '',
        courseName: window.currentCourse.name,
        academyName: window.currentCourse.academy || '',
        academyId: window.currentCourse.academyId || '',
        pageType: 'course_detail'
      };
    }

    try {
      const urlParams = new URLSearchParams(window.location.search || '');
      const courseId = urlParams.get('id');
      if (courseId && window.NovaCourseData && typeof window.NovaCourseData.getCourseById === 'function') {
        const c = window.NovaCourseData.getCourseById(courseId);
        if (c) {
          return {
            courseId: c.id,
            courseName: c.name,
            academyName: c.academy || '',
            academyId: c.academyId || '',
            pageType: 'course_detail'
          };
        }
      }
    } catch (e) {}

    if (window.currentAcademy && window.currentAcademy.name) {
      return {
        academyName: window.currentAcademy.name,
        academyId: window.currentAcademy.id || '',
        pageType: 'academy_detail'
      };
    }

    const path = (window.location.pathname || '').toLowerCase();
    if (path.includes('/academies/')) {
      const parts = path.split('/').filter(Boolean);
      const acadSlug = parts[1];
      if (acadSlug && window.NovaCourseData && typeof window.NovaCourseData.getAcademyById === 'function') {
        const a = window.NovaCourseData.getAcademyById(acadSlug);
        if (a) {
          return {
            academyName: a.name,
            academyId: a.id,
            pageType: 'academy_detail'
          };
        }
      }
    }

    const bodyCity = typeof document !== 'undefined' && document.body && typeof document.body.getAttribute === 'function' && document.body.getAttribute('data-city-name');
    if (bodyCity) {
      return {
        city: bodyCity,
        pageType: 'city_location'
      };
    }

    if (path.includes('/branches/')) {
      const parts = path.split('/').filter(Boolean);
      const citySlug = parts[1];
      if (citySlug && citySlug !== 'index.html') {
        const cityName = citySlug.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
        return {
          city: cityName,
          pageType: 'city_location'
        };
      }
    }

    return { pageType: 'general' };
  }

  function updateDynamicContactLinks() {
    if (typeof document === 'undefined') return;

    const ctx = resolveCurrentPageContactContext();
    const waUrl = getAdmissionsWhatsAppLink(ctx);

    const waBtn = document.getElementById('whatsapp-btn') || document.querySelector('.whatsapp-float');
    if (waBtn) {
      waBtn.href = waUrl;
      waBtn.setAttribute('data-course-id', ctx.courseId || '');
      waBtn.setAttribute('data-academy-id', ctx.academyId || '');
      waBtn.setAttribute('data-city', ctx.city || '');
      waBtn.setAttribute('data-source-component', 'floating_whatsapp_btn');
      /* Phase 06: on the homepage at phone widths the float stays parked while the hero is in view so it never covers the
         hero buttons; it appears as soon as the visitor scrolls past the hero. Other pages are unchanged. */
      if (/^\/(index\.html)?$/.test(window.location.pathname) && 'IntersectionObserver' in window && window.matchMedia) {
        const hero = document.getElementById('hero');
        const phone = window.matchMedia('(max-width: 640px)');
        if (hero) {
          let heroInView = true;
          const apply = () => waBtn.classList.toggle('is-parked', heroInView && phone.matches);
          try { new IntersectionObserver(entries => { heroInView = entries.some(en => en.isIntersecting); apply(); }, { threshold: 0.12 }).observe(hero); apply(); } catch (e) { waBtn.classList.remove('is-parked'); }
          if (phone.addEventListener) phone.addEventListener('change', apply);
        }
      }
    }

    const footerWa = document.getElementById('footer-whatsapp-link');
    if (footerWa) {
      footerWa.href = waUrl;
      footerWa.setAttribute('data-course-id', ctx.courseId || '');
      footerWa.setAttribute('data-academy-id', ctx.academyId || '');
      footerWa.setAttribute('data-city', ctx.city || '');
      footerWa.setAttribute('data-source-component', 'footer_whatsapp_link');
    }

    const footerPhone = document.getElementById('footer-phone-link');
    if (footerPhone) {
      footerPhone.href = getAdmissionsPhoneLink();
    }

    const drawerPhone = document.getElementById('mobile-drawer-phone-btn');
    if (drawerPhone) {
      drawerPhone.href = getAdmissionsPhoneLink();
    }

    const drawerWa = document.getElementById('mobile-drawer-whatsapp-btn');
    if (drawerWa) {
      drawerWa.href = waUrl;
      drawerWa.setAttribute('data-course-id', ctx.courseId || '');
      drawerWa.setAttribute('data-academy-id', ctx.academyId || '');
      drawerWa.setAttribute('data-city', ctx.city || '');
      drawerWa.setAttribute('data-source-component', 'mobile_drawer_whatsapp');
    }
  }

  return {
    CONTACT_CONFIG,
    getAdmissionsPhoneLink,
    formatAdmissionsPhoneNumber,
    validateContactNumber,
    getWhatsAppMessage,
    getAdmissionsWhatsAppLink,
    resolveCurrentPageContactContext,
    updateDynamicContactLinks
  };
})();

// Academy SVG icon family (mirror of js/icon-system.js ACADEMY_SVG_PATHS; scripts/test-academy-icons.js keeps them equal)
const NS_ACADEMY_SVG_PATHS = {"digital-marketing":"<path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/><path d=\"m14 8 3-3 3 3\"/>","ai":"<rect x=\"7\" y=\"7\" width=\"10\" height=\"10\" rx=\"2\"/><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2\"/>","design":"<path d=\"M12 19 7 14l9-9 4 4-9 9H7\"/><path d=\"m5 21 2-2M14.5 6.5 17.5 9.5\"/>","programming":"<path d=\"m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16\"/>","nocode":"<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 9h18M8 13h4M8 16h8\"/>","video":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m10 9 5 3-5 3z\"/>","3d":"<path d=\"m12 3 8 4.5v9L12 21l-8-4.5v-9z\"/><path d=\"M12 12 4 7.5M12 12l8-4.5M12 12v9\"/>","career":"<rect x=\"3\" y=\"7\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18\"/>","communication":"<path d=\"M4 5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z\"/><path d=\"M19 9h1a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1v3l-4-3h-3\"/>","kids":"<path d=\"M12 3c3 2 4 6 4 9l2 3h-3l-1 3h-4l-1-3H6l2-3c0-3 1-7 4-9z\"/><circle cx=\"12\" cy=\"10\" r=\"1.5\"/>","creator":"<rect x=\"3\" y=\"7\" width=\"13\" height=\"10\" rx=\"2\"/><path d=\"m16 11 5-3v8l-5-3z\"/>","office":"<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 9h18M3 14h18M9 9v11M15 9v11\"/>"};

if (typeof window !== 'undefined') {
  window.NS_ACADEMY_SVG_PATHS = NS_ACADEMY_SVG_PATHS;
  window.CONTACT_CONFIG = CONTACT_CONFIG;
  window.NovaContact = NovaContact;
}

// Phase 06.6 (NEW-P06-01): the public-IP lookup against api.ipify.org was removed. It sent every visitor's IP address to a
// third party before each enquiry and added up to 3 s to the submit path; the lead endpoint never needed it for delivery.

function detectBrowser() {
  const ua = navigator.userAgent;
  if (ua.includes('Firefox/')) return 'Firefox';
  if (ua.includes('SamsungBrowser/')) return 'Samsung Internet';
  if (ua.includes('Opera') || ua.includes('OPR/')) return 'Opera';
  if (ua.includes('Edg/')) return 'Microsoft Edge';
  if (ua.includes('Chrome/')) return 'Chrome';
  if (ua.includes('Safari/')) return 'Safari';
  return 'Browser';
}

function detectOS() {
  const ua = navigator.userAgent;
  if (ua.includes('Win')) return 'Windows';
  if (ua.includes('Mac')) return 'macOS';
  if (ua.includes('Android')) return 'Android';
  if (ua.includes('Linux')) return 'Linux';
  if (ua.includes('iPhone') || ua.includes('iPad') || ua.includes('iPod')) return 'iOS';
  return 'Unknown OS';
}

function detectDevice() {
  const ua = navigator.userAgent;
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) return 'Tablet';
  if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

function detectScreenResolution() {
  if (typeof window !== 'undefined' && window.screen) {
    return `${window.screen.width || 0}x${window.screen.height || 0}`;
  }
  return 'Unknown';
}

function detectTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch (e) {
    return 'Asia/Kolkata';
  }
}

function getUTMParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    utmSource: params.get('utm_source') || '',
    utmMedium: params.get('utm_medium') || '',
    utmCampaign: params.get('utm_campaign') || '',
    utmContent: params.get('utm_content') || '',
    utmTerm: params.get('utm_term') || ''
  };
}


/* ============================================================
   FIRST-TOUCH & MULTI-TOUCH ATTRIBUTION ENGINE
   Preserves ChatGPT, Google, Perplexity, Meta, and UTMs across
   internal navigation without leaking PII or falsifying source.
   ============================================================ */

function initAttribution() {
  if (typeof window === 'undefined') return;
  // Browsers that block storage (private mode, cookies disabled, sandboxed frames) throw on the mere property access.
  try { if (!window.sessionStorage) return; } catch (e) { return; }

  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = (params.get('utm_source') || '').trim();
    const utmMedium = (params.get('utm_medium') || '').trim();
    const utmCampaign = (params.get('utm_campaign') || '').trim();
    const utmContent = (params.get('utm_content') || '').trim();
    const utmTerm = (params.get('utm_term') || '').trim();

    const rawReferrer = (document.referrer || '').trim();
    let refHostname = '';
    if (rawReferrer) {
      try {
        refHostname = new URL(rawReferrer).hostname.toLowerCase();
      } catch (e) {
        refHostname = rawReferrer.toLowerCase();
      }
    }

    const isInternalRef = refHostname && (refHostname === window.location.hostname || refHostname.endsWith('.novaskills.in') || refHostname === 'novaskills.in');

    let detectedAiPlatform = '';
    let detectedSource = utmSource;
    let detectedMedium = utmMedium;

    if (refHostname.includes('chatgpt.com') || refHostname.includes('chat.openai.com') || rawReferrer.includes('com.openai.chatgpt') || utmSource.toLowerCase().includes('chatgpt')) {
      detectedAiPlatform = 'ChatGPT';
      if (!detectedSource) detectedSource = 'chatgpt.com';
      if (!detectedMedium) detectedMedium = 'ai_search';
    } else if (refHostname.includes('perplexity.ai') || utmSource.toLowerCase().includes('perplexity')) {
      detectedAiPlatform = 'Perplexity';
      if (!detectedSource) detectedSource = 'perplexity.ai';
      if (!detectedMedium) detectedMedium = 'ai_search';
    } else if (refHostname.includes('claude.ai') || utmSource.toLowerCase().includes('claude')) {
      detectedAiPlatform = 'Claude';
      if (!detectedSource) detectedSource = 'claude.ai';
      if (!detectedMedium) detectedMedium = 'ai_chat';
    } else if (refHostname.includes('gemini.google.com') || utmSource.toLowerCase().includes('gemini')) {
      detectedAiPlatform = 'Gemini';
      if (!detectedSource) detectedSource = 'gemini.google.com';
      if (!detectedMedium) detectedMedium = 'ai_search';
    } else if (!isInternalRef && refHostname) {
      if (refHostname.includes('google.')) {
        if (!detectedSource) detectedSource = 'google';
        if (!detectedMedium) detectedMedium = 'organic';
      } else if (refHostname.includes('bing.com')) {
        if (!detectedSource) detectedSource = 'bing';
        if (!detectedMedium) detectedMedium = 'organic';
      } else if (refHostname.includes('facebook.com') || refHostname.includes('fb.com')) {
        if (!detectedSource) detectedSource = 'facebook';
        if (!detectedMedium) detectedMedium = 'social';
      } else if (refHostname.includes('instagram.com')) {
        if (!detectedSource) detectedSource = 'instagram';
        if (!detectedMedium) detectedMedium = 'social';
      } else if (refHostname.includes('linkedin.com')) {
        if (!detectedSource) detectedSource = 'linkedin';
        if (!detectedMedium) detectedMedium = 'social';
      } else if (refHostname.includes('t.co') || refHostname.includes('twitter.com') || refHostname.includes('x.com')) {
        if (!detectedSource) detectedSource = 'twitter';
        if (!detectedMedium) detectedMedium = 'social';
      } else if (refHostname.includes('youtube.com')) {
        if (!detectedSource) detectedSource = 'youtube';
        if (!detectedMedium) detectedMedium = 'video';
      } else if (!detectedSource) {
        detectedSource = refHostname;
        if (!detectedMedium) detectedMedium = 'referral';
      }
    }

    const currentTouch = {
      source: detectedSource || '',
      medium: detectedMedium || '',
      campaign: utmCampaign || '',
      content: utmContent || '',
      term: utmTerm || '',
      referrer: (!isInternalRef && rawReferrer) ? rawReferrer : '',
      landingPage: window.location.href,
      aiPlatform: detectedAiPlatform || '',
      timestamp: new Date().toISOString()
    };

    const existingFirstTouch = sessionStorage.getItem('ns_first_touch');
    if (!existingFirstTouch) {
      if (!currentTouch.source && !currentTouch.referrer) {
        currentTouch.source = 'direct';
        currentTouch.medium = 'none';
      }
      sessionStorage.setItem('ns_first_touch', JSON.stringify(currentTouch));
    }

    if (!isInternalRef || utmSource) {
      sessionStorage.setItem('ns_last_touch', JSON.stringify(currentTouch));
    }
  } catch (e) {}
}

function getStoredAttribution() {
  let firstTouch = null;
  let lastTouch = null;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const ftStr = sessionStorage.getItem('ns_first_touch');
      if (ftStr) firstTouch = JSON.parse(ftStr);
      const ltStr = sessionStorage.getItem('ns_last_touch');
      if (ltStr) lastTouch = JSON.parse(ltStr);
    }
  } catch (e) {}
  return { firstTouch, lastTouch };
}

// Immediately capture attribution on script execution
if (typeof window !== 'undefined') {
  initAttribution();
}
window.initAttribution = initAttribution;
window.getStoredAttribution = getStoredAttribution;


function injectToastStyles() {
  if (document.getElementById('ns-toast-styles')) return;
  const style = document.createElement('style');
  style.id = 'ns-toast-styles';
  style.textContent = `
    .ns-toast-container {
      position: fixed;
      top: 24px;
      right: 24px;
      z-index: 999999;
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-width: 420px;
      width: calc(100vw - 48px);
      pointer-events: none;
    }
    .ns-toast {
      pointer-events: auto;
      background: rgba(1, 23, 49, 0.96);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(5, 153, 168, 0.4);
      box-shadow: 0 16px 36px rgba(1, 23, 49, 0.4);
      border-radius: 16px;
      padding: 18px 22px;
      color: #ffffff;
      transform: translateX(120%);
      opacity: 0;
      transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s ease;
    }
    .ns-toast.visible {
      transform: translateX(0);
      opacity: 1;
    }
    .ns-toast-success {
      border-left: 5px solid #75d766;
    }
    .ns-toast-error {
      border-left: 5px solid #ef4444;
      border-color: rgba(239, 68, 68, 0.4);
    }
    .ns-toast-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 8px;
    }
    .ns-toast-title {
      font-weight: 700;
      font-size: 1.05rem;
      color: #ffffff;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ns-toast-close {
      color: rgba(255, 255, 255, 0.6);
      font-size: 1.2rem;
      line-height: 1;
      padding: 4px;
      cursor: pointer;
      background: none;
      border: none;
      transition: color 0.2s ease;
    }
    .ns-toast-close:hover {
      color: #ffffff;
    }
    .ns-toast-body {
      font-size: 0.925rem;
      color: rgba(255, 255, 255, 0.88);
      line-height: 1.55;
    }
    .btn-spinner {
      display: inline-block;
      width: 16px;
      height: 16px;
      border: 2px solid rgba(255, 255, 255, 0.35);
      border-top-color: #ffffff;
      border-radius: 50%;
      animation: ns-spin 0.8s linear infinite;
      vertical-align: middle;
      margin-right: 6px;
    }
    @keyframes ns-spin {
      to { transform: rotate(360deg); }
    }
  `;
  document.head.appendChild(style);
}

function showToastNotification({ title, message, type = 'success' }) {
  injectToastStyles();

  let toastContainer = document.getElementById('ns-toast-container');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'ns-toast-container';
    toastContainer.className = 'ns-toast-container';
    document.body.appendChild(toastContainer);
  }

  const toast = document.createElement('div');
  toast.className = `ns-toast ns-toast-${type}`;

  const isSuccess = type === 'success';

  toast.innerHTML = `
    <div class="ns-toast-content">
      <div class="ns-toast-header">
        <span class="ns-toast-title">${title}</span>
        <button type="button" class="ns-toast-close" aria-label="Close">✕</button>
      </div>
      <div class="ns-toast-body">${message.replace(/\n/g, '<br/>')}</div>
    </div>
  `;

  toastContainer.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('visible');
  });

  const removeToast = () => {
    toast.classList.remove('visible');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 400);
  };

  toast.querySelector('.ns-toast-close')?.addEventListener('click', removeToast);
  setTimeout(removeToast, isSuccess ? 6500 : 5000);
}

/* ─────────────────────────────────────────────────────────────
   UNIFIED NOVA GA4 ANALYTICS & CONVERSION TRACKING MODULE (P1-2)
   Authoritative dispatch, deduplication, PII-scrubbing, and Dev/Prod tagging
───────────────────────────────────────────────────────────── */
const NovaAnalytics = (function() {
  const _trackedFormStarts = new Set();
  const _trackedCourseViews = new Set();
  const _trackedAdvisorCompletions = new Set();

  function isDeveloperEnv() {
    try {
      if (typeof window === 'undefined' || !window.location) return false;
      const host = (window.location.hostname || '').toLowerCase();
      return (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host.endsWith('.local') ||
        host.endsWith('.test') ||
        host.endsWith('.pages.dev') ||
        (window.location.port !== '' && window.location.port !== '80' && window.location.port !== '443')
      );
    } catch (e) {
      return false;
    }
  }

  function trackEvent(eventName, rawParams = {}) {
    try {
      if (typeof window === 'undefined') return;
      window.dataLayer = window.dataLayer || [];

      // Sanitize parameters: remove any potential PII fields
      const sanitized = {};
      const piiBlacklist = ['name', 'full_name', 'phone', 'mobile', 'tel', 'email', 'message', 'query', 'address', 'password'];

      for (const [key, val] of Object.entries(rawParams)) {
        if (piiBlacklist.includes(key.toLowerCase())) continue;
        if (val !== undefined && val !== null) sanitized[key] = val;
      }

      // Automatically tag developer / testing / preview traffic
      if (isDeveloperEnv()) {
        sanitized.traffic_type = 'developer';
        sanitized.debug_mode = true;
      }

      // Ensure page context is captured
      if (!sanitized.source_page && window.location) {
        sanitized.source_page = window.location.pathname;
      }
      if (!sanitized.page_path && window.location) {
        sanitized.page_path = window.location.pathname;
      }

      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, sanitized);
      } else {
        window.dataLayer.push({
          event: eventName,
          ...sanitized
        });
      }
    } catch (err) {
      console.warn('[NovaAnalytics Error]:', err);
    }
  }

  function trackPageView(pageData = {}) {
    trackEvent('page_view', {
      page_title: typeof document !== 'undefined' ? document.title : '',
      page_location: typeof window !== 'undefined' ? window.location.href : '',
      page_path: typeof window !== 'undefined' ? window.location.pathname : '',
      ...pageData
    });
  }

  function trackCourseView(course) {
    if (!course || !course.id) return;
    if (_trackedCourseViews.has(course.id)) return;
    _trackedCourseViews.add(course.id);

    trackEvent('view_course', {
      course_id: course.id,
      course_name: course.name || '',
      academy_id: course.academyId || course.academy || '',
      page_type: 'course_detail'
    });
  }

  function trackCourseSelect(course, selectionSource = 'catalog_card') {
    if (!course) return;
    const courseId = typeof course === 'string' ? course : (course.id || course.slug || '');
    const courseName = typeof course === 'string' ? course : (course.name || course.title || courseId);
    const academyId = typeof course === 'object' ? (course.academyId || course.academy || '') : '';

    trackEvent('select_course', {
      course_id: courseId,
      course_name: courseName,
      academy_id: academyId,
      selection_source: selectionSource
    });
  }

  function trackFormStart(formElementOrId, formType, extra = {}) {
    const formId = typeof formElementOrId === 'string' ? formElementOrId : (formElementOrId && formElementOrId.id ? formElementOrId.id : 'unknown_form');
    if (_trackedFormStarts.has(formId)) return;
    _trackedFormStarts.add(formId);

    const resolvedType = formType || (
      formId === 'demo-booking-form' ? 'demo_booking' :
      formId === 'counselling-booking-form' || formId === 'counselling-form' ? 'career_counselling' :
      formId === 'contact-enquiry-form' ? 'contact_enquiry' :
      formId === 'course-enrollment-form' ? 'course_enrollment' : 'admissions_form'
    );

    const resolvedComponent = extra.source_component || (
      formId === 'demo-booking-form' ? 'demo_modal' :
      formId === 'counselling-booking-form' ? 'counselling_modal' :
      formId === 'counselling-form' ? 'homepage_inline' :
      formId === 'contact-enquiry-form' ? 'contact_page' :
      formId === 'course-enrollment-form' ? 'enrollment_modal' : 'modal'
    );

    trackEvent('form_start', {
      form_id: formId,
      form_type: resolvedType,
      course_id: extra.course_id || '',
      academy_id: extra.academy_id || '',
      source_page: typeof window !== 'undefined' ? window.location.pathname : '',
      source_component: resolvedComponent
    });
  }

  function attachFormStartListener(formEl, formType, extra = {}) {
    if (!formEl || formEl.dataset.hasFormStartListener === 'true') return;
    formEl.dataset.hasFormStartListener = 'true';
    const handler = function() {
      trackFormStart(formEl, formType, extra);
      formEl.removeEventListener('focusin', handler);
      formEl.removeEventListener('input', handler);
    };
    formEl.addEventListener('focusin', handler, { once: true, passive: true });
    formEl.addEventListener('input', handler, { once: true, passive: true });
  }

  function trackLeadGenerated(leadData) {
    trackEvent('generate_lead', leadData);
  }

  function trackWhatsAppClick(sourceData = {}) {
    trackEvent('click_whatsapp', {
      contact_type: 'whatsapp',
      button_id: sourceData.button_id || 'whatsapp_btn',
      link_type: sourceData.link_type || 'cta_button',
      source_component: sourceData.source_component || sourceData.link_type || 'cta_button',
      source_page: typeof window !== 'undefined' ? window.location.pathname : '',
      page_path: typeof window !== 'undefined' ? window.location.pathname : '',
      course_id: sourceData.course_id || '',
      academy_id: sourceData.academy_id || '',
      city: sourceData.city || ''
    });
  }

  function trackPhoneClick(sourceData = {}) {
    trackEvent('click_phone', {
      contact_type: 'phone',
      button_id: sourceData.button_id || 'phone_btn',
      source_component: sourceData.source_component || sourceData.button_id || 'phone_btn',
      source_page: typeof window !== 'undefined' ? window.location.pathname : '',
      page_path: typeof window !== 'undefined' ? window.location.pathname : '',
      course_id: sourceData.course_id || '',
      academy_id: sourceData.academy_id || '',
      city: sourceData.city || ''
    });
  }

  function trackEmailClick(sourceData = {}) {
    trackEvent('click_email', {
      contact_type: 'email',
      button_id: sourceData.button_id || 'email_btn',
      source_component: sourceData.source_component || 'email_link',
      source_page: typeof window !== 'undefined' ? window.location.pathname : '',
      page_path: typeof window !== 'undefined' ? window.location.pathname : ''
    });
  }

  function trackCareerAdvisorComplete(recData = {}) {
    const courseId = recData.recommended_course_id || '';
    if (courseId && _trackedAdvisorCompletions.has(courseId)) return;
    if (courseId) _trackedAdvisorCompletions.add(courseId);

    trackEvent('career_advisor_complete', {
      recommended_academy_id: recData.recommended_academy_id || '',
      recommended_course_id: courseId,
      assessment_type: recData.assessment_type || 'ai_chat_advisor'
    });
  }

  return {
    trackEvent,
    trackPageView,
    trackCourseView,
    trackCourseSelect,
    trackFormStart,
    attachFormStartListener,
    trackLeadGenerated,
    trackWhatsAppClick,
    trackPhoneClick,
    trackEmailClick,
    trackCareerAdvisorComplete,
    isDeveloperEnv
  };
})();

function sendGA4Event(eventName, params = {}) {
  return NovaAnalytics.trackEvent(eventName, params);
}
window.NovaAnalytics = NovaAnalytics;
window.sendGA4Event = sendGA4Event;

/* ─────────────────────────────────────────────────────────────
   SHARED FORM VALIDATION & DATA SANITIZATION UTILITIES (P1-1)
───────────────────────────────────────────────────────────── */
const NovaFormValidator = {
  validateFullName: function(name) {
    if (!name || typeof name !== 'string') return { valid: false, message: 'Please enter your full name.' };
    const trimmed = name.trim();
    if (trimmed.length < 2) return { valid: false, message: 'Full name must be at least 2 characters long.' };
    if (/\d/.test(trimmed)) {
      return { valid: false, message: 'Full name should not contain numbers.' };
    }
    if (!/^[a-zA-Z\s.'\-\u00C0-\u024F\u0900-\u097F]+$/.test(trimmed)) {
      return { valid: false, message: 'Please enter a valid full name containing letters.' };
    }
    return { valid: true, value: trimmed };
  },

  validateMobile: function(rawPhone) {
    if (!rawPhone || typeof rawPhone !== 'string') return { valid: false, message: 'Please enter your mobile number.' };
    let clean = String(rawPhone).replace(/\D/g, '');
    if (clean.length === 12 && clean.startsWith('91')) {
      clean = clean.slice(2);
    } else if (clean.length === 11 && clean.startsWith('0')) {
      clean = clean.slice(1);
    }
    if (/^(\d)\1{9}$/.test(clean) || clean === '1234567890') {
      return { valid: false, message: 'Please enter a genuine mobile number.' };
    }
    if (!clean || !/^[6-9]\d{9}$/.test(clean)) {
      return { valid: false, message: 'Please enter a valid 10-digit Indian mobile number.' };
    }
    return { valid: true, value: clean, cleanValue: clean };
  },

  validateEmail: function(email, isRequired) {
    if (!email || typeof email !== 'string') {
      if (isRequired) return { valid: false, message: 'Please enter your email address.' };
      return { valid: true, value: '' };
    }
    const trimmed = email.trim();
    if (!trimmed) {
      if (isRequired) return { valid: false, message: 'Please enter your email address.' };
      return { valid: true, value: '' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return { valid: false, message: 'Please enter a valid email address.' };
    }
    return { valid: true, value: trimmed };
  },

  validateCourse: function(courseIdOrName, allowNotSure, isRequired) {
    let opts = {};
    if (typeof allowNotSure === 'object' && allowNotSure !== null) {
      opts = allowNotSure;
    } else if (typeof allowNotSure === 'boolean' && typeof isRequired === 'boolean') {
      opts = { allowNotSure: allowNotSure, required: isRequired };
    } else if (typeof allowNotSure === 'boolean') {
      opts = { allowNotSure: allowNotSure, required: !allowNotSure };
    }
    const req = opts.required !== undefined ? opts.required : false;
    const allowNotSureVal = opts.allowNotSure !== undefined ? opts.allowNotSure : true;

    if (!courseIdOrName || typeof courseIdOrName !== 'string') {
      if (req) return { valid: false, message: 'Please select an eligible course.' };
      return { valid: true, value: '' };
    }
    const trimmed = courseIdOrName.trim();
    if (!trimmed) {
      if (req) return { valid: false, message: 'Please select an eligible course.' };
      return { valid: true, value: '' };
    }
    if (trimmed === 'not-sure' || trimmed.toLowerCase().includes('not sure')) {
      if (!allowNotSureVal) {
        return { valid: false, message: 'Please select a specific eligible course for your 2-Day Free Demo.' };
      }
      return { valid: true, value: 'not-sure' };
    }
    return { valid: true, value: trimmed };
  },

  validateCity: function(city, isRequired) {
    if (!city || typeof city !== 'string') {
      if (isRequired) return { valid: false, message: 'Please enter your city.' };
      return { valid: true, value: '' };
    }
    const trimmed = city.trim();
    if (!trimmed && isRequired) {
      return { valid: false, message: 'Please enter your city.' };
    }
    if (trimmed && trimmed.length < 2) {
      return { valid: false, message: 'Please enter a valid city name.' };
    }
    return { valid: true, value: trimmed };
  },

  sanitizeMessage: function(msg, maxLength) {
    const limit = typeof maxLength === 'number' ? maxLength : 500;
    if (!msg || typeof msg !== 'string') return '';
    return msg.trim().slice(0, limit);
  }
};
window.NovaFormValidator = NovaFormValidator;

async function submitNovaForm({
  form,
  submitBtn,
  data = {},
  loadingText = 'Booking...',
  formName = null,
  submissionMethod = null,
  onSuccessCallback = null
}) {
  if (!form || !submitBtn) return false;

  const formId = form.id || '';
  const isManagedModalForm = formId === 'course-enrollment-form' || formId === 'demo-booking-form' || formId === 'counselling-booking-form' || formName === 'course_enrollment' || formName === 'free_demo' || formName === 'career_counselling';

  if (!isManagedModalForm) {
    if (form.dataset.submitting === 'true' || submitBtn.disabled) return false;
    form.dataset.submitting = 'true';
    submitBtn.disabled = true;
  } else {
    if (form.dataset.isFetching === 'true') return false;
    form.dataset.isFetching = 'true';
  }

  // Ensure honeypot field exists in form
  if (!form.querySelector('input[name="website"]')) {
    const hpInput = document.createElement('input');
    hpInput.type = 'text';
    hpInput.name = 'website';
    hpInput.tabIndex = -1;
    hpInput.autocomplete = 'off';
    hpInput.setAttribute('aria-hidden', 'true');
    hpInput.style.cssText = 'display:none !important; opacity:0; position:absolute; left:-9999px; width:0; height:0; z-index:-1;';
    form.appendChild(hpInput);
  }

  const originalHtml = submitBtn.innerHTML;
  if (!isManagedModalForm) {
    submitBtn.innerHTML = `<span class="btn-spinner"></span> ${loadingText}`;
  }

  // 1. Idempotency Key & Lead ID Generation (Persist across retries on form.dataset)
  const existingLeadId = form.dataset.currentLeadId || data.leadId || data.lead_id;
  const generatedLeadId = existingLeadId || ('NS-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8).toUpperCase());
  form.dataset.currentLeadId = generatedLeadId;

  // 2. Formula Injection Protection for Google Sheets / Excel
  function sanitizeSheetFormula(val) {
    if (typeof val !== 'string') return val;
    if (/^[=+\-@\t\r]/.test(val)) {
      return "'" + val;
    }
    return val;
  }

  // 3. Standardized Form Type Taxonomy Resolution (Section 5)
  function resolveStandardFormType(fId, fName, d) {
    if (d.formType) return d.formType;
    if (d.sourceCta === 'ai_career_advisor' || d.source_cta === 'ai_career_advisor' || d.lead_type === 'career_advisor_handoff' || fName === 'career_advisor_handoff') {
      return 'career_advisor_handoff';
    }
    if (d.lead_type === 'free_demo' || d.lead_type === 'demo_booking' || fId === 'demo-booking-form' || fName === 'free_demo') {
      return 'demo_booking';
    }
    if (d.lead_type === 'enrollment_enquiry' || d.lead_type === 'admission_enquiry' || fId === 'course-enrollment-form' || fName === 'course_enrollment') {
      return 'admission_enquiry';
    }
    if (d.lead_type === 'course_enquiry' || fName === 'course_enquiry') {
      return 'course_enquiry';
    }
    if (d.lead_type === 'free_consultation' || d.lead_type === 'career_counselling' || fId === 'counselling-booking-form' || fName === 'career_counselling' || fId === 'counselling-form' || fId === 'contact-enquiry-form' || fId === 'popup-form' || fName === 'consultation_popup') {
      return 'career_counselling';
    }
    return 'general_enquiry';
  }

  function resolveLegacyLeadType(standardType, explicitLeadType) {
    if (explicitLeadType) return explicitLeadType;
    switch (standardType) {
      case 'demo_booking': return 'free_demo';
      case 'career_counselling': return 'free_consultation';
      case 'admission_enquiry': return 'enrollment_enquiry';
      case 'course_enquiry': return 'course_enquiry';
      case 'career_advisor_handoff': return 'career_advisor_handoff';
      default: return 'general_enquiry';
    }
  }

  try {
    const utm = getUTMParams();
    const { firstTouch, lastTouch } = getStoredAttribution();

    const honeypotValue = (form.querySelector('input[name="website"]')?.value || data.website || '').trim();

    const resolvedUtmSource = utm.utmSource || (firstTouch && firstTouch.source) || '';
    const resolvedUtmMedium = utm.utmMedium || (firstTouch && firstTouch.medium) || '';
    const resolvedUtmCampaign = utm.utmCampaign || (firstTouch && firstTouch.campaign) || '';
    const resolvedUtmContent = utm.utmContent || (firstTouch && firstTouch.content) || '';
    const resolvedUtmTerm = utm.utmTerm || (firstTouch && firstTouch.term) || '';
    const resolvedReferrer = (firstTouch && firstTouch.referrer) || document.referrer || '';
    const detectedAi = (firstTouch && firstTouch.aiPlatform) || (lastTouch && lastTouch.aiPlatform) || '';

    // 4. Canonical Course & Academy Resolution
    let canonicalCourse = null;
    let courseId = data.course_id || '';
    let courseName = (data.course || '').trim();
    let academyName = (data.academy || '').trim();
    let academyId = (data.academy_id || '').trim();

    if (typeof window !== 'undefined' && window.NovaCourseData) {
      if (courseId && window.NovaCourseData.getCourseById) {
        canonicalCourse = window.NovaCourseData.getCourseById(courseId);
      }
      if (!canonicalCourse && courseName && window.NovaCourseData.getAllCourses) {
        const all = window.NovaCourseData.getAllCourses();
        const cleanSearchName = courseName.replace(/^\[[^\]]+\]\s*/, '').trim().toLowerCase();
        canonicalCourse = all.find(c => c.name && cleanSearchName.includes(c.name.toLowerCase())) ||
                          all.find(c => c.id && cleanSearchName.includes(c.id.toLowerCase()));
      }
      if (canonicalCourse) {
        courseId = courseId || canonicalCourse.id;
        courseName = courseName || canonicalCourse.name;
        academyId = academyId || canonicalCourse.academyId || canonicalCourse.academy;
        academyName = academyName || canonicalCourse.academyName || canonicalCourse.academy;
      }
    }

    // 5. Minor Safeguard / Kids Tech Detection
    let guardianConsentRequired = Boolean(data.guardianConsentRequired);
    if (!guardianConsentRequired) {
      if (academyId === 'kids' || academyId === 'kids-tech') {
        guardianConsentRequired = true;
      } else if (typeof window !== 'undefined' && window.NovaCourseData && window.NovaCourseData.resolveCanonicalAcademyId) {
        if (window.NovaCourseData.resolveCanonicalAcademyId(academyId) === 'kids') {
          guardianConsentRequired = true;
        }
      }
      if (!guardianConsentRequired) {
        const checkStr = `${courseId} ${courseName} ${academyId} ${academyName}`.toLowerCase();
        if (checkStr.includes('kids') || checkStr.includes('young coders') || checkStr.includes('scratch programming') || checkStr.includes('ai for kids') || checkStr.includes('robotics')) {
          guardianConsentRequired = true;
        }
      }
    }

    const preferredMode = data.learning_mode || data.preferredMode || data.preferredLearningMode || 'online_live';
    const cleanNotes = (data.message || data.notes || '').trim();
    const finalNotes = guardianConsentRequired && !cleanNotes.includes('Minor Safeguard')
      ? (cleanNotes ? `${cleanNotes} | [Minor Safeguard: Guardian/Parental Consent Required]` : '[Minor Safeguard: Guardian/Parental Consent Required]')
      : cleanNotes;

    const cleanPhone = (data.phone || data.mobile || '').toString().trim();
    const standardFormType = resolveStandardFormType(formId, formName, data);
    const legacyLeadType = resolveLegacyLeadType(standardFormType, data.lead_type);

    const resolvedMethod = submissionMethod ||
      (formId === 'counselling-booking-form' ? 'counselling_modal' :
       formId === 'counselling-form' ? 'inline_counselling_form' :
       formId === 'popup-form' ? 'consultation_popup_modal' :
       formId === 'course-enrollment-form' ? 'enrollment_modal' :
       formId === 'demo-booking-form' ? 'demo_modal' :
       formId === 'contact-enquiry-form' ? 'contact_page_form' :
       'web_form');

    const resolvedLeadSource = data.leadSource || (
      resolvedMethod ||
      (formId === 'counselling-booking-form' ? 'counselling_modal' :
       formId === 'counselling-form' ? 'homepage_inline_counselling' :
       formId === 'popup-form' ? 'consultation_popup_modal' :
       formId === 'course-enrollment-form' ? 'enrollment_modal' :
       formId === 'demo-booking-form' ? 'demo_modal' :
       formId === 'contact-enquiry-form' ? 'contact_page_form' :
       'website_form')
    );

    // 6. Structured CRM & Webhook Payload
    const rawPayload = {
      // Primary CRM Keys (Google Apps Script Leads Sheet — 21 columns)
      leadId: generatedLeadId,
      createdAt: data.createdAt || new Date().toISOString(),
      sessionId: (firstTouch && firstTouch.sessionId) || data.sessionId || generatedLeadId,
      name: data.name || '',
      phone: cleanPhone,
      email: data.email || '',
      city: data.city || '',
      state: data.state || (typeof document !== 'undefined' && document.body ? (document.body.getAttribute('data-city-state') || '') : ''),
      qualification: data.qualification || '',
      currentStatus: data.currentStatus || '',
      careerGoal: data.careerGoal || '',
      interest: academyName || data.interest || '',
      budget: data.budget || '',
      preferredMode: preferredMode,
      preferredLearningMode: preferredMode,
      recommendedCourse: courseName,
      leadScore: typeof data.leadScore === 'number' ? data.leadScore : 50,
      status: 'NEW',
      qualificationStatus: 'NEW',
      conversationSummary: data.conversationSummary || '',
      leadSource: resolvedLeadSource,
      notes: finalNotes,

      // Webhook & Legacy Compatibility Keys
      mobile: cleanPhone,
      course: courseName,
      course_id: courseId,
      courseTitle: courseName,
      academy: academyName,
      academy_id: academyId,
      learning_mode: preferredMode,
      campus: (typeof data.campus === 'string' ? data.campus : ''),
      formType: standardFormType,
      lead_type: legacyLeadType,
      message: finalNotes,
      website: honeypotValue,

      // Minor Safeguard Compliance
      guardianConsentRequired: guardianConsentRequired,
      minorSafeguard: guardianConsentRequired,

      // Multi-touch Attribution
      pageUrl: window.location.href,
      referrer: resolvedReferrer,
      sourcePage: data.sourcePage || window.location.pathname,
      sourceComponent: resolvedMethod,
      submissionMethod: resolvedMethod,

      utmSource: resolvedUtmSource,
      utmMedium: resolvedUtmMedium,
      utmCampaign: resolvedUtmCampaign,
      utmContent: resolvedUtmContent,
      utmTerm: resolvedUtmTerm,

      firstTouchSource: (firstTouch && firstTouch.source) || resolvedUtmSource,
      firstTouchMedium: (firstTouch && firstTouch.medium) || resolvedUtmMedium,
      firstTouchCampaign: (firstTouch && firstTouch.campaign) || resolvedUtmCampaign,
      firstTouchReferrer: (firstTouch && firstTouch.referrer) || '',
      firstLandingPage: (firstTouch && firstTouch.landingPage) || window.location.href,
      aiPlatform: detectedAi,

      // Device & Environment Diagnostics (No PII)
      browser: detectBrowser(),
      device: detectDevice(),
      os: detectOS(),
      screenResolution: detectScreenResolution(),
      timezone: detectTimezone(),
    };

    // Sanitize user-controlled fields against Google Sheets formula injection
    const payload = {};
    for (const key of Object.keys(rawPayload)) {
      payload[key] = sanitizeSheetFormula(rawPayload[key]);
    }

    const res = await fetch(NS_SCRIPT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    let isSuccess = false;
    let responseMsg = '';

    try {
      const json = await res.json();
      if (json && (json.success === true || json.result === 'success' || json.status === 'success' || json.action === 'created' || json.action === 'updated')) {
        isSuccess = true;
        if (json.message) responseMsg = json.message;
      } else if (json && json.success === false) {
        isSuccess = false;
        responseMsg = json.error || json.message || 'Submission was not accepted by admissions backend.';
      } else if (res.ok && json) {
        isSuccess = true;
      }
    } catch (e) {
      // Non-JSON response from Google Apps Script 302 redirect
      isSuccess = res.ok;
    }

    if (!isSuccess) {
      throw new Error(responseMsg || 'Submission failed');
    }

    // Success verified: clear idempotency key
    delete form.dataset.currentLeadId;

    // 1. Reset form (managed modal forms reset on reopen)
    if (!isManagedModalForm) {
      form.reset();
      submitBtn.innerHTML = originalHtml;
      submitBtn.disabled = false;
      delete form.dataset.submitting;
    } else {
      delete form.dataset.isFetching;
    }

    // 2. Show success notification
    if (formId === 'demo-booking-form' || formName === 'free_demo' || standardFormType === 'demo_booking') {
      showToastNotification({
        title: '🎉 Demo Request Received!',
        message: 'Your 2-Day Free Demo request has been received.\r\n\r\nOur admissions team will contact you to confirm course eligibility, batch availability and the demo schedule.',
        type: 'success'
      });
    } else if (formId === 'counselling-booking-form' || formName === 'career_counselling' || formId === 'counselling-form' || standardFormType === 'career_counselling') {
      showToastNotification({
        title: '🎉 Counselling Request Received!',
        message: 'Thank you! Your counselling request has been received.\r\n\r\nOur admissions team will contact you to understand your goals and help you choose an appropriate learning pathway.',
        type: 'success'
      });
    } else if (formId === 'course-enrollment-form' || formName === 'course_enrollment' || standardFormType === 'admission_enquiry') {
      showToastNotification({
        title: '✅ Enquiry Submitted Successfully!',
        message: 'Thank you for your admission enquiry.\r\n\r\nOur course counsellor will call you shortly.',
        type: 'success'
      });
    } else {
      showToastNotification({
        title: '✅ Consultation Booked Successfully!',
        message: 'Thank you for contacting Nova Skills.\r\n\r\nOur career counsellor will call you during working hours (Mon–Sat, 9 AM–7 PM IST).\r\nPlease keep your phone available.',
        type: 'success'
      });
    }

    // 3. Fire GA4 Recommended Event: generate_lead (Confirmed backend success only, zero PII)
    const nonLeadFormIds = ['comment-form', 'article-newsletter-form', 'sidebar-newsletter-form', 'article-sub-form'];

    if (!nonLeadFormIds.includes(formId)) {
      const resolvedFormName = formName ||
        (formId === 'counselling-booking-form' ? 'career_counselling' :
         formId === 'counselling-form' ? 'counselling_form' :
         formId === 'popup-form' ? 'consultation_popup' :
         formId === 'course-enrollment-form' ? 'course_enrollment' :
         formId === 'demo-booking-form' ? 'free_demo' :
         formId === 'contact-enquiry-form' ? 'contact_enquiry' :
         (formId || 'counselling_form'));

      const cleanCourseName = (courseName || 'General').toString().trim() || 'General';

      const landingPagePath = (firstTouch && firstTouch.landingPage)
        ? (function() {
            try { return new URL(firstTouch.landingPage).pathname; } catch (e) { return window.location.pathname; }
          })()
        : window.location.pathname;

      NovaAnalytics.trackLeadGenerated({
        form_id: formId,
        form_type: standardFormType,
        form_name: resolvedFormName,
        course_id: courseId || '',
        academy_id: academyId || '',
        course_name: cleanCourseName,
        city_slug: data.citySlug || (typeof document !== 'undefined' && document.body ? (document.body.getAttribute('data-city-slug') || '') : ''),
        state: data.state || (typeof document !== 'undefined' && document.body ? (document.body.getAttribute('data-city-state') || '') : ''),
        source_page: data.sourcePage || window.location.pathname,
        source_component: resolvedMethod,
        submission_method: resolvedMethod,
        learning_mode: preferredMode,
        traffic_source: resolvedUtmSource || 'direct',
        traffic_medium: resolvedUtmMedium || 'none',
        traffic_campaign: resolvedUtmCampaign || 'none',
        ai_platform: detectedAi || 'none',
        landing_page: landingPagePath
      });
    }

    // 4. Trigger callback
    if (onSuccessCallback) {
      onSuccessCallback();
    }

    return true;

  } catch (err) {
    // Redact potential PII from error logs
    console.error('[Nova CRM] Lead submission error:', err && err.message ? err.message.replace(/([0-9]{10}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '[REDACTED]') : 'CRM_SUBMISSION_ERROR');

    if (!isManagedModalForm) {
      submitBtn.innerHTML = originalHtml;
      submitBtn.disabled = false;
      delete form.dataset.submitting;

      const errorMsg = err.message && err.message !== 'Submission failed'
        ? err.message
        : 'Unable to connect to admissions CRM. Please verify your connection and try again.';

      showToastNotification({
        title: err.message && err.message.includes('Spam') ? 'Spam Detected' : 'Submission Failed',
        message: errorMsg,
        type: 'error'
      });
    } else {
      delete form.dataset.isFetching;
    }

    return false;
  }
}

window.submitNovaForm = submitNovaForm;
window.showToastNotification = showToastNotification;

/* ─────────────────────────────────────────────
   Helper: detect current page for active nav
───────────────────────────────────────────── */
function getCurrentPage() {
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/index.html') return 'home';
  if (path.includes('/branches')) return 'locations';
  if (
    path.includes('/courses') ||
    path.includes('/academies') ||
    path.includes('/_rendered_courses') ||
    path.includes('course-detail') ||
    path.includes('academy-detail')
  ) return 'courses';
  if (path.includes('/assessment')) return 'assessment';
  if (path.includes('/placements')) return 'placements';
  if (path.includes('/blog') || path.includes('/success-stories') || path.includes('/about')) return 'about';
  if (path.includes('/contact')) return 'contact';
  if (path.includes('/privacy-policy')) return 'privacy-policy';
  if (path.includes('/refund-policy')) return 'refund-policy';
  if (path.includes('/terms-and-conditions')) return 'terms-and-conditions';
  if (path.includes('/thank-you')) return 'thank-you';
  if (path.includes('/lead-success')) return 'lead-success';
  return '';
}


/* ─────────────────────────────────────────────
   GLOBAL HEADER SECTION A: ANNOUNCEMENT BAR
───────────────────────────────────────────── */
function buildAnnouncementBarHTML() {
  // Phase 06: one static message (no rotation, no dots, no arrows). Copy must contain "Admissions Open" with no month or year
  // (validate-seo-implementation.js) and index.html's SSR snapshot is synced from this function by build_min_js.js.
  return `<!-- Announcement Bar (single static message) -->
  <div class="announcement-bar" id="announcement-bar" role="region" aria-label="Announcement">
    <div class="container announcement-container">

      <!-- Slides Stage (one slide) -->
      <div class="announcement-stage" id="announcement-stage">
        <div class="announcement-slide active" data-index="0" aria-hidden="false">
          <span class="announcement-text"><strong>Admissions Open</strong> <span class="announcement-sep" aria-hidden="true">•</span> <span class="announcement-detail">Live online across India · Campuses in Navi Mumbai, Lucknow &amp; Siddharth Nagar.</span></span>
          <a href="/assessment.html?start=1" class="announcement-cta">Find Your Course →</a>
        </div>
      </div>

      <!-- Close Button -->
      <button class="announcement-close" id="close-announcement" aria-label="Close announcement">✕</button>

    </div>
  </div>`;
}

/* ─────────────────────────────────────────────
   GLOBAL HEADER SECTION B: NAV LINKS (Desktop & Mobile Drawer)
───────────────────────────────────────────── */
function buildNavLinksHTML(page) {
  const activeClass = (p) => page === p ? 'nav-link active' : 'nav-link';
  const activeAria = (p) => page === p ? ' aria-current="page"' : '';

  return `
    <!-- 1. HOME -->
    <li><a href="/" class="${activeClass('home')}"${activeAria('home')}>Home</a></li>

    <!-- 2. COURSES (MEGA MENU) -->
    <li class="dropdown mega-dropdown">
      <a href="/courses.html" class="${activeClass('courses')} dropdown-toggle"${activeAria('courses')} aria-haspopup="true" aria-expanded="false">Courses <span class="chevron">⌄</span></a>
      <div class="dropdown-menu mega-menu">
        <div class="mega-menu-grid">
          <div class="mega-col">
            <a href="/academies/digital-marketing/" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-digital-marketing" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><path d="m14 8 3-3 3 3"/></svg></span>
              <div>
                <div class="mega-title">Digital Marketing</div>
                <div class="mega-sub">SEO, Google Ads, Meta Ads</div>
              </div>
            </a>
            <a href="/academies/ai/" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-ai" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg></span>
              <div>
                <div class="mega-title">AI &amp; Automation</div>
                <div class="mega-sub">Prompt Engg, ChatGPT, Workflows</div>
              </div>
            </a>
            <a href="/academies/design/" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-design" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 19 7 14l9-9 4 4-9 9H7"/><path d="m5 21 2-2M14.5 6.5 17.5 9.5"/></svg></span>
              <div>
                <div class="mega-title">Graphic Design</div>
                <div class="mega-sub">Photoshop, Figma, Illustrator</div>
              </div>
            </a>
            <a href="/academies/video-motion/" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-video" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg></span>
              <div>
                <div class="mega-title">Motion Graphics &amp; Video</div>
                <div class="mega-sub">Premiere Pro, After Effects</div>
              </div>
            </a>
          </div>
          <div class="mega-col">
            <a href="/academies/programming/" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-programming" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></svg></span>
              <div>
                <div class="mega-title">Web Development</div>
                <div class="mega-sub">HTML, CSS, React, Full-Stack</div>
              </div>
            </a>
            <a href="/course-detail.html?id=python-developer" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-programming" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></svg></span>
              <div>
                <div class="mega-title">Python Programming</div>
                <div class="mega-sub">Data Structures, Backend APIs</div>
              </div>
            </a>
            <a href="/course-detail.html?id=biz-productivity" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-office" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11M15 9v11"/></svg></span>
              <div>
                <div class="mega-title">Data Analytics &amp; MIS</div>
                <div class="mega-sub">Excel, Power BI, Dashboards</div>
              </div>
            </a>
            <a href="/academies/no-code-web/" class="mega-item">
              <span class="mega-icon"><svg class="academy-svg academy-svg-nocode" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13h4M8 16h8"/></svg></span>
              <div>
                <div class="mega-title">No-Code E-Commerce</div>
                <div class="mega-sub">WordPress, Shopify Store</div>
              </div>
            </a>
          </div>
        </div>

        <div class="mega-menu-footer">
          <a href="/courses.html" class="mega-footer-link">View All <span class="canonical-courses-count">109+</span> Courses →</a>
        </div>
      </div>
    </li>

    <!-- 2b. LEARNING LOCATIONS -->
    <li><a href="/branches/" class="${activeClass('locations')}"${activeAria('locations')}>Online Learning by City</a></li>

    <!-- 3. ✨ AI CAREER ADVISOR -->
    <li>
      <a href="/assessment.html" class="nav-link nav-advisor-pill ${page === 'assessment' ? 'active' : ''}"${activeAria('assessment')} id="nav-link-advisor">
        Career Advisor
      </a>
    </li>

    <!-- 4. PLACEMENTS -->
    <li><a href="/placements.html" class="${activeClass('placements')}"${activeAria('placements')}>Placements</a></li>

    <!-- 5. ABOUT DROPDOWN (MANDATORY ORDER) -->
    <li class="dropdown">
      <a href="/#why-nova" class="${activeClass('about')} dropdown-toggle"${activeAria('about')} aria-haspopup="true" aria-expanded="false">About <span class="chevron">⌄</span></a>
      <ul class="dropdown-menu">
        <li><a href="/#why-nova">Why Nova Skills</a></li>
        <li><a href="/#why-nova">Our Story</a></li>
        <li><a href="/#mentors">Mentors</a></li>
        <li><a href="/#certifications">Certifications</a></li>
        <li><a href="/blog.html">Blog</a></li>
        <li><a href="/contact/">Contact Us</a></li>
        <li class="dropdown-divider"></li>
        <li><a href="/#why-nova">About Nova Skills</a></li>
      </ul>
    </li>

    <!-- 6. CONTACT -->
    <li><a href="/contact/" class="${activeClass('contact')}"${activeAria('contact')}>Contact</a></li>

    <!-- 7. MOBILE DRAWER ACTIONS (Visible on mobile navigation drawer) -->
    <li class="mobile-drawer-action-group">
      <a href="https://wa.me/919695904440?text=Hi%20Nova%20Skills%2C%20I%20am%20interested%20in%20your%20courses.%20Please%20help%20me%20with%20course%20details%2C%20fees%20and%20upcoming%20batch%20information." target="_blank" rel="noopener noreferrer" class="mobile-drawer-action-btn mobile-drawer-whatsapp" id="mobile-drawer-whatsapp-btn" data-source-component="mobile_drawer_whatsapp">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="vertical-align: middle; margin-right: 8px;"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>Chat on WhatsApp
      </a>
      <a href="tel:+919695904440" class="mobile-drawer-action-btn mobile-drawer-call" id="mobile-drawer-phone-btn" data-source-component="mobile_drawer_phone">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 8px;"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>Call Admissions (+91 9695904440)
      </a>
      <a href="/login.html" onclick="handleNavAuthClick(event);" class="mobile-drawer-action-btn mobile-drawer-login" id="mobile-drawer-auth-btn">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 8px;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>Login / Sign Up
      </a>
    </li>
  `;
}

/* ─────────────────────────────────────────────
   GLOBAL HEADER SHELL (Single Source of Truth)
───────────────────────────────────────────── */
function buildHeaderHTML(page) {
  return `
  ${buildAnnouncementBarHTML()}

  <!-- Sticky Navigation -->
  <header class="header" id="main-header">
    <nav class="navbar container" aria-label="Main navigation">
      <a href="/" class="nav-logo" aria-label="Nova Skills Home">
        <img src="/branding%20content/Horizontal%20Logo.svg" alt="Nova Skills" class="logo-light" width="200" height="60" />
        <img src="/branding%20content/White%20Logo.svg" alt="Nova Skills" class="logo-dark" width="200" height="60" />
      </a>

      <ul class="nav-links" id="nav-links">
        ${buildNavLinksHTML(page)}
      </ul>

      <div class="nav-actions">
        <a href="tel:+919695904440" class="nav-phone" id="nav-phone-btn" data-source-component="header_helpline" title="Call Admissions Helpline" aria-label="Call Admissions Helpline +91 9695904440">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg><span class="nav-phone-text">+91 9695904440</span>
        </a>
        <button type="button" class="nav-counsel-btn" id="nav-counsel-btn" data-source-component="header_counsel" onclick="if(typeof openCounsellingModal==='function'){openCounsellingModal({sourceCta:'header_counsel'});}">Talk to a Counsellor</button>
        <a href="/login.html" onclick="handleNavAuthClick(event);" class="nav-auth-btn" id="nav-auth-btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle; margin-right: 6px;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>Login / Sign Up
        </a>
      </div>

      <button class="hamburger" id="hamburger" aria-label="Open menu" aria-expanded="false" aria-controls="nav-links">
        <span></span><span></span><span></span>
      </button>
    </nav>
  </header>`;
}

/* ─────────────────────────────────────────────
   FOOTER HTML
───────────────────────────────────────────── */
function buildFooterHTML() {
  return `
  <footer class="footer" id="footer">
    <div class="footer-main">
      <div class="container">
        <div class="footer-grid">

          <!-- Brand Column -->
          <div class="footer-col">
            <img src="/branding%20content/White%20Logo.svg" alt="Nova Skills" class="footer-logo" width="180" height="52" />
            <p class="footer-desc">A practical skills institute with <span class="canonical-academies-count">12</span> academies and <span class="canonical-courses-count">109+</span> courses. Live online across India, classroom training at our campuses in ' + NS_CLASSROOM_CITIES + ', real projects and placement assistance on eligible courses.</p>
            <div class="footer-tagline">
              <span>LEARN</span><span class="dot">•</span>
              <span>GROW</span><span class="dot">•</span>
              <span>ACHIEVE</span>
            </div>
            <div class="footer-social">
              <a href="https://www.facebook.com/NovaSkillsOfficial/" class="social-link" aria-label="Facebook" title="Facebook" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
              </a>
              <a href="https://www.instagram.com/NovaSkillsOfficial/" class="social-link" aria-label="Instagram" title="Instagram" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
              </a>
              <a href="https://www.linkedin.com/company/novaskillsofficial" class="social-link" aria-label="LinkedIn" title="LinkedIn" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
              </a>
              <a href="https://www.youtube.com/@novaskillsofficial" class="social-link" aria-label="YouTube" title="YouTube" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M23.495 6.205a3.007 3.007 0 0 0-2.088-2.088c-1.87-.501-9.396-.501-9.396-.501s-7.507-.01-9.396.501A3.007 3.007 0 0 0 .527 6.205a31.247 31.247 0 0 0-.522 5.805 31.247 31.247 0 0 0 .522 5.783 3.007 3.007 0 0 0 2.088 2.088c1.868.502 9.396.502 9.396.502s7.506 0 9.396-.502a3.007 3.007 0 0 0 2.088-2.088 31.247 31.247 0 0 0 .5-5.783 31.247 31.247 0 0 0-.5-5.805zM9.609 15.601V8.408l6.264 3.602z"/></svg>
              </a>
              <a href="https://in.pinterest.com/novaskillsofficial/" class="social-link" aria-label="Pinterest" title="Pinterest" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026l.032-.026z"/></svg>
              </a>
              <a href="https://www.tumblr.com/blog/novaskillsofficial" class="social-link" aria-label="Tumblr" title="Tumblr" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M14.563 24c-5.093 0-7.031-3.756-7.031-6.411V11.5H5.151V8.204s2.836-.612 3.65-3.66C9.172 3.238 9.28 0 9.28 0h3.811v7.656h4.156V11.5h-4.156v5.86c0 1.488.756 2.356 2.195 2.356 1.033 0 2.215-.472 2.215-.472L18.5 22.812s-1.844 1.188-3.937 1.188z"/></svg>
              </a>
              <a href="https://x.com/NovaSkillsPro" class="social-link" aria-label="X (Twitter)" title="X (Twitter)" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
              </a>
              <a href="https://share.google/ltSK5FfbuJ7U0kegw" class="social-link" aria-label="Google Business Profile" title="Google Business Profile" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>
              </a>
              <a href="https://wa.me/919695904440" class="social-link" id="footer-whatsapp-link" aria-label="WhatsApp" title="WhatsApp" target="_blank" rel="noopener noreferrer">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
              </a>
            </div>
          </div>

          <!-- Links Group (Side by side on Mobile) -->
          <div class="footer-links-group">
            <!-- Academies Column -->
            <div class="footer-col">
              <h3 class="footer-heading">Our Academies</h3>
              <ul class="footer-links">
                <li><a href="/academies/digital-marketing/">📊 Digital Marketing</a></li>
                <li><a href="/academies/ai/">🤖 AI Academy</a></li>
                <li><a href="/academies/design/">🎨 Design Academy</a></li>
                <li><a href="/academies/video-motion/">🎬 Video & Motion</a></li>
                <li><a href="/academies/programming/">💻 Programming</a></li>
                <li><a href="/academies/no-code-web/">🌐 No-Code Web</a></li>
                <li><a href="/academies/3d/">🏗️ 3D Academy</a></li>
                <li><a href="/academies/kids-tech/">👨‍💻 Kids Tech</a></li>
                <li><a href="/academies/" style="color: #38bdf8; font-weight: 600;">View All Academies →</a></li>
              </ul>
            </div>

            <!-- Quick Links Column -->
            <div class="footer-col">
              <h3 class="footer-heading">Quick Links</h3>
              <ul class="footer-links">
                <li><a href="/">Home</a></li>
                <li><a href="/courses.html">All Courses</a></li>
                <li><a href="/branches/">Online Learning by City</a></li>
                <li><a href="#demo" onclick="if(typeof openDemoModal==='function'){openDemoModal({sourceCta:'footer_quick_link'});} return false;">Book a Free Demo</a></li>
                <li><a href="/blog.html">Blog</a></li>
                <li><a href="/#placements">Placements</a></li>
                <li><a href="/#mentors">Our Mentors</a></li>
                <li><a href="/#testimonials">Success Stories</a></li>
                <li><a href="/#faq">FAQ</a></li>
                <li><a href="/contact/">Contact Us</a></li>
              </ul>
            </div>
          </div>

          <!-- Contact Column -->
          <div class="footer-col">
            <h3 class="footer-heading">Contact Us</h3>
            <div class="footer-contact">
              <div class="contact-item">
                <span class="contact-icon">💬</span>
                <div>
                  <div class="contact-label">WhatsApp Admissions</div>
                  <a href="https://wa.me/919695904440?text=Hi%20Nova%20Skills%2C%20I%20am%20interested%20in%20your%20courses.%20Please%20help%20me%20with%20course%20details%2C%20fees%20and%20upcoming%20batch%20information." id="footer-whatsapp-link" target="_blank" rel="noopener noreferrer" data-source-component="footer_whatsapp">Chat on WhatsApp</a>
                </div>
              </div>
              <div class="contact-item">
                <span class="contact-icon">📞</span>
                <div>
                  <div class="contact-label">Admissions Helpline</div>
                  <a href="tel:+919695904440" id="footer-phone-link" data-source-component="footer_phone">+91 9695904440</a>
                </div>
              </div>
              <div class="contact-item">
                <span class="contact-icon">📧</span>
                <div>
                  <div class="contact-label">Email</div>
                  <a href="mailto:hello@novaskills.in">hello@novaskills.in</a><br />
                  <a href="mailto:novaskills.official@gmail.com">novaskills.official@gmail.com</a>
                </div>
              </div>
              <div class="contact-item">
                <span class="contact-icon">📍</span>
                <div>
                  <div class="contact-label">Our Campuses</div>
                  <address style="font-style: normal; margin: 0 0 6px 0;">${nsFooterCampusListHtml()}</address>
                  <a href="https://local.google.com/place?placeid=ChIJzQKXiU4plzkRzeRlGyZsHnk&utm_medium=noren&utm_source=gbp&utm_campaign=2026" target="_blank" rel="noopener noreferrer" style="color: #0599a8; font-weight: 600; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; text-decoration: none;">
                    📍 Siddharth Nagar campus on Google Maps ↗
                  </a>
                  <br />
                  <a href="https://business.google.com/n/10301531132366008431/profile?fid=8727532038814819533" target="_blank" rel="noopener noreferrer" style="color: #38bdf8; font-weight: 600; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; text-decoration: none;">
                    🏢 Google Business Profile ↗
                  </a>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>

    <!-- Footer Bottom Bar -->
    <div class="footer-bottom">
      <div class="container">
        <div class="footer-bottom-grid">
          <p>© <span class="year-auto"></span> Nova Skills. All rights reserved.</p>
          <div class="footer-legal">
            <a href="/privacy-policy/">Privacy Policy</a>
            <a href="/privacy-policy/#section-4" data-ns-consent="open">Privacy choices</a>
            <a href="/terms-and-conditions/">Terms & Conditions</a>
            <a href="/refund-policy/">Refund &amp; Cancellation Policy</a>
            <a href="/verify">Verify Certificate</a>
            <a href="/msme-registration/">MSME Registered Enterprise &bull; View Udyam Registration &rarr;</a>
          </div>
          <p class="footer-made">Made with ❤️ in India</p>
        </div>
      </div>
    </div>
  </footer>`;
}

/* ─────────────────────────────────────────────
   WHATSAPP FLOAT BUTTON
───────────────────────────────────────────── */
function buildWhatsAppHTML() {
  return `
  <div class="whatsapp-float-region" role="complementary" aria-label="WhatsApp chat">
  <a href="https://wa.me/919695904440?text=Hi%20Nova%20Skills%2C%20I%20am%20interested%20in%20your%20courses.%20Please%20help%20me%20with%20course%20details%2C%20fees%20and%20upcoming%20batch%20information."
     class="whatsapp-float" id="whatsapp-btn" aria-label="Chat on WhatsApp"
     target="_blank" rel="noopener noreferrer" data-source-component="floating_whatsapp_btn">
    <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
    <span class="whatsapp-pulse" aria-hidden="true"></span>
  </a></div>`;
}

/* ─────────────────────────────────────────────
   CONSULTATION POPUP HTML
───────────────────────────────────────────── */
function buildPopupHTML() {
  return `
  <!-- Consultation Popup Overlay -->
  <div class="popup-overlay" id="popup-overlay" role="dialog" aria-modal="true" aria-labelledby="popup-title" hidden>
    <div class="popup-card" id="popup-card">

      <!-- Close Button -->
      <button class="popup-close" id="popup-close" aria-label="Close popup">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
      </button>

      <!-- LEFT PANEL -->
      <div class="popup-left">
        <div class="popup-logo">
          <img src="/branding%20content/White%20Logo.svg" alt="Nova Skills" width="160" height="48" />
        </div>
        <div class="popup-left-content">
          <div class="popup-badge">🎓 Free Session Worth ₹2,999</div>
          <h2 class="popup-left-title">Start Your Career Transformation Today</h2>
          <p class="popup-left-subtitle">Get a free 1-on-1 consultation with our expert career counsellors and find the right course for you.</p>
          <ul class="popup-benefits">
            <li>✅ Expert career guidance personalised for you</li>
            <li>✅ Course recommendation based on your goals</li>
            <li>✅ Placement strategy & salary insights</li>
            <li>✅ Scholarship & EMI options explained</li>
          </ul>
        </div>
        <div class="popup-testimonial">
          <div class="popup-stars">★★★★★</div>
          <p class="popup-quote">"The free counselling session changed my career direction completely. Best decision I ever made."</p>
          <div class="popup-quotee">
            <div class="popup-quotee-avatar">AK</div>
            <div>
              <div class="popup-quotee-name">Ananya Krishnan</div>
              <div class="popup-quotee-role">Digital Marketing Graduate</div>
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT PANEL -->
      <div class="popup-right">
        <div class="popup-right-header">
          <h3 id="popup-title">Book Your Free Consultation</h3>
          <p>Fill in your details and our counsellor will call you during working hours (Mon–Sat, 9 AM–7 PM IST).</p>
        </div>

        <form class="popup-form" id="popup-form" novalidate>

          <div class="popup-form-group">
            <label for="popup-name">Full Name *</label>
            <div class="popup-input-wrap">
              <span class="popup-input-icon">👤</span>
              <input type="text" id="popup-name" name="name" placeholder="Enter your full name" required autocomplete="name" />
            </div>
            <span class="popup-field-error" id="popup-name-error"></span>
          </div>

          <div class="popup-form-group">
            <label for="popup-phone">Mobile Number *</label>
            <div class="popup-input-wrap">
              <span class="popup-input-icon">📱</span>
              <input type="tel" id="popup-phone" name="phone" placeholder="+91 XXXXX XXXXX" required autocomplete="tel" inputmode="numeric" maxlength="15" />
            </div>
            <span class="popup-field-error" id="popup-phone-error"></span>
          </div>

          <div class="popup-form-group">
            <label for="popup-email">Email Address</label>
            <div class="popup-input-wrap">
              <span class="popup-input-icon">📧</span>
              <input type="email" id="popup-email" name="email" placeholder="your@email.com" autocomplete="email" />
            </div>
          </div>

          <div class="popup-form-group">
            <label for="popup-interest">Interested In</label>
            <div class="popup-input-wrap">
              <span class="popup-input-icon">🎯</span>
              <select id="popup-interest" name="interest">
                <option value="">Select a course / academy</option>
                <option value="digital-marketing">Digital Marketing Academy</option>
                <option value="ai">AI Academy</option>
                <option value="design">Design Academy</option>
                <option value="video">Video & Motion Academy</option>
                <option value="programming">Programming Academy</option>
                <option value="nocode">No-Code Web Academy</option>
                <option value="3d">3D Academy</option>
                <option value="creator">Creator Academy</option>
                <option value="kids">Kids Tech Academy</option>
                <option value="communication">Communication Academy</option>
                <option value="office">Office Productivity Academy</option>
                <option value="career">Career & Freelancing Academy</option>
                <option value="other">Not sure yet</option>
              </select>
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-popup-submit" id="popup-submit">
            Book My Free Consultation →
          </button>

          <p class="popup-footer-note">
            🔒 100% Secure &nbsp;•&nbsp; No Spam &nbsp;•&nbsp; Expert Career Guidance
          </p>
        </form>

        <!-- Success State (hidden by default) -->
        <div class="popup-success" id="popup-success" hidden>
          <div class="popup-success-icon">🎉</div>
          <h3>You're All Set!</h3>
          <p>Our counsellor will call you at the number provided within <strong>2 hours</strong>. Keep your phone handy!</p>
          <p class="popup-success-sub">Meanwhile, explore our courses →</p>
          <a href="/courses.html" class="btn btn-primary" style="margin-top: 16px;">Explore Courses</a>
        </div>
      </div>

    </div>
  </div>`;
}

/* ─────────────────────────────────────────────
   SCROLL PROGRESS BAR
───────────────────────────────────────────── */
function buildScrollProgressHTML() {
  return `<div class="scroll-progress" id="scroll-progress-bar" aria-hidden="true"></div>`;
}

/* ─────────────────────────────────────────────
   INJECT ALL COMPONENTS INTO THE PAGE
───────────────────────────────────────────── */
function injectComponents() {
  const page = getCurrentPage();

  // Header slot
  const headerSlot = document.getElementById('ns-header');
  if (headerSlot && !headerSlot.querySelector('.header')) headerSlot.outerHTML = buildHeaderHTML(page);

  // Footer slot
  const footerSlot = document.getElementById('ns-footer');
  if (footerSlot) footerSlot.outerHTML = buildFooterHTML();

  // WhatsApp float (avoid duplicate injection if already statically in DOM)
  if (!document.getElementById('whatsapp-btn')) {
    document.body.insertAdjacentHTML('beforeend', buildWhatsAppHTML());
  }

  // Consultation popup (avoid duplicate injection if already statically in DOM)
  if (!document.getElementById('popup-overlay')) {
    document.body.insertAdjacentHTML('beforeend', buildPopupHTML());
  }

  // Scroll progress bar (avoid duplicate injection if already in DOM)
  if (!document.getElementById('scroll-progress-bar') && !document.querySelector('.scroll-progress')) {
    document.body.insertAdjacentHTML('afterbegin', buildScrollProgressHTML());
  }

  // Inject the Nova Skills Career Counsellor launcher (Phase 05F). The launcher itself is tiny; it loads the
  // counsellor bundle only when the student clicks it, so nothing auto-opens and no model is downloaded.
  const onAdvisorPage = (document.body && document.body.classList && document.body.classList.contains('ca-in-advisor')) || /\/assessment\.html$/.test((window.location && window.location.pathname) || '');
  if (!document.getElementById('ns-counsellor-launcher-script') && !onAdvisorPage) {
    const loadCounsellorLauncher = () => {
      if (document.getElementById('ns-counsellor-launcher-script')) return;
      const aiScript = document.createElement('script');
      aiScript.id = 'ns-counsellor-launcher-script';
      aiScript.src = '/js/ai-counsellor-launcher.min.js?v=3e99d45b52';
      aiScript.defer = true;
      document.body.appendChild(aiScript);
      window.removeEventListener('scroll', loadCounsellorLauncher);
      window.removeEventListener('mousemove', loadCounsellorLauncher);
      window.removeEventListener('touchstart', loadCounsellorLauncher);
    };

    if ('requestIdleCallback' in window) {
      requestIdleCallback(() => setTimeout(loadCounsellorLauncher, 2500));
    } else {
      setTimeout(loadCounsellorLauncher, 2500);
    }
    window.addEventListener('scroll', loadCounsellorLauncher, { passive: true, once: true });
    window.addEventListener('mousemove', loadCounsellorLauncher, { passive: true, once: true });
    window.addEventListener('touchstart', loadCounsellorLauncher, { passive: true, once: true });
  }
}

/* ─────────────────────────────────────────────
   INIT ALL SHARED BEHAVIOURS
───────────────────────────────────────────── */
function initShared() {
  initScrollProgress();
  initNavBehaviour();
  initAnnouncementBar();
  initConsultationPopup();
    const hpForm = document.getElementById('counselling-form');
    if (hpForm) NovaAnalytics.attachFormStartListener(hpForm, 'career_counselling');
    const contactForm = document.getElementById('contact-enquiry-form');
    if (contactForm) NovaAnalytics.attachFormStartListener(contactForm, 'contact_enquiry');
  initYearAuto();
  initWhatsAppDelay();
  initGA4ClickTracking();
  if (typeof window !== 'undefined' && window.NovaSkillsData && typeof window.NovaSkillsData.hydrateDOM === 'function') {
    window.NovaSkillsData.hydrateDOM();
  }
}

/* ── Scroll progress ── */
function initScrollProgress() {
  const bar = document.getElementById('scroll-progress-bar') || document.querySelector('.scroll-progress');
  if (!bar || bar.dataset.scrollBound) return;
  bar.dataset.scrollBound = 'true';

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        const st = window.scrollY || window.pageYOffset;
        const dh = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.width = dh > 0 ? `${(st / dh) * 100}%` : '0%';
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });
}

/* ── Navigation ── */
function initNavBehaviour() {
  const header = document.getElementById('main-header');
  const hamburger = document.getElementById('hamburger');
  const navLinks = document.getElementById('nav-links');
  if (!header || !hamburger || !navLinks) return;

  // Create or retrieve nav backdrop overlay
  let navOverlay = document.getElementById('nav-overlay');
  if (!navOverlay) {
    navOverlay = document.createElement('div');
    navOverlay.id = 'nav-overlay';
    navOverlay.className = 'nav-overlay';
    document.body.appendChild(navOverlay);
  }

  // Sticky scroll (throttled with rAF)
  if (!header.dataset.scrollBound) {
    header.dataset.scrollBound = 'true';
    let navTicking = false;
    const updateScrolled = () => {
      header.classList.toggle('scrolled', (window.scrollY || window.pageYOffset) > 40);
      navTicking = false;
    };
    window.addEventListener('scroll', () => {
      if (!navTicking) {
        window.requestAnimationFrame(updateScrolled);
        navTicking = true;
      }
    }, { passive: true });
    updateScrolled();
  }

  function openMenu() {
    hamburger.classList.add('open');
    hamburger.setAttribute('aria-expanded', 'true');
    navLinks.classList.add('open');
    navOverlay.classList.add('visible');
    document.body.style.overflow = 'hidden';
    const firstFocusable = navLinks.querySelector('a, button');
    if (firstFocusable) {
      setTimeout(() => firstFocusable.focus(), 80);
    }
  }

  function closeMenu() {
    hamburger.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
    navLinks.classList.remove('open');
    navOverlay.classList.remove('visible');
    document.body.style.overflow = '';
    navLinks.querySelectorAll('.dropdown.open').forEach(d => {
      d.classList.remove('open');
      const t = d.querySelector('.dropdown-toggle');
      if (t) t.setAttribute('aria-expanded', 'false');
    });
    if (document.activeElement && navLinks.contains(document.activeElement)) {
      hamburger.focus();
    }
  }

  if (hamburger.dataset.navBound === 'true') return;
  hamburger.dataset.navBound = 'true';

  // Hamburger toggle click
  hamburger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (navLinks.classList.contains('open')) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  // Close menu on backdrop overlay click
  if (!navOverlay.dataset.navBound) {
    navOverlay.dataset.navBound = 'true';
    navOverlay.addEventListener('click', closeMenu);
  }

  // Close menu on link click (except dropdown toggle on mobile)
  navLinks.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      if (!link.classList.contains('dropdown-toggle')) {
        closeMenu();
      }
    });
  });

  // Mobile dropdown toggles
  navLinks.querySelectorAll('.dropdown-toggle').forEach(toggle => {
    if (toggle.dataset.dropdownBound === 'true') return;
    toggle.dataset.dropdownBound = 'true';
    toggle.addEventListener('click', (e) => {
      if (window.innerWidth <= 1024) {
        e.preventDefault();
        const dropdown = toggle.closest('.dropdown');
        const isOpen = dropdown.classList.toggle('open');
        toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      }
    });
  });

  // ESC closes mobile menu or open desktop dropdown
  if (!document.documentElement.dataset.navEscBound) {
    document.documentElement.dataset.navEscBound = 'true';
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (navLinks.classList.contains('open')) {
          closeMenu();
        } else if (document.activeElement && navLinks.contains(document.activeElement)) {
          document.activeElement.blur();
        }
      }
    });
  }
}

/* ── Premium Smart Announcement Bar Rotator ── */
function initAnnouncementBar() {
  const bar = document.getElementById('announcement-bar');
  const closeBtn = document.getElementById('close-announcement');
  const stage = document.getElementById('announcement-stage');
  const prevBtn = document.getElementById('announcement-prev');
  const nextBtn = document.getElementById('announcement-next');
  const dotsContainer = document.getElementById('announcement-dots');

  if (!bar) return;

  let announcementClosed = false;
  try { announcementClosed = localStorage.getItem('ns_announcement_closed') === 'true'; } catch (e) { /* storage blocked: show the bar */ }
  if (announcementClosed) {
    bar.style.display = 'none';
    const headerWrapper = document.getElementById('ns-header');
    if (headerWrapper) headerWrapper.style.minHeight = 'auto';
    return;
  }

  if (bar.dataset.annBound === 'true') return;
  bar.dataset.annBound = 'true';

  const slides = bar.querySelectorAll('.announcement-slide');
  const dots = dotsContainer ? dotsContainer.querySelectorAll('.dot') : [];
  const totalSlides = slides.length;
  if (totalSlides === 0) return;
  const singleSlide = totalSlides < 2;
  if (singleSlide) { [prevBtn, nextBtn, dotsContainer].forEach(el => { if (el) el.hidden = true; }); }

  const prefersReducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Restore session index if available
  let currentIndex = 0;
  try { currentIndex = parseInt(sessionStorage.getItem('ns_announcement_index') || '0', 10); } catch (e) { /* storage blocked: start at the first slide */ }
  if (isNaN(currentIndex) || currentIndex >= totalSlides) currentIndex = 0;

  let timer = null;
  const ROTATE_INTERVAL = 6000; // 6 seconds

  function showSlide(index) {
    if (singleSlide) return; // one static message: swipes and clicks never rotate it away (Reviewer A RA-03)
    if (index === currentIndex && slides[index].classList.contains('active')) return;

    const prevSlideEl = slides[currentIndex];
    currentIndex = (index + totalSlides) % totalSlides;
    try { sessionStorage.setItem('ns_announcement_index', currentIndex); } catch (e) { /* storage blocked */ }
    const nextSlideEl = slides[currentIndex];

    // Ensure target slide is made display:flex and accessible before transition begins
    nextSlideEl.style.display = 'flex';
    nextSlideEl.setAttribute('aria-hidden', 'false');

    if (prevSlideEl) {
      prevSlideEl.classList.remove('active');
      prevSlideEl.classList.add('slide-out');
      prevSlideEl.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        if (!prevSlideEl.classList.contains('active')) {
          prevSlideEl.style.display = 'none';
          prevSlideEl.classList.remove('slide-out');
        }
      }, 420);
    }

    setTimeout(() => {
      nextSlideEl.classList.add('active');
    }, prefersReducedMotion ? 0 : 30);

    // Update dots
    dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === currentIndex);
    });
  }

  function nextSlide() {
    showSlide(currentIndex + 1);
  }

  function prevSlide() {
    showSlide(currentIndex - 1);
  }

  function startTimer() {
    if (prefersReducedMotion || singleSlide) return;
    stopTimer();
    timer = setInterval(nextSlide, ROTATE_INTERVAL);
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  // Initial display setup (guarantees strictly one slide is visible)
  slides.forEach((s, i) => {
    const isActive = (i === currentIndex);
    s.classList.toggle('active', isActive);
    s.style.display = isActive ? 'flex' : 'none';
    s.setAttribute('aria-hidden', isActive ? 'false' : 'true');
  });
  dots.forEach((d, i) => {
    d.classList.toggle('active', i === currentIndex);
  });

  // Controls
  nextBtn?.addEventListener('click', () => {
    nextSlide();
    startTimer();
  });

  prevBtn?.addEventListener('click', () => {
    prevSlide();
    startTimer();
  });

  dots.forEach(dot => {
    dot.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.slide, 10);
      showSlide(idx);
      startTimer();
    });
  });

  // Pause on Hover
  bar.addEventListener('mouseenter', stopTimer);
  bar.addEventListener('mouseleave', startTimer);

  // Mobile Touch Swipe
  let touchStartX = 0;
  stage?.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
  }, { passive: true });

  stage?.addEventListener('touchend', (e) => {
    const touchEndX = e.changedTouches[0].screenX;
    const diff = touchStartX - touchEndX;
    if (Math.abs(diff) > 30) {
      if (diff > 0) nextSlide();
      else prevSlide();
      startTimer();
    }
  }, { passive: true });

  // Dismiss Close Button
  closeBtn?.addEventListener('click', () => {
    stopTimer();
    bar.style.transition = prefersReducedMotion ? 'none' : 'max-height 0.3s ease, opacity 0.3s ease, padding 0.3s ease';
    bar.style.maxHeight = '0';
    bar.style.opacity = '0';
    bar.style.padding = '0';
    try { localStorage.setItem('ns_announcement_closed', 'true'); } catch (e) { /* storage blocked */ }
    const headerWrapper = document.getElementById('ns-header');
    if (headerWrapper) headerWrapper.style.minHeight = 'auto';
    setTimeout(() => { bar.style.display = 'none'; }, prefersReducedMotion ? 0 : 320);
  });

  // Start auto-rotation (skipped automatically if reduced motion requested)
  startTimer();
}

/* ── Year auto ── */
function initYearAuto() {
  document.querySelectorAll('.year-auto').forEach(el => {
    el.textContent = new Date().getFullYear();
  });
}

/* ── WhatsApp float delay ── */
function initWhatsAppDelay() {
  const btn = document.getElementById('whatsapp-btn');
  if (!btn) return;
  if (typeof NovaContact !== 'undefined' && typeof NovaContact.updateDynamicContactLinks === 'function') {
    NovaContact.updateDynamicContactLinks();
  }
  btn.style.opacity = '0'; btn.style.transform = 'scale(0.5) translateY(20px)';
  btn.style.transition = 'all 0.5s cubic-bezier(0.34,1.56,0.64,1)';
  setTimeout(() => { btn.style.opacity = '1'; btn.style.transform = 'scale(1) translateY(0)'; }, 2500);
}

/* ── GA4 Global Click Tracking (WhatsApp, Telephone & Email Links) ── */
function initGA4ClickTracking() {
  if (typeof window === 'undefined' || window.__ns_ga4_click_tracking_initialized) return;
  window.__ns_ga4_click_tracking_initialized = true;

  document.addEventListener('click', (event) => {
    try {
      const link = event.target && typeof event.target.closest === 'function' ? event.target.closest('a') : null;
      if (!link) return;

      const href = (link.getAttribute('href') || '').trim();
      if (!href) return;

      // 1. WhatsApp Links (click_whatsapp)
      if (href.includes('wa.me') || href.includes('api.whatsapp.com') || href.includes('whatsapp.com') || href.startsWith('whatsapp:')) {
        const buttonId = link.id || link.getAttribute('data-tracking-id') ||
          (link.classList.contains('whatsapp-float') ? 'whatsapp-btn' :
           link.closest('footer, #ns-footer, #footer') ? 'footer-whatsapp-link' :
           link.closest('header, .navbar, #main-header') ? 'header-whatsapp-link' :
           (link.getAttribute('id') || 'whatsapp-link'));

        const linkType = (link.id === 'whatsapp-btn' || link.classList.contains('whatsapp-float'))
          ? 'floating_button'
          : (link.closest('footer, #ns-footer, #footer') || link.classList.contains('social-link'))
            ? 'footer_link'
            : (link.classList.contains('btn') || link.classList.contains('contact-card-link') ? 'cta_button' : 'inline_link');

        const context = (typeof NovaContact !== 'undefined' && typeof NovaContact.resolveCurrentPageContactContext === 'function')
          ? NovaContact.resolveCurrentPageContactContext()
          : {};

        const courseId = link.getAttribute('data-course-id') || context.courseId || '';
        const academyId = link.getAttribute('data-academy-id') || context.academyId || '';
        const city = link.getAttribute('data-city') || context.city || '';
        const sourceComponent = link.getAttribute('data-source-component') || buttonId || linkType;

        if (typeof NovaAnalytics !== 'undefined' && typeof NovaAnalytics.trackWhatsAppClick === 'function') {
          NovaAnalytics.trackWhatsAppClick({
            button_id: buttonId,
            link_type: linkType,
            source_component: sourceComponent,
            source_page: typeof window !== 'undefined' ? window.location.pathname : '',
            page_path: typeof window !== 'undefined' ? window.location.pathname : '',
            course_id: courseId,
            academy_id: academyId,
            city: city
          });
        }
        return;
      }

      // 2. Telephone Links (click_phone, tel: protocol) - ZERO personal data / phone numbers sent
      if (href.startsWith('tel:')) {
        const buttonId = link.id || link.getAttribute('data-tracking-id') ||
          (link.classList.contains('nav-phone') || link.closest('header, .navbar, #main-header') ? 'header-phone-link' :
           link.closest('footer, #ns-footer, #footer') ? 'footer-phone-link' :
           (link.classList.contains('btn') || link.classList.contains('contact-card-link') ? 'cta-phone-btn' : 'phone-link'));

        const context = (typeof NovaContact !== 'undefined' && typeof NovaContact.resolveCurrentPageContactContext === 'function')
          ? NovaContact.resolveCurrentPageContactContext()
          : {};

        const courseId = link.getAttribute('data-course-id') || context.courseId || '';
        const academyId = link.getAttribute('data-academy-id') || context.academyId || '';
        const city = link.getAttribute('data-city') || context.city || '';
        const sourceComponent = link.getAttribute('data-source-component') || buttonId;

        if (typeof NovaAnalytics !== 'undefined' && typeof NovaAnalytics.trackPhoneClick === 'function') {
          NovaAnalytics.trackPhoneClick({
            button_id: buttonId,
            source_component: sourceComponent,
            source_page: typeof window !== 'undefined' ? window.location.pathname : '',
            page_path: typeof window !== 'undefined' ? window.location.pathname : '',
            course_id: courseId,
            academy_id: academyId,
            city: city
          });
        }
        return;
      }

      // 3. Email Links (click_email, mailto: protocol) - ZERO personal data sent
      if (href.startsWith('mailto:')) {
        const buttonId = link.id || link.getAttribute('data-tracking-id') ||
          (link.closest('footer, #ns-footer, #footer') ? 'footer-email-link' :
           link.closest('.contact-main-grid, .contact-card') ? 'contact-card-email' : 'email-link');

        NovaAnalytics.trackEmailClick({
          button_id: buttonId,
          source_component: buttonId,
          source_page: typeof window !== 'undefined' ? window.location.pathname : '',
          page_path: typeof window !== 'undefined' ? window.location.pathname : ''
        });
        return;
      }
    } catch (err) {
      console.warn('[Nova GA4 Click Tracking Error]:', err);
    }
  }, { passive: true });
}

// Auto-initialize click tracking immediately if DOM is already ready
if (typeof document !== 'undefined') {
  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    initGA4ClickTracking();
  } else {
    document.addEventListener('DOMContentLoaded', initGA4ClickTracking, { once: true });
  }
}

/* ─────────────────────────────────────────────
   CONSULTATION POPUP LOGIC
───────────────────────────────────────────── */
const POPUP_STORAGE_KEY = 'ns_popup_dismissed';
const POPUP_RESHOW_MS = 24 * 60 * 60 * 1000; // 24 hours

function shouldShowPopup() {
  let val = null;
  try { val = localStorage.getItem(POPUP_STORAGE_KEY); } catch (e) { return false; } // storage blocked: never nag on every load
  if (!val) return true;
  const dismissed = parseInt(val, 10);
  return Date.now() - dismissed > POPUP_RESHOW_MS;
}

function openConsultationPopup(courseName) {
  const overlay = document.getElementById('popup-overlay');
  if (!overlay) return;
  initConsultationPopup();

  if (courseName) {
    const interestEl = document.getElementById('popup-interest');
    if (interestEl) {
      let matched = false;
      const cLower = String(courseName).toLowerCase().trim();
      for (let i = 0; i < interestEl.options.length; i++) {
        const optText = interestEl.options[i].text.toLowerCase();
        const optVal = interestEl.options[i].value.toLowerCase();
        if (optText.includes(cLower) || optVal.includes(cLower) || cLower.includes(optVal)) {
          interestEl.selectedIndex = i;
          matched = true;
          break;
        }
      }
      if (!matched && interestEl.options.length > 0) {
        const newOpt = new Option(courseName, courseName, true, true);
        interestEl.add(newOpt);
      }
    }
  }

  // Hide floating widgets while consultation popup is open
  document.body.classList.add('modal-open-hide-widgets');

  overlay.removeAttribute('hidden');
  document.body.style.overflow = 'hidden';
  // Trigger CSS animation
  requestAnimationFrame(() => overlay.classList.add('visible'));
  document.getElementById('popup-name')?.focus();
}

function closeConsultationPopup() {
  const overlay = document.getElementById('popup-overlay');
  if (!overlay) return;

  // Restore floating widgets
  document.body.classList.remove('modal-open-hide-widgets');

  overlay.classList.remove('visible');
  setTimeout(() => {
    overlay.setAttribute('hidden', '');
    document.body.style.overflow = '';
  }, 350);
  try { localStorage.setItem(POPUP_STORAGE_KEY, String(Date.now())); sessionStorage.setItem('consultation_popup_dismissed', 'true'); } catch (e) { /* storage blocked */ }
}

// Expose globally so inline onclick works
window.openConsultationPopup = openConsultationPopup;
window.closeConsultationPopup = closeConsultationPopup;

function initConsultationPopup() {
  const overlay = document.getElementById('popup-overlay');
  const closeBtn = document.getElementById('popup-close');
  const form = document.getElementById('popup-form');
  if (!overlay || overlay.dataset.popupInit === 'true') return;
  overlay.dataset.popupInit = 'true';

  // Close button
  closeBtn?.addEventListener('click', closeConsultationPopup);

  // Click outside
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeConsultationPopup();
  });

  // ESC key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.hasAttribute('hidden')) closeConsultationPopup();
  });

  // Form submission
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    let valid = true;

    const nameEl = document.getElementById('popup-name');
    const phoneEl = document.getElementById('popup-phone');
    const nameErr = document.getElementById('popup-name-error');
    const phoneErr = document.getElementById('popup-phone-error');

    // Clear errors
    [nameErr, phoneErr].forEach(el => { if(el) el.textContent = ''; });
    [nameEl, phoneEl].forEach(el => { if(el) el.style.borderColor = ''; });

    if (!nameEl?.value.trim()) {
      if (nameErr) nameErr.textContent = 'Please enter your full name';
      if (nameEl) { nameEl.style.borderColor = 'rgba(239,68,68,0.7)'; nameEl.focus(); }
      valid = false;
    }
    const phone = phoneEl?.value.replace(/\D/g,'') || '';
    if (phone.length < 10) {
      if (phoneErr) phoneErr.textContent = 'Please enter a valid 10-digit number';
      if (phoneEl) { phoneEl.style.borderColor = 'rgba(239,68,68,0.7)'; if(valid) phoneEl.focus(); }
      valid = false;
    }

    if (!valid) return;

    const submitBtn = document.getElementById('popup-submit');
    const emailEl = document.getElementById('popup-email');
    const interestEl = document.getElementById('popup-interest');

    submitNovaForm({
      form,
      submitBtn,
      loadingText: 'Booking...',
      formName: 'consultation_popup',
      submissionMethod: 'consultation_popup_modal',
      data: {
        name: nameEl?.value.trim() || '',
        mobile: phoneEl?.value.trim() || '',
        email: emailEl?.value.trim() || '',
        course: interestEl?.options[interestEl.selectedIndex]?.text || interestEl?.value || ''
      },
      onSuccessCallback: () => {
        setTimeout(() => {
          closeConsultationPopup();
        }, 1500);
      }
    });
  });

  // Auto-show automatically after 20 seconds of engagement (once per session)
  let sessionShown = null;
  try { sessionShown = sessionStorage.getItem('ns_popup_shown_session'); } catch (e) { sessionShown = 'true'; } // storage blocked: never auto-open on every load
  const onHomepage = /^\/(index\.html)?$/.test(window.location.pathname); // Phase 06: the homepage has no timed popup (NS-005)
  if (!sessionShown && !onHomepage) {
    setTimeout(() => {
      // Mark as shown for the current session so it pops up only once per session
      try { sessionStorage.setItem('ns_popup_shown_session', 'true'); } catch (e) { /* storage blocked */ }

      const enrollModal = document.getElementById('course-enrollment-modal');
      const isEnrollOpen = enrollModal && !enrollModal.hidden && enrollModal.classList.contains('open');

      const aiPanel = document.querySelector('.nova-ai-panel');
      const isAiOpen = aiPanel && aiPanel.classList.contains('open');

      const isUserTyping = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);

      if (!isEnrollOpen && !isAiOpen && !isUserTyping) {
        openConsultationPopup();
      }
    }, 20000);
  }
}

/* ─────────────────────────────────────────────
   SCROLL REVEAL (reusable)
───────────────────────────────────────────── */
function initScrollReveal(selectors = []) {
  if (typeof window !== 'undefined' && window.__nsScrollRevealInit) return;
  window.__nsScrollRevealInit = true;

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const allSelectors = [
    '.stat-card', '.academy-card', '.course-card', '.testimonial-card',
    '.mentor-card', '.process-step', '.project-card', '.blog-card',
    '.why-feature', '.journey-step', '.faq-item', '.placement-stat',
    ...selectors,
  ];

  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

  const runReveal = () => {
    const targets = document.querySelectorAll(allSelectors.join(', '));
    targets.forEach((el, i) => {
      el.dataset.animate = 'true';
      observer.observe(el);
    });

    const headerObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          headerObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });

    document.querySelectorAll('.section-header, [data-reveal]').forEach(el => {
      headerObserver.observe(el);
    });
  };

  if ('requestIdleCallback' in window) {
    requestIdleCallback(runReveal);
  } else {
    setTimeout(runReveal, 200);
  }
}

/* ─────────────────────────────────────────────
   COUNTER ANIMATION (reusable)
───────────────────────────────────────────── */
function initCounters() {
  if (typeof window !== 'undefined' && window.__nsCountersInit) return;
  window.__nsCountersInit = true;

  const cards = document.querySelectorAll('[data-count]');
  if (!cards.length || !('IntersectionObserver' in window)) return;

  const obs = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting || entry.target.dataset.animated) return;
      entry.target.dataset.animated = 'true';
      const end = parseFloat(entry.target.dataset.count);
      const suffix = entry.target.dataset.suffix || '';
      const el = entry.target.querySelector('.stat-number, .count-el');
      if (!el) return;
      const start = performance.now();
      const dur = 1800;
      function tick(now) {
        const p = Math.min((now - start) / dur, 1);
        const v = end * (1 - Math.pow(1 - p, 3));
        el.textContent = (end % 1 !== 0 ? v.toFixed(1) : Math.floor(v)) + suffix;
        if (p < 1) requestAnimationFrame(tick);
        else el.textContent = end + suffix;
      }
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.3 });
  cards.forEach(c => obs.observe(c));
}

/* ─────────────────────────────────────────────
   FAQ ACCORDION (reusable)
───────────────────────────────────────────── */
function initFAQAccordion(containerSelector = '.faq-grid') {
  const container = document.querySelector(containerSelector);
  if (!container) return;

  container.querySelectorAll('.faq-item').forEach(item => {
    const btn = item.querySelector('.faq-question');
    const ans = item.querySelector('.faq-answer');
    if (!btn || !ans) return;

    btn.addEventListener('click', () => {
      const isOpen = btn.getAttribute('aria-expanded') === 'true';

      // Close all
      container.querySelectorAll('.faq-question').forEach(b => {
        b.setAttribute('aria-expanded', 'false');
        b.closest('.faq-item')?.querySelector('.faq-answer')?.setAttribute('hidden', '');
      });

      if (!isOpen) {
        btn.setAttribute('aria-expanded', 'true');
        ans.removeAttribute('hidden');
      }
    });
  });
}

/* ─────────────────────────────────────────────
   BOOT: inject then init
───────────────────────────────────────────── */
/* ─────────────────────────────────────────────
   GLOBAL AUTH NAV CLICK HANDLER
───────────────────────────────────────────── */
function handleNavAuthClick(e) {
  if (e) e.preventDefault();
  let userStr = null;
  try { userStr = localStorage.getItem('novaskills_user'); } catch (e) { userStr = null; }
  if (userStr) {
    try {
      const user = JSON.parse(userStr);
      if (user && user.role === 'Admin') {
        window.location.href = '/admin.html';
        return;
      } else {
        window.location.href = '/student.html';
        return;
      }
    } catch (err) {}
  }
  window.location.href = '/login.html';
}
window.handleNavAuthClick = handleNavAuthClick;

/* ─────────────────────────────────────────────
   GLOBAL COURSE ENROLLMENT MODAL SYSTEM (WORLD-CLASS REDESIGN)
───────────────────────────────────────────── */
function injectEnrollmentModalHTML() {
  if (document.getElementById('course-enrollment-modal')) return;

  const modal = document.createElement('div');
  modal.id = 'course-enrollment-modal';
  modal.className = 'enroll-modal-backdrop';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'enroll-modal-title');
  modal.hidden = true;

  modal.innerHTML = `
    <div class="enroll-modal-dialog" role="document">
      <button type="button" class="enroll-modal-close" id="enroll-modal-close" aria-label="Close modal">✕</button>

      <div class="enroll-modal-container">

        <!-- SUMMARY COLUMN (Left on Desktop / Top on Mobile) -->
        <div class="enroll-modal-summary-col">
          <div class="enroll-modal-header">
            <span class="enroll-modal-badge">ADMISSION ENQUIRY</span>
            <h2 id="enroll-modal-title" class="enroll-modal-title">
              Enroll in <span id="enroll-course-title-span" class="gradient-text">Selected Course</span>
            </h2>
            <p class="enroll-modal-subtitle">
              Get direct course guidance, syllabus details, and batch timings from our academic counsellors.
            </p>
          </div>

          <!-- Selected Course Read-Only Info Card -->
          <div class="selected-course-card" id="selected-course-card">
            <div class="selected-course-tag">SELECTED COURSE</div>
            <div class="selected-course-header">
              <h3 id="card-course-name" class="selected-course-name">Selected Course</h3>
              <span id="card-academy-name" class="selected-course-academy">Nova Skills Academy</span>
            </div>
            <div class="selected-course-meta">
              <div class="meta-item"><span class="meta-icon">⏱️</span> <span id="card-duration">--</span></div>
              <div class="meta-item"><span class="meta-icon">💻</span> <span id="card-mode">Online & Classroom</span></div>
              <div class="meta-item"><span class="meta-icon">🏷️</span> <span id="card-fee" class="card-fee-highlight">₹--</span></div>
              <div class="meta-item" id="modal-meta-path" style="display:none; width:100%;"><span class="meta-icon">🎯</span> <span id="card-path" style="font-weight:700; color:var(--teal,#0599a8);"></span></div>
            </div>
          </div>
        </div>

        <!-- FORM COLUMN (Right on Desktop / Form on Mobile) -->
        <div class="enroll-modal-form-col">

          <div id="enroll-form-container" class="enroll-form-container">
            <form id="course-enrollment-form" class="enroll-form" novalidate>

              <input type="hidden" id="enroll-course-display" name="courseName" />
              <input type="hidden" id="enroll-academy-display" name="academyName" />
              <input type="hidden" id="enroll-category-display" name="category" />
              <input type="hidden" id="enroll-duration-display" name="duration" />
              <input type="hidden" id="enroll-fee-display" name="fee" />
              <input type="hidden" id="enroll-path-display" name="specialization_path" value="" />

              <div class="enroll-form-fields">
                <!-- Course Interested In Selection -->
                <div class="form-group" id="group-enroll-course-select">
                  <label class="form-label" for="enroll-course-select">Course Interested In <span class="req">*</span></label>
                  <select id="enroll-course-select" class="form-input form-select" required>
                    <option value="">🎯 Not Sure Yet — Help Me Choose a Course</option>
                  </select>
                  <span class="field-error" id="enroll-course-select-error" role="alert"></span>
                </div>

                <!-- 1. Full Name -->
                <div class="form-group" id="group-enroll-name">
                  <label class="form-label" for="enroll-name">Full Name <span class="req">*</span></label>
                  <input type="text" id="enroll-name" class="form-input" placeholder="Enter your full name" autocomplete="name" required />
                  <span class="field-error" id="enroll-name-error" role="alert"></span>
                </div>

                <!-- 2. Mobile Number -->
                <div class="form-group" id="group-enroll-phone">
                  <label class="form-label" for="enroll-phone">Mobile Number <span class="req">*</span></label>
                  <div class="phone-input-wrap">
                    <span class="phone-prefix">+91</span>
                    <input type="tel" id="enroll-phone" class="form-input phone-input" placeholder="Enter 10-digit mobile number" inputmode="numeric" maxlength="10" autocomplete="tel-national" required />
                  </div>
                  <span class="field-error" id="enroll-phone-error" role="alert"></span>
                </div>

                <!-- 3. Email Address (Optional) -->
                <div class="form-group" id="group-enroll-email">
                  <label class="form-label" for="enroll-email">Email Address <span class="opt">(Optional)</span></label>
                  <input type="email" id="enroll-email" class="form-input" placeholder="you@example.com" autocomplete="email" />
                  <span class="field-error" id="enroll-email-error" role="alert"></span>
                </div>

                <!-- 4. City -->
                <div class="form-group" id="group-enroll-city">
                  <label class="form-label" for="enroll-city">City <span class="req">*</span></label>
                  <input type="text" id="enroll-city" class="form-input" placeholder="Enter your city" autocomplete="address-level2" required />
                  <span class="field-error" id="enroll-city-error" role="alert"></span>
                </div>

                <!-- 5. Additional Message -->
                <div class="form-group" id="group-enroll-message">
                  <label class="form-label" for="enroll-message">Additional Message <span class="opt">(Optional)</span></label>
                  <textarea id="enroll-message" class="form-input form-textarea" rows="2" maxlength="500" placeholder="Any questions about this course or upcoming batches?"></textarea>
                </div>
              </div>

              <div id="enroll-form-error" class="enroll-error-msg" hidden role="alert"></div>

              <!-- Persistent / Sticky Action Area -->
              <div class="enroll-modal-actions">
                <p class="enroll-refund-advisory">
                  📄 <strong>Admissions Notice:</strong> Please review our official <a href="/refund-policy/" target="_blank" rel="noopener">Refund &amp; Cancellation Policy</a> prior to seat confirmation. Enrolment conditions, cooling-off cutoffs, and promotional restrictions apply.
                </p>
                <button type="submit" class="btn btn-primary btn-submit-enroll" id="enroll-submit-btn">
                  <span id="enroll-btn-text">Submit Enquiry →</span>
                </button>
                <p class="enroll-privacy-notice">
                  🔒 Your details are kept confidential and used solely to assist with your course enquiry.
                </p>
              </div>
            </form>
          </div>

          <!-- Success View Container -->
          <div id="enroll-success-container" class="enroll-success-view" hidden role="status" aria-live="polite">
            <div class="success-icon-badge" aria-hidden="true">🎉</div>
            <h3 class="success-title" id="enroll-success-title" tabindex="-1">Enquiry Submitted Successfully</h3>
            <p class="success-desc">
              Thank you! Our admissions team will contact you using the details provided to guide you through the syllabus, batch timings, and enrolment steps.
            </p>
            <div class="success-actions">
              <a href="/courses.html" class="btn btn-primary btn-lg">Browse More Courses</a>
              <button type="button" class="btn btn-outline btn-lg" id="success-close-btn">Close</button>
            </div>
          </div>

        </div>

      </div>
    </div>
  `;
  document.body.appendChild(modal);

  // Bind close handlers
  document.getElementById('enroll-modal-close')?.addEventListener('click', closeEnrollmentModal);
  document.getElementById('success-close-btn')?.addEventListener('click', closeEnrollmentModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeEnrollmentModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) {
      closeEnrollmentModal();
    }
  });

  // Clear errors dynamically on input
  ['enroll-name', 'enroll-phone', 'enroll-email', 'enroll-city', 'enroll-course-select'].forEach(id => {
    const el = document.getElementById(id);
    el?.addEventListener('input', () => {
      el.classList.remove('has-error');
      el.removeAttribute('aria-invalid');
      const errSpan = document.getElementById(`${id}-error`);
      if (errSpan) errSpan.textContent = '';
    });
    if (id === 'enroll-course-select') {
      el?.addEventListener('change', () => {
        el.classList.remove('has-error');
        el.removeAttribute('aria-invalid');
        const errSpan = document.getElementById(`${id}-error`);
        if (errSpan) errSpan.textContent = '';
      });
    }
  });

  // Dynamic course selector synchronization
  document.getElementById('enroll-course-select')?.addEventListener('change', syncEnrollCourseFromSelect);

  // Bind form submit
  document.getElementById('course-enrollment-form')?.addEventListener('submit', handleEnrollmentSubmit);
}

const COURSE_CATALOG_METADATA = {
  'AI-Powered Jewellery Design & 3D CAD Professional': { academy: '3D Academy', duration: '6 Months', fee: '₹45,000', category: '3d' },
  '3D Visualisation Professional': { academy: '3D Academy', duration: '5 Months', fee: '₹29,900', category: '3d' },
  'No-Code Website Professional': { academy: 'No-Code Web Academy', duration: '3 Months', fee: '₹19,900', category: 'no-code' },
  'E-Commerce Website Mastery': { academy: 'No-Code Web Academy', duration: '6 Months', fee: '₹34,900', category: 'no-code' },
  'Professional Video Editing': { academy: 'Video & Motion Academy', duration: '4 Months', fee: '₹24,900', category: 'video' },
  'AI-Integrated Video Editing & Motion Graphics Professional': { academy: 'Video & Motion Academy', duration: '8 Months', fee: '₹49,900', category: 'video' },
  'Generative AI Video Production Professional': { academy: 'Video & Motion Academy', duration: '5 Months', fee: '₹29,900', category: 'video' },
  'AI-Assisted Full Stack Web Development': { academy: 'Programming Academy', duration: '8 Months', fee: '₹44,900', category: 'programming' },
  'AI Web Development Professional': { academy: 'Programming Academy', duration: '8 Months', fee: '₹44,900', category: 'programming' },
  'Full Stack Programming Foundation': { academy: 'Programming Academy', duration: '6 Months', fee: '₹29,999', category: 'programming' },
  'Python Developer Professional': { academy: 'Programming Academy', duration: '3 Months', fee: '₹17,999', category: 'programming' },
  'Creative Design Master': { academy: 'Design Academy', duration: '8 Months', fee: '₹44,900', category: 'design' },
  'Creative Design Mastery': { academy: 'Design Academy', duration: '8 Months', fee: '₹44,900', category: 'design' },
  'Graphic Design Professional': { academy: 'Design Academy', duration: '4 Months', fee: '₹24,900', category: 'design' },
  'UI/UX Design Professional': { academy: 'Design Academy', duration: '5 Months', fee: '₹34,900', category: 'design' },
  'AI Solutions Engineering & Agentic AI Mastery': { academy: 'AI Academy', duration: '9 Months', fee: '₹64,900', category: 'ai' },
  'AI Productivity Professional': { academy: 'AI Academy', duration: '3 Months', fee: '₹16,900', category: 'ai' },
  'AI Automation for Business Professional': { academy: 'AI Academy', duration: '4 Months', fee: '₹29,900', category: 'ai' },
  'AI for Business Professional': { academy: 'AI Academy', duration: '4 Months', fee: '₹29,900', category: 'ai' }, // legacy name alias (renamed 2027-01-02)
  'AI Digital Marketing Specialist': { academy: 'Digital Marketing Academy', duration: '3 Months', fee: '₹19,900', category: 'digital-marketing' },
  'AI Digital Marketing Professional': { academy: 'Digital Marketing Academy', duration: '3 Months', fee: '₹19,900', category: 'digital-marketing' },
  'AI Mastery Program': { academy: 'AI Academy', duration: '9 Months', fee: '₹64,900', category: 'ai' },
  'Motion Graphics Mastery': { academy: 'Video & Motion Academy', duration: '8 Months', fee: '₹49,900', category: 'video' },
  'AI Digital Marketing Strategist': { academy: 'Digital Marketing Academy', duration: '6 Months', fee: '₹34,900', category: 'digital-marketing' },
  'AI Digital Marketing Mastery': { academy: 'Digital Marketing Academy', duration: '6 Months', fee: '₹34,900', category: 'digital-marketing' }
};

const COURSE_ID_ALIASES = {
  'digital-marketing-pro': 'ecommerce-growth-marketing-specialist',
  'perf-marketing-pro': 'performance-marketing-specialist',
  'dm-master': 'dm-mastery',
  'full-stack': 'fullstack-foundation',
  'design-mastery': 'creative-design',
  'video-editing': 'video-pro',
  'digital-marketing': 'dm-mastery',
  'ai-master': 'ai-mastery',
  'python-dev': 'python-developer',
  'ai-web-dev-pro': 'ai-assisted-full-stack-web-development',
  'prompt-engineering-mastery': 'prompt-engineering',
  'freelance-agency-master': 'agency-building',
  'freelance-agency-mastery': 'agency-building',
  'freelance-mastery': 'freelancing-client-acquisition-professional',
  'freelancing-mastery': 'freelancing-client-acquisition-professional',
  'career-launch': 'career-launch-placement-readiness-professional',
  'career-launch-program': 'career-launch-placement-readiness-professional',
  'motion-mastery': 'ai-integrated-video-editing-motion-graphics-professional',
  'ai-video-pro': 'generative-ai-video-production-professional'
};

/**
 * Admission Enquiry Modal State Manager
 * Strictly controls visibility, accessibility, and UI states.
 * States:
 *   - 'idle': Pristine form ready for user input. Success container strictly hidden.
 *   - 'submitting': Submission in progress. Submit button disabled with spinner.
 *   - 'success': Backend confirmed receipt. Form hidden, success view visible and focused.
 *   - 'error': Backend error or failure. Form preserved (fields NOT cleared), error message shown.
 */
function setEnrollModalState(state, options = {}) {
  const modal = document.getElementById('course-enrollment-modal');
  if (!modal) return;

  const form = document.getElementById('course-enrollment-form');
  const formContainer = document.getElementById('enroll-form-container');
  const successContainer = document.getElementById('enroll-success-container');
  const submitBtn = document.getElementById('enroll-submit-btn');
  const btnText = document.getElementById('enroll-btn-text');
  const errDiv = document.getElementById('enroll-form-error');

  modal.setAttribute('data-state', state);

  if (state === 'idle') {
    if (form) {
      delete form.dataset.submitting;
    }
    if (formContainer) {
      formContainer.removeAttribute('hidden');
      formContainer.style.display = '';
    }
    if (successContainer) {
      successContainer.setAttribute('hidden', '');
      successContainer.style.display = 'none';
    }
    if (submitBtn) {
      submitBtn.removeAttribute('disabled');
      submitBtn.disabled = false;
      if (btnText) {
        btnText.innerHTML = 'Submit Enquiry →';
      } else {
        submitBtn.innerHTML = '<span id="enroll-btn-text">Submit Enquiry →</span>';
      }
    }
    if (errDiv) {
      errDiv.textContent = '';
      errDiv.setAttribute('hidden', '');
      errDiv.style.display = 'none';
    }
    clearAllFieldErrors();

    // Reset container and dialog scrolling so user starts cleanly at the top
    const scrollContainer = modal.querySelector('.enroll-modal-container');
    if (scrollContainer) scrollContainer.scrollTop = 0;
    const dialog = modal.querySelector('.enroll-modal-dialog');
    if (dialog) dialog.scrollTop = 0;
  }
  else if (state === 'submitting') {
    if (form) {
      form.dataset.submitting = 'true';
    }
    if (formContainer) {
      formContainer.removeAttribute('hidden');
      formContainer.style.display = '';
    }
    if (successContainer) {
      successContainer.setAttribute('hidden', '');
      successContainer.style.display = 'none';
    }
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.setAttribute('disabled', 'true');
      if (btnText) {
        btnText.innerHTML = '<span class="btn-spinner"></span> Submitting Enquiry...';
      } else {
        submitBtn.innerHTML = '<span class="btn-spinner"></span> Submitting Enquiry...';
      }
    }
    if (errDiv) {
      errDiv.textContent = '';
      errDiv.setAttribute('hidden', '');
      errDiv.style.display = 'none';
    }
  }
  else if (state === 'success') {
    if (form) {
      delete form.dataset.submitting;
    }
    if (formContainer) {
      formContainer.setAttribute('hidden', '');
      formContainer.style.display = 'none';
    }
    if (successContainer) {
      successContainer.removeAttribute('hidden');
      successContainer.style.display = 'flex';
      successContainer.style.removeProperty('display'); // Let CSS handle flex
    }
    if (errDiv) {
      errDiv.textContent = '';
      errDiv.setAttribute('hidden', '');
      errDiv.style.display = 'none';
    }

    // Scroll container to top immediately so user sees success header without scrolling
    const scrollContainer = modal.querySelector('.enroll-modal-container');
    if (scrollContainer) scrollContainer.scrollTop = 0;
    const dialog = modal.querySelector('.enroll-modal-dialog');
    if (dialog) dialog.scrollTop = 0;

    // Accessibility focus management
    const successTitle = document.getElementById('enroll-success-title') || modal.querySelector('.success-title');
    if (successTitle) {
      successTitle.setAttribute('tabindex', '-1');
      try { successTitle.focus(); } catch (e) {}
    } else {
      const closeBtn = document.getElementById('success-close-btn');
      if (closeBtn) {
        try { closeBtn.focus(); } catch (e) {}
      }
    }
  }
  else if (state === 'error') {
    if (form) {
      delete form.dataset.submitting;
    }
    if (formContainer) {
      formContainer.removeAttribute('hidden');
      formContainer.style.display = '';
    }
    if (successContainer) {
      successContainer.setAttribute('hidden', '');
      successContainer.style.display = 'none';
    }
    if (submitBtn) {
      submitBtn.removeAttribute('disabled');
      submitBtn.disabled = false;
      if (btnText) {
        btnText.innerHTML = 'Submit Enquiry →';
      } else {
        submitBtn.innerHTML = '<span id="enroll-btn-text">Submit Enquiry →</span>';
      }
    }
    if (errDiv) {
      errDiv.textContent = options.message || 'Unable to submit enquiry right now. Please check your network and try again.';
      errDiv.removeAttribute('hidden');
      errDiv.style.display = 'block';
    }
  }
}
window.setEnrollModalState = setEnrollModalState;

/**
 * Populates the Course Interested In dropdown with all 109 canonical courses
 * across all 12 academies, grouped cleanly by academy with a top "Not Sure Yet" option.
 */
function populateEnrollCourseSelect(preselectedCourseId, preselectedCourseName) {
  const select = document.getElementById('enroll-course-select');
  if (!select) return;

  const coursesList = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
    ? window.NovaCourseData.getPublishedCourses()
    : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
      ? NS_COURSES
      : ((typeof window !== 'undefined' && Array.isArray(window.NS_COURSES)) ? window.NS_COURSES : []));

  select.innerHTML = '<option value="">🎯 Not Sure Yet — Help Me Choose a Course</option>';

  const grouped = {};
  coursesList.forEach(c => {
    const acadName = c.academy || 'Nova Skills Academy';
    if (!grouped[acadName]) grouped[acadName] = [];
    grouped[acadName].push(c);
  });

  let foundMatch = false;
  const targetId = preselectedCourseId ? String(preselectedCourseId).toLowerCase().trim() : '';
  const targetName = preselectedCourseName ? String(preselectedCourseName).toLowerCase().trim() : '';

  Object.keys(grouped).forEach(acad => {
    const optgroup = document.createElement('optgroup');
    optgroup.label = acad;
    grouped[acad].forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.dataset.id = c.id;
      opt.dataset.name = c.name;
      opt.dataset.academy = c.academy;
      opt.dataset.academyId = c.academyId || '';
      opt.dataset.duration = c.duration || '';
      opt.dataset.fee = '₹' + (c.price || 0).toLocaleString('en-IN');
      opt.textContent = `${c.name} (${c.duration || 'Flexible'} | ₹${(c.price || 0).toLocaleString('en-IN')})`;

      if (targetId && (c.id.toLowerCase() === targetId || (c.slug && c.slug.toLowerCase() === targetId))) {
        opt.selected = true;
        foundMatch = true;
      } else if (!foundMatch && targetName && c.name.toLowerCase() === targetName) {
        opt.selected = true;
        foundMatch = true;
      }
      optgroup.appendChild(opt);
    });
    select.appendChild(optgroup);
  });

  if (!foundMatch && preselectedCourseName && targetName) {
    const customOpt = document.createElement('option');
    customOpt.value = targetId || targetName;
    customOpt.dataset.id = targetId || '';
    customOpt.dataset.name = preselectedCourseName;
    customOpt.textContent = preselectedCourseName;
    customOpt.selected = true;
    select.appendChild(customOpt);
  }
}

/**
 * Synchronizes the modal summary card and hidden form fields whenever
 * the user interacts with the Course Interested In select dropdown.
 */
function syncEnrollCourseFromSelect() {
  const select = document.getElementById('enroll-course-select');
  if (!select) return;

  const selectedVal = select.value;
  const selectedOpt = select.selectedOptions && select.selectedOptions[0];

  const titleSpan = document.getElementById('enroll-course-title-span');
  const cardCourseName = document.getElementById('card-course-name');
  const cardAcademyName = document.getElementById('card-academy-name');
  const cardDuration = document.getElementById('card-duration');
  const cardFee = document.getElementById('card-fee');

  const courseInput = document.getElementById('enroll-course-display');
  const academyInput = document.getElementById('enroll-academy-display');
  const categoryInput = document.getElementById('enroll-category-display');
  const durationInput = document.getElementById('enroll-duration-display');
  const feeInput = document.getElementById('enroll-fee-display');
  const form = document.getElementById('course-enrollment-form');

  if (!selectedVal) {
    // "Not Sure Yet" selected
    const fallbackCourse = 'General Admissions (Help Me Choose a Course)';
    const fallbackAcademy = 'Nova Skills Admissions';
    const fallbackDuration = 'Flexible Guidance';
    const fallbackFee = 'Free Counselling';

    if (titleSpan) titleSpan.textContent = 'Nova Skills Programs';
    if (cardCourseName) cardCourseName.textContent = 'General Admissions & Guidance';
    if (cardAcademyName) cardAcademyName.textContent = fallbackAcademy;
    if (cardDuration) cardDuration.textContent = fallbackDuration;
    if (cardFee) cardFee.textContent = fallbackFee;

    if (courseInput) courseInput.value = fallbackCourse;
    if (academyInput) academyInput.value = fallbackAcademy;
    if (categoryInput) categoryInput.value = 'general';
    if (durationInput) durationInput.value = fallbackDuration;
    if (feeInput) feeInput.value = fallbackFee;
    if (form) delete form.dataset.courseId;
    return;
  }

  // Find course in NovaCourseData or NS_COURSES
  let found = null;
  if (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getCourseById === 'function') {
    found = window.NovaCourseData.getCourseById(selectedVal);
  }
  if (!found) {
    const list = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
      ? window.NovaCourseData.getPublishedCourses()
      : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES)) ? NS_COURSES : []);
    found = list.find(c => c.id === selectedVal || c.slug === selectedVal);
  }

  const cName = found ? found.name : (selectedOpt ? selectedOpt.dataset.name || selectedOpt.textContent : selectedVal);
  const cAcademy = found ? found.academy : (selectedOpt ? selectedOpt.dataset.academy : 'Nova Skills Academy');
  const cDuration = found ? found.duration : (selectedOpt ? selectedOpt.dataset.duration : 'Flexible Duration');
  const cPrice = found ? ('₹' + (found.price || 0).toLocaleString('en-IN')) : (selectedOpt ? selectedOpt.dataset.fee : 'Enquire for Fee');
  const cCat = (found ? found.academyId : (selectedOpt ? selectedOpt.dataset.academyId : '')) || 'general';

  if (titleSpan) titleSpan.textContent = cName;
  if (cardCourseName) cardCourseName.textContent = cName;
  if (cardAcademyName) cardAcademyName.textContent = cAcademy;
  if (cardDuration) cardDuration.textContent = cDuration;
  if (cardFee) cardFee.textContent = cPrice;

  if (courseInput) courseInput.value = cName;
  if (academyInput) academyInput.value = cAcademy;
  if (categoryInput) categoryInput.value = cCat;
  if (durationInput) durationInput.value = cDuration;
  if (feeInput) feeInput.value = cPrice;
  if (form) {
    if (found && found.id) {
      form.dataset.courseId = found.id;
    } else {
      form.dataset.courseId = selectedVal;
    }
  }
}

function openEnrollmentModal(arg1, arg2, arg3, arg4, arg5) {
  injectEnrollmentModalHTML();

  // Increment session counter to invalidate any pending in-flight async callbacks
  window._currentEnrollSessionId = (window._currentEnrollSessionId || 0) + 1;

  // Save the currently active trigger element to restore focus on close
  window._lastActiveEnrollTrigger = document.activeElement;

  let courseName = '';
  let academyName = '';
  let explicitDuration = '';
  let explicitFee = '';
  let explicitId = '';
  let options = {};

  if (typeof arg1 === 'object' && arg1 !== null) {
    options = arg1;
    explicitId = arg1.courseId || arg1.id || arg1.slug || '';
    courseName = arg1.courseName || arg1.name || arg1.title || '';
    academyName = arg1.academyName || arg1.academy || '';
    explicitDuration = arg1.duration || '';
    explicitFee = arg1.fee || arg1.price || '';
  } else {
    courseName = typeof arg1 === 'string' ? arg1 : '';
    academyName = typeof arg2 === 'string' ? arg2 : '';
    if (typeof arg3 === 'object' && arg3 !== null) {
      options = arg3;
      explicitDuration = arg3.duration || '';
      explicitFee = arg3.fee || '';
      explicitId = arg3.courseId || arg3.id || '';
    } else {
      explicitDuration = typeof arg3 === 'string' ? arg3 : '';
      explicitFee = typeof arg4 === 'string' ? arg4 : '';
      explicitId = typeof arg5 === 'string' ? arg5 : '';
    }
  }

  // Resolve ID aliases
  if (explicitId && COURSE_ID_ALIASES[explicitId]) {
    explicitId = COURSE_ID_ALIASES[explicitId];
  }

  if (!explicitId && courseName) {
    const rawTrimmed = String(courseName).toLowerCase().trim();
    if (COURSE_ID_ALIASES[rawTrimmed]) {
      explicitId = COURSE_ID_ALIASES[rawTrimmed];
    }
  }

  const modal = document.getElementById('course-enrollment-modal');
  const titleSpan = document.getElementById('enroll-course-title-span');
  const cardCourseName = document.getElementById('card-course-name');
  const cardAcademyName = document.getElementById('card-academy-name');
  const cardDuration = document.getElementById('card-duration');
  const cardFee = document.getElementById('card-fee');

  const courseInput = document.getElementById('enroll-course-display');
  const academyInput = document.getElementById('enroll-academy-display');
  const categoryInput = document.getElementById('enroll-category-display');
  const durationInput = document.getElementById('enroll-duration-display');
  const feeInput = document.getElementById('enroll-fee-display');

  const errDiv = document.getElementById('enroll-form-error');
  const formContainer = document.getElementById('enroll-form-container');
  const form = document.getElementById('course-enrollment-form');
  const successContainer = document.getElementById('enroll-success-container');
  const submitBtn = document.getElementById('enroll-submit-btn');

  // Dynamic course resolution from canonical NovaCourseData (fallback NS_COURSES)
  let found = null;
  if (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getCourseById === 'function') {
    found = (explicitId && window.NovaCourseData.getCourseById(explicitId)) || (courseName && window.NovaCourseData.getCourseById(courseName)) || null;
  }
  const coursesList = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
    ? window.NovaCourseData.getPublishedCourses()
    : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
      ? NS_COURSES
      : ((typeof window !== 'undefined' && Array.isArray(window.NS_COURSES)) ? window.NS_COURSES : []));

  if (!found && coursesList.length > 0) {
    if (explicitId) {
      found = coursesList.find(c => c.id === explicitId || c.slug === explicitId);
    }
    if (!found && courseName) {
      const cLower = String(courseName).toLowerCase().trim();
      found = coursesList.find(c => c.id === cLower || c.slug === cLower || (c.name && c.name.toLowerCase() === cLower));
    }
    if (!found && courseName) {
      // Clean em-dash / hyphen normalization
      const cleanTarget = String(courseName).replace(/[\u2013\u2014\-–—]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
      found = coursesList.find(c => {
        const cleanName = (c.name || '').replace(/[\u2013\u2014\-–—]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
        return cleanName === cleanTarget;
      });
    }
  }

  // Populate dynamic course selector
  populateEnrollCourseSelect(found ? found.id : explicitId, found ? found.name : courseName);

  if (found || courseName || explicitId) {
    const meta = COURSE_CATALOG_METADATA[courseName] || {};
    const finalCourse = (found ? found.name : courseName) || 'Selected Course';
    const finalAcademy = (found ? found.academy : (academyName || meta.academy)) || 'Nova Skills Academy';
    const finalDuration = (found ? found.duration : (explicitDuration || meta.duration)) || 'Flexible Duration';
    const finalFee = (found ? ('₹' + (found.price || 0).toLocaleString('en-IN')) : (explicitFee || meta.fee)) || 'Enquire for Fee';
    const finalCategory = (found ? found.academyId : null) || meta.category || 'general';

    if (titleSpan) titleSpan.textContent = finalCourse;
    if (cardCourseName) cardCourseName.textContent = finalCourse;
    if (cardAcademyName) cardAcademyName.textContent = finalAcademy;
    if (cardDuration) cardDuration.textContent = finalDuration;
    if (cardFee) cardFee.textContent = finalFee;

    if (courseInput) courseInput.value = finalCourse;
    if (academyInput) academyInput.value = finalAcademy;
    if (categoryInput) categoryInput.value = finalCategory;
    if (durationInput) durationInput.value = finalDuration;
    if (feeInput) feeInput.value = finalFee;

    if (form) {
      if (found && found.id) {
        form.dataset.courseId = found.id;
      } else if (explicitId) {
        form.dataset.courseId = explicitId;
      }
    }
  } else {
    // Generic open without specific course
    const fallbackCourse = 'General Admissions (Help Me Choose a Course)';
    const fallbackAcademy = 'Nova Skills Admissions';
    const fallbackDuration = 'Flexible Guidance';
    const fallbackFee = 'Free Counselling';

    if (titleSpan) titleSpan.textContent = 'Nova Skills Programs';
    if (cardCourseName) cardCourseName.textContent = 'General Admissions & Guidance';
    if (cardAcademyName) cardAcademyName.textContent = fallbackAcademy;
    if (cardDuration) cardDuration.textContent = fallbackDuration;
    if (cardFee) cardFee.textContent = fallbackFee;

    if (courseInput) courseInput.value = fallbackCourse;
    if (academyInput) academyInput.value = fallbackAcademy;
    if (categoryInput) categoryInput.value = 'general';
    if (durationInput) durationInput.value = fallbackDuration;
    if (feeInput) feeInput.value = fallbackFee;

    if (form) delete form.dataset.courseId;
  }

  // Handle Specialization Path selection
  const selectedPath = options.selectedPath || (typeof window !== 'undefined' && window.novaSelectedSpecialization) || '';
  const pathTitleMap = {
    'agency-website': 'Path A: Agency Website Developer (20h)',
    'ecommerce-developer': 'Path B: E-commerce Developer (20h)',
    'ai-saas-developer': 'Path C: AI Web App & SaaS Developer (20h)'
  };
  const pathTitle = options.pathTitle || pathTitleMap[selectedPath] || (selectedPath ? `Specialization: ${selectedPath}` : '');
  const pathInput = document.getElementById('enroll-path-display');
  const modalMetaPath = document.getElementById('modal-meta-path');
  const cardPath = document.getElementById('card-path');
  if (pathInput) pathInput.value = selectedPath;
  if (modalMetaPath && cardPath) {
    if (pathTitle) {
      cardPath.textContent = `Specialization: ${pathTitle}`;
      modalMetaPath.style.display = 'flex';
    } else {
      cardPath.textContent = '';
      modalMetaPath.style.display = 'none';
    }
  }

  // Reset input values to pristine state & clear stale lead IDs between courses
  clearAllFieldErrors();
  if (form) {
    delete form.dataset.currentLeadId;
    delete form.dataset.isFetching;
    delete form.dataset.submitting;
    form.dataset.cityState = options.state || (document.body ? (document.body.getAttribute('data-city-state') || '') : '');
    form.dataset.citySlug = options.citySlug || (document.body ? (document.body.getAttribute('data-city-slug') || '') : '');
    form.dataset.sourcePage = options.sourcePage || window.location.pathname;
  }
  const nameInput = document.getElementById('enroll-name');
  const phoneInput = document.getElementById('enroll-phone');
  const emailInput = document.getElementById('enroll-email');
  const cityInput = document.getElementById('enroll-city');
  const msgInput = document.getElementById('enroll-message');
  if (nameInput) nameInput.value = '';
  if (phoneInput) phoneInput.value = '';
  if (emailInput) emailInput.value = '';
  if (cityInput) {
    // Contextual city pre-filling: explicit option / page attribute first, session fallback second
    let contextualCity = options.city || '';
    try {
      if (!contextualCity && document.body) contextualCity = document.body.getAttribute('data-city-name') || '';
      if (!contextualCity && typeof NovaContact !== 'undefined' && typeof NovaContact.resolveCurrentPageContactContext === 'function') {
        const ctx = NovaContact.resolveCurrentPageContactContext();
        if (ctx && ctx.cityName) contextualCity = ctx.cityName;
      }
      if (!contextualCity) contextualCity = sessionStorage.getItem('nova_last_city_name') || '';
    } catch (e) {}
    cityInput.value = contextualCity;
  }
  if (msgInput) msgInput.value = '';

  setEnrollModalState('idle');

  // Hide floating widgets while modal is open
  document.body.classList.add('modal-open-hide-widgets');

  if (modal) {
    modal.hidden = false;
    modal.removeAttribute('hidden');
    requestAnimationFrame(() => modal.classList.add('open'));
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      document.getElementById('enroll-name')?.focus();
    }, 60);
  }
}
window.openEnrollmentModal = openEnrollmentModal;
window.openCourseEnrollModal = openEnrollmentModal;
window.openCourseEnrollment = openEnrollmentModal;

// Global Click Delegation for Enroll Now buttons & CTAs
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const trigger = e.target && typeof e.target.closest === 'function'
      ? e.target.closest('[data-action="enroll"], [data-action="open-enrollment"], .btn-open-enroll, .btn-enroll, .btn-enroll-full, .btn-showcase-enroll, [data-enroll-course]')
      : null;
    if (!trigger) return;
    const inlineOnclick = trigger.getAttribute('onclick') || '';
    if (inlineOnclick.includes('openEnrollmentModal') || inlineOnclick.includes('openCourseEnrollModal')) {
      return;
    }
    e.preventDefault();
    const cId = trigger.dataset.courseId || trigger.dataset.course || trigger.getAttribute('data-enroll-course') || '';
    const cName = trigger.dataset.courseName || trigger.dataset.name || '';
    const cAcademy = trigger.dataset.academy || '';
    const cDuration = trigger.dataset.duration || '';
    const cFee = trigger.dataset.fee || trigger.dataset.price || '';
    openEnrollmentModal(cName || cId, cAcademy, cDuration, cFee, cId);
  });
}

function closeEnrollmentModal() {
  // Invalidate any pending in-flight async callback on close
  window._currentEnrollSessionId = (window._currentEnrollSessionId || 0) + 1;
  const modal = document.getElementById('course-enrollment-modal');
  // Re-enable floating widgets
  document.body.classList.remove('modal-open-hide-widgets');

  if (modal) {
    modal.classList.remove('open');
    setTimeout(() => {
      modal.hidden = true;
      modal.setAttribute('hidden', '');
      setEnrollModalState('idle');
      document.body.style.overflow = '';
      if (window._lastActiveEnrollTrigger && typeof window._lastActiveEnrollTrigger.focus === 'function') {
        window._lastActiveEnrollTrigger.focus();
      }
    }, 280);
  }
}
window.closeEnrollmentModal = closeEnrollmentModal;

function showFieldError(fieldId, errorMsg) {
  const input = document.getElementById(fieldId);
  const errSpan = document.getElementById(`${fieldId}-error`);
  if (input) {
    input.classList.add('has-error');
    input.setAttribute('aria-invalid', 'true');
  }
  if (errSpan) {
    errSpan.textContent = errorMsg;
  }
}

function clearAllFieldErrors() {
  document.querySelectorAll('.enroll-modal-dialog .form-input').forEach(input => {
    input.classList.remove('has-error');
    input.removeAttribute('aria-invalid');
  });
  document.querySelectorAll('.enroll-modal-dialog .field-error').forEach(span => {
    span.textContent = '';
  });
}

async function handleEnrollmentSubmit(e) {
  e.preventDefault();

  const form = document.getElementById('course-enrollment-form');
  if (!form) return;

  // Prevent duplicate submissions
  if (form.dataset.submitting === 'true') {
    return;
  }

  const courseName = document.getElementById('enroll-course-display')?.value || '';
  const academyName = document.getElementById('enroll-academy-display')?.value || '';
  const category = document.getElementById('enroll-category-display')?.value || '';
  const duration = document.getElementById('enroll-duration-display')?.value || '';
  const fee = document.getElementById('enroll-fee-display')?.value || '';
  const selectedPath = document.getElementById('enroll-path-display')?.value || '';

  const nameInput = document.getElementById('enroll-name');
  const phoneInput = document.getElementById('enroll-phone');
  const emailInput = document.getElementById('enroll-email');
  const cityInput = document.getElementById('enroll-city');
  const messageInput = document.getElementById('enroll-message');

  const name = nameInput?.value.trim() || '';
  const rawPhone = phoneInput?.value.trim() || '';
  const email = emailInput?.value.trim() || '';
  const city = cityInput?.value.trim() || '';
  const userMessage = messageInput?.value.trim() || '';

  clearAllFieldErrors();
  const errDiv = document.getElementById('enroll-form-error');
  if (errDiv) {
    errDiv.textContent = '';
    errDiv.setAttribute('hidden', '');
  }

  let hasError = false;

  // 1. Full Name validation (Required, minimum 2 characters)
  if (!name || name.length < 2) {
    showFieldError('enroll-name', 'Please enter your full name.');
    hasError = true;
  }

  // 2. Mobile validation (Required Indian 10-digit number)
  let cleanPhone = rawPhone.replace(/\D/g, '');
  if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
    cleanPhone = cleanPhone.slice(2);
  } else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) {
    cleanPhone = cleanPhone.slice(1);
  }

  if (!cleanPhone || !/^[6-9]\d{9}$/.test(cleanPhone)) {
    showFieldError('enroll-phone', 'Please enter a valid 10-digit Indian mobile number.');
    hasError = true;
  }

  // 3. Email validation (Optional: validate only if entered)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showFieldError('enroll-email', 'Please enter a valid email address.');
    hasError = true;
  }

  // 4. City validation (Required, minimum 2 characters)
  if (!city || city.length < 2) {
    showFieldError('enroll-city', 'Please enter your city.');
    hasError = true;
  }

  if (hasError) {
    const firstInvalid = form.querySelector('.form-input.has-error');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  // Enter submitting state
  setEnrollModalState('submitting');
  const submissionSessionId = window._currentEnrollSessionId;

  const fullMessageDetails = [
    duration ? `Duration: ${duration}` : '',
    fee ? `Course Fee: ${fee}` : '',
    selectedPath ? `Specialization: ${selectedPath}` : '',
    userMessage ? `User Note: ${userMessage}` : ''
  ].filter(Boolean).join(' | ');

  const courseTitleFull = courseName
    ? `${courseName}${academyName ? ' (' + academyName + ')' : ''}`
    : 'Course Enrollment';

  const submitBtn = document.getElementById('enroll-submit-btn');

  let success = false;
  try {
    success = await submitNovaForm({
      form,
      submitBtn,
      loadingText: 'Submitting Enquiry...',
      formName: 'course_enrollment',
      submissionMethod: 'enrollment_modal',
      data: {
        name,
        mobile: cleanPhone,
        phone: cleanPhone,
        email,
        course: courseTitleFull,
        course_id: form.dataset.courseId || '',
        academy: academyName,
        city,
        citySlug: form.dataset.citySlug || (document.body ? (document.body.getAttribute('data-city-slug') || '') : ''),
        state: form.dataset.cityState || (document.body ? (document.body.getAttribute('data-city-state') || '') : ''),
        sourcePage: form.dataset.sourcePage || window.location.pathname,
        message: fullMessageDetails
      },
      onSuccessCallback: () => {
        // Discard if modal was closed or reopened during async fetch
        if (window._currentEnrollSessionId !== submissionSessionId) return;

        // Store in local CRM queue
        const leadData = {
          action: 'Course Enrollment Enquiry',
          timestamp: new Date().toISOString(),
          name,
          phone: cleanPhone,
          email,
          city,
          message: fullMessageDetails,
          courseName,
          academyName,
          category,
          duration,
          fee
        };
        try {
          const existing = JSON.parse(localStorage.getItem('novaskills_enquiries') || '[]');
          existing.unshift(leadData);
          localStorage.setItem('novaskills_enquiries', JSON.stringify(existing));
        } catch (err) {}

        // Populate success view description
        const successDesc = document.querySelector('#enroll-success-container .success-desc');
        if (successDesc) {
          if (selectedPath) {
            successDesc.innerHTML = `Your course enrollment enquiry for <strong>${courseName}</strong> (${selectedPath}) has been successfully submitted.<br />Our admissions team will contact you using the details provided to guide you through the syllabus, batch timings, and enrolment steps.`;
          } else {
            successDesc.innerHTML = `Your course enrollment enquiry for <strong>${courseName}</strong> has been successfully submitted.<br />Our admissions team will contact you using the details provided to guide you through the syllabus, batch timings, and enrolment steps.`;
          }
        }

        // Transition to success state
        setEnrollModalState('success');
      }
    });
  } catch (err) {
    console.error('Enquiry submission error:', err);
    success = false;
  }

  // Check if session changed while awaiting
  if (window._currentEnrollSessionId !== submissionSessionId) {
    return;
  }

  if (!success) {
    // Preserve user inputs, transition to error state
    setEnrollModalState('error', {
      message: 'Unable to submit enquiry right now. Please check your network and try again.'
    });
  }
}

function showEnrollError(msg) {
  const errDiv = document.getElementById('enroll-form-error');
  if (errDiv) {
    errDiv.textContent = msg;
    errDiv.removeAttribute('hidden');
  }
}

/* ─────────────────────────────────────────────
   MOBILE-ONLY REUSABLE SLIDER SYSTEM (≤768px)
   For Expert Faculty (.mentors-grid) & Student Stories (.testimonials-grid)
───────────────────────────────────────────── */

/* ─────────────────────────────────────────────
   GLOBAL 2-DAY FREE DEMO BOOKING SYSTEM
   Provides shared modal, eligibility checking, CRM dispatch and zero-PII tracking.
───────────────────────────────────────────── */

function isCourseDemoEligible(course) {
  if (!course) return false;
  if (typeof course.demo_available === 'boolean') return course.demo_available;
  const type = (course.course_type || course.type || course.programLevel || '').toUpperCase();
  if (['MASTER', 'PROFESSIONAL', 'SPECIALIZATION', 'FOUNDATION', 'CAREER'].some(t => type.includes(t))) {
    return true;
  }
  const price = Math.max(
    typeof course.originalPrice === 'number' ? course.originalPrice : 0,
    typeof course.price === 'number' ? course.price : parseInt(String(course.price || '').replace(/\D/g, ''), 10) || 0
  );
  if (price >= 12000) return true;
  return false;
}
window.isCourseDemoEligible = isCourseDemoEligible;

/**
 * =============================================================
 * P1-1 STANDARDISED LEAD FORMS ARCHITECTURE: FORMS A & B
 * 1. FORM A: 2-Day Free Demo Booking (Interactive Experience)
 * 2. FORM B: Free Career Counselling (1-on-1 Academic Guidance)
 * =============================================================
 */

/* ─────────────────────────────────────────────────────────────
   FORM A: 2-DAY FREE DEMO MODAL STATE & CONTROLLER
───────────────────────────────────────────────────────────── */

/**
 * 2-Day Free Demo Modal State Manager
 * States:
 *   - 'idle': Pristine form ready for user input. Success container strictly hidden.
 *   - 'submitting': Submission in progress. Submit button disabled with spinner.
 *   - 'success': Backend confirmed receipt. Form hidden, success view visible and focused.
 *   - 'error': Backend error or network failure. Form preserved (fields NOT cleared), error shown.
 */
function setDemoModalState(state, options = {}) {
  const modal = document.getElementById('demo-booking-modal');
  if (!modal) return;

  const form = document.getElementById('demo-booking-form');
  const formContainer = document.getElementById('demo-form-container');
  const successContainer = document.getElementById('demo-success-container');
  const submitBtn = document.getElementById('demo-submit-btn');
  const btnText = document.getElementById('demo-btn-text');
  const errDiv = document.getElementById('demo-form-error');

  modal.setAttribute('data-state', state);

  if (state === 'idle') {
    if (form) delete form.dataset.submitting;
    if (formContainer) {
      formContainer.removeAttribute('hidden');
      formContainer.style.display = '';
    }
    if (successContainer) {
      successContainer.setAttribute('hidden', '');
      successContainer.style.display = 'none';
    }
    if (submitBtn) {
      submitBtn.removeAttribute('disabled');
      submitBtn.disabled = false;
      if (btnText) btnText.textContent = 'Request My Free Demo →';
    }
    if (errDiv) {
      errDiv.textContent = '';
      errDiv.setAttribute('hidden', '');
      errDiv.style.display = 'none';
    }
    clearAllDemoFieldErrors();

    const dialog = modal.querySelector('.demo-modal-dialog');
    if (dialog) dialog.scrollTop = 0;
  }
  else if (state === 'submitting') {
    if (form) form.dataset.submitting = 'true';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.setAttribute('disabled', 'true');
      if (btnText) btnText.innerHTML = '<span class="btn-spinner"></span> Requesting Free Demo...';
    }
    if (errDiv) {
      errDiv.textContent = '';
      errDiv.setAttribute('hidden', '');
      errDiv.style.display = 'none';
    }
  }
  else if (state === 'success') {
    if (form) delete form.dataset.submitting;
    if (formContainer) {
      formContainer.setAttribute('hidden', '');
      formContainer.style.display = 'none';
    }
    if (successContainer) {
      successContainer.removeAttribute('hidden');
      successContainer.style.display = 'block';
      const heading = document.getElementById('demo-success-title');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus();
      }
    }
    const dialog = modal.querySelector('.demo-modal-dialog');
    if (dialog) dialog.scrollTop = 0;
  }
  else if (state === 'error') {
    if (form) delete form.dataset.submitting;
    if (submitBtn) {
      submitBtn.removeAttribute('disabled');
      submitBtn.disabled = false;
      if (btnText) btnText.textContent = 'Request My Free Demo →';
    }
    if (errDiv) {
      errDiv.textContent = options.message || 'Unable to submit demo request right now. Please check your network or call admissions directly.';
      errDiv.removeAttribute('hidden');
      errDiv.style.display = 'block';
    }
  }
}
window.setDemoModalState = setDemoModalState;

function injectDemoModalHTML() {
  if (!document.getElementById('demo-modal-critical-styles')) {
    const style = document.createElement('style');
    style.id = 'demo-modal-critical-styles';
    style.textContent = `
      .demo-modal-backdrop, .counselling-modal-backdrop {
        position: fixed !important;
        inset: 0 !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        height: 100dvh !important;
        z-index: 999999 !important;
        background: rgba(1, 23, 49, 0.88) !important;
        backdrop-filter: blur(14px) !important;
        -webkit-backdrop-filter: blur(14px) !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding: 16px !important;
        box-sizing: border-box !important;
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
        transition: opacity 0.25s ease, visibility 0.25s ease !important;
      }
      .demo-modal-backdrop.open, .counselling-modal-backdrop.open {
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: auto !important;
      }
      .demo-modal-dialog, .counselling-modal-dialog {
        background: #011731 !important;
        border: 1px solid rgba(5, 153, 168, 0.35) !important;
        border-radius: 20px !important;
        width: 100% !important;
        max-width: 580px !important;
        max-height: 90vh !important;
        max-height: 90dvh !important;
        overflow-y: auto !important;
        overflow-x: hidden !important;
        position: relative !important;
        padding: 32px 28px !important;
        box-shadow: 0 25px 60px rgba(0, 0, 0, 0.6) !important;
        box-sizing: border-box !important;
        color: #ffffff !important;
        animation: demoModalPop 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
      }
      @keyframes demoModalPop {
        from { transform: scale(0.94); opacity: 0; }
        to { transform: scale(1); opacity: 1; }
      }
      @media (max-width: 640px) {
        .demo-modal-backdrop, .counselling-modal-backdrop {
          padding: 8px !important;
          align-items: flex-end !important;
        }
        .demo-modal-dialog, .counselling-modal-dialog {
          max-height: 94vh !important;
          max-height: 94dvh !important;
          border-bottom-left-radius: 0 !important;
          border-bottom-right-radius: 0 !important;
          padding: 24px 18px !important;
        }
      }
      .demo-context-pill {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(5, 153, 168, 0.12);
        border: 1px solid rgba(5, 153, 168, 0.3);
        border-radius: 12px;
        padding: 10px 14px;
        margin-bottom: 20px;
        font-size: 0.88rem;
        color: #ffffff;
        flex-wrap: wrap;
      }
      .demo-avail-badge {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 12px;
        background: rgba(5, 153, 168, 0.25);
        color: #75d766;
        font-size: 0.75rem;
        font-weight: 700;
        margin-left: auto;
      }
      .form-help-text {
        font-size: 0.75rem;
        color: rgba(255, 255, 255, 0.7);
        margin-top: 4px;
        line-height: 1.4;
      }
    `;
    document.head.appendChild(style);
  }

  if (document.getElementById('demo-booking-modal')) return;

  const modal = document.createElement('div');
  modal.id = 'demo-booking-modal';
  modal.className = 'demo-modal-backdrop';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'demo-modal-title');
  modal.hidden = true;

  modal.innerHTML = `
    <div class="demo-modal-dialog" role="document">
      <button type="button" class="demo-modal-close" id="demo-modal-close" aria-label="Close modal">✕</button>

      <div class="demo-modal-content">
        <!-- Header -->
        <div class="demo-modal-header">
          <span class="demo-modal-badge">02 DAYS • 100% FREE</span>
          <h2 id="demo-modal-title" class="demo-modal-title">
            Book Your <span class="gradient-text">2-Day Free Demo</span>
          </h2>
          <p class="demo-modal-subtitle">
            Experience our practical teaching methodology, explore the course workflow and interact with our mentors before making your enrolment decision.
          </p>
        </div>

        <!-- Selected Context Banner (Shows if pre-selected) -->
        <div id="demo-selected-context" class="demo-context-pill" style="display:none;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <div style="flex:1;">
            <strong>Selected: </strong><span id="demo-context-text">Program</span>
          </div>
          <span class="demo-avail-badge" id="demo-avail-badge">2-Day Free Demo Available</span>
        </div>

        <!-- Form View Container -->
        <div id="demo-form-container" class="demo-form-container">
          <form id="demo-booking-form" class="demo-form" novalidate>
            <input type="hidden" id="demo-course-id" name="courseId" value="" />
            <input type="hidden" id="demo-course-name" name="courseName" value="" />
            <input type="hidden" id="demo-academy-id" name="academyId" value="" />
            <input type="hidden" id="demo-academy-name" name="academyName" value="" />
            <input type="hidden" id="demo-source-cta" name="sourceCta" value="" />
            <input type="hidden" id="demo-city-slug" name="citySlug" value="" />
            <input type="hidden" id="demo-source-page" name="sourcePage" value="" />

            <div class="demo-form-fields">
              <!-- 1. Full Name (Required) -->
              <div class="form-group" id="group-demo-name">
                <label class="form-label" for="demo-name">Full Name <span class="req">*</span></label>
                <input type="text" id="demo-name" class="form-input" placeholder="Enter your full name" autocomplete="name" required />
                <span class="field-error" id="demo-name-error" role="alert"></span>
              </div>

              <!-- 2. Mobile Number (Required) -->
              <div class="form-group" id="group-demo-phone">
                <label class="form-label" for="demo-phone">Mobile Number / WhatsApp <span class="req">*</span></label>
                <div class="phone-input-wrap">
                  <span class="phone-prefix">+91</span>
                  <input type="tel" id="demo-phone" class="form-input phone-input" placeholder="Enter 10-digit mobile number" inputmode="numeric" maxlength="10" autocomplete="tel-national" required />
                </div>
                <span class="field-error" id="demo-phone-error" role="alert"></span>
              </div>

              <!-- 3. Course Selection (Required) -->
              <div class="form-group" id="group-demo-course">
                <label class="form-label" for="demo-course-select">Course Interested In <span class="req">*</span></label>
                <select id="demo-course-select" class="form-input form-select" required>
                  <option value="">-- Choose an Eligible Program * --</option>
                </select>
                <span class="field-error" id="demo-course-error" role="alert"></span>
              </div>

              <!-- 4. Preferred Learning Mode (Optional / Contextual) -->
              <div class="form-group" id="group-demo-mode">
                <label class="form-label" for="demo-mode-select">Preferred Learning Mode <span class="opt">(Optional)</span></label>
                <select id="demo-mode-select" class="form-input form-select" onchange="var g=document.getElementById('group-demo-campus');if(g){g.hidden=this.value!=='Classroom';}">
                  <option value="Live Online">Online Live (Interactive Online Classes • Nationwide)</option>
                  <option value="Classroom">Classroom Training (at one of our campuses)</option>
                </select>
                <div class="form-help-text" id="demo-mode-help">🏢 Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar. Live online classes are available across India.</div>
                <span class="field-error" id="demo-mode-error" role="alert"></span>
              </div>

              <div class="form-group" id="group-demo-campus" hidden>
                <label class="form-label" for="demo-campus-select">Preferred Campus <span class="opt">(Optional)</span></label>
                <select id="demo-campus-select" class="form-input form-select"><option value="">Not sure — nearest campus</option>${nsCampusOptionsHtml()}</select>
              </div>

              <!-- 5. City (Optional / Contextual) -->
              <div class="form-group" id="group-demo-city">
                <label class="form-label" for="demo-city">City / Location <span class="opt">(Optional)</span></label>
                <input type="text" id="demo-city" class="form-input" placeholder="e.g., Navi Mumbai, Lucknow, Kochi" autocomplete="address-level2" />
                <span class="field-error" id="demo-city-error" role="alert"></span>
              </div>

              <!-- 5b. State / UT (Optional / Contextual) -->
              <div class="form-group" id="group-demo-state">
                <label class="form-label" for="demo-state">State / UT <span class="opt">(Optional)</span></label>
                <input type="text" id="demo-state" class="form-input" placeholder="e.g., Kerala, Karnataka, Uttar Pradesh" autocomplete="address-level1" />
                <span class="field-error" id="demo-state-error" role="alert"></span>
              </div>

              <!-- 6. Email Address (Optional) -->
              <div class="form-group" id="group-demo-email">
                <label class="form-label" for="demo-email">Email Address <span class="opt">(Optional)</span></label>
                <input type="email" id="demo-email" class="form-input" placeholder="you@example.com" autocomplete="email" />
                <span class="field-error" id="demo-email-error" role="alert"></span>
              </div>

              <!-- 7. Preferred Day or Time Window (Optional) -->
              <div class="form-group" id="group-demo-slot">
                <label class="form-label" for="demo-slot-select">Preferred Day or Time Window <span class="opt">(Optional)</span></label>
                <select id="demo-slot-select" class="form-input form-select">
                  <option value="Flexible / Any Time">Flexible / Any Available Time</option>
                  <option value="Morning Batch (10:00 AM - 1:00 PM)">Morning Batch (10:00 AM – 1:00 PM)</option>
                  <option value="Afternoon Batch (2:00 PM - 5:00 PM)">Afternoon Batch (2:00 PM – 5:00 PM)</option>
                  <option value="Evening Batch (6:00 PM - 9:00 PM)">Evening Batch (6:00 PM – 9:00 PM)</option>
                  <option value="Weekend Special Batch">Weekend Special Batch</option>
                </select>
              </div>

              <!-- 8. Additional Message (Optional) -->
              <div class="form-group" id="group-demo-message">
                <label class="form-label" for="demo-message">Additional Message <span class="opt">(Optional)</span></label>
                <textarea id="demo-message" class="form-input form-textarea" rows="2" maxlength="500" placeholder="Any specific learning goals or questions for your free demo?"></textarea>
              </div>
            </div>

            <div id="demo-form-error" class="enroll-error-msg" hidden role="alert"></div>

            <!-- Submit Button -->
            <button type="submit" class="btn btn-primary btn-submit-demo" id="demo-submit-btn">
              <span id="demo-btn-text">Request My Free Demo →</span>
            </button>

            <p class="enroll-privacy-notice" style="margin-top:12px; font-size:0.75rem; color:rgba(255,255,255,0.65); text-align:center;">
              🔒 Your details are kept confidential and used solely by admissions to schedule your free demo sessions. View our <a href="/privacy-policy/" target="_blank" style="color:var(--teal,#0599a8); text-decoration:underline;">Privacy Policy</a>.
            </p>
          </form>
        </div>

        <!-- Success View Container -->
        <div id="demo-success-container" class="demo-success-view" hidden role="status" aria-live="polite">
          <div class="success-icon-badge" aria-hidden="true">🎉</div>
          <h3 class="success-title" id="demo-success-title" tabindex="-1">Your 2-Day Free Demo Request Has Been Received</h3>
          <p class="success-desc">
            Thank you! Our admissions team will contact you to confirm course eligibility, batch availability and the demo schedule.
          </p>
          <div class="success-actions">
            <a href="/courses.html" class="btn btn-primary btn-lg">Explore All Courses</a>
            <button type="button" class="btn btn-outline btn-lg" id="demo-success-close-btn" style="color:white; border-color:rgba(255,255,255,0.4);">Close</button>
          </div>
        </div>

      </div>
    </div>
  `;

  document.body.appendChild(modal);

  // Bind close handlers
  document.getElementById('demo-modal-close')?.addEventListener('click', closeDemoModal);
  document.getElementById('demo-success-close-btn')?.addEventListener('click', closeDemoModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeDemoModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) {
      closeDemoModal();
    }
  });

  // Dynamic course select update
  document.getElementById('demo-course-select')?.addEventListener('change', (e) => {
    const selCourseVal = e.target.value;
    if (selCourseVal && typeof NovaAnalytics !== 'undefined') {
      NovaAnalytics.trackCourseSelect(selCourseVal, 'demo_form_select');
    }
    const sel = e.target;
    const opt = sel.selectedOptions[0];
    if (opt && opt.value) {
      const cId = opt.dataset.id || '';
      const cName = opt.value;
      const aName = opt.dataset.academy || '';
      const aId = opt.dataset.academyId || '';

      const cIdInput = document.getElementById('demo-course-id');
      const cNameInput = document.getElementById('demo-course-name');
      const aIdInput = document.getElementById('demo-academy-id');
      const aNameInput = document.getElementById('demo-academy-name');
      if (cIdInput) cIdInput.value = cId;
      if (cNameInput) cNameInput.value = cName;
      if (aIdInput) aIdInput.value = aId;
      if (aNameInput) aNameInput.value = aName;

      if (typeof syncDemoContextBanner === 'function') syncDemoContextBanner();
    } else {
      const cIdInput = document.getElementById('demo-course-id');
      const cNameInput = document.getElementById('demo-course-name');
      if (cIdInput) cIdInput.value = '';
      if (cNameInput) cNameInput.value = '';
      if (typeof syncDemoContextBanner === 'function') syncDemoContextBanner();
    }
  });

  document.getElementById('demo-city')?.addEventListener('input', () => {
    if (typeof syncDemoContextBanner === 'function') syncDemoContextBanner();
  });
  document.getElementById('demo-state')?.addEventListener('input', () => {
    if (typeof syncDemoContextBanner === 'function') syncDemoContextBanner();
  });

  // Bind form submit
  document.getElementById('demo-booking-form')?.addEventListener('submit', handleDemoSubmit);
}
window.injectDemoModalHTML = injectDemoModalHTML;

const ACADEMY_SLUG_TO_ID_MAP = {
  'digital-marketing': 'digital-marketing',
  'ai': 'ai',
  'design': 'design',
  'programming': 'programming',
  'no-code-web': 'no-code-web',
  'video-motion': 'video-motion',
  '3d': '3d',
  'career-freelancing': 'career-freelancing',
  'communication': 'communication',
  'kids-tech': 'kids-tech',
  'creator': 'creator',
  'office-productivity': 'office-productivity'
};

function normalizeDemoAcademyId(idOrSlug) {
  if (!idOrSlug) return '';
  const clean = String(idOrSlug).toLowerCase().trim();
  return ACADEMY_SLUG_TO_ID_MAP[clean] || clean;
}

function populateDemoCourseSelect(filterAcademyId, preselectedCourseId, preselectedCourseName) {
  const select = document.getElementById('demo-course-select');
  if (!select) return;

  const coursesList = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
    ? window.NovaCourseData.getPublishedCourses()
    : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
      ? NS_COURSES
      : ((typeof window !== 'undefined' && Array.isArray(window.NS_COURSES)) ? window.NS_COURSES : []));

  select.innerHTML = '<option value="">-- Choose an Eligible Program * --</option>';

  const normFilter = normalizeDemoAcademyId(filterAcademyId);

  const isEligible = (c) => {
    if (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.isCourseDemoEligible === 'function') {
      return window.NovaCourseData.isCourseDemoEligible(c);
    }
    if (typeof isCourseDemoEligible === 'function') {
      return isCourseDemoEligible(c);
    }
    return true;
  };

  const grouped = {};
  coursesList.forEach(c => {
    if (!isEligible(c)) return;

    const acadName = c.academy || 'Nova Skills Academy';
    const acadId = normalizeDemoAcademyId(c.academyId || '');

    if (normFilter && acadId !== normFilter && (c.academy || '').toLowerCase() !== String(filterAcademyId).toLowerCase()) {
      return;
    }
    if (!grouped[acadName]) grouped[acadName] = [];
    grouped[acadName].push(c);
  });

  if (Object.keys(grouped).length === 0) {
    coursesList.forEach(c => {
      if (!isEligible(c)) return;
      const acadName = c.academy || 'Nova Skills Academy';
      if (!grouped[acadName]) grouped[acadName] = [];
      grouped[acadName].push(c);
    });
  }

  let foundMatch = false;
  Object.keys(grouped).forEach(acad => {
    const optgroup = document.createElement('optgroup');
    optgroup.label = acad;
    grouped[acad].forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.dataset.id = c.id;
      opt.dataset.academy = c.academy;
      opt.dataset.academyId = c.academyId;
      opt.textContent = c.name;
      if (preselectedCourseId && (c.id === preselectedCourseId || c.slug === preselectedCourseId)) {
        opt.selected = true;
        foundMatch = true;
      } else if (!foundMatch && preselectedCourseName && c.name.toLowerCase() === preselectedCourseName.toLowerCase()) {
        opt.selected = true;
        foundMatch = true;
      }
      optgroup.appendChild(opt);
    });
    select.appendChild(optgroup);
  });

  if (!foundMatch && preselectedCourseName) {
    const opt = document.createElement('option');
    opt.value = preselectedCourseName;
    opt.dataset.id = preselectedCourseId || '';
    opt.dataset.academy = filterAcademyId || '';
    opt.textContent = preselectedCourseName;
    opt.selected = true;
    select.prepend(opt);
  }
}

function syncDemoContextBanner() {
  const contextDiv = document.getElementById('demo-selected-context');
  const contextText = document.getElementById('demo-context-text');
  if (!contextDiv || !contextText) return;
  const cName = document.getElementById('demo-course-name')?.value || document.getElementById('demo-course-select')?.value || '';
  const aName = document.getElementById('demo-academy-name')?.value || '';
  const cityVal = document.getElementById('demo-city')?.value?.trim() || '';
  const stateVal = document.getElementById('demo-state')?.value?.trim() || '';
  const locStr = [cityVal, stateVal].filter(Boolean).join(', ');
  const parts = [];
  if (cName) parts.push(cName + (aName ? ' (' + aName + ')' : ''));
  else if (aName) parts.push(aName);
  if (locStr) parts.push(locStr + ' • Live Online');
  if (parts.length > 0) {
    contextText.textContent = parts.join(' — ');
    contextDiv.style.display = 'flex';
  } else {
    contextDiv.style.display = 'none';
  }
}

function openDemoModal(arg1, arg2, arg3, arg4) {
  injectDemoModalHTML();

  window._currentDemoSessionId = (window._currentDemoSessionId || 0) + 1;
  window._lastActiveDemoTrigger = document.activeElement;

  let courseId = '';
  let courseName = '';
  let academyId = '';
  let academyName = '';
  let sourceCta = '';
  let city = '';
  let citySlug = '';
  let state = '';
  let sourcePage = '';

  if (typeof arg1 === 'object' && arg1 !== null) {
    courseId = arg1.courseId || arg1.id || arg1.slug || '';
    courseName = arg1.courseName || arg1.name || arg1.title || '';
    academyId = arg1.academyId || '';
    academyName = arg1.academyName || arg1.academy || '';
    sourceCta = arg1.sourceCta || arg1.source || '';
    city = arg1.city || '';
    citySlug = arg1.citySlug || '';
    state = arg1.state || '';
    sourcePage = arg1.sourcePage || '';
  } else {
    courseName = typeof arg1 === 'string' ? arg1 : '';
    academyName = typeof arg2 === 'string' ? arg2 : '';
    courseId = typeof arg3 === 'string' ? arg3 : '';
    sourceCta = typeof arg4 === 'string' ? arg4 : '';
  }

  if (!courseId && !courseName) {
    if (typeof currentCourse !== 'undefined' && currentCourse && currentCourse.name) {
      courseId = currentCourse.id || '';
      courseName = currentCourse.name || '';
      academyName = currentCourse.academy || '';
      academyId = currentCourse.academyId || '';
    } else if (typeof course !== 'undefined' && course && course.name) {
      courseId = course.id || '';
      courseName = course.name || '';
      academyName = course.academy || '';
      academyId = course.academyId || '';
    }
  }

  if (!academyId && !academyName && !courseId) {
    if (typeof currentAcademy !== 'undefined' && currentAcademy) {
      academyId = currentAcademy.id || currentAcademy.slug || '';
      academyName = currentAcademy.name || '';
    }
  }

  const coursesList = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
    ? window.NovaCourseData.getPublishedCourses()
    : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
      ? NS_COURSES
      : ((typeof window !== 'undefined' && Array.isArray(window.NS_COURSES)) ? window.NS_COURSES : []));

  let matchedCourse = null;
  if (courseId || courseName) {
    matchedCourse = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getCourseById === 'function'
      ? (window.NovaCourseData.getCourseById(courseId) || window.NovaCourseData.getCourseById(courseName))
      : null)
      || coursesList.find(c => (courseId && (c.id === courseId || c.slug === courseId)) || (courseName && c.name.toLowerCase() === courseName.toLowerCase()));
    if (matchedCourse) {
      courseId = matchedCourse.id;
      courseName = matchedCourse.name;
      if (!academyName) academyName = matchedCourse.academy || '';
      if (!academyId) academyId = matchedCourse.academyId || '';
    }
  }

  const demoForm = document.getElementById('demo-booking-form');
  if (demoForm) {
    delete demoForm.dataset.currentLeadId;
    delete demoForm.dataset.isFetching;
    delete demoForm.dataset.submitting;
    demoForm.reset?.();
  }
  clearAllDemoFieldErrors();

  const modal = document.getElementById('demo-booking-modal');
  const courseIdInput = document.getElementById('demo-course-id');
  const courseNameInput = document.getElementById('demo-course-name');
  const academyIdInput = document.getElementById('demo-academy-id');
  const academyNameInput = document.getElementById('demo-academy-name');
  const sourceCtaInput = document.getElementById('demo-source-cta');
  const citySlugInput = document.getElementById('demo-city-slug');
  const sourcePageInput = document.getElementById('demo-source-page');

  populateDemoCourseSelect(academyId, courseId, courseName);

  if (!city && document.body) city = document.body.getAttribute('data-city-name') || '';
  if (!citySlug && document.body) citySlug = document.body.getAttribute('data-city-slug') || '';
  if (!state && document.body) state = document.body.getAttribute('data-city-state') || '';
  if (!sourcePage) sourcePage = window.location.pathname;
  if (!city) {
    try { city = sessionStorage.getItem('nova_last_city_name') || ''; } catch (e) {}
  }

  if (courseIdInput) courseIdInput.value = courseId;
  if (courseNameInput) courseNameInput.value = courseName;
  if (academyIdInput) academyIdInput.value = academyId;
  if (academyNameInput) academyNameInput.value = academyName;
  if (sourceCtaInput) sourceCtaInput.value = sourceCta;
  if (citySlugInput) citySlugInput.value = citySlug;
  if (sourcePageInput) sourcePageInput.value = sourcePage;

  const nameInput = document.getElementById('demo-name');
  const phoneInput = document.getElementById('demo-phone');
  const modeSelect = document.getElementById('demo-mode-select');
  const cityInput = document.getElementById('demo-city');
  const stateInput = document.getElementById('demo-state');
  const emailInput = document.getElementById('demo-email');
  const slotSelect = document.getElementById('demo-slot-select');
  const msgInput = document.getElementById('demo-message');

  if (nameInput) nameInput.value = '';
  if (phoneInput) phoneInput.value = '';
  if (modeSelect) modeSelect.selectedIndex = 0;
  (function () { var g = document.getElementById('group-demo-campus'); var s = document.getElementById('demo-campus-select'); if (g) g.hidden = true; if (s) s.selectedIndex = 0; })();
  if (cityInput) cityInput.value = city;
  if (stateInput) stateInput.value = state;
  if (emailInput) emailInput.value = '';
  if (slotSelect) slotSelect.selectedIndex = 0;
  if (msgInput) msgInput.value = '';

  syncDemoContextBanner();
  setDemoModalState('idle');
  NovaAnalytics.attachFormStartListener(document.getElementById('demo-booking-form'), 'demo_booking', { course_id: courseId, academy_id: academyId, city_slug: citySlug, state: state });

  document.body.classList.add('modal-open-hide-widgets');

  if (modal) {
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('open'));
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      try {
        document.getElementById('demo-name')?.focus({ preventScroll: true });
      } catch (e) {
        document.getElementById('demo-name')?.focus();
      }
    }, 60);
  }
}
window.openDemoModal = openDemoModal;
window.openFreeDemoModal = openDemoModal;

function closeDemoModal() {
  window._currentDemoSessionId = (window._currentDemoSessionId || 0) + 1;
  const modal = document.getElementById('demo-booking-modal');
  document.body.classList.remove('modal-open-hide-widgets');

  if (modal) {
    modal.classList.remove('open');
    setTimeout(() => {
      modal.hidden = true;
      setDemoModalState('idle');
      document.body.style.overflow = '';
      if (window._lastActiveDemoTrigger && typeof window._lastActiveDemoTrigger.focus === 'function') {
        try {
          window._lastActiveDemoTrigger.focus({ preventScroll: true });
        } catch (e) {
          window._lastActiveDemoTrigger.focus();
        }
      }
    }, 280);
  }
}
window.closeDemoModal = closeDemoModal;

function showDemoFieldError(fieldId, errorMsg) {
  const input = document.getElementById(fieldId);
  const errSpan = document.getElementById(fieldId.replace('-select', '') + '-error');
  if (input) {
    input.classList.add('has-error');
    input.setAttribute('aria-invalid', 'true');
  }
  if (errSpan) {
    errSpan.textContent = errorMsg;
  }
}

function clearAllDemoFieldErrors() {
  document.querySelectorAll('.demo-modal-dialog .form-input').forEach(input => {
    input.classList.remove('has-error');
    input.removeAttribute('aria-invalid');
  });
  document.querySelectorAll('.demo-modal-dialog .field-error').forEach(span => {
    span.textContent = '';
  });
}

async function handleDemoSubmit(e) {
  e.preventDefault();

  const form = document.getElementById('demo-booking-form');
  if (!form) return;

  if (form.dataset.submitting === 'true') {
    return;
  }

  clearAllDemoFieldErrors();
  const errDiv = document.getElementById('demo-form-error');
  if (errDiv) {
    errDiv.textContent = '';
    errDiv.setAttribute('hidden', '');
  }

  const nameInput = document.getElementById('demo-name');
  const phoneInput = document.getElementById('demo-phone');
  const courseSelect = document.getElementById('demo-course-select');
  const modeSelect = document.getElementById('demo-mode-select');
  const cityInput = document.getElementById('demo-city');
  const emailInput = document.getElementById('demo-email');
  const slotSelect = document.getElementById('demo-slot-select');
  const messageInput = document.getElementById('demo-message');

  const name = nameInput?.value || '';
  const rawPhone = phoneInput?.value || '';
  const selectedCourse = courseSelect?.value || '';
  const learningMode = modeSelect?.value || 'Live Online';
  const city = cityInput?.value || '';
  const email = emailInput?.value || '';
  const preferredSlot = slotSelect?.value || 'Flexible / Any Time';
  const userMessage = messageInput?.value || '';

  let hasError = false;
  const validator = (typeof window !== 'undefined' && window.NovaFormValidator) ? window.NovaFormValidator : null;

  // 1. Full Name validation (Required)
  const vName = validator ? validator.validateFullName(name) : { valid: name.trim().length >= 2, message: 'Please enter your full name.', value: name.trim() };
  if (!vName.valid) {
    showDemoFieldError('demo-name', vName.message);
    hasError = true;
  }

  // 2. Mobile validation (Required Indian 10-digit number)
  const vPhone = validator ? validator.validateMobile(rawPhone) : { valid: rawPhone.replace(/\D/g, '').length >= 10, message: 'Please enter a valid 10-digit Indian mobile number.', value: rawPhone.replace(/\D/g, '') };
  if (!vPhone.valid) {
    showDemoFieldError('demo-phone', vPhone.message);
    hasError = true;
  }

  // 3. Course selection validation (Required)
  const vCourse = validator ? validator.validateCourse(selectedCourse, true) : { valid: Boolean(selectedCourse.trim()), message: 'Please select a course for your free demo.', value: selectedCourse.trim() };
  if (!vCourse.valid) {
    showDemoFieldError('demo-course-select', vCourse.message);
    hasError = true;
  }

  // 4. Learning Mode validation
  if (!learningMode) {
    showDemoFieldError('demo-mode-select', 'Please choose your preferred learning mode.');
    hasError = true;
  }

  // 5. Email validation (Optional)
  const vEmail = validator ? validator.validateEmail(email, false) : { valid: true, value: email.trim() };
  if (!vEmail.valid) {
    showDemoFieldError('demo-email', vEmail.message);
    hasError = true;
  }

  if (hasError) {
    const firstInvalid = form.querySelector('.form-input.has-error');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  setDemoModalState('submitting');
  const submissionSessionId = window._currentDemoSessionId;

  const selectedOpt = courseSelect?.selectedOptions?.[0];
  const academyName = selectedOpt?.dataset?.academy || document.getElementById('demo-academy-name')?.value || '';
  const courseId = selectedOpt?.dataset?.id || document.getElementById('demo-course-id')?.value || '';
  const sourceCta = document.getElementById('demo-source-cta')?.value || '';
  const stateVal = document.getElementById('demo-state')?.value?.trim() || (document.body ? (document.body.getAttribute('data-city-state') || '') : '');
  const citySlug = document.getElementById('demo-city-slug')?.value || (document.body ? (document.body.getAttribute('data-city-slug') || '') : '');
  const sourcePage = document.getElementById('demo-source-page')?.value || window.location.pathname;

  const demoCampus = nsSelectedCampus('demo-campus-select', learningMode); const demoCampusId = demoCampus.id;
  const demoNotes = [
    'LEAD TYPE: free_demo',
    `Course: ${selectedCourse}${courseId ? ' (ID: ' + courseId + ')' : ''}`,
    academyName ? `Academy: ${academyName}` : '',
    `Learning Mode: ${learningMode}`,
    demoCampus.label ? `Campus: ${demoCampus.label}` : '',
    `Preferred Time: ${preferredSlot}`,
    city ? `City: ${city.trim()}` : '',
    stateVal ? `State: ${stateVal}` : '',
    `Source Page: ${sourcePage}`,
    sourceCta ? `Source CTA: ${sourceCta}` : '',
    userMessage ? `User Note: ${userMessage.trim()}` : ''
  ].filter(Boolean).join(' | ');

  const submitBtn = document.getElementById('demo-submit-btn');

  let success = false;
  try {
    success = await submitNovaForm({
      form,
      submitBtn,
      loadingText: 'Requesting Free Demo...',
      formName: 'free_demo',
      submissionMethod: 'demo_modal',
      data: {
        name: vName.value,
        mobile: vPhone.value,
        phone: vPhone.value,
        email: vEmail.value,
        course: `[FREE DEMO] ${selectedCourse}${academyName ? ' (' + academyName + ')' : ''}`,
        city: city.trim(),
        citySlug,
        state: stateVal,
        sourcePage,
        message: demoNotes,
        lead_type: 'free_demo',
        formType: 'demo_booking',
        learning_mode: learningMode,
        campus: demoCampusId,
        course_id: courseId,
        academy: academyName
      },
      onSuccessCallback: () => {
        if (window._currentDemoSessionId !== submissionSessionId) return;

        // Note: Authoritative conversion measured via generate_lead with form_type=demo_booking

        const successDesc = document.querySelector('#demo-success-container .success-desc');
        if (successDesc) {
          successDesc.innerHTML = `Thank you, <strong>${vName.value}</strong>! Your 2-Day Free Demo request has been received. Our admissions team will contact you to confirm course eligibility, batch availability and the demo schedule.`;
        }

        setDemoModalState('success');
      }
    });
  } catch (err) {
    console.error('Demo request submission error:', err);
    success = false;
  }

  if (window._currentDemoSessionId !== submissionSessionId) {
    return;
  }

  if (!success) {
    setDemoModalState('error', {
      message: 'Unable to submit demo request right now. Please check your network or contact admissions via WhatsApp (+91 9695904440).'
    });
  }
}

/* ─────────────────────────────────────────────────────────────
   FORM B: FREE CAREER COUNSELLING MODAL & STATE CONTROLLER
   Standardised Reusable Component for 1-on-1 Academic Guidance
───────────────────────────────────────────────────────────── */

function setCounsellingModalState(state, options = {}) {
  const modal = document.getElementById('career-counselling-modal');
  if (!modal) return;

  const form = document.getElementById('counselling-booking-form');
  const formContainer = document.getElementById('counselling-form-container');
  const successContainer = document.getElementById('counselling-success-container');
  const submitBtn = document.getElementById('counselling-modal-submit-btn');
  const btnText = document.getElementById('counselling-modal-btn-text');
  const errDiv = document.getElementById('counselling-form-error');

  modal.setAttribute('data-state', state);

  if (state === 'idle') {
    if (form) delete form.dataset.submitting;
    if (formContainer) {
      formContainer.removeAttribute('hidden');
      formContainer.style.display = '';
    }
    if (successContainer) {
      successContainer.setAttribute('hidden', '');
      successContainer.style.display = 'none';
    }
    if (submitBtn) {
      submitBtn.removeAttribute('disabled');
      submitBtn.disabled = false;
      if (btnText) btnText.textContent = 'Book My Free Counselling Session →';
    }
    if (errDiv) {
      errDiv.textContent = '';
      errDiv.setAttribute('hidden', '');
      errDiv.style.display = 'none';
    }
    clearAllCounsellingFieldErrors();

    const dialog = modal.querySelector('.counselling-modal-dialog');
    if (dialog) dialog.scrollTop = 0;
  }
  else if (state === 'submitting') {
    if (form) form.dataset.submitting = 'true';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.setAttribute('disabled', 'true');
      if (btnText) btnText.innerHTML = '<span class="btn-spinner"></span> Booking Session...';
    }
    if (errDiv) {
      errDiv.textContent = '';
      errDiv.setAttribute('hidden', '');
      errDiv.style.display = 'none';
    }
  }
  else if (state === 'success') {
    if (form) delete form.dataset.submitting;
    if (formContainer) {
      formContainer.setAttribute('hidden', '');
      formContainer.style.display = 'none';
    }
    if (successContainer) {
      successContainer.removeAttribute('hidden');
      successContainer.style.display = 'block';
      const heading = document.getElementById('counselling-success-title');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus();
      }
    }
    const dialog = modal.querySelector('.counselling-modal-dialog');
    if (dialog) dialog.scrollTop = 0;
  }
  else if (state === 'error') {
    if (form) delete form.dataset.submitting;
    if (submitBtn) {
      submitBtn.removeAttribute('disabled');
      submitBtn.disabled = false;
      if (btnText) btnText.textContent = 'Book My Free Counselling Session →';
    }
    if (errDiv) {
      errDiv.textContent = options.message || 'Unable to submit your counselling request right now. Please check your network and try again.';
      errDiv.removeAttribute('hidden');
      errDiv.style.display = 'block';
    }
  }
}
window.setCounsellingModalState = setCounsellingModalState;

function injectCounsellingModalHTML() {
  if (document.getElementById('career-counselling-modal')) return;

  injectDemoModalHTML(); // Ensure critical styles are attached

  const modal = document.createElement('div');
  modal.id = 'career-counselling-modal';
  modal.className = 'demo-modal-backdrop counselling-modal-backdrop';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'counselling-modal-title');
  modal.hidden = true;

  modal.innerHTML = `
    <div class="demo-modal-dialog counselling-modal-dialog" role="document">
      <button type="button" class="demo-modal-close" id="counselling-modal-close" aria-label="Close modal">✕</button>

      <div class="demo-modal-content">
        <!-- Header -->
        <div class="demo-modal-header">
          <span class="demo-modal-badge">1-ON-1 CAREER GUIDANCE</span>
          <h2 id="counselling-modal-title" class="demo-modal-title">
            Book a Free <span class="gradient-text">Career Counselling Session</span>
          </h2>
          <p class="demo-modal-subtitle">
            Speak with our academic counsellors to understand the right course, curriculum, fees and learning format for your goals.
          </p>
        </div>

        <!-- Selected Context Banner (Shows if pre-selected) -->
        <div id="counselling-selected-context" class="demo-context-pill" style="display:none;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          <div>
            <strong>Context: </strong><span id="counselling-context-text">Career Pathway Guidance</span>
          </div>
        </div>

        <!-- Form View Container -->
        <div id="counselling-form-container" class="demo-form-container">
          <form id="counselling-booking-form" class="demo-form" novalidate>
            <input type="hidden" id="counselling-course-id" name="courseId" value="" />
            <input type="hidden" id="counselling-course-name" name="courseName" value="" />
            <input type="hidden" id="counselling-academy-id" name="academyId" value="" />
            <input type="hidden" id="counselling-academy-name" name="academyName" value="" />
            <input type="hidden" id="counselling-source-cta" name="sourceCta" value="" />
            <input type="hidden" id="counselling-city-slug" name="citySlug" value="" />
            <input type="hidden" id="counselling-source-page" name="sourcePage" value="" />

            <div class="demo-form-fields">
              <!-- 1. Full Name (Required) -->
              <div class="form-group" id="group-counselling-name">
                <label class="form-label" for="counselling-name">Full Name <span class="req">*</span></label>
                <input type="text" id="counselling-name" class="form-input" placeholder="Enter your full name" autocomplete="name" required />
                <span class="field-error" id="counselling-name-error" role="alert"></span>
              </div>

              <!-- 2. Mobile Number (Required) -->
              <div class="form-group" id="group-counselling-phone">
                <label class="form-label" for="counselling-phone">Mobile Number / WhatsApp <span class="req">*</span></label>
                <div class="phone-input-wrap">
                  <span class="phone-prefix">+91</span>
                  <input type="tel" id="counselling-phone" class="form-input phone-input" placeholder="Enter 10-digit mobile number" inputmode="numeric" maxlength="10" autocomplete="tel-national" required />
                </div>
                <span class="field-error" id="counselling-phone-error" role="alert"></span>
              </div>

              <!-- 3. Course Interest (Optional) -->
              <div class="form-group" id="group-counselling-course">
                <label class="form-label" for="counselling-course-select">Course Interest <span class="opt">(Optional)</span></label>
                <select id="counselling-course-select" class="form-input form-select">
                  <option value="not-sure">🎯 Not Sure — Help Me Choose a Course</option>
                </select>
                <span class="field-error" id="counselling-course-error" role="alert"></span>
              </div>

              <!-- 4. Preferred Learning Mode (Optional) -->
              <div class="form-group" id="group-counselling-mode">
                <label class="form-label" for="counselling-mode-select">Preferred Learning Mode <span class="opt">(Optional)</span></label>
                <select id="counselling-mode-select" class="form-input form-select" onchange="var g=document.getElementById('group-counselling-campus');if(g){g.hidden=this.value!=='Classroom';}">
                  <option value="Flexible / Need Advice">Flexible / Need Advice from Counsellor</option>
                  <option value="Live Online">Online Live (Interactive Online Classes • Nationwide)</option>
                  <option value="Classroom">Classroom Training (at one of our campuses)</option>
                </select>
                <div class="form-help-text" id="counselling-mode-help">🏢 Classroom training is available at our campuses in Navi Mumbai (Ulwe and Vashi), Lucknow and Siddharth Nagar. Live online classes are available across India.</div>
                <span class="field-error" id="counselling-mode-error" role="alert"></span>
              </div>

              <div class="form-group" id="group-counselling-campus" hidden>
                <label class="form-label" for="counselling-campus-select">Preferred Campus <span class="opt">(Optional)</span></label>
                <select id="counselling-campus-select" class="form-input form-select"><option value="">Not sure — nearest campus</option>${nsCampusOptionsHtml()}</select>
              </div>

              <!-- 5. City / Location (Optional) -->
              <div class="form-group" id="group-counselling-city">
                <label class="form-label" for="counselling-city">City / Location <span class="opt">(Optional)</span></label>
                <input type="text" id="counselling-city" class="form-input" placeholder="e.g., Navi Mumbai, Lucknow, Kochi" autocomplete="address-level2" />
                <span class="field-error" id="counselling-city-error" role="alert"></span>
              </div>

              <!-- 5b. State / UT (Optional) -->
              <div class="form-group" id="group-counselling-state">
                <label class="form-label" for="counselling-state">State / UT <span class="opt">(Optional)</span></label>
                <input type="text" id="counselling-state" class="form-input" placeholder="e.g., Kerala, Karnataka, Uttar Pradesh" autocomplete="address-level1" />
                <span class="field-error" id="counselling-state-error" role="alert"></span>
              </div>

              <!-- 6. Email Address (Optional) -->
              <div class="form-group" id="group-counselling-email">
                <label class="form-label" for="counselling-email">Email Address <span class="opt">(Optional)</span></label>
                <input type="email" id="counselling-email" class="form-input" placeholder="you@example.com" autocomplete="email" />
                <span class="field-error" id="counselling-email-error" role="alert"></span>
              </div>

              <!-- 7. Career Goal or Specific Question (Optional) -->
              <div class="form-group" id="group-counselling-message">
                <label class="form-label" for="counselling-message">Career Goal or Specific Question <span class="opt">(Optional)</span></label>
                <textarea id="counselling-message" class="form-input form-textarea" rows="2" maxlength="500" placeholder="e.g., Switching careers from non-tech, guidance on fees & EMI, placement eligibility..."></textarea>
              </div>
            </div>

            <div id="counselling-form-error" class="enroll-error-msg" hidden role="alert"></div>

            <!-- Submit Button -->
            <button type="submit" class="btn btn-primary btn-submit-counselling" id="counselling-modal-submit-btn">
              <span id="counselling-modal-btn-text">Book My Free Counselling Session →</span>
            </button>

            <p class="enroll-privacy-notice" style="margin-top:12px; font-size:0.75rem; color:rgba(255,255,255,0.65); text-align:center;">
              🔒 Your details are kept confidential and used solely by our academic counsellors to guide your career path. View our <a href="/privacy-policy/" target="_blank" style="color:var(--teal,#0599a8); text-decoration:underline;">Privacy Policy</a>.
            </p>
          </form>
        </div>

        <!-- Success View Container -->
        <div id="counselling-success-container" class="demo-success-view" hidden role="status" aria-live="polite">
          <div class="success-icon-badge" aria-hidden="true">🎉</div>
          <h3 class="success-title" id="counselling-success-title" tabindex="-1">Your Counselling Request Has Been Received</h3>
          <p class="success-desc">
            Thank you! Your counselling request has been received. Our admissions team will contact you to understand your goals and help you choose an appropriate learning pathway.
          </p>
          <div class="success-actions">
            <a href="/courses.html" class="btn btn-primary btn-lg">Explore All Courses</a>
            <button type="button" class="btn btn-outline btn-lg" id="counselling-success-close-btn" style="color:white; border-color:rgba(255,255,255,0.4);">Close</button>
          </div>
        </div>

      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById('counselling-modal-close')?.addEventListener('click', closeCounsellingModal);
  document.getElementById('counselling-success-close-btn')?.addEventListener('click', closeCounsellingModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeCounsellingModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) {
      closeCounsellingModal();
    }
  });

  document.getElementById('counselling-course-select')?.addEventListener('change', (e) => {
    const selCourseVal = e.target.value;
    if (selCourseVal && typeof NovaAnalytics !== 'undefined') {
      NovaAnalytics.trackCourseSelect(selCourseVal, 'counselling_form_select');
    }
    const sel = e.target;
    const opt = sel.selectedOptions[0];
    const contextDiv = document.getElementById('counselling-selected-context');
    const contextText = document.getElementById('counselling-context-text');
    const cIdInput = document.getElementById('counselling-course-id');
    const cNameInput = document.getElementById('counselling-course-name');
    const aIdInput = document.getElementById('counselling-academy-id');
    const aNameInput = document.getElementById('counselling-academy-name');

    if (opt && opt.value && opt.value !== 'not-sure') {
      const cId = opt.dataset.id || '';
      const cName = opt.value;
      const aName = opt.dataset.academy || '';
      const aId = opt.dataset.academyId || '';

      if (cIdInput) cIdInput.value = cId;
      if (cNameInput) cNameInput.value = cName;
      if (aIdInput) aIdInput.value = aId;
      if (aNameInput) aNameInput.value = aName;

      if (typeof syncCounsellingContextBanner === 'function') syncCounsellingContextBanner();
    } else {
      if (cIdInput) cIdInput.value = '';
      if (cNameInput) cNameInput.value = '';
      if (aIdInput) aIdInput.value = '';
      if (aNameInput) aNameInput.value = '';
      if (typeof syncCounsellingContextBanner === 'function') syncCounsellingContextBanner();
    }
  });

  document.getElementById('counselling-city')?.addEventListener('input', () => {
    if (typeof syncCounsellingContextBanner === 'function') syncCounsellingContextBanner();
  });
  document.getElementById('counselling-state')?.addEventListener('input', () => {
    if (typeof syncCounsellingContextBanner === 'function') syncCounsellingContextBanner();
  });

  document.getElementById('counselling-booking-form')?.addEventListener('submit', handleCounsellingSubmit);
}
window.injectCounsellingModalHTML = injectCounsellingModalHTML;

function populateCounsellingCourseSelect(filterAcademyId, preselectedCourseId, preselectedCourseName) {
  const select = document.getElementById('counselling-course-select');
  if (!select) return;

  const coursesList = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getPublishedCourses === 'function')
    ? window.NovaCourseData.getPublishedCourses()
    : ((typeof NS_COURSES !== 'undefined' && Array.isArray(NS_COURSES))
      ? NS_COURSES
      : ((typeof window !== 'undefined' && Array.isArray(window.NS_COURSES)) ? window.NS_COURSES : []));

  select.innerHTML = '<option value="not-sure">🎯 Not Sure — Help Me Choose a Course</option>';

  const grouped = {};
  coursesList.forEach(c => {
    const acadName = c.academy || 'Nova Skills Academy';
    if (!grouped[acadName]) grouped[acadName] = [];
    grouped[acadName].push(c);
  });

  let foundMatch = false;
  Object.keys(grouped).forEach(acad => {
    const optgroup = document.createElement('optgroup');
    optgroup.label = acad;
    grouped[acad].forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.dataset.id = c.id;
      opt.dataset.academy = c.academy;
      opt.dataset.academyId = c.academyId;
      opt.textContent = c.name;
      if (preselectedCourseId && (c.id === preselectedCourseId || c.slug === preselectedCourseId)) {
        opt.selected = true;
        foundMatch = true;
      } else if (!foundMatch && preselectedCourseName && c.name.toLowerCase() === preselectedCourseName.toLowerCase()) {
        opt.selected = true;
        foundMatch = true;
      }
      optgroup.appendChild(opt);
    });
    select.appendChild(optgroup);
  });

  if (!foundMatch && preselectedCourseName && preselectedCourseName !== 'not-sure') {
    const opt = document.createElement('option');
    opt.value = preselectedCourseName;
    opt.dataset.id = preselectedCourseId || '';
    opt.dataset.academy = filterAcademyId || '';
    opt.textContent = preselectedCourseName;
    opt.selected = true;
    select.prepend(opt);
  }
}

function syncCounsellingContextBanner() {
  const contextDiv = document.getElementById('counselling-selected-context');
  const contextText = document.getElementById('counselling-context-text');
  if (!contextDiv || !contextText) return;
  const cName = document.getElementById('counselling-course-name')?.value || '';
  const aName = document.getElementById('counselling-academy-name')?.value || '';
  const cityVal = document.getElementById('counselling-city')?.value?.trim() || '';
  const stateVal = document.getElementById('counselling-state')?.value?.trim() || '';
  const locStr = [cityVal, stateVal].filter(Boolean).join(', ');
  const parts = [];
  if (cName && cName !== 'not-sure') parts.push(cName + (aName ? ' (' + aName + ')' : ''));
  else if (aName) parts.push(aName + ' — Academic Guidance');
  else parts.push('Career Pathway Guidance');
  if (locStr) parts.push(locStr);
  if (cName || aName || locStr) {
    contextText.textContent = parts.join(' — ');
    contextDiv.style.display = 'flex';
  } else {
    contextDiv.style.display = 'none';
  }
}

function openCounsellingModal(arg1, arg2, arg3, arg4) {
  injectCounsellingModalHTML();

  window._currentCounsellingSessionId = (window._currentCounsellingSessionId || 0) + 1;
  window._lastActiveCounsellingTrigger = document.activeElement;

  let courseId = '';
  let courseName = '';
  let academyId = '';
  let academyName = '';
  let sourceCta = '';
  let city = '';
  let citySlug = '';
  let state = '';
  let sourcePage = '';

  if (typeof arg1 === 'object' && arg1 !== null) {
    courseId = arg1.courseId || arg1.id || arg1.slug || '';
    courseName = arg1.courseName || arg1.name || arg1.title || '';
    academyId = arg1.academyId || '';
    academyName = arg1.academyName || arg1.academy || '';
    sourceCta = arg1.sourceCta || arg1.source || '';
    city = arg1.city || '';
    citySlug = arg1.citySlug || '';
    state = arg1.state || '';
    sourcePage = arg1.sourcePage || '';
  } else {
    courseName = typeof arg1 === 'string' ? arg1 : '';
    academyName = typeof arg2 === 'string' ? arg2 : '';
    courseId = typeof arg3 === 'string' ? arg3 : '';
    sourceCta = typeof arg4 === 'string' ? arg4 : '';
  }

  if (courseId || courseName) {
    const matched = (typeof window !== 'undefined' && window.NovaCourseData && typeof window.NovaCourseData.getCourseById === 'function'
      ? (window.NovaCourseData.getCourseById(courseId) || window.NovaCourseData.getCourseById(courseName))
      : null);
    if (matched) {
      courseId = matched.id;
      courseName = matched.name;
      if (!academyName) academyName = matched.academy || '';
      if (!academyId) academyId = matched.academyId || '';
    }
  }

  const counsellingForm = document.getElementById('counselling-booking-form');
  if (counsellingForm) {
    delete counsellingForm.dataset.currentLeadId;
    delete counsellingForm.dataset.isFetching;
    delete counsellingForm.dataset.submitting;
    counsellingForm.reset?.();
  }
  clearAllCounsellingFieldErrors();

  if (!city && document.body) city = document.body.getAttribute('data-city-name') || '';
  if (!citySlug && document.body) citySlug = document.body.getAttribute('data-city-slug') || '';
  if (!state && document.body) state = document.body.getAttribute('data-city-state') || '';
  if (!sourcePage) sourcePage = window.location.pathname;
  if (!city) {
    try { city = sessionStorage.getItem('nova_last_city_name') || ''; } catch (e) {}
  }

  const modal = document.getElementById('career-counselling-modal');
  const courseIdInput = document.getElementById('counselling-course-id');
  const courseNameInput = document.getElementById('counselling-course-name');
  const academyIdInput = document.getElementById('counselling-academy-id');
  const academyNameInput = document.getElementById('counselling-academy-name');
  const sourceCtaInput = document.getElementById('counselling-source-cta');
  const citySlugInput = document.getElementById('counselling-city-slug');
  const sourcePageInput = document.getElementById('counselling-source-page');

  populateCounsellingCourseSelect(academyId, courseId, courseName);

  if (courseIdInput) courseIdInput.value = courseId;
  if (courseNameInput) courseNameInput.value = courseName;
  if (academyIdInput) academyIdInput.value = academyId;
  if (academyNameInput) academyNameInput.value = academyName;
  if (sourceCtaInput) sourceCtaInput.value = sourceCta;
  if (citySlugInput) citySlugInput.value = citySlug;
  if (sourcePageInput) sourcePageInput.value = sourcePage;

  const nameInput = document.getElementById('counselling-name');
  const phoneInput = document.getElementById('counselling-phone');
  const modeSelect = document.getElementById('counselling-mode-select');
  const cityInput = document.getElementById('counselling-city');
  const stateInput = document.getElementById('counselling-state');
  const emailInput = document.getElementById('counselling-email');
  const msgInput = document.getElementById('counselling-message');

  if (nameInput) nameInput.value = '';
  if (phoneInput) phoneInput.value = '';
  if (modeSelect) modeSelect.selectedIndex = 0;
  (function () { var g = document.getElementById('group-counselling-campus'); var s = document.getElementById('counselling-campus-select'); if (g) g.hidden = true; if (s) s.selectedIndex = 0; })();
  if (cityInput) cityInput.value = city;
  if (stateInput) stateInput.value = state;
  if (emailInput) emailInput.value = '';
  if (msgInput) msgInput.value = '';

  syncCounsellingContextBanner();
  setCounsellingModalState('idle');
  NovaAnalytics.attachFormStartListener(document.getElementById('counselling-booking-form'), 'career_counselling', { course_id: courseId, academy_id: academyId, city_slug: citySlug, state: state });

  document.body.classList.add('modal-open-hide-widgets');

  if (modal) {
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('open'));
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      try {
        document.getElementById('counselling-name')?.focus({ preventScroll: true });
      } catch (e) {
        document.getElementById('counselling-name')?.focus();
      }
    }, 60);
  }
}
window.openCounsellingModal = openCounsellingModal;
window.openCareerCounsellingModal = openCounsellingModal;
window.openConsultationPopup = openCounsellingModal;
window.openConsultationModal = openCounsellingModal;

function closeCounsellingModal() {
  window._currentCounsellingSessionId = (window._currentCounsellingSessionId || 0) + 1;
  const modal = document.getElementById('career-counselling-modal');
  document.body.classList.remove('modal-open-hide-widgets');

  if (modal) {
    modal.classList.remove('open');
    setTimeout(() => {
      modal.hidden = true;
      setCounsellingModalState('idle');
      document.body.style.overflow = '';
      if (window._lastActiveCounsellingTrigger && typeof window._lastActiveCounsellingTrigger.focus === 'function') {
        try {
          window._lastActiveCounsellingTrigger.focus({ preventScroll: true });
        } catch (e) {
          window._lastActiveCounsellingTrigger.focus();
        }
      }
    }, 280);
  }
}
window.closeCounsellingModal = closeCounsellingModal;

function showCounsellingFieldError(fieldId, errorMsg) {
  const input = document.getElementById(fieldId);
  const errSpan = document.getElementById(fieldId.replace('-select', '') + '-error');
  if (input) {
    input.classList.add('has-error');
    input.setAttribute('aria-invalid', 'true');
  }
  if (errSpan) {
    errSpan.textContent = errorMsg;
  }
}

function clearAllCounsellingFieldErrors() {
  document.querySelectorAll('.counselling-modal-dialog .form-input').forEach(input => {
    input.classList.remove('has-error');
    input.removeAttribute('aria-invalid');
  });
  document.querySelectorAll('.counselling-modal-dialog .field-error').forEach(span => {
    span.textContent = '';
  });
}

async function handleCounsellingSubmit(e) {
  e.preventDefault();

  const form = document.getElementById('counselling-booking-form');
  if (!form) return;

  if (form.dataset.submitting === 'true') {
    return;
  }

  clearAllCounsellingFieldErrors();
  const errDiv = document.getElementById('counselling-form-error');
  if (errDiv) {
    errDiv.textContent = '';
    errDiv.setAttribute('hidden', '');
  }

  const nameInput = document.getElementById('counselling-name');
  const phoneInput = document.getElementById('counselling-phone');
  const courseSelect = document.getElementById('counselling-course-select');
  const modeSelect = document.getElementById('counselling-mode-select');
  const cityInput = document.getElementById('counselling-city');
  const emailInput = document.getElementById('counselling-email');
  const messageInput = document.getElementById('counselling-message');

  const name = nameInput?.value || '';
  const rawPhone = phoneInput?.value || '';
  const selectedCourse = courseSelect?.value || 'not-sure';
  const learningMode = modeSelect?.value || 'Flexible / Need Advice';
  const city = cityInput?.value || '';
  const email = emailInput?.value || '';
  const userMessage = messageInput?.value || '';

  let hasError = false;
  const validator = (typeof window !== 'undefined' && window.NovaFormValidator) ? window.NovaFormValidator : null;

  // 1. Full Name validation (Required)
  const vName = validator ? validator.validateFullName(name) : { valid: name.trim().length >= 2, message: 'Please enter your full name.', value: name.trim() };
  if (!vName.valid) {
    showCounsellingFieldError('counselling-name', vName.message);
    hasError = true;
  }

  // 2. Mobile validation (Required Indian 10-digit number)
  const vPhone = validator ? validator.validateMobile(rawPhone) : { valid: rawPhone.replace(/\D/g, '').length >= 10, message: 'Please enter a valid 10-digit Indian mobile number.', value: rawPhone.replace(/\D/g, '') };
  if (!vPhone.valid) {
    showCounsellingFieldError('counselling-phone', vPhone.message);
    hasError = true;
  }

  // 3. Email validation (Optional)
  const vEmail = validator ? validator.validateEmail(email, false) : { valid: true, value: email.trim() };
  if (!vEmail.valid) {
    showCounsellingFieldError('counselling-email', vEmail.message);
    hasError = true;
  }

  if (hasError) {
    const firstInvalid = form.querySelector('.form-input.has-error');
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  setCounsellingModalState('submitting');
  const submissionSessionId = window._currentCounsellingSessionId;

  const selectedOpt = courseSelect?.selectedOptions?.[0];
  const academyName = selectedOpt?.dataset?.academy || document.getElementById('counselling-academy-name')?.value || '';
  const courseId = selectedOpt?.dataset?.id || document.getElementById('counselling-course-id')?.value || '';
  const sourceCta = document.getElementById('counselling-source-cta')?.value || '';
  const stateVal = document.getElementById('counselling-state')?.value?.trim() || (document.body ? (document.body.getAttribute('data-city-state') || '') : '');
  const citySlug = document.getElementById('counselling-city-slug')?.value || (document.body ? (document.body.getAttribute('data-city-slug') || '') : '');
  const sourcePage = document.getElementById('counselling-source-page')?.value || window.location.pathname;

  const cleanCourseDisplay = (selectedCourse === 'not-sure' || !selectedCourse)
    ? 'Not Sure — Help Me Choose a Course'
    : selectedCourse;

  const counsellingCampus = nsSelectedCampus('counselling-campus-select', learningMode); const counsellingCampusId = counsellingCampus.id;
  const counsellingNotes = [
    'LEAD TYPE: free_consultation',
    `Course Interest: ${cleanCourseDisplay}${courseId ? ' (ID: ' + courseId + ')' : ''}`,
    academyName ? `Academy: ${academyName}` : '',
    `Learning Mode: ${learningMode}`,
    counsellingCampus.label ? `Campus: ${counsellingCampus.label}` : '',
    city ? `City: ${city.trim()}` : '',
    stateVal ? `State: ${stateVal}` : '',
    `Source Page: ${sourcePage}`,
    sourceCta ? `Source CTA: ${sourceCta}` : '',
    userMessage ? `Career Goal / Question: ${userMessage.trim()}` : ''
  ].filter(Boolean).join(' | ');

  const submitBtn = document.getElementById('counselling-modal-submit-btn');

  let success = false;
  try {
    success = await submitNovaForm({
      form,
      submitBtn,
      loadingText: 'Booking Session...',
      formName: 'career_counselling',
      submissionMethod: 'counselling_modal',
      data: {
        name: vName.value,
        mobile: vPhone.value,
        phone: vPhone.value,
        email: vEmail.value,
        course: (selectedCourse === 'not-sure' || !selectedCourse)
          ? '[CAREER COUNSELLING] Not Sure — Help Me Choose'
          : `[CAREER COUNSELLING] ${selectedCourse}${academyName ? ' (' + academyName + ')' : ''}`,
        city: city.trim(),
        citySlug,
        state: stateVal,
        sourcePage,
        message: counsellingNotes,
        lead_type: 'free_consultation',
        formType: 'career_counselling',
        learning_mode: learningMode,
        campus: counsellingCampusId,
        course_id: courseId,
        academy: academyName
      },
      onSuccessCallback: () => {
        if (window._currentCounsellingSessionId !== submissionSessionId) return;

        // Note: Authoritative conversion measured via generate_lead with form_type=career_counselling

        const successDesc = document.querySelector('#counselling-success-container .success-desc');
        if (successDesc) {
          successDesc.innerHTML = `Thank you, <strong>${vName.value}</strong>! Your counselling request has been received. Our admissions team will contact you to understand your goals and help you choose an appropriate learning pathway.`;
        }

        setCounsellingModalState('success');
      }
    });
  } catch (err) {
    console.error('Counselling request submission error:', err);
    success = false;
  }

  if (window._currentCounsellingSessionId !== submissionSessionId) {
    return;
  }

  if (!success) {
    setCounsellingModalState('error', {
      message: 'Unable to submit your counselling request right now. Please check your network or contact admissions via WhatsApp (+91 9695904440).'
    });
  }
}


function createMobileSlider(trackEl) {
  if (!trackEl || trackEl.dataset.sliderInitialized === 'true') return;
  const cards = Array.from(trackEl.children);
  if (cards.length === 0) return;

  trackEl.dataset.sliderInitialized = 'true';
  trackEl.classList.add('mobile-slider-active');

  // Create Dots Container
  const dotsNav = document.createElement('div');
  dotsNav.className = 'mobile-slider-dots';

  cards.forEach((_, idx) => {
    const dot = document.createElement('button');
    dot.className = `mobile-slider-dot ${idx === 0 ? 'active' : ''}`;
    dot.setAttribute('aria-label', `Go to slide ${idx + 1}`);
    dot.addEventListener('click', () => {
      const cardWidth = trackEl.clientWidth + 16;
      trackEl.scrollTo({ left: idx * cardWidth, behavior: 'smooth' });
    });
    dotsNav.appendChild(dot);
  });

  trackEl.parentNode.insertBefore(dotsNav, trackEl.nextSibling);

  // Active Dot Scroll Observer
  let isUserInteracting = false;
  let autoplayTimer = null;

  function updateActiveDot() {
    const scrollPos = trackEl.scrollLeft;
    const cardWidth = trackEl.clientWidth || 1;
    const activeIndex = Math.round(scrollPos / cardWidth);
    const dots = dotsNav.querySelectorAll('.mobile-slider-dot');
    dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === activeIndex);
    });
  }

  trackEl.addEventListener('scroll', updateActiveDot, { passive: true });

  // Autoplay Logic (every 5.5s)
  function startAutoplay() {
    stopAutoplay();
    autoplayTimer = setInterval(() => {
      if (isUserInteracting || window.innerWidth > 768) return;
      const cardWidth = trackEl.clientWidth;
      const activeIndex = Math.round(trackEl.scrollLeft / (cardWidth || 1));
      let nextIndex = activeIndex + 1;
      if (nextIndex >= cards.length) nextIndex = 0;

      trackEl.scrollTo({ left: nextIndex * cardWidth, behavior: 'smooth' });
    }, 5500);
  }

  function stopAutoplay() {
    if (autoplayTimer) {
      clearInterval(autoplayTimer);
      autoplayTimer = null;
    }
  }

  // Pause on user interaction
  function pauseUserTouch() {
    isUserInteracting = true;
    stopAutoplay();
  }

  function resumeUserTouch() {
    setTimeout(() => {
      isUserInteracting = false;
      startAutoplay();
    }, 4000);
  }

  trackEl.addEventListener('touchstart', pauseUserTouch, { passive: true });
  trackEl.addEventListener('touchend', resumeUserTouch, { passive: true });
  trackEl.addEventListener('mouseenter', pauseUserTouch);
  trackEl.addEventListener('mouseleave', resumeUserTouch);

  startAutoplay();
}

function initAllMobileSliders() {
  if (window.innerWidth <= 768) {
    // A grid can opt out with data-no-slider (the homepage does: brief rule 'no autoplay' and no late layout shift).
    const tracks = document.querySelectorAll('.mentors-grid, .testimonials-grid:not([data-no-slider])');
    if ('IntersectionObserver' in window) {
      const sliderObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            createMobileSlider(entry.target);
            sliderObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: '400px 0px' });
      tracks.forEach(track => sliderObserver.observe(track));
    } else {
      tracks.forEach(track => createMobileSlider(track));
    }
  }
}

if (typeof window !== 'undefined') {
  window.NovaGlobalHeader = {
    getCurrentPage,
    buildAnnouncementBarHTML,
    buildNavLinksHTML,
    buildHeaderHTML,
    initNavBehaviour,
    initAnnouncementBar
  };
}

/* ─────────────────────────────────────────────
   GLOBAL STUDENT PROJECT CASE STUDY MODAL SYSTEM (P1-5)
───────────────────────────────────────────── */

function injectProjectModalHTML() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('project-case-study-modal')) return;

  const modalHtml = `
  <div class="project-modal-backdrop" id="project-case-study-modal" role="dialog" aria-modal="true" aria-labelledby="project-modal-title" hidden>
    <div class="project-modal-dialog">
      <button type="button" class="project-modal-close" id="project-modal-close-btn" aria-label="Close Case Study" onclick="closeProjectModal()">✕</button>
      <div class="project-modal-body" id="project-modal-body">
        <!-- Content dynamically injected -->
      </div>
    </div>
  </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHtml);

  const modal = document.getElementById('project-case-study-modal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeProjectModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const m = document.getElementById('project-case-study-modal');
      if (m && !m.hidden) closeProjectModal();
    }
  });
}
if (typeof window !== 'undefined') window.injectProjectModalHTML = injectProjectModalHTML;

function openProjectModal(projectId) {
  if (typeof document === 'undefined') return;
  injectProjectModalHTML();

  let project = null;
  if (typeof NovaCredibility !== 'undefined' && typeof NovaCredibility.getProjectById === 'function') {
    project = NovaCredibility.getProjectById(projectId);
  }
  if (!project && typeof window !== 'undefined' && window.NS_STUDENT_PROJECTS && Array.isArray(window.NS_STUDENT_PROJECTS.projects)) {
    project = window.NS_STUDENT_PROJECTS.projects.find(p => p.projectId === projectId);
  }

  // Fallback defaults if data not loaded
  const fallbackProjects = {
    'proj-dm-01': {
      title: 'Multichannel Growth & GA4 Analytics Dashboard',
      academyName: 'Digital Marketing & Growth Academy',
      courseName: 'AI Digital Marketing Specialist',
      courseId: 'dm-professional',
      displayLabel: 'Example Portfolio Project',
      media: {
        cardImage: '/images/projects/dm-professional/ns-proj-dm-analytics-dashboard-card-640w.png',
        desktopImage: '/images/projects/dm-professional/ns-proj-dm-analytics-dashboard-desktop-1024w.png',
        alt: 'Multichannel Performance Marketing & GA4 Analytics Dashboard'
      },
      caseStudy: {
        problem: 'Direct-to-consumer and business-to-business brands often struggle to connect multi-channel ad spend across Meta and Google with verified bottom-funnel conversions and revenue in Google Analytics 4.',
        solution: 'Developed an end-to-end performance marketing framework combining structured campaign UTM naming conventions, customized Meta and Google Search campaigns, server-side GA4 custom event tracking, and an automated client reporting dashboard.',
        deliverables: 'Complete multi-channel media plan with target audience personas, ad copy variants, live GA4 conversion tracking container, and Looker Studio performance dashboard.'
      },
      tools: ['Google Ads', 'Meta Ads Manager', 'GA4 Analytics', 'Google Tag Manager', 'Looker Studio', 'SEMrush']
    },
    'proj-fs-01': {
      title: 'Enterprise Multi-Tenant Cloud SaaS Web Architecture',
      academyName: 'Programming & Web Development Academy',
      courseName: 'AI-Assisted Full Stack Web Development',
      courseId: 'fullstack-foundation',
      displayLabel: 'Example Portfolio Project',
      media: {
        cardImage: '/images/projects/fullstack-foundation/ns-proj-fs-saas-capstone-card-640w.png',
        desktopImage: '/images/projects/fullstack-foundation/ns-proj-fs-saas-capstone-desktop-1024w.png',
        alt: 'Enterprise Multi-Tenant Cloud SaaS Web Architecture'
      },
      caseStudy: {
        problem: 'Modern SaaS applications require high uptime, isolated multi-tenant organization workspaces, granular role-based permissions (RBAC), and low-latency API responses under concurrent user loads.',
        solution: 'Architected and deployed a production-grade full-stack web application featuring React 19, TypeScript, Node.js REST API endpoints, PostgreSQL database schema with indexing, and secure JWT authentication.',
        deliverables: 'Live cloud-deployed SaaS web application, modular GitHub repository with unit/integration test coverage, database migration scripts, and interactive API documentation.'
      },
      tools: ['React 19', 'Node.js', 'TypeScript', 'PostgreSQL', 'Tailwind CSS', 'Docker', 'Vite']
    },
    'proj-gd-01': {
      title: 'Commercial Vector Brand Identity System and Stationery Kit',
      academyName: 'Visual Design & UI/UX Academy',
      courseName: 'Graphic Design Professional',
      courseId: 'graphic-design-pro',
      displayLabel: 'Example Portfolio Project',
      media: {
        cardImage: '/images/projects/graphic-design-pro/ns-proj-gd-brand-identity-card-640w.png',
        desktopImage: '/images/projects/graphic-design-pro/ns-proj-gd-brand-identity-desktop-1024w.png',
        alt: 'Commercial Vector Brand Identity System and Stationery Kit'
      },
      caseStudy: {
        problem: 'Emerging lifestyle and hospitality ventures need a distinct, cohesive brand identity system that scales seamlessly from small digital social avatars to massive physical commercial packaging.',
        solution: 'Created a comprehensive brand identity including responsive primary and secondary logos, a defined color palette with WCAG accessibility contrast compliance, custom typography pairings, and tactile print dielines.',
        deliverables: '36-page comprehensive Brand Style Guide PDF, vector stationery suite (business cards, letterhead, envelopes), retail packaging mockups, and digital asset library.'
      },
      tools: ['Adobe Photoshop', 'Adobe Illustrator', 'Figma', 'Vector Systems', 'Print Production']
    },
    'proj-nc-01': {
      title: 'Webflow Client-First Directory and Dynamic CMS Architecture',
      academyName: 'No-Code & Modern Web Academy',
      courseName: 'No-Code Web & App Development Pro',
      courseId: 'nocode-web-pro',
      displayLabel: 'Example Portfolio Project',
      media: {
        cardImage: '/images/projects/nocode-web-pro/ns-proj-nc-webflow-clientfirst-card-640w.png',
        desktopImage: '/images/projects/nocode-web-pro/ns-proj-nc-webflow-clientfirst-desktop-1024w.png',
        alt: 'Webflow Client-First Directory and Dynamic CMS Architecture'
      },
      caseStudy: {
        problem: 'Businesses frequently need rapid web application prototypes and search-optimized listing platforms without enduring multi-month custom software engineering lifecycles.',
        solution: 'Engineered an accessible, high-performance web platform utilizing the Finsweet Client-First CSS system in Webflow, dynamic relational CMS collections, multi-facet search filtering, and Zapier automated lead intake.',
        deliverables: 'Fully responsive production Webflow website with custom CMS database architecture, dynamic search and filter engine, 95+ Google PageSpeed score, and automated CRM intake.'
      },
      tools: ['Webflow', 'Finsweet Client-First', 'Zapier', 'Relume Library', 'Figma']
    }
  };

  const p = project || fallbackProjects[projectId] || fallbackProjects['proj-dm-01'];
  const modal = document.getElementById('project-case-study-modal');
  const body = document.getElementById('project-modal-body');

  if (!modal || !body) return;

  const toolsHtml = (p.tools || []).map(t => `<span class="project-modal-tool-tag">${t}</span>`).join('');
  const imgPath = (p.media && (p.media.desktopImage || p.media.cardImage)) || '/images/projects/dm-professional/ns-proj-dm-analytics-dashboard-card-640w.png';
  const imgAlt = (p.media && p.media.alt) || p.title;

  body.innerHTML = `
    <div class="project-modal-header">
      <span class="project-modal-badge">${p.displayLabel || 'Example Portfolio Project'}</span>
      <h3 id="project-modal-title" class="project-modal-title">${p.title}</h3>
      <div class="project-modal-meta">
        <span>🏛️ ${p.academyName || 'Nova Skills Academy'}</span>
        <span>•</span>
        <span>🎓 ${p.courseName || 'Professional Course'}</span>
      </div>
    </div>

    <div class="project-modal-img-container">
      <img src="${imgPath}" alt="${imgAlt}" loading="lazy" decoding="async" class="project-modal-hero-img" />
    </div>

    <div class="project-modal-case-body">
      <div class="project-modal-section">
        <h4 class="project-modal-subtitle">🎯 Project Brief &amp; Challenge</h4>
        <p>${p.caseStudy ? p.caseStudy.problem : ''}</p>
      </div>

      <div class="project-modal-section">
        <h4 class="project-modal-subtitle">💡 Practical Execution &amp; Approach</h4>
        <p>${p.caseStudy ? p.caseStudy.solution : ''}</p>
      </div>

      <div class="project-modal-section">
        <h4 class="project-modal-subtitle">📁 Verified Deliverable</h4>
        <p class="project-modal-deliverable"><strong>Deliverable:</strong> ${p.caseStudy ? p.caseStudy.deliverables : ''}</p>
      </div>

      <div class="project-modal-section">
        <h4 class="project-modal-subtitle">🛠️ Tools &amp; Technologies Mastered</h4>
        <div class="project-modal-tools-list">
          ${toolsHtml}
        </div>
      </div>
    </div>

    <div class="project-modal-actions">
      <a href="/course-detail.html?id=${encodeURIComponent(p.courseId || '')}" class="btn btn-primary" onclick="closeProjectModal()">View Related Course Curriculum →</a>
      <button type="button" class="btn btn-outline" onclick="closeProjectModal()">Close Case Study</button>
    </div>
  `;

  modal.hidden = false;
  requestAnimationFrame(() => {
    modal.classList.add('open');
  });
  document.body.style.overflow = 'hidden';
}
if (typeof window !== 'undefined') window.openProjectModal = openProjectModal;

function closeProjectModal() {
  const modal = document.getElementById('project-case-study-modal');
  if (!modal) return;
  modal.classList.remove('open');
  setTimeout(() => {
    modal.hidden = true;
    document.body.style.overflow = '';
  }, 250);
}
if (typeof window !== 'undefined') window.closeProjectModal = closeProjectModal;

function bootSharedComponents() {
  injectComponents();

  if (typeof NovaContact !== 'undefined' && typeof NovaContact.updateDynamicContactLinks === 'function') {
    NovaContact.updateDynamicContactLinks();
  }

  // Immediate interactive header, announcement bar & scroll bindings (zero delay)
  initScrollProgress();
  initNavBehaviour();
  initAnnouncementBar();
  initYearAuto();
  if (typeof window !== 'undefined' && window.NovaSkillsData && typeof window.NovaSkillsData.hydrateDOM === 'function') {
    window.NovaSkillsData.hydrateDOM();
  }

  // Defer secondary enhancements & modals to idle time
  if ('requestIdleCallback' in window) {
    requestIdleCallback(() => {
      if (typeof injectEnrollmentModalHTML === 'function') injectEnrollmentModalHTML();
      if (typeof injectDemoModalHTML === 'function') injectDemoModalHTML();
      if (typeof injectCounsellingModalHTML === 'function') injectCounsellingModalHTML();
      if (typeof injectProjectModalHTML === 'function') injectProjectModalHTML();
    });
  } else {
    setTimeout(() => {
      if (typeof injectEnrollmentModalHTML === 'function') injectEnrollmentModalHTML();
      if (typeof injectDemoModalHTML === 'function') injectDemoModalHTML();
      if (typeof injectCounsellingModalHTML === 'function') injectCounsellingModalHTML();
      if (typeof injectProjectModalHTML === 'function') injectProjectModalHTML();
    }, 1500);
  }

  const postDomInit = () => {
    initConsultationPopup();
    initWhatsAppDelay();
    initGA4ClickTracking();
    initScrollReveal();
    initCounters();
    initAllMobileSliders();
  };

  if ('requestIdleCallback' in window) {
    requestIdleCallback(postDomInit, { timeout: 1500 });
  } else {
    requestAnimationFrame(postDomInit);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootSharedComponents);
} else {
  bootSharedComponents();
}

window.addEventListener('resize', () => {
  initAllMobileSliders();
});
