// Próbarésztvevők: a tréner gépe játszik a nevükben, hogy egyedül is végig lehessen próbálni a gyakorlatot.
import { shares, letters, makeId, isValidWeights } from './engine.js';
import { phaseOf } from './texts.js';
import { groupOf, groupN, GRP_KEYS } from './logic.js';

const NAMES = ['Anna', 'Bence', 'Csilla', 'Dávid', 'Eszter', 'Ferenc', 'Gábor', 'Hanna', 'Imre', 'Judit', 'Kristóf', 'Luca', 'Márton', 'Nóra', 'Olivér', 'Panni', 'Réka', 'Soma', 'Tamás', 'Vera'];
const T1 = ['A befektetett pénz nélkül nem indult volna el a cég, de a munka tartotta életben.', 'Mindenki mást adott, ezért kiegyensúlyozottan súlyoztam.', 'A jövő szempontjából az árbevételt érdemes ösztönözni.', 'Az elvégzett munka a legkézzelfoghatóbb hozzájárulás.', 'Barátok, ezért fontos egy egyenlő alap mindenkinek.'];
const T3 = {
  A: 'Az én pénzem nélkül el sem indultunk volna, ezt a kockázatot meg kell fizetni.', B: 'Kétezer órát dolgoztam ebben a cégben. Ez az alapja mindennek.', C: 'Az árbevétel nagy részét én hoztam, ebből él a cég.',
  D: 'Mindenből kivettem a részem, ezt tükröznie kell az elosztásnak.', E: 'Pénzt is tettem bele, és dolgoztam is mellette.', F: 'A napi munkát végig én vittem, ezt többre értékelném.',
};
const WEAK = ['Nem számoltam azzal, aki kevesebb pénzt tudott betenni.', 'Mondhatják, hogy azt a szempontot emeltem ki, ami nekem jó.', 'Az órákat nehéz pontosan összehasonlítani.', 'Az árbevétel részben szerencse is.'];
const SIT = ['Az év végi bónuszok elosztása', 'A nyári szabadságok beosztása', 'Projektfeladatok kiosztása a csapatban', 'A képzési keret felosztása'];
const pick = (a, r) => a[Math.floor(r() * a.length)];
const norm = w => { const s = w.reduce((a, b) => a + b, 0), out = w.map(x => Math.floor(x / s * 20) * 5); let l = 100 - out.reduce((a, b) => a + b, 0); for (let i = 0; l > 0; i = (i + 1) % 4, l -= 5) out[i] += 5; return out; };

const KEY = code => 'founders.bots.' + code;
export const botIds = code => { try { return JSON.parse(localStorage.getItem(KEY(code))) || []; } catch { return []; } };

export async function addBots(store, code, count, taken) {
  const list = botIds(code), free = NAMES.filter(n => !taken.includes(n));
  for (let i = 0; i < count; i++) {
    const pid = makeId(); list.push(pid);
    await store.joinPlayer(code, pid, free[i] || 'Próba ' + (list.length));
  }
  localStorage.setItem(KEY(code), JSON.stringify(list));
}

// Mit küldene be a próbarésztvevő az adott lépésben?
export function botAnswer(state, pid, key, rnd = Math.random) {
  const g = groupOf(state, pid), n = groupN(g), role = state.roles[pid];
  const w1 = state.rec[pid]?.D1?.w, base = state.grec[g.id]?.G2?.w || [25, 25, 25, 25];
  switch (key) {
    case 'D1': return { w: norm([1 + rnd() * 3, 1 + rnd() * 3, 1 + rnd() * 3, .5 + rnd() * 2.5]), text: pick(T1, rnd) };
    case 'D3': {
      // A legtöbbjük a saját szerepének kedvező szempont felé mozdul, de nem mindenki.
      const gain = [0, 1, 2, 3].map(k => (role ? shares([0, 1, 2, 3].map(i => i === k ? 100 : 0), n)[role] : 0));
      const best = gain.indexOf(Math.max(...gain)), power = rnd() < .2 ? 0 : 20 + rnd() * 45;
      return { w: norm(base.map((x, i) => x + (i === best ? power : 0))), text: power ? T3[role] || T3.D : 'A tanácsadók javaslata szerintem igazságos, elfogadom.' };
    }
    case 'weak': return { a: pick(WEAK, rnd), b: rnd() < .6 ? pick(WEAK, rnd) : '' };
    case 'est': return { others: 5 * Math.round(3 + rnd() * 6), self: 5 * Math.round(rnd() * 4) };
    case 'transfer': return { situation: pick(SIT, rnd), tool: Math.floor(rnd() * 3), text: '' };
    case 'G2': case 'G4': {
      const ws = g.members.map(p => state.rec[p]?.[key === 'G2' ? 'D1' : 'D3']?.w).filter(isValidWeights);
      const w = norm([0, 1, 2, 3].map(i => ws.length ? ws.reduce((a, x) => a + x[i], 0) + .01 : 25));
      return key === 'G2' ? { w, text: 'Minden hozzájárulást figyelembe vettünk, és egy közös alapot is hagytunk.' } : { w };
    }
    default: return w1;
  }
}

export function createBotRunner(store, code) {
  const busy = new Set();
  return (getState, getPlayers) => {
    const s = getState(), ids = new Set(botIds(code)); if (!ids.size) return;
    for (const p of getPlayers()) {
      const pid = p.playerId; if (!ids.has(pid)) continue;
      const g = groupOf(s, pid); if (!g || !letters(groupN(g)).length) continue;
      const cur = phaseOf(s.phase).key, keys = [cur, ...Object.keys(s.reopen).filter(k => k.startsWith(pid + '|')).map(k => k.split('|')[1])];
      if (g.scribe === pid) keys.push(...Object.keys(s.reopen).filter(k => k.startsWith(g.id + '|')).map(k => k.split('|')[1]));
      for (const key of new Set(keys.filter(Boolean))) {
        const grp = GRP_KEYS.includes(key), owner = grp ? g.id : pid;
        if (grp && g.scribe !== pid) continue;
        if ((grp ? s.grec[owner] : s.rec[owner])?.[key]) continue;
        const min = s.reopen[owner + '|' + key] || 0, sub = p.sub?.[key];
        if (sub?.submitted && (sub.n || 0) > min) continue;
        const id = pid + key + min; if (busy.has(id)) continue; busy.add(id);
        setTimeout(() => {
          const st = getState();
          store.updatePlayer(code, pid, { ['sub.' + key]: { ...botAnswer(st, pid, key), n: Math.max(sub?.n || 0, min) + 1, submitted: true } }).catch(console.error).finally(() => busy.delete(id));
        }, 1200 + Math.random() * (grp ? 5000 : 3500));
      }
    }
  };
}
