import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLPI_PREDEFINITI, aggiornaColpi, dividiCatena, espandi, gradinoMs, leggiColpi, passiDi, rigaGlobaleAl, vociAl } from '../src/renderer/colpi.js';

test('una catena si divide in voci, anche con funzioni dentro e virgole', () => {
  assert.deepEqual(dividiCatena('.fast(2)').map((v) => v.chiave), ['fast']);
  assert.deepEqual(dividiCatena('.degradeBy(.4).sometimesBy(.3, x => x.ply(2))').map((v) => v.chiave), ['degradeBy', 'sometimesBy']);
  assert.equal(dividiCatena('.sometimesBy(.3, x => x.ply(2))')[0].testo, '.sometimesBy(.3, x => x.ply(2))');
  assert.deepEqual(dividiCatena('.s("a.b").lpf(2)').map((v) => v.chiave), ['s', 'lpf'], 'un punto dentro una stringa non divide');
  assert.equal(dividiCatena('fast(2)'), null);
  assert.equal(dividiCatena('.fast(2'), null);
  assert.equal(dividiCatena('.fast(2).'), null);
});

test('i valori a gradini avanzano e si fermano sull\'ultimo', () => {
  assert.equal(passiDi('.ply({2,4,8})'), 3);
  assert.equal(passiDi('.hpf({400,900}).gain({.1,.2,.3,.4})'), 4);
  assert.equal(passiDi('.fast(2)'), 1);
  assert.equal(espandi('.ply({2,4,8})', 0), '.ply(2)');
  assert.equal(espandi('.ply({2,4,8})', 1), '.ply(4)');
  assert.equal(espandi('.ply({2,4,8})', 9), '.ply(8)');
  assert.equal(espandi('.sometimes(x => { return x.fast(2) })', 1), '.sometimes(x => { return x.fast(2) })', 'il corpo di una funzione non è un gradino');
});

test('il file dei colpi: gli otto predefiniti, nell\'ordine dei tasti', () => {
  const { colpi, errori } = leggiColpi(COLPI_PREDEFINITI);
  assert.deepEqual(errori, []);
  assert.deepEqual(colpi.map((c) => c?.nome ?? null), ['sale', 'eco', 'vuoto', 'mezzo', 'roll', 'fiato', 'pulisci ch', 'pulisci tutto']);
  assert.deepEqual(colpi.map((c) => c.bersaglio), ['livello', 'tutto', 'ritmo', 'beat', 'beat', 'tutto', 'pulisci', 'pulisci']);
  const roll = colpi[4];
  assert.equal(roll.passi, 3);
  assert.deepEqual(vociAl(roll, 2), [{ chiave: 'ply', testo: '.ply(8)' }]);
  assert.deepEqual(colpi.slice(6).map((c) => c.catena), ['canale', 'tutto']);
  assert.equal(rigaGlobaleAl(colpi[1], 0), 'all(x => x.delay(.7).delayfeedback(.6))');
  const sale = colpi[0];
  assert.equal(sale.base, 's("white*16").decay(.12).sustain(0)');
  assert.deepEqual(vociAl(sale, 4).map((v) => v.testo), ['.hpf(9000)', '.gain(.26)']);
  assert.equal(sale.passi, 5);
});

test('righe sbagliate: si dice quale e perché, le altre vanno', () => {
  const { colpi, errori } = leggiColpi(['// c', 'uno · beat · .fast(2)', 'due · nessuno · .rev()', 'tre · beat · fast(2)', 'quattro', 'cinque · livello · .gain(1)', '', 'sei · tutto · .lpf(900)'].join('\n'));
  assert.deepEqual(colpi.map((c) => c.nome), ['uno', 'sei']);
  assert.equal(errori.length, 4);
  assert.deepEqual(errori.map((e) => e.riga), [3, 4, 5, 6]);
  assert.match(errori[0].errore, /bersaglio/);
});

test('un gradino dura due battiti', () => {
  assert.equal(gradinoMs(120), 1000);
  assert.equal(gradinoMs(60), 2000);
});

test('il bersaglio «spina» dei file vecchi vale «beat»', () => {
  const { colpi, errori } = leggiColpi('mezzo · spina · .slow(2)\ndoppio · beat · .fast(2)');
  assert.deepEqual(errori, []);
  assert.deepEqual(colpi.map((c) => c.bersaglio), ['beat', 'beat']);
});

test('il vecchio colpi.cutx: solo la riga predefinita dello stop diventa un posto vuoto', () => {
  const vecchio = 'a · beat · .rev()\nstop · tutto · .gain(0)\nb · beat · .rev()\n';
  const nuovo = aggiornaColpi(vecchio);
  assert.equal(nuovo, 'a · beat · .rev()\n-\nb · beat · .rev()\n');
  assert.equal(aggiornaColpi(nuovo), nuovo, 'una seconda volta non cambia niente');
  assert.equal(aggiornaColpi(vecchio.replaceAll('\n', '\r\n')), nuovo.replaceAll('\n', '\r\n'), 'con gli a capo di Windows, che restano');
  for (const mio of ['stop · tutto · .gain(.1)', '// stop · tutto · .gain(0)', 'stop · tutto · .gain(0).lpf(200)']) assert.equal(aggiornaColpi(mio), mio);
  assert.deepEqual(leggiColpi(nuovo).colpi.map((c) => c?.nome ?? null), ['a', null, 'b']);
  assert.deepEqual(leggiColpi(nuovo).errori, []);
});

test('l\'ordine vecchio dei tasti diventa il nuovo, con le mie righe di sale, eco, mezzo e roll', () => {
  const vecchio = ['// mio', 'roll · spina · .ply({3,6})', 'spezza · spina · .degradeBy(.4)', 'mezzo · spina · .slow(2)', 'doppio · spina · .fast(2)', 'indietro · spina · .rev()', 'stop · tutto · .gain(0)', 'sale · livello · s("white*8") · .hpf(900)', 'eco · tutto · .delay(.9)'].join('\n');
  const { colpi, errori } = leggiColpi(aggiornaColpi(vecchio));
  assert.deepEqual(errori, []);
  assert.deepEqual(colpi.map((c) => c.nome), ['sale', 'eco', 'vuoto', 'mezzo', 'roll', 'fiato', 'pulisci ch', 'pulisci tutto']);
  assert.equal(colpi[1].catena, '.delay(.9)');
  assert.equal(colpi[4].catena, '.ply({3,6})');
  assert.equal(colpi[3].bersaglio, 'beat');
  assert.equal(aggiornaColpi(aggiornaColpi(vecchio)), aggiornaColpi(vecchio));
  const mio = vecchio.replace('doppio', 'triplo');
  assert.ok(!aggiornaColpi(mio).includes('vuoto'), 'un ordine cambiato a mano non si tocca');
});
