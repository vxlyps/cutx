# CUTX · tappa 2a «Drop e tasti»

30/11/2026. Proposta visiva approvata per intero. La 2b (controller collegati) viene dopo.

## Drop
- Nel file: `// @scena salita · poi drop 4` = mandata la salita, `drop` entra dopo 4 cicli. Senza la riga niente è automatico.
- Il drop in arrivo si vede in NEXT di CH1 col numero. Parte dalla sua prima battuta, secco.
- **R1** (tasto `ORA`): lo anticipa alla prossima battuta. **STOP breve**: trattiene solo il drop, che resta armato in NEXT; le altre scelte restano. Senza drop in arrivo STOP fa come oggi.
- Un'altra scena mandata a mano, o l'uscita di CH1, annulla il drop automatico. Riscrivere la salita non lo sposta.
- Il drop eredita effetti e volume che la salita ha in quel momento.

Costruzione: il motore live non crea il livello in anticipo (la salita risulterebbe «in uscita» e non prenderebbe più effetti). Lo tiene sulla salita (`poi`: ciclo, messaggio, codice già compilato) e lo fa entrare mezzo ciclo prima.

## Tasti bassi
Ordine: `sale, eco, vuoto, mezzo, roll, fiato, pulisci ch, pulisci tutto`.
- **VUOTO** (bersaglio `ritmo`): finché lo tieni tacciono i canali drum e bass, subito; al rilascio tornano sull'1. A schermo e sul proiettore si vede la riga `all(x => x.gain(0)) // drum e bass`. Vale anche per chi entra in quei canali mentre è premuto.
- **FIATO**: `tutto · .hpf(300)`.
- **PULISCI CH / PULISCI TUTTO** (bersaglio `pulisci`, terzo campo `canale` o `tutto`): un tocco toglie le code; un ⌘Z solo le rimette. CH = canale in FOCUS, altrimenti il livello scelto.
- `colpi.cutx` già esistente con l'ordine vecchio: copia in `colpi.cutx.prima-tappa2`, poi riordino tenendo le righe di chi suona per sale, eco, mezzo, roll. Un ordine già cambiato a mano non si tocca.

## Prove
Test puri per file, colpi e migrazione; `prova:parte` per drop e tasti, volume gestito dalla prova.

## Passi
1. Riga `poi` e messaggio del drop (`drop.js`, test). 2. Motore: tenere, far entrare, annullare, anticipare. 3. NEXT, R1, STOP. 4. Tasti: ritmo, pulisci, file e migrazione. 5. Prova automatica, brani di prova, manuale, chiusura.
