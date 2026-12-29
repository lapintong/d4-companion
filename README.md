<p align="center"><img src="build/icon.png" width="96" alt=""></p>

<h1 align="center">D4 Companion</h1>

<p align="center">
  A Windows companion app for Diablo IV: event timers, Pit stopwatch, uniques, builds and loot filters.<br>
  <em>Une application Windows pour Diablo IV : minuteurs d'événements, chrono de la Fosse, uniques, builds et filtres de butin.</em>
</p>

<p align="center">
  <a href="https://github.com/lapintong/d4-companion/releases/latest"><b>Download / Télécharger</b></a> ·
  <a href="#english">English</a> ·
  <a href="#français">Français</a>
</p>

<p align="center">
  <img src="https://img.shields.io/github/downloads/lapintong/d4-companion/easter-egg-unlocked.txt?displayAssetName=false&amp;label=easter%20egg%20unlocked%20%2F%20d%C3%A9bloqu%C3%A9&amp;color=b678ff" alt="Easter egg unlocks / Déblocages de l'easter egg">
</p>

## English

Website: [mylinuxbox.eu](https://mylinuxbox.eu/d4-companion.html)

![Events calendar tab with the World Boss, Legion and Helltide countdowns](docs/images/en-events.png)

### Install

Get the latest version from the [Releases page](https://github.com/lapintong/d4-companion/releases/latest):

- **Installer**: `D4-Companion-Setup-x.y.z.exe`
- **Portable**: `D4-Companion-x.y.z-win-x64.zip`. Unzip it and run `D4 Companion.exe`.

Windows may show a SmartScreen warning because the app is not code-signed.

After that, the app tells you when a new version is out. With the installer version, **Settings > Updates > Update now**
installs it for you. With the portable version, it opens the download page.

### What it does

- **Events calendar**: a countdown to the end of the season (estimated until Blizzard announces the date), and live countdowns for World Boss, Helltide (base game and Nahantu / Skovos) and Legion, in your local time.
  Click the bell on a card to be warned 1 to 60 minutes before. Alerts keep working when the app is hidden in the tray.
  Turn on **Move the boxes** at the top right to put the boxes in your own order.
- **Help box and user manual**: type a question in the top bar (or press F1) and the answer comes from the manual, with pictures and
  short videos. The whole manual is in Settings. It works offline.
- **Hot News**: Diablo IV videos of the last 6 days from the main YouTube channels in English and French, with a clickable
  picture and a summary taken from the author's description. Filter and sort them by class and category (bugs and exploits, farming, builds, news).
  Test realm videos are left out. Add your own channels with their @name or a link, and turn on **Move the boxes** to arrange the page. When Blizzard has announced Twitch Drops that are still running, they show at the top.
- **Custom time trackers**: a vendor timer that reads the restock countdown from the vendor's shop on your screen, or your
  own timer with a name and a duration. Both can repeat.
- **Toolbox**: move the mouse over this tab to open the Pit Timer, Unique Locator, Season Tiers S or Loot Filter Generator.
- **Pit Timer**: a stopwatch with hotkeys that work in the game (F6 start / pause, F7 stop, F8 reset) and a history of
  your runs. It can also [start by itself](#start-the-pit-stopwatch-automatically) (experimental).
- **Unique Locator**: pick your class to see every unique it can wear and which boss drops it. Hover a unique to see its stats.
- **Season Tiers S**: the Season 16 S-tier builds from Mobalytics, D4Builds and Icy Veins, with video and guide links.
  Import a build to see its gear, stats, talisman and skills in the app, and keep your favourites at the top.
- **Loot Filter Generator** (experimental): make a loot filter, or take a ready one for an S-tier build, then paste its
  import code in the game.
- **Characters**: capture your character from the game with screenshots, one subtab at a time:
  your page and gear, your skill tree, your five Paragon boards and their glyphs, your talisman (picture, seal and charms), your mercenaries and
  the seasonal board. Each subtab has a simulator you can correct by hand and a recap of its stats. **Global Stats** adds
  everything together and compares your character with the reference build you ticked in Season Tiers S: gear, skill tree, Paragon,
  glyphs, talisman, mercenaries and seasonal bonus. Each difference is flagged, and the **improvement report** lists what to change first. Your gear can be exported to D4 Companion (web), D4
  Damage Calc or AusCraft Theorycraft.
- **Paragon boards and glyphs**: each board is turned and filled from its screenshot and can only be used once. Choose the glyph in the
  board and change its level at any time. Global Stats shows how much gear, skills, Paragon, talisman, mercenary and season each weigh.
- **Full Paragon tree and skill tree**: once your 5 boards, or the 3 parts of your skill tree, are captured, a button puts them together
  into one interactive tree. Zoom, move around, add or remove points, turn or move boards, undo: the recap and Global Stats follow.
- **Talisman simulator**: a button turns your captured seal and charms into an interactive talisman. Swap charms, see which set bonuses are active,
  and Global Stats counts them, with the pieces added by Horadric jewelry and the effect of your seal.
- **Your class everywhere**: choose the character's class under its name; skills, Paragon boards, charms and guides adapt to it.
- **Your two mercenaries**: choose the hired mercenary and the reinforcement, the reinforcement's skill and what calls it. A button turns
  their trees into interactive ones, and Global Stats counts what both really give you.
- **Damage simulation**: in Global Stats, the lowest, average and highest damage of your main skill, with what Vulnerable, Critical
  Strikes, damage over time and each kind of bonus add.
- **Damage measured in the game**: record a fight on the training dummy and give the video to the app. It reads the damage numbers and the
  boss's life bar, then shows your real damage per second, total damage and biggest hits.
- **Character level**: 70 by default, editable under the character's name. Below 70, Global Stats and the damage simulation count only your
  gear and your skill tree.
- **In-game stats**: capture the game's own list of stats (core, armor and resistances, offensive, defensive, utility) and read it as a
  report. In Global Stats, "Generate with captured stats" corrects the results with it and flags every difference.
- **Drawn like in the game**: the skill tree, Paragon boards, mercenaries and seasonal board look as they do in Diablo IV. The icons
  come from your own screenshots, so a skill without its icon has not been captured yet. Every screenshot is kept, and each
  subtab shows what is done, what is missing and what to capture next.
- **Capture overlay**: a small window that stays above Diablo IV, switched on in each character. Pick a new capture or an
  update (a piece of gear, a charm, the skill tree, a Paragon board, a mercenary...), adjust the frame on the screen, then Capture
  or Cancel. A second tab shows the timers of the Events calendar, yours included. Its size and transparency can be changed. The game must be in windowed or borderless windowed mode.
- **Patch notes Nanerization**: the latest patch (3.3.1) in plain words, by class. An easter egg hides there: the release notes say how to
  unlock it. The first unlock on a PC adds one to the anonymous counter at the top of this page.
- **Website data refresh**: **Settings > Website data** reads the latest S-tier builds, boss drops and official patch notes again, without
  waiting for a new version. Your characters, favourites and settings are never changed, and one click brings back the data the app came with.

The app is in English and French (**Settings > General > Language**), in dark or light mode (**Settings > General >
Appearance**). It has been tried mostly with the English game client,
so reading the screen may be less reliable with the game in French.

![Season Tiers S with the list of S-tier builds](docs/images/en-tiers.png)

![Loot Filter Generator with its options and import code](docs/images/en-loot.png)

### Start the Pit stopwatch automatically

The app can watch a small area of your screen and start the stopwatch when the Pit HUD appears.

1. In **Toolbox > Pit Timer**, click **Calibrate…**, then bring Diablo IV to the front with the Pit HUD visible. The screenshot
   is taken 5 seconds later.
2. Draw a box around something that looks the same at the start of every Pit, such as an icon or a label. Avoid the
   changing digits.
3. Turn **Auto-start** on. If it starts too easily or not at all, adjust the sensitivity threshold.

The game must be in borderless / windowed-fullscreen mode on your main monitor, and D4 Companion must not cover the watched area.

### Where the times come from

Times are calculated on your PC from rules worked out by the community (RadMage tracker, Season 16):

| Event | Rule |
|---|---|
| World Boss | every 3 h 30 min |
| Helltide (base game) | every hour, active 55 min |
| Helltide (Nahantu / Skovos) | every 2 hours at :30, active 55 min *(estimated)* |
| Legion | every 25 min |

The app does not predict which boss or which zone. If a timer is off in your game, shift it in
**Settings > Timer calibration**.

### Your data

Settings, run history and characters stay on your PC, in `%APPDATA%\D4 Companion`. Screenshots are read on your PC.
The app goes online to check for updates on GitHub, to download unique stats from Wowhead, to read the reference websites when you ask for
a refresh, to read YouTube's channel feeds and Blizzard's news when you open Hot News, and when you open a link or export a character.

## Français

Site web : [mylinuxbox.eu](https://mylinuxbox.eu/d4-companion.html)

![Onglet Calendrier des événements avec les comptes à rebours du Boss mondial, de la Légion et des Marées infernales](docs/images/fr-events.png)

### Installation

Téléchargez la dernière version sur la [page des versions](https://github.com/lapintong/d4-companion/releases/latest) :

- **Installateur** : `D4-Companion-Setup-x.y.z.exe`
- **Version portable** : `D4-Companion-x.y.z-win-x64.zip`. Décompressez-la, puis lancez `D4 Companion.exe`.

Windows peut afficher un avertissement SmartScreen, car l'application n'est pas signée.

Ensuite, l'application vous prévient quand une nouvelle version est disponible. Avec la version installée,
**Paramètres > Mises à jour > Mettre à jour** s'occupe de tout. Avec la version portable, la page de téléchargement s'ouvre.

### Fonctionnalités

- **Calendrier des événements** : un compte à rebours jusqu'à la fin de la saison (estimé tant que Blizzard n'a pas annoncé la date), et les comptes à rebours du Boss mondial, des Marées infernales (jeu de base et Nahantu / Skovos) et de
  l'Événement de Légion, à votre heure locale. Cliquez sur la cloche d'une carte pour être prévenu de 1 à 60 minutes avant.
  Les alertes continuent quand l'application est réduite dans la zone de notification.
  Activez **Déplacer les cadres** en haut à droite pour ranger les cadres dans l'ordre de votre choix.
- **Aide et manuel d'utilisation** : tapez une question dans la barre du haut (ou appuyez sur F1), la réponse vient du manuel, avec des
  images et de courtes vidéos. Le manuel complet est dans les Paramètres. Il fonctionne hors ligne.
- **À la une** : les vidéos Diablo IV des 6 derniers jours des principales chaînes YouTube en anglais et en français, avec une image
  cliquable et un résumé tiré de la description de l'auteur. Filtrez-les et triez-les par classe et par catégorie (bugs et exploits, farm, builds,
  actus). Les vidéos sur le royaume public de test sont écartées. Ajoutez vos propres chaînes avec leur @nom ou un lien, et activez **Déplacer les cadres** pour organiser la page. Quand des drops Twitch annoncés par Blizzard sont en cours, ils s'affichent en haut.
- **Minuteurs personnalisés** : un minuteur de marchand qui lit à l'écran le délai avant le réapprovisionnement de sa
  boutique, ou votre propre minuteur avec un nom et une durée. Les deux peuvent se répéter.
- **Boîte à outils** : passez la souris sur cet onglet pour ouvrir Chrono Fosse, Localisateur d'uniques, Tiers S de la saison ou
  Générateur de filtre de butin.
- **Chrono Fosse** : un chronomètre avec des raccourcis utilisables en jeu (F6 démarrer / pause, F7 arrêter,
  F8 réinitialiser) et l'historique de vos courses. Il peut aussi
  [démarrer tout seul](#démarrer-le-chrono-de-la-fosse-automatiquement) (expérimental).
- **Localisateur d'uniques** : choisissez votre classe pour voir tous les objets uniques qu'elle peut porter et le boss qui
  les donne. Survolez un unique pour voir ses statistiques.
- **Tiers S de la saison** : les builds de tier S de la saison 16 sur Mobalytics, D4Builds et Icy Veins, avec liens vidéo et
  guide. Importez un build pour voir son équipement, ses statistiques, son talisman et ses compétences dans l'application, et
  gardez vos favoris en haut de la liste.
- **Générateur de filtre de butin** (expérimental) : créez un filtre de butin, ou prenez-en un tout prêt pour un build de
  tier S, puis collez son code d'importation dans le jeu.
- **Personnages** : capturez votre personnage depuis le jeu avec des captures d'écran, un sous-onglet à la fois : votre page
  et votre équipement, votre arbre de compétences, vos cinq plateaux de Parangon et leurs glyphes, votre talisman (image, sceau et charmes),
  vos mercenaires et le tableau saisonnier. Chaque sous-onglet a un simulateur que vous pouvez corriger à la main et un
  récapitulatif de ses statistiques. **Statistiques globales** additionne le tout et compare votre personnage au build de
  référence coché dans Tiers S de la saison : équipement, arbre de compétences, Parangon, glyphes, talisman, mercenaires et bonus saisonnier. Chaque différence est signalée, et le **rapport d'amélioration** liste
  ce qu'il faut changer en premier. L'équipement peut être exporté vers D4 Companion (web), D4 Damage Calc ou AusCraft Theorycraft.
- **Plateaux de Parangon et glyphes** : chaque plateau est pivoté et rempli d'après sa capture et ne peut servir qu'une fois. Choisissez le
  glyphe dans le plateau et changez son niveau à tout moment. Statistiques globales montre ce que pèsent l'équipement, les compétences,
  le Parangon, le talisman, le mercenaire et la saison.
- **Arbre de Parangon et arbre de compétences complets** : une fois vos 5 plateaux, ou les 3 parties de votre arbre de compétences, capturés,
  un bouton les réunit en un arbre interactif. Zoomez, déplacez-vous, ajoutez ou retirez des points, pivotez ou déplacez des plateaux,
  annulez : le récapitulatif et les statistiques globales suivent.
- **Simulateur de talisman** : un bouton transforme votre sceau et vos charmes capturés en talisman interactif. Échangez des charmes, voyez quels
  bonus d’ensemble sont actifs, et les statistiques globales en tiennent compte, avec les pièces de vos bijoux horadriques et l’effet de votre sceau.
- **Votre classe partout** : choisissez la classe du personnage sous son nom ; compétences, plateaux de Parangon, charmes et guides s’y adaptent.
- **Vos deux mercenaires** : choisissez le mercenaire engagé et le renfort, la compétence du renfort et ce qui la déclenche. Un bouton rend
  leurs arbres interactifs, et les Statistiques globales comptent ce que les deux vous apportent vraiment.
- **Simulation de dégâts** : dans les Statistiques globales, les dégâts minimum, moyens et maximum de votre compétence principale, avec ce
  qu'ajoutent Vulnérable, les coups critiques, les dégâts sur la durée et chaque type de bonus.
- **Dégâts mesurés dans le jeu** : enregistrez un combat sur le mannequin d'entraînement et donnez la vidéo à l'application. Elle lit les
  nombres de dégâts et la barre de vie du boss, puis affiche vos vrais dégâts par seconde, le total et vos plus gros coups.
- **Niveau du personnage** : 70 par défaut, modifiable sous le nom du personnage. Avant le niveau 70, les Statistiques globales et la
  simulation de dégâts ne comptent que votre équipement et votre arbre de compétences.
- **Statistiques en jeu** : capturez la liste de statistiques du jeu (caractéristiques principales, armure et résistances, offensif,
  défensif, utilitaire) et lisez-la sous forme de rapport. Dans les Statistiques globales, « Générer avec les statistiques capturées »
  corrige les résultats et signale chaque différence.
- **Dessiné comme en jeu** : l'arbre de compétences, les plateaux de Parangon, les mercenaires et le plateau saisonnier ont le même aspect
  que dans Diablo IV. Les icônes viennent de vos propres captures : une compétence sans icône n'a donc pas encore été capturée. Chaque
  capture est gardée, et chaque sous-onglet montre ce qui est fait, ce qui manque et ce qu'il faut capturer ensuite.
- **Superposition de capture** : une petite fenêtre qui reste au-dessus de Diablo IV, à activer dans chaque personnage.
  Choisissez une nouvelle capture ou une mise à jour (une pièce d'équipement, un charme, l'arbre de compétences, un plateau de
  Parangon, un mercenaire...), ajustez le cadre à l'écran, puis Capturer ou Annuler. Un second onglet montre les minuteurs
  du Calendrier des événements, les vôtres compris. Sa taille et sa transparence se règlent. Le jeu doit être en mode fenêtré ou fenêtré sans bordure.
- **Notes de patch Nanérisation** : le dernier patch (3.3.1) en langage simple, par classe. Un easter egg s'y cache : les notes
  de version disent comment le débloquer. Le premier déblocage sur un PC ajoute un au compteur anonyme en haut de cette page.
- **Mise à jour des données des sites** : **Paramètres > Données des sites** relit les derniers builds de tier S, les butins des boss et les
  notes de patch officielles, sans attendre une nouvelle version. Vos personnages, vos favoris et vos paramètres ne changent jamais, et
  un clic suffit pour retrouver les données fournies avec l'application.

L'application est en français et en anglais (**Paramètres > Général > Langue**), en mode sombre ou clair (**Paramètres >
Général > Apparence**). Elle a surtout été essayée avec le jeu en
anglais : la lecture de l'écran peut être moins fiable avec le jeu en français.

![Tiers S de la saison avec la liste des builds de tier S](docs/images/fr-tiers.png)

![Générateur de filtre de butin avec ses options et le code d'importation](docs/images/fr-loot.png)

### Démarrer le chrono de la Fosse automatiquement

L'application peut surveiller une petite zone de votre écran et lancer le chrono quand l'interface de la Fosse apparaît.

1. Dans **Boîte à outils > Chrono Fosse**, cliquez sur **Calibrer…**, puis affichez Diablo IV au premier plan avec l'interface de la
   Fosse visible. La capture d'écran est prise 5 secondes plus tard.
2. Tracez un cadre autour d'un élément identique au début de chaque Fosse, comme une icône ou un libellé. Évitez les chiffres
   qui changent.
3. Activez **Démarrage auto**. S'il se déclenche trop facilement ou pas du tout, ajustez le seuil de sensibilité.

Le jeu doit être en mode fenêtré sans bordure / plein écran fenêtré sur votre écran principal, et D4 Companion ne doit pas
recouvrir la zone surveillée.

### D'où viennent les horaires

Les horaires sont calculés sur votre PC à partir de règles établies par la communauté (tracker RadMage, saison 16) :

| Événement | Règle |
|---|---|
| Boss mondial | toutes les 3 h 30 |
| Marée infernale (jeu de base) | toutes les heures, active 55 min |
| Marée infernale (Nahantu / Skovos) | toutes les 2 heures à la demie, active 55 min *(estimation)* |
| Événement de Légion | toutes les 25 min |

L'application ne prédit ni le boss ni la zone. Si un minuteur est décalé dans votre jeu, corrigez-le dans
**Paramètres > Calage des minuteurs**.

### Vos données

Les paramètres, l'historique des courses et les personnages restent sur votre PC, dans `%APPDATA%\D4 Companion`. Les captures
d'écran sont lues sur votre PC. L'application se connecte à Internet pour chercher les mises à jour sur GitHub, télécharger
les statistiques des uniques depuis Wowhead, relire les sites de référence quand vous le demandez, lire les flux des chaînes YouTube et les actualités de Blizzard quand vous ouvrez À la une, et quand vous ouvrez un lien ou exportez un personnage.

## Development / Développement

With [Node.js](https://nodejs.org) (LTS) installed, double-click `run.bat`, or run `npm install` then `npm start`.
See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for builds, code layout and seasonal data updates.

*Avec [Node.js](https://nodejs.org) (LTS) installé, double-cliquez sur `run.bat`, ou lancez `npm install` puis `npm start`.
Les détails techniques sont dans [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) (en anglais).*

## License / Licence

MIT, see [LICENSE](LICENSE). Third-party credits are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#third-party-software-and-data).
Unofficial fan tool, not affiliated with Blizzard Entertainment. Diablo is a trademark of Blizzard Entertainment.

*MIT, voir [LICENSE](LICENSE). Les crédits des projets tiers sont dans
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#third-party-software-and-data). Outil de fan non officiel, non affilié à Blizzard
Entertainment. Diablo est une marque de Blizzard Entertainment.*
