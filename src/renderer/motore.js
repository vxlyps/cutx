// Motore audio: gira in un processo suo, nascosto, in due copie uguali.
// - live: comanda il tempo, suona sulle casse, pubblica la mappa del tempo alla cuffia;
// - cuffia: segue la mappa del live e suona sul jack, allo stesso istante.
// Ognuno valuta il codice da solo. L'interfaccia manda il codice e non aspetta niente.
import { eventiDaHap } from './striscia.js';
import { eNomeBeat } from './nomi.js';
import { CEILING, creaLimiter, microEntrata } from './limiter.js';
import { CICLI_RAMPA, gradiniRampa } from './passaggio.js';
import { scegliAttese, togliRampa } from './attese.js';
import { applica as applicaCoda, applicaGlobali, commuta, limitaGlobali, eScorrevole, imposta as impostaVoce, leggiVoce, numeroDi, togli as togliVoce, valoreDi, valoreLetterale, valoreScivolato } from './coda.js';
import { evalScope, getTrigger, noteToMidi, repl, setTime, signal, silence, stack, State, TimeSpan } from '@strudel/core';
import { transpiler } from '@strudel/transpiler';
import {
  getAudioContext,
  getLoadedBuffer,
  getSampleBuffer,
  getSampleInfo,
  getSound,
  getSuperdoughAudioController,
  initAudio,
  registerSynthSounds,
  samples,
  webaudioOutput,
} from '@strudel/webaudio';
import { Orologio, cpsDi, risolvi } from './tempo.js';
import { elencoUscite, impostaUscita } from './uscite.js';
import { Riproduttore, TICK_S } from './riproduttore.js';
import { Sentinella, Anello } from './ascolto.js';
import { avviaOnda } from './sfondo.js';
import { suoniNuovi } from './suoni-nuovi.js';
import { caricaSuoniStrudel } from './suoni-strudel.js';
import { annulla, filtroEntra, filtroEsce, programma, taglia } from './dissolvenza.js';
import { chiEsce } from './transizioni.js';
import { ancora, confineGriglia, liveVuoto, spostaScivolate, ultimoSullaFrase, zeroDaFase, zeroDi } from './ancora.js';
import { daFarEntrare } from './drop.js';
import { N_CH_MIXER, applicaMessaggioCh, chNeutro, guadagnoLivello } from './mixer.js';
import { guasto, sicuro } from './guasto.js';

const RUOLO = new URLSearchParams(location.search).get('ruolo') === 'live' ? 'live' : 'cuffia';
const LIVE = RUOLO === 'live';
const MAPPA_OGNI_MS = 1000;
const CPS_INIZIALE = 0.5; // come Strudel: 120 BPM in 4/4

const ac = getAudioContext();
const orologio = new Orologio(ac);
const pronto = (async () => {
  await evalScope(
    import('@strudel/core'),
    import('@strudel/mini'),
    import('@strudel/tonal'),
    import('@strudel/webaudio'),
    import('@strudel/codemirror'),
    import('@strudel/draw'),
  );
  await registerSynthSounds();
  await initAudio();
  installaLimiter();
})();

// IL GUARDIANO — il limiter sull'uscita (limiter.js): sta fra il volume generale e le casse (o le cuffie: ce l'ha anche la cuffia,
// perché il SYNTH può fare risonanze e distorsioni che farebbero male). La cuffia ha in più un volume proprio, prudente nel SYNTH.
let limiter = null; // { compressore, analisi, ingresso }
let porta = null; // GainNode dopo il limiter: chiuso per un attimo durante il cambio di uscita
let volumeCuffia = null; // cuffia: GainNode prima del limiter
let volumeCuffiaVoluto = 1; // e dove deve arrivare (leggere .value di un parametro che sfuma non dà il valore finale)
let guadagnoProva = null; // cuffia: GainNode a parte per il preascolto (volume della clip × volume del CH), prima del volume della cuffia
let guadagnoProvaVoluto = 1;
function installaLimiter() {
  if (!limiter) {
    const l = creaLimiter(ac);
    const analisi = new AnalyserNode(ac, { fftSize: 2048, smoothingTimeConstant: 0 }); // solo per le prove: il picco vero in uscita
    if (!LIVE) {
      volumeCuffia = new GainNode(ac, { gain: volumeCuffiaVoluto });
      volumeCuffia.connect(l.ingresso);
      guadagnoProva = new GainNode(ac, { gain: guadagnoProvaVoluto });
      guadagnoProva.connect(volumeCuffia);
    }
    // la porta: l'ultimo nodo prima delle casse. Si chiude un attimo quando l'uscita audio cambia (scheda riattaccata), così il cambio non schiocca.
    porta = new GainNode(ac, { gain: 1 });
    l.uscita.connect(porta).connect(ac.destination);
    l.uscita.connect(analisi);
    analisi.connect(new GainNode(ac, { gain: 0 })).connect(ac.destination); // senza arrivare all'uscita l'analizzatore non lavora
    limiter = { compressore: l.compressore, analisi, ingresso: guadagnoProva ?? l.ingresso };
  }
  collegaLimiter();
}
// Il volume generale di superdough (destinationGain) passa dal limiter. Se l'uscita di superdough viene rifatta (controller.reset(),
// la cuffia lo fa a ogni stop) il nodo nuovo va dritto alle cuffie: qui lo si rimette in strada.
function collegaLimiter() {
  const dg = getSuperdoughAudioController().output.destinationGain;
  try {
    dg.disconnect(ac.destination); // le altre prese (onda, sentinella) restano
  } catch {
    // già staccato
  }
  dg.connect(limiter.ingresso);
}
// Il picco (lineare) dell'ultimo blocco in uscita, dopo il limiter.
function piccoUscita() {
  if (!limiter) return null;
  const d = new Float32Array(limiter.analisi.fftSize);
  limiter.analisi.getFloatTimeDomainData(d);
  return d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
}

let misuraMaster = null; // la MOVIOLA: il timer che misura il master (in cima: un messaggio può arrivare prima che il modulo sia tutto letto)
const porte = {}; // controllo, live o cuffia → MessagePort
const manda = (a, m) => porte[a]?.postMessage(m);

// La MOVIOLA: il picco e il livello medio (RMS) del master, uno per secondo. Si legge l'analizzatore che c'è già (in derivazione dall'uscita, non tocca
// il suono) ogni 40 ms con il suo blocco di 2048 campioni, così il secondo è coperto tutto; il conto si fa qui, sul thread della pagina, mai su quello audio.
function misuraMasterOnOff(on) {
  if (!LIVE || !!misuraMaster === !!on) return;
  if (!on) {
    clearInterval(misuraMaster.timer);
    misuraMaster = null;
    return;
  }
  const blocco = new Float32Array(2048);
  const m = { picco: 0, somma: 0, campioni: 0, ultimo: performance.now(), timer: null };
  m.timer = setInterval(() => {
    if (!limiter) return;
    limiter.analisi.getFloatTimeDomainData(blocco);
    for (const x of blocco) {
      const a = Math.abs(x);
      if (a > m.picco) m.picco = a;
      m.somma += x * x;
    }
    m.campioni += blocco.length;
    if (performance.now() - m.ultimo >= 1000) {
      manda('controllo', { tipo: 'livello-master', picco: m.picco, medio: Math.sqrt(m.somma / m.campioni) });
      m.picco = 0;
      m.somma = 0;
      m.campioni = 0;
      m.ultimo = performance.now();
    }
  }, 40);
  misuraMaster = m;
}

// L'onda per lo sfondo «oscilloscopio» del proiettore: l'analizzatore esiste solo finché la finestra dell'uscita lo chiede
// (spento non costa niente) e sta in derivazione dall'uscita: non tocca il suono.
let fermaOnda = null;
function onda(accesa) {
  if (!LIVE || !!fermaOnda === accesa) return;
  if (!accesa) {
    fermaOnda();
    fermaOnda = null;
    return;
  }
  fermaOnda = avviaOnda({ ac, sorgente: getSuperdoughAudioController().output.destinationGain, invia: (dati) => manda('uscita', { tipo: 'onda', dati }) });
}

let errore = null; // della configurazione
let offsetMs = 0;
let eco = false; // per il misuratore: dico quando ho suonato ogni evento
let mappaLive = null; // cuffia: l'ultima mappa ricevuta, in tempo assoluto
let livelliLive = []; // cuffia: i livelli live, per il futuro mix cuffia/live
let udibile = true;
let inPausa = false; // cuffia: il contesto audio è sospeso (pausa dell'ascolto)
let mix = 0; // cuffia: 0 = solo la prova; il mix col live arriva in fase 4 (fader dell'APC)

// Cuffia: una prova sola. Live: una pila di livelli, ognuno con la sua finestra di cicli.
let prova = { codice: '', nome: null, provenienza: null };
let codaCuffia = []; // l'ultima coda (effetti delle manopole) messa sulla prova in cuffia
let anteprimaId = 0; // per fermare da soli solo l'anteprima che sta ancora suonando
// Cuffia: la clip ancorata che si sta provando (ancora.js), { chiave, zero, pattern } col pattern compilato; null = niente ancora.
let ancorata = null;
const zeroCuffia = () => (rip.mappa ? ultimoSullaFrase(rip.cicloAl(ac.currentTime), mappaLive?.ancoraFrase ?? 0) : 0);
// L'uno del live è rinato: la clip in cuffia si rimette in fase con la frase nuova.
function riallineaCuffia() {
  if (!ancorata) return;
  ancorata.zero = zeroCuffia();
  if (!prova.codice) return; // la cuffia è ferma: non si fa ripartire niente
  prova.zero = ancorata.zero;
  rip.pattern = ancora(ancorata.pattern, ancorata.zero);
}
let livelli = []; // { id, nome, provenienza, codice, pattern, da, a, richiesto, volume, muto }
let prossimoLivello = 1;

// Solo per quello che si vede (barra, proiettore): il ciclo di Strudel non si tocca mai.
let ancoraFrase = 0; // ciclo in cui la frase vale 1
let inizioSet = null; // epoca in cui è partito il primo livello live

// --- valutazione: il repl di Strudel compila e basta, a tempo suona il riproduttore ---

let erroreValutazione = null;
const compilatore = repl({
  transpiler,
  defaultOutput: webaudioOutput,
  getTime: () => ac.currentTime,
  onEvalError: (e) => (erroreValutazione = String(e.message ?? e)),
});
const rip = new Riproduttore(ac, getTrigger({ getTime: () => ac.currentTime, defaultOutput: webaudioOutput }));

// { pattern, cps } oppure { errore }. cps c'è se il codice chiede un tempo nuovo (setcpm).
let coda = Promise.resolve();
function compila(codice) {
  const lavoro = coda.then(async () => {
    await pronto;
    erroreValutazione = null;
    // setcpm e cpm() vedono il tempo attuale; il tempo nuovo lo applica solo il live.
    const cps = rip.mappa?.cps ?? CPS_INIZIALE;
    compilatore.scheduler.cps = cps;
    const pattern = codice.trim() ? await compilatore.evaluate(codice, false) : silence;
    setTime(() => (rip.mappa ? rip.ciclo(ac.currentTime) : 0));
    if (erroreValutazione || !pattern) return { errore: erroreValutazione ?? 'valutazione fallita' };
    return { pattern, cps: compilatore.scheduler.cps !== cps ? compilatore.scheduler.cps : null };
  });
  coda = lavoro.catch(() => {});
  return lavoro;
}

// Il precarico (solo il live): i campioni di un pezzo che sta per essere mandato (provato in cuffia, scelto nel CUE, il beat del brano aperto
// e del prossimo) si caricano prima, così al GO LIVE il primo colpo c'è. Si carica un file alla volta, e solo fino a un tetto di memoria:
// un campione in memoria pesa circa il doppio del suo WAV a 16 bit.
const TETTO_PRECARICO = 1024 ** 3; // 1 GB di audio decodificato
let precaricati = 0;
let tettoDetto = false;
async function precarica(codice) {
  if (!LIVE || !codice?.trim()) return;
  const c = await compila(codice);
  if (c.errore) return;
  let colpi;
  try {
    colpi = c.pattern.queryArc(0, 16);
  } catch {
    return;
  }
  const visti = new Set();
  for (const hap of colpi) {
    const v = hap.value;
    if (!v || typeof v.s !== 'string') continue;
    const suono = getSound(v.bank ? `${v.bank}_${v.s}` : v.s);
    if (suono?.data?.type !== 'sample') continue;
    try {
      const { url } = getSampleInfo(v, suono.data.samples);
      if (!url || visti.has(url) || getLoadedBuffer(url.replace('#', '%23'))) continue;
      visti.add(url);
      if (precaricati > TETTO_PRECARICO) {
        if (!tettoDetto) console.warn(`live: precarico fermo a ${Math.round(precaricati / 1024 ** 2)} MB: il resto si carica al primo uso`);
        tettoDetto = true;
        return;
      }
      const { buffer } = await getSampleBuffer(v, suono.data.samples);
      precaricati += buffer.length * buffer.numberOfChannels * 4;
    } catch {
      // un file che non si legge lo dirà il go live
    }
  }
}

// I suoni che il codice chiede (nei primi cicli) e che nessuno ha caricato (bd, sd… se non sono nello stash): superdough li salta
// in silenzio e sulla console, quindi si dice all'interfaccia, che lo scrive sotto la testa del CUE.
function avvisaSuoniMancanti(pattern, nome) {
  const mancanti = new Set();
  try {
    for (const hap of pattern.queryArc(0, 16)) {
      const v = hap.value;
      if (!v || typeof v.s !== 'string' || ['-', '~', '_'].includes(v.s)) continue;
      if (!getSound(v.bank ? `${v.bank}_${v.s}` : v.s)) mancanti.add(v.s);
    }
  } catch {
    // un pattern che non si lascia interrogare lo dirà il riproduttore
  }
  if (mancanti.size) manda('controllo', { tipo: 'suoni-mancanti', ruolo: RUOLO, nome: nome ?? null, suoni: [...mancanti] });
}

// Un errore lascia suonare quello che c'era: si risponde con l'errore e basta.
async function valuta(codice, etichetta = {}) {
  const c = await compila(codice);
  if (c.errore) return c.errore;
  avvisaSuoniMancanti(c.pattern, etichetta.nome);
  if (!LIVE) {
    // più clip insieme in cuffia (due S tenuti): i loro pattern si sommano, ognuno col suo codice
    for (const altra of etichetta.altri ?? []) {
      const ca = await compila(altra.codice);
      if (ca.errore) return ca.errore;
      avvisaSuoniMancanti(ca.pattern, altra.nome);
      c.pattern = stack(c.pattern, ca.pattern);
    }
    anteprimaId++;
    if (etichetta.anteprima) {
      // Anteprima (progetti Ableton): parte subito e suona una volta sola. Il pattern si sposta in modo che il suo
      // ciclo 0 cada fra ~150 ms, e la sorgente dura quanti sono i suoi cicli; poi il motore si ferma da solo,
      // così il ▶ dell'interfaccia torna com'era (lascia finire i suoni già partiti: niente tagli).
      const { cicli, audioS = 0 } = etichetta.anteprima;
      const cps = rip.mappa ? rip.cpsAl(ac.currentTime) : CPS_INIZIALE;
      const inizio = (rip.mappa ? rip.cicloAl(ac.currentTime) : 0) + 0.15 * cps;
      // (la fine è un millesimo di ciclo prima: un inizio che cade sul confine, a meno di un arrotondamento, non è più dentro)
      rip.sorgenti = [{ pattern: c.pattern.late(inizio), da: inizio, a: inizio + cicli - 0.001 }];
      const id = anteprimaId;
      setTimeout(() => {
        if (id !== anteprimaId) return;
        prova = { codice: '', nome: null, provenienza: null };
        rip.pattern = silence;
      }, (Math.max(cicli / cps, audioS) + 0.5) * 1000);
    }
    // La stessa clip tiene la sua fase anche se la modifico; un'altra clip (o scena) riparte dall'ultimo giro da 4.
    const chiave = etichetta.ancora ? `${etichetta.nome}\n${etichetta.provenienza}` : null;
    ancorata = chiave === null ? null : { chiave, zero: ancorata?.chiave === chiave ? ancorata.zero : zeroCuffia(), pattern: c.pattern };
    if (!etichetta.anteprima) rip.pattern = ancora(c.pattern, ancorata?.zero ?? 0);
    prova = { codice, nome: etichetta.nome ?? null, provenienza: etichetta.provenienza ?? null, anteprima: !!etichetta.anteprima, ancora: !!ancorata, zero: ancorata?.zero ?? 0, altri: (etichetta.altri ?? []).length };
    codaCuffia = [];
    return null;
  }
  // Live, subito: un livello solo al posto di tutti (test di sfasamento, prova automatica).
  for (const l of livelli) liberaGuadagno(l.id);
  livelli = codice.trim() ? [nuovoLivello(codice, c.pattern, etichetta, -Infinity)] : [];
  if (c.cps) cambiaTempo(c.cps, 'subito');
  iniziaSet(rip.prossimoConfine());
  aggiornaLivelli();
  return null;
}

// scritto = il codice si è già visto scrivere (jam, modifiche sul posto, paracadute): niente macchina da scrivere.
function nuovoLivello(codice, pattern, { nome, provenienza, scritto = false } = {}, da) {
  return {
    scritto,
    id: prossimoLivello++,
    nome: nome ?? 'scratch',
    provenienza: provenienza ?? '',
    codice,
    pattern, // quello che suona: la base con la coda sopra, spostata di `zero`
    base: pattern, // il codice compilato, senza coda e mai ancorato
    zero: 0, // il ciclo da cui il suo giro comincia (ancora.js); 0 = il tempo del set com'è
    coda: [], // ['.lpf(1200)', …]: coda.js
    inizio: 0, // dove finisce il preambolo del brano nel codice (il proiettore può nasconderlo)
    codaErrore: null,
    codaSporca: false,
    codaRitmica: false, // il prossimo rifacimento della coda tocca il ritmo: sul battito
    commuta: null, // { B, vecchio, nuovo } mentre un cambio ritmico aspetta il suo battito
    scivolate: {}, // chiave → { da, a, t0, t1 }: i numeri che stanno scivolando
    da,
    a: Infinity,
    richiesto: orologio.epoca(ac.currentTime),
    volume: 1,
    muto: false,
    sfuma: null, // { verso: 'entra' | 'esce', da, a, filtro } finché dura una dissolvenza
  };
}

// Una dissolvenza di un livello, da un ciclo e per tot cicli (dissolvenza.js). Senza cicli non fa niente: di botto, come sempre.
function dissolvi(l, verso, da, cicli, filtro, partenzaHz) {
  if (!LIVE || !(cicli > 0) || !Number.isFinite(da) || !rip.mappa) return;
  const g = guadagnoDi(l);
  programma({ ac, fade: g.fade, lp: g.lp, hp: g.hp }, { verso, da: rip.tempo(da), fine: rip.tempo(da + cicli), filtro, partenzaHz });
  l.sfuma = { verso, da, a: da + cicli, filtro };
}
// Una dissolvenza che non serve più (il livello rientra, o è sparito): i nodi tornano aperti.
function annullaDissolvi(l) {
  const g = guadagni.get(l.id);
  if (g) annulla({ ac, fade: g.fade, lp: g.lp, hp: g.hp });
  l.sfuma = null;
}
// La transizione tra due brani (transizioni.js) come arriva dal controllo: { tipo, cicli, hz, tieni }, o null.
function transizioneDi(x) {
  if (!x || (x.tipo !== 'sweep' && x.tipo !== 'cut')) return null;
  const cicli = x.tipo === 'cut' ? 0 : Math.max(1, Math.min(32, Math.round(Number(x.cicli) || 0)));
  const hz = Math.max(20, Math.min(1000, Number(x.hz) || 150));
  return { tipo: x.tipo, cicli, hz, tieni: Array.isArray(x.tieni) ? x.tieni.filter(Number.isInteger) : [] };
}
const dissolvenzaDi = (d) => ({ cicli: Math.max(0, Math.round(Number(d?.cicli) || 0)), entra: filtroEntra(d?.tipo), esce: filtroEsce(d?.tipo, d?.filtroUscita) });

// --- la coda (coda.js): le voci si mettono sul pattern già compilato, senza rivalutare il codice ---
// Il riproduttore interroga finestre di tempo una dopo l'altra: cambiare il pattern fra due giri non perde e non raddoppia eventi.
// Mentre si gira una manopola i cambi arrivano a raffica: il pattern si rifà al massimo 25 volte al secondo (l'ultimo valore vince).
const CODA_MIN_MS = 40;
let codaUltima = 0;
let codaTimer = null;
let ricostruzioni = 0; // per le prove: quante volte si è rifatto un pattern

// Il battito successivo (un quarto di ciclo) che non è ancora stato programmato.
// `g` = la griglia in cicli (¼ = un battito, ⅛ = mezzo battito): i colpi del controller entrano e escono su quella.
const battitoDopo = (g = 0.25) => Math.ceil((rip.fine ?? rip.ciclo(ac.currentTime)) / g - 1e-9) * g;

// Una micro-dissolvenza sulle code del vecchio, prima del cambio: scende in 10 ms e risale appena prima del battito (l'attacco del nuovo non si tocca).
function micro(l, ciclo) {
  const g = guadagni.get(l.id);
  if (!g?.micro || !rip.mappa) return;
  const t = rip.tempo(ciclo);
  const param = g.micro.gain;
  if (t - 0.014 < ac.currentTime) return;
  param.setValueAtTime(1, t - 0.014);
  param.linearRampToValueAtTime(0, t - 0.004);
  param.linearRampToValueAtTime(1, t - 0.0005);
}

// Le righe globali (il fader, i colpi «su tutto»): all(x => x.lpf(1920)). Il motore le mette su ogni livello, dopo la sua coda.
// Il VUOTO è una riga come le altre, ma vale solo per i canali che nomina (e lo dice).
const globali = new Map(); // chiave → { riga, ch: canali o null (tutti) }
const globaliPer = (l) => [...globali.values()].filter((g) => !g.ch || g.ch.includes(l.ch)).map((g) => g.riga);
let breakFattore = 1; // il «break» del fader: tutti le clip tranne il beat (per ora il primo livello) a questa frazione del volume
function mandaGlobali() {
  const righe = [...globali.values()].map((g) => (g.ch ? `${g.riga} // drum e bass` : g.riga));
  manda('controllo', { tipo: 'globali', righe });
  manda('uscita', { tipo: 'globali', righe: righe.filter((r) => !/\/\/ mano\s*$/.test(r)) }); // la riga delle mani (sperimentale) per ora non va sul proiettore
}
const idBeat = () => livelli.find((x) => x.a === Infinity)?.id ?? null;
// il beat vero (il livello «beat», anche mentre cambia scena); se non c'è, il primo livello come prima
const eBeatVera = (l) => eNomeBeat(l.nome) || (!livelli.some((x) => eNomeBeat(x.nome) && x.a === Infinity) && l.id === idBeat());

function metteCoda(l) {
  const r0 = applicaCoda(l.base, l.coda, { scivolate: spostaScivolate(l.scivolate, l.zero), segnale: signal });
  if (r0.errore) {
    l.codaErrore = r0.errore; // continua la versione di prima
    return;
  }
  const mie = globaliPer(l);
  const r = mie.length ? applicaGlobali(r0.pattern, limitaGlobali(mie, l.codice, l.coda)) : r0;
  if (r.errore) {
    l.codaErrore = `riga globale: ${r.errore}`;
    return;
  }
  l.codaErrore = null;
  const nuovo = ancora(r.pattern, l.zero); // prima gli effetti, poi l'ancora (ancora.js); il cambio sul battito resta in tempo del set
  if (l.codaRitmica && rip.mappa) {
    // un effetto ritmico (fast, rev…): entra sul battito successivo, il vecchio e il nuovo non si sovrappongono mai
    // un cambio già in attesa del suo battito prende anche questo; uno il cui battito è già programmato è finito: se ne parte un altro
    const pendente = l.commuta && l.commuta.B > (rip.fine ?? 0);
    const vecchio = pendente ? l.commuta.vecchio : l.commuta ? l.commuta.nuovo : l.pattern;
    const B = pendente ? l.commuta.B : battitoDopo(l.griglia ?? 0.25);
    l.griglia = undefined;
    l.commuta = { B, vecchio, nuovo };
    l.pattern = commuta(vecchio, nuovo, B);
    if (!l.sfuma) micro(l, B);
  } else if (l.commuta && l.commuta.B > (rip.fine ?? 0)) {
    l.commuta.nuovo = nuovo; // un cambio in attesa del suo battito: prende anche questo
    l.pattern = commuta(l.commuta.vecchio, nuovo, l.commuta.B);
  } else {
    l.commuta = null;
    l.pattern = nuovo;
  }
  l.codaRitmica = false;
  l.strisciaCiclo = null; // le note del ciclo si rifanno
}

// Passato il battito del cambio il pattern è solo il nuovo; passata una scivolata il numero è fermo (e si rifà il pattern senza segnale).
function ripulisciCode() {
  if (!rip.mappa) return;
  for (const l of livelli) {
    if (l.commuta && (rip.fine ?? 0) > l.commuta.B + 0.25) {
      l.pattern = l.commuta.nuovo;
      l.commuta = null;
    }
    if (l.scivolate && !l.commuta) {
      const scadute = Object.entries(l.scivolate).filter(([, g]) => (rip.fine ?? 0) > g.t1 + 0.1);
      if (scadute.length) {
        for (const [chiave] of scadute) delete l.scivolate[chiave];
        l.codaSporca = true;
        pianificaCoda();
      }
    }
  }
}

function pianificaCoda() {
  if (codaTimer) return;
  codaTimer = setTimeout(() => {
    codaTimer = null;
    codaUltima = performance.now();
    for (const l of livelli) {
      if (!l.codaSporca) continue;
      l.codaSporca = false;
      ricostruzioni++;
      metteCoda(l);
    }
    aggiornaLivelli();
  }, Math.max(0, codaUltima + CODA_MIN_MS - performance.now()));
}

// { livello, imposta: ['.lpf(1200)'], togli: ['lpf'], pulisci: true, origine: 'mano' | 'manopola', scivolata: cicli } — nell'ordine: pulisci, togli, imposta.
// Cambiata a mano (CUE, card, jam) un numero scivola in `scivolata` cicli; dalle manopole segue subito la mano. Un effetto ritmico entra sul battito.
function cambiaCoda(m) {
  let l = livelli.find((x) => x.id === m.livello && x.a === Infinity);
  if (!l && m.origine === 'manopola') {
    // un tasto tenuto (MEZZO…) e il beat cambia scena: il livello nuovo ha ereditato la coda, il rilascio va a lui
    const vecchio = livelli.find((x) => x.id === m.livello);
    if (vecchio) l = livelli.find((x) => x !== vecchio && x.nome === vecchio.nome && (x.ch ?? null) === (vecchio.ch ?? null) && x.a === Infinity);
  }
  if (!l) return;
  let coda = m.pulisci ? [] : l.coda;
  for (const chiave of m.togli ?? []) coda = togliVoce(coda, chiave);
  for (const testo of m.imposta ?? []) coda = impostaVoce(coda, testo);
  if (coda.length === l.coda.length && coda.every((t, i) => t === l.coda[i])) return;
  if (Number(m.griglia) > 0) {
    // un colpo: la modifica (anche numerica) entra e esce sulla griglia, mai a metà
    l.codaRitmica = true;
    l.griglia = Number(m.griglia);
  }
  const ora = rip.mappa ? rip.ciclo(ac.currentTime) : 0;
  const t0 = Math.max(rip.fine ?? ora, ora);
  const morbido = m.origine === 'mano' && m.scivolata > 0 && rip.mappa;
  const chiave = (t) => leggiVoce(t)?.chiave;
  const prima = new Map(l.coda.map((t) => [chiave(t), t]));
  const dopo = new Map(coda.map((t) => [chiave(t), t]));
  l.scivolate ??= {};
  for (const [k, testo] of dopo) {
    if (prima.get(k) === testo) continue;
    if (eScorrevole(testo)) {
      const nuovoValore = numeroDi(testo);
      const inCorso = l.scivolate[k];
      const vecchio = inCorso ? valoreScivolato(inCorso, t0) : valoreDi(l.coda, k) ?? valoreLetterale(l.codice, k);
      delete l.scivolate[k];
      if (morbido && vecchio !== null && vecchio !== nuovoValore) l.scivolate[k] = { da: vecchio, a: nuovoValore, t0, t1: t0 + m.scivolata };
    } else l.codaRitmica = true;
  }
  for (const [k, testo] of prima) {
    if (dopo.has(k)) continue;
    delete l.scivolate[k];
    if (!eScorrevole(testo)) l.codaRitmica = true; // togliere un effetto ritmico cambia il ritmo: sul battito
  }
  l.coda = coda;
  l.codaSporca = true;
  pianificaCoda();
}

// Un livello annullato prima di entrare (tolto, o sostituito da un altro prima del suo ciclo): il cambio di tempo che portava non
// resta in coda. Con `tieni`, chi stava uscendo per fargli posto resta a suonare (altrimenti resterebbe il silenzio).
function annullaIngresso(l, tieni) {
  if (l.tempo) rip.annullaCambio(l.tempo.ciclo, l.tempo.cps);
  l.tempo = null;
  togliRampa(rip, l.rampa, (cambi) => cambiaTempo(null, { rimetti: cambi })); // il passaggio annullato non lascia i suoi gradini: il tempo resta com'era
  l.rampa = null;
  if (tieni) {
    for (const v of l.scambiati ?? []) {
      if (!livelli.includes(v) || v.a === Infinity || v.a <= (rip.fine ?? -Infinity)) continue; // già uscito: non si può più tenere
      v.a = Infinity;
      annullaDissolvi(v);
    }
  }
  l.scambiati = null;
}

// GO LIVE: il livello entra al confine tra `cicli` cicli. Uno con lo stesso nome nello stesso CH lo sostituisce lì.
// Un livello che ne sostituisce uno con lo stesso nome ne eredita il muto (ho solo cambiato il codice). Non il beat che cambia scena:
// la scena nuova entra sempre sentita, anche se quella di prima era in muto.
const mutoEreditato = (nuovo, vecchio) => (nuovo.beat && vecchio.beat && nuovo.beat.indice !== vecchio.beat.indice ? false : vecchio.muto);

// Compila e controlla un pezzo (l'unica parte che aspetta): { c } o { errore }. Il guardiano: un codice che si rompe in uno dei primi cicli
// (un errore pigro) non entra, e quello che suona continua.
async function preparaEntra({ codice, nome }) {
  if (!rip.mappa) return { errore: 'il live si sta ancora avviando: riprova tra un attimo' };
  const c = await compila(codice);
  if (c.errore) return { errore: c.errore };
  const guasto = verificaPattern(c.pattern);
  if (guasto) return { errore: guasto };
  avvisaSuoniMancanti(c.pattern, nome);
  return { c };
}

// Il drop che segue (drop.js) si compila insieme alla salita: se è rotto lo dico subito, non a fine conto.
async function preparaPoi(m) {
  if (!m.poi) return null;
  const p = await preparaEntra(m.poi.msg);
  if (p.errore) return { errore: `la scena che viene dopo: ${p.errore}` };
  m.poi.c = p.c;
  return preparaPoi(m.poi.msg);
}

async function entra(m) {
  const p = await preparaEntra(m);
  if (p.errore) return p;
  return (await preparaPoi(m)) ?? applicaEntra(m, p.c);
}

// Il confine in cui entra o esce qualcosa «tra N cicli»: il primo punto non ancora passato della griglia da N, contata dall'uno.
const confineTra = (cicli = 1) => confineGriglia(rip.prossimoConfine(), Math.max(1, cicli), ancoraFrase);
// Lo stesso per chi entra: a live vuoto non c'è niente con cui andare a tempo, quindi si conta da adesso: «tra N» = N cicli dopo
// (con 1 il prossimo ciclo) e lì rinasce l'uno. Vale sempre, anche a live vuoto (scelta di Valerio, 3/12).
const vuotoAdesso = () => liveVuoto(livelli, rip.prossimoConfine());
const confineLancio = (cicli) => (vuotoAdesso() ? rip.prossimoConfine() + Math.max(1, cicli ?? 1) - 1 : confineTra(cicli));

// `daFisso`: il ciclo d'arrivo deciso da chi manda un gruppo (PLAY): vale per tutti allo stesso modo.
function applicaEntra({ codice, nome, provenienza, ch = null, drum, cicli = 1, scritto = false, volume, dissolvenza, coda, inizio, subito = false, griglia = 0, beat = null, alle = null, rampa = null, transizione = null, unico = false, inFrase = false, fase, poi = null, auto = false, zeroFisso = null }, c, daFisso = null) {
  // subito (il riser del fader): entra dal primo punto non ancora programmato, senza aspettare il confine del ciclo
  // (con una griglia — i colpi — entra sul primo punto della griglia)
  const vuoto = !subito && vuotoAdesso(); // va chiesto prima di toccare i livelli: un rimpiazzo li farebbe sembrare usciti
  let da = daFisso ?? (subito ? (griglia ? battitoDopo(griglia) : rip.fine ?? rip.ciclo(ac.currentTime)) : confineLancio(cicli));
  // armare il drop: se un cambio di scena è in attesa, la clip entra insieme a lui
  if (daFisso === null && Number.isFinite(alle) && alle > da - 1e-9 && alle <= da + 64) da = alle;
  const l = nuovoLivello(codice, c.pattern, { nome, provenienza, scritto }, da);
  l.ch = ch ?? null; // il CH (CH1…CH8) in cui sta: l'identità del livello è CH + nome, la stessa clip in due CH = due livelli
  l.beat = beat; // il beat porta con sé le sue scene (◀ ▶ li scorrono) e quello da cui parte: { base, indice, scene }
  l.drum = !!drum; // una clip segnata «· drum»: sotto la sua card c'è l'onda (come per il beat)
  l.auto = !!auto; // un drop entrato da solo: STOP lo può ancora trattenere finché non comincia
  l.poi = poi?.c ? { da: da + poi.dopo, m: poi.msg, c: poi.c } : null;
  if (vuoto) {
    ancoraFrase = da; // a live vuoto la frase riparte da 1 con chi entra
    pubblicaMappa();
  }
  // da dove comincia il suo giro. Va calcolato PRIMA del ciclo che segue: lì cambiano le uscite e chi aveva fatto posto (ancora.js).
  // zeroFisso: il CAMBIO ancora le parti nuove a un ciclo preciso (il suo «uno»), non al punto d'ingresso
  l.zero = Number.isFinite(zeroFisso) ? zeroFisso : subito ? 0 : Number.isFinite(fase) ? zeroDaFase(fase, ancoraFrase) : zeroDi(l, livelli, da, { inFrase, uno: ancoraFrase });
  l.pattern = ancora(l.base, l.zero);
  const d = dissolvenzaDi(dissolvenza);
  const scambi = [];
  for (const vecchio of livelli) {
    if (vecchio.nome !== l.nome || (vecchio.ch ?? null) !== l.ch || vecchio.a <= da) continue;
    // la stessa salita riscritta non sposta il drop; ogni altra scena mandata a mano lo annulla (vince il gesto)
    if (vecchio.poi && da < vecchio.poi.da) {
      if (!beat) l.poi = vecchio.poi; // riscritta dalla sua card: il messaggio non parla di scene
      else if (l.poi && vecchio.beat?.base === beat.base && vecchio.beat?.indice === beat.indice) l.poi.da = vecchio.poi.da;
    }
    vecchio.poi = null;
    // un cambio già in attesa (non è ancora entrato) viene sostituito dal nuovo: non suona mai, e il nuovo prende il suo posto
    if (vecchio.da >= da) {
      vecchio.a = vecchio.da;
      annullaIngresso(vecchio, false); // chi usciva per lui esce per il nuovo (lo trova questo stesso giro)
      l.beat ??= vecchio.beat;
      if (drum === undefined) l.drum = !!vecchio.drum;
      l.volume = vecchio.volume;
      l.muto = mutoEreditato(l, vecchio);
      l.coda = vecchio.coda;
      if (inizio === undefined && codice.startsWith(vecchio.codice.slice(0, vecchio.inizio))) l.inizio = vecchio.inizio;
      continue;
    }
    // con una dissolvenza i due livelli si scambiano: il vecchio continua e sfuma mentre il nuovo entra
    vecchio.a = Math.max(vecchio.da, da) + d.cicli;
    scambi.push(vecchio);
    l.beat ??= vecchio.beat; // un beat modificato dalla sua card resta un beat: tiene le sue scene (◀ ▶ e il passaggio di brano lo riconoscono)
    if (drum === undefined) l.drum = !!vecchio.drum; // riscritto dalla card del LIVE: resta batteria
    l.volume = vecchio.volume;
    l.muto = mutoEreditato(l, vecchio);
    l.coda = vecchio.coda; // una modifica al codice non butta via la coda
    // il preambolo (che il proiettore può nascondere) resta quello di prima finché il codice comincia uguale
    if (inizio === undefined && codice.startsWith(vecchio.codice.slice(0, vecchio.inizio))) l.inizio = vecchio.inizio;
  }
  // un CH con un tipo suona UNA clip sola: le altre dello stesso CH (nome diverso) escono dove entra la nuova, e non le lasciano niente in eredità
  // (il ciclo «stesso nome» qui sopra fa ereditare beat, coda e volume: qui no, sono clip diverse). La FREE invece impila (scratch, scratch 2…).
  if (unico && l.ch !== null) {
    for (const v of livelli) {
      if ((v.ch ?? null) !== l.ch || v.nome === l.nome || v.a <= da) continue;
      v.poi = null;
      if (v.da >= da) {
        v.a = v.da; // era in attesa: non suona mai
        annullaIngresso(v, false);
        continue;
      }
      v.a = Math.max(v.da, da) + d.cicli;
      scambi.push(v);
    }
  }
  // la transizione: sull'1 in cui entra il nuovo, tutti gli altri livelli che suonano (tranne i tenuti) cominciano a uscire,
  // con il passa-alto che parte da `hz` (lo scambio dei bassi: la cassa del vecchio se ne va con tutto il resto)
  const tr = transizioneDi(transizione);
  const altri = tr ? chiEsce(livelli, { da, nuovo: l.id, tieni: tr.tieni }) : [];
  for (const v of altri) (v.a = da + tr.cicli), (v.poi = null);
  if (Number.isFinite(inizio)) l.inizio = Math.max(0, Math.min(codice.length, inizio));
  if (Array.isArray(coda)) l.coda = coda.filter((t) => leggiVoce(t)).map((t) => leggiVoce(t).testo); // quella scritta nella sezione vince
  if (l.coda.length || globali.size) metteCoda(l);
  if (Number.isFinite(volume)) l.volume = Math.max(0, Math.min(1.5, volume)); // il volume scritto nella sezione vince
  l.sostituisce = scambi[0] ?? null; // se il guardiano deve rimettere la versione di prima
  l.scambiati = [...scambi, ...altri]; // chi esce per fargli posto: se lo tolgo prima che entri, restano
  livelli.push(l);
  l.tempo = c.cps ? { ciclo: da, cps: c.cps } : null;
  if (c.cps) cambiaTempo(c.cps, da); // il tempo del livello vale dal ciclo in cui entra
  if (rampa && rip.mappa) l.rampa = rampaTempo(da, cpsDi(Number(rampa.bpm)), Number(rampa.cicli) || CICLI_RAMPA); // passando a un brano a tempo vicino: il tempo ci arriva piano
  iniziaSet(da);
  aggiornaLivelli();
  dissolvi(l, 'entra', da, d.cicli, d.entra);
  for (const vecchio of scambi) dissolvi(vecchio, 'esce', da, d.cicli, tr ? 'hp' : d.esce, tr?.hz);
  for (const v of altri) dissolvi(v, 'esce', da, tr.cicli, 'hp', tr.hz);
  entraMorbido(l, da);
  return { da, livello: l.id };
}

// La rampa del passaggio tra due brani: dal ciclo `da` (quando entra il beat nuovo) il tempo sale o scende di un gradino a ciclo fino a `cps1`.
// Una modifica a mano del tempo ('ciclo') vince: annulla i gradini che non sono ancora arrivati.
function rampaTempo(da, cps1, cicli) {
  if (!(cps1 > 0)) return null;
  const ultimo = rip.cambiProssimi(ac.currentTime).filter((c) => c.ciclo < da).at(-1)?.cps;
  const cps0 = ultimo ?? rip.cpsAl(ac.currentTime);
  const gradini = gradiniRampa(cps0, cps1, da, cicli);
  const tolti = rip.cambiTempo.filter((c) => c.ciclo > da - 1).map((c) => ({ ...c })); // i cambi che la rampa cancella: se la rampa si annulla tornano
  cambiaTempo(null, { da, rampa: gradini });
  return { gradini, tolti };
}

// STOP (e ogni «annulla le attese»): tutto quello che non è ancora cominciato si annulla in un colpo.
// Entrate non ancora entrate (con la loro rampa e il loro setcpm; chi usciva per loro resta) e uscite la cui sfumata non è ancora partita.
// Quello che è già cominciato (una transizione partita, una dissolvenza a metà) va avanti.
function annullaAttese() {
  if (!rip.mappa) return { annullati: 0 };
  const soglia = Math.max(rip.ciclo(ac.currentTime), rip.fine ?? -Infinity);
  const { entrate, uscite } = scegliAttese(livelli, soglia, {
    salta: (l) => l.nome === 'paracadute' || l.provenienza === 'controller' || !!paracadute?.salvati.includes(l),
  });
  // prima le uscite: così chi usciva per un'entrata che si annulla non viene toccato due volte
  for (const v of uscite) {
    v.a = Infinity;
    annullaDissolvi(v);
  }
  const tempo = entrate.some((l) => l.tempo || l.rampa);
  for (const l of entrate) {
    l.a = l.da; // non suona mai
    annullaIngresso(l, true); // e quello che doveva sostituire continua a suonare
  }
  if (tempo) pubblicaMappa();
  if (entrate.length || uscite.length) aggiornaLivelli();
  return { annullati: entrate.length + uscite.length };
}

// --- il drop (drop.js) ---

// A ogni giro, prima di programmare: il drop di una salita arrivata quasi in fondo diventa un livello vero, sul suo ciclo esatto.
function faiEntrareDrop() {
  if (!LIVE || rip.fine === null) return;
  for (const l of daFarEntrare(livelli, rip.fine)) {
    const { da, m, c } = l.poi;
    l.poi = null;
    applicaEntra(m, c, Math.max(da, rip.prossimoConfine()));
  }
}

// STOP con un drop in arrivo: se ne va solo lui, la salita resta.
function tieniDrop() {
  if (!rip.mappa) return { tenuti: [] };
  const soglia = Math.max(rip.ciclo(ac.currentTime), rip.fine ?? -Infinity);
  const tenuti = [];
  const segna = (ch, beat) => tenuti.push({ ch, base: beat.base, indice: beat.indice });
  for (const l of livelli.filter((x) => x.auto && x.a === Infinity && x.da > soglia)) {
    segna(l.ch, l.beat);
    l.a = l.da;
    l.poi = null;
    annullaIngresso(l, true);
  }
  for (const l of livelli.filter((x) => x.poi && x.a === Infinity)) {
    segna(l.ch, l.poi.m.beat);
    l.poi = null;
  }
  if (tenuti.length) aggiornaLivelli();
  return { tenuti };
}

// R con un drop in arrivo: entra alla prossima battuta (mai prima che la salita abbia suonato un ciclo).
function anticipaDrop(ch) {
  const l = livelli.find((x) => x.poi && x.a === Infinity && x.ch === ch);
  if (!l) return {};
  l.poi.da = Math.min(l.poi.da, Math.max(confineTra(1), l.da + 1));
  aggiornaLivelli();
  return { da: l.poi.da };
}

// --- paracadute "CUTX, scelgo te!" ---
// Al battito successivo esce tutto ed entra il codice di emergenza, subito. I livelli tolti si
// conservano: la seconda volta escono il paracadute e rientrano loro, al ciclo successivo.
let paracadute = null; // { id, salvati: [livelli] } quando è aperto

async function lanciaParacadute(codice, dissolvenza) {
  if (paracadute) return riprendiDalParacadute(dissolvenza);
  const c = await compila(codice);
  if (c.errore) return { errore: c.errore };
  const battito = Math.ceil((rip.fine ?? rip.ciclo(ac.currentTime)) * 4) / 4;
  const d = dissolvenzaDi(dissolvenza);
  const salvati = livelli.filter((l) => l.a === Infinity);
  for (const l of salvati) l.a = Math.max(l.da, battito) + d.cicli;
  const p = nuovoLivello(codice, c.pattern, { nome: 'paracadute', provenienza: 'cutx, scelgo te!', scritto: true }, battito);
  livelli.push(p);
  paracadute = { id: p.id, salvati };
  aggiornaLivelli();
  // quello che suona esce (passa-alto che sale) mentre il paracadute entra (passa-basso che si apre), agganciati al battito
  dissolvi(p, 'entra', battito, d.cicli, d.entra);
  for (const l of salvati) dissolvi(l, 'esce', Math.max(l.da, battito), d.cicli, d.esce);
  return { da: battito, paracadute: true };
}

function riprendiDalParacadute(dissolvenza) {
  const d = dissolvenzaDi(dissolvenza);
  const confine = rip.prossimoConfine();
  const p = livelli.find((l) => l.id === paracadute.id);
  if (p && p.a === Infinity) {
    p.a = Math.max(p.da, confine) + d.cicli;
    dissolvi(p, 'esce', Math.max(p.da, confine), d.cicli, d.esce);
  }
  for (const s of paracadute.salvati) {
    const l = nuovoLivello(s.codice, s.base, { nome: s.nome, provenienza: s.provenienza, scritto: true }, confine);
    const { zero, coda, inizio, beat, ch, drum, volume, muto } = s;
    Object.assign(l, { zero, coda, inizio, beat, ch, drum, volume, muto });
    l.pattern = ancora(l.base, l.zero);
    if (l.coda.length || globali.size) metteCoda(l);
    livelli.push(l);
  }
  paracadute = null;
  aggiornaLivelli();
  for (const l of livelli) if (l.da === confine && l.a === Infinity) dissolvi(l, 'entra', confine, d.cicli, d.entra);
  return { da: confine, paracadute: false };
}

// Esce alla fine del ciclo in corso.
// Con una dissolvenza il livello continua a suonare e sfuma per tot cicli; un secondo togli (o un clic sulla card) lo salva.
function togli(id, dissolvenza, subito = false, griglia = 0, cicli = 1, daFisso = null) {
  const l = livelli.find((x) => x.id === id);
  if (!l) return;
  l.poi = null; // la salita se ne va: il suo drop con lei
  if (subito && l.a === Infinity) {
    l.a = griglia ? Math.max(l.da, battitoDopo(griglia)) : rip.fine ?? rip.ciclo(ac.currentTime); // smette di essere programmato adesso (o sulla griglia)
    return aggiornaLivelli();
  }
  if (l.sfuma?.verso === 'esce' && l.a !== Infinity) return salva(l);
  if (l.a !== Infinity) return;
  const d = dissolvenzaDi(dissolvenza);
  const fine = Math.max(l.da, daFisso ?? confineTra(cicli)); // esce a «entra tra», come entra
  const inAttesa = l.da > rip.ciclo(ac.currentTime);
  const parte = inAttesa ? 0 : d.cicli; // un livello che non è ancora entrato se ne va e basta
  l.a = fine + parte;
  if (inAttesa) annullaIngresso(l, true); // e quello che doveva sostituire continua a suonare
  aggiornaLivelli();
  dissolvi(l, 'esce', fine, parte, d.esce);
}

// Un OUT in attesa si annulla (ANNULLA su R): il livello che stava uscendo torna a suonare, con o senza dissolvenza.
function riprendi(id) {
  const l = livelli.find((x) => x.id === id);
  if (!l || l.a === Infinity || l.a <= rip.ciclo(ac.currentTime)) return; // già uscito, o non sta uscendo
  l.a = Infinity;
  annullaDissolvi(l);
  aggiornaLivelli();
}

// Un gruppo (PLAY): prima si preparano e compilano tutti i pezzi, poi si calcola UN solo ciclo d'arrivo e tutti entrano (o escono) lì,
// nella stessa mossa, senza niente in mezzo che aspetti. Se un pezzo ha un errore non entra, gli altri sì.
async function gruppo({ cicli = 1, entrate = [], uscite = [] }) {
  if (!rip.mappa) return { errore: 'il live si sta ancora avviando: riprova tra un attimo' };
  const pronte = [];
  for (const m of entrate) {
    const p = await preparaEntra(m);
    pronte.push(p.errore ? p : (await preparaPoi(m)) ?? p);
  }
  const da = confineLancio(cicli);
  const risposte = entrate.map((m, k) => (pronte[k].errore ? { errore: pronte[k].errore } : applicaEntra(m, pronte[k].c, da)));
  for (const u of uscite) togli(u.livello, u.dissolvenza, false, 0, 1, da);
  return { da, risposte };
}

// L'uscita si annulla: il livello torna al suo volume e resta.
function salva(l) {
  if (!l || l.a === Infinity || l.sfuma?.verso !== 'esce') return;
  l.a = Infinity;
  annullaDissolvi(l);
  aggiornaLivelli();
}

// Cuffia: zittisce anche i suoni già partiti (un campione lungo), buttando le orbite e il loro audio.
function tagliaSuoni() {
  const controller = getSuperdoughAudioController();
  controller.reset();
  orbiteTasti.length = 0; // le orbite della tastiera sono andate con lui: si rifanno alla prossima nota
  noteTenute.clear();
  collegaLimiter();
  controller.output.destinationGain.gain.value = udibile ? 1 : 0;
  if (eco) sentinella.attiva(controller.output.destinationGain);
}

function ferma() {
  anteprimaId++;
  paracadute = null;
  prova = { codice: '', nome: null, provenienza: null };
  rip.pattern = silence;
  if (!LIVE) tagliaSuoni();
  if (LIVE) {
    // ⌘. è il panico: niente dissolvenza, i livelli si zittiscono subito (con 30 ms per non fare click)
    for (const g of guadagni.values()) taglia({ ac, fade: g.fade });
    for (const l of livelli) liberaGuadagno(l.id);
    livelli = [];
    aggiornaLivelli();
  }
}

// Il set comincia col primo livello: lì parte anche la frase.
function iniziaSet(ciclo) {
  if (!LIVE || inizioSet !== null || !rip.mappa) return;
  ancoraFrase = ciclo === -Infinity ? rip.prossimoConfine() : ciclo;
  inizioSet = orologio.epoca(rip.tempo(ancoraFrase));
  pubblicaMappa();
}

const descrivi = (l) => ({
  id: l.id,
  nome: l.nome,
  provenienza: l.provenienza,
  ch: l.ch ?? null,
  codice: l.codice,
  coda: l.coda,
  zero: l.zero,
  scivola: l.scivolate,
  inizio: l.inizio,
  codaErrore: l.codaErrore,
  da: l.da === -Infinity ? null : l.da,
  a: l.a === Infinity ? null : l.a,
  richiesto: l.richiesto,
  volume: l.volume,
  muto: l.muto,
  scritto: l.scritto,
  beat: l.beat ?? null,
  auto: !!l.auto,
  poi: l.poi ? { da: l.poi.da, base: l.poi.m.beat.base, indice: l.poi.m.beat.indice } : null,
  batteria: eNomeBeat(l.nome) || !!l.drum, // beat o clip «· drum»: sotto c'è l'onda LED (non eBeatVera: quella tratta da beat anche la prima clip melodica)
  sfuma: l.sfuma,
  primo: l.primo ?? null,
  ultimo: l.ultimo ?? null,
});

// Il guadagno di ogni livello: una sua orbita di superdough con un GainNode in uscita. Volume e muto
// agiscono subito anche sui suoni già partiti, con una sfumata breve (niente click).
const SFUMATA_S = 0.02; // costante di tempo: a regime in circa 80 ms
const guadagni = new Map(); // id → { orbita, gain }
// Il mixer dei CANALI: volume e muto di ogni CH, solo qui nel live (la cuffia è pre-fader: non lo conosce). Una clip nuova di un CH lo prende da sola.
const mixer = Array.from({ length: N_CH_MIXER }, chNeutro);
const chDi = (l) => (Number.isInteger(l.ch) ? mixer[l.ch] ?? null : null);
let masterVoluto = 1; // il volume generale del live, come l'ha chiesto l'ultima volta il controller
let taglio = null; // il VUOTO: { ch: [canali], quando: null finché è premuto, poi l'istante in cui torna il suono }
const eTagliato = (ch) => !!taglio && taglio.ch.includes(ch) && (taglio.quando === null || taglio.quando > ac.currentTime);
function guadagnoDi(l) {
  if (!guadagni.has(l.id)) {
    const controller = getSuperdoughAudioController();
    const orbita = 1000 + l.id;
    const o = controller.getOrbit(orbita, [0, 1]);
    const gain = new GainNode(ac, { gain: guadagnoLivello(l, chDi(l)) });
    // orbita → passa-basso → passa-alto → volume → dissolvenza → casse (vedi dissolvenza.js): aperti, i filtri sono l'identità
    const lp = new BiquadFilterNode(ac, { type: 'lowpass', frequency: ac.sampleRate / 2, Q: 0.707 });
    const hp = new BiquadFilterNode(ac, { type: 'highpass', frequency: 0, Q: 0.707 });
    const fade = new GainNode(ac, { gain: 1 });
    const interruttore = new GainNode(ac, { gain: eTagliato(l.ch) ? 0 : 1 }); // il VUOTO come su un mixer: taglia subito, a riposo è l'identità
    // chi nasce a rilascio già deciso (il drop che entra sull'1) deve tornare insieme agli altri, non restare muto
    if (eTagliato(l.ch) && taglio.quando !== null) interruttore.gain.setTargetAtTime(1, taglio.quando, 0.003);
    const micro = new GainNode(ac, { gain: 1 }); // la micro-dissolvenza del cambio ritmico della coda (a riposo è l'identità)
    o.output.disconnect();
    o.output.connect(lp);
    lp.connect(hp);
    hp.connect(gain);
    gain.connect(interruttore);
    interruttore.connect(fade);
    fade.connect(micro);
    controller.output.connectToDestination(micro, [0, 1]);
    // l'orecchio della striscia viva: il suono vero del livello (dopo effetti, volume e dissolvenza); solo una presa, non è nella catena
    const analisi = new AnalyserNode(ac, { fftSize: 4096, smoothingTimeConstant: 0 });
    micro.connect(analisi);
    guadagni.set(l.id, { orbita, ch: l.ch, gain, lp, hp, taglio: interruttore, fade, micro, analisi });
  }
  return guadagni.get(l.id);
}
function applicaGuadagni() {
  if (!LIVE) return;
  for (const l of livelli) {
    const g = guadagnoDi(l);
    l.orbita = g.orbita;
    const rompi = breakFattore < 1 && !eBeatVera(l) ? breakFattore : 1;
    g.gain.gain.setTargetAtTime(guadagnoLivello(l, chDi(l), rompi), ac.currentTime, SFUMATA_S); // volume della clip × del CH × break
  }
}
// per le prove: quanto è aperto il taglio di un livello
globalThis.cutxTaglio = (id) => guadagni.get(id)?.taglio.gain.value ?? null;

// Il VUOTO come su un mixer, solo sui canali `ch`. giù: i GainNode di taglio vanno a zero in pochi ms; su: tornano a uno al ciclo `ciclo` (o subito).
function tagliaCanali(giu, ch, ciclo = null) {
  const ora = ac.currentTime;
  const quando = giu || ciclo === null || !rip.mappa ? ora : Math.max(ora, rip.tempo(ciclo));
  taglio = { ch, quando: giu ? null : quando };
  for (const g of guadagni.values()) {
    if (!ch.includes(g.ch)) continue;
    const p = g.taglio.gain;
    p.cancelScheduledValues(ora);
    p.setValueAtTime(p.value, ora);
    if (giu) p.setTargetAtTime(0, ora, 0.004);
    else {
      p.setValueAtTime(0, Math.max(ora, quando - 0.002));
      p.setTargetAtTime(1, quando, 0.003);
    }
  }
}

// Il guardiano: ogni livello entra al suo volume con una micro-dissolvenza (3 ms: scende a zero un attimo prima del suo primo suono e
// risale subito), così nessun attacco parte a metà onda. L'attacco vero (un colpo di cassa) non si sente toccato.
function entraMorbido(l, ciclo) {
  const g = guadagni.get(l.id);
  if (!g?.micro || !rip.mappa || !Number.isFinite(ciclo)) return;
  const t = rip.tempo(ciclo);
  if (!(t > ac.currentTime + 0.01)) return;
  microEntrata(g.micro.gain, t);
}

// queryArc di Strudel inghiotte gli errori (li scrive nel registro e risponde «niente»): il guardiano li vuole vedere, quindi si usa query().
function interrogaVisibile(pattern, a, b, controlli) {
  return typeof pattern.query === 'function' ? pattern.query(new State(new TimeSpan(a, b), controlli)) : pattern.queryArc(a, b, controlli);
}
rip.interroga = interrogaVisibile;

// Un pattern si lascia interrogare nei suoi primi cicli? Altrimenti ritorna il messaggio dell'errore.
function verificaPattern(pattern, cicli = 16) {
  try {
    interrogaVisibile(pattern, 0, cicli, {});
    return null;
  } catch (e) {
    return testoErrore(e);
  }
}

// Il messaggio di un errore, qualunque cosa sia stata lanciata.
function testoErrore(e) {
  if (typeof e === 'string') return e;
  if (typeof e?.message === 'string') return e.message;
  try {
    return JSON.stringify(e, Object.getOwnPropertyNames(e ?? {}));
  } catch {
    return String(e);
  }
}

// Il guardiano a tempo di esecuzione: se un livello appena sostituito si rompe mentre suona, torna quello di prima (e lo dice).
rip.suErroreSorgente = (s, messaggio) => {
  if (!LIVE || s.erroreDato) return;
  s.erroreDato = true;
  const vecchio = s.sostituisce;
  const puoTornare = vecchio && s.da !== -Infinity && vecchio.a !== Infinity && (rip.fine ?? 0) - s.da < 64;
  if (puoTornare) {
    s.a = Math.max(s.da, rip.fine ?? s.da); // il nuovo smette di essere programmato adesso
    if (!livelli.includes(vecchio)) livelli.push(vecchio); // (se era già stato buttato via, ricompare: il suo guadagno si ricrea)
    vecchio.a = Infinity;
    annullaDissolvi(vecchio);
    annullaDissolvi(s);
    aggiornaLivelli();
  }
  manda('controllo', { tipo: 'guardiano', nome: s.nome, errore: messaggio, ripristinato: !!puoTornare });
};

// Un livello uscito: dopo la coda (riverbero, delay) il suo guadagno e la sua orbita si buttano.
function liberaGuadagno(id) {
  const g = guadagni.get(id);
  if (!g) return;
  guadagni.delete(id);
  setTimeout(() => {
    const controller = getSuperdoughAudioController();
    controller.nodes[g.orbita]?.disconnect();
    delete controller.nodes[g.orbita];
    for (const n of [g.lp, g.hp, g.fade, g.micro, g.analisi]) n.disconnect();
    g.gain.disconnect();
  }, 15000);
}

function aggiornaLivelli() {
  applicaGuadagni();
  rip.sorgenti = livelli;
  const descritti = livelli.map(descrivi);
  const messaggio = { tipo: 'livelli', livelli: descritti, paracadute: !!paracadute, mixer: mixer.map((c) => ({ ...c })) };
  manda('controllo', messaggio);
  manda('uscita', messaggio);
  manda('cuffia', { tipo: 'livelli-live', livelli: descritti });
}

// I livelli usciti del tutto (già programmati fino alla loro fine) se ne vanno.
function pulisci() {
  if (!LIVE || rip.fine === null) return;
  // memoria: un livello entrato non ha più bisogno di ricordare chi ha sostituito (dopo 64 cicli nemmeno il guardiano lo rimette);
  // senza questo ogni cambio di scena terrebbe vivo quello di prima, a catena, per tutta la serata
  for (const l of livelli) {
    if (l.scambiati && l.da <= rip.fine) l.scambiati = null;
    if (l.sostituisce && rip.fine - l.da >= 64) l.sostituisce = null;
  }
  const restano = livelli.filter((l) => l.a > rip.fine);
  if (restano.length !== livelli.length) {
    for (const l of livelli) if (!restano.includes(l)) liberaGuadagno(l.id);
    livelli = restano;
    aggiornaLivelli();
  }
}

// --- tempo ---

// La mappa del tempo è una sola, e si pubblica da qui: cuffia, interfaccia e uscita la leggono (tempo.js).
// Fase 4: anche il click di sync del PO-33 leggerà il tempo da questa mappa, mai da altre strade.
function pubblicaMappa() {
  if (!LIVE || !rip.mappa || orologio.aggiorna() === null) return;
  // Si riparte da adesso, così il conto in tempo assoluto resta fresco. Il tempo di *adesso* è quello di prima di un
  // cambio già programmato, che è nei `cambi`: ognuno entra all'inizio di un ciclo, quindi la frase non sballa.
  const t0 = ac.currentTime;
  const mappa = { tipo: 'mappa', ciclo0: rip.cicloAl(t0), epoca0: orologio.epoca(t0), cps: rip.cpsAl(t0), cambi: rip.cambiProssimi(t0), ancoraFrase, inizioSet };
  manda('cuffia', mappa);
  manda('controllo', mappa);
  manda('uscita', mappa);
}

// L'UNICO punto da cui cambia il tempo del set: setcpm di un livello (dal ciclo in cui entra), un evento con un tempo suo,
// il numero in alto ('ciclo' = all'inizio del ciclo dopo). Mai `rip.cambiaCps*` da altre parti: lo controlla un test.
// quando: 'subito' | 'ciclo' | un numero di ciclo.
function cambiaTempo(cps, quando) {
  if (!LIVE || !rip.mappa) return;
  if (quando?.rimetti) {
    // una rampa annullata: i cambi che aveva cancellato tornano
    for (const g of quando.rimetti) rip.cambiaCpsA(g.ciclo, g.cps);
    return pubblicaMappa();
  }
  if (quando?.rampa) {
    // la rampa del passaggio tra due brani: un gradino a ciclo a partire da quando.da (i gradini già programmati dopo si annullano)
    rip.annullaCambiDopo(quando.da - 1);
    for (const g of quando.rampa) rip.cambiaCpsA(g.ciclo, g.cps);
    return pubblicaMappa();
  }
  if (!(cps > 0)) return;
  if (quando === 'subito') rip.cambiaCps(cps);
  else if (quando === 'ciclo') {
    // a mano: vince su un livello che stava per portare il suo tempo (entrerebbe dopo e lo cambierebbe di nuovo)
    const ciclo = rip.prossimoConfine();
    rip.annullaCambiDopo(ciclo);
    rip.cambiaCpsA(ciclo, cps);
  } else rip.cambiaCpsA(quando, cps);
  pubblicaMappa();
}
rip.suMappa = pubblicaMappa;
rip.suGuasto = (e) => guasto(`${RUOLO} · nota`, e);

// Il tempo del set com'è adesso e i cambi in arrivo: per leggerlo da fuori (fase 4: sync PO-33).
const tempoSet = () => ({ cps: rip.cpsAl(ac.currentTime), cambi: rip.cambiProssimi(ac.currentTime) });

// Cuffia: la mappa del live, portata nel tempo del mio contesto. Si rifà a ogni giro perché
// il rapporto tra i due orologi si legge di continuo. I cambi in arrivo restano cambi: entrano al ciclo giusto.
function seguiLive() {
  if (!mappaLive || orologio.aggiorna() === null) return;
  const r = risolvi({ ...mappaLive, epoca0: mappaLive.epoca0 + offsetMs }, orologio.epoca(ac.currentTime));
  rip.mappa = { ciclo0: r.ciclo0, t0: orologio.tempo(r.epoca0), cps: r.cps };
  rip.cambiTempo = r.cambi.map((c) => ({ ciclo: c.ciclo, cps: c.cps }));
}

// --- ascolto: misuratore, sentinella e anello ---

const sentinella = new Sentinella(ac);
const anello = LIVE ? new Anello(ac) : null;
let ultimoGiro = 0;
let giroMax = 0; // il ritardo più lungo tra due giri del riproduttore, in ms

let registro = null; // solo per le prove: [livello, ciclo, lpf] di ogni evento programmato
rip.suEvento = (hap, t, sorgente) => {
  // Il primo e l'ultimo ciclo suonati da ogni livello: per controllare che entri ed esca a tempo.
  const inizio = hap.whole.begin.valueOf();
  sorgente.primo ??= inizio;
  sorgente.ultimo = inizio;
  registro?.push([sorgente.id, inizio, hap.value?.cutoff ?? null, hap.value?.note ?? null, hap.value?.gain ?? null]);
  if (!eco) return;
  sentinella.atteso(t);
  anello?.atteso(t);
  const ciclo = hap.whole.begin.valueOf();
  // A suono avvenuto: quando dice questo motore di averlo suonato.
  setTimeout(() => manda('controllo', { tipo: 'eco', ruolo: RUOLO, ciclo, epoca: orologio.epoca(t) }), (t - ac.currentTime) * 1000 + 50);
};
rip.suCps = (cps) => cambiaTempo(cps, 'subito');
anello && (anello.suMisura = (ms) => manda('controllo', { tipo: 'anello', ms }));

// --- la striscia viva: le note vere del ciclo e il suono vero di ogni livello ---
// Le note: una volta a ciclo (e quando la coda cambia) si interroga il pattern del livello, con la sua coda sopra, per il ciclo che si sta
// programmando; l'interfaccia e l'uscita le disegnano. Il suono: un analizzatore per livello letto una quindicina di volte al secondo.
let strisceOn = true;
let misureUscita = false;
const bufferMisura = new Float32Array(4096);

function aggiornaStrisce() {
  if (!LIVE || !strisceOn || !rip.mappa || rip.fine === null) return;
  const c = Math.floor(rip.fine);
  const nuove = {};
  for (const l of livelli) {
    if (l.strisciaCiclo === c || (l.a !== Infinity && l.a <= c)) continue;
    l.strisciaCiclo = c;
    let ev = [];
    try {
      if (l.da < c + 1) ev = eventiDaHap(l.pattern.queryArc(c, c + 1, { _cps: rip.mappa.cps }), c, noteToMidi);
    } catch {
      // un pattern che non si lascia interrogare lo dirà il riproduttore
    }
    // un livello non suona prima di entrare né dopo essere uscito
    nuove[l.id] = ev.filter((e) => c + e[0] >= l.da && c + e[0] < l.a);
  }
  if (!Object.keys(nuove).length) return;
  const m = { tipo: 'strisce', ciclo: c, livelli: nuove };
  manda('controllo', m);
  manda('uscita', m);
}

function misura() {
  if (!LIVE || !strisceOn) return;
  const livelliMisura = {};
  for (const l of livelli) {
    const g = guadagni.get(l.id);
    if (!g) continue;
    g.analisi.getFloatTimeDomainData(bufferMisura);
    let pk = 0;
    for (let i = 0; i < bufferMisura.length; i++) pk = Math.max(pk, Math.abs(bufferMisura[i]));
    livelliMisura[l.id] = Math.round(pk * 10000) / 10000;
  }
  if (!Object.keys(livelliMisura).length) return;
  const m = { tipo: 'misure', livelli: livelliMisura };
  manda('controllo', m);
  if (misureUscita) manda('uscita', m);
}
setInterval(misura, 66);

// --- l'onda LED sotto la batteria: i picchi veri dei livelli batteria (beat, clip «· drum») per la card del LIVE e il proiettore ---
// Solo una lettura degli analizzatori che ci sono già (la presa della striscia viva): la catena audio non cambia. Un picco ogni ~8 ms
// del suono uscito dall'ultima volta, 0..255. Se questo giro arriva in ritardo (il motore è carico) l'onda rallenta: il suono mai.
const ONDA_PASSO_S = 1 / 120;
let ondeUscita = false; // il proiettore la vuole (interruttore «onda sotto la batteria»)
let ondeControllo = false; // la postazione ha almeno una card che mostra l'onda (e la striscia è accesa)
let ultimaOndaAudio = 0;
let ultimaOndaMs = 0;
let caricoOnde = 0; // 0 normale, 1 in ritardo, 2 molto in ritardo: postazione e proiettore abbassano i fotogrammi
let saltaOnda = false;
function onde() {
  if (!LIVE || !rip.mappa?.cps || !((ondeControllo && strisceOn) || ondeUscita)) return; // nessuno la guarda: non si legge niente
  const adesso = performance.now();
  const intervallo = ultimaOndaMs ? adesso - ultimaOndaMs : 33;
  ultimaOndaMs = adesso;
  caricoOnde = intervallo > 80 ? 2 : intervallo > 50 ? 1 : Math.max(0, caricoOnde - 1);
  if (caricoOnde === 2 && (saltaOnda = !saltaOnda)) return; // molto carico: un giro sì e uno no
  const batterie = livelli.filter((l) => (l.drum || eNomeBeat(l.nome)) && guadagni.has(l.id));
  if (!batterie.length) return;
  const ora = ac.currentTime;
  const dt = Math.min(0.08, Math.max(ONDA_PASSO_S, ultimaOndaAudio ? ora - ultimaOndaAudio : 0.033));
  ultimaOndaAudio = ora;
  const pezzi = Math.max(1, Math.round(dt / ONDA_PASSO_S));
  const campioni = Math.floor(ONDA_PASSO_S * ac.sampleRate);
  const picchi = {};
  for (const l of batterie) {
    guadagni.get(l.id).analisi.getFloatTimeDomainData(bufferMisura);
    const v = [];
    for (let k = pezzi - 1; k >= 0; k--) {
      const fine = bufferMisura.length - k * campioni;
      let pk = 0;
      for (let i = Math.max(0, fine - campioni); i < fine; i++) {
        const a = Math.abs(bufferMisura[i]);
        if (a > pk) pk = a;
      }
      v.push(Math.min(255, Math.round(pk * 255)));
    }
    picchi[l.id] = v;
  }
  const m = { tipo: 'onde', ciclo: rip.ciclo(ora), passo: ONDA_PASSO_S * rip.mappa.cps, carico: caricoOnde, livelli: picchi };
  if (ondeControllo && strisceOn) manda('controllo', m);
  if (ondeUscita) manda('uscita', m);
}
setInterval(onde, 33);

function giro() {
  const ora = performance.now();
  if (ultimoGiro) giroMax = Math.max(giroMax, ora - ultimoGiro);
  ultimoGiro = ora;
  // ogni passo per conto suo: un guasto in uno non ferma gli altri (e soprattutto non ferma il suono)
  if (!LIVE) sicuro(`${RUOLO} · segui il live`, seguiLive);
  sicuro(`${RUOLO} · drop`, faiEntrareDrop);
  sicuro(`${RUOLO} · giro`, () => rip.tick());
  sicuro(`${RUOLO} · pulizia`, pulisci);
  sicuro(`${RUOLO} · code`, ripulisciCode);
  sicuro(`${RUOLO} · strisce`, aggiornaStrisce);
}

// --- configurazione dallo stash: la leggo io, non dipendo dall'interfaccia ---

// --- l'uscita audio ---
// Se la scheda sparisce mentre suona, o il contesto si ferma, si dice e si suona sull'uscita predefinita (meglio che restare muti);
// quando la scheda torna, si riprende da soli. L'interfaccia legge `uscita` dallo stato e avvisa.
let uscitaVoluta = ''; // il nome scelto nello stash ('' = predefinita di macOS)
let uscitaBase = ''; // quella del ruolo (cuffia o live)
let uscitaCasse = ''; // quella delle casse (l'uscita del live): la cuffia ci va solo se il SYNTH lo chiede
let suCasse = false;
let uscitaStato = { ok: true, dettaglio: '' };
let controllandoUscita = false;

// Un'operazione che può restare appesa (cambiare uscita audio, leggere lo stash) ha un tempo massimo: meglio un errore detto che un motore fermo.
const entro = (promessa, ms, cosa) =>
  Promise.race([promessa, new Promise((_, rifiuta) => setTimeout(() => rifiuta(new Error(`${cosa}: nessuna risposta dopo ${ms / 1000} s`)), ms))]);
const ATTESA_USCITA_MS = 4000;

// Il cambio di uscita senza schiocco: il volume scende a zero in 30 ms, l'uscita cambia, il volume risale in 80 ms.
const CHIUDE_S = 0.03;
const APRE_S = 0.08;
async function chiudiPorta() {
  if (!porta) return;
  const t = ac.currentTime;
  porta.gain.cancelScheduledValues(t);
  porta.gain.setValueAtTime(porta.gain.value, t);
  porta.gain.linearRampToValueAtTime(0, t + CHIUDE_S);
  await new Promise((fatto) => setTimeout(fatto, CHIUDE_S * 1000 + 15));
}
function apriPorta() {
  if (!porta || porta.gain.value === 1) return;
  const t = ac.currentTime;
  porta.gain.cancelScheduledValues(t);
  porta.gain.setValueAtTime(0, t);
  porta.gain.linearRampToValueAtTime(1, t + APRE_S);
}

async function controllaUscita() {
  if (controllandoUscita) return;
  controllandoUscita = true;
  try {
    await pronto;
    let nuovo;
    try {
      const elenco = await elencoUscite();
      if (uscitaVoluta && !elenco.some((u) => u.label === uscitaVoluta)) {
        if (ac.sinkId) await entro(ac.setSinkId(''), ATTESA_USCITA_MS, 'uscita predefinita');
        nuovo = { ok: false, dettaglio: `uscita «${uscitaVoluta}» non collegata: suono sull'uscita predefinita` };
      } else {
        await entro(impostaUscita(ac, uscitaVoluta, chiudiPorta), ATTESA_USCITA_MS, 'cambio di uscita');
        nuovo = { ok: true, dettaglio: uscitaVoluta ? `uscita «${uscitaVoluta}»` : 'uscita predefinita' };
      }
      if (!inPausa && (ac.state === 'suspended' || ac.state === 'interrupted')) await ac.resume();
    } catch (e) {
      nuovo = { ok: false, dettaglio: `uscita: ${e.message ?? e}` };
    }
    if (nuovo.ok !== uscitaStato.ok || nuovo.dettaglio !== uscitaStato.dettaglio) {
      uscitaStato = nuovo;
      if (!nuovo.ok) console.warn(`${RUOLO}: ${nuovo.dettaglio}`); // finisce nel registro
    }
    errore = uscitaStato.ok ? (errore?.startsWith('uscita') ? null : errore) : uscitaStato.dettaglio;
  } finally {
    apriPorta(); // comunque sia andata, il volume torna su
    controllandoUscita = false;
  }
}
navigator.mediaDevices.addEventListener('devicechange', () => setTimeout(controllaUscita, 300));
ac.addEventListener('statechange', () => ac.state !== 'running' && !inPausa && setTimeout(controllaUscita, 100));
setInterval(controllaUscita, 3000);

// --- configurazione dallo stash: la leggo io, non dipendo dall'interfaccia ---

let suoniCaricati = null;
async function configura() {
  await pronto;
  let stato;
  try {
    stato = await entro(window.cutx.stash(), 8000, 'stash');
  } catch (e) {
    // lo stash non si legge (disco staccato, sola lettura…): il motore resta com'era, o parte senza suoni dello stash, e lo dice
    errore = `stash non leggibile: ${e.message ?? e}`;
    console.warn(`${RUOLO}: ${errore}`);
    await controllaUscita();
    return;
  }
  // Lo stash c'era e adesso non c'è (disco staccato a metà serata): uscita, offset e suoni restano quelli di prima.
  // Senza questo il live passava all'uscita predefinita del Mac (via dalle casse) alla prima rilettura.
  const config = stato.config ?? null;
  if (config) {
    uscitaBase = config.uscite?.[RUOLO] ?? '';
    uscitaCasse = config.uscite?.live ?? '';
    uscitaVoluta = suCasse && !LIVE ? uscitaCasse : uscitaBase;
  }
  else if (stato.percorso) console.warn(`${RUOLO}: lo stash non è collegato: tengo uscita e suoni di prima`);
  await controllaUscita(); // non lancia mai: se l'uscita non c'è si suona sulla predefinita e si dice
  errore = uscitaStato.ok ? null : uscitaStato.dettaglio;
  try {
    // solo i suoni nuovi o cambiati: mentre suona non si rifà tutta la mappa
    const nuovi = stato.suoni ? suoniNuovi(suoniCaricati, stato.suoni) : null;
    if (nuovi) {
      await samples(nuovi);
      suoniCaricati = stato.suoni;
    }
    if (!LIVE && config) offsetMs = Number(config.offsetCuffiaMs) || 0;
    const erroreStrudel = await caricaSuoniStrudel(); // i suoni di strudel.cc in locale; se mancano si dice, il resto suona lo stesso
    if (erroreStrudel) console.warn(erroreStrudel);
  } catch (e) {
    errore = String(e.message ?? e);
  }
}

// --- messaggi ---

function stato() {
  // codice, nome e provenienza: la prova in cuffia, l'ultimo livello entrato nel live
  const ultimo = LIVE ? livelli.filter((l) => l.a === Infinity).at(-1) : null;
  return {
    ruolo: RUOLO,
    codice: LIVE ? (ultimo?.codice ?? '') : prova.codice,
    nome: LIVE ? (ultimo?.nome ?? null) : prova.nome,
    provenienza: LIVE ? (ultimo?.provenienza ?? null) : prova.provenienza,
    livelli: LIVE ? livelli.map(descrivi) : undefined,
    ancora: LIVE ? undefined : !!prova.ancora, // la cuffia: la prova è ancorata, e da quale ciclo (serve alle note accese nel CUE)
    zero: LIVE ? undefined : prova.zero ?? 0,
    altri: LIVE ? undefined : prova.altri ?? 0, // la cuffia: quante clip suonano insieme alla prima (due S tenuti)
    codaCuffia: LIVE ? undefined : codaCuffia,
    mixer: LIVE ? mixer.map((c) => ({ ...c })) : undefined, // dopo un crash dell'interfaccia lo riprende da qui
    ricostruzioni,
    globali: [...globali.values()].map((g) => g.riga),
    breakFattore,
    tagliato: !!taglio && (taglio.quando === null || taglio.quando > ac.currentTime),
    ancoraFrase: LIVE ? ancoraFrase : undefined,
    inizioSet: LIVE ? inizioSet : undefined,
    master: LIVE ? masterVoluto : undefined,
    volumeCuffia: volumeCuffia ? volumeCuffiaVoluto : undefined,
    guadagnoProva: guadagnoProva ? guadagnoProvaVoluto : undefined, // il preascolto: volume della clip × volume del CH
    limiter: limiter ? { riduzioneDb: limiter.compressore.reduction, picco: piccoUscita(), ceiling: CEILING } : null,
    paracadute: LIVE ? !!paracadute : undefined,
    guadagni: LIVE ? Object.fromEntries([...guadagni].map(([id, g]) => [id, g.gain.gain.value])) : undefined,
    dissolvenze: LIVE ? Object.fromEntries([...guadagni].map(([id, g]) => [id, { fade: g.fade.gain.value, lp: g.lp.frequency.value, hp: g.hp.frequency.value }])) : undefined,
    eco,
    uscita: uscitaStato,
    pronto: !!rip.mappa, // ha finito di caricarsi: da qui accetta livelli e cambi di tempo
    errore: rip.errore ?? errore,
    tardi: rip.tardi,
    eventi: rip.eventi,
    anteprima: !LIVE ? !!prova.anteprima : undefined,
    giroMax,
    cps: rip.mappa ? rip.cpsAl(ac.currentTime) : null,
    tempoInArrivo: LIVE && rip.mappa ? rip.cambiProssimi(ac.currentTime) : undefined,
    ciclo: rip.mappa ? rip.ciclo(ac.currentTime) : null,
    sentinella: sentinella.riepilogo(),
    udibile,
    pausa: inPausa,
    contesto: ac.state,
    mix,
    livelliLive: LIVE ? undefined : livelliLive.length,
  };
}

// --- la tastiera del SYNTH (solo cuffia): note suonate subito, con il suono del pannello ---
// Il suono si compila una volta (il codice del pannello con una nota sola): il suo primo evento è il «valore» da riempire con la nota.
// Ogni nota tenuta ha una sua orbita di superdough con un GainNode in uscita: al rilascio il guadagno scende (come il release del
// suono) e la sorgente si ferma. Una nota può durare al più DURATA_TASTO_S.
const DURATA_TASTO_S = 20;
const VOCI_TASTI = 8;
const FORME_SYNTH = ['sine', 'sawtooth', 'square', 'triangle', 'supersaw', 'pulse', 'white', 'pink', 'brown', 'crackle'];
let valoreTasti = null; // il valore (controlli di superdough) del suono del pannello
const orbiteTasti = []; // k → { orbita, gain }
const noteTenute = new Map(); // midi → { k, id, rilascio }
let prossimoTasto = 1;
const maniTasti = new Map(); // id → il manico della sorgente (per fermarla al rilascio)
let manicoCatturato = false;

// Le sorgenti dei suoni del synth, quando sono per una nota della tastiera, lasciano il loro manico: serve a fermarle al rilascio.
function catturaManici() {
  if (manicoCatturato) return;
  manicoCatturato = true;
  for (const nome of FORME_SYNTH) {
    const suono = getSound(nome);
    if (!suono) continue;
    const originale = suono.onTrigger;
    suono.onTrigger = async (t, value, onended, ...resto) => {
      const manico = await originale(t, value, onended, ...resto);
      if (value?.tastoId && manico) maniTasti.set(value.tastoId, manico);
      return manico;
    };
  }
}

function orbitaTasti(k) {
  if (!orbiteTasti[k]) {
    const controller = getSuperdoughAudioController();
    const orbita = 2000 + k;
    const o = controller.getOrbit(orbita, [0, 1]);
    const gain = new GainNode(ac, { gain: 1 });
    o.output.disconnect();
    o.output.connect(gain);
    controller.output.connectToDestination(gain, [0, 1]);
    orbiteTasti[k] = { orbita, gain };
  }
  return orbiteTasti[k];
}

// Il suono del pannello: il codice (con una nota sola) diventa il valore con cui suonano i tasti.
async function suonoTasti(codice) {
  const c = await compila(codice);
  if (c.errore) return c.errore;
  const hap = c.pattern.queryArc(0, 1)[0];
  if (!hap) return 'il suono non ha note';
  valoreTasti = { ...(typeof hap.value === 'object' ? hap.value : { note: hap.value }) };
  return null;
}

function notaTasti({ on, midi, velocita = 100 }) {
  if (on) {
    if (!valoreTasti || noteTenute.has(midi)) return;
    catturaManici();
    // una voce libera (o la più vecchia: la nota che stava lì si interrompe)
    const usate = new Set([...noteTenute.values()].map((n) => n.k));
    let k = [...Array(VOCI_TASTI).keys()].find((x) => !usate.has(x));
    if (k === undefined) {
      const [vecchia] = noteTenute.keys();
      k = noteTenute.get(vecchia).k;
      rilascia(vecchia, 0.03);
    }
    const voce = orbitaTasti(k);
    voce.gain.gain.cancelScheduledValues(ac.currentTime);
    voce.gain.gain.setValueAtTime(1, ac.currentTime);
    const id = prossimoTasto++;
    const rilascio = Number(valoreTasti.release ?? 0.3);
    noteTenute.set(midi, { k, id, rilascio });
    const valore = { ...valoreTasti, note: midi, orbit: voce.orbita, velocity: Math.max(0.05, Math.min(1, velocita / 127)), tastoId: id };
    const hap = { value: valore, ensureObjectValue() {}, whole: { begin: { valueOf: () => 0 } } };
    webaudioOutput(hap, 0, DURATA_TASTO_S, rip.mappa ? rip.cpsAl(ac.currentTime) : CPS_INIZIALE, ac.currentTime + 0.01);
  } else rilascia(midi);
}

function rilascia(midi, durata = null) {
  const n = noteTenute.get(midi);
  if (!n) return;
  noteTenute.delete(midi);
  const voce = orbiteTasti[n.k];
  const r = durata ?? Math.min(2, Math.max(0.03, n.rilascio));
  const ora = ac.currentTime;
  voce.gain.gain.cancelScheduledValues(ora);
  voce.gain.gain.setTargetAtTime(0, ora, Math.max(0.008, r / 4)); // a zero in circa r secondi, come il release del suono
  const manico = maniTasti.get(n.id);
  maniTasti.delete(n.id);
  try {
    manico?.stop?.(ora + r + 0.1);
  } catch {
    // una sorgente già finita
  }
}

function fermaTasti() {
  for (const midi of [...noteTenute.keys()]) rilascia(midi, 0.05);
}

// Un colpo di metronomo (il conteggio del REC): un click corto, forte sul primo battito.
function clickSynth(accento) {
  const voce = orbitaTasti(VOCI_TASTI); // un'orbita sua
  voce.gain.gain.setValueAtTime(1, ac.currentTime);
  const valore = { s: 'sine', freq: accento ? 1800 : 1200, attack: 0, decay: 0.03, sustain: 0, release: 0.02, gain: 0.5, orbit: voce.orbita };
  const hap = { value: valore, ensureObjectValue() {}, whole: { begin: { valueOf: () => 0 } } };
  webaudioOutput(hap, 0, 0.05, rip.mappa ? rip.cpsAl(ac.currentTime) : CPS_INIZIALE, ac.currentTime + 0.005);
}

// Un colpo di batteria (i pad dell'X-Touch nella scheda DRUM): il codice di una nota sola (s("bd").bank("…")) diventa il valore del colpo.
const colpiDrum = new Map(); // codice → valore
async function colpoDrum({ codice, vel = 0.8 }) {
  if (typeof codice !== 'string' || codice.length > 200) return;
  let valore = colpiDrum.get(codice);
  if (!valore) {
    const c = await compila(codice);
    if (c.errore) return;
    const hap = c.pattern.queryArc(0, 1)[0];
    if (!hap) return;
    valore = { ...(typeof hap.value === 'object' ? hap.value : { s: hap.value }) };
    colpiDrum.set(codice, valore);
  }
  const voce = orbitaTasti(VOCI_TASTI + 1); // un'orbita sua
  voce.gain.gain.setValueAtTime(1, ac.currentTime);
  const hap = { value: { ...valore, orbit: voce.orbita, velocity: Math.max(0.05, Math.min(1, Number(vel) || 0.8)) }, ensureObjectValue() {}, whole: { begin: { valueOf: () => 0 } } };
  webaudioOutput(hap, 0, 0.5, rip.mappa ? rip.cpsAl(ac.currentTime) : CPS_INIZIALE, ac.currentTime + 0.01);
}

async function ricevi(da, m) {
  switch (m.tipo) {
    case 'valuta': {
      const errore = await valuta(m.codice, m);
      return manda(da, { tipo: 'valutato', id: m.id, errore });
    }
    case 'precarica':
      return void precarica(m.codice);
    case 'entra': {
      const r = LIVE ? await entra(m) : { errore: 'solo il live fa entrare i livelli' };
      return manda(da, { tipo: 'risposta', ...r, id: m.id });
    }
    case 'paracadute': {
      const r = LIVE ? await lanciaParacadute(m.codice, m.dissolvenza) : { errore: 'solo il live ha il paracadute' };
      return manda(da, { tipo: 'risposta', ...r, id: m.id });
    }
    case 'togli':
      return togli(m.livello, m.dissolvenza, m.subito, Number(m.griglia) || 0, Number(m.cicli) || 1);
    case 'riprendi':
      return riprendi(m.livello);
    case 'tieni-drop':
      return manda(da, { tipo: 'risposta', ...(LIVE ? tieniDrop() : { tenuti: [] }), id: m.id });
    case 'anticipa-drop':
      return manda(da, { tipo: 'risposta', ...(LIVE ? anticipaDrop(m.ch) : {}), id: m.id });
    case 'annulla-attese':
      return manda(da, { tipo: 'risposta', ...(LIVE ? annullaAttese() : { annullati: 0 }), id: m.id });
    case 'gruppo': {
      const r = LIVE ? await gruppo(m) : { errore: 'solo il live fa entrare i livelli' };
      return manda(da, { tipo: 'risposta', ...r, id: m.id });
    }
    case 'globale': // una riga globale (all(x => …)) del fader o di un colpo; riga null la toglie
      // lo stop: taglia SUBITO tutto quello che suona (anche le note già partite), e al rilascio il suono torna sull'inizio della griglia (l'1)
      if (m.taglio === 'giu') tagliaCanali(true, m.ch ?? []);
      else if (m.taglio === 'su') tagliaCanali(false, m.ch ?? [], Number(m.griglia) > 0 ? battitoDopo(Number(m.griglia)) : null);
      if (typeof m.riga === 'string' && m.riga.trim()) globali.set(String(m.chiave), { riga: m.riga.trim(), ch: Array.isArray(m.ch) ? m.ch : null });
      else globali.delete(String(m.chiave));
      for (const l of livelli) {
        l.codaSporca = true;
        l.strisciaCiclo = null;
        if (Number(m.griglia) > 0) {
          l.codaRitmica = true; // i colpi «su tutto» entrano e escono sulla griglia
          l.griglia = Number(m.griglia);
        }
      }
      pianificaCoda();
      return mandaGlobali();
    case 'break': // il break del fader: le clip (tranne il beat) a una frazione del volume
      breakFattore = Math.max(0, Math.min(1, Number(m.fattore)));
      return applicaGuadagni();
    case 'salva-livello': // un clic sulla card che sta sfumando
      return salva(livelli.find((x) => x.id === m.livello));
    case 'ch': {
      // volume e muto di un CH, subito (anche per le clip che entreranno)
      if (!LIVE || !Number.isInteger(m.ch) || !mixer[m.ch]) return;
      applicaMessaggioCh(mixer[m.ch], m);
      return aggiornaLivelli();
    }
    case 'livello': {
      // volume e muto di un livello, subito
      const l = livelli.find((x) => x.id === m.livello);
      if (!l) return;
      if (m.volume !== undefined && Number.isFinite(Number(m.volume))) l.volume = Math.max(0, Math.min(1.5, Number(m.volume))); // un volume che non è un numero romperebbe la catena audio
      if (m.muto !== undefined) l.muto = m.muto === 'inverti' ? !l.muto : !!m.muto; // inverti: lo stato vero è qui
      return aggiornaLivelli();
    }
    case 'coda':
      return cambiaCoda(m);
    case 'coda-cuffia': {
      // gli effetti del canale (le manopole) anche su quello che ascolto in cuffia: la coda si rimette sul pattern della prova
      if (LIVE || !ancorata?.pattern) return;
      const r = applicaCoda(ancorata.pattern, m.coda ?? []);
      if (r.errore) return;
      rip.pattern = ancora(r.pattern, ancorata.zero ?? 0);
      codaCuffia = [...(m.coda ?? [])];
      return;
    }
    case 'strisce-on': // l'interfaccia (o le impostazioni) accende e spegne la striscia viva: spenta non costa niente
      strisceOn = !!m.on;
      for (const l of livelli) l.strisciaCiclo = null;
      return;
    case 'onde-controllo': // la postazione mostra (o non più) l'onda LED di qualche card
      if (da === 'controllo') ondeControllo = !!m.on;
      return;
    case 'onde-uscita': // il proiettore vuole l'onda LED sotto la batteria
      if (da === 'uscita') ondeUscita = !!m.on;
      return;
    case 'misure-uscita': // il proiettore vuole il misuratore (spento di default)
      if (da === 'uscita') misureUscita = !!m.on;
      return;
    case 'master': // il volume generale del live (la manopola 8 del controller): lineare, con una sfumata breve
      if (LIVE && Number.isFinite(Number(m.volume))) {
        masterVoluto = Math.max(0, Math.min(1.5, Number(m.volume)));
        getSuperdoughAudioController().output.destinationGain.gain.setTargetAtTime(masterVoluto, ac.currentTime, SFUMATA_S);
      }
      return;
    case 'suoni-extra': // suoni solo da ascoltare (anteprima dei progetti Ableton): nome → [indirizzi]
      await pronto;
      return samples(m.mappa);
    case 'ferma':
      return ferma();
    case 'eco':
      eco = m.attivo;
      if (eco) sentinella.attiva(getSuperdoughAudioController().output.destinationGain);
      else sentinella.disattiva();
      return;
    case 'moviola':
      misuraMasterOnOff(m.on);
      return;
    case 'ping':
      return manda(da, { tipo: 'pong', ...stato() });
    case 'anello':
      try {
        await anello?.attiva(m.ingresso);
        return manda(da, { tipo: 'anello-stato', attivo: true });
      } catch (e) {
        return manda(da, { tipo: 'anello-stato', attivo: false, errore: String(e.message ?? e) });
      }
    case 'blocca': {
      // Solo per i test: blocca questo processo come farebbe un motore impallato.
      const fine = performance.now() + m.ms;
      while (performance.now() < fine);
      return;
    }
    // dal live alla cuffia
    case 'mappa': {
      const unoRinato = !!mappaLive && m.ancoraFrase !== mappaLive.ancoraFrase;
      mappaLive = m;
      if (unoRinato) riallineaCuffia();
      return;
    }
    case 'livelli-live':
      livelliLive = m.livelli;
      return;
    case 'tempo': // il numero in alto: il set va a quel BPM all'inizio del ciclo dopo
      return cambiaTempo(cpsDi(Math.min(300, Math.max(20, Number(m.bpm) || 0))), 'ciclo');
    case 'frase-da-capo': // la frase riparte da 1 al prossimo ciclo
      if (!rip.mappa) return;
      ancoraFrase = Math.ceil(rip.ciclo(ac.currentTime));
      return pubblicaMappa();
    case 'onda':
      if (da === 'uscita') onda(!!m.on);
      return;
    case 'pausa': // cuffia: ferma l'ascolto; alla ripresa si riparte dal tempo del live (la mappa si rilegge, la programmazione ricomincia da adesso)
      if (LIVE || inPausa === !!m.on) return;
      inPausa = !!m.on;
      if (inPausa) return ac.suspend();
      rip.fine = null;
      return ac.resume();
    case 'mix':
      mix = m.valore;
      return;
    case 'synth-suono': {
      if (LIVE) return;
      const errore = await suonoTasti(m.codice);
      return manda(da, { tipo: 'risposta', id: m.id, errore });
    }
    case 'synth-nota':
      if (!LIVE) notaTasti(m);
      return;
    case 'synth-ferma-note':
      if (!LIVE) fermaTasti();
      return;
    case 'drum-colpo':
      if (!LIVE) return void colpoDrum(m);
      return;
    case 'casse': // solo la cuffia: il SYNTH la manda sulle casse (uscita del live) o la riporta in cuffia. Il live non cambia mai
      if (LIVE) return;
      suCasse = !!m.on;
      uscitaVoluta = suCasse ? uscitaCasse : uscitaBase;
      return void controllaUscita();
    case 'synth-click':
      if (!LIVE) clickSynth(!!m.accento);
      return;
    case 'volume-cuffia': // il SYNTH ascolta piano (0,5); il CUE torna a 1. Con una sfumata breve, mai uno scalino
      volumeCuffiaVoluto = Math.max(0, Math.min(1, Number(m.volume)));
      volumeCuffia?.gain.setTargetAtTime(volumeCuffiaVoluto, ac.currentTime, SFUMATA_S);
      return;
    case 'guadagno-prova': // il preascolto di una clip: volume della clip × volume del CH (muto escluso). Una sfumata breve, mai uno scalino
      guadagnoProvaVoluto = Math.max(0, Math.min(1.5, Number.isFinite(Number(m.volume)) ? Number(m.volume) : 1));
      guadagnoProva?.gain.setTargetAtTime(guadagnoProvaVoluto, ac.currentTime, SFUMATA_S);
      return;
    case 'udibile': // cuffia on/off: il motore continua a girare, si spegne solo l'uscita
      getSuperdoughAudioController().output.destinationGain.gain.value = m.on ? 1 : 0;
      udibile = m.on;
      return;
  }
}

window.addEventListener('message', (e) => {
  const con = e.data?.porta;
  if (!con || !e.ports[0]) return;
  if (con === 'uscita') onda(false); // un'uscita nuova (o riaperta) riparte da capo: l'onda la richiede lei
  porte[con] = e.ports[0];
  porte[con].onmessage = ({ data }) =>
    ricevi(con, data).catch((e) => {
      // un comando che si rompe: lo si scrive, e chi aspetta una risposta la riceve subito (non dopo 5 secondi di silenzio)
      guasto(`${RUOLO} · comando «${data?.tipo}»`, e);
      const errore = `${RUOLO}: errore interno (${typeof e?.message === 'string' ? e.message : e})`;
      if (data?.id !== undefined) manda(con, { tipo: data.tipo === 'valuta' ? 'valutato' : 'risposta', id: data.id, errore });
    });
  // Chi arriva riceve subito il tempo e i livelli live.
  if (LIVE) {
    pubblicaMappa();
    aggiornaLivelli();
    mandaGlobali();
  }
});
window.cutx.suStashCambiato(configura);

// Per la prova automatica di robustezza (npm run prova).
globalThis.cutxStato = stato;
// Per le prove: le note vere che escono da un codice, per capire se il pianoroll e Strudel dicono la stessa cosa.
globalThis.cutxHaps = async (codice, da, a, g = 16, vel = false) => {
  const c = await compila(codice);
  if (c.errore) return { errore: c.errore };
  return c.pattern.queryArc(da, a).filter((h) => h.hasOnset()).map((h) => ({ i: +(h.whole.begin.valueOf() * g).toFixed(3), l: +((h.whole.end.valueOf() - h.whole.begin.valueOf()) * g).toFixed(3), n: typeof h.value.note === 'number' ? h.value.note : noteToMidi(h.value.note), ...(vel && h.value.velocity !== undefined && h.value.velocity !== 1 ? { v: Math.round(h.value.velocity * 100) / 100 } : {}) }));
};
// Per le prove: azzera i massimi e i conti della sentinella, così si misura una fase alla volta.
globalThis.cutxAzzeraMisure = () => {
  giroMax = 0;
  sentinella.azzera();
};
globalThis.cutxRegistro = (on) => {
  const r = registro;
  registro = on ? [] : null;
  return r;
};
// Per le prove: la presa da cui registrare quello che esce dal motore, e l'orario di un ciclo (prova-mano.js).
globalThis.cutxPresa = () => ({ precaricati, ac, uscita: getSuperdoughAudioController().output.destinationGain, tempo: (c) => rip.tempo(c), offsetMs });
globalThis.cutxTempoSet = tempoSet; // fase 4: il sync del PO-33 legge il tempo da qui

// Il motore parte comunque: se la configurazione lancia o non finisce in tempo (stash o uscita che non rispondono) si comincia
// lo stesso a girare, e quello che manca arriva quando arriva. Un motore che non parte e sembra vivo è il guasto peggiore.
await Promise.race([
  configura().catch((e) => {
    errore = `configurazione: ${e?.message ?? e}`;
    guasto(`${RUOLO} · configurazione`, e);
  }),
  new Promise((ok) => setTimeout(ok, 15000)),
]);
if (LIVE) {
  rip.mappa = { ciclo0: 0, t0: ac.currentTime, cps: CPS_INIZIALE };
  setInterval(pubblicaMappa, MAPPA_OGNI_MS);
}
setInterval(giro, TICK_S * 1000);
console.log(`motore ${RUOLO} pronto`);
