// Tréneri kezdőlap és dashboard.
import { h, qrSvg, toast, download, weightBar, dialog, ask, askText, link, params, fmtShort } from './ui.js';
import * as L from './logic.js';
import { PHASES, phaseIndex, phaseOf, TEXT } from './texts.js';
import { makeCode, letters, isValidWeights, fmtNum } from './engine.js';
import { CUES, VIEWS, REVEAL } from './cues.js';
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
  let showLog = false, showSubs = true;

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
  const top = h('header', { class: 'top' }), steps = h('nav', { class: 'steps', 'aria-label': 'Fázisok' });
  const nowEl = h('section', { class: 'now' }), groupsBox = h('section'), projCtl = h('div'), subsBox = h('section', { class: 'wide' }), foot = h('section', { class: 'wide' });
  const preview = h('iframe', { title: 'A kivetítő előnézete', tabindex: -1 });
  function frame() {
    preview.src = link({ p: code, mini: '1' });
    root.replaceChildren(top, steps, h('main', { class: 'dash' },
      h('div', { class: 'col' }, nowEl, groupsBox),
      h('aside', {}, h('h2', {}, 'Kivetítő'), h('div', { class: 'preview' }, preview), projCtl), subsBox, foot));
    const fit = () => { const w = preview.parentElement.clientWidth; preview.style.transform = `scale(${w / 1280})`; };
    new ResizeObserver(fit).observe(preview.parentElement); fit();
  }
  function render() {
    if (!ready) return;
    const act = document.activeElement;
    if (act && root.contains(act) && act.tagName === 'SELECT') { act.addEventListener('blur', scheduleRender, { once: true }); return; }
    const y = scrollY, focus = act?.dataset?.f;
    for (const [box, make] of [[top, topEl], [steps, stepsEl], [nowEl, nowPanel], [groupsBox, groupsEl], [projCtl, projectorEl], [subsBox, submissionsEl], [foot, logEl]]) box.replaceChildren(...make().filter(Boolean));
    if (focus) root.querySelector(`[data-f="${focus}"]`)?.focus({ preventScroll: true });
    scrollTo(0, y);
  }

  function topEl() {
    return [h('div', { class: 'ttl' }, h('h1', {}, state.title), btn('Átnevezés', async () => { const t = await askText('A foglalkozás neve', state.title); if (t) setState({ ...state, title: t }); }, 'link')),
      h('div', { class: 'codebox' }, h('span', {}, 'Kód'), h('b', {}, code)),
      h('div', { class: 'actions' }, btn('Belépési QR-kód', () => dialog('Belépés a játékba', h('div', { class: 'qrdlg' }, qrSvg(joinUrl(code), 6), h('p', {}, h('a', { href: joinUrl(code), target: '_blank' }, joinUrl(code)))))),
        btn('Próbarésztvevők', botDialog), btn('Excel-export', () => download(`alapitok-${code}.csv`, L.toCsv(L.exportRows(state)))),
        btn('Kivetítő megnyitása', () => window.open(link({ p: code }), 'founders-projector-' + code), 'primary'))];
  }
  async function botDialog() {
    const c = h('input', { type: 'number', min: 1, max: 20, value: active().length ? 4 : 9, 'aria-label': 'Hány próbarésztvevő?' });
    const n = await dialog('Próbarésztvevők', h('div', {}, h('p', {}, 'Kitalált résztvevők, akik maguktól beküldik a válaszaikat. Így egyedül is végigpróbálhatod a játékot. Valódi tréningen ne használd, mert a válaszaik beleszámítanak az eredményekbe.'), h('label', {}, 'Hány főt kérsz?', c),
      h('p', {}, 'Te is beléphetsz melléjük: ', h('a', { href: joinUrl(code), target: '_blank' }, 'résztvevői ablak megnyitása'))), [['Mégse', null], ['Hozzáadom', () => Math.max(1, Math.min(20, Number(c.value) || 0)), 'primary']]);
    if (n) addBots(store, code, n, active().map(name)).catch(e => { console.error(e); toast('Nem sikerült hozzáadni.'); });
  }

  async function goPhase(target) {
    const { errors, warnings } = L.checkPhase(state, target);
    if (errors.length) { dialog('Előbb ezt kell rendezni', h('ul', {}, errors.map(e => h('li', {}, e)))); return; }
    if (warnings.length && !(await ask(`Indulhat: ${phaseOf(target).label}?`, warnings, 'Igen, indulhat'))) return;
    const res = L.openPhase(state, target);
    // A kivetítő a fázishoz illő első képre vált; a tréner bármikor átállíthatja.
    if (!res.error) res.state.projector = { ...res.state.projector, view: CUES[target].views[0], step: 1, pid: null };
    apply(res); scrollTo({ top: 0 });
  }
  function stepsEl() {
    const ci = phaseIndex(state.phase);
    return PHASES.map((p, i) => h('button', { class: i === ci ? 'on' : i < ci ? 'done' : null, 'aria-current': i === ci ? 'step' : null, title: p.label, onclick: () => { if (i !== ci) goPhase(p.id); } }, h('span', {}, p.short)));
  }

  function progress() {
    const key = phaseOf(state.phase).key;
    if (!key) return state.phase === 'F0' ? { text: `${active().length} fő lépett be`, done: 0, all: 0, miss: [] } : null;
    if (L.GRP_KEYS.includes(key)) { const miss = state.groups.filter(g => !state.grec[g.id]?.[key]); return { done: state.groups.length - miss.length, all: state.groups.length, unit: 'csoport', miss: miss.map(g => g.name) }; }
    const all = state.groups.flatMap(g => g.members), miss = all.filter(p => !state.rec[p]?.[key]);
    return { done: all.length - miss.length, all: all.length, unit: 'fő', miss: miss.map(name) };
  }
  function nowPanel() {
    const ci = phaseIndex(state.phase), next = PHASES[ci + 1], cue = CUES[state.phase], pr = progress();
    const f0 = state.phase === 'F0' && !state.groups.length;
    const full = pr?.all ? pr.done === pr.all : true;
    return [h('h2', {}, phaseOf(state.phase).label), h('p', { class: 'lead' }, cue.now), h('p', { class: 'watch' }, cue.watch),
      pr ? h('div', { class: 'prog' }, h('b', {}, pr.text || `${pr.done} / ${pr.all} ${pr.unit} kész`), pr.all ? h('div', { class: 'track' }, h('i', { style: `width:${pr.done / pr.all * 100}%` })) : null, pr.all && pr.miss.length ? h('p', {}, 'Még dolgozik: ' + pr.miss.join(', ')) : null) : null,
      state.phase === 'F7' || state.phase === 'F8' ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.showSummary, onchange: e => setState({ ...state, showSummary: e.target.checked }) }), 'A résztvevők a telefonjukon is megnézhetik a saját eredményüket') : null,
      h('div', { class: 'actions' }, f0 ? btn('Csoportok kialakítása', () => apply(L.autoGroups(state)), 'primary big') : next ? h('button', { class: full ? 'primary big' : 'big', 'data-f': 'next', onclick: () => goPhase(next.id) }, `Következő: ${next.label}`) : null)];
  }

  function projectorEl() {
    const pj = state.projector, setPj = patch => setState({ ...state, projector: { ...pj, ...patch } });
    const vb = id => h('button', { class: pj.view === id ? 'on' : null, 'data-f': 'v' + id, onclick: () => setPj({ view: id, step: 1, pid: null }) }, VIEWS[id]);
    const rec = CUES[state.phase].views, rest = Object.keys(VIEWS).filter(v => !rec.includes(v));
    const members = pj.gid ? (state.groups.find(g => g.id === pj.gid)?.members || []) : state.groups.flatMap(g => g.members);
    const sel = (label, val, opts, on) => h('label', {}, label, h('select', { onchange: e => { e.target.blur(); on(e.target.value || null); } }, opts.map(([v, t]) => h('option', { value: v, selected: v === (val || '') }, t))));
    return [REVEAL[pj.view] ? h('button', { class: pj.step === 2 ? null : 'primary', 'data-f': 'rev', onclick: () => setPj({ step: pj.step === 2 ? 1 : 2 }) }, REVEAL[pj.view][pj.step === 2 ? 1 : 0]) : null,
      h('p', { class: 'cap' }, 'Most ezeket érdemes'), h('div', { class: 'tabs' }, rec.map(vb)), h('details', { open: rest.includes(pj.view) }, h('summary', {}, 'További képek'), h('div', { class: 'tabs' }, rest.map(vb))),
      h('div', { class: 'filters' }, sel('Csoport', pj.gid, [['', 'Mindegyik'], ...state.groups.map(g => [g.id, g.name])], v => setPj({ gid: v, pid: null })),
        ['K4', 'K8'].includes(pj.view) ? sel('Résztvevő', pj.pid, [['', 'Mindenki'], ...members.map(p => [p, name(p)])], v => setPj({ pid: v })) : null),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: pj.anon, onchange: e => setPj({ anon: e.target.checked }) }), 'Nevek nélkül')].filter(Boolean);
  }

  function groupsEl() {
    const assigned = new Set(state.groups.flatMap(g => g.members)), free = active().filter(p => !assigned.has(p)), key = phaseOf(state.phase).key;
    const row = (pid, g) => {
      const done = key && !L.GRP_KEYS.includes(key) && state.rec[pid]?.[key], sub = key && playerById(pid)?.sub?.[key];
      return h('li', {}, h('button', { class: 'person', 'data-f': 'p' + pid, onclick: () => personDialog(pid) },
        h('i', { class: online(pid) ? 'dot on' : 'dot', title: online(pid) ? 'Kapcsolódik' : 'Nem elérhető' }), h('span', { class: 'nm' }, name(pid)),
        g?.scribe === pid ? h('span', { class: 'tag' }, 'jegyző') : null, state.roles[pid] ? h('span', { class: 'role' }, state.roles[pid]) : null,
        key && g && !L.GRP_KEYS.includes(key) ? h('span', { class: done ? 'st ok' : 'st' }, done ? 'kész' : sub ? 'dolgozik' : 'vár') : null));
    };
    return [h('div', { class: 'hd' }, h('h2', {}, 'Csoportok'), h('div', { class: 'actions' },
      state.groups.length ? btn('Újrakeverés', async () => { if (await ask('Újrakevered a csoportokat?', 'A mostani beosztás és a kiosztott szerepek elvesznek. A beküldött válaszok megmaradnak.', 'Újrakeverem')) apply(L.autoGroups(state)); }) : null, btn('Új csoport', () => apply(L.addGroup(state))))),
    free.length ? h('div', { class: 'free' }, h('h3', {}, state.groups.length ? `Csoport nélkül: ${free.length} fő` : `Beléptek: ${free.length} fő`), h('ul', { class: 'people' }, free.map(p => row(p, null)))) : null,
    !free.length && !state.groups.length ? h('p', {}, 'Még senki nem lépett be. Vetítsd ki a belépési QR-kódot, vagy adj hozzá próbarésztvevőket.') : null,
    h('div', { class: 'groups' }, state.groups.map(g => {
      const n = L.groupN(g), gk = key && L.GRP_KEYS.includes(key), bad = g.members.length !== n;
      return h('div', { class: 'grp' }, h('div', { class: 'ghd' }, h('h3', {}, g.name), gk ? h('span', { class: state.grec[g.id]?.[key] ? 'st ok' : 'st' }, state.grec[g.id]?.[key] ? 'kész' : 'tárgyal') : null, h('button', { class: 'link', 'data-f': 'g' + g.id, onclick: () => groupDialog(g.id) }, 'Beállítások')),
        bad || n < 4 || n > 6 ? h('p', { class: 'warn' }, bad && n >= 4 ? `${g.members.length} tag, ${n} alapítós adatsor` : `${g.members.length} fő. Legalább 4, legfeljebb 6 kell.`) : null,
        h('ul', { class: 'people' }, g.members.map(p => row(p, g))));
    }))].filter(Boolean);
  }

  async function personDialog(pid) {
    const g = L.groupOf(state, pid), n = g ? L.groupN(g) : 0; let act = null;
    const grp = h('select', { id: 'dg' }, [['', 'Csoport nélkül'], ...state.groups.map(x => [x.id, x.name])].map(([v, t]) => h('option', { value: v, selected: v === (g?.id || '') }, t)));
    const role = g ? h('select', { id: 'dr' }, [['', 'Nincs'], ...letters(n).map(l => [l, l + ' alapító'])].map(([v, t]) => h('option', { value: v, selected: v === (state.roles[pid] || '') }, t))) : null;
    const scribe = g ? h('input', { type: 'checkbox', checked: g.scribe === pid }) : null;
    const others = state.order.filter(p => p !== pid);
    const old = h('select', {}, h('option', { value: '' }, 'Válassz…'), others.map(p => h('option', { value: p }, name(p) + (state.removed?.[p] ? ' (eltávolítva)' : ''))));
    const res = await dialog(name(pid), h('div', {}, h('label', {}, 'Csoport', grp), role ? h('label', {}, 'Szerep (ha foglalt, cserélnek)', role) : null, scribe ? h('label', { class: 'check' }, scribe, 'Ő a csoport jegyzője') : null,
      h('details', {}, h('summary', {}, 'Újra belépett, vagy elment'), h('label', {}, 'Vegye át ennek a résztvevőnek a helyét és válaszait', old), h('p', {}, h('button', { onclick: e => { act = act ? null : 'remove'; e.target.textContent = act ? 'Mentéskor eltávolítom' : 'Eltávolítás a foglalkozásból'; e.target.className = act ? 'danger on' : 'danger'; }, class: 'danger' }, 'Eltávolítás a foglalkozásból')))), [['Mégse', null], ['Mentés', true, 'primary']]);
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
    const res = await dialog(g.name, h('div', {}, h('label', {}, 'Név', nm), h('label', {}, 'Alapítói adatsor', num), h('p', {}, h('button', { onclick: e => { re = !re; e.target.textContent = re ? 'Mentéskor újrasorsolom' : 'Szerepek újrasorsolása'; } }, 'Szerepek újrasorsolása')),
      !g.members.length ? h('p', {}, 'Üres csoport, törölhető.') : null), [['Mégse', null], !g.members.length ? ['Törlés', 'del', 'danger'] : null, ['Mentés', true, 'primary']].filter(Boolean));
    if (!res) return; if (res === 'del') { apply(L.removeGroup(state, gid)); return; }
    if (nm.value.trim() && nm.value !== g.name) apply(L.renameGroup(state, gid, nm.value));
    if (Number(num.value) !== L.groupN(g)) apply(L.setGroupN(state, gid, Number(num.value)));
    if (re) apply(L.assignRoles(state, gid));
  }

  // ---------- beküldések ----------
  const LABEL = { D1: 'Tanácsadóként', G2: 'Közös javaslat', D3: 'Alapítóként', weak: 'Gyenge pontok', G4: 'Taggyűlés', est: 'Becslés', transfer: 'Átvitel' };
  function brief(key, r) {
    if (!r) return h('span', { class: 'none' }, '–');
    if (r.w) return h('div', {}, weightBar(r.w), r.text ? h('p', {}, r.text) : null);
    if (key === 'weak') return h('p', {}, r.a + (r.b ? ' / ' + r.b : ''));
    if (key === 'est') return h('p', {}, `többiek: ${r.others}, magára: ${r.self}`);
    return h('p', {}, `${r.situation} (${TEXT.tools[r.tool].toLowerCase()})`);
  }
  function submissionsEl() {
    const hd = h('div', { class: 'hd' }, h('h2', {}, 'Válaszok'), state.groups.length ? btn(showSubs ? 'Elrejtem' : 'Megmutatom', () => { showSubs = !showSubs; render(); }) : null);
    if (!state.groups.length || !showSubs) return state.groups.length ? [hd] : [];
    const cols = L.IND_KEYS, only = state.projector.gid;
    return [hd, h('p', {}, 'Koppints egy válaszra a teljes szövegért, a visszanyitáshoz, a javításhoz vagy a kivetítéshez.'), ...state.groups.filter(g => !only || g.id === only).map(g => {
      const r = L.groupReport(state, g), cell = (key, rec, on) => h('td', {}, h('button', { class: 'cell', onclick: on, 'aria-label': LABEL[key] }, brief(key, rec)));
      return h('div', { class: 'scroll' }, h('table', { class: 'subs' }, h('caption', {}, g.name), h('thead', {}, h('tr', {}, h('th', {}, 'Név'), h('th', {}, 'Szerep'), cols.slice(0, 2).map(k => h('th', {}, LABEL[k])), h('th', {}, 'Áttett pont'), cols.slice(2).map(k => h('th', {}, LABEL[k])))),
        h('tbody', {}, r.members.map(m => h('tr', {}, h('th', {}, m.name), h('td', { class: 'c' }, m.role || '–'), cell('D1', m.rec.D1, () => recDialog(m.pid, 'D1')), cell('D3', m.rec.D3, () => recDialog(m.pid, 'D3')), h('td', { class: 'c big' }, m.shift13 == null ? '–' : fmtNum(m.shift13, 0)), cols.slice(2).map(k => cell(k, m.rec[k], () => recDialog(m.pid, k))))),
          h('tr', { class: 'grow' }, h('th', {}, 'Közös döntés'), h('td', {}), cell('G2', r.grec.D2, () => recDialog(g.id, 'G2', true)), cell('G4', r.grec.D4, () => recDialog(g.id, 'G4', true)), h('td', { class: 'c big' }, r.shift24 == null ? '–' : fmtNum(r.shift24, 0)), h('td', { colspan: 3 })))));
    })];
  }
  async function recDialog(id, key, isG) {
    const rec = (isG ? state.grec : state.rec)[id]?.[key], who = isG ? state.groups.find(g => g.id === id).name : name(id);
    const canShow = !isG && rec && ['D1', 'D3', 'weak'].includes(key);
    const body = !rec ? h('p', {}, 'Még nem érkezett válasz.') : h('div', {}, rec.w ? weightBar(rec.w) : null, rec.text ? h('p', { class: 'q' }, rec.text) : null, key === 'weak' ? [h('p', { class: 'q' }, rec.a), rec.b ? h('p', { class: 'q' }, rec.b) : null] : null, key === 'est' || key === 'transfer' ? brief(key, rec) : null, rec.byTrainer ? h('p', {}, 'A tréner javította.') : null);
    const res = await dialog(`${who}: ${LABEL[key].toLowerCase()}`, body, [['Bezárom', null], rec ? ['Visszanyitom', 're'] : null, [rec ? 'Javítom' : 'Kitöltöm helyette', 'edit'], canShow ? ['Kivetítem', 'show', 'primary'] : null].filter(Boolean).map(b => [b[0], b[1], b[2] || 'plain']));
    if (res === 're') apply(isG ? L.reopenGroup(state, id, key, players) : L.reopen(state, id, key, players));
    if (res === 'show') setState({ ...state, projector: { ...state.projector, view: key === 'weak' ? 'K8' : 'K4', gid: null, pid: id, step: 1 } });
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

  function logEl() {
    return [h('details', { open: showLog, ontoggle: e => { showLog = e.target.open; } }, h('summary', {}, 'Napló'), h('ul', { class: 'log' }, (state.log || []).slice().reverse().map(l => h('li', {}, new Date(l.at).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }) + ' ', l.msg))))];
  }
}
