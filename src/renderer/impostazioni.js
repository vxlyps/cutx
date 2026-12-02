// Le impostazioni: sezioni generale, audio, scorciatoie, proiezione, stash, estensioni.
// Qui le parti che si disegnano da una lista: interruttori, scorciatoie rimappabili, paracadute.
// L'audio (uscite, test, robustezza) lo gestisce app.js, che ha i motori.
import it from './testi/it.json';
import { AZIONI, caps, comboCifra, comboDa, conflitto, effettive, eRiservata } from './scorciatoie.js';
import { creaEditor } from './editor.js';
import { MODI, modoValido } from './sfondo.js';
import { MODI as MANI_MODI } from './mani-modi.js';
import { FREQUENZE, frequenzaDi } from '../cimice/sensore.js';
import { FREQUENZE_DISPETTI } from '../cimice/dispetti.js';
import { PREDEFINITI, SEGNAPOSTO, risolvi as risolviTesti } from './testi-pubblico.js';
import { Anteprima } from './anteprima.js';
import { OPZIONI, norma } from './scrittura.js';

const $ = (id) => document.getElementById(id);

const crea = (tag, classe, testo) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined) e.textContent = testo;
  return e;
};

// on / off, come nella tavola: acido se acceso
function interruttore(valore, cambia) {
  const gruppo = crea('div', 'segmenti');
  const on = crea('button', 'key', 'on');
  const off = crea('button', 'key', 'off');
  on.classList.toggle('acid', valore);
  off.classList.toggle('on', !valore);
  on.onclick = () => cambia(true);
  off.onclick = () => cambia(false);
  gruppo.append(on, off);
  return gruppo;
}

function rigaInterruttore({ nome, testo }, valore, cambia) {
  const riga = crea('div', 'imp-riga');
  const t = crea('div', 'imp-testo');
  t.append(crea('span', '', nome), crea('span', 'imp-nota', testo));
  riga.append(t, interruttore(valore, cambia));
  return riga;
}

export class Impostazioni {
  // dati: { preferenze(), salvaPreferenze(modifiche), config(), salvaConfig(modifiche), provaInCuffia(codice),
  //         scegliStash(), codiceParacaduteBase }
  constructor(dati) {
    this.dati = dati;
    this.catturando = null; // id dell'azione di cui sto scegliendo il tasto
    this.errore = null; // { id, testo }
    for (const b of document.querySelectorAll('#imp-nav [data-sez]')) b.onclick = () => this.vai(b.dataset.sez);
    $('scorciatoie-ripristina').onclick = () => this.dati.salvaPreferenze({ scorciatoie: {} });
    $('imp-cambia-stash').onclick = () => this.dati.scegliStash();
    $('imp-copia-stash').onclick = () => this.copiaStash();
    window.cutx.suCopiaAvanza?.((p) => {
      $('imp-copia-nota').textContent = `copio… ${p.fatti} di ${p.totale} file · ${Math.round(p.byte / 1048576)} di ${Math.round(p.byteTotali / 1048576)} MB`;
    });
    $('imp-ableton-aggiungi').onclick = () => window.cutx.aggiungiCartellaAbleton();
    $('imp-mostra-log').onclick = () => window.cutx.mostraLog();
    // la versione e dov'è il registro: si chiedono una volta
    window.cutx.infoApp().then((i) => {
      $('imp-versione').textContent = `versione ${i.versione}`;
      $('imp-versione-dettagli').textContent = `Electron ${i.electron} · Chromium ${i.chrome} · ${i.sistema}`;
      $('imp-registro').textContent = i.registro ?? 'non disponibile';
    });
    window.addEventListener('keydown', (e) => this.tasto(e), true);
    this.anteprima = new Anteprima($('imp-anteprima'), () => this.dati.preferenze());

    // l'editor del paracadute: ⌘↵ lo prova in cuffia, si salva da solo in stash.json
    let timer = null;
    this.editorParacadute = creaEditor({
      root: $('editor-paracadute'),
      codice: '',
      suValuta: () => this.dati.provaInCuffia(this.editorParacadute.codice),
      suFerma: () => {},
      suCambio: () => {
        if (this.caricando) return;
        clearTimeout(timer);
        timer = setTimeout(() => this.salvaParacadute(), 600);
      },
    });
    $('paracadute-cuffia').onclick = () => this.dati.provaInCuffia(this.editorParacadute.codice);
    $('paracadute-predefinito').onclick = () => {
      this.editorParacadute.codice = this.dati.codiceParacaduteBase;
      this.salvaParacadute(true);
    };
  }

  vai(nome) {
    for (const b of document.querySelectorAll('#imp-nav [data-sez]')) b.classList.toggle('on', b.dataset.sez === nome);
    for (const s of document.querySelectorAll('.imp-sez')) s.hidden = s.dataset.sez !== nome;
  }

  // Salva nel set: se è uguale al predefinito si toglie, così resta "il predefinito" anche se cambierà.
  async salvaParacadute(predefinito = false) {
    const codice = this.editorParacadute.codice;
    const base = this.dati.codiceParacaduteBase;
    await this.dati.salvaConfig({ paracadute: predefinito || codice.trim() === base.trim() ? '' : codice });
    $('paracadute-stato').textContent = 'salvato';
    setTimeout(() => ($('paracadute-stato').textContent = ''), 1500);
  }

  // --- scrittura umana: velocità, imperfezione, refusi ---

  disegnaScrittura() {
    const contenitore = $('imp-scrittura');
    if (contenitore.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // sto trascinando
    const p = this.dati.preferenze();
    const o = norma(p.scrittura);
    const salva = (parziale) => this.dati.salvaPreferenze({ scrittura: { ...norma(this.dati.preferenze().scrittura), ...parziale } });
    const cursore = ({ chiave, nome, nota, min, max, passo, etichetta }) => {
      const riga = crea('div', 'imp-riga imp-testi-riga');
      riga.dataset.voce = chiave;
      const t = crea('div', 'imp-testo');
      t.append(crea('span', '', nome), crea('span', 'imp-nota', nota));
      const comandi = crea('div', 'imp-controlli');
      const i = crea('input');
      i.type = 'range';
      i.min = min;
      i.max = max;
      i.step = passo;
      i.value = o[chiave];
      const valore = crea('span', 'lbl', etichetta(o[chiave]));
      let timer = null;
      i.oninput = () => {
        valore.textContent = etichetta(Number(i.value));
        clearTimeout(timer);
        timer = setTimeout(() => salva({ [chiave]: Number(i.value) }), 150);
      };
      const ripr = crea('button', 'key piccolo', 'ripristina');
      ripr.onclick = () => salva({ [chiave]: OPZIONI[chiave] });
      comandi.append(i, valore, ripr);
      riga.append(t, comandi);
      return riga;
    };
    const rivedi = crea('button', 'key', 'rivedi nell\'anteprima');
    rivedi.onclick = () => this.anteprima.riparti();
    const ultima = crea('div', 'imp-riga');
    ultima.append(crea('div', 'imp-testo'), rivedi);
    contenitore.replaceChildren(
      cursore({ chiave: 'velocita', nome: 'velocità', nota: '1 = naturale (circa 14 caratteri al secondo); se non basta il tempo accelera da sola', min: 0.4, max: 2.5, passo: 0.1, etichetta: (v) => `${v.toFixed(1)}×` }),
      cursore({ chiave: 'imperfezione', nome: 'imperfezione', nota: 'a raffiche, esitazioni prima dei numeri, qualche pausa a metà parola col cursore che lampeggia', min: 0, max: 1, passo: 0.05, etichetta: (v) => (v === 0 ? 'regolare' : `${Math.round(v * 100)}%`) }),
      cursore({ chiave: 'refusi', nome: 'refusi', nota: 'un tasto sbagliato, corretto subito. Spenti di default; al massimo «ogni tanto»', min: 0, max: 1, passo: 0.05, etichetta: (v) => (v === 0 ? 'mai' : v >= 0.95 ? 'ogni tanto' : `${Math.round(v * 100)}%`) }),
      ultima,
    );
  }

  // --- testi per il pubblico ---

  // Cambia una voce dei testi (o le toglie, per ripristinarla) e salva: la finestra di uscita e l'anteprima si aggiornano subito.
  salvaTesti(chiave, parziale) {
    const p = this.dati.preferenze();
    const tutti = { ...(p.testiPubblico ?? {}) };
    if (parziale === null) delete tutti[chiave];
    else tutti[chiave] = { ...(tutti[chiave] ?? {}), ...parziale };
    this.dati.salvaPreferenze({ testiPubblico: tutti });
  }

  disegnaTesti() {
    const contenitore = $('imp-testi');
    // mentre scrivo in un campo non si ricostruisce la lista: perderei il cursore (le preferenze arrivano comunque)
    if (contenitore.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    const p = this.dati.preferenze();
    const cfg = risolviTesti(p);
    const salvati = p.testiPubblico ?? {};
    const campo = (valore, cambia, classe = '') => {
      const i = crea('input', classe);
      i.type = 'text';
      i.value = valore;
      i.spellcheck = false;
      let timer = null;
      i.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => cambia(i.value), 250);
      };
      return i;
    };
    const riga = ({ chiave, nome, nota, acceso, onOff, testo, ripristina, extra = [] }) => {
      const r = crea('div', 'imp-riga imp-testi-riga');
      r.dataset.voce = chiave;
      const t = crea('div', 'imp-testo');
      const segn = SEGNAPOSTO[chiave];
      t.append(crea('span', '', nome), crea('span', 'imp-nota', segn && testo ? `${nota} · segnaposto: ${segn.map((x) => `{${x}}`).join(' ')}` : nota));
      const comandi = crea('div', 'imp-controlli');
      if (testo) comandi.append(campo(testo.valore, testo.cambia));
      comandi.append(...extra);
      if (onOff) comandi.append(interruttore(acceso, onOff));
      const ripr = crea('button', 'key piccolo', 'ripristina');
      ripr.onclick = ripristina;
      comandi.append(ripr);
      r.append(t, comandi);
      return r;
    };
    const voce = (chiave, nome, nota, { testo = true, acceso = true, extra = [] } = {}) =>
      riga({
        chiave,
        nome,
        nota,
        acceso: cfg[chiave].acceso,
        onOff: acceso ? (x) => this.salvaTesti(chiave, { acceso: x }) : null,
        testo: testo ? { valore: cfg[chiave].testo, cambia: (v) => this.salvaTesti(chiave, { testo: v }) } : null,
        ripristina: () => this.salvaTesti(chiave, null),
        extra,
      });

    // il logo: acceso/spento e un'immagine mia
    const scegli = crea('button', 'key piccolo', cfg.logo.immagine ? cfg.logo.immagine.split('/').pop() : 'scegli immagine…');
    scegli.title = cfg.logo.immagine ?? 'svg, png, jpg o webp: si parte dallo stash';
    scegli.onclick = async () => {
      const f = await window.cutx.scegliImmagine();
      if (f) this.salvaTesti('logo', { immagine: f });
    };
    const togli = crea('button', 'key piccolo', 'logo CUTX');
    togli.title = 'torna al logo di CUTX';
    togli.onclick = () => this.salvaTesti('logo', { immagine: null });
    const logo = voce('logo', 'logo', 'in alto a sinistra: quello di CUTX o una tua immagine', { testo: false, extra: cfg.logo.immagine ? [scegli, togli] : [scegli] });

    const neon = riga({
      chiave: 'neon',
      nome: 'neon',
      nota: 'l\'insegna accanto al gatto',
      acceso: cfg.neon.acceso,
      onOff: (x) => this.dati.salvaPreferenze({ insegna: x }),
      testo: { valore: cfg.neon.testo, cambia: (v) => this.salvaTesti('neon', { testo: v }) },
      ripristina: () => {
        this.salvaTesti('neon', null);
        this.dati.salvaPreferenze({ insegna: true });
      },
    });

    // le etichette dei livelli: i nomi automatici si rinominano (vuoto = nascosta); «paracadute» non si vede mai
    const nomi = crea('div', 'imp-controlli');
    for (const auto of Object.keys(PREDEFINITI.etichette.nomi)) {
      const c = campo(cfg.etichette.nomi[auto], (v) => this.salvaTesti('etichette', { nomi: { ...cfg.etichette.nomi, [auto]: v } }), 'corto');
      c.title = `come si chiama sul proiettore il livello «${auto}» (vuoto: senza etichetta)`;
      c.placeholder = auto;
      nomi.append(c);
    }
    const etichette = riga({
      chiave: 'etichette',
      nome: 'etichette dei livelli',
      nota: 'il nome sopra ogni livello. Rinomina «scratch» e «jam» (vuoto: nascosta). «paracadute» non compare mai',
      acceso: cfg.etichette.acceso,
      onOff: (x) => this.salvaTesti('etichette', { acceso: x }),
      ripristina: () => this.salvaTesti('etichette', null),
      extra: [...nomi.children],
    });

    contenitore.replaceChildren(
      logo,
      voce('bpm', 'BPM', 'il tempo, in alto'),
      voce('frase', 'numero di frase', 'in basso a destra'),
      neon,
      voce('titolo', 'titolo della finestra', 'la barra del titolo, se la finestra non è a tutto schermo'),
      etichette,
      voce('muto', 'muto', 'accanto al nome del livello in muto'),
      voce('conto', 'conto alla rovescia', 'prima che il livello entri'),
      voce('scrittura', 'in scrittura', 'mentre riscrivo un livello o il jam'),
      voce('coda', 'coda', 'le righe .lpf(…), .fast(…) sotto il codice e il volume', { testo: false }),
      voce('globale', 'righe globali', 'le righe all(x => …) scritte dal fader e dai colpi «su tutto», in fondo ai livelli', { testo: false }),
      voce('striscia', 'striscia delle note', 'sotto ogni livello: le note vere del ciclo e la testina che scorre', { testo: false }),
      voce('onda', 'onda sotto la batteria', 'sotto il beat e le clip · drum: i puntini LED del suono vero, grandi, al posto delle note', { testo: false }),
      voce('mano', 'la mano sul proiettore', 'quando le mani sono accese: lo scheletro della mia mano (mai l\'immagine della camera), il modo e il valore, in alto al centro', { testo: false }),
      voce('misuratore', 'misuratore del suono', 'a destra della striscia: il suono vero del livello in dB (spento di default)', { testo: false }),
      voce('commenti', 'commenti // nel codice', 'acceso: il pubblico legge anche le righe di commento', { testo: false }),
      voce('preambolo', 'preambolo del brano', 'acceso: si vedono le righe sopra la sezione (setcpm del brano…). Spento: solo sul mio schermo. Un setcpm scritto dal vivo si vede sempre', { testo: false }),
      voce('controller', 'scritta del controller', 'fase 4: la scritta grande di quello che tocco'),
      voce('scena', 'nome della scena', 'fase 4: intro, drop… del beat'),
      voce('brano', 'nome del brano che entra', 'passando al prossimo brano compare per un attimo (spento di default)'),
      (() => {
        const r = crea('div', 'imp-riga');
        const t = crea('div', 'imp-testo');
        t.append(crea('span', '', 'avvisi ed errori'), crea('span', 'imp-nota', 'non compaiono mai sul proiettore, solo sul tuo schermo: non si cambia'));
        r.append(t, crea('span', 'lbl', 'mai'));
        return r;
      })(),
    );
    this.anteprima.aggiorna();
    void salvati;
  }

  // Si ridisegna quando cambiano preferenze o stash, o all'apertura.
  disegna() {
    const p = this.dati.preferenze();
    const frase = $('imp-frase');
    frase.replaceChildren(
      ...[8, 16, 32].map((n) => {
        const b = crea('button', `key${p.lunghezzaFrase === n ? ' on' : ''}`, String(n));
        b.onclick = () => this.dati.salvaPreferenze({ lunghezzaFrase: n });
        return b;
      }),
    );
    const gruppo = (id, voci) => $(id).replaceChildren(...voci.map((v) => rigaInterruttore(v, p[v.chiave] !== false, (x) => this.dati.salvaPreferenze({ [v.chiave]: x }))));
    gruppo('imp-apertura', it.impostazioni.apertura);
    gruppo('imp-help', it.impostazioni.help);
    this.disegnaTesti();
    this.disegnaScrittura();
    // le dissolvenze: cicli (0 = di botto), se solo volume o anche filtro, il filtro dell'uscita, il paracadute
    const sceltaPref = (nome, testo, valori, chiave, predefinito) => {
      const riga = crea('div', 'imp-riga');
      const t = crea('div', 'imp-testo');
      t.append(crea('span', '', nome), crea('span', 'imp-nota', testo));
      const gruppoBottoni = crea('div', 'segmenti');
      for (const [valore, etichetta] of valori) {
        const b = crea('button', `key${(p[chiave] ?? predefinito) === valore ? ' on' : ''}`, etichetta);
        b.onclick = () => this.dati.salvaPreferenze({ [chiave]: valore });
        gruppoBottoni.append(b);
      }
      riga.append(t, gruppoBottoni);
      return riga;
    };
    const cicli = [[0, '0'], [1, '1'], [2, '2'], [4, '4']];
    $('imp-dissolvenze').replaceChildren(
      sceltaPref('dissolvenza in entrata', 'cicli di sfumata di un livello che entra (0: di botto). Nel CUE si cambia al volo', cicli, 'dissolvenzaEntrata', 0),
      sceltaPref('dissolvenza in uscita', 'quanto sfuma un livello che togli: resta nella pila, attenuato, e un clic lo salva', cicli, 'dissolvenzaUscita', 0),
      sceltaPref('tipo', 'solo volume, oppure volume più filtro (entra aprendo un passa-basso, esce con un filtro)', [['volume', 'volume'], ['filtro', 'volume + filtro']], 'dissolvenzaTipo', 'volume'),
      sceltaPref('filtro in uscita', 'come si chiude un livello che esce con il filtro', [['hp', 'passa-alto che sale'], ['lp', 'passa-basso che chiude']], 'dissolvenzaFiltroUscita', 'hp'),
      sceltaPref('scivolata dei valori', 'un numero della coda cambiato a mano (.lpf, .delay, .room…) scivola dal vecchio al nuovo in questo tempo; dalle manopole segue subito la mano', [[0, '0'], [0.25, '¼ (1 battito)'], [0.5, '½'], [1, '1 battuta']], 'scivolata', 0.25),
      sceltaPref(it.impostazioni.transizione.nome, it.impostazioni.transizione.testo, [['sweep 8', 'sweep 8'], ['sweep 4', 'sweep 4'], ['cut', 'cut']], 'transizione', 'sweep 8'),
      sceltaPref('transizione del paracadute', 'cicli in cui il paracadute sostituisce quello che suona (esce col passa-alto, lui entra aprendo il filtro). 0: di botto', [[0, '0'], [1, '1'], [2, '2'], [4, '4']], 'paracaduteCicli', 2),
    );
    gruppo('imp-proiezione', it.impostazioni.proiezione);
    const sfondo = modoValido(p.sfondoProiettore);
    const riga = crea('div', 'imp-riga');
    const testo = crea('div', 'imp-testo');
    testo.append(crea('span', '', it.impostazioni.sfondo.nome), crea('span', 'imp-nota', it.impostazioni.sfondo.testo));
    const scelta = crea('div', 'segmenti');
    for (const modo of MODI) {
      const b = crea('button', `key${modo === sfondo ? ' on' : ''}`, modo);
      b.onclick = () => this.dati.salvaPreferenze({ sfondoProiettore: modo });
      scelta.append(b);
    }
    riga.append(testo, scelta);
    $('imp-proiezione').append(riga);
    gruppo('imp-paracadute', [it.impostazioni.paracadute]);
    $('imp-proj-riapri').replaceChildren(rigaInterruttore(it.proj.riapri, !!this.dati.preferenze().riapriUltimoProj, (x) => this.dati.salvaPreferenze({ riapriUltimoProj: x })));
    this.disegnaMani();
    this.disegnaCimice();
    this.disegnaMoviola();
    this.disegnaScorciatoie();
    this.disegnaAbleton();
    this.disegnaCopia();
    const config = this.dati.config();
    $('imp-stash-nome').textContent = config.nome ?? 'nessuno stash';
    $('imp-stash-percorso').textContent = this.dati.percorsoStash() ?? 'scegli una cartella: diventa lo stash del set';
    // il paracadute del set, senza sovrascrivere quello che sto scrivendo
    if (!this.editorParacadute.haFuoco()) {
      const voluto = config.paracadute || this.dati.codiceParacaduteBase;
      if (this.editorParacadute.codice !== voluto) {
        this.caricando = true;
        this.editorParacadute.codice = voluto;
        this.caricando = false;
      }
    }
  }

  // --- la copia di sicurezza dello stash sul Mac ---

  async copiaStash() {
    const bottone = $('imp-copia-stash');
    bottone.disabled = true;
    $('imp-copia-nota').textContent = 'preparo la copia…';
    const r = await window.cutx.copiaStash();
    bottone.disabled = false;
    if (r.errore) $('imp-copia-nota').textContent = `non riuscita: ${r.errore}`;
    else $('imp-copia-nota').textContent = r.copiati ? `fatto: ${r.copiati} file copiati (${Math.round(r.byte / 1048576)} MB), ${r.uguali} erano già a posto` : `era già tutto copiato (${r.uguali} file) · ${r.cartella}`;
    this.disegnaCopia(false);
  }

  async disegnaCopia(scriviNota = true) {
    const i = await window.cutx.infoCopiaStash();
    if (scriviNota && !$('imp-copia-nota').textContent.startsWith('copio')) {
      const quando = i.quando ? new Date(i.quando).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : null;
      $('imp-copia-nota').textContent = i.esiste ? `${i.cartella} · ultima copia: ${quando ?? 'non so quando'}${i.inUso ? ' · IN USO adesso (l\'SSD non c\'è)' : ''}` : `${i.cartella} · non c'è ancora una copia: falla prima della serata, con l'SSD attaccato`;
    }
    const riga = $('imp-copia-uso');
    riga.replaceChildren();
    const testo = crea('div', 'imp-testo');
    testo.append(crea('span', '', 'se l\'SSD non c\'è all\'avvio, usa la copia'), crea('span', 'imp-nota', 'un avviso in cima lo dice; quello che salvi resta nella copia. Appena l\'SSD torna, CUTX torna da solo allo stash vero.'));
    const scelta = crea('div', 'segmenti');
    for (const [v, nome] of [[true, 'sì'], [false, 'no']]) {
      const b = crea('button', `key${i.usa === v ? ' on' : ''}`, nome);
      b.onclick = async () => {
        await this.dati.salvaPreferenze({ usaCopiaStash: v });
        this.disegnaCopia();
      };
      scelta.append(b);
    }
    riga.append(testo, scelta);
  }

  // --- ableton: le cartelle dei progetti ---

  async disegnaAbleton() {
    const cartelle = this.dati.preferenze().cartelleAbleton ?? [];
    const progetti = cartelle.length ? await window.cutx.progettiAbleton() : [];
    const gruppo = $('imp-ableton');
    gruppo.replaceChildren();
    if (!cartelle.length) gruppo.append(crea('p', 'secondario', 'nessuna cartella: aggiungine una'));
    for (const c of cartelle) {
      const quanti = progetti.filter((p) => p.percorso.startsWith(c + '/')).length;
      const riga = crea('div', 'imp-riga');
      const t = crea('div', 'imp-testo');
      t.append(crea('span', '', c.split('/').pop() || c), crea('span', 'imp-nota', `${c} · ${quanti} ${quanti === 1 ? 'progetto' : 'progetti'}`));
      const togli = crea('button', 'key', 'togli');
      togli.onclick = () => this.dati.salvaPreferenze({ cartelleAbleton: cartelle.filter((x) => x !== c) });
      riga.dataset.cartella = c;
      riga.append(t, togli);
      gruppo.append(riga);
    }
  }

  // --- scorciatoie ---

  // Le mani (sperimentale): accese di serie o no, quale camera, la sensibilità. Il tasto M (tra le scorciatoie) le accende e spegne.
  disegnaMani() {
    const m = it.mani;
    $('imp-titolo-mani').textContent = m.titolo;
    const p = { acceso: false, camera: '', sensibilita: 0.5, modo: 'filtro', ambito: 'tutto', aggancioMs: 500, numMani: 2, ...this.dati.preferenze().mani };
    const salva = (parziale) => this.dati.salvaPreferenze({ mani: { ...p, ...this.dati.preferenze().mani, ...parziale } });
    // una riga con una tendina (modo di partenza, su cosa agisce)
    const tendina = (id, testi, valori, scelto, cambia) => {
      const riga = crea('div', 'imp-riga');
      const t = crea('div', 'imp-testo');
      t.append(crea('span', '', testi.nome), crea('span', 'imp-nota', testi.testo));
      const sel = crea('select');
      sel.id = id;
      for (const [v, nome] of valori) sel.append(new Option(nome, v));
      sel.value = scelto;
      sel.onchange = () => cambia(sel.value);
      riga.append(t, sel);
      return riga;
    };
    const modo = tendina('imp-mani-modo', m.modo, Object.entries(MANI_MODI).map(([id, x]) => [id, x.nome]), p.modo, (v) => salva({ modo: v }));
    const ambito = tendina('imp-mani-ambito', m.ambito, [['tutto', m.ambito.tutto], ['livello', m.ambito.livello]], p.ambito, (v) => salva({ ambito: v }));
    const aggancio = crea('div', 'imp-riga');
    const ta = crea('div', 'imp-testo');
    ta.append(crea('span', '', m.aggancio.nome), crea('span', 'imp-nota', m.aggancio.testo));
    const ca = crea('div', 'imp-controlli');
    const ia = crea('input');
    ia.id = 'imp-mani-aggancio';
    ia.type = 'range';
    ia.min = 300;
    ia.max = 1500;
    ia.step = 50;
    ia.value = p.aggancioMs;
    const va = crea('span', 'lbl', `${(p.aggancioMs / 1000).toFixed(2)} s`);
    let timerA = null;
    ia.oninput = () => {
      va.textContent = `${(Number(ia.value) / 1000).toFixed(2)} s`;
      clearTimeout(timerA);
      timerA = setTimeout(() => salva({ aggancioMs: Number(ia.value) }), 150);
    };
    ca.append(ia, va);
    aggancio.append(ta, ca);
    const camera = crea('div', 'imp-riga');
    const t = crea('div', 'imp-testo');
    t.append(crea('span', '', m.camera.nome), crea('span', 'imp-nota', m.camera.testo));
    const scelta = crea('select');
    scelta.id = 'imp-mani-camera';
    scelta.append(new Option(m.cameraPredefinita, ''));
    // i nomi delle camere si vedono solo dopo che la camera è stata usata almeno una volta: finché mancano, «camera 1, 2…»
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((lista) => {
        lista.filter((d) => d.kind === 'videoinput').forEach((d, i) => scelta.append(new Option(d.label || `camera ${i + 1}`, d.deviceId)));
        if (p.camera && ![...scelta.options].some((o) => o.value === p.camera)) scelta.append(new Option(`${p.camera.slice(0, 8)}… (non collegata)`, p.camera));
        scelta.value = p.camera;
      })
      .catch(() => {});
    scelta.onchange = () => salva({ camera: scelta.value });
    camera.append(t, scelta);
    const sens = crea('div', 'imp-riga');
    const ts = crea('div', 'imp-testo');
    ts.append(crea('span', '', m.sensibilita.nome), crea('span', 'imp-nota', m.sensibilita.testo));
    const comandi = crea('div', 'imp-controlli');
    const i = crea('input');
    i.id = 'imp-mani-sensibilita';
    i.type = 'range';
    i.min = 0;
    i.max = 1;
    i.step = 0.05;
    i.value = p.sensibilita;
    const valore = crea('span', 'lbl', `${Math.round(p.sensibilita * 100)}%`);
    let timer = null;
    i.oninput = () => {
      valore.textContent = `${Math.round(Number(i.value) * 100)}%`;
      clearTimeout(timer);
      timer = setTimeout(() => salva({ sensibilita: Number(i.value) }), 150);
    };
    comandi.append(i, valore);
    sens.append(ts, comandi);
    $('imp-mani').replaceChildren(
      rigaInterruttore(m.serie, !!p.acceso, (x) => salva({ acceso: x })),
      modo,
      ambito,
      aggancio,
      rigaInterruttore(m.dueMani, p.numMani !== 1, (x) => salva({ numMani: x ? 2 : 1 })),
      camera,
      sens,
      crea('p', 'secondario a-capo', m.cosaFa),
    );
  }

  // La cimice (solo disegno): accesa o no, quanto spesso entra, drop, grandezza, velocità, lampi.
  disegnaCimice() {
    const c = it.cimice;
    $('imp-titolo-cimice').textContent = c.titolo;
    const p = { acceso: true, cooldown: 8, probabilita: 0.5, durataMin: 4, durataMax: 8, folle: true, battuteFolle: 4, sensibilitaDrop: 0.5, scala: 1, velocita: 1, lampi: true, corrompe: true, trema: true, dispetti: false, dispettiFrequenza: 'ogni_tanto', intensita: 0.6, crescita: 45, hackMinuti: 2, ...this.dati.preferenze().cimice };
    const salva = (parziale) => this.dati.salvaPreferenze({ cimice: { ...p, ...this.dati.preferenze().cimice, ...parziale } });
    const riga = (testi, controllo) => {
      const r = crea('div', 'imp-riga');
      const t = crea('div', 'imp-testo');
      t.append(crea('span', '', testi.nome), crea('span', 'imp-nota', testi.testo ?? ''));
      r.append(t, controllo);
      return r;
    };
    // un cursore che salva dopo un attimo (come quelli delle mani)
    const cursore = (id, min, max, step, valore, testo, cambia, ritardo = 150) => {
      const box = crea('div', 'imp-controlli');
      const i = crea('input');
      i.id = id;
      i.type = 'range';
      i.min = min;
      i.max = max;
      i.step = step;
      i.value = valore;
      const v = crea('span', 'lbl', testo(valore));
      let timer = null;
      i.oninput = () => {
        v.textContent = testo(Number(i.value));
        clearTimeout(timer);
        timer = setTimeout(() => cambia(Number(i.value)), ritardo);
      };
      box.append(i, v);
      return box;
    };
    const frequenza = frequenzaDi(p);
    const sel = crea('select');
    sel.id = 'imp-cimice-frequenza';
    for (const nome of Object.keys(FREQUENZE)) sel.append(new Option(c.frequenza.valori[nome], nome));
    if (frequenza === 'personalizzata') sel.append(new Option(c.frequenza.valori.personalizzata, 'personalizzata'));
    sel.value = frequenza;
    sel.onchange = () => { if (FREQUENZE[sel.value]) salva(FREQUENZE[sel.value]); };
    const selFreqDispetti = crea('select');
    selFreqDispetti.id = 'imp-cimice-dispetti-frequenza';
    for (const nome of Object.keys(FREQUENZE_DISPETTI)) selFreqDispetti.append(new Option(c.frequenza.valori[nome], nome));
    selFreqDispetti.value = FREQUENZE_DISPETTI[p.dispettiFrequenza] ? p.dispettiFrequenza : 'ogni_tanto';
    selFreqDispetti.onchange = () => salva({ dispettiFrequenza: selFreqDispetti.value });
    const durata = crea('div', 'imp-controlli');
    const dMin = cursore('imp-cimice-durata-min', 2, 16, 1, p.durataMin, (n) => `${n}`, (n) => salva({ durataMin: n, durataMax: Math.max(n, p.durataMax) }));
    const dMax = cursore('imp-cimice-durata-max', 2, 32, 1, p.durataMax, (n) => `${n} battute`, (n) => salva({ durataMax: n, durataMin: Math.min(n, p.durataMin) }));
    durata.append(...dMin.children, ...dMax.children);
    $('imp-cimice').replaceChildren(
      rigaInterruttore(c.acceso, !!p.acceso, (x) => salva({ acceso: x })),
      riga(c.frequenza, sel),
      riga(c.cooldown, cursore('imp-cimice-cooldown', 0, 32, 1, p.cooldown, (n) => `${n} battute`, (n) => salva({ cooldown: n }))),
      riga(c.probabilita, cursore('imp-cimice-probabilita', 0, 1, 0.05, p.probabilita, (n) => `${Math.round(n * 100)}%`, (n) => salva({ probabilita: n }))),
      riga(c.durata, durata),
      rigaInterruttore(c.folle, p.folle !== false, (x) => salva({ folle: x })),
      riga(c.battuteFolle, cursore('imp-cimice-battute-folle', 1, 16, 1, p.battuteFolle, (n) => `${n} battute`, (n) => salva({ battuteFolle: n }))),
      riga(c.sensibilitaDrop, cursore('imp-cimice-sensibilita', 0, 1, 0.05, p.sensibilitaDrop, (n) => `${Math.round(n * 100)}%`, (n) => salva({ sensibilitaDrop: n }))),
      riga(c.scala, cursore('imp-cimice-scala', 0.5, 2, 0.05, p.scala, (n) => `×${n.toFixed(2)}`, (n) => salva({ scala: n }), 40)),
      riga(c.velocita, cursore('imp-cimice-velocita', 0.5, 2, 0.1, p.velocita, (n) => `×${n.toFixed(1)}`, (n) => salva({ velocita: n }))),
      rigaInterruttore(c.lampi, p.lampi !== false, (x) => salva({ lampi: x })),
      rigaInterruttore(c.corrompe, p.corrompe !== false, (x) => salva({ corrompe: x })),
      rigaInterruttore(c.trema, p.trema !== false, (x) => salva({ trema: x })),
      rigaInterruttore(c.dispetti, p.dispetti === true, (x) => salva({ dispetti: x })),
      riga(c.dispettiFrequenza, selFreqDispetti),
      riga(c.intensita, cursore('imp-cimice-intensita', 0, 1, 0.05, p.intensita, (n) => `${Math.round(n * 100)}%`, (n) => salva({ intensita: n }))),
      riga(c.crescita, cursore('imp-cimice-crescita', 0, 90, 5, p.crescita, (n) => (n === 0 ? 'sempre uguale' : `${n} min`), (n) => salva({ crescita: n }))),
      riga(c.hackMinuti, cursore('imp-cimice-hack', 1, 3, 0.5, p.hackMinuti, (n) => `${n} min`, (n) => salva({ hackMinuti: n }))),
      crea('p', 'secondario a-capo', c.firma),
    );
  }

  // La MOVIOLA: interruttore, il tasto SEGNA del controller (quello della tastiera sta tra le scorciatoie), la cartella delle prove.
  disegnaMoviola() {
    const p = this.dati.preferenze();
    const m = it.moviola;
    $('imp-titolo-moviola').textContent = m.titolo;
    const righe = [rigaInterruttore(m.interruttore, !!p.moviola, (x) => this.dati.salvaPreferenze({ moviola: x }))];
    const nota = p.moviolaTastoController ?? null;
    const tasto = crea('div', 'imp-riga');
    const testo = crea('div', 'imp-testo');
    testo.append(crea('span', '', m.tastoController.nome), crea('span', 'imp-nota', m.tastoController.testo));
    const gruppoTasto = crea('div', 'segmenti');
    const scegli = crea('button', `key${this.scegliendoTasto ? ' on' : ''}`, this.scegliendoTasto ? m.premi : nota === null ? m.scegli : this.dati.moviolaPosto(nota) || `nota ${nota}`);
    scegli.onclick = () => {
      if (this.scegliendoTasto) {
        this.scegliendoTasto = false;
        this.dati.moviolaAnnullaScelta();
      } else {
        this.scegliendoTasto = true;
        this.dati.moviolaScegliTasto((n) => {
          this.scegliendoTasto = false;
          this.dati.salvaPreferenze({ moviolaTastoController: n });
        });
      }
      this.disegnaMoviola();
    };
    gruppoTasto.append(scegli);
    if (nota !== null) {
      const togli = crea('button', 'key', m.togli);
      togli.onclick = () => this.dati.salvaPreferenze({ moviolaTastoController: null });
      gruppoTasto.append(togli);
    }
    tasto.append(testo, gruppoTasto);
    const cartella = crea('div', 'imp-riga');
    const apri = crea('button', 'key', m.apri);
    apri.onclick = () => this.dati.moviolaApriCartella();
    cartella.append(crea('div', 'imp-testo'), apri);
    righe.push(tasto, cartella);
    $('imp-moviola').replaceChildren(...righe);
  }

  disegnaScorciatoie() {
    const mappa = effettive(this.dati.preferenze().scorciatoie);
    const elenco = $('scorciatoie-elenco');
    elenco.replaceChildren();
    for (const a of AZIONI) {
      const riga = crea('div', 'imp-riga');
      riga.dataset.azione = a.id;
      riga.append(Object.assign(crea('span', ''), { textContent: a.nome, style: 'flex:1' }));
      const cambiata = mappa[a.id] !== a.predefinita;
      if (this.errore?.id === a.id) {
        riga.classList.add('errore-riga');
        riga.append(crea('span', 'cap-errore', this.errore.testo));
      }
      const gruppo = crea(a.id === 'esci' ? 'span' : 'button', 'cap-gruppo');
      if (this.catturando === a.id) {
        riga.classList.add('cattura');
        riga.append(crea('span', 'lbl', 'premi un tasto…'));
        gruppo.append(crea('span', 'cap', '_'));
      } else {
        for (const c of caps(mappa[a.id])) gruppo.append(crea('span', 'cap', c));
        if (cambiata) gruppo.title = 'cambiata: ripristina per tornare al predefinito';
      }
      if (a.id !== 'esci') {
        gruppo.onclick = () => {
          this.catturando = this.catturando === a.id ? null : a.id;
          this.errore = null;
          this.disegnaScorciatoie();
        };
      } else {
        gruppo.title = 'esc chiude e annulla: non si cambia';
      }
      riga.append(gruppo);
      elenco.append(riga);
    }
  }

  // Il tasto premuto mentre scelgo una scorciatoia nuova.
  tasto(e) {
    if (!this.catturando) return;
    const a = AZIONI.find((x) => x.id === this.catturando);
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape') {
      this.catturando = null;
      return this.disegnaScorciatoie();
    }
    let combo = comboDa(e);
    if (!combo) return; // un modificatore da solo: aspetto il resto
    const rifiuta = (testo) => {
      this.errore = { id: a.id, testo };
      this.disegnaScorciatoie();
    };
    if (a.cifre) {
      if (!/Digit[1-9]$/.test(combo)) return rifiuta('premi un modificatore e una cifra da 1 a 9');
      if (combo.split('+').length < 2) return rifiuta('serve anche un modificatore (⌥, ⌃, ⇧ o ⌘)');
      combo = comboCifra(combo);
    }
    if (eRiservata(combo)) return rifiuta('è riservata a macOS o all\'editor');
    const mappa = effettive(this.dati.preferenze().scorciatoie);
    const altra = conflitto(mappa, a.id, combo);
    if (altra) return rifiuta(`già usata da "${AZIONI.find((x) => x.id === altra).nome}"`);
    const scorciatoie = { ...this.dati.preferenze().scorciatoie, [a.id]: combo };
    if (combo === a.predefinita) delete scorciatoie[a.id];
    this.catturando = null;
    this.errore = null;
    this.dati.salvaPreferenze({ scorciatoie });
  }
}
