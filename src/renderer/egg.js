/*
 * The easter egg of the Patch notes tab: while its sound plays, the app is in black and white and a manga crow, with its
 * line of dots, crosses the window from left to right.
 */
(() => {
  const SOUND = 'assets/socony.mp3';
  const FALLBACK_MS = 10800; // length of the sound, used when it can't be played (no sound card, for example)

  const DOTS = [18, 48, 78, 108, 138, 168].map((x) => `<circle cx="${x}" cy="104" r="7"/>`).join('');
  const BODY = '<path d="M196 92 L238 84 C262 62 300 60 326 66 C334 44 372 38 388 62 C392 68 393 74 392 80 L428 92 L388 100 C376 124 334 142 290 134 C262 129 244 116 234 106 L194 116 L212 103 Z"/>';
  const FEET = '<path d="M284 130 L272 150 L262 152 M272 150 L276 156 M304 132 L294 152 L284 155 M294 152 L299 158"/>';
  const WING = '<path d="M316 90 C306 52 280 20 236 6 C240 18 240 24 236 30 C230 30 224 28 218 26 C224 38 226 46 224 52 C218 53 214 52 208 50 C218 74 246 104 292 106 Z"/>';
  // Everything is drawn twice: white and thick below, black above, so the crow stands out on the dark and the light mode.
  const layer = (cls) => `<g class="${cls}">${DOTS}<g class="egg-feet">${FEET}</g>${BODY}<g class="egg-wing">${WING}</g></g>`;
  const CROW = `<svg viewBox="0 -20 440 190" aria-hidden="true">${layer('egg-line')}${layer('egg-ink')}
    <circle cx="362" cy="70" r="11" fill="#fff"/><circle cx="365" cy="72" r="4.500" fill="#000"/><path d="M349 62 L376 66" stroke="#000" stroke-width="6" stroke-linecap="round"/>
    <path d="M388 88 L420 92" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;

  let playing = false;

  function show(ms, done) {
    const crow = document.createElement('div');
    crow.className = 'egg-crow';
    crow.innerHTML = CROW; // our own drawing only
    document.body.appendChild(crow);
    document.documentElement.classList.add('egg-bw');
    // not a CSS animation: those are switched off with the animations of Windows, and the crow must still cross
    crow.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(100vw)' }], { duration: ms, fill: 'both' });
    setTimeout(() => {
      crow.remove();
      document.documentElement.classList.remove('egg-bw');
      done();
    }, ms);
  }

  // Plays the whole thing once; does nothing while it is already playing.
  function play(volume, onEnd) {
    if (playing) return false;
    playing = true;
    let started = false;
    const start = (ms) => {
      if (started) return;
      started = true;
      show(ms, () => { playing = false; onEnd(); });
    };
    const sound = new Audio(SOUND);
    sound.volume = volume;
    sound.addEventListener('playing', () => start(Number.isFinite(sound.duration) ? sound.duration * 1000 : FALLBACK_MS));
    sound.play().catch(() => start(FALLBACK_MS));
    return true;
  }

  window.D4Egg = { play };
})();
