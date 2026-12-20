// Helyi tesztelés: ugyanaz a felület, mint a Firebase-tárolóé, a local.mjs szerverrel.
const POLL = 300;

function setPath(obj, dotted, value) {
  const parts = dotted.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {};
    o = o[parts[i]];
  }
  o[parts[parts.length - 1]] = value;
}

export function createLocalStore() {
  let uid = null;
  const api = async (path, body) => {
    const r = await fetch('/api/' + path, body === undefined ? { cache: 'no-store' } : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Hiba');
    return data;
  };
  const getDoc = p => api('doc?path=' + encodeURIComponent(p)).then(d => d.data);
  const putDoc = (p, data) => api('doc', { path: p, data });
  const delDoc = p => api('del', { path: p });
  const getCol = p => api('col?path=' + encodeURIComponent(p)).then(d => d.items);
  const poll = (fn, cb) => {
    let last = '__init__', stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        const v = await fn();
        const s = JSON.stringify(v);
        if (s !== last) { last = s; cb(v); }
      } catch { /* újrapróbálkozik */ }
      if (!stop) setTimeout(tick, POLL);
    };
    tick();
    return () => { stop = true; };
  };
  const g = code => 'founders/' + code;
  const pl = (code, pid) => g(code) + '/players/' + pid;
  const vw = (code, pid) => g(code) + '/views/' + pid;

  return {
    kind: 'local',
    async init() {
      uid = localStorage.getItem('founders.localUid');
      if (!uid) { uid = 'u' + Math.random().toString(36).slice(2, 12); localStorage.setItem('founders.localUid', uid); }
      return uid;
    },
    get uid() { return uid; },
    async createGame(code, data) { await putDoc(g(code), { ...data, trainerUid: uid, createdAt: Date.now() }); },
    async saveGame(code, data) { await putDoc(g(code), { ...data, trainerUid: uid }); },
    watchGame(code, cb) { return poll(() => getDoc(g(code)), cb); },
    async joinPlayer(code, pid, name) {
      if (!(await getDoc(g(code)))) throw new Error('Nincs ilyen foglalkozás.');
      await putDoc(pl(code, pid), { playerId: pid, authUid: uid, name, joinedAt: Date.now(), lastSeenAt: Date.now(), sub: {} });
    },
    async updatePlayer(code, pid, patch) {
      const cur = await getDoc(pl(code, pid));
      if (!cur) throw new Error('Nincs ilyen résztvevő.');
      for (const [k, v] of Object.entries({ ...patch, lastSeenAt: Date.now() })) setPath(cur, k, v);
      await putDoc(pl(code, pid), cur);
    },
    watchPlayers(code, cb) { return poll(() => getCol(g(code) + '/players'), cb); },
    watchPlayer(code, pid, cb) { return poll(() => getDoc(pl(code, pid)), cb); },
    async deletePlayer(code, pid) { await delDoc(pl(code, pid)); await delDoc(vw(code, pid)); },
    async setView(code, pid, data) { await putDoc(vw(code, pid), data); },
    watchView(code, pid, cb) { return poll(() => getDoc(vw(code, pid)), cb); },
  };
}
