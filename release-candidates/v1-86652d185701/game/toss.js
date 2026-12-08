// Apps in Toss, in one place. The SDK exists only inside the Toss bundle (toss/sdk-entry.js puts it on a global);
// everywhere else every function here is a quiet no-op, so the public web build and the tests behave as before.
// Calls are few on purpose (Toss checklist: no bursts of bridge calls): storage writes are batched in storage.js,
// the score is sent once per game over, logs only on screen changes and game over.

/** @returns {any} */
const sdk = () => /** @type {any} */ (globalThis).__twoBounceToss ?? null;
export const inToss = () => !!sdk();

const LEADERBOARD_VERSION = {android: '5.221.0', ios: '5.221.0'};
const BRIDGE_WAIT_MS = 1500;   // a bridge that never answers must not keep the home screen loading

// Resolves to the call's value, or to `fallback` on a throw, an undefined result (old Toss app) or a timeout.
export function call(fn, fallback = null, wait = BRIDGE_WAIT_MS) {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(fallback), wait);
    Promise.resolve().then(fn).then(value => resolve(value ?? fallback), () => resolve(fallback))
      .finally(() => clearTimeout(timer));
  });
}

// Native storage (kept when the mini app restarts or the cache is cleared; deleted with the Toss app).
export const nativeStore = () => {
  const store = sdk()?.Storage;
  if (!store) return null;
  return {
    // Distinguish an absent key from a bridge failure. Storage must not migrate or
    // overwrite an account merely because the SDK timed out.
    get: async key => {
      const result = await call(async () => ({value: await store.getItem(key)}));
      if (!result) throw new Error('Native storage read unavailable');
      return result.value ?? null;
    },
    set: async (key, value) => {
      const saved = await call(async () => { await store.setItem(key, value); return true; }, null, 5000);
      if (!saved) throw new Error('Native storage write unavailable');
    }
  };
};

// Game login: a per-game user hash, the same after reinstalling or changing phones. null outside Toss,
// in a non-game mini app, or on an old Toss app.
export async function userKey() {
  const get = sdk()?.getUserKeyForGame;
  if (!get) return null;
  const result = await call(() => get());
  return result && typeof result === 'object' && result.type === 'HASH' && result.hash ? String(result.hash) : null;
}

// Safe Area: Toss reports the insets (notch, Dynamic Island, home bar). They become CSS variables that the page
// pads with; outside Toss the CSS falls back to env(safe-area-inset-*).
export function watchSafeArea(root = document.documentElement) {
  const area = sdk()?.SafeArea;
  if (!area) return;
  const apply = insets => {
    if (!insets) return;
    for (const side of ['top', 'right', 'bottom', 'left'])
      root.style.setProperty('--safe-' + side, Math.max(0, Number(insets[side]) || 0) + 'px');
  };
  try { apply(area.get?.()); } catch {}
  try { area.subscribe?.({onEvent: apply}); } catch {}
}

export function leaderboardReady() {
  const s = sdk();
  if (!s?.openGameCenterLeaderboard || !s.submitGameCenterLeaderBoardScore) return false;
  try { return s.isMinVersionSupported ? !!s.isMinVersionSupported(LEADERBOARD_VERSION) : true; } catch { return false; }
}

// Sent after a game ends (never on entry: the game profile may not exist yet). Score = best streak of that game.
export async function submitScore(score) {
  if (!leaderboardReady() || !(score > 0)) return false;
  const result = await call(() => sdk().submitGameCenterLeaderBoardScore({score: String(Math.floor(score))}), null, 5000);
  return result?.statusCode === 'SUCCESS';
}

export function openLeaderboard() {
  if (leaderboardReady()) call(() => sdk().openGameCenterLeaderboard(), null, 5000);
}

// User behaviour log (screen views and game results). Values are strings or numbers; nothing personal.
export function log(name, type = 'event', params = {}) {
  const analytics = sdk()?.Analytics;
  if (!analytics?.log) return;
  call(() => analytics.log({log_name: name, log_type: type, params}), null, 5000);
}

// Ads are deliberately disabled unless the QA build explicitly supplies the test group.
// No URL parameter or web fallback can enable ads.
export function rewardedAdAPI() {
  const s=sdk(), id=s?.rewardedAdGroupId, load=s?.loadFullScreenAd, show=s?.showFullScreenAd;
  if(id!=='ait-ad-test-rewarded-id'||typeof load!=='function'||typeof show!=='function')return null;
  try {
    if(!load.isSupported?.()||!show.isSupported?.())return null;
    return {id,load,show};
  } catch {return null;}
}
