import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conPoi, daFarEntrare, leggiPoi } from '../src/renderer/drop.js';
import { leggi, rigaScena } from '../src/renderer/brano.js';

test('la riga «poi»: nome della scena e cicli', () => {
  assert.deepEqual(leggiPoi('drop 8'), { scena: 'drop', dopo: 8 });
  assert.deepEqual(leggiPoi('drop'), { scena: 'drop', dopo: 4 });
  assert.deepEqual(leggiPoi('drop due 2'), { scena: 'drop due', dopo: 2 });
  assert.equal(leggiPoi(true), null);
  assert.equal(leggiPoi(undefined), null);
  assert.equal(leggiPoi('drop 0'), null);
});

test('«poi» si legge dal file e si riscrive uguale', () => {
  const b = leggi('// @beat\n\n// @scena salita · poi drop 4\ns("sd*8")\n\n// @scena drop\ns("bd*4")\n');
  assert.equal(b.beat.scene[0].info.poi, 'drop 4');
  assert.equal(rigaScena('salita', b.beat.scene[0].info), '// @scena salita · poi drop 4');
});

const scena = (nome, extra = {}) => ({ nome, codice: `setcpm(140/4)\ns("${nome}")`, inizio: 14, ...extra });
const msg = (scene, indice = 0) => ({ tipo: 'entra', beat: { base: 'ruggine', indice, scene }, nome: 'beat', ch: 0, unico: true });

test('il messaggio della salita porta quello del drop, senza il tempo del brano', () => {
  const m = conPoi(msg([scena('salita', { poi: 'drop 4' }), scena('drop', { volume: 0.8 })]), { cicli: 0 });
  assert.equal(m.poi.dopo, 4);
  assert.equal(m.poi.msg.beat.indice, 1);
  assert.equal(m.poi.msg.provenienza, 'ruggine ◆2');
  assert.equal(m.poi.msg.volume, 0.8);
  assert.equal(m.poi.msg.auto, true);
  assert.ok(!m.poi.msg.codice.includes('setcpm'));
  assert.ok(m.poi.msg.codice.includes('s("drop")'));
});

test('senza riga, con una scena che non c\'è o con un giro: niente di automatico in più', () => {
  assert.equal(conPoi(msg([scena('salita'), scena('drop')]), {}).poi, undefined);
  assert.equal(conPoi(msg([scena('salita', { poi: 'boh 4' })]), {}).poi, undefined);
  const giro = conPoi(msg([scena('a', { poi: 'b 4' }), scena('b', { poi: 'a 4' })]), {});
  assert.equal(giro.poi.msg.poi, undefined);
});

test('il drop si fa entrare mezzo ciclo prima, e solo se la salita resta', () => {
  const l = { a: Infinity, poi: { da: 12 } };
  assert.deepEqual(daFarEntrare([l], 11.4), []);
  assert.deepEqual(daFarEntrare([l], 11.5), [l]);
  assert.deepEqual(daFarEntrare([{ ...l, a: 12 }], 11.9), []);
});
