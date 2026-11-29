# Ultimo stato - 30/11/2026 (nuova disposizione nei mockup)

## Obiettivo
Semplificare CUTX senza stravolgerlo. Prima si decide sulla pagina «CUTX, la rotta» (https://claude.ai/artifact/7FCcq48TX8kSWAhx1Z5aR7), poi si progetta. Nessun codice dell'app finora.

## Decisioni prese (da Valerio)
- Stile di adesso, niente colori nuovi nei canali, niente frasi che spiegano a schermo.
- Proiettore: niente «drum, keys», solo codice, SEMPRE tutto dentro lo schermo; TECNOLOGIA CANAGLIA accesa.
- Niente comandi cicciotti. Canali 1 DRUM, 2 KEYS… (c2: sì).
- Lo spazio del CUE è la sua priorità: deve vedere tutto dal nanoKONTROL senza mouse.

## Fatto
- Versione 14: CUE a tutta altezza, mixer solo sotto LIVE, sinistra chiudibile, vista «Compongo» (mixer a striscia), volume a barra sul bordo destro, 35 cicli/min + 140 BPM piccolo, proiettore come LIVE. Controllati a occhio.
- Proposta mia, non confermata: niente ridimensionamento a trascinamento.

## Da fare
1. Chiedergli la larghezza del CUE: nelle viste live è rimasto circa 432px (lo spazio della sinistra chiusa è andato a LIVE e mixer; in Compongo è 520). CUE più largo = canali circa 10px più stretti, effetti al limite.
2. Disegnare un CUE pieno (beat lungo, clip aperta di 10+ righe, tutte le scene) e controllare che non serva scorrere. Non ancora fatto. Mancano anche gli 8 canali pieni di effetti (mixer e proiettore).
3. Leggere commenti e `dubbi`: aperti `0901dd69` (disposizione) e `a7cddb35` (togliere i BPM?). Risposte solo c1 e c2, 17 mancanti. Le vecchie `risposte` non si toccano.
4. Poi: skill brainstorming, documento di progetto della tappa 1, suo ok, writing-plans. Niente codice prima.
- Da chiedere: numeri come nell'app o stencil? Via i nomi delle clip dal proiettore?
- Più avanti: cambio brano, libretto PDF, errore del fantasma da riprodurre.
- La pagina dice ancora «tre colonne» in «Già deciso da te»: da aggiornare al prossimo publish.

## File
Fuori dal repo: ~/Progetti/cutx-note/mockup-rotta/ (`node gen.mjs <cartella assoluta>`, poi sips in img/*.jpg; per pubblicare copiare nello scratchpad e passare `url`, senza `capabilities`).

## Provato e non funziona
Font stencil «simile», schizzo a riquadri con didascalie, ambra nei canali, avviso «TUTTO» nella barra in alto (esce dallo schermo).
