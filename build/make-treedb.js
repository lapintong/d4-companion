/*
 * Generates src/treedb.js: skill trees, Paragon boards and glyphs, charms and sets, mercenary trees and the
 * seasonal War Plans tree, from the game data published by https://github.com/DiabloTools/d4data (MIT).
 *
 *   node build/make-treedb.js <d4data checkout> [season number]
 *
 * Only these folders of d4data are needed (json/base/meta/...): ParagonBoard, ParagonNode, ParagonGlyph,
 * ParagonGlyphAffix, ParagonThreshold, SkillKit, SetItemBonus, Season, Power, Affix, GameBalance, Item/Talisman_Charm_Set_*, and
 * json/enUS_Text/meta/StringList. d4data is English only: French comes from build/treedb-fr.json (see
 * "French" below), and what has no French there stays in English in the app.
 */
const fs = require('fs');
const path = require('path');

const [root, seasonArg] = process.argv.slice(2);
if (!root) { console.error('usage: node build/make-treedb.js <d4data checkout> [season]'); process.exit(1); }
const META = path.join(root, 'json/base/meta');
const TEXT = path.join(root, 'json/enUS_Text/meta/StringList');
const EXT = { ParagonBoard: 'pbd', ParagonNode: 'pgn', ParagonGlyph: 'gph', ParagonGlyphAffix: 'gaf', ParagonThreshold: 'pth', SkillKit: 'skl', SetItemBonus: 'set', Power: 'pow', Affix: 'aff' };
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const memo = (fn) => { const m = new Map(); return (...a) => { const k = a.join('|'); if (!m.has(k)) m.set(k, fn(...a)); return m.get(k); }; };
const meta = memo((group, name) => read(path.join(META, group, `${name}.${EXT[group]}.json`)));
const textFiles = new Map(fs.readdirSync(TEXT).map((f) => [f.toLowerCase(), f]));
const strings = memo((name) => { const f = textFiles.get(`${name}.stl.json`.toLowerCase()); const d = f && read(path.join(TEXT, f)); return d ? Object.fromEntries(d.arStrings.map((s) => [s.szLabel, s.szText])) : {}; });
const balance = (name) => new Map(read(path.join(META, 'GameBalance', `${name}.gam.json`)).ptData[0].tEntries.map((e) => [e.tHeader.szName, e]));
const files = (group, re) => fs.readdirSync(path.join(META, group)).filter((f) => re.test(f)).map((f) => f.replace(/\.[a-z]+\.json$/, '')).sort();
const nameOf = (ref) => (ref ? ref.name : null);
const r2 = (n) => Math.round(n * 1e4) / 1e4;

const FORMULAS = balance('AttributeFormulas');
const TAGS = new Map([...balance('SkillTags')].map(([k, e]) => [e.tHeader.szNameGBIDHash, k]));
const TABLES = read(path.join(META, 'GameBalance/PowerFormulaTables.gam.json')).ptData[0].tEntries.map((e) => e.flValue);
const powerById = new Map();
for (const f of files('Power', /\.json$/)) { const p = meta('Power', f); powerById.set(p.__snoID__, f); }

// Game functions that aren't in the data: values worked out from the numbers shown in game.
const BUDGET = {
  ParagonPowerBudgetMultiplierNodeMagicOffensive: 0.05, ParagonPowerBudgetMultiplierNodeMagicDefensive: 0.02,
  ParagonPowerBudgetMultiplierNodeRareMajorOffensive: 0.05, ParagonPowerBudgetMultiplierNodeRareMinorOffensive: 0.05,
  ParagonPowerBudgetMultiplierNodeRareMajorDefensive: 0.04, ParagonPowerBudgetMultiplierNodeRareMinorDefensive: 0.04,
  ParagonPowerBudgetMultiplierGlyphStatBonusRare: 0.066, ParagonPowerBudgetMultiplierGlyphThresholdBonusRare: 0.1,
};

// ---- formulas ("SF_1 * Table(34,sLevel)"): a small calculator; anything unknown makes the result null ----
function calc(src, env) {
  // "(1 + Mod.UpgradeA ? SF_20 : 0)" is written for "1 + (Mod.UpgradeA ? SF_20 : 0)": the texts of the skills confirm it
  src = String(src).replace(/\b1 \+ (Mod\.\w+ ?\? ?[\w.]+ ?: ?0)\)/g, '1 + ($1))');
  const toks = String(src).match(/"[^"]*"|\d*\.\d+|\d+\.?|[A-Za-z_][\w#]*|[<>=!]=|&&|\|\||[-+*/%()<>?:,.!{}]/g) || [];
  let i = 0;
  const peek = () => toks[i];
  const eat = (t) => (toks[i] === t ? (i++, true) : false);
  const op = (a, b, f) => (a === null || b === null ? null : f(a, b));
  function ternary() {
    const c = or();
    if (!eat('?')) return c;
    const a = ternary();
    if (!eat(':')) return null;
    const b = ternary();
    return c === null ? null : c ? a : b;
  }
  function or() { let a = and(); while (eat('||')) a = op(a, and(), (x, y) => +(!!x || !!y)); return a; }
  function and() { let a = cmp(); while (eat('&&')) a = op(a, cmp(), (x, y) => +(!!x && !!y)); return a; }
  function cmp() {
    let a = sum();
    const ops = { '<': (x, y) => +(x < y), '>': (x, y) => +(x > y), '<=': (x, y) => +(x <= y), '>=': (x, y) => +(x >= y), '==': (x, y) => +(x === y), '!=': (x, y) => +(x !== y) };
    while (ops[peek()]) { const f = ops[toks[i++]]; a = op(a, sum(), f); }
    return a;
  }
  function sum() { let a = mul(); for (;;) { if (eat('+')) a = op(a, mul(), (x, y) => x + y); else if (eat('-')) a = op(a, mul(), (x, y) => x - y); else return a; } }
  function mul() { let a = unary(); for (;;) { if (eat('*')) a = op(a, unary(), (x, y) => x * y); else if (eat('/')) a = op(a, unary(), (x, y) => (y ? x / y : null)); else return a; } }
  function unary() { if (eat('-')) return op(unary(), 0, (x) => -x); if (eat('+')) return unary(); if (eat('!')) return op(unary(), 0, (x) => +!x); return atom(); }
  function atom() {
    const t = toks[i++];
    if (t === undefined) return null;
    if (t === '(' || t === '{') { const v = ternary(); if (!eat(')')) eat('}'); return v; }
    if (/^[\d.]/.test(t)) return Number(t);
    let ref = t;
    while (peek() === '.') { i++; ref += `.${(toks[i++] || '').replace(/"/g, '')}`; }
    if (eat('(')) {
      const args = [];
      if (!eat(')')) { do args.push(ternary()); while (eat(',')); eat(')'); }
      if (ref in BUDGET) return BUDGET[ref];
      if (/^(AffixIsEquipped|HasBuff|PowerIsEquipped|IsPowerEquipped|BuffIsActive|HasSetBonus)$/i.test(ref)) return 0; // the tree alone
      if (args.some((a) => a === null)) return null;
      if (ref === 'Table') return TABLES[args[0]] ? TABLES[args[0]][args[1]] ?? null : null;
      const F = { Min: Math.min, Max: Math.max, Floor: Math.floor, Round: Math.round, Ceiling: Math.ceil, Ceil: Math.ceil, POW: Math.pow, Pow: Math.pow }[ref];
      return F ? F(...args) : null;
    }
    return env(ref);
  }
  const v = ternary();
  return i < toks.length || v === undefined || Number.isNaN(v) ? null : v;
}

const field = (f) => (f && f.value !== undefined ? f.value : null);
/** Values that a power's texts and formulas can refer to. */
function powerEnv(name, ctx = {}, depth = 0) {
  const p = meta('Power', name);
  const env = (ref) => {
    if (depth > 12) return null;
    let m;
    if (/^(sLevel|SkillRank|nRank|ParagonNodeRank)$/i.test(ref)) return ctx.rank || 1;
    if ((m = ref.match(/^SF_(\d+)$/)) && p) { const f = p.ptScriptFormulas[Number(m[1])]; return f ? calc(f.tFormula.value, powerEnv(name, ctx, depth + 1)) : null; }
    if ((m = ref.match(/^PowerTag\.(\w+)\.Script Formula (\d+)$/))) { const o = meta('Power', m[1]); const f = o && o.ptScriptFormulas[Number(m[2])]; return f ? calc(f.tFormula.value, powerEnv(m[1], {}, depth + 1)) : null; }
    if ((m = ref.match(/^Affix(?:\.\w+)?\.Static Value (\d+)$/))) return ctx.statics ? ctx.statics[Number(m[1])] ?? null : null;
    if ((m = ref.match(/^Affix_Value_(\d+)$/)) && ctx.values && ctx.values[ref] !== undefined) return ctx.values[ref];
    if (/^Mod\./.test(ref) || /#/.test(ref) || /^(Affix|SNO)\./.test(ref) || /_(Bonus|Percent)\w*$/.test(ref)) return 0; // other modifiers, gear
    if ((m = ref.match(/^buffduration/)) && p) { const all = [...new Set(p.arBuffs.map((b) => calc(b.tDuration.value, powerEnv(name, ctx, depth + 1))).filter((v) => v > 0))]; return all.length === 1 ? all[0] : null; }
    return null;
  };
  return env;
}

let lost = 0;
/** "[{SF_0}*100|1%x|]" -> "x20%". null when it can't be worked out. */
function shown(expr, fmt, env) {
  const v = calc(expr, env);
  if (v === null) return null;
  const dec = (fmt.match(/\d/) || [null])[0];
  const n = Number(v.toFixed(dec === null ? (/%/.test(fmt) ? 1 : 2) : Number(dec)));
  return `${/\+/.test(fmt) ? '+' : ''}${/x/i.test(fmt) ? 'x' : ''}${n.toLocaleString('en-US')}${/%/.test(fmt) ? '%' : ''}`;
}
function text(raw, env, vars = {}) {
  if (!raw) return '';
  let s = raw.replace(/\r/g, '').replace(/\u2028/g, '\n');
  // costs and lucky hit chances head the skill's text: they aren't stats of the tree
  s = s.replace(/\{if:ADVANCED_TOOLTIP\}[\s\S]*?\{\/if\}/g, '');
  for (let k = 0; k < 6 && /\{if:/.test(s); k++) s = s.replace(/\{if:([^}]*)\}((?:(?!\{if:|\{\/if\})[\s\S])*)\{\/if\}/g, (m, c, body) => { const [yes, no = ''] = body.split(/\{else\}/); return calc(c, env) ? yes : no; });
  s = s.replace(/^.*\{(Resource Cost|Cooldown Time|Recharge Time|Combat Effect Chance|Resource Gain)[^}]*\}.*\n?/gm, '');
  s = s.replace(/\{\/?(c|c_[a-z_]+|c_[A-Za-z]+|c:[^}]*|b|u|i)\}/g, '').replace(/\{icon:[^}]*\}\s*/g, '• ');
  for (const [k, v] of Object.entries(vars)) s = s.replace(new RegExp(`\\{${k}\\}`, 'gi'), (typeof v === 'number' ? `(${v})` : v));
  s = s.replace(/ *\((?:\{\/?[^}]*\})*\[[^\]]*PlayerHealthMax[^\]]*\](?:\{\/?[^}]*\})*\)/g, '').replace(/\{buffduration:[^}]*\}/gi, 'buffduration').replace(/ ?\{(dot|heal|shield|fortified|healing):[^}]*\}/gi, '');
  s = s.replace(/(^|[^[\w])buffduration/g, '$1[buffduration]').replace(/\{(SF_\d+)\|([^}]*)\}/g, '[$1|$2]').replace(/(\[[^\]]*)\}(\|)/g, '$1$2').replace(/#(\w+)/g, '#$1');
  s = s.replace(/\[([^\][|]*)((?:\|[^\]|]*)*)\]/g, (m, e, f) => { const by = f.match(/\|(\*\d+)/); const v = shown(by ? `(${e})${by[1]}` : e, f.replace(/\*\d+/, ''), env); if (v === null) { lost++; return '…'; } return v; });
  s = s.replace(/\{payload:[^}]*\}/gi, '§').replace(/\{(SF_\d+)\}/g, (m, e) => { const v = shown(e, '', env); if (v === null) { lost++; return '…'; } return v; });
  s = s.replace(/\{[^}]*\}/g, () => { lost++; return '…'; });
  s = s.replace(/ (for|over) … (seconds?|\|4[^;]*;[^;]*;)/g, '').replace(/§ (?=\w* ?damage)/g, '').replace(/§/g, '…');
  s = s.replace(/\|4(seconds?);(seconds?)(?!;)/g, '|4second:seconds;').replace(/ ?\(\)/g, '').replace(/^(Generates? \w+|Charges|Cooldown): .*\n/gm, '').replace(/…{2,}$/, '').replace(/Every \[2th/, 'Every few hits,').replace(/\[([\d.]+)(?![\d.]*\])/g, '$1');
  s = s.replace(/([\d.,]+|…)(\D{0,14}?)\|4([^:;]*):([^;]*);/g, (m, n, mid, one, many) => `${n}${mid}${n === '1' ? one : many}`).replace(/\|4([^:;]*):([^;]*);/g, '$2');
  return s.replace(/[+x]+x(?=\d)/g, 'x').replace(/\++(?=[+x]?\d)/g, (m) => m[0]).replace(/%%/g, '%').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();
}

// ---- French ----
// Official French wording collected from Wowhead (read in a browser), keyed by the game's own ids:
//   skill/node/glyph {id: [name, text]}, mod {skill id: [[mod ids], [texts]]}, names {"skill id" or "skill id:mod id": name},
//   set {affix id: text}, boards {class: [[id, name]]}, charms [[id, english, french]], text {english: french} (from Blizzard's French notes)
const WOW = { skill: {}, node: {}, glyph: {}, mod: {}, names: {}, set: {}, boards: {}, charms: [], text: {}, ...(read(path.join(__dirname, 'treedb-fr.json')) || {}) };
const FR = {};
for (const [en, fr] of require('../src/itemdb.js').UNIQUES) FR[en] = fr;
for (const [, en, fr] of WOW.charms) FR[en] = fr;
Object.assign(FR, WOW.text);
const boardFr = Object.fromEntries(Object.values(WOW.boards).flat().filter((b) => b[1]).map((b) => [b[0], b[1]]));
const frMissing = new Map(), frTotal = new Map(), frOld = [];
const NUM = /\d[\d.,]*(?<![.,])/g;
const digits = (t) => (t.match(NUM) || []).map((n) => Number(n.replace(/,(?=\d{3})/g, '')));
/** French sentence as the app shows it; its numbers are replaced by today's when the wording still matches. null when it no longer does. */
function align(en, fr) {
  if (!fr) return null;
  let t = fr.replace(/^(Coût|Chances? d’obtenir un coup de chance|Temps de recharge|Génération|Charges?|Coup de chance|Fureur générée|Esprit généré|Vigueur générée|Foi générée)[^\n]{0,24} : [^\n]*\n/gm, '')
    .replace(/(\d)[\u202f\u00a0 ](?=\d{3}\b)/g, '$1').replace(/ ?\((?:\d[\d.]*)\)/g, '')
    .replace(/(?:un total de |jusqu’à )?\d[\d.]*% (?:de |points de )dégâts(?=[^\n]{0,60}(?:adversaire|cible|zone|chacun|sur leur|\.|,))/g, (m, k) => (/points/.test(m) ? 'des dégâts' : m))
    .replace(/\d[\d.]*% points de dégâts/g, 'des dégâts').replace(/([\d.]+%)\s?\[x\]/g, 'x$1').replace(/\s?\[\+\]/g, '').replace(/(\d)\.0(?=%|\s|$)/g, '$1').replace(/\bxx(?=\d)/g, 'x');
  const a = digits(en), b = digits(t);
  const left = [...a];
  const keep = b.map((n) => { const k = left.indexOf(n); if (k < 0) return false; left.splice(k, 1); return true; });
  // more numbers in French (damage and durations the app leaves out in English) are fine when all of ours are there
  if (left.length && a.length !== b.length) return null;
  let i = 0;
  t = t.replace(NUM, (n) => (keep[i++] ? n : left.length ? String(left.shift()) : n));
  return t.replace(/(\d)\.(\d)/g, '$1,$2').replace(/ +/g, ' ').trim();
}
const single = (t) => t.replace(/\n(Barbare|Druide|Nécromancien|Voleur|Sorcier|Sacresprit|Paladin|Démoniste|Subo|Raheir|Varyana|Aldkin)(,[^\n]*)?$/, '').replace(/\nTypes d’objets autorisés[\s\S]*$/, '').trim();
/** Text in both languages: "text" when there is no French for it, else [en, fr]. */
function tr(en, what, fr) {
  if (!en) return '';
  frTotal.set(what, (frTotal.get(what) || 0) + 1);
  const f = fr || FR[en];
  if (f) return [en, f];
  frMissing.set(what, (frMissing.get(what) || 0) + 1);
  return en;
}
const trText = (en, what, fr) => { const f = align(en, fr); if (en && fr && !f) frOld.push([en, fr]); return tr(en, what, f); };

// ---- damage of the skills ----
const nameHash = (s) => [...s.toLowerCase()].reduce((h, c) => (Math.imul(h, 33) + c.charCodeAt(0)) >>> 0, 0);
// Those that the formulas don't give as the text does (one tick, twice the duration, a gear bonus): from Wowhead's tooltips
const HITS = { Sorcerer_Blizzard: [0, 350], Sorcerer_Firewall: [0, 300], Sorcerer_FrozenOrb: [112, 48], Sorcerer_Inferno: [21, 85], Sorcerer_ChainLightning: [43, 0], Necromancer_Blight: [40, 210], Necromancer_BoneStorm: [400, 0], X1_Necromancer_Ultimate4: [300, 0], Druid_Hurricane: [360, 0], Rogue_PoisonTrap: [0, 540], Paladin_LanceDive_OLD: [80, 0] };
/**
 * What the skill's own text calls its damage, at rank 1 and without any upgrade, in % of the weapon's damage:
 * [first hit, damage over time in all]. The first of each kind: the others belong to upgrades, combo points or a second part.
 */
function hitsOf(raw, p, env) {
  const found = [0, 0];
  for (const [, kind, name] of raw.matchAll(/\{(payload|dot):([^}]*)\}/gi)) {
    const at = /^dot$/i.test(kind) ? 1 : 0;
    if (found[at] || /UPGRADE|VARIANT|TERRAIN|_[123]CP$/i.test(name)) continue;
    const part = (at ? p.arBuffs : p.arPayloads).find((x) => x.dwID === nameHash(name));
    const v = part && calc((at ? part.tDOT : part).tDamage.tHitpointScalar.value, env);
    const time = part && at ? calc(part.tDuration.value, env) : 1; // a buff's damage is per second
    if (v > 0 && time > 0) found[at] = Math.round(v * time * 1000) / 10;
  }
  return found.some(Boolean) ? found : null;
}

// ---- skill trees (classes, mercenaries, War Plans) ----
const REWARDS = new Map([...balance('SkillTreeRewards'), ...balance('Warplans_SkillTreeRewards')]);
const modFr = (id, m) => { const x = WOW.mod[id]; const i = x ? meta('Power', powerById.get(id)).arMods.map((y) => y.dwModId).filter((y) => x[0].includes(y)).indexOf(m) : -1; return i < 0 ? null : x[1][i]; };
function tree(kit) {
  const k = meta('SkillKit', kit);
  const nodes = k.arNodes.map((n) => {
    const x = Math.round(n.vPosition.x), y = Math.round(n.vPosition.y);
    const base = { x, y };
    const rw = n.gbidReward && REWARDS.get(n.gbidReward.name);
    if (!rw || !rw.snoPower) return { ...base, t: n.eRootNodeType === 1 ? 'root' : 'dot' };
    const power = rw.snoPower.name;
    const p = meta('Power', power);
    const s = strings(`Power_${power}`);
    const id = p ? p.__snoID__ : 0;
    const [frName, frText] = WOW.skill[id] || [WOW.names[id]];
    if (rw.eType === 1) {
      const mod = p && p.arMods.find((m) => m.szName === rw.szPowerMod);
      if (!mod) return { ...base, t: 'dot' };
      const env = powerEnv(power);
      return { ...base, t: 'mod', p: power, n: tr(s[`Mod${mod.dwModId}_Name`], 'skill mod', WOW.names[`${id}:${mod.dwModId}`]), d: trText(text(s[`Mod${mod.dwModId}_Description`], env), 'skill mod text', modFr(id, mod.dwModId)), m: 1, ...(n.nExclusiveGroupId > 0 ? { g: n.nExclusiveGroupId } : {}) };
    }
    const max = rw.dwMaxTalentRanks || 1;
    const passive = /passive/i.test(power) || /^Warplans/.test(power);
    const raw = s.desc || '';
    let d;
    if (max > 1 && max <= 5) {
      const all = Array.from({ length: max }, (_, i) => text(raw, powerEnv(power, { rank: i + 1 })));
      d = all.every((t) => t === all[0]) ? trText(all[0], 'skill text', frText) : all.map((t) => trText(t, 'skill text', frText));
      if (Array.isArray(d) && d !== all[0] && d.length === max && !all.every((t) => t === all[0])) return { ...base, t: passive ? 'pass' : 'skill', p: power, n: tr(s.name, 'skill', frName), ranks: d, m: max };
    } else d = trText(text(raw, powerEnv(power)), 'skill text', frText);
    const w = !passive && /^(?!Mercenary|NPC)/i.test(power) && p ? HITS[power] || hitsOf(raw, p, powerEnv(power)) : null;
    const e = w && p.eDamageType >= 0 ? DAMAGE[p.eDamageType] : null; // what its damage is made of
    return { ...base, t: passive ? 'pass' : 'skill', p: power, n: tr(s.name, 'skill', frName), d, m: max, ...(w ? { w } : {}), ...(e ? { e } : {}) };
  });
  return { nodes, links: k.arConnections.map((c) => [c.nIndexNodeA, c.nIndexNodeB]) };
}

// ---- Paragon ----
const DESCR = { ...strings('AttributeDescriptions') };
Object.assign(DESCR, { Damage_Bonus_To_High_Health: '+[{VALUE}*100|1%|] Damage to Healthy Enemies', Movement_Bonus_On_Elite_Kill: '+[{VALUE}*100|1%|] Movement Speed After Killing an Elite', Movement_Bonus_On_Elite_Kill_Duration: '' });
const DAMAGE = ['Physical', 'Fire', 'Lightning', 'Cold', 'Poison', 'Shadow', 'Holy'];
const TAG_NAMES = strings('SkillTagNames');
const TAG_TEXT = strings('SkillTags');
const unknownParams = new Set();
const RES = [0, 1, 99, 3, 6, 5, 8, 9, 10, 11];
const OTHER = { 'NecroArmy_Pet_Type_Attack_Speed_Bonus_Pct 2': 'Golem', 'Damage_Percent_Bonus_Vs_CC_Target 2': 'Stunned', 'Damage_Percent_Bonus_Per_Shapeshift_Form 1': 'Werebear' };
function param(attr, n) {
  if (/Resource/.test(attr)) return ['Mana', 'Fury', 'Wrath', 'Energy', 'Essence', 'Spirit', 'Vigor', 'Faith', 'Wrath', 'Dominance'][RES.indexOf(n)] || `resource ${n}`;
  if (powerById.has(n)) return strings(`Power_${powerById.get(n)}`).name || '';
  const u = n >>> 0;
  const tag = TAGS.get(u);
  if (tag) {
    const label = tag.replace(/^(Skill|Search|Keyword|FILTER|Primary)_/i, '');
    const own = TAG_TEXT[`${tag}_TagName`] || TAG_TEXT[`${tag}_Name`] || TAG_NAMES[`SKILL_TAG_${label.toUpperCase()}`] || TAG_NAMES[`PRIMARY_TAG_${label.toUpperCase()}`] || TAG_NAMES[tag];
    if (own) return own;
    unknownParams.add(`${attr} tag ${tag}`);
    return label.replace(/_/g, ' ');
  }
  if (/Dot_Type/.test(attr)) return ['Bleeding', 'Burning', 'Electrified', 'Frostbitten', 'Poisoned', 'Corrupted'][n] || '';
  if (/Damage_Type|Per_Damage/i.test(attr) && DAMAGE[n]) return DAMAGE[n];
  if (OTHER[`${attr} ${n}`]) return OTHER[`${attr} ${n}`];
  unknownParams.add(`${attr} ${n}`);
  return '';
}
/** One attribute of a node -> { k: "+#% Fire Damage", v } */
function stat(a) {
  const attr = a.__eAttribute_name__;
  const f = a.gbidFormula && FORMULAS.get(a.gbidFormula.name);
  const own = field(a.szAttributeFormula);
  let v = f ? calc(f.arRanges[0].tFormula.value, () => null) : own ? calc(own, () => null) : null;
  if (v === null && own) v = calc(own, () => null);
  const tpl = DESCR[attr];
  if (tpl === '' || v === null) return null;
  if (!tpl) { unknownParams.add(`no wording for ${attr}`); return null; }
  let value = null;
  const k = text(tpl.replace(/\[([^\][|]*)(?:\|([^\]|]*)\|?)?\]/i, (m, e, fmt) => {
    value = r2(calc(e.replace(/\{VALUE2?\}\}?/gi, `(${v})`).replace(/\}/g, ''), () => null));
    return `#${/%/.test(fmt || '') ? '%' : ''}`;
  }).replace(/\{VALUE1\}/gi, () => param(attr, a.nParam)), () => null);
  return { k: k.replace(/ +/g, ' '), v: value };
}
const RARITY = { 0: 'n', 1: 'n', 2: 'm', 3: 'r', 4: 'l' };
const statKeys = [];
const keyIndex = (k) => { let i = statKeys.indexOf(k); if (i < 0) i = statKeys.push(k) - 1; return i; };
function threshold(name) {
  const t = meta('ParagonThreshold', name);
  if (!t) return null;
  const list = t.ptThresholds.map((x) => {
    const at = (i) => calc(x.tThresholdValueFormula.value, (ref) => (ref === 'ParagonBoardEquipIndex' ? i : null));
    const base = at(0), one = at(1);
    return x.tThresholdAttribute && base !== null ? [(x.tThresholdAttribute.__eAttribute_name__ || '').replace(/_.*/, '').toLowerCase(), base, one - base] : null;
  }).filter(Boolean);
  return { list, cls: t.arUsableByClass || t.fUsableByClass };
}
// French wording of each stat, learnt from the nodes that have it: most frequent pairing wins
const statFr = {};
function learn(stats, fr) {
  const lines = fr.split(/ ?Bonus : | ?\n/)[0].split(/(?<=[\p{Ll})%])(?=\+\d|\p{Lu}|\d)/u).map((l) => l.trim()).filter(Boolean);
  const shownStats = stats.filter(Boolean);
  if (lines.length !== shownStats.length) return;
  shownStats.forEach((s, i) => {
    if (!/\d/.test(lines[i])) return;
    const t = lines[i].replace(/\+?\d[\d.,]*/, (m) => (m[0] === '+' ? '+#' : '#')).replace(/# ?%/, '#%').replace(/\|2/g, '');
    const c = (statFr[s.k] = statFr[s.k] || {});
    c[t] = (c[t] || 0) + (shownStats.length === 1 ? 3 : 1);
  });
}
const statInFrench = (k) => (Object.entries(statFr[k] || {}).sort((a, b) => b[1] - a[1])[0] || [])[0];
const nodeTable = {};
function node(name, cls) {
  const id = `${name}@${/^Generic_Rare/.test(name) ? cls : ''}`.replace(/@$/, '');
  if (nodeTable[id]) return id;
  const d = meta('ParagonNode', name);
  const out = { r: d.bHasSocket ? 's' : d.bIsGate ? 'g' : RARITY[d.eRarityOverride] || 'n' };
  const nm = strings(`ParagonNode_${name}`).Name;
  const [frName, frText = ''] = WOW.node[d.__snoID__] || [];
  if (nm && !d.bHasSocket && !d.bIsGate) out.n = tr(nm, 'paragon node', frName);
  const stats = d.ptAttributes.map(stat);
  learn(stats, single(frText));
  if (stats.some(Boolean)) out.a = stats.filter(Boolean).map((s) => [keyIndex(s.k), s.v]);
  if (d.ptBonusAttributeIndices.length) out.b = d.ptBonusAttributeIndices.map((i) => stats.slice(0, i + 1).filter(Boolean).length - 1);
  const th = d.arThresholdSelector.map((t) => threshold(nameOf(t))).filter(Boolean);
  const mine = th.find((t) => !t.cls || t.cls[CLASS_INDEX[cls]]) || th[0];
  if (mine) out.q = mine.list;
  if (d.snoPassivePower) { const p = d.snoPassivePower.name; out.d = trText(text(strings(`Power_${p}`).desc, powerEnv(p)), 'legendary node text', single(frText)); }
  nodeTable[id] = out;
  return id;
}
const CLASSES = { barbarian: ['Barb', 'Barbarian'], druid: ['Druid', 'Druid'], necromancer: ['Necro', 'Necromancer'], rogue: ['Rogue', 'Rogue'], sorcerer: ['Sorc', 'Sorcerer'], spiritborn: ['Spirit', 'Spiritborn'], paladin: ['Paladin', 'Paladin_NEW'], warlock: ['Warlock', 'Warlock'] };
const CLASS_INDEX = { sorcerer: 0, druid: 1, barbarian: 2, rogue: 3, necromancer: 4, spiritborn: 5, paladin: 6, warlock: 7 };
function boards(cls) {
  return files('ParagonBoard', new RegExp(`^Paragon_${CLASSES[cls][0]}_\\d+\\.`)).map((f) => {
    const d = meta('ParagonBoard', f);
    const cells = {};
    d.arEntries.forEach((e, i) => { if (e) cells[i] = node(e.name, cls); });
    return { id: f, n: tr(strings(`ParagonBoard_${f}`).Name || 'Start', 'board', boardFr[d.__snoID__]), w: d.nWidth, cells };
  });
}
function glyphs(cls) {
  return files('ParagonGlyph', /^Rare_/).filter((f) => (meta('ParagonGlyph', f).fUsableByClass || [])[CLASS_INDEX[cls]] && strings(`ParagonGlyph_${f}`).Name).map((f) => {
    const g = meta('ParagonGlyph', f);
    const [frName, frText = ''] = WOW.glyph[g.__snoID__] || [];
    const fr = frText.match(/^(?:Niveau[^\n]*\n)?Rayon : \d+\n([\s\S]*?)(?:\nBonus supplémentaire :\n([\s\S]*?)\nNécessaire[^\n]*)?(?:\nBonus légendaire :\n([\s\S]*?))?$/) || [];
    const hash = (t, x) => t && t.replace(/\+?\d[\d.]*%(?:\s?\[[x+]\])?(?=[^%]*$)/, x);
    const out = { id: f, n: tr(strings(`ParagonGlyph_${f}`).Name, 'glyph', frName) };
    const [main, extra, legend] = g.arAffixes.map((a) => a && meta('ParagonGlyphAffix', a.name));
    if (main) {
      const budget = main.gbidPowerBudgetFormula ? calc(FORMULAS.get(main.gbidPowerBudgetFormula.name).arRanges[0].tFormula.value, () => null) : 1;
      const src = main.unk_e80c332[0];
      // per level: value = (start + step * (level - 1)) for 5 points of a stat, or for the boosted nodes
      const per = src ? 5 : 1;
      out.a = { start: r2(budget * per * main.flStartingBonusScalar * 100), step: Math.round(budget * per * main.flAddedBonusScalarPerLevel * 1e6) / 1e4 };
      if (src) out.a.from = src.tSourceAttribute.__eAttribute_name__.replace(/_.*/, '').toLowerCase();
      else out.a.nodes = { 1: 'n', 2: 'm', 3: 'r' }[main.eAffectedNodeRarity] || '';
      out.a.d = trText(text(strings(`ParagonGlyphAffix_${g.arAffixes[0].name}`).Desc.replace(/\+?\[\{GlyphAffixScalar\}[^\]]*\]/, '+#%'), () => null), 'glyph text', hash(fr[1], '+#%'));
    }
    if (extra) {
      const p = nameOf(extra.snoBonusPassivePower);
      const own = strings(`ParagonGlyphAffix_${g.arAffixes[1].name}`).Desc;
      const d = own ? text(own, () => null) : p ? text(strings(`Power_${p}`).desc, powerEnv(p)) : '';
      if (d) out.x = trText(d, 'glyph text', fr[2]);
      const th = extra.arThresholdSelector[0] && threshold(extra.arThresholdSelector[0].name);
      if (th) out.q = th.list.map((q) => [q[0], q[1]]);
    }
    if (legend) out.l = { d: trText(text(strings(`ParagonGlyphAffix_${g.arAffixes[2].name}`).Desc.replace(/\[\{GlyphAffixScalar\}\|[^\]]*\]/, 'x#%'), () => null), 'glyph text', hash(fr[3], 'x#%')), start: r2(legend.flStartingBonusScalar * 100), step: r2(legend.flAddedBonusScalarPerLevel * 100) };
    return out;
  }).sort((a, b) => String(a.n).localeCompare(String(b.n)));
}

// ---- charms, sets and seals ----
const SET_CLASS = { Barb: 'barbarian', Druid: 'druid', Necro: 'necromancer', Pala: 'paladin', Rogue: 'rogue', Sorc: 'sorcerer', Spirit: 'spiritborn', Warlock: 'warlock' };
const SET_ITEMS = new Map(); // set -> the charms that belong to it
for (const f of fs.readdirSync(path.join(META, 'Item')).filter((x) => /^Talisman_Charm_Set_.*\.itm\.json$/.test(x)).sort()) {
  const d = read(path.join(META, 'Item', f));
  const n = nameOf(d.snoSetItemBonus);
  if (n && strings(`Item_${f.replace('.itm.json', '')}`).Name) SET_ITEMS.set(n, [...(SET_ITEMS.get(n) || []), f.replace('.itm.json', '')]);
}
// numbers that the data only gives as code: from Blizzard's patch notes (3.3.0). \u2026 when they don't say
const SET_FIX = { Talisman_Pala_04: [[/gain 0% increased/, 'gain 45% increased'], [/obtenez 0% de/, 'obtenez 45% de']], Talisman_Warlock_04: [[/Ritual by 0 seconds/, 'Ritual by … seconds'], [/progresse de 0 s/, 'progresse de … s']], Talisman_Druid_03: [[/\{\/u\]/, '']] };
const fixSet = (f, t) => { const fix = (x) => (SET_FIX[f] || []).reduce((y, [a, b]) => y.replace(a, b), x); return Array.isArray(t) ? t.map(fix) : fix(t); };
function sets() {
  return files('SetItemBonus', /^Talisman_/).map((f) => {
    const [, who] = f.match(/^Talisman_(?:Small_)?([A-Za-z]+?)_?(\d+)$/);
    const generic = who === 'Generic';
    const charms = (SET_ITEMS.get(f) || []).map((x) => tr(strings(`Item_${x}`).Name, 'charm'));
    const tiers = meta('SetItemBonus', f).ptTiers.filter((t) => t.snoAffix).map((t) => {
      const a = meta('Affix', t.snoAffix.name);
      const p = a && nameOf(a.snoPassivePower);
      return [t.nRequired, fixSet(f, trText(text(strings(`Affix_${t.snoAffix.name}`).Desc, powerEnv(p || '', { statics: a ? a.arStaticValues : [], values: Object.fromEntries((a ? a.ptItemAffixAttributes || [] : []).map((x) => [x.tAttribute.__eAttribute_name__, calc(field(x.tAttribute.szAttributeFormula), () => null)]).filter((x) => x[1] !== null)) })), 'set bonus', a && WOW.set[a.__snoID__] ? single(WOW.set[a.__snoID__]) : null))];
    });
    return { n: tr(strings(`SetItemBonus_${f}`).Name, 'set'), ...(generic ? {} : { cls: SET_CLASS[who] }), charms, tiers };
  }).filter((s) => s.n && s.charms.length);
}
function named(re, what) {
  const seen = new Map();
  for (const f of fs.readdirSync(TEXT).filter((x) => re.test(x)).sort()) {
    const n = strings(f.replace('.stl.json', '')).Name;
    if (n && !/^(charm|\[|ph )/i.test(n) && !seen.has(n)) seen.set(n, tr(n, what));
  }
  return [...seen.values()];
}

// ---- output ----
const season = Number(seasonArg) || Math.max(...fs.readdirSync(path.join(META, 'Season')).map((f) => Number((f.match(/^Season (\d+)\./) || [0, 0])[1])));
const db = { SEASON: { number: season, name: tr(Object.values(strings(`Season_Season ${season}`)).find((t) => /^[A-Z][\w'’]+( [\w'’]+){0,3}$/.test(t) && !/^(Dungeon|Begins|Ends)/.test(t)) || '', 'season'), tree: tree('Warplans_Seasonal_General') }, CLASSES: {} };
for (const cls of Object.keys(CLASSES)) db.CLASSES[cls] = { tree: tree(CLASSES[cls][1]), boards: boards(cls), glyphs: glyphs(cls) };
db.NODES = nodeTable;
db.STATS = statKeys.map((k) => tr(k, 'stat', statInFrench(k)));
db.MERCS = { shieldbearer: ['Raheir', 'ShieldBearer'], bountyhunter: ['Subo', 'BountyHunter'], berserkercrone: ['Varyana', 'BerserkerCrone'], cursedchild: ['Aldkin', 'CursedChild'] };
for (const [k, [n, kit]] of Object.entries(db.MERCS)) db.MERCS[k] = { n, tree: tree(`Mercenary_${kit}`) };
db.SETS = sets();
db.CHARMS = named(/^Item_Talisman_Charm_Uniq/, 'charm');
db.SEALS = named(/^Item_Talisman_Seal_/, 'seal');

const out = path.join(__dirname, '../src/treedb.js');
// as a JSON text, which is read about four times faster than the same data written as code
fs.writeFileSync(out, `// GENERATED by build/make-treedb.js from DiabloTools/d4data (MIT, build ${fs.existsSync(path.join(root, 'buildVersion.txt')) ? fs.readFileSync(path.join(root, 'buildVersion.txt'), 'utf8').trim() : '?'}). Do not edit.\n(function (root, db) { if (typeof module === 'object' && module.exports) module.exports = db; else root.D4TreeDb = db; })(typeof self !== 'undefined' ? self : this, JSON.parse('${JSON.stringify(db).replace(/[\\']/g, '\\$&')}'));\n`);
console.log(`${(fs.statSync(out).size / 1024).toFixed(0)} KB, ${lost} numbers not worked out`);
if (unknownParams.size) console.log('unknown:', [...unknownParams].join('; '));
console.log('without French:', Object.fromEntries([...frTotal].map(([k, n]) => [k, `${frMissing.get(k) || 0}/${n}`])));
if (process.env.OLD) fs.writeFileSync(process.env.OLD, JSON.stringify(frOld, null, 1));
