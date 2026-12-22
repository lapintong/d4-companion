/*
 * Reads a node tree (skill tree, mercenary, seasonal) from a screenshot: raw BGRA pixels in, plain object out.
 *
 * The tree's layout is known (treedb), so the picture only has to say where it is: the reader slides the known
 * node positions over the picture until they all fall on something that looks like a node. A chosen node then has
 * a pure red ring. The skill tree is taller than the screen: each capture tells what it could see.
 */
// Per view: pixels per layout unit at a screen height of 1440, which way y goes, node sizes, and what hides the tree
const VIEWS = {
  skills: { sx: 0.1003, sy: 0.1868, up: 1, size: { skill: 30, mod: 21, pass: 21, small: 14, root: 60 }, free: true, clip: { x0: 0.2, x1: 0.8, y0: 0.07, y1: 0.945 }, hidden: [{ x0: 0.36, x1: 0.635, y0: 0.895, y1: 1 }, { x0: 0, x1: 0.18, y0: 0, y1: 0.22 }, { x0: 0.77, x1: 1, y0: 0, y1: 0.14 }] },
  merc: { sx: 0.1252, sy: 0.2295, up: 1, size: { skill: 47, pass: 38, root: 55 }, anchor: { x: -458, y: 747 } },
  season: { sx: 0.1237, sy: 0.2335, up: -1, size: { skill: 40, pass: 40, root: 50 }, anchor: { x: -456, y: 819 } },
};

const sizeOf = (v, n) => (n.t === 'mod' ? (n.big ? v.size.mod : v.size.small) : v.size[n.t]) || 0;

/** Choices that change a skill (three at a time) are drawn as big diamonds, the others as small rounds. */
function bigMods(tree) {
  const n = {};
  for (const x of tree.nodes) if (x.t === 'mod' && x.g) n[x.g] = (n[x.g] || 0) + 1;
  return new Set(tree.nodes.map((x, i) => (x.t === 'mod' && n[x.g] >= 3 ? i : -1)).filter((i) => i >= 0));
}

/** Small picture of "how much this looks like a node": bright or coloured, unlike the dull background. */
function interest(px, w, h, step) {
  const W = Math.floor(w / step), H = Math.floor(h / step);
  const sum = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      let v = 0;
      for (let k = 0; k < 4; k++) {
        const i = ((y * step + ((k >> 1) * step >> 1)) * w + x * step + ((k & 1) * step >> 1)) * 4;
        const b = px[i], g = px[i + 1], r = px[i + 2];
        const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
        v += Math.min(1, Math.max(0, hi - 75) / 90 + Math.max(0, hi - lo - 35) / 90);
      }
      row += v / 4;
      sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row;
    }
  }
  return {
    W, H,
    box(cx, cy, r) {
      const a = Math.max(0, Math.round(cx - r)), b = Math.max(0, Math.round(cy - r)), c = Math.min(W, Math.round(cx + r) + 1), d = Math.min(H, Math.round(cy + r) + 1);
      if (c <= a || d <= b) return 0;
      return (sum[d * (W + 1) + c] - sum[b * (W + 1) + c] - sum[d * (W + 1) + a] + sum[b * (W + 1) + a]) / ((c - a) * (d - b));
    },
  };
}

function place(px, w, h, tree, v) {
  const step = Math.max(2, Math.round(h / 360));
  const map = interest(px, w, h, step);
  const big = bigMods(tree);
  const nodes = tree.nodes.map((n, i) => ({ ...n, i, big: big.has(i) }));
  const keys = nodes.filter((n) => n.t === 'skill' || n.t === 'pass' || n.big);
  const k0 = h / 1440 / step;
  const c = v.clip || { x0: 1 - 0.64 * h / w, x1: 1, y0: 0.05, y1: 0.97 };
  const X0 = c.x0 * map.W, X1 = c.x1 * map.W, Y0 = c.y0 * map.H, Y1 = c.y1 * map.H;
  // how well the layout fits when its origin is at (tx, ty) and it is drawn `z` times the usual size
  const fit = (tx, ty, z, list) => {
    let s = 0, n = 0;
    for (const p of list) {
      const x = tx + p.x * v.sx * k0 * z, y = ty + v.up * p.y * v.sy * k0 * z;
      if (x < X0 || x > X1 || y < Y0 || y > Y1) continue;
      const r = sizeOf(v, p) * k0 * z;
      // inside the node against the same distance outside it
      const out = (map.box(x - 2.1 * r, y, r * 0.5) + map.box(x + 2.1 * r, y, r * 0.5) + map.box(x, y - 2.1 * r, r * 0.5) + map.box(x, y + 2.1 * r, r * 0.5)) / 4;
      s += Math.min(0.6, map.box(x, y, r * 0.62)) - out;
      n++;
    }
    return n < Math.min(8, list.length * 0.8) ? -1 : s / Math.sqrt(n);
  };
  let best = { s: -1 };
  const tryAt = (tx, ty, z, list) => { const s = fit(tx, ty, z, list); if (s > best.s) best = { s, tx, ty, z }; };
  if (v.free) {
    const ys = nodes.map((p) => p.y * v.sy * k0);
    const lo = Math.min(...ys), hi = Math.max(...ys);
    const scan = (z) => { for (let tx = 0.38 * map.W; tx <= 0.62 * map.W; tx += 2) for (let ty = Y0 + 40 - hi * z; ty <= Y1 - 40 - lo * z; ty += 2) tryAt(tx, ty, z, keys); };
    scan(1);
    if (best.s < 0.2 * Math.sqrt(40)) for (const z of [0.5, 0.56, 0.63, 0.7, 0.76, 0.82, 0.88, 0.94, 1.07, 1.15, 1.24, 1.34]) scan(z);
  } else {
    const ox = map.W + v.anchor.x * k0, oy = v.anchor.y * k0;
    for (let tx = ox - 14; tx <= ox + 14; tx++) for (let ty = oy - 14; ty <= oy + 14; ty++) for (const z of [0.97, 1, 1.03]) tryAt(tx, ty, z, keys);
  }
  if (best.s <= 0) return null;
  for (const [d, dz] of [[1.5, 0.02], [0.6, 0.008], [0.25, 0.003]]) {
    const b = { ...best };
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let q = -3; q <= 3; q++) tryAt(b.tx + i * d, b.ty + j * d, b.z + q * dz, keys);
  }
  const n = keys.length;
  return { tx: best.tx * step, ty: best.ty * step, z: best.z, score: best.s / Math.sqrt(n), k: h / 1440, nodes };
}

/** Share of pure red in the ring around a node. */
function redRing(px, w, h, cx, cy, r) {
  let red = 0, n = 0;
  const s = Math.max(1, r / 22);
  for (let dy = -r * 1.15; dy <= r * 1.15; dy += s) for (let dx = -r * 1.15; dx <= r * 1.15; dx += s) {
    const d = Math.max(Math.hypot(dx, dy) / 1.15, Math.max(Math.abs(dx), Math.abs(dy))) / r;
    if (d < 0.6 || d > 1) continue;
    const X = Math.round(cx + dx), Y = Math.round(cy + dy);
    if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const i = (Y * w + X) * 4;
    n++;
    if (px[i + 2] > 125 && px[i + 2] > 3 * px[i + 1] && px[i + 2] > 3 * px[i]) red++;
  }
  return n ? red / n : 0;
}

/** -> { seen: [node index], on: [node index], ranks: [{ i, x, y, w, h }] (where "n/15" is written), fit } or null
 *  area: part of the screen to take into account, as shares of it; nodes outside it are left as they were */
function readTree(px, w, h, tree, view, area) {
  const v = VIEWS[view];
  const p = place(px, w, h, tree, v);
  if (!p) return null;
  const k = p.k * p.z;
  const seen = [], on = [], ranks = [], debug = [], roots = [];
  const c = { ...(v.clip || { x0: 0, x1: 1, y0: 0.03, y1: 0.97 }) };
  if (area) { c.x0 = Math.max(c.x0, area.x); c.x1 = Math.min(c.x1, area.x + area.w); c.y0 = Math.max(c.y0, area.y); c.y1 = Math.min(c.y1, area.y + area.h); }
  for (const n of p.nodes) {
    if (n.t === 'dot') continue;
    const x = p.tx + n.x * v.sx * k, y = p.ty + v.up * n.y * v.sy * k, r = sizeOf(v, n) * k;
    if (x - r < c.x0 * w || x + r > c.x1 * w || y - r < c.y0 * h || y + r > c.y1 * h) continue;
    if ((v.hidden || []).some((b) => x + r > b.x0 * w && x - r < b.x1 * w && y + r > b.y0 * h && y - r < b.y1 * h)) continue;
    if (n.t === 'root') { roots.push(n.i); continue; }
    const red = redRing(px, w, h, x, y, r);
    seen.push(n.i);
    debug.push([n.i, Math.round(x), Math.round(y), +red.toFixed(3)]);
    if (red < 0.03) continue;
    on.push(n.i);
    if (n.m > 1) ranks.push(view === 'season' ? { i: n.i, x: x - 8 * k, y: y + 38 * k, w: 78 * k, h: 34 * k } : { i: n.i, x: x - 15 * k, y: y + 28 * k, w: 54 * k, h: 24 * k });
  }
  return { seen, on, ranks, roots, map: { x: p.tx, y: p.ty, kx: v.sx * k, ky: v.up * v.sy * k, k }, fit: p.score, at: { x: p.tx, y: p.ty, z: p.z }, debug };
}

module.exports = { VIEWS, readTree, bigMods };
