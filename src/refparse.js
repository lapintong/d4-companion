/*
 * Reads the reference websites' pages for "Refresh website data" (Settings).
 *
 * main.js downloads the pages (src/refsources.js lists the only addresses it may open); the functions here
 * turn them into the same shapes as tierlist.js, lootfilter-data.js, patchnotes.js and uniques.js.
 * Pages are parsed as inert documents (DOMParser) or JSON: nothing in them runs, and only plain text is kept.
 * No Electron dependency: test/refparse.test.js runs it in Node.
 *
 * Names: the sites are in English. Official French names come from the data the app already ships
 * (names() below). A name without one stays in English and is counted, never translated by the app.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4RefParse = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CLASSES = {
    barbarian: 'Barbare', druid: 'Druide', necromancer: 'Nécromancien', rogue: 'Voleur',
    sorcerer: 'Sorcier', spiritborn: 'Sacresprit', paladin: 'Paladin', warlock: 'Démoniste',
  };
  const MAIN = { barbarian: 'Strength', paladin: 'Strength', rogue: 'Dexterity', spiritborn: 'Dexterity', sorcerer: 'Intelligence', necromancer: 'Intelligence', druid: 'Willpower', warlock: 'Willpower' };
  const tidy = (s) => String(s == null ? '' : s).replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  const norm = (s) => tidy(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const classOf = (s) => Object.keys(CLASSES).find((c) => new RegExp(`\\b${c}\\b`, 'i').test(String(s || ''))) || null;
  const isoDay = (s) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); };
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  /** "December 5, 2026" / "December 1st, 2026" -> 2026-12-05 */
  function dayFromText(s) {
    const m = String(s || '').match(/\b([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/);
    const i = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
    return i < 0 ? null : `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  const youtubeId = (s) => { const m = String(s || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^"\s]*&)?v=|embed\/|shorts\/)|youtu\.be\/|img\.youtube\.com\/vi\/|i\.ytimg\.com\/vi\/)([\w-]{11})(?![\w-])/); return m ? m[1] : null; };

  // ---------------------------------------------------------------------------------------
  // Names: one spelling per stat, item and skill, with its official French name when known
  // ---------------------------------------------------------------------------------------
  // D4Builds lists the kind of weapon among its stats: "1h Sword: 50% Critical Strike Damage"
  const WEAPON_TYPE = /^(?:(?:1h|2h|one-handed|two-handed)\s+)?(?:wand|dagger|axe|sword|mace|scythe|flail|staff|quarterstaff|glaive|polearm|bow|crossbow|focus|totem|shield)(?::.*)?$/i;
  const STAT_ALIASES = {
    'ranks to wolf skills': 'Ranks to Werewolf Skills',
    'enemies are petrified for seconds': 'Petrify Duration',
    'mana when a mastery skill is triggered': 'Mana When a Mastery Skill Triggers',
    'maximum mana': 'Maximum Resource', 'maximum fury': 'Maximum Resource', 'maximum spirit': 'Maximum Resource', 'maximum essence': 'Maximum Resource',
    'maximum energy': 'Maximum Resource', 'maximum vigor': 'Maximum Resource', 'maximum faith': 'Maximum Resource', 'maximum wrath': 'Maximum Resource',
    'max life': 'Maximum Life', 'maximum resources': 'Maximum Resource', 'maximum resolve': 'Maximum Resolve Stacks', 'weapon damage min': 'Weapon Damage', resistances: 'Resistance to All Elements', 'vulnerability damage multiplier': 'Vulnerable Damage Multiplier', 'critical damage multiplier': 'Critical Strike Damage Multiplier', 'move speed': 'Movement Speed', deterity: 'Dexterity', 'traps arm faster': 'Trap Arm Speed', 'traps arm x seconds faster': 'Trap Arm Speed', 'ranks to shadow imbue': 'Ranks to Shadow Imbuement', 'crit chance': 'Critical Strike Chance', 'critical chance': 'Critical Strike Chance',
    'crit damage': 'Critical Strike Damage', 'all resistance': 'Resistance to All Elements', 'all resistances': 'Resistance to All Elements',
    'all damage multipler': 'All Damage Multiplier', 'maximum evade charge': 'Maximum Evade Charges', 'all skills': 'Ranks to All Skills',
  };

  /** o: { TL: tierlist.js, U: uniques.js, L: lootfilter-data.js, I: itemdb.js, T: treedb.js } */
  function names(o) {
    const { TL, U, L, I, T } = o;
    const stats = new Map(), items = new Map(), skills = new Map(), charms = new Map();
    const put = (map, en, fr) => { const k = norm(en); if (k && !map.has(k)) map.set(k, [tidy(en), fr ? tidy(fr).replace(/'/g, '’') : null]); };
    put(stats, 'Maximum Ferocity Stacks', 'Cumuls de férocité maximum'); // the words of the aspect "farouche"
    put(charms, 'Seal', 'Sceau'); // a guide that asks for any seal
    for (const [en, fr] of Object.entries(TL.STAT_FR)) put(stats, en, fr);
    for (const a of L.AFFIXES) put(stats, a[1], a[2]);
    for (const u of U.ITEMS) { put(items, u.en, u.fr); put(charms, u.en, u.fr); }
    for (const [en, fr] of Object.entries(TL.GEAR_FR)) put(items, en, fr);
    for (const [en, fr] of Object.entries(TL.CHARM_FR)) put(charms, en, fr);
    for (const [en, fr] of Object.entries(TL.SKILL_FR)) put(skills, en, fr);
    if (I) {
      // "+#% Lightning Damage", "+#% aux dégâts de foudre"
      for (const [en, fr] of I.AFFIXES || []) {
        const e = en.match(/^\+?#%? ([^#]+)$/), g = (fr || '').match(/^\+?#\s?%? (?:de |d[’']|aux |au |à la |à l[’'])?([^#]+)$/);
        if (e && g && !/^to /i.test(e[1])) put(stats, e[1], capital(g[1]));
      }
      for (const [en, fr] of I.UNIQUES) { put(items, en, fr); put(charms, en, fr); }
      for (const [en, fr] of I.ASPECTS) put(items, /^of /i.test(en) ? `Aspect ${en}` : `${en} Aspect`, fr && fr !== en ? `Aspect ${fr}` : null);
    }
    // tempers such as "Poison Damage" take the words of "Poison Damage Multiplier" ("Dégâts de poison [x]")
    for (const [en, fr] of [...stats.values()]) {
      if (/ Damage Multiplier$/.test(en) && / \[x\]$/.test(fr || '')) put(stats, en.replace(/ Multiplier$/, ''), fr.replace(/ \[x\]$/, ''));
    }
    if (T) {
      for (const s of T.SETS || []) for (const c of s.charms || []) put(charms, c[0], c[1]);
      for (const c of [...(T.CHARMS || []), ...(T.SEALS || [])]) { const n = Array.isArray(c[0]) ? c[0] : c; put(charms, n[0], n[1]); }
      for (const c of Object.values(T.CLASSES || {})) for (const n of c.tree.nodes) if (Array.isArray(n.n)) put(skills, n.n[0], n.n[1]);
    }
    const missing = new Set();
    const used = { GEAR_FR: {}, SKILL_FR: {}, STAT_FR: {}, CHARM_FR: {} };
    const look = (map, book, en) => {
      en = tidy(en);
      const hit = map.get(norm(en));
      const name = hit ? hit[0] : en;
      if (hit && hit[1]) { if (!(name in TL[book])) used[book][name] = hit[1]; } else if (!(name in TL[book])) missing.add(name);
      return name;
    };
    /** The skill's name: the sites add marks of their own ("Rampage-v2"), a variant ("Counterattack of the Swarm") or call a demon's order "Summon". */
    const skill = (en) => {
      const s = tidy(en).replace(/-v\d+$/i, '').replace(/\bVollach\b/, 'Valloch');
      if (skills.has(norm(s))) return look(skills, 'SKILL_FR', s);
      const order = s.replace(/^Summon /, 'Command ');
      if (skills.has(norm(order))) return look(skills, 'SKILL_FR', order);
      const base = s.split(/ of /)[0];
      return look(skills, 'SKILL_FR', skills.has(norm(base)) ? base : s);
    };
    const known = (en) => stats.has(norm(en));

    /** The app's name of a stat, or null when the text is not a stat. */
    function stat(text) {
      let s = tidy(text).replace(/-sealaffix-.*$/i, '').replace(/[ -]talisman$/i, '').replace(/\[guaranteed[^\]]*\]/i, '').replace(/^(?:[+\-#.\s]+|\d+[.)]\s*|(?:x|#|\d+)?%\s*|\d+[ -](?=[a-z]))+/i, '').replace(/\s*\(x\d+\)$/i, '').replace(/\b(imbuement)s\b/i, '$1').replace(/ by [\d.]+ seconds?$/i, '')
        .replace(/\s*\/\s*(?=.* Multiplier$)/, '/').replace(/\s*\((?:[^()]*\s-\s)?(?:offensive|defensive|resource|weapons?|mobility|utility)\)\s*$/i, '').trim();
      if (!s || /^(horadric affix|transfigure|weapon type|tempering stat \d*|stat \d*|none|empty|charm[ -]slots?|.*charm[ -]slot[ -]count)$/i.test(s) || WEAPON_TYPE.test(s)) return null;
      s = s.replace(/^Resistance\s*[–—-]\s*(\w+)$/i, '$1 Resistance');
      let k = norm(s);
      if (STAT_ALIASES[k]) { s = STAT_ALIASES[k]; k = norm(s); }
      if (/^lucky hit .*restore .*(?:primary resource|essence|mana|energy|fury|spirit|vigor|faith|wrath)$/.test(k)) s = 'Lucky Hit: Chance to Restore Primary Resource';
      else if (/^(main|primary core|core) stat$/.test(k)) s = 'Main Stat';
      else if (!stats.has(k) && / per second$/.test(k) && known(k.replace(/ per second$/, ' regeneration'))) s = k.replace(/ per second$/, ' regeneration');
      else if (!stats.has(k)) {
        const rank = k.replace(/^(?:ranks? (?:to|of)|to|level of) /, '');
        if (known(`ranks to ${rank}`)) s = `ranks to ${rank}`;
        else if (known(`ranks to ${rank} skills`)) s = `ranks to ${rank} skills`;
        else if (known(`ranks to ${rank}s`)) s = `ranks to ${rank}s`; // "Martial Skill"
        else if (skills.has(rank)) {
          const [en, fr] = skills.get(rank);
          s = `Ranks to ${en}`;
          if (fr) put(stats, s, `Rangs à ${fr}`);
        }
      }
      // an id with no known name ("maximum-fire-stacks") is at least written as words
      if (!known(s)) s = /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(s) ? s.split('-').map(capital).join(' ') : capital(s);
      return look(stats, 'STAT_FR', s);
    }
    /** Tempering ids start with the recipe's name ("worldly-endurance-maximum-life"): keep the longest known stat at the end. */
    function temper(slug) {
      const words = norm(slug).split(' ');
      for (let i = 0; i < words.length; i++) {
        const tail = words.slice(i).join(' ');
        if (known(tail) || STAT_ALIASES[tail] || /^lucky hit/.test(tail)) return stat(tail);
      }
      return null;
    }

    /** English and French title of a build named "Ball Lightning" for a class; `held`: the entry the app already has. */
    function title(raw, cls, held) {
      const en0 = tidy(raw).replace(/\s*\b(?:endgame|leveling|pushing)?\s*build(?: guide)?\b\s*/i, ' ').replace(/\s*[-–|]\s*$/, '').trim();
      // the app may already have a better name: "Rampage" for "Abyss Rampage"
      const short = (n) => norm(n).replace(new RegExp(`\\b${cls}\\b`), '').trim();
      if (held && (short(held.name.en).includes(short(en0)) || short(en0).includes(short(held.name.en)))) return held.name;
      const Cls = capital(cls);
      const base = tidy(en0.replace(new RegExp(`\\b${cls}\\b`, 'i'), ''));
      const en = `${base} ${Cls}`.trim();
      const hit = skills.get(norm(base)) || items.get(norm(base));
      if (hit && hit[1]) return { en, fr: `${CLASSES[cls]} ${hit[1]}` };
      // the longest skill named in the title; the rest of the title stays as the site wrote it
      let best = null;
      for (const [k, v] of skills) if (v[1] && k.length > 3 && ` ${norm(base)} `.includes(` ${k} `) && (!best || k.length > best[0].length)) best = [k, v];
      if (!best && held) return held.name;
      if (!best) { missing.add(en); return { en, fr: `${CLASSES[cls]} (${base})` }; }
      const rest = tidy(base.replace(new RegExp(best[1][0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ''));
      return { en, fr: `${CLASSES[cls]} ${best[1][1]}${rest ? ` (${rest})` : ''}` };
    }
    return {
      stat, temper, skill, title, missing, used,
      gear: (en) => look(items, 'GEAR_FR', en),
      charm: (en) => look(charms, 'CHARM_FR', en),
      isItem: (en) => items.has(norm(en)),
      frOf: (en) => (items.get(norm(en)) || charms.get(norm(en)) || [])[1] || null,
      slotOf: (en) => (U.ITEMS.find((u) => norm(u.en) === norm(en)) || {}).slot,
    };
  }

  // ---------------------------------------------------------------------------------------
  // Gear slots
  // ---------------------------------------------------------------------------------------
  function slot(raw, cls, item, N) {
    const k = norm(raw).replace(/\bslot\b/g, '').trim();
    const off = () => {
      const u = N && N.slotOf(item);
      if (['focus', 'totem', 'shield'].includes(u) && cls !== 'warlock') return u;
      return { druid: 'totem', sorcerer: 'focus', paladin: 'shield' }[cls] || 'offhand';
    };
    if (/^(helm|chest|gloves|pants|boots|amulet|ring)/.test(k)) return k.match(/^(helm|chest|gloves|pants|boots|amulet|ring)/)[1];
    if (/bludgeon/.test(k)) return 'bludgeon';
    if (/slashing/.test(k)) return 'slashing';
    if (/dual|main hand|off hand weapon/.test(k)) return 'dual';
    if (/ranged|crossbow|^bow/.test(k)) return 'ranged';
    if (/^(focus|totem|shield)/.test(k)) return k.match(/^(focus|totem|shield)/)[1];
    if (/off ?hand/.test(k)) return off();
    if (/two hand|2h|staff|polearm/.test(k)) return 'weapon2h';
    if (/weapon|wand|sword|mace|axe|dagger|scythe|flail|glaive/.test(k)) return 'weapon';
    return null;
  }

  // ---------------------------------------------------------------------------------------
  // Mobalytics: the page carries its data as JSON
  // ---------------------------------------------------------------------------------------
  function mobaTier(doc) {
    // rows of the tier list: a one-letter label, then the build cards of that tier
    const out = [];
    for (const a of doc.querySelectorAll('a[href*="/diablo-4/builds/"]')) {
      let row = a.parentElement;
      while (row && !/^[SABCDF]\+?(?=[^a-z]|[A-Z])/.test(row.textContent.trim())) row = row.parentElement;
      const label = row && row.firstElementChild && row.firstElementChild.textContent.trim();
      if (label !== 'S') continue;
      const slug = (a.getAttribute('href').match(/\/diablo-4\/builds\/([\w-]+)/) || [])[1];
      const leaves = [...a.querySelectorAll('div')].filter((d) => !d.children.length && d.textContent.trim());
      if (slug && !out.some((b) => b.slug === slug)) out.push({ slug, name: tidy(leaves[0] ? leaves[0].textContent : ''), author: tidy(leaves[1] ? leaves[1].textContent : '') || null });
    }
    return out;
  }
  function mobaDoc(html) {
    const m = String(html).match(/window\.__PRELOADED_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/);
    if (!m) throw new Error('no build data in the page');
    const q = JSON.parse(m[1]).diablo4State.apollo.graphqlV2.queries.find((x) => JSON.stringify(x.queryKey).includes('featured-document'));
    const data = q && [].concat(q.state.data)[0].game.documents.userGeneratedDocumentBySlug.data;
    if (!data || !data.data.buildVariants) throw new Error('no build in the page');
    return data;
  }
  const mobaDate = (d) => isoDay(d.updatedAt);
  function mobaBuild(d, entry, N, held) {
    const cls = classOf(((d.tags || {}).data || []).filter((t) => t.groupSlug === 'class').map((t) => t.name).join(' ')) || classOf(entry.name) || (held && held.cls);
    if (!cls) throw new Error('class not found');
    const values = d.data.buildVariants.values || [];
    const titles = new Map();
    for (const c of d.content || []) for (const v of (c.data && c.data.childrenVariants) || []) titles.set(String(v.id), tidy(v.title));
    const read = (v) => {
      const gear = [], charms = [];
      let seal = null;
      for (const s of ((v.genericBuilder || {}).slots || [])) {
        const e = s.gameEntity;
        if (!e || !e.title) continue;
        const m = e.modifiers || {};
        const ids = (list) => (list || []).filter((x) => x && x.id);
        if (e.type === 'seals') { seal = [N.charm(e.title), ids(m.sealStats).map((x) => N.stat(x.id)).filter(Boolean)]; continue; }
        if (e.type === 'charms') { charms.push([N.charm(e.title), ids(m.charmStats).filter((x) => !/set-count/.test(x.id)).map((x) => N.stat(x.id)).filter(Boolean)]); continue; }
        const k = slot(s.gameSlotSlug, cls, e.title, N);
        if (!k) continue;
        gear.push([k, N.gear(e.title), ids(m.gearStats).map((x) => [N.stat(x.id), 0, x.isGreater || x.isMasterwork ? 1 : 0]).filter((x) => x[0]), ids(m.temperingStats).map((x) => N.temper(x.id)).filter(Boolean),
          { unique: e.type === 'uniqueItems', sets: ids(m.horadricStats).map((x) => (x.id.match(/^1-set-count-to-(.+)$/) || [])[1]).filter(Boolean) }]);
      }
      return { id: String(v.id), title: titles.get(String(v.id)) || '', gear, seal, charms, skills: (((v.assignedSkills || {}).skills) || []).map((x) => x.skill && x.skill.name).filter(Boolean).map(N.skill).slice(0, 6) };
    };
    const variants = values.map(read).filter((v) => v.gear.length || v.charms.length); // some guides leave a variant empty
    if (!variants.length) throw new Error('no variant in the guide');
    const def = Math.max(0, variants.findIndex((v) => v.id === String(d.data.previewVariantId)));
    const video = (d.content || []).map((c) => youtubeId(c.data && c.data.videoUrl)).find(Boolean) || null;
    return {
      build: {
        id: `mobalytics-${entry.slug}`, src: 'mobalytics', cls, name: N.title(entry.name || d.data.name, cls, held), author: tidy((d.author || {}).name) || entry.author,
        updated: mobaDate(d), url: `https://mobalytics.gg/diablo-4/builds/${entry.slug}`, video,
      },
      variants, def, guide: typeof d.data.lootFilter === 'string' ? d.data.lootFilter : null,
    };
  }

  // ---------------------------------------------------------------------------------------
  // D4Builds: tier list and loot tables are plain JSON; a build page is read once displayed (D4B_READ)
  // ---------------------------------------------------------------------------------------
  function d4bTier(json) {
    const c = json.result.pageContext;
    const guides = new Map(c.buildsData.map((b) => [b.seo_url, b]));
    const out = [];
    for (const t of c.tierListData) {
      if (t.Endgame !== 'S') continue;
      const slug = (String(t.link).match(/^([\w-]+)/) || [])[1];
      const g = guides.get(slug) || {};
      if (slug && !out.some((b) => b.slug === slug)) out.push({ slug, name: tidy(t.build), cls: classOf(t.class), season: Number(g.season) || null });
    }
    return out;
  }
  const d4bDate = (page) => dayFromText(page.updated);
  function d4bBuild(page, entry, N, held) {
    const cls = entry.cls || classOf(page.title);
    if (!cls) throw new Error('class not found');
    const read = (v) => {
      const stats = new Map(Object.entries(v.stats).map(([k, rows]) => [norm(k).replace(/ /g, ''), rows]));
      return {
      title: tidy(v.title),
      gear: v.gear.map(([sl, name]) => {
        const rows = stats.get(norm(sl).replace(/ /g, '')) || [];
        const main = rows.filter((r) => !r.kind).map((r) => [N.stat(r.text), r.key ? 1 : 0]).filter((r) => r[0]);
        return [slot(sl, cls, name, N), N.gear(name), main.map(([s, key], i) => [s, Math.min(9, i + 1), key]),
          rows.filter((r) => /temper/i.test(r.kind || '') && / - .*\)$/.test(r.text)).map((r) => N.stat(r.text)).filter(Boolean),
          { unique: !/\bAspect\b/.test(name), sets: rows.map((r) => (r.text.match(/^\+1 Set count to (.+)$/) || [])[1]).filter(Boolean) }];
      }).filter((g) => g[0]),
      seal: v.seal ? [N.charm(v.seal.name), v.seal.stats.filter((s) => !/:/.test(s)).map((s) => N.stat(s)).filter(Boolean)] : null,
      charms: v.charms.map((c) => [N.charm(c.name), c.stats.filter((s) => !/set count|:/i.test(s)).map((s) => N.stat(s)).filter(Boolean)]),
      skills: v.skills.filter((s) => !/^empty/i.test(s)).map(N.skill).slice(0, 6),
      };
    };
    const variants = page.variants.map(read);
    if (!variants.length || !variants.some((v) => v.gear.length)) throw new Error('no gear on the page');
    return {
      build: {
        id: `d4builds-${entry.slug}`, src: 'd4builds', cls, name: N.title(entry.name, cls, held), author: (held && held.author) || null,
        updated: d4bDate(page), url: `https://d4builds.gg/builds/${entry.slug}/`, video: youtubeId(page.video),
      },
      variants, def: Math.max(0, page.def | 0), guide: null,
    };
  }
  /** Runs inside the D4Builds page once it is displayed: only reads what a visitor sees. */
  const D4B_READ = `(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const $$ = (s, e) => [...(e || document).querySelectorAll(s)];
    const txt = (e) => (e ? e.textContent.trim() : '');
    for (let i = 0; i < 80 && !$$('.builder__stats__group').length; i++) await wait(250);
    if (!$$('.builder__stats__group').length) return null;
    await wait(300);
    // name: what the bubble must show; the one of the previous charm can still be there
    const tip = async (el, name) => {
      if (!el) return null;
      for (const t of ['pointerenter', 'mouseenter', 'mouseover']) el.dispatchEvent(new MouseEvent(t, { bubbles: t === 'mouseover' }));
      let box = null;
      const title = (b) => txt(b.querySelector('h2, [class*="tooltip__name"]'));
      for (let i = 0; i < 12 && !box; i++) { await wait(80); box = $$('[data-tippy-root]').filter((b) => (name ? title(b) === name : title(b))).pop() || null; }
      const out = box ? { name: title(box), stats: $$('li:not([class*="mythic"]) [class*="value__text"], li:not([class*="mythic"]) [class*="stat"], li.charm__tooltip__value:not([class*="mythic"])', box).filter((s) => s.tagName !== 'LI' || !s.querySelector('[class*="value__text"], [class*="stat"]')).map((s) => {
        const b = s.tagName === 'LI' ? null : s.parentElement.querySelector('[class*="bold"]'); return (b && b !== s ? txt(b) + ' ' : '') + txt(s); }) } : null;
      for (const t of ['pointerleave', 'mouseleave', 'mouseout']) el.dispatchEvent(new MouseEvent(t, { bubbles: t === 'mouseout' }));
      for (let i = 0; i < 8 && document.querySelector('[data-tippy-root]'); i++) await wait(80);
      return out;
    };
    const one = async (title) => {
      const v = { title, gear: [], stats: {}, charms: [], seal: null, skills: $$('.builder__skills__list .build__skill__icon').map((i) => i.alt) };
      for (const g of $$('.builder__gear__info')) { const s = txt(g.querySelector('.builder__gear__slot')); const n = txt(g.querySelector('.builder__gear__name')); if (s && n) v.gear.push([s, n]); }
      for (const g of $$('.builder__stats__group')) {
        const key = g.className.replace(/builder__stats__group/, '').trim().split(/\\s+/)[0];
        v.stats[key] = $$('.builder__stat', g).map((s) => { const k = s.querySelector('.dropdown__button__tempering'); return { text: txt(s), key: !!s.querySelector('.greater__affix__button--filled'), kind: k ? k.alt : '' }; });
      }
      v.seal = document.querySelector('.builder__seal.active') ? await tip(document.querySelector('.builder__seal')) : null;
      for (const c of $$('.builder__charm.active')) { const name = (c.querySelector('img') || {}).alt; const t = await tip(c, name); if (name) v.charms.push({ name, stats: t && t.name === name ? t.stats : [] }); }
      return v;
    };
    const input = () => (document.querySelector('.builder__variant__input') || {}).value || '';
    const open = () => { const b = document.querySelector('.build-variant-dropdown .item__arrow__icon'); if (b) b.click(); };
    const first = input();
    open(); await wait(200);
    const list = $$('.build-variant-dropdown .dropdown__option').map(txt).slice(0, 8);
    open(); await wait(100);
    const variants = [];
    let def = 0;
    if (list.length < 2) variants.push(await one(first));
    else for (let i = 0; i < list.length; i++) {
      if (list[i] === first) def = i;
      if (input() !== list[i]) {
        open(); await wait(200);
        const o = $$('.build-variant-dropdown .dropdown__option')[i];
        if (o) o.click();
        for (let n = 0; n < 12 && input() !== list[i]; n++) await wait(100);
        await wait(350);
      }
      if (input() === list[i]) variants.push(await one(list[i]));
    }
    const img = document.querySelector('img[alt="Video thumbnail"]');
    return { title: document.title, updated: txt(document.querySelector('.builder__last__updated')), video: img ? img.src : '', variants, def };
  })()`;

  const D4B_BOSS = { butcher: 'butcher', grigoire: 'grigoire', varshan: 'varshan', 'lord zir': 'lordzir', 'beast in ice': 'beast', urivar: 'urivar', 'harbinger of hatred': 'harbinger', duriel: 'duriel', andariel: 'andariel', astaroth: 'astaroth', bartuc: 'bartuc', belial: 'belial' };
  /** Boss loot tables -> Map of item (normalised name) -> { name, cls, bosses } */
  function d4bLoot(json) {
    const out = new Map();
    for (const t of json.result.pageContext.lootTables || []) {
      const boss = D4B_BOSS[norm(t.boss)];
      if (!boss) continue;
      for (const cls of ['all', ...Object.keys(CLASSES)]) {
        for (const n of t[cls] || []) {
          const k = norm(n);
          if (!out.has(k)) out.set(k, { name: tidy(n), cls, bosses: [] });
          if (!out.get(k).bosses.includes(boss)) out.get(k).bosses.push(boss);
        }
      }
    }
    return out;
  }
  const ITEM_SLOT = { '2haxe': 'axe2', '2hsword': 'sword2', '2hmace': 'mace2', '2hscythe': 'scythe2', '2hstaff': 'staff', '2hbow': 'bow', '2hcrossbow': 'crossbow', '2hpolearm': 'polearm', '1hsword': 'sword', '1haxe': 'axe', '1hmace': 'mace', '1hscythe': 'scythe', '1hdagger': 'dagger', '1hwand': 'wand', '1hfocus': 'focus', '1htotem': 'totem', '1hshield': 'shield', '1hflail': 'flail' };
  const SLOT_IDS = ['helm', 'chest', 'gloves', 'pants', 'boots', 'amulet', 'ring', 'quarterstaff', 'glaive', 'totem', 'focus', 'shield', 'staff', 'polearm'];
  /** The app's unique list with the drops of the new tables. ids: name -> [{ id, internal }] (game ids). */
  function uniques(items, loot, ids, N) {
    if (loot.size < 100) throw new Error('loot tables too short');
    const seen = new Set();
    const out = items.map((it) => {
      const k = norm(it.en);
      seen.add(k);
      const l = loot.get(k);
      // an item that no table lists keeps what the app had: the site leaves some out
      return l ? { ...it, bosses: l.bosses } : it;
    });
    const skipped = [];
    for (const [k, l] of loot) {
      if (seen.has(k)) continue;
      const g = (ids.get(k) || []).map((x) => ({ ...x, slot: x.internal.toLowerCase().split('_').map((p) => ITEM_SLOT[p] || (SLOT_IDS.includes(p) ? p : null)).find(Boolean) })).find((x) => x.slot);
      const fr = N.frOf(l.name);
      if (!g || !fr) { skipped.push(l.name); continue; }
      out.push({ id: g.id, en: l.name, fr, cls: l.cls, slot: g.slot, bosses: l.bosses });
    }
    return { items: out, skipped };
  }

  // ---------------------------------------------------------------------------------------
  // Icy Veins
  // ---------------------------------------------------------------------------------------
  function icyTier(doc) {
    const cell = [...doc.querySelectorAll('td, th')].find((c) => c.textContent.trim() === 'S');
    const row = cell && cell.closest('tr');
    if (!row) return [];
    const out = [];
    for (const a of row.querySelectorAll('a[href*="/d4/guides/"]')) {
      const slug = (a.getAttribute('href').match(/\/d4\/guides\/([\w-]+)/) || [])[1];
      const cls = classOf(a.getAttribute('data-filter')) || classOf(a.className) || classOf(slug);
      if (slug && cls && !out.some((b) => b.slug === slug)) out.push({ slug, cls, name: tidy((a.querySelector('.card-build-title') || a).textContent) });
    }
    return out;
  }
  function icyMeta(doc) {
    for (const s of [...doc.querySelectorAll('script[type="application/ld+json"]')].reverse()) {
      try { const j = JSON.parse(s.textContent); if (j['@type'] === 'Article') return { updated: isoDay(j.dateModified), author: j.author && j.author['@type'] === 'Person' ? tidy(j.author.name) : null }; } catch { /* not JSON */ }
    }
    return { updated: null, author: null };
  }
  const tips = (el) => [...el.querySelectorAll('.tooltip-spell-name')].filter((s) => !/^(gem|rune)$/i.test(s.getAttribute('data-item-type') || ''));
  // the lines of a cell: <br> and list items separate them
  function lines(cell) {
    const out = [''];
    const bold = [];
    const walk = (n, b) => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { out[out.length - 1] += c.nodeValue; if (b && c.nodeValue.trim()) bold[out.length - 1] = true; continue; }
        if (c.nodeType !== 1) continue;
        const t = c.tagName;
        if (t === 'BR' || t === 'LI' || t === 'P') out.push('');
        walk(c, b || t === 'STRONG' || t === 'B');
        if (t === 'LI' || t === 'P') out.push('');
      }
    };
    walk(cell, false);
    return out.map((s, i) => [tidy(s), !!bold[i]]).filter((l) => l[0]);
  }
  const GROUP = /^(?:weapons?|resource|offensive|defensive|mobility|utility)$/i;
  /** Tempers of a cell: one per line, after the recipe's name or group ("Offensive – Critical Strike Damage"). */
  function icyTempers(cell, N) {
    const out = [];
    for (const [i, [text]] of lines(cell).entries()) {
      const parts = text.replace(/\s—\s*(?:day|night)\b/i, '').split(/\s*[–—]\s+/).map((p) => p.trim()).filter(Boolean);
      const grouped = parts.length > 1 || GROUP.test(text.split(':')[0]);
      if (i && !grouped) break; // the next lines are remarks
      const t = (parts[1] || parts[0] || '').replace(/^(\w+)\s*:\s*/, (m, g) => (GROUP.test(g) ? '' : m)).split(/\s+or\s+|,|\bafter\b/)[0].replace(/\s*\(.*$/, '');
      if (/^same as/i.test(t)) return 'same';
      const st = t && N.stat(t);
      if (st && !out.includes(st)) out.push(st);
    }
    return out.slice(0, 2);
  }
  /** Stats of a cell: [name, priority, starred]. "2. Dexterity, Armor" is two stats of the same priority. */
  function icyStats(cell, N) {
    const all = lines(cell);
    if (all.length && /^same as/i.test(all[0][0])) return 'same';
    const numbered = all.some(([t]) => /^\d+\s*[.)]/.test(t));
    const out = [];
    all.forEach(([text, bold], i) => {
      if (/^[TH]\.\s/.test(text)) return; // transfiguration and Horadric lines
      const n = Number((text.match(/^(\d+)\s*[.)]/) || [])[1]) || 0;
      let list = text.replace(/^\d+\s*[.)]\s*/, '');
      if (!n) {
        const [head, rest] = list.split(/:\s+/);
        if (rest && N.isItem(head)) list = rest; // "Eaglehorn: Ranks to Penetrating Shot"
        else if (numbered || all.length < 2) return;
      }
      for (const part of list.split(/,\s+/)) { const st = N.stat(part); if (st && !out.some((o) => o[0] === st)) out.push([st, Math.min(9, n || (numbered ? 1 : i + 1)), bold ? 1 : 0]); }
    });
    return out;
  }
  function icyBuild(doc, entry, N, held, setNames) {
    const { cls } = entry;
    const gear = [];
    const charms = [];
    const addCharms = (e) => { for (const x of e.querySelectorAll('[data-item-type="Charm"]')) { const name = N.charm(tidy(x.textContent)); if (!charms.some((c) => c[0] === name)) charms.push([name, []]); } };
    const apart = []; // stats and tempers from a table that doesn't name the items
    for (const table of doc.querySelectorAll('table')) {
      const rows = [...table.querySelectorAll('tr')];
      const heads = rows.length ? [...rows[0].children].map((c) => norm(c.textContent)) : [];
      const temperCol = heads.findIndex((h) => /temper/.test(h));
      const statCol = heads.findIndex((h, i) => i > 0 && i !== temperCol && /\b(affix(es)?|stats?)\b/.test(h));
      if (!heads.length || !/slot|gear|item/.test(heads[0])) continue;
      if (gear.length && gear.some((g) => g[2].length)) break; // the first complete setup is the main one
      for (const r of rows.slice(1)) {
        const cells = [...r.children];
        if (cells.length < 2) continue;
        const head = tidy(cells[0].textContent);
        if (/^(?:unique )?charm\b/i.test(head)) { addCharms(r); continue; }
        // one row for both rings
        const twice = /^2\s*x\b/i.test(head) || (/^ring\b(?! ?\d)/i.test(head) && rows.filter((x) => x.children.length && /^\s*ring\b/i.test(x.children[0].textContent)).length === 1);
        const first = head.replace(/^2\s*x\s*/i, '').split(':')[0];
        const k = slot(first, cls, '', N);
        if (!k) continue;
        // "Same as Ring Slot #1"
        const above = (i) => (([...gear, ...apart].find((g) => g[0] === k && g[i].length) || [])[i] || []).slice();
        let stats = statCol > 0 && cells[statCol] ? icyStats(cells[statCol], N) : [];
        if (stats === 'same') stats = above(2);
        let temper = temperCol > 0 && cells[temperCol] ? icyTempers(cells[temperCol], N) : [];
        if (temper === 'same') temper = above(3);
        const items = tips(r).map((x) => tidy(x.textContent)).filter((n) => /\bAspect\b/.test(n) || N.isItem(n));
        if (!items.length) { apart.push([k, '', stats, temper]); continue; }
        for (const item of items.slice(0, twice ? 2 : 1)) gear.push([slot(first, cls, item, N), N.gear(item), stats, temper, { unique: !/\bAspect\b/.test(item), sets: [] }]);
      }
    }
    for (const g of gear) {
      const i = apart.findIndex((x) => x[0] === g[0]);
      if (i < 0) continue;
      if (!g[2].length) [, , g[2]] = apart[i];
      if (!g[3].length) [, , , g[3]] = apart[i];
      if (g[0] === 'ring') apart.splice(i, 1); // "Ring 1", then "Ring 2"
    }
    // two helms in the table are two options: one is kept, the unique if there is one
    const ONE = ['helm', 'chest', 'gloves', 'pants', 'boots', 'amulet'];
    const worn = gear.filter((g, i) => {
      const same = gear.filter((x) => x[0] === g[0]);
      if (ONE.includes(g[0])) return g === (same.find((x) => x[4].unique) || same[0]);
      return g[0] !== 'ring' || same.indexOf(g) < 2;
    });

    // the talisman is prose or a small table: named charms, and sets named in a line about a set
    const sets = [];
    const head = [...doc.querySelectorAll('h2, h3')].find((h) => /talisman/i.test(h.textContent));
    for (let n = head && (head.nextElementSibling || head.parentElement.nextElementSibling); n && !/^H[123]$/.test(n.tagName) && !n.querySelector('h2, h3'); n = n.nextElementSibling) {
      addCharms(n);
      for (const [line] of lines(n)) for (const text of line.split(/[.!?]\s+/)) {
        if (!/\b(?:[35]|three|five)\b|\bcharm set\b|\bset bonus/i.test(text) || /^for our seal\b/i.test(text)) continue;
        const said = (setNames || []).map(([name, member]) => [norm(text).indexOf(norm(name)), member]).filter((x) => x[0] >= 0).sort((a, b) => a[0] - b[0]);
        for (const [, member] of / or /.test(text) ? said.slice(0, 1) : said) { const name = N.charm(member); if (!sets.includes(name)) sets.push(name); }
      }
    }
    const family = (n) => norm(n).replace(/^\w+ /, '');
    if (charms.length > 6) {
      // more than the talisman holds: options. The pieces of a listed set stay, with the first others; else none
      const setOf = (c) => charms.filter((x) => family(x[0]) === family(c[0])).length >= 3;
      const pieces = charms.filter(setOf);
      const kept = pieces.length ? [...pieces, ...charms.filter((c) => !setOf(c))].slice(0, 6) : [];
      charms.splice(0, charms.length, ...kept);
    }
    // a set is not repeated when its charms are listed one by one
    const named = sets.filter((x) => !charms.some((c) => family(c[0]) === family(x)));
    const bar = doc.querySelector('[class*="skillsContainer"]');
    const skills = bar ? [...new Set([...bar.querySelectorAll('.tooltip-spell-name')].map((s) => N.skill(tidy(s.textContent))))].slice(0, 6) : [];
    const meta = icyMeta(doc);
    const frame = [...doc.querySelectorAll('iframe[src], a[href*="youtu"]')].map((e) => e.getAttribute('src') || e.getAttribute('href')).filter((u) => !/\/user\//.test(u)).map(youtubeId).find(Boolean) || null;
    return {
      build: {
        id: `icyveins-${entry.slug}`, src: 'icyveins', cls, name: N.title(entry.name, cls, held), author: meta.author, updated: meta.updated,
        url: `https://www.icy-veins.com/d4/guides/${entry.slug}`, video: frame,
      },
      variants: [{ title: '', gear: worn.slice(0, 16), seal: null, charms, sets: named.slice(0, 2), skills }], def: 0, guide: null,
    };
  }

  const GEAR_ORDER = ['helm', 'chest', 'gloves', 'pants', 'boots', 'weapon', 'weapon2h', 'bludgeon', 'slashing', 'ranged', 'dual', 'offhand', 'focus', 'totem', 'shield', 'amulet', 'ring'];
  /** What the Season Tiers tab shows: the guide's main variant. */
  function tierEntry(r) {
    const v = r.variants[r.def] || r.variants[0];
    const talisman = v.seal || v.charms.length || (v.sets || []).length ? { seal: v.seal, charms: v.charms, sets: v.sets || [] } : null;
    const at = (g) => (GEAR_ORDER.indexOf(g[0]) + 1 || 99);
    return { ...r.build, gear: v.gear.map((g) => g.slice(0, 4)).sort((a, b) => at(a) - at(b)), talisman, skills: v.skills };
  }

  // ---------------------------------------------------------------------------------------
  // Loot filters of each variant: stats, uniques and talisman sets as the game's own ids
  // ---------------------------------------------------------------------------------------
  const SPLIT_STATS = { 'critical strike damage': ['Critical Strike Damage Multiplier'], 'physical damage': ['Physical Damage Multiplier'], 'ranks to fire skills': ['Ranks to Pyromancy Skills'], 'ranks to lightning skills': ['Ranks to Shock Skills'], 'essence per second': ['Essence Regeneration'] };
  const setKey = (s) => norm(String(s).replace(/-/g, ' '));
  /** ids: { uniques: Map(norm name -> [ids]), sets: Map(norm set name -> id), pieces: Map(norm charm name -> set id) } */
  function lootBuild(r, L, ids) {
    const affix = new Map(L.AFFIXES.map((a) => [norm(a[1]), a[0]]));
    const names0 = {};
    const statIds = (s) => {
      const k = norm(s);
      const list = k === 'main stat' ? [MAIN[r.build.cls]] : SPLIT_STATS[k] || (k.includes('/') || /\//.test(s) ? s.split('/').map((p, i, all) => (i < all.length - 1 && / Multiplier$/.test(s) ? `${p} Damage Multiplier` : p)) : [s]);
      return list.map((n) => affix.get(norm(n))).filter(Boolean);
    };
    const setId = (name) => {
      const k = setKey(name);
      if (ids.sets.has(k)) return ids.sets.get(k);
      for (const [n, id] of ids.sets) if (n.endsWith(k) || k.endsWith(n)) return id;
      return null;
    };
    const useUnique = (n) => { const h = ids.uniques.get(norm(n)); if (h) names0[n] = h; return !!h; };
    const out = [];
    let def = 0;
    r.variants.forEach((v, i) => {
      const slots = new Map(), uniqs = [], sets = new Set();
      for (const [sl, item, stats, , x] of v.gear) {
        for (const s of (x && x.sets) || []) { const id = setId(s); if (id) sets.add(id); }
        if (x && x.unique) { if (useUnique(item) && !uniqs.includes(item)) uniqs.push(item); continue; }
        const key = ['focus', 'totem', 'shield'].includes(sl) ? 'offhand' : sl;
        if (!slots.has(key)) slots.set(key, [key, [], []]);
        const g = slots.get(key);
        for (const [s, , star] of stats) for (const id of statIds(s)) { if (!g[1].includes(id)) g[1].push(id); if (star && !g[2].includes(id)) g[2].push(id); }
      }
      for (const c of [...(v.seal ? [v.seal[0]] : []), ...v.charms.map((x) => x[0]), ...(v.sets || [])]) {
        const id = ids.pieces.get(norm(c));
        if (id) sets.add(id); else if (useUnique(c) && !uniqs.includes(c)) uniqs.push(c);
      }
      const one = { name: v.title, uniques: uniqs, sets: [...sets], slots: [...slots.values()].filter((g) => g[1].length) };
      const same = out.find((o) => JSON.stringify([o.uniques, o.sets, o.slots]) === JSON.stringify([one.uniques, one.sets, one.slots]));
      if (i === r.def) def = same ? out.indexOf(same) : out.length;
      if (same) same.name = [same.name, one.name].filter(Boolean).join(' / '); else out.push(one);
    });
    return { entry: { def, variants: out, guide: r.guide }, uniques: names0 };
  }
  /** uniques.json and talisman_sets.json of diablo4-lootfilter-generator (MIT) -> lookup maps */
  function gameIds(uniqJson, setJson, L) {
    const uniq = new Map(), rows = new Map(), sets = new Map(), pieces = new Map();
    for (const u of uniqJson.uniques) {
      const k = norm(u.name), id = parseInt(u.hash, 16);
      if (!k || !id) continue;
      if (!uniq.has(k)) { uniq.set(k, []); rows.set(k, []); }
      if (!uniq.get(k).includes(id)) { uniq.get(k).push(id); rows.get(k).push({ id, internal: String(u.internal || '') }); }
    }
    for (const [n, list] of Object.entries(L.UNIQUES)) if (!uniq.has(norm(n))) uniq.set(norm(n), list);
    const members = [];
    for (const s of setJson.talismanSets) {
      sets.set(norm(s.name), parseInt(s.hash, 16));
      for (const it of s.items || []) pieces.set(norm(it.name), parseInt(s.hash, 16));
      const m = (s.items || []).find((it) => /^Fer of /.test(it.name)) || (s.items || [])[0];
      if (m) members.push([tidy(s.name), tidy(m.name)]);
    }
    return { uniques: uniq, rows, sets, pieces, members };
  }

  /** Aspects / Uniques files of Diablo4Companion (MIT) in both languages -> [en, fr] rows, joined by game id */
  function officialNames(en, fr) {
    const byId = new Map();
    for (const x of fr) for (const id of x.IdSnoList || [x.IdSno]) byId.set(id, x);
    return en.map((e) => [tidy(e.Name), tidy((((e.IdSnoList || [e.IdSno]).map((id) => byId.get(id)).find(Boolean)) || {}).Name)]).filter((r) => r[0] && r[1]);
  }

  // ---------------------------------------------------------------------------------------
  // Blizzard patch notes: the English and French articles have the same outline, entry by entry
  // ---------------------------------------------------------------------------------------
  /** Newest "Diablo IV Patch Notes" article of the news feed -> { id, path } */
  function notesLink(doc, id) {
    let best = null;
    for (const a of doc.querySelectorAll('a[href*="/article/"]')) {
      const m = a.getAttribute('href').match(/(\/[a-z]{2}-[a-z]{2}\/article\/(\d+)\/([\w-]+))/);
      if (!m || (id ? m[2] !== String(id) : !/^diablo-iv-patch-notes/.test(m[3]))) continue;
      if (!best || Number(m[2]) > Number(best.id)) best = { id: m[2], path: m[1] };
    }
    return best;
  }
  const ownText = (li) => { const c = li.cloneNode(true); c.querySelectorAll('ul, ol').forEach((u) => u.remove()); return tidy(c.textContent); };
  /** Article -> [{ version, date, items: [{ path: [h2, h3, h4], about, own, group, parent }] }], newest first.
   *  about: what the line is about (the skill or item named above the list, then the line that introduces a sub-list). */
  function notesOutline(doc) {
    const body = doc.querySelector('section.blog');
    if (!body) throw new Error('no article body');
    const out = [];
    for (const p of body.querySelectorAll('.panel')) {
      const head = tidy((p.querySelector('.panel-title') || {}).textContent);
      const version = (head.match(/\b(\d+\.\d+(?:\.\d+)?)/) || [])[1];
      if (!version) continue;
      const path = ['', '', ''];
      const items = [], groups = [];
      let subject = '';
      for (const e of p.querySelectorAll('h2, h3, h4, p, li')) {
        if (e.tagName === 'P') {
          if (e.closest('li')) continue;
          const t = tidy(e.textContent);
          const list = e.nextElementSibling && /^[UO]L$/.test(e.nextElementSibling.tagName);
          subject = list && t.length <= 60 && !/[.!?]$/.test(t) ? t.replace(/\s*:$/, '') : '';
          continue;
        }
        if (e.tagName !== 'LI') { const i = Number(e.tagName[1]) - 2; path[i] = tidy(e.textContent); path.fill('', i + 1); subject = ''; continue; }
        const own = ownText(e);
        const about = [];
        for (let up = e.parentElement && e.parentElement.closest('li'); up; up = up.parentElement && up.parentElement.closest('li')) about.unshift(ownText(up).replace(/\s*[:.]\s*$/, ''));
        if (subject) about.unshift(subject);
        if (!groups.includes(e.parentElement)) groups.push(e.parentElement);
        const lead = about.filter(Boolean).join(', ');
        items.push({ path: [...path], about: lead, own, group: groups.indexOf(e.parentElement), parent: !!e.querySelector('li') });
      }
      out.push({ version, date: dayFromText(head), items });
    }
    return out;
  }
  const verNum = (v) => String(v).split('.').reduce((n, x) => n * 1000 + Number(x), 0) * (String(v).split('.').length === 2 ? 1000 : 1);
  function kindOf(en, head) {
    if (/bug fix/i.test(head) || /^(?:.*: )?fixed\b/i.test(en)) return 'fix';
    const up = /\b(increased|raised|doubled|now also)\b/i.test(en), down = /\b(reduced|decreased|lowered|halved)\b/i.test(en);
    if (up === down) return 'change';
    const less = /\b(cooldown|cost|penalty|damage taken|delay)\b/i.test(en) && !/\b(cooldown|cost) reduction\b/i.test(en); // lower is better
    return up !== less ? 'buff' : 'nerf';
  }
  const AREAS = [['components', /rune|temper|talisman|charm|seal|gem|horadric|masterwork|sanctif|tuning/i], ['materials', /material|merchant|vendor|obducite|currency|gold|purveyor/i], ['recipes', /craft|recipe|cube|transmut|occultist|blacksmith|jeweler|alchem/i]];
  /** English + French outlines -> the shapes of patchnotes.js. Only the newest patch and the balance patch under it are kept. */
  function patchNotes(en, fr, urls) {
    if (!en.length) throw new Error('no patch in the article');
    const first = en[0];
    const base = en.find((p) => p !== first && verNum(p.version) <= verNum(first.version) && p.items.length > first.items.length) || null;
    const classes = [], crafting = [], summary = [];
    for (const p of [first, base].filter(Boolean)) {
      const q = fr.find((x) => x.version === p.version);
      if (!q || q.items.length !== p.items.length) throw new Error('the French notes do not match the English ones yet');
      const others = new Map();
      // "Before: ..." then "Now: ..." are two lines of one change
      const isNow = (i) => i > 0 && !!p.items[i] && p.items[i].group === p.items[i - 1].group && /^before\b/i.test(p.items[i - 1].own) && /^(now|after)\b/i.test(p.items[i].own);
      p.items.forEach((it, i) => {
        if (it.parent || !it.own || !q.items[i].own || isNow(i)) return;
        const both = isNow(i + 1);
        const full = (list, colon) => (list[i].about ? list[i].about + colon : '') + list[i].own + (both ? ` → ${list[i + 1].own}` : '');
        const row = { patch: p.version, en: full(p.items, ': ').slice(0, 600), fr: full(q.items, ' : ').slice(0, 700) };
        const cls = it.path.map((h) => (norm(h) && Object.keys(CLASSES).find((c) => norm(h) === c)) || null).find(Boolean);
        if (cls) { classes.push({ cls, kind: both ? 'change' : kindOf(it.own, it.path.join(' ')), ...row }); return; }
        const where = it.path.filter(Boolean).join(' ');
        const area = /bug fix/i.test(where) ? null : (AREAS.find(([, re]) => re.test(where)) || AREAS.find(([, re]) => re.test(`${it.about} ${it.own}`)) || [])[0];
        if (area) { crafting.push({ area, ...row }); return; }
        const k = q.items[i].path.filter(Boolean).pop() || '';
        others.set(it.path.filter(Boolean).pop() || '', k);
      });
      const titles = [...others].filter(([a, b]) => a && b);
      const n = p.items.filter((it, i) => !it.parent && !isNow(i)).length;
      summary.push({
        en: `Patch ${p.version}: ${n} changes in the official notes.${titles.length ? ` Other sections: ${titles.map((t) => t[0]).join(', ')}.` : ''}`,
        fr: `Patch ${p.version} : ${n} changements dans les notes officielles.${titles.length ? ` Autres sections : ${titles.map((t) => t[1]).join(', ')}.` : ''}`,
      });
    }
    return {
      PATCH: { version: first.version, date: first.date, base: base ? base.version : first.version, baseDate: base ? base.date : first.date, url: urls },
      SUMMARY: summary, CLASS_CHANGES: classes.slice(0, 1500), CRAFTING: crafting.slice(0, 400), auto: true,
    };
  }

  return {
    CLASSES, tidy, norm, classOf, dayFromText, isoDay, youtubeId, names, slot, mobaTier, mobaDoc, mobaDate, mobaBuild, d4bTier, d4bDate, d4bBuild, d4bLoot, D4B_READ,
    uniques, icyTier, icyMeta, icyBuild, tierEntry, lootBuild, gameIds, officialNames, notesLink, notesOutline, patchNotes, kindOf, verNum,
  };
});
