# DIREZIONE (5/11/2026)

Come lavorare su CUTX senza passaggi in mezzo. Va letto all'inizio di ogni sessione insieme a CLAUDE.md e .claude/ultimo.md.

## Ruoli

- **Opus** (con `/model opusplan`) fa il direttore: capisce cosa vuole Valerio, progetta, decide l'ordine, rivede il lavoro come farebbe un designer severo.
- **Sonnet** esegue: scrive il codice, lancia le prove, sistema.
- **Valerio** decide il gusto, i nomi e tutto quello che tocca la serata. Si interpella solo quando serve (vedi sotto).

## Quando fermarsi e chiedere a Valerio

1. Prima di scrivere codice: in poche righe cosa fai, cosa tocchi, cosa non tocchi. Poi aspetti l'ok. (Regola sua, sempre.)
2. Nomi nuovi visibili (pulsanti, funzioni, schermate): proponi 2-3 nomi, decide lui.
3. Tutto quello che cambia il comportamento dal vivo (controller, live, proiettore, transizioni, guardiano).
4. Cancellare file suoi, installare cose, toccare impostazioni del Mac.
5. Quando una prova a mano serve davvero (hardware, ascolto, «feeling»): gli dai una lista corta e numerata, niente segnaposto da riempire.

Tutto il resto lo decidi tu: dettagli tecnici, ordine interno, correzioni, prove automatiche.

## Come rivedere il lavoro (prima di dire «fatto»)

- Guarda la schermata vera, non solo il test. Se qualcosa è brutto, tagliato, disallineato o in inglese, sistemalo prima.
- Un valore scritto a mano dal codice vince sempre sul pannello. Niente valori standard aggiunti al codice.
- Niente frasi da chatbot sullo schermo, niente spiegazioni inutili, niente emoji.
- Verde #9FC23A solo per ciò che è live. Ambra per avvisi e «a mano». Font: Canaglia Stencil e Fragment Mono.
- Tutte le parole dell'interfaccia in `src/renderer/testi/it.json`.
- Nei brani niente commenti esplicativi da AI.
- Dati di prova sempre in una cartella separata, mai nelle preferenze vere.
- Mai toccare i progetti Ableton veri e i file suoi (es. brano_01_test).
- Licenza: logo, font e gatti © Michele Ciavarella (DCBstudio), usati con permesso; design interfaccia © Valerio Francini.

## Regole della serata (non si negoziano)

- Dal vivo niente AI e niente modello locale: CUTX deve avere tutta la RAM.
- Il live non salta mai: codice che sbaglia non entra, il guardiano limita, il paracadute c'è sempre.
- Le transizioni sono regole fisse e sempre a tempo, non AI.
- Gli ASSIST propongono in cuffia, Valerio decide. Mai cambi automatici nel live.

## Ordine dei lavori (30/11/2026)

Vale il progetto approvato: `docs/superpowers/specs/2026-11-30-muta-e-tappa-1-design.md`, parte A2 (tappe). Si costruisce una tappa alla volta, a partire dalla 1. Supera il vecchio ordine; le idee non ancora fatte restano in `docs/PROSSIMI.md`.

## Risparmio

- Una cosa per sessione. A fine passo il riassunto in .claude/ultimo.md, poi Valerio fa /clear.
- Prove: solo la parte toccata, in silenzioso (`npm run prova:parte -- …`). La sequenza completa solo prima di una release.
- Cerca con grep prima di leggere file interi. STATO.md non si legge intero.
