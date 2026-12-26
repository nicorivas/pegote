// Pruebas del parque de plataformas (prueba/cosas.js en el mapa de prueba, prueba/mapa.js), en Node:
// node tests/parque.test.mjs. Cada estación con lo que tiene que pasar, con tiempos exactos (el mundo
// lo lleva el reloj del cuerpo, así que se repite igual).
import assert from 'node:assert/strict';
import { createBody, step, pose, PARAMS, DIRS } from '../prueba/fisica.js';
import { createSoft, BLANDO } from '../prueba/blando.js';
import { makeMap } from '../prueba/mapa.js';
import { teclas, guion } from '../prueba/bot.js';
import { CAE } from '../prueba/cosas.js';
import { revisar } from '../tools/revisar-mov.mjs';

let n = 0;
const ok = (name, f) => { f(); n++; console.log('ok', name); };
const DT = 1 / 240, M = makeMap();
// corre desde (x, z) con teclas escritas («_1.15,E0.02,_3») o un guion ya armado ([[tecla, pasos]…]);
// devuelve el cuerpo, los eventos (con cuándo y dónde) y el paso más largo de la pose (sin contar las
// vueltas a la bandera)
function correr(x, z, seq, m = M) {
  const b = createBody(m, x, z), evs = [];
  const pasos = typeof seq === 'string' ? teclas(seq).map(([w, s]) => [w, Math.round(s / DT)]) : seq;
  let prev = pose(b), salto = 0, cuando = 0;
  for (const [w, k] of pasos) for (let i = 0; i < k; i++) {
    const ev = step(b, m, w, DT, PARAMS);
    for (const e of ev) evs.push({ ...e, at: b.t, x: b.cx, z: b.cz, y: b.y });
    const p = pose(b), d = Math.hypot(p.x - prev.x, p.z - prev.z);
    if (!ev.some((e) => e.t === 'reaparecer') && d > salto) { salto = d; cuando = b.t; }
    prev = p;
  }
  return { b, evs, salto, cuando, hay: (t) => evs.filter((e) => e.t === t) };
}
const fin = (r) => [r.b.cx, r.b.cz, +r.b.y.toFixed(2)];

ok('plataforma: se sube cuando para, viaja encima sin saltos y se baja al otro lado', () => {
  // la primera plataforma para 1,4 s en (31, 2), viaja 4 celdas en 2 s y para en (35, 2)
  const r = correr(30, 2, '_1.15,E0.02,_2.45,E0.02,_1');
  assert.deepEqual(fin(r), [36, 2, 0]);
  assert.equal(r.b.caidas, 0);
  assert.ok(r.salto < 0.03, `la pose dio un salto de ${r.salto.toFixed(3)} a los ${r.cuando.toFixed(2)} s`);
  // a mitad del viaje va encima, corrida con ella
  const m = correr(30, 2, '_1.15,E0.02,_1.2');
  assert.ok(m.b.sobre && m.b.ox > 1 && m.b.ox < 3, `a mitad del viaje: ${JSON.stringify(m.b.sobre)} ox ${m.b.ox}`);
});
ok('plataforma: los toques dados mientras viaja esperan a que pare', () => {
  const r = correr(30, 2, '_1.15,E0.02,_1.0,E0.02,_2');
  const salir = r.hay('salir');
  assert.equal(salir.length, 2);
  assert.ok(salir[1].at >= 3.4 && salir[1].at < 3.42, `salió a los ${salir[1].at.toFixed(3)} s (para a los 3,4)`);
  assert.deepEqual(fin(r), [36, 2, 0]);
});
ok('plataforma: recién partida todavía se alcanza; más tarde es caer a la lava y volver al comienzo', () => {
  // parte a los 1,4 s: andando, se sube si pasa la mitad del tramo antes de que se aleje `AGARRA`
  const a = correr(30, 2, '_1.6,E0.02,_3');
  assert.deepEqual(fin(a), [35, 2, 0]);
  assert.equal(a.b.caidas, 0);
  assert.ok(a.salto < 0.04, `se acomodó de golpe: ${a.salto.toFixed(3)}`);
  const r = correr(30, 2, '_1.75,E0.02,_2');
  assert.equal(r.b.caidas, 1);
  assert.equal(r.hay('quemar').length, 1);
  assert.deepEqual(r.hay('reaparecer')[0].cx, 30);
  assert.deepEqual(fin(r), [30, 2, 0]);
});
ok('plataforma: un salto le cae encima mientras viaja, si pasa cerca; si no, a la lava', () => {
  // E,J,J desde (28, 2): el salto de 2 llega a (32, 2) a los 0,925 s del guion; la plataforma pasa
  // por ahí a los 2,07 s
  const g = guion('E,J,J', PARAMS, M, [28, 2]);
  for (const [lleg, sube] of [[1.95, true], [2.07, true], [2.15, true], [2.25, false]]) {
    const r = correr(28, 2, [[-1, Math.round((lleg - 0.925) / DT)], ...g, [-1, 240 * 4]]);
    assert.equal(r.b.caidas, sube ? 0 : 1, `llegando a los ${lleg} s`);
    if (sube) {
      assert.deepEqual(fin(r), [35, 2, 0], `llegando a los ${lleg} s`);
      assert.ok(r.salto < 0.03, `llegando a los ${lleg} s se acomodó de golpe: ${r.salto.toFixed(3)}`);
    }
  }
});
ok('ascensor: lo sube de a poco a la meseta de 3 y se baja arriba', () => {
  const r = correr(42, 3, 'E0.02,_4,E0.02,_1');
  assert.deepEqual(fin(r), [44, 3, 3]);
  assert.equal(r.hay('caer').length, 0);
  // subiendo, el alto crece parejo (sin saltos de más de un paso de ascensor)
  const b = createBody(M, 42, 3); let y = 0, max = 0;
  for (const [w, s] of teclas('E0.02,_4')) for (let i = 0; i < Math.round(s / DT); i++) { step(b, M, w, DT, PARAMS); max = Math.max(max, Math.abs(b.y - y)); y = b.y; }
  assert.ok(max < 0.02, `el alto saltó ${max.toFixed(3)} en un paso`);
});
ok('baldosas que se caen: cruzarlas seguido pasa; quedarse encima es caer', () => {
  const r = correr(52, 2, 'E*10/0.2,_1');
  assert.deepEqual(fin(r), [62, 2, 0]);
  assert.equal(r.b.caidas, 0);
  assert.equal(r.hay('cruje').length, 8);
  const q = correr(52, 2, 'E*2/0.2,_1.5');
  assert.equal(q.b.caidas, 1);
  const c = q.hay('caer')[0], cruje = q.hay('cruje').at(-1);
  assert.ok(Math.abs(c.at - cruje.at - CAE.aviso) < 0.02, `cayó ${(c.at - cruje.at).toFixed(2)} s después de pisarla`);
  // y vuelven: después de `vuelve` s la celda está de nuevo
  const b = createBody(M, 52, 2);
  for (const [w, s] of teclas('E*2/0.2,_4')) for (let i = 0; i < Math.round(s / DT); i++) step(b, M, w, DT, PARAMS);
  assert.equal(M.height(54, 2), 0);
});
ok('baldosas al compás: un toque por compás cruza; quedarse es caer', () => {
  // grupo a firme de 0 a 1,2 s, b de 0,9 a 2,1 (cada 1,8 s): se pasa de una a otra mientras están las dos
  const r = correr(53, 5, '_0.6,E0.02,_0.33,E*9/0.9,_1');
  assert.equal(r.b.caidas, 0);
  assert.deepEqual(fin(r), [63, 5, 0]);
  assert.equal(correr(53, 5, 'E0.02,_2').b.caidas, 1);
});
ok('cintas: quieto, lo llevan (a la lava); de lado se cruzan con toques seguidos; en contra cuesta', () => {
  const r = correr(28, 9, 'E0.02,_4');
  assert.equal(r.b.caidas, 1);
  // dos toques al sur seguidos: no alcanza a llevarlo
  assert.deepEqual(fin(correr(30, 8, 'S*2/0.2,_1')), [30, 10, 0]);
  // en contra, a toques seguidos, anda a 1,5 celdas/s (sin cinta, un toque cada 0,2 s da una celda)
  const c = correr(28, 11, 'E*12/0.2');
  assert.ok(c.b.cx >= 31 && c.b.cx <= 33, `en contra llegó a ${c.b.cx}`);
});
ok('hielo: no frena ni dobla; para al salir o contra un bloque, y los toques esperan', () => {
  assert.deepEqual(fin(correr(41, 9, 'E0.02,_3')), [50, 9, 0]);
  const p = correr(44, 8, 'S0.02,_1.5');
  assert.deepEqual(fin(p), [44, 9, 0]);
  assert.equal(p.hay('chocar').length, 1);
  // un toque al sur mientras resbala al este: lo hace al parar, fuera de la pista
  const t = correr(41, 9, 'E0.02,_0.5,S0.02,_3');
  assert.deepEqual(fin(t), [50, 10, 0]);
});
ok('resortes: tres celdas, a una meseta de 2, de un resorte a otro y arriba de un muro de 3', () => {
  for (const [x, z, f] of [[52, 9, [56, 9, 2]], [52, 11, [59, 11, 0]], [52, 13, [56, 13, 3]]]) {
    const r = correr(x, z, 'E0.02,_2.5');
    assert.deepEqual(fin(r), f, `desde (${x}, ${z})`);
    assert.equal(r.b.caidas, 0);
  }
});
ok('pinchos fijos: entrar golpea y empuja una celda atrás; inmune un rato; saltando se pasan', () => {
  const r = correr(28, 18, 'E*3/0.3,_1.5');
  assert.equal(r.b.golpes, 1);
  assert.deepEqual(fin(r), [30, 18, 0]);
  const g = r.hay('golpe')[0], at = r.hay('aterrizar').find((e) => e.at > g.at);
  assert.ok(at && at.at - g.at < PARAMS.empuje + 0.01, 'el empujón dura `empuje`');
  // los saltos seguidos (1, 2, 3, 3 celdas) los pasan sin tocarlos
  const s = correr(28, 18, [...guion('E,J,J,J,J', PARAMS, M, [28, 18]), [-1, 240]]);
  assert.equal(s.b.golpes, 0);
  assert.deepEqual(fin(s), [38, 18, 0]);
});
ok('aplastador: quieto debajo lo golpea y lo saca; abajo es un muro', () => {
  const r = correr(54, 16, 'E0.02,_2');
  assert.equal(r.b.golpes, 1);
  assert.deepEqual(fin(r), [54, 16, 0]);
  // a los 1,4 s el primero está abajo: tocar hacia él choca y no se mueve
  const c = correr(54, 16, '_1.4,E0.02,_0.3');
  assert.equal(c.hay('chocar').length, 1);
  assert.equal(c.b.golpes, 0);
  assert.deepEqual(fin(c), [54, 16, 0]);
});
ok('sierras y bichos: quieto en su camino, golpean; un salto encima aplasta al bicho', () => {
  assert.ok(correr(41, 16, '_3').b.golpes >= 1, 'la sierra no lo golpeó');
  assert.ok(correr(30, 23, '_3').b.golpes >= 1, 'el bicho no lo golpeó');
  const s = correr(28, 23, [...guion('E,J,J,J', PARAMS, M, [28, 23]), [-1, 240]]);
  assert.equal(s.hay('aplastar').length, 1);
  assert.equal(s.b.golpes, 0);
});
ok('cada cuerpo tiene su mundo: dos corridas iguales dan lo mismo', () => {
  const a = correr(52, 2, 'E*2/0.2,_1.5'), b = correr(52, 2, 'E*2/0.2,_1.5');
  assert.deepEqual(a.evs.map((e) => [e.t, e.at]), b.evs.map((e) => [e.t, e.at]));
});
// el rebote necesita el cubo blando: corre con la gelatina (como la página: después de cada paso, la
// red avanza y deja en b.gel lo que mide)
function correrB(x, z, seq, P = PARAMS, m = M) {
  const b = createBody(m, x, z), soft = createSoft({ add() {} }, m), evs = [];
  soft.reset(b, BLANDO, P.gravedad);
  for (const [w, k] of seq) for (let i = 0; i < k; i++) {
    const ev = step(b, m, w, DT, P);
    soft.simulate(DT, b, ev, BLANDO, P.gravedad, DIRS);
    for (const e of ev) evs.push({ ...e, at: b.t, x: b.cx, z: b.cz });
  }
  return { b, evs, hay: (t) => evs.filter((e) => e.t === t) };
}
const saltos = (r) => r.hay('saltar').map((e) => e.n);
ok('rebote: caer de la meseta aplasta hondo y rebota tres celdas sobre la lava', () => {
  const r = correrB(40, 23, [...guion('E,_0.6,E,_1.2,E,B,J', PARAMS, M, [40, 23]), [-1, 360]]);
  assert.deepEqual(fin(r), [49, 23, 0]);
  assert.equal(r.b.caidas, 0);
  const [a] = r.hay('saltar');
  assert.ok(a.hondo > 0.3 && a.n === 3, `al caer de 2 se aplastó ${a.hondo.toFixed(3)} y saltó ${a.n}`);
  // el fondo llega después de aterrizar (la gelatina sigue cayendo sobre la base)
  const t = r.hay('aterrizar')[0].at, f = r.hay('fondo')[0].at;
  assert.ok(f - t > 0.06 && f - t < 0.13, `el fondo llegó ${(f - t).toFixed(3)} s después de aterrizar`);
});
ok('rebote: la cadena 1, 2, 3 sale de cuánto se aplasta al caer de cada salto', () => {
  const r = correrB(40, 25, [...guion('E,J,J,J,J', PARAMS, M, [40, 25]), [-1, 360]]);
  assert.deepEqual(saltos(r), [1, 2, 3, 3]);
  assert.deepEqual(fin(r), [50, 25, 0]);
  const h = r.hay('saltar').slice(1).map((e) => e.hondo);
  assert.ok(h[0] < h[1] && h[1] < h[2], `cada salto más largo cae más fuerte: ${h.map((x) => x.toFixed(3))}`);
  // con P.rebote, lo mismo en las zanjas del mapa (fuera del parque)
  const P = { ...PARAMS, rebote: 1 }, z = correrB(15, 13, [...guion('E,J,J,J,J', P, M, [15, 13]), [-1, 360]], P);
  assert.deepEqual(saltos(z), [1, 2, 3, 3]);
  assert.deepEqual(fin(z), [25, 13, 1]);
});
ok('rebote: contra el muro, espacio en el fondo rebota tres celdas hacia atrás, y al caer otra vez', () => {
  const r = correrB(46, 27, [...guion('E,_0.18,E,_0.18,E,_0.18,E,B,J', PARAMS, M, [46, 27]), [-1, 360]]);
  const [c] = r.hay('chocar'), [s] = r.hay('saltar');
  assert.ok(c.v > 4, `chocó a ${c.v}`);
  assert.equal(s.dir, 3); assert.equal(s.n, 3);
  assert.deepEqual(fin(r), [43, 27, 0]);
  assert.equal(r.b.caidas, 0);
  // quieto contra el muro, un toque no rebota (no hay golpe con velocidad)
  const q = correrB(49, 27, [...guion('E,B', PARAMS, M, [49, 27]), [-1, 240]]);
  assert.equal(q.hay('fondo').length, 0);
  assert.deepEqual(fin(q), [49, 27, 0]);
});
ok('rebote: el momento es el fondo del aplastón, con `ventana` de margen antes y después', () => {
  for (const [c, vale] of [['-0.07', false], ['-0.05', true], ['', true], ['+0.05', true], ['+0.07', false]]) {
    const r = correrB(40, 25, [...guion(`E,J,J${c}`, PARAMS, M, [40, 25]), [-1, 240]]);
    assert.deepEqual(saltos(r), vale ? [1, 2] : [1], `espacio ${c || 'en el fondo'}`);
    if (!vale) assert.equal(r.hay('fallar').length, 1);
  }
});
ok('rebote: pasado el fondo, el siguiente es más chico: rebota una celda (y cae a la lava)', () => {
  const r = correrB(40, 23, [...guion('E,_0.6,E,_1.2,E,B+0.2', PARAMS, M, [40, 23]), [-1, 240]]);
  const f = r.hay('fondo');
  assert.ok(f.length >= 2 && f[1].hondo < f[0].hondo / 3, `fondos ${f.map((e) => e.hondo.toFixed(3))}`);
  assert.deepEqual(saltos(r), [1]);
  assert.equal(r.b.caidas, 1);
});
ok('rebote: con el cubo blando, dos corridas iguales dan lo mismo', () => {
  const g = guion('E,J,J,J,J', PARAMS, M, [40, 25]);
  const a = correrB(40, 25, g), b = correrB(40, 25, g);
  assert.deepEqual(a.evs.map((e) => [e.t, e.at, e.hondo]), b.evs.map((e) => [e.t, e.at, e.hondo]));
});
ok('blando, cuadro a cuadro: en el parque la malla no se mete ni se da vuelta', () => {
  for (const r of ['plataforma', 'plataforma-salto', 'ascensor', 'resortes-cadena', 'hielo-poste', 'cinta', 'golpe-aplastador', 'aplasta-bicho', 'rebote-caida', 'rebote-cadena', 'rebote-muro']) {
    const { mete, pliegue } = revisar(r);
    assert.ok(mete[0] < 0.005, `${r}: se mete ${mete[0].toFixed(3)} a los ${mete[1].toFixed(2)} s`);
    assert.ok(pliegue[0] > 0.3, `${r}: pliegue ${pliegue[0].toFixed(2)} a los ${pliegue[1].toFixed(2)} s`);
  }
});
console.log(n, 'pruebas del parque');
