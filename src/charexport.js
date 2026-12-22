/*
 * Exports an imported character for Diablo IV websites. Pure functions: main.js writes the files and
 * opens the site.
 *
 * Checked on 2026-12-22: Maxroll, D4Builds and Mobalytics document no way to load a character or gear from
 * a file, so they get a gear sheet to copy by hand. These sites do load one:
 *  - D4 Companion (web), github.com/joaopmanso/d4companion: its "Import backup" JSON (aivault/data-model.md);
 *  - D4 Damage Calc, github.com/jlian/d4-damage-calc: build JSON pasted in its "{ } JSON" box (src/state.ts);
 *  - AusCraft Theorycraft: its Gear Reader takes tooltip screenshots.
 * All of them are in English, so exports always use the English wording.
 */
const R = require('./itemread.js');

const SITES = [
  { id: 'd4cweb', name: 'D4 Companion (web)', url: 'https://joaopmanso.github.io/d4companion/#/characters', mode: 'file' },
  { id: 'auscraft', name: 'AusCraft Theorycraft', url: 'https://d4theorycraft.auscraft.games', mode: 'shots' },
  { id: 'dmgcalc', name: 'D4 Damage Calc', url: 'https://jlian.github.io/d4-damage-calc/', mode: 'paste' },
  { id: 'maxroll', name: 'Maxroll', url: 'https://maxroll.gg/d4/planner', mode: 'sheet' },
  { id: 'd4builds', name: 'D4Builds', url: 'https://d4builds.gg/', mode: 'sheet' },
  { id: 'mobalytics', name: 'Mobalytics', url: 'https://mobalytics.gg/diablo-4', mode: 'sheet' },
];

const CLASS_NAME = { barbarian: 'Barbarian', druid: 'Druid', necromancer: 'Necromancer', rogue: 'Rogue', sorcerer: 'Sorcerer', spiritborn: 'Spiritborn', paladin: 'Paladin', warlock: 'Warlock' };
const MAIN_STAT = { Barbarian: 'Strength', Paladin: 'Strength', Druid: 'Willpower', Warlock: 'Willpower', Necromancer: 'Intelligence', Sorcerer: 'Intelligence', Rogue: 'Dexterity', Spiritborn: 'Dexterity' };
const TYPE_NAME = Object.fromEntries(R.TYPES.map((t) => [t[2], t[0].replace(/(^|[ -])\w/g, (m) => m.toUpperCase())]));
const SLOT_NAME = {
  helm: 'Helm', chest: 'Chest Armor', gloves: 'Gloves', pants: 'Pants', boots: 'Boots', amulet: 'Amulet', ring1: 'Ring 1', ring2: 'Ring 2', weapon: 'Weapon', offhand: 'Off-hand',
  bludgeoning: 'Bludgeoning weapon', slashing: 'Slashing weapon', dual1: 'Dual wield weapon 1', dual2: 'Dual wield weapon 2', ranged: 'Ranged weapon',
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nameEn = (it) => (it.ref && it.ref.kind === 'unique' ? it.ref.en : it.name);
const typeEn = (it) => [it.ancestral && 'Ancestral', it.rarity === 'mythic' ? 'Mythic Unique' : cap(it.rarity), TYPE_NAME[it.type]].filter(Boolean).join(' ');
const powerEn = (it) => {
  if (!it.power) return '';
  if (it.lang === 'en' || !it.ref) return it.power.text;
  const db = require('./itemdb.js');
  const row = (it.ref.kind === 'unique' ? db.UNIQUES : db.ASPECTS).find((r) => r[0] === it.ref.en);
  // the French text gives its numbers in the same order when there are as many of them
  return row && (row[2].match(/#/g) || []).length === it.power.v.length ? R.fill(row[2], it.power.v, 'en') : it.power.text;
};
const slotsOf = (c) => R.slotsFor(c.cls).filter((s) => c.gear[s]);

// ---- D4 Companion (web) ----
const WEB_SLOT = { bludgeoning: 'bludgeoning-weapon', slashing: 'slashing-weapon', dual1: 'dual-wield-weapon-1', dual2: 'dual-wield-weapon-2', ranged: 'ranged-weapon' };
const WEB_KEYS = [
  ['ranksAll', /to All Skills$/], ['willpower', /Willpower$/], ['allStats', /All Stats$/], ['life', /Maximum Life$/], ['critChance', /^\W*Critical Strike Chance$/],
  ['critDamage', /^\W*Critical Strike Damage( Multiplier)?$/], ['vulnDamage', /^\W*Vulnerable Damage( Multiplier)?$/], ['fireDamageMult', /^\W*Fire Damage Multiplier$/], ['fireDamage', /^\W*Fire Damage$/],
  ['attackSpeed', /^\W*Attack Speed$/], ['evadeCdr', /Evade Cooldown Reduction$/], ['evadeCharges', /Evade Charges?$/], ['cdr', /^\W*Cooldown Reduction$/], ['resourceGen', /Resource Generation$/],
  ['movementSpeed', /^\W*Movement Speed$/], ['damageReduction', /^\W*Damage Reduction$/], ['resAll', /Resistance to All Elements$/], ['fireRes', /Fire Resistance$/], ['lightningRes', /Lightning Resistance$/],
  ['coldRes', /Cold Resistance$/], ['poisonRes', /Poison Resistance$/], ['shadowRes', /Shadow Resistance$/], ['physicalRes', /Physical Resistance$/], ['armor', /^\W*Armor$/], ['weaponDamage', /^\W*Weapon Damage$/],
  ['impairment', /Impairment Reduction$/], ['lifeOnKill', /Life On Kill$/i], ['lifeOnHit', /Life On Hit$/i], ['lifePerSecond', /Life Regeneration$|Life per Second$/i], ['healingReceived', /Healing Received$/],
  ['barrier', /Barrier Generation$/], ['dodge', /Dodge Chance$/], ['strength', /Strength$/], ['dexterity', /Dexterity$/], ['intelligence', /Intelligence$/], ['thorns', /Thorns$/], ['luckyHit', /^\W*Lucky Hit Chance$/],
];
function webKey(key) {
  if (!key) return null;
  const hit = WEB_KEYS.find(([, re]) => re.test(key.replace(/#/g, '')));
  if (hit) return hit[0];
  const rank = key.match(/^\+?# (?:Ranks? )?to (.+)$/);
  return rank ? `ranks:${rank[1].toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : null;
}

/** pictures: { slot: data URL }; buildId: a guide id of that site for the character's class. */
function d4cweb(c, pictures = {}, buildId = null) {
  const gear = {};
  const images = {};
  for (const slot of slotsOf(c)) {
    const it = c.gear[slot];
    const shot = pictures[slot] ? `s${c.id}${slot}` : undefined;
    if (shot) images[shot] = pictures[slot];
    gear[WEB_SLOT[slot] || slot] = {
      name: nameEn(it), rarity: it.rarity === 'common' ? 'magic' : it.rarity, ancestral: it.ancestral, itemPower: it.itemPower, type: typeEn(it),
      slot: { weapon: 'weapon', ring: 'ring' }[it.slotKind] || it.slotKind || slot,
      affixes: it.stats.filter((s) => s.kind !== 'gem').map((s) => ({ text: R.statText(s, 'en'), key: s.kind === 'base' ? null : webKey(s.key), kind: s.kind === 'base' ? 'implicit' : 'affix', ga: !!s.ga })),
      power: it.rarity === 'unique' || it.rarity === 'mythic' ? powerEn(it) : '',
      aspect: it.rarity === 'legendary' && it.power ? `${it.ref ? `${/^of /i.test(it.ref.en) ? `Aspect ${it.ref.en}` : `${it.ref.en} Aspect`}: ` : ''}${powerEn(it)}` : '',
      sockets: it.stats.filter((s) => s.kind === 'gem').map((s) => R.statText(s, 'en')),
      ...(shot ? { shot } : {}), updated: it.at,
    };
  }
  const char = { id: c.id, name: c.name, className: CLASS_NAME[c.cls], buildId, gear, talisman: { seal: null, charms: [null, null, null, null, null, null] }, stats: {} };
  return JSON.stringify({ app: 'd4companion', version: 1, exported: new Date().toISOString(), activeId: c.id, characters: [char], settings: { engine: 'auto' }, images }, null, 2);
}

// ---- D4 Damage Calc ----
const CALC_WEAPON = { sword: '1h_sword', mace: '1h_mace', axe: '1h_axe', scythe: '1h_scythe', dagger: '1h_dagger', flail: '1h_flail', wand: '1h_wand', shield: 'shield', focus: 'focus', totem: 'totem', mace2: '2h_mace', axe2: '2h_axe', sword2: '2h_sword', scythe2: '2h_scythe', polearm: '2h_polearm', glaive: '2h_glaive', quarterstaff: '2h_qstaff', staff: '2h_staff', bow: '2h_bow', crossbow: '2h_xbow' };
const CALC_NAMES = { helm: 'Helm', chest: 'Chest', pants: 'Pants', boots: 'Boots', gloves: 'Gloves', amulet: 'Amulet', ring1: 'Ring 1', ring2: 'Ring 2' };

// Which of the calculator's groups a stat belongs to, and its value there (percentages as fractions).
function bucket(st, className, onWeapon) {
  if (!st.key || !st.v.length || st.kind === 'base') return null;
  const k = st.key.replace(/^\W+/, '');
  const v = st.v[0];
  const pct = Math.round(v * 100) / 10000;
  const mult = /^x#%/.test(st.key);
  if (k === MAIN_STAT[className] || k === 'All Stats') return st.key.includes('%') ? ['MAINSTAT_PCT', pct] : ['MAINSTAT', v];
  if (mult) {
    if (onWeapon && st.kind === 'gem') return ['GEM', pct];
    if (k === 'Critical Strike Damage Multiplier') return ['CSDM', pct];
    if (k === 'Vulnerable Damage Multiplier') return ['VDM', pct];
    if (k === 'Damage Over Time Multiplier') return ['DOTM', pct];
    if (k === 'All Damage Multiplier' || /^(Fire|Cold|Lightning|Poison|Shadow|Physical|Holy)( and \w+)? Damage Multiplier$/.test(k)) return ['ALLM', pct];
    return null;
  }
  if (k === 'Critical Strike Chance') return ['CRITCHANCE', pct];
  if (k === 'Critical Strike Damage') return ['CRITADD', pct];
  if (k === 'Weapon Damage' && !st.key.includes('%')) return ['WEPDMG', v];
  if (k === 'Damage' && st.key.includes('%')) return ['ADDITIVE', pct];
  return null;
}

function dmgcalc(c) {
  const className = CLASS_NAME[c.cls];
  const slots = [];
  let onGear = 0;
  let w = 0;
  for (const slot of slotsOf(c)) {
    const it = c.gear[slot];
    const armor = CALC_NAMES[slot];
    const affixes = it.stats.map((s) => { const b = bucket(s, className, !armor); return b && { bucket: b[0], value: b[1], label: R.statText(s, 'en') }; }).filter(Boolean);
    onGear += affixes.filter((a) => a.bucket === 'MAINSTAT').reduce((n, a) => n + a.value, 0);
    if (armor) slots.push({ id: slot, name: armor, affixes });
    else { w++; slots.push({ id: `wep${w}`, name: `Weapon ${w}`, weaponTypeId: CALC_WEAPON[it.type] || 'none', affixes }); }
  }
  // the calculator wants the main stat without gear: the character screen's total minus what the gear gives
  const sheet = c.stats && c.stats[MAIN_STAT[className].toLowerCase()];
  return JSON.stringify({ schemaVersion: 2, classId: className, ...(sheet ? { baseMainStat: Math.max(0, sheet - onGear) } : {}), slots }, null, 2);
}

// ---- gear sheet (planners without an import) ----
function sheet(c, lang = 'en') {
  const line = '-'.repeat(60);
  const out = [`${c.name} (${CLASS_NAME[c.cls]})`, line];
  for (const slot of slotsOf(c)) {
    const it = c.gear[slot];
    out.push('', `[${SLOT_NAME[slot]}] ${nameEn(it)}`, `  ${typeEn(it)}${it.itemPower ? `, ${it.itemPower} Item Power` : ''}`);
    if (it.ref && it.ref.kind === 'aspect') out.push(`  Aspect: ${/^of /i.test(it.ref.en) ? `Aspect ${it.ref.en}` : `${it.ref.en} Aspect`}`);
    for (const s of it.stats) out.push(`  ${s.kind === 'gem' ? 'o' : s.ga ? '*' : '-'} ${R.statText(s, lang)}`);
    if (it.power) out.push(`  > ${powerEn(it)}`);
  }
  out.push('', line, 'Totals from gear', '');
  for (const r of R.totals(c.gear)) out.push(`  ${r.key ? R.statText({ key: r.key, v: r.v }, lang) : r.text}`);
  out.push('', '* = greater affix, o = gem', '');
  return out.join('\r\n');
}

module.exports = { SITES, CLASS_NAME, SLOT_NAME, d4cweb, dmgcalc, sheet, bucket, webKey, slotsOf };
