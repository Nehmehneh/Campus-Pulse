'use strict';

/**
 * PLACEHOLDER (sample) APIs for work owned by Member 2 and Member 3.
 *
 * These exist ONLY so Member 1's pages can be demonstrated and tested before the
 * other members' routers are merged. They are not the real features:
 *   - no report is stored, no vote is counted;
 *   - status values and reputation numbers are fixed sample data;
 *   - every response carries  "placeholder": true  and the UI shows a
 *     "sample data" notice.
 * They are only used when USE_PLACEHOLDER_APIS=true AND the real route file
 * (see config/integrations.js) does not exist yet. Once the real router is
 * merged it replaces the placeholder automatically.
 *
 * The response shapes below are the PROPOSED contract in docs/API.md.
 * Member 2 / Member 3 must confirm or change them - and then the frontend
 * (public/js/resource-detail.js, public/js/reputation.js) is adjusted.
 *
 * Test helper: GET /api/reputation/me?scenario=empty returns an empty profile.
 */

const express = require('express');

const SAMPLE_STATUSES = ['available', 'busy', 'available', 'unavailable'];

function statusPlaceholder() {
  const router = express.Router();
  router.get('/resources/:id/status', (req, res) => {
    const id = Number(req.params.id) || 0;
    res.json({
      placeholder: true,
      resourceId: id,
      status: SAMPLE_STATUSES[id % SAMPLE_STATUSES.length],
      updatedAt: new Date().toISOString(),
      basedOnReports: 3,
    });
  });
  return router;
}

function reportsPlaceholder() {
  const router = express.Router();
  router.get('/resources/:id/reports', (req, res) => {
    const id = Number(req.params.id) || 0;
    const now = Date.now();
    res.json({
      placeholder: true,
      resourceId: id,
      reports: [
        {
          id: 1,
          status: 'available',
          comment: 'Plenty of free seats near the windows.',
          reporterName: 'Sample Student',
          createdAt: new Date(now - 12 * 60 * 1000).toISOString(),
          confirmations: 2,
          disputes: 0,
        },
        {
          id: 2,
          status: 'busy',
          comment: 'Getting crowded after the lecture ended.',
          reporterName: 'Another Sample',
          createdAt: new Date(now - 47 * 60 * 1000).toISOString(),
          confirmations: 1,
          disputes: 1,
        },
      ],
    });
  });
  return router;
}

function reputationPlaceholder() {
  const router = express.Router();
  router.get('/reputation/me', (req, res) => {
    // Always describes the logged-in user (from the session), never a user id from the URL.
    const userId = req.user.id;
    if (req.query.scenario === 'empty') {
      return res.json({
        placeholder: true,
        userId,
        totalPoints: 0,
        reportsSubmitted: 0,
        confirmedReports: 0,
        disputedReports: 0,
        recentContributions: [],
      });
    }
    return res.json({
      placeholder: true,
      userId,
      totalPoints: 42,
      reportsSubmitted: 7,
      confirmedReports: 5,
      disputedReports: 1,
      recentContributions: [
        { id: 1, description: 'Report confirmed by other students', resourceName: 'Main Library - Quiet Study Floor', points: 5, createdAt: new Date(Date.now() - 3600 * 1000).toISOString() },
        { id: 2, description: 'Report confirmed by other students', resourceName: 'Engineering Computer Lab', points: 5, createdAt: new Date(Date.now() - 86400 * 1000).toISOString() },
      ],
    });
  });
  return router;
}

const FACTORIES = {
  status: statusPlaceholder,
  reports: reportsPlaceholder,
  reputation: reputationPlaceholder,
};

function createPlaceholderRouter(key) {
  const factory = FACTORIES[key];
  return factory ? factory() : null;
}

module.exports = { createPlaceholderRouter };
