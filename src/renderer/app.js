/* global D4Dom, D4Schedule, D4Season, D4I18n, D4Timers, D4TimerRows, D4Order, D4Reorder, D4VendorOcr, D4Uniques, D4PatchNotes, D4Tiers, D4LootFilter */
(() => {
  'use strict';
  const S = D4Schedule, Rows = D4TimerRows;
  const { mk, put } = D4Dom;
  const api = window.d4;
  const I18n = D4I18n;
  const T = (key, vars) => I18n.t(settings && settings.language, key, vars);
  const evName = (id) => T(`ev.${id}.name`);
  const loc = () => I18n.locale(settings && settings.language);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  let settings = null;
  const filters = { worldboss: true, helltide: true, legion: false, timers: true };

  const COLORS = new Proxy({}, { get: (_t, k) => `var(--c-${['worldboss', 'helltide2', 'legion', 'timer', 'custom'].includes(k) ? k : 'helltide'})` });
  const ICONS = {
    worldboss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3C7.600 3 4.500 6 4.500 10c0 2.300 1 3.700 2.500 4.800V18a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3.200c1.500-1.100 2.500-2.500 2.500-4.800C19.500 6 16.400 3 12 3Z"/><circle cx="9" cy="11" r="1.300" fill="currentColor"/><circle cx="15" cy="11" r="1.300" fill="currentColor"/><path d="M10 19v2M14 19v2"/></svg>',
    helltide: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 3.500-1 5-2.500 7C8 11 7 12.500 7 15a5 5 0 0 0 10 0c0-1.700-.700-3-1.600-4.200C14.600 9.600 14.300 8 15 6c-1.600.8-2.800 2-3 3.500C11.700 7 12.600 4.600 12 2Z"/></svg>',
    helltide2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2c1 3.500-1 5-2.500 7C8 11 7 12.500 7 15a5 5 0 0 0 10 0c0-1.700-.700-3-1.600-4.200C14.600 9.600 14.300 8 15 6c-1.600.8-2.800 2-3 3.500C11.700 7 12.600 4.600 12 2Z"/><path d="M3 21h18" opacity=".6"/></svg>',
    legion: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.500 4 20 4 20 9.500 10 19.500 4.500 19.500 4.500 14Z" transform="translate(0 0)"/><path d="m8 16 1.500 1.500M4 20l2-2"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.300 20a2 2 0 0 0 3.400 0"/></svg>',
  };

  // -------------------------------------------------------------------------------------
  // helpers
  // -------------------------------------------------------------------------------------
  const fmt = (opts) => I18n.dateFormat(settings && settings.language, opts);
  const fmtTime = (ts) => fmt({ hour: '2-digit', minute: '2-digit', hour12: !!settings.hour12 }).format(ts);
  const rel = (ms) => {
    const m = Math.max(0, Math.round(ms / S.MIN));
    return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
  };
  const ago = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    if (s < 60) return T('ago.s', { n: s });
    const m = Math.floor(s / 60);
    return m < 60 ? T('ago.m', { n: m }) : T('ago.hm', { h: Math.floor(m / 60), m: m % 60 });
  };
  const cfgOf = (id) => settings.events[id];

  async function save(patch) {
    const res = await api.setSettings(patch);
    settings = res.settings; // the page is brought up to date by settings:changed, which main.js sends for every change
    showHotkeyErrors(res.hotkeyErrors || {});
    return res;
  }

  // -------------------------------------------------------------------------------------
  // language: fills every [data-i18n] element; re-run whenever the language changes
  // -------------------------------------------------------------------------------------
  let appliedLang = null;

  function applyI18n(root = document) {
    $$('[data-i18n]', root).forEach((el) => { el.textContent = T(el.dataset.i18n); });
    $$('[data-i18n-html]', root).forEach((el) => { el.innerHTML = T(el.dataset.i18nHtml); }); // our own strings only
    $$('[data-i18n-attr]', root).forEach((el) => {
      for (const pair of el.dataset.i18nAttr.split(',')) {
        const [attr, key] = pair.split(':');
        el.setAttribute(attr.trim(), T(key.trim()));
      }
    });
  }

  function applyLanguage() {
    appliedLang = settings.language;
    document.documentElement.lang = settings.language;
    document.title = T('app.title');
    const sel = $('#s-lang');
    if (!sel.options.length) {
      for (const [code, { label }] of Object.entries(I18n.LANGS)) sel.add(new Option(label, code));
    }
    applyI18n();
    for (const r of Object.values(cardRefs)) r.nextsKey = null; // re-render times in the new locale
    timersKey = null;
    timelineHtml = null;
    showHotkeyErrors(lastHotkeyErrors);
    renderChrono();
    renderUpdate();
    redraw(...Object.keys(TAB_VIEWS));
    document.dispatchEvent(new Event('d4:language'));
  }

  // what characters.js (Characters import tab) shares with the rest of the app
  window.D4App = { T, toast, chime, statText, lang: () => (settings && settings.language) || 'en', openTab: (id) => $(`.tab[data-tab="${id}"]`).click() };

  // -------------------------------------------------------------------------------------
  // tabs
  // -------------------------------------------------------------------------------------
  $$('.tab').forEach((btn) => btn.addEventListener('click', () => {
    $$('.tab').forEach((b) => b.classList.toggle('active', b === btn));
    $$('.panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${btn.dataset.tab}`));
    $('#tools-btn').classList.toggle('active', !!btn.closest('#tools-menu'));
    showTools(false);
    openedTab = btn.dataset.tab;
    if (stale.has(openedTab)) redraw(openedTab);
    if (openedTab === 'pit') renderChrono();
    if (settings) frame();
  }));

  // These tabs hold a lot: each is drawn when it is opened, and again only when something in it changed
  const TAB_VIEWS = { uniques: () => renderUniques(), naner: () => renderPatchNotes(), tiers: () => renderTiers(), loot: () => renderLoot() };
  const stale = new Set(Object.keys(TAB_VIEWS));
  let openedTab = $('.tab.active').dataset.tab;
  function redraw(...ids) {
    for (const id of ids) {
      if (id === openedTab && settings) { stale.delete(id); TAB_VIEWS[id](); } else stale.add(id);
    }
  }

  // Toolbox: its menu opens when the mouse is over it, or with a click, Enter or the arrow keys
  const toolbox = $('#toolbox');
  const toolItems = $$('.tab', toolbox);
  let toolsTimer = null;
  function showTools(open) {
    clearTimeout(toolsTimer);
    toolbox.classList.toggle('open', open);
    $('#tools-btn').setAttribute('aria-expanded', String(open));
  }
  toolbox.addEventListener('mouseenter', () => showTools(true));
  toolbox.addEventListener('mouseleave', () => { clearTimeout(toolsTimer); toolsTimer = setTimeout(() => showTools(false), 200); });
  toolbox.addEventListener('focusout', (e) => { if (e.relatedTarget && !toolbox.contains(e.relatedTarget)) showTools(false); });
  document.addEventListener('pointerdown', (e) => { if (!toolbox.contains(e.target)) showTools(false); });
  $('#tools-btn').addEventListener('click', (e) => { showTools(true); if (!e.detail) toolItems[0].focus(); }); // detail 0: keyboard
  toolbox.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { $('#tools-btn').focus(); showTools(false); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    showTools(true);
    const at = toolItems.indexOf(document.activeElement);
    toolItems[at < 0 ? (step > 0 ? 0 : toolItems.length - 1) : (at + step + toolItems.length) % toolItems.length].focus();
  });

  // -------------------------------------------------------------------------------------
  // event cards
  // -------------------------------------------------------------------------------------
  const cardRefs = {};
  // Usual places. Row 1: World Boss + Legion. Row 2: every Helltide, sharing the row equally (2 or 3 boxes, same space).
  const EVENTS = Rows.usual([]);
  const EVENT_ROWS = [EVENTS.filter((id) => !id.startsWith('helltide')).length, EVENTS.filter((id) => id.startsWith('helltide')).length]; // boxes in each row

  function buildCards() {
    for (const id of EVENTS) {
      const el = document.createElement('article');
      el.className = 'ecard';
      el.dataset.id = id;
      el.innerHTML = `
        <div class="ehead">
          <div class="eico">${ICONS[id] || ICONS.helltide}</div>
          <div><div class="etitle" data-i18n="ev.${id}.name"></div><div class="esub" data-i18n="ev.${id}.sub"></div></div>
          <span class="pill"></span>
        </div>
        <div class="ecount"><span class="big">--:--</span><span class="cap"></span></div>
        <div class="bar"><i></i></div>
        <div class="etimes">
          <div><span class="l1"></span><b class="v1">--</b></div>
          <div><span class="l2"></span><b class="v2">--</b></div>
        </div>
        <div class="enext"><span data-i18n="card.then"></span><span class="nexts"></span></div>
        <div class="efoot">
          <button class="bell" aria-pressed="false" data-i18n-attr="title:card.bellTitle">${ICONS.bell}</button>
          <div class="lead"><span class="lw" data-i18n="card.warn"></span>
            <div class="seg">
              <button data-m="1">1</button><button data-m="5">5</button><button data-m="10">10</button><button data-m="15">15</button>
              <input type="number" min="1" max="60" data-i18n-attr="aria-label:card.customMinutes" />
            </div><span class="lw" data-i18n="card.minBefore"></span>
          </div>
          <label class="chk"><input type="checkbox" class="atstart" /> <span data-i18n="card.atStart"></span></label>
        </div>`;
      applyI18n(el);
      cardRefs[id] = {
        el, pill: $('.pill', el), big: $('.big', el), cap: $('.cap', el), bar: $('.bar i', el),
        l1: $('.l1', el), v1: $('.v1', el), l2: $('.l2', el), v2: $('.v2', el), nexts: $('.nexts', el),
        bell: $('.bell', el), lead: $('.lead', el), segBtns: $$('.seg button', el), custom: $('.seg input', el), atStart: $('.atstart', el),
      };
      const r = cardRefs[id];
      r.bell.addEventListener('click', () => save({ events: { [id]: { alert: !cfgOf(id).alert } } }));
      r.segBtns.forEach((b) => b.addEventListener('click', () => save({ events: { [id]: { lead: +b.dataset.m } } })));
      r.custom.addEventListener('change', () => {
        const v = Math.min(60, Math.max(1, Math.round(+r.custom.value || 5)));
        save({ events: { [id]: { lead: v } } });
      });
      r.atStart.addEventListener('change', () => save({ events: { [id]: { atStart: r.atStart.checked } } }));
    }
  }

  // The bars slide to each new width: a tenth of a percent is less than a pixel, so smaller steps would only keep the page busy
  const setBar = (e, share) => { const w = `${Math.round(Math.max(0, Math.min(1, share)) * 1000) / 10}%`; if (e.style.width !== w) e.style.width = w; };

  function updateCards(now) {
    for (const id of S.ORDER) {
      const ev = S.EVENTS[id];
      const cfg = cfgOf(id);
      const r = cardRefs[id];
      const { st, state, stateKey, left } = Rows.eventRow(id, cfg, now);

      r.el.classList.toggle('active', st.active);
      r.el.classList.toggle('soon', state === 'soon');
      put(r.pill, T(stateKey || 'card.upcoming'));
      put(r.big, S.formatCountdown(left));
      if (ev.kind === 'window') {
        put(r.cap, T(st.active ? 'card.untilEnds' : 'card.untilStarts'));
        put(r.l1, T(st.active ? 'card.started' : 'card.starts')); put(r.v1, fmtTime(st.active ? st.lastStart : st.nextStart));
        put(r.l2, T('card.ends')); put(r.v2, fmtTime(st.active ? st.lastEnd : st.nextEnd));
        setBar(r.bar, st.active ? (now - st.lastStart) / ev.duration : (now - st.lastEnd) / (st.nextStart - st.lastEnd));
      } else {
        put(r.cap, T('card.untilSpawn'));
        put(r.l1, T('card.next')); put(r.v1, fmtTime(st.nextStart));
        put(r.l2, T('card.last')); put(r.v2, `${fmtTime(st.lastStart)} · ${ago(now - st.lastStart)}`);
        setBar(r.bar, (now - st.lastStart) / ev.period);
      }

      const upcomingStarts = S.upcoming(ev, now, st.active ? 3 : 4, cfg.offsetMin).slice(st.active ? 0 : 1, st.active ? 2 : 3);
      const key = upcomingStarts.join(',') + settings.hour12;
      if (r.nextsKey !== key) {
        r.nextsKey = key;
        r.nexts.innerHTML = upcomingStarts.map((t) => `<span class="t">${fmtTime(t)}</span>`).join(' ');
      }
    }
  }

  // -------------------------------------------------------------------------------------
  // end of season: to the second once Blizzard has announced the date, in days while it is an estimate
  // -------------------------------------------------------------------------------------
  function updateSeason(now) {
    const sn = D4Season.CURRENT;
    const st = D4Season.status(sn, now);
    const over = st.over && sn.confirmed; // an estimated date going by doesn't mean the season ended
    const days = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
    const fmtDate = (ts) => days.format(ts).replace(/^1 (?=\p{L})/u, settings.language === 'fr' ? '1er ' : '1 ');
    const withTime = (ts) => `${fmtDate(ts)} · ${fmtTime(ts)}`;
    const set = (id, text) => put($(id), text);

    set('#sn-title', T('sn.title', { n: sn.number }));
    set('#sn-sub', sn.name[settings.language] || sn.name.en);
    set('#sn-pill', T(over ? 'sn.over' : sn.confirmed ? 'sn.confirmed' : 'sn.estimated'));
    let big;
    if (over) big = T('sn.isOver');
    else if (sn.confirmed) big = T('sn.exact', { d: st.days, time: st.clock });
    else if (st.daysLeft > 1) big = T('sn.about', { n: st.daysLeft });
    else big = T(st.daysLeft === 1 ? 'sn.aboutOne' : 'sn.anyDay');
    set('#sn-big', big);
    set('#sn-cap', over || (!sn.confirmed && !st.daysLeft) ? '' : T('sn.until'));
    set('#sn-start', withTime(sn.start));
    set('#sn-end-label', T(sn.confirmed ? 'sn.ends' : 'sn.endsEst'));
    set('#sn-end', sn.confirmed ? withTime(sn.end) : fmtDate(sn.end));
    setBar($('#sn-bar'), st.progress);
    $('#sn-note').hidden = sn.confirmed;
  }

  function updateCardControls() {
    for (const id of S.ORDER) {
      const cfg = cfgOf(id);
      const r = cardRefs[id];
      r.bell.setAttribute('aria-pressed', String(!!cfg.alert));
      r.lead.dataset.off = String(!cfg.alert);
      r.segBtns.forEach((b) => b.classList.toggle('on', +b.dataset.m === cfg.lead));
      if (document.activeElement !== r.custom) r.custom.value = [1, 5, 10, 15].includes(cfg.lead) ? '' : cfg.lead;
      r.custom.placeholder = '…';
      r.atStart.checked = !!cfg.atStart;
    }
  }

  // -------------------------------------------------------------------------------------
  // custom time trackers: cards in "World event tracker", created in "Custom time trackers"
  // -------------------------------------------------------------------------------------
  const TM = D4Timers;
  const TIMER_ICONS = {
    vendor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6.500a3 3 0 0 1 6 0V8"/><circle cx="12" cy="14" r="1.400" fill="currentColor"/></svg>',
    custom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10M7 21h10"/><path d="M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9"/></svg>',
  };
  $$('.ct-ico[data-icon]').forEach((el) => { el.innerHTML = TIMER_ICONS[el.dataset.icon]; });
  const timers = () => settings.timers || [];
  const saveTimers = (list) => save({ timers: list });
  let timerRefs = {};
  let timersKey = null;

  function repeatLabel(ms) {
    if (!ms) return T('ct.rep.once');
    if (ms === 7 * TM.DAY) return T('ct.rep.week');
    if (ms === TM.DAY) return T('ct.rep.day');
    return T('ct.rep.hours', { n: ms / TM.HOUR });
  }

  // (Re)build the timer cards when the list of timers or their texts change.
  function buildTimerCards() {
    const list = timers();
    const key = JSON.stringify(list.map((t) => [t.id, t.kind, t.name, t.location, t.repeatMs])) + settings.language;
    if (key === timersKey) return;
    timersKey = key;
    timerRefs = {};
    for (const t of list) {
      const vendor = t.kind === 'vendor';
      const el = document.createElement('article');
      el.className = 'ecard tcard';
      el.dataset.id = t.id;
      el.dataset.kind = t.kind;
      el.innerHTML = `
        <div class="ehead">
          <div class="eico">${TIMER_ICONS[t.kind]}</div>
          <div><div class="etitle"></div><div class="esub"></div></div>
          <span class="pill"></span>
        </div>
        <div class="ecount"><span class="big">--:--</span><span class="cap"></span></div>
        <div class="bar"><i></i></div>
        <div class="etimes">
          <div><span data-i18n="${vendor ? 'tc.restockAt' : 'card.ends'}"></span><b class="v1">--</b></div>
          <div><span data-i18n="tc.repeats"></span><b class="v2"></b></div>
        </div>
        <div class="efoot">
          <button class="bell" aria-pressed="false" data-i18n-attr="title:tc.bellTitle">${ICONS.bell}</button>
          <div class="lead"><span class="lw" data-i18n="card.warn"></span>
            <div class="seg"><button data-m="1">1</button><button data-m="5">5</button><button data-m="10">10</button><button data-m="15">15</button></div>
            <span class="lw" data-i18n="card.minBefore"></span>
          </div>
          <div class="tacts">
            <button class="btn small ghost t-restart" data-i18n="tc.restart" hidden></button>
            <button class="btn small ghost t-edit" data-i18n="tc.edit"></button>
            <button class="btn small ghost t-del" data-i18n="tc.delete"></button>
          </div>
        </div>`;
      applyI18n(el);
      $('.etitle', el).textContent = t.name;
      $('.etitle', el).title = t.name;
      $('.esub', el).textContent = t.location || T(vendor ? 'tc.vendor' : 'tc.custom');
      $('.v2', el).textContent = repeatLabel(t.repeatMs);
      const r = {
        el, pill: $('.pill', el), big: $('.big', el), cap: $('.cap', el), bar: $('.bar i', el), v1: $('.v1', el),
        bell: $('.bell', el), lead: $('.lead', el), segBtns: $$('.seg button', el), restart: $('.t-restart', el), del: $('.t-del', el),
      };
      timerRefs[t.id] = r;
      const patch = (fields) => saveTimers(timers().map((x) => (x.id === t.id ? { ...x, ...fields } : x)));
      r.bell.addEventListener('click', () => { const cur = timers().find((x) => x.id === t.id); if (cur) patch({ alert: !cur.alert }); });
      r.segBtns.forEach((b) => b.addEventListener('click', () => patch({ lead: +b.dataset.m })));
      r.restart.addEventListener('click', () => { const cur = timers().find((x) => x.id === t.id); if (cur) patch({ endsAt: Date.now() + cur.durationMs }); });
      $('.t-edit', el).addEventListener('click', () => openTimerForm(t.kind, timers().find((x) => x.id === t.id)));
      // delete asks once more on the button itself (no pop-up dialog)
      r.del.addEventListener('click', () => {
        if (!r.del.classList.contains('armed')) {
          r.del.classList.add('armed');
          r.del.textContent = T('tc.confirmDelete');
          setTimeout(() => { r.del.classList.remove('armed'); r.del.textContent = T('tc.delete'); }, 3000);
          return;
        }
        saveTimers(timers().filter((x) => x.id !== t.id));
      });
    }
    updateTimerControls();
    placeCards();
  }

  // -------------------------------------------------------------------------------------
  // places of the boxes: the rows keep their shape, the player chooses which box goes where
  // -------------------------------------------------------------------------------------
  let shownOrder = []; // ids of the boxes, as they are on the page
  const usualOrder = () => Rows.usual(timers());

  function placeCards(order = D4Order.apply(usualOrder(), settings.eventOrder)) {
    const wrap = $('#cards');
    shownOrder = order;
    const sizes = [...EVENT_ROWS];
    const left = order.length - sizes[0] - sizes[1];
    if (left > 0) sizes.push(left); // the timers' row
    let at = 0;
    const rows = sizes.map((size, i) => {
      const row = wrap.children[i] || wrap.appendChild(document.createElement('div'));
      const n = String(Math.max(1, Math.min(3, size)));
      row.className = i < EVENT_ROWS.length ? 'erow' : 'erow trow';
      row.style.setProperty('--n', n);
      row.dataset.n = n;
      row.replaceChildren(...order.slice(at, at += size).map((id) => (cardRefs[id] || timerRefs[id]).el));
      return row;
    });
    while (wrap.children.length > rows.length) wrap.lastChild.remove();
    updateMoving();
  }

  // Unlocked, a box is one thing to grab: its own buttons are out of reach.
  function updateMoving() {
    const on = $('#ev-move').checked;
    $('#cards').classList.toggle('moving', on);
    $('#ev-move-hint').hidden = !on;
    $('#ev-reset').hidden = D4Order.same(shownOrder, usualOrder());
    for (const el of $$('#cards .ecard')) {
      for (const part of el.children) part.inert = on;
      if (on) el.tabIndex = 0; else el.removeAttribute('tabindex');
    }
  }

  const reorder = D4Reorder($('#cards'), {
    item: '.ecard',
    enabled: () => $('#ev-move').checked,
    move: (el, to) => placeCards(D4Order.move(shownOrder, el.dataset.id, to)),
    done: () => save({ eventOrder: D4Order.same(shownOrder, usualOrder()) ? [] : shownOrder }),
  });
  $('#ev-move').addEventListener('change', updateMoving);
  $('#ev-reset').addEventListener('click', () => save({ eventOrder: [] }));

  function updateTimerControls() {
    for (const t of timers()) {
      const r = timerRefs[t.id];
      if (!r) continue;
      r.bell.setAttribute('aria-pressed', String(!!t.alert));
      r.lead.dataset.off = String(!t.alert);
      r.segBtns.forEach((b) => b.classList.toggle('on', +b.dataset.m === t.lead));
    }
  }

  function updateTimerCards(now) {
    for (const t of timers()) {
      const r = timerRefs[t.id];
      if (!r) continue;
      const vendor = t.kind === 'vendor';
      const { st, state, stateKey, left } = Rows.timerRow(t, now);
      r.el.classList.toggle('done', st.done);
      r.el.classList.toggle('active', st.done);
      r.el.classList.toggle('soon', state === 'soon');
      put(r.pill, T(stateKey || 'tc.running'));
      put(r.big, S.formatCountdown(left));
      put(r.cap, st.done ? '' : T(vendor ? 'tc.untilRestock' : 'tc.remaining'));
      setBar(r.bar, st.progress);
      put(r.v1, fmtTime(st.end));
      r.restart.hidden = !st.done;
    }
  }

  // ---- new / edit form ----
  const form = { kind: null, editId: null, target: null, capture: null };

  function fillRepeat(value) {
    const sel = $('#ct-repeat');
    sel.innerHTML = '';
    for (const ms of TM.REPEATS) sel.add(new Option(repeatLabel(ms), String(ms)));
    sel.value = String(value || 0);
  }

  function setDuration(ms) {
    const mins = Math.max(0, Math.round((ms || 0) / S.MIN));
    $('#ct-d').value = Math.floor(mins / 1440) || '';
    $('#ct-h').value = Math.floor((mins % 1440) / 60) || '';
    $('#ct-m').value = mins % 60 || '';
  }

  function readDuration() {
    const v = (id) => Math.max(0, Math.round(+$(id).value || 0));
    return ((v('#ct-d') * 24 + v('#ct-h')) * 60 + v('#ct-m')) * S.MIN;
  }

  function openTimerForm(kind, existing, capture) {
    form.kind = kind;
    form.editId = existing ? existing.id : null;
    form.capture = capture || null;
    const vendor = kind === 'vendor';
    $('#ct-new-vendor').classList.toggle('on', vendor);
    $('#ct-new-custom').classList.toggle('on', !vendor);
    $('#ct-form-title').textContent = T(existing ? 'ct.edit' : vendor ? 'ct.newVendor' : 'ct.newCustom');
    $('#ct-save').textContent = T(existing ? 'ct.saveEdit' : 'ct.save');
    $('#ct-dur-label').textContent = T(vendor ? 'ct.resetsIn' : 'ct.duration');
    $('#ct-name').placeholder = T(vendor ? 'ct.namePhVendor' : 'ct.namePhCustom');
    $('#ct-recapture').hidden = !vendor || !!existing;
    $('#ct-msg').textContent = '';
    if (existing) {
      $('#ct-name').value = existing.name;
      $('#ct-location').value = existing.location;
      setDuration(Math.max(S.MIN, existing.endsAt - Date.now()));
      fillRepeat(existing.repeatMs);
      $('#ct-alert').checked = !!existing.alert;
    } else if (capture) {
      $('#ct-name').value = [capture.name, capture.role].filter(Boolean).join(' · ');
      $('#ct-location').value = capture.location || '';
      setDuration(capture.resetMs || 0);
      fillRepeat(0);
      $('#ct-alert').checked = true;
    } else {
      $('#ct-name').value = '';
      $('#ct-location').value = '';
      setDuration(vendor ? 0 : 30 * S.MIN);
      fillRepeat(0);
      $('#ct-alert').checked = true;
    }
    renderCapture();
    $('#ct-form').hidden = false;
    $('#ct-form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    (capture && capture.name ? $('#ct-location') : $('#ct-name')).focus();
  }

  function renderCapture() {
    const c = form.capture;
    $('#ct-shot-box').hidden = !c || !c.image;
    if (!c) return;
    $('#ct-shot').src = c.image || '';
    const got = [c.name, c.resetMs].filter((x) => x != null && x !== '').length;
    $('#ct-read-msg').textContent = c.error || T(got === 2 ? 'ct.readAll' : got ? 'ct.readPartial' : 'ct.readNone');
    const box = $('#ct-texts');
    box.innerHTML = '';
    for (const text of c.texts || []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = text;
      chip.title = text;
      chip.addEventListener('click', () => {
        const target = form.target || $('#ct-name');
        if (target.id === 'ct-name' || target.id === 'ct-location') target.value = text;
        else { const ms = D4VendorOcr.parseDuration(text); if (ms) setDuration(ms); }
        target.focus();
      });
      box.appendChild(chip);
    }
  }

  // remember the field last selected, so a click on a text read from the screen fills it
  for (const id of ['#ct-name', '#ct-location', '#ct-d', '#ct-h', '#ct-m']) {
    $(id).addEventListener('focus', (e) => {
      form.target = e.target;
      $$('.ct-field input').forEach((i) => i.classList.toggle('active-target', i === e.target));
    });
  }

  function closeTimerForm() {
    $('#ct-form').hidden = true;
    form.kind = null; form.editId = null; form.capture = null; form.target = null;
    $$('.ct-choice').forEach((b) => b.classList.remove('on'));
  }

  $('#ct-new-custom').addEventListener('click', () => openTimerForm('custom'));
  $('#ct-new-vendor').addEventListener('click', () => openVendorCapture());
  $('#ct-recapture').addEventListener('click', () => openVendorCapture());
  $('#ct-cancel').addEventListener('click', closeTimerForm);

  $('#ct-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#ct-name').value.trim();
    let durationMs = readDuration();
    if (!name) { $('#ct-msg').textContent = T('ct.err.name'); $('#ct-name').focus(); return; }
    if (durationMs < S.MIN) { $('#ct-msg').textContent = T('ct.err.duration'); $('#ct-h').focus(); return; }
    const fields = {
      kind: form.kind,
      name,
      location: $('#ct-location').value.trim(),
      repeatMs: +$('#ct-repeat').value,
      alert: $('#ct-alert').checked,
    };
    // a vendor's countdown was read when the screenshot was taken: count from then
    const from = form.capture && form.capture.at && !form.editId ? form.capture.at : Date.now();
    // keep the seconds of a countdown read from the game (the form only shows whole minutes)
    const cap = form.capture && !form.editId && form.capture.resetMs;
    if (cap && Math.round(cap / S.MIN) * S.MIN === durationMs) durationMs = cap;
    let list;
    if (form.editId) {
      list = timers().map((x) => (x.id === form.editId ? { ...x, ...fields, durationMs, endsAt: Date.now() + durationMs } : x));
    } else {
      if (timers().length >= TM.MAX_TIMERS) { $('#ct-msg').textContent = T('ct.err.max', { n: TM.MAX_TIMERS }); return; }
      list = [...timers(), TM.create({ ...fields, durationMs, lead: 5 }, from)];
    }
    await saveTimers(list);
    toast(T(form.editId ? 'ct.saved' : 'ct.added'), name, getComputedStyle(document.documentElement).getPropertyValue(form.kind === 'vendor' ? '--c-timer' : '--c-custom').trim());
    closeTimerForm();
  });

  // ---- vendor capture: ask the user to open the shop, then screenshot and read it ----
  async function openVendorCapture() {
    $('#vt-modal').hidden = false;
    const key = await api.vendorWait();
    $('#vt-hotkey').hidden = !key;
    if (key) $('#vt-hotkey').textContent = T('vt.hotkey', { key });
  }

  function showVendorResult(res) {
    $('#vt-wait').hidden = true;
    $('#vt-modal').hidden = true;
    if (res.error && !res.image) { toast(T('toast.captureFailed'), res.error, '#ff7b7b'); return; }
    openTimerForm('vendor', null, res);
  }

  function showReading() {
    $('#vt-modal').hidden = true;
    $('#vt-wait-title').textContent = T('vt.reading');
    $('#vt-wait-hint').textContent = '';
    $('#vt-wait').hidden = false;
  }

  $('#vt-cancel').addEventListener('click', () => { api.vendorCancel(); $('#vt-modal').hidden = true; });
  $('#vt-capture').addEventListener('click', async () => {
    $('#vt-modal').hidden = true;
    $('#vt-wait').hidden = false;
    $('#vt-wait-hint').textContent = T('vt.waitHint');
    let s = 5;
    const title = () => { $('#vt-wait-title').textContent = `${T('calib.capturing')} ${s}…`; };
    title();
    const iv = setInterval(() => {
      s -= 1;
      if (s > 0) title();
      else { clearInterval(iv); showReading(); }
    }, 1000);
    const res = await api.vendorCapture();
    clearInterval(iv);
    showVendorResult(res);
  });
  api.onVendorCapturing(showReading);
  api.onVendorResult(showVendorResult);

  // -------------------------------------------------------------------------------------
  // timeline
  // -------------------------------------------------------------------------------------
  $$('#tl-filters .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const f = chip.dataset.f;
      filters[f] = !filters[f];
      chip.classList.toggle('on', filters[f]);
      updateTimeline(Date.now());
    });
  });

  let timelineHtml = null; // what is shown now
  function updateTimeline(now) {
    const rows = [];
    for (const id of S.ORDER) {
      const group = id === 'helltide2' ? 'helltide' : id;
      if (!filters[group]) continue;
      const ev = S.EVENTS[id];
      for (const t of S.startsWithin(ev, now, 8 * S.HOUR, cfgOf(id).offsetMin)) rows.push({ id, t });
    }
    if (filters.timers) {
      for (const tm of timers()) {
        const end = TM.currentEnd(tm, now);
        if (end > now && end - now <= 8 * S.HOUR) rows.push({ id: tm.kind === 'vendor' ? 'timer' : 'custom', t: end, name: tm.name });
      }
    }
    rows.sort((a, b) => a.t - b.t);
    const list = rows.slice(0, 14);
    const html = list.length
      ? list.map(({ id, t, name }) => `
        <li><span class="dot" style="background:${COLORS[id]}"></span>
          <span class="nm">${escapeHtml(name || evName(id))}</span><span class="tm">${fmtTime(t)}</span><span class="in">${rel(t - now)}</span></li>`).join('')
      : `<li class="tl-empty">${escapeHtml(T('tl.empty'))}</li>`;
    if (html !== timelineHtml) { timelineHtml = html; $('#timeline').innerHTML = html; }
  }

  // -------------------------------------------------------------------------------------
  // clocks
  // -------------------------------------------------------------------------------------
  function updateClocks(now) {
    const clock = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: !!settings.hour12 };
    put($('#clock-local'), fmt(clock).format(now));
    put($('#clock-utc'), fmt({ ...clock, timeZone: 'UTC' }).format(now));
  }

  // -------------------------------------------------------------------------------------
  // alerts: toast + chime (native notification is raised by the main process)
  // -------------------------------------------------------------------------------------
  let audioCtx = null;
  function chime() {
    if (!settings.sound || settings.volume <= 0) return;
    try {
      audioCtx = audioCtx || new AudioContext();
      const t0 = audioCtx.currentTime;
      [[660, 0], [880, 0.16], [1175, 0.32]].forEach(([f, dt]) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + dt);
        g.gain.exponentialRampToValueAtTime(0.35 * settings.volume, t0 + dt + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.5);
        o.connect(g).connect(audioCtx.destination);
        o.start(t0 + dt); o.stop(t0 + dt + 0.55);
      });
    } catch { /* audio not available */ }
  }

  function toast(title, body, color) {
    const el = document.createElement('div');
    el.className = 'toast';
    if (color) el.style.setProperty('--c', color);
    el.innerHTML = `<b></b><span></span>`;
    $('b', el).textContent = title;
    $('span', el).textContent = body || '';
    $('#toasts').appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, 7000);
  }

  api.onAlert((a) => {
    if (a.kind !== 'update') chime();
    const tm = String(a.id).startsWith('timer:') && timers().find((x) => `timer:${x.id}` === a.id);
    toast(a.title, a.body, a.kind === 'update' ? '#43d19e' : tm ? COLORS[tm.kind === 'vendor' ? 'timer' : 'custom'] : COLORS[a.id]);
  });

  // -------------------------------------------------------------------------------------
  // Pit chronometer
  // -------------------------------------------------------------------------------------
  const chrono = { state: 'idle', startedAt: 0, acc: 0 };
  const elapsed = () => chrono.acc + (chrono.state === 'running' ? performance.now() - chrono.startedAt : 0);

  function chronoStart() {
    if (chrono.state === 'running') return;
    if (chrono.state === 'stopped') { chrono.acc = 0; }
    chrono.startedAt = performance.now();
    chrono.state = 'running';
    renderChrono();
  }
  function chronoPause() {
    if (chrono.state !== 'running') return;
    chrono.acc += performance.now() - chrono.startedAt;
    chrono.state = 'paused';
    renderChrono();
  }
  function chronoStop() {
    if (chrono.state !== 'running' && chrono.state !== 'paused') return;
    if (chrono.state === 'running') chrono.acc += performance.now() - chrono.startedAt;
    chrono.state = 'stopped';
    const run = { ms: Math.round(chrono.acc), at: Date.now(), tier: $('#tier').value.trim() };
    const runs = [run, ...(settings.pit.runs || [])].slice(0, 20);
    save({ pit: { runs } });
    renderChrono();
  }
  function chronoReset() {
    chrono.state = 'idle'; chrono.acc = 0; chrono.startedAt = 0;
    renderChrono();
  }
  // the running stopwatch, ten times a second, only while it can be seen
  let watch = null;
  function runWatch() {
    clearInterval(watch);
    watch = chrono.state === 'running' && openedTab === 'pit' && seen ? setInterval(() => { $('#chrono-time').textContent = S.formatStopwatch(elapsed()); }, 100) : null;
  }
  function renderChrono() {
    const box = $('.chrono');
    box.dataset.state = chrono.state;
    $('#chrono-time').textContent = S.formatStopwatch(elapsed());
    $('#chrono-state').textContent = T({ idle: 'pit.ready', running: 'pit.running', paused: 'pit.paused', stopped: 'pit.stopped' }[chrono.state]);
    $('#btn-start').disabled = chrono.state === 'running';
    $('#btn-start-label').textContent = T(chrono.state === 'paused' ? 'pit.resume' : 'pit.start');
    $('#btn-pause').disabled = chrono.state !== 'running';
    $('#btn-stop').disabled = !(chrono.state === 'running' || chrono.state === 'paused');
    $('#btn-reset').disabled = chrono.state === 'idle';
    runWatch();
  }
  $('#btn-start').addEventListener('click', chronoStart);
  $('#btn-pause').addEventListener('click', chronoPause);
  $('#btn-stop').addEventListener('click', chronoStop);
  $('#btn-reset').addEventListener('click', chronoReset);

  api.onChronoCommand(({ cmd }) => {
    if (cmd === 'startPause') (chrono.state === 'running' ? chronoPause : chronoStart)();
    else if (cmd === 'stop') chronoStop();
    else if (cmd === 'reset') chronoReset();
    else if (cmd === 'autoStart') {
      if (chrono.state === 'running') return;
      chronoReset(); chronoStart();
      toast(T('toast.pitDetected'), T('toast.pitDetectedBody'), '#43d19e');
    }
  });

  function renderRuns() {
    const runs = settings.pit.runs || [];
    const best = runs.length ? Math.min(...runs.map((r) => r.ms)) : null;
    $('#runs').innerHTML = runs.length
      ? runs.map((r) => `
        <li><span class="rt">${S.formatStopwatch(r.ms)}</span>${r.ms === best && runs.length > 1 ? `<span class="best">${T('runs.best')}</span>` : ''}
          <span class="rm">${r.tier ? `${escapeHtml(T('runs.tier', { tier: r.tier }))} · ` : ''}${new Date(r.at).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })} ${fmtTime(r.at)}</span></li>`).join('')
      : `<li class="empty">${escapeHtml(T('runs.empty'))}</li>`;
  }
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('#btn-clear-runs').addEventListener('click', () => save({ pit: { runs: [] } }));

  // ---- auto-start UI ----
  $('#auto-toggle').addEventListener('change', (e) => save({ pit: { autoDetect: e.target.checked } }));
  $('#thr').addEventListener('input', (e) => {
    $('#thr-val').textContent = `${e.target.value}%`;
    $('#match-thr').style.left = `${e.target.value}%`;
  });
  $('#thr').addEventListener('change', (e) => save({ pit: { threshold: +e.target.value / 100 } }));
  $('#btn-calib-clear').addEventListener('click', async () => {
    const res = await api.calibrateClear();
    settings = res.settings; syncControls();
  });

  api.onPitScore((m) => {
    const status = $('#auto-status');
    if (m.error) { status.textContent = T('auto.captureProblem', { err: m.error }); return; }
    const pct = Math.max(0, Math.round(m.score * 100));
    $('#match-pct').textContent = `${pct}%`;
    $('#match-bar').style.width = `${Math.min(100, pct)}%`;
    $('#match-bar').classList.toggle('hit', m.match);
    status.textContent = m.match
      ? T(m.armed ? 'auto.hudSeen' : 'auto.hudOn')
      : T('auto.watching');
  });

  // ---- calibration dialog ----
  const calib = { rect: null };
  $('#btn-calibrate').addEventListener('click', async () => {
    $('#calib-wait').hidden = false;
    let s = 5;
    $('#wait-s').textContent = s;
    const iv = setInterval(() => { s = Math.max(1, s - 1); $('#wait-s').textContent = s; }, 1000);
    const res = await api.calibrateStart();
    clearInterval(iv);
    $('#calib-wait').hidden = true;
    if (res.error) { toast(T('toast.captureFailed'), res.error, '#ff7b7b'); return; }
    $('#shot').src = res.image;
    $('#sel').hidden = true;
    $('#calib-save').disabled = true;
    $('#calib-msg').textContent = '';
    calib.rect = null;
    $('#calib-modal').hidden = false;
  });
  $('#calib-cancel').addEventListener('click', () => { $('#calib-modal').hidden = true; });

  (function setupSelection() {
    const wrap = $('.shot-wrap');
    const img = $('#shot');
    const sel = $('#sel');
    let start = null;
    const norm = (e) => {
      const b = img.getBoundingClientRect();
      return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) };
    };
    const draw = (a, b) => {
      const r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
      sel.hidden = false;
      sel.style.left = `${r.x * 100}%`; sel.style.top = `${r.y * 100}%`;
      sel.style.width = `${r.w * 100}%`; sel.style.height = `${r.h * 100}%`;
      return r;
    };
    wrap.addEventListener('mousedown', (e) => { start = norm(e); calib.rect = null; $('#calib-save').disabled = true; draw(start, start); e.preventDefault(); });
    window.addEventListener('mousemove', (e) => { if (start) draw(start, norm(e)); });
    window.addEventListener('mouseup', (e) => {
      if (!start) return;
      const r = draw(start, norm(e));
      start = null;
      const ok = r.w >= 0.01 && r.h >= 0.01;
      calib.rect = ok ? r : null;
      $('#calib-save').disabled = !ok;
      $('#calib-msg').textContent = ok ? '' : T('calib.larger');
    });
  })();

  $('#calib-save').addEventListener('click', async () => {
    if (!calib.rect) return;
    const res = await api.calibrateSave(calib.rect);
    if (res.error) { $('#calib-msg').textContent = res.error; return; }
    settings = res.settings;
    $('#calib-modal').hidden = true;
    syncControls();
    if (res.warning) toast(T('toast.checkSelection'), res.warning, '#ffb547');
    else toast(T('toast.calibrated'), T('toast.calibratedBody'), '#43d19e');
  });

  // -------------------------------------------------------------------------------------
  // settings tab
  // -------------------------------------------------------------------------------------
  function buildOffsets() {
    const wrap = $('#offsets');
    wrap.innerHTML = '';
    for (const id of S.ORDER) {
      const label = document.createElement('label');
      label.innerHTML = `<span data-i18n="ev.${id}.name"></span><span><input type="number" step="1" min="-120" max="120" data-id="${id}" /> <small class="muted" data-i18n="set.min"></small></span>`;
      applyI18n(label);
      wrap.appendChild(label);
      $('input', label).addEventListener('change', (e) => save({ events: { [id]: { offsetMin: +e.target.value || 0 } } }));
    }
  }

  const bind = (id, setter) => $(id).addEventListener('change', (e) => setter(e.target));
  $('#s-lang').addEventListener('change', (e) => save({ language: e.target.value }));
  $('#s-theme').addEventListener('change', (e) => save({ theme: e.target.value }));
  bind('#s-top', (t) => save({ alwaysOnTop: t.checked }));
  bind('#s-tray', (t) => save({ closeToTray: t.checked }));
  bind('#s-12h', (t) => save({ hour12: t.checked }));
  bind('#s-sound', (t) => save({ sound: t.checked }));
  bind('#s-hk-on', (t) => save({ pit: { hotkeysEnabled: t.checked } }));
  $('#s-volume').addEventListener('change', (e) => save({ volume: +e.target.value / 100 }));
  $('#btn-test').addEventListener('click', () => api.testNotification());
  bind('#s-upd-auto', (t) => save({ updates: { checkOnStart: t.checked } }));

  // -------------------------------------------------------------------------------------
  // updates
  // -------------------------------------------------------------------------------------
  const upd = { info: null, busy: false, kind: 'installer', msg: null }; // msg = [key, vars, cls]

  function renderUpdate() {
    const i = upd.info;
    const avail = !!(i && i.status === 'available');
    $('#btn-upd-check').disabled = upd.busy;
    $('#btn-upd-install').hidden = !avail;
    $('#btn-upd-install').disabled = upd.busy;
    $('#btn-upd-install').textContent = T(upd.kind === 'installer' ? 'upd.install' : 'upd.download');
    $('#btn-upd-notes').hidden = !avail;
    const el = $('#upd-msg');
    el.className = `hint upd-msg${upd.msg && upd.msg[2] ? ` ${upd.msg[2]}` : ''}`;
    el.textContent = upd.msg ? (upd.msg[0] === '!' ? upd.msg[1] : T(upd.msg[0], upd.msg[1])) : '';
  }

  function showUpdateResult(info) {
    upd.info = info;
    if (info.kind) upd.kind = info.kind;
    if (info.status === 'available') upd.msg = ['upd.available', { v: info.latest }, 'ok'];
    else if (info.status === 'latest') upd.msg = ['upd.latest', { v: info.current }, 'ok'];
    else upd.msg = ['!', info.error, 'err'];
    renderUpdate();
  }

  $('#btn-upd-check').addEventListener('click', async () => {
    upd.busy = true; upd.msg = ['upd.checking']; renderUpdate();
    try { showUpdateResult(await api.checkUpdate()); } finally { upd.busy = false; renderUpdate(); }
  });
  $('#btn-upd-install').addEventListener('click', async () => {
    upd.busy = true;
    upd.msg = [upd.kind === 'installer' ? 'upd.downloading' : 'upd.opening', { pct: '…' }];
    renderUpdate();
    try {
      const res = await api.installUpdate();
      if (res.installing) upd.msg = ['upd.installing', null, 'ok'];
      else if (res.opened) upd.msg = ['upd.opened', null, 'ok'];
      else upd.msg = ['!', res.error, 'err'];
    } finally { upd.busy = false; renderUpdate(); }
  });
  $('#btn-upd-notes').addEventListener('click', () => api.openReleasePage());
  api.onUpdateProgress(({ pct }) => {
    if (!upd.busy) return;
    upd.msg = ['upd.downloading', { pct: pct >= 0 ? `${pct} %` : '…' }];
    renderUpdate();
  });
  api.onUpdateStatus(showUpdateResult);

  // hotkey capture
  const HK_INPUTS = { startPause: '#hk-startPause', stop: '#hk-stopKey', reset: '#hk-resetKey' };
  const KEYMAP = {
    ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Space: 'Space', Insert: 'Insert',
    Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Backquote: '`', Minus: '-',
    Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  };
  function accelFromEvent(e) {
    const c = e.code;
    let k = null;
    if (/^F\d{1,2}$/.test(c)) k = c;
    else if (/^Key[A-Z]$/.test(c)) k = c.slice(3);
    else if (/^Digit\d$/.test(c)) k = c.slice(5);
    else if (/^Numpad\d$/.test(c)) k = `num${c.slice(6)}`;
    else k = KEYMAP[c] || null;
    if (!k) return null;
    const mods = [];
    if (e.ctrlKey) mods.push('Ctrl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Super');
    return [...mods, k].join('+');
  }
  for (const [cmd, sel] of Object.entries(HK_INPUTS)) {
    $(sel).addEventListener('keydown', (e) => {
      e.preventDefault();
      if (e.key === 'Escape') { e.target.blur(); return; }
      if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.shiftKey) { save({ pit: { hotkeys: { [cmd]: '' } } }); return; }
      const acc = accelFromEvent(e);
      if (acc) save({ pit: { hotkeys: { [cmd]: acc } } });
    });
  }
  const HK_NAMES = { startPause: 'set.hkStartPause', stop: 'set.hkStop', reset: 'set.hkReset' };
  let lastHotkeyErrors = {};
  function showHotkeyErrors(errors) {
    lastHotkeyErrors = errors;
    const msgs = Object.entries(errors).map(([cmd, why]) => `${T(HK_NAMES[cmd])}: ${T(`hkerr.${why}`)}`);
    $('#hk-error').textContent = msgs.length ? T('set.hkCouldNot', { list: msgs.join(' · ') }) : '';
  }

  function syncControls() {
    if (!settings) return;
    if (settings.language !== appliedLang) applyLanguage();
    $('#s-lang').value = settings.language;
    $('#s-theme').value = settings.theme;
    document.documentElement.dataset.theme = settings.theme;
    updateCardControls();
    buildTimerCards();
    if (!reorder.dragging() && !D4Order.same(shownOrder, D4Order.apply(usualOrder(), settings.eventOrder))) placeCards();
    updateTimerControls();
    $('#s-top').checked = settings.alwaysOnTop;
    $('#s-tray').checked = settings.closeToTray;
    $('#s-12h').checked = settings.hour12;
    $('#s-sound').checked = settings.sound;
    $('#s-upd-auto').checked = settings.updates.checkOnStart;
    $('#s-volume').value = Math.round(settings.volume * 100);
    $('#s-hk-on').checked = settings.pit.hotkeysEnabled;
    const hk = settings.pit.hotkeys;
    $('#hk-startPause').value = hk.startPause || '—';
    $('#hk-stopKey').value = hk.stop || '—';
    $('#hk-resetKey').value = hk.reset || '—';
    const show = (v) => (settings.pit.hotkeysEnabled && v ? v : '');
    $('#hk-start').textContent = show(hk.startPause);
    $('#hk-pause').textContent = show(hk.startPause);
    $('#hk-stop').textContent = show(hk.stop);
    $('#hk-reset').textContent = show(hk.reset);
    $$('.chrono-buttons kbd').forEach((k) => { k.hidden = !k.textContent; });
    $$('#offsets input').forEach((i) => { if (document.activeElement !== i) i.value = settings.events[i.dataset.id].offsetMin; });

    const calibrated = !!(settings.pit.signature && settings.pit.region);
    const toggle = $('#auto-toggle');
    toggle.checked = calibrated && settings.pit.autoDetect;
    toggle.disabled = !calibrated;
    const prev = $('#calib-preview');
    if (!settings.pit.preview) prev.replaceChildren(mk('span', null, T('auto.notCalibrated')));
    else if (!prev.firstElementChild || prev.firstElementChild.src !== settings.pit.preview) { const img = new Image(); img.src = settings.pit.preview; prev.replaceChildren(img); }
    $('#btn-calib-clear').disabled = !calibrated;
    const t = Math.round(settings.pit.threshold * 100);
    $('#thr').value = t; $('#thr-val').textContent = `${t}%`; $('#match-thr').style.left = `${t}%`;
    $('#auto-status').textContent = !calibrated
      ? T('auto.calibrateFirst')
      : T(settings.pit.autoDetect ? 'auto.watching' : 'auto.off');
    if (!settings.pit.autoDetect) { $('#match-pct').textContent = '–'; $('#match-bar').style.width = '0'; }
    renderRuns();
  }

  // -------------------------------------------------------------------------------------
  // unique locator: class picker, then every unique that class can wear and where it drops
  // -------------------------------------------------------------------------------------
  const U = D4Uniques;
  const UQ_KEY = 'd4.uniqueClass';
  const BELIAL_POOL = new Set(Object.keys(U.BOSSES).filter((b) => ['lair', 'greater'].includes(U.BOSSES[b].kind)));
  let uqClass = U.CLASSES.includes(localStorage.getItem(UQ_KEY)) ? localStorage.getItem(UQ_KEY) : null;
  const uqName = (it) => (settings.language === 'fr' ? it.fr : it.en);
  const bossName = (b) => T(`uq.boss.${b}`);
  const bossReq = (b) => T(`uq.req.${U.BOSSES[b].kind}`);
  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").toLowerCase();

  function bossChip(b, label, title) {
    const c = mk('span', `uq-boss k-${U.BOSSES[b].kind}`, label || bossName(b));
    c.title = title || bossReq(b);
    return c;
  }

  function itemRow(it) {
    const row = mk('li', `uq-item${it.mythic ? ' mythic' : ''}`);
    const head = mk('div', 'uq-nm');
    head.appendChild(mk('b', null, uqName(it)));
    head.appendChild(mk('small', 'muted', T(`uq.slot.${it.slot}`)));
    if (it.mythic) head.appendChild(mk('span', 'uq-tag', T('uq.mythic')));
    row.appendChild(head);
    const src = mk('div', 'uq-src');
    for (const b of it.bosses) src.appendChild(bossChip(b));
    const pool = it.bosses.filter((b) => BELIAL_POOL.has(b));
    if (pool.length) src.appendChild(bossChip('belial', null, T('uq.belialPick', { boss: pool.map(bossName).join(' / ') })));
    if (it.mythic) src.appendChild(mk('span', 'uq-any', T('uq.anyLair')));
    if (!it.bosses.length && !it.mythic) src.appendChild(mk('span', 'uq-none muted', T('uq.noBoss')));
    row.appendChild(src);
    row.tabIndex = 0;
    row.addEventListener('mouseenter', (e) => showStats(it, e.clientX, e.clientY));
    row.addEventListener('mousemove', (e) => placePop(e.clientX, e.clientY));
    row.addEventListener('mouseleave', hideStats);
    row.addEventListener('focus', () => { const r = row.getBoundingClientRect(); showStats(it, r.left + 40, r.bottom); });
    row.addEventListener('blur', hideStats);
    return row;
  }

  // stats pop-up: item stats from Wowhead (via the main process, cached on disk), shown as plain text
  const statsMemo = new Map();
  let popFor = null;
  const pop = $('#uq-pop');

  function placePop(x, y) {
    if (pop.hidden) return;
    const pad = 14;
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    let left = x + 18;
    let top = y + 18;
    if (left + w > window.innerWidth - pad) left = Math.max(pad, x - w - 18);
    if (top + h > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - h - pad);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  // "[25 - 30]%" and other numbers stand out, like in game
  function statText(cls, str) {
    const p = mk('p', cls);
    for (const part of String(str).split(/(\[[^\]]+\]%?(?:\[x\])?|[+-]?\d[\d.,]*%?(?:\[x\])?)/)) {
      if (!part) continue;
      p.appendChild(/\d/.test(part) ? mk('b', null, part) : document.createTextNode(part));
    }
    return p;
  }

  function fillPop(it, res) {
    const head = mk('div', 'uq-pop-head');
    head.appendChild(mk('div', 'uq-pop-name', uqName(it)));
    head.appendChild(mk('div', 'uq-pop-type', `${T(it.mythic ? 'uq.mythic' : 'uq.tt.unique')} · ${T(`uq.slot.${it.slot}`)}`));
    const parts = [head];
    if (!res) parts.push(mk('p', 'uq-pop-msg', T('uq.tt.loading')));
    else if (res.status !== 'ok') parts.push(mk('p', 'uq-pop-msg', T('uq.tt.offline')));
    else {
      const st = res.stats;
      if (st.base.length) { const b = mk('div', 'uq-pop-base'); st.base.forEach((l) => b.appendChild(statText(null, l))); parts.push(b); }
      if (st.affixes.length) { const a = mk('div', 'uq-pop-aff'); st.affixes.forEach((l) => a.appendChild(statText(null, `◆ ${l}`))); parts.push(a); }
      parts.push(mk('div', 'uq-pop-label', T('uq.tt.power')));
      parts.push(statText('uq-pop-power', st.power));
      if (st.flavor) parts.push(mk('p', 'uq-pop-flavor', st.flavor));
      parts.push(mk('p', 'uq-pop-src', T('uq.tt.source')));
    }
    pop.classList.toggle('mythic', !!it.mythic);
    pop.replaceChildren(...parts);
  }

  async function showStats(it, x, y) {
    const lang = settings.language;
    const key = `${lang}:${it.id}`;
    popFor = key;
    pop.hidden = false;
    fillPop(it, statsMemo.get(key));
    placePop(x, y);
    if (statsMemo.has(key)) return;
    const res = await api.uniqueStats(it.id, lang).catch(() => ({ status: 'offline' }));
    if (res.status === 'ok') statsMemo.set(key, res);
    if (popFor !== key) return; // the pointer moved on to another item meanwhile
    fillPop(it, res);
    placePop(x, y);
  }

  function hideStats() {
    popFor = null;
    pop.hidden = true;
  }

  function renderUniques() {
    if (!settings) return;
    const picker = $('#uq-classes');
    if (!picker.children.length) {
      for (const c of U.CLASSES) {
        const btn = mk('button', 'chip');
        btn.dataset.cls = c;
        btn.setAttribute('role', 'radio');
        btn.addEventListener('click', () => { uqClass = c; localStorage.setItem(UQ_KEY, c); renderUniques(); });
        picker.appendChild(btn);
      }
    }
    for (const btn of picker.children) {
      btn.textContent = T(`uq.cls.${btn.dataset.cls}`);
      btn.classList.toggle('on', btn.dataset.cls === uqClass);
      btn.setAttribute('aria-checked', String(btn.dataset.cls === uqClass));
    }

    const guide = $('#uq-bosses');
    guide.replaceChildren(...Object.keys(U.BOSSES).map((b) => {
      const li = mk('li');
      li.appendChild(bossChip(b));
      li.appendChild(mk('span', 'muted', bossReq(b)));
      return li;
    }));

    hideStats();
    const list = $('#uq-list');
    $('#uq-pick').hidden = !!uqClass;
    if (!uqClass) { list.replaceChildren(); $('#uq-count').textContent = ''; return; }
    const q = fold($('#uq-search').value.trim());
    const bossOnly = $('#uq-bossonly').checked;
    const keep = (it) => (!q || fold(it.en).includes(q) || fold(it.fr).includes(q)) && (!bossOnly || it.bosses.length || it.mythic);
    const byName = (a, b) => uqName(a).localeCompare(uqName(b), loc());
    const groups = [
      [T('uq.secClass', { cls: T(`uq.cls.${uqClass}`) }), U.ITEMS.filter((it) => it.cls === uqClass)],
      [T('uq.secAll'), U.ITEMS.filter((it) => it.cls === 'all' && !it.mythic)],
      [T('uq.secMythic'), U.ITEMS.filter((it) => it.mythic)],
    ].map(([title, items]) => [title, items.filter(keep).sort(byName)]);
    const total = groups.reduce((n, [, items]) => n + items.length, 0);
    $('#uq-count').textContent = T('uq.count', { n: total });
    const out = [];
    for (const [title, items] of groups) {
      if (!items.length) continue;
      const sec = mk('section', 'uq-sec');
      const h = mk('h3', null, title);
      h.appendChild(mk('span', 'uq-n', String(items.length)));
      sec.appendChild(h);
      const ol = mk('ol', 'uq-items');
      for (const it of items) ol.appendChild(itemRow(it));
      sec.appendChild(ol);
      out.push(sec);
    }
    if (!total) out.push(mk('p', 'hint', T('uq.empty')));
    list.replaceChildren(...out);
  }
  $('#uq-search').addEventListener('input', renderUniques);
  $('#uq-bossonly').addEventListener('change', renderUniques);

  // -------------------------------------------------------------------------------------
  // patch notes for Naner: plain-language summary, class filter, crafting changes, easter egg
  // -------------------------------------------------------------------------------------
  const PN = D4PatchNotes;
  const PN_KEY = 'd4.patchClass';
  let pnClass = U.CLASSES.includes(localStorage.getItem(PN_KEY)) ? localStorage.getItem(PN_KEY) : 'all';
  const pnText = (o) => (settings.language === 'fr' ? o.fr : o.en);
  const pnDate = (iso) => new Intl.DateTimeFormat(loc(), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

  function pnRow(c, showClass) {
    const li = mk('li', `pn-item k-${c.kind}`);
    const tags = mk('div', 'pn-tags');
    tags.appendChild(mk('span', `pn-kind k-${c.kind}`, T(`pn.kind.${c.kind}`)));
    if (showClass) tags.appendChild(mk('span', 'pn-cls', T(`uq.cls.${c.cls}`)));
    tags.appendChild(mk('span', 'pn-patch muted', c.patch));
    li.appendChild(tags);
    li.appendChild(mk('span', 'pn-txt', pnText(c)));
    return li;
  }

  function renderPatchNotes() {
    if (!settings) return;
    const P = PN.PATCH;
    $('#pn-ver').textContent = T('pn.ver', { version: P.version, date: pnDate(P.date), base: P.base, baseDate: pnDate(P.baseDate) });
    $('#pn-link').href = P.url[settings.language] || P.url.en;
    $('#pn-auto').hidden = !PN.AUTO; // notes read from Settings are Blizzard's own lines, not the hand-written digest
    $('#pn-title').textContent = T(PN.AUTO ? 'pn.titleAuto' : 'pn.title');
    $('#pn-summary').replaceChildren(...PN.SUMMARY.map((s) => mk('li', null, pnText(s))));

    const picker = $('#pn-classes');
    if (!picker.children.length) {
      for (const c of ['all', ...U.CLASSES]) {
        const btn = mk('button', 'chip');
        btn.dataset.cls = c;
        btn.setAttribute('role', 'radio');
        btn.addEventListener('click', () => { pnClass = c; localStorage.setItem(PN_KEY, c); renderPatchNotes(); });
        picker.appendChild(btn);
      }
    }
    for (const btn of picker.children) {
      const c = btn.dataset.cls;
      btn.textContent = c === 'all' ? T('pn.allClasses') : T(`uq.cls.${c}`);
      btn.classList.toggle('on', c === pnClass);
      btn.setAttribute('aria-checked', String(c === pnClass));
    }
    const all = pnClass === 'all';
    const changes = PN.CLASS_CHANGES.filter((c) => all || c.cls === pnClass);
    const list = $('#pn-class-list');
    list.replaceChildren(...changes.map((c) => pnRow(c, all)));
    if (!changes.length) list.appendChild(mk('li', 'hint', T('pn.classEmpty')));

    $('#pn-craft').replaceChildren(...PN.CRAFT_AREAS.map((area) => {
      const sec = mk('section', 'pn-area');
      sec.appendChild(mk('h4', null, T(`pn.area.${area}`)));
      const ul = mk('ul', 'pn-list plain');
      for (const c of PN.CRAFTING.filter((x) => x.area === area)) ul.appendChild(mk('li', 'pn-item', pnText(c)));
      sec.appendChild(ul);
      return sec;
    }));
  }

  // Easter egg: the button opens a box, and the right code typed in it plays egg.js
  const eggBox = $('#egg-box');
  const eggSay = (text) => { $('#egg-msg').textContent = text; };
  $('#egg-btn').addEventListener('click', () => {
    const open = eggBox.hidden;
    eggBox.hidden = !open;
    $('#egg-hint').hidden = !open;
    $('#egg-btn').setAttribute('aria-expanded', String(open));
    eggBox.value = '';
    eggSay('');
    if (open) eggBox.focus();
  });
  function eggCheck(entered) {
    const got = D4EggCode.check(eggBox.value);
    if (got === 'right') {
      if (!D4Egg.play(Math.max(0.3, settings ? settings.volume : 0.8), () => { eggBox.disabled = false; })) return;
      eggSay('');
      eggBox.value = '';
      eggBox.disabled = true;
      if (settings.easterEggCount === 'no') save({ easterEggCount: 'pending' }); // counted once per PC, see unlockcount.js
    } else if (got === 'wrong' || (entered && eggBox.value.trim())) {
      eggSay(T('pn.eggWrong'));
      if (entered) eggBox.value = '';
    } else eggSay('');
  }
  eggBox.addEventListener('keydown', (e) => {
    const arrow = D4EggCode.ARROWS[e.key];
    if (e.key === 'Enter') eggCheck(true);
    if (!arrow) return;
    e.preventDefault();
    if (e.repeat) return;
    eggBox.value = (eggBox.value + arrow).slice(-20); // never full, so the code still fits after many tries
    eggCheck();
  });
  eggBox.addEventListener('input', () => eggCheck());

  // -------------------------------------------------------------------------------------
  // season tiers S: S-tier builds of the main build sites, YouTube links, in-app import and
  // favourites (kept with a copy of the build, so a favourite stays shown after a data refresh)
  // -------------------------------------------------------------------------------------
  const TL = D4Tiers;
  const ST_SRC_KEY = 'd4.tierSource';
  const ST_CLS_KEY = 'd4.tierClass';
  const ST_FAV_KEY = 'd4.tierFavs';
  const ST_OPEN_KEY = 'd4.tierImported';
  const ST_SOURCES = Object.keys(TL.SOURCES).filter((k) => TL.SOURCES[k].readable);
  const readJson = (key, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
  };
  let stSource = ST_SOURCES.includes(localStorage.getItem(ST_SRC_KEY)) ? localStorage.getItem(ST_SRC_KEY) : 'all';
  let stClass = U.CLASSES.includes(localStorage.getItem(ST_CLS_KEY)) ? localStorage.getItem(ST_CLS_KEY) : 'all';
  const stFavs = readJson(ST_FAV_KEY, {}); // id -> copy of the build
  const openIds = readJson(ST_OPEN_KEY, []);
  const stOpen = new Set(Array.isArray(openIds) ? openIds : []); // builds imported (shown in full) in the app
  const saveFavs = () => localStorage.setItem(ST_FAV_KEY, JSON.stringify(stFavs));
  const saveOpen = () => localStorage.setItem(ST_OPEN_KEY, JSON.stringify([...stOpen]));
  // rebuilt by indexBuilds() when the player refreshes the website data
  const stById = new Map();
  const uniqueFr = new Map();
  const isUniqueItem = (en) => uniqueFr.has(en) || !/\bAspect\b/.test(en);
  const fr = () => settings.language === 'fr';
  const gearName = (en) => (fr() ? uniqueFr.get(en) || TL.GEAR_FR[en] || en : en);
  const skillName = (en) => (fr() ? TL.SKILL_FR[en] || en : en);
  const statName = (en) => (fr() ? (TL.STAT_FR && TL.STAT_FR[en]) || en : en);
  const charmName = (en) => (fr() ? (TL.CHARM_FR && TL.CHARM_FR[en]) || uniqueFr.get(en) || en : en);
  const isSetCharm = (en) => /^(Fer|Berú|Linta|Mlor|Phoba) of /.test(en);

  /** Stat chips of one gear piece or charm, flagged by importance (key, priority 1, priority 2, rest). */
  function statList(stats, tempers) {
    const ul = mk('ul', 'st-stats');
    for (const s of stats || []) {
      const [name, rank, key] = Array.isArray(s) ? s : [s, 0, 0];
      const li = mk('li', key ? 'imp-key' : rank === 1 ? 'imp-1' : rank === 2 ? 'imp-2' : 'imp-n');
      if (key) { li.appendChild(mk('span', 'st-flag', '★')); li.title = T('st.key'); }
      if (rank) { li.appendChild(mk('span', 'st-rank', String(rank))); if (!key) li.title = T('st.rank', { n: rank }); }
      li.appendChild(document.createTextNode(statName(name)));
      ul.appendChild(li);
    }
    for (const t of tempers || []) {
      const li = mk('li', 'imp-temper');
      li.title = T('st.temper');
      li.appendChild(mk('span', 'st-flag', '⚒'));
      li.appendChild(document.createTextNode(statName(t)));
      ul.appendChild(li);
    }
    return ul;
  }

  function talismanBox(t) {
    const box = mk('div', 'st-talisman');
    box.appendChild(mk('h4', null, T('st.talisman')));
    if (!t) { box.appendChild(mk('p', 'hint', T('st.noTalisman'))); return box; }
    const ul = mk('ul', 'st-gear');
    const row = (label, name, cls, stats, title) => {
      const li = mk('li');
      li.appendChild(mk('small', 'muted', label));
      const right = mk('div');
      const nm = mk('b', cls, name);
      if (title) nm.title = title;
      right.appendChild(nm);
      if (stats && stats.length) right.appendChild(statList(stats));
      li.appendChild(right);
      ul.appendChild(li);
    };
    if (t.seal) row(T('st.seal'), charmName(t.seal[0]), 'st-seal', t.seal[1]);
    for (const [name, stats] of t.charms || []) {
      const set = isSetCharm(name);
      row(T('st.charm'), charmName(name), set ? 'st-set' : 'st-uniq', stats, set ? T('st.setCharm') : T('st.unique'));
    }
    for (const member of t.sets || []) {
      // the guide names a charm set without listing its charms: show the set's family name
      const family = charmName(member).replace(/^\S+\s+/, '');
      row(T('st.charm'), T('st.setFamily', { name: family }), 'st-set', null, T('st.setCharm'));
    }
    box.appendChild(ul);
    return box;
  }
  const stDate = (iso) => new Intl.DateTimeFormat(loc(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));

  // the same build on several sites: same class and same main skill (the first skill named in the title)
  let SKILL_NAMES = [];
  const mainSkill = (b) => {
    let best = null;
    for (const sk of SKILL_NAMES) {
      const i = b.name.en.indexOf(sk);
      if (i >= 0 && (!best || i < best.i)) best = { i, sk };
    }
    return `${b.cls}:${best ? best.sk : b.name.en}`;
  };
  const stSites = new Map();
  function indexBuilds() {
    stById.clear(); uniqueFr.clear(); stSites.clear();
    for (const b of TL.BUILDS) stById.set(b.id, b);
    for (const it of U.ITEMS) uniqueFr.set(it.en.replace(/’/g, "'"), it.fr);
    SKILL_NAMES = Object.keys(TL.SKILL_FR).sort((a, b) => b.length - a.length);
    for (const b of TL.BUILDS) {
      const k = mainSkill(b);
      if (!stSites.has(k)) stSites.set(k, new Set());
      stSites.get(k).add(b.src);
    }
  }
  indexBuilds();

  function chipRow(el, values, current, label, onPick) {
    if (!el.children.length) {
      for (const v of values) {
        const btn = mk('button', 'chip');
        btn.dataset.v = v;
        btn.setAttribute('role', 'radio');
        btn.addEventListener('click', () => onPick(v));
        el.appendChild(btn);
      }
    }
    for (const btn of el.children) {
      btn.textContent = label(btn.dataset.v);
      btn.classList.toggle('on', btn.dataset.v === current);
      btn.setAttribute('aria-checked', String(btn.dataset.v === current));
    }
  }

  function linkBtn(cls, text, href, title) {
    const a = mk('a', cls, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (title) a.title = title;
    return a;
  }

  function buildDetails(b) {
    const box = mk('div', 'st-details');
    box.appendChild(mk('h4', null, T('st.gear')));
    if (b.gear.length) {
      const ul = mk('ul', 'st-gear');
      let hasStats = false;
      for (const [slot, item, stats, tempers] of b.gear) {
        const li = mk('li');
        li.appendChild(mk('small', 'muted', T(TL.SLOTS[slot] || 'st.slot.weapon')));
        const right = mk('div');
        const uniq = isUniqueItem(item);
        const nm = mk('b', uniq ? 'st-uniq' : 'st-asp', gearName(item));
        nm.title = T(uniq ? 'st.unique' : 'st.aspect');
        right.appendChild(nm);
        if ((stats && stats.length) || (tempers && tempers.length)) { hasStats = true; right.appendChild(statList(stats, tempers)); }
        li.appendChild(right);
        ul.appendChild(li);
      }
      if (hasStats) box.appendChild(mk('p', 'hint st-legend', T('st.legend')));
      box.appendChild(ul);
    } else {
      box.appendChild(mk('p', 'hint', T('st.noGear')));
    }
    if (b.gear.length || b.talisman) box.appendChild(talismanBox(b.talisman));
    if (b.skills.length) {
      box.appendChild(mk('h4', null, T('st.skills')));
      const bar = mk('ol', 'st-skills');
      b.skills.forEach((sk) => bar.appendChild(mk('li', null, skillName(sk))));
      box.appendChild(bar);
    }
    return box;
  }

  // the build that Global Stats compares a character with: one for each class
  const Ref = window.D4Reference;
  function refTick(b) {
    const label = mk('label', 'st-ref');
    label.title = T('st.refTitle', { cls: T(`uq.cls.${b.cls}`) });
    const box = mk('input');
    box.type = 'checkbox';
    box.checked = Ref.has(b.id);
    box.addEventListener('change', () => { if (box.checked) Ref.mark(b); else Ref.unmark(b.cls); });
    label.append(box, mk('span', null, T('st.ref')));
    return label;
  }
  function refText(b) {
    if (!Ref.has(b.id)) return null;
    if (Ref.busy(b.cls)) return { text: T('st.refReading', { site: TL.SOURCES[b.src].name }) };
    const { build } = Ref.get(b.cls);
    if (Ref.failed(b.cls)) return { warn: true, text: T(build ? 'st.refOld' : 'st.refFailed', { site: TL.SOURCES[b.src].name }) };
    if (!build) return { text: T('st.refSoon') };
    return { text: T(build.variants.length > 1 ? 'st.refReadyN' : 'st.refReady', { n: build.variants.length, cls: T(`uq.cls.${b.cls}`) }) };
  }
  document.addEventListener('d4:refbuild', () => redraw('tiers'));

  function buildCard(b, inFavs) {
    const card = mk('article', `st-card c-${b.cls}${stFavs[b.id] ? ' fav' : ''}${Ref.has(b.id) ? ' isref' : ''}`);
    const head = mk('div', 'st-card-head');
    const star = mk('label', 'st-star');
    star.title = T('st.favTitle');
    const box = mk('input');
    box.type = 'checkbox';
    box.checked = !!stFavs[b.id];
    box.setAttribute('aria-label', T('st.fav'));
    box.addEventListener('change', () => {
      if (box.checked) stFavs[b.id] = b; else delete stFavs[b.id];
      saveFavs();
      renderTiers();
    });
    star.appendChild(box);
    star.appendChild(mk('span', null, '★'));
    head.appendChild(star);
    const title = mk('div', 'st-name');
    title.appendChild(mk('b', null, b.name[settings.language] || b.name.en));
    const tags = mk('div', 'st-tags');
    tags.appendChild(mk('span', 'st-cls', T(`uq.cls.${b.cls}`)));
    tags.appendChild(mk('span', 'st-src', TL.SOURCES[b.src] ? TL.SOURCES[b.src].name : b.src));
    const n = (stSites.get(mainSkill(b)) || new Set()).size;
    if (n > 1) tags.appendChild(mk('span', 'st-multi', T('st.sites', { n })));
    if (inFavs && !stById.has(b.id)) tags.appendChild(mk('span', 'st-gone', T('st.removed')));
    title.appendChild(tags);
    head.appendChild(title);
    card.appendChild(head);

    const meta = [b.author ? T('st.by', { author: b.author }) : null, b.updated ? T('st.updated', { date: stDate(b.updated) }) : null].filter(Boolean).join(' · ');
    if (meta) card.appendChild(mk('p', 'st-meta muted', meta));

    card.appendChild(refTick(b));
    const refState = refText(b);
    if (refState) card.appendChild(mk('p', `st-refmsg${refState.warn ? ' warn' : ''}`, refState.text));

    const open = stOpen.has(b.id);
    const actions = mk('div', 'st-actions');
    actions.appendChild(linkBtn('btn small st-yt', T(b.video ? 'st.video' : 'st.videoSearch'), TL.videoUrl(b), b.video ? null : T('st.videoSearchTitle')));
    actions.appendChild(linkBtn('btn small ghost', T('st.guide'), b.url));
    const imp = mk('button', `btn small${open ? '' : ' primary'}`, T(open ? 'st.hide' : 'st.import'));
    imp.setAttribute('aria-expanded', String(open));
    imp.addEventListener('click', () => {
      if (stOpen.has(b.id)) stOpen.delete(b.id); else stOpen.add(b.id);
      saveOpen();
      renderTiers();
    });
    actions.appendChild(imp);
    card.appendChild(actions);
    if (open) card.appendChild(buildDetails(b));
    return card;
  }

  function renderTiers() {
    if (!settings) return;
    $('#st-title').textContent = T('st.title', { season: TL.SEASON });
    chipRow($('#st-sources'), ['all', ...ST_SOURCES], stSource,
      (v) => (v === 'all' ? T('st.allSources') : TL.SOURCES[v].name),
      (v) => { stSource = v; localStorage.setItem(ST_SRC_KEY, v); renderTiers(); });
    chipRow($('#st-classes'), ['all', ...U.CLASSES], stClass,
      (v) => (v === 'all' ? T('st.allClasses') : T(`uq.cls.${v}`)),
      (v) => { stClass = v; localStorage.setItem(ST_CLS_KEY, v); renderTiers(); });
    $('#st-tierlinks').replaceChildren(...ST_SOURCES.map((k) => linkBtn('btn small ghost', T('st.tierLink', { site: TL.SOURCES[k].name }), TL.SOURCES[k].tierUrl)));
    $('#st-maxroll').href = TL.SOURCES.maxroll.tierUrl;
    $('#st-infinity').href = settings.language === 'fr' ? TL.SOURCES.infinitybuilds.tierUrlFr : TL.SOURCES.infinitybuilds.tierUrl;

    // favourites: always shown, whatever the filters, with the newest data when the build is still listed
    const favs = Object.keys(stFavs).map((id) => stById.get(id) || stFavs[id]).filter((b) => b && b.name && Array.isArray(b.gear) && Array.isArray(b.skills));
    $('#st-fav-n').textContent = String(favs.length);
    $('#st-favs').replaceChildren(...(favs.length ? favs.map((b) => buildCard(b, true)) : [mk('p', 'hint', T('st.favsEmpty'))]));

    const list = TL.BUILDS.filter((b) => (stSource === 'all' || b.src === stSource) && (stClass === 'all' || b.cls === stClass));
    $('#st-n').textContent = T('st.count', { n: list.length });
    $('#st-list').replaceChildren(...(list.length ? list.map((b) => buildCard(b, false)) : [mk('p', 'hint', T('st.empty'))]));
    $('#st-note').textContent = T('st.dataNote', { date: stDate(TL.CHECKED) });
  }

  // -------------------------------------------------------------------------------------
  // loot filter generator (experimental): a general filter maker, and filters for every
  // variant of the S-tier builds. The game imports a filter as a code (Loot Filter > New
  // Filter > Import Loot Filter); see src/lootfilter.js for the format.
  // -------------------------------------------------------------------------------------
  const LF = D4LootFilter;
  const LF_KEY = 'd4.loot';
  const LF_SLOTS = ['any', 'helm', 'chest', 'gloves', 'pants', 'boots', 'amulet', 'ring', 'jewelry', 'armor', 'weapons', 'weapon2h', 'dual', 'offhand', 'ranged'];
  const LF_HIDE = ['none', 'common', 'magic', 'rare'];
  const LF_MAX_LINES = 12;
  const lfDefaults = {
    name: '', cls: 'any', uniques: true, codex: true, seals: true, charms: true, ga: 2, hide: 'magic', anc: false, power: 0, rest: false, stats: [],
    bcls: null, build: null, bstrict: false, banc: false, bcodex: true, bga: 3,
  };
  const lf = Object.assign({}, lfDefaults, readJson(LF_KEY, {}));
  if (!Array.isArray(lf.stats)) lf.stats = [];
  lf.stats = lf.stats.filter((s) => s && LF_SLOTS.includes(s.slot) && Array.isArray(s.ids)).slice(0, LF_MAX_LINES);
  if (lf.cls !== 'any' && !U.CLASSES.includes(lf.cls)) lf.cls = 'any';
  const saveLf = () => localStorage.setItem(LF_KEY, JSON.stringify(lf));
  const affixName = (id) => { const a = LF.AFFIX.get(id); return a ? (fr() ? a.fr : a.en) : String(id); };
  const lfOpen = new Set(); // filters whose rule list is shown
  let lfBuilds = TL.BUILDS.filter((b) => LF.builds[b.id]);
  const fileSafe = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'filter';

  function fillSelect(sel, values, label, current) {
    sel.replaceChildren(...values.map((v) => new Option(label(v), String(v))));
    sel.value = String(current);
  }

  async function copyText(text, status) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const ta = mk('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
    }
    status.textContent = T(ok ? 'lf.copied' : 'lf.copyFail');
    status.classList.toggle('err', !ok);
  }

  function saveText(text, filename) {
    const url = URL.createObjectURL(new Blob([`${text}\n`], { type: 'text/plain' }));
    const a = mk('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  /** Code box of one filter: rule count, import code, Copy / Save buttons and the rule list. */
  function filterBox(filter, filename, key, rawCode) {
    const box = mk('div', 'lf-box');
    const code = rawCode || LF.encode(filter);
    const head = mk('div', 'lf-box-head');
    head.appendChild(mk('b', 'lf-fname', filter.name || T('lf.defaultName')));
    head.appendChild(mk('span', `uq-n${filter.rules.length > LF.MAX_RULES ? ' lf-over' : ''}`, T('lf.rules', { n: filter.rules.length })));
    box.appendChild(head);
    const ta = mk('textarea', 'lf-code');
    ta.readOnly = true;
    ta.rows = 3;
    ta.spellcheck = false;
    ta.value = code;
    ta.setAttribute('aria-label', T('lf.code'));
    ta.addEventListener('focus', () => ta.select());
    box.appendChild(ta);
    const actions = mk('div', 'lf-actions');
    const status = mk('span', 'hint lf-status');
    const copy = mk('button', 'btn small primary', T('lf.copy'));
    copy.addEventListener('click', () => copyText(code, status));
    const save = mk('button', 'btn small', T('lf.save'));
    save.addEventListener('click', () => saveText(code, filename));
    const open = lfOpen.has(key);
    const prev = mk('button', 'btn small ghost', T(open ? 'lf.preview.hide' : 'lf.preview.show'));
    prev.setAttribute('aria-expanded', String(open));
    actions.append(copy, save, prev, status);
    box.appendChild(actions);
    const list = mk('ol', 'lf-rules');
    list.hidden = !open;
    list.setAttribute('aria-label', T('lf.preview'));
    for (const r of filter.rules) {
      const li = mk('li', r.enabled === false ? 'off' : null);
      const sw = mk('span', 'lf-sw');
      sw.style.background = r.action === 'recolor' ? LF.hex(r.color) : 'transparent';
      li.append(sw, mk('span', 'lf-rname', r.name), mk('small', `lf-act a-${r.action}`, T(`lf.act.${r.action}`)));
      list.appendChild(li);
    }
    prev.addEventListener('click', () => {
      if (lfOpen.has(key)) lfOpen.delete(key); else lfOpen.add(key);
      list.hidden = !lfOpen.has(key);
      prev.textContent = T(list.hidden ? 'lf.preview.show' : 'lf.preview.hide');
      prev.setAttribute('aria-expanded', String(!list.hidden));
    });
    box.appendChild(list);
    return box;
  }

  // ---- part 1: general generator ----
  function lfGeneric() {
    const cls = lf.cls === 'any' ? null : lf.cls;
    return LF.generic({
      name: lf.name.trim() || T('lf.defaultName'), cls, uniques: lf.uniques, codex: lf.codex, ga: Number(lf.ga) || 0,
      seals: lf.seals, charms: lf.charms, hide: lf.hide, ancestralOnly: lf.anc, minPower: Number(lf.power) || 0, hideRest: lf.rest,
      stats: lf.stats.map((s) => ({ slot: s.slot, ids: s.ids, min: s.min })),
    }, T); // rule names in the user's language
  }

  function renderLootOut() {
    const f = lfGeneric();
    const out = $('#lf-out');
    out.replaceChildren(mk('h3', null, T('lf.code')));
    if (!f.rules.length) { out.appendChild(mk('p', 'hint', T('lf.empty'))); return; }
    out.appendChild(filterBox(f, `${fileSafe(f.name)}.txt`, 'generic'));
  }

  function renderLootStats() {
    const cls = lf.cls === 'any' ? null : lf.cls;
    const wrap = $('#lf-stats');
    wrap.replaceChildren(...lf.stats.map((s, i) => {
      const row = mk('div', 'lf-line');
      const num = mk('span', 'lf-n', String(i + 1));
      const slot = mk('select', 'select lf-small');
      slot.setAttribute('aria-label', T('lf.stats.slot'));
      fillSelect(slot, LF_SLOTS, (v) => T(`lf.slot.${v}`), s.slot);
      slot.addEventListener('change', () => {
        s.slot = slot.value;
        const ok = new Set(LF.affixesFor(cls, s.slot).map((a) => a.id));
        s.ids = s.ids.filter((id) => ok.has(id));
        saveLf(); renderLootStats(); renderLootOut();
      });
      const minWrap = mk('label', 'lf-inline muted');
      minWrap.appendChild(document.createTextNode(`${T('lf.stats.min')} `));
      const min = mk('select', 'select lf-small');
      fillSelect(min, [1, 2, 3], (v) => String(v), s.min || 1);
      min.addEventListener('change', () => { s.min = Number(min.value); saveLf(); renderLootOut(); });
      minWrap.appendChild(min);
      const del = mk('button', 'btn small ghost lf-del', '✕');
      del.title = T('lf.stats.remove');
      del.setAttribute('aria-label', T('lf.stats.remove'));
      del.addEventListener('click', () => { lf.stats.splice(i, 1); saveLf(); renderLootStats(); renderLootOut(); });
      const top = mk('div', 'lf-line-top');
      top.append(num, slot, minWrap, del);
      row.appendChild(top);

      const chips = mk('div', 'lf-statchips');
      for (const id of s.ids) {
        const c = mk('button', 'chip on', `${affixName(id)} ✕`);
        c.title = T('lf.stats.removeStat', { name: affixName(id) });
        c.addEventListener('click', () => { s.ids = s.ids.filter((x) => x !== id); saveLf(); renderLootStats(); renderLootOut(); });
        chips.appendChild(c);
      }
      const add = mk('select', 'select lf-add');
      const opts = LF.affixesFor(cls, s.slot).filter((a) => !s.ids.includes(a.id))
        .map((a) => [a.id, fr() ? a.fr : a.en]).sort((x, y) => x[1].localeCompare(y[1], loc()));
      add.appendChild(new Option(T('lf.stats.pick'), ''));
      for (const [id, name] of opts) add.appendChild(new Option(name, String(id)));
      add.addEventListener('change', () => {
        if (!add.value) return;
        s.ids.push(Number(add.value));
        saveLf(); renderLootStats(); renderLootOut();
      });
      chips.appendChild(add);
      row.appendChild(chips);
      if (!s.ids.length) row.appendChild(mk('p', 'hint lf-nomargin', T('lf.stats.none')));
      return row;
    }));
    $('#lf-add').disabled = lf.stats.length >= LF_MAX_LINES;
  }

  // ---- part 2: S-tier builds, one filter per variant ----
  const buildName = (b) => b.name[settings.language] || b.name.en;
  const shortName = (s, room) => {
    let out = LF.clampName(s);
    while (LF.utf8(out).length > room) out = out.slice(0, -1);
    return out.trim();
  };

  function renderLootBuilds() {
    const classes = U.CLASSES.filter((c) => lfBuilds.some((b) => b.cls === c));
    if (!classes.includes(lf.bcls)) lf.bcls = (stClass !== 'all' && classes.includes(stClass)) ? stClass : classes[0];
    chipRow($('#lf-bclasses'), classes, lf.bcls, (v) => T(`uq.cls.${v}`), (v) => { lf.bcls = v; lf.build = null; saveLf(); renderLootBuilds(); });
    const list = lfBuilds.filter((b) => b.cls === lf.bcls);
    if (!list.some((b) => b.id === lf.build)) lf.build = list.length === 1 ? list[0].id : null;
    const bl = $('#lf-blist');
    bl.replaceChildren(...(list.length ? list.map((b) => {
      const btn = mk('button', `lf-bchip${b.id === lf.build ? ' on' : ''}`);
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(b.id === lf.build));
      btn.appendChild(mk('b', null, buildName(b)));
      btn.appendChild(mk('small', 'muted', TL.SOURCES[b.src] ? TL.SOURCES[b.src].name : b.src));
      btn.addEventListener('click', () => { lf.build = b.id; saveLf(); renderLootBuilds(); });
      return btn;
    }) : [mk('p', 'hint', T('lf.builds.none'))]));

    const wrap = $('#lf-variants');
    $('#lf-note').textContent = T('lf.variantsNote', { date: stDate(TL.CHECKED) });
    const b = stById.get(lf.build);
    if (!b) { wrap.replaceChildren(mk('p', 'hint', T('lf.builds.pick'))); return; }
    const data = LF.builds[b.id];
    const opts = { cls: b.cls, strict: lf.bstrict, ancestral: lf.banc, codex: lf.bcodex, ga: Number(lf.bga) || 0 };
    const cards = [];
    const base = shortName(buildName(b), 20);
    const many = data.variants.length > 1;
    cards.push(mk('h4', 'lf-vtitle', T('lf.variants', { n: data.variants.length })));
    data.variants.forEach((v, i) => {
      const card = mk('article', `lf-var c-${b.cls}${i === data.def ? ' main' : ''}`);
      const head = mk('div', 'lf-var-head');
      head.appendChild(mk('b', null, T('lf.variant', { n: i + 1 })));
      if (i === data.def && many) head.appendChild(mk('span', 'st-multi', T('lf.mainVariant')));
      card.appendChild(head);
      if (v.name) card.appendChild(mk('p', 'lf-vname', v.name));
      const facts = mk('ul', 'lf-facts');
      if (v.uniques.length) {
        const li = mk('li');
        li.appendChild(mk('small', 'muted', `${T('lf.uniquesLabel')} `));
        li.appendChild(mk('span', 'st-uniq', v.uniques.map(charmName).join(', ')));
        facts.appendChild(li);
      }
      if (v.slots.length) facts.appendChild(mk('li', 'muted', T('lf.slotsLabel', { n: v.slots.length })));
      if (v.sets.length) facts.appendChild(mk('li', 'muted', T('lf.setsLabel', { n: v.sets.length })));
      card.appendChild(facts);
      if (!v.slots.length) card.appendChild(mk('p', 'hint lf-nomargin', T('lf.noVariants')));
      const name = many ? `${base} ${i + 1}` : base;
      const f = LF.forBuild(v, Object.assign({ name }, opts), T);
      card.appendChild(filterBox(f, `${fileSafe(b.id)}-${i + 1}.txt`, `${b.id}:${i}`));
      cards.push(card);
    });
    if (data.guide) {
      let g = null;
      try { g = LF.decode(data.guide); } catch { g = null; }
      if (g) {
        const card = mk('article', `lf-var lf-guide c-${b.cls}`);
        const head = mk('div', 'lf-var-head');
        head.appendChild(mk('b', null, T('lf.guideFilter')));
        card.appendChild(head);
        card.appendChild(mk('p', 'hint lf-nomargin', T('lf.guideHint', { site: TL.SOURCES[b.src] ? TL.SOURCES[b.src].name : b.src, name: g.name, n: g.rules.length })));
        card.appendChild(filterBox(g, `${fileSafe(b.id)}-guide.txt`, `${b.id}:guide`, data.guide)); // the author's code, as published
        cards.push(card);
      }
    }
    wrap.replaceChildren(...cards);
  }

  let lfWired = false;
  function renderLoot() {
    if (!settings) return;
    if (!lfWired) {
      lfWired = true;
      const name = $('#lf-name');
      name.value = lf.name;
      name.addEventListener('input', () => { lf.name = name.value; saveLf(); renderLootOut(); });
      const bind = (id, key, after) => {
        const el = $(id);
        if (el.type === 'checkbox') el.checked = !!lf[key]; else el.value = String(lf[key]);
        el.addEventListener(el.type === 'number' ? 'input' : 'change', () => {
          lf[key] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, Math.min(999, Number(el.value) || 0)) : el.value;
          saveLf();
          after();
        });
      };
      for (const [id, key] of [['#lf-uniques', 'uniques'], ['#lf-codex', 'codex'], ['#lf-seals', 'seals'], ['#lf-charms', 'charms'], ['#lf-ga', 'ga'], ['#lf-hide', 'hide'], ['#lf-anc', 'anc'], ['#lf-power', 'power'], ['#lf-rest', 'rest']]) bind(id, key, renderLootOut);
      for (const [id, key] of [['#lf-bstrict', 'bstrict'], ['#lf-banc', 'banc'], ['#lf-bcodex', 'bcodex'], ['#lf-bga', 'bga']]) bind(id, key, renderLootBuilds);
      $('#lf-add').addEventListener('click', () => {
        if (lf.stats.length >= LF_MAX_LINES) return;
        lf.stats.push({ slot: 'any', ids: [], min: 2 });
        saveLf(); renderLootStats(); renderLootOut();
      });
    }
    $('#lf-name').placeholder = T('lf.defaultName');
    const gaLabel = (v) => (Number(v) ? T('lf.opt.gaN', { n: v }) : T('lf.opt.gaOff'));
    fillSelect($('#lf-ga'), [0, 1, 2, 3, 4], gaLabel, lf.ga);
    fillSelect($('#lf-bga'), [0, 1, 2, 3, 4], gaLabel, lf.bga);
    fillSelect($('#lf-hide'), LF_HIDE, (v) => T(`lf.hide.${v}`), lf.hide);
    $('#lf-power').value = String(lf.power);
    chipRow($('#lf-classes'), ['any', ...U.CLASSES], lf.cls, (v) => (v === 'any' ? T('lf.anyClass') : T(`uq.cls.${v}`)),
      (v) => { lf.cls = v; saveLf(); renderLoot(); });
    renderLootStats();
    renderLootOut();
    renderLootBuilds();
  }

  /** The website data changed (Settings): show it everywhere. Favourites, characters and settings are not touched. */
  function dataRefreshed() {
    indexBuilds();
    lfBuilds = TL.BUILDS.filter((b) => LF.builds[b.id]);
    if (lf.build && !stById.has(lf.build)) lf.build = null;
    statsMemo.clear();
    redraw(...Object.keys(TAB_VIEWS));
  }
  window.D4App.dataRefreshed = dataRefreshed;

  // -------------------------------------------------------------------------------------
  // main loop
  // -------------------------------------------------------------------------------------
  // The page is drawn when something in it changes: at each new second, and when a custom timer passes one of its own.
  // Nothing is drawn while the window is hidden or minimised (main.js says so: the page can't tell).
  // While the capture overlay is open and this window isn't the active one, the player is in the game: this window is
  // then drawn once a second and its animations stop, to leave the graphics card to the game.
  let overlayOn = false;
  let seen = true;
  let nextFrame = null;
  function frame() {
    if (!cardRefs.worldboss) return; // the settings are still on their way
    clearTimeout(nextFrame);
    const calm = overlayOn && !document.hasFocus();
    document.documentElement.classList.toggle('calm', calm || !seen);
    if (!seen) return;
    const now = Date.now();
    updateClocks(now);
    let wait = 1000 - (now % 1000);
    if (openedTab === 'events') {
      updateCards(now);
      updateSeason(now);
      updateTimerCards(now);
      updateTimeline(now);
      if (!calm) for (const t of timers()) { const left = TM.currentEnd(t, now) - now; if (left > 0) wait = Math.min(wait, left % 1000 || 1000); }
    }
    nextFrame = setTimeout(frame, Math.max(100, wait + 5)); // a little after, never just before
  }
  window.addEventListener('focus', frame);
  window.addEventListener('blur', frame);

  (async function init() {
    settings = await api.getSettings();
    const ui = await api.updateInfo();
    upd.kind = ui.kind;
    $('#upd-current').textContent = `v${ui.current}`;
    if (ui.last) showUpdateResult({ ...ui.last, kind: ui.kind });
    buildCards();
    buildTimerCards();
    buildOffsets();
    syncControls();
    renderChrono();
    api.onOverlayState(({ id }) => { overlayOn = !!id; frame(); });
    api.onSeen((on) => { if (on === seen) return; seen = on; frame(); if (on) renderChrono(); else runWatch(); });
    overlayOn = !!(await api.overlayState()).id;
    frame();
    api.onSettings((s) => { settings = s; syncControls(); frame(); });
  })();
})();
