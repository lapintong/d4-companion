/*
 * The game's own stats panel (character page, "Stats & Materials"): what its rows are, how they are read from the
 * lines found on a picture, and the report that corrects the app's own results with them. Shared by the main
 * process (sheetcapture.js), the renderer and the tests.
 *
 * A captured sheet is { at, rows: { "Critical Strike Chance": { v: 50.9, pct: true, sec: 'offense' } } }: rows are
 * named after the game's English wording, or as they were read when they aren't known.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./treedb.js'), require('./itemread.js'), require('./charmread.js'), require('./buildstats.js'));
  else root.D4Sheet = factory(root.D4TreeDb, root.D4ItemRead, root.D4Charms, root.D4Build);
})(typeof self !== 'undefined' ? self : this, function (Db, R, Charms, B) {
  const SECTIONS = ['core', 'resist', 'offense', 'defense', 'utility'];
  const HEADS = {
    core: ['Core Stats', 'Caractéristiques principales', 'Caractéristiques'], resist: ['Armor & Resistances', 'Armure et résistances'], offense: ['Offensive', 'Offensif', 'Attaque'],
    defense: ['Defensive', 'Défensif', 'Défense'], utility: ['Utility', 'Utilitaire'], pvp: ['PvP', 'JcJ'], other: ['Active Effects', 'Currency', 'Materials', 'Effets actifs', 'Monnaie', 'Monnaies', 'Matériaux'],
  };
  // [name, French, section, 1 when the panel always shows it]. The French names are put together from the game's own words
  // for these stats (items, Paragon): the French panel itself wasn't seen.
  const LIST = [
    ['Level', 'Niveau', 'core', 1], ['Strength', 'Force', 'core', 1], ['Intelligence', 'Intelligence', 'core', 1], ['Willpower', 'Volonté', 'core', 1], ['Dexterity', 'Dextérité', 'core', 1],
    ['Toughness', 'Robustesse', 'resist', 1], ['Armor', 'Armure', 'resist', 1], ['Physical Resistance', 'Résistance physique', 'resist', 1], ['Fire Resistance', 'Résistance au feu', 'resist', 1],
    ['Lightning Resistance', 'Résistance à la foudre', 'resist', 1], ['Cold Resistance', 'Résistance au froid', 'resist', 1], ['Poison Resistance', 'Résistance au poison', 'resist', 1], ['Shadow Resistance', 'Résistance à l’ombre', 'resist', 1],
    ['Base Weapon Damage', 'Dégâts de l’arme de base', 'offense'], ['Weapon Speed', 'Vitesse de l’arme', 'offense', 1], ['Attack Speed Bonus', 'Bonus de vitesse d’attaque', 'offense', 1],
    ['Critical Strike Chance', 'Chances de coup critique', 'offense', 1], ['Critical Strike Damage', 'Dégâts critiques', 'offense', 1], ['Vulnerable Damage', 'Dégâts contre les cibles vulnérables', 'offense', 1], ['All Damage', 'Tous les dégâts', 'offense', 1],
    ['Damage with Physical', 'Dégâts physiques', 'offense'], ['Damage with Fire', 'Dégâts de feu', 'offense'], ['Damage with Lightning', 'Dégâts de foudre', 'offense'], ['Damage with Cold', 'Dégâts de froid', 'offense'],
    ['Damage with Holy', 'Dégâts sacrés', 'offense'], ['Damage with Poison', 'Dégâts de poison', 'offense'], ['Damage with Shadow', 'Dégâts d’ombre', 'offense'], ['Damage vs Elites', 'Dégâts aux élites', 'offense'], ['Thorns', 'Épines', 'offense', 1],
    ['Maximum Life', 'Maximum de vie', 'defense', 1], ['Potion Capacity', 'Capacité de la potion', 'defense', 1], ['Healing Received', 'Soins reçus', 'defense', 1], ['Life on Hit', 'Points de vie par coup', 'defense', 1],
    ['Barrier Bonus', 'Bonus de barrière', 'defense', 1], ['Dodge Chance', 'Chances d’esquiver', 'defense', 1],
    ...[['Mana', 'Mana'], ['Fury', 'Fureur'], ['Energy', 'Énergie'], ['Spirit', 'Esprit'], ['Essence', 'Essence'], ['Vigor', 'Vigueur'], ['Faith', 'Foi'], ['Wrath', 'Colère'], ['Dominance', 'Domination']].flatMap(([en, fr]) => [
      [`Maximum ${en}`, `${fr} maximum`, 'utility'], [`${en} Cost Reduction`, `Réduction du coût en ${fr}`, 'utility'], [`${en} Regeneration`, `Régénération ${fr}`, 'utility'], [`${en} Generation`, `Génération ${fr}`, 'utility'], [`${en} On Kill`, `${fr} par victime`, 'utility'],
    ]),
    ['Movement Speed', 'Vitesse de déplacement', 'utility', 1], ['Cooldown Reduction', 'Réduction du temps de recharge', 'utility', 1], ['Lucky Hit Chance Bonus', 'Bonus de chances de coup de chance', 'utility', 1],
    ['Impairment Reduction', 'Réduction des pertes de contrôle', 'utility', 1], ['Lucky Hit Freeze', 'Coup de chance : Gel', 'utility'], ['Experience Bonus', 'Bonus d’expérience', 'utility', 1],
  ];
  // rows that only some characters have, from the game's texts (d4data, HeroDetailsEntries)
  const MORE = {
    offense: 'Base Ranged Weapon Damage;Base Bludgeoning Weapon Damage;Base Dual Wielded Weapon Damage;Base Slashing Weapon Damage;Summon Attack Speed;Attack Speed from Dodging' + ';' +
      'Critical Strike Chance vs Injured;Critical Strike Damage vs Vulnerable;Critical Strike Damage vs Crowd Controlled;Critical Strike Damage with Physical;Critical Strike Damage with Fire' + ';' +
      'Critical Strike Damage with Lightning;Critical Strike Damage with Cold;Critical Strike Damage with Poison;Critical Strike Damage with Shadow;Critical Strike Damage with Dual Wield' + ';' +
      'Critical Strike Damage with Core;Critical Strike Damage with Bone;Critical Strike Damage with Earth;Critical Strike Damage with Imbued;Critical Strike Damage with Werewolf' + ';' +
      'Summon Damage;Damage with Summons;Damage with Bleeding;Damage with Burning;Damage with Poisoning;Damage with Corrupting;Damage with Bludgeoning;Damage with Slashing' + ';' +
      'Damage with Ranged;Damage with Dual Wield;Damage with Mace;Damage with Sword;Damage with Axe;Damage with Polearm;Damage with Swapped Weapons;Damage with Basic;Damage with Core' + ';' +
      'Damage with Ultimate;Damage with Brawling;Damage with Weapon Mastery;Damage with Cutthroat;Damage with Marksman;Damage with Imbued;Damage with Imbuement;Damage with Trap' + ';' +
      'Damage with Pyromancy;Damage with Shock;Damage with Frost;Damage with Conjuration;Damage with Mastery;Damage with Nature Magic;Damage with Earth;Damage with Storm' + ';' +
      'Damage with Shapeshifting;Damage with Werebear;Damage with Werewolf;Damage with Companion;Damage with Bone;Damage with Blood;Damage with Darkness;Damage with Crackling Energy' + ';' +
      'Damage with Warriors;Damage with Mages;Damage with Golem;Damage vs Close;Damage vs Distant;Damage vs Crowd Controlled;Damage vs Slowed;Damage vs Immobilized;Damage vs Stunned' + ';' +
      'Damage vs Knocked Down;Damage vs Dazed;Damage vs Chilled;Damage vs Frozen;Damage vs Healthy;Damage vs Injured;Damage vs Bleeding;Damage vs Burning;Damage vs Poisoned' + ';' +
      'Damage vs Corrupted;Damage vs Trapped;Damage while Healthy;Damage while Fortified;Damage while Berserking;Damage while Human;Damage while Shapeshifted;Damage while Werebear' + ';' +
      'Damage while Werewolf;Damage from Elite Kill;Damage from Warriors;Damage from Mages;Damage from Golem;Damage from Blood Orb;Damage from Dodging;Lucky Hit Execute;Warrior Thorns' + ';' +
      'Mage Thorns;Golem Thorns;Retribution Chance',
    defense: 'Summon Life Bonus;Warrior Life Bonus;Mage Life Bonus;Golem Life Bonus;Potion Drop Bonus;Healing from Potions;Healing from Blood Orbs;Lucky Hit Life;Life on Kill;Life Regeneration' + ';' +
      'Armor from Warriors;Armor from Mages;Armor from Golem;Werebear Armor;Werewolf Armor;Summon Armor;Warrior Armor;Mage Armor;Golem Armor;Block Chance;Block Reduction' + ';' +
      'Summon Resist All;Warrior Resist All;Mage Resist All;Golem Resist All;All Damage Reduction;DoT Damage Reduction;Damage Reduction from Elites;Damage Reduction from Vulnerable' + ';' +
      'Damage Reduction from Slowed;Damage Reduction from Chilled;Damage Reduction from Close;Damage Reduction from Distant;Damage Reduction from DoT;Damage Reduction from Bleeding' + ';' +
      'Damage Reduction from Burning;Damage Reduction from Poisoned;Damage Reduction from Corrupted;Damage Reduction from Trapped;Damage Reduction while Healthy;Damage Reduction while Injured' + ';' +
      'Damage Reduction while Fortified;Damage Reduction with Barrier;Summon Damage Reduction;Fortify Bonus;Dodge Chance Against Close Enemies;Dodge Chance Against Distant Enemies' + ';' +
      'Class Damage Reduction',
    utility: 'Elite Kill Movement Speed;Shout Cooldown Reduction;Imbuement Cooldown Reduction;Trap Cooldown Reduction;Trap Arm Time Reduction;Lucky Hit Chance with Barrier' + ';' +
      'Crowd Control Duration Bonus;Chill Application;Slow Duration Reduction;Berserking Duration Bonus;Shrine Duration Bonus;Lucky Hit Vulnerable;Lucky Hit Slow;Lucky Hit Immobilize' + ';' +
      'Lucky Hit Daze;Lucky Hit Stun;Lucky Hit Knockdown;Lucky Hit Chill;Lucky Crit Slow;Lucky Crit Immobilize;Lucky Crit Daze;Lucky Crit Stun;Lucky Crit Knockdown;Lucky Crit Chill' + ';' +
      'Lucky Crit Freeze;Maximum Ferocity;Maximum Overpower;Maximum Resolve',
  };
  // rows that are a plain number, not a percentage
  const PLAIN = /^(Level|Strength|Intelligence|Willpower|Dexterity|Toughness|Armor|Thorns|Weapon Speed|Maximum (?!Life$).+|Maximum Life|Potion Capacity|Life (on Hit|on Kill|Regeneration)|Lucky Hit Life|.* (Resistance|Weapon Damage|Regeneration|On Kill|Thorns))$/;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // French for the rows of MORE: the game's own stat when an item can have it, otherwise put together from its words
  const FOES = {
    Close: 'à proximité', Distant: 'à distance', 'Crowd Controlled': 'subissant une perte de contrôle', Slowed: 'sous l’effet « Ralenti(e) »', Immobilized: 'sous l’effet « Immobilisé(e) »', Stunned: 'sous l’effet « Étourdi(e) »',
    'Knocked Down': 'sous l’effet « Renversé(e) »', Dazed: 'sous l’effet « Hébété(e) »', Chilled: 'sous l’effet « Glacé(e) »', Frozen: 'sous l’effet « Gelé(e) »', Healthy: 'en bonne santé', Injured: 'blessées', Bleeding: 'sous l’effet « Saignement »',
    Burning: 'sous l’effet « En feu »', Poisoned: 'sous l’effet « Empoisonné(e) »', Corrupted: 'corrompues', Trapped: 'piégées', Vulnerable: 'vulnérables', Elites: 'élites',
  };
  const WORDS = {
    Physical: 'physiques', Fire: 'de feu', Lightning: 'de foudre', Cold: 'de froid', Poison: 'de poison', Shadow: 'd’ombre', 'Dual Wield': 'à deux armes', Core: '(Principale)', Bone: '(Os)', Earth: '(Terre)', Imbued: '(Imprégnée)', Werewolf: '(Lycanthrope)',
    Werebear: '(Ours-garou)', Summons: 'des créatures invoquées', Bludgeoning: 'des armes contondantes', Slashing: 'des armes tranchantes', Ranged: 'des armes à distance', Mace: 'des masses', Sword: 'des épées', Axe: 'des haches', Polearm: 'des armes d’hast',
    'Swapped Weapons': 'en changeant d’arme', Warriors: 'des guerriers squelettes', Mages: 'des mages squelettes', Golem: 'du golem',
  };
  const WHILE = { Healthy: 'lorsque vous êtes en bonne santé', Injured: 'lorsque vous êtes blessé(e)', Fortified: 'pendant la fortification', Berserking: 'pendant Rage du berserker', Human: 'sous forme humaine', Shapeshifted: 'pendant la métamorphose', Werebear: 'sous forme d’ours-garou', Werewolf: 'sous forme de lycanthrope' };
  const EFFECTS = { Vulnerable: 'Vulnérabilité', Slow: 'Ralentissement', Immobilize: 'Immobilisation', Daze: 'Hébètement', Stun: 'Étourdissement', Knockdown: 'Renversement', Chill: 'Glace', Freeze: 'Gel', Execute: 'Exécution', Life: 'vie' };
  const PETS = { Summon: 'des créatures invoquées', Warrior: 'des guerriers squelettes', Mage: 'des mages squelettes', Golem: 'du golem', Werebear: 'en ours-garou', Werewolf: 'en lycanthrope' };
  const OWN = {
    'Base Ranged Weapon Damage': 'Dégâts de base de l’arme à distance', 'Base Bludgeoning Weapon Damage': 'Dégâts de base de l’arme contondante', 'Base Dual Wielded Weapon Damage': 'Dégâts de base des deux armes', 'Base Slashing Weapon Damage': 'Dégâts de base de l’arme tranchante',
    'Summon Attack Speed': 'Vitesse d’attaque des créatures invoquées', 'Attack Speed from Dodging': 'Vitesse d’attaque après une esquive', 'Critical Strike Chance vs Injured': 'Chances de coup critique contre les cibles blessées', 'Summon Damage': 'Dégâts d’invocation',
    'Damage from Elite Kill': 'Dégâts après avoir tué une élite', 'Damage from Warriors': 'Dégâts grâce aux guerriers squelettes', 'Damage from Mages': 'Dégâts grâce aux mages squelettes', 'Damage from Golem': 'Dégâts grâce au golem', 'Damage from Blood Orb': 'Dégâts grâce aux orbes de sang', 'Damage from Dodging': 'Dégâts après une esquive',
    'Retribution Chance': 'Chances de vindicte', 'Potion Drop Bonus': 'Bonus d’apparition des potions', 'Healing from Potions': 'Soins des potions', 'Healing from Blood Orbs': 'Soins des orbes de sang', 'Life on Kill': 'Points de vie par victime', 'Life Regeneration': 'Régénération de vie',
    'Armor from Warriors': 'Armure grâce aux guerriers squelettes', 'Armor from Mages': 'Armure grâce aux mages squelettes', 'Armor from Golem': 'Armure grâce au golem', 'Block Chance': 'Chances de bloquer', 'Block Reduction': 'Réduction par blocage', 'All Damage Reduction': 'Réduction de tous les dégâts',
    'DoT Damage Reduction': 'Réduction des dégâts sur la durée', 'Damage Reduction from DoT': 'Réduction des dégâts sur la durée subis', 'Damage Reduction with Barrier': 'Réduction des dégâts avec une barrière', 'Fortify Bonus': 'Bonus de fortification', 'Class Damage Reduction': 'Réduction des dégâts de la classe',
    'Dodge Chance Against Close Enemies': 'Chances d’esquiver les adversaires à proximité', 'Dodge Chance Against Distant Enemies': 'Chances d’esquiver les adversaires à distance', 'Elite Kill Movement Speed': 'Vitesse de déplacement après avoir tué une élite',
    'Shout Cooldown Reduction': 'Réduction du temps de recharge pour Cri', 'Imbuement Cooldown Reduction': 'Réduction du temps de recharge pour Imprégnation', 'Trap Cooldown Reduction': 'Réduction du temps de recharge pour Piège', 'Trap Arm Time Reduction': 'Réduction du temps d’armement des pièges',
    'Lucky Hit Chance with Barrier': 'Chances de coup de chance avec une barrière', 'Crowd Control Duration Bonus': 'Bonus de durée des contrôles', 'Chill Application': 'Application de Glace', 'Slow Duration Reduction': 'Réduction de la durée des ralentissements', 'Berserking Duration Bonus': 'Bonus de durée de Rage du berserker',
    'Shrine Duration Bonus': 'Bonus de durée des sanctuaires', 'Maximum Ferocity': 'Férocité maximum', 'Maximum Overpower': 'Accablement maximum', 'Maximum Resolve': 'Détermination maximum',
  };
  const PETS_HAVE = { 'Life Bonus': 'Bonus de vie', Armor: 'Armure', Thorns: 'Épines', 'Resist All': 'Résistance à tous les éléments', 'Damage Reduction': 'Réduction des dégâts' };
  function nameFr(n) {
    if (has(OWN, n)) return OWN[n];
    let m = n.match(/^(Critical Strike )?Damage (with|vs|while) (.+)$/);
    if (m) {
      const what = m[1] ? 'Dégâts critiques' : 'Dégâts';
      if (m[2] === 'vs') return `${what} contre les ${m[3] === 'Elites' ? '' : 'cibles '}${FOES[m[3]]}`;
      if (m[2] === 'while') return `${what} ${WHILE[m[3]]}`;
      if (has(WORDS, m[3])) return `${what} ${WORDS[m[3]]}`;
      const key = `+#% ${m[3]} Damage`, w = B.wording(key)[1];
      return `${what} ${w.replace(/^[+x]?#\s?%\s*(?:de|aux)\s+dégâts\s*/, '').replace(/^pour (.+)$/, '($1)')}`;
    }
    m = n.match(/^Damage Reduction (from|while) (.+)$/);
    if (m) return m[1] === 'while' ? `Réduction des dégâts ${WHILE[m[2]]}` : `Réduction des dégâts infligés par les ${m[2] === 'Elites' ? '' : 'cibles '}${FOES[m[2]]}`;
    m = n.match(/^Lucky (Hit|Crit) (.+)$/);
    if (m) return `${m[1] === 'Hit' ? 'Coup de chance' : 'Coup de chance critique'} : ${EFFECTS[m[2]]}`;
    m = n.match(/^(Summon|Warrior|Mage|Golem|Werebear|Werewolf) (.+)$/);
    return m && has(PETS_HAVE, m[2]) ? `${PETS_HAVE[m[2]]} ${PETS[m[1]]}` : null;
  }
  const KNOWN = new Map(LIST.map(([en, fr, sec, always], i) => [en, { en, fr, sec, always: !!always, i }]));
  for (const [sec, list] of Object.entries(MORE)) for (const en of list.split(';')) if (!KNOWN.has(en)) KNOWN.set(en, { en, fr: nameFr(en), sec, always: false, i: -1 });
  const squash = (s) => R.plain(s).replace(/[^a-z]+/g, '');
  const BOOK = [...KNOWN.values()].flatMap((k) => [k.en, k.fr].filter(Boolean).map((n) => [squash(n), k]));
  const HEADBOOK = Object.entries(HEADS).flatMap(([id, list]) => list.map((n) => [squash(n), id]));

  const PVP = ['Damage Reduction', 'Réduction des dégâts'].map(squash); // the one row of the PvP part: too close to others
  function best(book, text, least) {
    const s = squash(text);
    if (s.length < 3) return null;
    let top = null;
    for (const [n, k] of book) {
      const score = s === n ? 2 : Math.min(s.length, n.length) / Math.max(s.length, n.length) > 0.8 ? Charms.likeness(s, n) : 0;
      if (score >= least && (!top || score > top.score)) top = { k, score };
    }
    return top;
  }
  /** "Critical Strike Chance" as read on a picture -> its row, or null. */
  const identify = (text) => { const t = best(BOOK, text, 0.84); return t && !PVP.includes(squash(text)) ? t.k : null; };
  const headOf = (text) => { const t = best(HEADBOOK, text, 0.8); return t && t.k; };

  /** "3,459.6%", "3 459,6 %" -> { v, pct }. Percentages of the panel always have one decimal: a lost point or sign is put back. */
  function value(text, name) {
    const t = String(text).replace(/[oO]/g, '0').replace(/[lI|](?=[\d.,])/g, '1').replace(/[^\d.,%]/g, '');
    if (!/\d/.test(t)) return null;
    const known = name && KNOWN.has(name), pct = known ? !PLAIN.test(name) : t.includes('%');
    const n = t.replace(/%.*$/, '').replace(/[.,]+$/, '');
    const digits = n.replace(/\D/g, '');
    if (digits.length > 12) return null;
    if (pct) {
      const m = n.match(/^(.*)[.,](\d{1,2})$/);
      return { v: m ? Number(`${m[1].replace(/\D/g, '') || 0}.${m[2][0]}`) : digits.length > 1 ? Number(digits) / 10 : Number(digits), pct };
    }
    const m = n.match(/^(\d+)[.,](\d{1,2})$/);
    if (name === 'Weapon Speed') return { v: m ? Number(`${m[1]}.${m[2]}`) : digits.length === 3 ? Number(digits) / 100 : Number(digits), pct };
    return { v: m && !known ? Number(`${m[1]}.${m[2]}`) : Number(digits), pct };
  }

  /**
   * lines: [{ label, value, sure }] from top to bottom (`value` is '' for a header; `sure`: clearly read). ->
   * { rows, seen: [indexes in LIST] }. Rows of other parts of the panel (currency, PvP) are left out.
   */
  function parse(lines) {
    const rows = {};
    let sec = null;
    for (const l of lines) {
      const head = l.value ? null : headOf(l.label);
      if (head) { sec = head; continue; }
      if (!l.value || sec === 'pvp' || PVP.includes(squash(l.label))) continue;
      const k = identify(l.label), v = value(l.value, k && k.en);
      if (!v) continue;
      if (k) { if (sec === null || sec === 'other') sec = k.sec; rows[k.en] = { ...v, sec: k.sec }; continue; }
      const text = String(l.label).replace(/[^\p{L}\p{M}'’ -]/gu, ' ').replace(/\s+/g, ' ').trim();
      if (SECTIONS.includes(sec) && l.sure && text.length >= 6 && text.length <= 60) rows[text] = { ...v, sec };
    }
    return { rows, seen: LIST.map((_x, i) => i).filter((i) => has(rows, LIST[i][0])) };
  }
  /** A new picture knows better about what it shows. */
  const merge = (old, res) => ({ at: Date.now(), rows: { ...((old && old.rows) || {}), ...res.rows } });

  /** How much of the panel was captured: [{ id, done, n, missing: [rows the panel always shows] }] */
  function parts(sheet) {
    const rows = (sheet && sheet.rows) || {};
    return SECTIONS.map((id) => {
      const missing = [...KNOWN.values()].filter((k) => k.sec === id && k.always && !has(rows, k.en)).map((k) => k.en);
      return { id, n: Object.values(rows).filter((r) => r.sec === id).length, missing, done: !missing.length };
    });
  }
  /** Rows of a section in the panel's order. */
  function rowsOf(sheet, sec) {
    const rows = (sheet && sheet.rows) || {}, order = [...KNOWN.keys()];
    const at = (n) => { const i = order.indexOf(n); return i < 0 ? 999 : i; };
    return Object.entries(rows).filter(([, r]) => r.sec === sec).map(([name, r]) => ({ name, ...r })).sort((a, b) => at(a.name) - at(b.name));
  }
  const label = (name, lang) => (lang === 'fr' && KNOWN.has(name) && KNOWN.get(name).fr) || name;

  // ---- the app's own results against the panel ----
  const plus = (k) => k.replace(/^\+/, '').trim();
  const ELEMENT = /^(Physical|Fire|Lightning|Cold|Holy|Poison|Shadow)$/;
  const get = (sheet, name) => (sheet && sheet.rows && has(sheet.rows, name) ? sheet.rows[name].v : null);

  /** What the captured parts of the character amount to, worded like the panel: a function of the row's name -> number or null. */
  function calculator(char, g) {
    const sure = (r) => r.parts.filter((p) => !p.when);
    const parts = (...keys) => g.rows.filter((r) => keys.includes(plus(r.key)) && !r.rest.length).flatMap(sure);
    const total = (...keys) => parts(...keys).reduce((s, p) => s + p.v, 0);
    const less = (...keys) => (1 - parts(...keys).reduce((f, p) => f * (1 - Math.min(100, p.v) / 100), 1)) * 100; // each one takes its share of what is left
    /** Every bonus to these kinds of damage: the "+" add up, then the "x" multiply. */
    const damage = (...kinds) => {
      let add = 0, times = 1, items = 0;
      for (const r of g.rows) {
        if (!kinds.includes(B.damageKind(r.key))) continue;
        for (const p of sure(r)) if (!r.mult) add += p.v; else if (p.own) times *= 1 + p.v / 100; else items += p.v;
      }
      return ((1 + add / 100) * (1 + items / 100) * times - 1) * 100;
    };
    const plain = B.globalStats({ ...char, stats: {} }, { sure: true }); // attributes added up, not read on the character page
    const m = B.globalStats(char, { sure: true, off: [], skill: '' }).total;
    return (name) => {
      const attr = name.toLowerCase(), res = name.match(/^(\w+) Resistance$/), dmg = name.match(/^Damage (with|vs|while) (.+)$/), max = name.match(/^Maximum (\w+)$/), cost = name.match(/^(\w+) Cost Reduction$/), regen = name.match(/^(\w+) Regeneration$/);
      if (B.MAIN.includes(attr)) return plain.attributes[attr] + total('# All Stats');
      if (name === 'Armor') return m.armor;
      if (name === 'Maximum Life') return m.life;
      if (res) return total(`# ${name}`, '# Resistance to All Elements');
      if (name === 'Attack Speed Bonus') return total('#% Attack Speed');
      if (name === 'Critical Strike Chance') return m.chance;
      if (name === 'Critical Strike Damage') return (m.crit - 1) * 100;
      if (name === 'Vulnerable Damage') return (m.factors.vulnerable - 1) * 100;
      if (name === 'All Damage') return damage('');
      if (dmg && dmg[1] === 'with' && ELEMENT.test(dmg[2])) return damage('', dmg[2], ...(dmg[2] === 'Physical' ? [] : ['Non-Physical']));
      if (dmg) return damage(...(dmg[1] === 'with' ? [dmg[2]] : dmg[1] === 'vs' ? [`to ${dmg[2]}`, `to ${dmg[2]} Enemies`] : [`while ${dmg[2]}`]));
      if (name === 'Thorns') return total('# Thorns');
      if (name === 'Healing Received') return total('#% Healing Received');
      if (name === 'Life on Hit') return total('# Life On Hit');
      if (name === 'Barrier Bonus') return total('#% Barrier Generation');
      if (name === 'Dodge Chance') return less('#% Dodge Chance');
      if (name === 'Cooldown Reduction') return less('#% Cooldown Reduction');
      if (name === 'Impairment Reduction') return less('#% Impairment Reduction');
      if (cost) return less(`#% ${cost[1]} Cost Reduction`, '#% Resource Cost Reduction');
      if (regen && regen[1] !== 'Life') return total(`# ${regen[1]} Regeneration`);
      if (name === 'Life Regeneration') return total('# Life Regeneration');
      if (max) return total(`# Maximum ${max[1]}`, '# Maximum Resource');
      if (name === 'Movement Speed') return 100 + total('#% Movement Speed'); // the panel counts from 100%
      if (name === 'Lucky Hit Chance Bonus') return total('#% Lucky Hit Chance');
      return null;
    };
  }

  /** The element of a skill's damage. */
  function elementOf(char, skill) {
    const C = Db.CLASSES[char.cls], n = C && C.tree.nodes.find((x) => x.t === 'skill' && B.both(x.n)[0] === skill);
    return (n && n.e) || null;
  }
  // the panel has these from the level alone; the app can't add them up
  const FROM_LEVEL = /^(Strength|Intelligence|Willpower|Dexterity|Maximum .+|Armor|.* Resistance|.* Regeneration)$/;
  const near = (a, b, pct) => Math.abs(a - b) <= Math.max(pct ? 0.6 : 1, Math.abs(a) * 0.02);

  /**
   * The report: every captured row next to the app's own result, and the damage worked out again with the captured values.
   *  rows: [{ name, sec, pct, v, calc (null: only in the game), diff, flag: null | 'more' | 'less', level }]
   *  before / after: simulations; used: [{ what, from, to }] what was corrected; element: of the main skill
   */
  function report(char, sheet, opt) {
    const g = B.globalStats(char, opt), calc = calculator(char, g);
    const rows = SECTIONS.flatMap((s) => rowsOf(sheet, s)).filter((r) => r.name !== 'Level').map((r) => {
      const c = calc(r.name), mine = c === null || !Number.isFinite(c) ? null : B.round(c);
      const same = mine === null || near(r.v, mine, r.pct);
      return { ...r, calc: mine, diff: mine === null ? null : B.round(r.v - mine), flag: same ? null : r.v > mine ? 'more' : 'less', level: r.v > mine && FROM_LEVEL.test(r.name) };
    });
    const of = (n) => rows.find((r) => r.name === n);
    const main = g.total.main, t = g.total, tune = {}, used = [];
    const take = (what, name, from, to, set) => { if (to === null || !Number.isFinite(to)) return; set(); used.push({ what, name, from, to, same: near(to, from, false) }); };
    const cap = (s) => s && s[0].toUpperCase() + s.slice(1);
    const main2 = get(sheet, cap(main)), chance = get(sheet, 'Critical Strike Chance'), crit = get(sheet, 'Critical Strike Damage'), vul = get(sheet, 'Vulnerable Damage');
    const weapon = [...Object.keys((sheet && sheet.rows) || {})].filter((n) => /^Base .*Weapon Damage$/.test(n)).map((n) => [n, get(sheet, n)]).sort((a, b) => b[1] - a[1])[0];
    if (weapon) take('weapon', weapon[0], g.sim.weapon || 0, weapon[1], () => { tune.weapon = weapon[1]; });
    take('main', cap(main), t.attr, main2, () => { tune.attr = main2; });
    take('chance', 'Critical Strike Chance', t.chance, chance, () => { tune.chance = Math.min(100, chance); });
    take('crit', 'Critical Strike Damage', (t.crit - 1) * 100, crit, () => { tune.crit = 1 + crit / 100; });
    take('vul', 'Vulnerable Damage', (1.2 * t.vulTimes - 1) * 100, vul, () => { tune.vul = 1 + vul / 100; });
    const element = elementOf(char, g.skill), row = element && of(`Damage with ${element}`);
    if (row && row.calc !== null) take('element', row.name, row.calc, row.v, () => { tune.mult = (1 + row.v / 100) / (1 + row.calc / 100); });
    const after = B.globalStats(char, { ...opt, skill: g.skill, tune });
    return { rows, flags: rows.filter((r) => r.flag).length, used, element, skill: g.skill, skills: g.skills, before: g, after };
  }

  return { SECTIONS, LIST, identify, headOf, value, parse, merge, parts, rowsOf, label, calculator, elementOf, report, get };
});
