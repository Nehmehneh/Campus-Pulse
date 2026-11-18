'use strict';

/**
 * Checks that SQL is parameterised: user text must never appear in the SQL string,
 * only in the params array. (The queries themselves run in tests/integration.)
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../../config/db');
const resourceModel = require('../../models/resource.model');
const userModel = require('../../models/user.model');

function captureQueries(t, rows = []) {
  const original = db.query;
  const calls = [];
  db.query = async (sql, params) => { calls.push({ sql, params }); return rows; };
  t.after(() => { db.query = original; });
  return calls;
}

test('list() puts user input in params, never in the SQL text', async (t) => {
  const calls = captureQueries(t);
  const evil = "x'; DROP TABLE resources; --";
  await resourceModel.list({ search: evil, category: 'printer', includeInactive: false });
  const { sql, params } = calls[0];
  assert.ok(!sql.includes('DROP'), 'SQL text must not contain user input');
  assert.ok(!sql.includes('printer'));
  assert.equal((sql.match(/\?/g) || []).length, params.length, 'one parameter per placeholder');
  assert.ok(params.includes('printer'));
  assert.ok(params.some((p) => String(p).includes('DROP TABLE')));
  assert.match(sql, /is_active = 1/);
});

test('list() escapes LIKE wildcards in the search text', async (t) => {
  const calls = captureQueries(t);
  await resourceModel.list({ search: '100%_sure', category: '', includeInactive: true });
  assert.ok(calls[0].params.every((p) => p === '%100\\%\\_sure%'));
  assert.ok(!/is_active = 1/.test(calls[0].sql), 'admins can include inactive rows');
});

test('create / update / setActive use placeholders for every value', async (t) => {
  const calls = captureQueries(t, [{ id: 1, is_active: 1 }]);
  const data = { name: "O'Brien", category: 'printer', building: 'B', location: 'L', description: 'd', openingHours: 'h', capacity: 5 };
  await resourceModel.create(data, 9);
  await resourceModel.update(1, data);
  await resourceModel.setActive(1, false);
  for (const { sql, params } of calls) {
    assert.ok(!sql.includes("O'Brien"));
    assert.equal((sql.match(/\?/g) || []).length, params.length, sql);
  }
});

test('toApi maps columns to camelCase and never exposes extra columns', () => {
  const api = resourceModel.toApi({ id: 1, name: 'n', category: 'printer', building: 'b', location: 'l', description: null, opening_hours: null, capacity: null, is_active: 0, created_at: 'c', updated_at: 'u', created_by: 5 });
  assert.equal(api.isActive, false);
  assert.equal(api.openingHours, '');
  assert.equal('created_by' in api, false);
  assert.equal('createdBy' in api, false);
});

test('users: toPublic removes the password hash; new accounts are inserted as students', async (t) => {
  const pub = userModel.toPublic({ id: 1, name: 'n', email: 'e', role: 'student', password_hash: 'secret', created_at: 'c' });
  assert.equal(JSON.stringify(pub).includes('secret'), false);
  const calls = captureQueries(t, { insertId: 4 });
  await userModel.createStudent({ name: 'n', email: 'e@x.co', passwordHash: 'h' });
  assert.match(calls[0].sql, /'student'/);
  assert.deepEqual(calls[0].params, ['n', 'e@x.co', 'h']);
});
