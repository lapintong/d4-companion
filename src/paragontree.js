/*
 * The five Paragon boards as one tree: where each board sits, what is connected, and the way to a node.
 * Shared by the renderer and the tests.
 *
 * boards: [{ id, rot, on: [cells] } | null], the first one being where the tree starts. pos: [[x, y]], in boards, y down.
 * A place in the tree is [board number, cell of the board as defined].
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./buildstats.js'));
  else root.D4Paragon = factory(root.D4TreeDb, root.D4Build);
})(typeof self !== 'undefined' ? self : this, function (Db, B) {
  const N = B.N, MID = (N - 1) / 2;
  const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // top, right, bottom, left
  const GATE = [MID, MID * N + N - 1, (N - 1) * N + MID, MID * N]; // the cell in the middle of each side, once turned
  const defOf = (cls, b) => (b && Db.CLASSES[cls] && Db.CLASSES[cls].boards.find((x) => x.id === b.id)) || null;
  const unturn = (i, rot) => B.turned(i, (4 - (rot & 3)) & 3);
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];

  /** The cell of the board's gate on this side of the screen, or -1. */
  function gate(cls, b, side) {
    const def = defOf(cls, b);
    const c = def ? unturn(GATE[side], b.rot) : -1;
    return def && def.cells[c] && Db.NODES[def.cells[c]].r === 'g' ? c : -1;
  }
  const opened = (cls, b, side) => { const c = gate(cls, b, side); return c >= 0 && b.on.includes(c); };
  /** Can two boards join, the second being on `side` of the first? */
  const joins = (cls, a, b, side) => gate(cls, a, side) >= 0 && gate(cls, b, (side + 2) % 4) >= 0;

  /** Every board can be reached from the first one, and no two are at the same place. */
  function valid(cls, boards, pos) {
    const all = boards.map((b, i) => i).filter((i) => boards[i]);
    if (!all.length || all.some((i) => !Array.isArray(pos && pos[i])) || all.some((i) => all.some((k) => k < i && same(pos[i], pos[k])))) return false;
    const seen = new Set([all[0]]), queue = [all[0]];
    while (queue.length) {
      const i = queue.shift();
      SIDES.forEach(([dx, dy], s) => { const k = all.find((n) => !seen.has(n) && same(pos[n], [pos[i][0] + dx, pos[i][1] + dy])); if (k !== undefined && joins(cls, boards[i], boards[k], s)) { seen.add(k); queue.push(k); } });
    }
    return seen.size === all.length;
  }

  /** How well a layout explains the gates that are open: both sides of a passage are bought in the game. */
  function score(cls, boards, pos) {
    let s = 0;
    boards.forEach((b, i) => {
      if (!b) return;
      SIDES.forEach(([dx, dy], side) => {
        const k = boards.findIndex((x, n) => x && pos[n] && same(pos[n], [pos[i][0] + dx, pos[i][1] + dy]));
        const mine = opened(cls, b, side), other = k >= 0 && opened(cls, boards[k], (side + 2) % 4);
        if (mine && other) s += k === i + 1 || k === i - 1 ? 2.1 : 2; // boards are numbered in the order they were attached
        else if (mine) s -= k >= 0 ? 1 : 0.5;
      });
    });
    return s;
  }
  /** Finds where the boards sit from their open gates. -> { pos, unsure: another layout explains them as well } or null */
  function arrange(cls, boards) {
    const all = boards.map((b, i) => i).filter((i) => boards[i]);
    if (!all.length) return null;
    let best = null, twin = false;
    const pos = boards.map(() => null);
    pos[all[0]] = [0, 0];
    const place = (left) => {
      if (!left.length) {
        const s = score(cls, boards, pos);
        if (!best || s > best.s + 0.001) { best = { s, pos: pos.map((p) => p && [...p]) }; twin = false; } else if (s > best.s - 0.001 && pos.some((p, i) => p && !same(p, best.pos[i]))) twin = true;
        return;
      }
      for (const k of left) {
        const tried = [];
        for (const i of all) if (pos[i]) SIDES.forEach(([dx, dy], side) => {
          const p = [pos[i][0] + dx, pos[i][1] + dy];
          if (pos.some((q) => q && same(p, q)) || tried.some((q) => same(p, q)) || !joins(cls, boards[i], boards[k], side)) return;
          tried.push(p);
          pos[k] = p;
          place(left.filter((n) => n !== k));
          pos[k] = null;
        });
        if (tried.length) break; // the order in which they are placed doesn't matter, unless one can't be placed yet
      }
    };
    place(all.slice(1));
    return best && { pos: best.pos, unsure: twin };
  }

  /** Places where board k can go: [{ p, swap: number of the board it changes places with, or null }]. */
  function spots(cls, boards, pos, k) {
    const out = [], first = boards.findIndex(Boolean);
    if (k === first) return out;
    const test = (p, swap) => {
      const next = pos.map((q, i) => (i === k ? p : i === swap ? pos[k] : q));
      if (valid(cls, boards, next)) out.push({ p, swap, pos: next });
    };
    boards.forEach((b, i) => {
      if (!b || i === k) return;
      if (i !== first) test(pos[i], i);
      for (const [dx, dy] of SIDES) { const p = [pos[i][0] + dx, pos[i][1] + dy]; if (!pos.some((q) => q && same(p, q)) && !out.some((o) => same(o.p, p))) test(p, null); }
    });
    return out;
  }

  // ---- nodes ----
  const id = (b, c) => b * 1000 + c;
  const at = (n) => [Math.floor(n / 1000), n % 1000];
  /** The nodes next to one, on its board and through its gate. */
  function around(cls, boards, pos, n) {
    const [i, c] = at(n), b = boards[i], def = defOf(cls, b);
    const t = B.turned(c, b.rot), x = t % N, y = Math.floor(t / N), out = [];
    SIDES.forEach(([dx, dy], side) => {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < N && Y < N) { const k = unturn(Y * N + X, b.rot); if (def.cells[k]) out.push(id(i, k)); return; }
      if (t !== GATE[side]) return;
      const k = boards.findIndex((q, m) => q && pos[m] && same(pos[m], [pos[i][0] + dx, pos[i][1] + dy]));
      const g = k >= 0 ? gate(cls, boards[k], (side + 2) % 4) : -1;
      if (g >= 0 && gate(cls, b, side) >= 0) out.push(id(k, g));
    });
    return out;
  }
  function startOf(cls, boards) {
    for (const [i, b] of boards.entries()) { const def = defOf(cls, b); const c = def && Object.keys(def.cells).find((k) => /^StartNode/.test(def.cells[k])); if (c !== undefined && c !== null) return id(i, Number(c)); }
    return -1;
  }
  const bought = (boards) => new Set(boards.flatMap((b, i) => (b ? b.on.map((c) => id(i, c)) : [])));
  /** The bought nodes that are connected to the start. Without a starting board, all of them. */
  function reached(cls, boards, pos, on = bought(boards)) {
    const s = startOf(cls, boards);
    if (s < 0) return new Set(on);
    const seen = new Set([s]), queue = [s];
    while (queue.length) for (const k of around(cls, boards, pos, queue.shift())) if (on.has(k) && !seen.has(k)) { seen.add(k); queue.push(k); }
    return seen;
  }
  /** Nodes to buy to reach `n`, itself included, the shortest way. [] when it can't be reached. */
  function way(cls, boards, pos, n) {
    const on = bought(boards), from = new Map(), have = reached(cls, boards, pos, on);
    if (!have.size) return [n];
    // what is bought but not connected costs nothing: 0-1 breadth first search
    const cost = new Map([...have].map((k) => [k, 0]));
    let layer = [...have], next = [];
    for (let d = 0; layer.length; d++, layer = next, next = []) for (let q = 0; q < layer.length; q++) {
      const a = layer[q];
      if (cost.get(a) !== d) continue;
      if (a === n) { const out = []; for (let k = a; k !== undefined && !have.has(k); k = from.get(k)) if (!on.has(k)) out.push(k); return out.reverse(); }
      for (const k of around(cls, boards, pos, a)) {
        const w = d + (on.has(k) ? 0 : 1);
        if (cost.has(k) && cost.get(k) <= w) continue;
        cost.set(k, w); from.set(k, a);
        (w === d ? layer : next).push(k);
      }
    }
    return [];
  }
  const withNodes = (boards, on) => boards.map((b, i) => b && { ...b, on: [...on].filter((n) => at(n)[0] === i).map((n) => at(n)[1]).sort((x, y) => x - y) });
  /** Buys a node and the way to it, or takes it off with what only held by it. -> boards */
  function toggle(cls, boards, pos, n) {
    if (n === startOf(cls, boards)) return boards; // always there
    const on = bought(boards);
    if (!on.has(n)) { const path = way(cls, boards, pos, n); for (const k of path.length ? path : [n]) on.add(k); return withNodes(boards, on); }
    const before = reached(cls, boards, pos, on);
    on.delete(n);
    if (before.has(n)) { const after = reached(cls, boards, pos, on); for (const k of before) if (!after.has(k)) on.delete(k); }
    return withNodes(boards, on);
  }
  /** Bought nodes that nothing connects to the start. */
  const loose = (cls, boards, pos) => { const ok = reached(cls, boards, pos); return [...bought(boards)].filter((n) => !ok.has(n)); };

  return { SIDES, gate, opened, valid, arrange, spots, id, at, around, startOf, reached, way, toggle, loose };
});
