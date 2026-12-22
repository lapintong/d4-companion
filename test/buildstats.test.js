const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Db = require('../src/treedb.js');
const B = require('../src/buildstats.js');
const Charms = require('../src/charmread.js');
const R = require('../src/itemread.js');
const Tiers = require('../src/tierlist.js');
const Store = require('../src/charstore.js');

// ---- game data: every class is complete, and every text has its French version ----
assert.equal(Object.keys(Db.CLASSES).length, 8);
for (const [cls, C] of Object.entries(Db.CLASSES)) {
  assert.ok(C.boards.length >= 9 && C.glyphs.length >= 15, cls);
  for (const n of C.tree.nodes) if (n.n) assert.ok(n.n[0] && n.n[1], `${cls} ${n.p}`);
  for (const [a, b] of C.tree.links) assert.ok(C.tree.nodes[a] && C.tree.nodes[b], `${cls} link`);
  for (const b of C.boards) { assert.ok(b.n[1]); assert.ok(B.socketOf(b) >= 0, b.id); for (const id of Object.values(b.cells)) assert.ok(Db.NODES[id], id); }
  for (const g of C.glyphs) assert.ok(g.n[1] && g.a.d[1], `${cls} ${g.id}`);
}
for (const t of [Db.SEASON.tree, ...Object.values(Db.MERCS).map((m) => m.tree)]) for (const n of t.nodes) if (n.n) assert.ok(n.n[1] && (n.d ? n.d[1] : n.ranks.every((r) => r[1])), n.n[0]);
assert.ok(Db.SEASON.name[1]);
for (const s of Db.STATS) assert.ok(s[0] && s[1], s[0]);

// ---- numbers in a text: always on, or only sometimes ----
const always = (t, own) => B.numbersIn(t, own).filter((e) => e.always).map((e) => [e.key, e.v]);
assert.deepEqual(always('You gain +10% Attack Speed.'), [['+#% Attack Speed', 10]]);
assert.deepEqual(always('Increase damage by x8.4%.'), [['x#% All Damage Multiplier', 8.4]]);
assert.deepEqual(always('Increase Cold damage by x8.4%.'), [['x#% Cold Damage Multiplier', 8.4]]);
for (const t of ['You deal x15% increased damage while Healthy.', 'Deal x60% increased damage to Vulnerable enemies.', 'You deal x20% increased Physical damage to Non-Elites and Bosses.', 'Heal for 22% of your Maximum Life on Hit.']) assert.deepEqual(always(t), [], t);
assert.deepEqual(always('Increase Mastery Skill damage by x10%.'), [['x#% Mastery Damage', 10]]); // named after its kind of skill, so it can be in the totals
assert.deepEqual(always('Fireball deals x30% increased damage.', 'Fireball'), []);

// ---- Paragon: turning, order of the boards, glyphs ----
assert.equal(B.turned(0, 1), 20);
assert.equal(B.turned(B.turned(B.turned(B.turned(37, 1), 1), 1), 1), 37);
const C = Db.CLASSES.sorcerer;
const def = C.boards[2];
const rare = Number(Object.keys(def.cells).find((c) => Db.NODES[def.cells[c]].r === 'r'));
const node = Db.NODES[def.cells[rare]];
const [stat, base, per] = node.q[0];
const need = base + 3 * per;
const at = (have) => B.paragonStats('sorcerer', [null, null, null, { id: def.id, rot: 0, on: [rare], glyph: null }], { [stat]: have }).boards[0].rares[0].met;
assert.equal(at(need), true);
assert.equal(at(need - 1), false); // the fourth board asks for more than the first
const cells = Object.keys(def.cells).map(Number);
const glyph = C.glyphs.find((g) => g.a.from);
const p20 = B.paragonStats('sorcerer', [{ id: def.id, rot: 0, on: cells, glyph: { id: glyph.id, level: 20 } }], {});
const p50 = B.paragonStats('sorcerer', [{ id: def.id, rot: 0, on: cells, glyph: { id: glyph.id, level: 50 } }], {});
assert.equal(p20.boards[0].glyph.radius, 3);
assert.equal(p50.boards[0].glyph.radius, 5);
assert.ok(p50.boards[0].glyph.inside > p20.boards[0].glyph.inside);
assert.equal(B.paragonStats('sorcerer', [{ id: def.id, rot: 0, on: [rare], glyph: { id: glyph.id, level: 50 } }], {}).boards[0].glyph, null); // socket not reached

// ---- charms and sets ----
const set = Db.SETS.findIndex((s) => s.n[0] === "Habacalva's Cauldron");
assert.ok(set >= 0);
assert.equal(Charms.identify('MLOR OF THE CAULDRON').en, 'Mlor of the Cauldron');
assert.equal(Charms.identify('I MESRS OF THE CAULDRON 7 *').en, 'Mlor of the Cauldron'); // as OCR reads the ornate capitals
assert.equal(Charms.identify('Test Item Without Match'), null);
const cut = Charms.splitSet([{ text: '+4 to Pyromancy Skills' }, { text: "Habacalva's Cauldron" }, { text: 'Fer of the Cauldron' }, { text: "Habacalva's Cauldron (4/5)" }, { text: '(2) Set:' }]);
assert.deepEqual([cut.rows.length, cut.set, cut.count], [1, set, 4]);
const charm = (en, extra) => ({ name: en, lang: 'en', rarity: 'rare', type: 'charm', charm: true, set, setCount: null, ref: { kind: 'charm', en, fr: en }, stats: [{ ...R.parseStat('+4 to Pyromancy Skills', 'en'), kind: 'affix' }], ...extra });
const two = { charm1: charm('Mlor of the Cauldron'), charm2: charm('Fer of the Cauldron') };
assert.deepEqual(Charms.activeSets(two)[0].tiers.map((t) => t[2]), [true, false, false]);
assert.deepEqual(Charms.activeSets(two, { [set]: 1 })[0].tiers.map((t) => t[2]), [true, true, false]);
assert.deepEqual(Charms.activeSets({ charm1: charm('Mlor of the Cauldron', { setCount: 4 }) })[0].count, 4); // the game's own count
assert.ok(B.charmStats(two).rows.some((r) => r.v === 8));

// ---- everything together ----
const item = (stats, more) => ({ name: 'x', lang: 'en', rarity: 'legendary', type: 'ring', slotKind: 'ring', ref: null, stats: stats.map((t) => ({ ...R.parseStat(t, 'en'), kind: 'affix' })), ...more });
const tree = C.tree;
const skill = tree.nodes.findIndex((n) => n.t === 'skill');
const char = {
  cls: 'sorcerer', stats: {}, gear: { ring1: item(['+9.5% Critical Strike Chance', 'x20% Critical Strike Damage Multiplier']), ring2: item(['x10% Critical Strike Damage Multiplier', '+100 Intelligence']) },
  skills: { for: B.sigOf(tree), picks: { [skill]: 5 }, seen: [] }, charms: two,
};
const g = B.globalStats(char);
const v = (k) => g.rows.find((r) => r.key === k).v;
assert.equal(v('+#% Critical Strike Chance'), 14.5); // 5% that every character has
assert.equal(v('x#% Critical Strike Damage Multiplier'), 30); // multipliers of one kind add up on items
assert.deepEqual([g.src.gear, g.src.skills, g.src.charms, g.src.paragon], [2, 5, 2, 0]);
assert.equal(B.globalStats({ ...char, skills: { ...char.skills, for: 's1-1' } }).src.skills, 0); // another season's tree
for (const r of g.rows) assert.ok(r.text[1], r.key);

// ---- what each text gives, and to whom ----
const says = (t, own) => B.numbersIn(t, own).map((e) => [e.key, e.v, e.own ? 'skill' : e.always ? 'always' : 'when']);
assert.deepEqual(says('Deal x60% increased damage to Vulnerable enemies.'), [['x#% Vulnerable Damage Multiplier', 60, 'when']]);
assert.deepEqual(says('Your Core Skills deal x60% increased damage.'), [['x#% Core Damage', 60, 'always']]);
assert.deepEqual(says('You deal x15% increased damage for 4 seconds after casting a Defensive Skill.'), [['x#% All Damage Multiplier', 15, 'when']]);
assert.deepEqual(says('Fireball travels 200% faster and deals x75% increased damage.', 'Fireball'), [['x#% All Damage Multiplier', 75, 'skill']]);
assert.deepEqual(says('Teleport grants Unstoppable and increases your Movement Speed by +10% for 4 seconds.', 'Teleport'), [['+#% Movement Speed', 10, 'when']]);

// ---- everything weighed together ----
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.011, `${a} is not ${b}`);
near(g.total.factors.main, 1 + (100 * 1.625) / 1000);
near(g.total.factors.crit, 1 + 0.145 * (1.5 * 1.3 - 1));
near(g.total.damage, g.total.factors.main * g.total.factors.add * g.total.factors.mult * g.total.factors.crit * 1.2);
near(B.globalStats(char, { off: ['Vulnerable'] }).total.factors.vulnerable, 1);
const boardOf = (level) => [null, { id: def.id, rot: 0, on: Object.keys(def.cells).map(Number), glyph: { id: glyph.id, level }, glyphOk: true }];
const withGlyph = (level) => B.globalStats({ ...char, paragon: boardOf(level) });
assert.ok(withGlyph(80).total.damage > withGlyph(20).total.damage, 'a higher glyph level weighs more');
assert.ok(withGlyph(80).weights.find((w) => w.src === 'paragon').damage > 1);

// ---- below the highest level, only the gear and the skills count ----
{
  const all = { ...char, paragon: boardOf(50), mercs: { hired: null, second: { id: 'berserkercrone', skill: 'Bloodthirst' } }, season: { for: B.sigOf(Db.SEASON.tree), picks: { [Db.SEASON.tree.nodes.findIndex((n) => n.t === 'pass')]: 1 }, seen: [] } };
  const on = (c) => Object.entries(B.globalStats(c).src).filter(([, n]) => n).map(([k]) => k);
  assert.deepEqual(on(all), ['gear', 'skills', 'paragon', 'charms', 'merc', 'season']);
  assert.deepEqual(on({ ...all, level: 70 }), on(all));
  assert.deepEqual(on({ ...all, level: 69 }), ['gear', 'skills']);
  near(B.globalStats({ ...all, level: 69 }).total.damage, B.globalStats({ cls: char.cls, stats: {}, gear: char.gear, skills: char.skills }).total.damage);
  assert.deepEqual([{}, { level: 0 }, { level: 99 }, { level: 12 }].map(B.levelOf), [70, 70, 70, 12]);
}

// ---- one attack simulated ----
{
  const spear = tree.nodes.findIndex((n) => B.both(n.n)[0] === 'Lightning Spear'), meteor = tree.nodes.findIndex((n) => B.both(n.n)[0] === 'Meteor');
  const with_ = (i, rank) => ({ ...char, skills: { for: B.sigOf(tree), picks: { [i]: rank }, seen: [] } });
  // the guide's example: 120% at rank 1, 240% at rank 10, 372% at rank 20
  assert.deepEqual([1, 10, 20].map((r) => B.skillHit(with_(spear, r), 'Lightning Spear').hit), [120, 240, 372]);
  const one = { ...with_(spear, 1), stats: { weaponDamage: 1000, intelligence: 0, strength: 0, willpower: 0, dexterity: 0 }, charms: {} };
  const s = B.globalStats(one, { skill: 'Lightning Spear' }).sim;
  const state = (c, v) => s.states.find((x) => x.crit === c && x.vul === v);
  near(state(false, false).avg, 1200);
  near(state(false, true).avg, 1440);
  near(state(true, false).avg, 1200 * 1.5 * 1.3);
  near(s.steps.low.total, 960);
  near(s.steps.high.total, 1200 * 1.2 * 1.95 * 1.2);
  near(s.steps.avg.total, 1440 * (1 + 0.145 * 0.95));
  assert.equal(s.dot, null);
  // the range written on the weapon
  const armed = { ...one, gear: { ...one.gear, weapon: { lang: 'en', type: 'wand', stats: [{ kind: 'base', key: null, v: [], text: '[1,000 - 3,000] Damage per Hit' }] } } };
  assert.deepEqual(B.weaponSpread(armed), { low: 0.5, high: 1.5, read: true });
  near(B.globalStats(armed, { skill: 'Lightning Spear' }).sim.steps.low.total, 600);
  // bonuses to damage over time: not on the hit, and no critical strike over time
  const burn = B.globalStats({ ...one, ...{ skills: with_(meteor, 1).skills }, gear: { ring1: item(['x50% Damage Over Time Multiplier', '+20% Critical Strike Chance']) } }, { skill: 'Meteor', off: ['Vulnerable'] }).sim;
  near(burn.states[0].avg, 2400);
  near(burn.dot.avg, 600 * 1.5);
  near(burn.dot.high, 600 * 1.2 * 1.5 * 1.2);
  near(burn.all.avg, burn.steps.avg.total + burn.dot.avg);
  assert.ok(Number.isFinite(B.globalStats(one, { skill: '', hit: 0, dot: 50 }).sim.vulnerable.gain));
  near(burn.dot.boost, 1.5);
  // conditions: left out of the lowest hit, always in the highest
  const cond = { ...one, mercs: { hired: 'berserkercrone', berserkercrone: { for: B.sigOf(Db.MERCS.berserkercrone.tree), picks: { [Db.MERCS.berserkercrone.tree.nodes.findIndex((n) => B.both(n.n)[0] === 'Rampage')]: 1 }, seen: [] } } };
  const [a, b] = [false, true].map((sure) => B.globalStats(cond, { skill: 'Lightning Spear', sure }).sim);
  near(a.steps.low.total, 960);
  near(a.steps.avg.total / b.steps.avg.total, 1.15);
  near(a.steps.high.total, b.steps.high.total);
  // without a character page: in % of the weapon's damage; the player's own figure for the skill
  const bare = B.globalStats({ ...one, stats: {}, gear: {} }, { skill: 'Lightning Spear', hit: 50 }).sim;
  assert.deepEqual([bare.unit, Math.round(bare.states[0].avg)], ['percent', 50]);
}
assert.equal(withGlyph(80).weights.find((w) => w.src === 'season').damage, 1);
assert.equal(B.attributes({ ...char, stats: { strength: 1, intelligence: 2000, willpower: 3, dexterity: 4 } }).intelligence, 2000); // the page counts everything
for (const k of ['x#% Pyromancy Damage', 'x#% Core Damage']) assert.notEqual(B.wording(k)[1], k);

// ---- comparison ----
assert.ok(B.wants('Main Stat', '# Intelligence', 'sorcerer'));
assert.ok(!B.wants('Main Stat', '# Strength', 'sorcerer'));
assert.ok(B.wants('Ranks to Pyromancy Skills', '+# to Pyromancy Skills', 'sorcerer'));
assert.ok(!B.wants('Critical Strike Damage', 'x#% Critical Strike Damage Multiplier', 'sorcerer'));
const ideal = { cls: 'sorcerer', gear: { ring1: item(['+9% Critical Strike Chance', '+100 Intelligence'], { ref: { kind: 'aspect', en: 'of Fathomless Dark', fr: '' } }) } };
const guide = { gear: [['ring', 'Aspect of Fathomless Dark', [['Critical Strike Chance', 0, 0], ['Intelligence', 0, 0]]]], skills: ['Teleport'] };
assert.equal(B.compare(ideal, guide).score, 100); // skills weren't captured: left out
assert.equal(B.compare({ ...ideal, gear: { ring1: item(['+100 Intelligence']) } }, guide).score, Math.round((0.5 * 60) / 80 * 100));
assert.deepEqual([100, 80, 60, 45, 10].map(B.rank), ['S', 'A', 'B', 'C', 'D']);
// every stat the guides ask for can be met by a stat of the game
const Items = require('../src/itemdb.js');
const keys = Items.AFFIXES.map((a) => a[0]);
const lost = new Set();
for (const b of Tiers.BUILDS) for (const [, , stats] of b.gear || []) for (const [n] of stats || []) if (!keys.some((k) => B.wants(n, k, b.cls))) lost.add(n);
assert.deepEqual([...lost], []);
for (const b of Tiers.BUILDS) for (const p of B.compare({ cls: b.cls, gear: {} }, b).pieces) assert.ok(R.slotsFor(b.cls).includes(p.place) || p.slot === 'charm', `${b.id} ${p.slot}`);

// ---- what is saved ----
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'd4c-'));
const S = Store.open(root);
const id = S.save({ name: 'Test', cls: 'sorcerer' }).id;
assert.deepEqual(S.savePart(id, 'skills', { for: 'x', picks: { 3: 2, bad: 1, 4: 0 }, seen: [1, 1, 'a'] }).skills, { for: 'x', picks: { 3: 2 }, seen: [1] });
assert.deepEqual(S.savePart(id, 'paragon', [null, { id: def.id, rot: 2, on: [1, 2], glyph: { id: glyph.id, level: 80 }, glyphOk: true }]).paragon[1].glyph, { id: glyph.id, level: 80 });
const twin = S.savePart(id, 'paragon', [{ id: 'a', on: [], glyph: { id: 'g', level: 3 } }, { id: 'a', on: [] }, { id: 'b', on: [], glyph: { id: 'g', level: 9 }, glyphOk: true }]).paragon;
assert.deepEqual([twin[1], twin[2].glyph, twin[2].glyphOk], [null, null, false], 'a board and a glyph are used once');
assert.deepEqual(S.swapBoards(id, 0, 3).paragon.map((b) => b && b.id), [null, null, 'b', 'a', null]);
assert.deepEqual(S.savePart(id, 'paragonTree', { pos: [[0, 0], [0, -1], [99, 0], 'x'] }).paragonTree, { pos: [[0, 0], [0, -1], null, null, null] });
assert.deepEqual(S.savePart(id, 'skillTree', { for: 'x', picks: { 3: 2 }, seen: [3] }).skillTree.picks, { 3: 2 });
assert.equal(S.swapBoards(id, 0, 3).paragonTree, undefined); // joined again when asked
// another class: what belongs to the first one waits for it, pictures included
{
  const px = 'data:image/jpeg;base64,/9j/2Q==', first = S.get(id).cls, second = first === 'druid' ? 'paladin' : 'druid';
  S.savePart(id, 'skills', { for: 'x', picks: { 3: 2 }, seen: [3] }, { key: 'skills', image: px, seen: [3], map: null });
  const before = S.get(id), away = S.save({ id, cls: second });
  assert.deepEqual([away.cls, away.skills, away.paragon, (away.shots || {}).skills], [second, undefined, undefined, undefined]);
  S.savePart(id, 'skills', { for: 'y', picks: { 5: 1 }, seen: [5] }, { key: 'skills', image: px, seen: [5], map: null });
  const back = S.save({ id, cls: first });
  assert.deepEqual([back.skills, back.paragon, back.shots], [before.skills, before.paragon, before.shots]);
  assert.ok(S.pictures(id).shots.skills.every(Boolean));
  assert.deepEqual(S.save({ id, cls: second }).skills.picks, { 5: 1 });
  S.save({ id, cls: first });
  S.savePart(id, 'skills', null, { key: 'skills', clear: true });
}
// the talisman as captured follows new captures, and the whole talisman can be put back
{
  const had = S.get(id).charms;
  const one = { ...charm('Mlor of the Cauldron') }, other = charm('Fer of the Cauldron');
  S.savePart(id, 'charms', { charm1: one, bad: one });
  assert.deepEqual(Object.keys(S.savePart(id, 'talismanSim', { charms: { charm1: one } }).charms), ['charm1']);
  assert.equal(S.setItem(id, 'charm2', other, undefined, 'charm').talismanSim.charms.charm2.ref.en, 'Fer of the Cauldron');
  S.savePart(id, 'talismanSim', null);
  S.savePart(id, 'charms', had || null);
}
const kept = S.setItem(id, 'charm1', two.charm1, null, 'charm').charms.charm1;
assert.deepEqual([kept.charm, kept.set, kept.ref.kind], [true, set, 'charm']);
assert.throws(() => S.savePart(id, 'gear', {}));
assert.throws(() => S.savePart(id, '__proto__', {}));
// every screenshot is kept until another one shows all it shows
const pic = `data:image/jpeg;base64,${Buffer.from([255, 216, 255, 217]).toString('base64')}`;
const shoot = (key, seen, more) => (S.savePart(id, 'skills', { for: 'x', picks: {}, seen }, { key, image: pic, seen, map: { x: 1, y: 2, kx: 3, ky: 4, k: 1 }, ...more }).shots[key] || []).map((s) => s.seen);
assert.deepEqual(shoot('skills', [1, 2]), [[1, 2]]);
assert.deepEqual(shoot('skills', [2, 3]), [[1, 2], [2, 3]]);
assert.equal(S.pictures(id).shots.skills.length, 2);
assert.deepEqual(shoot('skills', [1, 2, 4]), [[2, 3], [1, 2, 4]]);
assert.deepEqual(shoot('skills', [9], { fresh: true }), [[9]]);
assert.deepEqual([55, 0, 71, 'x'].map((level) => S.save({ id, level }).level), [55, 55, 55, 55]);
shoot('board-0', []);
assert.equal(shoot('board-0', []).length, 1);
shoot('../x', [1]);
assert.deepEqual(fs.readdirSync(path.join(root, id)).filter((f) => f.startsWith('shot-')).map((f) => f.replace(/\d+\.jpg$/, '')).sort(), ['shot-board-0-', 'shot-skills-']);
assert.equal(S.save({ id, cls: 'rogue' }).skills, undefined); // the tree belonged to the class
assert.deepEqual(S.get(id).shots || {}, {});
fs.rmSync(root, { recursive: true, force: true });

// the character page's Weapon Damage is per second: one hit is that divided by the weapon's speed
{
  const axe = (text) => ({ weapon: { stats: [{ kind: 'base', text, v: [], key: null }] } });
  const at = (o) => Math.round(B.weaponHit({ stats: { weaponDamage: 4145 }, ...o }).hit);
  assert.equal(at({ gear: axe('1.20 Attacks per Second (Very Fast)') }), 3454);
  assert.equal(at({ gear: axe('1,20 attaques par seconde (très rapide)') }), 3454);
  assert.equal(at({ gear: axe('1.00 Attacks per Second'), sheet: { rows: { 'Weapon Speed': { v: 1.2 } } } }), 3454, 'the stats panel comes first');
  assert.equal(at({ gear: {} }), 4145);
  assert.equal(B.weaponHit({ gear: axe('1.20 Attacks per Second') }).hit, 0);
}

console.log('build stats tests passed');
