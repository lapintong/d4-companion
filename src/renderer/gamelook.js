/* global D4TreeDb, D4Build */
/*
 * Draws trees and Paragon boards the way the game does: stone, forged frames, red paths, bright or dimmed nodes.
 * The shapes are drawn here. The icons are never shipped with the app: they are cut from the player's own
 * screenshots, which stay on this PC, so a node that hasn't been captured yet has no icon.
 */
(() => {
  'use strict';
  const B = D4Build, Db = D4TreeDb;
  const RED = '#d81414', DARK = '#0b0a0d';
  const TAU = Math.PI * 2;

  // ---- pictures ----
  const loaded = new Map();
  function picture(src) {
    if (!loaded.has(src)) {
      if (loaded.size > 60) loaded.clear();
      loaded.set(src, new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; }));
    }
    return loaded.get(src);
  }
  /** shots: what is stored about them, pics: their data. -> [{ ...shot, img }], the newest first */
  const open = async (shots, pics) => (await Promise.all((shots || []).map(async (s, i) => ({ ...s, img: pics && pics[i] ? await picture(pics[i]) : null })))).filter((s) => s.img && s.map).reverse();

  // ---- stone ----
  let stone = null;
  function texture() {
    if (stone) return stone;
    const N = 256, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d'), d = g.createImageData(N, N);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const layers = [[64, 14], [16, 9], [4, 6]].map(([size, amp]) => { const n = N / (N / size); return { n, amp, v: Array.from({ length: n * n }, rnd) }; });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = (rnd() - 0.5) * 9;
      for (const l of layers) {
        const fx = (x / N) * l.n, fy = (y / N) * l.n, a = Math.floor(fx), b = Math.floor(fy), u = fx - a, w = fy - b;
        const at = (i, j) => l.v[(j % l.n) * l.n + (i % l.n)];
        v += ((at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - w) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * w - 0.5) * l.amp;
      }
      const i = (y * N + x) * 4;
      d.data[i] = 34 + v; d.data[i + 1] = 32 + v; d.data[i + 2] = 38 + v; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    stone = c;
    return c;
  }

  // ---- shapes ----
  function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
  const diamond = (g, x, y, r) => poly(g, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]]);
  const square = (g, x, y, r) => { g.beginPath(); g.rect(x - r, y - r, 2 * r, 2 * r); };
  const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  function star(g, x, y, out, inn, n, turn = 0) { poly(g, Array.from({ length: 2 * n }, (_v, i) => { const a = turn - Math.PI / 2 + (i * Math.PI) / n, r = i % 2 ? inn : Array.isArray(out) ? out[(i / 2) % out.length] : out; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; })); }
  const paint = (g, fill, line, w) => { if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } };
  const metal = (g, x, y, r, a = '#6d6f70', b = '#1c1d1e') => { const m = g.createLinearGradient(x - r, y - r, x + r, y + r); m.addColorStop(0, a); m.addColorStop(0.5, '#38393a'); m.addColorStop(1, b); return m; };
  function glow(g, colour, blur, fn) { g.save(); g.shadowColor = colour; g.shadowBlur = blur; fn(); g.restore(); }
  function text(g, t, x, y, size, colour, align = 'center') {
    g.font = `600 ${size}px "Palatino Linotype", Palatino, Georgia, serif`;
    g.textAlign = align; g.textBaseline = 'middle';
    g.lineWidth = size / 3.2; g.strokeStyle = '#000'; g.lineJoin = 'round';
    g.strokeText(t, x, y); g.fillStyle = colour; g.fillText(t, x, y);
  }
  /** An icon cut from a screenshot, inside `shape`. lit: how it must look now; was: how it was then. */
  function icon(g, img, sx, sy, sr, x, y, r, shape, lit, was) {
    g.save();
    shape();
    g.clip();
    if (lit !== was) g.filter = lit ? 'brightness(1.75) saturate(1.1)' : 'brightness(0.5) saturate(0.75)';
    g.drawImage(img, sx - sr, sy - sr, 2 * sr, 2 * sr, x - r, y - r, 2 * r, 2 * r);
    g.restore();
  }

  function sheet(w, h, scale = Math.max(1.5, window.devicePixelRatio || 1)) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d');
    g.scale(scale, scale);
    return [c, g];
  }
  function ground(g, w, h, tint) {
    g.fillStyle = g.createPattern(texture(), 'repeat');
    g.fillRect(0, 0, w, h);
    if (tint) { g.fillStyle = tint; g.fillRect(0, 0, w, h); }
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) * 0.55);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  }

  // ---- paths ----
  function path(g, pts, on, w, round) {
    const line = (colour, width) => {
      g.beginPath();
      g.moveTo(...pts[0]);
      for (let i = 1; i < pts.length - 1; i++) if (round) g.arcTo(...pts[i], ...pts[i + 1], round); else g.lineTo(...pts[i]);
      g.lineTo(...pts[pts.length - 1]);
      g.strokeStyle = colour; g.lineWidth = width; g.stroke();
    };
    g.lineJoin = 'miter'; g.lineCap = 'butt';
    if (on) { line('#2a0505', w * 1.9); line('#c01010', w * 1.35); line('#ec2222', w * 0.55); } else { line('#17171a', w * 1.8); line('#55565a', w * 1.2); line('#26262a', w * 0.6); }
  }

  /**
   * A tree, on a canvas. nodes at P (screen units), picks, `kind` 'skills' | 'merc' | 'season', size of a unit,
   * shots from open(). big: nodes drawn as big diamonds. -> canvas
   */
  function tree(t, P, picks, o) {
    const { kind, w, h, unit: u, shots, big, names } = o;
    const [c, g] = sheet(w, h);
    ground(g, w, h, { merc: 'rgba(30,40,46,.35)', season: 'rgba(20,62,66,.45)' }[kind]);
    if (kind === 'skills') runes(g, t, P, u);
    const on = (i) => picks[i] > 0;
    // a root or a crossing is red once a choice next to it is
    const near = t.nodes.map(() => []);
    t.links.forEach(([a, b]) => { near[a].push(b); near[b].push(a); });
    const roots = t.nodes.map((n, i) => (n.t === 'root' ? i : -1)).filter((i) => i >= 0).sort((a, b) => P[a][1] - P[b][1]);
    const base = roots.filter((i) => near[i].some(on));
    // the roots of the skill tree follow each other from top to bottom, and are lit down to the last one in use
    const lit = new Set(kind === 'skills' ? roots.slice(0, 1 + Math.max(-1, ...base.map((i) => roots.indexOf(i)))) : roots);
    const hot = (i) => (t.nodes[i].t === 'root' ? lit.has(i) : t.nodes[i].t === 'dot' ? near[i].filter(on).length > 1 || near[i].some((k) => on(k) && t.nodes[k].t !== 'skill') : on(i));

    // links
    const half = { skill: 32 * u, mod: 14 * u, dot: 6 * u, root: 40 * u, pass: 20 * u };
    if (kind === 'skills') roots.slice(1).forEach((b, i) => band(g, P[roots[i]], P[b], lit.has(b), u));
    t.links.forEach(([a, b]) => {
      const A = t.nodes[a], C = t.nodes[b], pa = P[a], pb = P[b], red = hot(a) && hot(b);
      const types = [A.t, C.t];
      if (kind === 'skills' && types.includes('skill') && types.includes('dot')) {
        const s = A.t === 'skill' ? a : b, d = s === a ? b : a;
        const [x, y] = P[s], [X, Y] = P[d], dx = X - x, dy = Y - y;
        if (Math.abs(dy) < half.skill * 0.7 || Math.abs(dx) < half.skill * 0.7) { path(g, Math.abs(dy) < half.skill * 0.7 ? [[x, Y], [X, Y]] : [[X, y], [X, Y]], red, 4 * u); return; }
        // several paths leave a skill side by side: the longest is the outer one
        const same = near[s].filter((k) => t.nodes[k].t === 'dot' && Math.sign(P[k][1] - y) === Math.sign(dy) && Math.sign(P[k][0] - x) === Math.sign(dx) && Math.abs(P[k][1] - y) >= half.skill * 0.7 && Math.abs(P[k][0] - x) >= half.skill * 0.7).sort((p, q) => Math.abs(P[q][1] - y) - Math.abs(P[p][1] - y));
        const at = x + Math.sign(dx) * (same.length < 2 ? 0.55 : -0.7 + (1.4 * same.indexOf(d)) / (same.length - 1)) * half.skill;
        path(g, [[at, y], [at, Y], [X, Y]], red, 4 * u, 17 * u);
        return;
      }
      if (kind === 'merc' && types.includes('skill') && !types.includes('root')) {
        const s = A.t === 'skill' ? a : b, d = s === a ? b : a;
        // the way down the tree is made of right angles, the last choices hang straight
        const through = near[d].length > 1;
        if (through) { path(g, t.nodes[d].t === 'dot' ? [P[d], [P[s][0], P[d][1]], P[s]] : [P[s], [P[d][0], P[s][1]], P[d]], red, 6 * u); return; }
      }
      path(g, [pa, pb], red, (kind === 'skills' ? 4 : 7) * u);
    });

    // nodes
    t.nodes.forEach((n, i) => {
      const [x, y] = P[i], y1 = on(i);
      if (n.t === 'dot') { glow(g, hot(i) ? RED : 'transparent', 6 * u, () => { diamond(g, x, y, 8 * u); paint(g, hot(i) ? '#ff2a1c' : '#2b3032', hot(i) ? '#5c0a0a' : '#747a7b', 1.6 * u); }); return; }
      const s = shots.find((q) => (n.t === 'root' ? (q.map.roots || []).includes(i) : (q.seen || []).includes(i)));
      const cut = (inner, r, shape, lamp = y1) => {
        if (!s) return false;
        icon(g, s.img, s.map.x + n.x * s.map.kx, s.map.y + n.y * s.map.ky, inner * s.map.k, x, y, r, shape, lamp, n.t === 'root' ? lamp : (s.map.on || []).includes(i));
        return true;
      };
      if (n.t === 'root') root(g, x, y, u, hot(i), kind, cut);
      else if (n.t === 'skill' && kind === 'merc') {
        square(g, x, y, 46 * u); paint(g, y1 ? '#8d0d0d' : '#2a2d2f', '#121314', 2 * u);
        square(g, x, y, 43 * u); paint(g, null, y1 ? '#ff3527' : '#5f6466', 2 * u);
        square(g, x, y, 35 * u); paint(g, '#15110f');
        cut(35, 35 * u, () => square(g, x, y, 35 * u));
      } else if (n.t === 'skill') {
        circle(g, x, y, 38 * u); paint(g, metal(g, x, y, 38 * u), '#08080a', 2 * u);
        g.setLineDash([3 * u, 4 * u]); circle(g, x, y, 35 * u); paint(g, null, '#7b7d7a', 2 * u); g.setLineDash([]);
        square(g, x, y, 32 * u); paint(g, metal(g, x, y, 32 * u), '#0a0a0c', 2 * u);
        square(g, x, y, 26 * u); paint(g, '#0d0c10', '#000', 2 * u);
        cut(21.5, 22 * u, () => square(g, x, y, 22 * u));
        square(g, x, y, 23 * u); paint(g, null, y1 ? '#ffb29a' : '#3c3c40', 1.2 * u);
        if (y1) glow(g, RED, 8 * u, () => { square(g, x, y, 26 * u); paint(g, null, '#f01818', 3 * u); });
      } else if (n.t === 'mod' && big.has(i)) {
        glow(g, y1 ? RED : 'transparent', 9 * u, () => { star(g, x, y, [25 * u, 19.5 * u], 15.5 * u, 8); paint(g, y1 ? '#ff3b2c' : '#7d8081', '#0a0a0b', 1.2 * u); });
        diamond(g, x, y, 19 * u); paint(g, '#111015', '#d6d8d8', 1.2 * u);
        cut(17, 17 * u, () => diamond(g, x, y, 17 * u));
      } else if (n.t === 'mod') medal(g, x, y, 15 * u, u, y1, () => cut(10.5, 11 * u, () => circle(g, x, y, 11 * u)));
      else if (kind === 'season') {
        if (n.m === 3) {
          diamond(g, x, y, 42 * u); paint(g, y1 ? '#9c1512' : '#4a4e50', '#0c0d0e', 2 * u);
          diamond(g, x, y, 39 * u); paint(g, null, y1 ? '#ff5346' : '#85898a', 2 * u);
          diamond(g, x, y, 30 * u); paint(g, '#141516', '#0a0a0a', 2 * u);
          cut(29, 29 * u, () => diamond(g, x, y, 29 * u));
        } else {
          star(g, x, y, 50 * u, 36 * u, 4); paint(g, y1 ? '#c21410' : '#303638', '#0c0d0e', 2 * u);
          square(g, x, y, 32 * u); paint(g, '#33393b', '#111', 2 * u);
          medal(g, x, y, 33 * u, u * 1.6, y1, () => cut(26, 26 * u, () => circle(g, x, y, 26 * u)));
        }
      } else medal(g, x, y, 37 * u, u * 1.6, y1, () => cut(29, 30 * u, () => circle(g, x, y, 30 * u)));

      const size = (kind === 'skills' ? 15 : 23) * u, low = { skill: kind === 'merc' ? 52 : 37, mod: 0, pass: kind === 'season' ? 44 : 44 }[n.t] * u;
      if (n.m > 1 && y1) text(g, `${picks[i]}/${n.m}`, x + (kind === 'skills' ? 10 : 24) * u, y + low, size, '#fff');
      if (!s && names && n.t !== 'mod' && n.t !== 'root') {
        // no icon yet: its name, so that it can be found
        const words = names(n).split(' '), rows = [];
        for (const v of words) { const last = rows[rows.length - 1]; if (last && `${last} ${v}`.length <= 13) rows[rows.length - 1] = `${last} ${v}`; else rows.push(v); }
        rows.forEach((v, k) => text(g, v, x, y + (k - (rows.length - 1) / 2) * 12 * u, 11.5 * u, y1 ? '#ffd9c9' : '#a8a4b2'));
      }
    });
    return c;
  }
  // small round choices, passives
  function medal(g, x, y, r, u, on, inside) {
    circle(g, x, y, r + 1.5 * u); paint(g, '#0a0a0b');
    circle(g, x, y, r); paint(g, metal(g, x, y, r), null);
    g.setLineDash([2 * u, 2.2 * u]); circle(g, x, y, r - u); paint(g, null, on ? '#ff8a7a' : '#8d8a7c', 1.4 * u); g.setLineDash([]);
    circle(g, x, y, r - 2.6 * u); paint(g, '#17150f');
    inside();
    if (on) glow(g, RED, 6 * u, () => { circle(g, x, y, r - 1.4 * u); paint(g, null, '#f01c1c', 2.6 * u); });
  }
  function root(g, x, y, u, on, kind, cut) {
    if (kind === 'season') { diamond(g, x, y, 54 * u); paint(g, '#1c1d1f', '#8b8f90', 3 * u); diamond(g, x, y, 46 * u); paint(g, '#242527', '#0b0b0c', 2 * u); cut(38, 38 * u, () => diamond(g, x, y, 38 * u)); return; }
    if (kind === 'merc') { square(g, x, y, 46 * u); paint(g, '#4b4557', '#15131a', 2 * u); diamond(g, x, y, 60 * u); paint(g, '#5d5868', '#17151c', 2 * u); circle(g, x, y, 36 * u); paint(g, '#201a2c', '#8f7cc0', 2 * u); cut(36, 36 * u, () => circle(g, x, y, 36 * u)); return; }
    glow(g, on ? RED : 'transparent', 16 * u, () => { star(g, x, y, [70 * u, 50 * u], 34 * u, 8); paint(g, on ? '#c91212' : '#3d4244', on ? '#ff8f78' : '#7c8283', 2.4 * u); });
    diamond(g, x, y, 47 * u); paint(g, on ? '#7d0b0b' : '#24282a', on ? '#ff5a48' : '#5a6061', 2 * u);
    diamond(g, x, y, 38 * u); paint(g, '#15181a', '#8d9292', 2 * u);
    if (!cut(33, 33 * u, () => diamond(g, x, y, 33 * u), on)) { star(g, x, y, 20 * u, 5 * u, 4); paint(g, on ? '#e9e2c8' : '#777a78'); }
  }
  // the thick way between two roots
  function band(g, a, b, on, u) {
    g.lineCap = 'butt';
    const line = (colour, w, dash) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.setLineDash(dash || []); g.strokeStyle = colour; g.lineWidth = w * u; g.stroke(); g.setLineDash([]); };
    line('#0d0f0f', 34); line('#3e4746', 30); line('#222928', 25); line('#4c5654', 28, [5 * u, 7 * u]); line('#1a1d1d', 18);
    if (on) { glow(g, '#ff2a1a', 12 * u, () => line('#d31515', 13)); line('#ff4a38', 4, [26 * u, 14 * u, 8 * u, 18 * u]); } else line('#2c3130', 11);
  }
  // faint circles behind the skill tree
  function runes(g, t, P, u) {
    g.save();
    g.strokeStyle = 'rgba(170,165,190,.07)'; g.lineWidth = 1.5 * u;
    t.nodes.forEach((n, i) => { if (n.t !== 'root') return; for (const r of [120, 170, 178, 260]) { circle(g, ...P[i], r * u); g.stroke(); } for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; g.beginPath(); g.moveTo(P[i][0] + Math.cos(a) * 120 * u, P[i][1] + Math.sin(a) * 120 * u); g.lineTo(P[i][0] + Math.cos(a) * 260 * u, P[i][1] + Math.sin(a) * 260 * u); g.stroke(); } });
    g.restore();
  }

  // ---- Paragon ----
  const STAT = [['S', 'F'], ['I', 'I'], ['W', 'V'], ['D', 'D']];
  /** cell nodes seen in any picture of a board: { node id: [{ img, x, y, r, on }] } */
  function boardIcons(cls, shots) {
    const out = {};
    for (const s of shots) {
      const def = Db.CLASSES[cls].boards.find((b) => b.id === s.map.board);
      if (!def || !s.map.side) continue;
      const p = s.map.side / B.N, on = new Set(s.map.on);
      const spot = (at) => [at % B.N, Math.floor(at / B.N)];
      const socket = Object.keys(def.cells).find((k) => Db.NODES[def.cells[k]].r === 's');
      const [gx, gy] = socket === undefined ? [0, 0] : spot(Number(socket));
      for (const [k, id] of Object.entries(def.cells)) {
        const at = B.turned(Number(k), s.map.rot), [cx, cy] = spot(Number(k));
        (out[id] = out[id] || []).push({ img: s.img, x: s.map.x + ((at % B.N) + 0.5) * p, y: s.map.y + (Math.floor(at / B.N) + 0.5) * p, r: 0.31 * p, on: on.has(Number(k)), of: s.map.board, cell: Number(k), far: Math.abs(cx - gx) + Math.abs(cy - gy) });
      }
    }
    // the glyph tints what is around it: the furthest are the cleanest
    for (const list of Object.values(out)) list.sort((a, b) => b.far - a.far);
    return out;
  }
  const HUE = { n: ['#6e6a68', '#33302f'], m: ['#5b8ee6', '#1d315c'], r: ['#e8c41c', '#57480a'], l: ['#f0812a', '#5a2508'], s: ['#ff5a1f', '#3c100c'], g: ['#8d9393', '#25292a'] };
  /** def: treedb's board; b: { rot, on }; range: cells reached by the glyph. U: size of a cell. */
  function board(def, b, range, icons, U, french, scale = 2) {
    const N = B.N, S = N * U;
    const [c, g] = sheet(S, S, scale);
    ground(g, S, S, 'rgba(12,11,11,.45)');
    const on = new Set(b.on), place = {}, at = {};
    for (const [k, id] of Object.entries(def.cells)) { const t = B.turned(Number(k), b.rot); at[t] = { k: Number(k), id, on: on.has(Number(k)) }; place[k] = [((t % N) + 0.5) * U, (Math.floor(t / N) + 0.5) * U]; }
    // faint grid under the nodes
    g.strokeStyle = 'rgba(150,145,140,.09)'; g.lineWidth = 1;
    for (const k of Object.keys(def.cells)) { const [x, y] = place[k]; g.strokeRect(x - U / 2, y - U / 2, U, U); }
    // where the glyph works
    for (const k of range) { const [x, y] = place[k]; g.fillStyle = 'rgba(150,18,18,.42)'; g.fillRect(x - U / 2, y - U / 2, U, U); g.strokeStyle = 'rgba(230,50,45,.4)'; g.strokeRect(x - U / 2 + 0.5, y - U / 2 + 0.5, U - 1, U - 1); }
    // between bought nodes
    for (const [t, m] of Object.entries(at)) if (m.on) for (const [d, ok] of [[1, (Number(t) + 1) % N], [N, 1]]) {
      const o = ok && at[Number(t) + d];
      if (!o || !o.on) continue;
      const [x, y] = place[m.k], [X, Y] = place[o.k];
      path(g, [[x, y], [X, Y]], true, U * 0.09);
    }
    for (const [t, m] of Object.entries(at)) {
      const n = Db.NODES[m.id], [x, y] = place[m.k], r = U * 0.375;
      // a way out towards nodes that aren't bought
      if (m.on) for (const [dx, dy, d, ok] of [[1, 0, 1, (Number(t) + 1) % N], [-1, 0, -1, Number(t) % N], [0, 1, N, 1], [0, -1, -N, 1]]) {
        const o = ok && at[Number(t) + d];
        if (!o || o.on) continue;
        const e = r + U * 0.11;
        poly(g, [[x + dx * e, y + dy * e], [x + dx * r * 0.95 + dy * U * 0.12, y + dy * r * 0.95 + dx * U * 0.12], [x + dx * r * 0.95 - dy * U * 0.12, y + dy * r * 0.95 - dx * U * 0.12]]);
        paint(g, '#ff3b2a');
      }
      const [bright, dim] = HUE[n.r];
      g.save();
      if (!m.on) g.globalAlpha = 0.75;
      if (n.r === 'r') { star(g, x, y, U * 0.62, r * 0.9, 4, Math.PI / 4); paint(g, m.on ? '#e6cc1f' : '#4d430f', '#0a0a08', 1); }
      if (n.r === 'l') { glow(g, m.on ? '#ff9a3c' : 'transparent', U * 0.3, () => { star(g, x, y, [U * 0.5, U * 0.68], r * 0.95, 8); paint(g, m.on ? '#d99a4e' : '#4a3420', '#0c0805', 1); }); }
      if (n.r === 'g') { square(g, x, y, r * 1.05); paint(g, m.on ? '#5b1614' : '#2a2d2e', m.on ? '#ff4535' : '#61676a', 1.5); }
      circle(g, x, y, r + 1.4); paint(g, '#080808');
      circle(g, x, y, r); paint(g, metal(g, x, y, r, m.on ? '#aaa4a0' : '#4c4a49'));
      const f = g.createRadialGradient(x, y, r * 0.1, x, y, r);
      f.addColorStop(0, m.on ? bright : dim); f.addColorStop(1, m.on ? dim : '#121112');
      circle(g, x, y, r * 0.86); paint(g, f);
      const mine = icons[m.id] || [];
      const i = mine.find((v) => v.of === def.id && v.cell === m.k) || mine.find((v) => v.on === m.on) || mine[0];
      if (i) icon(g, i.img, i.x, i.y, i.r, x, y, r * 0.83, () => circle(g, x, y, r * 0.83), m.on, i.on);
      else symbol(g, n, x, y, r, m.on, french);
      g.restore();
      if (m.on) glow(g, RED, U * 0.12, () => { circle(g, x, y, r * 0.95); paint(g, null, '#ee2020', U * 0.065); });
      else { g.setLineDash([2, 2]); circle(g, x, y, r * 0.95); paint(g, null, 'rgba(120,116,112,.55)', 1.2); g.setLineDash([]); }
    }
    // the board's burning edge
    glow(g, '#ff3a12', U * 0.5, () => { g.strokeStyle = '#d5330f'; g.lineWidth = U * 0.12; g.strokeRect(U * 0.1, U * 0.1, S - U * 0.2, S - U * 0.2); });
    g.strokeStyle = '#ffb067'; g.lineWidth = 1; g.strokeRect(U * 0.1, U * 0.1, S - U * 0.2, S - U * 0.2);
    return c;
  }
  // no picture of this node yet
  function symbol(g, n, x, y, r, on, french) {
    const ink = on ? '#fff' : '#9a9694';
    const main = n.a && n.a[0] && n.a[0][0] < 4 ? STAT[n.a[0][0]][french ? 1 : 0] : null;
    if (n.r === 'g') { star(g, x, y, r * 0.6, r * 0.2, 4); paint(g, ink); } else if (n.r === 's') { circle(g, x, y, r * 0.4); paint(g, null, ink, r * 0.14); } else if (n.r === 'l') { star(g, x, y, r * 0.6, r * 0.26, 6); paint(g, ink); } else if (main && (n.r === 'n' || n.r === 'm')) { g.font = `700 ${r * 0.95}px "Palatino Linotype", Palatino, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(main, x, y + r * 0.05); } else { star(g, x, y, r * 0.52, r * 0.16, 4); paint(g, ink); }
  }

  window.D4Look = { open, tree, board, boardIcons };
})();
