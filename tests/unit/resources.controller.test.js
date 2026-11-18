'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const resourceModel = require('../../models/resource.model');
const controller = require('../../controllers/resources.controller');
const { fakeReq, fakeRes } = require('../helpers/fakes');

const student = { id: 1, role: 'student' };
const admin = { id: 2, role: 'admin' };
const valid = { name: 'New Lab', category: 'computer_lab', building: 'Science', location: 'Room 1', description: '', openingHours: '', capacity: 10 };

function fakeStore(t) {
  const original = { ...resourceModel };
  const store = [
    { id: 1, name: 'Active', category: 'printer', building: 'A', location: 'x', description: '', openingHours: '', capacity: null, isActive: true },
    { id: 2, name: 'Hidden', category: 'printer', building: 'A', location: 'y', description: '', openingHours: '', capacity: null, isActive: false },
  ];
  const calls = { list: [] };
  resourceModel.list = async (filters) => { calls.list.push(filters); return store.filter((r) => filters.includeInactive || r.isActive); };
  resourceModel.findById = async (id) => store.find((r) => r.id === id) || null;
  resourceModel.create = async (data, userId) => { const r = { id: 3, ...data, isActive: true, createdBy: userId }; store.push(r); return r; };
  resourceModel.update = async (id, data) => Object.assign(store.find((r) => r.id === id), data);
  resourceModel.setActive = async (id, active) => Object.assign(store.find((r) => r.id === id), { isActive: active });
  t.after(() => Object.assign(resourceModel, original));
  return { store, calls };
}

test('list: students get active resources only, even if they ask for inactive ones', async (t) => {
  const { calls } = fakeStore(t);
  const res = fakeRes();
  await controller.listResources(fakeReq({ user: student, query: { includeInactive: 'true' } }), res);
  assert.equal(res.body.count, 1);
  assert.equal(calls.list[0].includeInactive, false);
});

test('list: admins can include inactive resources', async (t) => {
  fakeStore(t);
  const res = fakeRes();
  await controller.listResources(fakeReq({ user: admin, query: { includeInactive: 'true' } }), res);
  assert.equal(res.body.count, 2);
});

test('list: search and category are passed to the model; invalid category -> 400', async (t) => {
  const { calls } = fakeStore(t);
  await controller.listResources(fakeReq({ user: student, query: { search: 'lib', category: 'printer' } }), fakeRes());
  assert.deepEqual(calls.list[0], { search: 'lib', category: 'printer', includeInactive: false });
  await assert.rejects(controller.listResources(fakeReq({ user: student, query: { category: 'bogus' } }), fakeRes()), (e) => e.status === 400);
});

test('list: an empty result is a normal 200 with count 0', async (t) => {
  fakeStore(t);
  resourceModel.list = async () => [];
  const res = fakeRes();
  await controller.listResources(fakeReq({ user: student, query: { search: 'zzz' } }), res);
  assert.deepEqual(res.body, { resources: [], count: 0 });
});

test('detail: found, not found, inactive (hidden from students), invalid id', async (t) => {
  fakeStore(t);
  let res = fakeRes();
  await controller.getResource(fakeReq({ user: student, params: { id: '1' } }), res);
  assert.equal(res.body.resource.name, 'Active');

  await assert.rejects(controller.getResource(fakeReq({ user: student, params: { id: '2' } }), fakeRes()), (e) => e.status === 404);
  res = fakeRes();
  await controller.getResource(fakeReq({ user: admin, params: { id: '2' } }), res);
  assert.equal(res.body.resource.name, 'Hidden');
  await assert.rejects(controller.getResource(fakeReq({ user: student, params: { id: '999' } }), fakeRes()), (e) => e.status === 404);
  await assert.rejects(controller.getResource(fakeReq({ user: student, params: { id: 'abc' } }), fakeRes()), (e) => e.status === 400);
});

test('create: valid data -> 201 and created_by is the admin; invalid -> 400 with fields', async (t) => {
  fakeStore(t);
  const res = fakeRes();
  await controller.createResource(fakeReq({ user: admin, body: valid }), res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.resource.createdBy, 2);

  await assert.rejects(controller.createResource(fakeReq({ user: admin, body: { ...valid, name: '', category: 'x' } }), fakeRes()),
    (e) => e.status === 400 && Boolean(e.fields.name && e.fields.category));
});

test('update: changes data, 404 for unknown id, 400 for invalid data', async (t) => {
  fakeStore(t);
  const res = fakeRes();
  await controller.updateResource(fakeReq({ user: admin, params: { id: '1' }, body: { ...valid, name: 'Renamed' } }), res);
  assert.equal(res.body.resource.name, 'Renamed');
  await assert.rejects(controller.updateResource(fakeReq({ user: admin, params: { id: '77' }, body: valid }), fakeRes()), (e) => e.status === 404);
  await assert.rejects(controller.updateResource(fakeReq({ user: admin, params: { id: '1' }, body: { ...valid, capacity: -5 } }), fakeRes()), (e) => e.status === 400);
});

test('deactivate / activate toggle is_active; unknown id -> 404', async (t) => {
  fakeStore(t);
  let res = fakeRes();
  await controller.deactivateResource(fakeReq({ user: admin, params: { id: '1' } }), res);
  assert.equal(res.body.resource.isActive, false);
  res = fakeRes();
  await controller.activateResource(fakeReq({ user: admin, params: { id: '1' } }), res);
  assert.equal(res.body.resource.isActive, true);
  await assert.rejects(controller.deactivateResource(fakeReq({ user: admin, params: { id: '55' } }), fakeRes()), (e) => e.status === 404);
});

test('categories endpoint lists the four categories', () => {
  const res = fakeRes();
  controller.listCategories(fakeReq({ user: student }), res);
  assert.deepEqual(res.body.categories.map((c) => c.value), ['study_area', 'computer_lab', 'printer', 'cafeteria']);
});

test('duplicate name + building (MySQL ER_DUP_ENTRY) becomes a 409, not a 500', async (t) => {
  fakeStore(t);
  resourceModel.create = async () => { const e = new Error('dup'); e.code = 'ER_DUP_ENTRY'; throw e; };
  resourceModel.update = resourceModel.create;
  await assert.rejects(controller.createResource(fakeReq({ user: admin, body: valid }), fakeRes()), (e) => e.status === 409 && Boolean(e.fields.name));
  await assert.rejects(controller.updateResource(fakeReq({ user: admin, params: { id: '1' }, body: valid }), fakeRes()), (e) => e.status === 409);
});
