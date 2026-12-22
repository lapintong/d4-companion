const assert = require('node:assert/strict');
const { windowEnd } = require('../src/gearcapture.js');

// A 100 px wide picture made of horizontal bands: [height, red, green, blue]
function bands(list) {
  const height = list.reduce((n, b) => n + b[0], 0);
  const px = Buffer.alloc(100 * height * 4, 255);
  let y = 0;
  for (const [h, r, g, b] of list) for (let k = 0; k < h; k++, y++) for (let x = 0; x < 100; x++) { const i = (y * 100 + x) * 4; px[i] = b; px[i + 1] = g; px[i + 2] = r; }
  return { getSize: () => ({ width: 100, height }), toBitmap: () => px };
}
const H = 1440;
const WINDOW = [700, 44, 39, 35], FRAME = [8, 78, 64, 52], CONTROLS = [130, 62, 67, 60], SHADE = [20, 28, 26, 23], BLACK = [30, 6, 6, 6];

// everything is visible: the window stops at the box of controls
assert.deepEqual(windowEnd(bands([WINDOW, FRAME, CONTROLS]), 150, 0, 100, H), { bottom: 708, more: false });
// "Scroll Down": the window ends in black
assert.deepEqual(windowEnd(bands([WINDOW, SHADE, BLACK, CONTROLS]), 150, 0, 100, H), { bottom: 750, more: true });
// no box under the window, or a window that can't be told from it: nothing is cut
assert.equal(windowEnd(bands([WINDOW, FRAME]), 150, 0, 100, H).bottom, null);
assert.equal(windowEnd(bands([[700, 40, 44, 40], CONTROLS]), 150, 0, 100, H).bottom, null);

console.log('gearcapture tests passed');
