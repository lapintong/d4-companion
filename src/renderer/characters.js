/* global D4App, D4Reorder, D4Targets, D4Sheet, D4Build, D4ItemRead, D4ItemDb, D4Uniques */
// Characters import tab: guided capture of a character and its gear, character view, totals and export.
(() => {
  'use strict';
  const R = D4ItemRead, Sheet = D4Sheet;
  const api = window.d4;
  const { T, toast, chime, statText, lang, openTab } = D4App;
  const $ = (sel, root = document) => root.querySelector(sel);
  const main = $('#ch-main');
  const pop = $('#ch-pop');

  const RARITY = ['common', 'magic', 'rare', 'legendary', 'unique', 'mythic'];
  const SHEET = ['strength', 'intelligence', 'willpower', 'dexterity', 'weaponDamage', 'toughness'];
  const GROUPS = ['core', 'offense', 'defense', 'skills', 'other'];
  const BACK_KEY = 'd4.charBackToGame';
  // where each piece sits on the character picture (centre, as shares of its width and height)
  const SPOTS = {
    helm: [0.386, 0.183], chest: [0.386, 0.324], gloves: [0.386, 0.465], pants: [0.386, 0.606], boots: [0.386, 0.747], amulet: [0.911, 0.331], ring1: [0.911, 0.474], ring2: [0.911, 0.615],
    weapon: [0.392, 0.903], offhand: [0.904, 0.903], bludgeoning: [0.392, 0.903], slashing: [0.51, 0.903], dual1: [0.786, 0.903], dual2: [0.904, 0.903], ranged: [0.392, 0.903],
  };

  let list = [];
  let char = null; // the open character
  let pics = { portrait: null, items: {} };
  let sites = [];
  let mode = null; // null | 'char' | 'charForm' | 'item' | 'result' | 'edit' | 'view'
  let slot = null; // piece being captured
  let asked = null; // the piece that was asked for, when another one was captured instead
  let result = null; // { item, image } waiting for confirmation
  let merging = false; // the next capture completes `result` (scrolled details)
  let draft = null; // character being captured or edited
  let key = null; // capture key, when it is available
  let backToGame = localStorage.getItem(BACK_KEY) !== '0';
  let lastExport = null;
  let overlayFor = null; // id of the character whose capture overlay is open

  // ---- small helpers ----
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k in e && k !== 'list') e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
    return e;
  }
  const btn = (cls, text, click, props) => el('button', { class: `btn ${cls}`, type: 'button', on: { click }, ...props }, text);
  const slots = () => R.slotsFor(char && char.cls);
  const slotName = (s) => T(`ch.s.${s}`);
  const nf = (n) => Number(n).toLocaleString(lang() === 'fr' ? 'fr-FR' : 'en-US');
  const nameOf = (it) => (it.ref && it.ref.kind === 'unique' ? it.ref[lang()] || it.name : it.name) || typeOf(it);
  const typeName = (t) => T(`uq.slot.${t}`);
  function typeOf(it) {
    const q = T(`ch.r.${RARITY.includes(it.rarity) ? it.rarity : 'common'}`);
    const anc = it.ancestral ? T('ch.ed.anc') : '';
    const t = it.type ? typeName(it.type) : '';
    return lang() === 'fr' ? [t, [anc, q].filter(Boolean).join(', ').toLowerCase()].filter(Boolean).join(' · ') : [anc, q, t].filter(Boolean).join(' ');
  }
  const aspectName = (ref) => (lang() === 'fr' ? `Aspect ${ref.fr}` : /^of /i.test(ref.en) ? `Aspect ${ref.en}` : `${ref.en} Aspect`);
  const failed = (r) => { if (r && r.error) { toast(T('toast.captureFailed'), r.error, '#ff7b7b'); return true; } return false; };
  const savedOk = (r) => { if (r && !r.error) return true; toast(T('ch.err.save'), '', '#ff7b7b'); return false; };
  const nextSlot = (after) => { if (asked && asked !== after && !char.gear[asked]) return asked; const all = slots(); const i = all.indexOf(after); return [...all.slice(i + 1), ...all.slice(0, i + 1)].find((s) => s !== after && !char.gear[s]) || null; };

  // ---- list of characters ----
  async function refresh() {
    const r = await api.charsList();
    list = Array.isArray(r) ? r : [];
    renderList();
  }

  function renderList() {
    $('#ch-edit').disabled = !list.length;
    $('#ch-edit-sub').textContent = T(list.length ? 'ch.editSub' : 'ch.editNone');
    $('#ch-list').replaceChildren(...list.map((c) => {
      const total = R.slotsFor(c.cls).length;
      const n = R.slotsFor(c.cls).filter((s) => c.gear[s]).length;
      let sure = false;
      const del = btn('small ghost', T('ch.delete'), async () => {
        if (!sure) { sure = true; del.textContent = T('ch.deleteSure'); del.classList.add('danger'); setTimeout(() => { sure = false; del.textContent = T('ch.delete'); del.classList.remove('danger'); }, 4000); return; }
        if (!savedOk(await api.charsRemove(c.id))) return;
        if (char && char.id === c.id) close();
        toast(T('ch.deleted'), c.name);
        refresh();
      });
      return el('div', { class: `ch-row${char && char.id === c.id ? ' on' : ''}`, 'data-id': c.id },
        list.length > 1 ? el('button', { class: 'ch-grip', type: 'button', title: T('mv.char'), 'aria-label': `${c.name} · ${T('mv.char')}` }, '⠿') : null,
        el('div', {}, el('b', {}, c.name), el('small', {}, `${c.cls ? T(`uq.cls.${c.cls}`) : ''} · ${T(n === 1 ? 'ch.pieces1' : 'ch.pieces', { n, total })}`)),
        btn('small', T('ch.open'), () => openChar(c.id)), del);
    }));
  }

  // the player's own order, kept in the settings
  D4Reorder($('#ch-list'), {
    item: '.ch-row',
    handle: '.ch-grip',
    move: (row, to) => { const box = row.parentElement; row.remove(); box.insertBefore(row, box.children[to] || null); },
    done: async () => {
      const ids = [...$('#ch-list').children].map((r) => r.dataset.id);
      list = ids.map((id) => list.find((c) => c.id === id)).filter(Boolean);
      await api.setSettings({ charOrder: ids });
    },
  });

  async function openChar(id) {
    const c = list.find((x) => x.id === id);
    if (!c) return;
    api.charsCancel();
    char = c;
    draft = null; result = null; merging = false; lastExport = null; fixing = false;
    const p = await api.charsPictures(id);
    pics = p && !p.error ? p : { portrait: null, items: {}, charms: {} };
    show('view');
    renderList();
  }

  function close() { api.charsCancel(); char = null; draft = null; result = null; show(null); renderList(); }

  function show(m) {
    mode = m;
    pop.hidden = true;
    render();
    document.dispatchEvent(new CustomEvent('d4:char')); // the character's subtabs follow
  }

  function render() {
    const views = { char: viewCapture, charForm: viewCharForm, item: viewItem, result: viewResult, edit: viewEdit, stats: viewStats, view: viewChar };
    main.replaceChildren(...(views[mode] ? [views[mode]()].flat() : []));
  }

  // ---- capture (shared by the character page and the gear) ----
  async function arm(kind, minimise) {
    const k = await api.charsWait(kind, !!minimise, null, merging);
    key = k;
    for (const e of document.querySelectorAll('[data-ch-key]')) { e.hidden = !k; e.textContent = T(e.dataset.chKey, { key: k || '' }); }
    return k;
  }

  const wait = { box: $('#vt-wait'), title: $('#vt-wait-title'), hint: $('#vt-wait-hint') };
  async function captureIn5(kind) {
    onResult(await countdown(kind === 'char' ? T('ch.waitChar') : kind === 'stats' ? T('ss.wait') : T('ch.waitItem', { slot: slotName(slot) }), () => api.charsCapture(kind, merging)));
  }
  async function countdown(hint, capture) {
    wait.box.hidden = false;
    wait.hint.textContent = hint;
    let s = 5;
    const tick = () => { wait.title.textContent = `${T('calib.capturing')} ${s}…`; };
    tick();
    const iv = setInterval(() => { s -= 1; if (s > 0) tick(); else { clearInterval(iv); reading(); } }, 1000);
    try { return await capture(); } finally { clearInterval(iv); wait.box.hidden = true; }
  }
  function reading() { wait.box.hidden = false; wait.title.textContent = T('ch.reading'); wait.hint.textContent = ''; }

  function onResult(res) {
    if (!res || !['char', 'item', 'stats'].includes(res.kind)) return; // the other subtabs handle their own captures
    wait.box.hidden = true;
    openTab('chars');
    // the capture was cancelled or its step closed meanwhile
    if ((res.kind === 'char' && mode !== 'char') || (res.kind === 'item' && mode !== 'item') || (res.kind === 'stats' && mode !== 'stats')) return;
    if (failed(res)) { arm(res.kind); return; }
    chime();
    if (res.kind === 'stats') { keepStats(res); return; }
    if (res.kind === 'char') {
      draft = { ...draft, name: res.name || (draft && draft.name) || '', title: res.title, stats: { ...(draft && draft.stats), ...res.stats }, image: res.image, read: res.found };
      if (!draft.cls) draft.cls = '';
      show('charForm');
      return;
    }
    if (merging && result && result.item && res.item) result = { ...result, item: R.mergeItems(result.item, res.item) };
    else if (!merging || !result) result = { item: res.item, image: res.image, point: res.panel || null };
    merging = false;
    if (result.item) toast(T('ch.captured', { slot: slotName(slot) }), nameOf(result.item), '#43d19e');
    show('result');
  }
  api.onCharsCapturing(reading);
  api.onCharsResult(onResult);

  // ---- step 1: character page ----
  function viewCapture() {
    arm('char');
    return el('div', { class: 'card-plain ch-step' },
      el('h3', {}, T('ch.step1')),
      el('ol', { class: 'vt-steps' }, el('li', {}, T('ch.char1')), el('li', {}, T('ch.char2'))),
      el('p', { class: 'hint', 'data-ch-key': 'ch.hotkey', hidden: true }),
      el('div', { class: 'row-end' },
        btn('small ghost', T('ch.cancel'), () => (char ? openChar(char.id) : close())),
        btn('small ghost', T('ch.byHand'), () => { api.charsCancel(); draft = draft || { name: '', cls: '', stats: {} }; show('charForm'); }),
        btn('primary', T('ch.charGo'), () => captureIn5('char'))));
  }

  function viewCharForm() {
    const d = draft;
    const msg = el('span', { class: 'hint err' });
    const field = (label, input) => el('label', { class: 'ct-field' }, el('span', {}, label), input);
    const name = el('input', { class: 'uq-search', type: 'text', maxLength: 40, value: d.name || '', on: { input: () => { d.name = name.value; } } });
    const cls = el('select', { class: 'select', on: { change: () => { d.cls = cls.value; } } }, el('option', { value: '' }, T('ch.pickClass')),
      D4Uniques.CLASSES.map((c) => el('option', { value: c }, T(`uq.cls.${c}`))));
    cls.value = d.cls || '';
    const stats = SHEET.map((s) => field(T(`ch.st.${s}`), el('input', { class: 'uq-search', type: 'number', min: 0, value: d.stats[s] ?? '', on: { input: (e) => { if (e.target.value === '') delete d.stats[s]; else d.stats[s] = Number(e.target.value); } } })));
    const save = async (then) => {
      if (!String(d.name).trim()) { msg.textContent = T('ch.err.name'); name.focus(); return; }
      if (!d.cls) { msg.textContent = T('ch.err.class'); cls.focus(); return; }
      const saved = await api.charsSave({ id: d.id, name: d.name, title: d.title, cls: d.cls, stats: d.stats, image: d.image });
      if (!savedOk(saved)) return;
      await refresh();
      await openChar(saved.id);
      if (then === 'gear') startGear();
    };
    const missing = !char || slots().some((s) => !char.gear[s]);
    return el('div', { class: 'card-plain ch-step' },
      el('h3', {}, T('ch.step1')),
      d.image && el('p', { class: 'hint' }, T(d.read ? 'ch.charRead' : 'ch.charNotRead')),
      el('div', { class: 'ch-form' },
        d.image ? el('img', { class: 'ch-shot', src: d.image, alt: '' }) : null,
        el('div', { class: 'ch-fields' }, field(T('ch.name'), name), field(T('ch.class'), cls), stats)),
      el('div', { class: 'row-end' }, msg,
        btn('small ghost', T('ch.cancel'), () => (d.id ? openChar(d.id) : close())),
        btn('small ghost', T('ch.again'), () => show('char')),
        d.id ? btn(missing ? 'small' : 'primary', T('ch.save'), () => save()) : null,
        missing ? btn('primary', T('ch.saveNext'), () => save('gear')) : null));
  }

  // ---- step 2: gear, one piece at a time ----
  function startGear(first) {
    slot = first || slots().find((s) => !char.gear[s]) || slots()[0];
    result = null; merging = false; asked = null;
    show('item');
  }

  function progress() {
    return el('div', { class: 'ch-progress' }, slots().map((s) => el('button', {
      type: 'button', class: `chip${s === slot ? ' on' : ''}${char.gear[s] ? ' done' : ''}`, on: { click: () => startGear(s) },
    }, `${char.gear[s] ? '✓ ' : ''}${slotName(s)}`)));
  }

  function backBox() {
    const box = el('input', { type: 'checkbox', checked: backToGame, on: { change: () => { backToGame = box.checked; localStorage.setItem(BACK_KEY, backToGame ? '1' : '0'); } } });
    return el('label', { class: 'chk ch-back' }, box, el('span', {}, T('ch.backToGame')));
  }

  let armedFor = null; // the key was already armed by next(), which also minimised the window
  function viewItem() {
    if (armedFor !== slot) arm('item'); else setTimeout(() => showKey(), 0);
    armedFor = null;
    return el('div', { class: 'card-plain ch-step' },
      el('h3', {}, T('ch.step2')), progress(),
      el('p', { class: 'ch-now' }, T('ch.now', { slot: slotName(slot) })),
      el('ol', { class: 'vt-steps' },
        el('li', {}, `${T('ch.item1')} `, el('b', {}, slotName(slot))),
        el('li', { 'data-ch-key': 'ch.item2', hidden: !key }, T('ch.item2', { key: key || '' })),
        el('li', {}, T('ch.item2b'))),
      merging ? el('p', { class: 'hint' }, T('ch.truncated')) : null,
      el('div', { class: 'row-end' }, backBox(),
        btn('small ghost', T('ch.finish'), () => openChar(char.id)),
        btn('small ghost', T('ch.byHand'), () => { api.charsCancel(); result = { item: blank(), image: pics.items[slot] || null, point: null }; show('edit'); }),
        btn('small ghost', T('ch.skip'), () => { const all = slots(); const i = all.indexOf(slot); const n = all.slice(i + 1).find((s) => !char.gear[s]); if (n) startGear(n); else openChar(char.id); }),
        btn('primary', T('ch.itemGo', { slot: slotName(slot) }), () => captureIn5('item'))));
  }
  function showKey() { for (const e of document.querySelectorAll('[data-ch-key]')) { e.hidden = !key; e.textContent = T(e.dataset.chKey, { key: key || '' }); } }

  const SLOT_TYPE = { helm: 'helm', chest: 'chest', gloves: 'gloves', pants: 'pants', boots: 'boots', amulet: 'amulet', ring1: 'ring', ring2: 'ring' };
  function blank() {
    if (char.gear[slot]) return JSON.parse(JSON.stringify(char.gear[slot]));
    const type = SLOT_TYPE[slot] || null;
    return { name: '', lang: lang(), itemPower: null, rarity: 'legendary', ancestral: true, type, slotKind: type, stats: [], power: null, ref: null };
  }

  // The empty (or only) slots where this kind of item is worn
  const rightSlot = (it) => D4Targets.rightSlot(char, slot, it);

  function viewResult() {
    const it = result.item;
    if (!it) {
      return el('div', { class: 'card-plain ch-step' }, el('h3', {}, T('ch.step2')), progress(),
        el('p', { class: 'ch-warn' }, T('ch.notRead')),
        result.image && el('img', { class: 'ch-tipshot', src: result.image, alt: '' }),
        el('div', { class: 'row-end' },
          btn('small ghost', T('ch.finish'), () => openChar(char.id)),
          btn('small ghost', T('ch.byHand'), () => { result.item = blank(); show('edit'); }),
          btn('primary', T('ch.again'), () => { result = null; show('item'); })));
    }
    const other = rightSlot(it);
    const next = nextSlot(slot);
    return el('div', { class: 'card-plain ch-step' },
      el('h3', {}, T('ch.step2')), progress(),
      el('p', { class: 'ch-now' }, `✓ ${T('ch.captured', { slot: slotName(slot) })}`),
      other ? el('div', { class: 'ch-warn' }, el('span', {}, T('ch.wrongSlot', { found: it.type ? typeName(it.type) : '?', slot: slotName(slot) })),
        btn('small', T('ch.wrongFix', { slot: slotName(other) }), () => { asked = asked || slot; slot = other; show('result'); })) : null,
      it.truncated ? el('div', { class: 'ch-warn' }, el('span', {}, T('ch.truncated')), btn('small', T('ch.rest'), () => { merging = true; show('item'); })) : null,
      el('div', { class: 'ch-check' },
        result.image ? el('img', { class: 'ch-tipshot', src: result.image, alt: '' }) : null,
        el('div', { class: `ch-item r-${it.rarity}` }, itemBody(it, true)),
        reference(it)),
      el('div', { class: 'row-end' }, el('b', { class: 'ch-ask' }, T('ch.confirm')), backBox(),
        btn('small ghost', T('ch.again'), () => { result = null; show('item'); }),
        btn('small', T('ch.fix'), () => show('edit')),
        btn('primary', next ? T('ch.yesNext', { slot: slotName(next) }) : T('ch.yesDone'), () => confirm(next))));
  }

  async function confirm(next) {
    const item = { ...result.item, point: result.point || (char.gear[slot] && char.gear[slot].point) || null, at: Date.now() };
    const saved = await api.charsSetItem(char.id, slot, item, result.image || undefined);
    if (!savedOk(saved)) return;
    char = saved;
    if (result.image) pics.items[slot] = result.image;
    result = null;
    refresh();
    if (!next) { openChar(char.id); return; }
    slot = next;
    asked = null;
    // straight back to the game, with a notification naming the next piece
    if (backToGame) {
      const k = await api.charsWait('item', true, { title: T('ch.nextTitle', { slot: slotName(next) }), body: T('ch.nextBody', { key: 'F9' }) });
      key = k;
      if (k) armedFor = next;
    }
    show('item');
  }

  // ---- what an item says ----
  function statRow(s, flag) {
    const p = statText(`ch-stat k-${s.kind}${s.ga ? ' ga' : ''}`, R.statText(s, lang()));
    if (s.range && s.range[0] !== s.range[1]) p.append(el('span', { class: 'ch-range' }, ` [${nf(s.range[0])} - ${nf(s.range[1])}]`));
    if (flag && !s.key && s.kind !== 'base') p.append(el('span', { class: 'ch-unknown' }, ` ${T('ch.unknown')}`));
    return p;
  }
  function itemBody(it, flag) {
    return [
      el('div', { class: 'uq-pop-head' }, el('div', { class: 'ch-name' }, nameOf(it)),
        el('div', { class: 'uq-pop-type' }, typeOf(it), it.itemPower ? ` · ${nf(it.itemPower)} ${T('ch.ed.power').toLowerCase()}` : '')),
      ...it.stats.map((s) => statRow(s, flag)),
      it.power ? statText('ch-power', it.power.text) : null,
    ].filter(Boolean);
  }

  const wowSearch = (it) => `https://www.wowhead.com/diablo-4/${lang() === 'fr' ? 'fr/' : ''}search?q=${encodeURIComponent(it.ref ? it.ref[lang()] || it.ref.en : it.name)}`;
  function reference(it) {
    const box = el('div', { class: 'ch-ref' }, el('div', { class: 'uq-pop-label' }, T('ch.ref')));
    if (!it.ref) { box.append(el('p', { class: 'hint' }, T('ch.refNone'))); return box; }
    const link = el('a', { class: 'btn small ghost', href: wowSearch(it), target: '_blank', rel: 'noopener noreferrer' }, T('ch.refOpen'));
    if (it.ref.kind === 'aspect') {
      const row = D4ItemDb.ASPECTS.find((r) => r[0] === it.ref.en);
      box.append(el('p', { class: 'ch-refname' }, T('ch.refAspect', { name: aspectName(it.ref) })));
      if (row) box.append(el('p', { class: 'ch-power' }, row[lang() === 'fr' ? 3 : 2]));
      box.append(link);
      return box;
    }
    const u = D4Uniques.ITEMS.find((x) => R.plain(x.en) === R.plain(it.ref.en));
    box.append(el('p', { class: 'ch-refname' }, T('ch.refUnique', { name: it.ref[lang()] || it.ref.en })));
    const body = el('div', { class: 'ch-refbody' }, el('p', { class: 'hint' }, T(u ? 'ch.refLoading' : 'ch.refOffline')));
    box.append(body, link);
    if (u) {
      api.uniqueStats(u.id, lang()).catch(() => ({ status: 'offline' })).then((r) => {
        if (!r || r.status !== 'ok') { body.replaceChildren(el('p', { class: 'hint' }, T('ch.refOffline'))); return; }
        body.replaceChildren(...[...r.stats.base, ...r.stats.affixes].map((l) => statText('ch-stat', l)), statText('ch-power', r.stats.power));
      });
    }
    return box;
  }

  // ---- manual edit ----
  function viewEdit() {
    const it = result.item;
    const field = (label, input) => el('label', { class: 'ct-field' }, el('span', {}, label), input);
    const name = el('input', { class: 'uq-search', type: 'text', maxLength: 120, value: nameOf(it) === typeOf(it) ? '' : nameOf(it) });
    const quality = el('select', { class: 'select' }, RARITY.map((r) => el('option', { value: r }, T(`ch.r.${r}`))));
    quality.value = RARITY.includes(it.rarity) ? it.rarity : 'legendary';
    const kinds = R.TYPES.filter((t) => R.fits(t[3], slot));
    const type = el('select', { class: 'select' }, (kinds.length ? kinds : R.TYPES).map((t) => el('option', { value: t[2] }, typeName(t[2]))));
    if (it.type) type.value = it.type;
    const ip = el('input', { class: 'uq-search', type: 'number', min: 0, max: 2000, value: it.itemPower ?? '' });
    const anc = el('input', { type: 'checkbox', checked: it.ancestral });
    const rows = el('div', { class: 'ch-rows' });
    const known = el('datalist', { id: 'ch-known' }, D4ItemDb.AFFIXES.map((a) => el('option', { value: a[lang() === 'fr' ? 1 : 0] })));
    const addRow = (s) => {
      const text = el('input', { class: 'uq-search', type: 'text', maxLength: 300, list: 'ch-known', value: s ? R.statText(s, lang()) : '' });
      const kind = el('select', { class: 'select' }, ['affix', 'gem', 'base'].map((k) => el('option', { value: k }, T(`ch.kind.${k}`))));
      kind.value = s ? s.kind : 'affix';
      const ga = el('input', { type: 'checkbox', checked: !!(s && s.ga) });
      const row = el('div', { class: 'ch-edrow' }, kind, text, el('label', { class: 'chk' }, ga, '★'), btn('small ghost', '✕', () => row.remove(), { title: T('ch.ed.remove'), 'aria-label': T('ch.ed.remove') }));
      row.read = () => {
        const t = text.value.trim();
        if (!t || /#/.test(t)) return null; // empty, or a suggestion whose number was left out
        const same = s && t === R.statText(s, lang());
        const st = same ? { ...s } : { ...R.parseStat(t, lang()), range: s ? s.range : null };
        delete st.score;
        return { ...st, kind: kind.value, ga: ga.checked };
      };
      rows.append(row);
      return text;
    };
    it.stats.forEach(addRow);
    const power = el('textarea', { class: 'uq-search ch-area', rows: 3, maxLength: 1500, value: it.power ? it.power.text : '' });
    const apply = () => {
      const t = R.TYPES.find((x) => x[2] === type.value);
      const typed = name.value.trim();
      const p = power.value.trim();
      const u = ['unique', 'mythic'].includes(quality.value) && D4ItemDb.UNIQUES.find((x) => [x[0], x[1]].some((n) => R.plain(n) === R.plain(typed)));
      const ref = u ? { kind: 'unique', en: u[0], fr: u[1] } : it.ref && it.ref.kind === 'aspect' && quality.value === 'legendary' && p ? it.ref : null;
      result.item = {
        ...it, name: typed, rarity: quality.value, type: t[2], slotKind: t[3], itemPower: ip.value ? Number(ip.value) : null, ancestral: anc.checked, truncated: false, ref,
        stats: [...rows.children].map((r) => r.read()).filter(Boolean),
        power: p ? (it.power && it.power.text === p ? it.power : { text: p, v: R.numbers(p, it.lang) }) : null,
      };
      show('result');
    };
    return el('div', { class: 'card-plain ch-step' },
      el('h3', {}, `${T('ch.fix')} · ${slotName(slot)}`),
      el('div', { class: 'ch-check two' },
        result.image ? el('img', { class: 'ch-tipshot', src: result.image, alt: '' }) : null,
        el('div', {},
          el('div', { class: 'ch-fields' }, field(T('ch.name'), name), field(T('ch.ed.quality'), quality), field(T('ch.ed.type'), type), field(T('ch.ed.power'), ip)),
          el('label', { class: 'chk ch-anc' }, anc, el('span', {}, T('ch.ed.anc'))),
          el('p', { class: 'hint' }, T('ch.ed.stats')), known, rows,
          btn('small ghost', `+ ${T('ch.ed.add')}`, () => addRow(null).focus()),
          el('label', { class: 'ct-field ch-powerfield' }, el('span', {}, T('ch.ed.legend')), power))),
      el('div', { class: 'row-end' },
        btn('small ghost', T('ch.cancel'), () => { if (it.name || it.stats.length) show('result'); else { result = null; show('item'); } }),
        btn('primary', T('ch.ed.ok'), apply)));
  }

  // ---- the game's stats panel: captured part by part, then shown as a report ----
  let lastStats = null; // what the last picture gave: { n, found, image }
  async function keepStats(res) {
    if (res.found) {
      const c = await api.charsSavePart(char.id, 'sheet', Sheet.merge(char.sheet, res), { key: 'stats', image: res.image, seen: res.seen });
      if (!savedOk(c)) { arm('stats'); return; }
      char = c;
      list = list.map((x) => (x.id === c.id ? c : x));
      const p = await api.charsPictures(c.id);
      if (p && !p.error) pics = p;
    }
    lastStats = { found: res.found, n: Object.keys(res.rows).length, image: res.image };
    renderList();
    show(res.found && Sheet.parts(char.sheet).every((p) => p.done) ? 'view' : 'stats');
    if (mode === 'view') { toast(T('ss.done'), T('ss.doneSub'), '#43d19e'); const e = $('#ch-sheet-report'); if (e) e.scrollIntoView({ block: 'start' }); }
  }
  const statValue = (r) => `${nf(r.v)}${r.pct ? '%' : ''}`;
  const statsProgress = (parts) => el('div', { class: 'ch-progress' }, parts.map((p) => el('span', { class: `chip${p.done ? ' done' : ''}`, title: p.missing.map((n) => Sheet.label(n, lang())).join(', ') }, `${p.done ? '✓' : p.n ? '◐' : '○'} ${T(`ss.s.${p.id}`)}`)));
  function viewStats() {
    arm('stats');
    const parts = Sheet.parts(char.sheet), left = parts.filter((p) => !p.done), l = lastStats;
    return el('div', { class: 'card-plain ch-step' }, el('h3', {}, T('ss.title')), statsProgress(parts),
      l ? el('p', { class: l.found ? 'ch-now' : 'ch-warn' }, l.found ? `✓ ${T('ss.read', { n: l.n })}` : T('ss.miss')) : null,
      l && l.found && left.length ? el('p', { class: 'hint' }, T('ss.left', { list: left.flatMap((p) => p.missing).map((n) => Sheet.label(n, lang())).join(', ') })) : null,
      l && !l.found && l.image ? el('img', { class: 'ch-tipshot', src: l.image, alt: '' }) : null,
      el('ol', { class: 'vt-steps' }, el('li', {}, T('ss.step1')), el('li', {}, T('ss.step2')), el('li', {}, T('ss.step3'))),
      el('p', { class: 'hint', 'data-ch-key': 'ch.hotkey', hidden: true }),
      el('div', { class: 'row-end' }, btn('small ghost', T('ch.finish'), () => { lastStats = null; openChar(char.id); }), btn('primary', T(l && l.found ? 'ss.next' : 'ss.go'), () => captureIn5('stats'))));
  }
  let fixing = false; // the report's values are being corrected
  function statsReport() {
    const sheet = char.sheet, parts = Sheet.parts(sheet), n = parts.reduce((s, p) => s + p.n, 0), left = parts.some((p) => !p.done);
    const go = () => { lastStats = null; fixing = false; show('stats'); };
    const card = (...kids) => el('div', { class: 'card-plain', id: 'ch-sheet-report' }, el('h3', {}, T('ss.title')), kids);
    if (!n) return card(el('p', { class: 'hint' }, T('ss.none')), el('div', { class: 'row-end' }, btn('primary', T('ss.go'), go)));
    const store = async (rows, shot) => {
      const c = await api.charsSavePart(char.id, 'sheet', rows && { at: sheet.at, rows }, shot);
      if (!savedOk(c)) return;
      char = c;
      list = list.map((x) => (x.id === c.id ? c : x));
      render();
      document.dispatchEvent(new CustomEvent('d4:char', { detail: 'sheet' }));
    };
    const cell = (r) => {
      if (!fixing) return statValue(r);
      const e = el('input', { class: 'uq-search cx-num', type: 'number', step: 'any', min: 0, value: r.v, 'aria-label': Sheet.label(r.name, lang()), on: { change: () => { const v = Number(e.value); if (e.value !== '' && Number.isFinite(v) && v >= 0) store({ ...sheet.rows, [r.name]: { ...sheet.rows[r.name], v } }); else e.value = r.v; } } });
      return e;
    };
    let sure = false;
    const again = btn('small ghost', T('ss.reset'), () => {
      if (!sure) { sure = true; again.textContent = T('ss.resetSure'); setTimeout(() => { sure = false; again.textContent = T('ss.reset'); }, 4000); return; }
      fixing = false;
      store(null, { key: 'stats', clear: true });
    });
    return card(el('p', { class: 'hint' }, T('ss.hint', { date: new Date(sheet.at).toLocaleString(lang() === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })),
      left ? [statsProgress(parts), el('p', { class: 'hint' }, T('ss.left', { list: parts.flatMap((p) => p.missing).map((x) => Sheet.label(x, lang())).join(', ') }))] : null,
      el('div', { class: 'ss-report' }, parts.filter((p) => p.n).map((p) => el('section', {}, el('h4', {}, T(`ss.s.${p.id}`)), el('dl', { class: 'ch-dl' }, Sheet.rowsOf(sheet, p.id).map((r) => [el('dt', {}, Sheet.label(r.name, lang())), el('dd', {}, cell(r))]))))),
      el('div', { class: 'row-end' }, again, btn('small ghost', T(fixing ? 'ss.fixed' : 'ch.fix'), () => { fixing = !fixing; render(); }), btn(left ? 'small primary' : 'small', T(left ? 'ss.rest' : 'ch.again'), go)));
  }

  // ---- the character: picture with its gear, recap, totals, export ----
  /** The character's class: every subtab adapts to it. What was captured for another class waits until it is chosen again. */
  function classPicker() {
    const pick = el('select', { class: 'select', on: { change: async () => {
      if (!pick.value) { pick.value = char.cls || ''; return; }
      const c = await api.charsSave({ id: char.id, cls: pick.value });
      if (!savedOk(c)) { pick.value = char.cls || ''; return; }
      const p = await api.charsPictures(c.id);
      char = c;
      list = list.map((x) => (x.id === c.id ? c : x));
      if (p && !p.error) pics = p;
      renderList();
      if (mode !== 'view') { draft = null; result = null; merging = false; mode = 'view'; }
      render();
      document.dispatchEvent(new CustomEvent('d4:char', { detail: 'class' }));
      toast(T('ch.classNow', { cls: T(`uq.cls.${c.cls}`) }), T('ch.classKept'), '#43d19e');
    } } }, char.cls ? null : el('option', { value: '' }, T('ch.pickClass')), D4Uniques.CLASSES.map((c) => el('option', { value: c }, T(`uq.cls.${c}`))));
    pick.value = char.cls || '';
    return el('label', { class: 'cx-inline ch-class', title: T('ch.classHint') }, el('span', {}, T('ch.class')), pick);
  }

  // Top of the open character's section, in every subtab: the subtab bar, then whose character it is
  const head = (...actions) => [
    D4Chars.tabs(),
    el('div', { class: 'row-between' },
      el('div', {}, el('h2', { class: 'ch-title' }, char.name), char.title ? el('p', { class: 'hint ch-sub' }, char.title) : null, el('div', { class: 'ch-who' }, classPicker(), levelBox())),
      el('div', { class: 'ch-actions' }, actions, overlaySwitch())),
  ];
  /** The character's level: below the highest one, Global Stats only counts the gear and the skills. */
  function levelBox() {
    const max = D4Build.MAX_LEVEL;
    const box = el('input', { class: 'uq-search ch-level', type: 'number', min: 1, max, step: 1, value: D4Build.levelOf(char), on: { change: async () => {
      const level = Math.min(max, Math.max(1, Math.round(Number(box.value)) || max));
      box.value = level;
      const c = await api.charsSave({ id: char.id, level });
      if (!savedOk(c)) { box.value = D4Build.levelOf(char); return; }
      char = c;
      list = list.map((x) => (x.id === c.id ? c : x));
      renderList();
      document.dispatchEvent(new CustomEvent('d4:char', { detail: 'level' }));
    } } });
    return el('label', { class: 'cx-inline ch-class', title: T('ch.levelHint', { max }) }, el('span', {}, T('ch.level')), box);
  }
  // The capture overlay belongs to one character at a time
  function overlaySwitch() {
    const id = char.id;
    const box = el('input', { type: 'checkbox', checked: overlayFor === id, on: { change: async () => {
      if (!box.checked) { api.overlayClose(); return; }
      if (await api.overlayOpen(id)) toast(T('ov.switch'), T('ov.opened'), '#43d19e'); else box.checked = false;
    } } });
    return el('label', { class: 'ch-overlay', title: T('ov.switchHint') }, el('span', {}, T('ov.switch')), el('span', { class: 'switch', 'data-overlay': id }, box, el('span', {})));
  }
  api.onOverlayState(({ id }) => {
    overlayFor = id;
    for (const e of document.querySelectorAll('[data-overlay]')) e.firstChild.checked = e.dataset.overlay === id;
  });
  // the overlay saved something: show it, in its own subtab
  api.onCharsChanged(async ({ id, sub }) => {
    await refresh();
    if (mode === 'view' && char && char.id !== id) await openChar(id);
    if (!char || char.id !== id) return;
    const c = list.find((x) => x.id === id);
    if (!c) return;
    char = c;
    const p = await api.charsPictures(id);
    if (p && !p.error && char.id === id) pics = p;
    if (mode === 'view') { show('view'); D4Chars.go(sub); }
  });
  function viewChar() {
    const missing = slots().filter((s) => !char.gear[s]);
    return [
      el('div', { class: 'card-plain' },
        head(
          btn('small ghost', T('ch.view.editChar'), () => { draft = { id: char.id, name: char.name, title: char.title, cls: char.cls, stats: { ...char.stats }, image: pics.portrait, read: true }; show('charForm'); }),
          missing.length ? btn('small primary', T('ch.view.continue'), () => startGear(missing[0])) : null),
        el('div', { class: 'ch-sheet' }, doll(), el('div', { class: 'ch-side' }, sheetStats(), el('p', { class: 'hint' }, T('ch.view.hover'))))),
      statsReport(),
      el('div', { class: 'card-plain' }, el('h3', {}, T('ch.gear')), el('div', { class: 'ch-gear' }, slots().map(gearCard))),
      el('div', { class: 'card-plain' }, el('h3', {}, T('ch.recap')), el('p', { class: 'hint' }, T('ch.recapHint')), recap()),
      exportBox(),
    ];
  }

  // Where a piece is on the picture: its usual place, or where the mouse was when it was captured
  function spot(s) {
    const d = SPOTS[s];
    const p = char.gear[s] && char.gear[s].point;
    return p && p.x != null && Math.hypot(p.x - d[0], (p.y - d[1]) * 0.97) > 0.07 ? [p.x, p.y] : d;
  }
  function doll() {
    const box = el('div', { class: `ch-doll${pics.portrait ? '' : ' none'}` }, pics.portrait ? el('img', { src: pics.portrait, alt: char.name, draggable: false }) : el('p', { class: 'hint' }, T('ch.view.noPic')));
    for (const s of slots()) {
      const it = char.gear[s];
      const [x, y] = spot(s);
      const b = el('button', { type: 'button', class: `ch-spot${it ? ` has r-${it.rarity}` : ''}`, 'aria-label': `${slotName(s)}${it ? `: ${nameOf(it)}` : ''}`, on: { click: () => (it ? editPiece(s) : startGear(s)) } }, it ? '' : '+');
      b.style.left = `${x * 100}%`;
      b.style.top = `${y * 100}%`;
      hover(b, s);
      box.append(b);
    }
    return box;
  }

  function hover(e, s) {
    const at = (x, y) => {
      const pad = 12;
      pop.style.left = `${x + 20 + pop.offsetWidth > innerWidth - pad ? Math.max(pad, x - pop.offsetWidth - 20) : x + 20}px`;
      pop.style.top = `${Math.max(pad, Math.min(y + 14, innerHeight - pop.offsetHeight - pad))}px`;
    };
    const open = (x, y) => {
      const it = char.gear[s];
      pop.className = `uq-pop ch-pop${it ? ` r-${it.rarity}` : ''}`;
      pop.replaceChildren(el('div', { class: 'uq-pop-label' }, slotName(s)), ...(it ? itemBody(it) : [el('p', { class: 'uq-pop-msg' }, T('ch.view.empty'))]));
      pop.hidden = false;
      at(x, y);
    };
    e.addEventListener('pointerenter', (ev) => open(ev.clientX, ev.clientY));
    e.addEventListener('pointermove', (ev) => at(ev.clientX, ev.clientY));
    e.addEventListener('focus', () => { const r = e.getBoundingClientRect(); if (e.matches(':focus-visible')) open(r.right, r.top); });
    e.addEventListener('pointerleave', () => { pop.hidden = true; });
    e.addEventListener('blur', () => { pop.hidden = true; });
  }

  function editPiece(s) { slot = s; result = { item: JSON.parse(JSON.stringify(char.gear[s])), image: pics.items[s] || null, point: char.gear[s].point }; show('edit'); }

  function sheetStats() {
    const have = SHEET.filter((s) => char.stats[s] != null);
    return have.length ? el('div', {}, el('h3', {}, T('ch.view.sheet')), el('p', { class: 'hint' }, T('ch.view.sheetHint')),
      el('dl', { class: 'ch-dl' }, have.map((s) => [el('dt', {}, T(`ch.st.${s}`)), el('dd', {}, nf(char.stats[s]))]))) : null;
  }

  function gearCard(s) {
    const it = char.gear[s];
    const head = el('div', { class: 'uq-pop-label' }, slotName(s));
    if (!it) return el('div', { class: 'ch-card empty' }, head, el('p', { class: 'hint' }, T('ch.view.empty')), btn('small ghost', T('ch.view.capture'), () => startGear(s)));
    return el('div', { class: `ch-card r-${it.rarity}` }, head, itemBody(it),
      el('div', { class: 'ch-cardact' }, btn('small ghost', T('ch.fix'), () => editPiece(s)), btn('small ghost', T('ch.again'), () => startGear(s))));
  }

  function recap() {
    const worn = Object.fromEntries(slots().filter((s) => char.gear[s]).map((s) => [s, char.gear[s]]));
    const rows = R.totals(worn);
    if (!rows.length) return el('p', { class: 'hint' }, T('ch.recapEmpty'));
    const from = (p) => (p.from ? `${R.statText({ key: p.from, v: [p.value] }, lang())}` : `${slotName(p.slot)}${p.value != null ? ` ${nf(p.value)}${p.ga ? ' ★' : ''}` : ''}`);
    return el('div', { class: 'ch-totals' }, GROUPS.map((g) => {
      const mine = rows.filter((r) => r.group === g);
      return mine.length ? el('section', {}, el('h4', {}, T(`ch.g.${g}`)), mine.map((r) => el('div', { class: 'ch-total' },
        statText('ch-stat', r.key ? R.statText({ key: r.key, v: r.v }, lang()) : r.text), el('small', {}, r.parts.map(from).join(' + '))))) : null;
    }));
  }

  function exportBox() {
    const run = async (s, b) => {
      b.disabled = true;
      const r = await api.charsExport(char.id, s.id);
      b.disabled = false;
      if (!r || r.error) { toast(T('ch.exp'), (r && r.error) || T('ch.err.export'), '#ff7b7b'); return; }
      lastExport = { ...r, how: how(s) };
      toast(T('ch.exp.done', { name: r.name }), r.file, '#43d19e');
      if (mode === 'view') done.replaceChildren(...doneMsg());
    };
    const how = (s) => (s.mode === 'sheet' ? T('ch.exp.sheet') : { d4cweb: T('ch.exp.d4cweb'), auscraft: T('ch.exp.auscraft'), dmgcalc: T('ch.exp.dmgcalc') }[s.id]);
    const card = (s) => el('button', { type: 'button', class: 'ct-choice ch-site', disabled: !Object.keys(char.gear).length, on: { click: (e) => run(s, e.currentTarget) } }, el('span', {}, el('b', {}, s.name), el('small', {}, how(s))));
    const doneMsg = () => (lastExport ? [el('p', {}, el('b', {}, T('ch.exp.done', { name: lastExport.name })), ` · ${lastExport.how}`), el('p', { class: 'hint ch-file' }, lastExport.file), btn('small', T('ch.exp.show'), () => api.charsShowExport())] : []);
    const done = el('div', { class: 'ch-done' }, doneMsg());
    return el('div', { class: 'card-plain' }, el('h3', {}, T('ch.exp')), el('p', { class: 'hint' }, T('ch.expHint')),
      el('h4', {}, T('ch.expDirect')), el('div', { class: 'ch-sites' }, sites.filter((s) => s.mode !== 'sheet').map(card)),
      el('h4', {}, T('ch.expSheet')), el('div', { class: 'ch-sites' }, sites.filter((s) => s.mode === 'sheet').map(card)), done);
  }

  // ---- what the other subtabs use (chartabs.js) ----
  window.D4Chars = {
    el, btn, nf, statRow, countdown, head,
    tabs: () => null, // chartabs.js puts its bar here
    mode: () => mode,
    closeWait: () => { wait.box.hidden = true; },
    char: () => char,
    pics: () => pics,
    classPicker,
    setChar: (c) => { char = c; list = list.map((x) => (x.id === c.id ? c : x)); },
    rearm: () => { if (mode === 'view') render(); else if (['char', 'item', 'stats'].includes(mode)) { armedFor = null; render(); } },
    captureStats: () => { lastStats = null; fixing = false; show('stats'); },
  };

  // ---- wiring ----
  $('#ch-new').addEventListener('click', () => { char = null; draft = null; result = null; show('char'); renderList(); });
  $('#ch-edit').addEventListener('click', () => { if (list.length === 1) openChar(list[0].id); else $('#ch-list').scrollIntoView({ behavior: 'smooth' }); });
  // leaving the tab frees the capture key; coming back arms it again
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
    pop.hidden = true;
    if (t.dataset.tab !== 'chars') api.charsCancel();
    else if (main.hidden) return; // another subtab is open
    else if (mode === 'char' || mode === 'stats' || (mode === 'item' && armedFor !== slot)) arm(mode);
  }));
  document.addEventListener('d4:language', () => { renderList(); if (mode !== 'edit' && mode !== 'charForm') render(); });
  (async () => { sites = await api.charsSites(); await refresh(); if (list.length && !mode) openChar(list[0].id); })();
})();
