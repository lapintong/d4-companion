/*
 * Unique item stats for the Unique Locator pop-up.
 *
 * Stats come from Wowhead's Diablo IV tooltip service, in English or French, the first time
 * an item is hovered; main.js keeps them in a cache file so later hovers work offline.
 * The tooltip arrives as HTML: parseTooltip() turns it into plain text fields, so no remote
 * markup ever reaches the page. No Electron dependency, so test/tooltips.test.js runs in Node.
 */
const LANG_PATH = { en: '', fr: 'fr/' };
const MAX_AGE_MS = 7 * 24 * 3600 * 1000; // refresh cached stats weekly (patches change numbers)

const tooltipUrl = (id, lang) => `https://nether.wowhead.com/diablo-4/${LANG_PATH[lang] ?? ''}tooltip/item/${Number(id)}`;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lsqb: '[', rsqb: ']', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', hellip: '…' };

function text(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[\s\u00a0\u202f]+/g, ' ')
    .trim();
}

const divText = (html, cls) => {
  const m = html.match(new RegExp(`<div class="${cls}"[^>]*>([\\s\\S]*?)</div>`));
  return m ? text(m[1]) : '';
};

/** Wowhead tooltip HTML -> { type, base[], affixes[], power, flavor } (all plain text). */
function parseTooltip(html) {
  html = String(html || '');
  const out = { type: divText(html, 'whtt-item-type'), base: [], affixes: [], power: '', flavor: '' };

  const armor = divText(html, 'whtt-armor');
  if (armor) out.base.push(armor);
  const dmg = html.match(/<div class="whtt-damage">([\s\S]*?)<ul[^>]*>([\s\S]*?)<\/ul>\s*<\/div>/);
  if (dmg) {
    out.base.push(text(dmg[1]));
    for (const li of dmg[2].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) out.base.push(text(li[1]));
  }

  // Affixes and the unique power are the <li> items of the lists after the base stats.
  let body = html.slice(Math.max(0, html.indexOf('<div class="whtt-scroll">')));
  body = body
    .replace(/<div class="whtt-damage">[\s\S]*?<\/ul>\s*<\/div>/, '')
    .replace(/<div class="whtt-damage-details">[\s\S]*?<\/div>/, '')
    .replace(/<div class="whtt-flavor">[\s\S]*$/, '');
  const powers = [];
  for (const li of body.matchAll(/<li([^>]*)>([\s\S]*?)<\/li>/g)) {
    const t = text(li[2]);
    if (!t) continue;
    if (/data-type="(?:mythic-)?unique"/.test(li[1])) powers.push(t);
    else if (!out.affixes.includes(t)) out.affixes.push(t);
  }
  out.power = powers.join(' ');
  out.flavor = divText(html, 'whtt-flavor');
  return out;
}

module.exports = { LANG_PATH, MAX_AGE_MS, tooltipUrl, parseTooltip, text };
