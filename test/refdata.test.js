// Saved copy of the website data (src/refdata.js): what is accepted, what it replaces, and how the shipped data comes back.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../src/refdata.js');
const TL = require('../src/tierlist.js');
const U = require('../src/uniques.js');
const L = require('../src/lootfilter-data.js');
const PN = require('../src/patchnotes.js');
const I = require('../src/i18n.js');

const m = { TL, L, PN, U };
const copy = (v) => JSON.parse(JSON.stringify(v));
const state = () => JSON.stringify([TL.BUILDS, TL.SEASON, TL.CHECKED, TL.GEAR_FR, L.BUILDS, L.UNIQUES, U.ITEMS, PN.PATCH, PN.SUMMARY, PN.CLASS_CHANGES, PN.CRAFTING]);
const shipped = state();
const lists = [TL.BUILDS, U.ITEMS, PN.CLASS_CHANGES];

// Nothing usable: the shipped data stays.
for (const bad of [null, 'x', [], {}, { v: 2 }, { v: 1, builds: 3, notes: [], uniques: 'x', fr: null, uniqueIds: 4 }]) {
  D.apply(D.clean(bad, m), m);
  assert.equal(state(), shipped, JSON.stringify(bad));
}

const site = 'd4builds';
const build = { ...copy(TL.BUILDS.find((b) => b.src === site)), id: 'd4builds-new-one', url: 'https://d4builds.gg/builds/new-one/' };
const items = copy(U.ITEMS);
items[0].bosses = ['duriel'];
const notes = { PATCH: { ...PN.PATCH, version: '9.0.0', date: '2030-01-01' }, SUMMARY: [{ en: 'a', fr: 'b' }], CLASS_CHANGES: [{ cls: 'druid', kind: 'change', patch: '9.0.0', en: 'a', fr: 'b' }], CRAFTING: [] };
const good = () => ({ v: 1, ranAt: 1, season: 30, builds: { [site]: { at: '2030-01-01', list: [build], loot: {} } }, fr: { GEAR_FR: { 'Brand New Thing': 'Toute nouvelle chose' } }, uniqueIds: { 'Brand New Thing': [5] }, notes: { at: '2030-01-01', data: copy(notes) }, uniques: { at: '2030-01-01', items: copy(items) } });

// A good copy replaces each part, inside the same objects; the other sites keep the shipped builds.
const others = TL.BUILDS.filter((b) => b.src !== site).length;
D.apply(D.clean(good(), m), m);
assert.deepEqual(lists, [TL.BUILDS, U.ITEMS, PN.CLASS_CHANGES]);
assert.equal(TL.BUILDS.length, others + 1);
assert.ok(TL.BUILDS.some((b) => b.id === build.id));
assert.equal(TL.SEASON, 30);
assert.equal(TL.GEAR_FR['Brand New Thing'], 'Toute nouvelle chose');
assert.equal(PN.PATCH.version, '9.0.0');
assert.ok(PN.AUTO);
assert.deepEqual(U.ITEMS[0].bosses, ['duriel']);

// And the shipped data comes back whole.
D.apply(null, m);
assert.equal(state(), shipped);
assert.ok(!PN.AUTO);

// Data older than the app's own is not used.
const old = good();
old.builds[site].at = old.uniques.at = '2020-01-01';
old.notes.data.PATCH.version = '1.0.0';
old.season = null; old.fr = {}; old.uniqueIds = {};
D.apply(D.clean(old, m), m);
assert.equal(state(), shipped);

// A damaged part is dropped, the others are kept.
const breaks = {
  'link to another site': (p) => { p.builds[site].list[0].url = 'https://evil.example/'; },
  'script link': (p) => { p.builds[site].list[0].url = 'javascript:alert(1)'; },
  'unknown class': (p) => { p.builds[site].list[0].cls = 'monk'; },
  'no French name': (p) => { p.builds[site].list[0].name.fr = ''; },
};
for (const [what, spoil] of Object.entries(breaks)) {
  const p = copy(good());
  spoil(p);
  const c = D.clean(p, m);
  assert.ok(!c.builds[site], what);
  assert.ok(c.notes && c.uniques, what);
}
const p = good();
p.notes.data.PATCH.url.en = 'https://evil.example/';
p.uniques.items[3].bosses = ['nobody'];
const c = D.clean(p, m);
assert.ok(!c.notes && !c.uniques && c.builds[site]);

// The saved copy never touches the player's files: main.js writes it to its own file only.
const main = fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8');
assert.match(main, /reference-data\.json/);
for (const f of ['../src/refdata.js', '../src/refparse.js', '../src/refsources.js', '../src/renderer/refresh.js']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, f), 'utf8'), /charstore|saveSettings|localStorage|\bapi\.char|D4CharStore/, f);

// Every credit of the thank-you section has a text in each language, and links use https.
const src = fs.readFileSync(path.join(__dirname, '../src/renderer/refresh.js'), 'utf8');
const rows = [...src.matchAll(/\['(\w+)', '([^']+)', (null|'([^']*)')\]/g)];
assert.ok(rows.length >= 20);
for (const [, id, name, , url] of rows) {
  for (const l of Object.keys(I.LANGS)) assert.ok(I.STRINGS[l][`thx.${id}`], `${l} thx.${id}`);
  if (url) assert.match(url, /^https:\/\//, name);
}
// collapsed by default
assert.match(fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8'), /<details class="[^"]*\bthanks\b[^"]*">/);

console.log('refdata tests passed');
