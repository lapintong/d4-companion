/*
 * Loot filter generator (shared by the renderer and the tests).
 *
 * Diablo IV imports a loot filter as a text code: Character menu > Loot Filter > Import. The code is
 * base64 of a protobuf message; the layout below was worked out by the community and checked against
 * real in-game exports (fnuecke/diablo4-loot-filter-viewer, alcaras/d4-lootfilter-codec,
 * Freitag47/diablo4-lootfilter-generator, all MIT):
 *
 *   Filter    1 Rule (repeated, first = highest priority)  2 name  3, 4 version-like numbers
 *   Rule      1 name  2 action (0 show, 1 hide label, 2 recolor, 3 hide)  3 colour (fixed32 0xAARRGGBB)
 *             4 Condition (repeated, all must match)  5 enabled
 *   Condition 1 type  2 ids (repeated fixed32)  3 greater-affix pairs {1 id, 2 id}  4 value  5 value2  6 flag
 *     type 0 item power (4 min, 5 max) · 1 rarity (4 mask) · 2 properties (4: 1 none, 4 ancestral)
 *          3 codex upgrade (6 = 1) · 4 greater affix count (4 count, 6 = 1) · 5 item type (2)
 *          6 required affixes (2 ids, 3 greater, 4 "at least N") · 7 optional affixes · 8 unique (2)
 *          9 talisman set (2)
 *   Rarity mask: 1 common, 2 magic, 4 rare, 8 legendary, 16 unique, 32 mythic, 64 talisman set.
 *
 * The game writes zero values explicitly, keeps one canonical affix id per stat, drops rule names
 * longer than 24 characters and allows 25 rules per filter; the builders below respect all of it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lootfilter-data.js'));
  else root.D4LootFilter = factory(root.D4LootData);
})(typeof self !== 'undefined' ? self : this, function (DATA) {
  const MAX_RULES = 25;
  const MAX_NAME = 24; // UTF-8 bytes, to stay on the safe side of the game's 24-character limit

  const R = { common: 1, magic: 2, rare: 4, legendary: 8, unique: 16, mythic: 32, talisman: 64 };
  const ACTIONS = ['show', 'hide_label', 'recolor', 'hide'];
  const COND = ['item_power', 'rarity', 'properties', 'codex', 'ga_check', 'item_type', 'affixes', 'optional_affixes', 'unique', 'talisman_set'];

  const TYPES = {
    helm: 446830, chest: 446829, gloves: 446833, pants: 446831, boots: 446832, amulet: 446837, ring: 446836,
    mace: 446778, mace2h: 446788, sword: 446796, sword2h: 446799, axe: 446801, axe2h: 446802, staff: 446803,
    scythe: 446804, scythe2h: 446805, dagger: 446809, polearm: 446813, wand: 446819, bow: 446823, crossbow: 446825,
    focus: 446826, totem: 446827, shield: 446834, flail: 2312856, glaive: 1462897, quarterstaff: 1495597,
    charm: 2288901, seal: 2326144,
  };
  const GEAR_TYPES = Object.entries(TYPES).filter(([k]) => k !== 'charm' && k !== 'seal').map(([, v]) => v);

  // weapons each class can use, by slot family
  const WEAPONS = {
    barbarian: { one: ['axe', 'mace', 'sword', 'flail'], two: ['axe2h', 'mace2h', 'sword2h', 'polearm'], off: [], ranged: [] },
    druid: { one: ['axe', 'mace', 'flail', 'dagger'], two: ['axe2h', 'mace2h', 'staff', 'polearm'], off: ['totem'], ranged: [] },
    necromancer: { one: ['sword', 'dagger', 'wand', 'scythe', 'axe', 'mace', 'flail'], two: ['sword2h', 'scythe2h', 'axe2h', 'mace2h', 'polearm'], off: ['focus', 'shield'], ranged: [] },
    rogue: { one: ['sword', 'dagger'], two: [], off: [], ranged: ['bow', 'crossbow'] },
    sorcerer: { one: ['wand', 'dagger', 'sword', 'mace'], two: ['staff'], off: ['focus'], ranged: [] },
    spiritborn: { one: [], two: ['glaive', 'polearm', 'quarterstaff'], off: [], ranged: [] },
    paladin: { one: ['axe', 'mace', 'sword', 'flail'], two: ['axe2h', 'mace2h', 'sword2h'], off: ['shield'], ranged: [] },
    warlock: { one: ['axe', 'dagger', 'mace', 'sword', 'flail', 'scythe'], two: ['axe2h', 'mace2h', 'sword2h', 'scythe2h', 'staff'], off: ['focus'], ranged: [] },
  };
  const ALL_WEAPONS = ['mace', 'mace2h', 'sword', 'sword2h', 'axe', 'axe2h', 'staff', 'scythe', 'scythe2h', 'dagger', 'polearm', 'wand', 'bow', 'crossbow', 'flail', 'glaive', 'quarterstaff'];

  /** Item type ids for a slot family (helm ... ring, weapon, offhand, ranged, dual, weapon2h, bludgeon, slashing, jewelry, armor, weapons, any). */
  function slotTypes(slot, cls) {
    const w = WEAPONS[cls];
    const ids = (keys) => [...new Set(keys.map((k) => TYPES[k]))];
    switch (slot) {
      case 'helm': case 'chest': case 'gloves': case 'pants': case 'boots': case 'amulet': case 'ring': return [TYPES[slot]];
      case 'jewelry': return ids(['amulet', 'ring']);
      case 'armor': return ids(['helm', 'chest', 'gloves', 'pants', 'boots']);
      case 'dual': return ids(w ? w.one : ALL_WEAPONS);
      case 'weapon2h': return ids(w ? w.two : ALL_WEAPONS);
      case 'ranged': return ids(w && w.ranged.length ? w.ranged : ['bow', 'crossbow']);
      case 'bludgeon': return ids(['mace2h', 'flail']);
      case 'slashing': return ids(['sword2h', 'axe2h', 'polearm']);
      case 'offhand': return ids(w ? w.off : ['focus', 'totem', 'shield']);
      case 'weapon': case 'weapons': return ids(w ? [...w.one, ...w.two, ...w.ranged] : ALL_WEAPONS);
      default: return []; // any item type
    }
  }

  // colours (opaque ARGB); none of them is a rarity colour of the game
  const COLORS = {
    unique: 0xffff5050, set: 0xffbe82ff, codex: 0xff00c800, bis: 0xffffffff, gear: 0xff0096ff,
    ga: 0xff00ffff, seal: 0xffff64c8, stat: 0xff0096ff, white: 0xffffffff,
  };
  const STAT_COLORS = [0xff0096ff, 0xffffffff, 0xff00ffff, 0xffff64c8, 0xff00c800, 0xffbe82ff];

  // ---------------------------------------------------------------------------------------
  // wire codec
  // ---------------------------------------------------------------------------------------
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      s += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
      s += i + 2 < bytes.length ? B64[n & 63] : '=';
    }
    return s;
  }
  function fromBase64(str) {
    const clean = String(str).replace(/[^A-Za-z0-9+/]/g, '');
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
      const c = [0, 1, 2, 3].map((j) => (i + j < clean.length ? B64.indexOf(clean[i + j]) : -1));
      const n = ((c[0] & 63) << 18) | ((c[1] & 63) << 12) | ((Math.max(c[2], 0) & 63) << 6) | (Math.max(c[3], 0) & 63);
      out.push((n >> 16) & 255);
      if (c[2] >= 0) out.push((n >> 8) & 255);
      if (c[3] >= 0) out.push(n & 255);
    }
    return out;
  }
  function utf8(str) {
    const out = [];
    for (const ch of String(str)) {
      let c = ch.codePointAt(0);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else { out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); c = 0; }
    }
    return out;
  }
  function fromUtf8(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length;) {
      const b = bytes[i];
      let c; let n;
      if (b < 0x80) { c = b; n = 1; } else if (b < 0xe0) { c = b & 31; n = 2; } else if (b < 0xf0) { c = b & 15; n = 3; } else { c = b & 7; n = 4; }
      for (let j = 1; j < n; j++) c = (c << 6) | (bytes[i + j] & 63);
      s += String.fromCodePoint(c);
      i += n;
    }
    return s;
  }
  /** Shortens a name to the game's limit without cutting a character in half. */
  function clampName(name) {
    let s = String(name || '');
    while (utf8(s).length > MAX_NAME) s = [...s].slice(0, -1).join('');
    return s;
  }

  const varint = (n) => {
    const out = [];
    let v = Number(n);
    if (!(v >= 0)) throw new Error(`bad varint ${n}`);
    while (v > 127) { out.push((v % 128) | 128); v = Math.floor(v / 128); }
    out.push(v);
    return out;
  };
  const key = (f, w) => varint(f * 8 + w);
  const fVar = (f, v) => [...key(f, 0), ...varint(v)];
  const fI32 = (f, v) => { const u = v >>> 0; return [...key(f, 5), u & 255, (u >>> 8) & 255, (u >>> 16) & 255, (u >>> 24) & 255]; };
  const fLen = (f, bytes) => [...key(f, 2), ...varint(bytes.length), ...bytes];

  function encodeCondition(c) {
    const t = COND.indexOf(c.type);
    if (t < 0) throw new Error(`unknown condition ${c.type}`);
    const out = fVar(1, t);
    for (const id of c.ids || []) out.push(...fI32(2, id));
    for (const [a, b] of c.greater || []) out.push(...fLen(3, [...fI32(1, a), ...fI32(2, b)]));
    const v4 = c.min ?? c.mask ?? c.value ?? c.count;
    if (v4 !== undefined) out.push(...fVar(4, v4));
    if (c.max !== undefined) out.push(...fVar(5, c.max));
    if (c.flag !== undefined) out.push(...fVar(6, c.flag));
    return out;
  }

  function encodeRule(r) {
    const out = fLen(1, utf8(clampName(r.name)));
    out.push(...fVar(2, ACTIONS.indexOf(r.action)));
    out.push(...fI32(3, r.color === undefined ? COLORS.white : r.color));
    for (const c of r.conditions || []) out.push(...fLen(4, encodeCondition(c)));
    out.push(...fVar(5, r.enabled === false ? 0 : 1));
    return out;
  }

  /** Filter object -> import code. */
  function encode(filter) {
    if (filter.rules.length > MAX_RULES) throw new Error(`${filter.rules.length} rules, the game allows ${MAX_RULES}`);
    const out = [];
    for (const r of filter.rules) out.push(...fLen(1, encodeRule(r)));
    out.push(...fLen(2, utf8(clampName(filter.name))));
    out.push(...fVar(3, filter.f3 ?? 3), ...fVar(4, filter.f4 ?? 3));
    return toBase64(out);
  }

  function parse(bytes) {
    const out = [];
    let i = 0;
    const rv = () => { let r = 0; let m = 1; for (;;) { const c = bytes[i++]; if (c === undefined) throw new Error('truncated'); r += (c & 127) * m; m *= 128; if (c < 128) return r; } };
    while (i < bytes.length) {
      const k = rv();
      const f = Math.floor(k / 8);
      const w = k % 8;
      if (w === 0) out.push([f, w, rv()]);
      else if (w === 5) { out.push([f, w, (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0]); i += 4; } else if (w === 2) { const n = rv(); out.push([f, w, bytes.slice(i, i + n)]); i += n; } else if (w === 1) { i += 8; } else throw new Error(`wire type ${w}`);
      if (i > bytes.length) throw new Error('truncated');
    }
    return out;
  }

  /** Import code -> filter object (throws on a code that is not a loot filter). */
  function decode(code) {
    const bytes = fromBase64(code);
    if (!bytes.length) throw new Error('empty');
    const filter = { name: '', rules: [] };
    for (const [f, , v] of parse(bytes)) {
      if (f === 1) {
        const r = { name: '', action: 'show', color: COLORS.white, conditions: [], enabled: true };
        for (const [rf, , rv] of parse(v)) {
          if (rf === 1) r.name = fromUtf8(rv);
          else if (rf === 2) r.action = ACTIONS[rv] || String(rv);
          else if (rf === 3) r.color = rv;
          else if (rf === 4) {
            const c = { type: null };
            for (const [cf, , cv] of parse(rv)) {
              if (cf === 1) c.type = COND[cv] || String(cv);
              else if (cf === 2) (c.ids = c.ids || []).push(cv);
              else if (cf === 3) { const p = parse(cv); (c.greater = c.greater || []).push([p[0] && p[0][2], p[1] && p[1][2]]); } else if (cf === 4) c.value = cv;
              else if (cf === 5) c.max = cv;
              else if (cf === 6) c.flag = cv;
            }
            r.conditions.push(c);
          } else if (rf === 5) r.enabled = !!rv;
        }
        filter.rules.push(r);
      } else if (f === 2) filter.name = fromUtf8(v);
      else if (f === 3) filter.f3 = v;
      else if (f === 4) filter.f4 = v;
    }
    if (!filter.rules.length && !filter.name) throw new Error('not a loot filter');
    return filter;
  }

  // ---------------------------------------------------------------------------------------
  // conditions and rules
  // ---------------------------------------------------------------------------------------
  const cRarity = (mask) => ({ type: 'rarity', mask });
  const cAncestral = () => ({ type: 'properties', mask: 4 });
  const cNotAncestral = () => ({ type: 'properties', mask: 1 });
  const cTypes = (ids) => ({ type: 'item_type', ids });
  const cAffixes = (ids, n, ga) => ({ type: 'affixes', ids, greater: (ga || []).map((g) => [g, g]), count: n });
  const cGa = (n) => ({ type: 'ga_check', value: n, flag: 1 });
  const cCodex = () => ({ type: 'codex', flag: 1 });
  const cUniques = (ids) => ({ type: 'unique', ids });
  const cSets = (ids) => ({ type: 'talisman_set', ids });
  const cPowerBelow = (p) => ({ type: 'item_power', min: 0, max: Math.max(0, p - 1) });
  const rule = (name, action, conditions, color) => ({ name: clampName(String(name).trim()).trim(), action, color: color === undefined ? COLORS.white : color, conditions, enabled: true });

  const AFFIX = new Map(DATA.AFFIXES.map((a) => [a[0], { id: a[0], en: a[1], fr: a[2], slots: a[3] ? a[3].split(',') : [], classes: a[4] ? a[4].split(',') : [] }]));

  /** Affixes a class can roll, optionally only those of one slot family. */
  function affixesFor(cls, slot) {
    const fam = { jewelry: ['amulet', 'ring'], armor: ['helm', 'chest', 'gloves', 'pants', 'boots'], weapons: ['weapon'], dual: ['weapon'], weapon2h: ['weapon'], ranged: ['weapon'], bludgeon: ['weapon'], slashing: ['weapon'] }[slot] || (slot && slot !== 'any' ? [slot] : null);
    return [...AFFIX.values()].filter((a) => (!cls || !a.classes.length || a.classes.includes(cls)) && (!fam || a.slots.some((s) => fam.includes(s))));
  }

  const uniqueIds = (names) => [...new Set(names.flatMap((n) => DATA.UNIQUES[n] || []))];

  /**
   * Filter for one variant of a build.
   * opts: { name, cls, strict (hide the rest of the gear), ancestral (gear tiers only on ancestral items),
   *         ga (greater affix count to highlight, 0 = off), codex }
   * L(key, vars): rule names in the user's language (each under 24 bytes).
   */
  function forBuild(variant, opts, L) {
    const cls = opts.cls;
    const uIds = uniqueIds(variant.uniques || []);
    const slotRules = (variant.slots || []).map(([slot, ids, ga]) => ({ slot, ids, ga, types: slotTypes(slot, cls), n: Math.min(3, ids.length) }));
    const gearConds = (sr, ga) => {
      const c = [cRarity(R.rare | R.legendary)];
      if (opts.ancestral) c.push(cAncestral());
      if (sr.types.length) c.push(cTypes(sr.types));
      c.push(cAffixes(sr.ids, sr.n, ga));
      return c;
    };
    const assemble = (bis) => {
      const rules = [];
      if (uIds.length) rules.push(rule(L('lf.rule.uniques'), 'recolor', [cUniques(uIds)], COLORS.unique));
      if ((variant.sets || []).length) rules.push(rule(L('lf.rule.sets'), 'recolor', [cSets(variant.sets)], COLORS.set));
      if (opts.codex !== false) rules.push(rule(L('lf.rule.codex'), 'recolor', [cCodex()], COLORS.codex));
      for (const sr of bis) rules.push(rule(L('lf.rule.bis', { slot: L(`lf.slot.${sr.slot}`) }), 'recolor', gearConds(sr, sr.ga), COLORS.bis));
      for (const sr of slotRules) rules.push(rule(L('lf.rule.gear', { slot: L(`lf.slot.${sr.slot}`) }), 'recolor', gearConds(sr, []), COLORS.gear));
      if (opts.ga) rules.push(rule(L('lf.rule.ga', { n: opts.ga }), 'recolor', [cGa(opts.ga)], COLORS.ga));
      rules.push(rule(L('lf.rule.seals'), 'recolor', [cRarity(R.legendary | R.unique | R.mythic), cTypes([TYPES.seal])], COLORS.seal));
      rules.push(rule(L('lf.rule.setCharms'), 'show', [cRarity(R.talisman), cTypes([TYPES.charm])]));
      rules.push(rule(L('lf.rule.keepUniques'), 'show', [cRarity(R.unique | R.mythic)]));
      if (opts.strict) rules.push(rule(L('lf.rule.hideGear'), 'hide', [cRarity(R.common | R.magic | R.rare | R.legendary), cTypes(GEAR_TYPES)]));
      return rules;
    };
    // the greater-affix tier exists only for slots where the guide marks greater affixes; it goes
    // first when the filter would pass the game's 25-rule limit
    const bis = slotRules.filter((sr) => sr.ga.length);
    let rules = assemble(bis);
    while (rules.length > MAX_RULES && bis.length) { bis.pop(); rules = assemble(bis); }
    while (rules.length > MAX_RULES) { slotRules.pop(); rules = assemble(bis); }
    return { name: clampName(String(opts.name || '').trim()).trim(), rules };
  }

  /**
   * General-purpose filter.
   * opts: { name, cls, uniques, codex, ga (0-4), seals, charms, hide ('none' | 'common' | 'magic' | 'rare'),
   *         ancestralOnly, minPower (0 = off), hideRest, stats: [{ slot, ids, min, color }] }
   */
  function generic(opts, L) {
    const cls = opts.cls;
    const rules = [];
    const gearMask = R.common | R.magic | R.rare | R.legendary;
    if (opts.uniques) rules.push(rule(L('lf.rule.allUniques'), 'recolor', [cRarity(R.unique | R.mythic)], COLORS.unique));
    if (opts.codex) rules.push(rule(L('lf.rule.codex'), 'recolor', [cCodex()], COLORS.codex));
    (opts.stats || []).forEach((s, i) => {
      const ids = (s.ids || []).filter((id) => AFFIX.has(id));
      if (!ids.length) return;
      const c = [cRarity(R.magic | R.rare | R.legendary)];
      if (opts.ancestralOnly) c.push(cAncestral());
      const types = slotTypes(s.slot, cls);
      if (types.length) c.push(cTypes(types));
      c.push(cAffixes(ids, Math.max(1, Math.min(s.min || 1, ids.length))));
      rules.push(rule(L('lf.rule.stats', { n: i + 1, slot: L(`lf.slot.${s.slot || 'any'}`) }), 'recolor', c, s.color ?? STAT_COLORS[i % STAT_COLORS.length]));
    });
    if (opts.ga) rules.push(rule(L('lf.rule.ga', { n: opts.ga }), 'recolor', [cGa(opts.ga)], COLORS.ga));
    if (opts.seals) rules.push(rule(L('lf.rule.seals'), 'recolor', [cRarity(R.legendary | R.unique | R.mythic), cTypes([TYPES.seal])], COLORS.seal));
    if (opts.charms) rules.push(rule(L('lf.rule.setCharms'), 'recolor', [cRarity(R.talisman), cTypes([TYPES.charm])], COLORS.set));
    rules.push(rule(L('lf.rule.keepUniques'), 'show', [cRarity(R.unique | R.mythic)]));
    const low = { common: R.common, magic: R.common | R.magic, rare: R.common | R.magic | R.rare }[opts.hide];
    if (low) rules.push(rule(L('lf.rule.hideLow'), 'hide', [cRarity(low), cTypes(GEAR_TYPES)]));
    if (opts.minPower > 0) rules.push(rule(L('lf.rule.hidePower', { n: opts.minPower }), 'hide', [cRarity(gearMask), cPowerBelow(opts.minPower), cTypes(GEAR_TYPES)]));
    if (opts.ancestralOnly) rules.push(rule(L('lf.rule.hideNonAnc'), 'hide', [cRarity(gearMask), cNotAncestral(), cTypes(GEAR_TYPES)]));
    if (opts.hideRest) rules.push(rule(L('lf.rule.hideGear'), 'hide', [cRarity(gearMask), cTypes(GEAR_TYPES)]));
    return { name: clampName(String(opts.name || '').trim()).trim(), rules: rules.slice(0, MAX_RULES) };
  }

  const hex = (argb) => `#${(argb & 0xffffff).toString(16).padStart(6, '0')}`;

  return {
    MAX_RULES, MAX_NAME, RARITY: R, TYPES, GEAR_TYPES, WEAPONS, COLORS, AFFIX,
    encode, decode, forBuild, generic, affixesFor, slotTypes, clampName, hex, utf8,
    builds: DATA.BUILDS, uniques: DATA.UNIQUES,
  };
});
