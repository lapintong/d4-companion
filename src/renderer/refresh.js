/* global D4RefData, D4RefParse, D4Tiers, D4LootData, D4PatchNotes, D4Uniques, D4ItemDb, D4TreeDb, D4I18n */
/*
 * Settings > "Website data": reads the reference websites again and puts the result in place of the shipped data.
 * Loaded before app.js, so that a copy refreshed earlier is in place before any tab is drawn.
 * Only builds, loot filters, patch notes and unique drops are replaced. Characters, favourites, timers and settings
 * are never read or written here.
 */
(() => {
  const api = window.d4;
  const P = D4RefParse;
  const M = { TL: D4Tiers, L: D4LootData, PN: D4PatchNotes, U: D4Uniques };
  let pack = api.refPack();
  let used = D4RefData.apply(pack, M);

  const PAUSE = 400; // between two pages of a site
  const PARTS = ['mobalytics', 'd4builds', 'icyveins', 'notes', 'uniques'];
  const NAME = { mobalytics: 'Mobalytics', d4builds: 'D4Builds', icyveins: 'Icy Veins' };
  const ID_URL = 'https://raw.githubusercontent.com/Freitag47/diablo4-lootfilter-generator/main/data/';
  const NAME_URL = 'https://raw.githubusercontent.com/josdemmers/Diablo4Companion/master/D4Companion/Data/';

  const $ = (s) => document.querySelector(s);
  const T = (k, v) => window.D4App.T(k, v);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const today = () => new Date().toISOString().slice(0, 10);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const state = {}; // part -> { key, vars, cls }
  let running = false;
  let finished = null; // key of the line shown under the button

  async function page(url) {
    const r = await api.refPage(url);
    if (!r || r.error) throw new Error(`${(r && r.error) || 'network'}: ${url}`);
    return r.text;
  }
  const html = (text) => new DOMParser().parseFromString(text, 'text/html');
  const json = async (url) => JSON.parse(await page(url));

  // ---- the three build sites ----
  const SITE = {
    mobalytics: {
      tier: async () => P.mobaTier(html(await page('https://mobalytics.gg/diablo-4/tier-list'))),
      load: async (e) => P.mobaDoc(await page(`https://mobalytics.gg/diablo-4/builds/${e.slug}`)),
      date: P.mobaDate, read: P.mobaBuild,
    },
    d4builds: {
      tier: async () => P.d4bTier(await json('https://d4builds.gg/page-data/tierlist/page-data.json')),
      load: async (e) => {
        const r = await api.refRendered(`https://d4builds.gg/builds/${e.slug}/`);
        if (!r || r.error) throw new Error((r && r.error) || 'network');
        return r.data;
      },
      date: P.d4bDate, read: P.d4bBuild,
    },
    icyveins: {
      tier: async () => P.icyTier(html(await page('https://www.icy-veins.com/d4/guides/endgame-tier-list/'))),
      load: async (e) => html(await page(`https://www.icy-veins.com/d4/guides/${e.slug}`)),
      date: (d) => P.icyMeta(d).updated, read: P.icyBuild,
    },
  };

  async function readSite(src, ctx) {
    const s = SITE[src];
    const entries = await s.tier();
    if (entries.length < 3) throw new Error('S tier not found');
    const at = used.builds[src];
    const list = [], loot = {};
    let changed = 0, failed = 0;
    for (const [i, e] of entries.entries()) {
      show(src, 'ref.st.reading', { i: i + 1, n: entries.length });
      const id = `${src}-${e.slug}`;
      const held = M.TL.BUILDS.find((b) => b.id === id);
      const keep = () => { list.push(held); if (M.L.BUILDS[id]) loot[id] = M.L.BUILDS[id]; };
      try {
        const doc = await s.load(e);
        const date = s.date(doc);
        // a guide untouched since the app last read it keeps the entry the app has, unless its gear was never read
        if (held && held.gear.length && date && date < at) keep();
        else {
          const r = s.read(doc, e, ctx.N, held, ctx.ids ? ctx.ids.members : []);
          const entry = P.tierEntry(r);
          // a guide whose gear can't be read keeps what was read before
          if (held && held.gear.length && !entry.gear.length) { keep(); failed++; } else {
            list.push(entry);
            changed++;
            if (e.season) ctx.season = Math.max(ctx.season, e.season);
            if (ctx.ids) { const l = P.lootBuild(r, M.L, ctx.ids); loot[id] = l.entry; Object.assign(ctx.uniqueIds, l.uniques); }
          }
        }
      } catch (err) {
        console.warn('guide not read', id, err.message);
        failed++;
        if (held) keep();
      }
      await wait(PAUSE);
    }
    if (failed > entries.length / 3) throw new Error(`${failed} guides of ${entries.length} not read`);
    ctx.next.builds[src] = { at: today(), list, loot };
    return { key: failed ? 'ref.st.builds.part' : 'ref.st.builds', vars: { n: list.length, changed, failed }, cls: failed ? 'warn' : 'ok' };
  }

  async function readNotes(ctx) {
    const base = 'https://news.blizzard.com';
    const en = P.notesLink(html(await page(`${base}/en-us/feed/diablo-4`)));
    if (!en) throw new Error('patch notes not found');
    const outline = P.notesOutline(html(await page(base + en.path)));
    const newest = outline[0] && outline[0].version;
    if (!newest) throw new Error('no patch in the article');
    if (P.verNum(newest) <= P.verNum(M.PN.PATCH.version)) return { key: 'ref.st.notes.same', vars: { v: M.PN.PATCH.version }, cls: 'ok' };
    await wait(PAUSE);
    const fr = P.notesLink(html(await page(`${base}/fr-fr/feed/diablo-4`)), en.id);
    if (!fr) return { key: 'ref.st.notes.noFr', vars: { v: newest }, cls: 'warn' };
    let data;
    try { data = P.patchNotes(outline, P.notesOutline(html(await page(base + fr.path))), { en: base + en.path, fr: base + fr.path }); } catch (e) {
      if (/French/.test(e.message)) return { key: 'ref.st.notes.noFr', vars: { v: newest }, cls: 'warn' };
      throw e;
    }
    ctx.next.notes = { at: today(), data };
    return { key: 'ref.st.notes.new', vars: { v: newest }, cls: 'ok' };
  }

  async function readUniques(ctx) {
    if (!ctx.ids) throw new Error('game ids not available');
    const slug = (M.TL.BUILDS.find((b) => b.src === 'd4builds') || {}).url.split('/').filter(Boolean).pop();
    const loot = P.d4bLoot(await json(`https://d4builds.gg/page-data/builds/${slug}/page-data.json`));
    const r = P.uniques(M.U.ITEMS, loot, ctx.ids.rows, ctx.N);
    const old = new Map(M.U.ITEMS.map((i) => [i.id, [...i.bosses].sort().join()]));
    const changed = r.items.filter((i) => old.get(i.id) !== [...i.bosses].sort().join()).length;
    ctx.next.uniques = { at: today(), items: r.items };
    return { key: r.skipped.length ? 'ref.st.uniques.part' : 'ref.st.uniques', vars: { n: r.items.length, changed, skipped: r.skipped.length }, cls: r.skipped.length ? 'warn' : 'ok' };
  }

  async function run() {
    if (running) return;
    running = true;
    finished = null;
    PARTS.forEach((p) => show(p, 'ref.st.waiting'));
    const next = structuredClone(pack);
    const ctx = { next, season: M.TL.SEASON, uniqueIds: next.uniqueIds, ids: null, N: null };
    let ok = 0; // parts read, even with a gap
    try {
      // French names of the newest aspects and uniques, and the ids the game's loot filter uses
      let extra = null;
      try {
        const files = [];
        for (const f of ['Aspects.enUS', 'Aspects.frFR', 'Uniques.enUS', 'Uniques.frFR']) files.push(JSON.parse((await page(`${NAME_URL}${f}.json`)).replace(/^\uFEFF/, '')));
        extra = { ASPECTS: P.officialNames(files[0], files[1]), UNIQUES: P.officialNames(files[2], files[3]) };
      } catch (e) { console.warn('newest French names not read', e.message); }
      try { ctx.ids = P.gameIds(await json(`${ID_URL}uniques.json`), await json(`${ID_URL}talisman_sets.json`), M.L); } catch (e) { console.warn('game ids not read', e.message); }
      const I = extra ? { ASPECTS: [...D4ItemDb.ASPECTS, ...extra.ASPECTS], UNIQUES: [...D4ItemDb.UNIQUES, ...extra.UNIQUES] } : D4ItemDb;
      ctx.N = P.names({ ...M, I, T: D4TreeDb });

      const jobs = { mobalytics: () => readSite('mobalytics', ctx), d4builds: () => readSite('d4builds', ctx), icyveins: () => readSite('icyveins', ctx), notes: () => readNotes(ctx), uniques: () => readUniques(ctx) };
      // different sites are read side by side; each one is asked for one page at a time
      const one = async (p) => {
        show(p, 'ref.st.start');
        try { const r = await jobs[p](); ok++; show(p, r.key, r.vars, r.cls); } catch (e) { console.warn(p, 'not refreshed:', e.message); show(p, 'ref.st.failed', {}, 'err'); }
      };
      await Promise.all([one('mobalytics'), one('icyveins'), one('notes'), one('d4builds').then(() => one('uniques'))]);
      if (!ok) { finished = 'ref.none'; return; }
      for (const k of D4RefData.BOOKS) Object.assign(next.fr[k], ctx.N.used[k]);
      next.season = ctx.season;
      next.ranAt = Date.now();
      const r = await api.refSave(next);
      if (!r || r.error) { finished = 'ref.saveFail'; return; }
      put(r.pack);
      finished = PARTS.every((p) => state[p].cls === 'ok') ? 'ref.done' : 'ref.donePart';
      if (ctx.N.missing.size) console.info('no official French name yet:', [...ctx.N.missing].join('; '));
    } catch (e) {
      console.error('refresh failed', e);
      finished = 'ref.none';
    } finally {
      api.refDone();
      running = false;
      draw();
    }
  }
  function put(p) {
    pack = p;
    used = D4RefData.apply(pack, M);
    window.D4App.dataRefreshed();
  }
  async function reset() {
    const r = await api.refReset();
    if (!r || r.error) { finished = 'ref.saveFail'; draw(); return; }
    put(r.pack);
    PARTS.forEach((p) => delete state[p]);
    finished = 'ref.wasReset';
    draw();
  }

  // ---- display ----
  function show(part, key, vars, cls) { state[part] = { key, vars, cls }; draw(); }
  const lang = () => window.D4App.lang();
  const day = (iso) => new Intl.DateTimeFormat(D4I18n.locale(lang()), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
  const partName = (p) => (NAME[p] ? T('ref.part.site', { site: NAME[p] }) : T(`ref.part.${p}`));
  function heldText(p) {
    if (NAME[p]) return T('ref.held', { date: day(used.builds[p]) });
    if (p === 'notes') return T('ref.heldPatch', { v: M.PN.PATCH.version, date: day(M.PN.PATCH.date) });
    return T('ref.held', { date: day(used.uniques || M.TL.CHECKED) });
  }
  function draw() {
    if (!window.D4App) return;
    $('#ref-list').replaceChildren(...PARTS.map((p) => {
      const li = el('li');
      li.appendChild(el('span', null, partName(p)));
      const s = state[p];
      li.appendChild(el('span', `ref-state ${(s && s.cls) || 'muted'}`, s ? T(s.key, s.vars) : heldText(p)));
      return li;
    }));
    $('#btn-ref').disabled = running;
    $('#btn-ref').textContent = T(running ? 'ref.running' : 'ref.button');
    $('#btn-ref-reset').hidden = running || !pack.ranAt;
    const msg = $('#ref-msg');
    msg.textContent = finished ? T(finished) : running ? T('ref.wait') : pack.ranAt ? T('ref.last', { date: new Intl.DateTimeFormat(D4I18n.locale(lang()), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(pack.ranAt)) }) : '';
    msg.className = `hint upd-msg${finished === 'ref.done' ? ' ok' : ''}`;
  }

  // ---- thank-you section: who the app owes its data and tools to (what each one gave is in i18n.js) ----
  const CREDITS = {
    sites: [
      ['mobalytics', 'Mobalytics', 'https://mobalytics.gg/diablo-4'], ['d4builds', 'D4Builds', 'https://d4builds.gg/'], ['icyveins', 'Icy Veins', 'https://www.icy-veins.com/d4/'],
      ['maxroll', 'Maxroll', 'https://maxroll.gg/d4'], ['infinitybuilds', 'Infinity Builds', 'https://infinitybuilds.gg/'], ['wowhead', 'Wowhead', 'https://www.wowhead.com/diablo-4'], ['game8', 'Game8', 'https://game8.co/games/Diablo-4'],
      ['blizzard', 'Blizzard Entertainment', 'https://news.blizzard.com/'], ['d4guides', 'd4guides.gg', 'https://d4guides.gg/'], ['radmage', 'RadMage', null], ['youtube', 'YouTube', 'https://www.youtube.com/'],
      ['webcompanion', 'D4 Companion (web), joaopmanso', 'https://github.com/joaopmanso/d4companion'], ['dmgcalc', 'D4 Damage Calc, jlian', 'https://github.com/jlian/d4-damage-calc'], ['auscraft', 'AusCraft D4 Theorycraft', 'https://d4theorycraft.auscraft.games/'],
    ],
    code: [
      ['electron', 'Electron', 'https://github.com/electron/electron'], ['tesseractjs', 'tesseract.js, naptha', 'https://github.com/naptha/tesseract.js'], ['tesseract', 'Tesseract OCR', 'https://github.com/tesseract-ocr/tesseract'],
      ['builder', 'electron-builder', 'https://github.com/electron-userland/electron-builder'],
    ],
    data: [
      ['d4companion', 'Diablo4Companion, josdemmers', 'https://github.com/josdemmers/Diablo4Companion'], ['d4data', 'd4data, DiabloTools', 'https://github.com/DiabloTools/d4data'],
      ['lfgen', 'diablo4-lootfilter-generator, Freitag47', 'https://github.com/Freitag47/diablo4-lootfilter-generator'], ['lootbench', 'D4LootBench, ThunderEagle', 'https://github.com/ThunderEagle/D4LootBench'],
      ['codec', 'd4-lootfilter-codec, alcaras', 'https://github.com/alcaras/d4-lootfilter-codec'], ['viewer', 'diablo4-loot-filter-viewer, fnuecke', 'https://github.com/fnuecke/diablo4-loot-filter-viewer'],
    ],
  };
  function credits() {
    for (const [group, rows] of Object.entries(CREDITS)) {
      $(`#thx-${group}`).replaceChildren(...rows.map(([id, name, url]) => {
        const li = el('li');
        const a = el(url ? 'a' : 'b', null, name);
        if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        li.append(a, el('small', 'muted', T(`thx.${id}`)));
        return li;
      }));
    }
  }

  // this script is at the end of the page: its elements exist, and the event can come before DOMContentLoaded
  $('#btn-ref').addEventListener('click', run);
  $('#btn-ref-reset').addEventListener('click', reset);
  document.addEventListener('d4:language', () => { draw(); credits(); }); // also fired once the settings are loaded
  window.D4Refresh = { CREDITS };
})();
