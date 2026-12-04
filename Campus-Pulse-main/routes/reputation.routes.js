'use strict';

/**
 * Contribution Reputation (creative extension).
 * Mounted at /api by app.js behind requireAuth - the user is req.user.
 * No user id is accepted from the client: GET /api/reputation/me always
 * describes the logged-in user.
 */

const router = require('express').Router();
const controller = require('../controllers/reputation.controller');
const asyncHandler = require('../utils/asyncHandler');

router.get('/reputation/me', asyncHandler(controller.me));

module.exports = router;
