'use strict';

/** Contribution Reputation API: GET /api/reputation/me and GET /api/leaderboard. */

const reputationModel = require('../models/reputation.model');
const { getRules } = require('../config/reputation');
const {
  toStats, rankContributors, calculatePoints, contributionPoints, describeContribution, describeRules,
} = require('../utils/reputation');

/**
 * The logged-in user's reputation. The user comes from the session (req.user),
 * never from the URL or the request, so nobody can read another user's data.
 */
async function me(req, res) {
  const rules = getRules();
  const userId = req.user.id;

  const [row, contributorRows, recentRows] = await Promise.all([
    reputationModel.statsForUser(userId),
    reputationModel.statsForContributors(),
    reputationModel.recentReports(userId),
  ]);
  const stats = row ? toStats(row) : toStats({ user_id: userId, name: req.user.name });
  const ranking = rankContributors(contributorRows.map(toStats), rules);
  const position = ranking.find((entry) => entry.userId === userId);

  res.json({
    userId,
    totalPoints: calculatePoints(stats, rules),
    reportsSubmitted: stats.reportsSubmitted,
    confirmedReports: stats.confirmedReports,
    disputedReports: stats.disputedReports,
    confirmationsReceived: stats.confirmationsReceived,
    disputesReceived: stats.disputesReceived,
    rank: position ? position.rank : null,
    recentContributions: recentRows.map((item) => {
      const report = { confirmations: Number(item.confirmations), disputes: Number(item.disputes) };
      return {
        id: item.id,
        description: describeContribution(report),
        resourceName: item.resource_name,
        points: contributionPoints(report, rules),
        createdAt: item.created_at,
      };
    }),
    rules: describeRules(rules),
    formulaStatus: 'proposed',
  });
}

/** Top contributors ranked by reputation points. */
async function leaderboard(req, res) {
  const rules = getRules();
  const rows = await reputationModel.statsForContributors();
  const contributors = rankContributors(rows.map(toStats), rules)
    .slice(0, rules.leaderboardSize)
    .map((entry) => ({
      rank: entry.rank,
      userId: entry.userId,
      name: entry.name,
      totalPoints: entry.totalPoints,
      reportsSubmitted: entry.reportsSubmitted,
      confirmedReports: entry.confirmedReports,
      isYou: entry.userId === req.user.id,
    }));
  res.json({ contributors, rules: describeRules(rules), formulaStatus: 'proposed' });
}

module.exports = { me, leaderboard };
