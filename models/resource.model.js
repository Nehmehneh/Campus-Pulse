'use strict';

/**
 * Database access for the `resources` table.
 * SQL text is built only from fixed fragments; every user-supplied value goes
 * into the `params` array (prepared statement).
 */

const db = require('../config/db');
const { escapeLike } = require('../utils/validators');

const COLUMNS = `id, name, category, building, location, description, opening_hours,
  capacity, is_active, created_at, updated_at`;
const MAX_ROWS = 500;

function toApi(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    building: row.building,
    location: row.location,
    description: row.description || '',
    openingHours: row.opening_hours || '',
    capacity: row.capacity === undefined ? null : row.capacity,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** @param {{search:string, category:string, includeInactive:boolean}} filters */
async function list({ search, category, includeInactive }) {
  const where = [];
  const params = [];

  if (!includeInactive) where.push('is_active = 1');
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    where.push('(name LIKE ? OR building LIKE ? OR location LIKE ? OR description LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  const sql = `SELECT ${COLUMNS} FROM resources
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY is_active DESC, name ASC
    LIMIT ${MAX_ROWS}`;
  const rows = await db.query(sql, params);
  return rows.map(toApi);
}

async function findById(id) {
  const rows = await db.query(`SELECT ${COLUMNS} FROM resources WHERE id = ? LIMIT 1`, [id]);
  return toApi(rows[0]);
}

async function create(data, userId) {
  const result = await db.query(
    `INSERT INTO resources
       (name, category, building, location, description, opening_hours, capacity, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.name, data.category, data.building, data.location, data.description || null,
      data.openingHours || null, data.capacity, userId]
  );
  return findById(result.insertId);
}

async function update(id, data) {
  await db.query(
    `UPDATE resources
        SET name = ?, category = ?, building = ?, location = ?, description = ?,
            opening_hours = ?, capacity = ?
      WHERE id = ?`,
    [data.name, data.category, data.building, data.location, data.description || null,
      data.openingHours || null, data.capacity, id]
  );
  return findById(id);
}

async function setActive(id, isActive) {
  await db.query('UPDATE resources SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, id]);
  return findById(id);
}

module.exports = { toApi, list, findById, create, update, setActive };
