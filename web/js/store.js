// 保存層：Macアプリ内ではネイティブ（Application Support）、ブラウザではIndexedDB
const bridge = window.webkit?.messageHandlers?.store;
export const isNative = !!bridge;

let dbp;
// IndexedDBが使えない環境ではメモリ上に保持（ページを閉じると消える）
const mem = new Map();
export let persistent = true;
function idb() {
  if (!dbp) dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { persistent = false; return rej(new Error('no idb')); }
    let r;
    try { r = indexedDB.open('apcbt', 1); } catch (e) { persistent = false; return rej(e); }
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => { persistent = false; rej(r.error); };
  });
  return dbp;
}
async function tx(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction('kv', mode);
    const req = fn(t.objectStore('kv'));
    t.oncomplete = () => res(req ? req.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export const kv = {
  async get(k) {
    if (bridge) return (await bridge.postMessage({ op: 'get', key: k })) ?? null;
    try { return (await tx('readonly', (s) => s.get(k))) ?? null; } catch { return mem.get(k) ?? null; }
  },
  async set(k, v) {
    mem.set(k, v);
    if (bridge) return bridge.postMessage({ op: 'set', key: k, value: v });
    try { return await tx('readwrite', (s) => s.put(v, k)); } catch { persistent = false; }
  },
  async del(k) {
    mem.delete(k);
    if (bridge) return bridge.postMessage({ op: 'del', key: k });
    try { return await tx('readwrite', (s) => s.delete(k)); } catch { persistent = false; }
  },
  async keys(prefix = '') {
    if (bridge) return (await bridge.postMessage({ op: 'keys', key: prefix })) || [];
    let all;
    try { all = await tx('readonly', (s) => s.getAllKeys()); } catch { all = [...mem.keys()]; }
    return all.filter((k) => String(k).startsWith(prefix));
  },
};

export function b64encode(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}
export function b64decode(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getJSON(k, def = null) {
  const v = await kv.get(k);
  if (v == null) return def;
  try { return JSON.parse(v); } catch { return def; }
}
const setJSON = (k, v) => kv.set(k, JSON.stringify(v));

// ---- 問題セット ----
export async function listSets() {
  const ks = await kv.keys('set:');
  const out = [];
  for (const k of ks) { const s = await getJSON(k); if (s) out.push(s); }
  return out.sort((a, b) => (a.builtin ? 1 : 0) - (b.builtin ? 1 : 0) || b.createdAt - a.createdAt);
}
export const getSet = (id) => getJSON('set:' + id);
export const saveSet = (set) => setJSON('set:' + set.id, set);
export async function deleteSet(set) {
  await kv.del('set:' + set.id);
  if (set.problemPdf) await kv.del('pdf:' + set.problemPdf);
  if (set.answerPdf) await kv.del('pdf:' + set.answerPdf);
}

// ---- PDF ----
export async function savePdf(key, bytes) {
  return kv.set('pdf:' + key, bridge ? b64encode(bytes) : bytes);
}
export async function loadPdf(key) {
  const v = await kv.get('pdf:' + key);
  if (v == null) return null;
  return typeof v === 'string' ? b64decode(v) : v;
}

// ---- 履歴 ----
export async function listHistory() {
  const ks = await kv.keys('hist:');
  const out = [];
  for (const k of ks) { const s = await getJSON(k); if (s) out.push(s); }
  return out.sort((a, b) => b.startedAt - a.startedAt);
}
export const getAttempt = (id) => getJSON('hist:' + id);
export const saveAttempt = (a) => setJSON('hist:' + a.id, a);
export const deleteAttempt = (id) => kv.del('hist:' + id);

// ---- 中断セッション・設定 ----
export const loadSession = () => getJSON('session');
export const saveSession = (s) => setJSON('session', s);
export const clearSession = () => kv.del('session');

const DEFAULT_SETTINGS = { name: '応用 太郎', strictKeys: true, ime: 'romaji', loggedIn: false };
export async function loadSettings() { return { ...DEFAULT_SETTINGS, ...(await getJSON('settings', {})) }; }
export const saveSettings = (s) => setJSON('settings', s);
