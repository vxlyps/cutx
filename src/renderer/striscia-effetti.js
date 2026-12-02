// La fila di manopole sotto il mixer: gli effetti del canale «in mano», come li scrivono le manopole dell'X-Touch.
// Modulo puro (lo provano i test): dalle righe di coda di un canale (`.lpf(742)`, `.delay(.4)`…) esce, per ognuna delle 8 manopole,
// il nome, la posizione 0…1 (per girare il disegno), il testo del valore e se è fuori dal neutro (si accende in verde).
import { ALTEZZA_MAX, ALTEZZA_MIN, PARAMETRI, SCATTI_VELOCITA, etichettaAltezza, etichettaVelocita, normalizzato } from './controller-mappa.js';

export const NOMI = ['SWEEP', 'RISON.', 'ECO', 'RIVERBERO', 'VELOCITÀ', 'SPORCO', 'ALTEZZA', 'VOLUME'];

// Il numero dentro una riga `.chiave(numero)`; l'ultima vince, come in Strudel.
function numero(righe, chiave) {
  let v = null;
  for (const r of righes(righe)) {
    const m = new RegExp(`^\\s*\\.${chiave}\\(\\s*(-?[\\d.]+)\\s*\\)`).exec(r);
    if (m) v = Number(m[1]);
  }
  return Number.isFinite(v) ? v : null;
}
const righes = (r) => (Array.isArray(r) ? r.map(String) : []);

const fmt = (n, d) => String(Math.round(n * 10 ** d) / 10 ** d);

// volume: 0…1 del fader del canale. Ritorna 8 voci { nome, pos, testo, attiva }.
export function manopole(righe, volume = 1) {
  const lpf = numero(righe, 'lpf');
  const hpf = numero(righe, 'hpf');
  const lpq = numero(righe, 'lpq');
  const delay = numero(righe, 'delay');
  const room = numero(righe, 'room');
  const fast = numero(righe, 'fast');
  const distort = numero(righe, 'distort');
  const transpose = numero(righe, 'transpose');

  let sweepVoce = { pos: 0.5, testo: 'centro', attiva: false };
  if (lpf !== null && lpf < PARAMETRI.filtro.max - 1) sweepVoce = { pos: 0.5 * normalizzato(PARAMETRI.filtro, lpf), testo: `${Math.round(lpf)} Hz`, attiva: true };
  else if (hpf !== null && hpf > 21) sweepVoce = { pos: 0.5 + 0.5 * Math.max(0, Math.min(1, Math.log(hpf / 20) / Math.log(6000 / 20))), testo: `${Math.round(hpf)} Hz`, attiva: true };

  const lineare = (nome, v, p) => (v === null || v <= 0 ? { pos: 0, testo: '—', attiva: false } : { pos: normalizzato(p, v), testo: fmt(v, p.decimali), attiva: true });
  const scatto = fast === null || Math.abs(fast - 1) < 1e-6 ? null : fast;
  const indice = scatto === null ? 2 : SCATTI_VELOCITA.reduce((m, s, i) => (Math.abs(s - scatto) < Math.abs(SCATTI_VELOCITA[m] - scatto) ? i : m), 0);
  const alt = transpose === null ? 0 : Math.max(ALTEZZA_MIN, Math.min(ALTEZZA_MAX, Math.round(transpose)));
  const vol = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;

  const voci = [
    sweepVoce,
    lineare('risonanza', lpq, PARAMETRI.risonanza),
    lineare('eco', delay, PARAMETRI.eco),
    lineare('riverbero', room, PARAMETRI.riverbero),
    { pos: indice / (SCATTI_VELOCITA.length - 1), testo: scatto === null ? '×1' : etichettaVelocita(SCATTI_VELOCITA[indice]), attiva: scatto !== null },
    lineare('sporco', distort, PARAMETRI.sporco),
    { pos: (alt - ALTEZZA_MIN) / (ALTEZZA_MAX - ALTEZZA_MIN), testo: alt === 0 ? '0 st' : etichettaAltezza(alt), attiva: alt !== 0 },
    { pos: vol, testo: `${Math.round(vol * 100)}`, attiva: true },
  ];
  return voci.map((v, i) => ({ nome: NOMI[i], ...v }));
}

// Il disegno: crea le 8 celle dentro `radice` (una volta) e le aggiorna.
export class StrisciaEffetti {
  constructor(radice) {
    this.radice = radice;
    this.celle = NOMI.map((nome) => {
      const cella = document.createElement('div');
      cella.className = 'eff-cella';
      const manopola = document.createElement('span');
      manopola.className = 'eff-manopola';
      const valore = document.createElement('span');
      valore.className = 'eff-valore';
      const etichetta = document.createElement('span');
      etichetta.className = 'lbl eff-nome';
      etichetta.textContent = nome;
      cella.append(manopola, valore, etichetta);
      radice.append(cella);
      return { cella, manopola, valore };
    });
  }

  // righe: la coda del canale; volume 0…1; nome: «1 DRUM» o null se nessun canale è in mano
  aggiorna(righe, volume, nome) {
    this.radice.classList.toggle('senza-canale', nome === null);
    this.radice.dataset.canale = nome ?? '';
    manopole(righe, volume).forEach((m, i) => {
      const c = this.celle[i];
      c.cella.classList.toggle('acceso', nome !== null && m.attiva);
      c.manopola.style.setProperty('--r', `${Math.round(-135 + m.pos * 270)}deg`);
      c.valore.textContent = nome === null ? '' : m.testo;
    });
  }
}
