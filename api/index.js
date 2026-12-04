'use strict';

/**
 * Vercel entry point. Vercel runs the Express app as a serverless function:
 * vercel.json sends every request to this file. Locally you still use `npm start` (server.js).
 */

let app;

function getApp() {
  if (!app) {
    const { getConfig } = require('../config/env'); // eslint-disable-line global-require
    const config = getConfig(); // throws a clear message if an environment variable is missing
    const { createSessionMiddleware } = require('../config/session'); // eslint-disable-line global-require
    const { createApp } = require('../app'); // eslint-disable-line global-require
    app = createApp({ config, sessionMiddleware: createSessionMiddleware(config) });
  }
  return app;
}

module.exports = (req, res) => {
  try {
    return getApp()(req, res);
  } catch (error) {
    console.error('Startup failed:', error && error.stack ? error.stack : error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: { code: 'SERVER_MISCONFIGURED', message: 'The server could not start. Check the Vercel logs and the environment variables.', detail: String(error && error.message ? error.message : error).slice(0, 300) } }));
  }
};
