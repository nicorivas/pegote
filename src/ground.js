// El suelo: un color por celda (pasto con franjas de cortadora, tierra, arena, piso, maicillo),
// oscurecido donde algo lo tapa (oclusión calculada de los vóxeles, que se rehace cuando se come algo),
// un grano fino en el shader y la grilla del tamaño actual, apenas marcada y solo cerca del cubo.

import * as THREE from 'three';
import { GROUND } from './level.js';

const BASE = {
  [GROUND.pasto]: ['#6f9c41', '#628f39'], [GROUND.tierra]: ['#76573a', '#6b4f35'], [GROUND.arena]: ['#d9c38f', '#d0b883'],
  [GROUND.piso]: ['#a8a298', '#9f998f'], [GROUND.sombra]: ['#8c785c', '#837055'], [GROUND.maicillo]: ['#c4ad86', '#baa27c'],
};

// ruido de valor con semilla fija, para que el pasto no sea plano
function hash(x, z) { let h = (x * 374761393 + z * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, k) {
  const fx = x / k, fz = z / k, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const s = (t) => t * t * (3 - 2 * t);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * s(tx) + (c - a) * s(tz) + (a - b - c + d) * s(tx) * s(tz);
}

export function buildGround(level, scene) {
  const { W, H, Y } = level;
  let cur = level;   // de dónde se leen los vóxeles: el nivel, o la partida en curso (useGame)
  const I = (x, y, z) => (y * H + z) * W + x;
  const solid = (x, y, z) => { const id = cur.vox[I(x, y, z)]; return id >= 0 && cur.objs[id].alive !== false; };
  const base = new Float32Array(W * H * 3), hm = new Uint8Array(W * H), ceil = new Uint8Array(W * H);
  const data = new Uint8Array(W * H * 4), c = new THREE.Color();
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const g = level.ground[z * W + x];
    const [c1, c2] = BASE[g];
    const stripe = g === GROUND.pasto ? (Math.floor(x / 24) % 2) : 0;
    c.set(stripe ? c2 : c1);
    const n = 0.9 + 0.12 * vnoise(x, z, 9) + 0.08 * vnoise(x + 50, z, 3) + (g === GROUND.pasto ? 0.05 * (hash(x, z) - 0.5) : 0.03 * (hash(x, z) - 0.5));
    base.set([c.r * n, c.g * n, c.b * n], (z * W + x) * 3);
  }
  // alto de lo apoyado en el suelo y altura del primer techo encima (bajo la terraza, bajo una mesa)
  function column(x, z) {
    let h = 0;
    while (h < Y && solid(x, h, z)) h++;
    let k = h ? 0 : 1;
    if (!h) { while (k < Y && !solid(x, k, z)) k++; }
    hm[z * W + x] = h; ceil[z * W + x] = h ? 0 : Math.min(255, k);
  }
  const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]];
  const DIST = [1, 2, 4, 7, 11];
  function shadeCell(x, z) {
    let occ = 0;
    for (const [dx, dz] of DIRS8) for (const d of DIST) {
      const nx = Math.round(x + dx * d), nz = Math.round(z + dz * d);
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      occ += Math.min(1, hm[nz * W + nx] / (d * 1.4)) / DIST.length;
    }
    const k = ceil[z * W + x];
    const cover = k && k < 24 ? (1 - k / 24) * 0.9 : 0;
    const ao = 1 - Math.min(0.55, 0.075 * occ + cover * 0.3);
    const i = (z * W + x) * 3, o = ((H - 1 - z) * W + x) * 4;
    for (let j = 0; j < 3; j++) { const v = Math.min(1, base[i + j] * ao); data[o + j] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
    data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  // rehace la oclusión en un rectángulo (lo llama el juego cuando se come algo)
  function refresh(x0 = 0, z0 = 0, x1 = W, z1 = H) {
    const m = 12;
    for (let z = Math.max(0, z0); z < Math.min(H, z1); z++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) column(x, z);
    for (let z = Math.max(0, z0 - m); z < Math.min(H, z1 + m); z++) for (let x = Math.max(0, x0 - m); x < Math.min(W, x1 + m); x++) shadeCell(x, z);
    tex.needsUpdate = true;
  }

  const uGrid = { value: 1 }, uPlayer = { value: new THREE.Vector2() }, uPulse = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrid = uGrid; sh.uniforms.uPlayer = uPlayer; sh.uniforms.uPulse = uPulse;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform float uGrid; uniform vec2 uPlayer; uniform float uPulse;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float gline(vec2 p, float s){ vec2 q = abs(fract(p / s + 0.5) - 0.5) * s; vec2 fw = fwidth(p) * 1.2; vec2 l = 1.0 - smoothstep(fw * 0.5, fw * 1.5, q); return max(l.x, l.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  float grain = vn(vWP.xz * 3.1) * 0.6 + vn(vWP.xz * 7.3) * 0.4;
  diffuseColor.rgb *= 0.9 + 0.2 * grain;
  float fade = 1.0 - smoothstep(uGrid * (2.5 + uPulse), uGrid * (6.0 + 2.0 * uPulse), distance(vWP.xz, uPlayer));
  diffuseColor.rgb *= 1.0 - (0.28 + 0.3 * uPulse) * gline(vWP.xz, uGrid) * fade;
}`);
  };
  const g = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  g.rotation.x = -Math.PI / 2; g.position.set(W / 2, 0, H / 2); g.receiveShadow = true;
  scene.add(g);
  // afuera: el pasto que sigue más allá de las rejas, y la vereda junto a la casa
  const out = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#628f3a', roughness: 1 }));
  out.rotation.x = -Math.PI / 2; out.position.set(W / 2, -0.02, H / 2); out.receiveShadow = true;
  scene.add(out);

  refresh();
  return {
    refresh,
    setGrid(s, x, z) { uGrid.value = s; uPlayer.value.set(x, z); },
    setPulse(k) { uPulse.value = k; },
    useGame(g2) { cur = g2; refresh(); },
  };
}
