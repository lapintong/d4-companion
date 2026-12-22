// Mercenaries: node test/mercs.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Db = require('../src/treedb.js');
const B = require('../src/buildstats.js');
const M = require('../src/mercs.js');

const node = (id, name) => Db.MERCS[id].tree.nodes.findIndex((n) => B.both(n.n)[0] === name);
const val = (rows, key) => { const r = rows.find((x) => x.key.replace(/^\+/, '') === key.replace(/^\+/, '')); return r ? [r.v, r.up] : null; };

// ---- the table still says what the texts say ----
for (const [id, list] of Object.entries(M.GIVES)) for (const [name, gives] of Object.entries(list)) {
  const n = Db.MERCS[id].tree.nodes[node(id, name)];
  assert.ok(n, `${id}: ${name}`);
  for (const [key, v] of gives) {
    for (const t of B.both(n.d)) assert.ok(new RegExp(`(?<![\\d.,])${v}\\s?%`).test(t), `${name}: ${v}% isn't in "${t}"`);
    assert.notEqual(B.wording(key)[1], key, `${key} has no French`);
  }
}

// ---- the trees: one choice at each of the four steps, on one way ----
for (const [id, m] of Object.entries(Db.MERCS)) {
  const { step } = M.wayOf(m.tree);
  assert.deepEqual([1, 2, 3, 4].map((s) => step.filter((x) => x === s).length), [2, 4, 4, 8], id);
  assert.equal(M.skillsOf(id).length, 6);
}
{
  const id = 'bountyhunter', tree = Db.MERCS[id].tree;
  const names = (p) => Object.keys(p).map((i) => B.both(tree.nodes[i].n)[0]).sort();
  const take = (p, ...list) => list.reduce((x, n) => M.choose(tree, x, node(id, n), true), p);
  const full = take({}, 'Wire Trap', 'Ready At Hand', 'Cover Fire', 'Opening Fire');
  assert.deepEqual(names(full), ['Cover Fire', 'Opening Fire', 'Ready At Hand', 'Wire Trap']);
  assert.deepEqual(names(take({}, 'Opening Fire')), ['Cover Fire', 'Opening Fire', 'Wire Trap']); // the passive between them stays to be chosen
  assert.deepEqual(names(take(full, 'Piercing Arrows')), ['Cover Fire', 'Opening Fire', 'Piercing Arrows', 'Wire Trap']);
  assert.deepEqual(names(take(full, 'Trip Mines')), ['Ready At Hand', 'Trip Mines', 'Wire Trap']); // Opening Fire followed Cover Fire
  assert.deepEqual(names(take(full, 'Molotov')), ['Molotov']);
  assert.deepEqual(names(take(full, 'Snipe')), ['Molotov', 'Snipe']);
  assert.deepEqual(names(M.choose(tree, full, node(id, 'Cover Fire'), false)), ['Ready At Hand', 'Wire Trap']);
  assert.deepEqual(names(M.choose(tree, full, node(id, 'Ready At Hand'), false)), ['Cover Fire', 'Opening Fire', 'Wire Trap']);
  assert.deepEqual(M.choose(tree, full, node(id, 'Wire Trap'), false), {});
}

// ---- who is there ----
const tree = (id, ...names) => ({ for: B.sigOf(Db.MERCS[id].tree), picks: Object.fromEntries(names.map((n) => [node(id, n), 1])), seen: [] });
assert.equal(M.second({ hired: 'bountyhunter', second: { id: 'bountyhunter' } }), null);
assert.equal(M.second({ second: { id: 'nobody' } }), null);
assert.equal(M.second({ second: { id: 'constructor' } }), null);
assert.equal(M.second({ second: { id: 'cursedchild', skill: 'Provoke' } }).skill, null); // another mercenary's skill
{
  const both = { hired: 'bountyhunter', second: { id: 'berserkercrone', skill: 'Bloodthirst', when: 'cast', cast: 'Teleport' } };
  assert.deepEqual(M.hire(both, 'berserkercrone').second, { id: 'bountyhunter', skill: null, when: 'cast', cast: 'Teleport' });
  assert.equal(M.hire(both, 'cursedchild').second.skill, 'Bloodthirst');
  assert.equal(M.hire({ second: { id: 'cursedchild' } }, 'cursedchild').second, null);
}

// ---- Global Stats ----
const raheir = tree('shieldbearer', 'Ground Slam', "Raheir's Aegis", 'Bastion', 'Inspiration');
const varyana = tree('berserkercrone', 'Cleave', 'Hysteria', 'Bloodthirst', 'Bloodlust');
assert.deepEqual(val(B.mercStats({ shieldbearer: raheir }, 'shieldbearer').rows, '#% Resistance to All Elements'), [15, 15]);
assert.deepEqual(val(B.mercStats({ shieldbearer: raheir }, 'shieldbearer').rows, 'x#% All Damage Multiplier'), [0, 43.75]);
// hired: what the skill gives to Varyana herself (+30%, +200%) isn't the player's
const hired = B.mercsStats({ hired: 'berserkercrone', berserkercrone: varyana, shieldbearer: raheir });
assert.deepEqual(val(hired.rows, '+#% Attack Speed'), [0, 25]);
assert.equal(val(hired.rows, '+#% Movement Speed'), null);
assert.equal(val(hired.rows, '#% Resistance to All Elements'), null); // Raheir isn't there
// reinforcement: its one skill, none of its passives
const two = B.mercsStats({ hired: 'shieldbearer', shieldbearer: raheir, berserkercrone: varyana, second: { id: 'berserkercrone', skill: 'Bloodthirst', when: 'any' } });
assert.deepEqual(val(two.rows, '+#% Attack Speed'), [0, 10]);
assert.deepEqual(val(two.rows, '#% Resistance to All Elements'), [15, 15]);
assert.equal(two.points, 5);
assert.match(two.effects.at(-1).name[1], /Varyana, renfort/);
assert.ok(!/Weapon:|Arme :/.test(B.mercsStats({ second: { id: 'berserkercrone', skill: 'Cleave' } }).effects[0].text.join()));
const base = { cls: 'sorcerer', gear: {}, stats: { intelligence: 1000, strength: 0, willpower: 0, dexterity: 0 } };
assert.equal(B.globalStats({ ...base, mercs: { hired: null, second: { id: 'shieldbearer', skill: 'Provoke' } } }, {}).src.merc, 1);
assert.equal(B.globalStats({ ...base, mercs: { hired: null } }, {}).src.merc, 0);

// ---- the store ----
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mercs-'));
const S = require('../src/charstore.js').open(root);
const id = S.save({ name: 'x', cls: 'sorcerer' }).id;
const kept = S.savePart(id, 'mercs', { hired: 'shieldbearer', shieldbearer: raheir, second: { id: 'berserkercrone', skill: 'Ancient Harpoons', when: 'cast', cast: 'Ice Blades', more: 1 } }).mercs;
assert.deepEqual(kept.second, { id: 'berserkercrone', skill: 'Ancient Harpoons', when: 'cast', cast: 'Ice Blades' });
assert.deepEqual(kept.shieldbearer.picks, raheir.picks);
assert.equal(S.savePart(id, 'mercs', { hired: 'shieldbearer', second: { id: 'shieldbearer' } }).mercs.second, undefined);
assert.deepEqual(Object.keys(S.savePart(id, 'mercTrees', { shieldbearer: raheir, cursedchild: null }).mercTrees), ['shieldbearer']);
assert.deepEqual(S.savePart(id, 'mercTrees', {}).mercTrees, {});
fs.rmSync(root, { recursive: true, force: true });

console.log('mercenary tests passed');
