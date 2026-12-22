/**
 * Nova Skills Nationwide Learning Locations Directory Client Script
 * Phase 08 — Fast Search, State Filtering, Live Count, Modal Integration & GA4 Analytics
 */

'use strict';

(function () {
  document.addEventListener('DOMContentLoaded', initLocationsDirectory);

  function initLocationsDirectory() {
    const searchInput = document.getElementById('city-search-input');
    const clearSearchBtn = document.getElementById('search-clear-btn');
    const stateSelect = document.getElementById('state-filter-select');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');
    const resetEmptyBtn = document.getElementById('reset-empty-btn');
    const countBadge = document.getElementById('cities-count');
    const citiesGrid = document.getElementById('cities-grid');
    const emptyState = document.getElementById('empty-state');
    const liveAnnouncer = document.getElementById('filter-live-announcer');

    if (!citiesGrid) return;

    // Track directory page view
    if (typeof window.sendGA4Event === 'function') {
      window.sendGA4Event('locations_directory_view', {
        page_type: 'branches_directory'
      });
    }

    const cards = Array.from(citiesGrid.querySelectorAll('.loc-city-card'));
    const totalCities = cards.length;

    // Normalizer for alias, punctuation, hyphen, space and district matching
    // Strict substring/token matching prevents false cross-city hits (e.g. Jaipur vs Jeypore)
    function normalizeLocSearch(str) {
      return String(str || '')
        .toLowerCase()
        .replace(/[\-\u2013\u2014\/(),.'+]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function compactLocSearch(str) {
      return normalizeLocSearch(str).replace(/\s+/g, '');
    }

    // Filter state handler
    function filterLocations(sourceType = 'user_action') {
      const rawQuery = (searchInput ? searchInput.value : '').trim();
      const normQuery = normalizeLocSearch(rawQuery);
      const compactQuery = compactLocSearch(rawQuery);
      const queryWords = normQuery ? normQuery.split(' ').filter(Boolean) : [];
      const selectedState = (stateSelect ? stateSelect.value : 'all').trim().toLowerCase();

      // Show/hide clear search button
      if (clearSearchBtn) {
        clearSearchBtn.style.display = rawQuery.length > 0 ? 'block' : 'none';
      }

      let visibleCount = 0;

      cards.forEach(card => {
        const cityName = normalizeLocSearch(card.getAttribute('data-city') || '');
        const stateRaw = (card.getAttribute('data-state') || '').trim().toLowerCase();
        const stateName = normalizeLocSearch(card.getAttribute('data-state') || '');
        const districtName = normalizeLocSearch(card.getAttribute('data-district') || '');
        const aliasRaw = card.getAttribute('data-aliases') || '';
        const aliasList = aliasRaw.split(',').map(normalizeLocSearch).filter(Boolean);
        const keywords = normalizeLocSearch(card.getAttribute('data-keywords') || '');

        const combinedHaystack = [cityName, stateName, districtName, ...aliasList, keywords].filter(Boolean).join(' ');
        const haystackTokens = combinedHaystack.split(' ').filter(Boolean);

        const matchesQuery = !normQuery ||
          combinedHaystack.includes(normQuery) ||
          (queryWords.length > 1 && queryWords.every(w => haystackTokens.some(t => t.includes(w)))) ||
          (compactQuery.length >= 2 && [cityName, districtName, ...aliasList].some(item => compactLocSearch(item).includes(compactQuery)));

        const matchesState = selectedState === 'all' || stateRaw === selectedState;

        if (matchesQuery && matchesState) {
          card.style.display = '';
          visibleCount++;
        } else {
          card.style.display = 'none';
        }
      });

      // Update count badge
      if (countBadge) {
        countBadge.textContent = visibleCount;
      }

      // Empty state toggle
      if (visibleCount === 0) {
        citiesGrid.style.display = 'none';
        if (emptyState) emptyState.style.display = 'block';
      } else {
        citiesGrid.style.display = 'grid';
        if (emptyState) emptyState.style.display = 'none';
      }

      // Screen reader announcement
      if (liveAnnouncer) {
        liveAnnouncer.textContent = `Showing ${visibleCount} of ${totalCities} learning locations.`;
      }
    }

    // Debounced search with non-PII GA4 event
    let debounceTimer = null;
    let lastTrackedQuery = '';
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          filterLocations('search');
          const q = searchInput.value.trim();
          if (q.length >= 2 && q !== lastTrackedQuery) {
            lastTrackedQuery = q;
            if (typeof window.sendGA4Event === 'function') {
              window.sendGA4Event('location_city_search', {
                search_term_length: q.length,
                has_results: (countBadge ? parseInt(countBadge.textContent, 10) : 0) > 0
              });
            }
          }
        }, 200);
      });
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          searchInput.value = '';
          filterLocations('clear');
        }
      });
    }

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        if (searchInput) searchInput.focus();
        filterLocations('clear');
      });
    }

    if (stateSelect) {
      stateSelect.addEventListener('change', () => {
        filterLocations('filter');
        if (typeof window.sendGA4Event === 'function') {
          window.sendGA4Event('location_city_filter', {
            selected_state: stateSelect.value
          });
        }
      });
    }

    function resetAllFilters() {
      if (searchInput) searchInput.value = '';
      if (stateSelect) stateSelect.value = 'all';
      filterLocations('reset');
      if (searchInput) searchInput.focus();
    }

    if (resetFiltersBtn) {
      resetFiltersBtn.addEventListener('click', resetAllFilters);
    }
    if (resetEmptyBtn) {
      resetEmptyBtn.addEventListener('click', resetAllFilters);
    }

    // Smooth scroll for hero anchor
    const findCityBtn = document.getElementById('hero-find-city-btn');
    if (findCityBtn) {
      findCityBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.getElementById('city-explorer');
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (searchInput) {
            setTimeout(() => searchInput.focus(), 500);
          }
        }
      });
    }
  }

  // Global helper for city demo booking modal trigger
  window.openLocationDemo = function (citySlug, cityName, stateName, courseId, courseName) {
    try {
      sessionStorage.setItem('nova_last_city_slug', citySlug || '');
      sessionStorage.setItem('nova_last_city_name', cityName || '');
      if (stateName) sessionStorage.setItem('nova_last_city_state', stateName);
    } catch (e) {}

    // Track demo modal open
    if (typeof window.sendGA4Event === 'function') {
      window.sendGA4Event('location_demo_open', {
        location_slug: citySlug || '',
        location_state: stateName || '',
        course_id: courseId || '',
        cta_placement: 'directory_card'
      });
    }

    if (typeof window.openDemoModal === 'function') {
      window.openDemoModal({
        city: cityName || '',
        citySlug: citySlug || '',
        state: stateName || '',
        courseId: courseId || '',
        courseName: courseName || '',
        sourcePage: window.location.pathname,
        sourceCta: 'directory_card'
      });
    } else if (typeof window.openFreeDemoModal === 'function') {
      window.openFreeDemoModal(courseId || '');
    } else {
      const demoModal = document.getElementById('demo-booking-modal') || document.querySelector('.free-demo-modal');
      if (demoModal) {
        demoModal.classList.add('active');
        demoModal.setAttribute('aria-hidden', 'false');
      } else {
        window.location.href = '/courses.html';
      }
    }
  };

  // Global helper for city consultation modal trigger
  window.openLocationConsultation = function (citySlug, cityName, stateName, courseId, courseName) {
    try {
      sessionStorage.setItem('nova_last_city_slug', citySlug || '');
      sessionStorage.setItem('nova_last_city_name', cityName || '');
      if (stateName) sessionStorage.setItem('nova_last_city_state', stateName);
    } catch (e) {}

    // Track consultation open
    if (typeof window.sendGA4Event === 'function') {
      window.sendGA4Event('location_consultation_open', {
        location_slug: citySlug || '',
        location_state: stateName || '',
        course_id: courseId || '',
        cta_placement: 'directory_card'
      });
    }

    if (typeof window.openCounsellingModal === 'function') {
      window.openCounsellingModal({
        city: cityName || '',
        citySlug: citySlug || '',
        state: stateName || '',
        courseId: courseId || '',
        courseName: courseName || '',
        sourcePage: window.location.pathname,
        sourceCta: 'directory_card'
      });
    } else if (typeof window.openConsultationPopup === 'function') {
      window.openConsultationPopup();
    } else if (typeof window.openConsultationModal === 'function') {
      window.openConsultationModal();
    } else {
      const consultModal = document.getElementById('popup-overlay') || document.getElementById('consultation-popup') || document.querySelector('.consultation-modal');
      if (consultModal) {
        consultModal.removeAttribute('hidden');
        consultModal.classList.add('visible');
      } else {
        window.location.href = '/contact.html';
      }
    }
  };
})();
