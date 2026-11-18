'use strict';

/**
 * Tests the authentication controller with an in-memory fake of the user model
 * (no MySQL, no Express needed). SQL itself is covered by resource.model.test.js
 * (query shape) and by tests/integration (real database).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const userModel = require('../../models/user.model');
const controller = require('../../controllers/auth.controller');
const { hashPassword, verifyPassword } = require('../../utils/password');
const { HttpError } = require('../../utils/httpError');
const { fakeReq, fakeRes, fakeSession } = require('../helpers/fakes');
const { SESSION_COOKIE_NAME } = require('../../config/constants');

function installFakeUsers(t) {
  const rows = [];
  const original = { findByEmail: userModel.findByEmail, findById: userModel.findById, createStudent: userModel.createStudent };
  userModel.findByEmail = async (email) => rows.find((r) => r.email === email) || null;
  userModel.findById = async (id) => {
    const r = rows.find((x) => x.id === id);
    return r ? { id: r.id, name: r.name, email: r.email, role: r.role, created_at: new Date('2026-01-01') } : null;
  };
  userModel.createStudent = async ({ name, email, passwordHash }) => {
    if (rows.some((r) => r.email === email)) { const e = new Error('dup'); e.code = 'ER_DUP_ENTRY'; throw e; }
    const id = rows.length + 1;
    rows.push({ id, name, email, password_hash: passwordHash, role: 'student', created_at: new Date('2026-01-01') });
    return id;
  };
  t.after(() => Object.assign(userModel, original));
  return rows;
}

const registration = { name: 'Sara Haddad', email: 'sara@example.com', password: 'Passw0rd1', confirmPassword: 'Passw0rd1' };

test('successful registration: 201, hashed password, student role, logged in, no hash in response', async (t) => {
  const rows = installFakeUsers(t);
  const req = fakeReq({ body: { ...registration, role: 'admin' }, session: fakeSession() });
  const res = fakeRes();
  await controller.register(req, res);

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.user.email, 'sara@example.com');
  assert.equal(res.body.user.role, 'student', 'role from the request must be ignored');
  assert.equal(JSON.stringify(res.body).includes('password'), false, 'no password data in the response');
  assert.notEqual(rows[0].password_hash, 'Passw0rd1');
  assert.equal(await verifyPassword('Passw0rd1', rows[0].password_hash), true);
  assert.equal(req.session.userId, 1);
  assert.equal(req.session.regenerated, 1, 'session id is regenerated');
});

test('registration with invalid data: 400 with field errors, nothing stored', async (t) => {
  const rows = installFakeUsers(t);
  const req = fakeReq({ body: { name: '', email: 'bad', password: '1', confirmPassword: '2' }, session: fakeSession() });
  await assert.rejects(controller.register(req, fakeRes()), (e) => {
    assert.ok(e instanceof HttpError);
    assert.equal(e.status, 400);
    assert.ok(e.fields.name && e.fields.email && e.fields.password);
    return true;
  });
  assert.equal(rows.length, 0);
});

test('registration with an existing e-mail: 409', async (t) => {
  installFakeUsers(t);
  await controller.register(fakeReq({ body: registration, session: fakeSession() }), fakeRes());
  const again = { ...registration, email: 'SARA@example.com' };
  await assert.rejects(controller.register(fakeReq({ body: again, session: fakeSession() }), fakeRes()), (e) => e.status === 409 && Boolean(e.fields.email));
});

test('login: correct credentials start a session', async (t) => {
  const rows = installFakeUsers(t);
  rows.push({ id: 7, name: 'Omar', email: 'omar@example.com', password_hash: await hashPassword('Secret123'), role: 'student', created_at: new Date() });
  const req = fakeReq({ body: { email: 'Omar@Example.com', password: 'Secret123' }, session: fakeSession() });
  const res = fakeRes();
  await controller.login(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user.id, 7);
  assert.equal(req.session.userId, 7);
  assert.equal(req.session.regenerated, 1);
  assert.equal('password_hash' in res.body.user, false);
});

test('login: wrong password and unknown e-mail give the same 401 message', async (t) => {
  const rows = installFakeUsers(t);
  rows.push({ id: 7, name: 'Omar', email: 'omar@example.com', password_hash: await hashPassword('Secret123'), role: 'student', created_at: new Date() });
  const attempt = (body) => assert.rejects(controller.login(fakeReq({ body, session: fakeSession() }), fakeRes()), (e) => e.status === 401 && e.message === 'Invalid e-mail or password.');
  await attempt({ email: 'omar@example.com', password: 'Wrong-pass1' });
  await attempt({ email: 'nobody@example.com', password: 'Secret123' });
});

test('login: missing fields give 400 with field errors', async (t) => {
  installFakeUsers(t);
  await assert.rejects(controller.login(fakeReq({ body: {}, session: fakeSession() }), fakeRes()), (e) => e.status === 400 && Boolean(e.fields.email && e.fields.password));
});

test('logout destroys the session and clears the cookie', async () => {
  const req = fakeReq({ session: fakeSession({ userId: 3 }) });
  const res = fakeRes();
  await controller.logout(req, res);
  assert.equal(req.session.destroyed, true);
  assert.deepEqual(res.clearedCookies, [SESSION_COOKIE_NAME]);
  assert.equal(res.statusCode, 200);
});

test('me returns only the user prepared by requireAuth', () => {
  const res = fakeRes();
  controller.me(fakeReq({ user: { id: 1, name: 'A', email: 'a@b.co', role: 'student' } }), res);
  assert.equal(res.body.user.id, 1);
});
