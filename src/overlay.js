/*
 * Capture overlay (main process): a small window that stays above Diablo IV, and the area selector it opens.
 *
 * Both open without taking the focus, and give it back to the window under them after each click, so the game keeps
 * the keyboard. (They can't be made unfocusable: on Windows, Chromium drops the mouse presses such a window gets
 * while another one is active, and its buttons do nothing.) The selector covers the whole screen but lets the mouse
 * through, except on its frame and buttons: an item's details stay open under it. Moving and resizing are done here
 * from the mouse position, so that the window's size stays the one asked for.
 */
const path = require('path');
const { BrowserWindow, ipcMain, screen, globalShortcut } = require('electron');
const Targets = require('./capturetargets.js');

const BASE = { width: 340, height: 460 }; // size at 100%
const MIN = { width: 250, height: 200 };
const BAR = 42; // title bar, all that is left when folded
const HOVER = ['item', 'charm']; // read from the details shown while the mouse is on them
const COUNTDOWN = 3;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * ctx: { settings(), saveSettings(), character(id), capture(kind, { rest, which, area, display }), busy(fn),
 *        key, freeKey(), hotkeys(), mainWindow(), toMain(channel, payload), text(key) }
 */
function create(ctx) {
  let win = null; // the overlay
  let area = null; // the area selector
  let charId = null;
  let target = null; // what is being captured: { id, kind, slot, which, rest, label }
  let folded = false;
  let watch = null; // follows the mouse while the selector is open
  let taking = false;

  const conf = () => { const s = ctx.settings(); if (!s.overlay || typeof s.overlay !== 'object') s.overlay = {}; const o = s.overlay; o.scale = clamp(Number(o.scale) || 1, 0.7, 1.6); o.opacity = clamp(Number(o.opacity) || 0.95, 0.3, 1); if (!o.areas || typeof o.areas !== 'object') o.areas = {}; return o; };
  const alive = (w) => !!w && !w.isDestroyed();
  const tell = (w, channel, payload) => { if (alive(w)) w.webContents.send(channel, payload); };
  const state = () => ctx.toMain('overlay:state', { id: charId });

  function make(page, bounds) {
    const w = new BrowserWindow({
      ...bounds, show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
      skipTaskbar: true, ...(process.platform === 'win32' && { type: 'toolbar' }), // not in Alt+Tab either
       alwaysOnTop: true, title: 'D4 Companion',
      webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    });
    w.setAlwaysOnTop(true, 'screen-saver'); // above games in borderless windowed mode
    w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    w.loadFile(path.join(__dirname, 'renderer', page));
    return w;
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
    const known = c && t && Targets.find(c, String(t.id));
    if (!known || taking || !alive(win)) return false;
    closeArea();
    target = { ...known, rest: !!t.rest, label: String(t.label || '').slice(0, 80) };
    const display = screen.getDisplayMatching(win.getBounds());
    // the app's own window must not be in the picture
    const main = ctx.mainWindow();
    if (alive(main) && main.isVisible() && !main.isMinimized() && screen.getDisplayMatching(main.getBounds()).id === display.id) main.minimize();
    win.hide();
    area = make('area.html', display.bounds);
    const mine = area;
    mine.display = display;
    area.once('ready-to-show', () => {
      if (!alive(mine)) return;
      mine.showInactive();
      follow(mine);
    });
    area.on('closed', () => { if (area === mine) closeArea(); });
    holdKey();
    return true;
  }
  // F9 takes the picture at once, without moving the mouse away from the item
  function holdKey() {
    if (!alive(area)) return false;
    ctx.freeKey();
    try {
      if (globalShortcut.isRegistered(ctx.key)) globalShortcut.unregister(ctx.key);
      area.key = globalShortcut.register(ctx.key, () => tell(area, 'area:key'));
    } catch { area.key = false; }
    return area.key;
  }
  // lets the mouse through to the game, except over the frame and the buttons
  function follow(w) {
    let through = null;
    clearInterval(watch);
    watch = setInterval(() => {
      if (!alive(w)) { clearInterval(watch); return; }
      const m = screen.getCursorScreenPoint(), b = w.getBounds();
      const x = m.x - b.x, y = m.y - b.y;
      const over = !!w.dragging || (w.zones || []).some((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);
      if (through === !over) return;
      through = !over;
      w.setIgnoreMouseEvents(through); // no forwarding: the mouse is followed here
    }, 30);
  }
  function closeArea() {
    clearInterval(watch);
    const w = area;
    area = null;
    if (!w) return;
    if (alive(w)) w.destroy();
    if (globalShortcut.isRegistered(ctx.key)) globalShortcut.unregister(ctx.key);
    ctx.hotkeys();
    if (alive(win) && !win.isVisible()) win.showInactive();
  }

  async function take(r) {
    const box = Targets.cleanArea(r);
    if (!alive(area) || !box || taking) return;
    taking = true;
    const t = target, { display } = area;
    try {
      conf().areas[t.kind] = box;
      ctx.saveSettings();
      area.hide();
      await sleep(180); // until it is really off the screen
      const res = await ctx.busy(() => ctx.capture(t.kind, { rest: t.rest, which: t.which, area: box, display, onShot: () => { closeArea(); tell(win, 'overlay:reading', t); } }));
      closeArea();
      tell(win, 'overlay:result', { target: t, res });
    } finally { taking = false; closeArea(); }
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
    ctx.saveSettings();
    return { scale: o.scale, opacity: o.opacity, folded };
  });
  ipcMain.on('overlay:release', (e) => { const w = [win, area].find((x) => from(x, e)); if (w && w.isFocused()) letGo(w); });
  ipcMain.on('overlay:drag', (e, what) => { if (from(win, e)) drag(what); });
  ipcMain.handle('overlay:pick', (e, t) => from(win, e) && pick(t));
  ipcMain.handle('area:info', (e) => {
    if (!from(area, e)) return null;
    const b = area.display.bounds, aspect = b.width / b.height;
    const usual = Targets.area(target.kind, aspect);
    return { label: target.label, kind: target.kind, rest: target.rest, hover: HOVER.includes(target.kind), seconds: COUNTDOWN, key: area.key ? ctx.key : null, area: Targets.cleanArea(conf().areas[target.kind]) || usual, usual };
  });
  ipcMain.on('area:zones', (e, zones, dragging) => {
    if (!from(area, e)) return;
    area.dragging = !!dragging;
    area.zones = (Array.isArray(zones) ? zones : []).slice(0, 12).filter((z) => z && [z.x, z.y, z.w, z.h].every(Number.isFinite));
  });
  ipcMain.on('area:capture', (e, r) => { if (from(area, e)) take(r); });
  ipcMain.on('area:cancel', (e) => { if (from(area, e)) { closeArea(); tell(win, 'overlay:cancelled'); } });

  return {
    close,
    /** Something changed in a character: `gone` when it was deleted. */
    changed(id, gone, sender) {
      if (gone && id === charId) { close(); return; }
      if (alive(win) && win.webContents !== sender) tell(win, 'chars:changed', { id });
    },
    settings: (s) => { tell(win, 'settings:changed', s); tell(area, 'settings:changed', s); },
    selecting: () => alive(area),
    holdKey,
  };
}

module.exports = { create };
