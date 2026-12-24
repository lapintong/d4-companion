// Changing the order of boxes with the mouse or the arrow keys: event boxes and list of characters.
(() => {
  'use strict';

  function scroller(e) {
    for (let p = e.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    return null;
  }

  /**
   * box: what holds the items. item: selector of an item, handle: selector of what is grabbed in it (the item itself when missing).
   * enabled(): can they be moved now? move(el, to): puts the item at position `to` on the page. done(): the new order is final.
   */
  function D4Reorder(box, { item, handle, enabled = () => true, move, done }) {
    const items = () => [...box.querySelectorAll(item)];
    let drag = null; // { el, grip, from, under, x, y, timer }

    function look() {
      if (!drag) return;
      if (!drag.el.isConnected) { stop(false); return; } // the list was drawn again meanwhile
      const at = document.elementFromPoint(drag.x, drag.y);
      const over = at && at.closest(item);
      if (over === drag.under) return;
      drag.under = over;
      if (!over || over === drag.el || !box.contains(over)) return;
      move(drag.el, items().indexOf(over));
      // boxes of different sizes: what is under the mouse now counts only once the mouse leaves it
      const now = document.elementFromPoint(drag.x, drag.y);
      drag.under = now && now.closest(item);
    }

    function stop(keep) {
      if (!drag) return;
      const { el, grip, from, timer } = drag;
      drag = null;
      clearInterval(timer);
      el.classList.remove('dragging');
      document.body.classList.remove('reordering');
      if (!el.isConnected) return;
      if (!keep) move(el, from);
      grip.focus({ preventScroll: true }); // the arrow keys can go on from here
      if (keep && items().indexOf(el) !== from) done();
    }

    box.addEventListener('pointerdown', (e) => {
      const grip = e.target.closest(handle || item);
      if (drag || e.button || !grip || !box.contains(grip) || !enabled()) return;
      e.preventDefault(); // no text selection
      const el = grip.closest(item);
      grip.focus({ preventScroll: true });
      const sc = scroller(el);
      drag = { el, grip, from: items().indexOf(el), under: el, x: e.clientX, y: e.clientY };
      drag.timer = setInterval(() => { // near the top or the bottom, the page follows
        if (!sc) return;
        const r = sc.getBoundingClientRect();
        const by = drag.y < r.top + 40 ? -12 : drag.y > Math.min(r.bottom, innerHeight) - 40 ? 12 : 0;
        if (by) { sc.scrollTop += by; look(); }
      }, 30);
      el.classList.add('dragging');
      document.body.classList.add('reordering');
    });
    // on the document: the item leaves the page for an instant each time it moves
    document.addEventListener('pointermove', (e) => { if (drag) { drag.x = e.clientX; drag.y = e.clientY; look(); } });
    document.addEventListener('pointerup', () => stop(true));
    document.addEventListener('pointercancel', () => stop(false));
    window.addEventListener('blur', () => stop(true));

    document.addEventListener('keydown', (e) => { if (drag && e.key === 'Escape') { e.preventDefault(); stop(false); } });
    box.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      const grip = e.target.closest(handle || item);
      if (!step || drag || e.target !== grip || !enabled()) return;
      e.preventDefault();
      const el = grip.closest(item), all = items(), to = all.indexOf(el) + step;
      if (to < 0 || to >= all.length) return;
      move(el, to);
      grip.focus();
      done();
    });

    return { dragging: () => !!drag };
  }

  window.D4Reorder = D4Reorder;
})();
