const assert = require('node:assert/strict');
const T = require('../src/capturetargets.js');
const Db = require('../src/treedb.js');
const B = require('../src/buildstats.js');
const Trees = require('../src/treeread.js');
const I = require('../src/i18n.js');

const tree = Db.CLASSES.sorcerer.tree;
const sig = B.sigOf(tree);
const char = { cls: 'sorcerer', stats: {}, gear: { helm: { name: 'x' } }, skills: { for: sig, picks: { 3: 1 }, seen: [3] }, paragon: [{ id: 'a' }], charms: { seal: {} } };

// what is left to capture, and what can be updated
const ids = (done) => T.targets(char).flatMap((g) => g.items).filter((t) => t.done === done).map((t) => t.id);
assert.deepEqual(ids(true), ['gear:helm', 'board:0', 'charm:seal']);
assert.ok(ids(false).includes('char') && ids(false).includes('gear:boots') && ids(false).includes('board:4') && ids(false).includes('season'));
assert.equal(ids(false).length + 3, 1 + 1 + 10 + 1 + 5 + 8 + 4 + 1);
assert.equal(T.nextOf(char, 'gear:helm').id, 'gear:chest');
assert.equal(T.nextOf(char, 'board:4').id, 'board:1');
assert.equal(T.nextOf(char, 'skills').id, 'skills', 'the rest of the tree comes before anything else');
assert.deepEqual(T.progress(char).skills, [0, 3]);
assert.deepEqual(T.parts(tree, tree.nodes.map((_n, i) => i), true).map((p) => [p.id, p.done]), [['top', true], ['middle', true], ['bottom', true]]);
assert.equal(T.nextOf({ ...char, skills: { for: sig, picks: { 3: 1 }, seen: tree.nodes.map((_n, i) => i) } }, 'skills').id, 'board:1');
assert.equal(T.find(char, 'gear:nose'), null);
assert.equal(T.nextOf(char, 'stats').id, 'stats', 'the panel scrolls: its next part comes first');
assert.ok(!T.targets({ gear: {} }).some((g) => g.group === 'paragon'), 'no boards without a class');
for (const g of T.targets(char)) for (const lang of ['en', 'fr']) assert.ok(I.STRINGS[lang][`ov.g.${g.group}`]);

// the usual areas stay on the screen, whatever its shape
for (const kind of ['char', 'stats', 'item', 'charm', 'talisman', 'skills', 'board', 'merc', 'season']) for (const aspect of [4 / 3, 16 / 10, 16 / 9, 21 / 9, 32 / 9]) {
  const a = T.area(kind, aspect);
  assert.ok(a.x >= 0 && a.y >= 0 && a.w > 0.1 && a.h > 0.1 && a.x + a.w <= 1.0001 && a.y + a.h <= 1.0001, `${kind} ${aspect}`);
}
assert.equal(T.cleanArea({ x: 0, y: 0, w: 'a', h: 1 }), null);
assert.equal(T.cleanArea(null), null);
assert.deepEqual(T.cleanArea({ x: 0.9, y: -1, w: 0.5, h: 3 }), { x: 0.5, y: 0, w: 0.5, h: 1 });

// a new picture replaces what it shows and keeps the rest
assert.deepEqual(T.mergeTree(tree, { for: sig, picks: { 1: 2, 5: 1 }, seen: [1, 5] }, { picks: { 6: 1 }, seen: [5, 6] }), { for: sig, picks: { 1: 2, 6: 1 }, seen: [1, 5, 6] });
assert.equal(T.mergeTree(tree, { for: sig, picks: { 5: 11 }, seen: [5] }, { picks: { 5: 1 }, seen: [5], unsure: [5] }).picks[5], 11);
assert.deepEqual(T.mergeTree(tree, { for: 'old', picks: { 1: 2 }, seen: [1] }, { picks: { 6: 1 }, seen: [6] }).picks, { 6: 1 });
assert.deepEqual(T.mergeTree(tree, { for: sig, picks: { 1: 2 }, seen: [1] }, { picks: {}, seen: [6] }, true).picks, {});

// a board read again keeps its glyph, another board doesn't
const g = { id: 'g', level: 9 };
assert.deepEqual(T.putBoard([{ id: 'a', glyph: g }], 0, { board: 'a', rot: 1, on: [2] })[0], { id: 'a', rot: 1, on: [2], glyph: g, glyphOk: false });
assert.equal(T.putBoard([{ id: 'a', glyph: g }], 0, { board: 'b', rot: 1, on: [2] })[0].glyph, null);
assert.equal(T.putBoard(null, 4, { board: 'b', rot: 0, on: [] }).length, 5);

// nodes outside the chosen area are not reported as seen
const w = 640, h = 360, px = Buffer.alloc(w * h * 4, 255);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (x * 7 + y * 13) % 50 < 12 ? 230 : 25; px.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3); }
const all = Trees.readTree(px, w, h, tree, 'skills'), half = Trees.readTree(px, w, h, tree, 'skills', { x: 0, y: 0, w: 0.5, h: 1 });
if (all) { assert.ok(half.seen.length < all.seen.length); assert.ok(half.seen.every((i) => all.seen.includes(i))); }

// charms sit where they were captured on the talisman, the others fill the places left
const Charms = require('../src/charmread.js');
const free = Charms.places({});
assert.equal(new Set(Object.values(free).map(String)).size, 7);
const put = Charms.places({ charm1: { point: { x: free.charm3[0] + 0.02, y: free.charm3[1] } }, charm2: {} });
assert.deepEqual(put.charm1, free.charm3);
assert.equal(new Set(Object.values(put).map(String)).size, 7);

console.log('capture target tests passed');
