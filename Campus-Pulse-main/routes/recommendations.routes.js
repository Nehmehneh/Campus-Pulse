'use strict';

const router = require('express').Router();
const { listStatuses } = require('../models/dashboard.model');
const asyncHandler = require('../utils/asyncHandler');
const { CATEGORY_VALUES } = require('../config/constants');
const { CONDITIONS_BY_CATEGORY } = require('../utils/report.validators');
const { HttpError } = require('../utils/httpError');

function rankResource(resource, preference) {
  if (!resource.status) return { score: null, explanation: 'No active reports; status is Unknown.', freshnessMinutes: null };
  const age = resource.updatedAt ? Math.max(0, (Date.now() - new Date(resource.updatedAt).getTime()) / 60000) : 120;
  const fresh = Math.max(0, 1 - age / 120);
  const matches = resource.status === preference;
  const score = Math.round((matches ? 70 : 25) + fresh * 30);
  const freshness = age < 1 ? 'reported just now' : `reported ${Math.round(age)} min ago`;
  const reason = matches ? `Matches observation: ${preference.replaceAll('_', ' ')}` : `Current status is ${resource.label.toLowerCase()}`;
  return { score, explanation: `${reason}; ${freshness}.`, freshnessMinutes: Math.round(age) };
}

router.get('/recommendations', asyncHandler(async (req, res) => {
  const { category, preference } = req.query;
  const location = typeof req.query.location === 'string' ? req.query.location.trim() : '';
  if (!CATEGORY_VALUES.includes(category)) throw new HttpError(400, 'INVALID_QUERY', 'Choose a valid resource category.');
  if (!CONDITIONS_BY_CATEGORY[category].includes(preference)) throw new HttpError(400, 'INVALID_QUERY', 'Choose an observation for this resource category.');
  if (location.length > 150) throw new HttpError(400, 'INVALID_QUERY', 'Location must be 150 characters or fewer.');
  const resources = await listStatuses();
  const ranked = resources.filter((resource) => resource.category === category &&
    (!location || location.toLowerCase() === 'any' || `${resource.building} ${resource.location}`.toLowerCase().includes(location.toLowerCase())))
    .map((resource) => ({ ...resource, ...rankResource(resource, preference) }))
    .sort((a, b) => {
      if (a.score === null && b.score !== null) return 1;
      if (b.score === null && a.score !== null) return -1;
      return (b.score === null ? 0 : b.score - a.score) || a.name.localeCompare(b.name);
    });
  res.json({ category, preference, location: location || 'Any', resources: ranked });
}));

module.exports = router;
