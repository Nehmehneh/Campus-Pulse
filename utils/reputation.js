'use strict';

/**
 * Pure reputation calculations (no database, no Express) so the formula is
 * defined in ONE place and used by both /api/reputation/me and /api/leaderboard.
 * The numbers come from config/reputation.js.
 */

function signed(value) {
  return value > 0 ? `+${value}` : String(value);
}

function plural(value, one, many) {
  return Math.abs(value) === 1 ? one : many;
}

/** Points a user has in total. `stats` uses plain numbers. */
function calculatePoints(stats, rules) {
  const raw = stats.reportsSubmitted * rules.pointsPerReport
    + stats.confirmationsReceived * rules.pointsPerConfirmation
    + stats.disputesReceived * rules.pointsPerDispute;
  return Math.max(rules.minimumTotal, raw);
}

/** Points earned by ONE report (before the minimum-total floor, which applies to the total). */
function contributionPoints(report, rules) {
  return rules.pointsPerReport
    + report.confirmations * rules.pointsPerConfirmation
    + report.disputes * rules.pointsPerDispute;
}

/** Short human sentence for one report, shown in "Recent contributions". */
function describeContribution(report) {
  const parts = [];
  if (report.confirmations > 0) parts.push(`${report.confirmations} ${plural(report.confirmations, 'confirmation', 'confirmations')}`);
  if (report.disputes > 0) parts.push(`${report.disputes} ${plural(report.disputes, 'dispute', 'disputes')}`);
  return parts.length ? `Report with ${parts.join(' and ')}` : 'Report submitted';
}

/** The rule as short sentences for the "How reputation points are earned" box (max 6, each < 200 chars). */
function describeRules(rules) {
  const lines = [
    `${signed(rules.pointsPerReport)} ${plural(rules.pointsPerReport, 'point', 'points')} for every report you submit (reports hidden by an admin do not count).`,
    `${signed(rules.pointsPerConfirmation)} ${plural(rules.pointsPerConfirmation, 'point', 'points')} each time another student confirms one of your reports.`,
    `${signed(rules.pointsPerDispute)} ${plural(rules.pointsPerDispute, 'point', 'points')} each time another student disputes one of your reports.`,
  ];
  if (rules.minimumTotal !== undefined) lines.push(`Your total never goes below ${rules.minimumTotal}.`);
  lines.push('This is a proposed scoring rule - the team may change the numbers.');
  return lines;
}

/** Converts a database row (snake_case, DECIMAL strings) to a stats object with numbers. */
function toStats(row) {
  return {
    userId: Number(row.user_id),
    name: row.name,
    reportsSubmitted: Number(row.reports_submitted || 0),
    confirmationsReceived: Number(row.confirmations_received || 0),
    disputesReceived: Number(row.disputes_received || 0),
    confirmedReports: Number(row.confirmed_reports || 0),
    disputedReports: Number(row.disputed_reports || 0),
  };
}

/**
 * Sorts contributors by points (then confirmed reports, then name) and adds
 * `rank`. Equal points and equal confirmed reports share a rank (1, 2, 2, 4 ...).
 */
function rankContributors(statsList, rules) {
  const scored = statsList.map((stats) => ({ ...stats, totalPoints: calculatePoints(stats, rules) }));
  scored.sort((a, b) => b.totalPoints - a.totalPoints
    || b.confirmedReports - a.confirmedReports
    || a.name.localeCompare(b.name)
    || a.userId - b.userId);
  let previous = null;
  return scored.map((entry, index) => {
    const tied = previous && previous.totalPoints === entry.totalPoints && previous.confirmedReports === entry.confirmedReports;
    const rank = tied ? previous.rank : index + 1;
    previous = { ...entry, rank };
    return { ...entry, rank };
  });
}

module.exports = {
  calculatePoints, contributionPoints, describeContribution, describeRules, toStats, rankContributors,
};
