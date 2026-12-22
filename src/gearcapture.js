/*
 * Reads the character screen and item tooltips from a Diablo IV screenshot (main process).
 *
 * The interface scales with the screen's height, so every distance here is a share of it. The character
 * panel is against the right edge of the screen; an equipped item's tooltip opens just left of the item.
 *  - readCharacter: crops the character part of the panel, then reads its name and main stats;
 *  - readItem: looks left of the mouse for the "Item Power" line, crops the tooltip around it, and reads
 *    it again enlarged, noting the bullet in front of each line (see itemread.js for what they mean).
 *    Only the item's own window counts: the grey box of controls under it (Unequip, Link, Unmark Item) is
 *    cut off. When there is more to scroll to, the window fades to black at its bottom, behind "Scroll Down".
 */
const fs = require('fs');
const { nativeImage } = require('electron');
const OCR = require('./ocr.js');
const R = require('./itemread.js');
const Charms = require('./charmread.js');

const PANEL = { w: 0.642, top: 0, h: 0.62 }; // character part of the panel: name, stats, worn items
const TIP = { left: 0.024, right: 0.322, above: 0.16 }; // tooltip around the start of its item power line
const DEBUG = process.env.D4_OCR_DEBUG;
const debug = (name, img) => { if (DEBUG) fs.writeFileSync(`${DEBUG}/${name}.png`, img.toPNG()); };

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
function cropTo(img, x0, y0, x1, y1) {
  const { width, height } = img.getSize();
  const a = Math.round(clamp(x0, 0, width - 2)), b = Math.round(clamp(y0, 0, height - 2));
  const c = Math.round(clamp(x1, a + 2, width)), d = Math.round(clamp(y1, b + 2, height));
  return { img: img.crop({ x: a, y: b, width: c - a, height: d - b }), x: a, y: b };
}

// Coloured text on a dark, textured panel -> dark text on white. The brightest colour channel is used so
// that orange, blue and red text come out as clear as white text.
// `green`: the panel is bright green (set charms), so green is left out.
function ink(img, scale, green = false) {
  const s = img.getSize();
  const big = scale === 1 ? img : img.resize({ width: Math.round(s.width * scale), height: Math.round(s.height * scale), quality: 'best' });
  const { width, height } = big.getSize();
  const px = Buffer.from(big.toBitmap()); // BGRA
  const bright = new Uint8Array(width * height);
  const colour = new Int16Array(width * height); // red minus blue: > 0 for orange marks
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const v = green ? Math.max(px[i], px[i + 2]) : Math.max(px[i], px[i + 1], px[i + 2]);
    bright[j] = v;
    colour[j] = px[i + 2] - px[i];
    const out = 255 - clamp(Math.round((v - (green ? 95 : 70)) * 1.7), 0, 255); // the panel's texture stays under 70
    px[i] = out; px[i + 1] = out; px[i + 2] = out; px[i + 3] = 255;
  }
  return { img: nativeImage.createFromBitmap(px, { width, height }), bright, colour, width, height };
}

const jpeg = (img, maxH) => {
  const { height } = img.getSize();
  const out = maxH && height > maxH ? img.resize({ height: maxH, quality: 'best' }) : img;
  return `data:image/jpeg;base64,${out.toJPEG(88).toString('base64')}`;
};

// ---- character screen ----
function panelBox(img) {
  const { width, height } = img.getSize();
  return { x: width - PANEL.w * height, y: 0, w: PANEL.w * height, h: PANEL.h * height };
}

const STAT_WORDS = [['strength', /strength|^force/], ['intelligence', /intelligence/], ['willpower', /willpower|volonte/], ['dexterity', /dexterity|dexterite/], ['toughness', /toughness|robustesse|resistance globale/], ['weaponDamage', /weapon damage|degats (de l'|d')arme|degats des armes|puissance d'attaque/]];

/** lines of the panel's left column -> { names (candidates), title, stats }. Coordinates are shares of the panel's width. */
function parseCharacter(lines, width) {
  const ls = lines.map((l) => ({ ...l, p: R.plain(l.text) })).sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const stats = {};
  const value = (t) => { const m = t.replace(/[oO]/g, '0').match(/\d[\d.,\s\u00a0\u202f]*/); return m ? Number(m[0].replace(/\D/g, '')) : null; };
  for (const [id, re] of STAT_WORDS) {
    const l = ls.find((x) => re.test(x.p.replace(/^[^a-z]+/, '')));
    if (!l) continue;
    // the number is on the same row, or on the row below (Weapon Damage, Toughness)
    const h = l.bbox.y1 - l.bbox.y0;
    const after = l.text.slice(l.text.search(/\p{L}{4}/u));
    const near = /\d/.test(after) ? { text: after } : ls.find((x) => x !== l && /\d/.test(x.text) && !/[a-z]{4}/.test(x.p) && x.bbox.y0 > l.bbox.y0 - h * 0.6 && x.bbox.y0 < l.bbox.y1 + 1.2 * h);
    // a row with only a number has an icon on its left, which can read as a digit
    const inner = near && near.words && !/[a-z]{4}/.test(near.p || '') ? near.words.filter((w) => w.x1 > 0.13 * width && w.x0 > 0.09 * width).map((w) => w.text).join(' ') : '';
    const n = near && value(inner || near.text);
    if (n) stats[id] = n;
  }
  // the name (capitals) is the first line of the column; the title is under it
  const head = ls.filter((l) => l.bbox.y0 > 0.1 * width && l.bbox.y1 < 0.24 * width);
  const names = head.flatMap((l) => nameIn(l.text));
  const title = head.map((l) => l.text.replace(/[^\p{L}\p{M}' -]/gu, ' ').split(/\s+/).filter((w) => /^(\p{Lu}?[\p{Ll}'-]{3,}|\p{Lu}\p{Ll}{2}|of|the|de|du|des|la|le)$/u.test(w)).join(' ')).find((t) => /^\p{Lu}\p{Ll}{2}/u.test(t)) || '';
  return { names, title, stats };
}
const nameIn = (t) => (t.match(/[\p{Lu}\p{N}]{3,}/gu) || []).filter((w) => /\p{L}{3}/u.test(w));

const areaOf = (img, a) => { const { width, height } = img.getSize(); return cropTo(img, a.x * width, a.y * height, (a.x + a.w) * width, (a.y + a.h) * height).img; };
/** Is most of the character panel inside the area? */
function holdsPanel(img, area) {
  if (!area) return true;
  const b = panelBox(img), { width, height } = img.getSize();
  const over = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)) / (b1 - b0);
  return over(area.x * width, (area.x + area.w) * width, b.x, b.x + b.w) * over(area.y * height, (area.y + area.h) * height, b.y, b.y + b.h) >= 0.6;
}
/** The talisman page is a picture only: it has no text to read, its pieces are read one by one. */
function readTalisman(img, area = null) {
  if (!holdsPanel(img, area)) return { found: false, image: jpeg(areaOf(img, area), 900) };
  const b = panelBox(img);
  return { found: true, image: jpeg(cropTo(img, b.x, b.y, b.x + b.w, b.y + b.h).img, 900) };
}

/** area: the part of the screen the player framed, as shares of it. The panel is always read at its usual place. */
async function readCharacter(img, cache, area = null) {
  const b = panelBox(img);
  if (!holdsPanel(img, area)) return { name: '', title: '', stats: {}, found: false, image: jpeg(areaOf(img, area), 900) };
  const panel = cropTo(img, b.x, b.y, b.x + b.w, b.y + b.h).img;
  debug('panel', panel);
  const W = panel.getSize().width;
  const col = cropTo(panel, 0.035 * W, 0.09 * W, 0.335 * W, 0.97 * W);
  const k = clamp(700 / col.img.getSize().width, 1, 4);
  const big = ink(col.img, k);
  debug('panel-text', big.img);
  let best = null;
  for (const psm of ['6', '11']) {
    const lines = (await OCR.readLines(big.img.toPNG(), cache, psm)).map((l) => ({
      text: l.text, confidence: l.confidence, words: l.words.map((w) => ({ text: w.text, x0: w.bbox.x0 / k + col.x, x1: w.bbox.x1 / k + col.x })),
      bbox: { x0: l.bbox.x0 / k + col.x, x1: l.bbox.x1 / k + col.x, y0: l.bbox.y0 / k + col.y, y1: l.bbox.y1 / k + col.y },
    }));
    if (DEBUG) console.log('panel', psm, lines.map((l) => `${Math.round(l.bbox.y0)}:${l.text}`).join(' | '));
    const c = parseCharacter(lines, W);
    if (!best) best = c;
    else best = { names: [...best.names, ...c.names], title: best.title || c.title, stats: { ...c.stats, ...best.stats } };
  }
  // one more look at the name alone: it is what matters most
  try {
    const n = ink(cropTo(panel, 0.04 * W, 0.128 * W, 0.32 * W, 0.182 * W).img, k * 1.3);
    debug('panel-name', n.img);
    const [l] = await OCR.readLines(n.img.toPNG(), cache, '7');
    if (DEBUG) console.log('name', l && l.text, l && l.confidence);
    if (l) best.names.push(...nameIn(l.text));
  } catch (e) { console.error('name OCR failed', e); }
  // the reading seen most often, then the longest
  const count = (n) => best.names.filter((x) => x === n).length;
  const name = [...best.names].sort((x, y) => count(y) - count(x) || y.length - x.length)[0] || '';
  return { name: R.titleCase(name), title: best.title, stats: best.stats, found: Object.keys(best.stats).length > 0, image: jpeg(panel, 900) };
}

// ---- item tooltip ----
/** Describes the mark in the bullet column beside a text line: size in line heights, and its kind. */
function bulletAt(im, x0, x1, y0, y1, lineH) {
  let minX = Infinity, maxX = -1, minY = Infinity, maxY = -1, n = 0, warm = 0;
  for (let y = Math.max(0, y0); y < Math.min(im.height, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(im.width, x1); x++) {
      const j = y * im.width + x;
      if (im.bright[j] < 105) continue;
      n++;
      if (im.colour[j] > 90) warm++;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  if (n < 0.012 * lineH * lineH) return null;
  const w = (maxX - minX + 1) / lineH, h = (maxY - minY + 1) / lineH;
  if (h > 1.9 || h < 0.15 || w < 0.1) return null; // a frame or a rule, not a bullet
  return { w: +w.toFixed(2), h: +h.toFixed(2), warm: warm / n > 0.5, big: Math.min(w, h) > 0.5, gem: Math.min(w, h) > 1 };
}

const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/**
 * Where the item's window ends, and whether it has more to scroll to. Rows are told apart by their median
 * colour, which text doesn't change: the window is brownish (more red than green), the box of controls
 * under it is a greenish grey, and a window that scrolls ends in black.
 * from: a row well inside the window; x0, x1: its columns. -> { bottom (null when not found), more }
 */
function windowEnd(img, from, x0, x1, H) {
  const { width, height } = img.getSize();
  const px = img.toBitmap(); // BGRA
  const a = Math.round(clamp(x0, 0, width - 2)), b = Math.round(clamp(x1, a + 1, width));
  const mid = (list) => { list.sort((p, q) => p - q); return list[list.length >> 1]; };
  const row = (y) => {
    const r = [], g = [], bl = [];
    for (let x = a; x < b; x += 2) { const i = (y * width + x) * 4; bl.push(px[i]); g.push(px[i + 1]); r.push(px[i + 2]); }
    const c = { r: mid(r), g: mid(g), b: mid(bl) };
    c.max = Math.max(c.r, c.g, c.b);
    return c;
  };
  let cool = (c) => c.g >= c.r - 1 && c.max > 15;
  const start = Math.round(clamp(from, 0, height - 1));
  // a window that is itself greenish can't be told from the box under it
  let own = 0;
  const probe = Math.round(0.04 * H);
  for (let y = start; y < Math.min(height, start + probe); y++) if (cool(row(y))) own++;
  let green = false;
  if (own > probe / 3) {
    // a set charm's window is bright green, and the box under it has no colour at all
    const mid0 = row(start + (probe >> 1));
    if (mid0.g - Math.min(mid0.r, mid0.b) < 45) return { bottom: null, more: false };
    green = true;
    cool = (c) => c.max - Math.min(c.r, c.g, c.b) < 22 && c.max > 40;
  }
  let run = 0, dark = 0, black = 0;
  for (let y = start; y < height; y++) {
    const c = row(y);
    if (c.max <= 12) dark++; else dark = 0;
    if (dark > black) black = dark;
    run = cool(c) ? run + 1 : 0;
    // the box's frame and highlights are thinner than this
    if (run >= 0.014 * H) return { bottom: y - run + 1, more: black >= 0.01 * H, ...(green && { green }) };
  }
  return { bottom: null, more: false };
}

async function findPowerLine(region, scale, cache) {
  const im = ink(region.img, scale);
  debug('search', im.img);
  for (const psm of ['11', '6', '4']) {
    const lines = await OCR.readLines(im.img.toPNG(), cache, psm);
    if (DEBUG) console.log('search', psm, lines.map((l) => l.text).join(' | '));
    // a line that touches the region's left edge belongs to a tooltip that is cut there
    const hits = lines.filter((l) => R.isPowerLine(l.text) && (region.x === 0 || l.bbox.x0 / scale > 6));
    if (!hits.length) continue;
    // several tooltips (an item compared with the worn one): the closest to the mouse, i.e. the rightmost
    const hit = hits.sort((a, b) => b.bbox.x0 - a.bbox.x0)[0];
    const w = (hit.words || []).find((x) => /\d{2}/.test(x.text)) || hit;
    return { x: region.x + w.bbox.x0 / scale, y: region.y + hit.bbox.y0 / scale };
  }
  return null;
}

/**
 * cursor: mouse position in the image's pixels, or null.
 * area: the part of the screen to look in, as shares of it; without it, the usual places are tried.
 * rest: { item, at } of the first capture when this one shows the bottom of the same tooltip, scrolled.
 */
async function readItem(img, cursor, cache, rest = null, area = null) {
  debug('screen', img);
  const { width, height: H } = img.getSize();
  const inPanel = cursor && cursor.x > width - PANEL.w * H && cursor.y < PANEL.h * H;
  const areas = [];
  const within = area ? { x0: area.x * width, y0: area.y * H, x1: (area.x + area.w) * width, y1: (area.y + area.h) * H } : { x0: 0, y0: 0, x1: width, y1: H };
  const look = (x0, x1) => { const a = Math.max(x0, within.x0), b = Math.min(x1, within.x1); if (b - a > 0.05 * H) areas.push(cropTo(img, a, within.y0, b, within.y1)); };
  if (inPanel) look(cursor.x - 0.46 * H, cursor.x - 0.015 * H);
  if (area) look(0, width); else look(width - 1.25 * H, width);
  let at = null;
  for (const a of areas) { at = await findPowerLine(a, clamp(1700 / H, 1, 2.2), cache); if (at) break; }
  // scrolled: the top of the tooltip may be out of sight, but the window hasn't moved
  const known = rest && rest.at && Math.abs(rest.at.H - H) < 2 ? rest : null;
  const headless = !!known && (!at || Math.abs(at.x - known.at.x) > 0.03 * H);
  if (headless) at = known.at;
  if (!at) return { item: null, image: jpeg(areas[0].img, 900) };

  const tip = cropTo(img, at.x - TIP.left * H, at.y - TIP.above * H, at.x + TIP.right * H, H);
  debug('tip', tip.img);
  const textX = at.x - tip.x; // where the name, type and item power start
  const scale = clamp(2900 / H, 1.2, 3.2);
  const end = windowEnd(tip.img, at.y - tip.y + 0.1 * H, textX - 0.005 * H, textX + 0.3 * H, H);
  if (DEBUG) console.log('window end', end, 'of', tip.img.getSize().height);
  const shown = end.bottom ? cropTo(tip.img, 0, 0, tip.img.getSize().width, end.bottom).img : tip.img;
  const full = ink(shown, scale);
  // on bright green, white stats are read without the green; the name and set bonuses are green themselves
  const im = end.green ? ink(shown, scale, true) : full;
  // The bullets sit between textX and the indented stats: they are measured, then wiped so that OCR
  // doesn't turn them into letters. Item name, type and power start at textX and are read separately.
  debug('tip-text', im.img);
  const cut = headless ? 0 : (at.y - tip.y + 0.022 * H) * scale;
  const head = cropTo(full.img, 0, 0, (textX + 0.235 * H) * scale, cut); // the item's picture is on the right
  const bodyX = (textX + 0.0145 * H) * scale;
  const headLines = headless ? [] : await OCR.readLines(head.img.toPNG(), cache, '6');
  // two readings of the stats: with their indent cut off (cleanest), and whole for the base values
  const whole = await OCR.readLines(cropTo(full.img, 0, cut, im.width, im.height).img.toPNG(), cache, '6');
  const inner = await OCR.readLines(cropTo(im.img, bodyX, cut, im.width, im.height).img.toPNG(), cache, '6');
  const shift = (l, dx, dy) => ({ text: l.text, confidence: l.confidence, bbox: { x0: l.bbox.x0 + dx, x1: l.bbox.x1 + dx, y0: l.bbox.y0 + dy, y1: l.bbox.y1 + dy } });
  const lineH = median(inner.map((l) => l.bbox.y1 - l.bbox.y0).concat(0.022 * H * scale)) || 0.022 * H * scale;
  const rows = [];
  for (const l0 of inner) {
    const l = shift(l0, bodyX, cut);
    const mid = (l.bbox.y0 + l.bbox.y1) / 2;
    const off = (x) => Math.abs((x.bbox.y0 + x.bbox.y1) / 2 - mid);
    const w = whole.map((x) => shift(x, 0, cut)).filter((x) => off(x) < 0.6 * lineH).sort((p, q) => off(p) - off(q))[0];
    // base values ("1,838 Damage Per Second") start at the left edge: the cut-off copy lost their first digits
    const flush = w && R.isBase(w.text);
    const icon = flush ? null : bulletAt(im, Math.round((textX - 0.004 * H) * scale), Math.round(bodyX - 0.001 * H * scale), Math.round(l.bbox.y0 - 0.15 * lineH), Math.round(l.bbox.y0 + 1.1 * lineH), lineH);
    rows.push({ text: flush ? w.text : l.text, bbox: l.bbox, icon });
  }
  // under "Scroll Down" and its shade, lines are dimmed or half hidden: the next capture shows them whole
  if (end.more) while (rows.length && (rows[rows.length - 1].bbox.y0 + rows[rows.length - 1].bbox.y1) / 2 > (end.bottom - 0.036 * H) * scale) rows.pop();
  // requirements, sell value and durability are against the right edge, whatever the game's language
  for (let i = rows.length - 1; i > 0 && rows[i].bbox.x0 > bodyX + 0.07 * H * scale && !rows[i].icon; i--) rows[i].aside = true;
  if (DEBUG) for (const r of rows) console.log(Math.round(r.bbox.y0), JSON.stringify(r.icon), r.text);
  if (DEBUG) console.log('head', headLines.map((l) => l.text).join(' | '));
  const charm = headless ? known.item.charm : headLines.some((l) => Charms.isCharmHead(l.text));
  // a seal names sets inside its own stats
  const seal = charm && (headless ? known.item.type === 'seal' : /\b(seal|sceau)\b/i.test(headLines.map((l) => l.text).join(' ')));
  const part = charm && !seal ? Charms.splitSet(rows) : { rows };
  if (charm && !seal) { const all = Charms.splitSet(whole); part.count = all.count; part.set = part.set ?? all.set; }
  const item = R.parseTooltip([...headLines.map((l) => ({ text: l.text, bbox: l.bbox })), ...part.rows], headless ? { known: known.item } : {});
  if (item && charm) {
    // the name is some of the lines above the type: what lies higher (the game's own titles) is left out
    const type = headLines.findIndex((l) => Charms.isCharmHead(l.text));
    const names = headless ? [] : headLines.slice(0, Math.max(1, type)).flatMap((_l, i, a) => a.slice(i).map((_x, j) => a.slice(i, i + j + 1).map((l) => l.text).join(' ')));
    const id = names.map((n) => Charms.identify(n)).filter((x) => x && (part.set == null || x.set == null || x.set === part.set)).sort((p, q) => q.score - p.score)[0] || null;
    Object.assign(item, { charm: true, set: id && id.set != null ? id.set : part.set ?? null, setCount: part.count, type: (id && id.kind) || (/seal|sceau/i.test(headLines.map((l) => l.text).join(' ')) ? 'seal' : 'charm'), slotKind: null });
    if (id) { item.ref = { kind: 'charm', en: id.en, fr: id.fr }; item.name = id[item.lang === 'fr' ? 'fr' : 'en']; }
  }
  if (item && end.more) item.truncated = true;
  const ends = rows.filter((r) => r.aside || R.isFooter(r.text));
  const last = ends[ends.length - 1] || rows[rows.length - 1];
  const lastY = last ? last.bbox.y1 / scale + 0.012 * H : tip.img.getSize().height;
  const image = cropTo(tip.img, 0, 0, tip.img.getSize().width, lastY).img;
  return { item, image: jpeg(image), at: { x: at.x, y: at.y, H }, panel: inPanel ? slotPoint(cursor, width, H) : null };
}

// Mouse position as shares of the character picture: where the item is worn.
function slotPoint(cursor, width, H) {
  return { x: clamp((cursor.x - (width - PANEL.w * H)) / (PANEL.w * H), 0, 1), y: clamp(cursor.y / (PANEL.h * H), 0, 1) };
}

module.exports = { readCharacter, readTalisman, readItem, parseCharacter, windowEnd, PANEL, cropTo, ink, jpeg, areaOf, debug };
