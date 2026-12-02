# Ultimo stato - 02/12/2026

- Fatto: tappa 2b «controller collegati» (scelte di Valerio: A da tutti e tre, A fader fissi, nome FOCUS). Un solo CH «in mano» (`controllerMidi.focusCH`): lo scelgono tasto alto X-Touch, manopola/NEXT del nano, clic sul nome del CH; la riga a schermo ha contorno bianco + etichetta FOCUS (`griglia.js`, `stile.css`, `impostaFocus` in `controller-mani.js`, `mettiInMano` in `app.js`). Prima, nella stessa sessione: MEZZO tenuto durante il cambio scena sistemato (`motore.js`), via «· LIVE» dalle pillole dei beat.
- Funziona: `node --test` 629/0; `prova:parte colpi` 36/36 (4 prove nuove di FOCUS); `controller,cue-controller,serata` 86 ok, 1 guasto vecchio (cutoff a 800).
- Non verificato / limiti: provato solo con eventi finti, non con le mani; il nano non ha una luce libera, quindi il FOCUS lì non si accende; nessuna foto della riga FOCUS a schermo.
- File: `src/renderer/{griglia,app,controller-mani,motore,stile}.{js,css}`, `src/main/prova.js`, `test/controller-mani.test.js`, `docs/NOVITA-6.0.md`.
- Prossimo: Valerio prova FOCUS con X-Touch e nano veri e guarda la riga a schermo; poi decidere il passo dopo (docs/PROSSIMI.md o tappa 3 del piano `2026-11-30-muta-e-tappa-1-design.md`).
