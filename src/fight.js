/*
 * What a filmed fight adds up to. Gets what src/fightread.js saw on each image, with its time in seconds.
 *
 *  - The same number stays about a second on the screen: its readings are put together, and the most frequent one wins.
 *  - The life of the boss isn't written anywhere. A big hit gives it: 10.0T that takes 11% of the bar means about 90T.
 *  - With the life and the bar, the total also counts the hits whose number was hidden behind others.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4Fight = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  const TOGETHER = 0.7; // seconds without seeing a number, after which it is another one
  const STEP = 0.02; // share of the bar a hit must take to tell the boss's life
  const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);

  const alike = (a, b) => {
    if (a === b) return 1;
    if (a.endsWith(b) || b.endsWith(a)) return 0.8; // 3,127M with its start hidden: 127M
    if (a.length !== b.length) return 0;
    let n = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
    return n === 1 ? 0.6 : 0;
  };

  /** frames: [{ t, numbers: [{ text, v, x, y, h, like }] }], x, y, h in heights of the screen -> [{ t, v, text, seen }] */
  function hits(frames) {
    const open = [], done = [];
    for (const f of frames) {
      for (let i = open.length - 1; i >= 0; i--) if (f.t - open[i].last > TOGETHER) done.push(...open.splice(i, 1));
      const taken = new Set();
      for (const n of [...f.numbers].sort((a, b) => b.like - a.like)) {
        let best = null, score = 0;
        for (const o of open) {
          if (taken.has(o)) continue;
          const far = Math.hypot(n.x - o.x, n.y - o.y), reach = 0.035 + 0.12 * (f.t - o.last);
          if (far > reach) continue;
          const s = Math.max(...Object.keys(o.votes).map((t) => alike(t, n.text))) - (0.3 * far) / reach;
          if (s > 0.3 && s > score) { best = o; score = s; }
        }
        if (!best) { best = { t: f.t, votes: {}, seen: 0 }; open.push(best); }
        taken.add(best);
        const v = (best.votes[n.text] = best.votes[n.text] || { v: n.v, w: 0, n: 0, top: 0 });
        v.w += n.like - 0.5; v.n++; v.top = Math.max(v.top, n.like);
        Object.assign(best, { x: n.x, y: n.y, last: f.t, seen: best.seen + 1 });
      }
    }
    return [...done, ...open].map((o) => {
      const all = Object.entries(o.votes).sort((a, b) => b[1].w - a[1].w);
      let [text, v] = all[0];
      // the longer reading holds the start that was hidden on the other images
      const longer = all.find(([t, x]) => t.length > text.length && t.endsWith(text) && x.w > v.w * 0.25);
      if (longer) [text, v] = longer;
      return { t: o.t, last: o.last, text, v: v.v, n: v.n, top: v.top };
    }).filter((h) => (h.n >= 2 && h.top > 0.66) || h.n >= 4).sort((a, b) => a.t - b.t);
  }

  /**
   * bars: [{ t, p }], p 0 to 1 or null -> the same without what flashes hide, never going up, and stopped where the boss
   * gets its life back (the dummy does, a moment after the last hit).
   */
  function curve(bars) {
    let list = bars.filter((b) => b.p != null);
    list = list.map((b, i) => ({ t: b.t, p: median(list.slice(Math.max(0, i - 1), i + 2).map((x) => x.p)) }));
    // back up by a fifth of the bar for a whole second: the fight was over
    let low = 1;
    for (let i = 0; i < list.length; i++) {
      const next = list.filter((x, k) => k >= i && x.t < list[i].t + 1);
      if (median(next.map((x) => x.p)) > low + 0.2 && Math.min(...next.map((x) => x.p)) > low + 0.1) { list = list.slice(0, i); break; }
      if (i > 3) low = Math.min(low, median(list.slice(i - 4, i + 1).map((x) => x.p)));
    }
    // life never comes back: a reading lower than a later one is a mistake
    for (let i = list.length - 2; i >= 0; i--) list[i].p = Math.max(list[i].p, list[i + 1].p);
    return list;
  }

  /** Sudden falls of the bar: [{ t, d }] */
  function falls(line) {
    const out = [];
    for (let i = 1; i < line.length; i++) {
      const d = line[i - 1].p - line[i].p;
      if (d < 0.004) continue;
      const last = out[out.length - 1];
      if (last && line[i].t - last.end < 0.05) { last.d += d; last.end = line[i].t; } else out.push({ t: line[i].t, end: line[i].t, d });
    }
    return out;
  }

  /** The boss's life from the hits that made the bar fall: { life, low, high, from: [{ t, v, d }] } or null. */
  function lifeOf(line, list) {
    const floor = line.length ? line[line.length - 1].p : 0;
    const big = falls(line).filter((f) => {
      const at = line.find((x) => x.t >= f.end);
      return f.d >= STEP && at.p > floor + 0.012; // the last hit may have been worth more than what was left
    });
    // a number shows with its hit, or a little later when another one covers it
    const pairs = big.flatMap((f) => list.filter((h) => h.t > f.t - 0.15 && h.t < f.t + 0.5).map((h) => ({ t: f.t, v: h.v, d: f.d, h, life: h.v / f.d })));
    // the wrong pairs give any answer, the right ones all give the same: the one that explains the most of the bar is kept
    // and the boss can't have lost less than the numbers read while its bar was falling
    const end = line.length ? line.find((x) => x.p <= floor + 0.012).t : 0, least = sum(list.filter((h) => h.t < end - 0.1), (h) => h.v) * 0.9;
    let best = null;
    for (const a of pairs) {
      if (a.life * (line[0].p - floor) < least) continue;
      const hit = new Set(), fall = new Set(), same = [];
      for (const b of pairs.filter((x) => Math.abs(Math.log(x.life / a.life)) < 0.12).sort((x, y) => Math.abs(Math.log(x.life / a.life)) - Math.abs(Math.log(y.life / a.life)))) {
        if (hit.has(b.h) || fall.has(b.t)) continue;
        hit.add(b.h); fall.add(b.t); same.push(b);
      }
      const w = sum(same, (b) => b.d);
      // on a tie, the highest: a fall whose own number was not read, but a smaller one was, gives too little
      if (!best || w > best.w + 1e-9 || (w > best.w - 1e-9 && a.life > best.life)) best = { w, same, life: a.life };
    }
    if (!best) return null;
    const life = sum(best.same, (b) => b.v) / sum(best.same, (b) => b.d);
    return { life, low: Math.min(...best.same.map((b) => b.life)), high: Math.max(...best.same.map((b) => b.life)), from: best.same.map(({ t, v, d }) => ({ t, v, d })).sort((a, b) => a.t - b.t) };
  }

  /**
   * frames: [{ t, bar, numbers }]; life: written by the player, instead of the one worked out.
   * -> { secs, found: the life the hits give, bar: null or { from, to, start, end }, life, total, dps, read: { n, sum }, top: [{ t, v, text }] }
   */
  function report(frames, life) {
    const list = hits(frames.filter((f) => f.numbers)), line = curve(frames.map((f) => ({ t: f.t, p: f.bar })));
    const secs = frames.length ? frames[frames.length - 1].t - frames[0].t : 0;
    const out = { secs, bar: null, life: null, total: null, dps: null, read: { n: list.length, sum: sum(list, (h) => h.v) }, top: [...list].sort((a, b) => b.v - a.v).slice(0, 10).map(({ t, v, text }) => ({ t, v, text })) };
    if (line.length < 5 || line[0].p - line[line.length - 1].p < 0.01) return out;
    const p0 = line[0].p, p1 = line[line.length - 1].p;
    const start = line.find((x) => x.p < p0 - 0.002).t, end = line.find((x) => x.p <= p1 + 0.002).t;
    out.bar = { from: p0, to: p1, start, end };
    const own = lifeOf(line, list);
    out.found = own;
    out.life = life || (own && own.life) || null;
    return measure(out);
  }
  /** Fills in what depends on the life: also used when the player corrects it. */
  function measure(r) {
    const gone = r.bar && r.life ? r.life * (r.bar.from - r.bar.to) : null, time = r.bar ? r.bar.end - r.bar.start : 0;
    return { ...r, total: gone, dps: gone && time >= 0.5 ? gone / time : null };
  }

  const UNITS = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']];
  /** 90400000000000 -> '90.4T' */
  function short(v) {
    const u = UNITS.find(([n]) => v >= n * 0.9995);
    if (!u) return String(Math.round(v));
    const x = v / u[0];
    return `${x >= 1000 ? Math.round(x).toLocaleString('en-US') : x >= 100 ? Math.round(x) : x.toFixed(1)}${u[1]}`;
  }
  /** What a player types: '90T', '90.5 t', '90,5T' -> number, or null */
  function amount(text) {
    const m = /^\s*(\d[\d\s,.]*)\s*([kmbt]?)\s*$/i.exec(text || '');
    if (!m) return null;
    let n = m[1].replace(/\s/g, '');
    n = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(n) ? n.replace(/,/g, '') : n.replace(',', '.');
    const v = Number(n) * ({ k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[m[2].toLowerCase()] || 1);
    return Number.isFinite(v) && v > 0 && v < 1e21 ? v : null;
  }

  return { hits, curve, falls, lifeOf, report, measure, short, amount };
});
