// La finestra di uscita: quello che vede il pubblico. Legge tempo e livelli direttamente dal
// motore live, e dall'interfaccia solo le bozze (quello che sto scrivendo, che fa parte dello
// spettacolo). Gli errori non arrivano mai qui. Se si chiude o crasha, le casse non lo sentono.
import { aspetto, cicloDi, epocaDi, sostituente, sostituito as sostituitoDa } from './aspetto.js';
import { Scrittore, piano as pianoScrittura, vedi as vediScrittura, vediATempo } from './scrittura.js';
import { arrotondaBpm, bpmDi, cpsAl, fraseDi } from './tempo.js';
import { attivi, riempi } from './evidenzia.js';
import { righeDissolvenza, righeScorrevoli, righeVisibili, senzaInutili } from './coda.js';
import { StatoMisura, testoMisura } from './striscia.js';
import { creaStriscia, disegnaNote, muoviTestina } from './striscia-vista.js';
import { MemoriaOnda, disegnaLed } from './onda-led.js';
import { ManoUscita } from './mani-uscita.js';
import { creaAggancio } from '../cimice/aggancio.js';
import { chiusuraDaRighe } from '../cimice/sensore.js';
import { convertiIntervalli, filtraCodice, riempi as riempiTesto, risolvi as risolviTesti, testoEtichetta } from './testi-pubblico.js';
import { avviaInsegna } from './insegna.js';
import { AZIONI, corrisponde, effettive } from './scorciatoie.js';
import { Scorrimento, scegliDisposizione, trovaScala } from './scorri.js';
import { Sfondo, modoDopo, modoValido } from './sfondo.js';
import wordmark from '../../design/risorse/logo/cutx_bianco.svg';
import seduto from '../../design/risorse/gatti/gatto_seduto_marcio.svg';
import lecca from '../../design/risorse/gatti/gatto_lecca_marcio.svg';
import dorme from '../../design/risorse/gatti/gatto_dorme_marcio.svg';
import inPiedi from '../../design/risorse/gatti/gatto_in_piedi_marcio.svg';
import { sicuro } from './guasto.js';

const $ = (id) => document.getElementById(id);
// Nelle impostazioni la stessa pagina gira dentro un riquadro (anteprima): dati e preferenze le arrivano dalla porta, dalla finestra madre
// l'unica cosa che prende è l'accesso al disco per l'immagine del logo. Niente tasti, niente onda, niente chiusure.
const ANTEPRIMA = new URLSearchParams(location.search).has('anteprima');
const cutx = ANTEPRIMA ? window.parent.cutx : window.cutx;

let mappa = null;
let livelli = [];
let bozze = { livelli: {}, jam: null };
let preferenze = { lunghezzaFrase: 16, scritturaAMacchina: true };
// La CIMICE (src/cimice): solo disegno, solo qui sul proiettore. Legge livelli, clock, note e fader (dalle righe globali); non scrive mai niente.
// Nel riquadro d'anteprima delle impostazioni non c'è.
let portaControllo = null; // verso l'interfaccia di lavoro: la cimice dice «ho toccato questo livello»; i dispetti li decide e li esegue lei
const cimice = ANTEPRIMA ? null : creaAggancio({
  preferenze: () => preferenze.cimice,
  livelli: () => livelli,
  fader: () => chiusuraDaRighe(righeGlobali),
  livelloDi: (radice) => [...blocchi].find(([, b]) => b.codice === radice)?.[0] ?? null,
  suTocco: (nome, entra) => portaControllo?.postMessage({ tipo: 'cimice-tocca', livello: nome, entra }),
});
let righeGlobali = []; // le righe globali del fader e dei colpi «su tutto»: all(x => x.lpf(1920))
const strisceU = new Map(); // id del livello → { ciclo: eventi }: le note vere, dal motore live
const misureU = new Map(); // id → { pk, quando }; lo stato del misuratore sta in statiU
const statiU = new Map();
let branoEntra = null; // { nome, quando }: il brano che entra passando al prossimo, se l'ho acceso nei testi per il pubblico
let scritta = null; // { testo, quando }: quello che tocco sul controller, se l'ho acceso nei testi per il pubblico
let testi = risolviTesti({}); // i testi per il pubblico (testi-pubblico.js): cosa si vede e con quali parole
const inizioUscita = new Map();
const blocchi = new Map(); // chiave → { el, tag, codice }

// --- canali: dal live il tempo e i livelli, dall'interfaccia le bozze ---

const sfondo = new Sfondo($('sfondo'));
let portaLive = null;
// il live manda l'onda solo se lo sfondo è l'oscilloscopio
const chiediOnda = () => !ANTEPRIMA && portaLive?.postMessage({ tipo: 'onda', on: sfondo.modo === 'oscilloscopio' });
// il misuratore sul proiettore è spento di default: il live manda le misure solo se lo accendo
let misureChieste = null;
let ondeChieste = null;
const chiediMisure = () => {
  const on = !!testi.misuratore.acceso && testi.striscia.acceso;
  if (!ANTEPRIMA && on !== misureChieste) portaLive?.postMessage({ tipo: 'misure-uscita', on });
  misureChieste = on;
  // l'onda LED sotto la batteria: il live manda i picchi solo se l'interruttore è acceso
  const onde = !!testi.onda?.acceso;
  if (!ANTEPRIMA && onde !== ondeChieste) portaLive?.postMessage({ tipo: 'onde-uscita', on: onde });
  ondeChieste = onde;
};
// la mano (sperimentale): arriva solo lo scheletro dall'interfaccia; se l'interruttore dei testi è spento non si vede mai
const manoUscita = new ManoUscita({ radice: $('mano'), canvas: $('mano-canvas'), u: () => innerWidth / 1440 });
const ondeU = new Map(); // id del livello batteria → MemoriaOnda
let ondaInNote = new Set(); // i livelli batteria che dalla postazione ho rimesso a note (clic sulla striscia della card)
let caricoOnde = 0;

window.addEventListener('message', (e) => {
  const con = e.data?.porta;
  if (!con || !e.ports[0]) return;
  if (con === 'live') {
    portaLive = e.ports[0];
    chiediOnda();
    misureChieste = null; // un live nuovo (riavviato): gli si richiede tutto
    ondeChieste = null;
    chiediMisure();
  }
  e.ports[0].onmessage = ({ data }) => {
    if (data.tipo === 'onda') sfondo.suOnda(data.dati);
    else if (data.tipo === 'mappa') mappa = data;
    else if (data.tipo === 'livelli') {
      livelli = data.livelli;
      // memoria: quello che ricordavo dei livelli usciti si butta (in una serata lunga ne passano centinaia)
      const vivi = new Set(livelli.map((l) => l.id));
      for (const ricordi of [strisceU, misureU, statiU, inizioUscita, ondeU]) for (const id of ricordi.keys()) if (!vivi.has(id)) ricordi.delete(id);
    }
    else if (data.tipo === 'bozze') bozze = data;
    else if (data.tipo === 'globali') righeGlobali = data.righe;
    else if (data.tipo === 'mano') manoUscita.aggiorna(testi.mano?.acceso === false ? null : data)
    else if (data.tipo === 'scritta') scritta = { testo: data.testo, quando: performance.now() };
    else if (data.tipo === 'brano') branoEntra = { nome: data.nome, quando: performance.now() };
    else if (data.tipo === 'strisce') {
      // si tengono solo il ciclo di adesso e quello prima (prima restava una chiave per ogni ciclo suonato)
      for (const [id, ev] of Object.entries(data.livelli)) strisceU.set(Number(id), { [data.ciclo - 1]: strisceU.get(Number(id))?.[data.ciclo - 1], [data.ciclo]: ev });
    } else if (data.tipo === 'onda-note') {
      ondaInNote = new Set(data.nomi ?? []);
    } else if (data.tipo === 'onde') {
      caricoOnde = data.carico ?? 0;
      for (const [id, picchi] of Object.entries(data.livelli)) {
        if (!ondeU.has(Number(id))) ondeU.set(Number(id), new MemoriaOnda());
        ondeU.get(Number(id)).aggiungi(data.ciclo, data.passo, picchi);
      }
    } else if (data.tipo === 'misure') {
      for (const [id, pk] of Object.entries(data.livelli)) misureU.set(Number(id), { pk, quando: performance.now() });
    }
    else if (data.tipo === 'preferenze' && ANTEPRIMA) applica(data.p);
    else if (data.tipo === 'dispetto') cimice?.dispetto(data);
    else if (data.tipo === 'hack') hackUscita(data);
  };
  if (con === 'controllo') { bozze = { livelli: {}, jam: null }; portaControllo = e.ports[0]; }
});

// --- il gatto grande, a scatti ---

const POSE = {
  seduto: [seduto, 190],
  lecca: [lecca, 150],
  dorme: [dorme, 160],
  inPiedi: [inPiedi, 196],
};
const SEQUENZA = [
  ['seduto', 6000],
  ['lecca', 3500],
  ['seduto', 5000],
  ['inPiedi', 2000],
  ['seduto', 6000],
  ['dorme', 5000],
];
function avviaGatto() {
  for (const [src] of Object.values(POSE)) new Image().src = src;
  let i = 0;
  const passo = () => {
    const [nome, ms] = SEQUENZA[i];
    $('gatto').src = POSE[nome][0];
    $('gatto').style.height = `calc(${POSE[nome][1]} * var(--u))`;
    i = (i + 1) % SEQUENZA.length;
    setTimeout(passo, ms);
  };
  passo();
}

// --- disegno ---

function blocco(chiave) {
  if (!blocchi.has(chiave)) {
    const el = document.createElement('section');
    el.className = 'livello';
    const tag = document.createElement('span');
    tag.className = 'tag';
    const codice = document.createElement('pre');
    codice.className = 'codice';
    // la coda (coda.js) sta sotto il codice e si aggiorna sul posto: i numeri cambiano mentre si gira, senza macchina da scrivere
    const coda = document.createElement('pre');
    coda.className = 'coda';
    coda.hidden = true;
    const striscia = creaStriscia();
    striscia.radice.hidden = true;
    el.append(tag, codice, coda, striscia.radice);
    blocchi.set(chiave, { el, tag, codice, coda, striscia });
  }
  return blocchi.get(chiave);
}

// Il testo che si sta scrivendo: la parte già scritta, il cursore e il resto *invisibile ma al suo posto*, così l'altezza del
// livello è subito quella finale e il carattere non cambia mentre si scrive.
function scrivi(b, scritto, cursore, nascosto = '', dopo = '', lampeggia = false, selezione = null) {
  const chiave = `${scritto}|${nascosto}|${dopo}${cursore ? (lampeggia ? '▌▌' : '▌') : ''}${selezione ? `|s${selezione}` : ''}`;
  if (b.codice.dataset.testo === chiave) return;
  b.codice.dataset.testo = chiave;
  b.codice.dataset.evidenza = '';
  if (selezione) {
    // un blocco selezionato: evidenziato un attimo, prima di sparire in un colpo
    b.codice.textContent = scritto.slice(0, selezione[0]);
    const sel = document.createElement('span');
    sel.className = 'sel';
    sel.textContent = scritto.slice(selezione[0], selezione[1]);
    b.codice.append(sel, scritto.slice(selezione[1]));
  } else b.codice.textContent = scritto;
  if (cursore) {
    const c = document.createElement('span');
    c.className = lampeggia ? 'cursore lampeggia' : 'cursore';
    c.textContent = '_';
    b.codice.append(c);
  }
  if (nascosto) {
    const resto = document.createElement('span');
    resto.className = 'nascosto';
    resto.textContent = nascosto;
    b.codice.append(resto);
  }
  if (dopo) b.codice.append(dopo); // quello che c'era già dopo il punto che si sta cambiando: si vede
}

// Il codice come lo vede il pubblico: senza commenti e/o preambolo se così ho scelto. Si ricalcola solo quando cambia il codice o la scelta.
const cacheViste = new Map();
function vistaCodice(codice, inizio = 0) {
  const chiave = `${testi.commenti.acceso}|${testi.preambolo.acceso}|${inizio}|${codice}`;
  if (!cacheViste.has(chiave)) {
    cacheViste.set(chiave, filtraCodice(codice, { commenti: testi.commenti.acceso, preambolo: testi.preambolo.acceso, inizio }));
    if (cacheViste.size > 200) cacheViste.delete(cacheViste.keys().next().value);
  }
  return cacheViste.get(chiave);
}

// La striscia sotto il codice: le note vere del ciclo (sempre, se accesa nei testi per il pubblico) e, solo se acceso, il misuratore.
function mostraStriscia(b, l, a, ciclo, firma, chiave, epoca) {
  const s = b.striscia;
  const onda = !!l.batteria && !!testi.onda?.acceso && !ondaInNote.has(l.nome); // sotto la batteria l'onda LED al posto delle note (se non l'ho rimessa a note)
  const visibile = (testi.striscia.acceso || onda) && !a.arriva;
  s.radice.hidden = !visibile;
  s.radice.classList.toggle('onda', onda);
  firma.push(`${chiave}|s${visibile ? 1 : 0}${onda ? 'o' : ''}`);
  if (!visibile) return;
  const e = strisceU.get(l.id);
  const intero = Math.floor(ciclo);
  if (onda) {
    // il proiettore rallenta solo dopo la postazione: 30 fotogrammi, 15 se il motore è molto carico
    const ora = performance.now();
    if (ora - (b.ultimaOnda ?? 0) >= (caricoOnde >= 2 ? 66 : 33) - 4) {
      b.ultimaOnda = ora;
      disegnaLed(s.note, ondeU.get(l.id), ciclo, Math.max(6, s.note.clientHeight / 13));
    }
    s.disegno = null;
    s.firma = '';
    s.testina.style.transform = `translateX(${((ciclo - intero) * 100).toFixed(2)}%)`;
  } else {
    disegnaNote(s, e?.[intero] ?? e?.[intero - 1] ?? []);
    muoviTestina(s, ciclo - intero);
  }
  s.misura.hidden = !testi.misuratore.acceso;
  if (!testi.misuratore.acceso) return;
  const m = misureU.get(l.id);
  if (!m) return;
  if (!statiU.has(l.id)) statiU.set(l.id, new StatoMisura());
  const haNote = !!e && Object.values(e).some((x) => x?.length);
  const r = statiU.get(l.id).aggiorna({ pk: m.pk, ora: performance.now(), cicloMs: mappa?.cps ? 1000 / mappa.cps : 2000, haNote, muto: l.muto });
  s.barra.style.width = `${(r.livello * 100).toFixed(0)}%`;
  s.misura.dataset.stato = r.stato;
  s.testo.textContent = testoMisura(r);
}

// La coda sotto il codice: se cambia solo un numero si cambia il testo e basta; se cambia il numero di righe si rimisura tutto.
// Una coda che si pulisce (righe tolte) si cancella da umano come il resto del codice; un numero che cambia no.
function mostraCoda(b, righe, chiave, firma, epoca, anima = false) {
  const testo = righe.join('\n');
  if (anima && b.codaPrec && righe.length < b.codaPrecRighe && preferenze.scritturaAMacchina !== false) b.codaAnim = { da: b.codaPrec, a: testo, t0: epoca };
  if (!anima) b.codaAnim = null;
  b.codaPrec = testo;
  b.codaPrecRighe = righe.length;
  let mostrato = testo;
  if (b.codaAnim) {
    const p = pianoScrittura(b.codaAnim.da, b.codaAnim.a, preferenze.scrittura);
    const v = vediScrittura(p, (epoca - b.codaAnim.t0) / p.msPerUnita);
    if (v.fatto) b.codaAnim = null;
    else mostrato = v.prima + v.dopo;
  }
  b.coda.hidden = !mostrato;
  if (b.coda.textContent !== mostrato) b.coda.textContent = mostrato;
  firma.push(`${chiave}|c${mostrato.split('\n').length}${mostrato ? '' : 'v'}`);
}

// L'etichetta di un livello: se non c'è testo (nascosta, o «paracadute») non si vede.
function mostraTag(b, testo) {
  b.tag.hidden = !testo;
  if (testo && b.tag.textContent !== testo) b.tag.textContent = testo;
}

function disegna() {
  if (testi.mano?.acceso === false && manoUscita.radice.classList.contains('dentro')) manoUscita.aggiorna(null); // interruttore spento mentre la mano si vede
  if (!mappa) return;
  const epoca = performance.timeOrigin + performance.now();
  const ciclo = cicloDi(mappa, epoca);
  const intero = Math.floor(ciclo);
  const quarto = Math.floor((ciclo - intero) * 4);
  const lunghezza = preferenze.lunghezzaFrase ?? 16;
  sfondo.disegna(ciclo, livelli);
  cimice?.tic(ciclo);
  if (nero) {
    // il nero resta finché il live è vuoto; se rientra un livello, il set è ripartito
    if (!livelli.length) neroVistoVuoto = true;
    else if (neroVistoVuoto) { nero = false; document.body.classList.remove('hack-nero'); }
  }
  // la scritta grande del controller: solo se è accesa, e per un attimo
  const visibile = testi.controller.acceso && scritta && performance.now() - scritta.quando < 1800;
  const brano = testi.brano.acceso && branoEntra && performance.now() - branoEntra.quando < 4000;
  $('scritta').hidden = !visibile && !brano;
  if (brano) $('scritta').textContent = riempiTesto(testi.brano.testo, { brano: branoEntra.nome });
  else if (visibile) $('scritta').textContent = riempiTesto(testi.controller.testo, { testo: scritta.testo });
  $('bpm').hidden = !testi.bpm.acceso;
  $('bpm').textContent = riempiTesto(testi.bpm.testo, { bpm: arrotondaBpm(bpmDi(cpsAl(mappa, epoca))) });
  $('frase').hidden = !testi.frase.acceso;
  $('frase').textContent = riempiTesto(testi.frase.testo, { n: fraseDi(mappa, epoca, lunghezza) });
  [...$('battute').children].forEach((d, i) => {
    d.classList.toggle('passata', i < quarto);
    d.classList.toggle('ora', i === quarto);
  });

  seguito = null;
  const visti = new Set();
  const ordine = [];
  const firma = [];
  let suona = false;
  // i livelli come li vede il pubblico (senza commenti/preambolo, se così ho scelto); le note evidenziate si riportano con `inv`
  const viste = livelli.map((l) => {
    const v = vistaCodice(l.codice, l.inizio);
    return { ...l, codice: v.testo, inv: v.inv, originale: l.codice };
  });
  for (const l of viste) {
    if (sostituente(l, viste)) continue; // sostituito: si vede il nuovo
    if (l.a !== null && !inizioUscita.has(l.id)) inizioUscita.set(l.id, epoca);
    const a = aspetto(l, viste, mappa, epoca, { scrittura: preferenze.scritturaAMacchina !== false, inizioUscita: inizioUscita.get(l.id) });
    const chiave = `l${l.id}`;
    const b = blocco(chiave);
    visti.add(chiave);
    ordine.push(b.el);
    const bozza = bozze.livelli?.[l.id] === undefined ? undefined : vistaCodice(bozze.livelli[l.id], l.inizio).testo;
    b.el.classList.toggle('arriva', a.arriva);
    b.el.classList.toggle('muto', l.muto);
    b.el.classList.toggle('bozza', bozza !== undefined && bozza !== a.testo);
    if (bozza !== undefined && bozza !== a.testo) {
      // sto riscrivendo questo livello: il pubblico lo vede mentre lo scrivo
      mostraTag(b, testoEtichetta({ nome: l.nome, stato: 'scrittura' }, testi));
      scrivi(b, bozza, true);
      firma.push(`${chiave}|${bozza}`);
      segnaNovita(chiave, bozza, epoca);
      mostraCoda(b, [], chiave, firma, epoca);
      suona ||= !a.arriva;
      continue;
    }
    firma.push(`${chiave}|${a.testo}`);
    segnaNovita(chiave, a.testo, epoca);
    mostraTag(b, testoEtichetta({ nome: l.nome, stato: a.arriva ? 'arriva' : 'normale', muto: l.muto, mancano: a.mancano }, testi));
    if (a.arriva && a.cursore) {
      // scrittura umana: da zero, o solo la differenza se sostituisce un livello (scrittura.js)
      const vecchio = sostituitoDa(l, viste);
      // il codice PREPARATO compare «a tempo» (pezzetti sui sedicesimi, senza cursore); il cursore resta per ciò che scrivo io davanti al pubblico
      const base = vecchio ? vecchio.codice.replace(/\s+$/, '') : '';
      const passo = mappa?.cps ? 1000 / (mappa.cps * 16) : 125;
      const v = vediATempo(base, a.testo, l.richiesto, epocaDi(mappa, l.da), epoca, passo);
      scrivi(b, v.prima, false, v.nascosto, v.dopo, false);
      if (!v.fatto) {
        // la vista segue il blocco che sta comparendo (intero: il testo che manca c'è già, invisibile, al suo posto)
        const r = b.codice.getBoundingClientRect();
        const s0 = $('scorri').getBoundingClientRect();
        seguito = { top: r.top - s0.top, bottom: r.bottom - s0.top };
        // quando una modifica cambia il numero di righe le misure vanno rifatte
        firma.push(`${chiave}|h${Math.round(b.codice.offsetHeight)}`);
      }
    } else if (a.cursore && a.esce && !a.arriva) {
      // esce: si cancella da umano (a ritroso, a volte una parola, a volte un blocco selezionato) e finisce quando il suono esce davvero
      const v = scrittore.cancella(a.testo, inizioUscita.get(l.id) ?? epoca, epocaDi(mappa, l.a), epoca, preferenze.scrittura);
      scrivi(b, a.testo.slice(0, v.resta), true, a.testo.slice(v.resta), '', v.lampeggia, v.selezione);
    } else if (a.cursore) scrivi(b, a.mostrato, true, a.testo.slice(a.mostrato.length));
    else riempi(b.codice, a.testo, a.arriva || l.muto ? [] : convertiIntervalli(attivi(l.originale, ciclo, l.zero), l.inv), 'nota');
    mostraCoda(b, a.arriva || !testi.coda.acceso ? [] : [...senzaInutili(righeScorrevoli(righeVisibili(l.coda, l.volume), l.scivola, ciclo)), ...righeDissolvenza(l.sfuma, ciclo)], chiave, firma, epoca, !a.arriva && testi.coda.acceso);
    mostraStriscia(b, l, a, ciclo, firma, chiave, epoca);
    suona ||= !a.arriva && !l.muto;
  }
  // il jam che sto scrivendo, prima che entri
  const jamLive = viste.find((l) => l.nome === 'jam' && l.a === null);
  const jamBozza = bozze.jam ? vistaCodice(bozze.jam).testo : null;
  if (jamBozza && jamBozza.replace(/\s+$/, '') !== jamLive?.codice.replace(/\s+$/, '')) {
    const b = blocco('jam');
    visti.add('jam');
    ordine.push(b.el);
    b.el.classList.add('bozza');
    mostraTag(b, testoEtichetta({ nome: 'jam', stato: 'scrittura', punto: false }, testi));
    scrivi(b, jamBozza, true);
    firma.push(`jam|${jamBozza}`);
    segnaNovita('jam', jamBozza, epoca);
  }
  // le righe globali: codice come il resto, in fondo ai livelli
  if (testi.globale.acceso && righeGlobali.length) {
    const b = blocco('globale');
    b.el.classList.add('globale');
    visti.add('globale');
    ordine.push(b.el);
    mostraTag(b, 'globale');
    const t = righeGlobali.join('\n');
    if (b.codice.textContent !== t) b.codice.textContent = t;
    firma.push(`globale|${t}`);
    suona ||= true;
  }
  for (const [chiave, b] of blocchi) {
    if (!visti.has(chiave)) {
      b.el.remove();
      blocchi.delete(chiave);
    }
  }
  const contenitore = $('scorri');
  ordine.forEach((el, i) => contenitore.children[i] !== el && contenitore.insertBefore(el, contenitore.children[i] ?? null));
  document.body.classList.toggle('suona', suona);
  firma.push(`${innerWidth}x${innerHeight}|${[...document.body.classList].includes('senza-gatto')}`);
  adatta(firma.join('\u0001'), epoca);
}

// --- il codice sul proiettore: tutta l'altezza che c'è, mai sotto neon, gatto e frase, mai righe a metà ---
// 1. L'area del codice è quella tra l'intestazione e l'angolo (neon, gatto, frase), misurata davvero: o larga fino all'angolo,
//    o più stretta ma alta fino ai pallini delle battute. Si prende la disposizione in cui il carattere viene più grande.
// 2. Se non ci sta si rimpicciolisce il carattere, fino a un minimo leggibile da lontano.
// 3. Se ancora non basta si scorre piano e da soli, una riga alla volta, fermandosi sul livello appena entrato o modificato.
const MINIMO_ALTEZZA = 0.015; // il carattere più piccolo: 1,9% dell'altezza della finestra (20 px su un proiettore 1080p): si preferisce vedere più codice
const CARATTERE_BASE = 21; // px a 1440 di larghezza, a scala 1 (deve stare uguale in uscita.css)
const scorrimento = new Scorrimento({ passoS: 1.8, pausaS: 4, tieniS: 14 });
const novita = new Map(); // chiave → { testo, quando }: quando è entrato o cambiato
let ultimaNovita = null; // { id, quando }
let firmaPrecedente = '';
const scrittore = new Scrittore();
let seguito = null; // { top, bottom } della riga dove si sta scrivendo adesso (px del contenuto)
let disposizione = { nome: 'ampia', scala: 1, ci: true };
let righe = []; // le righe del codice (e i titoli dei livelli) in px dall'alto del contenuto
let livelliGeom = new Map(); // chiave → { top, bottom }
let scorre = { attivo: false, offset: 0, taglio: 0 };

function segnaNovita(chiave, testo, epoca) {
  const prima = novita.get(chiave);
  if (prima?.testo === testo) return;
  novita.set(chiave, { testo, quando: epoca });
  ultimaNovita = { id: chiave, quando: epoca };
}

function misuraRighe() {
  righe = [];
  livelliGeom = new Map();
  for (const [chiave, b] of blocchi) {
    const top = b.el.offsetTop;
    const lh = parseFloat(getComputedStyle(b.codice).lineHeight) || 1;
    righe.push({ top, bottom: top + b.tag.offsetHeight });
    const n = Math.max(1, Math.round(b.codice.offsetHeight / lh));
    const t0 = top + b.codice.offsetTop;
    for (let k = 0; k < n; k++) righe.push({ top: t0 + k * lh, bottom: t0 + (k + 1) * lh });
    let fine = t0 + n * lh;
    if (!b.coda.hidden) {
      const lc = parseFloat(getComputedStyle(b.coda).lineHeight) || lh;
      const nc = Math.max(1, Math.round(b.coda.offsetHeight / lc));
      const tc = top + b.coda.offsetTop;
      for (let k = 0; k < nc; k++) righe.push({ top: tc + k * lc, bottom: tc + (k + 1) * lc });
      fine = tc + nc * lc;
    }
    if (!b.striscia.radice.hidden) {
      // la striscia sotto il livello è una riga a sé: lo scorrimento deve poter arrivare a mostrarla intera
      const sTop = top + b.striscia.radice.offsetTop;
      const sBottom = sTop + b.striscia.radice.offsetHeight;
      righe.push({ top: sTop, bottom: sBottom });
      fine = Math.max(fine, sBottom);
    }
    livelliGeom.set(chiave, { top, bottom: fine });
  }
  righe.sort((x, y) => x.top - y.top);
}

function adatta(firma, epoca) {
  const livelli = $('livelli');
  const radice = document.documentElement.style;
  if (firma !== firmaPrecedente) {
    firmaPrecedente = firma;
    const u = innerWidth / 1440;
    const angolo = document.querySelector('.angolo').getBoundingClientRect();
    const battute = $('battute').getBoundingClientRect();
    const margine = 18 * u;
    const minima = Math.max(0.25, (MINIMO_ALTEZZA * innerHeight) / (CARATTERE_BASE * u));
    const sotto = (basso) => innerHeight - basso;
    const opzioni = [
      // larga: sopra l'angolo; stretta: a sinistra dell'angolo, fino ai pallini delle battute
      { nome: 'ampia', destra: 64 * u, basso: sotto(angolo.top - margine) },
      { nome: 'stretta', destra: innerWidth - (angolo.left - 40 * u), basso: sotto(battute.top - margine) },
    ].map((o) => {
      radice.setProperty('--destra', `${o.destra}px`);
      radice.setProperty('--basso', `${o.basso}px`);
      // altezze frazionarie (non arrotondate) e un pixel di sicurezza: una riga a un decimo di pixel dal bordo non ci sta
      const r = trovaScala((s) => (radice.setProperty('--scala', s.toFixed(4)), $('scorri').getBoundingClientRect().height), livelli.getBoundingClientRect().height - 1, minima);
      return { ...o, ...r, altezza: livelli.clientHeight };
    });
    disposizione = scegliDisposizione(opzioni);
    radice.setProperty('--destra', `${disposizione.destra}px`);
    radice.setProperty('--basso', `${disposizione.basso}px`);
    radice.setProperty('--scala', disposizione.scala.toFixed(4));
    document.body.dataset.disposizione = disposizione.nome;
    misuraRighe();
  }
  // non ci sta neanche al carattere minimo: si scorre
  const altezza = livelli.clientHeight;
  scorre.attivo = !disposizione.ci;
  const stile = $('scorri').style;
  if (!scorre.attivo) {
    scorre = { attivo: false, offset: 0, taglio: 0 };
    stile.transform = '';
    livelli.style.clipPath = '';
    return;
  }
  const g = ultimaNovita && livelliGeom.get(ultimaNovita.id);
  const r = scorrimento.aggiorna(epoca / 1000, { righe, altezza, focus: g ? { id: ultimaNovita.id, quando: ultimaNovita.quando, top: g.top, bottom: g.bottom } : null, segui: seguito });
  scorre = { attivo: true, offset: r.offset, taglio: r.taglio };
  stile.transform = `translateY(${-r.offset}px)`;
  livelli.style.clipPath = r.taglio > 0 ? `inset(0 0 ${r.taglio}px 0)` : '';
}

// Per le prove: com'è il codice adesso (mai righe a metà, mai sotto l'angolo, carattere leggibile).
function verificaCodice() {
  const c = $('livelli').getBoundingClientRect();
  const finestra = { top: c.top, bottom: c.top + $('livelli').clientHeight - scorre.taglio };
  let tagliate = 0;
  let visibili = 0;
  for (const r of righe) {
    const top = c.top + r.top - scorre.offset;
    const bottom = c.top + r.bottom - scorre.offset;
    if (bottom <= finestra.top + 0.5 || top >= finestra.bottom - 0.5) continue; // fuori dalla finestra
    visibili++;
    if (top < finestra.top - 0.5 || bottom > finestra.bottom + 0.5) tagliate++;
  }
  const a = document.querySelector('.angolo').getBoundingClientRect();
  const area = { left: c.left, right: c.right, top: c.top, bottom: finestra.bottom };
  const sovrappone = area.left < a.right && area.right > a.left && area.top < a.bottom && area.bottom > a.top;
  const codice = document.querySelector('.codice');
  const g = ultimaNovita && livelliGeom.get(ultimaNovita.id);
  const altezza = $('livelli').clientHeight - scorre.taglio;
  // un livello più alto della finestra si scende piano: basta che se ne veda una parte
  const focusVisibile = !g || (g.bottom - g.top > altezza ? g.top < scorre.offset + altezza && g.bottom > scorre.offset : g.top >= scorre.offset - 0.5 && g.bottom <= scorre.offset + altezza + 0.5);
  return {
    focus: g ? { id: ultimaNovita.id, top: g.top, bottom: g.bottom } : null,
    focusVisibile,
    tagliate,
    visibili,
    sovrappone,
    disposizione: disposizione.nome,
    ci: disposizione.ci,
    scorre: scorre.attivo,
    offset: scorre.offset,
    scala: disposizione.scala,
    carattere: codice ? parseFloat(getComputedStyle(codice).fontSize) : null,
    minimo: MINIMO_ALTEZZA * innerHeight,
    area: { altezza: $('livelli').clientHeight, larghezza: c.width },
    livelli: [...blocchi.keys()],
  };
}
globalThis.cutxVerificaUscita = verificaCodice;
// quando il carattere è pronto le altezze cambiano: si rimisura tutto
document.fonts?.ready.then(() => (firmaPrecedente = ''));

function giro() {
  requestAnimationFrame(giro);
  sicuro('proiettore · disegno', disegna);
}

// La scorciatoia dello schermo intero (⌃⌘F, o quella scelta nelle impostazioni) vale anche da qui.
window.addEventListener('keydown', (e) => {
  if (ANTEPRIMA) return;
  if (corrisponde(e, AZIONI.find((a) => a.id === 'uscitaIntera'), effettive(preferenze.scorciatoie).uscitaIntera)) {
    e.preventDefault();
    cutx.uscitaSchermoIntero();
  }
  if (corrisponde(e, AZIONI.find((a) => a.id === 'sfondo'), effettive(preferenze.scorciatoie).sfondo)) {
    e.preventDefault();
    cutx.salvaPreferenze({ sfondoProiettore: modoDopo(modoValido(preferenze.sfondoProiettore)) });
  }
});

$('wordmark').src = wordmark;
avviaGatto();
// Il logo, il neon e il titolo seguono i testi per il pubblico; il resto lo leggono i fotogrammi da `testi`.
let logoCaricato = null; // percorso dell'immagine che sto mostrando
async function aggiornaLogo() {
  const voluta = testi.logo.immagine || null;
  if (voluta === logoCaricato) return;
  logoCaricato = voluta;
  const dati = voluta ? await cutx.leggiImmagine(voluta).catch(() => null) : null;
  if (logoCaricato === voluta) $('wordmark').src = dati || wordmark; // un file che non si legge: resta il logo di CUTX
}
let neonCtl = null;
let neonTesto = null;
function aggiornaNeon() {
  if (neonTesto === testi.neon.testo) return;
  neonTesto = testi.neon.testo;
  neonCtl?.ferma();
  $('insegna').textContent = neonTesto;
  neonCtl = avviaInsegna($('insegna'));
  globalThis.cutxInsegna = neonCtl;
}

function applica(p) {
  preferenze = p;
  testi = risolviTesti(p);
  chiediMisure();
  $('wordmark').hidden = !testi.logo.acceso;
  aggiornaLogo();
  aggiornaNeon();
  const prima = sfondo.modo;
  sfondo.imposta(p.sfondoProiettore);
  if (sfondo.modo !== prima) chiediOnda();
  document.body.classList.toggle('senza-gatto', p.gatto === false);
  document.body.classList.toggle('senza-insegna', p.insegna === false);
  cimice?.ricarica();
}
if (!ANTEPRIMA) cutx.suPreferenze(applica);
applica(ANTEPRIMA ? {} : await cutx.preferenze());
setInterval(() => sicuro('proiettore · disegno', disegna), 100);
giro();
globalThis.cutxSfondo = sfondo;
// Per le prove: cosa si vede di ogni livello (senza il testo ancora invisibile) e quando entrano quelli in arrivo.
globalThis.cutxScrittura = () => {
  const epoca = performance.timeOrigin + performance.now();
  return {
    epoca,
    blocchi: [...blocchi].map(([k, b]) => ({
      k,
      tag: b.tag.textContent,
      cursore: !!b.codice.querySelector('.cursore'),
      selezione: !!b.codice.querySelector('.sel'),
      visibile: [...b.codice.childNodes].filter((n) => !n.classList?.contains('nascosto') && !n.classList?.contains('cursore')).map((n) => n.textContent).join(''),
    })),
    arrivi: mappa ? livelli.filter((l) => l.da !== null && cicloDi(mappa, epoca) < l.da).map((l) => ({ id: l.id, nome: l.nome, fine: epocaDi(mappa, l.da) })) : [],
  };
};
// Il finale HACK: più cimici, il codice mangiato, e alla fine schermo nero con la sola insegna (finché non rientra un livello o lo fermo).
let nero = false;
let neroVistoVuoto = false;
function hackUscita(m) {
  cimice?.hack(m);
  if (m.fase === 'nero') {
    nero = true;
    neroVistoVuoto = false;
  } else if (nero && m.fase !== 'nero') nero = false;
  document.body.classList.toggle('hack-nero', nero);
}
globalThis.cutxCimice = () => cimice;
globalThis.cutxCimiceTocca = (nome) => portaControllo?.postMessage({ tipo: 'cimice-tocca', livello: nome }); // per le prove
globalThis.cutxUscita = () => ({ livelli: [...blocchi.keys()], testo: $('livelli').innerText, frase: $('frase').textContent, scala: disposizione.scala });
