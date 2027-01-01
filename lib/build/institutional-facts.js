'use strict';
/**
 * Institutional facts — single approved source for public business information.
 *
 * Reads data/institutional-facts.json and exposes:
 *   - getFacts()            full record (build-time only; contains unpublishable entries)
 *   - getPublicFacts()      the projection that may reach HTML, JSON-LD and the runtime bundle
 *   - counts()              { courses, academies } computed from the canonical course data
 *   - studentsTrained()     "500+"
 *   - applyFactTokens(html) fills <el data-fact="students.trained.label">…</el> text and
 *                           <meta data-fact-attr="content:brand.name" content="…"> attributes
 *
 * Nothing marked publishable:false is included in getPublicFacts(); ISO and Skill India are
 * exposed only as { publicClaimAllowed:false } so templates can keep a disabled slot.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const FACTS_PATH = path.join(ROOT, 'data', 'institutional-facts.json');

let _facts = null;
function getFacts() {
  if (!_facts) _facts = JSON.parse(fs.readFileSync(FACTS_PATH, 'utf8'));
  return _facts;
}

function counts() {
  const courseData = require(path.join(ROOT, 'js', 'course-data.js'));
  return {
    courses: courseData.getPublishedCourses().length,
    academies: courseData.getTotalAcademiesCount()
  };
}

function studentsTrained() { return getFacts().students.trained.display; }

/** Public projection. Keep this explicit: adding a field here is a publication decision. */
function getPublicFacts() {
  const f = getFacts();
  const c = counts();
  const must = (section, name) => {
    if (!section || section.publishable !== true) throw new Error(`institutional-facts: ${name} is not publishable`);
    return section;
  };
  const brand = must(f.brand, 'brand');
  const msme = must(f.msme, 'msme');
  const trained = must(f.students.trained, 'students.trained');
  const classroom = must(f.delivery.classroom, 'delivery.classroom');
  const online = must(f.delivery.online, 'delivery.online');
  const contact = must(f.contact, 'contact');
  const courseSelection = must(f.courseSelection, 'courseSelection');
  const careerSupport = must(f.careerSupport, 'careerSupport');
  const founder = must(f.founder, 'founder');
  return {
    version: f.version,
    brand: { name: brand.name, legalName: brand.legalName, alternateName: brand.alternateName, tagline: brand.tagline, website: brand.website, logo: brand.logo },
    counts: { courses: c.courses, academies: c.academies, coursesDisplay: `${c.courses}+`, academiesDisplay: String(c.academies) },
    students: { trained: { value: trained.value, display: trained.display, label: trained.label, sentence: trained.sentence, scope: trained.scope } },
    msme: {
      label: msme.label, linkText: msme.linkText, pageUrl: msme.pageUrl, udyamRegistrationNumber: msme.udyamRegistrationNumber,
      enterpriseType: msme.enterpriseType, verifyUrl: msme.verifyUrl, certificateImage: msme.certificateImage,
      certificateThumbnail: msme.certificateThumbnail, certificatePdf: msme.certificatePdf, disclaimer: msme.disclaimer,
      dateOfRegistration: msme.dateOfRegistration
    },
    iso: { publicClaimAllowed: false },
    skillIndia: { publicClaimAllowed: false },
    reviews: {
      aggregateRatingPublishable: f.reviews.aggregateRatingPublishable === true,
      perCourseRatingPublishable: f.reviews.perCourseRatingPublishable === true,
      platformAttributionAllowed: f.reviews.platformAttributionAllowed === true,
      neutralHeading: f.reviews.neutralHeadings[0],
      neutralSourceLabel: f.reviews.neutralSourceLabel
    },
    perCourseEnrolmentCountsPublishable: f.students.perCourseEnrolmentCountsPublishable === true,
    delivery: {
      classroom: { campusName: classroom.campusName, city: classroom.city, state: classroom.state, postalCode: classroom.postalCode, country: classroom.country, statement: classroom.statement, citiesSummary: classroom.citiesSummary, citiesShort: classroom.citiesShort, campusCount: classroom.campusCount, headOfficeCampusId: classroom.headOfficeCampusId },
      online: { statement: online.statement, cityStatement: online.cityStatement },
      campuses: (f.delivery.campuses || []).filter(c => c.publishable === true).map(c => ({ id: c.id, headOffice: c.headOffice === true, label: c.label, name: c.name, shortName: c.shortName, cityLabel: c.cityLabel, streetAddress: c.streetAddress, addressLocality: c.addressLocality, addressRegion: c.addressRegion, postalCode: c.postalCode, addressCountry: c.addressCountry, displayAddress: c.displayAddress, mapUrl: c.mapUrl || null, geo: c.geo || null, registryLocationId: c.registryLocationId || null })),
      otherPhysicalLocations: (f.delivery.campuses || []).filter(c => c.publishable === true).length > 1
    },
    contact: { phone: contact.phone, phoneE164: contact.phoneE164, whatsapp: contact.whatsapp, email: contact.email, emailOfficial: contact.emailOfficial || contact.email, emails: Array.isArray(contact.emails) && contact.emails.length ? contact.emails : [contact.email], openingHours: contact.openingHours, googleMaps: contact.googleMaps, googleBusinessProfile: contact.googleBusinessProfile },
    social: { profiles: (f.social && Array.isArray(f.social.profiles)) ? f.social.profiles.slice() : [], twitterHandle: (f.social && f.social.twitterHandle) || null },
    founder: { name: founder.name, role: founder.role, profileUrl: founder.profileUrl, experienceStatement: founder.experienceStatement, experienceScope: founder.experienceScope },
    foundingDatePublishable: f.history.foundingDatePublishable === true,
    courseSelection: {
      heading: courseSelection.heading, supportingCopy: courseSelection.supportingCopy, clarification: courseSelection.clarification,
      cardBadge: courseSelection.cardBadge, decisionSupport: courseSelection.decisionSupport
    },
    careerSupport: { label: careerSupport.label, availability: careerSupport.availability, description: careerSupport.description },
    seo: {
      homeDescription: `Nova Skills: ${c.courses}+ practical courses, ${c.academies} academies. Live online across India, campuses in ${classroom.citiesShort}. Real projects, placement help.`, // 140–160 chars
      homeSocialDescription: `Practical skills institute: ${c.academies} academies, ${c.courses}+ courses, live online across India and classroom training in ${classroom.citiesShort}. Real projects and placement assistance on eligible courses.`,
      homeImageAlt: 'Nova Skills — Practical Skills Training Institute',
      successStoriesDescription: `Nova Skills student feedback and success stories. See how more than ${trained.value} students built practical skills through live, project-based training.`
    }
  };
}

/** Resolve "a.b.c" against the public facts. */
function lookup(key) {
  const parts = String(key).split('.');
  let cur = getPublicFacts();
  for (const p of parts) {
    if (cur === null || cur === undefined || !(p in Object(cur))) return undefined;
    cur = cur[p];
  }
  return cur;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const TEXT_RE = /(<([a-zA-Z][\w-]*)\b[^>]*\bdata-fact="([\w.-]+)"[^>]*>)([^<]*)(<\/\2>)/g;
const ATTR_RE = /<[^>]*\bdata-fact-attr="([\w-]+):([\w.-]+)"[^>]*>/g;

/**
 * Fill fact markers in a hand-maintained HTML document. Returns { html, applied, unresolved }.
 * Elements with data-fact must contain text only (no child elements).
 */
function applyFactTokens(html) {
  let applied = 0; const unresolved = [];
  let out = html.replace(TEXT_RE, (m, open, tag, key, _text, close) => {
    const v = lookup(key);
    if (v === undefined || typeof v === 'object') { unresolved.push(key); return m; }
    applied++;
    return `${open}${escapeHtml(v)}${close}`;
  });
  out = out.replace(ATTR_RE, (m, attr, key) => {
    const v = lookup(key);
    if (v === undefined || typeof v === 'object') { unresolved.push(key); return m; }
    const re = new RegExp(`\\b${attr}="[^"]*"`);
    if (!re.test(m)) { unresolved.push(`${attr}:${key}`); return m; }
    applied++;
    return m.replace(re, `${attr}="${escapeHtml(v)}"`);
  });
  return { html: out, applied, unresolved };
}

module.exports = { ROOT, FACTS_PATH, getFacts, getPublicFacts, counts, studentsTrained, lookup, applyFactTokens, escapeHtml };
