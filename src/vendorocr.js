/*
 * Reads a vendor's shop screen from the text that OCR found on a Diablo IV screenshot.
 *
 * parseScreen(lines, width, height) takes OCR lines ({ text, bbox: {x0,y0,x1,y1}, confidence })
 * and returns { name, role, location, resetMs, resetText } with null for anything not found.
 * The user always reviews (and can correct) the result before a timer is created.
 *
 * Layout it relies on (any resolution, English or French client):
 *  - the vendor panel is on the left: its title (the NPC's name) is the tallest text near the top,
 *    often followed by a smaller line with their trade ("Weapon Vendor" / "Marchand d'armes");
 *  - the zone name sits above the minimap, top right;
 *  - the restock countdown is a line with a duration ("1h 42m", "2 h 05 min", "01:42:10"),
 *    usually with a word such as "refresh", "restock", "réapprovisionnement".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4VendorOcr = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SEC = 1000;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  const RESET_WORDS = /(refresh|restock|reset|renew|new stock|new items|available in|rotat|r[ée]approvision|renouvel|actualis|r[ée]initialis|rafra[iî]ch|nouveau stock|nouveaux objets|disponible dans)/i;

  const UNITS = [
    [/(\d{1,3})\s*(?:days?|jours?|d|j)(?![\p{L}])/giu, DAY],
    [/(\d{1,3})\s*(?:hours?|heures?|hrs?|h)(?![\p{L}])/giu, HOUR],
    [/(\d{1,3})\s*(?:minutes?|mins?|mn|m)(?![\p{L}])/giu, MIN],
    [/(\d{1,3})\s*(?:seconds?|secondes?|secs?|s)(?![\p{L}])/giu, SEC],
  ];

  // OCR often reads O as 0 and l as 1 inside numbers; fix only digit-looking groups.
  function normDigits(s) {
    return s.replace(/(?<=\d)[oO]|[oO](?=\d)/g, '0').replace(/(?<=\d)[lI|]|[lI|](?=\d)/g, '1');
  }

  // "1h 42m" / "2 h 05 min" / "3 days" / "01:42:10" / "42:10" -> milliseconds (null if none)
  function parseDuration(text) {
    if (!text) return null;
    const s = normDigits(String(text));
    const clock = s.match(/(?<![\d:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?![\d:])/);
    let ms = 0;
    let found = false;
    for (const [re, unit] of UNITS) {
      re.lastIndex = 0;
      for (const m of s.matchAll(re)) { ms += Number(m[1]) * unit; found = true; }
    }
    if (found) return ms > 0 ? ms : null;
    if (clock) {
      // h:mm:ss, or h:mm (vendor restocks are hours away, not seconds)
      ms = clock[3] !== undefined
        ? Number(clock[1]) * HOUR + Number(clock[2]) * MIN + Number(clock[3]) * SEC
        : Number(clock[1]) * HOUR + Number(clock[2]) * MIN;
      return ms > 0 ? ms : null;
    }
    return null;
  }

  function clean(text) {
    return String(text || '')
      .replace(/[\u2018\u2019\u201B`´]/g, '\'')
      .replace(/\s+/g, ' ')
      .replace(/^[^\p{L}\d]+|[^\p{L}\d)'.]+$/gu, '')
      .trim();
  }

  const letters = (s) => (s.match(/\p{L}/gu) || []).length;
  const alphaRatio = (s) => {
    const t = s.replace(/\s/g, '');
    return t.length ? letters(t) / t.length : 0;
  };
  // a "word-like" line: mostly letters, at least one word of 3+ letters
  const wordy = (s, min = 0.7) => alphaRatio(s) >= min && /\p{L}{3,}/u.test(s);

  function prep(lines) {
    return (lines || [])
      .map((l) => ({
        text: clean(l.text),
        x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1,
        h: l.bbox.y1 - l.bbox.y0,
        conf: l.confidence == null ? 100 : l.confidence,
      }))
      .filter((l) => l.text && l.h > 0);
  }

  function findReset(ls) {
    let best = null;
    ls.forEach((l, i) => {
      let text = l.text;
      let ms = parseDuration(text);
      const keyword = RESET_WORDS.test(text);
      // the countdown can sit on the line just below the "Refreshes in" label
      if (keyword && ms == null) {
        const below = ls.find((o, j) => j !== i && o.y0 >= l.y1 - 2 && o.y0 - l.y1 < 2.5 * l.h && o.x0 < l.x1 && o.x1 > l.x0 && parseDuration(o.text) != null);
        if (below) { ms = parseDuration(below.text); text = `${text} ${below.text}`; }
      }
      if (ms == null || ms > 30 * DAY) return;
      const score = (keyword ? 100 : 0) + Math.min(l.conf, 100) / 10 - (alphaRatio(text) < 0.2 && !keyword ? 5 : 0);
      if (!best || score > best.score) best = { score, ms, text };
    });
    return best;
  }

  function findLocation(ls, w, h) {
    const cand = ls
      .filter((l) => l.x0 >= 0.68 * w && l.y1 <= 0.35 * h && wordy(l.text) && parseDuration(l.text) == null && l.conf >= 50)
      .sort((a, b) => a.y0 - b.y0);
    return cand.length ? cand[0].text : null;
  }

  function findName(ls, w, h, skip) {
    const cand = ls.filter((l) => l.x1 <= 0.62 * w && l.y0 <= 0.45 * h && wordy(l.text, 0.75)
      && !RESET_WORDS.test(l.text) && l.text !== skip && l.conf >= 55 && l.text.length <= 40);
    if (!cand.length) return { name: null, role: null };
    // tallest text wins; on a tie, the higher one
    cand.sort((a, b) => (b.h - a.h) || (a.y0 - b.y0));
    const top = cand[0];
    // a smaller line just below, starting at about the same x, is the vendor's trade
    const role = cand.find((l) => l !== top && l.y0 >= top.y1 - 2 && l.y0 - top.y1 < 2 * top.h && Math.abs(l.x0 - top.x0) < 3 * top.h && l.h < top.h);
    return { name: top.text, role: role ? role.text : null };
  }

  function parseScreen(lines, width, height) {
    const ls = prep(lines);
    const reset = findReset(ls);
    const location = findLocation(ls, width, height);
    const { name, role } = findName(ls, width, height, location);
    return {
      name,
      role,
      location,
      resetMs: reset ? reset.ms : null,
      resetText: reset ? reset.text : null,
    };
  }

  return { parseScreen, parseDuration, clean, RESET_WORDS };
});
