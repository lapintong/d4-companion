/*
 * The reference build: one guide read in full, for "Compare with reference build" (Characters > Global Stats).
 *
 * refparse.js reads what the Season Tiers S page shows (gear, talisman, skill bar). This file adds what only a full
 * reading gives, for every variant of the guide: the skill tree with its ranks, the Paragon boards node by node with
 * their glyphs, the mercenaries, and the gems and runes. Everything is turned into the app's own numbers of nodes, boards and
 * glyphs (treedb.js), so that it can be compared with a character as it is recorded.
 *
 *   Mobalytics: all of it is in the page's data.
 *   D4Builds: the tabs of the page, opened one after the other in the hidden window (D4B_TREES).
 *   Icy Veins: the planner build that the guide shows (plannerUrl in the page, then /api/d4-builds/<id>).
 *
 * build: { v: 2, id, src, cls, name, author, updated, url, readAt (ms), def, fr, variants: [{ title, gear, talisman, skills,
 *   tree: { node: rank } | null, boards: [{ id, rot, on, glyph: { id, level | null } | null }] | null,
 *   mercs: { hired, picks, second } | null, season: { node: rank } of the seasonal tree | null, gems: [[slot, [names]]], lost }], sig }
 * `lost` counts the names of the guide that this season's game data doesn't have.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./refparse.js'));
  else root.D4RefBuild = factory(root.D4TreeDb, root.D4RefParse);
})(typeof self !== 'undefined' ? self : this, function (Db, P) {
  const { norm, tidy } = P;
  const N = 21;
  const en = (n) => (Array.isArray(n) ? n[0] : n || '');
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const sigOf = (cls) => `s${Db.SEASON.number}-${Db.CLASSES[cls].tree.nodes.length}`;
  const cellOf = (row, col) => (row >= 1 && row <= N && col >= 1 && col <= N ? (row - 1) * N + col - 1 : -1);

  // ---- names of the sites -> the game data's numbers ----
  function index(cls) {
    const C = Db.CLASSES[cls], nodes = C.tree.nodes;
    const skills = nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.t === 'skill').map(({ n, i }) => ({ i, p: n.p, key: norm(en(n.n)) })).sort((a, b) => b.key.length - a.key.length);
    const mods = (p) => nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.t === 'mod' && n.p === p);
    const skill = (name) => skills.find((s) => s.key === norm(name)) || null;
    const mod = (p, name) => { const k = norm(name), m = mods(p).find(({ n }) => norm(en(n.n)) === k); return m ? m.i : -1; };
    /** "flame-shield-cooldown-reduction" -> the node "Cooldown Reduction" of Flame Shield */
    const slug = (s) => {
      const k = norm(String(s).replace(/[-_]/g, ' '));
      const same = skills.find((x) => x.key === k);
      if (same) return same.i;
      const of = skills.find((x) => k.startsWith(`${x.key} `));
      return of ? mod(of.p, k.slice(of.key.length + 1)) : -1;
    };
    const named = (list, name) => list.find((x) => norm(en(x.n)) === norm(name)) || null;
    const board = (name) => (/^(start|starter|starting)( board)?$/.test(norm(name)) ? C.boards[0] : named(C.boards, name));
    return { C, nodes, skill, mod, slug, board, glyph: (name) => named(C.glyphs, name), mods };
  }
  /** Collects a skill tree: ranks of one node add up, and never pass its maximum. */
  function treeOf(ix) {
    const picks = {};
    let lost = 0;
    return {
      add(i, rank = 1) { const n = ix.nodes[i]; if (!n || !n.n || !(rank > 0)) { lost++; return; } picks[i] = Math.min(n.m || 1, (picks[i] || 0) + rank); },
      done: () => ({ tree: Object.keys(picks).length ? picks : null, lost }),
    };
  }
  /** cells: numbers in the board as the game defines it (before it is turned). */
  function boardOf(ix, name, rot, cells, glyph, level) {
    const b = ix.board(name);
    if (!b) return null;
    const on = [...new Set(cells)].filter((c) => has(b.cells, c)).sort((x, y) => x - y);
    const g = glyph ? ix.glyph(glyph) : null;
    return { id: b.id, rot: ((Math.round((Number(rot) || 0) / 90) % 4) + 4) % 4, on, glyph: g ? { id: g.id, level: level > 0 ? Math.min(200, Math.round(level)) : null } : null };
  }

  // ---- mercenaries ----
  const WHEN = [[/injured/, 'hurt'], [/any skill|any/, 'any'], [/control|impair|crowd/, 'cc'], [/skill cast|cast/, 'cast']];
  function mercs({ hired, second, skill, when, cast, picks }, cls) {
    const idOf = (name) => { const k = norm(String(name || '').replace(/[-_,]/g, ' ')).split(' ')[0]; return k ? Object.keys(Db.MERCS).find((id) => norm(Db.MERCS[id].n) === k) || null : null; };
    const id = idOf(hired), other = idOf(second);
    if (!id && !other) return null;
    const find = (m, name) => { const k = norm(String(name || '').replace(/[-_]/g, ' ')); return k && m ? Db.MERCS[m].tree.nodes.findIndex((n) => n.n && norm(en(n.n)) === k) : -1; };
    const mine = {};
    // a guide can keep nodes of a mercenary that it no longer hires: only those of this one count
    for (const p of picks || []) { const i = typeof p === 'number' ? p : find(id, p); if (id && Db.MERCS[id].tree.nodes[i] && Db.MERCS[id].tree.nodes[i].n) mine[i] = 1; }
    const s = find(other, skill), w = norm(when || '');
    const called = cast ? index(cls).skill(String(cast).replace(/[-_]/g, ' ')) : null;
    return {
      hired: id, picks: mine,
      second: other && other !== id ? { id: other, skill: s >= 0 ? en(Db.MERCS[other].tree.nodes[s].n) : null, when: called ? 'cast' : w ? (WHEN.find(([re]) => re.test(w)) || [])[1] || null : null, cast: called ? en(index(cls).nodes[called.i].n) : null } : null,
    };
  }

  // ---- the seasonal tree: nodes of the same name, whatever the site writes them with ----
  const BOONS = Db.SEASON.tree.nodes.map((n, i) => [n.n ? norm(en(n.n)) : '', i]).filter((x) => x[0]);
  /** list: [[name or slug, rank]]. */
  function season(list) {
    const out = {};
    for (const [name, rank] of list) {
      const hit = BOONS.find(([k]) => k === norm(String(name).replace(/[-_]/g, ' ')));
      if (hit && rank > 0) out[hit[1]] = Math.min(Db.SEASON.tree.nodes[hit[1]].m || 1, (out[hit[1]] || 0) + rank);
    }
    return Object.keys(out).length ? out : null;
  }

  // ---- gems and runes ----
  const GEMS = { topaz: ['Topaze', 1], amethyst: ['Améthyste', 1], emerald: ['Émeraude', 1], ruby: ['Rubis', 0], sapphire: ['Saphir', 0], diamond: ['Diamant', 0], skull: ['Crâne', 0] };
  /** "Flawless Horadric Topaz" -> "Topaze horadrique parfaite". Runes have the same name in both languages. */
  function gemFr(name) {
    const w = norm(name).split(' '), g = has(GEMS, w[w.length - 1]) ? GEMS[w[w.length - 1]] : null;
    if (!g) return name;
    const of = { horadric: 'horadrique', flawless: g[1] ? 'parfaite' : 'parfait', royal: g[1] ? 'royale' : 'royal', grand: 'sublime' };
    const rest = w.slice(0, -1);
    if (rest.some((x) => !has(of, x))) return name;
    return [g[0], ...['horadric', 'flawless', 'royal', 'grand'].filter((x) => rest.includes(x)).map((x) => of[x])].join(' ');
  }
  const title = (s) => String(s).split(/[-_ ]+/).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)).join(' ');

  // ---- the three sites ----
  const talismanOf = (v) => (v.seal || v.charms.length || (v.sets || []).length ? { seal: v.seal, charms: v.charms, sets: v.sets || [] } : null);
  /** What refparse.js read, in the same shape as an entry of tierlist.js, for one variant. */
  const base = (v) => ({ title: v.title || '', gear: v.gear.map((g) => g.slice(0, 4)), talisman: talismanOf(v), skills: v.skills, tree: null, boards: null, mercs: null, season: null, gems: [], lost: 0 });

  function mobaVariant(v, cls, names) {
    const ix = index(cls), t = treeOf(ix);
    const out = {};
    for (const s of (v.skillTree && v.skillTree.skills) || []) if (s && s.skill && s.actionType === 'ACTIVATE') t.add(ix.slug(s.skill.slug));
    const { tree, lost } = t.done();
    const p = v.paragon || {}, cells = {};
    for (const n of p.nodes || []) {
      const m = String(n.slug).match(/^(.*)-x(\d+)-y(\d+)$/);
      if (m) (cells[m[1]] = cells[m[1]] || []).push(cellOf(Number(m[3]), Number(m[2])));
    }
    const own = (s) => String(s || '').replace(new RegExp(`^${cls}-`), '');
    const all = (p.boards || []).filter((b) => b && b.board);
    const boards = all.map((b) => boardOf(ix, own(b.board.slug), b.rotation, cells[b.board.slug] || [], b.glyph && own(b.glyph.slug), b.glyphLevel)).filter((b) => b && b.on.length);
    const m = v.mercenary, o = (m && m.opportunity) || {};
    out.tree = tree;
    out.boards = boards.length ? boards : null;
    out.mercs = m ? mercs({ hired: m.primaryMercenary && m.primaryMercenary.slug, second: m.reinforcementMercenary && m.reinforcementMercenary.slug, skill: m.skill && m.skill.slug, when: o.opportunity && o.opportunity.slug, cast: o.skill && o.skill.slug, picks: (m.skillTree || []).map((x) => x.skill && x.skill.slug) }, cls) : null;
    // the season's tree among the War Plans trees: the one whose nodes are the season's
    const plans = ((v.warPlan || {}).warplanTrees || []).map((t) => season((t.warplanNodes || []).filter((x) => x && x.slug).map((x) => [x.slug, 1]))).filter(Boolean);
    out.season = plans.sort((a, b) => Object.keys(b).length - Object.keys(a).length)[0] || null;
    out.gems = ((v.genericBuilder || {}).slots || []).map((s) => {
      const e = s.gameEntity, k = e && P.slot(s.gameSlotSlug, cls, e.title, names);
      const list = ((e && e.modifiers && e.modifiers.socketStats) || []).filter((x) => x && x.slug).map((x) => title(x.slug));
      return k && list.length ? [k, list.slice(0, 3)] : null;
    }).filter(Boolean);
    out.lost = lost + all.length - boards.length;
    return out;
  }
  /** doc: refparse.mobaDoc(page) */
  function moba(doc, entry, names, held) {
    const r = P.mobaBuild(doc, entry, names, held);
    return finish(r, r.variants.map((v, i) => ({ ...base(v), ...mobaVariant(doc.data.buildVariants.values[i], r.build.cls, names) })), names);
  }

  /** page: what refparse.D4B_READ gives, with `trees` from D4B_TREES: { title of the variant: {...} } */
  function d4b(page, entry, names, held) {
    const r = P.d4bBuild(page, entry, names, held), { cls } = r.build, ix = index(cls);
    return finish(r, r.variants.map((v) => {
      const x = (page.trees || []).find((y) => tidy(y.title) === v.title), out = base(v);
      if (!x) return out;
      const t = treeOf(ix);
      for (const [file, alt, rank] of x.skills || []) {
        // a picture named after the skill alone can stand for one of its modifiers: the name tells
        const k = norm(String(file).replace(/-v\d+$/, '').replace(/_/g, ' ')), name = String(alt).replace(/-v\d+$/, '');
        const of = ix.skill(name) && !k.startsWith(`${norm(name)} `) ? ix.skill(name) : null;
        if (of) t.add(of.i, rank);
        else {
          const owner = ix.nodes.filter((n) => n.t === 'skill').sort((a, b) => en(b.n).length - en(a.n).length).find((n) => k === norm(en(n.n)) || k.startsWith(`${norm(en(n.n))} `));
          t.add(owner ? ix.mod(owner.p, name) : -1, 1);
        }
      }
      const done = t.done();
      const boards = (x.boards || []).map((b) => boardOf(ix, b.name, b.rot, b.on.map((s) => { const m = String(s).match(/^r(\d+) c(\d+)$/); return m ? cellOf(Number(m[1]), Number(m[2])) : -1; }), b.glyph, null));
      out.tree = done.tree;
      out.boards = boards.some((b) => b && b.on.length) ? boards.filter((b) => b && b.on.length) : null;
      const slot = (label) => ((x.mercs && x.mercs.slots) || []).find((s) => norm(s[0]) === label) || [];
      if (x.mercs) out.mercs = mercs({ hired: slot('mercenary')[1], second: slot('reinforcement')[1], skill: slot('skill')[2], when: slot('opportunity')[2], cast: ix.skill(slot('opportunity')[2]) ? slot('opportunity')[2] : null, picks: x.mercs.picks }, cls);
      out.season = season(x.season || []);
      out.gems = (x.gems || []).map(([s, list]) => { const k = P.slot(s, cls, '', names); return k && list.length ? [k, list.map((n) => title(tidy(n))).slice(0, 3)] : null; }).filter(Boolean);
      out.lost = done.lost + boards.filter((b) => !b).length;
      return out;
    }), names);
  }

  /** The address of the planner build that an Icy Veins guide shows, or null. */
  const icyPlanner = (html) => { const m = String(html).match(/\/d4\/planner\/?\?uid=([0-9a-f]{6,24})\b/); return m ? `https://www.icy-veins.com/api/d4-builds/${m[1]}` : null; };
  const ICY_SLOTS = { helmet: 'helm', chestplate: 'chest', gloves: 'gloves', pants: 'pants', boots: 'boots', amulet: 'amulet', ring1: 'ring', ring2: 'ring', mainWeapon: 'weapon', offhand: 'offhand', mainWeaponRanged: 'ranged' };
  /** plan: the answer of that address, or null when it couldn't be read: the guide's page then stands alone. */
  function icy(doc, plan, entry, names, held) {
    // [set, one of its charms]: the guide often names the sets only
    const setNames = Db.SETS.filter((s) => !s.cls || s.cls === entry.cls).map((s) => [en(s.n), en(s.charms[0])]);
    const r = P.icyBuild(doc, entry, names, held, setNames), page = base(r.variants[0]), { cls } = r.build, ix = index(cls);
    const b = plan && plan.build;
    const sets = (part) => (b && b[part] && Array.isArray(b[part].sets) ? b[part].sets.filter((s) => !s.class || s.class === cls) : []);
    const titles = [...new Set(['skills_data', 'paragon_data', 'mercenary_data'].flatMap((k) => sets(k).map((s) => tidy(s.name))))].slice(0, 8);
    if (!titles.length) return finish(r, [page], names);
    const of = (part, name, i) => { const l = sets(part); return l.find((s) => tidy(s.name) === name) || (l.length === 1 ? l[0] : l[i]) || null; };
    return finish(r, titles.map((name, i) => {
      const out = { ...page, title: name };
      const s = of('skills_data', name, i), p = of('paragon_data', name, i), m = of('mercenary_data', name, i), g = of('gear_data', name, i);
      // the planner numbers the nodes as the game does. When a number points to something else, the data of both seasons differ: none is used
      const dist = Object.entries((s && s.skillPoints && s.skillPoints.skillPointDistribution) || {}).map(([k, v]) => [Number(k), Number(v && v.spentPoints)]).filter(([, n]) => n > 0);
      const sure = dist.length && dist.every(([k, n]) => { const x = ix.nodes[k]; return x && x.n && n <= (x.m || 1) && (x.t !== 'mod' || dist.some(([j]) => ix.nodes[j] && ix.nodes[j].t === 'skill' && ix.nodes[j].p === x.p)); });
      if (sure) out.tree = Object.fromEntries(dist);
      const pb = p && p.paragonBoard;
      if (pb) {
        const cells = {}, first = 'start';
        const add = (x) => { if (x && x.state === 'active') { const k = x.boardSlug || first; (cells[k] = cells[k] || []).push(cellOf(x.row, x.col)); } };
        Object.values(pb.nodeStates || {}).forEach(add);
        Object.values(pb.gateStates || {}).forEach(add);
        const glyphs = Object.entries(pb.equippedGlyphs || {}).filter(([, x]) => x && x.name);
        const glyphOf = (k) => (glyphs.find(([at]) => (k === first ? /^\d+-\d+$/.test(at) || at.startsWith('start-') : at.replace(/-\d+-\d+$/, '') === k)) || [])[1];
        const boards = [first, ...(pb.connectedBoardOrder || Object.keys(cells).filter((k) => k !== first))].filter((k) => cells[k])
          .map((k) => boardOf(ix, k.replace(/-/g, ' '), (pb.actualRotations || {})[k], cells[k], (glyphOf(k) || {}).name, (glyphOf(k) || {}).level));
        if (boards.some(Boolean)) out.boards = boards.filter(Boolean);
        out.lost += boards.filter((x) => !x).length;
      }
      if (m) out.mercs = mercs({ hired: m.selectedMercenary, second: m.selectedReinforcement, skill: m.selectedSkill, when: m.selectedOpportunity, picks: String(m.skillPointDistribution || '').split(',').map((x, k) => (x === '1' ? k : -1)).filter((k) => k >= 0) }, cls);
      if (dist.length && !sure) out.lost += dist.length;
      if (g) {
        out.gems = Object.entries(g.itemSockets || {}).filter(([k, l]) => has(ICY_SLOTS, k) && Array.isArray(l) && l.length).map(([k, l]) => [P.slot(ICY_SLOTS[k], cls, '', names) || ICY_SLOTS[k], l.map(tidy).slice(0, 3)]);
        // the page often names the sets only: the planner has each charm
        const worn = Object.entries(g.equippedGear || {}).filter(([k, x]) => /^talisman_charm_\d$/.test(k) && x).map(([, x]) => [names.charm(x), []]);
        if (worn.length > ((page.talisman && page.talisman.charms) || []).length) {
          const seal = (g.equippedGear || {}).talisman_seal;
          out.talisman = { seal: page.talisman && page.talisman.seal ? page.talisman.seal : seal && !/^\w+ Horadric Seal$/i.test(seal) ? [names.charm(seal), []] : null, charms: worn, sets: [] };
        }
      }
      return out;
    }), names);
  }

  // ---- the most detailed variant ----
  const size = (v) => {
    const count = [v.gear.reduce((n, g) => n + 1 + (g[2] || []).length, 0), v.tree ? Object.values(v.tree).reduce((a, b) => a + b, 0) : 0, v.boards ? v.boards.reduce((n, b) => n + b.on.length, 0) : 0, v.mercs ? 1 + Object.keys(v.mercs.picks).length : 0, v.talisman ? 1 + v.talisman.charms.length : 0];
    return { parts: count.filter(Boolean).length, n: count.reduce((a, b) => a + b, 0) };
  };
  /** The variant with the most parts, then the most in them. The guide's main one when it has about as much. */
  function richest(variants, main) {
    const s = variants.map(size), parts = Math.max(...s.map((x) => x.parts)), n = Math.max(...s.filter((x) => x.parts === parts).map((x) => x.n));
    const good = (x) => !!x && x.parts === parts && x.n >= n * 0.85;
    return good(s[main]) ? main : s.findIndex((x) => x.parts === parts && x.n === n);
  }
  function finish(r, variants, names) {
    // variants left empty by the guide's author are dropped
    const kept = variants.map((v, i) => ({ v, i })).filter(({ v }) => size(v).n > 0);
    if (!kept.length) throw new Error('nothing to compare with in the guide');
    const main = Math.max(0, kept.findIndex((k) => k.i === r.def));
    const list = kept.map((k) => k.v);
    const fr = {};
    for (const book of Object.values(names.used)) Object.assign(fr, book);
    const used = new Set(list.flatMap((v) => [...v.gear.flatMap((g) => [g[1], ...g[2].map((s) => s[0]), ...g[3]]), ...v.skills, ...(v.talisman ? [v.talisman.seal, ...v.talisman.charms].filter(Boolean).flatMap(([n, st]) => [n, ...st]).concat(v.talisman.sets) : [])]));
    return { v: 2, ...r.build, sig: sigOf(r.build.cls), def: richest(list, main), main, fr: Object.fromEntries(Object.entries(fr).filter(([k]) => used.has(k))), variants: list };
  }

  /** A saved copy that can still be used: whole, and made with this season's trees and boards. */
  function good(b) {
    return !!b && b.v === 2 && typeof b.id === 'string' && has(Db.CLASSES, b.cls) && b.sig === sigOf(b.cls) && !!b.name && Array.isArray(b.variants) && b.variants.length > 0 && !!b.variants[b.def]
      && b.variants.every((v) => v && Array.isArray(v.gear) && Array.isArray(v.skills) && Array.isArray(v.gems) && (v.tree === null || typeof v.tree === 'object') && (v.boards === null || Array.isArray(v.boards)));
  }

  /** Runs inside a D4Builds page after refparse.D4B_READ: opens its tabs for each variant and reads what a visitor sees. */
  const D4B_TREES = `(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const $$ = (s, e) => [...(e || document).querySelectorAll(s)];
    const txt = (e) => (e ? e.textContent.trim() : '');
    const file = (i) => (i && i.src ? i.src.split('/').pop().replace(/\\.\\w+$/, '') : '');
    const tab = async (name, ready) => {
      const b = $$('.builder__navigation__link').find((e) => txt(e) === name);
      if (!b) return false;
      b.click();
      for (let i = 0; i < 40; i++) { await wait(100); if (document.querySelector(ready)) { await wait(250); return true; } }
      return false;
    };
    const one = async (title) => {
      const o = { title, skills: [], boards: [], mercs: null, gems: [], season: [] };
      if (await tab('Gear & Skills', '.builder__gear__item')) o.gems = $$('.builder__gear__item').map((g) => [txt(g.querySelector('.builder__gear__slot')), $$('.builder__gem__icon img', g).map((i) => (/^(?:[a-z]+-)+[a-z]+$/.test(file(i)) ? file(i) : i.alt)).filter(Boolean)]).filter((g) => g[0] && g[1].length);
      if (await tab('Skill Tree', '.viewer-node')) o.skills = $$('.viewer-node.allocated').map((e) => { const i = e.querySelector('.node-icon'); return [file(i), i ? i.alt : '', parseInt(txt(e.querySelector('.node-rank-badge')), 10) || 1]; });
      if (await tab('Paragon', '.paragon__board')) o.boards = $$('.paragon__board').map((b) => {
        const n = b.querySelector('.paragon__board__name');
        return {
          name: n ? [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue).join(' ').trim() : '', glyph: n ? txt(n.querySelector('.paragon__board__name__glyph')).replace(/[()]/g, '') : '',
          rot: Number((b.style.transform.match(/-?\\d+/) || [0])[0]), on: $$('.paragon__board__tile.active', b).map((t) => [...t.classList].filter((c) => /^[rc]\\d+$/.test(c)).sort().reverse().join(' ')),
        };
      });
      if (await tab('Mercenaries', '.skill__tree__merc')) o.mercs = {
        slots: $$('.skill__tree__merc__button__wrapper').map((e) => [txt(e.querySelector('.skill__tree__merc__label')), file(e.querySelector('img')), (e.querySelector('img') || {}).alt || '']),
        picks: [...new Set($$('.skill__tree__item--full img').map((i) => i.alt))],
      };
      // War Plans: the last tab is the season's own tree
      if (await tab('War Plans', '.warplan-tab')) {
        const all = $$('.warplan-tab');
        all[all.length - 1].click();
        await wait(500);
        o.season = $$('.viewer-node.allocated').map((e) => [(e.querySelector('.node-icon') || {}).alt || '', parseInt(txt(e.querySelector('.node-rank-badge')), 10) || 1]);
      }
      return o;
    };
    const input = () => (document.querySelector('.builder__variant__input') || {}).value || '';
    const open = () => { const b = document.querySelector('.build-variant-dropdown .item__arrow__icon'); if (b) b.click(); };
    open(); await wait(200);
    const list = $$('.build-variant-dropdown .dropdown__option').map(txt).slice(0, 8);
    open(); await wait(100);
    if (list.length < 2) return [await one(input())];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (input() !== list[i]) {
        open(); await wait(200);
        const o = $$('.build-variant-dropdown .dropdown__option')[i];
        if (o) o.click();
        for (let n = 0; n < 12 && input() !== list[i]; n++) await wait(100);
        await wait(350);
      }
      if (input() === list[i]) out.push(await one(list[i]));
    }
    return out;
  })()`;

  return { moba, d4b, icy, icyPlanner, gemFr, good, richest, sigOf, D4B_TREES };
});
