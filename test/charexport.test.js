const assert = require('node:assert/strict');
const E = require('../src/charexport.js');
const R = require('../src/itemread.js');

const glove = R.parseTooltip(['TEST GLOVES', 'Ancestral Legendary Gloves', '900 Item Power', '500 Armor', '+93 Intelligence +[87 - 104]', '+49.5% Critical Strike Damage [46.0 - 57.5]%', 'Requires Level 60']);
glove.at = 1;
const c = { id: 'cabc', name: 'Tester', cls: 'sorcerer', stats: { intelligence: 1093 }, gear: { gloves: glove } };

// D4 Companion (web) backup
const web = JSON.parse(E.d4cweb(c, { gloves: 'data:image/jpeg;base64,AA==' }, 'some-guide'));
assert.equal(web.app, 'd4companion');
assert.equal(web.activeId, web.characters[0].id);
assert.equal(web.characters[0].className, 'Sorcerer');
const g = web.characters[0].gear.gloves;
assert.equal(g.itemPower, 900);
assert.ok(g.affixes.some((a) => a.key === 'intelligence' && a.kind === 'affix'));
assert.ok(web.images[g.shot]);

// D4 Damage Calc: percentages are fractions, and the main stat is without gear
const calc = JSON.parse(E.dmgcalc(c));
assert.equal(calc.classId, 'Sorcerer');
assert.equal(calc.baseMainStat, 1000);
const a = calc.slots.find((s) => s.id === 'gloves').affixes;
assert.deepEqual(a.map((x) => [x.bucket, x.value]), [['MAINSTAT', 93], ['CRITADD', 0.495]]);

// gear sheet
const sheet = E.sheet(c, 'en');
assert.match(sheet, /\[Gloves\]/);
assert.match(sheet, /93 Intelligence/);

assert.ok(E.SITES.length >= 6);
for (const s of E.SITES) assert.match(s.url, /^https:\/\//);

console.log('charexport tests passed');
