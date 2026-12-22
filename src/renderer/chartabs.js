/* global D4App, D4Chars, D4Targets, D4Look, D4ItemRead, D4TreeDb, D4Charms, D4Build, D4Tiers, D4Uniques */
// Characters tab, subtabs 2 to 7: skills, Paragon, talisman, mercenaries, season and global stats.
(() => {
  'use strict';
  const R = D4ItemRead, Db = D4TreeDb, B = D4Build, Charms = D4Charms, TL = D4Tiers;
  const Targets = D4Targets, Look = D4Look;
  const api = window.d4;
  const { T, toast, chime, statText, lang, openTab } = D4App;
  const { el, btn, nf } = D4Chars;
  const $ = (sel, root = document) => root.querySelector(sel);
  const box = $('#cx-main'), pop = $('#ch-pop'), sheet = $('#ch-main'), panel = $('#tab-chars');
  const SUBS = ['chars', 'skills', 'paragon', 'charms', 'mercs', 'season', 'global'];
  const GROUPS = ['core', 'offense', 'defense', 'skills', 'other'];
  const fr = () => lang() === 'fr';
  const L = (t) => (Array.isArray(t) ? t[fr() ? 1 : 0] || t[0] : t || '');
  const num = (v) => nf(v);
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const sigOf = B.sigOf;

  let sub = 'chars';
  let waiting = null; // { kind, which, done } capture under way
  let key = null;
  let char = null;

  // ---- subtabs: they belong to the open character ----
  function go(id) {
    api.charsCancel();
    waiting = null;
    pop.hidden = true;
    sub = id;
    const y = panel.scrollTop;
    if (id === 'chars') D4Chars.rearm();
    render();
    panel.scrollTop = y;
  }
  const tabs = () => el('nav', { class: 'cx-tabs', role: 'tablist' }, SUBS.map((s) => el('button', { type: 'button', role: 'tab', class: `cx-tab${s === sub ? ' on' : ''}`, 'aria-selected': String(s === sub), on: { click: () => go(s) } }, T(`cx.tab.${s}`), badge(s))));
  // how much of each subtab has been captured
  function badge(s) {
    const c = D4Chars.char(), of = { chars: ['char', 'gear'], skills: ['skills'], paragon: ['paragon'], charms: ['charms'], mercs: ['mercs'], season: ['season'] }[s];
    if (!c || !of) return null;
    const p = Targets.progress(c);
    const [n, all] = of.filter((k) => p[k]).reduce((a, k) => [a[0] + p[k][0], a[1] + p[k][1]], [0, 0]);
    return all ? el('small', { class: n === all ? 'all' : '' }, n === all ? '✓' : `${n}/${all}`) : null;
  }
  function render() {
    sheet.hidden = sub !== 'chars';
    box.hidden = sub === 'chars';
    if (sub === 'chars') { box.replaceChildren(); return; }
    char = D4Chars.char();
    const views = { skills: viewSkills, paragon: viewParagon, charms: viewCharms, mercs: viewMercs, season: viewSeason, global: viewGlobal };
    const y = panel.scrollTop;
    box.replaceChildren(el('div', { class: 'card-plain' }, D4Chars.head()), ...views[sub]().flat().filter(Boolean));
    panel.scrollTop = y;
    keyLines();
  }
  let state = {}; // what is open in the current subtabs, for the current character

  async function save(part, value, shot) {
    const c = await api.charsSavePart(char.id, part, value, shot);
    if (!c || c.error) { toast(T('ch.err.save'), '', '#ff7b7b'); return false; }
    char = c;
    D4Chars.setChar(c);
    if (shot) { const p = await api.charsPictures(c.id); if (p && !p.error) D4Chars.pics().shots = p.shots; }
    return true;
  }
  const shotsOf = (key) => (char.shots || {})[key] || [];
  const picsOf = (key) => (D4Chars.pics().shots || {})[key] || [];

  // ---- the guide: what has been captured, what is missing, and every picture kept ----
  /** steps: [{ name, done, part: share seen (0..1), pics: [src], on, click }] */
  function guide(title, steps, hint, ...more) {
    const left = steps.filter((x) => !x.done).length;
    return el('div', { class: 'card-plain cx-guide' }, el('div', { class: 'row-between' }, el('h3', {}, title), el('b', { class: left ? 'cx-left' : 'cx-all' }, left ? T('cx.gu.count', { n: steps.length - left, total: steps.length }) : `✓ ${T('cx.gu.done')}`)),
      hint ? el('p', { class: 'hint' }, hint) : null,
      el('div', { class: 'cx-steps' }, steps.map((x) => el('div', { class: `cx-step${x.done ? ' done' : x.part ? ' some' : ''}${x.on ? ' on' : ''}` },
        el('button', { type: 'button', class: 'cx-stepname', disabled: !x.click, on: { click: () => x.click() } }, `${x.done ? '✓' : x.part ? '◐' : '○'} ${x.name}`, x.part && !x.done ? el('small', {}, x.note ? T('cx.gu.glyph') : `${Math.round(x.part * 100)}%`) : null),
        el('div', { class: 'cx-thumbs' }, x.pics.length ? x.pics.map((src) => el('button', { type: 'button', class: 'cx-thumb', title: T('cx.gu.zoom'), 'aria-label': T('cx.gu.zoom'), on: { click: () => zoom(src) } }, el('img', { src, alt: x.name }))) : el('span', { class: 'cx-nopic' }, T(x.done ? 'cx.gu.noPic' : 'cx.gu.missing')))))), more);
  }
  function zoom(src) {
    const back = el('div', { class: 'modal cx-zoom', role: 'dialog', tabIndex: -1 }, el('img', { src, alt: '' }));
    const key = (e) => { if (e.key === 'Escape') shut(); };
    const shut = () => { back.remove(); document.removeEventListener('keydown', key); };
    back.addEventListener('click', shut);
    document.addEventListener('keydown', key);
    document.body.append(back);
  }

  // ---- capture ----
  function keyLines() { for (const e of box.querySelectorAll('[data-cx-key]')) { e.hidden = !key; e.textContent = T(e.dataset.cxKey, { key: key || '' }); } }
  async function arm(kind, which, rest, done) {
    waiting = { kind, which, rest, done };
    key = await api.charsWait(kind, false, null, !!rest, which);
    keyLines();
  }
  async function captureIn5(kind, which, rest, done, hint) {
    waiting = { kind, which, rest, done };
    onResult(await D4Chars.countdown(hint, () => api.charsCapture(kind, !!rest, which)));
  }
  function onResult(res) {
    if (!res || !waiting || res.kind !== waiting.kind) return;
    D4Chars.closeWait();
    const w = waiting;
    waiting = null;
    openTab('chars');
    if (res.error) { toast(T('toast.captureFailed'), res.error === 'tree' ? T('cx.err.class') : res.error, '#ff7b7b'); arm(w.kind, w.which, w.rest, w.done); return; }
    chime();
    w.done(res);
  }
  api.onCharsResult(onResult);

  /** The card with the steps in the game, the key and the button. */
  function captureCard({ title, steps, kind, which, rest, done, go: goText, hint, cancel, extra }) {
    arm(kind, which, rest, done);
    return el('div', { class: 'card-plain ch-step cx-cap' }, title ? el('h3', {}, title) : null, extra || null,
      el('ol', { class: 'vt-steps' }, steps.map((s) => el('li', {}, s))),
      el('p', { class: 'hint', 'data-cx-key': 'ch.hotkey', hidden: true }),
      el('div', { class: 'row-end' }, cancel ? btn('small ghost', T('ch.cancel'), () => { api.charsCancel(); waiting = null; cancel(); }) : null,
        btn('primary', goText, () => captureIn5(kind, which, rest, done, hint))));
  }

  // ---- hover text ----
  function tip(e, fill, cls = '') {
    const at = (x, y) => {
      const pad = 12;
      pop.style.left = `${x + 20 + pop.offsetWidth > innerWidth - pad ? Math.max(pad, x - pop.offsetWidth - 20) : x + 20}px`;
      pop.style.top = `${Math.max(pad, Math.min(y + 14, innerHeight - pop.offsetHeight - pad))}px`;
    };
    const open = (x, y) => { pop.className = `uq-pop ch-pop ${cls}`; pop.replaceChildren(...fill().filter(Boolean)); pop.hidden = false; at(x, y); };
    e.addEventListener('pointerenter', (ev) => open(ev.clientX, ev.clientY));
    e.addEventListener('pointermove', (ev) => at(ev.clientX, ev.clientY));
    e.addEventListener('focus', () => { if (e.matches(':focus-visible')) { const r = e.getBoundingClientRect(); open(r.right, r.top); } });
    e.addEventListener('pointerleave', () => { pop.hidden = true; });
    e.addEventListener('blur', () => { pop.hidden = true; });
  }
  const lines = (text) => String(text || '').split('\n').map((x) => x.replace(/^[\s•]+/, '')).filter(Boolean).map((l) => statText('ch-stat', l));

  // ---- recaps ----
  function labelOf(t) {
    const s = L(t);
    const m = /^(slot|charm):(\w+)$/.exec(s);
    return m ? T(m[1] === 'slot' ? `ch.s.${m[2]}` : `cx.c.${m[2]}`) : s;
  }
  const rowText = (r) => R.fill(L(r.text), [r.v, ...(r.rest || [])], lang());
  function rowsBox(rows) {
    return el('div', { class: 'ch-totals' }, GROUPS.map((g) => {
      const mine = rows.filter((r) => r.group === g);
      return mine.length ? el('section', {}, el('h4', {}, T(`ch.g.${g}`)), mine.map((r) => el('div', { class: 'ch-total' }, statText('ch-stat', rowText(r)),
        el('small', {}, r.parts.map((p) => `${labelOf(p.label)} ${num(B.round(p.v))}`).join(r.mult ? ' × ' : ' + '))))) : null;
    }));
  }
  function effectsBox(effects, opt = {}) {
    if (!effects.length) return null;
    const list = el('div', { class: 'cx-effects' }, effects.map((e) => el('div', { class: `cx-effect t-${e.type}` },
      el('b', {}, e.of ? `${L(e.of)} · ${L(e.name)}` : L(e.name), e.rank && e.max > 1 ? el('i', {}, ` ${e.rank}/${e.max}`) : null, e.board ? el('i', {}, ` ${L(e.board)}`) : null), ...lines(L(e.text)))));
    return opt.fold ? el('details', { class: 'cx-fold' }, el('summary', {}, T('cx.effects', { n: effects.length })), list) : [el('h4', {}, T('cx.effects', { n: effects.length })), list];
  }
  function recapCard(title, res, empty, hint) {
    return el('div', { class: 'card-plain cx-recap' }, el('h3', {}, title),
      res.rows.length || res.effects.length ? [el('p', { class: 'hint' }, hint || T('cx.recapHint')), res.rows.length ? rowsBox(res.rows) : el('p', { class: 'hint' }, T('cx.recapNoSum')), effectsBox(res.effects)] : el('p', { class: 'hint' }, empty));
  }

  // ---- node trees (skills, mercenaries, season) ----
  const NS = 'http://www.w3.org/2000/svg';
  function svg(tag, props = {}, ...kids) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(props)) if (v != null && v !== false) e.setAttribute(k, v);
    e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
    return e;
  }
  const nodeText = (n, rank) => L(n.ranks ? n.ranks[Math.max(0, Math.min(rank, n.ranks.length) - 1)] : n.d);
  /** opt: { kind, kx, ky: screen units per game unit, up: y goes up, size, shots, pics, change(picks) } */
  function treeView(tree, picks, opt) {
    const { kx, ky } = opt;
    const P = tree.nodes.map((n) => [n.x * kx, n.y * ky * (opt.up ? -1 : 1)]);
    const pad = 80 * opt.size;
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad;
    const big = Targets.bigMods(tree);
    const S = opt.kind === 'skills' ? { skill: 32, mod: 15 } : opt.kind === 'merc' ? { skill: 46, pass: 38 } : { pass: 40 };
    const nodes = tree.nodes.map((n, i) => {
      if (!n.n) return null;
      const r = (big.has(i) ? 21 : S[n.t]) * opt.size, [x, y] = P[i];
      const rank = picks[i] || 0;
      const shape = n.t === 'skill' ? svg('rect', { x: x - r, y: y - r, width: 2 * r, height: 2 * r }) : big.has(i) || (opt.kind === 'season' && n.m === 3) ? svg('rect', { x: x - r * 0.72, y: y - r * 0.72, width: r * 1.44, height: r * 1.44, transform: `rotate(45 ${x} ${y})` }) : svg('circle', { cx: x, cy: y, r });
      const g = svg('g', { class: `cx-n t-${n.t}${rank ? ' on' : ''}`, tabindex: 0, role: 'button', 'aria-pressed': String(!!rank), 'aria-label': `${L(n.n)}${n.m > 1 ? ` ${rank}/${n.m}` : ''}` }, shape);
      const set = (to) => {
        const next = { ...picks };
        if (to > 0) { next[i] = Math.min(to, n.t === 'skill' ? 60 : n.m); if (n.g !== undefined) tree.nodes.forEach((o, k) => { if (k !== i && o.g === n.g) delete next[k]; }); } else delete next[i];
        opt.change(next);
      };
      g.addEventListener('click', () => set(rank && (n.m || 1) === 1 ? 0 : rank >= n.m ? (n.t === 'skill' ? rank : 0) : rank + 1));
      g.addEventListener('contextmenu', (ev) => { ev.preventDefault(); set(rank - 1); });
      g.addEventListener('keydown', (ev) => { if (['Enter', ' ', '+'].includes(ev.key)) { ev.preventDefault(); set(rank && n.m === 1 ? 0 : rank + 1); } if (['-', 'Delete', 'Backspace'].includes(ev.key)) { ev.preventDefault(); set(rank - 1); } });
      tip(g, () => {
        const of = n.t === 'mod' && tree.nodes.find((o) => o.t === 'skill' && o.p === n.p);
        return [el('div', { class: 'uq-pop-label' }, of ? L(of.n) : T(`cx.kind.${n.t}`)), el('div', { class: 'ch-name' }, L(n.n)), n.m > 1 ? el('div', { class: 'uq-pop-type' }, T('cx.rank', { n: rank, max: n.m })) : null, ...lines(nodeText(n, rank || 1))];
      });
      return g;
    });
    const s = svg('svg', { viewBox: `${x0} ${y0} ${w} ${h}`, class: 'cx-tree' }, nodes);
    const draw = el('div', { class: `cx-draw${opt.fit ? ' fit' : ''}` });
    draw.style.width = `${w}px`;
    draw.style.aspectRatio = `${w} / ${h}`;
    draw.append(s);
    Look.open(opt.shots, opt.pics).then((shots) => draw.prepend(Look.tree(tree, P.map(([x, y]) => [x - x0, y - y0]), picks, { kind: opt.kind, w, h, unit: opt.size, shots, big, names: (n) => L(n.n) })));
    const view = el('div', { class: 'cx-treebox' });
    view.append(draw);
    const first = Object.keys(picks).map(Number).filter((i) => P[i]);
    setTimeout(() => {
      if (opt.at) { view.scrollTop = opt.at[0]; view.scrollLeft = opt.at[1]; } else {
        const cy = first.length ? Math.min(...first.map((i) => P[i][1])) - y0 - 80 : -y0 - view.clientHeight / 2;
        view.scrollTop = cy;
        const cx = first.length ? first.reduce((t, i) => t + P[i][0], 0) / first.length - x0 : w / 2;
        view.scrollLeft = cx - view.clientWidth / 2;
      }
    }, 0);
    view.addEventListener('scroll', () => opt.scrolled && opt.scrolled([view.scrollTop, view.scrollLeft]));
    return view;
  }

  /** A tree subtab: capture first when it is empty, then the simulator and what it gives. */
  function treePart({ id, tree, saved, kind, which, store, view, text }) { // id: also the key of its pictures
    const st = (state[id] = state[id] || {});
    const old = saved && saved.for !== sigOf(tree) && Object.keys(saved.picks || {}).length;
    const cur = saved && !old ? saved : { picks: {}, seen: [] };
    const empty = !Object.keys(cur.picks).length;
    const tall = kind === 'skills';
    const put = async (picks, seen, more, shot) => {
      if (!(await store({ for: sigOf(tree), picks, seen: seen || cur.seen }, shot))) return;
      Object.assign(st, { open: false }, more || {});
      render();
    };
    const got = (res) => {
      if (!res.found) { st.miss = res.image; st.open = true; render(); return; }
      // what this picture shows replaces what was known about those nodes; the rest of the tree is kept
      const { picks, seen } = Targets.mergeTree(tree, cur, res, st.fresh);
      const shot = { key: id, image: res.image, map: res.map, seen: res.seen, fresh: st.fresh };
      st.fresh = false;
      toast(T('cx.got'), T('cx.gotN', { n: Object.keys(res.picks).length }), '#43d19e');
      // straight on to the next part, until the whole tree has been seen
      put(picks, seen, { unsure: [...(st.unsure || []).filter((i) => !res.seen.includes(i)), ...res.unsure.filter((i) => !cur.picks[i])], miss: null, now: true, open: Targets.parts(tree, seen, tall).some((x) => !x.done) }, shot);
    };
    const out = [];
    if (old) out.push(el('div', { class: 'ch-warn' }, el('span', {}, T('cx.old'))));
    const seenNow = st.fresh ? [] : cur.seen;
    const parts = Targets.parts(tree, seenNow, tall);
    const next = parts.find((x) => !x.done);
    const shots = shotsOf(id), pics = picsOf(id);
    out.push(guide(text.title, parts.map((x) => ({ name: T(`cx.gu.${x.id}`), done: x.done, part: x.seen, on: !!next && x === next, pics: pics.filter((src, i) => src && x.nodes.filter((k) => shots[i].seen.includes(k)).length > x.nodes.length * 0.15), click: null })), T(tall ? 'cx.gu.hintTall' : 'cx.gu.hint')));
    if (((empty && !cur.seen.length && !st.hand) || st.open) && next) {
      out.push(captureCard({ title: tall ? T('cx.gu.next', { part: T(`cx.gu.${next.id}`) }) : null, steps: tall ? [T(`cx.gu.do.${next.id}`), T('cx.sk.2'), ...(next.id === 'bottom' ? [] : [T('cx.sk.3')])] : text.steps, kind, which, done: got, go: text.go, hint: text.hint, cancel: () => { st.open = false; st.hand = true; st.miss = null; render(); },
        extra: st.miss ? el('div', { class: 'cx-miss' }, el('p', { class: 'ch-warn' }, text.miss), el('img', { class: 'ch-tipshot', src: st.miss, alt: '' })) : null }));
    }
    let sure = false;
    const clear = btn('small ghost', T('cx.clear'), () => { if (!sure) { sure = true; clear.textContent = T('cx.clearSure'); return; } Object.assign(st, { unsure: [], fresh: false, hand: false }); put({}, [], {}, { key: id, clear: true }); });
    out.push(el('div', { class: 'card-plain' },
      el('div', { class: 'row-between cx-head' }, el('div', {}, el('h3', {}, text.sim), el('p', { class: 'hint' }, T('cx.simHint'))),
        el('div', { class: 'ch-actions' }, empty && !cur.seen.length ? null : clear,
          !cur.seen.length || st.open ? null : btn('small', T('ch.again'), () => { st.open = true; st.fresh = true; render(); }),
          !cur.seen.length || st.open || !next ? null : btn('small primary', T('cx.more'), () => { st.open = true; render(); }))),
      (st.unsure || []).length && !empty ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.unsure', { list: st.unsure.map((i) => L(tree.nodes[i].n)).join(', ') }))) : null,
      treeView(tree, cur.picks, { ...view, kind, shots, pics, at: st.now ? null : st.at, scrolled: (p) => { st.at = p; }, change: (p) => put(p)  })));
    st.now = null;
    return { nodes: out, picks: cur.picks };
  }

  function viewSkills() {
    const C = Db.CLASSES[char.cls];
    if (!C) return [needClass()];
    const p = treePart({ id: 'skills', tree: C.tree, saved: char.skills, kind: 'skills', which: char.cls, store: (v, shot) => save('skills', v, shot), view: { kx: 0.1003, ky: 0.1868, size: 1 },
      text: { title: T('cx.sk.title'), steps: [T('cx.sk.1'), T('cx.sk.2'), T('cx.sk.3')], go: T('cx.sk.go'), hint: T('cx.sk.wait'), miss: T('cx.sk.miss'), sim: T('cx.sk.sim') } });
    const s = B.treeStats(C.tree, p.picks);
    return [...p.nodes, recapCard(T('cx.sk.recap', { n: s.points }), s, T('cx.recapNone'))];
  }
  const needClass = () => el('div', { class: 'card-plain' }, el('p', { class: 'hint' }, T('cx.err.class')));

  function viewMercs() {
    const ids = Object.keys(Db.MERCS);
    const mercs = char.mercs || {};
    const st = (state.mercs = state.mercs || { id: ids.includes(mercs.hired) ? mercs.hired : ids[0] });
    const id = st.id, m = Db.MERCS[id];
    const name = L(m.n);
    const put = (patch, shot) => save('mercs', { hired: mercs.hired || id, ...mercs, ...patch }, shot);
    const p = treePart({ id: `merc-${id}`, tree: m.tree, saved: has(mercs, id) ? mercs[id] : null, kind: 'merc', which: id, store: (v, shot) => put({ [id]: v }, shot), view: { kx: 0.1252, ky: 0.2295, fit: true, size: 1 },
      text: { title: T('cx.me.title', { name }), steps: [T('cx.me.1', { name }), T('cx.sk.2')], go: T('cx.me.go', { name }), hint: T('cx.me.wait', { name }), miss: T('cx.me.miss'), sim: T('cx.me.sim', { name }) } });
    const hired = mercs.hired === id;
    const s = B.mercStats(char.mercs, id);
    return [
      el('div', { class: 'card-plain' }, el('h3', {}, T('cx.me.pick')), el('p', { class: 'hint' }, T('cx.me.pickHint')),
        el('div', { class: 'ch-progress' }, ids.map((k) => el('button', { type: 'button', class: `chip${k === id ? ' on' : ''}${has(mercs, k) && Object.keys((mercs[k] && mercs[k].picks) || {}).length ? ' done' : ''}`, on: { click: () => { st.id = k; render(); } } }, `${mercs.hired === k ? '★ ' : ''}${L(Db.MERCS[k].n)}`))),
        el('label', { class: 'chk cx-hired' }, el('input', { type: 'checkbox', checked: hired, on: { change: async (e) => { if (await save('mercs', { ...mercs, hired: e.target.checked ? id : null })) render(); } } }), el('span', {}, T('cx.me.hired', { name })))),
      ...p.nodes, recapCard(T('cx.me.recap', { name }), s, T('cx.recapNone'))];
  }

  function viewSeason() {
    const S = Db.SEASON;
    const saved = char.season || null;
    const p = treePart({ id: 'season', tree: S.tree, saved, kind: 'season', which: 'season', store: (v, shot) => save('season', v, shot), view: { kx: 0.1237, ky: 0.2335, up: true, fit: true, size: 1 },
      text: { title: T('cx.se.title', { name: L(S.name) }), steps: [T('cx.se.1', { name: L(S.name) }), T('cx.sk.2')], go: T('cx.se.go'), hint: T('cx.se.wait', { name: L(S.name) }), miss: T('cx.se.miss', { name: L(S.name) }), sim: L(S.name) } });
    const s = B.treeStats(S.tree, p.picks);
    return [el('div', { class: 'card-plain cx-season' }, el('b', {}, T('cx.se.now', { n: S.number, name: L(S.name) })), el('p', { class: 'hint' }, T('cx.se.hint'))), ...p.nodes, recapCard(T('cx.se.recap', { n: s.points }), s, T('cx.recapNone'))];
  }

  // ---- Paragon ----
  function boardView(def, b, glyphLevel, change) {
    const U = 40, N = B.N;
    const range = glyphLevel ? B.inRange(def, glyphLevel) : new Set();
    const s = svg('svg', { viewBox: `0 0 ${N * U} ${N * U}`, class: 'cx-board' });
    const on = new Set(b.on);
    for (const [k, id] of Object.entries(def.cells)) {
      const c = Number(k), n = Db.NODES[id];
      const at = B.turned(c, b.rot);
      const x = (at % N) * U, y = Math.floor(at / N) * U;
      const g = svg('g', { class: `cx-cell r-${n.r}${on.has(c) ? ' on' : ''}`, tabindex: -1, role: 'button', 'aria-pressed': String(on.has(c)), 'aria-label': n.n ? L(n.n) : T(`cx.pa.k.${n.r}`) },
        svg('circle', { cx: x + U / 2, cy: y + U / 2, r: U * 0.42 }));
      g.addEventListener('click', () => { const next = new Set(on); if (next.has(c)) next.delete(c); else next.add(c); change([...next]); });
      tip(g, () => {
        const need = n.q ? n.q.map(([a, base, per]) => `${num(base + per * b.at)} ${T(`ch.st.${a}`)}`).join(' + ') : '';
        const stat = ([i, v]) => R.fill(L(Db.STATS[i]), [v], lang());
        return [el('div', { class: 'uq-pop-label' }, T(`cx.pa.k.${n.r}`)), n.n ? el('div', { class: 'ch-name' }, L(n.n)) : null, ...(n.a || []).map((a) => statText('ch-stat', stat(a))), ...(n.d ? lines(L(n.d)) : []),
          n.b ? statText('ch-stat', `${T('cx.pa.bonus', { need })} ${n.b.map((i) => stat(n.a[i])).join(', ')}`) : null];
      });
      s.append(g);
    }
    const draw = el('div', { class: 'cx-draw fit' }, s);
    // the icons of every board already captured can be used: many nodes are on several boards
    const kept = [0, 1, 2, 3, 4].map((i) => `board-${i}`);
    Look.open(kept.flatMap(shotsOf), kept.flatMap(picsOf)).then((shots) => draw.prepend(Look.board(def, b, range, Look.boardIcons(char.cls, shots), U, fr())));
    return el('div', { class: 'cx-boardbox' }, draw);
  }

  function viewParagon() {
    const C = Db.CLASSES[char.cls];
    if (!C) return [needClass()];
    const all = Array.from({ length: 5 }, (_x, i) => { const b = (char.paragon || [])[i]; return b && C.boards.some((x) => x.id === b.id) ? b : null; });
    const st = (state.paragon = state.paragon || { at: Math.max(0, all.findIndex((b) => !b)) });
    const at = st.at, b = all[at];
    const def = b && C.boards.find((x) => x.id === b.id);
    const key = `board-${at}`;
    const put = async (patch, more, shot) => {
      const next = [...all];
      next[at] = patch === null ? null : { ...(b || { id: null, rot: 0, on: [], glyph: null, glyphOk: false }), ...patch };
      if (!(await save('paragon', next, shot))) return;
      Object.assign(st, more || {});
      render();
    };
    const got = (res) => {
      if (!res.found) { st.miss = res.image; st.open = true; render(); return; }
      const twice = all.findIndex((x, i) => x && i !== at && x.id === res.board);
      const name = L(C.boards.find((x) => x.id === res.board).n);
      toast(T('cx.pa.got', { n: at + 1 }), name, '#43d19e');
      put(Targets.putBoard(all, at, res)[at], { miss: null, open: false, twice: twice >= 0 ? { at, n: twice + 1, name } : null }, { key, image: res.image, map: res.map });
    };
    const go = (i) => { st.at = i; st.open = false; st.miss = null; render(); };
    const steps = all.map((x, i) => {
      const d = x && C.boards.find((y) => y.id === x.id);
      return { name: `${T('cx.pa.board', { n: i + 1 })}${d ? ` · ${L(d.n)}` : ''}`, done: !!(x && x.glyphOk), part: x && !x.glyphOk ? 0.5 : 0, note: true, on: i === at, pics: picsOf(`board-${i}`).filter(Boolean), click: () => go(i) };
    });
    const pick = el('select', { class: 'select', on: { change: () => { if (pick.value) put({ id: pick.value, rot: 0, on: [], glyph: null, glyphOk: false }, { open: false, miss: null }, { key, clear: true }); } } },
      el('option', { value: '' }, T('cx.pa.choose')), C.boards.map((x) => el('option', { value: x.id }, L(x.n))));
    pick.value = b ? b.id : '';
    const out = [guide(T('cx.pa.title'), steps, T('cx.pa.hint'), el('label', { class: 'cx-inline' }, el('span', {}, T('cx.pa.byHand')), pick))];
    if (!b || st.open) {
      out.push(captureCard({ title: T('cx.pa.cap', { n: at + 1 }), steps: [at === 0 ? T('cx.pa.1first') : T('cx.pa.1', { n: at + 1 }), T('cx.pa.2'), T('cx.sk.2')], kind: 'board', which: char.cls, done: got, go: T('cx.pa.go', { n: at + 1 }), hint: T('cx.pa.wait', { n: at + 1 }),
        cancel: b ? () => { st.open = false; st.miss = null; render(); } : null, extra: st.miss ? el('div', { class: 'cx-miss' }, el('p', { class: 'ch-warn' }, T('cx.pa.miss')), el('img', { class: 'ch-tipshot', src: st.miss, alt: '' })) : null }));
    }
    const stats = B.paragonStats(char.cls, all, char.stats);
    if (b) {
      const socket = B.socketOf(def);
      const open = socket >= 0 && b.on.includes(socket);
      const lvl = b.glyph ? b.glyph.level : 1;
      const info = stats.boards.find((x) => x.at === at);
      const next = [1, 2, 3, 4].map((k) => (at + k) % 5).find((i) => !all[i]);
      const cont = async (glyph) => {
        const n = [...all];
        n[at] = { ...b, glyph, glyphOk: true };
        if (!(await save('paragon', n))) return;
        if (next !== undefined) { st.at = next; st.open = false; }
        render();
      };
      out.push(el('div', { class: 'card-plain' },
        el('div', { class: 'row-between cx-head' }, el('div', {}, el('h3', {}, `${T('cx.pa.board', { n: at + 1 })} · ${L(def.n)}`), el('p', { class: 'hint' }, T('cx.pa.points', { n: info ? info.points : 0 }))),
          el('div', { class: 'ch-actions' }, btn('small ghost', T('cx.pa.turn'), () => put({ rot: (b.rot + 1) % 4 })), btn('small ghost', T('cx.pa.drop'), () => put(null, {}, { key, clear: true })), st.open ? null : btn('small', T('ch.again'), () => { st.open = true; render(); }))),
        st.twice && st.twice.at === at ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.pa.twice', { name: st.twice.name, n: st.twice.n }))) : null,
        el('div', { class: 'cx-boardrow' }, boardView(def, { ...b, at }, b.glyphOk && b.glyph && open ? lvl : 0, (on) => put({ on }))),
        glyphPick(C, b, open, info, next, cont)));
    }
    out.push(recapCard(T('cx.pa.recap', { n: stats.points }), stats, T('cx.pa.none'), T(Object.keys(char.stats || {}).length ? 'cx.pa.recapHint' : 'cx.pa.recapHint2')));
    return out;
  }

  // Which glyph sits in the board: the player ticks it, the game doesn't write its name on the board
  function glyphPick(C, b, open, info, next, done) {
    const btnText = next !== undefined ? T('cx.pa.okNext', { n: next + 1 }) : T('cx.pa.ok');
    if (!open) return el('div', { class: 'cx-glyphs' }, el('h4', {}, T('cx.pa.glyph')), el('p', { class: 'hint' }, T('cx.pa.noSocket')), el('div', { class: 'row-end' }, btn('primary', btnText, () => done(null))));
    let chosen = b.glyph ? b.glyph.id : null;
    const used = new Set((char.paragon || []).filter((x) => x && x !== b && x.glyph && x.id !== b.id).map((x) => x.glyph.id));
    const level = el('input', { class: 'uq-search cx-num', type: 'number', min: 1, max: 150, value: b.glyph ? b.glyph.level : '' });
    const text = el('div', { class: 'cx-glyphtext' });
    const ok = btn('primary', btnText, () => {
      if (chosen === null) { msg.textContent = T('cx.pa.errGlyph'); return; }
      const n = Math.floor(Number(level.value));
      if (chosen && !(n >= 1 && n <= 150)) { msg.textContent = T('cx.pa.errLevel'); level.focus(); return; }
      done(chosen ? { id: chosen, level: n } : null);
    });
    const msg = el('span', { class: 'hint err' });
    const show = () => {
      const g = chosen && C.glyphs.find((x) => x.id === chosen);
      const n = Math.max(1, Number(level.value) || 1);
      text.replaceChildren(...(g ? [statText('ch-stat', L(B.fill(g.a.d, B.glyphValue(g, n)))), g.x ? statText('ch-stat', `${g.q.map(([a, v]) => `${v} ${T(`ch.st.${a}`)}`).join(' + ')}${fr() ? ' :' : ':'} ${L(g.x)}`) : null, el('p', { class: 'hint' }, T('cx.pa.radius', { n: B.radius(n) }))].filter(Boolean) : []));
      level.disabled = !g;
    };
    level.addEventListener('input', show);
    const row = (id, name) => el('label', { class: `cx-glyph${used.has(id) ? ' used' : ''}` }, el('input', { type: 'radio', name: 'cx-glyph', checked: chosen === id || (id === '' && b.glyphOk && !b.glyph), on: { change: () => { chosen = id; msg.textContent = ''; show(); } } }), el('span', {}, name));
    if (b.glyphOk && !b.glyph) chosen = '';
    const list = [...C.glyphs].sort((x, y) => L(x.n).localeCompare(L(y.n), lang()));
    show();
    const g = info && info.glyph;
    return el('div', { class: 'cx-glyphs' }, el('h4', {}, T(b.glyphOk ? 'cx.pa.glyph' : 'cx.pa.which')), el('p', { class: 'hint' }, T('cx.pa.glyphHint')),
      el('div', { class: 'cx-glist' }, row('', T('cx.pa.noGlyph')), list.map((x) => row(x.id, L(x.n)))),
      el('label', { class: 'cx-inline' }, el('span', {}, T('cx.pa.level')), level), text,
      g && b.glyphOk ? el('p', { class: 'hint' }, [g.total != null && g.from ? T('cx.pa.total', { v: num(g.total), n: num(g.inside), stat: T(`ch.st.${g.from}`) }) : '', ...g.need.map(([a, n, h]) => T(h >= n ? 'cx.pa.met' : 'cx.pa.unmet', { n, have: num(h), stat: T(`ch.st.${a}`) }))].filter(Boolean).join(' ')) : null,
      el('div', { class: 'row-end' }, msg, ok));
  }

  // ---- talisman: seal and charms ----
  function viewCharms() {
    const mine = char.charms || {};
    const st = (state.charms = state.charms || { slot: Charms.SLOTS.find((s) => !mine[s]) || 'seal' });
    const slot = st.slot;
    const name = (s) => T(`cx.c.${s}`);
    const nameOf = (it) => (it.ref ? it.ref[lang()] || it.ref.en : it.name) || T('cx.c.unnamed');
    const start = (s) => { st.picOpen = false; st.slot = s; st.res = null; st.edit = null; st.rest = false; st.open = true; render(); };
    const got = (res) => {
      if (st.rest && st.res && st.res.item && res.item) st.res = { ...st.res, item: Targets.mergeCharm(st.res.item, res.item) };
      else st.res = { item: res.item && { ...res.item, point: res.panel || (mine[slot] && mine[slot].point) || null }, image: res.image };
      st.rest = false; st.miss = !res.item; st.edit = null;
      render();
    };
    const keep = async (item, image) => {
      const c = await api.charsSetItem(char.id, slot, item, image || undefined, 'charm');
      if (!c || c.error) { toast(T('ch.err.save'), '', '#ff7b7b'); return; }
      char = c; D4Chars.setChar(c);
      if (image) D4Chars.pics().charms[slot] = image;
      const next = Charms.SLOTS.find((s) => !(c.charms || {})[s]);
      Object.assign(st, { res: null, edit: null, open: !!next && !!item && !st.fixing, fixing: false });
      if (next && item && st.open) st.slot = next;
      render();
    };
    const pics = D4Chars.pics().charms || (D4Chars.pics().charms = {});
    const page = D4Chars.pics().talisman;
    const firstPic = !page && !st.noPic && !st.open; // the picture of the whole talisman comes first
    const talismanCard = () => captureCard({ title: T('cx.ta.title'), steps: [T('cx.ta.1'), T('cx.ta.2')], kind: 'talisman', go: T('cx.ta.go'), hint: T('cx.ta.wait'),
      done: async (res) => {
        const c = await api.charsSaveTalisman(char.id, res.image);
        if (!c || c.error) { toast(T('ch.err.save'), '', '#ff7b7b'); return; }
        char = c; D4Chars.setChar(c);
        D4Chars.pics().talisman = res.image;
        st.picOpen = false;
        toast(T('cx.ta.got'), '', '#43d19e');
        render();
      },
      cancel: () => { st.noPic = true; st.picOpen = false; render(); } });
    const fix = (s) => { st.slot = s; st.res = null; st.edit = mine[s]; st.image = pics[s]; st.fixing = true; render(); };
    const chips = el('div', { class: 'ch-progress' }, Charms.SLOTS.map((s) => el('button', { type: 'button', class: `chip${s === slot && (st.open || st.res || st.edit) ? ' on' : ''}${mine[s] ? ' done' : ''}`, on: { click: () => start(s) } }, `${mine[s] ? '✓ ' : ''}${name(s)}`)));
    const out = [el('div', { class: 'card-plain' }, el('h3', {}, T('cx.ch.title')), el('p', { class: 'hint' }, T('cx.ch.hint')), chips)];
    const body = (it) => [el('div', { class: 'ch-name' }, nameOf(it)), el('div', { class: 'uq-pop-type' }, [T(it.type === 'seal' ? 'cx.c.seal' : it.set != null ? 'cx.ch.set' : 'cx.ch.charm'), it.itemPower ? `${num(it.itemPower)} ${T('ch.ed.power').toLowerCase()}` : ''].filter(Boolean).join(' · ')), ...it.stats.map((s) => D4Chars.statRow(s, true)), it.power ? statText('ch-power', it.power.text) : null];
    // the talisman, with each piece's details under the mouse, as on the character page
    if (page || Object.keys(mine).length) {
      const at = Charms.places(mine);
      const doll = el('div', { class: `ch-doll cx-talisman${page ? '' : ' none'}` }, page ? el('img', { src: page, alt: T('cx.ch.title'), draggable: false }) : el('p', { class: 'hint' }, T('cx.ta.none')));
      for (const s of Charms.SLOTS) {
        const it = mine[s];
        const colour = it ? `r-${s === 'seal' ? 'unique' : it.set != null ? 'set' : 'rare'}` : '';
        const b = el('button', { type: 'button', class: `ch-spot${it ? ` has ${colour}` : ''}`, 'aria-label': `${name(s)}${it ? `: ${nameOf(it)}` : ''}`, on: { click: () => { pop.hidden = true; if (it) fix(s); else start(s); } } }, it ? '' : '+');
        b.style.left = `${at[s][0] * 100}%`;
        b.style.top = `${at[s][1] * 100}%`;
        tip(b, () => [el('div', { class: 'uq-pop-label' }, name(s)), ...(it ? body(it) : [el('p', { class: 'uq-pop-msg' }, T('ch.view.empty'))])], colour);
        doll.append(b);
      }
      const sets = B.charmStats(mine, char.setExtra).sets;
      out.push(el('div', { class: 'card-plain' }, el('div', { class: 'ch-sheet' }, doll, el('div', { class: 'ch-side' },
        el('h3', {}, T('cx.ta.worn')), el('dl', { class: 'ch-dl' }, Charms.SLOTS.map((s) => [el('dt', {}, name(s)), el('dd', {}, mine[s] ? nameOf(mine[s]) : '–')]), sets.map((s) => [el('dt', {}, L(Db.SETS[s.set].n)), el('dd', {}, T('cx.ch.count', { n: s.count }))])),
        el('p', { class: 'hint' }, T('cx.ta.hover')),
        btn('small ghost', T(page ? 'cx.ta.again' : 'cx.ta.take'), () => { Object.assign(st, { picOpen: true, res: null, edit: null }); render(); })))));
    }
    if (st.edit) out.push(charmEdit(st.edit, name(slot), st.image, () => { st.edit = null; st.fixing = false; render(); }, (it) => keep(it, st.res && st.res.image)));
    else if (st.res && st.res.item) {
      const it = st.res.item;
      out.push(el('div', { class: 'card-plain ch-step' }, el('p', { class: 'ch-now' }, `✓ ${T('ch.captured', { slot: name(slot) })}`),
        !it.charm ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.ch.notCharm'))) : (it.type === 'seal') !== (slot === 'seal') ? el('div', { class: 'ch-warn' }, el('span', {}, T('ch.wrongSlot', { found: T(it.type === 'seal' ? 'cx.c.seal' : 'cx.ch.charm'), slot: name(slot) }))) : null,
        it.truncated && it.type !== 'charm' ? el('div', { class: 'ch-warn' }, el('span', {}, T('ch.truncated')), btn('small', T('ch.rest'), () => { st.rest = true; render(); })) : null,
        el('div', { class: 'ch-check two' }, st.res.image ? el('img', { class: 'ch-tipshot', src: st.res.image, alt: '' }) : null, el('div', { class: 'ch-item r-rare' }, body(it))),
        el('div', { class: 'row-end' }, el('b', { class: 'ch-ask' }, T('ch.confirm')), btn('small ghost', T('ch.again'), () => start(slot)), btn('small', T('ch.fix'), () => { st.edit = it; st.image = st.res.image; render(); }), btn('primary', T('cx.ch.ok'), () => keep(it, st.res.image)))));
      if (st.rest) out.push(card(true));
    } else if (firstPic || st.picOpen) out.push(talismanCard());
    else if (st.open || !Object.keys(mine).length) out.push(card(false));
    function card(rest) {
      return captureCard({ title: T('ch.now', { slot: name(slot) }), steps: [T('cx.ch.1'), T(slot === 'seal' ? 'cx.ch.2seal' : 'cx.ch.2', { slot: name(slot) }), T('cx.ch.3')], kind: 'charm', rest, done: got, go: T(rest ? 'ch.rest' : 'ch.itemGo', { slot: name(slot) }), hint: T('ch.waitItem', { slot: name(slot) }),
        cancel: () => { st.open = false; st.rest = false; st.miss = false; render(); },
        extra: st.miss ? el('div', { class: 'cx-miss' }, el('p', { class: 'ch-warn' }, T('ch.notRead')), btn('small', T('ch.byHand'), () => { st.edit = blankCharm(slot); st.image = st.res && st.res.image; st.miss = false; render(); })) : el('div', {}, btn('small ghost', T('ch.byHand'), () => { st.edit = blankCharm(slot); st.image = null; render(); })) });
    }
    const got1 = Charms.SLOTS.filter((s) => mine[s]);
    if (got1.length) {
      out.push(el('div', { class: 'card-plain' }, el('h3', {}, T('cx.ch.mine')), el('div', { class: 'ch-gear' }, got1.map((s) => el('div', { class: `ch-card r-${s === 'seal' ? 'unique' : 'rare'}` }, el('div', { class: 'uq-pop-label' }, name(s)), body(mine[s]),
        el('div', { class: 'ch-cardact' }, btn('small ghost', T('ch.fix'), () => fix(s)), btn('small ghost', T('ch.again'), () => start(s)), btn('small ghost', T('ch.ed.remove'), () => { st.slot = s; keep(null); })))))));
    }
    const stats = B.charmStats(mine, char.setExtra);
    if (stats.sets.length) out.push(el('div', { class: 'card-plain' }, el('h3', {}, T('cx.ch.sets')), el('p', { class: 'hint' }, T('cx.ch.setsHint')), stats.sets.map((s) => {
      const change = async (d) => { const extra = { ...(char.setExtra || {}), [s.set]: Math.max(0, Math.min(5 - s.worn, s.count - s.worn + d)) }; if (await save('setExtra', extra)) render(); };
      return el('div', { class: 'cx-set' }, el('div', { class: 'cx-inline' }, el('b', {}, L(Db.SETS[s.set].n)), btn('small ghost', '−', () => change(-1), { disabled: s.count <= s.worn, 'aria-label': T('cx.ch.less') }), el('span', { class: 'cx-count' }, T('cx.ch.count', { n: s.count })), btn('small ghost', '+', () => change(1), { disabled: s.count >= 5, 'aria-label': T('cx.ch.plus') })),
        s.tiers.map(([need, t, on]) => el('div', { class: `cx-tier${on ? ' on' : ''}` }, el('b', {}, `${on ? '✓' : ''} (${need})`), el('div', {}, ...lines(L(t))))));
    })));
    out.push(recapCard(T('cx.ch.recap'), { rows: stats.rows, effects: stats.effects }, T('cx.ch.none')));
    return out;
  }
  const blankCharm = (slot) => ({ name: '', lang: lang(), itemPower: null, rarity: 'rare', ancestral: true, type: slot === 'seal' ? 'seal' : 'charm', slotKind: null, stats: [], power: null, ref: null, charm: true, set: null, setCount: null });

  function charmEdit(it, title, image, cancel, done) {
    const seal = it.type === 'seal';
    const mineOnly = Charms.LIST.filter((e) => (e.kind === 'seal') === seal && (e.set == null || !Db.SETS[e.set].cls || Db.SETS[e.set].cls === char.cls)).sort((a, b) => (a.set === it.set ? -1 : 0) - (b.set === it.set ? -1 : 0) || a[lang()].localeCompare(b[lang()], lang()));
    const pick = el('select', { class: 'select' }, el('option', { value: '' }, it.name && !it.ref ? it.name : T('ch.pickClass')), mineOnly.map((e) => el('option', { value: e.en }, e[lang()])));
    pick.value = it.ref ? it.ref.en : '';
    const rows = el('div', { class: 'ch-rows' });
    const add = (s) => {
      const text = el('input', { class: 'uq-search', type: 'text', maxLength: 300, value: s ? R.statText(s, lang()) : '' });
      const ga = el('input', { type: 'checkbox', checked: !!(s && s.ga) });
      const row = el('div', { class: 'ch-edrow cx-edrow' }, text, el('label', { class: 'chk' }, ga, '★'), btn('small ghost', '✕', () => row.remove(), { title: T('ch.ed.remove'), 'aria-label': T('ch.ed.remove') }));
      row.read = () => { const t = text.value.trim(); if (!t) return null; const st = s && t === R.statText(s, lang()) ? { ...s } : { ...R.parseStat(t, lang()), range: s ? s.range : null, kind: 'affix' }; delete st.score; return { ...st, ga: ga.checked }; };
      rows.append(row);
      return text;
    };
    it.stats.forEach(add);
    return el('div', { class: 'card-plain ch-step' }, el('h3', {}, `${T('ch.fix')} · ${title}`), el('div', { class: 'ch-check two' }, image ? el('img', { class: 'ch-tipshot', src: image, alt: '' }) : null,
      el('div', {}, el('label', { class: 'ct-field' }, el('span', {}, T('ch.name')), pick), el('p', { class: 'hint' }, T('ch.ed.stats')), rows, btn('small ghost', `+ ${T('ch.ed.add')}`, () => add(null).focus()))),
    el('div', { class: 'row-end' }, btn('small ghost', T('ch.cancel'), cancel), btn('primary', T('ch.ed.ok'), () => {
      const e = mineOnly.find((x) => x.en === pick.value);
      done({ ...it, charm: true, name: e ? e[lang()] : it.name, ref: e ? { kind: 'charm', en: e.en, fr: e.fr } : it.ref, set: e ? e.set : it.set, stats: [...rows.children].map((r) => r.read()).filter(Boolean), truncated: false });
    })));
  }

  // ---- everything together, and the comparison with a guide ----
  function viewGlobal() {
    const g = B.globalStats(char);
    const total = R.slotsFor(char.cls).length;
    const src = [['chars', T('ch.pieces', { n: g.src.gear, total }), g.src.gear], ['skills', T('cx.gl.points', { n: g.src.skills }), g.src.skills], ['paragon', T('cx.gl.boards', { n: g.src.paragon }), g.src.paragon], ['charms', T('cx.gl.charms', { n: g.src.charms }), g.src.charms], ['mercs', T('cx.gl.points', { n: g.src.merc }), g.src.merc], ['season', T('cx.gl.points', { n: g.src.season }), g.src.season]];
    const rows = g.rows.filter((r) => !r.mult), mult = g.rows.filter((r) => r.mult);
    const sheet = Object.entries(char.stats || {}).filter(([k]) => B.MAIN.includes(k) || ['weaponDamage', 'toughness'].includes(k));
    return [
      el('div', { class: 'card-plain' }, el('h3', {}, T('cx.gl.title')), el('p', { class: 'hint' }, T('cx.gl.hint')),
        el('div', { class: 'cx-src' }, src.map(([s, t, n]) => el('button', { type: 'button', class: `cx-srcb${n ? ' ok' : ''}`, on: { click: () => go(s) } }, el('b', {}, `${n ? '✓' : '○'} ${T(`cx.tab.${s}`)}`), el('small', {}, n ? t : T('cx.gl.missing'))))),
        sheet.length ? [el('h4', {}, T('ch.view.sheet')), el('p', { class: 'hint' }, T('cx.gl.sheetHint')), el('dl', { class: 'ch-dl cx-dl' }, sheet.map(([k, v]) => el('div', {}, el('dt', {}, T(`ch.st.${k}`)), el('dd', {}, num(v)))))] : null),
      compareCard(),
      el('div', { class: 'card-plain' }, el('h3', {}, T('cx.gl.sum')), el('p', { class: 'hint' }, T('cx.gl.sumHint')), rows.length ? rowsBox(rows) : el('p', { class: 'hint' }, T('cx.recapNone'))),
      mult.length ? el('div', { class: 'card-plain' }, el('h3', {}, T('cx.gl.mult')), el('p', { class: 'hint' }, T('cx.gl.multHint')), rowsBox(mult)) : null,
      g.effects.length ? el('div', { class: 'card-plain' }, el('h3', {}, T('cx.gl.cond')), el('p', { class: 'hint' }, T('cx.gl.condHint')), effectsBox(g.effects, { fold: true })) : null];
  }

  const uniqueFr = new Map(D4Uniques.ITEMS.map((u) => [u.en, u.fr]));
  const gearName = (en) => (fr() ? uniqueFr.get(en) || TL.GEAR_FR[en] || en : en);
  const names = { stat: (n) => (fr() ? TL.STAT_FR[n] || n : n), charm: (n) => (fr() ? TL.CHARM_FR[n] || uniqueFr.get(n) || n : n), skill: (n) => (fr() ? TL.SKILL_FR[n] || n : n) };
  function compareCard() {
    const st = (state.compare = state.compare || { step: 0 });
    const builds = TL.BUILDS.filter((b) => b.cls === char.cls);
    const card = (...kids) => el('div', { class: 'card-plain cx-compare' }, el('h3', {}, T('cx.cp.title')), ...kids.flat().filter(Boolean));
    if (st.step === 0) return card(el('p', { class: 'hint' }, T('cx.cp.hint')), el('div', { class: 'row-end' }, btn('primary', T('cx.cp.go'), () => { st.step = 1; render(); }, { disabled: !builds.length || !Object.keys(char.gear).length })), !Object.keys(char.gear).length ? el('p', { class: 'hint' }, T('cx.cp.noGear')) : null);
    if (st.step === 1) return card(el('p', {}, T('cx.cp.ask', { n: builds.length, cls: T(`uq.cls.${char.cls}`), date: day(TL.CHECKED) })), el('div', { class: 'row-end' }, btn('small ghost', T('ch.cancel'), () => { st.step = 0; render(); }), btn('primary', T('cx.cp.yes'), () => { st.step = 2; st.id = null; render(); })));
    const all = builds.map((b) => ({ b, r: B.compare(char, b) })).sort((x, y) => (y.r.parts.stats ? 1 : 0) - (x.r.parts.stats ? 1 : 0) || (y.r.score || 0) - (x.r.score || 0));
    const cur = all.find((x) => x.b.id === st.id) || all[0];
    const label = ({ b, r }) => `${b.name[lang()] || b.name.en} · ${TL.SOURCES[b.src].name}${r.parts.stats ? ` · ${r.score}%` : ''}`;
    const pick = el('select', { class: 'select', on: { change: () => { st.id = pick.value; render(); } } }, all.map((x) => el('option', { value: x.b.id }, label(x))));
    pick.value = cur.b.id;
    const { b, r } = cur;
    const parts = ['stats', 'items', 'charms', 'skills'];
    const mark = (ok, t) => el('li', { class: ok ? 'ok' : 'no' }, `${ok ? '✓' : '✗'} ${t}`);
    const link = el('a', { class: 'btn small ghost', href: b.url, target: '_blank', rel: 'noopener noreferrer' }, T('cx.cp.open', { site: TL.SOURCES[b.src].name }));
    if (!r.parts.stats) return card(el('label', { class: 'cx-inline' }, el('span', {}, T('cx.cp.build')), pick), el('p', { class: 'ch-warn' }, T('cx.cp.noStats', { site: TL.SOURCES[b.src].name })), link);
    return card(el('label', { class: 'cx-inline' }, el('span', {}, T('cx.cp.build')), pick),
      el('div', { class: 'cx-score' }, el('div', { class: `cx-big k-${B.rank(r.score)}` }, el('b', {}, `${r.score}%`), el('span', {}, T('cx.cp.rank', { r: B.rank(r.score) }))),
        el('div', { class: 'cx-bars' }, parts.map((p) => { const x = r.parts[p]; const v = x ? Math.round((x.have / x.of) * 100) : 0; return el('div', { class: 'cx-bar' }, el('span', {}, T(`cx.cp.${p}`)), el('i', { class: x ? '' : 'none' }, el('u', { style: `width:${v}%` })), el('b', {}, x ? `${x.have}/${x.of}` : T('cx.cp.na'))); }))),
      el('p', { class: 'hint' }, T('cx.cp.how')),
      el('details', { class: 'cx-fold', open: true }, el('summary', {}, T('cx.cp.detail')), el('div', { class: 'ch-gear cx-pieces' }, r.pieces.map((p) => el('div', { class: 'cx-piece' }, el('b', {}, T(`ch.s.${p.worn || p.place}`)), el('ul', {}, p.item ? mark(p.hasItem, gearName(p.item)) : null, p.stats.map((s) => mark(s.ok, names.stat(s.name)))))),
        r.charms ? el('div', { class: 'cx-piece' }, el('b', {}, T('cx.tab.charms')), el('ul', {}, r.charms.map((c) => mark(c.ok, names.charm(c.name))))) : null,
        r.skills ? el('div', { class: 'cx-piece' }, el('b', {}, T('cx.tab.skills')), el('ul', {}, r.skills.map((c) => mark(c.ok, names.skill(c.name))))) : null)),
      el('p', { class: 'hint' }, T('cx.cp.limits', { site: TL.SOURCES[b.src].name, date: day(TL.CHECKED) })), el('div', { class: 'row-end' }, link));
  }
  const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(fr() ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  // ---- wiring ----
  document.addEventListener('d4:language', render);
  D4Chars.tabs = tabs;
  D4Chars.go = (id) => { if (SUBS.includes(id) && id !== sub) go(id); };
  let shown = null;
  document.addEventListener('d4:char', () => {
    const c = D4Chars.char();
    if ((c && c.id) !== shown) { shown = c && c.id; state = {}; }
    waiting = null;
    if (!c || D4Chars.mode() !== 'view') sub = 'chars'; // a capture or an edit of the character itself is open
    render();
  });
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
    if (t.dataset.tab === 'chars' && sub !== 'chars' && waiting) arm(waiting.kind, waiting.which, waiting.rest, waiting.done);
  }));
})();
