const assert = require('node:assert/strict');
const T = require('../src/tierlist.js');
const U = require('../src/uniques.js');
const I = require('../src/i18n.js');

// Uniques not yet in Wowhead's French database: shown with their English name until it lists them.
const NO_FR_YET = new Set(["Arioc's Needle"]);
const uniques = new Set(U.ITEMS.map((it) => it.en.replace(/’/g, "'")));
const hosts = { mobalytics: 'https://mobalytics.gg/', d4builds: 'https://d4builds.gg/', icyveins: 'https://www.icy-veins.com/' };

assert.equal(T.SOURCES.maxroll.readable, false, 'Maxroll is link-only');
const ids = new Set();
for (const b of T.BUILDS) {
  assert.ok(!ids.has(b.id), `duplicate id ${b.id}`);
  ids.add(b.id);
  assert.ok(T.SOURCES[b.src] && T.SOURCES[b.src].readable, `${b.id}: readable source`);
  assert.ok(b.url.startsWith(hosts[b.src]), `${b.id}: guide on its own site`);
  assert.ok(U.CLASSES.includes(b.cls), `${b.id}: class`);
  assert.ok(b.name.en && b.name.fr, `${b.id}: EN and FR names`);
  assert.match(b.updated, /^\d{4}-\d{2}-\d{2}$/);
  if (b.video) assert.match(b.video, /^[\w-]{11}$/, `${b.id}: YouTube id`);
  assert.match(T.videoUrl(b), /^https:\/\/www\.youtube\.com\//);
  assert.ok(b.skills.length <= 6, `${b.id}: at most 6 skills`);
  for (const [slot, item] of b.gear) {
    assert.ok(T.SLOTS[slot], `${b.id}: slot ${slot}`);
    assert.ok(T.SLOTS[slot] in I.STRINGS.en, `${b.id}: slot label ${slot}`);
    assert.ok(uniques.has(item) || T.GEAR_FR[item] || NO_FR_YET.has(item), `${b.id}: French name for ${item}`);
  }
  for (const s of b.skills) assert.ok(T.SKILL_FR[s], `${b.id}: French name for skill ${s}`);
}
for (const src of ['mobalytics', 'd4builds', 'icyveins']) assert.ok(T.BUILDS.some((b) => b.src === src), `builds from ${src}`);
assert.match(T.videoUrl({ video: null, name: { en: 'Whirlwind Barbarian' } }), /results\?search_query=diablo%204%20season%2016%20Whirlwind%20Barbarian%20build$/);

console.log('tier list tests passed');
