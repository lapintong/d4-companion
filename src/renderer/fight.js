/* global D4App, D4Dom, D4Chars, D4Fight, D4FightRead */
// Global Stats, "Damage measured in the game": plays a video of a fight that the player recorded, reads it, shows what it adds up to.
// The video stays where it is: only the results are saved, as `fight` in character.json.
(() => {
  'use strict';
  const F = D4Fight, Read = D4FightRead;
  const { T, toast, chime } = D4App;
  const { el } = D4Dom;
  const { btn, nf } = D4Chars;
  const LONGEST = 10 * 60; // seconds
  let job = null; // the video being read: { id, stop, done: share, note: element }

  const secs = (n) => T('fi.secs', { n: nf(Math.round(n * 10) / 10) });

  /** Plays the video without sound or picture, and reads every image there is time for. -> [{ t, bar, numbers }] */
  function readVideo(file, mine) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video'), url = URL.createObjectURL(file), frames = [];
      const canvas = () => document.createElement('canvas').getContext('2d', { willReadFrequently: true, alpha: false });
      const top = canvas(), mid = canvas();
      let W = 0, H = 0, area = null, bar = null, seen = null, slow = 0;
      const end = (fn, v) => { video.onended = video.onerror = null; mine.stop = null; video.pause(); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); fn(v); };
      const cut = (g, x, y, w, h) => {
        if (g.canvas.width !== w || g.canvas.height !== h) { g.canvas.width = w; g.canvas.height = h; }
        g.drawImage(video, x, y, w, h, 0, 0, w, h);
        return g.getImageData(0, 0, w, h);
      };
      const look = (_now, info) => {
        if (!mine.stop) return;
        const from = performance.now(), f = { t: info.mediaTime, bar: null, numbers: null };
        if (!bar) {
          const b = Read.findBar(cut(top, 0, 0, W, Math.round(Read.TOP * H)), H);
          if (b && seen && Math.abs(b.x0 - seen.x0) < 4 && Math.abs(b.y0 - seen.y0) < 4) bar = b; // twice at the same place
          seen = b;
        }
        if (bar) f.bar = Read.readBar(cut(top, bar.x0, bar.y0, bar.x1 - bar.x0, bar.y1 - bar.y0));
        f.numbers = Read.readNumbers(cut(mid, ...area), H).map((n) => ({ ...n, x: n.x / H, y: n.y / H, h: n.h / H }));
        frames.push(f);
        // a slow PC: the video plays slower, so that no hit is skipped
        slow = slow * 0.9 + (performance.now() - from) * 0.1;
        const rate = slow > 160 ? 0.25 : slow > 70 ? 0.5 : 1;
        if (video.playbackRate !== rate) video.playbackRate = rate;
        mine.done = video.duration ? info.mediaTime / video.duration : 0;
        if (mine.note) D4Dom.put(mine.note, T('fi.reading', { n: Math.round(mine.done * 100) }));
        video.requestVideoFrameCallback(look);
      };
      video.muted = true;
      video.preload = 'auto';
      video.onerror = () => end(reject, new Error('fi.err.video'));
      video.onended = () => end(resolve, frames);
      video.onloadedmetadata = () => {
        [W, H] = [video.videoWidth, video.videoHeight];
        if (!W || H < 700) { end(reject, new Error(W ? 'fi.err.small' : 'fi.err.video')); return; }
        if (video.duration > LONGEST) { end(reject, new Error('fi.err.long')); return; }
        const [x, y, w, h] = Read.NUMBERS;
        area = [Math.round(x * W), Math.round(y * H), Math.round(w * W), Math.round(h * H)];
        video.requestVideoFrameCallback(look);
        video.play().catch(() => { if (mine.stop) end(reject, new Error('fi.err.video')); });
      };
      mine.stop = () => end(resolve, null);
      video.src = url;
    });
  }

  /**
   * char: the open character. sim: its damage simulation. save(id, value) keeps the result, render() draws the subtab again.
   */
  function card(char, sim, save, render) {
    const r = char.fight, box = (...kids) => el('div', { class: 'card-plain', id: 'fight-card' }, el('h3', {}, T('fi.title')), el('p', { class: 'hint' }, T('fi.hint')), ...kids);
    if (job) {
      const other = job.id !== char.id;
      job.note = el('span', { role: 'status' }, T('fi.reading', { n: Math.round(job.done * 100) }));
      return box(el('div', { class: 'cx-inline' }, job.note, btn('small ghost', T('ch.cancel'), () => job && job.stop && job.stop())), el('p', { class: 'hint' }, T(other ? 'fi.other' : 'fi.wait')));
    }
    const start = async (file) => {
      const mine = (job = { id: char.id, done: 0, stop: null, note: null });
      const reading = readVideo(file, mine);
      render();
      try {
        const frames = await reading;
        job = null;
        if (frames) {
          const out = F.report(frames);
          if (!out.bar && !out.read.n) toast(T('fi.none'), T('fi.noneHint'), '#ff7b7b');
          else if (await save(char.id, { ...out, at: Date.now() })) { chime(); toast(T('fi.done'), '', '#7bd88f'); }
        }
      } catch (e) {
        job = null;
        toast(T(/^fi\./.test(e.message) ? e.message : 'fi.err.video'), '', '#ff7b7b');
      }
      render();
    };
    const input = el('input', { type: 'file', accept: 'video/*', hidden: true, on: { change: () => { if (input.files[0]) start(input.files[0]); } } });
    const pick = btn(r ? 'small' : 'primary', T(r ? 'fi.again' : 'fi.pick'), () => input.click());
    const how = el('details', { class: 'fi-how', open: !r }, el('summary', {}, T('fi.how')), el('ol', {}, [1, 2, 3, 4].map((n) => el('li', {}, T(`fi.how${n}`)))));
    if (!r) return box(how, el('div', { class: 'row-end' }, input, pick));

    const m = F.measure(r), big = (v, label, sub, cls) => el('div', { class: `cx-w ${cls || ''}` }, el('b', {}, v), el('span', {}, label), el('small', {}, sub));
    const warn = (t) => el('div', { class: 'ch-warn' }, el('span', {}, t));
    const time = m.bar ? m.bar.end - m.bar.start : 0, top = m.top[0], high = sim && sim.unit === 'damage' ? sim.all.high : 0;
    const life = el('input', { class: 'uq-search cx-num', type: 'text', maxLength: 20, value: m.life ? F.short(m.life) : '', placeholder: '90T', 'aria-label': T('fi.life') });
    life.addEventListener('change', async () => {
      const v = life.value.trim() ? F.amount(life.value) : r.found ? r.found.life : null; // empty: back to what the video says
      if (life.value.trim() && !v) { toast(T('fi.err.life'), '', '#ff7b7b'); render(); return; }
      await save(char.id, { ...r, life: v, mine: !!life.value.trim() });
      render();
    });
    const from = r.found && el('p', { class: 'hint' }, T(r.mine ? 'fi.lifeMine' : 'fi.lifeFrom', { hits: r.found.from.map((h) => F.short(h.v)).join(', '), low: F.short(r.found.low), high: F.short(r.found.high) }));
    return box(
      !m.bar ? warn(T('fi.noBar')) : !m.life ? warn(T('fi.noLife')) : null,
      el('div', { class: 'cx-ws' },
        big(m.dps ? F.short(m.dps) : '–', T('fi.dps'), m.dps ? T('fi.dpsHint', { t: secs(time) }) : T('fi.unknown'), 'high'),
        big(m.total ? F.short(m.total) : '–', T('fi.total'), m.bar ? T('fi.totalHint', { n: nf(Math.round((m.bar.from - m.bar.to) * 1000) / 10) }) : T('fi.unknown')),
        big(top ? F.short(top.v) : '–', T('fi.top'), top ? T('fi.topHint', { t: secs(top.t) }) : T('fi.unknown'))),
      m.bar && m.bar.to < 0.03 && m.secs - m.bar.end > 2 ? el('p', { class: 'hint' }, T('fi.empty', { t: secs(time) })) : null,
      m.bar ? [el('div', { class: 'cx-inline' }, el('label', {}, el('span', {}, T('fi.life')), life)), from] : null,
      high && top ? [el('h4', {}, T('fi.sim')), el('div', { class: 'cx-dt three' },
        el('div', { class: 'head' }, el('span', {}, ''), el('span', {}, T('fi.inGame')), el('span', {}, T('cx.dm.title'))),
        el('div', {}, el('span', {}, T('fi.high')), el('span', {}, F.short(top.v)), el('span', {}, F.short(high)))),
      el('p', { class: 'hint' }, T('fi.simHint'))] : null,
      m.top.length ? [el('h4', {}, T('fi.hits')), el('div', { class: 'ch-progress' }, m.top.map((h) => el('span', { class: 'fi-hit', title: secs(h.t) }, h.text))), el('p', { class: 'hint' }, T('fi.hitsHint', { n: nf(m.read.n) }))] : null,
      el('p', { class: 'hint' }, T('fi.limits')), how,
      el('div', { class: 'row-end' }, input, btn('small ghost', T('fi.remove'), async () => { await save(char.id, null); render(); }), pick));
  }

  window.D4Fights = { card, busy: () => !!job };
})();
