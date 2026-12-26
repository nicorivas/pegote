// El juego: une las piezas. Estado y fases, cámara, entrada y el bucle.
//   render.js  luz, sombras, cielo y tinta      ground.js  el suelo y la grilla
//   world.js   las mallas y lo fantasma         player.js  el cubo y sus animaciones
//   hud.js     HUD y récords                    sim.js     las reglas (puras)
//   ritmo.js   el tiempo del modo ritmo (casilla del título o #ritmo)
// Para probar: window.pegote (fast, ver, play, finish) y tools/ver.mjs.

import * as THREE from 'three';
import { makeLevel, START, TIME } from './level.js';
import { newGame, move, landing, cm, rest, replay, impNeeded, DIRS } from './sim.js';
import { createRitmo, PASO } from './ritmo.js';
import { botStep } from './bot.js';
import * as snd from './sound.js';
import { scene, camera, sun, SUN_DIR, resize, render, canvas } from './render.js';
import { buildGround } from './ground.js';
import { buildWorld } from './world.js';
import { createPlayer, center } from './player.js';
import { $, hud, eatToast, blockedToast, tickToasts, popText, banner, bonusFlash, fmtLen, loadRecords, saveRecord, showRecords, endScreen, useRecordsOf, impulseHud, beatFlash } from './hud.js';

const V3 = THREE.Vector3, PITCH = 52 * Math.PI / 180;
const level = makeLevel();
const ground = buildGround(level, scene);
// modo ritmo: el cubo rueda al pulso y el impulso da alcance (ritmo.js, sim.js)
// Se prende con #ritmo en la dirección o con la casilla del título (queda guardada en el navegador).
let RITMO = false;
function setRitmo(on) {
  RITMO = on;
  try { localStorage.setItem('pegote:ritmo', on ? '1' : '0'); } catch { /* sin almacenamiento */ }
  useRecordsOf(on);
  document.body.classList.toggle('ritmo', on);
  $('minutos').textContent = on ? 'cuatro' : 'tres';
  $('ritmoToggle').checked = on;
  records = loadRecords();
  showRecords($('records'), records, null);
}

let g = null, world = null, phase = 'menu', elapsed = 0, attract = 0;
let lastTick = -1, bumpLock = null, records = [], frozen = false, lastEv = null;
const queue = [], held = [];

const ritmo = createRitmo({
  busy: () => player.busy,
  go: (dir, beat, dur) => doMove(dir, beat, dur),
  // la ventana se cerró sin tecla: con la tecla mantenida sigue; en una escalera sigue bajando solo
  auto(dur) {
    const h = held.length ? held[held.length - 1] : null;
    if (h !== null && bumpLock !== h) return doMove(h, 'held', dur);
    const d = stairsDir();
    return d !== null ? doMove(d, 'gravity', dur) : false;
  },
  idle() { rest(g); },
  opened() { snd.beat(2, g.imp); },
});

// la señal de cuándo apretar: un marco en el suelo, en la casilla adonde va el cubo, que se cierra
// hasta su tamaño justo al aterrizar; se pone amarillo cuando ya se puede apretar (blanco si la tecla
// llegó a tiempo, rojo si llegó antes)
const cue = (() => {
  const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.5); sh.lineTo(0.5, -0.5); sh.lineTo(0.5, 0.5); sh.lineTo(-0.5, 0.5);
  const w = 0.13, hole = new THREE.Path(); hole.moveTo(-0.5 + w, -0.5 + w); hole.lineTo(-0.5 + w, 0.5 - w); hole.lineTo(0.5 - w, 0.5 - w); hole.lineTo(0.5 - w, -0.5 + w);
  sh.holes.push(hole);
  const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x33283a, transparent: true, depthWrite: false, fog: false }));
  m.renderOrder = 5; m.visible = false; scene.add(m);
  return m;
})();
const CUE = { idle: new THREE.Color('#33283a'), open: new THREE.Color('#ffd84a'), hit: new THREE.Color('#ffffff'), early: new THREE.Color('#e64553') };
// y el cubo brilla del mismo color mientras la ventana está abierta
function updateCue() {
  const st = ritmo.state, e = lastEv;
  cue.visible = !!(g.ritmo && phase === 'juego' && e && e.ok && (st.rolling || st.open));
  const col = st.buf === true ? CUE.hit : st.buf === false ? CUE.early : st.open ? CUE.open : CUE.idle;
  player.glow(col, cue.visible && (st.open || st.buf !== null) ? 0.55 : 0);
  if (!cue.visible) return;
  const s = e.s, k = st.rolling ? 1.35 + 1.4 * (1 - st.k) : 1.35;
  cue.position.set(e.to[0] + s / 2, e.to[1] + 0.02 * s, e.to[2] + s / 2);
  cue.scale.setScalar(s * k);
  cue.material.color.copy(col);
  cue.material.opacity = st.open || st.buf !== null ? 1 : 0.55;
}
// como el resorte en la escalera: si el último paso bajó y adelante sigue bajando (en el próximo paso,
// o en el que viene después de un peldaño plano), rueda solo
function stairsDir() {
  const e = lastEv, s = g.s;
  if (!e || !e.ok || e.s !== s || (e.to[1] >= e.from[1] && e.beat !== 'gravity') || e.to[0] !== g.x || e.to[2] !== g.z) return null;
  const [dx, dz] = DIRS[e.dir];
  const a = landing(g, g.x + dx * s, g.z + dz * s, s, g.y, 0);
  if (a.h === undefined || a.h > g.y) return null;
  if (a.h < g.y) return e.dir;
  const b = landing(g, g.x + 2 * dx * s, g.z + 2 * dz * s, s, g.y, 0);
  return b.h !== undefined && b.h < g.y ? e.dir : null;
}

const player = createPlayer(scene, level, {
  onLanded: landed,
  onGrowStart(gr) { if (phase === 'juego') { snd.grow(); banner(fmtLen(5 * gr.to), 'creciste'); } },
});

function newRun(playing) {
  g = newGame(level, { ritmo: RITMO && playing });
  world?.dispose();
  world = buildWorld(level, scene);
  player.reset(g, world.meshes);
  ground.useGame(g);
  elapsed = 0; queue.length = 0; lastTick = -1; attract = 0; lastEv = null;
  ritmo.reset();
  phase = playing ? 'juego' : 'menu';
  camSnap = true;
}

// ---------- jugar ----------
// beat y dur solo en modo ritmo: cómo llegó la tecla al pulso y cuánto dura el paso (hasta el pulso siguiente)
function doMove(dir, beat, dur) {
  const r = g.ritmo;
  const ev = r ? move(g, dir, { beat }) : move(g, dir);
  if (!ev.ok) {
    if (bumpLock === dir && phase === 'juego' && !r) return false;
    bumpLock = dir;
    player.roll(ev, true, null, r);
    if (phase === 'juego') {
      snd.bump(); blockedToast(ev.blocker >= 0 ? g.objs[ev.blocker] : null, r ? impNeeded(g, dir) : null);
      if (r && ev.imp0 > 0) beatFlash('miss');
    }
    return false;
  }
  lastEv = ev;
  bumpLock = null;
  player.roll(ev, false, r ? dur : null, r);
  if (phase !== 'juego') return true;
  snd.roll(g.s);
  if (!r) return true;
  if (beat === true) { snd.hit(g.imp); beatFlash('hit'); }
  else if (beat === false) { snd.miss(); beatFlash('miss'); }
  if (ev.jump || ev.climb) {
    if (ev.jump) snd.jump();
    _v.set(ev.to[0] + g.s / 2, ev.to[1] + g.s, ev.to[2] + g.s / 2).project(camera);
    popText(_v, ev.jump ? (ev.jump > 1 ? `salto de ${ev.jump}` : 'salto') : 'impulso', 'hot');
  }
  return true;
}

const _v = new V3();
function landed(ev) {
  const quiet = phase !== 'juego';
  for (const e of ev.eaten) player.attach(e.id);
  for (const f of ev.fell) if (!f.eaten) world.fall(f.id, f.from, f.to);
  refreshGround(ev.eaten.map((e) => e.id).concat(ev.fell.map((f) => f.id)));
  if (!quiet) for (const e of ev.eaten) {
    const o = g.objs[e.id];
    snd.pop(Math.min(1, o.size / ev.s), e.n);
    if (o.time) { snd.clock(); bonusFlash(o.time); }
    _v.set((o.box[0] + o.box[3]) / 2, o.box[4], (o.box[2] + o.box[5]) / 2).project(camera);
    popText(_v, `+${Math.round(e.pts).toLocaleString('es-CL')}`, e.mult > 1 ? 'hot' : '');
    eatToast(o, e);
  }
  if (ev.chainLost && !quiet) snd.chainLost();
  if (ev.grew.length) { player.grow(ev.grew); refreshGround(ev.grew.flatMap((gr) => gr.eaten.map((e) => e.id))); }
}

// la oclusión del suelo se rehace donde estaba lo comido o lo que se cayó
function refreshGround(ids) {
  if (!ids.length) return;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const id of ids) { const b = level.objs[id].box; x0 = Math.min(x0, b[0]); z0 = Math.min(z0, b[2]); x1 = Math.max(x1, b[3]); z1 = Math.max(z1, b[5]); }
  ground.refresh(x0, z0, x1, z1);
}

// ---------- cámara ----------
const focus = new V3(START.x + 0.5, 0, START.z + 0.5);
let camS = 1, camY = 0, camSnap = true;
function updateCamera(dt) {
  const k = camSnap ? 1 : 1 - Math.exp(-dt * 3.2), kf = camSnap ? 1 : 1 - Math.exp(-dt * 7);
  camSnap = false;
  const p = player.pl.position, s = player.size;
  camS += (s - camS) * k;
  focus.x += (p.x - focus.x) * kf;
  focus.y += (p.y - s / 2 - focus.y) * kf;
  focus.z += (p.z - focus.z) * kf;
  let span = 9 * camS + 5;
  if (camera.aspect < 1) span /= Math.max(0.72, camera.aspect);
  const D = span / (2 * Math.tan(camera.fov * Math.PI / 360));
  camera.position.set(focus.x, focus.y + D * Math.sin(PITCH), focus.z + D * Math.cos(PITCH));
  camera.lookAt(focus.x, focus.y, focus.z);
  camera.near = Math.max(0.05, D * 0.04); camera.far = D * 6 + 900;
  camera.updateProjectionMatrix();
  scene.fog.near = D * 1.6 + 60; scene.fog.far = D * 6 + 500;
  sun.target.position.set(focus.x, focus.y, focus.z - span * 0.15);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, D * 1.5 + 150);
  const sc = sun.shadow.camera, e = span * 0.95 + 4;
  sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 1; sc.far = D * 3 + 500;
  sc.updateProjectionMatrix();
  sun.shadow.normalBias = 0.01 * camS + 0.01;
  ground.setGrid(g.s, p.x, p.z);
}

// ---------- fases ----------
function show(id) { for (const o of ['menu', 'pause', 'end']) $(o).hidden = o !== id; $('hud').hidden = id === 'menu'; }
function play() { snd.unlock(); snd.start(); frozen = false; newRun(true); show(null); }
function pause() { if (phase !== 'juego') return; phase = 'pausa'; show('pause'); }
function resume() { if (phase !== 'pausa') return; phase = 'juego'; show(null); }
function finish() {
  phase = 'fin'; snd.end();
  const now = new Date();
  const r = { score: g.score, cm: cm(g), date: `${now.getDate()}-${now.getMonth() + 1}-${now.getFullYear()}` };
  const isBest = !records.length || r.score > records[0].score;
  records = saveRecord(records, r, g.moves);
  endScreen(g, isBest, records, r);
  show('end');
}
const timeLeft = () => Math.max(0, (g.ritmo ? 240 : TIME) + g.bonus - elapsed);

// ---------- entrada ----------
const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
window.addEventListener('keydown', (e) => {
  snd.unlock();
  if (e.code in KEYS) {
    e.preventDefault();
    const d = KEYS[e.code];
    if (!e.repeat) {
      const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); held.push(d); bumpLock = null;
      if (g?.ritmo && phase === 'juego') ritmo.press(d, e.timeStamp); else if (queue.length < 2) queue.push(d);
    }
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') { phase === 'juego' ? pause() : resume(); }
  else if ((e.code === 'Enter' || e.code === 'Space') && (phase === 'menu' || phase === 'fin')) { e.preventDefault(); play(); }
  else if ((e.code === 'Enter' || e.code === 'Space') && phase === 'pausa') { e.preventDefault(); resume(); }
  else if (e.code === 'KeyR' && (phase === 'pausa' || phase === 'fin')) play();
  else if (e.code === 'KeyM') { const m = snd.toggleMute(); $('mute').setAttribute('aria-pressed', m); }
});
window.addEventListener('keyup', (e) => { if (e.code in KEYS) { const i = held.indexOf(KEYS[e.code]); if (i >= 0) held.splice(i, 1); } });
window.addEventListener('blur', () => { held.length = 0; pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// deslizar: el primer tramo da un paso; mantener el dedo sigue rodando; otro tramo cambia de dirección
let tp = null, touchDir = null;
canvas.addEventListener('pointerdown', (e) => { snd.unlock(); tp = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!tp) return;
  const dx = e.clientX - tp.x, dy = e.clientY - tp.y;
  if (Math.hypot(dx, dy) < 24) return;
  const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
  tp = { x: e.clientX, y: e.clientY };
  if (d !== touchDir) {
    if (touchDir !== null) { const i = held.indexOf(touchDir); if (i >= 0) held.splice(i, 1); }
    touchDir = d; held.push(d); bumpLock = null;
    if (g?.ritmo && phase === 'juego') ritmo.press(d, e.timeStamp); else if (queue.length < 2) queue.push(d);
  }
});
const endTouch = () => { tp = null; if (touchDir !== null) { const i = held.indexOf(touchDir); if (i >= 0) held.splice(i, 1); } touchDir = null; };
canvas.addEventListener('pointerup', endTouch);
canvas.addEventListener('pointercancel', endTouch);

$('play').addEventListener('click', play);
$('again').addEventListener('click', play);
$('resume').addEventListener('click', resume);
$('restart').addEventListener('click', play);
$('pauseBtn').addEventListener('click', () => (phase === 'juego' ? pause() : resume()));
$('mute').addEventListener('click', () => { snd.unlock(); const m = snd.toggleMute(); $('mute').setAttribute('aria-pressed', m); });

// ---------- bucle ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  frame.prev = last; last = now;
  if (phase === 'juego') {
    elapsed += dt;
    const tl = timeLeft();
    if (tl <= 10 && Math.ceil(tl) !== lastTick) { lastTick = Math.ceil(tl); snd.tick(tl <= 5); }
    if (tl <= 0) finish();
  }
  // el pulso va con el reloj real (un cuadro lento no lo atrasa); el cubo, con él
  if (g.ritmo) { if (phase === 'juego') { const rdt = Math.min(0.25, (now - (frame.prev ?? now)) / 1000); player.step(rdt); ritmo.update(rdt, PASO(g.s, g.imp), now); } }
  else if (!player.busy) {
    if (phase === 'juego') {
      const d = queue.length ? queue.shift() : held.length ? held[held.length - 1] : null;
      if (d !== null) doMove(d);
    } else if (phase === 'menu' && !frozen) {
      // en el título juega el bot, más tranquilo
      attract += dt;
      if (attract > 0.05) {
        attract = 0;
        const d = botStep(g);
        if (d === null || d < 0 || g.s >= 16) newRun(false); else doMove(d);
      }
    }
  }
  player.speed = phase === 'menu' ? 1.6 : 1;
  if (!g.ritmo) player.step(dt);
  ground.setPulse(g.ritmo ? 0.6 * ritmo.state.hit : 0);
  impulseHud(g);
  updateCue();
  world.animate(dt, now, g);
  tickToasts(dt);
  updateCamera(dt);
  hud(g, timeLeft(), phase, records);
  const p = player.pl.position, s = player.size;
  const hidden = world.ghost(p.x - s / 2, p.y - s / 2, p.z - s / 2, s, (id) => g.objs[id].alive);
  render(cue.visible ? hidden.concat(cue) : hidden);
  requestAnimationFrame(frame);
}

// ---------- arranque ----------
function start(data) {
  resize();
  window.addEventListener('resize', resize);
  let saved = null; try { saved = localStorage.getItem('pegote:ritmo'); } catch { /* sin almacenamiento */ }
  setRitmo(/ritmo/.test(location.hash) || saved === '1');
  $('ritmoToggle').addEventListener('change', (e) => setRitmo(e.target.checked));
  newRun(false);
  show('menu');
  // si la página se recargó a media partida, se rehace la partida con sus pasos y queda en pausa
  if (data && Array.isArray(data.moves) && (data.phase === 'juego' || data.phase === 'pausa')) {
    if (data.ritmo !== undefined) setRitmo(!!data.ritmo);
    newRun(true);
    replay(g, data.moves).forEach(applyEv);
    settle();
    elapsed = data.elapsed || 0;
    phase = 'pausa'; show('pause');
  }
  window.claude?.hot?.snapshot?.(() => ({ phase, moves: g.moves.slice(), elapsed, ritmo: !!g.ritmo }));
  const m = /ver=([\d.,]+)/.exec(location.hash);
  if (m) { const [x, z, s] = m[1].split(',').map(Number); ver(x, z, s); }
  requestAnimationFrame(frame);
}

// pasos sin animar: lo comido se pega al instante (para retomar y para fast)
function applyEv(ev) {
  if (!ev.ok) return;
  for (const e of ev.eaten) player.attach(e.id, true);
  for (const f of ev.fell) if (!f.eaten && world.meshes[f.id]) world.meshes[f.id].position.y = f.to;
  for (const gr of ev.grew) { player.snap({ s: gr.to, x: gr.x, y: gr.y, z: gr.z }); for (const e of gr.eaten) player.attach(e.id, true); }
}
function settle() { player.snap(g); ground.refresh(); camSnap = true; }

// para probar: fast(n) juega n pasos del bot al instante; ver(x, z, s) pone el cubo ahí, de ese tamaño
function fast(n) {
  for (let i = 0; i < n; i++) { const d = botStep(g); if (d === null || d < 0) break; applyEv(move(g, d)); }
  settle();
}
function ver(x, z, s = 1, y = null) {
  if (phase === 'menu') { newRun(true); show(null); }
  frozen = true; phase = 'pausa';
  g.s = s; g.x = Math.floor(x / s) * s; g.z = Math.floor(z / s) * s;
  g.y = landing(g, g.x, g.z, s, y ?? 64 - s).h ?? 0;
  settle();
  return { x: g.x, y: g.y, z: g.z, s };
}
window.pegote = { get g() { return g; }, get phase() { return phase; }, play, move: (d) => doMove(d, true, 0.3), fast, ver, finish, level, center, ritmo, resume() { frozen = false; resume(); } };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
