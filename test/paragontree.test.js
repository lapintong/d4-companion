const assert = require('node:assert/strict');
const Db = require('../src/treedb.js');
const B = require('../src/buildstats.js');
const P = require('../src/paragontree.js');

for (const [cls, C] of Object.entries(Db.CLASSES)) {
  // a tree built the way a player does: every board is attached to a gate, turned as they like
  const pos = [[0, 0], [0, -1], [1, -1], [0, -2], [-1, -2]], rots = [0, 1, 2, 3, 1];
  let boards = pos.map((_p, i) => ({ id: C.boards[i].id, rot: rots[i], on: [], glyph: null }));
  assert.ok(P.valid(cls, boards, pos), cls);
  const start = P.startOf(cls, boards);
  assert.equal(P.at(start)[0], 0);
  // buying the socket of each board opens the way to it
  boards = P.toggle(cls, boards, pos, P.id(0, P.gate(cls, boards[0], 0)));
  for (const i of [1, 2, 3, 4]) {
    const s = P.id(i, B.socketOf(C.boards[i]));
    const need = P.way(cls, boards, pos, s);
    assert.equal(need[need.length - 1], s);
    const before = boards.reduce((n, b) => n + b.on.length, 0);
    boards = P.toggle(cls, boards, pos, s);
    assert.equal(boards.reduce((n, b) => n + b.on.length, 0), before + need.length);
  }
  assert.deepEqual(P.loose(cls, boards, pos), []);
  // the layout is found again from the open gates alone
  const got = P.arrange(cls, boards);
  assert.ok(P.valid(cls, boards, got.pos), cls);
  if (!got.unsure) assert.deepEqual(got.pos, pos, cls);
  assert.deepEqual(P.loose(cls, boards, got.pos), [], `${cls}: everything stays connected`);

  // closing the first gate takes off all that was behind it
  const cut = P.toggle(cls, boards, pos, P.id(0, P.gate(cls, boards[0], 0)));
  assert.deepEqual(cut.slice(1).map((b) => b.on.length), [0, 0, 0, 0]);
  assert.equal(P.toggle(cls, boards, pos, start), boards, 'the start stays');

  // moving: never where a board would be cut off, and the first one stays
  assert.deepEqual(P.spots(cls, boards, pos, 0), []);
  for (const o of P.spots(cls, boards, pos, 4)) assert.ok(P.valid(cls, boards, o.pos));
  assert.ok(P.spots(cls, boards, pos, 4).some((o) => o.swap === 3));
  assert.ok(!P.spots(cls, boards, pos, 1).some((o) => o.swap === null), 'the others hang on this board');
}
assert.equal(P.valid('rogue', [{ id: Db.CLASSES.rogue.boards[0].id, rot: 0, on: [] }, { id: Db.CLASSES.rogue.boards[1].id, rot: 0, on: [] }], [[0, 0], [1, 0]]), false, 'the starting board has one gate');
console.log('paragon tree tests passed');
