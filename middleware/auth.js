'use strict';

/**
 * Authentication / authorisation guards.
 *
 * The session only stores the user's id. On every protected request the user is
 * loaded again from MySQL, so a deleted account or a changed role takes effect
 * immediately - the role is never trusted from the cookie or the request.
 *
 *   requireAuth / requireAdmin           -> for /api routes (JSON 401 / 403)
 *   requireAuthPage / requireAdminPage   -> for HTML pages (redirect / 403 page)
 *   redirectIfAuthenticated              -> login & register pages
 */

const path = require('path');
const userModel = require('../models/user.model');
const { sendError } = require('../utils/httpError');
const { ROLES, SESSION_COOKIE_NAME } = require('../config/constants');

const PAGES_DIR = path.join(__dirname, '..', 'public', 'pages');

/** Returns the public user for this request's session, or null. */
async function currentUser(req) {
  const userId = req.session && req.session.userId;
  if (!userId) return null;
  return userModel.findById(userId); // eslint-disable-line no-return-await
}

function dropStaleSession(req) {
  if (req.session && typeof req.session.destroy === 'function') req.session.destroy(() => {});
}

function requireAuth(req, res, next) {
  currentUser(req)
    .then((row) => {
      if (!row) {
        dropStaleSession(req);
        return sendError(res, 401, 'UNAUTHENTICATED', 'Please log in to continue.');
      }
      req.user = userModel.toPublic(row);
      return next();
    })
    .catch(next);
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, (error) => {
    if (error) return next(error);
    if (req.user.role !== ROLES.ADMIN) {
      return sendError(res, 403, 'FORBIDDEN', 'Administrator access is required.');
    }
    return next();
  });
}

function requireAuthPage(req, res, next) {
  currentUser(req)
    .then((row) => {
      if (!row) {
        dropStaleSession(req);
        res.clearCookie(SESSION_COOKIE_NAME);
        return res.redirect('/login');
      }
      req.user = userModel.toPublic(row);
      return next();
    })
    .catch(next);
}

function requireAdminPage(req, res, next) {
  requireAuthPage(req, res, (error) => {
    if (error) return next(error);
    if (req.user.role !== ROLES.ADMIN) {
      return res.status(403).sendFile(path.join(PAGES_DIR, '403.html'));
    }
    return next();
  });
}

function redirectIfAuthenticated(req, res, next) {
  currentUser(req)
    .then((row) => (row ? res.redirect('/resources') : next()))
    .catch(next);
}

module.exports = {
  requireAuth,
  requireAdmin,
  requireAuthPage,
  requireAdminPage,
  redirectIfAuthenticated,
};
