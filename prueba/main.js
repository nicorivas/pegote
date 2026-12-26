// El mapa de prueba de movimiento: la grilla, unas alturas, el cubo de gelatina y un panel para
// afinar todo en vivo. Se mueve a toques: cada tecla que baja es una celda (fisica.js), mantenerla no
// repite. Al este, el parque de plataformas (cosas.js, dibujado en cosas3d.js). Para probar sin
// manos: window.mov (manual, tocar, hold, advance, state).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, camera, sun, SUN_DIR, resize, render } from '../src/render.js';
import { makeMap, START, W, H, ZONAS, ZIGZAG } from './mapa.js';
import { PARAMS, createBody, step, pose, pedir, saltar, proximoCentro, DIRS } from './fisica.js';
import { recorrer, tramosDe } from './bot.js';
import { GEL, createJelly } from './gelatina.js';
import { BLANDO, createSoft } from './blando.js';
import { crearCosas3D } from './cosas3d.js';

const KEY = 'pegote:movimiento:v1';
const map = makeMap();
const P = { ...PARAMS }, G = { ...GEL }, B = { ...BLANDO };
// dos cubos para comparar: «fisica» (una red de partículas y resortes que la base arrastra) y
// «animada» (la de antes: resortes que patean los cambios de velocidad)
let modelo = 'fisica';
// pv: la versión de los valores del movimiento. Subirla cuando cambian los de partida, para que los
// guardados con los de antes no los tapen (el 14-dic pasó a 2: el movimiento más responsivo; a 3:
// doblar sin parar, toques más largos y frenar más al soltar; y a 4: a toques, y el cuerpo blando con
// más memoria de su forma, que también se guarda con esta versión)
const PV = 5;
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  // de la versión 4 (antes del salto solo a tiempo) se queda con todo menos el margen del salto
  if (s) { if (s.pv === PV || s.pv === 4) { Object.assign(P, s.P, s.pv === 4 ? { ventana: PARAMS.ventana } : {}); Object.assign(B, s.B); } Object.assign(G, s.G); if (s.modelo) modelo = s.modelo; }
} catch { /* nada guardado */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: 2, pv: PV, P, G, B, modelo })); } catch { /* sin almacenamiento */ } };

// ---------- el mapa: suelo y bloques, con la grilla dibujada en todas las caras ----------
const COLS = ['#7fae55', '#d9c48f', '#c99a62', '#a7a39b', '#b8775c'];
{
  const geos = [];
  const add = (x, y, z, w, h, d, col) => {
    const b = new THREE.BoxGeometry(w, h, d); b.translate(x + w / 2, y + h / 2, z + d / 2);
    const c = new THREE.Color(col), n = b.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; }
    b.setAttribute('color', new THREE.BufferAttribute(a, 3)); geos.push(b);
  };
  // el suelo, de a tramos por fila: sin las celdas de lava (son pozos; la lava la dibuja cosas3d.js)
  for (let z = 0; z < H; z++) for (let x = 0; x < W;) {
    if (map.base(x, z) < 0) { x++; continue; }
    let n = 1; while (x + n < W && map.base(x + n, z) >= 0) n++;
    add(x, -1, z, n, 1, 1, COLS[0]); x += n;
  }
  // los medios bloques, un poco más claros que los enteros de su altura
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const h = map.base(x, z);
    if (h > 0) add(x, 0, z, 1, h, 1, h % 1 ? new THREE.Color(COLS[Math.min(4, Math.ceil(h))]).lerp(new THREE.Color('#fff'), 0.35) : COLS[Math.min(4, h)]);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;
float gl1(float v){ float f = abs(fract(v + 0.5) - 0.5); return 1.0 - smoothstep(0.0, fwidth(v) * 1.2 + 0.012, f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 n = normalize(cross(dFdx(vWP), dFdy(vWP)));
  float l = abs(n.y) > 0.5 ? max(gl1(vWP.x), gl1(vWP.z)) : (abs(n.x) > 0.5 ? max(gl1(vWP.z), gl1(vWP.y)) : max(gl1(vWP.x), gl1(vWP.y)));
  diffuseColor.rgb *= 1.0 - 0.22 * l; }`);
  };
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#6f9a4c', roughness: 1 }));
  out.rotation.x = -Math.PI / 2; out.position.set(W / 2, -1.001, H / 2); out.receiveShadow = true; scene.add(out);
  // las rejas: barrotes y un pasamanos (y uno al medio en las de 1), en el borde entre dos celdas
  const bars = [];
  for (const f of map.fences) {
    const [a, b] = f.axis === 'x' ? [[f.at - 1, f.from], [f.at, f.from]] : [[f.from, f.at - 1], [f.from, f.at]];
    const base = Math.max(map.height(...a), map.height(...b));
    const piece = (along, y, len, hgt, th) => {
      const g = f.axis === 'x' ? new THREE.BoxGeometry(th, hgt, len) : new THREE.BoxGeometry(len, hgt, th);
      g.translate(f.axis === 'x' ? f.at : f.from + along, base + y, f.axis === 'x' ? f.from + along : f.at);
      bars.push(g);
    };
    for (let i = 0; i < 6; i++) piece(0.08 + (i * 0.84) / 5, f.F / 2, 0.04, f.F, 0.04);
    piece(0.5, f.F - 0.025, 1, 0.05, 0.07);
    if (f.F > 0.75) piece(0.5, f.F / 2, 1, 0.04, 0.05);
  }
  if (bars.length) {
    const fm = new THREE.Mesh(mergeGeometries(bars), new THREE.MeshStandardMaterial({ color: '#4b5160', roughness: 0.5, metalness: 0.3 }));
    fm.castShadow = fm.receiveShadow = true; scene.add(fm);
  }
}
scene.fog.near = 60; scene.fog.far = 220;

// ---------- el zigzag: un camino pintado en el suelo, con cronómetro ----------
{
  const tiles = ZIGZAG.map(([x, z], i) => {
    const g = new THREE.BoxGeometry(0.9, 0.02, 0.9); g.translate(x + 0.5, 0.01, z + 0.5);
    const c = new THREE.Color(i === 0 ? '#f49ab8' : i === ZIGZAG.length - 1 ? '#ff6f61' : '#fff6e6'), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let q = 0; q < n; q++) { a[3 * q] = c.r; a[3 * q + 1] = c.g; a[3 * q + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  const m = new THREE.Mesh(mergeGeometries(tiles), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  m.receiveShadow = true; scene.add(m);
}

// ---------- el cubo ----------
const jelly = createJelly(scene);
const soft = createSoft(scene, map);
let body = createBody(map, START.x, START.z);
soft.reset(body, B, P.gravedad);
const cosas3d = crearCosas3D(scene, map);
function showModel() {
  const f = modelo === 'fisica';
  soft.mesh.visible = soft.ghost.visible = f; jelly.mesh.visible = jelly.ghost.visible = !f;
  document.body.dataset.modelo = modelo;
}
// recalcular el pretensado de la red cuesta ~0,2 s: se hace cuando se suelta el control
let settleTimer = 0;
const resettle = () => { clearTimeout(settleTimer); settleTimer = setTimeout(() => soft.settle(B, P.gravedad), 250); };
const SUB = 1 / 240;

// el cronómetro: parte al salir de la celda rosada hacia la siguiente del camino, sigue mientras va
// celda por celda en orden y para cuando queda quieto en la coral. Salirse del camino lo anula.
const ZZKEY = 'pegote:movimiento:zigzag:3';   // :2 desde que el camino se mudó abajo (14-dic); :3 a toques
const zz = { estado: 'lejos', i: 0, t: 0, ultimo: null, mejor: null, bot: null };
try { zz.mejor = JSON.parse(localStorage.getItem(ZZKEY))?.mejor ?? null; } catch { /* nada guardado */ }
const en = (c, x, z) => c && c[0] === x && c[1] === z;
function cronometro() {
  const fin = ZIGZAG.length - 1, sig = body.dir >= 0 ? [body.cx + DIRS[body.dir][0], body.cz + DIRS[body.dir][1]] : null;
  if (zz.estado !== 'corre') {
    if (en(ZIGZAG[0], body.cx, body.cz) && body.dir < 0) zz.estado = 'listo';
    else if (zz.estado === 'listo' && en(ZIGZAG[0], body.cx, body.cz) && sig && en(ZIGZAG[1], ...sig)) { zz.estado = 'corre'; zz.i = 0; zz.t = 0; }
    else if (zz.estado === 'listo') zz.estado = 'lejos';
    if (zz.estado !== 'corre') return;
  }
  zz.t += SUB;
  if (en(ZIGZAG[zz.i + 1], body.cx, body.cz)) zz.i++;
  if (!en(ZIGZAG[zz.i], body.cx, body.cz) || (sig && !en(ZIGZAG[zz.i + 1], ...sig)) || body.air) { zz.estado = 'fuera'; return; }
  if (zz.i === fin && body.dir < 0) {
    zz.estado = 'llego'; zz.ultimo = zz.t;
    if (zz.mejor === null || zz.t < zz.mejor) { zz.mejor = zz.t; try { localStorage.setItem(ZZKEY, JSON.stringify({ mejor: zz.t })); } catch { /* sin almacenamiento */ } }
  }
}
// el mejor tiempo posible con los valores de ahora: el del jugador perfecto (prueba/bot.js)
let botTimer = 0;
// (en un mapa aparte: el mundo del parque lo lleva el reloj del cuerpo que se mueve en él)
const mapaBot = makeMap();
const botZigzag = () => { clearTimeout(botTimer); botTimer = setTimeout(() => { const r = recorrer(tramosDe(ZIGZAG), 'a tiempo', P, mapaBot, ZIGZAG[0]); zz.bot = r.falla ? null : r.t; }, 250); };
botZigzag();

// ---------- entrada ----------
// a toques: cada tecla que baja pide una celda (las repeticiones de una tecla mantenida no cuentan);
// espacio salta
const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
const brincar = () => { for (const e of saltar(body, map, P)) mostrarSalto(e); };
let wide = false, manualWant = null;
const want = () => (manualWant !== null ? manualWant : -1);   // solo para probar sin manos (mov.hold)
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code in KEYS) { e.preventDefault(); if (!e.repeat) pedir(body, KEYS[e.code], P); return; }
  if (e.code === 'Space') { e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); if (!e.repeat) brincar(); return; }
  if (e.code === 'KeyR') reset();
  else if (e.code === 'KeyZ') wide = !wide;
  else if (e.code === 'KeyH') document.body.classList.toggle('sin-panel');
  else if (e.code === 'KeyG') reset(ZIGZAG[0]);
  else if (/^Digit\d$/.test(e.code) || e.code === 'KeyB') { const est = map.estaciones.find((s) => s.tecla === (e.code === 'KeyB' ? 'B' : e.code.slice(5))); if (est) reset(est.bandera); }
});

function reset(at) { body = createBody(map, at ? at[0] : START.x, at ? at[1] : START.z); jelly.reset(); soft.reset(body, B, P.gravedad); camSnap = true; for (const g of brillos.values()) g.at = -Infinity; }

// ---------- simulación ----------
let acc = 0;
function advance(dt) {
  acc += dt;
  while (acc >= SUB) { acc -= SUB; sub(want()); }
}
function sub(w) {
  const ev = step(body, map, w, SUB, P);
  for (const e of ev) {
    if (e.t === 'centro') { if (!body.ox && !body.oz) pisar(e.cx, e.cz, e.at); }
    else if (e.t === 'reaparecer') { jelly.reset(); soft.reset(body, B, P.gravedad); camSnap = true; }
    else if (e.t === 'resorte') cosas3d.lanzo(e.cx, e.cz, body.t);
    // el rebote: el brillo de la celda tiene su máximo en el fondo del aplastón (primero el esperado,
    // después el que midió el cubo blando)
    else if (e.t === 'aplaston' || e.t === 'fondo') pisar(e.cx, e.cz, e.at);
    mostrarSalto(e);
  }
  cronometro();
  if (modelo === 'fisica') soft.simulate(SUB, body, ev, B, P.gravedad, DIRS);
  else {
    if (ev.length) jelly.kick(ev, G, DIRS);
    const p = pose(body);
    jelly.simulate(SUB, p.vx, p.vz, G);
  }
}

// ---------- cámara ----------
const focus = new THREE.Vector3(START.x + 0.5, 0, START.z + 0.5);
let camSnap = true, spanOverride = 0;
function updateCamera(dt) {
  const k = camSnap ? 1 : 1 - Math.exp(-dt * 6);
  camSnap = false;
  const p = pose(body);
  focus.x += (p.x - focus.x) * k; focus.y += (p.y - focus.y) * k; focus.z += (p.z - focus.z) * k;
  let span = spanOverride || (wide ? 34 : 14);
  if (camera.aspect < 1) span /= Math.max(0.6, camera.aspect);
  const D = span / (2 * Math.tan(camera.fov * Math.PI / 360)), PITCH = 52 * Math.PI / 180;
  camera.position.set(focus.x, focus.y + D * Math.sin(PITCH), focus.z + D * Math.cos(PITCH));
  camera.lookAt(focus.x, focus.y, focus.z);
  camera.near = 0.1; camera.far = D * 6 + 300; camera.updateProjectionMatrix();
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(SUN_DIR, 60);
  const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 160;
  sc.updateProjectionMatrix(); sun.shadow.normalBias = 0.02;
}

// ---------- el panel ----------
const SPEC = [
  ['Movimiento', P, [
    ['arranque', 'Velocidad con que sale de quieto (un toque)', 1, 8, 0.1, 'celdas/s'],
    ['acel', 'Aceleración con toques seguidos', 2, 60, 1, 'celdas/s²'],
    ['vmax', 'Velocidad máxima', 2, 14, 0.1, 'celdas/s'],
    ['freno', 'Freno al llegar y antes de doblar (menos = más inercia)', 5, 80, 0.5, 'celdas/s²'],
    ['cola', 'Toques que guarda por adelantado', 1, 4, 1, ''],
    ['curva', 'Velocidad con que dobla sin parar (× la de arranque; 0 = para y sale)', 0, 2, 0.05, ''],
    ['aturde', 'Aturdido al chocar, por cada celda/s del golpe', 0, 0.15, 0.005, 's'],
    ['rehace', 'Recién caído: lo que espera antes de trepar', 0, 0.5, 0.01, 's'],
    ['ventana', 'Salto: margen para que sea justo (antes o después del centro)', 0.02, 0.2, 0.005, 's'],
    ['salto1', 'Salto justo: el primero (una celda) dura', 0.15, 0.6, 0.01, 's'],
    ['salto2', 'El segundo seguido (dos celdas) dura', 0.2, 0.8, 0.01, 's'],
    ['salto3', 'El tercero y los que siguen (tres celdas) duran', 0.25, 1, 0.01, 's'],
    ['racha', 'La racha sigue si el próximo salto llega antes de', 0.2, 2, 0.05, 's'],
    ['gsalto', 'Gravedad del salto (más = más bajo)', 10, 60, 1, 'celdas/s²'],
    ['trepar', 'Lo que tarda en trepar un escalón', 0.4, 2, 0.05, 's'],
    ['encaramar', 'Lo que tarda en encaramarse a medio escalón o pasar una reja de 0,5', 0.3, 1.5, 0.05, 's'],
    ['subir', 'Velocidad con que sigue después de trepar (× la de arranque)', 0, 1, 0.05, ''],
    ['gravedad', 'Gravedad', 5, 80, 1, 'celdas/s²'],
  ]],
  ['El rebote (tecla B)', P, [
    ['rebote', 'El salto sale del rebote en todo el mapa (0 = solo en la estación B)', 0, 1, 1, ''],
    ['hondo2', 'Lo que se aplasta la gelatina para rebotar dos celdas', 0.02, 0.4, 0.005, ''],
    ['hondo3', 'Y para rebotar tres', 0.02, 0.5, 0.005, ''],
    ['muro', 'El aplastón contra un muro vale (× el del suelo)', 0.5, 5, 0.1, ''],
  ]],
  ['El parque', P, [
    ['resorte', 'Lo que dura el salto de un resorte (tres celdas)', 0.4, 1.4, 0.05, 's'],
    ['empuje', 'Lo que dura el empujón de un golpe (una celda atrás)', 0.15, 0.6, 0.01, 's'],
    ['inmune', 'Después de un golpe, nada lo golpea durante', 0, 3, 0.1, 's'],
    ['renace', 'En la lava: lo que tarda en volver a la bandera', 0.3, 2, 0.05, 's'],
  ]],
  ['Cuerpo blando (física)', B, [
    ['corte', 'Resistencia a ladearse (menos = se ladea más)', 300, 6000, 50, ''],
    ['rigidez', 'Resistencia a aplastarse', 1000, 8000, 50, ''],
    ['volumen', 'Cuida su volumen (se ensancha al aplastarse)', 300, 5000, 50, ''],
    ['amort', 'Amortiguación (menos = tiembla más tiempo)', 0.3, 8, 0.1, ''],
    ['agarre', 'Agarre de la base al suelo', 1000, 15000, 100, ''],
    ['peso', 'Peso (gravedad que siente)', 0, 2, 0.05, ''],
    ['tope', 'Cuánto se deja aplastar', 0.2, 0.85, 0.01, ''],
    ['memoria', 'Memoria de su forma entera', 0, 1000, 10, ''],
    ['estiron', 'Al trepar: cuánto se estira hacia arriba', 0, 1.5, 0.05, 'celdas'],
    ['musculo', 'Al trepar: fuerza que lo lleva (menos = más atraso y temblor)', 100, 3000, 50, ''],
    ['empujon', 'Empujón quieto contra un muro', 0, 3, 0.1, ''],
  ], 'fisica'],
  ['Gelatina animada (la de antes)', G, [
    ['inercia', 'Inercia (cuánto se ladea)', 0, 2, 0.05, ''],
    ['rigidez', 'Rigidez', 10, 300, 1, ''],
    ['amort', 'Amortiguación (menos = tiembla más)', 0.5, 30, 0.5, ''],
    ['aplaste', 'Aplaste al caer', 0, 0.1, 0.005, ''],
    ['choque', 'Aplaste al chocar', 0, 2, 0.05, ''],
    ['estirar', 'Se alarga con la velocidad', 0, 0.08, 0.002, ''],
    ['curva', 'Curvatura al ladearse', 1, 3, 0.1, ''],
    ['bulto', 'Se abomba al aplastarse', 0, 2, 0.05, ''],
    ['paso', 'Saltito en cada celda', 0, 1, 0.05, ''],
    ['giroCara', 'La cara gira adonde va (0 = mira a la cámara)', 0, 30, 1, ''],
  ], 'animada'],
];
const PRESETS = {
  'Gelatina': [{ ...PARAMS }, { ...GEL }, { ...BLANDO }],
  // cada giro es un paso aparte: para en el centro y sale de nuevo (el más marcado, a pulso)
  'Paso a paso': [{ ...PARAMS, curva: 0, cola: 1 }, { ...GEL }, { ...BLANDO }],
  'Squishy (pesado)': [{ ...PARAMS, arranque: 3, acel: 10, vmax: 4.5, freno: 14, curva: 0.8 }, { ...GEL, inercia: 1.4, rigidez: 30, amort: 5, aplaste: 0.05, bulto: 1.4, curva: 1.4, paso: 0.15 }, { ...BLANDO, corte: 350, rigidez: 1500, volumen: 2500, amort: 3, peso: 1.2, memoria: 150 }],
  'Firme': [{ ...PARAMS, arranque: 5, acel: 30, vmax: 7, freno: 45, curva: 1.3 }, { ...GEL, inercia: 0.45, rigidez: 140, amort: 10, aplaste: 0.015, choque: 0.4, bulto: 0.3, estirar: 0.01, paso: 0.2 }, { ...BLANDO, corte: 2500, rigidez: 4000, volumen: 3000, amort: 3 }],
};
const panel = document.getElementById('panel');
const inputs = [];
function buildPanel() {
  const fmt = (v, st) => (st >= 1 ? String(Math.round(v)) : v.toFixed(st >= 0.1 ? 1 : st >= 0.01 ? 2 : 3)).replace('.', ',');
  // el cubo: con física o animado (para comparar)
  const sel = document.createElement('div'); sel.className = 'btns modelo';
  for (const [m, label] of [['fisica', 'Cubo con física'], ['animada', 'Cubo animado (antes)']]) {
    const b = document.createElement('button'); b.textContent = label; b.dataset.m = m;
    b.addEventListener('click', () => { modelo = m; showModel(); reset([body.cx, body.cz]); save(); b.blur(); });
    sel.appendChild(b);
  }
  panel.appendChild(sel);
  for (const [title, obj, rows, only] of SPEC) {
    const box = document.createElement('div'); if (only) box.className = 'solo-' + only;
    panel.appendChild(box);
    const h = document.createElement('h2'); h.textContent = title; box.appendChild(h);
    for (const [k, label, min, max, st, unit] of rows) {
      const row = document.createElement('label'); row.className = 'row';
      const name = document.createElement('span'); name.textContent = label;
      const val = document.createElement('b');
      const inp = document.createElement('input'); Object.assign(inp, { type: 'range', min, max, step: st });
      const show = () => { val.textContent = fmt(obj[k], st) + (unit ? ' ' + unit : ''); };
      inp.value = obj[k]; show();
      inp.addEventListener('input', () => { obj[k] = Number(inp.value); show(); save(); if (obj === B || k === 'gravedad') resettle(); if (obj === P) botZigzag(); });
      inputs.push(() => { inp.value = obj[k]; show(); });
      row.append(name, val, inp); box.appendChild(row);
    }
  }
  const pr = document.createElement('div'); pr.className = 'btns';
  for (const [name, [p, g, bl]] of Object.entries(PRESETS)) {
    const b = document.createElement('button'); b.textContent = name;
    b.addEventListener('click', () => { Object.assign(P, p); Object.assign(G, g); Object.assign(B, bl); inputs.forEach((f) => f()); save(); soft.settle(B, P.gravedad); botZigzag(); b.blur(); });
    pr.appendChild(b);
  }
  const cp = document.createElement('button'); cp.textContent = 'Copiar valores';
  cp.addEventListener('click', async () => {
    const txt = JSON.stringify(modelo === 'fisica' ? { movimiento: P, blando: B } : { movimiento: P, gelatina: G });
    try { await navigator.clipboard.writeText(txt); cp.textContent = 'Copiados'; }
    catch { const t = document.getElementById('valores'); t.hidden = false; t.value = txt; t.select(); cp.textContent = 'Cópialos de abajo'; }
    setTimeout(() => { cp.textContent = 'Copiar valores'; }, 1600); cp.blur();
  });
  pr.appendChild(cp); panel.appendChild(pr);
  const ta = document.createElement('textarea'); ta.id = 'valores'; ta.hidden = true; ta.rows = 4; panel.appendChild(ta);
  const z = document.getElementById('zonas');
  for (const [n, d] of ZONAS) { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = n + ': '; li.append(b, d); z.appendChild(li); }
}
buildPanel();
showModel();
const speedEl = document.getElementById('vel');
const zzEl = { t: document.getElementById('zz-t'), msg: document.getElementById('zz-msg'), mejor: document.getElementById('zz-mejor'), bot: document.getElementById('zz-bot') };
const seg = (t) => (t === null ? '—' : t.toFixed(2).replace('.', ',') + ' s');
const ZZMSG = { lejos: 'G te lleva a la salida', listo: 'sal cuando quieras', corre: 'a la coral', fuera: 'te saliste: vuelve a la rosada', llego: '¡llegaste!' };
function drawZigzag() {
  zzEl.t.textContent = seg(zz.estado === 'corre' ? zz.t : zz.ultimo);
  zzEl.msg.textContent = ZZMSG[zz.estado];
  zzEl.mejor.textContent = seg(zz.mejor);
  zzEl.bot.textContent = seg(zz.bot);
}
// el brillo del piso: cada celda se ilumina al pisarla, con el máximo en el momento en que la base
// pasa o llega a su centro (el momento justo para saltar); dentro del margen del salto justo es
// amarilla, fuera, rosada. Antes de llegar sube (la celda a la que va, también la del aterrizaje)
const BRILLO = 0.3;   // s que tarda en subir hasta el máximo y en apagarse
const brillos = new Map();   // 'x,z' → { relleno, marco, at: el momento del centro, en el reloj del cuerpo }
const COL_JUSTO = new THREE.Color('#ffe066'), COL_PISA = new THREE.Color('#ffb3d0');
// un relleno y un marco: el cubo (0,84) tapa casi toda la celda que pisa; el marco, que llega al
// borde de la celda, se ve alrededor
const brilloGeo = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2);
const marcoGeo = (() => {
  const sh = new THREE.Shape([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  sh.holes.push(new THREE.Path([[-0.4, -0.4], [-0.4, 0.4], [0.4, 0.4], [0.4, -0.4]].map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2);
})();
function brillo(x, z) {
  const k = `${x},${z}`;
  let g = brillos.get(k);
  if (!g) {
    const mat = () => new THREE.MeshBasicMaterial({ color: COL_PISA, transparent: true, opacity: 0, depthWrite: false });
    const relleno = new THREE.Mesh(brilloGeo, mat()), marco = new THREE.Mesh(marcoGeo, mat());
    const y = map.height(x, z);
    relleno.position.set(x + 0.5, y + 0.03, z + 0.5); marco.position.set(x + 0.5, y + 0.035, z + 0.5);
    relleno.renderOrder = marco.renderOrder = 1; scene.add(relleno, marco);
    g = { relleno, marco, at: -Infinity }; brillos.set(k, g);
  }
  return g;
}
const pisar = (x, z, at) => { brillo(x, z).at = at; };
function drawBrillo() {
  const lleva = body.ox || body.oz;   // en una plataforma que viaja no pasa por centros
  const pc = lleva ? null : proximoCentro(body), p = pose(body);
  const ox = Math.floor(p.x), oz = Math.floor(p.z), sobre = !body.air && !body.salto && !lleva && body.muerto === null;
  if (pc) brillo(pc.cx, pc.cz);
  if (sobre) brillo(ox, oz);
  for (const [k, g] of brillos) {
    const [x, z] = k.split(',').map(Number);
    let dt = body.t - g.at;   // después del momento (o antes, si va hacia ella)
    if (pc && pc.cx === x && pc.cz === z && pc.t < Math.abs(dt)) dt = -pc.t;
    let b = Math.max(0, 1 - Math.abs(dt) / BRILLO);
    if (sobre && x === ox && z === oz) b = Math.max(b, 0.16);   // la que pisa, siempre un poco
    const col = Math.abs(dt) <= P.ventana ? COL_JUSTO : COL_PISA;
    g.relleno.visible = g.marco.visible = b > 0.01;
    if (b > 0.01) { const y = map.height(x, z); g.relleno.position.y = y + 0.03; g.marco.position.y = y + 0.035; }   // (un ascensor cambia de alto)
    g.relleno.material.opacity = 0.55 * b; g.marco.material.opacity = Math.min(1, 1.1 * b);
    g.relleno.material.color.copy(col); g.marco.material.color.copy(col);
  }
}
// lo que dice el último salto
const saltoEl = document.getElementById('salto');
let saltoHasta = 0;
// cuánto antes (−) o después (+) del momento fue el espacio, en centésimas: para afinar la mano
const cs = (dt) => { const n = Math.round(Math.abs(dt) * 100); return n === 0 ? 'en el momento' : `${dt < 0 ? 'temprano' : 'tarde'} ${n} cs`; };
// y lo que pasa en el parque: un golpe, la lava, un bicho aplastado, una bandera, un resorte
const AVISO = { golpe: ['golpe', 'golpe'], quemar: ['a la lava', 'golpe'], aplastar: ['¡aplastado!', 'justo'], bandera: ['bandera', 'justo'], resorte: ['resorte', 'justo'] };
const cuentaEl = document.getElementById('cuenta');
// la estación del parque donde está: qué hay que probar ahí
const estEl = document.getElementById('estbox');
let estAhora = null;
function mostrarEstacion() {
  const e = map.estaciones.find((s) => body.cx >= s.o[0] && body.cx < s.o[0] + s.dibujo[0].length && body.cz >= s.o[1] && body.cz < s.o[1] + s.dibujo.length) || null;
  if (e === estAhora) return;
  estAhora = e;
  estEl.innerHTML = e ? `<b>${e.tecla} · ${e.nombre}:</b> ${e.dice}` : '';
}
function mostrarSalto(e) {
  if (e.t === 'saltar' && e.hondo !== undefined) {
    // un rebote: cuánto se aplastó (lo que dio el largo) y cuán a tiempo
    saltoEl.textContent = `rebote · ${e.n} ${e.n > 1 ? 'celdas' : 'celda'} · aplastado ${e.hondo.toFixed(2).replace('.', ',')} · ${cs(e.dt)}`;
    saltoEl.className = 'justo';
  } else if (e.t === 'saltar') {
    saltoEl.textContent = `${'●'.repeat(Math.min(3, e.racha))} ${e.n} ${e.n > 1 ? 'celdas' : 'celda'} · ${cs(e.dt)}`;
    saltoEl.className = 'justo';
  } else if (e.t === 'fallar') {
    saltoEl.textContent = Number.isFinite(e.dt) && Math.abs(e.dt) < 0.5 ? `fuera de tiempo · ${cs(e.dt)}` : 'fuera de tiempo';
    saltoEl.className = 'falla';
  } else if (AVISO[e.t]) {
    saltoEl.textContent = e.t === 'golpe' ? `golpe: ${e.tipo}` : AVISO[e.t][0];
    saltoEl.className = AVISO[e.t][1];
  } else return;
  saltoHasta = body.t + 1.2;
}
setInterval(() => { if (body.t > saltoHasta) saltoEl.textContent = ''; }, 200);

// H esconde los paneles; el botón los muestra de nuevo
document.getElementById('mostrar').addEventListener('click', (e) => { document.body.classList.toggle('sin-panel'); e.currentTarget.blur(); });

// ---------- bucle ----------
let last = performance.now(), manual = false;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!manual) advance(dt);
  draw(dt);
  requestAnimationFrame(frame);
}
function draw(dt) {
  const p = pose(body);
  // el cubo animado no tiene cómo pasar una reja: la salta
  if (body.climb && body.fence > 0) p.y += (body.fence + 0.1) * Math.sin(Math.PI * Math.min(1, body.u));
  if (modelo === 'fisica') soft.draw(); else jelly.draw(p, body.u, body.dir >= 0 && !body.air, G);
  // recién golpeado: parpadea mientras nada lo golpea
  const parpadea = body.t < body.inmune && Math.floor(body.t * 14) % 2 === 1;
  (modelo === 'fisica' ? soft.mesh : jelly.mesh).visible = !parpadea;
  cosas3d.draw(body);
  mostrarEstacion();
  cuentaEl.textContent = body.golpes || body.caidas ? `golpes ${body.golpes} · caídas ${body.caidas}` : '';
  updateCamera(dt);
  speedEl.style.width = `${Math.min(100, (100 * Math.abs(body.v)) / Math.max(1, P.vmax))}%`;
  drawZigzag();
  drawBrillo();
  // render vuelve a mostrar lo que oculta: solo la silueta del cubo activo, y el brillo del piso no
  // entra a la pasada de los contornos
  render([modelo === 'fisica' ? soft.ghost : jelly.ghost, ...cosas3d.carteles, ...[...brillos.values()].filter((g) => g.marco.visible).flatMap((g) => [g.relleno, g.marco])]);
}
resize();
window.addEventListener('resize', resize);
requestAnimationFrame(frame);

// para probar sin manos (tools/ver.mjs mov:…): el tiempo avanza solo con advance
window.mov = {
  set manual(v) { manual = v; }, get manual() { return manual; },
  tocar(d) { pedir(body, d, P); },   // un toque, como una tecla que baja
  saltar: () => brincar(),           // espacio
  hold(d) { manualWant = d; },       // una tecla apretada (cuenta como toque cuando cambia; -1 la suelta)
  advance(sec) { advance(sec); draw(sec); },
  pasos(w, n) { for (let i = 0; i < n; i++) sub(w); draw(n * SUB); },   // n pasos de 1/240 s exactos con la tecla w
  reset, P, G, cosas3d,
  span(v) { spanOverride = v; camSnap = true; },   // ancho de lo que se ve (0 = el de siempre)
  zigzag: () => ({ ...zz }),
  state: () => ({ ...pose(body), cx: body.cx, cz: body.cz, dir: body.dir, v: body.v, air: body.air, golpes: body.golpes, caidas: body.caidas, sobre: !!body.sobre, modelo, ...(modelo === 'fisica' ? soft.state : { o: [jelly.state.o.x, jelly.state.o.y], q: jelly.state.q }) }),
};
