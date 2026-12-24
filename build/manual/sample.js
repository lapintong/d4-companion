/*
 * The invented characters shown in the user manual's pictures. Nobody's real character: no screenshot of the game is used.
 * sample(lang) -> { settings(lang), characters: [character.json, ...] }, written by make-media.js in an empty user data folder.
 */
const path = require('path');
const src = (f) => require(path.join(__dirname, '../../src', f));
const Db = src('treedb.js'), B = src('buildstats.js'), R = src('itemread.js'), P = src('paragontree.js'), Charms = src('charmread.js'), Uniques = src('uniques.js').ITEMS;

module.exports = (lang) => {
const FR = lang === 'fr';
const CLS = 'sorcerer', C = Db.CLASSES[CLS], nodes = C.tree.nodes;

// ---- gear, written the way the game's details window is ----
const GEAR = {
  helm: ['HARLEQUIN CREST', 'Ancestral Mythic Unique Helm', '900 Item Power', '1,250 Armor', '+1,480 Maximum Life', '+20.0% Cooldown Reduction', '+4 to All Skills', '+20.0% Damage Reduction'],
  chest: ['RAIMENT OF THE INFINITE', 'Ancestral Unique Chest Armor', '900 Item Power', '1,540 Armor', '+145 Intelligence', '+1,390 Maximum Life', '+62.0% Damage to Close Enemies', '+3 to Mastery Skills'],
  gloves: ["ADEPT'S GRASP", 'Ancestral Legendary Gloves', '900 Item Power', '640 Armor', '+138 Intelligence', '+12.5% Critical Strike Chance', '+14.0% Attack Speed', '+2 to Ball Lightning'],
  pants: ['LEGGINGS OF THE PROTECTOR', 'Ancestral Legendary Pants', '900 Item Power', '1,020 Armor', '+131 Intelligence', '+1,520 Maximum Life', '+10.5% Damage Reduction'],
  boots: ["ESU'S HEIRLOOM", 'Ancestral Unique Boots', '900 Item Power', '610 Armor', '+128 Intelligence', '+24.0% Movement Speed', '+11.0% Critical Strike Chance'],
  amulet: ['AMULET OF CONTROL', 'Ancestral Legendary Amulet', '900 Item Power', '+22.0% Lightning Resistance', '+12.0% Movement Speed', '+152 Intelligence', '+10.0% Cooldown Reduction'],
  ring1: ["TAL RASHA'S IRIDESCENT LOOP", 'Ancestral Unique Ring', '900 Item Power', '+15.0% Lightning Resistance', '+15.0% Cold Resistance', '+14.0% Attack Speed', '+10.0% Critical Strike Chance', '+36.0% Damage'],
  weapon: ["BLIGHTED WIZARD'S TOUCH", 'Ancestral Legendary Wand', '925 Item Power', '1,838 Damage Per Second', '[1,226 - 1,838] Damage per Hit', '1.20 Attacks per Second (Very Fast)', '+168 Intelligence', '+1,441 Maximum Life', '+49.5% Critical Strike Damage'],
};
const GREATER = { gloves: [2], weapon: [4], boots: [2], chest: [1] };
// what the French game writes on them (official names where the item has one)
const IN_FR = {
  gloves: 'Poigne d’adepte', pants: 'Jambières du protecteur', amulet: 'Amulette de contrôle', weapon: 'Toucher de sorcier',
  lines: ['1 838 dégâts par seconde', '[1 226 - 1 838] dégâts par coup', '1,20 attaque par seconde (très rapide)'],
};
const AT = Date.UTC(2026, 11, 20, 18, 0);
const gear = {};
for (const [slot, lines] of Object.entries(GEAR)) {
  gear[slot] = { ...R.parseTooltip(lines.map((text) => ({ text, icon: { big: true } }))), at: AT };
  const g = gear[slot], unique = Uniques.find((u) => R.plain(u.en) === R.plain(g.name));
  if (unique) g.ref = { kind: 'unique', en: unique.en, fr: unique.fr };
  if (FR && IN_FR[slot]) g.name = IN_FR[slot];
  if (FR && slot === 'weapon') IN_FR.lines.forEach((text, i) => { g.stats[i] = { ...g.stats[i], text }; });
  if (FR) g.lang = 'fr';
  for (const i of GREATER[slot] || []) if (gear[slot].stats[i]) gear[slot].stats[i].ga = true;
}

// ---- skill tree: points by the skill's English name, then its choices ----
const picks = {};
const take = (name, rank, ...mods) => {
  const i = nodes.findIndex((n) => n.t === 'skill' && B.both(n.n)[0] === name);
  if (i < 0) throw new Error(`no skill ${name}`);
  picks[i] = rank;
  for (const m of mods) {
    const k = nodes.findIndex((n) => n.t === 'mod' && n.p === nodes[i].p && B.both(n.n)[0] === m);
    if (k < 0) throw new Error(`no choice ${name} ${m}: ${nodes.filter((n) => n.t === 'mod' && n.p === nodes[i].p).map((n) => B.both(n.n)[0])}`);
    picks[k] = 1;
  }
};
take('Ball Lightning', 15, ...firstMods('Ball Lightning'));
take('Fire Bolt', 1);
take('Teleport', 5, 'Wormhole');
take('Ice Armor', 5, ...firstMods('Ice Armor'));
take('Flame Shield', 5, 'Firebird', 'Cooldown Reduction');
take('Unstable Currents', 10, ...firstMods('Unstable Currents'));
function firstMods(name) { // one choice in each group
  const s = nodes.find((n) => n.t === 'skill' && B.both(n.n)[0] === name), seen = new Set();
  return nodes.filter((n) => n.t === 'mod' && n.p === s.p && !seen.has(n.g) && seen.add(n.g)).map((n) => B.both(n.n)[0]);
}
nodes.forEach((n, i) => { if (n.t === 'pass' && Object.keys(picks).length < 24 && i % 3 === 0) picks[i] = Math.min(3, n.m || 3); });
const skills = { for: B.sigOf(C.tree), picks, seen: nodes.map((_n, i) => i) };

// ---- five Paragon boards joined in a line, each with its glyph ----
const ids = [0, 7, 3, 8, 1].map((i) => C.boards[i].id);
const pos = [[0, 0], [0, -1], [0, -2], [1, -2], [1, -1]];
let boards = ids.map((id) => ({ id, rot: 0, on: [], glyph: null, glyphOk: true }));
if (!P.valid(CLS, boards, pos)) throw new Error('boards do not join');
const names = ['Destruction', 'Electrocute', 'Elementalist', 'Unleash', 'Tactician'];
boards.forEach((_b, i) => {
  const def = C.boards.find((b) => b.id === ids[i]);
  const goals = [B.socketOf(def), ...Object.keys(def.cells).map(Number).filter((c) => ['r', 'l'].includes(Db.NODES[def.cells[c]].r)).slice(0, 4)];
  for (const c of goals) if (c >= 0 && !boards[i].on.includes(c)) boards = P.toggle(CLS, boards, pos, P.id(i, c));
});
boards.forEach((b, i) => { const g = C.glyphs.find((x) => B.both(x.n)[0] === names[i]); b.glyph = { id: g.id, level: [100, 86, 72, 60, 45][i] }; b.glyphOk = true; });

// ---- talisman: four charms of a set, a seal ----
const setNo = Db.SETS.findIndex((s) => /^Tal Rasha/.test(B.both(s.n)[0]));
const charms = {};
Db.SETS[setNo].charms.slice(0, 5).forEach((n, i) => {
  const [en, fr] = B.both(n);
  charms[`charm${i + 1}`] = { charm: true, type: 'charm', slotKind: 'charm', lang: 'en', name: en, rarity: 'set', set: setNo, ref: { kind: 'charm', en, fr }, at: AT,
    stats: [R.parseStat(['+42 Intelligence', '+3.5% Critical Strike Chance', '+280 Maximum Life', '+4.0% Attack Speed', '+12.0% Lightning Damage'][i], 'en')].map((s) => ({ ...s, kind: 'affix', range: null })) };
});
const sealName = 'Seal of the Diamond Mind', sealRef = Charms.LIST.find((e) => e.en === sealName);
charms.seal = { charm: true, type: 'seal', slotKind: 'seal', lang: 'en', name: sealName, rarity: 'legendary', set: null, ref: { kind: 'seal', en: sealName, fr: (sealRef && sealRef.fr) || sealName }, at: AT, stats: [] };

// ---- mercenaries and season ----
const mercTree = (id, ...want) => { const t = Db.MERCS[id].tree; return { for: B.sigOf(t), seen: [], picks: Object.fromEntries(want.map((n) => { const i = t.nodes.findIndex((x) => x.n && B.both(x.n)[0] === n); if (i < 0) throw new Error(`no ${n}`); return [i, 1]; })) }; };
const mercs = { hired: 'shieldbearer', second: { id: 'berserkercrone', skill: 'Bloodthirst', when: 'cast', cast: 'Ball Lightning' } };
mercs.shieldbearer = mercTree('shieldbearer', "Raheir's Guard");
const T = Db.SEASON.tree;
const season = { for: B.sigOf(T), seen: [], picks: Object.fromEntries(T.nodes.map((n, i) => [n.t, i]).filter(([t, i]) => t === 'pass' && i <= 10).map(([, i]) => [i, 1])) };

// ---- the game's list of stats ----
const row = (v, sec, pct = false) => ({ v, pct, sec });
const rows = {
  Level: row(70, 'core'), Strength: row(142, 'core'), Intelligence: row(1486, 'core'), Willpower: row(322, 'core'), Dexterity: row(388, 'core'),
  Armor: row(5860, 'resist'), 'Fire Resistance': row(412, 'resist'), 'Lightning Resistance': row(486, 'resist'), 'Cold Resistance': row(455, 'resist'), 'Poison Resistance': row(398, 'resist'), 'Shadow Resistance': row(377, 'resist'),
  'Base Weapon Damage': row(1532, 'offense'), 'Weapon Speed': row(1.2, 'offense'), 'Attack Speed Bonus': row(46, 'offense', true), 'Critical Strike Chance': row(52.5, 'offense', true), 'Critical Strike Damage': row(318, 'offense', true), 'Vulnerable Damage': row(96, 'offense', true),
  'Maximum Life': row(38250, 'defense'), 'Cooldown Reduction': row(32.4, 'utility', true), 'Movement Speed': row(136, 'utility', true),
};

const character = (id, name, over = {}) => ({
  id, created: AT, updated: AT, name, title: '', cls: CLS, level: 70,
  stats: { strength: 142, intelligence: 1486, willpower: 322, dexterity: 388, weaponDamage: 1838, toughness: 412500 },
  gear, skills, paragon: boards, charms, mercs, season, sheet: { at: AT, rows }, ...over,
});

return {
  AT,
  characters: [
    character('csample0001', 'Elyra'),
    { id: 'csample0002', created: AT, updated: AT - 1000, name: 'Borun', title: '', cls: 'barbarian', level: 42, stats: { strength: 640, intelligence: 88, willpower: 120, dexterity: 210, weaponDamage: 720, toughness: 98000 }, gear: { pants: gear.pants }, },
  ],
  settings: (language, more = {}) => ({ language, theme: 'dark', closeToTray: false, soundOn: false, updates: { checkOnStart: false }, ...more }),
};
};
