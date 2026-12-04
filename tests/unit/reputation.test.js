'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULTS, loadRules } = require('../../config/reputation');
const {
  calculatePoints, contributionPoints, toStats, rankContributors, describeRules,
} = require('../../utils/reputation');
const reputationModel = require('../../models/reputation.model');
const controller = require('../../controllers/reputation.controller');
const { fakeReq, fakeRes } = require('../helpers/fakes');

const stats = (over) => ({ userId: 1, name: 'A', reportsSubmitted: 0, confirmationsReceived: 0, disputesReceived: 0, confirmedReports: 0, disputedReports: 0, ...over });

test('points = reports x1 + confirmations x2 + disputes x-1', () => {
  assert.equal(calculatePoints(stats({ reportsSubmitted: 3, confirmationsReceived: 2, disputesReceived: 1 }), DEFAULTS), 3 + 4 - 1);
});

test('total never goes below the minimum (0)', () => {
  assert.equal(calculatePoints(stats({ reportsSubmitted: 1, disputesReceived: 5 }), DEFAULTS), 0);
});

test('a user with no reports has 0 points', () => {
  assert.equal(calculatePoints(stats({}), DEFAULTS), 0);
});

test('points for one report use its own confirmations and disputes', () => {
  assert.equal(contributionPoints({ confirmations: 2, disputes: 0 }, DEFAULTS), 5);
  assert.equal(contributionPoints({ confirmations: 0, disputes: 1 }, DEFAULTS), 0);
});

test('rules can be changed with environment variables', () => {
  const rules = loadRules({ REPUTATION_POINTS_PER_REPORT: '5' });
  assert.equal(rules.pointsPerReport, 5);
  assert.equal(rules.pointsPerConfirmation, DEFAULTS.pointsPerConfirmation);
});

test('invalid rule values stop the app instead of silently changing scores', () => {
  assert.throws(() => loadRules({ REPUTATION_POINTS_PER_DISPUTE: 'abc' }), /whole number/);
  assert.throws(() => loadRules({ REPUTATION_LEADERBOARD_SIZE: '0' }), /whole number/);
});

test('database rows are converted to numbers', () => {
  const converted = toStats({ user_id: '4', name: 'X', reports_submitted: '2', confirmations_received: '3', disputes_received: null });
  assert.deepEqual([converted.userId, converted.reportsSubmitted, converted.confirmationsReceived, converted.disputesReceived], [4, 2, 3, 0]);
});

test('ranking sorts by points and ties share a rank', () => {
  const ranked = rankContributors([
    stats({ userId: 1, name: 'B', reportsSubmitted: 2 }),
    stats({ userId: 2, name: 'A', reportsSubmitted: 2 }),
    stats({ userId: 3, name: 'C', reportsSubmitted: 5 }),
    stats({ userId: 4, name: 'D', reportsSubmitted: 1 }),
  ], DEFAULTS);
  assert.deepEqual(ranked.map((r) => [r.name, r.rank]), [['C', 1], ['A', 2], ['B', 2], ['D', 4]]);
});

test('the rule explanation is short and labelled as proposed', () => {
  const sentences = describeRules(DEFAULTS);
  assert.ok(sentences.length <= 5);
  assert.match(sentences[sentences.length - 1], /proposed/i);
});

function withModel(fns, run) {
  const original = { ...reputationModel };
  Object.assign(reputationModel, fns);
  return Promise.resolve(run()).finally(() => Object.assign(reputationModel, original));
}

const ROWS = [
  { user_id: 1, name: 'Sara', reports_submitted: 2, confirmations_received: 2, disputes_received: 1, confirmed_reports: 1, disputed_reports: 1 },
  { user_id: 2, name: 'Omar', reports_submitted: 1, confirmations_received: 1, disputes_received: 0, confirmed_reports: 1, disputed_reports: 0 },
];

test('GET /reputation/me uses the logged-in user only and returns rank', () => withModel({
  statsForUser: async (id) => ROWS.find((r) => r.user_id === id),
  statsForContributors: async () => ROWS,
  recentReports: async () => [{ id: 9, resource_name: 'Lab', created_at: new Date(), confirmations: 2, disputes: 0 }],
}, async () => {
  const res = fakeRes();
  await controller.me(fakeReq({ user: { id: 1, name: 'Sara' }, params: { id: '2' }, query: { userId: '2' } }), res);
  assert.equal(res.body.userId, 1);
  assert.equal(res.body.totalPoints, 5);
  assert.equal(res.body.rank, 1);
  assert.equal(res.body.recentContributions[0].points, 5);
}));

test('a user without reports gets 0 points and no rank', () => withModel({
  statsForUser: async () => undefined,
  statsForContributors: async () => ROWS,
  recentReports: async () => [],
}, async () => {
  const res = fakeRes();
  await controller.me(fakeReq({ user: { id: 7, name: 'New' } }), res);
  assert.deepEqual([res.body.totalPoints, res.body.rank, res.body.recentContributions.length], [0, null, 0]);
}));

test('leaderboard marks the current user and never exposes e-mails', () => withModel({
  statsForContributors: async () => ROWS.map((r) => ({ ...r, email: 'secret@example.com' })),
}, async () => {
  const res = fakeRes();
  await controller.leaderboard(fakeReq({ user: { id: 2, name: 'Omar' } }), res);
  assert.deepEqual(res.body.contributors.map((c) => [c.name, c.isYou]), [['Sara', false], ['Omar', true]]);
  assert.equal(JSON.stringify(res.body).includes('secret@example.com'), false);
}));
