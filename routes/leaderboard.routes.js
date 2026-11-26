'use strict';

const router = require('express').Router();
const { leaderboard } = require('../models/dashboard.model');
const asyncHandler = require('../utils/asyncHandler');

router.get('/leaderboard', asyncHandler(async (req, res) => {
  res.json({ contributors: await leaderboard() });
}));

module.exports = router;
