'use strict';

/**
 * Mounted at /api/resources by app.js, AFTER requireAuth, so every route here
 * already needs a logged-in user. Writes additionally need an administrator.
 *
 * Route order matters: "/categories" must be declared before "/:id".
 */

const express = require('express');
const controller = require('../controllers/resources.controller');
const asyncHandler = require('../utils/asyncHandler');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/categories', controller.listCategories);
router.get('/', asyncHandler(controller.listResources));
router.get('/:id', asyncHandler(controller.getResource));

router.post('/', requireAdmin, asyncHandler(controller.createResource));
router.put('/:id', requireAdmin, asyncHandler(controller.updateResource));
router.patch('/:id/deactivate', requireAdmin, asyncHandler(controller.deactivateResource));
router.patch('/:id/activate', requireAdmin, asyncHandler(controller.activateResource));

module.exports = router;
