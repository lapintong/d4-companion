const assert = require('node:assert/strict');
const U = require('../src/updater.js');
const I = require('../src/i18n.js');

// version compare
assert.ok(U.compareVersions('v1.2.0', '1.1.0') > 0);
assert.ok(U.compareVersions('1.1.0', '1.1.0') === 0);
assert.ok(U.compareVersions('1.1', '1.1.0') === 0);
assert.ok(U.compareVersions('1.10.0', '1.9.3') > 0);
assert.ok(U.compareVersions('1.0.9', '1.1.0') < 0);
assert.ok(U.compareVersions('2.0.0-beta', '1.9.9') > 0);
assert.equal(U.compareVersions('garbage', '1.0.0'), 0); // never offers a bogus "update"

// asset choice matches the names electron-builder produces (package.json "build")
const assets = [
  { name: 'D4-Companion-1.2.0-win-x64.zip', browser_download_url: 'https://github.com/x/y/releases/download/v1.2.0/D4-Companion-1.2.0-win-x64.zip', size: 10 },
  { name: 'D4-Companion-Setup-1.2.0.exe', browser_download_url: 'https://github.com/x/y/releases/download/v1.2.0/D4-Companion-Setup-1.2.0.exe', size: 20 },
];
assert.equal(U.pickAsset(assets, 'installer').name, 'D4-Companion-Setup-1.2.0.exe');
assert.equal(U.pickAsset(assets, 'zip').name, 'D4-Companion-1.2.0-win-x64.zip');
assert.equal(U.pickAsset(null, 'zip'), null);

const rel = { tag_name: 'v1.2.0', html_url: 'https://github.com/lapintong/d4-companion/releases/tag/v1.2.0', assets };
const s = U.summarise(rel, '1.1.0', 'installer');
assert.equal(s.status, 'available');
assert.equal(s.latest, '1.2.0');
assert.equal(s.asset.size, 20);
assert.equal(U.summarise(rel, '1.2.0', 'installer').status, 'latest');
// only GitHub links are opened or downloaded
const bad = U.summarise({ ...rel, html_url: 'https://evil.example/', assets: [{ ...assets[1], browser_download_url: 'http://evil.example/a.exe' }] }, '1.1.0', 'installer');
assert.equal(bad.page, U.RELEASES_PAGE);
assert.equal(bad.asset, null);

// every update string exists in English and French
const keys = Object.keys(I.STRINGS.en).filter((k) => k.startsWith('upd.'));
assert.ok(keys.length > 10);
for (const k of keys) assert.ok(I.STRINGS.fr[k] && I.STRINGS.fr[k] !== I.STRINGS.en[k], `French text for ${k}`);

console.log('updater tests passed');
