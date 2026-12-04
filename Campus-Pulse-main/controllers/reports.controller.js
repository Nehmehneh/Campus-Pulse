'use strict';

const reportModel = require('../models/report.model');
const { ROLES } = require('../config/constants');
const { HttpError } = require('../utils/httpError');
const { positiveId, validateReport, validateVote, validateModeration } = require('../utils/report.validators');

function apiReport(row, category) {
  const condition = category === 'study_area' && row.condition === 'available' ? 'quiet' : row.condition;
  return {
    id: row.id,
    resourceId: row.resource_id,
    reporterId: row.user_id,
    condition,
    status: condition,
    comment: row.comment,
    reporterName: row.reporter_name,
    createdAt: row.created_at,
    confirmations: Number(row.confirmations || 0),
    disputes: Number(row.disputes || 0),
    myVote: row.my_vote || null,
    isHidden: Boolean(row.is_hidden),
  };
}

function visibleResource(resourceId, user) {
  return reportModel.findResource(resourceId).then((resource) => {
    if (!resource || (!resource.is_active && user.role !== ROLES.ADMIN)) {
      throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
    }
    return resource;
  });
}

function list(req, res) {
  const resourceId = positiveId(req.params.id, 'Resource id');
  return visibleResource(resourceId, req.user).then((resource) => {
    const offsetValue = req.query.offset === undefined ? '0' : req.query.offset;
    if (typeof offsetValue !== 'string' || !/^\d{1,7}$/.test(offsetValue)) {
      throw new HttpError(400, 'INVALID_QUERY', 'The report history offset is not valid.');
    }
    const offset = Number(offsetValue);
    const isAdmin = req.user.role === ROLES.ADMIN;
    return Promise.all([
      reportModel.listForResource(resourceId, req.user.id, isAdmin, offset),
      reportModel.countForResource(resourceId, isAdmin),
    ]).then(([rows, count]) => {
      const reports = rows.map((row) => apiReport(row, resource.category));
      res.json({ resourceId, reports, count, offset, hasMore: offset + reports.length < count });
    });
  });
}

function create(req, res) {
  const resourceId = positiveId(req.params.id, 'Resource id');
  return visibleResource(resourceId, req.user).then((resource) => {
    const data = validateReport(req.body, resource.category);
    return reportModel.recentDuplicate(req.user.id, resourceId).then((hasRecentReport) => {
      if (hasRecentReport) {
        throw new HttpError(429, 'REPORT_COOLDOWN', 'You can report this resource again after 10 minutes.');
      }
      return reportModel.create({ resourceId, userId: req.user.id, ...data })
        .then((row) => res.status(201).json({ report: apiReport(row, resource.category) }));
    });
  });
}

function vote(req, res) {
  const reportId = positiveId(req.params.id, 'Report id');
  return reportModel.findReport(reportId).then((report) => {
    if (!report || report.is_hidden && req.user.role !== ROLES.ADMIN) throw new HttpError(404, 'REPORT_NOT_FOUND', 'Report not found.');
    if (Number(report.user_id) === Number(req.user.id)) throw new HttpError(403, 'SELF_VOTE', 'You cannot vote on your own report.');
    const value = validateVote(req.body);
    return reportModel.upsertVote(reportId, req.user.id, value)
      .then(() => reportModel.counts(reportId))
      .then((voteCounts) => res.json({ reportId, myVote: value, ...voteCounts }));
  });
}

function moderate(req, res) {
  const reportId = positiveId(req.params.id, 'Report id');
  return reportModel.findReport(reportId).then((report) => {
    if (!report) throw new HttpError(404, 'REPORT_NOT_FOUND', 'Report not found.');
    const isHidden = validateModeration(req.body);
    return reportModel.moderate(reportId, isHidden).then(() => res.json({ reportId, isHidden }));
  });
}

module.exports = { list, create, vote, moderate };
