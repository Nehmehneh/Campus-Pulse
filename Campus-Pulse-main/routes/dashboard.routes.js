'use strict';

const router = require('express').Router();
const { overview } = require('../models/dashboard.model');
const asyncHandler = require('../utils/asyncHandler');

router.get('/dashboard', asyncHandler(async (req, res) => {
  res.json(await overview());
}));

module.exports = router;
