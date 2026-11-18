'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verifyPassword, verifyAgainstDummy } = require('../../utils/password');

test('hash is salted, not the plain password, and verifies', async () => {
  const a = await hashPassword('Correct-Horse-9');
  const b = await hashPassword('Correct-Horse-9');
  assert.notEqual(a, b, 'two hashes of the same password must differ (random salt)');
  assert.ok(a.startsWith('scrypt$'));
  assert.ok(!a.includes('Correct-Horse-9'));
  assert.equal(await verifyPassword('Correct-Horse-9', a), true);
});

test('wrong password and malformed hashes are rejected', async () => {
  const hash = await hashPassword('Correct-Horse-9');
  assert.equal(await verifyPassword('correct-horse-9', hash), false);
  assert.equal(await verifyPassword('', hash), false);
  for (const bad of ['', 'plaintext', 'scrypt$1$2$3$4', 'bcrypt$a$b$c$d$e', null, undefined]) {
    assert.equal(await verifyPassword('Correct-Horse-9', bad), false);
  }
});

test('verifyAgainstDummy always returns false', async () => {
  assert.equal(await verifyAgainstDummy('anything1'), false);
});
