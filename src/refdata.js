/*
 * Website data refreshed from Settings: checks the saved copy (userData/reference-data.json) and puts it in
 * place of the data shipped with the app (tierlist.js, lootfilter-data.js, patchnotes.js, uniques.js).
 * The player's characters, favourites and settings are kept elsewhere and never pass through here.
 *
 * saved copy: { v: 1, ranAt, builds: { <site>: { at, list, loot } }, fr: { GEAR_FR, SKILL_FR, STAT_FR, CHARM_FR }, uniqueIds,
 *   season, notes: { at, data }, uniques: { at, items } }. Each part stands alone: one that is missing, damaged or older
 *   than the data shipped with the app is ignored.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4RefData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SITES = { mobalytics: 'https://mobalytics.gg/', d4builds: 'https://d4builds.gg/', icyveins: 'https://www.icy-veins.com/' };
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const BOOKS = ['GEAR_FR', 'SKILL_FR', 'STAT_FR', 'CHARM_FR'];
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= (max || 160);
  const strs = (v, n) => Array.isArray(v) && v.length <= n && v.every((s) => str(s));
  const ints = (v, n) => Array.isArray(v) && v.length <= n && v.every((x) => Number.isInteger(x) && x > 0);
  const day = (v) => str(v, 10) && DAY.test(v);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  const goodGear = (g, SLOTS) => Array.isArray(g) && own(SLOTS, g[0]) && str(g[1]) && Array.isArray(g[2]) && g[2].length <= 12
    && g[2].every((s) => Array.isArray(s) && str(s[0]) && Number.isInteger(s[1]) && s[1] >= 0 && s[1] <= 9 && (s[2] === 0 || s[2] === 1)) && strs(g[3] || [], 6);
  const goodCharm = (c) => Array.isArray(c) && str(c[0]) && strs(c[1], 8);
  function goodBuild(b, src, TL, U) {
    return isObj(b) && str(b.id, 200) && b.id.startsWith(`${src}-`) && b.src === src && U.CLASSES.includes(b.cls) && isObj(b.name) && str(b.name.en) && str(b.name.fr)
      && (b.author === null || str(b.author)) && (b.updated === null || day(b.updated)) && str(b.url, 300) && b.url.startsWith(SITES[src]) && (b.video === null || /^[\w-]{11}$/.test(b.video))
      && Array.isArray(b.gear) && b.gear.length <= 16 && b.gear.every((g) => goodGear(g, TL.SLOTS)) && strs(b.skills, 6)
      && (b.talisman === null || (isObj(b.talisman) && (b.talisman.seal === null || goodCharm(b.talisman.seal)) && Array.isArray(b.talisman.charms) && b.talisman.charms.length <= 8 && b.talisman.charms.every(goodCharm) && strs(b.talisman.sets, 4)));
  }
  const goodLoot = (l) => isObj(l) && Array.isArray(l.variants) && l.variants.length > 0 && l.variants.length <= 12 && Number.isInteger(l.def) && l.def >= 0 && l.def < l.variants.length
    && (l.guide === null || (typeof l.guide === 'string' && l.guide.length < 20000 && /^[A-Za-z0-9+/=_-]+$/.test(l.guide)))
    && l.variants.every((v) => isObj(v) && typeof v.name === 'string' && v.name.length <= 400 && strs(v.uniques, 30) && ints(v.sets, 10) && Array.isArray(v.slots) && v.slots.length <= 16
      && v.slots.every((s) => Array.isArray(s) && str(s[0], 20) && ints(s[1], 30) && ints(s[2], 30)));
  const both = (o, max) => isObj(o) && str(o.en, max) && str(o.fr, max);

  /** Keeps the parts of a saved copy that are well formed. m: { TL, U, PN } */
  function clean(raw, m) {
    const out = { v: 1, ranAt: null, builds: {}, fr: Object.fromEntries(BOOKS.map((k) => [k, {}])), uniqueIds: {}, season: null, notes: null, uniques: null };
    if (!isObj(raw) || raw.v !== 1) return out;
    if (Number.isFinite(raw.ranAt)) out.ranAt = raw.ranAt;
    for (const src of Object.keys(SITES)) {
      const p = isObj(raw.builds) && raw.builds[src];
      if (!isObj(p) || !day(p.at) || !Array.isArray(p.list) || !p.list.length || p.list.length > 60) continue;
      const list = p.list.filter((b) => goodBuild(b, src, m.TL, m.U));
      if (list.length !== p.list.length || new Set(list.map((b) => b.id)).size !== list.length) continue;
      const loot = {};
      for (const b of list) if (isObj(p.loot) && own(p.loot, b.id) && goodLoot(p.loot[b.id])) loot[b.id] = p.loot[b.id];
      out.builds[src] = { at: p.at, list, loot };
    }
    for (const k of BOOKS) {
      for (const [en, fr] of Object.entries((isObj(raw.fr) && isObj(raw.fr[k]) && raw.fr[k]) || {})) if (str(en) && str(fr) && en !== '__proto__') out.fr[k][en] = fr;
    }
    for (const [n, ids] of Object.entries(isObj(raw.uniqueIds) ? raw.uniqueIds : {})) if (str(n) && n !== '__proto__' && ints(ids, 40)) out.uniqueIds[n] = ids;
    if (Number.isInteger(raw.season) && raw.season >= 16 && raw.season < 1000) out.season = raw.season;
    const n = raw.notes;
    if (isObj(n) && day(n.at) && isObj(n.data)) {
      const d = n.data, P = d.PATCH;
      const ver = (v) => typeof v === 'string' && /^\d+(\.\d+){1,2}$/.test(v);
      if (isObj(P) && ver(P.version) && ver(P.base) && day(P.date) && day(P.baseDate) && isObj(P.url) && ['en', 'fr'].every((l) => str(P.url[l], 300) && P.url[l].startsWith('https://news.blizzard.com/'))
        && Array.isArray(d.SUMMARY) && d.SUMMARY.length && d.SUMMARY.every((s) => both(s, 3000))
        && Array.isArray(d.CLASS_CHANGES) && d.CLASS_CHANGES.every((c) => both(c, 900) && m.U.CLASSES.includes(c.cls) && m.PN.KINDS.includes(c.kind) && ver(c.patch))
        && Array.isArray(d.CRAFTING) && d.CRAFTING.every((c) => both(c, 900) && m.PN.CRAFT_AREAS.includes(c.area))) out.notes = { at: n.at, data: d };
    }
    const u = raw.uniques;
    if (isObj(u) && day(u.at) && Array.isArray(u.items) && u.items.length >= 100 && u.items.length < 2000
      && u.items.every((i) => isObj(i) && Number.isInteger(i.id) && both(i, 120) && (i.cls === 'all' || m.U.CLASSES.includes(i.cls)) && /^[a-z0-9]{2,20}$/.test(i.slot) && Array.isArray(i.bosses) && i.bosses.every((b) => own(m.U.BOSSES, b)))) out.uniques = u;
    return out;
  }

  let shipped = null; // the data the app came with
  function remember(m) {
    if (shipped) return;
    shipped = {
      BUILDS: [...m.TL.BUILDS], SEASON: m.TL.SEASON, CHECKED: m.TL.CHECKED, loot: { ...m.L.BUILDS }, ids: { ...m.L.UNIQUES }, ITEMS: [...m.U.ITEMS],
      notes: { PATCH: { ...m.PN.PATCH }, SUMMARY: [...m.PN.SUMMARY], CLASS_CHANGES: [...m.PN.CLASS_CHANGES], CRAFTING: [...m.PN.CRAFTING] }, books: Object.fromEntries(BOOKS.map((k) => [k, { ...m.TL[k] }])),
    };
  }
  const refill = (list, items) => { list.length = 0; for (const x of items) list.push(x); };
  const reset = (o, from) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, from); };
  const verNum = (v) => { const p = String(v).split('.').map(Number); return (p[0] || 0) * 1e6 + (p[1] || 0) * 1e3 + (p[2] || 0); };

  /**
   * Puts a cleaned copy in place, inside the same objects, so that every tab sees it at once.
   * m: { TL, L, PN, U }. With no copy, the shipped data comes back. Returns when each part was read.
   */
  function apply(pack, m) {
    remember(m);
    const s = shipped;
    const used = { builds: {}, notes: null, uniques: null };
    const builds = [], loot = {};
    for (const src of Object.keys(SITES)) {
      const p = pack && pack.builds[src];
      const fresh = p && p.at >= s.CHECKED;
      used.builds[src] = fresh ? p.at : s.CHECKED;
      const list = fresh ? p.list : s.BUILDS.filter((b) => b.src === src);
      builds.push(...list);
      for (const b of list) { const l = (fresh && p.loot[b.id]) || s.loot[b.id]; if (l) loot[b.id] = l; }
    }
    refill(m.TL.BUILDS, builds);
    reset(m.L.BUILDS, loot);
    reset(m.L.UNIQUES, { ...s.ids, ...(pack ? pack.uniqueIds : {}) });
    for (const k of BOOKS) reset(m.TL[k], { ...(pack ? pack.fr[k] : {}), ...s.books[k] });
    m.TL.CHECKED = Object.values(used.builds).sort()[0]; // the oldest of the three
    m.TL.SEASON = Math.max(s.SEASON, (pack && pack.season) || 0);

    const n = pack && pack.notes;
    const newer = n && verNum(n.data.PATCH.version) > verNum(s.notes.PATCH.version);
    const from = newer ? n.data : s.notes;
    used.notes = n ? n.at : null;
    reset(m.PN.PATCH, from.PATCH);
    for (const k of ['SUMMARY', 'CLASS_CHANGES', 'CRAFTING']) refill(m.PN[k], from[k]);
    m.PN.AUTO = !!newer;

    const u = pack && pack.uniques && pack.uniques.at >= s.CHECKED ? pack.uniques : null;
    used.uniques = u ? u.at : null;
    refill(m.U.ITEMS, u ? u.items : s.ITEMS);
    return used;
  }

  return { SITES, BOOKS, clean, apply };
});
