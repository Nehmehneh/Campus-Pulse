'use strict';

/**
 * Contribution Reputation - scoring rule (PROPOSED, not final).
 *
 * The group has not agreed on a final formula, so every number lives here and
 * nowhere else. Change the defaults below, or override them in `.env`
 * (see .env.example) without touching any code:
 *
 *   REPUTATION_POINTS_PER_REPORT        points for each visible report you submit
 *   REPUTATION_POINTS_PER_CONFIRMATION  points each time ANOTHER student confirms one of your reports
 *   REPUTATION_POINTS_PER_DISPUTE       points each time ANOTHER student disputes one of your reports (usually negative)
 *   REPUTATION_MINIMUM_TOTAL            lowest total a user can have (0 = never negative)
 *   REPUTATION_LEADERBOARD_SIZE         how many contributors the leaderboard shows
 *
 * total = max(MINIMUM_TOTAL,
 *             reports * PER_REPORT + confirmations * PER_CONFIRMATION + disputes * PER_DISPUTE)
 *
 * Only visible reports count: a report hidden by an admin earns nothing.
 * Nobody can vote on their own report (enforced in controllers/reports.controller.js),
 * so a user cannot confirm their way to points.
 */

const DEFAULTS = Object.freeze({
  pointsPerReport: 1,
  pointsPerConfirmation: 2,
  pointsPerDispute: -1,
  minimumTotal: 0,
  leaderboardSize: 10,
});

function integerFromEnv(env, key, fallback, min, max) {
  const raw = env[key];
  if (raw === undefined || String(raw).trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${key} must be a whole number between ${min} and ${max}`);
  }
  return value;
}

function loadRules(env = process.env) {
  return Object.freeze({
    pointsPerReport: integerFromEnv(env, 'REPUTATION_POINTS_PER_REPORT', DEFAULTS.pointsPerReport, -100, 100),
    pointsPerConfirmation: integerFromEnv(env, 'REPUTATION_POINTS_PER_CONFIRMATION', DEFAULTS.pointsPerConfirmation, -100, 100),
    pointsPerDispute: integerFromEnv(env, 'REPUTATION_POINTS_PER_DISPUTE', DEFAULTS.pointsPerDispute, -100, 100),
    minimumTotal: integerFromEnv(env, 'REPUTATION_MINIMUM_TOTAL', DEFAULTS.minimumTotal, -10000, 10000),
    leaderboardSize: integerFromEnv(env, 'REPUTATION_LEADERBOARD_SIZE', DEFAULTS.leaderboardSize, 1, 100),
  });
}

let cached;
function getRules() {
  if (!cached) cached = loadRules();
  return cached;
}

module.exports = { DEFAULTS, loadRules, getRules };
