# Ultimo stato - 02/12/2026

- Fatto: tappa 2a provata a orecchio da Valerio (8 punti su 8 ok, tranne un guasto). Sistemato: MEZZO tenuto mentre il beat cambia scena restava a metà velocità (il livello nuovo ereditava la coda, il rilascio andava al vecchio: `cambiaCoda` in `motore.js` ora segue il successore, solo per origine `manopola`). Tolta la scritta « · LIVE» dalle pillole dei beat (restano verde e contorno).
- Funziona: `node --test` 628/0; `prova:parte colpi` 32/32 (2 nuove prove in fondo a `provaColpi`; senza la correzione la nuova fallisce, verificato).
- Non verificato: la scritta tolta non è stata guardata a schermo; `sfoglia` non lanciata; guasti vecchi (passaggio 7, controller 1) invariati.
- File: `src/renderer/motore.js`, `src/renderer/stile.css`, `src/main/prova.js`.
- Prossimo: Valerio risponde alle 3 scelte della 2b (pagina https://claude.ai/artifact/ExrPb4X6MmyFH9Ad8fzo2q: da dove si sceglie il canale, fader del nano, nome IN MANO/FOCUS/TOCCO); poi piano in poche righe, ok, codice.
