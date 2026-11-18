'use strict';

/**
 * Creates (or promotes) an administrator account.
 *
 *   npm run create-admin
 *
 * You are asked for name, e-mail and password. Alternatively set ADMIN_NAME,
 * ADMIN_EMAIL and ADMIN_PASSWORD in your shell (not in a committed file).
 * The password is validated with the same rules as registration and is stored
 * only as a hash.
 */

require('dotenv').config();
const readline = require('readline');
const userModel = require('../models/user.model');
const db = require('../config/db');
const { hashPassword } = require('../utils/password');
const { validateRegistration } = require('../utils/validators');

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function main() {
  let { ADMIN_NAME: name, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;

  if (!name || !email || !password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    name = name || await ask(rl, 'Admin name: ');
    email = email || await ask(rl, 'Admin e-mail: ');
    password = password || await ask(rl, 'Admin password (visible while typing, min 8 chars, letters + numbers): ');
    rl.close();
  }

  const { value, errors } = validateRegistration({ name, email, password, confirmPassword: password });
  if (Object.keys(errors).length > 0) {
    console.error('Invalid input:');
    for (const message of Object.values(errors)) console.error(` - ${message}`);
    process.exit(1);
  }

  const passwordHash = await hashPassword(value.password);
  await userModel.createAdmin({ name: value.name, email: value.email, passwordHash });
  console.log(`Administrator ready: ${value.email}`);
}

main()
  .catch((error) => {
    console.error(`Could not create the administrator: ${error.code || error.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
