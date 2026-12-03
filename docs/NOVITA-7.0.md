# CUTX 7.0.1 «V7»: la postazione nuova, il CAMBIO, il proiettore vero, la cimice a livelli (dentro: il LIVE a canali, il nano e l'X-Touch MANI)

Volume basso (20%). La pagina da stampare con le mappe dei controller è `docs/CANALI.md`.

## La V7 in breve
1. **Postazione nuova.** Il pannello di sinistra si chiude in una linguetta (modo «suono»: il mixer è grande) o si apre (modo «compongo»: il mixer diventa una striscia). Sopra a destra «▾ mixer» alterna. Il codice dei livelli sta sopra, gli 8 canali sotto, ognuno una colonna con nome, cosa suona, NEXT, GO/OUT, CUE, M e il **volume come barra sul bordo destro** (piena = 100%). Canale che suona = contorno verde; canale in mano = contorno bianco. Gli **effetti** del canale sono scritti nella colonna. Via i numeri dalle clip e le frasi di spiegazione. Le foto di confronto: `npm run libretto`.
2. **NEW** (CH8): il vecchio «jam». Scrivi da zero, **R8** o ⌘↵ lo fa entrare al ciclo dopo. Un errore non entra.
3. **Clip armata modificabile** (3b): se cambi a mano il testo di una clip già armata ma non ancora entrata, entra la versione nuova nello stesso momento; un testo sbagliato lascia quella di prima.
4. **Proiettore vero** (3c–3e): il codice preparato compare «a tempo» (pezzetti sui sedicesimi, senza cursore, finisce sul battere); il cursore resta per ciò che scrivi tu. La dissolvenza si legge come una riga (`.gain(line(0, 1).slow(4))`) solo mentre dura. Le righe che non cambiano il suono (`.gain(1)`, `.room(0)`…) non si mostrano.
5. **Il CAMBIO** (tappa 4): da una canzone all'altra in 16, 32 o 64 battute, in quattro mosse (sfoltisci, battito, giro, pelle). **PLAY tenuto 1 s** (o il tasto «cambio» tenuto, durata col tasto accanto) verso la canzone sul CUE. Ogni canale dice «arriva», «resta» o «esce». **STOP** (o un nuovo CAMBIO) lo ferma. Tempo: fino all'8% di differenza rampa, oltre salto sull'uno nuovo. CH8 non si tocca. **Da ascoltare** con canzoni vere.
6. **Cimice a livelli** (tappa 6): livello 1–5 deciso da te con **⌥⌘←** e **⌥⌘→** (⏪ ⏩); niente cresce da solo; i dispetti sono accesi di serie e agiscono anche sull'apertura. **HACK in quattro passi**: morsi, brandelli, zampette, nero. Nel silenzio del finale si sentono le **zampette** (rumore sparso a volume basso). I dispetti dell'HACK distruggono e abbassano meno il volume.
7. **Apertura:** il testo fantasma si spegne anche dalle impostazioni (sezione «apertura»).

## Il resto, già nella beta 0.6
1. **8 canali fissi** nel LIVE: CH1 DRUM (drum e beat), CH2 KEYS (keys, arp), CH3 BASS (bass), CH4 LEAD (lead), CH5 PAD (pad), CH6 PERC (perc), CH7 FX (fx), CH8 FREE (stray, scratch, jam, kit: qui le clip si impilano). «CH2 KEYS» è scritto ovunque. La mappa è una sola per tutti i PROJ (`canali.json` nello stash). I nomi si cambiano dalle impostazioni, a live fermo.
2. **Il nano (korg nanoKONTROL2) è la regia**: la manopola sceglie cosa entra (NEXT, a sinistra OUT), **R** lo manda, **PLAY** manda tutto quello che è armato sullo stesso ciclo, **STOP** annulla tutto ciò che non è ancora successo (attese e scelte armate); **STOP tenuto 1,5 s = paracadute** (il gatto si riempie). **S tenuto** = cuffia sul NEXT. **M** = muto. **Fader** = volume del canale. TRACK ◀ ▶ = brano prima/dopo nel PROSSIMO (se ha modifiche non salvate avvisa: ripremi entro 2 s). SET = linguetta del CUE. MARKER = scena del beat. CYCLE = «entra tra» 1→2→4→8. REC = REC del SYNTH.
3. **Un volume solo per canale**: fader del nano, slider della griglia e slider della card sono la stessa cosa (con «CHn» sotto lo slider). La cuffia suona clip × canale e segue il fader; M non la zittisce.
4. **X-Touch MANI** (solo vista LIVE, dopo che il nano è stato visto): tasti in alto 1–8 = FOCUS sul canale; manopole 1 SWEEP (a sinistra passa-basso, a destra passa-alto; il filtro scritto nella clip fa da limite), 2 risonanza, 3 eco, 4 riverbero, 5 velocità, 6 sporco, 7 altezza, 8 volume generale. Layer B = le stesse manopole su tutto. Spinta = la riga esce. La clip che entra nel canale eredita le righe. L'X-Touch non sceglie mai cosa entra.
5. **SYNTH sull'X-Touch**: nuovo gruppo **MOD** (tasto 6, due pagine: un LFO l'una).

## Cosa è cambiato rispetto alla beta 4
- **Una clip senza tipo non entra più live da sola**: sta in «DA ASSEGNARE» (gruppo ambra in cima al CUE). Dal go live (o ⇧⌘↵) si apre il menu del canale e la clip entra a «entra tra» nel canale scelto; dal tasto «CHn ▾» della card si scrive solo il tipo. In cuffia si può ascoltare lo stesso. «usa i suggeriti» dà a ogni clip il tipo suggerito dal nome (un solo ⌘Z per annullare).
- **La vista di partenza del LIVE è la griglia dei canali.**
- Con l'X-Touch MANI attivo il **paracadute sta solo sul nano** (STOP tenuto): il tasto 8 dell'X-Touch è il FOCUS di CH8.
- Senza nano collegato CUTX si comporta come la beta 4 (l'X-Touch ha le pagine A e B di sempre).
- Lo slider della card non scrive più niente nel file; il `· volume 0.8` nella riga `// @clip` resta, scritto a mano.
- Le scene del beat che suonano hanno il contorno verde (non più una fascia piena).

## Come si prova
1. **Editor Korg** (una volta sola, col nano): LED Mode = External; i pulsanti in Momentary; un solo canale MIDI (1); tipo CC; poi «Write Scene Data» per scrivere sul nano. Senza questo le luci non seguono e i tasti non sono quelli attesi.
2. Collega nano e X-Touch (modalità MC). In alto compare **NANO**.
3. Gira la manopola di CH2, premi R: la clip entra. Con CH vuoto e senza aver girato niente, R dice «CH2 KEYS: gira la manopola per scegliere».
4. Una clip senza tipo: go live → menu canale → entra da sola.
5. Tieni S su un canale: senti la clip in NEXT; lascia: silenzio.
6. Muovi un fader: si muove anche lo slider della griglia e della card.
7. X-Touch: premi il tasto 3 (FOCUS CH3), gira SWEEP; cambia clip in CH3: ha lo stesso filtro.
8. STOP breve con due canali armati: smettono di lampeggiare. STOP tenuto: paracadute.

## Prova automatica
`npm run prova:parte -- serata`: A (170), B (174), C (140) con eventi finti di nano e X-Touch, da capo a fondo.

**FOCUS, il canale in mano (tappa 2b).** Un solo canale è «in mano» alla volta, e X-Touch, nano e schermo lo mostrano insieme. Lo scegli da dove vuoi, l'ultimo gesto vince: tasto in alto 1–8 dell'X-Touch, manopola del canale sul nano (o un clic sui NEXT a schermo), clic sul nome del canale nella griglia. A schermo la riga ha il contorno bianco e l'etichetta FOCUS (il verde resta solo per ciò che suona). Le manopole 1–7 dell'X-Touch lavorano su di lui. I fader del nano restano fissi: il fader 3 è sempre il volume di CH3. Il nano non ha una luce libera, quindi il FOCUS lì non si accende. In pagina B (manopole su tutto) nessun canale è in mano.

## Drop e tasti (tappa 2a)

**Drop.** Nel brano: `// @scena salita · poi drop 4` vuol dire «mandata la salita, dopo 4 battute entra la scena drop». Il drop si vede in NEXT del canale 1. **R** (il tasto dice ORA) lo anticipa alla battuta dopo. **STOP** breve lo trattiene: resta armato in NEXT e lo lanci con R. Mandare un'altra scena, o far uscire il canale 1, lo annulla. Senza la riga `poi` niente parte da solo.

**Gli otto tasti bassi dell'X-Touch** (si cambiano in `colpi.cutx`; da 1 a 6 durano finché li tieni):

| tasto | nome | cosa fa |
|---|---|---|
| 1 | SALE | rumore che sale |
| 2 | ECO | eco su tutto |
| 3 | VUOTO | tacciono batteria e basso; al rilascio tornano sull'1 |
| 4 | MEZZO | metà velocità |
| 5 | ROLL | colpi ripetuti, sempre più fitti |
| 6 | FIATO | via i bassi da tutto |
| 7 | PULISCI CH | toglie gli effetti dal canale in mano (⌘Z li rimette) |
| 8 | PULISCI TUTTO | toglie tutti gli effetti (⌘Z li rimette) |

Il vecchio `colpi.cutx` viene riordinato da solo; la copia di prima è `colpi.cutx.prima-tappa2`.

## NEW (tappa 3a)
In fondo al LIVE il vecchio «+ jam» si chiama **NEW** e sta in CH8. Ci scrivi da zero; **R8** (o ⌘↵) lo fa entrare al prossimo ciclo, in fase con la frase da 4. Un errore non entra: avviso rosso e il live continua. R8 manda NEW solo se non hai armato una clip nel CH8 e non c'è un'attesa in corso (in quel caso R8 annulla, come sempre).

## Ultime correzioni (3/12)
- **«Entra tra N» conta sempre N cicli**, anche a live vuoto (prima a live vuoto entrava al ciclo dopo). L'uno rinasce dove entra la clip.
- **Due S tenuti = due clip insieme in cuffia**; gli effetti delle manopole valgono anche in cuffia (sul canale dell'ultima clip tenuta).
- **Tasto → CUE sulla card del LIVE**: copia il livello (con la sua coda) nel CUE con lo stesso nome. Lo provi in cuffia, GO LIVE lo sostituisce. Il live non cambia finché non lo mandi.
- Il pallino verde / cerchio delle linguette del CUE è centrato sul titolo.
- Per pulire gli effetti di un canale c'è già il tasto 7 della fila bassa (PULISCI CH): la manopola 1 (SWEEP) resta com'è.
