const assert = require('node:assert/strict');
const { CURRENT, DAY, status } = require('../src/season.js');
const { STRINGS } = require('../src/i18n.js');
const TL = require('../src/tierlist.js');

// The season data is complete, in both languages, and matches the season of the builds.
for (const lang of Object.keys(STRINGS)) assert.ok(CURRENT.name[lang], `season name in ${lang}`);
assert.equal(CURRENT.number, TL.SEASON);
assert.ok(CURRENT.end > CURRENT.start);
assert.equal(typeof CURRENT.confirmed, 'boolean');

const s = { start: Date.UTC(2026, 11, 1, 17, 30), end: Date.UTC(2027, 1, 16, 17, 30) };

// Full days plus the time left, to the second.
let st = status(s, s.end - (2 * DAY + 3 * 3600e3 + 4 * 60e3 + 5e3));
assert.deepEqual([st.over, st.days, st.clock], [false, 2, '03:04:05']);
st = status(s, s.end - DAY);
assert.deepEqual([st.days, st.clock], [1, '00:00:00']);
st = status(s, s.end - 1);
assert.deepEqual([st.over, st.days, st.clock], [false, 0, '00:00:01']);

// Calendar days, whatever the hour.
assert.equal(status(s, new Date(2026, 11, 22, 1, 0).getTime()).daysLeft, status(s, new Date(2026, 11, 22, 23, 0).getTime()).daysLeft);
assert.equal(status(s, s.end - DAY).daysLeft, 1);

// Progress stays between 0 and 1, and the season ends.
assert.equal(status(s, s.start - DAY).progress, 0);
assert.equal(status(s, (s.start + s.end) / 2).progress, 0.5);
st = status(s, s.end + 5 * DAY);
assert.deepEqual([st.over, st.days, st.clock, st.daysLeft, st.progress], [true, 0, '00:00:00', 0, 1]);

console.log('season tests passed');
