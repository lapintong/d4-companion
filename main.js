const path = require('path');
const fs = require('fs');
const {
  app, BrowserWindow, ipcMain, Notification, globalShortcut, Tray, Menu,
  nativeImage, desktopCapturer, screen, nativeTheme, net, shell,
} = require('electron');
const { spawn } = require('child_process');
const S = require('./src/schedule.js');
const U = require('./src/updater.js');
const I18n = require('./src/i18n.js');
const TT = require('./src/tooltips.js');
const Timers = require('./src/timers.js');
const VendorOcr = require('./src/vendorocr.js');
const OCR = require('./src/ocr.js');
const UNIQUE_IDS = new Set(require('./src/uniques.js').ITEMS.map((it) => it.id));

const tr = (key, vars) => I18n.t(settings.language, key, vars);
const evName = (id) => tr(`ev.${id}.name`);

app.setAppUserModelId('com.d4companion.app'); // needed for Windows toast notifications

// ---------------------------------------------------------------------------------------
// Settings (JSON file in the user data folder)
// ---------------------------------------------------------------------------------------
const DEFAULTS = {
  language: 'en', // 'en' | 'fr'; on first run it follows the Windows display language
  alwaysOnTop: false,
  closeToTray: true,
  sound: true,
  volume: 0.6,
  hour12: false,
  updates: { checkOnStart: true }, // look for a newer release a few seconds after launch
  events: {
    worldboss: { alert: true, lead: 5, atStart: true, offsetMin: 0 },
    helltide: { alert: false, lead: 5, atStart: false, offsetMin: 0 },
    helltide2: { alert: false, lead: 5, atStart: false, offsetMin: 0 },
    legion: { alert: false, lead: 5, atStart: false, offsetMin: 0 },
  },
  timers: [], // custom time trackers (vendor restocks, custom countdowns); see src/timers.js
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
};

let settingsFile;
let settings = clone(DEFAULTS);
let saveTimer = null;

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
let tray = null;
let quitting = false;
const iconPath = path.join(__dirname, 'build', 'icon.png');

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function createWindow() {
  nativeTheme.themeSource = 'dark';
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 660,
    backgroundColor: '#0a0a0f',
    title: 'D4 Companion',
    icon: iconPath,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0a0a0f', symbolColor: '#cfcad8', height: 40 },
    alwaysOnTop: settings.alwaysOnTop,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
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
  win.on('close', (e) => {
    if (!quitting && settings.closeToTray && tray) { e.preventDefault(); win.hide(); }
  });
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
function applyPatch(patch) {
  merge(settings, patch);
  clampSettings();
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(!!settings.alwaysOnTop);
  if (tray && tray.rebuild) tray.rebuild();
  const hotkeyErrors = applyHotkeys();
  restartDetection();
  saveSoon();
  send('settings:changed', settings);
  return { settings, hotkeyErrors };
}

function clampSettings() {
  settings.language = I18n.norm(settings.language);
  settings.volume = Math.min(1, Math.max(0, Number(settings.volume) || 0));
  settings.pit.threshold = Math.min(0.98, Math.max(0.4, Number(settings.pit.threshold) || 0.8));
  if (!Array.isArray(settings.pit.runs)) settings.pit.runs = [];
  settings.pit.runs = settings.pit.runs.slice(0, 50);
  settings.timers = Timers.sanitizeAll(settings.timers);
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
  globalShortcut.unregisterAll();
  const errors = {};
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
  return new Date(ts).toLocaleTimeString(I18n.locale(settings.language), { hour: '2-digit', minute: '2-digit', hour12: !!settings.hour12 });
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

async function captureScreen() {
  const d = screen.getPrimaryDisplay();
  const height = Math.round(CAP_W * (d.size.height / d.size.width));
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: CAP_W, height },
  });
  const src = sources.find((s) => s.display_id === String(d.id)) || sources[0];
  if (!src || src.thumbnail.isEmpty()) return null;
  return src.thumbnail;
}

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
  await new Promise((r) => setTimeout(r, 5000));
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
    const scale = d.scaleFactor || 1;
    let width = Math.round(d.size.width * scale);
    let height = Math.round(d.size.height * scale);
    if (width > 2560) { height = Math.round(height * 2560 / width); width = 2560; } // enough for OCR
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } });
    const src = sources.find((s) => s.display_id === String(d.id)) || sources[0];
    if (src && !src.thumbnail.isEmpty()) img = src.thumbnail;
  } catch (e) { console.error(e); }
  if (!img) return { error: tr('calib.err.capture') };
  const { width, height } = img.getSize();
  const preview = (width > 960 ? img.resize({ width: 960, quality: 'good' }) : img).toDataURL();
  let lines = [];
  try {
    lines = await OCR.readLines(img.toPNG(), path.join(app.getPath('userData'), 'ocr-cache'));
  } catch (e) {
    console.error('OCR failed', e);
    return { error: tr('vt.err.ocr'), image: preview };
  }
  const found = VendorOcr.parseScreen(lines, width, height);
  const texts = [...new Set(lines.map((l) => VendorOcr.clean(l.text)).filter((t) => /\p{L}{3}/u.test(t)))].slice(0, 40);
  return { ...found, image: preview, texts, at: Date.now() };
}

function stopVendorWait() {
  if (!vendorWaiting) return;
  vendorWaiting = false;
  globalShortcut.unregister(VENDOR_KEY);
  applyHotkeys(); // F9 may also be one of the Pit hotkeys
}

// The dialog is open: offer the in-game hotkey. Returns the key, or null if it can't be registered.
ipcMain.handle('vendor:wait', () => {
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
  await new Promise((r) => setTimeout(r, 5000));
  const res = await captureVendor();
  showWindow();
  return res;
});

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
// IPC
// ---------------------------------------------------------------------------------------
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
    applyHotkeys();
    restartDetection();
    setInterval(alertLoop, 1000);
    setTimeout(startupUpdateCheck, 8000);
  });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); OCR.stop(); });
  app.on('window-all-closed', () => { if (!tray || quitting) app.quit(); });
}
