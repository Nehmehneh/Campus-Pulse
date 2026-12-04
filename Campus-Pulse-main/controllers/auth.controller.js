'use strict';

/** Registration, login, logout and "who am I". */

const userModel = require('../models/user.model');
const { hashPassword, verifyPassword, verifyAgainstDummy } = require('../utils/password');
const { validateRegistration, validateLogin } = require('../utils/validators');
const { HttpError } = require('../utils/httpError');
const { SESSION_COOKIE_NAME } = require('../config/constants');

const call = (fn, context) => new Promise((resolve, reject) => {
  fn.call(context, (error) => (error ? reject(error) : resolve()));
});

/**
 * Starts a fresh session for the user. Regenerating the session id on login
 * prevents "session fixation" (an attacker pre-setting the victim's session id).
 */
async function startSession(req, userId) {
  await call(req.session.regenerate, req.session);
  req.session.userId = userId;
  await call(req.session.save, req.session);
}

async function register(req, res) {
  const { value, errors } = validateRegistration(req.body);
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', errors);
  }

  const existing = await userModel.findByEmail(value.email);
  if (existing) {
    throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this e-mail already exists.', {
      email: 'An account with this e-mail already exists.',
    });
  }

  const passwordHash = await hashPassword(value.password);
  let userId;
  try {
    userId = await userModel.createStudent({ name: value.name, email: value.email, passwordHash });
  } catch (error) {
    // Two registrations with the same e-mail at the same moment: the UNIQUE index decides.
    if (error && error.code === 'ER_DUP_ENTRY') {
      throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this e-mail already exists.', {
        email: 'An account with this e-mail already exists.',
      });
    }
    throw error;
  }

  await startSession(req, userId);
  const user = await userModel.findById(userId);
  res.status(201).json({ user: userModel.toPublic(user) });
}

async function login(req, res) {
  const { value, errors } = validateLogin(req.body);
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please enter your e-mail and password.', errors);
  }

  const row = await userModel.findByEmail(value.email);
  const ok = row ? await verifyPassword(value.password, row.password_hash) : await verifyAgainstDummy(value.password);
  if (!row || !ok) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid e-mail or password.');
  }

  await startSession(req, row.id);
  res.json({ user: userModel.toPublic(row) });
}

async function logout(req, res) {
  if (req.session) await call(req.session.destroy, req.session);
  res.clearCookie(SESSION_COOKIE_NAME);
  res.json({ message: 'You have been logged out.' });
}

/** Requires requireAuth in front of it, which fills req.user. */
function me(req, res) {
  res.json({ user: req.user });
}

module.exports = { register, login, logout, me };
