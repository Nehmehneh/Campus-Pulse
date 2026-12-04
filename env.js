'use strict';

/**
 * Reads and validates environment variables.
 * The app refuses to start with a clear message if something important is
 * missing, so there are never "fallback" secrets hard-coded in the source.
 */

const MIN_SECRET_LENGTH = 32;

function parseBool(value, fallback) {
  if (value === undefined || String(value).trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function parseTrustProxy(value) {
  if (value === undefined || String(value).trim() === '') return false;
  const text = String(value).trim().toLowerCase();
  if (/^\d+$/.test(text)) return Number(text);
  return ['true', 'yes', 'on'].includes(text);
}

function loadConfig(env = process.env) {
  const problems = [];
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  const required = (key) => {
    const value = env[key];
    if (value === undefined || String(value).trim() === '') {
      problems.push(`${key} is missing`);
      return undefined;
    }
    return String(value).trim();
  };

  const db = {
    host: (env.DB_HOST || 'localhost').trim(),
    port: Number(env.DB_PORT || 3306),
    user: required('DB_USER'),
    // An empty password is allowed for local development, but it must be defined.
    password: env.DB_PASSWORD,
    database: required('DB_NAME'),
    // Managed cloud MySQL usually requires TLS: set DB_SSL=true there.
    ssl: parseBool(env.DB_SSL, false),
    // Optional CA certificate (PEM text, \n for line breaks) for providers with their own CA.
    sslCa: env.DB_SSL_CA ? env.DB_SSL_CA.replace(/\\n/g, '\n') : undefined,
  };
  if (env.DB_PASSWORD === undefined) {
    problems.push('DB_PASSWORD is missing (it may be empty, but the variable must exist)');
  }
  if (!Number.isInteger(db.port) || db.port < 1 || db.port > 65535) {
    problems.push('DB_PORT must be a valid port number');
  }
  if (db.database && !/^[A-Za-z0-9_]+$/.test(db.database)) {
    problems.push('DB_NAME may only contain letters, digits and underscores');
  }

  const secret = env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    problems.push(`SESSION_SECRET must be a random string of at least ${MIN_SECRET_LENGTH} characters`);
  } else if (/change-me/i.test(secret)) {
    problems.push('SESSION_SECRET still contains the placeholder from .env.example - generate a real one');
  }

  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push('PORT must be a valid port number');
  }

  const sessionMinutes = Number(env.SESSION_MAX_AGE_MINUTES || 120);
  if (!Number.isFinite(sessionMinutes) || sessionMinutes < 1 || sessionMinutes > 60 * 24 * 30) {
    problems.push('SESSION_MAX_AGE_MINUTES must be between 1 and 43200');
  }

  if (problems.length > 0) {
    const error = new Error(`Invalid configuration:\n - ${problems.join('\n - ')}`);
    error.code = 'INVALID_CONFIG';
    error.problems = problems;
    throw error;
  }

  return {
    env: nodeEnv,
    isProduction,
    port,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    db,
    session: {
      secret,
      maxAgeMs: Math.round(sessionMinutes * 60 * 1000),
      cookieSecure: parseBool(env.COOKIE_SECURE, isProduction),
    },
    usePlaceholderApis: parseBool(env.USE_PLACEHOLDER_APIS, false),
  };
}

let cached;
function getConfig() {
  if (!cached) cached = loadConfig();
  return cached;
}

module.exports = { loadConfig, getConfig, MIN_SECRET_LENGTH };
