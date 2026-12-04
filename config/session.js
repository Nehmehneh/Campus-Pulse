'use strict';

/**
 * Server-side sessions stored in MySQL (table `sessions`, see database/schema.sql).
 * The browser only receives an opaque, signed, HttpOnly cookie - never the user's data.
 */

const session = require('express-session');
const MySQLStoreFactory = require('express-mysql-session');
const { SESSION_COOKIE_NAME } = require('./constants');
const { sslOptions } = require('./dbSsl');

function createSessionMiddleware(config) {
  const MySQLStore = MySQLStoreFactory(session);
  const store = new MySQLStore({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    ...sslOptions(config.db),
    connectionLimit: process.env.VERCEL ? 1 : 5,
    createDatabaseTable: true,
    // No background timer on serverless hosting (instances are short-lived).
    clearExpired: !process.env.VERCEL,
    checkExpirationInterval: 15 * 60 * 1000,
    expiration: config.session.maxAgeMs,
    schema: { tableName: 'sessions' },
  });

  return session({
    name: SESSION_COOKIE_NAME,
    secret: config.session.secret,
    store,
    resave: false,
    saveUninitialized: false, // no cookie for visitors who never log in
    rolling: true, // activity extends the session
    cookie: {
      httpOnly: true, // not readable from JavaScript
      sameSite: 'lax', // not sent on cross-site POST/PUT requests
      secure: config.session.cookieSecure, // HTTPS only in production
      maxAge: config.session.maxAgeMs,
    },
  });
}

module.exports = { createSessionMiddleware };
