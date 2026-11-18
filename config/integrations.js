'use strict';

/**
 * Integration registry - where Member 2 and Member 3 plug their backend in.
 *
 * HOW IT WORKS
 *   For each entry, server.js checks whether `file` exists. If it does, the file
 *   must export an Express Router, which is mounted at `/api`. So a router in
 *   `routes/status.routes.js` that defines `router.get('/resources/:id/status', ...)`
 *   is served at GET /api/resources/:id/status. Nothing in server.js has to change.
 *
 *   If the file does not exist yet and `placeholder` is set and USE_PLACEHOLDER_APIS=true,
 *   a clearly-labelled SAMPLE response is served instead (see routes/placeholders.routes.js).
 *   Placeholder responses contain `"placeholder": true` and the UI shows a "sample data" notice.
 *
 * Routers should protect themselves with `requireAuth` from middleware/auth.js
 * and read the logged-in user from `req.session.userId` (never from the request body or URL).
 */
module.exports = [
  // Member 2
  { key: 'reports', owner: 'Member 2', file: 'routes/reports.routes.js', placeholder: 'reports' },
  { key: 'reputation', owner: 'Member 2', file: 'routes/reputation.routes.js', placeholder: 'reputation' },
  // Member 3
  { key: 'status', owner: 'Member 3', file: 'routes/status.routes.js', placeholder: 'status' },
  { key: 'dashboard', owner: 'Member 3', file: 'routes/dashboard.routes.js' },
  { key: 'recommendations', owner: 'Member 3', file: 'routes/recommendations.routes.js' },
  { key: 'leaderboard', owner: 'Member 3', file: 'routes/leaderboard.routes.js' },
];
