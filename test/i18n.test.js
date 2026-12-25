const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../src/i18n.js');
const S = require('../src/schedule.js');

const { en, fr } = I.STRINGS;
const placeholders = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');

// Every language has the same keys, with the same {placeholders}.
assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
for (const k of Object.keys(en)) assert.equal(placeholders(fr[k]), placeholders(en[k]), `placeholders differ for ${k}`);

// Every event has a translated name and subtitle.
for (const id of S.ORDER) {
  for (const lang of Object.keys(I.LANGS)) {
    assert.ok(I.STRINGS[lang][`ev.${id}.name`], `${lang} name for ${id}`);
    assert.ok(I.STRINGS[lang][`ev.${id}.sub`], `${lang} sub for ${id}`);
  }
}

// Every key used by the markup and the code exists.
const root = path.join(__dirname, '..');
const sources = ['src/renderer/index.html', 'src/renderer/app.js', 'src/renderer/refresh.js', 'src/renderer/hotnews.js', 'src/renderer/egg.js', 'src/renderer/manual.js', 'src/renderer/characters.js', 'src/renderer/chartabs.js', 'src/renderer/fight.js', 'src/renderer/gamelook.js', 'src/renderer/overlay.js', 'src/renderer/area.js', 'src/overlay.js', 'main.js'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const used = new Set();
for (const m of sources.matchAll(/data-i18n(?:-html)?="([\w.]+)"/g)) used.add(m[1]);
for (const m of sources.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(',').forEach((p) => used.add(p.split(':')[1]));
for (const m of sources.matchAll(/\b(?:T|tr)\('([\w.]+)'/g)) used.add(m[1]);
for (const k of used) if (!k.includes('${')) assert.ok(k in en, `missing key ${k}`);

// Lookup, fallback and placeholders.
assert.equal(I.t('fr', 'ev.helltide.name'), 'Marée infernale');
assert.equal(I.t('de', 'ev.helltide.name'), 'Helltide'); // unknown language falls back to English
assert.equal(I.t('fr', 'notify.leadTitle', { name: 'Boss mondial', mins: 5 }), 'Boss mondial dans 5 min');
assert.equal(I.fromLocale('fr-CA'), 'fr');
assert.equal(I.fromLocale('en-US'), 'en');
assert.equal(I.fromLocale('de-DE'), 'en');

console.log('i18n tests passed');
