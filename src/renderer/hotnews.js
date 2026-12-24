/* global D4HotNews, D4Uniques, D4I18n */
/*
 * Hot News tab: recent Diablo IV videos and the Twitch Drops going on. What is read, and how it is sorted, is in src/hotnews.js;
 * main.js does the reading. Titles and summaries stay in the language of their author.
 */
(() => {
  const N = D4HotNews;
  const { T, lang } = window.D4App;
  const $ = (s) => document.querySelector(s);
  const CLASSES = D4Uniques.CLASSES;
  const KEY = 'd4.hotNews';
  const view = { cat: 'all', cls: 'all', lang: 'all', sort: 'date' };
  const VALUES = { cat: ['all', ...N.CATS], cls: ['all', ...CLASSES], lang: ['all', 'en', 'fr'], sort: ['date', 'cls', 'cat'] };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const k of Object.keys(view)) if (VALUES[k].includes(saved[k])) view[k] = saved[k];
  } catch { /* first time */ }
  let data = null; // { at, videos, failed, drops }
  let loading = false;

  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const link = (url, cls, text) => { const a = mk('a', cls, text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  const locale = () => D4I18n.locale(lang());
  const clsName = (c) => T(`uq.cls.${c}`);
  const catName = (c) => T(`hn.cat.${c}`);

  function ago(at) {
    const h = Math.max(0, Math.floor((Date.now() - at) / 3600000));
    const f = new Intl.RelativeTimeFormat(locale() || 'en', { numeric: 'auto' });
    return h < 24 ? f.format(-h, 'hour') : f.format(-Math.floor(h / 24), 'day');
  }

  function chips(box, key, name) {
    box.replaceChildren(...VALUES[key].map((v) => {
      const b = mk('button', `chip${view[key] === v ? ' on' : ''}`, v === 'all' ? T('hn.all') : name(v));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(view[key] === v));
      b.addEventListener('click', () => {
        view[key] = v;
        localStorage.setItem(KEY, JSON.stringify(view));
        draw();
        const again = box.children[VALUES[key].indexOf(v)];
        if (again) again.focus({ preventScroll: true });
      });
      return b;
    }));
  }

  function card(v) {
    const url = N.videoUrl(v);
    const el = mk('article', `hn-card k-c-${v.cats[0]}`);
    const pic = link(url, 'hn-pic');
    pic.title = T('hn.watch', { title: v.title });
    pic.setAttribute('aria-label', pic.title);
    const img = mk('img');
    img.alt = '';
    img.loading = 'lazy';
    img.src = N.thumbUrl(v);
    img.addEventListener('error', () => img.remove());
    const play = mk('span', 'hn-play');
    play.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M8 5.500v13l11-6.500Z"/></svg>';
    pic.append(img, play, mk('span', 'hn-tag l', v.lang.toUpperCase()));
    if (v.short) pic.appendChild(mk('span', 'hn-tag r', T('hn.short')));

    const body = mk('div', 'hn-body');
    const meta = [v.channel, ago(v.at)];
    if (v.views) meta.push(T('hn.views', { n: new Intl.NumberFormat(locale(), { notation: 'compact' }).format(v.views) }));
    const tags = mk('div', 'hn-tags');
    v.cats.forEach((c) => tags.appendChild(mk('span', `k-c-${c}`, catName(c))));
    v.classes.forEach((c) => tags.appendChild(mk('span', `k-${c}`, clsName(c))));
    const cls = v.classes.map(clsName).join(', ');
    const auto = T(cls ? 'hn.sum.cls' : 'hn.sum', { channel: v.channel, cat: v.cats.map(catName).join(', '), cls });
    body.append(link(url, 'hn-title', v.title), mk('div', 'hn-meta', meta.join(' · ')), mk('p', `hn-sum${v.sum ? '' : ' auto'}`, v.sum || auto), tags);
    el.append(pic, body);
    return el;
  }

  function drawDrops() {
    const box = $('#hn-drops');
    const list = N.activeDrops(data && data.drops, Date.now());
    box.hidden = !list.length;
    box.replaceChildren(...list.map((d) => {
      const el = mk('article', 'hn-drop');
      const text = mk('div');
      const end = new Intl.DateTimeFormat(locale(), d.timed ? { dateStyle: 'full', timeStyle: 'short' } : { dateStyle: 'full' }).format(new Date(d.timed ? d.end : d.end - 1));
      text.append(mk('h3', null, T('hn.drops')), mk('b', null, d.reward[lang()] || d.reward.en),
        mk('p', 'hint', `${d.hours ? T('hn.drops.watch', { n: d.hours }) : T('hn.drops.watchAny')} ${T('hn.drops.end', { date: end })}`));
      const links = mk('div', 'hn-drop-links');
      links.append(link('https://www.twitch.tv/directory/category/diablo-iv', 'btn small', T('hn.drops.streams')),
        link('https://account.battle.net/connections', 'btn small ghost', T('hn.drops.link')), link(d.url[lang()] || d.url.en, 'btn small ghost', T('hn.drops.info')));
      el.append(text, links);
      return el;
    }));
  }

  function draw() {
    chips($('#hn-cats'), 'cat', catName);
    chips($('#hn-classes'), 'cls', clsName);
    chips($('#hn-langs'), 'lang', (v) => T(`hn.lang.${v}`));
    chips($('#hn-sorts'), 'sort', (v) => T(`hn.sort.${v}`));
    drawDrops();
    const now = Date.now();
    const all = data ? N.select(data.videos, { cat: 'all', cls: 'all', lang: 'all' }, now) : [];
    const shown = N.select(all, view, now);
    const status = $('#hn-status');
    $('#hn-refresh').disabled = loading;
    const none = data && !data.at; // never read
    if (loading) status.textContent = T('hn.loading');
    else if (none || (data && data.failed.length === N.CHANNELS.length)) status.textContent = T('hn.error');
    else if (data) {
      const time = new Intl.DateTimeFormat(locale(), { dateStyle: 'short', timeStyle: 'short' }).format(new Date(data.at));
      status.textContent = [T('hn.updated', { n: shown.length, time }), data.failed.length ? T('hn.failed', { names: data.failed.join(', ') }) : ''].filter(Boolean).join('. ');
    } else status.textContent = '';
    const list = $('#hn-list');
    if (!shown.length) { list.replaceChildren(...(data && !loading && !none ? [mk('p', 'hint', T(all.length ? 'hn.noMatch' : 'hn.none'))] : [])); return; }
    list.replaceChildren(...N.groups(shown, view.sort, CLASSES).flatMap(([k, videos]) => {
      const grid = mk('div', 'hn-grid');
      grid.append(...videos.map(card));
      if (!k) return [grid];
      const h = mk('h3', 'hn-sec', view.sort === 'cat' ? catName(k) : k === 'none' ? T('hn.noClass') : clsName(k));
      h.appendChild(mk('span', 'uq-n', videos.length));
      return [h, grid];
    }));
  }

  async function load(force) {
    if (loading) return;
    loading = true;
    draw();
    try { data = (await window.d4.hotNews(force)) || data; } catch (e) { console.error('hot news', e); data = data || { at: 0, videos: [], failed: [], drops: [] }; }
    loading = false;
    draw();
  }

  $('#hn-refresh').addEventListener('click', () => load(true));
  document.querySelector('.tab[data-tab="news"]').addEventListener('click', () => load(false)); // main.js reads again only when it is old
  document.addEventListener('d4:language', draw);
})();
