// Readers of the reference websites (src/refparse.js), on small made-up pages with the sites' structure.
const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const P = require('../src/refparse.js');
const S = require('../src/refsources.js');
const D = require('../src/refdata.js');
const TL = require('../src/tierlist.js');
const U = require('../src/uniques.js');
const L = require('../src/lootfilter-data.js');
const I = require('../src/itemdb.js');
const T = require('../src/treedb.js');
const PN = require('../src/patchnotes.js');

const doc = (html) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document;
const N = P.names({ TL, U, L, I, T });
// what the readers give must pass the check made when the saved copy is loaded
const accepted = (src, r) => D.clean({ v: 1, builds: { [src]: { at: '2027-01-01', list: [P.tierEntry(r)], loot: {} } } }, { TL, U, PN }).builds[src];

// ---- addresses: only the known pages, never Maxroll, never another host ----
for (const ok of ['https://mobalytics.gg/diablo-4/tier-list', 'https://d4builds.gg/page-data/tierlist/page-data.json', 'https://www.icy-veins.com/d4/guides/some-build', 'https://news.blizzard.com/fr-fr/article/123/notes']) assert.ok(S.allowed(ok), ok);
for (const no of ['https://maxroll.gg/d4/tierlists/endgame-tier-list', 'https://infinitybuilds.gg/en/tier-list/endgame', 'http://mobalytics.gg/diablo-4/tier-list', 'https://mobalytics.gg.evil.com/diablo-4/tier-list', 'https://mobalytics.gg/diablo-4/builds/../../x', 'https://d4builds.gg/data/x.json', 'file:///etc/passwd', '']) assert.ok(!S.allowed(no), no);
assert.ok(S.rendered('https://d4builds.gg/builds/abc-def/') && !S.rendered('https://maxroll.gg/builds/abc/'));
assert.ok(S.renderHost('https://firestore.googleapis.com/x') && !S.renderHost('https://ads.example.com/') && !S.renderHost('http://d4builds.gg/') && !S.renderHost('nope'));

// ---- small helpers ----
assert.equal(P.dayFromText('Updated December 5th, 2026'), '2026-12-05');
assert.equal(P.dayFromText('soon'), null);
assert.equal(P.youtubeId('https://www.youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
assert.equal(P.youtubeId('https://example.com/abcdefghijk'), null);
assert.equal(P.classOf('Whirlwind Barbarian Build'), 'barbarian');

// ---- names ----
assert.equal(N.stat('+ Crit Chance'), 'Critical Strike Chance');
assert.equal(N.stat('Stat 1'), null);
assert.equal(N.stat('vulnerable-damage-multiplier-sealaffix-set-rogue-03-vulnerabledamage'), 'Vulnerable Damage Multiplier');
assert.equal(N.stat('1-charm-slot'), null);
assert.equal(N.stat('maximum-ferocity-stacks'), 'Maximum Ferocity Stacks');
assert.equal(N.stat('some-unknown-stat'), 'Some Unknown Stat');
for (const [from, to] of [['Ranks To Imbuements Skills', 'Ranks to Imbuement Skills'], ['Martial Skill', 'Ranks to Martial Skills'], ['Thorns (x4)', 'Thorns'], ['25% Movement Speed', 'Movement Speed'], ['242 Primary Core Stat', 'Main Stat'], ['1h Sword: 50% Critical Strike Damage', null], ['Wand', null], ['Attacks Reduce Evade’s Cooldown by 1.5 Seconds', "Attacks Reduce Evade's Cooldown"]]) assert.equal(N.stat(from), to, from);
for (const [from, to] of [['Rampage-v2', 'Rampage'], ['Summon Laalish', 'Command Laalish'], ['Summon Vollach', 'Command Valloch'], ['Fireball', 'Fireball']]) assert.equal(N.skill(from), to, from);
assert.equal(N.temper('worldly-endurance-maximum-life'), 'Maximum Life');
assert.equal(N.frOf("Hangman's Hand").replace(/’/g, "'"), 'Main du pendu');
assert.equal(N.gear('Not A Real Item'), 'Not A Real Item');
assert.ok(N.missing.has('Not A Real Item'));
assert.equal(P.slot('Offhand', 'druid', '', N), 'totem');
assert.equal(P.slot('Something else', 'druid', '', N), null);

// ---- Mobalytics ----
const tier = P.mobaTier(doc(`<div><div class="row"><span>S</span><div><a href="/diablo-4/builds/fire-sorc"><div>Fireball Sorcerer</div><div>Ann</div></a></div></div>
  <div class="row"><span>A</span><div><a href="/diablo-4/builds/other"><div>Other</div></a></div></div></div>`));
assert.deepEqual(tier, [{ slug: 'fire-sorc', name: 'Fireball Sorcerer', author: 'Ann' }]);
const mobaPage = { diablo4State: { apollo: { graphqlV2: { queries: [{ queryKey: ['featured-document'], state: { data: [{ game: { documents: { userGeneratedDocumentBySlug: { data: {
  updatedAt: '2026-12-10T10:00:00Z', author: { name: 'Ann' }, tags: { data: [{ groupSlug: 'class', name: 'Sorcerer' }] },
  content: [{ data: { childrenVariants: [{ id: 1, title: 'Starter' }, { id: 2, title: 'Endgame' }] } }],
  data: { previewVariantId: 2, buildVariants: { values: [1, 2].map((id) => ({ id, genericBuilder: { slots: [{ gameSlotSlug: 'helm', gameEntity: { type: 'uniqueItems', title: 'Harlequin Crest', modifiers: { gearStats: [{ id: 'maximum-life', isGreater: id === 2 }] } } }] }, assignedSkills: { skills: [{ skill: { name: 'Fireball' } }] } })) } },
} } } } }] } }] } } } };
const moba = P.mobaBuild(P.mobaDoc(`<script>window.__PRELOADED_STATE__ = ${JSON.stringify(mobaPage)};</script>`), tier[0], N, null);
assert.equal(moba.def, 1);
assert.equal(moba.variants[1].title, 'Endgame');
assert.deepEqual(moba.variants[1].gear[0].slice(0, 3), ['helm', 'Harlequin Crest', [['Maximum Life', 0, 1]]]);
assert.deepEqual([moba.build.cls, moba.build.updated, moba.build.name.fr], ['sorcerer', '2026-12-10', 'Sorcier Boule de feu']);
assert.ok(accepted('mobalytics', moba));
assert.throws(() => P.mobaDoc('<title>Just a moment...</title>'));

// ---- D4Builds ----
const dTier = P.d4bTier({ result: { pageContext: { buildsData: [{ seo_url: 'ball', season: '17' }], tierListData: [{ Endgame: 'S', link: 'ball/?var=1', build: 'Ball Lightning', class: 'Sorcerer' }, { Endgame: 'A', link: 'no', build: 'No', class: 'Druid' }] } } });
assert.deepEqual(dTier, [{ slug: 'ball', name: 'Ball Lightning', cls: 'sorcerer', season: 17 }]);
const d4b = P.d4bBuild({ title: 'x', updated: 'December 5, 2026', video: '', def: 0, variants: [{ title: 'Main', gear: [['Helm', 'Harlequin Crest']], stats: { Helm: [{ text: 'Maximum Life', key: true, kind: '' }] }, seal: null, charms: [], skills: ['Ball Lightning', 'Empty slot'] }] }, dTier[0], N, null);
assert.deepEqual(d4b.variants[0].gear[0].slice(0, 3), ['helm', 'Harlequin Crest', [['Maximum Life', 1, 1]]]);
assert.deepEqual(d4b.variants[0].skills, ['Ball Lightning']);
assert.ok(accepted('d4builds', d4b));
new Function(`return ${P.D4B_READ}`); // the script run in the hidden window is valid JavaScript
const loot = P.d4bLoot({ result: { pageContext: { lootTables: [{ boss: 'Duriel', all: ['Harlequin Crest'], warlock: ['Scourge of Duriel'] }, { boss: 'Lord Zir', all: ['Harlequin Crest'] }, { boss: 'Unknown boss', all: ['X'] }] } } });
assert.deepEqual(loot.get(P.norm('Harlequin Crest')).bosses, ['duriel', 'lordzir']);
assert.equal(loot.size, 2);
assert.throws(() => P.uniques(U.ITEMS, loot, new Map(), N), /too short/);
const full = new Map(U.ITEMS.map((x) => [P.norm(x.en), { name: x.en, cls: x.cls, bosses: x.en === 'Scourge of Duriel' ? ['beast'] : x.bosses }]));
full.set('brand new thing', { name: 'Brand New Thing', cls: 'all', bosses: ['duriel'] });
const uq = P.uniques(U.ITEMS, full, new Map(), N);
assert.deepEqual(uq.items.find((x) => x.en === 'Scourge of Duriel').bosses, ['beast']);
assert.deepEqual(uq.skipped, ['Brand New Thing']); // no official French name: left out

// ---- Icy Veins ----
const iTier = P.icyTier(doc('<table><tr><td>S</td><td><a data-filter="druid" href="https://www.icy-veins.com/d4/guides/pulverize-druid-build"><span class="card-build-title">Pulverize</span></a></td></tr><tr><td>A</td><td><a data-filter="rogue" href="/d4/guides/x">X</a></td></tr></table>'));
assert.deepEqual(iTier, [{ slug: 'pulverize-druid-build', cls: 'druid', name: 'Pulverize' }]);
const icy = P.icyBuild(doc(`<script type="application/ld+json">{"@type":"Article","dateModified":"2026-12-09T00:00:00Z","author":{"@type":"Person","name":"Bob"}}</script>
  <table><tr><th>Slot</th><th>Item</th><th>Affixes</th><th>Tempering</th></tr>
  <tr><td>Helm</td><td><span class="tooltip-spell-name">Harlequin Crest</span></td><td>1. <b>Maximum Life</b><br>2. Cooldown Reduction</td><td>Defensive: Maximum Life</td></tr></table>`), iTier[0], N, null, []);
assert.deepEqual(icy.variants[0].gear[0].slice(0, 4), ['helm', 'Harlequin Crest', [['Maximum Life', 1, 1], ['Cooldown Reduction', 2, 0]], ['Maximum Life']]);
assert.deepEqual([icy.build.updated, icy.build.author], ['2026-12-09', 'Bob']);
assert.ok(accepted('icyveins', icy));

// the layouts seen in the guides: items and stats in two tables, several stats per line, two options, remarks
const tip = (n, type) => `<span class="tooltip-spell-name" data-item-type="${type || ''}">${n}</span>`;
const icyOf = (cls, html, sets) => P.icyBuild(doc(html), { slug: 'x', cls, name: 'X' }, N, null, sets || []).variants[0];
const apart = icyOf('spiritborn', `<table><tr><th>Gear Slot</th><th>Gems/Runes</th><th>Aspect / Unique</th><th>Legendary Aspect / Unique Power</th></tr>
  <tr><td>Helm</td><td></td><td>${tip('Harlequin Crest', 'Helm')}</td><td>x</td></tr><tr><td>Ring</td><td></td><td>${tip('Aspect of Infestation')}</td><td>x</td></tr><tr><td>Ring</td><td></td><td>${tip('Aspect of Supremacy')}</td><td>x</td></tr></table>
  <table><tr><th>Slot</th><th>Targeted Gear Affix</th><th>Tempering Affixes</th></tr><tr><td>Helm</td><td>1. Armor<br><strong>2. Dexterity</strong></td><td>${tip('Worldly Endurance', 'Temper Manual')} – Maximum Resolve</td></tr>
  <tr><td>Ring 1</td><td>1. Dexterity</td><td>x – Damage over Time</td></tr><tr><td>Ring 2</td><td>1. Maximum Life</td><td>Same as Ring Slot #1</td></tr></table>`);
assert.deepEqual(apart.gear.map((g) => g.slice(0, 4)), [
  ['helm', 'Harlequin Crest', [['Armor', 1, 0], ['Dexterity', 2, 1]], ['Maximum Resolve Stacks']],
  ['ring', 'Aspect of Infestation', [['Dexterity', 1, 0]], ['Damage Over Time']],
  ['ring', 'Aspect of Supremacy', [['Maximum Life', 1, 0]], ['Damage Over Time']],
]);
const mixed = icyOf('necromancer', `<table><tr><th>Slot – Gear / Aspect</th><th>Affixes (ranked by priority)</th><th>Temper</th></tr>
  <tr><td>Helm<br>${tip('Aspect of Hardened Bones')}</td><td>1. Armor</td><td></td></tr><tr><td>Helm<br>${tip('Heir of Perdition', 'Helm')}</td><td>1. [Guaranteed Modifier] + Ranks to Macabre<br>2. x% Shadow / All Damage Multiplier, Maximum Resources<br>T. Maximum Life<br>H. Something: +3</td><td>Offensive – Critical Strike Damage<br>Offensive – Vulnerable Damage (while low) – Critical Strike Damagever Time</td></tr>
  <tr><td>2x <b>Ring</b><br>${tip('Splintering Aspect')}<br>${tip('Aspect of Compound Fracture')}<br>${tip('Aspect of Supremacy')}</td><td>1. Attack Speed</td><td>Resource – Lucky Hit: % Chance to restore Essence</td></tr>
  <tr><td>Unique Charm –<br>${tip('Hellfire Torch', 'Charm')}</td><td></td><td></td></tr></table>
  <h2>Talisman</h2><p>For our Seal, look for bonuses while Set One is active.</p><p>Use the 5 piece Charm Set Set Two or Set Three.</p><h3>Next</h3><p>5 pieces of Set One</p>`, [['Set One', 'Fer of One'], ['Set Two', 'Fer of Two'], ['Set Three', 'Fer of Three']]);
assert.deepEqual(mixed.gear.map((g) => g.slice(0, 4)), [
  ['helm', 'Heir of Perdition', [['Ranks to Macabre Skills', 1, 0], ['Shadow/All Damage Multiplier', 2, 0], ['Maximum Resource', 2, 0]], ['Critical Strike Damage', 'Vulnerable Damage']],
  ['ring', 'Splintering Aspect', [['Attack Speed', 1, 0]], ['Lucky Hit: Chance to Restore Primary Resource']],
  ['ring', 'Aspect of Compound Fracture', [['Attack Speed', 1, 0]], ['Lucky Hit: Chance to Restore Primary Resource']],
]);
const same = icyOf('rogue', `<table><tr><th>Gear Slot</th><th>Affixes (ranked by priority)</th><th>Temper</th></tr>
  <tr><td>Ring Slot #1: ${tip('Aspect of the Orange Herald')}</td><td>1. Attack Speed<br>2. Resistances, Deterity</td><td>Resource: Cooldown Reduction</td></tr><tr><td>Ring Slot #2: ${tip('Ring of Starless Skies', 'Ring')}</td><td>Same as Ring Slot #1</td><td>${tip('Elemental Finesse — Night', 'Temper Manual')} – Poison Damage</td></tr></table>
  <h2>Talisman</h2><p>${['Protean Heart', 'Hellfire Torch', "Fer of Balazan's Bite", "Mlor of Balazan's Bite", "Phoba of Balazan's Bite", "Linta of Balazan's Bite", "Berú of Balazan's Bite"].map((n) => tip(n, 'Charm')).join(', ')}</p>`);
assert.deepEqual(same.gear[1].slice(0, 4), ['ring', 'Ring of Starless Skies', [['Attack Speed', 1, 0], ['Resistance to All Elements', 2, 0], ['Dexterity', 2, 0]], ['Poison Damage']]);
assert.equal(same.charms.length, 6);
assert.ok(same.charms.some((c) => c[0] === 'Protean Heart') && !same.charms.some((c) => c[0] === 'Hellfire Torch'));
assert.equal(N.stat('Resistance – Lightning'), 'Lightning Resistance');
assert.equal(N.stat('Poison Damage'), 'Poison Damage');
assert.equal(N.used.STAT_FR['Poison Damage'], 'Dégâts de poison');
assert.ok(!N.missing.has('Poison Damage'));
assert.deepEqual([mixed.charms, mixed.sets], [[['Hellfire Torch', []]], ['Fer of Two']]);

// ---- loot filter ids ----
const ids = P.gameIds({ uniques: [{ name: 'Harlequin Crest', hash: '0x10', internal: 'Helm_Unique' }] }, { talismanSets: [] }, L);
const lf = P.lootBuild(moba, L, ids);
assert.deepEqual(lf.entry.variants.map((v) => v.name), ['Starter / Endgame']); // same filter: one entry
assert.equal(lf.entry.def, 0);

// ---- Blizzard patch notes ----
const article = (l, extra) => doc(`<section class="blog"><div class="panel"><div class="panel-title">${l.head}</div><h2>${l.bal}</h2><h3>Barbarian</h3>
  <p>${l.skill}</p><ul><li>${l.area}</li><li>${l.variant}<ul><li>${l.before}</li><li>${l.now}</li></ul></li></ul><h4>x</h4><ul><li>${l.fix}</li></ul>${extra || ''}</div></section>`);
const en = { head: '3.4.0 Build #1 (All Platforms)—January 5, 2027', bal: 'Balance', skill: 'Double Swing', area: 'Area of swings increased.', variant: 'Blood Variant', before: 'Before: spread 50%.', now: 'Now: apply 2 stacks.', fix: 'Fixed an issue where it broke.' };
const fr = { head: '3.4.0 – 5 janvier 2027', bal: 'Équilibrage', skill: 'Coup double', area: "Zone d'effet augmentée.", variant: 'Variante Sang', before: 'Précédemment : 50 %.', now: 'Désormais : 2 cumuls.', fix: "Correction d'un problème." };
const url = { en: 'https://news.blizzard.com/en-us/article/1/a', fr: 'https://news.blizzard.com/fr-fr/article/1/a' };
const notes = P.patchNotes(P.notesOutline(article(en)), P.notesOutline(article(fr)), url);
assert.equal(notes.PATCH.version, '3.4.0');
assert.equal(notes.PATCH.date, '2027-01-05');
assert.deepEqual(notes.CLASS_CHANGES.map((c) => [c.kind, c.en, c.fr]), [
  ['buff', 'Double Swing: Area of swings increased.', "Coup double : Zone d'effet augmentée."],
  ['change', 'Double Swing, Blood Variant: Before: spread 50%. → Now: apply 2 stacks.', 'Coup double, Variante Sang : Précédemment : 50 %. → Désormais : 2 cumuls.'],
  ['fix', 'Fixed an issue where it broke.', "Correction d'un problème."],
]);
assert.ok(D.clean({ v: 1, notes: { at: '2027-01-06', data: notes } }, { TL, U, PN }).notes);
// an edition that is not translated yet is refused
assert.throws(() => P.patchNotes(P.notesOutline(article(en, '<ul><li>More</li></ul>')), P.notesOutline(article(fr)), url), /do not match/);
assert.throws(() => P.notesOutline(doc('<p>Just a moment...</p>')));
assert.deepEqual([P.kindOf('Cooldown reduced from 10 to 8 seconds.', ''), P.kindOf('Damage reduced from 10% to 8%.', ''), P.kindOf('Renamed.', '')], ['buff', 'nerf', 'change']);
assert.deepEqual(P.notesLink(doc('<a href="/en-us/article/9/diablo-iv-patch-notes">a</a><a href="/en-us/article/99/other">b</a>')), { id: '9', path: '/en-us/article/9/diablo-iv-patch-notes' });

console.log('refparse tests passed');
