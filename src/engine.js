// Alapítók – tiszta számítási modul (nincs DOM, nincs hálózat).

export const FOUNDERS = {
  A: { cap: 12, hours: 400, rev: 10 },
  B: { cap: 2, hours: 2000, rev: 10 },
  C: { cap: 2, hours: 600, rev: 60 },
  D: { cap: 4, hours: 1000, rev: 20 },
  E: { cap: 8, hours: 800, rev: 15 },
  F: { cap: 4, hours: 1600, rev: 15 },
};
export const ALL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const CRITERIA = [
  { key: 'cap', label: 'Befektetett tőke' },
  { key: 'hours', label: 'Elvégzett munka' },
  { key: 'rev', label: 'Hozott árbevétel' },
  { key: 'eq', label: 'Egyenlő alapítói rész' },
];
export const MIN_GROUP = 4;
export const MAX_GROUP = 6;
export const UNIT = 10_000; // kerekítési egység forintban

export const letters = n => ALL_LETTERS.slice(0, n);
export const profit = n => n * 10_000_000;

export function isValidWeights(w) {
  return Array.isArray(w) && w.length === 4 &&
    w.every(x => Number.isInteger(x) && x >= 0 && x <= 100) &&
    w.reduce((a, b) => a + b, 0) === 100;
}

export function weightSum(w) {
  return (w || []).reduce((a, b) => a + (Number(b) || 0), 0);
}

// Alapítónkénti részesedés forintban, 10 000 Ft-ra kerekítve a legnagyobb maradék módszerével.
export function shares(w, n) {
  const ls = letters(n);
  const total = profit(n);
  const sum = k => ls.reduce((a, l) => a + FOUNDERS[l][k], 0);
  const sCap = sum('cap'), sH = sum('hours'), sR = sum('rev');
  const raw = ls.map(l => {
    const f = FOUNDERS[l];
    return total * (w[0] / 100 * f.cap / sCap + w[1] / 100 * f.hours / sH + w[2] / 100 * f.rev / sR + w[3] / 100 / n);
  });
  const units = raw.map(x => x / UNIT);
  const floors = units.map(Math.floor);
  let left = Math.round(total / UNIT) - floors.reduce((a, b) => a + b, 0);
  const order = units.map((u, i) => ({ i, frac: u - Math.floor(u) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; k < order.length && left > 0; k++, left--) floors[order[k].i] += 1;
  const out = {};
  ls.forEach((l, i) => { out[l] = floors[i] * UNIT; });
  return out;
}

export function shift(a, b) {
  if (!isValidWeights(a) || !isValidWeights(b)) return null;
  return a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / 2;
}

export function fmtM(ft) {
  if (ft == null || Number.isNaN(ft)) return '–';
  return (ft / 1_000_000).toFixed(2).replace('.', ',') + ' M Ft';
}

export function fmtNum(x, digits = 1) {
  if (x == null || Number.isNaN(x)) return '–';
  return Number(x).toFixed(digits).replace('.', ',');
}

export const mean = xs => {
  const v = xs.filter(x => typeof x === 'number' && !Number.isNaN(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

// Csoportbontás: kiegyensúlyozott 4–6 fős csoportok. Ha nem lehetséges, null.
export function groupSizes(total) {
  if (total < MIN_GROUP) return null;
  for (let g = Math.ceil(total / MAX_GROUP); g <= Math.floor(total / MIN_GROUP); g++) {
    const base = Math.floor(total / g), extra = total % g;
    if (base >= MIN_GROUP && base + (extra ? 1 : 0) <= MAX_GROUP) {
      return Array.from({ length: g }, (_, i) => base + (i < extra ? 1 : 0));
    }
  }
  return null;
}

export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Egy résztvevő mutatói. rec: a résztvevő hivatalos adatai; g: csoport hivatalos adatai.
export function personMetrics(rec = {}, grec = {}, role, n) {
  const w1 = rec.D1?.w, w3 = rec.D3?.w, w2 = grec.D2?.w, w4 = grec.D4?.w;
  const share = w => (role && isValidWeights(w)) ? shares(w, n)[role] : null;
  return {
    shift13: shift(w1, w3),
    dist23: shift(w2, w3),
    estOthers: rec.est?.others ?? null,
    estSelf: rec.est?.self ?? null,
    shareD1: share(w1), shareD2: share(w2), shareD3: share(w3), shareD4: share(w4),
  };
}

// Vakfolt-mutatók egy csoportra: résztvevőnként a többiek valós átlaga is.
export function blindSpot(members) {
  // members: [{pid, shift13, estOthers, estSelf}]
  const rows = members.map(m => {
    const others = members.filter(o => o.pid !== m.pid).map(o => o.shift13);
    return {
      pid: m.pid,
      estOthers: m.estOthers, estSelf: m.estSelf, actualSelf: m.shift13,
      actualOthers: mean(others),
      gap: (m.estOthers != null && m.estSelf != null) ? m.estOthers - m.estSelf : null,
      under: (m.shift13 != null && m.estSelf != null) ? m.shift13 - m.estSelf : null,
    };
  });
  return {
    rows,
    avgEstOthers: mean(rows.map(r => r.estOthers)),
    avgEstSelf: mean(rows.map(r => r.estSelf)),
    avgActual: mean(rows.map(r => r.actualSelf)),
  };
}

export function makeCode(rnd = Math.random) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => abc[Math.floor(rnd() * abc.length)]).join('');
}

export function makeId(rnd = Math.random) {
  return Array.from({ length: 16 }, () => Math.floor(rnd() * 16).toString(16)).join('');
}
