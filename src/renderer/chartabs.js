/* global D4App, D4Reference, D4RefCompare, D4RefBuild, D4Chars, D4Targets, D4Look, D4ItemRead, D4TreeDb, D4Charms, D4Mercs, D4Build, D4Sheet, D4Paragon, D4Tiers, D4Uniques */
// Characters tab, subtabs 2 to 7: skills, Paragon, talisman, mercenaries, season and global stats.
(() => {
  'use strict';
  const R = D4ItemRead, Db = D4TreeDb, B = D4Build, Charms = D4Charms, Mercs = D4Mercs, TL = D4Tiers;
  const Targets = D4Targets, Look = D4Look;
  const api = window.d4;
  const { T, toast, chime, statText, lang, openTab } = D4App;
  const { el, btn, nf } = D4Chars;
  const $ = (sel, root = document) => root.querySelector(sel);
  const box = $('#cx-main'), pop = $('#ch-pop'), sheet = $('#ch-main'), panel = $('#tab-chars');
  const SUBS = ['chars', 'skills', 'paragon', 'charms', 'mercs', 'season', 'global'];
  const Tree = D4Paragon;
  const SRC_TAB = { gear: 'chars', skills: 'skills', paragon: 'paragon', charms: 'charms', merc: 'mercs', season: 'season' };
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
    const c = D4Chars.char(), of = { chars: ['char', 'stats', 'gear'], skills: ['skills'], paragon: ['paragon'], charms: ['charms'], mercs: ['mercs'], season: ['season'] }[s];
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
    pop.hidden = true; // what was under the mouse is drawn again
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
  const partsText = (r, parts) => {
    const one = (p) => `${labelOf(p.label)} ${num(B.round(p.v))}`;
    if (!r.mult) return parts.map(one).join(' + ');
    const items = parts.filter((p) => !p.own), own = parts.filter((p) => p.own);
    const sum = items.map(one).join(' + ');
    return [...(items.length ? [items.length > 1 && own.length ? `(${sum})` : sum] : []), ...own.map(one)].join(' × ');
  };
  function rowBox(r) {
    const sure = r.parts.filter((p) => !p.when), when = r.parts.filter((p) => p.when);
    // in the global page: the subtabs it comes from
    const from = [...new Set(r.parts.map((p) => p.src))].filter((s) => s && s !== 'base');
    return el('div', { class: `ch-total${sure.length ? '' : ' maybe'}` }, statText('ch-stat', rowText(sure.length ? r : { ...r, v: r.up })),
      from.length ? el('div', { class: 'cx-from' }, from.map((s) => el('i', { class: `s-${s}` }, T(`cx.tab.${SRC_TAB[s]}`)))) : null,
      sure.length ? el('small', {}, partsText(r, sure)) : null,
      when.length ? el('small', { class: 'cx-when' }, `${T(sure.length ? 'cx.when' : 'cx.whenOnly', { v: num(r.up) })} ${partsText(r, when)}`) : null);
  }
  function rowsBox(rows) {
    return el('div', { class: 'ch-totals' }, GROUPS.map((g) => {
      const mine = rows.filter((r) => r.group === g);
      return mine.length ? el('section', {}, el('h4', {}, T(`ch.g.${g}`)), mine.map(rowBox)) : null;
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
  function treeDrawing(tree, picks, opt) {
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
      const set = opt.set ? (to) => opt.set(i, to) : (to) => {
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
      }, 'r-rare');
      return g;
    });
    const s = svg('svg', { viewBox: `${x0} ${y0} ${w} ${h}`, class: 'cx-tree' }, nodes);
    const draw = el('div', { class: `cx-draw${opt.fit ? ' fit' : ''}` });
    draw.append(s);
    const old = opt.st && opt.st.cv; // the last drawing stays until the new one is ready
    if (old) draw.prepend(old);
    Look.open(opt.shots, opt.pics).then((shots) => {
      const cv = Look.tree(tree, P.map(([x, y]) => [x - x0, y - y0]), picks, { kind: opt.kind, w, h, unit: opt.size, shots, big, names: (n) => L(n.n) });
      if (old && old.parentNode === draw) old.replaceWith(cv); else draw.prepend(cv);
      if (opt.st) opt.st.cv = cv;
    });
    return { draw, w, h, P: P.map(([x, y]) => [x - x0, y - y0]) };
  }
  function treeView(tree, picks, opt) {
    const { draw, w, h, P } = treeDrawing(tree, picks, opt);
    draw.style.width = `${w}px`;
    draw.style.aspectRatio = `${w} / ${h}`;
    const view = el('div', { class: 'cx-treebox' });
    view.append(draw);
    const first = Object.keys(picks).map(Number).filter((i) => P[i]);
    setTimeout(() => {
      if (opt.at) { view.scrollTop = opt.at[0]; view.scrollLeft = opt.at[1]; } else {
        const cy = first.length ? Math.min(...first.map((i) => P[i][1])) - 80 : (h - view.clientHeight) / 2;
        view.scrollTop = cy;
        const cx = first.length ? first.reduce((t, i) => t + P[i][0], 0) / first.length : w / 2;
        view.scrollLeft = cx - view.clientWidth / 2;
      }
    }, 0);
    view.addEventListener('scroll', () => opt.scrolled && opt.scrolled([view.scrollTop, view.scrollLeft]));
    return view;
  }

  // once everything is captured: the button that makes the big tree, then the choice between it and the captures
  const readyCard = (title, hint, go, click) => el('div', { class: 'card-plain cx-gen' }, el('div', {}, el('h3', {}, T(title)), el('p', { class: 'hint' }, T(hint))), btn('primary', T(go), click));
  const tabsOf = (st, ...names) => el('div', { class: 'cx-inline cx-ptabs' }, names.map((k, i) => el('button', { type: 'button', class: `chip${st.open === !i ? ' on' : ''}`, 'aria-pressed': String(st.open === !i), on: { click: () => { st.open = !i; render(); } } }, T(k))));

  /** A tree subtab: capture first when it is empty, then the simulator and what it gives. */
  function treePart({ id, tree, saved, kind, which, store, view, text }) { // id: also the key of its pictures
    const st = (state[id] = state[id] || {});
    const old = saved && saved.for !== sigOf(tree) && Object.keys(saved.picks || {}).length;
    const cur = saved && !old ? saved : { picks: {}, seen: [] };
    const empty = !Object.keys(cur.picks).length;
    const tall = kind === 'skills';
    const put = async (picks, seen, more, shot) => {
      const value = { for: sigOf(tree), picks, seen: seen || cur.seen };
      if (!(await store(value, shot))) return;
      if (shot && !shot.clear && char.skillTree && tall) await save('skillTree', value); // what "back to my captures" goes back to
      if (shot && shot.clear && char.skillTree && tall) await save('skillTree', null);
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
    if (tall && !next && !old) {
      const big = (st.big = st.big || { open: !!char.skillTree, undo: [], redo: [] });
      if (char.skillTree) out.push(tabsOf(big, 'cx.st.tab', 'cx.st.captures'));
      else out.push(readyCard('cx.st.ready', 'cx.st.readyHint', 'cx.st.go', async () => { if (await save('skillTree', { for: sigOf(tree), picks: cur.picks, seen: cur.seen })) { Object.assign(big, { open: true, undo: [], redo: [], view: null }); render(); } }));
      if (char.skillTree && big.open) { out.push(skillTreeCard(tree, cur, big, view, (p) => put(p), shots, pics)); return { nodes: out, picks: cur.picks }; }
    }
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
      treeView(tree, cur.picks, { ...view, kind, shots, pics, at: st.now ? null : st.at, scrolled: (p) => { st.at = p; }, change: (p) => put(p), set: kind === 'merc' ? (i, to) => put(Mercs.choose(tree, cur.picks, i, to > 0)) : null })));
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
  const needClass = () => el('div', { class: 'card-plain ch-step' }, el('p', {}, T('cx.err.class')), D4Chars.classPicker());

  /** Who is hired, who comes as reinforcement, for which skill and when. */
  function mercPicker(mercs, set) {
    const ids = Object.keys(Db.MERCS), name = (k) => L(Db.MERCS[k].n);
    const select = (label, value, options, change) => {
      const s = el('select', { class: 'select', on: { change: () => change(s.value) } }, options);
      s.value = value || '';
      return el('label', { class: 'cx-mfield' }, el('span', {}, label), s);
    };
    const option = (v, t) => el('option', { value: v }, t);
    const hired = ids.includes(mercs.hired) ? mercs.hired : null, s = Mercs.second(mercs);
    const skill = s && Mercs.skillsOf(s.id).find((x) => x.name === s.skill);
    // the player's skills: those of the captured tree, or all those of the class
    const C = Db.CLASSES[char.cls];
    const mine = C ? C.tree.nodes.filter((n, i) => n.t === 'skill' && B.picksOf(char.skills, C.tree)[i]) : [];
    const casts = mine.length ? mine : C ? C.tree.nodes.filter((n) => n.t === 'skill') : [];
    const cast = s && s.when === 'cast' && C && C.tree.nodes.find((n) => n.t === 'skill' && n.n[0] === s.cast);
    if (cast && !casts.includes(cast)) casts.push(cast);
    const second = (patch) => set({ ...mercs, second: { ...s, ...patch } });
    return el('div', { class: 'card-plain' }, el('h3', {}, T('cx.me.pick')), el('p', { class: 'hint' }, T('cx.me.pickHint')),
      el('div', { class: 'cx-mrow' }, select(T('cx.me.hired'), hired, [option('', T('cx.me.nobody')), ids.map((k) => option(k, name(k)))].flat(), (v) => set(Mercs.hire(mercs, v))),
        select(T('cx.me.second'), s && s.id, [option('', T('cx.me.nobody')), ...ids.filter((k) => k !== hired).map((k) => option(k, name(k)))], (v) => set({ ...mercs, second: v ? { ...s, id: v, skill: null } : null })),
        s ? [select(T('cx.me.skill'), s.skill, [option('', T('cx.me.choose')), ...Mercs.skillsOf(s.id).map((x) => option(x.name, L(x.node.n)))], (v) => second({ skill: v || null })),
          select(T('cx.me.when'), cast ? `cast:${s.cast}` : s.when === 'cast' ? '' : s.when, [option('', T('cx.me.choose')), ...['any', 'hurt', 'cc'].map((k) => option(k, T(`cx.me.when.${k}`))), ...casts.map((n) => option(`cast:${n.n[0]}`, T('cx.me.when.cast', { skill: L(n.n) })))],
            (v) => second(v.startsWith('cast:') ? { when: 'cast', cast: v.slice(5) } : { when: v || null, cast: null }))] : null),
      skill ? el('div', { class: 'cx-glyphtext' }, el('b', {}, `${L(skill.node.n)} · ${name(s.id)}`), lines(Mercs.short(L(skill.node.d))), el('p', { class: 'hint' }, T(Mercs.gives(s.id, s.skill).length ? 'cx.me.gives' : 'cx.me.givesNone'))) : null);
  }
  /** The two trees, to look around in and edit: the hired mercenary's, and the reinforcement's, of which one skill counts. */
  function mercTrees(mercs, st, set) {
    const card = (id, slot) => {
      const m = Db.MERCS[id], name = L(m.n), key = `merc-${id}`, tree = m.tree;
      const mine = (st.trees[`${slot}-${id}`] = st.trees[`${slot}-${id}`] || { undo: [], redo: [] });
      const view = { kx: 0.1252, ky: 0.2295, size: 1 };
      if (slot === 'hired') {
        const cur = { for: sigOf(tree), picks: B.picksOf(mercs[id], tree), seen: (has(mercs, id) && mercs[id] && mercs[id].seen) || [] };
        return skillTreeCard(tree, cur, mine, view, (picks) => set({ ...mercs, [id]: { ...cur, picks } }), shotsOf(key), picsOf(key), { kind: 'merc', whole: true, points: Mercs.POINTS, caught: has(char.mercTrees, id) ? char.mercTrees[id] : null,
          title: T('cx.me.hiredTree', { name }), hint: T('cx.me.hiredHint'), pick: T('cx.me.hiredPick'), choose: (i, to) => Mercs.choose(tree, cur.picks, i, to > 0) });
      }
      const s = Mercs.second(mercs), at = Mercs.skillsOf(id).find((x) => x.name === s.skill);
      const cur = { for: sigOf(tree), picks: at ? { [at.i]: 1 } : {}, seen: [] };
      return skillTreeCard(tree, cur, mine, view, (picks) => { const k = Object.keys(picks)[0]; set({ ...mercs, second: { ...s, skill: k === undefined ? null : tree.nodes[k].n[0] } }); }, shotsOf(key), picsOf(key), { kind: 'merc', whole: true, points: false, caught: null,
        title: T('cx.me.secondTree', { name }), hint: T('cx.me.secondHint'), pick: T('cx.me.secondPick'), choose: (i, to) => (tree.nodes[i].t !== 'skill' ? cur.picks : to > 0 ? { [i]: 1 } : {}) });
    };
    const s = Mercs.second(mercs);
    return el('div', { class: 'cx-mtrees' }, mercs.hired ? card(mercs.hired, 'hired') : null, s ? card(s.id, 'second') : null);
  }
  function viewMercs() {
    const ids = Object.keys(Db.MERCS);
    const mercs = char.mercs || {};
    const st = (state.mercs = state.mercs || { id: ids.includes(mercs.hired) ? mercs.hired : ids[0], open: !!char.mercTrees, trees: {} });
    const id = st.id, m = Db.MERCS[id];
    const name = L(m.n);
    const s2 = Mercs.second(mercs);
    const set = async (v) => { if (await save('mercs', v)) render(); };
    // the first mercenary captured is taken as the hired one
    const put = async (patch, shot) => {
      if (!(await save('mercs', { ...mercs, hired: mercs.hired || (s2 && s2.id === id ? null : id), ...patch }, shot))) return false;
      if (shot && char.mercTrees) await save('mercTrees', { ...char.mercTrees, [id]: shot.clear ? null : patch[id] }); // what "back to my captures" goes back to
      return true;
    };
    const filled = (k) => Object.keys(B.picksOf(has(mercs, k) ? mercs[k] : null, Db.MERCS[k].tree)).length > 0;
    const out = [mercPicker(mercs, set)];
    if (char.mercTrees) out.push(tabsOf(st, 'cx.me.tab', 'cx.st.captures'));
    else if (ids.includes(mercs.hired) && filled(mercs.hired)) {
      out.push(readyCard('cx.me.ready', s2 ? 'cx.me.readyHint' : 'cx.me.readyOne', 'cx.me.go2', async () => {
        const caught = Object.fromEntries(ids.filter((k) => filled(k) && shotsOf(`merc-${k}`).length).map((k) => [k, mercs[k]]));
        if (await save('mercTrees', caught)) { Object.assign(st, { open: true, trees: {} }); render(); }
      }));
    }
    if (char.mercTrees && st.open) return [...out, mercs.hired || s2 ? mercTrees(mercs, st, set) : el('p', { class: 'hint' }, T('cx.me.pickFirst')), recapCard(T('cx.me.recapAll'), B.mercsStats(mercs), T('cx.recapNone'))];
    const p = treePart({ id: `merc-${id}`, tree: m.tree, saved: has(mercs, id) ? mercs[id] : null, kind: 'merc', which: id, store: (v, shot) => put({ [id]: v }, shot), view: { kx: 0.1252, ky: 0.2295, fit: true, size: 1 },
      text: { title: T('cx.me.title', { name }), steps: [T('cx.me.1', { name }), T('cx.sk.2')], go: T('cx.me.go', { name }), hint: T('cx.me.wait', { name }), miss: T('cx.me.miss'), sim: T('cx.me.sim', { name }) } });
    return [...out,
      el('div', { class: 'card-plain' }, el('h3', {}, T('cx.me.which')), el('p', { class: 'hint' }, T('cx.me.whichHint')),
        el('div', { class: 'ch-progress' }, ids.map((k) => el('button', { type: 'button', class: `chip${k === id ? ' on' : ''}${filled(k) ? ' done' : ''}`, on: { click: () => { st.id = k; render(); } } }, `${mercs.hired === k ? '★ ' : s2 && s2.id === k ? '◆ ' : ''}${L(Db.MERCS[k].n)}`)))),
      ...p.nodes, recapCard(T('cx.me.recapAll'), B.mercsStats(mercs), T('cx.recapNone'))];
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
  const NODE_CLS = { m: 'r-magic', r: 'r-rare', l: 'r-legendary' };
  function nodeTip(n, at) {
    const need = n.q ? n.q.map(([a, base, per]) => `${num(base + per * at)} ${T(`ch.st.${a}`)}`).join(' + ') : '';
    const stat = ([i, v]) => R.fill(L(Db.STATS[i]), [v], lang());
    return [el('div', { class: 'uq-pop-label' }, T(`cx.pa.k.${n.r}`)), n.n ? el('div', { class: 'ch-name' }, L(n.n)) : null, ...(n.a || []).map((a) => statText('ch-stat', stat(a))), ...(n.d ? lines(L(n.d)) : []),
      n.b ? statText('ch-stat', `${T('cx.pa.bonus', { need })} ${n.b.map((i) => stat(n.a[i])).join(', ')}`) : null];
  }
  function boardView(def, b, bar, glyphLevel, change) {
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
      const flip = () => { const next = new Set(on); if (next.has(c)) next.delete(c); else next.add(c); change([...next]); };
      // the socket opens the glyph selector; a right click takes it off
      const pickGlyph = () => { const s = document.getElementById('cx-glyph'); s.focus(); try { s.showPicker(); } catch { /* it has the focus */ } };
      g.addEventListener('click', () => (n.r === 's' && on.has(c) ? pickGlyph() : flip()));
      g.addEventListener('contextmenu', (e) => { e.preventDefault(); if (n.r === 's' && on.has(c)) flip(); });
      tip(g, () => nodeTip(n, b.at), NODE_CLS[n.r]);
      s.append(g);
    }
    const draw = el('div', { class: 'cx-draw fit' }, s);
    // the icons of every board already captured can be used: many nodes are on several boards
    const kept = [0, 1, 2, 3, 4].map((i) => `board-${i}`);
    Look.open(kept.flatMap(shotsOf), kept.flatMap(picsOf)).then((shots) => draw.prepend(Look.board(def, b, range, Look.boardIcons(char.cls, shots), U, fr())));
    const glyph = glyphLevel && Db.CLASSES[char.cls].glyphs.find((x) => x.id === b.glyph.id);
    if (glyph) {
      const at = B.turned(B.socketOf(def), b.rot);
      const tag = el('div', { class: 'cx-gtag' }, `${L(glyph.n)} ${glyphLevel}`);
      tag.style.left = `${(((at % N) + 0.5) / N) * 100}%`;
      tag.style.top = `${((Math.floor(at / N) + 1) / N) * 100}%`;
      draw.append(tag);
    }
    return el('div', { class: 'cx-boardbox' }, bar, draw);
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
    const got = async (res) => {
      if (!res.found) {
        // the picture is kept: once the player says which board it is, it can still be read
        if (!b) await save('paragon', all, { key, image: res.image, map: null });
        st.miss = res.image; st.open = true; render(); return;
      }
      const slot = Targets.boardSlot(all, at, res);
      const name = L(C.boards.find((x) => x.id === res.board).n);
      toast(T('cx.pa.got', { n: slot + 1 }), name, '#43d19e');
      if (!(await save('paragon', Targets.putBoard(all, slot, res), { key: `board-${slot}`, image: res.image, map: res.map }))) return;
      Object.assign(st, { miss: null, open: false, noFit: false, twice: slot !== at ? { at, slot, name } : null });
      render();
    };
    // the whole tree, once the five boards are known
    const complete = all.every((x) => x && x.glyphOk);
    const tr = (st.tree = st.tree || { open: !!char.paragonTree, undo: [], redo: [], cv: new Map() });
    const inTree = complete && !!char.paragonTree && tr.open;
    const generate = async () => {
      const made = Tree.arrange(char.cls, all);
      if (!made) { toast(T('cx.pt.fail'), '', '#ff7b7b'); return; }
      if (!(await save('paragonTree', { pos: made.pos }))) return;
      Object.assign(tr, { open: true, unsure: made.unsure, undo: [], redo: [], view: null, sel: null, moving: false });
      render();
    };
    const goTo = (i) => { Object.assign(st, { at: i, open: false, miss: null, noFit: false, twice: null }); tr.focus = i; tr.sel = i; tr.moving = false; render(); };
    const steps = all.map((x, i) => {
      const d = x && C.boards.find((y) => y.id === x.id);
      return { name: `${T('cx.pa.board', { n: i + 1 })}${d ? ` · ${L(d.n)}` : ''}`, done: !!(x && x.glyphOk), part: x && !x.glyphOk ? 0.5 : 0, note: true, on: i === at, pics: picsOf(`board-${i}`).filter(Boolean), click: () => goTo(i) };
    });
    // the board is turned and filled from its screenshot, when there is one
    const fillAs = async (id) => {
      const same = b && b.id === id;
      const r = picsOf(key).length ? await api.charsReadBoard(char.id, at, id) : null;
      const keep = { id, glyph: same ? b.glyph : null, glyphOk: !!(same && b.glyphOk) };
      if (r && r.found) { toast(T('cx.pa.filled'), L(C.boards.find((x) => x.id === id).n), '#43d19e'); put({ ...keep, rot: r.rot, on: r.on }, { open: false, miss: null, noFit: false }, { key, map: r.map }); return; }
      if (same) { st.noFit = true; render(); return; }
      put({ ...keep, rot: 0, on: [] }, { open: true, miss: null, noFit: !!r });
    };
    const elsewhere = new Set(all.filter((x, i) => x && i !== at).map((x) => x.id));
    const free = C.boards.filter((x) => !elsewhere.has(x.id));
    const pick = el('select', { class: 'select', on: { change: () => { if (pick.value) fillAs(pick.value); } } },
      el('option', { value: '' }, T('cx.pa.choose')), free.map((x) => el('option', { value: x.id }, L(x.n))));
    pick.value = b ? b.id : '';
    const out = [guide(T('cx.pa.title'), steps, T('cx.pa.hint'), el('label', { class: 'cx-inline' }, el('span', {}, T('cx.pa.byHand')), pick), el('p', { class: 'hint' }, T('cx.pa.once')))];
    const move = async () => {
      const c = await api.charsSwapBoards(char.id, st.twice.slot, at);
      if (!c || c.error) { toast(T('ch.err.save'), '', '#ff7b7b'); return; }
      char = c; D4Chars.setChar(c);
      const p = await api.charsPictures(c.id);
      if (p && !p.error) D4Chars.pics().shots = p.shots;
      Object.assign(st, { twice: null, open: false });
      render();
    };
    if (complete) {
      out.push(char.paragonTree ? tabsOf(tr, 'cx.pt.tab', 'cx.pt.boards') : readyCard('cx.pt.ready', 'cx.pt.readyHint', 'cx.pt.go', generate));
    }
    if (inTree) {
      const stats = B.paragonStats(char.cls, all, B.attributes(char));
      return [...out, treeCard(C, all, stats, tr, generate), glyphList(C, all, stats), recapCard(T('cx.pa.recap', { n: stats.points }), stats, T('cx.pa.none'), T(Object.keys(char.stats || {}).length ? 'cx.pa.recapHint' : 'cx.pa.recapHint2'))];
    }
    if (st.twice && st.twice.at === at && all[st.twice.slot]) out.push(el('div', { class: 'card-plain ch-warn' }, el('span', {}, T('cx.pa.twice', { name: st.twice.name, n: st.twice.slot + 1 })), btn('small', T('cx.pa.move', { n: at + 1 }), move)));
    if (st.noFit) out.push(el('div', { class: 'card-plain ch-warn' }, el('span', {}, T('cx.pa.noFit'))));
    if (!b || st.open) {
      out.push(captureCard({ title: T('cx.pa.cap', { n: at + 1 }), steps: [at === 0 ? T('cx.pa.1first') : T('cx.pa.1', { n: at + 1 }), T('cx.pa.2'), T('cx.sk.2')], kind: 'board', which: char.cls, done: got, go: T('cx.pa.go', { n: at + 1 }), hint: T('cx.pa.wait', { n: at + 1 }),
        cancel: b ? () => { st.open = false; st.miss = null; render(); } : null, extra: st.miss ? el('div', { class: 'cx-miss' }, el('p', { class: 'ch-warn' }, T('cx.pa.miss')), el('img', { class: 'ch-tipshot', src: st.miss, alt: '' })) : null }));
    }
    const stats = B.paragonStats(char.cls, all, B.attributes(char));
    if (b) {
      const socket = B.socketOf(def);
      const open = socket >= 0 && b.on.includes(socket);
      const info = stats.boards.find((x) => x.at === at);
      const next = [1, 2, 3, 4].map((k) => (at + k) % 5).find((i) => !all[i]);
      // a glyph in the board means that its socket is reached
      const setGlyph = (glyph) => put({ glyph, glyphOk: true, on: glyph && !open ? [...b.on, socket] : b.on });
      const onward = async () => { if (!b.glyphOk) await put({ glyphOk: true }); if (next !== undefined) goTo(next); };
      out.push(el('div', { class: 'card-plain' },
        el('div', { class: 'row-between cx-head' }, el('div', {}, el('h3', {}, `${T('cx.pa.board', { n: at + 1 })} · ${L(def.n)}`), el('p', { class: 'hint' }, T('cx.pa.points', { n: info ? info.points : 0 }))),
          el('div', { class: 'ch-actions' }, btn('small ghost', T('cx.pa.turn'), () => put({ rot: (b.rot + 1) % 4 })), picsOf(key).length ? btn('small ghost', T('cx.pa.fill'), () => fillAs(b.id)) : null, btn('small ghost', T('cx.pa.drop'), () => put(null, {}, { key, clear: true })), st.open ? null : btn('small', T('ch.again'), () => { st.open = true; render(); }))),
        el('div', { class: 'cx-boardrow' }, boardView(def, { ...b, at }, socket >= 0 ? glyphBar(C, b, open, info, setGlyph) : null, b.glyph && open ? b.glyph.level : 0, (on) => put({ on }))),
        el('div', { class: 'row-end' }, next !== undefined ? btn('primary', T('cx.pa.okNext', { n: next + 1 }), onward) : b.glyphOk ? null : btn('primary', T('cx.pa.ok'), onward))));
    }
    out.push(glyphList(C, all, stats));
    out.push(recapCard(T('cx.pa.recap', { n: stats.points }), stats, T('cx.pa.none'), T(Object.keys(char.stats || {}).length ? 'cx.pa.recapHint' : 'cx.pa.recapHint2')));
    return out;
  }

  // ---- a big tree to look around in: drag, wheel, keys, full window ----
  const tool = (text, title, click, off) => btn('small ghost', text, click, { title, 'aria-label': title, disabled: !!off });
  /** st: { view, full, undo, redo } is kept from one drawing to the next. world, of W x H, is moved inside port. */
  function viewer(st, port, world, W, H, opt) {
    const show = () => { world.style.transform = `translate(${st.view.x}px,${st.view.y}px) scale(${st.view.k})`; };
    const size = () => [port.clientWidth || 1000, port.clientHeight || 640];
    const fit = (l, t, w, h) => { const [pw, ph] = size(), k = Math.min(1.6, (pw - 30) / w, (ph - 30) / h); st.view = { k, x: (pw - w * k) / 2 - l * k, y: (ph - h * k) / 2 - t * k }; show(); };
    const whole = () => { const e = opt.edge || 0; fit(-e, -e, W + 2 * e, H + 2 * e); };
    const zoom = (f, cx, cy) => {
      const [pw, ph] = size(), v = st.view, k = Math.min(2.5, Math.max(0.08, v.k * f)), px = cx ?? pw / 2, py = cy ?? ph / 2;
      st.view = { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
      show();
    };
    const full = (on) => { st.full = on; st.view = null; render(); };
    port.addEventListener('wheel', (e) => { e.preventDefault(); const r = port.getBoundingClientRect(); zoom(Math.exp(-e.deltaY / 500), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    let drag = null, dragged = false;
    port.addEventListener('pointerdown', (e) => { dragged = false; if (e.button < 2) drag = { x: e.clientX, y: e.clientY, vx: st.view.x, vy: st.view.y }; });
    port.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!dragged) { if (Math.hypot(dx, dy) < 5) return; dragged = true; port.setPointerCapture(e.pointerId); port.classList.add('drag'); }
      st.view = { ...st.view, x: drag.vx + dx, y: drag.vy + dy };
      show();
    });
    const drop = () => { drag = null; port.classList.remove('drag'); };
    port.addEventListener('pointerup', drop);
    port.addEventListener('pointercancel', drop);
    // the end of a drag isn't a click
    port.addEventListener('click', (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
    port.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key], ctrl = e.ctrlKey && e.key.toLowerCase();
      if (step) { st.view = { ...st.view, x: st.view.x + step[0], y: st.view.y + step[1] }; show(); } else if (e.key === '0') whole();
      else if (e.target === port && (e.key === '+' || e.key === '=')) zoom(1.25); else if (e.target === port && e.key === '-') zoom(0.8);
      else if (ctrl === 'z') opt.undo(); else if (ctrl === 'y') opt.redo(); else if (e.key === 'Escape' && st.full) full(false); else return;
      e.preventDefault();
    });
    return {
      fit, whole, zoom,
      tools: () => [tool('−', T('cx.pt.out'), () => zoom(0.8)), tool('+', T('cx.pt.in'), () => zoom(1.25)), tool(T('cx.pt.fit'), T('cx.pt.fit'), whole), tool(T(st.full ? 'cx.pt.small' : 'cx.pt.big'), T(st.full ? 'cx.pt.small' : 'cx.pt.big'), () => full(!st.full)),
        el('i', {}), tool('↶', T('cx.pt.undo'), opt.undo, !st.undo.length), tool('↷', T('cx.pt.redo'), opt.redo, !st.redo.length)],
      /** The size is only known once it is on the page. first: where to look the first time. */
      start(then, first) {
        if (st.view) show(); else world.style.visibility = 'hidden';
        requestAnimationFrame(() => {
          if (!st.view) { if (first) first(); else whole(); }
          world.style.visibility = '';
          if (then) then();
          if (st.full && !port.contains(document.activeElement)) port.focus({ preventScroll: true });
        });
      },
    };
  }

  // ---- the whole skill tree ----
    /** opt: for another tree than the skill tree: { kind, choose(node, rank) -> picks, title, hint, pick, points, caught, whole } */
  function skillTreeCard(tree, cur, st, view, apply, shots, pics, opt = {}) {
    const title = opt.title || T('cx.st.title'), top = (n) => (n.t === 'skill' && !opt.kind ? 60 : n.m || 1);
    const nodes = tree.nodes;
    const travel = (from, to) => { const p = from.pop(); if (p) { to.push(cur.picks); apply(p); } };
    const change = (next) => { st.undo.push(cur.picks); st.redo = []; if (st.undo.length > 60) st.undo.shift(); apply(next); };
    const skillOf = (n) => nodes.findIndex((o) => o.t === 'skill' && o.p === n.p);
    /** Gives a node a rank: a choice needs its skill, only one choice of a group is kept, and a skill leaves with its choices. */
    const set = (i, to) => {
      const n = nodes[i], next = { ...cur.picks };
      st.sel = i;
      if (opt.choose) { const p = opt.choose(i, to); if (p === cur.picks) render(); else change(p); return; }
      if (to > 0) {
        next[i] = Math.min(to, top(n));
        if (n.g !== undefined) nodes.forEach((o, k) => { if (k !== i && o.g === n.g) delete next[k]; });
        const k = n.t === 'mod' ? skillOf(n) : -1;
        if (k >= 0 && !next[k]) next[k] = 1;
      } else { delete next[i]; if (n.t === 'skill') nodes.forEach((o, k) => { if (o.t === 'mod' && o.p === n.p) delete next[k]; }); }
      change(next);
    };
    const { draw, w, h, P } = treeDrawing(tree, cur.picks, { ...view, kind: opt.kind || 'skills', shots, pics, st, set });
    draw.className = 'cx-world cx-draw';
    draw.style.width = `${w}px`;
    draw.style.height = `${h}px`;
    const port = el('div', { class: 'cx-port', tabIndex: 0, 'aria-label': title }, draw);
    const v = viewer(st, port, draw, w, h, { undo: () => travel(st.undo, st.redo), redo: () => travel(st.redo, st.undo) });
    const mine = Object.keys(cur.picks).map(Number).filter((i) => P[i]);
    v.start(null, () => {
      if (!mine.length || opt.whole) { v.whole(); return; }
      const xs = mine.map((i) => P[i][0]), ys = mine.map((i) => P[i][1]), e = 130;
      v.fit(Math.min(...xs) - e, Math.min(...ys) - e, Math.max(...xs) - Math.min(...xs) + 2 * e, Math.max(...ys) - Math.min(...ys) + 2 * e);
    });
    // the chosen node, with its rank
    const i = st.sel, n = i !== undefined && nodes[i] && nodes[i].n ? nodes[i] : null;
    const bar = el('div', { class: 'cx-glyphbar' });
    if (!n) bar.append(el('p', { class: 'hint' }, opt.pick || T('cx.st.pick')));
    else {
      const rank = cur.picks[i] || 0, most = top(n), of = n.t === 'mod' ? nodes[skillOf(n)] : null;
      const input = el('input', { class: 'uq-search cx-num', type: 'number', min: 0, max: most, value: rank, 'aria-label': T('cx.st.rank') });
      input.addEventListener('change', () => set(i, Math.min(most, Math.max(0, Math.floor(Number(input.value)) || 0))));
      bar.append(el('div', { class: 'cx-inline' }, el('b', {}, of ? `${L(of.n)} · ${L(n.n)}` : L(n.n)),
        most > 1 ? [el('span', {}, T('cx.st.rank')), btn('small ghost', '−', () => set(i, rank - 1), { disabled: !rank, 'aria-label': '−1' }), input, btn('small ghost', '+', () => set(i, rank + 1), { disabled: rank >= most, 'aria-label': '+1' })]
          : btn('small', T(rank ? 'cx.st.off' : 'cx.st.on'), () => set(i, rank ? 0 : 1))), el('div', { class: 'cx-glyphtext' }, lines(nodeText(n, rank || 1))));
    }
    const base = opt.kind ? opt.caught : char.skillTree, caught = base && base.for === cur.for ? base.picks : null;
    return el('div', { class: `card-plain cx-tree5${st.full ? ' full' : ''}` },
      el('div', { class: 'row-between cx-head' }, el('div', {}, el('h3', {}, title), el('p', { class: 'hint' }, opt.hint || T('cx.st.hint'))), opt.points === false ? null : el('b', { class: 'cx-pts' }, T('cx.pt.points', { n: `${B.treeStats(tree, cur.picks).points}${opt.points ? `/${opt.points}` : ''}` }))),
      el('div', { class: 'cx-tools' }, v.tools(), caught ? tool(T('cx.pt.capture'), T('cx.st.captureHint'), () => change({ ...caught })) : null), port, bar);
  }

  // ---- the five boards as one tree ----
  const CELL = 40, BOARD = CELL * B.N; // size of a node and of a board in the tree, before zooming
  function treeCard(C, all, stats, tr, generate) {
    const cls = char.cls;
    let pos = char.paragonTree.pos;
    if (!Tree.valid(cls, all, pos)) { const made = Tree.arrange(cls, all); if (made) { pos = made.pos; tr.unsure = made.unsure; } }
    if (!Tree.valid(cls, all, pos)) return el('div', { class: 'card-plain ch-warn' }, el('span', {}, T('cx.pt.fail')));
    const sel = tr.sel ?? 0, b = all[sel];
    const start = Tree.startOf(cls, all);
    // every change can be taken back; the boards are the same as in the board by board view
    const apply = async (boards, places = pos, back) => {
      const old = { boards: all, pos };
      if (boards !== all && !(await save('paragon', boards))) return;
      if (places !== char.paragonTree.pos && !(await save('paragonTree', { pos: places }))) return;
      if (back) back.push(old); else { tr.undo.push(old); tr.redo = []; if (tr.undo.length > 60) tr.undo.shift(); }
      tr.moving = false;
      render();
    };
    const edit = (patch, i = sel) => apply(all.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    const travel = (from, to) => { const s = from.pop(); if (s) apply(s.boards, s.pos, to); };

    // --- the picture ---
    const x0 = Math.min(...pos.map((p) => p[0])), y0 = Math.min(...pos.map((p) => p[1]));
    const W = (Math.max(...pos.map((p) => p[0])) - x0 + 1) * BOARD, H = (Math.max(...pos.map((p) => p[1])) - y0 + 1) * BOARD;
    const spot = (p) => [(p[0] - x0) * BOARD, (p[1] - y0) * BOARD];
    const world = el('div', { class: 'cx-world' });
    const port = el('div', { class: `cx-port${tr.moving ? ' moving' : ''}`, tabIndex: 0, 'aria-label': T('cx.pt.title') }, world);
    const cells = new Map();
    const drawn = new Set();
    const kept = [0, 1, 2, 3, 4].map((i) => `board-${i}`);
    const shots = Look.open(kept.flatMap(shotsOf), kept.flatMap(picsOf));
    all.forEach((x, i) => {
      const def = C.boards.find((d) => d.id === x.id), [left, top] = spot(pos[i]);
      const s = svg('svg', { viewBox: `0 0 ${BOARD} ${BOARD}`, class: 'cx-board' });
      const on = new Set(x.on);
      if (start >= 0 && Tree.at(start)[0] === i) on.add(Tree.at(start)[1]);
      for (const [k, node] of Object.entries(def.cells)) {
        const c = Number(k), n = Db.NODES[node], t = B.turned(c, x.rot);
        const g = svg('g', { class: `cx-cell r-${n.r}${on.has(c) ? ' on' : ''}`, role: 'button', tabindex: -1, 'aria-pressed': String(on.has(c)), 'aria-label': n.n ? L(n.n) : T(`cx.pa.k.${n.r}`) }, svg('circle', { cx: ((t % B.N) + 0.5) * CELL, cy: (Math.floor(t / B.N) + 0.5) * CELL, r: CELL * 0.42 }));
        g.dataset.n = Tree.id(i, c);
        cells.set(Tree.id(i, c), g);
        tip(g, () => nodeTip(n, i), NODE_CLS[n.r]);
        s.append(g);
      }
      const box = el('div', { class: `cx-tboard${i === sel ? ' sel' : ''}` }, s, el('button', { type: 'button', class: 'cx-tname', on: { click: () => { tr.sel = i; tr.moving = false; render(); } } }, `${i + 1} · ${L(def.n)}`));
      box.style.cssText = `left:${left}px;top:${top}px;width:${BOARD}px;height:${BOARD}px`;
      const socket = B.socketOf(def), level = x.glyph && on.has(socket) ? x.glyph.level : 0;
      if (level) {
        const t = B.turned(socket, x.rot), tag = el('div', { class: 'cx-gtag' }, `${L(C.glyphs.find((q) => q.id === x.glyph.id).n)} ${level}`);
        tag.style.left = `${(((t % B.N) + 0.5) / B.N) * 100}%`;
        tag.style.top = `${((Math.floor(t / B.N) + 1) / B.N) * 100}%`;
        box.append(tag);
      }
      world.append(box);
      // a board is only drawn again when it changes
      const key = JSON.stringify([x.id, x.rot, [...on], level, fr(), kept.flatMap(shotsOf).map((q) => [q.n, q.at])]);
      drawn.add(key);
      if (tr.cv.has(key)) box.prepend(tr.cv.get(key));
      else shots.then((list) => { const cv = Look.board(def, { ...x, on: [...on] }, level ? B.inRange(def, level) : new Set(), Look.boardIcons(cls, list), CELL, fr(), 1.25); tr.cv.set(key, cv); box.prepend(cv); });
    });
    for (const k of tr.cv.keys()) if (!drawn.has(k)) tr.cv.delete(k);
    // passages between boards
    all.forEach((x, i) => [1, 2].forEach((side) => {
      const [dx, dy] = Tree.SIDES[side], k = pos.findIndex((p) => p[0] === pos[i][0] + dx && p[1] === pos[i][1] + dy);
      if (k < 0 || Tree.gate(cls, x, side) < 0 || Tree.gate(cls, all[k], (side + 2) % 4) < 0) return;
      const [l, t] = spot(pos[i]), open = Tree.opened(cls, x, side) && Tree.opened(cls, all[k], (side + 2) % 4);
      const link = el('i', { class: `cx-link${open ? ' on' : ''}${dy ? ' down' : ''}` });
      link.style.left = `${l + (dx ? BOARD : BOARD / 2)}px`;
      link.style.top = `${t + (dy ? BOARD : BOARD / 2)}px`;
      world.append(link);
    }));
    if (tr.moving) for (const o of Tree.spots(cls, all, pos, sel)) {
      const g = el('button', { type: 'button', class: `cx-ghost${o.swap === null ? '' : ' swap'}`, on: { click: () => apply(all, o.pos) } }, o.swap === null ? T('cx.pt.here') : T('cx.pt.swap', { n: o.swap + 1 }));
      const [l, t] = spot(o.p);
      g.style.cssText = `left:${l}px;top:${t}px;width:${BOARD}px;height:${BOARD}px`;
      world.append(g);
    }

    const v = viewer(tr, port, world, W, H, { edge: tr.moving ? BOARD : 0, undo: () => travel(tr.undo, tr.redo), redo: () => travel(tr.redo, tr.undo) });

    // --- buy and take off ---
    const nodeOf = (e) => { const g = e.target.closest && e.target.closest('.cx-cell'); return g ? Number(g.dataset.n) : null; };
    const flip = (n) => { tr.sel = Tree.at(n)[0]; apply(Tree.toggle(cls, all, pos, n)); };
    port.addEventListener('click', (e) => {
      const n = nodeOf(e);
      if (n === null || tr.moving) return;
      const [i, c] = Tree.at(n), x = all[i];
      if (x.on.includes(c) && B.socketOf(C.boards.find((d) => d.id === x.id)) === c) { // the glyph is chosen above the tree
        tr.sel = i; render();
        const s = document.getElementById('cx-glyph');
        if (s) { s.focus(); try { s.showPicker(); } catch { /* it has the focus */ } }
        return;
      }
      if (n !== start) flip(n);
    });
    port.addEventListener('contextmenu', (e) => { e.preventDefault(); const n = nodeOf(e); if (n !== null && !tr.moving && all[Tree.at(n)[0]].on.includes(Tree.at(n)[1])) flip(n); });
    // the way to a node lights up before it is bought
    const cost = el('span', { class: 'hint' });
    let hot = [];
    port.addEventListener('pointerover', (e) => {
      const n = nodeOf(e);
      hot.forEach((k) => cells.get(k).classList.remove('way'));
      hot = n === null || tr.moving || n === start || all[Tree.at(n)[0]].on.includes(Tree.at(n)[1]) ? [] : Tree.way(cls, all, pos, n);
      hot.forEach((k) => cells.get(k).classList.add('way'));
      cost.textContent = hot.length ? T('cx.pt.cost', { n: hot.length }) : '';
    });

    // --- tools ---
    const def = C.boards.find((d) => d.id === b.id), socket = B.socketOf(def);
    const others = new Set(all.filter((_x, i) => i !== sel).map((x) => x.id));
    const first = start >= 0 && Tree.at(start)[0] === sel;
    const pick = el('select', { class: 'select', 'aria-label': T('cx.pt.board'), on: { change: () => swapBoard(pick.value) } }, C.boards.filter((x) => !others.has(x.id)).map((x) => el('option', { value: x.id }, L(x.n))));
    pick.value = b.id;
    const refuse = () => { toast(T('cx.pt.cut'), '', '#ffb454'); pick.value = b.id; };
    // a change that would cut a board off from the others is only made with a layout that holds
    const change = (patch) => {
      const next = all.map((x, i) => (i === sel ? { ...x, ...patch } : x));
      if (Tree.valid(cls, next, pos)) { apply(next); return; }
      const made = Tree.arrange(cls, next);
      if (made) { toast(T('cx.pt.again2')); apply(next, made.pos); } else refuse();
    };
    const swapBoard = (id) => change({ id, rot: 0, on: [], glyph: null, glyphOk: true });
    const open = socket >= 0 && b.on.includes(socket);
    const info = stats.boards.find((x) => x.at === sel);
    const setGlyph = (glyph) => {
      const base = glyph && !open ? Tree.toggle(cls, all, pos, Tree.id(sel, socket)) : all;
      apply(base.map((x, i) => (i === sel ? { ...x, glyph, glyphOk: true } : x)));
    };
    const lost = Tree.loose(cls, all, pos);
    lost.forEach((n) => cells.get(n) && cells.get(n).classList.add('loose'));
    // as captured: nodes and rotation of each board whose screenshot is still here
    const caught = all.map((x, i) => { const s = shotsOf(`board-${i}`).slice(-1)[0]; return s && s.map && s.map.board === x.id && s.map.on.length ? { ...x, rot: s.map.rot, on: s.map.on } : x; });
    const toCapture = () => { const made = Tree.valid(cls, caught, pos) ? { pos } : Tree.arrange(cls, caught); if (made) apply(caught, made.pos); else refuse(); };

    const card = el('div', { class: `card-plain cx-tree5${tr.full ? ' full' : ''}` },
      el('div', { class: 'row-between cx-head' }, el('div', {}, el('h3', {}, T('cx.pt.title')), el('p', { class: 'hint' }, T('cx.pt.hint'))), el('b', { class: 'cx-pts' }, T('cx.pt.points', { n: stats.points }))),
      tr.unsure ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.pt.unsure')), btn('small ghost', 'OK', () => { tr.unsure = false; render(); })) : null,
      lost.length ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.pt.loose', { n: lost.length }))) : null,
      el('div', { class: 'cx-tools' }, v.tools(),
        caught.some((x, i) => x !== all[i]) ? tool(T('cx.pt.capture'), T('cx.pt.captureHint'), toCapture) : null, tool(T('cx.pt.again'), T('cx.pt.againHint'), generate), cost),
      el('div', { class: 'cx-tools' }, el('b', {}, T('cx.pa.board', { n: sel + 1 })), pick, tool(`⟲ ${T('cx.pa.turn')}`, T('cx.pt.left'), () => change({ rot: (b.rot + 3) % 4 }), first), tool(`⟳ ${T('cx.pa.turn')}`, T('cx.pt.right'), () => change({ rot: (b.rot + 1) % 4 }), first),
        tool(T(tr.moving ? 'ch.cancel' : 'cx.pt.move'), T('cx.pt.moveHint'), () => { tr.moving = !tr.moving; if (tr.moving) tr.view = null; render(); }, first),
        tool(T('cx.pt.empty'), T('cx.pt.emptyHint'), () => edit({ on: first ? [Tree.at(start)[1]] : [] })), tr.moving ? el('span', { class: 'hint' }, T('cx.pt.moveHint')) : null),
      port, socket >= 0 ? glyphBar(C, b, open, info, setGlyph) : null);
    v.start(() => { if (tr.focus !== undefined) { const [l, t] = spot(pos[tr.focus]); delete tr.focus; v.fit(l, t, BOARD, BOARD); } });
    return card;
  }

  // Every glyph at once: raising one in the game is a matter of changing its level here
  function glyphList(C, all, stats) {
    const mine = all.map((b, i) => ({ b, i, g: b && b.glyph && C.glyphs.find((x) => x.id === b.glyph.id) })).filter((x) => x.g);
    if (!mine.length) return null;
    return el('div', { class: 'card-plain' }, el('h3', {}, T('cx.pa.glyphs')), el('p', { class: 'hint' }, T('cx.pa.glyphsHint')),
      el('div', { class: 'cx-glyphs' }, mine.map(({ b, i, g }) => {
        const info = stats.boards.find((x) => x.at === i), on = info && info.glyph;
        const level = el('input', { class: 'uq-search cx-num', type: 'number', min: 1, max: 150, value: b.glyph.level, 'aria-label': `${L(g.n)}: ${T('cx.pa.level')}` });
        const set = async (n) => { if (await save('paragon', all.map((x, k) => (k === i ? { ...b, glyph: { ...b.glyph, level: Math.min(150, Math.max(1, Math.floor(n) || 1)) } } : x)))) render(); };
        level.addEventListener('change', () => set(Number(level.value)));
        return el('div', {}, el('b', {}, L(g.n)), el('span', { class: 'hint' }, `${T('cx.pa.board', { n: i + 1 })} · ${L(C.boards.find((x) => x.id === b.id).n)}`),
          el('span', { class: 'cx-inline' }, btn('small ghost', '−', () => set(b.glyph.level - 1), { 'aria-label': '−1' }), level, btn('small ghost', '+', () => set(b.glyph.level + 1), { 'aria-label': '+1' })),
          el('span', {}, on && on.total != null ? T(on.from ? 'cx.pa.total' : 'cx.pa.value', { v: num(on.total), n: num(on.inside || 0), stat: on.from ? T(`ch.st.${on.from}`) : '' }) : T('cx.pa.off')));
      })));
  }

  // The glyph sits in the board: which one and its level, chosen right there. Everything follows as soon as it changes.
  function glyphBar(C, b, open, info, set) {
    // a glyph can only be used once
    const used = new Set((char.paragon || []).filter((x) => x && x.glyph && x.id !== b.id).map((x) => x.glyph.id));
    const list = C.glyphs.filter((x) => !used.has(x.id)).sort((x, y) => L(x.n).localeCompare(L(y.n), lang()));
    const cur = b.glyph && C.glyphs.find((x) => x.id === b.glyph.id);
    const pick = el('select', { class: 'select', id: 'cx-glyph', on: { change: () => set(pick.value === '-' || !pick.value ? null : { id: pick.value, level: b.glyph ? b.glyph.level : 1 }) } },
      b.glyphOk || cur ? null : el('option', { value: '' }, T('cx.pa.pickGlyph')), el('option', { value: '-' }, T('cx.pa.noGlyph')), list.map((x) => el('option', { value: x.id }, L(x.n))));
    pick.value = cur ? cur.id : b.glyphOk ? '-' : '';
    const text = el('div', { class: 'cx-glyphtext' });
    const level = el('input', { class: 'uq-search cx-num', type: 'number', min: 1, max: 150, disabled: !cur, 'aria-label': T('cx.pa.level') });
    const slide = el('input', { type: 'range', min: 1, max: 150, disabled: !cur, 'aria-label': T('cx.pa.level') });
    const fit = (v) => Math.min(150, Math.max(1, Math.floor(Number(v)) || 1));
    const show = (n) => text.replaceChildren(...(cur ? [statText('ch-stat', L(B.fill(cur.a.d, B.glyphValue(cur, n)))), cur.x ? statText('ch-stat', `${cur.q.map(([a, v]) => `${v} ${T(`ch.st.${a}`)}`).join(' + ')}${fr() ? ' :' : ':'} ${L(cur.x)}`) : null, el('p', { class: 'hint' }, T('cx.pa.radius', { n: B.radius(n) }))].filter(Boolean) : []));
    level.value = cur ? b.glyph.level : '';
    slide.value = cur ? b.glyph.level : 1;
    level.addEventListener('input', () => { slide.value = fit(level.value); show(fit(level.value)); });
    slide.addEventListener('input', () => { level.value = slide.value; show(fit(slide.value)); });
    for (const x of [level, slide]) x.addEventListener('change', () => { if (cur) set({ id: cur.id, level: fit(x.value) }); });
    show(cur ? b.glyph.level : 1);
    const g = info && info.glyph;
    return el('div', { class: `cx-glyphbar${b.glyphOk || !open ? '' : ' ask'}` },
      el('div', { class: 'cx-inline' }, el('b', {}, T('cx.pa.glyph')), pick, el('span', {}, T('cx.pa.level')), level, slide), text,
      g ? el('p', { class: 'hint' }, [g.total != null && g.from ? T('cx.pa.total', { v: num(g.total), n: num(g.inside), stat: T(`ch.st.${g.from}`) }) : '', ...g.need.map(([a, n, h]) => T(h >= n ? 'cx.pa.met' : 'cx.pa.unmet', { n, have: num(h), stat: T(`ch.st.${a}`) }))].filter(Boolean).join(' '))
        : el('p', { class: 'hint' }, T(open ? 'cx.pa.glyphHint' : 'cx.pa.noSocket')));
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
    const fix = (s) => { st.slot = s; st.res = null; st.edit = mine[s]; st.image = pics[s] || null; st.fixing = true; render(); };
    const chips = el('div', { class: 'ch-progress' }, Charms.SLOTS.map((s) => el('button', { type: 'button', class: `chip${s === slot && (st.open || st.res || st.edit) ? ' on' : ''}${mine[s] ? ' done' : ''}`, on: { click: () => start(s) } }, `${mine[s] ? '✓ ' : ''}${name(s)}`)));
    const out = [el('div', { class: 'card-plain' }, el('h3', {}, T('cx.ch.title')), el('p', { class: 'hint' }, T('cx.ch.hint')), chips)];
    // the simulator, made from what is captured
    const sim = (st.sim = st.sim || { open: !!char.talismanSim, undo: [], redo: [] });
    const worn = Charms.SLOTS.slice(1).filter((s) => mine[s]).length;
    if (char.talismanSim) out.push(tabsOf(sim, 'cx.ts.tab', 'cx.ts.captures'));
    else if (worn) out.push(readyCard('cx.ts.ready', 'cx.ts.readyHint', 'cx.ts.go', async () => { if (await save('talismanSim', { charms: mine })) { Object.assign(sim, { open: true, undo: [], redo: [], sel: null }); render(); } }));
    if (char.talismanSim && sim.open) return [out[0], out[1], ...talismanSim(sim)];
    const body = charmBody;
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
      const sets = B.charmStats(mine, char.setExtra, char.gear, char.cls).sets;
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
    const stats = B.charmStats(mine, char.setExtra, char.gear, char.cls);
    if (stats.sets.length) out.push(el('div', { class: 'card-plain' }, el('h3', {}, T('cx.ch.sets')), el('p', { class: 'hint' }, T('cx.ch.setsHint')), stats.sets.map((s) => setBox(s, async (n) => { if (await save('setExtra', { ...(char.setExtra || {}), [s.set]: n })) render(); }))));
    out.push(recapCard(T('cx.ch.recap'), { rows: stats.rows, effects: stats.effects }, T('cx.ch.none')));
    return out;
  }
  /** A set: its pieces, corrected with - and +, and its bonuses. more: added under its name. */
  function setBox(s, put, more) {
    const S = Db.SETS[s.set], top = S.tiers[S.tiers.length - 1][0];
    const change = (d) => put(Math.max(0, s.count - s.worn + d));
    return el('div', { class: 'cx-set' }, el('div', { class: 'cx-inline' }, el('b', {}, L(S.n)), btn('small ghost', '−', () => change(-1), { disabled: s.count <= s.worn, 'aria-label': T('cx.ch.less') }), el('span', { class: 'cx-count' }, T(s.count === 1 ? 'cx.ch.count1' : 'cx.ch.count', { n: s.count })), btn('small ghost', '+', () => change(1), { disabled: s.count >= top, 'aria-label': T('cx.ch.plus') }),
      s.count > s.worn ? el('small', { class: 'hint' }, T(s.gear ? 'cx.ts.fromGear' : 'cx.ts.added', { n: s.count - s.worn })) : null), more || null,
    s.tiers.map(([need, t, on, real]) => el('div', { class: `cx-tier${on ? ' on' : ''}` }, el('b', { title: real === need ? null : T('cx.ts.lessHint') }, `${on ? '✓' : ''} (${real === need ? need : `${real}*`})`), el('div', {}, ...lines(L(t))))));
  }

  // ---- the talisman simulator: a seal, six charms, and every set of the class ----
  function talismanSim(st) {
    const mine = char.charms || {}, caught = (char.talismanSim && char.talismanSim.charms) || {};
    const RING = Charms.SLOTS.slice(1);
    const stats = B.charmStats(mine, char.setExtra, char.gear, char.cls), rules = stats.rules;
    const name = (s) => T(`cx.c.${s}`);
    const nameOf = (it) => (it.ref ? it.ref[lang()] || it.ref.en : it.name) || T('cx.c.unnamed');
    const same = (a, b) => !!a && !!b && (a.ref ? a.ref.en : a.name) === (b.ref ? b.ref.en : b.name);
    const isUnique = (it) => it && it.type !== 'seal' && it.set == null && !!it.ref;
    const foreign = (it) => it && it.set != null && Db.SETS[it.set].cls && Db.SETS[it.set].cls !== char.cls;
    const setOn = (k) => { const s = stats.sets.find((x) => x.set === k); return !!s && s.tiers.some((t) => t[2]); };

    // --- changes ---
    // the count that a captured charm showed stands for the pieces around it then: it becomes pieces that the player can correct
    const settle = () => {
      const extra = { ...(char.setExtra || {}) };
      for (const s of stats.sets) if (extra[s.set] == null && s.count > s.worn + s.gear) extra[s.set] = s.count - s.worn;
      return { charms: Object.fromEntries(Object.entries(mine).map(([k, it]) => [k, { ...it, setCount: null }])), extra };
    };
    const now = () => ({ charms: mine, extra: char.setExtra || {} });
    const put = async (next) => {
      if (JSON.stringify(next.extra) !== JSON.stringify(char.setExtra || {}) && !(await save('setExtra', next.extra))) return;
      if (await save('charms', next.charms)) render();
    };
    const travel = (from, to) => { const p = from.pop(); if (p) { to.push(now()); st.edit = null; put(p); } };
    const change = (fill) => {
      const next = settle();
      fill(next);
      st.undo.push(now()); st.redo = []; if (st.undo.length > 60) st.undo.shift();
      st.edit = null;
      put(next);
    };
    /** A charm or seal of the list; its stats come back when it is one of the captured ones. */
    const made = (e, slot) => {
      const old = Object.values(caught).find((it) => it.ref && it.ref.en === e.en);
      return { ...(old || { ...blankCharm(slot), name: e[lang()], ref: { kind: 'charm', en: e.en, fr: e.fr }, set: e.set, rarity: e.set != null ? 'set' : 'rare' }), setCount: null, point: (caught[slot] || {}).point || null };
    };
    const wear = (slot, e) => { st.sel = slot; change((n) => { if (e) n.charms[slot] = made(e, slot); else delete n.charms[slot]; }); };
    const free = () => (st.sel && st.sel !== 'seal' && !mine[st.sel] && !locked.has(st.sel) ? st.sel : RING.find((s) => !mine[s] && !locked.has(s)));
    const toggle = (e) => {
      const on = RING.find((s) => mine[s] && mine[s].ref && mine[s].ref.en === e.en);
      if (on) { wear(on, null); return; }
      const slot = free() || (st.sel && st.sel !== 'seal' ? st.sel : null);
      if (slot) wear(slot, e); else toast(T('cx.ts.fullUp'), '', '#ffb454');
    };

    // --- the wheel ---
    const at = Charms.places(caught);
    const worn = RING.filter((s) => mine[s]);
    // the places that the seal doesn't open: the empty ones, from the end
    const locked = new Set(RING.filter((s) => !mine[s]).slice(Math.max(0, rules.slots - worn.length)));
    const spot = (s) => (s === 'seal' ? [50, 50] : [50 + (at[s][0] - at.seal[0]) * 195, 50 + (at[s][1] - at.seal[1]) * 168]);
    const page = D4Chars.pics().talisman;
    const wires = svg('svg', { viewBox: '0 0 100 100', class: 'cx-wires', 'aria-hidden': 'true' },
      svg('circle', { cx: 50, cy: 50, r: 46.5 }), svg('circle', { cx: 50, cy: 50, r: 44.8 }), svg('circle', { cx: 50, cy: 50, r: 22, class: 'in' }),
      svg('polygon', { points: RING.map(spot).sort((a, b) => Math.atan2(a[1] - 50, a[0] - 50) - Math.atan2(b[1] - 50, b[0] - 50)).map((p) => p.join(',')).join(' ') }),
      RING.map((s) => { const [x, y] = spot(s), it = mine[s]; return svg('line', { x1: 50, y1: 50, x2: x, y2: y, class: !it ? '' : it.set != null && setOn(it.set) ? 'set' : 'on' }); }));
    const wheel = el('div', { class: 'cx-wheel' }, wires);
    for (const s of Charms.SLOTS) {
      const it = mine[s], [x, y] = spot(s), colour = it ? `r-${s === 'seal' ? 'unique' : it.set != null ? 'set' : 'legendary'}` : '';
      const b = el('button', { type: 'button', class: `cx-gem${s === 'seal' ? ' seal' : ''}${it ? ` has ${colour}` : ''}${it && it.set != null && setOn(it.set) ? ' lit' : ''}${st.sel === s ? ' picked' : ''}${locked.has(s) ? ' shut' : ''}`, 'aria-pressed': String(st.sel === s), 'aria-label': `${name(s)}${it ? `: ${nameOf(it)}` : ''}`,
        on: { click: () => { st.sel = s; st.edit = null; render(); }, contextmenu: (ev) => { ev.preventDefault(); if (it) wear(s, null); } } });
      const face = el('i', {}, it ? '' : locked.has(s) ? '🔒' : '+');
      if (it && page && same(it, caught[s])) { // cut from the player's own picture of the talisman
        const w = s === 'seal' ? 0.17 : 0.125, h = w * 1.03, [px, py] = at[s];
        Object.assign(face.style, { backgroundImage: `url(${page})`, backgroundSize: `${100 / w}% ${100 / h}%`, backgroundPosition: `${((px - w / 2) / (1 - w)) * 100}% ${((py - h / 2) / (1 - h)) * 100}%` });
      } else if (it) face.textContent = s === 'seal' ? '✦' : nameOf(it).replace(/^(the|le|la|les) |^l’/i, '')[0].toUpperCase();
      b.append(face, el('span', {}, it ? nameOf(it) : locked.has(s) ? T('cx.ts.shut') : name(s)));
      b.style.left = `${x}%`; b.style.top = `${y}%`;
      if (it) tip(b, () => [el('div', { class: 'uq-pop-label' }, name(s)), ...charmBody(it)], colour);
      wheel.append(b);
    }

    // --- the chosen piece ---
    const s = st.sel, bar = el('div', { class: 'cx-glyphbar' });
    if (!s) bar.append(el('p', { class: 'hint' }, T('cx.ts.pick')));
    else {
      const it = mine[s];
      const all = Charms.LIST.filter((e) => (e.kind === 'seal') === (s === 'seal') && (e.set == null || !Db.SETS[e.set].cls || Db.SETS[e.set].cls === char.cls));
      const opt = (e) => el('option', { value: e.en, disabled: RING.some((k) => k !== s && mine[k] && mine[k].ref && mine[k].ref.en === e.en) }, e[lang()]);
      const byName = (a, b) => a[lang()].localeCompare(b[lang()], lang());
      const order = [...new Set(all.map((e) => e.set).filter((k) => k != null))].sort((a, b) => !!Db.SETS[b].cls - !!Db.SETS[a].cls);
      const pick = el('select', { class: 'select', 'aria-label': name(s), on: { change: () => wear(s, all.find((e) => e.en === pick.value) || null) } }, el('option', { value: '' }, it && !it.ref ? nameOf(it) : T('cx.ts.empty')),
        order.map((k) => el('optgroup', { label: L(Db.SETS[k].n) }, all.filter((e) => e.set === k).map(opt))),
        s === 'seal' ? all.sort(byName).map(opt) : el('optgroup', { label: T('cx.ts.uniques') }, all.filter((e) => e.set == null).sort(byName).map(opt)));
      pick.value = it && it.ref ? it.ref.en : '';
      bar.append(el('div', { class: 'cx-inline' }, el('b', {}, name(s)), pick, it ? btn('small ghost', T('cx.ts.stats'), () => { st.edit = s; render(); }) : null, it ? btn('small ghost', T('ch.ed.remove'), () => wear(s, null)) : null));
      if (it) bar.append(el('div', { class: 'cx-glyphtext' }, ...charmBody(it).slice(1), it.stats.length || it.power ? null : el('p', { class: 'hint' }, T('cx.ts.noStats'))));
    }

    // --- the sets ---
    const rowOf = (k) => stats.sets.find((x) => x.set === k) || { set: k, worn: 0, gear: 0, count: 0, tiers: Db.SETS[k].tiers.map(([n, t]) => [n, t, false, Math.max(2, n - rules.less)]) };
    const chips = (k) => el('div', { class: 'ch-progress cx-setchips' }, Charms.LIST.filter((e) => e.set === k).map((e) => { const on = RING.some((r) => mine[r] && mine[r].ref && mine[r].ref.en === e.en); return el('button', { type: 'button', class: `chip${on ? ' done' : ''}`, 'aria-pressed': String(on), on: { click: () => toggle(e) } }, `${on ? '✓ ' : '+ '}${e[lang()]}`); }));
    const ids = Db.SETS.map((_x, k) => k).filter((k) => !Db.SETS[k].cls || Db.SETS[k].cls === char.cls);
    const box1 = (k) => setBox(rowOf(k), (n) => change((x) => { x.extra[k] = n; }), chips(k));
    const mineSets = stats.sets.map((x) => x.set), rest = ids.filter((k) => !mineSets.includes(k)).sort((a, b) => !!Db.SETS[b].cls - !!Db.SETS[a].cls);
    const active = stats.sets.reduce((n, x) => n + x.tiers.filter((t) => t[2]).length, 0);
    const more = el('details', { class: 'cx-more', open: st.more !== undefined ? st.more : !mineSets.length, on: { toggle: () => { st.more = more.open; } } }, el('summary', {}, T('cx.ts.others', { n: rest.length })), rest.map(box1));
    const panelSets = el('div', { class: 'cx-setlist' }, el('h4', {}, T('cx.ts.active', { n: active })), mineSets.map(box1), more);
    panelSets.addEventListener('scroll', () => { st.top = panelSets.scrollTop; });
    setTimeout(() => { panelSets.scrollTop = st.top || 0; }, 0);

    // --- what the game wouldn't allow ---
    const uniques = worn.filter((x) => isUnique(mine[x])).length, wrong = worn.filter((x) => foreign(mine[x]));
    const warn = [worn.length > rules.slots ? T('cx.ts.tooMany', { n: worn.length, max: rules.slots }) : '', uniques > rules.uniques ? T('cx.ts.tooUnique', { n: uniques, max: rules.uniques }) : '', wrong.length ? T('cx.ts.foreign', { list: wrong.map((x) => nameOf(mine[x])).join(', ') }) : ''].filter(Boolean);
    const out = [el('div', { class: 'card-plain cx-talsim' },
      el('div', { class: 'row-between cx-head' }, el('div', {}, el('h3', {}, T('cx.ts.title')), el('p', { class: 'hint' }, T('cx.ts.hint'))), el('b', { class: 'cx-pts' }, T('cx.ts.count', { n: worn.length, max: rules.slots }))),
      warn.map((w) => el('div', { class: 'ch-warn' }, el('span', {}, w))),
      el('div', { class: 'cx-tools' }, tool('↶', T('cx.pt.undo'), () => travel(st.undo, st.redo), !st.undo.length), tool('↷', T('cx.pt.redo'), () => travel(st.redo, st.undo), !st.redo.length), tool(T('cx.pt.capture'), T('cx.ts.captureHint'), () => change((n) => { n.charms = { ...caught }; n.extra = {}; }))),
      el('div', { class: 'cx-simrow' }, el('div', {}, wheel, bar), panelSets))];
    if (st.edit && mine[st.edit]) out.push(charmEdit(mine[st.edit], name(st.edit), same(mine[st.edit], caught[st.edit]) ? (D4Chars.pics().charms || {})[st.edit] : null, () => { st.edit = null; render(); }, (it) => { const at1 = st.edit; change((n) => { n.charms[at1] = { ...it, setCount: null }; }); }));
    out.push(recapCard(T('cx.ch.recap'), { rows: stats.rows, effects: stats.effects }, T('cx.ch.none')));
    return out;
  }
  const charmBody = (it) => [el('div', { class: 'ch-name' }, (it.ref ? it.ref[lang()] || it.ref.en : it.name) || T('cx.c.unnamed')), el('div', { class: 'uq-pop-type' }, [T(it.type === 'seal' ? 'cx.c.seal' : it.set != null ? 'cx.ch.set' : 'cx.ch.charm'), it.set != null ? L(Db.SETS[it.set].n) : '', it.itemPower ? `${num(it.itemPower)} ${T('ch.ed.power').toLowerCase()}` : ''].filter(Boolean).join(' · ')), ...it.stats.map((x) => D4Chars.statRow(x, true)), it.power ? statText('ch-power', it.power.text) : null];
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
    const st = (state.global = state.global || { off: readOff(), sure: false, skill: localStorage.getItem(`cx-skill-${char.id}`) ?? undefined });
    let g = B.globalStats(char, st);
    if (st.of !== g.skill) { st.of = g.skill; readSizes(st); if (st.hit != null || st.dot != null) g = B.globalStats(char, st); }
    const total = R.slotsFor(char.cls).length, low = !B.fullLevel(char);
    const src = [['chars', T('ch.pieces', { n: g.src.gear, total }), g.src.gear], ['skills', T('cx.gl.points', { n: g.src.skills }), g.src.skills], ['paragon', T('cx.gl.boards', { n: g.src.paragon }), g.src.paragon], ['charms', T('cx.gl.charms', { n: g.src.charms }), g.src.charms], ['mercs', T('cx.gl.points', { n: g.src.merc }), g.src.merc], ['season', T('cx.gl.points', { n: g.src.season }), g.src.season]];
    const rows = g.rows.filter((r) => !r.mult), mult = g.rows.filter((r) => r.mult);
    const sheet = Object.entries(char.stats || {}).filter(([k]) => B.MAIN.includes(k) || ['weaponDamage', 'toughness'].includes(k));
    return [
      el('div', { class: 'card-plain' }, el('h3', {}, T('cx.gl.title')), el('p', { class: 'hint' }, T('cx.gl.hint')),
        el('div', { class: 'cx-src' }, src.map(([s, t, n]) => el('button', { type: 'button', class: `cx-srcb${n ? ' ok' : ''}`, on: { click: () => go(s) } }, el('b', {}, `${n ? '✓' : '○'} ${T(`cx.tab.${s}`)}`), el('small', {}, n ? t : T(low && !['chars', 'skills'].includes(s) ? 'cx.lv.out' : 'cx.gl.missing'))))),
        low ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.lv.note', { n: B.levelOf(char), max: B.MAX_LEVEL }))) : null,
        weightedGo(st), sheet.length ? [el('h4', {}, T('ch.view.sheet')), el('p', { class: 'hint' }, T('cx.gl.sheetHint')), el('dl', { class: 'ch-dl cx-dl' }, sheet.map(([k, v]) => el('div', {}, el('dt', {}, T(`ch.st.${k}`)), el('dd', {}, num(v)))))] : null),
      weightedCard(st),
      damageCard(g, st),
      // two columns side by side in a wide window, one card under the other otherwise
      el('div', { class: 'cx-cols' },
        el('div', {}, weightCard(g, st),
          mult.length ? el('div', { class: 'card-plain cx-late' }, el('h3', {}, T('cx.gl.mult')), el('p', { class: 'hint' }, T('cx.gl.multHint')), rowsBox(mult)) : null),
        el('div', {}, compareCard(st),
          el('div', { class: 'card-plain' }, el('h3', {}, T('cx.gl.sum')), el('p', { class: 'hint' }, T('cx.gl.sumHint')), rows.length ? rowsBox(rows) : el('p', { class: 'hint' }, T('cx.recapNone'))))),
      g.effects.length ? el('div', { class: 'card-plain' }, el('h3', {}, T('cx.gl.cond')), el('p', { class: 'hint' }, T('cx.gl.condHint')), effectsBox(g.effects, { fold: true })) : null];
  }

  // ---- the report that corrects these results with the game's own stats panel ----
  const weightedKey = () => `cx-weighted-${char.id}`;
  const captured = () => D4Sheet.parts(char.sheet).some((p) => p.n);
  function weightedGo() {
    const ok = captured();
    const make = () => { localStorage.setItem(weightedKey(), '1'); render(); const e = $('#cx-weighted'); if (e) e.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    return el('div', { class: 'row-end cx-wgo' }, el('p', { class: 'hint' }, T(ok ? 'sw.goHint' : 'sw.noSheet')),
      ok ? null : btn('small', T('ss.go'), () => { go('chars'); D4Chars.captureStats(); }), btn('primary', T('sw.go'), make, { disabled: !ok }));
  }
  function weightedCard(st) {
    if (!localStorage.getItem(weightedKey()) || !captured()) return null;
    const w = D4Sheet.report(char, char.sheet, st), a = w.after.sim, b = w.before.sim;
    const val = (n, pct) => (n === null ? '–' : `${num(B.round(n))}${pct ? '%' : ''}`);
    const dmg = (s, n) => (s.unit === 'percent' ? `${num(Math.round(n))}%` : num(Math.round(n)));
    const signed = (n, pct) => `${n > 0 ? '+' : ''}${val(n, pct)}`;
    const big = (k, cls) => el('div', { class: `cx-w ${cls}` }, el('b', {}, dmg(a, a.all[k])), el('span', {}, T(`cx.dm.${k}`)),
      el('small', {}, a.unit === b.unit && b.all[k] ? T('sw.was', { v: dmg(b, b.all[k]), d: a.all[k] >= 2 * b.all[k] ? `x${num(Math.round((a.all[k] / b.all[k]) * 10) / 10)}` : signed(Math.round((a.all[k] / b.all[k] - 1) * 100), true) }) : T('sw.wasPc', { v: dmg(b, b.all[k]) })));
    const parts = D4Sheet.parts(char.sheet), missing = parts.filter((p) => !p.done);
    const low = !B.fullLevel(char), empty = B.SOURCES.filter((s) => !w.before.src[s] && !(low && !['gear', 'skills'].includes(s)));
    const label = (n) => D4Sheet.label(n, lang());
    const table = (cls, head, rows) => el('div', { class: `cx-dt ${cls}` }, el('div', { class: 'head' }, head.map((h) => el('span', {}, h))), rows.map(([c, ...cells]) => el('div', { class: c }, cells.map((y) => el('span', {}, y)))));
    const pctOf = { chance: true, crit: true, vul: true, element: true };
    const flag = (r) => el('span', { class: 'cx-flag', title: T(r.level ? 'sw.f.level' : `sw.f.${r.flag}`) }, `⚑ ${signed(r.diff, r.pct)}`);
    const only = !!st.diffOnly, shown = w.rows.filter((r) => !only || r.flag);
    const main = w.skill && L(w.skills.find((n) => n[0] === w.skill) || w.skill);
    return el('div', { class: 'card-plain cx-weighted', id: 'cx-weighted' },
      el('div', { class: 'row-between' }, el('h3', {}, T('sw.title')), btn('small ghost', T('sw.hide'), () => { localStorage.removeItem(weightedKey()); render(); })),
      el('p', { class: 'hint' }, T('sw.hint')),
      missing.length ? el('div', { class: 'ch-warn' }, el('span', {}, T('sw.partial', { list: missing.map((p) => T(`ss.s.${p.id}`)).join(', ') }))) : null,
      el('h4', {}, T('sw.damage', { skill: main || T('cx.we.noSkill') })),
      el('div', { class: 'cx-ws' }, big('low', 'low'), big('avg', ''), big('high', 'high')),
      w.used.length ? [el('h4', {}, T('sw.used')), table('four', [T('sw.what'), T('sw.calc'), T('sw.game'), T('sw.effect')], w.used.map((u) => [u.same ? '' : 'top', label(u.name), u.what === 'weapon' && !u.from ? '–' : val(u.from, pctOf[u.what]), val(u.to, pctOf[u.what]), T(u.same ? 'sw.same' : 'sw.fixed')]))] : el('p', { class: 'hint' }, T('sw.noneUsed')),
      w.used.some((u) => u.what === 'weapon' && !u.same && u.from && !b.speed) ? el('p', { class: 'hint' }, T('sw.weapon')) : null,
      el('div', { class: 'row-between cx-wrow' }, el('h4', {}, w.flags ? `⚑ ${T(w.flags > 1 ? 'sw.flagsN' : 'sw.flags1', { n: w.flags })}` : `✓ ${T('sw.flags0')}`),
        el('button', { type: 'button', class: `chip${only ? ' on' : ''}`, 'aria-pressed': String(only), on: { click: () => { st.diffOnly = !only; render(); } } }, T('sw.only'))),
      el('p', { class: 'hint' }, T('sw.why')),
      empty.length ? el('p', { class: 'hint' }, T('sw.empty', { list: empty.map((s) => T(`cx.tab.${SRC_TAB[s]}`)).join(', ') })) : null,
      el('div', { class: 'ss-tables' }, D4Sheet.SECTIONS.map((s) => {
        const mine = shown.filter((r) => r.sec === s);
        return mine.length ? el('section', {}, el('h4', {}, T(`ss.s.${s}`)), table('four', [T('sw.what'), T('sw.game'), T('sw.calc'), T('sw.diff')], mine.map((r) => [r.flag ? 'top' : '', label(r.name), val(r.v, r.pct), val(r.calc, r.pct), r.flag ? flag(r) : r.calc === null ? T('sw.gameOnly') : '✓']))) : null;
      })),
      el('p', { class: 'hint' }, T('sw.limits')));
  }

  // kinds of damage that don't apply to the player's attack, remembered for each character
  const offKey = () => `cx-off-${char.id}`;
  const readOff = () => { try { return JSON.parse(localStorage.getItem(offKey())) || []; } catch { return []; } };
  const bare = (t) => t.replace(/[x+]?#\s?%/g, '').replace(/^\s*:|\s*:\s*$/g, '').trim();
  const kindName = (k) => { const w = [`+#% ${k} Damage`, `+#% Damage ${k}`, `x#% ${k} Damage Multiplier`, `x#% ${k} Damage`].map(B.wording).find((y) => y[0].replace(/^\+/, 'x') !== y[1].replace(/^\+/, 'x')); return w ? bare(L(w)) : k; };
  /** What everything amounts to together, and how much each subtab weighs in it. */
  function weightCard(g, st) {
    const t = g.total, x = (n) => `x${num(B.round(n))}`;
    const big = (v, name, sub) => el('div', { class: 'cx-w' }, el('b', {}, v), el('span', {}, name), sub ? el('small', {}, sub) : null);
    const most = Math.max(1.0001, ...g.weights.map((w) => w.damage));
    const share = (w) => Math.max(0, Math.min(100, (Math.log(Math.max(1, w.damage)) / Math.log(most)) * 100));
    const flip = (k) => { st.off = st.off.includes(k) ? st.off.filter((y) => y !== k) : [...st.off, k]; localStorage.setItem(offKey(), JSON.stringify(st.off)); render(); };
    const more = (n, unit = '') => el('span', {}, n ? `${n > 0 ? '+' : ''}${num(n)}${unit}` : '–');
    const chip = (on, name, click) => el('button', { type: 'button', class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), on: { click } }, name);
    const main = T(`ch.st.${t.main}`);
    const pick = el('select', { class: 'select', on: { change: () => { st.skill = pick.value; localStorage.setItem(`cx-skill-${char.id}`, st.skill); render(); } } }, el('option', { value: '' }, T('cx.we.noSkill')), g.skills.map((n) => el('option', { value: n[0] }, L(n))));
    pick.value = g.skill;
    return el('div', { class: 'card-plain' }, el('h3', {}, T('cx.we.title')), el('p', { class: 'hint' }, T('cx.we.hint')),
      el('div', { class: 'cx-ws' }, big(x(t.damage), T('cx.we.damage')),
        big(num(Math.round(t.attr)), main), big(`${num(B.round(t.chance))}%`, T('cx.we.crit')), big(num(Math.round(t.armor)), T('cx.we.armor')), big(num(Math.round(t.life)), T('cx.we.life'))),
      el('p', { class: 'hint' }, T('cx.we.formula', { stat: main, main: x(t.factors.main), add: x(t.factors.add), mult: x(t.factors.mult), crit: x(t.factors.crit), vul: x(t.factors.vulnerable), all: x(t.damage) })),
      el('div', { class: 'cx-wt' }, el('div', { class: 'head' }, [T('cx.we.from'), T('cx.we.share'), main, T('cx.we.crit'), T('cx.we.armor'), T('cx.we.life')].map((k) => el('span', {}, k))),
        g.weights.map((w) => el('div', { class: g.src[w.src] ? '' : 'none' }, el('button', { type: 'button', on: { click: () => go(SRC_TAB[w.src]) } }, T(`cx.tab.${SRC_TAB[w.src]}`)),
          g.src[w.src] ? [el('span', { class: 'cx-wbar' }, el('i', {}, el('u', { style: `width:${share(w)}%` })), el('b', {}, x(w.damage))), more(w.attr), more(w.chance, '%'), more(w.armor), more(w.life)] : el('span', { class: 'hint' }, T(!B.fullLevel(char) && !['gear', 'skills'].includes(w.src) ? 'cx.lv.out' : 'cx.gl.missing'))))),
      el('h4', {}, T('cx.we.when')), el('p', { class: 'hint' }, T('cx.we.whenHint')),
      g.skills.length ? el('label', { class: 'cx-inline' }, el('span', {}, T('cx.we.skill')), pick) : null,
      el('div', { class: 'ch-progress' }, chip(!st.sure, T('cx.we.cond'), () => { st.sure = !st.sure; render(); }), [...new Set(['Vulnerable', ...g.kinds])].map((k) => chip(!st.off.includes(k), kindName(k), () => flip(k)))));
  }

  /** One attack simulated: the lowest, average and highest damage, for each kind of hit, and where it comes from. */
  function damageCard(g, st) {
    const s = g.sim, pc = s.unit === 'percent';
    const v = (n) => (pc ? `${num(Math.round(n))}%` : num(Math.round(n))), x = (n) => (Math.abs(n - 1) < 0.005 ? '–' : `x${num(B.round(n))}`);
    const name = g.skill && L(g.skills.find((n) => n[0] === g.skill) || g.skill);
    const field = (what) => {
      const e = el('input', { class: 'uq-search cx-num', type: 'number', min: 0, max: 100000, step: 'any', value: s.size[what], 'aria-label': T(`cx.dm.${what}In`) });
      e.addEventListener('change', () => { const n = e.value === '' ? null : Math.max(0, Number(e.value) || 0); st[what] = n; sizes(st); render(); });
      return el('label', {}, el('span', {}, T(`cx.dm.${what}In`)), e, el('span', {}, '%'));
    };
    const big = (n, label, sub, cls) => el('div', { class: `cx-w ${cls || ''}` }, el('b', {}, v(n)), el('span', {}, label), el('small', {}, sub));
    const table = (cls, head, rows) => el('div', { class: `cx-dt ${cls}` }, el('div', { class: 'head' }, head.map((h) => el('span', {}, h))), rows.map(([c, ...cells]) => el('div', { class: c }, cells.map((y) => el('span', {}, y)))));
    const three = [T('cx.dm.low'), T('cx.dm.avg'), T('cx.dm.high')];
    const main = !s.size.hit && s.dot ? 'dot' : 'hit'; // some skills only deal damage over time
    const step = (k) => [s.steps.low[k], s.steps.avg[k], s.steps.high[k]];
    const say = (k, n) => el('span', {}, T(k), n ? el('small', {}, n) : null);
    return el('div', { class: 'card-plain' }, el('h3', {}, T('cx.dm.title')), el('p', { class: 'hint' }, T('cx.dm.hint', { skill: name || T('cx.we.noSkill') })),
      pc ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.dm.noWeapon'))) : null,
      !pc && !s.speed ? el('div', { class: 'ch-warn' }, el('span', {}, T('cx.dm.noSpeed'))) : null,
      el('div', { class: 'cx-ws' }, big(s.all.low, T('cx.dm.low'), T('cx.dm.lowHint'), 'low'), big(s.all.avg, T('cx.dm.avg'), T(s.marked ? 'cx.dm.avgHint' : 'cx.dm.avgHint2', { n: num(s.chance) })), big(s.all.high, T('cx.dm.high'), T('cx.dm.highHint'), 'high')),
      el('div', { class: 'cx-inline' }, field('hit'), field('dot')),
      el('p', { class: 'hint' }, T(st.hit != null || st.dot != null ? 'cx.dm.mine' : s.own ? 'cx.dm.own' : 'cx.dm.none', { skill: name, rank: s.own ? s.own.rank : 1 })),
      el('h4', {}, T('cx.dm.kinds')),
      table('four', [T('cx.dm.hit'), ...three], [
        ...(s.size.hit || !s.dot ? s.states : []).map((k) => [k.crit && k.vul ? 'top' : '', T(`cx.dm.k${+k.crit}${+k.vul}`), v(k.low), v(k.avg), v(k.high)]),
        ...(s.dot ? [['dot', say('cx.dm.dot', T('cx.dm.dotHint')), v(s.dot.low), v(s.dot.avg), v(s.dot.high)]] : []), ...(s.dot && s.size.hit ? [['total', T('cx.dm.both'), v(s.all.low), v(s.all.avg), v(s.all.high)]] : [])]),
      el('h4', {}, T('cx.dm.from')),
      table('four', ['', ...three], [
        ['', say('cx.dm.weapon', T(s.spread.read ? 'cx.dm.spread' : 'cx.dm.spread2')), ...step('weapon').map(v)],
        ['', T('cx.dm.skill'), ...[0, 1, 2].map(() => `${num(s.size[main])}%`)],
        ['', T(`ch.st.${g.total.main}`), ...step('main').map(x)],
        ['', T('cx.dm.add'), ...step('add').map(x)],
        ['', T('cx.dm.mult'), ...step('mult').map(x)],
        ...(main === 'dot' ? [] : [['', say('cx.dm.crit', T('cx.dm.critHint', { n: num(s.chance), all: num(B.round(s.crit.all)), base: num(s.crit.base), add: num(s.crit.add), times: num(s.crit.times) })), ...step('crit').map(x)]]),
        ['', say('cx.dm.vul', T('cx.dm.vulHint', { base: num(s.vulnerable.base), times: num(s.vulnerable.times), gain: num(B.round((s.vulnerable.gain - 1) * 100)) })), ...step('vulnerable').map(x)],
        ...(main === 'dot' ? [['', T('cx.dm.dotOnly'), ...[0, 1, 2].map(() => x(s.dot.boost))]] : []),
        ['total', T('cx.dm.total'), ...(main === 'dot' ? [s.dot.low, s.dot.avg, s.dot.high] : step('total')).map(v)]]),
      s.dot && main === 'hit' ? el('p', { class: 'hint' }, T('cx.dm.dotMore', { boost: num(B.round(s.dot.boost)) })) : null,
      el('p', { class: 'hint' }, T('cx.dm.limits')));
  }
  // the skill's own damage when the player writes it, remembered for each character and skill
  const sizeKey = (st) => `cx-size-${char.id}-${st.of || ''}`;
  const sizes = (st) => { if (st.hit == null && st.dot == null) localStorage.removeItem(sizeKey(st)); else localStorage.setItem(sizeKey(st), JSON.stringify([st.hit ?? null, st.dot ?? null])); };
  const readSizes = (st) => { let v = null; try { v = JSON.parse(localStorage.getItem(sizeKey(st))); } catch { /* none */ } [st.hit, st.dot] = Array.isArray(v) ? v : [null, null]; };

  // names of the guides: a build read in full can hold some that the shipped data doesn't have
  const uniqueFr = new Map(D4Uniques.ITEMS.map((u) => [u.en, u.fr]));
  const french = (book, n) => book[n] || uniqueFr.get(n) || D4Reference.fr(char.cls, n) || n;
  const gearName = (en) => (fr() ? uniqueFr.get(en) || french(TL.GEAR_FR, en) : en);
  const names = { stat: (n) => (fr() ? french(TL.STAT_FR, n) : n), charm: (n) => (fr() ? french(TL.CHARM_FR, n) : n), skill: (n) => (fr() ? french(TL.SKILL_FR, n) : n) };
  const Ref = D4Reference;
  document.addEventListener('d4:refbuild', (e) => { if (sub === 'global' && char && e.detail === char.cls) render(); });

  const PARTS = ['stats', 'greater', 'tempers', 'items', 'charms', 'skills', 'paragon', 'glyphs', 'mercs'];
  /** The character against the reference build of its class: the one ticked in Season Tiers S, or chosen here. */
  function compareCard(opt) {
    const st = (state.compare = state.compare || { open: false, pick: null });
    const cls = char.cls, ref = Ref.get(cls), gear = Object.keys(char.gear).length > 0;
    const card = (...kids) => el('div', { class: 'card-plain cx-compare' }, el('h3', {}, T('cx.cp.title')), ...kids.flat().filter(Boolean));
    const tiers = btn('small ghost', T('cx.cp.tiers'), () => D4App.openTab('tiers'));
    // the builds of the class, with the ticked one even when the site no longer lists it
    const listed = TL.BUILDS.filter((b) => b.cls === cls), builds = ref && !listed.some((b) => b.id === ref.entry.id) ? [ref.entry, ...listed] : listed;
    const choice = (value, change) => {
      const s = el('select', { class: 'select', 'aria-label': T('cx.cp.build'), on: { change: () => change(builds.find((b) => b.id === s.value)) } }, builds.map((b) => el('option', { value: b.id }, `${b.name[lang()] || b.name.en} · ${TL.SOURCES[b.src].name}`)));
      s.value = value;
      return el('label', { class: 'cx-inline' }, el('span', {}, T('cx.cp.build')), s);
    };
    const run = async (entry) => {
      st.open = true;
      if (entry) await Ref.mark(entry); else if (!Ref.fresh(cls)) await Ref.read(cls); else render();
    };
    const go2 = (entry) => btn('primary', T('cx.cp.go'), () => run(entry), { disabled: !gear || !(entry || ref) });
    const noGear = gear ? null : el('p', { class: 'hint' }, T('cx.cp.noGear'));

    if (!ref) {
      if (!builds.length) return card(el('p', { class: 'hint' }, T('cx.cp.noBuild')), tiers);
      const cur = builds.find((b) => b.id === st.pick) || builds[0];
      return card(el('p', { class: 'hint' }, T('cx.cp.none', { cls: T(`uq.cls.${cls}`) })), choice(cur.id, (b) => { st.pick = b.id; render(); }), el('div', { class: 'row-end' }, tiers, go2(cur)), noGear);
    }
    const site = TL.SOURCES[ref.entry.src].name, busy = Ref.busy(cls), { build } = ref;
    const pick = choice(ref.entry.id, (b) => run(b));
    if (!st.open || !gear) return card(el('p', { class: 'hint' }, T('cx.cp.hint')), choice(ref.entry.id, (b) => Ref.mark(b)), build ? el('p', { class: 'hint' }, readLine(ref)) : null, el('div', { class: 'row-end' }, tiers, go2(null)), noGear);
    if (busy) return card(pick, el('div', { class: 'cx-reading', role: 'status' }, el('i', {}), el('span', {}, T('cx.cp.reading', { site }))));

    const v = Ref.variant(cls), r = D4RefCompare.compare(char, v), marks = r.score === null ? [] : D4RefCompare.flags(char, v, r);
    const flagOf = (part, place) => marks.find((f) => f.part === part && (place === undefined || f.place === place));
    const flag = (f) => (f && f.n ? el('span', { class: 'cx-flag', title: T(f.n > 1 ? 'cx.cp.diffN' : 'cx.cp.diff1', { n: f.n }) }, `⚑ ${num(f.n)}`) : null);
    const again = btn('small ghost', T('cx.cp.again'), () => Ref.read(cls));
    const link = el('a', { class: 'btn small ghost', href: ref.entry.url, target: '_blank', rel: 'noopener noreferrer' }, T('cx.cp.open', { site }));
    let variants = null;
    if (build && build.variants.length > 1) {
      const s = el('select', { class: 'select', on: { change: () => { Ref.choose(cls, s.value); render(); } } }, build.variants.map((x, i) => el('option', { value: x.title }, i === build.def ? `${x.title} (${T('cx.cp.fullest')})` : x.title)));
      s.value = v.title;
      variants = el('label', { class: 'cx-inline' }, el('span', {}, T('cx.cp.variant')), s);
    }
    const warn = (t) => el('div', { class: 'ch-warn' }, el('span', {}, t));
    const head = [el('div', { class: 'cx-refpick' }, pick, variants),
      Ref.failed(cls) ? warn(T(build ? 'cx.cp.oldCopy' : 'cx.cp.short', { site, date: build ? when(build.readAt) : '' })) : null,
      build ? el('p', { class: 'hint' }, readLine(ref)) : null];
    const foot = el('div', { class: 'row-end' }, tiers, link, again);
    if (r.score === null) return card(head, warn(T('cx.cp.noStats', { site })), foot);
    const mark = (ok, t, more) => el('li', { class: ok === null ? 'half' : ok ? 'ok' : 'no' }, `${ok === null ? '≈' : ok ? '✓' : '✗'} ${t}`, more ? el('small', {}, ` ${more}`) : null);
    const fold = (id, title, x, ...kids) => { const d = el('details', { class: 'cx-fold', 'data-fold': id, open: st[id] !== undefined ? st[id] : id === 'gear', on: { toggle: () => { st[id] = d.open; } } }, el('summary', {}, title, x ? el('span', { class: 'cx-n' }, `${num(x.have)}/${num(x.of)}`) : null, flag(flagOf({ tree: 'skills' }[id] || id))), ...kids.flat().filter(Boolean)); return d; };
    const piece = (name, ...rows) => el('div', { class: 'cx-piece' }, el('b', {}, name), el('ul', {}, rows.flat().filter(Boolean)));
    const statLine = (s) => mark(s.ok && s.key && !s.ga ? null : s.ok, names.stat(s.name), s.key ? T(s.ga ? 'cx.cp.gaOk' : s.ok ? 'cx.cp.gaWant' : 'cx.cp.gaKey') : '');
    return card(head,
      el('div', { class: 'cx-score' }, el('div', { class: `cx-big k-${B.rank(r.score)}` }, el('b', {}, `${r.score}%`), el('span', {}, T('cx.cp.rank', { r: B.rank(r.score) }))),
        el('div', { class: 'cx-bars' }, PARTS.map((p) => { const x = r.parts[p]; const w = x ? Math.round((x.have / x.of) * 100) : 0; return el('div', { class: 'cx-bar' }, el('span', {}, T(`cx.cp.${p}`)), el('i', { class: x ? '' : 'none' }, el('u', { style: `width:${w}%` })), el('b', {}, x ? `${num(x.have)}/${num(x.of)}` : T('cx.cp.na'))); }))),
      flagsBox(marks, st),
      el('div', { class: 'cx-inline cx-reportgo' }, btn('primary', T(st.report ? 'cx.rp.hide' : 'cx.rp.go'), () => { st.report = !st.report; render(); }, { 'aria-expanded': String(!!st.report) }), st.report ? null : el('span', { class: 'hint' }, T('cx.rp.goHint'))),
      st.report ? reportBox(v, opt) : null,
      whatIfBox(v, opt),
      fold('gear', T('cx.cp.detail'), null, el('div', { class: 'ch-gear cx-pieces' }, r.pieces.map((p) => piece([T(`ch.s.${p.worn || p.place}`), flag(flagOf('gear', p.worn || p.place))], p.item ? mark(p.hasItem, gearName(p.item)) : null, p.stats.map(statLine), p.tempers.map((t) => mark(t.ok, names.stat(t.name), T('cx.cp.temper'))))),
        r.charms ? piece([T('cx.tab.charms'), flag(flagOf('charms'))], r.charms.map((c) => mark(c.ok, names.charm(c.name)))) : null,
        r.skills && !r.tree ? piece([T('cx.tab.skills'), flag(flagOf('skills'))], r.skills.map((c) => mark(c.ok, names.skill(c.name)))) : null)),
      r.tree ? treeFold(r.tree, fold, mark, piece) : null,
      r.paragon ? fold('paragon', T('cx.cp.paragonAll'), r.parts.paragon, el('div', { class: 'ch-gear cx-pieces' }, r.paragon.boards.map((b) => boardPiece(b, mark, piece))), r.paragon.unused.length ? el('p', { class: 'hint' }, T('cx.cp.unused', { list: r.paragon.unused.map(L).join(', ') })) : null) : null,
      r.mercs ? fold('mercs', T('cx.tab.mercs'), r.parts.mercs, el('div', { class: 'ch-gear cx-pieces' }, piece(T('cx.me.hired'), r.mercs.filter((x) => ['hired', 'node'].includes(x.what)).map((x) => mark(x.ok, mercLine(x)))), r.mercs.some((x) => x.what === 'second') ? piece(T('cx.me.second'), r.mercs.filter((x) => !['hired', 'node'].includes(x.what)).map((x) => mark(x.ok, mercLine(x)))) : null)) : null,
      r.season ? seasonFold(r.season, fold, mark) : null,
      v.gems.length ? fold('gems', T('cx.cp.gems'), null, el('p', { class: 'hint' }, T('cx.cp.gemsHint')), el('div', { class: 'ch-gear cx-pieces' }, v.gems.map(([slot, list]) => el('div', { class: 'cx-piece' }, el('b', {}, T(TL.SLOTS[slot] || 'st.slot.weapon')), el('div', {}, list.map((g) => (fr() ? D4RefBuild.gemFr(g) : g)).join(', ')))))) : null,
      missingBox(r, v, build), el('p', { class: 'hint' }, T('cx.cp.how')), el('p', { class: 'hint' }, T('cx.cp.limits', { site })), v.lost ? el('p', { class: 'hint' }, T(v.lost > 1 ? 'cx.cp.lostN' : 'cx.cp.lost', { n: v.lost })) : null, foot);
  }
  const when = (ms) => new Date(ms).toLocaleString(fr() ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const readLine = ({ entry, build }) => [build.author || entry.author ? T('st.by', { author: build.author || entry.author }) : '', build.updated ? T('st.updated', { date: day(build.updated) }) : '', T('cx.cp.readAt', { date: when(build.readAt) })].filter(Boolean).join(' · ');
  const mercLine = (x) => (x.what === 'hired' || x.what === 'second' ? L(Db.MERCS[x.id].n) : x.what === 'when' ? (x.when === 'cast' && !x.cast ? T('cx.cp.castAny') : T(`cx.me.when.${x.when}`, { skill: names.skill(x.cast) })) : L(x.name));
  // ---- the differences at a glance, and what to change first ----
  const placeName = (f) => (f.part === 'gear' ? (f.place ? T(`ch.s.${f.place}`) : T('cx.cp.detail')) : T(`cx.tab.${f.part}`));
  /** One box for each part: how many differences, or why there is nothing to say. A click opens the details. */
  function flagsBox(marks, st) {
    if (!marks.length) return null;
    const open = (f) => {
      const id = { skills: 'tree', charms: 'gear' }[f.part] || f.part;
      st[id] = true;
      const at = box.querySelector(`.cx-fold[data-fold="${id}"]`) || box.querySelector('.cx-fold[data-fold="gear"]');
      if (at) { at.open = true; at.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    };
    const n = marks.reduce((s, f) => s + (f.state === 'diff' ? 1 : 0), 0);
    return el('div', { class: 'cx-flags' }, el('h4', {}, T('cx.cp.flags')), el('p', { class: 'hint' }, n ? T(n > 1 ? 'cx.cp.flagsHintN' : 'cx.cp.flagsHint', { n, all: marks.length }) : T('cx.cp.flagsNone')),
      el('div', { class: 'cx-flaglist' }, marks.map((f) => {
        const inside = [el('b', {}, placeName(f)), el('span', {}, f.state === 'diff' ? `⚑ ${T(f.n > 1 ? 'cx.cp.diffN' : 'cx.cp.diff1', { n: num(f.n) })}` : T(`cx.cp.f.${f.state}`))];
        const click = f.state === 'diff' || f.state === 'same' ? () => open(f) : f.state === 'mine' ? () => go(f.part === 'gear' ? 'chars' : f.part) : null;
        return click ? el('button', { type: 'button', class: `cx-fl ${f.state}`, on: { click } }, inside) : el('div', { class: `cx-fl ${f.state}` }, inside);
      })));
  }
  function seasonFold(t, fold, mark) {
    const nodes = Db.SEASON.tree.nodes;
    return fold('season', T('cx.cp.seasonAll'), t, el('p', { class: 'hint' }, T('cx.cp.seasonHint')), el('ul', { class: 'cx-seasonlist' }, t.nodes.map((x) => mark(x.have >= x.want ? true : x.have ? null : false, L(nodes[x.i].n), `${x.have}/${x.want}`))),
      t.extra.length ? el('p', { class: 'hint' }, T('cx.cp.extra', { list: t.extra.map((x) => L(nodes[x.i].n)).join(', ') })) : null);
  }
  const TOP = 5;
  /** The improvement report: every change to make, the most important first. */
  function reportBox(v, opt) {
    const rep = D4RefCompare.report(char, v, opt), nodes = Db.CLASSES[char.cls].tree.nodes, boons = Db.SEASON.tree.nodes;
    const some = (list, max = 8) => (list.length > max ? T('cx.rp.andMore', { list: list.slice(0, max).join(', '), n: list.length - max }) : list.join(', '));
    const nodeName = (x) => { const n = nodes[x.i], s = n.t === 'mod' && nodes.find((y) => y.t === 'skill' && y.p === n.p); return `${s ? `${L(s.n)}${fr() ? ' : ' : ': '}` : ''}${L(n.n)}`; };
    const steps = (x) => ({
      gear: () => [x.item ? T('cx.rp.item', { name: gearName(x.item) }) : '', x.stats.length ? T(x.room < x.stats.length ? 'cx.rp.statsOf' : x.stats.length > 1 ? 'cx.rp.stats' : 'cx.rp.stat', { n: x.room, list: x.stats.map(names.stat).join(', ') }) : '', x.tempers.length ? T('cx.rp.temper', { list: x.tempers.map(names.stat).join(', ') }) : '', x.greater.length ? T('cx.rp.greater', { list: x.greater.map(names.stat).join(', ') }) : ''],
      empty: () => [x.item ? T('cx.rp.item', { name: gearName(x.item) }) : '', T('cx.rp.empty')],
      skills: () => [T('cx.rp.take', { list: some(x.missing.map((m) => `${nodeName(m)}${m.want > 1 ? ` (${m.have}/${m.want})` : ''}`), 12) }), x.extra.length ? T('cx.rp.drop', { list: some(x.extra.map(nodeName), 12) }) : '', x.otherSkill ? T('cx.cp.ifSkill', { skill: names.skill(x.otherSkill) }) : ''],
      bar: () => [T('cx.rp.take', { list: x.names.map(names.skill).join(', ') })],
      board: () => { const { board: b } = x, g = b.glyph; return [b.owned ? '' : T(x.instead ? 'cx.rp.boardFor' : 'cx.rp.boardNew', { name: x.instead ? L(x.instead) : '' }), b.owned && b.have < b.of ? T(b.of - b.have > 1 ? 'cx.rp.nodesN' : 'cx.rp.nodes', { n: b.of - b.have }) : '', b.named.length ? T('cx.rp.named', { list: [...new Set(b.named.map(L))].join(', ') }) : '', g && !g.ok ? T('cx.rp.glyph', { name: L(g.name) }) : '', b.extra ? T('cx.rp.free', { n: b.extra }) : '']; },
      glyphs: () => [x.glyphs.map((g) => T('cx.rp.level', { name: L(g.name), n: g.mine.level || 1, of: g.level })).join(' · '), T('cx.rp.pit')],
      mercs: () => { const of = (what) => x.missing.filter((m) => what.includes(m.what)); const h = of(['hired'])[0], n = of(['node']), s = of(['second'])[0], k = of(['skill'])[0], w = of(['when'])[0]; return [h ? T('cx.rp.hire', { name: mercLine(h) }) : '', n.length ? T('cx.rp.take', { list: n.map(mercLine).join(', ') }) : '', s ? T('cx.rp.second', { name: mercLine(s) }) : '', k ? T('cx.rp.mercSkill', { name: mercLine(k) }) : '', w ? T('cx.rp.when', { name: mercLine(w) }) : '']; },
      charms: () => [T('cx.rp.charms', { list: x.names.map(names.charm).join(', ') }), x.gain ? T('cx.rp.charmsHint') : ''],
      season: () => [T('cx.rp.take', { list: some(x.missing.map((m) => `${L(boons[m.i].n)}${m.want > 1 ? ` (${m.have}/${m.want})` : ''}`), 12) }), T('cx.cp.seasonHint')],
    }[x.kind]().filter(Boolean));
    const title = (x) => (x.kind === 'gear' || x.kind === 'empty' ? T(`ch.s.${x.place}`) : x.kind === 'board' ? T('cx.rp.board', { name: L(x.board.name) }) : x.kind === 'glyphs' ? T('cx.rp.glyphs') : T(`cx.tab.${x.kind === 'bar' ? 'skills' : x.kind}`));
    const pct = (g) => Math.round((g - 1) * 100);
    const badges = (x) => [x.gain && pct(x.gain) ? el('span', { class: `cx-tag ${x.gain > 1 ? 'up' : 'down'}` }, T(x.gain > 1 ? 'cx.rp.gain' : 'cx.rp.loss', { n: num(Math.abs(pct(x.gain))) })) : null, x.points >= 0.05 ? el('span', { class: 'cx-tag' }, T('cx.rp.points', { n: num(Math.round(x.points * 10) / 10) })) : null];
    const item = (x) => el('li', {}, el('div', { class: 'cx-rphead' }, el('b', {}, title(x)), badges(x)), el('ul', {}, steps(x).map((t) => el('li', {}, t))), x.gain && x.gain < 0.995 ? el('p', { class: 'hint' }, T('cx.rp.lossHint')) : null);
    const todo = rep.flags.filter((f) => f.state === 'mine' && f.part !== 'gear'), none = rep.flags.filter((f) => f.state === 'guide' && f.part !== 'gear'), out = rep.flags.filter((f) => f.state === 'level');
    const top = rep.list.slice(0, TOP), rest = rep.list.slice(TOP);
    return el('section', { class: 'cx-report', 'aria-label': T('cx.rp.title') }, el('h4', {}, T('cx.rp.title')),
      rep.list.length ? [el('p', { class: 'hint' }, T('cx.rp.hint', { skill: rep.skill ? names.skill(rep.skill) : T('cx.we.noSkill') })), el('ol', {}, top.map(item)),
        rest.length ? el('details', { class: 'cx-fold' }, el('summary', {}, T(rest.length > 1 ? 'cx.rp.moreN' : 'cx.rp.more', { n: rest.length })), el('ol', { start: TOP + 1 }, rest.map(item))) : null] : el('p', {}, T('cx.rp.none')),
      todo.length ? el('p', { class: 'hint' }, T('cx.rp.todo', { list: todo.map(placeName).join(', ') })) : null,
      none.length ? el('p', { class: 'hint' }, T('cx.rp.unknown', { list: none.map(placeName).join(', ') })) : null,
      out.length ? el('p', { class: 'hint' }, T('cx.rp.low', { max: B.MAX_LEVEL, list: out.map(placeName).join(', ') })) : null,
      el('p', { class: 'hint' }, T('cx.rp.limits')));
  }
  /** What stays out of the score because the character hasn't recorded it yet, with the way to do it. */
  function missingBox(r, v, build) {
    const todo = [[v.tree || v.skills.length, r.parts.skills, 'skills'], ...(B.fullLevel(char) ? [[v.boards, r.parts.paragon, 'paragon'], [v.talisman, r.parts.charms, 'charms'], [v.mercs, r.parts.mercs, 'mercs'], [v.season, r.season, 'season']] : [])].filter(([has, part]) => has && !part).map((x) => x[2]);
    const out = [];
    if (todo.length) out.push(el('div', { class: 'cx-inline' }, el('span', {}, T('cx.cp.todo')), todo.map((s) => btn('small ghost', T(`cx.tab.${s}`), () => go(s)))));
    if (build && !v.tree && !v.boards) out.push(el('p', { class: 'hint' }, T('cx.cp.noTrees')));
    return out.length ? el('div', {}, out) : null;
  }
  /** The points of the guide's tree that the character doesn't have, skill by skill, then its points spent elsewhere. */
  function treeFold(t, fold, mark, piece) {
    const nodes = Db.CLASSES[char.cls].tree.nodes, groups = new Map();
    const skill = (n) => nodes.find((x) => x.t === 'skill' && x.p === n.p);
    const put = (n, line) => { const s = (n.t === 'mod' && skill(n)) || (n.t === 'skill' ? n : null), k = s ? L(s.n) : T('cx.cp.passives'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(line); };
    for (const x of [...t.nodes].sort((a, b) => a.i - b.i)) { const n = nodes[x.i], full = x.have >= x.want; put(n, mark(full ? true : x.have ? null : false, L(n.n), x.want > 1 || x.have > 1 ? `${x.have}/${x.want}` : '')); }
    return fold('tree', T('cx.cp.treeAll'), t, el('div', { class: 'ch-gear cx-pieces' }, [...groups].map(([name, lines]) => piece(name, lines))),
      t.extra.length ? el('p', { class: 'hint' }, T('cx.cp.extra', { list: t.extra.map((x) => { const n = nodes[x.i], s = n.t === 'mod' && skill(n); return `${s ? `${L(s.n)}${fr() ? ' : ' : ': '}` : ''}${L(n.n)}${x.have > 1 ? ` (${x.have})` : ''}`; }).join(', ') })) : null);
  }
  function boardPiece(b, mark, piece) {
    const g = b.glyph, short = g && g.ok && g.level && (g.mine.level || 1) < g.level;
    return piece(L(b.name), mark(b.have === b.of ? true : b.have ? null : false, T(b.owned ? 'cx.cp.nodes' : 'cx.cp.noBoard', { n: b.have, of: b.of })),
      g ? mark(g.ok ? (short ? null : true) : false, L(g.name), g.ok ? (g.level ? T('cx.cp.lvl', { n: g.mine.level || 1, of: g.level }) : '') : [g.level ? T('cx.cp.lvl1', { n: g.level }) : '', g.mine && g.mine.name ? T('cx.cp.instead', { name: L(g.mine.name) }) : ''].filter(Boolean).join(' · ')) : null,
      b.owned ? [...b.named.map((n) => mark(false, L(n))), b.others ? el('li', { class: 'no' }, T(b.others > 1 ? 'cx.cp.othersN' : 'cx.cp.others', { n: b.others })) : null, b.extra ? el('li', { class: 'no' }, T(b.extra > 1 ? 'cx.cp.moreN' : 'cx.cp.more', { n: b.extra })) : null] : null);
  }
  /** The same attack with the guide's points, boards and mercenaries on the player's own gear. */
  function whatIfBox(v, opt) {
    const w = D4RefCompare.whatIf(char, v, opt);
    if (!w) return null;
    const pct = (n) => { const p = Math.round((n - 1) * 100); return p ? `${p > 0 ? '+' : '−'}${num(Math.abs(p))}%` : '='; };
    const cell = (n, name) => el('div', { class: `cx-w ${n > 1.004 ? 'up' : n < 0.996 ? 'down' : ''}` }, el('b', {}, pct(n)), el('span', {}, name));
    return el('div', { class: 'cx-whatif' }, el('h4', {}, T('cx.cp.whatIf')), el('p', { class: 'hint' }, T('cx.cp.whatIfHint', { skill: w.skill ? names.skill(w.skill) : T('cx.we.noSkill') })),
      el('div', { class: 'cx-ws' }, w.parts.map((p) => cell(p.times, T(`cx.cp.if.${p.part}`))), w.parts.length > 1 ? cell(w.all, T('cx.cp.if.all')) : null),
      w.otherSkill ? el('p', { class: 'hint' }, T('cx.cp.ifSkill', { skill: names.skill(w.skill) })) : null, w.levels ? el('p', { class: 'hint' }, T('cx.cp.ifLevels')) : null);
  }
  const day = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(fr() ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  // ---- wiring ----
  document.addEventListener('d4:language', render);
  D4Chars.tabs = tabs;
  D4Chars.go = (id) => { if (SUBS.includes(id) && id !== sub) go(id); };
  let shown = null;
  document.addEventListener('d4:char', (e) => {
    const c = D4Chars.char();
    if ((c && c.id) !== shown || e.detail === 'class') { shown = c && c.id; state = {}; }
    waiting = null;
    if (!c || D4Chars.mode() !== 'view') sub = 'chars'; // a capture or an edit of the character itself is open
    render();
  });
  // the first character can open before this file is ready: draw it again, with its subtabs
  if (D4Chars.char()) { shown = D4Chars.char().id; D4Chars.rearm(); }
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
    if (t.dataset.tab === 'chars' && sub !== 'chars' && waiting) arm(waiting.kind, waiting.which, waiting.rest, waiting.done);
  }));
})();
