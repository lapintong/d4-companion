/*
 * "Compare with reference build" (Characters > Global Stats): a character against one variant of a guide read in full
 * (refbuild.js). Adds to buildstats.compare what a full reading gives: greater affixes, tempering, every point of the
 * skill tree, every Paragon node with the glyphs and their levels, and the mercenaries. Shared by the renderer and the tests.
 * What the character hasn't recorded, or what the guide doesn't show, is left out of the score.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./buildstats.js'), require('./mercs.js'));
  else root.D4RefCompare = factory(root.D4TreeDb, root.D4Build, root.D4Mercs);
})(typeof self !== 'undefined' ? self : this, function (Db, B, Mercs) {
  // share of each part in the score; those that can't be compared leave theirs to the others
  const WEIGHTS = { stats: 35, greater: 5, tempers: 5, items: 15, charms: 10, skills: 12, paragon: 10, glyphs: 3, mercs: 5 };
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
    const picks = C ? B.picksOf(char.skills, C.tree) : {};
    const out = { ...r, tree: null, paragon: null, mercs: null };
    if (C && v.tree && Object.keys(picks).length) { out.tree = tree(C.tree, picks, v.tree); parts.skills = { have: out.tree.have, of: out.tree.of }; }
    if (C && v.boards && (char.paragon || []).some((b) => b && b.on && b.on.length)) {
      out.paragon = paragon(char.cls, char.paragon, v.boards);
      parts.paragon = { have: out.paragon.have, of: out.paragon.of };
      const g = out.paragon.boards.filter((b) => b.glyph).map((b) => b.glyph);
      // the right glyph counts for half, its level for the other half
      if (g.length) parts.glyphs = { have: B.round(g.reduce((s, x) => s + (x.ok ? 0.5 + 0.5 * (x.level ? Math.min(1, (x.mine.level || 1) / x.level) : 1) : 0), 0)), of: g.length };
    }
    if (v.mercs && char.mercs && (char.mercs.hired || Mercs.second(char.mercs))) { out.mercs = mercs(char.mercs, v.mercs); if (out.mercs.length) parts.mercs = count(out.mercs); }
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
  function withPart(char, v, part) {
    if (part === 'skills') return { ...char, skills: { for: B.sigOf(Db.CLASSES[char.cls].tree), picks: { ...v.tree } } };
    if (part === 'mercs') {
      const { hired, picks, second } = v.mercs, mine = { ...(char.mercs || {}), hired: hired || (char.mercs || {}).hired, second: second ? { ...second } : (char.mercs || {}).second };
      if (hired) mine[hired] = { for: B.sigOf(Db.MERCS[hired].tree), picks: { ...picks } };
      return { ...char, mercs: mine };
    }
    const boards = boardsOf(char, v), have = B.attributes(char), next = { ...char, paragon: boards };
    // the character page counts the boards that the character has: their share is replaced
    if (char.stats && B.MAIN.some((a) => char.stats[a] != null)) {
      const was = attrs(char.cls, char.paragon, have), now = attrs(char.cls, boards, have);
      next.stats = { ...char.stats };
      for (const a of B.MAIN) if (char.stats[a] != null) next.stats[a] = Math.max(0, char.stats[a] - was[a] + now[a]);
    }
    return next;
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
      paragon: !!v.boards && (char.paragon || []).some((b) => b && b.on && b.on.length), mercs: !!v.mercs && !!v.mercs.hired && !!char.mercs && !!char.mercs.hired,
    };
    const list = Object.keys(can).filter((k) => can[k]);
    const deal = (c) => B.globalStats(c, o).sim.all.avg, now = deal(char);
    if (!list.length || !(now > 0)) return null;
    return { skill: o.skill, otherSkill: !!v.tree && i >= 0 && !v.tree[i], parts: list.map((part) => ({ part, times: deal(withPart(char, v, part)) / now })), all: deal(list.reduce((c, part) => withPart(c, v, part), char)) / now, levels: !!v.boards && v.boards.some((b) => b.glyph && !b.glyph.level) };
  }

  return { WEIGHTS, compare, whatIf };
});
