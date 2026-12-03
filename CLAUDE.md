# CUTX · contesto operativo

App per Mac di live coding musicale basata su Strudel: canzoni originali scritte in codice, preparate a casa e trasformate dal vivo a vista. Progetto di Valerio (vxlyps), poi regalato alla community. Si chiamava DANEEL. Repo: https://github.com/vxlyps/cutx (pubblico, `main`). Roadmap e criteri: `docs/PIANO.md`. **Fase 1 fatta, in verifica di Valerio (decisioni in `docs/FASE-1.md`). Fase 2 (importare progetti Ableton): piano in `docs/ableton/ESTENSIONE-ABLETON.md`, prototipo Python di riferimento `docs/ableton/als2cutx.py`; da leggere prima di toccare la fase 2.** Grafica: `design/DESIGN.md` e le tavole in `design/riferimenti/`.

## Regole di lavoro
- **Come si lavora (ruoli, quando fermarsi, ordine dei lavori): `docs/DIREZIONE.md`. Da leggere a inizio sessione, insieme a `.claude/ultimo.md`.**
- Italiano, diretto, conciso. Niente linguaggio corporate.
- Codice dell'app: prima spiego cosa voglio fare, aspetto l'ok, poi scrivo.
- Soluzione più semplice che funziona. Niente over-engineering, niente dipendenze inutili.
- Si lavora per fasi. Ogni fase finisce con qualcosa che si può suonare. A fine fase: mi fermo, dico cosa provare e come, aspetto. Mai saltare le fermate.
- Dentro una fase si va un passo alla volta: a fine passo commit, push, dico cosa provare e mi fermo.
- Azioni fisiche o di sistema (cavi, Impostazioni macOS, Configurazione MIDI Audio): passaggi numerati, uno per volta.
- Commit piccoli, messaggi in italiano. Push ogni volta che un passo funziona.
- Non fidarsi della memoria su Strudel/Electron/Web Audio: leggere `node_modules`, docs ufficiali, sorgente https://codeberg.org/uzu/strudel.
- Se un'idea è cattiva o impossibile, dirlo subito con un'alternativa.
- Stash di prova: `~/Progetti/cutx-stash-test` (fuori dal repo).
- **Volume giù SEMPRE prima di lanciare l'app in prova** (regola di Valerio, 15/11/2026): qualsiasi lancio che accende i motori (prove, `--foto`, `--foto-proj`, `--schermate`, `--sfondo`, ogni flag) parte solo dopo aver abbassato il volume del Mac. Nessuna eccezione, nemmeno per una foto.
- **Mai prove a volume pieno.** Prima di ogni prova che può suonare: leggo il volume del Mac e lo salvo, lo abbasso al 20% (`osascript -e 'set volume output volume 20'`) e azzero il master del live. A fine prova rimetto il volume com'era (anche se la prova fallisce) e lo dico.
- **Prove, foto e script di screenshot girano SEMPRE con una cartella dati separata** (`CUTX-prova`, `CUTX-chiusura`), mai con le preferenze vere di Valerio (`~/Library/Application Support/CUTX`). Ogni nuovo flag di prova (`--prova`, `--foto`, `--schermate`, `--sfondo`, `--chiusura`, …) va in `PER_PROVE` in `main.js`. Prima di lanciare uno script nuovo, controllare che quel flag ci sia.

## Cosa non fare
- Niente suoni, stem o video personali nel repo (`.gitignore` li blocca, tranne `esempi/`). Neppure i progetti Ableton veri di Valerio (`.als`): i test usano piccoli `.als` creati apposta.
- Niente AI o servizi online nel cuore.
- Niente tracciamenti, analytics, account.
- Niente fork di Strudel; pacchetti npm ufficiali non modificati. Se serve cambiarne il comportamento, prima se ne parla.

## Concetto
Postazione a tre colonne: **browser** a sinistra (suoni, libreria, help), **CUE** al centro (provo in cuffia, a tempo col live), **LIVE** a destra (pila di livelli, casse + proiezione). Gesto: carico/scrivo → sento in cuffia → mando live, entra a tempo scritto a macchina → tolgo con un tasto o sfumo. Proiettore: solo codice live enorme sopra Hydra. Dettagli in `docs/FASE-1.md`.

## Decisioni
- **Stash** (si chiamava valigetta; SSD esterno, CUTX si scarica vuoto e ricorda l'ultimo):
  ```
  STASH/
    stash.json    nome set, versione formato, preferenze del set (BPM, uscite, offset cuffia)
    suoni/        sottocartelle → suoni Strudel automatici
    libreria/     brani `.cutx` (testo semplice, sezioni `// @sezione`) e pezzi
    video/        materiale per Hydra
    estensioni/   estensioni e pacchi del set
  ```
  Un vecchio `daneel.json` viene rinominato in `stash.json`. Le preferenze della macchina (uscite, scorciatoie, interruttori) stanno nei dati dell'app.
- **Dati dell'app** in `~/Library/Application Support/CUTX`, log in `~/Library/Logs/CUTX`. Al primo avvio impostazioni e log di DANEEL vengono spostati lì.
- **Cuore piccolo + estensioni.** Cuore: stash, libreria, cuffia, live, proiezione. Punti di aggancio stabili: pannello, comando/scorciatoia, tipo di pezzo in libreria, uscita/ingresso. L'AI è un'estensione, mai nel cuore.
- **Pacchi** = cartella con `cutx-pack.json` (nome, autore, versione, tipo, contenuto); stessa forma delle estensioni; si installano trascinandoli nello stash.
- **Verde marcio = live.** Solo ciò che suona live è verde.
- **Tutto offline.** Internet solo per l'estensione AI.

## Tecnica
- **Electron** (serve Chromium: `AudioContext.setSinkId()` e Web MIDI). Sicurezza: `contextIsolation` on, `nodeIntegration` off, disco solo via preload (`window.cutx`).
- Pacchetti: `@strudel/core`, `mini`, `transpiler`, `webaudio`, `codemirror`; poi `midi`, `hydra`, `draw`, `soundfonts`.
- **Electron 44** (Chromium 152), verificato: `setSinkId`, nomi delle uscite e Web MIDI funzionano, ma solo in contesto sicuro (app servita da `cutx://`, mai `data:`). Permesso MIDI in Electron = `midiSysex`.
- **Solo Apple Silicon (arm64).** Niente Intel, niente build universali.
- **Tre processi (fase 1, passo 2).** Controllo (interfaccia), **live** e **cuffia**: i due motori sono la stessa pagina nascosta (`motore.html?ruolo=live|cuffia`), ognuno col suo AudioContext e superdough (superdough tiene un solo AudioContext per pagina). Ogni motore valuta il codice da solo: il `repl` di Strudel lo compila e basta, a suonarlo a tempo è il nostro `Riproduttore` (giro ogni 50 ms, anticipo 100 ms), non il Cyclist. Canali diretti tra tutte e tre le finestre (MessageChannelMain), rifatti a ogni (ri)caricamento.
- **Il live comanda il tempo**: pubblica alla cuffia la mappa del tempo (ciclo, epoca, cps) ogni secondo e a ogni cambio; la cuffia la porta nel suo contesto con `Orologio` (`getOutputTimestamp()`) e calcola da sola gli eventi. `setcpm` e `cps` cambiano il tempo solo nel live. La cuffia ha già il codice live e un parametro `mix` (fermo a 0) per il futuro mix cuffia/live.
- I motori leggono stash, suoni, uscite e offset da soli (preload `cutx.stash()`, avviso `stash-cambiato`), non dall'interfaccia.
- **Guardiano** nel processo principale: interfaccia crashata → ricaricata, riprende dai motori cosa suona; cuffia bloccata o crashata → riavviata, l'interfaccia le ridà il codice; il live non si tocca mai.
- **`npm run prova`** (`--prova=robustezza` o `--prova=brani` per una parte sola; gira con dati a parte in `CUTX-prova`): prova automatica di robustezza (blocca/crasha interfaccia e cuffia, cambio tempo, codice sbagliato). Una **sentinella** in ogni motore ascolta il segnale digitale in uscita e conta i click programmati che escono davvero e in orario. Log in `~/Library/Application Support/CUTX/log/prova-*.log`. Da rifare a ogni modifica dei motori.
- **Misuratore di sfasamento**: stima software continua (schermo + log) e prova vera ad anello col cavo nell'ingresso della MiniFuse (misurata dal motore live). Regolazione manuale `offsetCuffiaMs` in `stash.json`. In fase 1 va nelle impostazioni, sezione audio.
- **Piano B (pronto, non attivo)**: dispositivo aggregato macOS, un solo AudioContext multicanale (live 1-2, cuffia 3-4, Strudel lo sa già fare con `channels`).
- Volume/sfumata per livello: moltiplica la `velocity` di ogni evento (superdough: gain *= velocity). Semplice e senza API interne; limite: una nota lunga già partita non sfuma a metà.
- Campioni caricati al primo uso (lazy), in cuffia e in live. Stem da Ableton in **WAV**.
- Suoni dallo stash via protocollo `cutx://app/stash/...`, che serve solo file dentro lo stash. Ogni sottocartella di `suoni/` diventa un suono (come `@strudel/sampler`).
- **Suoni base** (bd, sd, hh…) offline: vanno nello stash. Prima di metterli in un pacco pubblico, controllare la licenza di ogni banca.
- **Estensioni** = codice che gira nell'app: installarle vuol dire fidarsi dell'autore. Avviso chiaro nella documentazione. `cutx.cuffia` lettura/scrittura, `cutx.live` solo lettura.
- Finestre: controllo sul monitor piccolo (schermo principale); in fase 3 proiezione a schermo intero sul proiettore (secondo schermo).
- Fase 4: terza uscita (dongle USB) per sync PO-33: impulso breve sul canale sinistro, 2 per quarto (SY2).
- Fase 5: `.dmg` solo arm64, **senza firma Apple**, costruito da GitHub Actions (runner macOS) e pubblicato nelle Release per chi lo scarica. Tipo di file `.cutx` registrato su macOS, icona del gatto, apertura con doppio clic.

## Grafica
- Riferimento: `design/DESIGN.md` alla lettera, tavole approvate in `design/riferimenti/`. Canaglia Stencil per wordmark e titoli, Fragment Mono per il resto, font inclusi come file locali.
- Wordmark CUTX: file in `design/risorse/logo/`, nell'interfaccia `cutx_bianco`.
- Icona: gatto seduto su fondo `#050604`, in `risorse/icona/` (`cutx.svg`, `cutx.png` per il Dock, `cutx.icns`).
- Logo, font, gatti e design dell'interfaccia sono fuori dall'AGPL: `design/LICENSE`, `risorse/icona/LICENSE`.
- Postazione (passo 3): `index.html` + `stile.css` con i colori di DESIGN.md come variabili CSS. Fragment Mono in `src/renderer/public/font/` (con `OFL.txt`); Canaglia Stencil, logo e gatti presi direttamente da `design/risorse/` (Vite li include nella build), mai copiati in `src/`. Gatto e insegna in `gatto.js`; l'insegna tiene il suo posto anche spenta, così la barra non salta.
- Provvisori fino al passo 9: le impostazioni (⌘,) sono un pannello sopra la postazione con uscite, test di sfasamento e robustezza della fase 0. Tasti di passi futuri (brano, entra tra, hydra, proiettore) ci sono ma disattivati, con il passo nel suggerimento.
- `electron . --foto=file.png`: foto della postazione (e `file-impostazioni.png`), per confrontarla con le tavole.
- Lanciatore: `strumenti/CUTX.command` (copia sulla Scrivania, doppio clic). Una sola istanza dell'app alla volta.

## Hardware
Mac mini M4, per sviluppare **e per le serate**. Setup da serata: Mac mini, cuffie nel jack frontale (= cuffia), MiniFuse 1 alle casse (= live), un monitor piccolo per me (controllo), proiettore come secondo schermo. Arturia MiniFuse 1 (la sua uscita cuffie copia le casse: NON è il preascolto), PO-33 K.O., Akai APC mini mk2, Ableton Live per gli stem.

## Delega a Codex (plugin `codex@openai-codex`, login ChatGPT)
Io (Claude) sono il capo progetto: decido architettura, approccio, priorità. Codex esegue e basta. Scopo: risparmiare i miei token facendo scrivere a Codex il grosso del codice, **senza peggiorare la qualità**. Le sue istruzioni stanno in `AGENTS.md` (corto, tenerlo corto).
- **Metodo**: `codex exec` da Bash, **mai** il subagent `codex:codex-rescue` (costava ~22.500 token miei a delega). Si scrive il brief in un file nel scratchpad e si lancia, con tutto l'output lungo su file e solo l'ultimo messaggio di Codex a schermo:
  ```
  codex exec -s workspace-write -C . --ephemeral -o $S/ultimo-codex.txt - < $S/brief.md > $S/codex.log 2>&1
  ```
  Poi leggo solo `$S/ultimo-codex.txt` (3 righe), `git status` e `git diff`. Il `codex.log` non si legge, salvo errori. `$S` = scratchpad. Verificato il 7/11/2026 (47 s per un brief minuscolo). Se serve una seconda correzione sulla stessa sessione: stesso comando con un nuovo brief (senza `--ephemeral` e con `resume --last` solo se serve il contesto).
- **Regola automatica (uso Codex da solo, senza chiedere)** quando sono vere TUTTE queste: (1) lavoro da circa 100+ righe di codice o test, nuovo o ripetitivo; (2) isolato: file nuovi o pochi file, interfaccia chiara che so scrivere nel brief; (3) si prova con test puri, senza audio; (4) non è tra i divieti sotto; (5) sono sicuro che il brief basta, cioè non resta nessuna decisione di design. Se anche una sola è dubbia, scrivo io. Sotto le ~100 righe scrivo io: il brief costa quanto il codice. Mai motori audio, tempo, guardiano, sicurezza, né decisioni di design.
- **Con la regola di Valerio**: prima spiego il piano e aspetto l'ok come sempre; la delega a Codex è solo il modo di eseguire il piano approvato, non serve un secondo ok. A fine passo dico in una riga «scritto da Codex» o «scritto da me perché …».
- **Brief preciso**: file da toccare, comportamento atteso, vincoli, criteri di «finito», test da lanciare. Lavora nel ramo corrente; si annulla con `git restore`.
- **Prima di delegare**: commit git, così ogni modifica si annulla.
- **Quando Codex finisce**: controllo solo il diff, lancio il test del pezzo, verifico il brief. Qualità prima del risparmio: se il diff non mi convince, non passa.
- **Se non va**: rimando con correzioni precise, al massimo 2 volte. Poi sistemo io o rollback.
- **Divieti per Codex**: cambiare architettura, aggiungere dipendenze, toccare file fuori dal brief, refactoring non richiesti, commit/push, prove audio (`npm run prova`).
- **Se Codex finisce i crediti o non risponde**: continuo da solo e avviso Valerio.
- Valerio fa il merge. Io non faccio merge di rami di Codex senza il suo ok.

## Risparmio (regole di lavoro con Claude)
- **File grandi** (`prova.js` 5500 righe, `it.json`, `docs/STATO.md`, `synth-*.js`): prima `grep -n`, poi leggo solo le righe che servono (`sed -n` / Read con offset e limit). Mai un file intero "per vedere".
- **Prove**: mentre lavoro lancio solo la prova del pezzo che tocco, in silenzio: `npm run prova:parte -- synth` (più parti: `synth,tempo`). Stampa solo i fallimenti e il conteggio, e il volume del Mac lo gestisce lui (al massimo 20%, poi torna com'era): un comando solo, niente da avvolgere.
- **Quante volte**: il rosso e il verde di un compito solo con la sua parte; le altre parti toccate tutte insieme, una volta sola, a fine passo. Ogni giro da molte parti dura 5-9 minuti: si lancia in sottofondo con l'output su file e intanto si prepara il passo dopo (senza ricompilare).
- **Guasti già noti** (c'erano a `4de889f`, 30/11): `passaggio` 7 (il tempo resta 140), `controller` 1 (il cutoff del fader, un evento a 800), `sfoglia` 1 (il kit dello stash di prova è vuoto). Nei giri con molte parti insieme possono ballare per l'ordine (da sole passano): `ableton`, `strumento`, `serata` (click della sentinella, menu del canale), `dissolvenze`/`scrittura`. Non si ricontrollano a ogni giro. Per un guasto nuovo: prima rilancio la sua parte da sola, poi la confronto con il commit di partenza in un worktree.
- **«entra tra» parte da 4**: una prova che aspetta un go live deve aspettare che il livello **suoni** (`da <= ciclo`), non che compaia. Test puri: `node --test test/<file>.test.js`. La sequenza completa (`npm run prova`, `npm test`) solo prima di una release o se Valerio la chiede.
- **Fine passo**: commit, push e 5 righe: cosa ho fatto, cosa resta, cosa provare. Poi mi fermo: Valerio fa `/clear` e riparte da lì.
- Lo storico fase per fase sta in `docs/STATO.md`: non si carica, si cerca con grep.

## Stato (riassunto; il dettaglio è in `docs/STATO.md`)
- **V7 (7.0.1), pronta da provare con le mani (02/12/2026, `docs/NOVITA-7.0.md`, piano in `docs/superpowers/plans/2026-12-02-verso-la-v7.md`):** postazione nuova (pannello a linguetta, codice sopra, mixer sotto), NEW in CH8, clip armata modificabile, proiettore «a tempo» + dissolvenza leggibile + righe inutili nascoste, il CAMBIO (PLAY tenuto 1 s; `src/renderer/cambio.js`, esecutore in `app.js`; da ascoltare), cimice a livelli (⌥⌘← →) e HACK in quattro passi con le zampette. Prove: `npx electron . --prova=PARTI --silenzioso` (le finestre di prova sono nascoste: `SENZA_FUOCO` in `main.js`). Da pubblicare solo dopo il via di Valerio.
- Ultima release pubblicata: **0.5.1-beta.3** «CUTX_05_1_3» (`docs/NOVITA-5.1.3.md`): tasti del Mac e REC nel DRUM, synth al volo, → CUE come scena del beat, più la CIMICE sul proiettore (beta.1, `docs/CIMICE.md`). **Una sola linea: `main`.** Lavori in parallelo = `git worktree` (cartella a parte, ramo suo), mai due sessioni nella stessa cartella. L'arpeggio incompleto sta nel ramo `arpeggio-wip` (non in `main`).
- **Schermate per il libretto**: `npm run libretto` (`--libretto=<cartella>`, codice in `src/main/libretto*.js`) rifà le 29 schermate della 0.6 in `~/Desktop/cutx-libretto/schermate-0.6/` con dati `CUTX-libretto` e uno stash pulito creato a ogni giro; `CUTX_LIBRETTO_SOLO=01,07` ne rifà solo alcune. Alla prossima versione: rilanciare, aggiornare `elenco.md`.
- **Libretto** (manuale di Valerio, fuori dal repo in `~/Desktop/cutx-libretto/`): come si lavora, comandi e mappa capitoli in `docs/LIBRETTO.md`. Una modifica all'interfaccia → `da-rifare.py` dice quali pagine toccare.
- MOVIOLA (scatola nera delle prove, SEGNA, `analizza-prova`): come si usa in `docs/MOVIOLA.md`.
- Fatti: postazione a tre colonne, CUE e LIVE a livelli, brani `.cutx`, stash, Ableton, proiettore, controller X-Touch (LIVE e SYNTH), SYNTH con pianoroll (selezione, matita, passi, velocity, griglie, scale, codice incollato). Specifica del SYNTH: `docs/SYNTH.md`.
- **Tappa 1 «Dal primo colpo» fatta (30/11), da provare a orecchio:** una clip parte dal suo inizio, sulla griglia, in live e in cuffia; «entra tra» parte da 4; NEXT armato dice su quale numero entra; il tasto 6 è vuoto. Le regole stanno in `src/renderer/ancora.js`: chi chiede a un pattern cosa suona in un ciclo del set deve passare lo `zero` del livello.
- **Tappa 2a «Drop e tasti» fatta (30/11), da provare a orecchio:** `// @scena salita · poi drop 4` (R anticipa, STOP trattiene); tasti bassi SALE ECO VUOTO MEZZO ROLL FIATO PULISCI CH PULISCI TUTTO. Il motore tiene il drop sulla salita (`l.poi`, `drop.js`) e lo fa entrare mezzo ciclo prima. Segue la 2b «controller collegati».
- **Ordine dei lavori (approvato il 30/11/2026):** le tappe in `docs/superpowers/specs/2026-11-30-muta-e-tappa-1-design.md`; si parte dalla sola tappa 1 «Dal primo colpo». Il cambio canzone si chiama CAMBIO. Le idee rimaste in `docs/PROSSIMI.md` vengono dopo.
- Limiti noti: il pianoroll non legge ritmi euclidei e `?`. Cosa c'è davvero nel SYNTH (arpeggio, MOD con due LFO, …) lo dicono il codice e `docs/SYNTH.md`, non una lista a memoria; la modalità MC dell'X-Touch sull'app impacchettata non è stata verificata.
- **Guasti sparsi delle prove** (Spazio, ⌘Z, go live alla prima esecuzione dopo una build): causa non trovata. Prima di giudicare una prova: `vite build` fresca e `ps` per processi CUTX di prova rimasti accesi (chiudere solo i miei).
