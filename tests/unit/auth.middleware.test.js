'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const userModel = require('../../models/user.model');
const auth = require('../../middleware/auth');
const { fakeReq, fakeRes, fakeSession, runMiddleware } = require('../helpers/fakes');

const USERS = {
  1: { id: 1, name: 'Student', email: 's@example.com', role: 'student', created_at: new Date() },
  2: { id: 2, name: 'Admin', email: 'a@example.com', role: 'admin', created_at: new Date() },
};

function fakeUsers(t) {
  const original = userModel.findById;
  userModel.findById = async (id) => USERS[id] || null;
  t.after(() => { userModel.findById = original; });
}

test('API: no session -> 401 JSON', async (t) => {
  fakeUsers(t);
  for (const guard of [auth.requireAuth, auth.requireAdmin]) {
    const res = fakeRes();
    const out = await runMiddleware(guard, fakeReq({ session: fakeSession() }), res);
    assert.equal(out.nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error.code, 'UNAUTHENTICATED');
  }
});

test('API: session for a deleted user -> 401 and the session is dropped', async (t) => {
  fakeUsers(t);
  const req = fakeReq({ session: fakeSession({ userId: 999 }) });
  const res = fakeRes();
  await runMiddleware(auth.requireAuth, req, res);
  assert.equal(res.statusCode, 401);
  assert.equal(req.session.destroyed, true);
});

test('API: student passes requireAuth but gets 403 on requireAdmin', async (t) => {
  fakeUsers(t);
  let req = fakeReq({ session: fakeSession({ userId: 1 }) });
  assert.equal((await runMiddleware(auth.requireAuth, req, fakeRes())).nextCalled, true);
  assert.equal(req.user.role, 'student');

  req = fakeReq({ session: fakeSession({ userId: 1 }) });
  const res = fakeRes();
  const out = await runMiddleware(auth.requireAdmin, req, res);
  assert.equal(out.nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test('API: admin passes requireAdmin', async (t) => {
  fakeUsers(t);
  const req = fakeReq({ session: fakeSession({ userId: 2 }) });
  const out = await runMiddleware(auth.requireAdmin, req, fakeRes());
  assert.equal(out.nextCalled, true);
  assert.equal(req.user.role, 'admin');
});

test('the role comes from the database, not from the session cookie', async (t) => {
  fakeUsers(t);
  // A tampered / stale session that claims to be an admin must not help a student.
  const req = fakeReq({ session: fakeSession({ userId: 1, role: 'admin' }) });
  const res = fakeRes();
  await runMiddleware(auth.requireAdmin, req, res);
  assert.equal(res.statusCode, 403);
});

test('pages: guests are redirected to /login, students get the 403 page, admins pass', async (t) => {
  fakeUsers(t);
  let res = fakeRes();
  await runMiddleware(auth.requireAuthPage, fakeReq({ session: fakeSession() }), res);
  assert.equal(res.redirectedTo, '/login');

  res = fakeRes();
  await runMiddleware(auth.requireAdminPage, fakeReq({ session: fakeSession() }), res);
  assert.equal(res.redirectedTo, '/login');

  res = fakeRes();
  await runMiddleware(auth.requireAdminPage, fakeReq({ session: fakeSession({ userId: 1 }) }), res);
  assert.equal(res.statusCode, 403);
  assert.equal(path.basename(res.sentFile), '403.html');

  const out = await runMiddleware(auth.requireAdminPage, fakeReq({ session: fakeSession({ userId: 2 }) }), fakeRes());
  assert.equal(out.nextCalled, true);
});

test('login / register pages redirect logged-in users to /resources', async (t) => {
  fakeUsers(t);
  let res = fakeRes();
  await runMiddleware(auth.redirectIfAuthenticated, fakeReq({ session: fakeSession({ userId: 1 }) }), res);
  assert.equal(res.redirectedTo, '/resources');
  const out = await runMiddleware(auth.redirectIfAuthenticated, fakeReq({ session: fakeSession() }), fakeRes());
  assert.equal(out.nextCalled, true);
});

test('a database failure is passed to the error handler, not leaked', async (t) => {
  const original = userModel.findById;
  userModel.findById = async () => { throw new Error('ECONNREFUSED secret-host'); };
  t.after(() => { userModel.findById = original; });
  const out = await runMiddleware(auth.requireAuth, fakeReq({ session: fakeSession({ userId: 1 }) }), fakeRes());
  assert.equal(out.nextCalled, true);
  assert.ok(out.error instanceof Error);
});
