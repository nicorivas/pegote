// Las reglas, puras: sin three.js ni DOM. Las usan el juego, las pruebas y el bot.
//
// El jugador es un cubo de lado s (1, 2, 4, 8, 16, 32 vóxeles) que rueda sobre su arista:
// cada paso avanza s y siempre queda en la grilla de su tamaño (x, z múltiplos de s).
// Al rodar puede subir un escalón de hasta s de alto y bajar desde cualquier altura.
// Nunca queda encerrado: si al crecer no tendría salida, el crecimiento espera.
// Se apoya en lo que no se puede comer; lo que se puede comer (tamaño ≤ s) y queda dentro de
// su caja al llegar, se lo come. Si algo más grande queda dentro de la caja, no se mueve.
// Lo que estaba encima de algo comido se cae. Cuando la masa alcanza K·(2s)³ crece al doble,
// en el bloque de 2s que lo contiene y sin subir; si no cabe (bajo la terraza, en un pasillo),
// crecer queda aplazado.
//
// Modo ritmo (g.ritmo): cada paso dice cómo llegó su tecla (ritmo.js): beat true a tiempo, false
// antes de tiempo, 'held' con la tecla mantenida, 'gravity' bajando solo una escalera, 'start' desde
// detenido. El impulso (0 a 4) se gana bajando, a tiempo y comiendo a tiempo; se gasta subiendo más que
// el propio lado y saltando huecos; fuera de tiempo baja 1, con la tecla mantenida ¼ por paso, al
// chocar se pierde entero. La racha cuenta los pasos a tiempo seguidos (bajar solo no la corta).
// Con impulso i se sube hasta s + ⌊i⌋·s/2, se salta hasta ⌊i⌋ casillas de hueco y los puntos valen
// 1 + ⌊i⌋/2 veces más (hasta ×3). Cada paso de tiempo detenido (rest) gasta 1.

export const MAX_S = 32;
// crecer desde s pide K[s] veces el volumen del cubo nuevo
export const RULES = { K: { 1: 1, 2: 1.3, 4: 1.5, 8: 1.4, 16: 1.1 }, M0: 1 };
export const CHAIN_STEP = 0.25, CHAIN_MAX = 3, CHAIN_LIFE = 20;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // norte, este, sur, oeste
export const IMP = { MAX: 4, TAP: 0.25, EAT: 0.5, OFF: 1, HELD: 0.25, DROP: 2, JUMP: 3, MULT: 0.5 };
export const impMult = (imp) => 1 + Math.floor(imp) * IMP.MULT;
// cuánto sube de un paso: su lado, o más con impulso y a tiempo
export const stepUp = (g, on = true) => (g.ritmo && on ? g.s + Math.floor(g.imp) * g.s / 2 : g.s);

export const need = (s) => RULES.K[s] * (2 * s) ** 3;
const base = (s) => (s === 1 ? RULES.M0 : need(s / 2));
export const progress = (g) => g.s >= MAX_S ? 1 : Math.max(0, Math.min(1, (g.mass - base(g.s)) / (need(g.s) - base(g.s))));
// el tamaño que se muestra: 5·s cm al llegar a s y el doble al crecer, en escala logarítmica
export const cm = (g) => 5 * g.s * (g.s >= MAX_S ? Math.cbrt(g.mass / base(MAX_S)) : 2 ** progress(g));

export function newGame(level, { ritmo = false } = {}) {
  const { W, H, Y, START } = level;
  const g = {
    W, H, Y, vox: level.vox.slice(), objs: level.objs.map((o) => ({ ...o, parts: o.parts.map((p) => p.slice()), alive: true })),
    x: START.x, y: 0, z: START.z, s: 1, mass: RULES.M0, score: 0,
    chain: { fam: null, n: 0, idle: 0 }, bestChain: 0, bonus: 0, eaten: 0, deferred: false, moves: [],
    ritmo, imp: 0, bestImp: 0, jumps: 0, streak: 0, bestStreak: 0,
  };
  return g;
}

const at = (g, x, y, z) => g.vox[(y * g.H + z) * g.W + x];
function setParts(g, o, id) {
  for (const [x, y, z, w, h, d] of o.parts) for (let j = y; j < y + h; j++) for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) {
    const n = (j * g.H + k) * g.W + i;
    if (id >= 0 || g.vox[n] === o.id) g.vox[n] = id;
  }
}

// Dónde queda un cubo de lado s que llega a (x, z) desde la altura yc: { h } o { blocker }.
// La base es lo más alto que no se puede comer y está bajo yc + up (subir hasta up, de costumbre s).
export function landing(g, x, z, s, yc, up = s) {
  if (x < 0 || z < 0 || x + s > g.W || z + s > g.H) return { blocker: -1 };
  let h = 0;
  const top = Math.min(Math.floor(yc + up), g.Y);
  for (let k = z; k < z + s; k++) for (let i = x; i < x + s; i++) {
    for (let y = top - 1; y >= h; y--) {
      const id = at(g, i, y, k);
      if (id >= 0 && g.objs[id].size > s) { h = y + 1; break; }
    }
  }
  if (h + s > g.Y) return { blocker: -1 };
  for (let y = h; y < h + s; y++) for (let k = z; k < z + s; k++) for (let i = x; i < x + s; i++) {
    const id = at(g, i, y, k);
    if (id >= 0 && g.objs[id].size > s) return { blocker: id };
  }
  return { h };
}

// los objetos vivos dentro de la caja [x, x+s) × [y, y+s) × [z, z+s)
export function idsInBox(g, x, y, z, s) {
  const out = [];
  for (let j = y; j < Math.min(y + s, g.Y); j++) for (let k = z; k < z + s; k++) for (let i = x; i < x + s; i++) {
    const id = at(g, i, j, k);
    if (id >= 0 && !out.includes(id)) out.push(id);
  }
  return out;
}

// ¿la caja del cubo a la altura y está libre de cosas más grandes que él?
function clearAt(g, x, y, z, s) {
  if (x < 0 || z < 0 || x + s > g.W || z + s > g.H || y + s > g.Y) return false;
  for (let j = y; j < y + s; j++) for (let k = z; k < z + s; k++) for (let i = x; i < x + s; i++) {
    const id = at(g, i, j, k);
    if (id >= 0 && g.objs[id].size > s) return false;
  }
  return true;
}

export function clearCol(g, x, z, s, y0, y1) {
  if (y1 > g.Y) return false;
  for (let j = y0; j < y1; j++) for (let k = z; k < z + s; k++) for (let i = x; i < x + s; i++) {
    const id = at(g, i, j, k);
    if (id >= 0 && g.objs[id].size > s) return false;
  }
  return true;
}

export function move(g, dir, { beat = true } = {}) {
  const [dx, dz] = DIRS[dir], s = g.s;
  let nx = g.x + dx * s, nz = g.z + dz * s;
  const ev = { dir, ok: false, from: [g.x, g.y, g.z], s, eaten: [], fell: [], grew: [], beat, imp0: g.imp };
  const on = beat === true || beat === 'gravity';
  if (g.ritmo && beat === false) g.imp = Math.max(0, g.imp - IMP.OFF);
  if (g.ritmo && beat === 'held') g.imp = Math.max(0, g.imp - IMP.HELD);
  if (g.ritmo && beat !== 'gravity') g.streak = beat === true ? g.streak + 1 : 0;
  let L = landing(g, nx, nz, s, g.y, stepUp(g, on));
  if (L.blocker !== undefined) {
    ev.blocker = L.blocker;
    if (g.ritmo) { g.imp = 0; g.streak = 0; g.moves.push([dir, beat]); }
    ev.imp = g.imp; return ev;
  }
  const mult = g.ritmo ? impMult(g.imp) : 1;
  const swept = [];
  // un hueco: con impulso y a tiempo, se vuela hasta la primera casilla a la misma altura
  if (g.ritmo && beat === true && L.h < g.y && g.imp >= 1) {
    for (let j = 2; j <= 1 + Math.min(IMP.JUMP, Math.floor(g.imp)); j++) {
      const mx = g.x + dx * s * (j - 1), mz = g.z + dz * s * (j - 1);
      if (!clearAt(g, mx, g.y, mz, s)) break;
      swept.push([mx, mz]);
      const xj = g.x + dx * s * j, zj = g.z + dz * s * j, Lj = landing(g, xj, zj, s, g.y);
      if (Lj.h !== undefined && Lj.h >= g.y - s / 2) { nx = xj; nz = zj; L = Lj; ev.jump = j - 1; g.imp -= j - 1; g.jumps++; break; }
    }
    if (!ev.jump) swept.length = 0;
  }
  // subir más que el propio lado pide techo libre: el cubo sube en su lugar y después rueda
  if (L.h - g.y > s && !clearCol(g, g.x, g.z, s, g.y + s, L.h + s)) {
    ev.blocker = -1;
    if (g.ritmo) { g.imp = 0; g.streak = 0; g.moves.push([dir, beat]); }
    ev.imp = g.imp; return ev;
  }
  if (g.ritmo) {
    const rise = L.h - g.y;
    if (rise > s) { ev.climb = Math.ceil((rise - s) / (s / 2)); g.imp -= ev.climb; }
    if (rise < 0 && !ev.jump) g.imp += Math.min(IMP.DROP, -rise / s);
    if (beat === true) g.imp += IMP.TAP;
  }
  const y0 = g.y;
  g.x = nx; g.z = nz; g.y = L.h; ev.to = [nx, L.h, nz]; ev.ok = true; g.moves.push(g.ritmo ? [dir, beat] : dir);
  const ids = idsInBox(g, nx, L.h, nz, s);
  for (const [mx, mz] of swept) for (const id of idsInBox(g, mx, y0, mz, s)) if (!ids.includes(id) && g.objs[id].size <= s) ids.push(id);
  if (g.ritmo && ids.length && beat === true) g.imp += IMP.EAT;
  if (g.ritmo) {
    g.imp = Math.max(0, Math.min(IMP.MAX, g.imp)); g.bestImp = Math.max(g.bestImp, g.imp); ev.imp = g.imp;
    g.bestStreak = Math.max(g.bestStreak, g.streak);
  }
  g.impMult = mult;
  if (ids.length) eat(g, ids, ev.eaten);
  else if (++g.chain.idle >= CHAIN_LIFE && g.chain.n) { g.chain = { fam: null, n: 0, idle: 0 }; ev.chainLost = true; }
  g.impMult = 1;
  settle(g, ev);
  grow(g, ev);
  return ev;
}

// cuánto impulso haría falta para subir en esa dirección (1 a 4), o null si ni con todo
export function impNeeded(g, dir) {
  const [dx, dz] = DIRS[dir], s = g.s;
  for (let k = Math.floor(g.imp) + 1; k <= IMP.MAX; k++) {
    if (landing(g, g.x + dx * s, g.z + dz * s, s, g.y, s + k * s / 2).h !== undefined) return k;
  }
  return null;
}

// un pulso sin rodar, en modo ritmo: el impulso baja 1
export function rest(g) {
  if (!g.ritmo || (g.imp <= 0 && !g.streak)) return false;
  g.imp = Math.max(0, g.imp - 1); g.streak = 0; g.moves.push('r');
  return true;
}

// dos teclas para el mismo pulso, cuando el cubo ya salió con la primera: el impulso se pierde
export function miss(g) {
  if (!g.ritmo) return false;
  const had = g.imp > 0; g.imp = 0; g.moves.push('x');
  return had;
}

// rehace una partida guardada: los pasos son dir, [dir, beat], 'r' (pulso quieto) o 'x' (tecla doble)
export function replay(g, moves) {
  const evs = [];
  for (const m of moves) {
    if (m === 'r') rest(g);
    else if (m === 'x') miss(g);
    else evs.push(Array.isArray(m) ? move(g, m[0], { beat: m[1] }) : move(g, m));
  }
  return evs;
}

function eat(g, ids, out) {
  ids.sort((a, b) => a - b);
  for (const id of ids) {
    const o = g.objs[id];
    if (!o.alive) continue;
    o.alive = false;
    setParts(g, o, -1);
    g.mass += o.value; g.eaten++;
    let mult = 1;
    if (o.fam) {
      if (g.chain.fam === o.fam) g.chain.n++;
      else g.chain = { fam: o.fam, n: 1, idle: 0 };
      mult = Math.min(CHAIN_MAX, 1 + CHAIN_STEP * (g.chain.n - 1));
      g.bestChain = Math.max(g.bestChain, g.chain.n);
    }
    g.chain.idle = 0;
    const imp = g.impMult || 1;
    const pts = Math.round(o.value * mult * imp * 10);
    g.score += pts;
    if (o.time) g.bonus += o.time;
    out.push({ id, pts, mult, imp, fam: o.fam, n: g.chain.n });
  }
}

// lo suelto que quedó sin apoyo cae hasta lo que tenga debajo; si cae dentro del cubo, se lo come
function settle(g, ev) {
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    const loose = g.objs.filter((o) => o.alive && o.loose && o.parts[0][1] > 0).sort((a, b) => a.parts[0][1] - b.parts[0][1]);
    for (const o of loose) {
      const [x, y, z, w, h, d] = o.parts[0];
      let top = 0;
      for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) for (let j = y - 1; j >= top; j--) {
        const id = at(g, i, j, k);
        if (id >= 0 && id !== o.id) { top = j + 1; break; }
      }
      if (top >= y) continue;
      // ¿cae sobre el cubo?
      const overCube = x < g.x + g.s && x + w > g.x && z < g.z + g.s && z + d > g.z && g.y + g.s <= y && g.y + g.s > top;
      if (overCube) {
        // lo que cabe se pega al cubo; lo más grande queda donde estaba hasta que el cubo se vaya
        if (o.size <= g.s) { eat(g, [o.id], ev.eaten); ev.fell.push({ id: o.id, from: y, to: g.y + g.s, eaten: true }); moved = true; }
        continue;
      }
      setParts(g, o, -1);
      o.parts[0][1] = top;
      setParts(g, o, o.id);
      ev.fell.push({ id: o.id, from: y, to: top });
      moved = true;
    }
    if (!moved) break;
  }
}

// ¿hay espacio alrededor? Un cubo de lado S en (x, y, z) llega a por lo menos `min` posiciones
export function roomy(g, x, y, z, S) {
  const min = Math.min(24, (g.W / S) * (g.H / S) / 2);
  const seen = new Set([`${x},${y},${z}`]), q = [[x, y, z]];
  while (q.length && seen.size < min) {
    const [a, b, c] = q.pop();
    for (const [dx, dz] of DIRS) {
      const L = landing(g, a + dx * S, c + dz * S, S, b);
      if (L.h === undefined) continue;
      const k = `${a + dx * S},${L.h},${c + dz * S}`;
      if (!seen.has(k)) { seen.add(k); q.push([a + dx * S, L.h, c + dz * S]); }
    }
  }
  return seen.size >= min;
}

function grow(g, ev) {
  g.deferred = false;
  while (g.s < MAX_S && g.mass >= need(g.s)) {
    const S = 2 * g.s, bx = Math.floor(g.x / S) * S, bz = Math.floor(g.z / S) * S;
    const L = landing(g, bx, bz, S, g.y);
    // no crece si no cabe, si tendría que subir o si quedaría encerrado (en un rincón del galpón)
    if (L.blocker !== undefined || L.h > g.y || !roomy(g, bx, L.h, bz, S)) { g.deferred = true; break; }
    const eaten = [];
    const ids = idsInBox(g, bx, L.h, bz, S);
    if (ids.length) eat(g, ids, eaten);
    ev.grew.push({ from: g.s, to: S, x: bx, y: L.h, z: bz, eaten });
    g.s = S; g.x = bx; g.z = bz; g.y = L.h;
    settle(g, ev);
  }
}
