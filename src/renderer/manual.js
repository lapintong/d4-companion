/* global D4App, D4I18n, D4Manual, D4ManualSearch */
// Help box of the top bar, and the user manual inside Settings. Both show the items of src/manual.js.
(() => {
  'use strict';
  const { T, lang, openTab } = D4App;
  const M = D4Manual;
  const Search = D4ManualSearch.make((l, key) => D4I18n.t(l, key));
  const $ = (sel, root = document) => root.querySelector(sel);
  const n = () => (lang() === 'fr' ? 1 : 0);
  const file = (name) => `manual/${n() ? 'fr' : 'en'}/${name}`;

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

  // ---- an item of the manual, as page elements ----
  function rich(pair) { // the marks are explained at the top of src/manual.js
    return pair[n()].split(/(\{\{[\w.]+\}\}|\*\*[^*]+\*\*|`[^`]+`|\[\[[\w-]+\|[^\]]+\]\])/).filter(Boolean).map((s) => {
      if (s.startsWith('{{')) return el('b', { class: 'mn-ui' }, T(s.slice(2, -2)));
      if (s.startsWith('**')) return el('b', {}, s.slice(2, -2));
      if (s.startsWith('`')) return el(/^`(F\d+|C|Enter|Entrée|Esc|Échap|Backspace|Retour arrière|[↑↓])`$/.test(s) ? 'kbd' : 'code', {}, s.slice(1, -1));
      if (s.startsWith('[[')) { const [id, text] = s.slice(2, -2).split('|'); return el('button', { type: 'button', class: 'mn-link', on: { click: () => openManual(id) } }, text); }
      return s;
    });
  }
  function zoom(src, alt) {
    const back = el('div', { class: 'modal mn-zoom', role: 'dialog', 'aria-label': alt, tabIndex: -1 }, el('img', { src, alt }));
    const from = document.activeElement;
    const shut = () => { back.remove(); if (from) from.focus({ preventScroll: true }); };
    back.addEventListener('click', shut);
    back.addEventListener('keydown', (e) => { e.stopPropagation(); if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); shut(); } });
    document.body.append(back);
    back.focus();
  }
  function block(b, title) {
    if (Array.isArray(b)) return el('p', {}, rich(b));
    if (b.steps || b.list) return el(b.steps ? 'ol' : 'ul', { class: b.steps ? 'mn-steps' : 'mn-list' }, (b.steps || b.list).map((s) => el('li', {}, el('div', {}, rich(s)))));
    if (b.tip || b.warn) return el('p', { class: `mn-note ${b.tip ? 'tip' : 'warn'}` }, rich(b.tip || b.warn));
    const cap = b.cap ? el('figcaption', {}, rich(b.cap)) : null;
    if (b.clip) return el('figure', {}, el('video', { preload: 'none', src: file(`${b.clip}.mp4`), poster: file(`${b.clip}.webp`), controls: true, muted: true, loop: true, disablePictureInPicture: true, 'controlslist': 'nodownload noremoteplayback', 'aria-label': b.cap ? b.cap[n()] : title }), cap);
    const src = file(`${b.img}.webp`), alt = b.cap ? b.cap[n()] : title;
    return el('figure', {}, el('button', { type: 'button', class: 'mn-pic', title: T('mn.zoom'), on: { click: () => zoom(src, alt) } }, el('img', { src, alt, loading: 'lazy', draggable: false })), cap);
  }
  const bodyOf = (it) => it.body.map((b) => block(b, it.q[n()]));

  /** Leads to the part of the app an item is about. */
  function showMe(it) {
    const [tab, sub] = it.go.split(':');
    close();
    openTab(tab);
    if (sub) { const at = ['chars', 'skills', 'paragon', 'charms', 'mercs', 'season', 'global'].indexOf(sub), b = document.querySelectorAll('.cx-tab')[at]; if (b) b.click(); } // no subtabs before the first character
  }
  const showBtn = (it) => (it.go ? el('button', { type: 'button', class: 'btn small', on: { click: () => showMe(it) } }, T('hb.show')) : null);

  // ---- help box ----
  const box = $('#helpbox'), field = $('#hb-text'), panel = $('#hb-panel');
  let found = [], at = 0;

  const isOpen = () => !panel.hidden;
  function open() { panel.hidden = false; box.classList.add('open'); field.setAttribute('aria-expanded', 'true'); render(); }
  function close() {
    if (!isOpen()) return;
    panel.hidden = true;
    panel.replaceChildren(); // stops a video
    box.classList.remove('open');
    field.setAttribute('aria-expanded', 'false');
  }
  const row = (it, click) => el('button', { type: 'button', class: 'hb-row', on: { click } }, el('span', {}, it.q[n()]), el('small', {}, it.chapter.title[n()]));

  function render() {
    const text = field.value.trim();
    const foot = el('div', { class: 'hb-foot' }, el('button', { type: 'button', class: 'mn-link', on: { click: () => openManual() } }, T('mn.open')), el('span', {}, el('kbd', {}, 'F1')));
    panel.scrollTop = 0;
    if (!text || !found.length) {
      panel.replaceChildren(...[text ? el('p', { class: 'hb-none' }, T('hb.none', { text })) : null, el('h4', {}, T('hb.popular')),
        el('div', {}, M.POPULAR.map((id) => { const it = M.byId(id); return row(it, () => { found = [it]; at = 0; field.value = it.q[n()]; ask(it); field.focus(); }); })), foot].filter(Boolean));
      return;
    }
    const it = found[at];
    const others = found.map((x, i) => [x, i]).filter(([, i]) => i !== at);
    panel.replaceChildren(...[
      el('article', { class: 'hb-answer mn-item' }, el('small', { class: 'mn-where' }, it.chapter.title[n()]), el('h3', {}, it.q[n()]), bodyOf(it),
        el('div', { class: 'mn-go' }, showBtn(it), el('button', { type: 'button', class: 'btn small ghost', on: { click: () => openManual(it.id) } }, T('hb.read')))),
      others.length ? el('h4', {}, T('hb.other')) : null,
      others.length ? el('div', {}, others.map(([x, i]) => row(x, () => { at = i; render(); field.focus(); }))) : null, foot].filter(Boolean));
  }
  /** first: the item to show before the others */
  function ask(first) {
    found = Search.search(field.value, lang()).map((r) => r.item);
    if (first) found = [first, ...found.filter((x) => x !== first)];
    at = 0;
    if (isOpen()) render(); else open();
  }
  let wait = null;
  field.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(ask, 90); });
  field.addEventListener('focus', () => { if (!isOpen()) { field.select(); open(); } });
  field.addEventListener('pointerdown', () => { if (!isOpen() && document.activeElement === field) open(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); field.blur(); return; }
    if (e.target !== field) return;
    if (e.key === 'Enter') { clearTimeout(wait); if (field.value.trim()) { const was = found[at]; ask(); if (was && found.includes(was)) at = found.indexOf(was); if (found.length) openManual(found[at].id); } return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || found.length < 2 || !field.value.trim()) return;
    e.preventDefault();
    at = (at + step + found.length) % found.length;
    render();
  });
  document.addEventListener('pointerdown', (e) => { if (!box.contains(e.target) && !e.target.closest('.mn-zoom')) close(); });
  box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget) && !e.relatedTarget.closest('.mn-zoom')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'F1' && !e.target.closest('.hk')) { e.preventDefault(); field.focus(); field.select(); if (!isOpen()) open(); } });

  // ---- the manual, in Settings ----
  const grid = $('#settings-grid'), page = $('#manual'), tab = $('#tab-settings');
  let chapter = M.CHAPTERS[0].id;

  function hideManual() { if (page.hidden) return; page.hidden = true; page.replaceChildren(); grid.hidden = false; tab.scrollTop = 0; }
  // the gear, or any other tab, leaves the manual
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', hideManual));

  function openManual(id) {
    close();
    openTab('settings');
    const it = id && M.byId(id);
    if (it) chapter = it.chapter.id;
    grid.hidden = true;
    page.hidden = false;
    renderManual(it);
  }
  function renderManual(target) {
    const c = M.CHAPTERS.find((x) => x.id === chapter), i = M.CHAPTERS.indexOf(c), next = M.CHAPTERS[i + 1];
    const go = (id, item) => { chapter = id; renderManual(item || null); };
    const article = el('div', { class: 'mn-page' });
    const find = el('input', { class: 'uq-search', type: 'search', maxLength: 120, placeholder: T('mn.search'), 'aria-label': T('mn.search') });
    const showChapter = () => article.replaceChildren(el('h2', {}, c.title[n()]), ...c.items.map((it) => el('article', { class: 'card-plain mn-item', id: `mn-${it.id}` }, el('h3', {}, it.q[n()]), bodyOf(it), it.go ? el('div', { class: 'mn-go' }, showBtn(it)) : null)),
      next ? el('button', { type: 'button', class: 'btn mn-next', on: { click: () => go(next.id) } }, `${next.title[n()]} →`) : el('p', { class: 'hint' }, T('mn.sample')));
    const showFound = () => {
      const text = find.value.trim();
      if (!text) { showChapter(); return; }
      const res = Search.search(find.value, lang(), 10);
      article.replaceChildren(el('h2', {}, T('mn.found', { text })), res.length ? el('div', { class: 'card-plain mn-found' }, res.map(({ item }) => row(item, () => go(item.chapter.id, item)))) : el('p', { class: 'hint' }, T('hb.none', { text })));
      tab.scrollTop = 0;
    };
    find.addEventListener('input', showFound);
    const toc = el('nav', { class: 'mn-toc card-plain', 'aria-label': T('mn.toc') }, el('button', { type: 'button', class: 'btn small', on: { click: hideManual } }, `← ${T('mn.back')}`), find,
      M.CHAPTERS.map((x) => el('div', { class: `mn-ch${x === c ? ' on' : ''}` }, el('button', { type: 'button', class: 'mn-chname', 'aria-current': x === c ? 'true' : null, on: { click: () => go(x.id) } }, x.title[n()]),
        x === c ? el('ul', {}, x.items.map((it) => el('li', {}, el('button', { type: 'button', on: { click: () => { if (find.value) go(x.id, it); else show(it); } } }, it.q[n()])))) : null)));
    page.replaceChildren(toc, article);
    showChapter();
    tab.scrollTop = 0;
    if (target) show(target);
  }
  function show(it) {
    const e = $(`#mn-${it.id}`);
    if (!e) return;
    e.scrollIntoView({ block: 'start' });
    e.classList.remove('flash');
    requestAnimationFrame(() => e.classList.add('flash'));
  }

  $('#mn-open').addEventListener('click', () => openManual());
  document.addEventListener('d4:language', () => { if (!page.hidden) renderManual(); if (isOpen()) { found = []; ask(); } });
  D4App.openManual = openManual;
})();
