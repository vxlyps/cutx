# Il libretto: come si lavora

Il libretto è il manuale d'uso di Valerio (studiare il programma, essere pronto per le serate). Sta fuori dal repo: `~/Desktop/cutx-libretto/` (sorgente in `sorgente/`, uscita due PDF accanto). Non si sposta senza chiedere.

## Comandi (dalla cartella `sorgente/`, usa il suo Python in `.venv`)
- `python3 da-rifare.py` → quali capitoli sono cambiati dall'ultima verifica (per ogni capitolo: i file dell'app che lo riguardano, in `capitoli.json`).
- `python3 da-rifare.py 09 live` → i commit che toccano quei capitoli.
- `./rifai.sh pdf` → rifà i due PDF. `./rifai.sh figure` → rifà i ritagli con i numeri verdi e i PDF.
- `./rifai.sh schermate 01,07` → rifà solo quelle schermate dall'app (volume a 0 e poi rimesso, dati a parte), poi figure e PDF.
- `python3 da-rifare.py --segna 09` → dopo aver controllato o corretto il capitolo: lo segna verificato adesso.

## Quando Valerio chiede una modifica
1. `da-rifare.py` con la parola giusta → capitoli toccati. Se la modifica è piccola, correggo solo la riga; se è sostanziale, riscrivo la pagina.
2. Se cambia l'aspetto: `./rifai.sh schermate N` e controllo i numeri verdi in `figure.py` (coordinate in pixel della schermata originale).
3. `./rifai.sh pdf`, guardo la pagina, `--segna`.
4. A fine lavoro: righe nel Diario/`ultimo.md` come sempre.

## Cose da sapere
- WeasyPrint vuole `DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib` (pango installato con brew): `rifai.sh` lo mette da solo.
- I due PDF 0.6.0-beta.1 sono stati rigenerati il 3/12 dagli stessi capitoli (contenuto uguale).
- Cambiando versione: `VERSIONE` e `NOME` in `build.py`.
