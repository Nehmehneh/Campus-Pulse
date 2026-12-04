'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CONDITIONS_BY_CATEGORY, validateReport, validateVote, validateModeration } = require('../../utils/report.validators');

test('report conditions are category-specific and comments are trimmed', () => {
  for (const [category, conditions] of Object.entries(CONDITIONS_BY_CATEGORY)) {
    for (const condition of conditions) {
      assert.deepEqual(validateReport({ condition, comment: '  clear enough  ' }, category), { condition, comment: 'clear enough' });
    }
  }
  assert.throws(() => validateReport({ condition: 'out_of_order' }, 'study_area'), { code: 'VALIDATION_ERROR' });
});

test('report text accepts plain text and rejects bad shape, controls and excess length', () => {
  assert.equal(validateReport({ condition: 'available', comment: '<script>alert(1)</script>' }, 'printer').comment, '<script>alert(1)</script>');
  assert.throws(() => validateReport({ condition: 'available', comment: 'x'.repeat(501) }, 'printer'), { code: 'VALIDATION_ERROR' });
  assert.throws(() => validateReport({ condition: 'available', comment: 'bad\u0001text' }, 'printer'), { code: 'VALIDATION_ERROR' });
  assert.throws(() => validateReport({ condition: 'available', comment: 5 }, 'printer'), { code: 'VALIDATION_ERROR' });
});

test('votes and moderation accept only their documented values', () => {
  assert.equal(validateVote({ vote: 'confirm' }), 'confirm');
  assert.equal(validateVote({ vote: 'dispute' }), 'dispute');
  assert.throws(() => validateVote({ vote: 'like' }), { code: 'VALIDATION_ERROR' });
  assert.equal(validateModeration({ isHidden: true }), true);
  assert.throws(() => validateModeration({ isHidden: 'true' }), { code: 'VALIDATION_ERROR' });
});
