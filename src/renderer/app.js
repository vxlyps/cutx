// La postazione: browser a sinistra, CUE al centro (cuffia), LIVE a destra (casse).
// Qui non suona niente: il codice va ai motori live e cuffia, ognuno nel suo processo.
// Se questa finestra si blocca o crasha, le casse non se ne accorgono.
import { SuoniVista } from './suoni-vista.js';
import { Cue } from './cue.js';
import { VistaSynth } from './synth-vista.js';
import { tipoApribile } from './apri-clip.js';
import { codice as codiceSynth, leggiCodice as leggiCodiceSynth, leggiRiga as leggiRigaSynth } from './synth-codice.js';
import it from './testi/it.json';
import { SchermataProj, etichettaProj } from './proj-vista.js';
import { ManiClient } from './mani-client.js';
import { ManiVista } from './mani-vista.js';
import { ControlloMano } from './mani-controllo.js';
import { scegliMano, ZONA_TUTTA } from './mani-gesto.js';
import { MODI as MANI_MODI, modoDopo as maniModoDopo, modoValido as maniModoValido } from './mani-modi.js';
import { risolvi as risolviTestiPubblico } from './testi-pubblico.js';
import { iniziale as synthIniziale, pulisci as synthPulisci } from './synth-modello.js';
import { Serata } from './set-vista.js';
import * as P from './passaggio.js';
import * as T from './transizioni.js';
import * as CAM from './cambio.js';
import { moviola, midiPerRegistro } from './moviola.js';
import { misuraLimiter, misuraMicroEntrata } from './limiter.js';
import { Browser, esempiHelp } from './browser.js';
import { Aiuto } from './aiuto.js';
import { Impostazioni } from './impostazioni.js';
import { leggiVoce, limitaRigaMani, righeVisibili, separa as separaCoda, soloCoda, unisci as unisciCoda } from './coda.js';
import { Importa } from './importa.js';
import { Controller } from './controller.js';
import { PaginaController } from './impostazioni-controller.js';
import { Specchio } from './specchio.js';
import { FADER_PREDEFINITO } from './controller-mappa.js';
import { rendiMobile } from './finestra-mobile.js';
import { StrisciaEffetti } from './striscia-effetti.js';
import { AZIONI, comboDa, corrisponde, effettive, scriveTesto } from './scorciatoie.js';
import { modoDopo, modoValido } from './sfondo.js';
import { Cronologia } from './cronologia.js';
import { ControlloBpm } from './bpm.js';
import { arrotondaBpm, bpmDi, cicloDi, cpsAl, epocaDi, fraseDi, numeroDiFrase, tempoInArrivo } from './tempo.js';
import { Pila } from './pila.js';
import { chiediNome, conferma, dialogoAperto } from './dialogo.js';
import * as B from './brano.js';
import { conPoi } from './drop.js';
import { guadagnoProva, provaDaEffettoCh } from './mixer.js';
import { ereditaRighe, impostaFocus, maniAttiva } from './controller-mani.js';
import { ENTRA_TRA_BASE, StatoCanali, guardiaTrack, senzaCanale, canaliPredefiniti, chDelTipo, chDelLivello as chDelLivelloPuro, chDellaBeat, gainFader, indiceFree, idScena, leggiCanali, ordineCue } from './canali.js';
import { Griglia } from './griglia.js';
import { Nano } from './nano.js';
import { PaginaCanali } from './impostazioni-canali.js';
import { eNomeBeat } from './nomi.js';
import { analizza, valuta } from './analisi.js';
import { attivi, patternDi } from './evidenzia.js';
import { confineGriglia, faseDi, liveVuoto } from './ancora.js';
import { creaDispettiApp } from '../cimice/dispetti-app.js';
import { creaHackApp } from '../cimice/hack-app.js';
import { livelloCimice } from '../cimice/dispetti.js';
import { creaMangia } from '../cimice/mangia.js';
import gattoInPiedi from '../../design/risorse/gatti/gatto_in_piedi_logo_marcio.svg';
import { Motore } from './motori.js';
import { elencoUscite, elencoIngressi } from './uscite.js';
import { Misuratore } from './sfasamento.js';
import { avviaGatto } from './gatto.js';
import { avviaInsegna } from './insegna.js';
import wordmark from '../../design/risorse/logo/cutx_bianco.svg';
import { sicuro } from './guasto.js';
import * as SL from './stato-live.js';

const $ = (id) => document.getElementById(id);

const CODICE_INIZIALE = `// CUTX · ⌘↵ in cuffia, ⇧⌘↵ go live, ⌘. ferma tutto
// I suoni dello stash: s("nome_cartella")
setcpm(120/4)
note("c2 [eb2 g2] c3 <bb1 f2>").s("sawtooth").lpf(800).decay(.2).sustain(0)
`;

const CODICE_TEST = `// CUTX · test sfasamento: un click per quarto a 120 BPM,
// uguale su live e cuffia.
setcpm(120/4)
s("sine*4").freq(1000).attack(0).decay(.02).sustain(0).gain(.8)
`;

const live = new Motore('live');
const cuffia = new Motore('cuffia');
// La MOVIOLA: ogni comando mandato ai motori (il codice intero) e ogni risposta, con l'ora; per un livello che entra anche quanto manca al suo ingresso.
for (const motore of [live, cuffia]) {
  motore.suInvio = (msg) => moviola.scrivi(motore.ruolo, 'invio', msg);
  motore.suRisposta = (r) => {
    if (!moviola.acceso) return;
    const dati = { ...r };
    if (motore === live && Number.isFinite(r.da) && mappa) dati.ingressoMs = Math.round(epocaDi(mappa, r.da) - (performance.timeOrigin + performance.now()));
    moviola.scrivi(motore.ruolo, 'risposta', dati);
  };
}
const misuratore = new Misuratore();

let inTest = false;
let erroreInVista = false;
let pezzoCuffia = null; // { codice, etichetta }: per ridarlo alla cuffia se rinasce
let cuffiaUdibile = true;
let mappa = null;
let livelliLive = []; // i livelli del motore live: { id, nome, provenienza, codice, da, a, … }
let dissEntra = 0; // dissolvenza dell'entrata (cicli), scelta nel CUE: parte dal valore delle impostazioni
let entraTra = ENTRA_TRA_BASE; // GO LIVE entra sulla griglia da 1, 2, 4 o 8 cicli // la mappa del tempo del live, in tempo assoluto
let config = { uscite: {}, offsetCuffiaMs: 0 };
let suoni = {};
let haStash = false;
let preferenze = { lunghezzaFrase: 16 };
let ripreso = false; // ho già preso lo stato dai motori? (dopo un crash dell'interfaccia stanno ancora suonando)

let libreria = [];
let browser = null; // il browser a sinistra (più sotto): serve già al CUE che si costruisce prima
// ⌘Z fuori dagli editor (cronologia.js): un annulla non cambia mai direttamente il live
const cronologia = new Cronologia(20);
// I DISPETTI della cimice (src/cimice/dispetti*.js): glitch brevi e veri, fatti con la coda dei livelli. Li decide e li esegue l'interfaccia di
// lavoro; la cimice sul proiettore dice solo «ho toccato questo livello». Spenti di serie (impostazioni CIMICE).
// da quanto il set è live (per la crescita dei dispetti): parte quando c'è qualcosa live, riparte da zero se il live si svuota
let inizioSetMs = null;
const minutiSet = () => {
  if (!livelliLive.some((l) => l.a === null)) { inizioSetMs = null; return 0; }
  inizioSetMs ??= performance.now();
  return (performance.now() - inizioSetMs) / 60000;
};
const dispetti = creaDispettiApp({
  minutiSet,
  livelli: () => livelliLive,
  prefs: () => preferenze.cimice,
  manda: (m) => live.manda(m),
  pattern: patternDi,
  limiterDb: () => live.stato?.limiter?.riduzioneDb ?? 0,
  inModifica: (nome) => pila.modifiche.has(nome) || pila.jam.editor.haFuoco(),
  cps: () => mappa?.cps ?? 0,
  cronologia,
  avviso: (t) => cue.avviso(t),
  scrivi: (tipo, dati) => moviola.scrivi('app', tipo, dati),
  alProiettore: (m) => portaUscita?.postMessage(m),
});
// Il finale HACK (src/cimice/hack*.js): la cimice si prende il codice e chiude il set. Solo in memoria; il paracadute lo ferma e rimette tutto.
const hack = creaHackApp({
  livelli: () => livelliLive,
  manda: (m) => live.manda(m),
  pattern: patternDi,
  limiterDb: () => live.stato?.limiter?.riduzioneDb ?? 0,
  inModifica: (nome) => pila.modifiche.has(nome) || pila.jam.editor.haFuoco(),
  cps: () => mappa?.cps ?? 0,
  scrivi: (tipo, dati) => moviola.scrivi('app', tipo, dati),
  alProiettore: (m) => portaUscita?.postMessage(m),
  avviso: (t) => cue.avviso(t),
  fermaTutto: () => fermaTutto(),
  zampette: (acceso) => zampette(acceso),
});
// Le zampette: dopo che il suono è sparito, il camminare delle cimici. Un livello di rumore a volume basso (granelli brevi, sparsi, un po' a destra
// e un po' a sinistra), solo nel silenzio del finale. È un livello come gli altri (limiter compreso): si ferma con tutto il resto.
const ZAMPETTE = 'stack(s("white*8").hpf(4500).lpf(9500).attack(.001).decay(.012).sustain(0).gain(.45).degradeBy(.45).pan(rand),s("white*16").hpf(7000).attack(.001).decay(.006).sustain(0).gain(.22).degradeBy(.6).pan(rand),s("crackle*4").hpf(3000).gain(.3).degradeBy(.5))';
function zampette(acceso) {
  if (inTest) return;
  if (acceso) live.manda({ tipo: 'entra', ch: chDelTipo(canaliConfig, ''), nome: 'zampette', codice: ZAMPETTE, provenienza: 'hack', cicli: 1, volume: 0.9 });
  else {
    const l = livelliLive.find((x) => x.nome === 'zampette' && x.a === null);
    if (l) live.manda({ tipo: 'togli', livello: l.id, dissolvenza: { cicli: 1, tipo: 'volume' } });
  }
}
// Il codice «mangiato» si vede anche nel mio editor (CUE e card del live), ma è solo un disegno sopra: il testo non cambia e alla fine è com'era.
const mangiaLavoro = creaMangia({
  radici: '.colonna.cue .cm-content, #colonna-live .cm-content, #colonna-live pre.codice',
  frazioneDi: (radice) => {
    const st = hack.stato;
    if (!st) return 0;
    const carta = [...pila.carte.values()].find((c) => c.codice === radice);
    return carta && st.usciti.has(carta.livello?.nome) ? 1 : st.mangia; // le righe di un livello uscito si svuotano del tutto
  },
});
// ⏪ ⏩: il livello della cimice, da 1 a 5, a mano. Niente cresce da solo.
function cambiaLivelloCimice(delta) {
  const c = preferenze.cimice ?? {};
  const prima = livelloCimice(c);
  const dopo = Math.max(1, Math.min(5, prima + delta));
  if (dopo !== prima) window.cutx.salvaPreferenze({ cimice: { ...c, livello: dopo } });
  cue.avviso(`cimice · livello ${dopo}/5`);
}
function avviaHack() {
  if (hack.avvia({ minuti: preferenze.cimice?.hackMinuti ?? 2, ciclo: cicloAdesso(), ms: performance.now() })) cue.avviso('HACK: la cimice si prende il set · ⌥⌘⇧H o il bottone per fermarla, il paracadute rimette tutto');
}
// il bottone nell'interfaccia: due clic (il primo chiede conferma); se sta girando, un clic lo ferma
let hackConferma = 0;
$('hack').onclick = () => {
  if (hack.attivo) return void hack.ferma(cicloAdesso(), 'bottone');
  const ora = performance.now();
  if (ora - hackConferma < 3000) { hackConferma = 0; avviaHack(); } else hackConferma = ora;
};
// ⌥⌘⇧H due volte di fila (come il paracadute); se sta girando, una volta sola lo ferma
let ultimoHack = 0;
function hackDoppio() {
  if (hack.attivo) return void hack.ferma(cicloAdesso(), 'tasto');
  const ora = performance.now();
  if (ora - ultimoHack < DOPPIO_MS) { ultimoHack = 0; avviaHack(); } else ultimoHack = ora;
}
function mostraHack() {
  const attivo = hack.attivo;
  if (attivo && !mangiaLavoro.attivo) mangiaLavoro.avvia();
  else if (!attivo && mangiaLavoro.attivo) mangiaLavoro.ferma();
  const b = $('hack');
  const testo = attivo ? 'HACK · stop' : performance.now() - hackConferma < 3000 ? 'di nuovo: chiudo il set' : 'HACK';
  if (b.textContent !== testo) b.textContent = testo;
  b.classList.toggle('acid', attivo);
}
const cue = new Cue(CODICE_INIZIALE, {
  togliDalLive: (brano, nome) => {
    const l = livelliLive.find((x) => x.nome === nome && x.a === null && x.provenienza?.startsWith(`${brano} §`));
    if (l) togliLivello(l.id);
  },
  apriNelSynth: (codice, nome, origine) => apriNelSynth(codice, nome, origine),
  provaInCuffia: () => provaInCuffia(),
  fermaCuffia: () => fermaCuffia(),
  goLive: () => goLive(),
  volumeCh: (ch, v) => eseguiCanali(statoCanali.sliderSchermo(ch, v)), // lo slider della card = il volume del CH
  fermaTutto: () => fermaTutto(),
  suoniStash: () => suoni,
  haStash: () => haStash,
  bpm: () => bpmSet(),
  libreriaCambiata: () => aggiornaLibreria(),
  portaIlSet: (bpm) => live.manda({ tipo: 'tempo', bpm }),
  bozza: () => salvaBozza(),
  mostraLibreria: () => scegliScheda('libreria'),
  suBrani: () => browser?.scheda === 'set' && browser.mostra(),
  fantasma: () => preferenze.aperturaFantasma !== false,
  fantasmaScegli: (acceso) => window.cutx.salvaPreferenze({ aperturaFantasma: acceso }),
  suPromosso: (file) => caricaProssimoDopo(file),
});
cue.registra = (voce) => cronologia.registra(voce);

// La bozza del CUE: il testo dell'editor libero si salva mentre scrivo. Se l'interfaccia crasha e il guardiano la ricarica
// (la pagina riparte vuota) il testo torna com'era; a un avvio normale non si tocca.
const CHIAVE_BOZZA = 'cutx.bozza.libero';
let timerBozza = null;
function salvaBozza() {
  clearTimeout(timerBozza);
  timerBozza = setTimeout(() => {
    try {
      localStorage.setItem(CHIAVE_BOZZA, cue.libero.codice);
    } catch {
      // senza memoria della pagina si va avanti lo stesso
    }
  }, 800);
}
try {
  const ricaricata = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  const bozza = localStorage.getItem(CHIAVE_BOZZA);
  if (ricaricata && bozza && bozza !== CODICE_INIZIALE) {
    cue.libero.codice = bozza;
    cue.avviso("l'interfaccia è ripartita: ho ripreso il testo del CUE", { persistente: true });
  }
} catch {
  // idem
}

// --- i gesti ---

// Gli errori si vedono solo qui, nel CUE: mai sull'uscita.
// `prova` = { ch, volumeClip } quando è il preascolto di una clip di un CH: la cuffia lo sente a volume clip × volume del CH (dopo il fader, M escluso).
// Tutto il resto (il SYNTH, un codice qualsiasi) suona a guadagno 1.
let provaCorrente = null;
// Ferma il motore cuffia e rimette il guadagno della prova a 1: quello che suonerà dopo (il SYNTH, un altro pezzo) non deve ereditare il fader di un CH.
function fermaMotoreCuffia() {
  provaCorrente = null;
  cuffia.manda({ tipo: 'guadagno-prova', volume: 1 });
  cuffia.manda({ tipo: 'ferma' });
}
const volumeDelCH = (ch) => gainFader(statoCanali.canali[ch]?.vero ?? 1);
async function manda(motore, codice, etichetta = {}, prova = null) {
  if (motore === cuffia && cuffiaInPausa) pausaCuffia(false); // chi manda qualcosa in cuffia vuole sentirlo
  if (motore === cuffia) {
    provaCorrente = prova;
    cuffia.manda({ tipo: 'guadagno-prova', volume: prova ? guadagnoProva(prova.volumeClip, volumeDelCH(prova.ch)) : 1 });
  }
  if (motore === cuffia) pezzoCuffia = { codice, etichetta, prova, da: performance.now() };
  const errore = await motore.valuta(codice, etichetta);
  mostraErrore(errore, motore.ruolo);
  return errore;
}

function mostraErrore(errore, chi) {
  if (errore) moviola.scrivi('app', 'errore', { chi, errore });
  if (errore) cue.avviso(`${chi}: ${errore}`, { persistente: true });
  else if (erroreInVista) cue.avviso('');
  erroreInVista = !!errore;
}

// Ferma quello che hai in cuffia (non il live).
function fermaCuffia() {
  statoCanali.cuffiaCh = null; // qualsiasi altro stop della cuffia spegne anche la luce S
  provaCorrente = null;
  if (inTest) return;
  pezzoCuffia = null;
  dovaCuffia = null;
  fermaMotoreCuffia();
}

// Il tasto «cuffia» di una card: se si sta già sentendo quella, spegne; altrimenti la manda in cuffia.
function provaInCuffia(pezzo = null) {
  statoCanali.cuffiaCh = null; // mandare altro in cuffia (card, ⌘↵, kit) toglie il CUE di un CH
  if (inTest) return;
  pezzo ??= serata.pezzoScelto(); // la clip del kit scelta col controller
  const p = pezzo && typeof pezzo === 'object' && 'codice' in pezzo ? pezzo : cue.pezzo(); // un pezzo dato (le clip del kit) o quello del CUE
  if (p.errore) return cue.avviso(p.errore);
  return provaPezzo(p);
}
function provaPezzo(p, altri = []) {
  if (p.errore) return cue.avviso(p.errore);
  precarica(p.codice); // quello che provo in cuffia sto per mandarlo: il live carica già i suoi campioni
  for (const a of altri) precarica(a.codice);
  dovaCuffia = p.dove ? { ...p.dove, inizio: p.inizio } : null;
  // più clip insieme (due S tenuti): un solo ascolto, i pattern si sommano nel motore della cuffia
  const etichetta = altri.length
    ? { nome: [p, ...altri].map((x) => x.nome).join(' + '), provenienza: [p, ...altri].map((x) => x.provenienza).join(' + '), ancora: true, altri: altri.map((x) => ({ codice: x.codice, nome: x.nome, provenienza: x.provenienza })) }
    : { nome: p.nome, provenienza: p.provenienza, ancora: true };
  const fatto = manda(cuffia, p.codice, etichetta, { ch: chDelPezzo(p), volumeClip: p.volume }); // la cuffia sente il volume della clip × quello del CH
  fatto.then(() => aggiornaCodaCuffia(chDelPezzo(p)));
  return fatto;
}

// Gli effetti delle manopole (X-Touch) di un canale valgono anche per quello che ascolto in cuffia da quel canale: la coda si rimette sul pattern della prova.
function aggiornaCodaCuffia(ch) {
  if (inTest || !cuffia.viva || !provaCorrente || ch === null || ch === undefined || provaCorrente.ch !== ch) return;
  const codice = pezzoCuffia?.codice ?? '';
  const coda = [...(righeManiCH.get(ch)?.values() ?? [])].map((r) => limitaRigaMani(r, codice));
  cuffia.manda({ tipo: 'coda-cuffia', coda });
}

// Le note che suonano in cuffia, in bianco nel CUE: solo finché quelle righe non sono cambiate.
let dovaCuffia = null; // { editor, base, inizio }: dove sta nel CUE il codice mandato in cuffia
function evidenziaCuffia(ciclo) {
  const codice = cuffia.viva && !inTest ? pezzoCuffia?.codice : null;
  const d = dovaCuffia;
  const intervalli = [];
  if (codice && d) {
    const corpo = codice.slice(d.inizio);
    if (d.editor.codice.slice(d.base, d.base + corpo.length) === corpo) {
      const scarto = d.base - d.inizio;
      for (const [a, b] of attivi(codice, ciclo, cuffia.stato.zero ?? 0)) if (a >= d.inizio) intervalli.push([a + scarto, b + scarto]);
    }
  }
  for (const e of cue.editors()) e.evidenzia(e === d?.editor ? intervalli : []);
}

// Una coda da sola va al livello scelto (card cliccata; col controller, la manopola tenuta premuta). Niente livello scelto: avviso, niente cambia.
// Ritorna un messaggio da mostrare, o null.
function aggiungiCoda(voci) {
  const l = livelloVivo(pila.selezionato);
  if (!l) {
    cue.avviso('c\'è solo una coda ma nessun livello scelto: clicca la card del livello a cui aggiungerla');
    return 'nessun livello scelto';
  }
  const prima = [...(l.coda ?? [])];
  // scritta a mano: i numeri scivolano (in `scivolata` cicli), gli effetti ritmici entrano sul battito
  live.manda({ tipo: 'coda', livello: l.id, imposta: voci, origine: 'mano', scivolata: preferenze.scivolata ?? 0.25 });
  const id = l.id;
  cronologia.registra({
    etichetta: `coda di «${l.nome}»`,
    annulla: () => (livelloVivo(id) ? void live.manda({ tipo: 'coda', livello: id, pulisci: true, imposta: prima }) : false),
    rifai: () => (livelloVivo(id) ? void live.manda({ tipo: 'coda', livello: id, imposta: voci }) : false),
  });
  cue.avviso(`${voci.length === 1 ? 'riga' : 'righe'} in coda a «${l.nome}»: ${voci.join(' ')}`);
  return null;
}

// Dal CUE libero (testo senza sezioni) ogni go live AGGIUNGE un livello: «scratch», «scratch 2», «scratch 3»… Per sostituire si modifica la card
// (e una sezione con un suo nome, nel libero o in un brano, sostituisce quella con lo stesso nome).
function nomeLiberoNuovo() {
  const usati = new Set(livelliLive.filter((l) => l.a === null).map((l) => l.nome));
  for (let n = 1; ; n++) {
    const nome = n === 1 ? 'scratch' : `scratch ${n}`;
    if (!usati.has(nome)) return nome;
  }
}

// In che CH entra un pezzo: quello deciso da chi lo manda (la griglia), il beat in DRUM, altrimenti quello del suo tipo (senza tipo: FREE).
const chDelPezzo = (p) => p.ch ?? (p.beat ? chDellaBeat(canaliConfig) : chDelTipo(canaliConfig, p.tipo ?? ''));

// X-TOUCH MANI: le righe che le manopole hanno messo a un CH sono del CH. Una clip che entra nel CH le eredita (stessa chiave: vince la manopola).
const righeManiCH = new Map(); // ch → Map chiave → riga
// Un CH perde le righe delle manopole: anche le manopole e gli anelli dell'X-Touch tornano al neutro (ch = null: tutti).
function scordaRigheCH(ch) {
  if (ch === null) righeManiCH.clear();
  else righeManiCH.delete(ch);
  aggiornaCodaCuffia(ch);
  try {
    controllerMidi.dimenticaMani(ch);
  } catch {} // il controller può non esserci ancora
}
function ereditaCoda(ch, coda, eBeat, codice = '') {
  // vivo = suona, o sta per uscire ma non è ancora uscito (OUT e poi GO ravvicinati: la clip nuova eredita lo stesso)
  const vivo = livelliLive.some((l) => chDelLivello(l) === ch && (l.a === null || l.a > cicloAdesso()));
  if (!vivo) scordaRigheCH(ch); // un CH rimasto vuoto: le righe di una volta non tornano alla prossima clip
  if (eBeat && vivo) return coda.length ? coda : undefined; // la scena cambia sul beat che suona: la sua coda resta com'è
  const righe = righeManiCH.get(ch);
  if (!righe?.size) return eBeat && !coda.length ? undefined : coda;
  return ereditaRighe(coda, new Map([...righe].map(([k, r]) => [k, limitaRigaMani(r, codice)]))); // col filtro di QUESTA clip
}
function maniRiga(ch, chiave, riga) {
  if (!righeManiCH.has(ch)) righeManiCH.set(ch, new Map());
  if (riga === null) righeManiCH.get(ch).delete(chiave);
  else righeManiCH.get(ch).set(chiave, riga);
  aggiornaCodaCuffia(ch);
}

// GO LIVE: entra al confine tra 1, 2, 4 o 8 cicli. Se il codice ha un errore, il live non cambia.
// In due metà, così PLAY può preparare tutti i pezzi e mandarli insieme: preparaLive scrive il messaggio per il motore (o dice perché non parte),
// finisciLive fa quello che segue una volta entrato.
async function goLive(pezzo = null) {
  if (inTest) return;
  const prep = preparaLive(pezzo);
  if (!prep.msg) return prep.esito;
  const r = await live.richiesta(prep.msg);
  return finisciLive(prep, r, { azzeraEntraTra: true });
}

function preparaLive(pezzo = null) {
  pezzo ??= serata.pezzoScelto(); // la clip del kit scelta col controller
  const daCue = !(pezzo && typeof pezzo === 'object' && 'codice' in pezzo);
  const p = daCue ? cue.pezzo() : pezzo; // un pezzo dato (le clip del kit) o quello del CUE
  if (p.errore) return { esito: cue.avviso(p.errore) };
  // una clip del brano senza tipo non è di nessun CH: non entra live finché non ne ha uno (si apre il menu, scelto parte). Scratch, jam, kit e apertura vanno in CH8.
  if (daCue && senzaCanale(p) && cue.ordineCh) return { esito: cue.chiediCanale(p.clipDelBrano, () => goLive()) };
  // una scena o una clip vuota (solo commenti): entrerebbe come silenzio al posto di quello che suona
  if (SL.codiceVuoto(p.codice.slice(p.inizio ?? 0))) return { esito: cue.avviso(it.cue.vuota.replace('{nome}', p.beat ? p.beat.scene[p.beat.indice]?.nome ?? p.nome : p.nome)) };
  // una scena del beat del PROSSIMO brano, mentre un altro brano suona: è il passaggio (col tempo che ci arriva)
  // (solo dalle card di un brano: una scena @beat scritta nello scratch entra come scratch)
  if (daCue && cue.modo === 'brano' && p.beat && cue.linguetta === 'prossimo' && cue.slot.attivo && cue.slot.prossimo) return { esito: passaBrano(p.beat.indice) };
  // solo righe di coda (.lpf(600)…): non è un livello, si aggiunge alla coda di quello scelto con un clic sulla sua card
  const voci = soloCoda(p.codice.slice(p.inizio ?? 0));
  if (voci) return { esito: aggiungiCoda(voci) };
  let codice = p.codice;
  let inizio = p.inizio ?? 0;
  // Un brano a un altro BPM che entra in un live che sta già suonando NON cambia il tempo del set: si tolgono dal suo preambolo
  // le righe setcpm (un setcpm scritto dentro la sezione, o in un livello, continua a funzionare). Con il live vuoto il brano
  // porta il suo tempo, come sempre.
  const pass = daCue ? null : passaggioDelBeat(p); // un altro brano che entra col suo beat: passaggio (tempo e transizione come passaBrano)
  const set = bpmSet();
  const diverso = !pass && p.bpmBrano && set !== null && livelliLive.some((l) => l.a === null) && Math.abs(p.bpmBrano - set) > 0.05;
  const messaggi = [];
  if (diverso) {
    const preambolo = B.senzaTempo(codice.slice(0, p.inizio));
    codice = preambolo + codice.slice(p.inizio);
    inizio = preambolo.length;
    messaggi.push(`il set resta a ${set} bpm (il brano è a ${p.bpmBrano})`);
    if (B.eSezioneAudio(codice.slice(p.inizio))) messaggi.push('questa clip suona un file audio: va al suo tempo originale');
  }
  // la coda scritta in fondo alla sezione (// @coda) va al livello a parte: il codice suona com'è
  if (pass?.togliTempo) {
    // la rampa porta il tempo: il brano nuovo non entra col suo setcpm
    const pre = B.senzaTempo(codice.slice(0, inizio));
    codice = pre + codice.slice(inizio);
    inizio = pre.length;
  }
  const { codice: senzaCoda, coda } = separaCoda(codice);
  // una scena del beat: se il beat suona già, la coda e il volume dei suoi livelli restano com'erano (le manopole contano)
  // armare il drop: se un cambio di scena aspetta la fine della frase, il pezzo entra insieme a lui
  const alle = p.beat ? null : statoBeat().pendente?.da ?? statoBeat().suona?.poi?.da ?? null;
  const nomeLive = p.provenienza === 'scratch' && p.nome === 'scratch' ? nomeLiberoNuovo() : p.nome;
  const msg = { tipo: 'entra', scritto: p.scritto, beat: p.beat, alle, codice: senzaCoda, coda: ereditaCoda(chDelPezzo(p), coda, !!p.beat, senzaCoda), inizio, nome: nomeLive, provenienza: p.provenienza, ch: chDelPezzo(p), unico: chDelPezzo(p) !== indiceFree(canaliConfig), drum: p.drum, cicli: entraTra, volume: p.volume, dissolvenza: dissolvenza(dissEntra) };
  if (pass) {
    Object.assign(msg, { rampa: pass.rampa ?? undefined, dissolvenza: pass.dissolvenza, transizione: pass.transizione });
    messaggi.push(pass.testo);
  }
  return { msg: conPoi(msg, dissolvenza(0)), p, daCue, nomeLive, messaggi, passaggio: pass };
}

// Il BEAT di un altro brano mentre un beat suona: è un passaggio. null se non lo è (stesso brano, scratch, niente che suona).
function passaggioDelBeat(p) {
  const suona = statoBeat().suona;
  if (!p.beat || p.beat.base === 'scratch' || !suona || suona.beat.base === p.beat.base) return null;
  const slot = [cue.slot.prossimo, cue.slot.attivo].find((s) => s && nomeDelBrano(s) === p.beat.base);
  const attuale = bpmSet();
  const nuovo = p.bpmBrano ?? (slot ? B.bpmDelBrano(slot.modello) : null);
  const { transizione, scartata } = T.sceglieTransizione(slot ? serata.transizioneDi(slot.file) : null, preferenze.transizione ?? T.PREDEFINITA);
  const chBeat = chDellaBeat(canaliConfig);
  const tieni = livelliLive.filter((l) => l.a === null && chDelLivello(l) !== chBeat && l.nome !== 'paracadute').map((l) => l.id); // gli altri CH non escono da soli
  const par = P.parametriPassaggio({ attuale, nuovo, transizione, tieni, rampaCicli: preferenze.rampaCicli ?? null });
  const n = (x) => Math.round(x * 10) / 10;
  const testo = scartata
    ? `transizione «${scartata}» non valida: uso ${T.scriviTransizione(transizione)}`
    : par.tempo.tipo === 'rampa' ? `«${p.beat.base}»: il tempo va da ${n(attuale)} a ${n(nuovo)} bpm con una rampa`
      : par.tempo.tipo === 'salto' ? `il tempo salta da ${n(attuale)} a ${n(nuovo)} bpm quando entra «${p.beat.base}»`
        : `passo a «${p.beat.base}» · ${T.scriviTransizione(transizione)}`;
  return { ...par, nome: p.beat.base, transizioneScelta: transizione, tieni, attuale, nuovo, testo };
}

function finisciLive({ p, daCue, nomeLive, messaggi, passaggio: pass }, r, { azzeraEntraTra = false } = {}) {
  if (!r.errore && pass) {
    // come passaBrano: il passaggio è in attesa, e quel brano diventa l'attivo quando il suo beat suona (controllaPassaggio)
    passaggio = { nome: pass.nome, da: r.da };
    moviola.scrivi('live', 'transizione', { brano: pass.nome, tipo: pass.transizioneScelta.tipo, cicli: pass.transizioneScelta.cicli, tieni: pass.tieni, da: r.da, tempo: pass.tempo.tipo, bpmDa: pass.attuale, bpmA: pass.nuovo });
  }
  if (!r.errore && projAperto) projDelLivello.set(nomeLive, projAperto.numero); // per il numero verde nella schermata dei PROJ
  mostraErrore(r.errore, 'live');
  if (!r.errore && azzeraEntraTra) entraTraUsato();
  // una clip di un brano che ha un beat, e nessun beat suona né sta arrivando: la base non parte da sola, lo dico (e la card BEAT lampeggia)
  if (!r.errore && daCue && cue.modo === 'brano' && SL.mancaIlBeat({ pezzo: p, sceneDelBrano: cue.brano?.modello.beat?.scene.length ?? 0, livelli: livelliLive, ciclo: cicloAdesso() })) {
    messaggi.push(it.cue.senzaBeat.replace('{nome}', p.nome));
    cue.segnalaBeat();
  }
  if (!r.errore && messaggi.length) cue.avviso(messaggi.join(' · '));
  if (!r.errore && daCue) cue.dopoGoLive(); // il primo brano mandato live diventa il brano attivo
  return r;
}

// --- il beat e le sue scene ---

// Il beat live: il livello «beat» che suona (e quello che sta per entrare, se un cambio aspetta la fine della frase).
function statoBeat() {
  return SL.statoBeat(livelliLive, cicloAdesso());
}
const cicloAdesso = () => (mappa ? cicloDi(mappa, performance.timeOrigin + performance.now()) : 0);

// ◀ ▶: una scena indietro o avanti, a fine frase (come il go live). Parte dalla scena che sta per entrare, se un cambio aspetta.
async function muoviScena(delta) {
  if (inTest) return;
  const { suona, pendente } = statoBeat();
  const l = pendente ?? suona;
  if (!l) return cue.avviso('non c\'è un beat nel live: manda una scena col go live');
  const { base, indice, scene } = l.beat;
  const k = indice + delta;
  if (k < 0 || k >= scene.length) return cue.avviso(delta > 0 ? `«${scene[indice].nome}» è l'ultima scena` : `«${scene[indice].nome}» è la prima scena`);
  const m = scene[k];
  if (SL.codiceVuoto(m.codice.slice(m.inizio))) return cue.avviso(it.cue.vuota.replace('{nome}', m.nome)); // una scena vuota toglierebbe la base
  // il tempo del set è quello che suona adesso: il setcpm del brano non lo riporta indietro
  const pre = B.senzaTempo(m.codice.slice(0, m.inizio));
  const { codice: senzaCoda, coda } = separaCoda(pre + m.codice.slice(m.inizio));
  const r = await live.richiesta(conPoi({
    tipo: 'entra',
    ch: chDellaBeat(canaliConfig),
    beat: { base, indice: k, scene },
    codice: senzaCoda,
    coda: coda.length ? coda : undefined,
    inizio: pre.length,
    nome: 'beat',
    provenienza: `${base} ◆${k + 1}`,
    cicli: entraTra,
    dissolvenza: dissolvenza(dissEntra),
  }, dissolvenza(0)));
  mostraErrore(r.errore, 'live');
  if (!r.errore) entraTraUsato();
  return r.errore ? r : { scena: m.nome, indice: k };
}

// Cosa dice il beat al CUE (per le card delle scene) e al controller (per lo specchio).
function mostraBeat() {
  const { suona, pendente } = statoBeat();
  const drop = pendente ? null : suona?.poi ?? null; // il drop che entrerà da solo
  const quando = pendente?.da ?? drop?.da ?? null;
  const dove = quando !== null && mappa ? numeroDiFrase(quando, mappa.ancoraFrase ?? 0, preferenze.lunghezzaFrase) : null;
  cue.aggiornaBeat(
    suona || pendente
      ? { base: (suona ?? pendente).beat.base, indice: suona ? suona.beat.indice : null, pendente: pendente ? pendente.beat.indice : drop?.indice ?? null, dove }
      : null,
  );
}

// --- passa al prossimo brano ---

let passaggio = null; // { nome, da }: il beat del prossimo brano sta per entrare (a fine frase)

const nomeDelBrano = (b) => (b ? B.testa(b.modello).brano || b.file : null);

// Le clip che restano live (tutte tranne il beat) e che hanno un ritmo: sono quelle che sentirebbero un salto di tempo.
function ritmicheRimaste() {
  const restano = livelliLive.filter((l) => l.a === null && !eNomeBeat(l.nome) && l.nome !== 'paracadute');
  return P.clipRitmiche(restano, (id) => Object.values(pila.strisce.get(id) ?? {}).filter(Boolean).at(-1));
}

// Un comando: a fine frase entra il beat del prossimo brano, dalla scena k (la prima). Le clip del brano vecchio restano finché le tolgo io;
// il tempo fa una rampa se i due brani sono vicini (entro l'8%), altrimenti salta quando il beat nuovo entra.
async function passaBrano(k = 0) {
  if (inTest) return null;
  const prossimo = cue.slot.prossimo;
  if (!prossimo) return void cue.avviso('non c\'è un prossimo brano: sceglilo nel set o aprilo dalla libreria');
  const m = prossimo.modello;
  const nome = nomeDelBrano(prossimo);
  if (!m.beat?.scene.length) return void cue.avviso(`«${nome}» non ha un beat: manda le sue clip una a una`);
  if (passaggio) return void cue.avviso(`il passaggio a «${passaggio.nome}» è già in arrivo`);
  const p = cue.pezzoScena(m, Math.min(k, m.beat.scene.length - 1), 'brano', null, nome);
  const attuale = bpmSet();
  const nuovo = B.bpmDelBrano(m);
  const occupato = livelliLive.some((l) => l.a === null);
  const t = P.decidiTempo(attuale, nuovo, occupato);
  // la transizione: quella scritta nel set per questo brano, altrimenti la predefinita (sweep 8). Il livello scelto col controller resta.
  const { transizione, scartata } = T.sceglieTransizione(serata.transizioneDi(prossimo.file), preferenze.transizione ?? T.PREDEFINITA);
  const tieni = livelloVivo(pila.selezionato) ? [pila.selezionato] : [];
  let { codice, inizio } = p;
  let rampa = null;
  if (t.tipo === 'rampa') {
    // il tempo del brano nuovo non entra col suo setcpm: ci arriva la rampa
    const pre = B.senzaTempo(codice.slice(0, inizio));
    codice = pre + codice.slice(inizio);
    inizio = pre.length;
    rampa = { bpm: nuovo, cicli: preferenze.rampaCicli ?? (transizione.tipo === 'sweep' ? transizione.cicli : P.CICLI_RAMPA) }; // il tempo ci arriva dentro la transizione
  }
  const { codice: senzaCoda, coda } = separaCoda(codice);
  // col live vuoto (dopo «ferma tutto», o al primo brano) non c'è niente da cui passare: il beat entra subito, pieno, senza transizione
  const sfuma = occupato ? { dissolvenza: { cicli: transizione.cicli, tipo: 'filtro', filtroUscita: 'hp' }, transizione: T.perIlLive(transizione, tieni) } : {};
  const r = await live.richiesta({ tipo: 'entra', ch: chDellaBeat(canaliConfig), beat: p.beat, rampa, codice: senzaCoda, coda, inizio, nome: 'beat', provenienza: p.provenienza, cicli: entraTra, volume: p.volume, ...sfuma });
  mostraErrore(r.errore, 'live');
  if (r.errore) return r;
  entraTraUsato();
  passaggio = { nome, da: r.da };
  moviola.scrivi('live', 'transizione', { brano: nome, tipo: transizione.tipo, cicli: transizione.cicli, tieni, da: r.da, tempo: t.tipo, bpmDa: attuale, bpmA: nuovo });
  if (scartata) cue.avviso(`transizione «${scartata}» non valida: uso ${T.scriviTransizione(transizione)}`);
  const n = (x) => Math.round(x * 10) / 10;
  if (t.tipo === 'salto') {
    const ritmiche = ritmicheRimaste();
    cue.avviso(`il tempo salta da ${n(attuale)} a ${n(nuovo)} bpm quando entra «${nome}»${ritmiche.length ? ` · clip ritmiche rimaste che cambiano velocità: ${ritmiche.join(', ')}` : ''}`, { persistente: ritmiche.length > 0 });
  } else if (t.tipo === 'rampa') cue.avviso(`«${nome}»: il tempo va da ${n(attuale)} a ${n(nuovo)} bpm con una rampa`);
  else cue.avviso(occupato ? `passo a «${nome}» · ${T.scriviTransizione(transizione)}` : `passo a «${nome}»`);
  portaUscita?.postMessage({ tipo: 'brano', nome });
  if (!cue.slot.attivo) cue.promuovi(); // il primo brano della serata
  return { brano: nome, da: r.da };
}

// --- Il CAMBIO: dalla canzone che suona a quella sul CUE, in 16, 32 o 64 cicli, in quattro mosse (cambio.js) ---
// PLAY tenuto 1 s (o il tasto «cambio» tenuto). Il piano è calcolato da cosa suona adesso e da cosa c'è nella canzone nuova; qui le azioni
// vanno al motore un ciclo prima del loro momento (un solo ingresso in attesa per livello: i passi si mandano uno alla volta).
let cambioDurata = CAM.DURATA_PREDEFINITA;
let cambioInCorso = null; // { piano, fatte, brano, canali, msg, mossa, ... }
let tieniCambio = new Set(); // canali «lascia com'è»

// Il corpo di una clip della canzone nuova come entra nel CAMBIO: il tempo lo decide il CAMBIO, la coda scritta in fondo resta sua.
function messaggioCambio(p) {
  const pre = B.senzaTempo(p.codice.slice(0, p.inizio ?? 0));
  const { codice, coda } = separaCoda(pre + p.codice.slice(p.inizio ?? 0));
  return { codice, inizio: pre.length, coda, volume: p.volume, beat: p.beat, drum: p.drum };
}

function preparaCambio() {
  const brano = cue.brano;
  if (cue.modo !== 'brano' || !brano) return { errore: 'il CAMBIO va verso la canzone sul CUE: aprine una nel set o dalla libreria' };
  if (cue.linguetta === 'attivo' && cue.slot.attivo === brano) return { errore: 'la canzone sul CUE è già quella che suona' };
  if (cambioInCorso) return { errore: 'il CAMBIO è già in corso' };
  const adesso = cicloAdesso();
  const vivi = (ch) => livelliDelCH(ch).filter((l) => l.da <= adesso && !(l.sfuma?.verso === 'esce'));
  const canali = [];
  const msg = new Map();
  for (let ch = 0; ch < canaliConfig.length; ch++) {
    const tipi = canaliConfig[ch].tipi ?? [];
    const alt = statoCanali.alternative(ch);
    const scelta = statoCanali.scelta(ch);
    const armata = scelta && scelta !== 'OUT' ? alt.find((a) => a.id === scelta) : null;
    const nuovoAlt = armata ?? (ch === chDellaBeat(canaliConfig) ? alt.find((a) => a.nome === 'groove') ?? alt[0] : alt[0]) ?? null;
    const livello = vivi(ch)[0] ?? null;
    let nuovo = null;
    if (nuovoAlt) {
      const p = cue.pezzoAlt(nuovoAlt);
      if (!p.errore && !SL.codiceVuoto(p.codice.slice(p.inizio ?? 0))) {
        const m = messaggioCambio(p);
        msg.set(`${ch}`, { ...m, nome: nuovoAlt.nome, provenienza: p.provenienza });
        nuovo = { nome: nuovoAlt.nome, codice: m.codice.slice(m.inizio) };
      }
    }
    canali.push({
      ch,
      tipi,
      armato: !!armata,
      tieni: tieniCambio.has(ch),
      vecchio: livello ? { nome: livello.nome, codice: livello.codice.slice(livello.inizio ?? 0), volume: livello.volume, inizio: livello.inizio ?? 0, intero: livello.codice } : null,
      nuovo,
      giaDelBrano: !!livello && livello.provenienza?.startsWith(`${cue.nomeBrano} `),
    });
  }
  if (!canali.some((c) => CAM.classeDi(c.tipi) && (c.vecchio || (c.nuovo && c.armato)))) return { errore: 'niente da cambiare: nel live non suona niente che il CAMBIO tocchi' };
  const uno = mappa?.ancoraFrase ?? 0;
  const prossimo = Math.ceil(adesso + 0.15 * (mappa?.cps ?? 0));
  const S0 = confineGriglia(prossimo + 1, ENTRA_TRA_BASE, uno); // si parte dal primo «uno» da 4 con un ciclo di margine
  const tempo = bpmSet() && B.bpmDelBrano(brano.modello) ? { da: bpmSet(), a: B.bpmDelBrano(brano.modello) } : null;
  return { piano: CAM.pianoCambio({ S0, durata: cambioDurata, canali, tempo }), canali, msg, brano, S0 };
}

function avviaCambio() {
  if (inTest) return;
  if (!liveAcceso()) return void cue.avviso('il live non suona: non c\'è niente da cambiare');
  const r = preparaCambio();
  if (r.errore) return void cue.avviso(r.errore);
  cambioInCorso = { ...r, fatte: new Set(), nome: cue.nomeBrano, mossa: -2, promosso: false, occupato: false, durata: cambioDurata };
  moviola.scrivi('live', 'cambio', { brano: cue.nomeBrano, durata: cambioDurata, S0: r.S0 });
  cue.avviso(`CAMBIO verso «${cue.nomeBrano}» · ${cambioDurata} battute · parte sull'uno ${numeroDiFrase(r.S0, mappa?.ancoraFrase ?? 0, preferenze.lunghezzaFrase)}`);
  portaUscita?.postMessage({ tipo: 'brano', nome: cue.nomeBrano });
}

function fermaCambio(avviso = true) {
  if (!cambioInCorso) return;
  if (avviso) cue.avviso(`CAMBIO fermo a metà: resta quello che suona adesso (un nuovo CAMBIO riparte da lì)`);
  cambioInCorso = null;
}

const livelloDelCambio = (ch, nome) => livelliLive.find((l) => chDelLivello(l) === ch && l.nome === nome && l.a === null) ?? null;

async function eseguiAzioneCambio(c, a) {
  if (a.tipo === 'coda') {
    const l = livelloDelCambio(a.ch, a.nome);
    if (l) live.manda({ tipo: 'coda', livello: l.id, imposta: a.imposta, origine: 'cambio' });
  } else if (a.tipo === 'coda-pulisci') {
    const l = livelloDelCambio(a.ch, a.nome);
    if (l) live.manda({ tipo: 'coda', livello: l.id, pulisci: true, origine: 'cambio' });
  } else if (a.tipo === 'togli') {
    const l = livelloDelCambio(a.ch, a.nome);
    if (l) live.manda({ tipo: 'togli', livello: l.id, dissolvenza: dissolvenza(0) });
  } else if (a.tipo === 'tempo') {
    live.manda({ tipo: 'tempo', bpm: a.bpm });
  } else if (a.tipo === 'entra') {
    const vecchio = c.canali[a.ch]?.vecchio;
    let m;
    if (a.di === 'giro') {
      const pre = vecchio.intero.slice(0, vecchio.inizio);
      m = { codice: pre + a.codice, inizio: pre.length, coda: undefined, provenienza: 'cambio', nome: a.nome };
    } else {
      const base = c.msg.get(`${a.ch}`);
      if (!base) return;
      m = { ...base, nome: a.nome, provenienza: base.provenienza, coda: [...(a.coda ?? base.coda ?? [])] };
      if (a.di === 'beat') m.coda = base.coda ?? []; // il beat vero porta la sua coda: niente degradeBy ereditati
      else m.volume = base.volume ?? vecchio?.volume;
    }
    const r = await live.richiesta({ tipo: 'entra', ch: a.ch, ...m, cicli: 1, alle: a.ciclo, zeroFisso: a.zero, unico: false });
    if (r?.errore) cue.avviso(`CAMBIO: «${a.nome}» non entra (${r.errore})`);
  }
}

async function tickCambio() {
  const c = cambioInCorso;
  if (!c || c.occupato || !live.viva || !mappa) return;
  const ciclo = cicloAdesso();
  const mossa = CAM.mossaA(c.piano, ciclo);
  if (mossa !== c.mossa && mossa >= 0 && mossa < 4) {
    c.mossa = mossa;
    cue.avviso(`CAMBIO · ${CAM.MOSSE[mossa]} (${mossa + 1}/4) · «${c.nome}»`);
  }
  c.occupato = true;
  try {
    for (const [i, a] of c.piano.azioni.entries()) {
      if (c.fatte.has(i)) continue;
      const anticipo = a.tipo === 'entra' || a.tipo === 'togli' ? 1 : 0.06;
      if (ciclo < a.ciclo - anticipo) continue;
      c.fatte.add(i);
      await eseguiAzioneCambio(c, a);
    }
    if (!c.promosso && ciclo >= c.piano.G) {
      c.promosso = true;
      if (!cue.slot.attivo || cue.nomeDi('attivo') !== c.nome) cue.promuovi();
    }
    if (ciclo >= c.piano.fine + 1) {
      cue.avviso(`CAMBIO fatto: adesso suona «${c.nome}»`);
      cambioInCorso = null;
    }
  } finally {
    if (cambioInCorso) c.occupato = false;
  }
}
setInterval(tickCambio, 100);

// Cosa fa ogni canale durante il CAMBIO, per la griglia: arriva · resta · esce · vuoto
const statoCambio = () => (cambioInCorso ? CAM.statoCanali(cambioInCorso.piano, cambioInCorso.canali) : null);

// Il beat del prossimo brano suona: quel brano è adesso l'attivo e il successivo del set diventa il prossimo.
function controllaPassaggio() {
  const ciclo = mappa ? cicloDi(mappa, performance.timeOrigin + performance.now()) : 0;
  const { suona } = statoBeat();
  const prossimo = cue.nomeDi('prossimo');
  if (suona && prossimo && suona.beat.base === prossimo && cue.nomeDi('attivo') !== prossimo) {
    passaggio = null;
    cue.promuovi();
  }
  if (passaggio && ciclo > passaggio.da + 2) passaggio = null;
  // sotto le linguette: cosa farà il tempo passando al prossimo
  const m = cue.slot.prossimo?.modello;
  let testo = '';
  if (m?.beat?.scene.length && !passaggio) {
    const bpmNuovo = B.bpmDelBrano(m);
    const rit = P.decidiTempo(bpmSet(), bpmNuovo, livelliLive.some((l) => l.a === null)).tipo === 'salto' ? ritmicheRimaste() : [];
    testo = P.testoPassaggio({ nome: cue.nomeDi('prossimo'), bpmAttuale: bpmSet(), bpmNuovo, occupato: livelliLive.some((l) => l.a === null), ritmiche: rit });
  }
  cue.mostraPassaggio(testo);
}

// Le dissolvenze (dissolvenza.js): quanti cicli, e se solo volume o anche filtro (impostazioni).
const dissolvenza = (cicli) => ({ cicli, tipo: preferenze.dissolvenzaTipo ?? 'volume', filtroUscita: preferenze.dissolvenzaFiltroUscita ?? 'hp' });
// il paracadute è sempre una transizione vera: quello che suona sale col passa-alto, lui entra aprendo il passa-basso
const dissolvenzaParacadute = () => ({ cicli: preferenze.paracaduteCicli ?? 2, tipo: 'filtro', filtroUscita: 'hp' });

// Toglie a fine ciclo il livello dato (la × della sua card) o, dal tasto del controller e da ⇧⌘⌫, quello scelto nel LIVE: mai «l'ultimo entrato».
// Un livello che sta già uscendo non si tocca: una seconda pressione non annulla (per tenerlo c'è il clic sulla sua card).
function togliLivello(id = pila.selezionato ?? undefined) {
  if (inTest) return;
  const l = id !== undefined ? livelliLive.find((x) => x.id === id) : null;
  if (!l) return void cue.avviso('nessun livello scelto: clic sulla sua card (o premi la sua manopola), poi togli');
  if (l.a !== null) return;
  const copia = { nome: l.nome, codice: unisciCoda(l.codice, l.coda), volume: l.volume, muto: l.muto };
  // ⌘Z lo riporta nel CUE, pronto: lo rimanda chi suona col go live (il live non si tocca)
  cronologia.registra({ etichetta: `livello «${l.nome}» tolto`, annulla: () => cue.reinserisci(copia) });
  live.manda({ tipo: 'togli', livello: l.id, dissolvenza: dissolvenza(preferenze.dissolvenzaUscita ?? 0) });
}

// Pulisci coda: le righe dei livelli se ne vanno (il volume resta). Un ⌘Z solo le rimette tutte.
function pulisciCoda(id) {
  pulisciLivelli([livelloVivo(id)]);
}
// Il tasto PULISCI dei colpi: il canale in mano ({ ch }, o { id } di un suo livello), oppure { tutto } con anche le righe «tutto» delle manopole.
function pulisciCode({ tutto = false, ch = null, id = null }) {
  const l = id !== null ? livelloVivo(id) : null;
  const canale = ch ?? (l ? chDelLivello(l) : null);
  if (!tutto && canale === null) return void cue.avviso(it.cue.pulisciChi);
  pulisciLivelli(tutto ? livelliLive.filter((x) => x.a === null && x.provenienza !== 'controller') : livelliDelCH(canale), tutto ? [...righeGlobaliMani] : []);
}
function pulisciLivelli(livelli, globali = []) {
  const fatti = livelli.filter((l) => l?.coda?.length).map((l) => ({ id: l.id, ch: chDelLivello(l), nome: l.nome, prima: [...l.coda] }));
  if (inTest || (!fatti.length && !globali.length)) return;
  const togli = () => {
    for (const f of fatti) {
      scordaRigheCH(f.ch); // le righe delle manopole di quel CH non tornano alla prossima clip
      if (livelloVivo(f.id)) live.manda({ tipo: 'coda', livello: f.id, pulisci: true });
    }
    for (const [chiave] of globali) globaleDelController(chiave, null);
  };
  togli();
  cronologia.registra({
    etichetta: fatti.length === 1 && !globali.length ? `coda di «${fatti[0].nome}»` : 'effetti puliti',
    annulla: () => {
      const vivi = fatti.filter((f) => livelloVivo(f.id));
      for (const f of vivi) live.manda({ tipo: 'coda', livello: f.id, pulisci: true, imposta: f.prima });
      for (const [chiave, riga] of globali) globaleDelController(chiave, riga);
      return vivi.length || globali.length ? undefined : false;
    },
    rifai: togli,
  });
}

// Toglie una sola riga della coda (la × accanto alla riga): ⌘Z la rimette.
function togliRigaCoda(id, chiave) {
  const l = livelloVivo(id);
  if (inTest || !l?.coda?.length) return;
  const prima = [...l.coda];
  maniRiga(chDelLivello(l), chiave, null);
  live.manda({ tipo: 'coda', livello: id, togli: [chiave] });
  cronologia.registra({
    etichetta: `riga .${chiave} di «${l.nome}»`,
    annulla: () => (livelloVivo(id) ? void live.manda({ tipo: 'coda', livello: id, pulisci: true, imposta: prima }) : false),
    rifai: () => (livelloVivo(id) ? void live.manda({ tipo: 'coda', livello: id, togli: [chiave] }) : false),
  });
}

// Volume e muto di un livello si annullano subito (sono innocui): un trascinamento del volume è un passo solo.
const livelloVivo = (id) => livelliLive.find((x) => x.id === id && x.a === null);
function registraVolume(id, prima, dopo) {
  if (prima === undefined || dopo === undefined || Math.abs(prima - dopo) < 0.005) return;
  const nome = livelloVivo(id)?.nome ?? '';
  const imposta = (v) => () => (livelloVivo(id) ? void live.manda({ tipo: 'livello', livello: id, volume: v }) : false);
  cronologia.registra({ etichetta: `volume di «${nome}»`, annulla: imposta(prima), rifai: imposta(dopo) });
}
function registraMuto(id, dopo) {
  const l = livelloVivo(id);
  if (!l) return;
  const imposta = (m) => () => (livelloVivo(id) ? void live.manda({ tipo: 'livello', livello: id, muto: m }) : false);
  cronologia.registra({ etichetta: `muto di «${l.nome}»`, annulla: imposta(!dopo), rifai: imposta(dopo) });
}
async function annullaSet(verso = 'annulla') {
  if (inTest) return;
  const r = await (verso === 'annulla' ? cronologia.annulla() : cronologia.rifai());
  if (!r) return cue.avviso(verso === 'annulla' ? 'niente da annullare' : 'niente da rifare');
  const salti = r.saltate.length ? ` · non si poteva più: ${r.saltate.join(', ')}` : '';
  if (!r.etichetta) return cue.avviso(`non si può più annullare${salti}`);
  cue.avviso(`${verso === 'annulla' ? 'annullato' : 'rifatto'}: ${r.etichetta}${r.messaggio ? ` · ${r.messaggio}` : ''}${salti}`);
}

// --- paracadute "CUTX, scelgo te!" ---

// Il codice di emergenza del set (stash.json → paracadute), o questo: cassa e charleston, solo synth.
const PARACADUTE = `// CUTX, scelgo te!
stack(
  note("c1*4").s("sine").decay(.3).sustain(0).gain(.9),
  s("white*8").decay(.03).sustain(0).gain(.2)
)`;

async function lanciaParacadute() {
  hack.ferma(cicloAdesso(), 'paracadute'); // prima di tutto: il finale HACK si ferma e rimette i volumi
  dispetti.fermaTutti(cicloAdesso(), 'paracadute'); // e i dispetti tornano com'erano
  if (inTest || preferenze.paracadute === false) return;
  const r = await live.richiesta({ tipo: 'paracadute', codice: config.paracadute || PARACADUTE, dissolvenza: dissolvenzaParacadute() });
  if (r.errore) cue.avviso(`paracadute: ${r.errore}`, { persistente: true });
  else cue.avviso(r.paracadute ? 'paracadute aperto · di nuovo per tornare com\'eri' : 'si torna com\'eri al prossimo ciclo');
}

// Tenuto premuto un secondo: niente partenze per sbaglio.
function pulsanteParacadute() {
  const b = $('paracadute');
  let timer = null;
  const lascia = () => {
    clearTimeout(timer);
    b.classList.remove('carica');
  };
  b.onpointerdown = () => {
    b.classList.add('carica');
    timer = setTimeout(() => {
      lascia();
      lanciaParacadute();
    }, 1000);
  };
  b.onpointerup = lascia;
  b.onpointerleave = lascia;
  $('paracadute-gatto').src = gattoInPiedi;
}

// --- salva il live come brano: per catturare una jam fatta a casa ---

const oggi = () => new Date().toLocaleDateString('sv-SE');

async function salvaLiveComeBrano() {
  if (!haStash) return cue.avviso('nessuno stash: sceglilo nella barra in alto');
  // il beat si salva con la scena che suona adesso (non quello in attesa)
  const { suona } = statoBeat();
  const livelli = livelliLive
    .filter((l) => l.a === null && l.nome !== 'paracadute' && !(l.beat && suona && l.id !== suona.id))
    .map((l) => (l.beat ? { ...l, scena: { nome: l.beat.scene[l.beat.indice].nome } } : l));
  if (!livelli.length) return cue.avviso('niente live da salvare');
  const nome = await chiediNome({ titolo: 'salva il live come brano', valore: `live ${oggi()}`, conferma: 'salva' });
  if (!nome) return;
  const usati = new Set();
  for (const l of livelli) for (const n of (await analizza(l.codice, suoni)).suoni) usati.add(n);
  const bpm = bpmSet() ?? undefined; // il tempo del set in questo momento, non quello del brano da cui vengono le sezioni
  const testo = B.daLivelli(livelli, { nome, bpm, data: oggi(), suoni: [...usati].sort() });
  const file = B.nomeFile(nome);
  let r = await window.cutx.scriviBrano(file, testo);
  if (r.esiste) {
    if (!(await conferma({ titolo: 'salva il live come brano', testo: `${file} esiste già nella libreria. Lo sovrascrivo?`, si: 'sovrascrivi' }))) return;
    r = await window.cutx.scriviBrano(file, testo, { sovrascrivi: true });
  }
  await aggiornaLibreria();
  cue.avviso(`live salvato come ${r.file}: ${livelli.length} clip`);
  return r.file;
}

function scegliDiss(n) {
  dissEntra = n;
  for (const b of document.querySelectorAll('[data-diss]')) b.classList.toggle('on', Number(b.dataset.diss) === n);
}

// --- il precarico e la riga «cosa parte» accanto a GO LIVE ---

// Il live carica in anticipo i campioni di quello che sto per mandare (motore.js, precarica): ogni codice si manda una volta sola.
const giaPrecaricati = new Set();
function precarica(codice) {
  if (inTest || !codice?.trim() || giaPrecaricati.has(codice)) return;
  if (giaPrecaricati.size > 400) giaPrecaricati.clear();
  giaPrecaricati.add(codice);
  live.manda({ tipo: 'precarica', codice });
}

// Due volte al secondo: scrive accanto a GO LIVE cosa parte e quando, e precarica la voce scelta nel brano e il beat dei due brani del CUE
// (quello che suona e il prossimo del set). Lo scratch si precarica solo quando lo provo in cuffia: mentre scrivo il codice è a metà.
function cosaParte() {
  const scelta = serata.pezzoScelto();
  const p = scelta && typeof scelta === 'object' && 'codice' in scelta ? scelta : cue.pezzo();
  let testo = '';
  if (!p.errore && vista !== 'synth') {
    const cosa = p.beat ? `BEAT · ${p.beat.scene[p.beat.indice]?.nome ?? ''}` : p.nome;
    const insieme = !p.beat && statoBeat().pendente;
    const dove = doveEntra(insieme ? statoBeat().pendente.da : null);
    testo = dove === null ? cosa : `${cosa} → ${dove}`;
    if (cue.modo === 'brano') precarica(p.codice);
  }
  if ($('cosa-parte').textContent !== testo) $('cosa-parte').textContent = testo;
  for (const b of [cue.slot.attivo, cue.slot.prossimo]) {
    const scene = b?.modello?.beat?.scene ?? [];
    for (let k = 0; k < scene.length; k++) precarica(cue.pezzoScena(b.modello, k, 'brano', null, nomeDelBrano(b)).codice);
  }
}
setInterval(() => {
  try {
    cosaParte();
  } catch (e) {
    console.warn(`cosa parte: ${e.message ?? e}`);
  }
}, 500);

// Il numero di frase su cui entrerebbe adesso un GO LIVE (lo stesso conto del motore: griglia di «entra tra», a live vuoto N cicli
// da adesso, con l'uno che rinasce lì). `alle`: il cambio di scena in attesa, che vince se è più avanti.
function doveEntra(alle = null) {
  if (!mappa) return null;
  const prossimo = Math.ceil(cicloAdesso() + 0.15 * (mappa.cps ?? 0)); // il motore programma ~150 ms avanti
  if (liveVuoto(livelliLive.map((l) => ({ ...l, a: l.a ?? Infinity })), prossimo)) return 1;
  const uno = mappa.ancoraFrase ?? 0;
  const da = confineGriglia(prossimo, entraTra, uno);
  return numeroDiFrase(Number.isFinite(alle) && alle > da ? alle : da, uno, preferenze.lunghezzaFrase);
}

// «Entra tra» vale per un solo GO LIVE: appena un pezzo è partito (go live, ◀ ▶, passaggio di brano) torna a 4, in silenzio.
// Così un 8 dimenticato non ritarda il go live dopo.
function entraTraUsato() {
  if (entraTra !== ENTRA_TRA_BASE) scegliEntraTra(ENTRA_TRA_BASE, true);
}

function scegliEntraTra(n, zitto = false) {
  const cambia = n !== entraTra;
  entraTra = n;
  for (const b of document.querySelectorAll('[data-entra]')) b.classList.toggle('on', Number(b.dataset.entra) === n);
  // un valore diverso dal solito resta in ambra finché c'è, e quando cambia si vede (anche se l'ho toccato per sbaglio)
  const piede = document.querySelector('[data-entra]')?.closest('.piede');
  piede?.classList.toggle('entra-dopo', n !== ENTRA_TRA_BASE);
  if (!cambia || !piede || zitto) return;
  piede.classList.remove('entra-cambiato');
  void piede.offsetWidth; // l'animazione riparte
  piede.classList.add('entra-cambiato');
  cue.avviso(n === 1 ? it.cue.entraTra1 : it.cue.entraTra.replace('{n}', n));
}

function fermaTutto() {
  hack.ferma(cicloAdesso(), 'ferma-tutto'); // se sta girando il finale, si ferma (i livelli non ci sono più: niente da rimettere)
  if (inTest) return fermaTest();
  pezzoCuffia = null;
  live.manda({ tipo: 'ferma' });
  fermaMotoreCuffia();
  // i riser e i «sale» del controller sono andati via con tutto il resto: senza questo il prossimo punterebbe a un livello che non c'è più
  temporanei.clear();
  passaggio = null;
}

// Pausa dell'ascolto in cuffia: il contesto si ferma, e alla ripresa la cuffia si riallinea al tempo del live.
let cuffiaInPausa = false;
function pausaCuffia(pausa = !cuffiaInPausa) {
  if (inTest || !cuffia.viva || pausa === cuffiaInPausa) return;
  cuffiaInPausa = pausa;
  cuffia.manda({ tipo: 'pausa', on: pausa });
  mostraPausaCuffia();
}
function mostraPausaCuffia() {
  const b = $('cuffia-pausa');
  b.classList.toggle('on', cuffiaInPausa);
  b.firstChild.textContent = cuffiaInPausa ? 'riprendi ' : 'pausa ';
}

function cuffiaOnOff(on = !cuffiaUdibile) {
  cuffiaUdibile = on;
  cuffia.manda({ tipo: 'udibile', on });
}

function impostazioni(aperte = $('impostazioni').hidden) {
  $('impostazioni').hidden = !aperte;
  if (aperte) {
    aggiornaElenchi();
    imp.disegna();
  } else imp.catturando = null;
}

// ⌘I: suggerimenti e riquadro help insieme, tutti e due on o tutti e due off.
function helpOnOff() {
  const acceso = preferenze.suggerimenti !== false || preferenze.riquadroHelp !== false;
  window.cutx.salvaPreferenze({ suggerimenti: !acceso, riquadroHelp: !acceso });
}

// ⇧⌘P due volte di fila (o il pulsante tenuto premuto): passa al prossimo brano.
let ultimoPasso = 0;
function passaDoppio() {
  const ora = performance.now();
  if (ora - ultimoPasso < DOPPIO_MS) {
    ultimoPasso = 0;
    return passaBrano();
  }
  ultimoPasso = ora;
  cue.avviso('di nuovo ⇧⌘P per passare al prossimo brano');
}

// Il tenuto è arrivato in fondo: la barra resta piena e verde un attimo, poi sparisce (stile.css, .scatta).
function scattato(b) {
  b.classList.remove('scatta');
  void b.offsetWidth; // riparte l'animazione anche se scatta due volte di fila
  b.classList.add('scatta');
  setTimeout(() => b.classList.remove('scatta'), 800);
}

// Un pulsante che si tiene premuto un secondo (si riempie): niente passaggi per sbaglio.
function pulsanteTenuto(b, fa) {
  let timer = null;
  const lascia = () => {
    clearTimeout(timer);
    b.classList.remove('carica');
  };
  b.onpointerdown = () => {
    b.classList.add('carica');
    timer = setTimeout(() => {
      lascia();
      scattato(b);
      fa();
    }, 1000);
  };
  b.onpointerup = lascia;
  b.onpointerleave = lascia;
}
pulsanteTenuto($('passa-brano'), () => passaBrano());
pulsanteTenuto($('cambio'), () => avviaCambio());
$('cambio-durata').onclick = () => {
  cambioDurata = CAM.DURATE[(CAM.DURATE.indexOf(cambioDurata) + 1) % CAM.DURATE.length];
  $('cambio-durata').textContent = String(cambioDurata);
};

// Le scorciatoie valgono anche dentro l'editor: le prendo prima di lui.
// ⌘↵: nel LIVE (jam o livello in modifica) applica al prossimo ciclo, nel CUE prova in cuffia.
function invio() {
  if (vista === 'synth') return synth.provaInCuffia();
  if (pila.fuoco()) return pila.applica();
  return provaInCuffia();
}

// ⌘P due volte di fila (o il pulsante tenuto premuto): il paracadute non parte per sbaglio.
const DOPPIO_MS = 500;
let ultimoP = 0;
function paracaduteDoppio() {
  const ora = performance.now();
  if (ora - ultimoP < DOPPIO_MS) {
    ultimoP = 0;
    // il gatto si anima come col clic (si riempie di verde), anche se la tastiera parte subito
    const b = $('paracadute');
    b.classList.add('carica');
    setTimeout(() => b.classList.remove('carica'), 1000);
    return lanciaParacadute();
  }
  ultimoP = ora;
}

// --- le due viste: LIVE (CUE e LIVE) e SYNTH ---
// Il SYNTH sta sopra la postazione, che resta viva sotto (il live non si ferma mai) ma inerte. La cuffia è la stessa del CUE:
// nel SYNTH ascolta a volume prudente (la preview) e il limiter della cuffia protegge le orecchie.
const VOLUME_CUFFIA_SYNTH = 0.5;
let vista = 'live';

const synth = new VistaSynth($('vista-synth'), {
  suona: async (codice, nome) => {
    if (inTest) return null;
    provaCorrente = null; // il SYNTH non sente il fader di nessun CH
    cuffia.manda({ tipo: 'guadagno-prova', volume: 1 });
    cuffia.manda({ tipo: 'volume-cuffia', volume: VOLUME_CUFFIA_SYNTH });
    if (cuffiaInPausa) pausaCuffia(false);
    const etichetta = { nome: `synth · ${nome}`, provenienza: 'synth' };
    // se il codice ha un errore il motore tiene il suono di prima: anche qui resta quello di prima
    const errore = await cuffia.valuta(codice, etichetta);
    if (!errore) {
      pezzoCuffia = { codice, etichetta, da: performance.now() };
      dovaCuffia = null;
    }
    return errore;
  },
  nota: (m) => cuffia.manda({ tipo: 'synth-nota', ...m }),
  cicloSec: () => (mappa?.cps ? 1 / mappa.cps : 2), // quanto dura un ciclo: lo specchietto muove gli LFO a tempo col live
  casse: (on) => cuffia.manda({ tipo: 'casse', on }), // il suono del SYNTH sulle casse invece che in cuffia (solo il motore cuffia cambia uscita)
  colpo: (codice, vel) => cuffia.manda({ tipo: 'drum-colpo', codice, vel }), // un colpo di batteria (i pad dell'X-Touch)
  click: (accento) => cuffia.manda({ tipo: 'synth-click', accento }),
  fermaNote: () => cuffia.manda({ tipo: 'synth-ferma-note' }),
  suonoTasti: async (codice) => (await cuffia.richiesta({ tipo: 'synth-suono', codice })).errore ?? null,
  ferma: () => fermaCuffia(),
  ciclo: () => (mappa ? cicloDi(mappa, performance.timeOrigin + performance.now()) : null),
  suonaOra: () => pezzoCuffia?.etichetta?.provenienza === 'synth',
  destinazioni: () => [
    { id: 'attivo', nome: it.synth.destinazioni.attivo, ok: !!cue.slot.attivo },
    { id: 'prossimo', nome: it.synth.destinazioni.prossimo, ok: !!cue.slot.prossimo },
    { id: 'kit', nome: it.synth.destinazioni.kit, ok: !!serata.kit },
  ],
  mandaCue: (dove, nome, testo, categoria) => (dove === 'kit' ? serata.aggiungiClipKit(nome, testo, categoria) : cue.aggiungiClip(dove, nome, testo, categoria)),
  destinazioniBeat: () => [
    { id: 'beat-attivo', nome: it.drum.destinazioniBeat.attivo, ok: !!cue.slot.attivo },
    { id: 'beat-prossimo', nome: it.drum.destinazioniBeat.prossimo, ok: !!cue.slot.prossimo },
  ],
  mandaBeat: (dove, nome, testo) => cue.aggiungiScena(dove, nome, testo),
  aggiorna: (origine, testo) => (origine.kit ? serata.aggiornaClipKit(origine.nome, testo) : cue.aggiornaClip(origine, testo)),
  salva: (contenuto) => window.cutx.salvaPreferenze({ synthUltimo: contenuto }),
  // la scheda DRUM: quali suoni ci sono nello stash, e dove salva la sua ultima griglia
  suoniStash: () => suoni,
  salvaDrum: (contenuto) => window.cutx.salvaPreferenze({ drumUltimo: contenuto }),
});

// «apri nel synth» sulla card di una clip fatta dal synth: il pannello riparte da quella clip.
// origine: da dove viene la clip ({ brano, nome } nel CUE, { kit: true, nome } nel kit), o null (un livello scratch): serve a «aggiorna».
function apriNelSynth(codice, nome, origine = null) {
  const tipo = tipoApribile(codice);
  if (tipo === 'drum') {
    const errore = synth.apriDrum(codice, nome, origine);
    if (errore) return cue.avviso(errore);
    return mostraVista('synth');
  }
  const libera = tipo === 'libera';
  const stato = tipo === 'mano' || libera ? leggiCodiceSynth(codice).stato : leggiRigaSynth(codice);
  if (!tipo || !stato) return cue.avviso(it.synth.msg.apriNonSynth);
  // codice libero: il pannello non lo riscrive uguale, quindi senza origine (niente «aggiorna», solo → CUE come clip nuova)
  synth.apri({ ...stato, anteprima: 'clip' }, nome, libera ? null : origine, tipo !== 'synth', libera);
  mostraVista('synth');
}

function mostraVista(v) {
  if (v === vista) return;
  vista = v;
  const insynth = v === 'synth';
  document.body.dataset.vista = v;
  $('vista-synth').hidden = !insynth;
  for (const el of document.querySelector('.postazione').children) if (el.id !== 'vista-synth') el.inert = insynth;
  $('vista-live').classList.toggle('on', !insynth);
  $('vista-synth-btn').classList.toggle('on', insynth);
  document.activeElement?.blur?.();
  if (insynth) cuffia.manda({ tipo: 'volume-cuffia', volume: VOLUME_CUFFIA_SYNTH });
  else {
    synth.fermaAnteprima(); // uscendo dal SYNTH la prova si ferma; il volume della cuffia torna intero
    cuffia.manda({ tipo: 'volume-cuffia', volume: 1 });
  }
  synth.attiva(insynth);
  synth.aggiorna();
}
// la tastiera del Mac suona il synth (A S D F G H J K, W E T Y U, Z/X per l'ottava) quando la vista è SYNTH e non si sta scrivendo
window.addEventListener('keydown', (e) => {
  if (vista === 'synth' && !dialogoAperto() && !imp.catturando && synth.tastoGiu(e)) e.preventDefault();
});
window.addEventListener('keyup', (e) => {
  if (vista === 'synth' && !dialogoAperto() && !imp.catturando && synth.tastoSu(e)) e.preventDefault();
});
window.addEventListener('blur', () => synth.fermaNote());
// ⌘X ⌘C ⌘V ⌘A dal menu: il pianoroll in primo piano li tiene, altrove sono i comandi normali (campi di testo, editor)
window.cutx.suModifica((azione) => {
  if (vista === 'synth' && synth.roll.inPrimoPiano()) synth.roll.modifica(azione);
  else window.cutx.modificaNativa(azione);
});
$('vista-live').onclick = () => mostraVista('live');
$('vista-synth-btn').onclick = () => mostraVista('synth');

// Cosa fa ogni azione (i tasti sono in scorciatoie.js e nelle preferenze: si cambiano nelle impostazioni).
const FA = {
  provaCuffia: invio,
  goLive: () => (vista === 'synth' ? null : goLive()),
  togli: () => togliLivello(),
  // nel SYNTH (pianoroll) le cifre non toccano il live: lì «entra tra» non si vede, e cambiarlo per sbaglio ritarderebbe il prossimo go live
  entra1: () => vista !== 'synth' && scegliEntraTra(1),
  entra2: () => vista !== 'synth' && scegliEntraTra(2),
  entra4: () => vista !== 'synth' && scegliEntraTra(4),
  entra8: () => vista !== 'synth' && scegliEntraTra(8),
  // muto del livello n: la cifra arriva dal tasto premuto
  muto: (n) => {
    const l = pila.attivi()[n - 1];
    if (l) {
      registraMuto(l.id, !l.muto);
      live.manda({ tipo: 'livello', livello: l.id, muto: 'inverti' });
    }
  },
  // scelta del livello n (stesso ordine del muto): a lui vanno le code da sole. Resta finché non ne scelgo un altro o premo esc
  selezionaLivello: (n) => {
    const l = pila.attivi()[n - 1];
    if (l) pila.seleziona(l.id);
  },
  fermaTutto,
  cuffiaOnOff: () => cuffiaOnOff(),
  cuffiaPausa: () => pausaCuffia(),
  annullaSet: () => (vista === 'synth' ? synth.annulla() : annullaSet('annulla')),
  rifaiSet: () => (vista === 'synth' ? synth.rifai() : annullaSet('rifai')),
  vistaLive: () => mostraVista('live'),
  vistaSynth: () => mostraVista('synth'),
  // dal CUE al LIVE (il jam) e ritorno
  cambiaLinguetta: () => {
    cue.cambiaLinguetta();
  },
  passaBrano: passaDoppio,
  segna: () => {
    if (!moviola.segna()) cue.avviso(it.moviola.spenta);
  },
  passaCueLive: () => (document.activeElement?.closest?.('.live') ? cue.focus() : pila.focusJam()),
  help: helpOnOff,
  esci: () => {
    if (importa.aperto) importa.chiudi();
    else if (!$('impostazioni').hidden) impostazioni(false);
    else if (vista === 'synth' && synth.roll.passi) synth.roll.passiAttiva(false); // esc: esce dalla scrittura a passi
    else if (!pila.annulla()) {
      if (pila.selezionato !== null) pila.seleziona(null); // esc toglie la scelta del livello
      else document.activeElement?.blur();
    }
  },
  impostazioni: () => impostazioni(),
  salva: () => cue.salva(),
  salvaLive: () => salvaLiveComeBrano(),
  aggiungiSezione: () => cue.aggiungiSezione(),
  fraseDaCapo,
  paracadute: paracaduteDoppio,
  cimiceGiu: () => cambiaLivelloCimice(-1),
  cimiceSu: () => cambiaLivelloCimice(1),
  fermaDispetti: () => { hack.ferma(cicloAdesso(), 'tasto'); dispetti.fermaTutti(cicloAdesso(), 'tasto'); cue.avviso('dispetti fermati'); },
  hack: hackDoppio,
  uscitaIntera: () => window.cutx.uscitaSchermoIntero(),
  mani: () => alternaMani(),
  maniModo: () => cambiaModoMani(),
  sfondo: () => window.cutx.salvaPreferenze({ sfondoProiettore: modoDopo(modoValido(preferenze.sfondoProiettore)) }),
};

// Le scorciatoie valgono anche dentro l'editor (le prendo prima di lui), tranne quelle che scrivono
// un carattere: ⌥5 è ~ sulla tastiera italiana, e 1 2 4 8 sono numeri.
window.addEventListener(
  'keydown',
  (e) => {
    const scrivendo = e.target.closest?.('.cm-editor, input, select, textarea');
    // la MOVIOLA: le scorciatoie e i tasti nominati, non ogni lettera che scrivo in un editor
    if (moviola.acceso && !e.repeat && !(scrivendo && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1)) {
      const combo = comboDa(e);
      if (combo) moviola.scrivi('tastiera', 'tasto', { combo });
    }
    if (dialogoAperto() || imp.catturando) return; // i dialoghi e la scelta di un tasto se li gestiscono da soli
    const mappa = effettive(preferenze.scorciatoie);
    for (const a of AZIONI) {
      const r = corrisponde(e, a, mappa[a.id]);
      if (!r) continue;
      if (schermataProj.visibile && !SEMPRE_DEL_LIVE.has(a.id)) continue; // sulla schermata dei PROJ restano solo i tasti che proteggono il live
      if (scrivendo && (a.soloFuori || scriveTesto(mappa[a.id]))) continue;
      e.preventDefault();
      e.stopPropagation();
      FA[a.id](r);
      return;
    }
  },
  true,
);

// --- stash: lo leggono anche i motori, da soli ---

async function salva(modifiche) {
  Object.assign(config, modifiche);
  if (haStash) await window.cutx.salvaConfig(modifiche);
}

// Lo stash è su un SSD che non c'è (non ancora collegato, o scollegato): un avviso chiaro in cima, mai una schermata vuota senza
// spiegazioni. CUTX riguarda ogni pochi secondi: appena il disco torna riprende da solo (e lo dice ai motori, per i suoni).
let stashMancante = false;
let stashInCopia = false; // l'SSD non c'è e si lavora sulla copia dello stash sul Mac
function mostraAvvisoStash(stato) {
  const mancante = !!stato.percorso && !!stato.mancante;
  const inCopia = !!stato.percorso && !!stato.copiaAttiva;
  const era = stashMancante || stashInCopia;
  stashMancante = mancante;
  stashInCopia = inCopia;
  $('avviso-stash').hidden = !mancante && !inCopia;
  if (mancante) {
    const nome = stato.percorso.split('/').filter(Boolean).pop();
    $('avviso-stash-testo').textContent = `Lo stash «${nome}» non è collegato (${stato.percorso}). Attacca il disco: CUTX lo ritrova da solo. Finché manca non ci sono suoni né brani.${stato.copia ? ' (C\'è una copia sul Mac: attivala in Impostazioni → stash.)' : ''}`;
    if (!era) window.cutx.logEvento('avviso', 'stash', `non collegato: ${stato.percorso}`);
  } else if (inCopia) {
    $('avviso-stash-testo').textContent = `L'SSD non c'è: stai usando la COPIA dello stash sul Mac. Quello che salvi resta nella copia, non sull'SSD. Appena il disco torna CUTX torna da solo allo stash vero.`;
    if (!era) window.cutx.logEvento('avviso', 'stash', `SSD assente: uso la copia sul Mac`);
  } else if (era) {
    cue.avviso(`stash «${config.nome ?? ''}» ritrovato`);
    window.cutx.logEvento('info', 'stash', 'ritrovato');
    window.cutx.rileggiStash(); // i motori ricaricano i suoni
  }
}
// Ogni 3 secondi: se lo stash manca si guarda se è tornato; se c'è, si guarda (con un controllo leggero) se è sparito mentre si suona.
setInterval(async () => {
  if (!percorsoStash) return;
  if (!stashMancante && !stashInCopia) {
    const p = await window.cutx.presenzaStash();
    if (!p.mancante && !p.inCopia) return;
  }
  apriStash(await window.cutx.stash());
}, 3000);

let percorsoStash = null;
let controllerPronto = false; // il controller si costruisce più in basso: finché non c'è, i colpi non si caricano
async function apriStash(stato) {
  if (stato.percorso !== percorsoStash) cronologia.svuota(); // un altro stash: la storia di prima non vale più
  percorsoStash = stato.percorso;
  haStash = !!stato.config;
  if (controllerPronto) caricaColpi();
  suoni = {};
  if (!stato.percorso) {
    $('stash-nome').textContent = 'nessuno';
    $('stash-dove').textContent = 'scegli';
  } else if (stato.mancante) {
    $('stash-nome').textContent = 'manca';
    $('stash-dove').textContent = 'attacca il disco';
  } else {
    config = { uscite: {}, offsetCuffiaMs: 0, ...stato.config };
    suoni = stato.suoni;
    $('stash-nome').textContent = config.nome;
    $('stash-dove').textContent = stato.copiaAttiva ? 'copia' : stato.percorso.startsWith('/Volumes/') ? 'ssd' : 'mac';
  }
  $('stash').title = stato.percorso ?? 'Scegli lo stash';
  mostraAvvisoStash(stato);
  const nomi = Object.keys(suoni).filter((k) => k !== '_base');
  $('suoni').textContent = nomi.length
    ? nomi.map((n) => `${n} (${suoni[n].length})`).join(' · ')
    : 'nessun suono: metti dei WAV in suoni/<nome>/';
  $('offset-cuffia').value = config.offsetCuffiaMs ?? 0;
  // il PROJ: riaperto da solo (impostazione, o l'interfaccia è ripartita) oppure si sceglie dalla schermata
  const avvio = haStash ? await window.cutx.proj.avvio() : { schermata: false, proj: null };
  mostraProj(avvio.proj);
  await caricaCanali();
  await aggiornaLibreria();
  await caricaSerata(stato);
  await aggiornaElenchi();
  if (avvio.schermata && !schermataProj.visibile) await schermataProj.mostra({ ultimo: avvio.proj?.ultimo });
  else if (!haStash) schermataProj.chiudi();
}

// --- i CANALI (gli 8 CH del LIVE, canali.json nella radice dello stash: una mappa sola per tutti i PROJ) ---

let canaliConfig = canaliPredefiniti();
const statoCanali = new StatoCanali(canaliConfig); // la verità sta nel motore: lo stato si risincronizza dai livelli (sincronizza)
let griglia = null;
let canaliErrori = [];
const liveAcceso = () => livelliLive.some((l) => l.a === null);
function usaCanali(config, errori = []) {
  scordaRigheCH(null); // un'altra mappa dei CH: le righe delle manopole erano di un altro canale
  canaliConfig = config;
  statoCanali.impostaCANALI(config);
  canaliErrori = errori;
  cue.ordineCh = ordineCue(config);
  if (cue.modo === 'brano') cue.mostraBrano?.(false);
  paginaCanali?.disegna();
}
async function caricaCanali() {
  const testo = haStash ? await window.cutx.leggiCanali().catch(() => null) : null;
  const { config, errori } = leggiCanali(testo);
  usaCanali(config, errori);
  if (errori.length) window.cutx.logEvento('avviso', 'canali', errori[0]);
}
async function salvaCanali(config) {
  usaCanali(config);
  await window.cutx.scriviCanali(JSON.stringify(config, null, 2) + '\n').catch((e) => cue.avviso(String(e.message ?? e)));
}
async function ripristinaCanali() {
  await salvaCanali(canaliPredefiniti()); // scrivo le predefinite (non cancello: un canali.json vecchio di un PROJ tornerebbe come mappa iniziale)
}
let paginaCanali = null;

// La griglia dei CANALI: legge lo stato e manda intenzioni; le «azioni» le esegue chi parla col motore.
// Un livello live senza CH (ripristinato, partito da altre vie) conta come FREE: la griglia lo vede e il fader lo comanda. Fuori dai CH: i colpi del controller e il paracadute.
const chDelLivello = (l) => chDelLivelloPuro(canaliConfig, l);
const livelliDelCH = (i) => livelliLive.filter((l) => chDelLivello(l) === i && l.a === null);
// Le intenzioni dello stato → il motore. GO e OUT di una mossa sola (R, o PLAY che ne ha molte) partono INSIEME: prima preparo tutti i pezzi,
// poi un solo messaggio al motore con un solo ciclo d'arrivo, e «entra tra» torna a 1 una volta sola, alla fine.
async function eseguiCanali(effetti) {
  const entrate = [];
  const uscite = [];
  for (const e of effetti) {
    if (e.tipo === 'avviso') cue.avviso(e.testo);
    else if (e.tipo === 'ch') {
      live.manda({ tipo: 'ch', ch: e.ch, volume: e.volume, pos: e.pos, muto: e.muto }); // volume e muto del CH al live
      const g = provaDaEffettoCh(e, provaCorrente); // la cuffia segue solo il volume del CH (non il muto) e solo se sta provando una sua clip
      if (g !== null) cuffia.manda({ tipo: 'guadagno-prova', volume: g });
    }
    else if (e.tipo === 'cuffia') {
      const pezzo = cue.pezzoAlt(e.alt);
      if (pezzo.errore) {
        statoCanali.cuffiaCh = null;
        cue.avviso(pezzo.errore);
        continue;
      }
      const altri = (e.insieme ?? []).filter((a) => a.id !== e.alt.id).map((a) => cue.pezzoAlt(a)).filter((x) => !x.errore); // gli altri S tenuti: suonano insieme
      if (!inTest) provaPezzo(pezzo, altri); // la cuffia va a tempo col live, come il tasto «cuffia» di una card
    } else if (e.tipo === 'cuffia-stop') {
      fermaCuffia(); // l'S rilasciato: come ogni altro stop (il pezzo non va ridato alla cuffia se rinasce)
    } else if (e.tipo === 'go') {
      const pezzo = cue.pezzoAlt(e.alt);
      if (pezzo.errore) {
        statoCanali.canali[e.ch].attesa = null;
        cue.avviso(pezzo.errore);
        continue;
      }
      const prep = preparaLive({ ...pezzo, ch: e.ch });
      if (!prep.msg) statoCanali.canali[e.ch].attesa = null;
      else entrate.push({ e, prep });
    } else if (e.tipo === 'anticipa') {
      live.richiesta({ tipo: 'anticipa-drop', ch: e.ch });
    } else if (e.tipo === 'annulla') {
      if (e.auto) continue; // il drop automatico non è ancora un livello: lo annulla chi entra o esce al suo posto
      const ciclo = cicloAdesso();
      if (e.quale === 'out') {
        // l'uscita in attesa: il livello che stava uscendo torna a suonare (anche senza dissolvenza)
        for (const l of livelliLive.filter((x) => chDelLivello(x) === e.ch && x.da <= ciclo && x.a !== null && x.a > ciclo)) live.manda({ tipo: 'riprendi', livello: l.id });
      } else {
        for (const l of livelliDelCH(e.ch).filter((x) => x.da > ciclo)) live.manda({ tipo: 'togli', livello: l.id, dissolvenza: dissolvenza(0) });
        if (e.ch === chDellaBeat(canaliConfig)) passaggio = null; // un passaggio annullato: nel motore se ne vanno anche la rampa e la transizione
      }
    } else if (e.tipo === 'out-subito') {
      for (const l of livelliDelCH(e.ch).filter((x) => x.da <= cicloAdesso())) live.manda({ tipo: 'togli', livello: l.id, subito: true, dissolvenza: dissolvenza(0) });
    } else if (e.tipo === 'out') {
      // tutto quello che suona in quel CH (in FREE ce ne possono essere più d'uno)
      for (const l of livelliDelCH(e.ch).filter((x) => x.da <= cicloAdesso())) uscite.push({ livello: l.id, dissolvenza: dissolvenza(preferenze.dissolvenzaUscita ?? 0) });
    }
  }
  if (entrate.length || uscite.length) {
    const r = await live.richiesta({ tipo: 'gruppo', cicli: entraTra, entrate: entrate.map((x) => x.prep.msg), uscite });
    entrate.forEach(({ e, prep }, k) => {
      const ri = r.errore ? { errore: r.errore } : r.risposte[k];
      if (ri.errore) statoCanali.canali[e.ch].attesa = null;
      else cue.dopoGoLive();
      finisciLive(prep, ri);
    });
    entraTraUsato(); // «entra tra» vale per una sola mossa, GO e OUT uguali
  }
  aggiornaCanali();
}
// Il prossimo brano nell'ordine del set (senza quello che suona); senza set, nell'ordine della libreria. Lo apre in PROSSIMO senza rubare il fuoco.
async function cueBranoVerso(verso) {
  const base = cue.slot.prossimo?.file ?? cue.slot.attivo?.file ?? null;
  let file = null;
  if (serata.set && serata.primo()) {
    file = serata.vicino(base, verso);
    if (file && file === cue.slot.attivo?.file) file = serata.vicino(file, verso);
    if (file && !libreria.some((b) => b.file === file)) file = null;
  } else {
    const i = libreria.findIndex((b) => b.file === base);
    const j = i < 0 ? (verso > 0 ? 0 : libreria.length - 1) : i + verso;
    file = j >= 0 && j < libreria.length && j !== i ? libreria[j].file : null;
  }
  if (!file) return null;
  await cue.apri(file, 'prossimo', { fuoco: false, forza: true });
  return cue.slot.prossimo?.file === file ? libreria.find((b) => b.file === file)?.nome ?? file : null;
}

// STOP breve del nano: annulla tutto quello che non è ancora cominciato (GO e OUT dei CH, da qualunque parte siano partiti, il cambio scena e il passaggio
// in attesa, con la sua rampa di tempo). Lo decide il motore, in un colpo solo: sa da quando parte ogni entrata e ogni sfumata, e quello che è già
// cominciato (una transizione partita) va avanti.
async function stopNano() {
  // con un drop in arrivo STOP trattiene solo lui: resta armato in NEXT, e il resto non si tocca
  if (!inTest && livelliLive.some((l) => l.a === null && (l.poi || (l.auto && l.da > cicloAdesso())))) {
    const { tenuti = [] } = await live.richiesta({ tipo: 'tieni-drop' });
    for (const t of tenuti) {
      if (statoCanali.canali[t.ch]?.attesa?.auto) statoCanali.canali[t.ch].attesa = null;
      if (statoCanali.scelta(t.ch) !== idScena(t.base, t.indice)) statoCanali.alternaId(idScena(t.base, t.indice));
    }
    if (tenuti.length) {
      cue.avviso(it.nano.dropTrattenuto);
      return aggiornaCanali();
    }
  }
  const avevaScelte = statoCanali.canali.some((c) => c.scelte.size > 0);
  const avevaAttese = statoCanali.annullaTutte().length > 0 || avevaScelte || !!passaggio;
  passaggio = null;
  if (inTest) return;
  const r = await live.richiesta({ tipo: 'annulla-attese' });
  if (r.errore) cue.avviso(`stop: ${r.errore}`);
  else cue.avviso(avevaAttese || r.annullati > 0 ? it.nano.stop : it.nano.stopNiente);
  aggiornaCanali();
}
// Una scritta grande, a schermo, per un attimo (CYCLE del nano).
let grandeTimer = null;
function mostraGrande(testo) {
  const e = $('grande-nano');
  e.textContent = testo;
  e.classList.add('visibile');
  clearTimeout(grandeTimer);
  grandeTimer = setTimeout(() => e.classList.remove('visibile'), 1200);
}
const nomeBranoCanali = (b) => (b ? B.testa(b.modello).brano || b.file.replace(/\.cutx$/, '') : null);
function impostaBranoCanali() {
  statoCanali.tieniBrani([nomeBranoCanali(cue.slot.attivo), nomeBranoCanali(cue.slot.prossimo)]);
  statoCanali.impostaBrano(cue.modo === 'brano' && cue.brano ? { nome: cue.nomeBrano, bpm: B.bpmDelBrano(cue.brano.modello), beat: cue.brano.modello.beat, sezioni: cue.brano.modello.sezioni } : null);
}
// Il CUE e la griglia dicono la stessa cosa: sulle card compaiono LIVE e NEXT, e quello che scelgo in un posto lo ritrovo nell'altro.
let strisciaEffetti = null;
const muteDelCanale = (l) => !!statoCanali.canali[chDelLivello(l)]?.mute;
function aggiornaCanali() {
  if (!griglia) return;
  impostaBranoCanali();
  statoCanali.sincronizza(livelliLive.map((l) => ({ ...l, ch: chDelLivello(l) })), cicloAdesso());
  const vista = statoCanali.vista();
  // gli effetti di ogni canale, scritti come codice (la coda dei livelli che suonano lì, più il volume se non è al massimo)
  const effetti = vista.map((v) => livelliLive.filter((l) => l.a === null && chDelLivello(l) === v.indice).flatMap((l) => righeVisibili(l.coda, l.volume)));
  griglia.aggiorna(vista, mappa ? cicloAdesso() : null, doveEntra(), canaleInMano(), effetti, statoCambio());
  {
    // la fila di manopole: gli effetti del canale in mano (se nessuno è in mano, il primo che suona, altrimenti spenta)
    const inMano = canaleInMano();
    const ch = inMano ?? vista.find((v) => v.suona)?.indice ?? null;
    const dalLivello = ch === null ? [] : livelliLive.filter((l) => l.a === null && chDelLivello(l) === ch).flatMap((l) => l.coda ?? []);
    const coda = ch === null ? [] : [...(righeManiCH.get(ch)?.values() ?? []), ...dalLivello]; // le manopole del canale, poi la coda di ciò che suona (l'ultima riga vince)
    (strisciaEffetti ??= new StrisciaEffetti($('effetti-striscia'))).aggiorna(coda, ch === null ? 1 : vista[ch]?.fader?.valore, ch === null ? null : `${ch + 1} ${vista[ch]?.nome ?? ''}`);
  }
  pila.muteCanale = muteDelCanale;
  pila.segnaMuteCanali(); // la «m» delle card segue il mute del canale
  nano.mostra(vista, { cycle: entraTra !== ENTRA_TRA_BASE, rec: !!synth.rec, stop: paracaduteAperto });
  cue.mostraVolumiCh(vista);
  cue.segnaNext(new Set(vista.filter((v) => v.armato && v.next).map((v) => v.next.id)), new Set(vista.filter((v) => v.suona).map((v) => v.suona.id)));
}
// Una clip armata, in attesa di entrare, si può ancora cambiare a mano: se scrivo nel CUE il suo testo, entra la versione nuova,
// nello stesso momento di quella di prima (la vecchia in attesa viene sostituita; quello che suona non si tocca).
const inAttesa = new Map(); // CH → { testo, msg, da }: quello che sta aspettando, e come rimandarlo
let rimandando = false;
async function seguiModificheInAttesa() {
  if (rimandando || !live.viva) return;
  const ciclo = cicloAdesso();
  for (let ch = 0; ch < canaliConfig.length; ch++) {
    const a = statoCanali.canali[ch]?.attesa;
    const pendente = livelliDelCH(ch).find((x) => x.da > ciclo);
    const noto = inAttesa.get(ch);
    if (!a || a.tipo !== 'go' || a.auto || a.alt?.tipo !== 'clip' || (!pendente && !(noto && noto.da > ciclo))) {
      inAttesa.delete(ch);
      continue;
    }
    // una clip del brano, oppure lo scratch (il testo libero del CUE) che aspetta in CH8
    const nome = pendente?.nome ?? noto?.nome;
    const pezzo = a.alt.brano ? cue.pezzoAlt(a.alt) : cue.modo === 'libero' ? { ...cue.pezzo(), nome } : { errore: 'scratch non in vista' };
    if (pezzo.errore) continue; // un testo sbagliato non sostituisce quello che aspetta
    const prep = preparaLive({ ...pezzo, ch });
    if (!prep.msg) continue;
    const msg = { ...prep.msg, nome, cicli: 1, alle: pendente?.da ?? noto.da };
    if (!noto) {
      inAttesa.set(ch, { testo: pezzo.codice, msg, da: pendente.da, nome });
      continue;
    }
    if (noto.testo === pezzo.codice) continue;
    rimandando = true;
    try {
      const r = await live.richiesta(msg);
      if (r.errore) await live.richiesta(noto.msg); // il testo nuovo non è valido (e il motore butta anche l'attesa): rimetto quello di prima
      else inAttesa.set(ch, { testo: pezzo.codice, msg, da: msg.alle, nome });
    } finally {
      rimandando = false;
    }
  }
}
setInterval(seguiModificheInAttesa, 400);
// Una scelta fatta con la griglia o con la manopola: aggiorno e porto il CUE sulla clip scelta (se non sto scrivendo).
// Il CH «in mano» (FOCUS): uno solo per X-Touch, nano e schermo. Solo con l'X-Touch MANI attivo e non in pagina B (lì le manopole vanno su tutto).
function canaleInMano() {
  return maniAttiva(controllerMidi) && controllerMidi.pagina !== 'B' ? controllerMidi.focusCH : null;
}
function mettiInMano(ch) {
  if (canaleInMano() === null || !impostaFocus(controllerMidi, ch)) return;
  aggiornaCanali();
}
function scegliCanale(ch, fa) {
  mettiInMano(ch); // lavoro su questo canale: va anche in FOCUS
  impostaBranoCanali();
  const prima = statoCanali.next(ch)?.id;
  const dopo = fa()?.id;
  if (dopo && dopo !== prima) cue.portaIn(dopo);
  eseguiCanali(statoCanali.seguiCuffia(ch)); // con S acceso la cuffia segue NEXT
}

// --- i PROJ ---

let projAperto = null; // { numero, sottotitolo, … } o null
let projUltimo = null;
const projDelLivello = new Map(); // nome del livello live → numero del PROJ da cui è partito
const projInLive = () => new Set(pila.livelli.map((l) => projDelLivello.get(l.nome)).filter(Boolean));
const SEMPRE_DEL_LIVE = new Set(['paracadute', 'fermaTutto', 'togli', 'muto', 'fermaDispetti', 'hack', 'cimiceGiu', 'cimiceSu']);
function mostraProj(info) {
  projAperto = info?.aperto ?? null;
  projUltimo = info?.ultimo ?? null;
  $('proj-nome').textContent = etichettaProj(projAperto);
  $('proj').disabled = !haStash;
}
// Un altro PROJ: libreria, set e kit nuovi. A live fermo il CUE si svuota; col live che suona (confermato) il CUE resta com'è.
async function cambiatoProj(info) {
  mostraProj(info);
  statoCanali.sganciaTutti(); // un PROJ nuovo: i fader fisici si riagganciano
  if (!pila.livelli.length && !cue.slot.attivo?.sporco && !cue.slot.prossimo?.sporco) {
    cue.slot = { attivo: null, prossimo: null };
    cue.mostraLinguette();
    cue.mostraBrano?.(true);
  }
  await aggiornaLibreria();
  await caricaCanali();
  await caricaSerata({ percorso: percorsoStash });
  window.cutx.logEvento('info', 'proj', `aperto ${etichettaProj(projAperto)}`);
}
const schermataProj = new SchermataProj({
  elenco: () => window.cutx.proj.elenco(),
  apri: async (n) => cambiatoProj(await window.cutx.proj.apri(n)),
  nuovo: async (sottotitolo) => {
    const info = await window.cutx.proj.nuovo(sottotitolo);
    await cambiatoProj(info);
    return info;
  },
  rinomina: async (n, sottotitolo) => mostraProj(await window.cutx.proj.rinomina(n, sottotitolo)),
  liveSuona: () => pila.livelli.length > 0,
  projInLive,
});
$('proj').onclick = () => haStash && schermataProj.mostra({ aperto: projAperto?.numero ?? null, ultimo: projUltimo });

// --- impostazioni e help ---

let suoniVista = null; // creato dopo l'avvio dello stash
const imp = new Impostazioni({
  preferenze: () => preferenze,
  salvaPreferenze: (m) => window.cutx.salvaPreferenze(m),
  config: () => config,
  salvaConfig: (m) => salva(m),
  moviolaApriCartella: () => window.cutx.apriCartellaMoviola(),
  moviolaScegliTasto: (fine) => controllerMidi.scegliTastoSegna(fine),
  moviolaAnnullaScelta: () => controllerMidi.annullaScelta(),
  moviolaPosto: (nota) => controllerMidi.postoDelTasto(nota),
  percorsoStash: () => $('stash').title === 'Scegli lo stash' ? null : $('stash').title,
  scegliStash: async () => apriStash(await window.cutx.scegliStash()),
  provaInCuffia: (codice) => (inTest ? null : (dovaCuffia = null, manda(cuffia, codice, { nome: 'paracadute', provenienza: 'impostazioni' }))),
  codiceParacaduteBase: PARACADUTE,
});
const aiuto = new Aiuto({
  riquadro: $('riquadro-help'),
  combo: (azione) => effettive(preferenze.scorciatoie)[azione],
});

// La durata di un suono dello stash: dall'intestazione se è un WAV, altrimenti decodificandolo (quasi sempre piccoli: mp3, ogg…).
const durate = new Map();
async function durataSuono(rel) {
  if (durate.has(rel)) return durate.get(rel);
  let d = await window.cutx.durataSuono(rel);
  if (d === null) {
    try {
      const r = await fetch(`cutx://app/stash/suoni/${rel}`);
      d = (await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await r.arrayBuffer())).duration;
    } catch {
      d = null;
    }
  }
  durate.set(rel, d);
  return d;
}

// --- importazione da Ableton ---

const importa = new Importa({
  // ▶: la cuffia, mai le casse
  provaInCuffia: (codice, chiave, anteprima) => {
    if (inTest) return;
    dovaCuffia = null;
    return manda(cuffia, codice, { nome: chiave, provenienza: 'ableton', anteprima });
  },
  ferma: () => {
    pezzoCuffia = null;
    fermaMotoreCuffia();
  },
  // finché non finisce da sola: il motore svuota il suo codice, e qui il tasto torna ▶ (1,5 s di tolleranza per la partenza)
  inAscolto: (chiave) =>
    cuffia.viva && pezzoCuffia?.etichetta?.provenienza === 'ableton' && pezzoCuffia.etichetta.nome === chiave && (performance.now() - pezzoCuffia.da < 1500 || !!cuffia.stato?.codice),
  registraSuoni: (mappa) => cuffia.manda({ tipo: 'suoni-extra', mappa }),
  avviso: (testo) => cue.avviso(testo),
  // Scrive il brano nella libreria, copia i suoni nello stash e lo apre nel CUE in modalità brano.
  importa: async (risultato) => {
    if (!haStash) {
      cue.avviso('nessuno stash: sceglilo nella barra in alto');
      return false;
    }
    const richiesta = { file: B.nomeFile(risultato.titolo), testo: risultato.testo, suoni: risultato.suoni.map((s) => ({ nome: s.nome, percorso: s.percorso, ritaglio: s.ritaglio })) };
    let r = await window.cutx.importaAbleton(richiesta);
    if (r.esiste) {
      if (!(await conferma({ titolo: 'importa da ableton', testo: `${r.file} esiste già nella libreria. Lo sovrascrivo?`, si: 'sovrascrivi' }))) return false;
      r = await window.cutx.importaAbleton({ ...richiesta, sovrascrivi: true });
    }
    if (r.errore) {
      cue.avviso(`importazione non riuscita: ${r.errore}`, { persistente: true });
      return false;
    }
    await apriStash(await window.cutx.stash()); // suoni e libreria nuovi
    await cue.apri(r.file);
    const pezzi = [`creato il brano «${risultato.titolo}»: ${risultato.sezioni} ${risultato.sezioni === 1 ? 'sezione' : 'sezioni'}, ${r.copiati.length} ${r.copiati.length === 1 ? 'suono copiato' : 'suoni copiati'}, aperto nel CUE`];
    if (r.ritagliati?.length) pezzi.push(`${r.ritagliati.length} ritagliati (−${Math.round(r.ritagliati.reduce((n, x) => n + x.prima - x.dopo, 0) / 1e5) / 10} MB)`);
    if (r.mancanti.length) pezzi.push(`${r.mancanti.length} file mancanti (le clip ci sono lo stesso)`);
    if (r.nonSupportati.length) pezzi.push(`${r.nonSupportati.length} file in un formato che CUTX non legge: esportali in WAV`);
    cue.avviso(pezzi.join(' · '), { persistente: r.mancanti.length > 0 || r.nonSupportati.length > 0 });
    return true;
  },
});

// --- browser: suoni, libreria, help ---

browser = new Browser(
  { elenco: $('elenco'), cerca: $('cerca'), schede: [...document.querySelectorAll('[data-scheda]')] },
  {
    suoni: () => suoni,
    haStash: () => haStash,
    libreria: () => libreria,
    branoAperto: () => cue.brano?.file ?? null,
    // ▶: lo sente solo la cuffia, mai le casse
    prova: (codice, chiave, anteprima) => {
      if (inTest) return;
      dovaCuffia = null;
      return manda(cuffia, codice, { nome: chiave, provenienza: 'browser', anteprima });
    },
    ferma: () => {
      pezzoCuffia = null;
      fermaMotoreCuffia();
    },
    // finché non finisce da sola (il motore svuota il suo codice): 1,5 s di tolleranza per la partenza
    inAscolto: (chiave) =>
      cuffia.viva && pezzoCuffia?.etichetta?.provenienza === 'browser' && pezzoCuffia.etichetta.nome === chiave && (performance.now() - pezzoCuffia.da < 1500 || !!cuffia.stato?.codice),
    durataSuono,
    inserisci: (testo) => cue.inserisci(testo),
    apriBrano: (file) => cue.apri(file),
    altriProj: () => altriProj,
    braniDi: (n) => window.cutx.libreria(n),
    clipDi: async (n, file) => B.leggi(await window.cutx.leggiBrano(file, n)).sezioni.map((x) => ({ nome: x.nome, info: x.info, corpo: x.corpo })),
    copiaBrano: (n, file) => copiaBranoDaProj(n, file),
    copiaClip: (n, brano, clip, dove) => copiaClipDaProj(n, brano, clip, dove),
    branoInCue: () => cue.modo === 'brano' && !!cue.brano,
    disegnaSet: (el, filtro) => serata.disegna(el, filtro),
    rileggiSet: () => serata.carica(),
    cartelleAbleton: () => preferenze.cartelleAbleton ?? [],
    progettiAbleton: () => window.cutx.progettiAbleton(),
    infoProgetto: (percorso) => window.cutx.infoAbleton(percorso),
    aggiungiCartellaAbleton: () => window.cutx.aggiungiCartellaAbleton(),
    apriProgetto: (progetto) => importa.apri(progetto),
  },
);
// --- il set e il kit ---

// La selezione col controller (manopola 1) scorre le voci del CUE (apertura, scene, clip): solo cose utili. Le clip del kit si scelgono col mouse.
// Ritorna il nome scelto, o null.
function spostaSelezione(delta) {
  const nCue = cue.vociControllo().length;
  if (!nCue) return null;
  const ora = cue.indiceControllo();
  const k = Math.max(0, Math.min(nCue - 1, (ora < 0 ? (delta > 0 ? -1 : nCue) : ora) + delta));
  serata.scegliKit(null); // una clip del kit scelta col mouse lascia il posto alla voce del CUE
  return cue.scegliControllo(k);
}
function posizioneSelezione() {
  return { indice: cue.indiceControllo(), totale: cue.vociControllo().length, nome: cue.nomeSezioneScelta() ?? '' };
}

const serata = new Serata({
  libreria: () => libreria,
  branoAttivo: () => cue.slot.attivo?.file ?? null,
  branoProssimo: () => cue.slot.prossimo?.file ?? null,
  // clic su un brano del set: se suona lo mostro, altrimenti lo apro come prossimo
  scegli: (file) => {
    if (cue.slot.attivo?.file === file) return cue.cambiaLinguetta('attivo');
    if (cue.slot.prossimo?.file === file) return cue.cambiaLinguetta('prossimo');
    return cue.apri(file, 'prossimo', { fuoco: false });
  },
  provaKit: (p) => provaInCuffia(p),
  liveKit: (p) => goLive(p),
  fermaTutto: () => fermaTutto(),
  avviso: (testo) => cue.avviso(testo),
  ridisegna: () => mostraBrowser(),
});
// Ho messo le mani sul CUE (clic o cursore): vale di nuovo quello che c'è nel CUE, non la clip del kit scelta col controller.
for (const evento of ['pointerdown', 'focusin']) $('carte').addEventListener(evento, () => serata.scelta !== null && serata.scegliKit(null), true);
let setAvviato = null; // lo stash per cui ho già aperto il brano che apre il set

// Dopo che un brano diventa l'attivo, il successivo del set diventa il prossimo (senza togliermi dalla linguetta in cui sto lavorando).
async function caricaProssimoDopo(file) {
  const dopo = serata.dopo(file);
  if (dopo && libreria.some((b) => b.file === dopo)) await cue.apri(dopo, 'prossimo', { fuoco: false, mostra: false });
}

// Ogni volta che si apre uno stash: rilegge set.cutx e kit.cutx e, se il CUE è vuoto, apre come prossimo il brano che apre il set.
async function caricaSerata(stato) {
  await serata.carica();
  mostraBrowser();
  const chiave = `${stato?.percorso}|${projAperto?.numero}`; // il brano che apre il set: una volta per stash e PROJ
  if (!stato?.percorso || !projAperto || setAvviato === chiave || cue.slot.attivo || cue.slot.prossimo) return;
  setAvviato = chiave;
  const primo = serata.primo();
  if (primo && libreria.some((b) => b.file === primo)) await cue.apri(primo, 'prossimo', { fuoco: false });
}

function scegliScheda(nome) {
  browser.vai(nome);
}
function mostraBrowser() {
  browser?.mostra();
}

async function aggiornaLibreria() {
  libreria = await window.cutx.libreria();
  altriProj = haStash ? (await window.cutx.proj.elenco()).filter((p) => p.numero !== projAperto?.numero) : [];
  mostraBrowser();
}
let altriProj = []; // i PROJ non aperti, per «altri PROJ» in libreria

// Da «altri PROJ»: un brano intero nella libreria del PROJ aperto, o una clip nel brano del CUE (o nel kit). Sempre con «// viene da…».
async function copiaBranoDaProj(n, file) {
  try {
    const r = await window.cutx.proj.copiaBrano(n, file);
    await aggiornaLibreria();
    cue.avviso(it.proj.copiato.replace('{file}', r.file));
  } catch (e) {
    cue.avviso(String(e.message ?? e));
  }
}
async function copiaClipDaProj(n, brano, clip, dove) {
  const viene = `// viene da PROJ ${String(n).padStart(2, '0')} · ${brano.nome}`;
  const corpo = [viene, ...clip.corpo.filter((r) => r !== viene)].join('\n');
  if (dove === 'brano' && cue.modo === 'brano' && cue.brano && !cue.aggiungiClip(cue.linguetta, clip.nome, corpo, clip.info ?? {})) return cue.avviso(it.proj.clipNelBrano.replace('{nome}', clip.nome));
  const kit = (await window.cutx.leggiKit().catch(() => null)) ?? '';
  await window.cutx.scriviKit(`${kit.replace(/\s+$/, '')}${kit.trim() ? '\n' : ''}${B.rigaSezione(clip.nome, clip.info)}\n${corpo.replace(/\s+$/, '')}\n`);
  await serata.carica();
  mostraBrowser();
  cue.avviso(it.proj.clipNelKit.replace('{nome}', clip.nome));
}

// --- uscite (provvisorie, nelle impostazioni) ---

async function riempiSelect(select, dispositivi, scelto, vuota = 'predefinita di macOS') {
  select.replaceChildren(new Option(vuota, ''));
  for (const d of dispositivi) select.add(new Option(d.label, d.label));
  if (scelto && !dispositivi.some((d) => d.label === scelto)) select.add(new Option(`${scelto} (non collegata)`, scelto));
  select.value = scelto ?? '';
}

async function aggiornaElenchi() {
  const uscite = await elencoUscite();
  await riempiSelect($('uscita-live'), uscite, config.uscite?.live);
  await riempiSelect($('uscita-cuffia'), uscite, config.uscite?.cuffia);
  await riempiSelect($('ingresso-anello'), await elencoIngressi(), config.ingressoAnello, '—');
}

function erroriUscite() {
  const errori = [];
  if (live.stato.errore) errori.push(`Live: ${live.stato.errore}`);
  if (cuffia.stato.errore) errori.push(`Cuffia: ${cuffia.stato.errore}`);
  if (config.uscite?.live && config.uscite.live === config.uscite?.cuffia) errori.push('Live e cuffia sono sulla stessa uscita.');
  return errori.join(' ');
}

// --- test (provvisorio, nelle impostazioni) ---

function avviaTest(codice = CODICE_TEST) {
  if (inTest) return;
  inTest = true;
  misuratore.avvia();
  for (const m of [live, cuffia]) m.manda({ tipo: 'eco', attivo: true });
  manda(live, codice);
  manda(cuffia, codice);
}

function fermaTest() {
  if (!inTest) return;
  misuratore.scriviLog('fine test');
  misuratore.ferma();
  inTest = false;
  for (const m of [live, cuffia]) {
    m.manda({ tipo: 'eco', attivo: false });
    m.manda({ tipo: 'ferma' });
  }
  pezzoCuffia = null;
}

// All'avvio chiedo ai motori cosa suonano: dopo un crash dell'interfaccia non si sono fermati.
function riprendi() {
  if (ripreso || !live.viva || !cuffia.viva) return;
  ripreso = true;
  statoCanali.leggiMixer(live.stato.mixer); // volume e muto dei CH come li ha tenuti il motore
  const c = cuffia.stato;
  pezzoCuffia = c.codice ? { codice: c.codice, etichetta: { nome: c.nome, provenienza: c.provenienza, ancora: !!c.ancora } } : null;
  cuffiaUdibile = c.udibile ?? true;
  if (live.stato.eco) {
    inTest = true;
    misuratore.avvia();
    misuratore.scriviLog('interfaccia ripartita, test in corso');
  }
}

// Per provare la regola d'oro: questa finestra si pianta e i motori vanno avanti.
function bloccaInterfaccia(ms) {
  const fine = performance.now() + ms;
  while (performance.now() < fine);
}

// --- uscite audio: se una scheda sparisce o torna, lo si dice (il motore intanto suona sulla predefinita e riprende da solo) ---

const ultimaUscita = { live: null, cuffia: null };
function controllaUsciteAudio() {
  for (const m of [live, cuffia]) {
    const u = m.stato.uscita;
    if (!u?.dettaglio) continue; // il motore non ha ancora controllato l'uscita
    const chiave = `${u.ok}|${u.dettaglio}`;
    if (ultimaUscita[m.ruolo] === chiave) continue;
    const prima = ultimaUscita[m.ruolo];
    ultimaUscita[m.ruolo] = chiave;
    if (!u.ok) {
      cue.avviso(`${m.ruolo}: ${u.dettaglio}. Si riprende da sola appena la ricolleghi.`, { persistente: true });
      window.cutx.logEvento('avviso', 'uscite', `${m.ruolo}: ${u.dettaglio}`);
    } else if (prima) {
      cue.avviso(`${m.ruolo}: ${u.dettaglio} — ripresa`);
      window.cutx.logEvento('info', 'uscite', `${m.ruolo}: ${u.dettaglio} — ripresa`);
    }
  }
}

// --- motore live crashato: si riavvia da solo (il guardiano) e l'interfaccia gli rimette quello che suonava ---
// L'interfaccia sa sempre cosa c'era live (livelli, volumi, muti, tempo): se il motore rinasce vuoto, lo rimette al ciclo dopo.
// Il CUE non si tocca: sta qui, non nel motore.

let masterLive = null; // l'ultimo volume generale chiesto al live (manopola 8): un live rinato lo riprende
let istantaneaLive = null; // { bpm, livelli: [{ codice, nome, provenienza, volume, muto }] }
let ripristinando = false;

function aggiornaIstantanea() {
  if (!ripreso || !live.viva || ripristinando) return;
  const attivi = livelliLive.filter((l) => l.a === null);
  istantaneaLive = attivi.length
    ? { bpm: bpmSet(), mixer: statoCanali.datiMixer(), livelli: attivi.map((l) => ({ ch: chDelLivello(l), beat: l.beat, codice: l.codice, coda: l.coda, inizio: l.inizio, nome: l.nome, provenienza: l.provenienza, volume: l.volume, muto: l.muto, fase: faseDi(l.zero ?? 0, mappa?.ancoraFrase ?? 0) })) }
    : null;
}

async function ripristinaLive() {
  const snap = istantaneaLive;
  if (!snap?.livelli.length || ripristinando) return;
  ripristinando = true; // intanto lo stato (vuoto) del motore nuovo non deve sostituire l'istantanea
  try {
    // aspetto il primo stato del motore nuovo (non quello vecchio): se è già pieno non è rinato, non c'è niente da rimettere
    // (un motore che rinasce risponde ai ping molto prima di aver finito di caricare Strudel e i suoni: i livelli e il tempo si
    // possono rimettere solo quando dice `pronto`, altrimenti si perdono o arrivano dopo i 5 secondi di attesa)
    const nuovoEPronto = () => live.ultimoPong > live.collegatoDa && live.stato.pronto === true;
    for (let i = 0; i < 400 && !nuovoEPronto(); i++) await new Promise((r) => setTimeout(r, 100));
    if (!nuovoEPronto() || (live.stato.livelli ?? []).some((l) => l.a === null)) return;
    window.cutx.logEvento('avviso', 'live', `riavviato: rimetto ${snap.livelli.length} livelli a ${snap.bpm} bpm`);
    if (snap.bpm) live.manda({ tipo: 'tempo', bpm: snap.bpm });
    for (const m of snap.mixer ?? []) live.manda({ tipo: 'ch', ...m }); // un CH abbassato non torna pieno
    statoCanali.sganciaTutti(); // i fader fisici si riagganciano al valore rimesso
    for (const l of snap.livelli) {
      // il tempo è quello del set: le righe setcpm dei livelli (venivano dal brano di partenza) non devono riportarlo indietro
      const r = await live.richiesta({ tipo: 'entra', codice: B.senzaTempo(l.codice), coda: l.coda, inizio: Math.min(l.inizio ?? 0, B.senzaTempo(l.codice).length), nome: l.nome, provenienza: l.provenienza, ch: l.ch ?? chDelLivello(l), beat: l.beat ?? null, cicli: 1, scritto: true, fase: l.fase });
      if (r.livello) {
        if (l.volume !== 1) live.manda({ tipo: 'livello', livello: r.livello, volume: l.volume });
        if (l.muto) live.manda({ tipo: 'livello', livello: r.livello, muto: true });
      }
    }
    cue.avviso(`il live si è riavviato: ho rimesso ${snap.livelli.length} ${snap.livelli.length === 1 ? 'livello' : 'livelli'} a ${snap.bpm} bpm`, { persistente: true });
  } finally {
    ripristinando = false;
  }
}

// --- disegno ---

const f = (x) => (x === null || x === undefined ? '–' : x.toFixed(2));

function rigaMisure(id, r) {
  const riga = $(id);
  riga.replaceChildren(riga.firstElementChild);
  for (const k of ['ultimo', 'media', 'min', 'max', 'deriva']) riga.insertCell().textContent = f(r?.[k]);
}

function descriviMotore(m) {
  if (!m.viva) return `${m.ruolo}: fermo`;
  const s = m.stato;
  const sent = s.sentinella;
  return (
    `${m.ruolo}: vivo · tardi ${s.tardi} · giro max ${f(s.giroMax)} ms` +
    (sent ? ` · click ${sent.sentiti}/${sent.attesi}, persi ${sent.mancati}, fuori ${sent.extra}` : '')
  );
}

function mostraImpostazioni() {
  $('errore-uscite').textContent = erroriUscite();
  rigaMisure('riga-stima', misuratore.stima.riepilogo());
  rigaMisure('riga-vero', misuratore.vero() ?? misuratore.anello.riepilogo());
  const v = misuratore.verdetto();
  $('verdetto').textContent = !v ? '' : v.dentro ? 'DENTRO SOGLIA' : 'FUORI SOGLIA';
  const s = misuratore.stima.riepilogo();
  $('durata').textContent = s ? `test da ${(s.durata / 60000).toFixed(1)} min · ${s.n} click misurati` : '';
  const a = misuratore.anello.riepilogo();
  $('anello-stato').textContent =
    `${a?.n ?? 0} click rientrati` +
    (misuratore.riferimento === null ? ' · nessun riferimento' : ` · riferimento ${f(misuratore.riferimento)} ms`);
  $('motori-dettagli').textContent = `${descriviMotore(live)}\n${descriviMotore(cuffia)}`;
}

// Verso la finestra di uscita passano solo le bozze: quello che sto scrivendo nel LIVE.
let portaUscita = null;
let ultimeBozze = { livelli: {}, jam: null };
// --- le mani (sperimentale) ---
// La finestra «mani» (processo a parte) vede le mani; qui la mia mano (la più grande, dentro la zona) viene agganciata da mani-controllo.js
// e comanda un modo (FILTRO, SPAZIO, CTX), scritto come riga globale segnata «mano» (all(x => …) // mano). Nel modo FILTRO, finché la
// mano comanda, il fader non scrive la sua riga (la ricorda e la rimette quando la mano smette): al filtro comanda uno solo.
// Da spenta la camera è chiusa del tutto.
const maniPref = () => ({ acceso: false, camera: '', sensibilita: 0.5, modo: 'filtro', ambito: 'tutto', aggancioMs: 500, numMani: 2, ...preferenze.mani });
const cicloMsMani = () => (mappa?.cps ? 1000 / mappa.cps : 2000);
const salvaZonaMani = (zona) => {
  window.cutx.salvaPreferenze({ mani: { ...maniPref(), zona } });
  maniControllo.zona = zona ?? ZONA_TUTTA;
  maniVista.mostraZona(zona);
};
const maniVista = new ManiVista($('mani-finestra'), { suZona: salvaZonaMani });
rendiMobile($('mani-finestra')); // la mano sta in una finestrella che si sposta, non più nel pannello di sinistra
const nuovoControlloMani = () => {
  const p = maniPref();
  return new ControlloMano({ modo: p.modo, sensibilita: p.sensibilita, aggancioMs: p.aggancioMs, zona: p.zona ?? ZONA_TUTTA, cicloMs: cicloMsMani });
};
let maniControllo = nuovoControlloMani();
let maniControlla = false; // la riga «mano» è nel live
let maniCedeFader = false; // …e la riga del fader è messa da parte (solo nel modo FILTRO)
let faderRiga = null; // l'ultima riga globale del fader
let ultimaMano = { visibile: false };
let ultimaManoOra = 0;
const maniClient = new ManiClient({
  suMano: (m) => {
    const scelta = scegliMano(m.mani ?? [], maniControllo.zona, m.ar);
    ultimaMano = { visibile: !!scelta, punti: scelta?.punti, ar: m.ar };
    ultimaManoOra = performance.now();
    maniVista.suMano({ visibile: !!scelta, punti: scelta?.punti });
    if (ultimoControlloMani) mandaManoUscita(ultimoControlloMani, !!scelta); // i punti al proiettore appena li vede la camera
  },
  suImmagine: (jpeg) => maniVista.immagine(jpeg),
  suStato: (s) => maniVista.stato(s),
  suChiusa: (motivo) => {
    fermaControlloMani();
    maniVista.mostra(false);
    cue.avviso(it.mani.avvisoCaduta.replace('{motivo}', motivo), { persistente: true });
    window.cutx.logEvento('avviso', 'mani', `finestra chiusa: ${motivo}`);
  },
});
// Dove va l'effetto: su tutto il live (riga globale «mano») o sul livello scelto (righe di coda di quel livello, come le manopole del
// controller). Il livello si sceglie quando l'effetto compare; senza livello scelto vale «su tutto». A fine gesto la coda torna com'era.
let maniLivello = null; // { id, prima: Map(chiave → voce di prima | null), scritte: Set(chiavi) }
const chiaveVoce = (v) => leggiVoce(v)?.chiave;
function ripristinaVoceLivello(chiave) {
  const l = maniLivello;
  if (!l || !livelloVivo(l.id)) return;
  const prima = l.prima.get(chiave);
  live.manda({ tipo: 'coda', livello: l.id, ...(prima ? { imposta: [prima] } : { togli: [chiave] }), origine: 'manopola' });
}
function scriviVociLivello(voci) {
  const l = maniLivello;
  if (!livelloVivo(l.id)) return;
  const attuali = new Set(voci.map(chiaveVoce));
  for (const chiave of [...l.scritte]) {
    if (attuali.has(chiave)) continue;
    ripristinaVoceLivello(chiave); // una voce che si è spenta (a zero): torna quella di prima
    l.scritte.delete(chiave);
  }
  for (const v of voci) {
    const chiave = chiaveVoce(v);
    if (!l.prima.has(chiave)) l.prima.set(chiave, (livelloVivo(l.id).coda ?? []).find((c) => chiaveVoce(c) === chiave) ?? null);
    l.scritte.add(chiave);
    live.manda({ tipo: 'coda', livello: l.id, imposta: [v], origine: 'manopola' });
  }
}
function scriviMano(r) {
  if (r.controlla) {
    if (!maniControlla) {
      maniControlla = true;
      maniLivello = maniPref().ambito === 'livello' && livelloVivo(pila.selezionato) ? { id: pila.selezionato, prima: new Map(), scritte: new Set() } : null;
      maniCedeFader = !maniLivello && r.modo === 'filtro';
      if (maniCedeFader && faderRiga) live.manda({ tipo: 'globale', chiave: 'fader', riga: null });
    }
    if (maniLivello) scriviVociLivello(r.voci);
    else live.manda({ tipo: 'globale', chiave: 'mano', riga: r.riga });
  } else if (maniControlla) {
    maniControlla = false;
    if (maniLivello) {
      for (const chiave of maniLivello.scritte) ripristinaVoceLivello(chiave);
      maniLivello = null;
    } else live.manda({ tipo: 'globale', chiave: 'mano', riga: null });
    if (maniCedeFader && faderRiga) live.manda({ tipo: 'globale', chiave: 'fader', riga: faderRiga });
    maniCedeFader = false;
  }
}
// La mano sul proiettore: solo i punti (leggeri, ~30 volte al secondo), mai l'immagine. Se l'interruttore nei testi per il pubblico è
// spento, o la mano è uscita, non va niente (al proiettore arriva un «null» una volta sola, così si dissolve).
let manoMandata = false;
let manoUltimoInvio = 0;
function mandaManoUscita(r, visibile) {
  if (!portaUscita) return;
  const on = visibile && maniClient.acceso && !!ultimaMano.punti && risolviTestiPubblico(preferenze).mano.acceso;
  if (on) {
    const ora = performance.now();
    if (ora - manoUltimoInvio < 33) return; // ~30 al secondo: quanto la camera
    manoUltimoInvio = ora;
    manoMandata = true;
    portaUscita.postMessage({
      tipo: 'mano',
      punti: ultimaMano.punti.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]),
      ar: Math.round((ultimaMano.ar ?? 4 / 3) * 1000) / 1000,
      zona: maniControllo.zona === ZONA_TUTTA ? null : { x: 1 - (maniControllo.zona.x + maniControllo.zona.w), y: maniControllo.zona.y, w: maniControllo.zona.w, h: maniControllo.zona.h }, // la zona è a specchio, i punti no
      fase: r.fase,
      progresso: Math.round(r.progresso * 100) / 100,
      testo: r.breve, // solo i numeri: sul proiettore non c'è il nome del modo
      valori: r.valori.map((v) => Math.round(v * 100) / 100),
    });
  } else if (manoMandata) {
    manoMandata = false;
    portaUscita.postMessage({ tipo: 'mano', punti: null });
  }
}
let ultimoControlloMani = null;
const mostraControlloMani = (r) => {
  ultimoControlloMani = r;
  const vede = ultimaMano.visibile && performance.now() - ultimaManoOra < 400;
  maniVista.controllo(r, vede);
  mandaManoUscita(r, vede);
};
function fermaControlloMani() {
  const r = maniControllo.ferma();
  scriviMano(r);
  mostraControlloMani(r);
}
// Il controllo gira a passo suo: se la finestra «mani» non manda più niente la mano conta come persa (mai un valore fermo a metà).
setInterval(() => {
  if (!maniClient.acceso) return;
  if (maniLivello && !livelloVivo(maniLivello.id)) fermaControlloMani(); // il livello è stato tolto: niente più da comandare
  const ora = performance.now();
  const fresca = ora - ultimaManoOra < 400;
  const r = maniControllo.aggiorna({ mano: fresca && ultimaMano.visibile ? { punti: ultimaMano.punti, ar: ultimaMano.ar } : null, ora });
  mostraControlloMani(r);
  if (r.cambia) scriviMano(r);
}, 40);
async function accendiMani() {
  if (maniClient.acceso || !haStash) return;
  const p = maniPref();
  maniControllo = nuovoControlloMani();
  ultimaMano = { visibile: false };
  ultimaManoOra = 0;
  maniVista.mostra(true);
  maniVista.mostraZona(p.zona ?? null);
  mostraControlloMani(maniControllo.ferma());
  await maniClient.accendi({ camera: p.camera, fps: 'normale', anteprima: true, numMani: p.numMani });
  cue.avviso(it.mani.avvisoAcceso);
}
async function spegniMani() {
  if (!maniClient.acceso) return;
  fermaControlloMani();
  maniVista.mostra(false);
  await maniClient.spegni();
  mandaManoUscita(null, false); // il proiettore dissolve la mano
  cue.avviso(it.mani.avvisoSpento);
}
const alternaMani = () => (maniClient.acceso ? spegniMani() : accendiMani());
// ⇧M: il modo dopo (FILTRO → SPAZIO → CTX). Si riparte da neutro e va riagganciata la mano.
function cambiaModoMani(id) {
  if (!maniClient.acceso) return;
  const r = maniControllo.cambiaModo(id ?? maniModoDopo(maniControllo.modoId));
  if (r.cambia) scriviMano(r);
  mostraControlloMani(r);
  cue.avviso(it.mani.avvisoModo.replace('{modo}', r.nomeModo));
}
// Le righe globali del controller (fader, colpi «su tutto»). Quella del fader aspetta mentre la mano comanda il filtro.
const righeGlobaliMani = new Map(); // le righe «tutto» delle manopole (layer B): PULISCI TUTTO toglie anche quelle
function globaleDelController(chiave, riga, griglia = 0, taglio = null, ch = null) {
  if (chiave.startsWith('mani:')) riga ? righeGlobaliMani.set(chiave, riga) : righeGlobaliMani.delete(chiave);
  if (chiave === 'fader') {
    faderRiga = riga ?? null;
    if (maniControlla && maniCedeFader) return;
  }
  live.manda({ tipo: 'globale', chiave, riga, griglia, taglio, ch });
}
const mandaOndaNote = () => portaUscita?.postMessage({ tipo: 'onda-note', nomi: [...pila.inNote] }); // i livelli batteria che ho rimesso a note
window.addEventListener('message', (e) => {
  if (e.data?.porta !== 'uscita' || !e.ports[0]) return;
  portaUscita = e.ports[0];
  portaUscita.onmessage = ({ data }) => {
    if (data.tipo === 'cimice-tocca') dispetti.suTocco({ livello: data.livello, ciclo: cicloAdesso(), entra: data.entra === true }); // la cimice ha toccato una nota: forse un dispetto
  };
  portaUscita.postMessage({ tipo: 'bozze', ...ultimeBozze });
  mandaOndaNote();
});

function mostraUscita(aperta) {
  $('uscita-onoff').classList.toggle('on', aperta);
  $('uscita-onoff').querySelector('i').textContent = aperta ? 'aperta' : 'chiusa';
}

// Il LIVE: la pila dei livelli, dallo stato del motore live, e il jam in fondo.
let volumePrima = null; // { id, v }: il volume com'era all'inizio del trascinamento
const pila = new Pila($('livelli'), $('jam'), {
  ondaGenerale: () => risolviTestiPubblico(preferenze).onda.acceso,
  ondaCambiata: () => mandaOndaNote(),
  apriNelSynth: (livello) => apriNelSynth(livello.codice, livello.nome, serata.origineDi(livello.provenienza, livello.nome) ?? cue.origineDi(livello.provenienza, livello.nome)),
  // → CUE: il livello (testo e volume) torna nel CUE con lo stesso nome, senza toccare il live: si prova in cuffia e GO LIVE lo sostituisce
  inCue: (l) => {
    if (inTest || l.provenienza === 'controller') return;
    cue.reinserisci({ nome: l.nome, codice: unisciCoda(l.codice, l.coda), volume: l.volume, muto: l.muto });
    cue.avviso(it.synth.msg.inCueFatto.replace('{nome}', l.nome));
  },
  togli: (id) => togliLivello(id),
  salvaLivello: (id) => live.manda({ tipo: 'salva-livello', livello: id }),
  pulisciCoda: (id) => pulisciCoda(id),
  togliRigaCoda: (id, chiave) => togliRigaCoda(id, chiave),
  volume: (id, volume) => live.manda({ tipo: 'livello', livello: id, volume }),
  volumeInizio: (id) => (volumePrima = { id, v: livelloVivo(id)?.volume }),
  volumeFine: (id) => {
    if (volumePrima?.id === id) registraVolume(id, volumePrima.v, livelloVivo(id)?.volume);
    volumePrima = null;
  },
  muto: (id, muto) => {
    registraMuto(id, muto);
    live.manda({ tipo: 'livello', livello: id, muto });
  },
  // jam o livello modificato: entra al prossimo ciclo, già scritto. Un errore lascia la versione di prima.
  applica: async (livello, testo) => {
    // una coda da sola (nel jam o in una card) non crea né sostituisce un livello: va a quello scelto
    const soloVoci = soloCoda(testo);
    if (soloVoci) return aggiungiCoda(soloVoci);
    // la coda scritta sotto il codice (// @coda) sostituisce quella del livello; senza, la coda resta
    const { codice, coda } = separaCoda(testo);
    const prima = livello ? livelloVivo(livello.id)?.codice : null;
    const r = await live.richiesta({
      tipo: 'entra',
      ch: livello ? chDelLivello(livello) : chDelTipo(canaliConfig, ''), // modificare un livello lo tiene nel suo CH (senza ch: FREE, come nella pila); una jam nuova va in FREE
      codice,
      ...(coda.length ? { coda } : {}),
      nome: livello?.nome ?? 'jam',
      provenienza: livello?.provenienza ?? 'jam',
      cicli: 1,
      scritto: true,
      inFrase: true, // un testo nuovo scritto qui entra subito: in fase con la frase da 4 (una modifica tiene la sua fase)
    });
    if (!r.errore && prima && livello) {
      // una modifica live sbagliata: ⌘Z carica la versione di prima nell'editor del livello, e la applico io
      cronologia.registra({ etichetta: `modifica di «${livello.nome}»`, annulla: () => pila.proponi(livello.nome, prima) });
    }
    return r.errore ?? null;
  },
  bozze: (bozze) => {
    ultimeBozze = bozze;
    portaUscita?.postMessage({ tipo: 'bozze', ...bozze });
  },
});

// I livelli arrivano in due modi: spinti dal motore a ogni cambio (subito) e nello stato di ogni pong (ogni mezzo secondo, un po'
// in ritardo). Vale quello più recente: un pong partito prima dell'ultimo cambio non deve riportare indietro la lista
// (un muto o un volume appena cambiati sparivano per un attimo, e un ⇧⌘S in quel momento li salvava vecchi).
// Le righe globali (fader, colpi «su tutto»): visibili sotto i livelli, come codice.
function mostraGlobali(righe) {
  const e = $('globali');
  e.hidden = !righe.length;
  const testo = righe.join('\n');
  if (e.textContent !== testo) e.textContent = testo;
}
let paracaduteAperto = false; // dal motore live: il paracadute è aperto
let spintaLivelli = 0; // quando è arrivata l'ultima spinta di livelli dal motore live
function mostraLive() {
  if (!live.viva) livelliLive = [];
  else if (live.stato.livelli && live.ultimoPong > spintaLivelli) livelliLive = live.stato.livelli;
  pila.aggiorna(livelliLive);
  paginaCanali?.disegna();
  aggiornaCanali();
}

// Il tempo del set segue la canzone: a live vuoto, un brano nel CUE a 140 porta il set a 140 (prima restava a 120 finché non entrava qualcosa).
// Una volta sola per brano: se poi cambio il tempo a mano, non glielo rimetto.
let tempoBranoDato = '';
function portaIlSetAlBrano() {
  if (inTest || !live.viva || !mappa) return;
  if (livelliLive.some((l) => l.a === null)) return; // qualcosa suona o sta per entrare: il tempo lo decide il passaggio
  const bpm = cue.modo === 'brano' && cue.brano ? B.bpmDelBrano(cue.brano.modello) : null;
  if (!bpm) return;
  const chiave = `${cue.nomeBrano}|${bpm}`;
  if (chiave === tempoBranoDato) return;
  tempoBranoDato = chiave;
  const set = bpmSet();
  if (set !== null && Math.abs(set - bpm) >= 0.5) live.manda({ tipo: 'tempo', bpm });
}

function mostraCue() {
  const etichetta = (m) => (m.viva && m.stato.codice && m.stato.nome ? { nome: m.stato.nome, provenienza: m.stato.provenienza ?? '' } : null);
  // live = sta suonando o sta per entrare
  const inLive = livelliLive.filter((l) => l.a === null).map((l) => ({ nome: l.nome, provenienza: l.provenienza }));
  cue.aggiornaStati({ live: inTest ? [] : inLive, cuffia: inTest ? null : etichetta(cuffia) });
  mostraBeat();
  controllaPassaggio();
  serata.segnaLive(livelliLive);
  cue.aggiornaTempo({ set: bpmSet(), occupato: livelliLive.some((l) => l.a === null) });
  portaIlSetAlBrano();
  const b = $('cuffia-onoff');
  b.classList.toggle('on', cuffia.viva && cuffiaUdibile);
  b.querySelector('i').textContent = !cuffia.viva ? '–' : cuffiaUdibile ? 'on' : 'off';
  const scratchInCuffia = $('card-libero').classList.contains('in-cuffia');
  $('manda-cuffia').classList.toggle('on', scratchInCuffia);
  mostraStriscia(etichetta(cuffia));
}

// La striscia «in cuffia»: cosa stai ascoltando, ogni voce col suo ■ di stop, e uno stop per tutto.
let chiaveStriscia = null;
function mostraStriscia(voce) {
  const chiave = inTest ? '' : voce ? `${voce.nome}|${voce.provenienza}` : '';
  if (chiave === chiaveStriscia) return;
  chiaveStriscia = chiave;
  const contenitore = $('striscia-voci');
  $('cuffia-stop').disabled = !chiave;
  if (!chiave) {
    contenitore.replaceChildren(Object.assign(document.createElement('span'), { className: 'lbl vuota', textContent: 'niente in cuffia' }));
    return;
  }
  const riga = document.createElement('span');
  riga.className = 'voce-cuffia';
  const stop = document.createElement('button');
  stop.className = 'key piccolo stop-voce';
  stop.textContent = '■';
  stop.title = 'ferma questa';
  stop.setAttribute('aria-label', `ferma ${voce.nome}`);
  stop.onclick = fermaCuffia;
  const testo = document.createElement('span');
  testo.textContent = voce.nome;
  const da = document.createElement('em');
  da.textContent = ` · ${voce.provenienza.replace(/ §\d+$/, '')}`;
  riga.append(stop, testo, da);
  contenitore.replaceChildren(riga);
}

// Ogni passo per conto suo: se uno si rompe gli altri continuano ad aggiornarsi (e il guasto finisce nel registro).
function mostra() {
  sicuro('schermo · riprendi', riprendi);
  sicuro('schermo · uscite audio', controllaUsciteAudio);
  sicuro('schermo · istantanea', aggiornaIstantanea);
  sicuro('schermo · ascolto', () => browser.aggiornaAscolto());
  sicuro('schermo · ascolto importa', () => importa.aggiornaAscolto());
  sicuro('schermo · live', mostraLive);
  sicuro('schermo · tempo', disegnaTempo);
  sicuro('schermo · cue', mostraCue);
  if (vista === 'synth') sicuro('schermo · synth', () => synth.aggiorna());
  if (!$('impostazioni').hidden) sicuro('schermo · impostazioni', mostraImpostazioni);
}

// Un errore che nessuno ha previsto (un gesto che si rompe a metà): nel registro ci va da solo, qui lo si dice anche a chi suona.
let ultimoImprevisto = -Infinity;
function imprevisto(e) {
  if (performance.now() - ultimoImprevisto < 10000) return;
  ultimoImprevisto = performance.now();
  sicuro('avviso imprevisto', () => cue.avviso(`errore interno: ${typeof e?.message === 'string' ? e.message : e} · il live continua`));
}
window.addEventListener('error', (e) => imprevisto(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => imprevisto(e.reason));

// Tempo: BPM, battute e frase seguono il live, nell'istante in cui si sente.
// La frase è solo da vedere: il ciclo di Strudel non si tocca.
const battute = [...$('battute').children];
const quarti = [...$('quarti').children];

function durata(ms) {
  const s = Math.floor(ms / 1000);
  const due = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${due(Math.floor(s / 60) % 60)}:${due(s % 60)}` : `${due(Math.floor(s / 60))}:${due(s % 60)}`;
}

// A ogni fotogramma, e comunque ogni 100 ms: i fotogrammi si fermano se la finestra è coperta.
function mostraTempo() {
  requestAnimationFrame(mostraTempo);
  disegnaTempo();
}

// Il tempo del set com'è in questo momento (con la mappa del live: cambia solo all'inizio di un ciclo).
const epocaOra = () => performance.timeOrigin + performance.now();
function bpmSet() {
  return mappa && live.viva ? arrotondaBpm(bpmDi(cpsAl(mappa, epocaOra()))) : null;
}

function disegnaTempo() {
  controlloBpm.disegna();
  if (!mappa || !live.viva) {
    $('frase-numero').textContent = '–';
    $('piede-frase').textContent = 'frase –';
    return;
  }
  const epoca = epocaOra();
  const ciclo = cicloDi(mappa, epoca);
  const intero = Math.floor(ciclo);
  const quarto = Math.floor((ciclo - intero) * 4);
  const lunghezza = preferenze.lunghezzaFrase;
  const frase = fraseDi(mappa, epoca, lunghezza);
  $('frase-numero').textContent = frase;
  $('frase-lunghezza').textContent = `/${lunghezza}`;
  $('piede-frase').textContent = `frase ${frase}/${lunghezza}`;
  const set = mappa.inizioSet && epoca > mappa.inizioSet ? durata(epoca - mappa.inizioSet) : null;
  $('tempo-set').textContent = set ?? '–:–';
  $('tempo-live').textContent = set ?? '';
  evidenziaCuffia(ciclo);
  dispetti.tic(ciclo);
  hack.tic(ciclo, performance.now());
  mostraHack();
  pila.segnaDispetti(dispetti.righeAttive());
  const conti = pila.disegna(mappa, epoca);
  if (conti) {
    document.body.classList.toggle('live-suona', conti.suonano > 0);
    $('conteggio').textContent = `${conti.suonano} live${conti.inArrivo ? ` · ${conti.inArrivo} in arrivo` : ''}`;
  }
  for (const fila of [battute, quarti]) {
    fila.forEach((d, i) => {
      d.classList.toggle('passata', i < quarto);
      d.classList.toggle('ora', i === quarto);
    });
  }
}

// Il numero dei BPM in alto: il tempo del set, che si cambia da lì (bpm.js). Il cambio entra al ciclo dopo.
const controlloBpm = new ControlloBpm($('bpm'), {
  leggi: () => ({
    attuale: bpmSet(),
    inArrivo: mappa && live.viva ? ((x) => (x === null ? null : arrotondaBpm(bpmDi(x))))(tempoInArrivo(mappa, epocaOra())) : null,
  }),
  manda: (bpm) => live.manda({ tipo: 'tempo', bpm }),
});

function fraseDaCapo() {
  live.manda({ tipo: 'frase-da-capo' });
}

// --- collegamenti ---

for (const m of [live, cuffia]) {
  m.suStato = (viva) => {
    if (inTest) misuratore.scriviLog(`${m.ruolo} ${viva ? 'vivo' : 'fermo'}`);
    if (!ripreso) return;
    if (!viva) window.cutx.logEvento('avviso', m.ruolo, 'non risponde');
    else window.cutx.logEvento('info', m.ruolo, 'di nuovo vivo');
  };
  m.suMessaggio = (msg) => {
    if (moviola.acceso) registraMessaggio(m, msg);
    if (msg.tipo === 'mappa') mappa = msg;
    else if (msg.tipo === 'livelli') {
      if (m === live) spintaLivelli = performance.now();
      livelliLive = msg.livelli;
      paracaduteAperto = !!msg.paracadute;
      pila.aggiorna(livelliLive);
      aggiornaCanali();
    }
    else if (msg.tipo === 'globali') mostraGlobali(msg.righe);
    else if (msg.tipo === 'strisce') pila.suStrisce(msg);
    else if (msg.tipo === 'onde') pila.suOnde(msg);
    else if (msg.tipo === 'misure') pila.suMisure(msg, performance.now(), mappa?.cps ? 1000 / mappa.cps : 2000);
    else if (msg.tipo === 'suoni-mancanti' && !inTest) {
      // un campione che non c'è nello stash non suona: lo si dice, non resta silenzio
      const dove = msg.nome ? `«${msg.nome}»` : msg.ruolo === 'cuffia' ? 'in cuffia' : 'nel live';
      cue.avviso(`${dove}: ${msg.suoni.length === 1 ? 'il suono' : 'i suoni'} ${msg.suoni.join(', ')} ${msg.suoni.length === 1 ? 'non è' : 'non sono'} nello stash: non ${msg.suoni.length === 1 ? 'suonerà' : 'suoneranno'}`, { persistente: true });
    } else if (msg.tipo === 'eco') misuratore.eco(msg.ciclo, msg.ruolo, msg.epoca);
    else if (msg.tipo === 'anello') misuratore.misuraAnello(msg.ms);
    else if (msg.tipo === 'guardiano' && !inTest) cue.avviso(`«${msg.nome}»: ${msg.errore}${msg.ripristinato ? ' · continua a suonare la versione di prima' : ''}`, { persistente: true });
    else if (msg.tipo === 'anello-stato') $('anello-stato').textContent = msg.attivo ? 'in ascolto' : `errore: ${msg.errore}`;
  };
}
// Un live rinato dopo un crash riparte vuoto: l'interfaccia gli rimette quello che suonava (se non aveva perso niente, non fa niente).
// Dai motori alla MOVIOLA: il master ogni secondo (picco e medio, anche in dB) insieme a quello che il live dice di sé; gli interventi del guardiano.
const arrotonda = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
const inDb = (x) => (x > 1e-6 ? arrotonda(20 * Math.log10(x), 1) : -120);
function registraMessaggio(motore, msg) {
  if (motore !== live) return;
  if (msg.tipo === 'livello-master') {
    moviola.scrivi('live', 'master', { picco: arrotonda(msg.picco, 4), piccoDb: inDb(msg.picco), medio: arrotonda(msg.medio, 4), medioDb: inDb(msg.medio) });
    const s = live.stato;
    moviola.scrivi('live', 'stato', { tardi: s.tardi, giroMax: s.giroMax, riduzioneDb: s.limiter?.riduzioneDb, livelli: s.livelli?.filter((l) => l.a === Infinity || l.a === null).length, cps: s.cps, ciclo: s.ciclo, eventi: s.eventi });
  } else if (msg.tipo === 'guardiano') moviola.scrivi('live', 'guardiano', msg);
}

// L'onda LED: al motore si dice se la postazione la sta mostrando (altrimenti non legge niente). Si ricontrolla due volte al secondo.
let ondeChieste = null;
setInterval(() => {
  const on = preferenze.striscia !== false && pila.vuoleOnde();
  if (on === ondeChieste) return;
  ondeChieste = on;
  live.manda({ tipo: 'onde-controllo', on });
}, 500);

live.suCollegato = () => {
  ondeChieste = null; // un live rinato non sa niente: si richiede
  maniControllo.riscrivi(); // e la riga delle mani (se comanda) si riscrive al primo passo
  live.manda({ tipo: 'moviola', on: moviola.acceso });
  live.manda({ tipo: 'strisce-on', on: preferenze.striscia !== false }); // un live rinato riparte con la striscia come l'ho scelta
  if (masterLive !== null) live.manda({ tipo: 'master', volume: masterLive }); // e con il volume generale di prima (altrimenti tornerebbe al massimo)
  if (ripreso) {
    for (const m of statoCanali.datiMixer()) live.manda({ tipo: 'ch', ...m }); // e col mixer dei CH com'era
    statoCanali.sganciaTutti();
  }
  if (ripreso) ripristinaLive();
};
// Una cuffia rinata riparte da vuota: le ridò il suo codice.
cuffia.suCollegato = async () => {
  if (!ripreso) return;
  window.cutx.logEvento('avviso', 'cuffia', 'ricollegata (riavviata): le ridò il suo codice');
  cuffiaInPausa = false; // una cuffia rinata non è in pausa
  mostraPausaCuffia();
  // aspetto che abbia finito di caricarsi: risponde ai ping molto prima di poter valutare il codice (5 s di attesa non bastano sempre)
  const nuova = cuffia.collegatoDa;
  for (let i = 0; i < 400 && !(cuffia.ultimoPong > nuova && cuffia.stato.pronto === true); i++) await new Promise((r) => setTimeout(r, 100));
  if (cuffia.collegatoDa !== nuova) return; // nel frattempo è rinata di nuovo: ci pensa la prossima
  if (inTest) cuffia.manda({ tipo: 'eco', attivo: true });
  if (!cuffiaUdibile) cuffia.manda({ tipo: 'udibile', on: false });
  if (vista === 'synth') {
    cuffia.manda({ tipo: 'volume-cuffia', volume: VOLUME_CUFFIA_SYNTH }); // la cuffia rinata riparte prudente
    synth.inviaSuono();
  }
  if (pezzoCuffia) manda(cuffia, pezzoCuffia.codice, pezzoCuffia.etichetta, pezzoCuffia.prova ?? null); // la cuffia rinata riprende anche il suo guadagno di prova
};

$('wordmark').src = wordmark;
$('imp-wordmark').src = wordmark;
const posaGatto = avviaGatto($('gatto'));
avviaGatto($('imp-gatto'), { animato: false });
pulsanteParacadute();
const insegna = avviaInsegna($('insegna'));

$('stash').onclick = async () => apriStash(await window.cutx.scegliStash());
$('avviso-stash-cambia').onclick = async () => apriStash(await window.cutx.scegliStash());
$('cuffia-onoff').onclick = () => cuffiaOnOff();
$('cuffia-pausa').onclick = () => pausaCuffia();
$('apri-impostazioni').onclick = () => impostazioni(true);
$('chiudi-impostazioni').onclick = () => impostazioni(false);
$('manda-cuffia').onclick = () => ($('card-libero').classList.contains('in-cuffia') ? fermaCuffia() : provaInCuffia());
$('cuffia-stop').onclick = fermaCuffia;
$('manda-live').onclick = goLive;
$('go-live').onclick = goLive;
$('frase').onclick = fraseDaCapo;
$('uscita-onoff').onclick = async () => mostraUscita(await window.cutx.uscitaOnOff());
window.cutx.suUscita(mostraUscita);
window.cutx.uscitaAperta().then(mostraUscita);
for (const b of document.querySelectorAll('[data-entra]')) b.onclick = () => scegliEntraTra(Number(b.dataset.entra));
for (const b of document.querySelectorAll('[data-diss]')) b.onclick = () => scegliDiss(Number(b.dataset.diss));

$('uscita-live').onchange = (e) => salva({ uscite: { ...config.uscite, live: e.target.value } });
$('uscita-cuffia').onchange = (e) => salva({ uscite: { ...config.uscite, cuffia: e.target.value } });
$('offset-cuffia').onchange = (e) => salva({ offsetCuffiaMs: Number(e.target.value) || 0 });
$('test-avvia').onclick = () => avviaTest();
$('test-ferma').onclick = fermaTest;
$('ingresso-anello').onchange = (e) => salva({ ingressoAnello: e.target.value });
$('anello-attiva').onclick = () => live.manda({ tipo: 'anello', ingresso: $('ingresso-anello').value });
$('anello-riferimento').onclick = () => misuratore.salvaRiferimento();
$('cuffia-blocca').onclick = () => cuffia.manda({ tipo: 'blocca', ms: 5000 });
$('cuffia-crasha').onclick = () => window.cutx.crasha('cuffia');
$('ui-blocca').onclick = () => bloccaInterfaccia(5000);
$('ui-crasha').onclick = () => window.cutx.crasha('controllo');
navigator.mediaDevices.addEventListener('devicechange', aggiornaElenchi);

// Per la prova automatica di robustezza (npm run prova) e le foto della postazione.
globalThis.cutxProva = {
  premiRCanale: (ch) => premiRCanale(ch),
  seguiModificheInAttesa: () => seguiModificheInAttesa(),
  cambio: { piano: () => preparaCambio(), avvia: () => avviaCambio(), stato: () => cambioInCorso && { mossa: cambioInCorso.mossa, fatte: cambioInCorso.fatte.size, tot: cambioInCorso.piano.azioni.length }, imposta: (d) => (cambioDurata = d) },
  stopNano: () => stopNano(),
  richiestaLive: (m) => live.richiesta(m),
  canaliFader: (ch, v) => eseguiCanali([...statoCanali.fader(ch, 1), ...statoCanali.fader(ch, v)]), // come il fader del nano: prima in cima (si aggancia), poi dove dico
  canaliSlider: (ch, v) => eseguiCanali(statoCanali.sliderSchermo(ch, v)),
  canaliMute: (ch, acceso) => eseguiCanali(statoCanali.mute(ch, acceso)),
  nano: () => nano, // la serata finta manda i suoi messaggi come se fossero del nano vero (riceve([...]))
  statoCanali: () => statoCanali,
  premiS: (ch) => eseguiCanali(statoCanali.premiS(ch, 'nano')), // S tenuto / rilasciato (la prova delle due cuffie insieme)
  rilasciaS: (ch) => eseguiCanali(statoCanali.rilasciaS(ch, 'nano')),
  maniRiga: (ch, chiave, riga) => maniRiga(ch, chiave, riga), // la prova: una manopola mette una riga al canale
  righeManiCH: () => Object.fromEntries([...righeManiCH].map(([ch, m]) => [ch, Object.fromEntries(m)])),
  // v = true: MANI come se il nano fosse stato visto; v = false: la beta 4 anche se un nano vero è collegato alla macchina di prova
  nanoVistoForza: (v = true) => {
    nanoBloccato = !v;
    nanoVisto = v;
  },
  istantaneaCh: () => (aggiornaIstantanea(), istantaneaLive?.livelli.map((l) => [l.nome, l.ch]) ?? null), // per la prova: lo snapshot del live porta il CH di ogni livello
  canaliMixer: () => statoCanali.datiMixer(),
  apriNelSynth,
  dispetti: () => dispetti,
  hack: () => hack,
  mangiaLavoro: () => mangiaLavoro,
  avviaHack,
  cicloAdesso,
  synth,
  synthIniziale,
  fermaCuffia,
  codiceSynth: (parziale) => codiceSynth(synthPulisci({ ...synthIniziale(), ...parziale })),
  mostraVista,
  get vista() {
    return vista;
  },
  motori: { live, cuffia },
  misuraLimiter,
  misuraMicroEntrata,
  passaBrano,
  caricaSerata,
  serata,
  statoBeat,
  muoviScena,
  pausaCuffia,
  pulisciCoda,
  togliRigaCoda,
  cronologia,
  annullaSet,
  // per capire un fallimento: cosa vede l'interfaccia in questo momento
  diagnosi: () => ({ inTest, ripreso, avviso: $('cue-avviso').textContent, livelli: livelliLive.map((l) => `${l.nome}:${l.da}-${l.a}`), liveViva: live.viva, cuffiaViva: cuffia.viva, bpm: bpmSet(), ripristinando, haFuoco: document.hasFocus() }),
  avviaTest,
  bloccaInterfaccia,
  valuta: (ruolo, codice, etichetta) => manda(ruolo === 'live' ? live : cuffia, codice, etichetta),
  goLive,
  scegliEntraTra,
  togli: (id) => togliLivello(id),
  salvaLiveComeBrano,
  lanciaParacadute,
  pila,
  get controllerMidi() {
    return controllerMidi;
  },
  imp,
  importa,
  scriviCue: (codice) => {
    cue.cambiaModo('libero'); // scrivere nello scratch: ci si va (all'avvio può essere aperto il brano che apre il set)
    cue.libero.codice = codice;
  },
  cue,
  posaGatto: (nome) => posaGatto(nome),
  suoniVista: () => suoniVista,
  accendiInsegna: () => insegna.sfarfalla(),
  spegniLettera: () => insegna.spegniLettera(),
  fermaInsegna: () => insegna.ferma(),
  maniClient,
  maniVista,
  maniControllo: () => maniControllo,
  scriviMano,
  portaUscita: () => portaUscita,
  cambiaModoMani,
  alternaMani,
  accendiMani,
  spegniMani,
  faderRigaMani: () => ({ faderRiga, maniControlla, maniCedeFader, maniLivello: maniLivello ? { id: maniLivello.id, scritte: [...maniLivello.scritte] } : null }),
  globaleDelController,
  schermataProj,
  libreria: () => libreria,
  provaInCuffia,
  suoniStash: () => suoni,
  browser,
  ricaricaStash: async () => apriStash(await window.cutx.stash()),
  ricaricaLibreria: aggiornaLibreria,
  fermaTutto,
  esempiHelp,
  valutaCodice: valuta,
  // seleziona le righe da..a (contate da 0) nell'editor libero
  selezionaRighe: (da, a) => {
    const v = cue.libero.vista;
    v.dispatch({ selection: { anchor: v.state.doc.line(da + 1).from, head: v.state.doc.line(a + 1).to } });
    v.focus();
  },
  misure: () => ({ stima: misuratore.stima.riepilogo(), live: live.stato, cuffia: cuffia.stato }),
};

// I livelli temporanei del controller: il riser del fader (rumore con un passa-alto che sale) e il «sale» dei colpi. Entrano e escono subito
// (o sulla griglia dei colpi), non al ciclo dopo. def = { codice, coda: [righe] } oppure null per toglierlo.
const temporanei = new Map(); // chiave → { id, creando, ultimo, griglia }
async function gestisciTemp(chiave, def, griglia = 0, nome = chiave) {
  const t = temporanei.get(chiave) ?? { id: null, creando: false, ultimo: null, griglia: 0 };
  temporanei.set(chiave, t);
  t.ultimo = def;
  t.griglia = griglia;
  if (!def) {
    if (t.id !== null) live.manda({ tipo: 'togli', livello: t.id, subito: true, griglia });
    t.id = null;
    return;
  }
  if (t.id !== null) return live.manda({ tipo: 'coda', livello: t.id, imposta: def.coda, origine: 'manopola' });
  if (t.creando) return;
  t.creando = true;
  const risposta = await live.richiesta({ tipo: 'entra', codice: def.codice, nome, provenienza: 'controller', cicli: 1, scritto: true, subito: true, griglia, coda: def.coda });
  t.creando = false;
  if (!risposta.livello) return;
  t.id = risposta.livello;
  if (!t.ultimo) gestisciTemp(chiave, null, t.griglia, nome); // nel frattempo l'avevo già lasciato
  else live.manda({ tipo: 'coda', livello: t.id, imposta: t.ultimo.coda, origine: 'manopola' });
}
// Il riser del fader: rumore con un passa-alto che sale.
const RUMORE = 's("white*16").decay(.12).sustain(0)';
const gestisciRiser = (r) => gestisciTemp('riser', r ? { codice: RUMORE, coda: [`.hpf(${r.hpf})`, `.gain(${r.gain})`] } : null, 0, 'riser');

// --- il controller (X-Touch Mini in MC): le stesse azioni della tastiera e del mouse, gli anelli con i valori veri ---
let rigaTimer = null;
function mostraRiga(testo) {
  const e = $('riga-controller');
  e.textContent = testo;
  e.classList.add('visibile');
  clearTimeout(rigaTimer);
  rigaTimer = setTimeout(() => e.classList.remove('visibile'), 1500);
}
// La finestra del pubblico la scritta del controller la mostra solo se l'ho accesa nei testi per il pubblico.
const mostraScritta = (testo) => portaUscita?.postMessage({ tipo: 'scritta', testo });
let gestoVolume = null; // un giro di manopola sul volume è un passo solo di ⌘Z
const controllerMidi = new Controller({
  livelli: () => pila.attivi(),
  posti: () => pila.posti(),
  volume: (id, v) => {
    const l = livelloVivo(id);
    if (!l) return;
    if (gestoVolume?.id !== id) {
      gestoVolume = { id, prima: l.volume, timer: null };
    }
    clearTimeout(gestoVolume.timer);
    const g = gestoVolume;
    g.timer = setTimeout(() => {
      registraVolume(g.id, g.prima, livelloVivo(g.id)?.volume);
      if (gestoVolume === g) gestoVolume = null;
    }, 700);
    l.volume = v; // subito: il prossimo scatto parte da qui, senza aspettare l'eco del motore
    live.manda({ tipo: 'livello', livello: id, volume: v });
  },
  muto: (id) => {
    const l = livelloVivo(id);
    if (!l) return;
    registraMuto(id, !l.muto);
    l.muto = !l.muto;
    live.manda({ tipo: 'livello', livello: id, muto: l.muto });
  },
  // muoversi nel CUE con la manopola 1: apertura, scene del beat, clip del brano e poi le clip del kit (in silenzio); la manopola premuta ascolta la scelta
  cueSposta: (delta) => spostaSelezione(delta),
  cuePosizione: () => posizioneSelezione(),
  // CUFFIA tenuto + ◀ ▶: il prossimo brano nell'ordine del set (senza il brano che suona); senza set, nell'ordine della libreria
  cueBrano: (verso) => cueBranoVerso(verso),
  passaBrano: () => passaBrano(),
  passaInAttesa: () => !!passaggio,
  seleziona: (id) => pila.seleziona(id),
  selezionato: () => pila.selezionato,
  togliRiga: (id, chiave) => live.manda({ tipo: 'coda', livello: id, togli: [chiave], origine: 'manopola' }),
  // il reset di una manopola (pagina B): la riga esce dalla coda; ⌘Z la rimette
  resetRiga: (id, chiave) => {
    const l = livelloVivo(id);
    const prima = l?.coda?.find((r) => leggiVoce(r)?.chiave === chiave);
    if (!prima) return;
    live.manda({ tipo: 'coda', livello: id, togli: [chiave], origine: 'manopola' });
    cronologia.registra({
      etichetta: `reset ${chiave} di «${l.nome}»`,
      annulla: () => (livelloVivo(id) ? void live.manda({ tipo: 'coda', livello: id, imposta: [prima], origine: 'manopola' }) : false),
      rifai: () => (livelloVivo(id) ? void live.manda({ tipo: 'coda', livello: id, togli: [chiave], origine: 'manopola' }) : false),
    });
  },
  // il fader: righe globali all(x => …), il break e il riser (un livello di rumore che entra subito)
  faderEffetto: () => preferenze.controller?.fader, // una stringa (le versioni vecchie avevano { A, B }: non vale più, torna il filtro)
  globale: (chiave, riga, griglia = 0, taglio = null, ch = null) => globaleDelController(chiave, riga, griglia, taglio, ch),
  // i canali del VUOTO (quelli di drum e bass nella mappa dei CH) e il tasto PULISCI
  chRitmo: () => [...new Set(['drum', 'bass'].map((tipo) => chDelTipo(canaliConfig, tipo)))],
  pulisciCode: (che) => pulisciCode(che),
  // i colpi: righe di coda e livelli temporanei, sulla griglia scelta nelle impostazioni (1/4 o 1/8)
  colpiGriglia: () => preferenze.colpiGriglia ?? 0.25,
  colpiScegliGriglia: (v) => window.cutx.salvaPreferenze({ colpiGriglia: v }),
  ricaricaColpi: () => caricaColpi(),
  codaQ: (id, riga, griglia) => live.manda({ tipo: 'coda', livello: id, imposta: [riga], origine: 'manopola', griglia }),
  togliQ: (id, chiave, griglia) => live.manda({ tipo: 'coda', livello: id, togli: [chiave], origine: 'manopola', griglia }),
  livelloTemp: (chiave, def, griglia) => gestisciTemp(chiave, def ? { codice: def.codice, coda: def.coda } : null, griglia, def?.nome ?? chiave.replace(/^colpo:/, '')),
  breakTutti: (fattore) => live.manda({ tipo: 'break', fattore }),
  riser: (r) => gestisciRiser(r),
  coda: (id, riga) => live.manda({ tipo: 'coda', livello: id, imposta: [riga], origine: 'manopola' }),
  // X-TOUCH MANI (solo vista LIVE e solo se il nano è stato visto in questa sessione)
  maniAttiva: () => nanoVisto && vista !== 'synth',
  maniLivelli: (ch) => pila.attivi().filter((l) => chDelLivello(l) === ch),
  maniNome: (ch) => `CH${ch + 1} ${canaliConfig[ch]?.nome ?? ''}`.trim(),
  maniFocus: () => aggiornaCanali(),
  maniRiga: (ch, chiave, riga) => maniRiga(ch, chiave, riga),
  maniGlobale: (chiave, riga) => globaleDelController(chiave, riga),
  master: (volume) => {
    masterLive = volume;
    live.manda({ tipo: 'master', volume });
  },
  masterVero: () => live.stato?.master,
  tempo: (bpm) => live.manda({ tipo: 'tempo', bpm }),
  bpm: () => bpmSet() ?? 120,
  goLive: () => goLive(),
  linguettaAttuale: () => cue.linguetta,
  linguetta: () => {
    const quale = cue.cambiaLinguetta();
    const brano = cue.brano;
    return { quale, nome: brano ? B.testa(brano.modello).brano || brano.file : null };
  },
  scena: (delta) => muoviScena(delta),
  scenaNome: (delta) => {
    const l = statoBeat().pendente ?? statoBeat().suona;
    return l ? l.beat.scene[l.beat.indice + delta]?.nome ?? null : null;
  },
  togli: () => togliLivello(pila.selezionato ?? undefined),
  cuffia: () => (cuffia.stato.codice ? fermaCuffia() : provaInCuffia()),
  inCuffia: () => !!cuffia.stato.codice,
  paracadute: () => lanciaParacadute(),
  registra: (bytes) => {
    if (!moviola.acceso) return;
    const d = midiPerRegistro(bytes);
    if (d) moviola.scrivi('controller', 'midi', d);
  },
  tastoSegna: () => (preferenze.moviola ? (preferenze.moviolaTastoController ?? null) : null), // spenta la MOVIOLA, quel tasto fa il suo mestiere
  segna: () => {
    if (!moviola.segna()) cue.avviso(it.moviola.spenta);
  },
  paracaduteCarica: (on) => $('paracadute').classList.toggle('carica', on),
  passoCarica: (on) => $('passa-brano').classList.toggle('carica', on), // tasto 3 tenuto: la barra del pulsante si riempie come col clic
  passoScattato: () => {
    $('passa-brano').classList.remove('carica');
    scattato($('passa-brano'));
  },
  scritta: (testo) => mostraScritta(testo),
  riga: (testo) => mostraRiga(testo),
  tocca: (id) => pila.tocca(id),
  inAttesa: () => !inTest && mappa && livelliLive.some((l) => l.a === null && l.da !== null && cicloDi(mappa, performance.timeOrigin + performance.now()) < l.da),
  paracaduteAperto: () => paracaduteAperto,
  avviso: (testo) => cue.avviso(testo, { persistente: true }),
  calibrazione: () => preferenze.controller,
  // nel SYNTH il controller comanda il synth (se la preferenza lo vuole; con SHOW acceso, mai: il controller resta sul LIVE)
  nelSynth: () => vista === 'synth' && (preferenze.controller?.nelSynth ?? 'segue') !== 'live',
  nelSynthPreferenza: () => preferenze.controller?.nelSynth ?? 'segue',
  nelSynthScegli: (v) => window.cutx.salvaPreferenze({ controller: { ...preferenze.controller, nelSynth: v } }),
  synth: synth.perControllo(),
  salvaCalibrazione: (c) => window.cutx.salvaPreferenze({ controller: { ...preferenze.controller, ...c } }),
  faderScegli: (effetto) => window.cutx.salvaPreferenze({ controller: { ...preferenze.controller, fader: effetto } }),
});
const paginaController = new PaginaController(controllerMidi);
// R del CH8: se NEW ha del testo e non c'è una clip armata da mandare, R8 manda NEW (entra al prossimo ciclo, in fase). Altrimenti R fa il suo.
async function premiRCanale(ch) {
  if (ch === chDelTipo(canaliConfig, '') && ['', 'LIVE'].includes(statoCanali.azioneR(ch)) && (await pila.mandaNew())) return;
  eseguiCanali(statoCanali.premiR(ch));
}
griglia = new Griglia($('canali-griglia'), {
  inMano: (ch) => mettiInMano(ch),
  scegli: (ch, k) => scegliCanale(ch, () => statoCanali.scegliAlt(ch, k)),
  premiR: (ch) => (mettiInMano(ch), premiRCanale(ch)),
  tieniR: (ch) => (mettiInMano(ch), eseguiCanali(statoCanali.tieniR(ch))),
  cuffia: (ch) => (mettiInMano(ch), eseguiCanali(statoCanali.premiS(ch, 'schermo'))),
  cuffiaSu: (ch) => eseguiCanali(statoCanali.rilasciaS(ch, 'schermo')),
  mute: (ch) => (mettiInMano(ch), eseguiCanali(statoCanali.mute(ch))),
  fader: (ch, v) => eseguiCanali(statoCanali.sliderSchermo(ch, v)), // lo slider a schermo comanda subito; il fader fisico si riaggancia
});
// Il tasto NEXT di una card del CUE (l'unico gesto che la porta in NEXT): sceglie quella clip per il suo CH, ricliccato toglie la scelta.
// Guardare una card, scrivere o navigare nel CUE non arma niente.
cue.suNext = (carta) => {
  const id = cue.idDiCarta(carta);
  if (!id) return;
  impostaBranoCanali();
  if (statoCanali.alternaId(id)) aggiornaCanali();
};
let trackAvvisatoA = null; // TRACK: quando ho avvisato che il PROSSIMO ha modifiche
let nanoBloccato = false; // solo nelle prove: ignora un nano vero collegato
let nanoVisto = false; // il nano è stato collegato in questa sessione: resta così fino alla chiusura (un cavo che balla non cambia le pagine dell'X-Touch)
const nano = new Nano({
  fader: (ch, v) => (mettiInMano(ch), eseguiCanali(statoCanali.fader(ch, v))), // agganciato solo quando passa dal valore vero
  manopola: (ch, pos) => scegliCanale(ch, () => statoCanali.scegli(ch, pos)),
  // ogni tasto di un canale sul nano porta anche l'X-Touch su quel canale (FOCUS: i tasti 1–8 e le manopole)
  premiR: (ch) => (mettiInMano(ch), premiRCanale(ch)),
  tieniR: (ch) => (mettiInMano(ch), eseguiCanali(statoCanali.tieniR(ch))),
  cuffia: (ch) => (mettiInMano(ch), eseguiCanali(statoCanali.premiS(ch, 'nano'))),
  cuffiaSu: (ch) => eseguiCanali(statoCanali.rilasciaS(ch, 'nano')),
  mute: (ch) => (mettiInMano(ch), eseguiCanali(statoCanali.mute(ch))),
  goAll: () => eseguiCanali(statoCanali.goAll()),
  cambio: () => avviaCambio(), // PLAY tenuto 1 s
  track: async (verso) => {
    // il PROSSIMO ha modifiche non salvate: la prima volta avviso e non apro; ripremuto entro 2 s apre (le butta)
    const g = guardiaTrack(!!cue.slot.prossimo?.sporco, trackAvvisatoA, performance.now());
    trackAvvisatoA = g.avvisatoA;
    if (g.avvisa) return void cue.avviso(it.nano.prossimoModificato);
    const scrivo = document.activeElement?.closest?.('.cm-editor, textarea, input, [contenteditable]') ? document.activeElement : null; // un editor in cui sto scrivendo
    const nome = await cueBranoVerso(verso);
    if (scrivo?.isConnected && document.activeElement !== scrivo) scrivo.focus(); // il fuoco resta lì
    cue.avviso(nome ? it.nano.prossimo.replace('{nome}', nome) : it.nano.nessunBrano);
  },
  set: () => cue.cambiaLinguetta(),
  marker: (verso) => muoviScena(verso),
  cycle: () => {
    const n = { 4: 8, 8: 1, 1: 2, 2: 4 }[entraTra] ?? ENTRA_TRA_BASE;
    scegliEntraTra(n, true);
    mostraGrande(it.nano.entraTra.replace('{n}', n));
  },
  stop: () => (cambioInCorso ? fermaCambio() : stopNano()), // STOP congela il CAMBIO
  tieniStop: () => lanciaParacadute(),
  stopCarica: (on, ms) => {
    const e = $('paracadute');
    e.querySelector('.carica').style.transitionDuration = on ? `${ms}ms` : '';
    e.classList.toggle('carica', on);
  },
  rec: () => (vista === 'synth' ? synth.avviaRec() : cue.avviso(it.nano.recSoloSynth)),
  collegato: (si) => {
    $('nano-stato').hidden = !si;
    if (si && !nanoBloccato) nanoVisto = true;
    eseguiCanali(statoCanali.lasciaTutteS()); // un S che era giù non farà più il rilascio
    statoCanali.sganciaTutti(); // un nano appena collegato ha i fader dove li ha lasciati: si riagganciano
    aggiornaCanali();
  },
  ultimo: (hex, capito) => { $('nano-stato').textContent = `nano · ${hex}${capito ? '' : ' (non capito)'}`; },
});
if (!inTest) nano.avvia();
setInterval(aggiornaCanali, 250);
setInterval(() => nano.luci(), 100); // il lampeggio delle luci del nano (veloce = 200 ms) // i conti alla rovescia e quello che il motore ha cambiato da solo
// Canali e pila si vedono sempre insieme (codice sopra, mixer sotto): i vecchi tasti «canali / pila» restano nascosti solo per le prove.
for (const b of document.querySelectorAll('#vista-live [data-vista]')) b.onclick = () => {};
// La postazione ha due modi: «suono» (pannello chiuso a linguetta, mixer grande) e «compongo» (pannello aperto, mixer a striscia).
const postazione = document.querySelector('.postazione');
function impostaModo(compongo, salva = true) {
  postazione.classList.toggle('compongo', compongo);
  postazione.classList.toggle('mixer-stretto', compongo);
  $('browser-linguetta').textContent = compongo ? '‹' : '›';
  if (salva) localStorage.setItem('cutx.modo', compongo ? 'compongo' : 'suono');
}
impostaModo(localStorage.getItem('cutx.modo') !== 'suono', false);
$('browser-linguetta').onclick = () => impostaModo(!postazione.classList.contains('compongo'));
for (const b of document.querySelectorAll('.schede [data-scheda]')) b.addEventListener('click', () => !postazione.classList.contains('compongo') && impostaModo(true));
$('mixer-tasto').onclick = () => postazione.classList.toggle('mixer-stretto');
paginaCanali = new PaginaCanali({ config: () => canaliConfig, errori: () => canaliErrori, vivo: liveAcceso, salva: salvaCanali, ripristina: ripristinaCanali });
caricaCanali();
const specchio = new Specchio($('specchio'));
setInterval(() => specchio.aggiorna(controllerMidi), 100);
const specchioSynth = new Specchio(synth.specchioEl, { synth: true });
setInterval(() => specchioSynth.aggiorna(controllerMidi), 100);
// i numeri ②–⑦ sulle card compaiono solo con il controller collegato
controllerMidi.quandoCambia(() => document.querySelector('.postazione').classList.toggle('con-controller', controllerMidi.collegato));
controllerMidi.collega();
// colpi.cutx dallo stash (se non c'è si crea con i predefiniti): al primo giro e ogni volta che lo stash cambia
async function caricaColpi() {
  controllerMidi.colpi.carica(await window.cutx.leggiColpi().catch(() => null));
}
caricaColpi();
controllerPronto = true;

setInterval(mostra, 100);
mostra();
mostraTempo();
let synthCaricato = false;
function applicaPreferenze(p) {
  const dissPrima = preferenze.dissolvenzaEntrata;
  const strisciaPrima = preferenze.striscia;
  preferenze = p;
  if (!synthCaricato) {
    synthCaricato = true;
    synth.carica(p.synthUltimo); // il SYNTH riparte dall'ultimo suono
    synth.drum.carica(p.drumUltimo); // e la scheda DRUM dall'ultima griglia
  }
  controllerMidi.ricaricaTabella();
  if (p.striscia !== strisciaPrima) live.manda({ tipo: 'strisce-on', on: p.striscia !== false });
  if (p.dissolvenzaEntrata !== dissPrima) scegliDiss(p.dissolvenzaEntrata ?? 0); // il valore delle impostazioni è anche quello del CUE
  pila.scritturaAMacchina = p.scritturaAMacchina !== false;
  maniControllo.sensibilita = maniPref().sensibilita; // sensibilità e durata dell'aggancio si cambiano anche mentre la mano comanda
  maniControllo.aggancioMs = maniPref().aggancioMs;
  maniControllo.zona = maniPref().zona ?? ZONA_TUTTA;
  maniVista.mostraZona(maniPref().zona ?? null);
  $('paracadute').hidden = p.paracadute === false;
  moviola.imposta(!!p.moviola);
  live.manda({ tipo: 'moviola', on: !!p.moviola });
  $('moviola-spia').hidden = !p.moviola;
  document.body.classList.toggle('senza-gatto', p.gatto === false);
  document.body.classList.toggle('senza-insegna', p.insegna === false);
  aiuto.aggiorna(p);
  imp.disegna();
  if (browser?.scheda === 'ableton') browser.cercaProgetti();
}
window.cutx.suPreferenze((p) => {
  applicaPreferenze(p);
  suoniVista?.aggiorna();
});
applicaPreferenze(await window.cutx.preferenze());
$('moviola-spia').textContent = it.moviola.spia;
$('percorso-log').textContent = `log: ${await window.cutx.percorsoLog()}`;
await apriStash(await window.cutx.stash());
// I suoni di Strudel in locale: avviso subito se mancano, e la domanda «dove li metto?» la prima volta
suoniVista = new SuoniVista({
  avvisoEl: $('avviso-suoni'),
  avvisoTesto: $('avviso-suoni-testo'),
  avvisoBottone: $('avviso-suoni-azione'),
  impEl: $('imp-suoni'),
  apriImpostazioni: () => {
    impostazioni(true);
    imp.vai('suoni');
  },
  logEvento: (livello, testo) => window.cutx.logEvento(livello, 'suoni', testo),
});
await suoniVista.inizia();

// Le mani accese di serie (sperimentale): partono dopo lo stash e il resto. Spento di fabbrica.
if (maniPref().acceso) accendiMani();
