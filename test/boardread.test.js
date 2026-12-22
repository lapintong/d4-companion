// Boards are drawn from the game data, the way the game shows them, then read back.
const assert = require('node:assert/strict');
const Db = require('../src/treedb.js');
const { readBoard } = require('../src/boardread.js');
const { turned } = require('../src/buildstats.js');

const COLOR = { n: [120, 120, 125], m: [70, 100, 190], r: [190, 160, 60], l: [200, 110, 50], s: [170, 60, 50], g: [120, 120, 125] };
function draw(def, rot, on, w, h, box) {
  const px = Buffer.alloc(w * h * 4);
  const put = (x, y, [r, g, b]) => { const i = (y * w + x) * 4; px[i] = b; px[i + 1] = g; px[i + 2] = r; px[i + 3] = 255; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(x, y, [22, 20, 20]);
  for (let k = 0; k <= box.side; k++) for (let t = -2; t <= 2; t++) for (const [x, y] of [[box.x + k, box.y + t], [box.x + k, box.y + box.side + t], [box.x + t, box.y + k], [box.x + box.side + t, box.y + k]]) put(x, y, [190, 40, 25]);
  const p = box.side / 21;
  for (const [k, id] of Object.entries(def.cells)) {
    const c = turned(Number(k), rot), lit = on.has(Number(k));
    const cx = box.x + ((c % 21) + 0.5) * p, cy = box.y + (Math.floor(c / 21) + 0.5) * p;
    for (let y = Math.round(cy - p * 0.45); y < cy + p * 0.45; y++) for (let x = Math.round(cx - p * 0.45); x < cx + p * 0.45; x++) {
      const d = Math.hypot(x - cx, y - cy) / p;
      if (d < 0.3) put(x, y, COLOR[Db.NODES[id].r].map((v) => Math.min(255, v * (lit ? 1.25 : 0.6)))); else if (lit && d > 0.33 && d < 0.43) put(x, y, [200, 30, 25]);
    }
  }
  return px;
}

for (const [cls, k, rot, w, h, box] of [['sorcerer', 3, 2, 1920, 1080, { x: 640, y: 180, side: 720 }], ['barbarian', 5, 1, 2560, 1440, { x: 853, y: 251, side: 957 }]]) {
  const boards = Db.CLASSES[cls].boards, def = boards[k];
  const on = new Set(Object.keys(def.cells).map(Number).filter((c) => (c % 21) + Math.floor(c / 21) < 20));
  const r = readBoard(draw(def, rot, on, w, h, box), w, h, boards, Db.NODES);
  assert.ok(r, `${cls}: board found`);
  assert.equal(r.board, def.id);
  assert.equal(r.rot, rot);
  assert.deepEqual(r.on, [...on].sort((a, b) => a - b));
}
// two whole boards on screen: the centred one is read; and a board can be read as the one the player names
{
  const boards = Db.CLASSES.sorcerer.boards, cells = (d) => new Set(Object.keys(d.cells).map(Number).slice(0, 40));
  const w = 1920, h = 1080, mid = { x: 750, y: 330, side: 420 }, left = { x: 330, y: 330, side: 420 };
  const px = draw(boards[2], 1, cells(boards[2]), w, h, mid), other = draw(boards[5], 0, cells(boards[5]), w, h, left);
  for (let y = 0; y < h; y++) other.copy(px, y * w * 4, y * w * 4, (y * w + left.x + left.side - 3) * 4);
  assert.equal(readBoard(px, w, h, boards, Db.NODES).board, boards[2].id);
  assert.deepEqual([readBoard(px, w, h, [boards[5]], Db.NODES, { frame: left, sure: true }).rot, readBoard(px, w, h, [boards[7]], Db.NODES, { frame: left, sure: true })], [0, null]);
}
assert.equal(readBoard(Buffer.alloc(1280 * 720 * 4), 1280, 720, Db.CLASSES.rogue.boards, Db.NODES), null);
console.log('board reader tests passed');
