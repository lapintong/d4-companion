/*
 * Compares what the readers of "Refresh website data" get from saved guide pages with the builds shipped in the app.
 *   node build/check-refresh.js <folder made by test/e2e/refresh.js or D4_REF_DEBUG>
 * --filters also lists what differs in each loot filter. Differences are normal when a guide was updated since; the same difference on every guide means a site changed its pages.
 */
const fs = require('fs');
const path = require('path');
const { parseHTML } = require('linkedom');
const P = require('../src/refparse.js');
const TL = require('../src/tierlist.js');
const L = require('../src/lootfilter-data.js');
const U = require('../src/uniques.js');

const dir = process.argv[2];
const files = fs.readdirSync(dir);
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const find = (re) => files.find((f) => re.test(f));
const html = (f) => parseHTML(read(f)).document;
const N = P.names({ TL, L, U, I: require('../src/itemdb.js'), T: require('../src/treedb.js') });
const raw = (n) => JSON.parse(read(find(new RegExp(`_data_${n}\\.json$`))));
const ids = P.gameIds(raw('uniques'), raw('talisman_sets'), L);

const sites = {
  mobalytics: [() => P.mobaTier(html(find(/mobalytics.*tier-list/))), (e) => `mobalytics.gg_diablo-4_builds_${e.slug}`, (f, e, held) => P.mobaBuild(P.mobaDoc(read(f)), e, N, held)],
  icyveins: [() => P.icyTier(html(find(/icy-veins.*tier-list/))), (e) => `www.icy-veins.com_d4_guides_${e.slug}`, (f, e, held) => P.icyBuild(html(f), e, N, held, ids.members)],
  d4builds: [() => P.d4bTier(JSON.parse(read(find(/d4builds.*tierlist/)))), (e) => `d4builds.gg_builds_${e.slug}_`, (f, e, held) => P.d4bBuild(JSON.parse(read(f)), e, N, held)],
};
const s = (x) => JSON.stringify(x);
const ORDER = Object.keys(TL.SLOTS);
const sorted = (gear) => [...gear].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]) || (a[1] < b[1] ? -1 : 1)); // the order of the pieces doesn't matter
for (const [src, [tier, name, build]] of Object.entries(sites)) {
  let list;
  try { list = tier(); } catch { console.log(`\n== ${src}: no tier list saved`); continue; }
  const old = TL.BUILDS.filter((b) => b.src === src);
  console.log(`\n== ${src}: ${list.length} S-tier builds; gone: ${old.filter((b) => !list.some((e) => b.id === `${src}-${e.slug}`)).map((b) => b.id).join(', ') || 'none'}`);
  for (const e of list) {
    const held = TL.BUILDS.find((b) => b.id === `${src}-${e.slug}`);
    const f = files.find((x) => x === name(e));
    if (!f) { console.log(`-- ${e.slug}: no page saved`); continue; }
    let r;
    try { r = build(f, e, held); } catch (err) { console.log(`-- ${e.slug}: ${err.message}`); continue; }
    const n = P.tierEntry(r), out = [], more = [];
    if (!held) { console.log(`-- ${e.slug}: new ${s(n)}`); continue; }
    for (const k of ['cls', 'name', 'author', 'updated', 'video', 'skills', 'talisman']) if (s(n[k]) !== s(held[k])) out.push(`${k}: ${s(held[k])} -> ${s(n[k])}`);
    if (n.gear.length !== held.gear.length) out.push(`gear pieces: ${held.gear.length} -> ${n.gear.length}`);
    const was = sorted(held.gear);
    sorted(n.gear).forEach((g, i) => { if (s(g) !== s(was[i])) out.push(`gear ${i}: ${s(was[i])} -> ${s(g)}`); });
    const same = (e) => e && { ...e, variants: e.variants.map((v) => ({ ...v, uniques: [...v.uniques].sort(), sets: [...v.sets].sort(), slots: [...v.slots].map((x) => [x[0], [...x[1]].sort(), [...x[2]].sort()]).sort() })) };
    const l = same(P.lootBuild(r, L, ids).entry), o = same(L.BUILDS[n.id]);
    if (o && s(l) !== s(o)) {
      const at = o.variants.map((v, i) => ['name', 'uniques', 'sets', 'slots'].filter((k) => s((l.variants[i] || {})[k]) !== s(v[k])).join('+')).join(', ');
      o.variants.forEach((v, i) => { for (const k of ['name', 'uniques', 'sets', 'slots']) if (l.variants[i] && s(l.variants[i][k]) !== s(v[k])) more.push(`filter ${i} ${k}: ${s(v[k])} -> ${s(l.variants[i][k])}`); });
      out.push(`loot filter: ${o.variants.length} -> ${l.variants.length} variants, main ${o.def} -> ${l.def}, guide filter ${s(o.guide) === s(l.guide) ? 'same' : 'differs'}, differs in [${at}]`);
    }
    console.log(out.length ? `-- ${e.slug} (${n.updated}):\n   ${[...out, ...(process.argv.includes('--filters') ? more : [])].map((x) => x.slice(0, 700)).join('\n   ')}` : `-- ${e.slug}: same`);
  }
}
if (N.missing.size) console.log(`\nno French name: ${[...N.missing].join('; ')}`);
