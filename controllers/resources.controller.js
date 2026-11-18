'use strict';

/** Resource directory (any logged-in user) and resource management (admins). */

const resourceModel = require('../models/resource.model');
const { CATEGORIES, ROLES } = require('../config/constants');
const { HttpError } = require('../utils/httpError');
const { validateResource, parseResourceQuery, parseId } = require('../utils/validators');

function idFrom(req) {
  const id = parseId(req.params.id);
  if (id === null) throw new HttpError(400, 'INVALID_ID', 'The resource id must be a positive whole number.');
  return id;
}

function validated(body) {
  const { value, errors } = validateResource(body);
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', errors);
  }
  return value;
}

/** The UNIQUE (name, building) key rejects duplicates: report that as a normal 409, not a 500. */
async function guardDuplicate(action) {
  try {
    return await action();
  } catch (error) {
    if (error && error.code === 'ER_DUP_ENTRY') {
      const message = 'A resource with this name already exists in this building.';
      throw new HttpError(409, 'DUPLICATE_RESOURCE', message, { name: message });
    }
    throw error;
  }
}

/** Students may not see deactivated resources, not even by id. */
async function loadVisible(req) {
  const resource = await resourceModel.findById(idFrom(req));
  const isAdmin = req.user.role === ROLES.ADMIN;
  if (!resource || (!resource.isActive && !isAdmin)) {
    throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
  }
  return resource;
}

function listCategories(req, res) {
  res.json({ categories: CATEGORIES });
}

async function listResources(req, res) {
  const { value, errors } = parseResourceQuery(req.query, { isAdmin: req.user.role === ROLES.ADMIN });
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'INVALID_QUERY', 'One of the search options is not valid.', errors);
  }
  const resources = await resourceModel.list(value);
  res.json({ resources, count: resources.length });
}

async function getResource(req, res) {
  res.json({ resource: await loadVisible(req) });
}

async function createResource(req, res) {
  const data = validated(req.body);
  const resource = await guardDuplicate(() => resourceModel.create(data, req.user.id));
  res.status(201).json({ resource });
}

async function updateResource(req, res) {
  const id = idFrom(req);
  const data = validated(req.body);
  if (!(await resourceModel.findById(id))) {
    throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
  }
  res.json({ resource: await guardDuplicate(() => resourceModel.update(id, data)) });
}

function setActiveHandler(isActive) {
  return async (req, res) => {
    const id = idFrom(req);
    if (!(await resourceModel.findById(id))) {
      throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Resource not found.');
    }
    res.json({ resource: await resourceModel.setActive(id, isActive) });
  };
}

module.exports = {
  listCategories,
  listResources,
  getResource,
  createResource,
  updateResource,
  deactivateResource: setActiveHandler(false),
  activateResource: setActiveHandler(true),
};
