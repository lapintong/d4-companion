const assert = require('node:assert/strict');
const U = require('../src/uniques.js');
const I = require('../src/i18n.js');

const langs = Object.keys(I.LANGS);
const has = (key) => langs.every((l) => typeof I.STRINGS[l][key] === 'string' && I.STRINGS[l][key].length > 0);

// Every class, boss, boss requirement and slot has text in every language.
for (const c of U.CLASSES) assert.ok(has(`uq.cls.${c}`), `class name ${c}`);
for (const [b, { kind }] of Object.entries(U.BOSSES)) {
  assert.ok(has(`uq.boss.${b}`), `boss name ${b}`);
  assert.ok(has(`uq.req.${kind}`), `boss requirement ${kind}`);
}

const seen = new Set();
for (const it of U.ITEMS) {
  assert.ok(it.en && it.fr, `names for ${it.en}`);
  assert.ok(Number.isInteger(it.id) && it.id > 0, `Wowhead id for ${it.en}`);
  assert.ok(!seen.has(it.en), `duplicate ${it.en}`);
  seen.add(it.en);
  assert.ok(it.cls === 'all' || U.CLASSES.includes(it.cls), `class of ${it.en}`);
  assert.ok(has(`uq.slot.${it.slot}`), `slot ${it.slot} of ${it.en}`);
  for (const b of it.bosses) assert.ok(b in U.BOSSES, `boss ${b} of ${it.en}`);
  assert.equal(new Set(it.bosses).size, it.bosses.length, `repeated boss on ${it.en}`);
}

// Every class has its own uniques, and every boss drops something.
for (const c of U.CLASSES) assert.ok(U.ITEMS.some((it) => it.cls === c), `uniques for ${c}`);
for (const b of Object.keys(U.BOSSES)) if (b !== 'belial') assert.ok(U.ITEMS.some((it) => it.bosses.includes(b)), `drops for ${b}`);

// Spot checks against the in-game names.
const find = (en) => U.ITEMS.find((it) => it.en === en);
assert.equal(find("Tyrael's Might").fr, 'Puissance de Tyraël');
assert.ok(find("Tyrael's Might").mythic);
assert.deepEqual(find('Scourge of Duriel').bosses, ['duriel']);
assert.equal(find("Hangman's Hand").fr, 'Main du pendu');
assert.equal(find('Scourge of Duriel').cls, 'warlock');

console.log(`uniques tests passed (${U.ITEMS.length} items)`);
