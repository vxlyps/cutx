// Il drop: una scena del beat può dire cosa viene dopo (// @scena salita · poi drop 4). Chi manda la salita prepara anche il messaggio del drop;
// il motore live lo tiene sulla salita (`l.poi`) e lo fa entrare all'ultimo momento, così fino ad allora la salita è un livello come gli altri.
// Modulo puro: lo provano i test.
import { separa } from './coda.js';
import { senzaTempo } from './brano.js';

export const DOPO_PREDEFINITO = 4;
export const ANTICIPO_POI = 0.5; // cicli: quanto prima del suo confine il drop diventa un livello vero (molto più dell'anticipo del riproduttore)

// "drop 4" → { scena: 'drop', dopo: 4 }; "drop" → dopo 4 cicli; altro → null. Il nome della scena può avere spazi.
export function leggiPoi(valore) {
  if (typeof valore !== 'string') return null;
  const m = valore.trim().match(/^(.*?)(?:\s+(\d+))?$/);
  const scena = m?.[1]?.trim();
  const dopo = m?.[2] === undefined ? DOPO_PREDEFINITO : Number(m[2]);
  return scena && dopo >= 1 && dopo <= 64 ? { scena, dopo } : null;
}

// Il messaggio d'entrata di una scena del beat, con dentro quello della scena che la segue (e così via, senza giri).
// secco: la dissolvenza «niente» da dare al drop.
export function conPoi(msg, secco, visti = new Set()) {
  const beat = msg.beat;
  const poi = leggiPoi(beat?.scene?.[beat.indice]?.poi);
  if (!poi) return msg;
  const k = beat.scene.findIndex((s) => s.nome === poi.scena);
  visti.add(beat.indice);
  if (k < 0 || visti.has(k)) return msg;
  const s = beat.scene[k];
  const pre = senzaTempo(s.codice.slice(0, s.inizio)); // il tempo del set resta quello che suona
  const { codice, coda } = separa(pre + s.codice.slice(s.inizio));
  const dopo = {
    tipo: 'entra', auto: true, beat: { ...beat, indice: k }, codice, coda: coda.length ? coda : undefined, inizio: pre.length,
    nome: msg.nome, provenienza: `${beat.base} ◆${k + 1}`, ch: msg.ch, unico: msg.unico, volume: s.volume, dissolvenza: secco,
  };
  return { ...msg, poi: { dopo: poi.dopo, msg: conPoi(dopo, secco, visti) } };
}

// I livelli il cui drop va fatto entrare adesso: `fine` è il ciclo fino a cui è già tutto programmato. Un livello che sta uscendo non conta.
export const daFarEntrare = (livelli, fine) => livelli.filter((l) => l.poi && l.a === Infinity && fine >= l.poi.da - ANTICIPO_POI);
