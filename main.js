/* ============================================================
   NOVA SKILLS – Main & Homepage Interactive Controller
   2026 | Premium Education Institute
   ============================================================ */

'use strict';

// ===== INITIALIZATION =====
function initInteractiveModules() {
  initCanonicalCounts();
  initCourseFilter();
  initFAQ();
  initFormSubmission();
  initProgressiveDisclosure();
  initHomeStickyBar();
  initMarquee();
  initVideoFacades();
  initDeferredBackgrounds();
}

if ('requestIdleCallback' in window) {
  requestIdleCallback(initInteractiveModules, { timeout: 2500 });
} else {
  setTimeout(initInteractiveModules, 300);
}

// ===== DYNAMIC CANONICAL COUNTS & HOMEPAGE COURSE HYDRATION =====
function initCanonicalCounts() {
  const api = window.NovaCourseData || window.NovaSkillsData;
  if (!api) return;

  api.hydrateDOM();

  const academiesCount = api.getTotalAcademiesCount();
  const coursesCount = api.getTotalCoursesCount();

  const academiesCard = document.querySelector('.stat-card #stat-academies')?.closest('.stat-card') ||
                        document.querySelector('.stat-card[data-count="12"]');
  if (academiesCard) {
    academiesCard.setAttribute('data-count', academiesCount);
  }

  const coursesCard = document.querySelector('.stat-card #stat-courses')?.closest('.stat-card') ||
                      document.querySelector('.stat-card[data-stat="courses"]') ||
                      document.querySelector('.stat-card[data-count="109"]');
  if (coursesCard) {
    coursesCard.setAttribute('data-count', coursesCount);
  }

  // Hydrate academy cards counts & starting prices from canonical records
  document.querySelectorAll('[data-academy-course-badge]').forEach(el => {
    const acadId = el.getAttribute('data-academy-course-badge');
    if (acadId) {
      el.textContent = `${api.getAcademyCourseCount(acadId)} Courses`;
    }
  });

  document.querySelectorAll('[data-academy-price-badge]').forEach(el => {
    const acadId = el.getAttribute('data-academy-price-badge');
    if (acadId) {
      const startFee = api.getAcademyStartingPrice(acadId);
      if (startFee) {
        el.textContent = `From ${api.formatPriceINR(startFee)}`;
      }
    }
  });

  // Hydrate homepage featured course cards by stable course ID
  document.querySelectorAll('#courses-grid .course-card[data-course-id]').forEach(card => {
    const cid = card.getAttribute('data-course-id');
    const c = api.getCourseById(cid);
    if (!c) return;
    const durBadge = card.querySelector('.course-duration-badge');
    if (durBadge) durBadge.textContent = c.duration;
    const titleLink = card.querySelector('.course-title a');
    if (titleLink) {
      titleLink.textContent = c.name;
      titleLink.setAttribute('href', api.getCourseDetailUrl(c.id));
    }
    const priceCur = card.querySelector('.price-current');
    if (priceCur) priceCur.textContent = api.formatPriceINR(c.price);
    const priceOrig = card.querySelector('.price-original');
    if (priceOrig && c.offer_active && c.originalPrice > c.price) {
      priceOrig.textContent = api.formatPriceINR(c.originalPrice);
    }
  });

  // Update view all courses button if present
  const viewAllBtn = document.getElementById('view-all-courses');
  if (viewAllBtn) {
    viewAllBtn.innerHTML = `View All <span class="canonical-courses-count">${coursesCount}+</span> Courses`;
  }
}

// ===== COURSE FILTER =====
function initCourseFilter() {
  const tabs = document.querySelectorAll('.course-tab');
  const courseCards = document.querySelectorAll('.course-card');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');

      const filter = tab.dataset.filter;

      courseCards.forEach((card, index) => {
        const category = card.dataset.category;
        const matches = filter === 'all' || category === filter;

        if (matches) {
          card.style.display = 'flex';
          card.style.flexDirection = 'column';
          card.style.opacity = '0';
          card.style.transform = 'scale(0.95) translateY(10px)';
          card.style.transition = 'opacity 0.3s ease, transform 0.3s ease';

          setTimeout(() => {
            card.style.opacity = '1';
            card.style.transform = 'scale(1) translateY(0)';
          }, index * 60);
        } else {
          card.style.opacity = '0';
          card.style.transform = 'scale(0.95)';
          setTimeout(() => {
            card.style.display = 'none';
          }, 200);
        }
      });
    });
  });
}

// ===== FAQ ACCORDION =====
function initFAQ() {
  const faqItems = document.querySelectorAll('.faq-item');

  faqItems.forEach(item => {
    const question = item.querySelector('.faq-question');
    const answer = item.querySelector('.faq-answer');

    if (!question || !answer) return;

    question.addEventListener('click', () => {
      const isExpanded = question.getAttribute('aria-expanded') === 'true';

      faqItems.forEach(otherItem => {
        if (otherItem !== item) {
          const otherQuestion = otherItem.querySelector('.faq-question');
          const otherAnswer = otherItem.querySelector('.faq-answer');

          if (otherQuestion && otherAnswer) {
            otherQuestion.setAttribute('aria-expanded', 'false');
            otherAnswer.hidden = true;
          }
        }
      });

      if (isExpanded) {
        question.setAttribute('aria-expanded', 'false');
        answer.hidden = true;
      } else {
        question.setAttribute('aria-expanded', 'true');
        answer.hidden = false;
        answer.style.animation = 'fadeInUp 0.3s ease forwards';
      }
    });
  });
}

// ===== COUNSELLING FORM SUBMISSION =====
// ===== PROGRESSIVE DISCLOSURE (phones) =====
// A button with data-disclose="#grid" collapses that grid's *-more items on phones (CSS: html:not(.no-js) .is-collapsed > .x-more).
// Everything stays in the HTML; without JavaScript the button stays hidden and every item is visible. Expanding moves focus to
// the first revealed item so keyboard and screen-reader users land on the new content. Deep links into a collapsed item
// (e.g. /#goal-creator) expand the grid first so the fragment target is visible.
function initProgressiveDisclosure() {
  const buttons = Array.from(document.querySelectorAll('.disclose-btn[data-disclose]'));
  if (!buttons.length) return;
  const mq = window.matchMedia('(max-width: 640px)');
  const moreSelector = '.goal-card-more, .featured-more, .academy-more, .project-more, .testimonial-more, .faq-more';
  const setState = (btn, target, expanded) => {
    target.classList.toggle('is-collapsed', !expanded);
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    btn.textContent = expanded ? (btn.dataset.discloseLabelClose || 'Show fewer') : (btn.dataset.discloseLabelOpen || 'Show more');
  };
  const applyViewport = () => {
    buttons.forEach((btn) => {
      const target = document.querySelector(btn.dataset.disclose);
      if (!target) return;
      if (mq.matches) {
        btn.hidden = false;
        if (!btn.dataset.discloseReady) { btn.dataset.discloseReady = 'true'; setState(btn, target, false); }
      } else {
        btn.hidden = true; target.classList.remove('is-collapsed');
        delete btn.dataset.discloseReady;
      }
    });
  };
  buttons.forEach((btn) => {
    const target = document.querySelector(btn.dataset.disclose);
    if (!target) return;
    btn.addEventListener('click', () => {
      const expanded = btn.getAttribute('aria-expanded') !== 'true';
      setState(btn, target, expanded);
      if (expanded) {
        const first = target.querySelector(moreSelector);
        if (first) {
          const focusable = first.matches('a, button, [tabindex]') ? first : first.querySelector('a, button, summary, [tabindex]');
          if (focusable) { focusable.focus({ preventScroll: true }); }
          first.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      } else {
        btn.focus();
      }
    });
  });
  // a fragment that points inside a collapsed grid expands it
  const revealHash = () => {
    if (!location.hash || !mq.matches) return;
    let el = null; try { el = document.querySelector(location.hash); } catch (e) { return; }
    if (!el) return;
    buttons.forEach((btn) => { const target = document.querySelector(btn.dataset.disclose); if (target && target.classList.contains('is-collapsed') && target.contains(el)) setState(btn, target, true); });
  };
  applyViewport(); revealHash();
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', applyViewport); else if (typeof mq.addListener === 'function') mq.addListener(applyViewport);
  window.addEventListener('hashchange', revealHash);
}

function initFormSubmission() {
  const form = document.getElementById('counselling-form');
  if (!form) return;

  // Phase 06.6: the campus select only matters for classroom learners
  const campusGroup = document.getElementById('home-campus-group');
  form.querySelectorAll('input[name="learning_mode"]').forEach((r) => r.addEventListener('change', () => { if (campusGroup) campusGroup.hidden = r.value !== 'Classroom' || !r.checked; }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    ['full-name', 'phone', 'email'].forEach(clearFormError);
    const submitBtn = form.querySelector('#counselling-submit');
    const nameEl = document.getElementById('full-name');
    const phoneEl = document.getElementById('phone');
    const emailEl = document.getElementById('email');
    const courseEl = document.getElementById('course-interest');

    const name = nameEl ? nameEl.value : '';
    const phone = phoneEl ? phoneEl.value : '';
    const email = emailEl ? emailEl.value : '';

    const validator = (typeof window !== 'undefined' && window.NovaFormValidator) ? window.NovaFormValidator : null;

    const vName = validator ? validator.validateFullName(name) : { valid: name.trim().length >= 2, message: 'Please enter your full name.', value: name.trim() };
    if (!vName.valid) {
      showFormError('full-name', vName.message);
      return;
    }

    const vPhone = validator ? validator.validateMobile(phone) : { valid: phone.replace(/\D/g, '').length >= 10, message: 'Please enter a valid 10-digit Indian mobile number.', value: phone.replace(/\D/g, '') };
    if (!vPhone.valid) {
      showFormError('phone', vPhone.message);
      return;
    }

    const vEmail = validator ? validator.validateEmail(email, false) : { valid: true, value: email.trim() };
    if (!vEmail.valid) {
      showFormError('email', vEmail.message);
      return;
    }

    const noteEl = document.getElementById('message');

    const note = noteEl ? noteEl.value.trim().slice(0, 600) : '';

    const rawCourse = courseEl ? (courseEl.options[courseEl.selectedIndex]?.text || courseEl.value) : '';
    const course = (!rawCourse || rawCourse.includes('Not Sure'))
      ? '[CAREER COUNSELLING] Not Sure — Help Me Choose'
      : `[CAREER COUNSELLING] ${rawCourse}`;

    if (typeof submitNovaForm === 'function') {
      await submitNovaForm({
        form,
        submitBtn,
        loadingText: 'Booking Session...',
        formName: 'career_counselling',
        submissionMethod: 'inline_counselling_form',
        data: {
          name: vName.value,
          mobile: vPhone.value,
          phone: vPhone.value,
          email: vEmail.value,
          course: course,
          learning_mode: (form.querySelector('input[name="learning_mode"]:checked') || {}).value || 'Live Online',
          campus: (function () { const m = (form.querySelector('input[name="learning_mode"]:checked') || {}).value; const s = document.getElementById('home-campus'); return (m === 'Classroom' && s && s.value) ? s.value : ''; })(),
          formType: 'career_counselling',
          lead_type: 'free_consultation',
          message: `LEAD TYPE: free_consultation | Course Interest: ${rawCourse}${(function () { const m = (form.querySelector('input[name="learning_mode"]:checked') || {}).value || 'Live Online'; const s = document.getElementById('home-campus'); const o = s && s.options[s.selectedIndex]; return ' | Learning Mode: ' + m + (m === 'Classroom' && o && s.value ? ' | Campus: ' + o.text : ''); })()} | Source: Homepage inline counselling section${note ? ' | Note: ' + note : ''}`
        }
      });
    }
  });
}

function showFormError(fieldId, message) {
  const field = document.getElementById(fieldId);
  if (!field) return;
  const errorId = fieldId + '-error';
  let note = document.getElementById(errorId);
  if (!note) {
    note = document.createElement('p');
    note.id = errorId;
    note.className = 'field-error';
    note.setAttribute('role', 'alert');
    const group = field.closest('.form-group') || field.parentNode;
    group.appendChild(note);
  }
  note.textContent = message || 'Please check this field.';
  note.hidden = false;
  const extras = field.closest('details');
  if (extras && !extras.open) extras.open = true;
  field.setAttribute('aria-invalid', 'true');
  const described = (field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  if (!described.includes(errorId)) field.setAttribute('aria-describedby', described.concat(errorId).join(' '));
  field.classList.add('has-error');
  field.style.borderColor = 'rgba(239, 68, 68, 0.7)';
  field.focus();
  field.addEventListener('input', () => clearFormError(fieldId), { once: true });
}

function clearFormError(fieldId) {
  const field = document.getElementById(fieldId);
  if (!field) return;
  const note = document.getElementById(fieldId + '-error');
  if (note) { note.textContent = ''; note.hidden = true; }
  field.removeAttribute('aria-invalid');
  field.classList.remove('has-error');
  field.style.borderColor = '';
}

// ===== PHONE QUICK-CONTACT BAR (homepage) =====
// Shown on screens ≤ 640 px once the hero has scrolled out of view, hidden again while the counselling form section or the
// footer is on screen (no overlap with the form's own submit button or the footer links). Never opens anything by itself.
function initHomeStickyBar() {
  const bar = document.getElementById('home-sticky-bar');
  if (!bar || !('IntersectionObserver' in window)) return;
  const mq = window.matchMedia('(max-width: 640px)');
  const hero = document.getElementById('hero');
  const blockers = ['counselling', 'footer'].map((id) => document.getElementById(id)).filter(Boolean);
  let heroVisible = true;
  const blockerVisible = new Set();
  const apply = () => {
    const show = mq.matches && !heroVisible && blockerVisible.size === 0;
    bar.classList.toggle('is-visible', show);
    document.body.classList.toggle('home-sticky-active', show);
  };
  if (hero) new IntersectionObserver((entries) => { entries.forEach((en) => { heroVisible = en.isIntersecting; }); apply(); }, { threshold: 0.05 }).observe(hero); else heroVisible = false;
  blockers.forEach((el) => new IntersectionObserver((entries) => { entries.forEach((en) => { if (en.isIntersecting) blockerVisible.add(el); else blockerVisible.delete(el); }); apply(); }, { threshold: 0.05 }).observe(el));
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', apply); else if (typeof mq.addListener === 'function') mq.addListener(apply);
  apply();
}

// ===== MARQUEE PAUSE ON HOVER =====
function initMarquee() {
  const track = document.querySelector('.partners-track');
  const wrapper = document.querySelector('.partners-marquee-wrapper');

  if (!track || !wrapper) return;

  wrapper.addEventListener('mouseenter', () => {
    track.style.animationPlayState = 'paused';
  });

  wrapper.addEventListener('mouseleave', () => {
    track.style.animationPlayState = 'running';
  });
}

// ===== CLICK-TO-LOAD YOUTUBE VIDEO FACADE =====
function initVideoFacades() {
  const videoContainers = document.querySelectorAll('.youtube-facade, [data-youtube-id]');
  videoContainers.forEach(container => {
    const videoId = container.dataset.youtubeId;
    if (!videoId) return;

    container.style.position = 'relative';
    container.style.cursor = 'pointer';
    container.style.overflow = 'hidden';
    container.setAttribute('role', 'button');
    container.setAttribute('tabindex', '0');
    container.setAttribute('aria-label', 'Play video');

    const posterUrl = container.dataset.poster || `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    container.innerHTML = `
      <img src="${posterUrl}" alt="Video Thumbnail" class="video-facade-poster" style="width:100%; height:100%; object-fit:cover; display:block;" loading="lazy" decoding="async" />
      <div class="video-play-btn" style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:68px; height:48px; background:rgba(1,23,49,0.85); border-radius:14px; display:flex; align-items:center; justify-content:center; box-shadow:0 8px 24px rgba(0,0,0,0.3); transition:transform 0.2s, background 0.2s;">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="#ffffff"><path d="M8 5v14l11-7z"/></svg>
      </div>
    `;

    const loadVideo = () => {
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`;
      iframe.title = container.dataset.title || 'Nova Skills Course Video Preview';
      iframe.width = '100%';
      iframe.height = '100%';
      iframe.style.border = '0';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      container.innerHTML = '';
      container.appendChild(iframe);
    };

    container.addEventListener('click', loadVideo);
    container.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        loadVideo();
      }
    });
  });
}

// ===== INTERSECTION OBSERVER DEFERRED BACKGROUND IMAGES =====
function initDeferredBackgrounds() {
  const bgElements = document.querySelectorAll('[data-bg-src], .defer-bg');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          const bgSrc = el.dataset.bgSrc;
          if (bgSrc) {
            el.style.backgroundImage = `url('${bgSrc}')`;
          }
          obs.unobserve(el);
        }
      });
    }, { rootMargin: '200px' });

    bgElements.forEach(el => observer.observe(el));
  } else {
    bgElements.forEach(el => {
      if (el.dataset.bgSrc) {
        el.style.backgroundImage = `url('${el.dataset.bgSrc}')`;
      }
    });
  }
}
