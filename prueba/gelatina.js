// El cubo de gelatina: un cubo redondeado y bien subdividido que se deforma en la CPU cada cuadro, así
// la sombra y la tinta ven la misma forma que el color.
//
// Dos resortes con poca amortiguación hacen la gelatina:
//   - el de arriba (o, en x y z): la parte de arriba tiene inercia. Cada cambio de la velocidad del
//     cuerpo la empuja al revés (al arrancar se queda atrás, al frenar se va adelante, al doblar se
//     va hacia afuera) y el resorte la trae de vuelta, oscilando;
//   - el del alto (q): se aplasta al caer y al salir; se estira al subir;
//   - el del choque (c): contra un muro se aplasta de frente, pegado al muro, y se abomba hacia arriba
//     y a los lados (en vez de ladearse, que lo metería en el muro).
// Encima: se alarga con la velocidad, se abomba cuando se aplasta, conserva el volumen y la cara
// gira hacia donde va.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ANCHO } from './blando.js';

export const GEL = {
  rigidez: 50,      // del resorte de arriba (más = vuelve más rápido)
  amort: 3.2,       // amortiguación (menos = tiembla más)
  inercia: 1.1,     // cuánto lo empuja cada cambio de velocidad
  aplaste: 0.035,   // cuánto se aplasta por cada celda/s del golpe al caer (hasta la mitad)
  choque: 0.7,      // cuánto se aplasta de frente al chocar
  estirar: 0.05,    // cuánto se alarga por cada celda/s
  curva: 1.8,       // cómo se dobla al ladearse: 1 = de abajo arriba parejo, 2 = sobre todo arriba
  bulto: 0.8,       // cuánto se abomba de lado al aplastarse
  paso: 0.35,       // saltito en cada celda
  giroCara: 0,      // rapidez con que la cara gira hacia donde va (0 = siempre mira a la cámara)
};

const PINK = '#f08fb1', DARK = '#3b3640', WHITE = '#fff8f2', MOUTH = '#c94a73', CHEEK = '#f6b3c9';

function colored(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
  return geo;
}

// cubo de lado 1, base en y = 0, esquinas redondeadas de radio r, N divisiones por lado
function roundedCube(N = 14, r = 0.17) {
  const g = new THREE.BoxGeometry(1, 1, 1, N, N, N), p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    inner.set(Math.max(-0.5 + r, Math.min(0.5 - r, v.x)), Math.max(-0.5 + r, Math.min(0.5 - r, v.y)), Math.max(-0.5 + r, Math.min(0.5 - r, v.z)));
    const d = v.clone().sub(inner);
    if (d.lengthSq() > 1e-9) v.copy(inner).add(d.normalize().multiplyScalar(r));
    p.setXYZ(i, v.x, v.y + 0.5, v.z);
  }
  colored(g, PINK);
  return mergeVertices(g);
}

function face() {
  const parts = [];
  const piece = (w, h, x, y, col) => { const b = new THREE.BoxGeometry(w, h, 0.03, 2, 2, 1); b.translate(x, y, 0.5); parts.push(colored(b, col).toNonIndexed()); };
  for (const x of [-0.18, 0.18]) { piece(0.09, 0.17, x, 0.6, DARK); piece(0.035, 0.05, x + 0.02, 0.64, WHITE); }
  piece(0.14, 0.05, 0, 0.42, MOUTH);
  for (const x of [-0.31, 0.31]) piece(0.12, 0.06, x, 0.47, CHEEK);
  return parts;
}

export function createJelly(scene) {
  const body = roundedCube().toNonIndexed();
  const geo = mergeGeometries([body, ...face()]);
  geo.scale(ANCHO, 1, ANCHO);   // el mismo ancho que el cubo con física
  const base = geo.attributes.position.array.slice();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  scene.add(mesh);
  // la silueta: la misma forma, dibujada solo donde algo la tapa (para verlo detrás de un muro)
  const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#a8466d', transparent: true, opacity: 0.55, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false }));
  ghost.frustumCulled = false; ghost.renderOrder = 10;
  scene.add(ghost);

  const o = new THREE.Vector2(), w = new THREE.Vector2();   // arriba: desplazamiento y velocidad (mundo)
  let q = 0, qv = 0, c = 0, cv = 0, yaw = 0, yawT = 0, lastV = new THREE.Vector2(), bob = 0;
  const bump = new THREE.Vector2(1, 0);   // hacia dónde fue el último choque
  const S = { o, get q() { return q; } };

  // eventos de la física: patadas a los resortes
  function kick(ev, G, dirs) {
    for (const e of ev) {
      if (e.t === 'aterrizar') qv -= Math.min(0.5, e.v * G.aplaste) * Math.sqrt(1.4 * G.rigidez) * 1.3;
      else if (e.t === 'salir') qv -= 2.6;
      else if (e.t === 'subir') qv += 2.2 * e.alto;
      else if (e.t === 'caer') qv += 1.2;
      else if (e.t === 'chocar') {
        // el frenazo contra el muro no lo ladea (se metería en el muro): lo aplasta de frente
        const [dx, dz] = dirs[e.dir];
        lastV.set(0, 0); bump.set(dx, dz);
        cv -= (1.5 + e.v * 0.7) * G.choque; qv += (0.8 + e.v * 0.25) * G.choque;
        w.x += dx * 0.4 * G.inercia; w.y += dz * 0.4 * G.inercia;
      }
    }
  }

  // un paso de los resortes (dt fijo); vel: velocidad horizontal del cuerpo (celdas/s)
  function simulate(dt, vx, vz, G) {
    const dvx = vx - lastV.x, dvz = vz - lastV.y; lastV.set(vx, vz);
    w.x -= dvx * G.inercia; w.y -= dvz * G.inercia;
    const K = G.rigidez, C = G.amort;
    w.x += (-K * o.x - C * w.x) * dt; w.y += (-K * o.y - C * w.y) * dt;
    o.x += w.x * dt; o.y += w.y * dt;
    const L = o.length(); if (L > 0.8) { o.multiplyScalar(0.8 / L); w.multiplyScalar(0.5); }
    qv += (-K * 1.4 * q - C * qv) * dt; q += qv * dt;
    if (q < -0.5) { q = -0.5; qv = Math.max(0, qv); } if (q > 0.6) { q = 0.6; qv = Math.min(0, qv); }
    cv += (-K * 2 * c - C * cv) * dt; c += cv * dt;
    if (c < -0.45) { c = -0.45; cv = Math.max(0, cv); } if (c > 0.3) { c = 0.3; cv = Math.min(0, cv); }
    const sp = Math.hypot(vx, vz);
    if (sp > 0.3) yawT = Math.atan2(vx, vz);
    if (G.giroCara <= 0) yawT = 0;
    let dy = yawT - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    yaw += dy * Math.min(1, Math.max(G.giroCara, 8) * dt);
  }

  // la forma de este cuadro: deforma los vértices y pone la malla en su lugar
  function draw(p, u, moving, G) {
    const sp = Math.hypot(p.vx, p.vz), st = Math.min(1.45, 1 + G.estirar * sp);
    // todo se calcula visto desde la cara (la malla gira con yaw)
    const cs = Math.cos(-yaw), sn = Math.sin(-yaw);
    const loc = (x, z) => [x * cs + z * sn, -x * sn + z * cs];
    const dl = sp > 0.05 ? loc(p.vx / sp, p.vz / sp) : [0, 1];
    const bl = loc(bump.x, bump.y);
    const [ox, oz] = loc(o.x, o.y);
    const cc = 1 + c;                                   // de frente contra el muro
    const sy = (1 + q) / Math.sqrt(st * cc);            // el alto conserva el volumen
    const lat = Math.min(1.45, 1 / Math.sqrt(Math.max(0.4, 1 + q)));
    const lean = 1 - 0.3 * (o.x * o.x + o.y * o.y);
    const squash = Math.max(0, -q) + Math.max(0, -c) * 0.6, pos = geo.attributes.position.array;
    for (let i = 0; i < pos.length; i += 3) {
      const bx = base[i], by = base[i + 1], bz = base[i + 2], h = Math.max(0, Math.min(1, by));
      const k = Math.min(1.6, lat * (1 + G.bulto * squash * Math.sin(Math.PI * h)));
      let x = bx * k, z = bz * k;
      // se alarga en la dirección en que va
      let al = x * dl[0] + z * dl[1];
      x += al * (st - 1) * dl[0]; z += al * (st - 1) * dl[1];
      // se aplasta de frente contra el muro, sin despegarse de él
      al = x * bl[0] + z * bl[1];
      x += (al * (cc - 1) - c * 0.5) * bl[0]; z += (al * (cc - 1) - c * 0.5) * bl[1];
      const f = Math.pow(h, G.curva);
      pos[i] = x + ox * f;
      pos[i + 2] = z + oz * f;
      pos[i + 1] = by * sy * lean;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    bob = moving ? G.paso * 0.22 * Math.sin(Math.PI * u) * Math.min(1, sp / 2) : 0;
    mesh.position.set(p.x, p.y + bob, p.z);
    mesh.rotation.y = yaw;
    ghost.position.copy(mesh.position); ghost.rotation.y = yaw;
  }

  function reset() { o.set(0, 0); w.set(0, 0); q = qv = c = cv = 0; lastV.set(0, 0); }
  return { mesh, ghost, kick, simulate, draw, reset, state: S, get yaw() { return yaw; } };
}
