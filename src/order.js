/*
 * The player's own order for the event boxes and the characters.
 * Shared by the main process (list of characters) and the renderer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4Order = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX = 500;

  // A saved order: a list of ids, each once. Empty = the usual order.
  function sanitize(list) {
    if (!Array.isArray(list)) return [];
    return [...new Set(list.filter((id) => typeof id === 'string' && /^[\w-]{1,40}$/.test(id)))].slice(0, MAX);
  }

  /** `ids` in the saved order. Ids it doesn't know (a new timer, a new character) keep their usual order, after the others or before them. */
  function apply(ids, saved, newFirst) {
    const known = saved.filter((id) => ids.includes(id));
    const fresh = ids.filter((id) => !saved.includes(id));
    return newFirst ? [...fresh, ...known] : [...known, ...fresh];
  }

  /** A copy of `ids` with `id` moved to position `to`. */
  function move(ids, id, to) {
    const out = ids.filter((x) => x !== id);
    out.splice(Math.max(0, Math.min(out.length, to)), 0, id);
    return out;
  }

  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  return { sanitize, apply, move, same };
});
