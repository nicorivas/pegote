// Cuánto le cuesta al bot cada tamaño: node tools/equilibrio.mjs [K1,K2,K4,K8,K16 ...] [--pasos 900]
// Sin argumentos usa las constantes de sim.js. Con varias listas, las compara.
// Referencia: una persona da unos 3 pasos por segundo, ~540 en 3 minutos; el bot juega codicioso.
import { makeLevel } from '../src/level.js';
import { newGame, RULES, cm } from '../src/sim.js';
import { botRun } from '../src/bot.js';

const args = process.argv.slice(2);
const pi = args.indexOf('--pasos');
const steps = pi >= 0 ? Number(args.splice(pi, 2)[1]) : 900;
const sets = args.length ? args.map((a) => a.split(',').map(Number)) : [[1, 2, 4, 8, 16].map((s) => RULES.K[s])];
const L = makeLevel();
for (const K of sets) {
  RULES.K = { 1: K[0], 2: K[1], 4: K[2], 8: K[3], 16: K[4] };
  const g = newGame(L), t0 = Date.now();
  const r = botRun(g, steps);
  const at = [2, 4, 8, 16, 32].map((s) => `${s}:${r[s] ?? '—'}`).join(' ');
  console.log(`K ${K.join(',')}  →  paso en que llega a cada lado  ${at}  ·  ${Math.round(cm(g))} cm, ${g.eaten} cosas, ${g.score} pts  (${Date.now() - t0} ms)`);
}
