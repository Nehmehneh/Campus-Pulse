'use strict';

/**
 * Builds the Express application (no network listening here - see server.js).
 *
 * Request flow for /api:
 *   security headers -> JSON body parser -> CSRF guard -> /api/auth (public)
 *   -> requireAuth -> /api/resources + Member 2/3 routers (all protected)
 */

const fs = require('fs');
const path = require('path');
const express = require('express');
const integrations = require('./config/integrations');
const { createPlaceholderRouter } = require('./routes/placeholders.routes');
const { securityHeaders, noStore, csrfGuard } = require('./middleware/security');
const { requireAuth } = require('./middleware/auth');
const { errorHandler, notFoundApi } = require('./middleware/errorHandler');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');

/** Mounts Member 2 / Member 3 routers (or labelled placeholders) under /api. */
function mountIntegrations(api, config) {
  const mounted = [];
  for (const entry of integrations) {
    const file = path.join(ROOT, entry.file);
    if (fs.existsSync(file)) {
      api.use(require(file)); // eslint-disable-line global-require, import/no-dynamic-require
      mounted.push(`${entry.key}: real (${entry.file})`);
    } else if (entry.placeholder && config.usePlaceholderApis) {
      api.use(createPlaceholderRouter(entry.placeholder));
      mounted.push(`${entry.key}: PLACEHOLDER sample data (${entry.owner} has not merged ${entry.file})`);
    } else {
      mounted.push(`${entry.key}: not available`);
    }
  }
  return mounted;
}

function createApp({ config, sessionMiddleware }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(securityHeaders);

  // Static assets only: css, js, images. HTML pages are served by pages.routes.js.
  const staticOptions = { index: false, dotfiles: 'ignore', maxAge: config.isProduction ? '1h' : 0 };
  app.use('/css', express.static(path.join(PUBLIC_DIR, 'css'), staticOptions));
  app.use('/js', express.static(path.join(PUBLIC_DIR, 'js'), staticOptions));
  app.use('/img', express.static(path.join(PUBLIC_DIR, 'img'), staticOptions));
  app.get('/favicon.ico', (req, res) => res.redirect(301, '/img/favicon.svg'));

  // Health check for the hosting platform (no login, no details leaked).
  app.get('/healthz', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await require('./config/db').ping(); // eslint-disable-line global-require
      res.json({ status: 'ok' });
    } catch (error) {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.use(sessionMiddleware);
  app.use(require('./routes/pages.routes')); // eslint-disable-line global-require

  const api = express.Router();
  api.use(noStore);
  api.use(express.json({ limit: '20kb' }));
  api.use(csrfGuard);
  api.use('/auth', require('./routes/auth.routes')); // eslint-disable-line global-require
  api.use(requireAuth); // everything below needs a logged-in user
  api.use('/resources', require('./routes/resources.routes')); // eslint-disable-line global-require
  app.locals.integrations = mountIntegrations(api, config);
  api.use(notFoundApi);
  app.use('/api', api);

  // Unknown page URL
  app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC_DIR, 'pages', '404.html')));
  app.use(errorHandler);
  return app;
}

/**
 * Vercel looks for app.js and uses its default export as the server. Make that export a request
 * handler (it forwards to api/index.js) and keep createApp / mountIntegrations as properties,
 * so server.js and the tests can still use them.
 */
function vercelHandler(req, res) {
  return require('./api/index.js')(req, res); // eslint-disable-line global-require
}
vercelHandler.createApp = createApp;
vercelHandler.mountIntegrations = mountIntegrations;

module.exports = vercelHandler;
