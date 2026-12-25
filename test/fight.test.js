const assert = require('node:assert/strict');
const D = require('../src/digits.js');
const R = require('../src/fightread.js');
const F = require('../src/fight.js');

// ---- numbers, drawn with the shapes of the digits over a noisy background ----
const H = 1400, W = 900, tall = 420;
function picture(list) {
  const data = new Uint8ClampedArray(W * tall * 4);
  for (let i = 0; i < data.length; i += 4) { const n = (i * 7919) % 61; data[i] = 90 + n; data[i + 1] = 40 + n; data[i + 2] = 30 + (n >> 1); data[i + 3] = 255; }
  for (const { text, x, y, h } of list) {
    let at = x;
    for (const ch of text) {
      const g = D.GLYPHS.find((k) => k.ch === ch), w = g.step * h, from = y - h + D.TOP * h, high = (D.BOTTOM - D.TOP) * h;
      const inside = g.bits ? { x: at + g.left * h, y: y - g.tall * h, w: g.tall * h * g.ratio, h: g.tall * h, bits: g.bits, W: D.W, H: D.H } : { x: at, y: from, w, h: high, bits: g.cell, W: D.CW, H: D.CH };
      for (let v = Math.floor(inside.y); v < inside.y + inside.h; v++) for (let u = Math.floor(inside.x); u < inside.x + inside.w; u++) {
        const i = Math.floor(((u + 0.5 - inside.x) / inside.w) * inside.W), j = Math.floor(((v + 0.5 - inside.y) / inside.h) * inside.H);
        if (i < 0 || j < 0 || i >= inside.W || j >= inside.H || Number(inside.bits[j * inside.W + i]) < 5) continue;
        const p = (v * W + u) * 4; data[p] = 255; data[p + 1] = 252; data[p + 2] = 190;
      }
      at += w;
    }
  }
  return { data, width: W, height: tall };
}
const texts = ['1,961M', '45.0M', '325B', '10.0T', '8,604k', '9,957B'];
const seen = R.readNumbers(picture(texts.map((text, i) => ({ text, x: 40 + (i % 3) * 280, y: 120 + Math.floor(i / 3) * 170, h: i % 2 ? 42 : 27 }))), H);
assert.deepEqual(seen.map((n) => n.text).sort(), [...texts].sort());
assert.deepEqual(R.readNumbers(picture([]), H), []);
assert.equal(R.valueOf('10.0T'), 1e13);
assert.equal(R.valueOf('1,961M'), 1961e6);
for (const no of ['1961M', '0.0T', '12B', '45.0', '067B']) assert.equal(R.valueOf(no), null, no);

// ---- life bar ----
function top(share) {
  const w = 2500, h = 126, data = new Uint8ClampedArray(w * h * 4), x0 = 919, x1 = 1581;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, bar = y >= 40 && y < 60 && x >= x0 && x < x1;
    // full, then the pale trail of what was just lost, then empty
    data.set(!bar ? [40, 30, 30, 255] : x < x0 + share * (x1 - x0) ? [225, 25, 115, 255] : x < x0 + (share + 0.05) * (x1 - x0) ? [135, 60, 115, 255] : [50, 38, 110, 255], i);
  }
  return { data, width: w, height: h };
}
const bar = R.findBar(top(0.9), H);
assert.ok(bar && Math.abs(bar.x0 - 919) <= 1 && Math.abs(bar.x1 - 1581) <= 1 && bar.y0 >= 40 && bar.y1 <= 60);
for (const p of [1, 0.63, 0.1]) {
  const img = top(p), w = bar.x1 - bar.x0, h = bar.y1 - bar.y0, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) data.set(img.data.subarray(((bar.y0 + y) * img.width + bar.x0) * 4, ((bar.y0 + y) * img.width + bar.x1) * 4), y * w * 4);
  assert.ok(Math.abs(R.readBar({ data, width: w, height: h }) - p) < 0.01, `bar at ${p}`);
}
assert.equal(R.findBar({ data: new Uint8ClampedArray(2500 * 126 * 4), width: 2500, height: 126 }, H), null);

// ---- a fight: a boss with 90T, small hits nobody reads, two big ones, then the dummy gets its life back ----
const LIFE = 90e12, big = [[5, 10e12, '10.0T'], [8, 9.957e12, '9,957B']], frames = [];
for (let i = 0; i < 20 * 15; i++) {
  const t = i / 20, lost = Math.min(t, 10) * 0.5e12 + big.filter((b) => t >= b[0]).reduce((a, b) => a + b[1], 0);
  const numbers = big.filter(([at]) => t >= at + 0.1 && t < at + 1).map(([at, v, text]) => ({ text, v, x: 0.5, y: 0.3 - (t - at) * 0.02, h: 0.03, like: 0.9 }));
  if (i === 104) numbers[0] = { ...numbers[0], text: '0.0T'.replace('0.0', '18.0'), v: 18e12, like: 0.7 }; // one misreading
  if (i === 50) numbers.push({ text: '777B', v: 777e9, x: 0.1, y: 0.1, h: 0.03, like: 0.9 }); // seen once only
  frames.push({ t, bar: t > 13 ? 1 : i % 37 === 5 ? 0.2 : 1 - lost / LIFE, numbers });
}
const r = F.report(frames);
assert.deepEqual(r.top.map((h) => h.text), ['10.0T', '9,957B']);
assert.ok(Math.abs(r.life / LIFE - 1) < 0.03, `life ${r.life}`);
assert.ok(Math.abs(r.total / 24.957e12 - 1) < 0.05, `total ${r.total}`);
assert.ok(Math.abs(r.dps / 2.5e12 - 1) < 0.1, `dps ${r.dps}`);
assert.equal(F.report(frames, 45e12).life, 45e12);
// without a bar, only the numbers; without anything, nothing
const none = F.report(frames.map((f) => ({ ...f, bar: null })));
assert.equal(none.bar, null); assert.equal(none.total ?? null, null); assert.equal(none.read.n, 2);
assert.equal(F.report([]).read.n, 0);

// ---- amounts ----
for (const [v, s] of [[8.69e13, '86.9T'], [9.957e12, '10.0T'], [1.961e9, '2.0B'], [3.25e11, '325B'], [950, '950']]) assert.equal(F.short(v), s);
for (const [s, v] of [['90T', 9e13], ['90,5 t', 9.05e13], ['1,200B', 1.2e12], ['850 b', 8.5e11], ['abc', null], ['', null], ['0', null]]) assert.equal(F.amount(s), v, s);

console.log('fight tests passed');
