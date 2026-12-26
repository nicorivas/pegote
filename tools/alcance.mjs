// Qué se puede alcanzar en cada tamaño: node tools/alcance.mjs [lado]
// Para cada lado s, recorre a lo ancho las posiciones a las que llega un cubo de lado s desde el
// comienzo (con lo comestible ignorado, como al rodar) y lista lo que ninguna posición toca.
// Sirve para diseñar el nivel sin jugarlo: una repisa que nadie alcanza aparece aquí.
import { makeLevel, nameOf, TIERS } from '../src/level.js';
import { newGame, landing, idsInBox, clearCol, DIRS } from '../src/sim.js';

// up: cuánto sube de un paso (s; en el modo ritmo, con impulso i, s + ⌊i⌋·s/2, con techo libre)
export function reach(level, s, up = s) {
  const g = newGame(level);
  g.s = s;
  const sx = Math.floor(level.START.x / s) * s, sz = Math.floor(level.START.z / s) * s;
  const L0 = landing(g, sx, sz, s, 0);
  const seen = new Set(), touched = new Set(), q = [];
  const key = (x, y, z) => `${x},${y},${z}`;
  if (L0.h === undefined) return { positions: 0, touched, traps: [] };
  const back = new Map();   // las aristas al revés: a dónde se vuelve desde cada posición
  const k0 = key(sx, L0.h, sz);
  q.push([sx, L0.h, sz]); seen.add(k0);
  while (q.length) {
    const [x, y, z] = q.pop();
    const kk = key(x, y, z);
    for (const id of idsInBox(g, x, y, z, s)) touched.add(id);
    for (const [dx, dz] of DIRS) {
      const L = landing(g, x + dx * s, z + dz * s, s, y, up);
      if (L.h === undefined || (L.h - y > s && !clearCol(g, x, z, s, y + s, L.h + s))) continue;
      const k = key(x + dx * s, L.h, z + dz * s);
      if (!back.has(k)) back.set(k, []);
      back.get(k).push(kk);
      if (!seen.has(k)) { seen.add(k); q.push([x + dx * s, L.h, z + dz * s]); }
    }
  }
  // las trampas: posiciones a las que se llega y desde las que no se vuelve al comienzo
  const home = new Set([k0]), st = [k0];
  while (st.length) for (const p of back.get(st.pop()) || []) if (!home.has(p)) { home.add(p); st.push(p); }
  const traps = [...seen].filter((k) => !home.has(k));
  return { positions: seen.size, touched, traps };
}

// lo que no se alcanza en su tamaño ni en el siguiente
export function unreachable(level) {
  const R = Object.fromEntries(TIERS.map((s) => [s, reach(level, s).touched]));
  return level.objs.filter((o) => o.size <= 32 && !R[o.size]?.has(o.id) && !R[o.size * 2]?.has(o.id) && !R[o.size * 4]?.has(o.id));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const level = makeLevel();
  const imp = process.argv.includes('--impulso');
  const arg = process.argv.slice(2).find((a) => /^\d+$/.test(a));
  const only = arg ? [Number(arg)] : TIERS;
  // node tools/alcance.mjs --impulso: qué abre subir con impulso 1 a 4 en cada tamaño (modo ritmo).
  // Es una cota: supone que se llega con el impulso, sin contar cómo se cargó.
  if (imp) {
    for (const s of only.filter((s) => s < 32)) {
      const base = reach(level, s).touched;
      let prev = base;
      for (let k = 1; k <= 4; k++) {
        const t = reach(level, s, s + k * s / 2).touched;
        const neu = level.objs.filter((o) => t.has(o.id) && !prev.has(o.id) && o.size <= s && o.value);
        if (neu.length) {
          const names = {}; for (const o of neu) names[nameOf(o.t)] = (names[nameOf(o.t)] || 0) + 1;
          console.log(`lado ${s} con impulso ${k}: ${neu.length} cosas nuevas que caben · ${Object.entries(names).map(([n, c]) => c > 1 ? `${n} ×${c}` : n).join(', ')}`);
        }
        prev = t;
      }
    }
    process.exit(0);
  }
  for (const s of only) {
    const { positions, touched, traps } = reach(level, s);
    const mine = level.objs.filter((o) => o.size === s);
    const miss = mine.filter((o) => !touched.has(o.id));
    console.log(`lado ${s}: ${positions} posiciones · alcanza ${mine.length - miss.length} de ${mine.length} de su tamaño · ${traps.length} trampas${traps.length ? ': ' + traps.slice(0, 8).join(' ') : ''}`);
    for (const o of miss.slice(0, 12)) console.log(`   no alcanza ${nameOf(o.t)} en ${o.box[0]},${o.box[1]},${o.box[2]}`);
    if (miss.length > 12) console.log(`   … y ${miss.length - 12} más`);
  }
  const u = unreachable(level);
  console.log(`inalcanzables en su tamaño y los dos siguientes: ${u.length}`, u.map((o) => `${nameOf(o.t)}@${o.box[0]},${o.box[1]},${o.box[2]}`).join(' '));
}
