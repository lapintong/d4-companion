const assert = require('node:assert/strict');
const LF = require('../src/lootfilter.js');
const D = require('../src/lootfilter-data.js');
const T = require('../src/tierlist.js');
const U = require('../src/uniques.js');
const I = require('../src/i18n.js');

// round trip: encode(decode(code)) gives back the exact code, for the guide authors' own filters
let guides = 0;
for (const [id, b] of Object.entries(D.BUILDS)) {
  if (!b.guide) continue;
  guides++;
  const f = LF.decode(b.guide);
  assert.ok(f.rules.length > 0 && f.rules.length <= LF.MAX_RULES, `${id}: guide filter rules`);
  assert.equal(LF.encode(f), b.guide, `${id}: guide filter round trip`);
}
assert.ok(guides >= 1, 'at least one guide filter');

// affix table: unique ids, English and French names, known slots
const SLOTS = new Set(['helm', 'chest', 'gloves', 'pants', 'boots', 'amulet', 'ring', 'weapon', 'offhand']);
const seen = new Set();
for (const [id, en, fr, slots, classes] of D.AFFIXES) {
  assert.ok(Number.isInteger(id) && !seen.has(id), `affix ${id}: unique id`);
  seen.add(id);
  assert.ok(en && fr, `affix ${id}: EN and FR names`);
  for (const s of slots.split(',').filter(Boolean)) assert.ok(SLOTS.has(s), `affix ${id}: slot ${s}`);
  for (const c of classes.split(',').filter(Boolean)) assert.ok(U.CLASSES.includes(c), `affix ${id}: class ${c}`);
}

// rule names fit the game's limit in both languages, whatever the slot or number
const L = (lang) => (key, vars) => I.t(lang, key, vars);
const slotKeys = Object.keys(I.STRINGS.en).filter((k) => k.startsWith('lf.slot.'));
for (const lang of ['en', 'fr']) {
  for (const k of Object.keys(I.STRINGS.en).filter((x) => x.startsWith('lf.rule.'))) {
    for (const sk of slotKeys) {
      const s = I.t(lang, k, { n: 999, slot: I.t(lang, sk) });
      assert.ok(Buffer.byteLength(s) <= LF.MAX_NAME, `${lang} ${k} with ${sk}: "${s}" too long`);
    }
  }
}

// every S-tier build has filter data, every variant makes a valid filter that survives a round trip
const tier = new Map(T.BUILDS.map((b) => [b.id, b]));
const NO_DATA = new Set(['Seal of the Golden Epiphany']); // unique id not known yet
for (const [id, b] of Object.entries(D.BUILDS)) {
  const tb = tier.get(id);
  assert.ok(tb, `${id}: build of the tier list`);
  assert.ok(b.variants.length >= 1, `${id}: variants`);
  assert.ok(b.def >= 0 && b.def < b.variants.length, `${id}: main variant`);
  b.variants.forEach((v, i) => {
    for (const u of v.uniques) assert.ok(D.UNIQUES[u] || NO_DATA.has(u), `${id}: unique id for ${u}`);
    for (const [slot, ids, ga] of v.slots) {
      assert.ok(LF.slotTypes(slot, tb.cls).length > 0, `${id}: item types for ${slot}`);
      for (const a of ids) assert.ok(LF.AFFIX.has(a), `${id}: affix ${a}`);
      for (const a of ga) assert.ok(ids.includes(a), `${id}: greater affix ${a} is one of the slot's stats`);
    }
    for (const lang of ['en', 'fr']) {
      for (const strict of [false, true]) {
        const f = LF.forBuild(v, { name: `${tb.name[lang]}`.slice(0, 30), cls: tb.cls, strict, ancestral: strict, codex: true, ga: 3 }, L(lang));
        assert.ok(f.rules.length <= LF.MAX_RULES, `${id} #${i}: at most 25 rules`);
        assert.ok(Buffer.byteLength(f.name) <= LF.MAX_NAME, `${id} #${i}: filter name length`);
        for (const r of f.rules) assert.ok(Buffer.byteLength(r.name) <= LF.MAX_NAME && r.name.length, `${id} #${i}: rule name "${r.name}"`);
        const back = LF.decode(LF.encode(f));
        assert.equal(LF.encode(back), LF.encode(f), `${id} #${i}: round trip`);
        assert.equal(back.rules.length, f.rules.length);
      }
    }
  });
}
for (const b of T.BUILDS) assert.ok(D.BUILDS[b.id], `${b.id}: loot filter data`);

// general generator: options map to rules, stats lines keep their affixes
const g = LF.generic({ name: 'Test', cls: 'sorcerer', uniques: true, codex: true, ga: 2, seals: true, charms: true, hide: 'magic', ancestralOnly: true, minPower: 800, hideRest: false,
  stats: [{ slot: 'ring', ids: [1829560, 1829556], min: 2 }, { slot: 'helm', ids: [] }] }, L('fr'));
const names = g.rules.map((r) => r.name);
assert.deepEqual(names, ['Uniques et mythiques', 'Amélioration Codex', 'Stats 1 : Bagues', '2+ affixes sup.', 'Sceaux légendaires', "Charmes d'ensemble", 'Garder les uniques', 'Masquer rareté basse', 'Masquer sous 800 puiss.', 'Masquer non ancestral']);
const back = LF.decode(LF.encode(g));
const stat = back.rules[2].conditions.find((c) => c.type === 'affixes');
assert.deepEqual(stat.ids, [1829560, 1829556]);
assert.equal(stat.value, 2);
assert.equal(LF.generic({ name: 'x' }, L('en')).rules.length, 1, 'only "keep uniques" with no option');
for (const cls of U.CLASSES) assert.ok(LF.affixesFor(cls, 'ring').length > 5, `${cls}: ring affixes`);

console.log(`lootfilter: ${Object.keys(D.BUILDS).length} builds, ${guides} guide filters, ${D.AFFIXES.length} affixes OK`);
