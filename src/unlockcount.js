/*
 * How many people unlocked the easter egg: GitHub counts the downloads of each release file, so an install downloads one tiny
 * file from its own version's release, once. Nothing about the player is sent, and no key is needed in the app.
 * The file is attached to every release by .github/workflows/release.yml; the README badge adds up all versions.
 */
const { REPO } = require('./updater.js');

const FILE = 'easter-egg-unlocked.txt';
const STATES = ['no', 'pending', 'done']; // settings.easterEggCount; pending: unlocked but not counted yet (offline, for example)
const countUrl = (version) => `https://github.com/${REPO}/releases/download/v${version}/${FILE}`;

// The state after a settings change: the first unlock is counted, locking and unlocking again is not.
const nextState = (state, was, now) => (state === 'no' && !was && now ? 'pending' : state);

// true once GitHub has served the file; never throws, so a failure is simply tried again at the next launch
async function count(fetch, url, headers) {
  try {
    const res = await fetch(url, { headers, cache: 'no-store' });
    if (!res.ok) return false;
    await res.arrayBuffer();
    return true;
  } catch { return false; }
}

module.exports = { FILE, STATES, countUrl, nextState, count };
