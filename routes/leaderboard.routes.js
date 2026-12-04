'use strict';

/** Reputation leaderboard: GET /api/leaderboard (points come from config/reputation.js). */

const router = require('express').Router();
const controller = require('../controllers/reputation.controller');
const asyncHandler = require('../utils/asyncHandler');

router.get('/leaderboard', asyncHandler(controller.leaderboard));

module.exports = router;
