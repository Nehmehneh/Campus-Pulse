'use strict';

/** Entry point: loads configuration, connects to MySQL and starts listening. */

require('dotenv').config();

const { getConfig } = require('./config/env');
const db = require('./config/db');

async function main() {
  let config;
  try {
    config = getConfig();
  } catch (error) {
    console.error(error.message);
    console.error('\nCopy .env.example to .env and fill in your values (see README.md).');
    process.exit(1);
  }

  try {
    await db.ping();
  } catch (error) {
    console.error(`Cannot connect to MySQL (${error.code || error.message}).`);
    console.error('Check DB_HOST / DB_USER / DB_PASSWORD / DB_NAME in .env and that the schema was created (npm run db:setup).');
    process.exit(1);
  }

  // Required lazily so configuration errors above are reported first.
  const { createSessionMiddleware } = require('./config/session'); // eslint-disable-line global-require
  const { createApp } = require('./app'); // eslint-disable-line global-require
  const app = createApp({ config, sessionMiddleware: createSessionMiddleware(config) });

  const server = app.listen(config.port, () => {
    console.log(`Campus Pulse is running at http://localhost:${config.port}  (${config.env})`);
    for (const line of app.locals.integrations) console.log(`  integration - ${line}`);
  });

  const shutdown = () => {
    server.close(() => db.close().finally(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
