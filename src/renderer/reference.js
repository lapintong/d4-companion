/* global D4RefBuild, D4RefParse, D4Tiers, D4LootData, D4PatchNotes, D4Uniques, D4ItemDb, D4TreeDb */
/*
 * The reference build of each class: ticked on a build of Season Tiers S, compared with a character in Global Stats.
 * Ticking one reads its guide in full (refbuild.js) and keeps the result on this PC; it is read again before a
 * comparison when the copy is more than a day old. Only guide pages are asked for: nothing about a character is sent.
 */
(() => {
  const api = window.d4, P = D4RefParse, RB = D4RefBuild;
  const KEY = 'd4.refBuild';
  const DAY = 24 * 3600 * 1000;
  let kept = {}; // class -> { entry: as in tierlist.js, build: read in full | null, title: variant chosen | null }
  try {
    for (const [cls, r] of Object.entries(JSON.parse(localStorage.getItem(KEY)) || {})) {
      if (!r || !r.entry || r.entry.cls !== cls || !D4Tiers.SOURCES[r.entry.src] || !Array.isArray(r.entry.gear)) continue;
      // a copy made with another season's trees is read again
      kept[cls] = { entry: r.entry, build: RB.good(r.build) && r.build.id === r.entry.id ? r.build : null, title: r.title || null };
    }
  } catch { kept = {}; }
  const busy = new Map(); // class -> { id, job }
  const failed = new Set(); // classes whose last reading failed

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch (e) { console.warn('reference build not saved', e.message); } };
  const tell = (cls) => document.dispatchEvent(new CustomEvent('d4:refbuild', { detail: cls }));

  async function text(url) {
    const r = await api.refPage(url);
    if (!r || r.error) throw new Error(`${(r && r.error) || 'network'}: ${url}`);
    return r.text;
  }
  const READ = {
    mobalytics: async (e, names, held) => RB.moba(P.mobaDoc(await text(`https://mobalytics.gg/diablo-4/builds/${e.slug}`)), e, names, held),
    d4builds: async (e, names, held) => {
      const r = await api.refRendered(`https://d4builds.gg/builds/${e.slug}/`, true);
      api.refDone();
      if (!r || r.error) throw new Error((r && r.error) || 'network');
      return RB.d4b(r.data, e, names, held);
    },
    icyveins: async (e, names, held) => {
      const page = await text(`https://www.icy-veins.com/d4/guides/${e.slug}`), at = RB.icyPlanner(page);
      let plan = null;
      if (at) try { plan = JSON.parse(await text(at)); } catch (err) { console.warn('planner build not read', err.message); }
      return RB.icy(new DOMParser().parseFromString(page, 'text/html'), plan, e, names, held);
    },
  };

  /** Reads the guide of a class's reference build. True when a new copy is in place. */
  function read(cls) {
    const r = kept[cls];
    if (!r) return Promise.resolve(false);
    const now = busy.get(cls);
    if (now && now.id === r.entry.id) return now.job;
    const { entry } = r;
    const slug = entry.url.split('/').filter(Boolean).pop();
    const job = (async () => {
      let ok = false;
      try {
        const names = P.names({ TL: D4Tiers, L: D4LootData, PN: D4PatchNotes, U: D4Uniques, I: D4ItemDb, T: D4TreeDb });
        const build = { ...(await READ[entry.src]({ slug, name: entry.name.en, cls }, names, entry)), readAt: Date.now() };
        if (build.id !== entry.id || build.cls !== cls || !RB.good(build)) throw new Error('not the build expected');
        // another build was ticked in the meantime: this one is no longer wanted
        if (kept[cls] && kept[cls].entry.id === entry.id) { kept[cls].build = build; failed.delete(cls); save(); ok = true; }
      } catch (e) {
        console.warn('reference build not read', entry.id, e.message);
        if (kept[cls] && kept[cls].entry.id === entry.id) failed.add(cls);
      }
      if ((busy.get(cls) || {}).id === entry.id) busy.delete(cls);
      tell(cls);
      return ok;
    })();
    busy.set(cls, { id: entry.id, job });
    tell(cls);
    return job;
  }
  const fresh = (cls) => { const r = kept[cls]; return !!(r && r.build && Date.now() - r.build.readAt < DAY && Date.now() >= r.build.readAt); };

  window.D4Reference = {
    get: (cls) => kept[cls] || null,
    has: (id) => Object.values(kept).some((r) => r.entry.id === id),
    busy: (cls) => busy.has(cls), failed: (cls) => failed.has(cls), fresh, read,
    /** One build at a time for each class. */
    mark(entry) {
      const old = kept[entry.cls];
      if (old && old.entry.id === entry.id) return Promise.resolve(false);
      kept[entry.cls] = { entry, build: null, title: null };
      failed.delete(entry.cls);
      save();
      return read(entry.cls);
    },
    unmark(cls) { delete kept[cls]; failed.delete(cls); busy.delete(cls); save(); tell(cls); },
    /** The variant to compare with: the one chosen, else the most detailed. Before a full reading: what Season Tiers S shows. */
    variant(cls) {
      const r = kept[cls];
      if (!r) return null;
      if (!r.build) return { ...r.entry, title: '', tree: null, boards: null, mercs: null, season: null, gems: [], lost: 0 };
      return r.build.variants.find((v) => v.title === r.title) || r.build.variants[r.build.def];
    },
    choose(cls, title) { const r = kept[cls]; if (r) { r.title = title; save(); } },
    /** French name of a word that the shipped data doesn't have. */
    fr: (cls, name) => { const b = kept[cls] && kept[cls].build; return (b && b.fr[name]) || null; },
  };
})();
