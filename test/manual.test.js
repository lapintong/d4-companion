const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../src/i18n.js');
const M = require('../src/manual.js');

const LANGS = ['en', 'fr'];
const label = (lang, key) => { const s = I.STRINGS[lang][key]; assert.ok(s, `the manual names a missing label: ${key} (${lang})`); return s; };
const Search = require('../src/manualsearch.js').make(label);

// Every text is there in both languages, with labels and links that exist, the same in both.
const pair = (p, at) => {
  assert.ok(Array.isArray(p) && p.length === 2 && p.every((s) => typeof s === 'string' && s.trim()), `${at}: English and French`);
  const marks = p.map((s, n) => {
    M.plain(s, (k) => label(LANGS[n], k));
    for (const [, id] of s.matchAll(/\[\[([\w-]+)\|[^\]]+\]\]/g)) assert.ok(M.byId(id), `${at}: link to ${id}`);
    assert.doesNotMatch(M.plain(s, () => ''), /\{\{|\}\}|\[\[|\]\]|\*\*/, `${at}: a mark is not closed`);
    return [...s.matchAll(/\{\{([\w.]+)\}\}|\[\[([\w-]+)\|/g)].map((m) => m[1] || m[2]).sort();
  });
  assert.deepEqual(marks[0], marks[1], `${at}: the two languages name different labels or links`);
};
const TABS = new Set([...fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8').matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]));
const SUBTABS = ['chars', 'skills', 'paragon', 'charms', 'mercs', 'season', 'global'];
const ids = new Set(), files = new Set();
for (const c of M.CHAPTERS) {
  pair(c.title, c.id);
  assert.ok(c.items.length, c.id);
  for (const it of c.items) {
    assert.ok(!ids.has(it.id), `${it.id} is there twice`);
    ids.add(it.id);
    pair(it.q, it.id);
    pair(it.k, `${it.id}, words`);
    if (it.go) {
      const [tab, sub] = it.go.split(':');
      assert.ok(TABS.has(tab) && (!sub || (tab === 'chars' && SUBTABS.includes(sub))), `${it.id} leads to ${it.go}`);
    }
    assert.ok(it.body.length, it.id);
    M.texts(M.byId(it.id)).forEach((p, n) => pair(p, `${it.id}, text ${n + 1}`));
    for (const b of it.body) { if (b.img) files.add(`${b.img}.webp`); if (b.clip) { files.add(`${b.clip}.webp`); files.add(`${b.clip}.mp4`); } }
  }
}
for (const id of M.POPULAR) assert.ok(ids.has(id), `popular question ${id}`);

// Every picture and video exists in both languages, and none is left over.
for (const lang of LANGS) assert.deepEqual(fs.readdirSync(path.join(__dirname, '../src/renderer/manual', lang)).sort(), [...files].sort(), `files of the manual (${lang})`);

// What players type leads to the right answer.
const first = (lang, text) => { const r = Search.search(text, lang)[0]; return r ? r.item.id : null; };
const ASK = {
  en: {
    'how to capture my gloves': 'cap-gear', 'screenshot gear': 'cap-gear', 'helltide notification': 'events-alert', 'capture stats': 'cap-stats',
    paragon: 'cap-paragon', 'glyph level': 'cap-paragon', 'game lags': 'lag', 'which boss drops harlequin': 'uniques', 'loot filter': 'loot-make',
    'dark mode': 'set-look', 'F9 does not work': 'cap-fix', 'compare build': 'compare', vendor: 'timer-vendor', 'where are my files': 'data',
    'change language': 'set-look', 'timer is wrong': 'events-off', 'captur overley': 'cap-overlay', 'my dps': 'gs-damage', 'record a fight video': 'gs-fight', 'training dummy': 'gs-fight', 'black screen': 'gamemode',
    twitch: 'news-drops', update: 'set-update', 'pièces gants': 'cap-gear', pizza: null, '': null, '???': null,
  },
  fr: {
    'comment capturer mes gants': 'cap-gear', 'capture d’écran équipement': 'cap-gear', 'alerte marée infernale': 'events-alert', 'capturer statistiques': 'cap-stats',
    parangon: 'cap-paragon', 'le jeu lag': 'lag', 'quel boss donne cimier arlequin': 'uniques', 'filtre de butin': 'loot-make', 'mode clair': 'set-look',
    'F9 ne marche pas': 'cap-fix', 'comparer build': 'compare', marchand: 'timer-vendor', 'ou sont mes fichiers': 'data', 'mes degats': 'gs-damage', 'vidéo de combat': 'gs-fight', 'mannequin entrainement': 'gs-fight',
    'écran noir': 'gamemode', 'chrono fosse': 'pit-use', 'mise à jour': 'set-update', mercenaire: 'cap-mercs', pizza: null,
  },
};
for (const lang of LANGS) for (const [text, id] of Object.entries(ASK[lang])) assert.equal(first(lang, text), id, `${lang}: "${text}"`);
// The question itself always finds its own item.
for (const it of M.ITEMS) LANGS.forEach((lang, n) => assert.equal(first(lang, it.q[n]), it.id, `${lang}: "${it.q[n]}"`));

console.log('manual tests passed');
