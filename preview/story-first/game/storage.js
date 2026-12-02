// Everything the game remembers on the device, in one place. Keys keep their original names so players
// keep their records and choices. Private browsing or a full quota never breaks the game: reads fall back,
// writes are skipped.
//
// Outside Toss this is localStorage, as before. Inside Toss, `loadStorage()` (called once at startup) reads one
// save blob from the native storage into memory: the game keeps reading synchronously from memory, every write
// also goes to localStorage, and writes reach the native storage batched (one call per burst, and at once when
// the app goes to the background). The blob is per Toss user (game login hash), so a shared phone keeps two
// records apart. The first load moves the existing localStorage records into it.
const KEYS = {
  story: 'two-bounce:story:first-hoop',
  best: 'two-bounce:best:.45',                 // best streak (".45": the band width when records started)
  player: 'two-bounce:player',                 // last chosen player id
  costume: id => 'two-bounce:costume:' + id,   // last outfit per player
  courtTone: id => 'two-bounce:court-tone:' + id,
  customs: 'two-bounce:custom',                 // "my players" made in the creator: [{id, ...recipe}]
  sound: 'two-bounce:sound'                     // "off" when the player turned the sound off
};
const PREFIX = 'two-bounce:';
const SAVE = 'two-bounce:save';                 // native blob key (+ ':' + user hash)
const FLUSH_MS = 400;

/** @type {Map<string, string> | null} */
let memory = null;      // set when the native storage is in use
let native = null, saveKey = SAVE, timer = null;
let pending = Promise.resolve();

function local(fn, fallback = null) {
  try { return fn(globalThis.localStorage); } catch { return fallback; }
}
function read(key) {
  if (memory) return memory.get(key) ?? null;
  return local(s => s.getItem(key));
}
function write(key, value) {
  local(s => s.setItem(key, String(value)));
  if (!memory) return;
  memory.set(key, String(value));
  clearTimeout(timer);
  timer = setTimeout(flush, FLUSH_MS);
}

export function flush() {
  clearTimeout(timer);
  timer = null;
  if (!memory || !native) return Promise.resolve();
  const target = native, key = saveKey, snapshot = JSON.stringify(Object.fromEntries(memory));
  // A slow older bridge write must not overwrite a newer checkpoint.
  pending = pending.then(() => target.set(key, snapshot)).catch(() => {});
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
      if (key?.startsWith(PREFIX)) out[key] = s.getItem(key);
    }
    return out;
  }, {});
}

// nativeStore: {get(key) → Promise<string|null>, set(key, value) → Promise}; user: game login hash or null.
export async function loadStorage(nativeStore, user) {
  if (!nativeStore) return false;
  native = nativeStore;
  saveKey = user ? SAVE + ':' + user : SAVE;
  let data = parse(await native.get(saveKey));
  let moved = false;
  if (!data && user) { data = parse(await native.get(SAVE)); moved = !!data; }   // played before login existed
  if (!data) { data = localRecords(); moved = true; }                             // first run inside Toss
  memory = new Map(Object.entries(data).filter(([, v]) => typeof v === 'string'));
  if (moved && memory.size) await flush();
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', () => { if (document.hidden && timer) flush(); });
  if (typeof window !== 'undefined')
    window.addEventListener('pagehide', () => { if (timer) flush(); });
  return true;
}

export const stored = {
  story: () => parse(read(KEYS.story)),
  setStory: progress => write(KEYS.story, JSON.stringify(progress)),
  best: () => Math.max(0, Number(read(KEYS.best)) || 0),
  setBest: value => write(KEYS.best, value),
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
