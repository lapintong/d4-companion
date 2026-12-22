/*
 * The current season: when it started and when it ends (shared by the renderer and the tests).
 *
 * Season 16 start: Blizzard's announcement (news.blizzard.com article 24316979), 2026-12-01 18:30 Paris time.
 * End: Blizzard had not announced it on 2026-12-22. ESTIMATED: 11 weeks after the start, as long as seasons 14 and 15.
 * Once Blizzard announces the date, put it in `end` and set `confirmed` to true: the card then counts down to the second.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4Season = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 24 * 60 * 60 * 1000;

  const CURRENT = {
    number: 16,
    name: { en: 'Season of Tyrael\'s Gambit', fr: 'Saison du stratagème de Tyraël' },
    start: Date.UTC(2026, 11, 1, 17, 30, 0),
    end: Date.UTC(2027, 1, 16, 17, 30, 0),
    confirmed: false,
  };

  /** Calendar days from `now` to `end`, in the PC's time zone (an estimated date has no meaningful hour). */
  function daysUntil(end, now) {
    const a = new Date(now);
    const b = new Date(end);
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
  }

  /** Where the season stands at `now`: { over, days, clock ("HH:MM:SS" left after the full days), daysLeft, progress 0..1 } */
  function status(season, now) {
    const left = Math.max(0, Math.ceil((season.end - now) / 1000));
    const pad = (v) => String(v).padStart(2, '0');
    const rest = left % 86400;
    return {
      over: now >= season.end,
      days: Math.floor(left / 86400),
      clock: `${pad(Math.floor(rest / 3600))}:${pad(Math.floor((rest % 3600) / 60))}:${pad(rest % 60)}`,
      daysLeft: Math.max(0, daysUntil(season.end, now)),
      progress: Math.max(0, Math.min(1, (now - season.start) / (season.end - season.start))),
    };
  }

  return { DAY, CURRENT, status };
});
