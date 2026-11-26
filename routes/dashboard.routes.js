'use strict';

const router = require('express').Router();
const { listStatuses } = require('../models/dashboard.model');
const asyncHandler = require('../utils/asyncHandler');

router.get('/dashboard', asyncHandler(async (req, res) => {
  res.json({ resources: await listStatuses() });
}));

module.exports = router;
