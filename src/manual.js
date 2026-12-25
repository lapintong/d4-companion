/*
 * The user manual, in English and French. Shown in Settings > User manual and searched by the help box of the top bar.
 *
 * CHAPTERS: [{ id, title, items: [{ id, q, k, go, body }] }]. Every text is a pair [English, French].
 *   q: the question it answers. k: other words a player may type for it. go: where "Show me" leads ('tab' or 'chars:subtab').
 *   body: [en, fr] is a paragraph; { steps } and { list } hold pairs; { tip }, { warn }: a pair in a box;
 *   { img } a picture and { clip } a short video, with their caption: files of renderer/manual/<language>/, made by build/manual/make-media.js.
 * In a text: {{key}} is a label of the app, taken from i18n.js so that it is always the one on screen; **bold**; `key of the keyboard`;
 *   [[item|text]] a link to another item.
 * test/manual.test.js checks all of it. When a feature changes, change its item here.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4Manual = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  const CHAPTERS = [
    // ------------------------------------------------------------------------------------------------ start
    {
      id: 'start', title: ['Getting started', 'Premiers pas'], items: [
        {
          id: 'overview', go: 'events', q: ['What can D4 Companion do?', 'Que peut faire D4 Companion ?'],
          k: ['features functions tabs overview introduction purpose beginner', 'fonctions fonctionnalités onglets présentation introduction débuter'],
          body: [
            ['D4 Companion runs beside Diablo IV. It never touches the game: it uses the clock, and pictures of your screen that you ask for.', 'D4 Companion tourne à côté de Diablo IV. Il ne touche jamais au jeu : il utilise l’heure, et des images de votre écran prises à votre demande.'],
            { list: [
              ['{{tab.events}}: countdowns and alerts for the World Boss, Helltides and Legion, plus your own timers.', '{{tab.events}} : comptes à rebours et alertes du Boss mondial, des Marées infernales et de la Légion, plus vos propres minuteurs.'],
              ['{{tab.news}}: recent Diablo IV videos and Twitch Drops.', '{{tab.news}} : vidéos Diablo IV récentes et drops Twitch.'],
              ['{{tab.tools}}: {{tab.pit}}, {{tab.uniques}}, {{tab.tiers}} and {{tab.loot}}.', '{{tab.tools}} : {{tab.pit}}, {{tab.uniques}}, {{tab.tiers}} et {{tab.loot}}.'],
              ['{{tab.chars}}: capture your character, then simulate, compare and improve it.', '{{tab.chars}} : capturez votre personnage, puis simulez, comparez et améliorez-le.'],
              ['{{tab.naner}}: the latest patch in plain words.', '{{tab.naner}} : le dernier patch en langage simple.'],
            ] },
            { img: 'toolbox', cap: ['The Toolbox opens when the mouse is over it.', 'La Boîte à outils s’ouvre au passage de la souris.'] },
          ],
        },
        {
          id: 'helpbox', q: ['How do I search the manual?', 'Comment chercher dans le manuel ?'],
          k: ['help box question find answer F1 search bar documentation guide', 'aide question trouver réponse F1 recherche documentation guide'],
          body: [
            ['Type a question or a few words in the help box at the top of the window. The best answer shows at once, with the other ones under it.', 'Tapez une question ou quelques mots dans la case d’aide en haut de la fenêtre. La meilleure réponse s’affiche aussitôt, avec les autres en dessous.'],
            { list: [
              ['`F1` puts you in the help box from anywhere in the app.', '`F1` vous place dans la case d’aide depuis n’importe où dans l’application.'],
              ['`↑` and `↓` go from one answer to the next, `Enter` opens it in the manual, `Esc` closes the box.', '`↑` et `↓` passent d’une réponse à l’autre, `Entrée` l’ouvre dans le manuel, `Échap` ferme la case.'],
              ['Small typing mistakes and missing accents are fine.', 'Les petites fautes de frappe et les accents oubliés ne posent pas de problème.'],
            ] },
            { clip: 'help', cap: ['Asking a question in the help box.', 'Poser une question dans la case d’aide.'] },
            ['The search only looks in this manual, on your PC. What you type is not sent anywhere.', 'La recherche se fait uniquement dans ce manuel, sur votre PC. Ce que vous tapez n’est envoyé nulle part.'],
          ],
        },
        {
          id: 'gamemode', q: ['Which display mode must the game use?', 'Quel mode d’affichage faut-il dans le jeu ?'],
          k: ['fullscreen borderless windowed screen black picture capture not working resolution monitor', 'plein écran sans bordure fenêtré image noire capture ne marche pas résolution moniteur'],
          body: [
            ['For captures, the capture overlay and the automatic Pit stopwatch, Diablo IV must be in **windowed** or **borderless windowed** mode. In exclusive fullscreen, nothing can show above the game and pictures may be black.', 'Pour les captures, la superposition de capture et le chrono automatique de la Fosse, Diablo IV doit être en mode **fenêtré** ou **fenêtré sans bordure**. En plein écran exclusif, rien ne peut s’afficher au-dessus du jeu et les images peuvent être noires.'],
            ['Change it in the game, in the graphics options. Timers and alerts work in every mode.', 'Changez-le dans le jeu, dans les options graphiques. Les minuteurs et les alertes marchent dans tous les modes.'],
          ],
        },
        {
          id: 'data', q: ['Where is my data, and is anything sent?', 'Où sont mes données, et sont-elles envoyées ?'],
          k: ['privacy internet online folder appdata backup files saved offline account safe ban', 'confidentialité internet en ligne dossier appdata sauvegarde fichiers enregistrés hors ligne compte sécurité bannissement'],
          body: [
            ['Your settings, runs and characters stay on your PC, in `%APPDATA%\\D4 Companion`. Copy that folder to back them up. Pictures of the game are read on your PC.', 'Vos paramètres, vos courses et vos personnages restent sur votre PC, dans `%APPDATA%\\D4 Companion`. Copiez ce dossier pour les sauvegarder. Les images du jeu sont lues sur votre PC.'],
            ['The app goes online only to look for updates, show the stats of uniques, read Hot News, read the build sites, count the first easter egg found on a PC, and when you open a link or export a character.', 'L’application va sur Internet seulement pour chercher les mises à jour, afficher les statistiques des uniques, lire À la une, lire les sites de builds, compter le premier easter egg trouvé sur un PC, et quand vous ouvrez un lien ou exportez un personnage.'],
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ events
    {
      id: 'events', title: ['Events and alerts', 'Événements et alertes'], items: [
        {
          id: 'events-read', go: 'events', q: ['How do I read the event timers?', 'Comment lire les minuteurs d’événements ?'],
          k: ['world boss helltide legion countdown when next spawn schedule hour time calendar', 'boss mondial marée infernale légion compte à rebours quand prochain apparition horaire heure calendrier'],
          body: [
            ['Each box shows how long until the event starts, or how long until it ends when it is active, in your local time. {{card.then}} gives the times after that.', 'Chaque cadre montre le temps avant le début de l’événement, ou avant sa fin quand il est en cours, à votre heure locale. {{card.then}} donne les horaires suivants.'],
            { img: 'events', cap: ['World Boss, Legion and Helltides, with the list of what comes next.', 'Boss mondial, Légion et Marées infernales, avec la liste de ce qui arrive.'] },
            { list: [
              ['World Boss: every 3 h 30 min.', 'Boss mondial : toutes les 3 h 30.'],
              ['Helltide: every hour, active for 55 minutes. In Nahantu and Skovos: every 2 hours at half past (estimated).', 'Marée infernale : toutes les heures, active 55 minutes. À Nahantu et Skovos : toutes les 2 heures à la demie (estimation).'],
              ['Legion: every 25 minutes.', 'Légion : toutes les 25 minutes.'],
            ] },
            ['The buttons above {{tl.title}} choose what the list shows. The app does not predict which boss or which zone.', 'Les boutons au-dessus de {{tl.title}} choisissent ce que montre la liste. L’application ne prédit ni le boss ni la zone.'],
          ],
        },
        {
          id: 'events-alert', go: 'events', q: ['How do I get an alert before an event?', 'Comment être prévenu avant un événement ?'],
          k: ['notification bell warn reminder sound alarm notify helltide world boss', 'notification cloche prévenir rappel son alarme avertir marée infernale boss mondial'],
          body: [
            { steps: [
              ['In {{tab.events}}, click the bell of the box you want.', 'Dans {{tab.events}}, cliquez sur la cloche du cadre voulu.'],
              ['Choose how many minutes before: 1, 5, 10, 15, or your own number up to 60.', 'Choisissez combien de minutes avant : 1, 5, 10, 15, ou votre propre nombre jusqu’à 60.'],
              ['Tick {{card.atStart}} to be told again when it begins.', 'Cochez {{card.atStart}} pour être prévenu de nouveau quand il commence.'],
            ] },
            { clip: 'alert', cap: ['Example: an alert 10 minutes before the Legion event.', 'Exemple : une alerte 10 minutes avant l’Événement de Légion.'] },
            { tip: ['Turn on {{set.tray}} in Settings: alerts keep coming after you close the window. {{set.test}} lets you check the sound.', 'Activez {{set.tray}} dans les Paramètres : les alertes continuent après la fermeture de la fenêtre. {{set.test}} permet de vérifier le son.'] },
          ],
        },
        {
          id: 'events-off', go: 'settings', q: ['An event is early or late: how do I correct it?', 'Un événement est en avance ou en retard : comment corriger ?'],
          k: ['wrong time offset calibration shift minutes timer off drift inaccurate', 'mauvaise heure décalage calage minutes minuteur faux dérive imprécis'],
          body: [
            ['Open Settings, {{set.calib}}, and write the difference in minutes. A positive number moves the event later, a negative one earlier. Example: the boss arrives 3 minutes after the timer, write `3`.', 'Ouvrez les Paramètres, {{set.calib}}, et écrivez la différence en minutes. Un nombre positif retarde l’événement, un nombre négatif l’avance. Exemple : le boss arrive 3 minutes après le minuteur, écrivez `3`.'],
            { img: 'calibration' },
            { tip: ['First check that the clock of Windows is right: every time is worked out from it.', 'Vérifiez d’abord que l’horloge de Windows est à l’heure : tous les horaires en dépendent.'] },
          ],
        },
        {
          id: 'events-move', go: 'events', q: ['Can I change the order of the boxes?', 'Peut-on changer l’ordre des cadres ?'],
          k: ['move boxes drag arrange reorder layout lock reset positions', 'déplacer cadres glisser ranger réorganiser disposition verrouiller rétablir'],
          body: [
            { steps: [
              ['Turn on {{mv.switch}} at the top right of {{tab.events}} or {{tab.news}}.', 'Activez {{mv.switch}} en haut à droite de {{tab.events}} ou de {{tab.news}}.'],
              ['Drag a box to its new place, or select it and use the arrow keys.', 'Faites glisser un cadre vers sa nouvelle place, ou sélectionnez-le et utilisez les flèches.'],
              ['Turn the switch off to lock the boxes. {{mv.reset}} brings back the usual order.', 'Désactivez l’interrupteur pour verrouiller les cadres. {{mv.reset}} rétablit l’ordre habituel.'],
            ] },
            ['Characters are moved with the ⠿ handle in front of their name.', 'Les personnages se déplacent avec la poignée ⠿ devant leur nom.'],
          ],
        },
        {
          id: 'season-end', go: 'events', q: ['When does the season end?', 'Quand la saison se termine-t-elle ?'],
          k: ['season countdown days left estimated date', 'saison compte à rebours jours restants date estimée'],
          body: [
            ['The box at the top of {{tab.events}} counts down to the end of the season. It says {{sn.estimated}} until Blizzard announces the date, then {{sn.confirmed}} after an update of the app.', 'Le cadre en haut de {{tab.events}} compte les jours jusqu’à la fin de la saison. Il indique {{sn.estimated}} tant que Blizzard n’a pas annoncé la date, puis {{sn.confirmed}} après une mise à jour de l’application.'],
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ timers
    {
      id: 'timers', title: ['Your own timers', 'Vos minuteurs'], items: [
        {
          id: 'timer-vendor', go: 'events', q: ['How do I track when a vendor restocks?', 'Comment suivre le réapprovisionnement d’un marchand ?'],
          k: ['vendor timer merchant shop stock delivery capture mystery', 'minuteur marchand boutique stock livraison capture mystère'],
          body: [
            { steps: [
              ['In {{tab.events}}, under {{evs.custom}}, click {{ct.vendor}}.', 'Dans {{tab.events}}, sous {{evs.custom}}, cliquez sur {{ct.vendor}}.'],
              ['In the game, open the shop of the vendor. The time until the new stock must be visible on the left.', 'Dans le jeu, ouvrez la boutique du marchand. Le délai avant le nouveau stock doit être visible à gauche.'],
              ['Press `F9` in the game, or click {{vt.capture}} and go back to the game within 5 seconds.', 'Appuyez sur `F9` en jeu, ou cliquez sur {{vt.capture}} et revenez au jeu dans les 5 secondes.'],
              ['Check the name and the time that were read, choose if it repeats, then click {{ct.save}}.', 'Vérifiez le nom et le délai lus, choisissez s’il se répète, puis cliquez sur {{ct.save}}.'],
            ] },
            { img: 'game-vendor', cap: ['What must be visible in the game (drawing).', 'Ce qui doit être visible dans le jeu (dessin).'] },
            { tip: ['Nothing was read? Close what covers the shop and use {{ct.recapture}}, or fill in the fields by hand.', 'Rien n’a été lu ? Fermez ce qui recouvre la boutique et utilisez {{ct.recapture}}, ou remplissez les champs à la main.'] },
          ],
        },
        {
          id: 'timer-custom', go: 'events', q: ['How do I create my own countdown?', 'Comment créer mon propre compte à rebours ?'],
          k: ['custom timer repeat daily weekly reset duration delete edit', 'minuteur personnalisé répétition quotidien hebdomadaire réinitialisation durée supprimer modifier'],
          body: [
            ['Click {{ct.custom}}, give it a name and a duration, choose {{ct.repeat}}, then {{ct.save}}. Example: “Weekly reset”, 7 days, repeated every week.', 'Cliquez sur {{ct.custom}}, donnez un nom et une durée, choisissez {{ct.repeat}}, puis {{ct.save}}. Exemple : « Réinitialisation hebdomadaire », 7 jours, répété toutes les semaines.'],
            { img: 'timer-custom' },
            ['The timer joins the event boxes, with the same bell and alerts. Its buttons restart, change or delete it.', 'Le minuteur rejoint les cadres d’événements, avec la même cloche et les mêmes alertes. Ses boutons le relancent, le modifient ou le suppriment.'],
          ],
        },
        {
          id: 'timer-overlay', go: 'chars', q: ['How do I see the timers while I play?', 'Comment voir les minuteurs pendant que je joue ?'],
          k: ['overlay timers above game always on top countdown world boss helltide legion vendor in game', 'superposition minuteurs au-dessus du jeu premier plan compte à rebours boss mondial marée infernale légion marchand en jeu'],
          body: [
            { steps: [
              ['Open a character and turn on {{ov.switch}}: a small window stays above Diablo IV.', 'Ouvrez un personnage et activez {{ov.switch}} : une petite fenêtre reste au-dessus de Diablo IV.'],
              ['At the top of this window, click {{ov.tab.timers}}.', 'En haut de cette fenêtre, cliquez sur {{ov.tab.timers}}.'],
            ] },
            { img: 'overlay-timers' },
            ['It shows every event and your own timers, in the same order as in {{tab.events}}. Green: active or finished. Orange: soon. Timers are added and changed in {{tab.events}}.', 'Vous y voyez tous les événements et vos propres minuteurs, dans le même ordre que dans {{tab.events}}. Vert : en cours ou terminé. Orange : bientôt. Les minuteurs s’ajoutent et se modifient dans {{tab.events}}.'],
            { tip: ['While this window is open, the Pit stopwatch does not start by itself. Fold the window with — to let it.', 'Tant que cette fenêtre est ouverte, le chrono de la Fosse ne démarre pas tout seul. Repliez-la avec — pour qu’il le fasse.'] },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ news
    {
      id: 'news', title: ['Hot News', 'À la une'], items: [
        {
          id: 'news-filter', go: 'news', q: ['How do I find a video in Hot News?', 'Comment trouver une vidéo dans À la une ?'],
          k: ['youtube videos filter class category sort language builds exploits farming refresh', 'youtube vidéos filtre classe catégorie tri langue builds exploits farm actualiser'],
          body: [
            ['{{tab.news}} lists the Diablo IV videos of the last 6 days from the main YouTube channels, in English and French. Choose a category, a class or a language, and how to sort. A click on a picture opens the video in your browser.', '{{tab.news}} liste les vidéos Diablo IV des 6 derniers jours des principales chaînes YouTube, en anglais et en français. Choisissez une catégorie, une classe ou une langue, et le tri. Un clic sur une image ouvre la vidéo dans votre navigateur.'],
            { img: 'news-filters' },
            ['The list is read again when you open the tab, at most every 30 minutes, or when you click {{hn.refresh}}. Test realm videos are left out.', 'La liste est relue quand vous ouvrez l’onglet, au plus toutes les 30 minutes, ou quand vous cliquez sur {{hn.refresh}}. Les vidéos sur le royaume public de test sont écartées.'],
          ],
        },
        {
          id: 'news-channel', go: 'news', q: ['How do I follow my own YouTube channels?', 'Comment suivre mes propres chaînes YouTube ?'],
          k: ['add channel youtuber creator remove language cookie', 'ajouter chaîne youtubeur créateur retirer langue cookies'],
          body: [
            { steps: [
              ['In {{tab.news}}, open {{hn.own}}.', 'Dans {{tab.news}}, ouvrez {{hn.own}}.'],
              ['Paste the @name of the channel, its link, or the link of one of its videos.', 'Collez le @nom de la chaîne, son lien, ou le lien d’une de ses vidéos.'],
              ['Click {{hn.own.add}}.', 'Cliquez sur {{hn.own.add}}.'],
            ] },
            { img: 'news-channels' },
            ['You can add up to 30 channels. If YouTube asks its cookie question, answer as you like: the channel is added afterwards.', 'Vous pouvez ajouter jusqu’à 30 chaînes. Si YouTube pose sa question sur les cookies, répondez comme vous voulez : la chaîne est ajoutée ensuite.'],
          ],
        },
        {
          id: 'news-drops', go: 'news', q: ['Where are the Twitch Drops?', 'Où sont les drops Twitch ?'],
          k: ['twitch drops rewards stream watch free cosmetics', 'twitch drops récompenses diffusion regarder gratuit cosmétiques'],
          body: [
            ['When Blizzard has announced Twitch Drops that are still running, they show at the top of {{tab.news}}, with their end date and the links to watch and to link your account. When there are none, the box says so.', 'Quand des drops Twitch annoncés par Blizzard sont en cours, ils s’affichent en haut de {{tab.news}}, avec leur date de fin et les liens pour regarder et associer votre compte. Quand il n’y en a pas, le cadre l’indique.'],
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ pit
    {
      id: 'pit', title: ['Pit Timer', 'Chrono Fosse'], items: [
        {
          id: 'pit-use', go: 'pit', q: ['How do I time a Pit run?', 'Comment chronométrer une Fosse ?'],
          k: ['stopwatch start pause stop reset hotkey F6 F7 F8 run history best record tier', 'chronomètre démarrer pause arrêter réinitialiser raccourci F6 F7 F8 course historique record palier'],
          body: [
            ['The keys work while you are in the game:', 'Les touches marchent pendant que vous êtes en jeu :'],
            { list: [['`F6` starts, pauses and resumes.', '`F6` démarre, met en pause et reprend.'], ['`F7` stops and saves the time in {{runs.title}}.', '`F7` arrête et enregistre le temps dans {{runs.title}}.'], ['`F8` resets to zero without saving.', '`F8` remet à zéro sans enregistrer.']] },
            { img: 'pit' },
            ['Write the {{pit.tier}} before you stop to keep it with the time. Your best run is marked {{runs.best}}.', 'Écrivez le {{pit.tier}} avant d’arrêter pour le garder avec le temps. Votre meilleure course est marquée {{runs.best}}.'],
          ],
        },
        {
          id: 'pit-keys', go: 'settings', q: ['How do I change the Pit hotkeys?', 'Comment changer les raccourcis de la Fosse ?'],
          k: ['shortcut keyboard key bind F6 F7 F8 conflict disable', 'raccourci clavier touche F6 F7 F8 conflit désactiver'],
          body: [
            ['In Settings, {{set.hotkeys}}: click a box and press the keys you want. `Backspace` clears it. A message tells you when another program already uses the key.', 'Dans les Paramètres, {{set.hotkeys}} : cliquez sur une case et appuyez sur les touches voulues. `Retour arrière` l’efface. Un message vous prévient quand un autre programme utilise déjà la touche.'],
            { img: 'hotkeys' },
          ],
        },
        {
          id: 'pit-auto', go: 'pit', q: ['Can the Pit stopwatch start by itself?', 'Le chrono de la Fosse peut-il démarrer tout seul ?'],
          k: ['auto-start automatic calibrate HUD detect threshold sensitivity experimental', 'démarrage auto automatique calibrer interface détecter seuil sensibilité expérimental'],
          body: [
            ['Yes (experimental). The app watches a small part of your screen and starts when the Pit interface appears.', 'Oui (expérimental). L’application surveille une petite partie de votre écran et démarre quand l’interface de la Fosse apparaît.'],
            { steps: [
              ['Click {{auto.calibrate}} and bring the game to the front with the Pit interface visible. The picture is taken 5 seconds later.', 'Cliquez sur {{auto.calibrate}} et mettez le jeu au premier plan avec l’interface de la Fosse visible. L’image est prise 5 secondes plus tard.'],
              ['Draw a box around something that never changes, such as an icon or a label, not the digits. Click {{calib.use}}.', 'Tracez un cadre autour d’un élément qui ne change jamais, comme une icône ou un libellé, pas les chiffres. Cliquez sur {{calib.use}}.'],
              ['Turn on {{auto.title}}.', 'Activez {{auto.title}}.'],
            ] },
            { tip: ['It starts for no reason: raise {{auto.threshold}}. It never starts: lower it, or calibrate again. D4 Companion must not cover the watched area.', 'Il démarre sans raison : augmentez {{auto.threshold}}. Il ne démarre jamais : baissez-le, ou calibrez à nouveau. D4 Companion ne doit pas recouvrir la zone surveillée.'] },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ builds
    {
      id: 'builds', title: ['Uniques, builds and loot filters', 'Uniques, builds et filtres de butin'], items: [
        {
          id: 'uniques', go: 'uniques', q: ['Which boss drops a unique?', 'Quel boss donne un unique ?'],
          k: ['unique locator item farm mythic boss loot table where find drop duriel andariel belial', 'localisateur uniques objet farm mythique boss butin où trouver obtenir duriel andarielle bélial'],
          body: [
            { steps: [
              ['Open {{tab.tools}}, {{tab.uniques}}, and pick your class.', 'Ouvrez {{tab.tools}}, {{tab.uniques}}, et choisissez votre classe.'],
              ['Type part of the name in the search field. Each unique shows the bosses that drop it.', 'Tapez une partie du nom dans la recherche. Chaque unique montre les boss qui le donnent.'],
              ['Hover the unique for its stats, or the boss to see how to reach it.', 'Survolez l’unique pour voir ses statistiques, ou le boss pour savoir comment l’atteindre.'],
            ] },
            { img: 'uniques' },
            ['The stats come from Wowhead the first time, then stay on your PC. {{uq.bossOnly}} hides the uniques that no boss targets.', 'Les statistiques viennent de Wowhead la première fois, puis restent sur votre PC. {{uq.bossOnly}} masque les uniques qu’aucun boss ne cible.'],
          ],
        },
        {
          id: 'tiers', go: 'tiers', q: ['How do I see the best builds of the season?', 'Comment voir les meilleurs builds de la saison ?'],
          k: ['S tier list import build mobalytics d4builds icy veins maxroll favourite guide meta', 'tier S classement importer build mobalytics d4builds icy veins maxroll favori guide méta'],
          body: [
            ['{{tab.tiers}} gathers the S-tier builds of Mobalytics, D4Builds and Icy Veins. Choose a site and a class.', '{{tab.tiers}} réunit les builds de tier S de Mobalytics, D4Builds et Icy Veins. Choisissez un site et une classe.'],
            { img: 'tiers' },
            { list: [
              ['{{st.import}} shows its gear, stats, talisman and skills here.', '{{st.import}} montre ici son équipement, ses statistiques, son talisman et ses compétences.'],
              ['★ keeps it in {{st.favs}}, at the top.', '★ le garde dans {{st.favs}}, en haut.'],
              ['{{st.ref}}: see [[compare|how to compare]].', '{{st.ref}} : voyez [[compare|comment comparer]].'],
            ] },
            ['Maxroll and Infinity Builds do not let apps read their pages: buttons open them in your browser.', 'Maxroll et Infinity Builds ne laissent pas les applications lire leurs pages : des boutons les ouvrent dans votre navigateur.'],
          ],
        },
        {
          id: 'loot-make', go: 'loot', q: ['How do I make a loot filter and put it in the game?', 'Comment créer un filtre de butin et le mettre dans le jeu ?'],
          k: ['loot filter import code copy paste hide items highlight greater affix rules', 'filtre butin code importation copier coller masquer objets mettre en avant affixe supérieur règles'],
          body: [
            { steps: [
              ['Open {{tab.tools}}, {{tab.loot}}. Choose a class, what to highlight and what to hide.', 'Ouvrez {{tab.tools}}, {{tab.loot}}. Choisissez une classe, ce qu’il faut mettre en avant et ce qu’il faut masquer.'],
              ['{{lf.stats.add}} to highlight a piece with the stats you want. Example: gloves with at least 2 among Critical Strike Chance, Attack Speed and Intelligence.', '{{lf.stats.add}} pour mettre en avant une pièce avec les statistiques voulues. Exemple : des gants avec au moins 2 parmi chances de coup critique, vitesse d’attaque et Intelligence.'],
              ['Click {{lf.copy}}.', 'Cliquez sur {{lf.copy}}.'],
              ['In the game: Loot Filter, New Filter, Import Loot Filter, then paste.', 'En jeu : Filtre de butin, Nouveau filtre, Importer le filtre de butin, puis collez.'],
            ] },
            { img: 'loot' },
            { warn: ['This tool is experimental. The game accepts 25 rules at most, and a game patch can change the format of the code.', 'Cet outil est expérimental. Le jeu accepte 25 règles au plus, et un patch du jeu peut changer le format du code.'] },
          ],
        },
        {
          id: 'loot-build', go: 'loot', q: ['Is there a ready-made loot filter for my build?', 'Existe-t-il un filtre de butin tout prêt pour mon build ?'],
          k: ['loot filter build variant guide leveling endgame ready', 'filtre butin build variante guide montée niveau fin de jeu prêt'],
          body: [
            ['Under {{lf.builds.title}}, choose a class, then a build. You get one filter for each variant of the guide, for example leveling and endgame. Copy the code of the one you play. The filter made by the author of the guide is there too when it exists.', 'Sous {{lf.builds.title}}, choisissez une classe, puis un build. Vous obtenez un filtre par variante du guide, par exemple montée en niveau et fin de jeu. Copiez le code de celle que vous jouez. Le filtre fait par l’auteur du guide est là aussi quand il existe.'],
            { img: 'loot-build' },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ capture
    {
      id: 'capture', title: ['Capture your character', 'Capturer votre personnage'], items: [
        {
          id: 'cap-first', go: 'chars', q: ['How do I capture my character?', 'Comment capturer mon personnage ?'],
          k: ['new character page import screenshot picture photo F9 begin first C key stats name', 'nouveau personnage page importer capture écran image photo F9 commencer premier touche C statistiques nom'],
          body: [
            { steps: [
              ['Open {{tab.chars}} and click {{ch.new}}.', 'Ouvrez {{tab.chars}} et cliquez sur {{ch.new}}.'],
              ['In the game, open your character page (`C`). Your name and stats must be visible.', 'Dans le jeu, ouvrez votre page de personnage (`C`). Votre nom et vos statistiques doivent être visibles.'],
              ['Press `F9`: the picture is taken at once. Or click {{ch.charGo}} in the app and go back to the game within 5 seconds.', 'Appuyez sur `F9` : l’image est prise aussitôt. Ou cliquez sur {{ch.charGo}} dans l’application et revenez au jeu dans les 5 secondes.'],
              ['Check the name and the numbers, choose the class, then {{ch.saveNext}}.', 'Vérifiez le nom et les nombres, choisissez la classe, puis {{ch.saveNext}}.'],
            ] },
            { img: 'game-char', cap: ['The character page is on the right of the screen, with nothing over it (drawing).', 'La page de personnage est à droite de l’écran, sans rien par-dessus (dessin).'] },
            ['Next comes [[cap-gear|your gear]], piece by piece. You can stop and come back at any time.', 'Vient ensuite [[cap-gear|votre équipement]], pièce par pièce. Vous pouvez vous arrêter et revenir à tout moment.'],
          ],
        },
        {
          id: 'cap-gear', go: 'chars', q: ['How do I capture my gear?', 'Comment capturer mon équipement ?'],
          k: ['item piece helm gloves weapon ring amulet equipment stats affix F9 tooltip hover scroll', 'objet pièce heaume gants arme bague amulette équipement statistiques affixe F9 infobulle survoler défiler'],
          body: [
            { clip: 'gear', cap: ['A piece of gear, from the button to the stats that were read.', 'Une pièce d’équipement, du bouton aux statistiques lues.'] },
            { steps: [
              ['The app names the piece it wants, for example {{ch.s.gloves}}.', 'L’application nomme la pièce voulue, par exemple {{ch.s.gloves}}.'],
              ['In the game, on your character page, put the mouse on that piece until its details open.', 'Dans le jeu, sur votre page de personnage, placez la souris sur cette pièce jusqu’à ce que ses détails s’ouvrent.'],
              ['Keep the mouse there and press `F9`.', 'Gardez la souris dessus et appuyez sur `F9`.'],
              ['Compare what was read with the picture. {{ch.fix}} corrects a mistake; then confirm to go on to the next piece.', 'Comparez ce qui a été lu avec l’image. {{ch.fix}} corrige une erreur ; confirmez ensuite pour passer à la pièce suivante.'],
            ] },
            { img: 'game-item', cap: ['The details must be whole, with the mouse still on the piece (drawing).', 'Les détails doivent être entiers, avec la souris encore sur la pièce (dessin).'] },
            { list: [
              ['Details too long for the screen: scroll them with the mouse wheel, then {{ch.rest}}.', 'Détails trop longs pour l’écran : faites-les défiler avec la molette, puis {{ch.rest}}.'],
              ['★ marks a greater affix.', '★ indique un affixe supérieur.'],
              ['{{ch.skip}} leaves a slot empty. {{ch.view.continue}} takes you back to what is left.', '{{ch.skip}} laisse un emplacement vide. {{ch.view.continue}} vous ramène à ce qui reste.'],
            ] },
          ],
        },
        {
          id: 'cap-overlay', go: 'chars', q: ['How do I capture without leaving the game?', 'Comment capturer sans quitter le jeu ?'],
          k: ['capture overlay window above game always on top transparency size area frame adjust', 'superposition capture fenêtre au-dessus jeu transparence taille zone cadre ajuster'],
          body: [
            ['Use the {{ov.switch}}: a small window that stays above Diablo IV.', 'Utilisez la {{ov.switch}} : une petite fenêtre qui reste au-dessus de Diablo IV.'],
            { clip: 'overlay', cap: ['Choosing a piece in the overlay, then capturing the area.', 'Choix d’une pièce dans la superposition, puis capture de la zone.'] },
            { steps: [
              ['Open a character and turn on {{ov.switch}}.', 'Ouvrez un personnage et activez {{ov.switch}}.'],
              ['Choose {{ov.new}} for something missing, or {{ov.update}} to replace something, then what to capture.', 'Choisissez {{ov.new}} pour un élément manquant, ou {{ov.update}} pour en remplacer un, puis l’élément à capturer.'],
              ['Red lines show the area that will be read. {{ar.edit}} moves or resizes it, {{ar.done}} gives the mouse back to the game.', 'Des lignes rouges montrent la zone qui sera lue. {{ar.edit}} la déplace ou la redimensionne, {{ar.done}} rend la souris au jeu.'],
              ['Click {{ar.go}}. For gear and charms you have 3 seconds to put the mouse on the piece, or press `F9` to take the picture at once.', 'Cliquez sur {{ar.go}}. Pour l’équipement et les charmes, vous avez 3 secondes pour placer la souris sur la pièce, ou appuyez sur `F9` pour prendre l’image aussitôt.'],
            ] },
            { tip: ['Move the window by its title bar. Its size and transparency are at the bottom. Mistakes are corrected later, in {{tab.chars}}. The {{ov.tab.timers}} tab shows [[timer-overlay|your timers]].', 'Déplacez la fenêtre par sa barre de titre. Sa taille et sa transparence se règlent en bas. Les erreurs se corrigent plus tard, dans {{tab.chars}}. L’onglet {{ov.tab.timers}} montre [[timer-overlay|vos minuteurs]].'] },
          ],
        },
        {
          id: 'cap-skills', go: 'chars:skills', q: ['How do I capture my skill tree?', 'Comment capturer mon arbre de compétences ?'],
          k: ['skills points passive scroll top middle bottom three pictures zoom', 'compétences points passif défiler haut milieu bas trois images zoom'],
          body: [
            ['The tree is about three screens high, so it takes three pictures.', 'L’arbre fait environ trois écrans de haut : il faut trois images.'],
            { steps: [
              ['In the subtab {{cx.tab.skills}}, follow the card. In the game, open your skill tree, leave the zoom as it is and scroll to the top. Press `F9`.', 'Dans le sous-onglet {{cx.tab.skills}}, suivez la carte. Dans le jeu, ouvrez votre arbre de compétences, ne changez pas le zoom et remontez tout en haut. Appuyez sur `F9`.'],
              ['Scroll down until the last skills of the first picture are near the top, then capture again.', 'Descendez jusqu’à ce que les dernières compétences de la première image soient près du haut, puis capturez à nouveau.'],
              ['Scroll to the bottom and take the last picture.', 'Descendez tout en bas et prenez la dernière image.'],
            ] },
            { img: 'game-skills', cap: ['Three pictures that overlap a little (drawing).', 'Trois images qui se recouvrent un peu (dessin).'] },
            { tip: ['Keep the mouse away from the skills, so that no details window covers them. A skill drawn without its icon has not been captured yet.', 'Éloignez la souris des compétences, pour qu’aucune fenêtre de détails ne les recouvre. Une compétence dessinée sans son icône n’a pas encore été capturée.'] },
          ],
        },
        {
          id: 'cap-paragon', go: 'chars:paragon', q: ['How do I capture my Paragon boards and glyphs?', 'Comment capturer mes plateaux de Parangon et mes glyphes ?'],
          k: ['paragon board glyph level nodes rotate five centre socket', 'parangon plateau glyphe niveau nœuds pivoter cinq centrer châsse'],
          body: [
            { steps: [
              ['In the subtab {{cx.tab.paragon}}, start with the first board. In the game, centre it so that its four edges are visible.', 'Dans le sous-onglet {{cx.tab.paragon}}, commencez par le premier plateau. Dans le jeu, centrez-le pour que ses quatre bords soient visibles.'],
              ['Press `F9`. The board is recognised, turned and filled.', 'Appuyez sur `F9`. Le plateau est reconnu, pivoté et rempli.'],
              ['Choose the glyph and its level: the picture does not give them. Then go on to the next board, in the order you attached them.', 'Choisissez le glyphe et son niveau : l’image ne les donne pas. Passez ensuite au plateau suivant, dans l’ordre où vous les avez rattachés.'],
            ] },
            { img: 'game-board', cap: ['One board at a time, centred and whole (drawing).', 'Un plateau à la fois, centré et entier (dessin).'] },
            { img: 'paragon', cap: ['A board once it is captured. Click a node to correct it.', 'Un plateau une fois capturé. Cliquez un nœud pour le corriger.'] },
            ['When a glyph gains levels in the Pit, only change its level: no new capture is needed.', 'Quand un glyphe gagne des niveaux dans la Fosse, changez seulement son niveau : pas besoin de nouvelle capture.'],
          ],
        },
        {
          id: 'cap-talisman', go: 'chars:charms', q: ['How do I capture my talisman, seal and charms?', 'Comment capturer mon talisman, mon sceau et mes charmes ?'],
          k: ['talisman horadric seal charm set bonus picture', 'talisman sceau horadrique charme ensemble bonus image'],
          body: [
            { steps: [
              ['In the subtab {{cx.tab.charms}}, first capture the talisman page, with the mouse away from it.', 'Dans le sous-onglet {{cx.tab.charms}}, capturez d’abord la page du talisman, avec la souris à l’écart.'],
              ['Then put the mouse on the seal until its details open, and press `F9`.', 'Placez ensuite la souris sur le sceau jusqu’à ce que ses détails s’ouvrent, et appuyez sur `F9`.'],
              ['Do the same for each charm, in any order.', 'Faites de même pour chaque charme, dans n’importe quel ordre.'],
            ] },
            { tip: ['If a mark is on the wrong charm of the picture, capture that charm again: the mark goes where your mouse is.', 'Si un repère est sur le mauvais charme de l’image, capturez à nouveau ce charme : le repère se place où se trouve votre souris.'] },
          ],
        },
        {
          id: 'cap-mercs', go: 'chars:mercs', q: ['How do I add my mercenaries?', 'Comment ajouter mes mercenaires ?'],
          k: ['mercenary hired reinforcement trigger raheir subo varyana aldkin skill', 'mercenaire engagé renfort déclencheur raheir subo varyana aldkin compétence'],
          body: [
            ['In the subtab {{cx.tab.mercs}}, choose the {{cx.me.hired}} and the {{cx.me.second}}, then the skill of the reinforcement and what triggers it. Capture the tree of the hired mercenary, or click its four choices yourself. A reinforcement needs no tree.', 'Dans le sous-onglet {{cx.tab.mercs}}, choisissez le {{cx.me.hired}} et le {{cx.me.second}}, puis la compétence du renfort et ce qui la déclenche. Capturez l’arbre du mercenaire engagé, ou cliquez vous-même ses quatre choix. Un renfort n’a pas besoin d’arbre.'],
            { img: 'mercs' },
          ],
        },
        {
          id: 'cap-season', go: 'chars:season', q: ['How do I capture the seasonal board?', 'Comment capturer le tableau saisonnier ?'],
          k: ['season board tyrael gambit seasonal nodes', 'saison tableau stratagème tyraël saisonnier nœuds'],
          body: [
            ['Open the seasonal board in the game, then capture it from the subtab {{cx.tab.season}}. You can also click the nodes by hand. When a new season starts, an update of the app brings its board and the old choices no longer count.', 'Ouvrez le tableau saisonnier dans le jeu, puis capturez-le depuis le sous-onglet {{cx.tab.season}}. Vous pouvez aussi cliquer les nœuds à la main. Quand une nouvelle saison commence, une mise à jour de l’application apporte son tableau et les anciens choix ne comptent plus.'],
          ],
        },
        {
          id: 'cap-stats', go: 'chars', q: ['How do I capture the in-game stats?', 'Comment capturer les statistiques en jeu ?'],
          k: ['stats list core armor resistances offensive defensive utility scroll materials report', 'statistiques liste caractéristiques armure résistances offensif défensif utilitaire défiler rapport'],
          body: [
            ['This is the long list of numbers the game shows beside your character page. It is the most exact source for your results.', 'C’est la longue liste de nombres que le jeu affiche à côté de votre page de personnage. C’est la source la plus exacte pour vos résultats.'],
            { steps: [
              ['In {{tab.chars}}, under {{ss.title}}, click {{ss.go}} (or {{ss.rest}} if you have already begun).', 'Dans {{tab.chars}}, sous {{ss.title}}, cliquez sur {{ss.go}} (ou {{ss.rest}} si vous avez déjà commencé).'],
              ['In the game, open your character page, then its list of stats. Press `F9`.', 'Dans le jeu, ouvrez votre page de personnage, puis sa liste de statistiques. Appuyez sur `F9`.'],
              ['Scroll the list down and start again until you reach the bottom. Four or five pictures are enough.', 'Faites défiler la liste vers le bas et recommencez jusqu’en bas. Quatre ou cinq images suffisent.'],
            ] },
            { img: 'game-stats', cap: ['Faded lines at the top and bottom are left out: the next picture gives them (drawing).', 'Les lignes estompées en haut et en bas sont ignorées : l’image suivante les donne (dessin).'] },
            { img: 'stats-report', cap: ['The report, section by section.', 'Le rapport, section par section.'] },
          ],
        },
        {
          id: 'cap-fix', go: 'chars', q: ['A capture failed or was misread: what can I do?', 'Une capture a échoué ou a été mal lue : que faire ?'],
          k: ['F9 error wrong number not found problem failed OCR correct edit nothing recognised', 'F9 erreur mauvais nombre introuvable problème échec corriger modifier rien reconnu'],
          body: [
            { list: [
              ['Check [[gamemode|the display mode of the game]]: windowed or borderless windowed.', 'Vérifiez [[gamemode|le mode d’affichage du jeu]] : fenêtré ou fenêtré sans bordure.'],
              ['Leave nothing over the page: no other window, no details of another item.', 'Ne laissez rien par-dessus la page : ni autre fenêtre, ni détails d’un autre objet.'],
              ['For gear, keep the mouse on the piece until the picture is taken.', 'Pour l’équipement, gardez la souris sur la pièce jusqu’à la prise de l’image.'],
              ['For trees, use the normal zoom of the game.', 'Pour les arbres, utilisez le zoom normal du jeu.'],
              ['`F9` does nothing: another program may use it. Use the button of the app instead.', '`F9` ne fait rien : un autre programme l’utilise peut-être. Utilisez plutôt le bouton de l’application.'],
            ] },
            ['One wrong number is quicker to correct by hand: {{ch.fix}} on a piece, {{ch.view.editChar}} for the name and main stats, a click on a node in the trees and boards.', 'Un seul nombre faux se corrige plus vite à la main : {{ch.fix}} sur une pièce, {{ch.view.editChar}} pour le nom et les caractéristiques, un clic sur un nœud dans les arbres et les plateaux.'],
            { tip: ['Reading was tried mostly with the English game. With the game in French, check the results more closely.', 'La lecture a surtout été essayée avec le jeu en anglais. Avec le jeu en français, vérifiez les résultats de plus près.'] },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ character
    {
      id: 'character', title: ['Use your character', 'Utiliser votre personnage'], items: [
        {
          id: 'char-view', go: 'chars', q: ['What does the Characters tab show?', 'Que montre l’onglet Personnages ?'],
          k: ['character view recap gear totals hover list open delete subtabs', 'personnage vue récapitulatif équipement totaux survoler liste ouvrir supprimer sous-onglets'],
          body: [
            { img: 'character', cap: ['An invented character. Hover a piece to see its stats, click it to correct them.', 'Un personnage inventé. Survolez une pièce pour voir ses statistiques, cliquez dessus pour les corriger.'] },
            ['The subtabs hold the other parts of the character. The small number on each one tells how much has been captured, ✓ means everything. {{ch.recap}} adds up what your gear gives.', 'Les sous-onglets contiennent les autres parties du personnage. Le petit nombre sur chacun indique ce qui est capturé, ✓ signifie tout. {{ch.recap}} additionne ce que donne votre équipement.'],
          ],
        },
        {
          id: 'char-class', go: 'chars', q: ['How do I change the class or the level?', 'Comment changer la classe ou le niveau ?'],
          k: ['class level 70 leveling under paragon switch', 'classe niveau 70 montée parangon changer'],
          body: [
            ['Both are under the name of the character. The skills, boards, charms and guides follow the class; what you captured for another class comes back if you choose it again.', 'Les deux sont sous le nom du personnage. Les compétences, les plateaux, les charmes et les guides suivent la classe ; ce que vous avez capturé pour une autre classe revient si vous la choisissez à nouveau.'],
            ['Below level 70, {{cx.tab.global}} counts only your gear and your skill tree.', 'Avant le niveau 70, {{cx.tab.global}} ne compte que votre équipement et votre arbre de compétences.'],
          ],
        },
        {
          id: 'char-trees', go: 'chars:paragon', q: ['How do I get the full interactive trees?', 'Comment obtenir les arbres interactifs complets ?'],
          k: ['generate paragon tree skill tree simulator zoom move turn board undo points edit plan', 'générer arbre parangon arbre compétences simulateur zoom déplacer pivoter plateau annuler points modifier'],
          body: [
            ['Once your 5 boards are captured, click {{cx.pt.go}}. Once the 3 parts of your skill tree are, click {{cx.st.go}}.', 'Une fois vos 5 plateaux capturés, cliquez sur {{cx.pt.go}}. Une fois les 3 parties de votre arbre de compétences capturées, cliquez sur {{cx.st.go}}.'],
            { clip: 'paragon-tree', cap: ['Moving around the Paragon tree and buying a node.', 'Se déplacer dans l’arbre de Parangon et acheter un nœud.'] },
            { list: [
              ['Paragon: click a node to buy it with the way to it, click again to take it off. Select a board to turn or move it.', 'Parangon : cliquez un nœud pour l’acheter avec le chemin qui y mène, cliquez à nouveau pour le retirer. Sélectionnez un plateau pour le pivoter ou le déplacer.'],
              ['Skills: click adds a point, right-click removes one.', 'Compétences : un clic ajoute un point, un clic droit en retire un.'],
              ['Drag to move around, use the wheel to zoom. {{cx.pt.undo}} (↶) takes back your last change, {{cx.pt.capture}} brings back the captured points.', 'Glissez pour vous déplacer, utilisez la molette pour zoomer. {{cx.pt.undo}} (↶) revient sur votre dernier changement, {{cx.pt.capture}} rétablit les points capturés.'],
            ] },
            { img: 'skilltree', cap: ['In yours, captured skills show their icons.', 'Dans le vôtre, les compétences capturées montrent leurs icônes.'] },
          ],
        },
        {
          id: 'char-talisman', go: 'chars:charms', q: ['How do I try other charms and set bonuses?', 'Comment essayer d’autres charmes et bonus d’ensemble ?'],
          k: ['talisman simulator swap charm seal set bonus pieces', 'simulateur talisman échanger charme sceau bonus ensemble pièces'],
          body: [
            ['Click {{cx.ts.go}}. In the simulator, click a place to choose its seal or charm, right-click to empty it. Active set bonuses light up, with the pieces your jewelry adds.', 'Cliquez sur {{cx.ts.go}}. Dans le simulateur, cliquez un emplacement pour choisir son sceau ou son charme, clic droit pour le vider. Les bonus d’ensemble actifs s’allument, avec les pièces ajoutées par vos bijoux.'],
            { img: 'talisman' },
          ],
        },
        {
          id: 'char-export', go: 'chars', q: ['How do I export my character to a website?', 'Comment exporter mon personnage vers un site ?'],
          k: ['export maxroll d4builds mobalytics damage calculator auscraft download planner', 'exporter maxroll d4builds mobalytics calculateur dégâts auscraft télécharger planificateur'],
          body: [
            ['At the bottom of {{tab.chars}}, under {{ch.exp}}, pick a site. The file goes to your Downloads folder and the site opens.', 'En bas de {{tab.chars}}, sous {{ch.exp}}, choisissez un site. Le fichier va dans votre dossier Téléchargements et le site s’ouvre.'],
            { img: 'export' },
            { warn: ['On D4 Companion (web), importing replaces the characters already saved on that site.', 'Sur D4 Companion (web), l’importation remplace les personnages déjà enregistrés sur ce site.'] },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ global stats
    {
      id: 'global', title: ['Global Stats and improvement', 'Statistiques globales et progression'], items: [
        {
          id: 'gs-read', go: 'chars:global', q: ['How do I read Global Stats?', 'Comment lire les Statistiques globales ?'],
          k: ['total multiplier weight share armor life damage sum missing', 'total multiplicateur poids part armure vie dégâts somme manquant'],
          body: [
            ['{{cx.tab.global}} adds up everything captured in the other subtabs. {{cx.we.title}} shows how much your gear, skills, Paragon, talisman, mercenary and season each bring.', '{{cx.tab.global}} additionne tout ce qui a été capturé dans les autres sous-onglets. {{cx.we.title}} montre ce qu’apportent votre équipement, vos compétences, votre Parangon, votre talisman, votre mercenaire et la saison.'],
            { img: 'global' },
            ['Choose your {{cx.we.skill}} and switch off what your attack doesn’t use under {{cx.we.when}}: the figures follow. What is not captured is missing from the totals.', 'Choisissez votre {{cx.we.skill}} et désactivez ce que votre attaque n’utilise pas sous {{cx.we.when}} : les chiffres suivent. Ce qui n’est pas capturé manque dans les totaux.'],
          ],
        },
        {
          id: 'gs-damage', go: 'chars:global', q: ['How does the damage simulation work?', 'Comment marche la simulation de dégâts ?'],
          k: ['dps damage lowest average highest critical vulnerable calculator hit', 'dps dégâts minimum moyenne maximum critique vulnérable calculateur coup'],
          body: [
            ['{{cx.dm.title}} works out one attack of your main skill:', '{{cx.dm.title}} calcule une attaque de votre compétence principale :'],
            { list: [
              ['{{cx.dm.low}}: no Critical Strike, target not Vulnerable, no condition met.', '{{cx.dm.low}} : sans coup critique, cible non vulnérable, aucune condition remplie.'],
              ['{{cx.dm.avg}}: Critical Strikes at your own rate.', '{{cx.dm.avg}} : coups critiques selon vos chances.'],
              ['{{cx.dm.high}}: Critical Strike on a Vulnerable target, every condition met.', '{{cx.dm.high}} : coup critique sur une cible vulnérable, toutes les conditions remplies.'],
            ] },
            { img: 'damage' },
            { warn: ['It is an estimate for one hit on one target. Attack Speed and the defenses of the enemy are not counted. Use it to compare two choices, not to predict the number on screen.', 'C’est une estimation pour un coup sur une cible. La vitesse d’attaque et les défenses de l’adversaire ne sont pas comptées. Servez-vous-en pour comparer deux choix, pas pour prédire le nombre à l’écran.'] },
          ],
        },
        {
          id: 'gs-fight', go: 'chars:global', q: ['How do I measure my real damage from a video?', 'Comment mesurer mes vrais dégâts avec une vidéo ?'],
          k: ['video record fight training dummy numbers boss life bar dps measured catcher meter', 'compteur vidéo enregistrer combat mannequin entraînement nombres barre vie boss mesurer'],
          body: [
            ['{{fi.title}}, in {{cx.tab.global}}, reads a video of a fight that you recorded:', '{{fi.title}}, dans {{cx.tab.global}}, lit une vidéo de combat que vous avez enregistrée :'],
            { steps: [
              ['{{fi.how1}}', '{{fi.how1}}'],
              ['{{fi.how2}}', '{{fi.how2}}'],
              ['{{fi.how3}}', '{{fi.how3}}'],
              ['Click {{fi.pick}} and wait: reading takes about as long as the video lasts.', 'Cliquez sur {{fi.pick}} et patientez : la lecture prend à peu près la durée de la vidéo.'],
            ] },
            ['The game never writes the total. The app finds it with the boss’s life bar: if a hit of 10.0T takes 11% of the bar, the boss has about 90T, and the rest of the bar gives the damage of every hit, also the ones whose number is hidden.', 'Le jeu n’écrit jamais le total. L’application le trouve avec la barre de vie du boss : si un coup de 10.0T enlève 11 % de la barre, le boss a environ 90T de vie, et le reste de la barre donne les dégâts de tous les coups, même ceux dont le nombre est caché.'],
            { tip: ['Compare two videos made with the same dummy and the same difficulty. If the bar empties too fast, raise the difficulty.', 'Comparez deux vidéos faites avec le même mannequin et la même difficulté. Si la barre se vide trop vite, augmentez la difficulté.'] },
            { warn: ['The total is an estimate, often within 10%. Your mercenaries are counted in it. The video stays on your PC and is not copied.', 'Le total est une estimation, souvent à 10 % près. Vos mercenaires y sont comptés. La vidéo reste sur votre PC et n’est pas copiée.'] },
          ],
        },
        {
          id: 'compare', go: 'chars:global', q: ['How do I compare my character with a guide?', 'Comment comparer mon personnage avec un guide ?'],
          k: ['reference build compare score rank difference mobalytics d4builds icy veins', 'build référence comparer score rang différence mobalytics d4builds icy veins'],
          body: [
            { steps: [
              ['In {{tab.tiers}}, tick {{st.ref}} on a build of your class. There is one per class.', 'Dans {{tab.tiers}}, cochez {{st.ref}} sur un build de votre classe. Il y en a un par classe.'],
              ['In {{cx.tab.global}}, click {{cx.cp.go}}. Reading the guide can take up to two minutes.', 'Dans {{cx.tab.global}}, cliquez sur {{cx.cp.go}}. La lecture du guide peut prendre jusqu’à deux minutes.'],
              ['Choose the variant you play. You get a score, a rank and every difference; click a part to see its details.', 'Choisissez la variante que vous jouez. Vous obtenez un score, un rang et chaque différence ; cliquez sur une partie pour voir le détail.'],
            ] },
            { img: 'compare' },
            ['Nothing about your character is sent to the site.', 'Rien de votre personnage n’est envoyé au site.'],
          ],
        },
        {
          id: 'report', go: 'chars:global', q: ['What should I improve first?', 'Que faut-il améliorer en premier ?'],
          k: ['improvement report upgrade priority better change advice', 'rapport amélioration progresser priorité meilleur changer conseil'],
          body: [
            ['After [[compare|a comparison]], click {{cx.rp.go}}. The changes are listed from the most to the least important, with the estimated change in damage and the points each one adds to your score.', 'Après [[compare|une comparaison]], cliquez sur {{cx.rp.go}}. Les changements sont classés du plus important au moins important, avec l’effet estimé sur les dégâts et les points que chacun ajoute à votre score.'],
            { img: 'report' },
          ],
        },
        {
          id: 'ponderated', go: 'chars:global', q: ['What are the Ponderated stats?', 'Que sont les Statistiques pondérées ?'],
          k: ['generate with captured stats correct difference game values flag', 'générer statistiques capturées corriger différence valeurs jeu signaler'],
          body: [
            ['They are the results of the app corrected with the numbers of the game. [[cap-stats|Capture the in-game stats]], then click {{sw.go}} in {{cx.tab.global}}. Every difference is flagged, with its likely reason when you hover it.', 'Ce sont les résultats de l’application corrigés avec les nombres du jeu. [[cap-stats|Capturez les statistiques en jeu]], puis cliquez sur {{sw.go}} dans {{cx.tab.global}}. Chaque différence est signalée, avec sa raison probable quand vous la survolez.'],
            { img: 'ponderated' },
            ['A higher value in the game often means that something is not captured yet.', 'Une valeur plus élevée en jeu signifie souvent qu’un élément n’est pas encore capturé.'],
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ settings
    {
      id: 'settings', title: ['Settings and updates', 'Paramètres et mises à jour'], items: [
        {
          id: 'set-look', go: 'settings', q: ['How do I change the language or the colours?', 'Comment changer la langue ou les couleurs ?'],
          k: ['language french english dark light mode theme appearance 12-hour clock sound volume', 'langue français anglais mode sombre clair thème apparence horloge 12 heures son volume'],
          body: [
            ['Click the gear at the top right. {{set.language}} and {{set.theme}} are under {{set.general}}, and change at once.', 'Cliquez sur l’engrenage en haut à droite. {{set.language}} et {{set.theme}} sont sous {{set.general}}, et changent aussitôt.'],
            { img: 'settings' },
            { list: [
              ['{{set.top}}: the window stays above the game.', '{{set.top}} : la fenêtre reste au-dessus du jeu.'],
              ['{{set.tray}}: the app goes on working near the clock of Windows. Click its icon to bring it back.', '{{set.tray}} : l’application continue près de l’horloge de Windows. Cliquez sur son icône pour la rouvrir.'],
            ] },
          ],
        },
        {
          id: 'set-refresh', go: 'settings', q: ['How do I refresh the builds and patch notes?', 'Comment actualiser les builds et les notes de patch ?'],
          k: ['website data update old outdated tier list drops new patch', 'données des sites mettre à jour ancien dépassé classement butins nouveau patch'],
          body: [
            ['In Settings, {{ref.title}}, click {{ref.button}}. It takes a few minutes and you can keep using the app. Your characters, favourites and settings are not changed.', 'Dans les Paramètres, {{ref.title}}, cliquez sur {{ref.button}}. Cela prend quelques minutes et vous pouvez continuer à utiliser l’application. Vos personnages, vos favoris et vos paramètres ne changent pas.'],
            { img: 'refresh' },
            ['{{ref.reset}} brings back what the app came with. Skill trees and Paragon boards only change with a new version of the app.', '{{ref.reset}} rétablit ce qui était fourni avec l’application. Les arbres de compétences et les plateaux de Parangon ne changent qu’avec une nouvelle version de l’application.'],
          ],
        },
        {
          id: 'set-update', go: 'settings', q: ['How do I update the app?', 'Comment mettre à jour l’application ?'],
          k: ['new version install download release portable installer', 'nouvelle version installer télécharger portable installateur'],
          body: [
            ['In Settings, {{upd.title}}, click {{upd.check}}, then {{upd.install}}. The installed version updates itself and opens again. The portable version opens the download page.', 'Dans les Paramètres, {{upd.title}}, cliquez sur {{upd.check}}, puis {{upd.install}}. La version installée se met à jour et se rouvre. La version portable ouvre la page de téléchargement.'],
          ],
        },
        {
          id: 'lag', go: 'chars', q: ['The game is slower with the app open', 'Le jeu ralentit quand l’application est ouverte'],
          k: ['lag fps performance stutter slow overlay freeze', 'lag fps performances saccades lent ralentissement superposition gel'],
          body: [
            { list: [
              ['Fold or close the {{ov.switch}} when you are not capturing.', 'Repliez ou fermez la {{ov.switch}} quand vous ne capturez pas.'],
              ['Set its {{ov.clear}} to 0.', 'Mettez sa {{ov.clear}} à 0.'],
              ['Turn off {{set.top}} in Settings.', 'Désactivez {{set.top}} dans les Paramètres.'],
              ['Turn off {{auto.title}} in {{tab.pit}} when you are not in the Pit.', 'Désactivez {{auto.title}} dans {{tab.pit}} quand vous n’êtes pas dans la Fosse.'],
            ] },
          ],
        },
      ],
    },
    // ------------------------------------------------------------------------------------------------ patch notes
    {
      id: 'patch', title: ['Patch notes', 'Notes de patch'], items: [
        {
          id: 'patch-read', go: 'naner', q: ['Where can I read what the last patch changed?', 'Où lire ce que le dernier patch a changé ?'],
          k: ['patch notes nanerization buff nerf rework fix class crafting', 'notes de patch nanérisation hausse baisse refonte correctif classe artisanat'],
          body: [
            ['{{tab.naner}} sums up the latest patch in plain words. Choose your class to see only its changes: {{pn.kind.buff}}, {{pn.kind.nerf}}, {{pn.kind.rework}} or {{pn.kind.fix}}. Crafting changes come next, and a button opens the official notes.', '{{tab.naner}} résume le dernier patch en langage simple. Choisissez votre classe pour voir seulement ses changements : {{pn.kind.buff}}, {{pn.kind.nerf}}, {{pn.kind.rework}} ou {{pn.kind.fix}}. Les changements d’artisanat viennent ensuite, et un bouton ouvre les notes officielles.'],
            { img: 'patch' },
            ['An easter egg hides in this tab. The release notes of each version tell how to find it.', 'Un easter egg se cache dans cet onglet. Les notes de chaque version disent comment le trouver.'],
          ],
        },
      ],
    },
  ];

  /** Shown in the help box before anything is typed. */
  const POPULAR = ['cap-first', 'cap-gear', 'cap-overlay', 'events-alert', 'compare', 'loot-make', 'uniques', 'gamemode'];

  const ITEMS = CHAPTERS.flatMap((c) => c.items.map((it) => ({ ...it, chapter: c })));
  const byId = (id) => ITEMS.find((it) => it.id === id) || null;

  /** Every text pair of an item's body, in order. */
  const texts = (it) => it.body.flatMap((b) => (Array.isArray(b) ? [b] : [...(b.steps || []), ...(b.list || []), ...['tip', 'warn', 'cap'].filter((k) => b[k]).map((k) => b[k])]));
  /** A text without its marks. label(key) gives the app's label. */
  const plain = (s, label) => s.replace(/\{\{([\w.]+)\}\}/g, (_m, k) => label(k)).replace(/\[\[[\w-]+\|([^\]]+)\]\]/g, '$1').replace(/\*\*|`/g, '');

  return { CHAPTERS, ITEMS, POPULAR, byId, texts, plain };
});
