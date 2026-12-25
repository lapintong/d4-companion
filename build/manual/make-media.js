/*
 * Takes the pictures and films the short videos of the user manual, in the real app with the invented character of sample.js:
 *   npx electron build/manual/make-media.js en [name ...]      then the same with fr
 * Linux: put `xvfb-run -a -s "-screen 0 1920x1440x24"` in front, and --no-sandbox after electron when run as root. Needs ffmpeg.
 * Writes src/renderer/manual/<language>/<name>.webp and .mp4. Names: only those (all of them otherwise).
 * `compare` and `report` read a real guide on D4Builds, so they need the internet.
 */
const { app, BrowserWindow } = require('electron');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(process.argv.findIndex((a) => /make-media\.js$/.test(a)) + 1).filter((a) => !a.startsWith('--'));
const lang = args[0] === 'fr' ? 'fr' : 'en', only = args.slice(1);
const ROOT = path.join(__dirname, '../..');
const OUT = path.join(ROOT, 'src/renderer/manual', lang);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), `d4-manual-${lang}-`));
fs.mkdirSync(OUT, { recursive: true });

const S = require('./sample.js')(lang);
const tr = (k, v) => require('../../src/i18n.js').t(lang, k, v);
const FR = lang === 'fr';
const me = S.characters[0];
fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify(S.settings(lang, {
  charOrder: S.characters.map((c) => c.id), pit: { hotkeysEnabled: false, runs: [{ ms: 214370, at: S.AT, tier: '85' }, { ms: 241820, at: S.AT - 9e5, tier: '85' }, { ms: 198540, at: S.AT - 2e6, tier: '80' }] },
})));
for (const c of S.characters) { const d = path.join(DATA, 'characters', c.id); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'character.json'), JSON.stringify(c)); }
app.setPath('userData', DATA);
process.on('unhandledRejection', (e) => { console.error('FAILED', e); app.exit(1); });
require('../../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = 1280, H = 800, FPS = 12;
const want = (name) => !only.length || only.includes(name);

const TEXT = {
  drawing: FR ? 'Dessin : dans le jeu, l’aspect est différent' : 'Drawing: the game looks different',
  name: me.name.toUpperCase(), title: FR ? 'Sorcier' : 'Sorcerer',
  stats: ['strength', 'intelligence', 'willpower', 'dexterity', 'weaponDamage', 'toughness'].map((k) => [tr(`ch.st.${k}`), me.stats[k].toLocaleString(FR ? 'fr-FR' : 'en-US')]),
  rows: [], vendor: FR ? 'MARCHAND' : 'VENDOR', vendorName: FR ? 'Marchand de mystère' : 'Merchant of Mystery', stock: FR ? 'Nouvelle livraison de stock' : 'New Stock Delivery',
};
{
  const Sheet = require('../../src/sheetstats.js');
  for (const s of ['resist', 'offense']) { TEXT.rows.push([tr(`ss.s.${s}`), '']); for (const [k, r] of Object.entries(me.sheet.rows)) if (r.sec === s) TEXT.rows.push([Sheet.label(k, lang), `${r.v.toLocaleString(FR ? 'fr-FR' : 'en-US')}${r.pct ? '%' : ''}`]); }
}
const R = require('../../src/itemread.js');
const glove = me.gear.gloves;
const TIP = [glove.name, FR ? 'Gants légendaires ancestraux' : 'Ancestral Legendary Gloves', FR ? "900 de puissance d'objet" : '900 Item Power', ...glove.stats.map((s) => `${s.kind === 'base' ? '' : s.ga ? '★ ' : '◆ '}${R.statText(s, lang)}`)];

app.whenReady().then(async () => {
  await sleep(2500);
  const win = BrowserWindow.getAllWindows()[0];
  win.setMinimumSize(400, 300);
  const js = (code, w = win) => w.webContents.executeJavaScript(code, true).catch(() => { throw new Error(`page code failed: ${code.slice(0, 300)}`); });
  const q = JSON.stringify;
  const errors = [];
  win.webContents.on('console-message', (e) => { if (e.level === 'error' && !/ERR_|Failed to load/.test(e.message)) errors.push(e.message); });

  // ---- what every step needs ----
  await js(`window.T_ = (k, v) => D4App.T(k, v);
    window.card = (k) => [...document.querySelectorAll('.panel.active .card-plain, .panel.active .mn-item')].find((c) => { const h = c.querySelector('h3'); return h && h.offsetParent && h.textContent.includes(D4App.T(k)); });
    window.button = (k, root = document) => [...root.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.includes(D4App.T(k)));
    window.panelNow = () => document.querySelector('.panel.active');
    document.head.append(Object.assign(document.createElement('style'), { textContent: '.toast { animation: none !important; } .panel.active { animation: none !important; } ::-webkit-scrollbar { display: none; }' })); 0`);
  const size = async (w, h) => { win.setContentSize(w, h); await sleep(350); };
  const tab = async (id, sub) => { await js(`D4App.openTab(${q(id)}); 0`); if (sub !== undefined) { for (let i = 0; i < 40 && !(await js("!!document.querySelector('.cx-tab')")); i++) await sleep(150); await js(`document.querySelectorAll('.cx-tab')[${sub}].click(); 0`); } await sleep(500); await js('panelNow().scrollTop = 0'); };

  function encode(png, file) { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', '-', '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', file], { input: png }); if (r.status) throw new Error(String(r.stderr)); }
  /** Picture of an element (a piece of page code), at most `max` pixels high. */
  async function pic(name, code, { pad = 10, max = 900, w = win } = {}) {
    if (!want(name)) return;
    await js(`(${code}).scrollIntoView({ block: 'start' }); panelNow().scrollTop -= 12; 0`, w);
    await sleep(400);
    const r = await js(`(() => { const b = (${code}).getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()`, w);
    const x = Math.max(0, Math.floor(r[0] - pad)), y = Math.max(0, Math.floor(r[1] - pad));
    const [cw, ch] = win.getContentSize();
    const rect = { x, y, width: Math.min(cw - x, Math.ceil(r[2] + 2 * pad)), height: Math.min(ch - y, max, Math.ceil(r[3] + 2 * pad)) };
    encode((await win.webContents.capturePage(rect)).toPNG(), path.join(OUT, `${name}.webp`));
    console.log(lang, name, rect.width, rect.height);
  }

  // ---- drawings of the game ----
  const game = new BrowserWindow({ width: W, height: H, show: false, frame: false, useContentSize: true });
  await game.loadFile(path.join(__dirname, 'game.html'));
  game.showInactive();
  const draw = (o) => game.webContents.executeJavaScript(`draw(${q({ t: TEXT, ...o })})`);
  const gamePic = async (name, o) => { if (!want(name)) return; await draw(o); await sleep(150); encode((await game.webContents.capturePage()).toPNG(), path.join(OUT, `${name}.webp`)); console.log(lang, name); };
  await sleep(300);
  const p0 = W - 0.642 * H;
  await gamePic('game-char', { scene: 'char', frame: [p0 + 4, 4, 0.642 * H - 8, 0.62 * H] });
  const at = await draw({ scene: 'char', hover: 'gloves' });
  await gamePic('game-item', { scene: 'char', hover: 'gloves', tip: TIP, cursor: [at[0], at[1]], key: 'F9' });
  await gamePic('game-stats', { scene: 'stats', frame: [W - 1.0 * H, 0.08 * H, 0.35 * H, 0.82 * H] });
  await gamePic('game-skills', { scene: 'skills' });
  await gamePic('game-board', { scene: 'board', frame: [(W - 0.92 * H) / 2, 0.04 * H, 0.92 * H, 0.92 * H] });
  await gamePic('game-vendor', { scene: 'vendor', frame: [0.045 * H, 0.055 * H, 0.59 * H, 0.45 * H] });
  // the invented character's picture is the drawing too
  await draw({ scene: 'char', bare: true });
  await sleep(150);
  const jpeg = (img) => `data:image/jpeg;base64,${img.toJPEG(88).toString('base64')}`;
  const portrait = await game.webContents.capturePage({ x: Math.round(p0), y: 0, width: Math.round(0.642 * H), height: Math.round(0.62 * H) });
  await js(`d4.charsSave({ id: ${q(me.id)}, image: ${q(jpeg(portrait))} }).then(() => 0)`);
  await draw({ scene: 'char', hover: 'gloves', tip: TIP, bare: true });
  await sleep(150);
  const box = await game.webContents.executeJavaScript('(() => { const b = document.querySelector(".tip").getBoundingClientRect(); return { x: Math.floor(b.x), y: Math.floor(b.y), width: Math.ceil(b.width), height: Math.ceil(b.height) }; })()');
  const tipShot = jpeg((await game.webContents.capturePage(box)).resize({ width: box.width * 2 }));
  win.webContents.reload();
  await sleep(2500);
  await js(`window.card = (k) => [...document.querySelectorAll('.panel.active .card-plain')].find((c) => { const h = c.querySelector('h3'); return h && h.offsetParent && h.textContent.includes(D4App.T(k)); });
    window.button = (k, root = document) => [...root.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.includes(D4App.T(k)));
    window.panelNow = () => document.querySelector('.panel.active');
    document.head.append(Object.assign(document.createElement('style'), { textContent: '.panel.active { animation: none !important; } ::-webkit-scrollbar { display: none; }' })); 0`);

  // ---- pictures of the app ----
  await size(W, 1000);
  await pic('events', "document.querySelector('.events-layout')");
  await js("document.querySelector('#ct-new-custom').click(); const s = (i, v) => { const e = document.querySelector(i); e.value = v; }; s('#ct-name', D4App.lang() === 'fr' ? 'Réinitialisation hebdomadaire' : 'Weekly reset'); s('#ct-d', 7); s('#ct-h', 0); s('#ct-m', 0); s('#ct-repeat', [...document.querySelector('#ct-repeat').options].pop().value); 0");
  await pic('timer-custom', "document.querySelector('.ct.card-plain')");
  await js("document.querySelector('#ct-cancel').click(); 0");
  if (want('toolbox')) {
    await js("panelNow().scrollTop = 0; document.querySelector('#toolbox').dispatchEvent(new MouseEvent('mouseenter')); 0");
    await sleep(300);
    encode((await win.webContents.capturePage({ x: 0, y: 0, width: 900, height: 330 })).toPNG(), path.join(OUT, 'toolbox.webp'));
    await js("document.querySelector('#toolbox').classList.remove('open'); 0");
  }
  await tab('news');
  await js("document.querySelector('#hn-own').open = true; document.querySelector('#hn-add-text').value = '@example'; 0");
  await sleep(500);
  await pic('news-filters', "document.querySelector('.hn-box[data-id=filters]')", { pad: 0 });
  await pic('news-channels', "document.querySelector('.hn-box[data-id=channels]')", { pad: 0 });
  await tab('pit');
  await pic('pit', "document.querySelector('.pit-layout')");
  await tab('uniques');
  await js("[...document.querySelectorAll('#uq-classes button')].find((b) => b.textContent.trim() === D4App.T('uq.cls.sorcerer')).click(); 0");
  await pic('uniques', "document.querySelector('.uq-layout')", { max: 760 });
  await tab('tiers');
  await js("[...document.querySelectorAll('#st-classes button')].find((b) => b.textContent.trim() === D4App.T('uq.cls.sorcerer')).click(); 0");
  await pic('tiers', "document.querySelector('.st-layout')", { max: 860 });
  await tab('loot');
  await pic('loot', "document.querySelector('.lf-gen')", { max: 700 });
  await js("[...document.querySelectorAll('#lf-bclasses button')].find((b) => b.textContent.trim() === D4App.T('uq.cls.sorcerer')).click(); document.querySelector('#lf-blist button').click(); 0");
  await pic('loot-build', "document.querySelector('.lf-builds')", { max: 640 });
  await tab('naner');
  await pic('patch', "document.querySelector('.pn-layout > :nth-child(2)')", { max: 420 });
  await tab('settings');
  await pic('settings', "card('set.general')");
  await pic('hotkeys', "card('set.hotkeys')");
  await pic('refresh', "card('ref.title')");
  await pic('calibration', "card('set.calib')");
  await tab('chars', 0);
  await pic('character', "document.querySelector('.cx-tabs').closest('.card-plain') || card('ch.title')", { max: 760 });
  await pic('stats-report', "document.querySelector('#ch-sheet-report')");
  await pic('export', "card('ch.exp')", { max: 620 });
  await tab('chars', 2);
  await js("[...document.querySelectorAll('.cx-stepname')].slice(1, 2).forEach((b) => b.click()); 0");
  await sleep(400);
  if (want('paragon')) { await js("(() => { const b = document.querySelector('.cx-boardbox'); if (b) b.closest('.card-plain').id = 'shot-board'; })(); 0"); await pic('paragon', "document.querySelector('#shot-board')", { max: 980 }); }
  await tab('chars', 4);
  await pic('mercs', "card('cx.me.pick')");
  await tab('chars', 6);
  await pic('global', "card('cx.we.title')", { max: 820 });
  await pic('damage', "card('cx.dm.title')", { max: 760 });
  if (want('ponderated')) { await js("button('sw.go').click(); 0"); await sleep(600); await pic('ponderated', "card('sw.title')", { max: 860 }); }

  // ---- generated trees ----
  const generate = async (sub, key) => { await tab('chars', sub); await js(`(() => { const b = button(${q(key)}); if (b) b.click(); })(); 0`); await sleep(900); };
  if (want('skilltree')) { await generate(1, 'cx.st.go'); await js("(document.querySelector('.cx-port').closest('.card-plain')).id = 'shot-tree'; 0"); await pic('skilltree', "document.querySelector('#shot-tree')", { max: 860 }); }
  if (want('talisman')) { await generate(3, 'cx.ts.go'); await js("(document.querySelector('.cx-wheel').closest('.card-plain')).id = 'shot-tal'; 0"); await pic('talisman', "document.querySelector('#shot-tal')", { max: 860 }); }

  // ---- the comparison: reads one guide ----
  if (want('compare') || want('report')) {
    await tab('chars', 6);
    await js("(() => { const s = document.querySelector('.cx-compare select'); s.value = 'd4builds-ball-lightning-sorcerer-endgame'; s.dispatchEvent(new Event('change')); })(); 0");
    await sleep(300);
    await js("button('cx.cp.go', document.querySelector('.cx-compare')).click(); 0");
    for (const t = Date.now(); Date.now() - t < 150000 && !(await js("!!button('cx.rp.go')")); await sleep(1000));
    await pic('compare', "document.querySelector('.cx-compare')", { max: 900 });
    await js("button('cx.rp.go').click(); 0");
    await sleep(500);
    await js("(() => { const h = [...document.querySelectorAll('.cx-compare h3, .cx-compare h4')].find((x) => x.textContent.includes(T('cx.rp.title'))); (h ? h.parentElement : document.querySelector('.cx-compare')).id = 'shot-report'; function T(k) { return D4App.T(k); } })(); 0");
    await pic('report', "document.querySelector('#shot-report')", { max: 760 });
  }

  // ---- short videos ----
  await size(W, H);
  let ff = null, frames = 0, pointer = [W / 2, H * 0.7], poster = null;
  const CURSOR = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2l15 11-7 1 4 7-3 1.500-4-7-5 5z" fill="#fff" stroke="#000" stroke-width="1.300"/></svg>';
  const begin = async (name) => {
    ff = { name, p: spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, `${name}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] }) };
    frames = 0; poster = null;
    await js(`(() => { let c = document.querySelector('#film-cursor'); if (!c) { c = document.createElement('div'); c.id = 'film-cursor'; c.style.cssText = 'position:fixed;z-index:9999;pointer-events:none;filter:drop-shadow(0 2px 3px #000);line-height:0'; c.innerHTML = ${q(CURSOR)}; document.body.append(c); } c.hidden = false; document.querySelector('#toasts').replaceChildren(); })(); 0`);
    await point();
  };
  const point = () => js(`(() => { const c = document.querySelector('#film-cursor'); c.style.left = '${pointer[0] - 4}px'; c.style.top = '${pointer[1] - 2}px'; })(); 0`);
  async function frame(w = win, times = 1) {
    const jpg = (await w.webContents.capturePage()).resize({ width: W, height: H }).toJPEG(92);
    for (let i = 0; i < times; i++) { ff.p.stdin.write(jpg); frames++; }
  }
  const hold = async (s, w = win) => { for (let i = 0; i < Math.max(1, Math.round(s * 3)); i++) { await frame(w, FPS / 3); await sleep(60); } };
  const keep = async (w = win) => { poster = (await w.webContents.capturePage()).toPNG(); };
  const end = async () => {
    ff.p.stdin.end();
    const code = await new Promise((r) => ff.p.on('close', r));
    if (code) throw new Error('ffmpeg');
    encode(poster, path.join(OUT, `${ff.name}.webp`));
    await js("document.querySelector('#film-cursor').hidden = true; 0");
    console.log(lang, ff.name, `${(frames / FPS).toFixed(1)} s`, `${Math.round(fs.statSync(path.join(OUT, `${ff.name}.mp4`)).size / 1024)} KB`);
  };
  const ease = (t) => t * t * (3 - 2 * t);
  async function glide(x, y, s = 0.8) { // the mouse goes there
    const from = [...pointer], n = Math.round(s * FPS);
    for (let i = 1; i <= n; i++) { const k = ease(i / n); pointer = [from[0] + (x - from[0]) * k, from[1] + (y - from[1]) * k]; win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(pointer[0]), y: Math.round(pointer[1]) }); await point(); await frame(); }
  }
  const press = async (button = 'left') => { const [x, y] = pointer.map(Math.round); win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button, clickCount: 1 }); win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button, clickCount: 1 }); await sleep(120); };
  const middle = (code) => js(`(() => { const b = (${code}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  const clickOn = async (code, s) => { const [x, y] = await middle(code); await glide(x, y, s); await hold(0.35); await press(); };

  // `gear` leaves its character in the middle of a capture and `help` shows the poster of `gear`: keep this order
  if (want('alert')) {
    await tab('events');
    await js("document.querySelector('.events-layout').scrollIntoView({ block: 'start' }); panelNow().scrollTop -= 50; 0");
    pointer = [900, 700];
    await begin('alert');
    await hold(0.8);
    const legion = "[...document.querySelectorAll('.ecard')].find((c) => c.offsetParent && c.textContent.includes(D4App.T('ev.legion.name')))";
    await clickOn(`(${legion}).querySelector('.bell, [title]')`);
    await hold(0.8);
    await clickOn(`(${legion}).querySelector('[data-m="10"]')`, 0.6);
    await hold(1);
    await keep();
    await glide(760, 640, 0.6);
    const name = tr('ev.legion.name');
    win.webContents.send('alert', { id: 'legion', kind: 'lead', title: tr('notify.leadTitle', { name, mins: 10 }), body: tr('ev.legion.sub') });
    await sleep(350);
    await hold(3);
    await end();
  }
  if (want('paragon-tree')) {
    await generate(2, 'cx.pt.go');
    await js("document.querySelector('.cx-port').parentElement.querySelector('.cx-tools').scrollIntoView({ block: 'start' }); panelNow().scrollTop -= 14; 0");
    pointer = [400, 200];
    const [cx, cy] = await middle("document.querySelector('.cx-port')");
    await begin('paragon-tree');
    await hold(1);
    await keep();
    await glide(cx, cy, 0.8);
    for (let i = 0; i < 9; i++) { win.webContents.sendInputEvent({ type: 'mouseWheel', x: Math.round(cx), y: Math.round(cy), deltaX: 0, deltaY: 60, canScroll: true }); await sleep(70); await frame(); await frame(); }
    await hold(0.8);
    const b = pointer.map(Math.round);
    win.webContents.sendInputEvent({ type: 'mouseDown', x: b[0], y: b[1], button: 'left', clickCount: 1 });
    for (let i = 1; i <= 16; i++) { const k = ease(i / 16); pointer = [b[0] - 190 * k, b[1] + 130 * k]; win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(pointer[0]), y: Math.round(pointer[1]), button: 'left', modifiers: ['leftButtonDown'] }); await point(); await sleep(30); await frame(); }
    win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(pointer[0]), y: Math.round(pointer[1]), button: 'left', clickCount: 1 });
    await hold(0.8);
    // a node not taken yet: the way to it lights up, then the click buys it
    const node = `[...document.querySelectorAll('.cx-port .cx-cell:not(.on)')].map((c) => { const b = c.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }).sort((a, b) => Math.hypot(a[0] - ${cx + 200}, a[1] - ${cy - 60}) - Math.hypot(b[0] - ${cx + 200}, b[1] - ${cy - 60}))[0]`;
    await glide(...await js(node), 0.7);
    await hold(0.9);
    await press();
    await sleep(300);
    await hold(1.6);
    await clickOn("[...document.querySelectorAll('button')].find((b) => b.offsetParent && b.title.startsWith(D4App.T('cx.pt.undo')))", 0.8);
    await hold(1.2);
    await end();
  }
  if (want('gear')) {
    // the piece is missing, so that the app asks for it
    await js(`d4.charsSetItem(${q(me.id)}, 'gloves', null).then(() => 0)`);
    await js("document.querySelector('[data-tab=chars]').click(); button('ch.open').click(); 0");
    await sleep(600);
    await js("(async () => { const l = await d4.charsList(); return l.length; })()");
    await js("document.querySelectorAll('.cx-tab')[0].click(); 0");
    win.webContents.reload(); await sleep(2500);
    await js(`window.button = (k, root = document) => [...root.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.includes(D4App.T(k))); window.panelNow = () => document.querySelector('.panel.active');
      window.card = (k) => [...document.querySelectorAll('.panel.active .card-plain')].find((c) => { const h = c.querySelector('h3'); return h && h.offsetParent && h.textContent.includes(D4App.T(k)); });
      document.head.append(Object.assign(document.createElement('style'), { textContent: '.panel.active { animation: none !important; } ::-webkit-scrollbar { display: none; }' })); 0`);
    await tab('chars', 0);
    await js("card('ch.title').nextElementSibling; panelNow().scrollTop = 250; 0");
    pointer = [640, 640];
    await begin('gear');
    await hold(0.8);
    await clickOn("button('ch.view.continue')");
    await sleep(300);
    await js("card('ch.step2').scrollIntoView({ block: 'center' }); 0");
    await hold(3);
    // in the game
    const [gx, gy] = at, key = { key: 'F9' };
    for (let i = 0; i <= 14; i++) { const k = ease(i / 14); await draw({ scene: 'char', cursor: [380 + (gx - 380) * k, 560 + (gy - 560) * k], hover: i === 14 ? 'gloves' : null }); await frame(game); }
    await draw({ scene: 'char', hover: 'gloves', tip: TIP, cursor: at }); await hold(1.4, game);
    await draw({ scene: 'char', hover: 'gloves', tip: TIP, cursor: at, ...key }); await hold(0.8, game);
    await draw({ scene: 'char', hover: 'gloves', tip: TIP, cursor: at, ...key, down: true }); await hold(0.4, game);
    for (const f of [0.7, 0.35, 0.1]) { await draw({ scene: 'char', hover: 'gloves', tip: TIP, cursor: at, ...key, flash: f }); await frame(game); }
    await draw({ scene: 'char', hover: 'gloves', tip: TIP, cursor: at }); await hold(0.4, game);
    // what was read
    win.webContents.send('chars:result', { kind: 'item', item: { ...glove, truncated: false }, image: tipShot, point: { x: 0.386, y: 0.465 } });
    await sleep(600);
    await js("document.querySelector('#toasts').replaceChildren(); card('ch.step2').scrollIntoView({ block: 'center' }); 0");
    await hold(3);
    await keep();
    await clickOn("[...document.querySelectorAll('.ch-step .btn.primary')].pop()", 1);
    await sleep(500);
    await js("panelNow().scrollTop = 0; 0");
    await hold(1.6);
    await end();
  }
  if (want('help')) {
    await tab('events');
    pointer = [500, 500];
    await begin('help');
    await hold(0.6);
    await clickOn("document.querySelector('.hb-field')", 0.9);
    await hold(1);
    for (const c of FR ? 'capturer mes gants' : 'capture my gloves') { win.webContents.sendInputEvent({ type: 'char', keyCode: c }); await sleep(110); await frame(); }
    await sleep(2000); // the player's own loading ring fades out
    await hold(2);
    await keep();
    await js("document.querySelector('#hb-panel').scrollTop = 0; 0");
    const [x, y] = await middle("document.querySelector('.hb-answer')");
    await glide(x, Math.min(y, 560), 0.6);
    const far = await js("(() => { const p = document.querySelector('#hb-panel'); return p.scrollHeight - p.clientHeight; })()");
    for (let i = 1; i <= 36; i++) { await js(`document.querySelector('#hb-panel').scrollTop = ${far * ease(i / 36)}; 0`); await frame(); }
    await hold(0.8);
    await clickOn("button('hb.read')", 0.6);
    await sleep(2000);
    await hold(2);
    await end();
    await js("document.querySelector('.tab-gear').click(); 0");
  }
  if (want('overlay')) {
    // the overlay's own windows, driven for real, then pasted over the drawing of the game
    await js(`d4.charsSetItem(${q(me.id)}, 'gloves', null).then(() => 0)`);
    await js(`d4.overlayOpen(${q(me.id)}).then(() => 0)`);
    const page = async (name) => { for (let i = 0; i < 60; i++) { const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes(name)); if (w) { await sleep(900); return w; } await sleep(150); } throw new Error(name); };
    const ov = await page('overlay.html');
    const snap = async (w) => { const s = w.getContentSize(); return { src: (await w.webContents.capturePage()).toDataURL(), w: s[0], h: s[1] }; };
    const spot = (w, sel, text) => w.webContents.executeJavaScript(`(() => { const e = [...document.querySelectorAll(${q(sel)})].find((x) => x.offsetParent && x.textContent.includes(${q(text)})); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    const tap = (w, sel, text) => w.webContents.executeJavaScript(`[...document.querySelectorAll(${q(sel)})].find((x) => x.offsetParent && x.textContent.includes(${q(text)})).click(); 0`);
    const s1 = await snap(ov), p1 = await spot(ov, '.ov-big .btn', tr('ov.new'));
    await tap(ov, '.ov-big .btn', tr('ov.new')); await sleep(400);
    const s2 = await snap(ov), p2 = await spot(ov, '.chip', tr('ch.s.gloves'));
    await tap(ov, '.chip', tr('ch.s.gloves'));
    const ar = await page('area.html'), s3 = await snap(ar), p3 = await spot(ar, '#ar-go', '');
    await js('d4.areaCancel(); 0');
    await ar.webContents.executeJavaScript('d4.areaCancel(); 0').catch(() => {});
    await sleep(500);
    ov.webContents.send('overlay:result', { target: { id: 'gear:gloves', kind: 'item', slot: 'gloves', group: 'gear' }, res: { kind: 'item', item: { ...glove, truncated: false }, image: tipShot } });
    await sleep(700);
    const s4 = await snap(ov);
    const X = 50, Y = 90, put = (s) => [{ src: s.src, x: X, y: Y, w: s.w }];
    const u = require('../../src/capturetargets.js').area('item', W / H), fr = [u.x * W, u.y * H, u.w * W, u.h * H];
    let c = [560, 640];
    const to = async (x, y, base, n = 11) => { const f = c; for (let i = 1; i <= n; i++) { const k = ease(i / n); c = [f[0] + (x - f[0]) * k, f[1] + (y - f[1]) * k]; await draw({ scene: 'char', cursor: c, ...base }); await sleep(20); await frame(game); } };
    const still = async (base, s) => { await draw({ scene: 'char', cursor: c, ...base }); await sleep(80); await hold(s, game); };
    await begin('overlay');
    await still({ pasted: put(s1) }, 1);
    await to(X + p1[0], Y + p1[1], { pasted: put(s1) }); await still({ pasted: put(s1) }, 0.6);
    await still({ pasted: put(s2) }, 0.9);
    await keep(game);
    await to(X + p2[0], Y + p2[1], { pasted: put(s2) }); await still({ pasted: put(s2) }, 0.6);
    const ax = Math.max(18, fr[0] - s3.w - 18), area = { frame: fr, pasted: [{ src: s3.src, x: ax, y: 90, w: s3.w }] };
    await still(area, 1.4);
    await to(ax + p3[0], 90 + p3[1], area); await still(area, 0.5);
    await to(at[0], at[1], area, 14);
    const over = { ...area, hover: 'gloves', tip: TIP };
    await still(over, 1.6);
    for (const f of [0.7, 0.35, 0.1]) { await draw({ scene: 'char', hover: 'gloves', tip: TIP, cursor: c, flash: f }); await frame(game); }
    await still({ hover: 'gloves', tip: TIP }, 0.4);
    await still({ pasted: put(s4) }, 2.6);
    await end();
  }
  if (want('overlay-timers')) {
    const at = Date.now();
    await js(`d4.setSettings({ timers: ${q([
      { id: 'tv', kind: 'vendor', name: TEXT.vendorName, location: '', durationMs: 36e5 * 4, endsAt: at + 5025e3, repeatMs: 0, alert: true, lead: 5 },
      { id: 'tw', kind: 'custom', name: FR ? 'Réinitialisation hebdomadaire' : 'Weekly reset', location: '', durationMs: 6048e5, endsAt: at + 2e8, repeatMs: 6048e5, alert: true, lead: 5 },
    ])} }).then(() => d4.overlayOpen(${q(me.id)})).then(() => 0)`);
    await sleep(1500);
    const ov = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && x.webContents.getURL().includes('overlay.html'));
    await js("document.querySelector('#ov-tabs [data-tab=timers]').click(); 0", ov);
    await sleep(500);
    encode((await ov.webContents.capturePage()).toPNG(), path.join(OUT, 'overlay-timers.webp'));
  }
  if (errors.length) console.log(lang, 'page errors:', errors);
  fs.rmSync(DATA, { recursive: true, force: true });
  app.exit(0);
});
