// El mundo dibujado: una malla por objeto (en su caja, con su giro), las estructuras por piezas,
// la casa, las rejas y lo de afuera. Lo que tapa al cubo se vuelve fantasma (transparente y sin tinta).

import * as THREE from 'three';
import { TYPES, SHED } from './level.js';
import { MAT, GHOST, geomFor, furnitureGeom, crownGeom, umbrellaGeom, deckPieces, shedPieces, shelfGeom, housePieces, fencePieces, surroundGeom } from './objects.js';

export function buildWorld(level, scene) {
  const group = new THREE.Group(); scene.add(group);
  const meshes = [], ghostables = [], clocks = [], falls = [];
  const add = (m, box, cast = true) => { m.castShadow = cast; m.receiveShadow = true; group.add(m); if (box) ghostables.push({ m, box }); return m; };
  const center = (geo, x, y, z) => { geo.translate(-x, -y, -z); geo.computeBoundingBox(); return geo; };

  for (const o of level.objs) {
    const [x0, y0, z0, x1, y1, z1] = o.box, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    let m;
    if (o.t === 'terraza') { for (const p of deckPieces(o)) add(new THREE.Mesh(p.geom, MAT), p.box); continue; }
    if (o.t === 'galpon') { for (const p of shedPieces(o, SHED)) add(new THREE.Mesh(p.geom, MAT), p.box); continue; }
    if (o.t === 'repisa') { add(new THREE.Mesh(shelfGeom(o), MAT)); continue; }
    if (TYPES[o.t]) {
      m = new THREE.Mesh(geomFor(o.t, o.v), MAT);
      m.rotation.y = -o.rot * Math.PI / 2;
    } else {
      m = new THREE.Mesh(center(furnitureGeom(o), cx, y0, cz), MAT);
      if (o.t === 'mesa') {
        const um = new THREE.Mesh(center(umbrellaGeom(o), cx, y0, cz), MAT);
        um.castShadow = true; um.receiveShadow = true; m.add(um);
        ghostables.push({ m: um, box: [x0 - 15, y1 + 18, z0 - 15, x1 + 15, y1 + 27, z1 + 15], crown: true, owner: o.id });
      }
      if (o.tree) {
        const cr = new THREE.Mesh(center(crownGeom(o), cx, y0, cz), MAT);
        cr.castShadow = true; cr.receiveShadow = true; m.add(cr);
        ghostables.push({ m: cr, box: [x0 - 18, y1 - 6, z0 - 18, x1 + 18, y1 + 32, z1 + 18], crown: true, owner: o.id });
      }
    }
    m.position.set(cx, y0, cz);
    m.userData.id = o.id;
    add(m, o.size < 999 ? o.box : null);
    meshes[o.id] = m;
    if (o.time) clocks.push(m);
  }
  for (const p of housePieces()) add(new THREE.Mesh(p.geom, MAT), null);
  for (const p of fencePieces()) add(new THREE.Mesh(p.geom, MAT), p.box);
  add(new THREE.Mesh(surroundGeom(), MAT), null);

  let ghosted = [];
  // lo que queda entre el cubo y la cámara (que mira al norte desde el sur, bajando 52°)
  function ghost(px, py, pz, s, alive) {
    for (const gh of ghosted) { gh.material = MAT; gh.castShadow = true; }
    ghosted = [];
    for (const { m, box: b, crown, owner } of ghostables) {
      if (!m.parent || (owner !== undefined && !alive(owner))) continue;
      if (m.userData.id !== undefined && !alive(m.userData.id)) continue;
      const tall = b[4] - py;
      const above = b[1] >= py + s - 0.01;
      if (tall < s * 1.6 && !crown && !above) continue;
      if (b[0] >= px + s + 1 || b[3] <= px - 1) continue;
      if (b[5] <= pz + s * 0.5) continue;
      if (b[2] >= pz + s + tall * 0.85 + 1) continue;
      if (!(above || b[2] >= pz + s - 0.01)) continue;
      // lo fantasma tampoco da sombra: bajo la terraza se ve lo que hay
      m.material = GHOST; m.castShadow = false; ghosted.push(m);
    }
    return ghosted;
  }

  function fall(id, from, to) {
    const m = meshes[id];
    if (!m) return;
    falls.push({ m, from, to, t: 0, dur: Math.max(0.12, Math.sqrt(Math.max(0.5, from - to)) * 0.07) });
  }

  function animate(dt, now, level2) {
    for (let i = falls.length - 1; i >= 0; i--) {
      const f = falls[i];
      f.t = Math.min(1, f.t + dt / f.dur);
      f.m.position.y = f.from + (f.to - f.from) * f.t * f.t;
      if (f.t >= 1) falls.splice(i, 1);
    }
    for (const c of clocks) if (c.parent === group) {
      const o = level2.objs[c.userData.id];
      c.rotation.y += dt * 1.6;
      c.position.y = o.parts[0][1] + Math.abs(Math.sin(now / 300 + o.id)) * 0.15 * o.dim;
    }
  }

  return { group, meshes, ghost, fall, animate, dispose() { scene.remove(group); } };
}
