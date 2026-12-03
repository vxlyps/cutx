# Ultimo punto · 3 dicembre 2026 (V7 7.0.1, chiusura del giro)

**Fatto e pushato:** due S tenuti = due clip in cuffia + effetti delle manopole in cuffia; tasto di un canale porta l'X-Touch in FOCUS; card LIVE (m col mute, × tenuta 0,8 s); «entra tra N» conta sempre N cicli anche a live vuoto (`motore.js` `confineLancio`); pallino delle linguette CUE centrato (CSS); tasto → CUE sulla card del LIVE (`pila.js`, `app.js` `inCue`); prova.js: variabile doppia sistemata (bloccava TUTTE le prove). Giro completo a volume 0: 328 ok, 0 falliti; `npm test` 633 ok.
**Non fatto:** cimice «cancellato davvero» al posto della banda nera (`src/cimice/mangia.js`): è un disegno sopra il testo, serve vederlo sul proiettore per decidere come. Manopola 1 SWEEP lasciata com'è: PULISCI CH già esiste (tasto 7 fila bassa).
**File toccati:** motore.js, app.js, pila.js, cue.js, canali.js, stile.css, testi/it.json, prova.js, docs/NOVITA-7.0.md.
**Prossimo passo:** Valerio prova a mano (CYCLE 8 a live vuoto, → CUE, due S, pallini); poi cimice, synth stile Serum, libretto (`npm run libretto`), release solo con il suo via. Chiarire: con «entra tra» a 4 di default, la prima clip a live vuoto ora aspetta 4 cicli.
