const assert = require('node:assert/strict');
const { rows } = require('../src/timerrows.js');
const { STRINGS } = require('../src/i18n.js');

const MIN = 60000;
const now = Date.UTC(2026, 9, 24, 14, 27, 0); // World Boss at 14:30, Helltide until 14:55, Legion at 14:30
const ev = (o) => ({ alert: false, lead: 5, atStart: false, offsetMin: 0, ...o });
const settings = {
  events: { worldboss: ev({ alert: true, lead: 1 }), helltide: ev(), helltide2: ev(), legion: ev() },
  timers: [
    { id: 't1', kind: 'vendor', name: 'Merchant', location: 'Kyovashad', durationMs: 60 * MIN, endsAt: now + 40 * MIN, repeatMs: 0, lead: 5 },
    { id: 't2', kind: 'custom', name: 'Tea', location: '', durationMs: 5 * MIN, endsAt: now - MIN, repeatMs: 0, lead: 5 },
  ],
  eventOrder: [],
};
const by = (s = settings) => Object.fromEntries(rows(s, now).map((r) => [r.id, r]));

// usual order, then the player's own; a timer it doesn't know goes last
assert.deepEqual(rows(settings, now).map((r) => r.id), ['worldboss', 'legion', 'helltide', 'helltide2', 't1', 't2']);
assert.deepEqual(rows({ ...settings, eventOrder: ['t1', 'helltide', 'gone', 'worldboss', 'legion', 'helltide2'] }, now).map((r) => r.id), ['t1', 'helltide', 'worldboss', 'legion', 'helltide2', 't2']);

const r = by();
assert.equal(r.worldboss.left, 3 * MIN);
assert.equal(r.worldboss.state, ''); // its alert is set to 1 minute before
assert.equal(r.legion.left, 3 * MIN);
assert.equal(r.legion.state, 'soon');
assert.deepEqual([r.helltide.state, r.helltide.left, r.helltide.atKey], ['active', 28 * MIN, 'card.ends']);
assert.deepEqual([r.t1.state, r.t1.left, r.t1.name, r.t1.place], ['', 40 * MIN, 'Merchant', 'Kyovashad']);
assert.deepEqual([r.t2.state, r.t2.left, r.t2.stateKey], ['done', 0, 'tc.done']);

// the correction made in Settings counts
assert.equal(by({ ...settings, events: { ...settings.events, worldboss: ev({ offsetMin: 3 }) } }).worldboss.left, 6 * MIN);

// every text it names exists
for (const x of rows(settings, now)) for (const k of [x.stateKey, x.atKey].filter(Boolean)) for (const lang of ['en', 'fr']) assert.ok(STRINGS[lang][k], k);

console.log('timer rows tests passed');
