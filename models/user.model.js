'use strict';

/** Database access for the `users` table. All values are passed as query parameters. */

const db = require('../config/db');

const PUBLIC_COLUMNS = 'id, name, email, role, created_at';

/** Converts a database row to the safe API shape. Never includes password_hash. */
function toPublic(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

async function findByEmail(email) {
  const rows = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = ? LIMIT 1`,
    [email]
  );
  return rows[0] || null; // includes password_hash: use only for login checks
}

async function findById(id) {
  const rows = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

/** New accounts are always students; admins are created with `npm run create-admin`. */
async function createStudent({ name, email, passwordHash }) {
  const result = await db.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'student')",
    [name, email, passwordHash]
  );
  return result.insertId;
}

async function createAdmin({ name, email, passwordHash }) {
  const result = await db.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin') ON DUPLICATE KEY UPDATE role = 'admin', password_hash = VALUES(password_hash), name = VALUES(name)",
    [name, email, passwordHash]
  );
  return result.insertId;
}

module.exports = { toPublic, findByEmail, findById, createStudent, createAdmin };
