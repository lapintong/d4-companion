// Generates build/icon.png (512x512) with no dependencies:  node build/make-icon.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const N = 512;
const px = Buffer.alloc(N * N * 4);

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const RED = [229, 56, 59];
const EMBER = [255, 159, 67];

function inRoundedSquare(x, y, r) {
  const h = N / 2 - 6;
  const dx = Math.max(Math.abs(x - N / 2) - (h - r), 0);
  const dy = Math.max(Math.abs(y - N / 2) - (h - r), 0);
  return dx * dx + dy * dy <= r * r;
}

for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    if (!inRoundedSquare(x, y, 110)) { px[i + 3] = 0; continue; }
    const cx = x - N / 2, cy = y - N / 2;
    const d = Math.hypot(cx, cy);
    // background: deep violet-black with a soft red glow in the centre
    let c = mix([14, 14, 22], [58, 14, 22], Math.max(0, 1 - d / 300));
    // ring
    if (d > 150 && d < 196) {
      const t = (cy + 196) / 392;
      c = mix(EMBER, RED, t);
      const edge = Math.min(d - 150, 196 - d);
      if (edge < 3) c = mix(c, [14, 14, 22], 1 - edge / 3);
    }
    // flame: circle + pointed top
    const inCircle = Math.hypot(cx, cy - 36) < 72;
    const ty = cy + 128; // 0 at apex, 1 at circle top-ish
    const half = ty >= 0 && ty <= 120 ? 72 * Math.pow(ty / 120, 1.6) : -1;
    const inTip = half >= 0 && Math.abs(cx) <= half;
    if (inCircle || inTip) c = mix([255, 214, 140], EMBER, Math.min(1, Math.max(0, (cy + 128) / 240)));
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
}

// --- minimal PNG encoder ---
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
const raw = Buffer.alloc((N * 4 + 1) * N);
for (let y = 0; y < N; y++) px.copy(raw, y * (N * 4 + 1) + 1, y * N * 4, (y + 1) * N * 4);
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
fs.writeFileSync(path.join(__dirname, 'icon.png'), png);
console.log('wrote build/icon.png', png.length, 'bytes');
