// Processo principale: finestre, protocollo cutx://, permessi, guardiano dei motori.
import { app, BrowserWindow, Menu, protocol, net, ipcMain, dialog, screen, session, shell, MessageChannelMain } from 'electron';
import path from 'node:path';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as stash from './stash.js';
import { doveApre } from './dove-uscita.js';
import { risolvi as risolviTesti } from '../renderer/testi-pubblico.js';
import * as preferenze from './preferenze.js';
import { consentito, trovaProgetti } from '../ableton/scansione.js';
import * as ableton from './ableton.js';
import * as log from './log.js';
import * as suoniStrudel from './suoni-strudel-ipc.js';
import { Moviola } from './moviola.js';
import { preparaStashLibretto } from './libretto-stash.js';

const QUI = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(QUI, '../../dist');
const PRELOAD = path.join(QUI, 'preload.cjs');
const ORIGINE = 'cutx://app';
const PERMESSI = new Set(['media', 'midi', 'midiSysex', 'speaker-selection']);
const ICONA = path.resolve(QUI, '../../risorse/icona/cutx.png');
// prova automatica: --prova (tutto), --prova=robustezza, --prova=brani; con --silenzioso solo fallimenti e conteggio
const PROVA = process.argv.find((a) => a === '--prova' || a.startsWith('--prova='))?.split('=')[1] ?? (process.argv.includes('--prova') ? 'robustezza,brani,entrata,livelli,browser,impostazioni,ableton,neon,tempo,solidita,uscita' : null);
const SCHERMATE = process.argv.find((a) => a.startsWith('--schermate='))?.slice('--schermate='.length); // giro di tutti i pannelli a più dimensioni
const LIBRETTO = process.argv.find((a) => a.startsWith('--libretto='))?.slice('--libretto='.length); // giro di schermate per il libretto stampato (src/main/libretto.js)
const FOTO = process.argv.find((a) => a.startsWith('--foto='))?.slice('--foto='.length); // foto della postazione
const FOTO_PROJ = process.argv.find((a) => a.startsWith('--foto-proj='))?.slice('--foto-proj='.length); // foto della schermata dei PROJ
const SALTINO = process.argv.includes('--saltino'); // misura del saltino al salvataggio
const SFONDO = process.argv.find((a) => a.startsWith('--sfondo='))?.slice('--sfondo='.length); // foto dello sfondo del proiettore
const CHIUSURA = process.argv.find((a) => a.startsWith('--chiusura='))?.slice('--chiusura='.length); // prova: si apre e si chiude in un certo modo

// OGNI flag di prova, foto o misura gira con dati a parte (CUTX-prova, CUTX-chiusura), accanto a una CUTX eventualmente aperta e senza
// toccarne le preferenze vere. Un flag nuovo si aggiunge QUI: se la cartella dati non è quella separata l'app non parte (guardia sotto).
// Prove e foto non devono portarmi l'app davanti mentre lavoro altrove (CUTX_PROVA_FUOCO=1 per riavere il vecchio comportamento).
const PER_PROVE = !!(PROVA || FOTO || FOTO_PROJ || SCHERMATE || LIBRETTO || SFONDO || SALTINO || CHIUSURA);
const SENZA_FUOCO = PER_PROVE && process.env.CUTX_PROVA_FUOCO !== '1';
// Prova «senza rete» (scripts/prova-suoni-strudel.mjs --senza-rete): l'app di prova non risolve nessun indirizzo (solo localhost), il resto del Mac resta in rete.
if (PER_PROVE && process.env.CUTX_PROVA_SENZA_RETE === '1') app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND, EXCLUDE localhost');
// Le mani: la prova automatica usa un video di una mano al posto della webcam (Chromium sa leggere un file come finta camera).
// Il file è un .mjpeg (o .y4m): da mano.mov si fa con ffmpeg (vedi docs/MANI.md). Senza il file la prova «mani» si salta.
const VIDEO_MANO = process.env.CUTX_VIDEO_MANO || path.join(app.getPath('home'), 'Progetti', 'cutx-prova-mani', 'mano.mjpeg');
if (PROVA && PROVA.split(',').some((p) => p === 'mani' || p === 'mani-dump') && existsSync(VIDEO_MANO)) {
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
  app.commandLine.appendSwitch('use-file-for-fake-video-capture', VIDEO_MANO);
}
// Due sessioni di lavoro non devono usare gli stessi dati di prova: CUTX_PROVA_NOME=altro dà dati (CUTX-prova-altro) e, se serve, CUTX_PROVA_STASH uno stash di prova a parte.
if (PER_PROVE) {
  const nome = (process.env.CUTX_PROVA_NOME || '').replace(/[^\w-]/g, '');
  const dati = path.join(app.getPath('appData'), CHIUSURA ? 'CUTX-chiusura' : LIBRETTO ? 'CUTX-libretto' : `CUTX-prova${nome ? `-${nome}` : ''}`);
  app.setPath('userData', dati);
  if (LIBRETTO) preparaStashLibretto(dati); // stash pulito a ogni giro: PROJ 01, pochi suoni con nomi veri, niente dei miei file
  const impostazioni = path.join(dati, 'impostazioni.json');
  if (!existsSync(impostazioni)) {
    mkdirSync(dati, { recursive: true });
    writeFileSync(impostazioni, JSON.stringify({ stash: process.env.CUTX_PROVA_STASH || path.join(app.getPath('home'), 'Progetti', 'cutx-stash-test') }));
  }
}

// CUTX dev (lo lancia il CUTX.command del Desktop con CUTX_DEV=1): gira accanto a quella installata dal .dmg, con nome, dati e
// registro a parte, e nel titolo DEV più il commit. Dello stash prende solo il percorso della prima volta (si lavora sugli stessi suoni).
const DEV = process.env.CUTX_DEV === '1' && !PER_PROVE;
const TITOLO = DEV ? `CUTX DEV ${process.env.CUTX_COMMIT ?? ''}`.trim() : 'CUTX';
if (DEV) {
  const vera = path.join(app.getPath('appData'), 'CUTX');
  app.setName('CUTX dev');
  const dati = path.join(app.getPath('appData'), 'CUTX-dev');
  app.setPath('userData', dati);
  const impostazioni = path.join(dati, 'impostazioni.json');
  if (!existsSync(impostazioni) && existsSync(path.join(vera, 'impostazioni.json'))) {
    try {
      const letta = JSON.parse(readFileSync(path.join(vera, 'impostazioni.json'), 'utf8'));
      const stash = letta.stash ?? letta.valigetta;
      mkdirSync(dati, { recursive: true });
      if (stash) writeFileSync(impostazioni, JSON.stringify({ stash }));
    } catch {}
  }
}

// Una sola CUTX alla volta: due motori live sulla stessa scheda sarebbero un disastro.
if (!app.requestSingleInstanceLock()) app.exit(0);

// CUTX si chiamava DANEEL: al primo avvio impostazioni e log passano alla cartella nuova.
function migraDaDaneel() {
  const sposta = (da, a) => {
    if (!existsSync(da) || existsSync(a)) return;
    mkdirSync(path.dirname(a), { recursive: true });
    renameSync(da, a);
  };
  const vecchiDati = path.join(app.getPath('appData'), 'daneel');
  for (const nome of ['impostazioni.json', 'log']) sposta(path.join(vecchiDati, nome), path.join(app.getPath('userData'), nome));
  const vecchiLog = path.join(path.dirname(app.getPath('logs')), 'DANEEL', 'avvio.log');
  sposta(vecchiLog, path.join(app.getPath('logs'), 'avvio-daneel.log'));
}
if (!PER_PROVE) migraDaDaneel();

// Il registro: errori e avvisi di tutti i processi, in ~/Library/Logs/CUTX (nelle prove, in una cartella a parte).
// La guardia: una prova che non sta nella cartella dati separata si ferma prima di toccare qualsiasi cosa.
if (PER_PROVE && !/CUTX-(prova|chiusura|libretto)$/.test(app.getPath('userData'))) {
  console.error(`prova con la cartella dati vera (${app.getPath('userData')}): mi fermo`);
  app.exit(3);
}
log.inizia(PER_PROVE ? path.join(app.getPath('userData'), 'log') : app.getPath('logs'));
// Un evento del guardiano o dell'app: nel terminale e nel registro.
const ev = (livello, fonte, testo) => {
  console.log(`[${fonte}] ${testo}`);
  log.scrivi(livello, fonte, testo);
};
// Un errore non gestito non deve far comparire finestre né fermare l'app: si scrive e si va avanti.
process.on('uncaughtException', (e) => log.scrivi('errore', 'main', `eccezione non gestita: ${e?.stack ?? e}`));
process.on('unhandledRejection', (e) => log.scrivi('errore', 'main', `promessa rifiutata: ${e?.stack ?? e}`));
// Chiudere da fuori (kill, spegnimento, Terminale) chiude CUTX come ⌘Q.
for (const segnale of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(segnale, () => app.quit());
app.on('child-process-gone', (_e, d) => ev('errore', 'processo', `${d.type} terminato (${d.reason}, codice ${d.exitCode})`));

let chiudendo = false; // l'app sta chiudendo: niente più riavvii né messaggi alle finestre
app.on('before-quit', () => (chiudendo = true));
const viva = (f) => !!f && !f.isDestroyed();

// La MOVIOLA (moviola.js): la scatola nera delle prove. Si accende e si spegne dalle impostazioni; scrive solo da qui, in modo asincrono.
const arrotonda1 = (x) => Math.round(x * 10) / 10;
function cpuProcessi() {
  const processi = new Map(app.getAppMetrics().map((m) => [m.pid, m.cpu.percentCPUUsage]));
  const out = { totale: arrotonda1([...processi.values()].reduce((a, b) => a + b, 0)) };
  for (const ruolo of ['controllo', 'live', 'cuffia', 'uscita', 'mani']) {
    const pid = finestre[ruolo] && !finestre[ruolo].isDestroyed() ? finestre[ruolo].webContents.getOSProcessId() : 0;
    if (processi.has(pid)) out[ruolo] = arrotonda1(processi.get(pid));
  }
  return out;
}
const moviola = new Moviola({ cartella: path.join(app.getPath('userData'), 'prove'), cpu: cpuProcessi });
log.agganciaA((livello, fonte, messaggio) => moviola.evento('log', livello, { fonte, messaggio })); // errori, avvisi e guardiano
function moviolaSegui(prefs) {
  if (prefs?.moviola && !moviola.accesa) {
    const file = moviola.avvia({ app: app.getVersion(), electron: process.versions.electron, sistema: `${process.platform} ${process.arch}` });
    ev(file ? 'info' : 'avviso', 'moviola', file ? `accesa: ${file}` : 'non riesco a scrivere la cartella delle prove');
  } else if (!prefs?.moviola && moviola.accesa) {
    moviola.ferma();
    ev('info', 'moviola', 'spenta');
  }
}
app.on('before-quit', () => moviola.ferma());
// Il contenuto web di una finestra, se esiste ancora (una finestra chiusa non si tocca).
const wcDi = (nome) => (viva(finestre[nome]) ? finestre[nome].webContents : null);
const padre = () => (viva(finestre.controllo) ? finestre.controllo : undefined);

app.on('second-instance', () => {
  const controllo = finestre.controllo;
  if (!viva(controllo)) return;
  if (controllo.isMinimized()) controllo.restore();
  controllo.focus();
});

// cutx:// deve essere un contesto sicuro: setSinkId, Web MIDI e getUserMedia funzionano solo lì.
protocol.registerSchemesAsPrivileged([
  { scheme: 'cutx', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Risolve rel dentro radice; null se prova a uscirne.
function dentro(radice, rel) {
  const p = path.resolve(radice, rel);
  return p === radice || p.startsWith(radice + path.sep) ? p : null;
}

let suoniStrudelIpc = null; // creato più sotto, quando ci sono avvisaMotori e le finestre
function serviFile(req) {
  const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
  let file;
  if (rel.startsWith('stash/')) {
    const radice = stash.radice();
    file = radice && dentro(radice, rel.slice('stash/'.length));
  } else if (rel.startsWith('suoni-strudel/')) {
    // i suoni di strudel.cc scaricati in locale: solo file dentro la cartella scelta
    const radice = suoniStrudelIpc?.cartella();
    file = radice && dentro(radice, rel.slice('suoni-strudel/'.length));
  } else if (rel.startsWith('anteprima/')) {
    // un file audio di un progetto Ableton, per sentirlo in cuffia prima di importarlo
    file = ableton.percorsoAnteprima(rel.slice('anteprima/'.length));
  } else {
    file = dentro(DIST, rel || 'index.html');
  }
  if (!file) return new Response('vietato', { status: 403 });
  return net.fetch(pathToFileURL(file).toString()).catch(() => new Response('non trovato', { status: 404 }));
}

const webPreferences = {
  preload: PRELOAD,
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  backgroundThrottling: false, // niente rallentamenti quando la finestra non è in primo piano
  autoplayPolicy: 'no-user-gesture-required', // i motori sono nascosti: non riceveranno mai un clic
};

// I messaggi delle pagine finiscono anche nel terminale.
function inoltraConsole(wc, nome) {
  wc.on('console-message', (e) => {
    if (e.level !== 'debug') console.log(`[${nome}] ${e.message}`);
    // errori e avvisi di ogni pagina vanno nel registro (tranne il rumore noto di Electron)
    if ((e.level === 'error' || e.level === 'warning') && !/Electron Security Warning|Insecure Content-Security-Policy|^%cElectron/.test(e.message)) {
      log.scrivi(e.level === 'error' ? 'errore' : 'avviso', nome, e.message);
    }
  });
}

// Tre finestre, tre processi: controllo (l'interfaccia), live e cuffia (motori nascosti).
// Più, quando è aperta, l'uscita: quello che vede il pubblico.
const finestre = { controllo: null, live: null, cuffia: null, uscita: null, mani: null };
const pronte = { controllo: false, live: false, cuffia: false, uscita: false, mani: false };
const COPPIE = [
  ['controllo', 'live'],
  ['controllo', 'cuffia'],
  ['live', 'cuffia'],
  ['live', 'uscita'],
  ['controllo', 'uscita'],
  ['controllo', 'mani'],
];

// Collega una finestra appena (ri)caricata alle altre con canali diretti, senza passare da qui.
function collega(nome) {
  for (const [a, b] of COPPIE) {
    if (a !== nome && b !== nome) continue;
    if (!pronte[a] || !pronte[b] || !viva(finestre[a]) || !viva(finestre[b])) continue;
    const { port1, port2 } = new MessageChannelMain();
    finestre[a].webContents.postMessage('porta', b, [port1]);
    finestre[b].webContents.postMessage('porta', a, [port2]);
  }
}

function seguiCaricamento(nome, finestra) {
  const attuale = () => finestre[nome] === finestra;
  inoltraConsole(finestra.webContents, nome);
  finestra.webContents.on('did-finish-load', () => {
    if (!attuale()) return;
    pronte[nome] = true;
    console.log(`[${nome}] pronto, processo ${finestra.webContents.getOSProcessId()}`);
    collega(nome);
  });
  return attuale;
}

// In prova la finestra è «presente» (così disegna e scorre davvero) ma trasparente, senza fuoco e senza clic: non si vede e non copre quello che guardo.
function mostraSenzaDisturbare(finestra) {
  if (!SENZA_FUOCO) return finestra.showInactive();
  finestra.setOpacity(0);
  finestra.setIgnoreMouseEvents(true);
  finestra.showInactive();
}

function creaControllo() {
  const finestra = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 640,
    backgroundColor: '#000000',
    title: TITOLO,
    webPreferences,
    show: !SENZA_FUOCO,
  });
  // (in prova la finestra di controllo resta nascosta: viva per l'editor e la tastiera, ma mai davanti a ciò che guardo)
  finestre.controllo = finestra;
  if (DEV) finestra.on('page-title-updated', (e) => e.preventDefault()); // il titolo della pagina non cancella DEV
  seguiCaricamento('controllo', finestra);
  // Se l'interfaccia crasha la ricarico: i motori non se ne accorgono e lei riprende da loro.
  finestra.webContents.on('render-process-gone', (_e, dettagli) => {
    pronte.controllo = false;
    ev('errore', 'controllo', `processo terminato (${dettagli.reason}), ricarico`);
    setTimeout(() => !chiudendo && viva(finestra) && finestra.webContents.reload(), 300);
  });
  finestra.on('unresponsive', () => ev('avviso', 'controllo', 'bloccata (i motori continuano)'));
  finestra.on('responsive', () => ev('info', 'controllo', 'di nuovo viva'));
  finestra.on('closed', () => {
    // chiusa lei, si chiude tutto, in qualsiasi ordine: si smette subito di parlare con le altre finestre
    if (finestre.controllo === finestra) finestre.controllo = null;
    pronte.controllo = false;
    app.quit();
  });
  finestra.loadURL(`${ORIGINE}/index.html`);
}

// Ogni motore vive in un processo suo: se uno si blocca o crasha, gli altri non lo sentono.
function creaMotore(ruolo) {
  if (chiudendo) return;
  pronte[ruolo] = false;
  const finestra = new BrowserWindow({ show: false, webPreferences });
  finestre[ruolo] = finestra;
  const attuale = seguiCaricamento(ruolo, finestra);
  finestra.webContents.on('render-process-gone', (_e, dettagli) => {
    if (!attuale() || chiudendo) return;
    ev('errore', ruolo, `processo terminato (${dettagli.reason}), riavvio`);
    riavviaMotore(ruolo);
  });
  // La cuffia bloccata si riavvia. Il live non si tocca mai: meglio aspettarlo che ucciderlo.
  finestra.on('unresponsive', () => {
    if (!attuale()) return;
    ev('avviso', ruolo, ruolo === 'cuffia' ? 'bloccato, lo riavvio' : 'bloccato: lo aspetto (il live non si riavvia da solo mentre risponde)');
    if (ruolo === 'cuffia') riavviaMotore(ruolo);
  });
  finestra.on('responsive', () => attuale() && ev('info', ruolo, 'di nuovo vivo'));
  finestra.on('closed', () => {
    if (finestre[ruolo] === finestra) finestre[ruolo] = null;
    pronte[ruolo] = false;
  });
  finestra.loadURL(`${ORIGINE}/motore.html?ruolo=${ruolo}`);
}

function riavviaMotore(ruolo) {
  if (chiudendo) return;
  const vecchia = finestre[ruolo];
  finestre[ruolo] = null;
  pronte[ruolo] = false;
  if (viva(vecchia)) vecchia.destroy();
  setTimeout(() => creaMotore(ruolo), 300);
}

// --- le mani (sperimentale) ---
// Una finestra nascosta in un processo suo, solo finché il riconoscimento è acceso: da spento non esiste e la camera è chiusa.
// Se si blocca o crasha la si chiude e si avvisa l'interfaccia (il filtro torna al fader): i motori audio non la sentono.
function creaMani() {
  if (chiudendo || viva(finestre.mani)) return;
  pronte.mani = false;
  const finestra = new BrowserWindow({ show: false, webPreferences });
  finestre.mani = finestra;
  const attuale = seguiCaricamento('mani', finestra);
  const chiudi = (motivo) => {
    if (!attuale()) return;
    ev('avviso', 'mani', motivo);
    chiudiMani();
    if (viva(finestre.controllo)) finestre.controllo.webContents.send('mani:chiusa', motivo);
  };
  finestra.webContents.on('render-process-gone', (_e, d) => chiudi(`processo terminato (${d.reason})`));
  finestra.on('unresponsive', () => chiudi('bloccata'));
  finestra.on('closed', () => {
    if (finestre.mani === finestra) finestre.mani = null;
    pronte.mani = false;
  });
  finestra.loadURL(`${ORIGINE}/mani.html`);
}
function chiudiMani() {
  const f = finestre.mani;
  finestre.mani = null;
  pronte.mani = false;
  if (viva(f)) f.destroy(); // la camera si chiude con lei
}
ipcMain.handle('mani:accendi', () => {
  creaMani();
  return true;
});
ipcMain.handle('mani:spegni', () => {
  chiudiMani();
  return true;
});
ipcMain.handle('mani:aperta', () => viva(finestre.mani));

// --- la finestra di uscita ---
// Una finestra normale: la sposto dove voglio, ⌃⌘F la mette a schermo intero sullo schermo in cui
// sta. CUTX ricorda schermo, posizione e modalità. Se si chiude o crasha, i motori non lo sentono.

// Solo se la posizione salvata cade ancora su uno schermo collegato.
function bordiValidi(b) {
  if (!b) return null;
  const visibile = screen.getAllDisplays().some(({ workArea: w }) => b.x < w.x + w.width - 40 && b.x + b.width > w.x + 40 && b.y < w.y + w.height - 40 && b.y + b.height > w.y);
  return visibile ? b : null;
}

function avvisaUscita() {
  wcDi('controllo')?.send('uscita-stato', viva(finestre.uscita));
}

// Il proiettore staccato e riattaccato a metà serata. Staccato: la finestra del pubblico si chiude (macOS la porterebbe sul monitor
// di controllo, a tutto schermo sopra la postazione) e NON si salva la sua nuova posizione: lo schermo ricordato resta il proiettore.
// Riattaccato: si riapre da sola dov'era. Il live non c'entra: non dipende mai da questa finestra.
let cambioSchermi = -Infinity; // quando è cambiato l'elenco degli schermi (per un attimo le posizioni non si salvano)
let schermoUscita = null; // l'id dello schermo su cui sta la finestra del pubblico
let riapriUscita = false; // chiusa perché il suo schermo è sparito: torna quando torna uno schermo
let schermiSeguiti = false;
function seguiSchermi() {
  if (schermiSeguiti) return;
  schermiSeguiti = true;
  screen.on('display-removed', (_e, d) => {
    cambioSchermi = Date.now();
    if (!viva(finestre.uscita) || schermoUscita !== d.id) return;
    ev('avviso', 'uscita', 'lo schermo del pubblico è stato scollegato: chiudo la finestra, torna quando lo ricolleghi');
    riapriUscita = true;
    finestre.uscita.close();
  });
  screen.on('display-added', () => {
    cambioSchermi = Date.now();
    if (!riapriUscita || viva(finestre.uscita)) return;
    riapriUscita = false;
    ev('info', 'uscita', 'schermo ricollegato: riapro la finestra del pubblico');
    setTimeout(() => !chiudendo && !viva(finestre.uscita) && creaUscita(), 1000); // un attimo perché macOS sistemi gli schermi
  });
}

function creaUscita() {
  if (chiudendo) return;
  if (viva(finestre.uscita)) return finestre.uscita.focus();
  seguiSchermi();
  riapriUscita = false;
  const ricordo = preferenze.leggi().uscita ?? {};
  const { schermo, intero: apriIntera, bordi } = doveApre({ schermi: screen.getAllDisplays(), primarioId: screen.getPrimaryDisplay().id, ricordo, bordiValidi });
  const b = schermo.bounds;
  schermoUscita = schermo.id;
  const finestra = new BrowserWindow({
    ...(bordi ?? { width: 1280, height: 720, x: b.x + Math.round((b.width - 1280) / 2), y: b.y + Math.round((b.height - 720) / 2) }),
    backgroundColor: '#050604',
    title: titoloUscita(),
    show: false,
    webPreferences,
  });
  // Si apre senza prendere il fuoco: le mani restano sulla postazione.
  if (!SENZA_FUOCO) finestra.once('ready-to-show', () => finestra.showInactive()); // in prova resta nascosta
  finestre.uscita = finestra;
  finestra.on('page-title-updated', (e) => e.preventDefault()); // il titolo lo decidono i testi per il pubblico
  pronte.uscita = false;
  seguiCaricamento('uscita', finestra);
  let bordiNormali = finestra.getBounds();
  let timer = null;
  const ricorda = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (finestra.isDestroyed()) return;
      if (Date.now() - cambioSchermi < 3000) return; // uno schermo è appena sparito o tornato: questo spostamento l'ha fatto macOS, non io
      const intero = finestra.isFullScreen();
      if (!intero) bordiNormali = finestra.getBounds();
      schermoUscita = screen.getDisplayMatching(finestra.getBounds()).id;
      preferenze.salva({ uscita: { bordi: bordiNormali, schermoIntero: intero, schermo: schermoUscita } }).catch((e) => ev('avviso', 'uscita', `posizione non salvata: ${e.message}`));
    }, 400);
  };
  for (const evento of ['move', 'resize', 'enter-full-screen', 'leave-full-screen']) finestra.on(evento, ricorda);
  finestra.webContents.on('render-process-gone', (_e, dettagli) => {
    pronte.uscita = false;
    ev('errore', 'uscita', `processo terminato (${dettagli.reason}), ricarico`);
    setTimeout(() => !chiudendo && viva(finestra) && finestra.webContents.reload(), 300);
  });
  // bloccata (non crashata): il pubblico vedrebbe un'immagine ferma senza che nessuno se ne accorga. Dopo 10 secondi la si fa ripartire.
  let bloccata = null;
  finestra.on('unresponsive', () => {
    ev('avviso', 'uscita', 'bloccata: se non si riprende in 10 secondi la ricarico');
    clearTimeout(bloccata);
    bloccata = setTimeout(() => !chiudendo && viva(finestra) && finestra.webContents.forcefullyCrashRenderer(), 10000); // poi la ricarica il gestore qui sopra
  });
  finestra.on('responsive', () => clearTimeout(bloccata));
  finestra.on('closed', () => {
    if (finestre.uscita === finestra) finestre.uscita = null;
    pronte.uscita = false;
    clearTimeout(timer);
    clearTimeout(bloccata);
    avvisaUscita();
  });
  if (apriIntera) finestra.once('ready-to-show', () => finestra.setFullScreen(true));
  finestra.loadURL(`${ORIGINE}/uscita.html`);
  avvisaUscita();
}

ipcMain.handle('uscita:onoff', () => {
  riapriUscita = false; // l'ho aperta o chiusa io: decido io
  if (viva(finestre.uscita)) finestre.uscita.close();
  else creaUscita();
  return viva(finestre.uscita);
});
// ⌃⌘F come il tasto «uscita»: apre (dov'era, o sul secondo schermo a tutto schermo) o chiude
ipcMain.handle('uscita:schermo-intero', () => {
  if (viva(finestre.uscita)) finestre.uscita.close();
  else creaUscita();
  return viva(finestre.uscita);
});
ipcMain.handle('uscita:aperta', () => viva(finestre.uscita));
// Solo per i test.
ipcMain.on('uscita:crasha', () => wcDi('uscita')?.forcefullyCrashRenderer());

function avvisaMotori() {
  for (const ruolo of ['live', 'cuffia']) {
    wcDi(ruolo)?.send('stash-cambiato');
  }
}

ipcMain.handle('stash:stato', () => stash.stato());
ipcMain.handle('stash:presenza', () => stash.presenza());
suoniStrudelIpc = suoniStrudel.registra({ preferenze, salvaPreferenze, padre, avvisaMotori, ev, perProve: PER_PROVE });
// La durata di un suono dello stash, se si può leggere dall'intestazione (WAV): per far tornare ▶ da solo a fine ascolto.
ipcMain.handle('suoni:durata', async (_e, rel) => {
  const radice = stash.radice();
  const file = radice && dentro(path.join(radice, 'suoni'), decodeURIComponent(String(rel)));
  try {
    return file ? await ableton.durataWav(file) : null;
  } catch {
    return null;
  }
});
ipcMain.handle('libreria:elenco', (_e, numero) => stash.elencoLibreria(numero));
// I PROJ. All'avvio: se uno è già aperto (l'interfaccia è ripartita) resta quello; se le impostazioni lo chiedono (o è una prova)
// si riapre l'ultimo; altrimenti l'interfaccia mostra la schermata dei PROJ.
ipcMain.handle('proj:avvio', async () => {
  const stato = await stash.stato();
  if (!stato.config) return { schermata: false, proj: null }; // niente stash: prima si sceglie quello
  if (stato.proj.aperto) return { schermata: false, proj: stato.proj };
  if (PER_PROVE && !process.argv.includes('--schermata-proj')) {
    const elenco = await stash.elencoProj();
    if (!elenco.length) return { schermata: false, proj: await stash.nuovoProj('prova') };
    return { schermata: false, proj: await stash.apriProj(stato.proj.ultimo ?? elenco.at(-1).numero) };
  }
  if (preferenze.leggi().riapriUltimoProj && stato.proj.ultimo) return { schermata: false, proj: await stash.apriProj(stato.proj.ultimo) };
  return { schermata: true, proj: stato.proj };
});
ipcMain.handle('proj:elenco', () => stash.elencoProj());
ipcMain.handle('proj:apri', (_e, numero) => stash.apriProj(numero));
ipcMain.handle('proj:nuovo', (_e, sottotitolo) => stash.nuovoProj(sottotitolo));
ipcMain.handle('proj:rinomina', (_e, numero, sottotitolo) => stash.rinominaProj(numero, sottotitolo));
ipcMain.handle('proj:copia-brano', (_e, da, file) => stash.copiaBranoDa(da, file));
ipcMain.handle('colpi:leggi', () => stash.leggiColpi());
ipcMain.handle('set:leggi', () => stash.leggiSet());
ipcMain.handle('set:scrivi', (_e, testo) => stash.scriviSet(testo));
ipcMain.handle('kit:leggi', () => stash.leggiKit());
ipcMain.handle('kit:scrivi', (_e, testo) => stash.scriviKit(testo));
ipcMain.handle('canali:leggi', () => stash.leggiCanali());
ipcMain.handle('canali:scrivi', (_e, testo) => stash.scriviCanali(testo));
ipcMain.handle('canali:cancella', () => stash.cancellaCanali());
ipcMain.handle('libreria:leggi', (_e, nome, numero) => stash.leggiBrano(nome, numero));
ipcMain.handle('libreria:scrivi', (_e, nome, testo, opzioni) => stash.scriviBrano(nome, testo, opzioni));
ipcMain.handle('preferenze:leggi', () => preferenze.leggi());
// Gli eventi delle finestre per la MOVIOLA arrivano a pacchetti, senza risposta; la cartella delle prove si apre dalle impostazioni.
ipcMain.on('moviola:eventi', (_e, pacchetto) => moviola.eventi(pacchetto));
ipcMain.handle('moviola:apri-cartella', async () => {
  mkdirSync(moviola.cartella, { recursive: true });
  return shell.openPath(moviola.cartella);
});
ipcMain.handle('preferenze:salva', (_e, modifiche) => salvaPreferenze(modifiche));

// Il titolo della finestra del pubblico segue i testi per il pubblico (si vede solo se non è a tutto schermo).
function titoloUscita() {
  const t = risolviTesti(preferenze.leggi()).titolo;
  const testo = t.acceso ? t.testo : ' ';
  return DEV ? `${TITOLO} · ${testo}` : testo;
}
function aggiornaTitoloUscita() {
  if (viva(finestre.uscita)) finestre.uscita.setTitle(titoloUscita());
}

// Un'immagine mia (svg/png/jpg/webp) per il logo sul proiettore: la scelgo (si parte dallo stash) e la finestra la legge come dato.
const IMMAGINI = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
ipcMain.handle('immagine:scegli', async () => {
  const r = await dialog.showOpenDialog(padre(), {
    title: 'Scegli il logo per il proiettore',
    defaultPath: stash.radice() ?? undefined,
    properties: ['openFile'],
    filters: [{ name: 'Immagini', extensions: ['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif'] }],
  });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('immagine:leggi', async (_e, percorso) => {
  const tipo = IMMAGINI[path.extname(String(percorso)).toLowerCase()];
  if (!tipo) return null;
  const dati = await readFile(percorso);
  if (dati.length > 5_000_000) return null;
  return `data:${tipo};base64,${dati.toString('base64')}`;
});
// --- Ableton: le cartelle dei progetti (solo lette) ---
async function salvaPreferenze(modifiche) {
  const nuove = await preferenze.salva(modifiche);
  moviolaSegui(nuove);
  for (const f of Object.values(finestre)) if (f && !f.isDestroyed()) f.webContents.send('preferenze-cambiate', nuove);
  aggiornaTitoloUscita();
  return nuove;
}
ipcMain.handle('ableton:aggiungi-cartella', async () => {
  const r = await dialog.showOpenDialog(padre(), {
    title: 'Dove tieni i progetti Ableton?',
    message: 'Scegli una cartella con dei progetti .als, o la cartella che li contiene tutti. CUTX li legge soltanto.',
    properties: ['openDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return preferenze.leggi();
  const attuali = preferenze.leggi().cartelleAbleton ?? [];
  return salvaPreferenze({ cartelleAbleton: [...new Set([...attuali, r.filePaths[0]])] });
});
ipcMain.handle('ableton:progetti', () => trovaProgetti(preferenze.leggi().cartelleAbleton ?? []));
ipcMain.handle('ableton:info', (_e, percorso) => ableton.info(percorso, preferenze.leggi().cartelleAbleton ?? []));
ipcMain.handle('ableton:file', async (_e, percorso, file) => {
  const cartelle = preferenze.leggi().cartelleAbleton ?? [];
  if (!consentito(percorso, cartelle)) return { errore: 'progetto fuori dalle cartelle scelte' };
  return { file: await ableton.risolviFile(path.dirname(percorso), file) };
});
// Cerca a mano un file audio (un file mancante, o lo stem di una traccia MIDI).
ipcMain.handle('ableton:scegli-file', async (_e, titolo) => {
  const r = await dialog.showOpenDialog(padre(), {
    title: titolo || 'Scegli il file audio',
    properties: ['openFile'],
    filters: [{ name: 'Audio', extensions: ['wav', 'aif', 'aiff', 'mp3', 'flac', 'ogg', 'm4a'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = await ableton.fileScelto(r.filePaths[0]);
  return f.errore ? f : { ...f, durata: await ableton.durataWav(f.percorso) };
});
// Importa: scrive il brano nella libreria dello stash e copia i suoni che servono. Se il brano c'è già
// non lo tocca (ritorna { esiste }): sovrascrive solo se gli si dice di sì.
ipcMain.handle('ableton:importa', async (_e, { file, testo, suoni, sovrascrivi }) => {
  const radice = stash.radice();
  if (!radice) return { errore: 'nessuno stash: sceglilo nella barra in alto' };
  try {
    const scritto = await stash.scriviBrano(file, testo, { sovrascrivi: !!sovrascrivi });
    if (scritto.esiste) return { esiste: true, file: scritto.file };
    const copie = await ableton.copiaSuoni(radice, suoni);
    // i motori rileggono solo se ci sono suoni nuovi: un brano nella libreria riguarda solo l'interfaccia
    if (copie.copiati.length) avvisaMotori();
    return { file: scritto.file, ...copie };
  } catch (e) {
    return { errore: String(e.message ?? e) };
  }
});
ipcMain.handle('ableton:modello', async (_e, percorso) => {
  try {
    return { modello: await ableton.modello(percorso, preferenze.leggi().cartelleAbleton ?? []) };
  } catch (e) {
    return { errore: String(e.message ?? e) };
  }
});

ipcMain.handle('stash:scegli', async () => {
  const r = await dialog.showOpenDialog(padre(), {
    title: 'Scegli lo stash',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return stash.stato();
  await stash.imposta(r.filePaths[0]);
  avvisaMotori();
  return stash.stato();
});
ipcMain.handle('stash:copia-info', () => stash.infoCopia());
let copiando = false;
ipcMain.handle('stash:copia', async (e) => {
  if (copiando) return { errore: 'una copia è già in corso' };
  copiando = true;
  try {
    return await stash.copiaStash((p) => e.sender.send('stash:copia-avanza', p));
  } catch (err) {
    return { errore: String(err.message ?? err) };
  } finally {
    copiando = false;
  }
});
ipcMain.handle('stash:rileggi', () => avvisaMotori()); // lo stash è tornato: i motori rileggono suoni e uscite
ipcMain.handle('stash:salva', async (_e, config) => {
  await stash.salvaConfig(config);
  avvisaMotori();
});
// Solo per i test di robustezza.
ipcMain.on('crasha', (_e, chi) => wcDi(chi)?.forcefullyCrashRenderer());

// Il registro (log.js) e le informazioni dell'app, per le impostazioni.
ipcMain.on('log:evento', (_e, livello, fonte, testo) => {
  log.scrivi(['info', 'avviso', 'errore'].includes(livello) ? livello : 'info', String(fonte).slice(0, 30), String(testo).slice(0, 4000));
});
ipcMain.handle('app:info', () => ({
  versione: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  sistema: `${process.platform} ${process.arch}`,
  registro: log.fileDelLog(),
}));
ipcMain.handle('log:mostra', () => {
  const file = log.fileDelLog();
  if (file) shell.showItemInFolder(file);
});

const CARTELLA_LOG = () => path.join(app.getPath('userData'), 'log');
ipcMain.handle('log:percorso', () => CARTELLA_LOG());
ipcMain.on('log', async (_e, nome, riga) => {
  const file = path.join(CARTELLA_LOG(), path.basename(nome));
  await mkdir(CARTELLA_LOG(), { recursive: true });
  await appendFile(file, riga + '\n');
});

// ⌘X ⌘C ⌘V ⌘A: il menu di macOS si prende questi tasti prima della pagina. Nella finestra di controllo li passo alla pagina, che
// decide (il pianoroll in primo piano li tiene per sé); se non li vuole li rimanda qui come comandi normali (campi di testo, editor).
const MODIFICA = ['cut', 'copy', 'paste', 'selectAll'];
function modificaMenu(azione, win) {
  const wc = (win ?? BrowserWindow.getFocusedWindow())?.webContents;
  if (!wc) return;
  if (wc === wcDi('controllo')) wc.send('modifica', azione);
  else wc[azione]();
}
ipcMain.on('modifica:nativa', (e, azione) => {
  if (MODIFICA.includes(azione)) e.sender[azione]();
});

// Menu nostro: quello predefinito di Electron si prende tasti che servono a CUTX (⌘0, ⌘R…).
function creaMenu() {
  const voce = (azione, label, accelerator) => ({ id: `modifica-${azione}`, label, accelerator, click: (_voce, win) => modificaMenu(azione, win) });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'appMenu' },
      {
        label: 'Modifica',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          voce('cut', 'Taglia', 'CmdOrCtrl+X'),
          voce('copy', 'Copia', 'CmdOrCtrl+C'),
          voce('paste', 'Incolla', 'CmdOrCtrl+V'),
          { role: 'pasteAndMatchStyle' },
          { role: 'delete' },
          voce('selectAll', 'Seleziona tutto', 'CmdOrCtrl+A'),
        ],
      },
      { label: 'Sviluppo', submenu: [{ role: 'toggleDevTools' }] },
      { role: 'windowMenu' },
    ]),
  );
}

// Solo per la prova di chiusura: apre l'app e la chiude in un certo modo. Chiudere deve essere pulito in qualsiasi ordine:
// niente errori, uscita con codice 0 e nessun processo rimasto acceso (lo controlla test/app/chiusura.test.js).
async function provaChiusura(modo) {
  const aspetta = (ms) => new Promise((r) => setTimeout(r, ms));
  const finche = async (fn, ms = 20000) => {
    for (const t = Date.now(); Date.now() - t < ms; await aspetta(100)) if (fn()) return true;
    return false;
  };
  setTimeout(() => {
    console.log('CHIUSURA-BLOCCATA');
    app.exit(2);
  }, 45000);
  if (!(await finche(() => pronte.controllo && pronte.live && pronte.cuffia))) {
    console.log('CHIUSURA-NONPRONTA');
    return app.exit(3);
  }
  await aspetta(1500);
  console.log('CHIUSURA-PRONTA');
  const conUscita = async () => {
    creaUscita();
    await finche(() => pronte.uscita);
    await aspetta(500);
  };
  switch (modo) {
    case 'controllo':
      return finestre.controllo.close();
    case 'uscita-prima':
      await conUscita();
      finestre.uscita.close();
      await aspetta(500);
      return finestre.controllo.close();
    case 'controllo-con-uscita':
      await conUscita();
      return finestre.controllo.close();
    case 'tutte-insieme':
      await conUscita();
      finestre.uscita.close();
      return finestre.controllo.close();
    case 'quit':
      await conUscita();
      return app.quit();
    case 'quit-subito':
      return app.quit();
    case 'crash-cuffia':
    case 'crash-live':
    case 'crash-controllo':
      wcDi(modo.replace('crash-', ''))?.forcefullyCrashRenderer();
      await aspetta(100);
      return viva(finestre.controllo) ? finestre.controllo.close() : app.quit();
    case 'attesa': // la chiude da fuori il test (SIGTERM)
      return undefined;
    default:
      console.log(`CHIUSURA-MODO-SCONOSCIUTO ${modo}`);
      return app.exit(4);
  }
}

app.on('window-all-closed', () => app.quit());

app.whenReady().then(async () => {
  app.dock?.setIcon(ICONA);
  if (SENZA_FUOCO) app.dock?.hide(); // in prova niente icona che salta nel Dock
  ev('info', 'avvio', `CUTX ${app.getVersion()} · Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · ${process.platform} ${process.arch}${PER_PROVE ? ' · prova' : ''}`);
  creaMenu();
  moviolaSegui(preferenze.leggi());
  stash.carica();
  stash.stato().then((st) => ev(st.mancante ? 'avviso' : 'info', 'avvio', st.percorso ? `stash: ${st.percorso}${st.mancante ? ' — NON COLLEGATO' : ''}` : 'nessuno stash scelto'), () => {});
  protocol.handle('cutx', serviFile);
  const nostro = (url) => url?.startsWith(ORIGINE);
  session.defaultSession.setPermissionRequestHandler((wc, permesso, cb) =>
    cb(PERMESSI.has(permesso) && nostro(wc.getURL())),
  );
  session.defaultSession.setPermissionCheckHandler((_wc, permesso, origine) =>
    PERMESSI.has(permesso) && nostro(origine),
  );
  creaMotore('live');
  creaMotore('cuffia');
  creaControllo();
  // l'uscita non si apre mai da sola: solo se l'ho chiesto nelle impostazioni («apri all'avvio»)
  if (preferenze.leggi().uscitaApriAvvio === true) creaUscita();
  // le prove stanno a parte e non entrano nel pacchetto: si caricano solo se le chiedi
  if (PROVA) import('./prova.js').then((m) => m.prova({ finestre, cartellaLog: CARTELLA_LOG(), parti: PROVA.split(',') })).then((ok) => app.exit(ok ? 0 : 1));
  if (FOTO_PROJ)
    import('./prova.js')
      .then(async (m) => {
        await new Promise((r) => setTimeout(r, 4000));
        await m.fotoProj(finestre, FOTO_PROJ);
      })
      .then(() => app.exit(0));
  if (FOTO) import('./prova.js').then((m) => m.foto({ finestre, file: FOTO })).then(() => app.exit(0));
  if (SALTINO) import('./prova.js').then((m) => m.saltino({ finestre })).then(() => app.exit(0));
  if (SFONDO) import('./prova.js').then((m) => m.sfondo({ finestre, cartella: path.resolve(SFONDO) })).then((ok) => app.exit(ok ? 0 : 1));
  if (SCHERMATE) import('./prova.js').then((m) => m.schermate({ finestre, cartella: path.resolve(SCHERMATE) })).then((n) => app.exit(n ? 1 : 0));
  if (LIBRETTO) import('./libretto.js').then((m) => m.libretto({ finestre, cartella: path.resolve(LIBRETTO.replace(/^~/, app.getPath('home'))) })).then((n) => app.exit(n ? 1 : 0));
  if (CHIUSURA) provaChiusura(CHIUSURA);
});
