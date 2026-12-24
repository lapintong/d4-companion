const assert = require('node:assert/strict');
const H = require('../src/hotnews.js');
const { en, fr } = require('../src/i18n.js').STRINGS;
const U = require('../src/uniques.js');

const now = Date.parse('2026-12-24T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
let n = 0;
const entry = (title, desc = '', age = 1, short = false) => {
  const id = `video${String(n++).padStart(6, '0')}`;
  return `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${id}"/>`
    + `<published>${new Date(now - age * DAY).toISOString()}</published><media:description>${desc}</media:description><media:statistics views="42"/></entry>`;
};
const read = (...e) => H.readFeed(`<feed>${e.join('')}</feed>`, H.CHANNELS[0], now);

// channels: real ids, no double, both languages
assert.equal(new Set(H.CHANNELS.map((c) => c.id)).size, H.CHANNELS.length);
for (const c of H.CHANNELS) { assert.match(c.id, /^UC[\w-]{22}$/); assert.ok(['en', 'fr'].includes(c.lang)); }

// 6 days, not more
assert.equal(read(entry('Diablo 4 patch', '', 5.9)).length, 1);
assert.equal(read(entry('Diablo 4 patch', '', 6.1)).length, 0);

// the test realm and the other games are out
for (const t of ['Diablo 4 PTR: best builds', 'D4 2.5 RPT saison 17', 'Diablo 4 Public Test Realm', 'Diablo 4 PTO', 'Path of Exile 2 build', 'Diablo 2 Resurrected Warlock', 'Diablo Immortal news', 'Cooking']) {
  assert.equal(read(entry(t, t === 'Path of Exile 2 build' ? 'I also play Diablo 4' : '')).length, 0, t);
}
assert.equal(read(entry('Speed Duelist', '#poe2\nD4 builds: here')).length, 0);
assert.equal(read(entry('Mon build Paladin', 'Un build de la saison 16 de Diablo 4 !')).length, 1); // the game is only in the description

// classes and categories, in both languages
const one = (t, d) => read(entry(t, d))[0];
const is = (t, classes, cats) => { const v = one(t); assert.deepEqual([v.classes, v.cats], [classes, cats], t); };
is('Diablo 4 Best Farming Build, One Click Rogue', ['rogue'], ['farm', 'build']);
is('Diablo 4 : Build Nécromancien Invocations', ['necromancer'], ['build']);
is('Diablo 4 : build Sacresprit et Démoniste', ['spiritborn', 'warlock'], ['build']);
is('Diablo 4 S16 : Ma Sorcière', ['sorcerer'], ['other']);
is('BUG FREE imbuements? Diablo 4 Rogue Bug', ['rogue'], ['bug']);
is('Diablo 4 hotfix is live', [], ['bug', 'news']);
is('Diablo 4 Holiday Event', [], ['news']);

// summary: the author's sentences, without links, hashtags, greetings and adverts
const v = one('Diablo 4 &amp; more', '#diablo4 #d4\nSalut tout le monde ! Voici un build de Paladin qui va très vite cette saison 🔥 !\n\nJoin my Discord: https://x.y\nPlanner: https://x.y/z');
assert.equal(v.title, 'Diablo 4 & more');
assert.equal(v.sum, 'Voici un build de Paladin qui va très vite cette saison !');
assert.equal(one('Diablo 4 S', 'Subscribe for more Diablo 4 builds and guides every day of the week!\nBest Classes and Push Tier\nhttps://youtu.be/x').sum, '');
const long = one('Diablo 4 long', 'This sentence is about a build that is strong in the endgame. '.repeat(20)).sum;
assert.ok(long.length <= 262 && long.length > 100);

// links are made from the id
assert.equal(H.videoUrl(read(entry('Diablo 4 x', '', 1, true))[0]).split('/')[3], 'shorts');
assert.equal(read(entry('Diablo 4 x').replace(/<yt:videoId>[^<]+/, '<yt:videoId>"><script>')).length, 0);
assert.throws(() => H.readFeed('<html>Before you continue</html>', H.CHANNELS[0], now));

// filters, order, sections
const list = read(entry('Diablo 4 Druid build', '', 3), entry('Diablo 4 patch', '', 1), entry('Diablo 4 Rogue farm', '', 2));
const all = { cls: 'all', cat: 'all', lang: 'all' };
assert.deepEqual(H.select(list, all, now).map((x) => x.cats[0]), ['news', 'farm', 'build']);
assert.equal(H.select(list, { ...all, cls: 'druid' }, now).length, 1);
assert.equal(H.select(list, { ...all, lang: 'fr' }, now).length, 0);
assert.equal(H.select(list, all, now + 3.5 * DAY).length, 2); // a saved copy gets older too
assert.deepEqual(H.groups(H.select(list, all, now), 'cls', U.CLASSES).map((g) => g[0]).sort(), ['druid', 'none', 'rogue']);
assert.equal(H.groups(list, 'cat', U.CLASSES).flatMap((g) => g[1]).length, 3);
for (const c of H.CATS) assert.ok(en[`hn.cat.${c}`] && fr[`hn.cat.${c}`]);

// the player's own channels
const ID = 'UCaaaaaaaaaaaaaaaaaaaaaa';
const P = H.parseChannel;
assert.deepEqual(P(` ${ID} `), { id: ID });
assert.deepEqual(P(`https://www.youtube.com/channel/${ID}/videos`), { id: ID });
for (const t of ['@Some.One', 'Some.One', 'youtube.com/@Some.One', 'https://m.youtube.com/@Some.One/videos?x=1']) assert.deepEqual(P(t), { page: 'https://www.youtube.com/@Some.One' }, t);
assert.deepEqual(P('https://www.youtube.com/c/someone'), { page: 'https://www.youtube.com/c/someone' });
for (const t of ['https://youtu.be/abcdefghijk?si=1', 'https://www.youtube.com/watch?v=abcdefghijk&t=3', 'https://www.youtube.com/shorts/abcdefghijk']) assert.deepEqual(P(t), { video: 'abcdefghijk' }, t);
for (const t of ['', null, 'hello world', 'https://evil.example/@Some.One', 'https://youtube.com.evil.example/@x1y2', 'https://www.youtube.com/', 'https://www.youtube.com/playlist?list=x', 'https://www.youtube.com/@%', '@a/../b']) assert.equal(P(t), null, String(t));
assert.deepEqual(H.sanitizeOwn([{ id: ID, name: ' A  b ', lang: 'xx' }, { id: ID }, { id: H.CHANNELS[0].id }, { id: 'no' }, null]), [{ id: ID, name: 'A b', lang: 'en' }]);
assert.deepEqual(H.sanitizeOwn('x'), []);
const feed = (t, d) => `<feed><title>Ma &amp; Ta</title>${entry(t, d)}</feed>`;
assert.deepEqual(H.feedChannel(feed('Diablo 4', 'Voici le build pour la saison avec les dégâts dans la Fosse'), ID), { id: ID, name: 'Ma & Ta', lang: 'fr' });
assert.equal(H.feedChannel(feed('Diablo 4', 'This is the build for the season'), ID).lang, 'en');
assert.equal(H.pageChannelId(`{"externalId":"${ID}"}`), ID);

// Twitch Drops: same outline as Blizzard's Season 16 article
const page = (h, items) => `"datePublished":"2026-11-24T19:31:11Z"<h2>Before</h2><p>December 1 to December 30, earn the Wrong Thing.</p><h2>${h}</h2><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul><h2>After</h2><p>x</p>`;
const drops = H.readDrops(
  page('Twitch Drops', ['Connect your account to earn Drops while you watch.', 'You can earn the <b>Big Axe cosmetic</b>. From December 1 to December 15 at 11:00 am PT, watch two hours of content.', 'Until January 5, earn the Small Axe by watching 3 hours.']),
  page('Drops Twitch', ['Associez votre compte pour obtenir des drops.', 'Vous pourrez obtenir <b>la grande hache</b>. Du 1er décembre au 15 décembre à 20 h, regardez 2 h de contenu.', 'Obtenez la petite hache en regardant 3 h de contenu jusqu’au 5 janvier.']),
);
assert.equal(drops.length, 2);
assert.deepEqual(drops[0].reward, { en: 'Big Axe cosmetic', fr: 'La grande hache' });
assert.equal(new Date(drops[0].end).toISOString(), '2026-12-15T19:00:00.000Z');
assert.equal(drops[0].hours, 2);
assert.equal(new Date(drops[1].end).toISOString(), '2027-01-06T08:00:00.000Z'); // the whole day, next year
assert.equal(drops[1].reward.fr, 'La petite hache');
assert.deepEqual(H.activeDrops(drops, Date.parse('2026-12-10T00:00:00Z')).length, 2);
assert.deepEqual(H.activeDrops(drops, now).map((d) => d.hours), [3]);
assert.deepEqual(H.activeDrops([], now), []);
assert.deepEqual(H.readDrops('"datePublished":"2026-12-17T18:00:00Z"<h2>Event</h2><p>December 22 to January 5, earn the hat.</p>'), []);

console.log('hot news tests passed');
