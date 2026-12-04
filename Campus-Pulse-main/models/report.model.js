'use strict';

const db = require('../config/db');

function findResource(id) {
  return db.query('SELECT id, category, is_active FROM resources WHERE id = ? LIMIT 1', [id])
    .then((rows) => rows[0] || null);
}

function findReport(id) {
  return db.query('SELECT id, resource_id, user_id, is_hidden FROM reports WHERE id = ? LIMIT 1', [id])
    .then((rows) => rows[0] || null);
}

function listForResource(resourceId, viewerId, isAdmin, offset = 0) {
  return db.query(
    `SELECT r.id, r.resource_id, r.user_id, r.\`condition\` AS \`condition\`, r.comment, r.is_hidden, r.created_at,
       u.name AS reporter_name,
       SUM(v.vote = 'confirm') AS confirmations,
       SUM(v.vote = 'dispute') AS disputes,
       MAX(CASE WHEN v.user_id = ? THEN v.vote ELSE NULL END) AS my_vote
     FROM reports r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN votes v ON v.report_id = r.id
     WHERE r.resource_id = ? AND (? = 1 OR r.is_hidden = 0)
     GROUP BY r.id, r.resource_id, r.user_id, r.\`condition\`, r.comment, r.is_hidden, r.created_at, u.name
     ORDER BY r.created_at DESC, r.id DESC LIMIT 20 OFFSET ?`,
    [viewerId, resourceId, isAdmin ? 1 : 0, offset]
  );
}

function countForResource(resourceId, isAdmin) {
  return db.query('SELECT COUNT(*) AS count FROM reports WHERE resource_id = ? AND (? = 1 OR is_hidden = 0)', [resourceId, isAdmin ? 1 : 0])
    .then((rows) => Number(rows[0].count));
}

function recentDuplicate(userId, resourceId) {
  return db.query(
    'SELECT id FROM reports WHERE user_id = ? AND resource_id = ? AND created_at > DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 10 MINUTE) LIMIT 1',
    [userId, resourceId]
  ).then((rows) => Boolean(rows[0]));
}

function create({ resourceId, userId, condition, comment }) {
  return db.query(
    'INSERT INTO reports (resource_id, user_id, `condition`, comment) VALUES (?, ?, ?, ?)',
    [resourceId, userId, condition, comment]
  ).then((result) => db.query(
    `SELECT r.id, r.resource_id, r.user_id, r.\`condition\` AS \`condition\`, r.comment, r.is_hidden, r.created_at, u.name AS reporter_name
       FROM reports r JOIN users u ON u.id = r.user_id WHERE r.id = ?`, [result.insertId]
  )).then((rows) => rows[0]);
}

function upsertVote(reportId, userId, vote) {
  return db.query(
    `INSERT INTO votes (report_id, user_id, vote) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE vote = VALUES(vote), updated_at = CURRENT_TIMESTAMP`,
    [reportId, userId, vote]
  );
}

function moderate(reportId, isHidden) {
  return db.query('UPDATE reports SET is_hidden = ? WHERE id = ?', [isHidden ? 1 : 0, reportId]);
}

function counts(reportId) {
  return db.query(
    `SELECT SUM(vote = 'confirm') AS confirmations, SUM(vote = 'dispute') AS disputes
       FROM votes WHERE report_id = ?`, [reportId]
  ).then((rows) => rows[0]);
}

module.exports = { findResource, findReport, listForResource, countForResource, recentDuplicate, create, upsertVote, moderate, counts };
