// Kivetítő nézet: a tréner böngészőjében, külön ablakban fut.
import { h, qrSvg, wText, weightBar, legend } from './ui.js';
import * as L from './logic.js';
import { phaseOf } from './texts.js';
import { fmtM, fmtNum, mean, CRITERIA } from './engine.js';
import { joinUrl, baseUrl } from './trainer.js';

export async function startProjector(store, root, code) {
  await store.init();
  let state = null, players = [], owner = true;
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
    const body = ({
      K0: () => h('div', { class: 'blank' }),
      K1: joinView, K2: statusView, K3: () => decisionsView(groups, pj.step),
      K4: () => textsView(groups, pj.pid), K5: () => blindView(groups), K6: () => compareView(groups),
      K7: () => toolsView(groups), K8: () => weakView(groups, pj.pid), K9: () => transferView(groups),
    }[pj.view] || joinView)();
    root.replaceChildren(h('main', { class: 'proj' + (pj.view === 'K0' ? ' dark' : '') }, body));
  }

  function joinView() {
    const url = joinUrl(code);
    const n = players.filter(p => !state.removed?.[p.playerId]).length;
    return h('div', { class: 'join' }, h('div', {}, qrSvg(url, 10)),
      h('div', {}, h('h1', {}, state.title), h('p', { class: 'xl' }, 'Lépj be a telefonodon:'),
        h('p', { class: 'xl' }, baseUrl().replace(/^https?:\/\//, '')), h('p', { class: 'xl' }, 'Kód: ', h('b', {}, code)),
        h('p', { class: 'xl' }, `${n} fő csatlakozott`)));
  }

  function statusView() {
    const ph = phaseOf(state.phase);
    const key = ph.key;
    return h('div', {}, h('h1', {}, ph.id === 'F0' ? 'Csoportok' : 'Hol tartunk?'),
      h('div', { class: 'pgroups' }, state.groups.map(g => {
        let line = '';
        if (key && L.GRP_KEYS.includes(key)) line = state.grec[g.id]?.[key] ? 'Beküldték ✓' : 'Dolgoznak…';
        else if (key) line = `${g.members.filter(p => state.rec[p]?.[key]).length} / ${g.members.length} kész`;
        return h('div', { class: 'pcard' }, h('h2', {}, g.name), h('p', { class: 'xl' }, line),
          ph.id === 'F0' || !key ? h('p', {}, g.members.map(label).join(', ')) : null);
      })));
  }

  function decisionsView(groups, step) {
    const full = step === 2;
    return h('div', {}, h('h1', {}, full ? 'A négy döntés' : 'A tanácsadói döntések'), legend(),
      groups.map(g => {
        const r = L.groupReport(state, g);
        return h('div', { class: 'pblock' }, h('h2', {}, g.name),
          h('table', { class: 'ptable' },
            h('thead', {}, h('tr', {}, h('th', {}, ''), full ? h('th', {}, 'Szerep') : null, h('th', {}, 'Tanácsadóként'),
              full ? h('th', {}, 'Alapítóként') : null, full ? h('th', {}, 'Áthelyezett pont') : null,
              full ? h('th', {}, 'A szerep része tanácsadóként') : null, full ? h('th', {}, 'A szerep része alapítóként') : null)),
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
      h('div', { class: 'texts' }, ms.map(p => {
        const rec = state.rec[p] || {};
        return h('div', { class: 'pcard' }, h('h3', {}, label(p), state.roles[p] ? ` – ${state.roles[p]} alapító` : ''),
          h('div', { class: 'two' },
            h('div', {}, h('p', { class: 'muted' }, 'Tanácsadóként'), h('p', {}, wText(rec.D1?.w)), h('p', { class: 'quote' }, rec.D1?.text || '–')),
            h('div', {}, h('p', { class: 'muted' }, 'Alapítóként'), h('p', {}, wText(rec.D3?.w)), h('p', { class: 'quote' }, rec.D3?.text || '–'))));
      })));
  }

  function bars(items) {
    const max = Math.max(10, ...items.map(i => i.v ?? 0));
    return h('div', { class: 'bars' }, items.map(i => h('div', { class: 'barrow' }, h('span', { class: 'blabel' }, i.label),
      h('span', { class: 'btrack' }, h('span', { class: 'bfill ' + (i.cls || ''), style: `width:${((i.v ?? 0) / max) * 100}%` })),
      h('span', { class: 'bval' }, i.v == null ? '–' : fmtNum(i.v, 1)))));
  }

  function blindView(groups) {
    const reps = groups.map(g => L.groupReport(state, g));
    const rows = reps.flatMap(r => r.blind.rows);
    const tot = { o: mean(rows.map(r => r.estOthers)), s: mean(rows.map(r => r.estSelf)), a: mean(rows.map(r => r.actualSelf)) };
    const block = (title, o, s, a) => h('div', { class: 'pblock' }, h('h2', {}, title),
      bars([{ label: 'Tipp a többiekre', v: o, cls: 'b0' }, { label: 'Tipp magukra', v: s, cls: 'b1' }, { label: 'Valójában (saját)', v: a, cls: 'b2' }]));
    return h('div', {}, h('h1', {}, 'Hány pontot tettünk át?'), h('p', { class: 'muted' }, 'Átlagos áthelyezett pont a tanácsadói és az alapítói egyéni döntés között.'),
      block(groups.length > 1 ? 'Mindenki' : groups[0]?.name || '', tot.o, tot.s, tot.a),
      groups.length > 1 ? h('div', { class: 'pgrid' }, reps.map(r => block(r.g.name, r.blind.avgEstOthers, r.blind.avgEstSelf, r.blind.avgActual))) : null);
  }

  function compareView(groups) {
    return h('div', {}, h('h1', {}, 'A csoportok közös döntései'), legend(),
      h('table', { class: 'ptable' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Tanácsadóként (közös)'), h('th', {}, 'Alapítóként (taggyűlés)'), h('th', {}, 'Áthelyezett pont'))),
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
          h('p', { class: 'xl' }, 'Átlagosan ', h('b', {}, fmtNum(mean(all.map(m => m.shift13)), 1)), ' pontot tettetek át.')),
        h('div', { class: 'pblock' }, h('h2', {}, '2. Saját gyengeség leírása'), h('p', {}, 'Milyen messze kerültetek a közös tanácsadói javaslattól (áthelyezett pont)?'),
          bars(reps.flatMap(r => [{ label: r.g.name + ': egyénileg', v: r.avgDist23, cls: 'b1' }, { label: r.g.name + ': taggyűlés', v: r.shift24, cls: 'b2' }])),
          h('p', { class: 'muted' }, 'Az egyéni alapítói döntés a gyenge pontok leírása előtt, a taggyűlés utána született.'))));
  }

  function weakView(groups, pid) {
    const ms = pid ? [pid] : groups.flatMap(g => g.members);
    return h('div', {}, h('h1', {}, 'A javaslataink gyenge pontjai'),
      h('div', { class: 'texts' }, ms.filter(p => state.rec[p]?.weak).map(p => {
        const w = state.rec[p].weak;
        return h('div', { class: 'pcard' }, h('h3', {}, label(p), state.roles[p] ? ` – ${state.roles[p]} alapító` : ''),
          h('p', {}, '1. ' + w.a), w.b ? h('p', {}, '2. ' + w.b) : null);
      })));
  }

  function transferView(groups) {
    const ms = groups.flatMap(g => g.members).filter(p => state.rec[p]?.transfer);
    const tools = ['Szabály előre rögzítése', 'Saját gyengeség leírása', 'Mindkettő'];
    const counts = tools.map((_, i) => ms.filter(p => state.rec[p].transfer.tool === i).length);
    return h('div', {}, h('h1', {}, 'Mit viszünk magunkkal?'),
      bars(tools.map((t, i) => ({ label: t, v: counts[i], cls: 'b' + i }))),
      h('div', { class: 'texts' }, ms.map(p => h('div', { class: 'pcard' }, h('h3', {}, label(p)), h('p', {}, state.rec[p].transfer.situation),
        h('p', { class: 'muted' }, tools[state.rec[p].transfer.tool] + (state.rec[p].transfer.text ? ' – ' + state.rec[p].transfer.text : ''))))));
  }
}
