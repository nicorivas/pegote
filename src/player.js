// El cubo: rueda sobre su arista (subiendo o cayendo según el terreno), crece con rebote y lleva
// pegado lo que se come, en la cara que lo tocó. Solo anima lo que sim.js ya decidió.

import * as THREE from 'three';
import { DIRS } from './sim.js';
import { MAT, playerGeom } from './objects.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const ROLL = 0.15, BUMP = 0.2, GROW = 0.5;
const ease = (t) => t * t * (3 - 2 * t);
const back = (t) => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const center = (x, y, z, s) => new V3(x + s / 2, y + s / 2, z + s / 2);

export function createPlayer(scene, level, { onLanded, onGrowStart }) {
  const pl = new THREE.Group(); scene.add(pl);
  // el cubo tiene su material para poder brillar (modo ritmo: la ventana para apretar)
  const coreMat = MAT.clone();
  const core = new THREE.Mesh(playerGeom(), coreMat); core.castShadow = core.receiveShadow = true; pl.add(core);
  const stuck = new THREE.Group(); pl.add(stuck);
  const Yax = new V3(0, 1, 0);
  let curS = 1, anim = null, meshes = [], stuckSeq = 0, speed = 1;

  function placeStuck(m) {
    const u = m.userData.u, n = m.userData.n;
    m.position.set(u.x * curS, u.y * curS, u.z * curS).addScaledVector(n, -m.userData.h * 0.28);
    const p = m.userData.pop;
    m.scale.setScalar(m.userData.k * (p < 1 ? 1 + 0.35 * Math.sin(p * Math.PI) : 1));
  }

  // pegar lo comido en la cara del cubo que lo tocó
  function attach(id, instant = false) {
    const o = level.objs[id], m = meshes[id];
    if (!m || !m.parent || m.parent === stuck) return;
    pl.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(pl.matrixWorld).invert();
    const b = o.box;
    const lp = new V3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2).applyMatrix4(inv).divideScalar(curS);
    const a = [Math.abs(lp.x), Math.abs(lp.y), Math.abs(lp.z)];
    const ax = a[0] >= a[1] && a[0] >= a[2] ? 'x' : a[1] >= a[2] ? 'y' : 'z';
    const n = new V3(); n[ax] = Math.sign(lp[ax]) || 1;
    for (const k of ['x', 'y', 'z']) lp[k] = k === ax ? 0.5 * n[k] : Math.max(-0.42, Math.min(0.42, lp[k]));
    const k = Math.min(1, (0.62 * curS) / o.dim);
    m.parent.remove(m);
    for (const c of m.children) c.visible = true;
    m.material = MAT;
    m.userData.u = lp; m.userData.n = n; m.userData.k = k; m.userData.h = (b[4] - b[1]) * k; m.userData.pop = instant ? 1 : 0;
    m.userData.seq = stuckSeq++; m.userData.size = o.dim * k;
    m.quaternion.setFromUnitVectors(Yax, n).multiply(new Q().setFromAxisAngle(Yax, (id * 2.399) % (Math.PI * 2)));
    stuck.add(m);
    placeStuck(m);
    if (stuck.children.length > 240) {
      const old = stuck.children.reduce((p, c) => (c.userData.seq < p.userData.seq ? c : p));
      stuck.remove(old);
    }
  }

  function reset(g, worldMeshes) {
    meshes = worldMeshes;
    while (stuck.children.length) stuck.remove(stuck.children[0]);
    curS = g.s; anim = null;
    pl.quaternion.identity();
    pl.position.copy(center(g.x, g.y, g.z, g.s));
    core.scale.setScalar(curS);
    for (const m of stuck.children) placeStuck(m);
  }

  // un paso (o un choque): gira sobre la arista de abajo; si sube, se levanta mientras gira; si baja, cae al final.
  // dur: lo fija el modo ritmo (para aterrizar en el pulso); ritmo: el giro se acelera y golpea al final.
  // Un salto (ev.jump) vuela en arco hasta la casilla de destino, dando un solo giro.
  function roll(ev, bump, dur = null, ritmo = false) {
    const [dx, dz] = DIRS[ev.dir], h = curS / 2;
    const p0 = center(ev.from[0], ev.from[1], ev.from[2], ev.s);
    pl.position.copy(p0);
    const up = !bump && ev.to[1] > ev.from[1] ? ev.to[1] - ev.from[1] : 0;
    const d = bump ? BUMP * (ritmo ? 0.8 : speed) : (dur ?? ROLL * speed);
    if (!bump && ev.jump) {
      anim = { type: 'jump', t: 0, dur: d, ev, p0, p1: center(ev.to[0], ev.to[1], ev.to[2], ev.s), q0: pl.quaternion.clone(),
        axis: new V3(dz, 0, -dx).normalize(), arc: ev.s * (0.6 + 0.35 * ev.jump) };
      return;
    }
    // en ritmo, la caída cabe dentro del tiempo dado: así aterriza justo en el pulso
    const drop = bump ? 0 : ev.from[1] - ev.to[1];
    const fallDur = drop > 0 ? Math.min(ritmo ? Math.min(0.12, d * 0.35) : 0.4, 0.06 + 0.07 * Math.sqrt(drop)) * (ritmo ? 1 : speed) : 0;
    anim = { type: bump ? 'bump' : 'roll', t: 0, dur: ritmo ? Math.max(0.05, d - fallDur) : d, fallDur, ev, p0, up, ritmo, q0: pl.quaternion.clone(),
      pivot: p0.clone().add(new V3(dx * h, -h, dz * h)), axis: new V3(dz, 0, -dx).normalize() };
  }

  function grow(list) {
    const [gr, ...rest] = list;
    for (const e of gr.eaten) attach(e.id);
    anim = { type: 'grow', t: 0, dur: GROW, s0: curS, s1: gr.to, c0: pl.position.clone(), c1: center(gr.x, gr.y, gr.z, gr.to), rest };
    // lo que quedó diminuto se cae del cubo
    for (const m of [...stuck.children]) if (m.userData.size < gr.to / 14) stuck.remove(m);
    onGrowStart?.(gr);
  }

  const _q = new Q(), _m = new THREE.Matrix4();
  function snapQuat(q) {
    _m.makeRotationFromQuaternion(q);
    const e = _m.elements;
    for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] = Math.round(e[i]);
    q.setFromRotationMatrix(_m);
  }

  function step(dt) {
    for (const m of stuck.children) if (m.userData.pop < 1) { m.userData.pop = Math.min(1, m.userData.pop + dt / 0.22); placeStuck(m); }
    if (!anim) return;
    anim.t = Math.min(1, anim.t + dt / anim.dur);
    if (anim.type === 'jump') {
      const k = ease(anim.t);
      pl.position.lerpVectors(anim.p0, anim.p1, k);
      pl.position.y += Math.sin(anim.t * Math.PI) * anim.arc;
      _q.setFromAxisAngle(anim.axis, k * Math.PI / 2);
      pl.quaternion.copy(_q).multiply(anim.q0);
      if (anim.t >= 1) { pl.position.copy(anim.p1); snapQuat(pl.quaternion); const ev = anim.ev; anim = null; onLanded(ev); }
      return;
    }
    if (anim.type === 'roll' || anim.type === 'bump') {
      const k = anim.type === 'roll' ? (anim.ritmo ? Math.pow(anim.t, 1.7) : ease(anim.t)) : Math.sin(anim.t * Math.PI) * 0.14;
      _q.setFromAxisAngle(anim.axis, k * Math.PI / 2);
      pl.position.copy(anim.p0).sub(anim.pivot).applyQuaternion(_q).add(anim.pivot);
      pl.position.y += anim.up * ease(Math.min(1, anim.t * 1.6));
      pl.quaternion.copy(_q).multiply(anim.q0);
      if (anim.t >= 1) {
        const ev = anim.ev;
        if (anim.type === 'bump') { pl.position.copy(anim.p0); pl.quaternion.copy(anim.q0); anim = null; return; }
        snapQuat(pl.quaternion);
        const drop = ev.from[1] + 0 - ev.to[1];
        const end = center(ev.to[0], ev.to[1], ev.to[2], ev.s);
        if (drop > 0) {
          const start = center(ev.to[0], ev.from[1], ev.to[2], ev.s);
          pl.position.copy(start);
          anim = { type: 'fall', t: 0, dur: anim.fallDur, a: start, b: end, ev };
        } else { pl.position.copy(end); anim = null; onLanded(ev); }
      }
    } else if (anim.type === 'fall') {
      pl.position.lerpVectors(anim.a, anim.b, anim.t * anim.t);
      if (anim.t >= 1) { const ev = anim.ev; anim = null; onLanded(ev); }
    } else if (anim.type === 'grow') {
      const e = back(anim.t);
      curS = anim.s0 + (anim.s1 - anim.s0) * e;
      pl.position.lerpVectors(anim.c0, anim.c1, ease(anim.t));
      core.scale.setScalar(curS);
      for (const m of stuck.children) placeStuck(m);
      if (anim.t >= 1) {
        curS = anim.s1; core.scale.setScalar(curS); pl.position.copy(anim.c1);
        for (const m of stuck.children) placeStuck(m);
        const next = anim.rest;
        anim = null;
        if (next.length) grow(next);
      }
    }
  }

  // sin animar: deja el cubo donde dice la partida (para fast, ver y retomar)
  function snap(g) {
    curS = g.s; anim = null; core.scale.setScalar(curS);
    pl.position.copy(center(g.x, g.y, g.z, g.s));
    for (const m of stuck.children) placeStuck(m);
  }

  return {
    pl, core, stuck, attach, reset, roll, grow, step, snap,
    glow(color, k) { coreMat.emissive.copy(color); coreMat.emissiveIntensity = k; },
    get busy() { return !!anim; }, get size() { return curS; }, get growing() { return anim?.type === 'grow'; },
    set speed(v) { speed = v; },
  };
}
