# Ultimo stato - 28/11/2026

## Obiettivo
Rendere CUTX semplice e «incredibile» per fare un set di live coding. Valerio: il nano doveva semplificare e invece sembra tutto complesso. Per ora SOLO ragionamento, a domande, una alla volta, con calma. Niente codice.

## Decisioni prese
- Nessuna sul prodotto: strada (A pulizia / B due posti, consigliata / C foglio unico) e controller li decide Valerio.
- Le proposte su nano/X-Touch rovesciano due regole di docs/CANALI.md («l'X-Touch non sceglie mai cosa entra», «nano cosa suona, X-Touch come suona»): non darle per approvate.
- Nelle prove di questa analisi Valerio ha chiesto di NON toccare il volume del Mac, solo zittire CUTX (richiesta fatta perché guardava un film: non è una regola nuova).

## Fatto
- Documento «CUTX, la rotta» (privato): https://claude.ai/artifact/7FCcq48TX8kSWAhx1Z5aR7 : 8 mosse per dispositivo, 7 nodi, idea «una cosa in mano», schizzo schermo a 8 colonne, mappa controller, 3 strade, 22 domande.
- Misure (1440x900): 98 comandi cliccabili a palco vuoto, 111 con brano aperto.
- GO LIVE grande senza bersaglio dopo il primo invio: confermato nel codice, cue.js promuovi() mette cartaAttiva = null e pezzoBrano() risponde «scegli una clip». Non indagare di nuovo.

## Da fare
1. Valerio risponde (in chat o nella pagina). Leggere: ArtifactData list, url sopra, collezione `risposte` (q01…q22). In chat gli ho chiesto q01. Partire da q01-q03: i suoi fastidi veri contano più dell'analisi.
2. Discutere una domanda alla volta, scegliere la strada, scrivere il design (skill brainstorming), poi piano. Codice solo dopo il suo ok.
3. Più avanti: zampettio delle cimici nell'HACK e dispetti che distruggono invece di abbassare (memoria `cimice-zampettio`).
4. Restano in coda: le 10 prove a mano col nano e l'X-Touch (docs/NOVITA-6.0.md).

## File toccati
Solo .claude/ultimo.md. Nessun file dell'app.

## Provato e non funziona
- Aprire l'app per esplorarla: nessun flag di prova la lascia aperta. Funziona un avvio di servizio fuori dal repo (mute-audio, finestre trasparenti, `--chiusura=attesa` con il limite di 45 s ignorato, porta di debug 9333, stash copiato da CUTX-libretto).

## Note
- Non provati controller veri né ascolto. La scheda su CDJ e mixer DJ è senza fonte controllata; Elektron da un foglio non ufficiale.
- Il PDF «controller A5» in ~/Desktop/cutx-libretto è la v0.2 del 31/10, mappa vecchia.
- Salvataggio delle risposte nella pagina: verificato solo che l'archivio si apre ed è vuoto.
- impostazioni.json di CUTX-chiusura ripristinato; il resto di quella cartella è residuo di prova.
