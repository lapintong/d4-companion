const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../src/eggcode.js');

const keys = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const type = (list) => list.map((k) => E.ARROWS[k] || k).join('');

assert.equal(E.check(type(keys)), 'right');
assert.equal(E.check(type(keys).toUpperCase()), 'right');
assert.equal(E.check([...type(keys)].join(', ')), 'right');
for (let n = 0; n < keys.length; n++) assert.equal(E.check(type(keys.slice(0, n))), '', `${n} keys: not finished`);

assert.equal(E.check(type([...keys.slice(0, 8), 'a', 'b'])), 'wrong');
assert.equal(E.check("I'mNaner, really"), 'wrong');
assert.equal(E.check(type(['ArrowUp', ...keys])), 'right', 'one arrow too many at the start');

// The sound ships with the app.
assert.ok(fs.statSync(path.join(__dirname, '..', 'src', 'renderer', 'assets', 'socony.mp3')).size > 1000);

console.log('easter egg code tests passed');
