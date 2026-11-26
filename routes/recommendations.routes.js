'use strict';

const router = require('express').Router();
const { listStatuses } = require('../models/dashboard.model');
const asyncHandler = require('../utils/asyncHandler');
const { CATEGORY_VALUES } = require('../config/constants');
const { HttpError } = require('../utils/httpError');

router.get('/recommendations', asyncHandler(async (req, res) => {
  const { category } = req.query;
  if (category !== undefined && !CATEGORY_VALUES.includes(category)) {
    throw new HttpError(400, 'INVALID_QUERY', 'Choose a valid resource category.');
  }
  const resources = await listStatuses();
  res.json({ resources: resources.filter((resource) =>
    (!category || resource.category === category) && ['available', 'open'].includes(resource.status)) });
}));

module.exports = router;
