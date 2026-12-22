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
    ref: it.ref && it.ref.en ? { kind: it.ref.kind === 'unique' ? 'unique' : 'aspect', en: str(it.ref.en, 120), fr: str(it.ref.fr, 120) } : null,
    point: it.point ? { x: num(it.point.x), y: num(it.point.y) } : null,
    at: num(it.at) || Date.now(),
  };
}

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
      return { portrait: picture(id, 'portrait'), items };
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
      if (patch.cls !== undefined) c.cls = str(patch.cls, 16);
      if (patch.stats) { c.stats = {}; for (const [k, v] of Object.entries(patch.stats)) if (/^[a-zA-Z]{3,20}$/.test(k) && num(v) !== null) c.stats[k] = num(v); }
      const bytes = imgBytes(patch.image);
      if (bytes) fs.writeFileSync(path.join(dirOf(id), 'portrait.jpg'), bytes);
      c.updated = now;
      return write(c);
    },
    setItem(id, slot, item, image) {
      if (!safeSlot(slot)) throw new Error('bad slot');
      const c = read(id);
      const f = path.join(dirOf(id), `item-${slot}.jpg`);
      if (item) {
        c.gear[slot] = cleanItem(item);
        const bytes = imgBytes(image);
        if (bytes) fs.writeFileSync(f, bytes);
        else if (image === null) fs.rmSync(f, { force: true });
      } else {
        delete c.gear[slot];
        fs.rmSync(f, { force: true });
      }
      c.updated = Date.now();
      return write(c);
    },
    remove(id) { fs.rmSync(dirOf(id), { recursive: true, force: true }); return true; },
  };
}

module.exports = { open, cleanItem };
