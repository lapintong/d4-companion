/*
 * Imported characters (main process): one folder per character in the user data folder, with
 * character.json, the character picture and one picture per captured item. Nothing leaves the PC.
 */
const fs = require('fs');
const path = require('path');

const safeId = (id) => (/^c[a-z0-9]{6,20}$/.test(String(id)) ? String(id) : null);
const safeSlot = (s) => (/^[a-z][a-z0-9]{1,14}$/.test(String(s)) ? String(s) : null);
const str = (s, n) => String(s == null ? '' : s).slice(0, n);
const num = (n) => (Number.isFinite(Number(n)) && n !== null ? Number(n) : null);
const imgBytes = (url) => { const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(url || ''); return m ? Buffer.from(m[1], 'base64') : null; };

const KINDS = ['base', 'affix', 'gem'];
function cleanItem(it) {
  if (!it || typeof it !== 'object') return null;
  return {
    name: str(it.name, 120), lang: it.lang === 'fr' ? 'fr' : 'en', itemPower: num(it.itemPower), rarity: str(it.rarity, 12) || 'common',
    ancestral: !!it.ancestral, type: it.type ? str(it.type, 16) : null, slotKind: it.slotKind ? str(it.slotKind, 10) : null,
    stats: (Array.isArray(it.stats) ? it.stats : []).slice(0, 40).map((s) => ({
      text: str(s.text, 400), key: s.key ? str(s.key, 200) : null, v: (Array.isArray(s.v) ? s.v : []).slice(0, 6).map(num).filter((n) => n !== null),
      range: Array.isArray(s.range) ? s.range.slice(0, 2).map(num) : null, kind: KINDS.includes(s.kind) ? s.kind : 'affix', ga: !!s.ga,
    })),
    power: it.power && it.power.text ? { text: str(it.power.text, 1500), v: (it.power.v || []).slice(0, 12).map(num) } : null,
    ref: it.ref && it.ref.en ? { kind: ['unique', 'charm', 'seal'].includes(it.ref.kind) ? it.ref.kind : 'aspect', en: str(it.ref.en, 120), fr: str(it.ref.fr, 120) } : null,
    point: it.point ? { x: num(it.point.x), y: num(it.point.y) } : null,
    ...(it.charm ? { charm: true, set: whole(it.set, 200), setCount: whole(it.setCount, 9) } : {}),
    at: num(it.at) || Date.now(),
  };
}
const whole = (n, max) => (n !== null && n !== undefined && Number.isInteger(Number(n)) && n >= 0 && n <= max ? Number(n) : null);
const indexes = (a, max) => (Array.isArray(a) ? [...new Set(a.map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n <= max).slice(0, max + 1) : []);
const word = (s) => (/^\w{1,60}$/.test(String(s)) ? String(s) : null);

// Choices made in a skill tree, a mercenary's tree or the season's tree: { node: rank }. `for` names the game data they belong to.
function cleanTree(t) {
  if (!t || typeof t !== 'object') return null;
  const picks = {};
  for (const [k, v] of Object.entries(t.picks || {}).slice(0, 600)) if (/^\d{1,3}$/.test(k) && whole(v, 60)) picks[k] = Number(v);
  return { for: str(t.for, 24), picks, seen: indexes(t.seen, 999) };
}
const PARTS = {
  skills: cleanTree,
  season: cleanTree,
  mercs(m) {
    const out = { hired: word(m && m.hired) };
    for (const [k, v] of Object.entries(m || {}).slice(0, 12)) if (k !== 'hired' && word(k) && k !== '__proto__') out[k] = cleanTree(v);
    return out;
  },
  paragon: (list) => (Array.isArray(list) ? list : []).slice(0, 5).map((b) => (b && word(b.id) ? {
    id: word(b.id), rot: whole(b.rot, 3) || 0, on: indexes(b.on, 440), glyphOk: !!b.glyphOk,
    glyph: b.glyph && word(b.glyph.id) ? { id: word(b.glyph.id), level: whole(b.glyph.level, 200) || 1 } : null,
  } : null)),
  setExtra(e) {
    const out = {};
    for (const [k, v] of Object.entries(e || {}).slice(0, 60)) if (/^\d{1,3}$/.test(k) && Number.isInteger(Number(v)) && Math.abs(v) <= 5) out[k] = Number(v);
    return out;
  },
};

function open(root) {
  const dirOf = (id) => { const s = safeId(id); if (!s) throw new Error('bad character id'); return path.join(root, s); };
  const read = (id) => JSON.parse(fs.readFileSync(path.join(dirOf(id), 'character.json'), 'utf8'));
  function write(c) {
    const f = path.join(dirOf(c.id), 'character.json');
    fs.writeFileSync(`${f}.tmp`, JSON.stringify(c, null, 2)); // whole file or nothing
    fs.renameSync(`${f}.tmp`, f);
    return c;
  }
  const picture = (id, name) => { try { return `data:image/jpeg;base64,${fs.readFileSync(path.join(dirOf(id), `${name}.jpg`)).toString('base64')}`; } catch { return null; } };

  return {
    list() {
      let ids = [];
      try { ids = fs.readdirSync(root).filter(safeId); } catch { return []; }
      return ids.map((id) => { try { return read(id); } catch (e) { console.error('unreadable character', id, e.message); return null; } })
        .filter(Boolean).sort((a, b) => (b.updated || 0) - (a.updated || 0));
    },
    get(id) { return read(id); },
    pictures(id) {
      const c = read(id);
      const items = {};
      for (const slot of Object.keys(c.gear)) items[slot] = picture(id, `item-${slot}`);
      const charms = {};
      for (const slot of Object.keys(c.charms || {})) charms[slot] = picture(id, `charm-${slot}`);
      return { portrait: picture(id, 'portrait'), talisman: picture(id, 'talisman'), items, charms };
    },
    file: (id, name) => path.join(dirOf(id), `${name}.jpg`),
    /** Creates (no id) or updates a character's name, class, stats and picture. Its gear is left alone. */
    save(patch) {
      const now = Date.now();
      const isNew = !patch.id;
      const id = isNew ? `c${now.toString(36)}${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}` : patch.id;
      fs.mkdirSync(dirOf(id), { recursive: true });
      const c = isNew ? { id, created: now, gear: {}, stats: {} } : read(id);
      if (patch.name !== undefined) c.name = str(patch.name, 40).trim();
      if (patch.title !== undefined) c.title = str(patch.title, 60);
      if (patch.cls !== undefined) {
        if (c.cls && c.cls !== patch.cls) { delete c.skills; delete c.paragon; } // they belong to the class
        c.cls = str(patch.cls, 16);
      }
      if (patch.stats) { c.stats = {}; for (const [k, v] of Object.entries(patch.stats)) if (/^[a-zA-Z]{3,20}$/.test(k) && num(v) !== null) c.stats[k] = num(v); }
      const bytes = imgBytes(patch.image);
      if (bytes) fs.writeFileSync(path.join(dirOf(id), 'portrait.jpg'), bytes);
      c.updated = now;
      return write(c);
    },
    /** One part of the character: skills, paragon, setExtra, mercs or season. null removes it. */
    savePart(id, part, value) {
      if (!Object.prototype.hasOwnProperty.call(PARTS, part)) throw new Error('bad part');
      const c = read(id);
      if (value === null) delete c[part]; else c[part] = PARTS[part](value);
      c.updated = Date.now();
      return write(c);
    },
    /** The picture of the talisman page; `talisman` in the character says when it was taken. */
    saveTalisman(id, image) {
      const bytes = imgBytes(image);
      if (!bytes) throw new Error('bad picture');
      const c = read(id);
      fs.writeFileSync(path.join(dirOf(id), 'talisman.jpg'), bytes);
      c.talisman = c.updated = Date.now();
      return write(c);
    },
    /** kind: 'item' (gear) or 'charm' (talisman) */
    setItem(id, slot, item, image, kind = 'item') {
      if (!safeSlot(slot) || !['item', 'charm'].includes(kind)) throw new Error('bad slot');
      const c = read(id);
      const list = kind === 'charm' ? (c.charms = c.charms || {}) : c.gear;
      const f = path.join(dirOf(id), `${kind}-${slot}.jpg`);
      if (item) {
        list[slot] = cleanItem(item);
        const bytes = imgBytes(image);
        if (bytes) fs.writeFileSync(f, bytes);
        else if (image === null) fs.rmSync(f, { force: true });
      } else {
        delete list[slot];
        fs.rmSync(f, { force: true });
      }
      c.updated = Date.now();
      return write(c);
    },
    remove(id) { fs.rmSync(dirOf(id), { recursive: true, force: true }); return true; },
  };
}

module.exports = { open, cleanItem };
