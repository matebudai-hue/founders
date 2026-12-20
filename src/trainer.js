// Tréneri kezdőlap és dashboard.
import { h, qrSvg, toast, download, wText } from './ui.js';
import * as L from './logic.js';
import { PHASES, phaseIndex, phaseOf } from './texts.js';
import { makeCode, letters, isValidWeights } from './engine.js';

const SESSIONS = 'founders.sessions';
const listSessions = () => { try { return JSON.parse(localStorage.getItem(SESSIONS)) || []; } catch { return []; } };
const rememberSession = (code, title) => {
  const list = listSessions().filter(s => s.code !== code);
  list.unshift({ code, title, at: Date.now() });
  localStorage.setItem(SESSIONS, JSON.stringify(list.slice(0, 50)));
};
export const baseUrl = () => location.origin + location.pathname;
export const joinUrl = code => baseUrl() + '?j=' + code;

export async function startHome(store, root) {
  await store.init();
  const title = h('input', { placeholder: 'Pl. Telekom vezetőképzés, 2. nap', maxlength: 80 });
  const btn = h('button', { class: 'primary', onclick: async () => {
    btn.disabled = true;
    const code = makeCode();
    const t = title.value.trim() || 'Alapítók';
    try {
      await store.createGame(code, { title: t, state: L.newState(t) });
      rememberSession(code, t);
      location.href = baseUrl() + '?t=' + code;
    } catch (e) { console.error(e); toast('Nem sikerült létrehozni a foglalkozást.'); btn.disabled = false; }
  } }, 'Új foglalkozás indítása');
  const list = listSessions();
  root.replaceChildren(h('main', { class: 'narrow' },
    h('h1', {}, 'Alapítók'), h('p', { class: 'muted' }, 'Tréneri kezdőlap'),
    h('label', {}, 'A foglalkozás neve', title), btn,
    h('h2', {}, 'Foglalkozásaim ebben a böngészőben'),
    list.length ? h('ul', { class: 'sessions' }, list.map(s => h('li', {},
      h('a', { href: baseUrl() + '?t=' + s.code }, s.title || s.code), ' ', h('span', { class: 'muted' }, s.code + ' · ' + new Date(s.at).toLocaleDateString('hu-HU')))))
      : h('p', { class: 'muted' }, 'Még nincs foglalkozás.'),
    h('p', { class: 'muted small' }, 'Résztvevőként a tréner által kivetített QR-kóddal lehet belépni.')));
}

export async function startTrainer(store, root, code) {
  await store.init();
  let game = null, state = null, players = [], ready = false;
  let saveTimer = null, viewTimer = null, renderTimer = null;
  const lastViews = new Map();
  const open = new Set();
  let selPhase = null;

  root.addEventListener('change', e => { if (e.target.tagName === 'SELECT') setTimeout(() => e.target.blur(), 0); }, true);
  store.watchGame(code, g => {
    if (!g) { root.replaceChildren(h('main', { class: 'narrow' }, h('h2', {}, 'Nincs ilyen foglalkozás.'), h('a', { href: baseUrl() }, 'Vissza'))); return; }
    if (g.trainerUid !== store.uid) {
      root.replaceChildren(h('main', { class: 'narrow' }, h('h2', {}, 'Ez a foglalkozás egy másik böngészőben indult.'),
        h('p', {}, 'A tréneri vezérlés annál a böngészőnél van, amelyikben a foglalkozást létrehoztad.'), h('a', { href: baseUrl() }, 'Kezdőlap')));
      return;
    }
    game = g;
    if (!ready) { state = g.state; ready = true; rememberSession(code, state.title); tick(); }
  }, e => console.error(e));
  store.watchPlayers(code, list => { players = list; tick(); }, e => console.error(e));

  function tick() {
    if (!ready) return;
    const r = L.reconcile(state, players);
    if (r.changed) setState(r.state, true);
    scheduleViews();
    scheduleRender();
  }
  function setState(s, quiet) {
    state = s;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.saveGame(code, { ...game, title: state.title, state }).catch(e => { console.error(e); toast('Mentési hiba: ' + e.message); }), 120);
    if (!quiet) { scheduleViews(); scheduleRender(); }
  }
  function apply(res) {
    if (res.error) { alert(res.error); return false; }
    setState(res.state);
    if (res.warning) toast(res.warning);
    return true;
  }
  function scheduleViews() { clearTimeout(viewTimer); viewTimer = setTimeout(syncViews, 150); }
  async function syncViews() {
    for (const p of players) {
      const v = L.buildView(state, p);
      const g = L.groupOf(state, p.playerId);
      if (g && !v.removed) v.draft = L.scribeDraft(state, g, players);
      const s = JSON.stringify(v);
      if (lastViews.get(p.playerId) === s) continue;
      lastViews.set(p.playerId, s);
      store.setView(code, p.playerId, v).catch(e => { console.error(e); lastViews.delete(p.playerId); });
    }
  }
  function scheduleRender() { clearTimeout(renderTimer); renderTimer = setTimeout(render, 120); }

  const name = pid => state.names[pid] || '?';
  const playerById = pid => players.find(p => p.playerId === pid);
  const online = pid => { const p = playerById(pid); return p && Date.now() - (p.lastSeenAt || 0) < 150_000; };

  // ---------- megjelenítés ----------
  function render() {
    if (!ready) return;
    const y = window.scrollY;
    const act = document.activeElement;
    if (act && root.contains(act) && act.tagName === 'SELECT') { setTimeout(scheduleRender, 800); return; } // nyitott lenyíló közben nem rajzol újra
    root.replaceChildren(h('main', { class: 'dash' },
      headerEl(), phaseEl(), projectorEl(), groupsEl(), submissionsEl(), logEl()));
    window.scrollTo(0, y);
  }

  function headerEl() {
    const url = joinUrl(code);
    return h('section', { class: 'panel head' },
      h('div', {}, h('h1', {}, state.title), h('p', {}, 'Kód: ', h('b', { class: 'code' }, code), ' · ', h('a', { href: url, target: '_blank' }, url)),
        h('p', { class: 'muted' }, `${state.order.filter(p => !state.removed?.[p]).length} résztvevő csatlakozott`),
        h('div', { class: 'actions' },
          h('button', { onclick: () => window.open(baseUrl() + '?p=' + code, 'founders-projector-' + code) }, 'Kivetítő ablak megnyitása'),
          h('button', { onclick: () => download(`alapitok-${code}.csv`, L.toCsv(L.exportRows(state))) }, 'Export (Excel/CSV)'),
          h('button', { onclick: () => { const t = prompt('A foglalkozás neve:', state.title); if (t && t.trim()) setState({ ...state, title: t.trim().slice(0, 80) }); } }, 'Átnevezés'),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.showSummary, onchange: e => setState({ ...state, showSummary: e.target.checked }) }), 'Saját összegzés a telefonon a kivezetéstől'))),
      h('div', { class: 'qrbox' }, qrSvg(url, 4)));
  }

  function phaseEl() {
    const ci = phaseIndex(state.phase);
    const next = PHASES[ci + 1];
    const go = target => {
      const { errors, warnings } = L.checkPhase(state, target);
      if (errors.length) { alert(errors.join('\n')); return; }
      if (warnings.length && !confirm(warnings.join('\n\n') + '\n\nFolytatod?')) return;
      apply(L.openPhase(state, target));
    };
    const sel = h('select', { onchange: e => { selPhase = e.target.value; } },
      PHASES.map(p => h('option', { value: p.id, selected: (selPhase || state.phase) === p.id }, p.id + ' – ' + p.label)));
    return h('section', { class: 'panel' },
      h('h2', {}, 'Fázis'),
      h('div', { class: 'phase-now' }, h('span', { class: 'pill' }, state.phase), ' ', phaseOf(state.phase).label, ' ', statusLine()),
      h('div', { class: 'actions' },
        next ? h('button', { class: 'primary', onclick: () => go(next.id) }, `Következő: ${next.label}`) : null,
        h('span', { class: 'muted' }, 'Ugrás:'), sel, h('button', { onclick: () => go(sel.value) }, 'Megnyitás')));
  }

  function statusLine() {
    const key = phaseOf(state.phase).key;
    if (!key) return null;
    if (L.GRP_KEYS.includes(key)) {
      const done = state.groups.filter(g => state.grec[g.id]?.[key]).length;
      return h('span', { class: 'muted' }, `· ${done}/${state.groups.length} csoport küldte be`);
    }
    const all = state.groups.flatMap(g => g.members);
    const done = all.filter(p => state.rec[p]?.[key]).length;
    return h('span', { class: 'muted' }, `· ${done}/${all.length} fő küldte be`);
  }

  function projectorEl() {
    const pj = state.projector;
    const setPj = patch => setState({ ...state, projector: { ...pj, ...patch } });
    const views = [['K1', 'Csatlakozás'], ['K2', 'Állapot'], ['K3', 'Négy döntés'], ['K4', 'Indoklások'], ['K5', 'Vakfolt'],
      ['K6', 'Csoportok'], ['K7', 'A két eszköz'], ['K8', 'Gyenge pontok'], ['K9', 'Átvitel'], ['K0', 'Elsötétítés']];
    const groupSel = h('select', { onchange: e => setPj({ gid: e.target.value || null, pid: null }) },
      h('option', { value: '' }, 'Összes csoport'), state.groups.map(g => h('option', { value: g.id, selected: pj.gid === g.id }, g.name)));
    const members = pj.gid ? (state.groups.find(g => g.id === pj.gid)?.members || []) : state.groups.flatMap(g => g.members);
    const pidSel = h('select', { onchange: e => setPj({ pid: e.target.value || null }) },
      h('option', { value: '' }, 'Mindenki'), members.map(p => h('option', { value: p, selected: pj.pid === p }, name(p))));
    return h('section', { class: 'panel' }, h('h2', {}, 'Kivetítő'),
      h('div', { class: 'tabs' }, views.map(([id, label]) => h('button', { class: pj.view === id ? 'on' : null, onclick: () => setPj({ view: id, step: 1 }) }, label))),
      h('div', { class: 'actions' }, 'Csoport: ', groupSel, ' Résztvevő: ', pidSel,
        pj.view === 'K3' ? h('button', { onclick: () => setPj({ step: pj.step === 2 ? 1 : 2 }) }, pj.step === 2 ? 'Csak a tanácsadói döntések' : 'Alapítói döntések felfedése') : null,
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: pj.anon, onchange: e => setPj({ anon: e.target.checked }) }), 'Név nélkül')));
  }

  function keyStatus(pid, key) {
    if (state.rec[pid]?.[key]) return h('span', { class: 'st ok', title: 'Beküldve' }, '✓');
    const sub = playerById(pid)?.sub?.[key];
    if (sub && !sub.submitted) return h('span', { class: 'st draft', title: 'Dolgozik rajta' }, '…');
    return h('span', { class: 'st no', title: 'Még nincs' }, '–');
  }

  function groupsEl() {
    const assigned = new Set(state.groups.flatMap(g => g.members));
    const free = state.order.filter(p => !state.removed?.[p] && !assigned.has(p));
    const curKey = phaseOf(state.phase).key;
    const moveSel = pid => h('select', { onchange: e => { if (e.target.value !== '') apply(L.movePlayer(state, pid, e.target.value === '-' ? null : e.target.value)); } },
      h('option', { value: '' }, 'Áthelyezés…'), state.groups.map(g => h('option', { value: g.id }, g.name)), h('option', { value: '-' }, 'Csoporton kívülre'));
    const memberHead = () => h('thead', {}, h('tr', {}, h('th', {}, 'Név'), h('th', {}, 'Szerep'), h('th', {}, 'Kész'), h('th', {}, 'Csoport'), h('th', {}, '')));
    const playerRow = (pid, g) => h('tr', {},
      h('td', {}, h('span', { class: online(pid) ? 'dot on' : 'dot' }), name(pid), g && g.scribe === pid ? h('span', { class: 'tag' }, 'jegyző') : null),
      g ? h('td', {}, h('select', { onchange: e => apply(L.setRole(state, pid, e.target.value || null)) },
        h('option', { value: '' }, '–'), letters(L.groupN(g)).map(l => h('option', { value: l, selected: state.roles[pid] === l }, l)))) : h('td', {}),
      h('td', {}, curKey && !L.GRP_KEYS.includes(curKey) ? keyStatus(pid, curKey) : ''),
      h('td', {}, moveSel(pid)),
      h('td', {}, h('select', { onchange: e => {
        const v = e.target.value; e.target.value = '';
        if (v === 'merge') mergeDialog(pid);
        if (v === 'remove' && confirm(`Eltávolítod: ${name(pid)}?`)) apply(L.removePlayer(state, pid));
      } }, h('option', { value: '' }, 'Egyéb…'), h('option', { value: 'merge' }, 'Összevonás (újracsatlakozás)'), h('option', { value: 'remove' }, 'Eltávolítás'))));
    return h('section', { class: 'panel' }, h('h2', {}, 'Csoportok'),
      h('div', { class: 'actions' },
        h('button', { onclick: () => { if (!state.groups.length || confirm('Az automatikus bontás felülírja a mostani csoportokat és szerepeket. Folytatod?')) apply(L.autoGroups(state)); } }, 'Automatikus csoportbontás'),
        h('button', { onclick: () => apply(L.addGroup(state)) }, 'Új csoport'),
        h('button', { onclick: () => { if (confirm('Minden csoportban újrasorsolod a szerepeket?')) apply(L.assignRoles(state, null)); } }, 'Szerepek sorsolása mindenhol')),
      h('div', { class: 'groups' }, state.groups.map(g => h('div', { class: 'gcard' },
        h('div', { class: 'ghead' }, h('b', {}, g.name), ` · ${g.members.length} fő`,
          curKey && L.GRP_KEYS.includes(curKey) ? h('span', {}, ' · ', state.grec[g.id]?.[curKey] ? '✓ beküldve' : 'még nincs beküldve') : null),
        h('div', { class: 'actions' },
          'Jegyző: ', h('select', { onchange: e => apply(L.setScribe(state, g.id, e.target.value || null)) },
            h('option', { value: '' }, '–'), g.members.map(p => h('option', { value: p, selected: g.scribe === p }, name(p)))),
          ' Adatsor: ', h('select', { onchange: e => apply(L.setGroupN(state, g.id, Number(e.target.value))) },
            [4, 5, 6].map(n => h('option', { value: n, selected: L.groupN(g) === n }, n + ' alapító'))),
          h('button', { class: 'small', onclick: () => apply(L.assignRoles(state, g.id)) }, 'Szerepek sorsolása'),
          h('button', { class: 'small', onclick: () => { const t = prompt('Csoport neve:', g.name); if (t) apply(L.renameGroup(state, g.id, t)); } }, 'Átnevezés'),
          !g.members.length ? h('button', { class: 'small danger', onclick: () => apply(L.removeGroup(state, g.id)) }, 'Törlés') : null),
        h('table', { class: 'data members' }, memberHead(), h('tbody', {}, g.members.map(p => playerRow(p, g))))))),
      free.length ? h('div', { class: 'gcard free' }, h('b', {}, 'Csoporton kívül'), h('table', { class: 'data members' }, memberHead(), h('tbody', {}, free.map(p => playerRow(p, null))))) : null);
  }

  function mergeDialog(newPid) {
    const others = state.order.filter(p => p !== newPid);
    const list = others.map((p, i) => `${i + 1}. ${name(p)}${state.removed?.[p] ? ' (eltávolítva)' : ''}`).join('\n');
    const ans = prompt(`${name(newPid)} melyik korábbi résztvevő adatait vegye át? (újracsatlakozás)\nÍrd be a sorszámot:\n\n${list}`);
    const i = Number(ans) - 1;
    if (!Number.isInteger(i) || !others[i]) return;
    if (confirm(`${name(newPid)} átveszi ${name(others[i])} csoportját, szerepét és döntéseit. Folytatod?`)) apply(L.mergePlayer(state, others[i], newPid));
  }

  const KEY_LABEL = { D1: 'Egyéni tanácsadói', G2: 'Közös tanácsadói', D3: 'Egyéni alapítói', weak: 'Gyenge pontok', G4: 'Taggyűlés', est: 'Becslés', transfer: 'Átvitel' };
  function recText(key, r) {
    if (!r) return '–';
    switch (key) {
      case 'D1': case 'D3': case 'G2': return wText(r.w) + (r.text ? ' — ' + r.text : '');
      case 'G4': return wText(r.w);
      case 'weak': return '1. ' + r.a + (r.b ? '  2. ' + r.b : '');
      case 'est': return `többiek: ${r.others}, maga: ${r.self}`;
      case 'transfer': return r.situation + ' → ' + ['Szabály előre', 'Saját gyengeség', 'Mindkettő'][r.tool] + (r.text ? ' (' + r.text + ')' : '');
    }
  }
  function editPrompt(key, cur) {
    const ask = (q, d) => { const a = prompt(q, d ?? ''); if (a === null) throw new Error('mégse'); return a; };
    const askW = d => ask('Súlyok (tőke, munka, árbevétel, egyenlő), összesen 100:', (d || [25, 25, 25, 25]).join(', ')).split(/[,;\s]+/).filter(Boolean).map(Number);
    try {
      switch (key) {
        case 'D1': case 'D3': case 'G2': { const w = askW(cur?.w); if (!isValidWeights(w)) { alert('A súlyok összege legyen 100, egész számokkal.'); return null; } return { w, text: ask('Indoklás:', cur?.text) }; }
        case 'G4': { const w = askW(cur?.w); if (!isValidWeights(w)) { alert('A súlyok összege legyen 100.'); return null; } return { w }; }
        case 'weak': return { a: ask('1. gyenge pont:', cur?.a), b: ask('2. gyenge pont:', cur?.b) };
        case 'est': return { others: Number(ask('Tipp a többiekre (0–100):', cur?.others)), self: Number(ask('Tipp magára (0–100):', cur?.self)) };
        case 'transfer': return { situation: ask('Helyzet:', cur?.situation), tool: Number(ask('Eszköz: 0 = szabály előre, 1 = saját gyengeség, 2 = mindkettő', cur?.tool ?? 0)), text: ask('Megjegyzés:', cur?.text) };
      }
    } catch { return null; }
  }

  function submissionsEl() {
    const show = open.has('subs');
    return h('section', { class: 'panel' }, h('h2', {}, 'Beküldések ',
      h('button', { class: 'small', onclick: () => { show ? open.delete('subs') : open.add('subs'); render(); } }, show ? 'Elrejtés' : 'Megnyitás')),
      show ? state.groups.map(g => h('div', { class: 'gcard' }, h('b', {}, g.name),
        h('table', { class: 'data subs' },
          h('tbody', {},
            ['G2', 'G4'].map(key => h('tr', { class: 'grow' }, h('td', {}, 'Csoport'), h('td', {}, KEY_LABEL[key]), h('td', {}, recText(key, state.grec[g.id]?.[key])),
              h('td', {}, h('button', { class: 'small', onclick: () => apply(L.reopenGroup(state, g.id, key, players)) }, 'Visszanyit'),
                h('button', { class: 'small', onclick: () => { const v = editPrompt(key, state.grec[g.id]?.[key]); if (v) apply(L.trainerEditGroup(state, g.id, key, v)); } }, 'Szerkeszt')))),
            g.members.flatMap(pid => L.IND_KEYS.map((key, i) => h('tr', {},
              h('td', {}, i === 0 ? name(pid) + (state.roles[pid] ? ` (${state.roles[pid]})` : '') : ''),
              h('td', {}, KEY_LABEL[key]), h('td', {}, recText(key, state.rec[pid]?.[key])),
              h('td', {}, h('button', { class: 'small', onclick: () => apply(L.reopen(state, pid, key, players)) }, 'Visszanyit'),
                h('button', { class: 'small', onclick: () => { const v = editPrompt(key, state.rec[pid]?.[key]); if (v) apply(L.trainerEdit(state, pid, key, v)); } }, 'Szerkeszt'))))))))) : null);
  }

  function logEl() {
    const show = open.has('log');
    return h('section', { class: 'panel' }, h('h2', {}, 'Napló ',
      h('button', { class: 'small', onclick: () => { show ? open.delete('log') : open.add('log'); render(); } }, show ? 'Elrejtés' : 'Megnyitás')),
      show ? h('ul', { class: 'log' }, (state.log || []).slice().reverse().map(l => h('li', {}, new Date(l.at).toLocaleTimeString('hu-HU'), ' – ', l.msg))) : null);
  }
}
