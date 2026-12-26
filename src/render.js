// El render: luz de tarde, sombras suaves, cielo, niebla lejana y el contorno de tinta.
// Tres pasadas: normales y profundidad (para los bordes), la escena con antialias y una composición
// que oscurece el color de cada cosa en sus bordes (tinta = color^1,68 · 0,78, como en la iglesia)
// y lleva el color al rango de la pantalla con el tone mapping neutro de Khronos.

import * as THREE from 'three';

export const canvas = document.getElementById('c');
const DPR = Math.min(2, window.devicePixelRatio || 1);
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: /captura/.test(location.hash) });
renderer.setPixelRatio(DPR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 4000);
export const HORIZON = new THREE.Color('#dfe8e6');
scene.fog = new THREE.Fog(HORIZON, 400, 1600);
{
  const c = document.createElement('canvas'); c.width = 2; c.height = 256;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#7fb2dc'); gr.addColorStop(0.7, '#c4dbe8'); gr.addColorStop(1, '#dfe8e6');
  x.fillStyle = gr; x.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  scene.background = t;
}

export const hemi = new THREE.HemisphereLight('#d3e4f2', '#6f6343', 1.15);
export const sun = new THREE.DirectionalLight('#ffeed6', 2.7);
export const SUN_DIR = new THREE.Vector3(0.45, 0.82, 0.35).normalize();   // sol alto del sureste: las sombras caen hacia atrás, sin tapar el comienzo
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0003;
sun.shadow.radius = 3;
scene.add(hemi, sun, sun.target);

const rtN = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const rtC = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType });
const nmat = new THREE.ShaderMaterial({
  vertexShader: 'varying vec3 vN; varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'varying vec3 vN; varying float vD; void main(){ gl_FragColor = vec4(normalize(vN), vD); }',
});
const edgeMat = new THREE.ShaderMaterial({
  uniforms: { tN: { value: rtN.texture }, tC: { value: rtC.texture }, texel: { value: new THREE.Vector2(1, 1) }, wid: { value: 1.5 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tN; uniform sampler2D tC; uniform vec2 texel; uniform float wid; varying vec2 vUv;
vec4 S(vec2 uv){ vec4 v = texture2D(tN, uv); return v.w <= 0.0 ? vec4(0.0, 0.0, 1.0, 1e5) : v; }
float edge(vec2 uv){
  vec4 c = S(uv);
  if (c.w > 1e4) return 0.0;
  float e = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = (i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0)) * wid * texel;
    vec4 q = S(uv + o);
    if (q.w - c.w > c.w * 0.035 + 0.04) e = 1.0;
    vec4 h = S(uv + o * 0.6);
    if (h.w < 1e4 && dot(c.xyz, h.xyz) < 0.55 && abs(h.w - c.w) < c.w * 0.05 + 0.3) e = max(e, 0.6);
  }
  return e;
}
vec3 neutral(vec3 color){
  const float start = 0.76, desat = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= off;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < start) return color;
  const float d = 1.0 - start;
  float np = 1.0 - d * d / (peak + d - start);
  color *= np / peak;
  float g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
  return mix(color, vec3(np), g);
}
vec3 toS(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 s = toS(neutral(texture2D(tC, vUv).rgb));
  float e = edge(vUv);
  gl_FragColor = vec4(mix(s, pow(s, vec3(1.68)) * 0.78, e * 0.9), 1.0);
}`,
  depthTest: false, depthWrite: false,
});
const post = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
{ const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), edgeMat); q.frustumCulled = false; post.add(q); }

export function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const pw = Math.floor(w * DPR), ph = Math.floor(h * DPR);
  rtN.setSize(pw, ph); rtC.setSize(pw, ph);
  edgeMat.uniforms.texel.value.set(1 / pw, 1 / ph);
  edgeMat.uniforms.wid.value = DPR > 1.5 ? 1.6 : 1.1;
}

// `hidden`: lo que no entra en la pasada de bordes (lo fantasma, para que no dibuje tinta)
export function render(hidden = []) {
  const bg = scene.background;
  scene.background = null; scene.overrideMaterial = nmat;
  for (const m of hidden) m.visible = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rtN); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
  for (const m of hidden) m.visible = true;
  scene.overrideMaterial = null; scene.background = bg;
  renderer.shadowMap.autoUpdate = true;
  renderer.setRenderTarget(rtC); renderer.setClearColor(HORIZON, 1); renderer.clear(); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(post, postCam);
}
