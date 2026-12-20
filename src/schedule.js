/*
 * Diablo IV event schedule model (shared by the main process, the renderer and the tests).
 *
 * All timers are calculated locally from repeating rules, anchored on UTC.
 * Rules come from the community-maintained RadMage D4 tracker (Season 16, "Tyrael's Gambit"):
 *   - Helltide (base game zones): starts every hour on the hour (UTC), active 55 min.
 *   - Helltide (Nahantu / Skovos): starts at :30 every other hour (17:30, 19:30, ... UTC), active 55 min.
 *   - World Boss: every 3 h 30 min. Anchor confirmed in game: 2026-10-24 14:30 UTC.
 *   - Legion Event: every 25 min. Anchor confirmed in game: 2026-10-24 19:55 UTC.
 * Blizzard can change any of this in a patch; every event also has a manual offset (minutes)
 * so you can re-align a timer with what you see in game.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4Schedule = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SEC = 1000;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;

  const EVENTS = {
    worldboss: {
      id: 'worldboss',
      name: 'World Boss',
      sub: 'Spawns every 3 h 30 min',
      kind: 'instant',
      anchor: Date.UTC(2026, 9, 24, 14, 30, 0),
      period: 3.5 * HOUR,
      duration: 0,
      confidence: 'Confirmed',
    },
    helltide: {
      id: 'helltide',
      name: 'Helltide',
      sub: 'Base-game zones · every hour',
      kind: 'window',
      anchor: Date.UTC(2026, 0, 1, 0, 0, 0),
      period: HOUR,
      duration: 55 * MIN,
      confidence: 'Confirmed',
    },
    helltide2: {
      id: 'helltide2',
      name: 'Helltide · Expansion',
      sub: 'Nahantu / Skovos · every 2 h at :30',
      kind: 'window',
      anchor: Date.UTC(2026, 0, 1, 1, 30, 0),
      period: 2 * HOUR,
      duration: 55 * MIN,
      confidence: 'Inferred',
    },
    legion: {
      id: 'legion',
      name: 'Legion Event',
      sub: 'Starts every 25 min',
      kind: 'instant',
      anchor: Date.UTC(2026, 9, 24, 19, 55, 0),
      period: 25 * MIN,
      duration: 0,
      confidence: 'Confirmed',
    },
  };

  const ORDER = ['worldboss', 'helltide', 'helltide2', 'legion'];

  /**
   * Where an event stands at time `now` (ms since epoch).
   * Returns:
   *   lastStart / lastEnd : most recent occurrence that started at or before `now`
   *   active              : true while a window event is running
   *   nextStart / nextEnd : first occurrence that starts strictly after `now`
   */
  function status(ev, now, offsetMin) {
    const anchor = ev.anchor + (offsetMin || 0) * MIN;
    const n = Math.floor((now - anchor) / ev.period);
    const lastStart = anchor + n * ev.period;
    const lastEnd = lastStart + ev.duration;
    const nextStart = lastStart + ev.period;
    return {
      lastStart,
      lastEnd,
      active: ev.kind === 'window' && now < lastEnd,
      nextStart,
      nextEnd: nextStart + ev.duration,
    };
  }

  /** The next `count` start times strictly after `now`. */
  function upcoming(ev, now, count, offsetMin) {
    const s = status(ev, now, offsetMin);
    const out = [];
    for (let i = 0; i < count; i++) out.push(s.nextStart + i * ev.period);
    return out;
  }

  /** All start times in (now, now + horizonMs]. */
  function startsWithin(ev, now, horizonMs, offsetMin) {
    const s = status(ev, now, offsetMin);
    const out = [];
    for (let t = s.nextStart; t <= now + horizonMs; t += ev.period) out.push(t);
    return out;
  }

  function formatCountdown(ms) {
    if (ms < 0) ms = 0;
    const total = Math.ceil(ms / SEC);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function formatStopwatch(ms) {
    if (ms < 0) ms = 0;
    const cs = Math.floor(ms / 10) % 100;
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (v) => String(v).padStart(2, '0');
    return (h > 0 ? `${h}:${pad(m)}` : pad(m)) + `:${pad(s)}.${pad(cs)}`;
  }

  return { SEC, MIN, HOUR, EVENTS, ORDER, status, upcoming, startsWithin, formatCountdown, formatStopwatch };
});
