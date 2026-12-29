import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';

let seed = 3;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mk = (n) => Array.from({ length: n }, (_, i) => ({ playerId: 'p' + i, name: 'Név' + i, sub: {} }));
const submit = (p, key, v) => { p.sub[key] = { ...v, n: (p.sub[key]?.n || 0) + 1, submitted: true }; };

function run(state, players) { return L.reconcile(state, players).state; }

test('teljes menet 9 fővel (5 + 4)', () => {
  let s = L.newState('Teszt');
  const ps = mk(9);
  s = run(s, ps);
  assert.equal(s.order.length, 9);
  s = L.autoGroups(s, rnd).state;
  assert.deepEqual(s.groups.map(g => g.members.length), [5, 4]);
  // F1 előtti beküldést nem fogad be
  submit(ps[0], 'D1', { w: [25, 25, 25, 25], text: 'korai' });
  s = run(s, ps);
  assert.equal(s.rec.p0, undefined);
  s = L.openPhase(s, 'F1', rnd).state;
  assert.equal(s.groups[0].n, 5);
  s = run(s, ps);
  assert.ok(s.rec.p0.D1, 'az F1 megnyitása után befogadja');
  // érvénytelen súlyozás
  submit(ps[1], 'D1', { w: [25, 25, 25, 24], text: 'x' });
  s = run(s, ps);
  assert.equal(s.rec.p1, undefined);
  for (const p of ps) if (!s.rec[p.playerId]?.D1) submit(p, 'D1', { w: [40, 20, 20, 20], text: 'ok' });
  s = run(s, ps);
  assert.equal(Object.keys(s.rec).length, 9);
  // lezárt döntés nem módosul
  submit(ps[0], 'D1', { w: [0, 0, 0, 100], text: 'utólag' });
  s = run(s, ps);
  assert.deepEqual(s.rec.p0.D1.w, [25, 25, 25, 25]);
  // visszanyitás után igen
  s = L.reopen(s, 'p0', 'D1', ps).state;
  s = run(s, ps);
  assert.equal(s.rec.p0.D1, undefined, 'a régi beküldést nem fogadja be újra');
  submit(ps[0], 'D1', { w: [0, 0, 0, 100], text: 'javítva' });
  s = run(s, ps);
  assert.deepEqual(s.rec.p0.D1.w, [0, 0, 0, 100]);

  s = L.openPhase(s, 'F2', rnd).state;
  const g1 = s.groups[0];
  assert.ok(g1.scribe);
  const scribe = ps.find(p => p.playerId === g1.scribe);
  const other = ps.find(p => p.playerId === g1.members.find(x => x !== g1.scribe));
  submit(other, 'G2', { w: [10, 10, 10, 70], text: 'nem jegyző' });
  submit(scribe, 'G2', { w: [30, 30, 20, 20], text: 'közös' });
  s = run(s, ps);
  assert.deepEqual(s.grec[g1.id].G2.w, [30, 30, 20, 20]);

  // nézet: a szerep F3 előtt rejtve
  let v = L.buildView(s, scribe);
  assert.equal(v.role, null);
  s = L.openPhase(s, 'F3', rnd).state;
  for (const g of s.groups) {
    const rs = g.members.map(p => s.roles[p]).sort();
    assert.deepEqual(rs, ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, g.n));
  }
  v = L.buildView(s, scribe);
  assert.ok(v.role);
  assert.deepEqual(v.D2.w, [30, 30, 20, 20]);
  for (const p of ps) submit(p, 'D3', { w: [10, 60, 20, 10], text: 'alapító' });
  s = L.openPhase(run(s, ps), 'F4').state;
  for (const p of ps) submit(p, 'weak', { a: 'gyenge', b: '' });
  s = L.openPhase(run(s, ps), 'F5').state;
  for (const g of s.groups) submit(ps.find(p => p.playerId === g.scribe), 'G4', { w: [25, 25, 25, 25] });
  s = L.openPhase(run(s, ps), 'F6').state;
  for (const p of ps) submit(p, 'est', { others: 30, self: 10 });
  s = L.openPhase(run(s, ps), 'F7').state;
  assert.equal(L.buildView(s, ps[3]).summary, undefined, 'a saját eredmény a tréner jeléig rejtve marad');
  s.showSummary = true;
  v = L.buildView(s, ps[3]);
  assert.ok(v.summary && v.summary.shift13 != null && v.summary.othersAvg != null);
  s = L.openPhase(s, 'F8').state;
  for (const p of ps) submit(p, 'transfer', { situation: 'bónusz', tool: 0, text: '' });
  s = L.openPhase(run(s, ps), 'F9').state;
  const rep = L.sessionReport(s);
  assert.equal(rep.groups.length, 2);
  assert.equal(rep.blind.avgEstOthers, 30);
  const rows = L.exportRows(s);
  assert.equal(rows.length, 10);
  assert.ok(L.toCsv(rows).startsWith('\ufeff'));
});

test('7 fő nem bontható, F1 nem nyitható rossz létszámmal', () => {
  let s = run(L.newState(), mk(7));
  assert.ok(L.autoGroups(s).error);
  s = L.addGroup(s).state;
  for (const pid of s.order) s = L.movePlayer(s, pid, 'g1').state;
  assert.ok(L.openPhase(s, 'F1').error);
});

test('szerepcsere és újracsatlakozás', () => {
  let s = run(L.newState(), mk(4));
  s = L.autoGroups(s, rnd).state;
  s = L.openPhase(L.openPhase(L.openPhase(s, 'F1').state, 'F2').state, 'F3', rnd).state;
  const [a, b] = s.groups[0].members;
  const ra = s.roles[a], rb = s.roles[b];
  s = L.setRole(s, a, rb).state;
  assert.equal(s.roles[a], rb);
  assert.equal(s.roles[b], ra);
  s = L.trainerEdit(s, a, 'D3', { w: [25, 25, 25, 25], text: 'tréner' }).state;
  s = run(s, [...mk(4), { playerId: 'uj', name: 'Új', sub: {} }]);
  s = L.mergePlayer(s, a, 'uj').state;
  assert.ok(s.groups[0].members.includes('uj'));
  assert.equal(s.roles.uj, rb);
  assert.ok(s.rec.uj.D3);
  assert.ok(s.removed[a]);
});

test('a nagy gomb minden lépésen végigvisz, a Vissza pedig ugyanazon az úton hoz', async () => {
  const { nextMove, prevMove, enterScene, CUES } = await import('../src/cues.js');
  let s = { ...L.newState('x'), groups: [{ id: 'g' }] }, n = 0;
  const go = (m, last) => (m.kind === 'scene' ? enterScene(s, m.i) : enterScene({ ...s, phase: m.id }, last ? CUES[m.id].scenes.length - 1 : 0));
  const seen = [];
  for (let m = nextMove(s); m.kind !== 'export'; m = nextMove(s)) { seen.push(s.phase + s.scene); s = go(m); assert.ok(++n < 40); }
  assert.equal(s.phase, 'F9'); assert.equal(s.showSummary, true);
  while (prevMove(s)) { s = go(prevMove(s), true); assert.equal(s.phase + s.scene, seen.pop()); }
  assert.equal(s.phase, 'F0');
});
