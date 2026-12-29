// Kipróbáló mód: minden adat ebben a böngészőben marad (localStorage), szerver nélkül.
// Ugyanazt a felületet adja, mint a Firebase-tároló. A tréneri ablak, a kivetítő és a résztvevői lapok így is együtt játszanak.
const PRE = 'founders.demo/';

export function createDemoStore() {
  const uid = 'demo';
  const listeners = new Set();
  const fire = () => listeners.forEach(f => f());
  addEventListener('storage', e => { if (!e.key || e.key.startsWith(PRE)) fire(); });
  const read = p => { try { return JSON.parse(localStorage.getItem(PRE + p)); } catch { return null; } };
  const write = (p, d) => { localStorage.setItem(PRE + p, JSON.stringify(d)); setTimeout(fire, 0); };
  const col = p => Object.keys(localStorage).filter(k => k.startsWith(PRE + p + '/')).sort().map(k => JSON.parse(localStorage.getItem(k)));
  const watch = (fn, cb) => {
    let last = null;
    const run = () => { const v = fn(), s = JSON.stringify(v); if (s !== last) { last = s; cb(v); } };
    listeners.add(run); setTimeout(run, 0);
    return () => listeners.delete(run);
  };
  const pl = (c, p) => `${c}/players/${p}`, vw = (c, p) => `${c}/views/${p}`;
  return {
    kind: 'demo',
    async init() { return uid; },
    get uid() { return uid; },
    async createGame(code, data) { write(code + '/game', { ...data, trainerUid: uid, createdAt: Date.now() }); },
    async saveGame(code, data) { write(code + '/game', { ...data, trainerUid: uid }); },
    watchGame(code, cb) { return watch(() => read(code + '/game'), cb); },
    async joinPlayer(code, pid, name) {
      if (!read(code + '/game')) throw new Error('Nincs ilyen foglalkozás.');
      write(pl(code, pid), { playerId: pid, authUid: uid, name, joinedAt: Date.now(), lastSeenAt: Date.now(), sub: {} });
    },
    async updatePlayer(code, pid, patch) {
      const cur = read(pl(code, pid)); if (!cur) throw new Error('Nincs ilyen résztvevő.');
      for (const [k, v] of Object.entries({ ...patch, lastSeenAt: Date.now() })) {
        if (k.startsWith('sub.')) cur.sub = { ...cur.sub, [k.slice(4)]: v }; else cur[k] = v;
      }
      write(pl(code, pid), cur);
    },
    watchPlayers(code, cb) { return watch(() => col(code + '/players'), cb); },
    watchPlayer(code, pid, cb) { return watch(() => read(pl(code, pid)), cb); },
    async deletePlayer(code, pid) { localStorage.removeItem(PRE + pl(code, pid)); localStorage.removeItem(PRE + vw(code, pid)); fire(); },
    async setView(code, pid, data) { write(vw(code, pid), data); },
    watchView(code, pid, cb) { return watch(() => read(vw(code, pid)), cb); },
  };
}
