'use strict';

/**
 * MySQL connection pool.
 *
 * Every query goes through pool.execute(), which sends the SQL and the values
 * separately (prepared statements). Never build SQL by concatenating user
 * input - always pass values in the `params` array.
 */

const { getConfig } = require('./env');

let pool;

function getPool() {
  if (!pool) {
    // Loaded lazily so unit tests that replace query() do not need the driver.
    const mysql = require('mysql2/promise');
    const { db } = getConfig();
    pool = mysql.createPool({
      host: db.host,
      port: db.port,
      user: db.user,
      password: db.password,
      database: db.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4',
      timezone: 'Z',
      ...(db.ssl ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
    });
    // Keep dates consistent: the driver reads them as UTC, so the session must use UTC.
    pool.pool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });
  }
  return pool;
}

/**
 * Runs a parameterised query.
 * @param {string} sql     SQL with ? placeholders
 * @param {Array}  params  values for the placeholders
 * @returns rows (SELECT) or a ResultSetHeader with insertId / affectedRows (INSERT/UPDATE)
 */
async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

async function ping() {
  await getPool().query('SELECT 1');
}

async function close() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

module.exports = { query, ping, close, getPool };
