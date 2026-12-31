/**
 * Cloudflare Pages Edge Middleware for Course-Specific Initial HTML
 * Intercepts /course-detail and /course-detail.html to serve course-specific initial HTML
 * before client JavaScript execution, preserving existing public URLs.
 */

import { RENDERED_COURSES, ALL_VALID_COURSE_IDS, COURSE_ALIASES, COURSE_NOT_FOUND_HTML } from './_rendered_courses.js';

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, '');
  // Redirect base (NEW-P05H-04): stay on the deployment that served the request when it is a known Nova Skills host
  // (production, a Pages preview / branch alias, or a local dev server); anything else goes to production.
  const KNOWN_HOST = /^(?:(?:www\.)?novaskills\.in|(?:[a-z0-9-]+\.)?nova-skills-website\.pages\.dev|localhost|127\.0\.0\.1)$/i;
  const base = KNOWN_HOST.test(url.hostname) ? url.origin : 'https://novaskills.in';

  // Intercept /course-detail and /course-detail.html
  if (pathname === '/course-detail' || pathname === '/course-detail.html') {
    const rawId = (url.searchParams.get('id') || url.searchParams.get('course') || '').trim();

    // 1. If no course ID is specified, redirect permanently to course catalog
    if (!rawId) {
      return Response.redirect(base + '/courses', 301);
    }
    const retiredCourseRedirects = {
      'twinmotion-cert': '/academies/3d/'
    };
    if (Object.prototype.hasOwnProperty.call(retiredCourseRedirects, rawId.toLowerCase())) {
      return Response.redirect(base + retiredCourseRedirects[rawId.toLowerCase()], 301);
    }

    // 2. Resolve alias or legacy parameter
    const id = COURSE_ALIASES[rawId] || rawId;
    const hasLegacyCourseParam = url.searchParams.has('course');
    const isAliased = Boolean(COURSE_ALIASES[rawId] && COURSE_ALIASES[rawId] !== rawId);
    const isCleanPath = pathname === '/course-detail.html';

    // 3. Permanent 301 redirect if using legacy parameter, alias ID, or path without .html
    if (hasLegacyCourseParam || isAliased || !isCleanPath) {
      const redirectUrl = new URL(base + '/course-detail.html');
      redirectUrl.searchParams.set('id', id);
      for (const [key, value] of url.searchParams.entries()) {
        if (key !== 'id' && key !== 'course') {
          redirectUrl.searchParams.set(key, value);
        }
      }
      return Response.redirect(redirectUrl.toString(), 301);
    }

    // 4. Environment-specific robots tag (production index vs preview noindex)
    const isProduction = url.hostname === 'novaskills.in' || url.hostname === 'www.novaskills.in';
    const robotsTag = isProduction ? 'index, follow' : 'noindex, nofollow';

    // 5. If pre-rendered, return course-specific HTML with status 200 OK
    if (RENDERED_COURSES[id]) {
      return new Response(RENDERED_COURSES[id], {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate',
          'X-Robots-Tag': robotsTag
        }
      });
    }

    // 6. If unknown/invalid course ID, return 404 Not Found response
    if (!ALL_VALID_COURSE_IDS.has(id)) {
      return new Response(COURSE_NOT_FOUND_HTML, {
        status: 404,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Robots-Tag': 'noindex, follow'
        }
      });
    }

    // 7. For any other course ID, pass through to shared client template
    return context.next();
  }

  return context.next();
}
