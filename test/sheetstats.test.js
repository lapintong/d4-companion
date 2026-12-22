const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const S = require('../src/sheetstats.js');
const B = require('../src/buildstats.js');
const R = require('../src/itemread.js');
const Db = require('../src/treedb.js');
const Store = require('../src/charstore.js');
const I = require('../src/i18n.js');

// names: exact, slightly misread, in French; the PvP row isn't taken for another one
assert.equal(S.identify('Critical Strike Chance').en, 'Critical Strike Chance');
assert.equal(S.identify('Lightning Resistence').en, 'Lightning Resistance');
assert.equal(S.identify('Résistance à la foudre').en, 'Lightning Resistance');
assert.equal(S.identify('Damage Reduction'), null);
assert.equal(S.identify('Marks of Wisdom'), null);
for (const n of ['Damage with Cold', 'Damage with Core', 'Damage with Holy', 'Damage with Mastery', 'Damage with Weapon Mastery', 'Maximum Life', 'Maximum Mana']) assert.equal(S.identify(n).en, n);

// values as the panel writes them, with what text recognition loses
const v = (t, n) => S.value(t, n).v;
assert.equal(v('3,459.6%', 'Critical Strike Damage'), 3459.6);
assert.equal(v('3 459,6 %', 'Critical Strike Damage'), 3459.6);
assert.equal(v('629%', 'Attack Speed Bonus'), 62.9);
assert.equal(v('50.9', 'Critical Strike Chance'), 50.9);
assert.equal(v('1.20', 'Weapon Speed'), 1.2);
assert.equal(v('433,925', 'Toughness'), 433925);
assert.equal(v('0.0%', 'Barrier Bonus'), 0);
assert.equal(S.value('–', 'Armor'), null);

// parts of the panel that aren't stats are left out, unknown rows are kept as read
const one = S.parse([
  { label: 'Currency', value: '' }, { label: 'Red Dust', value: '33,044', sure: true }, { label: 'Core Stats', value: '' }, { label: 'Level', value: '70' }, { label: 'Strength', value: '136' },
  { label: 'Offensive', value: '' }, { label: 'Something New', value: '12.5%', sure: true }, { label: 'Blurred Row', value: '9', sure: false }, { label: 'PvP', value: '' }, { label: 'Damage Reduction', value: '92.0%', sure: true },
]);
assert.deepEqual(Object.keys(one.rows), ['Level', 'Strength', 'Something New']);
assert.deepEqual(one.seen, [0, 1]);
const two = S.merge({ rows: one.rows }, S.parse([{ label: 'Strength', value: '140' }]));
assert.equal(two.rows.Strength.v, 140);
assert.equal(two.rows.Level.v, 70);
assert.ok(S.parts(two).every((p) => !p.done) && S.parts(null).every((p) => !p.n));
for (const s of S.SECTIONS) for (const lang of ['en', 'fr']) assert.ok(I.STRINGS[lang][`ss.s.${s}`]);

// every row has a French name
const src = fs.readFileSync(path.join(__dirname, '../src/sheetstats.js'), 'utf8');
const more = src.slice(src.indexOf('const MORE = {'), src.indexOf('// rows that are a plain number')).match(/[A-Z][A-Za-z ]+(?=[;'])/g);
assert.ok(more.length > 150);
for (const n of more) { const f = S.label(n, 'fr'); assert.ok(f !== n && !/undefined|null|#|Damage/.test(f), `${n}: ${f}`); }

// the report: captured values replace the calculated ones, and what differs is flagged
const st = (t) => ({ ...R.parseStat(t, 'en'), kind: 'affix', range: null });
const tree = Db.CLASSES.sorcerer.tree, fireball = tree.nodes.findIndex((n) => n.t === 'skill' && n.n[0] === 'Fireball');
const char = { cls: 'sorcerer', stats: { intelligence: 1000, willpower: 300, dexterity: 300, strength: 100, weaponDamage: 1200 }, skills: { for: B.sigOf(tree), picks: { [fireball]: 1 }, seen: [] },
  gear: { ring1: { stats: [st('+10% Critical Strike Chance'), st('x25% Critical Strike Damage Multiplier'), st('+50% Fire Damage'), st('10% Cooldown Reduction')] }, helm: { stats: [st('20% Cooldown Reduction'), st('+12% Movement Speed')] } } };
const pct = (x, sec) => ({ v: x, pct: true, sec });
const calc = S.calculator(char, B.globalStats(char, {}));
assert.equal(Math.round(calc('Cooldown Reduction') * 10) / 10, 28, 'each reduction applies to what is left');
assert.equal(calc('Movement Speed'), 112);
assert.equal(calc('Critical Strike Chance'), 15);
assert.equal(Math.round(calc('Damage with Fire')), 50);
assert.equal(calc('Experience Bonus'), null);
const same = S.report(char, { rows: { 'Critical Strike Chance': pct(15, 'offense'), 'Damage with Fire': pct(50, 'offense'), 'Cooldown Reduction': pct(28, 'utility'), 'Experience Bonus': pct(5, 'utility') } }, {});
assert.equal(same.element, 'Fire');
assert.equal(same.flags, 0);
assert.ok(Math.abs(same.after.sim.all.avg / same.before.sim.all.avg - 1) < 1e-9, 'the same values change nothing');
const r = S.report(char, { rows: { 'Critical Strike Chance': pct(50, 'offense'), 'Critical Strike Damage': pct(300, 'offense'), 'Vulnerable Damage': pct(100, 'offense'), 'Damage with Fire': pct(200, 'offense'), 'Base Weapon Damage': { v: 1000, pct: false, sec: 'offense' }, Intelligence: { v: 2000, pct: false, sec: 'core' } } }, {});
// 1000 x 170% x (1 + 2000 x 0.1625%) x (1 + 200%) x (1 + 50% x 300%) x (1 + 100%)
assert.ok(Math.abs(r.after.sim.all.avg / (1000 * 1.7 * 4.25 * 3 * 2.5 * 2) - 1) < 1e-6, String(r.after.sim.all.avg));
assert.equal(r.flags, 5);
assert.equal(r.rows.find((x) => x.name === 'Critical Strike Chance').flag, 'more');
assert.deepEqual(r.before.sim, B.globalStats(char, {}).sim, 'the other results are left as they are');

// saved with the character: the level follows a picture that shows it, and nothing odd gets in
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd4-sheet-')), store = Store.open(dir);
const id = store.save({ name: 'x', cls: 'sorcerer', level: 40 }).id;
let c = store.savePart(id, 'sheet', { rows: { ...one.rows, __proto__: 1, 'Bad<b>': { v: 1, sec: 'core' }, Armor: { v: 'x', sec: 'resist' } } }, { key: 'stats', seen: [1] });
assert.equal(c.level, 40);
assert.deepEqual(Object.keys(c.sheet.rows), ['Level', 'Strength', 'Something New']);
c = store.savePart(id, 'sheet', c.sheet, { key: 'stats', seen: [0, 1] });
assert.equal(c.level, 70);
c = store.save({ id, cls: 'rogue' });
assert.equal(c.sheet, undefined, 'the stats belong to the class');
assert.ok(store.save({ id, cls: 'sorcerer' }).sheet);
fs.rmSync(dir, { recursive: true });

console.log('sheet stats tests passed');
