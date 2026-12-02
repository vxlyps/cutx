import test from 'node:test';
import assert from 'node:assert/strict';
import { dentro } from '../src/renderer/finestra-mobile.js';

test('la finestra resta dentro lo schermo e tra le misure ammesse', () => {
  assert.deepEqual(dentro({ x: 5000, y: 5000, l: 300 }, 1440, 900, 200), { l: 300, x: 1132, y: 692 });
  assert.deepEqual(dentro({ x: -50, y: -50, l: 300 }, 1440, 900), { l: 300, x: 8, y: 8 });
  assert.equal(dentro({ x: 0, y: 0, l: 50 }, 1440, 900).l, 180, 'non più piccola del minimo');
  assert.equal(dentro({ x: 0, y: 0, l: 3000 }, 1440, 900).l, 720, 'non più grande del massimo');
  assert.equal(dentro({ x: 0, y: 0, l: 500 }, 400, 900).l, 384, 'mai più larga dello schermo');
});
