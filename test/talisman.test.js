// Talisman: what each set bonus is worth, pieces added by gear, and what seals change.
const assert = require('node:assert/strict');
const Db = require('../src/treedb.js');
const Charms = require('../src/charmread.js');
const SB = require('../src/setbonus.js');
const B = require('../src/buildstats.js');
const R = require('../src/itemread.js');

// ---- the table follows the texts of the sets ----
const byName = new Map(Db.SETS.map((s) => [B.both(s.n)[0], s]));
for (const [name, tiers] of Object.entries(SB.SETS)) {
  const set = byName.get(name);
  assert.ok(set, `unknown set: ${name}`);
  for (const [need, list] of Object.entries(tiers)) {
    const tier = set.tiers.find((t) => t[0] === Number(need));
    assert.ok(tier, `${name}: no bonus at ${need}`);
    const text = B.both(tier[1])[0].replace(/,/g, '');
    const has = (n) => new RegExp(`(^|[^\\d.])${String(n).replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(text);
    for (const [key, v, , times = 1, ...how] of list) {
      if (how.includes('about')) continue;
      assert.ok(has(Math.abs(v)), `${name} (${need}): ${v} isn't in its text any more (${key})`);
      const known = B.wording(key);
      assert.notEqual(known[0], known[1], `no French wording for ${key}`);
    }
  }
}
for (const s of Db.SETS) assert.ok(SB.SETS[B.both(s.n)[0]] || B.both(s.n)[0] === 'Dark Pact', `set without numbers: ${B.both(s.n)[0]}`);

// ---- pieces ----
const TAL = Db.SETS.findIndex((s) => /^Tal Rasha/.test(B.both(s.n)[0]));
const tal = Db.SETS[TAL];
const st = (t, lang = 'en') => R.parseStat(t, lang);
const charm = (i, more) => { const [en, fr] = B.both(tal.charms[i]); return { charm: true, type: 'charm', lang: 'en', name: en, set: TAL, ref: { kind: 'charm', en, fr }, stats: [], ...more }; };
const seal = (en, stats = []) => ({ charm: true, type: 'seal', lang: 'en', name: en, set: null, ref: { kind: 'charm', en, fr: en }, stats: stats.map((t) => st(t)) });
const active = (...a) => { const s = Charms.activeSets(...a).find((x) => x.set === TAL); return s && [s.count, s.tiers.filter((t) => t[2]).map((t) => t[0])]; };
const four = { charm1: charm(0), charm2: charm(1), charm3: charm(2), charm4: charm(3) };
assert.deepEqual(active(four), [4, [2, 3]]);
assert.deepEqual(active({ charm1: charm(0), charm2: charm(0) }), [1, []]); // the same charm twice is one piece
const ring = { type: 'ring', lang: 'en', stats: [st("+1 Set count to Tal Rasha's Threefold Way")] };
assert.deepEqual(active(four, {}, { ring1: ring }), [5, [2, 3, 5]]);
assert.deepEqual(active({ charm1: charm(0) }, undefined, { ring1: ring, ring2: ring }), [3, [2, 3]]);
assert.deepEqual(active({ ...four, seal: seal('Seal of the Diamond Mind') }), [4, [2, 3, 5]]);
assert.deepEqual(active({ charm1: charm(0), seal: seal('Seal of the Diamond Mind') }), [1, []]); // never less than two
assert.deepEqual(active(four, { [TAL]: 0 }, { ring1: ring }), [4, [2, 3]]); // the player's own count wins
assert.equal(Charms.setLine("+1 Set count to Tal Rashas Threefo1d Way", 'en').set, TAL); // misread letters
assert.equal(Charms.setLine('+12.5% Damage to Elites', 'en'), null);
assert.equal(Charms.setLine('+2 to Mastery Skills', 'en'), null); // Mastery is also a kind of skill
for (const [i, s] of Db.SETS.entries()) for (const n of B.both(s.n)) assert.equal((Charms.setLine(`+1 Set count to ${n}`, 'en') || {}).set, i, n);

// ---- seals ----
assert.deepEqual(Charms.sealRules({ seal: seal('Rare Horadric Seal') }), { slots: 4, uniques: 1, less: 0 });
assert.deepEqual(Charms.sealRules({ seal: seal('Seal of the Golden Epiphany', ['Can equip 2 more Unique Charm']) }), { slots: 6, uniques: 3, less: 0 });
assert.equal(Charms.sealRules({}).slots, 6);

// ---- Global Stats ----
const val = (rows, key) => { const r = rows.find((x) => x.key.replace(/^\+/, '') === key.replace(/^\+/, '')); return r ? [r.v, r.up] : null; };
const TIR = Db.SETS.findIndex((s) => /^Tiraj/.test(B.both(s.n)[0]));
const tir = (n) => Object.fromEntries(Array.from({ length: n }, (_x, i) => { const [en, fr] = B.both(Db.SETS[TIR].charms[i]); return [`charm${i + 1}`, { charm: true, type: 'charm', lang: 'en', name: en, set: TIR, ref: { en, fr }, stats: [] }]; }));
assert.deepEqual(val(B.charmStats(tir(2)).rows, 'x#% Conjuration Damage'), [60, 60]);
assert.deepEqual(val(B.charmStats(tir(5)).rows, 'x#% Conjuration Damage'), [380, 380]); // x1.6 x3
assert.deepEqual(val(B.charmStats(tir(3)).rows, '#% Damage Reduction'), [0, 30]); // only after casting
const base = { cls: 'sorcerer', gear: {}, stats: { intelligence: 1000, strength: 0, willpower: 0, dexterity: 0 } };
const dmg = (c) => B.globalStats({ ...base, ...c }, {}).total.damage;
assert.ok(Math.abs(dmg({ charms: tir(5) }) / dmg({ charms: tir(4) }) - 3) < 0.01);
// a seal's line tied to a set, and the same line on Horadric gear, which waits for the first bonus
const line = "Tiraj's Uncanny Insight: +10% Core Skill Damage";
assert.ok(val(B.charmStats({ seal: seal('Legendary Horadric Seal', ["Tal Rasha's Threefold Way: +8.5% Fire Damage"]) }).rows, 'x#% Fire Damage Multiplier'));
const boots = { type: 'boots', lang: 'en', stats: [st(line)] };
const mv = { type: 'boots', lang: 'en', stats: [st("Tiraj's Uncanny Insight: +10% Maximum Life")] };
const life = (n) => val(B.globalStats({ ...base, gear: { boots: mv }, charms: tir(n) }, {}).rows, '#% Maximum Life');
assert.equal(life(1), null);
assert.deepEqual(life(2), [10, 10]);
// a later bonus takes the place of an earlier one
assert.deepEqual(SB.gives("Sescheron's Fury", [[2, '', true], [3, '', true], [5, '', true]]).filter((g) => /All Damage/.test(g.key)).map((g) => g.v), [500]);
console.log('talisman tests passed');
