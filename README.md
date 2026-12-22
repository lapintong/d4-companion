# D4 Companion

A desktop app (Electron) that tracks Diablo IV **Helltide**, **World Boss** and **Legion** events in real time,
warns you before the ones you pick, and includes a **Pit stopwatch** with optional auto-start.

## Run it

1. Install [Node.js](https://nodejs.org) (LTS).
2. Double-click `run.bat` (or run `npm install` then `npm start` in this folder).

Build a Windows installer: `npm run dist` (the `.exe` appears in `dist/`). A portable `.zip` builds on any OS with `npm run dist:zip`.

Releases: download the installer (`D4-Companion-Setup-x.y.z.exe`) or the portable zip from the GitHub **Releases** page.
Publishing a release runs `.github/workflows/release.yml`, which builds the installer on Windows and attaches it.

## Features

- **Live countdowns** for World Boss, Helltide (base game), Helltide (Nahantu / Skovos) and Legion, in your local time,
  with a "Coming up" timeline.
- **Alerts**: click the bell on a card, choose 1 / 5 / 10 / 15 minutes (or any 1-60) before the event.
  Optional alert at the moment it starts. Windows notification + chime + in-app toast. Alerts keep working when the
  window is hidden in the tray. The World Boss is pre-set to a 5-minute warning.
- **Custom time trackers** (Events tab, under World event tracker): a **vendor timer** reads a vendor's name and the
  countdown under "New Stock Delivery" from your game screen. Open the vendor's shop in Diablo IV, click capture (the
  app minimises and takes a screenshot 5 s later) or press F9 in the game while the capture dialog is open. Only the
  vendor panel on the left of the screen is read: the app finds "New Stock Delivery", reads the panel's column for the
  name under "VENDOR", then zooms in on the H:MM:SS box and reads it as digits (`src/vendorread.js`). Text is read
  offline with tesseract.js and the English + French models in `tessdata/`; you check or correct the result (and can
  add a location) before the timer is added. A **custom timer** is just a name and a duration. Both can repeat
  (every 1-12 h, day or week), show up as cards next to the events and in "Coming up", and use the same alerts.
  Parsing lives in `src/vendorocr.js`, timer logic in `src/timers.js`. Set `D4_OCR_DEBUG=<folder>` to save the
  zoomed countdown crops and log what each pass read.
- **Pit stopwatch**: Start, Pause / Resume, Stop, Reset, optional tier label, history of recent runs with best time.
  Global hotkeys (default F6 start/pause, F7 stop, F8 reset) work while the game has focus; rebind them in Settings.
- **Auto-start (experimental)**: see below.
- **Unique Locator**: pick your class (Barbarian, Druid, Necromancer, Rogue, Sorcerer, Spiritborn, Paladin, Warlock) to list
  every unique it can wear, plus the all-class and Mythic uniques, with the bosses whose hoard drops each one and how to
  reach them (Lair Key, Greater Lair Key, Belial, Astaroth, Bartuc; all on any Torment difficulty). Search works with
  English or French names. Hover (or Tab to) a unique to see its stats in a pop-up: base stats, affixes, unique power
  and flavor text in the app's language, downloaded from Wowhead's item tooltips the first time and cached in
  `unique-stats.json` in the app's data folder (refreshed weekly) so they also work offline. Data (Season 16 loot tables, official EN/FR names) lives in `src/uniques.js`.
- **Patch Notes for Naner**: the latest Diablo IV patch (3.3.1 on top of 3.3.0) in plain words, with a link to
  Blizzard's official notes, a class filter (buffs, nerfs, reworks and fixes per class) and a crafting section (recipes,
  materials, components). Ends with a note for Naner and a button that says "Doofy is happy" (an original synthesized
  voice: pitched-up text-to-speech, not a recording or imitation of any actor). Data lives in `src/patchnotes.js`;
  update it when a new patch ships.
- **Season Tiers S**: the S-tier endgame builds of the season on Mobalytics, D4Builds and Icy Veins, filterable by site
  and class. Builds that are S tier on several sites are flagged. Each build has a YouTube link (the guide's video, or
  a YouTube search when the guide has none), a link to the guide, and **Import build**, which shows its gear (unique or
  aspect per slot) with each piece's stats and tempering, its talisman (seal and charms with their stats) and its skill
  bar inside the app, in English or French. Stats are flagged by importance: ★ key stat (greater affix or masterwork
  target), then the guide's priority number. Tick ★ to make a build a favourite: favourites
  stay at the top of the tab, whatever the filters, until you untick them (even if a later update drops the build from
  the S tier). Maxroll does not allow apps to read its pages, so the tab only links to its tier list. Data lives in
  `src/tierlist.js`; refresh it each season.
- **Loot Filter Generator** (experimental): makes Diablo IV loot filters and gives their import code, to copy or save
  as a `.txt` file (in game: Loot Filter > New Filter > Import Loot Filter, then paste the code). Part 1 is a general
  generator: highlight uniques, Codex of Power upgrades, greater affixes, seals and set charms, pick wanted stats per
  slot, hide low rarities, non-ancestral gear or gear under an item power. Part 2 makes one filter per variant of each
  S-tier build (leveling, endgame, push…) from the gear, stats and greater affixes in its guide, and offers the guide
  author's own filter when Mobalytics publishes one. Rule names follow the app language (EN/FR). The code format comes
  from community work on in-game exports, so a game patch can break it. Data lives in `src/lootfilter-data.js`
  (stat ids and official EN/FR names from Wowhead, variants read from the guides); refresh it with the tier list.
- **Characters import**: turns screenshots of your character page and gear into a character sheet. Capture the character
  page (name, title, attributes, weapon damage, toughness), then hover each piece in turn, from the helm to the weapons,
  and press F9 in the game (or use the button and its 5 s delay). Each piece is read, compared with the official EN/FR
  names (uniques, aspects, stats) and shown for you to confirm, edit or capture again before the next one. The character
  is then displayed with its gear (hover a piece for its stats), a card per piece and the total of each stat. **Export**
  saves a file in Downloads/D4 Companion and opens the site: D4 Companion (web), D4 Damage Calc and AusCraft Theorycraft
  can load it; Maxroll, D4Builds and Mobalytics have no character import, so they get a text sheet to copy from.
  Only the item's own window is read: the box of controls under it is cut off, and a window that fades to black at the
  bottom ("Scroll Down") has more to show, so the app offers a second capture and joins the two.
  Paragon, skills and charms are not captured. Characters are stored in `characters/` in the app's data folder. Capture
  is in `src/gearcapture.js`, parsing in `src/itemread.js`, exports in `src/charexport.js`. Refresh the official names
  each season with `node build/make-itemdb.js <Diablo4Companion>/D4Companion/Data`, which rewrites `src/itemdb.js`.
- Always-on-top option, tray icon, 12 / 24 h clock, per-event time offsets.
- **English / French**: Settings -> General -> Language. Switches every label, event name, alert and the tray menu
  instantly (French uses the in-game names: Marée infernale, Boss mondial, Événement de Légion, la Fosse). On first run
  the app follows your Windows display language. Translations live in `src/i18n.js`.

## Auto-start the Pit stopwatch

Diablo IV exposes no API for this, so the app watches a small area of your screen:

1. Pit Timer tab, then **Calibrate...** D4 Companion minimises and takes a screenshot 5 seconds later. Bring Diablo IV to the
   front with the Pit HUD visible (for example during the countdown at the start of a Pit).
2. Drag a box around something that looks the same at the start of every Pit (an icon, frame or label, **not** the changing digits).
3. Turn **Auto-start** on. When that area matches your reference the stopwatch resets and starts; it re-arms once the HUD disappears.
4. Use the live match bar and the threshold slider to tune sensitivity.

Notes: the game must be in borderless / windowed-fullscreen mode (exclusive fullscreen can give a black capture),
only the primary monitor is watched, and the D4 Companion window should not sit on top of the watched area
(put it on a second monitor or move it).

## Updates

Settings › Updates shows the installed version and checks the latest release on GitHub (`lapintong/d4-companion`),
by button or at startup (on by default, it only notifies). On an installed copy, **Update now** downloads the new
`D4-Companion-Setup-x.y.z.exe`, runs it silently and reopens the app. The portable zip and source checkouts open the
release page instead. The check needs a published (non-draft) release with the installer attached, and it can only
see releases if the repository is public.

## Where the times come from

Timers are calculated locally (nothing is sent anywhere) from community-researched rules, anchored in UTC:

| Event | Rule |
|---|---|
| Helltide (base game) | every hour on the hour, active 55 min |
| Helltide (Nahantu / Skovos) | :30 every other hour (17:30, 19:30 ... UTC), active 55 min *(inferred)* |
| World Boss | every 3 h 30 min (anchor 2026-10-24 14:30 UTC) |
| Legion | every 25 min (anchor 2026-10-24 19:55 UTC) |

Rules follow the RadMage Diablo IV tracker (updated for Season 16). The app does **not** predict which boss or which
zone; check in game. If Blizzard changes a schedule or your realm is offset, use **Settings -> Timer calibration** to shift
any event by a number of minutes. The rules live in `src/schedule.js`.

Settings and run history are stored in your user-data folder (`%APPDATA%\D4 Companion`). Settings from the older "D4 Event Tracker" name are carried over on first launch.

Unofficial fan tool, not affiliated with Blizzard Entertainment. Diablo is a trademark of Blizzard Entertainment.

## License

MIT, see [LICENSE](LICENSE).

Third-party software: the app is built on [Electron](https://github.com/electron/electron) (MIT) and packaged with
[electron-builder](https://github.com/electron-userland/electron-builder) (MIT, build tool only). Electron bundles Chromium and
Node.js, whose licenses electron-builder ships inside the installer (`LICENSE.electron.txt`, `LICENSES.chromium.html`).
No third-party source code is copied into this repository. The loot filter format was worked out from the MIT-licensed
community projects [d4-lootfilter-codec](https://github.com/alcaras/d4-lootfilter-codec),
[diablo4-loot-filter-viewer](https://github.com/fnuecke/diablo4-loot-filter-viewer) and
[diablo4-lootfilter-generator](https://github.com/Freitag47/diablo4-lootfilter-generator) (the encoder here is our own);
unique and talisman set ids come from the latter's data files (MIT, built from D4LootBench and d4data). The official
stat, aspect, unique and rune texts in `src/itemdb.js` are generated from the data files of
[Diablo4Companion](https://github.com/josdemmers/Diablo4Companion) (MIT, © its authors; the game texts belong to Blizzard). The event schedule rules are facts taken from the community
RadMage Diablo IV tracker; no code from it is used.
