'use strict';

/**
 * Generates Homepage Featured Course Cards & Academy Card Counts/Starting Prices in index.html
 * Consumes ONLY canonical Course Data via js/course-data.js.
 * Preserves existing homepage layout, styles, and IMG-003..IMG-008 featured visuals cleanly.
 */

const fs = require('fs');
const path = require('path');
const CourseData = require('../js/course-data.js');
const NovaCourseCard = require('../js/course-card.js');
const NovaIcons = require('../js/icon-system.js');

const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'index.html');

const FEATURED_CARD_SPECS = [
  {
    courseId: 'dm-professional',
    articleId: 'course-dm-pro',
    thumbBg: 'linear-gradient(135deg, #FF6B00 0%, #FF9A3C 50%, #FFC300 100%)',
    imgUnit: 'IMG-003',
    imgAlt: 'Curriculum workflow illustration showing multi-channel digital marketing campaign analytics',
    levelBadge: 'Beginner Friendly',
    hotTag: null,
    featureBullets: (c) => [
      `✅ ${CourseData.getCourseProjectLabel(c)}`,
      `✅ ${c.guidedHours} Guided Hours`,
      '✅ Verifiable Certificate',
      '✅ Placement Support'
    ]
  },
  {
    courseId: 'ai-mastery',
    articleId: 'course-ai-mastery',
    featuredClass: ' course-featured-card',
    thumbBg: 'linear-gradient(135deg, #0599a8 0%, #011731 50%, #75d766 100%)',
    imgUnit: 'IMG-004',
    imgAlt: 'Conceptual architecture preview showing AI agent orchestration and knowledge workflow stages',
    levelBadge: 'Beginner to Applied AI Engineer',
    hotTag: '⭐ Flagship Career',
    featureBullets: (c) => [
      `✅ ${c.curriculum.length} Modules & ${c.guidedHours} Guided Hours`,
      `✅ ${c.liveProjects} Canonical Portfolio Builds`,
      '✅ Verifiable Certificate',
      '✅ Dedicated Placement Support'
    ]
  },
  {
    courseId: 'fullstack-foundation',
    articleId: 'course-fullstack',
    thumbBg: 'linear-gradient(135deg, #2563EB 0%, #0599a8 100%)',
    imgUnit: 'IMG-005',
    imgAlt: 'Full-stack programming workstation illustration with code editor and responsive web app preview',
    levelBadge: 'Beginner Friendly',
    hotTag: null,
    featureBullets: (c) => [
      `✅ ${CourseData.getCourseProjectLabel(c)}`,
      '✅ Verifiable Certificate',
      '✅ Placement Support',
      '✅ Code Reviews'
    ]
  },
  {
    courseId: 'creative-design',
    articleId: 'course-design',
    thumbBg: 'linear-gradient(135deg, #8B5CF6 0%, #EC4899 100%)',
    imgUnit: 'IMG-006',
    imgAlt: 'Brand identity system and packaging design showcase boards in navy, teal, and amber',
    levelBadge: 'Beginner Friendly',
    hotTag: null,
    featureBullets: (c) => [
      `✅ ${CourseData.getCourseProjectLabel(c)}`,
      '✅ Verifiable Certificate',
      '✅ Placement Support',
      '✅ Portfolio Building'
    ]
  },
  {
    courseId: 'ai-integrated-video-editing-motion-graphics-professional',
    articleId: 'course-video',
    thumbBg: 'linear-gradient(135deg, #EF4444 0%, #F97316 100%)',
    imgUnit: 'IMG-007',
    imgAlt: 'Non-linear video editing timeline and color-grading preview interface illustration',
    levelBadge: 'Intermediate',
    hotTag: null,
    featureBullets: (c) => [
      `✅ ${CourseData.getCourseProjectLabel(c)}`,
      '✅ Verifiable Certificate',
      '✅ Placement Support',
      '✅ Showreel Building'
    ]
  },
  {
    courseId: 'dm-mastery',
    articleId: 'course-dm-mastery',
    thumbBg: 'linear-gradient(135deg, #FF6B00 0%, #8B5CF6 100%)',
    imgUnit: 'IMG-008',
    imgAlt: 'Omnichannel digital marketing strategy and performance reporting dashboard illustration',
    levelBadge: 'Advanced',
    hotTag: null,
    featureBullets: (c) => [
      `✅ ${CourseData.getCourseProjectLabel(c)}`,
      '✅ Verifiable Certificate',
      '✅ Placement Support',
      '✅ Freelancing Module'
    ]
  }
];

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escJsStr(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function renderFeaturedCard(spec) {
  const c = CourseData.getCourseById(spec.courseId);
  if (!c) throw new Error(`Missing canonical course for homepage featured card: ${spec.courseId}`);
  const bullets = spec.featureBullets(c).map(b => String(b).replace(/^✅\s*/, ''));
  return `          <!-- ${escHtml(c.name)} (${c.id}) -->\n` + NovaCourseCard.render(c, {
    tag: 'article', id: spec.articleId, extraClass: (spec.featuredClass || '').trim(),
    thumbBg: spec.thumbBg, levelBadge: spec.levelBadge, hotTag: spec.hotTag || null, features: bullets,
    image: { desktop: `/public/assets/nova-images/desktop/${spec.imgUnit}.webp`, mobile: `/public/assets/nova-images/mobile/${spec.imgUnit}.webp`, alt: spec.imgAlt, mimeType: 'image/webp', width: 960, height: 720, mobileWidth: 720, mobileHeight: 540 },
    loading: 'lazy', sourceCta: 'home_featured_card',
    deps: { courseData: CourseData, icons: NovaIcons }
  }).trim();
}

function updateHomepage() {
  let html = fs.readFileSync(INDEX_PATH, 'utf8');
  const eol = html.includes('\r\n') ? '\r\n' : '\n';

  // 1. Sync all 12 academy cards counts + starting prices dynamically
  for (const acad of CourseData.getAllAcademies()) {
    const count = CourseData.getAcademyCourseCount(acad.id);
    const minFee = CourseData.getAcademyStartingPrice(acad.id);
    const countRegex = new RegExp(`(<span class="meta-badge"[^>]*data-academy-course-badge="${acad.id}"[^>]*>)[^<]*(<\\/span>\\s*\\r?\\n\\s*<span class="meta-badge"[^>]*>)[^<]*(<\\/span>)`, 'g');
    html = html.replace(countRegex, `$1${count} Courses</span>${eol}              <span class="meta-badge" data-academy-price-badge="${acad.id}">From ${CourseData.formatPriceINR(minFee)}$3`);
    // Also handle if data-academy-price-badge already exists
    const existingPriceRegex = new RegExp(`(<span class="meta-badge"[^>]*data-academy-price-badge="${acad.id}"[^>]*>)[^<]*(<\\/span>)`, 'g');
    html = html.replace(existingPriceRegex, `$1From ${CourseData.formatPriceINR(minFee)}$2`);
  }

  // 2. Sync all 6 Featured Course cards from canonical records
  const cardsHtml = FEATURED_CARD_SPECS.map(renderFeaturedCard).join('\n\n');
  // Consume the trailing whitespace before the closing </div> so repeated builds do not accumulate blank lines
  const gridRegex = /(<div class="courses-grid" id="courses-grid">)[\s\S]*?(?=<\/div>\s*\r?\n\s*<!-- View All CTA -->)/;
  if (!gridRegex.test(html)) {
    throw new Error('Could not locate #courses-grid inside index.html');
  }
  html = html.replace(gridRegex, `$1\n\n${cardsHtml}\n        `);

  // 3. Sync canonical global count spans + View All link
  const totalCount = CourseData.getGlobalCourseCount();
  html = html.replace(/(<div class="stat-card" data-stat="courses" data-count=")[^"]+(")/g, `$1${totalCount}$2`);
  html = html.replace(/(<span class="canonical-courses-count">)[^<]*(<\/span>)/g, `$1${totalCount}+$2`);
  html = html.replace(/(<span class="canonical-academies-count">)[^<]*(<\/span>)/g, `$1${CourseData.getTotalAcademiesCount()}$2`);

  fs.writeFileSync(INDEX_PATH, html, 'utf8');
  console.log(`✅ Updated index.html (${totalCount} canonical courses, 12 academy starting prices, 6 featured cards synced)`);
}

updateHomepage();
