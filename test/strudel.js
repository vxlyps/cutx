// Strudel vero dentro `node --test`. Da solo non si carica: `@kabelsalat/web` risolve il file sbagliato, e va mandato a quello giusto
// prima di importare il resto. L'avviso «cannot use window» è normale.
import { registerHooks } from 'node:module';

const modulo = (p) => new URL(`../node_modules/${p}`, import.meta.url).href;

registerHooks({
  resolve: (nome, contesto, prossimo) =>
    nome === '@kabelsalat/web' ? { url: modulo('@kabelsalat/web/dist/index.mjs'), shortCircuit: true } : prossimo(nome, contesto),
});

export const core = await import(modulo('@strudel/core/dist/index.mjs'));
export const mini = await import(modulo('@strudel/mini/dist/index.mjs'));
