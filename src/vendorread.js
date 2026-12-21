/*
 * Reads a vendor's shop panel from a screenshot (main process): see src/vendorocr.js for the layout.
 *  1. read the left part of the screen (the vendor panel; the player's side on the right is ignored)
 *     and find "New Stock Delivery";
 *  2. read the panel's column alone, so scenery beside it doesn't mix in: "VENDOR" and the name below;
 *  3. zoom in on the box under "New Stock Delivery" and read it as digits only (H:MM:SS).
 */
const { nativeImage } = require('electron');
const VendorOcr = require('./vendorocr.js');
const OCR = require('./ocr.js');

// Grayscale, contrast-stretched copy (helps OCR on the game's coloured, textured panels).
// Returns the image and its one-byte-per-pixel values.
function gray(img) {
  const { width, height } = img.getSize();
  const bmp = Buffer.from(img.toBitmap()); // BGRA
  const g = new Uint8Array(width * height);
  let lo = 255, hi = 0;
  for (let i = 0, j = 0; i < bmp.length; i += 4, j++) {
    const v = Math.round(0.114 * bmp[i] + 0.587 * bmp[i + 1] + 0.299 * bmp[i + 2]);
    g[j] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const k = hi > lo ? 255 / (hi - lo) : 1;
  for (let i = 0, j = 0; i < bmp.length; i += 4, j++) {
    const v = Math.round((g[j] - lo) * k);
    g[j] = v;
    bmp[i] = v; bmp[i + 1] = v; bmp[i + 2] = v;
  }
  return { img: nativeImage.createFromBitmap(bmp, { width, height }), g, width, height };
}

const crop = (img, r) => img.crop({ x: r.x, y: r.y, width: r.w, height: r.h });
const zoom = (img, f) => { const { width, height } = img.getSize(); return img.resize({ width: width * f, height: height * f, quality: 'best' }); };

// The vendor panel hugs the left edge and scales with the screen's height (about a third of it
// wide), so the crop follows the height too; this also keeps wide screens' scenery out.
function leftPart(img) {
  const { width, height } = img.getSize();
  return img.crop({ x: 0, y: 0, width: Math.round(Math.min(width * VendorOcr.LEFT_SHARE, height * 0.5)), height });
}

function preview(img) {
  const left = leftPart(img);
  return (left.getSize().height > 720 ? left.resize({ height: 720, quality: 'good' }) : left).toDataURL();
}

function scaleLine(l, k) {
  const sb = (b) => ({ x0: b.x0 * k, y0: b.y0 * k, x1: b.x1 * k, y1: b.y1 * k });
  l.bbox = sb(l.bbox);
  for (const w of l.words || []) w.bbox = sb(w.bbox);
}

const WORK_HEIGHT = 1200; // the text reads best at about this size, whatever the screen

async function read(img, cacheDir) {
  if (process.env.D4_OCR_DEBUG) require('fs').writeFileSync(`${process.env.D4_OCR_DEBUG}/screen.png`, img.toPNG());
  let left = leftPart(img);
  const k = WORK_HEIGHT / left.getSize().height;
  if (Math.abs(k - 1) > 0.05) left = left.resize({ width: Math.round(left.getSize().width * k), height: WORK_HEIGHT, quality: 'best' });
  const { width, height } = left.getSize();
  const png = left.toPNG();
  // sparse-text reading finds the labels best among the panel's art; a block reading is the backup
  let lines = await OCR.readLines(png, cacheDir, '11');
  let found = VendorOcr.parseScreen(lines, width, height);
  // backups, only while the label hasn't been found: block reading, grayscale, the unscaled crop
  const orig = leftPart(img);
  const tries = [() => png, () => png, () => gray(left).img.toPNG(), () => orig.toPNG(), () => orig.toPNG()];
  const modes = ['11', '6', '11', '6', '11'];
  for (let i = 1; i < tries.length && !found.valueRegions; i++) {
    const more = await OCR.readLines(tries[i](), cacheDir, modes[i]);
    // the unscaled crop's coordinates are mapped back onto the working image
    const k2 = i >= 3 ? height / orig.getSize().height : 1;
    if (k2 !== 1) for (const l of more) scaleLine(l, k2);
    const f2 = VendorOcr.parseScreen(more, width, height);
    if (f2.valueRegions || (!found.name && f2.name)) found = f2;
    lines = lines.concat(more);
  }
  const extra = [];
  if (process.env.D4_OCR_DEBUG) console.log('pass1', JSON.stringify({ name: found.name, panel: found.panelRegion, values: found.valueRegions }));

  if (found.panelRegion) {
    try {
      const p = crop(left, found.panelRegion).toPNG();
      const panelLines = [];
      for (const psm of ['6', '11']) {
        const ls = await OCR.readLines(p, cacheDir, psm);
        if (process.env.D4_OCR_DEBUG) console.log('panel', psm, ls.map((l) => `${l.text}@${Math.round(l.confidence)}`).join(' | '));
        panelLines.push(...ls);
      }
      extra.push(...panelLines);
      const panel = VendorOcr.parsePanel(panelLines);
      if (panel.name) { found.name = panel.name; found.role = null; }
    } catch (e) { console.error('panel OCR failed', e); }
  }

  if (found.valueRegions && found.resetMs == null) {
    for (const r of found.valueRegions) {
      try {
        const f = Math.max(2, Math.min(4, Math.round(120 / r.h)));
        const z = gray(zoom(crop(left, r), f));
        // keep only the digits' box: borders and scenery around it confuse the reader
        const b = VendorOcr.brightBox(z.g, z.width, z.height);
        const png = (b ? z.img.crop({ x: b.x, y: b.y, width: b.w, height: b.h }) : z.img).toPNG();
        if (process.env.D4_OCR_DEBUG) require('fs').writeFileSync(`${process.env.D4_OCR_DEBUG}/value-${r.x}-${r.y}.png`, png);
        const value = await OCR.readValue(png, cacheDir, '0123456789:', b ? '7' : '6');
        if (process.env.D4_OCR_DEBUG) console.log('value pass', JSON.stringify(r), JSON.stringify(value.text));
        const cd = VendorOcr.parseCountdown(value.text);
        if (cd && (found.resetMs == null || cd.text.split(':').length === 3)) { found.resetMs = cd.ms; found.resetText = cd.text; }
        if (cd && cd.text.split(':').length === 3) break; // H:MM:SS, as the game shows it
      } catch (e) { console.error('countdown OCR failed', e); }
    }
  }

  const texts = [...new Set([...extra, ...lines].map((l) => VendorOcr.clean(l.text)).filter((t) => /\p{L}{3}/u.test(t)))].slice(0, 40);
  if (found.resetText && !texts.includes(found.resetText)) texts.unshift(found.resetText);
  const { valueRegion, valueRegions, panelRegion, ...rest } = found;
  return { ...rest, image: preview(img), texts };
}

module.exports = { read, preview };
