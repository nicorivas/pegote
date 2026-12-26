// ¿Qué tan rápido recorre un zigzag a toques? Recorre patrones en el suelo plano con la física de la
// grilla (sin navegador) de tres maneras (prueba/bot.js): tocando a tiempo (la celda siguiente apenas
// cabe en la cola: lo mejor posible), parando en cada celda (toque, para, toque) y llevando el pulso
// (un toque cada T s). También recorre el zigzag pintado en el mapa de prueba.
//
// Uso: node tools/zigzag.mjs                       con los valores de PARAMS
//      node tools/zigzag.mjs '{"freno":20}'        con esos valores cambiados (para comparar)
import { PARAMS } from '../prueba/fisica.js';
import { makeMap, ZIGZAG } from '../prueba/mapa.js';
import { recorrer, tramosDe } from '../prueba/bot.js';

const E = 1, S = 2, N = 0;
const repite = (tramos, veces) => Array.from({ length: veces }, () => tramos).flat();
// los patrones: tramos [dirección, celdas]
export const PATRONES = {
  'escalera de 1': repite([[E, 1], [S, 1]], 6),
  'escalera de 2': repite([[E, 2], [S, 2]], 4),
  'onda 2 y 1': repite([[E, 2], [S, 1], [E, 2], [N, 1]], 3),
  'onda 3 y 1': repite([[E, 3], [S, 1], [E, 3], [N, 1]], 3),
  'onda 5 y 2': repite([[E, 5], [S, 2], [E, 5], [N, 2]], 2),
};
export const plano = { inside: (x, z) => x >= 0 && z >= 0 && x < 80 && z < 80, height: (x, z) => (x >= 0 && z >= 0 && x < 80 && z < 80 ? 0 : 99) };
export const celdas = (tramos) => tramos.reduce((s, [, n]) => s + n, 0);
export const recta = (n, P = PARAMS) => recorrer([[E, n]], 'a tiempo', P, plano).t;

if (import.meta.url === `file://${process.argv[1]}`) {
  const P = { ...PARAMS, ...(process.argv[2] ? JSON.parse(process.argv[2]) : {}) };
  const f = (x) => (Number.isFinite(x) ? x.toFixed(2).padStart(6) : '  ----');
  const fila = (nombre, tr, m, at) => {
    const n = celdas(tr), a = recorrer(tr, 'a tiempo', P, m, at), s = recorrer(tr, 'parando', P, m, at);
    console.log(`${nombre.padEnd(18)} ${String(n).padStart(6)} ${String(tr.length - 1).padStart(5)} ${f(a.t)} ${f(s.t)} ${f(recta(n, P))}   ${(n / a.t).toFixed(1)}${a.falla ? ' ' + a.falla : ''}${s.falla ? ' ' + s.falla : ''}`);
  };
  console.log('patrón             celdas giros a tiempo parando recta  (segundos; celdas/s a tiempo)');
  for (const [nombre, tr] of Object.entries(PATRONES)) fila(nombre, tr, plano);
  const zz = tramosDe(ZIGZAG), mapa = makeMap();
  fila('el zigzag del mapa', zz, mapa, ZIGZAG[0]);
  // llevando el pulso: un toque cada T s, en el zigzag del mapa y en una recta de 20
  const pulso = (tr, m, at) => [0.12, 0.15, 0.18, 0.2, 0.22, 0.25, 0.3, 0.35].map((T) => {
    const r = recorrer(tr, T, P, m, at);
    return `${T.toFixed(2)}: ${r.falla ? r.falla : r.t.toFixed(2) + ' s'}`;
  }).join(' · ');
  console.log('\nun toque cada T s (lo que tarda, o dónde se pierde)');
  console.log('  zigzag del mapa  ', pulso(zz, mapa, ZIGZAG[0]));
  console.log('  recta de 20      ', pulso([[E, 20]], plano, [10, 10]));
}
