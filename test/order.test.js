const assert = require('node:assert/strict');
const O = require('../src/order.js');

const ids = ['worldboss', 'legion', 'helltide', 'helltide2'];

// no saved order: the usual one
assert.deepEqual(O.apply(ids, []), ids);

// moving a box, both ways and past the ends
assert.deepEqual(O.move(ids, 'worldboss', 2), ['legion', 'helltide', 'worldboss', 'helltide2']);
assert.deepEqual(O.move(ids, 'helltide2', 0), ['helltide2', 'worldboss', 'legion', 'helltide']);
assert.deepEqual(O.move(ids, 'legion', 99), ['worldboss', 'helltide', 'helltide2', 'legion']);
assert.deepEqual(O.move(ids, 'legion', -1), ['legion', 'worldboss', 'helltide', 'helltide2']);
assert.deepEqual(ids, ['worldboss', 'legion', 'helltide', 'helltide2']); // the list given is left alone

// a deleted timer is skipped, a new one goes last
const saved = ['t1', 'legion', 'worldboss', 'helltide', 'helltide2'];
assert.deepEqual(O.apply([...ids, 't2'], saved), ['legion', 'worldboss', 'helltide', 'helltide2', 't2']);
// a new character goes first
assert.deepEqual(O.apply(['cnew', 'ca', 'cb'], ['cb', 'ca'], true), ['cnew', 'cb', 'ca']);

assert.ok(O.same(ids, [...ids]));
assert.ok(!O.same(ids, O.move(ids, 'legion', 0)));

// what comes from the settings file
assert.deepEqual(O.sanitize('x'), []);
assert.deepEqual(O.sanitize(['a', 'a', 3, null, '<b>', 'b']), ['a', 'b']);

console.log('order tests passed');
