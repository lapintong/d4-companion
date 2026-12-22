/*
 * Mercenaries: how their trees are filled, what the hired one and the reinforcement give to the player.
 *
 * Rules (game data and Blizzard's articles): the four points of a tree follow one way down, one choice at each step
 * (main skill, passive, second skill, passive). The reinforcement is another mercenary, who comes for one skill when its
 * trigger happens: its passives don't apply.
 *
 * GIVES is written by hand from the texts, like setbonus.js: to go over each season. test/mercs.test.js checks that each
 * number is still in its text. { mercenary: { English name of the skill or passive: [[stat, value, when?, times?]] } }
 *   when: true when it needs a condition. times: stacks, the bonus counts at its most.
 * What isn't here changes the mercenary or the enemies, not a stat of the player: its text is still shown.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'));
  else root.D4Mercs = factory(root.D4TreeDb);
})(typeof self !== 'undefined' ? self : this, function (Db) {
  const DMG = 'x#% All Damage Multiplier', DOT = 'x#% Damage Over Time Multiplier', DR = '#% Damage Reduction', ATK = '+#% Attack Speed', LUCKY = 'x#% Lucky Hit Chance';
  const GIVES = {
    shieldbearer: {
      Provoke: [[DR, 5, true, 4]],
      "Raheir's Guard": [['+#% Total Armor', 15]],
      "Raheir's Aegis": [['+#% Resistance to All Elements', 15]],
      'Mocking Lure': [[DMG, 15, true]],
      "Iron Wolf's Call": [['x#% Core Damage', 25, true]],
      Inspiration: [[DMG, 15, true], [DMG, 25, true]], // Ground Slam, then Bastion
    },
    bountyhunter: {
      'Bargaining Chips': [[DMG, 5, true, 4]], // the four charges on the same target
      Ambusher: [[LUCKY, 20, true]],
      'Scorched Earth': [[DOT, 30, true]],
      Mastermind: [['+#% Crowd Control Duration', 25]],
      'Opening Fire': [['x#% Critical Strike Damage Multiplier', 25, true]],
      'Ready At Hand': [['+#% Movement Speed', 20, true]],
    },
    berserkercrone: {
      Bloodthirst: [[ATK, 10, true]],
      Bloodlust: [[ATK, 5, true]],
      Hysteria: [[ATK, 1, true, 10]],
      Intimidated: [[DR, 15, true]], // the enemies around Varyana deal less damage
      Rampage: [[DMG, 15, true]],
      Dismembering: [[DMG, 20, true]],
      Annihilator: [[LUCKY, 30, true]],
    },
    cursedchild: {
      'Field of Languish': [[DR, 20, true]], // the enemies inside deal less damage
      Paranoia: [[DMG, 15, true]],
      'Raging Violence': [['+#% Critical Strike Chance', 15, true]],
      'Raging Havoc': [[DOT, 15, true]],
    },
  };
  /** What a skill or a passive gives: [{ key, v, when }] */
  const gives = (id, name) => ((GIVES[id] || {})[name] || []).map(([key, v, when, times = 1]) => ({ key, v: v * times, when: !!when }));

  // What can call the reinforcement: one of the player's skills ('cast'), any of them, or what happens to the player
  const TRIGGERS = ['cast', 'any', 'hurt', 'cc'];
  const POINTS = 4;

  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const treeOf = (id) => (has(Db.MERCS, id) ? Db.MERCS[id].tree : null);
  const nameOf = (n) => (Array.isArray(n.n) ? n.n[0] : n.n);
  const skillsOf = (id) => ((treeOf(id) || {}).nodes || []).map((n, i) => [n, i]).filter(([n]) => n.t === 'skill').map(([n, i]) => ({ i, name: nameOf(n), node: n }));

  /** The step of each node (1: main skill ... 4: last passive) and what leads to it. The dots only pass the way on. */
  const ways = new WeakMap();
  function wayOf(tree) {
    if (ways.has(tree)) return ways.get(tree);
    const next = tree.nodes.map(() => []);
    for (const [a, b] of tree.links) { next[a].push(b); next[b].push(a); }
    const depth = [], from = tree.nodes.map(() => []);
    let row = [tree.nodes.findIndex((n) => n.t === 'root')];
    depth[row[0]] = 0;
    while (row.length) {
      const below = new Set();
      for (const i of row) for (const k of next[i]) {
        if (depth[k] !== undefined && depth[k] <= depth[i]) continue;
        depth[k] = depth[i] + 1;
        from[k].push(i);
        below.add(k);
      }
      row = [...below];
    }
    // over the dots: what leads to a dot leads to what follows it
    const real = (i) => from[i].flatMap((k) => (tree.nodes[k].t === 'dot' ? real(k) : tree.nodes[k].t === 'root' ? [] : [k]));
    const up = tree.nodes.map((_n, i) => real(i));
    const step = (i) => (up[i].length ? 1 + step(up[i][0]) : 1);
    const out = { up, step: tree.nodes.map((n, i) => (n.n ? step(i) : 0)) };
    ways.set(tree, out);
    return out;
  }

  /** Takes a node or gives it back: one choice at each step, on one way. What leads to it comes along when there is only one. */
  function choose(tree, picks, i, on) {
    const { up, step } = wayOf(tree);
    const mine = []; // step -> node
    for (const k of Object.keys(picks || {}).map(Number)) if (step[k]) mine[step[k]] = k;
    if (!step[i]) return picks;
    if (!on) {
      if (mine[step[i]] !== i) return picks;
      delete mine[step[i]];
      // a main or second skill leaves with what follows it
      if (tree.nodes[i].t === 'skill') for (let s = step[i] + 1; s <= POINTS; s++) delete mine[s];
    } else {
      mine[step[i]] = i;
      let ways = up[i]; // what can stand at the step before
      for (let s = step[i] - 1; s > 0; s--) {
        if (!ways.includes(mine[s])) { if (ways.length === 1) [mine[s]] = ways; else delete mine[s]; }
        ways = [...new Set((mine[s] !== undefined ? [mine[s]] : ways).flatMap((k) => up[k]))];
      }
      const leads = (k, s) => (s < 1 || k === undefined ? [] : up[k]);
      for (let s = step[i] + 1; s <= POINTS; s++) {
        let ok = leads(mine[s], s);
        for (let b = s - 1; b > step[i]; b--) ok = ok.flatMap((k) => up[k]);
        if (!ok.includes(i)) delete mine[s];
      }
    }
    return Object.fromEntries(mine.filter((k) => k !== undefined).map((k) => [k, 1]));
  }

  /** The reinforcement, checked: { id, skill, when, cast }, or null. It can't be the hired mercenary. */
  function second(mercs) {
    const s = mercs && mercs.second;
    if (!s || !treeOf(s.id) || s.id === mercs.hired) return null;
    const when = TRIGGERS.includes(s.when) ? s.when : null;
    return { id: s.id, skill: skillsOf(s.id).some((x) => x.name === s.skill) ? s.skill : null, when, cast: when === 'cast' ? s.cast || null : null };
  }
  /** Hires a mercenary (or none). The reinforcement and the hired one change places when they are the same. */
  function hire(mercs, id) {
    const s = second(mercs), old = mercs && treeOf(mercs.hired) ? mercs.hired : null;
    return { ...mercs, hired: id || null, second: s && s.id === id ? (old ? { ...s, id: old, skill: null } : null) : s };
  }
  /** The text of a skill without what only counts for the mercenary's own attack, which a reinforcement doesn't use. */
  const short = (text) => text.split(/\n(?=Selecting a Mercenary Core|Aldkin's Mercenary Core|La sélection d’une compétence principale|La compétence principale de mercenaire)/)[0];

  return { GIVES, TRIGGERS, POINTS, gives, skillsOf, wayOf, choose, second, hire, short };
});
