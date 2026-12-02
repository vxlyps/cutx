import test from 'node:test';
import assert from 'node:assert/strict';
import { righeDissolvenza, rigaInutile, senzaInutili } from '../src/renderer/coda.js';

test('3e: le identità esatte non si mostrano, tutto il resto sì', () => {
  for (const r of ['.gain(1)', '.gain(1.0)', '.lpf(20000)', '.hpf(0)', '.room(0)', '.delay(0)', '.speed(1)', '.pan(.5)', ' .fast(1) ']) assert.equal(rigaInutile(r), true, r);
  for (const r of ['.gain(.8)', '.lpf(1200)', '.room(.4)', '.fast(2)', '.lpf(sine.range(200, 800))', '.s("sawtooth")', '.gain(1.01)', '.unaltra(1)']) assert.equal(rigaInutile(r), false, r);
  assert.deepEqual(senzaInutili(['.lpf(900)', '.gain(1)', '.room(0)', '.delay(.3)']), ['.lpf(900)', '.delay(.3)']);
});

test('3d: la dissolvenza è una riga con i numeri veri, solo mentre dura', () => {
  const entra = { verso: 'entra', da: 8, a: 12, filtro: 'lp' };
  assert.deepEqual(righeDissolvenza(entra, 7), []);
  assert.deepEqual(righeDissolvenza(entra, 8), ['.gain(line(0, 1).slow(4))', '.lpf(line(150, 20000).slow(4))']);
  assert.deepEqual(righeDissolvenza(entra, 11.9).length, 2);
  assert.deepEqual(righeDissolvenza(entra, 12), []);
  assert.deepEqual(righeDissolvenza({ verso: 'esce', da: 0, a: 2, filtro: 'hp' }, 1), ['.gain(line(1, 0).slow(2))', '.hpf(line(20, 6000).slow(2))']);
  assert.deepEqual(righeDissolvenza({ verso: 'esce', da: 0, a: 2, filtro: null }, 1), ['.gain(line(1, 0).slow(2))']);
  assert.deepEqual(righeDissolvenza(null, 3), []);
  assert.deepEqual(righeDissolvenza({ verso: 'esce', da: 4, a: 4 }, 4), []);
});
