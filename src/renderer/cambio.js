// Il CAMBIO «a specchio»: da una canzone alla successiva in 16, 32 o 64 cicli, in quattro mosse da L = durata/4 cicli l'una.
// Modulo puro (lo provano i test): da cosa suona e cosa c'è nella canzone nuova esce una lista di azioni a ciclo fisso.
// Chi esegue (app.js) le manda al motore quando arriva il ciclo; qui non c'è tempo né audio.
//
//   1 sfoltisci  KEYS, LEAD, FX, PERC vecchi: .degradeBy .25 .5 .75 .9 (ognuno L/4 cicli), poi escono.
//   2 battito    batteria vecchia .degradeBy(p), nuova .undegradeBy(1−p). Quando la mossa finisce la nuova prende il posto (il beat vero).
//   3 giro       BASS e PAD: cambia solo la testa note(…) / n(…).scale(…); suono vecchio, note nuove, ancorate a G.
//   4 pelle      BASS e PAD interi; le melodie nuove arrivano con .undegradeBy .75 .5 .25 .1, ancorate a G.
// G = S0 + 2L, l'«uno» della canzone nuova: tutte le parti con note si ancorano lì, la batteria a G − L.

export const DURATE = [16, 32, 64];
export const DURATA_PREDEFINITA = 32;
export const MOSSE = ['sfoltisci', 'battito', 'giro', 'pelle'];
const PASSI = [0.25, 0.5, 0.75, 0.9]; // quanto si sfoltisce il vecchio, passo dopo passo

// La classe di un canale, dai tipi che prende. null = non partecipa (CH8: il CAMBIO non lo tocca mai).
export function classeDi(tipi = []) {
  if (tipi.includes('stray')) return null;
  if (tipi.includes('drum')) return 'drum';
  if (tipi.includes('bass') || tipi.includes('pad')) return 'giro';
  return 'melodia';
}

// La «testa» di una parte con note: note("…") o n("…").scale("…"). Il giro è la testa nuova con il resto (suono, effetti) di prima.
const TESTA = /^(note|n)\(\s*"[^"]*"\s*\)(\s*\.scale\(\s*"[^"]*"\s*\))?/;
export function giro(vecchio, nuovo) {
  const a = TESTA.exec(String(vecchio).trimStart());
  const b = TESTA.exec(String(nuovo).trimStart());
  if (!a || !b) return null;
  return b[0] + String(vecchio).trimStart().slice(a[0].length);
}

const undegrade = (p) => `.undegradeBy(${Math.round((1 - p) * 100) / 100})`;
const degrade = (p) => `.degradeBy(${p})`;

// canali: [{ ch, tipi, vecchio: { nome, codice } | null, nuovo: { nome, codice, ... } | null, tieni?: bool, giaDelBrano?: bool }]
// tempo: { da, a } in BPM, o null. Ritorna { azioni, fine, mosse } con azioni ordinate per ciclo:
//   { ciclo, tipo: 'coda', ch, nome, imposta: [...] }       cambia la coda di quel livello (nome nel canale)
//   { ciclo, tipo: 'coda-pulisci', ch, nome }
//   { ciclo, tipo: 'entra', ch, nome, di: 'nuovo'|'giro'|'beat', codice, coda, zero }  (di dice da dove prendere codice e altri campi)
//   { ciclo, tipo: 'togli', ch, nome }                       il livello se ne va a quel ciclo
//   { ciclo, tipo: 'tempo', bpm }
export function pianoCambio({ S0, durata = DURATA_PREDEFINITA, canali, tempo = null }) {
  const L = durata / 4;
  const K = L / 4;
  const G = S0 + 2 * L;
  const fine = S0 + 4 * L;
  const azioni = [];
  const aggiungi = (a) => azioni.push(a);
  for (const c of canali) {
    const classe = classeDi(c.tipi);
    if (!classe || c.tieni || c.giaDelBrano) continue; // CH8, un canale «lascia com'è», una clip già della canzone nuova: non si tocca
    const { ch, vecchio, nuovo } = c;
    if (!vecchio && !(nuovo && c.armato)) continue; // canale vuoto: resta vuoto, a meno che io abbia armato qualcosa
    if (classe === 'melodia') {
      if (vecchio) {
        PASSI.forEach((p, k) => aggiungi({ ciclo: S0 + k * K, tipo: 'coda', ch, nome: vecchio.nome, imposta: [degrade(p)] }));
        aggiungi({ ciclo: S0 + L, tipo: 'togli', ch, nome: vecchio.nome });
      }
      if (nuovo) {
        const base = { ch, nome: nuovo.nome, zero: G };
        aggiungi({ ...base, ciclo: G + L, tipo: 'entra', di: 'nuovo', coda: [undegrade(0.25)] });
        [0.5, 0.75, 0.9].forEach((p, k) => aggiungi({ ciclo: G + L + (k + 1) * K, tipo: 'coda', ch, nome: nuovo.nome, imposta: [undegrade(p)] }));
        aggiungi({ ciclo: fine, tipo: 'coda-pulisci', ch, nome: nuovo.nome });
      }
    } else if (classe === 'drum') {
      if (!nuovo) {
        // niente batteria nella canzone nuova: la vecchia si sfoltisce nella sua mossa ed esce
        if (vecchio) {
          PASSI.forEach((p, k) => aggiungi({ ciclo: S0 + L + k * K, tipo: 'coda', ch, nome: vecchio.nome, imposta: [degrade(p)] }));
          aggiungi({ ciclo: G, tipo: 'togli', ch, nome: vecchio.nome });
        }
        continue;
      }
      const temp = `${nuovo.nome}·cambio`; // durante la mossa 2 la nuova suona accanto alla vecchia (due batterie)
      aggiungi({ ciclo: S0 + L, tipo: 'entra', ch, nome: temp, di: 'nuovo', codice: nuovo.codice, coda: [undegrade(PASSI[0])], zero: S0 + L });
      PASSI.slice(1).forEach((p, k) => aggiungi({ ciclo: S0 + L + (k + 1) * K, tipo: 'coda', ch, nome: temp, imposta: [undegrade(p)] }));
      if (vecchio) {
        PASSI.forEach((p, k) => aggiungi({ ciclo: S0 + L + k * K, tipo: 'coda', ch, nome: vecchio.nome, imposta: [degrade(p)] }));
        if (vecchio.nome !== 'beat') aggiungi({ ciclo: G, tipo: 'togli', ch, nome: vecchio.nome }); // il beat vecchio lo sostituisce il beat nuovo (stesso nome)
      }
      aggiungi({ ciclo: G, tipo: 'togli', ch, nome: temp });
      aggiungi({ ciclo: G, tipo: 'entra', ch, nome: 'beat', di: 'beat', zero: S0 + L }); // il beat vero, con le sue scene: stesso suono, stessa fase
    } else {
      // giro (BASS, PAD)
      const g = vecchio && nuovo ? giro(vecchio.codice, nuovo.codice) : null;
      if (vecchio && nuovo && !g) {
        // la testa non si riconosce: esce alla mossa 1
        aggiungi({ ciclo: S0 + L, tipo: 'togli', ch, nome: vecchio.nome });
      } else if (vecchio && g) {
        aggiungi({ ciclo: G, tipo: 'entra', ch, nome: vecchio.nome, di: 'giro', codice: g, zero: G }); // stesso nome: prende il posto del vecchio, note nuove
      }
      if (nuovo) {
        if (vecchio && g) aggiungi({ ciclo: G + L, tipo: 'togli', ch, nome: vecchio.nome });
        aggiungi({ ciclo: G + L, tipo: 'entra', ch, nome: nuovo.nome, di: 'nuovo', zero: G });
      } else if (vecchio) {
        aggiungi({ ciclo: G, tipo: 'togli', ch, nome: vecchio.nome }); // la canzone nuova non ha niente per questo canale: esce nella sua mossa
      }
    }
  }
  if (tempo && Number.isFinite(tempo.da) && Number.isFinite(tempo.a) && tempo.da > 0 && Math.abs(tempo.a - tempo.da) > 0.05) {
    const differenza = Math.abs(tempo.a - tempo.da) / tempo.da;
    if (differenza <= 0.08) {
      for (let k = 1; k <= L; k++) aggiungi({ ciclo: S0 + L + k - 1, tipo: 'tempo', bpm: Math.round((tempo.da + ((tempo.a - tempo.da) * k) / L) * 100) / 100 }); // rampa dalla mossa 2
    } else aggiungi({ ciclo: G, tipo: 'tempo', bpm: tempo.a }); // oltre l'8%: salto sull'uno nuovo
  }
  azioni.sort((a, b) => a.ciclo - b.ciclo);
  return { azioni, fine, G, L, mosse: MOSSE.map((nome, i) => ({ nome, da: S0 + i * L, a: S0 + (i + 1) * L })) };
}

// In quale mossa siamo (0–3), o -1 prima e 4 dopo.
export const mossaA = (piano, ciclo) => (ciclo < piano.mosse[0].da ? -1 : ciclo >= piano.fine ? 4 : piano.mosse.findIndex((m) => ciclo >= m.da && ciclo < m.a));

// Cosa ha ogni canale da fare: 'arriva' | 'resta' | 'esce' | 'vuoto' (per la riga che si vede durante il CAMBIO).
export function statoCanali(piano, canali) {
  return canali.map((c) => {
    const mie = piano.azioni.filter((a) => a.ch === c.ch);
    if (!mie.length) return c.vecchio ? 'resta' : 'vuoto';
    const entra = mie.some((a) => a.tipo === 'entra' && a.di !== 'beat') || mie.some((a) => a.di === 'beat');
    const esce = mie.some((a) => a.tipo === 'togli');
    return entra ? 'arriva' : esce ? 'esce' : 'resta';
  });
}
