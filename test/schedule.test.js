const assert = require('node:assert/strict');
const S = require('../src/schedule.js');

const E = S.EVENTS;
const utc = (...a) => Date.UTC(...a);

// --- Helltide (base): on the hour, 55 min active ---------------------------------------
{
  const st = S.status(E.helltide, utc(2026, 11, 20, 20, 25, 0));
  assert.equal(st.active, true);
  assert.equal(st.lastStart, utc(2026, 11, 20, 20, 0, 0));
  assert.equal(st.lastEnd, utc(2026, 11, 20, 20, 55, 0));
  assert.equal(st.nextStart, utc(2026, 11, 20, 21, 0, 0));
  const gap = S.status(E.helltide, utc(2026, 11, 20, 20, 57, 0));
  assert.equal(gap.active, false);
  assert.equal(gap.nextStart, utc(2026, 11, 20, 21, 0, 0));
}

// --- Helltide (expansion): :30 every other hour from 17:30 UTC -------------------------
{
  const st = S.status(E.helltide2, utc(2026, 12 - 1, 3, 17, 40, 0)); // 3 Dec 17:40
  assert.equal(st.active, true);
  assert.equal(st.lastStart, utc(2026, 11, 3, 17, 30, 0));
  assert.equal(st.nextStart, utc(2026, 11, 3, 19, 30, 0));
  const between = S.status(E.helltide2, utc(2026, 11, 3, 18, 40, 0));
  assert.equal(between.active, false);
  assert.equal(between.nextStart, utc(2026, 11, 3, 19, 30, 0));
}

// --- World Boss: confirmed in-game starts ----------------------------------------------
for (const t of [utc(2026, 9, 24, 14, 30), utc(2026, 9, 24, 21, 30), utc(2026, 10, 20, 7, 0)]) {
  const st = S.status(E.worldboss, t + 1000);
  assert.equal(st.lastStart, t, new Date(t).toISOString());
}
assert.equal(S.status(E.worldboss, utc(2026, 9, 24, 14, 29)).nextStart, utc(2026, 9, 24, 14, 30));

// --- Legion: confirmed in-game starts ---------------------------------------------------
for (const t of [utc(2026, 9, 24, 19, 55), utc(2026, 9, 24, 20, 45), utc(2026, 10, 20, 6, 5)]) {
  const st = S.status(E.legion, t + 1000);
  assert.equal(st.lastStart, t, new Date(t).toISOString());
}

// --- Offsets shift the timeline ---------------------------------------------------------
{
  const base = S.status(E.legion, utc(2026, 11, 20, 12, 0));
  const shifted = S.status(E.legion, utc(2026, 11, 20, 12, 0), 5);
  assert.equal((shifted.nextStart - base.nextStart + 25 * S.MIN) % (25 * S.MIN), 5 * S.MIN);
}

// --- upcoming / startsWithin ------------------------------------------------------------
{
  const now = utc(2026, 11, 20, 12, 0);
  const list = S.upcoming(E.legion, now, 3);
  assert.equal(list.length, 3);
  assert.equal(list[1] - list[0], 25 * S.MIN);
  assert.ok(list[0] > now);
  const within = S.startsWithin(E.helltide, now, 3 * S.HOUR);
  assert.deepEqual(within, [utc(2026, 11, 20, 13), utc(2026, 11, 20, 14), utc(2026, 11, 20, 15)]);
}

// --- Formatting -------------------------------------------------------------------------
assert.equal(S.formatCountdown(59 * S.MIN + 1), '59:01');
assert.equal(S.formatCountdown(5 * S.MIN), '05:00');
assert.equal(S.formatCountdown(3 * S.HOUR + 8 * S.MIN + 46 * S.SEC), '3:08:46');
assert.equal(S.formatCountdown(-5), '00:00');
assert.equal(S.formatStopwatch(0), '00:00.00');
assert.equal(S.formatStopwatch(61 * 1000 + 230), '01:01.23');
assert.equal(S.formatStopwatch(3600 * 1000 + 5 * 1000), '1:00:05.00');

console.log('schedule tests passed');
