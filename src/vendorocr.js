/*
 * Reads a vendor's shop screen from the text that OCR found on a Diablo IV screenshot.
 *
 * parseScreen(lines, width, height) takes OCR lines ({ text, bbox: {x0,y0,x1,y1}, confidence })
 * and returns { name, role, location, resetMs, resetText } with null for anything not found.
 * The user always reviews (and can correct) the result before a timer is created.
 *
 * Real layout (vendor panel on the left of the screen; the player's side on the right is ignored):
 *      VENDOR                      <- small caps label ("MARCHAND" in French)
 *      Merchant of Mystery         <- the vendor's name / trade
 *      ...art...
 *      New Stock Delivery          <- label of the restock countdown
 *      [ 4:11:59 ]                 <- H:MM:SS in a small box, too small for a whole-screen read
 *
 * So reading is done in two passes (see main.js): first the left part of the screen, to find the labels;
 * then a zoomed-in crop of the box under "New Stock Delivery" (valueRegion), read as digits only.
 * The older heuristics (tallest text = name, any duration line) stay as a fallback.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4VendorOcr = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SEC = 1000;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  // label above the restock countdown (EN; FR guesses, since the exact French wording is unconfirmed)
  const STOCK_LABEL = /(new\s*stock|stock\s*deliver|deliver[yi]|livraison|arrivage|nouveau\s*stock|r[ée]approvision)/i;
  // small caps label above the vendor's name
  const VENDOR_LABEL = /^\W*(vendor|vendeur|vendeuse|marchand|marchande)\b/i;
  const LEFT_SHARE = 0.45; // part of the screen (from the left) holding the vendor panel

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
        words: l.words || [],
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

  const STOCK_WORD = /(new|stock|deliver|livraison|arrivage|nouveau|nouvelle|r[ée]approvision)/i;

  // The "New Stock Delivery" line (lowest one if OCR saw it twice). Scenery next to the panel can be
  // read as junk on the same line, so its box is narrowed to the label's own words when known.
  function findStockLabel(ls) {
    const hits = ls.filter((l) => STOCK_LABEL.test(l.text) && letters(l.text) >= 5);
    hits.sort((a, b) => b.y0 - a.y0);
    const l = hits[0];
    if (!l) return null;
    const ws = l.words.filter((w) => STOCK_WORD.test(w.text) && letters(w.text) >= 3);
    const box = ws.length ? {
      ...l,
      text: ws.map((w) => w.text).join(' '),
      x0: Math.min(...ws.map((w) => w.bbox.x0)), x1: Math.max(...ws.map((w) => w.bbox.x1)),
      y0: Math.min(...ws.map((w) => w.bbox.y0)), y1: Math.max(...ws.map((w) => w.bbox.y1)),
      h: Math.max(...ws.map((w) => w.bbox.y1)) - Math.min(...ws.map((w) => w.bbox.y0)),
    } : l;
    // OCR sometimes catches only the start ("New Stock Del"): stretch the box to the full label so
    // its centre (= the panel's centre) is right.
    const n = letters(box.text);
    if (/^\W*new\s*stock/i.test(box.text) && n >= 6 && n < 16) box.x1 = box.x0 + (box.x1 - box.x0) * 16 / n;
    return box;
  }

  // The vendor panel's column, from the label's position: a bit wider than the label, from the top
  // of the screen down to just under the countdown. Reading this column alone keeps scenery out.
  function panelRegion(label, width, height) {
    const lw = label.x1 - label.x0;
    const cx = (label.x0 + label.x1) / 2;
    const half = Math.max(0.75 * lw, 5 * label.h);
    const x = Math.max(0, Math.round(cx - half));
    return { x, y: 0, w: Math.max(4, Math.min(width - x, Math.round(2 * half))), h: Math.max(4, Math.min(height, Math.round(label.y1 + 3 * label.h))) };
  }

  // Where the countdown box sits under the label, in pixels of the same image: centred under the
  // label. Returns a tight guess first and a roomier one to try if the first can't be read
  // (scenery or borders can stretch the label's box).
  function valueRegions(label, width, height) {
    const h = Math.max(8, label.y1 - label.y0);
    const cx = (label.x0 + label.x1) / 2;
    const box = (halfW, top, bottom) => {
      const x = Math.max(0, Math.round(cx - halfW));
      const y = Math.max(0, Math.round(top));
      return {
        x, y,
        w: Math.max(4, Math.min(width - x, Math.round(2 * halfW))),
        h: Math.max(4, Math.min(height - y, Math.round(bottom - top))),
      };
    };
    return [
      box(Math.min((label.x1 - label.x0) / 2 + h, 4 * h), label.y1, label.y1 + 2.4 * h),
      box(3 * h, label.y0 + 0.6 * h, label.y1 + 3.2 * h),
    ];
  }
  const valueRegion = (label, width, height) => valueRegions(label, width, height)[0];

  // The vendor's name: the first readable line under the "VENDOR" label.
  function findVendorName(ls) {
    const label = ls.find((l) => VENDOR_LABEL.test(l.text) && l.text.split(' ').length <= 3);
    if (!label) return null;
    const below = ls
      .filter((l) => l !== label && l.y0 >= label.y1 - 4 && l.y0 - label.y1 < 3 * label.h && wordy(l.text, 0.8) && l.conf >= 60)
      .sort((a, b) => a.y0 - b.y0);
    return below.length ? below[0].text : null;
  }

  // lines: OCR lines of the left part of the screen (width x height px).
  // Returns what was found, plus `valueRegion` for the zoomed second pass when the label was seen.
  function parseScreen(lines, width, height) {
    const ls = prep(lines);
    const label = findStockLabel(ls);
    let reset = null;
    if (label) {
      // a countdown already read on the label's line or just below it
      const near = ls.filter((l) => l.y0 >= label.y0 - 2 && l.y0 - label.y1 < 2.5 * label.h && parseDuration(l.text) != null);
      if (near.length) reset = { ms: parseDuration(near[0].text), text: near[0].text };
    } else {
      // no label seen: only trust a duration on a line that says what it is
      const r = findReset(ls);
      if (r && RESET_WORDS.test(r.text) && r.ms >= MIN) reset = r;
    }
    let name = findVendorName(ls);
    let role = null;
    if (!name) ({ name, role } = findName(ls, width, height, null));
    return {
      name,
      role,
      location: null, // the vendor panel doesn't show the zone; the user can type it
      resetMs: reset ? reset.ms : null,
      resetText: reset ? reset.text : null,
      valueRegion: label ? valueRegion(label, width, height) : null,
      valueRegions: label ? valueRegions(label, width, height) : null,
      panelRegion: label ? panelRegion(label, width, height) : null,
    };
  }

  // Lines of the vendor panel's column alone (second pass, may hold several readings of the same
  // panel): the vendor's name is the clearest line of words just under "VENDOR", or else above
  // "New Stock Delivery".
  function parsePanel(lines) {
    const ls = prep(lines).map((l) => ({ ...l, text: keepWords(l) }));
    const vendor = ls.filter((l) => VENDOR_LABEL.test(l.text) && l.text.split(' ').length <= 3);
    const stock = findStockLabel(ls);
    const underVendor = (l) => vendor.some((v) => l !== v && l.y0 >= v.y1 - 4 && l.y0 - v.y1 < 3 * v.h);
    const cand = ls.filter((l) => (!stock || l.y1 <= stock.y0) && !VENDOR_LABEL.test(l.text) && !STOCK_LABEL.test(l.text)
      && l.conf >= 45 && wordy(l.text, 0.8) && /\p{L}{4,}/u.test(l.text) && l.text.length <= 40);
    const score = (l) => l.conf + 4 * letters(l.text) + (underVendor(l) ? 30 : 0); // whole names beat fragments
    cand.sort((x, y) => score(y) - score(x));
    let best = cand[0];
    // one reading caught only part of the name ("nt of Mystery"): take the fuller one
    const fuller = best && cand.find((l) => l.text.length > best.text.length && l.text.toLowerCase().includes(best.text.toLowerCase()));
    if (fuller) best = fuller;
    return { name: best ? best.text : null };
  }

  // A line's text without the junk "words" that borders and scenery add at its ends (|, ©, single letters).
  function keepWords(l) {
    const ws = l.text.split(' ');
    const ok = (w) => /\p{L}{2,}/u.test(w) || /^(of|de|du|la|le|a|à|d'\p{L}+)$/iu.test(w);
    let a = 0, b = ws.length;
    while (a < b && !ok(ws[a])) a++;
    while (b > a && !ok(ws[b - 1])) b--;
    return clean(ws.slice(a, b).join(' '));
  }

  // Finds the countdown's digits inside a crop: they are the brightest marks (near-white text on a
  // grey box). gray: one byte per pixel, w x h. Returns the padded box around them, or null.
  function brightBox(gray, w, h) {
    let lo = 255, hi = 0;
    for (let i = 0; i < w * h; i++) { if (gray[i] < lo) lo = gray[i]; if (gray[i] > hi) hi = gray[i]; }
    if (hi - lo < 40) return null;
    const t = Math.max(150, lo + 0.72 * (hi - lo));
    const groups = (counts, minCount, maxGap) => {
      const out = [];
      let cur = null, gap = 0;
      counts.forEach((c, i) => {
        if (c >= minCount) {
          if (cur && gap <= maxGap) { cur.end = i; cur.sum += c; } else { cur = { start: i, end: i, sum: c }; out.push(cur); }
          gap = 0;
        } else gap++;
      });
      return out.sort((a, b) => b.sum - a.sum);
    };
    const rows = new Array(h).fill(0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (gray[y * w + x] > t) rows[y]++;
    const band = groups(rows, Math.max(2, Math.round(0.01 * w)), 2)[0];
    if (!band) return null;
    const bh = band.end - band.start + 1;
    const cols = new Array(w).fill(0);
    for (let y = band.start; y <= band.end; y++) for (let x = 0; x < w; x++) if (gray[y * w + x] > t) cols[x]++;
    const run = groups(cols, 1, Math.max(3, Math.round(0.9 * bh)))[0];
    if (!run) return null;
    const pad = Math.round(0.6 * bh);
    const x = Math.max(0, run.start - pad);
    const y = Math.max(0, band.start - pad);
    return { x, y, w: Math.min(w - x, run.end - run.start + 1 + 2 * pad), h: Math.min(h - y, bh + 2 * pad) };
  }

  // Text from the zoomed second pass: keep the first H:MM:SS / MM:SS-looking group.
  function parseCountdown(text) {
    const s = normDigits(String(text || '')).replace(/[;.,]/g, ':').replace(/\s+/g, '');
    const m = s.match(/(\d{1,2}):(\d{2}):(\d{2})/) || s.match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const ms = m[3] !== undefined
      ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) * SEC
      : (+m[1] * 60 + +m[2]) * MIN; // two groups under that label: hours and minutes
    return ms > 0 && ms <= 30 * DAY ? { ms, text: m[0] } : null;
  }

  return { parseScreen, parsePanel, brightBox, parseDuration, parseCountdown, valueRegion, valueRegions, clean, RESET_WORDS, STOCK_LABEL, LEFT_SHARE };
});
