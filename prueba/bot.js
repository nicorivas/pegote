// Jugadores de prueba para la física de la grilla (fisica.js), que se mueve a toques: recorren un
// camino de tramos rectos y dicen cuánto tardan y qué teclas apretaron. Puro: lo usan la página (el
// mejor tiempo posible del zigzag), tools/zigzag.mjs y las pruebas. Tres maneras de tocar:
//   - 'a tiempo': toca la celda siguiente apenas cabe en la cola (el mejor: nunca para entre medio);
//   - 'parando': toca la celda siguiente recién cuando quedó quieto (toque, para, toque…);
//   - un número T: toca una celda cada T s, como quien lleva el pulso; si la cola está llena, ese
//     toque se pierde (y el cubo se sale del camino o para antes).
import { createBody, step, proximoCentro, reboteAqui, PARAMS, DIRS, SALTO } from './fisica.js';
import { createSoft, BLANDO } from './blando.js';

const DT = 1 / 240;

// los tramos rectos de un camino de celdas vecinas: [dirección, celdas]
export function tramosDe(celdas) {
  const out = [];
  for (let i = 1; i < celdas.length; i++) {
    const dx = celdas[i][0] - celdas[i - 1][0], dz = celdas[i][1] - celdas[i - 1][1];
    const d = DIRS.findIndex(([a, b]) => a === dx && b === dz);
    if (out.length && out[out.length - 1][0] === d) out[out.length - 1][1]++;
    else out.push([d, 1]);
  }
  return out;
}

// teclas escritas: «E0.5,E*3/0.2,_1» → [[dirección o -1, segundos]…]. «E0.5» aprieta E medio segundo
// (un toque: una celda), «E*3/0.2» son 3 toques de E, uno cada 0,2 s (sin /, cada 0,18: lo más
// rápido que sigue con los valores de partida), «_1» no aprieta nada un segundo. N E S O son norte,
// este, sur y oeste; J es espacio (saltar). Lo usan tools/ver.mjs (mov:…), tools/revisar-mov.mjs y
// las pruebas
const LETRA = { N: 0, E: 1, S: 2, O: 3, J: SALTO, _: -1 };
export function teclas(seq) {
  const out = [];
  for (const tok of seq.split(',')) {
    const k = LETRA[tok[0]], m = tok.match(/^.\*(\d+)(?:\/([\d.]+))?$/);
    if (!m) { out.push([k, Number(tok.slice(1))]); continue; }
    const T = m[2] ? Number(m[2]) : 0.18;
    for (let i = 0; i < Number(m[1]); i++) out.push([k, 1 / 60], [-1, T - 1 / 60]);
  }
  return out;
}

// una dirección por celda
export const movimientos = (tramos) => tramos.flatMap(([d, n]) => Array(n).fill(d));

// recorre los tramos desde quieto en (x, z); devuelve el tiempo hasta quedar quieto en la última
// celda (t, en s) y las teclas ([dirección o -1, pasos de 1/240 s]…: un toque es la tecla que baja)
export function recorrer(tramos, estilo = 'a tiempo', P = PARAMS, m, [x, z] = [10, 10]) {
  const movs = movimientos(tramos), b = createBody(m, x, z), teclas = [];
  const camino = [[x, z]];
  for (const d of movs) { const [cx, cz] = camino[camino.length - 1]; camino.push([cx + DIRS[d][0], cz + DIRS[d][1]]); }
  const en = new Set(camino.map((c) => c.join(','))), fin = camino[camino.length - 1];
  let t = 0, i = 0, prox = 0, ultima = -1;
  for (let k = 0; k < 240 * 60; k++) {
    let want = -1;
    if (i < movs.length) {
      const toca = estilo === 'a tiempo' ? b.cola.length < Math.max(1, P.cola)
        : estilo === 'parando' ? b.dir < 0 && !b.air && b.pause <= 0 && !b.cola.length
          : t >= prox - 1e-9;
      // un toque es la tecla que baja: si la de antes es la misma, primero la suelta un paso
      if (toca && ultima !== movs[i]) { want = movs[i++]; if (typeof estilo === 'number') prox += estilo; }
    }
    step(b, m, want, DT, P); t += DT; ultima = want;
    const u = teclas[teclas.length - 1];
    if (u && u[0] === want) u[1]++; else teclas.push([want, 1]);
    if (!en.has(`${b.cx},${b.cz}`)) return { t: Infinity, teclas, falla: `se salió en ${b.cx},${b.cz}` };
    if (i >= movs.length && b.dir < 0 && !b.air && !b.cola.length) {
      if (b.cx === fin[0] && b.cz === fin[1]) return { t, teclas };
      return { t: Infinity, teclas, falla: `paró en ${b.cx},${b.cz}` };
    }
  }
  return { t: Infinity, teclas, falla: 'no llega' };
}

// teclas con saltos justos: un guion de acciones «E» (un toque), «J» (espacio justo en el momento en
// que pasa o llega al próximo centro; quieto, ya), «J+0.05» (0,05 s después de ese momento; con -,
// antes), «_0.3» (esperar). Lo juega desde (x, z) y devuelve las teclas ([tecla, pasos de 1/240 s]…).
// Con el rebote (si parte en la estación del rebote, o con P.rebote), el momento de «J» después de
// aterrizar o de chocar es el fondo del aplastón, y lo mide el cubo blando: el guion lo juega con la
// gelatina (blando.js), y para apretar antes del fondo vuelve a jugar desde el comienzo hasta verlo.
// «B» es espacio en el fondo del próximo aplastón aunque todavía no haya empezado (al bajar de un
// borde, al correr hacia un muro)
export function guion(acciones, P = PARAMS, m, [x, z], B = BLANDO) {
  const blando = P.rebote >= 0.5 || (!!m.rebote && m.rebote(x, z));
  const nuevo = () => {
    const b = createBody(m, x, z), soft = blando ? createSoft({ add() {} }, m) : null;
    if (soft) soft.reset(b, B, P.gravedad);
    return (w) => { const ev = step(b, m, w, DT, P); if (soft) soft.simulate(DT, b, ev, B, P.gravedad, DIRS); return { b, ev }; };
  };
  const out = [], vivo = nuevo();
  let b = createBody(m, x, z), pasos = 0;
  const paso = (w) => { const r = vivo(w); b = r.b; pasos++; const u = out[out.length - 1]; if (u && u[0] === w) u[1]++; else out.push([w, 1]); return r.ev; };
  // el paso del próximo fondo: juega de nuevo las teclas hasta acá y sigue sin tocar nada
  const proximoFondo = () => {
    const otro = nuevo();
    for (const [w, k] of out) for (let i = 0; i < k; i++) otro(w);
    for (let k = 1; k < 240 * 3; k++) if (otro(-1).ev.some((e) => e.t === 'fondo')) return pasos + k;
    return null;   // (ya no rebota: el espacio va al centro, como sin rebote)
  };
  for (const a of acciones.split(',')) {
    if (a[0] === '_') { for (let i = Math.round(Number(a.slice(1)) / DT); i > 0; i--) paso(-1); continue; }
    if (a[0] === 'J' || a[0] === 'B') {
      const corr = a.length > 1 ? Number(a.slice(1)) : 0;
      const f = blando && (a[0] === 'B' || (reboteAqui(b, m, P) && (b.aplaston || b.salto || b.air))) ? proximoFondo() : null;
      if (f !== null) {
        // el fondo se ve en el paso en que pasa (el espacio va en el siguiente: el fondo ya pasó)
        const quiere = Math.max(pasos, f + Math.round(corr / DT));
        while (pasos < quiere) paso(-1);
        // y espera a que salte (o falle): el espacio puede quedar esperando el fondo
        let ev = paso(SALTO);
        for (let k = 0; k < 240 && !ev.some((e) => e.t === 'saltar' || e.t === 'fallar'); k++) ev = paso(-1);
        continue;
      }
      // espera el momento (el próximo centro a menos de un paso), más la corrección
      for (let k = 0; ; k++) { const pc = proximoCentro(b); if (!pc || pc.t <= DT - 1e-9 - Math.min(0, corr)) break; paso(-1); if (k > 240 * 10) throw new Error('guion: no llega a un centro'); }
      for (let i = Math.round(Math.max(0, corr) / DT); i > 0; i--) paso(-1);
      paso(SALTO); paso(-1); continue;
    }
    paso(LETRA[a[0]]); paso(-1);
  }
  return out;
}
