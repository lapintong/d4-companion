# Development notes

Technical notes for D4 Companion. For what the app does and how to install it, see the [README](../README.md).

## Run and build

1. Install [Node.js](https://nodejs.org) (LTS).
2. Double-click `run.bat`, or run `npm install` then `npm start`.

- `npm test` runs every `test/*.test.js`, several at a time (`test/run.js`). `node test/run.js i18n manual` runs only those.
- `npm run dist` builds the Windows installer into `dist/`. `npm run dist:zip` builds the portable zip on any OS.
- Publishing a GitHub release runs `.github/workflows/release.yml`, which builds the installer and the zip on Windows and
  attaches them to the release.
- The notes of every release and pre-release give the easter egg code, in English and French.
- The in-app update check reads the latest published (non-draft) release of `lapintong/d4-companion` and needs the installer
  attached to it. An installed copy downloads the new setup, runs it silently and reopens the app.

## Text in two languages

Every label goes through `src/i18n.js` and needs an English and a French entry, with the game's official French names.
`test/i18n.test.js` checks this.

## Colours and window sizes

- Colours are the variables at the top of `src/renderer/styles.css`: a dark block and a light block. Never write a fixed colour
  in a rule or in JavaScript, except in what is drawn like the game (trees, boards, talisman), which stays dark in both modes.
- Nothing see-through or as large as the screen may stay over the game: Windows then blends it with every image and Diablo IV lags. See the top of `src/overlay.js`. The main window also slows down (`calm` in app.js) while the overlay is open.
- The capture overlay is always dark: it never gets `data-theme`.
- Wide windows: see "wide windows" at the end of `styles.css`. From 2200 px, `--zoom` enlarges the page. Code that mixes mouse
  positions with sizes in pixels inside a page must undo it, as `.cx-port` does.

## Staying light

The app stays open all day, often beside the game, so doing nothing has to cost nothing.

- `frame` in `src/renderer/app.js` draws once a second, at the change of second (and when a custom timer passes one of its own), and
  only the open tab. It stops while the window is hidden or minimised: `main.js` says so with `win:seen`, because the page can't
  tell. The stopwatch has its own faster timer, only while it runs and can be seen. No new `setInterval` for something to draw: add it to `frame`.
- Write texts with `put` and bars with `setBar`: what didn't change is not drawn again. Date formats come from `D4I18n.dateFormat`, which keeps them.
- An animation that never ends may only move `opacity` or `transform`.
- `TAB_VIEWS` in `app.js`: the big tabs are drawn when they are opened. After a change in their data, call `redraw('<tab>')`.
- `later` in `main.js`: the readers of game pictures and their data are loaded at the first capture.
- The build leaves out what the app never uses (`files` and `electronLanguages` in `package.json`). Text recognition only needs the three
  `*-lstm` engines, one per kind of processor. After updating tesseract.js, check that a packaged app still reads text. Chromium's
  languages are English and French only, so the PC's language, used for dates in English, is passed on by `main.js` (`pageArgs`).
- `src/renderer/dom.js` has the helpers that make elements (`el`, `mk`) and the hover box (`tip`), for every page.

## Where things live

| Part | Code |
|---|---|
| Event rules | `src/schedule.js` |
| Easter egg | `src/eggcode.js` (the arrow code typed under "A word for Naner" in Patch notes Nanerization), `src/renderer/egg.js` (sound, black and white, crow) |
| Easter egg counter | `src/unlockcount.js`: the first right code of an install (`settings.easterEggCount`) downloads `easter-egg-unlocked.txt` from its version's release, and GitHub counts the downloads. The release workflow attaches the file; the README badge adds up all versions; one version's number: `gh api repos/lapintong/d4-companion/releases/tags/vX.Y.Z`. Deleting a release or its file loses its count. `D4_COUNT_URL` tries it from the source code |
| End-of-season countdown | `src/season.js` |
| Custom and vendor timers | `src/timers.js`, `src/vendorread.js`, `src/vendorocr.js` |
| Text recognition (tesseract.js, offline, English + French models) | `src/ocr.js`, `tessdata/` |
| Unique Locator | `src/uniques.js` (data), `src/tooltips.js` (stats from Wowhead) |
| Patch notes | `src/patchnotes.js` |
| Order of the event boxes and characters | `src/order.js` (rules), `src/renderer/reorder.js` (mouse and arrow keys); saved as `eventOrder` and `charOrder` in the settings, empty = the usual order |
| Season Tiers S | `src/tierlist.js` |
| Hot News | `src/hotnews.js`: the channels, what counts as a Diablo IV video, class and category words, summary (the author's description without links and adverts), Twitch Drops from Blizzard's articles (Twitch has no public list readable without an account). `main.js` reads (`news:get`, videos at most every 30 min, drops every 6 h, copy in `hot-news.json`), `src/renderer/hotnews.js` shows. The player's channels are `settings.newsChannels`, the places of the boxes `settings.newsOrder` (same `D4Reorder` as the events). A channel's @name becomes its id through the channel's page; in Europe YouTube first asks its cookie question, shown to the player in a small window (`askYoutubeCookies` in `main.js`), never answered by the app |
| Loot filters | `src/lootfilter.js` (code format), `src/lootfilter-data.js` (stat ids, names, build variants) |
| Characters: page and gear | `src/gearcapture.js` (capture), `src/itemread.js` (parsing), `src/charstore.js`, `src/charexport.js`, `src/itemdb.js` (official names) |
| Characters: other subtabs | `src/renderer/chartabs.js`; `src/treecapture.js` with `src/treeread.js` (skill, mercenary and seasonal trees) and `src/boardread.js` (Paragon boards); `src/charmread.js` (charms and sets); `src/buildstats.js` (recaps, global stats, comparison); `src/treedb.js` (game data) |
| Weight of each subtab | `measure` and `weigh` in `src/buildstats.js`. Damage rules and attribute values per class (`PER_10`) from d4guides.gg, "Damage Calculation in Diablo 4", patch 3.2.1: check them each season |
| Talisman set bonuses | `src/setbonus.js`: what each bonus is worth, written by hand from the texts (go over it each season; `test/talisman.test.js` fails when a number is no longer in its text). Pieces, seals and lines tied to a set: `setLine`, `sealRules`, `activeSets` in `src/charmread.js`. Values the data doesn't give: `SET_FIX` in `build/make-treedb.js` |
| Mercenaries | `src/mercs.js`: how a tree is filled (four steps, one way), the reinforcement (`mercs.second`), and `GIVES`, what each skill or passive gives to the player, written by hand from the texts (go over it each season; `test/mercs.test.js` fails when a number is no longer in its text) |
| Character level | `level` in `character.json` (missing means 70), read with `levelOf` and `fullLevel` in `src/buildstats.js`: `sources` leaves out everything but gear and skills below the highest level |
| In-game stats | `src/sheetcapture.js` finds the game's stats panel on a picture and reads it; `src/sheetstats.js` knows its rows (names from d4data `HeroDetailsEntries`; the French ones are put together from item wordings, not seen in game) and makes the corrected report (`report`), which gives `opt.tune` to `measure` in `src/buildstats.js`. Saved as `sheet` in `character.json`. A skill's element is `e` in `src/treedb.js` |
| Damage simulation | `simulate` in `src/buildstats.js`, shown by `damageCard` in `chartabs.js`. Each skill's own damage at rank 1 is `w` in `src/treedb.js`, [hit, over time] in % of the weapon's, from `hitsOf` in `build/make-treedb.js` (`HITS` for those the formulas don't give). It needs the clone's `json/enUS_Text/meta/StringList` and `json/base/meta/GameBalance` |
| Damage measured in the game | A video of a fight, chosen by the player: `src/renderer/fight.js` plays it unseen and reads each image; `src/fightread.js` finds the boss's life bar and reads the damage numbers on plain pixels; `src/fight.js` follows each number from image to image, works out the boss's life from the big hits (what a hit takes from the bar), then the total and the damage per second. Saved as `fight` in `character.json`; the video isn't kept. The digits' shapes are `src/digits.js`, made from PT Serif by `build/make-digits.js`. Only the way the English game writes numbers was seen (1,961M, 45.0M, 325B, 10.0T): see `PATTERNS`. Nothing is recorded during the game, to keep it free of lag |
| Full Paragon tree | `src/paragontree.js`: finds how the boards join from the gates bought on both sides, the shortest way to a node, where a board can move. `viewer` in `chartabs.js` is the zoom and drag shared with the full skill tree |
| Look of the trees and boards | `src/renderer/gamelook.js` draws them on a canvas; icons are cut from the player's screenshots (`shot-<key>-<n>.jpg` in the character's folder, what each one shows is in `shots` of `character.json`, see `keepShot` in `src/charstore.js`). Never ship the game's icons |
| Capture overlay test | `test/e2e/overlay.js`: real mouse, on Windows through the "Test the capture overlay on Windows" workflow (Actions tab). Run it after any change to `src/overlay.js`. It also fails when something large or see-through stays over the game |
| Capture overlay | `src/overlay.js` (windows, dragging, area selector, F9), `src/renderer/overlay.*` and `src/renderer/area.*` (pages), `src/capturetargets.js` (what can be captured, usual areas, merging; also used by the Characters tab), `src/timerrows.js` (lines of the Timers tab, redrawn once a second and never while folded) |
| Refresh website data (Settings) | `src/renderer/refresh.js` (runs it, shows the result, thank-you section), `src/refparse.js` (readers for each site), `src/refsources.js` (the only addresses it may open), `src/refdata.js` (checks the saved copy, puts it in place of the shipped data). The copy is `reference-data.json` in the user data folder |
| Reference build | `src/renderer/reference.js` (one per class, kept in localStorage `d4.refBuild`, read again after a day), `src/refbuild.js` (full reading of a guide: tree, boards, glyphs, mercenaries, gems for each variant; `D4B_TREES` runs in the hidden window on D4Builds; Icy Veins comes from its planner's `/api/d4-builds/<id>`), `src/refcompare.js` (score, `flags`: differences part by part, `report`: what to change, ordered by score points + 10 per doubling of the estimated damage). The seasonal tree is shown but never scored: check each season whether its nodes give power. A copy made with another season's trees is dropped (`sig`). Guides count Paragon rows and columns from 1, before the board is turned |
| Refresh test | `npx electron test/e2e/refresh.js <data folder> [pages folder]`: presses the real button on the live sites, checks that characters and settings are unchanged, writes `result.json` |
| User manual and help box | `src/manual.js`: every text, in both languages, with its own rules at the top. `src/manualsearch.js`: the offline search (accents, word endings, synonyms, typing mistakes). `src/renderer/manual.js`: the box of the top bar (F1) and the manual in Settings. Pictures and videos: `src/renderer/manual/en` and `fr`, made by `build/manual/make-media.js` in the real app |
| Updates | `src/updater.js` |

Event anchors, in UTC: World Boss 2026-10-24 14:30, Legion 2026-10-24 19:55, Helltide on the hour, Nahantu / Skovos Helltide at
:30 every other hour (17:30, 19:30…, inferred).

Set `D4_OCR_DEBUG=<folder>` to save the image crops that text recognition works on.
Set `D4_REF_DEBUG=<folder>` to save the pages that the website data refresh reads.

User data is in `%APPDATA%\D4 Companion`: `settings.json`, `unique-stats.json` (Wowhead stats, refreshed weekly) and
`characters/`. Settings from the older "D4 Event Tracker" name are carried over on first launch.

## User manual

When a feature changes, change its item in `src/manual.js` and take its pictures again, in both languages:

```
npx electron build/manual/make-media.js en gear overlay   # only these; without names, all of them
npx electron build/manual/make-media.js fr gear overlay
```

ffmpeg is needed. The character (`build/manual/sample.js`) is invented and the game screens are drawings (`build/manual/game.html`): this repository is public, so no screenshot of a real player goes in. `test/manual.test.js` fails when a text lacks a language, a label or a link no longer exists, a picture is missing or left over, or a typical question no longer finds its answer.

## Refresh each season or patch

Players can refresh builds, unique drops and patch notes themselves (**Settings > Website data**). Data older than what the app
ships is ignored, so a new version still wins. Refreshed patch notes are Blizzard's lines sorted by the app; the hand-written
summary only comes with a new version. Everything else below needs a new version.

- `src/uniques.js`: boss loot tables (from D4Builds, same reader as the refresh) and EN/FR names.
- `src/tierlist.js`, then `src/lootfilter-data.js`: S-tier builds and their variants. Maxroll and Infinity Builds
  restrict automated reading of their pages, so the app only links to their tier lists.
- `src/patchnotes.js`: the latest patch, in English and French.
- `src/itemdb.js`: run `node build/make-itemdb.js <Diablo4Companion>/D4Companion/Data`.
- `src/treedb.js` (skill trees, Paragon, glyphs, mercenaries, seasonal board, charms and sets): run
  `node build/make-treedb.js <d4data> <season>`. French texts come from `build/treedb-fr.json`; `OLD=<file>` lists the ones that no
  longer match. The seasonal subtab shows whatever board this file holds, and choices saved on an older tree are not counted.
- `src/schedule.js`: check the event times in game.
- `src/hotnews.js`: drop channels that left the game, add new ones (the id is `externalId` in the channel page's source).
- `src/season.js`: number, EN/FR name, start and end of the season. Leave `confirmed: false` while the end is an estimate, and set the
  real date with `confirmed: true` once Blizzard announces it (check the wording of `sn.note` too).
- The loot filter code format comes from community work on in-game exports, so a game patch can break it.
- The README names the current season and patch, and shows screenshots from `docs/images/`.

## Third-party software and data

The app is built on [Electron](https://github.com/electron/electron) (MIT), reads text with
[tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0) and is packaged with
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
The skill trees, Paragon boards, mercenaries, seasonal board, charms and sets in `src/treedb.js` are generated from the data files of
[d4data](https://github.com/DiabloTools/d4data) (MIT, © its authors; the game texts belong to Blizzard), with the French names as shown
on Wowhead and in Blizzard's French articles. Texts those two don't have in French were translated for the app.
