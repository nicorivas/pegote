// Un jugador codicioso: busca a lo ancho, sobre la grilla de su tamaño y con las alturas, el lugar
// que da más masa por paso y da el primer paso hacia allá. No planea el orden ni las cadenas:
// sirve para equilibrar el nivel (cuántos pasos cuesta cada tamaño) y como piso que una persona
// debería superar. Puro: lo usan las pruebas y la pantalla de título.

import { landing, idsInBox, move, DIRS } from './sim.js';

export function botStep(g, maxDepth = 220) {
  const s = g.s, W = g.W, H = g.H;
  const key = (x, y, z) => (y * H + z) * W + x;
  const prev = new Map();
  const k0 = key(g.x, g.y, g.z);
  prev.set(k0, null);
  let q = [[g.x, g.y, g.z]], best = -1, bestScore = 0, bestD = 0;
  for (let d = 1; q.length && d < maxDepth; d++) {
    const nq = [];
    for (const [x, y, z] of q) {
      const kk = key(x, y, z);
      for (let dir = 0; dir < 4; dir++) {
        const nx = x + DIRS[dir][0] * s, nz = z + DIRS[dir][1] * s;
        const L = landing(g, nx, nz, s, y);
        if (L.blocker !== undefined) continue;
        const nk = key(nx, L.h, nz);
        if (prev.has(nk)) continue;
        prev.set(nk, [kk, dir]);
        nq.push([nx, L.h, nz]);
        const ids = idsInBox(g, nx, L.h, nz, s);
        if (ids.length) {
          let v = 0;
          for (const id of ids) { const o = g.objs[id]; v += o.value + (o.time ? 4 * s ** 3 : 0); }
          const sc = v / (d + 1);
          if (sc > bestScore) { bestScore = sc; best = nk; bestD = d; }
        }
      }
    }
    q = nq;
    if (best >= 0 && d > bestD + 8) break;
  }
  if (best < 0) return null;
  let k = best, dir = -1;
  while (prev.get(k)) { const [pk, pd] = prev.get(k); dir = pd; if (pk === k0) break; k = pk; }
  return dir;
}

// juega hasta maxMoves pasos; devuelve en qué paso alcanzó cada tamaño
export function botRun(g, maxMoves) {
  const reached = { 1: 0 };
  for (let i = 0; i < maxMoves; i++) {
    const dir = botStep(g);
    if (dir === null || dir < 0) break;
    const ev = move(g, dir);
    for (const gr of ev.grew) reached[gr.to] = i + 1;
  }
  return reached;
}
