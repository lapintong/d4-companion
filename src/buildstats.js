/*
 * What each part of a character gives (skills, Paragon, charms, mercenaries, season), the totals of all of
 * them, and how close a character is to a guide's build. Shared by the renderer and the tests.
 *
 * A row is { key, text: [en, fr], v, mult, group, parts: [{ label: [en, fr], v }] }: `key` is the game's English
 * wording with "#" for the number, `mult` means "x" values: those of items (own: false) add up within a row, those
 * written in the effect of a node, set or skill (own: true) each multiply the rest. `up` is the value once the
 * conditions of the parts marked `when` are met ("while Healthy", "after casting..."); `v` leaves these parts out.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./itemdb.js'), require('./itemread.js'), require('./charmread.js'), require('./setbonus.js'), require('./mercs.js'));
  else root.D4Build = factory(root.D4TreeDb, root.D4ItemDb, root.D4ItemRead, root.D4Charms, root.D4SetBonus, root.D4Mercs);
})(typeof self !== 'undefined' ? self : this, function (Db, Items, R, Charms, SetBonus, Mercs) {
  const N = 21;
  const MAIN = ['strength', 'intelligence', 'willpower', 'dexterity'];
  const both = (t) => (Array.isArray(t) ? t : [t || '', t || '']);
  const round = (n) => Math.round(n * 100) / 100;
  const num = (s) => Number(String(s).replace(/,/g, ''));
  const FR = new Map([...Items.AFFIXES.map((a) => [a[0], a[1]]), ...Db.STATS.map(both)]);
  const plus = (k) => k.replace(/^\+/, '').trim();
  const KNOWN = new Map();
  for (const k of [...FR.keys()]) if (!KNOWN.has(plus(k).toLowerCase())) KNOWN.set(plus(k).toLowerCase(), k);
  const keyOf = (k) => KNOWN.get(plus(k).toLowerCase()) || null;
  const mainKey = (a) => `# ${a[0].toUpperCase()}${a.slice(1)}`;

  // A few combined wordings the game's lists don't have
  const EXTRA = {
    'x#% Non-Physical Damage': 'x#% aux dégâts non physiques',
    'x#% Damage': 'x#% aux dégâts', 'x#% Damage Reduction': 'x#% de réduction des dégâts', '+#% Cast Speed': '+#% à la vitesse d’incantation', '+#% Armor': '+#% d’armure',
    'x#% Critical Strike Damage': 'x#% aux dégâts critiques', '+#% Healing Received': '+#% de soins reçus', '#% Maximum Life': 'Maximum de vie augmenté de #%', '+#% Movement Speed': '+#% à la vitesse de déplacement',
    'x#% Profane and Macabre Damage': 'x#% aux dégâts des compétences profanes et macabres', 'x#% Shadow and Cold Damage': 'x#% aux dégâts d’ombre et de froid', 'x#% Grenade and Trap Damage': 'x#% aux dégâts de grenade et de piège',
    'x#% Attack Speed': 'x#% à la vitesse d’attaque', '#% Block Chance': '#% de chances de bloquer',
  };
  // "x#% Pyromancy Damage" is written like "+#% Pyromancy Damage"
  const wording = (k) => [k, FR.get(k) || EXTRA[k] || (/^x#% /.test(k) && FR.get(`+${k.slice(1)}`) || k).replace(/^\+(?=#)/, 'x')];

  // ---- numbers inside a text ----
  const STATS = ['Attack Speed', 'Cast Speed', 'Movement Speed', 'Critical Strike Chance', 'Critical Strike Damage', 'Damage Reduction', 'Maximum Life', 'Lucky Hit Chance', 'Dodge Chance', 'Block Chance', 'Resource Generation', 'Cooldown Reduction', 'Healing Received', 'Fortify Generation', 'Barrier Generation', 'Vulnerable Damage', 'Overpower Damage', 'Damage Over Time', 'Armor', 'Damage'];
  const ONE = STATS.join('|');
  const WHEN = /\b(while|when|whenever|after|if|for (?:an additional )?[\d.]+ (?:more )?seconds?|lucky hit|up to|against|each|per|every|chance to|to (?:[\w-]+ ){0,3}enem|damage to|to elites|to bosses|enem(?:y|ies)|during|nearby|stack(?:s|ing)?|until|next|within|cast(?:ing)?|deal(?:s|ing)? (?:x?\d))/i;
  /**
   * "You gain +10% Attack Speed" -> [{ key: '+#% Attack Speed', v: 10, mult: false, always: true }].
   * `own`: name of the skill the text belongs to; what only changes that skill is not a stat of the character.
   */
  function numbersIn(text, own) {
    const out = [];
    for (const raw of String(text || '').split(/\n|(?<=[.;:!])\s+(?=[A-Z•])/)) {
      const s = raw.replace(/^[•\s]+/, '').replace(/\b(?:all of your|all|your) skills (deal|gain)\b/gi, 'You $1');
      const add = (sign, n, name, whole) => {
        const stat = STATS.find((x) => x.toLowerCase() === name.toLowerCase());
        const mult = sign === 'x' || (/^damage$/i.test(stat) && /increased/i.test(whole) && sign !== '+');
        const tpl = mult ? `x#% ${stat}` : `+#% ${stat}`;
        const key = (mult && (keyOf(`${tpl} Multiplier`) || (stat === 'Damage' && keyOf('x#% All Damage Multiplier')))) || keyOf(tpl) || tpl;
        if (!num(n) || /^•/.test(raw.trim()) || /'s\b[^.]*$/i.test(s.slice(0, s.indexOf(whole))) || (stat === 'Maximum Life' && /of your/i.test(whole))) return;
        const mine = own && s.toLowerCase().includes(own.toLowerCase());
        const skill = mine || /\bskills?\b|\bdamage (?:is|of)\b/i.test(s.replace(/\ball (?:of your )?skills\b/i, ''));
        const youDeal = /^(you deal|deal|you gain|gain|increases? your|your (?!.*skills)|damage )/i.test(s) && !WHEN.test(s.replace(/deals? x?\d/i, ''));
        // who gets it: "after casting a Defensive Skill, you deal x15%" is for the character, "Fireball deals x15%" isn't
        const at = s.indexOf(whole), before = s.slice(0, at), after = s.slice(at + whole.length);
        const last = (re) => Math.max(-1, ...[...before.matchAll(re)].map((m) => m.index));
        const you = last(/\byou (?:also )?(?:gain|have|deal)\b|\bincreas\w+ your\b|\byour damage\b|\bgrants?\b/gi);
        const it = Math.max(last(/\bskills?\b[^.,]*\b(?:deals?|gains?|have|take)\b|\bit (?:gains|deals|has)\b/gi), own ? last(new RegExp(`\\b${own.replace(/[^\w ]/g, '.')} (?:gains?|deals?|has|now deals)\\b`, 'gi')) : -1);
        const yours = you >= 0 && you > it && !/^\s*(?:with|from)\b/i.test(after);
        out.push({ key, v: num(n), mult, always: !skill && (youDeal || !WHEN.test(s)), own: (skill || it >= 0) && !yours });
      };
      // "Increase Cold damage by x8.4%": a stat of its own when the game has one, otherwise a bonus for a few skills only
      const typed = (sign, n, kind, whole) => {
        const name = kind[0].toUpperCase() + kind.slice(1);
        const key = keyOf(`${sign === 'x' ? 'x' : '+'}#% ${name} Damage${sign === 'x' ? ' Multiplier' : ''}`) || (/^non/i.test(kind) && sign === 'x' ? 'x#% Non-Physical Damage' : null);
        if (key && num(n)) out.push({ key, v: num(n), mult: sign === 'x', own: !!own && s.toLowerCase().includes(own.toLowerCase()), always: !WHEN.test(s.replace(whole, '')) && !/^\s*(?:to|against|from|while|with)\b/i.test(s.slice(s.indexOf(whole) + whole.length)) });
      };
      const OF = '(?:Cold|Fire|Lightning|Poison|Shadow|Holy|Physical|Non-Physical|Vulnerable)';
      const kinds = [...s.matchAll(new RegExp(`\\b(?:(${OF}) and )?(${OF}) damage(?: is increased)? by ([+x]?)(\\d[\\d.,]*)%`, 'gi'))].flatMap((m) => [[m[3], m[4], m[2], m[0]], ...(m[1] ? [[m[3], m[4], m[1], m[0]]] : [])])
        .concat([...s.matchAll(new RegExp(`([+x]?)(\\d[\\d.,]*)% (?:increased |bonus |additional )?(${OF}) damage\\b`, 'gi'))].map((m) => [m[1], m[2], m[3], m[0]]));
      for (const k of kinds) typed(k[0], k[1].replace(/[.,]$/, ''), k[2], k[3]);
      if (kinds.length) continue;
      // "Pyromancy and Shock Skills deal x20% increased damage": a stat for each of these kinds of skills
      const types = s.match(/((?:[A-Z][\w-]+(?:, (?:and |or )?| and | or ))*[A-Z][\w-]+) Skills (?:deal|gain) ([+x]?)(\d[\d.,]*)% (?:increased |bonus |additional )?damage\b/);
      if (types) {
        const names = types[1].split(/, (?:and |or )?| and | or /).filter((t) => t !== 'Your' && t !== 'All');
        if (names.length && names.every((t) => keyOf(`+#% ${t} Damage`))) { for (const t of names) out.push({ key: types[2] === '+' ? keyOf(`+#% ${t} Damage`) : `x#% ${t} Damage`, v: num(types[3]), mult: types[2] !== '+', own: false, always: !WHEN.test(s.replace(types[0], '')) }); continue; }
      }
      // the last line of a glyph: "Increase Conjuration Skill damage by x14%", "Increase damage to Elites by x14%"
      const inc = s.match(/\bincreases? (?:your )?(?:([A-Z][\w ]*?)(?: skills?)? damage|damage ((?:to|while) [\w -]+?)) by x(\d[\d.,]*)%/i);
      if (inc) {
        const rest = inc[2] && inc[2].replace(/targets$/, 'Enemies').replace(/ form$/, '');
        const names = inc[1] ? [`${inc[1]} Damage`, `${inc[1].replace(/s$/, '')} Damage`] : [`Damage ${rest}`, `Damage ${rest} Form`];
        const key = /^to Vulnerable/i.test(rest || '') ? 'x#% Vulnerable Damage Multiplier' : names.map((x) => keyOf(`+#% ${x}`)).filter(Boolean).map((k) => k.replace(/^\+/, 'x'))[0];
        if (key) { out.push({ key: keyOf(`${key} Multiplier`) || key, v: num(inc[3]), mult: true, own: false, always: !WHEN.test(inc[1] || rest || '') && !rest }); continue; }
      }
      const used = [];
      // "You deal x25% increased Critical Strike Damage to enemies..."
      for (const m of s.matchAll(/x(\d[\d.,]*)% (?:increased |bonus |additional )?(Critical Strike Damage|Damage) to (?!you\b)(Vulnerable\b)?/gi)) {
        used.push(m.index);
        const n = m[1].replace(/[.,]$/, ''), k = out.length;
        add('x', n, m[2], m[0]);
        if (out.length > k) { out[k].always = false; if (m[3] && /^damage$/i.test(m[2])) out[k].key = 'x#% Vulnerable Damage Multiplier'; }
      }
      for (const m of s.matchAll(new RegExp(`(^|[^\\w.,])([+x]?)(\\d[\\d.,]*)% (?:of your |increased |bonus |additional |more |total )*(${ONE})\\b(?! (?:to|from|over|bonus|immunity))`, 'gi'))) { used.push(m.index); add(m[2], m[3].replace(/[.,]$/, ''), m[4], m[0]); }
      if (!used.length) for (const m of s.matchAll(new RegExp(`(?<!\\b(?!increases?\\b|your|all|the|and)[\\w-]+ )\\b(${ONE})(?: is| are)?(?: further)?(?: increased)? by (?:an additional )?([+x]?)(\\d[\\d.,]*)%`, 'gi'))) add(m[2], m[3].replace(/[.,]$/, ''), m[1], 'increased');
    }
    return out;
  }

  // ---- adding rows up ----
  function adder() {
    const rows = new Map();
    return {
      add(key, v, label, extra = {}) {
        if (!Number.isFinite(v) || !v) return;
        const id = `${plus(key).toLowerCase()}|${extra.rest || ''}`;
        if (!rows.has(id)) { const text = extra.text || wording(key); rows.set(id, { key, text, rest: extra.restV || [], mult: /^x#/.test(key), parts: [], group: groupOf(key) }); }
        const r = rows.get(id), own = !!extra.own, when = !!extra.when;
        const same = !(r.mult && own) && r.parts.find((p) => p.label[0] === both(label)[0] && p.own === own && p.when === when && p.src === extra.src);
        if (same) same.v += v; else r.parts.push({ label: both(label), v, own, when, src: extra.src });
      },
      /** What a text gives: numbers that always apply, and those that need a condition. */
      text(t, own, label, times = 1) {
        const list = numbersIn(t, own).filter((e) => e.always || !e.own);
        // conditions of one text can exclude each other ("if they are the same..."): only the best one counts
        for (const e of list) if (e.always || !e.mult || e === list.filter((x) => !x.always && x.key === e.key).sort((a, b) => b.v - a.v)[0]) this.add(e.key, e.v * times, label, { own: true, when: !e.always });
      },
      list() {
        const order = ['core', 'offense', 'defense', 'skills', 'other'];
        return [...rows.values()].map((r) => ({ ...r, v: valueOf(r, r.parts.filter((p) => !p.when)), up: valueOf(r, r.parts) }))
          .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || plus(a.key).replace(/^\W+/, '').localeCompare(plus(b.key).replace(/^\W+/, '')));
      },
    };
  }
  /** Items' multipliers of one kind add up, each effect multiplies the rest. */
  const factorOf = (parts) => parts.reduce((f, p) => (p.own ? f * (1 + p.v / 100) : f), 1 + parts.reduce((s, p) => s + (p.own ? 0 : p.v), 0) / 100);
  const valueOf = (r, parts) => round(r.mult ? (factorOf(parts) - 1) * 100 : parts.reduce((s, p) => s + p.v, 0));
  function groupOf(key) {
    if (/ (Strength|Intelligence|Willpower|Dexterity|All Stats)$/.test(key)) return 'core';
    if (/^\+?# (Ranks? )?to /.test(key)) return 'skills';
    if (/Resist|Armor|Maximum Life|Life |Damage Reduction|Dodge|Block|Barrier|Healing|Fortify|Impairment|Thorns/.test(key)) return 'defense';
    if (/Damage|Critical|Speed|Vulnerable|Overpower|Lucky Hit/.test(key) && !/Movement/.test(key)) return 'offense';
    return 'other';
  }

  // ---- node trees ----
  // Choices are numbers of nodes: they only mean something with the season's data they were made on
  const sigOf = (tree) => `s${Db.SEASON.number}-${tree.nodes.length}`;
  const picksOf = (saved, tree) => (saved && saved.for === sigOf(tree) && saved.picks) || {};
  const textOf = (n, rank) => both(n.ranks ? n.ranks[Math.min(rank, n.ranks.length) - 1] : n.d);
  /** picks: { node index: rank } -> { rows, effects: [{ i, name, text, rank, of }], points } */
  function treeStats(tree, picks) {
    const sum = adder();
    const effects = [];
    let points = 0;
    const single = []; // what changes one skill only
    const skillOf = new Map(tree.nodes.filter((n) => n.t === 'skill').map((n) => [n.p, n]));
    for (const [k, rank] of Object.entries(picks || {})) {
      const n = tree.nodes[k];
      if (!n || !n.n || !(rank > 0)) continue;
      points += n.t === 'skill' ? Math.min(rank, n.m) : rank;
      const text = textOf(n, rank);
      const of = n.t === 'mod' ? skillOf.get(n.p) : null;
      effects.push({ i: Number(k), name: both(n.n), text, rank, max: n.m, type: n.t, of: of ? both(of.n) : null, skill: n.p });
      const own = both((of || n).n)[0];
      sum.text(text[0], n.t === 'pass' && !of ? null : own, of ? [`${both(of.n)[0]}: ${both(n.n)[0]}`, `${both(of.n)[1]} : ${both(n.n)[1]}`] : n.n, !n.ranks && n.t === 'pass' ? rank : 1);
      if (n.t === 'skill' || of) for (const e of numbersIn(text[0], own)) if (e.own) single.push({ ...e, skill: own });
    }
    return { rows: sum.list(), effects, points, single };
  }

  // ---- Paragon ----
  const radius = (level) => (level >= 50 ? 5 : level >= 25 ? 4 : 3);
  function turned(i, rot) { // cell of the board as defined -> where it is once turned clockwise
    let x = i % N, y = Math.floor(i / N);
    for (let k = 0; k < (rot & 3); k++) [x, y] = [N - 1 - y, x];
    return y * N + x;
  }
  const socketOf = (board) => { const k = Object.keys(board.cells).find((c) => Db.NODES[board.cells[c]].r === 's'); return k === undefined ? -1 : Number(k); };
  function inRange(board, level) {
    const s = socketOf(board);
    if (s < 0) return new Set();
    const r = radius(level);
    return new Set(Object.keys(board.cells).map(Number).filter((c) => c !== s && Math.abs((c % N) - (s % N)) + Math.abs(Math.floor(c / N) - Math.floor(s / N)) <= r));
  }
  const attrOf = (statIndex) => { const m = both(Db.STATS[statIndex])[0].match(/^\+?# (Strength|Intelligence|Willpower|Dexterity)$/); return m ? m[1].toLowerCase() : null; };
  const glyphValue = (g, level) => g.a.start + g.a.step * (Math.max(1, level) - 1);
  const fill = (t, v) => both(t).map((s, k) => s.replace('#', (k ? String(round(v)).replace('.', ',') : String(round(v)))));

  /** boards: [{ id, rot, on: [cells], glyph: { id, level } | null }] in the order they were attached; have: the character's four attributes. */
  function paragonStats(cls, boards, have = {}) {
    const C = Db.CLASSES[cls];
    const sum = adder();
    const effects = [], info = [];
    let points = 0;
    const list = (boards || []).map((b, at) => ({ ...b, at, def: b && C && C.boards.find((x) => x.id === b.id) })).filter((b) => b.def);
    // attributes given by the boards themselves, when the character screen wasn't captured
    const own = Object.fromEntries(MAIN.map((a) => [a, 0]));
    for (const b of list) for (const c of b.on) for (const [k, v] of (Db.NODES[b.def.cells[c]] || {}).a || []) { const a = attrOf(k); if (a) own[a] += v; }
    const attr = (a) => (have[a] != null ? have[a] : own[a]);
    for (const b of list) {
      const name = both(b.def.n);
      const g = b.glyph && C.glyphs.find((x) => x.id === b.glyph.id);
      const s = socketOf(b.def);
      const active = g && b.on.includes(s);
      const level = active ? Math.max(1, b.glyph.level || 1) : 0;
      const range = active ? inRange(b.def, level) : new Set();
      const boost = active && g.a.nodes ? glyphValue(g, level) / 100 : 0;
      const inside = Object.fromEntries(MAIN.map((a) => [a, 0]));
      const out = { at: b.at, name, points: 0, rares: [], glyph: null };
      for (const c of b.on) {
        const id = b.def.cells[c], n = Db.NODES[id];
        if (!n) continue;
        if (!/^StartNode/.test(id)) { points++; out.points++; }
        const up = boost && range.has(c) && n.r === g.a.nodes ? 1 + boost : 1;
        const met = !n.q || n.q.every(([a, base, per]) => attr(a) >= base + per * b.at);
        const bonus = n.b && met ? n.b : [];
        if (n.b) out.rares.push({ name: both(n.n), met, need: n.q.map(([a, base, per]) => [a, base + per * b.at]) });
        (n.a || []).forEach(([k, v], i) => {
          const a = attrOf(k);
          if (a && range.has(c)) inside[a] += v;
          const t = both(Db.STATS[k]);
          const x = v * up * (bonus.includes(i) ? 2 : 1);
          sum.add(a ? mainKey(a) : keyOf(t[0]) || t[0], x, name, a ? {} : { text: t });
        });
        if (n.d) effects.push({ name: both(n.n), text: both(n.d), board: name, type: 'legendary' });
        if (n.d) sum.text(both(n.d)[0], null, n.n);
      }
      if (active) {
        const lines = [];
        const v = g.a.from ? glyphValue(g, level) * Math.floor(inside[g.a.from] / 5) : glyphValue(g, level);
        const main = fill(g.a.from ? both(g.a.d).map((t) => t) : g.a.d, glyphValue(g, level));
        lines.push(main);
        const need = (g.q || []).map(([a, n]) => [a, n, inside[a]]);
        const extra = !!g.x && need.every(([, n, h]) => h >= n);
        if (extra) lines.push(both(g.x));
        if (g.l && level > 50) lines.push(fill(g.l.d, g.l.start + g.l.step * (level - 1)));
        out.glyph = { name: both(g.n), level, radius: radius(level), need, met: extra, from: g.a.from || null, inside: g.a.from ? inside[g.a.from] : null, total: round(v) };
        effects.push({ name: both(g.n), text: [lines.map((l) => l[0]).join('\n'), lines.map((l) => l[1]).join('\n')], board: name, type: 'glyph', total: g.a.from ? round(v) : null });
        // "For every 5 Intelligence..., your Pyromancy Skills deal +#% increased damage": one stat of the list when it is known
        if (g.a.from) {
          const d = both(g.a.d)[0];
          const skills = d.match(/([\w' -]+?) skills (?:deal|gain) \+#% increased damage\.?$/i);
          const what = d.match(/you (?:deal|gain) \+#% (?:increased )?(.+?)\.?$/i);
          const names = skills ? [`${skills[1].replace(/^.*(?:range,|your) */i, '').trim()} Damage`] : what ? [what[1], what[1].replace(/targets$/, 'Enemies'), what[1].replace(/^damage to vulnerable targets$/i, 'Vulnerable Damage'), what[1].replace(/^damage with (?:your )?(.+) skills$/i, '$1 Damage')] : [];
          const key = names.map((n) => keyOf(`+#% ${n}`)).find(Boolean);
          if (key) sum.add(key, round(v), g.n);
        }
        for (const l of lines.slice(1)) sum.text(l[0], null, g.n);
      }
      info.push(out);
    }
    return { rows: sum.list(), effects, points, boards: info };
  }

  // ---- charms, mercenaries, season ----
  const slotLabel = (s) => [`charm:${s}`, `charm:${s}`]; // the page puts the slot's name in place of it
  function itemRows(items, sum, label) {
    for (const r of R.totals(items)) {
      if (!r.key || !r.v || !r.v.length) continue;
      const rest = r.v.slice(1);
      for (const p of r.parts) if (p.value != null) sum.add(r.key, p.value, p.from ? wording(p.from) : label(p.slot), { rest: rest.join('/'), restV: rest });
    }
  }
  /**
   * Stats tied to a set ("Tal Rasha's Threefold Way: +8% Fire Damage"), on a seal or on Horadric gear. Weapons and armor
   * only give theirs once the set has its first bonus. Damage given this way multiplies (patch 3.3.0).
   */
  function setRows(items, sum, label, active) {
    for (const l of Charms.setLines(items)) {
      if (!l.stat || l.own || (active && !active.some((s) => s.set === l.set && s.tiers.some((t) => t[2])))) continue;
      const kind = damageKind(l.stat.key);
      const x = l.stat.key.replace(/^\+/, 'x');
      const key = kind !== null && /^\+/.test(l.stat.key) ? keyOf(`${x} Multiplier`) || (kind === '' ? 'x#% All Damage Multiplier' : x) : l.stat.key;
      sum.add(key, l.stat.v[0], label(l.slot));
    }
  }
  /** The talisman. gear: what the character wears, for the pieces it adds to a set. */
  function charmStats(charms, extra, gear, cls) {
    const sum = adder();
    itemRows(charms, sum, slotLabel);
    setRows(charms, sum, slotLabel);
    const sets = Charms.activeSets(charms, extra, gear, cls);
    const effects = [];
    for (const [slot, it] of Object.entries(charms || {})) if (it && it.power) effects.push({ name: it.ref ? [it.ref.en, it.ref.fr] : both(it.name), text: both(it.power.text), slot, type: 'charm' });
    for (const s of sets) {
      const n = both(Db.SETS[s.set].n), name = (need) => [`${n[0]} (${need})`, `${n[1]} (${need})`];
      for (const [need, t, on] of s.tiers) if (on) effects.push({ name: name(need), text: both(t), type: 'set' });
      for (const g of SetBonus.gives(n[0], s.tiers)) sum.add(keyOf(g.key) || g.key, g.v, name(g.need), { own: true, when: g.when });
    }
    return { rows: sum.list(), sets, effects, rules: Charms.sealRules(charms) };
  }

  /** What one mercenary gives when hired. mercs: { id: { picks }, hired: id, second: { id, skill, when } } */
  function mercStats(mercs, id, sum = adder()) {
    const m = Db.MERCS[id];
    if (!m) return { rows: [], effects: [], points: 0 };
    const s = treeStats(m.tree, picksOf(mercs && mercs[id], m.tree));
    for (const e of s.effects) for (const g of Mercs.gives(id, e.name[0])) sum.add(keyOf(g.key) || g.key, g.v, e.name, { own: true, when: g.when });
    return { rows: sum.list(), effects: s.effects, points: s.points };
  }
  /** What both mercenaries give: the hired one with its whole tree, the reinforcement with its one skill, when it comes. */
  function mercsStats(mercs) {
    const sum = adder();
    const { effects, points } = mercStats(mercs, mercs && mercs.hired, sum);
    const s = Mercs.second(mercs), skill = s && Mercs.skillsOf(s.id).find((x) => x.name === s.skill);
    if (!skill) return { rows: sum.list(), effects, points };
    const name = both(skill.node.n), who = both(Db.MERCS[s.id].n);
    const label = [`${name[0]} (${who[0]}, reinforcement)`, `${name[1]} (${who[1]}, renfort)`];
    for (const g of Mercs.gives(s.id, s.skill)) sum.add(keyOf(g.key) || g.key, g.v, label, { own: true, when: true });
    return { rows: sum.list(), effects: [...effects, { name: label, text: both(skill.node.d).map(Mercs.short), type: 'skill' }], points: points + 1 };
  }

  // ---- everything together ----
  const BASE = [['+#% Critical Strike Chance', 5], ['+#% Critical Strike Damage', 50]];
  const CLASS_MAIN = { barbarian: 'strength', druid: 'willpower', necromancer: 'intelligence', rogue: 'dexterity', sorcerer: 'intelligence', spiritborn: 'dexterity', paladin: 'strength', warlock: 'willpower' };
  // Damage given by 10 points of the main attribute, in % (patch 3.2.1)
  const PER_10 = { barbarian: 0.8, druid: 1.625, necromancer: 1.625, paladin: 1.625, sorcerer: 1.625, rogue: 1.25, spiritborn: 1.25, warlock: 1.25 };
  const SOURCES = ['gear', 'skills', 'paragon', 'charms', 'merc', 'season'];

  // Paragon starts at the highest level: until then, only the gear and the skills count
  const MAX_LEVEL = 70;
  const levelOf = (char) => (char && char.level >= 1 && char.level <= MAX_LEVEL ? char.level : MAX_LEVEL);
  const fullLevel = (char) => levelOf(char) === MAX_LEVEL;

  /** What each subtab gives. have: the attributes to judge Paragon's rare nodes on. */
  function sources(char, have) {
    const C = Db.CLASSES[char.cls], full = fullLevel(char);
    const gear = adder();
    const gearLabel = (s) => [`slot:${s}`, `slot:${s}`];
    itemRows(char.gear, gear, gearLabel);
    const talisman = charmStats(char.charms, char.setExtra, char.gear, char.cls);
    setRows(char.gear, gear, gearLabel, full ? talisman.sets : []);
    const out = { gear: { rows: gear.list(), effects: [], n: Object.keys(char.gear || {}).length } };
    if (C && char.skills) { const s = treeStats(C.tree, picksOf(char.skills, C.tree)); out.skills = { ...s, n: s.points }; }
    if (!full) return out;
    if (C && char.paragon) { const p = paragonStats(char.cls, char.paragon, have); out.paragon = { ...p, n: p.boards.length }; }
    if (char.charms) out.charms = { ...talisman, n: Object.keys(char.charms).length };
    if (char.mercs) { const m = mercsStats(char.mercs); if (char.mercs.hired || m.points) out.merc = { ...m, n: m.points }; }
    if (char.season) { const s = treeStats(Db.SEASON.tree, picksOf(char.season, Db.SEASON.tree)); out.season = { ...s, n: s.points }; }
    return out;
  }
  const rowSum = (rows, key) => { const r = (rows || []).find((x) => plus(x.key) === plus(key) && !x.rest.length); return r ? r.v : 0; };

  /** The four attributes: the character page when it was captured (it counts everything), else the sum of all subtabs. */
  function attributes(char) {
    const page = char.stats || {};
    if (MAIN.every((a) => page[a] != null)) return Object.fromEntries(MAIN.map((a) => [a, page[a]]));
    const all = Object.values(sources(char, page));
    return Object.fromEntries(MAIN.map((a) => [a, page[a] != null ? page[a] : round(all.reduce((s, x) => s + rowSum(x.rows, mainKey(a)), 0))]));
  }

  function globalStats(char, opt) {
    const sum = adder();
    for (const [k, v] of BASE) sum.add(keyOf(k) || k, v, ['Base value', 'Valeur de base'], { src: 'base' });
    const have = attributes(char);
    const from = sources(char, have);
    const effects = [];
    for (const [kind, res] of Object.entries(from)) {
      const tag = kind === 'paragon' ? ['Paragon', 'Parangon'] : null;
      for (const r of res.rows) for (const p of r.parts) sum.add(r.key, p.v, tag ? [`${tag[0]}: ${p.label[0]}`, `${tag[1]} : ${p.label[1]}`] : p.label, { text: r.text, rest: (r.rest || []).join('/'), restV: r.rest, own: p.own, when: p.when, src: kind });
      effects.push(...res.effects.map((e) => ({ ...e, kind })));
    }
    // the main attack: what changes this skill alone counts too. Unless chosen, the skill that is improved the most.
    const single = (from.skills && from.skills.single) || [];
    const picked = effects.filter((e) => e.kind === 'skills' && e.type === 'skill');
    const gain = (e) => single.filter((x) => x.skill === e.name[0] && x.mult && damageKind(x.key) !== null).reduce((f, x) => f * (1 + x.v / 100), 1);
    const power = (e) => { const h = skillHit(char, e.name[0]); return h ? h.hit + h.dot : 0; };
    const best = [...picked].sort((a, b) => gain(b) - gain(a) || power(b) - power(a) || b.rank - a.rank)[0];
    const skill = opt && opt.skill !== undefined ? opt.skill : best ? best.name[0] : '';
    const extra = single.filter((x) => x.skill === skill).map((x) => ({ key: x.key, mult: x.mult, rest: [], parts: [{ v: x.v, own: true, when: false, src: 'skills' }] }));
    const src = Object.fromEntries(SOURCES.map((s) => [s, from[s] ? from[s].n : 0]));
    const rows = sum.list();
    return { rows, effects, src, attributes: have, skill, skills: picked.map((e) => e.name), sim: simulate(char, [...rows, ...extra], have, opt, skill), ...weigh(char, [...rows, ...extra], have, opt) };
  }

  /**
   * Which damage a row is about: "+#% Fire Damage" -> 'Fire', "+#% Damage to Elites" -> 'to Elites', '' when it
   * always counts, null when the row isn't damage of the character.
   */
  function damageKind(key) {
    const m = key.match(/^([+x])#% (.*)$/);
    if (!m || /Reduction|Double Damage|Duration|Chance|Thorns/.test(key)) return null;
    const t = m[2].replace(/ Multiplier$/, '');
    if (!/\bDamage\b/.test(t)) return null;
    if (/^(All )?Damage$/.test(t)) return '';
    if (/^Critical Strike Damage$/.test(t)) return 'crit';
    return t.replace(/ Damage$/, '').replace(/^Damage (?=\w)/, '').replace(/ #/g, '') || '';
  }
  const ELEMENTS = /^(Cold|Fire|Lightning|Poison|Shadow|Holy|Physical|Non-Physical|)$/;

  /**
   * What the rows amount to together. opt.off: kinds of damage that don't apply to the player's attack; opt.sure: true
   * to leave out what needs a condition.
   *   damage = (1 + main attribute) x (1 + sum of "+") x (1 + sum of items' "x" of all damage and of its element)
   *            x every other "x" x critical strikes on average x Vulnerable
   */
  // opt.tune: values read on the game's stats panel, which replace the calculated ones: attr, chance (%), crit and vul (whole
  // multipliers), weapon (damage); mult multiplies what is left.
  function measure(char, rows, have, opt, without) {
    const tune = (opt && opt.tune) || {};
    const off = new Set((opt && opt.off) || []);
    const partsOf = (r) => r.parts.filter((p) => p.src !== without && !(opt && opt.sure && p.when));
    const total = (...keys) => rows.filter((r) => keys.includes(plus(r.key)) && !r.rest.length).reduce((s, r) => s + partsOf(r).reduce((x, p) => x + p.v, 0), 0);
    const main = CLASS_MAIN[char.cls];
    // the page's attribute counts every subtab: without one of them, its share goes
    const lost = without ? rows.filter((r) => r.key === mainKey(main) || plus(r.key) === plus(mainKey(main))).reduce((s, r) => s + r.parts.filter((p) => p.src === without).reduce((x, p) => x + p.v, 0), 0) : 0;
    const attr = main ? Math.max(0, (tune.attr ?? have[main]) - lost) : 0;
    let add = 0, critAdd = 0, bucket = 0, times = 1, critTimes = 1, vulTimes = 1;
    const vulnerable = !off.has('Vulnerable');
    for (const r of rows) {
      const kind = damageKind(r.key);
      if (kind === null || (kind !== 'crit' && off.has(kind))) continue;
      const parts = partsOf(r);
      if (!r.mult) { const v = parts.reduce((s, p) => s + (p.src === 'base' ? 0 : p.v), 0); if (kind === 'crit') critAdd += v; else add += v; continue; }
      const own = factorOf(parts.filter((p) => p.own)), items = parts.reduce((s, p) => s + (p.own ? 0 : p.v), 0);
      if (kind === 'crit') critTimes *= own * (1 + items / 100);
      else if (kind === 'Vulnerable') vulTimes *= own * (1 + items / 100);
      else if (ELEMENTS.test(kind)) { bucket += items; times *= own; } else times *= own * (1 + items / 100);
    }
    const A = 1 + add / 100;
    const chance = tune.chance ?? Math.min(100, total('#% Critical Strike Chance'));
    const crit = tune.crit ?? ((A + critAdd / 100) / A) * 1.5 * critTimes;
    const factors = { main: 1 + (attr * (PER_10[char.cls] || 0)) / 1000, add: A, mult: (1 + bucket / 100) * times * (tune.mult ?? 1), crit: 1 + (chance / 100) * (crit - 1), vulnerable: vulnerable ? tune.vul ?? 1.2 * vulTimes : 1 };
    return {
      factors, damage: Object.values(factors).reduce((a, b) => a * b, 1), attr, chance, crit, critAdd, critTimes, vulTimes,
      armor: total('# Armor') * (1 + total('#% Total Armor', '#% Armor') / 100), life: total('# Maximum Life') * (1 + total('#% Maximum Life') / 100),
    };
  }
  // ---- the damage of one attack ----
  const DOT_ONLY = /^(Over Time|.* Over Time|Bleeding|Burning|Poisoning|Corrupting|Frostbite)$/;
  const ON_TARGET = /^(to|while|when|for|per|on|against)\b/; // the enemy or the moment has to be right
  const NAMED = /^(.+ )?Critical Strike( and Vulnerable)?$|^Overpower Critical$/; // "Pyromancy Critical Strike": only on such a hit
  /** Smallest and biggest hit of the weapon around its average, as written on it ("[1,580 - 2,370] Damage per Hit"). */
  function weaponSpread(char) {
    for (const it of Object.values(char.gear || {})) for (const s of (it && it.stats) || []) {
      const m = s.kind === 'base' && /damage per hit|d[ée]g[âa]ts par coup/i.test(s.text || '') && String(s.text).match(/([\d.,\s\u00a0\u202f]+)[-–]([\d.,\s\u00a0\u202f]+)/);
      const [a, b] = m ? [m[1], m[2]].map((x) => Number(x.replace(/\D/g, ''))) : [];
      if (a > 0 && b > a && b < a * 4) return { low: (2 * a) / (a + b), high: (2 * b) / (a + b), read: true };
    }
    return { low: 0.8, high: 1.2, read: false };
  }
  /**
   * Damage of one weapon hit. The character page's Weapon Damage is per second: one hit times the weapon's speed, which
   * comes from the stats panel (sheetstats.js), or else from the weapons ("1.20 Attacks per Second").
   * -> { hit, speed: null when it isn't known: the damage per second is then used as it is }
   */
  function weaponHit(char) {
    const page = (char.stats && char.stats.weaponDamage) || 0, fine = (n) => n >= 0.5 && n <= 3;
    const panel = char.sheet && char.sheet.rows && char.sheet.rows['Weapon Speed'];
    const speeds = Object.values(char.gear || {}).flatMap((it) => (it && it.stats) || []).filter((s) => s.kind === 'base')
      .map((s) => String(s.text || '').match(/(\d[.,]\d{1,2})\s*(?:attacks per second|attaques? par seconde)/i)).filter(Boolean).map((m) => Number(m[1].replace(',', '.'))).filter(fine);
    const speed = panel && fine(panel.v) ? panel.v : speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : null;
    return { hit: speed ? Math.round(page / speed) : page, speed };
  }
  /** A skill's own damage in % of the weapon's, [hit, over time], at the rank taken: +10% of it per rank, +5% more every five. */
  function skillHit(char, name) {
    const C = Db.CLASSES[char.cls], nodes = C ? C.tree.nodes : [];
    const i = nodes.findIndex((n) => n.t === 'skill' && both(n.n)[0] === name);
    if (i < 0 || !nodes[i].w) return null;
    const rank = Math.max(1, picksOf(char.skills, C.tree)[i] || 1), up = 1 + 0.1 * (rank - 1) + 0.05 * Math.floor(rank / 5);
    return { rank, hit: round(nodes[i].w[0] * up), dot: round(nodes[i].w[1] * up) };
  }
  /**
   * What one attack deals, in damage (or in % of the weapon's when the character page wasn't captured).
   * opt.off and opt.sure as in measure; opt.hit, opt.dot: the skill's damage in %, instead of the game data's.
   *   lowest: smallest weapon hit, no critical strike, target not Vulnerable, no condition met
   *   average: average weapon hit, critical strikes at their chance, the rest as chosen by the player
   *   highest: biggest weapon hit, critical strike, target Vulnerable, every condition met
   */
  function simulate(char, rows, have, opt, skill) {
    const off = (opt && opt.off) || [], sure = !!(opt && opt.sure);
    const own = skillHit(char, skill), size = { hit: opt && opt.hit != null ? opt.hit : own ? own.hit : 100, dot: opt && opt.dot != null ? opt.dot : own ? own.dot : 0 };
    const weapon = (opt && opt.tune && opt.tune.weapon) || weaponHit(char).hit, spread = weaponSpread(char);
    const kinds = [...new Set(rows.map((r) => damageKind(r.key)).filter(Boolean))];
    const at = ({ crit = false, vul = false, bare = false, dot = false }) => {
      const no = kinds.filter((k) => (!dot && DOT_ONLY.test(k)) || (k !== 'crit' && NAMED.test(k) && (!crit || (/Vulnerable/.test(k) && !vul))) || (bare && ON_TARGET.test(k)));
      const m = measure(char, rows, have, { tune: opt && opt.tune, sure: bare || sure, off: [...off.filter((k) => k !== 'Vulnerable'), ...no, ...(vul ? [] : ['Vulnerable'])] });
      const f = { main: m.factors.main, add: m.factors.add, mult: m.factors.mult, crit: crit ? m.crit : 1, vulnerable: m.factors.vulnerable };
      return { ...m, f, all: Object.values(f).reduce((a, b) => a * b, 1) };
    };
    const marked = !off.includes('Vulnerable'), base = weapon || 100;
    const chance = Math.min(100, Math.max(0, at({}).chance)) / 100;
    const states = [[false, false], [false, true], [true, false], [true, true]].map(([crit, vul]) => {
      const m = at({ crit, vul }), v = (base * size.hit * m.all) / 100;
      return { crit, vul, low: v * spread.low, avg: v, high: v * spread.high, m };
    });
    const find = (crit, vul) => states.find((s) => s.crit === crit && s.vul === vul);
    const least = at({ bare: true }), no = find(false, marked).m, yes = find(true, marked).m;
    // the highest hit has every condition, also when the player leaves them out of the average
    const full = sure ? simulate(char, rows, have, { ...opt, sure: false, hit: size.hit, dot: size.dot }, skill) : null;
    const best = full ? full.steps.high : { weapon: base * spread.high, ...find(true, true).m.f, total: find(true, true).high };
    const avg = no.all * (1 - chance) + yes.all * chance;
    const steps = {
      low: { weapon: base * spread.low, ...least.f, total: (base * spread.low * size.hit * least.all) / 100 },
      avg: { weapon: base, ...no.f, crit: avg / no.all, total: (base * size.hit * avg) / 100 },
      high: best,
    };
    const over = (o) => at({ ...o, dot: true }), whole = over({ vul: marked });
    const dot = size.dot ? {
      low: (base * spread.low * size.dot * over({ bare: true }).all) / 100, avg: (base * size.dot * whole.all) / 100, high: full ? full.dot.high : (base * spread.high * size.dot * over({ vul: true }).all) / 100,
      boost: whole.all / no.all, // what the bonuses to damage over time alone add
    } : null;
    const all = Object.fromEntries(['low', 'avg', 'high'].map((k) => [k, steps[k].total + (dot ? dot[k] : 0)]));
    return {
      all, // the hit and what follows over time
      unit: weapon ? 'damage' : 'percent', weapon, speed: opt && opt.tune && opt.tune.weapon ? 1 : weaponHit(char).speed, spread, size, own, chance: round(chance * 100), marked, states: states.map(({ m, ...s }) => s), steps, dot,
      crit: { base: 1.5, add: round(yes.critAdd), times: round(yes.critTimes), all: yes.crit, avg: avg / no.all },
      vulnerable: { base: 1.2, times: round(find(false, true).m.vulTimes), all: find(false, true).m.factors.vulnerable, gain: find(false, true).m.all / find(false, false).m.all },
    };
  }

  /** The totals that every subtab weighs on, and how much each one does. */
  function weigh(char, rows, have, opt) {
    const all = measure(char, rows, have, opt);
    const kinds = [...new Set(rows.map((r) => damageKind(r.key)).filter((k) => k && k !== 'crit'))].sort();
    const weights = SOURCES.map((s) => {
      const m = measure(char, rows, have, opt, s);
      return { src: s, damage: round(all.damage / m.damage), attr: round(all.attr - m.attr), chance: round(all.chance - m.chance), armor: Math.round(all.armor - m.armor), life: Math.round(all.life - m.life) };
    });
    const weapon = (opt && opt.tune && opt.tune.weapon) || weaponHit(char).hit;
    const hit = weapon ? Math.round(weapon * all.damage) : null;
    return { total: { ...all, main: CLASS_MAIN[char.cls] || null, hit }, weights, kinds };
  }

  // ---- comparison with a guide ----
  const statName = (k) => R.plain(k).replace(/\([^)]*\)/g, ' ').replace(/[+x]?#%?/g, ' ').replace(/\branks? to\b/g, 'to').replace(/\bper (?:5 seconds|second)\b/g, 'regeneration').replace(/\bup to a\b/g, ' ').replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  function wants(stat, key, cls) {
    const k = statName(key);
    return stat.split(/\s*\/\s*/).some((part, i, all) => {
      let s = statName(part);
      if (s === 'main stat') s = CLASS_MAIN[cls];
      if (all.length > 1 && /skills$/.test(statName(all[all.length - 1])) && i < all.length - 1 && /^to /.test(s)) s += ' skills';
      if (all.length > 1 && /multiplier$/.test(statName(all[all.length - 1])) && !/multiplier$/.test(s)) s += ' damage multiplier';
      if (k === s || k === `${s} skills`) return true;
      // "x28% Fire and Holy Damage Multiplier" gives both
      const pair = k.match(/^(\w+) and (\w+) damage multiplier$/);
      if (pair && (s === `${pair[1]} damage multiplier` || s === `${pair[2]} damage multiplier`)) return true;
      if (k === 'all stats' && MAIN.includes(s)) return true;
      if (k === 'resistance to all elements' && /^(\w+ resistance|resistances)$/.test(s)) return true;
      return /^(lucky hit|evade|attacks)\b/.test(s) && k.startsWith(s);
    });
  }
  const sameName = (a, b) => { const c = (s) => R.plain(s).replace(/\b(the|of|aspect|de|du|des|la|le)\b/g, ' ').replace(/[^a-z]+/g, ''); const x = c(a), y = c(b); return !!x && !!y && (x === y || Charms.likeness(x, y) > 0.9); };
  /** Percentages of the guide's wishes that the character meets. Parts that one side doesn't have are left out. */
  function compare(char, build) {
    const slots = R.slotsFor(char.cls);
    const free = { ...char.gear };
    const open = new Set(slots);
    const pieces = [];
    const place = { weapon2h: ['weapon'], focus: ['offhand'], shield: ['offhand'], totem: ['offhand'], bludgeon: ['bludgeoning'], dual: ['dual1', 'dual2'], ring: ['ring1', 'ring2'], helm: ['helm'], chest: ['chest'], gloves: ['gloves'], pants: ['pants'], boots: ['boots'], amulet: ['amulet'] };
    for (const [slot, item, stats, tempers] of build.gear || []) {
      const where = (place[slot] || [slot]).filter((s) => slots.includes(s));
      const options = where.filter((s) => free[s]);
      const rate = (s) => { const it = char.gear[s]; const got = (stats || []).map(([n]) => it.stats.find((x) => x.key && x.kind !== 'base' && wants(n, x.key, char.cls)) || null); const it2 = it.ref ? sameName(it.ref.en, item || '') : false; return { s, got, item: it2, n: got.filter(Boolean).length + (it2 ? 1.5 : 0) }; };
      const best = options.map(rate).sort((a, b) => b.n - a.n)[0];
      const at = best ? best.s : where.find((s) => open.has(s) && !free[s]) || where.find((s) => open.has(s)) || where[0] || slot;
      open.delete(at);
      if (best) delete free[best.s];
      // a tempering stat has its own line on the item: the lines that already answer the guide's stats don't count twice
      const worn = best ? char.gear[best.s] : null, rest = worn ? worn.stats.filter((x) => x.key && x.kind !== 'base' && !best.got.includes(x)) : [];
      const greater = (x) => !!x && (!!x.ga || worn.rarity === 'mythic'); // every stat of a mythic item is a greater one
      const tempered = (tempers || []).map((n) => { const k = rest.findIndex((x) => wants(n, x.key, char.cls)); if (k >= 0) rest.splice(k, 1); return { name: n, ok: k >= 0 }; });
      pieces.push({ slot, worn: best ? best.s : null, place: at, item: item || null, hasItem: !!(best && best.item), stats: (stats || []).map(([n, , key], i) => ({ name: n, ok: !!(best && best.got[i]), key: !!key, ga: !!best && greater(best.got[i]) })), tempers: tempered });
    }
    const st = pieces.flatMap((p) => p.stats);
    const its = pieces.filter((p) => p.item);
    const parts = {};
    if (st.length && Object.keys(char.gear || {}).length) parts.stats = { have: st.filter((s) => s.ok).length, of: st.length, weight: 60 };
    if (its.length && Object.keys(char.gear || {}).length) parts.items = { have: its.filter((p) => p.hasItem).length, of: its.length, weight: 20 };
    const t = build.talisman;
    let charms = null;
    if (t && Object.keys(char.charms || {}).length) {
      const mine = Object.values(char.charms).filter(Boolean);
      const left = [...mine];
      const wish = [...(t.seal ? [t.seal[0]] : []), ...(t.charms || []).map((c) => c[0])];
      const setsWished = (t.sets || []).filter(() => !(t.charms || []).length);
      charms = wish.map((n) => { const k = left.findIndex((it) => sameName(it.ref ? it.ref.en : it.name, n)); if (k >= 0) left.splice(k, 1); return { name: n, ok: k >= 0 }; })
        .concat(setsWished.map((n) => ({ name: n, ok: mine.some((it) => it.set != null && both(Db.SETS[it.set].charms).some((c) => sameName(both(c)[0], n)) || (it.set != null && sameName(both(Db.SETS[it.set].n)[0], n))) })));
      if (charms.length) parts.charms = { have: charms.filter((c) => c.ok).length, of: charms.length, weight: 10 };
    }
    let skills = null;
    const C = Db.CLASSES[char.cls];
    const picks = C ? picksOf(char.skills, C.tree) : {};
    if (C && (build.skills || []).length && Object.keys(picks).length) {
      const got = Object.keys(picks).map((k) => C.tree.nodes[k]).filter((n) => n && n.t === 'skill').map((n) => both(n.n)[0]);
      skills = build.skills.map((n) => ({ name: n, ok: got.some((g) => sameName(g, n)) }));
      parts.skills = { have: skills.filter((s) => s.ok).length, of: skills.length, weight: 10 };
    }
    const all = Object.values(parts);
    const weight = all.reduce((s, p) => s + p.weight, 0);
    const score = weight ? Math.round(all.reduce((s, p) => s + (p.have / p.of) * p.weight, 0) / weight * 100) : null;
    return { score, parts, pieces, charms, skills };
  }
  const rank = (score) => (score >= 90 ? 'S' : score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'D');

  return { N, MAIN, both, sigOf, picksOf, numbersIn, treeStats, paragonStats, mainKey, charmStats, mercStats, mercsStats, globalStats, MAX_LEVEL, levelOf, fullLevel, simulate, skillHit, weaponSpread, weaponHit, attributes, damageKind, SOURCES, compare, rank, wants, statName, radius, turned, socketOf, inRange, glyphValue, fill, wording, round };
});
