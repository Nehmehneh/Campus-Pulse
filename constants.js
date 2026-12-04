'use strict';

/**
 * Shared constants for Campus Pulse.
 * Other members: import from here instead of re-typing category or role names.
 */

// `value` is what is stored in the database and used in API requests.
const CATEGORIES = Object.freeze([
  Object.freeze({ value: 'study_area', label: 'Study Area' }),
  Object.freeze({ value: 'computer_lab', label: 'Computer Lab' }),
  Object.freeze({ value: 'printer', label: 'Printer' }),
  Object.freeze({ value: 'cafeteria', label: 'Cafeteria' }),
]);

const CATEGORY_VALUES = Object.freeze(CATEGORIES.map((c) => c.value));

const ROLES = Object.freeze({ STUDENT: 'student', ADMIN: 'admin' });

const SESSION_COOKIE_NAME = 'campuspulse.sid';

// Field limits are mirrored in the SQL schema and in the frontend forms.
const LIMITS = Object.freeze({
  NAME_MIN: 2,
  NAME_MAX: 100,
  EMAIL_MAX: 254,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128,
  RESOURCE_NAME_MIN: 2,
  RESOURCE_NAME_MAX: 120,
  BUILDING_MAX: 100,
  LOCATION_MAX: 150,
  DESCRIPTION_MAX: 2000,
  OPENING_HOURS_MAX: 100,
  CAPACITY_MAX: 100000,
  SEARCH_MAX: 100,
});

module.exports = { CATEGORIES, CATEGORY_VALUES, ROLES, SESSION_COOKIE_NAME, LIMITS };
