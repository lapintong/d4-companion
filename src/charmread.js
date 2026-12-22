/*
 * Talisman charms and seals: which one a captured tooltip shows, and which set bonuses are active.
 * Shared by the main process, the renderer and the tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./itemread.js'));
  else root.D4Charms = factory(root.D4TreeDb, root.D4ItemRead);
})(typeof self !== 'undefined' ? self : this, function (Db, R) {
  const SLOTS = ['seal', 'charm1', 'charm2', 'charm3', 'charm4', 'charm5', 'charm6'];
  const both = (n) => (Array.isArray(n) ? n : [n, n]);
  const LIST = [
    ...Db.SETS.flatMap((s, i) => s.charms.map((n) => ({ kind: 'charm', set: i, en: both(n)[0], fr: both(n)[1] }))),
    ...Db.CHARMS.map((n) => ({ kind: 'charm', set: null, en: both(n)[0], fr: both(n)[1] })),
    ...Db.SEALS.map((n) => ({ kind: 'seal', set: null, en: both(n)[0], fr: both(n)[1] })),
  ];
  const letters = (s) => R.plain(s).replace(/[^a-z]/g, '');
  function likeness(a, b) { // share of common letter pairs
    if (a.length < 2 || b.length < 2) return 0;
    const m = {};
    for (let i = 0; i < a.length - 1; i++) { const p = a.slice(i, i + 2); m[p] = (m[p] || 0) + 1; }
    let c = 0;
    for (let i = 0; i < b.length - 1; i++) { const p = b.slice(i, i + 2); if (m[p] > 0) { m[p]--; c++; } }
    return (2 * c) / (a.length + b.length - 2);
  }
  /** The charm or seal with this name (OCR slips allowed), or null. */
  function identify(name, min = 0.62) {
    const n = letters(name);
    let best = null, second = 0;
    for (const e of LIST) {
      const s = Math.max(likeness(n, letters(e.en)), likeness(n, letters(e.fr)));
      if (!best || s > best.s) { second = best ? best.s : 0; best = { e, s }; } else if (s > second) second = s;
    }
    // the charms of a set differ by their first word only, which the game's ornate capitals make hard to read: its initial is enough
    if (best && best.s >= min && best.e.set != null) {
      const w = R.plain(name).match(/([a-z]{3,})\W+(?:of|df|de|du|des|d)\b/);
      const same = w && LIST.filter((e) => e.set === best.e.set && letters(e.en)[0] === w[1][0]);
      if (same && same.length === 1) return { ...same[0], score: best.s, sure: true };
    }
    return best && best.s >= min ? { ...best.e, score: best.s, sure: best.s - second > 0.02 } : null;
  }
  const isCharmHead = (t) => /\b(set charm|charme?|horadric seal|sceau)\b/i.test(t);

  /**
   * Cuts what a set charm's tooltip says about its set (members, bonuses) from its own stats.
   * rows: [{ text }] -> { rows, set: index | null, count: pieces worn as the game counts them | null }
   */
  function splitSet(rows) {
    const names = Db.SETS.flatMap((s, i) => both(s.n).map((n) => [i, letters(n)]));
    let cut = rows.length, set = null, count = null;
    rows.forEach((r, k) => {
      const m = r.text.match(/\(\s*(\d)\s*\/\s*(\d)\s*\)/);
      const t = letters(r.text.replace(/\(.*$/, ''));
      const hit = t.length > 5 && !/\d/.test(r.text.replace(/\(.*$/, '')) ? names.map(([i, n]) => [i, likeness(t, n)]).sort((a, b) => b[1] - a[1])[0] : null;
      if (hit && hit[1] > 0.8) { if (set === null) set = hit[0]; cut = Math.min(cut, k); }
      if (m) { count = Number(m[1]); cut = Math.min(cut, k); }
      if (/^\W{0,3}\(?[235Z]\)? ?\W?\s?(set|ensemble|pi[eè]ces)\b/i.test(r.text)) cut = Math.min(cut, k);
    });
    return { rows: rows.slice(0, cut), set, count };
  }

  /** charms: { slot: item } -> [{ set, count, tiers: [[needed, text, active]] }]. extra: { set index: pieces added by gear } */
  function activeSets(charms, extra = {}) {
    const n = {}, shown = {};
    for (const it of Object.values(charms || {})) {
      if (!it || it.set == null || !Db.SETS[it.set]) continue;
      (n[it.set] = n[it.set] || new Set()).add(letters(it.ref ? it.ref.en : it.name));
      if (it.setCount) shown[it.set] = Math.max(shown[it.set] || 0, it.setCount);
    }
    return Object.keys(n).map((k) => {
      const worn = n[k].size;
      const count = extra[k] != null ? worn + Number(extra[k]) : Math.max(worn, shown[k] || 0);
      return { set: Number(k), worn, count, tiers: Db.SETS[k].tiers.map(([need, t]) => [need, t, count >= need]) };
    }).sort((a, b) => b.count - a.count);
  }

  // Where the pieces are on the picture of the talisman page (shares of its width and height): six charms around the seal
  const CENTRE = [0.501, 0.562];
  const RING = [[0.501, 0.34], [0.686, 0.451], [0.686, 0.674], [0.501, 0.785], [0.316, 0.674], [0.316, 0.451]];
  /** { slot: [x, y] }. A charm goes where the mouse was when it was captured; the others take the places left, clockwise. */
  function places(charms) {
    const out = { seal: CENTRE }, free = [...RING];
    const mine = SLOTS.slice(1);
    for (const s of mine) {
      const p = charms && charms[s] && charms[s].point;
      if (!p || p.x == null || p.y == null) continue;
      const far = (q) => Math.hypot(p.x - q[0], p.y - q[1]);
      const best = [...free].sort((a, b) => far(a) - far(b))[0];
      if (best && far(best) < 0.12) { out[s] = best; free.splice(free.indexOf(best), 1); }
    }
    for (const s of mine) if (!out[s]) out[s] = free.shift();
    return out;
  }

  return { SLOTS, places, LIST, identify, isCharmHead, splitSet, activeSets, likeness, letters };
});
