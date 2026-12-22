const assert = require('node:assert/strict');
const R = require('../src/itemread.js');

const find = (it, key) => it.stats.filter((s) => s.key && s.key.replace(/^\W+/, '') === key);

// English legendary with an imprinted aspect, wrapped lines and a gem
const wand = R.parseTooltip([
  'EQUIPPED', "BLIGHTED WIZARD'S", 'TOUCH', 'Ancestral Legendary Wand', '925 Item Power',
  '1,838 Damage Per Second', '[1,226 - 1,838] Damage per Hit', '1.20 Attacks per Second (Very Fast)',
  '+93 Intelligence +[87 - 104]', '+1,441 Maximum Life', '+49.5% Critical Strike Damage [46.0 -', '57.5]%',
  'Requires Level 60', 'Account Bound',
].map((text) => ({ text, icon: { big: true } })));
assert.equal(wand.name, "Blighted Wizard's Touch");
assert.equal(wand.type, 'wand');
assert.equal(wand.rarity, 'legendary');
assert.equal(wand.ancestral, true);
assert.equal(wand.itemPower, 925);
assert.deepEqual(find(wand, '# Intelligence').concat(find(wand, 'Intelligence'))[0].v, [93]);
assert.deepEqual(find(wand, 'Critical Strike Damage')[0].v, [49.5]); // the range on the next line isn't a value
assert.ok(R.fits(wand.slotKind, 'weapon'));

// French tooltip: same official keys, so it can be shown and exported in either language
const fr = R.parseTooltip([
  'ÉQUIPÉ', 'TOUCHER DE SORCIER', 'DE CANALISATION', 'Baguette ancestrale', 'légendaire', "925 de puissance d'objet",
  '1 838 dégâts par seconde', '[1 226 - 1 838] dégâts par coup', '1,20 attaque par seconde (très rapide)',
  "+93 d'intelligence +[87 - 104]", '+1 441 au maximum de vie', '+10,0% de vitesse d\'attaque [8,0 - 10,0]%',
  'Imprégnation : Lorsque vous canalisez une compétence, tous les dégâts sont augmentés de 138%[x] [100 - 140]%.',
  'Niveau 90 requis', 'Lié au compte',
]);
assert.equal(fr.lang, 'fr');
assert.equal(fr.type, 'wand');
assert.equal(fr.rarity, 'legendary');
assert.equal(fr.itemPower, 925);
assert.equal(fr.ref.kind, 'aspect');
assert.equal(fr.ref.en, 'of Channeling');
const life = fr.stats.find((s) => s.v[0] === 1441);
assert.match(R.statText(life, 'en'), /1,441 Maximum Life/);
assert.match(R.statText(life, 'fr'), /au maximum de vie/);

// what remains of a misread "[x]" isn't shown in the power
const tunic = R.parseTooltip(['ADVENTURER\'S TUNIC', 'Ancestral Legendary Chest Armor', '871 Item Power', '1,524 Armor', '+55.5 Lightning Resistance [28.5 - 60.0]',
  'You gain 1.0%] +] increased Armor for 4 seconds when you deal any form of damage, stacking up to 60.0% .', 'Requires Level 60'].map((text) => ({ text, icon: { big: true } })));
assert.ok(!/[\[\]]/.test(tunic.power.text), tunic.power.text);

// totals add the same stat across pieces, and keep where it came from
const tot = R.totals({ weapon: wand, gloves: fr });
const sum = tot.find((r) => r.key && r.key.endsWith('Intelligence'));
assert.equal(sum.v[0], 186);
assert.equal(sum.parts.length, 2);

// second capture of a scrolled tooltip only adds the missing lines
const more = R.mergeItems(wand, { ...wand, stats: [...wand.stats, R.parseStat('+25.0% Critical Strike Chance', 'en')] });
assert.equal(more.stats.length, wand.stats.length + 1);

// a gem that multiplies two elements isn't taken for the single-element stat
const ruby = R.parseStat('x28% Fire and Holy Damage Multiplier', 'en');
assert.equal(ruby.key, 'x#% Fire and Holy Damage Multiplier');
assert.deepEqual(ruby.v, [28]);
assert.equal(R.parseStat('x28% Fire Damage Multiplier', 'en').key, 'x#% Fire Damage Multiplier');

// bottom of a scrolled tooltip: no header, and it completes a line and a power that were cut
const cutItem = { ...wand, truncated: true, stats: [...wand.stats, { ...R.parseStat('x28% Fire and Holy', 'en'), kind: 'gem' }] };
const bottom = R.parseTooltip([
  { text: 'half a line', icon: null }, { text: 'Imprinted: Ice Spikes and Meteorites', icon: { warm: true } }, { text: 'deal 100%[x] [80 - 100]% increased damage and have 50%[+] increased size.', icon: null },
  { text: 'x28% Fire and Holy Damage', icon: { gem: true } }, { text: 'Multiplier', icon: null }, { text: 'words in any language', icon: null, aside: true },
], { known: wand });
assert.equal(bottom.ref.en, 'Blasting');
assert.equal(bottom.stats.length, 1);
const joined = R.mergeItems(cutItem, bottom);
assert.equal(joined.truncated, false);
assert.equal(joined.ref.en, 'Blasting');
assert.equal(joined.stats.length, cutItem.stats.length);
assert.equal(joined.stats[joined.stats.length - 1].key, 'x#% Fire and Holy Damage Multiplier');

// every class has a full set of pieces
for (const c of ['barbarian', 'druid', 'necromancer', 'rogue', 'sorcerer', 'spiritborn', 'paladin', 'warlock']) assert.ok(R.slotsFor(c).length >= 9, c);
assert.equal(R.parseTooltip([]), null);

console.log('itemread tests passed');
