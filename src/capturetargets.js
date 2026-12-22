/*
 * What can be captured from the game for a character, where it usually is on the screen, and how a new
 * picture is joined to what was already known. Used by the capture overlay and by the Characters tab.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./itemread.js'), require('./charmread.js'), require('./buildstats.js'));
  else root.D4Targets = factory(root.D4TreeDb, root.D4ItemRead, root.D4Charms, root.D4Build);
})(typeof self !== 'undefined' ? self : this, function (Db, R, Charms, B) {
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const picked = (saved, tree) => Object.keys(B.picksOf(saved, tree)).length > 0;

  /**
   * Everything that can be captured for this character: [{ group, items: [{ id, kind, slot, which, done }] }]
   *  id: 'char', 'gear:<slot>', 'talisman', 'skills', 'board:<0-4>', 'charm:<slot>', 'merc:<id>' or 'season'
   *  kind: what the reader has to look for; which: the class or mercenary it belongs to; done: already captured
   */
  function targets(char) {
    const cls = has(Db.CLASSES, char.cls) ? Db.CLASSES[char.cls] : null;
    const one = (kind, id, slot, which, done) => ({ kind, id, slot, which, done: !!done });
    return [
      { group: 'char', items: [one('char', 'char', null, null, Object.keys(char.stats || {}).length)] },
      { group: 'gear', items: R.slotsFor(char.cls).map((s) => one('item', `gear:${s}`, s, null, has(char.gear, s))) },
      { group: 'skills', items: cls ? [one('skills', 'skills', null, char.cls, picked(char.skills, cls.tree))] : [] },
      { group: 'paragon', items: cls ? [0, 1, 2, 3, 4].map((i) => one('board', `board:${i}`, i, char.cls, (char.paragon || [])[i])) : [] },
      { group: 'charms', items: [one('talisman', 'talisman', null, null, char.talisman), ...Charms.SLOTS.map((s) => one('charm', `charm:${s}`, s, null, has(char.charms, s)))] },
      { group: 'mercs', items: Object.keys(Db.MERCS).map((m) => one('merc', `merc:${m}`, m, m, picked(has(char.mercs, m) ? char.mercs[m] : null, Db.MERCS[m].tree))) },
      { group: 'season', items: [one('season', 'season', null, 'season', picked(char.season, Db.SEASON.tree))] },
    ].filter((g) => g.items.length);
  }
  const find = (char, id) => targets(char).flatMap((g) => g.items).find((t) => t.id === id) || null;
  /** The next thing of the same family that hasn't been captured yet. */
  function nextOf(char, id) {
    const g = targets(char).find((x) => x.items.some((t) => t.id === id));
    if (!g) return null;
    const i = g.items.findIndex((t) => t.id === id);
    return [...g.items.slice(i + 1), ...g.items.slice(0, i)].find((t) => !t.done) || null;
  }

  // ---- the area of the screen, as shares of its width and height ----
  const MIN = 0.05;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  /** Where the game shows this, at its usual place. aspect: width / height of the screen. */
  function area(kind, aspect) {
    const right = (w, y, h) => { const s = Math.min(1, w / aspect); return { x: 1 - s, y, w: s, h }; };
    const middle = (w, y, h) => { const s = Math.min(1, w / aspect); return { x: (1 - s) / 2, y, w: s, h }; };
    if (kind === 'char' || kind === 'talisman') return right(0.642, 0, 0.62);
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
    return { for: B.sigOf(tree), picks: { ...picks, ...res.picks }, seen: [...new Set([...(keep.seen || []), ...res.seen])] };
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
  /** Where this item should go instead of `slot`, or null when it fits there. */
  function rightSlot(char, slot, it) {
    if (!it.slotKind || R.fits(it.slotKind, slot)) return null;
    const fit = R.slotsFor(char.cls).filter((s) => R.fits(it.slotKind, s));
    return fit.find((s) => !char.gear[s]) || fit[0] || null;
  }

  return { targets, find, nextOf, area, cleanArea, mergeTree, mergeCharm, putBoard, rightSlot };
});
