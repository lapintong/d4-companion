/*
 * End-to-end test of the capture overlay with a real mouse: electron test/e2e/overlay.js
 * Windows (see .github/workflows/overlay-test.yml) or Linux with xdotool. It moves the mouse: don't run it on a PC in use.
 */
const { app, BaseWindow, BrowserWindow, desktopCapturer, screen, globalShortcut } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync, spawn } = require('child_process');

const OUT = process.env.E2E_OUT || path.join(os.tmpdir(), 'd4-e2e');
const DATA = path.join(OUT, 'data');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(DATA, { recursive: true });
app.setPath('userData', DATA);
fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify({ language: 'en', updates: { checkOnStart: false } }));
require('../../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('E2E', ...a);

// ---- mouse ----
let ps = null;
function mouse(cmd, x, y) {
  if (process.platform !== 'win32') { execSync(`xdotool ${{ move: `mousemove ${x} ${y}`, down: 'mousedown 1', up: 'mouseup 1' }[cmd]}`); return; }
  if (!ps) {
    ps = spawn('powershell', ['-NoProfile', '-Command', '-'], { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true });
    ps.stdin.write(`Add-Type -Name M -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, int e);'\n[void][W.M]::SetProcessDPIAware()\n`);
  }
  ps.stdin.write(cmd === 'move' ? `[void][W.M]::SetCursorPos(${x}, ${y}); [W.M]::mouse_event(1, 0, 0, 0, 0)\n` : `[W.M]::mouse_event(${cmd === 'down' ? 2 : 4}, 0, 0, 0, 0)\n`);
}
async function moveTo(x, y) {
  const p = process.platform === 'win32' ? screen.dipToScreenPoint({ x: Math.round(x), y: Math.round(y) }) : { x: Math.round(x), y: Math.round(y) };
  mouse('move', p.x, p.y);
  await sleep(250);
}
async function press() { mouse('down'); await sleep(80); mouse('up'); await sleep(500); }

// ---- pages ----
const page = (name) => BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && w.webContents.getURL().endsWith(name));
const js = (w, code) => w.webContents.executeJavaScript(code, true);
async function until(what, f, ms = 60000) {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(200)) { const v = await f(); if (v) return v; }
  throw new Error(`timed out: ${what}`);
}
async function click(w, sel, text = '') {
  const r = await js(w, `(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.offsetParent && x.textContent.includes(${JSON.stringify(text)})); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  if (!r) throw new Error(`nothing to click: ${sel} ${text}`);
  const b = w.getContentBounds();
  await moveTo(b.x + r[0], b.y + r[1]);
  await press();
}
// small copies go to the log too, where artifacts can't be downloaded
async function logPicture(name, img) {
  const data = img.resize({ width: Math.min(900, img.getSize().width) }).toJPEG(55).toString('base64');
  for (let i = 0; i < data.length; i += 4000) console.log(`PIC ${name} ${data.slice(i, i + 4000)}`);
}
let n = 0;
const shot = async (w, name) => fs.writeFileSync(path.join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`), (await w.webContents.capturePage()).toPNG());
// Nothing see-through or large may stay over the game: the lines and the panel cover a few percent of the screen.
const SCREEN = () => screen.getPrimaryDisplay().bounds;
const above = () => BaseWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible() && w.isAlwaysOnTop());
async function light() {
  const d = SCREEN(), all = above();
  const share = all.reduce((s, w) => s + w.getBounds().width * w.getBounds().height, 0) / (d.width * d.height);
  log('above the game:', all.map((w) => { const b = w.getBounds(); return `${b.width}x${b.height}@${b.x},${b.y}`; }).join(' '), `${(share * 100).toFixed(1)}% of the screen`);
  if (all.length !== 5 || share > 0.12) throw new Error('too much stays above the game');
  // the lines are really drawn, and thin
  const [src] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: d.width, height: d.height } });
  fs.writeFileSync(path.join(OUT, `${String(++n).padStart(2, '0')}-screen.png`), src.thumbnail.toPNG());
  const px = src.thumbnail.toBitmap(), W = src.thumbnail.getSize().width, k = W / d.width;
  for (const w of all.filter((x) => !(x instanceof BrowserWindow))) {
    // (Windows says it is up to 39 pixels high, but the rest is cut off)
    const b = w.getBounds(), flat = b.width > b.height;
    const red = (off) => { const x = flat ? b.x + b.width / 2 : b.x + off, y = flat ? b.y + off : b.y + b.height / 2; if (x >= d.width || y >= d.height) return false; const i = 4 * (Math.floor(y * k) * W + Math.floor(x * k)); return px[i + 2] > 180 && px[i] < 110; };
    if (!red(1)) throw new Error(`a line is not drawn: ${JSON.stringify(b)}`);
    if (red(6) || red(20)) throw new Error(`a line is too thick: ${JSON.stringify(b)}`);
  }
}
async function adjust(area) {
  const lines = () => JSON.stringify(above().filter((w) => !(w instanceof BrowserWindow)).map((w) => w.getBounds()));
  const was = lines();
  await click(area, '#ar-edit');
  const ed = await until('frame to adjust', () => page('area.html#edit'));
  await sleep(1200);
  await shot(ed, 'adjust');
  if (above().length !== 1) throw new Error('the panel stayed over the frame to adjust');
  const [x, y] = await js(ed, "(() => { const b = document.querySelector('#ar-move').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()");
  await moveTo(x, y);
  mouse('down');
  await sleep(200);
  for (let i = 1; i <= 4; i++) await moveTo(x - 5 * i, y + 5 * i);
  mouse('up');
  await sleep(400);
  await click(ed, '#ar-edit');
  await until('end of the adjustment', () => !page('area.html#edit'), 5000);
  await sleep(600);
  if (lines() === was) throw new Error('the area did not move');
  await light();
}
const stored = () => { const d = path.join(DATA, 'characters'); return fs.readdirSync(d).map((x) => JSON.parse(fs.readFileSync(path.join(d, x, 'character.json'), 'utf8')))[0]; };

app.on('web-contents-created', (_e, c) => c.on('console-message', (e) => log('page:', e.message)));
process.on('unhandledRejection', (e) => log('unhandled', e));

app.whenReady().then(async () => {
  let code = 1;
  try {
    await sleep(3000);
    const win = page('index.html');
    log('screen', JSON.stringify(screen.getPrimaryDisplay().bounds), 'x', screen.getPrimaryDisplay().scaleFactor);
    await js(win, "d4.charsSave({ name: 'Test', cls: 'sorcerer', stats: { intelligence: 100 } })");
    win.webContents.reload();
    await sleep(2500);
    await js(win, "document.querySelector('.tab[data-tab=chars]').click()");
    await sleep(500);
    const game = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, frame: false, show: false });
    await game.loadFile(path.join(__dirname, 'game.html'));
    await click(win, '.ch-overlay .switch');
    const ov = await until('overlay', () => page('overlay.html'));
    await sleep(1500);
    await js(ov, "for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'click']) addEventListener(t, (e) => console.log(t, e.target.tagName, e.target.className, e.target.textContent.slice(0, 20)), true)");
    game.showInactive();
    await sleep(500);
    if (process.platform !== 'win32') { ov.moveTop(); await sleep(500); } // no window manager under Xvfb
    // the window's controls, while the game is the active window
    if (process.platform === 'win32') game.focus();
    await sleep(500);
    const was = ov.getBounds();
    const bar = [was.x + 120, was.y + 20];
    await moveTo(...bar);
    mouse('down');
    await sleep(300);
    for (let i = 1; i <= 5; i++) await moveTo(bar[0] + 10 * i, bar[1] + 6 * i);
    mouse('up');
    await sleep(500);
    log('moved', JSON.stringify(was), JSON.stringify(ov.getBounds()));
    if (Math.abs(ov.getBounds().x - was.x - 50) > 3 || ov.getBounds().width !== was.width) throw new Error('the overlay did not follow the mouse');
    if (process.platform === 'win32' && !game.isFocused()) throw new Error('the game did not get the focus back');
    await click(ov, '#ov-clear');
    log('transparency', await js(ov, "document.querySelector('#ov-clear-v').textContent"));
    // the Timers tab counts down, and stops when folded
    const timers = () => js(ov, "document.querySelector('#ov-main').innerText");
    await click(ov, '#ov-tabs button', 'Timers');
    const t1 = await timers();
    if (await js(ov, "document.querySelectorAll('.ov-timer').length") !== 4) throw new Error('the timers are not shown');
    await sleep(1500);
    if (await timers() === t1) throw new Error('the timers do not move');
    await shot(ov, 'timers');
    await click(ov, '#ov-fold');
    await js(ov, "window.changes = 0; new MutationObserver((x) => { changes += x.length; }).observe(document.querySelector('#ov-main'), { subtree: true, childList: true, characterData: true }); 0");
    await sleep(2500);
    if (await js(ov, 'changes')) throw new Error('the timers still work while folded');
    await click(ov, '#ov-fold');
    if (process.platform === 'win32' && !game.isFocused()) throw new Error('the game did not get the focus back');
    await click(ov, '#ov-tabs button', 'Capture');
    for (const [button, key] of [['New capture', false], ['Update capture', true]]) {
      await click(ov, '.ov-big .btn', button);
      await click(ov, '.chip', 'Helm');
      const area = await until('area selector', () => page('area.html'));
      await sleep(1200);
      await light();
      if (!key) await adjust(area);
      await shot(area, 'area');
      if (key) await js(area, "document.querySelector('#ar-go').click()"); else await click(area, '#ar-go');
      await until('what was read', () => js(ov, "!!document.querySelector('.ov-main .row-end, .ov-main .ov-row .btn.primary')"));
      await sleep(500);
      await shot(ov, 'read');
      log('read:', (await js(ov, "document.querySelector('#ov-main').innerText")).replace(/\n+/g, ' | ').slice(0, 400));
      if (process.platform === 'win32') { game.focus(); await sleep(400); } // the player clicked in the game meanwhile
      const before = stored().updated;
      await click(ov, '.btn.primary', 'Save');
      await sleep(1000);
      await shot(ov, 'saved');
      log('after Save:', (await js(ov, "document.querySelector('#ov-main').innerText")).replace(/\n+/g, ' | ').slice(0, 200));
      const c = stored();
      if (!c.gear.helm || c.updated === before) throw new Error('Save did not store the item');
      log('stored:', c.gear.helm.name, c.gear.helm.itemPower, c.gear.helm.stats.length);
      const main = await js(win, "document.querySelector('.ch-row.on small').textContent");
      if (!main.includes('1')) throw new Error(`the Characters tab was not updated: ${main}`);
      if (process.platform === 'win32' && !game.isFocused()) throw new Error('the game did not get the focus back');
      if (await js(ov, "!!document.querySelector('.ov-row')")) throw new Error('the overlay did not go back to its first screen');
    }
    await click(ov, '#ov-close');
    await until('overlay closed', () => !page('overlay.html'), 5000);
    if (globalShortcut.isRegistered('F9')) throw new Error('F9 is still taken');
    log('PASSED');
    code = 0;
  } catch (e) {
    log('FAILED', e && e.message);
    try { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) { await shot(w, 'failed'); await logPicture(path.basename(w.webContents.getURL()), await w.webContents.capturePage()); }
      const [src] = await require('electron').desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1080 } });
      await logPicture('screen', src.thumbnail);
    } catch { /* the reason above is enough */ }
  }
  if (ps) ps.kill();
  app.exit(code);
});
