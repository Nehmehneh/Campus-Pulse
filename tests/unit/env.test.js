'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../../config/env');

const good = {
  DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'campus_pulse',
  SESSION_SECRET: 'x'.repeat(40) + 'abc',
};

test('valid environment loads with safe defaults', () => {
  const config = loadConfig(good);
  assert.equal(config.port, 3000);
  assert.equal(config.session.cookieSecure, false);
  assert.equal(config.usePlaceholderApis, false);
  assert.equal(loadConfig({ ...good, NODE_ENV: 'production' }).session.cookieSecure, true, 'secure cookies by default in production');
});

test('missing / weak settings stop the server with a clear message', () => {
  assert.throws(() => loadConfig({}), /DB_USER is missing[\s\S]*SESSION_SECRET/);
  assert.throws(() => loadConfig({ ...good, SESSION_SECRET: 'short' }), /SESSION_SECRET/);
  assert.throws(() => loadConfig({ ...good, SESSION_SECRET: 'change-me-generate-a-long-random-string' }), /placeholder/);
  assert.throws(() => loadConfig({ ...good, DB_NAME: 'bad name; DROP' }), /DB_NAME/);
  assert.throws(() => loadConfig({ ...good, PORT: '99999' }), /PORT/);
});

test('error messages never repeat secret values', () => {
  try { loadConfig({ ...good, SESSION_SECRET: 'short-secret' }); } catch (e) { assert.ok(!e.message.includes('short-secret')); }
});
