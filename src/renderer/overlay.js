/* global D4I18n, D4ItemRead, D4TreeDb, D4Build, D4Sheet, D4Targets, D4Schedule, D4TimerRows */
// Capture overlay: stays above the game, asks what to capture, shows what was read and saves it to its character.
// A second tab shows the timers of the Events calendar.
(() => {
  'use strict';
  const api = window.d4;
  const R = D4ItemRead, Db = D4TreeDb, B = D4Build, Targets = D4Targets;
  const $ = (s) => document.querySelector(s);
  const main = $('#ov-main'), box = $('#ov');

  let settings = null;
  let lang = 'en';
  let tab = 'capture'; // capture | timers
  let char = null;
  let view = { name: 'home' }; // home | choose | reading | result
  let said = null; // { text, bad } about the last capture
  let next = null; // what to offer after a capture: { id, rest }
  let look = { scale: 1, opacity: 1, folded: false };

  const T = (k, v) => D4I18n.t(lang, k, v);
  const L = (t) => (Array.isArray(t) ? t[lang === 'fr' ? 1 : 0] || t[0] : t || '');
  const nf = (n) => Number(n).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US');
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k in e) e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
    return e;
  }
  const btn = (cls, text, click) => el('button', { class: `btn ${cls}`, type: 'button', on: { click } }, text);
  const warn = (text, ...more) => el('div', { class: 'ch-warn' }, el('span', {}, text), more);

  // ---- names ----
  const boardOf = (id) => { const c = Db.CLASSES[char.cls]; return c && c.boards.find((b) => b.id === id); };
  function nameOf(t) {
    if (t.kind === 'item') return T(`ch.s.${t.slot}`);
    if (t.kind === 'charm') return T(`cx.c.${t.slot}`);
    if (t.kind === 'board') { const b = (char.paragon || [])[t.slot]; const d = b && boardOf(b.id); return `${T('cx.pa.board', { n: t.slot + 1 })}${d ? ` · ${L(d.n)}` : ''}`; }
    if (t.kind === 'merc') return L(Db.MERCS[t.which].n);
    if (t.kind === 'season') return L(Db.SEASON.name);
    if (t.kind === 'stats') return t.missing && t.some ? `${T('ss.title')} (${T(`ss.s.${t.missing}`)})` : T('ss.title');
    if (t.kind === 'skills' && t.missing && t.some) return `${T('ov.skills')} (${T(`cx.gu.${t.missing}`)})`;
    return T({ char: 'ov.char', talisman: 'ov.talisman' }[t.kind] || 'ov.skills');
  }
  const treeOf = (t) => (t.kind === 'skills' ? Db.CLASSES[t.which].tree : t.kind === 'merc' ? Db.MERCS[t.which].tree : Db.SEASON.tree);

  // ---- views ----
  function render() {
    if (!char) return;
    $('#ov-name').textContent = char.name;
    for (const b of document.querySelectorAll('#ov-tabs button')) { b.textContent = T(`ov.tab.${b.dataset.tab}`); b.setAttribute('aria-selected', String(b.dataset.tab === tab)); }
    main.scrollTop = 0;
    if (tab === 'timers') { drawTimers(); return; }
    clearTimeout(clock);
    const views = { home, choose, reading, result };
    main.replaceChildren(...[views[view.name]()].flat(Infinity).filter(Boolean));
  }
  const show = (v) => { tab = 'capture'; view = v; render(); };

  // ---- timers: once a second, only the texts that changed, and nothing while folded or on the other tab ----
  let clock = null;
  let lines = new Map(); // id -> the elements of its line
  function drawTimers() {
    const on = settings.pit.autoDetect && settings.pit.region;
    lines = new Map(D4TimerRows.rows(settings, Date.now()).map((r) => {
      const line = { sub: el('small'), left: el('b') };
      const name = r.name || T(`ev.${r.id}.name`);
      line.box = el('div', { class: 'ov-timer', style: `--c: var(--c-${r.kind})` }, el('span', { title: name }, name), line.left, line.sub);
      return [r.id, line];
    }));
    main.replaceChildren(el('div', { class: 'ov-timers' }, [...lines.values()].map((l) => l.box)), ...(on ? [el('p', { class: 'hint' }, T('ov.pitPaused'))] : []));
    tick();
  }
  function tick() {
    clearTimeout(clock);
    if (tab !== 'timers' || look.folded) return;
    const now = Date.now();
    const time = new Intl.DateTimeFormat(D4I18n.locale(lang), { hour: '2-digit', minute: '2-digit', hour12: !!settings.hour12 });
    const set = (e, text) => { if (e.textContent !== text) e.textContent = text; };
    for (const r of D4TimerRows.rows(settings, now)) {
      const l = lines.get(r.id);
      set(l.left, D4Schedule.formatCountdown(r.left));
      set(l.sub, [r.state === 'done' ? `${T(r.stateKey)} ${time.format(r.at)}` : [r.stateKey && T(r.stateKey), `${T(r.atKey)} ${time.format(r.at)}`], r.place].flat().filter(Boolean).join(' · '));
      if (l.box.dataset.state !== r.state) l.box.dataset.state = r.state;
    }
    clock = setTimeout(tick, 1000 - (Date.now() % 1000));
  }
  $('#ov-tabs').addEventListener('click', (e) => { const to = e.target.dataset.tab; if (to && to !== tab) { tab = to; render(); } });

  function home() {
    const all = Targets.targets(char).flatMap((g) => g.items);
    const n = next && Targets.find(char, next.id);
    const row = (cls, mode, title, sub) => btn(cls, [title, el('small', {}, sub)], () => { said = null; show({ name: 'choose', mode }); });
    return [
      said ? el('p', { class: said.bad ? 'ch-warn' : 'ov-ok' }, said.text) : el('p', { class: 'hint' }, T('ov.hint')),
      n ? btn('primary', T('ov.next', { name: nameOf(n) }), () => pick(n)) : null,
      el('div', { class: 'ov-big' },
        row(n ? '' : 'primary', 'new', T('ov.new'), T('ov.newSub', { n: all.filter((t) => !t.done).length })),
        row('', 'update', T('ov.update'), T('ov.updateSub', { n: all.filter((t) => t.done || t.some).length }))),
    ];
  }

  function choose() {
    const isNew = view.mode === 'new';
    const groups = Targets.targets(char).map((g) => ({ ...g, items: g.items.filter((t) => (isNew ? !t.done : t.done || t.some)) })).filter((g) => g.items.length);
    return [
      el('div', { class: 'ov-row' }, el('b', { style: 'flex: 1; align-self: center' }, T(isNew ? 'ov.new' : 'ov.update')), el('button', { class: 'btn small ghost', style: 'flex: none', type: 'button', on: { click: () => show({ name: 'home' }) } }, T('ov.back'))),
      el('p', { class: 'hint' }, T(groups.length ? (isNew ? 'ov.pickNew' : 'ov.pickUpdate') : isNew ? 'ov.allDone' : 'ov.noneYet')),
      groups.map((g) => el('section', {}, el('h4', {}, T(`ov.g.${g.group}`)), el('div', { class: 'ov-chips' }, g.items.map((t) => el('button', { type: 'button', class: 'chip', on: { click: () => pick(t) } }, nameOf(t)))))),
      Db.CLASSES[char.cls] ? null : el('p', { class: 'hint' }, T('cx.err.class')),
    ];
  }
  const reading = () => [el('b', {}, nameOf(view.target)), el('p', { class: 'hint' }, T('ch.reading'))];

  let held = null; // first part of long details, waiting for the rest
  async function pick(t, rest) {
    if (!rest) held = null;
    if (!(await api.overlayPick({ id: t.id, rest: !!rest, label: nameOf(t) }))) { said = { bad: true, text: T('ch.err.busy') }; show({ name: 'home' }); }
  }

  // ---- what was read ----
  function onResult({ target: t, res }) {
    if (!t || !res || !Targets.find(char, t.id)) return;
    if (res.error) { said = { bad: true, text: res.error === 'tree' ? T('cx.err.class') : res.error }; next = { id: t.id }; show({ name: 'home' }); return; }
    if (held && t.rest && res.item) res = { ...held, item: t.kind === 'charm' ? Targets.mergeCharm(held.item, res.item) : R.mergeItems(held.item, res.item) };
    else if (held && t.rest) { res = held; res.missedRest = true; }
    held = null;
    show({ name: 'result', target: t, res, slot: t.slot, glyph: undefined });
  }

  function result() {
    const { target: t, res } = view;
    const found = t.kind === 'item' || t.kind === 'charm' ? !!res.item : res.found;
    const again = () => pick(t);
    const quit = () => { said = null; show({ name: 'home' }); };
    if (!found) {
      return [el('b', {}, nameOf(t)), warn(T({ item: 'ov.missItem', charm: 'ov.missItem', char: 'ov.missChar', stats: 'ss.miss', talisman: 'ov.missTalisman', skills: 'cx.sk.miss', merc: 'cx.me.miss', board: 'ov.missBoard' }[t.kind] || 'cx.se.miss', { name: nameOf(t) })),
        res.image ? el('img', { class: 'ov-shot', src: res.image, alt: '' }) : null,
        el('div', { class: 'ov-row' }, btn('primary', T('ch.again'), again), btn('ghost', T('ch.cancel'), quit))];
    }
    const { body, save } = ({ item: itemView, charm: itemView, char: charView, stats: statsView, talisman: talismanView, board: boardView }[t.kind] || treeView)();
    return [el('b', {}, view.slot !== t.slot ? T(`ch.s.${view.slot}`) : nameOf(t)), body, el('div', { class: 'ov-row ov-stay' }, btn('primary', T('ch.save'), save), btn('', T('ch.again'), again), btn('ghost', T('ch.cancel'), quit))];
  }

  async function keep(saved, more) {
    const { target: t } = view;
    const c = await saved.catch(() => null);
    if (!c || c.error) {
      const row = $('.ov-stay');
      if (row && !$('.ov-failed')) row.prepend(el('p', { class: 'ch-warn ov-failed' }, T('ch.err.save')));
      return;
    }
    char = c;
    const done = view.slot !== t.slot ? T(`ch.s.${view.slot}`) : nameOf(t);
    said = { text: `✓ ${T('ov.saved', { name: done })}${more ? ` ${more}` : ''}` };
    const same = view.slot !== t.slot && !Targets.find(char, t.id).done ? t : null; // another piece was captured instead of this one
    next = same || Targets.nextOf(char, t.id);
    show({ name: 'home' });
  }

  function lineOf(s) {
    const p = el('p', { class: `ch-stat k-${s.kind}${s.ga ? ' ga' : ''}` }, R.statText(s, lang).split(/([+-]?\d[\d.,]*%?(?:\[x\])?)/).filter(Boolean).map((x) => (/\d/.test(x) ? el('b', {}, x) : x)));
    if (!s.key && s.kind !== 'base') p.append(el('span', { class: 'ch-unknown' }, ` ${T('ch.unknown')}`));
    return p;
  }
  function itemView() {
    const { target: t, res } = view;
    const it = res.item, charm = t.kind === 'charm';
    const name = (it.ref && it.ref.kind !== 'aspect' ? it.ref[lang] || it.ref.en : it.name) || T('cx.c.unnamed');
    const type = charm ? T(it.type === 'seal' ? 'cx.c.seal' : it.set != null ? 'cx.ch.set' : 'cx.ch.charm') : it.type ? T(`uq.slot.${it.type}`) : '';
    const other = charm ? null : Targets.rightSlot(char, view.slot, it);
    const wrong = charm && (!it.charm ? T('cx.ch.notCharm') : (it.type === 'seal') !== (t.slot === 'seal') ? T('ch.wrongSlot', { found: type, slot: nameOf(t) }) : null);
    const body = [
      other ? warn(T('ch.wrongSlot', { found: type || '?', slot: T(`ch.s.${view.slot}`) }), btn('small', T('ch.wrongFix', { slot: T(`ch.s.${other}`) }), () => { view.slot = other; render(); })) : null,
      wrong ? warn(wrong) : null,
      it.truncated && !(charm && it.type === 'charm') ? warn(T('ch.truncated'), btn('small', T('ch.rest'), () => { held = res; pick(t, true); })) : null,
      res.missedRest ? warn(T('ov.missRest')) : null,
      el('div', { class: `ch-item r-${charm ? 'rare' : it.rarity}` }, el('div', { class: 'ch-name' }, name),
        el('div', { class: 'uq-pop-type' }, [type, it.itemPower ? `${nf(it.itemPower)} ${T('ch.ed.power').toLowerCase()}` : ''].filter(Boolean).join(' · ')),
        it.stats.map(lineOf), it.power ? el('p', { class: 'ch-power' }, it.power.text) : null),
      el('p', { class: 'hint' }, T('ov.fixLater')),
    ];
    const old = (charm ? char.charms || {} : char.gear)[view.slot];
    const save = () => keep(api.charsSetItem(char.id, view.slot, { ...it, point: res.panel || (old && old.point) || null, at: Date.now() }, res.image || undefined, charm ? 'charm' : 'item'));
    return { body, save };
  }

  function charView() {
    const { res } = view;
    const rows = Object.entries(res.stats);
    const other = res.name && R.plain(res.name) !== R.plain(char.name);
    return {
      body: [other ? warn(T('ov.otherName', { found: res.name, name: char.name })) : null,
        el('dl', { class: 'ov-dl' }, rows.map(([k, v]) => [el('dt', {}, T(`ch.st.${k}`)), el('dd', {}, nf(v))])), el('p', { class: 'hint' }, T('ov.fixLater'))],
      save: () => keep(api.charsSave({ id: char.id, title: res.title || undefined, stats: { ...char.stats, ...res.stats }, image: res.image })),
    };
  }

  function statsView() {
    const { res } = view, now = D4Sheet.merge(char.sheet, res), left = D4Sheet.parts(now).flatMap((p) => p.missing);
    return {
      body: [D4Sheet.SECTIONS.map((s) => { const rows = D4Sheet.rowsOf(res, s); return rows.length ? [el('h4', {}, T(`ss.s.${s}`)), el('dl', { class: 'ov-dl' }, rows.map((r) => [el('dt', {}, D4Sheet.label(r.name, lang)), el('dd', {}, `${nf(r.v)}${r.pct ? '%' : ''}`)]))] : null; }), el('p', { class: 'hint' }, T('ov.fixLater'))],
      save: () => keep(api.charsSavePart(char.id, 'sheet', now, { key: 'stats', image: res.image, seen: res.seen }), left.length ? T('ss.scroll') : ''),
    };
  }

  const talismanView = () => ({
    body: [el('img', { class: 'ov-shot', src: view.res.image, alt: '' }), el('p', { class: 'hint' }, T('ov.talismanHint'))],
    save: () => keep(api.charsSaveTalisman(char.id, view.res.image)),
  });

  function treeView() {
    const { target: t, res } = view;
    const tree = treeOf(t);
    const saved = t.kind === 'skills' ? char.skills : t.kind === 'merc' ? (char.mercs || {})[t.which] : char.season;
    const merged = Targets.mergeTree(tree, saved, res);
    const named = tree.nodes.map((n, i) => i).filter((i) => tree.nodes[i].n);
    const part = Math.round((named.filter((i) => merged.seen.includes(i)).length / named.length) * 100);
    const shot = { key: t.kind === 'merc' ? `merc-${t.which}` : t.kind, image: res.image, map: res.map, seen: res.seen };
    const list = Object.entries(res.picks).map(([i, n]) => [tree.nodes[i], n]).filter(([x]) => x.t !== 'dot' && x.n);
    return {
      body: [el('p', { class: list.length ? 'ov-ok' : 'ch-warn' }, T('cx.gotN', { n: list.length })),
        res.unsure.length ? warn(T('cx.unsure', { list: res.unsure.map((i) => L(tree.nodes[i].n)).join(', ') })) : null,
        !list.length ? null : el('div', { class: 'ch-item' }, list.map(([x, n]) => el('p', { class: 'ch-stat' }, L(x.n), x.m > 1 ? el('b', {}, ` ${n}/${x.m}`) : null))), el('p', { class: 'hint' }, T('ov.fixLater'))],
      save: () => keep(t.kind === 'merc' ? api.charsSavePart(char.id, 'mercs', { hired: t.which, ...(char.mercs || {}), [t.which]: merged }, shot) : api.charsSavePart(char.id, t.kind, merged, shot),
        t.kind === 'skills' && part < 100 ? T('ov.part', { p: part }) : ''),
    };
  }

  function boardView() {
    const { target: t, res } = view;
    const C = Db.CLASSES[char.cls], def = boardOf(res.board);
    const slot = Targets.boardSlot(char.paragon, t.slot, res), twice = slot !== t.slot;
    const all = Targets.putBoard(char.paragon, slot, res);
    const socket = B.socketOf(def);
    const open = socket >= 0 && res.on.includes(socket);
    const old = all[slot].glyph;
    if (view.glyph === undefined) { view.glyph = old ? old.id : null; view.level = old ? old.level : 1; }
    const used = new Set(all.filter((b, i) => b && i !== slot && b.glyph).map((b) => b.glyph.id));
    const level = el('output', {}, view.level);
    const range = el('input', { type: 'range', min: 1, max: 150, on: { input: () => { view.level = Number(range.value); level.textContent = view.level; } } });
    range.value = view.level;
    const step = (d) => btn('small', d > 0 ? '+' : '−', () => { view.level = Math.min(150, Math.max(1, view.level + d)); range.value = view.level; level.textContent = view.level; });
    const chip = (id, name) => el('button', { type: 'button', class: `chip${view.glyph === id ? ' on' : ''}`, 'aria-pressed': String(view.glyph === id), on: { click: () => { view.glyph = id; const y = main.scrollTop; render(); main.scrollTop = y; } } }, name);
    const glyphs = C.glyphs.filter((g) => !used.has(g.id)).sort((a, b) => L(a.n).localeCompare(L(b.n), lang));
    return {
      body: [el('p', { class: 'ov-ok' }, T('ov.board', { name: L(def.n), n: res.on.length })),
        twice ? warn(T('cx.pa.twice', { name: L(def.n), n: slot + 1 })) : null,
        open ? [el('h4', {}, T('cx.pa.which')), el('div', { class: 'ov-chips' }, chip('', T('cx.pa.noGlyph')), glyphs.map((g) => chip(g.id, L(g.n)))),
          view.glyph ? el('div', { class: 'ov-level' }, el('span', {}, T('cx.pa.level')), step(-1), range, step(1), level) : null] : el('p', { class: 'hint' }, T('cx.pa.noSocket'))],
      save: () => {
        const b = all[slot];
        // left unanswered, the glyph is asked again in the Paragon subtab
        if (!open || view.glyph === '') { b.glyph = null; b.glyphOk = true; } else if (view.glyph) { b.glyph = { id: view.glyph, level: view.level }; b.glyphOk = true; }
        keep(api.charsSavePart(char.id, 'paragon', all, { key: `board-${slot}`, image: res.image, map: res.map }));
      },
    };
  }

  // ---- window: move, size, transparency, fold, close ----
  function handle(e, what) {
    let on = false;
    e.addEventListener('pointerdown', (ev) => { if (ev.button || ev.target.closest('button')) return; on = true; e.setPointerCapture(ev.pointerId); api.overlayDrag(what); });
    e.addEventListener('pointermove', () => { if (on) api.overlayDrag('go'); });
    const end = () => { if (on) { on = false; api.overlayDrag('end'); } };
    e.addEventListener('pointerup', end);
    e.addEventListener('pointercancel', end);
  }
  handle($('#ov-bar'), 'move');
  handle($('#ov-corner'), 'size');
  function dress() {
    document.documentElement.style.zoom = look.scale;
    box.classList.toggle('folded', look.folded);
    $('#ov-size').value = Math.round(look.scale * 100);
    $('#ov-size-v').textContent = `${Math.round(look.scale * 100)}%`;
    $('#ov-clear').value = Math.round((1 - look.opacity) * 100);
    $('#ov-clear-v').textContent = `${Math.round((1 - look.opacity) * 100)}%`;
    $('#ov-fold').textContent = look.folded ? '▢' : '—';
    const tip = (e, k) => { e.title = T(k); e.setAttribute('aria-label', T(k)); };
    tip($('#ov-fold'), look.folded ? 'ov.unfold' : 'ov.fold');
    tip($('#ov-close'), 'ov.close');
    $('#ov-bar').title = T('ov.move');
    $('#ov-size-l').textContent = T('ov.size');
    $('#ov-clear-l').textContent = T('ov.clear');
  }
  const change = async (patch) => { look = await api.overlayLook(patch); dress(); if ('folded' in patch) tick(); };
  $('#ov-fold').addEventListener('click', () => change({ folded: !look.folded }));
  $('#ov-close').addEventListener('click', () => api.overlayClose());
  // the size changes when the slider is released: the slider itself would move under the mouse
  $('#ov-size').addEventListener('input', (e) => { $('#ov-size-v').textContent = `${e.target.value}%`; });
  $('#ov-size').addEventListener('change', (e) => change({ scale: e.target.value / 100 }));
  $('#ov-clear').addEventListener('input', (e) => change({ opacity: 1 - e.target.value / 100 }));

  // ---- wiring ----
  async function load(id) {
    const list = await api.charsList();
    char = (Array.isArray(list) && list.find((c) => c.id === id)) || null;
    if (!char) api.overlayClose();
  }
  const setLang = (s) => { settings = s; lang = s.language; document.documentElement.lang = lang; };
  api.onSettings((s) => { const other = s.language !== lang; setLang(s); if (other) dress(); if (other || tab === 'timers') { const y = main.scrollTop; render(); main.scrollTop = y; } });
  api.onOverlayChar(async ({ id }) => { await load(id); said = null; next = null; held = null; show({ name: 'home' }); });
  api.onCharsChanged(async ({ id }) => { if (!char || id !== char.id) return; await load(id); if (tab === 'capture' && view.name !== 'reading') render(); });
  api.onOverlayReading((target) => show({ name: 'reading', target }));
  api.onOverlayResult(onResult);
  api.onOverlayCancelled(() => { if (held) { onResult({ target: { ...view.target, rest: false }, res: held }); } });
  addEventListener('pointerup', () => setTimeout(api.overlayRelease, 0)); // after the click: the game gets the keyboard back
  (async () => {
    setLang(await api.getSettings());
    const info = await api.overlayInfo();
    look = info;
    await load(info.id);
    dress();
    box.hidden = false;
    render();
  })();
})();
