'use strict';

/** Minimal stand-ins for Express request / response / session objects. */

function fakeSession(initial = {}) {
  const session = {
    ...initial,
    regenerated: 0,
    destroyed: false,
    regenerate(cb) {
      delete this.userId;
      this.regenerated += 1;
      cb();
    },
    save(cb) { cb(); },
    destroy(cb) { this.destroyed = true; cb(); },
  };
  return session;
}

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    redirectedTo: null,
    clearedCookies: [],
    sentFile: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; },
    type() { return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    redirect(url) { this.statusCode = 302; this.redirectedTo = url; },
    clearCookie(name) { this.clearedCookies.push(name); },
    sendFile(file) { this.sentFile = file; },
  };
}

function fakeReq({ body, params, query, session, user, headers = {}, method = 'GET', ip = '127.0.0.1' } = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    body, params: params || {}, query: query || {}, session, user, method, ip,
    originalUrl: '/api/test',
    get(name) { return lower[name.toLowerCase()]; },
  };
}

/** Runs an Express-style middleware and reports whether next() was called. */
function runMiddleware(middleware, req, res) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (result) => { if (!settled) { settled = true; resolve(result); } };
    const origJson = res.json.bind(res);
    res.json = (b) => { origJson(b); done({ nextCalled: false }); return res; };
    const origRedirect = res.redirect.bind(res);
    res.redirect = (u) => { origRedirect(u); done({ nextCalled: false }); };
    const origSendFile = res.sendFile.bind(res);
    res.sendFile = (f) => { origSendFile(f); done({ nextCalled: false }); };
    middleware(req, res, (error) => done({ nextCalled: true, error }));
  });
}

module.exports = { fakeSession, fakeRes, fakeReq, runMiddleware };
