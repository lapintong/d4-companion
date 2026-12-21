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
  name: 'Hlesh', role: 'Weapon Vendor', location: null, resetMs: H + 42 * M, resetText: 'Stock refreshes in 1h 42m', valueRegion: null, valueRegions: null, panelRegion: null,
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
assert.equal(r.location, null);
assert.equal(r.resetMs, 2 * H + 5 * M);

// nothing useful on screen
assert.deepEqual(V.parseScreen([], 1920, 1080), { name: null, role: null, location: null, resetMs: null, resetText: null, valueRegion: null, valueRegions: null, panelRegion: null });

// The real vendor panel (Merchant of Mystery): lines as OCR read the left part of the screen.
// The countdown box under "New Stock Delivery" is not readable at that size, so a region is returned for
// the zoomed second pass.
const real = [
  L('| :', 0, 73, 108, 88, 72),
  L('IE 5 ;', 0, 104, 243, 163, 37),
  L('{EEE heed’', 13, 384, 346, 422, 21),
  L('VENDOR De', 87, 424, 326, 477, 47),
  L('Merchant of Mystery', 50, 494, 327, 534, 96),
  L('ve ae', 23, 531, 346, 560, 32),
  L('HHS 2a NE)', 11, 679, 338, 711, 40),
  L('| | New Stock Delivery |', 6, 884, 338, 918, 87),
  L('ae', 0, 924, 244, 968, 25),
  L('(es)', 6, 970, 338, 1006, 10),
];
const p = V.parseScreen(real, 346, 1007);
assert.equal(p.name, 'Merchant of Mystery');
assert.equal(p.resetMs, null);
// the region must hold the value box (x 128-245, y 922-966 in that image)
const vr = p.valueRegion;
assert.ok(vr.x <= 128 && vr.x + vr.w >= 245 && vr.y <= 922 && vr.y + vr.h >= 966, JSON.stringify(vr));
assert.ok(vr.y + vr.h <= 1007);

// second pass text
assert.deepEqual(V.parseCountdown('4:11:59\n'), { ms: (4 * 3600 + 11 * 60 + 59) * 1000, text: '4:11:59' });
assert.equal(V.parseCountdown('4:1l:59').ms, (4 * 3600 + 11 * 60 + 59) * 1000); // l read for 1
assert.equal(V.parseCountdown('12:05').ms, 12 * H + 5 * M);
assert.equal(V.parseCountdown(''), null);
assert.equal(V.parseCountdown('::'), null);

console.log('vendor OCR tests passed');

// brightBox: finds the near-white digits in a grey box, ignoring a bright border elsewhere
{
  const w = 200, h = 80;
  const g = new Uint8Array(w * h).fill(90);
  for (let x = 0; x < w; x++) g[2 * w + x] = 200; // thin bright border line at the top
  for (let y = 30; y < 50; y++) for (let x = 60; x < 140; x++) if ((x - 60) % 12 < 8) g[y * w + x] = 240; // "digits"
  const b = V.brightBox(g, w, h);
  assert.ok(b.x <= 60 && b.x + b.w >= 140 && b.y <= 30 && b.y + b.h >= 50 && b.y > 2, JSON.stringify(b));
  assert.equal(V.brightBox(new Uint8Array(w * h).fill(90), w, h), null); // flat: nothing to find
}
console.log('bright box tests passed');

// parsePanel: two readings of the same panel; the fuller name wins over a fragment
{
  const P = [
    L('VENDOR', 120, 470, 260, 500, 60),
    L('| Merchant of Mystery', 70, 520, 330, 560, 77),
    L('nt of Mystery', 150, 522, 330, 560, 96),
    L('tof Myste', 180, 522, 300, 560, 91),
    L('| | New Stock Delivery I:', 60, 1000, 340, 1040, 71),
  ];
  assert.equal(V.parsePanel(P).name, 'Merchant of Mystery');
  assert.equal(V.parsePanel([]).name, null);
}
console.log('panel tests passed');
