'use strict';

/**
 * Password hashing with scrypt (built into Node.js - no native module to compile).
 *
 * Stored format:  scrypt$N$r$p$<salt base64>$<hash base64>
 * The parameters are stored with every hash, so they can be raised later
 * without breaking existing accounts.
 */

const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);

const PARAMS = Object.freeze({ N: 32768, r: 8, p: 1, keyLength: 64, saltLength: 16 });
const MAX_MEM = 128 * 1024 * 1024;

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('password must be a non-empty string');
  }
  const salt = crypto.randomBytes(PARAMS.saltLength);
  const hash = await scrypt(password, salt, PARAMS.keyLength, {
    N: PARAMS.N, r: PARAMS.r, p: PARAMS.p, maxmem: MAX_MEM,
  });
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), hash.toString('base64')].join('$');
}

async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const N = Number(n);
  const R = Number(r);
  const P = Number(p);
  if (![N, R, P].every(Number.isInteger)) return false;
  try {
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    if (expected.length === 0) return false;
    const actual = await scrypt(password, salt, expected.length, { N, r: R, p: P, maxmem: MAX_MEM });
    return crypto.timingSafeEqual(actual, expected);
  } catch (error) {
    return false;
  }
}

let dummyHash;
/**
 * Used when a login names an unknown e-mail, so the request takes about as long
 * as a real one and does not reveal which e-mails are registered.
 */
async function verifyAgainstDummy(password) {
  if (!dummyHash) dummyHash = await hashPassword('campus-pulse-dummy-password');
  await verifyPassword(password, dummyHash);
  return false;
}

module.exports = { hashPassword, verifyPassword, verifyAgainstDummy, PARAMS };
