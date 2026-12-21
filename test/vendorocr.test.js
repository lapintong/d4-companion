const assert = require('node:assert/strict');
const V = require('../src/vendorocr.js');

const H = 3600e3, M = 60e3;
const d = V.parseDuration;
assert.equal(d('Stock refreshes in 1h 42m'), H + 42 * M);
assert.equal(d('Réapprovisionnement dans 2 h 05 min'), 2 * H + 5 * M);
assert.equal(d('Refreshes in 3 days'), 3 * 24 * H);
assert.equal(d('Nouveau stock dans 1 j 4 h'), 28 * H);
assert.equal(d('Resets in 45 minutes'), 45 * M);
assert.equal(d('01:42:10'), H + 42 * M + 10e3);
assert.equal(d('1:42'), H + 42 * M);
assert.equal(d('Restock in 1h 4O m'), H + 40 * M); // OCR read 0 as O
assert.equal(d('Level 60'), null);
assert.equal(d('12,450,300'), null);
assert.equal(d('Swords Axes Maces Bows'), null);
assert.equal(d('Hlesh'), null);

// OCR lines as tesseract.js gives them, from a 1920x1080 vendor screen
const L = (text, x0, y0, x1, y1, confidence = 90) => ({ text, bbox: { x0, y0, x1, y1 }, confidence });
const en = [
  L('Kyovashad', 1681, 34, 1799, 56),
  L('Hlesh', 111, 116, 220, 142),
  L('‘Weapon Vendor', 110, 164, 285, 186),
  L('Swords Axes Maces Bows', 111, 233, 362, 247),
  L('B B B B B B oo', 110, 300, 1849, 421, 50),
  L('Stock refreshes in 1h 42m', 112, 904, 404, 921),
  L('12,450,300', 522, 944, 622, 959),
  L('Level 60', 31, 1043, 107, 1057),
];
assert.deepEqual(V.parseScreen(en, 1920, 1080), {
  name: 'Hlesh', role: 'Weapon Vendor', location: 'Kyovashad', resetMs: H + 42 * M, resetText: 'Stock refreshes in 1h 42m',
});

// label and countdown on two lines, French client, 2560x1440
const fr = [
  L('Kyovashad', 2240, 45, 2400, 75),
  L('Hlesh', 150, 155, 295, 190),
  L('Marchande d’armes', 150, 218, 445, 242),
  L('Réapprovisionnement dans', 150, 1200, 500, 1230),
  L('2 h 05 min', 150, 1240, 300, 1270),
];
const r = V.parseScreen(fr, 2560, 1440);
assert.equal(r.name, 'Hlesh');
assert.equal(r.role, "Marchande d'armes");
assert.equal(r.location, 'Kyovashad');
assert.equal(r.resetMs, 2 * H + 5 * M);

// nothing useful on screen
assert.deepEqual(V.parseScreen([], 1920, 1080), { name: null, role: null, location: null, resetMs: null, resetText: null });

console.log('vendor OCR tests passed');
