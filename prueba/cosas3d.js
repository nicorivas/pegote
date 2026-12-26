// El dibujo del parque de plataformas (las cosas de cosas.js): lava, hielo, cintas, resortes, banderas
// y carteles, y lo que se mueve (plataformas, ascensores, baldosas, pinchos, sierras, aplastadores y
// bichos). Lee el estado del mapa después de cada paso (map.est) y lo que el cuerpo hizo (b.mundo).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAVA, APLASTA } from './cosas.js';
import { pose } from './fisica.js';

const caja = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
function malla(geo, m, sombra = true) {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = sombra; o.receiveShadow = true;
  return o;
}
// un cartel con texto, siempre de frente
function cartel(texto) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  const pinta = () => {
    x.clearRect(0, 0, 512, 128);
    x.fillStyle = '#fff6e6'; x.strokeStyle = '#33283a'; x.lineWidth = 8;
    x.fillRect(4, 14, 504, 100); x.strokeRect(4, 14, 504, 100);
    x.fillStyle = '#33283a'; x.font = '600 60px Fredoka, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(texto, 256, 66);
    t.needsUpdate = true;
  };
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  pinta();
  if (document.fonts) document.fonts.ready.then(pinta);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false }));
  s.scale.set(3.6, 0.9, 1);
  return s;
}

export function crearCosas3D(scene, map) {
  const { W, H } = map, D = map.def, est = map.est;
  const carteles = [];
  const at = (k) => [k % W, Math.floor(k / W)];

  // ---------- lo quieto ----------
  // la lava: un fondo que brilla, en cada celda de lava del mapa (bajo las baldosas y las plataformas)
  const lavaMat = new THREE.MeshStandardMaterial({ color: '#d9461c', emissive: '#ff3d00', emissiveIntensity: 0.55, roughness: 0.5 });
  {
    const g = [];
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (map.base(x, z) <= LAVA) g.push(caja(1, 0.62, 1, x + 0.5, LAVA + 0.31, z + 0.5));
    if (g.length) scene.add(malla(mergeGeometries(g), lavaMat, false));
  }
  // el hielo, las cintas, los resortes y las banderas
  const hielo = [], cintas = [], resortes = new Map(), banderas = [];
  const cintaTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#4b5160'; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = '#f2c14e'; x.lineWidth = 9; x.lineCap = 'square';
    x.beginPath(); x.moveTo(12, 44); x.lineTo(32, 24); x.lineTo(52, 44); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const cintaMat = new THREE.MeshStandardMaterial({ map: cintaTex, roughness: 0.8 });
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const s = map.suelo(x, z);
    if (!s) continue;
    if (s.hielo) hielo.push(caja(1, 0.04, 1, x + 0.5, 0.02, z + 0.5));
    if (s.cinta !== undefined) {
      // la textura avanza en su v; la cinta gira para que avance hacia donde lleva
      const g = new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, cintaMat); m.receiveShadow = true;
      m.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][s.cinta];
      m.position.set(x + 0.5, 0.012, z + 0.5); scene.add(m); cintas.push(m);
    }
    if (s.resorte) {
      const g = new THREE.Group();
      const base = malla(caja(0.8, 0.06, 0.8, 0, 0.03, 0), mat('#4b5160', { metalness: 0.3 }));
      const resorte = malla(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 10, 1, true).translate(0, 0.14, 0), mat('#a7a39b', { metalness: 0.5, side: THREE.DoubleSide }));
      const tapa = malla(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 18).translate(0, 0.25, 0), mat('#ff6f61'));
      g.add(base, resorte, tapa); g.position.set(x + 0.5, 0, z + 0.5); scene.add(g);
      resortes.set(`${x},${z}`, { tapa, resorte, at: -Infinity });
    }
    if (s.bandera) {
      const g = new THREE.Group();
      g.add(malla(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8).translate(0, 0.75, 0), mat('#4b5160', { metalness: 0.3 })));
      const tela = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.55, 0.17), new THREE.Vector2(0, 0.34)]);
      const m = mat('#fff6e6', { side: THREE.DoubleSide });
      const f = malla(new THREE.ShapeGeometry(tela).translate(0.035, 1.12, 0), m);
      g.add(f); g.position.set(x + 0.2, 0, z + 0.2); scene.add(g);
      banderas.push({ x, z, m });
    }
  }
  if (hielo.length) scene.add(malla(mergeGeometries(hielo), new THREE.MeshStandardMaterial({ color: '#d6f2fb', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.85 }), false));
  // los carteles de cada estación, sobre su bandera
  for (const e of map.estaciones) {
    const s = cartel(`${e.tecla} · ${e.nombre}`);
    s.position.set(e.bandera[0] + 0.5, 2.4, e.bandera[1] + 0.2); scene.add(s); carteles.push(s);
  }

  // ---------- lo que se mueve ----------
  const plataformas = D.plataformas.map(() => {
    const g = mergeGeometries([caja(0.96, 0.3, 0.96, 0, -0.15, 0), caja(0.7, 0.02, 0.7, 0, 0.002, 0)]);
    const o = malla(g, mat('#6fb7c9')); scene.add(o); return o;
  });
  // el ascensor: una columna que crece (alto 1, escalada)
  const ascensores = D.ascensores.map((a) => {
    const o = malla(caja(0.98, 1, 0.98, 0, 0.5, 0), mat('#b493d6')); o.position.set(a.x + 0.5, 0, a.z + 0.5); scene.add(o);
    const tapa = malla(caja(0.7, 0.02, 0.7, 0, 0, 0), mat('#8d6bb5', { roughness: 0.6 }), false); scene.add(tapa);
    return { o, tapa };
  });
  const baldosaGeo = caja(0.96, 0.3, 0.96, 0, -0.15, 0);
  const caen = D.caen.map(([x, z]) => { const o = malla(baldosaGeo, mat('#d9b77a', { transparent: true })); o.position.set(x + 0.5, 0, z + 0.5); scene.add(o); return o; });
  const compas = D.compas.map(({ x, z, g }) => { const o = malla(baldosaGeo, mat(g ? '#ffb36b' : '#7fb2ff', { transparent: true })); o.position.set(x + 0.5, 0, z + 0.5); scene.add(o); return o; });
  // los pinchos: una placa y cuatro conos que asoman
  const placa = mat('#4b5160', { metalness: 0.2 }), pua = mat('#e9ecf1', { metalness: 0.15, roughness: 0.35 });
  const puasGeo = mergeGeometries([[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2], [0, 0]].map(([dx, dz]) => new THREE.ConeGeometry(0.1, 0.4, 8).translate(dx, 0.2, dz)));
  const pinchos = D.pinchos.map(({ x, z }) => {
    scene.add(malla(caja(0.84, 0.03, 0.84, x + 0.5, 0.015, z + 0.5), placa, false));
    const o = malla(puasGeo, pua); o.position.set(x + 0.5, 0, z + 0.5); scene.add(o); return o;
  });
  // las sierras: un disco con dientes, de pie, que gira; su carril, una ranura oscura
  const sierraGeo = (() => {
    const sh = new THREE.Shape(), n = 14;
    for (let i = 0; i <= 2 * n; i++) { const a = (i / (2 * n)) * Math.PI * 2, r = i % 2 ? 0.34 : 0.42; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    sh.holes.push(new THREE.Path().absarc(0, 0, 0.08, 0, Math.PI * 2, true));
    return new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }).translate(0, 0, -0.05);
  })();
  const sierraMat = mat('#e9ecf1', { metalness: 0.15, roughness: 0.3 }), ranura = mat('#2c2830');
  const sierras = D.sierras.map((s) => {
    const [x0, z0] = s.de, [x1, z1] = s.a;
    const lx = Math.abs(x1 - x0) + 0.8, lz = Math.abs(z1 - z0) + 0.8;
    scene.add(malla(caja(x0 === x1 ? 0.1 : lx, 0.01, z0 === z1 ? 0.1 : lz, (x0 + x1) / 2 + 0.5, 0.006, (z0 + z1) / 2 + 0.5), ranura, false));
    const o = malla(sierraGeo, sierraMat); scene.add(o);
    o.add(malla(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 12).rotateX(Math.PI / 2), mat('#c43c2c')));
    if (x0 === x1) o.rotation.y = Math.PI / 2;   // de canto hacia donde va
    return o;
  });
  // los aplastadores: un bloque pesado con una franja de aviso abajo
  const aplastadores = D.aplastadores.map(({ x, z }) => {
    const g = new THREE.Group();
    g.add(malla(caja(0.94, APLASTA.bloque - 0.16, 0.94, 0, 0.16 + (APLASTA.bloque - 0.16) / 2, 0), mat('#6e6a75', { roughness: 0.9 })));
    g.add(malla(caja(0.96, 0.16, 0.96, 0, 0.08, 0), mat('#f2c14e')));
    g.position.set(x + 0.5, 0, z + 0.5); scene.add(g);
    // (se dibuja apoyado sobre el cubo mientras el golpe lo saca: la malla no choca con él)
    g.userData = { luz: APLASTA.alto, t: 0 };
    // su sombra en el piso: avisa dónde cae
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }));
    s.position.set(x + 0.5, 0.02, z + 0.5); scene.add(s);
    return { g, s };
  });
  // los bichos: una bolita morada con ojos y patitas
  const bichoGeo = (() => {
    const cuerpo = new THREE.SphereGeometry(0.28, 16, 10).scale(1, 0.75, 1.1).translate(0, 0.24, 0);
    return cuerpo;
  })();
  const ojoGeo = new THREE.SphereGeometry(0.075, 10, 8), nina = new THREE.SphereGeometry(0.035, 8, 6);
  const bichos = D.bichos.map(() => {
    const g = new THREE.Group();
    const c = malla(bichoGeo, mat('#7a4f9a', { roughness: 0.5 })); g.add(c);
    for (const sx of [-0.11, 0.11]) {
      const o = new THREE.Mesh(ojoGeo, mat('#fff8f2')); o.position.set(sx, 0.36, 0.24); g.add(o);
      const n = new THREE.Mesh(nina, mat('#33283a')); n.position.set(sx, 0.37, 0.305); g.add(n);
    }
    for (const [sx, sz] of [[-0.17, 0.12], [0.17, 0.12], [-0.17, -0.12], [0.17, -0.12]]) {
      const p = malla(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 6).translate(0, 0.06, 0), mat('#33283a')); p.position.set(sx, 0, sz); g.add(p);
    }
    scene.add(g); return { g, c };
  });

  // un resorte que lanza: la tapa salta y vuelve
  function lanzo(x, z, t) { const r = resortes.get(`${x},${z}`); if (r) r.at = t; }

  function draw(b) {
    const t = est.t;
    D.plataformas.forEach((p, k) => { const s = est.plataformas[k]; plataformas[k].position.set(s.x + 0.5, p.alto, s.z + 0.5); });
    D.ascensores.forEach((a, k) => {
      const h = Math.max(0.02, est.ascensores[k]), { o, tapa } = ascensores[k];
      o.scale.y = h; tapa.position.set(a.x + 0.5, h + 0.005, a.z + 0.5);
    });
    D.caen.forEach(([x, z], k) => {
      const s = est.caen[k], o = caen[k];
      if (s.estado === 'firme') { o.visible = true; o.position.set(x + 0.5, 0, z + 0.5); o.material.opacity = 1; o.rotation.set(0, 0, 0); }
      else if (s.estado === 'tiembla') { o.visible = true; const a = 0.04 * s.f; o.position.set(x + 0.5 + a * Math.sin(t * 90), 0, z + 0.5 + a * Math.cos(t * 77)); }
      else { const y = -0.5 * 20 * s.f * s.f; o.visible = y > -3; o.position.set(x + 0.5, y, z + 0.5); o.rotation.set(s.f * 1.5, 0, s.f); }
    });
    D.compas.forEach((c, k) => {
      const s = est.compas[k], o = compas[k];
      o.visible = s.firme;
      o.material.opacity = s.aviso && Math.floor(t * 10) % 2 ? 0.35 : 1;
      o.material.emissive.set(s.aviso ? '#ffffff' : '#000000'); o.material.emissiveIntensity = s.aviso ? 0.25 : 0;
    });
    D.pinchos.forEach((p, k) => { pinchos[k].position.y = -0.4 * (1 - est.pinchos[k]); });
    D.sierras.forEach((s, k) => {
      const e = est.sierras[k], o = sierras[k];
      o.position.set(e.x + 0.5, 0.03, e.z + 0.5);   // medio hundida: asoma 0,45
      o.rotation.z = -t * 14;
    });
    const pc = b ? pose(b) : null;
    D.aplastadores.forEach((a, k) => {
      const e = est.aplastadores[k], { g, s } = aplastadores[k], u = g.userData;
      // encima del cubo, si el cubo está debajo; si no, baja como mucho a 15 celdas/s hasta donde va
      const encima = pc && Math.abs(pc.x - a.x - 0.5) < 0.95 && Math.abs(pc.z - a.z - 0.5) < 0.95 ? pc.y + 0.98 : -Infinity;
      const dt = t - u.t; u.t = t;
      const baja = dt > 0 && dt < 0.5 ? u.luz - 15 * dt : -Infinity;
      u.luz = e.luz >= u.luz ? e.luz : Math.max(e.luz, encima, baja);
      g.position.y = u.luz;
      s.material.opacity = 0.45 * (1 - Math.min(1, e.luz / APLASTA.alto));
    });
    D.bichos.forEach((bi, k) => {
      const e = est.bichos[k], { g } = bichos[k];
      if (e.aplastado) {
        // aplastado: chato un rato, después se esconde hasta que vuelve
        const desde = b && b.mundo ? b.mundo.aplastados[k] - 4 : -Infinity, r = t - desde;
        g.visible = r < 0.6; g.scale.set(1.3, 0.25, 1.3);
      } else {
        g.visible = true; g.scale.set(1, 1 + 0.06 * Math.sin(t * 16), 1);
      }
      g.position.set(e.x + 0.5, 0, e.z + 0.5);
      if (e.dx || e.dz) g.rotation.y = Math.atan2(e.dx, e.dz);
    });
    cintaTex.offset.y = -(t * 2.5) % 1;   // (todas las cintas van a 2,5 celdas/s)
    for (const [, r] of resortes) {
      const f = Math.max(0, 1 - (t - r.at) / 0.35), sube = f > 0 ? 0.18 * Math.sin(f * Math.PI) : 0;
      r.tapa.position.y = sube; r.resorte.scale.y = 1 + sube / 0.16;
    }
    const bd = b && b.mundo ? b.mundo.bandera : null;
    for (const f of banderas) f.m.color.set(bd && bd[0] === f.x && bd[1] === f.z ? '#f49ab8' : '#fff6e6');
  }
  return { draw, lanzo, carteles, aplastadores };
}
