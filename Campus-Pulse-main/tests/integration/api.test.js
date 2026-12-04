'use strict';

/**
 * END-TO-END API tests against a RUNNING server with a real MySQL database.
 *
 *   1. npm run db:setup && npm run create-admin     (admin e-mail/password of your choice)
 *   2. USE_PLACEHOLDER_APIS=true npm start          (in another terminal)
 *   3. TEST_ADMIN_EMAIL=... TEST_ADMIN_PASSWORD=... npm run test:integration
 *
 * Optional: TEST_BASE_URL (default http://localhost:3000).
 * These tests create a few "Integration Test ..." resources and accounts
 * (deactivated / left behind) - use a development database, never production.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:3000';
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD;
const RUN = Date.now();

/** A tiny HTTP client that keeps cookies like a browser. */
function client() {
  let cookie = '';
  return async (method, path, body) => {
    const response = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    let json = null;
    try { json = await response.json(); } catch (e) { /* not JSON (page) */ }
    return { status: response.status, body: json, headers: response.headers };
  };
}

const student = { name: 'Integration Student', email: `it-student-${RUN}@example.com`, password: 'Passw0rd123', confirmPassword: 'Passw0rd123' };
const resource = { name: `Integration Test Room ${RUN}`, category: 'study_area', building: 'Test Hall', location: 'Room 1', description: 'Created by tests', openingHours: '09:00-17:00', capacity: 12 };

test('registration, login, session and logout', async () => {
  const http = client();
  assert.equal((await http('POST', '/api/auth/register', { ...student, password: '1', confirmPassword: '2' })).status, 400);
  const created = await http('POST', '/api/auth/register', student);
  assert.equal(created.status, 201);
  assert.equal(created.body.user.role, 'student');
  assert.equal(JSON.stringify(created.body).includes('hash'), false);
  assert.match(created.headers.get('set-cookie'), /HttpOnly/i);
  assert.equal((await http('GET', '/api/auth/me')).body.user.email, student.email.toLowerCase());
  assert.equal((await http('POST', '/api/auth/register', student)).status, 409);
  assert.equal((await http('POST', '/api/auth/logout', {})).status, 200);
  assert.equal((await http('GET', '/api/auth/me')).status, 401);

  const other = client();
  assert.equal((await other('POST', '/api/auth/login', { email: student.email, password: 'Wrong-pass1' })).status, 401);
  assert.equal((await other('POST', '/api/auth/login', { email: student.email, password: student.password })).status, 200);
});

test('protected routes without login', async () => {
  const http = client();
  for (const [m, p] of [['GET', '/api/resources'], ['GET', '/api/resources/1'], ['POST', '/api/resources'], ['GET', '/api/reputation/me']]) {
    assert.equal((await http(m, p, m === 'POST' ? {} : undefined)).status, 401, `${m} ${p}`);
  }
  const page = await http('GET', '/resources');
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/login');
});

test('CSRF guard: non-JSON POST is refused', async () => {
  const response = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' });
  assert.equal(response.status, 415);
});

test('student: directory, search, filter, detail; no admin access', async () => {
  const http = client();
  await http('POST', '/api/auth/login', { email: student.email, password: student.password });
  const all = await http('GET', '/api/resources');
  assert.equal(all.status, 200);
  assert.ok(all.body.count >= 12, 'seed data present');
  const printers = await http('GET', '/api/resources?category=printer');
  assert.ok(printers.body.resources.length > 0 && printers.body.resources.every((r) => r.category === 'printer'));
  const search = await http('GET', '/api/resources?search=cafeteria');
  assert.ok(search.body.resources.some((r) => /cafeteria/i.test(r.name)));
  assert.equal((await http('GET', '/api/resources?search=zzzzqqqq')).body.count, 0);
  assert.equal((await http('GET', "/api/resources?search=' OR 1=1 --")).body.count, 0, 'SQL injection text is just text');
  assert.equal((await http('GET', '/api/resources?category=bogus')).status, 400);
  const id = all.body.resources[0].id;
  assert.equal((await http('GET', `/api/resources/${id}`)).body.resource.id, id);
  assert.equal((await http('GET', '/api/resources/99999999')).status, 404);
  assert.equal((await http('GET', '/api/resources/abc')).status, 400);
  assert.equal((await http('POST', '/api/resources', resource)).status, 403);
  assert.equal((await http('PUT', `/api/resources/${id}`, resource)).status, 403);
  assert.equal((await http('PATCH', `/api/resources/${id}/deactivate`, {})).status, 403);
  assert.equal((await http('GET', '/admin/resources')).status, 403);
});

test('admin: add, edit, duplicate, deactivate, reactivate', { skip: !ADMIN_EMAIL && 'set TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD' }, async () => {
  const http = client();
  assert.equal((await http('POST', '/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })).status, 200);
  assert.equal((await http('GET', '/admin/resources')).status, 200);

  assert.equal((await http('POST', '/api/resources', { ...resource, category: 'gym' })).status, 400);
  const added = await http('POST', '/api/resources', resource);
  assert.equal(added.status, 201);
  const id = added.body.resource.id;
  assert.equal((await http('POST', '/api/resources', resource)).status, 409, 'duplicate name + building');

  const edited = await http('PUT', `/api/resources/${id}`, { ...resource, location: 'Room 2', capacity: null });
  assert.equal(edited.body.resource.location, 'Room 2');
  assert.equal(edited.body.resource.capacity, null);

  assert.equal((await http('PATCH', `/api/resources/${id}/deactivate`, {})).body.resource.isActive, false);
  assert.equal((await http('GET', `/api/resources?search=${RUN}`)).body.count, 0, 'hidden from the directory');
  assert.equal((await http('GET', `/api/resources?includeInactive=true&search=${RUN}`)).body.count, 1, 'admins can still list it');

  const studentHttp = client();
  await studentHttp('POST', '/api/auth/login', { email: student.email, password: student.password });
  assert.equal((await studentHttp('GET', `/api/resources/${id}`)).status, 404);

  assert.equal((await http('PATCH', `/api/resources/${id}/activate`, {})).body.resource.isActive, true);
  await http('PATCH', `/api/resources/${id}/deactivate`, {}); // leave the test row hidden
});

test('errors do not leak internal details', async () => {
  const http = client();
  const bad = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json' });
  assert.equal(bad.status, 400);
  const text = await bad.text();
  assert.ok(!/SyntaxError|node_modules|at \w+/.test(text), text);
  assert.equal((await http('GET', '/api/does-not-exist')).status, 401); // protected before routing
});

test('placeholder APIs (only when USE_PLACEHOLDER_APIS=true and Member 2/3 routes are not merged)', async (t) => {
  const http = client();
  await http('POST', '/api/auth/login', { email: student.email, password: student.password });
  const rep = await http('GET', '/api/reputation/me');
  if (rep.status === 404) return t.skip('reputation API not available on this server');
  assert.equal(rep.status, 200);
  assert.equal(typeof rep.body.userId, 'number');
  assert.equal(typeof rep.body.totalPoints, 'number');
  return undefined;
});
