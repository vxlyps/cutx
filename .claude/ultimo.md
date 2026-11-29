# Ultimo stato - 30/11/2026 (nuova disposizione nei mockup)

## Obiettivo
Semplificare CUTX senza stravolgerlo. Prima si decide sulla pagina «CUTX, la rotta» (https://claude.ai/artifact/7FCcq48TX8kSWAhx1Z5aR7), poi si progetta. Nessun codice dell'app finora.

## Decisioni prese (da Valerio)
- Stile di adesso, niente colori nuovi nei canali, niente frasi che spiegano a schermo.
- Proiettore: niente «drum, keys», solo codice, SEMPRE tutto dentro lo schermo; TECNOLOGIA CANAGLIA accesa.
- Niente comandi cicciotti. Canali 1 DRUM, 2 KEYS… (c2: sì).
- Lo spazio del CUE è la sua priorità: deve vedere tutto dal nanoKONTROL senza mouse.

## Fatto
- Versione 15 (contorno verde intero al posto della fascetta; il canale in mano resta bianco). Dalla 14: CUE a tutta altezza, mixer solo sotto LIVE, sinistra chiudibile, vista «Compongo» (mixer a striscia), volume a barra sul bordo destro, 35 cicli/min + 140 BPM piccolo, proiettore come LIVE. Controllati a occhio.
- Proposta mia, non confermata: niente ridimensionamento a trascinamento.

## Da fare
1. Valerio ha risposto a TUTTE le 19 domande (ArtifactData `dubbi`, 30/11): rileggerle per intero, anche i testi. Chiede un ragionamento approfondito, un altro giro di domande e la struttura definitiva (n12: confermarlo con lui in chat).
2. Da pensare con proposta seria: cosa resta nei canali dopo il cambio brano (n06); apertura come brano a sé a inizio set (n09, n11); drop a mano e semiautomatico (n13); quali colpi (n14: conosce solo sale ed eco); transizione quando arriva roba di un altro brano, ma poter anche mescolare due brani (n05).
3. Possibile bug da riprodurre per primo (skill systematic-debugging), n02: clip, melodie e drop andati in live partono a metà e non dall'inizio. Non ancora verificato.
4. Richieste chiare: nessun tasto X-Touch che ferma tutto per sbaglio; effetti «su tutto» (layer B) togliibili in un secondo (n04); BPM e cicli/min modificabili tutti e due, con le parole di Strudel (c6); STOP del nano ferma anche la cuffia (n08); cimice che cambia davvero il codice, glitch forti ai livelli alti (n10); NEXT resta (n07); priorità: capire cosa suona e come modificarlo/toglierlo (n01).
5. Mockup: larghezza CUE (ora circa 432px, in Compongo 520); CUE pieno senza scorrere; 8 canali pieni di effetti (mixer e proiettore).
6. Commenti aperti: `0901dd69` (disposizione), `a7cddb35` (c6 risponde: restano tutti e due, si può chiudere), `28f06552` (contorno verde fatto in versione 15, attesa parere).
7. Poi: documento di progetto della tappa 1, suo ok, writing-plans. Niente codice prima.

## File
Fuori dal repo: ~/Progetti/cutx-note/mockup-rotta/ (`node gen.mjs <cartella assoluta>`, poi sips in img/*.jpg; per pubblicare copiare nello scratchpad e passare `url`, senza `capabilities`).

## Provato e non funziona
Font stencil «simile», schizzo a riquadri con didascalie, ambra nei canali, avviso «TUTTO» nella barra in alto (esce dallo schermo).
