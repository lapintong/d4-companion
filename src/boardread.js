/*
 * Reads a Paragon board from a screenshot (main process, no Electron needed: raw BGRA pixels in, plain object out).
 *
 * A board is a square of 21 x 21 cells with a glowing red frame. The frame gives its place and size whatever the
 * zoom; which cells hold a node, and of what colour, tells which board it is and how it is turned; and nodes that
 * have been bought are bright inside a red ring, the others are dimmed.
 */
const N = 21;
/** Cell index of a board turned clockwise by `rot` quarter turns, for the cell at (x, y) on the screen. */
function unturn(x, y, rot) {
  for (let i = 0; i < (rot & 3); i++) [x, y] = [y, N - 1 - x];
  return y * N + x;
}

// ---- the frame ----
function frames(px, w, h) {
  const step = Math.max(1, Math.round(h / 720)); // about 720 rows are enough to find lines
  const W = Math.floor(w / step), H = Math.floor(h / step);
  const red = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = 0;
    for (let k = 0; k < step; k++) { // thin lines must survive the reduction
      const i = ((y * step + k) * w + x * step + k) * 4;
      const r = px[i + 2], o = Math.max(px[i + 1] * 1.0, px[i] * 1.6);
      if (r > 95 && r > 1.7 * o) best = 1;
    }
    red[y * W + x] = best;
  }
  // running sums, to know how red any stretch of line is
  const sumX = new Uint32Array((W + 1) * H), sumY = new Uint32Array(W * (H + 1));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    sumX[y * (W + 1) + x + 1] = sumX[y * (W + 1) + x] + red[y * W + x];
    sumY[(y + 1) * W + x] = sumY[y * W + x] + red[y * W + x];
  }
  const across = (y, a, b) => (y < 0 || y >= H ? 0 : (sumX[y * (W + 1) + b] - sumX[y * (W + 1) + a]) / (b - a));
  const down = (x, a, b) => (x < 0 || x >= W ? 0 : (sumY[b * W + x] - sumY[a * W + x]) / (b - a));
  const top = Math.round(H * 0.07), bottom = Math.round(H * 0.94);
  // positions where a long red line runs somewhere on the screen
  const peaks = (n, f) => {
    const v = Array.from({ length: n }, (_, i) => f(i));
    return v.map((s, i) => [i, s]).filter(([i, s]) => s > 0.2 && s >= Math.max(v[i - 1] || 0, v[i - 2] || 0) && s >= Math.max(v[i + 1] || 0, v[i + 2] || 0)).sort((a, b) => b[1] - a[1]).slice(0, 24).map((p) => p[0]);
  };
  const third = Math.round(H * 0.28);
  const best = (len, f) => { let m = 0; for (let a = 0; a + third <= len; a += Math.round(third / 4)) m = Math.max(m, f(a, a + third)); return m; };
  const xs = peaks(W, (x) => best(bottom - top, (a, b) => down(x, top + a, top + b)));
  const ys = peaks(H, (y) => best(W, (a, b) => across(y, a, b)));
  const near = (f, i, a, b) => Math.max(f(i - 1, a, b), f(i, a, b), f(i + 1, a, b), f(i - 2, a, b), f(i + 2, a, b));
  const found = [];
  for (const x0 of xs) for (const x1 of xs) {
    const side = x1 - x0;
    if (side < 0.3 * H || side > 1.02 * H) continue;
    for (const y0 of ys) for (const y1 of ys) {
      if (Math.abs(y1 - y0 - side) > 0.02 * side) continue;
      const a = Math.max(0, y0), b = Math.min(H, y1);
      const edges = [near(down, x0, a, b), near(down, x1, a, b), near(across, y0, x0, x1), near(across, y1, x0, x1)];
      const score = edges.reduce((s, e) => s + e, 0) / 4;
      if (Math.min(...edges) > 0.15) found.push({ x: x0 * step, y: y0 * step, side: ((side + y1 - y0) / 2) * step, score });
    }
  }
  found.sort((a, b) => b.score - a.score);
  // one frame per place: lines have a thickness
  return found.filter((f, i) => !found.slice(0, i).some((g) => Math.abs(g.x - f.x) + Math.abs(g.y - f.y) + Math.abs(g.side - f.side) < 0.06 * f.side)).slice(0, 6);
}

// ---- the cells ----
const pct = (a, p) => { a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
function look(px, w, h, f) {
  const p = f.side / N;
  const cells = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = f.x + (x + 0.5) * p, cy = f.y + (y + 0.5) * p;
    const lum = [];
    let r = 0, g = 0, b = 0, n = 0, ringRed = 0, ringN = 0;
    const R = 0.44 * p, s = Math.max(1, p / 36);
    for (let dy = -R; dy <= R; dy += s) for (let dx = -R; dx <= R; dx += s) {
      const X = Math.round(cx + dx), Y = Math.round(cy + dy);
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const i = (Y * w + X) * 4, d = Math.hypot(dx, dy) / p;
      const B = px[i], G = px[i + 1], Rr = px[i + 2];
      if (d < 0.3) { lum.push(Math.max(G, B)); r += Rr; g += G; b += B; n++; } else if (d > 0.33 && d < 0.43) { ringN++; if (Rr > 70 && Rr > 2 * Math.max(G, B)) ringRed++; }
    }
    cells.push(n > 20 ? { lit: pct(lum, 0.93), mid: pct(lum, 0.5), r: r / n, g: g / n, b: b / n, ring: ringN ? ringRed / ringN : 0 } : null);
  }
  return cells;
}

/** Two groups of values -> the value that separates them best. */
function split(values) {
  const v = [...values].sort((a, b) => a - b);
  let best = [Infinity, 0];
  const total = v.reduce((s, x) => s + x, 0);
  let left = 0;
  for (let i = 1; i < v.length; i++) {
    left += v[i - 1];
    const a = left / i, b = (total - left) / (v.length - i);
    const between = -i * (v.length - i) * (a - b) ** 2;
    if (between < best[0]) best = [between, (v[i - 1] + v[i]) / 2, a, b];
  }
  return { at: best[1], low: best[2], high: best[3] };
}

const HUE = (c) => {
  if (c.b > 1.25 * c.r && c.b > 1.12 * c.g) return 'm';
  if (c.r > 1.25 * c.b && c.g > 1.25 * c.b) return 'r';
  if (c.r > 1.5 * c.g) return 'x'; // red or orange: a glyph, a legendary node, or the red shade around a glyph
  return 'n';
};

/**
 * -> { board, rot, on: [cell indexes of the board as defined], sure (0..1), box } or null.
 * `boards` and `nodes` are treedb's. Only fully visible boards can be read.
 * opt.frame: where the board is, when it is known already. opt.sure: the player says that it is one of `boards`.
 */
function readBoard(px, w, h, boards, nodes, opt = {}) {
  let best = null;
  for (const f of opt.frame ? [{ ...opt.frame }] : frames(px, w, h)) {
    // zoomed out, the neighbours are whole too: the player centres the one that is wanted
    const away = Math.hypot(f.x + f.side / 2 - w / 2, f.y + f.side / 2 - h / 2) / h;
    const cells = look(px, w, h, f);
    const seen = cells.filter(Boolean);
    if (seen.length < N * N * 0.8) continue;
    const cut = split(seen.map((c) => Math.min(c.lit, 120))); // an empty cell is dark, whatever is around it
    const has = cells.map((c) => c && c.lit > cut.at);
    for (const b of boards) for (let rot = 0; rot < 4; rot++) {
      let s = 0, n = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const c = cells[y * N + x];
        if (!c) continue;
        const id = b.cells[unturn(x, y, rot)];
        const node = id && nodes[id];
        const full = has[y * N + x];
        if (!node && !full) continue; // empty and expected empty: says little
        n++;
        if (!node !== !full) { s -= 1; continue; }
        const hue = HUE(c);
        s += node.r === hue ? 1 : (node.r === 'm' && hue === 'n') || (node.r === 'n' && hue === 'm') || (hue === 'r' && 'nm'.includes(node.r)) ? 0.1 : 0.6;
      }
      const fit = s / n, score = fit - 0.5 * away;
      if (!best || score > best.score) best = { second: best && best.b !== b ? best.score : best ? best.second : -1, score, fit, b, rot, f, cells };
      else if (best.b !== b && score > best.second) best.second = score;
    }
  }
  if (!best || best.fit < (opt.sure ? 0.35 : 0.55)) return null;
  // bought or not: bright and ringed in red
  const judge = (cells) => {
    const mine = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = unturn(x, y, best.rot); if (best.b.cells[i] && cells[y * N + x]) mine.push({ i, c: cells[y * N + x] }); }
    const lit = split(mine.map((m) => m.c.lit));
    const spread = lit.high - lit.low > 45;
    const v = mine.map((m) => (spread ? (m.c.lit - lit.at) / (lit.high - lit.low) : 0) + (m.c.ring - 0.3) * 1.2);
    return { on: mine.filter((_m, k) => v[k] > 0).map((m) => m.i).sort((a, b) => a - b), clear: v.reduce((t, x) => t + Math.min(0.6, Math.abs(x)), 0) / v.length };
  };
  // the frame is found to within a few pixels: keep the position where the choice is clearest
  let got = judge(best.cells);
  for (const step of [best.f.side / 320, best.f.side / 640]) {
    for (const [k, d] of [['x', -1], ['x', 1], ['y', -1], ['y', 1], ['side', -1], ['side', 1]]) {
      for (let n = 0; n < 3; n++) {
        const f = { ...best.f, [k]: best.f[k] + d * step };
        const next = judge(look(px, w, h, f));
        if (next.clear <= got.clear) break;
        got = next; best.f = f;
      }
    }
  }
  const { on } = got;
  return { board: best.b.id, rot: best.rot, on, sure: Math.max(0, Math.min(1, best.fit)), margin: best.score - best.second, box: { x: Math.round(best.f.x), y: Math.round(best.f.y), side: Math.round(best.f.side) } };
}

module.exports = { N, unturn, readBoard, frames, look, split };
