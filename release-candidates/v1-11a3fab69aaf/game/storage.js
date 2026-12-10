// Everything the game remembers on the device, in one place. Keys keep their original names so players
// keep their records and choices. Private browsing or a full quota never breaks the game: reads fall back,
// writes are skipped.
//
// Outside Toss this is localStorage, as before. Inside Toss, `loadStorage()` (called once at startup) reads one
// save blob from native storage into memory; writes are batched and flushed on background. Native sessions
// never mirror account records to shared localStorage. A device-wide migration claim allows the legacy guest
// or web records to move to at most one identified account. Existing scoped blobs always take precedence.
const KEYS = {
  wallet: 'two-bounce:wallet:v1',
  storyEpisode: 'two-bounce:story:selected',
  story: id => 'two-bounce:story:' + (id ?? 'first-hoop'),
  best: 'two-bounce:best:.45',                 // best streak (".45": the band width when records started)
  arcadePlayer: 'two-bounce:arcade-player:v1',
  player: 'two-bounce:player',                 // last chosen player id
  costume: id => 'two-bounce:costume:' + id,   // last outfit per player
  courtTone: id => 'two-bounce:court-tone:' + id,
  customs: 'two-bounce:custom',                 // "my players" made in the creator: [{id, ...recipe}]
  runs: 'two-bounce:arcade-runs:v1',
  arcadeScores: 'two-bounce:arcade-scores:v1',
  vibration: 'two-bounce:vibration',
  sound: 'two-bounce:sound'                     // "off" when the player turned the sound off
};
const PREFIX = 'two-bounce:';
const SAVE = 'two-bounce:save';                 // native blob key (+ ':' + user hash)
const CLAIM = 'two-bounce:save:legacy-claim';   // native migration metadata, not game data
const GUEST = 'two-bounce:guest-save';         // separate anonymous session after legacy is claimed
const LOCAL_CLAIM = 'two-bounce:legacy-claimed'; // non-identifying tombstone if the WebView outlives native storage
const FLUSH_MS = 400;

/** @type {Map<string, string> | null} */
let memory = null;      // set when the native storage is in use
let native = null, saveKey = SAVE, timer = null;
let pending = Promise.resolve(true);
let localPlaytest = '';
// Keep same-origin public candidates out of the old website's local save.
// Called before a player web build reads any state. Native keys are never changed.
export function isolateWebPlaytest() { localPlaytest = 'two-bounce-web-preview:v1:'; }

function local(fn, fallback = null) {
  try { return fn(globalThis.localStorage); } catch { return fallback; }
}
function read(key) {
  if (memory) return memory.get(key) ?? null;
  return local(s => s.getItem(localPlaytest + key));
}
function write(key, value) {
  if (!memory) return local(s => { s.setItem(localPlaytest + key, String(value)); return true; }, false);
  memory.set(key, String(value));
  if (!native) return false; // read/claim failure: keep this session in memory, never overwrite an unknown save
  clearTimeout(timer);
  timer = setTimeout(flush, FLUSH_MS);
  return true;
}

export function flush() {
  clearTimeout(timer);
  timer = null;
  if (!memory || !native) return Promise.resolve(!memory);
  const target = native, key = saveKey, snapshot = JSON.stringify(Object.fromEntries(memory));
  // A slow older bridge write must not overwrite a newer checkpoint.
  pending = pending.then(() => target.set(key, snapshot)).then(() => true, () => false);
  return pending;
}

function parse(text) {
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}
function localRecords() {
  return local(s => {
    const out = {};
    for (let i = 0; i < s.length; i++) {
      const key = s.key(i);
      if (key?.startsWith(PREFIX) && key !== LOCAL_CLAIM && key !== GUEST && key !== SAVE && !key.startsWith(SAVE + ':')) out[key] = s.getItem(key);
    }
    return out;
  }, {});
}

// Do not interpret a corrupt blob as an absent account: writing an empty save would destroy it.
async function readBlob(store, key) {
  const raw = await store.get(key);
  if (raw == null) return null;
  const data = parse(raw);
  if (!data) throw new Error('Invalid native save');
  return data;
}

// A secondary game page reads sound without claiming, migrating or overwriting a save.
export async function readNativeSoundPreference(store, user) {
  if (!store) return false;
  try {
    const key = user ? SAVE + ':' + user
      : (await store.get(CLAIM) != null || local(s => s.getItem(LOCAL_CLAIM)) != null) ? GUEST : SAVE;
    const data = await readBlob(store, key);
    return data !== null && data[KEYS.sound] !== 'off';
  } catch { return false; }
}

let lifecycleBound = false;
// nativeStore: {get(key) → Promise<string|null>, set(key, value) → Promise}; failures reject.
// Called at startup. The queue is drained before a new session is installed.
export async function loadStorage(nativeStore, user) {
  if (!nativeStore) return false;
  if (timer) await flush();
  await pending;
  native = null;
  memory = new Map();
  let data = null, verified = null;
  const account = user ? SAVE + ':' + user : null;
  try {
    // Existing account data wins, even if there are unclaimed legacy records.
    if (account) data = await readBlob(nativeStore, account);
    const hadAccount = data !== null;
    verified = data;
    const rawClaim = await nativeStore.get(CLAIM);
    let claim = parse(rawClaim);
    const localClaimed = local(s => s.getItem(LOCAL_CLAIM)) != null;
    if (account) {
      saveKey = account;
      if (rawClaim == null) {
        let source = 'none';
        if (!data && !localClaimed) {
          data = await readBlob(nativeStore, SAVE);
          if (data) source = 'native';
          else {
            const records = localRecords();
            if (Object.keys(records).length) { data = records; source = 'local'; }
          }
        }
        claim = {owner: account, source};
        // Claim before copying. If copying fails, only this owner can retry it.
        await nativeStore.set(CLAIM, JSON.stringify(claim));
      } else if (!data && claim?.owner === account) {
        if (claim.source === 'native') data = await readBlob(nativeStore, SAVE);
        else if (claim.source === 'local') data = localRecords();
      }
      local(s => s.setItem(LOCAL_CLAIM, '1'));
      // Write migrated data immediately; leave the original legacy blob intact.
      if (claim?.owner === account && (claim.source === 'native' || claim.source === 'local')) {
        if (!hadAccount && data) {
          await nativeStore.set(account, JSON.stringify(data));
        }
      }
    } else {
      // A login timeout or anonymous session must never see a claimed account's legacy data.
      const isolated = rawClaim != null || localClaimed;
      saveKey = isolated ? GUEST : SAVE;
      data = await readBlob(nativeStore, saveKey);
      if (!data && !isolated) {
        data = localRecords();
        if (Object.keys(data).length) await nativeStore.set(saveKey, JSON.stringify(data));
      }
    }
    memory = new Map(Object.entries(data ?? {}).filter(([, v]) => typeof v === 'string'));
    native = nativeStore;
  } catch {
    // Fail closed: no shared local fallback and no writes to an uncertain native account.
    memory = new Map(Object.entries(verified ?? {}).filter(([, v]) => typeof v === 'string'));
    return false;
  }
  if (!lifecycleBound) {
    lifecycleBound = true;
    if (typeof document !== 'undefined')
      document.addEventListener('visibilitychange', () => { if (document.hidden && timer) flush(); });
    if (typeof window !== 'undefined')
      window.addEventListener('pagehide', () => { if (timer) flush(); });
  }
  return true;
}

function topRuns(list) {
  return list.filter(value=>Number.isSafeInteger(value) && value>=0).sort((a,b)=>b-a).slice(0,10);
}
function readRankedRuns(key) {
  try {const list=JSON.parse(read(key));return Array.isArray(list)?topRuns(list):[];} catch {return [];}
}
const runs=()=>readRankedRuns(KEYS.runs);
const arcadeScores=()=>readRankedRuns(KEYS.arcadeScores);

export const stored = {
  runs, arcadeScores,
  recordArcadeScore: score => Number.isSafeInteger(score)&&score>0&&write(KEYS.arcadeScores,JSON.stringify(topRuns([...arcadeScores(),score]))),
  recordRun: score => write(KEYS.runs, JSON.stringify(topRuns([...runs(),score]))),
  vibration: () => read(KEYS.vibration) !== 'off',
  setVibration: on => write(KEYS.vibration, on ? 'on' : 'off'),
  walletRaw: () => read(KEYS.wallet),
  setWallet: wallet => (!memory || !!native) && write(KEYS.wallet, JSON.stringify(wallet)),
  storyEpisode: () => read(KEYS.storyEpisode),
  setStoryEpisode: id => write(KEYS.storyEpisode, id),
  story: (id = 'first-hoop') => parse(read(KEYS.story(id))),
  setStory: (progress, id = 'first-hoop') => write(KEYS.story(id), JSON.stringify(progress)),
  best: () => Math.max(0, Number(read(KEYS.best)) || 0),
  setBest: value => write(KEYS.best, value),
  arcadePlayer: () => read(KEYS.arcadePlayer),
  setArcadePlayer: id => (!memory || !!native) && write(KEYS.arcadePlayer,id),
  player: () => read(KEYS.player),
  setPlayer: id => write(KEYS.player, id),
  costume: id => read(KEYS.costume(id)),
  setCostume: (id, costume) => write(KEYS.costume(id), costume),
  courtTone: id => read(KEYS.courtTone(id)),
  setCourtTone: (id, tone) => write(KEYS.courtTone(id), tone),
  customs: () => {
    try { const list = JSON.parse(read(KEYS.customs) || '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
  },
  setCustoms: list => write(KEYS.customs, JSON.stringify(list)),
  sound: () => read(KEYS.sound) !== 'off',
  setSound: on => write(KEYS.sound, on ? 'on' : 'off')
};
