/*
 * Search in the user manual: a question in the player's words -> the items that answer it, best first. All on this PC.
 * Accents, capitals and endings don't count, words of the same sense are joined (SAME), and small typing mistakes are accepted.
 * Both languages are searched; the one of the app counts more.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./manual.js'));
  else root.D4ManualSearch = factory(root.D4Manual);
})(typeof self !== 'undefined' ? self : this, (Manual) => {
  const STOP = new Set(('a an the of to in on at for from by with and or is are was be do does did how what when where which who why can could should would i me my you your it its this that there if so as not no '
    + 'le la les l un une des du de d et ou en au aux dans sur pour par avec est sont ce cet cette ces je j me m mon ma mes tu te ton ta tes vous votre vos il elle on se s son sa ses que qu quoi quel quelle quels quelles qui comment quand pourquoi '
    + 'peut peux puis faire fait faut ne n pas y a t c please help aide want veux get have ai avoir marche fonctionne work works working use utiliser').split(' '));
  // words that mean the same for a player: one line, one sense
  const SAME = [
    'capture screenshot picture photo image scan import snapshot capturer importer', 'gear equipment item stuff piece equipement objet piece', 'alert notification alarm reminder warn notify bell alerte alarme rappel prevenir cloche avertir',
    'hotkey shortcut keybind raccourci touche', 'overlay superposition hud', 'compare comparison comparer comparaison versus', 'improve improvement better upgrade ameliorer amelioration progresser optimiser',
    'delete remove erase supprimer effacer retirer', 'edit change modify correct fix modifier changer corriger', 'slow lag fps stutter lent ralentit saccade ralentissement', 'update upgrade version maj',
    'dark light theme colour color couleur sombre clair apparence', 'boss bosses', 'helltide maree infernale', 'pit fosse', 'vendor merchant shop marchand vendeur boutique', 'loot butin drop drops', 'filter filtre',
    'glyph glyphe', 'board plateau', 'skill competence', 'seal sceau', 'charm charme', 'mercenary merc mercenaire', 'season seasonal saison saisonnier', 'stopwatch chrono chronometer chronometre', 'timer countdown minuteur rebours',
    'damage dps degats', 'level niveau lvl', 'class classe', 'language langue', 'move reorder order deplacer ordre ranger', 'export exporter', 'video videos youtube youtuber', 'privacy confidentialite prive', 'automatic auto automatique automatiquement seul',
    'late early wrong decale retard avance faux', 'fail failed failure error problem bug echec echoue erreur probleme', 'fullscreen borderless windowed fenetre fenetree', 'gem gemme', 'stats stat statistics statistique statistiques',
  ];

  const bare = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[’']/g, ' ');
  // the same root for a word and its usual endings, in both languages
  function stem(w) {
    if (w.length < 5 || /\d/.test(w)) return w.length === 4 ? w.replace(/s$/, '') : w;
    return w.replace(/(ations?|ements?|euses?|ing|ees?|ers?|ed|es|ez|er|s|x|e)$/, (m) => (w.length - m.length >= 4 ? '' : m)).replace(/(?<=....)[sxe]$/, '');
  }
  const words = (s) => bare(s).split(/[^a-z0-9%]+/).filter(Boolean);
  const sense = new Map(); // root -> number of its line in SAME
  SAME.forEach((line, i) => line.split(' ').forEach((w) => { if (!sense.has(stem(w))) sense.set(stem(w), i); }));

  /** Are the two words the same but for one slip (two in a long word)? */
  function near(a, b) {
    const most = Math.min(a.length, b.length) >= 8 ? 2 : 1;
    if (Math.abs(a.length - b.length) > most) return false;
    let two = null, one = Array.from({ length: b.length + 1 }, (_x, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        const same = a[i - 1] === b[j - 1];
        row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (same ? 0 : 1));
        if (two && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1); // two letters swapped
      }
      two = one; one = row;
    }
    return one[b.length] <= most;
  }

  const FIELDS = { q: 6, k: 3.5, chapter: 1.5, body: 1 };

  /** label(lang, key): the app's labels, for the texts that name them. */
  function make(label) {
    const LANGS = ['en', 'fr'];
    const docs = Manual.ITEMS.map((it) => ({ it, by: LANGS.map((lang, n) => {
      const field = (s) => { const m = new Map(); for (const w of words(s)) if (!STOP.has(w)) { const r = stem(w); m.set(r, (m.get(r) || 0) + 1); } return m; };
      const t = (s) => Manual.plain(s, (k) => label(lang, k));
      return { q: field(t(it.q[n])), k: field(it.k[n]), chapter: field(it.chapter.title[n]), body: field(Manual.texts(it).map((p) => t(p[n])).join(' ')) };
    }) }));
    // rare words tell more than common ones
    const seen = [new Map(), new Map()];
    for (const d of docs) d.by.forEach((f, n) => new Set(Object.values(f).flatMap((m) => [...m.keys()])).forEach((r) => seen[n].set(r, (seen[n].get(r) || 0) + 1)));
    const worth = (n, r) => Math.log(1 + docs.length / (seen[n].get(r) || 1));

    /** What a typed word can stand for in one language: [[root, how sure]] */
    function matches(n, w, last) {
      const r = stem(w), out = new Map(), put = (x, v) => out.set(x, Math.max(out.get(x) || 0, v));
      const s = sense.get(r);
      for (const x of seen[n].keys()) {
        if (x === r) put(x, 1);
        else if (s !== undefined && sense.get(x) === s) put(x, 0.7);
        else if (last && w.length >= 2 && x.startsWith(w)) put(x, 0.75); // still being typed
        else if (w.length >= 4 && r.length >= 3 && x.startsWith(r) && x.length - r.length <= 3) put(x, 0.6);
      }
      if (!out.size && w.length >= 4) for (const x of seen[n].keys()) if (x.length >= 3 && (near(r, x) || near(w, x))) put(x, 0.55);
      if (!out.size && w.length >= 4) for (const [x, i] of sense) if (x.length >= 4 && near(r, x)) for (const y of seen[n].keys()) if (sense.get(y) === i) put(y, 0.55);
      return [...out];
    }

    /** -> [{ item, score }], best first. Empty when nothing answers. */
    function search(text, lang = 'en', max = 6) {
      const said = String(text).slice(0, 200);
      const broken = /\b(not|n[’']?t|cannot|never)\b.*\bwork|(marche|fonctionne)\w*\s+(pas|plus)\b/i.test(said) || /n[’']?t work/i.test(said);
      const all = [...words(said), ...(broken ? ['failed'] : [])], kept = all.filter((w) => !STOP.has(w));
      const typed = [...new Set(kept.length ? kept : all.filter((w) => w.length > 2))];
      if (!typed.length) return [];
      const open = !broken && !/\s$/.test(text); // the last word may not be finished
      const mine = lang === 'fr' ? 1 : 0;
      const found = docs.map((d) => ({ item: d.it, score: 0, hits: 0 }));
      const like = [0, 1].map((n) => typed.map((w, i) => matches(n, w, open && i === typed.length - 1)));
      docs.forEach((d, at) => typed.forEach((_w, i) => {
        let best = 0;
        for (const n of [0, 1]) for (const [r, sure] of like[n][i]) {
          let v = 0;
          for (const f of Object.keys(FIELDS)) { const c = d.by[n][f].get(r); if (c) v += FIELDS[f] * (c / (c + 0.6)); }
          best = Math.max(best, v * sure * worth(n, r) * (n === mine ? 1 : 0.6));
        }
        if (best) { found[at].score += best; found[at].hits++; }
      }));
      const good = found.filter((f) => f.hits).map((f) => ({ item: f.item, score: f.score * (f.hits / typed.length) })).sort((a, b) => b.score - a.score);
      return good.filter((f) => f.score >= good[0].score * 0.18).slice(0, max);
    }
    return { search };
  }

  return { make, near, stem };
});
