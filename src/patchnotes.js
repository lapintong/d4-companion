/*
 * "Patch notes Nanerization" tab (made for Naner): a plain-language digest of the latest Diablo IV patch notes
 * (shared by the renderer and the tests).
 *
 * Source: Blizzard's official patch notes page, English and French editions, read on
 * 2026-12-20 (patch 3.3.1 of 2026-12-15 on top of 3.3.0 of 2026-12-01). Skill and item
 * names in `fr` are copied from the French edition so they match the game.
 * Update this file when a new patch ships.
 *
 * Each class change: cls (a class id from D4Uniques.CLASSES), kind (buff | nerf | rework | fix | change,
 * an i18n key under pn.kind.), patch, and en / fr text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4PatchNotes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PATCH = {
    version: '3.3.1',
    date: '2026-12-15',
    base: '3.3.0',
    baseDate: '2026-12-01',
    url: {
      en: 'https://news.blizzard.com/en-us/article/24316980/diablo-iv-patch-notes',
      fr: 'https://news.blizzard.com/fr-fr/article/24316980/diablo-iv-notes-de-mise-a-jour',
    },
  };

  const KINDS = ['buff', 'nerf', 'rework', 'fix', 'change']; // change: only in notes sorted by the app (refdata.js)

  // the big picture, in plain words
  const SUMMARY = [
    {
      en: 'Patch 3.3.1 (December 15) is a small bug-fix patch. The big changes came with 3.3.0 (December 1), the balance update for the Season of Tyrael\'s Gambit. Both are summed up here.',
      fr: 'Le patch 3.3.1 (15 décembre) est un petit correctif. Les gros changements sont arrivés avec la 3.3.0 (1er décembre), la mise à jour d\'équilibrage de la Saison du stratagème de Tyraël. Les deux sont résumés ici.',
    },
    {
      en: 'Horadric items drop more often, and the Horadric Cube can now turn any Legendary into a Horadric item (Horadric Transmutation, 5 Set Charms).',
      fr: 'Les objets horadriques tombent plus souvent, et le cube horadrique peut désormais transformer un légendaire en objet horadrique (Transmutation horadrique, 5 charmes d\'ensemble).',
    },
    {
      en: 'Diablo, Mephisto and Baal are back as Lair Bosses, reached from an entrance in Tristram. The old fountain no longer works (fixed in 3.3.1).',
      fr: 'Diablo, Méphisto et Baal reviennent comme boss de repaire, accessibles depuis une entrée à Tristram. L\'ancienne fontaine ne fonctionne plus (corrigé en 3.3.1).',
    },
    {
      en: 'War Plans: nodes that make an activity more likely now give +200/400/600% instead of +25/50/75%. Torment-only nodes no longer affect easier difficulties, and the extra Obducite node now gives Runes.',
      fr: 'Plans de guerre : les nœuds qui augmentent les chances d\'apparition d\'une activité passent de +25/50/75 % à +200/400/600 %. Les nœuds réservés au Tourment n\'affectent plus les difficultés inférieures, et le nœud d\'obducite supplémentaire octroie désormais des runes.',
    },
    {
      en: 'Helltides start on the hour in base-game zones and at half past in Nahantu and Skovos. Aberrant Cinders no longer reset between Helltides (cap 3,000 → 5,000), and Helltide chests open instantly with better loot.',
      fr: 'Les Marées infernales commencent à l\'heure pile dans les zones du jeu de base et à la demie à Nahantu et Skovos. Les cendres aberrantes ne sont plus remises à zéro entre deux Marées (plafond 3 000 → 5 000), et les coffres s\'ouvrent instantanément avec un meilleur butin.',
    },
    {
      en: 'Every class was rebalanced: large damage buffs to many skills, a few nerfs (mostly healing and over-performing bonuses), and reworks such as Shadow Imbuement, Incinerate and Apocalypse. Use the class filter below.',
      fr: 'Toutes les classes ont été rééquilibrées : forte hausse des dégâts de nombreuses compétences, quelques baisses (surtout les soins et les bonus trop forts) et des refontes comme Imprégnation d\'ombre, Incinération et Apocalypse. Utilisez le filtre de classe ci-dessous.',
    },
    {
      en: 'Mounts are faster by default (spurs help a little less), and Weakened now always reduces enemy damage by 15%, whatever the monster\'s rarity.',
      fr: 'Les montures sont plus rapides par défaut (les éperons aident un peu moins), et l\'affaiblissement réduit désormais toujours les dégâts adverses de 15 %, quelle que soit la rareté du monstre.',
    },
  ];

  const CLASS_CHANGES = [
    // Barbarian / Barbare
    { cls: 'barbarian', kind: 'buff', patch: '3.3.0', en: 'Double Swing: damage per swing doubled (75% → 150%) and the swings hit a wider area.', fr: 'Coup double : dégâts par coup doublés (75 → 150 %) et zone d\'effet agrandie.' },
    { cls: 'barbarian', kind: 'buff', patch: '3.3.0', en: 'Aspect of Incendiary Fissures: damage doubled (40-60% → 80-120%[x]).', fr: 'Aspect de fissures incendiaires : dégâts doublés (40-60 % → 80-120 %[x]).' },
    { cls: 'barbarian', kind: 'nerf', patch: '3.3.0', en: 'Charge, Battering Ram Variant: burning damage halved (252% → 126%).', fr: 'Charge, variante Bélier : dégâts de brûlure divisés par deux (252 → 126 %).' },
    { cls: 'barbarian', kind: 'rework', patch: '3.3.0', en: 'Sescheron\'s Fury talisman: 2-piece damage bonus down (120% → 80%) but its speed penalty is halved (50% → 25%); 3-piece bonus up (30% → 40%).', fr: 'Talisman Fureur de Sescheron : bonus 2 pièces réduit (120 → 80 %) mais pénalité divisée par deux (50 → 25 %) ; bonus 3 pièces augmenté (30 → 40 %).' },

    // Druid / Druide
    { cls: 'druid', kind: 'buff', patch: '3.3.0', en: 'Lacerate: damage 600% → 900%.', fr: 'Lacération : dégâts 600 → 900 %.' },
    { cls: 'druid', kind: 'buff', patch: '3.3.0', en: 'Trample: base damage doubled (75% → 150%); Trampled Earth Variant 120% → 240%.', fr: 'Piétinement : dégâts de base doublés (75 → 150 %) ; variante Terre piétinée 120 → 240 %.' },
    { cls: 'druid', kind: 'buff', patch: '3.3.0', en: 'Pulverize: base damage 175% → 250%.', fr: 'Pulvérisation : dégâts de base 175 → 250 %.' },
    { cls: 'druid', kind: 'rework', patch: '3.3.0', en: 'Grizzly Rage: cooldown 120 s → 100 s; its Fortify upgrade now grants 8 stacks of Resolve instead.', fr: 'Rage du grizzly : temps de recharge 120 → 100 s ; l\'amélioration Fortification octroie désormais 8 cumuls de détermination.' },

    // Necromancer / Nécromancien
    { cls: 'necromancer', kind: 'nerf', patch: '3.3.0', en: 'Blood Orbs: healing 15% → 10% of Maximum Life (they now also heal your Minions for 10%).', fr: 'Orbes de sang : soins 15 → 10 % du maximum de points de vie (ils soignent aussi vos serviteurs de 10 %).' },
    { cls: 'necromancer', kind: 'buff', patch: '3.3.0', en: 'Blood Lance: damage 160% → 175%.', fr: 'Prélèvement : dégâts 160 → 175 %.' },
    { cls: 'necromancer', kind: 'buff', patch: '3.3.0', en: 'Book of the Dead, Reapers sacrifice: now +40%[x] Core Skill damage (was +15%[x] damage), still halves your Reapers.', fr: 'Livre des morts, sacrifice des guerriers faucheurs : désormais +40 %[x] de dégâts des compétences principales (au lieu de +15 %[x]), nombre de faucheurs toujours réduit de moitié.' },
    { cls: 'necromancer', kind: 'rework', patch: '3.3.0', en: 'The Mortacrux: its Macabre Skill Ranks affix is replaced by Core Skill Ranks.', fr: 'Mortacrux : l\'affixe de rangs de compétence macabre est remplacé par des rangs de compétence principale.' },
    { cls: 'necromancer', kind: 'fix', patch: '3.3.1', en: 'Rathma\'s Waking Touch no longer triggers Lucky Hit effects from damage redirected to your Minions.', fr: 'Toucher d\'éveil de Rathma ne déclenche plus d\'effets de Coup de chance via les dégâts redirigés sur vos serviteurs.' },

    // Paladin
    { cls: 'paladin', kind: 'buff', patch: '3.3.0', en: 'Aura Potency now boosts the full value of your auras, including Skill Ranks (it used to ignore them).', fr: 'L\'efficacité des auras augmente désormais leur valeur totale, rangs de compétence compris (elle les ignorait auparavant).' },
    { cls: 'paladin', kind: 'buff', patch: '3.3.0', en: 'Heaven\'s Fury: enemies it hits take 30%[x] more damage from all your Judicator Skills (was 20%[x], Heaven\'s Fury only).', fr: 'Fureur des Cieux : les cibles touchées subissent 30 %[x] de dégâts supplémentaires de toutes vos compétences de juge (au lieu de 20 %[x], Fureur des Cieux seule).' },
    { cls: 'paladin', kind: 'buff', patch: '3.3.0', en: 'Zealot Oath: damage 35% → 45%, plus 15% Damage Reduction at maximum Fervor.', fr: 'Serment de fanatique : dégâts 35 → 45 %, plus 15 % de réduction des dégâts au maximum de ferveur.' },
    { cls: 'paladin', kind: 'nerf', patch: '3.3.0', en: 'Fortress: Resolve damage bonus 4% → 2% per stack, and only for Juggernaut Skills.', fr: 'Forteresse : bonus aux dégâts de Détermination 4 → 2 % par cumul, et seulement pour les compétences de mastodonte.' },

    // Rogue / Voleur
    { cls: 'rogue', kind: 'rework', patch: '3.3.0', en: 'Shadow Imbuement: re-applying it now stacks for extra damage instead of just refreshing it.', fr: 'Imprégnation d\'ombre : chaque nouvelle application se cumule désormais pour plus de dégâts au lieu de simplement se réinitialiser.' },
    { cls: 'rogue', kind: 'buff', patch: '3.3.0', en: 'Orphan Maker: damage 80-100% → 150-180%[x].', fr: 'Orphelineuse : dégâts 80-100 % → 150-180 %[x].' },
    { cls: 'rogue', kind: 'buff', patch: '3.3.0', en: 'Skyhunter: damage 80-100% → 135-175%.', fr: 'Chasse-cieux : dégâts 80-100 % → 135-175 %.' },
    { cls: 'rogue', kind: 'buff', patch: '3.3.0', en: 'Barrage, Succession Variant: damage 20% → 30%.', fr: 'Déluge, variante Succession : dégâts 20 → 30 %.' },

    // Sorcerer / Sorcier
    { cls: 'sorcerer', kind: 'rework', patch: '3.3.0', en: 'Incinerate: the damage bonus that builds while you channel is now called Intensity, and the skill was reworked around it.', fr: 'Incinération : le bonus aux dégâts qui monte pendant la canalisation s\'appelle désormais « intensité », et la compétence a été repensée autour.' },
    { cls: 'sorcerer', kind: 'buff', patch: '3.3.0', en: 'Inferno, Living Bomb Variant: damage 106% → 225%.', fr: 'Inferno, variante Bombe vivante : dégâts 106 → 225 %.' },
    { cls: 'sorcerer', kind: 'rework', patch: '3.3.0', en: 'Firewall, Ring of Fire Variant: damage 300% → 100%, but cooldown 12 s → 8 s and duration 3.5 s → 5 s.', fr: 'Mur de feu, variante Cercle de feu : dégâts 300 → 100 %, mais temps de recharge 12 → 8 s et durée 3,5 → 5 s.' },
    { cls: 'sorcerer', kind: 'nerf', patch: '3.3.0', en: 'Meteor, Overpower Upgrade: now grants Overpower at most 2 times per impact (was once per enemy hit).', fr: 'Météore, amélioration Accablement : octroie désormais au maximum 2 cumuls d\'accablement par impact (au lieu d\'un par cible touchée).' },

    // Spiritborn / Sacresprit
    { cls: 'spiritborn', kind: 'buff', patch: '3.3.0', en: 'Razor Wings: damage 120% → 160%; its Charge Cooldown upgrade now cuts the cooldown by 2 s and spends all Charges at once.', fr: 'Ailes acérées : dégâts 120 → 160 % ; l\'amélioration Temps de recharge des charges réduit désormais le temps de recharge de 2 s et utilise toutes les charges d\'un coup.' },
    { cls: 'spiritborn', kind: 'buff', patch: '3.3.0', en: 'Payback: damage 175% → 250%.', fr: 'Revanche : dégâts 175 → 250 %.' },
    { cls: 'spiritborn', kind: 'buff', patch: '3.3.0', en: 'Touch of Death: damage 400% → 450%.', fr: 'Toucher mortel : dégâts 400 → 450 %.' },
    { cls: 'spiritborn', kind: 'nerf', patch: '3.3.0', en: 'Stinger: damage 140% → 125%.', fr: 'Piqueur : dégâts 140 → 125 %.' },
    { cls: 'spiritborn', kind: 'fix', patch: '3.3.1', en: 'Rathma\'s Waking Touch no longer triggers Lucky Hit effects from damage redirected to Minions.', fr: 'Toucher d\'éveil de Rathma ne déclenche plus d\'effets de Coup de chance via les dégâts redirigés sur les serviteurs.' },

    // Warlock / Démoniste
    { cls: 'warlock', kind: 'buff', patch: '3.3.0', en: 'Metamorphosis: Basic Attack damage 65% → 95% and it attacks 15% faster.', fr: 'Métamorphose : dégâts de l\'attaque de base 65 → 95 % et cadence d\'attaque +15 %.' },
    { cls: 'warlock', kind: 'buff', patch: '3.3.0', en: 'Fiend of Abaddon, Abyssal Colossus Variant: Smash damage 700% → 1000%.', fr: 'Démon d\'Abaddon, variante Colosse des abîmes : dégâts de frappe 700 → 1 000 %.' },
    { cls: 'warlock', kind: 'rework', patch: '3.3.0', en: 'Apocalypse, Annihilation Variant: max stacks 100 → 200 but 40% → 15% damage per stack; free casts can no longer reset its cooldown to zero.', fr: 'Apocalypse, variante Annihilation : cumuls max 100 → 200 mais 40 → 15 % de dégâts par cumul ; les incantations gratuites ne remettent plus son temps de recharge à zéro.' },
    { cls: 'warlock', kind: 'nerf', patch: '3.3.0', en: 'Dark Prison, Calamity Cage Variant: damage per imprisoned enemy 100% → 35%.', fr: 'Sombre geôle, variante Cage de calamité : dégâts par cible emprisonnée 100 → 35 %.' },
    { cls: 'warlock', kind: 'fix', patch: '3.3.1', en: 'Seed of Horazon amulet: gave less damage per Wrath than intended; now fixed (so it hits harder).', fr: 'Amulette Graine d\'Horazon : octroyait moins de dégâts par point de colère que prévu ; corrigé (elle frappe donc plus fort).' },
  ];

  // crafting: recipes, materials, components
  const CRAFTING = [
    { area: 'recipes', en: 'New Horadric Cube recipe, Horadric Transmutation: turns a Legendary into a Horadric item without changing its properties. Costs 5 Set Charms. On an item that is already Horadric it re-rolls the affix ranges (not on jewelry).', fr: 'Nouvelle recette du cube horadrique, Transmutation horadrique : transforme un légendaire en objet horadrique sans modifier ses propriétés. Coûte 5 charmes d\'ensemble. Sur un objet déjà horadrique, elle relance la fourchette des affixes (pas sur les bijoux).' },
    { area: 'recipes', en: 'Horadric Cube, Necromancer Upgrade to Unique: can now give The Furnace when you use a two-handed mace.', fr: 'Cube horadrique, Transmuter en objet unique (nécromancien) : peut désormais donner La Fournaise avec une masse à deux mains.' },
    { area: 'recipes', en: 'Horadric Cube 3-into-1 recipe: the result keeps the "Crafted" label if any of the 3 items had it, so it can no longer dodge the crafted Mythic limit.', fr: 'Recette 3 objets en 1 du cube horadrique : le résultat garde le libellé « Artisanat » si l\'un des 3 objets l\'avait, pour ne plus contourner la limite des mythiques fabriqués.' },
    { area: 'recipes', en: 'Fixed: Upgrade to Unique could give Thundergod\'s Blessing to classes that cannot equip it.', fr: 'Corrigé : Transmuter en objet unique pouvait donner Bénédiction du dieu du tonnerre à des classes incapables de s\'en équiper.' },
    { area: 'components', en: 'Runes: Que now needs 500 Offering (was 300) and Lac needs 600 (was 400).', fr: 'Runes : Que demande désormais 500 d\'offrande (au lieu de 300) et Lac 600 (au lieu de 400).' },
    { area: 'components', en: 'Tempering, Elemental Surge – Night: its poison now deals Poisoning damage over time instead of direct damage.', fr: 'Trempe, Afflux élémentaire – Nuit : le poison inflige désormais des dégâts d\'empoisonnement sur la durée au lieu de dégâts directs.' },
    { area: 'components', en: 'Hellfire Torch affix values can now be re-rolled.', fr: 'Les valeurs d\'affixe des Torches des flammes infernales peuvent désormais être relancées.' },
    { area: 'components', en: 'Talismans: the duplicate Gold Drop Rate affix was removed from charms; several Talisman Seal affixes now stack correctly.', fr: 'Talismans : l\'affixe de taux d\'apparition de l\'or en double a été retiré des charmes ; plusieurs affixes de sceaux de talisman se cumulent désormais correctement.' },
    { area: 'materials', en: 'Salvaging Mythic Charms and Seals now shows and gives the right materials.', fr: 'Le recyclage des charmes et sceaux mythiques affiche et octroie désormais les bons matériaux.' },
    { area: 'materials', en: 'Removed Elixirs no longer show up in the Alchemist\'s crafting list.', fr: 'Les élixirs supprimés n\'apparaissent plus dans la liste d\'artisanat de l\'alchimiste.' },
    { area: 'materials', en: 'Cabochon Merchant: hidden until you learn the Bauble Day War Plans node; fixed its pre-Torment stock missing Gems.', fr: 'Marchand de cabochons : inaccessible tant que le nœud Jour des babioles n\'est pas activé ; correction de son stock sans gemmes avant le Tourment.' },
  ];
  const CRAFT_AREAS = ['recipes', 'materials', 'components'];

  return { PATCH, KINDS, SUMMARY, CLASS_CHANGES, CRAFTING, CRAFT_AREAS };
});
