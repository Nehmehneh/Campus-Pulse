'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../../utils/validators');

const goodUser = { name: "Layla O'Connor-Smith", email: ' Layla@Example.com ', password: 'Passw0rd!x', confirmPassword: 'Passw0rd!x' };

test('registration: valid input is accepted and cleaned', () => {
  const { value, errors } = v.validateRegistration(goodUser);
  assert.deepEqual(errors, {});
  assert.equal(value.email, 'layla@example.com');
  assert.equal(value.name, "Layla O'Connor-Smith");
});

test('registration: never copies a role from the request', () => {
  const { value } = v.validateRegistration({ ...goodUser, role: 'admin' });
  assert.equal(value.role, undefined);
});

test('registration: invalid values are rejected field by field', () => {
  const cases = [
    [{ ...goodUser, name: '' }, 'name'],
    [{ ...goodUser, name: 'A' }, 'name'],
    [{ ...goodUser, name: '<script>alert(1)</script>' }, 'name'],
    [{ ...goodUser, email: 'not-an-email' }, 'email'],
    [{ ...goodUser, email: '' }, 'email'],
    [{ ...goodUser, password: 'short1', confirmPassword: 'short1' }, 'password'],
    [{ ...goodUser, password: 'onlyletters', confirmPassword: 'onlyletters' }, 'password'],
    [{ ...goodUser, password: '12345678', confirmPassword: '12345678' }, 'password'],
    [{ ...goodUser, confirmPassword: 'different1' }, 'confirmPassword'],
    [{ ...goodUser, name: ['a', 'b'] }, 'name'],
    [{ ...goodUser, email: { $ne: null } }, 'email'],
  ];
  for (const [input, field] of cases) {
    const { errors } = v.validateRegistration(input);
    assert.ok(errors[field], `expected an error for ${field} with ${JSON.stringify(input)}`);
  }
});

test('registration: non-object bodies do not crash', () => {
  for (const body of [undefined, null, 'x', 5, []]) {
    const { errors } = v.validateRegistration(body);
    assert.ok(errors.name && errors.email && errors.password);
  }
});

test('login: requires e-mail and password', () => {
  assert.deepEqual(v.validateLogin({ email: 'a@b.co', password: 'x' }).errors, {});
  assert.ok(v.validateLogin({ email: '', password: 'x' }).errors.email);
  assert.ok(v.validateLogin({ email: 'a@b.co', password: '' }).errors.password);
  assert.ok(v.validateLogin({ email: 'a@b.co', password: 'x'.repeat(500) }).errors.password);
});

const goodResource = {
  name: 'Quiet Room', category: 'study_area', building: 'Library', location: 'Floor 2',
  description: 'Line 1\nLine 2', openingHours: '08:00-20:00', capacity: 25,
};

test('resource: valid input is accepted', () => {
  const { value, errors } = v.validateResource(goodResource);
  assert.deepEqual(errors, {});
  assert.equal(value.capacity, 25);
});

test('resource: optional fields may be empty; capacity "" becomes null; numeric string accepted', () => {
  const { value, errors } = v.validateResource({ ...goodResource, description: undefined, openingHours: '', capacity: '' });
  assert.deepEqual(errors, {});
  assert.equal(value.capacity, null);
  assert.equal(v.validateResource({ ...goodResource, capacity: '40' }).value.capacity, 40);
});

test('resource: invalid values are rejected', () => {
  const cases = [
    [{ ...goodResource, name: '' }, 'name'],
    [{ ...goodResource, name: 'x'.repeat(121) }, 'name'],
    [{ ...goodResource, name: 'bad\u0000name' }, 'name'],
    [{ ...goodResource, category: 'gym' }, 'category'],
    [{ ...goodResource, category: undefined }, 'category'],
    [{ ...goodResource, building: '' }, 'building'],
    [{ ...goodResource, location: '' }, 'location'],
    [{ ...goodResource, description: 'x'.repeat(2001) }, 'description'],
    [{ ...goodResource, description: 42 }, 'description'],
    [{ ...goodResource, capacity: -1 }, 'capacity'],
    [{ ...goodResource, capacity: 1.5 }, 'capacity'],
    [{ ...goodResource, capacity: 'many' }, 'capacity'],
    [{ ...goodResource, capacity: 100001 }, 'capacity'],
  ];
  for (const [input, field] of cases) {
    assert.ok(v.validateResource(input).errors[field], `expected an error for ${field}`);
  }
});

test('resource: unknown fields (id, isActive, createdBy) are ignored', () => {
  const { value } = v.validateResource({ ...goodResource, id: 99, isActive: false, createdBy: 1 });
  assert.deepEqual(Object.keys(value).sort(), ['building', 'capacity', 'category', 'description', 'location', 'name', 'openingHours']);
});

test('resource query: search and category are validated; includeInactive is admin-only', () => {
  assert.deepEqual(v.parseResourceQuery({ search: '  lab ', category: 'printer' }).value, { search: 'lab', category: 'printer', includeInactive: false });
  assert.ok(v.parseResourceQuery({ category: 'nope' }).errors.category);
  assert.ok(v.parseResourceQuery({ search: ['a', 'b'] }).errors.search);
  assert.ok(v.parseResourceQuery({ search: 'x'.repeat(101) }).errors.search);
  assert.equal(v.parseResourceQuery({ includeInactive: 'true' }, { isAdmin: false }).value.includeInactive, false);
  assert.equal(v.parseResourceQuery({ includeInactive: 'true' }, { isAdmin: true }).value.includeInactive, true);
});

test('parseId accepts only positive integers', () => {
  assert.equal(v.parseId('12'), 12);
  for (const bad of ['0', '-1', '1.5', 'abc', '1; DROP TABLE users', '', '99999999999', undefined]) {
    assert.equal(v.parseId(bad), null, `should reject ${bad}`);
  }
});

test('escapeLike escapes % _ and backslash', () => {
  assert.equal(v.escapeLike('50%_off\\'), '50\\%\\_off\\\\');
});
