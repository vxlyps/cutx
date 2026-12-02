import test from 'node:test';
import assert from 'node:assert/strict';
import { manopole } from '../src/renderer/striscia-effetti.js';

test('senza effetti tutto è neutro, il volume c\'è sempre', () => {
  const m = manopole([], 0.8);
  assert.equal(m.length, 8);
  assert.deepEqual(m.slice(0, 7).map((x) => x.attiva), [false, false, false, false, false, false, false]);
  assert.equal(m[7].testo, '80');
  assert.equal(m[0].pos, 0.5);
});

test('le righe della coda accendono le manopole giuste', () => {
  const m = manopole(['.lpf(742)', '.lpq(8)', '.delay(.4)', '.room(0.5)', '.fast(2)', '.distort(1.5)', '.transpose(-5)'], 1);
  assert.deepEqual(m.map((x) => x.attiva), [true, true, true, true, true, true, true, true]);
  assert.ok(m[0].pos < 0.5, 'passa-basso a sinistra');
  assert.equal(m[0].testo, '742 Hz');
  assert.equal(m[4].testo, '×2');
  assert.equal(m[6].testo, '-5 st');
});

test('passa-alto a destra, l\'ultima riga vince', () => {
  const m = manopole(['.hpf(800)', '.lpf(500)', '.lpf(900)']);
  assert.equal(m[0].testo, '900 Hz');
  assert.ok(manopole(['.hpf(800)'])[0].pos > 0.5);
});
