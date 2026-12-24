const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../src/eggcode.js');

const ev = (key, code, more) => ({ key, code, altKey: true, ...more });
const run = (events, m = E.matcher()) => events.map((e) => m.press(e)).pop();

const SHIFT = ev('Shift', 'ShiftLeft');
const uk = [SHIFT, ev('I', 'KeyI'), ev("'", 'Quote'), ev('m', 'KeyM'), SHIFT, ev('N', 'KeyN'), ev('a', 'KeyA'), ev('n', 'KeyN'), ev('e', 'KeyE'), ev('r', 'KeyR')];
const azerty = [SHIFT, ev('I', 'KeyI'), ev("'", 'Digit4'), ev('m', 'Semicolon'), SHIFT, ev('N', 'KeyN'), ev('a', 'KeyQ'), ev('n', 'KeyN'), ev('e', 'KeyE'), ev('r', 'KeyR')];
// AltGr on a French keyboard: other characters come out, and Windows reports Ctrl+Alt
const altgr = azerty.map((e) => ({ ...e, ctrlKey: true, key: { Digit4: '{', KeyE: '€' }[e.code] || e.key }));
for (const [name, keys] of Object.entries({ uk, azerty, altgr })) assert.equal(run(keys), 'done', name);
assert.equal(run(uk.filter((e) => e !== SHIFT).map((e) => ({ ...e, key: e.key.toLowerCase() }))), 'done', 'without capitals');

// Alt is needed all along.
assert.equal(run(uk.map((e) => ({ ...e, altKey: false }))), '');
assert.notEqual(run(uk.map((e, i) => (i === 5 ? { ...e, altKey: false } : e))), 'done');
const m = E.matcher();
uk.slice(0, 5).forEach((e) => m.press(e));
m.release({ key: 'Alt' });
assert.notEqual(run(uk.slice(5), m), 'done', 'Alt let go halfway');

// A key held down counts once, a wrong letter starts over, and the code can be typed again.
assert.equal(run(uk.flatMap((e) => [e, { ...e, repeat: true }]).slice(0, -1)), 'done');
assert.notEqual(run([...uk.slice(0, 5), ev('x', 'KeyX'), ...uk.slice(5)]), 'done');
assert.equal(run([ev('i', 'KeyI'), ...uk]), 'done');

// The sound ships with the app.
assert.ok(fs.statSync(path.join(__dirname, '..', 'src', 'renderer', 'assets', 'socony.mp3')).size > 1000);

console.log('easter egg code tests passed');
