/**
 * Nova Skills — MSME Udyam Registration Interactive Viewer & Analytics
 * Reuses existing NovaAnalytics / GA4 without sending PII or registration numbers.
 */
(function () {
  'use strict';

  function trackMsmeEvent(eventName, params) {
    try {
      var payload = Object.assign({ section: 'msme_registration' }, params || {});
      if (window.NovaAnalytics && typeof window.NovaAnalytics.trackEvent === 'function') {
        window.NovaAnalytics.trackEvent(eventName, payload);
      } else if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, Object.assign({
          source_page: window.location.pathname,
          page_path: window.location.pathname
        }, payload));
      } else {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push(Object.assign({
          event: eventName,
          source_page: window.location.pathname,
          page_path: window.location.pathname
        }, payload));
      }
    } catch (err) {
      // Never break UI if analytics fails or is blocked
    }
  }

  function init() {
    // 1. Page view event
    trackMsmeEvent('msme_registration_view', { document_type: 'udyam_certificate' });

    // 2. Copy registration number (never send the actual number to analytics)
    var copyBtn = document.getElementById('msme-copy-btn');
    var copyStatus = document.getElementById('msme-copy-status');
    var regValueEl = document.getElementById('msme-reg-number');

    if (copyBtn && regValueEl) {
      copyBtn.addEventListener('click', function () {
        var text = (regValueEl.getAttribute('data-copy-value') || regValueEl.textContent || '').trim();
        if (!text) return;

        function onSuccess() {
          copyBtn.classList.add('copied');
          copyBtn.setAttribute('aria-label', 'Registration number copied');
          var labelSpan = copyBtn.querySelector('span');
          if (labelSpan) labelSpan.textContent = 'Copied!';
          if (copyStatus) copyStatus.textContent = 'Registration number copied to clipboard.';
          trackMsmeEvent('msme_registration_copy', { method: 'button' });
          setTimeout(function () {
            copyBtn.classList.remove('copied');
            copyBtn.setAttribute('aria-label', 'Copy Udyam registration number');
            if (labelSpan) labelSpan.textContent = 'Copy Number';
            if (copyStatus) copyStatus.textContent = '';
          }, 2200);
        }

        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(onSuccess).catch(function () {
            fallbackCopy(text, onSuccess);
          });
        } else {
          fallbackCopy(text, onSuccess);
        }
      });
    }

    function fallbackCopy(text, cb) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        cb();
      } catch (e) {}
    }

    // 3. Lightbox & Zoom controls
    var modal = document.getElementById('msme-cert-modal');
    var modalImg = document.getElementById('msme-modal-img');
    var zoomReadout = document.getElementById('msme-zoom-readout');
    var closeBtn = document.getElementById('msme-modal-close');
    var zoomInBtn = document.getElementById('msme-zoom-in');
    var zoomOutBtn = document.getElementById('msme-zoom-out');
    var zoomResetBtn = document.getElementById('msme-zoom-reset');
    var fullscreenBtn = document.getElementById('msme-fullscreen-btn');
    var lastFocused = null;
    var zoomPct = 100;

    function getBaseWidth() {
      var vw = Math.max(320, window.innerWidth || 1024);
      return Math.min(920, vw - 48);
    }

    function applyZoom() {
      if (!modalImg) return;
      var w = Math.round(getBaseWidth() * (zoomPct / 100));
      modalImg.style.width = w + 'px';
      if (zoomReadout) zoomReadout.textContent = zoomPct + '%';
    }

    function openModal(triggerSource) {
      if (!modal) return;
      lastFocused = document.activeElement;
      zoomPct = 100;
      applyZoom();
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (closeBtn) closeBtn.focus();
      trackMsmeEvent('msme_certificate_open', { trigger: triggerSource || 'preview' });
    }

    function closeModal() {
      if (!modal) return;
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
    }

    document.querySelectorAll('[data-msme-open-modal]').forEach(function (el) {
      el.addEventListener('click', function () {
        openModal(el.getAttribute('data-msme-open-modal'));
      });
      if (el.getAttribute('role') === 'button') {
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openModal(el.getAttribute('data-msme-open-modal'));
          }
        });
      }
    });

    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal || e.target.id === 'msme-modal-body') {
          closeModal();
        }
      });
    }

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', function () {
        zoomPct = Math.min(250, zoomPct + 25);
        applyZoom();
      });
    }

    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', function () {
        zoomPct = Math.max(75, zoomPct - 25);
        applyZoom();
      });
    }

    if (zoomResetBtn) {
      zoomResetBtn.addEventListener('click', function () {
        zoomPct = 100;
        applyZoom();
      });
    }

    if (fullscreenBtn) {
      fullscreenBtn.addEventListener('click', function () {
        if (!modal) return;
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(function () {});
        } else if (modal.requestFullscreen) {
          modal.requestFullscreen().catch(function () {});
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (!modal || !modal.classList.contains('open')) return;
      if (e.key === 'Escape') {
        closeModal();
      } else if (e.key === '+' || e.key === '=') {
        zoomPct = Math.min(250, zoomPct + 25);
        applyZoom();
      } else if (e.key === '-') {
        zoomPct = Math.max(75, zoomPct - 25);
        applyZoom();
      } else if (e.key === '0') {
        zoomPct = 100;
        applyZoom();
      }
    });

    window.addEventListener('resize', function () {
      if (modal && modal.classList.contains('open')) applyZoom();
    });

    // 4. Outbound / Download / Conversion events
    document.querySelectorAll('[data-msme-download]').forEach(function (el) {
      el.addEventListener('click', function () {
        trackMsmeEvent('msme_certificate_download', { file_format: 'pdf', copy_type: 'redacted_public' });
      });
    });

    document.querySelectorAll('[data-msme-verify]').forEach(function (el) {
      el.addEventListener('click', function () {
        trackMsmeEvent('msme_verification_click', { destination: 'udyam_portal' });
      });
    });

    document.querySelectorAll('[data-msme-course-explore]').forEach(function (el) {
      el.addEventListener('click', function () {
        trackMsmeEvent('msme_course_explore', { cta_location: 'msme_conversion' });
      });
    });

    document.querySelectorAll('[data-msme-demo-click]').forEach(function (el) {
      el.addEventListener('click', function () {
        trackMsmeEvent('msme_demo_booking_click', { cta_location: 'msme_conversion' });
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
