/*
 * What can be captured from the game for a character, where it usually is on the screen, and how a new
 * picture is joined to what was already known. Used by the capture overlay and by the Characters tab.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./itemread.js'), require('./charmread.js'), require('./buildstats.js'), require('./sheetstats.js'));
  else root.D4Targets = factory(root.D4TreeDb, root.D4ItemRead, root.D4Charms, root.D4Build, root.D4Sheet);
})(typeof self !== 'undefined' ? self : this, function (Db, R, Charms, B, Sheet) {
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const picked = (saved, tree) => Object.keys(B.picksOf(saved, tree)).length > 0;

  // ---- how much of a tree has been seen ----
  // The skill tree is about three screens high: top, middle and bottom. The other trees fit on one.
  const TALL = 3;
  /** -> [{ id, seen: share of its nodes, done }] from top to bottom. `seen`: node indexes. */
  function parts(tree, seen, tall) {
    const known = new Set(seen || []);
    const ys = tree.nodes.map((n) => n.y), lo = Math.min(...ys), hi = Math.max(...ys);
    const n = tall ? TALL : 1;
    return Array.from({ length: n }, (_x, k) => {
      const mine = tree.nodes.map((x, i) => i).filter((i) => tree.nodes[i].n && Math.min(n - 1, Math.floor(((tree.nodes[i].y - lo) / (hi - lo)) * n)) === k);
      const share = mine.filter((i) => known.has(i)).length / mine.length;
      return { id: tall ? ['top', 'middle', 'bottom'][k] : 'all', nodes: mine, seen: share, done: share > 0.93 };
    });
  }
  /** Choices that change a skill (three at a time) are drawn as big diamonds, the others as small rounds. */
  function bigMods(tree) {
    const n = {};
    for (const x of tree.nodes) if (x.t === 'mod' && x.g) n[x.g] = (n[x.g] || 0) + 1;
    return new Set(tree.nodes.map((x, i) => (x.t === 'mod' && n[x.g] >= 3 ? i : -1)).filter((i) => i >= 0));
  }
  const seenOf = (saved, tree) => (saved && saved.for === B.sigOf(tree) ? saved.seen : []);
  const skillParts = (char) => parts(Db.CLASSES[char.cls].tree, seenOf(char.skills, Db.CLASSES[char.cls].tree), true);

  // the stats panel scrolls: it is complete once every part of it was seen
  function statsTarget(char) {
    const parts = Sheet.parts(char.sheet), left = parts.find((p) => !p.done);
    return { kind: 'stats', id: 'stats', slot: null, which: null, done: !left, some: parts.some((p) => p.n), missing: left ? left.id : null };
  }

  /**
   * Everything that can be captured for this character: [{ group, items: [{ id, kind, slot, which, done }] }]
   *  id: 'char', 'stats', 'gear:<slot>', 'talisman', 'skills', 'board:<0-4>', 'charm:<slot>', 'merc:<id>' or 'season'
   *  kind: what the reader has to look for; which: the class or mercenary it belongs to; done: already captured
   */
  function targets(char) {
    const cls = has(Db.CLASSES, char.cls) ? Db.CLASSES[char.cls] : null;
    const one = (kind, id, slot, which, done) => ({ kind, id, slot, which, done: !!done });
    return [
      { group: 'char', items: [one('char', 'char', null, null, Object.keys(char.stats || {}).length)] },
      { group: 'stats', items: [statsTarget(char)] },
      { group: 'gear', items: R.slotsFor(char.cls).map((s) => one('item', `gear:${s}`, s, null, has(char.gear, s))) },
      { group: 'skills', items: cls ? [one('skills', 'skills', null, char.cls, picked(char.skills, cls.tree) && !skillParts(char).some((p) => !p.done))].map((t) => ({ ...t, some: picked(char.skills, cls.tree), missing: (skillParts(char).find((p) => !p.done) || {}).id || null })) : [] },
      { group: 'paragon', items: cls ? [0, 1, 2, 3, 4].map((i) => one('board', `board:${i}`, i, char.cls, (char.paragon || [])[i])) : [] },
      { group: 'charms', items: [one('talisman', 'talisman', null, null, char.talisman), ...Charms.SLOTS.map((s) => one('charm', `charm:${s}`, s, null, has(char.charms, s)))] },
      { group: 'mercs', items: Object.keys(Db.MERCS).map((m) => one('merc', `merc:${m}`, m, m, picked(has(char.mercs, m) ? char.mercs[m] : null, Db.MERCS[m].tree))) },
      { group: 'season', items: [one('season', 'season', null, 'season', picked(char.season, Db.SEASON.tree))] },
    ].filter((g) => g.items.length);
  }
  /** How far each group is: { group: [done, total] }. The skill tree counts one per part. */
  function progress(char) {
    return Object.fromEntries(targets(char).map((g) => {
      const list = g.group === 'skills' ? skillParts(char) : g.items;
      return [g.group, [list.filter((t) => t.done).length, list.length]];
    }));
  }
  const find = (char, id) => targets(char).flatMap((g) => g.items).find((t) => t.id === id) || null;
  /** The next thing that hasn't been captured yet: of the same family first, then of the next ones. */
  function nextOf(char, id) {
    const groups = targets(char), at = groups.findIndex((x) => x.items.some((t) => t.id === id));
    if (at < 0) return null;
    const g = groups[at];
    const i = g.items.findIndex((t) => t.id === id);
    const later = [...groups.slice(at + 1), ...groups.slice(0, at)].flatMap((x) => x.items);
    return [...g.items.slice(i + 1), ...g.items.slice(0, i + 1), ...later].find((t) => !t.done) || null;
  }

  // ---- the area of the screen, as shares of its width and height ----
  const MIN = 0.05;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  /** Where the game shows this, at its usual place. aspect: width / height of the screen. */
  function area(kind, aspect) {
    const right = (w, y, h) => { const s = Math.min(1, w / aspect); return { x: 1 - s, y, w: s, h }; };
    const middle = (w, y, h) => { const s = Math.min(1, w / aspect); return { x: (1 - s) / 2, y, w: s, h }; };
    if (kind === 'char' || kind === 'talisman') return right(0.642, 0, 0.62);
    if (kind === 'stats') return right(1.1, 0, 1); // the panel is beside the character page
    if (kind === 'item' || kind === 'charm') return right(1.12, 0, 1); // the details open on the left of the piece
    if (kind === 'merc' || kind === 'season') return right(0.645, 0, 1);
    if (kind === 'board') return middle(0.92, 0.05, 0.9);
    return { x: 0.2, y: 0.05, w: 0.6, h: 0.9 };
  }
  /** A usable area, or null. */
  function cleanArea(r) {
    if (!r || ![r.x, r.y, r.w, r.h].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    const w = clamp(r.w, MIN, 1), h = clamp(r.h, MIN, 1);
    return { x: clamp(r.x, 0, 1 - w), y: clamp(r.y, 0, 1 - h), w, h };
  }

  // ---- joining a new picture to what was known ----
  /** saved: the tree as stored; res: { picks, seen } of the picture. `fresh` forgets the parts it doesn't show. */
  function mergeTree(tree, saved, res, fresh) {
    const keep = !fresh && saved && saved.for === B.sigOf(tree) ? saved : { picks: {}, seen: [] };
    const picks = { ...keep.picks };
    for (const i of res.seen) delete picks[i]; // this picture knows better
    Object.assign(picks, res.picks);
    // points that couldn't be read here (cut by the edge of the screen) but were before
    for (const i of res.unsure || []) if (keep.picks[i]) picks[i] = keep.picks[i];
    return { for: B.sigOf(tree), picks, seen: [...new Set([...(keep.seen || []), ...res.seen])] };
  }
  /** The bottom of a charm's details, captured after its top. */
  const mergeCharm = (a, b) => ({ ...R.mergeItems(a, b), charm: true, set: a.set ?? b.set, setCount: b.setCount ?? a.setCount, ref: a.ref });
  /** A board read again keeps its glyph, which is to be confirmed. */
  function putBoard(list, at, res) {
    const all = Array.from({ length: 5 }, (_x, i) => (list || [])[i] || null);
    const old = all[at];
    all[at] = { id: res.board, rot: res.rot, on: res.on, glyph: old && old.id === res.board ? old.glyph : null, glyphOk: false };
    return all;
  }
  /** The board of the list that a capture is about: a board can only be used once. */
  function boardSlot(list, at, res) {
    const same = (list || []).findIndex((b) => b && b.id === res.board);
    return same >= 0 ? same : at;
  }
  /** Where this item should go instead of `slot`, or null when it fits there. */
  function rightSlot(char, slot, it) {
    if (!it.slotKind || R.fits(it.slotKind, slot)) return null;
    const fit = R.slotsFor(char.cls).filter((s) => R.fits(it.slotKind, s));
    return fit.find((s) => !char.gear[s]) || fit[0] || null;
  }

  return { targets, parts, bigMods, seenOf, progress, find, nextOf, area, cleanArea, mergeTree, mergeCharm, putBoard, boardSlot, rightSlot };
});
