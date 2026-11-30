// «Dal primo colpo»: una clip parte dal suo inizio, su una griglia comune. Ogni livello ricorda il ciclo `zero` e il pattern suonato è
// spostato di tanto: ancora(globali(coda(base)), zero). Prima gli effetti, poi l'ancora: al contrario MEZZO e DOPPIO partono dal punto
// sbagliato. La base compilata non si ancora mai. Un livello qui è { id, ch, nome, provenienza, beat, da, a, zero }.
// Modulo puro: lo provano i test.

const resto = (x, n) => ((x % n) + n) % n;

// Il primo uno + k·n che non è già passato (`prossimo` è il primo ciclo non ancora programmato): «entra tra n».
export const confineGriglia = (prossimo, n, uno) => uno + Math.ceil((prossimo - uno) / n) * n;

// L'ultimo uno + k·passo già arrivato.
export const ultimoSullaFrase = (ciclo, uno, passo = 4) => uno + Math.floor((ciclo - uno) / passo) * passo;

// Dal confine in poi non suona più niente (i colpi del controller sono temporanei: non contano).
export const liveVuoto = (livelli, confine) => !livelli.some((l) => l.provenienza !== 'controller' && l.a > confine);

// La stessa clip nello stesso CH: la provenienza porta con sé canzone e scena.
export const stessaClip = (nuovo, vecchio) =>
  (nuovo.ch ?? null) === (vecchio.ch ?? null) && nuovo.nome === vecchio.nome && nuovo.provenienza === vecchio.provenienza;

// Al ciclo `da` il livello è ancora quello che suona: o dura oltre, oppure lo toglieva lì un livello in attesa che il lancio di `da`
// può rimpiazzare (il motore lo tiene in `scambiati`; senza, un rimpiazzo e un OUT sullo stesso confine sarebbero uguali).
const suonaA = (vecchio, livelli, da) =>
  vecchio.a > da || livelli.some((w) => w.da >= da && (w.ch ?? null) === (vecchio.ch ?? null) && w.scambiati?.includes(vecchio));

// Lo `zero` del livello che entra al ciclo `da`: al posto di sé stesso che suona la fase non cambia, altrimenti riparte
// (con `inFrase`, un testo nuovo scritto a mano che entra subito: in fase con la frase da 4).
export function zeroDi(nuovo, livelli, da, { inFrase = false, uno = 0 } = {}) {
  const suonava = livelli.find((v) => stessaClip(nuovo, v) && v.da < da && suonaA(v, livelli, da));
  if (suonava) return suonava.zero;
  return inFrase ? ultimoSullaFrase(da, uno) : da;
}

export const ancora = (pattern, zero) => (zero ? pattern.late(zero) : pattern);

// Le scivolate delle manopole sono scritte in tempo del set: dentro l'ancora vanno spostate indietro, o restano ferme.
export const spostaScivolate = (scivolate, zero) =>
  Object.fromEntries(Object.entries(scivolate ?? {}).map(([chiave, g]) => [chiave, { ...g, t0: g.t0 - zero, t1: g.t1 - zero }]));

// La fase è `zero` detta rispetto all'uno, per salvarla e rimetterla dopo un riavvio. Si conta su 64 cicli, e rimettendola
// `zero` non cade mai dopo l'uno.
export const faseDi = (zero, uno) => resto(zero - uno, 64);
export const zeroDaFase = (fase, uno) => uno - resto(64 - fase, 64);
