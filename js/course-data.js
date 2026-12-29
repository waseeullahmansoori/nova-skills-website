/**
 * Nova Skills — Canonical Course Data Access Layer (UMD: Node + Browser)
 * Single runtime & build-time API backed strictly by:
 *   - Node: data/courses.json, data/academies.json, data/curricula/<id>.json
 *   - Browser: window.NS_COURSES & window.NS_ACADEMIES (compiled from canonical JSONs)
 *              + lazy per-course fetch of /data/curricula/<id>.json
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(true);
  } else {
    var api = factory(false);
    root.NovaCourseData = api;
    root.NovaSkillsData = api;
    root.isCourseDemoEligible = root.isCourseDemoEligible || api.isCourseDemoEligible;
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (isNode) {
  'use strict';

  var APPROVED_STARTING_PRICE = 2900;
  var NEUTRAL_TAX_DISCLOSURE = 'The final payable amount, including any applicable taxes, will be clearly displayed before payment.';

  var COURSE_ID_ALIASES = {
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

  var ACADEMY_ALIASES = {
    'no-code-web': 'nocode',
    'video-motion': 'video',
    'career-freelancing': 'career',
    'kids-tech': 'kids',
    'office-productivity': 'office'
  };

  var ACADEMY_DIR_SLUGS = {
    'digital-marketing': 'digital-marketing',
    'ai': 'ai',
    'design': 'design',
    'programming': 'programming',
    'nocode': 'no-code-web',
    'video': 'video-motion',
    '3d': '3d',
    'career': 'career-freelancing',
    'communication': 'communication',
    'kids': 'kids-tech',
    'creator': 'creator',
    'office': 'office-productivity'
  };

  var _nodeCache = null;
  var _curriculumCache = {};

  function resolveCanonicalAcademyId(idOrSlug) {
    if (!idOrSlug) return '';
    var clean = String(idOrSlug).trim().toLowerCase();
    return ACADEMY_ALIASES[clean] || clean;
  }

  function resolveCanonicalCourseId(idOrAlias) {
    if (!idOrAlias) return '';
    var clean = String(idOrAlias).trim();
    var lower = clean.toLowerCase();
    return COURSE_ID_ALIASES[lower] || COURSE_ID_ALIASES[clean] || clean;
  }

  function toRuntimeCourse(c) {
    // Already runtime shape if no canonical nested objects
    if (!c) return null;
    if (c.pricing && c.duration && typeof c.duration === 'object') {
      var regular = c.pricing.originalPrice;
      var effective = c.pricing.currentPrice;
      var offerActive = Boolean(c.pricing.offerActive);
      var launch = offerActive ? c.pricing.launchPrice : null;
      var discountPct = c.pricing.discountPercent || 0;
      var ui = c.ui || {};
      var dur = c.duration;
      var cls = c.classification || {};
      var deliv = c.delivery || {};
      var proj = c.projects || {};
      var dirSlug = c.academySlug || ACADEMY_DIR_SLUGS[c.academyId] || c.academyId;

      return {
        id: c.id,
        slug: c.slug,
        status: c.status || 'published',
        courseNumber: c.courseNumber,
        course_number: c.courseNumber,
        academy: c.academyName || c.academy,
        academyId: c.academyId,
        academySlug: dirSlug,
        programLevel: cls.programLevel || 'Certification Course',
        programType: cls.programType || 'certification',
        courseRole: cls.courseRole || '',
        icon: ui.icon || '🎓',
        color: ui.color || 'linear-gradient(135deg, #0599a8, #011731)',
        name: c.title,
        title: c.title,
        shortTitle: c.shortTitle || c.title,
        shortDesc: (c.description && c.description.card) || '',
        fullDesc: (c.description && (c.description.full || c.description.overview || c.description.card)) || '',
        positioning: (c.description && c.description.overview) || '',
        duration: dur.displayLabel,
        durationValue: dur.value,
        durationUnit: dur.unit,
        durationMonths: dur.monthsEquivalent || 1,
        durationWeeks: dur.weeksEquivalent || 4,
        guidedHours: c.guidedHours,
        learningHours: c.guidedHours,
        hours: c.guidedHours,
        mode: deliv.displayMode || 'Hybrid',
        deliveryModes: deliv.modes || ['online-live', 'classroom'],
        level: cls.level || 'Beginner',
        price: effective,
        fee: effective,
        effective_price: effective,
        originalPrice: regular,
        originalFee: regular,
        regular_price: regular,
        regular_fee: regular,
        regularPrice: regular,
        launch_price: launch,
        launch_fee: launch,
        launchBatchFee: launch,
        offer_active: offerActive,
        discount: discountPct,
        pricing: c.pricing,
        tax: (c.pricing && (c.pricing.tax || c.pricing.gst)) || {
          type: 'GST',
          rate: 18,
          treatment: 'pending-approval',
          disclosure: NEUTRAL_TAX_DISCLOSURE
        },
        gst: (c.pricing && c.pricing.gst) || {
          rate: 18,
          treatment: 'pending-approval',
          uiDisplayLabel: NEUTRAL_TAX_DISCLOSURE
        },
        installment: c.pricing.installment,
        // No fabricated defaults: a course without a recorded rating/review/enrolment value stays null (Phase 03B).
        // Per-course ratings, review counts and enrolment numbers are published only when
        // data/institutional-facts.json allows it (owner has not confirmed their source).
        rating: (_publish.rating && typeof ui.rating === 'number') ? ui.rating : null,
        reviews: (_publish.rating && typeof ui.reviews === 'number') ? ui.reviews : null,
        students: (_publish.students && typeof ui.students === 'number') ? ui.students : null,
        featured: Boolean(ui.featured),
        tags: Array.isArray(ui.tags) ? ui.tags : [],
        liveProjects: typeof proj.primaryCount === 'number' ? proj.primaryCount : null,
        projectsCount: typeof proj.primaryCount === 'number' ? proj.primaryCount : null,
        projectDisplayLabel: proj.displayLabel || 'Portfolio Projects',
        projectSuppressNumeric: Boolean(proj.suppressNumericBadge),
        projectsMeta: proj,
        certificate: true,
        certificateMeta: c.certificate,
        placementSupport: Boolean(deliv.placementSupport),
        demo_available: Boolean(deliv.freeDemo),
        freeDemo: Boolean(deliv.freeDemo),
        tools: Array.isArray(c.tools) ? c.tools : [],
        eligibility: c.eligibility || {},
        learningOutcomes: Array.isArray(c.learningOutcomes) ? c.learningOutcomes : [],
        images: c.images || {},
        curriculumRef: c.curriculumRef || (`curricula/${c.id}.json`),
        curriculum: Array.isArray(c.modulesSummary) ? c.modulesSummary : [],
        seo: c.seo || {},
        dataQuality: c.dataQuality || { status: 'verified', reviewRequired: false, reviewNotes: [] }
      };
    }
    return c;
  }

  /** Node only: minimal public institutional facts (browser builds receive them inside NS_CANONICAL_META). */
  function readInstitutionNode(rootDir, fs, path) {
    try {
      var f = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'institutional-facts.json'), 'utf8'));
      return {
        name: f.brand.name,
        studentsTrained: f.students.trained.display,
        studentsTrainedLabel: f.students.trained.label,
        msmeLabel: f.msme.label,
        msmePageUrl: f.msme.pageUrl,
        classroomCity: f.delivery.classroom.city,
        classroomState: f.delivery.classroom.state,
        aggregateRatingPublishable: f.reviews.aggregateRatingPublishable === true,
        perCourseRatingPublishable: f.reviews.perCourseRatingPublishable === true,
        perCourseEnrolmentCountsPublishable: f.students.perCourseEnrolmentCountsPublishable === true
      };
    } catch (e) { return null; }
  }

  var _publish = { rating: false, students: false };

  function loadStore() {
    if (isNode) {
      if (!_nodeCache) {
        var fs = require('fs');
        var path = require('path');
        var rootDir = path.resolve(__dirname, '..');
        var institutionNode = readInstitutionNode(rootDir, fs, path);
        _publish = {
          rating: !!(institutionNode && institutionNode.perCourseRatingPublishable),
          students: !!(institutionNode && institutionNode.perCourseEnrolmentCountsPublishable)
        };
        var coursesDoc = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'courses.json'), 'utf8'));
        var academiesDoc = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'academies.json'), 'utf8'));
        var runtimeCourses = (coursesDoc.courses || []).map(toRuntimeCourse);
        var runtimeAcademies = (academiesDoc.academies || []).map(function (a) {
          var copy = Object.assign({}, a);
          copy.courses = runtimeCourses.filter(function (c) { return c.academyId === a.id; });
          return copy;
        });
        _nodeCache = {
          meta: {
            version: coursesDoc.version,
            approvedStartingPrice: coursesDoc.approvedStartingPrice || APPROVED_STARTING_PRICE,
            institution: institutionNode
          },
          courses: runtimeCourses,
          academies: runtimeAcademies
        };
      }
      return _nodeCache;
    }

    var g = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
    var courses = Array.isArray(g.NS_COURSES) ? g.NS_COURSES : [];
    var academies = Array.isArray(g.NS_ACADEMIES) ? g.NS_ACADEMIES : [];
    return {
      meta: g.NS_CANONICAL_META || { approvedStartingPrice: APPROVED_STARTING_PRICE },
      courses: courses,
      academies: academies
    };
  }

  function getAllCourses() {
    return loadStore().courses.slice();
  }

  function getPublishedCourses() {
    return loadStore().courses.filter(function (c) {
      return !c.status || c.status === 'published';
    });
  }

  function getCourseById(courseId) {
    if (!courseId) return null;
    var resolved = resolveCanonicalCourseId(courseId);
    var lowerResolved = resolved.toLowerCase();
    var lowerRaw = String(courseId).trim().toLowerCase();
    var list = loadStore().courses;
    return list.find(function (c) {
      return c.id === resolved || c.id.toLowerCase() === lowerResolved || c.id.toLowerCase() === lowerRaw ||
             (c.slug && (c.slug.toLowerCase() === lowerResolved || c.slug.toLowerCase() === lowerRaw));
    }) || null;
  }

  function getCourseBySlug(slug) {
    if (!slug) return null;
    var clean = String(slug).trim().toLowerCase();
    var resolved = resolveCanonicalCourseId(clean).toLowerCase();
    return loadStore().courses.find(function (c) {
      return (c.slug && c.slug.toLowerCase() === clean) || c.id.toLowerCase() === clean || c.id.toLowerCase() === resolved;
    }) || null;
  }

  function getCoursesByAcademy(academyId) {
    var canonicalId = resolveCanonicalAcademyId(academyId);
    return getPublishedCourses().filter(function (c) {
      return c.academyId === canonicalId || (c.academySlug && c.academySlug === String(academyId).toLowerCase());
    });
  }

  function getCoursesByProgramType(programType) {
    if (!programType) return getPublishedCourses();
    var target = String(programType).trim().toLowerCase();
    return getPublishedCourses().filter(function (c) {
      return (c.programType && c.programType.toLowerCase() === target) ||
             (c.programLevel && c.programLevel.toLowerCase().includes(target));
    });
  }

  function getRecommendedCourses(courseIds) {
    if (!Array.isArray(courseIds)) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < courseIds.length; i++) {
      var found = getCourseById(courseIds[i]);
      if (found && !seen[found.id]) {
        seen[found.id] = true;
        out.push(found);
      }
    }
    return out;
  }

  function getAllAcademies() {
    return loadStore().academies.slice();
  }

  function getAcademyById(academyIdOrSlug) {
    if (!academyIdOrSlug) return null;
    var clean = String(academyIdOrSlug).trim().toLowerCase();
    var canonicalId = resolveCanonicalAcademyId(clean);
    return loadStore().academies.find(function (a) {
      return a.id === canonicalId || (a.slug && a.slug.toLowerCase() === clean);
    }) || null;
  }

  function getAcademyCourseCount(academyId) {
    return getCoursesByAcademy(academyId).length;
  }

  function getAcademyStartingPrice(academyId) {
    var list = getCoursesByAcademy(academyId).filter(function (c) {
      return typeof c.price === 'number' && c.price > 0;
    });
    if (list.length === 0) return null;
    return list.reduce(function (min, c) {
      return c.price < min ? c.price : min;
    }, list[0].price);
  }

  function getGlobalCourseCount() {
    return getPublishedCourses().length;
  }

  function getTotalCoursesCount() {
    return getGlobalCourseCount();
  }

  function getTotalAcademiesCount() {
    return getAllAcademies().length;
  }

  function hydrateDOM() {
    if (typeof document === 'undefined') return;
    var courseCount = getGlobalCourseCount();
    var academyCount = getTotalAcademiesCount();
    document.querySelectorAll('.canonical-courses-count').forEach(function (el) {
      el.textContent = courseCount + '+';
    });
    document.querySelectorAll('.canonical-academies-count').forEach(function (el) {
      el.textContent = String(academyCount);
    });
    document.querySelectorAll('.canonical-starting-price').forEach(function (el) {
      el.textContent = formatPriceINR(getCanonicalStartingPrice());
    });
    var inst = getInstitution();
    if (inst && inst.studentsTrained) {
      document.querySelectorAll('.canonical-students-trained').forEach(function (el) {
        el.textContent = inst.studentsTrained;
      });
    }
  }

  /** Approved public institutional facts (owner-confirmed; see data/institutional-facts.json). */
  function getInstitution() {
    return loadStore().meta.institution || null;
  }

  /** Per-course rating / review / enrolment numbers are only rendered when the facts file allows it. */
  function isCourseStatsPublishable(kind) {
    var inst = getInstitution();
    if (!inst) return false;
    if (kind === 'rating') return inst.perCourseRatingPublishable === true;
    if (kind === 'students') return inst.perCourseEnrolmentCountsPublishable === true;
    if (kind === 'aggregate') return inst.aggregateRatingPublishable === true;
    return false;
  }

  function getCanonicalStartingPrice() {
    return loadStore().meta.approvedStartingPrice || APPROVED_STARTING_PRICE;
  }

  function isCourseDemoEligible(course) {
    if (!course) return false;
    if (typeof course.freeDemo === 'boolean') return course.freeDemo;
    if (typeof course.demo_available === 'boolean') return course.demo_available;
    var type = String(course.course_type || course.type || course.programLevel || '').toUpperCase();
    if (type.indexOf('MASTER') !== -1 || type.indexOf('PROFESSIONAL') !== -1 ||
        type.indexOf('SPECIALIZATION') !== -1 || type.indexOf('FOUNDATION') !== -1 ||
        type.indexOf('CAREER') !== -1) {
      return true;
    }
    var price = Math.max(
      typeof course.originalPrice === 'number' ? course.originalPrice : 0,
      typeof course.price === 'number' ? course.price : (parseInt(String(course.price || '').replace(/\D/g, ''), 10) || 0)
    );
    return price >= 12000;
  }

  function getCourseDetailUrl(courseOrId) {
    if (!courseOrId) return '/courses';
    var id = typeof courseOrId === 'string' ? courseOrId : courseOrId.id;
    var resolved = getCourseById(id);
    return '/course-detail.html?id=' + encodeURIComponent(resolved ? resolved.id : id);
  }

  function getCourseProjectLabel(course) {
    if (!course) return 'Portfolio Projects';
    if (course.projectDisplayLabel) return course.projectDisplayLabel;
    if (course.projectsMeta && course.projectsMeta.displayLabel) return course.projectsMeta.displayLabel;
    if (course.projectSuppressNumeric) return 'Hands-On Portfolio Projects';
    if (typeof course.liveProjects === 'number' && course.liveProjects > 0) {
      return course.liveProjects + ' Project' + (course.liveProjects === 1 ? '' : 's');
    }
    return 'Portfolio Projects';
  }

  function formatPriceINR(amount) {
    var num = typeof amount === 'number' ? amount : parseInt(String(amount || '0').replace(/\D/g, ''), 10) || 0;
    return '₹' + num.toLocaleString('en-IN');
  }

  function getCoursePricing(courseOrId) {
    var course = typeof courseOrId === 'string' ? getCourseById(courseOrId) : courseOrId;
    if (!course) return null;
    var regular = typeof course.originalPrice === 'number' ? course.originalPrice : (typeof course.regularPrice === 'number' ? course.regularPrice : (course.price || 0));
    var launch = typeof course.price === 'number' ? course.price : (typeof course.launchPrice === 'number' ? course.launchPrice : regular);
    var discountPct = (regular > launch && regular > 0) ? Math.round(((regular - launch) / regular) * 100) : (course.discount || 0);

    var taxConfig = (course.pricing && course.pricing.tax) || (course.pricing && course.pricing.gst) || course.tax || course.gst || {
      type: 'GST',
      rate: 18,
      treatment: 'pending-approval',
      verificationStatus: 'pending',
      disclosure: NEUTRAL_TAX_DISCLOSURE
    };

    var treatment = taxConfig.treatment || 'pending-approval';
    var taxCalc = calculateCourseTax({
      launchPrice: launch,
      tax: taxConfig
    });

    return {
      currency: 'INR',
      regularPrice: regular,
      launchPrice: launch,
      currentPrice: launch,
      originalPrice: regular,
      discount: {
        type: 'percentage',
        percent: discountPct,
        displayEnabled: discountPct > 0
      },
      discountPercent: discountPct,
      tax: {
        type: taxConfig.type || 'GST',
        rate: typeof taxConfig.rate === 'number' ? taxConfig.rate : 18,
        treatment: treatment,
        verificationStatus: taxConfig.verificationStatus || 'pending',
        disclosure: getGstDisclosure({ tax: taxConfig })
      },
      payable: {
        taxAmount: taxCalc.taxAmount,
        totalAmount: taxCalc.totalPayable,
        displayNote: taxCalc.displayNote
      },
      emi: {
        available: Boolean(course.installment ? course.installment.available : true),
        providerVerified: false,
        note: (course.installment && course.installment.note) || 'Flexible monthly installment options available'
      }
    };
  }

  function calculateCourseTax(pricing) {
    if (!pricing) return { taxAmount: null, totalPayable: null, displayNote: NEUTRAL_TAX_DISCLOSURE };
    var fee = typeof pricing.launchPrice === 'number' ? pricing.launchPrice : (typeof pricing.price === 'number' ? pricing.price : 0);
    var tax = pricing.tax || pricing.gst || {};
    var treatment = tax.treatment || 'pending-approval';
    var rate = typeof tax.rate === 'number' ? tax.rate : 18;

    if (treatment === 'inclusive') {
      var taxAmtInc = Math.round((fee * rate) / (100 + rate));
      return {
        taxAmount: taxAmtInc,
        totalPayable: fee,
        displayNote: '18% GST included'
      };
    } else if (treatment === 'exclusive') {
      var taxAmtExc = Math.round((fee * rate) / 100);
      return {
        taxAmount: taxAmtExc,
        totalPayable: fee + taxAmtExc,
        displayNote: '18% GST extra'
      };
    }

    return {
      taxAmount: null,
      totalPayable: null,
      displayNote: NEUTRAL_TAX_DISCLOSURE
    };
  }

  function getCourseTotalPayable(pricing) {
    var taxCalc = calculateCourseTax(pricing);
    return taxCalc.totalPayable;
  }

  function formatCoursePrice(pricingOrAmount) {
    if (typeof pricingOrAmount === 'number') return formatPriceINR(pricingOrAmount);
    if (!pricingOrAmount) return '₹0';
    var p = typeof pricingOrAmount.launchPrice === 'number' ? pricingOrAmount.launchPrice : (pricingOrAmount.price || 0);
    return formatPriceINR(p);
  }

  function getGstDisclosure(pricing) {
    if (!pricing) return NEUTRAL_TAX_DISCLOSURE;
    var tax = pricing.tax || pricing.gst || pricing;
    var treatment = tax.treatment || 'pending-approval';
    if (treatment === 'inclusive') return '18% GST included';
    if (treatment === 'exclusive') return '18% GST extra';
    return NEUTRAL_TAX_DISCLOSURE;
  }

  function getDiscountPercentage(pricing) {
    if (!pricing) return 0;
    var reg = pricing.regularPrice || pricing.originalPrice || 0;
    var launch = pricing.launchPrice || pricing.price || 0;
    if (reg > launch && reg > 0) {
      return Math.round(((reg - launch) / reg) * 100);
    }
    return pricing.discountPercent || pricing.discount || 0;
  }

  async function loadCourseCurriculum(courseId) {
    var course = getCourseById(courseId);
    var id = course ? course.id : String(courseId || '').trim();
    if (!id) return null;
    if (_curriculumCache[id]) return _curriculumCache[id];

    if (isNode) {
      var fs = require('fs');
      var path = require('path');
      var rootDir = path.resolve(__dirname, '..');
      var refPath = course && course.curriculumRef
        ? path.join(rootDir, 'data', course.curriculumRef)
        : path.join(rootDir, 'data', 'curricula', id + '.json');
      if (fs.existsSync(refPath)) {
        _curriculumCache[id] = JSON.parse(fs.readFileSync(refPath, 'utf8'));
        return _curriculumCache[id];
      }
      var legacyPath = path.join(rootDir, 'data', 'courses', id + '.json');
      if (fs.existsSync(legacyPath)) {
        _curriculumCache[id] = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
        return _curriculumCache[id];
      }
      return null;
    }

    var url = '/data/' + (course && course.curriculumRef ? course.curriculumRef : ('curricula/' + encodeURIComponent(id) + '.json'));
    try {
      var res = await fetch(url);
      if (res.ok) {
        _curriculumCache[id] = await res.json();
        return _curriculumCache[id];
      }
    } catch (err) {}

    try {
      var fallbackRes = await fetch('/data/courses/' + encodeURIComponent(id) + '.json');
      if (fallbackRes.ok) {
        _curriculumCache[id] = await fallbackRes.json();
        return _curriculumCache[id];
      }
    } catch (err2) {}

    return null;
  }

  return {
    APPROVED_STARTING_PRICE: APPROVED_STARTING_PRICE,
    COURSE_ID_ALIASES: COURSE_ID_ALIASES,
    ACADEMY_ALIASES: ACADEMY_ALIASES,
    ACADEMY_DIR_SLUGS: ACADEMY_DIR_SLUGS,
    toRuntimeCourse: toRuntimeCourse,
    resolveCanonicalCourseId: resolveCanonicalCourseId,
    resolveCanonicalAcademyId: resolveCanonicalAcademyId,
    getAllCourses: getAllCourses,
    getPublishedCourses: getPublishedCourses,
    getCourseById: getCourseById,
    getCourseBySlug: getCourseBySlug,
    getCoursesByAcademy: getCoursesByAcademy,
    getCoursesByProgramType: getCoursesByProgramType,
    getRecommendedCourses: getRecommendedCourses,
    getAllAcademies: getAllAcademies,
    getAcademyById: getAcademyById,
    getAcademyCourseCount: getAcademyCourseCount,
    getAcademyStartingPrice: getAcademyStartingPrice,
    getGlobalCourseCount: getGlobalCourseCount,
    getTotalCoursesCount: getTotalCoursesCount,
    getTotalAcademiesCount: getTotalAcademiesCount,
    hydrateDOM: hydrateDOM,
    getInstitution: getInstitution,
    isCourseStatsPublishable: isCourseStatsPublishable,
    getCanonicalStartingPrice: getCanonicalStartingPrice,
    isCourseDemoEligible: isCourseDemoEligible,
    getCourseDetailUrl: getCourseDetailUrl,
    getCourseProjectLabel: getCourseProjectLabel,
    formatPriceINR: formatPriceINR,
    loadCourseCurriculum: loadCourseCurriculum,
    NEUTRAL_TAX_DISCLOSURE: NEUTRAL_TAX_DISCLOSURE,
    getCoursePricing: getCoursePricing,
    calculateCourseTax: calculateCourseTax,
    getCourseTotalPayable: getCourseTotalPayable,
    formatCoursePrice: formatCoursePrice,
    getGstDisclosure: getGstDisclosure,
    getDiscountPercentage: getDiscountPercentage
  };
}));
