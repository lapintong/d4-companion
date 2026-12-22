/*
 * The only addresses "Refresh website data" (Settings) may open. main.js checks every request against this list.
 * robots.txt was checked on 2026-12-22: Mobalytics, D4Builds and Icy Veins allow these pages. Maxroll forbids automated
 * reading and is not here, on purpose: the app only links to it.
 */
const PAGES = [
  /^https:\/\/mobalytics\.gg\/diablo-4\/tier-list$/,
  /^https:\/\/mobalytics\.gg\/diablo-4\/builds\/[\w-]+$/,
  /^https:\/\/d4builds\.gg\/page-data\/(?:tierlist|builds\/[\w-]+)\/page-data\.json$/,
  /^https:\/\/www\.icy-veins\.com\/d4\/guides\/[\w-]+\/?$/,
  /^https:\/\/www\.icy-veins\.com\/api\/d4-builds\/[0-9a-f]{6,24}$/, // the planner build shown in a guide, for the reference build
  /^https:\/\/news\.blizzard\.com\/(?:en-us|fr-fr)\/(?:feed\/diablo-4|article\/\d+\/[\w-]+)$/,
  /^https:\/\/raw\.githubusercontent\.com\/Freitag47\/diablo4-lootfilter-generator\/main\/data\/(?:uniques|talisman_sets)\.json$/,
  /^https:\/\/raw\.githubusercontent\.com\/josdemmers\/Diablo4Companion\/master\/D4Companion\/Data\/(?:Aspects|Uniques)\.(?:enUS|frFR)\.json$/,
];
// D4Builds fills its build pages in the browser, so they are opened in a hidden window
const RENDERED = /^https:\/\/d4builds\.gg\/builds\/[\w-]+\/$/;
// what that window may load: the site and the database it reads, so no advert or tracker is loaded unseen
const RENDER_HOSTS = ['d4builds.gg', 'firestore.googleapis.com'];

const allowed = (url) => PAGES.some((re) => re.test(String(url)));
const rendered = (url) => RENDERED.test(String(url));
const renderHost = (url) => { try { const u = new URL(url); return u.protocol === 'https:' && RENDER_HOSTS.includes(u.hostname); } catch { return false; } };

module.exports = { allowed, rendered, renderHost };
