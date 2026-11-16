'use strict';

/** Security headers, cache rules and basic CSRF defences. */

const { sendError } = require('../utils/httpError');

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * The CSP only allows scripts and styles served from this site: no inline
 * scripts, no inline styles, no third-party code. That is a second line of
 * defence against XSS (the first is never inserting user text as HTML).
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function securityHeaders(req, res, next) {
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
}

/** API responses can contain private data (profile, reputation): never cache them. */
function noStore(req, res, next) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  next();
}

/**
 * CSRF protection for the JSON API (in addition to SameSite=Lax cookies):
 *  - unsafe methods must send "Content-Type: application/json" - a plain HTML
 *    form on another site cannot do that;
 *  - if the browser sends an Origin header it must match this site.
 */
function csrfGuard(req, res, next) {
  if (!UNSAFE_METHODS.has(req.method)) return next();

  const origin = req.get('origin');
  if (origin) {
    let originHost;
    try {
      originHost = new URL(origin).host;
    } catch (error) {
      originHost = null;
    }
    if (originHost !== req.get('host')) {
      return sendError(res, 403, 'BAD_ORIGIN', 'Cross-site requests are not allowed.');
    }
  }

  const contentType = (req.get('content-type') || '').toLowerCase();
  if (!contentType.startsWith('application/json')) {
    return sendError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Requests must be sent as application/json.');
  }
  return next();
}

module.exports = { securityHeaders, noStore, csrfGuard, CONTENT_SECURITY_POLICY };
