'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../../models/report.model');
const controller = require('../../controllers/reports.controller');

function response() {
  return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
}

function restoreModel(original) {
  if (original.findResource) model.findResource = original.findResource;
  if (original.recentDuplicate) model.recentDuplicate = original.recentDuplicate;
  if (original.create) model.create = original.create;
  if (original.findReport) model.findReport = original.findReport;
  if (original.upsertVote) model.upsertVote = original.upsertVote;
  if (original.counts) model.counts = original.counts;
}

test('report submission validates resource-specific condition and enforces cooldown', () => {
  const original = { findResource: model.findResource, recentDuplicate: model.recentDuplicate, create: model.create };
  try {
    model.findResource = () => Promise.resolve({ id: 9, category: 'printer', is_active: 1 });
    model.recentDuplicate = () => Promise.resolve(false);
    model.create = (value) => Promise.resolve({ id: 12, resource_id: value.resourceId, user_id: value.userId, condition: value.condition, comment: value.comment, is_hidden: 0, created_at: '2026-11-21T10:00:00Z', reporter_name: 'Student' });
    const res = response();
    return controller.create({ params: { id: '9' }, user: { id: 3, role: 'student' }, body: { condition: 'out_of_order', comment: 'jammed', userId: 88 } }, res)
      .then(() => {
        assert.equal(res.statusCode, 201);
        assert.equal(res.body.report.reporterId, 3);
        assert.equal(res.body.report.condition, 'out_of_order');
        return assert.rejects(controller.create({ params: { id: '9' }, user: { id: 3, role: 'student' }, body: { condition: 'busy' } }, response()), { code: 'VALIDATION_ERROR' });
      }).then(() => {
        model.recentDuplicate = () => Promise.resolve(true);
        return assert.rejects(controller.create({ params: { id: '9' }, user: { id: 3, role: 'student' }, body: { condition: 'available' } }, response()), { code: 'REPORT_COOLDOWN', status: 429 });
      }).finally(() => restoreModel(original));
  } catch (error) {
    restoreModel(original);
    throw error;
  }
});

test('report authors cannot vote on their own reports and votes use the session user', () => {
  const original = { findReport: model.findReport, upsertVote: model.upsertVote, counts: model.counts };
  try {
    model.findReport = () => Promise.resolve({ id: 5, user_id: 3, is_hidden: 0 });
    return assert.rejects(controller.vote({ params: { id: '5' }, user: { id: 3, role: 'student' }, body: { vote: 'confirm' } }, response()), { code: 'SELF_VOTE', status: 403 })
      .then(() => {
        let captured;
        model.findReport = () => Promise.resolve({ id: 5, user_id: 3, is_hidden: 0 });
        model.upsertVote = (...args) => { captured = args; return Promise.resolve(); };
        model.counts = () => Promise.resolve({ confirmations: 2, disputes: 1 });
        const res = response();
        return controller.vote({ params: { id: '5' }, user: { id: 7, role: 'student' }, body: { vote: 'dispute', userId: 3 } }, res)
          .then(() => {
            assert.deepEqual(captured, [5, 7, 'dispute']);
            assert.equal(res.body.myVote, 'dispute');
            assert.equal(res.body.confirmations, 2);
          });
      }).finally(() => restoreModel(original));
  } catch (error) {
    restoreModel(original);
    throw error;
  }
});
