/*
 * Turns a game screenshot into tree or board choices (main process): the readers find the nodes, OCR reads
 * the "n/15" written under the chosen ones.
 */
const { nativeImage } = require('electron');
const OCR = require('./ocr.js');
const Db = require('./treedb.js');
const Trees = require('./treeread.js');
const Boards = require('./boardread.js');

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));
/** kind: 'skills' | 'merc' | 'season'; which: the class or mercenary. */
function treeOf(kind, which) {
  if (kind === 'skills') return has(Db.CLASSES, which) ? Db.CLASSES[which].tree : null;
  if (kind === 'merc') return has(Db.MERCS, which) ? Db.MERCS[which].tree : null;
  return kind === 'season' ? Db.SEASON.tree : null;
}

const jpeg = (img, h) => `data:image/jpeg;base64,${(img.getSize().height > h ? img.resize({ height: h, quality: 'best' }) : img).toJPEG(82).toString('base64')}`;
const crop = (img, r) => {
  const { width, height } = img.getSize();
  const x = Math.max(0, Math.min(width - 4, Math.round(r.x))), y = Math.max(0, Math.min(height - 4, Math.round(r.y)));
  return img.crop({ x, y, width: Math.max(4, Math.min(width - x, Math.round(r.w))), height: Math.max(4, Math.min(height - y, Math.round(r.h))) });
};

// White or blue digits on a black label -> black on white, enlarged
async function readRank(img, r, max, cache) {
  const c = crop(img, r);
  const s = c.getSize();
  const big = c.resize({ width: Math.round(s.width * (72 / s.height)), height: 72, quality: 'best' });
  // the digits can be white, grey or pale blue: when one contrast gives nothing, the next one is tried
  for (const gain of [4, 2.2, 7]) {
    const n = rankIn((await OCR.readValue(digits(big, gain, r.i), cache, '0123456789/', '7')).text, max);
    if (n) return n;
  }
  return null;
}
function rankIn(text, max) {
  const t = text.replace(/\s/g, '');
  const m = t.match(new RegExp(`(\\d{1,2})/${max}`)) || t.match(new RegExp(`^(\\d{1,2})[/17]?${max}$`));
  const n = m ? Number(m[1]) : null;
  return n && n <= 60 ? n : null; // ranks from gear can go past the maximum
}
// Black digits on a white page, with a margin around them: OCR misses those that touch the edge
function digits(big, gain, name) {
  const { width, height } = big.getSize();
  const px = big.toBitmap();
  const M = 14, W = width + 2 * M, H = height + 2 * M;
  const page = Buffer.alloc(W * H * 4, 255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const lo = Math.min(px[i], px[i + 1], px[i + 2]); // the red frame and coloured icons vanish, white and pale blue stay
    page.fill(255 - Math.max(0, Math.min(255, (lo - 70) * gain)), ((y + M) * W + x + M) * 4, ((y + M) * W + x + M) * 4 + 3);
  }
  const out = nativeImage.createFromBitmap(page, { width: W, height: H }).toPNG();
  if (process.env.D4_OCR_DEBUG) require('fs').writeFileSync(`${process.env.D4_OCR_DEBUG}/rank-${name}-${gain}.png`, out);
  return out;
}

/** area: the part of the screen the player framed, as shares of it (the whole screen without it). */
async function readTree(img, kind, which, cache, area) {
  const tree = treeOf(kind, which);
  if (!tree) return { error: 'tree' };
  const { width, height } = img.getSize();
  const r = Trees.readTree(img.toBitmap(), width, height, tree, kind, area);
  // the part of the screen with the tree, at full size: the simulator takes the icons of the choices from it
  const v = kind === 'skills' ? Trees.VIEWS.skills.clip : { x0: Math.max(0, 1 - (0.645 * height) / width), x1: 1, y0: 0, y1: 1 };
  const box = { x: Math.round(v.x0 * width), y: Math.round(v.y0 * height), w: Math.round((v.x1 - v.x0) * width), h: Math.round((v.y1 - v.y0) * height) };
  const image = jpeg(crop(img, box), 2200);
  if (!r || r.fit < 0.12 || !r.seen.length) return { found: false, image };
  const picks = {}, unsure = [];
  for (const i of r.on) picks[i] = 1;
  for (const q of r.ranks) {
    let n = null;
    try { n = await readRank(img, q, tree.nodes[q.i].m, cache); } catch (e) { console.error('rank not read', e.message); }
    if (n) picks[q.i] = kind === 'skills' ? n : Math.min(n, tree.nodes[q.i].m); else unsure.push(q.i);
  }
  const f = Math.min(1, 2200 / box.h); // a very high screen: the picture is kept smaller
  const map = { x: (r.map.x - box.x) * f, y: (r.map.y - box.y) * f, kx: r.map.kx * f, ky: r.map.ky * f, k: r.map.k * f };
  return { found: true, picks, seen: r.seen, unsure, fit: r.fit, image, map: { ...map, roots: r.roots, on: r.on } };
}

// Blackens what is outside the area. A little is kept around it: a board's frame can be right on its edge.
function masked(img, area) {
  const { width, height } = img.getSize();
  const px = img.toBitmap();
  if (!area) return px;
  const pad = 0.012 * height;
  const x0 = Math.max(0, Math.round(area.x * width - pad)), x1 = Math.min(width, Math.round((area.x + area.w) * width + pad));
  const y0 = Math.max(0, Math.round(area.y * height - pad)), y1 = Math.min(height, Math.round((area.y + area.h) * height + pad));
  const out = Buffer.alloc(px.length);
  for (let y = y0; y < y1; y++) px.copy(out, (y * width + x0) * 4, (y * width + x0) * 4, (y * width + x1) * 4);
  return out;
}

function readBoard(img, cls, area) {
  const { width, height } = img.getSize();
  if (!has(Db.CLASSES, cls)) return { error: 'tree' };
  const r = Boards.readBoard(masked(img, area), width, height, Db.CLASSES[cls].boards, Db.NODES);
  if (!r) return { found: false, image: jpeg(img, 1500) }; // kept large: the player can still say which board it is
  const pad = r.box.side * 0.02;
  const x = Math.max(0, Math.round(r.box.x - pad)), y = Math.max(0, Math.round(r.box.y - pad)), side = r.box.side + 2 * pad;
  const f = Math.min(1, 1500 / side);
  return { found: true, board: r.board, rot: r.rot, on: r.on, sure: r.sure, image: jpeg(crop(img, { x, y, w: side, h: side }), 1500), map: { x: (r.box.x - x) * f, y: (r.box.y - y) * f, side: r.box.side * f, rot: r.rot, board: r.board, on: r.on } };
}

/**
 * Reads a kept picture again, knowing which board it shows: how it is turned and what is bought on it.
 * map: what was known about the picture, null when no board had been recognised. -> { found, rot, on, map }
 */
function readBoardAs(img, cls, id, map) {
  const { width, height } = img.getSize();
  const boards = has(Db.CLASSES, cls) ? Db.CLASSES[cls].boards.filter((b) => b.id === id) : [];
  if (!boards.length) return { error: 'tree' };
  const frame = map && map.side ? { x: map.x, y: map.y, side: map.side } : null;
  const r = Boards.readBoard(img.toBitmap(), width, height, boards, Db.NODES, { frame, sure: true });
  return r ? { found: true, rot: r.rot, on: r.on, sure: r.sure, map: { ...r.box, rot: r.rot, board: id, on: r.on } } : { found: false };
}

module.exports = { readTree, readBoard, readBoardAs, treeOf };
