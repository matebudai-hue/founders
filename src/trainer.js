// Tréneri kezdőlap és dashboard.
import { h, qrSvg, toast, download, weightBar, dialog, choose, ask, askText, link, params, fmtShort } from './ui.js';
import * as L from './logic.js';
import { PHASES, phaseIndex, phaseOf, TEXT } from './texts.js';
import { makeCode, letters, isValidWeights, fmtNum } from './engine.js';
import { CUES, VIEWS, sceneOf, sceneIndex, nextMove, prevMove, enterScene } from './cues.js';
import { addBots, botIds, createBotRunner } from './bots.js';

const SESSIONS = 'founders.sessions' + (params.has('demo') ? '.demo' : '');
const listSessions = () => { try { return JSON.parse(localStorage.getItem(SESSIONS)) || []; } catch { return []; } };
const rememberSession = (code, title) => {
  const list = listSessions().filter(s => s.code !== code);
  list.unshift({ code, title, at: Date.now() });
  localStorage.setItem(SESSIONS, JSON.stringify(list.slice(0, 50)));
};
export const joinUrl = code => link({ j: code });

export async function startHome(store, root) {
  const demo = store.kind === 'demo';
  const title = h('input', { placeholder: 'Például Vezetőképzés, 2. nap', maxlength: 80, id: 'cim' });
  const problem = h('div', { role: 'alert' });
  const btn = h('button', { class: 'primary big', onclick: async () => {
    btn.disabled = true; problem.replaceChildren();
    const code = makeCode(), t = title.value.trim() || 'Alapítók';
    try {
      await store.init();
      await store.createGame(code, { title: t, state: L.newState(t) });
      rememberSession(code, t); location.href = link({ t: code });
    } catch (e) {
      console.error(e); btn.disabled = false;
      const perm = /permission/i.test(String(e.code || e.message));
      problem.replaceChildren(h('div', { class: 'notice' }, h('b', {}, perm ? 'A játékszerveren még hiányzik az Alapítók engedélye.' : 'Nem sikerült elérni a játékszervert.'),
        h('p', {}, perm ? 'A Firebase szabályai közé egyszer be kell illeszteni az Alapítók blokkját. Addig a kipróbáló módban mindent kipróbálhatsz.' : 'Ellenőrizd az internetkapcsolatot, és próbáld újra.'),
        h('a', { href: location.pathname + '?demo' }, 'Kipróbáló mód megnyitása')));
    }
  } }, demo ? 'Próbafoglalkozás indítása' : 'Új foglalkozás indítása');
  const list = listSessions();
  root.replaceChildren(h('main', { class: 'home' },
    h('div', { class: 'homepic', 'aria-hidden': 'true' }),
    h('div', { class: 'homebox' }, h('h1', {}, 'Alapítók'),
      demo ? h('div', { class: 'notice' }, h('b', {}, 'Kipróbáló mód'), h('p', {}, 'Minden ebben a böngészőben marad, más telefonról nem lehet belépni. Próbarésztvevőkkel egyedül is végigjátszhatod.')) : null,
      h('label', {}, 'A foglalkozás neve', title), btn, problem,
      h('h2', {}, 'Korábbi foglalkozásaim'),
      list.length ? h('ul', { class: 'sessions' }, list.map(s => h('li', {}, h('a', { href: link({ t: s.code }) }, s.title || s.code), h('span', {}, new Date(s.at).toLocaleDateString('hu-HU'))))) : h('p', {}, 'Itt jelennek meg, amiket ebből a böngészőből indítasz.'),
      demo ? h('a', { href: location.pathname + '?tr' }, 'Vissza az éles tréneri kezdőlapra') : h('a', { href: location.pathname + '?demo' }, 'Kipróbáló mód, belépő résztvevők nélkül'))));
}

export async function startTrainer(store, root, code) {
  await store.init();
  let game = null, state = null, players = [], ready = false, saveTimer = null, viewTimer = null, renderTimer = null;
  const lastViews = new Map(), runBots = createBotRunner(store, code);
  let tab = 'run', projSeen = 0;

  store.watchGame(code, g => {
    if (!g) { message('Nincs ilyen foglalkozás', 'Ellenőrizd a hivatkozást.'); return; }
    if (g.trainerUid !== store.uid) { message('Ez a foglalkozás egy másik böngészőben indult', 'Abban a böngészőben tudod vezérelni, amelyikben létrehoztad.'); return; }
    game = g;
    if (!ready) { state = g.state; ready = true; rememberSession(code, state.title); frame(); tick(); }
  }, e => { console.error(e); message('Nem sikerült megnyitni', 'Ezt a foglalkozást ebből a böngészőből nem lehet elérni.'); });
  store.watchPlayers(code, list => { players = list; tick(); }, e => console.error(e));
  const message = (t, p) => root.replaceChildren(h('main', { class: 'home' }, h('div', { class: 'homebox' }, h('h1', {}, t), h('p', {}, p), h('a', { href: link({ tr: '' }) }, 'Tréneri kezdőlap'))));

  function tick() {
    if (!ready) return;
    const r = L.reconcile(state, players);
    if (r.changed) setState(r.state, true);
    scheduleViews(); scheduleRender(); runBots(() => state, () => players);
  }
  function setState(s, quiet) {
    state = s; clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.saveGame(code, { ...game, title: state.title, state }).catch(e => { console.error(e); toast('Mentési hiba: ' + e.message); }), 120);
    if (!quiet) { scheduleViews(); scheduleRender(); runBots(() => state, () => players); }
  }
  function apply(res) {
    if (res.error) { dialog('Ezt most nem lehet', h('p', {}, res.error)); return false; }
    setState(res.state); if (res.warning) toast(res.warning); return true;
  }
  function scheduleViews() { clearTimeout(viewTimer); viewTimer = setTimeout(syncViews, 150); }
  function syncViews() {
    const bots = new Set(botIds(code));
    for (const p of players) {
      if (bots.has(p.playerId)) continue;
      const v = L.buildView(state, p), g = L.groupOf(state, p.playerId);
      if (g && !v.removed) v.draft = L.scribeDraft(state, g, players);
      const s = JSON.stringify(v);
      if (lastViews.get(p.playerId) === s) continue;
      lastViews.set(p.playerId, s);
      store.setView(code, p.playerId, v).catch(e => { console.error(e); lastViews.delete(p.playerId); });
    }
  }
  function scheduleRender() { clearTimeout(renderTimer); renderTimer = setTimeout(render, 100); }

  const name = pid => state.names[pid] || '?';
  const playerById = pid => players.find(p => p.playerId === pid);
  const online = pid => { const p = playerById(pid); return !!p && (botIds(code).includes(pid) || Date.now() - (p.lastSeenAt || 0) < 150_000); };
  const active = () => state.order.filter(p => !state.removed?.[p]);
  const btn = (label, onclick, cls) => h('button', { class: cls, onclick }, label);

  // ---------- keret: a kivetítő előnézete állandó, a többi rész újrarajzolódik ----------
  const top = h('header', { class: 'top' }), line = h('div', { class: 'line', 'aria-hidden': 'true' });
  const nowEl = h('section', { class: 'now' }), listEl = h('section'), projCtl = h('div', { class: 'pctl' }), subsBox = h('main', { class: 'subsbox' }), bar = h('footer', { class: 'bar' });
  const preview = h('iframe', { title: 'A kivetítő előnézete', tabindex: -1 });
  const run = h('main', { class: 'dash' }, h('div', { class: 'col' }, nowEl, listEl), h('aside', {}, h('div', { class: 'preview' }, preview), projCtl));
  function frame() {
    preview.src = link({ p: code, mini: '1' });
    root.replaceChildren(top, line, run, subsBox, bar);
    const fit = () => { const w = preview.parentElement.clientWidth; if (w) preview.style.transform = `scale(${w / 1280})`; };
    new ResizeObserver(fit).observe(preview.parentElement); fit();
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('founders-' + code); let was = false;
      const upd = () => { const on = projOpen(); if (on !== was) { was = on; scheduleRender(); } };
      ch.onmessage = e => { if (e.data === 'pong') { projSeen = Date.now(); upd(); } };
      const ping = () => { ch.postMessage('ping'); setTimeout(upd, 400); }; ping(); setInterval(ping, 2500);
    }
  }
  const projOpen = () => Date.now() - projSeen < 7000;
  const openProjector = () => window.open(link({ p: code }), 'founders-projector-' + code);
  function render() {
    if (!ready) return;
    const act = document.activeElement;
    if (act && root.contains(act) && act.tagName === 'SELECT') { act.addEventListener('blur', scheduleRender, { once: true }); return; }
    const y = scrollY, focus = act?.dataset?.f;
    run.classList.toggle('hide', tab !== 'run'); subsBox.classList.toggle('hide', tab === 'run');
    for (const [box, make] of [[top, topEl], [line, lineEl], [nowEl, nowPanel], [listEl, listPanel], [projCtl, projectorEl], [subsBox, tab === 'run' ? () => [] : submissionsEl], [bar, barEl]]) box.replaceChildren(...make().filter(Boolean));
    if (focus) root.querySelector(`[data-f="${focus}"]`)?.focus({ preventScroll: true });
    scrollTo(0, y);
  }

  function topEl() {
    const t = (id, label) => h('button', { class: tab === id ? 'on' : null, 'aria-pressed': String(tab === id), 'data-f': 't' + id, onclick: () => { tab = id; render(); scrollTo(0, 0); } }, label);
    return [h('h1', {}, state.title), h('div', { class: 'seg' }, t('run', 'Vezetés'), t('subs', 'Válaszok')),
      h('button', { 'data-f': 'qr', onclick: qrDialog }, 'Kód: ', h('b', {}, code)), h('button', { 'data-f': 'menu', onclick: menu }, 'Menü')];
  }
  const qrDialog = () => dialog('Belépés a játékba', h('div', { class: 'qrdlg' }, qrSvg(joinUrl(code), 6), h('p', { class: 'code' }, code), h('p', {}, h('a', { href: joinUrl(code), target: '_blank' }, 'Résztvevői ablak megnyitása itt'))), [['Bezárom', null]]);
  async function menu() {
    const act = await choose('Menü', [
      ['Ugrás másik lépésre', jumpDialog], state.groups.length ? ['Csoportok újrakeverése', reshuffle] : null, ['Új, üres csoport', () => apply(L.addGroup(state))],
      ['Saját eredmény a telefonokon', () => setState({ ...state, showSummary: !state.showSummary }), state.showSummary ? 'Most látszik, elrejtem' : 'Most rejtve van, megmutatom'],
      ['Próbarésztvevők hozzáadása', botDialog, 'Kitalált játékosok, hogy egyedül is kipróbálhasd'], ['Eredmények letöltése Excelbe', exportCsv],
      ['Foglalkozás átnevezése', async () => { const t = await askText('A foglalkozás neve', state.title); if (t) setState({ ...state, title: t }); }],
      ['Napló', () => dialog('Napló', h('ul', { class: 'log' }, (state.log || []).slice().reverse().map(l => h('li', {}, new Date(l.at).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }) + ' ', l.msg))), [['Bezárom', null]])],
    ]);
    act?.();
  }
  const exportCsv = () => download(`alapitok-${code}.csv`, L.toCsv(L.exportRows(state)));
  async function reshuffle() { if (await ask('Újrakevered a csoportokat?', 'A mostani beosztás és a kiosztott szerepek elvesznek. A beküldött válaszok megmaradnak.', 'Újrakeverem')) apply(L.autoGroups(state)); }
  async function botDialog() {
    const c = h('input', { type: 'number', min: 1, max: 20, value: active().length ? 4 : 9 });
    const n = await dialog('Próbarésztvevők', h('div', {}, h('p', {}, 'Kitalált játékosok, akik maguktól válaszolnak. Valódi tréningen ne használd, mert a válaszaik beleszámítanak az eredményekbe.'), h('label', {}, 'Hány főt kérsz?', c)), [['Mégse', null], ['Hozzáadom', () => Math.max(1, Math.min(20, Number(c.value) || 0)), 'primary']]);
    if (n) addBots(store, code, n, active().map(name)).catch(e => { console.error(e); toast('Nem sikerült hozzáadni.'); });
  }

  // ---------- haladás ----------
  async function goPhase(target, last) {
    const { errors, warnings } = L.checkPhase(state, target);
    if (errors.length) { dialog('Előbb ezt kell rendezni', h('ul', {}, errors.map(e => h('li', {}, e)))); return; }
    if (warnings.length && !(await ask(`Átlépsz ide: ${phaseOf(target).short}?`, warnings, 'Igen, átlépek'))) return;
    const res = L.openPhase(state, target);
    if (!res.error) res.state = enterScene(res.state, last ? CUES[target].scenes.length - 1 : 0);
    if (apply(res)) { tab = 'run'; scrollTo({ top: 0 }); }
  }
  const move = m => (m.kind === 'groups' ? apply(L.autoGroups(state)) : m.kind === 'scene' ? setState(enterScene(state, m.i)) : m.kind === 'export' ? exportCsv() : goPhase(m.id, m.last));
  async function jumpDialog() {
    const ci = phaseIndex(state.phase), id = await choose('Ugrás másik lépésre', PHASES.map((p, i) => [`${i + 1}. ${p.short}`, p.id, i === ci ? 'Most itt tartotok' : null, i === ci ? 'cur' : null]));
    if (id && id !== state.phase) goPhase(id);
  }
  function lineEl() { const ci = phaseIndex(state.phase); return PHASES.map((p, i) => h('i', { class: i < ci ? 'done' : i === ci ? 'on' : null })); }

  function progress() {
    const key = phaseOf(state.phase).key; if (!key || sceneIndex(state)) return null;
    if (L.GRP_KEYS.includes(key)) { const miss = state.groups.filter(g => !state.grec[g.id]?.[key]); return { done: state.groups.length - miss.length, all: state.groups.length, unit: 'csoport', miss: miss.map(g => g.name) }; }
    const all = state.groups.flatMap(g => g.members), miss = all.filter(p => !state.rec[p]?.[key]);
    return { done: all.length - miss.length, all: all.length, unit: 'fő', miss: miss.map(name) };
  }
  function nowPanel() {
    const ci = phaseIndex(state.phase), sc = sceneOf(state), sub = CUES[state.phase].scenes.length > 1;
    const f0 = state.phase === 'F0' && state.groups.length;
    return [h('button', { class: 'link stepno', 'data-f': 'jump', onclick: jumpDialog }, `${ci + 1}. lépés a ${PHASES.length}-ből`), h('h2', {}, sub ? sc.name : phaseOf(state.phase).short),
      h('p', { class: 'lead' }, f0 ? 'A csoportok kész vannak. Mindenki üljön a csoportja asztalához.' : sc.now), sc.watch ? h('p', { class: 'watch' }, sc.watch) : null,
      sc.ask ? h('p', { class: 'askq' }, h('span', {}, 'Kérdezd meg:'), sc.ask) : null];
  }

  // A képernyő alján mindig ugyanott van a következő teendő.
  function barEl() {
    if (tab !== 'run') return [h('span'), h('span'), h('button', { class: 'primary big', 'data-f': 'torun', onclick: () => { tab = 'run'; render(); scrollTo(0, 0); } }, 'Vissza a vezetéshez')];
    const m = nextMove(state), b = prevMove(state), pr = progress(), cnt = active().length, needProj = state.phase === 'F0' && !projOpen() && cnt < 4;
    const ready4 = m.kind !== 'groups' || cnt >= 4, full = !pr || pr.done === pr.all;
    const label = needProj ? 'Kivetítő megnyitása' : m.kind === 'groups' ? (ready4 ? 'Csoportok kialakítása' : 'Várjuk a résztvevőket') : m.kind === 'export' ? 'Eredmények letöltése' : `Tovább: ${m.label}`;
    const text = pr ? (full ? (pr.unit === 'fő' ? 'Mindenki kész' : 'Minden csoport kész') : `${pr.done} / ${pr.all} ${pr.unit} kész`) : state.phase === 'F0' ? (state.groups.length ? `${state.groups.length} csoport, ${cnt} fő` : cnt ? `${cnt} fő lépett be` : 'Még senki nem lépett be') : '';
    return [h('button', { class: 'back', 'data-f': 'back', disabled: !b, onclick: () => move({ ...b, last: true }) }, 'Vissza'),
      h('div', { class: 'prog', role: 'status' }, h('b', {}, text), pr && !full ? h('div', { class: 'track' }, h('i', { style: `width:${pr.done / (pr.all || 1) * 100}%` })) : null),
      h('button', { class: (full && ready4) || needProj ? 'primary big' : 'big', 'data-f': 'next', disabled: !needProj && !ready4, onclick: () => (needProj ? openProjector() : move(m)) }, label)];
  }

  // ---------- kivetítő ----------
  function projectorEl() {
    const pj = state.projector, setPj = patch => setState({ ...state, projector: { ...pj, ...patch } }), open = projOpen(), v = pj.view;
    const withG = state.groups.length > 1 && ['KT', 'K3', 'K4', 'K8'].includes(v), first = state.groups.find(x => state.grec[x.id]?.G2) || state.groups[0];
    const gsel = pj.gid || (v === 'KT' ? first?.id : ''), chip = (id, t) => h('button', { class: gsel === id ? 'on' : null, 'data-f': 'c' + id, onclick: () => setPj({ gid: id || null, pid: null }) }, t);
    const members = pj.gid ? (state.groups.find(g => g.id === pj.gid)?.members || []) : state.groups.flatMap(g => g.members);
    return [h('div', { class: 'phead' }, h('b', {}, open ? 'Ezt látják a kivetítőn' : 'A kivetítő nincs megnyitva'), open ? null : h('button', { 'data-f': 'proj', onclick: openProjector }, 'Megnyitom'), h('button', { 'data-f': 'other', onclick: viewDialog }, 'Más kép')),
      withG ? h('div', { class: 'tabs' }, v === 'KT' ? null : chip('', 'Mindegyik'), state.groups.map(g => chip(g.id, g.name))) : null,
      ['K4', 'K8'].includes(v) ? h('select', { 'aria-label': 'Kinek a válasza látszik?', onchange: e => { e.target.blur(); setPj({ pid: e.target.value || null }); } }, [['', 'Mindenki válasza látszik'], ...members.map(p => [p, `Csak ${name(p)} válasza`])].map(([x, t]) => h('option', { value: x, selected: x === (pj.pid || '') }, t))) : null,
      ['K3', 'K4', 'K8', 'K9'].includes(v) ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !pj.anon, onchange: e => setPj({ anon: !e.target.checked }) }), 'A nevek is látszanak') : null].filter(Boolean);
  }
  async function viewDialog() {
    const v = await choose('Mit vetítesz?', Object.entries(VIEWS).map(([id, t]) => [t, id, id === state.projector.view ? 'Most ez látszik' : null, id === state.projector.view ? 'cur' : null]), 'A nagy gomb innen is a következő lépésre visz.', 'cols');
    if (v) setState({ ...state, projector: { ...state.projector, view: v, step: 2, pid: null, gid: null } });
  }

  // ---------- csoportok, illetve a kivezetés menete ----------
  function listPanel() {
    const cue = CUES[state.phase];
    if (state.phase === 'F9') return [];
    if (state.phase === 'F7') { const ci = sceneIndex(state); return [h('ol', { class: 'agenda' }, cue.scenes.map((sc, i) => h('li', {}, h('button', { class: i === ci ? 'on' : i < ci ? 'done' : null, 'data-f': 's' + i, onclick: () => setState(enterScene(state, i)) }, sc.name))))]; }
    const assigned = new Set(state.groups.flatMap(g => g.members)), free = active().filter(p => !assigned.has(p)), key = phaseOf(state.phase).key, gk = key && L.GRP_KEYS.includes(key);
    const row = (pid, g) => {
      const done = key && !gk && state.rec[pid]?.[key], off = !online(pid);
      return h('li', {}, h('button', { class: 'person', 'data-f': 'p' + pid, onclick: () => personDialog(pid) }, h('span', { class: 'nm' }, name(pid)),
        g?.scribe === pid && gk ? h('span', { class: 'tag' }, 'jegyző') : null, state.roles[pid] ? h('span', { class: 'role', title: 'Alapító' }, state.roles[pid]) : null,
        done ? h('span', { class: 'st ok' }, 'kész') : off ? h('span', { class: 'st off' }, 'nincs kapcsolat') : key && g && !gk ? h('span', { class: 'st' }, 'dolgozik') : null));
    };
    return [
      free.length ? h('div', { class: 'free' }, state.groups.length ? h('div', { class: 'late' }, h('b', {}, `${free.length} fő nincs csoportban`), h('button', { 'data-f': 'place', onclick: placeFree }, 'Beosztom')) : null, h('ul', { class: 'people' }, free.map(p => row(p, null)))) : null,
      !active().length && store.kind === 'demo' ? h('button', { class: 'big', onclick: botDialog }, 'Próbarésztvevők hozzáadása') : null,
      h('div', { class: 'groups' }, state.groups.map(g => {
        const n = L.groupN(g), k = g.members.length, ok = gk && state.grec[g.id]?.[key];
        return h('div', { class: 'grp' }, h('button', { class: 'ghd', 'data-f': 'g' + g.id, onclick: () => groupDialog(g.id) }, h('h3', {}, g.name), gk ? h('span', { class: ok ? 'st ok' : 'st' }, ok ? 'kész' : 'tárgyal') : null),
          n < 4 || n > 6 ? h('p', { class: 'warn' }, `${n} fő. Egy csoportban 4–6 fő legyen.`) : k !== n ? h('p', { class: 'warn' }, `${k} fő játszik a ${n} alapítós változattal.`) : null, h('ul', { class: 'people' }, g.members.map(p => row(p, g))));
      })), state.groups.length && state.phase === 'F0' ? h('p', { class: 'tip' }, 'Koppints egy névre, ha át akarod tenni másik csoportba.') : null].filter(Boolean);
  }
  // A később érkezőket mindig a legkisebb csoportba teszi.
  function placeFree() {
    let s = state; const assigned = new Set(s.groups.flatMap(g => g.members));
    for (const p of active().filter(x => !assigned.has(x))) { const g = [...s.groups].sort((a, b) => a.members.length - b.members.length)[0]; s = L.movePlayer(s, p, g.id).state; if (phaseIndex(s.phase) <= 2 && s.groups.every(x => x.id !== g.id || (x.members.length <= 6))) s = L.setGroupN(s, g.id, s.groups.find(x => x.id === g.id).members.length).state; }
    setState(s);
  }

  async function personDialog(pid) {
    const g = L.groupOf(state, pid), n = g ? L.groupN(g) : 0; let act = null;
    const grp = h('select', { id: 'dg' }, [['', 'Csoport nélkül'], ...state.groups.map(x => [x.id, x.name])].map(([v, t]) => h('option', { value: v, selected: v === (g?.id || '') }, t)));
    const role = g ? h('select', { id: 'dr' }, [['', 'Nincs'], ...letters(n).map(l => [l, l + ' alapító'])].map(([v, t]) => h('option', { value: v, selected: v === (state.roles[pid] || '') }, t))) : null;
    const scribe = g ? h('input', { type: 'checkbox', checked: g.scribe === pid }) : null;
    const others = state.order.filter(p => p !== pid);
    const old = h('select', {}, h('option', { value: '' }, 'Válassz…'), others.map(p => h('option', { value: p }, name(p) + (state.removed?.[p] ? ' (eltávolítva)' : ''))));
    const res = await dialog(name(pid), h('div', {}, h('label', {}, 'Csoport', grp), role && phaseIndex(state.phase) >= 3 ? h('label', {}, 'Szerep (ha foglalt, cserélnek)', role) : null, scribe ? h('label', { class: 'check' }, scribe, 'Ő a jegyző, ő viszi be a közös döntést') : null,
      h('details', {}, h('summary', {}, 'Újra belépett vagy elment'), h('label', {}, 'Ha ő lépett be újra más néven, kinek a helyét vegye át?', old), h('p', {}, h('button', { onclick: e => { act = act ? null : 'remove'; e.target.textContent = act ? 'Mentéskor eltávolítom' : 'Eltávolítás a foglalkozásból'; e.target.className = act ? 'danger on' : 'danger'; }, class: 'danger' }, 'Eltávolítás a foglalkozásból')))), [['Mégse', null], ['Mentés', true, 'primary']]);
    if (!res) return;
    if (act === 'remove') { apply(L.removePlayer(state, pid)); return; }
    if (old.value) { apply(L.mergePlayer(state, old.value, pid)); return; }
    if (grp.value !== (g?.id || '')) { apply(L.movePlayer(state, pid, grp.value || null)); return; }
    if (role && role.value !== (state.roles[pid] || '')) apply(L.setRole(state, pid, role.value || null));
    if (scribe && scribe.checked !== (g.scribe === pid)) apply(L.setScribe(state, g.id, scribe.checked ? pid : null));
  }
  async function groupDialog(gid) {
    const g = state.groups.find(x => x.id === gid); let re = false;
    const nm = h('input', { value: g.name, maxlength: 40 }), num = h('select', {}, [4, 5, 6].map(k => h('option', { value: k, selected: L.groupN(g) === k }, k + ' alapító')));
    const late = phaseIndex(state.phase) >= 1;
    const res = await dialog(g.name, h('div', {}, h('label', {}, 'Név', nm), late ? h('label', {}, 'Hány alapítóval játszanak?', num) : null, phaseIndex(state.phase) < 3 ? null : h('p', {}, h('button', { onclick: e => { re = !re; e.target.textContent = re ? 'Mentéskor újrasorsolom' : 'Szerepek újrasorsolása'; } }, 'Szerepek újrasorsolása')),
      !g.members.length ? h('p', {}, 'Üres csoport, törölhető.') : null), [['Mégse', null], !g.members.length ? ['Törlés', 'del', 'danger'] : null, ['Mentés', true, 'primary']].filter(Boolean));
    if (!res) return; if (res === 'del') { apply(L.removeGroup(state, gid)); return; }
    if (nm.value.trim() && nm.value !== g.name) apply(L.renameGroup(state, gid, nm.value));
    if (late && Number(num.value) !== L.groupN(g)) apply(L.setGroupN(state, gid, Number(num.value)));
    if (re) apply(L.assignRoles(state, gid));
  }

  // ---------- beküldések ----------
  const LABEL = { D1: 'Tanácsadóként', G2: 'Közös javaslat', D3: 'Alapítóként', weak: 'Gyenge pontok', G4: 'Taggyűlés', est: 'Becslés', transfer: 'Mit visz magával' };
  function brief(key, r) {
    if (!r) return h('span', { class: 'none' }, '–');
    if (r.w) return h('div', {}, weightBar(r.w), r.text ? h('p', {}, r.text) : null);
    if (key === 'weak') return h('p', {}, r.a + (r.b ? ' / ' + r.b : ''));
    if (key === 'est') return h('p', {}, `többiek: ${r.others}, magára: ${r.self}`);
    return h('p', {}, `${r.situation} (${TEXT.tools[r.tool].toLowerCase()})`);
  }
  function submissionsEl() {
    const has = k => state.groups.some(g => (L.GRP_KEYS.includes(k) ? state.grec[g.id]?.[k] : g.members.some(p => state.rec[p]?.[k])));
    if (![...L.IND_KEYS, 'G2', 'G4'].some(has)) return [h('h2', {}, 'Válaszok'), h('p', {}, 'Még nem érkezett válasz.')];
    // Csak azok az oszlopok látszanak, amelyekre már van válasz.
    const both = has('D3') || has('G4'), cols = ['weak', 'est', 'transfer'].filter(has);
    return [h('h2', {}, 'Válaszok'), h('p', {}, 'Koppints egy válaszra, ha el akarod olvasni, ki akarod vetíteni vagy javítani kell.'), ...state.groups.map(g => {
      const r = L.groupReport(state, g), cell = (key, rec, on) => h('td', {}, h('button', { class: 'cell', onclick: on, 'aria-label': LABEL[key] }, brief(key, rec)));
      return h('div', { class: 'scroll' }, h('table', { class: 'subs' }, h('caption', {}, g.name), h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, LABEL.D1), both ? [h('th', {}, LABEL.D3), h('th', { class: 'nr' }, 'Áttett pont')] : null, cols.map(k => h('th', {}, LABEL[k])))),
        h('tbody', {}, r.members.map(m => h('tr', {}, h('th', {}, m.name, m.role ? h('small', {}, m.role + ' alapító') : null), cell('D1', m.rec.D1, () => recDialog(m.pid, 'D1')), both ? [cell('D3', m.rec.D3, () => recDialog(m.pid, 'D3')), h('td', { class: 'c big' }, m.shift13 == null ? '–' : fmtNum(m.shift13, 0))] : null, cols.map(k => cell(k, m.rec[k], () => recDialog(m.pid, k))))),
          h('tr', { class: 'grow' }, h('th', {}, 'Közös döntés'), cell('G2', r.grec.D2, () => recDialog(g.id, 'G2', true)), both ? [cell('G4', r.grec.D4, () => recDialog(g.id, 'G4', true)), h('td', { class: 'c big' }, r.shift24 == null ? '–' : fmtNum(r.shift24, 0))] : null, cols.length ? h('td', { colspan: cols.length }) : null))));
    })];
  }
  async function recDialog(id, key, isG) {
    const rec = (isG ? state.grec : state.rec)[id]?.[key], who = isG ? state.groups.find(g => g.id === id).name : name(id);
    const canShow = !isG && rec && ['D1', 'D3', 'weak'].includes(key);
    const body = !rec ? h('p', {}, 'Még nem érkezett válasz.') : h('div', {}, rec.w ? weightBar(rec.w) : null, rec.text ? h('p', { class: 'q' }, rec.text) : null, key === 'weak' ? [h('p', { class: 'q' }, rec.a), rec.b ? h('p', { class: 'q' }, rec.b) : null] : null, key === 'est' || key === 'transfer' ? brief(key, rec) : null, rec.byTrainer ? h('p', {}, 'A tréner javította.') : null);
    const res = await dialog(`${who}: ${LABEL[key].toLowerCase()}`, body, [['Bezárom', null], rec ? ['Visszaadom javításra', 're'] : null, [rec ? 'Én javítom' : 'Kitöltöm helyette', 'edit'], canShow ? ['Kivetítem', 'show', 'primary'] : null].filter(Boolean).map(b => [b[0], b[1], b[2] || 'plain']));
    if (res === 're') apply(isG ? L.reopenGroup(state, id, key, players) : L.reopen(state, id, key, players));
    if (res === 'show') setState({ ...state, projector: { ...state.projector, view: key === 'weak' ? 'K8' : 'K4', gid: null, pid: id, step: 1 } }), tab = 'run', render();
    if (res === 'edit') { const v = await editDialog(who, key, rec); if (v) apply(isG ? L.trainerEditGroup(state, id, key, v) : L.trainerEdit(state, id, key, v)); }
  }
  async function editDialog(who, key, rec) {
    const ta = (v, l) => { const t = h('textarea', { rows: 3, maxlength: 1000, value: v || '' }); return [h('label', {}, l, t), () => t.value.trim()]; };
    const num = (v, l) => { const t = h('input', { type: 'number', min: 0, max: 100, value: v ?? 0 }); return [h('label', {}, l, t), () => Math.round(Number(t.value))]; };
    let els, get;
    if (['D1', 'D3', 'G2', 'G4'].includes(key)) {
      const ws = ['Tőke', 'Munka', 'Árbevétel', 'Egyenlő rész'].map((l, i) => num(rec?.w?.[i] ?? 25, l)), t = key === 'G4' ? null : ta(rec?.text, 'Indoklás');
      els = [h('div', { class: 'four' }, ws.map(x => x[0])), t?.[0]]; get = () => ({ w: ws.map(x => x[1]()), ...(t ? { text: t[1]() } : {}) });
    } else if (key === 'weak') { const a = ta(rec?.a, 'Első gyenge pont'), b = ta(rec?.b, 'Második gyenge pont'); els = [a[0], b[0]]; get = () => ({ a: a[1](), b: b[1]() }); }
    else if (key === 'est') { const o = num(rec?.others, 'Tipp a többiekre'), s = num(rec?.self, 'Tipp magára'); els = [o[0], s[0]]; get = () => ({ others: o[1](), self: s[1]() }); }
    else { const a = ta(rec?.situation, 'Helyzet'), s = h('select', {}, TEXT.tools.map((t, i) => h('option', { value: i, selected: rec?.tool === i }, t))); els = [a[0], h('label', {}, 'Eszköz', s)]; get = () => ({ situation: a[1](), tool: Number(s.value), text: rec?.text || '' }); }
    const v = await dialog(`${who}: ${LABEL[key].toLowerCase()}`, h('div', {}, els), [['Mégse', null], ['Mentés', get, 'primary']]);
    if (v?.w && !isValidWeights(v.w)) { await dialog('Nem mentettem el', h('p', {}, 'A négy súly összege pontosan 100 legyen, egész számokkal.')); return null; }
    return v;
  }

}
