// Pruebas de las reglas y del nivel, en Node y sin navegador: node tests/sim.test.mjs
import assert from 'node:assert/strict';
import { makeLevel, START, W, H, Y, DECK, TYPES } from '../src/level.js';
import { newGame, move, landing, idsInBox, cm, MAX_S, rest, replay } from '../src/sim.js';
import { botRun } from '../src/bot.js';
import { unreachable, reach } from '../tools/alcance.mjs';

let n = 0;
const ok = (name, f) => { f(); n++; console.log('ok', name); };
const L = makeLevel();

// un mundo vacío de prueba con los objetos que se le pasen
function mini(objs) {
  const vox = new Int16Array(W * H * Y).fill(-1);
  objs.forEach((o, id) => { o.id = id; for (const [x, y, z, w, h, d] of o.parts) for (let j = y; j < y + h; j++) for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) vox[(j * H + k) * W + i] = id; });
  return { W, H, Y, START, objs, vox };
}
const box = (t, size, parts, extra = {}) => ({ t, size, parts, fam: null, value: 1, time: 0, ...extra });

ok('el nivel sale igual con la misma semilla', () => assert.equal(JSON.stringify(makeLevel().objs), JSON.stringify(L.objs)));

ok('el comienzo está libre y en el suelo', () => {
  const g = newGame(L);
  const r = landing(g, START.x, START.z, 1, 0);
  assert.equal(r.h, 0);
  assert.equal(idsInBox(g, START.x, 0, START.z, 1).length, 0);
});

ok('nada choca y todo lo suelto se apoya en algo', () => {
  const g = newGame(L);
  for (const o of g.objs) if (o.loose) {
    const [x, y, z, w, , d] = o.parts[0];
    if (y === 0) continue;
    let held = false;
    for (let k = z; k < z + d && !held; k++) for (let i = x; i < x + w && !held; i++) { const id = g.vox[((y - 1) * H + k) * W + i]; if (id >= 0 && id !== o.id) held = true; }
    assert.ok(held, `${o.t} flota en ${x},${y},${z}`);
  }
});

ok('el borde del mundo es el borde de la grilla: el cubo de 32 cabe en las esquinas', () => {
  const g = newGame(L);
  for (const [x, z] of [[0, 160], [160, 160]]) assert.equal(landing(g, x, z, MAX_S, 0).blocker, undefined, `esquina ${x},${z}`);
});

ok('se come lo chico y no pasa por lo grande', () => {
  const g = newGame(mini([box('moneda', 1, [[START.x + 1, 0, START.z, 1, 1, 1]]), box('taza', 2, [[START.x, 0, START.z + 1, 2, 2, 2]])]));
  let ev = move(g, 1); assert.ok(ev.ok); assert.equal(ev.eaten.length, 1);
  ev = move(g, 2); assert.equal(ev.ok, false);
});

ok('sube un escalón de hasta su lado y baja de cualquier altura', () => {
  const g = newGame(mini([box('piedra', 999, [[START.x + 1, 0, START.z, 1, 1, 1]]), box('muro', 999, [[START.x + 2, 0, START.z, 1, 3, 1]])]));
  let ev = move(g, 1); assert.ok(ev.ok); assert.equal(g.y, 1);
  ev = move(g, 1); assert.equal(ev.ok, false);
  ev = move(g, 3); assert.ok(ev.ok); assert.equal(g.y, 0);
});

ok('bajo una mesa pasa lo chico; lo grande se sube', () => {
  const g = newGame(mini([box('mesa', 999, [[START.x - 8, 6, START.z - 16, 16, 1, 16]])]));
  g.s = 4; g.x = START.x - 8; g.z = START.z;
  let ev = move(g, 0); assert.ok(ev.ok); assert.equal(g.y, 0, 'pasa por debajo');
  const h = newGame(mini([box('mesa', 999, [[START.x - 8, 6, START.z - 16, 16, 1, 16]])]));
  h.s = 8; h.x = START.x - 8; h.z = START.z;
  ev = move(h, 0); assert.ok(ev.ok); assert.equal(h.y, 7, 'se sube');
});

ok('lo que estaba encima de algo comido se cae', () => {
  const g = newGame(mini([box('libro', 1, [[START.x + 1, 0, START.z - 3, 1, 1, 1]]), box('taza', 2, [[START.x + 1, 1, START.z - 3, 1, 1, 1]], { loose: true })]));
  g.z = START.z - 3;
  let ev = move(g, 1);
  assert.ok(ev.ok); assert.equal(ev.eaten.length, 1);
  assert.equal(ev.fell.length, 0, 'la taza es más grande que el cubo: espera encima');
  ev = move(g, 1);
  assert.equal(ev.fell.length, 1); assert.equal(g.objs[1].parts[0][1], 0);
});

ok('bajo la terraza no se puede crecer: queda aplazado', () => {
  const g = newGame(L);
  g.x = 64; g.z = 20; g.y = 0; g.s = 2; g.mass = 1e6;
  const ev = move(g, 1);
  assert.ok(ev.ok, 'se mueve bajo la terraza');
  assert.equal(g.s, 2); assert.ok(g.deferred);
  assert.equal(DECK.top, 4);
});

ok('crece al doble y se alinea', () => {
  const g = newGame(mini([box('x', 1, [[START.x + 1, 0, START.z, 1, 1, 1]], { value: 100 })]));
  const ev = move(g, 1);
  assert.ok(ev.grew.length > 0); assert.equal(g.x % g.s, 0); assert.equal(g.z % g.s, 0);
  assert.ok(cm(g) >= 10);
});

ok('todo lo comestible se alcanza en su tamaño o en los dos siguientes', () => {
  const u = unreachable(L);
  assert.equal(u.length, 0, u.map((o) => `${o.t}@${o.box.slice(0, 3)}`).join(' '));
});

ok('no hay trampas: de todo lugar al que se llega se vuelve al comienzo, en cada tamaño', () => {
  for (const s of [1, 2, 4, 8, 16, 32]) { const t = reach(L, s).traps; assert.equal(t.length, 0, `lado ${s}: ${t.slice(0, 6).join(' ')}`); }
});

// ---------- modo ritmo ----------
const ritmo = (objs) => newGame(mini(objs), { ritmo: true });
ok('ritmo: con impulso se sube más que el propio lado, y se gasta', () => {
  const g = ritmo([box('muro', 999, [[START.x + 1, 0, START.z, 1, 2, 1]])]);
  let ev = move(g, 1, { beat: true }); assert.equal(ev.ok, false, 'sin impulso no sube 2');
  g.imp = 2;
  ev = move(g, 1, { beat: true }); assert.ok(ev.ok); assert.equal(g.y, 2); assert.equal(ev.climb, 2); assert.equal(g.imp, 0.25);
});
ok('ritmo: el impulso no atraviesa un techo (bajo la terraza no se sube a ella)', () => {
  const lv = makeLevel(), g = newGame(lv, { ritmo: true });
  g.s = 2; g.x = 60; g.z = 20; g.y = 0; g.imp = 4;
  for (let i = 0; i < 12; i++) { move(g, 2, { beat: true }); g.imp = 4; assert.equal(g.y, 0, `paso ${i}: subió a ${g.y}`); }
});
ok('ritmo: antes de tiempo baja 1, mantenida ¼, desde detenido nada; la racha cuenta los a tiempo', () => {
  const g = ritmo([]); g.imp = 3;
  move(g, 0, { beat: true }); move(g, 0, { beat: true }); assert.equal(g.streak, 2); assert.equal(g.imp, 3.5);
  move(g, 1, { beat: 'held' }); assert.equal(g.imp, 3.25); assert.equal(g.streak, 0);
  move(g, 1, { beat: 'start' }); assert.equal(g.imp, 3.25);
  move(g, 1, { beat: false }); assert.equal(g.imp, 2.25);
  assert.equal(g.bestStreak, 2);
});
ok('ritmo: bajar carga impulso (hasta 2 por paso)', () => {
  const g = ritmo([box('caja', 999, [[START.x - 4, 0, START.z, 5, 4, 1]])]);
  g.y = 4;
  const ev = move(g, 1, { beat: 'gravity' }); assert.ok(ev.ok); assert.equal(g.y, 0); assert.equal(g.imp, 2);
});
ok('ritmo: con impulso y a tiempo se salta un hueco; sin impulso se cae', () => {
  const plat = () => [box('a', 999, [[START.x - 2, 0, START.z, 3, 2, 1]]), box('b', 999, [[START.x + 2, 0, START.z, 3, 2, 1]]), box('m', 1, [[START.x + 1, 2, START.z, 1, 1, 1]])];
  const g = ritmo(plat()); g.y = 2; g.imp = 1;
  const ev = move(g, 1, { beat: true }); assert.equal(ev.jump, 1); assert.equal(g.x, START.x + 2); assert.equal(g.y, 2);
  assert.equal(ev.eaten.length, 1, 'lo que está en el hueco a la altura del vuelo se barre');
  const h = ritmo(plat()); h.y = 2;
  const ev2 = move(h, 1, { beat: true }); assert.equal(ev2.jump, undefined); assert.equal(h.y, 0);
});
ok('ritmo: el impulso multiplica los puntos', () => {
  const a = ritmo([box('x', 1, [[START.x + 1, 0, START.z, 1, 1, 1]], { value: 10 })]); a.imp = 4;
  move(a, 1, { beat: true }); assert.equal(a.score, 300);
});
ok('ritmo: cada pulso quieto gasta 1, y la partida se rehace igual', () => {
  const g = ritmo([box('x', 1, [[START.x + 2, 0, START.z, 1, 1, 1]], { value: 10 })]); g.imp = 2;
  move(g, 1, { beat: true }); rest(g); move(g, 1, { beat: true });
  assert.equal(g.imp, 2.25 - 1 + 0.25 + 0.5);
  const h = ritmo([box('x', 1, [[START.x + 2, 0, START.z, 1, 1, 1]], { value: 10 })]); h.imp = 2;
  replay(h, g.moves); assert.equal(h.score, g.score); assert.equal(h.imp, g.imp);
});

ok('hay relojes repartidos', () => {
  const clocks = L.objs.filter((o) => o.time);
  assert.ok(clocks.length >= 6, `hay ${clocks.length}`);
});

const count = {};
for (const o of L.objs) count[o.size] = (count[o.size] || 0) + 1;
console.log('objetos por tamaño', count, 'total', L.objs.length, 'tipos', Object.keys(TYPES).length);

const g = newGame(L);
const t0 = Date.now();
const reached = botRun(g, 1300);
console.log('el bot (pasos para cada lado)', reached, 'puntos', g.score, 'masa', Math.round(g.mass), `${Math.round(cm(g))} cm`, 'comidos', g.eaten, `${Date.now() - t0} ms`);
ok('el bot llega a lado 8 en 1300 pasos', () => assert.ok(reached[8] > 0));

console.log(`${n} pruebas`);
