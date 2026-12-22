/*
 * Finds the game's stats panel on a screenshot and reads its rows (main process). The panel opens beside the
 * character page, but nothing here depends on where: its rows are looked for by name.
 *  1. The whole area is read once, roughly, to find the column of names.
 *  2. That column and the one of the values are read again, enlarged, and joined by height.
 *  3. Each value is read a third time alone, with digits only: that settles what the texture blurs.
 * Rows that fade out at the top and bottom of the panel are left out: the next picture shows them whole.
 */
const { nativeImage } = require('electron');
const OCR = require('./ocr.js');
const S = require('./sheetstats.js');
const { cropTo, ink, jpeg, areaOf, debug } = require('./gearcapture.js');
const { area: usual } = require('./capturetargets.js');

const DEBUG = process.env.D4_OCR_DEBUG;
// distances from the left edge of the names, as shares of the screen's height
const PANEL = { left: 0.022, right: 0.29 }, NAMES = { from: 0.006, to: 0.183 }, VALUES = { from: 0.192, to: 0.274 };
const ROW = 0.0378;
const BRIGHT = 120; // a value whose brightest points are under this is fading out
const PAGE = /^(Strength|Intelligence|Willpower|Dexterity|Toughness|Base Weapon Damage)$/; // the character page has these too

const middle = (b) => (b.y0 + b.y1) / 2;
const bare = (words) => { const w = [...words]; while (w.length && !/\p{L}{2}/u.test(w[w.length - 1].text)) w.pop(); while (w.length && !/\p{L}{2}/u.test(w[0].text)) w.shift(); return w; };

/** Rows recognised on a rough reading -> left edge of the panel's names, or null. */
function column(lines, H) {
  const hits = [];
  for (const l of lines) {
    const w = bare(l.words && l.words.length ? l.words : [{ text: l.text, bbox: l.bbox }]);
    const k = w.length && S.identify(w.map((x) => x.text).join(' '));
    if (k) hits.push({ x: w[0].bbox.x0, name: k.en });
  }
  const groups = hits.map((h) => hits.filter((o) => Math.abs(o.x - h.x) < 0.006 * H));
  const top = groups.filter((g) => g.length >= 2 && g.some((h) => !PAGE.test(h.name))).sort((a, b) => b.length - a.length)[0];
  if (!top) return null;
  const xs = top.map((h) => h.x).sort((a, b) => a - b);
  return xs[xs.length >> 1];
}

/** Joins each name to the value at its height. A long name takes two lines around its value. */
function join(names, values, H) {
  const rows = values.map((v) => ({ y: middle(v.bbox), value: v.text, bbox: v.bbox, names: [], sure: v.confidence > 60 }));
  const heads = [];
  for (const n of [...names].sort((a, b) => a.bbox.y0 - b.bbox.y0)) {
    const y = middle(n.bbox), row = [...rows].sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
    if (row && Math.abs(row.y - y) < 0.48 * ROW * H) row.names.push(n); else heads.push({ y, label: n.text, value: '' });
  }
  return [...heads, ...rows.filter((r) => r.names.length).map((r) => ({ y: r.y, label: r.names.map((n) => n.text).join(' '), value: r.value, bbox: r.bbox, sure: r.sure && r.names.every((n) => n.confidence > 70) }))].sort((a, b) => a.y - b.y);
}

/** The row under the mouse has a bright frame, which hides its text from the reader: long bright lines are wiped. */
function noFrame(im, h) {
  const { width, height, bright } = im, px = im.img.toBitmap(), pad = Math.round(0.0025 * h);
  let any = false;
  const wipe = (x, y) => { const i = (y * width + x) * 4; px[i] = px[i + 1] = px[i + 2] = 255; bright[y * width + x] = 0; };
  const lines = [];
  for (let y = 0; y < height; y++) {
    let n = 0;
    for (let x = 0; x < width; x++) if (bright[y * width + x] > 140) n++;
    if (n > 0.7 * width) lines.push(y);
  }
  for (const y of lines) for (let j = Math.max(0, y - pad); j <= Math.min(height - 1, y + pad); j++) for (let x = 0; x < width; x++) { wipe(x, j); any = true; }
  return any ? { ...im, img: nativeImage.createFromBitmap(px, { width, height }) } : im;
}

/** area: the part of the screen to look in, as shares of it. -> { found, rows, seen, image } */
async function readSheet(img, cache, area = null) {
  const { width, height: H } = img.getSize();
  const a = area || usual('stats', width / H);
  const zone = cropTo(img, a.x * width, a.y * H, (a.x + a.w) * width, (a.y + a.h) * H);
  const k0 = Math.min(2, Math.max(1, 1500 / H));
  const rough = ink(zone.img, k0);
  debug('sheet-search', rough.img);
  let x = null;
  for (const psm of ['11', '6']) {
    const lines = await OCR.readLines(rough.img.toPNG(), cache, psm);
    if (DEBUG) console.log('sheet search', psm, lines.map((l) => `${l.bbox.x0}:${l.text}`).join(' | '));
    x = column(lines, H * k0);
    if (x !== null) break;
  }
  if (x === null) return { found: false, rows: {}, seen: [], image: jpeg(areaOf(img, a), 900) };
  x = zone.x + x / k0;

  const k = Math.min(3, Math.max(1.2, 2900 / H)), y0 = zone.y, y1 = zone.y + zone.img.getSize().height;
  const read = async (from, to, name) => {
    const c = cropTo(img, x + from * H, y0, x + to * H, y1), im = noFrame(ink(c.img, k), H * k);
    debug(name, im.img);
    const lines = (await OCR.readLines(im.img.toPNG(), cache, '6')).map((l) => ({ ...l, bbox: { x0: l.bbox.x0, x1: l.bbox.x1, y0: l.bbox.y0, y1: l.bbox.y1 } }));
    return { im, lines };
  };
  const names = await read(-NAMES.from, NAMES.to, 'sheet-names');
  const values = await read(VALUES.from, VALUES.to, 'sheet-values');
  const h = H * k;
  const text = names.lines.map((l) => ({ text: bare(l.words).map((w) => w.text).join(' '), bbox: l.bbox, confidence: l.confidence })).filter((l) => l.text);
  const numbers = values.lines.filter((l) => /\d/.test(l.text) && l.bbox.y1 - l.bbox.y0 < ROW * h);
  // how bright the value is: the panel fades its first and last rows
  const light = (b) => {
    const px = [];
    for (let y = Math.max(0, b.y0); y < Math.min(values.im.height, b.y1); y += 2) for (let i = Math.max(0, b.x0); i < Math.min(values.im.width, b.x1); i += 2) px.push(values.im.bright[y * values.im.width + i]);
    px.sort((p, q) => q - p);
    return px[Math.floor(px.length * 0.05)] || 0;
  };
  const rows = join(text, numbers, h).filter((r) => !r.value || light(r.bbox) >= BRIGHT);
  for (const r of rows) {
    const known = r.value && S.identify(r.label);
    if (!known || r.bbox.x1 - r.bbox.x0 < 4) continue;
    const pad = 0.004 * h, c = cropTo(values.im.img, r.bbox.x0 - 2 * pad, r.bbox.y0 - pad, r.bbox.x1 + 2 * pad, r.bbox.y1 + pad);
    const alone = await OCR.readValue(c.img.toPNG(), cache, '0123456789.,%', '7');
    const same = (t) => t.replace(/\D/g, '');
    if (DEBUG) console.log('row', r.label, '=', r.value, '/', alone.text, Math.round(alone.confidence), light(r.bbox));
    // read twice the same way, or the reading that is written like a number of the panel
    if (same(alone.text) !== same(r.value) && wellMade(alone.text) && (!wellMade(r.value) || alone.confidence > 80)) r.value = alone.text;
  }
  const res = S.parse(rows);
  const found = Object.keys(res.rows).length > 0;
  return { found, ...res, image: jpeg(cropTo(img, x - PANEL.left * H, y0, x + PANEL.right * H, y1).img, 1100) };
}
/** "433,925", "1.20", "3 459,6 %": digits by three, and at most two after the point. */
const wellMade = (t) => /^\d{1,3}(?:[.,\s\u00a0\u202f]\d{3})*(?:[.,]\d{1,2})?\s?%?$/.test(t.trim());

module.exports = { readSheet, column, join, wellMade };
