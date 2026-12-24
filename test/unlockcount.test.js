const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../src/unlockcount.js');

assert.equal(C.countUrl('1.9.1'), 'https://github.com/lapintong/d4-companion/releases/download/v1.9.1/easter-egg-unlocked.txt');

// One count per install: only the first unlock.
assert.equal(C.nextState('no', false, true), 'pending');
assert.equal(C.nextState('no', false, false), 'no');
assert.equal(C.nextState('no', true, true), 'no'); // another setting changed
for (const s of ['pending', 'done']) assert.equal(C.nextState(s, false, true), s);

// The release workflow attaches the file the app asks for, and the README badge counts it.
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
assert.ok(read('.github/workflows/release.yml').includes(C.FILE));
assert.ok(read('README.md').includes(`img.shields.io/github/downloads/lapintong/d4-companion/${C.FILE}`));

(async () => {
  const ok = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
  assert.equal(await C.count(ok, 'x'), true);
  assert.equal(await C.count(async () => ({ ok: false, status: 404 }), 'x'), false);
  assert.equal(await C.count(async () => { throw new Error('offline'); }, 'x'), false);
  console.log('unlock counter tests passed');
})();
