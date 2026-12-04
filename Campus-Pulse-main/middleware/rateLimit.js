'use strict';

/**
 * Very small in-memory rate limiter (per IP address) used on login and
 * registration to slow down password guessing. It resets when the server
 * restarts and is not shared between several server processes - good enough
 * for this project; use a shared store for a real deployment.
 */

const { sendError } = require('../utils/httpError');

function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map(); // key -> { count, resetAt }

  function purgeExpired(now) {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }

  function middleware(req, res, next) {
    const now = Date.now();
    if (hits.size > 5000) purgeExpired(now);

    const key = req.ip || 'unknown';
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return sendError(res, 429, 'TOO_MANY_REQUESTS', message || 'Too many attempts. Please try again later.');
    }
    return next();
  }

  middleware.reset = () => hits.clear();
  return middleware;
}

module.exports = { createRateLimiter };
