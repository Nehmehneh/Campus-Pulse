'use strict';

/**
 * A small MOCK of the Campus Pulse server for browser tests.
 *
 * Why it exists: the frontend tests must run without MySQL and without
 * Member 2 / Member 3's code. This server
 *   - serves the REAL files from /public (css, js, pages) with the REAL security headers,
 *   - applies the same page rules as routes/pages.routes.js (login / admin redirects),
 *   - implements the documented API (docs/API.md) in memory, re-using the real
 *     validators and password hashing,
 *   - lets a test switch the status / reports / reputation APIs into
 *     "empty", "error", "missing", "other-user" ... modes.
 * It is NOT the real Express server. tests/integration covers the real one.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hashPassword, verifyPassword } = require('../../../utils/password');
const v = require('../../../utils/validators');
const { CATEGORIES } = require('../../../config/constants');
const { CONTENT_SECURITY_POLICY } = require('../../../middleware/security');

const PUBLIC = path.join(__dirname, '..', '..', '..', 'public');
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8' };

const DEFAULT_RESOURCES = [
  ['Quiet Study Floor', 'study_area', 'Main Library', 'Floor 3', 'Silent individual study floor.', 'Mon-Fri 08:00-23:00', 180],
  ['Group Study Rooms', 'study_area', 'Main Library', 'Floor 2', 'Bookable rooms for groups.', 'Mon-Fri 08:00-22:00', 72],
  ['Student Union Lounge', 'study_area', 'Student Union', 'Ground floor', 'Relaxed shared space.', 'Daily 07:30-22:00', 90],
  ['Engineering Computer Lab', 'computer_lab', 'Engineering Building', 'Room E-210', 'Sixty Windows workstations.', 'Mon-Fri 08:00-20:00', 60],
  ['Library Computer Lab', 'computer_lab', 'Main Library', 'Floor 1', 'General-purpose lab.', 'Mon-Fri 08:00-22:00', 40],
  ['Library Print Station', 'printer', 'Main Library', 'Floor 1', 'Printing, copying and scanning.', 'Mon-Fri 08:00-22:00', null],
  ['Engineering Printer', 'printer', 'Engineering Building', 'Floor 2', 'Laser printer and A3 plotter.', 'Mon-Fri 08:00-20:00', null],
  ['Central Cafeteria', 'cafeteria', 'Student Union', 'Floor 1', 'Main dining hall.', 'Mon-Fri 07:30-19:30', 300],
  ['Science Cafe', 'cafeteria', 'Science Building', 'Ground floor', 'Coffee and sandwiches.', 'Mon-Fri 07:30-17:00', 80],
];

async function createMockServer() {
  const users = [];
  const addUser = async (name, email, password, role) => {
    users.push({ id: users.length + 1, name, email, role, hash: await hashPassword(password), createdAt: '2026-09-01T10:00:00.000Z' });
  };
  await addUser('Sara Student', 'student@example.com', 'Student123', 'student');
  await addUser('Omar Other', 'other@example.com', 'Other1234', 'student');
  await addUser('Ada Admin', 'admin@example.com', 'Admin1234', 'admin');

  const sessions = new Map();
  let resources;
  let nextId;
  const state = {};
  const requests = []; // every API request, for assertions

  function reset() {
    resources = DEFAULT_RESOURCES.map((r, i) => ({
      id: i + 1, name: r[0], category: r[1], building: r[2], location: r[3], description: r[4], openingHours: r[5], capacity: r[6],
      isActive: true, createdAt: '2026-09-01T10:00:00.000Z', updatedAt: '2026-09-01T10:00:00.000Z',
    }));
    nextId = resources.length + 1;
    sessions.clear();
    users.length = 3;
    Object.assign(state, {
      delayMs: 0, resourcesFail: false, status: 'ok', reports: 'ok', reputation: 'ok', categoriesFail: false,
    });
    requests.length = 0;
  }
  reset();

  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function send(res, status, body, headers = {}) {
    const isJson = typeof body === 'object' && body !== null && !Buffer.isBuffer(body);
    res.writeHead(status, {
      'Content-Type': isJson ? 'application/json' : (headers['Content-Type'] || 'text/plain'),
      'Content-Security-Policy': CONTENT_SECURITY_POLICY,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...headers,
    });
    res.end(isJson ? JSON.stringify(body) : body);
  }
  const error = (res, status, code, message, fields) => send(res, status, { error: { code, message, ...(fields && Object.keys(fields).length ? { fields } : {}) } });

  function currentUser(req) {
    const sid = /(?:^|;\s*)mock_sid=([^;]+)/.exec(req.headers.cookie || '');
    const id = sid && sessions.get(sid[1]);
    return users.find((u) => u.id === id) || null;
  }

  function sendPage(res, file, status = 200) {
    send(res, status, fs.readFileSync(path.join(PUBLIC, 'pages', file)), { 'Content-Type': TYPES['.html'] });
  }

  function servePages(req, res, pathname, user) {
    const redirect = (to) => { res.writeHead(302, { Location: to }); res.end(); };
    if (pathname === '/') return redirect(user ? '/resources' : '/login');
    if (pathname === '/login' || pathname === '/register') return user ? redirect('/resources') : sendPage(res, `${pathname.slice(1)}.html`);
    if (/^\/(resources|profile)$/.test(pathname) || /^\/resources\/[^/]+$/.test(pathname)) {
      if (!user) return redirect('/login');
      const file = pathname === '/profile' ? 'profile.html' : pathname === '/resources' ? 'resources.html' : 'resource-detail.html';
      return sendPage(res, file);
    }
    if (pathname === '/admin/resources') {
      if (!user) return redirect('/login');
      return user.role === 'admin' ? sendPage(res, 'admin-resources.html') : sendPage(res, '403.html', 403);
    }
    return sendPage(res, '404.html', 404);
  }

  async function readBody(req) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const text = Buffer.concat(chunks).toString('utf8');
    if (!text) return undefined;
    try { return JSON.parse(text); } catch (e) { return undefined; }
  }

  function filterResources(query, isAdmin) {
    const { value } = v.parseResourceQuery(query, { isAdmin });
    const term = value.search.toLowerCase();
    return resources.filter((r) => (value.includeInactive || r.isActive)
      && (!value.category || r.category === value.category)
      && (!term || [r.name, r.building, r.location, r.description].some((f) => f.toLowerCase().includes(term))));
  }

  async function api(req, res, url, user) {
    const p = url.pathname;
    const method = req.method;
    const body = ['POST', 'PUT', 'PATCH'].includes(method) ? await readBody(req) : undefined;
    requests.push({ method, path: p, query: Object.fromEntries(url.searchParams), body });
    if (state.delayMs) await sleep(state.delayMs);

    if (method !== 'GET' && !(req.headers['content-type'] || '').startsWith('application/json')) {
      return error(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Requests must be sent as application/json.');
    }

    // --- public auth routes ---
    if (p === '/api/auth/register' && method === 'POST') {
      const { value, errors } = v.validateRegistration(body);
      if (Object.keys(errors).length) return error(res, 400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', errors);
      if (users.some((u) => u.email === value.email)) return error(res, 409, 'EMAIL_TAKEN', 'An account with this e-mail already exists.', { email: 'An account with this e-mail already exists.' });
      await addUser(value.name, value.email, value.password, 'student');
      const created = users[users.length - 1];
      const sid = crypto.randomBytes(16).toString('hex');
      sessions.set(sid, created.id);
      return send(res, 201, { user: publicUser(created) }, { 'Set-Cookie': `mock_sid=${sid}; Path=/; HttpOnly; SameSite=Lax` });
    }
    if (p === '/api/auth/login' && method === 'POST') {
      const { value, errors } = v.validateLogin(body);
      if (Object.keys(errors).length) return error(res, 400, 'VALIDATION_ERROR', 'Please enter your e-mail and password.', errors);
      const found = users.find((u) => u.email === value.email);
      if (!found || !(await verifyPassword(value.password, found.hash))) return error(res, 401, 'INVALID_CREDENTIALS', 'Invalid e-mail or password.');
      const sid = crypto.randomBytes(16).toString('hex');
      sessions.set(sid, found.id);
      return send(res, 200, { user: publicUser(found) }, { 'Set-Cookie': `mock_sid=${sid}; Path=/; HttpOnly; SameSite=Lax` });
    }
    if (p === '/api/auth/logout' && method === 'POST') {
      const sid = /(?:^|;\s*)mock_sid=([^;]+)/.exec(req.headers.cookie || '');
      if (sid) sessions.delete(sid[1]);
      return send(res, 200, { message: 'You have been logged out.' }, { 'Set-Cookie': 'mock_sid=; Path=/; Max-Age=0' });
    }

    // --- everything below needs a login ---
    if (!user) return error(res, 401, 'UNAUTHENTICATED', 'Please log in to continue.');
    if (p === '/api/auth/me' && method === 'GET') return send(res, 200, { user: publicUser(user) });

    if (p === '/api/resources/categories' && method === 'GET') {
      return state.categoriesFail ? error(res, 500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again later.') : send(res, 200, { categories: CATEGORIES });
    }
    if (p === '/api/resources' && method === 'GET') {
      if (state.resourcesFail) return error(res, 500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again later.');
      const list = filterResources(Object.fromEntries(url.searchParams), user.role === 'admin');
      return send(res, 200, { resources: list, count: list.length });
    }

    const match = /^\/api\/resources\/(\d+)(?:\/(status|reports|deactivate|activate))?$/.exec(p);
    if (match) {
      const id = Number(match[1]);
      const resource = resources.find((r) => r.id === id);
      const sub = match[2];
      const visible = resource && (resource.isActive || user.role === 'admin');
      if (!sub && method === 'GET') return visible ? send(res, 200, { resource }) : error(res, 404, 'RESOURCE_NOT_FOUND', 'Resource not found.');

      if (sub === 'status' && method === 'GET') {
        if (state.status === 'missing') return error(res, 404, 'NOT_FOUND', 'The requested API endpoint does not exist.');
        if (state.status === 'error') return error(res, 500, 'INTERNAL_ERROR', 'Something went wrong.');
        if (state.status === 'none') return send(res, 200, { resourceId: id, status: null });
        if (state.status === 'placeholder') return send(res, 200, { placeholder: true, resourceId: id, status: 'busy', basedOnReports: 1 });
        return send(res, 200, { resourceId: id, status: 'available', updatedAt: new Date(Date.now() - 5 * 60000).toISOString(), basedOnReports: 3 });
      }
      if (sub === 'reports' && method === 'GET') {
        if (state.reports === 'missing') return error(res, 404, 'NOT_FOUND', 'The requested API endpoint does not exist.');
        if (state.reports === 'error') return error(res, 500, 'INTERNAL_ERROR', 'Something went wrong.');
        if (state.reports === 'empty') return send(res, 200, { resourceId: id, reports: [] });
        const reports = [
          { id: 1, status: 'available', comment: 'Plenty of seats.', reporterName: 'Lina', createdAt: new Date(Date.now() - 12 * 60000).toISOString(), confirmations: 2, disputes: 0 },
          { id: 2, status: 'busy', comment: '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>', reporterName: '<b>Mallory</b>', createdAt: new Date(Date.now() - 50 * 60000).toISOString(), confirmations: 0, disputes: 1 },
        ];
        return send(res, 200, { resourceId: id, reports });
      }
    }

    if (p === '/api/reputation/me' && method === 'GET') {
      const mode = state.reputation;
      if (mode === 'missing') return error(res, 404, 'NOT_FOUND', 'The requested API endpoint does not exist.');
      if (mode === 'error') return error(res, 500, 'INTERNAL_ERROR', 'Something went wrong.');
      const base = { userId: user.id, totalPoints: user.id === 1 ? 42 : 7, reportsSubmitted: 7, confirmedReports: 5, disputedReports: 1,
        recentContributions: [{ id: 1, description: 'Report confirmed by other students', resourceName: 'Engineering Computer Lab', points: 5, createdAt: new Date(Date.now() - 3600000).toISOString() }] };
      if (mode === 'empty') return send(res, 200, { userId: user.id, totalPoints: 0, reportsSubmitted: 0, recentContributions: [] });
      if (mode === 'other-user') return send(res, 200, { ...base, userId: user.id + 100, totalPoints: 999 });
      if (mode === 'no-user-id') { const { userId, ...rest } = base; return send(res, 200, rest); }
      if (mode === 'invalid') return send(res, 200, { ...base, totalPoints: 'lots' });
      if (mode === 'rules') return send(res, 200, { ...base, rules: ['Custom rule from Member 2: <b>x</b>'] });
      if (mode === 'placeholder') return send(res, 200, { ...base, placeholder: true });
      return send(res, 200, base);
    }

    // --- admin routes ---
    if (p === '/api/resources' && method === 'POST') {
      if (user.role !== 'admin') return error(res, 403, 'FORBIDDEN', 'Administrator access is required.');
      const { value, errors } = v.validateResource(body);
      if (Object.keys(errors).length) return error(res, 400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', errors);
      if (resources.some((r) => r.name === value.name && r.building === value.building)) {
        return error(res, 409, 'DUPLICATE', 'A resource with this name already exists in this building.', { name: 'A resource with this name already exists in this building.' });
      }
      const created = { id: nextId++, ...value, isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      resources.push(created);
      return send(res, 201, { resource: created });
    }
    if (match && ['PUT', 'PATCH'].includes(method)) {
      if (user.role !== 'admin') return error(res, 403, 'FORBIDDEN', 'Administrator access is required.');
      const resource = resources.find((r) => r.id === Number(match[1]));
      if (!resource) return error(res, 404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
      if (method === 'PUT' && !match[2]) {
        const { value, errors } = v.validateResource(body);
        if (Object.keys(errors).length) return error(res, 400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', errors);
        Object.assign(resource, value, { updatedAt: new Date().toISOString() });
        return send(res, 200, { resource });
      }
      if (method === 'PATCH' && match[2] === 'deactivate') { resource.isActive = false; return send(res, 200, { resource }); }
      if (method === 'PATCH' && match[2] === 'activate') { resource.isActive = true; return send(res, 200, { resource }); }
    }
    return error(res, 404, 'NOT_FOUND', 'The requested API endpoint does not exist.');
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const user = currentUser(req);
      if (url.pathname.startsWith('/api/')) return await api(req, res, url, user);
      const asset = /^\/(css|js|img)\/(.+)$/.exec(url.pathname);
      if (asset && !asset[2].includes('..')) {
        const file = path.join(PUBLIC, asset[1], asset[2]);
        if (fs.existsSync(file) && fs.statSync(file).isFile()) {
          return send(res, 200, fs.readFileSync(file), { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
        }
        return send(res, 404, 'Not found');
      }
      return servePages(req, res, url.pathname, user);
    } catch (e) {
      return send(res, 500, `mock server error: ${e.message}`);
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  return {
    baseUrl,
    state,
    requests,
    users: { student: ['student@example.com', 'Student123'], other: ['other@example.com', 'Other1234'], admin: ['admin@example.com', 'Admin1234'] },
    reset,
    addResource: (partial) => { const r = { id: nextId++, category: 'study_area', building: 'B', location: 'L', description: '', openingHours: '', capacity: null, isActive: true, ...partial }; resources.push(r); return r; },
    getResources: () => resources,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { createMockServer };
