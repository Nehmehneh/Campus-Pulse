'use strict';

/**
 * TLS options for cloud MySQL (DB_SSL=true). Some providers (for example Aiven) use their own
 * certificate authority: paste its certificate into DB_SSL_CA (use \n for line breaks).
 */
function sslOptions(db) {
  if (!db.ssl) return {};
  const ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
  if (db.sslCa) ssl.ca = db.sslCa;
  return { ssl };
}

module.exports = { sslOptions };