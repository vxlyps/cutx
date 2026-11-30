# Tappa 1 «Dal primo colpo» · piano di lavoro

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (esecuzione in sessione, un compito alla volta). I passi usano le caselle (`- [ ]`).

**Goal:** una clip parte sempre dal suo inizio, su una griglia comune, qualunque sia il momento del lancio.

**Architecture:** ogni livello ricorda il ciclo `zero`; il pattern suonato è `ancora(globali(coda(base)), zero)`. Le regole (griglia, eredità di `zero`, live vuoto) stanno in un modulo puro nuovo, `src/renderer/ancora.js`; il motore le usa. `l.base` non è mai ancorata.

**Tech Stack:** `@strudel/core` 1.2.6 (`.late`), `node --test`, `npm run prova:parte`.

**Spec:** `docs/superpowers/specs/2026-11-30-muta-e-tappa-1-design.md`, parte B. Va letta insieme a questo piano.

## Global Constraints

- Codice scritto da Claude, **non** da Codex (motori e tempo).
- Pacchetti Strudel non modificati. Verde solo per il live. Parole dell'interfaccia in `src/renderer/testi/it.json`, nessun testo nuovo oltre a quelli approvati.
- Prima di ogni prova che avvia l'app: volume salvato, `osascript -e 'set volume output volume 20'`, master del live a zero, dati `CUTX-prova`; alla fine volume rimesso, anche se la prova fallisce.
- Un commit per compito, messaggio in italiano. A fine passo: push, `.claude/ultimo.md` e fermata.
- **I compiti 2, 3, 4 e 6 sono un passo solo**, in quest'ordine: una sola fermata, push solo dopo il 6. Prima di allora `main` suonerebbe peggio di oggi: con «entra tra» ancora a 1 le clip lunghe si sfaserebbero tra loro, e finché il CUE non si ancora, in cuffia si sentirebbe una fase diversa da quella del live. Il compito 5 (solo schermo) viene dopo, da solo.
- Fuori da questa tappa: sweep/cut restano; paracadute, livelli temporanei (`subito`), anteprima Ableton, SYNTH e DRUM non si ancorano.

## Review Focus

1. Lancio rimpiazzato mentre aspetta (B in attesa, poi di nuovo B): `zero` viene dal livello che suona, mai da quello in attesa. → compito 1.
2. OUT sullo stesso confine del rilancio: la clip riparte. → compito 1.
3. Live con solo il riser o il «sale»: conta come vuoto; il temporaneo non sposta l'uno. → compito 1.
4. PLAY a live vuoto con tutti i pezzi in errore: l'uno non si sposta. → compito 2.
5. `colpi.cutx` modificato a mano o con a capo Windows: si cambia solo la riga predefinita esatta. → compito 7.

## Decisioni di Valerio (30/11)

1. **× della card** (e ⇧⌘⌫): resta «a fine ciclo».
2. **NEXT armato:** `→ 9`, senza parole.
3. **Riga sotto il CUE:** forma a) con meno parole: `basso → 9` (stesso segno del NEXT; vale anche per «insieme al cambio di scena»). Beat: `BEAT · drop → 9`.
4. **«stop torna»:** resta com'è (non era una domanda).
5. **CYCLE del nano:** 4 → 8 → 1 → 2 → 4. **Luce sempre accesa; lampeggia quando il valore non è 4.**
6. **Restano in fase:** il rilancio di una clip mentre esce in sfumata, e il rilancio di A mentre un'altra clip dello stesso CH aspetta di prenderne il posto.

**Regola per tutti i testi della tappa:** interfaccia chiara e corta. Anche i testi di aiuto: una frase breve.

## Scostamento dalla spec

La spec dice «lo scatto di ⌘Z deve salvare `zero`». Nel codice di oggi ⌘Z non rimette mai da solo un livello nel live: un livello tolto torna nel CUE (`app.js:608`), una modifica torna nell'editor (`app.js:1985`). Se la si riapplica mentre il livello suona, `zero` si eredita dal livello; se è già uscito, riparte (regola «lancio dopo un'uscita»). Quindi **nessuno scatto da cambiare**.

---

### Compito 1: le regole, in un modulo puro

**Files:** Create `src/renderer/ancora.js`, `test/ancora.test.js`.

**Interfaces (Produces):** un livello è `{ id, ch, nome, provenienza, beat, da, a, zero }`.
- `confineGriglia(prossimo, n, uno) → number`: primo `uno + k·n ≥ prossimo` (`n ≥ 1`).
- `ultimoSullaFrase(ciclo, uno, passo = 4) → number`: ultimo `uno + k·passo ≤ ciclo`.
- `liveVuoto(livelli, confine) → boolean`: nessun livello con `provenienza !== 'controller'` e `a > confine`.
- `stessaClip(nuovo, vecchio) → boolean`: uguali `ch`, `nome`, `provenienza` (che porta canzone e scena).
- `zeroDi(nuovo, livelli, da, { inFrase, uno }) → number`: se un livello con `stessaClip`, `vecchio.da < da` e `vecchio.a > da` esiste, il suo `zero`; altrimenti `ultimoSullaFrase(da, uno)` se `inFrase`, se no `da`. **Correzione (compito 1):** vale come "suona a `da`" anche chi ha `a ≤ da` ma è in `scambiati` di un livello in attesa (`da` ≥ nuovo `da`) dello stesso CH; senza, rimpiazzo e OUT sullo stesso confine sono uguali. Il motore passa quindi i suoi livelli veri.
- `ancora(pattern, zero) → pattern`: `zero ? pattern.late(zero) : pattern`.
- `spostaScivolate(scivolate, zero) → scivolate`: copia con `t0`, `t1` diminuiti di `zero`; l'originale non cambia (resta in tempo del set).
- `faseDi(zero, uno) → number` e `zeroDaFase(fase, uno) → number`: `fase = (((zero − uno) % 64) + 64) % 64`; `zeroDaFase = uno − ((64 − fase) % 64)` (mai dopo l'uno).

- [ ] **Passo 0:** creare `test/strudel.js`. In `node --test` Strudel non si carica da solo (`@kabelsalat/web` risolve il file sbagliato; nessun test oggi lo importa). Provato il 30/11, funziona: `registerHooks` di `node:module` che manda `@kabelsalat/web` a `node_modules/@kabelsalat/web/dist/index.mjs`, poi `await import` di `@strudel/core` e `@strudel/mini` (percorsi `dist/index.mjs`), esportati come `core` e `mini`. L'avviso «cannot use window» è normale.
- [ ] **Passo 1: i test**, con pattern veri (da `test/strudel.js`):
  - `griglia`: `confineGriglia(37,4,0)=40`, `(40,4,0)=40`, `(37,1,0)=37`, `(37,4,35)=39` (dopo «frase da capo»), `(3,8,35)=3`.
  - `ciclo 37`: `ancora(mini('<4 8 16 32>'), 40)` nei cicli 40–43 dà `4,8,16,32`; senza ancora, dal 37, no.
  - `MEZZO, DOPPIO, INDIETRO`: con `base = mini('<f1 db2 ab1 eb2>')` e `zero = 37`, `ancora(base.slow(2), 37)` nei cicli 37–44 = eventi di `base.slow(2)` nei cicli 0–7 spostati di 37; stesso schema per `.fast(2)` e `.rev()`.
  - `MEZZO premuto a zero+10 e lasciato a zero+14`: con `commuta` (da `coda.js`), gli eventi dal ciclo zero+14 sono identici a quelli di `ancora(base, zero)`.
  - `cambio sul battito`: `commuta(ancora(a, z), ancora(b, z), z + 2.25)` cambia esattamente a `z + 2.25`, in tempo del set.
  - `scivolata`: con `spostaScivolate`, il numero letto al ciclo del set `t0+1` è a metà fra `da` e `a` per una scivolata lunga 2; l'oggetto passato non è modificato.
  - `eredità`: stessa clip che suona → stesso `zero`; scena diversa, altra canzone con stesso nome, altro CH, uscita a `a ≤ da` → `da`; livello solo in attesa (`vecchio.da ≥ da`) → non passa niente; B in attesa che sostituisce se stesso mentre A=stessa clip suona → `zero` di A; `inFrase` con `da=39, uno=0` → 36, e con un livello che suona vince l'eredità.
  - `live vuoto`: lista vuota, solo uscite entro il confine, solo `provenienza: 'controller'` → vero; un livello in attesa o che esce dopo il confine → falso.
  - `fase`: `zeroDaFase(faseDi(40, 0), 100)` = 100 − 24; `faseDi(z, u)` uguale prima e dopo il giro.
- [ ] **Passo 2:** `node --test test/ancora.test.js` → FALLISCE (modulo mancante).
- [ ] **Passo 3:** scrivere `src/renderer/ancora.js` (nessun import di Strudel: si prova anche fuori dal browser).
- [ ] **Passo 4:** `node --test test/ancora.test.js` → PASS.
- [ ] **Passo 5:** commit «Tappa 1: le regole di griglia e ancora, con i test».

### Compito 2: il motore live

**Files:** Modify `src/renderer/motore.js` (`nuovoLivello`, `metteCoda`, `confineTra`, `applicaEntra`, `riprendiDalParacadute`, `descrivi`), `src/main/prova.js` (parte nuova `zero`, aggiunta anche a `scripts/giro-lungo.mjs` se elenca le parti).

**Interfaces:** Consumes tutto il compito 1. Produces: `descrivi(l).zero: number`; il messaggio `entra` accetta `inFrase: boolean` e `fase: number | undefined`.

- [ ] **Passo 1: la prova `zero`** (modello: `provaColpi`, `prova.js:2919`, con `cutxRegistro`; note con `.gain(.0001)`):
  - `salita lanciata in un punto qualsiasi`: clip `note("<c3 d3 e3 f3>")` con `cicli: 4` → `(da − ancoraFrase) % 4 === 0` e le note nei cicli da..da+3 sono c3 d3 e3 f3.
  - `modifica sul posto`: stesso nome e provenienza, `cicli: 1` → entra al ciclo dopo, `zero` invariato, la nota di ogni ciclo continua la sequenza.
  - `testo nuovo a mano`: `inFrase: true` → entra al ciclo dopo, `zero` multiplo di 4 dall'uno.
  - `coda`: `.slow(2)` aggiunta e tolta → dopo il rilascio le note sono quelle previste da `zero`.
  - `live vuoto`: dopo `ferma`, un lancio con `cicli: 4` entra al prossimo ciclo e `ancoraFrase === da`; `inizioSet` invariato.
  - `PLAY tutto in errore a live vuoto`: `ancoraFrase` invariata.
  - `solo un temporaneo`: con il riser acceso il lancio rinasce l'uno.
  - `paracadute e ritorno`: stesso `zero`, stessa `coda`, e le note non raddoppiano lo spostamento.
  - `B in attesa rilanciato`: A suona, B (stessa clip) lanciata sul confine e poi rilanciata → stesso `zero` di A.
  - `OUT e rilancio sullo stesso confine`: `zero === da`.
- [ ] **Passo 2:** `npm run prova:parte -- zero` → FALLISCE.
- [ ] **Passo 3: modifiche.**
  - `nuovoLivello`: campo `zero: 0`. `l.base` resta il pattern compilato.
  - `metteCoda`: scivolate passate a `applicaCoda` tramite `spostaScivolate(l.scivolate, l.zero)`; `ancora(r.pattern, l.zero)` **dopo** coda e righe globali e **prima** di `commuta`.
  - `confineTra(cicli)` = `confineGriglia(rip.prossimoConfine(), Math.max(1, cicli), ancoraFrase)`. Vale così per lanci, `togli` e `gruppo`.
  - Live vuoto: se non è `subito` e `liveVuoto(livelli, rip.prossimoConfine())`, il confine del lancio è `rip.prossimoConfine()`. `gruppo` calcola `da` con la stessa regola. In `applicaEntra`, prima di aggiungere il livello e solo se non è `subito`: se vuoto, `ancoraFrase = da` e `pubblicaMappa()`. `iniziaSet` e `inizioSet` restano.
  - `applicaEntra`: `l.zero = subito ? 0 : Number.isFinite(fase) ? zeroDaFase(fase, ancoraFrase) : zeroDi(l, livelli, da, { inFrase, uno: ancoraFrase })`, calcolato dopo l'eventuale nuovo uno e **prima** del ciclo che cambia `vecchio.a` (lì dentro `annullaIngresso` azzera `scambiati`, e un rimpiazzo diventerebbe uguale a un OUT); poi `l.pattern = ancora(l.base, l.zero)` e `metteCoda(l)` se ci sono coda o globali.
  - `riprendiDalParacadute`: il livello ricreato copia `base`, `coda`, `inizio`, `zero`, `beat`, `ch`, `drum`, poi `metteCoda`. (Oggi mette in `base` il pattern già con la coda e perde la coda: con l'ancora si sposterebbe due volte.) Il paracadute stesso resta con `zero = 0`.
  - Guardiano `rip.suErroreSorgente`: riusa l'oggetto vecchio, `zero` resta. Nessuna modifica.
  - `descrivi`: aggiunge `zero`.
- [ ] **Passo 4:** `node --test test/tempo-unico.test.js test/ancora.test.js` e `npm run prova:parte -- zero,tempo,coda,livelli,dissolvenze` → nessun fallito. Poi `npm run prova:parte -- robustezza,guardiano`.
- [ ] **Passo 5:** commit «Tappa 1: nel live ogni clip parte dal suo inizio, sulla griglia».

### Compito 3: chi legge il tempo da fuori

**Files:** Modify `src/renderer/evidenzia.js`, `src/renderer/pila.js:494` (note accese nelle card del LIVE), `src/renderer/uscita.js:366`, `src/renderer/sfondo.js:64`, `src/cimice/aggancio.js:16`, `src/renderer/app.js` (invio delle modifiche a mano, circa riga 1970; `aggiornaIstantanea`, `ripristinaLive`). Test in `src/main/prova.js`, parte `zero`.

**Interfaces:** Consumes `descrivi(l).zero`, `inFrase`, `fase`, `faseDi`, `ancora`. Produces: `patternDi(codice, zero = 0)` (già ancorato), `attivi(codice, ciclo, zero = 0)`. Questi quattro lettori rivalutano il codice e lo interrogano al ciclo del set: senza `zero` accendono le note sbagliate.

- [ ] **Passo 1: prove:** `proiettore e card`: con `zero ≠ 0` mod 4 (si usa `fase: 1`), la nota accesa nel codice dell'uscita **e nella card del LIVE** è quella che suona in quel ciclo. `live rinato`: dopo il crash del live, due livelli con fasi diverse tornano con la stessa differenza di fase.
- [ ] **Passo 2:** `npm run prova:parte -- zero` → FALLISCE sulle due nuove.
- [ ] **Passo 3:** `patternDi` applica `ancora`; `pila.js`, `uscita.js` (verificare che `zero` passi nei dati di ogni blocco), `sfondo.js` (anche nella chiave della sua memoria degli eventi) e `aggancio.js` passano `l.zero`. La modifica sul posto e NEW mandano `inFrase: true`. L'istantanea salva `fase: faseDi(l.zero, mappa.ancoraFrase)`; il ripristino la rimanda. Le strisce vengono da `l.pattern` nel motore: già ancorate. La griglia a 16 passi di `evidenzia.js` non ha chiamanti.
- [ ] **Passo 4:** `npm run prova:parte -- zero,uscita,solidita,striscia,cimice` → nessun fallito.
- [ ] **Passo 5:** commit «Tappa 1: proiettore e ripristino seguono l'ancora».

### Compito 4: «entra tra» parte da 4

**Files:** Modify `src/renderer/canali.js:153`, `src/renderer/app.js` (`entraTra`, `entraTraUsato`, `scegliEntraTra`, `cosaParte`, `cycle` del nano, `cycle: entraTra > 1`), `src/renderer/index.html:129-132`, `src/renderer/testi/it.json` (`entra-1/2/4/8`, `cue.entraTra*`, riga 99 e 159), le frasi «a fine ciclo» scritte nel codice per mosse che ora seguono la griglia (`app.js:756`, `cue.js:623` e `:1060`, `set-vista.js:218`, `impostazioni-controller.js:209`; quelle toccate passano in `it.json`; la × delle card resta com'è), `test/canali.test.js:253`, `src/main/prova.js` (righe 572-576, 972, 5843-5849 e le attese che presumono 1).

- [ ] **Passo 1:** aggiornare il test: `s.entraTra` parte da 4; `piuEntraTra` percorre 1·2·4·8 senza girare. In `prova.js`: «dopo il go live torna a 4».
- [ ] **Passo 2:** `node --test test/canali.test.js test/nano.test.js` → FALLISCE.
- [ ] **Passo 3:** una costante `ENTRA_TRA_BASE = 4` esportata da `canali.js`, usata ovunque oggi c'è 1 come valore di riposo. CYCLE del nano gira 4 → 8 → 1 → 2 → 4; luce sempre accesa, lampeggiante se `entraTra !== 4` (in `nano.js` riusare il lampeggio che c'è già; questo supera «luce accesa quando è diverso da 4» della spec; aggiornare `test/nano.test.js`); classe ambra `entra-dopo` se `!== 4`; l'avviso compare quando si cambia. La riga sotto il CUE diventa `{cosa} → {numero}` (decisione 3), senza «parte:», con il confine calcolato da `confineGriglia` sulla mappa (live vuoto: il prossimo ciclo). Testi di aiuto: «Entra sulla griglia da N.»
- [ ] **Passo 4:** `node --test test/*.test.js`; `npm run prova:parte -- brani,entrata,beat,passaggio,colpi,controller,cue-controller,annulla,set`. Dove una prova presume il lancio al ciclo dopo, sceglie 1 prima del go live; i controlli non si allentano. In caso di guasti sparsi: build fresca e `ps` prima di giudicare.
- [ ] **Passo 5:** commit «Tappa 1: «entra tra» parte da 4». Niente push: si passa al compito 6.

### Compito 5: NEXT armato mostra dove entrerà

**Files:** Modify `src/renderer/tempo.js`, `src/renderer/app.js` (`aggiornaCanali`), `src/renderer/griglia.js` (`conti`), `test/tempo.test.js`.

**Interfaces:** Produces in `tempo.js`: `numeroDiFrase(ciclo, uno, lunghezza) → 1..lunghezza`; `fraseDi` la chiama, così il contatore a schermo e NEXT usano la stessa formula. `griglia.aggiorna(vista, ciclo, dove)` con `dove: number | null`.

- [ ] **Passo 1:** test: `numeroDiFrase(40, 0, 16) = 9`, `(35, 35, 16) = 1`.
- [ ] **Passo 2:** `node --test test/tempo.test.js` → FALLISCE.
- [ ] **Passo 3:** `dove` = numero di frase del confine del prossimo lancio (a live vuoto 1). In `.ch-conto`: se c'è un'attesa resta il testo di oggi; se il CH è `armato` mostra `→ {dove}`; altrimenti vuoto. `armato` va aggiunto ai dati che `conti` legge (c'è già in `vista`). Colore: quello di `.ch-conto`, mai verde.
- [ ] **Passo 4:** test PASS; foto della postazione (`--foto`, dati a parte) e controllo a occhio della riga del CH armato.
- [ ] **Passo 5:** commit «Tappa 1: NEXT armato dice su quale numero entra».

### Compito 6: il CUE si ancora come il live

**Files:** Modify `src/renderer/motore.js` (`valuta`, ramo cuffia; arrivo di `mappa`; `stato`), `src/renderer/app.js` (`provaPezzo`, `evidenziaCuffia`). Test in `prova.js`, parte `zero`.

**Interfaces:** `valuta` accetta nell'etichetta `ancora: true`; `stato().zero: number` per la cuffia.

- [ ] **Passo 1: prove:** `anteprima ancorata`: scena in cuffia al ciclo qualsiasi → `zero` = `ultimoSullaFrase(ciclo, uno)`. `si tiene`: stessa clip modificata → `zero` uguale anche passati più di 4 cicli. `si ricalcola`: altra clip o scena. `CUE = LIVE`: giro da 4 sentito in cuffia e poi lanciato con 4 → stessa nota nello stesso punto della frase. `uno nuovo`: live svuotato e rilanciato → la cuffia si riallinea. `SYNTH`: resta `zero = 0`.
- [ ] **Passo 2:** `npm run prova:parte -- zero` → FALLISCE.
- [ ] **Passo 3:** nel ramo cuffia, con `etichetta.ancora`: chiave = `nome` + `provenienza`; chiave uguale alla precedente → stesso `zero`, altrimenti `ultimoSullaFrase(cicloAl(adesso), mappaLive?.ancoraFrase ?? 0)`; `rip.pattern = ancora(c.pattern, zero)`. Alla `mappa` con `ancoraFrase` diversa: ricalcolare `zero` e rimettere il pattern (tenere il compilato). Senza `ancora`: `zero = 0`. Solo `provaPezzo` manda `ancora: true` (card, ⌘↵, kit, S del nano); il ripristino della cuffia rinata riusa la stessa etichetta. `evidenziaCuffia` usa `ciclo - (cuffia.stato.zero ?? 0)`.
- [ ] **Passo 4:** `npm run prova:parte -- zero,cuffia,cue-vista,synth,drum` → nessun fallito.
- [ ] **Passo 5:** commit «Tappa 1: in cuffia la clip è in fase come nel live», push dei compiti 2, 3, 4, 6, `ultimo.md`, fermata. Poi il compito 5.

### Compito 7: via «stop · tutto», il tasto resta vuoto

**Files:** Modify `src/renderer/colpi.js`, `src/main/stash.js:206-222`, `src/renderer/impostazioni-controller.js:152`, `test/colpi.test.js`, `test/controller.test.js:530-650`, `src/main/prova.js:2945`.

**Interfaces:** Produces `aggiornaColpi(testo) → string`. Sintassi del posto vuoto: una riga con solo `-`; `leggiColpi` mette `null` in `colpi`, senza errore.

- [ ] **Passo 1: test:**
  - predefiniti: nomi `['roll','spezza','mezzo','doppio','indietro',null,'sale','eco']`, nessun errore; `colpi[6]` è `sale`.
  - `aggiornaColpi('a · beat · .rev()\nstop · tutto · .gain(0)\nb · beat · .rev()')` mette `-` al posto della riga e non tocca le altre; con `\r\n` funziona e tiene gli a capo; `stop · tutto · .gain(.1)`, `// stop · tutto · .gain(0)` e una seconda chiamata lasciano il testo uguale.
  - i test dello stop in `controller.test.js` caricano la riga `stop` scritta apposta; in più: tasto 6 con posto vuoto non manda nessun `globale`.
- [ ] **Passo 2:** `node --test test/colpi.test.js test/controller.test.js` → FALLISCE.
- [ ] **Passo 3:** riga predefinita sostituita da `-`, commento in testa che spiega il `-`. `stash.leggiColpi`: se `aggiornaColpi` cambia il testo, riscrive il file con `scrivi-sicuro.js`; se la scrittura non riesce, restituisce comunque il testo aggiornato. Le impostazioni saltano i `null` tenendo il numero del tasto degli altri. Cercare con `grep -n 'colpi\b'` altri lettori della lista che non reggono `null`.
- [ ] **Passo 4:** `node --test test/*.test.js`; `npm run prova:parte -- colpi` → nessun fallito.
- [ ] **Passo 5:** commit «Tappa 1: il colpo stop non c'è più, il suo tasto resta vuoto».

### Compito 8: chiusura della tappa

- [ ] `node --test test/*.test.js` e `npm run prova:parte -- zero,tempo,brani,entrata,livelli,coda,colpi,beat,passaggio,dissolvenze,uscita,cuffia,robustezza` → nessun fallito.
- [ ] Revisione del diff intero contro la parte B della spec e i «Limiti accettati».
- [ ] CLAUDE.md (Stato), `.claude/ultimo.md`, commit, push, **fermata**. Prova a orecchio per Valerio:
  1. Salita e drop di ruggine lanciati in un punto qualsiasi: suonano come scritti.
  2. MEZZO premuto e lasciato: il beat torna in fase.
  3. Modifica di un basso mentre suona: non salta.
  4. La stessa clip in CUE e poi in LIVE: coincide.
  5. Tasto 6 dell'X-Touch: non fa niente.

---

## Decisioni prese costruendo (30/11)

Tra parentesi cosa costa se la scelta è sbagliata. La revisione finale l'ha fatta chi ha scritto il codice (nessun revisore a parte).

- Registro tenuto a mano e lavoro su `main` (niente).
- `zeroDi`: eredita anche da chi esce solo perché un livello in attesa lo rimpiazza (`scambiati`), e dal rilancio durante la sfumata. Confermate da Valerio (la clip riparte o resta in fase quando non deve).
- Lo stato del live espone `ancoraFrase` e `inizioSet`, che servono alle prove; `giro-lungo.mjs` non si tocca (niente).
- La cimice (dispetti) usa `patternDi` senza `zero`: controlla solo che la riga compili (niente sul suono).
- `numeroDiFrase` anticipato dal compito 5 (niente).
- Card del BEAT in arrivo: `«nome» → 9` e `→ 9` (due righe in `it.json`).
- Il paragrafo dei tasti in `impostazioni-controller.js` resta nel codice: era già tutto lì, in HTML (da spostare quando si riscrive la pagina).
- La cuffia tiene la fase della stessa clip anche dopo uno stop; un ascolto senza ancora (SYNTH, DRUM, browser, Ableton) la azzera (la clip riascoltata parte in un altro punto della frase).
- Prove adattate a «entra tra» 4, senza allentare i controlli: aiuto `dopoIlGiro` per avere un'uscita lontana; `synth` aspetta che il livello suoni; `onda` sceglie 1 prima del secondo go live; `serata` controlla tutto il giro di CYCLE (4→8→1→2→4).

**Rimandato (minore):** annullando un lancio fatto a live vuoto, l'uno resta spostato.
