/* ============================================================
   NOVA SKILLS — Blog Page Functional Engine
   Handles: 8 posts per page, category filter, tag filter,
   search filter, multi-filter combination, pagination, URL state sync,
   browser history popstate, clear filters, and dynamic rendering.
   Architecture: Single canonical published blog collection derived
   dynamically with reverse chronological date sorting.
   ============================================================ */

'use strict';

let currentBlogCategory = 'all';
let currentBlogTag = '';
let currentBlogSearch = '';
let currentBlogPage = 1;
const BLOG_POSTS_PER_PAGE = 8;

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* 1. Retrieve raw posts from data.js */
function getRawBlogPosts() {
  if (typeof window !== 'undefined' && window.NS_BLOG_POSTS && Array.isArray(window.NS_BLOG_POSTS)) {
    return window.NS_BLOG_POSTS;
  }
  if (typeof NS_BLOG_POSTS !== 'undefined' && Array.isArray(NS_BLOG_POSTS)) {
    return NS_BLOG_POSTS;
  }
  return [];
}

/* 2. Canonical Single Source of Truth: published non-demo posts sorted by publishedAt DESC */
function getPublishedBlogPosts() {
  const raw = getRawBlogPosts();
  if (!raw || !Array.isArray(raw)) return [];

  // Filter ONLY published, non-demo posts
  const publishedOnly = raw.filter(p => {
    if (!p) return false;
    // Check status: if explicit status is set, must be 'published'
    if (p.status && p.status.toLowerCase() !== 'published') return false;
    // Check demo and published flags
    if (p.isDemo === true || p.published === false || p.draft === true) return false;
    return true;
  });

  // Deduplicate by slug / id (safeguard against accidental duplicate entries)
  const seenKeys = new Set();
  const deduped = [];
  for (const post of publishedOnly) {
    const key = (post.slug || post.id || '').toString();
    if (key && !seenKeys.has(key)) {
      seenKeys.add(key);
      deduped.push(post);
    }
  }

  // Sort strictly by machine-readable publishedAt / publishDate / date DESCENDING
  deduped.sort((a, b) => {
    const timeA = new Date(a.publishedAt || a.publishDate || a.date || '2026-01-01').getTime() || 0;
    const timeB = new Date(b.publishedAt || b.publishDate || b.date || '2026-01-01').getTime() || 0;
    return timeB - timeA;
  });

  return deduped;
}

/* 3. Extract the active featured post */
function getFeaturedPost(publishedPosts) {
  if (!publishedPosts || publishedPosts.length === 0) return null;
  // Look for explicitly marked isFeatured: true or featured: true
  const featured = publishedPosts.find(p => p.isFeatured === true || p.featured === true);
  return featured || publishedPosts[0];
}

/* 4. Derive grid posts: apply filters and exclude featured post when on initial view */
function getGridPosts(publishedPosts, featuredPost) {
  if (!publishedPosts || publishedPosts.length === 0) return [];

  const searchInput = document.getElementById('blog-search-input');
  const searchVal = (searchInput ? searchInput.value : currentBlogSearch).toLowerCase().trim();

  return publishedPosts.filter(p => {
    // Exclude featured article from main grid ONLY when showing all categories, without active tag or search
    if (featuredPost && (p.slug === featuredPost.slug || p.id === featuredPost.id)) {
      if (currentBlogCategory === 'all' && !currentBlogTag && !searchVal) {
        return false;
      }
    }

    // Category Filter
    if (currentBlogCategory && currentBlogCategory.toLowerCase() !== 'all') {
      const pCat = (p.category || '').toLowerCase().trim();
      const targetCat = currentBlogCategory.toLowerCase().trim();
      if (pCat !== targetCat) {
        return false;
      }
    }

    // Tag Filter
    if (currentBlogTag) {
      const targetTag = currentBlogTag.toLowerCase().trim().replace(/^#/, '');
      const hasTag = p.tags && Array.isArray(p.tags) && p.tags.some(t => {
        const cleanT = t.toLowerCase().trim().replace(/^#/, '');
        return cleanT === targetTag;
      });
      if (!hasTag) {
        return false;
      }
    }

    // Search Query across title, excerpt, content, category, author, and tags
    if (searchVal) {
      const matchTitle = p.title ? p.title.toLowerCase().includes(searchVal) : false;
      const matchExcerpt = p.excerpt ? p.excerpt.toLowerCase().includes(searchVal) : false;
      const matchContent = p.content ? p.content.toLowerCase().includes(searchVal) : false;
      const matchCategory = p.category ? p.category.toLowerCase().includes(searchVal) : false;
      const matchAuthor = p.author ? p.author.toLowerCase().includes(searchVal) : false;
      const matchTags = p.tags && Array.isArray(p.tags) ? p.tags.some(t => t.toLowerCase().includes(searchVal)) : false;

      if (!matchTitle && !matchExcerpt && !matchContent && !matchCategory && !matchAuthor && !matchTags) {
        return false;
      }
    }

    return true;
  });
}

function readUrlParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const pageParam = parseInt(params.get('page'), 10);
    currentBlogPage = (pageParam && !isNaN(pageParam) && pageParam > 0) ? pageParam : 1;
    currentBlogCategory = params.get('category') || 'all';
    currentBlogTag = params.get('tag') || '';
    currentBlogSearch = params.get('search') || '';

    const searchInput = document.getElementById('blog-search-input');
    if (searchInput) {
      searchInput.value = currentBlogSearch;
    }
  } catch (e) {
    currentBlogPage = 1;
    currentBlogCategory = 'all';
    currentBlogTag = '';
    currentBlogSearch = '';
  }
}

function updateUrlParams() {
  try {
    const url = new URL(window.location);
    if (currentBlogPage > 1) {
      url.searchParams.set('page', currentBlogPage);
    } else {
      url.searchParams.delete('page');
    }

    if (currentBlogCategory && currentBlogCategory.toLowerCase() !== 'all') {
      url.searchParams.set('category', currentBlogCategory);
    } else {
      url.searchParams.delete('category');
    }

    if (currentBlogTag) {
      url.searchParams.set('tag', currentBlogTag);
    } else {
      url.searchParams.delete('tag');
    }

    const searchInput = document.getElementById('blog-search-input');
    const searchVal = searchInput ? searchInput.value.trim() : currentBlogSearch;
    if (searchVal) {
      url.searchParams.set('search', searchVal);
    } else {
      url.searchParams.delete('search');
    }

    window.history.pushState({}, '', url);
  } catch (e) {}
}

function filterBlogCategory(cat) {
  if (!cat || cat.toLowerCase() === 'all') {
    currentBlogCategory = 'all';
  } else {
    currentBlogCategory = cat;
  }
  currentBlogPage = 1;
  updateUrlParams();

  renderBlogCategories();
  renderBlogGrid();
}
window.filterBlogCategory = filterBlogCategory;

function searchBlogTag(tag) {
  if (!tag) {
    currentBlogTag = '';
  } else if (currentBlogTag.toLowerCase().trim() === tag.toLowerCase().trim()) {
    currentBlogTag = '';
  } else {
    currentBlogTag = tag;
  }
  currentBlogPage = 1;
  updateUrlParams();

  renderBlogTags();
  renderBlogGrid();
}
window.searchBlogTag = searchBlogTag;

function changeBlogPage(page) {
  const pageNum = parseInt(page, 10);
  if (isNaN(pageNum) || pageNum < 1) return;
  currentBlogPage = pageNum;
  updateUrlParams();
  renderBlogGrid();

  const sectionHeader = document.querySelector('.blog-section-header') || document.getElementById('blog-cards-grid');
  if (sectionHeader) {
    sectionHeader.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
window.changeBlogPage = changeBlogPage;

function clearAllBlogFilters() {
  currentBlogCategory = 'all';
  currentBlogTag = '';
  currentBlogSearch = '';
  currentBlogPage = 1;

  const searchInput = document.getElementById('blog-search-input');
  if (searchInput) searchInput.value = '';

  updateUrlParams();
  renderBlogCategories();
  renderBlogTags();
  renderBlogGrid();
}
window.clearAllBlogFilters = clearAllBlogFilters;

/* Renders the top Hero Featured Article */
function renderFeaturedPost() {
  const container = document.getElementById('blog-featured-slot');
  if (!container) return;

  const published = getPublishedBlogPosts();
  if (published.length === 0) {
    container.innerHTML = '';
    return;
  }

  const featured = getFeaturedPost(published);
  if (!featured) {
    container.innerHTML = '';
    return;
  }

  const featuredUrl = featured.url || `blog-detail.html?id=${featured.slug}`;
  const featuredImgPath = featured.featuredImage || featured.image || '/images/seo/waseeullah-mansoori.png';
  const featuredAlt = featured.slug === 'waseeullah-mansoori' 
    ? 'Waseeullah Mansoori - Founder of Nova Skills' 
    : (featured.title || 'Featured Article');

  const featuredImg = featuredImgPath 
    ? `<img src="${featuredImgPath}" alt="${escapeHtml(featuredAlt)}" style="width:100%; height:100%; object-fit:cover; border-radius:16px;" loading="eager" />` 
    : `<span style="font-size:4rem; filter:drop-shadow(0 8px 16px rgba(0,0,0,0.3));">💡</span>`;

  container.innerHTML = `
    <article class="blog-featured">
      <div class="blog-featured-thumb" style="background:var(--grad-hero); color:white; overflow:hidden;">
        <span class="blog-featured-label">FEATURED ARTICLE</span>
        <div style="text-align:center; padding:10px; width:100%; height:100%; display:flex; align-items:center; justify-content:center;">
          ${featuredImg}
        </div>
      </div>
      <div class="blog-featured-body">
        <div class="blog-card-category">${escapeHtml(featured.category || 'Featured')}</div>
        <h2 class="blog-card-title"><a href="${featuredUrl}">${escapeHtml(featured.title || '')}</a></h2>
        <p class="blog-card-excerpt">${escapeHtml(featured.excerpt || '')}</p>
        <div class="blog-card-meta">
          <div class="blog-author-avatar">${getInitials(featured.author)}</div>
          <div>
            <div class="blog-author-name">${escapeHtml(featured.author || 'Nova Skills')}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(featured.authorRole || 'Author')}</div>
          </div>
          <span class="blog-meta-dot">•</span>
          <span class="blog-read-time">⏱️ ${featured.readingTime || featured.readTime || 10} min read</span>
        </div>
        <div>
          <a href="${featuredUrl}" class="blog-read-more">Read Full Article →</a>
        </div>
      </div>
    </article>
  `;
}

/* Renders the Latest Articles Grid with 8 posts per page */
function renderBlogGrid() {
  const container = document.getElementById('blog-cards-grid');
  if (!container) return;

  const published = getPublishedBlogPosts();
  const featured = getFeaturedPost(published);
  const filtered = getGridPosts(published, featured);

  const searchInput = document.getElementById('blog-search-input');
  const searchVal = (searchInput ? searchInput.value : currentBlogSearch).trim();

  const totalPosts = filtered.length;
  const totalPages = Math.ceil(totalPosts / BLOG_POSTS_PER_PAGE) || 1;

  if (currentBlogPage > totalPages) {
    currentBlogPage = totalPages;
  }
  if (currentBlogPage < 1) {
    currentBlogPage = 1;
  }

  // Update Section Heading
  const heading = document.getElementById('blog-grid-heading');
  if (heading) {
    const filtersLabel = [];
    if (currentBlogCategory && currentBlogCategory !== 'all') {
      filtersLabel.push(`Category: ${currentBlogCategory}`);
    }
    if (currentBlogTag) {
      filtersLabel.push(`Tag: #${currentBlogTag}`);
    }
    if (searchVal) {
      filtersLabel.push(`Search: "${searchVal}"`);
    }

    if (filtersLabel.length > 0) {
      heading.textContent = `${filtersLabel.join(' • ')} (${totalPosts})`;
    } else {
      heading.textContent = 'Latest Articles';
    }
  }

  // No Results View
  if (totalPosts === 0) {
    container.innerHTML = `
      <div style="grid-column:1/-1; text-align:center; padding:60px 20px; color:var(--text-muted);">
        <div style="font-size:3.5rem; margin-bottom:12px;">📝</div>
        <h3 style="font-size:1.5rem; font-weight:800; color:var(--navy); margin-bottom:8px;">No articles found.</h3>
        <p style="font-size:0.95rem; color:#64748b; margin-bottom:24px;">No published articles match your active search term or filter criteria.</p>
        <button type="button" class="btn btn-primary" onclick="clearAllBlogFilters()" style="background:#0599a8; color:white; font-weight:700;">Clear Filters ✕</button>
      </div>
    `;
    renderBlogPagination(0, 0);
    return;
  }

  // Slice posts for current page (8 per page)
  const startIndex = (currentBlogPage - 1) * BLOG_POSTS_PER_PAGE;
  const endIndex = startIndex + BLOG_POSTS_PER_PAGE;
  const pagePosts = filtered.slice(startIndex, endIndex);

  container.innerHTML = pagePosts.map(p => {
    const postUrl = p.url || `blog-detail.html?id=${p.slug}`;
    const imgPath = p.featuredImage || p.image;
    const imageAlt = p.imageAlt || (p.slug === 'waseeullah-mansoori'
      ? 'Waseeullah Mansoori - Founder of Nova Skills'
      : (p.title || 'Article'));

    const excerptText = p.excerpt
      ? (!p.preserveFullExcerpt && p.excerpt.length > 120 ? p.excerpt.substring(0, 120) + '...' : p.excerpt)
      : '';

    const thumbFit = p.imageContain ? 'contain' : 'cover';
    const thumbAspect = p.imageFrameAspect || `${p.imageWidth} / ${p.imageHeight}`;
    const thumbBg = p.imageBg || '#fbf4ea';
    const thumbBoxStyle = (p.imageContain && p.imageWidth && p.imageHeight)
      ? `background:${thumbBg}; overflow:hidden; aspect-ratio:${thumbAspect}; height:auto;${p.imageFrameAspect ? ' padding:10px;' : ''}`
      : `background:${getCategoryGradient(p.category)}; color:white; overflow:hidden;`;
    const thumbImgDims = (p.imageWidth && p.imageHeight) ? `width="${p.imageWidth}" height="${p.imageHeight}"` : '';
    const thumbImgStyle = p.imageFrameAspect
      ? 'max-width:100%; max-height:100%; width:auto; height:auto; object-fit:contain; display:block; border-radius:4px; box-shadow:0 4px 12px rgba(1,23,49,0.14); border:1px solid #cbd5e1;'
      : `width:100%; height:100%; object-fit:${thumbFit}; display:block;`;
    const avatarLabel = p.authorAvatar || getInitials(p.author);
    const creditLabel = p.creditText || p.author || 'Nova Skills';
    const badgeLabel = p.badgeText || (p.trending ? '🔥 Trending' : '');
    const ctaText = p.ctaLabel ? `${escapeHtml(p.ctaLabel)} →` : 'Read Article →';
    const dateSpan = p.showDate ? `<span class="blog-meta-dot">•</span><span class="blog-read-time">📅 ${escapeHtml(formatDate(p.publishedAt || p.publishDate || p.date))}</span>` : '';

    const thumbContent = imgPath
      ? `<a href="${postUrl}" style="display:flex; align-items:center; justify-content:center; width:100%; height:100%;" aria-label="${escapeHtml(p.title || 'Article')}"><img src="${imgPath}" alt="${escapeHtml(imageAlt)}" ${thumbImgDims} style="${thumbImgStyle}" loading="lazy" /></a>`
      : `<a href="${postUrl}" style="display:flex; align-items:center; justify-content:center; width:100%; height:100%; color:inherit;" aria-label="${escapeHtml(p.title || 'Article')}"><span style="font-size:3rem;">${getCategoryEmoji(p.category)}</span></a>`;

    return `
      <article class="blog-card">
        <div class="blog-card-thumb" style="${thumbBoxStyle}">
          ${badgeLabel ? `<span class="blog-trending-badge">${escapeHtml(badgeLabel)}</span>` : ''}
          ${thumbContent}
        </div>
        <div class="blog-card-body">
          <div class="blog-card-category">${escapeHtml(p.category || 'General')}</div>
          <h3 class="blog-card-title"><a href="${postUrl}">${escapeHtml(p.title || '')}</a></h3>
          <p class="blog-card-excerpt">${escapeHtml(excerptText)}</p>
          <div class="blog-card-meta">
            <div class="blog-author-avatar">${escapeHtml(avatarLabel)}</div>
            <span class="blog-author-name">${escapeHtml(creditLabel)}</span>
            ${dateSpan}
            <span class="blog-meta-dot">•</span>
            <span class="blog-read-time">${p.readingTime || p.readTime || 8} min</span>
          </div>
          <a href="${postUrl}" class="blog-read-more">${ctaText}</a>
        </div>
      </article>
    `;
  }).join('');

  renderBlogPagination(totalPosts, totalPages);
}

/* Renders Page 1, Page 2, etc. based on 8 posts per page (always displays pagination bar) */
function renderBlogPagination(totalPosts, totalPages) {
  const container = document.getElementById('blog-pagination');
  if (!container) return;

  const pages = Math.max(1, totalPages || 1);
  const isPrevDisabled = currentBlogPage <= 1;
  const isNextDisabled = currentBlogPage >= pages;

  let html = '';

  // Previous Button
  html += `
    <button type="button" 
            class="pagination-btn ${isPrevDisabled ? 'disabled' : ''}" 
            data-page="${currentBlogPage - 1}"
            ${isPrevDisabled ? 'disabled aria-disabled="true"' : `onclick="changeBlogPage(${currentBlogPage - 1}); return false;"`}
            aria-label="Previous Page">
      ← Previous
    </button>
  `;

  // Numbered Page Buttons
  for (let i = 1; i <= pages; i++) {
    const isActive = i === currentBlogPage;
    html += `
      <button type="button" 
              class="pagination-btn ${isActive ? 'active' : ''}" 
              data-page="${i}"
              onclick="changeBlogPage(${i}); return false;" 
              aria-label="Page ${i}"
              ${isActive ? 'aria-current="page"' : ''}>
        ${i}
      </button>
    `;
  }

  // Next Button
  html += `
    <button type="button" 
            class="pagination-btn ${isNextDisabled ? 'disabled' : ''}" 
            data-page="${currentBlogPage + 1}"
            ${isNextDisabled ? 'disabled aria-disabled="true"' : `onclick="changeBlogPage(${currentBlogPage + 1}); return false;"`}
            aria-label="Next Page">
      Next →
    </button>
  `;

  container.innerHTML = html;
}

/* Renders Categories dynamically from published posts only */
function renderBlogCategories() {
  const container = document.getElementById('blog-categories-list');
  if (!container) return;

  const published = getPublishedBlogPosts();
  if (published.length === 0) {
    container.innerHTML = '<div style="font-size:0.85rem; color:var(--text-muted);">No categories available.</div>';
    return;
  }

  const counts = {};
  published.forEach(p => {
    const cat = p.category || 'General';
    counts[cat] = (counts[cat] || 0) + 1;
  });

  const categories = ['all', ...Object.keys(counts).sort()];

  let html = categories.map(cat => {
    const count = cat === 'all' ? published.length : counts[cat];
    const label = cat === 'all' ? 'All Categories' : cat;
    const isActive = (currentBlogCategory.toLowerCase().trim() === cat.toLowerCase().trim()) ? 'active' : '';
    return `
      <button class="blog-category-link ${isActive}" data-category="${escapeHtml(cat)}" onclick="filterBlogCategory('${escapeHtml(cat)}'); return false;" type="button">
        <span>${escapeHtml(label)}</span>
        <span class="cat-count">(${count})</span>
      </button>
    `;
  }).join('');

  const searchInput = document.getElementById('blog-search-input');
  if (currentBlogCategory !== 'all' || currentBlogTag || (searchInput && searchInput.value.trim())) {
    html += `
      <button type="button" class="btn btn-sm btn-outline" style="width:100%; margin-top:12px; font-size:0.8rem;" onclick="clearAllBlogFilters(); return false;">
        Clear All Filters ✕
      </button>
    `;
  }

  container.innerHTML = html;
}

/* Renders Tags dynamically from published posts only */
function renderBlogTags() {
  const container = document.getElementById('blog-tags-list');
  if (!container) return;

  const published = getPublishedBlogPosts();
  if (published.length === 0) {
    container.innerHTML = '';
    return;
  }

  const tagCounts = {};
  published.forEach(p => {
    if (p.tags && Array.isArray(p.tags)) {
      p.tags.forEach(t => {
        const cleanTag = t.trim();
        tagCounts[cleanTag] = (tagCounts[cleanTag] || 0) + 1;
      });
    }
  });

  const sortedTags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]);

  container.innerHTML = sortedTags.map(tag => {
    const isActive = currentBlogTag.toLowerCase().trim() === tag.toLowerCase().trim() ? 'active' : '';
    return `
      <button class="blog-tag ${isActive}" data-tag="${escapeHtml(tag)}" onclick="searchBlogTag('${escapeHtml(tag)}'); return false;" type="button">#${escapeHtml(tag)}</button>
    `;
  }).join('');
}

/* Renders Sidebar Latest Posts from published collection (excluding featured article) */
function renderLatestPosts() {
  const container = document.getElementById('blog-latest-posts-list');
  if (!container) return;

  const published = getPublishedBlogPosts();
  if (published.length === 0) {
    container.innerHTML = '<div style="font-size:0.85rem; color:var(--text-muted);">No posts available.</div>';
    return;
  }

  const featured = getFeaturedPost(published);
  // Exclude featured article from sidebar latest posts if other published posts exist
  const nonFeatured = published.filter(p => !featured || (p.slug !== featured.slug && p.id !== featured.id));
  const latestList = (nonFeatured.length > 0 ? nonFeatured : published).slice(0, 5);

  container.innerHTML = latestList.map(p => {
    const postUrl = p.url || `blog-detail.html?id=${p.slug}`;
    const imgPath = p.featuredImage || p.image;
    const formattedDate = formatDate(p.publishedAt || p.publishDate || p.date);
    const sidebarAlt = p.imageAlt || p.title || '';
    const thumbHtml = imgPath
      ? (p.imageContain
          ? (p.imageFrameAspect
              ? `<div style="width:68px; aspect-ratio:${p.imageFrameAspect}; background:${p.imageBg || '#eef4f8'}; border-radius:8px; padding:4px; display:flex; align-items:center; justify-content:center; flex-shrink:0;"><img src="${imgPath}" alt="${escapeHtml(sidebarAlt)}" style="max-width:100%; max-height:100%; width:auto; height:auto; object-fit:contain; border-radius:2px; border:1px solid #cbd5e1;" loading="lazy" /></div>`
              : `<img src="${imgPath}" alt="${escapeHtml(sidebarAlt)}" style="width:68px; height:auto; aspect-ratio:${p.imageWidth || 1672} / ${p.imageHeight || 941}; object-fit:contain; background:#fbf4ea; border-radius:8px; flex-shrink:0;" loading="lazy" />`)
          : `<img src="${imgPath}" alt="${escapeHtml(sidebarAlt)}" style="width:48px; height:48px; object-fit:cover; border-radius:8px; flex-shrink:0;" loading="lazy" />`)
      : `<div style="width:48px; height:48px; border-radius:8px; background:var(--grad-navy-teal); color:white; display:flex; align-items:center; justify-content:center; font-size:1.2rem; flex-shrink:0;">${getCategoryEmoji(p.category)}</div>`;

    return `
      <div class="latest-post-item" style="display:flex; gap:12px; align-items:center; margin-bottom:14px;">
        ${thumbHtml}
        <div style="flex:1; min-width:0;">
          <a href="${postUrl}" style="font-size:0.85rem; font-weight:700; color:var(--navy); line-height:1.3; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
            ${escapeHtml(p.title || '')}
          </a>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:3px;">
            <span>📅 ${formattedDate}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function formatDate(dateStr) {
  if (!dateStr) return 'Aug 2026';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

function bindBlogEvents() {
  const searchInput = document.getElementById('blog-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      currentBlogSearch = searchInput.value.trim();
      currentBlogPage = 1;
      updateUrlParams();
      renderBlogGrid();
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        currentBlogSearch = searchInput.value.trim();
        currentBlogPage = 1;
        updateUrlParams();
        renderBlogGrid();
      }
    });
  }

  // Category click handler delegation
  const categoriesContainer = document.getElementById('blog-categories-list');
  if (categoriesContainer) {
    categoriesContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.blog-category-link');
      if (btn) {
        e.preventDefault();
        const cat = btn.getAttribute('data-category') || btn.querySelector('span')?.textContent.trim() || 'all';
        filterBlogCategory(cat);
      }
    });
  }

  // Tag click handler delegation
  const tagsContainer = document.getElementById('blog-tags-list');
  if (tagsContainer) {
    tagsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.blog-tag');
      if (btn) {
        e.preventDefault();
        const tag = btn.getAttribute('data-tag') || btn.textContent.replace(/^#/, '').trim();
        searchBlogTag(tag);
      }
    });
  }

  // Pagination click handler delegation
  const paginationContainer = document.getElementById('blog-pagination');
  if (paginationContainer) {
    paginationContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.pagination-btn');
      if (btn && !btn.classList.contains('disabled')) {
        e.preventDefault();
        const pageAttr = btn.getAttribute('data-page');
        if (pageAttr) {
          changeBlogPage(parseInt(pageAttr, 10));
        }
      }
    });
  }

  const sidebarNewsForm = document.getElementById('sidebar-newsletter-form');
  sidebarNewsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = sidebarNewsForm.querySelector('button');
    const emailEl = sidebarNewsForm.querySelector('input[type="email"]');

    if (window.submitNovaForm) {
      await submitNovaForm({
        form: sidebarNewsForm,
        submitBtn,
        loadingText: 'Subscribed...',
        data: {
          email: emailEl?.value.trim() || '',
          message: 'Blog Sidebar Newsletter Subscription'
        }
      });
    } else {
      alert('Thank you for subscribing to our Career Newsletter!');
    }
  });
}

function initBlog() {
  readUrlParams();
  const posts = getPublishedBlogPosts();
  if (posts.length === 0 && getRawBlogPosts().length === 0) {
    setTimeout(initBlog, 100);
    return;
  }
  renderFeaturedPost();
  renderBlogGrid();
  renderBlogCategories();
  renderBlogTags();
  renderLatestPosts();
  bindBlogEvents();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initBlog);
} else {
  initBlog();
}

window.addEventListener('popstate', () => {
  readUrlParams();
  renderBlogGrid();
  renderBlogCategories();
  renderBlogTags();
  renderLatestPosts();
});

function getInitials(name) {
  if (!name) return 'NS';
  return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
}

function getCategoryEmoji(cat) {
  const map = {
    'Career Advice': '🎯',
    'Career Guidance': '🎯',
    'AI Digital Marketing': '🚀',
    'Digital Marketing': '📊',
    'Design': '🎨',
    'Graphic Design': '🎨',
    'Freelancing': '💼',
    'AI & Technology': '🤖',
    'AI & Automation': '🤖',
    'Content Creation': '🎥',
    'Motion Graphics': '🎥',
    'Video Editing': '🎬',
    'Kids Education': '👨‍💻',
    'Student Success': '🎓',
    'Programming': '💻',
    'Web Development': '💻',
    'Founder Story': '🚀'
  };
  return map[cat] || '💡';
}

function getCategoryGradient(cat) {
  const map = {
    'Career Advice': 'linear-gradient(135deg, #011731, #0599a8)',
    'Career Guidance': 'linear-gradient(135deg, #011731, #0599a8)',
    'AI Digital Marketing': 'linear-gradient(135deg, #061934, #009C9C)',
    'Digital Marketing': 'linear-gradient(135deg, #FF6B00, #FF9A3C)',
    'Design': 'linear-gradient(135deg, #EC4899, #8B5CF6)',
    'Graphic Design': 'linear-gradient(135deg, #EC4899, #8B5CF6)',
    'Freelancing': 'linear-gradient(135deg, #0599a8, #75d766)',
    'AI & Technology': 'linear-gradient(135deg, #2563EB, #0599a8)',
    'AI & Automation': 'linear-gradient(135deg, #2563EB, #0599a8)',
    'Content Creation': 'linear-gradient(135deg, #8B5CF6, #EC4899)',
    'Motion Graphics': 'linear-gradient(135deg, #8B5CF6, #EC4899)',
    'Video Editing': 'linear-gradient(135deg, #011731, #0599a8)',
    'Kids Education': 'linear-gradient(135deg, #75d766, #0599a8)',
    'Programming': 'linear-gradient(135deg, #011731, #2563EB)',
    'Web Development': 'linear-gradient(135deg, #011731, #2563EB)',
    'Founder Story': 'linear-gradient(135deg, #011731, #0599a8)'
  };
  return map[cat] || 'linear-gradient(135deg, #011731, #0599a8)';
}
