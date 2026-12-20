const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../src/patchnotes.js');
const U = require('../src/uniques.js');
const I = require('../src/i18n.js');

const bilingual = (o, what) => {
  assert.ok(o.en && o.en.trim(), `${what}: missing English text`);
  assert.ok(o.fr && o.fr.trim(), `${what}: missing French text`);
};

// The official link exists in every UI language and points at Blizzard over https.
for (const lang of Object.keys(I.LANGS)) assert.match(P.PATCH.url[lang], /^https:\/\/news\.blizzard\.com\//);
assert.match(P.PATCH.date, /^\d{4}-\d{2}-\d{2}$/);
assert.match(P.PATCH.baseDate, /^\d{4}-\d{2}-\d{2}$/);

assert.ok(P.SUMMARY.length >= 3);
P.SUMMARY.forEach((s, i) => bilingual(s, `summary ${i}`));

// Every class has at least one change, and every change is well formed.
for (const cls of U.CLASSES) assert.ok(P.CLASS_CHANGES.some((c) => c.cls === cls), `no change for ${cls}`);
P.CLASS_CHANGES.forEach((c, i) => {
  bilingual(c, `class change ${i}`);
  assert.ok(U.CLASSES.includes(c.cls), `unknown class ${c.cls}`);
  assert.ok(P.KINDS.includes(c.kind), `unknown kind ${c.kind}`);
  assert.ok([P.PATCH.version, P.PATCH.base].includes(c.patch), `unknown patch ${c.patch}`);
});

// Every crafting area has entries, and every entry belongs to a known area.
for (const a of P.CRAFT_AREAS) assert.ok(P.CRAFTING.some((c) => c.area === a), `no crafting entry for ${a}`);
P.CRAFTING.forEach((c, i) => {
  bilingual(c, `crafting ${i}`);
  assert.ok(P.CRAFT_AREAS.includes(c.area), `unknown area ${c.area}`);
});

// Every label the tab builds from data has a translation.
for (const lang of Object.keys(I.LANGS)) {
  for (const k of P.KINDS) assert.ok(I.STRINGS[lang][`pn.kind.${k}`], `${lang} pn.kind.${k}`);
  for (const a of P.CRAFT_AREAS) assert.ok(I.STRINGS[lang][`pn.area.${a}`], `${lang} pn.area.${a}`);
}

// The Doofy sound ships with the app.
assert.ok(fs.statSync(path.join(__dirname, '..', 'src', 'renderer', 'assets', 'doofy-happy.mp3')).size > 1000);

console.log('patch notes tests passed');
