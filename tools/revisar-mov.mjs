// Revisa el cubo con física cuadro por cuadro (a 60 por segundo), sin navegador, en recorridos por el
// mapa de prueba de movimiento. Por cada recorrido dice lo peor que pasó y cuándo:
//   - se mete: cuánto se mete la malla (lo que se ve) en un bloque, el suelo o una reja (el cuerpo;
//     la cara, los ojos y la boca, aparte);
//   - ladeo y alto (fuera de las trepadas): cuánto se corre la tapa respecto de la base (en celdas) y
//     lo más bajo que queda (respecto del alto en reposo): qué tan lejos lo tira el movimiento;
//   - pliegue: el volumen local más chico de la malla respecto del de reposo (menos de 0 = la malla
//     se dio vuelta sobre sí misma; cerca de 0 = un pliegue o una arruga);
//   - tirón: la mayor aceleración de un vértice (un salto de un cuadro a otro se ve como un tirón).
// Uso: node tools/revisar-mov.mjs [recorrido…] [--detalle] (sin nombres, todos)
//      --detalle lista los cuadros malos; --ventana 1.8,2.1 lista todos los cuadros entre esos segundos
//      --perillas '{"flaco":0.5}' cambia PLANP (la forma de las poses planeadas) antes de revisar
//      node tools/revisar-mov.mjs --plan   revisa solo las poses planeadas de trepar y encaramarse
//                                          (sin física): lo mismo, fase por fase
import * as THREE from 'three';
import { makeMap, ZIGZAG } from '../prueba/mapa.js';
import { recorrer, tramosDe, teclas, guion } from '../prueba/bot.js';
import { createBody, step, pose, PARAMS, DIRS } from '../prueba/fisica.js';
import { createSoft, BLANDO, planPose, PLANP } from '../prueba/blando.js';

// recorridos: [celda de partida, teclas] (como mov: en tools/ver.mjs). Desde el 14-dic el cubo se
// mueve a toques: «E0.5» aprieta E medio segundo (un toque: una celda), «E*4/0.3» son 4 toques de E,
// uno cada 0,3 s (sin /, cada 0,18), «_1» espera un segundo (prueba/bot.js, teclas)
export const RECORRIDOS = {
  'escalon-E': [[10, 2], 'E0.05,_1.6'],
  'escalon-O': [[12, 2], 'O0.05,_1.6'],
  'escalon-S': [[11, 1], 'S0.05,_1.6'],
  'escalon-N': [[5, 21], 'N0.05,_1.6'],
  'escalon-lanzado': [[5, 2], 'E*6,_1.6'],
  'escalera': [[1, 2], 'E*9/0.6,_1'],
  'medios': [[14, 4], 'E*9/0.4,_1'],
  'medio-y-15': [[22, 4], 'E*3/0.4,_1'],
  'rejas-E': [[12, 20], 'E*12/0.35,_1'],
  'rejas-S': [[24, 19], 'S*3/0.6,_1'],
  'caida-meseta': [[6, 2], 'E*3,_1.5'],
  'muro': [[5, 8], 'S0.05,_0.6,S0.05,_1'],
  'pista': [[0, 6], 'E*14,_2,O*2,_1.5'],
  'giros': [[12, 6], 'E*2,S*2,O*2,N*2,_1.5'],
  'postes': [[3, 11], 'S0.15,E*5,S*2,O*4,_1.5'],
  'contra-poste': [[3, 10], 'S*2,_1'],
  'contra-muro': [[8, 4], 'S*5,_1.2'],
  'choca-y-dobla': [[3, 10], 'S*2,E*2,_1.2'],
  // el zigzag pintado, como lo juega el bot (prueba/bot.js) tocando a tiempo: los frenos, giros y
  // salidas más bruscos que permiten los valores
  'zigzag': [ZIGZAG[0], (P) => [...recorrer(tramosDe(ZIGZAG), 'a tiempo', P, MAP, ZIGZAG[0]).teclas, [-1, 360]]],
  // saltos (espacio, J): «J» justo en el momento de pasar por un centro (prueba/bot.js, guion)
  'saltos': [[2, 7], (P) => [...guion('E,J,J,J,J', P, MAP, [2, 7]), [-1, 360]]],
  'zanjas-saltando': [[15, 13], (P) => [...guion('E,J,J,J,J', P, MAP, [15, 13]), [-1, 360]]],
  'salto-a-escalon': [[11, 6], (P) => [...guion('N,J,J', P, MAP, [11, 6]), [-1, 360]]],
  // el parque de plataformas (las teclas empiezan a los 0,5 s del reloj del mundo, tras el reposo)
  'plataforma': [[30, 2], '_0.65,E0.02,_2.45,E0.02,_1'],        // sube a la que para, viaja y baja del otro lado
  // le cae encima con un salto de 2 mientras viaja (aterriza a los 2,07 s del mundo; las teclas parten a los 0,5)
  'plataforma-salto': [[28, 2], (P) => [[-1, 155], ...guion('E,J,J', P, MAP, [28, 2]), [-1, 600]]],
  'ascensor': [[42, 3], 'E0.02,_3.6,E0.02,_1'],                  // sube al ascensor abajo, sube 3 y baja a la meseta
  'resorte': [[52, 9], 'E0.02,_2'],                              // lo lanza a una meseta de 2
  'resortes-cadena': [[52, 11], 'E0.02,_2.5'],                   // de un resorte a otro
  'hielo': [[41, 9], 'E0.02,_3'],                                // resbala nueve celdas y para al salir
  'hielo-poste': [[44, 8], 'S0.02,_1.5'],                        // resbala contra un poste
  'cinta': [[29, 8], 'S0.02,_1.2,S0.02,_1'],                     // la cinta lo lleva y se baja de lado
  'golpe-aplastador': [[54, 16], 'E0.02,_2'],                    // quieto bajo un aplastador: lo golpea y lo empuja
  'golpe-pinchos': [[28, 18], 'E*3/0.3,_1.5'],                   // entra a unos pinchos fijos y lo empujan atrás
  'aplasta-bicho': [[28, 23], (P) => [...guion('E,J,J,J', P, MAP, [28, 23]), [-1, 360]]],
  // el rebote (estación B): el salto sale de cuánto se aplasta la gelatina; «B» es espacio en el fondo
  // del próximo aplastón (prueba/bot.js, guion)
  'rebote-caida': [[40, 23], (P) => [...guion('E,_0.6,E,_1.2,E,B,J', P, MAP, [40, 23]), [-1, 360]]],   // baja 2 y rebota 3 sobre la lava, y otra vez
  'rebote-cadena': [[40, 25], (P) => [...guion('E,J,J,J,J', P, MAP, [40, 25]), [-1, 360]]],            // salto de 1 y rebotes de 2, 3 y 3
  'rebote-muro': [[46, 27], (P) => [...guion('E,_0.18,E,_0.18,E,_0.18,E,B,J', P, MAP, [46, 27]), [-1, 360]]],                // choca, rebota 3 hacia atrás, y otra vez
};

const MAP = makeMap(), map = MAP;
const FT = 0.035;   // media reja de grosor, como se dibuja
// cuánto se mete el punto en lo sólido (0 si no)
function depth(px, py, pz, map = MAP) {
  let worst = 0;
  const alto = map.solido || map.height;   // (lo que el cubo blando toma por sólido: sin los aplastadores)
  const ix = Math.floor(px), iz = Math.floor(pz), H = alto(ix, iz);
  if (py < H) {
    let d = H - py;
    for (const [dx, dz, dist] of [[-1, 0, px - ix], [1, 0, ix + 1 - px], [0, -1, pz - iz], [0, 1, iz + 1 - pz]]) if (alto(ix + dx, iz + dz) <= py) d = Math.min(d, dist);
    worst = d;
  }
  for (const f of map.fences) {
    const [c, o] = f.axis === 'x' ? [px, pz] : [pz, px];
    if (Math.abs(c - f.at) >= FT || o < f.from || o > f.from + 1) continue;
    const [a, b] = f.axis === 'x' ? [[f.at - 1, f.from], [f.at, f.from]] : [[f.from, f.at - 1], [f.from, f.at]];
    const top = Math.max(alto(...a), alto(...b)) + f.F;
    if (py < top) worst = Math.max(worst, Math.min(top - py, FT - Math.abs(c - f.at)));
  }
  return worst;
}
// el volumen local de la deformación en el vértice q (determinante de la jacobiana), sobre el de reposo
const bern = (t) => { const r = 1 - t; return [r * r * r, 3 * t * r * r, 3 * t * t * r, t * t * t]; };
const dbern = (t) => { const r = 1 - t; return [-3 * r * r, 3 * r * r - 6 * t * r, 6 * t * r - 3 * t * t, 3 * t * t]; };
function jac(soft, q, rest, X = soft.lattice.x, perm = soft.lattice.perm) {
  const U = soft.restU;
  const bx = bern(U[3 * q]), by = bern(U[3 * q + 1]), bz = bern(U[3 * q + 2]);
  const dx = dbern(U[3 * q]), dy = dbern(U[3 * q + 1]), dz = dbern(U[3 * q + 2]);
  const J = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
    const n = 3 * perm[j * 16 + k * 4 + i];
    const wu = dx[i] * by[j] * bz[k], wv = bx[i] * dy[j] * bz[k], ww = bx[i] * by[j] * dz[k];
    for (let c = 0; c < 3; c++) { J[c] += wu * X[n + c]; J[3 + c] += wv * X[n + c]; J[6 + c] += ww * X[n + c]; }
  }
  const det = J[0] * (J[4] * J[8] - J[5] * J[7]) - J[1] * (J[3] * J[8] - J[5] * J[6]) + J[2] * (J[3] * J[7] - J[4] * J[6]);
  return det / rest;
}

export function revisar(nombre, { B = BLANDO, P = PARAMS, detalle = false } = {}) {
  const [[x0, z0], seq] = RECORRIDOS[nombre];
  const soft = createSoft(new THREE.Scene(), map), body = createBody(map, x0, z0);
  soft.reset(body, B, P.gravedad);
  const SUB = 1 / 240, FR = 1 / 60;
  const nv = soft.restU.length / 3, pos = soft.mesh.geometry.attributes.position.array, ncubo = soft.nCubo;
  let rest = null;
  const res = { mete: [0, 0, ''], cara: [0, 0], pliegue: [9, 0], tiron: [0, 0], ladeo: [0, 0], alto: [9, 0], marcos: [] };
  let p1 = null, p2 = null, t = 0;
  const frame = (key) => {
    soft.draw();
    if (rest === null) { rest = 1; rest = jac(soft, 0, 1); }   // en reposo es parejo: basta un vértice
    // el cuerpo y la cara aparte: los ojos y la boca son láminas 6 mm por fuera de la red, que no
    // chocan (empujar la red desde ellos la descompone); con el cuerpo pegado a un muro, se meten
    let mete = 0, where = '', cara = 0, pl = 9, tir = 0, tirAt = '';
    for (let q = 0; q < nv; q++) {
      const d = depth(pos[3 * q], pos[3 * q + 1], pos[3 * q + 2]);
      if (q >= ncubo) cara = Math.max(cara, d);
      else if (d > mete) { mete = d; where = `${pos[3 * q].toFixed(2)},${pos[3 * q + 1].toFixed(2)},${pos[3 * q + 2].toFixed(2)}`; }
    }
    let plAt = '';
    for (let q = 0; q < nv; q += 3) { const j = jac(soft, q, rest); if (j < pl) { pl = j; plAt = `u ${soft.restU[3 * q].toFixed(2)},${soft.restU[3 * q + 1].toFixed(2)},${soft.restU[3 * q + 2].toFixed(2)}`; } }
    if (p2) for (let q = 0; q < nv * 3; q += 3) {
      const a = Math.hypot(pos[q] - 2 * p1[q] + p2[q], pos[q + 1] - 2 * p1[q + 1] + p2[q + 1], pos[q + 2] - 2 * p1[q + 2] + p2[q + 2]) / (FR * FR);
      if (a > tir) { tir = a; const U = soft.restU; tirAt = `u ${U[q].toFixed(2)},${U[q + 1].toFixed(2)},${U[q + 2].toFixed(2)}`; }
    }
    p2 = p1; p1 = pos.slice();
    if (mete > res.mete[0]) res.mete = [mete, t, where];
    if (cara > res.cara[0]) res.cara = [cara, t];
    // cuánto se ladea (la tapa respecto de la base, en celdas) y cuánto se aplasta (alto / el de reposo)
    const st = soft.state, lad = Math.hypot(st.lean[0], st.lean[1]);
    if (!body.climb && lad > res.ladeo[0]) res.ladeo = [lad, t];
    if (!body.climb && st.alto < res.alto[0]) res.alto = [st.alto, t];
    if (pl < res.pliegue[0]) res.pliegue = [pl, t];
    if (tir > res.tiron[0]) res.tiron = [tir, t];
    if (detalle) res.marcos.push({ t: +t.toFixed(3), mete: +mete.toFixed(3), cara: cara > 0.005 ? +cara.toFixed(3) : undefined, pliegue: +pl.toFixed(2), tiron: Math.round(tir), donde: tir > 300 ? tirAt : undefined, metido: mete > 0.005 ? where : undefined, plegado: pl < 0.3 ? plAt : undefined, estado: body.climb ? `${body.kind} ${body.u.toFixed(2)}` : body.air ? 'aire' : body.dir >= 0 ? 'va' : 'quieto' });
  };
  // medio segundo quieto antes, como en la página
  for (let k = 0; k < 120; k++) soft.simulate(SUB, body, step(body, map, -1, SUB, P), B, P.gravedad, DIRS);
  // las teclas, paso a paso (de 1/240 s): «E0.5,_1» en cuadros enteros, o [[dirección, pasos]…]
  const wants = [];
  const tramos = typeof seq === 'function' ? seq(P) : typeof seq === 'string'
    ? teclas(seq).map(([k, secs]) => [k, Math.round(secs * 240)]) : seq;
  for (const [want, n] of tramos) for (let k = 0; k < n; k++) wants.push(want);
  for (let i = 0; i < wants.length; i += 4) {
    for (let k = i; k < i + 4; k++) soft.simulate(SUB, body, step(body, map, wants[Math.min(k, wants.length - 1)], SUB, P), B, P.gravedad, DIRS);
    t += FR; frame();
  }
  return res;
}

// las poses planeadas solas, en un mapa chico: el cubo en la celda (0, 0), yendo al este
export function revisarPlan() {
  const out = [];
  const casos = { escalon: [{ '1,0': 1 }, 0, 'voltereta', 1], reja1: [{}, 1, 'voltereta', 0], medio: [{ '1,0': 0.5 }, 0, 'oruga', 0.5], reja5: [{}, 0.5, 'oruga', 0] };
  for (const [nombre, [cells, F, kind, h]] of Object.entries(casos)) {
    const m = {
      inside: () => true, height: (x, z) => cells[`${x},${z}`] ?? 0,
      fences: F ? [{ axis: 'x', at: 1, from: 0, F }] : [],
    };
    const soft = createSoft(new THREE.Scene(), m), nv = soft.restU.length / 3, U = soft.restU;
    const X = new Float64Array(64 * 3), perm = Int32Array.from({ length: 64 }, (_, q) => q);
    const cl = { kind, d: 1, x0: 0.5, z0: 0.5, y0: 0, h, F };
    let rest = null, worst = [0, 0], fold = [9, 0], rows = [];
    for (let k = 0; k <= 200; k++) {
      const ph = k / 200;
      planPose(ph, cl, BLANDO, X);
      if (rest === null) rest = jac(soft, 0, 1, X, perm);
      let mete = 0, pl = 9, plAt = '';
      for (let q = 0; q < nv; q++) {
        const b = [bern(U[3 * q]), bern(U[3 * q + 1]), bern(U[3 * q + 2])];
        let px = 0, py = 0, pz = 0;
        for (let j = 0; j < 4; j++) for (let kk = 0; kk < 4; kk++) for (let i = 0; i < 4; i++) {
          const w = b[0][i] * b[1][j] * b[2][kk], n = 3 * (j * 16 + kk * 4 + i);
          px += w * X[n]; py += w * X[n + 1]; pz += w * X[n + 2];
        }
        mete = Math.max(mete, depth(px, py, pz, m));
        if (q % 3 === 0) { const dj = jac(soft, q, rest, X, perm); if (dj < pl) { pl = dj; plAt = `u ${U[3 * q].toFixed(2)},${U[3 * q + 1].toFixed(2)},${U[3 * q + 2].toFixed(2)}`; } }
      }
      if (mete > worst[0]) worst = [mete, ph];
      if (pl < fold[0]) fold = [pl, ph, plAt];
      if (k % 10 === 0) rows.push(`${ph.toFixed(2)}:${mete.toFixed(3)}/${pl.toFixed(2)}`);
    }
    // el tirón del plan: la aceleración de las partículas planeadas cuadro a cuadro, a la duración real
    const dur = kind === 'oruga' ? PARAMS.encaramar : PARAMS.trepar, dp = 1 / 60 / dur;
    const A = new Float64Array(192), Bq = new Float64Array(192), C = new Float64Array(192);
    let tir = [0, 0];
    for (let ph = dp; ph <= 1 - dp; ph += dp / 2) {
      planPose(ph - dp, cl, BLANDO, A); planPose(ph, cl, BLANDO, Bq); planPose(ph + dp, cl, BLANDO, C);
      for (let q = 0; q < 192; q += 3) {
        const a = Math.hypot(A[q] - 2 * Bq[q] + C[q], A[q + 1] - 2 * Bq[q + 1] + C[q + 1], A[q + 2] - 2 * Bq[q + 2] + C[q + 2]) * 3600;
        if (a > tir[0]) tir = [a, ph];
      }
    }
    out.push(`${nombre.padEnd(8)} se mete ${worst[0].toFixed(3)} (fase ${worst[1].toFixed(3)}) · pliegue ${fold[0].toFixed(2)} (fase ${fold[1].toFixed(3)}, ${fold[2]}) · tirón ${Math.round(tir[0])} (fase ${tir[1].toFixed(3)})\n   ${rows.join(' ')}`);
  }
  return out.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), val = (o) => { const i = args.indexOf(o); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const pk = val('--perillas'); if (pk) Object.assign(PLANP, JSON.parse(pk));
  const vt = val('--ventana'), detalle = vt ? vt.split(',').map(Number) : args.includes('--detalle');
  if (args.includes('--plan')) { console.log(revisarPlan()); process.exit(0); }
  const names = args.filter((a) => !a.startsWith('--'));
  for (const n of names.length ? names : Object.keys(RECORRIDOS)) {
    const r = revisar(n, { detalle });
    console.log(`${n.padEnd(16)} se mete ${r.mete[0].toFixed(3)} (${r.mete[1].toFixed(2)} s en ${r.mete[2]}; la cara ${r.cara[0].toFixed(3)}) · pliegue ${r.pliegue[0].toFixed(2)} (${r.pliegue[1].toFixed(2)} s) · tirón ${Math.round(r.tiron[0])} (${r.tiron[1].toFixed(2)} s) · ladeo ${r.ladeo[0].toFixed(2)} · alto ${r.alto[0].toFixed(2)}`);
    if (detalle) for (const m of r.marcos) if (detalle === true ? m.mete > 0.005 || m.pliegue < 0.3 || m.tiron > 400 : m.t >= detalle[0] && m.t <= detalle[1]) console.log('   ', JSON.stringify(m));
  }
}
