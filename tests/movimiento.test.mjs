// Pruebas del movimiento a toques (prueba/fisica.js) y del cubo blando, en Node: node tests/movimiento.test.mjs
import assert from 'node:assert/strict';
import { createBody, step, pose, pedir, saltar, PARAMS, SALTO } from '../prueba/fisica.js';
import * as THREE from 'three';
import { createLattice, createSoft, bodyContext, BLANDO } from '../prueba/blando.js';
import { revisar } from '../tools/revisar-mov.mjs';
import { PATRONES, plano, celdas, recta } from '../tools/zigzag.mjs';
import { recorrer, tramosDe, teclas, guion } from '../prueba/bot.js';
import { makeMap, ZIGZAG } from '../prueba/mapa.js';

let n = 0;
const ok = (name, f) => { f(); n++; console.log('ok', name); };
const DT = 1 / 240;
// un mapa plano de 30×30 con alturas a mano y rejas: [eje, línea, desde, alto] (como en mapa.js)
const map = (cells = {}, fences = []) => {
  const fm = new Map(fences.map(([a, at, from, F]) => [`${a}${at},${from}`, F]));
  return {
    inside: (x, z) => x >= 0 && z >= 0 && x < 30 && z < 30,
    height: (x, z) => (x >= 0 && z >= 0 && x < 30 && z < 30 ? cells[`${x},${z}`] ?? 0 : 99),
    fence: (x, z, d) => fm.get(d === 1 ? `x${x + 1},${z}` : d === 3 ? `x${x},${z}` : d === 2 ? `z${z + 1},${x}` : `z${z},${x}`) || 0,
  };
};
// corre: [tecla o -1, segundos]... (o teclas escritas, como «E*3/0.18,_1»: prueba/bot.js); devuelve los
// eventos. Cada vez que la tecla cambia a una dirección es un toque
const plan = (p) => (typeof p === 'string' ? teclas(p) : p);
function run(b, m, p, P = PARAMS) {
  const evs = [];
  for (const [want, secs] of plan(p)) for (let k = 0; k < Math.round(secs / DT); k++) evs.push(...step(b, m, want, DT, P));
  return evs;
}
// corre paso a paso y anota cuándo pasó cada evento
function timed(b, m, p, P = PARAMS, t0 = 0) {
  const evs = []; let t = t0;
  for (const [want, secs] of plan(p)) for (let k = 0; k < Math.round(secs / DT); k++) { for (const e of step(b, m, want, DT, P)) evs.push({ ...e, at: t, cx: b.cx, cz: b.cz, v: e.v ?? b.v }); t += DT; }
  return evs;
}
const vmin = 0.75 * PARAMS.arranque, vc = PARAMS.curva * PARAMS.arranque;

ok('un toque es una celda, lo mantenga lo que lo mantenga: mantener no repite', () => {
  // (el 14-dic: «lo mejor es que no se pueda dejar apretada una tecla para moverse continuamente,
  // cada movimiento debe ser un toque de tecla»)
  for (const hold of [0.02, 0.1, 0.3, 1.5]) {
    const m = map(), b = createBody(m, 5, 5);
    const evs = timed(b, m, [[1, hold], [-1, 1]]);
    assert.equal(b.cx, 6, `apretando ${hold} s`); assert.equal(b.u, 0); assert.equal(b.dir, -1);
    const fin = evs.find((e) => e.t === 'parar');
    assert.ok(fin.at < 0.35, `un toque tardó ${fin.at.toFixed(2)} s`);
  }
  // dos toques de la misma tecla (suelta entre medio) son dos celdas
  const m = map(), b = createBody(m, 5, 5);
  run(b, m, 'E0.05,_0.05,E0.05,_1');
  assert.equal(b.cx, 7);
});
ok('toques seguidos: encadena sin parar, acelera hasta vmax y para justo en la última celda', () => {
  // (un toque cada 0,18 s: 5,5 por segundo, lo que da vmax; más rápido, se llena la cola)
  for (const n of [2, 5, 12]) {
    const m = map(), b = createBody(m, 2, 5);
    const evs = timed(b, m, `E*${n}/0.18,_1.5`);
    assert.equal(b.cx, 2 + n, `${n} toques`); assert.equal(b.u, 0);
    const paradas = evs.filter((e) => e.t === 'parar');
    assert.equal(paradas.length, 1, `${n} toques: paró ${paradas.length} veces`);
    assert.ok(paradas[0].v <= vmin + 0.05, `${n} toques: paró a ${paradas[0].v.toFixed(2)} celdas/s`);
  }
  const m = map(), b = createBody(m, 2, 5); let vmax = 0;
  for (const [want, secs] of teclas('E*12/0.1')) for (let k = 0; k < Math.round(secs / DT); k++) { step(b, m, want, DT); vmax = Math.max(vmax, b.v); }
  assert.ok(Math.abs(vmax - PARAMS.vmax) < 1e-6, `llegó a ${vmax.toFixed(2)}`);
});
ok('sin más toques frena con `freno` hasta ¾ de la de arranque y para en el centro, nunca en seco', () => {
  for (let n = 1; n <= 8; n++) for (const T of [0.1, 0.18, 0.25]) {
    const m = map(), b = createBody(m, 2, 5);
    let v = 0, peor = 0, alto = null;
    for (const [want, secs] of teclas(`E*${n}/${T},_1.5`)) for (let k = 0; k < Math.round(secs / DT); k++) {
      const evs = step(b, m, want, DT), p = evs.find((e) => e.t === 'parar');
      if (p) alto = p.v; else if (!evs.length) peor = Math.max(peor, (v - b.v) / DT);
      v = b.v;
    }
    assert.ok(alto !== null && alto <= vmin + 0.05, `${n} toques cada ${T} s: paró a ${alto?.toFixed(2)}`);
    assert.ok(peor < PARAMS.freno * 1.05, `${n} toques cada ${T} s: frenó a ${peor.toFixed(0)} celdas/s²`);
  }
});
ok('los toques de más se pierden: guarda a lo más `cola` por adelantado', () => {
  const m = map(), b = createBody(m, 5, 5);
  const p = []; for (let i = 0; i < 6; i++) p.push([1, DT], [-1, DT]);
  run(b, m, [...p, [-1, 2]]);
  assert.equal(b.cx, 5 + 1 + PARAMS.cola);
});
ok('un toque de lado en marcha dobla en ese centro sin parar, a `curva` × la de arranque', () => {
  // (el 14-dic, manteniendo, frenaba hasta un centro y salía de nuevo: «reacciona muy lento»)
  const m = map(), b = createBody(m, 2, 5);
  const evs = timed(b, m, 'E*3/0.18,S0.02,_1.5');
  const giro = evs.find((e) => e.t === 'doblar');
  assert.ok(giro, 'no dobló'); assert.equal(giro.cx, 5); assert.equal(giro.dir, 2);
  assert.ok(giro.v <= vc + 1e-6, `dobló a ${giro.v.toFixed(2)}`);
  assert.ok(!evs.some((e) => e.t === 'parar' && e.at < giro.at), 'paró antes de doblar');
  assert.deepEqual([b.cx, b.cz], [5, 6]);
  // este, sur, este: baja una celda en un zigzag, sin parar
  const c = createBody(m, 2, 5), e2 = timed(c, m, 'E*2/0.18,S0.02,_0.16,E*2/0.18,_1.5');
  assert.equal(e2.filter((e) => e.t === 'doblar').length, 2);
  assert.equal(e2.filter((e) => e.t === 'parar').length, 1);
  assert.deepEqual([c.cx, c.cz], [6, 6]);
  // con `curva` 0 para en el centro y sale de nuevo
  const d = createBody(m, 2, 5), P0 = { ...PARAMS, curva: 0 };
  const e3 = timed(d, m, 'E*2/0.18,S0.02,_1.5', P0);
  assert.ok(!e3.some((e) => e.t === 'doblar') && e3.filter((e) => e.t === 'parar').length === 2, 'con curva 0 no paró');
  assert.deepEqual([d.cx, d.cz], [4, 6]);
});
ok('si al lado hay un muro, no dobla: para en el centro y choca', () => {
  const m = map({ '7,6': 2, '8,6': 2, '9,6': 2 }), b = createBody(m, 5, 5);
  const evs = timed(b, m, 'E*2/0.18,S0.02,_1.5');
  assert.ok(!evs.some((e) => e.t === 'doblar'), 'dobló contra el muro');
  assert.ok(evs.some((e) => e.t === 'chocar' && e.dir === 2), 'no chocó');
  assert.deepEqual([b.cx, b.cz, b.dir, b.cola.length], [7, 5, -1, 0]);
});
ok('la contraria para en el centro y vuelve enseguida, casi como de quieto', () => {
  const m = map(), b = createBody(m, 2, 5);
  const evs = timed(b, m, 'E*4/0.18,O0.02,_1.5');
  const stop = evs.find((e) => e.t === 'parar'), go = evs.find((e) => e.t === 'salir' && e.dir === 3);
  assert.equal(stop.cx, 6); assert.ok(go.at - stop.at < 0.01, `esperó ${(go.at - stop.at).toFixed(2)} s`);
  assert.deepEqual([b.cx, b.dir], [5, -1]);
});
ok('sube un escalón de 1, baja del otro lado y choca con uno de 2', () => {
  const m = map({ '6,5': 1, '7,5': 1, '9,5': 3 }), b = createBody(m, 5, 5);
  const evs = run(b, m, 'E0.02,_1,E*3/0.3,_1');
  for (const t of ['subir', 'caer', 'aterrizar', 'chocar']) assert.ok(evs.some((e) => e.t === t), t);
  assert.equal(b.cx, 8); assert.equal(b.y, 0);
});
ok('cae de la meseta con el impulso horizontal y aterriza con la velocidad del golpe, sin perder la cuenta', () => {
  const cells = {}; for (let x = 0; x <= 6; x++) cells[`${x},5`] = 4;
  const m = map(cells), b = createBody(m, 2, 5);
  const evs = run(b, m, 'E*8/0.18,_2');
  const land = evs.find((e) => e.t === 'aterrizar');
  assert.ok(land && land.v > 15, `aterrizó a ${land?.v}`);
  assert.equal(b.y, 0); assert.equal(b.cx, 10, 'ocho toques, ocho celdas (también en el aire)');
});
ok('en el aire no entra a una celda que al llegar al borde ya le queda alta: choca y cae', () => {
  // cae de la meseta de 4; la celda 9 mide 2,5: al pasar por el centro de la 8 todavía va más alto
  // que eso, pero al llegar al borde ya no (antes entraba y subía de golpe al centro de la celda)
  const cells = { '9,5': 2.5 }; for (let x = 0; x <= 6; x++) cells[`${x},5`] = 4;
  const m = map(cells), b = createBody(m, 2, 5);
  let prevY = b.y, jump = 0;
  for (const [want, secs] of teclas('E*8/0.18,_2')) for (let k = 0; k < Math.round(secs / DT); k++) {
    step(b, m, want, DT);
    if (!b.climb) jump = Math.max(jump, b.y - prevY);
    prevY = b.y;
  }
  assert.ok(jump < 0.01, `subió de golpe ${jump.toFixed(2)}`);
  assert.ok(b.cx <= 8 && b.y === 0, `quedó en ${b.cx} a ${b.y}`);
});
ok('recién caído no trepa: para, se rehace `rehace` s y trepa con el mismo toque', () => {
  const cells = { '8,5': 1 }; for (let x = 0; x <= 4; x++) cells[`${x},5`] = 4;
  const m = map(cells), b = createBody(m, 2, 5);
  const evs = timed(b, m, 'E*6/0.18,_3');
  const land = evs.find((e) => e.t === 'aterrizar'), up = evs.find((e) => e.t === 'subir');
  assert.ok(land && up, 'no cayó o no trepó');
  assert.ok(up.at - land.at >= PARAMS.rehace - 2 * DT, `trepó ${(up.at - land.at).toFixed(2)} s después de aterrizar`);
  assert.deepEqual([b.cx, b.y], [8, 1]);
});
ok('zigzag: a tiempo cada giro cuesta menos de 0,1 s, y tocar a tiempo es más rápido que parar en cada celda', () => {
  // el jugador perfecto de prueba/bot.js, en el suelo plano (los tiempos de tools/zigzag.mjs)
  for (const [tramos, max] of [[PATRONES['escalera de 1'], 3.2], [PATRONES['onda 2 y 1'], 3.8], [PATRONES['onda 5 y 2'], 5.5]]) {
    const a = recorrer(tramos, 'a tiempo', PARAMS, plano), s = recorrer(tramos, 'parando', PARAMS, plano), r = recta(celdas(tramos));
    assert.ok(a.t < max, `tardó ${a.t.toFixed(2)} s (más de ${max})`);
    assert.ok(a.t <= s.t, `a tiempo ${a.t.toFixed(2)} s, parando ${s.t.toFixed(2)} s`);
    assert.ok((a.t - r) / (tramos.length - 1) < 0.1, `cada giro cuesta ${((a.t - r) / (tramos.length - 1)).toFixed(2)} s`);
  }
  // el zigzag pintado del mapa se puede hacer entero, a tiempo y llevando un pulso de 0,25 s
  for (const estilo of ['a tiempo', 0.25]) {
    const z = recorrer(tramosDe(ZIGZAG), estilo, PARAMS, makeMap(), ZIGZAG[0]);
    assert.ok(Number.isFinite(z.t), `${estilo}: ${z.falla}`);
  }
});
ok('chocar a toda velocidad aturde: no sale hasta `aturde` × la velocidad del golpe', () => {
  const m = map({ '9,5': 3 }), b = createBody(m, 3, 5);
  let golpe = null, t = 0, sale = null;
  const p = teclas('E*6/0.18,_3'); let i = 0, left = p[0][1];
  for (; t < 3 && sale === null; t += DT) {
    const evs = step(b, m, p[i][0], DT);
    if ((left -= DT) <= 1e-9 && i < p.length - 1) left = p[++i][1];
    const c = evs.find((e) => e.t === 'chocar');
    if (c && golpe === null) { golpe = { v: c.v, at: t }; pedir(b, 2); }   // y apenas choca, un toque al sur
    if (golpe && evs.some((e) => e.t === 'salir')) sale = t - golpe.at;
  }
  assert.ok(golpe && golpe.v > 5, `chocó a ${golpe?.v}`);
  assert.ok(Math.abs(sale - PARAMS.aturde * golpe.v) < 0.02, `salió a los ${sale?.toFixed(3)} s del golpe a ${golpe.v.toFixed(1)}`);
});
ok('quieto contra un muro, cada toque choca sin moverse; mantener no choca de nuevo', () => {
  const m = map({ '6,5': 2 }), b = createBody(m, 5, 5);
  assert.equal(run(b, m, 'E1').filter((e) => e.t === 'chocar').length, 1);
  assert.equal(run(b, m, '_0.1,E*3/0.3').filter((e) => e.t === 'chocar').length, 3);
  assert.equal(b.cx, 5); assert.equal(b.dir, -1);
});
ok('nunca queda a medio camino ni fuera del mapa, con teclas al azar', () => {
  const m = map({ '3,3': 1, '4,3': 2, '10,10': 3, '11,10': 1 }), b = createBody(m, 5, 5);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 300; i++) run(b, m, [[Math.floor(rnd() * 5) - 1, rnd() * 0.4]]);
  run(b, m, [[-1, 4]]);
  assert.equal(b.dir, -1); assert.equal(b.u, 0); assert.ok(m.inside(b.cx, b.cz)); assert.equal(b.y, m.height(b.cx, b.cz));
});

// ---------- el salto (espacio) ----------
// las teclas de un guion con saltos justos (prueba/bot.js), en segundos
const g = (acc, m, at, P = PARAMS) => [...guion(acc, P, m, at).map(([w, k]) => [w, k * DT]), [-1, 1.5]];
const saltos = (evs) => evs.filter((e) => e.t === 'saltar');
const fallas = (evs) => evs.filter((e) => e.t === 'fallar');
ok('espacio a menos de `ventana` s del momento en que pasa por un centro (antes o después) salta; si no, no salta', () => {
  const w = PARAMS.ventana;
  for (const [corr, salta] of [[0, true], [-(w - 0.01), true], [w - 0.01, true], [-(w + 0.03), false], [w + 0.03, false]]) {
    const m = map(), b = createBody(m, 5, 5);
    const evs = timed(b, m, g(`E,J${corr >= 0 ? '+' : ''}${corr}`, m, [5, 5]));
    assert.equal(saltos(evs).length, salta ? 1 : 0, `espacio a ${corr} s del centro`);
    if (salta) assert.ok(Math.abs(saltos(evs)[0].dt - corr) < 0.006, `dt ${saltos(evs)[0].dt} con ${corr}`);
    else assert.ok(Math.abs(fallas(evs)[0].dt - corr) < 0.006, `dt de la falla ${fallas(evs)[0].dt} con ${corr}`);
    assert.deepEqual([b.cx, b.u, b.dir], [salta ? 7 : 6, 0, -1], `con ${corr} quedó en ${b.cx}`);
  }
  // quieto hace rato: no hay momento, no salta
  const m = map(), b = createBody(m, 5, 5);
  const evs = timed(b, m, 'J0.02,_1');
  assert.equal(saltos(evs).length, 0); assert.equal(fallas(evs).length, 1); assert.deepEqual([b.cx, b.cz], [5, 5]);
});
ok('apretar espacio sin parar no salta: después de una falla no vale otro hasta que pasa el momento siguiente', () => {
  // andando a toques seguidos, espacio cada 0,03 s desde distintos momentos: el primero falla y el
  // resto no cuenta
  for (let fase = 0; fase < 0.1; fase += 0.013) {
    const m = map(), b = createBody(m, 2, 5);
    const k = [[-1, fase]]; for (let i = 0; i < 6; i++) k.push([1, 0.02], [-1, 0.16]);
    const evs = [];
    // los toques y, a la vez, espacio cada 0,03 s desde 0,05 s
    let at = 0, sigJ = 0.05;
    for (const [w, d] of k) for (let i = 0; i < Math.round(d / DT); i++) {
      at += DT;
      if (at >= sigJ) { evs.push(...saltar(b, m)); sigJ += 0.03; }
      evs.push(...step(b, m, w, DT));
    }
    assert.ok(fallas(evs).length >= 1, `fase ${fase}: no falló`);
    assert.equal(saltos(evs).length, 0, `fase ${fase}: saltó ${saltos(evs).length} veces apretando sin parar`);
  }
});
ok('saltos seguidos: una, dos y tres celdas, y tres de ahí en adelante; una falla corta la racha', () => {
  const m = map(), b = createBody(m, 2, 5);
  const evs = timed(b, m, g('E,J,J,J,J', m, [2, 5]));
  const ss = saltos(evs), at = evs.filter((e) => e.t === 'aterrizar');
  assert.deepEqual(ss.map((e) => e.n), [1, 2, 3, 3]);
  const dur = [PARAMS.salto1, PARAMS.salto2, PARAMS.salto3, PARAMS.salto3];
  for (let i = 0; i < 4; i++) {
    const d = at[i].at - evs.find((e) => e === ss[i]).at;
    assert.ok(Math.abs(d - dur[i]) < 0.01, `el salto ${i + 1} duró ${d.toFixed(3)} s`);
  }
  assert.deepEqual([b.cx, b.u, b.y], [2 + 1 + 1 + 2 + 3 + 3, 0, 0]);
  // un espacio tarde al aterrizar del segundo: no salta, para ahí, y la racha vuelve a empezar
  const c = createBody(m, 2, 5);
  const e2 = timed(c, m, g('E,J,J,J+0.2,E,J', m, [2, 5]));
  assert.deepEqual(saltos(e2).map((e) => e.n), [1, 2, 1]); assert.equal(fallas(e2).length, 1);
  assert.equal(c.cx, 2 + 1 + 1 + 2 + 1 + 1);
  // y la racha se apaga si el próximo llega `racha` s después de aterrizar
  const d = createBody(m, 2, 5);
  const e3 = saltos(timed(d, m, g(`E,J,_${PARAMS.racha + 0.1},E,J`, m, [2, 5])));
  assert.deepEqual(e3.map((e) => e.n), [1, 1]);
});
ok('el salto pasa por encima de una zanja y aterriza en un centro; lo pegado adelante no lo pasa', () => {
  // una meseta de 1 con una zanja de una celda (x = 8): el segundo salto la cruza
  const cells = {}; for (let x = 0; x < 20; x++) if (x !== 8) cells[`${x},5`] = 1;
  const m = map(cells), b = createBody(m, 5, 5);
  const evs = timed(b, m, g('E,J,J', m, [5, 5]));
  assert.deepEqual(saltos(evs).map((e) => e.n), [1, 2]);
  assert.deepEqual([b.cx, b.y], [9, 1]);
  assert.ok(!evs.some((e) => e.t === 'caer'), 'cayó a la zanja');
  // el segundo salto llega arriba de un escalón de 1 que está a dos celdas
  const q = map({ '9,5': 1 }), e = createBody(q, 5, 5);
  timed(e, q, g('E,J,J', q, [5, 5]));
  assert.deepEqual([e.cx, e.y], [9, 1]);
  // una reja de 0,5 o un poste pegados adelante: a tiempo, pero no salta (choca)
  for (const r of [map({}, [['x', 7, 5, 0.5]]), map({ '7,5': 2 })]) {
    const c = createBody(r, 5, 5), e3 = timed(c, r, g('E,J', r, [5, 5]));
    assert.ok(!saltos(e3).length && e3.some((ev) => ev.t === 'chocar'), 'saltó lo que tenía pegado'); assert.equal(c.cx, 6);
  }
});
ok('en el mapa, las zanjas se cruzan con un toque y cuatro saltos a tiempo desde el borde de la meseta', () => {
  const m = makeMap(), b = createBody(m, 15, 13);
  const evs = timed(b, m, g('E,J,J,J,J', m, [15, 13]));
  assert.deepEqual(saltos(evs).map((e) => e.n), [1, 2, 3, 3]);
  assert.ok(!evs.some((e) => e.t === 'caer'), 'cayó a una zanja');
  assert.deepEqual([b.cx, b.cz, b.y], [25, 13, 1]);
});
ok('en el aire del salto: el arco no se mete en nada y los toques dados en el aire siguen al aterrizar', () => {
  const m = map({ '9,5': 0.5 }), b = createBody(m, 2, 5);
  // tres justos (el tercero aterriza arriba de un medio bloque) y, en el aire, dos toques al sur: baja
  // del medio bloque y sigue
  const p = guion('E,J,J,J', PARAMS, m, [2, 5]);
  let peor = 0; const evs = [];
  for (const [w, k] of [...p, [2, 1], [-1, 20], [2, 1], [-1, 400]]) for (let i = 0; i < k; i++) {
    evs.push(...step(b, m, w, DT));
    const P0 = pose(b), h = m.height(Math.floor(P0.x), Math.floor(P0.z));
    peor = Math.max(peor, h - b.y);
  }
  assert.ok(peor < 1e-6, `se metió ${peor.toFixed(3)}`);
  assert.deepEqual(saltos(evs).map((e) => e.n), [1, 2, 3]);
  assert.deepEqual([b.cx, b.cz, b.dir, b.u, b.y], [9, 7, -1, 0, 0]);
});
ok('nunca queda a medio camino ni fuera del mapa, con teclas y saltos al azar', () => {
  const m = map({ '3,3': 1, '4,3': 2, '10,10': 3, '11,10': 1, '7,7': 0.5 }, [['x', 6, 5, 0.5], ['z', 8, 8, 1]]), b = createBody(m, 5, 5);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) run(b, m, [[Math.floor(rnd() * 6) - 1, rnd() * 0.3]]);
  run(b, m, [[-1, 4]]);
  assert.equal(b.dir, -1); assert.equal(b.u, 0); assert.equal(b.salto, null); assert.ok(m.inside(b.cx, b.cz)); assert.equal(b.y, m.height(b.cx, b.cz));
});

// el cubo blando: la red de partículas que arrastra la base
function soft(m, x, z, B = BLANDO) {
  const lat = createLattice(m), b = createBody(m, x, z);
  lat.settle(B, PARAMS.gravedad);
  let p = pose(b); lat.place(p.x, p.y, p.z);
  let prev = { x: p.x, z: p.z, floor: bodyContext(b).floor };
  // go(tecla, segundos) o go('E*3/0.1', 0) (teclas escritas)
  const go = (want, secs, each) => {
    for (const [w, sc] of typeof want === 'string' ? teclas(want) : [[want, secs]]) for (let t = 0; t < sc; t += DT) {
      step(b, m, w, DT);
      p = pose(b); const now = { x: p.x, z: p.z, floor: bodyContext(b).floor };
      assert.ok(lat.advance(DT, B, PARAMS.gravedad, prev, now, bodyContext(b)), 'la red explotó');
      prev = now; if (each) each(lat.measure(), b);
    }
  };
  return { lat, b, go, rest: () => lat.shapeError(pose(b).x, pose(b).y, pose(b).z) };
}
ok('blando: en reposo, con su peso, es un cubo', () => {
  const s = soft(map(), 5, 5);
  s.go(-1, 1);
  assert.ok(s.rest() < 0.01, `se deforma ${s.rest().toFixed(3)} quieto`);
});
ok('blando: al arrancar, arriba llega tarde; al frenar, se pasa; después vuelve a ser cubo', () => {
  const s = soft(map(), 5, 5);
  let back = 0, fwd = 0;
  s.go('E*3/0.1', 0, (m) => { back = Math.min(back, m.lean[0]); });
  s.go(-1, 0.6, (m) => { fwd = Math.max(fwd, m.lean[0]); });
  assert.ok(back < -0.15, `arriba se atrasa ${back.toFixed(2)}`); assert.ok(fwd > 0.2, `arriba se pasa ${fwd.toFixed(2)}`);
  s.go(-1, 3);
  assert.ok(s.rest() < 0.03, `queda deformado ${s.rest().toFixed(3)}`);
});
ok('blando: cae de una meseta, se aplasta al aterrizar y se recupera', () => {
  const m = map({ '5,5': 4, '6,5': 4 }), s = soft(m, 5, 5);
  let low = 9;
  s.go('E*2/0.1', 0); s.go(-1, 2, (q) => { low = Math.min(low, q.alto); });
  assert.ok(low < 0.8, `alto mínimo ${low.toFixed(2)}`);
  s.go(-1, 2);
  assert.ok(s.rest() < 0.03, `queda deformado ${s.rest().toFixed(3)}`);
});
ok('blando: ninguna partícula se mete en un muro al chocar', () => {
  const m = map({ '8,5': 2 }), s = soft(m, 5, 5);
  let worst = 0;
  s.go('E*4/0.1,_0.8', 0, () => { for (let q = 0; q < 64; q++) { const x = s.lat.x[3 * q], y = s.lat.x[3 * q + 1], z = s.lat.x[3 * q + 2]; if (x > 8 && x < 9 && Math.floor(z) === 5 && y < 2) worst = Math.max(worst, x - 8); } });
  assert.ok(worst < 0.02, `se metió ${worst.toFixed(3)} en el muro`);
});
ok('blando: no explota ni queda doblado en los extremos del panel', () => {
  for (const B of [{ ...BLANDO, corte: 300, rigidez: 1000, volumen: 300, amort: 0.3 }, { ...BLANDO, corte: 6000, rigidez: 8000, volumen: 5000, amort: 8, agarre: 15000 }, { ...BLANDO, corte: 300, peso: 2 }, { ...BLANDO, agarre: 1000, tope: 0.85 }]) {
    const m = map({ '5,5': 4, '6,5': 4, '9,5': 2 }), s = soft(m, 5, 5, B);
    // con poca amortiguación sigue temblando: lo que importa es que pase cerca de su forma (doblado, nunca)
    let near = 9;
    s.go('E*5/0.12', 0); s.go(-1, 4); s.go(-1, 1.5, () => { near = Math.min(near, s.rest()); });
    assert.ok(near < 0.04, `${JSON.stringify(B)}: queda deformado ${near.toFixed(3)}`);
  }
});
ok('trepar dura `trepar` s aunque se suelte la tecla, y sigue con poca velocidad', () => {
  const m = map({ '6,5': 1 }), b = createBody(m, 5, 5);
  const evs = timed(b, m, [[1, 0.05], [-1, 2]]);
  const up = evs.find((e) => e.t === 'subir'), stop = evs.find((e) => e.t === 'parar');
  assert.ok(up && stop, 'no trepó'); assert.equal(stop.cx, 6); assert.equal(b.y, 1);
  assert.ok(Math.abs(stop.at - up.at - PARAMS.trepar) < 0.05, `tardó ${(stop.at - up.at).toFixed(2)} s`);
});
// el cubo blando entero (con la malla), como en la página
function softFull(m, x, z) {
  const b = createBody(m, x, z), s = createSoft(new THREE.Scene(), m);
  s.reset(b, BLANDO, PARAMS.gravedad);
  const go = (want, secs, each) => {
    for (const [w, sc] of typeof want === 'string' ? teclas(want) : [[want, secs]]) for (let t = 0; t < sc; t += DT) { s.simulate(DT, b, step(b, m, w, DT), BLANDO, PARAMS.gravedad, [[0, -1], [1, 0], [0, 1], [-1, 0]]); if (each) each(); }
  };
  return { b, s, go };
}
ok('blando: al trepar se estira, se apoya arriba de cabeza y queda dado vuelta, sin meterse en el escalón', () => {
  for (const [dir, cell, start] of [[1, '6,5', [5, 5]], [0, '5,4', [5, 5]], [3, '4,5', [5, 5]], [2, '5,6', [5, 5]]]) {
    const m = map({ [cell]: 1 }), { b, s, go } = softFull(m, ...start);
    let tall = 0, inside = 0;
    go(-1, 0.5);
    go(dir, 0.05); go(-1, 2.5, () => {
      const X = s.lattice.x; let lo = 9, hi = -9;
      for (let q = 0; q < 64; q++) {
        lo = Math.min(lo, X[3 * q + 1]); hi = Math.max(hi, X[3 * q + 1]);
        const h = m.height(Math.floor(X[3 * q]), Math.floor(X[3 * q + 2]));
        inside = Math.max(inside, h - X[3 * q + 1]);
      }
      if (b.climb) tall = Math.max(tall, hi - lo);
    });
    const p = pose(b), perm = s.lattice.perm, base = 0;   // el nodo de abajo-atrás-izquierda de la malla
    assert.equal(b.y, 1, `dir ${dir}: no quedó arriba`);
    assert.ok(tall > 1.6, `dir ${dir}: se estiró solo a ${tall.toFixed(2)}`);
    assert.ok(inside < 0.03, `dir ${dir}: se metió ${inside.toFixed(3)} en lo sólido`);
    assert.ok(s.lattice.shapeError(p.x, p.y, p.z) < 0.03, `dir ${dir}: forma ${s.lattice.shapeError(p.x, p.y, p.z).toFixed(3)}`);
    // la malla quedó de cabeza: el nodo que era de abajo ahora lo mueve una partícula de arriba
    assert.ok(perm[base] >= 48, `dir ${dir}: el nodo de abajo lo mueve la partícula ${perm[base]}`);
  }
});
ok('blando: dos escalones seguidos lo dejan de nuevo derecho', () => {
  const m = map({ '6,5': 1, '7,5': 2, '8,5': 9 }), { b, s, go } = softFull(m, 5, 5);
  go(-1, 0.3); go('E*3/0.5', 0); go(-1, 2.5);
  assert.equal(b.y, 2); assert.deepEqual([...s.lattice.perm].slice(0, 4), [0, 1, 2, 3]);
});
ok('medio escalón y reja de 0,5: se encarama; escalón y reja de 1: trepa; más alto: choca', () => {
  const cases = [
    [{ '6,5': 0.5 }, [], 'oruga', 0.5], [{ '5,5': 0.5, '6,5': 1 }, [], 'oruga', 1], [{ '5,5': 0.5, '6,5': 1.5 }, [], 'voltereta', 1.5],
    [{}, [['x', 6, 5, 0.5]], 'oruga', 0], [{}, [['x', 6, 5, 1]], 'voltereta', 0],
    [{ '5,5': 0.5, '6,5': 2 }, [], null, 0.5], [{}, [['x', 6, 5, 1.5]], null, 0],
  ];
  for (const [cells, fences, kind, y] of cases) {
    const m = map(cells, fences), b = createBody(m, 5, 5);
    const evs = timed(b, m, [[1, 0.05], [-1, 2]]);
    const up = evs.find((e) => e.t === 'subir'), stop = evs.find((e) => e.t === 'parar');
    const what = JSON.stringify([cells, fences]);
    if (!kind) { assert.ok(!up && evs.some((e) => e.t === 'chocar'), `${what}: no chocó`); assert.equal(b.cx, 5); continue; }
    assert.equal(up && up.kind, kind, `${what}: ${up && up.kind}`);
    assert.equal(b.cx, 6, what); assert.equal(b.y, y, what);
    const T = kind === 'oruga' ? PARAMS.encaramar : PARAMS.trepar;
    assert.ok(Math.abs(stop.at - up.at - T) < 0.05, `${what}: tardó ${(stop.at - up.at).toFixed(2)} s`);
  }
  // la reja también cuenta al cruzar hacia el oeste, al norte y al sur
  for (const [d, fences] of [[3, [['x', 5, 5, 1.5]]], [0, [['z', 5, 5, 1.5]]], [2, [['z', 6, 5, 1.5]]]]) {
    const m = map({}, fences), b = createBody(m, 5, 5);
    run(b, m, [[d, 0.05], [-1, 1]]);
    assert.deepEqual([b.cx, b.cz], [5, 5], `dir ${d}`);
  }
});
ok('blando: se encarama como oruga sin darse vuelta, sin meterse en el bloque ni en la reja, y vuelve a ser cubo', () => {
  for (const [cells, fences, y] of [[{ '6,5': 0.5 }, [], 0.5], [{}, [['x', 6, 5, 0.5]], 0], [{ '5,5': 0.5, '6,5': 1 }, [], 1]]) {
    const m = map(cells, fences), { b, s, go } = softFull(m, 5, 5);
    let inside = 0, long = 0;
    go(-1, 0.3);
    go(1, 0.05); go(-1, 3, () => {
      const X = s.lattice.x; let lo = 99, hi = -99;
      for (let q = 0; q < 64; q++) {
        const px = X[3 * q], py = X[3 * q + 1], pz = X[3 * q + 2];
        inside = Math.max(inside, m.height(Math.floor(px), Math.floor(pz)) - py);
        for (const [, at, , F] of fences) if (Math.abs(px - at) < 0.03 && py < F) inside = Math.max(inside, F - py);
        lo = Math.min(lo, px); hi = Math.max(hi, px);
      }
      if (b.climb) long = Math.max(long, hi - lo);
    });
    const p = pose(b), what = JSON.stringify([cells, fences]);
    assert.equal(b.y, y, what);
    assert.ok(long > 1.4, `${what}: se alargó solo a ${long.toFixed(2)}`);
    assert.ok(inside < 0.03, `${what}: se metió ${inside.toFixed(3)}`);
    assert.deepEqual([...s.lattice.perm].slice(0, 4), [0, 1, 2, 3], `${what}: se dio vuelta`);
    assert.ok(s.lattice.shapeError(p.x, p.y, p.z) < 0.03, `${what}: forma ${s.lattice.shapeError(p.x, p.y, p.z).toFixed(3)}`);
  }
});
ok('blando: pasa una reja de 1 por encima, dándose vuelta, sin meterse en ella', () => {
  for (const [d, fence, start] of [[1, ['x', 6, 5, 1], [5, 5]], [2, ['z', 6, 5, 1], [5, 5]], [3, ['x', 5, 5, 1], [5, 5]]]) {
    const m = map({}, [fence]), { b, s, go } = softFull(m, ...start);
    let inside = 0;
    go(-1, 0.3);
    go(d, 0.05); go(-1, 2.5, () => {
      const X = s.lattice.x, ax = fence[0] === 'x' ? 0 : 2;
      for (let q = 0; q < 64; q++) if (Math.abs(X[3 * q + ax] - fence[1]) < 0.03 && X[3 * q + 1] < 1) inside = Math.max(inside, 1 - X[3 * q + 1]);
    });
    const p = pose(b);
    assert.notDeepEqual([b.cx, b.cz], start, `dir ${d}: no pasó`);
    assert.ok(inside < 0.03, `dir ${d}: se metió ${inside.toFixed(3)} en la reja`);
    assert.ok(s.lattice.perm[0] >= 48, `dir ${d}: no quedó dado vuelta`);
    assert.ok(s.lattice.shapeError(p.x, p.y, p.z) < 0.03, `dir ${d}: forma ${s.lattice.shapeError(p.x, p.y, p.z).toFixed(3)}`);
  }
});
ok('blando, cuadro a cuadro: al trepar, encaramarse, pasar rejas, caer, doblar en el zigzag y junto a los postes, y saltar, la malla no se mete ni se da vuelta', () => {
  // (postes: con toques, al doblar a toda velocidad junto a un poste la gelatina chocaba ladeada y se
  // daba vuelta; desde el 14-dic, memoria 350)
  // los recorridos de tools/revisar-mov.mjs; la malla es lo que se ve (no las partículas)
  for (const r of ['escalon-S', 'medios', 'rejas-E', 'caida-meseta', 'zigzag', 'postes', 'saltos', 'zanjas-saltando', 'salto-a-escalon']) {
    const { mete, cara, pliegue, tiron } = revisar(r);
    assert.ok(mete[0] < 0.005, `${r}: se mete ${mete[0].toFixed(3)} a los ${mete[1].toFixed(2)} s`);
    // los ojos y la boca van 6 mm por fuera y no chocan: rozando un bloque se meten hasta 1 cm
    assert.ok(cara[0] < 0.015, `${r}: la cara se mete ${cara[0].toFixed(3)} a los ${cara[1].toFixed(2)} s`);
    assert.ok(pliegue[0] > (r === 'zigzag' ? 0.3 : 0.1), `${r}: pliegue ${pliegue[0].toFixed(2)} a los ${pliegue[1].toFixed(2)} s`);
    // sin caídas de por medio, el tirón más grande es el del plan (los aterrizajes pasan de 800)
    if (/^(escalon|rejas)/.test(r)) assert.ok(tiron[0] < 500, `${r}: tirón ${Math.round(tiron[0])} a los ${tiron[1].toFixed(2)} s`);
  }
});
console.log(n, 'pruebas de movimiento');
