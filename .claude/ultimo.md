# Ultimo stato - 29/11/2026

## Obiettivo
Rendere CUTX semplice e «incredibile» per un set di live coding. Ora: Valerio prova un set di 20 minuti, registra, e finisce di rispondere alle domande. Ancora nessun codice dell'app.

## Decisioni prese
- Nessuna sul prodotto. Le risposte di Valerio: memoria `rotta-risposte` (copia esatta fuori dal repo, in ~/Progetti/cutx-note; il repo è pubblico, non metterle qui).
- Le proposte sui controller rovesciano due regole di docs/CANALI.md: decide lui.

## Fatto
- 4 brani nuovi a 140 BPM in ~/Progetti/cutx-stash-test/PROJ/PROJ 03 (ruggine viva, gatto elettrico, cantiere notturno, zampe di ferro) con set.cutx. PROJ 01 e 02 intatti.
- Pagina https://claude.ai/artifact/7FCcq48TX8kSWAhx1Z5aR7 : sezione «La prova dei 20 minuti» (istruzioni, scaletta, quaderno dei momenti). Database: `risposte` (q01…q22), `momenti`, `prova/generale`. 14 risposte verificate identiche dopo la pubblicazione.
- Cartella ~/Desktop/cutx-prova-20 per il video.

## Controlli
- Strudel senza audio: 56 pezzi (apertura, scene, clip), 0 errori.
- Dentro CUTX muta: solo i 13 pezzi di ruggine viva (tutti suonano, 0 errori), PRIMA di alzare melodie e tappeti. Altri 3 brani e volumi nuovi non provati in app. Niente ascoltato.

## Da fare
1. Valerio registra. Poi: leggere ArtifactData `momenti`, `prova`, `risposte`; `analizza-prova ultimo ~/Desktop/cutx-prova-20/<file>` (serve A002 per la voce); unire con le risposte.
2. Mancano le risposte q01, q02, q03, q06, q07, q14, q21, q22.
3. Se dà l'ok: aggiungere «mi impallo», «non riesco» a PAROLE in strumenti/analizza-prova-lib.mjs.
4. Più avanti: zampettio delle cimici nell'HACK (memoria `cimice-zampettio`); le 10 prove a mano (docs/NOVITA-6.0.md).

## Provato e non funziona
- Il video non si carica nella pagina (limite 20 MB).
- Il mio script di prova ripristinava impostazioni.json di CUTX-chiusura (che punta allo stash VERO) dopo il primo giro: 3 lanci muti hanno aperto lo stash vero. Cambiato solo stash.json (stesso contenuto). Un lancio di prova deve verificare nel log quale stash ha aperto, prima di premere qualsiasi cosa.
- Il rilancio dell'app è stato bloccato dal controllo permessi (auto mode): non aggirarlo, chiedere a Valerio.

## Note
- 29/11: Valerio conferma 140 BPM. Fatto su sua richiesta: copie a 140 dei 9 brani di PROJ 01 dentro PROJ 03/libreria (fuori dal set), originali intatti (sha verificati). Strudel offline: stesso esito degli originali (unico avviso: apertura di 01.cutx senza note, c'era già). mayia (da 86) e x1 (da 60) hanno audio a fette: cambiano molto. Non provate in app. Pagina e cartella video aperte. Per la prova va bene CUTX.command (dev; i suoi suoni Strudel stanno su A002) o la CUTX installata: stesso stash, `analizza-prova ultimo` cerca in tutte le cartelle CUTX*/prove.
- Il paracadute non cambia il tempo (lanciaParacadute non chiama cambiaTempo): il setcpm(170/4) nel suo stash.json non sposta il set.
- Consiglio BPM dato: 140 per il set nuovo, un tempo solo per serata; decide lui.
- SEGNA su controller: solo tasti X-Touch (tutti occupati in MANI); usare la tastiera. ◀◀ ▶▶ del nano non sono collegati.
