/*
 * Reads a filmed fight, image by image: the life bar of the boss at the top of the screen, and the damage numbers.
 * Works on plain pixels ({ data: RGBA, width, height }), so that the page and the tests share it.
 *
 *  - Life bar: a boss's bar shows every point of damage, also what no number shows because another one covers it.
 *  - Numbers: their pale yellow is kept, then each shape is compared with the digits of src/digits.js. A number only
 *    counts when it is whole, written as the game writes it (1,961M  45.0M  325B  10.0T), and seen on two images.
 * What it all adds up to is worked out in src/fight.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./digits.js'));
  else root.D4FightRead = factory(root.D4Digits);
})(typeof self !== 'undefined' ? self : this, (Digits) => {
  // ---- life bar ----
  // the full part is bright red or pink; the part just lost stays a moment as a pale trail; the empty part is dark or blue
  const full = (d, i) => d[i] - d[i + 1] > 115;

  /** Where the bar is: { x0, x1, y0, y1 } in the image, or null. `img` is the top of the screen, `H` the height of the whole screen. */
  function findBar(img, H) {
    const { data, width: W, height } = img, mid = W / 2;
    const from = Math.round(mid - 0.3 * H), to = Math.round(mid - 0.18 * H), least = 0.08 * H;
    const rows = [];
    for (let y = 0; y < height; y++) {
      let x = Math.max(0, from), hit = null;
      while (x < to && !hit) {
        if (!full(data, (y * W + x) * 4)) { x++; continue; }
        const stop = Math.min(W, Math.round(2 * mid - x));
        let end = x, sum = 0, best = 0; // pale swirls move over the bar: most of it must be red, not all
        for (let k = x; k < stop && sum > -0.02 * H; k++) { sum += full(data, (y * W + k) * 4) ? 1 : -1; if (sum > best) { best = sum; end = k; } }
        if (end - x >= least) hit = { y, x, end }; else x = end + 1;
      }
      if (hit) rows.push(hit);
    }
    // neighbouring rows that start at the same place
    let best = [];
    for (let i = 0; i < rows.length;) {
      let j = i + 1;
      while (j < rows.length && rows[j].y - rows[j - 1].y <= 0.004 * H && Math.abs(rows[j].x - rows[i].x) <= 0.006 * H) j++;
      if (j - i > best.length) best = rows.slice(i, j);
      i = j;
    }
    if (best.length < 0.006 * H) return null;
    const xs = best.map((r) => r.x).sort((a, b) => a - b), x0 = xs[Math.floor(xs.length / 2)];
    const y0 = best[0].y, y1 = best[best.length - 1].y + 1, trim = Math.round((y1 - y0) * 0.15);
    return { x0, x1: Math.round(W - x0), y0: y0 + 2 * trim, y1: y1 - trim }; // the top edge glows
  }

  /** Share of the bar that is full, 0 to 1. `img` is cut to the bar. */
  function readBar(img) {
    const { data, width: W, height } = img;
    let sum = 0, best = 0, at = 0;
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let y = 0, i = x * 4; y < height; y++, i += W * 4) n += data[i] - data[i + 1];
      sum += n > 108 * height ? 1 : -1;
      if (sum > best) { best = sum; at = x + 1; }
    }
    return at / W;
  }

  // ---- numbers ----
  const pale = (r, g, b) => r > 190 && g > 190 && b > 105 && b < 225 && r - b > 28 && r - g < 30 && g - r < 30;

  function mask(img, H) {
    const { data, width: W, height } = img, m = new Uint8Array(W * height);
    for (let i = 0, p = 0; p < m.length; i += 4, p++) m[p] = pale(data[i], data[i + 1], data[i + 2]) ? 1 : 0;
    // flames of the same colour are much thicker than the strokes of a digit
    const k = Math.max(5, Math.round(0.0079 * H)), S = new Int32Array((W + 1) * (height + 1));
    for (let y = 0; y < height; y++) for (let x = 0, row = 0; x < W; x++) { row += m[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; }
    for (let y = 0; y + k <= height; y++) {
      for (let x = 0; x + k <= W; x++) {
        if (S[(y + k) * (W + 1) + x + k] - S[y * (W + 1) + x + k] - S[(y + k) * (W + 1) + x] + S[y * (W + 1) + x] === k * k) {
          for (let v = y; v < y + k; v++) m.fill(0, v * W + x, v * W + x + k);
        }
      }
    }
    return m;
  }

  /** Connected shapes: { x0, y0, x1, y1, n, id }, and the image of their ids. */
  function shapes(m, W, height, H) {
    const ids = new Int32Array(m.length), stack = [], out = [];
    const tallest = 0.07 * H, smallest = 0.0015 * H;
    for (let p = 0; p < m.length; p++) {
      if (!m[p] || ids[p]) continue;
      const s = { x0: W, y0: height, x1: 0, y1: 0, n: 0, id: out.length + 1 };
      ids[p] = s.id; stack.push(p);
      while (stack.length) {
        const q = stack.pop(), x = q % W, y = (q - x) / W;
        s.n++;
        if (x < s.x0) s.x0 = x; if (x >= s.x1) s.x1 = x + 1;
        if (y < s.y0) s.y0 = y; if (y >= s.y1) s.y1 = y + 1;
        for (let v = Math.max(0, y - 1); v <= y + 1 && v < height; v++) for (let u = Math.max(0, x - 1); u <= x + 1 && u < W; u++) {
          const t = v * W + u;
          if (m[t] && !ids[t]) { ids[t] = s.id; stack.push(t); }
        }
      }
      out.push(s);
    }
    return { ids, list: out.filter((s) => s.y1 - s.y0 <= tallest && s.y1 - s.y0 >= smallest && s.x1 - s.x0 <= tallest * 1.3) };
  }

  const G = Digits.GLYPHS.filter((g) => g.bits).map((g) => ({ ...g, v: Float32Array.from(g.bits, (c) => c / 9) }));
  function classify(s, ids, W) {
    const w = s.x1 - s.x0, h = s.y1 - s.y0, ratio = w / h;
    const near = G.filter((g) => Math.abs(Math.log(ratio / g.ratio)) < 0.24);
    if (!near.length) return null;
    const v = new Float32Array(Digits.W * Digits.H);
    for (let j = 0; j < Digits.H; j++) for (let i = 0; i < Digits.W; i++) {
      let n = 0;
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
        const x = s.x0 + Math.floor(((i + (a + 0.5) / 3) * w) / Digits.W), y = s.y0 + Math.floor(((j + (b + 0.5) / 3) * h) / Digits.H);
        if (ids[y * W + x] === s.id) n++;
      }
      v[j * Digits.W + i] = n / 9;
    }
    let one = null, two = 0;
    for (const g of near) {
      let both = 0, a = 0, b = 0;
      for (let i = 0; i < v.length; i++) { both += v[i] * g.v[i]; a += v[i] * v[i]; b += g.v[i] * g.v[i]; }
      const like = both / Math.sqrt(a * b || 1);
      if (!one || like > one.like) { two = one ? one.like : 0; one = { ch: g.ch, like, tall: g.tall }; } else if (like > two) two = like;
    }
    return one.like > 0.8 && one.like - two > 0.02 ? one : null;
  }

  const UNIT = { k: 1e3, M: 1e6, B: 1e9, T: 1e12 };
  /** '1,961M' -> 1961000000, null when the game doesn't write numbers like that. */
  function valueOf(text) {
    const m = /^(?:([1-9]),(\d{3})|([1-9]\d)\.(\d)|([1-9]\d\d))([kMBT])$/.exec(text);
    if (!m) return null;
    return Math.round((m[1] ? Number(m[1] + m[2]) : m[3] ? Number(`${m[3]}.${m[4]}`) : Number(m[5])) * UNIT[m[6]]);
  }

  // how the game writes numbers, # for a digit, U for the unit
  const PATTERNS = ['#,###U', '##.#U', '###U'];
  const CELLS = Object.fromEntries(Digits.GLYPHS.map((g) => {
    const v = Float32Array.from(g.cell, (c) => c / 9), mean = v.reduce((a, b) => a + b, 0) / v.length;
    const z = v.map((x) => x - mean), size = Math.sqrt(z.reduce((a, b) => a + b * b, 0));
    return [g.ch, { step: g.step, left: g.left, z: z.map((x) => x / size) }];
  }));
  const LEAST = 0.15, ENOUGH = 0.58; // likeness of the worst character, and of the whole number
  const FITS = { '#': [...'0123456789'], U: Object.keys(UNIT), '.': ['.'], ',': [','] };

  /** Every whole number on the image: [{ text, v, x, y, h, like }]; x, y: its middle, h: height of a digit. */
  function readNumbers(img, H) {
    const { data, width: W, height } = img, { ids, list } = shapes(mask(img, H), W, height, H);
    // how much each point looks like the ink of a number, added up from the top left corner: any box is then read at once
    const S = new Float32Array((W + 1) * (height + 1));
    for (let y = 0, i = 0; y < height; y++) for (let x = 0, row = 0; x < W; x++, i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r - b > 14 && r - g < 34 && g - r < 34 && b > 80 && b < 230 && r > 140) row += r > 200 ? 1 : (r - 140) / 60;
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
    }
    const { CW, CH, TOP, BOTTOM } = Digits, v = new Float32Array(CW * CH);
    const xs = new Int32Array(CW + 1), ys = new Int32Array(CH + 1);
    /** The best of `chars` in the cell that starts at x, for digits of height h standing on y. */
    const best = (chars, x, y, h) => {
      let one = null;
      for (const ch of chars) {
        const c = CELLS[ch];
        if (!one || one.step !== c.step) { // digits all have the same step: their cell is read once
          for (let i = 0; i <= CW; i++) xs[i] = Math.min(W, Math.max(0, Math.round(x + (i * c.step * h) / CW)));
          for (let j = 0; j <= CH; j++) ys[j] = Math.min(height, Math.max(0, Math.round(y - h + (TOP + (j * (BOTTOM - TOP)) / CH) * h)));
          let sum = 0, sq = 0;
          for (let j = 0, k = 0; j < CH; j++) for (let i = 0; i < CW; i++, k++) {
            const a = xs[i], b = xs[i + 1], t = ys[j] * (W + 1), u = ys[j + 1] * (W + 1), area = (b - a) * (ys[j + 1] - ys[j]);
            v[k] = area > 0 ? (S[u + b] - S[t + b] - S[u + a] + S[t + a]) / area : 0;
            sum += v[k]; sq += v[k] * v[k];
          }
          one = { ...(one || { ch: '', like: -1 }), step: c.step, size: Math.sqrt(Math.max(1e-6, sq - (sum * sum) / v.length)) };
        }
        let like = 0;
        for (let k = 0; k < v.length; k++) like += v[k] * c.z[k];
        like /= one.size;
        if (like > one.like) { one.second = one.like; one.like = like; one.ch = ch; } else if (like > (one.second || -1)) one.second = like;
      }
      return one;
    };
    const found = [];
    for (const s of list) {
      const tall = s.y1 - s.y0;
      if (tall < 0.013 * H) continue;
      const c = classify(s, ids, W);
      if (!c) continue;
      const h = tall / c.tall, unit = c.ch in UNIT, start = s.x0 - CELLS[c.ch].left * h;
      if (found.some((f) => f.like > 0.8 && f.chars.some((k) => Math.abs(k.x - start) < 0.1 * h && Math.abs(f.base - s.y1) < 0.1 * h))) continue; // already in a number
      let top = null;
      const attempt = (p, from, y, h, step) => {
        const chars = [];
        let x = from, sum = 0, least = 1;
        for (const kind of p) {
          let b = null;
          for (const dx of step) { const t = best(FITS[kind], x + dx * h, y, h); if (!b || t.like > b.like) b = { ...t, x: x + dx * h }; }
          chars.push(b); sum += b.like; least = Math.min(least, b.like);
          if (least < LEAST) return null;
          x = b.x + CELLS[b.ch].step * h;
        }
        return { p, text: chars.map((k) => k.ch).join(''), like: sum / p.length, least, from, x: (from + x) / 2, y: y - h / 2, h, base: y, chars };
      };
      for (const p of PATTERNS) for (let at = 0; at < p.length; at++) {
        if (unit ? p[at] !== 'U' : p[at] !== '#') continue;
        // the steps before the anchor are known: digits, comma and point always take the same room
        let from = start;
        for (let i = 0; i < at; i++) from -= CELLS[p[i] === '#' ? '0' : p[i]].step * h;
        const t = attempt(p, from, s.y1, h, [0, -0.04, 0.04]);
        if (t && (!top || t.like > top.like + (p.length > top.chars.length ? -0.03 : 0.03))) top = t;
      }
      if (!top || top.like < 0.5) continue;
      // the anchor's edges are a point or two off: look for the place and size that fit best
      for (const k of [0.95, 1.05]) { const w = (top.x - top.from) * (k - 1), t = attempt(top.p, top.from - w, top.base + (top.h * (k - 1)) / 2, top.h * k, [0, -0.04, 0.04]); if (t && t.like > top.like) top = t; }
      for (const dy of [-0.04, 0.04]) { const t = attempt(top.p, top.from, top.base + dy * top.h, top.h, [0, -0.04, 0.04]); if (t && t.like > top.like) top = t; }
      // ',367B' with its first digit hidden is not 367B
      if (top.p === '###U') { const c = best([','], top.from - CELLS[','].step * top.h, top.base, top.h); if (c.like > 0.5) continue; }
      if (top.like > ENOUGH && valueOf(top.text)) found.push(top);
    }
    // the same place read twice, from two anchors: the surer one stays
    found.sort((a, b) => b.like - a.like);
    const out = [];
    for (const f of found) if (!out.some((o) => Math.abs(o.y - f.y) < 0.4 * o.h && Math.abs(o.x - f.x) < 1.2 * o.h)) out.push(f);
    return out.map((f) => ({ text: f.text, v: valueOf(f.text), x: f.x, y: f.y, h: f.h, like: Math.round(f.like * 100) / 100 }));
  }

  /** The part of the screen where numbers show: [x, y, width, height] as shares of it. */
  const NUMBERS = [0.2, 0.07, 0.6, 0.68], TOP = 0.09;
  return { findBar, readBar, readNumbers, valueOf, NUMBERS, TOP };
});
