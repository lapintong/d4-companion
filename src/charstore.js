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
// Kept screenshots of the trees and boards: what they show, and where it is on them. The simulators take icons from them.
const SHOT_KEY = /^(skills|stats|season|board-[0-4]|merc-\w{1,40})$/;
const MAX_SHOTS = 8;
function cleanMap(m) {
  const out = {};
  for (const k of ['x', 'y', 'kx', 'ky', 'k', 'side']) if (m && num(m[k]) !== null) out[k] = num(m[k]);
  return { ...out, rot: whole(m && m.rot, 3) || 0, board: word(m && m.board), roots: indexes(m && m.roots, 999), on: indexes(m && m.on, 999) };
}

function once(list) {
  const boards = new Set(), glyphs = new Set();
  return list.map((b) => {
    if (!b || boards.has(b.id)) return null;
    boards.add(b.id);
    if (!b.glyph) return b;
    if (glyphs.has(b.glyph.id)) return { ...b, glyph: null, glyphOk: false };
    glyphs.add(b.glyph.id);
    return b;
  });
}
function cleanCharms(list) {
  const out = {};
  for (const s of ['seal', 'charm1', 'charm2', 'charm3', 'charm4', 'charm5', 'charm6']) { const it = list && cleanItem(list[s]); if (it) out[s] = it; }
  return out;
}
// The game's stats panel (sheetstats.js): { row's name: { v, pct, sec } }
function cleanSheet(s) {
  const rows = {};
  for (const [k, r] of Object.entries((s && s.rows) || {}).slice(0, 150)) {
    if (/^[\p{L}][\p{L}\p{M}'’ -]{2,59}$/u.test(k) && k !== 'constructor' && r && num(r.v) !== null && ['core', 'resist', 'offense', 'defense', 'utility'].includes(r.sec)) rows[k] = { v: num(r.v), pct: !!r.pct, sec: r.sec };
  }
  return { at: num(s && s.at) || Date.now(), rows };
}
// What a filmed fight gave (fight.js), without the readings themselves
function cleanFight(f) {
  const n = (v) => { const x = num(v); return x !== null && x >= 0 && x < 1e21 ? x : null; };
  const hit = (h) => (h && n(h.t) !== null && n(h.v) ? { t: n(h.t), v: n(h.v) } : null);
  const { bar, found, read } = f || {};
  return {
    at: num(f && f.at) || Date.now(), secs: n(f && f.secs) || 0,
    bar: bar && ['from', 'to', 'start', 'end'].every((k) => n(bar[k]) !== null) ? { from: n(bar.from), to: n(bar.to), start: n(bar.start), end: n(bar.end) } : null,
    life: n(f && f.life) || null, mine: !!(f && f.mine),
    found: found && n(found.life) ? { life: n(found.life), low: n(found.low), high: n(found.high), from: (Array.isArray(found.from) ? found.from : []).slice(0, 12).map((h) => { const x = hit(h); return x && { ...x, d: n(h.d) }; }).filter(Boolean) } : null,
    read: { n: whole(read && read.n, 1e6) || 0, sum: n(read && read.sum) || 0 },
    top: (Array.isArray(f && f.top) ? f.top : []).slice(0, 10).map((h) => { const x = hit(h); return x && /^[\d.,]{1,6}[kMBT]$/.test(h.text) ? { ...x, text: h.text } : null; }).filter(Boolean),
  };
}
const PARTS = {
  sheet: cleanSheet,
  fight: cleanFight,
  skills: cleanTree,
  season: cleanTree,
  mercs(m) {
    const out = { hired: word(m && m.hired) };
    const s = m && m.second; // the reinforcement: another mercenary, for one skill
    if (s && word(s.id) && s.id !== out.hired) out.second = { id: word(s.id), skill: s.skill ? str(s.skill, 60) : null, when: word(s.when), cast: s.cast ? str(s.cast, 60) : null };
    for (const [k, v] of Object.entries(m || {}).slice(0, 12)) if (k !== 'hired' && k !== 'second' && word(k) && k !== '__proto__') out[k] = cleanTree(v);
    return out;
  },
  // a board and a glyph can only be used once
  paragon: (list) => once((Array.isArray(list) ? list : []).slice(0, 5).map((b) => (b && word(b.id) ? {
    id: word(b.id), rot: whole(b.rot, 3) || 0, on: indexes(b.on, 440), glyphOk: !!b.glyphOk,
    glyph: b.glyph && word(b.glyph.id) ? { id: word(b.glyph.id), level: whole(b.glyph.level, 200) || 1 } : null,
  } : null))),
  skillTree: cleanTree, // the skill tree as it was captured
  mercTrees: (t) => Object.fromEntries(Object.entries(t || {}).slice(0, 12).filter(([k]) => word(k) && k !== '__proto__').map(([k, v]) => [k, cleanTree(v)]).filter(([, v]) => v)), // the mercenaries' trees as they were captured
  // where each Paragon board sits in the whole tree, in boards
  paragonTree: (t) => ({ pos: Array.from({ length: 5 }, (_x, i) => { const p = ((t && t.pos) || [])[i]; return Array.isArray(p) && p.length === 2 && p.every((n) => Number.isInteger(n) && Math.abs(n) <= 9) ? [...p] : null; }) }),
  // the whole talisman at once, and the talisman as it was captured
  charms: cleanCharms,
  talismanSim: (t) => ({ charms: cleanCharms(t && t.charms) }),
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

  /** shot: { key, clear } forgets the pictures of this part, { key, image, seen, map, fresh } adds one. */
  function keepShot(c, shot) {
    const key = String(shot && shot.key);
    if (!SHOT_KEY.test(key)) return;
    const file = (n) => path.join(dirOf(c.id), `shot-${key}-${n}.jpg`);
    const all = (c.shots = c.shots || {});
    let list = Array.isArray(all[key]) ? all[key] : [];
    const drop = (s) => fs.rmSync(file(s.n), { force: true });
    if (shot.clear || shot.fresh) { list.forEach(drop); list = []; }
    const bytes = imgBytes(shot.image);
    if (bytes) {
      const next = { n: Math.max(0, ...list.map((s) => s.n)) + 1, at: Date.now(), seen: indexes(shot.seen, 999), map: cleanMap(shot.map) };
      // an older picture goes only when the new one shows everything it shows
      const one = key.startsWith('board-');
      const gone = (s) => one || s.seen.every((i) => next.seen.includes(i));
      list.filter(gone).forEach(drop);
      list = [...list.filter((s) => !gone(s)), next];
      while (list.length > MAX_SHOTS) drop(list.shift());
      fs.writeFileSync(file(next.n), bytes);
    }
    else if (shot.map && list.length) list[list.length - 1].map = cleanMap(shot.map); // the same picture, better understood
    if (list.length) all[key] = list; else delete all[key];
  }
  /** Two boards change places: so do their pictures. */
  function swapShots(c, a, b) {
    const all = c.shots || {}, [ka, kb] = [`board-${a}`, `board-${b}`], dir = dirOf(c.id);
    const lists = [all[ka] || [], all[kb] || []];
    const file = (key, n, end = '') => path.join(dir, `shot-${key}-${n}.jpg${end}`);
    const move = (from, to) => { if (fs.existsSync(from)) fs.renameSync(from, to); };
    for (const s of lists[0]) move(file(ka, s.n), file(ka, s.n, '.tmp'));
    for (const s of lists[1]) move(file(kb, s.n), file(ka, s.n));
    for (const s of lists[0]) move(file(ka, s.n, '.tmp'), file(kb, s.n));
    c.shots = { ...all, [ka]: lists[1], [kb]: lists[0] };
    for (const k of [ka, kb]) if (!c.shots[k].length) delete c.shots[k];
  }

  // The trees and boards belong to the class: they wait, with their pictures, until the character takes that class again.
  const OF_CLASS = ['sheet', 'skills', 'skillTree', 'paragon', 'paragonTree'];
  const CLASS_SHOTS = ['stats', 'skills', 'board-0', 'board-1', 'board-2', 'board-3', 'board-4'];
  const moveShots = (id, list, key, from, to) => { for (const s of list) { const f = path.join(dirOf(id), `${from}${key}-${s.n}.jpg`); if (fs.existsSync(f)) fs.renameSync(f, path.join(dirOf(id), `${to}${key}-${s.n}.jpg`)); } };
  function setAside(c, cls) {
    const out = { shots: {} };
    for (const k of OF_CLASS) if (c[k] !== undefined) { out[k] = c[k]; delete c[k]; }
    for (const k of CLASS_SHOTS) if (c.shots && c.shots[k]) { moveShots(c.id, c.shots[k], k, 'shot-', `kept-${word(cls)}-`); out.shots[k] = c.shots[k]; delete c.shots[k]; }
    return out;
  }
  function takeBack(c, cls, kept) {
    for (const k of OF_CLASS) if (kept[k] !== undefined) c[k] = kept[k];
    for (const [k, list] of Object.entries(kept.shots || {})) { moveShots(c.id, list, k, `kept-${word(cls)}-`, 'shot-'); (c.shots = c.shots || {})[k] = list; }
  }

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
      const shots = {};
      for (const [key, list] of Object.entries(c.shots || {})) if (SHOT_KEY.test(key)) shots[key] = list.map((s) => picture(id, `shot-${key}-${s.n}`));
      return { shots, portrait: picture(id, 'portrait'), talisman: picture(id, 'talisman'), items, charms };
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
        if (c.cls && c.cls !== patch.cls) { // they belong to the class
          const mine = c.byClass = c.byClass || {}, next = str(patch.cls, 16);
          mine[c.cls] = setAside(c, c.cls);
          if (Object.prototype.hasOwnProperty.call(mine, next)) { takeBack(c, next, mine[next]); delete mine[next]; }
        }
        c.cls = str(patch.cls, 16);
      }
      if (whole(patch.level, 70)) c.level = Number(patch.level); // 70 when it was never chosen
      if (patch.stats) { c.stats = {}; for (const [k, v] of Object.entries(patch.stats)) if (/^[a-zA-Z]{3,20}$/.test(k) && num(v) !== null) c.stats[k] = num(v); }
      const bytes = imgBytes(patch.image);
      if (bytes) fs.writeFileSync(path.join(dirOf(id), 'portrait.jpg'), bytes);
      c.updated = now;
      return write(c);
    },
    /** One part of the character: skills, paragon, setExtra, mercs or season. null removes it. shot: its screenshot, see keepShot. */
    savePart(id, part, value, shot) {
      if (!Object.prototype.hasOwnProperty.call(PARTS, part)) throw new Error('bad part');
      const c = read(id);
      if (value === null) delete c[part]; else c[part] = PARTS[part](value);
      if (shot) keepShot(c, shot);
      // a picture of the panel that shows the level
      if (part === 'sheet' && value && shot && (shot.seen || []).includes(0) && c.sheet.rows.Level && whole(c.sheet.rows.Level.v, 70)) c.level = c.sheet.rows.Level.v;
      c.updated = Date.now();
      return write(c);
    },
    /** Board `a` becomes board `b`, and the other way round. */
    swapBoards(id, a, b) {
      if (![a, b].every((n) => Number.isInteger(n) && n >= 0 && n < 5)) throw new Error('bad board');
      const c = read(id);
      const list = Array.from({ length: 5 }, (_x, i) => (c.paragon || [])[i] || null);
      [list[a], list[b]] = [list[b], list[a]];
      c.paragon = PARTS.paragon(list);
      delete c.paragonTree; // it is put together again
      if (a !== b) swapShots(c, a, b);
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
      const caught = kind === 'charm' && c.talismanSim && c.talismanSim.charms; // the talisman as captured follows
      if (caught) { if (item) caught[slot] = cleanItem(item); else delete caught[slot]; }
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
