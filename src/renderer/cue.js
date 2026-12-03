// Il CUE: dove preparo quello che va live, sentendolo in cuffia. Due modi, stessa sostanza:
// - libero: un editor solo; le righe // @sezione dividono il testo in sezioni;
// - brano: un file .cutx della libreria, con la mappa in alto e una card per sezione.
// Il codice che parte è sempre preambolo + sezione (o solo le righe selezionate).
import * as B from './brano.js';
import { conTipo, suggerisciTipo, tipiSuggeriti, tipoDi } from './categorie.js';
import { idClip, idScena } from './canali.js';
import it from './testi/it.json';
import { mostraApri } from './apri-clip.js';
import { creaEditor } from './editor.js';
import { chiediNome, conferma } from './dialogo.js';
import { analizza } from './analisi.js';
import { eNomeBeat } from './nomi.js';

const $ = (id) => document.getElementById(id);
const oggi = () => {
  const d = new Date();
  const due = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
};

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined) e.textContent = testo;
  return e;
}

// Il cursore del volume d'ingresso (lo stesso disegno delle card del LIVE): clic o trascina. `leggi()` dà il valore 0–1, `scrivi(v)` lo cambia.
function cursoreVolume(leggi, scrivi, aiuto) {
  const volume = el('div', 'volume');
  volume.dataset.aiuto = aiuto;
  const pieno = el('div');
  volume.append(pieno);
  const mostra = () => (pieno.style.width = `${Math.min(1, leggi() ?? 1) * 100}%`);
  const imposta = (e) => {
    const r = volume.getBoundingClientRect();
    scrivi(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100) / 100);
    mostra();
  };
  volume.onpointerdown = (e) => {
    volume.setPointerCapture(e.pointerId);
    imposta(e);
    volume.onpointermove = imposta;
  };
  volume.onpointerup = () => (volume.onpointermove = null);
  mostra();
  return { el: volume, mostra };
}

function tasto(etichetta, scorciatoia, titolo) {
  const b = el('button', 'key piccolo');
  b.textContent = etichetta;
  if (scorciatoia) b.append(el('i', '', scorciatoia));
  if (titolo) b.title = titolo;
  return b;
}

export class Cue {
  // azioni: { provaInCuffia, goLive, fermaTutto, suoniStash(), haStash(), bpm(), libreriaCambiata(), mostraLibreria() }
  constructor(codiceIniziale, azioni) {
    this.azioni = azioni;
    this.modo = 'libero';
    this.stati = { live: [], cuffia: null }; // cosa suona: [{ nome, provenienza }]
    this.fileLibero = null; // il brano in cui è stato salvato il testo libero
    this.cursoriCh = new Set(); // gli slider delle card che comandano un CH (cursoreCh)
    this.vistaCanali = null;
    this.volumeScratch = 1; // il volume d'ingresso dello scratch (non si salva: lo scratch è testo libero)
    const vs = cursoreVolume(() => this.volumeScratch, (v) => (this.volumeScratch = v), 'ingresso-volume');
    $('manda-cuffia').before(vs.el);
    this.slot = { attivo: null, prossimo: null }; // i due brani del CUE: { file, modello, sporco, scenaScelta }
    this.linguetta = 'prossimo'; // quale dei due si vede: «● attivo» (quello che suona) o «▸ prossimo»
    this.beatEspanso = false; // il codice della scena del beat: compatto o per intero
    this.versione = 0; // cresce a ogni modifica del brano: una voce di ⌘Z vale solo se il brano non è cambiato dopo di lei
    this.registra = null; // (voce) => {}: la cronologia di ⌘Z (app.js)
    this.carte = []; // { i, editor, el } (i = -1 per il preambolo)
    this.cartaAttiva = null;
    this.mostraLive = false; // le sezioni già live, aperte o richiuse in una riga

    this.libero = creaEditor({
      root: $('editor'),
      codice: codiceIniziale,
      suValuta: azioni.provaInCuffia,
      suFerma: azioni.fermaTutto,
      suCambio: () => azioni.bozza?.(),
      statoSezione: (nome, tipo, k) => (tipo === 'scena' ? this.statoScena('scratch', k) : this.statoSezione('scratch', nome)),
    });
    $('modo-libero').onclick = () => this.cambiaModo('libero');
    $('modo-brano').onclick = () => this.cambiaModo('brano');
    $('aggiungi-sezione').onclick = () => this.aggiungiSezione();
    $('ling-attivo').onclick = () => this.cambiaLinguetta('attivo');
    $('ling-prossimo').onclick = () => this.cambiaLinguetta('prossimo');
    $('cue-porta').onclick = () => this.portaA && this.azioni.portaIlSet(this.portaA);
    this.mostraModo();
  }

  // Il brano che si vede: quello della linguetta scelta (a lui parlano tutte le card).
  get brano() {
    return this.slot[this.linguetta];
  }

  set brano(v) {
    this.slot[this.linguetta] = v;
  }

  // Tab: da «● attivo» a «▸ prossimo» e ritorno (o una linguetta precisa). Ritorna quale si vede.
  cambiaLinguetta(quale = null) {
    const verso = quale ?? (this.linguetta === 'attivo' ? 'prossimo' : 'attivo');
    this.linguetta = verso;
    this.cartaAttiva = null;
    this.modo = 'brano';
    this.mostraBrano(true);
    this.mostraModo();
    return verso;
  }

  // Le due linguette col nome dei brani.
  mostraLinguette() {
    const firma = `${this.slot.attivo?.file}|${this.slot.prossimo?.file}`;
    if (firma !== this.firmaBrani) {
      this.firmaBrani = firma;
      this.azioni.suBrani?.(); // il set segna ● e ▸
    }
    for (const [quale, segno] of [['attivo', '●'], ['prossimo', '▸']]) {
      const b = $(`ling-${quale}`);
      const brano = this.slot[quale];
      const nome = brano ? B.testa(brano.modello).brano || brano.file?.replace(/\.cutx$/, '') || 'senza nome' : '–';
      // il segno è un pallino disegnato (CSS): verde pieno = suona nel live, cerchio vuoto = viene dopo. Il glifo resta nel testo ma non si vede.
      const pallino = document.createElement('span');
      pallino.className = `segno segno-${quale}`;
      pallino.textContent = segno;
      b.replaceChildren(pallino, document.createTextNode(` ${nome}${brano?.sporco ? ' •' : ''}`));
      b.classList.toggle('on', this.linguetta === quale);
      b.classList.toggle('vuota', !brano);
      b.title = quale === 'attivo' ? 'Il brano che suona (Tab alterna)' : 'Il brano che viene dopo (Tab alterna)';
    }
  }

  // Un go live riuscito dal «prossimo» quando non suona ancora nessun brano: quel brano è adesso l'attivo.
  dopoGoLive() {
    if (this.modo !== 'brano' || this.linguetta !== 'prossimo' || this.slot.attivo || !this.slot.prossimo) return;
    this.promuovi();
  }

  // Il prossimo diventa il brano attivo (quando il suo beat suona, o al primo go live), e il successivo del set diventa il prossimo.
  // Se guardavo il prossimo, adesso guardo lo stesso brano, che è l'attivo.
  promuovi() {
    if (!this.slot.prossimo) return false;
    this.slot.attivo = this.slot.prossimo;
    this.slot.prossimo = null;
    this.linguetta = 'attivo'; // guardavo il prossimo (o il vecchio attivo): adesso vedo l'attivo nuovo
    this.cartaAttiva = null;
    this.mostraBrano(true);
    this.mostraModo();
    this.azioni.suPromosso?.(this.slot.attivo.file); // il successivo del set diventa il prossimo
    return true;
  }

  // La riga sotto le linguette: cosa farà il tempo passando al prossimo brano (vuota se niente).
  mostraPassaggio(testo) {
    const e = $('passaggio');
    if (e.textContent !== testo) e.textContent = testo;
    e.hidden = !testo;
  }

  // Il nome del brano di una linguetta (o null).
  nomeDi(quale) {
    const b = this.slot[quale];
    return b ? B.testa(b.modello).brano || b.file?.replace(/\.cutx$/, '') || null : null;
  }

  // --- cosa suona, per i colori ---

  aggiornaStati(stati) {
    const prima = JSON.stringify(this.stati);
    this.stati = stati;
    if (JSON.stringify(stati) === prima) return;
    this.libero.ridisegnaSezioni();
    if (this.brano) this.mostraBrano(false);
    this.mostraModo();
  }

  // Il tempo del brano che ho davanti (aperto in modalità brano, o scritto a sezioni nell'editor libero), o null.
  tempoBrano() {
    if (this.modo === 'brano') return this.brano ? B.bpmDelBrano(this.brano.modello) : null;
    const b = B.leggi(this.libero.codice);
    return b.sezioni.length ? B.bpmDelBrano(b) : null;
  }

  // Il brano è a un altro tempo e il live sta suonando: il set non cambia da solo. In cima al CUE, accanto al nome del brano,
  // "brano a X · set a Y" e il pulsante per portare il set a X; sulle sezioni audio, che non seguono il tempo, un avviso.
  aggiornaTempo({ set, occupato }) {
    const brano = this.tempoBrano();
    const diverso = brano !== null && set !== null && occupato && Math.abs(brano - set) > 0.05;
    const zona = $('cue-tempo');
    zona.hidden = !diverso;
    if (diverso) {
      const n = (x) => String(Math.round(x * 10) / 10);
      $('cue-tempo-testo').textContent = `brano a ${n(brano)} · set a ${n(set)}`;
      $('cue-porta').textContent = `porta il set a ${n(brano)}`;
      this.portaA = brano;
    }
    for (const c of this.carte) {
      if (!c.avvisoTempo) continue;
      const audio = diverso && c.i >= 0 && B.eSezioneAudio(c.editor.codice);
      c.avvisoTempo.hidden = !audio;
      if (audio) c.avvisoTempo.textContent = `audio: suona al suo tempo originale (${Math.round(brano * 10) / 10} bpm), il set è a ${Math.round(set * 10) / 10}`;
    }
  }

  // Lo stato di una scena del beat: live (il beat suona proprio quella scena), in arrivo (è il prossimo, a fine frase) o in cuffia.
  // Il livello del beat si chiama «beat» e la sua provenienza è «brano ◆n» (n = il numero della scena).
  statoScena(base, k) {
    const sp = this.beat;
    if (sp && sp.base === base) {
      if (sp.pendente === k) return 'in-arrivo'; // prima del live: nell'elenco dei livelli il cambio in attesa risulta già live
      if (sp.indice === k) return 'live';
    }
    const prov = `${base} ◆${k + 1}`;
    return this.stati.cuffia?.nome === 'beat' && this.stati.cuffia.provenienza === prov ? 'cuffia' : '';
  }

  // L'app dice com'è il beat live: { base: nome del brano, indice: la scena che suona, pendente: la scena armato (o null) }.
  aggiornaBeat(beat) {
    const prima = JSON.stringify(this.beat ?? null);
    this.beat = beat;
    if (JSON.stringify(beat ?? null) === prima) return;
    this.libero.ridisegnaSezioni();
    if (this.brano) this.mostraBrano(false);
  }

  statoSezione(provenienza, nome) {
    const di = (x) => x && x.nome === nome && (x.provenienza === provenienza || x.provenienza.startsWith(`${provenienza} §`));
    if (this.stati.live.some(di)) return 'live';
    if (di(this.stati.cuffia)) return 'cuffia';
    return '';
  }

  get nomeBrano() {
    return this.brano ? B.testa(this.brano.modello).brano || this.brano.file.replace(/\.cutx$/, '') : null;
  }

  // --- il pezzo da mandare in cuffia o live ---

  // { nome, provenienza, codice, inizio } oppure { errore }
  pezzo() {
    if (this.modo !== 'libero') return this.pezzoBrano();
    const p = this.pezzoLibero();
    // il cursore della card scratch: vale se il pezzo non ha già il suo volume scritto nell'intestazione
    if (!p.errore && p.volume === undefined && this.volumeScratch < 1) p.volume = this.volumeScratch;
    return p;
  }

  pezzoLibero() {
    const testo = this.libero.codice;
    const { da, a, vuota } = this.libero.righeScelte();
    const b = B.leggi(testo);
    if (!b.sezioni.length && !B.haBeat(b)) {
      const righe = testo.split('\n');
      const codice = vuota ? testo : righe.slice(da, a + 1).join('\n');
      const base = vuota ? 0 : this.libero.vista.state.doc.line(da + 1).from;
      return { nome: 'scratch', provenienza: 'scratch', codice, inizio: 0, bpmBrano: null, dove: { editor: this.libero, base } };
    }
    const blocco = B.bloccoDellaRiga(testo, da);
    if (blocco.sezione === -2) {
      // una scena del beat: va live come «beat», al momento giusto
      const prima = vuota ? blocco.da : Math.max(da, blocco.da);
      const righe = vuota ? null : testo.split('\n').slice(prima, Math.min(a + 1, blocco.a));
      const base = prima < this.libero.vista.state.doc.lines ? this.libero.vista.state.doc.line(prima + 1).from : 0;
      return { ...this.pezzoScena(b, blocco.scena, 'scratch', righe), bpmBrano: B.bpmDelBrano(b), dove: { editor: this.libero, base } };
    }
    if (blocco.sezione === -4) return { errore: 'l\'apertura si scrive nella sua card, aprendo il brano (non nello scratch)' };
    if (blocco.sezione === -3) return { errore: 'il cursore è sull\'intestazione del beat: mettilo in una scena' };
    if (blocco.sezione < 0) return { errore: 'il cursore è nel preambolo: mettilo in una clip' };
    const prima = vuota ? blocco.da : Math.max(da, blocco.da);
    const righe = vuota ? null : testo.split('\n').slice(prima, Math.min(a + 1, blocco.a));
    const base = prima < this.libero.vista.state.doc.lines ? this.libero.vista.state.doc.line(prima + 1).from : 0;
    return { nome: blocco.nome, provenienza: 'scratch', volume: blocco.info?.volume, drum: !!blocco.info?.drum, ...B.codice(b, blocco.sezione, righe), bpmBrano: B.bpmDelBrano(b), dove: { editor: this.libero, base } };
  }

  // Una scena del beat come clip da mandare: si chiama «beat», porta con sé tutte le scene (per ◀ ▶) e quello da cui parte.
  pezzoScena(modello, k, base, righe = null, nomeBrano = this.nomeBrano) {
    const scene = modello.beat.scene;
    return {
      nome: 'beat',
      provenienza: `${base === 'scratch' ? 'scratch' : nomeBrano} ◆${k + 1}`,
      beat: {
        base: base === 'scratch' ? 'scratch' : nomeBrano,
        indice: k,
        scene: scene.map((m, j) => ({ nome: m.nome, codice: B.codiceScena(modello, j).codice, inizio: B.codiceScena(modello, j).inizio, poi: m.info?.poi, volume: m.info?.volume })),
      },
      scena: { nome: scene[k].nome, i: k, n: scene.length },
      volume: scene[k].info?.volume,
      ...B.codiceScena(modello, k, righe),
    };
  }

  // Il pezzo di un'alternativa dei CANALI (scena del beat o clip del brano nel CUE), intero, senza passare dalla card scelta.
  pezzoAlt(alt) {
    const m = this.brano?.modello;
    if (!m || !alt) return { errore: 'nessun brano nel CUE' };
    if (alt.tipo === 'scena') return m.beat?.scene[alt.indice] ? { ...this.pezzoScena(m, alt.indice, 'brano'), bpmBrano: B.bpmDelBrano(m) } : { errore: `la scena «${alt.nome}» non c'è più` };
    const sez = m.sezioni[alt.indice];
    if (!sez) return { errore: `la clip «${alt.nome}» non c'è più` };
    return { nome: sez.nome, provenienza: `${this.nomeBrano} §${alt.indice + 1}`, tipo: tipoDi(sez.info), volume: sez.info?.volume, drum: !!sez.info?.drum, ...B.codice(m, alt.indice, null), bpmBrano: B.bpmDelBrano(m) };
  }

  // L'apertura: SOLO quello che ho scritto io (mai il fantasma), tutto o le righe scelte, come livello «apertura».
  pezzoApertura(carta) {
    const m = this.brano.modello;
    const testo = carta.editor.codice;
    if (!testo.trim()) return { errore: 'l\'apertura è vuota: scrivi (Tab completa dal fantasma) e poi go live' };
    const { da, a, vuota } = carta.editor.righeScelte();
    const righe = vuota ? testo.split('\n') : testo.split('\n').slice(da, a + 1);
    return {
      nome: 'apertura',
      provenienza: `${this.nomeBrano} ◇`,
      scritto: true, // è già scrittura vera: il proiettore non la rifà a macchina
      volume: this.brano.volumeApertura < 1 ? this.brano.volumeApertura : undefined, // il cursore della card (non si salva nel brano)
      ...B.codiceApertura(m, righe),
      bpmBrano: B.bpmDelBrano(m),
      dove: { editor: carta.editor, base: vuota ? 0 : carta.editor.vista.state.doc.line(da + 1).from },
    };
  }

  pezzoBrano() {
    const carta = this.cartaAttiva;
    if (!this.brano || !carta) return { errore: 'scegli una clip: clic nella sua card' };
    if (carta.apertura) return this.pezzoApertura(carta);
    if (carta.scena !== undefined) {
      const { da, a, vuota } = carta.editor.righeScelte();
      const righe = vuota ? null : this.brano.modello.beat.scene[carta.scena].corpo.slice(da, a + 1);
      return { ...this.pezzoScena(this.brano.modello, carta.scena, 'brano', righe), bpmBrano: B.bpmDelBrano(this.brano.modello), dove: { editor: carta.editor, base: vuota ? 0 : carta.editor.vista.state.doc.line(da + 1).from } };
    }
    if (carta.i < 0) return { errore: 'il preambolo suona con ogni clip: scegline una' };
    const m = this.brano.modello;
    const { da, a, vuota } = carta.editor.righeScelte();
    const righe = vuota ? null : m.sezioni[carta.i].corpo.slice(da, a + 1);
    return {
      nome: m.sezioni[carta.i].nome,
      provenienza: `${this.nomeBrano} §${carta.i + 1}`,
      clipDelBrano: carta.i, // chi lancia (preparaLive) sa che è una clip del brano: senza tipo non entra live
      tipo: tipoDi(m.sezioni[carta.i].info), // il tipo decide in che CH del LIVE entra
      volume: m.sezioni[carta.i].info?.volume,
      drum: !!m.sezioni[carta.i].info?.drum, // · drum nella riga della clip: sotto la sua card c'è l'onda
      ...B.codice(m, carta.i, righe),
      bpmBrano: B.bpmDelBrano(m),
      dove: { editor: carta.editor, base: vuota ? 0 : carta.editor.vista.state.doc.line(da + 1).from },
    };
  }

  focus() {
    if (this.modo === 'libero') return this.libero.focus();
    (this.cartaAttiva ?? this.carte.find((c) => c.i >= 0))?.editor.focus();
  }

  // Il testo nel punto dove sta il cursore (o al posto della selezione), nell'editor in uso.
  inserisci(testo) {
    const editor = this.modo === 'libero' ? this.libero : this.cartaAttiva?.editor;
    if (!editor) return this.avviso('scegli una clip: clic nella sua card');
    const v = editor.vista;
    v.dispatch(v.state.replaceSelection(testo), { scrollIntoView: true });
    v.focus();
  }

  // --- modi ---

  cambiaModo(modo) {
    if (modo === 'brano' && !this.brano) {
      this.avviso('apri un brano dalla libreria');
      this.azioni.mostraLibreria();
      return;
    }
    this.modo = modo;
    this.mostraModo();
    if (modo === 'libero') this.libero.focus();
    else (this.cartaAttiva ?? this.carte.find((c) => c.i >= 0))?.editor.focus();
  }

  mostraModo() {
    this.mostraLinguette();
    const libero = this.modo === 'libero';
    $('vista-libero').hidden = !libero;
    $('vista-brano').hidden = libero;
    $('modo-libero').classList.toggle('on', libero);
    $('modo-brano').classList.toggle('on', !libero);
    const nome = this.nomeBrano;
    $('modo-brano').querySelector('i').textContent = nome ? `${nome}${this.brano.sporco ? ' •' : ''}` : '–';
    if (libero) {
      const p = this.pezzoLibero();
      const stato = p.errore ? '' : this.statoSezione('scratch', p.nome);
      $('card-libero').classList.toggle('in-cuffia', stato === 'cuffia');
      $('libero-stato').textContent = stato === 'cuffia' ? '◖◗ lo stai sentendo' : stato === 'live' ? '● è live' : '';
      $('libero-nome').textContent = this.fileLibero ? `scratch · ${this.fileLibero}` : 'scratch';
    }
  }

  // Un messaggio sotto la testa del CUE. persistente = resta finché non se ne mette un altro.
  avviso(testo, { persistente = false } = {}) {
    const a = $('cue-avviso');
    a.textContent = testo ?? '';
    clearTimeout(this.timerAvviso);
    if (testo && !persistente) this.timerAvviso = setTimeout(() => (a.textContent = ''), 4000);
  }

  // Ho mandato live una clip e il BEAT non suona: la sua card lampeggia in ambra per qualche secondo.
  segnalaBeat() {
    this.beatFino = Date.now() + 5000; // la card viene ridisegnata quando la clip entra: il segno si rimette (vedi dove nasce la card)
    const carta = document.querySelector('.beat-card');
    if (carta) {
      carta.classList.remove('manca-beat');
      void carta.offsetWidth; // l'animazione riparte
      carta.classList.add('manca-beat');
    }
    clearTimeout(this.timerBeat);
    this.timerBeat = setTimeout(() => document.querySelector('.beat-card')?.classList.remove('manca-beat'), 5000);
  }

  // --- brano: mappa e card ---

  // Un brano della libreria si apre nella linguetta «▸ prossimo» (se non dico altro); quello che c'era si chiude con ⌘Z per riaverlo.
  apriModello(file, testo, dove = 'prossimo', { fuoco = true, mostra = true } = {}) {
    const prima = this.slot[dove];
    const modoPrima = this.modo;
    const linguettaPrima = this.linguetta;
    const nuovo = { file, modello: B.leggi(testo), sporco: false };
    this.slot[dove] = nuovo;
    if (mostra) this.linguetta = dove;
    this.versione++;
    // aprire un altro brano chiude quello di prima, con le sue modifiche: ⌘Z lo riporta com'era
    if (prima) {
      this.registra?.({
        etichetta: `brano «${prima.file ?? 'senza nome'}» chiuso`,
        annulla: () => {
          if (this.slot[dove] !== nuovo) return false;
          this.slot[dove] = prima;
          this.linguetta = dove === linguettaPrima ? dove : linguettaPrima;
          this.versione++;
          this.cartaAttiva = null;
          this.modo = modoPrima;
          this.mostraBrano(true);
          this.mostraModo();
          return `riapro ${prima.file ?? 'il brano'}`;
        },
        rifai: () => false,
      });
    }
    if (mostra) {
      this.cartaAttiva = null;
      this.modo = 'brano';
    }
    this.mostraBrano(true);
    this.mostraModo();
    if (this.linguetta === dove) this.controllaSuoni();
    if (fuoco && mostra) this.carte.find((c) => c.i >= 0)?.editor.focus();
  }

  controllaSuoni() {
    const t = B.testa(this.brano.modello);
    const stash = this.azioni.suoniStash();
    const mancano = (t.suoni ?? []).filter((n) => !(n in stash));
    const testo = mancano.length ? `attenzione: nello stash mancano ${mancano.join(', ')} · le clip che li usano non suoneranno` : '';
    if (testo) this.avviso(testo, { persistente: true });
    else if (this.avvisoSuoni && $('cue-avviso').textContent === this.avvisoSuoni) this.avviso(''); // tolgo solo il mio avviso, non quelli degli altri
    this.avvisoSuoni = testo;
  }

  // etichetta: se c'è, l'azione si può annullare con ⌘Z (unisci, dividi, rinomina, sezione nuova…); le modifiche al testo no: sono dell'editor.
  modifica(modello, ridisegna = true, etichetta = null) {
    const slot = this.linguetta;
    const brano = this.brano;
    const prima = brano.modello;
    const sporcoPrima = brano.sporco;
    brano.modello = modello;
    brano.sporco = true;
    this.versione++;
    const versione = this.versione;
    if (etichetta) {
      const torna = (m, sporco, v) => () => {
        if (this.versione !== v || this.slot[slot] !== brano) return false; // dopo è stato scritto altro (o il brano non c'è più): tornare indietro lo perderebbe
        brano.modello = m;
        brano.sporco = sporco;
        this.versione++;
        this.linguetta = slot;
        this.mostraBrano(true);
        this.mostraModo();
        return `${etichetta}: annullato`;
      };
      const vDopo = versione;
      this.registra?.({
        etichetta,
        annulla: torna(prima, sporcoPrima, vDopo),
        rifai: () => {
          if (brano.modello !== prima || this.slot[slot] !== brano) return false;
          brano.modello = modello;
          brano.sporco = true;
          this.versione++;
          this.linguetta = slot;
          this.mostraBrano(true);
          this.mostraModo();
        },
      });
    }
    if (ridisegna) this.mostraBrano(true);
    this.mostraModo();
  }

  // Una clip nuova in fondo al brano attivo o al prossimo (dal synth, o copiata da un altro PROJ). Ritorna l'errore, o null. Il brano resta da salvare.
  // categoria: il tipo del synth ('bass'…), oppure tutte le info della riga della clip (copia da un altro PROJ).
  aggiungiClip(dove, nome, codice, categoria = '') {
    const slot = this.slot[dove];
    if (!slot) return it.synth.msg.nessunBranoApertoSlot.replace('{dove}', it.synth.destinazioni[dove]);
    const nomi = new Set(slot.modello.sezioni.map((x) => x.nome));
    let unico = nome;
    for (let n = 2; nomi.has(unico); n++) unico = `${nome} ${n}`;
    const prima = this.linguetta;
    this.linguetta = dove; // modifica() lavora sul brano della linguetta in vista: ci si sposta il tempo di scrivere
    this.modifica(B.conSezioneInFondo(slot.modello, unico, typeof categoria === 'object' ? categoria : categoria ? { [categoria]: true } : {}, codice), prima === dove, it.synth.msg.dalSynth.replace('{nome}', unico));
    this.linguetta = prima;
    this.mostraModo();
    return null;
  }

  // Una scena nuova in fondo al beat del brano attivo o del prossimo (dal DRUM). Il beat nasce se non c'era. Ritorna l'errore, o null.
  aggiungiScena(dove, nome, codice) {
    const slot = this.slot[dove];
    if (!slot) return it.synth.msg.nessunBranoApertoSlot.replace('{dove}', it.synth.destinazioni[dove]);
    const nomi = new Set((slot.modello.beat?.scene ?? []).map((x) => x.nome));
    let unico = nome;
    for (let n = 2; nomi.has(unico); n++) unico = `${nome} ${n}`;
    const prima = this.linguetta;
    this.linguetta = dove; // modifica() lavora sul brano della linguetta in vista: ci si sposta il tempo di scrivere
    this.modifica(B.aggiungiScena(slot.modello, unico, codice.replace(/\s+$/, '').split('\n')), prima === dove, it.drum.msg.scenaDalDrum.replace('{nome}', unico));
    this.linguetta = prima;
    this.mostraModo();
    return null;
  }

  // Da dove viene la clip di un livello live (provenienza «brano §N»): il brano e la clip nel CUE, se ci sono ancora e il nome torna. Altrimenti null.
  origineDi(provenienza, nome) {
    const m = /^(.*) §(\d+)$/.exec(provenienza ?? '');
    if (!m) return null;
    for (const dove of ['attivo', 'prossimo']) {
      const brano = this.slot[dove];
      if (!brano) continue;
      const nomeBrano = B.testa(brano.modello).brano || brano.file.replace(/\.cutx$/, '');
      if (nomeBrano === m[1] && brano.modello.sezioni[Number(m[2]) - 1]?.nome === nome) return { brano, nome };
    }
    return null;
  }

  // «aggiorna» dal synth: la clip si riscrive dov'è (⌘Z la rifà com'era). Si cerca per nome, perché dopo unisci/dividi/togli i numeri cambiano.
  // Non tocca il live. Ritorna l'errore, o null.
  aggiornaClip(origine, codice) {
    const dove = ['attivo', 'prossimo'].find((d) => this.slot[d] === origine.brano);
    const i = dove ? origine.brano.modello.sezioni.findIndex((x) => x.nome === origine.nome) : -1;
    if (i < 0) return it.synth.msg.clipSparita.replace('{nome}', origine.nome);
    const prima = this.linguetta;
    this.linguetta = dove; // modifica() lavora sul brano della linguetta in vista: ci si sposta il tempo di scrivere
    this.modifica(B.conCorpo(origine.brano.modello, i, codice.replace(/\s+$/, '').split('\n')), prima === dove, it.synth.msg.dalSynth.replace('{nome}', origine.nome));
    this.linguetta = prima;
    this.mostraModo();
    return null;
  }

  // Un livello tolto dal live torna nel CUE, pronto: in fondo al testo libero o al brano aperto. Non tocca il live.
  reinserisci({ nome, codice, volume, muto }) {
    const info = {};
    if (volume !== undefined && volume !== 1) info.volume = volume;
    if (muto) info.muto = true;
    if (this.modo === 'brano' && this.brano) {
      const m = this.brano.modello;
      const preambolo = m.preambolo.join('\n');
      const pulito = preambolo.trim() && codice.startsWith(preambolo) ? codice.slice(preambolo.length) : codice;
      this.brano.modello = B.conSezioneInFondo(m, nome, info, pulito.replace(/^\n+/, ''));
      this.brano.sporco = true;
      this.versione++;
      this.mostraBrano(true);
      this.mostraModo();
    } else {
      const testo = this.libero.codice.replace(/\s+$/, '');
      this.libero.codice = `${testo}${testo ? '\n\n' : ''}${B.rigaSezione(nome, info)}\n${codice.replace(/\s+$/, '')}\n`;
    }
    return `«${nome}» è tornato nel CUE: lo rimandi tu col go live`;
  }

  // ricrea = rifà anche le card (cambiata la struttura); altrimenti solo mappa e stati.
  mostraBrano(ricrea) {
    this.mostraLinguette();
    if (!this.brano) return this.mostraVuoto();
    $('brano-vuoto').hidden = true;
    const m = this.brano.modello;
    const stati = m.sezioni.map((s) => this.statoSezione(this.nomeBrano, s.nome));
    this.mostraMappa(stati);
    if (ricrea) this.creaCarte();
    // tutte le clip del brano restano SEMPRE visibili nel CUE: quelle che suonano sono solo segnate come live
    $('riga-live').hidden = true;
    const apertura = this.carte.find((c) => c.apertura);
    if (apertura) {
      const prov = `${this.nomeBrano} ◇`;
      const live = this.stati.live.some((x) => x.nome === 'apertura' && x.provenienza === prov);
      const cuffia = this.stati.cuffia?.nome === 'apertura' && this.stati.cuffia.provenienza === prov;
      apertura.el.classList.toggle('e-live', live);
      apertura.el.classList.toggle('in-cuffia', cuffia);
      apertura.cuffia?.classList.toggle('on', cuffia);
      apertura.stato.textContent = cuffia ? '◖◗ in cuffia' : live ? '● l\'apertura suona' : '';
    }
    // le scene del beat: mai richiuse, il live si vede dalla pillola e dalla card
    const scelta = this.scenaScelta();
    const inLive = this.stati.live;
    for (const c of this.carte) {
      if (c.scena === undefined) continue;
      const stato = this.statoScena(this.nomeBrano, c.scena);
      const scelte = c.scena === scelta;
      c.pillola.className = `pillola${scelte ? ' scelta' : ''}${stato ? ` ${stato}` : ''}`;
      c.pillola.textContent = `${stato === 'live' ? '● ' : stato === 'in-arrivo' ? '→ ' : stato === 'cuffia' ? '◖◗ ' : ''}${m.beat.scene[c.scena].nome}`;
      c.el.hidden = !scelte;
      c.el.classList.toggle('in-cuffia', stato === 'cuffia');
      c.el.classList.toggle('e-live', stato === 'live');
      c.el.classList.toggle('in-arrivo', stato === 'in-arrivo');
      if (scelte && this.beatInfo) {
        this.beatInfo.cuffia.classList.toggle('on', stato === 'cuffia');
        this.beatInfo.volume?.mostra(); // il cursore segue la scena scelta
        const altro = stato !== 'live' && inLive.find((x) => eNomeBeat(x.nome) && !x.provenienza.startsWith(`${this.nomeBrano} ◆`));
        const inArrivo = m.beat.scene.findIndex((_, j) => this.statoScena(this.nomeBrano, j) === 'in-arrivo');
        const dove = this.beat?.dove ?? '';
        this.beatInfo.stato.textContent =
          inArrivo >= 0 ? it.cue.scenaInArrivo.replace('{nome}', m.beat.scene[inArrivo].nome).replace('{n}', dove) : stato === 'cuffia' ? '◖◗ in cuffia' : stato === 'live' ? '● il beat suona qui' : stato === 'in-arrivo' ? it.cue.inArrivo.replace('{n}', dove) : altro ? `sostituisce il beat (${altro.provenienza.replace(/ ◆\d+$/, '')})` : 'pronta';
      }
    }
    for (const c of this.carte) {
      if (c.i < 0) continue;
      const stato = stati[c.i];
      c.el.hidden = false;
      c.el.classList.toggle('in-cuffia', stato === 'cuffia');
      c.cuffia?.classList.toggle('on', stato === 'cuffia');
      c.el.classList.toggle('e-live', stato === 'live');
      // una clip con lo stesso nome già live, di un altro brano: va a sostituirla (con la dissolvenza)
      const altra = stato !== 'live' && this.stati.live.find((x) => !eNomeBeat(x.nome) && x.nome === m.sezioni[c.i].nome && !x.provenienza.startsWith(`${this.nomeBrano} §`));
      c.stato.textContent = stato === 'cuffia' ? '◖◗ in cuffia' : stato === 'live' ? '● live' : altra ? `sostituisce ${altra.nome} (${altra.provenienza.replace(/ §\d+$/, '')})` : 'pronta';
      c.stato.classList.toggle('sostituisce', !!altra && stato !== 'live' && stato !== 'cuffia');
    }
  }

  // Linguetta senza brano: un invito, niente card.
  mostraVuoto() {
    for (const c of this.carte) c.editor.distruggi();
    this.carte = [];
    $('carte').replaceChildren();
    $('mappa').replaceChildren();
    $('riga-live').hidden = true;
    const v = $('brano-vuoto');
    v.hidden = false;
    v.textContent = this.linguetta === 'attivo' ? 'nessun brano attivo: il primo che mandi live diventa il brano attivo' : 'nessun brano qui: aprine uno dalla libreria';
  }

  // La scena del beat che si vede (e che parte con cuffia e go live): quella scelta, altrimenti quella che suona, altrimenti la prima.
  scenaScelta() {
    const m = this.brano?.modello;
    const n = m?.beat?.scene.length ?? 0;
    if (!n) return -1;
    const k = this.brano.scenaScelta;
    if (Number.isInteger(k) && k >= 0 && k < n) return k;
    for (let i = 0; i < n; i++) if (this.statoScena(this.nomeBrano, i) === 'live') return i;
    return 0;
  }

  scegliScena(k) {
    const carta = this.carte.find((c) => c.scena === k);
    if (!carta) return null;
    this.brano.scenaScelta = k;
    this.attiva(carta);
    this.mostraBrano(false);
    return this.brano.modello.beat.scene[k].nome;
  }

  mostraMappa(stati) {
    const m = this.brano.modello;
    const mappa = $('mappa');
    mappa.replaceChildren(
      ...m.sezioni.map((s, i) => {
        const b = el('button', `blocco-mappa ${stati[i] ?? ''}`);
        b.style.flex = String(Math.min(Math.max(s.corpo.filter((r) => r.trim()).length, 1), 8));
        b.textContent = `${s.nome}${stati[i] === 'cuffia' ? ' ◖◗' : ''}`;
        b.dataset.aiuto = 'mappa-sezione';
        b.draggable = true;
        b.ondragstart = (e) => e.dataTransfer.setData('text/x-sezione', String(i));
        b.ondragover = (e) => {
          e.preventDefault();
          b.classList.add('sopra');
        };
        b.ondragleave = () => b.classList.remove('sopra');
        b.ondrop = (e) => {
          e.preventDefault();
          const da = Number(e.dataTransfer.getData('text/x-sezione'));
          if (Number.isInteger(da)) this.modifica(B.sposta(m, da, i));
        };
        b.onclick = () => {
          const c = this.carte.find((x) => x.i === i);
          if (c?.el.hidden) {
            this.mostraLive = true;
            this.mostraBrano(false);
          }
          if (c) this.mostraInVista(c.el);
          c?.editor.focus();
        };
        b.ondblclick = () => this.rinomina(i);
        return b;
      }),
    );
    if (!m.sezioni.length) mappa.append(el('span', 'lbl', 'nessuna clip: seleziona delle righe e premi + clip ⌘E'));
  }

  creaCarte() {
    for (const c of this.carte) c.editor.distruggi();
    this.carte = [];
    const contenitore = $('carte');
    contenitore.replaceChildren();
    const m = this.brano.modello;
    const indiceAttivo = this.cartaAttiva?.i;
    const scenaAttivo = this.cartaAttiva?.scena;
    const aperturaAttiva = !!this.cartaAttiva?.apertura;
    contenitore.append(this.cartaApertura());
    contenitore.append(this.cartaBeat());
    // il preambolo che ha solo il tempo (setcpm) non si mostra: il BPM della canzone sta già nella testata e nel numero in alto
    if (m.preambolo.some((r) => r.trim() && !/^\s*(setcpm|setcps)\s*\(/.test(r))) contenitore.append(this.carta(-1));
    // le clip sono raggruppate per tipo (bass, lead, arp…) con un piccolo titolo; quelle senza tipo in fondo. Se nessuna ha un tipo, niente titoli.
    for (const g of B.gruppiClip(m.sezioni, this.ordineCh)) {
      if (g.daAssegnare) {
        const testa = el('div', 'lbl gruppo-clip gruppo-da-assegnare', it.canali.daAssegnare);
        if (tipiSuggeriti(m.sezioni).length) {
          const usa = tasto(it.canali.usaSuggeriti, '', it.canali.usaSuggeritiTitolo);
          usa.classList.add('piccolo');
          usa.onclick = () => this.usaSuggeriti();
          testa.append(usa);
        }
        contenitore.append(testa);
      }
      else if (g.categoria !== null) contenitore.append(el('div', 'lbl gruppo-clip', g.ch !== undefined ? `CH${g.ch + 1} ${g.categoria}` : g.categoria ? it.synth.categorie[g.categoria] ?? g.categoria : it.synth.msg.altre));
      for (const i of g.indici) contenitore.append(this.carta(i));
    }
    this.segnaNext(this.nextIds, this.liveIds); // le carte sono nuove: rimetto LIVE e NEXT
    this.cartaAttiva = aperturaAttiva ? this.carte.find((c) => c.apertura) ?? null : scenaAttivo !== undefined ? this.carte.find((c) => c.scena === scenaAttivo) ?? null : this.carte.find((c) => c.i === indiceAttivo && c.scena === undefined) ?? null;
    $('riga-live').onclick = () => {
      this.mostraLive = !this.mostraLive;
      this.mostraBrano(false);
    };
  }

  carta(i) {
    const m = this.brano.modello;
    const preambolo = i < 0;
    const art = el('article', `card sezione${preambolo ? ' preambolo' : ''}`);
    const testa = el('div', 'card-testa');
    const nome = el('button', 'nome nome-sezione', preambolo ? 'preambolo' : m.sezioni[i].nome);
    const stato = el('span', 'lbl', preambolo ? 'suona con ogni clip' : 'pronta');
    testa.append(nome, stato, el('div', 'spazio'));
    const corpo = el('div', 'editor editor-carta');
    const piede = el('div', 'lbl piede-carta');
    const avvisoTempo = el('p', 'avviso-audio');
    avvisoTempo.hidden = true;
    art.append(testa, avvisoTempo, corpo, piede);

    const carta = { i, el: art, stato, avvisoTempo };
    const righe = preambolo ? m.preambolo : m.sezioni[i].corpo;
    carta.editor = creaEditor({
      root: corpo,
      codice: righe.join('\n'),
      suValuta: this.azioni.provaInCuffia,
      suFerma: this.azioni.fermaTutto,
      suFuoco: () => this.attiva(carta),
      suCambio: () => {
        const nuove = carta.editor.codice.split('\n');
        if (carta.apriSynth) mostraApri(carta.apriSynth, nuove.join('\n'));
        const mm = this.brano.modello;
        this.modifica(preambolo ? { ...mm, preambolo: nuove } : B.conCorpo(mm, i, nuove), false);
        this.mostraMappa(mm.sezioni.map((s) => this.statoSezione(this.nomeBrano, s.nome)));
      },
    });
    // Quante righe sono selezionate: go live manda solo quelle.
    const selezione = () => {
      const { da, a, vuota } = carta.editor.righeScelte();
      piede.textContent = vuota ? '' : `${a - da + 1} ${a > da ? 'righe selezionate' : 'riga selezionata'} · cuffia e go live mandano solo quelle`;
    };
    corpo.addEventListener('keyup', selezione);
    corpo.addEventListener('mouseup', selezione);

    if (!preambolo) {
      nome.dataset.aiuto = 'rinomina';
      nome.onclick = () => this.rinomina(i);
      const unisci = tasto('unisci', '', 'Unisci con la clip successiva');
      unisci.disabled = i >= m.sezioni.length - 1;
      unisci.onclick = () => this.modifica(B.unisci(this.brano.modello, i), true, `clip «${m.sezioni[i].nome}» e «${m.sezioni[i + 1]?.nome}» unite`);
      const dividi = tasto('dividi', '', 'Dividi dalla riga del cursore in giù');
      dividi.onclick = () => this.dividi(carta);
      const cuffia = tasto('cuffia', '⌘↵');
      carta.cuffia = cuffia;
      cuffia.onclick = () => {
        // già in cuffia: il tasto è acceso e lo spegne
        if (carta.el.classList.contains('in-cuffia')) return this.azioni.fermaCuffia();
        this.attiva(carta);
        this.azioni.provaInCuffia();
      };
      const live = tasto('go live', '⇧⌘↵');
      live.onclick = () => {
        this.attiva(carta);
        this.azioni.goLive();
      };
      // il volume della card È il volume del CH (fader del nano, slider della griglia e questo: la stessa cosa) e non scrive niente nel file.
      // Il volume proprio della clip resta nella sua riga (`· volume 0.8`), scritto a mano. Senza tipo (DA ASSEGNARE) non c'è: non è di nessun CH.
      const volume = tipoDi(m.sezioni[i].info) ? this.cursoreCh(this.chDiTipo(tipoDi(m.sezioni[i].info)), 'sezione-volume') : null;
      // solo le clip fatte dal synth (// @synth) o dalla scheda DRUM (// @drum) si riaprono lì
      const apriSynth = tasto(it.synth.msg.apri, '', it.synth.msg.apriTitolo);
      mostraApri(apriSynth, righe.join('\n'));
      apriSynth.onclick = () => this.azioni.apriNelSynth?.(carta.editor.codice, m.sezioni[i].nome, { brano: this.brano, nome: m.sezioni[i].nome });
      carta.apriSynth = apriSynth;
      const togliClip = tasto('×', '', 'Togli la clip dal brano');
      togliClip.dataset.aiuto = 'clip-togli';
      togliClip.onclick = () => this.togliClip(i);
      const chBtn = this.tastoCh(i);
      carta.tastoCh = chBtn;
      carta.tastoNext = this.tastoNext(carta);
      testa.append(chBtn, carta.tastoNext, unisci, dividi, apriSynth, ...(volume ? [volume.el] : []), cuffia, live, togliClip);
    }
    this.carte.push(carta);
    return art;
  }

  // NEXT: l'unico gesto che porta una card (o la scena scelta del beat) in NEXT del suo canale; acceso se lo è già, ricliccato toglie la scelta.
  // Guardare, scrivere o navigare nel CUE non arma niente.
  tastoNext(carta) {
    const b = tasto(it.cue.next, '', it.cue.nextTitolo);
    b.classList.add('tasto-next');
    b.onclick = (e) => {
      e.stopPropagation();
      this.suNext?.(carta);
    };
    return b;
  }

  // «CH3 BASS ▾»: a quale canale del LIVE appartiene la clip; il clic apre l'elenco dei canali e scrive il tipo nella riga `// @clip`.
  tastoCh(i) {
    const ordine = this.ordineCh;
    const sez = this.brano.modello.sezioni[i];
    const tipo = tipoDi(sez.info);
    const di = ordine && tipo ? ordine.findIndex((g) => g.tipi.includes(tipo)) : -1;
    const k = ordine ? (di >= 0 ? di : ordine.findIndex((g) => g.free)) : -1;
    const b = tasto(ordine ? (tipo ? `CH${k + 1} ${ordine[k].nome}` : it.canali.daAssegnareBreve) : 'tipo', '▾', 'In quale canale del LIVE entra questa clip');
    b.classList.add('tasto-ch');
    b.onclick = (e) => {
      e.stopPropagation();
      this.menuCh(b, i);
    };
    return b;
  }

  // dopo = chi lo apre da un gesto di lancio (go live): scelto il canale, scrive il tipo e poi fa partire la clip. Senza dopo (il tasto «CHn ▾»): scrive il tipo e basta.
  menuCh(ancora, i, dopo = null) {
    document.querySelector('.menu-ch')?.remove();
    const ordine = this.ordineCh;
    const sez = this.brano.modello.sezioni[i];
    if (!ordine) return;
    if (this.statoSezione(this.nomeBrano, sez.nome) === 'live') return this.avviso(`«${sez.nome}» suona live: toglila dal live prima di cambiarle canale`);
    const menu = el('div', 'menu-ch');
    const chiudi = (e) => {
      if (e && menu.contains(e.target)) return;
      menu.remove();
      document.removeEventListener('pointerdown', chiudi, true);
    };
    const scegli = (tipo) => {
      chiudi();
      this.modifica(B.conInfo(this.brano.modello, i, conTipo(sez.info, tipo)), true, `canale della clip «${sez.nome}»`);
      if (dopo && tipo) dopo(); // le card sono state ridisegnate: chi parte rilegge la clip dalla card (la selezione di righe è rimessa da chiediCanale)
    };
    const voce = (testo, tipo, extra = '') => {
      const v = el('button', `key piccolo${extra}`);
      v.textContent = testo;
      v.onclick = () => scegli(tipo);
      menu.append(v);
    };
    const sug = suggerisciTipo(sez.nome);
    if (sug) {
      const ch = ordine.findIndex((g) => g.tipi.includes(sug));
      if (ch >= 0) voce(`suggerito: CH${ch + 1} ${ordine[ch].nome} · ${sug}`, sug, ' suggerito');
    }
    ordine.forEach((g, ch) => {
      if (g.free) return voce(`CH${ch + 1} ${g.nome}`, 'stray');
      for (const t of g.tipi) voce(`CH${ch + 1} ${g.nome}${g.tipi.length > 1 ? ` · ${t}` : ''}`, t);
    });
    const r = ancora.getBoundingClientRect();
    menu.style.top = `${r.bottom + 4}px`;
    menu.style.left = `${Math.max(8, r.right - 220)}px`;
    document.body.append(menu);
    setTimeout(() => menu.isConnected && document.addEventListener('pointerdown', chiudi, true), 0);
  }

  // Il CH di un tipo (dall'ordine dei CH del CUE): il suo gruppo, o la FREE. Il beat sta in quello che prende `drum`.
  chDiTipo(tipo) {
    const ordine = this.ordineCh ?? [];
    const i = ordine.findIndex((g) => g.tipi?.includes(tipo));
    return i >= 0 ? i : Math.max(0, ordine.findIndex((g) => g.free));
  }

  chDelBeat() {
    const i = (this.ordineCh ?? []).findIndex((g) => g.tipi?.includes('drum'));
    return i >= 0 ? i : 0;
  }

  // Lo slider del volume di una card con CH: clic o trascina, comanda il CH (azioni.volumeCh) e segue il suo fader (mostraVolumiCh, a ogni giro).
  // Sotto, la scritta «CHn» di cosa muove. Ritorna { el, mostra }.
  cursoreCh(ch, aiuto) {
    const volume = el('div', 'volume');
    volume.dataset.aiuto = aiuto;
    const pieno = el('div');
    volume.append(pieno);
    const scritta = el('span', 'lbl volume-ch-nome', `CH${ch + 1}`);
    const cassetta = el('div', 'volume-ch');
    cassetta.title = `volume del CH${ch + 1} (lo stesso del fader)`;
    cassetta.append(volume, scritta);
    const voce = { ch, pieno, tengo: false, el: cassetta };
    voce.mostra = () => {
      if (!voce.tengo) pieno.style.width = `${Math.min(1, this.vistaCanali?.[ch]?.fader.vero ?? 1) * 100}%`;
    };
    const imposta = (e) => {
      const r = volume.getBoundingClientRect();
      const v = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100) / 100;
      pieno.style.width = `${v * 100}%`;
      this.azioni.volumeCh?.(ch, v);
    };
    volume.onpointerdown = (e) => {
      volume.setPointerCapture(e.pointerId);
      voce.tengo = true;
      imposta(e);
      volume.onpointermove = imposta;
    };
    volume.onpointerup = () => {
      volume.onpointermove = null;
      voce.tengo = false;
    };
    volume.onpointercancel = volume.onpointerup;
    this.cursoriCh.add(voce);
    voce.mostra();
    return voce;
  }

  // Ogni giro: gli slider delle card seguono i fader dei CH (nano, griglia). `vista` = StatoCanali.vista().
  mostraVolumiCh(vista) {
    this.vistaCanali = vista;
    for (const v of this.cursoriCh) {
      if (!v.pieno.isConnected) this.cursoriCh.delete(v);
      else v.mostra();
    }
  }

  // Un gesto di lancio su una clip senza tipo: si apre il menu del suo canale (e poi parte). Ritorna l'avviso.
  chiediCanale(i, dopo) {
    const carta = this.carte.find((c) => c.i === i && c.scena === undefined);
    // le righe scelte (⇧⌘↵ su un frammento) sopravvivono al ridisegno delle card: la clip entra col frammento che avevo scelto
    const sel = carta?.editor?.righeScelte?.();
    const poi = () => {
      const nuova = this.carte.find((c) => c.i === i && c.scena === undefined);
      if (sel && !sel.vuota && nuova?.editor?.scegliRighe) {
        nuova.editor.scegliRighe(sel.da, sel.a);
        this.attiva(nuova);
      }
      return dopo?.();
    };
    if (carta?.tastoCh?.isConnected) this.menuCh(carta.tastoCh, i, poi);
    return this.avviso(it.canali.senzaCanale.replace('{nome}', this.brano?.modello.sezioni[i]?.nome ?? ''));
  }

  // «USA I SUGGERITI»: il tipo suggerito dal nome a ogni clip senza tipo che ne ha uno, in un solo passo di ⌘Z. Non arma niente.
  usaSuggeriti() {
    const da = tipiSuggeriti(this.brano.modello.sezioni);
    if (!da.length) return this.avviso(it.canali.nessunSuggerito);
    let m = this.brano.modello;
    for (const { i, tipo } of da) m = B.conInfo(m, i, conTipo(m.sezioni[i].info, tipo));
    this.modifica(m, true, it.canali.usaSuggeritiEtichetta.replace('{n}', String(da.length)));
  }

  // La card dell'APERTURA: un editor dove scrivo io, con il codice dell'apertura come testo fantasma (grigio) da seguire; Tab completa la
  // parola successiva, Tab tenuto la riga. Quello che scrivo resta nell'editor (non nel brano); «script» fa modificare il codice dell'apertura.
  cartaApertura() {
    const m = this.brano.modello;
    const ap = m.apertura;
    const art = el('article', `card apertura-card${ap ? '' : ' senza-apertura'}`);
    art.dataset.aiuto = 'apertura';
    const testa = el('div', 'card-testa');
    const stato = el('span', 'lbl', ap ? '' : 'nessuna apertura in questo brano');
    testa.append(el('span', 'nome nome-apertura', 'APERTURA'), stato, el('div', 'spazio'));
    art.append(testa);
    const carta = { i: -4, apertura: true, el: art, stato };
    if (!ap) {
      const aggiungi = tasto('+ apertura', '', 'Aggiungi al brano il codice dell\'apertura (// @apertura)');
      aggiungi.onclick = () => {
        this.brano.aperturaModo = 'script';
        this.modifica(B.conApertura(this.brano.modello, ['']), true, 'apertura aggiunta');
      };
      testa.append(aggiungi);
      return art; // senza editor: non entra in this.carte
    }
    const script = this.brano.aperturaModo === 'script';
    const fantasma = this.azioni.fantasma?.() !== false;
    const corpo = el('div', 'editor editor-carta apertura-codice');
    art.append(corpo);
    carta.editor = creaEditor({
      root: corpo,
      codice: script ? B.testoApertura(m) : this.brano.aperturaScritta ?? '',
      fantasma: !script,
      suValuta: this.azioni.provaInCuffia,
      suFerma: this.azioni.fermaTutto,
      suFuoco: () => this.attiva(carta),
      suCambio: () => {
        if (this.brano.aperturaModo === 'script') this.modifica(B.conCorpoApertura(this.brano.modello, carta.editor.codice.split('\n')), false);
        else this.brano.aperturaScritta = carta.editor.codice;
      },
    });
    if (!script) carta.editor.impostaFantasma(B.testoApertura(m), fantasma);
    const bFantasma = tasto(fantasma ? 'fantasma on' : 'fantasma off', '', 'Mostra o nasconde il testo fantasma (quando la so a memoria)');
    bFantasma.onclick = () => {
      const acceso = this.azioni.fantasma?.() === false;
      this.azioni.fantasmaScegli?.(acceso);
      carta.editor.impostaFantasma(B.testoApertura(this.brano.modello), acceso);
      bFantasma.firstChild.textContent = acceso ? 'fantasma on' : 'fantasma off';
    };
    const bScript = tasto(script ? 'scrivo io' : 'script', '', script ? 'Torna a scrivere sopra il fantasma' : 'Modifica il codice dell\'apertura (il fantasma)');
    bScript.onclick = () => {
      this.brano.aperturaModo = script ? 'scrittura' : 'script';
      this.mostraBrano(true);
    };
    const bDaCapo = tasto('da capo', '', 'Cancella quello che ho scritto e riparte dal fantasma');
    bDaCapo.onclick = () => {
      this.brano.aperturaScritta = '';
      carta.editor.codice = '';
    };
    const cuffia = tasto('cuffia', '⌘↵', 'Ascolta in cuffia quello che hai scritto (o le righe scelte)');
    carta.cuffia = cuffia;
    cuffia.onclick = () => {
      if (art.classList.contains('in-cuffia')) return this.azioni.fermaCuffia();
      this.attiva(carta);
      this.azioni.provaInCuffia();
    };
    const live = tasto('go live', '⇧⌘↵', 'Manda live quello che hai scritto (mai il fantasma): puoi rifarlo mentre scrivi, riga per riga');
    live.onclick = () => {
      this.attiva(carta);
      this.azioni.goLive();
    };
    testa.append(bFantasma, bScript);
    if (!script) testa.append(bDaCapo);
    testa.append(cursoreVolume(() => this.brano.volumeApertura ?? 1, (v) => (this.brano.volumeApertura = v), 'ingresso-volume').el, cuffia, live);
    this.carte.push(carta);
    return art;
  }

  // La card del BEAT: in alto le scene come pillole (quella che suona accesa, quella prenotata segnata), sotto il codice della scena scelta
  // (compatto, si espande). Ogni scena ha il suo editor, ma se ne vede uno solo.
  cartaBeat() {
    const m = this.brano.modello;
    const scene = m.beat?.scene ?? [];
    const art = el('article', `card beat-card${scene.length ? '' : ' senza-beat'}${Date.now() < (this.beatFino ?? 0) ? ' manca-beat' : ''}`);
    art.dataset.aiuto = 'beat';
    const testa = el('div', 'card-testa');
    const titolo = el('span', 'nome nome-beat', 'BEAT');
    const stato = el('span', 'lbl', scene.length ? 'pronta' : 'niente beat in questo brano');
    const cuffia = tasto('cuffia', '⌘↵', 'Ascolta in cuffia la scena scelta');
    const live = tasto('go live', '⇧⌘↵', it.cue.goLiveScena);
    const toglie = tasto('×', '', 'Togli la scena scelta');
    const espandi = tasto(this.beatEspanso ? 'riduci' : 'espandi', '', 'Il codice della scena: compatto o per intero');
    testa.append(titolo, stato, el('div', 'spazio'));
    // il volume della card del BEAT è quello di DRUM (il CH del beat): non scrive niente nel file
    const volume = this.cursoreCh(this.chDelBeat(), 'scena-volume');
    const nextScena = scene.length ? this.tastoNext(null) : null;
    if (nextScena) nextScena.onclick = (e) => {
      e.stopPropagation();
      const c = this.carte.find((x) => x.scena === this.scenaScelta());
      if (c) this.suNext?.(c);
    };
    this.beatNext = nextScena;
    if (scene.length) testa.append(espandi, toglie, volume.el, nextScena, cuffia, live);
    const pillole = el('div', 'pillole');
    const aggiungi = el('button', 'pillola nuova', '+ scena');
    aggiungi.title = 'Aggiungi una scena al beat (la base ritmica del brano)';
    aggiungi.onclick = async () => {
      const nome = await chiediNome({ titolo: 'nome della scena', suggerimenti: ['intro', 'sviluppo', 'drop', 'break', 'outro'] });
      if (!nome) return;
      this.brano.scenaScelta = (this.brano.modello.beat?.scene.length ?? 0);
      this.modifica(B.aggiungiScena(this.brano.modello, nome, []), true, `scena «${nome}» aggiunta`);
      this.carte.find((c) => c.scena === this.brano.scenaScelta)?.editor.focus();
    };
    const corpo = el('div', `beat-corpo${this.beatEspanso ? ' espanso' : ''}`);
    art.append(testa, pillole, corpo);
    this.beatInfo = { stato, cuffia, volume };
    scene.forEach((sc, k) => {
      const pillola = el('button', 'pillola', sc.nome);
      pillola.dataset.aiuto = 'scena';
      const carta = this.cartaScena(k, corpo, pillola);
      carta.pillola = pillola;
      pillola.onclick = () => {
        this.scegliScena(k);
        carta.editor.focus();
      };
      pillola.ondblclick = async () => {
        const nuovo = await chiediNome({ titolo: 'rinomina la scena', valore: sc.nome, suggerimenti: ['intro', 'sviluppo', 'drop', 'break', 'outro'] });
        if (nuovo && nuovo !== sc.nome) this.modifica(B.rinominaScena(this.brano.modello, k, nuovo), true, `scena «${sc.nome}» rinominata`);
      };
      pillole.append(pillola);
    });
    pillole.append(aggiungi);
    const scelta = () => this.carte.find((c) => c.scena === this.scenaScelta());
    cuffia.onclick = () => {
      const c = scelta();
      if (!c) return;
      if (c.el.classList.contains('in-cuffia')) return this.azioni.fermaCuffia();
      this.attiva(c);
      this.azioni.provaInCuffia();
    };
    live.onclick = () => {
      const c = scelta();
      if (!c) return;
      this.attiva(c);
      this.azioni.goLive();
    };
    toglie.onclick = () => {
      const k = this.scenaScelta();
      if (k >= 0) this.modifica(B.togliScena(this.brano.modello, k), true, `scena «${scene[k].nome}» tolta`);
    };
    espandi.onclick = () => {
      this.beatEspanso = !this.beatEspanso;
      corpo.classList.toggle('espanso', this.beatEspanso);
      espandi.firstChild.textContent = this.beatEspanso ? 'riduci' : 'espandi';
    };
    return art;
  }

  // Il codice di una scena del beat: un editor dentro la card del beat (se ne vede uno alla volta, quello della pillola accesa).
  cartaScena(k, corpo, pillola) {
    const m = this.brano.modello;
    const sc = m.beat.scene[k];
    const wrapper = el('div', 'beat-codice');
    const editorEl = el('div', 'editor editor-carta');
    const avvisoTempo = el('p', 'avviso-audio');
    avvisoTempo.hidden = true;
    wrapper.append(avvisoTempo, editorEl);
    const stato = el('span'); // lo stato lo scrive la card del beat (mostraBrano)
    const carta = { i: -2, scena: k, el: wrapper, stato, avvisoTempo, pillola };
    carta.editor = creaEditor({
      root: editorEl,
      codice: sc.corpo.join('\n'),
      suValuta: this.azioni.provaInCuffia,
      suFerma: this.azioni.fermaTutto,
      suFuoco: () => this.attiva(carta),
      suCambio: () => this.modifica(B.conCorpoScena(this.brano.modello, k, carta.editor.codice.split('\n')), false),
    });
    corpo.append(wrapper);
    this.carte.push(carta);
    return carta;
  }

  // La voce scelta col controller (manopola 1): se il cursore di testo era nell'editor di un'altra card, lo lascia. Altrimenti quell'editor
  // si riprenderebbe la scelta appena la finestra torna in primo piano (il suo «focus» riparte), e si scriverebbe in una clip che non è quella scelta.
  lasciaFuoco(carta) {
    const f = document.activeElement;
    if (f && f !== document.body && f.closest?.('#carte') && !carta.el.contains(f) && !(carta.scena !== undefined && f.closest('.beat-card'))) f.blur();
  }

  attiva(carta) {
    this.cartaAttiva = carta;
    for (const c of this.carte) c.el.classList.toggle('attiva', c === carta);
  }

  // L'id della card per i CANALI (clip = brano#nome, scena = brano◆k), o null (apertura, preambolo, scratch).
  idDiCarta(carta) {
    if (this.modo !== 'brano' || !this.brano || !carta) return null;
    if (carta.scena !== undefined) return idScena(this.nomeBrano, carta.scena);
    if (carta.i >= 0) return idClip(this.nomeBrano, this.brano.modello.sezioni[carta.i]?.nome ?? '');
    return null;
  }

  // Scritte sulle card: LIVE (suona in un canale) e NEXT (scelta, pronta a entrare). Ridisegnate a ogni giro e dopo ogni mostraBrano.
  segnaNext(nextIds = new Set(), liveIds = new Set()) {
    this.nextIds = nextIds;
    this.liveIds = liveIds;
    for (const c of this.carte) {
      const id = this.idDiCarta(c);
      for (const el of [c.el, c.pillola]) {
        el?.classList.toggle('in-next', !!id && nextIds.has(id));
        el?.classList.toggle('in-live', !!id && liveIds.has(id));
      }
      c.tastoNext?.classList.toggle('on', !!id && nextIds.has(id));
    }
    this.beatNext?.classList.toggle('on', nextIds.has(idScena(this.nomeBrano, this.scenaScelta())));
  }

  // La manopola o la griglia scelgono una clip: il CUE la porta in vista e la segna attiva, MA se sto scrivendo (un editor ha il fuoco)
  // non mi rubano il cursore: si muove solo la scritta NEXT.
  portaIn(id) {
    if (this.modo !== 'brano' || !this.brano || document.activeElement?.closest?.('.cm-editor')) return;
    const carta = this.carte.find((c) => this.idDiCarta(c) === id);
    if (!carta || carta === this.cartaAttiva) return;
    this.silenzioso = true;
    try {
      if (carta.scena !== undefined) this.scegliScena(carta.scena);
      else {
        this.attiva(carta);
        carta.el.scrollIntoView?.({ block: 'nearest' });
      }
    } finally {
      this.silenzioso = false;
    }
  }

  // --- muoversi nel CUE senza mouse (controller): le sezioni di quello che ho davanti, e quella scelta ---

  // I nomi delle sezioni (in modalità brano quelle del brano aperto, in scratch quelle scritte con // @sezione).
  // Le voci in cui ci si muove: prima le scene del beat, poi i pezzi: [{ nome, scena? }].
  vociNav() {
    if (this.modo === 'brano') {
      const m = this.brano?.modello;
      return m ? [...(m.beat?.scene ?? []).map((x, k) => ({ nome: x.nome, scena: k })), ...B.ordineClip(m.sezioni, this.ordineCh).map((i) => ({ nome: m.sezioni[i].nome, sezione: i }))] : [];
    }
    return B.blocchi(this.libero.codice).blocchi.filter((b) => b.sezione >= 0 || b.sezione === -2).map((b) => (b.sezione === -2 ? { nome: b.nome, scena: b.scena } : { nome: b.nome, sezione: b.sezione }));
  }

  sezioniNav() {
    return this.vociNav().map((v) => v.nome);
  }

  // L'indice della sezione scelta, o -1.
  indiceScelto() {
    const voci = this.vociNav();
    if (this.modo === 'brano') {
      const c = this.cartaAttiva;
      if (!c) return -1;
      return voci.findIndex((v) => (c.scena !== undefined ? v.scena === c.scena : v.sezione === c.i && c.i >= 0));
    }
    const testo = this.libero.codice;
    if (!voci.length) return -1;
    const { da } = this.libero.righeScelte();
    const b = B.bloccoDellaRiga(testo, da);
    return voci.findIndex((v) => (b.sezione === -2 ? v.scena === b.scena : v.sezione === b.sezione && b.sezione >= 0));
  }

  // Sceglie la sezione k (senza prendersi il fuoco della tastiera): in brano la card si evidenzia e si porta in vista, in scratch il cursore va al suo inizio.
  scegliSezione(k) {
    const voci = this.vociNav();
    const nomi = voci.map((v) => v.nome);
    if (k < 0 || k >= nomi.length) return null;
    const voce = voci[k];
    if (this.modo === 'brano') {
      const carta = this.carte.find((c) => (voce.scena !== undefined ? c.scena === voce.scena : c.scena === undefined && c.i === voce.sezione));
      if (!carta) return null;
      if (voce.scena !== undefined) this.brano.scenaScelta = voce.scena;
      this.lasciaFuoco(carta);
      this.attiva(carta);
      if (voce.scena !== undefined) this.mostraBrano(false);
      carta.el.hidden = false;
      this.mostraInVista(carta.el);
    } else {
      const { blocchi } = B.blocchi(this.libero.codice);
      const b = blocchi.find((x) => (voce.scena !== undefined ? x.sezione === -2 && x.scena === voce.scena : x.sezione === voce.sezione));
      const vista = this.libero.vista;
      const riga = vista.state.doc.line(Math.min(b.testa + 1, vista.state.doc.lines));
      vista.dispatch({ selection: { anchor: riga.to }, scrollIntoView: true });
    }
    this.mostraModo();
    return nomi[k];
  }

  // --- la navigazione del controller (manopola 1): l'apertura (se il brano ne ha una) in cima, poi scene e clip come vociNav ---

  conApertura() {
    return this.modo === 'brano' && !!this.brano?.modello.apertura;
  }

  vociControllo() {
    return [...(this.conApertura() ? ['apertura'] : []), ...this.sezioniNav()];
  }

  // Dove sono: l'indice fra le voci del controller, o -1 se niente è scelto.
  indiceControllo() {
    if (this.conApertura() && this.cartaAttiva?.apertura) return 0;
    const i = this.indiceScelto();
    return i < 0 ? -1 : i + (this.conApertura() ? 1 : 0);
  }

  scegliControllo(k) {
    if (this.conApertura()) {
      if (k === 0) return this.scegliApertura();
      k -= 1;
    }
    return this.scegliSezione(k);
  }

  // Porta una card tutta in vista nella lista scorrevole (.corpo) e basta: scrollIntoView sposta anche i contenitori con overflow nascosto,
  // e la card in cima restava coperta. La prima card riporta la lista in cima (si vede anche quello che sta sopra).
  mostraInVista(el) {
    const corpo = el.closest('.corpo');
    if (!corpo) return;
    const visibili = [...el.parentElement.children].filter((x) => !x.hidden && !x.classList.contains('preambolo') && !x.classList.contains('senza-apertura') && !x.classList.contains('senza-beat')); // preambolo e posti vuoti non sono voci
    const respiro = 28; // il margine sopra e sotto la voce scelta: si vede un pezzo di quella prima e di quella dopo
    if (visibili[0] === el) corpo.scrollTop = 0; // la prima voce: in cima, si vede anche quello che sta sopra
    const c = corpo.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    // la card del BEAT resta attaccata in cima (stile.css): la voce scelta sta sotto di lei, mai coperta
    const beat = el.parentElement.querySelector('.beat-card');
    const fisso = beat && beat !== el && getComputedStyle(beat).position === 'sticky' ? beat.getBoundingClientRect().height : 0;
    const alto = c.top + fisso + respiro;
    if (r.top < alto || r.height > c.bottom - respiro - alto) corpo.scrollTop += r.top - alto;
    else if (r.bottom > c.bottom - respiro) corpo.scrollTop += r.bottom - c.bottom + respiro; // la voce intera viene prima del resto
  }

  scegliApertura() {
    const carta = this.carte.find((c) => c.apertura);
    if (!carta) return null;
    this.lasciaFuoco(carta);
    this.attiva(carta);
    carta.el.hidden = false;
    this.mostraInVista(carta.el);
    this.mostraModo();
    return 'apertura';
  }

  // Un passo avanti o indietro fra le voci (senza girare intorno); ritorna il nome della voce scelta, o null.
  spostaSezione(delta) {
    const n = this.vociControllo().length;
    if (!n) return null;
    const ora = this.indiceControllo();
    const k = Math.max(0, Math.min(n - 1, (ora < 0 ? (delta > 0 ? -1 : n) : ora) + delta));
    return this.scegliControllo(k);
  }

  // Dove sono fra le voci del controller: { indice, totale } (indice -1 se niente è scelto).
  posizioneSezione() {
    return { indice: this.indiceControllo(), totale: this.vociControllo().length };
  }

  nomeSezioneScelta() {
    const k = this.indiceControllo();
    return k >= 0 ? this.vociControllo()[k] : null;
  }

  // Il × sulla card: la clip esce dal brano (⌘Z la riprende). Se suona live, prima esce dal live. Il brano resta da salvare.
  togliClip(i) {
    const m = this.brano.modello;
    const nome = m.sezioni[i]?.nome;
    if (nome === undefined) return;
    if (this.statoSezione(this.nomeBrano, nome) === 'live') this.azioni.togliDalLive?.(this.nomeBrano, nome);
    if (this.cartaAttiva?.i === i) this.cartaAttiva = null;
    this.modifica(B.togli(m, i), true, `clip «${nome}» tolta`);
    this.avviso(`clip «${nome}» tolta · ⌘Z la riprende`);
  }

  async rinomina(i) {
    const m = this.brano.modello;
    const nome = await chiediNome({ titolo: 'rinomina la clip', valore: m.sezioni[i].nome, suggerimenti: B.NOMI_SEZIONE });
    if (nome && nome !== m.sezioni[i].nome) this.modifica(B.rinomina(m, i, nome), true, `clip «${m.sezioni[i].nome}» rinominata`);
  }

  async dividi(carta) {
    const { da } = carta.editor.righeScelte();
    const m = this.brano.modello;
    if (da === 0) return this.avviso('metti il cursore sulla prima riga della nuova clip');
    const nome = await chiediNome({ titolo: 'nome della nuova clip', suggerimenti: B.NOMI_SEZIONE });
    if (nome) this.modifica(B.dividi(m, carta.i, da, nome), true, `clip «${m.sezioni[carta.i].nome}» divisa`);
  }

  // --- + sezione dalle righe selezionate ---

  async aggiungiSezione() {
    let testo;
    let da;
    let a;
    if (this.modo === 'libero') {
      testo = this.libero.codice;
      ({ da, a } = this.libero.righeScelte());
    } else {
      const carta = this.cartaAttiva;
      if (!carta) return this.avviso('seleziona delle righe in una card');
      if (carta.scena !== undefined) return this.avviso('il beat non si divide in clip: le scene si scrivono con + scena');
      testo = B.scrivi(this.brano.modello);
      const { blocchi } = B.blocchi(testo);
      const inizio = blocchi.find((x) => x.sezione === carta.i).da;
      const scelte = carta.editor.righeScelte();
      da = inizio + scelte.da;
      a = inizio + scelte.a;
    }
    const nome = await chiediNome({ titolo: '+ clip dalle righe selezionate', suggerimenti: B.NOMI_SEZIONE });
    if (!nome) return;
    const r = B.aggiungiSezione(testo, da, a, nome);
    if (r.errore) return this.avviso(r.errore);
    if (this.modo === 'libero') {
      this.libero.codice = r.testo;
      this.libero.vaiAllaRiga(r.riga + 1);
    } else {
      this.modifica(B.leggi(r.testo), true, `clip «${nome}» aggiunta`);
      const nuova = B.leggi(r.testo).sezioni.findIndex((s) => s.riga === B.rigaSezione(nome) || s.nome === nome);
      this.carte.find((c) => c.i === nuova)?.editor.focus();
    }
    this.avviso(`clip ${nome}`);
  }

  // --- salvare e aprire ---

  async salva() {
    if (!this.azioni.haStash()) return this.avviso('nessuno stash: sceglilo nella barra in alto');
    const libero = this.modo === 'libero';
    const testo = B.aggiornaTag(libero ? this.libero.codice : B.scrivi(this.brano.modello));
    const modello = B.leggi(testo);
    const t = B.testa(modello);
    let file = libero ? this.fileLibero : this.brano.file;
    let nome = t.brano;
    if (!file) {
      nome = await chiediNome({ titolo: 'salva come brano', valore: nome ?? '', conferma: 'salva' });
      if (!nome) return;
      file = B.nomeFile(nome);
    }
    const finale = B.aggiornaTag(B.scrivi(B.conTesta(modello, await this.testaNuova(modello, nome))));
    let r = await window.cutx.scriviBrano(file, finale, { sovrascrivi: file === (libero ? this.fileLibero : this.brano.file) });
    if (r.esiste) {
      if (!(await conferma({ titolo: 'salva come brano', testo: `${file} esiste già nella libreria. Lo sovrascrivo?`, si: 'sovrascrivi' }))) return;
      r = await window.cutx.scriviBrano(file, finale, { sovrascrivi: true });
    }
    if (libero) {
      this.fileLibero = r.file;
      this.sostituisciTestaLibero(testo, finale);
    } else {
      this.brano.file = r.file;
      this.brano.modello = B.leggi(finale);
      this.brano.sporco = false;
    }
    this.mostraModo();
    this.avviso(`salvato ${r.file} nella libreria`);
    this.azioni.libreriaCambiata();
    return r.file;
  }

  async testaNuova(modello, nome) {
    const t = B.testa(modello);
    const stash = this.azioni.suoniStash();
    const usati = new Set();
    let bpmCodice = null;
    const pezzi = modello.sezioni.length ? modello.sezioni.map((_, i) => B.codice(modello, i).codice) : [modello.preambolo.join('\n')];
    for (const codice of pezzi) {
      const a = await analizza(codice, stash);
      for (const n of a.suoni) usati.add(n);
      bpmCodice ??= a.bpm;
    }
    const valori = { brano: nome, data: oggi(), suoni: [...usati].sort() };
    // il BPM scritto nella testa vince; poi quello del codice (setcpm); poi quello che suona
    const bpm = t.bpm || bpmCodice || this.azioni.bpm();
    if (bpm) valori.bpm = bpm;
    return valori;
  }

  // Dopo il salvataggio in modalità libero cambia solo la testa: il cursore resta dov'era.
  sostituisciTestaLibero(prima, dopo) {
    const vista = this.libero.vista;
    if (vista.state.doc.toString() !== prima) return;
    const lungo = (t) => B.leggi(t).testa.reduce((n, r) => n + r.length + 1, 0);
    const daPrima = lungo(prima);
    const daDopo = lungo(dopo);
    vista.dispatch({ changes: { from: 0, to: daPrima, insert: dopo.slice(0, daDopo) } });
  }

  async apri(file, dove = 'prossimo', opzioni = {}) {
    const presente = this.slot[dove];
    if (presente?.sporco && !opzioni.forza) {
      const ok = await conferma({
        titolo: 'apri brano',
        testo: `${B.testa(presente.modello).brano || presente.file} ha modifiche non salvate. Le perdo?`,
        si: 'apri lo stesso',
        no: 'annulla',
      });
      if (!ok) return;
    }
    try {
      this.apriModello(file, await window.cutx.leggiBrano(file), dove, opzioni);
      if (this.sceltaIniziale !== false && opzioni.fuoco !== false && opzioni.mostra !== false) this.scegliSezione(0);
    } catch (e) {
      this.avviso(`non riesco ad aprire ${file}: ${e.message}`);
    }
  }

  editors() {
    return [this.libero, ...this.carte.map((c) => c.editor)];
  }

  // Per i test: il testo del brano aperto, com'è adesso.
  testoBrano() {
    return this.brano ? B.scrivi(this.brano.modello) : null;
  }
}
