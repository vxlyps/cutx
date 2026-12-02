// La griglia dei CANALI: una riga per CH nel LIVE (nome, cosa suona, NEXT tra le alternative del brano, GO / OUT / MUTE, fader).
// Non decide niente: legge la foto dello stato (StatoCanali.vista()) e manda intenzioni ad `azioni`. Si ridisegna solo se la foto cambia.
const crea = (tag, classe, testo) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined) e.textContent = testo;
  return e;
};

const NOMI_LUCE = { spenta: '', accesa: 'acceso', lenta: 'lenta', veloce: 'veloce' };

export class Griglia {
  // azioni: { scegli(ch, k), premiR(ch), tieniR(ch), cuffia(ch), cuffiaSu(ch), mute(ch), fader(ch, v) }
  constructor(contenitore, azioni) {
    this.el = contenitore;
    this.azioni = azioni;
    this.firma = '';
    this.righe = [];
    this.focus = null; // il CH «in mano» (FOCUS), o null
  }

  // vista = StatoCanali.vista(); ciclo = il ciclo di adesso (per il conto alla rovescia)
  // `dove`: il numero della frase su cui entrerebbe adesso un lancio (lo dice chi conosce il tempo del live), o null.
  aggiorna(vista, ciclo, dove = null, focus = null, effetti = [], cambio = null) {
    this.effetti = effetti;
    this.cambio = cambio; // durante il CAMBIO ogni canale dice se arriva, resta o esce
    this.ciclo = ciclo;
    this.dove = dove;
    this.focus = focus;
    const firma = JSON.stringify(vista.map((v) => [v.nome, v.tipi, v.alternative.map((a) => a.id), v.suona?.id, v.next?.id, v.attesa?.tipo, v.attesa?.alt?.id, v.azioneR, v.inCuffia, v.mute, v.vecchia, v.avvisi, v.luci, effetti[v.indice] ?? [], cambio?.[v.indice] ?? '']));
    const trascino = this.el.contains(document.activeElement) && document.activeElement.type === 'range';
    if (firma !== this.firma && !trascino) {
      this.firma = firma; // se sto muovendo un fader il ridisegno aspetta: non gli tolgo il fader di mano
      this.disegna(vista);
    }
    this.conti(vista);
  }

  // Il conto alla rovescia cambia a ogni ciclo, non ridisegna la riga.
  conti(vista) {
    vista.forEach((v, i) => {
      const r = this.righe[i];
      if (!r) return;
      r.riga.classList.toggle('in-mano', this.focus === i);
      const resta = v.attesa?.da !== undefined && this.ciclo !== null ? Math.max(0, Math.ceil(v.attesa.da - this.ciclo)) : null;
      if (document.activeElement !== r.fader) (r.fader.value = String(v.fader.valore), r.fader.style.setProperty('--p', `${v.fader.valore * 100}%`)); // lo slider segue la mano (o il valore vero, se non c'è un fader fisico)
      // il fader fisico non è agganciato: i suoi messaggi non contano; la tacca dice dove portarlo (il valore vero)
      const sganciato = v.fader.letto && !v.fader.agganciato;
      r.fader.classList.toggle('non-letto', !v.fader.letto);
      r.fader.classList.toggle('sganciato', sganciato);
      r.tacca.hidden = !sganciato;
      r.tacca.style.bottom = `${v.fader.vero * 100}%`; // il fader è verticale: la tacca sale dal basso
      r.fader.title = sganciato ? 'fader non agganciato: portalo sulla tacca' : '';
      const nelCambio = this.cambio?.[i];
      r.conto.textContent = nelCambio && nelCambio !== 'vuoto' ? nelCambio : v.attesa ? `${v.attesa.tipo === 'go' ? 'entra' : 'esce'}${resta !== null ? ` tra ${resta}` : '…'}` : v.armato && this.dove !== null ? `→ ${this.dove}` : '';
    });
  }

  disegna(vista) {
    this.righe = [];
    const sposta = this.el.scrollTop;
    this.el.replaceChildren(
      ...vista.map((v) => {
        let mezzoEff;
        const riga = crea('div', 'ch-riga');
        riga.classList.toggle('suona', !!v.suona);
        riga.classList.toggle('vecchia', v.vecchia);
        const testa = crea('div', 'ch-testa');
        const tipi = v.tipi.filter((t) => t.toLowerCase() !== String(v.nome).toLowerCase()).join(' · '); // il tipo che è già il nome non si ripete
        testa.append(crea('span', 'ch-nome', `${v.indice + 1} ${v.nome}`), crea('span', 'lbl ch-n', tipi)); // la riga dei tipi c'è sempre (anche vuota): così tutte le colonne hanno le righe alla stessa altezza
        testa.title = 'clic: il canale va in FOCUS (le manopole dell\'X-Touch lavorano su di lui)';
        testa.onclick = () => this.azioni.inMano?.(v.indice);
        const ora = crea('div', 'ch-ora');
        const stato = crea('span', 'lbl ch-stato', v.suona ? 'SUONA' : 'VUOTO');
        const suona = crea('span', 'ch-suona', v.suona ? v.suona.nome : '');
        const conto = crea('span', 'lbl ch-conto');
        ora.append(stato, suona, conto);
        if (v.vecchia) ora.append(crea('span', 'lbl ch-vecchia', 'vecchia'));
        for (const a of v.avvisi) ora.append(crea('span', 'ch-avviso', a));
        if (v.inCuffia) ora.append(crea('span', 'lbl ch-in-cuffia', 'IN CUFFIA'));
        const alt = crea('div', 'ch-alt');
        alt.append(crea('span', 'lbl ch-next', 'NEXT'));
        // il primo chip è OUT, come la prima zona della manopola: stessi indici
        [{ id: 'OUT', tipo: 'out', nome: 'OUT' }, ...v.alternative].forEach((a, k) => {
          const b = crea('button', 'key ch-chip', a.nome);
          b.classList.toggle('next', v.next?.id === a.id);
          b.classList.toggle('in-onda', v.suona?.id === a.id);
          b.title = a.tipo === 'scena' ? 'scena del beat' : a.tipo === 'out' ? 'il CH esce' : '';
          b.onclick = () => this.azioni.scegli(v.indice, k);
          b.ondblclick = () => this.azioni.premiR(v.indice);
          alt.append(b);
        });
        if (!v.alternative.length) alt.append(crea('span', 'lbl ch-vuoto', 'niente nel brano'));
        const eff = crea('pre', 'ch-effetti', (this.effetti?.[v.indice] ?? []).join('\n'));
        eff.hidden = !eff.textContent;
        mezzoEff = eff;
        const tasti = crea('div', 'ch-tasti');
        // R: un tasto solo, la parola dice cosa fa adesso (GO / OUT / ANNULLA); tenuto 1 s esce subito
        const go = crea('button', `key ch-go ${NOMI_LUCE[v.luci.r]}`, v.azioneR || '—');
        go.title = v.azioneR ? 'R · esegue NEXT · tenuto 1 s: esce subito' : 'R · niente da fare';
        let timer = null;
        let lungo = false;
        go.onpointerdown = () => {
          lungo = false;
          timer = setTimeout(() => ((lungo = true), this.azioni.tieniR(v.indice)), 1000);
        };
        go.onpointerup = () => {
          clearTimeout(timer);
          if (!lungo) this.azioni.premiR(v.indice);
        };
        go.onpointerleave = () => clearTimeout(timer);
        const cue = crea('button', `key ch-cue ${NOMI_LUCE[v.luci.s]}`, 'CUE');
        cue.title = 'S · tieni premuto per ascoltare in cuffia la clip in NEXT';
        // tieni il clic = senti, lasci = smette (anche se il puntatore esce dal tasto: lo tengo agganciato)
        cue.onpointerdown = (e) => {
          if (e.button !== 0) return;
          cue.setPointerCapture?.(e.pointerId);
          this.azioni.cuffia(v.indice);
        };
        const lascia = () => this.azioni.cuffiaSu(v.indice);
        cue.onpointerup = lascia;
        cue.onpointercancel = lascia;
        const mute = crea('button', `key ch-mute ${NOMI_LUCE[v.luci.m]}`, 'M');
        mute.onclick = () => this.azioni.mute(v.indice);
        tasti.append(go, cue, mute);
        const fader = crea('input', 'ch-fader');
        fader.type = 'range';
        fader.min = '0';
        fader.max = '1';
        fader.step = '0.01';
        fader.value = String(v.fader.valore);
        fader.style.setProperty('--p', `${v.fader.valore * 100}%`);
        fader.oninput = () => {
          fader.style.setProperty('--p', `${Number(fader.value) * 100}%`);
          this.azioni.fader(v.indice, Number(fader.value));
        };
        const tacca = crea('span', 'ch-tacca');
        tacca.hidden = true;
        const cassetta = crea('div', 'ch-fader-box');
        cassetta.append(fader, tacca);
        const mezzo = crea('div', 'ch-mezzo');
        mezzo.append(ora, alt, mezzoEff);
        riga.append(testa, mezzo, cassetta, tasti);
        this.righe[v.indice] = { conto, fader, tacca, riga };
        return riga;
      }),
    );
    this.el.scrollTop = sposta;
  }
}
