const path = require('path');
const fs = require('fs');
const {
  app, BrowserWindow, ipcMain, Notification, globalShortcut, Tray, Menu,
  nativeImage, desktopCapturer, screen, nativeTheme, net, shell, clipboard, session,
} = require('electron');
const { spawn } = require('child_process');
const S = require('./src/schedule.js');
const U = require('./src/updater.js');
const UnlockCount = require('./src/unlockcount.js');
const I18n = require('./src/i18n.js');
const TT = require('./src/tooltips.js');
const Timers = require('./src/timers.js');
const Order = require('./src/order.js');
const OCR = require('./src/ocr.js');
const CharStore = require('./src/charstore.js');
const Overlay = require('./src/overlay.js');
const RefSources = require('./src/refsources.js');
const HotNews = require('./src/hotnews.js');
const RefData = require('./src/refdata.js');
const { D4B_READ } = require('./src/refparse.js');
// What reads the game's pictures holds the game's data, several MB: loaded at the first capture (require keeps it after that)
const later = (file) => () => require(file);
const VendorRead = later('./src/vendorread.js'), GearCapture = later('./src/gearcapture.js'), TreeCapture = later('./src/treecapture.js');
const SheetCapture = later('./src/sheetcapture.js'), CharExport = later('./src/charexport.js'), RefBuild = later('./src/refbuild.js');
const REF_MODULES = { TL: require('./src/tierlist.js'), L: require('./src/lootfilter-data.js'), PN: require('./src/patchnotes.js'), U: require('./src/uniques.js') };
let UNIQUE_IDS = new Set(REF_MODULES.U.ITEMS.map((it) => it.id));

const tr = (key, vars) => I18n.t(settings.language, key, vars);
const evName = (id) => tr(`ev.${id}.name`);

app.setAppUserModelId('com.d4companion.app'); // needed for Windows toast notifications

// ---------------------------------------------------------------------------------------
// Settings (JSON file in the user data folder)
// ---------------------------------------------------------------------------------------
const DEFAULTS = {
  language: 'en', // 'en' | 'fr'; on first run it follows the Windows display language
  theme: 'dark', // 'dark' | 'light'
  alwaysOnTop: false,
  closeToTray: true,
  sound: true,
  volume: 0.6,
  hour12: false,
  easterEggCount: 'no', // 'no' | 'pending' | 'done', see src/unlockcount.js
  updates: { checkOnStart: true }, // look for a newer release a few seconds after launch
  events: {
    worldboss: { alert: true, lead: 5, atStart: true, offsetMin: 0 },
    helltide: { alert: false, lead: 5, atStart: false, offsetMin: 0 },
    helltide2: { alert: false, lead: 5, atStart: false, offsetMin: 0 },
    legion: { alert: false, lead: 5, atStart: false, offsetMin: 0 },
  },
  timers: [], // custom time trackers (vendor restocks, custom countdowns); see src/timers.js
  eventOrder: [], // the player's order for the event boxes and timers (ids); empty = the usual one; see src/order.js
  newsOrder: [], // same for the boxes of Hot News
  newsChannels: [], // the player's own YouTube channels: [{ id, name, lang }]; see src/hotnews.js
  charOrder: [], // same for the characters; empty = last changed first
  pit: {
    hotkeysEnabled: true,
    hotkeys: { startPause: 'F6', stop: 'F7', reset: 'F8' },
    autoDetect: false,
    threshold: 0.8, // correlation needed to count as "the pit HUD is on screen"
    region: null, // {x,y,w,h} normalised 0..1 on the primary display
    signature: null, // 32x32 grayscale of the reference crop
    preview: null, // data URL of the reference crop (for the UI)
    runs: [], // [{ms, at, tier}]
  },
  overlay: { scale: 1, opacity: 1, areas: {} }, // capture overlay: also x, y, width, height once moved; see src/overlay.js
};

let settingsFile;
let settings = clone(DEFAULTS);
let saveTimer = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function clone(o) { return JSON.parse(JSON.stringify(o)); }
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function merge(target, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (isObj(v) && isObj(target[k])) merge(target[k], v);
    else target[k] = v;
  }
  return target;
}

// The app was called "D4 Event Tracker" before 1.1.0: carry its settings over once.
function migrateOldSettings() {
  if (fs.existsSync(settingsFile)) return;
  const appData = app.getPath('appData');
  for (const dir of ['D4 Event Tracker', 'd4-event-tracker']) {
    const old = path.join(appData, dir, 'settings.json');
    try {
      if (!fs.existsSync(old)) continue;
      fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
      fs.copyFileSync(old, settingsFile);
      return;
    } catch (e) { console.error('settings migration failed', e); }
  }
}

function loadSettings() {
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  migrateOldSettings();
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    settings = merge(clone(DEFAULTS), raw);
    if (!raw.language) settings.language = I18n.fromLocale(app.getLocale());
  } catch {
    settings = clone(DEFAULTS);
    settings.language = I18n.fromLocale(app.getLocale());
  }
}

function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2)); } catch (e) { console.error('save failed', e); }
  }, 300);
}

// ---------------------------------------------------------------------------------------
// Window + tray
// ---------------------------------------------------------------------------------------
let win = null;
let overlay = null; // capture overlay, above the game
let tray = null;
let quitting = false;
const iconPath = path.join(__dirname, 'build', 'icon.png');

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

// What Windows draws around the page: background before the first paint, window buttons. Same colours as src/renderer/styles.css
const FRAME = { dark: { bg: '#0a0a0f', bar: '#0a0a0f', symbols: '#cfcad8' }, light: { bg: '#f1eff6', bar: '#f1eff6', symbols: '#3a3448' } };
const titleBar = () => ({ color: FRAME[settings.theme].bar, symbolColor: FRAME[settings.theme].symbols, height: 40 });
// known to every page before its first paint: the theme, so that light mode never flashes dark, and the PC's language for dates
const pageArgs = () => [`--d4-theme=${settings.theme}`, `--d4-locale=${I18n.setSystem(app.getPreferredSystemLanguages()[0]) || ''}`];
let shownTheme = null;
function applyTheme() {
  if (settings.theme === shownTheme) return;
  shownTheme = settings.theme;
  nativeTheme.themeSource = settings.theme;
  if (!win || win.isDestroyed()) return;
  win.setBackgroundColor(FRAME[settings.theme].bg);
  try { win.setTitleBarOverlay(titleBar()); } catch (e) { console.error('title bar colours', e.message); } // not on every system
}

function createWindow() {
  settings.theme = normTheme(settings.theme);
  applyTheme();
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 660,
    backgroundColor: FRAME[settings.theme].bg,
    title: 'D4 Companion',
    icon: iconPath,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: titleBar(),
    alwaysOnTop: settings.alwaysOnTop,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: pageArgs(),
      backgroundThrottling: false, // keep timers + sounds accurate while hidden in the tray
    },
  });
  win.setMenuBarVisibility(false);
  // links (e.g. the official patch notes) open in the default browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); }
  });
  win.loadFile(path.join(__dirname, 'src', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  // out of sight, the page stops drawing (it can't tell by itself: its timers are kept running)
  for (const ev of ['show', 'hide', 'minimize', 'restore', 'maximize', 'enter-full-screen', 'focus']) win.on(ev, () => send('win:seen', win.isVisible() && !win.isMinimized()));
  win.on('close', (e) => {
    if (!quitting && settings.closeToTray && tray) { e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { if (overlay) overlay.close(); if (refWin && !refWin.isDestroyed()) refWin.destroy(); });
}

function createTray() {
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
    tray = new Tray(img);
  } catch { return; }
  tray.setToolTip('D4 Companion');
  const rebuild = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: tr('tray.show'), click: showWindow },
    {
      label: tr('tray.top'), type: 'checkbox', checked: settings.alwaysOnTop,
      click: (item) => applyPatch({ alwaysOnTop: item.checked }),
    },
    { type: 'separator' },
    { label: tr('tray.quit'), click: () => { quitting = true; app.quit(); } },
  ]));
  rebuild();
  tray.on('click', showWindow);
  tray.rebuild = rebuild;
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// ---------------------------------------------------------------------------------------
// Settings patches + side effects
// ---------------------------------------------------------------------------------------
const lastSeen = {};
function changed(what, ...values) {
  const now = JSON.stringify(values);
  if (lastSeen[what] === now) return false;
  lastSeen[what] = now;
  return true;
}
let hotkeyErrors = {}; // of the last time they were set
function applyPit() {
  if (changed('hotkeys', settings.pit.hotkeysEnabled, settings.pit.hotkeys)) hotkeyErrors = applyHotkeys();
  if (changed('detection', settings.pit.autoDetect, settings.pit.region, settings.pit.signature)) restartDetection();
}

function applyPatch(patch) {
  merge(settings, patch);
  clampSettings();
  countUnlock();
  applyTheme();
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(!!settings.alwaysOnTop);
  // the menu, the hotkeys and the detection only start again when what they depend on changed
  if (tray && tray.rebuild && changed('tray', settings.language, settings.alwaysOnTop)) tray.rebuild();
  applyPit();
  saveSoon();
  send('settings:changed', settings);
  if (overlay) overlay.settings(settings);
  return { settings, hotkeyErrors };
}

const normTheme = (t) => (t === 'light' ? 'light' : 'dark');
function clampSettings() {
  settings.theme = normTheme(settings.theme);
  settings.language = I18n.norm(settings.language);
  if (!UnlockCount.STATES.includes(settings.easterEggCount)) settings.easterEggCount = 'no';
  settings.volume = Math.min(1, Math.max(0, Number(settings.volume) || 0));
  settings.pit.threshold = Math.min(0.98, Math.max(0.4, Number(settings.pit.threshold) || 0.8));
  if (!Array.isArray(settings.pit.runs)) settings.pit.runs = [];
  settings.pit.runs = settings.pit.runs.slice(0, 50);
  settings.timers = Timers.sanitizeAll(settings.timers);
  settings.eventOrder = Order.sanitize(settings.eventOrder);
  settings.charOrder = Order.sanitize(settings.charOrder);
  settings.newsOrder = Order.sanitize(settings.newsOrder);
  settings.newsChannels = HotNews.sanitizeOwn(settings.newsChannels);
  for (const id of S.ORDER) {
    const e = settings.events[id];
    e.lead = Math.min(60, Math.max(1, Math.round(Number(e.lead) || 5)));
    e.offsetMin = Math.min(120, Math.max(-120, Number(e.offsetMin) || 0));
  }
}

// ---------------------------------------------------------------------------------------
// Global hotkeys for the Pit chronometer
// ---------------------------------------------------------------------------------------
function applyHotkeys() {
  const errors = {};
  if (overlay && overlay.selecting()) return errors; // the area selector holds F9; the keys are set again when it closes
  globalShortcut.unregisterAll();
  if (!settings.pit.hotkeysEnabled) return errors;
  const used = new Set();
  for (const [cmd, acc] of Object.entries(settings.pit.hotkeys)) {
    if (!acc) continue;
    if (used.has(acc)) { errors[cmd] = 'duplicate'; continue; }
    used.add(acc);
    try {
      const ok = globalShortcut.register(acc, () => send('chrono:cmd', { cmd }));
      if (!ok) errors[cmd] = 'inUse';
    } catch { errors[cmd] = 'invalid'; }
  }
  return errors;
}

// ---------------------------------------------------------------------------------------
// Event alerts (run in the main process so they still fire when the window is in the tray)
// ---------------------------------------------------------------------------------------
const fired = new Set();

function alertLoop() {
  const now = Date.now();
  for (const id of S.ORDER) {
    const cfg = settings.events[id];
    if (!cfg || !cfg.alert) continue;
    const ev = S.EVENTS[id];
    const st = S.status(ev, now, cfg.offsetMin);

    // "X minutes before" warning
    const leadMs = cfg.lead * S.MIN;
    const leadKey = `${id}:${st.nextStart}:lead`;
    if (now >= st.nextStart - leadMs && !fired.has(leadKey)) {
      fired.add(leadKey);
      const mins = Math.max(1, Math.ceil((st.nextStart - now) / S.MIN));
      notify({
        id, kind: 'lead',
        title: tr('notify.leadTitle', { name: evName(id), mins }),
        body: tr('notify.leadBody', { name: evName(id), time: fmtClock(st.nextStart) }),
      });
    }

    // optional "it just started" alert
    if (cfg.atStart) {
      const startKey = `${id}:${st.lastStart}:start`;
      if (now - st.lastStart < 20 * S.SEC && !fired.has(startKey)) {
        fired.add(startKey);
        notify({ id, kind: 'start', title: tr('notify.startTitle', { name: evName(id) }), body: tr('notify.startBody') });
      }
    }
  }
  timerAlerts(now);
  if (fired.size > 400) { // keep the set small
    const keep = [...fired].slice(-200);
    fired.clear();
    keep.forEach((k) => fired.add(k));
  }
}

// Custom time trackers: a warning `lead` minutes before the end, and one when it ends.
function timerAlerts(now) {
  for (const t of settings.timers) {
    if (!t.alert) continue;
    const vendor = t.kind === 'vendor';
    const end = Timers.currentEnd(t, now);
    const leadKey = `timer:${t.id}:${end}:lead`;
    if (t.lead > 0 && end > now && now >= end - t.lead * S.MIN && !fired.has(leadKey)) {
      fired.add(leadKey);
      const mins = Math.max(1, Math.ceil((end - now) / S.MIN));
      notify({
        id: `timer:${t.id}`, kind: 'lead',
        title: tr(vendor ? 'notify.vendorLeadTitle' : 'notify.timerLeadTitle', { name: t.name, mins }),
        body: tr(vendor ? 'notify.vendorLeadBody' : 'notify.timerLeadBody', { name: t.name, time: fmtClock(end), place: t.location || '' }),
      });
    }
    const last = Timers.lastEnd(t, now);
    const endKey = `timer:${t.id}:${last}:end`;
    if (last != null && now - last < 20 * S.SEC && !fired.has(endKey)) {
      fired.add(endKey);
      notify({
        id: `timer:${t.id}`, kind: 'start',
        title: tr(vendor ? 'notify.vendorEndTitle' : 'notify.timerEndTitle', { name: t.name }),
        body: t.location ? tr('notify.timerWhere', { place: t.location }) : tr(vendor ? 'notify.vendorEndBody' : 'notify.timerEndBody'),
      });
    }
  }
}

function fmtClock(ts) {
  return I18n.dateFormat(settings.language, { hour: '2-digit', minute: '2-digit', hour12: !!settings.hour12 }).format(ts);
}

function notify(payload) {
  try {
    if (Notification.isSupported()) {
      const n = new Notification({ title: payload.title, body: payload.body, icon: iconPath, silent: true });
      n.on('click', showWindow);
      n.show();
    }
  } catch (e) { console.error('notification failed', e); }
  send('alert', payload);
}

// ---------------------------------------------------------------------------------------
// Pit auto-detection: compares a small screen region with a reference you calibrated
// ---------------------------------------------------------------------------------------
const CAP_W = 1280; // screenshots are taken at a fixed width so crops are resolution-independent
const SIG = 32;
let detectTimer = null;
let detectBusy = false;
let armed = true;
let hits = 0;
let misses = 0;
let lastCapture = null; // used by the calibration dialog

/** Picture of a whole display, `width` pixels wide (its real size when missing). Null when Windows gives nothing. */
async function captureDisplay(d, width) {
  const scale = width ? width / d.size.width : d.scaleFactor || 1;
  const thumbnailSize = { width: Math.round(d.size.width * scale), height: Math.round(d.size.height * scale) };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
  const src = sources.find((s) => s.display_id === String(d.id)) || sources[0];
  return src && !src.thumbnail.isEmpty() ? src.thumbnail : null;
}
const captureScreen = () => captureDisplay(screen.getPrimaryDisplay(), CAP_W);

function cropNormalised(img, r) {
  const { width, height } = img.getSize();
  const x = Math.max(0, Math.min(width - 1, Math.round(r.x * width)));
  const y = Math.max(0, Math.min(height - 1, Math.round(r.y * height)));
  const w = Math.max(4, Math.min(width - x, Math.round(r.w * width)));
  const h = Math.max(4, Math.min(height - y, Math.round(r.h * height)));
  return img.crop({ x, y, width: w, height: h });
}

function signatureOf(img) {
  const small = img.resize({ width: SIG, height: SIG, quality: 'good' });
  const bmp = small.toBitmap(); // BGRA
  const out = new Array(SIG * SIG);
  for (let i = 0; i < SIG * SIG; i++) {
    out[i] = 0.114 * bmp[i * 4] + 0.587 * bmp[i * 4 + 1] + 0.299 * bmp[i * 4 + 2];
  }
  return out;
}

function pearson(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  const den = Math.sqrt(da * db);
  return den < 1e-6 ? 0 : num / den;
}

async function detectTick() {
  if (detectBusy) return;
  if (overlay && overlay.inUse()) return; // each look is a screenshot of the whole screen, which the game feels
  const p = settings.pit;
  if (!p.autoDetect || !p.region || !p.signature) return;
  detectBusy = true;
  try {
    const img = await captureScreen();
    if (!img) return;
    const score = pearson(signatureOf(cropNormalised(img, p.region)), p.signature);
    const match = score >= p.threshold;
    if (match) { hits++; misses = 0; } else { misses++; hits = 0; }
    if (armed && hits >= 2) { // two consecutive hits (~1 s) = a pit has started
      armed = false;
      send('chrono:cmd', { cmd: 'autoStart' });
    }
    if (!armed && misses >= 8) armed = true; // HUD gone for ~4 s: re-arm for the next pit
    send('pit:score', { score, match, armed });
  } catch (e) {
    send('pit:score', { error: String(e && e.message || e) });
  } finally { detectBusy = false; }
}

function restartDetection() {
  clearInterval(detectTimer);
  detectTimer = null;
  hits = 0; misses = 0; armed = true;
  const p = settings.pit;
  if (p.autoDetect && p.region && p.signature) detectTimer = setInterval(detectTick, 500);
}

// Calibration: minimise, give the user 5 s to bring the game forward, grab a screenshot.
ipcMain.handle('pit:calibrate:start', async () => {
  if (win) win.minimize();
  await sleep(5000);
  let img = null;
  try { img = await captureScreen(); } catch (e) { console.error(e); }
  showWindow();
  if (!img) return { error: tr('calib.err.capture') };
  lastCapture = img;
  const { width, height } = img.getSize();
  return { image: img.toDataURL(), width, height };
});

ipcMain.handle('pit:calibrate:save', (_e, rect) => {
  if (!lastCapture || !rect) return { error: tr('calib.err.noShot') };
  const r = {
    x: Math.max(0, Math.min(1, +rect.x)), y: Math.max(0, Math.min(1, +rect.y)),
    w: Math.max(0.005, Math.min(1, +rect.w)), h: Math.max(0.005, Math.min(1, +rect.h)),
  };
  const crop = cropNormalised(lastCapture, r);
  const sig = signatureOf(crop);
  const flat = Math.max(...sig) - Math.min(...sig) < 12;
  const prev = crop.getSize().width > 220 ? crop.resize({ width: 220 }) : crop;
  const res = applyPatch({ pit: { region: r, signature: sig, preview: prev.toDataURL() } });
  return { ...res, warning: flat ? tr('calib.warn.flat') : null };
});

ipcMain.handle('pit:calibrate:clear', () => {
  settings.pit.region = null;
  settings.pit.signature = null;
  settings.pit.preview = null;
  settings.pit.autoDetect = false;
  return applyPatch({});
});

// ---------------------------------------------------------------------------------------
// Vendor timer: screenshot the vendor's shop in the game and read its name, zone and restock time
// ---------------------------------------------------------------------------------------
const VENDOR_KEY = 'F9'; // while the capture dialog waits, this captures straight from the game
let vendorWaiting = false;

async function captureVendor() {
  let img = null;
  try {
    const d = screen.getPrimaryDisplay();
    img = await captureDisplay(d, Math.min(2560, Math.round(d.size.width * (d.scaleFactor || 1)))); // enough for OCR
  } catch (e) { console.error(e); }
  if (!img) return { error: tr('calib.err.capture') };
  const at = Date.now();
  try {
    const res = await VendorRead().read(img, path.join(app.getPath('userData'), 'ocr-cache'));
    return { ...res, at };
  } catch (e) {
    console.error('OCR failed', e);
    return { error: tr('vt.err.ocr'), image: VendorRead().preview(img), at };
  }
}

function stopVendorWait() {
  if (!vendorWaiting) return;
  vendorWaiting = false;
  globalShortcut.unregister(VENDOR_KEY);
  applyHotkeys(); // F9 may also be one of the Pit hotkeys
}

// The dialog is open: offer the in-game hotkey. Returns the key, or null if it can't be registered.
ipcMain.handle('vendor:wait', () => {
  stopCharWait();
  stopVendorWait();
  try {
    if (globalShortcut.isRegistered(VENDOR_KEY)) globalShortcut.unregister(VENDOR_KEY);
    const ok = globalShortcut.register(VENDOR_KEY, async () => {
      stopVendorWait();
      send('vendor:capturing', {});
      const res = await captureVendor();
      showWindow();
      send('vendor:result', res);
    });
    vendorWaiting = ok;
    return ok ? VENDOR_KEY : null;
  } catch { return null; }
});
ipcMain.handle('vendor:cancel', () => { stopVendorWait(); return true; });

// "Capture" button: minimise, give the user 5 s to bring the game forward, then capture.
ipcMain.handle('vendor:capture', async () => {
  stopVendorWait();
  if (win) win.minimize();
  await sleep(5000);
  const res = await captureVendor();
  showWindow();
  return res;
});

// ---------------------------------------------------------------------------------------
// Characters import: screenshots of the character screen and of each item's tooltip
// ---------------------------------------------------------------------------------------
const CHAR_KEY = 'F9';
const CHAR_KINDS = ['char', 'stats', 'talisman', 'item', 'charm', 'skills', 'merc', 'season', 'board'];
const charKind = (k) => (CHAR_KINDS.includes(k) ? k : 'item');
let charWaiting = null; // one of CHAR_KINDS while the capture key is armed
let charBusy = false;
let lastTip = null; // the last item read: a second capture can complete it after scrolling
let charStore = null;
const chars = () => (charStore = charStore || CharStore.open(path.join(app.getPath('userData'), 'characters')));

// Full-size screenshot of the display the mouse is on, with the mouse position in its pixels.
// display: the screen to take, when it isn't the one the mouse is on
async function captureGame(display) {
  const at = screen.getCursorScreenPoint();
  const d = display || screen.getDisplayNearestPoint(at);
  const img = await captureDisplay(d);
  if (!img) return null;
  const s = img.getSize();
  const cursor = { x: ((at.x - d.bounds.x) / d.bounds.width) * s.width, y: ((at.y - d.bounds.y) / d.bounds.height) * s.height };
  return { img, cursor };
}

// which: the class or the mercenary whose tree or boards are on screen
// area: the part of the screen to read, as shares of it (capture overlay)
async function captureChar(kind, onShot, rest, which, area, display) {
  let shot = null;
  try { shot = await captureGame(display); } catch (e) { console.error(e); }
  if (!shot) return { kind, error: tr('calib.err.capture') };
  if (onShot) onShot(); // the picture is taken: the player can move the mouse again
  try {
    const cache = path.join(app.getPath('userData'), 'ocr-cache');
    if (kind === 'board') return { kind, ...TreeCapture().readBoard(shot.img, which, area) };
    if (['skills', 'merc', 'season'].includes(kind)) return { kind, ...(await TreeCapture().readTree(shot.img, kind, which, cache, area)) };
    if (kind === 'stats') return { kind, ...(await SheetCapture().readSheet(shot.img, cache, area)) };
    if (kind === 'talisman') return { kind, ...GearCapture().readTalisman(shot.img, area) };
    const res = kind === 'char' ? await GearCapture().readCharacter(shot.img, cache, area) : await GearCapture().readItem(shot.img, shot.cursor, cache, rest ? lastTip : null, area);
    if (kind !== 'char' && res.item && !rest) lastTip = { item: res.item, at: res.at };
    return { kind, ...res };
  } catch (e) {
    console.error('character capture failed', e);
    return { kind, error: tr('ch.err.ocr') };
  }
}

function stopCharWait() {
  if (!charWaiting) return;
  charWaiting = null;
  globalShortcut.unregister(CHAR_KEY);
  applyHotkeys(); // F9 may also be one of the Pit hotkeys
}

// Arms the in-game capture key for one kind of capture. Returns the key, or null if it can't be used.
ipcMain.handle('chars:wait', (_e, kind, backToGame, note, rest, which) => {
  kind = charKind(kind);
  if (overlay && overlay.selecting()) return null; // the overlay is using the key
  stopVendorWait();
  stopCharWait();
  try {
    if (globalShortcut.isRegistered(CHAR_KEY)) globalShortcut.unregister(CHAR_KEY);
    const ok = globalShortcut.register(CHAR_KEY, async () => {
      if (charBusy) return;
      charBusy = true;
      try {
        stopCharWait();
        const res = await captureChar(kind, () => send('chars:capturing', { kind }), !!rest, which);
        showWindow();
        send('chars:result', res);
      } finally { charBusy = false; }
    });
    charWaiting = ok ? kind : null;
    if (ok && backToGame && win) {
      win.minimize();
      if (note && Notification.isSupported()) new Notification({ title: String(note.title), body: String(note.body), icon: iconPath, silent: true }).show();
    }
    return ok ? CHAR_KEY : null;
  } catch { return null; }
});
ipcMain.handle('chars:cancel', () => { stopCharWait(); return true; });

// Button: minimise, leave 5 s to go back to the game, then capture.
ipcMain.handle('chars:capture', async (_e, kind, rest, which) => {
  if (charBusy) return { kind, error: tr('ch.err.busy') };
  charBusy = true;
  try {
    stopCharWait();
    if (win) win.minimize();
    await sleep(5000);
    return await captureChar(charKind(kind), () => showWindow(), !!rest, which);
  } finally { charBusy = false; showWindow(); }
});

const safely = (fn) => (_e, ...args) => { try { return fn(...args); } catch (e) { console.error('character store', e); return { error: tr('ch.err.save') }; } };
ipcMain.handle('chars:list', safely(() => {
  const list = chars().list();
  if (!settings.charOrder.length) return list;
  const ids = Order.apply(list.map((c) => c.id), settings.charOrder, true); // a new character comes first
  return ids.map((id) => list.find((c) => c.id === id));
}));
ipcMain.handle('chars:pictures', safely((id) => chars().pictures(id)));
// Changes are told to the other window: the overlay and the Characters tab show the same characters.
// subOf: the subtab where the change shows.
const changing = (idOf, subOf, fn) => (e, ...args) => {
  const r = safely(fn)(e, ...args);
  if (r && !r.error) {
    const id = idOf(r, args);
    if (win && !win.isDestroyed() && e.sender !== win.webContents) send('chars:changed', { id, sub: subOf(args) });
    if (overlay) overlay.changed(id, r === true, e.sender);
  }
  return r;
};
ipcMain.handle('chars:save', changing((c) => c.id, () => 'chars', (patch) => chars().save(patch)));
ipcMain.handle('chars:setItem', changing((c) => c.id, (a) => (a[4] === 'charm' ? 'charms' : 'chars'), (id, slot, item, image, kind) => chars().setItem(id, slot, item, image, kind)));
ipcMain.handle('chars:savePart', changing((c) => c.id, (a) => ({ sheet: 'chars', fight: 'global', setExtra: 'charms', talismanSim: 'charms', paragonTree: 'paragon', skillTree: 'skills', mercTrees: 'mercs' }[a[1]] || a[1]), (id, part, value, shot) => chars().savePart(id, part, value, shot)));
ipcMain.handle('chars:swapBoards', changing((c) => c.id, () => 'paragon', (id, a, b) => chars().swapBoards(id, a, b)));
// The kept picture of a board, read again as the board the player says it is
ipcMain.handle('chars:readBoard', (_e, id, slot, board) => {
  try {
    const c = chars().get(id), key = `board-${Number(slot)}`;
    const shot = ((c.shots || {})[key] || []).slice(-1)[0];
    if (!shot) return { found: false };
    return TreeCapture().readBoardAs(nativeImage.createFromPath(chars().file(id, `shot-${key}-${shot.n}`)), c.cls, String(board), shot.map);
  } catch (e) { console.error('board not read again', e); return { found: false }; }
});
ipcMain.handle('chars:saveTalisman', changing((c) => c.id, () => 'charms', (id, image) => chars().saveTalisman(id, image)));
ipcMain.handle('chars:remove', changing((_r, args) => args[0], () => 'chars', (id) => chars().remove(id)));
ipcMain.handle('chars:sites', () => CharExport().SITES);

overlay = Overlay.create({
  settings: () => settings,
  saveSettings: saveSoon,
  character: (id) => { try { return chars().get(id); } catch { return null; } },
  capture: (kind, o) => captureChar(charKind(kind), o.onShot, o.rest, o.which, o.area, o.display),
  busy: async (fn) => {
    if (charBusy) return { error: tr('ch.err.busy') };
    charBusy = true;
    try { return await fn(); } finally { charBusy = false; }
  },
  key: CHAR_KEY,
  freeKey: () => { stopVendorWait(); stopCharWait(); },
  hotkeys: applyHotkeys,
  mainWindow: () => win,
  pageArgs,
  toMain: send,
});

// D4 Companion (web) wants the id of one of its guides: take its first one for the class, as listed now.
async function webGuide(className) {
  try {
    const ctl = AbortSignal.timeout(6000);
    const res = await net.fetch('https://joaopmanso.github.io/d4companion/data/guides.json', { signal: ctl });
    const g = res.ok && (await res.json()).guides.find((x) => x.className === className);
    if (g) return String(g.id);
  } catch (e) { console.error('guide list not available', e.message); }
  return `${{ barbarian: 'ancients', druid: 'lightning-storm', necromancer: 'blood-wave', paladin: 'blessed-shield', rogue: 'arrow-storms', sorcerer: 'ball-lightning', spiritborn: 'evade', warlock: 'apocalypse' }[className.toLowerCase()]}-${className.toLowerCase()}-endgame-standard-build`;
}

// Writes the site's file(s) under Downloads, then opens the site in the default browser.
ipcMain.handle('chars:export', async (_e, id, siteId) => {
  const site = CharExport().SITES.find((s) => s.id === siteId);
  if (!site) return { error: tr('ch.err.export') };
  try {
    const c = chars().get(id);
    const dir = path.join(app.getPath('downloads'), 'D4 Companion');
    const base = `${(c.name || 'character').replace(/[^\p{L}\p{N}_-]/gu, '_')}-${site.id}`;
    fs.mkdirSync(dir, { recursive: true });
    let target;
    let copied = false;
    if (site.mode === 'shots') {
      target = path.join(dir, base);
      fs.mkdirSync(target, { recursive: true });
      // only this export's own pictures from an earlier run are replaced
      for (const f of fs.readdirSync(target)) if (/^\d\d-[a-z0-9]+\.jpg$/.test(f)) fs.rmSync(path.join(target, f));
      let n = 0;
      for (const slot of CharExport().slotsOf(c)) {
        const from = chars().file(id, `item-${slot}`);
        if (fs.existsSync(from)) fs.copyFileSync(from, path.join(target, `${String(++n).padStart(2, '0')}-${slot}.jpg`));
      }
      if (!n) return { error: tr('ch.err.noShots') };
    } else {
      let text;
      if (site.id === 'd4cweb') text = CharExport().d4cweb(c, chars().pictures(id).items, await webGuide(CharExport().CLASS_NAME[c.cls]));
      else if (site.id === 'dmgcalc') text = CharExport().dmgcalc(c);
      else text = CharExport().sheet(c);
      target = path.join(dir, `${base}.${site.mode === 'sheet' ? 'txt' : 'json'}`);
      fs.writeFileSync(target, text);
      if (site.mode === 'paste') { clipboard.writeText(text); copied = true; }
    }
    lastExport = target;
    await shell.openExternal(site.url);
    return { file: target, copied, mode: site.mode, name: site.name };
  } catch (e) {
    console.error('export failed', e);
    return { error: tr('ch.err.export') };
  }
});
let lastExport = null;
ipcMain.handle('chars:showExport', () => { if (lastExport) shell.showItemInFolder(lastExport); return true; });

// ---------------------------------------------------------------------------------------
// Updates: compare with the latest GitHub release, then run its installer (installed copy)
// or open its download page (portable zip / running from source)
// ---------------------------------------------------------------------------------------
let lastUpdate = null; // result of the last successful check
let updating = false;

// The NSIS installer puts an uninstaller next to the exe; the portable zip has none.
function installKind() {
  if (!app.isPackaged) return 'source';
  const dir = path.dirname(process.execPath);
  try {
    if (fs.readdirSync(dir).some((f) => /^uninstall.*\.exe$/i.test(f))) return 'installer';
  } catch { /* unreadable folder: treat as portable */ }
  return 'portable';
}

async function checkForUpdate() {
  const current = app.getVersion();
  const kind = installKind();
  try {
    const res = await net.fetch(U.LATEST_URL, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': `D4-Companion/${current}` },
      cache: 'no-store',
    });
    if (res.status === 404) return { status: 'error', current, kind, error: tr('upd.err.noRelease') };
    if (res.status === 403 || res.status === 429) return { status: 'error', current, kind, error: tr('upd.err.rate') };
    if (!res.ok) return { status: 'error', current, kind, error: tr('upd.err.http', { code: res.status }) };
    lastUpdate = { ...U.summarise(await res.json(), current, kind === 'installer' ? 'installer' : 'zip'), kind };
    return lastUpdate;
  } catch (e) {
    console.error('update check failed', e);
    return { status: 'error', current, kind, error: tr('upd.err.network') };
  }
}

async function download(url, dest) {
  const res = await net.fetch(url, { headers: { 'User-Agent': `D4-Companion/${app.getVersion()}` } });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const tmp = `${dest}.part`;
  const out = fs.createWriteStream(tmp);
  let got = 0;
  let lastPct = -1;
  try {
    for await (const chunk of res.body) {
      got += chunk.length;
      if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
      const pct = total ? Math.floor((got / total) * 100) : -1;
      if (pct !== lastPct) { lastPct = pct; send('update:progress', { pct }); }
    }
  } finally {
    await new Promise((r) => out.end(r));
  }
  if (total && got !== total) throw new Error('incomplete download');
  fs.renameSync(tmp, dest);
}

async function installUpdate() {
  if (updating) return { ok: false, error: tr('upd.err.busy') };
  const info = lastUpdate && lastUpdate.status === 'available' ? lastUpdate : await checkForUpdate();
  if (info.status !== 'available') return { ok: false, error: info.error || tr('upd.latest', { v: info.current }) };
  // Portable zip or source checkout: nothing to replace in place, open the download page.
  if (info.kind !== 'installer' || !info.asset) {
    shell.openExternal(info.page);
    return { ok: true, opened: true };
  }
  updating = true;
  try {
    const dest = path.join(app.getPath('temp'), info.asset.name.replace(/[^\w.-]/g, '_'));
    await download(info.asset.url, dest);
    // electron-builder's NSIS installer: /S = silent, reuses the current install folder;
    // --updated + --force-run relaunch the app once it is done.
    spawn(dest, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => { quitting = true; app.quit(); }, 800);
    return { ok: true, installing: true };
  } catch (e) {
    console.error('update download failed', e);
    return { ok: false, error: tr('upd.err.download') };
  } finally { updating = false; }
}

// Adds this install to the easter egg counter, once; tried again at the next launch when it fails
let counting = false;
async function countUnlock() {
  const testUrl = process.env.D4_COUNT_URL; // a run from the source code never counts
  if (settings.easterEggCount !== 'pending' || counting || !(app.isPackaged || testUrl)) return;
  counting = true;
  const version = app.getVersion();
  const done = await UnlockCount.count(net.fetch, testUrl || UnlockCount.countUrl(version), { 'User-Agent': `D4-Companion/${version}` });
  counting = false;
  if (!done) return;
  settings.easterEggCount = 'done';
  saveSoon();
}

async function startupUpdateCheck() {
  if (!settings.updates.checkOnStart || !app.isPackaged) return;
  const info = await checkForUpdate();
  if (info.status !== 'available') return;
  notify({ id: 'update', kind: 'update', title: tr('upd.notifyTitle', { v: info.latest }), body: tr('upd.notifyBody') });
  send('update:status', info);
}

ipcMain.handle('update:info', () => ({ current: app.getVersion(), kind: installKind(), last: lastUpdate }));
ipcMain.handle('update:check', () => checkForUpdate());
ipcMain.handle('update:install', () => installUpdate());
ipcMain.handle('update:openPage', () => {
  shell.openExternal(lastUpdate && U.isGithubUrl(lastUpdate.page) ? lastUpdate.page : U.RELEASES_PAGE);
  return true;
});

// ---------------------------------------------------------------------------------------
// Unique item stats (Unique Locator pop-up): fetched from Wowhead once, then cached on disk
// ---------------------------------------------------------------------------------------
let statsCache = null; // { 'fr:224074': { at, stats } }
const statsFile = () => path.join(app.getPath('userData'), 'unique-stats.json');
let statsSaveTimer = null;

function loadStatsCache() {
  if (statsCache) return statsCache;
  try { statsCache = JSON.parse(fs.readFileSync(statsFile(), 'utf8')) || {}; } catch { statsCache = {}; }
  return statsCache;
}
function saveStatsCacheSoon() {
  clearTimeout(statsSaveTimer);
  statsSaveTimer = setTimeout(() => {
    fs.writeFile(statsFile(), JSON.stringify(statsCache), (e) => { if (e) console.error('stats cache save failed', e); });
  }, 1000);
}

const statsInFlight = new Map();
async function uniqueStats(id, lang) {
  id = Number(id);
  if (!UNIQUE_IDS.has(id)) return { status: 'error' };
  lang = I18n.norm(lang);
  const key = `${lang}:${id}`;
  const cache = loadStatsCache();
  const hit = cache[key];
  if (hit && Date.now() - hit.at < TT.MAX_AGE_MS) return { status: 'ok', stats: hit.stats };
  if (!statsInFlight.has(key)) {
    statsInFlight.set(key, (async () => {
      try {
        const res = await net.fetch(TT.tooltipUrl(id, lang), { headers: { 'User-Agent': `D4-Companion/${app.getVersion()}` } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const stats = TT.parseTooltip((await res.json()).tooltip);
        if (!stats.power) throw new Error('no unique power in tooltip');
        cache[key] = { at: Date.now(), stats };
        saveStatsCacheSoon();
        return { status: 'ok', stats };
      } catch (e) {
        console.error('unique stats fetch failed', id, lang, e.message);
        // an old copy beats nothing when offline
        return hit ? { status: 'ok', stats: hit.stats } : { status: 'offline' };
      } finally {
        statsInFlight.delete(key);
      }
    })());
  }
  return statsInFlight.get(key);
}
ipcMain.handle('unique:stats', (_e, id, lang) => uniqueStats(id, lang));

// ---------------------------------------------------------------------------------------
// Website data (Settings > Website data): downloads the pages that the renderer reads (src/refparse.js) and keeps the
// result in its own file. Characters, settings and favourites live elsewhere and are never written from here.
// ---------------------------------------------------------------------------------------
const refFile = () => path.join(app.getPath('userData'), 'reference-data.json');
const REF_MAX = 12 * 1024 * 1024; // no page or data file read here comes close
let refPack = null; // the checked copy; null = not read yet
let refWin = null; // hidden window for the pages that only fill in once displayed

const refSession = () => {
  const s = session.fromPartition('reference-data'); // in memory: no cookie is kept or shared
  s.setPermissionRequestHandler((_w, _p, done) => done(false));
  s.on('will-download', (e) => e.preventDefault());
  s.webRequest.onBeforeRequest((d, done) => done({ cancel: d.webContentsId != null && !/^(?:data|blob):/.test(d.url) && !RefSources.renderHost(d.url) }));
  refSession.ready = refSession.ready || s;
  return s;
};
const refSes = () => refSession.ready || refSession();

function loadRefPack() {
  if (refPack) return refPack;
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(refFile(), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error('website data not read', e.message); }
  return useRefPack(raw);
}
function useRefPack(raw) {
  refPack = RefData.clean(raw, REF_MODULES);
  RefData.apply(refPack, REF_MODULES);
  UNIQUE_IDS = new Set(REF_MODULES.U.ITEMS.map((it) => it.id));
  return refPack;
}
// D4_REF_DEBUG=<folder> keeps what was read, to check the readers in src/refparse.js
const refDebug = (url, text) => { if (process.env.D4_REF_DEBUG) fs.writeFileSync(path.join(process.env.D4_REF_DEBUG, url.replace(/^https:\/\//, '').replace(/[^\w.-]+/g, '_')), text); };
const fromMain = (e) => win && !win.isDestroyed() && e.sender === win.webContents;

ipcMain.on('ref:get', (e) => { e.returnValue = loadRefPack(); });
ipcMain.handle('ref:page', async (e, url) => {
  if (!fromMain(e) || !RefSources.allowed(url)) return { error: 'refused' };
  try {
    const res = await refSes().fetch(url, { headers: { 'User-Agent': `D4-Companion/${app.getVersion()}` }, cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    if (!RefSources.allowed(res.url || url)) return { error: 'redirected' };
    const text = await res.text();
    refDebug(url, text);
    return text.length > REF_MAX ? { error: 'too large' } : { text };
  } catch (err) { console.error('page not read', url, err.message); return { error: 'network' }; }
});
// full: also open the skill tree, Paragon and mercenaries tabs of every variant (reference build)
let refQueue = Promise.resolve(); // one window: pages are displayed one after the other
ipcMain.handle('ref:rendered', (e, url, full) => {
  if (!fromMain(e) || !RefSources.rendered(url)) return { error: 'refused' };
  const job = refQueue.then(() => display(url, full === true));
  refQueue = job;
  return job;
});
async function display(url, full) {
  try {
    if (!refWin || refWin.isDestroyed()) {
      refWin = new BrowserWindow({ show: false, width: 1400, height: 1000, webPreferences: { session: refSes(), sandbox: true, contextIsolation: true, nodeIntegration: false, images: false, backgroundThrottling: false } });
      refWin.webContents.setAudioMuted(true);
      refWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      refWin.webContents.on('will-navigate', (ev, to) => { if (!RefSources.rendered(to)) ev.preventDefault(); });
    }
    const w = refWin;
    let timer;
    const late = new Promise((_r, no) => { timer = setTimeout(() => no(new Error('timeout')), full ? 120000 : 60000); });
    try {
      const data = await Promise.race([late, (async () => {
        await w.loadURL(url);
        const read = await w.webContents.executeJavaScript(D4B_READ);
        if (read && full) read.trees = await w.webContents.executeJavaScript(RefBuild().D4B_TREES);
        return read;
      })()]);
      refDebug(url, JSON.stringify(data));
      return data ? { data } : { error: 'empty' };
    } finally { clearTimeout(timer); }
  } catch (err) {
    console.error('page not displayed', url, err.message);
    if (refWin && !refWin.isDestroyed()) refWin.destroy();
    return { error: 'network' };
  }
}
ipcMain.handle('ref:done', async (e) => { if (!fromMain(e)) return false; await refQueue; if (refWin && !refWin.isDestroyed()) refWin.destroy(); return true; });
ipcMain.handle('ref:save', (e, pack) => {
  if (!fromMain(e)) return { error: 'refused' };
  try {
    const checked = RefData.clean(pack, REF_MODULES);
    fs.writeFileSync(`${refFile()}.part`, JSON.stringify(checked));
    fs.renameSync(`${refFile()}.part`, refFile());
    useRefPack(checked);
    // item stats shown on hover are read again the next time; the old copy stays for when the PC is offline
    for (const v of Object.values(loadStatsCache())) v.at = 0;
    saveStatsCacheSoon();
    return { pack: refPack };
  } catch (err) { console.error('website data not saved', err); return { error: 'save' }; }
});
// ---------------------------------------------------------------------------------------
// Hot News: the YouTube feeds of the channels in src/hotnews.js and Blizzard's announcements of Twitch Drops
// ---------------------------------------------------------------------------------------
const NEWS_FRESH = 30 * 60 * 1000; // read again after that when the tab is opened
const DROPS_FRESH = 6 * 60 * 60 * 1000;
const newsFile = () => path.join(app.getPath('userData'), 'hot-news.json');
let newsCache = null; // { at, videos, failed, drops, dropsAt }
let newsRun = null;

async function newsText(url) {
  const res = await refSes().fetch(url, { headers: { 'User-Agent': `D4-Companion/${app.getVersion()}` }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > REF_MAX) throw new Error('too large');
  return text;
}
const newsChannels = () => [...HotNews.CHANNELS, ...settings.newsChannels];
async function readVideos(old, now) {
  const videos = [], failed = [], todo = newsChannels();
  const worker = async () => {
    for (let c = todo.shift(); c; c = todo.shift()) {
      try { videos.push(...HotNews.readFeed(await newsText(HotNews.FEED + c.id), c, now)); } catch (e) {
        console.error('channel not read', c.name, e.message);
        failed.push(c.name);
        videos.push(...old.filter((v) => v.cid === c.id)); // what was read last time stays, until it is too old
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { videos, failed };
}
async function readTwitchDrops(now) {
  const base = 'https://news.blizzard.com';
  const out = [];
  for (const a of HotNews.articles(await newsText(`${base}/en-us/feed/diablo-4`))) {
    const en = await newsText(base + a.path);
    if (now - HotNews.publishedAt(en) > 75 * 24 * 60 * 60 * 1000) break; // newest first: the rest is older
    if (!HotNews.readDrops(en).some((d) => d.end > now)) continue;
    const fr = await newsText(base + a.path.replace('/en-us/', '/fr-fr/')).catch(() => ''); // the reward keeps its English name then
    out.push(...HotNews.readDrops(en, fr).filter((d) => d.end > now).map((d) => ({ ...d, url: { en: base + a.path, fr: base + a.path.replace('/en-us/', '/fr-fr/') } })));
  }
  return out;
}
async function hotNews(force) {
  if (!newsCache) {
    try { newsCache = JSON.parse(fs.readFileSync(newsFile(), 'utf8')); } catch { /* never read yet */ }
    if (!newsCache || !Array.isArray(newsCache.videos) || !Array.isArray(newsCache.drops)) newsCache = { at: 0, videos: [], failed: [], drops: [], dropsAt: 0 };
    for (const v of newsCache.videos) if (!v.cid) v.cid = (HotNews.CHANNELS.find((c) => c.name === v.channel) || {}).id; // copy made by 1.9.0
  }
  const now = Date.now();
  const late = (at, fresh) => force || !(now - at < fresh) || at > now;
  const next = { ...newsCache };
  await Promise.all([
    late(newsCache.at, NEWS_FRESH) && readVideos(newsCache.videos, now).then((r) => { Object.assign(next, r); if (r.failed.length < newsChannels().length) next.at = now; }),
    late(newsCache.dropsAt, DROPS_FRESH) && readTwitchDrops(now).then((drops) => { next.drops = drops; next.dropsAt = now; }, (e) => console.error('Twitch Drops not read', e.message)),
  ]);
  keepNews(next);
}
function keepNews(next) {
  newsCache = next;
  try { fs.writeFileSync(newsFile(), JSON.stringify(next)); } catch (e) { console.error('hot news not saved', e.message); }
}
// what the page gets: only the channels followed now
function newsView(extra) {
  const all = newsChannels(), ids = new Set(all.map((c) => c.id));
  return { ...newsCache, videos: newsCache.videos.filter((v) => ids.has(v.cid)), own: settings.newsChannels, total: all.length, ...extra };
}
async function getNews(force) {
  newsRun = newsRun || hotNews(force).finally(() => { newsRun = null; });
  await newsRun;
}

// The page of a channel given by its name holds its id. In Europe YouTube first asks about cookies: its own question is then
// shown in a small window and the player answers it. The answer is kept in memory only, until the app closes.
const ytSession = () => {
  if (ytSession.s) return ytSession.s;
  const s = session.fromPartition('youtube-channel');
  s.setPermissionRequestHandler((_w, _p, done) => done(false));
  s.on('will-download', (e) => e.preventDefault());
  ytSession.s = s;
  return s;
};
const isHost = (url, host) => { try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === host; } catch { return false; } };
function askYoutubeCookies(url) {
  return new Promise((resolve) => {
    const w = new BrowserWindow({ parent: win, modal: true, width: 760, height: 780, autoHideMenuBar: true, title: 'YouTube', webPreferences: { session: ytSession(), sandbox: true, contextIsolation: true, nodeIntegration: false } });
    let answered = false;
    w.webContents.on('will-navigate', (ev, to) => {
      if (isHost(to, 'consent.youtube.com') || isHost(to, 'www.youtube.com')) return;
      ev.preventDefault();
      if (/^https:/.test(to)) shell.openExternal(to); // the privacy policy and such
    });
    w.webContents.on('did-navigate', (_ev, to) => { if (isHost(to, 'www.youtube.com')) { answered = true; w.close(); } }); // back to the channel: answered
    w.webContents.setWindowOpenHandler(({ url: to }) => { if (/^https:/.test(to)) shell.openExternal(to); return { action: 'deny' }; });
    w.webContents.setAudioMuted(true);
    w.on('closed', () => resolve(answered));
    w.loadURL(url).catch(() => {});
  });
}
async function channelIdOf(page) {
  for (let asked = false; ; asked = true) {
    const res = await ytSession().fetch(page, { headers: { 'User-Agent': `D4-Companion/${app.getVersion()}` }, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (res.status === 404) return { error: 'notFound' };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const id = HotNews.pageChannelId(text);
    if (!id && /https:\/\/consent\.youtube\.com\/save/.test(text)) {
      if (asked || !(await askYoutubeCookies(page))) return { error: 'consent' };
      continue;
    }
    return id ? { id } : { error: 'notFound' };
  }
}
async function addNewsChannel(text) {
  let want = HotNews.parseChannel(text);
  if (!want) return { error: 'invalid' };
  try {
    if (want.video) {
      const res = await refSes().fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${want.video}`)}`, { signal: AbortSignal.timeout(20000) });
      if ([400, 401, 403, 404].includes(res.status)) return { error: 'notFound' };
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      want = HotNews.parseChannel((await res.json()).author_url);
      if (!want || want.video) return { error: 'notFound' };
    }
    if (want.page) {
      const r = await channelIdOf(want.page);
      if (r.error) return r;
      want = r;
    }
    const has = () => newsChannels().find((c) => c.id === want.id);
    if (has()) return { error: 'already', name: has().name };
    if (settings.newsChannels.length >= HotNews.MAX_OWN) return { error: 'full' };
    const res = await refSes().fetch(HotNews.FEED + want.id, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (res.status === 404) return { error: 'notFound' };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const channel = HotNews.feedChannel(xml, want.id);
    const videos = HotNews.readFeed(xml, channel, Date.now());
    await getNews(false); // a reading going on would write over the new videos
    if (has()) return { error: 'already', name: has().name };
    applyPatch({ newsChannels: [...settings.newsChannels, channel] });
    keepNews({ ...newsCache, videos: [...newsCache.videos.filter((v) => v.cid !== want.id), ...videos] });
    return { added: channel.name, count: videos.length };
  } catch (e) { console.error('channel not added', e.message); return { error: 'network' }; }
}
ipcMain.handle('news:get', async (e, force) => {
  if (!fromMain(e)) return null;
  await getNews(force === true);
  return newsView();
});
ipcMain.handle('news:add', async (e, text) => {
  if (!fromMain(e)) return null;
  const r = await addNewsChannel(text);
  return newsCache ? newsView(r) : r;
});
ipcMain.handle('news:own', async (e, id, lang) => { // lang: 'en' | 'fr'; none = stop following the channel
  if (!fromMain(e)) return null;
  await getNews(false);
  applyPatch({ newsChannels: settings.newsChannels.filter((c) => lang || c.id !== id).map((c) => (c.id === id ? { ...c, lang } : c)) });
  keepNews({ ...newsCache, videos: newsCache.videos.filter((v) => lang || v.cid !== id).map((v) => (v.cid === id ? { ...v, lang: lang === 'fr' ? 'fr' : 'en' } : v)) });
  return newsView();
});

ipcMain.handle('ref:reset', (e) => {
  if (!fromMain(e)) return { error: 'refused' };
  try { fs.rmSync(refFile(), { force: true }); return { pack: useRefPack(null) }; } catch (err) { console.error(err); return { error: 'save' }; }
});

ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:set', (_e, patch) => applyPatch(patch));
ipcMain.handle('notify:test', () => {
  notify({ id: 'test', kind: 'lead', title: tr('notify.testTitle'), body: tr('notify.testBody') });
  return true;
});

// ---------------------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  app.whenReady().then(() => {
    loadSettings();
    clampSettings();
    createWindow();
    createTray();
    applyPit();
    setInterval(alertLoop, 1000);
    setTimeout(startupUpdateCheck, 8000);
    setTimeout(countUnlock, 8000);
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); OCR.stop(); });
  app.on('window-all-closed', () => { if (!tray || quitting) app.quit(); });
}
