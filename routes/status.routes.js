'use strict';

const router = require('express').Router();
const { listStatuses } = require('../models/dashboard.model');
const asyncHandler = require('../utils/asyncHandler');
const { positiveId } = require('../utils/report.validators');
const { HttpError } = require('../utils/httpError');

router.get('/resources/:id/status', asyncHandler(async (req, res) => {
  const resourceId = positiveId(req.params.id, 'Resource id');
  const [resource] = await listStatuses(resourceId);
  if (!resource) throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
  const { status, label, updatedAt, basedOnReports } = resource;
  res.json({ resourceId, status, label, updatedAt, basedOnReports });
}));

module.exports = router;
