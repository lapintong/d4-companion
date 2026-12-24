const assert = require('node:assert/strict');
const T = require('../src/tierlist.js');
const U = require('../src/uniques.js');
const I = require('../src/i18n.js');

// Uniques not yet in Wowhead's French database: shown with their English name until it lists them.
const NO_FR_YET = new Set(["Arioc's Needle", 'Stone of Jordan']);
const uniques = new Set(U.ITEMS.map((it) => it.en.replace(/’/g, "'")));
const hosts = { mobalytics: 'https://mobalytics.gg/', d4builds: 'https://d4builds.gg/', icyveins: 'https://www.icy-veins.com/' };

assert.equal(T.SOURCES.maxroll.readable, false, 'Maxroll is link-only');
assert.equal(T.SOURCES.infinitybuilds.readable, false, 'Infinity Builds is link-only');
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
  const statOk = (s, where) => assert.ok(T.STAT_FR[s], `${b.id}: French name for stat ${s} (${where})`);
  for (const [slot, item, stats, tempers] of b.gear) {
    for (const st of stats || []) {
      assert.ok(Array.isArray(st) && st.length === 3, `${b.id}: stat entry shape`);
      const [name, rank, key] = st;
      statOk(name, item);
      assert.ok(Number.isInteger(rank) && rank >= 0 && rank <= 9, `${b.id}: rank of ${name}`);
      assert.ok(key === 0 || key === 1, `${b.id}: key flag of ${name}`);
    }
    for (const t of tempers || []) statOk(t, `${item} tempering`);
    assert.ok(T.SLOTS[slot], `${b.id}: slot ${slot}`);
    assert.ok(T.SLOTS[slot] in I.STRINGS.en, `${b.id}: slot label ${slot}`);
    assert.ok(uniques.has(item) || T.GEAR_FR[item] || NO_FR_YET.has(item), `${b.id}: French name for ${item}`);
  }
  for (const s of b.skills) assert.ok(T.SKILL_FR[s], `${b.id}: French name for skill ${s}`);
  const t = b.talisman;
  if (t) {
    const charmOk = (n) => assert.ok(T.CHARM_FR[n] || uniques.has(n) || NO_FR_YET.has(n), `${b.id}: French name for charm ${n}`);
    if (t.seal) { charmOk(t.seal[0]); t.seal[1].forEach((s) => statOk(s, 'seal')); }
    for (const [n, stats] of t.charms) { charmOk(n); stats.forEach((s) => statOk(s, n)); }
    for (const n of t.sets) { charmOk(n); assert.match(n, /^(Fer|Berú|Linta|Mlor|Phoba) of /, `${b.id}: set member ${n}`); }
  }
}
assert.ok(T.BUILDS.filter((b) => b.gear.some((g) => g[2] && g[2].length)).length >= 30, 'most builds have stats');
assert.ok(T.BUILDS.filter((b) => b.talisman).length >= 25, 'most builds have a talisman');
for (const fr of Object.values(T.STAT_FR)) assert.ok(fr && !/[A-Z][a-z]+ [A-Z][a-z]+ Multiplier/.test(fr), `French stat ${fr}`);
for (const src of ['mobalytics', 'd4builds', 'icyveins']) assert.ok(T.BUILDS.some((b) => b.src === src), `builds from ${src}`);
assert.match(T.videoUrl({ video: null, name: { en: 'Whirlwind Barbarian' } }), /results\?search_query=diablo%204%20season%2016%20Whirlwind%20Barbarian%20build$/);

console.log('tier list tests passed');
