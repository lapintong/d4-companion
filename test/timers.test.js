const assert = require('node:assert/strict');
const T = require('../src/timers.js');

const { MIN, HOUR } = T;
const now = Date.UTC(2026, 11, 21, 12, 0, 0);

// create + sanitize
const v = T.create({ kind: 'vendor', name: '  Hlesh · Weapon Vendor ', location: 'Kyovashad', durationMs: HOUR + 42 * MIN, repeatMs: 0 }, now);
assert.equal(v.kind, 'vendor');
assert.equal(v.name, 'Hlesh · Weapon Vendor');
assert.equal(v.endsAt, now + HOUR + 42 * MIN);
assert.equal(v.alert, true);
assert.equal(v.lead, 5);
assert.equal(T.sanitize({ name: 'x', durationMs: 0, endsAt: now }), null); // no length
assert.equal(T.sanitize({ name: 'x', durationMs: HOUR, endsAt: now, repeatMs: 123 }).repeatMs, 0); // not an offered choice
assert.equal(T.sanitize({ name: 'x', durationMs: HOUR, endsAt: now, kind: 'evil' }).kind, 'custom');
assert.equal(T.sanitizeAll('nope').length, 0);
assert.equal(T.sanitizeAll(new Array(50).fill({ name: 'x', durationMs: HOUR, endsAt: now })).length, T.MAX_TIMERS);

// a one-off timer
let s = T.status(v, now + 42 * MIN);
assert.equal(s.done, false);
assert.equal(s.remaining, HOUR);
assert.ok(Math.abs(s.progress - 42 / 102) < 1e-9);
assert.equal(T.lastEnd(v, now), null);
s = T.status(v, now + 3 * HOUR);
assert.equal(s.done, true);
assert.equal(s.remaining, 0);
assert.equal(T.lastEnd(v, now + 3 * HOUR), v.endsAt);

// a repeating timer rolls over to its next end
const r = T.create({ name: 'Daily', durationMs: 30 * MIN, repeatMs: 24 * HOUR }, now);
assert.equal(T.currentEnd(r, now + 10 * MIN), now + 30 * MIN);
assert.equal(T.currentEnd(r, now + 31 * MIN), now + 30 * MIN + 24 * HOUR);
assert.equal(T.lastEnd(r, now + 31 * MIN), now + 30 * MIN);
assert.equal(T.lastEnd(r, now + 30 * MIN + 25 * HOUR), now + 30 * MIN + 24 * HOUR);
s = T.status(r, now + 30 * MIN + 12 * HOUR);
assert.equal(s.done, false);
assert.equal(s.remaining, 12 * HOUR);
assert.equal(s.progress, 0.5);

console.log('timer tests passed');
