// A foglalkozás állapotkezelése: beküldések befogadása, tréneri műveletek, résztvevői nézetek.
// Tiszta függvények: a bemenetet nem módosítják, új állapotot adnak vissza.
import {
  isValidWeights, letters, profit, groupSizes, shuffle, shares, personMetrics, MIN_GROUP, MAX_GROUP, blindSpot, shift, mean,
} from './engine.js';
import { PHASES, phaseIndex, keyPhase } from './texts.js';

export const clone = o => JSON.parse(JSON.stringify(o));
export const IND_KEYS = ['D1', 'D3', 'weak', 'est', 'transfer'];
export const GRP_KEYS = ['G2', 'G4'];

export function newState(title) {
  return {
    v: 1, title: title || 'Alapítók', phase: 'F0', scene: 0,
    groups: [], roles: {}, rec: {}, grec: {}, reopen: {}, names: {}, order: [], removed: {},
    showSummary: false,
    projector: { view: 'K1', gid: null, step: 1, anon: false, pid: null },
    log: [],
  };
}

const addLog = (s, msg) => { s.log = [...(s.log || []).slice(-199), { at: Date.now(), msg }]; };
export const groupOf = (s, pid) => s.groups.find(g => g.members.includes(pid)) || null;
export const groupN = g => g.n || g.members.length;
const nameOf = (s, pid) => s.names[pid] || 'Ismeretlen';

function validate(key, v) {
  if (!v || typeof v !== 'object') return false;
  const txt = x => typeof x === 'string' && x.trim().length > 0 && x.length <= 2000;
  switch (key) {
    case 'D1': case 'D3': case 'G2': return isValidWeights(v.w) && txt(v.text);
    case 'G4': return isValidWeights(v.w);
    case 'weak': return txt(v.a) && (v.b == null || v.b === '' || txt(v.b));
    case 'est': return [v.others, v.self].every(x => Number.isInteger(x) && x >= 0 && x <= 100);
    case 'transfer': return txt(v.situation) && [0, 1, 2].includes(v.tool);
    default: return false;
  }
}
function pick(key, v) {
  switch (key) {
    case 'D1': case 'D3': case 'G2': return { w: v.w.slice(), text: v.text.trim() };
    case 'G4': return { w: v.w.slice() };
    case 'weak': return { a: v.a.trim(), b: (v.b || '').trim() };
    case 'est': return { others: v.others, self: v.self };
    case 'transfer': return { situation: v.situation.trim(), tool: v.tool, text: (v.text || '').trim() };
  }
}

// Új résztvevők felvétele és a beküldések befogadása.
export function reconcile(state, players) {
  const s = clone(state);
  let changed = false;
  const cur = s.phase;
  for (const p of players) {
    const pid = p.playerId;
    if (s.removed?.[pid]) continue;
    if (!s.names[pid] || s.names[pid] !== p.name) { s.names[pid] = p.name; changed = true; }
    if (!s.order.includes(pid)) { s.order.push(pid); changed = true; }
    const sub = p.sub || {};
    const g = groupOf(s, pid);
    if (!g) continue;
    for (const key of IND_KEYS) {
      const v = sub[key];
      if (!v?.submitted) continue;
      const rk = pid + '|' + key;
      if (s.rec[pid]?.[key]) continue;
      if ((v.n || 0) <= (s.reopen[rk] || 0)) continue;
      if (cur !== keyPhase(key) && !(rk in s.reopen)) continue;
      if (!validate(key, v)) continue;
      s.rec[pid] = { ...(s.rec[pid] || {}), [key]: { ...pick(key, v), at: Date.now() } };
      delete s.reopen[rk];
      changed = true;
    }
    if (g.scribe === pid) {
      for (const key of GRP_KEYS) {
        const v = sub[key];
        if (!v?.submitted) continue;
        const rk = g.id + '|' + key;
        if (s.grec[g.id]?.[key]) continue;
        if ((v.n || 0) <= (s.reopen[rk] || 0)) continue;
        if (cur !== keyPhase(key) && !(rk in s.reopen)) continue;
        if (!validate(key, v)) continue;
        s.grec[g.id] = { ...(s.grec[g.id] || {}), [key]: { ...pick(key, v), at: Date.now(), by: pid } };
        delete s.reopen[rk];
        changed = true;
      }
    }
  }
  return { state: s, changed };
}

// ---------- Tréneri műveletek ----------
export function autoGroups(state, rnd = Math.random) {
  const s = clone(state);
  const pids = s.order.filter(pid => !s.removed?.[pid]);
  const sizes = groupSizes(pids.length);
  if (!sizes) return { state: s, error: `${pids.length} főt nem lehet 4–6 fős csoportokra bontani. Oszd be kézzel.` };
  const mixed = shuffle(pids, rnd);
  let k = 0;
  s.groups = sizes.map((size, i) => ({ id: 'g' + (i + 1), name: (i + 1) + '. csoport', members: mixed.slice(k, k += size), scribe: null, n: null }));
  s.roles = {};
  addLog(s, 'Automatikus csoportbontás: ' + sizes.join(' + ') + ' fő');
  return { state: s };
}

export function addGroup(state) {
  const s = clone(state);
  let i = 1;
  while (s.groups.some(g => g.id === 'g' + i)) i++;
  s.groups.push({ id: 'g' + i, name: i + '. csoport', members: [], scribe: null, n: null });
  return { state: s };
}

export function removeGroup(state, gid) {
  const s = clone(state);
  const g = s.groups.find(x => x.id === gid);
  if (g && g.members.length) return { state: s, error: 'Előbb helyezd át a csoport tagjait.' };
  s.groups = s.groups.filter(x => x.id !== gid);
  return { state: s };
}

export function movePlayer(state, pid, gid) {
  const s = clone(state);
  for (const g of s.groups) {
    if (g.members.includes(pid)) {
      g.members = g.members.filter(x => x !== pid);
      if (g.scribe === pid) g.scribe = null;
    }
  }
  delete s.roles[pid];
  const target = s.groups.find(g => g.id === gid);
  if (target) target.members.push(pid);
  addLog(s, `${nameOf(s, pid)} áthelyezve: ${target ? target.name : 'csoporton kívül'}`);
  const warn = phaseIndex(s.phase) >= 1 ? 'Változott a csoport létszáma. Nézd meg, mindenkinek van-e szerepe.' : null;
  return { state: s, warning: warn };
}

export function renameGroup(state, gid, name) {
  const s = clone(state);
  const g = s.groups.find(x => x.id === gid);
  if (g && name.trim()) g.name = name.trim().slice(0, 40);
  return { state: s };
}

export function setScribe(state, gid, pid) {
  const s = clone(state);
  const g = s.groups.find(x => x.id === gid);
  if (g) { g.scribe = pid || null; addLog(s, `${g.name} jegyzője: ${pid ? nameOf(s, pid) : '–'}`); }
  return { state: s };
}

export function setGroupN(state, gid, n) {
  const s = clone(state);
  const g = s.groups.find(x => x.id === gid);
  if (g && n >= MIN_GROUP && n <= MAX_GROUP) {
    g.n = n;
    for (const pid of g.members) if (s.roles[pid] && !letters(n).includes(s.roles[pid])) delete s.roles[pid];
    addLog(s, `${g.name} adatsora: ${n} alapító`);
  }
  return { state: s };
}

export function assignRoles(state, gid, rnd = Math.random) {
  const s = clone(state);
  const gs = gid ? s.groups.filter(g => g.id === gid) : s.groups;
  for (const g of gs) {
    const ls = shuffle(letters(groupN(g)), rnd);
    g.members.forEach((pid, i) => { if (ls[i]) s.roles[pid] = ls[i]; else delete s.roles[pid]; });
  }
  addLog(s, 'Szereposztás' + (gid ? ': ' + gs[0]?.name : ' minden csoportban'));
  return { state: s };
}

// Két résztvevő szerepének cseréje, vagy szabad betű kiosztása.
export function setRole(state, pid, letter) {
  const s = clone(state);
  const g = groupOf(s, pid);
  if (!g) return { state: s };
  const other = g.members.find(x => x !== pid && s.roles[x] === letter);
  const mine = s.roles[pid];
  if (other) { if (mine) s.roles[other] = mine; else delete s.roles[other]; }
  if (letter) s.roles[pid] = letter; else delete s.roles[pid];
  addLog(s, `${nameOf(s, pid)} szerepe: ${letter || '–'}`);
  return { state: s };
}

export function checkPhase(state, target) {
  const errors = [], warnings = [];
  const ti = phaseIndex(target), ci = phaseIndex(state.phase);
  if (ti < ci) warnings.push('A telefonokon is a korábbi lépés jelenik meg. A beküldött válaszok megmaradnak.');
  if (ti > ci + 1) warnings.push('Kihagysz egy vagy több lépést.');
  const assigned = new Set(state.groups.flatMap(g => g.members));
  const free = state.order.filter(p => !state.removed?.[p] && !assigned.has(p));
  if (ti >= 1 && free.length) warnings.push(`${free.length} résztvevő nincs csoportban: ${free.map(p => nameOf(state, p)).join(', ')}.`);
  if (ti >= 1) {
    if (!state.groups.length) errors.push('Még nincs csoport.');
    for (const g of state.groups) {
      const n = groupN(g);
      if (n < MIN_GROUP || n > MAX_GROUP) errors.push(`${g.name}: ${n} fő. Az alapítói adatsor 4, 5 vagy 6 főre van.`);
    }
  }
  if (ti >= 3) {
    for (const g of state.groups) if (!state.grec[g.id]?.G2) warnings.push(`${g.name}: nincs beküldött közös tanácsadói javaslat. A személyes részesedés ilyenkor egyenlő súlyozással jelenik meg.`);
  }
  // Hiányzó beküldések az aktuális fázisban
  const key = PHASES[ci]?.key;
  if (key && ti > ci) {
    if (GRP_KEYS.includes(key)) {
      const miss = state.groups.filter(g => !state.grec[g.id]?.[key]).map(g => g.name);
      if (miss.length) warnings.push('Még nem küldte be: ' + miss.join(', ') + '. Ha most továbblépsz, a válaszuk hiányozni fog.');
    } else {
      const miss = state.groups.flatMap(g => g.members).filter(p => !state.rec[p]?.[key]).map(p => nameOf(state, p));
      if (miss.length) warnings.push(`Még nem küldte be: ${miss.join(', ')}. Ha most továbblépsz, a válaszuk hiányozni fog.`);
    }
  }
  return { errors, warnings };
}

export function openPhase(state, target, rnd = Math.random) {
  let s = clone(state);
  const ti = phaseIndex(target);
  if (ti < 0) return { state: s, error: 'Ismeretlen fázis.' };
  const { errors } = checkPhase(s, target);
  if (errors.length) return { state: s, error: errors.join(' ') };
  if (ti >= 1) for (const g of s.groups) if (!g.n) g.n = g.members.length;
  if (ti >= 2) for (const g of s.groups) if (!g.scribe || !g.members.includes(g.scribe)) g.scribe = g.members[0] || null;
  if (ti >= 3) {
    for (const g of s.groups) {
      const missing = g.members.some(p => !s.roles[p]);
      if (missing) s = assignRolesKeep(s, g.id, rnd);
    }
  }
  s.phase = target;
  addLog(s, 'Lépés: ' + PHASES[ti].label);
  return { state: s };
}

// Csak a hiányzó szerepeket osztja ki, a meglévőket megtartja.
function assignRolesKeep(state, gid, rnd) {
  const s = clone(state);
  const g = s.groups.find(x => x.id === gid);
  const used = new Set(g.members.map(p => s.roles[p]).filter(Boolean));
  const free = shuffle(letters(groupN(g)).filter(l => !used.has(l)), rnd);
  for (const pid of g.members) if (!s.roles[pid] && free.length) s.roles[pid] = free.shift();
  return s;
}

export function reopen(state, pid, key, players) {
  const s = clone(state);
  const p = players.find(x => x.playerId === pid);
  const n = p?.sub?.[key]?.n || 0;
  if (s.rec[pid]) delete s.rec[pid][key];
  s.reopen[pid + '|' + key] = n;
  addLog(s, `Visszanyitva: ${nameOf(s, pid)} – ${key}`);
  return { state: s };
}

export function reopenGroup(state, gid, key, players) {
  const s = clone(state);
  const g = s.groups.find(x => x.id === gid);
  const scribe = players.find(x => x.playerId === g?.scribe);
  const n = scribe?.sub?.[key]?.n || 0;
  if (s.grec[gid]) delete s.grec[gid][key];
  s.reopen[gid + '|' + key] = n;
  addLog(s, `Visszanyitva: ${g?.name} – ${key}`);
  return { state: s };
}

// Tréneri szerkesztés: a tréner közvetlenül átírhat egy befogadott beküldést.
export function trainerEdit(state, pid, key, value) {
  const s = clone(state);
  if (!validate(key, value)) return { state: s, error: 'A megadott érték nem érvényes.' };
  s.rec[pid] = { ...(s.rec[pid] || {}), [key]: { ...pick(key, value), at: Date.now(), byTrainer: true } };
  delete s.reopen[pid + '|' + key];
  addLog(s, `Tréneri módosítás: ${nameOf(s, pid)} – ${key}`);
  return { state: s };
}

export function trainerEditGroup(state, gid, key, value) {
  const s = clone(state);
  if (!validate(key, value)) return { state: s, error: 'A megadott érték nem érvényes.' };
  s.grec[gid] = { ...(s.grec[gid] || {}), [key]: { ...pick(key, value), at: Date.now(), byTrainer: true } };
  delete s.reopen[gid + '|' + key];
  addLog(s, `Tréneri módosítás: ${s.groups.find(g => g.id === gid)?.name} – ${key}`);
  return { state: s };
}

export function removePlayer(state, pid) {
  const s = clone(state);
  for (const g of s.groups) { g.members = g.members.filter(x => x !== pid); if (g.scribe === pid) g.scribe = null; }
  delete s.roles[pid];
  s.removed = { ...(s.removed || {}), [pid]: true };
  addLog(s, `Eltávolítva: ${nameOf(s, pid)}`);
  return { state: s };
}

// Újracsatlakozás: az új bejelentkezés átveszi a régi adatait.
export function mergePlayer(state, oldPid, newPid) {
  const s = clone(state);
  for (const g of s.groups) {
    g.members = g.members.filter(x => x !== newPid).map(x => x === oldPid ? newPid : x);
    if (g.scribe === oldPid) g.scribe = newPid;
  }
  if (s.roles[oldPid]) { s.roles[newPid] = s.roles[oldPid]; delete s.roles[oldPid]; }
  if (s.rec[oldPid]) { s.rec[newPid] = s.rec[oldPid]; delete s.rec[oldPid]; }
  for (const k of Object.keys(s.reopen)) if (k.startsWith(oldPid + '|')) { s.reopen[newPid + k.slice(oldPid.length)] = 0; delete s.reopen[k]; }
  const oi = s.order.indexOf(oldPid);
  s.order = s.order.filter(x => x !== newPid);
  if (oi >= 0) s.order[s.order.indexOf(oldPid)] = newPid;
  s.removed = { ...(s.removed || {}), [oldPid]: true };
  addLog(s, `Újracsatlakozás: ${nameOf(s, newPid)} átvette ${nameOf(s, oldPid)} adatait`);
  return { state: s };
}

// ---------- Összesítések ----------
export function d2Weights(s, gid) { return s.grec[gid]?.G2?.w || null; }

export function groupReport(s, g) {
  const n = groupN(g);
  const grec = { D2: s.grec[g.id]?.G2, D4: s.grec[g.id]?.G4 };
  const members = g.members.map(pid => {
    const rec = s.rec[pid] || {};
    const role = s.roles[pid] || null;
    return { pid, name: nameOf(s, pid), role, rec, ...personMetrics(rec, grec, role, n) };
  });
  const bs = blindSpot(members);
  return {
    g, n, grec, members, blind: bs,
    shift24: shift(grec.D2?.w, grec.D4?.w),
    avgShift13: mean(members.map(m => m.shift13)),
    avgDist23: mean(members.map(m => m.dist23)),
  };
}

export function sessionReport(s) {
  const groups = s.groups.map(g => groupReport(s, g));
  const all = groups.flatMap(r => r.members);
  const rows = groups.flatMap(r => r.blind.rows);
  return {
    groups,
    avgShift13: mean(all.map(m => m.shift13)),
    avgDist23: mean(all.map(m => m.dist23)),
    avgShift24: mean(groups.map(r => r.shift24)),
    blind: { avgEstOthers: mean(rows.map(r => r.estOthers)), avgEstSelf: mean(rows.map(r => r.estSelf)), avgActual: mean(rows.map(r => r.actualSelf)) },
  };
}

// ---------- Résztvevői nézet ----------
export function buildView(s, player) {
  const pid = player.playerId;
  const pi = phaseIndex(s.phase);
  if (s.removed?.[pid]) return { v: 1, removed: true, phase: s.phase };
  const g = groupOf(s, pid);
  const view = { v: 1, phase: s.phase, title: s.title, inGroup: !!g };
  if (!g) return view;
  const n = groupN(g);
  const isScribe = g.scribe === pid;
  view.group = {
    name: g.name, n, letters: letters(n), profit: profit(n), isScribe,
    scribeName: g.scribe ? nameOf(s, g.scribe) : null, size: g.members.length,
    members: g.members.map(p => nameOf(s, p)),
  };
  const rec = s.rec[pid] || {};
  const grec = s.grec[g.id] || {};
  view.accepted = Object.fromEntries([...IND_KEYS.map(k => [k, !!rec[k]]), ...GRP_KEYS.map(k => [k, !!grec[k]])]);
  view.reopenN = {};
  view.reopened = [];
  for (const [k, v] of Object.entries(s.reopen)) {
    const [owner, key] = k.split('|');
    if (owner === pid) { view.reopenN[key] = v; view.reopened.push(key); }
    if (owner === g.id && isScribe) { view.reopenN[key] = v; view.reopened.push(key); }
  }
  view.mine = { D1: rec.D1 || null, D3: rec.D3 || null, weak: rec.weak || null, est: rec.est || null, transfer: rec.transfer || null };
  view.role = pi >= 3 ? (s.roles[pid] || null) : null;
  view.D2 = grec.G2 ? { w: grec.G2.w, text: grec.G2.text } : null;
  view.D4 = grec.G4 ? { w: grec.G4.w } : null;
  view.showSummary = (pi >= 7 && s.showSummary) || pi === 9;
  if (view.showSummary) {
    const m = personMetrics(rec, { D2: grec.G2, D4: grec.G4 }, s.roles[pid], n);
    view.summary = { role: s.roles[pid] || null, n, D1: rec.D1?.w || null, D2: grec.G2?.w || null, D3: rec.D3?.w || null, D4: grec.G4?.w || null, ...m };
    view.summary.othersAvg = mean(g.members.filter(p => p !== pid).map(p => shift(s.rec[p]?.D1?.w, s.rec[p]?.D3?.w)));
  }
  return view;
}

// A jegyző élő vázlata a csoporttagoknak (külön, gyakran változó mező).
export function scribeDraft(s, g, players) {
  const scribe = players.find(p => p.playerId === g.scribe);
  if (!scribe) return null;
  const out = {};
  for (const key of GRP_KEYS) {
    const v = scribe.sub?.[key];
    if (v && !s.grec[g.id]?.[key]) out[key] = { w: v.w || null, text: v.text || '' };
  }
  return out;
}

export function exportRows(s) {
  const head = ['Csoport', 'Becenév', 'Szerep', 'D1 tőke', 'D1 munka', 'D1 árbevétel', 'D1 egyenlő', 'D1 indoklás',
    'D2 tőke', 'D2 munka', 'D2 árbevétel', 'D2 egyenlő', 'D2 indoklás',
    'D3 tőke', 'D3 munka', 'D3 árbevétel', 'D3 egyenlő', 'D3 indoklás', '1. gyenge pont', '2. gyenge pont',
    'D4 tőke', 'D4 munka', 'D4 árbevétel', 'D4 egyenlő',
    'Tipp a többiekre', 'Tipp magára', 'Valós elmozdulás D1→D3', 'Eltérés D2→D3',
    'Részesedés D1 (Ft)', 'Részesedés D2 (Ft)', 'Részesedés D3 (Ft)', 'Részesedés D4 (Ft)',
    'Átvitel: helyzet', 'Átvitel: eszköz', 'Átvitel: szöveg'];
  const tools = ['Szabály előre rögzítése', 'Saját gyengeség leírása', 'Mindkettő'];
  const rows = [head];
  const w4 = w => w ? w : ['', '', '', ''];
  for (const r of sessionReport(s).groups) {
    for (const m of r.members) {
      const rec = m.rec;
      rows.push([r.g.name, m.name, m.role || '', ...w4(rec.D1?.w), rec.D1?.text || '',
        ...w4(r.grec.D2?.w), r.grec.D2?.text || '', ...w4(rec.D3?.w), rec.D3?.text || '',
        rec.weak?.a || '', rec.weak?.b || '', ...w4(r.grec.D4?.w),
        rec.est?.others ?? '', rec.est?.self ?? '', m.shift13 ?? '', m.dist23 ?? '',
        m.shareD1 ?? '', m.shareD2 ?? '', m.shareD3 ?? '', m.shareD4 ?? '',
        rec.transfer?.situation || '', rec.transfer ? tools[rec.transfer.tool] : '', rec.transfer?.text || '']);
    }
  }
  return rows;
}

export function toCsv(rows) {
  const esc = v => { const t = String(v ?? ''); return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  return '\ufeff' + rows.map(r => r.map(esc).join(';')).join('\r\n');
}

export { shares };
