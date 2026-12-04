'use strict';

/**
 * Database access for Contribution Reputation (reads only - points are never
 * stored, they are always calculated from reports and votes, so they can never
 * get out of sync). Every value goes into the params array.
 */

const db = require('../config/db');

// One row per user: how many visible reports they wrote and how the community voted on them.
// Reports hidden by an admin (is_hidden = 1) are ignored completely.
const STATS_SQL = `
  SELECT u.id AS user_id, u.name,
    COUNT(r.id) AS reports_submitted,
    COALESCE(SUM(v.confirmations), 0) AS confirmations_received,
    COALESCE(SUM(v.disputes), 0) AS disputes_received,
    COALESCE(SUM(v.confirmations > v.disputes), 0) AS confirmed_reports,
    COALESCE(SUM(v.disputes > v.confirmations), 0) AS disputed_reports
  FROM users u
  LEFT JOIN reports r ON r.user_id = u.id AND r.is_hidden = 0
  LEFT JOIN (
    SELECT report_id,
      SUM(vote = 'confirm') AS confirmations,
      SUM(vote = 'dispute') AS disputes
    FROM votes GROUP BY report_id
  ) v ON v.report_id = r.id`;

/** Stats of one user (a row of zeros if the user has not reported anything), or null if the user does not exist. */
async function statsForUser(userId) {
  const rows = await db.query(`${STATS_SQL} WHERE u.id = ? GROUP BY u.id, u.name`, [userId]);
  return rows[0] || null;
}

/** Stats of every user who has at least one visible report. */
function statsForContributors() {
  return db.query(`${STATS_SQL} GROUP BY u.id, u.name HAVING COUNT(r.id) > 0`);
}

/** The user's latest visible reports with their votes (max 10). */
function recentReports(userId) {
  return db.query(`
    SELECT r.id, r.created_at, res.name AS resource_name,
      COALESCE(v.confirmations, 0) AS confirmations,
      COALESCE(v.disputes, 0) AS disputes
    FROM reports r
    JOIN resources res ON res.id = r.resource_id
    LEFT JOIN (
      SELECT report_id,
        SUM(vote = 'confirm') AS confirmations,
        SUM(vote = 'dispute') AS disputes
      FROM votes GROUP BY report_id
    ) v ON v.report_id = r.id
    WHERE r.user_id = ? AND r.is_hidden = 0
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT 10`, [userId]);
}

module.exports = { statsForUser, statsForContributors, recentReports };
