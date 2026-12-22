/*
 * "Compare with reference build" (Characters > Global Stats): a character against one variant of a guide read in full
 * (refbuild.js). Adds to buildstats.compare what a full reading gives: greater affixes, tempering, every point of the
 * skill tree, every Paragon node with the glyphs and their levels, and the mercenaries. Shared by the renderer and the tests.
 * It then lists the differences part by part (flags) and what to change first (report).
 * What the character hasn't recorded, or what the guide doesn't show, is left out of the score.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./buildstats.js'), require('./mercs.js'), require('./charmread.js'));
  else root.D4RefCompare = factory(root.D4TreeDb, root.D4Build, root.D4Mercs, root.D4Charms);
})(typeof self !== 'undefined' ? self : this, function (Db, B, Mercs, Charms) {
  // share of each part in the score; those that can't be compared leave theirs to the others
  const WEIGHTS = { stats: 35, greater: 5, tempers: 5, items: 15, charms: 10, skills: 12, paragon: 10, glyphs: 3, mercs: 5 };
  // below the last level, only the gear and the skill tree count (see fullLevel in buildstats.js)
  const grown = (char) => !B.fullLevel || B.fullLevel(char);
  const ROOM = 4; // stats that an item can hold, tempering aside
  const count = (list) => ({ have: list.filter((x) => x.ok).length, of: list.length });

  /** Every node of the guide's tree against the character's: { nodes: [{ i, want, have }], extra: [{ i, have }], have, of }. */
  function tree(tree, mine, want) {
    const nodes = Object.entries(want).map(([i, rank]) => ({ i: Number(i), want: rank, have: Math.max(0, mine[i] || 0) }));
    const extra = Object.entries(mine).filter(([i, r]) => r > 0 && !want[i] && tree.nodes[i] && tree.nodes[i].n).map(([i, r]) => ({ i: Number(i), have: r }));
    return { nodes, extra, have: nodes.reduce((s, n) => s + Math.min(n.have, n.want), 0), of: nodes.reduce((s, n) => s + n.want, 0) };
  }

  /** Board by board: which nodes of the guide are bought, which are missing, and the glyph. */
  function paragon(cls, mine, want) {
    const C = Db.CLASSES[cls];
    const boards = want.map((w) => {
      const def = C.boards.find((b) => b.id === w.id), m = (mine || []).find((b) => b && b.id === w.id) || null;
      const on = new Set(m ? m.on : []), kind = (c) => (Db.NODES[def.cells[c]] || {}).r;
      const missing = w.on.filter((c) => !on.has(c));
      const g = w.glyph;
      return {
        id: w.id, name: def.n, owned: !!m, have: w.on.length - missing.length, of: w.on.length,
        // the nodes worth a name first; the others are counted
        named: missing.filter((c) => Db.NODES[def.cells[c]].n && ['l', 'r'].includes(kind(c))).map((c) => Db.NODES[def.cells[c]].n), others: missing.filter((c) => !(Db.NODES[def.cells[c]].n && ['l', 'r'].includes(kind(c)))).length,
        extra: m ? m.on.filter((c) => !w.on.includes(c)).length : 0,
        glyph: g ? { id: g.id, level: g.level, name: C.glyphs.find((x) => x.id === g.id).n, ok: !!(m && m.glyph && m.glyph.id === g.id), mine: m && m.glyph ? { name: (C.glyphs.find((x) => x.id === m.glyph.id) || {}).n || null, level: m.glyph.level || null } : null } : null,
      };
    });
    const unused = (mine || []).filter((b) => b && !want.some((w) => w.id === b.id)).map((b) => (C.boards.find((x) => x.id === b.id) || {}).n).filter(Boolean);
    return { boards, unused, have: boards.reduce((s, b) => s + b.have, 0), of: boards.reduce((s, b) => s + b.of, 0) };
  }

  /** The mercenary hired, the points of its tree, the reinforcement, its skill and when it comes. */
  function mercs(mine, want) {
    const list = [], my = mine || {}, second = Mercs.second(my);
    if (want.hired) {
      const same = my.hired === want.hired, tr = Db.MERCS[want.hired].tree, got = same ? B.picksOf(my[want.hired], tr) : {};
      list.push({ what: 'hired', id: want.hired, ok: same });
      for (const i of Object.keys(want.picks)) list.push({ what: 'node', name: tr.nodes[i].n, ok: !!got[i] });
    }
    if (want.second) {
      const w = want.second, same = !!second && second.id === w.id;
      list.push({ what: 'second', id: w.id, ok: same });
      const node = w.skill && Db.MERCS[w.id].tree.nodes.find((n) => n.n && B.both(n.n)[0] === w.skill);
      if (node) list.push({ what: 'skill', name: node.n, ok: same && second.skill === w.skill });
      if (w.when) list.push({ what: 'when', when: w.when, cast: w.cast, ok: same && second.when === w.when && (!w.cast || second.cast === w.cast) });
    }
    return list;
  }

  /** v: one variant of a reference build. */
  function compare(char, v) {
    const r = B.compare(char, v), C = Db.CLASSES[char.cls], parts = { ...r.parts };
    // a guide can list eight stats for a piece, in order of priority: no item holds more than four
    if (parts.stats) parts.stats = r.pieces.reduce((s, p) => ({ have: s.have + Math.min(ROOM, p.stats.filter((x) => x.ok).length), of: s.of + Math.min(ROOM, p.stats.length) }), { have: 0, of: 0 });
    const greater = r.pieces.flatMap((p) => p.stats.filter((s) => s.key).map((s) => ({ ok: s.ok && s.ga }))), tempers = r.pieces.flatMap((p) => p.tempers);
    if (parts.stats && greater.length) parts.greater = count(greater);
    if (parts.stats && tempers.length) parts.tempers = count(tempers);
    const picks = C ? B.picksOf(char.skills, C.tree) : {}, all70 = grown(char);
    const out = { ...r, tree: null, paragon: null, mercs: null, season: null };
    if (!all70) { delete parts.charms; out.charms = null; }
    if (C && v.tree && Object.keys(picks).length) { out.tree = tree(C.tree, picks, v.tree); parts.skills = { have: out.tree.have, of: out.tree.of }; }
    if (C && v.boards && all70 && (char.paragon || []).some((b) => b && b.on && b.on.length)) {
      out.paragon = paragon(char.cls, char.paragon, v.boards);
      parts.paragon = { have: out.paragon.have, of: out.paragon.of };
      const g = out.paragon.boards.filter((b) => b.glyph).map((b) => b.glyph);
      // the right glyph counts for half, its level for the other half
      if (g.length) parts.glyphs = { have: B.round(g.reduce((s, x) => s + (x.ok ? 0.5 + 0.5 * (x.level ? Math.min(1, (x.mine.level || 1) / x.level) : 1) : 0), 0)), of: g.length };
    }
    if (v.mercs && all70 && char.mercs && (char.mercs.hired || Mercs.second(char.mercs))) { out.mercs = mercs(char.mercs, v.mercs); if (out.mercs.length) parts.mercs = count(out.mercs); }
    // the season's tree gives loot, not power: its differences are shown, the score leaves them out
    const boons = B.picksOf(char.season, Db.SEASON.tree);
    if (v.season && all70 && Object.keys(boons).length) out.season = tree(Db.SEASON.tree, boons, v.season);
    const all = Object.entries(parts).map(([k, p]) => { p.weight = WEIGHTS[k]; return p; });
    const weight = all.reduce((s, p) => s + p.weight, 0);
    out.parts = parts;
    out.score = weight ? Math.round((all.reduce((s, p) => s + (p.have / p.of) * p.weight, 0) / weight) * 100) : null;
    return out;
  }

  // ---- what the guide's choices would change, on the player's own gear ----
  /** The boards of the guide as a character has them. A glyph level the guide doesn't give is the player's own. */
  function boardsOf(char, v) {
    const mine = (char.paragon || []).filter((b) => b && b.glyph && b.glyph.level), best = Math.max(1, ...mine.map((b) => b.glyph.level));
    return v.boards.map((b) => ({ id: b.id, rot: b.rot, on: [...b.on], glyph: b.glyph ? { id: b.glyph.id, level: b.glyph.level || (mine.find((m) => m.glyph.id === b.glyph.id) || { glyph: { level: best } }).glyph.level } : null }));
  }
  const attrs = (cls, boards, have) => { const { rows } = B.paragonStats(cls, boards, have); return Object.fromEntries(B.MAIN.map((a) => [a, (rows.find((r) => r.key === B.mainKey(a)) || { v: 0 }).v])); };
  /** The character with other boards. The character page counts the boards it has: their share of the attributes is replaced. */
  function withBoards(char, boards) {
    const have = B.attributes(char), next = { ...char, paragon: boards };
    if (char.stats && B.MAIN.some((a) => char.stats[a] != null)) {
      const was = attrs(char.cls, char.paragon, have), now = attrs(char.cls, boards, have);
      next.stats = { ...char.stats };
      for (const a of B.MAIN) if (char.stats[a] != null) next.stats[a] = Math.max(0, char.stats[a] - was[a] + now[a]);
    }
    return next;
  }
  const withTree = (char, picks) => ({ ...char, skills: { for: B.sigOf(Db.CLASSES[char.cls].tree), picks } });
  function withPart(char, v, part) {
    if (part === 'skills') return withTree(char, { ...v.tree });
    if (part === 'paragon') return withBoards(char, boardsOf(char, v));
    const { hired, picks, second } = v.mercs, mine = { ...(char.mercs || {}), hired: hired || (char.mercs || {}).hired, second: second ? { ...second } : (char.mercs || {}).second };
    if (hired) mine[hired] = { for: B.sigOf(Db.MERCS[hired].tree), picks: { ...picks } };
    return { ...char, mercs: mine };
  }
  /**
   * Average damage of the player's attack with the guide's skill points, boards or mercenaries, against today's:
   * { parts: [{ part, times }], all, skill }, or null when nothing can be put in place. opt: as in buildstats.globalStats.
   */
  function whatIf(char, v, opt) {
    const o = { off: (opt && opt.off) || [], sure: !!(opt && opt.sure), skill: B.globalStats(char, opt).skill };
    const C = Db.CLASSES[char.cls], i = C ? C.tree.nodes.findIndex((n) => n.t === 'skill' && B.both(n.n)[0] === o.skill) : -1;
    const can = {
      // another main skill in the guide: comparing its points with this attack would mean nothing
      skills: !!v.tree && i >= 0 && v.tree[i] > 0 && Object.keys(B.picksOf(char.skills, C.tree)).length > 0,
      paragon: grown(char) && !!v.boards && (char.paragon || []).some((b) => b && b.on && b.on.length), mercs: grown(char) && !!v.mercs && !!v.mercs.hired && !!char.mercs && !!char.mercs.hired,
    };
    const list = Object.keys(can).filter((k) => can[k]);
    const deal = (c) => B.globalStats(c, o).sim.all.avg, now = deal(char);
    if (!list.length || !(now > 0)) return null;
    return { skill: o.skill, otherSkill: !!v.tree && i >= 0 && !v.tree[i], parts: list.map((part) => ({ part, times: deal(withPart(char, v, part)) / now })), all: deal(list.reduce((c, part) => withPart(c, v, part), char)) / now, levels: !!v.boards && v.boards.some((b) => b.glyph && !b.glyph.level) };
  }

  // ---- the differences, part by part ----
  /**
   * [{ part, place, n, state }]: one for each piece of gear (`place`: its slot), then the skill tree, the Paragon boards, the
   * mercenaries, the talisman and the season. state: 'diff' (n differences), 'same', 'guide' (the guide doesn't give it),
   * 'mine' (the character hasn't recorded it) or 'level' (doesn't count at this level).
   */
  function flags(char, v, r) {
    const state = (n) => ({ n, state: n ? 'diff' : 'same' });
    const gear = Object.keys(char.gear || {}).length > 0;
    const out = r.pieces.map((p) => ({ part: 'gear', place: p.worn || p.place, ...(p.worn ? state((p.item && !p.hasItem ? 1 : 0) + Math.max(0, Math.min(ROOM, p.stats.length) - p.stats.filter((s) => s.ok).length) + p.stats.filter((s) => s.ok && s.key && !s.ga).length + p.tempers.filter((t) => !t.ok).length) : { n: 0, state: 'mine' }) }));
    if (!out.length && gear) out.push({ part: 'gear', place: null, n: 0, state: 'guide' });
    const line = (part, given, own, n) => out.push({ part, place: null, ...(!given ? { n: 0, state: 'guide' } : own === 'level' ? { n: 0, state: 'level' } : own ? state(n) : { n: 0, state: 'mine' }) });
    const later = (x) => (grown(char) ? !!x : 'level');
    const missed = (t) => t.nodes.filter((x) => x.have < x.want).length;
    line('skills', v.tree || v.skills.length, r.tree || r.skills, r.tree ? missed(r.tree) : r.skills ? r.skills.filter((s) => !s.ok).length : 0);
    line('paragon', v.boards, later(r.paragon), r.paragon ? r.paragon.boards.reduce((n, b) => n + (b.of - b.have) + (b.glyph && (!b.glyph.ok || lowGlyph(b.glyph)) ? 1 : 0), 0) : 0);
    line('mercs', v.mercs, later(r.mercs), r.mercs ? r.mercs.filter((x) => !x.ok).length : 0);
    line('charms', v.talisman, later(r.charms), r.charms ? r.charms.filter((c) => !c.ok).length : 0);
    line('season', v.season, later(r.season), r.season ? missed(r.season) : 0);
    return out;
  }
  const lowGlyph = (g) => !!(g.ok && g.level && (g.mine.level || 1) < g.level);

  // ---- the improvement report ----
  /** The character with the stats that the guide wants on one piece, at the value the player has of them elsewhere. null when none is known. */
  function withStats(char, piece) {
    const it = char.gear[piece.worn], guide = piece.stats.map((s) => s.name);
    const others = Object.entries(char.gear).filter(([s]) => s !== piece.worn).flatMap(([, x]) => x.stats).filter((x) => x.key && x.kind !== 'base' && x.v && x.v.length);
    const found = piece.stats.filter((s) => !s.ok).map((s) => {
      const same = others.filter((x) => B.wants(s.name, x.key, char.cls)).sort((a, b) => a.v[0] - b.v[0]);
      return same.length ? same[Math.floor((same.length - 1) / 2)] : null;
    }).filter(Boolean);
    if (!found.length) return null;
    // they take the place of stats that the guide doesn't ask for: an item holds a set number of them
    const free = it.stats.filter((x) => x.key && x.kind !== 'base' && ![...guide, ...piece.tempers.map((t) => t.name)].some((n) => B.wants(n, x.key, char.cls)));
    const kept = it.stats.filter((x) => !free.slice(0, found.length).includes(x));
    return { ...char, gear: { ...char.gear, [piece.worn]: { ...it, stats: [...kept, ...found.map((x) => ({ ...x, ga: false }))] } } };
  }
  /** The character with the guide's charms in place of those it doesn't ask for. What each new charm rolls isn't known: only its set counts. */
  function withCharms(char, r) {
    const next = {}, mine = Object.entries(char.charms || {}).filter(([, x]) => x), want = r.charms.map((c) => ({ ...c, is: Charms.identify(c.name) }));
    const keep = (it) => want.some((w) => w.ok && w.is && (it.ref ? it.ref.en : it.name) === w.is.en);
    for (const [slot, it] of mine) if (it.type === 'seal' || keep(it)) next[slot] = it;
    for (const w of want) {
      if (w.ok || !w.is || w.is.kind !== 'charm') continue;
      const slot = Charms.SLOTS.find((s) => (s.id || s) !== 'seal' && !next[s.id || s]);
      if (slot) next[slot.id || slot] = { type: 'charm', charm: true, set: w.is.set, name: w.is.en, ref: { kind: 'charm', en: w.is.en, fr: w.is.fr }, stats: [], power: null };
    }
    return { ...char, charms: next };
  }

  /**
   * What to change, the most important first: [{ kind, gain, points, rank, ... }].
   *   gain: the change in average damage as a ratio (1.2 = 20% more), null when it can't be estimated
   *   points: how much the score would go up, out of 100
   * Both count in the order: a change that doubles the damage weighs as much as ten points of the score.
   */
  function report(char, v, opt) {
    const r = compare(char, v), list = [];
    const o = { off: (opt && opt.off) || [], sure: !!(opt && opt.sure), skill: B.globalStats(char, opt).skill };
    const deal = (c) => B.globalStats(c, o).sim.all.avg, now = deal(char);
    const gainOf = (c) => { const g = c && now > 0 ? deal(c) / now : null; return g !== null && Number.isFinite(g) ? g : null; };
    const total = Object.values(r.parts).reduce((s, p) => s + p.weight, 0) || 1;
    const worth = (part, n) => (r.parts[part] && r.parts[part].of ? ((n / r.parts[part].of) * r.parts[part].weight * 100) / total : 0);
    const add = (kind, points, gain, more) => {
      const g = gain !== null && Math.abs(gain - 1) >= 0.005 ? gain : null;
      if (points < 0.05 && !(g > 1)) return;
      list.push({ kind, points: B.round(points), gain: g, rank: points + 10 * Math.log2(Math.max(0.5, g || 1)), ...more });
    };

    for (const p of r.pieces) {
      if (!p.worn) { if (Object.keys(char.gear || {}).length) list.push({ kind: 'empty', place: p.place, item: p.item, points: 0, gain: null, rank: -1 }); continue; }
      const room = Math.max(0, Math.min(ROOM, p.stats.length) - p.stats.filter((s) => s.ok).length);
      const stats = room ? p.stats.filter((s) => !s.ok) : [], tempers = p.tempers.filter((t) => !t.ok), item = p.item && !p.hasItem ? p.item : null, greater = p.stats.filter((s) => s.ok && s.key && !s.ga);
      if (!stats.length && !tempers.length && !item && !greater.length) continue;
      add('gear', worth('stats', room) + worth('tempers', tempers.length) + worth('items', item ? 1 : 0) + worth('greater', greater.length), stats.length ? gainOf(withStats(char, { ...p, stats: p.stats.filter((s) => s.ok || stats.slice(0, room).includes(s)) })) : null,
        { place: p.worn, item, stats: stats.map((s) => s.name), room, tempers: tempers.map((t) => t.name), greater: greater.map((s) => s.name) });
    }

    const C = Db.CLASSES[char.cls], main = C ? C.tree.nodes.findIndex((n) => n.t === 'skill' && B.both(n.n)[0] === o.skill) : -1;
    const otherSkill = !!v.tree && main >= 0 && !(v.tree[main] > 0);
    if (r.tree && r.tree.have < r.tree.of) {
      const missing = r.tree.nodes.filter((x) => x.have < x.want);
      add('skills', worth('skills', r.tree.of - r.tree.have), otherSkill ? null : gainOf(withPart(char, v, 'skills')), { missing, extra: r.tree.extra, otherSkill: otherSkill ? o.skill : null });
    } else if (r.skills && !r.tree && r.skills.some((s) => !s.ok)) add('bar', worth('skills', r.skills.filter((s) => !s.ok).length), null, { names: r.skills.filter((s) => !s.ok).map((s) => s.name) });

    if (r.paragon) {
      const mine = (char.paragon || []).filter(Boolean), levelled = boardsOf(char, v);
      r.paragon.boards.forEach((b, i) => {
        const g = b.glyph;
        if (b.have === b.of && (!g || g.ok)) return;
        // a glyph can only be used once: it leaves the board where the player has it
        const next = levelled[i], has = g && mine.find((m) => m.glyph && m.glyph.id === g.id), put = { ...next, glyph: next.glyph ? { ...next.glyph, level: has ? has.glyph.level || 1 : Math.min(next.glyph.level, Math.max(1, ...mine.map((m) => (m.glyph && m.glyph.level) || 1))) } : null };
        const rest = mine.map((m) => (put.glyph && m.id !== b.id && m.glyph && m.glyph.id === put.glyph.id ? { ...m, glyph: null } : m));
        const at = rest.findIndex((m) => m.id === b.id), spare = at >= 0 ? at : rest.findIndex((m) => !v.boards.some((w) => w.id === m.id));
        const boards = spare >= 0 ? rest.map((m, k) => (k === spare ? put : m)) : rest.length < 5 ? [...rest, put] : null;
        add('board', worth('paragon', b.of - b.have) + (g && !g.ok ? worth('glyphs', 0.5) : 0), boards ? gainOf(withBoards(char, boards)) : null, { board: b, instead: at < 0 && spare >= 0 ? C.boards.find((x) => x.id === rest[spare].id).n : null });
      });
      const low = r.paragon.boards.map((b) => b.glyph).filter((g) => g && lowGlyph(g));
      if (low.length) add('glyphs', worth('glyphs', low.reduce((s, g) => s + 0.5 - 0.5 * ((g.mine.level || 1) / g.level), 0)), gainOf({ ...char, paragon: char.paragon.map((m) => { const g = m && m.glyph && low.find((x) => x.id === m.glyph.id); return g ? { ...m, glyph: { ...m.glyph, level: g.level } } : m; }) }), { glyphs: low });
    }
    if (r.mercs && r.mercs.some((x) => !x.ok)) add('mercs', worth('mercs', r.mercs.filter((x) => !x.ok).length), v.mercs.hired ? gainOf(withPart(char, v, 'mercs')) : null, { missing: r.mercs.filter((x) => !x.ok) });
    if (r.charms && r.charms.some((c) => !c.ok)) { const g = gainOf(withCharms(char, r)); add('charms', worth('charms', r.charms.filter((c) => !c.ok).length), g > 1 ? g : null, { names: r.charms.filter((c) => !c.ok).map((c) => c.name) }); }
    list.sort((a, b) => b.rank - a.rank);
    if (r.season && r.season.have < r.season.of) list.push({ kind: 'season', points: 0, gain: null, rank: -2, missing: r.season.nodes.filter((x) => x.have < x.want) });
    return { list, score: r.score, skill: o.skill, flags: flags(char, v, r) };
  }

  return { WEIGHTS, compare, whatIf, flags, report };
});
