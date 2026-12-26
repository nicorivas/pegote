// El cubo blando: física de verdad, sin animaciones.
//
// El cubo es una red de 4×4×4 partículas unidas por resortes (a lo largo de los ejes, en diagonal y
// salteados de a dos), con gravedad y con el volumen de cada celda de la red cuidado por una presión.
// La física de la grilla (fisica.js) solo mueve la BASE: la capa de abajo va pegada al suelo con un
// resorte firme (como una gelatina pegada al plato), y el suelo la lleva. En el aire se suelta. Todo lo demás se mueve porque los resortes lo arrastran:
// por eso arriba llega tarde al arrancar, se pasa al frenar, se aplasta al aterrizar (la base para y
// lo de arriba sigue cayendo) y se aplasta contra un muro (choca de verdad con las celdas vecinas).
//
// La malla redondeada se dibuja deformando cada vértice con las 64 partículas a la vez (la deformación
// libre de Bézier: suave, sin pliegues entre capas, y exacta en reposo).
// Para que en reposo, con su peso, sea un cubo y no un flan caído, al empezar se calculan los largos
// de reposo que lo dejan cúbico bajo la gravedad (como un objeto pretensado).
//
// La única ayuda que no es física: quieto contra un muro, la tecla no mueve la base; ahí se le da un
// empujón a la masa hacia el muro para que se note que empuja.
//
// Medio escalón y rejas de 0,5: se encarama como una oruga (adelanta el frente por encima, lo apoya y
// trae la cola), sin darse vuelta. Las rejas de 1 las pasa igual que un escalón, dándose vuelta.
// Trepar un escalón es un movimiento propio, con músculos: en vez de saltar, se estira hacia arriba,
// gira la cabeza por encima del canto, la apoya arriba del escalón (de cabeza: queda al revés) y
// después trae la cola. Los músculos tiran de cada partícula hacia una pose planeada que cambia en el
// tiempo (estirado, arqueado, dado vuelta); cómo la sigue (atraso, temblor, peso, choque con el
// canto) es la física de siempre. Al terminar, la red se renombra: la capa que quedó abajo pasa a ser
// la base, y la malla sigue pegada a las mismas partículas (por eso se ve dada vuelta).

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { pose } from './fisica.js';

export const BLANDO = {
  corte: 450,       // resistencia a ladearse (resortes en diagonal): menos = se ladea y tiembla más
  rigidez: 2000,    // resistencia a aplastarse y estirarse (resortes a lo largo)
  volumen: 2000,    // cuánto cuida su volumen: al aplastarse se ensancha
  amort: 2.5,       // amortiguación de los resortes: menos = tiembla más tiempo
  agarre: 5000,     // qué tan firme va la base pegada al suelo que la lleva
  peso: 1,          // la gravedad que siente la gelatina, respecto de la del mundo
  tope: 0.55,       // hasta cuánto se deja aplastar cada resorte antes de endurecerse
  estiron: 0.9,     // al trepar: cuánto se estira hacia arriba antes de girar (en celdas)
  musculo: 500,     // al trepar: qué tan fuerte lo llevan hacia donde va la pose (menos = más atraso y temblor)
  memoria: 350,     // cuánto recuerda su forma entera (evita que quede doblado sobre sí mismo; 150 hasta el
                    // 14-dic: con toques, al doblar junto a un poste se daba vuelta)
  empujon: 1,       // el empujón contra un muro estando quieto (lo único que no es física)
};

// el cubo mide ANCHO de ancho y de fondo (más angosto que la celda, para no rozar los muros) y 1 de alto
export const ANCHO = 0.84;
// la red abarca la malla justo: cada vértice de la malla es un promedio (con pesos positivos) de las
// partículas, así que no puede salirse de ellas; si las partículas no se meten en un muro o en el
// suelo, la malla tampoco
const N = 4, M = N - 1, D = ANCHO / 2, HL = 1;
const SX = (2 * D) / M, SY = HL / M;
const REST = [];                                       // posición de reposo de cada partícula (base en y = 0)
for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) REST.push([-D + i * SX, j * SY, -D + k * SX]);
const id = (i, j, k) => j * N * N + k * N + i;
const REST_C = [0, 1, 2].map((d) => REST.reduce((s, p) => s + p[d], 0) / REST.length);
const P_COUNT = N * N * N;

// los resortes: vecinos en el cubo de 3×3×3 (ejes y diagonales) y salteados de a dos por los ejes
const SPR = [];
for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
  for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
    const a = id(i, j, k), I = i + di, J = j + dj, K = k + dk;
    if (I < 0 || J < 0 || K < 0 || I > M || J > M || K > M) continue;
    const b = id(I, J, K);
    if (b <= a) continue;
    const axial = Math.abs(di) + Math.abs(dj) + Math.abs(dk) === 1;
    SPR.push({ a, b, kind: axial ? 0 : 1 });
  }
  for (const [di, dj, dk] of [[2, 0, 0], [0, 2, 0], [0, 0, 2]]) {
    if (i + di > M || j + dj > M || k + dk > M) continue;
    SPR.push({ a: id(i, j, k), b: id(i + di, j + dj, k + dk), kind: 2 });
  }
}
const NS = SPR.length;
const SA = new Int32Array(NS), SB = new Int32Array(NS), SK = new Uint8Array(NS), LGEO = new Float64Array(NS);
SPR.forEach((s, n) => {
  SA[n] = s.a; SB[n] = s.b; SK[n] = s.kind;
  const p = REST[s.a], q = REST[s.b];
  LGEO[n] = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
});
// las celdas de la red, con sus 8 esquinas (a, b, c en 0/1 → esquina)
const CELLS = [];
for (let j = 0; j < M; j++) for (let k = 0; k < M; k++) for (let i = 0; i < M; i++) {
  const c = [];
  for (let cc = 0; cc < 2; cc++) for (let bb = 0; bb < 2; bb++) for (let aa = 0; aa < 2; aa++) c.push(id(i + aa, j + bb, k + cc));
  CELLS.push(c);
}
const VGEO = SX * SX * SY, VS = Math.cbrt(VGEO);

// ---------- la física de la red, sin three ----------
export function createLattice(map) {
  // lo sólido (en el parque, sin los aplastadores: cosas.js)
  const alto = map.solido || map.height;
  const x = new Float64Array(P_COUNT * 3), v = new Float64Array(P_COUNT * 3), f = new Float64Array(P_COUNT * 3);
  const X_ = x;
  const L0 = Float64Array.from(LGEO), V0 = new Float64Array(CELLS.length).fill(VGEO);
  const L0r = L0, V0r = V0;
  const anchor = new Float64Array(N * N * 2);       // dónde va cada partícula de la base (x, z)
  let settledFor = '';

  function place(px, py, pz) {
    for (let n = 0; n < P_COUNT; n++) { x[3 * n] = px + REST[n][0]; x[3 * n + 1] = py + REST[n][1]; x[3 * n + 2] = pz + REST[n][2]; }
    v.fill(0);
  }

  // los vectores de una celda (aristas promedio) y su volumen
  const ex = [0, 0, 0], ey = [0, 0, 0], ez = [0, 0, 0];
  function cellAxes(c, x = X_) {
    ex[0] = ex[1] = ex[2] = ey[0] = ey[1] = ey[2] = ez[0] = ez[1] = ez[2] = 0;
    for (let t = 0; t < 4; t++) {
      // pares por eje: x (0-1, 2-3, 4-5, 6-7), y (0-2, 1-3, 4-6, 5-7), z (0-4, 1-5, 2-6, 3-7)
      const X = [[0, 1], [2, 3], [4, 5], [6, 7]][t], Y = [[0, 2], [1, 3], [4, 6], [5, 7]][t], Z = [[0, 4], [1, 5], [2, 6], [3, 7]][t];
      for (let d = 0; d < 3; d++) {
        ex[d] += (x[3 * c[X[1]] + d] - x[3 * c[X[0]] + d]) / 4;
        ey[d] += (x[3 * c[Y[1]] + d] - x[3 * c[Y[0]] + d]) / 4;
        ez[d] += (x[3 * c[Z[1]] + d] - x[3 * c[Z[0]] + d]) / 4;
      }
    }
    const cx = ey[1] * ez[2] - ey[2] * ez[1], cy = ey[2] * ez[0] - ey[0] * ez[2], cz = ey[0] * ez[1] - ey[1] * ez[0];
    return ex[0] * cx + ex[1] * cy + ex[2] * cz;
  }

  // fuerzas (por unidad de masa) de resortes, volumen, gravedad y agarre de la base
  function forces(B, g, ax, az, avx, avz, gy, gvy, plan) {
    f.fill(0);
    const kd = [B.rigidez, B.corte, B.rigidez * 0.5], c = B.amort;
    // al trepar, el músculo es la forma que la gelatina quiere tener: los largos y volúmenes de reposo
    // pasan a ser los de la pose planeada (más el pretensado de siempre)
    const L0 = plan ? plan.L : L0r, V0 = plan ? plan.V : V0r;
    for (let n = 0; n < NS; n++) {
      const a = 3 * SA[n], b = 3 * SB[n];
      const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2];
      const len = Math.hypot(dx, dy, dz) || 1e-9, ux = dx / len, uy = dy / len, uz = dz / len;
      const l0 = L0[n];
      let s = kd[SK[n]] * (len - l0);
      const lim = l0 * (1 - B.tope);
      if (len < lim) s += kd[SK[n]] * 25 * (len - lim);           // no se deja aplastar del todo
      const rv = (v[b] - v[a]) * ux + (v[b + 1] - v[a + 1]) * uy + (v[b + 2] - v[a + 2]) * uz;
      s += c * rv * 6;
      f[a] += s * ux; f[a + 1] += s * uy; f[a + 2] += s * uz;
      f[b] -= s * ux; f[b + 1] -= s * uy; f[b + 2] -= s * uz;
    }
    for (let q = 0; q < CELLS.length; q++) {
      const cl = CELLS[q], V = cellAxes(cl), err = (V0[q] - V) / VGEO;
      if (Math.abs(err) < 1e-6) continue;
      const k = B.volumen * err * (4 / VS);
      const yz = [ey[1] * ez[2] - ey[2] * ez[1], ey[2] * ez[0] - ey[0] * ez[2], ey[0] * ez[1] - ey[1] * ez[0]];
      const zx = [ez[1] * ex[2] - ez[2] * ex[1], ez[2] * ex[0] - ez[0] * ex[2], ez[0] * ex[1] - ez[1] * ex[0]];
      const xy = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]];
      for (let t = 0; t < 8; t++) {
        const sa = (t & 1 ? 1 : -1) / 4, sb = (t & 2 ? 1 : -1) / 4, sc = (t & 4 ? 1 : -1) / 4, p = 3 * cl[t];
        for (let d = 0; d < 3; d++) f[p + d] += k * (sa * yz[d] + sb * zx[d] + sc * xy[d]);
      }
    }
    // al trepar: los músculos (y el agarre de lo que está apoyado) tiran hacia la pose planeada
    if (plan) {
      for (let n = 0; n < P_COUNT; n++) {
        const p = 3 * n, k = plan.k[n], c = 2 * Math.sqrt(k) * (0.35 + 0.45 * plan.glued[n]);
        // sin gravedad: el músculo sostiene su propio peso (si no, la pose cuelga g/k bajo lo planeado y
        // la punta que se apoya llega antes y con velocidad: un golpe en vez de un apoyo). Y con la
        // aceleración planeada puesta de antemano (ta), el músculo no la persigue con atraso.
        for (let d = 0; d < 3; d++) f[p + d] += k * (plan.tgt[p + d] - x[p + d]) + c * (plan.tv[p + d] - v[p + d]) + plan.ta[p + d];
      }
      return;
    }
    // memoria de forma: cada partícula tira hacia su lugar respecto del centro de la masa
    if (B.memoria > 0) {
      let cx = 0, cy = 0, cz = 0;
      for (let n = 0; n < P_COUNT; n++) { cx += x[3 * n]; cy += x[3 * n + 1]; cz += x[3 * n + 2]; }
      cx /= P_COUNT; cy /= P_COUNT; cz /= P_COUNT;
      for (let n = 0; n < P_COUNT; n++) {
        f[3 * n] += B.memoria * (cx + REST[n][0] - REST_C[0] - x[3 * n]);
        f[3 * n + 1] += B.memoria * (cy + REST[n][1] - REST_C[1] - x[3 * n + 1]);
        f[3 * n + 2] += B.memoria * (cz + REST[n][2] - REST_C[2] - x[3 * n + 2]);
      }
    }
    const ka = B.agarre, ca = 2 * Math.sqrt(ka) * 0.8;
    for (let n = 0; n < P_COUNT; n++) {
      f[3 * n + 1] -= g;
      if (n < N * N) {
        const p = 3 * n;
        f[p] += ka * (ax + anchor[2 * n] - x[p]) + ca * (avx - v[p]);
        f[p + 2] += ka * (az + anchor[2 * n + 1] - x[p + 2]) + ca * (avz - v[p + 2]);
        if (gy !== null) f[p + 1] += ka * (gy - x[p + 1]) + ca * (gvy - v[p + 1]);   // pegada al piso: no se despega ni se vuelca
      }
    }
  }

  // qué tan alto es lo sólido en la celda (ix, iz): el piso del cuerpo en sus celdas, el mapa en las demás
  // (en el suelo, las celdas del cuerpo tienen la altura de su piso, que sube parejo al trepar; en el
  // aire todo es el mapa: al caer de un borde, lo de atrás se arrastra por el canto)
  function solidH(ix, iz, ctx) {
    if (!ctx) return 0;
    if (!ctx.air && !ctx.climb && ctx.cells.some((c) => c[0] === ix && c[1] === iz)) return ctx.floor;
    return alto(ix, iz);
  }
  // saca la partícula de lo sólido por el lado más corto que da a algo libre
  function collide(n, ctx, fvy) {
    const p = 3 * n, px = x[p], py = x[p + 1], pz = x[p + 2];
    const ix = Math.floor(px), iz = Math.floor(pz), H = solidH(ix, iz, ctx);
    if (py >= H) return;
    let best = H - py, ax = 1, mx = 0, mz = 0;
    const sides = [[-1, 0, px - ix], [1, 0, ix + 1 - px], [0, -1, pz - iz], [0, 1, iz + 1 - pz]];
    for (const [dx, dz, dist] of sides) {
      if (dist + 1e-4 < best && solidH(ix + dx, iz + dz, ctx) <= py) { best = dist + 1e-4; ax = 0; mx = dx; mz = dz; }
    }
    if (ax) {
      x[p + 1] = H;
      if (v[p + 1] < fvy) v[p + 1] = fvy;
      if (n >= N * N) { v[p] *= 0.9; v[p + 2] *= 0.9; }
    } else {
      x[p] += mx * best; x[p + 2] += mz * best;
      const vn = v[p] * mx + v[p + 2] * mz;
      if (vn < 0) { v[p] -= vn * mx; v[p + 2] -= vn * mz; }
      v[p + 1] *= 0.92;
    }
  }

  // las rejas: una lámina delgada en el borde entre dos celdas; la partícula sale por encima o por el
  // lado en que estaba
  const FT = 0.04;   // media reja de grosor (0,035), con un poco de margen
  function fenceCollide(n) {
    if (!map.fence) return;
    const p = 3 * n;
    for (const ax of [0, 2]) {
      const c = x[p + ax], L = Math.round(c), off = c - L;
      if (Math.abs(off) >= FT) continue;
      const io = Math.floor(x[p + 2 - ax]);
      const F = ax === 0 ? map.fence(L - 1, io, 1) : map.fence(io, L - 1, 2);
      if (!F) continue;
      const base = ax === 0 ? Math.max(alto(L - 1, io), alto(L, io)) : Math.max(alto(io, L - 1), alto(io, L));
      const top = base + F;
      if (x[p + 1] >= top) continue;
      const side = off > 0 ? 1 : off < 0 ? -1 : v[p + ax] > 0 ? -1 : 1;
      if (top - x[p + 1] < FT - Math.abs(off)) { x[p + 1] = top; if (v[p + 1] < 0) v[p + 1] = 0; }
      else { x[p + ax] = L + side * FT; const vn = v[p + ax] * side; if (vn < 0) v[p + ax] -= vn * side; }
    }
  }

  // La malla es un promedio de las partículas (con los pesos de Bernstein): sobre una superficie plana,
  // si las partículas no la cruzan, la malla tampoco. Junto a un canto o a una reja no basta: entre
  // dos partículas que están afuera, la malla puede cortar la esquina. Por eso, cerca de algo más alto
  // que lo más bajo del cuerpo, se revisan los vértices de la malla (los mismos que se dibujan: con
  // menos, un canto se mete entre dos y corta la cara hasta 4 cm; los ojos y la boca no, que van 6 mm
  // por fuera de la red y empujarla desde ahí la descompone), y el que se mete se saca
  // repartiendo la corrección entre sus partículas según su peso (lo justo para que quede afuera).
  const SURF = (() => {
    const g = roundedCube(), p = g.attributes.position, n = p.count, W = new Float32Array(n * P_COUNT);
    const bern = (t) => { const r = 1 - t; return [r * r * r, 3 * t * r * r, 3 * t * t * r, t * t * t]; };
    for (let q = 0; q < n; q++) {
      const bx = bern((p.getX(q) * ANCHO + D) / (2 * D)), by = bern(p.getY(q) / HL), bz = bern((p.getZ(q) * ANCHO + D) / (2 * D));
      for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) W[q * P_COUNT + id(i, j, k)] = bx[i] * by[j] * bz[k];
    }
    return { n, W };
  })();
  const SP = [0, 0, 0], SD = [0, 0, 0];
  // ¿cuánto y hacia dónde hay que sacar el punto (px, py, pz) de lo sólido? deja la corrección en SD
  function pushOut(px, py, pz) {
    let best = Infinity; SD[0] = SD[1] = SD[2] = 0;
    const ix = Math.floor(px), iz = Math.floor(pz), H = alto(ix, iz);
    if (py < H) {
      best = H - py; SD[1] = best;
      for (const [dx, dz, dist] of [[-1, 0, px - ix], [1, 0, ix + 1 - px], [0, -1, pz - iz], [0, 1, iz + 1 - pz]]) {
        if (dist + 1e-4 < best && alto(ix + dx, iz + dz) <= py) { best = dist + 1e-4; SD[0] = dx * best; SD[1] = 0; SD[2] = dz * best; }
      }
    }
    if (map.fence) for (const ax of [0, 2]) {
      const c = ax === 0 ? px : pz, o = ax === 0 ? pz : px, L = Math.round(c), off = c - L;
      if (Math.abs(off) >= FT) continue;
      const io = Math.floor(o), F = ax === 0 ? map.fence(L - 1, io, 1) : map.fence(io, L - 1, 2);
      if (!F) continue;
      const top = (ax === 0 ? Math.max(alto(L - 1, io), alto(L, io)) : Math.max(alto(io, L - 1), alto(io, L))) + F;
      if (py >= top) continue;
      const up = top - py, side = FT - Math.abs(off) + 1e-4, sg = off >= 0 ? 1 : -1;
      if (Math.min(up, side) >= best) continue;
      SD[0] = SD[1] = SD[2] = 0;
      if (up < side) { best = up; SD[1] = up; } else { best = side; SD[ax] = sg * side; }
    }
    return best < Infinity;
  }
  // ¿hay cerca algo más alto que lo más bajo del cuerpo?
  function nearSolid() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, z0 = Infinity, z1 = -Infinity;
    for (let q = 0; q < P_COUNT; q++) {
      const px = x[3 * q], py = x[3 * q + 1], pz = x[3 * q + 2];
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
    }
    if (x1 - x0 > 8 || z1 - z0 > 8) return null;   // la red explotó (y recorrer las celdas no terminaría)
    for (let iz = Math.floor(z0 - FT); iz <= Math.floor(z1 + FT); iz++) for (let ix = Math.floor(x0 - FT); ix <= Math.floor(x1 + FT); ix++) {
      if (alto(ix, iz) > y0 + 0.002) return true;
      if (map.fence && (map.fence(ix, iz, 1) || map.fence(ix, iz, 2))) return true;
    }
    return false;
  }
  function surfaceCollide() {
    const W = SURF.W;
    for (let q = 0; q < SURF.n; q++) {
      const o = q * P_COUNT;
      SP[0] = SP[1] = SP[2] = 0;
      for (let m = 0; m < P_COUNT; m++) { const w = W[o + m]; if (w > 1e-5) { const k = 3 * perm[m]; SP[0] += w * x[k]; SP[1] += w * x[k + 1]; SP[2] += w * x[k + 2]; } }
      if (!pushOut(SP[0], SP[1], SP[2])) continue;
      let w2 = 0, wmax = 0;
      for (let m = 0; m < P_COUNT; m++) { const w = W[o + m]; w2 += w * w; if (w > wmax) wmax = w; }
      const len = Math.hypot(SD[0], SD[1], SD[2]), nx = SD[0] / len, ny = SD[1] / len, nz = SD[2] / len;
      for (let m = 0; m < P_COUNT; m++) {
        const w = W[o + m]; if (w < 1e-4) continue;
        const k = 3 * perm[m], f = w / w2;
        x[k] += SD[0] * f; x[k + 1] += SD[1] * f; x[k + 2] += SD[2] * f;
        const vn = v[k] * nx + v[k + 1] * ny + v[k + 2] * nz;
        if (vn < 0) { const c = vn * (w / wmax); v[k] -= c * nx; v[k + 1] -= c * ny; v[k + 2] -= c * nz; }
      }
    }
  }

  // Las capas no se aplastan una sobre otra: al frenar o doblar fuerte, la gelatina se ladea tanto
  // que la capa de encima de la base, del lado al que se ladea, bajaba hasta el suelo y la malla se
  // plegaba en esa esquina. Cada partícula queda al menos PILA × el alto de una capa por encima de la
  // de abajo (al trepar no: manda la pose planeada).
  const PILA = 0.35;
  function stack() {
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) for (let j = 1; j < N; j++) {
      const a = 3 * id(i, j - 1, k), b = 3 * id(i, j, k), gap = x[b + 1] - x[a + 1] - PILA * SY;
      if (gap >= 0) continue;
      x[b + 1] -= gap;
      // si se acercan, quedan con la velocidad media (un choque blando, sin poner energía: copiarle a
      // la de arriba la de abajo lanzaba la red entera cuando el piso subía de golpe)
      if (v[b + 1] < v[a + 1]) v[a + 1] = v[b + 1] = (v[a + 1] + v[b + 1]) / 2;
    }
  }

  function substeps(B, dt) {
    const sumK = 6 * B.rigidez * 1.5 + 20 * B.corte + B.volumen * 2 + Math.max(B.agarre, B.musculo || 0) / 3 + B.memoria;
    const w = 2 * Math.sqrt(sumK) + 26 * B.amort * 6 / 3;
    return Math.max(1, Math.ceil(dt * w / 0.9));
  }

  // avanza dt: la base va de (a0) a (a1) con el piso del cuerpo; ctx dice qué celdas son del cuerpo
  function advance(dt, B, gWorld, a0, a1, ctx) {
    const n = substeps(B, dt), h = dt / n, g = gWorld * B.peso;
    const avx = (a1.x - a0.x) / dt, avz = (a1.z - a0.z) / dt;
    const cl = ctx && ctx.climb;
    for (let s = 1; s <= n; s++) {
      const t = s / n, ax = a0.x + (a1.x - a0.x) * t, az = a0.z + (a1.z - a0.z) * t;
      const fl = ctx ? a0.floor + (a1.floor - a0.floor) * t : 0, fvy = ctx && !ctx.air && !cl ? (a1.floor - a0.floor) / dt : 0;
      const c = ctx ? { ...ctx, floor: fl } : null;
      let plan = null;
      if (cl) {
        // la pose planeada en este instante y en el anterior (para la velocidad de los músculos)
        const ph = cl.ph0 + (cl.ph1 - cl.ph0) * t, phb = cl.ph0 + (cl.ph1 - cl.ph0) * ((s - 1) / n);
        planPose(ph, cl, B, PLAN.tgt); planPose(phb, cl, B, PLAN.prev);
        for (let q = 0; q < PLAN.tv.length; q++) PLAN.tv[q] = (PLAN.tgt[q] - PLAN.prev[q]) / h;
        // y su aceleración, para que el músculo la ponga de antemano y no la persiga con atraso
        const rate = (cl.ph1 - cl.ph0) / dt, dp = 0.004, pa = Math.max(dp, Math.min(1 - dp, ph));
        planPose(pa - dp, cl, B, PLAN.a0); planPose(pa, cl, B, PLAN.a1); planPose(pa + dp, cl, B, PLAN.a2);
        const fa = (rate * rate) / (dp * dp);
        for (let q = 0; q < PLAN.ta.length; q++) PLAN.ta[q] = (PLAN.a0[q] - 2 * PLAN.a1[q] + PLAN.a2[q]) * fa;
        // la pose de partida no es la del plan: el cuerpo llega andando (o recién caído). El plan
        // parte desde donde está cada partícula y con su velocidad, y esa diferencia se apaga sola
        // (como un resorte con amortiguación crítica) en unas centésimas: sin frenazo al empezar.
        if (PLAN.id !== cl.id) {
          PLAN.id = cl.id; PLAN.tau = 0;
          for (let q = 0; q < PLAN.tgt.length; q++) { PLAN.dx0[q] = x[q] - PLAN.prev[q]; PLAN.dv0[q] = v[q] - PLAN.tv[q]; }
        }
        PLAN.tau += h;
        const tau = PLAN.tau, TB = MEZCLA, e = Math.exp(-tau / TB);
        if (tau < 8 * TB) for (let q = 0; q < PLAN.tgt.length; q++) {
          const A = PLAN.dx0[q], dv = PLAN.dv0[q], Bv = dv + A / TB;
          PLAN.tgt[q] += (A + Bv * tau) * e;
          PLAN.tv[q] += (dv - (Bv * tau) / TB) * e;
          PLAN.ta[q] += ((Bv * tau) / TB - Bv - dv) / TB * e;
        }
        planGlued(ph, cl, PLAN.glued);
        // al empezar, el músculo entra de a poco: si el cuerpo viene deformado (recién cayó, venía
        // rebotando), lo endereza sin un tirón
        const km = B.musculo * (0.25 + 0.75 * sm(ph / 0.12));
        for (let q = 0; q < P_COUNT; q++) PLAN.k[q] = km + (B.agarre - km) * PLAN.glued[q];
        const T = PLAN.tgt;
        for (let m = 0; m < NS; m++) {
          const a = 3 * SA[m], bb = 3 * SB[m];
          PLAN.L[m] = Math.hypot(T[bb] - T[a], T[bb + 1] - T[a + 1], T[bb + 2] - T[a + 2]) + (L0[m] - LGEO[m]);
        }
        for (let q = 0; q < CELLS.length; q++) PLAN.V[q] = cellAxes(CELLS[q], T) + (V0[q] - VGEO);
        plan = PLAN;
      }
      forces(B, g, ax, az, avx, avz, ctx && (ctx.air || cl) ? null : fl, ctx ? fvy : 0, plan);
      for (let q = 0; q < P_COUNT * 3; q++) { v[q] += f[q] * h; x[q] += v[q] * h; }
      if (c) for (let q = 0; q < P_COUNT; q++) { collide(q, c, Math.max(0, fvy)); fenceCollide(q); }
      else for (let q = 0; q < P_COUNT; q++) if (x[3 * q + 1] < 0) { x[3 * q + 1] = 0; if (v[3 * q + 1] < 0) v[3 * q + 1] = 0; }
      if (!cl) stack();
    }
    if (!Number.isFinite(x[0]) || !Number.isFinite(x[3 * P_COUNT - 2])) return false;
    if (ctx) { const near = nearSolid(); if (near === null) return false; if (near) surfaceCollide(); }
    return true;
  }

  // los largos de reposo que, con la gravedad, dejan la red cúbica (se tantea varias veces)
  function settle(B, gWorld) {
    const key = JSON.stringify([B.corte, B.rigidez, B.volumen, B.amort, B.agarre, B.peso, B.tope, B.memoria, gWorld]);
    if (key === settledFor) return;
    settledFor = key;
    const keepX = x.slice(), keepV = v.slice();
    L0.set(LGEO); V0.fill(VGEO);
    for (let n = 0; n < N * N; n++) { anchor[2 * n] = REST[n][0]; anchor[2 * n + 1] = REST[n][2]; }
    const still = { x: 0, z: 0, floor: 0 };
    const Bs = { ...B, amort: Math.max(B.amort, 4) };
    for (let round = 0; round < 10; round++) {
      place(0, 0, 0);
      for (let t = 0; t < 60; t++) { advance(1 / 120, Bs, gWorld, still, still, null); for (let q = 0; q < v.length; q++) v[q] *= 0.9; }
      for (let n = 0; n < NS; n++) {
        const a = 3 * SA[n], b = 3 * SB[n];
        L0[n] += LGEO[n] - Math.hypot(x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]);
      }
      for (let q = 0; q < CELLS.length; q++) V0[q] += VGEO - cellAxes(CELLS[q]);
    }
    x.set(keepX); v.set(keepV);
  }

  // cuánto se aleja de la forma de reposo (para las pruebas)
  function shapeError(px, py, pz) {
    let e = 0;
    for (let n = 0; n < P_COUNT; n++) e = Math.max(e, Math.hypot(x[3 * n] - px - REST[n][0], x[3 * n + 1] - py - REST[n][1], x[3 * n + 2] - pz - REST[n][2]));
    return e;
  }
  // desplazamiento medio de la capa de arriba respecto de la de abajo (lo que se ladea) y alto
  function measure() {
    let tx = 0, tz = 0, ty = 0, bx = 0, bz = 0, by = 0;
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      const t = 3 * id(i, M, k), b = 3 * id(i, 0, k);
      tx += x[t]; ty += x[t + 1]; tz += x[t + 2]; bx += x[b]; by += x[b + 1]; bz += x[b + 2];
    }
    const q = N * N;
    return { lean: [(tx - bx) / q, (tz - bz) / q], alto: (ty - by) / q / HL };
  }
  // lo que lee el rebote (fisica.js): el largo de la columna, de la base a la tapa (1 en reposo; menos,
  // aplastada), el ancho en x y en z de una cara a la otra (1 en reposo), y qué tan rápido cambian
  // (por segundo). El largo no cambia al ladearse: lo que lo achica es aplastarse
  function lectura() {
    const T = [0, 0, 0], Bs = [0, 0, 0], vT = [0, 0, 0], vB = [0, 0, 0];
    let e = 0, w = 0, s = 0, nn = 0, ve = 0, vw = 0, vs = 0, vn = 0;
    for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      const p = 3 * id(i, j, k);
      if (j === M) for (let d = 0; d < 3; d++) { T[d] += x[p + d]; vT[d] += v[p + d]; }
      if (j === 0) for (let d = 0; d < 3; d++) { Bs[d] += x[p + d]; vB[d] += v[p + d]; }
      if (i === M) { e += x[p]; ve += v[p]; } else if (i === 0) { w += x[p]; vw += v[p]; }
      if (k === M) { s += x[p + 2]; vs += v[p + 2]; } else if (k === 0) { nn += x[p + 2]; vn += v[p + 2]; }
    }
    const q = N * N, c = [0, 1, 2].map((d) => (T[d] - Bs[d]) / q), L = Math.hypot(c[0], c[1], c[2]) || 1e-9;
    const vL = [0, 1, 2].reduce((a, d) => a + ((vT[d] - vB[d]) / q) * c[d], 0) / L;
    return { largo: L / HL, vlargo: vL / HL, ancho: [(e - w) / q / (2 * D), (s - nn) / q / (2 * D)], vancho: [(ve - vw) / q / (2 * D), (vs - vn) / q / (2 * D)] };
  }

  function push(dx, dz, s) {
    for (let n = N * N; n < P_COUNT; n++) { const j = Math.floor(n / (N * N)) / M; v[3 * n] += dx * s * j; v[3 * n + 2] += dz * s * j; }
  }

  // al terminar de trepar en la dirección d: la red quedó dada vuelta (de cabeza y espejada en la
  // dirección en que iba). Se renombran las partículas para que la base vuelva a ser la capa 0; perm
  // dice, para cada nodo de la malla, qué partícula lo mueve (así la malla sigue dada vuelta)
  const perm = new Int32Array(P_COUNT).map((_, q) => q);
  function relabel(d) {
    const F = new Int32Array(P_COUNT);
    for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      F[id(i, j, k)] = d % 2 ? id(M - i, M - j, k) : id(i, M - j, M - k);
    }
    const tx = x.slice(), tv = v.slice();
    for (let q = 0; q < P_COUNT; q++) for (let c = 0; c < 3; c++) { x[3 * F[q] + c] = tx[3 * q + c]; v[3 * F[q] + c] = tv[3 * q + c]; }
    for (let q = 0; q < P_COUNT; q++) perm[q] = F[perm[q]];
  }
  const resetPerm = () => perm.forEach((_, q) => { perm[q] = q; });

  return { x, v, place, advance, settle, shapeError, measure, lectura, push, anchor, relabel, perm, resetPerm, get springs() { return NS; } };
}

// ---------- la pose planeada al trepar ----------
// Una columna vertebral (curva de Bézier) va de la base (B) a la cabeza (T), en el plano vertical de
// la dirección en que trepa: s hacia adelante, y hacia arriba, desde el centro de la celda de abajo.
// Cada pose dice dónde están B y T, hacia dónde apunta la columna en cada punta (0 = arriba, π/2 =
// adelante, π = abajo), el largo de sus manillas y el grosor de cada capa. Entre poses, cada número
// sigue una curva suave que no se pasa (cúbica monótona), así no hay frenazos en las poses.
// Al escalón (como una voltereta sobre las manos):
//   0      de pie, como siempre
//   0,26   estirado hacia arriba (+ estiron), más delgado
//   0,44   se inclina hacia adelante, la cabeza por encima del canto
//   K2     la cabeza se apoya arriba del escalón de lado (la columna llega horizontal): el cuerpo
//          abraza el canto como una L, sin doblarse sobre sí mismo
//   0,8    la cola se despega y pasa por encima, la cabeza rueda hacia adelante
//   1      de pie sobre el escalón, dado vuelta
// Por sobre una reja la cabeza no puede llegar horizontal: hace un arco alto y delgado y la apoya del
// otro lado ya de cabeza, y después pasa la cola por encima.
const K2 = 0.56, APOYO_REJA = 0.74;
const MEZCLA = 0.05;   // en cuántos segundos (más o menos) se pasa de la pose con que llega a la del plan
const PLAN = { tgt: new Float64Array(P_COUNT * 3), prev: new Float64Array(P_COUNT * 3), tv: new Float64Array(P_COUNT * 3),
  id: -1, tau: 0, dx0: new Float64Array(P_COUNT * 3), dv0: new Float64Array(P_COUNT * 3),
  ta: new Float64Array(P_COUNT * 3), a0: new Float64Array(P_COUNT * 3), a1: new Float64Array(P_COUNT * 3), a2: new Float64Array(P_COUNT * 3), k: new Float64Array(P_COUNT), glued: new Float64Array(P_COUNT), L: new Float64Array(NS), V: new Float64Array(CELLS.length) };
const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const DIRS4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// las perillas de la forma planeada (las afina tools/revisar-mov.mjs --plan)
export const PLANP = {
  sobre: 0.12,   // por sobre una reja: cuánto pasa la cara de adentro por encima
  flaco: 0.6,    // grosor del medio del arco por sobre una reja
  cola: 0.95,    // por sobre una reja: cuánto sube la cola (por sobre la reja) a medio camino
  arco: 1.15,    // al escalón: largo de las manillas cuando la cabeza llega arriba (más = más lejos del canto)
};
const kf = (ph, b, aB, hB, t, aT, hT, th) => [ph, b[0], b[1], aB, hB, t[0], t[1], aT, hT, ...th];
// alto del centro de la cabeza cuando rueda apoyada: su capa toca el piso de llegada (con un pelo de aire)
const headY = (h, th, aT) => h + (D * th + 0.015) * Math.sin(aT);
function keyframes(h, F, E) {
  const H = HL, L = H + E, P = Math.PI;
  const start = [kf(0, [0, 0], 0, H / 3, [0, H], 0, H / 3, [1, 1, 1, 1]), kf(F > 0 ? 0.22 : 0.26, [0, 0], 0, L / 3, [0, L], 0, L / 3, [1, 0.8, 0.72, 0.72])];
  const end = kf(1, [1, h + H], P, H / 3, [1, h], P, H / 3, [1, 1, 1, 1]);
  if (F > 0) {
    // por sobre una reja, como un salto de espaldas sobre la varilla: se inclina por encima, se
    // despega y pasa arqueado sobre ella, apoya la cabeza del otro lado (en APOYO_REJA) y la cola
    // cae encima. Despegue y bajada de la cabeza tienen tramos largos: cortos, dan un tirón.
    const up = F + PLANP.sobre + D * PLANP.flaco, f = PLANP.flaco;
    return [...start,
      kf(0.34, [0, 0], 0, 0.9, [0.45, Math.max(L, up + 0.8)], 0.9, 0.55, [1, 0.72, 0.68, 0.72]),
      kf(0.47, [-0.1, up * 0.7], 0.5, 0.7, [0.85, up + 0.75], 1.5, 0.6, [0.85, 0.65, 0.62, 0.7]),
      kf(0.56, [-0.15, up], 0.9, 0.55, [1.15, up], P - 0.9, 0.55, [0.8, f, f, 0.8]),
      kf(APOYO_REJA, [0.62, up + 0.55], 2.4, 0.5, [1, 0], P, 0.5, [0.8, 0.7, 0.7, 1]),
      end];
  }
  // después de apoyar la cabeza el cuerpo se endereza y gira en torno a ella, como en una vuelta de
  // carnero: la cola sube por detrás, pasa por arriba y queda encima
  // (la cabeza llega a K2 con velocidad 0: se apoya, no choca; su alto después es el de rodar)
  const tail = (aT, a, l) => { const ty = headY(h, 1, aT); return [1 - l * Math.sin(a), ty - l * Math.cos(a)]; };
  return [...start,
    kf(0.4, [0, 0], 0, 0.95, [0.5, Math.max(L, h + D + 0.6)], 1.15, 0.55, [1, 0.68, 0.66, 0.75]),
    kf(K2, [0, 0], 0, PLANP.arco, [1, headY(h, 1, P / 2)], P / 2, PLANP.arco * 0.65, [1, 0.6, 0.62, 1]),
    kf(0.72, tail(1.75, 1.45, 1.22), 1.2, 0.45, [1, headY(h, 1, 1.75)], 1.75, 0.45, [0.85, 0.7, 0.75, 1]),
    kf(0.85, tail(2.4, 2.25, 1.15), 2.1, 0.4, [1, headY(h, 1, 2.4)], 2.4, 0.4, [0.9, 0.85, 0.85, 1]),
    end];
}
// cúbica monótona (Fritsch–Carlson) por cada número de las poses, con velocidad 0 en las puntas
function interp(K, ph) {
  const n = K.length, out = new Array(K[0].length - 1);
  let i = 0; while (i < n - 2 && ph > K[i + 1][0]) i++;
  const x0 = K[i][0], x1 = K[i + 1][0], hx = x1 - x0, t = Math.max(0, Math.min(1, (ph - x0) / hx));
  for (let c = 1; c < K[0].length; c++) {
    const slope = (q) => (K[q + 1][c] - K[q][c]) / (K[q + 1][0] - K[q][0]);
    const tan = (q) => {
      if (q === 0 || q === n - 1) return 0;
      const a = slope(q - 1), b = slope(q);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const y0 = K[i][c], y1 = K[i + 1][c], m0 = tan(i) * hx, m1 = tan(i + 1) * hx;
    const t2 = t * t, t3 = t2 * t;
    out[c - 1] = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
  }
  return out;
}
const KCACHE = new Map();
function spine(ph, h, E, F) {
  const key = `${h},${E},${F},${PLANP.sobre},${PLANP.flaco},${PLANP.cola},${PLANP.arco}`;
  let K = KCACHE.get(key);
  if (!K) { K = keyframes(h, F, E); KCACHE.set(key, K); }
  const [bs, by, aB, hB, ts, ty, aT, hT, ...th] = interp(K, ph);
  // con la cabeza apoyada, rueda sobre el piso
  const tyy = ph >= K2 && F <= 0 ? headY(h, th[3], aT) : ty;
  return { b: [bs, by], t: [ts, tyy], aB, aT, hB, hT, th };
}
// La red se pone como los puntos de control de la forma, no como muestras de ella: la malla es la
// curva de Bézier de las partículas, así que si la capa j de la red es el punto de control j de la
// columna, el centro de la malla sigue la columna exacta (y no la corta por dentro en las curvas).
// Cada capa se ensancha sobre su propia normal; las del medio adelgazan cuando la columna se alarga
// (no gana volumen), y la que está apoyada queda ancha.
const ctrlNormals = (P) => [[P[0], P[1]], [P[0], P[2]], [P[1], P[3]], [P[2], P[3]]].map(([a, b]) => {
  const ts = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(ts, ty) || 1;
  return [ty / l, -ts / l];   // la tangente girada hacia adelante
});
function bezLen(P) {
  let L = 0, ps = P[0][0], py = P[0][1];
  for (let q = 1; q <= 12; q++) {
    const t = q / 12, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    const s = w[0] * P[0][0] + w[1] * P[1][0] + w[2] * P[2][0] + w[3] * P[3][0], y = w[0] * P[0][1] + w[1] * P[1][1] + w[2] * P[2][1] + w[3] * P[3][1];
    L += Math.hypot(s - ps, y - py); ps = s; py = y;
  }
  return L;
}
function volteretaPose(ph, cl, B, out) {
  const [dx, dz] = DIRS4[cl.d];
  const sp = spine(ph, cl.h, B.estiron, cl.F);
  const P = [sp.b, [sp.b[0] + sp.hB * Math.sin(sp.aB), sp.b[1] + sp.hB * Math.cos(sp.aB)], [sp.t[0] - sp.hT * Math.sin(sp.aT), sp.t[1] - sp.hT * Math.cos(sp.aT)], sp.t];
  const nrm = ctrlNormals(P), th = sp.th;
  for (let j = 0; j < N; j++) for (let k2 = 0; k2 < N; k2++) for (let i = 0; i < N; i++) {
    const n = id(i, j, k2), r = REST[n];
    const a = (r[0] * dx + r[2] * dz) * th[j], l = (-r[0] * dz + r[2] * dx) * th[j];   // adelante y de lado
    const s = P[j][0] + a * nrm[j][0], y = P[j][1] + a * nrm[j][1];
    out[3 * n] = cl.x0 + s * dx - l * dz;
    out[3 * n + 1] = cl.y0 + y;
    out[3 * n + 2] = cl.z0 + s * dz + l * dx;
  }
}

// ---------- la pose planeada al encaramarse ----------
// Medio escalón o reja de 0,5: como una oruga, sin darse vuelta. La base es una curva en el plano
// (s, y) que va de la cola (Bk) al frente (Fr), y las capas se apilan sobre su normal. En la primera
// mitad el frente sube, pasa por encima del borde y se apoya del otro lado; en la segunda, lo mismo
// la cola. La curva se levanta lo justo para no tocar el borde, y si se estira el cuerpo se aplana
// (para no ganar volumen).
// suave en posición, velocidad y aceleración (la cúbica da un salto de aceleración en las puntas)
const sm5 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * t * (t * (6 * t - 15) + 10); };
export const RTD = [0.4, 0.2, 0.6];   // cuánto duran subir y bajar (cada uno), y cuándo empieza a avanzar y cuánto dura
function rtd(p0, p1, Y, t) {   // sube, avanza y baja, con los tramos traslapados
  const rise = sm5(t / RTD[0]), fwd = sm5((t - RTD[1]) / RTD[2]), down = sm5((t - 1 + RTD[0]) / RTD[0]);
  return [p0[0] + (p1[0] - p0[0]) * fwd, p0[1] + (Y - p0[1]) * rise + (p1[1] - Y) * down];
}
const STACK = 0.35;   // cuánto siguen las capas la normal de la curva (0: derecho hacia arriba)
function orugaPose(ph, cl, out) {
  const [dx, dz] = DIRS4[cl.d], h = cl.h, ob = Math.max(h, cl.F), Y = ob + 0.16;
  const Fr = rtd([D, 0], [1 + D, h], Y, Math.min(1, ph / 0.5));
  const Bk = rtd([-D, 0], [1 - D, h], Y, Math.max(0, (ph - 0.5) / 0.5));
  const ds = Fr[0] - Bk[0], dy = Fr[1] - Bk[1];
  let lift = 0;
  if (0.5 > Bk[0] + 0.02 && 0.5 < Fr[0] - 0.02) {
    const t = (0.5 - Bk[0]) / ds;
    lift = Math.max(0, (ob + 0.1 - Bk[1] - dy * t) / (3 * t * (1 - t)));
  }
  // la curva de la base es la de Bézier de la fila de abajo: sus cuatro partículas son sus puntos de
  // control (a tercios, más el levante), así la malla pasa justo por donde se planeó
  const C = [0, 1, 2, 3].map((q) => [Bk[0] + (ds * q) / 3, Bk[1] + (dy * q) / 3 + (q === 1 || q === 2 ? lift : 0)]);
  const nrm = ctrlNormals(C).map(([ns, ny]) => {
    // las capas, sobre la normal pero enderezadas hacia arriba (si no, el frente se va de bruces);
    // ctrlNormals gira hacia adelante: acá la normal es hacia arriba
    const a = -ns * STACK, b = -ny * STACK + (1 - STACK);
    const l = Math.hypot(a, b); return [a / l, b / l];
  });
  const th = Math.max(0.5, Math.min(1, (2 * D) / bezLen(C)));
  for (let n = 0; n < P_COUNT; n++) {
    const r = REST[n], j = Math.floor(n / (N * N));
    const a = r[0] * dx + r[2] * dz, l = -r[0] * dz + r[2] * dx, q = Math.round(((a + D) / (2 * D)) * M);
    const up = j * SY * th, s = C[q][0] + nrm[q][0] * up, y = C[q][1] + nrm[q][1] * up;
    out[3 * n] = cl.x0 + s * dx - l * dz;
    out[3 * n + 1] = cl.y0 + y;
    out[3 * n + 2] = cl.z0 + s * dz + l * dx;
  }
}
export function planPose(ph, cl, B, out) {
  if (cl.kind === 'oruga') orugaPose(ph, cl, out); else volteretaPose(ph, cl, B, out);
}
// lo que está apoyado (se agarra fuerte): al trepar, la base hasta que la cabeza se apoya y después
// la cabeza; al encaramarse, la fila de atrás de la base mientras avanza el frente, y después la de adelante
// Cuánto está pegada cada partícula a su pose (0 = músculo, 1 = agarre). Al pasar el apoyo de una
// punta a la otra, el agarre entra y sale en un tramo corto: de golpe, la punta que se apoya da un
// tirón (lo que el músculo dejaba atrasado se corrige en un cuadro).
function planGlued(ph, cl, out) {
  const [dx, dz] = DIRS4[cl.d];
  const ramp = (a, b) => { const t = Math.max(0, Math.min(1, (ph - a) / (b - a))); return t * t * (3 - 2 * t); };
  const touch = cl.kind === 'oruga' ? 0.5 : cl.F > 0 ? APOYO_REJA : K2;
  const on = ramp(touch - 0.01, touch + 0.07), off = 1 - ramp(touch - 0.03, touch + 0.03);
  for (let n = 0; n < P_COUNT; n++) {
    const j = Math.floor(n / (N * N));
    if (cl.kind === 'oruga') {
      const a = REST[n][0] * dx + REST[n][2] * dz;
      out[n] = j !== 0 ? 0 : a < -D + 0.01 ? off : a > D - 0.01 ? on : 0;
    } else out[n] = j === 0 ? off : j === M ? on : 0;
  }
}

// el contexto de la física de la grilla para la red: qué celdas son del cuerpo y a qué altura está su piso
// (en una plataforma que viaja, el cuerpo va entre dos celdas: son suyas las que pisa, con el piso de
// la plataforma; si no, la mitad que queda sobre la lava se le caía)
export function bodyContext(b) {
  let cells = [[b.cx, b.cz]];
  if (b.dir >= 0) { const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][b.dir]; cells.push([b.cx + d[0], b.cz + d[1]]); }
  if (b.ox || b.oz) {
    const p = pose(b), w = ANCHO / 2;
    cells = [];
    for (let z = Math.floor(p.z - w); z <= Math.floor(p.z + w); z++) for (let x = Math.floor(p.x - w); x <= Math.floor(p.x + w); x++) cells.push([x, z]);
  }
  const floor = b.air ? (b.dir >= 0 && b.u >= 0.5 ? b.h1 : b.h0) : b.y;
  // en un salto con rebote (fisica.js), la gelatina va pegada a la base mientras sube y se suelta al
  // bajar: cae sola y se aplasta al llegar según lo alto que llegó (si fuera pegada todo el arco, la
  // base frena la caída y el aplastón casi no cambia con el largo del salto)
  const suelta = !!(b.salto && b.salto.libre && b.vy <= 0);
  const climb = b.climb ? { id: b.climbId, kind: b.kind, d: b.dir, x0: b.cx + 0.5, z0: b.cz + 0.5, y0: b.h0, h: b.h1 - b.h0, F: b.fence, ph: Math.min(1, b.u) } : null;
  return { cells, air: b.air || suelta, floor, climb };
}

// ---------- la malla ----------
const PINK = '#f08fb1', DARK = '#3b3640', WHITE = '#fff8f2', MOUTH = '#c94a73', CHEEK = '#f6b3c9';
function colored(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
  return geo;
}
function roundedCube(n = 14, r = 0.17) {
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    inner.set(Math.max(-0.5 + r, Math.min(0.5 - r, v.x)), Math.max(-0.5 + r, Math.min(0.5 - r, v.y)), Math.max(-0.5 + r, Math.min(0.5 - r, v.z)));
    const d = v.clone().sub(inner);
    if (d.lengthSq() > 1e-9) v.copy(inner).add(d.normalize().multiplyScalar(r));
    p.setXYZ(i, v.x, v.y + 0.5, v.z);
  }
  return mergeVertices(colored(g, PINK));
}
// la cara: láminas de una sola cara apenas delante del frente (si fueran cajitas, cuando la cara queda
// atrás se verían a través del cubo en la silueta)
function face() {
  const parts = [];
  const piece = (w, h, px, py, col, dz = 0) => { const b = new THREE.PlaneGeometry(w, h, 2, 2); b.translate(px, py, 0.506 + dz); parts.push(colored(b, col)); };
  for (const px of [-0.18, 0.18]) { piece(0.09, 0.17, px, 0.6, DARK); piece(0.035, 0.05, px + 0.02, 0.64, WHITE, 0.003); }
  piece(0.14, 0.05, 0, 0.42, MOUTH);
  for (const px of [-0.31, 0.31]) piece(0.12, 0.06, px, 0.47, CHEEK);
  return parts;
}

export function createSoft(scene, map) {
  const cubo = roundedCube(), geo = mergeGeometries([cubo, ...face()]);
  geo.scale(ANCHO, 1, ANCHO);
  const pos = geo.attributes.position, nv = pos.count;
  // cada vértice: sus pesos de Bernstein en x, y, z (4 por eje; fuera de la red se extrapola)
  const bern = (t) => { const r = 1 - t; return [r * r * r, 3 * t * r * r, 3 * t * t * r, t * t * t]; };
  const WX = new Float32Array(nv * 4), WY = new Float32Array(nv * 4), WZ = new Float32Array(nv * 4);
  for (let q = 0; q < nv; q++) {
    WX.set(bern((pos.getX(q) + D) / (2 * D)), 4 * q);
    WY.set(bern(pos.getY(q) / HL), 4 * q);
    WZ.set(bern((pos.getZ(q) + D) / (2 * D)), 4 * q);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  scene.add(mesh);
  const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#a8466d', transparent: true, opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false }));
  ghost.frustumCulled = false; ghost.renderOrder = 10;
  scene.add(ghost);

  const lat = createLattice(map);
  let prev = null, lastV = 0, climbing = null, prevPh = 0;

  function reset(b, B, g) {
    lat.settle(B, g);
    const p = pose(b);
    lat.place(p.x, p.y, p.z); lat.resetPerm(); climbing = null;
    PLAN.id = -1;   // el plan es uno solo para el módulo: sin esto, el primer escalón tras volver a empezar
                    // (que tiene el mismo número que el último de antes) se saltaba la mezcla de entrada
    for (let n = 0; n < N * N; n++) { lat.anchor[2 * n] = REST[n][0]; lat.anchor[2 * n + 1] = REST[n][2]; }
    prev = { x: p.x, z: p.z, floor: bodyContext(b).floor };
  }
  // un paso de la física de la grilla ya hecho: la base la siguió de prev a ahora
  function simulate(dt, b, ev, B, g, dirs) {
    const p = pose(b), ctx = bodyContext(b), now = { x: p.x, z: p.z, floor: ctx.floor };
    if (!prev) prev = now;
    // terminó de trepar (o empezó otro escalón): la red quedó dada vuelta, se renombra
    if (climbing && (!ctx.climb || ctx.climb.id !== climbing.id)) { if (climbing.kind === 'voltereta') lat.relabel(climbing.d); climbing = null; }
    if (ctx.climb) {
      if (!climbing) { climbing = { id: ctx.climb.id, d: ctx.climb.d, kind: ctx.climb.kind }; prevPh = 0; }
      ctx.climb.ph0 = prevPh; ctx.climb.ph1 = ctx.climb.ph; prevPh = ctx.climb.ph;
    }
    for (const e of ev) if (e.t === 'chocar' && lastV < 0.1) lat.push(dirs[e.dir][0], dirs[e.dir][1], 2.2 * B.empujon);
    if (!lat.advance(dt, B, g, prev, now, ctx)) reset(b, B, g);
    lastV = Math.hypot(p.vx, p.vz);
    prev = now;
    b.gel = lat.lectura();   // lo que lee el rebote en el paso siguiente
  }
  function draw() {
    const a = pos.array, X = lat.x, perm = lat.perm;
    for (let q = 0; q < nv; q++) {
      let px = 0, py = 0, pz = 0;
      for (let j = 0; j < N; j++) {
        const wy = WY[4 * q + j];
        for (let k = 0; k < N; k++) {
          const wyz = wy * WZ[4 * q + k];
          for (let i = 0; i < N; i++) { const w = wyz * WX[4 * q + i], n = 3 * perm[id(i, j, k)]; px += w * X[n]; py += w * X[n + 1]; pz += w * X[n + 2]; }
        }
      }
      a[3 * q] = px; a[3 * q + 1] = py; a[3 * q + 2] = pz;
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  const settle = (B, g) => lat.settle(B, g);
  // para revisar la malla (tools/revisar-mov.mjs): dónde está cada vértice dentro de la red, en [0, 1]
  const restU = new Float32Array(nv * 3);
  for (let q = 0; q < nv; q++) { restU[3 * q] = (pos.getX(q) + D) / (2 * D); restU[3 * q + 1] = pos.getY(q) / HL; restU[3 * q + 2] = (pos.getZ(q) + D) / (2 * D); }
  return { mesh, ghost, lattice: lat, reset, simulate, draw, settle, restU, nCubo: cubo.attributes.position.count, get state() { return lat.measure(); } };
}
