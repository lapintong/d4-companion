/*
 * What each talisman set bonus is worth, once it is active: the numbers of its text that change the character's stats.
 * Written by hand from the texts of the sets (patch 3.3.0, checked with Blizzard's patch notes): to go over each
 * season. test/talisman.test.js checks that each number is still in the text of its bonus.
 *
 * SETS: { English name: { pieces needed: [[stat, value, when?, times?]] } }
 *   when: true when the bonus needs a condition (a skill used, a form, a stack...). It then counts with "conditional" effects.
 *   times: stacks. The bonus counts at its most.
 *   'over': replaces what an earlier bonus of the set gives to the same stat, instead of adding to it.
 *   'about': an average or a best case that the text doesn't write as such.
 * A bonus that isn't here has nothing that can be counted: its text is still shown.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4SetBonus = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DMG = 'x#% All Damage Multiplier', CRIT = 'x#% Critical Strike Damage Multiplier', DR = '#% Damage Reduction', LIFE = '#% Maximum Life';
  const CAST = '+#% Cast Speed', MOVE = '+#% Movement Speed', ATK = '+#% Attack Speed';
  const of = (kind) => `x#% ${kind} Damage`;
  const SETS = {
    // Barbarian
    "Sescheron's Fury": { 2: [[DMG, 80, true], [CAST, -25, true]], 3: [[LIFE, 40]], 5: [[DMG, 500, true, 1, 'over']] },
    "Berserker's Crucible": { 2: [['+#% Damage while Berserking', 50, true], [CAST, 20, true]], 3: [[DR, 30, true]], 5: [[DMG, 200, true], ['#% Cooldown Reduction', 10, true], ['x#% Damage to Elites', 10, true]] },
    'Arms of Arreat': { 2: [[DMG, 100, true]], 5: [[DMG, 50, true, 3]] },
    "Bloodletter's Flow": { 3: [[LIFE, 30], ['+# Life On Hit', 500]], 5: [[of('Bleeding'), 200]] },
    "Bul-Kathos' Pride": { 2: [[of('Ancient'), 50]], 3: [[DR, 30, true]], 5: [[of('Ancient'), 200]] },
    // Druid
    "Storm Shepherd's Call": { 2: [[of('Storm'), 60]], 3: [[DR, 30, true]], 5: [[of('Storm'), 2.5, true, 100, 'about']] }, // with 100 Spirit
    'Song of the Old Mountain': { 2: [[DMG, 20, true, 3], [CRIT, 100, true]], 3: [[DR, 30, true]] },
    'Might of the Den Mother': { 2: [[DMG, 4, true, 20]], 3: [[DR, 25, true], [DR, 10, true]], 5: [[of('Werebear'), 225, true]] },
    'Rush of the Red Wolf Moon': { 2: [[of('Werewolf'), 60], [MOVE, 20, true], ['x#% Attack Speed', 20, true]], 3: [[DR, 20, true]], 5: [[of('Werewolf'), 250, true], [MOVE, 25, true], [CAST, 25, true]] },
    "Nafain's Bestiary": { 2: [[of('Companion'), 90, true]], 5: [[of('Companion'), 250]] },
    // Necromancer
    "Radament's Desecration": { 2: [[of('Profane and Macabre'), 70, true]], 3: [[DR, 30, true]], 5: [[of('Profane and Macabre'), 250]] },
    'Art of the Bone Weaver': { 2: [['+#% Critical Strike Chance', 10, true], [CRIT, 50, true]], 3: [[DR, 30, true]], 5: [[of('Bone'), 200, true]] },
    'Word of the Blood Binder': { 2: [[of('Blood'), 60, true]], 3: [[LIFE, 50, true]], 5: [[of('Blood'), 100]] },
    'Peace of the Black Shroud': { 2: [[of('Darkness'), 90]], 3: [[DR, 30, true]], 5: [[of('Shadow and Cold'), 200], [DMG, 50, true]] },
    "Rathma's Waking Touch": { 2: [[of('Summon'), 60]], 5: [[of('Summon'), 200]] },
    // Paladin
    "Cathan's Righteous Will": { 3: [[DR, 10, false, 2]], 5: [[DMG, 500, true]] },
    "Cathan's Dauntless Faith": { 2: [[CRIT, 3, true, 25], [CAST, 0.4, true, 25]], 3: [[DR, 30, true]], 5: [[of('Zealot'), 200]] },
    "Heaven's Radiant Fire": { 2: [[DMG, 12.5, true, 5]], 3: [[DR, 30, true]], 5: [[DMG, 25, true, 20, 'over']] },
    "Light's Epiphany": { 3: [[LIFE, 45, true], [MOVE, 10, true]], 5: [[of('Disciple'), 500, true]] },
    "Cathan's Iron Conviction": { 3: [[DR, 30]], 5: [[DMG, 80]] },
    // Rogue
    "Nilfur's Narrow Eye": { 2: [[MOVE, 3, true, 5], [of('Marksman'), 15, true, 5]], 3: [[DR, 30, true]], 5: [[of('Marksman'), 200, true]] },
    'Way of the Blurring Blade': { 2: [[of('Cutthroat'), 60], [CRIT, 10, true]], 3: [[DR, 30, true]], 5: [[CAST, 40, true], [DMG, 250, true]] },
    'Applied Alchemy': { 2: [[of('Grenade and Trap'), 60]], 3: [[DR, 30, true]], 5: [[of('Grenade and Trap'), 250, true]] },
    'Spellbound Steel': { 2: [[of('Imbued'), 60]], 3: [[LIFE, 40]], 5: [['+#% Lucky Hit Chance', 50, true]] },
    'Legacy of the Sightless': { 2: [[DMG, 60, true]], 3: [[DR, 30, true]], 5: [[DMG, 250, true]] },
    // Every class
    Slaughter: { 2: [[DR, 5], [DMG, 10]], 3: [['#% Damage Reduction from Elites', 10], ['x#% Damage to Elites', 15]] },
    'Practiced Technique': { 2: [[ATK, 5], [MOVE, 15]] },
    Survival: { 2: [['+# Armor', 1000], ['+# Resistance to All Elements', 100]], 3: ['Strength', 'Intelligence', 'Willpower', 'Dexterity'].map((a) => [`+# ${a}`, 200]) },
    Mastery: { 2: [['+# to All Skills', 2]] },
    // Sorcerer
    "Habacalva's Cauldron": { 2: [[of('Pyromancy'), 7, true, 15]], 3: [[DR, 2, true, 15]], 5: [[of('Pyromancy'), 200, true]] },
    'Breath of the Frozen Sea': { 2: [[of('Frost'), 70]], 3: [[LIFE, 30]], 5: [[of('Frost'), 200]] },
    "Cain's Wild Lightning": { 2: [[of('Shock'), 63, false, 1, 'about']], 5: [[of('Shock'), 500, false, 1, 'over', 'about']] }, // on average: any roll up to 125%, then the best of two up to 750%
    "Tal Rasha's Threefold Way": { 3: [['+#% Resistance to All Elements', 30, true, 3]], 5: [[DMG, 100, true]] },
    "Tiraj's Uncanny Insight": { 2: [[of('Conjuration'), 60]], 3: [[DR, 30, true]], 5: [[of('Conjuration'), 200]] },
    // Spiritborn
    "Balazan's Bite": { 3: [[LIFE, 40]], 5: [[of('Poison'), 250, true]] },
    "Wumba's Embrace": { 2: [['+# Thorns', 10000]], 3: [['#% Block Chance', 30], [DR, 25]], 5: [[of('Gorilla'), 150]] },
    "Rezoka's Rage": { 2: [[CAST, 5, true, 5], [CRIT, 10, true, 5]], 3: [['#% Dodge Chance', 5, true, 5], [DR, 5, true, 5]], 5: [[of('Jaguar'), 25, true]] }, // per Ferocity: counted once
    "Kwatli's Grace": { 2: [[of('Eagle'), 50, true]], 3: [[DR, 30, true]], 5: [[MOVE, 35], [of('Eagle'), 225, true]] },
    'Bliss of the Multitude': { 2: [[DMG, 15, true]], 5: [[DMG, 40, true]] }, // per Spirit type: counted once
    // Warlock
    'Fulcrum of Mefis': { 2: [[DMG, 200, true]] },
    'Flesh of Abaddon': { 2: [[DMG, 2, true]], 3: [[LIFE, 20, true]], 5: [[of('Hellfire'), 66, true]] }, // per stack: counted once
    'Shadow of Harash': { 3: [[DR, 25, true]], 5: [[of('Abyss'), 350, true], [DMG, 100, true]] },
    'Rite of the Nameless': { 2: [[DMG, 200, true]], 3: [[DR, 40, true]], 5: [[DMG, 200, true]] },
    'Chains of Horazon': { 3: [[DR, 8.5, true]], 5: [[DMG, 200, true], [DMG, 10, true, 1, 'about'], [ATK, 25, true, 1, 'about'], [MOVE, 25, true, 1, 'about']] }, // it brings every demon's bonus of the first one
  };

  /** What the active bonuses of a set give: [{ need, key, v, when }]. tiers: [[needed, text, active]] */
  function gives(name, tiers) {
    const set = SETS[name] || {};
    const out = [];
    for (const [need, , on] of tiers) {
      if (!on) continue;
      for (const [key, v, when, times = 1, ...how] of set[need] || []) {
        if (how.includes('over')) for (let i = out.length - 1; i >= 0; i--) if (out[i].key === key) out.splice(i, 1);
        out.push({ need, key, v: Math.round(v * times * 100) / 100, when: !!when });
      }
    }
    return out;
  }

  return { SETS, gives };
});
