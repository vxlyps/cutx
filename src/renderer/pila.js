// La pila dei livelli nel LIVE. Tutto si ricava dallo stato del motore live e dalla mappa del
// tempo, così dopo un crash dell'interfaccia (o nella finestra di uscita) si vede uguale.
// - in arrivo: il codice si scrive lettera per lettera e finisce esattamente quando entra;
// - suona: il codice intero, con le note che suonano in verde, volume, muto, griglia ritmica;
// - in uscita: il codice si cancella all'indietro fino alla fine del ciclo.
// Ogni livello si modifica sul posto: suona la versione di prima finché ⌘↵ non applica le
// modifiche al ciclo successivo; esc annulla. In fondo c'è il jam, per improvvisare.
import it from './testi/it.json';
import { mostraApri } from './apri-clip.js';
import { creaEditor } from './editor.js';
import { eNomeBeat } from './nomi.js';
import { attivi, riempi } from './evidenzia.js';
import { aspetto, epocaDi } from './aspetto.js';
import { resta } from './dissolvenza.js';
import { StatoMisura, testoMisura } from './striscia.js';
import { creaStriscia, disegnaNote, muoviTestina } from './striscia-vista.js';
import { MemoriaOnda, disegnaLed } from './onda-led.js';
import { leggiVoce, righeScorrevoli, righeVisibili } from './coda.js';

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined) e.textContent = testo;
  return e;
}

export class Pila {
  // azioni: { togli(id), volume(id, v), muto(id, muto), applica(livello|null, codice) → errore, bozze(bozze), paracadute() }
  constructor(contenitore, jam, azioni) {
    this.contenitore = contenitore;
    this.azioni = azioni;
    this.muteCanale = () => false; // (livello) → il suo canale è in mute? lo imposta app.js
    this.livelli = [];
    this.carte = new Map(); // id → carta
    this.inizioUscita = new Map(); // id → epoca in cui ho visto partire l'uscita
    this.scritturaAMacchina = true;
    this.compattaAttiva = true; // quando i livelli non ci stanno le card si compattano da sole
    this.fase = 0; // 0 = card intere … 3 = solo intestazione e striscia, 4 = tutto su una riga
    this.firmaAdatta = '';
    this.strisce = new Map(); // id del livello → { ciclo: eventi } (le note vere, dal motore live)
    this.onde = new Map(); // id del livello batteria → MemoriaOnda (i picchi veri, dal motore live)
    this.inNote = new Set(); // nomi dei livelli batteria che ho rimesso a note (clic sulla striscia)
    this.caricoOnde = 0; // dal motore: 0 normale, 1-2 carico → l'onda si ridisegna meno spesso
    this.selezionato = null; // id del livello scelto con un clic sulla card: a lui vanno le code da sole (e, col controller, i colpi)
    this.modifiche = new Map(); // nome del livello → { editor, carta } mentre lo modifico
    // Come su un mixer: ogni livello (per nome) tiene la sua manopola 3–7 finché non è sparito del tutto, anche mentre esce.
    // Chi entra prende il primo numero libero; quando uno sparisce gli altri non scalano.
    this.postoDi = new Map(); // nome del livello → 1…5 (la manopola 3…7)
    this.creaJam(jam);
  }

  // I posti si aggiornano a ogni stato del live: chi non c'è più libera il suo, chi è nuovo prende il primo libero (in ordine di arrivo).
  assegnaPosti() {
    const nomi = new Set(this.livelli.filter((l) => !eNomeBeat(l.nome)).map((l) => l.nome));
    for (const nome of [...this.postoDi.keys()]) if (!nomi.has(nome)) this.postoDi.delete(nome);
    for (const nome of nomi) {
      if (this.postoDi.has(nome)) continue;
      const occupati = new Set(this.postoDi.values());
      const libero = [1, 2, 3, 4, 5].find((k) => !occupati.has(k));
      if (libero) this.postoDi.set(nome, libero);
    }
  }

  // Il posto di un livello fra i sei delle manopole 2–7 (0 = il beat), o -1 se non ha una manopola.
  postoLivello(l) {
    return eNomeBeat(l.nome) ? 0 : this.postoDi.get(l.nome) ?? -1;
  }

  // le card vere nell'ordine in cui stanno (senza i buchi lasciati dalle card tolte)
  elementiCarte() {
    return [...this.contenitore.children].filter((e) => e.classList.contains('livello'));
  }

  // --- il jam: si scrive direttamente live ---

  creaJam(contenitore) {
    const testa = el('div', 'card-testa');
    testa.append(el('span', 'nome nome-jam', 'NEW'), el('span', 'lbl', 'CH8'));
    const corpo = el('div', 'editor editor-carta');
    const errore = el('p', 'errore');
    contenitore.append(testa, corpo, errore);
    this.jam = {
      el: contenitore,
      errore,
      editor: creaEditor({ root: corpo, codice: '', suValuta: () => this.applica(), suCambio: () => this.mandaBozze() }),
    };
  }

  // --- stato dal motore live ---

  aggiorna(livelli) {
    this.livelli = livelli ?? [];
    const ids = new Set(this.livelli.map((l) => l.id));
    for (const [id, c] of this.carte) {
      if (!ids.has(id)) {
        c.el.remove(); // le altre card si stringono e tengono il loro numero
        this.carte.delete(id);
        this.inizioUscita.delete(id);
        this.onde.delete(id); // la memoria dell'onda esce col livello (in una serata lunga ne passano centinaia)
      }
    }
    this.contenitore.querySelector('.vuoto')?.remove();
    this.assegnaPosti();
    // il beat sta sempre in cima (anche mentre esce), poi i livelli in ordine di manopola (chi non ne ha una in fondo, come è arrivato)
    const rango = (l) => (this.postoLivello(l) < 0 ? 99 : this.postoLivello(l));
    const ordine = [...this.livelli].sort((a, b) => rango(a) - rango(b));
    for (const l of ordine) {
      if (!this.carte.has(l.id)) this.carte.set(l.id, this.carta(l));
      const c = this.carte.get(l.id);
      c.livello = l;
      c.nome.textContent = l.nome;
      // il numero della manopola che la comanda (②–⑦: il beat sulla 2, le clip sulla 3–7)
      const posto = this.postoLivello(l); // anche mentre esce: il numero resta il suo
      c.manopola.textContent = posto >= 0 ? '②③④⑤⑥⑦'[posto] : '';
      c.provenienza.textContent = l.provenienza;
      c.pienoVolume.style.width = `${Math.min(1, l.volume) * 100}%`;
      c.muto.classList.toggle('on', l.muto || this.muteCanale(l));
      // la coda cambia mentre si gira: solo il testo, sul posto
      const righe = righeVisibili(l.coda, l.volume);
      this.disegnaRigheCoda(c, righe, l.coda?.length ?? 0);
      c.righeCoda = righe;
      c.conteggio.textContent = l.coda?.length ? `coda ${l.coda.length}` : '';
      c.coda.classList.toggle('con-errore', !!l.codaErrore);
      c.codaTesto.title = l.codaErrore ?? '';
      c.el.classList.toggle('muto', l.muto || this.muteCanale(l));
      // solo se è fuori posto: spostare la carta toglierebbe il fuoco a chi ci sta scrivendo
      if (this.elementiCarte()[ordine.indexOf(l)] !== c.el) this.contenitore.append(c.el);
    }
    this.mostraSelezione();
    this.adatta();
    // una modifica aperta passa al livello nuovo con lo stesso nome (quello appena applicato)
    for (const [nome, m] of this.modifiche) {
      const ora = this.attivoDi(nome);
      if (!ora) this.chiudiModifica(nome);
      else if (m.carta.livello.id !== ora.id) this.chiudiModifica(nome);
    }
    if (!this.livelli.length) this.contenitore.append(el('div', 'vuoto', 'niente live · scegli una clip nel CUE e premi go live ⇧⌘↵, o scrivi in NEW'));
  }

  // ⌘Z su una modifica live: la versione di prima va nell'editor del livello, non applicata. La applica chi suona.
  proponi(nome, codice) {
    const l = this.attivoDi(nome);
    const c = l && this.carte.get(l.id);
    if (!c) return false;
    this.apriModifica(c);
    const m = this.modifiche.get(nome);
    if (!m) return false;
    m.editor.codice = codice.replace(/\s+$/, '');
    this.segna(c);
    return 'la versione di prima è nell\'editor del livello: ⌘↵ per applicarla';
  }

  attivoDi(nome) {
    return this.livelli.filter((l) => l.nome === nome && l.a === null).at(-1);
  }

  // I livelli che suonano o stanno per entrare, nell'ordine in cui si vedono: ⌥1–9 li mette in muto.
  // Il beat (se c'è) è sempre la prima; poi le clip nell'ordine di entrata.
  attivi() {
    const vivi = this.livelli.filter((l) => l.a === null);
    const beat = vivi.filter((l) => eNomeBeat(l.nome)).at(-1);
    return beat ? [beat, ...vivi.filter((l) => l !== beat)] : vivi;
  }

  // I sei posti delle manopole 2–7: il primo (manopola 2) è il beat (null se non c'è: la manopola resta libera), poi le clip nell'ordine di entrata
  // sulle manopole 3–7 (cinque). La manopola 1 è la navigazione del CUE e la 8 il volume generale.
  // Ogni clip tiene la sua manopola (postoDi): un posto il cui livello sta uscendo resta suo, e la manopola non comanda niente finché non è libero.
  posti() {
    const vivi = this.attivi();
    const beat = eNomeBeat(vivi[0]?.nome) ? vivi[0] : null;
    return Array.from({ length: 6 }, (_, i) => (i === 0 ? beat : vivi.findLast((l) => !eNomeBeat(l.nome) && this.postoDi.get(l.nome) === i) ?? null));
  }

  carta(l) {
    const art = el('article', 'card livello');
    const testa = el('div', 'card-testa');
    const nome = el('span', 'nome');
    const conteggio = el('span', 'coda-conteggio');
    const manopola = el('span', 'manopola-n');
    manopola.title = 'la manopola del controller che comanda questo livello';
    const provenienza = el('span', 'lbl');
    const stato = el('span', 'lbl stato-livello');
    const apriSynth = el('button', 'key piccolo', it.synth.msg.apri);
    apriSynth.title = it.synth.msg.apriTitolo;
    apriSynth.hidden = true;
    const inCue = el('button', 'key piccolo', it.synth.msg.inCue);
    inCue.title = it.synth.msg.inCueTitolo;
    const conto = el('span', 'conto');
    const volume = el('div', 'volume');
    volume.dataset.aiuto = 'livello-volume';
    const pienoVolume = el('div');
    volume.append(pienoVolume);
    const muto = el('button', 'key piccolo', 'm');
    muto.dataset.aiuto = 'livello-muto';
    const togli = el('button', 'key piccolo', '×');
    togli.dataset.aiuto = 'livello-togli';
    togli.setAttribute('aria-label', 'Togli a fine ciclo');
    testa.append(el('span', 'punto', '●'), nome, manopola, conteggio, provenienza, stato, el('div', 'spazio'), conto, inCue, apriSynth, volume, muto, togli);
    const barra = el('div', 'barra-arrivo');
    const pieno = el('div');
    barra.append(pieno);
    const codice = el('pre', 'codice');
    codice.dataset.aiuto = 'livello-codice';
    const editor = el('div', 'editor editor-carta');
    editor.hidden = true;
    // la coda (coda.js): le righe che girano le manopole, sotto il codice, aggiornate sul posto
    const coda = el('div', 'coda-blocco');
    coda.hidden = true;
    coda.dataset.aiuto = 'livello-coda';
    const codaTesto = el('pre', 'coda');
    const pulisci = el('button', 'key piccolo', 'pulisci coda');
    coda.append(codaTesto, pulisci);
    // la striscia viva: le note vere del ciclo e il suono vero del livello (sostituisce le tacchette)
    const striscia = creaStriscia();
    const piede = el('div', 'lbl piede-carta');
    const errore = el('p', 'errore');
    art.append(testa, barra, codice, editor, coda, striscia.radice, piede, errore);
    const c = { el: art, livello: l, inCue, apriSynth, nome, manopola, conteggio, provenienza, stato, conto, barra, pieno, codice, editorEl: editor, striscia, piede, errore, pienoVolume, muto, coda, codaTesto, righeCoda: [] };
    pulisci.onclick = () => this.azioni.pulisciCoda?.(c.livello.id);
    striscia.radice.onclick = () => this.cambiaOnda(c); // batteria: onda ↔ note

    // X col mouse: va TENUTA premuta (0,8 s, si vede riempirsi): un clic distratto non toglie un livello che suona. Da tastiera (e dalle prove) subito.
    let tenendo = null;
    const lascia = () => {
      clearTimeout(tenendo);
      tenendo = null;
      togli.classList.remove('tenendo');
    };
    togli.title = 'tieni premuto per togliere';
    togli.onpointerdown = (e) => {
      if (e.button !== 0) return;
      togli.classList.add('tenendo');
      tenendo = setTimeout(() => {
        lascia();
        this.azioni.togli(c.livello.id);
      }, 800);
    };
    togli.onpointerup = lascia;
    togli.onpointerleave = lascia;
    togli.onpointercancel = lascia;
    togli.onclick = (e) => {
      if (e.detail === 0) this.azioni.togli(c.livello.id);
    };
    apriSynth.onclick = () => this.azioni.apriNelSynth?.(c.livello);
    inCue.onclick = () => this.azioni.inCue?.(c.livello);
    // un clic sui tasti o sul volume della testata non apre né sceglie la card (si aprirebbe, e il tasto si sposterebbe sotto il mouse)
    art.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.key, .volume')) return;
      this.seleziona(c.livello.id);
    });
    // un clic sulla card che sta sfumando la salva: l'uscita si annulla e il livello torna al suo volume
    art.addEventListener('click', (e) => {
      if (c.livello.a !== null && c.livello.sfuma?.verso === 'esce' && !e.target.closest('button, .volume')) this.azioni.salvaLivello(c.livello.id);
    });
    muto.onclick = () => this.azioni.muto(c.livello.id, !c.livello.muto);
    const imposta = (e) => {
      const r = volume.getBoundingClientRect();
      const v = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100) / 100;
      pienoVolume.style.width = `${v * 100}%`;
      this.azioni.volume(c.livello.id, v);
    };
    volume.onpointerdown = (e) => {
      volume.setPointerCapture(e.pointerId);
      this.azioni.volumeInizio?.(c.livello.id);
      imposta(e);
      volume.onpointermove = imposta;
    };
    volume.onpointerup = () => {
      volume.onpointermove = null;
      this.azioni.volumeFine?.(c.livello.id);
    };
    codice.onclick = () => (c.livello.sfuma?.verso === 'esce' && c.livello.a !== null ? null : this.apriModifica(c));
    return c;
  }

  // La manopola ha toccato questo livello: la card si illumina un attimo (e, se le card sono compatte, si apre intera per qualche secondo).
  tocca(id) {
    const c = this.carte.get(id);
    if (!c) return;
    c.apertaFino = performance.now() + 3500;
    clearTimeout(this.timerAdatta);
    this.timerAdatta = setTimeout(() => this.adatta(true), 3600);
    this.adatta(true);
    c.el.classList.add('toccata');
    clearTimeout(c.toccataTimer);
    c.toccataTimer = setTimeout(() => c.el.classList.remove('toccata'), 650);
  }

  // Il mute del CANALE (M del mixer o del nano) vale anche per le card dei livelli che ci suonano: la «m» si accende e la card si spegne.
  segnaMuteCanali() {
    for (const c of this.carte.values()) {
      const m = !!c.livello.muto || this.muteCanale(c.livello);
      c.muto.classList.toggle('on', m);
      c.el.classList.toggle('muto', m);
    }
  }

  // Un clic su una card la sceglie; un secondo clic non la toglie (si cambia scegliendone un'altra).
  seleziona(id) {
    this.selezionato = id;
    this.mostraSelezione();
    this.adatta();
  }

  // Le card si compattano da sole quando i livelli non ci stanno (tutti visibili, senza scorrere): prima il codice su due righe sfumato e la
  // coda come conteggio, poi il codice su una riga, poi solo intestazione e striscia. Restano intere la card scelta (clic, ⌃1–9, manopola
  // tenuta), quella appena toccata e quella in modifica. Si rifà solo se cambia qualcosa che conta.
  adatta(forza = false) {
    const corpo = this.contenitore.parentElement;
    if (!corpo) return;
    const ora = performance.now();
    const aperta = (c) => c.livello.id === this.selezionato || c.apertaFino > ora || this.modifiche.has(c.livello.nome);
    const firma = [
      this.compattaAttiva,
      corpo.clientHeight,
      corpo.clientWidth,
      this.selezionato,
      [...this.carte.values()].map((c) => `${c.livello.id}:${c.livello.codice.length}:${c.livello.coda?.length ?? 0}:${aperta(c) ? 1 : 0}:${c.livello.a === null ? 0 : 1}`).join(','),
    ].join('|');
    if (!forza && firma === this.firmaAdatta) return;
    this.firmaAdatta = firma;
    for (const c of this.carte.values()) c.el.classList.toggle('aperta', aperta(c));
    const imposta = (f) => {
      this.contenitore.dataset.compatto = String(Math.min(f, 4));
      this.contenitore.dataset.aperte = f === 5 ? 'semi' : ''; // ultima risorsa: anche le card aperte accorciano il codice
      corpo.classList.toggle('compatto', f > 0);
    };
    imposta(0);
    let fase = 0;
    while (this.compattaAttiva && corpo.scrollHeight > corpo.clientHeight + 1 && fase < 5) imposta(++fase);
    this.fase = fase;
  }

  mostraSelezione() {
    if (this.selezionato !== null && !this.livelli.some((l) => l.id === this.selezionato && l.a === null)) this.selezionato = null;
    for (const [id, c] of this.carte) c.el.classList.toggle('selezionato', id === this.selezionato);
  }

  // Le righe della coda, una per riga con la sua × (le righe vere, non il volume). Se le righe sono le stesse cambia solo il testo.
  disegnaRigheCoda(c, righe, vere) {
    const chiavi = righe.map((r, i) => (i < vere ? leggiVoce(r)?.chiave ?? '' : '·volume'));
    const struttura = chiavi.join('|');
    if (c.codaStruttura !== struttura) {
      c.codaStruttura = struttura;
      c.codaTesto.replaceChildren(
        ...righe.map((r, i) => {
          const riga = el('div', 'coda-riga');
          riga.append(el('span', 'coda-testo', r));
          if (i < vere) {
            const x = el('button', 'coda-x', '×');
            x.title = `togli solo la riga .${chiavi[i]}`;
            x.onclick = () => this.azioni.togliRigaCoda?.(c.livello.id, chiavi[i]);
            riga.append(x);
          }
          return riga;
        }),
      );
      return;
    }
    righe.forEach((r, i) => {
      const t = c.codaTesto.children[i].firstChild;
      if (t.textContent !== r) t.textContent = r;
    });
  }

  // Le righe di coda di un dispetto della cimice: in ruggine finché è attivo. righe: { nomeLivello: Set(righe) }
  segnaDispetti(righe) {
    for (const c of this.carte.values()) {
      const set = righe[c.livello?.nome];
      for (const riga of c.codaTesto.children) {
        const dentro = !!set && set.has(riga.firstChild?.textContent);
        if (riga.classList.contains('dispetto') !== dentro) riga.classList.toggle('dispetto', dentro);
      }
    }
  }

  // --- modificare sul posto ---

  apriModifica(c) {
    const l = c.livello;
    if (l.a !== null || this.modifiche.has(l.nome)) return this.modifiche.get(l.nome)?.editor.focus();
    c.codice.hidden = true;
    c.editorEl.hidden = false;
    const editor = creaEditor({
      root: c.editorEl,
      codice: l.codice.replace(/\s+$/, ''),
      suValuta: () => this.applica(),
      suCambio: () => {
        this.segna(c);
        this.mandaBozze();
      },
    });
    this.modifiche.set(l.nome, { editor, carta: c });
    c.el.classList.add('in-modifica');
    this.segna(c);
    editor.focus();
  }

  segna(c) {
    const m = this.modifiche.get(c.livello.nome);
    const cambiato = m && m.editor.codice !== c.livello.codice.replace(/\s+$/, '');
    c.el.classList.toggle('non-applicato', !!cambiato);
    c.piede.textContent = m ? (cambiato ? 'modifiche non applicate · ⌘↵ applica al prossimo ciclo · esc annulla' : 'in modifica · esc chiude') : '';
  }

  chiudiModifica(nome) {
    const m = this.modifiche.get(nome);
    if (!m) return;
    m.editor.distruggi();
    m.carta.editorEl.replaceChildren();
    m.carta.editorEl.hidden = true;
    m.carta.codice.hidden = false;
    m.carta.el.classList.remove('in-modifica', 'non-applicato');
    m.carta.piede.textContent = '';
    m.carta.errore.textContent = '';
    this.modifiche.delete(nome);
    this.mandaBozze();
  }

  // Dove sto scrivendo nel LIVE: { tipo: 'jam' } o { tipo: 'livello', nome }, oppure null.
  fuoco() {
    if (this.jam.editor.haFuoco()) return { tipo: 'jam' };
    for (const [nome, m] of this.modifiche) if (m.editor.haFuoco()) return { tipo: 'livello', nome };
    return null;
  }

  // R8: il testo di NEW entra al prossimo ciclo, senza bisogno del fuoco. Vuoto → false (R8 fa quel che faceva).
  async mandaNew() {
    const testo = this.jam.editor.codice;
    if (!testo.trim()) return false;
    const errore = await this.azioni.applica(null, testo);
    this.jam.errore.textContent = errore ?? '';
    return true;
  }

  // ⌘↵ nel LIVE: il jam o il livello in modifica entrano al prossimo ciclo, già scritti.
  async applica() {
    const f = this.fuoco();
    if (!f) return false;
    if (f.tipo === 'jam') {
      const errore = await this.azioni.applica(null, this.jam.editor.codice);
      this.jam.errore.textContent = errore ?? '';
      return true;
    }
    const m = this.modifiche.get(f.nome);
    const errore = await this.azioni.applica(m.carta.livello, m.editor.codice);
    // L'errore si vede solo qui: il livello continua con la versione di prima.
    m.carta.errore.textContent = errore ?? '';
    if (!errore) {
      m.carta.piede.textContent = 'applicato · entra al prossimo ciclo';
      m.carta.el.classList.remove('non-applicato');
    }
    return true;
  }

  // esc nel LIVE: annulla la modifica e torna al codice che sta suonando.
  annulla() {
    const f = this.fuoco();
    if (f?.tipo !== 'livello') return false;
    this.chiudiModifica(f.nome);
    return true;
  }

  // Quello che sto scrivendo, per l'uscita: il pubblico lo vede mentre lo scrivo.
  mandaBozze() {
    const bozze = {};
    for (const [nome, m] of this.modifiche) bozze[m.carta.livello.id] = m.editor.codice;
    const jam = this.jam.editor.codice;
    this.azioni.bozze({ livelli: bozze, jam: jam.trim() ? jam : null, nome: [...this.modifiche.keys()] });
  }

  focusJam() {
    this.jam.editor.focus();
  }

  // --- a ogni fotogramma ---

  disegna(mappa, epoca) {
    if (!mappa) return null;
    let inArrivo = 0;
    let suonano = 0;
    for (const c of this.carte.values()) {
      const l = c.livello;
      if (l.a !== null && !this.inizioUscita.has(l.id)) this.inizioUscita.set(l.id, Math.min(epoca, epocaDi(mappa, l.a)));
      let a = aspetto(l, this.livelli, mappa, epoca, { scrittura: this.scritturaAMacchina, inizioUscita: this.inizioUscita.get(l.id) });
      // una dissolvenza in uscita: la card resta com'è, attenuata, con la barra che dice quanto manca (sul proiettore il codice si cancella)
      const sfuma = l.a !== null && l.sfuma?.verso === 'esce' ? l.sfuma : null;
      if (sfuma) a = { ...a, mostrato: a.testo, cursore: false };
      c.el.classList.toggle('sfuma', !!sfuma);
      if (sfuma) {
        suonano++;
        c.pieno.style.width = `${(resta(sfuma, a.ciclo) * 100).toFixed(1)}%`;
        c.conto.textContent = `-${Math.max(0, sfuma.a - a.ciclo).toFixed(1)}`;
        c.stato.textContent = 'ESCE · clic per tenerlo';
        c.el.classList.remove('in-arrivo');
        c.el.classList.add('in-uscita');
        c.barra.hidden = false;
        c.coda.hidden = !c.righeCoda.length;
        this.disegnaCodice(c, a);
        this.disegnaStriscia(c, a);
        continue;
      }
      if (a.arriva) {
        inArrivo++;
        c.pieno.style.width = `${(a.parte * 100).toFixed(1)}%`;
        c.conto.textContent = `-${a.mancano.toFixed(1)}`;
        c.stato.textContent = `entra tra ${Math.max(1, Math.ceil(a.mancano))}${a.cursore ? ' · in scrittura' : ''}`;
      } else {
        suonano++;
        c.conto.textContent = a.esce && l.a !== null ? `-${Math.max(0, l.a - a.ciclo).toFixed(1)}` : ''; // il conto alla rovescia dell'uscita
        c.stato.textContent = a.esce ? 'ESCE' : l.muto ? 'muto' : '';
      }
      c.el.classList.toggle('in-arrivo', a.arriva);
      c.el.classList.toggle('in-uscita', a.esce);
      c.barra.hidden = !a.arriva;
      c.coda.hidden = a.arriva || !c.righeCoda.length;
      if (c.codiceSynth !== l.codice) {
        c.codiceSynth = l.codice;
        mostraApri(c.apriSynth, l.codice); // solo le clip fatte dal synth o dalla scheda DRUM si riaprono lì
      }
      // un numero che scivola: sulla card scorre anche lui
      if (l.scivola && Object.keys(l.scivola).length) this.disegnaRigheCoda(c, righeScorrevoli(c.righeCoda, l.scivola, a.ciclo), l.coda?.length ?? 0);
      this.disegnaCodice(c, a);
      this.disegnaStriscia(c, a);
    }
    return { suonano, inArrivo };
  }

  disegnaCodice(c, a) {
    if (c.codice.hidden) return;
    if (a.cursore) {
      const chiave = `${a.mostrato}▌`;
      if (c.codice.dataset.testo === chiave) return;
      c.codice.dataset.testo = chiave;
      c.codice.dataset.evidenza = '';
      c.codice.textContent = a.mostrato;
      c.codice.append(el('span', 'cursore', ' '));
      return;
    }
    // le note che suonano, in verde (non mentre entra o se è muto)
    const accese = a.arriva || c.livello.muto ? [] : attivi(c.livello.codice, a.ciclo, c.livello.zero);
    riempi(c.codice, a.testo, accese, 'nota');
  }

  // --- la striscia viva ---

  // Le note vere del ciclo, arrivate dal motore live ({ ciclo, livelli: { id: eventi } }).
  suStrisce(m) {
    for (const [id, eventi] of Object.entries(m.livelli)) {
      const prima = this.strisce.get(Number(id)) ?? {};
      this.strisce.set(Number(id), { [m.ciclo]: eventi, [m.ciclo - 1]: prima[m.ciclo - 1] ?? prima[m.ciclo] });
    }
  }

  // Il suono vero di ogni livello (picco 0..1 dall'ultima misura): lo stato del misuratore e la barra.
  suMisure(m, ora = performance.now(), cicloMs = 2000) {
    for (const [id, pk] of Object.entries(m.livelli)) {
      const c = this.carte.get(Number(id));
      if (!c) continue;
      const l = c.livello;
      c.stato_misura ??= new StatoMisura();
      const eventi = this.strisce.get(Number(id));
      const haNote = !!eventi && Object.values(eventi).some((e) => e?.length);
      const r = c.stato_misura.aggiorna({ pk, ora, cicloMs, haNote, muto: l.muto });
      c.striscia.barra.style.width = `${(r.livello * 100).toFixed(0)}%`;
      c.striscia.misura.dataset.stato = r.stato;
      c.misuraTesto = testoMisura(r);
      if (!c.sfumaTesto) c.striscia.testo.textContent = c.misuraTesto;
    }
  }

  // I picchi veri dei livelli batteria ({ ciclo, passo, carico, livelli: { id: [0..255] } }).
  suOnde(m) {
    this.caricoOnde = m.carico ?? 0;
    for (const [id, picchi] of Object.entries(m.livelli)) {
      const n = Number(id);
      if (!this.carte.has(n)) continue;
      if (!this.onde.has(n)) this.onde.set(n, new MemoriaOnda());
      this.onde.get(n).aggiungi(m.ciclo, m.passo, picchi);
    }
    for (const n of this.onde.keys()) if (!this.carte.has(n)) this.onde.delete(n);
  }

  // C'è almeno una card che mostra l'onda? Se no, il motore non legge i picchi.
  vuoleOnde() {
    for (const c of this.carte.values()) if (!c.el.hidden && this.inOnda(c)) return true;
    return false;
  }

  // L'interruttore generale «onda sotto la batteria» (Impostazioni → proiezione) comanda tutto: spento, niente onda da nessuna parte.
  inOnda(c) {
    return !!c.livello.batteria && this.azioni.ondaGenerale?.() !== false && !this.inNote.has(c.livello.nome);
  }

  cambiaOnda(c) {
    if (!c.livello.batteria) return;
    if (this.inNote.has(c.livello.nome)) this.inNote.delete(c.livello.nome);
    else this.inNote.add(c.livello.nome);
    c.striscia.firma = ''; // le note si ridisegnano da capo
    this.azioni.ondaCambiata?.([...this.inNote]); // il proiettore segue il clic di ogni card
  }

  disegnaStriscia(c, a) {
    const s = c.striscia;
    // un livello in arrivo ha già la sua barra «entra tra»: la striscia aspetta
    s.radice.hidden = a.arriva;
    if (a.arriva) return;
    const intero = Math.floor(a.ciclo);
    const onda = this.inOnda(c);
    s.radice.classList.toggle('onda', onda);
    s.radice.classList.toggle('batteria', !!c.livello.batteria); // si può cliccare: onda ↔ note
    if (onda) {
      // la postazione rallenta per prima quando il motore è carico: 30, 15, 8 fotogrammi al secondo
      const ora = performance.now();
      if (ora - (c.ultimaOnda ?? 0) >= [33, 66, 125][this.caricoOnde] - 4) {
        c.ultimaOnda = ora;
        disegnaLed(s.note, this.onde.get(c.livello.id), a.ciclo, 4);
      }
      s.disegno = null;
      s.firma = '';
      s.testina.style.transform = `translateX(${((a.ciclo - intero) * 100).toFixed(2)}%)`;
    } else {
      const eventi = this.strisce.get(c.livello.id);
      const ev = eventi?.[intero] ?? eventi?.[intero - 1] ?? [];
      disegnaNote(s, ev);
      muoviTestina(s, a.ciclo - intero);
    }
    // dissolvenza o uscita: al posto del dB c'è quanto manca
    const sfuma = c.livello.sfuma && a.ciclo < c.livello.sfuma.a ? c.livello.sfuma : null;
    const manca = sfuma ? sfuma.a - a.ciclo : c.livello.a !== null ? c.livello.a - a.ciclo : null;
    c.sfumaTesto = manca !== null && manca > 0;
    if (c.sfumaTesto) s.testo.textContent = `${sfuma?.verso === 'entra' ? 'entra' : 'esce'} ${manca.toFixed(1)}`;
    else if (c.misuraTesto) s.testo.textContent = c.misuraTesto;
  }
}
