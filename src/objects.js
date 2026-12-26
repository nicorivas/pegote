// Cómo se ve cada cosa: modelos hechos de primitivas, con el color en los vértices y una sola
// malla por modelo (una geometría por tipo y variante, compartida). Medidas en vóxeles (1 = 5 cm):
// cada modelo cabe en su caja [ancho, alto, fondo] de level.js, centrado en x y z y apoyado en y = 0,
// con el frente hacia +z. Los muebles y las estructuras se arman con sus partes, en coordenadas del mundo.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TYPES, W, H } from './level.js';

// materia sin brillo y colores de las cosas reales: el detalle sale de la luz, la sombra y la forma
export const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
export const GHOST = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false });

export const P = {
  red: '#bf3a30', tomato: '#d2462c', pink: '#e2a0ab', coral: '#df7459', orange: '#dd7f2e', yellow: '#e6c046', lime: '#a3bd4f',
  green: '#4c8a37', dkgreen: '#2f6530', leaf: '#5f9b3d', sage: '#8fae7a', teal: '#3c958c', sky: '#79aed2', blue: '#3a63a8', navy: '#2a3c60',
  lilac: '#9a89bf', cream: '#ece1c8', white: '#efede6', paper: '#e6dfcd', grey: '#a6a49f', dgrey: '#686662', dark: '#2c292c',
  brown: '#6a4630', wood: '#a3734a', lwood: '#caa073', oak: '#b4865a', terra: '#b65f3d', clay: '#c4794f', gold: '#cfa22b',
  silver: '#bcbfc1', copper: '#b4713b', skin: '#e6bf9d', glass: '#c9dfe4', soil: '#523a29', bark: '#5d4331', stone: '#9c968c',
  plaster: '#e8dcc6', roof: '#8f4a36', fence: '#9c7652',
};
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

let parts = [];
const C = new THREE.Color(), M4 = new THREE.Matrix4(), E = new THREE.Euler();
function push(g, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (rx || ry || rz) g.applyMatrix4(M4.makeRotationFromEuler(E.set(rx, ry, rz)));
  g.translate(x, y, z);
  const pos = g.attributes.position, n = pos.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    C.set(typeof col === 'function' ? col(pos.getX(i) - x, pos.getY(i) - y, pos.getZ(i) - z) : col);
    a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  parts.push(g);
}
// y es el centro de la pieza
const box = (w, h, d, col, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => push(new THREE.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz);
const cyl = (rt, rb, h, col, x = 0, y = 0, z = 0, seg = 14, rx = 0, rz = 0, ry = 0) => push(new THREE.CylinderGeometry(rt, rb, h, seg), col, x, y, z, rx, ry, rz);
const ball = (r, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14) => push(new THREE.SphereGeometry(r, seg, Math.max(6, (seg * 0.7) | 0)), col, x, y, z, 0, 0, 0, sx, sy, sz);
const dome = (r, col, x = 0, y = 0, z = 0, sy = 1, seg = 14, rx = 0) => push(new THREE.SphereGeometry(r, seg, 7, 0, Math.PI * 2, 0, Math.PI / 2), col, x, y, z, rx, 0, 0, 1, sy, 1);
const cone = (r, h, col, x = 0, y = 0, z = 0, seg = 12, rx = 0, rz = 0, ry = 0) => push(new THREE.ConeGeometry(r, h, seg), col, x, y, z, rx, ry, rz);
const tor = (R, r, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, seg = 18) => push(new THREE.TorusGeometry(R, r, 7, seg, arc), col, x, y, z, rx, ry, rz);
const pick = (arr, v) => arr[((v % arr.length) + arr.length) % arr.length];
const H2 = Math.PI / 2;

// una rueda de lado: neumático y llanta, eje en x
const wheel = (r, t, x, y, z, rim = P.grey) => { cyl(r, r, t, P.dark, x, y, z, 16, 0, H2); cyl(r * .55, r * .55, t * 1.05, rim, x, y, z, 12, 0, H2); };
const wheelZ = (r, t, x, y, z, rim = P.grey) => { cyl(r, r, t, P.dark, x, y, z, 16, H2); cyl(r * .55, r * .55, t * 1.05, rim, x, y, z, 12, H2); };

const MODELS = {
  // ---------- 5 cm ----------
  moneda(v) { const c = pick([P.gold, P.silver, P.copper], v); cyl(.42, .42, .1, c, 0, .05, 0, 18); cyl(.32, .32, .11, shade(c, .85), 0, .055, 0, 18); },
  boton(v) { const c = pick([P.navy, P.red, P.cream], v); cyl(.36, .36, .1, c, 0, .05, 0, 14); tor(.3, .04, shade(c, .8), 0, .1, 0, H2); for (const [a, b] of [[-.08, -.08], [.08, -.08], [-.08, .08], [.08, .08]]) cyl(.035, .035, .12, P.dark, a, .06, b, 6); },
  anillo() { tor(.27, .07, P.gold, 0, .08, 0, H2); ball(.11, '#7fd0e6', 0, .14, .27, 1, 1, 1, 8); cyl(.13, .1, .06, P.gold, 0, .1, .27, 8, H2); },
  tapa(v) { const c = pick([P.red, P.yellow, P.navy], v); cyl(.34, .34, .16, c, 0, .08, 0, 16); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; box(.06, .14, .06, shade(c, .8), Math.cos(a) * .35, .07, Math.sin(a) * .35, -a); } },
  bolita(v) { const c = pick([P.sky, P.teal, P.coral], v); ball(.33, c, 0, .33, 0, 1, 1, 1, 12); ball(.15, shade(c, .7), .06, .38, .16, 1, .4, .5, 8); },
  dado() { box(.66, .66, .66, P.white, 0, .33, 0); for (const [a, b] of [[0, 0], [-.17, -.17], [.17, .17], [-.17, .17], [.17, -.17]]) ball(.055, P.dark, a, .665, b, 1, .3, 1, 6); for (const [a, b] of [[-.14, -.14], [.14, .14]]) ball(.055, P.dark, a, .33 + b, .335, 1, 1, .3, 6); },
  chinita() { dome(.3, P.red, 0, 0, 0, .7); box(.02, .21, .58, P.dark, 0, .1, 0); ball(.13, P.dark, .3, .08, 0); for (const [a, b] of [[.05, .12], [-.1, -.1], [.1, -.14], [-.08, .16]]) ball(.055, P.dark, a, .19, b, 1, .5, 1, 6); },
  caracol() { box(.85, .1, .22, '#b9a58a', 0, .05, 0); ball(.26, '#b9773d', -.08, .3, 0, 1, 1, .78); tor(.13, .05, '#8d5527', -.08, .3, .2, 0, 0, 0); for (const z of [-.06, .06]) cyl(.02, .02, .2, '#b9a58a', .36, .19, z, 4, 0, -.4); },
  bellota() { ball(.3, P.wood, 0, .32, 0, 1, 1.05, 1); dome(.33, P.brown, 0, .5, 0, .6); cyl(.03, .04, .14, P.brown, 0, .76, 0, 5); },
  hoja(v) { const c = pick(['#c2803a', '#a85b2c', '#c9a14a'], v); ball(.46, c, 0, .05, 0, 1, .08, .62, 10); box(.9, .04, .04, shade(c, .7), 0, .09, 0); },
  piedrita(v) { ball(.34, pick([P.stone, '#8a847b', '#b3a996'], v), 0, .17, 0, 1.15, .6, .9, 7); },
  frutilla() { cone(.32, .6, P.tomato, 0, .32, 0, 10, Math.PI); for (let i = 0; i < 5; i++) { const a = i * 1.256; cone(.09, .22, P.leaf, Math.cos(a) * .13, .64, Math.sin(a) * .13, 5, Math.sin(a) * .9, -Math.cos(a) * .9); } },
  uva(v) { const c = pick(['#5b2f5e', '#9db347'], v); for (const [a, b, z, r] of [[0, .62, 0, .17], [-.15, .5, .08, .16], [.15, .5, -.06, .16], [0, .45, .15, .15], [-.08, .3, -.05, .15], [.1, .3, .07, .14], [0, .15, 0, .13]]) ball(r, c, a, b, z, 1, 1, 1, 8); cyl(.02, .02, .15, P.brown, 0, .85, 0, 4); },
  reloj() { tor(.3, .06, P.dark, 0, .3, 0, 0, 0, 0); cyl(.22, .22, .14, P.silver, 0, .3, .05, 14, H2); cyl(.18, .18, .15, P.white, 0, .3, .055, 14, H2); box(.02, .14, .02, P.dark, 0, .35, .14); box(.1, .02, .02, P.dark, .04, .3, .14); },

  // ---------- 10 cm ----------
  taza(v) { const c = pick([P.white, P.sky, P.coral], v); cyl(.95, .9, .12, c, 0, .06, 0, 18); cyl(.62, .48, 1.1, c, 0, .7, 0, 18); cyl(.56, .56, .02, P.brown, 0, 1.2, 0, 16); tor(.24, .07, c, .65, .72, 0, 0, 0, 0); },
  vaso() { cyl(.6, .5, 1.8, P.glass, 0, .9, 0, 16); cyl(.52, .48, 1.2, '#e9c66b', 0, .62, 0, 16); },
  salero() { cyl(.36, .4, 1.4, P.glass, 0, .7, 0, 12); cyl(.32, .36, 1, P.white, 0, .52, 0, 12); dome(.38, P.silver, 0, 1.4, 0, .9); },
  manzana(v) { ball(.85, pick([P.red, P.lime, '#d8653a'], v), 0, .85, 0, 1, .92, 1); cyl(.05, .06, .35, P.brown, 0, 1.75, 0, 5); ball(.2, P.leaf, .18, 1.75, 0, 1.4, .3, .8, 6); },
  tomate() { ball(.9, P.tomato, 0, .75, 0, 1, .8, 1, 14); for (let i = 0; i < 5; i++) { const a = i * 1.256; box(.5, .05, .14, P.leaf, Math.cos(a) * .22, 1.47, Math.sin(a) * .22, -a); } cyl(.05, .06, .2, P.leaf, 0, 1.55, 0, 5); },
  pan() { ball(.62, '#d29a52', -.38, .45, 0, 1.1, .7, 1.4); ball(.62, '#d29a52', .38, .45, 0, 1.1, .7, 1.4); box(.06, .2, 1.5, '#e9c48a', -.38, .88, 0); box(.06, .2, 1.5, '#e9c48a', .38, .88, 0); },
  zanahoria() { cyl(.36, .3, .45, P.orange, 0, .22, 0, 10); for (let i = 0; i < 5; i++) { const a = i * 1.256; cyl(.035, .05, 1.4, P.leaf, Math.cos(a) * .12, 1.1, Math.sin(a) * .12, 5, Math.sin(a) * .3, -Math.cos(a) * .3); ball(.12, P.green, Math.cos(a) * .3, 1.75, Math.sin(a) * .3, 1, .6, 1, 6); } },
  pato() { ball(.62, P.yellow, 0, .55, 0, 1.25, .8, 1); ball(.38, P.yellow, .45, 1.15, 0); box(.34, .1, .26, P.orange, .88, 1.1, 0); for (const z of [-.18, .18]) ball(.06, P.dark, .72, 1.26, z, 1, 1, 1, 6); cone(.2, .4, P.yellow, -.75, .8, 0, 6, 0, 1.2); },
  autito(v) { const c = pick([P.red, P.blue, P.teal], v); box(1.9, .38, .9, c, 0, .33, 0); box(1, .3, .82, c, -.1, .66, 0); box(.75, .26, .84, P.glass, -.1, .66, 0); for (const [a, b] of [[-.58, -.42], [.58, -.42], [-.58, .42], [.58, .42]]) wheelZ(.18, .12, a, .18, b); },
  tenis() { ball(.62, '#cfdc4b', 0, .62, 0); tor(.62, .03, P.white, 0, .62, 0, .5, 0, .3, Math.PI * 2, 24); },
  cactus() { cyl(.75, .55, .8, P.terra, 0, .4, 0, 12); cyl(.7, .7, .05, P.soil, 0, .8, 0, 12); cyl(.28, .3, .9, P.green, 0, 1.25, 0, 9); dome(.28, P.green, 0, 1.7, 0); cyl(.12, .12, .3, P.green, .38, 1.3, 0, 7); dome(.12, P.green, .38, 1.45, 0); box(.24, .12, .12, P.green, .22, 1.18, 0); ball(.09, P.pink, 0, 1.97, 0, 1, 1, 1, 6); },
  rana() { ball(.75, P.green, 0, .4, 0, 1.15, .55, 1); for (const z of [-.3, .3]) { ball(.2, P.green, .4, .78, z); ball(.11, P.cream, .5, .82, z, 1, 1, 1, 6); ball(.06, P.dark, .58, .84, z, 1, 1, 1, 5); } for (const z of [-.7, .7]) box(.5, .15, .3, P.dkgreen, -.4, .1, z); },
  despertador() { cyl(.72, .72, .7, P.red, 0, .9, 0, 18, H2); cyl(.6, .6, .72, P.white, 0, .9, .01, 18, H2); box(.04, .45, .04, P.dark, 0, 1.05, .38); box(.32, .04, .04, P.dark, .12, .9, .38); for (const x of [-.45, .45]) { dome(.3, P.silver, x, 1.5, 0, .7); cyl(.04, .04, .3, P.dark, x * 1.2, .15, .1, 5, 0, -x * .6); } cyl(.05, .05, .3, P.silver, 0, 1.68, 0, 5); },

  // ---------- 20 cm ----------
  plato() { cyl(2.4, 1.6, .35, P.white, 0, .18, 0, 24); cyl(1.6, 1.6, .02, '#e2ded4', 0, .36, 0, 24); tor(2.2, .08, P.sky, 0, .34, 0, H2, 0, 0, Math.PI * 2, 28); },
  tetera(v) { const c = pick([P.white, P.teal, '#7a8f6a'], v); ball(1.5, c, 0, 1.6, 0, 1, .95, 1); cyl(.7, .9, .3, c, 0, 3.05, 0, 14); ball(.22, P.dark, 0, 3.3, 0); cyl(.16, .3, 1.4, c, 1.35, 1.9, 0, 8, 0, -.8); tor(.55, .14, c, -1.4, 1.8, 0, 0, 0, 0); cyl(1.1, 1.1, .2, shade(c, .85), 0, .1, 0, 16); },
  florero(v) { cyl(.75, .55, 2.6, P.glass, 0, 1.3, 0, 12); cyl(.6, .5, 1.6, '#a9c9cc', 0, .82, 0, 12); for (let i = 0; i < 4; i++) { const a = i * 1.57 + .4, c = pick([P.yellow, P.coral, P.white, P.lilac], v + i); cyl(.04, .04, 2.2, P.leaf, Math.cos(a) * .2, 3.4, Math.sin(a) * .2, 4, Math.sin(a) * .2, -Math.cos(a) * .2); ball(.32, c, Math.cos(a) * .42, 4.55, Math.sin(a) * .42, 1, .6, 1, 8); ball(.12, P.yellow, Math.cos(a) * .42, 4.72, Math.sin(a) * .42, 1, .6, 1, 6); } },
  libro(v) { const c = pick([P.navy, P.red, P.green], v); box(4, .18, 3, c, 0, .09, 0); box(3.8, .66, 2.85, P.paper, .05, .5, 0); box(4, .18, 3, c, 0, .92, 0); box(.2, 1, 3, c, -1.9, .5, 0); },
  radio(v) { const c = pick([P.cream, P.teal, P.red], v); box(5, 2.6, 1.8, c, 0, 1.3, 0); box(2.6, 1.8, .1, P.dgrey, -1, 1.3, .92); for (let i = 0; i < 5; i++) box(2.4, .08, .12, shade(c, .7), -1, .65 + i * .32, .97); box(1.4, .6, .1, '#e8d6a0', 1.4, 1.8, .92); for (const x of [1, 1.8]) cyl(.25, .25, .25, P.dark, x, .8, .95, 10, H2); box(4.6, .3, .3, P.dark, 0, 2.75, 0); cyl(.04, .04, .9, P.silver, 1.9, 3, 0, 4, 0, -.9); },
  chala(v) { const c = pick([P.blue, P.coral, P.yellow], v); box(4.6, .3, 1.7, c, 0, .15, 0); ball(.85, c, 1.8, .15, 0, 1, .18, 1, 10); ball(.85, c, -1.8, .15, 0, 1, .18, 1, 10); tor(.7, .1, P.dark, .6, .3, 0, 0, H2, 0, Math.PI); },
  tarro(v) { const c = pick([P.blue, P.yellow, P.white], v); cyl(1.4, 1.4, 2.5, P.silver, 0, 1.25, 0, 18); cyl(1.42, 1.42, 1.5, c, 0, 1.15, 0, 18); cyl(1.2, 1.2, .1, shade(P.silver, .8), 0, 2.52, 0, 16); push(new THREE.TorusGeometry(1.3, .05, 6, 16, Math.PI), P.dgrey, 0, 2.45, 0, 0, H2, 0, 1, .35, 1); },
  hueso() { cyl(.22, .22, 2.2, P.cream, 0, .4, 0, 8, 0, H2); for (const x of [-1.15, 1.15]) for (const z of [-.2, .2]) ball(.28, P.cream, x, .4, z, 1, 1, 1, 8); },
  lechuga() { for (const [a, b, z, r] of [[0, .9, 0, .9], [.7, .7, .3, .75], [-.7, .7, -.2, .75], [.2, .7, -.75, .7], [-.3, .65, .75, .7]]) ball(r, b > .8 ? '#a9cc6a' : P.leaf, a, b, z, 1, .85, 1, 10); },
  empanada() { push(new THREE.CylinderGeometry(1.3, 1.3, .7, 16, 1, false, -H2, Math.PI), '#d69a4c', 0, .35, -.7, 0, 0, 0, 1.1, 1, 1.05); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI; ball(.18, '#c4843a', Math.cos(a) * 1.4, .3, Math.sin(a) * 1.35 - .7, 1, .7, 1, 6); } },
  pina() { ball(1.3, P.gold, 0, 1.5, 0, 1, 1.15, 1, 10); for (let i = 0; i < 7; i++) { const a = i * .9; cone(.28, 1.6, P.dkgreen, Math.cos(a) * .25, 3.9, Math.sin(a) * .25, 5, Math.sin(a) * .45, -Math.cos(a) * .45); } },
  fuente() { push(new THREE.SphereGeometry(2.4, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), P.white, 0, 1.15, 0, 0, 0, 0, 1, .45, 1); cyl(2.4, 2.4, .1, '#e7e1d4', 0, 1.1, 0, 18); for (const [a, z, c] of [[-.8, -.4, P.red], [.7, -.5, P.orange], [0, .7, P.lime], [-.1, -.1, P.yellow], [.9, .6, P.red]]) ball(.62, c, a, 1.4, z, 1, .9, 1, 10); },
  pelota() { ball(1.95, P.white, 0, 1.95, 0, 1, 1, 1, 16); for (const [a, b, c] of [[0, 1, 0], [.9, .3, .4], [-.8, .2, -.6], [.2, .1, 1], [-.3, .5, .9], [.7, -.2, -.8], [-.9, -.3, .3]]) { const d = new THREE.Vector3(a, b, c).normalize(); ball(.55, P.dark, d.x * 1.75, 1.95 + d.y * 1.75, d.z * 1.75, 1, 1, 1, 6); } },
  robot(v) { const c = pick([P.sky, P.silver, P.lime], v); box(2, 1.6, 1.4, c, 0, 1.75, 0); box(1.5, 1, 1.3, P.grey, 0, 3.1, 0); box(.9, .3, .05, P.dark, 0, 3.15, .66); for (const x of [-.25, .25]) ball(.1, P.yellow, x, 3.15, .68, 1, 1, .5, 6); cyl(.04, .04, .4, P.dgrey, 0, 3.75, 0, 5); ball(.11, P.red, 0, 3.95, 0); for (const x of [-1.25, 1.25]) box(.45, 1.2, .5, P.grey, x, 1.75, 0); for (const x of [-.45, .45]) box(.6, .95, .9, P.dgrey, x, .48, 0); },
  palita(v) { const c = pick([P.red, P.blue, P.yellow], v); cyl(.15, .15, 3.2, c, -.9, .25, 0, 6, 0, H2); box(.8, .3, .8, c, -2.5, .25, 0); push(new THREE.CylinderGeometry(.9, .9, .2, 12, 1, false, 0, Math.PI), c, 1.4, .1, 0, 0, H2, 0, 1, 1, 1); box(1.4, .2, 1.6, c, 1.4, .1, 0); },
  baldecito(v) { const c = pick([P.red, P.blue, P.yellow], v); cyl(1.45, 1.1, 2.6, c, 0, 1.3, 0, 16); cyl(1.3, 1.3, .05, '#e2cf96', 0, 2.3, 0, 16); push(new THREE.TorusGeometry(1.35, .05, 6, 16, Math.PI), shade(c, .7), 0, 2.6, 0, 0, H2, 0, 1, .3, 1); },
  flor(v) { const c = pick([P.yellow, P.coral, P.white, P.lilac, P.red], v); cyl(.05, .06, 3, P.leaf, 0, 1.5, 0, 5); ball(.25, P.leaf, .2, 1.2, 0, 1.4, .3, .6, 6); for (let i = 0; i < 6; i++) { const a = i * 1.047; ball(.2, c, Math.cos(a) * .25, 3.45, Math.sin(a) * .25, 1, .4, 1, 6); } ball(.15, P.yellow, 0, 3.52, 0, 1, .7, 1, 6); },
  macetita(v) { cyl(1.4, 1, 1.8, P.terra, 0, .9, 0, 12); cyl(1.5, 1.5, .3, shade(P.terra, .9), 0, 1.7, 0, 12); cyl(1.25, 1.25, .05, P.soil, 0, 1.75, 0, 12); const c = pick([P.green, P.leaf, P.sage], v); for (const [a, b, z, r] of [[0, 2.8, 0, .9], [.6, 2.5, .3, .6], [-.6, 2.45, -.3, .6], [.2, 3.4, -.2, .5]]) ball(r, c, a, b, z, 1, .9, 1, 8); },
  temporizador() { dome(1.4, P.white, 0, .3, 0, 1); cyl(1.4, 1.4, .3, P.white, 0, .15, 0, 16); tor(1.15, .12, P.red, 0, 1.15, 0, H2, 0, 0); cyl(.35, .4, .5, P.red, 0, 1.75, 0, 10); box(.1, .05, .8, P.dark, 0, 1.68, .9, 0, -.6); },

  // ---------- 40 cm ----------
  regadera(v) { const c = pick([P.green, P.sky, P.silver], v); cyl(1.4, 1.5, 4, c, -1.6, 2, 0, 16); cyl(.12, .22, 3.6, c, 1.2, 3, 0, 8, 0, -1.05); cone(.45, .4, c, 2.8, 4.6, 0, 10, 0, -1.05); cyl(.45, .45, .08, shade(c, .8), 2.98, 4.7, 0, 10, 0, -1.05); tor(1, .15, c, -1.6, 4.4, 0, 0, 0, 0, Math.PI); },
  balde(v) { const c = pick([P.blue, P.silver, P.red], v); cyl(3, 2.4, 5.6, c, 0, 2.8, 0, 20); cyl(2.85, 2.85, .05, '#7aa6c4', 0, 5, 0, 18); push(new THREE.TorusGeometry(2.9, .1, 6, 18, Math.PI), P.dgrey, 0, 5.6, 0, 0, H2, 0, 1, .18, 1); tor(3.02, .12, shade(c, .8), 0, 5.5, 0, H2); },
  maceta(v) { cyl(3, 2.2, 4.4, P.terra, 0, 2.2, 0, 16); cyl(3.05, 3.05, .6, shade(P.terra, .9), 0, 4.1, 0, 16); cyl(2.7, 2.7, .05, P.soil, 0, 4.3, 0, 16); const c = pick([P.green, P.sage, P.dkgreen], v); for (let i = 0; i < 7; i++) { const a = i * .9; ball(1.1, c, Math.cos(a) * 1.2, 6 + (i % 3) * .5, Math.sin(a) * 1.2, .7, 1.4, .7, 7); } ball(1.2, c, 0, 7.2, 0, 1, 1, 1, 8); },
  gnomo(v) { const c = pick([P.blue, P.green, P.navy], v); cyl(1.5, 1.8, 2.6, c, 0, 1.3, 0, 12); box(3, .3, .8, P.brown, 0, 2.2, .9); ball(1, P.skin, 0, 3.4, 0); cone(1, 2, P.white, 0, 2.5, .6, 10, Math.PI); cone(1.15, 3, P.red, 0, 5.3, 0, 12); ball(.24, P.pink, 0, 3.4, .95, 1, 1, 1, 6); },
  bolsa() { box(9.4, 2.6, 5.6, '#4d6b3c', 0, 1.3, 0); ball(1.3, '#4d6b3c', 4.6, 1.3, 0, .5, .95, 2.15, 8); ball(1.3, '#4d6b3c', -4.6, 1.3, 0, .5, .95, 2.15, 8); box(5, .05, 3.2, '#e2cf6b', 0, 2.62, 0); box(3, .06, .6, P.dark, 0, 2.64, .7); },
  zapallo() { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ball(2, '#d9822d', Math.cos(a) * 1.4, 2.3, Math.sin(a) * 1.4, .75, 1.05, .75, 10); } ball(2.6, '#e2943a', 0, 2.3, 0, 1, .85, 1); cyl(.3, .45, 1, P.dkgreen, 0, 4.7, 0, 6, .2); },
  sandia() { push(new THREE.SphereGeometry(2.5, 18, 12), (x, y, z) => (Math.floor((Math.atan2(z, y) + Math.PI) * 4.5) % 2 ? '#2f6a2a' : '#4f8f3c'), 0, 2.5, 0, 0, 0, 0, 1.2, 1, 1); },
  botella(v) { const c = pick(['#2f4d2b', '#5b2430'], v); cyl(.95, .95, 3.6, c, 0, 1.8, 0, 14); cyl(.95, .3, 1, c, 0, 4.1, 0, 14); cyl(.3, .3, 1.2, c, 0, 5.2, 0, 10); cyl(.32, .32, .6, P.gold, 0, 5.55, 0, 10); box(1.4, 1.4, .1, P.paper, 0, 1.9, .94); },
  zapatilla(v) { const c = pick([P.red, P.navy, P.white], v); box(5.8, .45, 2.6, P.white, 0, .22, 0); box(4.2, 1.1, 2.4, c, -.6, 1, 0); ball(1.15, c, 1.6, .75, 0, 1.25, .7, 1); box(1.4, .7, 2.2, c, -2.1, 1.7, 0); for (let i = 0; i < 3; i++) box(.1, .08, 1.8, P.white, .2 + i * .4, 1.6, 0); },
  cajon(v) { for (const y of [.7, 2.1, 3.4]) { box(8, .8, .3, P.lwood, 0, y, 3.85); box(8, .8, .3, P.lwood, 0, y, -3.85); box(.3, .8, 7.4, P.lwood, 3.85, y, 0); box(.3, .8, 7.4, P.lwood, -3.85, y, 0); } for (const [a, b] of [[-3.7, -3.7], [3.7, -3.7], [-3.7, 3.7], [3.7, 3.7]]) box(.6, 4, .6, P.wood, a, 2, b); box(7.4, .3, 7.4, P.wood, 0, .15, 0); const c = pick([P.red, P.orange, P.lime], v); for (let i = 0; i < 9; i++) ball(1.05, c, -2.4 + (i % 3) * 2.4, 2.6, -2.4 + Math.floor(i / 3) * 2.4, 1, .9, 1, 8); },
  herramientas() { box(8.6, 2.8, 3.6, P.red, 0, 1.4, 0); box(8.7, .5, 3.7, '#a52f28', 0, 2.95, 0); box(.5, .9, .5, P.dark, -2, 3.6, 0); box(.5, .9, .5, P.dark, 2, 3.6, 0); box(4.4, .35, .5, P.dark, 0, 3.95, 0); for (const x of [-3, 3]) box(.7, .7, .12, P.silver, x, 2.4, 1.85); },
  libros() { box(5.8, .7, 4.6, P.navy, 0, .35, 0, .05); box(5.4, .75, 4.4, P.red, .1, 1.05, 0, -.1); box(5, .7, 4, P.yellow, -.1, 1.78, .1, .15); box(4.4, .6, 3.6, P.green, 0, 2.45, 0, -.08); },
  gato(v) { const c = pick([P.orange, P.dgrey, P.cream], v); ball(2.6, c, -.8, 2.2, 0, 1.3, .8, .7); ball(1.55, c, 3, 3.6, 0); for (const z of [-.75, .75]) { cone(.5, .9, c, 3.1, 5.1, z, 6); ball(.2, '#cfe05a', 4.25, 3.85, z * .6, .5, 1, 1, 6); } ball(.18, P.pink, 4.5, 3.4, 0, 1, 1, 1, 6); cyl(.35, .4, 3, c, -3.6, 1.1, .9, 8, 0, 1.3); for (const [a, b] of [[1.6, -1.1], [1.6, 1.1], [-2.6, -1.1], [-2.6, 1.1]]) ball(.7, c, a, .5, b, 1.2, .7, 1, 8); },
  camion(v) { const c = pick([P.yellow, P.red, P.blue], v); box(3, 2.6, 3.4, c, 2.4, 1.9, 0); box(.1, 1, 2.8, P.glass, 3.92, 2.5, 0); box(4.8, .5, 3.6, P.dgrey, -1.4, 1, 0); box(4.6, 1.8, 3.4, shade(c, .85), -1.5, 2.15, 0, 0, 0, .08); for (const x of [-2.6, 2.6]) for (const z of [-1.5, 1.5]) wheelZ(.75, .5, x, .75, z); },
  dinosaurio(v) { const c = pick([P.green, P.lime, P.teal], v); ball(1.8, c, -.4, 2.3, 0, 1.2, .9, .8); ball(1, c, 2.3, 3.8, 0, 1.3, .8, .8); cyl(.6, .9, 1.8, c, 1.3, 3, 0, 8, 0, -.8); cone(.8, 2.6, c, -2.8, 2, 0, 8, 0, 1.1); for (const [a, b] of [[.6, -.9], [.6, .9], [-1.4, -.9], [-1.4, .9]]) cyl(.4, .45, 1.6, c, a, .8, b, 7); for (let i = 0; i < 4; i++) cone(.3, .6, P.orange, -1.4 + i * .8, 3.95 - Math.abs(i - 1.5) * .2, 0, 4); for (const z of [-.5, .5]) ball(.15, P.dark, 3.3, 4.1, z, 1, 1, 1, 5); },
  playa() { const cols = [P.red, P.white, P.blue, P.yellow, P.white, P.green]; push(new THREE.SphereGeometry(3.95, 20, 14), (x, y, z) => (Math.abs(y) > 3.75 ? P.white : cols[Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 6) % 6]), 0, 3.95, 0); },
  relojpared() { cyl(2.95, 2.95, .6, P.wood, 0, 3, 0, 24, H2); cyl(2.6, 2.6, .62, P.cream, 0, 3, .01, 24, H2); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; box(.12, .4, .05, P.dark, Math.cos(a) * 2.2, 3 + Math.sin(a) * 2.2, .33, 0, 0, a + H2); } box(.14, 1.7, .05, P.dark, 0, 3.75, .36); box(1.3, .14, .05, P.dark, .55, 3, .37); },

  // ---------- 80 cm ----------
  perro(v) {
    const c = pick([P.wood, P.cream, '#5b4a3c'], v), X = -.4;
    ball(4.6, c, X - 1, 5.6, 0, 1, .55, .55, 14);
    for (const x of [-4, 2.4]) for (const z of [-1.4, 1.4]) { cyl(.75, .6, 4.2, c, X + x, 2.3, z, 8); ball(.8, shade(c, .85), X + x + .3, .4, z, 1.2, .5, 1, 8); }
    ball(2.2, c, X + 4.8, 7.4, 0, 1, .95, .9, 12); ball(1.3, shade(c, 1.08), X + 6.7, 6.8, 0, 1.2, .8, .9, 10);
    ball(.42, P.dark, X + 8.1, 7.1, 0, 1, 1, 1, 8); for (const z of [-.8, .8]) ball(.26, P.dark, X + 6.3, 8.1, z, 1, 1, 1, 6);
    for (const z of [-1, 1]) ball(1, shade(c, .72), X + 4.3, 7.9, z * 1.9, .6, 1.25, .4, 8);
    cyl(.3, .45, 3.5, c, X - 5.8, 7.2, 0, 6, 0, .9); tor(1.7, .28, P.red, X + 3.7, 6.5, 0, 0, H2, 0);
  },
  triciclo(v) { const c = pick([P.red, P.blue, P.yellow], v); tor(3.2, .6, P.dark, 3.5, 3.8, 0); cyl(.4, .4, 1.2, P.grey, 3.5, 3.8, 0, 8, H2); for (const z of [-3.6, 3.6]) tor(2, .5, P.dark, -4.5, 2.5, z); cyl(.3, .3, 7.4, P.grey, -4.5, 2.5, 0, 6, H2); box(8, .8, .8, c, -.5, 5.2, 0, 0, 0, -.25); cyl(.35, .35, 5, c, 3.5, 7.4, 0, 6, 0, .2); box(.6, .6, 6, P.dark, 3, 10, 0); box(3.2, .8, 2.8, P.dark, -1.8, 6.8, 0); box(1, 2, 2.6, P.dark, -3.4, 8, 0); },
  piscina() { tor(8.2, 1.6, P.sky, 0, 1.6, 0, H2, 0, 0, Math.PI * 2, 28); tor(8.2, 1.4, P.white, 0, 3.9, 0, H2, 0, 0, Math.PI * 2, 28); cyl(8.2, 8.2, .2, '#a9d7e8', 0, 3, 0, 28); cyl(9.6, 9.6, .3, P.sky, 0, .15, 0, 28); },
  arbusto(v) { const c = pick([P.green, P.dkgreen, P.leaf], v); for (const [a, b, c2, r] of [[0, 7.5, 0, 6], [3.5, 6, 2.5, 4.6], [-3.5, 5.8, 1.5, 4.4], [1, 5.8, -3.5, 4.6], [-2, 9, -1, 4.4], [2, 3.5, 4, 3.6], [-3, 3.5, -3, 3.6]]) ball(r, (a + c2) % 2 ? c : shade(c, 1.12), a, b, c2, 1, .95, 1, 10); for (const [a, b, c2] of [[2.5, 11.5, 1], [-4, 8.5, 3.5], [5, 7.5, -2], [0, 6, 6.5]]) ball(.5, pick([P.white, P.pink, P.yellow], v), a, b, c2, 1, 1, 1, 6); },
  cortadora(v) { const c = pick([P.red, P.green, P.orange], v); box(8, 2.4, 7.4, c, 1.5, 2.4, 0); dome(3, P.dark, 2, 3.5, 0, .5); for (const x of [-1.8, 4.6]) for (const z of [-3.9, 3.9]) wheelZ(1.4, .7, x, 1.4, z); for (const z of [-3, 3]) cyl(.25, .25, 13, P.dgrey, -2.8, 8.5, z, 6, 0, .55); cyl(.3, .3, 6.4, P.dark, -6, 14, 0, 8, H2); box(3.4, 3, 6.4, P.dark, -3, 5.2, 0, 0, 0, .5); },
  macetero(v) { box(11.6, 7.6, 11.6, P.clay, 0, 3.8, 0); box(12, .8, 12, shade(P.clay, .9), 0, 7.6, 0); box(10.6, .1, 10.6, P.soil, 0, 8, 0); cyl(.5, .7, 3, P.bark, 0, 9.5, 0, 8); const c = pick([P.green, P.dkgreen, P.leaf], v); for (const [a, b, c2, r] of [[0, 13, 0, 3.6], [2.4, 11.5, 1.2, 2.6], [-2.2, 11.8, -1, 2.6], [.5, 11.4, -2.5, 2.4], [-.5, 13.8, .5, 2]]) ball(r, c, a, b, c2, 1, .95, 1, 10); },
  parrilla() { push(new THREE.SphereGeometry(5.6, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), P.dark, 0, 13, 0); dome(5.6, '#3a3a3c', 0, 13.1, 0, .8); cyl(.6, .6, .8, P.silver, 0, 18, 0, 8); box(2.6, .4, .6, P.dark, 0, 17.5, 4.3, 0, -.6); for (const a of [0, 2.1, 4.2]) cyl(.3, .3, 9, P.dgrey, Math.cos(a) * 3.4, 4.5, Math.sin(a) * 3.4, 6, Math.sin(a) * .33, -Math.cos(a) * .33); for (const z of [-4, 4]) wheel(1.2, .5, -4.4, 1.2, z); cyl(3.4, 3.4, .2, P.grey, 0, 3, 0, 10); },
  bicicleta(v) { const c = pick([P.blue, P.red, P.teal], v); for (const x of [-6.2, 6.2]) { tor(3.6, .4, P.dark, x, 4, 0); tor(3.1, .06, P.silver, x, 4, 0); cyl(.3, .3, 1.2, P.silver, x, 4, 0, 8, H2); } cyl(.35, .35, 7, c, -1.2, 5.4, 0, 6, 0, 1.15); cyl(.35, .35, 6.4, c, 1.8, 6, 0, 6, 0, -.65); cyl(.35, .35, 6.8, c, -.2, 7.5, 0, 6, 0, 1.57); cyl(.3, .3, 5, c, -4.2, 6, 0, 6, 0, -.5); cyl(.3, .3, 5.4, c, 5.2, 6.4, 0, 6, 0, .35); box(2.6, .6, 1.2, P.dark, -3.4, 9.3, 0); box(.5, .5, 4.6, P.dark, 6, 10.2, 0); cyl(.9, .9, .4, P.silver, -1, 3.8, .5, 10, H2); },
  carretilla() { push(new THREE.CylinderGeometry(4.4, 3.4, 4, 4, 1, true), P.green, 1.5, 6.6, 0, 0, Math.PI / 4, 0); box(6.6, .3, 4.6, P.green, 1.5, 4.7, 0); wheelZ(2.2, 1.2, 6.8, 2.2, 0); for (const z of [-2.6, 2.6]) { box(16, .6, .6, P.wood, 0, 4.4, z, 0, 0, -.08); box(.6, 4, .6, P.dgrey, -2.4, 2, z); } },
  tambor(v) { const c = pick([P.blue, '#4f6d4a', P.red], v); cyl(5.8, 5.8, 7.6, c, 0, 3.8, 0, 22); for (const y of [.3, 3.8, 7.3]) tor(5.85, .2, shade(c, .8), 0, y, 0, H2, 0, 0, Math.PI * 2, 24); cyl(5.6, 5.6, .1, shade(c, .85), 0, 7.65, 0, 22); cyl(.6, .6, .3, P.dgrey, 3, 7.7, 0, 8); },
};

const cache = new Map();
function merged() { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); parts = []; g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
export function geomFor(t, v = 0) {
  const key = t + ':' + v;
  let g = cache.get(key);
  if (g) return g;
  parts = [];
  MODELS[t](v);
  g = merged();
  cache.set(key, g);
  return g;
}
export const hasModel = (t) => !!MODELS[t];

// ---------- los muebles: cada uno con sus partes [x, y, z, w, h, d], en coordenadas del mundo ----------
const cx = (p) => p[0] + p[3] / 2, cy = (p) => p[1] + p[4] / 2, cz = (p) => p[2] + p[5] / 2;
const fromPart = (p, col, shrink = 0) => box(p[3] - shrink, p[4] - shrink * 0, p[5] - shrink, col, cx(p), cy(p), cz(p));
// tablas a lo largo del lado mayor de una parte horizontal, con una ranura entre una y otra
function planks(p, col, n, alt) {
  const along = p[3] >= p[5] ? 'x' : 'z';
  const span = along === 'x' ? p[5] : p[3], k = span / n;
  for (let i = 0; i < n; i++) {
    const c = alt && i % 2 ? shade(col, .93) : col;
    if (along === 'x') box(p[3], p[4], k * .92, c, cx(p), cy(p), p[2] + k * (i + .5));
    else box(k * .92, p[4], p[5], c, p[0] + k * (i + .5), cy(p), cz(p));
  }
}

export function furnitureGeom(o) {
  parts = [];
  const ps = o.parts;
  switch (o.t) {
    case 'mesa': case 'meson': {
      o = { ...o, workbench: o.t === 'meson' };
      const top = ps[0], col = o.workbench ? P.oak : P.white;
      if (o.workbench) planks(top, col, 5, true); else box(top[3] + .6, top[4], top[5] + .6, col, cx(top), cy(top), cz(top));
      for (const p of ps.slice(1)) { box(p[3] * .7, p[4], p[5] * .7, o.workbench ? P.wood : P.grey, cx(p), cy(p), cz(p)); }
      break;
    }
    case 'silla': {
      const [seat, ...rest] = ps;
      planks(seat, P.lwood, 4, true);
      for (const p of rest.slice(0, 4)) box(p[3] * .8, p[4], p[5] * .8, P.wood, cx(p), cy(p), cz(p));
      for (const p of rest.slice(4, 6)) box(p[3] * .8, p[4], p[5] * .8, P.wood, cx(p), cy(p), cz(p));
      const b = rest[6]; for (let i = 0; i < 3; i++) box(b[3], b[4] / 4, b[5] * .8, P.lwood, cx(b), b[1] + b[4] * (i * .36 + .15), cz(b));
      break;
    }
    case 'banca': {
      const [seat, l, r, back] = ps;
      planks(seat, P.oak, 4, true);
      for (const p of [l, r]) box(p[3] * .9, p[4], p[5] * .8, P.dark, cx(p), cy(p), cz(p));
      for (let i = 0; i < 3; i++) box(back[3], back[4] / 4, back[5] * .9, P.oak, cx(back), back[1] + back[4] * (i * .36 + .15), cz(back));
      break;
    }
    case 'casita': {
      const col = pick([P.red, '#3f6d8a', '#7a8f4f'], o.v || 0);
      for (const p of ps.slice(0, 6)) { fromPart(p, col); }
      const r = ps[6], x0 = r[0], z0 = r[2], w = r[3], d = r[5], y = r[1];
      // techo a dos aguas sobre la losa
      box(w + 1.5, .8, d / 2 + 1.2, P.roof, x0 + w / 2, y + 1.6, z0 + d / 4 - .2, 0, -.35, 0);
      box(w + 1.5, .8, d / 2 + 1.2, P.roof, x0 + w / 2, y + 1.6, z0 + 3 * d / 4 + .2, 0, .35, 0);
      fromPart(r, shade(col, .8));
      box(8, 8, .2, P.dark, x0 + 8, 4, z0 + d - .3);
      box(5, 1, .3, P.cream, x0 + 8, 10.5, z0 + d + .05);
      break;
    }
    case 'arenero': for (const p of ps) { fromPart(p, P.lwood); box(p[3] + .02, .3, p[5] + .02, P.wood, cx(p), p[1] + p[4] - .15, cz(p)); } break;
    case 'jardinera': {
      const p = ps[0];
      for (let i = 0; i < 3; i++) box(p[3], p[4] / 3 - .05, p[5], i % 2 ? P.wood : shade(P.wood, .9), cx(p), p[1] + p[4] * (i + .5) / 3, cz(p));
      box(p[3] - 1, .1, p[5] - 1, P.soil, cx(p), p[1] + p[4] + .02, cz(p));
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) box(.8, p[4] + .3, .8, P.brown, p[0] + .4 + a * (p[3] - .8), p[1] + (p[4] + .3) / 2, p[2] + .4 + b * (p[5] - .8));
      break;
    }
    case 'arbol': {
      const p = ps[0], x = cx(p), z = cz(p);
      cyl(2.6, 3.4, p[4], P.bark, x, p[4] / 2, z, 12);
      for (const [a, r] of [[0, 1.6], [2.1, 1.4], [4.2, 1.5]]) cyl(r * .6, r * 1.2, 3, P.bark, x + Math.cos(a) * 3, 1.2, z + Math.sin(a) * 3, 7, Math.sin(a) * .7, -Math.cos(a) * .7);
      for (const [a, h, l] of [[.5, 30, 9], [2.8, 33, 8], [4.5, 28, 8]]) cyl(.7, 1.2, l, P.bark, x + Math.cos(a) * l * .35, h, z + Math.sin(a) * l * .35, 6, Math.sin(a) * 1, -Math.cos(a) * 1);
      break;
    }
    case 'piedra': { const p = ps[0], c = pick([P.stone, '#a8a194', '#8f897f'], o.id); ball(p[3] / 2, c, cx(p), .5, cz(p), 1, .17, p[5] / p[3], 16); ball(p[3] / 2.6, shade(c, 1.06), cx(p) + .4, .75, cz(p) - .3, 1, .1, 1, 12); break; }
    default: for (const p of ps) fromPart(p, P.grey);
  }
  return merged();
}

// el quitasol de la mesa (no choca: se esconde cuando tapa al jugador, como la copa de un árbol)
export function umbrellaGeom(o) {
  parts = [];
  const top = o.parts[0], x = cx(top), z = cz(top), y = top[1];
  cyl(.3, .3, 22, P.dgrey, x, y + 11, z, 8); cone(15, 5, '#d9d2bf', x, y + 23, z, 10); cone(15.2, 1, P.red, x, y + 20.8, z, 10);
  return merged();
}

// la copa de un árbol (no choca: se esconde cuando tapa al jugador)
export function crownGeom(o) {
  parts = [];
  const p = o.parts[0], x = cx(p), z = cz(p), y = p[4];
  const cols = [P.green, P.dkgreen, P.leaf];
  for (const [a, b, c2, r] of [[0, 10, 0, 17], [13, 4, 7, 12], [-13, 5, -4, 13], [5, 6, -13, 12], [-6, 3, 12, 12], [3, 20, 2, 11], [-10, 14, 6, 9], [11, 15, -6, 9]]) ball(r, cols[(Math.abs(a + c2)) % 3], x + a, y + b, z + c2, 1, .82, 1, 12);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 10 + (i % 3) * 3; ball(1.1, P.red, x + Math.cos(a) * r, y + 2 + (i % 4) * 3, z + Math.sin(a) * r + 6, 1, 1, 1, 6); }
  return merged();
}

// ---------- las estructuras fijas: se dibujan por piezas, para esconder solo la que tapa ----------
function pieces(list) { return list.filter(Boolean); }
function piece(build, box3) { parts = []; build(); return { geom: merged(), box: box3 }; }

export function deckPieces(o) {
  const ps = o.parts, top = ps[0];
  const skirt = [], posts = [], steps = [], sills = [];
  for (const p of ps.slice(1)) {
    if (p[4] === 1 && p[5] > 4) sills.push(p);
    else if (p[1] === 0 && p[0] >= 88 && p[0] < 104 && p[2] >= 48) steps.push(p);
    else if (p[3] === 2 && p[5] === 2) posts.push(p);
    else skirt.push(p);
  }
  const out = [];
  out.push(piece(() => {
    const n = top[5] / 4;
    for (let i = 0; i < n; i++) {
      const z = top[2] + i * 4;
      // las tablas, de largos distintos, con sus juntas
      let x = top[0];
      const L = [40, 32, 56][i % 3], off = (i * 13) % 24;
      for (let k = 0; x < top[0] + top[3]; k++) {
        const len = Math.min(k === 0 ? L - off : L, top[0] + top[3] - x);
        box(len - .15, .9, 3.82, (i + k) % 3 === 0 ? P.oak : (i + k) % 3 === 1 ? shade(P.oak, .94) : shade(P.oak, 1.05), x + len / 2, top[1] + .45, z + 2);
        x += len;
      }
    }
    box(top[3], .4, .6, shade(P.oak, .8), top[0] + top[3] / 2, top[1] + .8, top[2] + top[5] - .3);
  }, [top[0], top[1], top[2], top[0] + top[3], top[1] + 1, top[2] + top[5]]));
  out.push(piece(() => {
    for (const p of skirt) box(p[3], p[4], p[5], shade(P.wood, .85), cx(p), cy(p), cz(p));
    for (const p of posts) box(p[3], p[4], p[5], P.bark, cx(p), cy(p), cz(p));
    for (const p of sills) box(p[3], p[4], p[5], P.bark, cx(p), cy(p), cz(p));
  }, [top[0], 0, top[2], top[0] + top[3], top[1], top[2] + top[5]]));
  out.push(piece(() => {
    for (const p of steps) { box(p[3], p[4], p[5], shade(P.oak, .92), cx(p), cy(p), cz(p)); box(p[3], .3, p[5] + .1, P.oak, cx(p), p[1] + p[4] - .15, cz(p)); }
  }, [88, 0, 48, 104, 3, 54]));
  return out;
}

export function shedPieces(o, SHED) {
  const { x, z, w, d, wall } = SHED;
  const siding = (p, along) => {
    const n = Math.round((along === 'x' ? p[3] : p[5]) / 3);
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? '#7d8b6a' : shade('#7d8b6a', .93);
      if (along === 'x') box(p[3] / n - .1, p[4], p[5], c, p[0] + (i + .5) * p[3] / n, cy(p), cz(p));
      else box(p[3], p[4], p[5] / n - .1, c, cx(p), cy(p), p[2] + (i + .5) * p[5] / n);
    }
    box(p[3] + .2, 1, p[5] + .2, P.white, cx(p), p[1] + p[4] - .5, cz(p));
  };
  const [n, s, w1, w2, lintel] = o.parts;
  return pieces([
    piece(() => siding(n, 'x'), [n[0], 0, n[2], n[0] + n[3], wall, n[2] + 1]),
    piece(() => siding(s, 'x'), [s[0], 0, s[2], s[0] + s[3], wall, s[2] + 1]),
    piece(() => { siding(w1, 'z'); siding(w2, 'z'); siding(lintel, 'z'); box(1.4, 33, 1, P.white, x - .5, 16.5, z + 16 - .5); box(1.4, 33, 1, P.white, x - .5, 16.5, z + 32 + .5); box(1.4, 1, 18, P.white, x - .5, 33, z + 24); }, [x - 1, 0, z, x, wall, z + d]),
    piece(() => {
      // el techo de una agua, con la caída hacia el sur
      const y0 = wall, rise = 8;
      for (let i = 0; i < 12; i++) {
        const zz = z - 3 + (i + .5) * (d + 6) / 12;
        box(w + 6, .8, (d + 6) / 12 - .05, i % 2 ? P.dgrey : shade(P.dgrey, .9), x + w / 2, y0 + rise * (1 - (i + .5) / 12) + .4, zz, 0, .16, 0);
      }
    }, [x - 3, wall, z - 3, x + w + 3, wall + 9, z + d + 3]),
  ]);
}

export function shelfGeom(o) {
  parts = [];
  for (const p of o.parts) {
    if (p[4] === 1) planks(p, P.lwood, 2, true);
    else box(p[3], p[4], p[5], P.dgrey, cx(p), cy(p), cz(p));
  }
  return merged();
}

// la casa, fuera de la grilla: la fachada al sur, con una puerta corredera a la terraza
export function housePieces() {
  return [piece(() => {
    const z0 = -2, Wd = W + 80, x0 = -40, hgt = 62;
    box(Wd, hgt, 60, P.plaster, x0 + Wd / 2, hgt / 2, z0 - 30);
    box(Wd, 3, 1, shade(P.plaster, .82), x0 + Wd / 2, 1.5, z0 + .5);
    // alero y techo
    box(Wd + 8, 2, 18, P.white, x0 + Wd / 2, hgt + 1, z0 + 2);
    for (let i = 0; i < 10; i++) box(Wd + 10, 1.2, 7, i % 2 ? P.roof : shade(P.roof, .9), x0 + Wd / 2, hgt + 2.5 + i * 2.6, z0 + 8 - i * 6.5, 0, -.38, 0);
    // la puerta corredera
    box(56, 46, 1, P.white, 96, 23, z0 + .3);
    for (const xx of [82, 110]) { box(25, 42, 1.2, '#7da6b8', xx, 22, z0 + .5); box(25, 1.2, 1.4, P.white, xx, 22, z0 + .8); }
    box(1.2, 46, 1.5, P.white, 96, 23, z0 + .8);
    // ventanas con postigos
    for (const xx of [6, 40, 152, 186, 220]) {
      box(20, 26, 1, P.white, xx, 32, z0 + .3); box(17, 23, 1.2, '#8bb2c2', xx, 32, z0 + .5);
      box(1, 23, 1.4, P.white, xx, 32, z0 + .8); box(17, 1, 1.4, P.white, xx, 32, z0 + .8);
      for (const s of [-1, 1]) box(7, 26, .8, '#4f6d5a', xx + s * 14, 32, z0 + .6);
      box(22, 1.5, 2.5, P.white, xx, 18.2, z0 + 1);
      // una jardinera de ventana
      box(18, 3, 4, P.terra, xx, 16, z0 + 2.5); for (let k = 0; k < 6; k++) ball(1.6, k % 2 ? P.red : P.pink, xx - 7 + k * 2.8, 18.6, z0 + 2.5, 1, .8, 1, 6);
    }
    // canaleta
    box(Wd + 8, 1.2, 1.4, P.grey, x0 + Wd / 2, hgt - .5, z0 + 10.5);
    cyl(.6, .6, hgt, P.grey, W + 30, hgt / 2, z0 + 1, 8);
  }, [-40, 0, -64, W + 40, 90, 0])];
}

// las rejas: tablas verticales de 1,8 m al este, al oeste y al sur, por paños
export function fencePieces() {
  const out = [], Hh = 36, panel = 24;
  const post = (x, z) => box(1.6, Hh + 1, 1.6, shade(P.fence, .8), x, (Hh + 1) / 2, z);
  // al sur
  for (let x = -24; x < W + 24; x += panel) out.push(piece(() => {
    for (let i = 0; i < panel; i += 2) box(1.8, Hh, .6, (i / 2) % 2 ? P.fence : shade(P.fence, .92), x + i + 1, Hh / 2, H + 1.5);
    box(panel, 1.4, .6, shade(P.fence, .8), x + panel / 2, 8, H + 2.1); box(panel, 1.4, .6, shade(P.fence, .8), x + panel / 2, Hh - 6, H + 2.1);
    post(x, H + 2.4);
  }, [x, 0, H + 1, x + panel, Hh, H + 3]));
  // al este y al oeste
  for (const [xx, side] of [[-2, -1], [W + 1.5, 1]]) for (let z = -2; z < H + 2; z += panel) out.push(piece(() => {
    for (let i = 0; i < panel && z + i < H + 2; i += 2) box(.6, Hh, 1.8, (i / 2) % 2 ? P.fence : shade(P.fence, .92), xx, Hh / 2, z + i + 1);
    box(.6, 1.4, panel, shade(P.fence, .8), xx - side * .6, 8, z + panel / 2); box(.6, 1.4, panel, shade(P.fence, .8), xx - side * .6, Hh - 6, z + panel / 2);
    post(xx - side * .8, z);
  }, [xx - 1, 0, z, xx + 1, Hh, z + panel]));
  return out;
}

// lo de afuera: el pasto que sigue, árboles y techos de los vecinos (no se esconde nunca)
export function surroundGeom() {
  parts = [];
  const tree = (x, z, s, c) => { cyl(2.5 * s, 3.2 * s, 30 * s, P.bark, x, 15 * s, z, 8); for (const [a, b, c2, r] of [[0, 34, 0, 16], [10, 28, 6, 11], [-10, 29, -4, 12], [4, 40, 3, 10]]) ball(r * s, c, x + a * s, b * s, z + c2 * s, 1, .85, 1, 10); };
  for (const [x, z, s, c] of [[-70, 60, 1.2, P.dkgreen], [-60, 150, 1, P.green], [-90, 230, 1.3, P.leaf], [W + 60, 40, 1.1, P.green], [W + 80, 140, 1.3, P.dkgreen], [W + 55, 240, 1, P.leaf], [40, H + 70, 1.2, P.green], [140, H + 90, 1.4, P.dkgreen], [-20, H + 120, 1, P.leaf], [W + 30, H + 60, 1.1, P.green]]) tree(x, z, s, c);
  // setos al otro lado de las rejas
  for (let z = 0; z < H + 40; z += 18) { ball(11, z % 36 ? P.dkgreen : P.green, -18, 9, z, 1, .9, 1, 8); ball(11, z % 36 ? P.green : P.dkgreen, W + 18, 9, z, 1, .9, 1, 8); }
  for (let x = -10; x < W + 20; x += 18) ball(11, x % 36 ? P.green : P.dkgreen, x, 9, H + 18, 1, .9, 1, 8);
  // techos de los vecinos
  box(140, 50, 80, '#d9cdb5', -150, 25, 80); for (let i = 0; i < 8; i++) box(150, 1.2, 12, i % 2 ? '#7d4434' : '#8a4b39', -150, 52 + i * 3.6, 120 - i * 6, 0, -.5, 0);
  box(120, 46, 100, '#cfd3cf', W + 140, 23, 160); for (let i = 0; i < 8; i++) box(130, 1.2, 14, i % 2 ? '#5d5f63' : '#66686d', W + 140, 48 + i * 3.4, 210 - i * 7, 0, -.45, 0);
  return merged();
}

// el jugador: un cubo de chicle con cara
export function playerGeom() {
  parts = [];
  box(1, 1, 1, '#f08fb1', 0, 0, 0);
  for (const x of [-.18, .18]) { box(.09, .16, .02, P.dark, x, .1, .505); box(.035, .05, .022, P.white, x + .02, .14, .51); }
  box(.14, .05, .02, '#c94a73', 0, -.08, .505);
  for (const x of [-.32, .32]) box(.12, .06, .02, '#f6b3c9', x, -.03, .505);
  return merged();
}

// todo tipo suelto tiene modelo
export const missingModels = () => Object.keys(TYPES).filter((t) => !MODELS[t]);
