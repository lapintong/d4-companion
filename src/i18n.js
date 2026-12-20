/*
 * UI translations (shared by the main process and the renderer).
 *
 * t(lang, key, vars) returns the string for `key` in `lang`, falling back to English,
 * and replaces {name} placeholders with values from `vars`.
 * French names follow the official French localisation of Diablo IV where one exists
 * (Marée infernale, boss mondial, Légion, la Fosse).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4I18n = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const LANGS = {
    en: { label: 'English', locale: undefined }, // undefined = the OS locale's date/time format
    fr: { label: 'Français', locale: 'fr-FR' },
  };

  const STRINGS = {
    en: {
      // events (names + subtitles)
      'ev.worldboss.name': 'World Boss',
      'ev.worldboss.sub': 'Spawns every 3 h 30 min',
      'ev.helltide.name': 'Helltide',
      'ev.helltide.sub': 'Base-game zones · every hour',
      'ev.helltide2.name': 'Helltide · Expansion',
      'ev.helltide2.sub': 'Nahantu / Skovos · every 2 h at :30',
      'ev.legion.name': 'Legion Event',
      'ev.legion.sub': 'Starts every 25 min',

      // top bar
      'app.title': 'D4 Event Tracker',
      'tab.events': 'Events',
      'tab.pit': 'Pit Timer',
      'tab.settings': 'Settings',
      'clock.local': 'Local',
      'clock.utc': 'UTC',

      // events tab
      'tl.title': 'Coming up',
      'tl.boss': 'Boss',
      'tl.helltide': 'Helltide',
      'tl.legion': 'Legion',
      'tl.empty': 'Nothing in the selected categories in the next 8 hours.',
      'card.upcoming': 'Upcoming',
      'card.active': 'Active',
      'card.soon': 'Starting soon',
      'card.untilEnds': 'until it ends',
      'card.untilStarts': 'until it starts',
      'card.untilSpawn': 'until next spawn',
      'card.started': 'Started',
      'card.starts': 'Starts',
      'card.ends': 'Ends',
      'card.next': 'Next',
      'card.last': 'Last',
      'card.then': 'Then',
      'card.bellTitle': 'Warn me before it starts',
      'card.warn': 'Warn',
      'card.minBefore': 'min before',
      'card.customMinutes': 'Custom minutes',
      'card.atStart': 'alert at start',
      'ago.s': '{n}s ago',
      'ago.m': '{n} min ago',
      'ago.hm': '{h}h {m}m ago',

      // pit tab
      'pit.ready': 'Ready',
      'pit.running': 'Running',
      'pit.paused': 'Paused',
      'pit.stopped': 'Stopped',
      'pit.start': 'Start',
      'pit.resume': 'Resume',
      'pit.pause': 'Pause',
      'pit.stop': 'Stop',
      'pit.reset': 'Reset',
      'pit.tier': 'Pit tier',
      'pit.tierPlaceholder': 'e.g. 85',
      'pit.hotkeyHint': 'Hotkeys work while Diablo IV has focus. Change them in Settings.',
      'auto.title': 'Auto-start',
      'auto.badge': 'experimental',
      'auto.hint': 'Watches a small part of your screen and starts the stopwatch when your Pit HUD appears. Needs a one-time calibration, and the game in borderless / windowed-fullscreen mode.',
      'auto.notCalibrated': 'Not calibrated',
      'auto.calibrate': 'Calibrate…',
      'auto.clear': 'Clear',
      'auto.liveMatch': 'Live match',
      'auto.threshold': 'Sensitivity threshold',
      'auto.calibrateFirst': 'Calibrate first: pick a fixed part of your Pit HUD.',
      'auto.watching': 'Watching for the Pit HUD…',
      'auto.off': 'Auto-start is off.',
      'auto.hudSeen': 'HUD seen…',
      'auto.hudOn': 'Pit HUD on screen. Waiting for it to disappear before re-arming.',
      'auto.captureProblem': 'Screen capture problem: {err}',
      'runs.title': 'Recent runs',
      'runs.clear': 'Clear',
      'runs.best': 'BEST',
      'runs.tier': 'Tier {tier}',
      'runs.empty': 'No runs yet. Hit Stop to save a time.',

      // calibration dialog
      'calib.title': 'Select a stable part of the Pit HUD',
      'calib.cancel': 'Cancel',
      'calib.hint': 'Drag a box around something that looks the same at the start of every Pit (the timer icon, frame or label), not the changing digits.',
      'calib.shotAlt': 'screenshot',
      'calib.use': 'Use this area',
      'calib.larger': 'Drag a larger box.',
      'calib.capturing': 'Capturing in',
      'calib.waitHint': 'The tracker is minimising. Bring Diablo IV to the front with the Pit HUD visible (for example during the countdown at the start of a Pit).',
      'calib.err.capture': 'Screen capture failed (permission denied or blocked by the OS).',
      'calib.err.noShot': 'No screenshot to calibrate from.',
      'calib.warn.flat': 'That area looks almost uniform. Pick something with a clear shape (icon, frame, text).',

      // toasts
      'toast.pitDetected': 'Pit detected',
      'toast.pitDetectedBody': 'Stopwatch started automatically.',
      'toast.captureFailed': 'Capture failed',
      'toast.checkSelection': 'Check your selection',
      'toast.calibrated': 'Calibrated',
      'toast.calibratedBody': 'Turn on Auto-start, then start a Pit to test it.',

      // settings tab
      'set.general': 'General',
      'set.language': 'Language',
      'set.languageHint': 'Names, labels and alerts',
      'set.top': 'Always on top',
      'set.topHint': 'Keep the tracker above the game',
      'set.tray': 'Close button hides to tray',
      'set.trayHint': 'Alerts keep running in the background',
      'set.h12': '12-hour clock',
      'set.sound': 'Alert sound',
      'set.volume': 'Volume',
      'set.test': 'Send test alert',
      'set.hotkeys': 'Pit hotkeys',
      'set.hkEnable': 'Enable global hotkeys',
      'set.hkStartPause': 'Start / Pause',
      'set.hkStop': 'Stop',
      'set.hkReset': 'Reset',
      'set.hkHint': 'Click a box and press the combination you want (Backspace clears). Avoid keys the game uses.',
      'set.hkCouldNot': 'Could not register: {list}',
      'hkerr.duplicate': 'duplicate',
      'hkerr.inUse': 'in use by another app',
      'hkerr.invalid': 'invalid key',
      'set.calib': 'Timer calibration',
      'set.calibHint': 'Timers are computed from community-researched rules. If an event in game is a few minutes off from what you see here, enter the difference in minutes (positive = later) and it will realign.',
      'set.min': 'min',
      'set.about': 'About the data',
      'set.aboutText': 'Event times are calculated locally and shown in your time zone; no data leaves your PC. Helltide, World Boss and Legion cycles are based on the community RadMage Diablo IV tracker (Season 16). World Boss and Legion starts were verified in game. The Nahantu / Skovos Helltide rhythm is <em>inferred</em>. Boss identity and event zones are not predicted. Blizzard can change schedules with a patch, so use the offsets above if they drift. Keep Windows\' clock synced.',
      'set.disclaimer': 'Unofficial fan tool. Diablo is a trademark of Blizzard Entertainment.',

      // notifications + tray (main process)
      'notify.leadTitle': '{name} in {mins} min',
      'notify.leadBody': '{name} starts at {time}.',
      'notify.startTitle': '{name} has started',
      'notify.startBody': 'Get in there!',
      'notify.testTitle': 'Test alert',
      'notify.testBody': 'Notifications and sound are working.',
      'tray.show': 'Show tracker',
      'tray.top': 'Always on top',
      'tray.quit': 'Quit',
    },

    fr: {
      'ev.worldboss.name': 'Boss mondial',
      'ev.worldboss.sub': 'Apparaît toutes les 3 h 30',
      'ev.helltide.name': 'Marée infernale',
      'ev.helltide.sub': 'Zones du jeu de base · toutes les heures',
      'ev.helltide2.name': 'Marée infernale · Extension',
      'ev.helltide2.sub': 'Nahantu / Skovos · toutes les 2 h à :30',
      'ev.legion.name': 'Événement de Légion',
      'ev.legion.sub': 'Commence toutes les 25 min',

      'app.title': 'D4 Event Tracker',
      'tab.events': 'Événements',
      'tab.pit': 'Chrono Fosse',
      'tab.settings': 'Paramètres',
      'clock.local': 'Local',
      'clock.utc': 'UTC',

      'tl.title': 'À venir',
      'tl.boss': 'Boss',
      'tl.helltide': 'Marée',
      'tl.legion': 'Légion',
      'tl.empty': 'Rien dans les catégories choisies au cours des 8 prochaines heures.',
      'card.upcoming': 'À venir',
      'card.active': 'En cours',
      'card.soon': 'Bientôt',
      'card.untilEnds': 'avant la fin',
      'card.untilStarts': 'avant le début',
      'card.untilSpawn': 'avant la prochaine apparition',
      'card.started': 'Début',
      'card.starts': 'Début',
      'card.ends': 'Fin',
      'card.next': 'Prochain',
      'card.last': 'Dernier',
      'card.then': 'Ensuite',
      'card.bellTitle': 'Me prévenir avant le début',
      'card.warn': 'Prévenir',
      'card.minBefore': 'min avant',
      'card.customMinutes': 'Minutes personnalisées',
      'card.atStart': 'alerte au début',
      'ago.s': 'il y a {n} s',
      'ago.m': 'il y a {n} min',
      'ago.hm': 'il y a {h} h {m} min',

      'pit.ready': 'Prêt',
      'pit.running': 'En cours',
      'pit.paused': 'En pause',
      'pit.stopped': 'Arrêté',
      'pit.start': 'Démarrer',
      'pit.resume': 'Reprendre',
      'pit.pause': 'Pause',
      'pit.stop': 'Arrêter',
      'pit.reset': 'Réinitialiser',
      'pit.tier': 'Palier de la Fosse',
      'pit.tierPlaceholder': 'ex. 85',
      'pit.hotkeyHint': 'Les raccourcis fonctionnent quand Diablo IV est au premier plan. Modifiez-les dans Paramètres.',
      'auto.title': 'Démarrage auto',
      'auto.badge': 'expérimental',
      'auto.hint': 'Surveille une petite zone de votre écran et lance le chrono quand l\'interface de la Fosse apparaît. Nécessite un calibrage unique, et le jeu en mode fenêtré sans bordure / plein écran fenêtré.',
      'auto.notCalibrated': 'Non calibré',
      'auto.calibrate': 'Calibrer…',
      'auto.clear': 'Effacer',
      'auto.liveMatch': 'Correspondance',
      'auto.threshold': 'Seuil de sensibilité',
      'auto.calibrateFirst': 'Calibrez d\'abord : choisissez une partie fixe de l\'interface de la Fosse.',
      'auto.watching': 'Surveillance de l\'interface de la Fosse…',
      'auto.off': 'Démarrage auto désactivé.',
      'auto.hudSeen': 'Interface détectée…',
      'auto.hudOn': 'Interface de la Fosse à l\'écran. En attente de sa disparition avant de réarmer.',
      'auto.captureProblem': 'Problème de capture d\'écran : {err}',
      'runs.title': 'Courses récentes',
      'runs.clear': 'Effacer',
      'runs.best': 'RECORD',
      'runs.tier': 'Palier {tier}',
      'runs.empty': 'Aucune course pour l\'instant. Appuyez sur Arrêter pour enregistrer un temps.',

      'calib.title': 'Sélectionnez une partie fixe de l\'interface de la Fosse',
      'calib.cancel': 'Annuler',
      'calib.hint': 'Tracez un cadre autour d\'un élément identique au début de chaque Fosse (icône du chrono, cadre ou libellé), pas autour des chiffres qui changent.',
      'calib.shotAlt': 'capture d\'écran',
      'calib.use': 'Utiliser cette zone',
      'calib.larger': 'Tracez un cadre plus grand.',
      'calib.capturing': 'Capture dans',
      'calib.waitHint': 'Le tracker se réduit. Mettez Diablo IV au premier plan avec l\'interface de la Fosse visible (par exemple pendant le compte à rebours au début d\'une Fosse).',
      'calib.err.capture': 'La capture d\'écran a échoué (permission refusée ou bloquée par le système).',
      'calib.err.noShot': 'Aucune capture à partir de laquelle calibrer.',
      'calib.warn.flat': 'Cette zone semble presque uniforme. Choisissez un élément à la forme nette (icône, cadre, texte).',

      'toast.pitDetected': 'Fosse détectée',
      'toast.pitDetectedBody': 'Chrono lancé automatiquement.',
      'toast.captureFailed': 'Échec de la capture',
      'toast.checkSelection': 'Vérifiez votre sélection',
      'toast.calibrated': 'Calibré',
      'toast.calibratedBody': 'Activez le démarrage auto, puis lancez une Fosse pour tester.',

      'set.general': 'Général',
      'set.language': 'Langue',
      'set.languageHint': 'Noms, libellés et alertes',
      'set.top': 'Toujours au premier plan',
      'set.topHint': 'Garder le tracker au-dessus du jeu',
      'set.tray': 'Fermer réduit dans la zone de notification',
      'set.trayHint': 'Les alertes continuent en arrière-plan',
      'set.h12': 'Horloge 12 heures',
      'set.sound': 'Son des alertes',
      'set.volume': 'Volume',
      'set.test': 'Envoyer une alerte test',
      'set.hotkeys': 'Raccourcis de la Fosse',
      'set.hkEnable': 'Activer les raccourcis globaux',
      'set.hkStartPause': 'Démarrer / Pause',
      'set.hkStop': 'Arrêter',
      'set.hkReset': 'Réinitialiser',
      'set.hkHint': 'Cliquez dans une case et appuyez sur la combinaison voulue (Retour arrière pour effacer). Évitez les touches utilisées par le jeu.',
      'set.hkCouldNot': 'Impossible d\'enregistrer : {list}',
      'hkerr.duplicate': 'doublon',
      'hkerr.inUse': 'utilisé par une autre application',
      'hkerr.invalid': 'touche invalide',
      'set.calib': 'Calage des minuteurs',
      'set.calibHint': 'Les minuteurs sont calculés à partir de règles établies par la communauté. Si un événement en jeu est décalé de quelques minutes par rapport à l\'affichage, saisissez l\'écart en minutes (positif = plus tard) pour le réaligner.',
      'set.min': 'min',
      'set.about': 'À propos des données',
      'set.aboutText': 'Les horaires sont calculés localement et affichés dans votre fuseau horaire ; aucune donnée ne quitte votre PC. Les cycles des Marées infernales, des boss mondiaux et de la Légion s\'appuient sur le tracker communautaire RadMage pour Diablo IV (saison 16). Les débuts des boss mondiaux et de la Légion ont été vérifiés en jeu. Le rythme des Marées infernales de Nahantu / Skovos est <em>déduit</em>. Le boss et les zones des événements ne sont pas prédits. Blizzard peut modifier les horaires lors d\'un patch : utilisez les décalages ci-dessus en cas d\'écart. Gardez l\'horloge de Windows synchronisée.',
      'set.disclaimer': 'Outil de fan non officiel. Diablo est une marque de Blizzard Entertainment.',

      'notify.leadTitle': '{name} dans {mins} min',
      'notify.leadBody': '{name} commence à {time}.',
      'notify.startTitle': '{name} a commencé',
      'notify.startBody': 'C\'est parti !',
      'notify.testTitle': 'Alerte test',
      'notify.testBody': 'Les notifications et le son fonctionnent.',
      'tray.show': 'Afficher le tracker',
      'tray.top': 'Toujours au premier plan',
      'tray.quit': 'Quitter',
    },
  };

  const norm = (lang) => (LANGS[lang] ? lang : 'en');

  function t(lang, key, vars) {
    const dict = STRINGS[norm(lang)];
    let s = key in dict ? dict[key] : (key in STRINGS.en ? STRINGS.en[key] : key);
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
    return s;
  }

  /** Language to use on first run, from the OS locale (e.g. "fr-FR" -> "fr"). */
  function fromLocale(locale) {
    const base = String(locale || '').toLowerCase().split(/[-_]/)[0];
    return LANGS[base] ? base : 'en';
  }

  const locale = (lang) => LANGS[norm(lang)].locale;

  return { LANGS, STRINGS, t, fromLocale, locale, norm };
});
