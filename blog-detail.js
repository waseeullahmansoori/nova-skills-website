/* ============================================================
   NOVA SKILLS — Blog Detail Page Logic
   Renders article details, builds TOC dynamically, social sharing
   ============================================================ */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const post = getTargetPost();
  if (post) {
    if (post.url && post.url.startsWith('/blog/')) {
      window.location.replace(post.url);
      return;
    }
    populateArticle(post);
    buildTableOfContents();
    renderRelatedArticles(post);
    bindCommentForm();
  }
});

function getTargetPost() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id') || 'ai-jobs-india-2026';
  return NS_BLOG_POSTS.find(p => p.slug === id || p.id === parseInt(id,10)) || NS_BLOG_POSTS[0];
}

function populateArticle(post) {
  // Title & Head
  const pageTitleText = `${post.title} — Nova Skills Blog`;
  document.title = pageTitleText;
  const pageTitle = document.getElementById('page-title');
  if (pageTitle) pageTitle.textContent = pageTitleText;

  const canonicalUrl = `https://novaskills.in/blog-detail.html?id=${post.slug || post.id}`;
  const canonicalEl = document.getElementById('page-canonical') || document.querySelector('link[rel="canonical"]');
  if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);

  const metaDesc = document.getElementById('meta-desc');
  if (metaDesc) metaDesc.content = post.excerpt;

  // Map specific OG / Twitter images for blog posts
  const blogImageMap = {
    'ai-digital-marketing-2027-build-ai-marketing-team': 'https://novaskills.in/images/seo/og-blog-ai-digital-marketing-2027.jpg',
    'ai-video-editing-motion-graphics-antigravity-guide': 'https://novaskills.in/images/blog/nova-skills-ai-video-editing-antigravity-guide.webp',
    'ai-video-editing-reel-opening': 'https://novaskills.in/images/blog/nova-skills-reel-opening.webp',
    'ai-skills-future-careers-2027-2030': 'https://novaskills.in/images/seo/ai-skills-future-careers-2027-2030.jpg',
    'high-demand-courses-2027-ai-skills-careers': 'https://novaskills.in/images/seo/high-demand-courses-2027-ai-skills-careers.jpg',
    'ai-seo-geo-digital-marketing-2026': 'https://novaskills.in/images/seo/ai-seo-geo-digital-marketing-2026.jpg',
    'waseeullah-mansoori': 'https://novaskills.in/images/seo/waseeullah-mansoori.png',
    'ai-jobs-india-2026': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'digital-marketing-salary-india': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'learn-graphic-design-beginner-guide': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'freelancing-fiverr-india-guide': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'n8n-ai-automation-beginners': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'youtube-channel-monetise-2026': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'chatgpt-prompts-marketing': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'kids-coding-benefits-india': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026',
    'python-vs-javascript-2026': 'https://novaskills.in/public/images/seo/og-banner.png?v=2026'
  };
  const blogImg = post.featuredImage || blogImageMap[post.slug] || 'https://novaskills.in/public/images/seo/og-banner.png?v=2026';

  // Open Graph Updates
  const ogUrl = document.getElementById('og-url') || document.querySelector('meta[property="og:url"]');
  if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);

  const ogTitle = document.getElementById('og-title') || document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', pageTitleText);

  const ogDesc = document.getElementById('og-desc') || document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', post.excerpt);

  const ogImg = document.getElementById('og-image') || document.querySelector('meta[property="og:image"]');
  if (ogImg) ogImg.setAttribute('content', blogImg);

  const ogImgSecure = document.getElementById('og-image-secure') || document.querySelector('meta[property="og:image:secure_url"]');
  if (ogImgSecure) ogImgSecure.setAttribute('content', blogImg);

  const ogImgAlt = document.getElementById('og-image-alt') || document.querySelector('meta[property="og:image:alt"]');
  if (ogImgAlt) ogImgAlt.setAttribute('content', post.title);

  const articlePub = document.getElementById('article-published') || document.querySelector('meta[property="article:published_time"]');
  if (articlePub && post.date) articlePub.setAttribute('content', new Date(post.date).toISOString());

  const articleAuth = document.getElementById('article-author') || document.querySelector('meta[property="article:author"]');
  if (articleAuth && post.author) articleAuth.setAttribute('content', post.author);

  // Twitter (X) Card Updates
  const twTitle = document.getElementById('tw-title') || document.querySelector('meta[name="twitter:title"]');
  if (twTitle) twTitle.setAttribute('content', pageTitleText);

  const twDesc = document.getElementById('tw-desc') || document.querySelector('meta[name="twitter:description"]');
  if (twDesc) twDesc.setAttribute('content', post.excerpt);

  const twImg = document.getElementById('tw-image') || document.querySelector('meta[name="twitter:image"]');
  if (twImg) twImg.setAttribute('content', blogImg);

  const twImgAlt = document.getElementById('tw-image-alt') || document.querySelector('meta[name="twitter:image:alt"]');
  if (twImgAlt) twImgAlt.setAttribute('content', post.title);

  // Breadcrumb & Header
  const bcTitle = document.getElementById('breadcrumb-article-title');
  if (bcTitle) bcTitle.textContent = post.title.substring(0, 30) + '...';

  const category = document.getElementById('article-category');
  if (category) category.textContent = post.category;

  const title = document.getElementById('article-title');
  if (title) title.textContent = post.title;

  const avatar = document.getElementById('article-author-avatar');
  if (avatar) avatar.textContent = getInitials(post.author);

  const authorName = document.getElementById('article-author-name');
  if (authorName) authorName.textContent = post.author;

  const authorRole = document.getElementById('article-author-role');
  if (authorRole) authorRole.textContent = post.authorRole;

  const date = document.getElementById('article-date');
  if (date) date.textContent = formatDate(post.date);

  const readTime = document.getElementById('article-read-time');
  if (readTime) readTime.textContent = `${post.readTime} min read`;

  // Hero graphic
  const heroGraphic = document.getElementById('article-hero-graphic');
  if (heroGraphic) {
    heroGraphic.style.background = getCategoryGradient(post.category);
    heroGraphic.innerHTML = `<span style="font-size:5rem; filter:drop-shadow(0 12px 24px rgba(0,0,0,0.3));">${getCategoryEmoji(post.category)}</span>`;
  }

  // Article Body Prose
  const body = document.getElementById('article-body');
  if (body) {
    body.innerHTML = `
      <p class="article-excerpt"><strong>Summary:</strong> ${post.excerpt}</p>

      <h2 id="section-1">1. Executive Overview & Industry Trends</h2>
      <p>
        The Indian job market is undergoing a massive transformation. As companies rapidly adopt AI, automation, and data-driven marketing, traditional skillsets are giving way to practical, tech-enabled competencies.
      </p>
      <p>
        According to recent industry reports, over 70% of companies in India are actively hiring professionals with practical experience in AI tools, digital strategy, full-stack programming, and creative design.
      </p>

      <div class="callout">
        <strong>💡 Key Insight:</strong> Employers no longer look at paper degrees. What matters is your portfolio of real projects, hands-on tool mastery, and proven ability to deliver results from day one.
      </div>

      <h2 id="section-2">2. Core Skills Demanded by Top Employers</h2>
      <p>Here are the non-negotiable skills driving hiring decisions across India's top tech hubs (Bengaluru, Mumbai, Delhi NCR, Hyderabad, Pune):</p>
      <ul>
        <li><strong>AI Tools & Prompt Engineering:</strong> ChatGPT, Claude, Midjourney, n8n workflow automation.</li>
        <li><strong>Performance Marketing:</strong> Meta Ads Manager, Google Ads Performance Max, GA4 Analytics.</li>
        <li><strong>Full-Stack & No-Code Development:</strong> WordPress, Webflow, Python, JavaScript, REST APIs.</li>
        <li><strong>Creative & Visual Media:</strong> Figma, Photoshop, Premiere Pro, DaVinci Resolve color grading.</li>
      </ul>

      <blockquote id="section-3">
        "The fastest way to double your salary potential in 2026 is to combine domain expertise with AI automation. Professionals who master AI tools complete 5 days of work in 1 day."
      </blockquote>

      <h2 id="section-4">4. Step-by-Step Action Plan to Get Hired</h2>
      <ol>
        <li><strong>Identify Your Niche:</strong> Choose 1 of Nova Skills' 12 specialized Academies based on your natural strengths.</li>
        <li><strong>Build Live Projects:</strong> Complete at least 4 capstone projects to demonstrate real-world competence.</li>
        <li><strong>Optimise Your Online Presence:</strong> Craft an ATS-friendly resume and a compelling LinkedIn profile.</li>
        <li><strong>Leverage Placement Support:</strong> Connect directly with Nova Skills' network of industry hiring connections.</li>
      </ol>

      <h2 id="section-5">5. Conclusion & Next Steps</h2>
      <p>
        The future belongs to proactive learners. Whether you want to land a full-time corporate role, switch careers, or build a 6-figure freelance business from home, practical skills are your ultimate currency.
      </p>
    `;
  }

  // Author Box
  const authorAvatarLg = document.getElementById('author-avatar-lg');
  if (authorAvatarLg) authorAvatarLg.textContent = getInitials(post.author);

  const authorNameFull = document.getElementById('author-name-full');
  if (authorNameFull) authorNameFull.textContent = post.author;

  const authorRoleFull = document.getElementById('author-role-full');
  if (authorRoleFull) authorRoleFull.textContent = `${post.authorRole} at Nova Skills`;
}

function buildTableOfContents() {
  const tocList = document.getElementById('toc-list');
  if (!tocList) return;

  const headings = document.querySelectorAll('#article-body h2');
  if (headings.length === 0) return;

  tocList.innerHTML = Array.from(headings).map((h, i) => `
    <div class="toc-item">
      <a href="#${h.id}">
        <span class="toc-num">${i + 1}</span>
        <span>${h.textContent.replace(/^\d+\.\s*/, '')}</span>
      </a>
    </div>
  `).join('');
}

function renderRelatedArticles(currentPost) {
  const container = document.getElementById('related-articles-grid');
  if (!container) return;

  const raw = (typeof window !== 'undefined' && window.NS_BLOG_POSTS) || (typeof NS_BLOG_POSTS !== 'undefined' ? NS_BLOG_POSTS : []);
  const publishedOnly = raw.filter(p => {
    if (!p) return false;
    if (p.status && p.status.toLowerCase() !== 'published') return false;
    if (p.isDemo === true || p.published === false || p.draft === true) return false;
    if (p.id === currentPost.id || p.slug === currentPost.slug) return false;
    return true;
  });

  publishedOnly.sort((a, b) => {
    const timeA = new Date(a.publishedAt || a.publishDate || a.date || '2026-01-01').getTime() || 0;
    const timeB = new Date(b.publishedAt || b.publishDate || b.date || '2026-01-01').getTime() || 0;
    return timeB - timeA;
  });

  const related = publishedOnly.slice(0, 3);
  if (related.length === 0) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = related.map(p => {
    const postUrl = p.url || `blog-detail.html?id=${p.slug}`;
    const imgPath = p.featuredImage || p.image;
    const thumbContent = imgPath 
      ? `<img src="${imgPath}" alt="${p.title || ''}" style="width:100%; height:100%; object-fit:cover;" loading="lazy" />` 
      : `<span style="font-size:2.5rem;">${getCategoryEmoji(p.category)}</span>`;

    return `
      <article class="blog-card">
        <div class="blog-card-thumb" style="background:${getCategoryGradient(p.category)}; color:white; height:150px; overflow:hidden;">
          ${thumbContent}
        </div>
        <div class="blog-card-body">
          <div class="blog-card-category">${p.category}</div>
          <h3 class="blog-card-title" style="font-size:1rem;"><a href="${postUrl}">${p.title}</a></h3>
          <a href="${postUrl}" class="blog-read-more">Read Article →</a>
        </div>
      </article>
    `;
  }).join('');
}

function bindCommentForm() {
  const commentForm = document.getElementById('comment-form');
  commentForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = commentForm.querySelector('button');
    const nameEl = commentForm.querySelector('[name="name"]') || commentForm.querySelector('input[type="text"]');
    const emailEl = commentForm.querySelector('[name="email"]') || commentForm.querySelector('input[type="email"]');
    const msgEl = commentForm.querySelector('textarea');

    await submitNovaForm({
      form: commentForm,
      submitBtn,
      loadingText: 'Submitting...',
      data: {
        name: nameEl?.value.trim() || '',
        email: emailEl?.value.trim() || '',
        message: msgEl?.value.trim() || 'Blog Article Comment'
      }
    });
  });

  const articleNewsForm = document.getElementById('article-newsletter-form');
  articleNewsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = articleNewsForm.querySelector('button');
    const emailEl = articleNewsForm.querySelector('input[type="email"]');

    await submitNovaForm({
      form: articleNewsForm,
      submitBtn,
      loadingText: 'Subscribed...',
      data: {
        email: emailEl?.value.trim() || '',
        message: 'Blog Article Newsletter Subscription'
      }
    });
  });
}

// Social Share Handlers
window.shareTwitter = (e) => {
  e.preventDefault();
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(document.title)}&url=${encodeURIComponent(window.location.href)}`, '_blank');
};

window.shareLinkedIn = (e) => {
  e.preventDefault();
  window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`, '_blank');
};

window.shareWhatsApp = (e) => {
  e.preventDefault();
  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(document.title + ' ' + window.location.href)}`, '_blank');
};

function getInitials(name) {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getCategoryEmoji(cat) {
  const map = {
    'Career Advice': '🎯', 'Digital Marketing': '📊', 'Design': '🎨',
    'Freelancing': '💼', 'AI & Technology': '🤖', 'Content Creation': '🎥',
    'Kids Education': '👨‍💻', 'Programming': '💻',
  };
  return map[cat] || '💡';
}

function getCategoryGradient(cat) {
  const map = {
    'Career Advice': 'linear-gradient(135deg, #011731, #0599a8)',
    'Digital Marketing': 'linear-gradient(135deg, #FF6B00, #FF9A3C)',
    'Design': 'linear-gradient(135deg, #8B5CF6, #EC4899)',
    'Freelancing': 'linear-gradient(135deg, #0599a8, #75d766)',
    'AI & Technology': 'linear-gradient(135deg, #0599a8, #2563EB)',
    'Content Creation': 'linear-gradient(135deg, #FF6B00, #EC4899)',
    'Kids Education': 'linear-gradient(135deg, #EC4899, #8B5CF6)',
    'Programming': 'linear-gradient(135deg, #2563EB, #0599a8)',
  };
  return map[cat] || 'var(--grad-hero)';
}
