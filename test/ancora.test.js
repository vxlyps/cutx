import { test } from 'node:test';
import assert from 'node:assert/strict';
import { core, mini } from './strudel.js';
import { applica, commuta } from '../src/renderer/coda.js';
import {
  confineGriglia, ultimoSullaFrase, liveVuoto, stessaClip, zeroDi, ancora, spostaScivolate, faseDi, zeroDaFase,
} from '../src/renderer/ancora.js';

const note = (testo) => mini.mini(testo);
const numero = (n) => Math.round(n * 1e6) / 1e6;
// gli attacchi fra due cicli, in ordine: [quando, valore]
const eventi = (pattern, da, a) => pattern
  .queryArc(da, a)
  .filter((h) => h.hasOnset())
  .map((h) => [numero(h.whole.begin.valueOf()), h.value])
  .sort((x, y) => x[0] - y[0]);
const sposta = (lista, di) => lista.map(([t, v]) => [numero(t + di), v]);
const valori = (pattern, da, a) => eventi(pattern, da, a).map(([, v]) => v);

test('griglia: il primo multiplo di N dall\'uno, non ancora passato', () => {
  assert.equal(confineGriglia(37, 4, 0), 40);
  assert.equal(confineGriglia(40, 4, 0), 40);
  assert.equal(confineGriglia(37, 1, 0), 37);
  assert.equal(confineGriglia(37, 4, 35), 39); // dopo «frase da capo»
  assert.equal(confineGriglia(3, 8, 35), 3); // l'uno è più avanti
});

test('ultimo sulla frase: l\'ultimo multiplo di 4 dall\'uno', () => {
  assert.equal(ultimoSullaFrase(39, 0), 36);
  assert.equal(ultimoSullaFrase(40, 0), 40);
  assert.equal(ultimoSullaFrase(37.9, 35), 35);
  assert.equal(ultimoSullaFrase(34, 35), 31);
  assert.equal(ultimoSullaFrase(39, 0, 8), 32);
});

test('ciclo 37: con l\'ancora la salita suona come è scritta', () => {
  const salita = note('<4 8 16 32>');
  assert.deepEqual(valori(ancora(salita, 40), 40, 44), [4, 8, 16, 32]);
  assert.notDeepEqual(valori(salita, 37, 41), [4, 8, 16, 32]);
  assert.equal(ancora(salita, 0), salita);
});

test('MEZZO, DOPPIO, INDIETRO: prima l\'effetto, poi l\'ancora', () => {
  const base = note('<f1 db2 ab1 eb2>');
  for (const effetto of [(p) => p.slow(2), (p) => p.fast(2), (p) => p.rev()]) {
    const atteso = sposta(eventi(effetto(base), 0, 8), 37);
    assert.ok(atteso.length > 0);
    assert.deepEqual(eventi(ancora(effetto(base), 37), 37, 45), atteso);
  }
});

test('MEZZO premuto a zero+10 e lasciato a zero+14: il beat torna in fase', () => {
  const base = note('<f1 db2 ab1 eb2>');
  const zero = 37;
  const dritto = ancora(base, zero);
  const premuto = commuta(dritto, ancora(base.slow(2), zero), zero + 10);
  const lasciato = commuta(premuto, ancora(base, zero), zero + 14);
  assert.deepEqual(eventi(lasciato, zero + 14, zero + 22), eventi(dritto, zero + 14, zero + 22));
});

test('il cambio sul battito resta in tempo del set', () => {
  const z = 37;
  const p = commuta(ancora(note('a*4'), z), ancora(note('b*4'), z), z + 2.25);
  assert.deepEqual(eventi(p, z + 2, z + 2.5), [[39, 'a'], [39.25, 'b']]);
});

test('scivolata: dentro l\'ancora si muove, e l\'originale non cambia', () => {
  const zero = 40;
  const originale = { lpf: { da: 200, a: 1000, t0: 44, t1: 46 } };
  const spostate = spostaScivolate(originale, zero);
  const base = note('a*4').fmap((v) => ({ s: v }));
  const r = applica(base, ['.lpf(1000)'], { scivolate: spostate, segnale: core.signal });
  assert.equal(r.errore, undefined);
  const aMeta = ancora(r.pattern, zero).queryArc(45, 45.25).find((h) => h.hasOnset()).value.cutoff;
  assert.ok(Math.abs(aMeta - 600) < 60, `a metà fra 200 e 1000, letto ${aMeta}`);
  assert.deepEqual(originale, { lpf: { da: 200, a: 1000, t0: 44, t1: 46 } });
  assert.deepEqual(spostaScivolate(undefined, zero), {});
});

const clip = (altro = {}) => ({ id: 1, ch: 'CH2', nome: 'basso', provenienza: 'ruggine §2', beat: null, da: 0, a: Infinity, zero: 12, ...altro });
const nuovo = { ch: 'CH2', nome: 'basso', provenienza: 'ruggine §2' };
const dove = { inFrase: false, uno: 0 };

test('stessa clip: stesso CH, nome e provenienza', () => {
  assert.equal(stessaClip(nuovo, clip()), true);
  assert.equal(stessaClip(nuovo, clip({ ch: 'CH3' })), false);
  assert.equal(stessaClip(nuovo, clip({ nome: 'lead' })), false);
  assert.equal(stessaClip(nuovo, clip({ provenienza: 'altra §2' })), false);
  assert.equal(stessaClip({ ...nuovo, ch: null }, clip({ ch: undefined })), true);
});

test('eredità: al posto di sé stessa che suona, la fase non cambia', () => {
  assert.equal(zeroDi(nuovo, [clip()], 39, dove), 12);
});

test('eredità: scena diversa, altra canzone, altro CH o dopo un\'uscita si riparte', () => {
  assert.equal(zeroDi(nuovo, [clip({ provenienza: 'ruggine §3' })], 39, dove), 39);
  assert.equal(zeroDi(nuovo, [clip({ provenienza: 'altra §2' })], 39, dove), 39);
  assert.equal(zeroDi(nuovo, [clip({ ch: 'CH3' })], 39, dove), 39);
  assert.equal(zeroDi(nuovo, [clip({ a: 36 })], 40, dove), 40);
});

test('eredità: un livello solo in attesa non passa niente', () => {
  assert.equal(zeroDi(nuovo, [clip({ da: 40, zero: 40 })], 40, dove), 40);
  assert.equal(zeroDi(nuovo, [clip({ da: 44, zero: 44 })], 40, dove), 40);
});

// Lo stato vero del motore dopo un lancio che aspetta il 40, senza dissolvenza: chi suona ha a = 40 e chi aspetta lo tiene in `scambiati`.
test('eredità: B rimpiazzato mentre aspetta, la fase è di chi sta suonando', () => {
  const a = clip({ a: 40 });
  const b = clip({ id: 2, da: 40, zero: 99, scambiati: [a] });
  assert.equal(zeroDi(nuovo, [a, b], 40, dove), 12);
});

test('eredità: anche se in attesa c\'era un\'altra scena, quella che suona tiene la sua fase', () => {
  const a = clip({ a: 40 });
  const w = clip({ id: 2, provenienza: 'ruggine §3', da: 40, zero: 40, scambiati: [a] });
  assert.equal(zeroDi(nuovo, [a, w], 40, dove), 12);
});

test('eredità: OUT sullo stesso confine del rilancio, la clip riparte', () => {
  assert.equal(zeroDi(nuovo, [clip({ a: 40 })], 40, dove), 40);
});

test('eredità: durante un\'uscita sfumata la clip suona ancora, e tiene la fase', () => {
  assert.equal(zeroDi(nuovo, [clip({ a: 44 })], 40, dove), 12);
});

test('testo nuovo a mano: zero sul multiplo di 4, ma l\'eredità vince', () => {
  assert.equal(zeroDi(nuovo, [], 39, { inFrase: true, uno: 0 }), 36);
  assert.equal(zeroDi(nuovo, [clip()], 39, { inFrase: true, uno: 0 }), 12);
});

test('live vuoto: niente che suoni oltre il confine, colpi a parte', () => {
  assert.equal(liveVuoto([], 40), true);
  assert.equal(liveVuoto([clip({ a: 40 }), clip({ a: 38 })], 40), true);
  assert.equal(liveVuoto([clip({ provenienza: 'controller' })], 40), true);
  assert.equal(liveVuoto([clip({ da: 44 })], 40), false);
  assert.equal(liveVuoto([clip({ a: 41 })], 40), false);
});

test('fase: si salva e si rimette, mai dopo l\'uno, anche passato il giro di 64', () => {
  assert.equal(faseDi(40, 0), 40);
  assert.equal(zeroDaFase(faseDi(40, 0), 100), 100 - 24);
  assert.equal(faseDi(37, 40), 61);
  for (const [z, u] of [[40, 0], [37, 40], [200, 3], [3, 200]]) {
    const dopo = zeroDaFase(faseDi(z, u), u);
    assert.equal(faseDi(dopo, u), faseDi(z, u));
    assert.ok(dopo <= u);
  }
});
