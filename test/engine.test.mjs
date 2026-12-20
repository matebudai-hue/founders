import test from 'node:test';
import assert from 'node:assert/strict';
import { shares, shift, groupSizes, isValidWeights, profit, blindSpot, personMetrics, fmtM } from '../src/engine.js';

test('a specifikáció ellenőrző példája (4 fő, 25/25/25/25)', () => {
  assert.deepEqual(shares([25, 25, 25, 25], 4), { A: 10_500_000, B: 9_500_000, C: 11_000_000, D: 9_000_000 });
});

test('a részesedések összege mindig pontosan a nyereség', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 4; n <= 6; n++) {
    for (let k = 0; k < 3000; k++) {
      const a = Math.floor(rnd() * 101), b = Math.floor(rnd() * (101 - a)), c = Math.floor(rnd() * (101 - a - b));
      const w = [a, b, c, 100 - a - b - c];
      const s = shares(w, n);
      assert.equal(Object.values(s).reduce((x, y) => x + y, 0), profit(n));
      assert.ok(Object.values(s).every(v => v % 10_000 === 0 && v >= 0));
    }
  }
});

test('elmozdulás: a specifikáció példája 45', () => {
  assert.equal(shift([50, 25, 25, 0], [10, 60, 20, 10]), 45);
  assert.equal(shift([25, 25, 25, 25], [25, 25, 25, 25]), 0);
  assert.equal(shift([100, 0, 0, 0], [0, 0, 0, 100]), 100);
  assert.equal(shift([50, 50, 0, 0], null), null);
});

test('súlyozás érvényessége', () => {
  assert.ok(isValidWeights([25, 25, 25, 25]));
  assert.ok(!isValidWeights([25, 25, 25, 24]));
  assert.ok(!isValidWeights([25.5, 24.5, 25, 25]));
  assert.ok(!isValidWeights([-1, 51, 25, 25]));
});

test('csoportbontás', () => {
  assert.deepEqual(groupSizes(13), [5, 4, 4]);
  assert.deepEqual(groupSizes(9), [5, 4]);
  assert.deepEqual(groupSizes(12), [6, 6]);
  assert.deepEqual(groupSizes(4), [4]);
  assert.equal(groupSizes(7), null);
  assert.equal(groupSizes(3), null);
  for (let t = 8; t <= 60; t++) {
    const s = groupSizes(t);
    assert.ok(s, 'van bontás: ' + t);
    assert.equal(s.reduce((a, b) => a + b, 0), t);
    assert.ok(s.every(x => x >= 4 && x <= 6));
  }
});

test('vakfolt-mutatók', () => {
  const b = blindSpot([
    { pid: 'a', shift13: 40, estOthers: 30, estSelf: 10 },
    { pid: 'b', shift13: 20, estOthers: 20, estSelf: 5 },
    { pid: 'c', shift13: 0, estOthers: 25, estSelf: 0 },
  ]);
  assert.equal(b.rows[0].actualOthers, 10);
  assert.equal(b.rows[0].gap, 20);
  assert.equal(b.rows[0].under, 30);
  assert.equal(b.avgEstOthers, 25);
  assert.equal(b.avgEstSelf, 5);
  assert.equal(b.avgActual, 20);
});

test('személyes mutatók és formázás', () => {
  const m = personMetrics({ D1: { w: [25, 25, 25, 25] }, D3: { w: [0, 0, 100, 0] } }, { D2: { w: [25, 25, 25, 25] } }, 'C', 4);
  assert.equal(m.shareD1, 11_000_000);
  assert.equal(m.shareD3, 24_000_000);
  assert.equal(m.shift13, 75);
  assert.equal(fmtM(10_450_000), '10,45 M Ft');
});
