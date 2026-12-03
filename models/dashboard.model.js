'use strict';

const db = require('../config/db');
const { estimateStatus } = require('../utils/estimateStatus');

async function listStatuses(resourceId = null) {
  const rows = await db.query(`
    SELECT s.id, s.name, s.category, s.building, s.location, r.id AS report_id,
      r.condition_code, r.created_at, r.age_seconds, r.confirmations, r.disputes
    FROM resources s
    LEFT JOIN (
      SELECT p.id, p.resource_id, p.\`condition\` AS condition_code, p.created_at,
        TIMESTAMPDIFF(SECOND, p.created_at, CURRENT_TIMESTAMP) AS age_seconds,
        SUM(v.vote = 'confirm') AS confirmations,
        SUM(v.vote = 'dispute') AS disputes
      FROM reports p LEFT JOIN votes v ON v.report_id = p.id
      WHERE p.is_hidden = 0 AND p.created_at > CURRENT_TIMESTAMP - INTERVAL 120 MINUTE
        AND p.created_at <= CURRENT_TIMESTAMP
      GROUP BY p.id, p.resource_id, p.\`condition\`, p.created_at
    ) r ON r.resource_id = s.id
    WHERE s.is_active = 1${resourceId === null ? '' : ' AND s.id = ?'}
    ORDER BY s.name, s.id, r.created_at DESC, r.id DESC`,
  resourceId === null ? [] : [resourceId]);

  const resources = new Map();
  for (const row of rows) {
    if (!resources.has(row.id)) {
      const { id, name, category, building, location } = row;
      resources.set(id, { resource: { id, name, category, building, location }, reports: [], activeReportCount: 0 });
    }
    if (row.report_id !== null) {
      // Preserve compatibility with study-area reports created before Quiet became an observation.
      if (row.category === 'study_area' && row.condition_code === 'available') row.condition_code = 'quiet';
      resources.get(row.id).reports.push(row);
      resources.get(row.id).activeReportCount++;
    }
  }
  return Array.from(resources.values(), ({ resource, reports, activeReportCount }) => ({
    ...resource, ...estimateStatus(reports), activeReportCount,
  }));
}

async function overview() {
  const resources = await listStatuses();
  const activeReports = resources.reduce((total, resource) => total + resource.activeReportCount, 0);
  const favorable = new Set(['quiet', 'available', 'open']);
  const unfavorable = new Set(['crowded', 'limited', 'unavailable', 'full', 'closed', 'out_of_order']);
  const summaries = { favorable: 0, unfavorable: 0, mixed: 0, unknown: 0 };
  resources.forEach((resource) => {
    if (!resource.status) summaries.unknown++;
    else if (favorable.has(resource.status)) summaries.favorable++;
    else if (unfavorable.has(resource.status)) summaries.unfavorable++;
    else summaries.mixed++;
  });
  return {
    stats: { activeResources: resources.length, activeReports, recentlyObserved: resources.filter((r) => r.activeReportCount > 0).length },
    summaries,
    resources,
  };
}

async function leaderboard() {
  const rows = await db.query(`
    SELECT u.id AS userId, u.name, COUNT(*) AS confirmedReports
    FROM users u JOIN reports r ON r.user_id = u.id
    JOIN (
      SELECT report_id FROM votes GROUP BY report_id
      HAVING SUM(vote = 'confirm') > SUM(vote = 'dispute')
    ) confirmed ON confirmed.report_id = r.id
    WHERE r.is_hidden = 0
    GROUP BY u.id, u.name
    ORDER BY confirmedReports DESC, u.name, u.id LIMIT 10`);
  return rows.map((row) => ({ ...row, confirmedReports: Number(row.confirmedReports) }));
}

module.exports = { listStatuses, overview, leaderboard };
