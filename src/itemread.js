/*
 * Turns the text of a Diablo IV item tooltip (English or French) into an item, and adds items up.
 * Shared by the main process (reading screenshots), the renderer (manual edits, recap) and the tests.
 *
 * parseTooltip(lines) takes OCR lines, top to bottom: { text, bbox?, icon? } where icon describes the
 * bullet found left of the line (see gearcapture.js): null = looked, none there; undefined = unknown.
 *
 * Tooltip layout:
 *      BLIGHTED WIZARD'S TOUCH          <- name, 1-3 lines
 *      Ancestral Legendary Wand         <- quality + type, 1-2 lines
 *      925 Item Power
 *      1,838 Damage Per Second          <- base values
 *      o +93 Intelligence +[87 - 104]   <- one bullet per stat; long ones wrap
 *      * +1,441 Maximum Life            <- greater affix: star bullet and no [range]
 *      * You deal 120%[x] [60 - 120]%   <- legendary / unique power
 *      @ +25.0% Critical Strike Damage  <- gems
 *                    Requires Level 90  <- footer
 *
 * A stat is { text, key, v, kind, ga, range }: key is the stat's official English wording from itemdb.js
 * ("+# Maximum Life"), or null when it isn't a known stat; v holds the numbers that replace each "#".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./itemdb.js'));
  else root.D4ItemRead = factory(root.D4ItemDb);
})(typeof self !== 'undefined' ? self : this, function (DB) {
  const SLOTS = ['helm', 'chest', 'gloves', 'pants', 'boots', 'amulet', 'ring1', 'ring2'];
  // weapon slots in each class's character screen
  const WEAPONS = { barbarian: ['bludgeoning', 'slashing', 'dual1', 'dual2'], rogue: ['ranged', 'dual1', 'dual2'] };
  const slotsFor = (cls) => [...SLOTS, ...(WEAPONS[cls] || ['weapon', 'offhand'])];

  // [English, French, uq.slot.* id, kind of slot]; longest names first so "Two-Handed Sword" wins over "Sword"
  const TYPES = [
    ['two-handed scythe', 'faux à deux mains', 'scythe2', 'weapon'], ['two-handed sword', 'épée à deux mains', 'sword2', 'weapon'],
    ['two-handed mace', 'masse à deux mains', 'mace2', 'weapon'], ['two-handed axe', 'hache à deux mains', 'axe2', 'weapon'],
    ['hand crossbow', 'arbalète de poing', 'crossbow', 'weapon'], ['quarterstaff', 'bâton', 'quarterstaff', 'weapon'],
    ['crossbow', 'arbalète', 'crossbow', 'weapon'], ['chest armor', 'cuirasse', 'chest', 'chest'], ['polearm', "arme d'hast", 'polearm', 'weapon'],
    ['glaive', 'couteau de brèche', 'glaive', 'weapon'], ['focus', 'catalyseur', 'focus', 'offhand'], ['shield', 'bouclier', 'shield', 'offhand'],
    ['totem', 'totem', 'totem', 'offhand'], ['dagger', 'dague', 'dagger', 'weapon'], ['scythe', 'faux', 'scythe', 'weapon'], ['gloves', 'gants', 'gloves', 'gloves'],
    ['amulet', 'amulette', 'amulet', 'amulet'], ['pants', 'jambières', 'pants', 'pants'], ['boots', 'bottes', 'boots', 'boots'],
    ['staff', 'bâton', 'staff', 'weapon'], ['sword', 'épée', 'sword', 'weapon'], ['flail', 'fléau', 'flail', 'weapon'], ['wand', 'baguette', 'wand', 'weapon'],
    ['helm', 'heaume', 'helm', 'helm'], ['mace', 'masse', 'mace', 'weapon'], ['ring', 'bague', 'ring', 'ring'], ['bow', 'arc', 'bow', 'weapon'], ['axe', 'hache', 'axe', 'weapon'],
  ];
  const TYPE = Object.fromEntries(TYPES.map((t) => [t[2], t]));
  const RARITIES = [
    ['mythic', /\b(mythic|mythique)s?\b/], ['unique', /\buniques?\b/], ['legendary', /\b(legendary|legendaires?)\b/],
    ['rare', /\brares?\b/], ['magic', /\b(magic|magiques?)\b/], ['common', /\b(common|ordinaires?)\b/],
  ];
  const fits = (kind, slot) => {
    if (kind === 'ring') return slot === 'ring1' || slot === 'ring2';
    if (kind === 'weapon') return !SLOTS.includes(slot) && slot !== 'offhand';
    return kind === slot;
  };

  // ---- text helpers ----
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/œ/g, 'oe').replace(/\s+/g, ' ').trim();
  const NUM_EN = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
  const NUM_FR = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)(?:,\d+)?|\d+(?:[.,]\d+)?/g;
  const numRe = (lang) => (lang === 'fr' ? NUM_FR : NUM_EN);
  const toNum = (s, lang) => (lang === 'fr' ? Number(s.replace(/[ \u00a0\u202f]/g, '').replace(',', '.')) : Number(s.replace(/,/g, '')));
  const numbers = (s, lang) => (String(s).match(numRe(lang)) || []).map((n) => toNum(n, lang));
  const FR_WORDS = /\b(de|du|des|la|le|les|au|aux|vous|vos|votre|pendant|degats|maximum de|puissance|chances)\b/g;
  const EN_WORDS = /\b(of|the|to|you|your|damage|item power|chance|maximum life|per|with|resistance|armor|skills?|speed)\b/g;
  const guessLang = (s) => { const p = plain(s); return (p.match(FR_WORDS) || []).length > (p.match(EN_WORDS) || []).length ? 'fr' : 'en'; };

  const RANGE = /\+?\s*[[({|]\s*\d[\d.,\s\u00a0\u202f]*(?:\s*[-–—~]\s*\d[\d.,\s\u00a0\u202f]*)?\s*[\])}|]\s*(?:%|s\b)?/g;
  const ONLY = /\([^()]*\b(only|uniquement|seulement)\b[^()]*\)?/gi; // "(Necromancer Only)"
  const COMPARE = /\(\s*[+\-–]\s*[\d.,\s]+%?[^()]*\)/g; // "(+12.5%)" shown when comparing with another item

  function cleanLine(s) {
    return String(s || '')
      .replace(/[\u201C\u201D«»]/g, '"').replace(/[’‘`´]/g, "'").replace(/[×✕]/g, 'x')
      .replace(/[[|(]\s*([+x])\s*[\]|)]/gi, '[$1]')
      // a closing bracket read as 1: "[46.0 - 57.51%" is "[46.0 - 57.5]%"
      .replace(/(\[?\d+[.,]\d\s*[-–—~]\s*\d+[.,]\d)[1lI|]\s?%/g, '$1]%')
      .replace(/(\[\d+\s*[-–—~]\s*\d+)[1lI|]\s?%(?!.*\])/g, '$1]%')
      .replace(/(\[\d+[.,]\d)[1lI|]\s?%/g, '$1]%')
      .replace(/([-–—~])\s*[|:;!]+\s*(?=\d)/g, '$1 ')
      .replace(/(\d)\s+(?=[.,]\d)/g, '$1')
      .replace(/(\d)\s*[oO](?=[\d%.,\s]|$)/g, (m, d) => (/\s/.test(m) ? m : `${d}0`))
      .replace(/\s*\|+\s*$/, '')
      .replace(/\s+/g, ' ').trim();
  }
  // Junk left of a stat: its bullet read as letters or symbols ("© +93 Intelligence", "o +10%").
  const dropBullet = (s) => s.replace(/^(?:[^\p{L}\d+[(]+|[\p{L}\d]{1,2}[^\p{L}\d+]*\s(?=[+x]\s?\d|\[\d))+/u, '');

  function rangeOf(text, lang) {
    const m = text.replace(/\[[+x]\]/gi, '').match(RANGE);
    if (!m) return null;
    const n = numbers(m[0], lang);
    return n.length ? [n[0], n[n.length - 1]] : null;
  }
  const stripExtras = (s) => s.replace(/\[\s*[+x]\s*\]/gi, ' ').replace(RANGE, ' ').replace(ONLY, ' ').replace(COMPARE, ' ').replace(/\s+/g, ' ').trim();

  // ---- fuzzy matching: share of common letter pairs ----
  const letters = (s) => plain(s).replace(/#/g, ' ').replace(/[^a-z' ]+/g, ' ').replace(/\bx\b/g, ' ').replace(/[' ]+/g, ' ').trim();
  function pairs(s) {
    const m = new Map();
    const t = ` ${letters(s)} `;
    for (let i = 0; i < t.length - 1; i++) { const p = t.slice(i, i + 2); m.set(p, (m.get(p) || 0) + 1); }
    return { m, n: Math.max(0, t.length - 1) };
  }
  function likeness(a, b) {
    if (!a.n || !b.n) return 0;
    let c = 0;
    for (const [p, n] of a.m) c += Math.min(n, b.m.get(p) || 0);
    return (2 * c) / (a.n + b.n);
  }
  const lazy = (fn) => { let v; return () => (v === undefined ? (v = fn()) : v); };
  // How many words of `a` have no counterpart in `b`, allowing for OCR slips. Tells "Critical Strike
  // Damage" from "Bone Critical Strike Damage".
  const MINOR = /^(of|to|the|for|by|in|on|a|au|aux|de|des|du|d|l|la|le|les|en|par|ranks?)$/;
  const words = (t) => letters(t).split(' ').filter((w) => w.length > 1 && !MINOR.test(w));
  const strangers = (a, b) => a.filter((w) => !b.includes(w) && !b.some((o) => Math.abs(o.length - w.length) < 3 && likeness(pairs(w), pairs(o)) > 0.55)).length;
  // Numbers of a wording in order: "#" or a fixed number, each with or without "%".
  const tokens = (t, lang) => [...t.matchAll(new RegExp(`(#|${numRe(lang).source})(\\s?%)?`, 'g'))].map((m) => ({ v: m[1] === '#' ? '#' : toNum(m[1], lang), pct: !!m[2] }));
  // Gems can multiply two elements at once ("x28% Fire and Holy Damage Multiplier"). The game's list only
  // has the single ones, so the pairs are put together from its own words for each element.
  const ELEMENTS = [['Fire', 'de feu'], ['Cold', 'de froid'], ['Lightning', 'de foudre'], ['Poison', 'de poison'], ['Shadow', 'd’ombre'], ['Physical', 'physiques'], ['Holy', 'Sacrés']];
  const PAIRS = ELEMENTS.flatMap((a) => ELEMENTS.filter((b) => b !== a).map((b) => [`x#% ${a[0]} and ${b[0]} Damage Multiplier`, `Multiplicateur de dégâts ${a[1]} et ${b[1]} : x#%`]));
  // stats of seals and Horadric gear that the lists don't have
  const MORE = [['#% Maximum Life', 'Maximum de vie augmenté de #%'], ['+#% Damage while in Shadowform', '+#% aux dégâts sous forme d’ombre'], ['+#% Damage while in Werebear', '+#% de dégâts sous forme ursoïde']];
  const AFFIXES = [...DB.AFFIXES, ...PAIRS, ...MORE];
  const affixIndex = lazy(() => AFFIXES.flatMap(([en, fr]) => [['en', en], ['fr', fr]].map(([lang, t]) => ({ key: en, lang, text: t, p: pairs(t), nums: tokens(t, lang), mult: /\bx#/.test(t) }))));
  const nameIndex = (rows, i, lang) => rows.map((r) => ({ row: r, lang, p: pairs(r[i]) }));
  const uniqueNames = lazy(() => [...nameIndex(DB.UNIQUES, 0, 'en'), ...nameIndex(DB.UNIQUES, 1, 'fr')]);
  const uniqueTexts = lazy(() => [...nameIndex(DB.UNIQUES, 2, 'en'), ...nameIndex(DB.UNIQUES, 3, 'fr')]);
  const aspectTexts = lazy(() => [...nameIndex(DB.ASPECTS, 2, 'en'), ...nameIndex(DB.ASPECTS, 3, 'fr')]);
  const AFFIX_FR = lazy(() => new Map(AFFIXES.map(([en, fr]) => [en, fr])));

  function best(index, text, min) {
    const p = pairs(text);
    let top = null;
    for (const e of index) { const s = likeness(p, e.p); if (s >= min && (!top || s > top.score)) top = { ...e, score: s }; }
    return top;
  }

  // "230 All Resist" (base line of jewelry) has no entry of its own in the game's stat list
  const ALIASES = [[/all resist(ances?)?$|toutes les resistances$/, '+# Resistance to All Elements'], [/^[\d.,\s]+(armor|(points )?d'armure|armure)$/, '+# Armor']];

  function matchAffix(text, lang) {
    const t = stripExtras(text);
    const p0 = plain(t);
    const v = tokens(t, lang);
    for (const [re, key] of ALIASES) if (re.test(p0) && v.length) return { key, v: [v[0].v], score: 1 };
    const p = pairs(t);
    const mult = /(^|[\s:])x\s?\d/i.test(t);
    const mine = words(t);
    let top = null;
    for (const e of affixIndex()) {
      let s = likeness(p, e.p);
      if (s < 0.6) continue;
      if (e.nums.length !== v.length) s -= 0.05 * Math.min(3, Math.abs(e.nums.length - v.length));
      else if (e.nums.some((n, i) => n.pct !== v[i].pct)) s -= 0.12;
      if (e.mult !== mult) s -= 0.06;
      if (e.lang !== lang) s -= 0.03;
      if (s > 0.68) s -= 0.08 * strangers(words(e.text), mine) + 0.03 * strangers(mine, words(e.text));
      if (!top || s > top.score) top = { key: e.key, score: s, nums: e.nums };
    }
    if (!top || top.score < 0.72 || v.length < top.nums.length) return null;
    return { key: top.key, v: top.nums.map((n, i) => (n.v === '#' ? v[i].v : null)).filter((n) => n !== null), score: top.score };
  }

  // One stat line, as read or as typed by the user.
  function parseStat(text, lang, extra) {
    const t = cleanLine(dropBullet(cleanLine(text)));
    lang = lang || guessLang(t);
    const m = matchAffix(t, lang);
    return { text: stripExtras(t), key: m ? m.key : null, v: m ? m.v : [], score: m ? m.score : 0, range: rangeOf(t, lang), kind: 'affix', ga: false, ...extra };
  }

  const fmtNum = (n, lang) => Number(n).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 });
  function fill(template, v, lang) { let i = 0; return template.replace(/#/g, () => (i < v.length ? fmtNum(v[i++], lang) : '#')); }
  // A stat in the display language, with the official wording when it is known.
  function statText(st, lang) {
    if (!st.key) return st.text;
    const t = lang === 'fr' ? AFFIX_FR().get(st.key) || st.key : st.key;
    const out = fill(t, st.v || [], lang);
    return st.kind === 'base' ? out.replace(/^\+/, '') : out;
  }

  // ---- type line and name ----
  function parseType(text) {
    const p = plain(text).replace(/-\s+/g, '-');
    const rarity = (RARITIES.find(([, re]) => re.test(p)) || [null])[0];
    const word = (w) => new RegExp(`(^|[^a-z])${plain(w)}([^a-z]|$)`).test(p);
    let type = TYPES.find((t) => word(t[0])) || TYPES.find((t) => word(t[1]));
    if (!type) { // OCR slip in the type's word
      let top = 0.7;
      const rest = p.replace(/\b(ancestra\w*|bloodied|mythic|mythique|unique|legendary|legendaire|rare|magic|magique)s?\b/g, '');
      for (const t of TYPES) for (const w of [t[0], t[1]]) { const s = likeness(pairs(rest), pairs(w)); if (s > top) { top = s; type = t; } }
    }
    return { rarity, ancestral: /ancestra(l|ux)/.test(p), type: type ? type[2] : null, slotKind: type ? type[3] : null };
  }

  const POWER_LINE = /item\s*power|puissance/i;
  const isPowerLine = (s) => POWER_LINE.test(s) && /\d{2,4}/.test(s) && plain(s).replace(/[^a-z ]/g, '').trim().split(' ').length <= 6;
  const FOOTER = /(requires? level|niveau (requis|\d)|\brequis|sell value|valeur de (vente|revente)|prix de vente|account bound|lie au compte|durability\s*:|durabilite\s*:|unique equipped|equipe unique|tempers?:|trempes?\s*:|unlocks new|upgrades an aspect|lord of hatred item|vessel of hatred item|unmodifiable|non modifiable)/;
  const SCROLL = /scroll down|faire defiler|defiler vers/;
  const LOST = /properties lost|proprietes perdues/;
  const BASE = /(damage per second|degats par seconde|damage per hit|degats par coup|attacks? per second|attaques? par seconde|^[\d.,\s]+(armor|(points )?d'armure|all resist)|main hand weapon damage|block chance|chances? de bloquer)/;
  const WEAPON_BASE = /(damage per second|degats par seconde|damage per hit|degats par coup|attacks? per second|attaques? par seconde)/;
  const isBase = (s) => BASE.test(plain(dropBullet(cleanLine(s)))) && /\d/.test(s) && !/^[^\d]{0,3}\+/.test(s);
  const isFooter = (s) => FOOTER.test(plain(s)) || SCROLL.test(plain(s));
  const META = /(masterwork|upgrades?\s*:|ameliorations?\s*:|\bquality|qualite|sanctified|sanctifie|indestructible|imperfection|^\[ph\])/;
  const EMPTY = /empty socket|chasse vide|emplacement vide/;
  const STARTS = /^[^\p{L}\d]{0,3}(?:[+x]?\s?\d|lucky hit|coup de chance|imprinted|impregn|empty socket|chasse vide|multiplicateur|evade grants|rampage|saccage|hunger|blood orbs|attacks reduce)/u;

  // Joins wrapped lines so that each entry is one stat, power or base value.
  function group(lines) {
    const out = [];
    const known = lines.some((l) => l.icon);
    let prev = null;
    for (const l of lines) {
      const text = cleanLine(l.text);
      const p = plain(text);
      const cur = out[out.length - 1];
      const h = l.bbox ? l.bbox.y1 - l.bbox.y0 : 0;
      const gap = prev && prev.bbox && l.bbox ? l.bbox.y0 - prev.bbox.y1 : 0;
      const open = cur && (cur.text.match(/\[/g) || []).length > (cur.text.match(/\]/g) || []).length;
      let fresh;
      let gem = false;
      if (!cur || FOOTER.test(p)) fresh = true;
      else if (open && !(l.icon && cur.lines > 1)) fresh = false; // "[46.0 -" / "57.5]%"
      else if (l.icon) fresh = true;
      else if (META.test(plain(cur.text)) || BASE.test(plain(cur.text))) fresh = true;
      else if (BASE.test(p) && /\d/.test(p) && !cur.icon) fresh = true;
      else if (/^[^\p{L}\d\s+[(]{1,2}\s?[+x]?\s?\d/u.test(text) && !/^[-–—]/.test(text)) { fresh = true; gem = true; } // a gem's icon read as "@"
      else if (!known) fresh = STARTS.test(p) || META.test(p) || EMPTY.test(p) || gap > 1.1 * h;
      else fresh = gap > 1.1 * h || EMPTY.test(p) || META.test(p);
      if (fresh) out.push({ text, icon: l.icon || (gem ? { gem } : null), loose: !l.icon && !gem, lines: 1 });
      else { cur.text = cleanLine(`${cur.text} ${text}`); cur.lines++; }
      prev = l;
    }
    return out;
  }

  function parseTooltip(lines, opts = {}) {
    const ls = (lines || []).map((l) => (typeof l === 'string' ? { text: l } : l)).filter((l) => l && String(l.text || '').trim());
    let at = ls.findIndex((l) => isPowerLine(l.text));
    // the bottom of a tooltip seen before: its name, type and power are out of sight
    if (opts.known) return readBody(ls.slice(Math.max(0, ls.findIndex((l) => l.icon))), { ...opts.known, stats: [], power: null, ref: null, truncated: false });
    if (at < 0) return null;
    const lang = opts.lang || guessLang(ls.map((l) => l.text).join(' '));
    const itemPower = numbers(ls[at].text, lang).slice(0, 2).reduce((a, b, i) => (i === 0 ? b : /\+/.test(ls[at].text) ? a + b : a), null);

    // upwards from the item power: the type (1-2 lines, holds the quality word), then the name
    let ti = at - 1;
    while (ti > 0 && at - ti < 3 && !RARITIES.some(([, re]) => re.test(plain(ls[ti].text))) && !/ancestra(l|ux)/.test(plain(ls[ti].text))) ti--;
    if (ti < 0 || !(RARITIES.some(([, re]) => re.test(plain(ls[ti].text))) || /ancestra(l|ux)/.test(plain(ls[ti].text)))) ti = Math.max(0, at - 1);
    // French puts the quality last ("Baguette ancestrale / légendaire"): the line above may start the type
    if (ti > 1 && !parseType(ls.slice(ti, at).map((l) => l.text).join(' ')).type && parseType(ls[ti - 1].text).type && ls[ti - 1].text !== ls[ti - 1].text.toUpperCase()) ti--;
    const type = parseType(ls.slice(ti, at).map((l) => l.text).join(' '));
    const nameLines = ls.slice(0, ti).map((l) => nameWords(cleanLine(l.text)).replace(/^[^\p{L}\d]+|[^\p{L}\d'")]+$/gu, ''))
      .filter((t) => /\p{L}{2}/u.test(t) && !/^(equipped|equipe|equipee|equipes)$/.test(plain(t)) && !/transmog/i.test(t)).slice(-4);
    const item = {
      name: titleCase(nameLines.join(' ')), lang, itemPower, rarity: type.rarity || 'common', ancestral: type.ancestral, type: type.type, slotKind: type.slotKind,
      stats: [], power: null, ref: null, truncated: false,
    };
    return readBody(ls.slice(at + 1), item);
  }

  // Everything under the item power line: base values, stats, power, gems.
  function readBody(body, item) {
    const lang = item.lang;
    if (body.some((l) => SCROLL.test(plain(l.text)))) item.truncated = true;
    const end = body.findIndex((l) => { const p = plain(l.text); return l.aside || SCROLL.test(p) || FOOTER.test(p) || LOST.test(p); });
    if (end >= 0) body = body.slice(0, end);

    const entries = group(body).filter((g) => !EMPTY.test(plain(g.text)))
      .map((g) => ({ ...g, st: parseStat(g.text, lang), words: letters(stripExtras(g.text)).split(' ').length }));
    const power = findPower(entries, item);
    let afterPower = false;
    for (const g of entries) {
      const p = plain(g.text);
      const st = g.st;
      if (power && g === power.g) { afterPower = true; continue; }
      if (WEAPON_BASE.test(p) || (isBase(g.text) && !item.stats.some((s) => s.kind === 'affix'))) {
        item.stats.push({ ...st, text: cleanLine(dropBullet(cleanLine(g.text))).replace(/^\+\s+/, '').replace(COMPARE, '').trim(), kind: 'base', range: null });
        continue;
      }
      if (META.test(p) && p.length < 40) continue;
      if (!st.key && (g.loose || g.words > 20)) continue; // flavour text, stray scenery
      if (!st.key && !/\d/.test(g.text) && !matchRune(g.text)) continue;
      if (afterPower || (g.icon && g.icon.gem && !st.range)) st.kind = 'gem';
      else st.ga = !st.range && !!st.key && (g.icon ? !!g.icon.big : true) && item.rarity !== 'mythic';
      item.stats.push(st);
    }
    // without any visible range (the game option is off), a missing range says nothing
    if (!item.stats.some((s) => s.range)) for (const s of item.stats) s.ga = false;
    for (const s of item.stats) delete s.score;
    return identify(item, power);
  }

  // The entry that is the item's legendary or unique power: the closest to a known one, or failing
  // that the longest text that isn't a stat.
  function findPower(entries, item) {
    if (!['legendary', 'unique', 'mythic'].includes(item.rarity)) return null;
    let top = null;
    for (const g of entries) {
      const imprinted = /^\W*(imprinted|impregn|empreinte)/.test(plain(g.text));
      const cand = g.words > 3 ? identifyPower(g.text, item) : null;
      const s = (cand ? cand.score : 0) + (imprinted ? 1 : 0);
      if (s && s > g.st.score && (!top || s > top.s)) top = { g, text: g.text, cand, s };
    }
    if (top) return top;
    const long = entries.filter((g) => !g.st.key && g.words > 7 && !g.loose && !/^\W*(lucky hit|coup de chance)/.test(plain(g.text)));
    return long.length ? { g: long[0], text: long[0].text, cand: null } : null;
  }

  // Names are in capitals: anything else on their lines is part of the item's picture.
  function nameWords(t) {
    t = t.replace(/[©®@]/g, 'O').replace(/\bOf\b/g, 'OF').replace(/(\p{Lu}{2})O(?=\p{Ll})/gu, '$1O'); // the game's ornate O
    const caps = t.split(' ').filter((w) => /\p{Lu}{2}/u.test(w));
    if (!caps.length || caps.some((w) => /\p{Ll}{2}/u.test(w))) return t;
    return t.split(' ').filter((w) => !/\p{Ll}/u.test(w) && /\p{L}|\d{2}/u.test(w) && (w.length > 1 || w === 'À')).join(' ');
  }

  const SMALL = new Set(['of', 'the', 'and', 'a', 'in', 'to', 'for', 'de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'au', 'aux', 'à']);
  const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().split(' ').map((w, i) => (i && SMALL.has(w) ? w : w.replace(/^((?:d|l)')?(\p{L})/u, (m, a, b) => (a && i ? a : a ? a.toUpperCase() : '') + b.toUpperCase()))).join(' ') : s);

  // what is left of a misread "[x]" or "[+]" is dropped too
  const powerText = (s) => stripExtras(s).replace(/\s*\|/g, '').replace(/\s*\[?\s*[+x]?\s*\]/gi, '').replace(/\s+([.,])(?=\s|$)/g, '$1').replace(/^\W*(imprinted|impr[ée]gn\p{L}*|empreinte)\s*:?\s*/iu, '');
  function identifyPower(text, item) {
    const t = powerText(text);
    const uniq = item.rarity === 'unique' || item.rarity === 'mythic';
    return best(uniq ? uniqueTexts() : aspectTexts(), t, 0.66);
  }
  const matchRune = (text) => DB.RUNES.some((r) => [r[2], r[3]].some((d) => d && likeness(pairs(text), pairs(d)) > 0.75));

  const likeName = (name, row) => [row[0], row[1]].some((n) => plain(name).includes(plain(n)));

  // Finds the official item: a unique by its name (or power), a legendary by its aspect's power.
  function identify(item, power) {
    const uniq = item.rarity === 'unique' || item.rarity === 'mythic';
    let hit = uniq && item.name ? best(uniqueNames(), item.name, 0.72) : null;
    const cand = power && power.cand;
    // a middling likeness only counts when the item's own name carries the aspect's name
    if (!hit && cand && (cand.score > 0.8 || likeName(item.name, cand.row))) hit = cand;
    if (hit) item.ref = { kind: uniq ? 'unique' : 'aspect', en: hit.row[0], fr: hit.row[1] };
    if (uniq && hit) item.name = item.lang === 'fr' ? hit.row[1] : hit.row[0];
    if (power) {
      const raw = powerText(power.text);
      const official = hit && hit.row[item.lang === 'fr' ? 3 : 2];
      const v = numbers(raw, item.lang);
      const a = tokens(official || '', item.lang), b = tokens(raw, item.lang);
      const safe = official && likeness(pairs(raw), pairs(official)) > 0.85 && a.length === b.length && a.every((n, i) => n.v === '#' && n.pct === b[i].pct);
      item.power = { text: safe ? fill(official, v, item.lang) : raw, v };
    }
    return item;
  }

  // Second screenshot of a long tooltip, after scrolling: adds what the first one didn't show.
  function mergeItems(a, b) {
    if (!a) return b;
    if (!b) return a;
    // one line read twice can differ by a letter, or by a digit that OCR got wrong once
    const same = (x, y) => (x.key || y.key ? x.key === y.key : likeness(pairs(x.text), pairs(y.text)) > 0.8);
    const out = { ...a, stats: [...a.stats], truncated: !!b.truncated };
    // the last line of the first capture may have been cut in the middle: the second one has it whole
    const last = out.stats[out.stats.length - 1];
    if (last) {
      const start = plain(last.text);
      const whole = b.stats.find((s) => plain(s.text).startsWith(start) && plain(s.text).length > start.length);
      if (whole) out.stats[out.stats.length - 1] = whole;
    }
    for (const s of b.stats) {
      const n = (list) => list.filter((o) => same(o, s)).length;
      if (n(out.stats) < n(b.stats)) out.stats.push(s);
    }
    const rank = { base: 0, affix: 1, gem: 2 };
    out.stats.sort((x, y) => rank[x.kind] - rank[y.kind]);
    // a power that was cut in the middle isn't recognised: the recognised reading wins, then the longest
    if (b.power && (!out.power || (b.ref && !out.ref) || (!!b.ref === !!out.ref && b.power.text.length > out.power.text.length))) { out.power = b.power; out.ref = b.ref || out.ref; }
    return out;
  }

  // ---- totals ----
  const MAIN = ['# Strength', '# Intelligence', '# Willpower', '# Dexterity'];
  const RESIST = ['Fire', 'Cold', 'Lightning', 'Poison', 'Shadow', 'Physical'].map((r) => `+# ${r} Resistance`);
  // the game's list holds "+# Intelligence" and "# Intelligence": one stat
  const sumKey = (key) => key.replace(/^\+/, '').trim();

  /** items: { slot: item }. -> [{ key, v, parts: [{ slot, value, ga, from }], group }], biggest groups first. */
  function totals(items) {
    const rows = new Map();
    const loose = [];
    for (const [slot, it] of Object.entries(items || {})) {
      if (!it) continue;
      for (const s of it.stats) {
        if (s.kind === 'base' && !/Armor$|All Elements$/.test(s.key || '')) continue; // weapon speed and damage don't add up
        if (!s.key || !s.v.length) { if (s.kind !== 'base') loose.push({ key: null, text: s.text, parts: [{ slot }], group: 'other' }); continue; }
        // "+40% Damage for 4 Seconds": only the first number adds up, and only with the same other numbers
        const id = `${sumKey(s.key)}|${s.v.slice(1)}`;
        if (!rows.has(id)) rows.set(id, { key: s.key, v: [0, ...s.v.slice(1)], parts: [], group: groupOf(s.key) });
        const r = rows.get(id);
        r.v[0] = round(r.v[0] + s.v[0]);
        r.parts.push({ slot, value: s.v[0], ga: !!s.ga });
      }
    }
    const find = (k) => rows.get(`${sumKey(k)}|`);
    const spread = (allKey, keys) => {
      const all = find(allKey);
      if (!all) return;
      for (const k of keys) { const r = find(k); if (r) { r.v[0] = round(r.v[0] + all.v[0]); r.parts.push({ value: all.v[0], from: all.key }); } }
    };
    spread('# All Stats', MAIN);
    spread('+# Resistance to All Elements', RESIST);
    const order = ['core', 'offense', 'defense', 'skills', 'other'];
    return [...rows.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.key.replace(/^\W+/, '').localeCompare(b.key.replace(/^\W+/, ''))).concat(loose);
  }
  const round = (n) => Math.round(n * 100) / 100;
  function groupOf(key) {
    if (/ (Strength|Intelligence|Willpower|Dexterity|All Stats)$/.test(key)) return 'core';
    if (/^\+?# (Ranks? )?to /.test(key)) return 'skills';
    if (/Resist|Armor|Maximum Life|Life |Damage Reduction|Dodge|Block|Barrier|Healing|Fortify|Impairment|Thorns/.test(key)) return 'defense';
    if (/Damage|Critical|Attack Speed|Vulnerable|Overpower|Lucky Hit/.test(key)) return 'offense';
    return 'other';
  }

  return { SLOTS, slotsFor, TYPES, TYPE, fits, parseTooltip, parseStat, parseType, isPowerLine, isBase, isFooter, matchAffix, statText, mergeItems, totals, numbers, guessLang, plain, fill, fmtNum, titleCase };
});
