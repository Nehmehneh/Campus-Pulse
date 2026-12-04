'use strict';

/**
 * Static checks over the source tree for rules that must never be broken:
 * safe rendering, no secrets, no forbidden frameworks, files that must exist.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function walk(dir, filter, out = []) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name === 'vendor' || entry.name === '.git') continue;
    if (entry.isDirectory()) walk(rel, filter, out);
    else if (filter(rel)) out.push(rel);
  }
  return out;
}

const frontendJs = walk('public/js', (f) => f.endsWith('.js'));

test('frontend JS never inserts untrusted text as HTML', () => {
  assert.ok(frontendJs.length >= 7);
  for (const file of frontendJs) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const banned of [/\.html\s*\(/, /innerHTML/, /outerHTML/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new Function/]) {
      assert.ok(!banned.test(code), `${file} uses ${banned}`);
    }
  }
});

test('HTML pages have no inline scripts, inline styles or inline event handlers (CSP)', () => {
  for (const file of walk('public/pages', (f) => f.endsWith('.html'))) {
    const html = read(file);
    assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), `${file}: inline <script>`);
    assert.ok(!/\sstyle\s*=/i.test(html), `${file}: inline style attribute`);
    assert.ok(!/\son[a-z]+\s*=/i.test(html), `${file}: inline event handler`);
    assert.ok(!/<style/i.test(html), `${file}: <style> block`);
    assert.ok(/<meta name="viewport"/.test(html), `${file}: viewport meta`);
  }
});

test('the frontend uses jQuery AND the native Fetch API, and no forbidden framework', () => {
  const all = frontendJs.map(read).join('\n');
  assert.match(all, /\bfetch\(/, 'native fetch is used');
  assert.match(all, /\$\.ajax\(/, 'jQuery AJAX is used');
  assert.match(all, /\$\(document\)\.on\(|\.on\('submit'/, 'jQuery events are used');
  for (const banned of [/from 'react'/, /require\('react'\)/, /new Vue/, /@angular/, /bootstrap/i]) {
    assert.ok(!banned.test(all), `forbidden framework: ${banned}`);
  }
  const css = read('public/css/style.css');
  assert.ok(!/bootstrap/i.test(css));
});

test('package.json has the needed dependencies and no forbidden ones', () => {
  const pkg = JSON.parse(read('package.json'));
  for (const dep of ['express', 'express-session', 'express-mysql-session', 'mysql2', 'dotenv']) {
    assert.ok(pkg.dependencies[dep], `missing dependency ${dep}`);
  }
  const everything = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  for (const banned of ['react', 'vue', '@angular/core', 'bootstrap', 'sqlite3', 'mongoose', 'pg']) {
    assert.ok(!everything.includes(banned), `forbidden package ${banned}`);
  }
});

test('no hard-coded secrets; .env is ignored; .env.example has placeholders only', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, '.env')), 'a real .env must not be part of the project');
  const ignore = read('.gitignore');
  assert.match(ignore, /^node_modules\/?$/m);
  assert.match(ignore, /^\.env$/m);
  const example = read('.env.example');
  assert.match(example, /DB_PASSWORD=your_mysql_password/);
  assert.match(example, /SESSION_SECRET=change-me/);
  const serverFiles = [...walk('.', (f) => f.endsWith('.js') && !f.startsWith('tests') && !f.startsWith('public'))];
  for (const file of serverFiles) {
    const code = read(file);
    // `errors.password = 'Password is required.'` is a message, not a secret: ignore property access.
    assert.ok(!/(?<![.\w])password\s*[:=]\s*['"][^'"]{3,}['"]/i.test(code), `${file}: possible hard-coded password`);
  }
});

test('every SQL statement in server code uses placeholders (no string-built queries)', () => {
  for (const file of ['models/user.model.js', 'models/resource.model.js']) {
    const code = read(file);
    assert.ok(!/query\(\s*['"`][^'"`]*\$\{\s*(req|input|value|data|email|name|search|category)/.test(code), `${file}: interpolated user value in SQL`);
    assert.ok(!/query\([^)]*\+\s*(req|search|email|name)/.test(code), `${file}: concatenated SQL`);
  }
});

test('schema and seed files contain what the task requires', () => {
  const schema = read('database/schema.sql');
  assert.match(schema, /CREATE TABLE IF NOT EXISTS users/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS resources/);
  assert.match(schema, /PRIMARY KEY \(id\)/);
  assert.match(schema, /FOREIGN KEY \(created_by\) REFERENCES users \(id\)/);
  assert.match(schema, /ENUM\('student', 'admin'\)/);
  assert.match(schema, /UNIQUE KEY uq_users_email/);

  const seed = read('database/seed.sql');
  const rows = seed.split('\n').filter((l) => /^\('/.test(l));
  assert.ok(rows.length >= 12, `need at least 12 resources, found ${rows.length}`);
  for (const category of ['study_area', 'computer_lab', 'printer', 'cafeteria']) {
    assert.ok(seed.includes(`'${category}'`), `seed lacks ${category}`);
  }
  assert.ok(!/INSERT[^;]*users/i.test(seed), 'the seed must not create accounts with passwords');
});

test('SQL files, constants and API categories agree', () => {
  const { CATEGORY_VALUES } = require('../../config/constants');
  const schema = read('database/schema.sql');
  const enumMatch = schema.match(/category\s+ENUM\(([^)]*)\)/);
  const inSchema = enumMatch[1].split(',').map((s) => s.trim().replace(/'/g, ''));
  assert.deepEqual(inSchema, [...CATEGORY_VALUES]);
});

test('required project files exist', () => {
  for (const file of [
    'server.js', 'app.js', 'package.json', '.gitignore', '.env.example', 'README.md',
    'database/schema.sql', 'database/seed.sql', 'docs/API.md',
    'public/css/style.css', 'public/js/main.js', 'public/js/auth.js', 'public/js/resources.js',
    'public/js/reputation.js', 'public/pages/login.html', 'public/pages/register.html',
    'public/pages/resources.html', 'public/pages/resource-detail.html', 'public/pages/profile.html',
    'public/pages/admin-resources.html',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} is missing`);
  }
});
