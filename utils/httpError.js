'use strict';

/**
 * An error that is safe to show to the client.
 * Anything that is NOT an HttpError is treated as an internal error and the
 * client only ever receives a generic message (see middleware/errorHandler.js).
 */
class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.fields = fields; // optional { fieldName: 'message' }
  }
}

/** Sends the standard error body: { error: { code, message, fields? } } */
function sendError(res, status, code, message, fields) {
  const error = { code, message };
  if (fields && Object.keys(fields).length > 0) error.fields = fields;
  return res.status(status).json({ error });
}

module.exports = { HttpError, sendError };
