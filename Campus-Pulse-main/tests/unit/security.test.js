'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { csrfGuard, securityHeaders, noStore, CONTENT_SECURITY_POLICY } = require('../../middleware/security');
const { createRateLimiter } = require('../../middleware/rateLimit');
const { errorHandler } = require('../../middleware/errorHandler');
const { HttpError } = require('../../utils/httpError');
const { fakeReq, fakeRes, runMiddleware } = require('../helpers/fakes');

test('csrfGuard: GET is always allowed', async () => {
  assert.equal((await runMiddleware(csrfGuard, fakeReq({ method: 'GET' }), fakeRes())).nextCalled, true);
});

test('csrfGuard: POST needs application/json', async () => {
  for (const type of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']) {
    const res = fakeRes();
    const out = await runMiddleware(csrfGuard, fakeReq({ method: 'POST', headers: type ? { 'Content-Type': type } : {} }), res);
    assert.equal(out.nextCalled, false, String(type));
    assert.equal(res.statusCode, 415);
  }
  const ok = await runMiddleware(csrfGuard, fakeReq({ method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' } }), fakeRes());
  assert.equal(ok.nextCalled, true);
});

test('csrfGuard: a foreign Origin is rejected, the same origin accepted', async () => {
  const base = { method: 'PUT', headers: { 'Content-Type': 'application/json', Host: 'campus.test:3000' } };
  const evil = fakeRes();
  const blocked = await runMiddleware(csrfGuard, fakeReq({ ...base, headers: { ...base.headers, Origin: 'https://evil.example' } }), evil);
  assert.equal(blocked.nextCalled, false);
  assert.equal(evil.statusCode, 403);
  const same = await runMiddleware(csrfGuard, fakeReq({ ...base, headers: { ...base.headers, Origin: 'http://campus.test:3000' } }), fakeRes());
  assert.equal(same.nextCalled, true);
  const junk = fakeRes();
  await runMiddleware(csrfGuard, fakeReq({ ...base, headers: { ...base.headers, Origin: 'not a url' } }), junk);
  assert.equal(junk.statusCode, 403);
});

test('security headers: CSP forbids inline scripts and third-party code', async () => {
  const res = fakeRes();
  await runMiddleware(securityHeaders, fakeReq(), res);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-frame-options'], 'DENY');
  assert.match(CONTENT_SECURITY_POLICY, /script-src 'self'(;|$)/);
  assert.ok(!CONTENT_SECURITY_POLICY.includes('unsafe-inline'));
  assert.match(CONTENT_SECURITY_POLICY, /frame-ancestors 'none'/);
  const api = fakeRes();
  await runMiddleware(noStore, fakeReq(), api);
  assert.equal(api.headers['cache-control'], 'no-store');
});

test('rate limiter blocks after the limit with 429 and Retry-After', async () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 3 });
  for (let i = 0; i < 3; i += 1) assert.equal((await runMiddleware(limiter, fakeReq(), fakeRes())).nextCalled, true);
  const res = fakeRes();
  assert.equal((await runMiddleware(limiter, fakeReq(), res)).nextCalled, false);
  assert.equal(res.statusCode, 429);
  assert.ok(Number(res.headers['retry-after']) > 0);
  // another IP is not affected
  assert.equal((await runMiddleware(limiter, fakeReq({ ip: '10.0.0.9' }), fakeRes())).nextCalled, true);
  limiter.reset();
  assert.equal((await runMiddleware(limiter, fakeReq(), fakeRes())).nextCalled, true);
});

test('error handler: internal errors never leak details to the client', () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const res = fakeRes();
    const req = fakeReq();
    errorHandler(new Error("Access denied for user 'root'@'localhost' using password: YES (db.example.internal)"), req, res, () => {});
    assert.equal(res.statusCode, 500);
    const body = JSON.stringify(res.body);
    assert.ok(!/root|localhost|password|db\.example|access denied|stack/i.test(body), body);
    assert.equal(res.body.error.code, 'INTERNAL_ERROR');
  } finally {
    console.error = originalError;
  }
});

test('error handler: HttpError, bad JSON and oversized bodies map to proper statuses', () => {
  const run = (error) => { const res = fakeRes(); errorHandler(error, fakeReq(), res, () => {}); return res; };
  const http = run(new HttpError(409, 'EMAIL_TAKEN', 'taken', { email: 'taken' }));
  assert.equal(http.statusCode, 409);
  assert.deepEqual(http.body.error.fields, { email: 'taken' });
  assert.equal(run(Object.assign(new Error('x'), { type: 'entity.parse.failed' })).statusCode, 400);
  assert.equal(run(Object.assign(new Error('x'), { type: 'entity.too.large' })).statusCode, 413);
});
