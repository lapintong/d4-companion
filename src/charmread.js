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
    { kind: 'charm', set: null, en: 'Hellfire Torch', fr: 'Torche des flammes infernales' },
    { kind: 'seal', set: null, en: 'Annihilus', fr: 'Annihilus' },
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

  // ---- lines that name a set: "+1 Set count to Tal Rasha's Threefold Way", "Tal Rasha's Threefold Way: +8% Fire Damage" ----
  const SET_NAMES = Db.SETS.flatMap((s, i) => [...new Set(both(s.n))].map((n) => [i, letters(n)]));
  const lineMemo = new Map();
  /** { set, count } for a line that adds pieces, { set, stat } for a stat tied to a set, or null. lang: of the text */
  function setLine(text, lang) {
    const id = `${lang}|${text}`;
    if (!lineMemo.has(id)) lineMemo.set(id, readLine(String(text || ''), lang));
    return lineMemo.get(id);
  }
  function setIn(t) { // the set named in these letters, a few of them misread
    let best = null;
    for (const [i, n] of SET_NAMES) {
      if (n.length > t.length + 2) continue;
      if (t.includes(n)) { if (!best || best.s < 1 || n.length > best.n) best = { i, s: 1, n: n.length }; continue; }
      if (n.length < 9) continue; // short names (Mastery, Survival) are common words
      for (let k = 0; k + n.length <= t.length + 2; k++) { const s = likeness(t.slice(k, k + n.length), n); if (s > 0.84 && (!best || s > best.s)) best = { i, s, n: n.length }; }
    }
    return best && best.i;
  }
  function readLine(text, lang) {
    const cut = text.indexOf(':');
    const plus = text.match(/^\W*(\d)\s+(?=\p{L})/u);
    if (plus && /set count|d[eé]compte|ensemble|pi[eè]ce/i.test(text)) { const set = setIn(letters(text)); if (set !== null) return { set, count: Number(plus[1]) }; }
    const at = cut > 0 ? cut : text.search(/[+x]?\s?\d/);
    if (at < 4) return null;
    const head = letters(text.slice(0, at)), set = setIn(head);
    if (set === null || !both(Db.SETS[set].n).some((n) => Math.abs(letters(n).length - head.length) < 5)) return null;
    const stat = R.parseStat(text.slice(at).replace(/^[:\s]+/, ''), lang || 'en');
    return stat && stat.key ? { set, stat } : { set };
  }
  const textOf = (st, it) => (st.key && !st.text ? '' : st.text || R.statText(st, it.lang || 'en'));
  /** Every such line of these items: [{ slot, set, count? , stat? }] */
  function setLines(items) {
    const out = [];
    for (const [slot, it] of Object.entries(items || {})) {
      if (!it) continue;
      let named = null; // the set can be alone on its line, above the stat
      for (const st of it.stats || []) {
        const l = setLine(textOf(st, it), it.lang);
        if (l && (l.count || l.stat)) out.push({ slot, ...l, ga: st.ga });
        else if (named !== null && st.key) out.push({ slot, set: named, stat: st, own: true });
        named = l && !l.count && !l.stat ? l.set : null;
      }
      const more = it.power && /set count/i.test(it.power.text) ? setLine(it.power.text.split(/[.\n]/)[0], it.lang) : null;
      if (more && more.count) out.push({ slot, ...more });
    }
    return out;
  }

  // ---- what a seal allows ----
  const SEAL_SLOTS = { 'Magic Horadric Seal': 3, 'Rare Horadric Seal': 4, 'Legendary Horadric Seal': 5, 'Seal of the Severed Finger': 5 };
  const SEAL_UNIQUES = { 'Seal of the Severed Finger': 1, 'Seal of the Golden Epiphany': 2 };
  /** { slots, uniques, less }: charms it holds, unique charms among them, pieces that a set bonus needs less. */
  function sealRules(charms) {
    const seal = charms && charms.seal, name = seal && seal.ref ? seal.ref.en : '';
    const texts = seal ? [...(seal.stats || []).map((s) => textOf(s, seal)), seal.power ? seal.power.text : ''].map((t) => R.plain(t)) : [];
    const find = (re) => Math.max(0, ...texts.map((t) => Number((t.match(re) || [])[1]) || 0));
    // "Can equip up to 3 Unique Charms" on the seal's own window, "Can equip 2 more Unique Charm" in the game's list of stats
    const total = Math.max(find(/can equip (?:up to )?(\d) unique charm/), 1 + find(/can equip (\d) more unique charm/), 1 + (SEAL_UNIQUES[name] || 0));
    const torch = SLOTS.slice(1).some((s) => charms && charms[s] && /hellfire torch/i.test(charms[s].ref ? charms[s].ref.en : charms[s].name || ''));
    return {
      slots: Math.min(6, (SEAL_SLOTS[name] || 6) + find(/\+?\s?(\d) (?:charm slots?|emplacements? de charme)/)), uniques: total + (torch ? 1 : 0),
      less: name === 'Seal of the Diamond Mind' || texts.some((t) => /number of (?:items|charms) needed for set|nombre (?:d'objets|de charmes) .*ensemble/.test(t)) ? 1 : 0,
    };
  }

  /**
   * charms: { slot: item } -> [{ set, worn, gear, count, tiers: [[needed, text, active, needed with this seal]] }]
   * Each charm of a set counts once. extra: { set index: pieces added }, set by the player; without it, they come from
   * the "+1 Set count" lines of the gear and charms, or from the count that a captured charm showed.
   * cls: sets of another class give nothing.
   */
  function activeSets(charms, extra = {}, gear = {}, cls = null) {
    const n = {}, shown = {}, more = {};
    for (const it of Object.values(charms || {})) {
      if (!it || it.set == null || !Db.SETS[it.set]) continue;
      (n[it.set] = n[it.set] || new Set()).add(letters(it.ref ? it.ref.en : it.name));
      if (it.setCount) shown[it.set] = Math.max(shown[it.set] || 0, it.setCount);
    }
    for (const l of [...setLines(gear), ...setLines(charms)]) if (l.count) more[l.set] = (more[l.set] || 0) + l.count;
    const { less } = sealRules(charms);
    const all = new Set([...Object.keys(n), ...Object.keys(more), ...Object.keys(extra || {}).filter((k) => extra[k] > 0 && Db.SETS[k])]);
    return [...all].filter((k) => !cls || !Db.SETS[k].cls || Db.SETS[k].cls === cls).map((k) => {
      const worn = n[k] ? n[k].size : 0, auto = more[k] || 0;
      const count = extra && extra[k] != null ? worn + Number(extra[k]) : Math.max(worn + auto, shown[k] || 0);
      return { set: Number(k), worn, gear: auto, count, tiers: Db.SETS[k].tiers.map(([need, t]) => { const real = Math.max(2, need - less); return [need, t, count >= real, real]; }) };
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

  return { SLOTS, setLine, setLines, sealRules, places, LIST, identify, isCharmHead, splitSet, activeSets, likeness, letters };
});
