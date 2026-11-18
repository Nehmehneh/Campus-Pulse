'use strict';

/**
 * Browser tests (Playwright + Chromium) for Member 1's pages.
 * They run against tests/frontend/helpers/mock-server.js - the real HTML/CSS/JS
 * files with an in-memory API that follows docs/API.md.
 *
 *   npx playwright install chromium     (once)
 *   npm run test:frontend
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createMockServer } = require('./helpers/mock-server');

let server;
let browser;

test.before(async () => {
  server = await createMockServer();
  browser = await chromium.launch();
});
test.after(async () => {
  await browser.close();
  await server.close();
});

/** Opens a fresh browser context (own cookies) and records problems seen in the browser. */
async function newSession(options = {}) {
  server.reset();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800, ...options } });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) problems.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  const url = (p) => server.baseUrl + p;
  const api = async (method, p, data) => {
    const response = await context.request.fetch(url(p), { method, data, headers: { 'Content-Type': 'application/json' } });
    return { status: response.status(), body: await response.json().catch(() => null) };
  };
  const loginAs = async (who) => {
    const [email, password] = server.users[who];
    const r = await api('POST', '/api/auth/login', { email, password });
    assert.equal(r.status, 200);
  };
  return { context, page, problems, url, api, loginAs, close: () => context.close() };
}

async function withSession(options, fn) {
  const s = await newSession(options);
  try {
    await fn(s);
    assert.deepEqual(s.problems, [], `browser reported problems (also CSP violations): ${s.problems.join(' | ')}`);
  } finally {
    await s.close();
  }
}

const names = (page) => page.locator('#resource-grid .resource-card h3').allTextContents();

/* ------------------------------------------------------------------ 1-6 */

test('1. registration succeeds, logs the user in and shows the student navigation', () => withSession({}, async ({ page, url }) => {
  await page.goto(url('/register'));
  await page.fill('#name', 'Nour Karam');
  await page.fill('#email', 'nour@example.com');
  await page.fill('#password', 'Secret123');
  await page.fill('#confirmPassword', 'Secret123');
  await page.click('button[type=submit]');
  await page.waitForURL('**/resources');
  await page.waitForSelector('#nav-links .nav-user');
  assert.match(await page.locator('#nav-links').innerText(), /Nour Karam/);
  assert.match(await page.locator('#nav-links .role-tag').innerText(), /student/i);
  assert.equal(await page.locator('#nav-links a', { hasText: 'Manage resources' }).count(), 0);
}));

test('2. registration with invalid information shows errors and sends nothing', () => withSession({}, async ({ page, url }) => {
  await page.goto(url('/register'));
  await page.fill('#name', 'A');
  await page.fill('#email', 'not-an-email');
  await page.fill('#password', 'short');
  await page.fill('#confirmPassword', 'other');
  await page.click('button[type=submit]');
  for (const field of ['name', 'email', 'password']) {
    assert.ok((await page.locator(`[data-error-for="${field}"]`).innerText()).length > 0, `${field} error shown`);
  }
  assert.equal(await page.locator('.has-error').count() >= 3, true);
  assert.match(await page.locator('#form-messages').innerText(), /correct the highlighted fields/i);
  assert.equal(server.requests.filter((r) => r.path === '/api/auth/register').length, 0, 'client validation must stop the request');
  assert.equal(new URL(page.url()).pathname, '/register');
}));

test('2b. server-side registration errors are displayed (duplicate e-mail)', () => withSession({}, async ({ page, url }) => {
  await page.goto(url('/register'));
  await page.fill('#name', 'Copy Cat');
  await page.fill('#email', 'student@example.com');
  await page.fill('#password', 'Secret123');
  await page.fill('#confirmPassword', 'Secret123');
  await page.click('button[type=submit]');
  await page.waitForFunction(() => document.querySelector('[data-error-for="email"]').textContent.length > 0);
  assert.match(await page.locator('[data-error-for="email"]').innerText(), /already exists/);
  assert.equal(await page.locator('button[type=submit]').isEnabled(), true, 'button is usable again');
}));

test('2c. the server rejects invalid registrations even when the browser checks are bypassed', () => withSession({}, async ({ api }) => {
  const r = await api('POST', '/api/auth/register', { name: '', email: 'x', password: '1', confirmPassword: '2', role: 'admin' });
  assert.equal(r.status, 400);
  assert.ok(r.body.error.fields.name && r.body.error.fields.email && r.body.error.fields.password);
}));

test('3. login succeeds and lands on the directory', () => withSession({}, async ({ page, url }) => {
  await page.goto(url('/login'));
  await page.fill('#email', 'student@example.com');
  await page.fill('#password', 'Student123');
  await page.click('button[type=submit]');
  await page.waitForURL('**/resources');
  assert.match(await page.locator('h1').innerText(), /Campus resources/);
}));

test('4. login with wrong credentials shows one generic error', () => withSession({}, async ({ page, url }) => {
  await page.goto(url('/login'));
  await page.fill('#email', 'student@example.com');
  await page.fill('#password', 'Wrong-Pass1');
  await page.click('button[type=submit]');
  await page.waitForSelector('#form-messages .alert-error');
  assert.equal((await page.locator('#form-messages').innerText()).trim(), 'Invalid e-mail or password.');
  assert.equal(await page.inputValue('#password'), '', 'password field is cleared');
  assert.equal(new URL(page.url()).pathname, '/login');
  // unknown e-mail: identical message
  await page.fill('#email', 'ghost@example.com');
  await page.fill('#password', 'Whatever123');
  await page.click('button[type=submit]');
  await page.waitForFunction(() => /Invalid/.test(document.querySelector('#form-messages').textContent));
  assert.equal((await page.locator('#form-messages').innerText()).trim(), 'Invalid e-mail or password.');
}));

test('5. login with empty fields shows client-side errors', () => withSession({}, async ({ page, url }) => {
  await page.goto(url('/login'));
  await page.click('button[type=submit]');
  assert.ok((await page.locator('[data-error-for="email"]').innerText()).length > 0);
  assert.ok((await page.locator('[data-error-for="password"]').innerText()).length > 0);
  assert.equal(server.requests.filter((r) => r.path === '/api/auth/login').length, 0);
}));

test('6. logout ends the session; protected pages and APIs are closed afterwards', () => withSession({}, async ({ page, url, api, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/resources'));
  await page.click('#logout-button');
  await page.waitForURL('**/login');
  await page.goto(url('/resources'));
  assert.equal(new URL(page.url()).pathname, '/login', 'redirected to login');
  assert.equal((await api('GET', '/api/auth/me')).status, 401);
  assert.equal((await api('GET', '/api/resources')).status, 401);
}));

/* ------------------------------------------------------------------ 7-9 */

test('7. protected pages and APIs without login', () => withSession({}, async ({ page, url, api }) => {
  for (const p of ['/resources', '/resources/1', '/profile', '/admin/resources']) {
    await page.goto(url(p));
    assert.equal(new URL(page.url()).pathname, '/login', `${p} should redirect to /login`);
  }
  for (const [method, p] of [['GET', '/api/resources'], ['GET', '/api/resources/1'], ['GET', '/api/resources/1/status'], ['GET', '/api/reputation/me'], ['POST', '/api/resources'], ['PUT', '/api/resources/1'], ['PATCH', '/api/resources/1/deactivate']]) {
    const r = await api(method, p, {});
    assert.equal(r.status, 401, `${method} ${p}`);
    assert.equal(r.body.error.code, 'UNAUTHENTICATED');
  }
}));

test('8. a student cannot use admin pages or admin APIs', () => withSession({}, async ({ page, url, api, loginAs }) => {
  await loginAs('student');
  const response = await page.goto(url('/admin/resources'));
  assert.equal(response.status(), 403);
  assert.match(await page.locator('h1').innerText(), /Access denied/);
  await page.goto(url('/resources'));
  await page.waitForSelector('#nav-links .nav-user');
  assert.equal(await page.locator('#nav-links a', { hasText: 'Manage resources' }).count(), 0);
  const body = { name: 'Sneaky', category: 'printer', building: 'B', location: 'L' };
  assert.equal((await api('POST', '/api/resources', body)).status, 403);
  assert.equal((await api('PUT', '/api/resources/1', body)).status, 403);
  assert.equal((await api('PATCH', '/api/resources/1/deactivate', {})).status, 403);
  assert.equal(server.getResources().length, 9, 'nothing was changed');
}));

test('9. an admin can open the admin page and sees the admin link', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('admin');
  const response = await page.goto(url('/admin/resources'));
  assert.equal(response.status(), 200);
  await page.waitForSelector('#resource-rows tr');
  assert.equal(await page.locator('#resource-rows tr').count(), 9);
  assert.equal(await page.locator('#nav-links a', { hasText: 'Manage resources' }).count(), 1);
}));

/* ----------------------------------------------------------------- 10-16 */

test('10. directory loads all resources with name, category, building and location', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/resources'));
  await page.waitForSelector('.resource-card');
  assert.equal(await page.locator('.resource-card').count(), 9);
  assert.match(await page.locator('#result-count').innerText(), /9 resources found/);
  const first = page.locator('.resource-card').first();
  const text = await first.innerText();
  assert.match(text, /Study Area/);
  assert.match(text, /Main Library/);
  assert.match(text, /Floor 3/);
}));

test('11. search by name and by building; search is kept in the URL', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/resources'));
  await page.waitForSelector('.resource-card');
  await page.fill('#search', 'printer');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 1);
  assert.deepEqual(await names(page), ['Engineering Printer']);
  assert.equal(new URL(page.url()).searchParams.get('search'), 'printer');
  await page.fill('#search', 'student union');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 2);
  assert.deepEqual((await names(page)).sort(), ['Central Cafeteria', 'Student Union Lounge']);
  // search text containing special characters is harmless
  await page.fill('#search', '100%_<script>');
  await page.waitForSelector('.empty-state');
}));

test('12. category filter, combined with search', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/resources'));
  await page.waitForSelector('.resource-card');
  await page.selectOption('#category', 'cafeteria');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 2);
  assert.deepEqual((await names(page)).sort(), ['Central Cafeteria', 'Science Cafe']);
  await page.fill('#search', 'science');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 1);
  assert.deepEqual(await names(page), ['Science Cafe']);
  // a bookmarked URL restores the filters
  await page.goto(url('/resources?category=printer&search=library'));
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 1);
  assert.equal(await page.inputValue('#category'), 'printer');
  assert.equal(await page.inputValue('#search'), 'library');
}));

test('13. empty results and "Clear filters" restore the full list', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/resources'));
  await page.waitForSelector('.resource-card');
  await page.fill('#search', 'zzzzzz');
  await page.waitForSelector('.empty-state');
  assert.match(await page.locator('.empty-state').innerText(), /No resources match your search/);
  assert.equal(await page.locator('.resource-card').count(), 0);
  await page.click('.empty-state [data-action=clear]');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 9);
  assert.equal(await page.inputValue('#search'), '');
  // and the toolbar button resets the category too
  await page.selectOption('#category', 'printer');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 2);
  await page.click('#clear-filters');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 9);
  assert.equal(await page.inputValue('#category'), '');
  assert.equal(new URL(page.url()).search, '');
}));

test('14. loading and API error states, then a successful retry', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  server.state.delayMs = 500;
  await page.goto(url('/resources'));
  await page.waitForSelector('#directory-state .loading');
  assert.match(await page.locator('#directory-state').innerText(), /Loading resources/);
  await page.waitForSelector('.resource-card');
  server.state.delayMs = 0;

  server.state.resourcesFail = true;
  await page.reload();
  await page.waitForSelector('#directory-state .error-state');
  const message = await page.locator('#directory-state').innerText();
  assert.match(message, /Something went wrong on our side/);
  assert.ok(!/mysql|stack|ECONN|password/i.test(message), 'no internal details shown');
  server.state.resourcesFail = false;
  await page.click('[data-action=retry]');
  await page.waitForSelector('.resource-card');
  assert.equal(await page.locator('.error-state').count(), 0);
}));

test('14b. the directory still works when the categories request fails', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  server.state.categoriesFail = true;
  await page.goto(url('/resources'));
  await page.waitForSelector('.resource-card');
  assert.equal(await page.locator('#category option').count(), 5);
}));

test('15. detail page: resource information, status and recent reports', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/resources'));
  await page.click('text=Engineering Computer Lab >> nth=0');
  await page.waitForURL('**/resources/4');
  await page.waitForSelector('#status-box .status-pill');
  assert.equal((await page.locator('#resource-name').innerText()).trim(), 'Engineering Computer Lab');
  assert.match(await page.locator('#resource-category').innerText(), /Computer Lab/);
  assert.equal(await page.locator('#info-building').innerText(), 'Engineering Building');
  assert.equal(await page.locator('#info-location').innerText(), 'Room E-210');
  assert.match(await page.locator('#info-description').innerText(), /Sixty Windows/);
  assert.equal((await page.locator('#status-box .status-pill').innerText()).trim(), 'Available');
  assert.match(await page.locator('#status-box').innerText(), /based on 3 reports/);
  assert.equal(await page.locator('.report-item').count(), 2);
  assert.match(await page.locator('#reports-box').innerText(), /Plenty of seats/);
  assert.equal(await page.locator('#admin-link').isVisible(), false);
}));

test('15b. user-provided text is displayed as text, never executed', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  const evil = server.addResource({ name: '<img src=x onerror="window.__xss=1">Evil', building: '<script>window.__xss=1</script>', description: '<b>bold?</b>' });
  await page.goto(url(`/resources/${evil.id}`));
  await page.waitForSelector('.report-item');
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'no script ran');
  assert.equal(await page.locator('main img').count(), 0, 'no injected <img>');
  assert.equal(await page.locator('main b').count(), 0, 'no injected <b>');
  assert.equal(await page.locator('#resource-name').innerText(), '<img src=x onerror="window.__xss=1">Evil');
  assert.match(await page.locator('#reports-box').innerText(), /<img src=x onerror/);
  assert.match(await page.locator('#reports-box').innerText(), /<b>Mallory<\/b>/);
  await page.goto(url('/resources'));
  await page.waitForSelector('.resource-card');
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.equal(await page.locator('#resource-grid img').count(), 0);
}));

test('16. detail page shows "Unknown" when the status is missing, unavailable or failing', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  const check = async (mode, noteRegex) => {
    server.state.status = mode;
    server.state.reports = mode === 'none' ? 'empty' : mode;
    await page.goto(url('/resources/1'));
    await page.waitForSelector('#status-box .status-pill');
    assert.equal((await page.locator('#status-box .status-pill').innerText()).trim(), 'Unknown', mode);
    assert.match(await page.locator('#status-box').innerText(), noteRegex, mode);
    assert.equal(await page.locator('#resource-name').innerText(), 'Quiet Study Floor', 'the rest of the page still works');
  };
  await check('none', /no recent reports/i);
  await check('missing', /not available yet/i);
  await check('error', /could not be loaded/i);
  server.state.reports = 'empty';
  await page.goto(url('/resources/1'));
  await page.waitForSelector('#reports-box p');
  assert.match(await page.locator('#reports-box').innerText(), /No recent reports/);
  server.state.reports = 'missing';
  await page.goto(url('/resources/1'));
  await page.waitForFunction(() => /not available yet/.test(document.querySelector('#reports-box').textContent));
}));

test('16b. sample (placeholder) data is labelled', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  server.state.status = 'placeholder';
  await page.goto(url('/resources/1'));
  await page.waitForSelector('#status-box .badge-sample');
  assert.equal((await page.locator('#status-box .status-pill').innerText()).trim(), 'Busy');
}));

test('16c. unknown resource, invalid id and deactivated resources', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/resources/9999'));
  await page.waitForSelector('#detail-state .empty-state');
  assert.match(await page.locator('#detail-state').innerText(), /Resource not found/);
  const hidden = server.addResource({ name: 'Hidden Room', isActive: false });
  await page.goto(url(`/resources/${hidden.id}`));
  await page.waitForSelector('#detail-state .empty-state');
  assert.match(await page.locator('#detail-state').innerText(), /not found/i, 'students cannot open deactivated resources');
  await page.goto(url('/resources/abc'));
  await page.waitForSelector('#detail-state .alert-error');
}));

/* ----------------------------------------------------------------- 17-19 */

test('17. admin adds a resource; it appears in the table and in the directory', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('admin');
  await page.goto(url('/admin/resources'));
  await page.waitForSelector('#resource-rows tr');
  await page.fill('#name', 'Night Study Hall');
  await page.selectOption('#category', 'study_area');
  await page.fill('#building', 'Science Library');
  await page.fill('#location', 'Basement');
  await page.fill('#capacity', '30');
  await page.fill('#description', 'Open late.');
  await page.click('#save-button');
  await page.waitForSelector('#admin-messages .alert-success');
  assert.match(await page.locator('#admin-messages').innerText(), /"Night Study Hall" was added/);
  await page.waitForFunction(() => document.querySelectorAll('#resource-rows tr').length === 10);
  assert.equal(await page.inputValue('#name'), '', 'form is cleared');
  await page.goto(url('/resources'));
  await page.fill('#search', 'night study');
  await page.waitForFunction(() => document.querySelectorAll('.resource-card').length === 1);
  assert.deepEqual(await names(page), ['Night Study Hall']);
}));

test('17b. admin form validation: client-side errors and server-side error messages', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('admin');
  await page.goto(url('/admin/resources'));
  await page.waitForSelector('#resource-rows tr');
  await page.click('#save-button');
  for (const field of ['name', 'category', 'building', 'location']) {
    assert.ok((await page.locator(`[data-error-for="${field}"]`).innerText()).length > 0, field);
  }
  assert.equal(server.requests.filter((r) => r.method === 'POST' && r.path === '/api/resources').length, 0);
  // server-side error: duplicate name in the same building
  await page.fill('#name', 'Central Cafeteria');
  await page.selectOption('#category', 'cafeteria');
  await page.fill('#building', 'Student Union');
  await page.fill('#location', 'Floor 1');
  await page.click('#save-button');
  await page.waitForSelector('#admin-messages .alert-error');
  assert.match(await page.locator('#admin-messages').innerText(), /already exists/);
  assert.match(await page.locator('[data-error-for="name"]').innerText(), /already exists/);
  // the server also rejects bad data sent directly
  const direct = await page.evaluate(async () => {
    const r = await fetch('/api/resources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'x', category: 'gym', building: '', location: '', capacity: -3 }) });
    return { status: r.status, body: await r.json() };
  });
  assert.equal(direct.status, 400);
  assert.ok(direct.body.error.fields.category && direct.body.error.fields.capacity);
}));

test('18. admin edits a resource; the directory shows the change', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('admin');
  await page.goto(url('/admin/resources'));
  await page.waitForSelector('#resource-rows tr');
  await page.click('#resource-rows tr:has-text("Science Cafe") >> text=Edit');
  assert.equal(await page.inputValue('#name'), 'Science Cafe');
  assert.match(await page.locator('#form-title').innerText(), /Edit resource/);
  await page.fill('#name', 'Science Cafe Express');
  await page.fill('#location', 'Lobby');
  await page.click('#save-button');
  await page.waitForSelector('#admin-messages .alert-success');
  assert.match(await page.locator('#admin-messages').innerText(), /was updated/);
  assert.match(await page.locator('#resource-rows').innerText(), /Science Cafe Express/);
  assert.match(await page.locator('#form-title').innerText(), /Add a new resource/);
  await page.goto(url('/resources?search=express'));
  await page.waitForSelector('.resource-card');
  assert.match(await page.locator('.resource-card').first().innerText(), /Lobby/);
  // the edit link from the detail page opens the form pre-filled
  await page.goto(url('/resources/9'));
  await page.waitForSelector('#admin-link:not(.is-hidden)');
  await page.click('#admin-link');
  await page.waitForFunction(() => document.querySelector('#name').value === 'Science Cafe Express');
}));

test('19. admin deactivates and reactivates a resource', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('admin');
  await page.goto(url('/admin/resources'));
  await page.waitForSelector('#resource-rows tr');
  await page.click('#resource-rows tr:has-text("Engineering Printer") >> text=Deactivate');
  await page.waitForSelector('#admin-messages .alert-success');
  assert.match(await page.locator('#admin-messages').innerText(), /deactivated/);
  assert.equal(await page.locator('#resource-rows tr.row-inactive').count(), 1);
  assert.match(await page.locator('#resource-rows tr.row-inactive').innerText(), /Inactive/);
  await page.goto(url('/resources'));
  await page.waitForSelector('.resource-card');
  assert.equal(await page.locator('.resource-card').count(), 8);
  assert.ok(!(await names(page)).includes('Engineering Printer'));
  await page.goto(url('/admin/resources'));
  await page.click('#resource-rows tr.row-inactive >> text=Reactivate');
  await page.waitForSelector('#admin-messages .alert-success');
  assert.equal(await page.locator('#resource-rows tr.row-inactive').count(), 0);
}));

test('19b. cancelling the deactivate confirmation changes nothing', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('admin');
  await page.goto(url('/admin/resources'));
  await page.waitForSelector('#resource-rows tr');
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => d.dismiss());
  await page.click('#resource-rows tr:has-text("Engineering Printer") >> text=Deactivate');
  assert.equal(server.requests.filter((r) => r.method === 'PATCH').length, 0);
  assert.equal(await page.locator('#resource-rows tr.row-inactive').count(), 0);
}));

/* ------------------------------------------------------------- reputation */

test('20. reputation: points, statistics, contributions and the explanation', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/profile'));
  await page.waitForSelector('#rep-total');
  assert.equal(await page.locator('#rep-total').innerText(), '42');
  const text = await page.locator('#reputation-body').innerText();
  assert.match(text, /Reports submitted/);
  assert.match(text, /Confirmed by others/);
  assert.match(text, /Recent contributions/);
  assert.match(text, /\+5 pts/);
  assert.match(text, /How reputation points are earned/);
  assert.match(text, /Proposed rule/, 'the default explanation is marked as a proposal');
  assert.equal(await page.locator('.badge-sample').count(), 0);
  assert.match(await page.locator('#account-info').innerText(), /student@example.com/);
  assert.equal(await page.locator('#reputation-section').getAttribute('data-user-id'), '1');
}));

test('20b. reputation: rules sent by the API replace the default text and are shown as text', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  server.state.reputation = 'rules';
  await page.goto(url('/profile'));
  await page.waitForSelector('.how-it-works li');
  assert.equal(await page.locator('.how-it-works li').innerText(), 'Custom rule from Member 2: <b>x</b>');
  assert.equal(await page.locator('.how-it-works b').count(), 0);
  assert.equal(await page.locator('.how-it-works .form-hint').count(), 0);
  server.state.reputation = 'placeholder';
  await page.click('#reputation-refresh');
  await page.waitForSelector('#reputation-body .badge-sample');
}));

test('21. reputation: loading, empty and error states', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  server.state.delayMs = 500;
  await page.goto(url('/profile'));
  await page.waitForSelector('#reputation-body .loading');
  await page.waitForSelector('#rep-total');
  server.state.delayMs = 0;

  server.state.reputation = 'empty';
  await page.click('#reputation-refresh');
  await page.waitForSelector('#reputation-body .empty-state');
  assert.match(await page.locator('#reputation-body').innerText(), /No reputation yet/);
  assert.equal(await page.locator('#rep-total').count(), 0);

  server.state.reputation = 'error';
  await page.click('#reputation-refresh');
  await page.waitForSelector('#reputation-body .error-state');
  assert.ok(!/stack|mysql/i.test(await page.locator('#reputation-body').innerText()));
  server.state.reputation = 'ok';
  await page.click('#reputation-retry');
  await page.waitForSelector('#rep-total');

  server.state.reputation = 'missing';
  await page.click('#reputation-refresh');
  await page.waitForSelector('#reputation-body .error-state');
  assert.match(await page.locator('#reputation-body').innerText(), /not available yet/);

  server.state.reputation = 'invalid';
  await page.click('#reputation-refresh');
  await page.waitForFunction(() => /unexpected response/.test(document.querySelector('#reputation-body').textContent));
}));

test('22. reputation of another user is never displayed', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  for (const mode of ['other-user', 'no-user-id']) {
    server.state.reputation = mode;
    await page.goto(url('/profile'));
    await page.waitForSelector('#reputation-body .error-state');
    const text = await page.locator('#reputation-body').innerText();
    assert.match(text, /does not belong to your account/, mode);
    assert.ok(!text.includes('999') && !text.includes('42'), `no points are shown (${mode})`);
    assert.equal(await page.locator('#rep-total').count(), 0);
  }
}));

test('22b. switching accounts shows each user only their own reputation', () => withSession({}, async ({ page, url, api, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/profile'));
  await page.waitForSelector('#rep-total');
  assert.equal(await page.locator('#rep-total').innerText(), '42');
  await page.click('#logout-button');
  await page.waitForURL('**/login');
  const [email, password] = server.users.other;
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type=submit]');
  await page.waitForURL('**/resources');
  await page.goto(url('/profile'));
  await page.waitForSelector('#rep-total');
  assert.equal(await page.locator('#rep-total').innerText(), '7');
  assert.equal(await page.locator('#reputation-section').getAttribute('data-user-id'), '2');
  assert.ok(!(await page.locator('main').innerText()).includes('42'));
  // browsers keep nothing about reputation
  assert.deepEqual(await page.evaluate(() => [Object.keys(localStorage).length, Object.keys(sessionStorage).length]), [0, 0]);
  assert.equal((await api('GET', '/api/reputation/me')).body.userId, 2);
}));

test('22c. the reputation parser (pure function) rejects bad input', () => withSession({}, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/profile'));
  await page.waitForSelector('#rep-total');
  const results = await page.evaluate(() => {
    const n = window.CP.reputation.normalize;
    return [
      n(null, 1).ok, n([], 1).ok, n({ userId: 2, totalPoints: 1 }, 1).ok, n({ userId: 1, totalPoints: '1' }, 1).ok,
      n({ userId: '1', totalPoints: 5 }, 1).ok, n({ userId: 1, totalPoints: 0 }, 1).model.isEmpty,
      n({ userId: 1, totalPoints: 3, recentContributions: [{ points: 'x' }, { points: 2, description: 'ok' }] }, 1).model.contributions.length,
    ];
  });
  assert.deepEqual(results, [false, false, false, false, true, true, 1]);
}));

/* ------------------------------------------------------------- responsive */

const VIEWPORTS = { phone: { width: 375, height: 700 }, tablet: { width: 768, height: 900 }, desktop: { width: 1280, height: 800 } };

for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  test(`23. responsive layout - ${name} (${viewport.width}px): no sideways scrolling on any page`, () => withSession(viewport, async ({ page, url, loginAs }) => {
    await loginAs('admin');
    for (const p of ['/resources', '/resources/4', '/profile', '/admin/resources']) {
      await page.goto(url(p));
      await page.waitForLoadState('networkidle');
      const { scroll, inner } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
      assert.ok(scroll <= inner, `${p}: page is ${scroll}px wide in a ${inner}px window`);
    }
    for (const p of ['/login', '/register']) {
      await page.context().clearCookies();
      await page.goto(url(p));
      const { scroll, inner } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
      assert.ok(scroll <= inner, `${p}: page is ${scroll}px wide`);
    }
  }));
}

test('23b. responsive: navigation menu, card columns and admin table adapt', async () => {
  const columns = async (page) => page.evaluate(() => new Set([...document.querySelectorAll('.resource-card')].map((c) => Math.round(c.getBoundingClientRect().left))).size);

  await withSession(VIEWPORTS.phone, async ({ page, url, loginAs }) => {
    await loginAs('admin');
    await page.goto(url('/resources'));
    await page.waitForSelector('.resource-card');
    assert.equal(await page.locator('#nav-toggle').isVisible(), true, 'menu button on phones');
    assert.equal(await page.locator('#nav-links').isVisible(), false, 'links hidden until opened');
    await page.click('#nav-toggle');
    assert.equal(await page.locator('#nav-links').isVisible(), true);
    assert.equal(await page.getAttribute('#nav-toggle', 'aria-expanded'), 'true');
    assert.equal(await columns(page), 1, 'one column on phones');
    await page.goto(url('/admin/resources'));
    await page.waitForSelector('#resource-rows tr');
    assert.equal(await page.locator('.data-table thead').isVisible(), false, 'table header hidden: rows become cards');
    assert.equal(await page.locator('#resource-rows tr:first-child td').first().evaluate((td) => td.getAttribute('data-label')), 'Name');
  });

  await withSession(VIEWPORTS.tablet, async ({ page, url, loginAs }) => {
    await loginAs('student');
    await page.goto(url('/resources'));
    await page.waitForSelector('.resource-card');
    assert.equal(await columns(page), 2, 'two columns on tablets');
  });

  await withSession(VIEWPORTS.desktop, async ({ page, url, loginAs }) => {
    await loginAs('admin');
    await page.goto(url('/resources'));
    await page.waitForSelector('.resource-card');
    assert.equal(await page.locator('#nav-toggle').isVisible(), false);
    assert.equal(await page.locator('#nav-links').isVisible(), true);
    assert.equal(await columns(page), 3, 'three columns on desktops');
    await page.goto(url('/admin/resources'));
    await page.waitForSelector('#resource-rows tr');
    assert.equal(await page.locator('.data-table thead').isVisible(), true);
  });
});

test('23c. responsive reputation section on a phone', () => withSession(VIEWPORTS.phone, async ({ page, url, loginAs }) => {
  await loginAs('student');
  await page.goto(url('/profile'));
  await page.waitForSelector('#rep-total');
  const box = await page.locator('.rep-summary').boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 375, 'summary fits the screen');
  assert.equal(await page.locator('.rep-points').isVisible(), true);
}));
