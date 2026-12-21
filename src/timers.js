/*
 * Custom time trackers: vendor restock timers (read from the game screen) and plain custom timers.
 * Shared by the main process (alerts, saving) and the renderer (cards on the Events tab).
 *
 * A timer: { id, kind: 'vendor'|'custom', name, location, durationMs, endsAt, repeatMs, alert, lead }
 *  - endsAt: when the stock resets / the timer runs out (ms since epoch)
 *  - durationMs: length of one run, used for the progress bar and "Restart"
 *  - repeatMs: 0 = runs once; otherwise the timer starts again every repeatMs after it ends
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4Timers = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const MAX = 30 * DAY;
  const MAX_TIMERS = 30;
  // choices offered for "Repeats"
  const REPEATS = [0, HOUR, 2 * HOUR, 4 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 7 * DAY];

  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const num = (v, lo, hi, dflt) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : dflt;
  };

  function newId() {
    return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  }

  function sanitize(t) {
    if (!t || typeof t !== 'object') return null;
    if (!(Number(t.durationMs) >= MIN)) return null; // at least one minute
    const durationMs = Math.round(Math.min(MAX, Number(t.durationMs)));
    const endsAt = Math.round(num(t.endsAt, 0, 8.64e15, 0));
    if (!durationMs || !endsAt) return null;
    return {
      id: /^[\w-]{1,40}$/.test(t.id || '') ? t.id : newId(),
      kind: t.kind === 'vendor' ? 'vendor' : 'custom',
      name: str(t.name, 60) || '?',
      location: str(t.location, 60),
      durationMs,
      endsAt,
      repeatMs: REPEATS.includes(Number(t.repeatMs)) ? Number(t.repeatMs) : 0,
      alert: t.alert !== false,
      lead: Math.round(num(t.lead, 0, 60, 5)),
    };
  }

  function sanitizeAll(list) {
    if (!Array.isArray(list)) return [];
    return list.map(sanitize).filter(Boolean).slice(0, MAX_TIMERS);
  }

  // The end of the current run: for a repeating timer, the next end that is still ahead.
  function currentEnd(t, now) {
    if (!t.repeatMs || t.endsAt > now) return t.endsAt;
    return t.endsAt + Math.ceil((now - t.endsAt) / t.repeatMs) * t.repeatMs;
  }

  // The most recent end that has passed (null if the timer has not ended yet).
  function lastEnd(t, now) {
    if (t.endsAt > now) return null;
    return t.repeatMs ? currentEnd(t, now) - t.repeatMs : t.endsAt;
  }

  function status(t, now) {
    const end = currentEnd(t, now);
    const len = t.repeatMs && end !== t.endsAt ? t.repeatMs : t.durationMs;
    const start = end - len;
    const remaining = end - now;
    return {
      end,
      start,
      remaining: Math.max(0, remaining),
      done: remaining <= 0,
      progress: Math.max(0, Math.min(1, (now - start) / len)),
    };
  }

  function create(fields, now) {
    const durationMs = Number(fields.durationMs);
    return sanitize({ ...fields, id: newId(), durationMs, endsAt: now + durationMs });
  }

  return { create, sanitize, sanitizeAll, currentEnd, lastEnd, status, REPEATS, MAX_TIMERS, MIN, HOUR, DAY };
});
