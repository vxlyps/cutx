# CUTX · il CAMBIO canzone e la tappa 1 «Dal primo colpo»

30/11/2026. **Approvato** il 30/11 dopo l'ascolto del provino. Nome del cambio canzone: **CAMBIO** (sostituisce «muta», che resta solo nel nome di questo file e degli script di prova). Parte A: progetto d'insieme. Parte B: dettaglio della sola tappa 1, l'unica da costruire con questo documento. Le altre tappe avranno il loro.

## A1. Perché
CUTX suona canzoni originali scritte in codice, preparate a casa e trasformate dal vivo a vista. Prova per ogni scelta:
1. **È vero?** Il codice proiettato è la causa del suono.
2. **È suo?** Ogni cambiamento parte da un gesto di chi suona, e il suo schermo l'ha detto prima.
3. **Si suona guardando la gente?** Un gesto su un controller, senza scrivere.

Non è un CDJ col codice. Questo documento supera «usata come un CDJ» (CLAUDE.md) e l'ordine dei lavori di `docs/DIREZIONE.md` (da aggiornare quando questo è approvato).

**Filosofia:** il testo è approvato e sta nelle note fuori dal repository (`DECISIONI-30-11.md`). Si pubblica solo quando le sue righe 3 e 4 sono vere nell'app (tappe 3 e 4); fino ad allora anche il README resta com'è.

**Non obiettivi:** AI dal vivo; menù di transizioni; automatismi non avviati a mano; colori nuovi o frasi di spiegazione sullo schermo.
**Fallimento anche se «funziona»:** il live salta; il proiettore mostra una cosa e se ne sente un'altra; per cambiare canzone bisogna usare la tastiera.
**Vincoli:** pacchetti Strudel non modificati; verde solo per il live; prove con volume giù e dati a parte; progetti e file di chi suona in sola lettura.

## A2. Tappe (ognuna finisce con qualcosa che si suona)
0. **Provino del CAMBIO** (usa e getta, niente app): **fatto e promosso**, a 16 e a 32 battute.
1. **Dal primo colpo** (parte B).
2. **Drop e mani:** la salita prepara il drop; R1 lo anticipa, STOP lo trattiene; si può fare tutto a mano. Tasti bassi (provvisori): SALE, ECO, VUOTO, MEZZO, ROLL, 6 da decidere, PULISCI CH, PULISCI TUTTO. Per il tasto 6 tre proposte, da scegliere all'inizio della tappa (finché lo tieni): **FIATO** via i bassi, tornano al rilascio; **STRINGI** il filtro si chiude; **DOPPIO** velocità doppia. Il nome di ogni tasto va nel manuale. Scegliendo un canale da un controller, l'altro e il mixer a schermo lo evidenziano. Effetti X-Touch e fader del nano agganciati ai canali, tutto leggibile.
3. **Proiettore vero:** il codice preparato si scrive «a tempo» (a pezzetti sui sedicesimi, senza cursore); quello scritto a mano lettera per lettera col cursore. Prova per ogni riga: se la cancello e il suono non cambia, non si mostra. Si può modificare a mano sia ciò che suona sia ciò che è in attesa. La dissolvenza è codice vero, leggibile; il fader non si proietta. Lo spazio per scrivere da zero si chiama **NEW** e sta in CH8.
4. **Il CAMBIO** (A3). Qui si tolgono i filtri nascosti della transizione di oggi e del paracadute.
5. **Apertura** del set, una sola, scritta davanti al pubblico. Testo fantasma per esercitarsi: si spegne dalle impostazioni e resta anche nella versione pubblica.
6. **Cimice e HACK:** livelli su ⏩ ⏪ senza crescita da sola, disturba già nell'apertura; HACK in quattro passi: morsi, brandelli, zampette, nero. Senza fischio. Regole e caso, nessuna AI.

## A3. Il CAMBIO

### Approcci considerati
- **CAMBIO «a specchio»** (scelta): ogni canale che suona si trasforma nel canale uguale della canzone nuova; le scelte armate vincono. Pochi gesti. Prezzo: entra anche ciò che non è stato scelto uno per uno (si vede prima).
- **Solo l'armato:** più controllo, ma ogni canale va preparato. Non serve come modo a parte: si ottiene con OUT.
- **Ponte** (resta la batteria, poi la canzone nuova entra secca): facile e sicuro, senza trasformazione del codice. È il piano B se il provino va male.

### Gesti (decisi)
R porta una clip qualsiasi, batteria compresa, e non cambia canzone. PLAY: tocco = lancia l'armato (al rilascio); tenuto 1 s = CAMBIO verso la canzone sul CUE; durante il secondo ogni canale mostra se arriva, resta o esce, e lasciando prima non parte niente. STOP congela. «Entra tra» parte da 4.

### Durata (decisa)
**16, 32 o 64 battute.** Si sceglie prima di tenere PLAY, si vede accanto a «entra tra» e resta finché non si cambia. Le quattro mosse sono le stesse, ognuna dura un quarto del totale (4, 8, 16 cicli). A 140 BPM: circa 27 s, 55 s, 1 min 50. Si parte da 32 (decisione di Claude). La 64 non è ancora stata ascoltata: va ascoltata prima di costruirla. Con quale controllo si cambia si decide con il progetto della tappa 4.

### Regole a specchio (decise da Claude, correggibili)
1. Canale vuoto: resta vuoto, anche se la canzone nuova ha una clip per lui. Per portarla si arma.
2. Canale che suona: riceve la clip armata; senza scelta, la prima nel file per quel canale (batteria: scena «groove», o quella scelta).
3. La canzone nuova non ha niente per quel canale: il canale esce nella sua mossa.
4. Canale che suona già una clip della canzone nuova: non si tocca. Una clip di una terza canzone vale come vecchia.
5. CH8 (NEW e kit): il CAMBIO non lo tocca mai. Quello che è scritto a mano resta di chi l'ha scritto.
6. Clip senza tipo: non partecipano.
7. Serve anche «lascia com'è» per un singolo canale. Gesto e nome da decidere con il progetto della tappa 4. Una melodia tenuta può stonare con la canzone nuova.

### Le quattro mosse (L cicli l'una, con L = durata/4; G = inizio della terza)
| mossa | cosa succede |
|---|---|
| 1 sfoltisci | KEYS, LEAD, FX vecchi: `.degradeBy` .25 .5 .75 .9 (ogni valore per L/4 cicli), poi escono |
| 2 battito | batteria vecchia `.degradeBy(p)`, nuova `.undegradeBy(1−p)` |
| 3 giro | BASS e PAD: cambia solo la testa `note(…)` o `n(…).scale(…)`; suoni vecchi, note nuove, ancorate a G |
| 4 pelle | BASS e PAD interi, ancora G (non ripartono); melodie nuove con `.undegradeBy`, ancora G |

- **Un solo «uno» per la canzone nuova:** tutte le parti con note si ancorano a G; la batteria a G−L (inizio della mossa 2).
- Un BASS o PAD la cui testa non si riconosce esce alla mossa 1 ed entra alla 4.
- Le righe del CAMBIO stanno **fuori** dall'ancora (seguono il tempo del set).
- In CH1, durante la mossa 2, suonano **due batterie**: eccezione a «un canale, una clip». Mixer, volume, muto, R e il congelamento devono gestirle.
- Tempo (proposta): differenza fino all'8% = rampa dalla mossa 2; oltre = salto a G. Da ascoltare (174 → 140 è un salto del 20%).
- Congelata e ripresa: un nuovo PLAY tenuto riparte da ciò che suona. Da definire in dettaglio alla tappa 4, con le due batterie e le mezze melodie.
- STOP oggi cancella anche le scelte armate: la tappa 4 deve dire se resta così.
- Da decidere alla tappa 4: trasporto di tonalità per una clip portata con R da un'altra canzone. Una clip portata con R non deve più cambiare tempo o far partire la transizione di oggi.

### Calcolato con lo Strudel di CUTX, senza audio
Canzoni di prova di `PROJ 01` e `PROJ 03` (sola lettura) più una finta con giro diverso (Cm Eb Bb F). Script e risultati in `~/Progetti/cutx-note/spec-muta/`.
- Giro: 112 coppie basso/pad su 112 danno solo classi di nota della canzone nuova; teste riconosciute 19/19.
- Batteria, 56 coppie: 0 colpi vecchi e nuovi nello stesso istante, nessun ciclo quasi vuoto.
- Scontri a semitono (note tenute, senza code e riverberi), sulle coppie provate: dopo il GIRO la percentuale è uguale a quella della canzone nuova da sola sugli stessi canali e battute; durante la pelle è uguale o minore. Gli scontri alti (cantiere: 69%) sono scritti nella canzone. Nello sfoltisci e nel battito le note sono quelle della canzone vecchia.
- Le clip di brano 1, 2, 3 non hanno il tipo nel file: nei calcoli è assegnato in memoria. Nell'app, senza tipo, non entrano.
- **Ascoltato:** il provino a 16 e a 32 battute, promosso (quale coppia di canzoni oltre a ruggine→gatto non è confermato).
- **Non provato:** la durata 64; congelamento; canale «lascia com'è»; cambio di tempo; due batterie nello stesso canale nell'app. Le canzoni di prova hanno forme simili tra loro: serve ascolto con canzoni vere.

## B. Tappa 1: «Dal primo colpo»

### Il guasto
Il pattern di una clip non viene riportato al suo inizio quando entra: segue i cicli contati dall'accensione. Lanciata al ciclo 37, una salita `bd*<4 4 8 16>` suona 4, 8, 16, 4.

### Approcci
- **Ancora per livello, applicata sul pattern** (scelta): ogni livello ricorda il ciclo `zero`; il pattern suonato è spostato di `zero`. Strisce, note accese e riproduttore leggono lo stesso pattern.
- **Spostare l'interrogazione nel riproduttore:** ogni altro lettore del pattern dovrebbe ripetere lo spostamento, e sbaglierebbero i cambi programmati in tempo del set.
- **Un'unica origine per canzone, senza ripartenza:** le parti restano sempre allineate, ma una clip lanciata a metà del suo giro parte a metà: il guasto resta.

### Comportamento
1. **Griglia.** Con «entra tra N» il punto d'ingresso è il primo multiplo di N, contato dall'uno della frase (`ancoraFrase`), non ancora programmato. Vale per lanci, uscite, PLAY di gruppo, cambi scena e nuovo go live dal CUE.
   - **Le modifiche dal vivo non aspettano:** modifica sul posto, ⌘Z e NEW restano al ciclo dopo (o al battito, per i cambi di ritmo), come oggi. Mai sulla griglia da 4.
   - Un testo nuovo scritto a mano, entrando al ciclo dopo, ha `zero` = ultimo multiplo di 4 dall'uno: entra subito ed è in fase (decisione di Claude).
   - **Live vuoto** (all'inizio, dopo ⌘. o dopo aver tolto tutto): il lancio entra al prossimo ciclo e **lì rinasce l'uno** (decisione di Claude; oggi l'uno si fissa solo la prima volta, `inizioSet` resta com'è). L'anteprima in cuffia si riallinea. Prima del primo lancio il CUE usa l'uno della mappa del tempo.
2. **Ripartenza.** Un lancio nuovo o un cambio scena ha `zero` = punto d'ingresso.
3. **La fase non cambia** quando il livello entrante sostituisce uno **che sta suonando**, con stesso canale, stesso nome e stessa canzone (per il beat: anche stessa scena): modifica dal vivo, nuovo go live della stessa clip, ripristino con ⌘Z (lo scatto deve salvare `zero`), ritorno dal paracadute, ripristino del guardiano. Un livello in attesa, mai suonato, non passa il suo `zero`. Scena diversa, clip di un'altra canzone con lo stesso nome o lancio dopo un'uscita: ripartono.
4. **Ordine (trappola provata).** Prima gli effetti, poi l'ancora: `ancora(globali(coda(base)), zero)`.
   - Al contrario, MEZZO e DOPPIO partono dal punto sbagliato (basso `f1 f1 db2 eb2` al ciclo 37: `.late(37).slow(2)` parte da db2 con buchi).
   - Le scivolate delle manopole sono scritte in tempo del set: dentro l'ancora i loro `t0`, `t1` vanno diminuiti di `zero`, altrimenti restano ferme (provato).
   - Il cambio sul battito (`commuta`), volumi, muti e dissolvenze restano fuori, in tempo del set.
   - La base compilata resta non ancorata: così non si sposta due volte.
5. **Cose che non si ancorano:** paracadute (entra su un quarto: ancorarlo sposterebbe l'uno della battuta), livelli temporanei dei colpi (`subito`), anteprima Ableton (ha già la sua), SYNTH e DRUM.
6. **CUE.** L'anteprima di scene e clip (anche con S dal nano) si ancora all'ultimo multiplo di 4 dall'uno del live e tiene quell'ancora finché si modifica la stessa clip; cambiando clip o scena si ricalcola. Si sente subito, e per giri da 1, 2, 4 cicli la fase è quella del lancio sulla griglia da 4 (provato). Se i cursori di SYNTH o DRUM leggono la stessa anteprima, devono restare allineati.
7. **«Entra tra»** parte da 4 e dopo ogni lancio torna a 4. La luce CYCLE è sempre accesa e lampeggia quando è diverso da 4 (deciso il 30/11). I messaggi si adeguano.
8. **NEXT armato** mostra dove entrerà, con la stessa numerazione del contatore di frase già a schermo. Nessun testo nuovo.
9. **Colpo «stop · tutto»** tolto dai predefiniti. Il tasto **resta vuoto** (ha scritto STOP sopra: un tasto vuoto è il più sicuro; si rivede con i tasti bassi nella tappa 2). Gli altri tasti **non si spostano**: serve un posto vuoto in `colpi.cutx`. Approvato anche cambiare quella riga nei `colpi.cutx` già esistenti, insieme al codice: toglierla prima sposterebbe i tasti che seguono.
10. La transizione tra canzoni di oggi (sweep, cut) resta fino alla tappa 4.

### Limiti accettati e detti
- Una clip con giro più lungo di «entra tra» (nelle prove: 3 clip da 8 cicli e una oltre 16) riparte dall'inizio ma può stare a metà rispetto a un'altra clip lunga. Con le clip attuali da 1, 2, 4 non succede sulla griglia da 4. Per quelle da 8 c'è «entra tra 8».
- Con «entra tra» 1 o 2 la clip parte dall'inizio ma può cambiare accordo in un momento diverso dalle altre, e diverso da come si è sentita in cuffia.
- Il caso (`sometimesBy`, `degradeBy`, `perlin`) dentro una clip ora si conta dal suo inizio: ogni lancio comincia uguale.
- Si aspetta di più: da 1 a 4 cicli (a 140 BPM, fino a 6,9 s).

### Prove
- Test puri (`node --test`): griglia, anche subito dopo «frase da capo» e a live svuotato; una modifica non aspetta la griglia; MEZZO premuto a `zero+10` e lasciato a `zero+14` (dopo il rilascio gli eventi sono identici a quelli della clip mai toccata); il caso del ciclo 37; MEZZO, DOPPIO, INDIETRO, scivolata e cambio sul battito con ancora; quando `zero` si eredita e quando no.
- `npm run prova:parte` sulle parti tempo, brani e quelle toccate; robustezza perché cambiano i motori. Volume al 20%, master a zero, dati `CUTX-prova`.
- A orecchio: salita e drop di ruggine lanciati in un punto qualsiasi; MEZZO premuto e lasciato; modifica di un basso mentre suona; stessa clip in CUE e poi in LIVE.

### Finito quando
Salita e drop suonano come scritti da qualunque momento si lancino, nessuna modifica dal vivo sposta la fase, e CUE e LIVE coincidono nei casi detti sopra.

### Lasciato a chi costruisce
Nomi interni, dove sta il modulo puro dell'ancora, come passa `zero` fra interfaccia e motori, la sintassi del posto vuoto in `colpi.cutx`. Il codice dei motori e del tempo non si delega a Codex.
