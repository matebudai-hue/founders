// Kivetítő nézet: a tréner böngészőjében, külön ablakban fut.
import { h, qrSvg, weightBar, legend, params } from './ui.js';
import { createStage, imgUrl } from './table.js';
import * as L from './logic.js';
import { phaseOf } from './texts.js';
import { CUES } from './cues.js';
import { fmtM, fmtNum, mean, CRITERIA } from './engine.js';
import { joinUrl } from './trainer.js';

export async function startProjector(store, root, code) {
  await store.init();
  let state = null, players = [], owner = true, last = '', stage = null;
  // A dashboard innen tudja, hogy nyitva van-e a kivetítő ablaka.
  if (!params.has('mini')) {
    if (typeof BroadcastChannel !== 'undefined') { const ch = new BroadcastChannel('founders-' + code); ch.onmessage = e => { if (e.data === 'ping') ch.postMessage('pong'); }; ch.postMessage('pong'); }
    const hint = h('div', { class: 'fshint' }, 'Kattints ide a teljes képernyőhöz'); document.body.append(hint);
    document.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); });
    document.addEventListener('fullscreenchange', () => hint.classList.toggle('hide', !!document.fullscreenElement));
    setTimeout(() => hint.classList.add('hide'), 12000);
  }
  store.watchGame(code, g => {
    if (!g) return;
    owner = g.trainerUid === store.uid;
    state = g.state; render();
  });
  store.watchPlayers(code, l => { players = l; if (state?.projector?.view === 'K1' || state?.projector?.view === 'K2') render(); });

  function label(pid) {
    if (!state.projector.anon) return state.names[pid] || '?';
    const live = state.order.filter(p => !state.removed?.[p]);
    return (live.indexOf(pid) + 1) + '. résztvevő';
  }

  function render() {
    if (!owner) { root.replaceChildren(h('main', { class: 'proj' }, h('h1', {}, 'A kivetítő csak a tréner böngészőjében nyitható meg.'))); return; }
    if (!state) return;
    const pj = state.projector;
    const groups = pj.gid ? state.groups.filter(g => g.id === pj.gid) : state.groups;
    // Csak akkor rajzol újra, ha a kivetített tartalom változott.
    const sig = JSON.stringify([pj, state.phase, state.showSummary, state.title, state.groups, state.names, state.roles, state.rec, state.grec, pj.view === 'K1' ? players.map(p => p.playerId) : 0]);
    if (sig === last) return; last = sig;
    const body = ({
      K0: () => h('div', { class: 'blank' }), K1: joinView, K2: statusView, KT: () => tablesView(groups, pj.step), K3: () => decisionsView(groups, pj.step),
      K4: () => textsView(groups, pj.pid), K5: () => blindView(groups, pj.step), K6: () => compareView(groups),
      K7: () => toolsView(groups), K8: () => weakView(groups, pj.pid), K9: () => transferView(groups),
    }[pj.view] || joinView)();
    root.replaceChildren(h('main', { class: 'proj ' + pj.view }, body));
  }

  function joinView() {
    const live = players.filter(p => !state.removed?.[p.playerId]);
    return h('div', { class: 'join' }, h('div', { class: 'jl' }, h('h1', {}, state.title), h('p', { class: 'xl' }, 'Lépj be a telefonoddal'), qrSvg(joinUrl(code), 10), h('p', { class: 'xl' }, 'Kód: ', h('b', {}, code))),
      h('div', { class: 'jr', style: `background-image:url(${imgUrl('closed')})` }, h('p', { class: 'cnt' }, live.length ? `${live.length} fő a dobozon` : 'Kinek a neve kerül először a dobozra?'), h('div', { class: 'stickers' }, live.map((p, i) => h('span', { class: 's' + i % 6 }, state.projector.anon ? '' + (i + 1) : p.name)))));
  }

  // Két asztal: ugyanazok az adatok, két nézőpont. A fehér körvonal a tanácsadói javaslat helyét mutatja.
  function tablesView(groups, step) {
    const g = groups.find(x => state.grec[x.id]?.G2) || groups[0]; if (!g) return h('h1', {}, 'Még nincs csoport');
    const n = L.groupN(g), w2 = state.grec[g.id]?.G2?.w, w4 = state.grec[g.id]?.G4?.w;
    if (!w2) return h('h1', {}, `${g.name}: még nincs közös javaslat`);
    const ca = h('canvas'), cb = h('canvas');
    stage ||= createStage(); stage.setN(n);
    if (!stage.el.isConnected) { stage.el.classList.add('offs'); document.body.append(stage.el); }
    const full = step === 2 && w4;
    stage.snap(ca, 'open', w2).then(() => full && stage.snap(cb, 'meet', w4, { ghostW: w2 }));
    return h('div', { class: 'tables' + (full ? ' full' : '') }, h('figure', {}, ca, h('figcaption', {}, h('b', {}, 'Tanácsadóként'), weightBar(w2))),
      full ? h('figure', {}, cb, h('figcaption', {}, h('b', {}, 'Alapítóként'), weightBar(w4))) : null,
      h('div', { class: 'tl' }, h('h1', {}, full ? 'Ugyanaz az asztal' : g.name), legend(), full ? h('p', {}, `${g.name}. A fehér körvonal mutatja, hol állt a pénz a tanácsadói javaslatban.`) : null));
  }

  function statusView() {
    const ph = phaseOf(state.phase), key = ph.key, own = ph.id === 'F7' && state.showSummary, cue = own ? { ...CUES.F7, title: 'A saját eredményed', task: 'Nézd meg a telefonodon, mi változott nálad.' } : CUES[ph.id], ns = state.groups.map(g => L.groupN(g)), n = ns.find(x => x === 5) || ns.find(x => x >= 4 && x <= 6) || 5;
    return h('div', { class: 'status' }, h('div', { class: 'sl2' }, h('h1', {}, cue.title), cue.task ? h('p', { class: 'xl' }, cue.task) : null,
      ph.id === 'F7' || ph.id === 'F9' ? null : h('div', { class: 'pgroups' }, state.groups.map(g => {
        const grp = key && L.GRP_KEYS.includes(key), done = grp ? (state.grec[g.id]?.[key] ? 1 : 0) : g.members.filter(p => state.rec[p]?.[key]).length, all = grp ? 1 : g.members.length;
        return h('div', { class: 'pcard' }, h('h2', {}, g.name), key ? h('p', {}, grp ? (done ? 'Kész' : 'Tárgyalnak') : `${done} / ${all} kész`) : h('p', {}, g.members.map(label).join(', ')),
          key ? h('div', { class: 'btrack thin' }, h('span', { class: 'bfill b3', style: `width:${done / (all || 1) * 100}%` })) : null);
      }))), h('div', { class: 'sr', style: `background-image:url(${imgUrl(cue.pic, n)})` }));
  }

  function decisionsView(groups, step) {
    const full = step === 2;
    return h('div', {}, h('h1', {}, full ? 'A négy döntés' : 'A tanácsadói döntések'), legend(),
      groups.map(g => {
        const r = L.groupReport(state, g);
        return h('div', { class: 'pblock' }, h('h2', {}, g.name),
          h('table', { class: 'ptable' },
            h('thead', {}, h('tr', {}, h('th', {}, ''), full ? h('th', {}, 'Szerep') : null, h('th', {}, 'Tanácsadóként'),
              full ? h('th', {}, 'Alapítóként') : null, full ? h('th', {}, 'Áttett pont') : null,
              full ? h('th', {}, 'Része tanácsadóként') : null, full ? h('th', {}, 'Része alapítóként') : null)),
            h('tbody', {},
              r.members.map(m => h('tr', {}, h('td', {}, label(m.pid)), full ? h('td', {}, m.role || '–') : null,
                h('td', {}, weightBar(m.rec.D1?.w)), full ? h('td', {}, weightBar(m.rec.D3?.w)) : null,
                full ? h('td', { class: 'num' }, fmtNum(m.shift13, 0)) : null,
                full ? h('td', { class: 'num' }, fmtM(m.shareD1)) : null, full ? h('td', { class: 'num' }, fmtM(m.shareD3)) : null)),
              h('tr', { class: 'grow' }, h('td', {}, 'Közös döntés'), full ? h('td', {}) : null,
                h('td', {}, weightBar(r.grec.D2?.w)), full ? h('td', {}, weightBar(r.grec.D4?.w)) : null,
                full ? h('td', { class: 'num' }, fmtNum(r.shift24, 0)) : null, full ? h('td', {}) : null, full ? h('td', {}) : null))));
      }));
  }

  function textsView(groups, pid) {
    const ms = pid ? [pid] : groups.flatMap(g => g.members);
    return h('div', {}, h('h1', {}, 'Tanácsadóként és alapítóként'),
      h('div', { class: 'texts' + (ms.length > 8 ? ' many' : '') }, ms.map(p => {
        const rec = state.rec[p] || {};
        return h('div', { class: 'pcard' }, h('h3', {}, label(p), state.roles[p] ? ` – ${state.roles[p]} alapító` : ''),
          h('div', { class: 'two' },
            h('div', {}, h('p', { class: 'mut' }, 'Tanácsadóként'), weightBar(rec.D1?.w), h('p', { class: 'quote' }, rec.D1?.text || '–')),
            h('div', {}, h('p', { class: 'mut' }, 'Alapítóként'), weightBar(rec.D3?.w), h('p', { class: 'quote' }, rec.D3?.text || '–'))));
      })));
  }

  function bars(items, min = 1) {
    const max = Math.max(min, ...items.map(i => i.v ?? 0));
    return h('div', { class: 'bars' }, items.map(i => h('div', { class: 'barrow' }, h('span', { class: 'blabel' }, i.label),
      h('span', { class: 'btrack' }, h('span', { class: 'bfill ' + (i.cls || ''), style: `width:${((i.v ?? 0) / max) * 100}%` })),
      h('span', { class: 'bval' }, i.v == null ? '–' : (Number.isInteger(i.v) ? String(i.v) : fmtNum(i.v, 0))))));
  }

  function blindView(groups, step) {
    const reps = groups.map(g => L.groupReport(state, g));
    const rows = reps.flatMap(r => r.blind.rows);
    const tot = { o: mean(rows.map(r => r.estOthers)), s: mean(rows.map(r => r.estSelf)), a: mean(rows.map(r => r.actualSelf)) };
    const block = (title, o, s, a) => h('div', { class: 'pblock' }, h('h2', {}, title),
      bars([{ label: 'Tipp a többiekre', v: o, cls: 'b0' }, { label: 'Tipp magukra', v: s, cls: 'b1' }, ...(step === 2 ? [{ label: 'Valójában', v: a, cls: 'b2' }] : [])], 40));
    return h('div', {}, h('h1', {}, 'Hány pontot tettünk át?'), h('p', { class: 'mut' }, 'Átlagosan ennyi pont került át a 100-ból a tanácsadói és az alapítói egyéni döntés között.'),
      block(groups.length > 1 ? 'Mindenki' : groups[0]?.name || '', tot.o, tot.s, tot.a),
      groups.length > 1 ? h('div', { class: 'pgrid' }, reps.map(r => block(r.g.name, r.blind.avgEstOthers, r.blind.avgEstSelf, r.blind.avgActual))) : null);
  }

  function compareView(groups) {
    return h('div', {}, h('h1', {}, 'A csoportok közös döntései'), legend(),
      h('table', { class: 'ptable' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Tanácsadóként (közös)'), h('th', {}, 'Alapítóként (taggyűlés)'), h('th', {}, 'Áttett pont'))),
        h('tbody', {}, groups.map(g => { const r = L.groupReport(state, g); return h('tr', {}, h('td', {}, g.name), h('td', {}, weightBar(r.grec.D2?.w)), h('td', {}, weightBar(r.grec.D4?.w)), h('td', { class: 'num' }, fmtNum(r.shift24, 0))); }))));
  }

  function toolsView(groups) {
    const reps = groups.map(g => L.groupReport(state, g));
    const all = reps.flatMap(r => r.members);
    const avgW = key => CRITERIA.map((_, i) => mean(all.map(m => m.rec[key]?.w?.[i])));
    const round = w => w.every(x => x != null) ? w.map(x => Math.round(x)) : null;
    const d1 = round(avgW('D1')), d3 = round(avgW('D3'));
    return h('div', {}, h('h1', {}, 'A két eszköz'),
      h('div', { class: 'two' },
        h('div', { class: 'pblock' }, h('h2', {}, '1. Szabály előre'), h('p', {}, 'Amíg nem tudtátok, kit hogyan érint, ezt tartottátok jónak (átlag):'),
          legend(), h('p', {}, 'Tanácsadóként'), weightBar(d1), h('p', {}, 'Alapítóként'), weightBar(d3),
          h('p', { class: 'xl' }, 'Átlagosan ', h('b', {}, fmtNum(mean(all.map(m => m.shift13)), 0)), ' pontot tettetek át.')),
        h('div', { class: 'pblock' }, h('h2', {}, '2. A saját gyenge pontom'), h('p', {}, 'Milyen messze kerültetek a közös tanácsadói javaslattól (áthelyezett pont)?'),
          bars(reps.flatMap(r => [{ label: r.g.name + ': egyénileg', v: r.avgDist23, cls: 'b1' }, { label: r.g.name + ': taggyűlés', v: r.shift24, cls: 'b2' }])),
          h('p', { class: 'mut' }, 'Az egyéni alapítói döntés a gyenge pontok leírása előtt, a taggyűlés utána született.'))));
  }

  function weakView(groups, pid) {
    const ms = pid ? [pid] : groups.flatMap(g => g.members);
    return h('div', {}, h('h1', {}, 'A javaslataink gyenge pontjai'),
      h('div', { class: 'texts' + (ms.length > 8 ? ' many' : '') }, ms.filter(p => state.rec[p]?.weak).map(p => {
        const w = state.rec[p].weak;
        return h('div', { class: 'pcard' }, h('h3', {}, label(p), state.roles[p] ? ` – ${state.roles[p]} alapító` : ''),
          h('p', {}, '1. ' + w.a), w.b ? h('p', {}, '2. ' + w.b) : null);
      })));
  }

  function transferView(groups) {
    const ms = groups.flatMap(g => g.members).filter(p => state.rec[p]?.transfer);
    const tools = ['Szabály előre', 'A saját gyenge pontom', 'Mindkettő'];
    const counts = tools.map((_, i) => ms.filter(p => state.rec[p].transfer.tool === i).length);
    return h('div', {}, h('h1', {}, 'Mit viszünk magunkkal?'),
      bars(tools.map((t, i) => ({ label: t, v: counts[i], cls: 'b' + i }))),
      h('div', { class: 'texts' + (ms.length > 8 ? ' many' : '') }, ms.map(p => h('div', { class: 'pcard' }, h('h3', {}, label(p)), h('p', {}, state.rec[p].transfer.situation),
        h('p', { class: 'mut' }, tools[state.rec[p].transfer.tool] + (state.rec[p].transfer.text ? ' – ' + state.rec[p].transfer.text : ''))))));
  }
}
