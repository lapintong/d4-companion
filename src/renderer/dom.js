// Small page helpers shared by every script of the main window and of the overlay.
(() => {
  'use strict';

  /** An element with its class, attributes, listeners (on: { click }) and children. Null and false are left out. */
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k in e && k !== 'list') e[k] = v; // an input's `list` can only be set as an attribute
      else e.setAttribute(k, v);
    }
    e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
    return e;
  }

  /** An element with a class and a text. */
  function mk(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /** Writes a text only when it changed: an unchanged element is not drawn again. */
  function put(e, text) { if (e.textContent !== text) e.textContent = text; }

  /** Shows `pop` beside the mouse, or beside the element when it is reached with the keyboard. fill() -> its content; cls: its class, or a function. */
  function tip(pop, e, fill, cls = '') {
    const at = (x, y) => {
      const pad = 12;
      pop.style.left = `${x + 20 + pop.offsetWidth > innerWidth - pad ? Math.max(pad, x - pop.offsetWidth - 20) : x + 20}px`;
      pop.style.top = `${Math.max(pad, Math.min(y + 14, innerHeight - pop.offsetHeight - pad))}px`;
    };
    const open = (x, y) => {
      pop.className = `uq-pop ch-pop ${typeof cls === 'function' ? cls() : cls}`;
      pop.replaceChildren(...fill().filter(Boolean));
      pop.hidden = false;
      at(x, y);
    };
    const shut = () => { pop.hidden = true; };
    e.addEventListener('pointerenter', (ev) => open(ev.clientX, ev.clientY));
    e.addEventListener('pointermove', (ev) => at(ev.clientX, ev.clientY));
    e.addEventListener('focus', () => { if (e.matches(':focus-visible')) { const r = e.getBoundingClientRect(); open(r.right, r.top); } });
    e.addEventListener('pointerleave', shut);
    e.addEventListener('blur', shut);
  }

  window.D4Dom = { el, mk, put, tip };
})();
