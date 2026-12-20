/*
 * Update check: compares this build's version with the latest GitHub release of the app.
 *
 * The pure helpers (version compare, asset pick, release parsing) have no Electron
 * dependency so test/updater.test.js can run them with plain Node.
 */
const REPO = 'lapintong/d4-companion';
const LATEST_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;

// "v1.2.0" / "1.2" / "1.2.0-beta" -> [1, 2, 0]
function parseVersion(v) {
  const m = String(v || '').trim().replace(/^v/i, '').match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  return m ? [+m[1], +(m[2] || 0), +(m[3] || 0)] : null;
}

// > 0 when a is newer than b, < 0 when older, 0 when equal (or unparsable)
function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

// Installed copies take the NSIS setup .exe; the portable zip build takes the zip.
function pickAsset(assets, kind) {
  const list = Array.isArray(assets) ? assets : [];
  const test = kind === 'installer' ? /setup.*\.exe$/i : /win.*\.zip$/i;
  return list.find((a) => a && test.test(a.name || '')) || null;
}

const isGithubUrl = (u) => /^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//.test(String(u || ''));

// GitHub release JSON -> what the UI needs
function summarise(release, current, kind) {
  const latest = String(release.tag_name || '').replace(/^v/i, '');
  const asset = pickAsset(release.assets, kind);
  return {
    status: compareVersions(latest, current) > 0 ? 'available' : 'latest',
    current,
    latest,
    page: isGithubUrl(release.html_url) ? release.html_url : RELEASES_PAGE,
    asset: asset && isGithubUrl(asset.browser_download_url)
      ? { name: asset.name, url: asset.browser_download_url, size: asset.size || 0 }
      : null,
  };
}

module.exports = { REPO, LATEST_URL, RELEASES_PAGE, parseVersion, compareVersions, pickAsset, isGithubUrl, summarise };
