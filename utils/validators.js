'use strict';

/**
 * Server-side validation. Every function returns { value, errors }:
 *   - value  : the cleaned data (trimmed, e-mail lower-cased). Only whitelisted
 *              fields are copied, so clients cannot sneak in extra fields (e.g. "role").
 *   - errors : { fieldName: 'message' } - empty when the input is valid.
 * The browser forms use the same rules (public/js/auth.js, admin.js) for fast
 * feedback, but the server never trusts them.
 */

const { CATEGORY_VALUES, LIMITS } = require('../config/constants');

// Control characters are never legitimate in single-line fields.
const SINGLE_LINE_BAD = /[\u0000-\u001F\u007F]/;
// Descriptions may contain tabs / new lines but no other control characters.
const MULTI_LINE_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  return typeof value === 'string' ? value.trim() : value;
}

function lengthError(label, value, min, max) {
  if (value.length < min) return `${label} must be at least ${min} characters.`;
  if (value.length > max) return `${label} must be at most ${max} characters.`;
  return null;
}

function validateEmail(raw, errors) {
  const email = text(raw);
  if (typeof email !== 'string' || email === '') {
    errors.email = 'E-mail is required.';
    return '';
  }
  if (email.length > LIMITS.EMAIL_MAX || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid e-mail address.';
    return '';
  }
  return email.toLowerCase();
}

function validateRegistration(body) {
  const errors = {};
  const input = isPlainObject(body) ? body : {};

  const name = text(input.name);
  if (typeof name !== 'string' || name === '') {
    errors.name = 'Name is required.';
  } else {
    const problem = lengthError('Name', name, LIMITS.NAME_MIN, LIMITS.NAME_MAX);
    if (problem) errors.name = problem;
    else if (!NAME_PATTERN.test(name)) errors.name = 'Name may only contain letters, spaces, apostrophes, dots and hyphens.';
  }

  const email = validateEmail(input.email, errors);

  const password = input.password;
  if (typeof password !== 'string' || password === '') {
    errors.password = 'Password is required.';
  } else if (password.length < LIMITS.PASSWORD_MIN) {
    errors.password = `Password must be at least ${LIMITS.PASSWORD_MIN} characters.`;
  } else if (password.length > LIMITS.PASSWORD_MAX) {
    errors.password = `Password must be at most ${LIMITS.PASSWORD_MAX} characters.`;
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Password must contain at least one letter and one number.';
  }

  if (!errors.password && input.confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  // The role is deliberately NOT read from the request: new accounts are always students.
  return { value: { name, email, password }, errors };
}

function validateLogin(body) {
  const errors = {};
  const input = isPlainObject(body) ? body : {};
  const email = validateEmail(input.email, errors);
  const password = input.password;
  if (typeof password !== 'string' || password === '') {
    errors.password = 'Password is required.';
  } else if (password.length > LIMITS.PASSWORD_MAX) {
    errors.password = 'Invalid e-mail or password.';
  }
  return { value: { email, password }, errors };
}

function optionalText(input, key, label, max, errors, { multiline = false } = {}) {
  const raw = input[key];
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') {
    errors[key] = `${label} must be text.`;
    return '';
  }
  const value = raw.trim();
  if (value.length > max) errors[key] = `${label} must be at most ${max} characters.`;
  else if ((multiline ? MULTI_LINE_BAD : SINGLE_LINE_BAD).test(value)) errors[key] = `${label} contains invalid characters.`;
  return value;
}

function validateResource(body) {
  const errors = {};
  const input = isPlainObject(body) ? body : {};

  const name = text(input.name);
  if (typeof name !== 'string' || name === '') {
    errors.name = 'Name is required.';
  } else {
    const problem = lengthError('Name', name, LIMITS.RESOURCE_NAME_MIN, LIMITS.RESOURCE_NAME_MAX);
    if (problem) errors.name = problem;
    else if (SINGLE_LINE_BAD.test(name)) errors.name = 'Name contains invalid characters.';
  }

  const category = text(input.category);
  if (typeof category !== 'string' || !CATEGORY_VALUES.includes(category)) {
    errors.category = `Category must be one of: ${CATEGORY_VALUES.join(', ')}.`;
  }

  const building = text(input.building);
  if (typeof building !== 'string' || building === '') {
    errors.building = 'Building is required.';
  } else if (building.length > LIMITS.BUILDING_MAX) {
    errors.building = `Building must be at most ${LIMITS.BUILDING_MAX} characters.`;
  } else if (SINGLE_LINE_BAD.test(building)) {
    errors.building = 'Building contains invalid characters.';
  }

  const location = optionalText(input, 'location', 'Location', LIMITS.LOCATION_MAX, errors);
  if (!location && !errors.location) errors.location = 'Location (floor / room) is required.';

  const description = optionalText(input, 'description', 'Description', LIMITS.DESCRIPTION_MAX, errors, { multiline: true });
  const openingHours = optionalText(input, 'openingHours', 'Opening hours', LIMITS.OPENING_HOURS_MAX, errors);

  let capacity = null;
  const rawCapacity = input.capacity;
  if (rawCapacity !== undefined && rawCapacity !== null && rawCapacity !== '') {
    const asNumber = typeof rawCapacity === 'string' && /^\d+$/.test(rawCapacity.trim()) ? Number(rawCapacity) : rawCapacity;
    if (!Number.isInteger(asNumber) || asNumber < 0 || asNumber > LIMITS.CAPACITY_MAX) {
      errors.capacity = `Capacity must be a whole number between 0 and ${LIMITS.CAPACITY_MAX}.`;
    } else {
      capacity = asNumber;
    }
  }

  return { value: { name, category, building, location, description, openingHours, capacity }, errors };
}

/** Parses GET /api/resources query parameters. */
function parseResourceQuery(query, { isAdmin = false } = {}) {
  const errors = {};
  const input = isPlainObject(query) ? query : {};

  let search = '';
  if (input.search !== undefined) {
    if (typeof input.search !== 'string') errors.search = 'Search must be a single text value.';
    else if (input.search.trim().length > LIMITS.SEARCH_MAX) errors.search = `Search must be at most ${LIMITS.SEARCH_MAX} characters.`;
    else search = input.search.trim();
  }

  let category = '';
  if (input.category !== undefined && input.category !== '') {
    if (typeof input.category !== 'string' || !CATEGORY_VALUES.includes(input.category)) {
      errors.category = `Category must be one of: ${CATEGORY_VALUES.join(', ')}.`;
    } else {
      category = input.category;
    }
  }

  // Only administrators may list deactivated resources.
  const includeInactive = isAdmin && input.includeInactive === 'true';

  return { value: { search, category, includeInactive }, errors };
}

/** Parses a numeric id from the URL. Returns null if it is not a valid positive integer. */
function parseId(raw) {
  if (typeof raw !== 'string' || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  const id = Number(raw);
  return id <= 4294967295 ? id : null;
}

/** Escapes % _ \ so user text is matched literally inside LIKE. */
function escapeLike(value) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

module.exports = {
  validateRegistration,
  validateLogin,
  validateResource,
  parseResourceQuery,
  parseId,
  escapeLike,
};
