'use strict';

const express = require('express');
const controller = require('../controllers/reports.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.get('/resources/:id/reports', asyncHandler(controller.list));
router.post('/resources/:id/reports', asyncHandler(controller.create));
router.put('/reports/:id/vote', asyncHandler(controller.vote));
router.patch('/reports/:id/moderation', requireAdmin, asyncHandler(controller.moderate));

module.exports = router;
