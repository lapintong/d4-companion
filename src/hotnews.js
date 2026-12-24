/*
 * Hot News: recent Diablo IV videos of the main YouTube channels, and the Twitch Drops going on (main process, renderer, tests).
 *
 * Videos come from the feed that YouTube publishes for each channel (its 15 newest videos: title, date, description, picture).
 * Twitch Drops come from Blizzard's own announcements: Twitch has no public list that can be read without an account.
 * Channels were checked on 2026-12-24. `lang` is the language spoken; UK / US / FR where the channel or its public profile says so.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.D4HotNews = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 24 * 60 * 60 * 1000;
  const MAX_AGE = 6 * DAY; // nothing older is ever shown
  const FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=';

  const CHANNELS = [
    ['UCxn8csYeZg6awRnZS-aqg0g', 'Diablo', 'en'], // Blizzard's own channel
    ['UCRl31PWkfF0a3j3hiDRaCGA', 'Rhykker', 'en'],
    ['UCs20qCPrd1AXRviSTdVCoAg', 'Raxxanterax', 'en'],
    ['UC78d2aaqdrt02RfmtRLmlAw', 'wudijo', 'en'],
    ['UCSl8TBqqflby-ymdEQVfRNQ', 'Rob2628', 'en'],
    ['UCcGVtNmgZsQ5wXETTGyMQGQ', 'MacroBioBoi', 'en'],
    ['UCDiej_7hxk5vptSJG03tclw', 'Slaydra', 'en'],
    ['UCJwFFHSmkDhnhqtKt6Jaw1g', 'The Life of a Gamer', 'en'],
    ['UCF9HwjVg3ul1DDzlLcS74nA', 'Osterberg501', 'en'],
    ['UCSxil_b6QRFqSgCs6osJr5A', 'LoatheBurger', 'en'],
    ['UCTy-9QNmP0Gekdrf6YwA2yA', 'Coooley', 'en'],
    ['UCAYJSYhkQOiICxDZkzVMl5w', 'Darth Microtransaction', 'en'],
    ['UCRk88_qsSMcOqSOp-g2USvg', 'Lexyu', 'en'],
    ['UC1l5kaWLrQwdPVBaAfVoEbQ', 'NickTew', 'en'],
    ['UCDwtPTncUEq0k-CcowNhabA', 'GrumpyGamer', 'en'],
    ['UCQciuaZr0e6sVfweTDkjLPA', 'PeteNutButter', 'en'],
    ['UCosDEIpmumbwyVM_ob4u1PQ', 'Mekuna', 'en'],
    ['UCQESuDTAl0LAZ4_oft1BReg', 'Avarilyn', 'en'],
    ['UC_lmOSa9o-j8ZnkCvgEvaew', 'Screamheart', 'en'],
    ['UCXKHpxJlSauZ8X4csX9L0tw', 'maxrollgg', 'en'],
    ['UC2nMSE3t71qC8sG06WSJnMg', 'RageGamingVideos', 'en'], // UK
    ['UCQy7W5JOrmBQN1pWjyTpkAw', 'Rev1G', 'en'], // UK
    ['UC-5MWCJJ0DZLIsUQaU8IsBg', 'SlashingCreeps', 'fr'],
    ['UCtryA1_5ulllOk4sLvae1vQ', 'Qube loves to play', 'fr'],
    ['UCKsj2CkdrUP8uDdy4XTsOzw', 'Naotsonek', 'fr'],
    ['UCl06IXxGAAuulnF-7rtrK0A', 'Noctissea', 'fr'],
    ['UCHuCs6xUFhpyGw6e1OM5zbA', 'boostskyline', 'fr'],
  ].map(([id, name, lang]) => ({ id, name, lang }));

  // ---------------------------------------------------------------------------------------
  // Videos
  // ---------------------------------------------------------------------------------------
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' };
  const decode = (s) => String(s || '').replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, h, n) => {
    const code = d ? Number(d) : h ? parseInt(h, 16) : 0;
    return n ? (ENT[n.toLowerCase()] || m) : code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
  const between = (x, tag) => decode((x.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1]);

  const D4 = /\bdiablo\s*(?:4|iv)(?!\d)|\bdiablo(?:4|iv)|\bd4\b|\blord of hatred\b/i;
  const OTHER = /\b(?:poe ?2?|path ?of ?exile ?2?|last epoch|diablo ?(?:2|3|ii|iii|v|5|immortal)|d2r|titan quest|aion|palworld|world of warcraft|wow)\b/i;
  // "PTO" in the user's words: the public test realm, "royaume public de test" (RPT) in French
  const PTR = /\b(?:ptr|pto|rpt)\b|public test (?:realm|server)|test realm|royaumes? (?:public )?de test|serveurs? de test/i;
  /** Is it about the live version of Diablo IV? Other games and the test realm are out. */
  function wanted(title, desc) {
    const head = desc.slice(0, 400);
    if (PTR.test(title) || /#(?:\w*(?:ptr|rpt))\b/i.test(head)) return false;
    if (D4.test(title)) return true;
    return !OTHER.test(title) && !OTHER.test(head) && D4.test(head);
  }

  const CLASS_RE = {
    barbarian: /\bbarb(?:arian|are|s)?s?\b/i,
    druid: /\bdruide?s?\b/i,
    necromancer: /\bn[ée]cro(?:mancer|mancien(?:ne)?)?s?\b/i,
    rogue: /\b(?:rogue|voleu(?:r|se))s?\b/i,
    sorcerer: /\b(?:sorc(?:erer|eress)?|sorci(?:er|[èe]re))s?\b/i,
    spiritborn: /\b(?:spirit ?born|sacresprit)s?\b/i,
    paladin: /\b(?:paladin|pally|auradin)s?\b/i,
    warlock: /\b(?:warlock|d[ée]moniste)s?\b/i,
  };
  const CATS = ['bug', 'farm', 'build', 'news', 'other'];
  const CAT_RE = {
    bug: /\bbug\w*|\bbugg|blizzbug|exploit|glitch|hotfix|\bdupe|\bfixed\b|corrig[ée]/i,
    farm: /\bfarm|\bxp\b|\bgold\b|fast(?:est)? (?:way|mythic)|how to get|get everything|\bdrop rates?|m[ée]thodes?.*obtenir|\bmurmures\b|\bloots?\b|butin/i,
    build: /\bbuild|tier ?s?[- ]?list|level(?:l?ing)|\bdps\b|leaderboard|\bpit\b|\bfosse \d|best class|meilleures? classes?|\bopti\b|paragon/i,
    news: /\bpatch|\bupdate|\bnews\b|\bevent\b|hotfix|\bseason (?:17|18)|saison (?:17|18)|\breveal|announce|annonc|mise à jour|nouveaut|\bnerf|\bbuffs?\b|are back|gone again|developer|d[ée]veloppeurs?|supprim[ée]|blizzcon|livestream|midwinter|christmas|dlc|expansion|amazon/i,
  };
  const pick = (map, text) => Object.keys(map).filter((k) => map[k].test(text));

  const PICTO = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;
  const tidy = (s) => s.replace(PICTO, ' ').replace(/\s+/g, ' ').trim();
  const NOISE = /subscrib|abonn|discord|twitch|patreon|sponsor|\bpromo\b|\bcode\b|giveaway|concours|cheapest|follow|planner|\b(?:a|the|your) like\b|\blike (?:and|the video|this video|if)\b|\bpouce|social (?:networks|media)|r[ée]seaux sociaux|comment (?:below|your)|merci|licen[cs]e|instagram|twitter|tiktok|business|credits?\b|donat|membership|check out|\bmore .{0,40}\b(?:videos|content)|soutien|email|e-mail|playlist|affiliate|partner\b|support (?:me|us|the)|livestream every/i;
  /** The author's own description, without links, hashtags and promotion: its first sentences. '' when nothing useful is left. */
  function summary(desc, title) {
    let out = '';
    for (const raw of desc.split(/\n+/).slice(0, 25)) {
      const had = /https?:\/\//.test(raw);
      const line = tidy(raw.replace(/https?:\/\/\S+/g, ' ').replace(/#[\p{L}\p{N}_]+/gu, ' ').replace(/^[\s►➤♥•*–—-]+/, '')).replace(/^(?:salut|bonjour|hello|hey|hi)\b[^!.]{0,30}[!.]\s*/i, '');
      if (line.length < 25 || !/[.!?…]["”»)]?$/.test(line) || NOISE.test(line) || (had && line.length < 60)) continue; // a list entry, a title or an advert
      if (out && had) break; // the lists of links start here
      for (const s of line.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|[.!?…](?=\S)|$)+/g) || [line]) {
        if (s.trim().length < 3 || tidy(title).toLowerCase() === s.trim().toLowerCase()) continue;
        if (out && out.length + s.length > 260) return out;
        out = `${out} ${s.trim()}`.trim();
        if (out.length > 260) return `${out.slice(0, 255).replace(/\s+\S*$/, '')}…`;
      }
      if (out.length > 160) break;
    }
    return out.length >= 30 ? out : '';
  }

  /** One channel's feed -> the videos to show. A link or a picture is built from the video id, never taken from the feed. */
  function readFeed(xml, channel, now) {
    if (!/<feed[\s>]/.test(xml)) throw new Error('not a feed');
    const out = [];
    for (const e of xml.split('<entry>').slice(1)) {
      const id = between(e, 'yt:videoId');
      const at = Date.parse(between(e, 'published'));
      const title = between(e, 'title').replace(/\s+/g, ' ').trim().slice(0, 200);
      const desc = between(e, 'media:description');
      if (!/^[\w-]{11}$/.test(id) || !title || !(now - at < MAX_AGE) || !wanted(title, desc)) continue;
      const sum = summary(desc, title);
      let classes = pick(CLASS_RE, title);
      if (!classes.length) classes = pick(CLASS_RE, sum);
      let cats = pick(CAT_RE, title);
      if (!cats.length) cats = pick(CAT_RE, sum);
      out.push({
        id, title, at, sum, classes, cid: channel.id, cats: cats.length ? cats : ['other'], channel: channel.name, lang: channel.lang,
        views: Number((e.match(/<media:statistics views="(\d+)"/) || [])[1]) || 0,
        short: /<link rel="alternate" href="[^"]*\/shorts\//.test(e),
      });
    }
    return out;
  }
  // ---------------------------------------------------------------------------------------
  // The player's own channels: settings.newsChannels = [{ id, name, lang }]
  // ---------------------------------------------------------------------------------------
  const MAX_OWN = 30;
  const BUILT_IN = new Set(CHANNELS.map((c) => c.id));
  const CHANNEL_ID = /^UC[\w-]{22}$/;
  function sanitizeOwn(list) {
    const seen = new Set(BUILT_IN);
    return (Array.isArray(list) ? list : [])
      .filter((c) => c && CHANNEL_ID.test(c.id) && !seen.has(c.id) && seen.add(c.id))
      .map((c) => ({ id: c.id, name: String(c.name || c.id).replace(/\s+/g, ' ').trim().slice(0, 80), lang: c.lang === 'fr' ? 'fr' : 'en' }))
      .slice(0, MAX_OWN);
  }
  /** What the player typed or pasted -> { id } | { page: address of the channel's page } | { video: id } | null */
  function parseChannel(text) {
    const s = String(text || '').trim();
    if (CHANNEL_ID.test(s)) return { id: s };
    const at = (n) => ({ page: `https://www.youtube.com/@${encodeURIComponent(n)}` });
    const NAME = /^[\p{L}\p{N}._·-]{3,60}$/u;
    if (s.startsWith('@')) return NAME.test(s.slice(1)) ? at(s.slice(1)) : null;
    if (!/[/\s]/.test(s) && !/youtu/i.test(s)) return NAME.test(s) ? at(s) : null;
    let u;
    try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
    const host = u.hostname.replace(/^(?:www|m|music)\./, '');
    let parts;
    try { parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { return null; }
    const video = host === 'youtu.be' ? parts[0] : host !== 'youtube.com' ? null : parts[0] === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : null;
    if (video) return /^[\w-]{11}$/.test(video) ? { video } : null;
    if (host !== 'youtube.com' || !parts.length) return null;
    if (parts[0] === 'channel') return CHANNEL_ID.test(parts[1]) ? { id: parts[1] } : null;
    if (parts[0].startsWith('@')) return NAME.test(parts[0].slice(1)) ? at(parts[0].slice(1)) : null;
    if (['c', 'user'].includes(parts[0]) && NAME.test(parts[1] || '')) return { page: `https://www.youtube.com/${parts[0]}/${encodeURIComponent(parts[1])}` };
    return null;
  }
  const pageChannelId = (html) => (html.match(/"externalId":"(UC[\w-]{22})"/) || html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) || [])[1] || null;
  /** Name and language of a channel, from its feed. The feed doesn't give the language: it is guessed from the titles and descriptions. */
  function feedChannel(xml, id) {
    const name = between(xml.split('<entry>')[0], 'title') || id;
    const text = xml.split('<entry>').slice(1).map((e) => `${between(e, 'title')} ${between(e, 'media:description').slice(0, 400)}`).join(' ').toLowerCase();
    const count = (re) => (text.match(re) || []).length;
    const fr = count(/(?<![\p{L}])(?:le|la|les|des|une|est|dans|pour|avec|sur|vous|cette)(?![\p{L}])/gu);
    const en = count(/(?<![\p{L}])(?:the|and|of|is|this|for|with|you|your|to|in)(?![\p{L}])/gu);
    return { id, name, lang: fr > en ? 'fr' : 'en' };
  }

  const videoUrl = (v) => `https://www.youtube.com/${v.short ? 'shorts/' : 'watch?v='}${v.id}`;
  const thumbUrl = (v) => `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;

  /** What the page shows: still recent, filtered (opt: cls, cat, lang, 'all' = no filter), newest first. */
  function select(videos, opt, now) {
    const seen = new Set();
    return videos
      .filter((v) => now - v.at < MAX_AGE && !seen.has(v.id) && seen.add(v.id))
      .filter((v) => (opt.cls === 'all' || v.classes.includes(opt.cls)) && (opt.cat === 'all' || v.cats.includes(opt.cat)) && (opt.lang === 'all' || v.lang === opt.lang))
      .sort((a, b) => b.at - a.at);
  }
  /** The same videos in sections: by 'cls' or 'cat', each video once under its first one; [['', videos]] when sorted by date. */
  function groups(videos, sort, classes) {
    if (sort === 'date') return [['', videos]];
    const keys = sort === 'cat' ? CATS : [...classes, ''];
    const first = (v) => (sort === 'cat' ? CATS.find((c) => v.cats.includes(c)) : classes.find((c) => v.classes.includes(c)) || '');
    return keys.map((k) => [k || 'none', videos.filter((v) => first(v) === k)]).filter((g) => g[1].length);
  }

  // ---------------------------------------------------------------------------------------
  // Twitch Drops, from Blizzard's articles
  // ---------------------------------------------------------------------------------------
  /** Articles of the news page that may announce drops, newest first: [{ id, path }] */
  function articles(html, max) {
    const out = new Map();
    for (const m of html.matchAll(/href="(\/[a-z]{2}-[a-z]{2}\/article\/(\d+)\/([\w-]+))"/g)) {
      if (!/patch-notes|ptr-what|diablo-v-|immortal/.test(m[3])) out.set(m[2], { id: m[2], path: m[1] });
    }
    return [...out.values()].sort((a, b) => b.id - a.id).slice(0, max || 8);
  }

  const plain = (html) => decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  /** Lines (p, li) of the part of an article under a title that names the Twitch drops */
  function dropLines(html) {
    const m = html.match(/<h[2-4][^>]*>(?:(?!<\/h[2-4]>)[\s\S])*twitch(?:(?!<\/h[2-4]>)[\s\S])*<\/h[2-4]>([\s\S]*?)(?=<h[2-3][\s>]|<\/article>|<script|$)/i);
    return m ? [...m[1].matchAll(/<(li|p)[^>]*>([\s\S]*?)<\/\1>/g)].map((x) => plain(x[2])).filter((t) => t.length > 20) : [];
  }

  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  /** Date and time on the US west coast (Blizzard's "PT") -> UTC ms */
  function pacific(y, mo, d, h, mi) {
    const utc = Date.UTC(y, mo, d, h, mi);
    const off = (new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'longOffset' }).formatToParts(utc).find((p) => p.type === 'timeZoneName') || {}).value || 'GMT-08:00';
    return utc + Number((off.match(/-(\d+)/) || [0, 8])[1]) * 60 * 60 * 1000;
  }
  function dates(text, published) {
    const re = new RegExp(`\\b(${MONTHS.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?(?:,?\\s*(?:at|@)?\\s*(\\d{1,2})(?::(\\d\\d))?\\s*([ap])\\.?m\\b)?`, 'gi');
    const year = new Date(published).getUTCFullYear();
    return [...text.matchAll(re)].map((m) => {
      const h = m[4] ? (Number(m[4]) % 12) + (/p/i.test(m[6]) ? 12 : 0) : null;
      const at = (y) => pacific(y, MONTHS.indexOf(m[1].toLowerCase()), Number(m[2]), h || 0, Number(m[5] || 0));
      const v = m[3] ? at(Number(m[3])) : at(year) < published - 90 * DAY ? at(year + 1) : at(year); // announced in December for January
      return { at: v, timed: h !== null };
    });
  }
  const HOURS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10 };
  const trim = (s) => s.replace(/[\s.,;:!]+$/, '').slice(0, 120).replace(/^./, (c) => c.toUpperCase());
  const rewardEn = (t) => trim(((t.match(/\b(?:earn|get|receive|claim|unlock)\s+(?:the|an?)\s+(.+?)(?=[.!;]|,? by watching| when | for watching|$)/i) || [])[1] || ''));
  const rewardFr = (t) => trim(((t.match(/(?:obtenir|obtenez|gagner|gagnez|recevoir|recevez|d[ée]bloque[rz])\s+((?:l[ea’']|un|une|les|des).+?)(?=[.!;]|\sjuste après|\sen regardant|$)/i) || [])[1] || ''));
  /** Article in English (and French, line by line) -> [{ start, end, timed, reward: { en, fr }, hours }] */
  function readDrops(en, fr) {
    const published = publishedAt(en);
    if (!published) return [];
    const lines = dropLines(en);
    const other = fr ? dropLines(fr) : [];
    const out = [];
    lines.forEach((t, i) => {
      const ds = dates(t, published);
      if (!ds.length || (ds.length === 1 && !/\b(?:until|through|ends?)\b/i.test(t))) return;
      const last = ds.reduce((a, b) => (b.at > a.at ? b : a));
      const start = ds.length > 1 ? Math.min(...ds.map((d) => d.at)) : published;
      const end = last.timed ? last.at : last.at + DAY; // a day with no hour counts whole
      const reward = rewardEn(t);
      if (!reward) return;
      const n = (t.match(/\b(\d+|one|two|three|four|five|six|eight|ten)\s+hours?\b/i) || [])[1];
      const f = other.length === lines.length ? rewardFr(other[i]) : '';
      out.push({ start, end, timed: last.timed, reward: { en: reward, fr: f || reward }, hours: n ? HOURS[n.toLowerCase()] || Number(n) || 0 : 0 });
    });
    return out;
  }
  const activeDrops = (list, now) => (list || []).filter((d) => d.start <= now && now < d.end);

  const publishedAt = (html) => Date.parse((html.match(/"datePublished":"([^"]+)"/) || [])[1]) || 0;

  return { MAX_AGE, MAX_OWN, FEED, CHANNELS, sanitizeOwn, parseChannel, pageChannelId, feedChannel, CATS, wanted, summary, readFeed, videoUrl, thumbUrl, select, groups, articles, readDrops, activeDrops, publishedAt };
});
