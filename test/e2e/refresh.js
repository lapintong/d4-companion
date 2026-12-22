/*
 * Runs the real "Refresh website data" button in the app and checks that the player's characters and favourites are untouched.
 *   npx electron test/e2e/refresh.js <empty folder for the test's own user data> [folder where the pages read are kept]
 * Needs the internet and takes a few minutes. The app's window stays hidden. Prints one JSON line.
 */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = process.argv.slice(process.argv.findIndex((a) => /refresh\.js$/.test(a)) + 1).filter((a) => !a.startsWith('--'));
const data = path.resolve(args[0]);
if (args[1]) { process.env.D4_REF_DEBUG = path.resolve(args[1]); fs.mkdirSync(process.env.D4_REF_DEBUG, { recursive: true }); }
fs.mkdirSync(data, { recursive: true });
app.setPath('userData', data);
// no hotkey, no alert: the player may be in game
fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ language: 'fr', closeToTray: false, updates: { checkOnStart: false }, pit: { hotkeysEnabled: false }, events: { worldboss: { alert: false } } }));
app.on('browser-window-created', (_e, w) => { w.show = () => {}; });
require('../../main.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function sums(dir) {
  const out = {};
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else out[path.relative(dir, p)] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); } };
  walk(dir);
  return JSON.stringify(out);
}
app.whenReady().then(async () => {
  const out = {};
  try {
    await wait(4000);
    const w = BrowserWindow.getAllWindows()[0];
    const js = (s) => w.webContents.executeJavaScript(s);
    out.log = [];
    w.webContents.on('console-message', (e) => { if (/not re|French|failed|Error/.test(e.message)) out.log.push(e.message.slice(0, 1500)); });
    await js(`(async () => { const c = await d4.charsSave({ name: 'Test', cls: 'sorcerer' }); await d4.charsSetItem(c.id, 'helm', { name: 'Harlequin Crest', stats: [] }, null, 'item'); localStorage.setItem('d4.tierFavs', JSON.stringify({ x: D4Tiers.BUILDS[3] })); })()`);
    const chars = path.join(data, 'characters');
    const before = sums(chars), settings = fs.readFileSync(path.join(data, 'settings.json'), 'utf8');
    const favs = await js("localStorage.getItem('d4.tierFavs')");
    const t = Date.now();
    await js("document.querySelector('#btn-ref').click()");
    do await wait(2000); while (Date.now() - t < 600000 && await js("document.querySelector('#btn-ref').disabled"));
    out.seconds = Math.round((Date.now() - t) / 1000);
    out.lines = (await js("[...document.querySelectorAll('#ref-list li, #ref-msg')].map((x) => [...(x.children.length ? x.children : [x])].map((c) => c.textContent).join(' : ')).join('\\n')")).split('\n');
    out.charactersSame = before === sums(chars) && before !== '{}';
    out.settingsSame = settings === fs.readFileSync(path.join(data, 'settings.json'), 'utf8');
    out.favouritesSame = favs === await js("localStorage.getItem('d4.tierFavs')");
  } catch (e) { out.error = String(e && e.stack || e); }
  fs.writeFileSync(path.join(data, 'result.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
  app.exit(out.error || !out.charactersSame || !out.favouritesSame ? 1 : 0);
});
