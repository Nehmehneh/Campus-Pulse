'use strict';

/**
 * Central error handling. Clients only ever see messages from HttpError or
 * a generic text - never stack traces, SQL or connection details.
 * The real error is logged on the server.
 */

const { HttpError, sendError } = require('../utils/httpError');

function notFoundApi(req, res) {
  return sendError(res, 404, 'NOT_FOUND', 'The requested API endpoint does not exist.');
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const wantsJson = req.originalUrl.startsWith('/api');
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong on our side. Please try again later.';
  let fields;

  if (error instanceof HttpError) {
    ({ status, code, message, fields } = error);
  } else if (error && error.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'The request body is not valid JSON.';
  } else if (error && error.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'The request body is too large.';
  } else {
    // Log the real cause for developers; the client gets the generic message above.
    console.error(`[error] ${req.method} ${req.originalUrl}:`, error && error.stack ? error.stack : error);
  }

  if (wantsJson) return sendError(res, status, code, message, fields);
  return res.status(status).type('text/plain').send(message);
}

module.exports = { errorHandler, notFoundApi };
