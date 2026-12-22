/* global D4I18n */
// Area selector of the capture overlay. The same page is the small panel beside the area (Capture, Cancel) and, with
// #edit, the frame to adjust over the whole screen.
(() => {
  'use strict';
  const api = window.d4;
  const $ = (s) => document.querySelector(s);
  const frame = $('#ar-frame'), panel = $('#ar-box'), go = $('#ar-go'), count = $('#ar-count'), editBtn = $('#ar-edit'), usualBtn = $('#ar-usual');
  const editing = location.hash === '#edit';
  document.body.classList.add(editing ? 'ar-edit' : 'ar-panel');
  const MIN = 60;
  let lang = 'en';
  let info = null;
  let r = null; // the area, in pixels of this window (when editing)
  let grab = null;
  let timer = null;
  const T = (k, v) => D4I18n.t(lang, k, v);
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const px = (a) => ({ x: a.x * innerWidth, y: a.y * innerHeight, w: a.w * innerWidth, h: a.h * innerHeight });
  const put = (e, x, y, w, h) => Object.assign(e.style, { left: `${x}px`, top: `${y}px`, ...(w !== undefined && { width: `${Math.max(0, w)}px`, height: `${Math.max(0, h)}px` }) });
  const keep = () => api.areaBox({ x: r.x / innerWidth, y: r.y / innerHeight, w: r.w / innerWidth, h: r.h / innerHeight });
  const height = () => { if (!editing) api.areaHeight(panel.offsetHeight); }; // the window takes the panel's size

  function draw() {
    const W = innerWidth, H = innerHeight;
    put(frame, r.x, r.y, r.w, r.h);
    const dim = (n) => $(`[data-dim="${n}"]`);
    put(dim('top'), 0, 0, W, r.y);
    put(dim('bottom'), 0, r.y + r.h, W, H - r.y - r.h);
    put(dim('left'), 0, r.y, r.x, r.h);
    put(dim('right'), r.x + r.w, r.y, W - r.x - r.w, r.h);
    for (const [c, on] of [['at-n', r.y < 12], ['at-s', H - r.y - r.h < 12], ['at-w', r.x < 12], ['at-e', W - r.x - r.w < 12]]) frame.classList.toggle(c, on);
    // the buttons stay out of the area when there is room beside it
    const w = panel.offsetWidth, h = panel.offsetHeight, gap = 18;
    const x = r.x >= w + 2 * gap ? r.x - w - gap : W - r.x - r.w >= w + 2 * gap ? r.x + r.w + gap : r.x + gap;
    put(panel, x, clamp(r.y + 60, gap, H - h - gap));
  }

  document.querySelectorAll('[data-grab]').forEach((e) => {
    e.addEventListener('pointerdown', (ev) => {
      if (ev.button) return;
      e.setPointerCapture(ev.pointerId);
      grab = { how: e.dataset.grab, x: ev.clientX, y: ev.clientY, r: { ...r } };
    });
    e.addEventListener('pointermove', (ev) => {
      if (!grab) return;
      const dx = ev.clientX - grab.x, dy = ev.clientY - grab.y, o = grab.r, W = innerWidth, H = innerHeight;
      if (grab.how === 'move') { r.x = clamp(o.x + dx, 0, W - o.w); r.y = clamp(o.y + dy, 0, H - o.h); } else {
        const has = (c) => grab.how.includes(c);
        const x0 = has('w') ? clamp(o.x + dx, 0, o.x + o.w - MIN) : o.x, x1 = has('e') ? clamp(o.x + o.w + dx, o.x + MIN, W) : o.x + o.w;
        const y0 = has('n') ? clamp(o.y + dy, 0, o.y + o.h - MIN) : o.y, y1 = has('s') ? clamp(o.y + o.h + dy, o.y + MIN, H) : o.y + o.h;
        r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      draw();
    });
    const end = () => { if (grab) { grab = null; keep(); } };
    e.addEventListener('pointerup', end);
    e.addEventListener('pointercancel', end);
  });

  // An item's details only show while the mouse is on it: leave the time to go back to it.
  function start() {
    if (timer) return;
    if (!info.hover) { api.areaCapture(); return; }
    let s = info.seconds;
    count.textContent = s;
    count.hidden = false;
    for (const b of [go, editBtn, usualBtn]) b.disabled = true;
    $('#ar-how').textContent = T('ar.hold', { name: info.label });
    timer = setInterval(() => { s -= 1; if (s > 0) count.textContent = s; else { clearInterval(timer); api.areaCapture(); } }, 1000);
    height();
  }

  function words() {
    document.documentElement.lang = lang;
    $('#ar-title').textContent = info.label;
    $('#ar-how').textContent = editing ? T('ar.editHow') : timer ? T('ar.hold', { name: info.label }) : info.rest ? T('ar.rest') : T(info.hover ? 'ar.hover' : info.kind === 'skills' ? 'ar.tree' : info.kind === 'talisman' ? 'ar.talisman' : info.kind === 'board' ? 'ar.board' : 'ar.page');
    $('#ar-key').textContent = info.key && !editing ? T(info.hover ? 'ar.keyHover' : 'ar.key', { key: info.key }) : '';
    $('#ar-move').textContent = `✥ ${T('ar.move')}`;
    go.textContent = T('ar.go');
    $('#ar-cancel').textContent = T('ch.cancel');
    editBtn.textContent = T(editing ? 'ar.done' : 'ar.edit');
    editBtn.classList.toggle('primary', editing);
    usualBtn.textContent = T('ar.usual');
    height();
  }

  go.addEventListener('click', start);
  $('#ar-cancel').addEventListener('click', () => { clearInterval(timer); api.areaCancel(); });
  editBtn.addEventListener('click', () => (editing ? api.areaDone() : api.areaEdit()));
  usualBtn.addEventListener('click', () => { if (editing) { r = px(info.usual); draw(); } api.areaBox(info.usual); });
  api.onSettings((s) => { lang = s.language; if (info) { words(); if (editing) draw(); } });
  if (editing) addEventListener('resize', () => { if (info) { r = px(info.area); draw(); } });
  addEventListener('pointerup', () => setTimeout(api.overlayRelease, 0)); // after the click: the game gets the keyboard back
  (async () => {
    lang = (await api.getSettings()).language;
    info = await api.areaInfo();
    if (!info) return;
    r = px(info.area);
    words();
    if (editing) draw();
  })();
})();
