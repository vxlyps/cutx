// Una prova in silenzio: node scripts/prova-silenziosa.mjs synth,tempo (senza argomenti: la sequenza completa).
// A schermo solo le righe [prova] con i fallimenti e il conteggio finale (accorciate); il resto sta nel file di log.
// Il volume del Mac lo abbassa lui al 20% (mai lo alza) e lo rimette com'era a fine prova, anche se fallisce o la fermo.
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { aspettaLibero } from './prova-libera.mjs';
const electron = createRequire(import.meta.url)('electron');
const parti = process.argv[2];
if (!(await aspettaLibero())) {
  console.log('[prova] ERRORE un\'altra prova gira da più di 10 minuti: non parto');
  process.exit(3);
}
const osa = (s) => execFileSync('osascript', ['-e', s], { encoding: 'utf8' }).trim();
const volume = Number(osa('output volume of (get volume settings)'));
const rimetti = () => Number.isFinite(volume) && osa(`set volume output volume ${volume}`);
process.on('exit', rimetti);
if (volume > 20) osa('set volume output volume 20');
console.log(`[prova] volume del Mac ${volume}% (in prova al massimo 20%, poi torna com'era)`);
const cp = spawn(electron, ['.', parti ? `--prova=${parti}` : '--prova', '--silenzioso'], { stdio: ['ignore', 'pipe', 'pipe'] });
let resto = '';
cp.stdout.on('data', (d) => {
  resto += d;
  const righe = resto.split('\n');
  resto = righe.pop();
  for (const r of righe) if (r.startsWith('[prova]')) console.log(r.length > 400 ? `${r.slice(0, 400)}…` : r);
});
cp.on('exit', (codice) => process.exit(codice ?? 1));
for (const segnale of ['SIGINT', 'SIGTERM', 'SIGHUP'])
  process.on(segnale, () => {
    cp.kill();
    process.exit(1);
  });
