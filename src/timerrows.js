/*
 * Where every event and custom timer of the Events calendar stands, for its boxes and for the overlay, in the player's own order.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./schedule.js'), require('./timers.js'), require('./order.js'));
  else root.D4TimerRows = factory(root.D4Schedule, root.D4Timers, root.D4Order);
})(typeof self !== 'undefined' ? self : this, function (S, Timers, Order) {
  // the usual order of the boxes: every Helltide after the other events
  const EVENTS = [...S.ORDER.filter((id) => !id.startsWith('helltide')), ...S.ORDER.filter((id) => id.startsWith('helltide'))];

  function eventRow(id, cfg, now) {
    const ev = S.EVENTS[id], st = S.status(ev, now, cfg.offsetMin);
    const at = st.active ? st.lastEnd : st.nextStart, left = at - now;
    const soon = !st.active && left <= (cfg.alert ? cfg.lead : 5) * S.MIN;
    return { st, id, kind: id, left, at, state: st.active ? 'active' : soon ? 'soon' : '', stateKey: st.active ? 'card.active' : soon ? 'card.soon' : null, atKey: st.active ? 'card.ends' : ev.kind === 'window' ? 'card.starts' : 'card.next' };
  }

  function timerRow(t, now) {
    const st = Timers.status(t, now), vendor = t.kind === 'vendor';
    const soon = !st.done && st.remaining <= Math.max(1, t.lead || 5) * S.MIN;
    return { st, id: t.id, kind: vendor ? 'timer' : 'custom', name: t.name, place: t.location, left: st.remaining, at: st.end, state: st.done ? 'done' : soon ? 'soon' : '', stateKey: st.done ? (vendor ? 'tc.restocked' : 'tc.done') : soon ? 'tc.soon' : null, atKey: vendor ? 'tc.restockAt' : 'card.ends' };
  }

  /** Ids in the usual order: the events, then the custom timers. */
  const usual = (timers) => [...EVENTS, ...timers.map((t) => t.id)];

  /** [{ id, kind, name (custom timers only), place, left (ms), at, state: ''|'soon'|'active'|'done', stateKey, atKey, st: the whole status }] */
  function rows(settings, now) {
    const timers = settings.timers || [];
    return Order.apply(usual(timers), settings.eventOrder || [])
      .map((id) => (S.EVENTS[id] ? eventRow(id, settings.events[id], now) : timerRow(timers.find((t) => t.id === id), now)));
  }

  return { rows, usual, eventRow, timerRow };
});
