import test from 'node:test';
import assert from 'node:assert/strict';
import { classeDi, giro, mossaA, pianoCambio, statoCanali } from '../src/renderer/cambio.js';

const v = (nome, codice = 's("x")') => ({ nome, codice });
const canali = [
  { ch: 0, tipi: ['drum'], vecchio: v('beat', 's("bd*4")'), nuovo: v('groove', 's("bd ~ ~ bd")') },
  { ch: 1, tipi: ['keys', 'arp'], vecchio: v('stab'), nuovo: v('chord') },
  { ch: 2, tipi: ['bass'], vecchio: v('sub', 'note("<c2 g1>").s("sine").lpf(300)'), nuovo: v('reese', 'note("<f1 a1>").s("sawtooth")') },
  { ch: 3, tipi: ['lead'], vecchio: null, nuovo: v('hook') },
  { ch: 7, tipi: ['stray'], vecchio: v('jam'), nuovo: v('x') },
];

test('classi: il CH8 non partecipa', () => {
  assert.equal(classeDi(['stray']), null);
  assert.equal(classeDi(['drum']), 'drum');
  assert.equal(classeDi(['pad']), 'giro');
  assert.equal(classeDi(['keys', 'arp']), 'melodia');
});

test('il giro: testa nuova, suono e effetti di prima; se non si riconosce, null', () => {
  assert.equal(giro('note("<c2 g1>").s("sine").lpf(300)', 'note("<f1 a1>").s("sawtooth")'), 'note("<f1 a1>").s("sine").lpf(300)');
  assert.equal(giro('n("0 2").scale("C:minor").s("saw")', 'n("5 7").scale("F:minor")'), 'n("5 7").scale("F:minor").s("saw")');
  assert.equal(giro('s("bd*4")', 'note("c")'), null);
});

test('le quattro mosse da 32 cicli (L = 8): tempi giusti', () => {
  const p = pianoCambio({ S0: 100, durata: 32, canali });
  assert.equal(p.G, 116);
  assert.equal(p.fine, 132);
  const a = (f) => p.azioni.filter(f);
  // melodia vecchia: sfoltita a 100, 102, 104, 106, esce a 108
  assert.deepEqual(a((x) => x.ch === 1 && x.tipo === 'coda' && x.imposta[0].startsWith('.degradeBy')).map((x) => [x.ciclo, x.imposta[0]]), [[100, '.degradeBy(0.25)'], [102, '.degradeBy(0.5)'], [104, '.degradeBy(0.75)'], [106, '.degradeBy(0.9)']]);
  assert.equal(a((x) => x.ch === 1 && x.tipo === 'togli')[0].ciclo, 108);
  // melodia nuova: entra a G+L = 124 ancorata a G, poi si infittisce, a 132 la coda si pulisce
  const n = a((x) => x.ch === 1 && x.tipo === 'entra')[0];
  assert.deepEqual([n.ciclo, n.zero, n.coda], [124, 116, ['.undegradeBy(0.75)']]);
  assert.equal(a((x) => x.ch === 1 && x.tipo === 'coda-pulisci')[0].ciclo, 132);
  // batteria: la nuova (temporanea) entra a 108, ancorata a 108; il vecchio esce a 116 e al suo posto il beat vero (stessa fase)
  const dn = a((x) => x.ch === 0 && x.tipo === 'entra');
  assert.deepEqual(dn.map((x) => [x.ciclo, x.nome, x.zero]), [[108, 'groove·cambio', 108], [116, 'beat', 108]]);
  assert.deepEqual(a((x) => x.ch === 0 && x.tipo === 'togli').map((x) => [x.ciclo, x.nome]), [[116, 'groove·cambio']], 'il beat vecchio non esce: lo sostituisce il beat nuovo');
  // basso: giro a G (stesso nome), pelle a G+L con la clip nuova; il vecchio esce a G+L
  assert.deepEqual(a((x) => x.ch === 2 && x.tipo === 'entra').map((x) => [x.ciclo, x.nome, x.di, x.zero]), [[116, 'sub', 'giro', 116], [124, 'reese', 'nuovo', 116]]);
  assert.equal(a((x) => x.ch === 2 && x.tipo === 'entra')[0].codice, 'note("<f1 a1>").s("sine").lpf(300)');
  assert.equal(a((x) => x.ch === 2 && x.tipo === 'togli')[0].ciclo, 124);
});

test('regole: canale vuoto resta vuoto (a meno che armato), CH8 mai, lascia com\'è, clip già della canzone nuova', () => {
  const p = pianoCambio({ S0: 0, durata: 16, canali });
  assert.equal(p.azioni.filter((x) => x.ch === 3).length, 0, 'CH4 vuoto: non entra niente');
  assert.equal(p.azioni.filter((x) => x.ch === 7).length, 0, 'CH8 mai');
  const armato = pianoCambio({ S0: 0, durata: 16, canali: canali.map((c) => (c.ch === 3 ? { ...c, armato: true } : c)) });
  assert.ok(armato.azioni.some((x) => x.ch === 3 && x.tipo === 'entra'), 'armato: entra');
  const tieni = pianoCambio({ S0: 0, durata: 16, canali: canali.map((c) => (c.ch === 1 ? { ...c, tieni: true } : c)) });
  assert.equal(tieni.azioni.filter((x) => x.ch === 1).length, 0);
  const gia = pianoCambio({ S0: 0, durata: 16, canali: canali.map((c) => (c.ch === 2 ? { ...c, giaDelBrano: true } : c)) });
  assert.equal(gia.azioni.filter((x) => x.ch === 2).length, 0);
});

test('un canale senza niente di nuovo esce nella sua mossa; testa non riconosciuta: esce alla mossa 1 ed entra alla 4', () => {
  const senza = pianoCambio({ S0: 0, durata: 16, canali: [{ ch: 2, tipi: ['bass'], vecchio: v('sub', 'note("c2")'), nuovo: null }] });
  assert.deepEqual(senza.azioni.map((x) => [x.ciclo, x.tipo]), [[8, 'togli']]);
  const strano = pianoCambio({ S0: 0, durata: 16, canali: [{ ch: 4, tipi: ['pad'], vecchio: v('p', 's("noise")'), nuovo: v('q', 'note("c3")') }] });
  assert.deepEqual(strano.azioni.map((x) => [x.ciclo, x.tipo]), [[4, 'togli'], [12, 'entra']]);
});

test('tempo: fino all\'8% rampa dalla mossa 2, oltre salto sull\'uno nuovo', () => {
  const rampa = pianoCambio({ S0: 0, durata: 16, canali: [], tempo: { da: 140, a: 144 } });
  assert.equal(rampa.azioni.length, 4);
  assert.deepEqual([rampa.azioni[0].ciclo, rampa.azioni.at(-1).ciclo, rampa.azioni.at(-1).bpm], [4, 7, 144]);
  const salto = pianoCambio({ S0: 0, durata: 16, canali: [], tempo: { da: 140, a: 174 } });
  assert.deepEqual(salto.azioni, [{ ciclo: 8, tipo: 'tempo', bpm: 174 }]);
  assert.equal(pianoCambio({ S0: 0, durata: 16, canali: [], tempo: { da: 140, a: 140 } }).azioni.length, 0);
});

test('mossa e stato dei canali', () => {
  const p = pianoCambio({ S0: 0, durata: 16, canali });
  assert.deepEqual([-1, 0, 4, 8, 12, 16].map((c) => mossaA(p, c - (c === 0 ? 1 : 0))), [-1, -1, 1, 2, 3, 4]);
  assert.deepEqual(statoCanali(p, canali), ['arriva', 'arriva', 'arriva', 'vuoto', 'vuoto'].map((s, i) => (i === 4 ? 'resta' : s)));
});
