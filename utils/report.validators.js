'use strict';

const { parseId } = require('./validators');
const { HttpError } = require('./httpError');

const CONDITIONS_BY_CATEGORY = Object.freeze({
  study_area: ['available', 'busy', 'crowded', 'closed'],
  computer_lab: ['available', 'busy', 'limited', 'unavailable'],
  printer: ['available', 'out_of_order'],
  cafeteria: ['open', 'busy', 'closed'],
});
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function positiveId(raw, label) {
  const id = parseId(raw);
  if (id === null) throw new HttpError(400, 'INVALID_ID', `${label} must be a positive whole number.`);
  return id;
}

function validateReport(body, category) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const condition = typeof input.condition === 'string' ? input.condition.trim() : '';
  const allowed = CONDITIONS_BY_CATEGORY[category] || [];
  if (!allowed.includes(condition)) errors.condition = `Choose a condition for this ${category.replace('_', ' ')}: ${allowed.join(', ')}.`;

  let comment = input.comment === undefined || input.comment === null ? '' : input.comment;
  if (typeof comment !== 'string') {
    errors.comment = 'Comment must be text.';
    comment = '';
  } else {
    comment = comment.trim();
    if (comment.length > 500) errors.comment = 'Comment must be at most 500 characters.';
    else if (CONTROL_CHARS.test(comment)) errors.comment = 'Comment contains invalid characters.';
  }
  if (Object.keys(errors).length) throw new HttpError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', errors);
  return { condition, comment };
}

function validateVote(body) {
  const vote = body && typeof body === 'object' && !Array.isArray(body) ? body.vote : null;
  if (vote !== 'confirm' && vote !== 'dispute') {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Choose confirm or dispute.', { vote: 'Vote must be confirm or dispute.' });
  }
  return vote;
}

function validateModeration(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.isHidden !== 'boolean') {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Choose whether the report is hidden.', { isHidden: 'isHidden must be true or false.' });
  }
  return body.isHidden;
}

module.exports = { CONDITIONS_BY_CATEGORY, positiveId, validateReport, validateVote, validateModeration };
