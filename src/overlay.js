/*
 * Capture overlay (main process): a small window that stays above Diablo IV, and the area selector it opens.
 *
 * Everything here has to cost the game as little as possible. Windows blends a see-through window with every image the
 * game draws, so nothing see-through or as large as the screen stays open while the player plays: the overlay is a
 * solid window, and the selector is a solid panel plus four thin lines around the area. Only "Adjust the area" opens
 * a see-through window over the whole screen, until Done.
 *
 * The windows open without taking the focus, and give it back to the window under them after each click, so the game
 * keeps the keyboard. (They can't be made unfocusable: on Windows, Chromium drops the mouse presses such a window gets
 * while another one is active, and its buttons do nothing.) The lines let the mouse through. Moving and resizing are
 * done here from the mouse position, so that the window's size stays the one asked for.
 */
const os = require('os');
const path = require('path');
const { BaseWindow, BrowserWindow, ipcMain, screen, globalShortcut } = require('electron');

// read at the first capture: it brings the whole game data with it
const targets = () => require('./capturetargets.js');

const BASE = { width: 340, height: 460 }; // size at 100%
const MIN = { width: 250, height: 200 };
const BAR = 42; // title bar, all that is left when folded
const HOVER = ['item', 'charm']; // read from the details shown while the mouse is on them
const COUNTDOWN = 3;
const PANEL = 300; // width of the selector's panel
const LINE = 3; // thickness of the lines around the area
const SOLID = '#0d0c12';
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * ctx: { settings(), saveSettings(), character(id), capture(kind, { rest, which, area, display }), busy(fn),
 *        key, freeKey(), hotkeys(), mainWindow(), pageArgs(), toMain(channel, payload), text(key) }
 */
function create(ctx) {
  let win = null; // the overlay
  let area = null; // the area selector: { display, box, panel, lines, edit, height, key }
  let charId = null;
  let target = null; // what is being captured: { id, kind, slot, which, rest, label }
  let folded = false;
  let taking = false;

  const conf = () => { const s = ctx.settings(); if (!s.overlay || typeof s.overlay !== 'object') s.overlay = {}; const o = s.overlay; o.scale = clamp(Number(o.scale) || 1, 0.7, 1.6); if (!o.solid) { if (o.opacity === 0.95) o.opacity = 1; o.solid = true; } o.opacity = clamp(Number(o.opacity) || 1, 0.3, 1); if (!o.areas || typeof o.areas !== 'object') o.areas = {}; return o; };
  const alive = (w) => !!w && !w.isDestroyed();
  const tell = (w, channel, payload) => { if (alive(w)) w.webContents.send(channel, payload); };
  const state = () => ctx.toMain('overlay:state', { id: charId });

  const COMMON = { show: false, frame: false, thickFrame: false, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'D4 Companion',
    ...(process.platform === 'win32' && { type: 'toolbar' }) }; // not in Alt+Tab either
  function above(w) {
    w.setAlwaysOnTop(true, 'screen-saver'); // above games in borderless windowed mode
    w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    return w;
  }
  function make(page, bounds, clear) {
    const w = above(new BrowserWindow({
      ...COMMON, ...bounds, ...(clear ? { transparent: true, backgroundColor: '#00000000' } : { backgroundColor: SOLID }),
      webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, additionalArguments: ctx.pageArgs() },
    }));
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    w.loadFile(path.join(__dirname, 'renderer', page), clear ? { hash: 'edit' } : {});
    return w;
  }
  // The transparency is the window's own. A window that never had any stays an ordinary one, the lightest kind.
  function fade(w) {
    const o = conf().opacity;
    if (alive(w) && w.getOpacity() !== o) w.setOpacity(o);
  }

  // ---- the overlay window ----
  function place() {
    const o = conf();
    const size = { width: Math.round(clamp(Number(o.width) || BASE.width, MIN.width, 1200) * o.scale), height: Math.round((folded ? BAR : clamp(Number(o.height) || BASE.height, MIN.height, 1600)) * o.scale) };
    const at = Number.isFinite(o.x) && Number.isFinite(o.y) ? { x: o.x, y: o.y } : null;
    // its title bar has to be on one of the screens, which can have changed since last time
    const seen = at && screen.getAllDisplays().some(({ workArea: a }) => at.x + size.width > a.x + 60 && at.x < a.x + a.width - 60 && at.y >= a.y - 10 && at.y < a.y + a.height - 30);
    const home = screen.getPrimaryDisplay().workArea;
    return { ...(seen ? at : { x: home.x + 24, y: home.y + 120 }), ...size };
  }
  const refit = () => { if (alive(win)) win.setBounds(place()); };

  function open(id) {
    if (!ctx.character(id)) return false;
    charId = id;
    if (alive(win)) { closeArea(); tell(win, 'overlay:char', { id }); state(); return true; }
    folded = false;
    win = make('overlay.html', place());
    fade(win);
    const mine = win;
    win.once('ready-to-show', () => { if (alive(mine)) mine.showInactive(); });
    win.on('closed', () => { if (win === mine) { win = null; charId = null; closeArea(); state(); } });
    state();
    return true;
  }
  function close() { if (alive(win)) win.close(); }

  // the window follows the mouse until the button is released
  let grab = null;
  function drag(what) {
    if (!alive(win)) return;
    const m = screen.getCursorScreenPoint();
    if (what === 'move' || what === 'size') { grab = { what, m, b: win.getBounds() }; return; }
    if (!grab) return;
    const dx = m.x - grab.m.x, dy = m.y - grab.m.y;
    const o = conf();
    if (grab.what === 'move') { o.x = grab.b.x + dx; o.y = grab.b.y + dy; } else {
      Object.assign(o, { x: grab.b.x, y: grab.b.y, width: clamp((grab.b.width + dx) / o.scale, MIN.width, 1200), height: clamp((grab.b.height + dy) / o.scale, MIN.height, 1600) });
    }
    refit();
    if (what === 'end') { grab = null; ctx.saveSettings(); }
  }

  // ---- the area selector ----
  function pick(t) {
    const c = charId && ctx.character(charId);
    const known = c && t && targets().find(c, String(t.id));
    if (!known || taking || !alive(win)) return false;
    closeArea();
    target = { ...known, rest: !!t.rest, label: String(t.label || '').slice(0, 80) };
    const display = screen.getDisplayMatching(win.getBounds());
    // the app's own window must not be in the picture
    const main = ctx.mainWindow();
    if (alive(main) && main.isVisible() && !main.isMinimized() && screen.getDisplayMatching(main.getBounds()).id === display.id) main.minimize();
    win.hide();
    area = { display, box: targets().cleanArea(conf().areas[known.kind]) || usual(known.kind, display), lines: [], edit: null, height: 0 };
    const mine = area;
    holdKey();
    area.panel = make('area.html', { x: display.bounds.x, y: display.bounds.y, width: PANEL, height: 260 });
    area.panel.on('closed', () => { if (area === mine) closeArea(); });
    return true;
  }
  const usual = (kind, { bounds: b }) => targets().area(kind, b.width / b.height);

  // the panel and the lines, around the area
  function lay() {
    const { bounds: d } = area.display, { box, height } = area;
    if (!height || area.edit || taking) return;
    const r = { x: Math.round(d.x + box.x * d.width), y: Math.round(d.y + box.y * d.height), w: Math.round(box.w * d.width), h: Math.round(box.h * d.height) };
    // the panel stays out of the area when there is room beside it
    const gap = 18, right = d.x + d.width - r.x - r.w;
    const x = r.x - d.x >= PANEL + 2 * gap ? r.x - PANEL - gap : right >= PANEL + 2 * gap ? r.x + r.w + gap : r.x + gap;
    area.panel.setBounds({ x, y: Math.round(clamp(r.y + 60, d.y + gap, Math.max(d.y + gap, d.y + d.height - height - gap))), width: PANEL, height });
    // just outside the area, or along the edge of the screen
    const x0 = Math.max(d.x, r.x - LINE), y0 = Math.max(d.y, r.y - LINE), x1 = Math.min(d.x + d.width, r.x + r.w + LINE), y1 = Math.min(d.y + d.height, r.y + r.h + LINE);
    const spots = [{ x: x0, y: y0, width: x1 - x0, height: LINE }, { x: x0, y: y1 - LINE, width: x1 - x0, height: LINE }, { x: x0, y: y0, width: LINE, height: y1 - y0 }, { x: x1 - LINE, y: y0, width: LINE, height: y1 - y0 }];
    if (!area.lines.length) area.lines = spots.map(line);
    area.lines.forEach((l, i) => { l.setBounds(spots[i]); cut(l, spots[i]); l.showInactive(); });
    area.panel.showInactive();
  }
  function line(spot) {
    const l = above(new BaseWindow({ ...COMMON, ...spot, focusable: false, backgroundColor: '#e5383b' })); // no page in it
    l.setOpacity(1); // on Windows, a window the mouse goes through is not drawn without this
    l.setIgnoreMouseEvents(true);
    return l;
  }
  // Windows refuses a window lower than about 39 pixels: what is too much is cut off
  function cut(l, { width, height }) { if (process.platform !== 'darwin') l.setShape([{ x: 0, y: 0, width, height }]); }
  const hideArea = () => { for (const w of [area.panel, ...area.lines]) if (alive(w)) w.hide(); };

  // "Adjust the area": the frame to drag, over the whole screen, until Done
  function edit() {
    if (!area || area.edit || taking) return;
    const mine = area;
    const w = make('area.html', mine.display.bounds, true);
    mine.edit = w;
    w.once('ready-to-show', () => { if (area === mine && alive(w)) { hideArea(); w.showInactive(); } });
    w.on('closed', () => { if (area === mine && mine.edit === w) { mine.edit = null; lay(); } });
  }
  function endEdit() {
    const w = area && area.edit;
    if (!w) return;
    area.edit = null;
    if (alive(w)) w.destroy();
  }

  // F9 takes the picture at once, without moving the mouse away from the item
  function holdKey() {
    if (!area) return false;
    ctx.freeKey();
    try {
      if (globalShortcut.isRegistered(ctx.key)) globalShortcut.unregister(ctx.key);
      area.key = globalShortcut.register(ctx.key, take);
    } catch { area.key = false; }
    return area.key;
  }
  function closeArea() {
    const a = area;
    area = null;
    if (!a) return;
    for (const w of [a.panel, a.edit, ...a.lines]) if (alive(w)) w.destroy();
    if (globalShortcut.isRegistered(ctx.key)) globalShortcut.unregister(ctx.key);
    ctx.hotkeys();
    if (alive(win) && !win.isVisible()) win.showInactive();
  }

  async function take() {
    if (!area || taking) return;
    taking = true;
    const t = target, { display, box } = area;
    try {
      conf().areas[t.kind] = box;
      ctx.saveSettings();
      endEdit();
      hideArea();
      await sleep(180); // until it is really off the screen
      const res = await ctx.busy(() => ctx.capture(t.kind, { rest: t.rest, which: t.which, area: box, display, onShot: () => { closeArea(); tell(win, 'overlay:reading', t); yieldTo(true); } }));
      closeArea();
      tell(win, 'overlay:result', { target: t, res });
    } finally { taking = false; yieldTo(false); closeArea(); }
  }
  // while a picture is being read, the game goes first on the processor
  function yieldTo(game) {
    if (process.platform !== 'win32') return;
    try { os.setPriority(game ? os.constants.priority.PRIORITY_BELOW_NORMAL : os.constants.priority.PRIORITY_NORMAL); } catch (e) { console.error('priority', e.message); }
  }

  // Blurring activates the next window down. Among the always-on-top ones that is the Windows taskbar, so the window
  // leaves them for a moment: the next one is then the game.
  function letGo(w) {
    if (process.platform !== 'win32') return;
    w.setAlwaysOnTop(false);
    w.blur();
    w.setAlwaysOnTop(true, 'screen-saver');
  }

  // ---- what the two pages ask for ----
  const from = (w, e) => alive(w) && e.sender === w.webContents;
  ipcMain.handle('overlay:open', (_e, id) => open(id));
  ipcMain.handle('overlay:close', () => { close(); return true; });
  ipcMain.handle('overlay:state', () => ({ id: charId }));
  ipcMain.handle('overlay:info', () => { const o = conf(); return { id: charId, scale: o.scale, opacity: o.opacity, folded, bar: BAR }; });
  ipcMain.handle('overlay:look', (_e, patch) => {
    const o = conf();
    for (const k of ['scale', 'opacity']) if (patch && typeof patch[k] === 'number') o[k] = patch[k];
    conf(); // keeps them in bounds
    if (patch && typeof patch.folded === 'boolean') folded = patch.folded;
    refit();
    fade(win);
    ctx.saveSettings();
    return { scale: o.scale, opacity: o.opacity, folded };
  });
  ipcMain.on('overlay:release', (e) => { const w = [win, area && area.panel, area && area.edit].find((x) => from(x, e)); if (w && w.isFocused()) letGo(w); });
  ipcMain.on('overlay:drag', (e, what) => { if (from(win, e)) drag(what); });
  ipcMain.handle('overlay:pick', (e, t) => from(win, e) && pick(t));
  const inArea = (e) => !!area && (from(area.panel, e) || from(area.edit, e));
  ipcMain.handle('area:info', (e) => inArea(e) && { label: target.label, kind: target.kind, rest: target.rest, hover: HOVER.includes(target.kind), seconds: COUNTDOWN, key: area.key ? ctx.key : null, area: area.box, usual: usual(target.kind, area.display) });
  ipcMain.on('area:height', (e, h) => { if (area && from(area.panel, e) && Number.isFinite(h)) { area.height = clamp(Math.ceil(h), 80, 700); lay(); } });
  ipcMain.on('area:box', (e, r) => { const box = targets().cleanArea(r); if (inArea(e) && box && !taking) { area.box = box; lay(); } });
  ipcMain.on('area:edit', (e) => { if (inArea(e)) edit(); });
  ipcMain.on('area:done', (e) => { if (inArea(e) && !taking) { endEdit(); lay(); } });
  ipcMain.on('area:capture', (e) => { if (inArea(e)) take(); });
  ipcMain.on('area:cancel', (e) => { if (inArea(e)) { closeArea(); tell(win, 'overlay:cancelled'); } });

  return {
    close,
    /** Something changed in a character: `gone` when it was deleted. */
    changed(id, gone, sender) {
      if (gone && id === charId) { close(); return; }
      if (alive(win) && win.webContents !== sender) tell(win, 'chars:changed', { id });
    },
    settings: (s) => { tell(win, 'settings:changed', s); if (area) { tell(area.panel, 'settings:changed', s); tell(area.edit, 'settings:changed', s); } },
    selecting: () => !!area,
    /** Open and not folded: the player is capturing, not playing. */
    inUse: () => alive(win) && !folded,
    holdKey,
  };
}

module.exports = { create };
