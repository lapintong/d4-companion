const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const P = require('../src/refparse.js');
const RB = require('../src/refbuild.js');
const RC = require('../src/refcompare.js');
const B = require('../src/buildstats.js');
const S = require('../src/refsources.js');
const T = require('../src/treedb.js');

const N = () => P.names({ TL: require('../src/tierlist.js'), U: require('../src/uniques.js'), L: require('../src/lootfilter-data.js'), I: require('../src/itemdb.js'), T });
const C = T.CLASSES.sorcerer, nodes = C.tree.nodes;
const ball = nodes.findIndex((n) => n.t === 'skill' && n.n[0] === 'Ball Lightning'), mod = nodes.findIndex((n) => n.t === 'mod' && n.p === nodes[ball].p);
const slug = (s) => P.norm(s).replace(/ /g, '-');
const board = C.boards[2], socket = B.socketOf(board), glyph = C.glyphs[0];
const cells = [socket, ...Object.keys(board.cells).map(Number).filter((c) => c !== socket).slice(0, 5)].sort((a, b) => a - b);
const row = (c) => Math.floor(c / 21) + 1, col = (c) => (c % 21) + 1; // the sites count from 1
const subo = T.MERCS.bountyhunter.tree.nodes, first = subo.findIndex((n) => n.n);
const raheir = T.MERCS.shieldbearer.tree.nodes.find((n) => n.t === 'skill');
const want = { tree: { [ball]: 15, [mod]: 1 }, board: { id: board.id, rot: 1, on: cells } };

// ---- the planner's address ----
assert.equal(RB.icyPlanner('{"plannerUrl":"/d4/planner?uid=44745e16036a"}'), 'https://www.icy-veins.com/api/d4-builds/44745e16036a');
assert.equal(RB.icyPlanner('<a href="https://www.icy-veins.com/d4/planner/?uid=988b5061471b">'), 'https://www.icy-veins.com/api/d4-builds/988b5061471b');
assert.equal(RB.icyPlanner('<a href="/d4/planner">'), null);
assert.ok(S.allowed('https://www.icy-veins.com/api/d4-builds/44745e16036a'));
for (const no of ['https://www.icy-veins.com/api/d4-builds/', 'https://www.icy-veins.com/api/users/44745e16036a', 'https://www.icy-veins.com/api/d4-builds/44745e16036a?x=1']) assert.ok(!S.allowed(no), no);

// ---- Mobalytics ----
const gear = { slots: [{ gameSlotSlug: 'helm', gameEntity: { type: 'uniqueItems', title: 'Harlequin Crest', modifiers: { gearStats: [{ id: 'maximum-life', isGreater: true }], socketStats: [{ slug: 'royal-topaz' }, null] } } }] };
const value = (id, full) => ({
  id, genericBuilder: gear, ...(full ? {
    skillTree: { skills: [...Array(15).fill(slug('Ball Lightning')), slug(`Ball Lightning ${nodes[mod].n[0]}`), 'no-such-skill'].map((s) => ({ actionType: 'ACTIVATE', skill: { slug: s } })) },
    paragon: { boards: [{ board: { slug: `sorcerer-${slug(board.n[0])}` }, rotation: 90, glyph: { slug: `sorcerer-${slug(glyph.n[0])}` }, glyphLevel: 100 }], nodes: cells.map((c) => ({ slug: `sorcerer-${slug(board.n[0])}-x${col(c)}-y${row(c)}` })) },
    warPlan: { warplanTrees: [{ warplanTree: { slug: 'the-pit' }, warplanNodes: [{ slug: 'some-node' }] }, { warplanTree: { slug: 'tyraels-boons' }, warplanNodes: [...Array(3).fill('sacks-of-coin'), 'scent-of-gold'].map((s) => ({ slug: s })) }] },
    mercenary: { primaryMercenary: { slug: 'subo' }, reinforcementMercenary: { slug: 'raheir' }, skill: { slug: slug(raheir.n[0]) }, opportunity: { opportunity: { slug: 'on-skill-cast' }, skill: { slug: 'ball-lightning' } }, skillTree: [{ skill: { slug: slug(subo[first].n[0]) } }] },
  } : {}),
});
const doc = { updatedAt: '2026-12-10T10:00:00Z', author: { name: 'Ann' }, tags: { data: [{ groupSlug: 'class', name: 'Sorcerer' }] }, content: [{ data: { childrenVariants: [{ id: 1, title: 'Starter' }, { id: 2, title: 'Endgame' }] } }], data: { previewVariantId: 1, buildVariants: { values: [value(1), value(2, true)] } } };
const moba = RB.moba(doc, { slug: 'x', name: 'Ball Lightning' }, N(), null);
assert.ok(RB.good(moba) && RB.good(JSON.parse(JSON.stringify(moba))));
assert.equal(moba.main, 0);
assert.equal(moba.def, 1); // the variant with a tree, boards and mercenaries is the most detailed
const full = moba.variants[1];
assert.deepEqual(full.tree, want.tree);
assert.deepEqual(full.boards, [{ ...want.board, glyph: { id: glyph.id, level: 100 } }]);
assert.deepEqual(full.mercs, { hired: 'bountyhunter', picks: { [first]: 1 }, second: { id: 'shieldbearer', skill: raheir.n[0], when: 'cast', cast: 'Ball Lightning' } });
assert.deepEqual(full.gems, [['helm', ['Royal Topaz']]]);
assert.equal(full.lost, 1);
const boon = (n) => T.SEASON.tree.nodes.findIndex((x) => x.n && x.n[0] === n);
assert.deepEqual(full.season, { [boon('Sacks of Coin')]: 3, [boon('Scent of Gold')]: 1 });
assert.ok(!RB.good({ ...moba, sig: 's1-1' })); // made with another season's trees
assert.ok(!RB.good(null) && !RB.good({ v: 1 }));

// ---- D4Builds ----
new Function(`return ${RB.D4B_TREES}`); // the script run in the hidden window is valid JavaScript
const page = {
  title: 'x', updated: 'December 5, 2026', video: '', def: 0, variants: [{ title: 'Main', gear: [['Helm', 'Harlequin Crest']], stats: {}, seal: null, charms: [], skills: ['Ball Lightning'] }],
  // the first picture is the skill's own; a modifier can show it too, and only its name tells them apart
  trees: [{ title: 'Main', skills: [['ball_lightning', 'Ball Lightning', 15], ['ball_lightning', nodes[mod].n[0], 1]], boards: [{ name: board.n[0], glyph: glyph.n[0], rot: 90, on: cells.map((c) => `r${row(c)} c${col(c)}`) }], mercs: { slots: [['Mercenary', 'subo,_the_drunken_archer', ''], ['Reinforcement', 'raheir,_the_shieldbearer', ''], ['Skill', 'x', raheir.n[0]], ['Opportunity', 'ball_lightning', 'Ball Lightning']], picks: [subo[first].n[0]] }, gems: [['Helm', ['grand-topaz', 'Cir']]], season: [['Sacks of Coin', 3], ['Scent of Gold', 1], ['', 1]] }],
};
const d4b = RB.d4b(page, { slug: 'x', name: 'Ball Lightning', cls: 'sorcerer' }, N(), null).variants[0];
assert.deepEqual(d4b.tree, want.tree);
assert.deepEqual(d4b.boards, [{ ...want.board, glyph: { id: glyph.id, level: null } }]); // the site shows no glyph level
assert.deepEqual(d4b.mercs, full.mercs);
assert.deepEqual(d4b.gems, [['helm', ['Grand Topaz', 'Cir']]]);
assert.equal(d4b.lost, 0);
assert.deepEqual(d4b.season, full.season);

// ---- Icy Veins ----
const html = parseHTML(`<!doctype html><html><body><table><tr><th>Slot</th><th>Item</th><th>Affixes</th></tr><tr><td>Helm</td><td><span class="tooltip-spell-name">Harlequin Crest</span></td><td>1. <b>Maximum Life</b><br>2. Cooldown Reduction</td></tr></table></body></html>`).document;
const key = slug(board.n[0]);
const plan = (points) => ({ build: {
  skills_data: { sets: [{ name: 'Max', class: 'sorcerer', skillPoints: { skillPointDistribution: points } }] },
  paragon_data: { sets: [{ name: 'Max', class: 'sorcerer', paragonBoard: { nodeStates: Object.fromEntries(cells.map((c, i) => [i, { state: 'active', boardSlug: key, row: row(c), col: col(c) }])), connectedBoardOrder: [key], actualRotations: { [key]: 90 }, equippedGlyphs: { [`${key}-${row(socket)}-${col(socket)}`]: { name: glyph.n[0], level: 100 } } } }] },
} });
const entry = { slug: 'x', name: 'Ball Lightning', cls: 'sorcerer' };
const icy = RB.icy(html, plan({ [ball]: { spentPoints: 15 }, [mod]: { spentPoints: 1 } }), entry, N(), null).variants[0];
assert.deepEqual(icy.tree, want.tree);
assert.deepEqual(icy.boards, full.boards);
assert.equal(icy.gear[0][2].length, 2); // the stats come from the guide's page
assert.equal(RB.icy(html, plan({ [mod]: { spentPoints: 1 } }), entry, N(), null).variants[0].tree, null); // a choice without its skill: other numbers than the game data's
const alone = RB.icy(html, null, entry, N(), null);
assert.ok(RB.good(alone) && alone.variants[0].tree === null && alone.variants[0].gear.length === 1);

// ---- gems in French ----
assert.equal(RB.gemFr('Flawless Horadric Topaz'), 'Topaze horadrique parfaite');
assert.equal(RB.gemFr('Royal Diamond'), 'Diamant royal');
assert.equal(RB.gemFr('Cir'), 'Cir'); // runes keep their name

// ---- a character against it ----
const stat = (k, ga) => ({ text: k, key: k, v: [10], kind: 'affix', ga: !!ga });
const char = {
  cls: 'sorcerer', stats: { intelligence: 1000, strength: 100, willpower: 100, dexterity: 100, weaponDamage: 1000 }, gear: { helm: { rarity: 'legendary', ref: { en: 'Harlequin Crest' }, stats: [stat('# Maximum Life', true)] } },
  skills: { for: B.sigOf(C.tree), picks: { ...want.tree } }, paragon: [{ ...want.board, glyph: { id: glyph.id, level: 100 } }],
  mercs: { hired: 'bountyhunter', bountyhunter: { for: B.sigOf(T.MERCS.bountyhunter.tree), picks: { [first]: 1 } }, second: { ...full.mercs.second } },
};
const same = RC.compare(char, full);
assert.equal(same.score, 100);
for (const p of ['stats', 'greater', 'items', 'skills', 'paragon', 'glyphs', 'mercs']) assert.equal(same.parts[p].have, same.parts[p].of, p);
assert.deepEqual(RC.whatIf(char, full, {}).all, 1); // already the guide's choices
const less = { ...char, gear: { helm: { ...char.gear.helm, stats: [stat('# Maximum Life')] } }, skills: { ...char.skills, picks: { [ball]: 5 } }, paragon: [{ id: board.id, rot: 0, on: cells.slice(0, 2), glyph: { id: glyph.id, level: 50 } }], mercs: { hired: 'shieldbearer' } };
const r = RC.compare(less, full);
assert.deepEqual([r.parts.stats.have, r.parts.greater.have, r.parts.skills.have, r.parts.skills.of, r.parts.paragon.have, r.parts.glyphs.have, r.parts.mercs.have], [1, 0, 5, 16, 2, 0.75, 0]);
assert.ok(r.score > 0 && r.score < 100);
assert.ok(RC.whatIf(less, full, {}).parts.find((p) => p.part === 'skills').times > 1); // 15 ranks instead of 5
// what isn't recorded, or not shown by the guide, is left out
const bare = { cls: 'sorcerer', stats: {}, gear: char.gear };
assert.ok(!RC.compare(bare, full).parts.skills && !RC.compare(bare, full).parts.paragon && RC.compare(bare, full).score === 100);
assert.equal(RC.whatIf(bare, full, {}), null);
assert.ok(!RC.compare(char, alone.variants[0]).parts.paragon);
// eight stats listed for one piece: four are enough
const eight = { ...alone.variants[0], gear: [['helm', 'Harlequin Crest', ['Maximum Life', 'Armor', 'Intelligence', 'Cooldown Reduction', 'Attack Speed', 'Critical Strike Chance'].map((n, i) => [n, i + 1, 0]), []]] };
const four = { ...char, gear: { helm: { rarity: 'legendary', ref: null, stats: ['# Maximum Life', '# Armor', '# Intelligence', '+#% Critical Strike Chance'].map((k) => stat(k)) } } };
assert.deepEqual([RC.compare(four, eight).parts.stats.have, RC.compare(four, eight).parts.stats.of], [4, 4]);

// ---- differences, part by part: what one side doesn't have is not a difference ----
const state = (c, v) => Object.fromEntries(RC.flags(c, v, RC.compare(c, v)).map((f) => [f.place || f.part, f.state + (f.n || '')]));
const boons = { for: B.sigOf(T.SEASON.tree), picks: { [boon('Scent of Gold')]: 1 } };
assert.deepEqual(state({ ...char, season: boons }, full), { helm: 'same', skills: 'same', paragon: 'same', mercs: 'same', charms: 'guide', season: 'diff1' });
assert.deepEqual(state(less, full), { helm: 'diff1', skills: 'diff2', paragon: 'diff5', mercs: `diff${r.parts.mercs.of}`, charms: 'guide', season: 'mine' });
assert.deepEqual(state(char, alone.variants[0]).paragon, 'guide');
const young = { ...less, level: 45 };
assert.deepEqual(state(young, full), { helm: 'diff1', skills: 'diff2', paragon: 'level', mercs: 'level', charms: 'guide', season: 'level' });
assert.ok(!RC.compare(young, full).parts.paragon && !RC.compare(young, full).parts.mercs);

// ---- the improvement report ----
const report = RC.report(less, full, {});
assert.deepEqual(report.list.map((x) => x.kind).sort(), ['board', 'gear', 'glyphs', 'mercs', 'skills']);
for (let i = 1; i < report.list.length; i++) assert.ok(report.list[i - 1].rank >= report.list[i].rank); // the most important first
assert.ok(report.list.find((x) => x.kind === 'skills').gain > 1);
assert.deepEqual(report.list.find((x) => x.kind === 'gear').greater, ['Maximum Life']);
const sum = report.list.reduce((s, x) => s + x.points, 0);
assert.ok(Math.abs(sum - (100 - report.score)) < 1, `${sum} points for a score of ${report.score}`); // every point missing is explained
assert.deepEqual(RC.report(young, full, {}).list.map((x) => x.kind).sort(), ['gear', 'skills']);
assert.deepEqual(RC.report(char, full, {}).list, []);
// a stat that another piece has gives its value to the estimate
const chance = { ...stat('+#% Critical Strike Chance'), v: [20] };
const two = { ...char, gear: { helm: char.gear.helm, gloves: { rarity: 'legendary', ref: null, stats: [stat('# Thorns')] }, amulet: { rarity: 'legendary', ref: null, stats: [chance] } } };
const crit = { ...full, gear: [['gloves', null, [['Critical Strike Chance', 1, 0]], []]] };
assert.ok(RC.report(two, crit, {}).list.find((x) => x.place === 'gloves').gain > 1);
console.log('reference build tests passed');
