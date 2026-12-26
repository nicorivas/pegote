// El movimiento del cubo en la grilla, a toques. Puro: sin three.js ni DOM (lo prueban las pruebas).
//
// Cada movimiento es un toque de tecla: un toque mueve una celda, y mantener la tecla no repite (lo
// pidió Nico el 14-dic: «cada movimiento debe ser un toque de tecla. esto lo hace más rítmico, tiene
// un mejor feeling, y da más sentido a la grilla»). Los toques que llegan mientras se mueve quedan en
// cola (hasta `cola`) y se hacen en orden, sin parar entre medio:
//   - hacia el mismo lado: sigue y acelera (`acel`) hasta `vmax`;
//   - de lado: dobla en el centro sin parar, a `curva` × la velocidad de arranque (si viene más
//     rápido, frena tarde con `freno` lo justo);
//   - la contraria, o de lado donde no se puede doblar: para en el centro y sale de nuevo.
// Sin otro toque en cola, frena tarde con `freno` y para justo en el centro (llega a ¾ de la velocidad
// de arranque y para en seco). De quieto sale con un empujón (`arranque`).
// El cubo siempre va de un centro de celda al de al lado: (cx, cz) es la celda de la que sale, dir la
// dirección (o -1 si está quieto) y u cuánto lleva del tramo (0 a 1).
// Chocar contra algo lo deja quieto `aturde` × la velocidad del golpe.
// Los obstáculos se pasan con un tramo propio que dura lo que dura, pase lo que pase con las teclas,
// y después sigue con poca velocidad:
//   - medio escalón o una reja de 0,5: se encarama (`encaramar` s; el cubo blando avanza el frente
//     por encima, lo apoya y trae la cola, como una oruga, sin darse vuelta);
//   - un escalón o una reja de hasta `escalon`: trepa (`trepar` s; se estira, gira la cabeza por
//     encima y queda de cabeza del otro lado).
// Al salir de un borde cae con gravedad; si el toque siguiente sigue hacia el mismo lado, avanza en
// el aire mientras cae; si no, al llegar al centro deja de avanzar y cae derecho. Contra algo más alto
// choca y queda en el centro.
// Con espacio salta, pero solo a tiempo (pedido de Nico el 14-dic: «el salto debería depender de si
// se apreta exactamente en el momento en que está en el centro del cuadrado… si salto en el peak es
// más rápido la primera vez, la segunda vez salto dos, la tercera puedo saltar tres horizontales»; y
// después de probarlo: «no debería saltar más si se apreta más, sólo si se apreta justo en el
// momento»). El momento justo es cuando la base pasa o llega a un centro (`proximoCentro` dice cuál y
// cuánto falta). Espacio a menos de `ventana` s de ese momento, antes o después, salta; si no, falla:
// no salta, corta la racha y ningún espacio vale hasta que pase el momento siguiente (así apretar
// muchas veces no sirve). Los saltos seguidos (cada uno a menos de `racha` s del aterrizaje del
// anterior) van más lejos: el primero, una celda en `salto1` s; el segundo, dos en `salto2`; el
// tercero y los que siguen, tres en `salto3`. El salto es un arco con gravedad `gsalto` que tiene que
// pasar por encima de todo lo que hay entre medio, con el ancho del cubo (si no, salta menos o no
// salta), y aterriza en un centro: ahí sigue con la cola de toques o con otro salto. Avanza parejo:
// pasa zanjas y llega arriba de un escalón a dos celdas, pero nada que esté pegado adelante.
// El parque de plataformas (pedido de Nico el 14-dic: «agrega plataforma que se muevan, elementos que
// hagan daño y se muevan, y todo lo que se te ocurra típico de plataformers»; las cosas viven en
// cosas.js): el piso puede cambiar mientras el cubo está encima, y la física lo sigue.
//   - Una plataforma quieta lleva al cubo que la pisa: mientras viaja, el cubo va encima (su grilla
//     se corre con ella, ox y oz) y los toques esperan en la cola hasta que para.
//   - Si el piso sube o baja de a poco (un ascensor), el cubo va con él; si se va de golpe (una
//     plataforma que partió, una baldosa que cayó), cae. Al salir de una celda que se va, alcanza a
//     salir (el piso de atrás no se vuelve a mirar); al entrar a una que se fue, cae.
//   - La lava quema: vuelve a la última bandera que pisó. Hielo: no acelera, no frena ni dobla; sigue
//     hasta que algo lo para. Cinta: si no hay toques, lo lleva a su paso. Resorte: lo lanza tres
//     celdas adelante (o menos, si no pasa).
//   - Lo que golpea (pinchos, sierras, aplastadores, bichos) lo empuja una celda lejos del golpe y lo
//     deja `inmune` un rato. Cayendo encima de un bicho, lo aplasta.
// El rebote (pedido de Nico el 15-dic, «arma el rebote en el parque»: que el estado de la gelatina
// decida lo que se puede hacer). En la estación del rebote (o en todo el mapa, con `rebote`), el largo
// del salto no lo da la racha: lo da cuánto se aplastó la gelatina. Al aterrizar se aplasta y rebota;
// cada fondo de un aplastón (cuando deja de aplastarse y empieza a estirarse) es un momento justo, y
// espacio a menos de `ventana` s de un fondo rebota: dos celdas si se aplastó al menos `hondo2`, tres
// si al menos `hondo3`, una si menos. Caer de alto aplasta más: una caída da tres celdas al tiro. Si
// se pasa el fondo, el siguiente es más chico. Chocar contra un muro la aplasta de lado: espacio en el
// fondo de ese aplastón rebota hacia atrás (el aplastón de lado cuenta × `muro`). Lo que se aplasta
// lo mide el cubo blando (blando.js, lectura), que la página deja en b.gel después de cada paso: lo
// que se ve es lo que cuenta. Sin cubo blando (el animado) no hay rebote. En el aire de estos saltos,
// la gelatina se suelta al bajar (blando.js, bodyContext), para que el aplastón crezca con la caída.
// Cada paso devuelve eventos (salir, doblar, subir, caer, aterrizar, chocar, parar, centro, saltar,
// fallar, cruje, bandera, resorte, golpe, aplastar, quemar, reaparecer, aplaston, fondo).
import { LAVA, QUEMA } from './cosas.js';

export const PARAMS = {
  arranque: 4,     // celdas/s con que sale de quieto
  acel: 20,        // celdas/s² con que acelera mientras el toque siguiente va hacia el mismo lado
  vmax: 5.5,       // celdas/s
  freno: 30,       // celdas/s² con que frena al final, para parar en el centro o doblar
  cola: 2,         // cuántos toques guarda por adelantado (los que sobran se pierden)
  curva: 1.2,      // a qué velocidad dobla sin parar (× la de arranque); 0 = para en el centro y sale
  aturde: 0.04,    // s quieto después de chocar, por cada celda/s del golpe
  subir: 0.55,     // con qué velocidad sigue después de trepar (por la de arranque)
  trepar: 0.9,     // s que tarda en trepar un escalón (o pasar una reja de 1)
  encaramar: 0.6,  // s que tarda en encaramarse a medio escalón (o pasar una reja de 0,5)
  gravedad: 38,    // celdas/s²
  escalon: 1,      // lo más alto que se sube de un paso (en celdas)
  rehace: 0.15,    // s después de aterrizar en que todavía no trepa: para en el centro y trepa después
  ventana: 0.06,   // salto: a cuántos s del momento en que pasa por un centro vale el espacio
  salto1: 0.26,    // s que dura el primer salto (una celda)
  salto2: 0.4,     // el segundo seguido (dos celdas)
  salto3: 0.5,     // el tercero seguido y los que siguen (tres celdas)
  racha: 0.8,      // s después de aterrizar en que el salto siguiente sigue la racha
  gsalto: 32,      // celdas/s²: la gravedad del arco del salto (más = más bajo)
  resorte: 0.8,    // s que dura el salto de un resorte (tres celdas, alto)
  empuje: 0.3,     // s que dura el empujón de un golpe (una celda hacia atrás)
  inmune: 1,       // s después de un golpe en que nada más lo golpea
  renace: 0.9,     // s desde que cae a la lava hasta que vuelve a la última bandera
  rebote: 0,       // 1: el salto sale del rebote en todo el mapa (0: solo en la estación del rebote)
  hondo2: 0.08,    // rebote: cuánto tiene que aplastarse la gelatina (de su largo) para saltar dos celdas
  hondo3: 0.115,   // y para tres (tras un salto de 1 se aplasta ~0,10; de 2, ~0,13; de 3, ~0,16; al caer
                   // de 1 o más, 0,31 o más)
  muro: 2.5,       // el aplastón contra un muro cuenta × esto (de lado es más firme: se aplasta menos)
};
const BAJA = 5;     // celdas/s: si el piso baja más rápido que esto, cae (si no, va con él)
const SUBE = 0.5;   // si el piso sube más que esto de una vez, es algo que entró en la celda (no lo sube)
const HONDO = 0.04; // rebote: un fondo menos hondo que esto no es un momento (ya casi no rebota)
const DURA = 0.7;   // rebote: s después de aterrizar o chocar en que sus fondos todavía cuentan
// el rebote: cuánto después de aterrizar (de un salto o de una caída) o de chocar se espera el fondo
// del aplastón (para que el brillo del piso suba antes; el momento de verdad es el fondo que mide el
// cubo blando)
export const FONDO = { salto: 0.03, caida: 0.09, muro: 0.065 };
export const SALTO = 4;   // la tecla de saltar, para step (las direcciones son 0 a 3)

export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // norte, este, sur, oeste

export function createBody(map, x, z) {
  const mundo = map.mundo ? map.mundo() : null;
  if (map.ahora) map.ahora(0, mundo);
  const h = map.height(x, z);
  // cola: los toques que esperan (direcciones); want: la tecla del paso anterior (para ver los toques
  // en step); pause: lo que le queda aturdido. t: el reloj del cuerpo; centroT: cuándo pasó o llegó
  // por última vez a un centro; mira: hacia dónde salta quieto; salto: el salto en el aire (o null);
  // pide: un salto pedido para el próximo centro; racha: saltos seguidos; finSalto: cuándo aterrizó
  // el último; bloqueo: hasta cuándo no vale el espacio (después de fallar).
  // El parque: mundo (lo que hizo en él: cosas.js); sobre: la plataforma que lo lleva (o null) y ox,
  // oz cuánto se corrió desde que se subió; arrastre: la velocidad de la cinta que lo lleva (o 0);
  // resorte: la celda del resorte que ya lo lanzó en el lugar (no lo vuelve a lanzar hasta que salga);
  // golpes, caidas: las cuentas; inmune: hasta cuándo nada lo golpea; muerto: hasta cuándo se quema
  // (o null); inicio: adónde vuelve si no pisó ninguna bandera
  return { cx: x, cz: z, dir: -1, u: 0, v: 0, h0: h, h1: h, y: h, vy: 0, air: false, cool: 0, want: -1, pause: 0, cola: [], climb: false, climbId: 0, kind: null, fence: 0, suelo: Infinity,
    t: 0, centroT: -Infinity, mira: 2, salto: null, pide: null, racha: 0, finSalto: -Infinity, bloqueo: -Infinity,
    mundo, sobre: null, ox: 0, oz: 0, arrastre: 0, resorte: null, golpes: 0, caidas: 0, inmune: -Infinity, muerto: null, inicio: [x, z],
    // el rebote: gel, lo que mide el cubo blando (lo deja la página después de cada paso); aplaston, el
    // aplastón que sigue (tras aterrizar o chocar); pideRebote, un espacio que espera el fondo siguiente
    gel: null, aplaston: null, pideRebote: null };
}

// un toque hacia d: a la cola (si cabe)
export function pedir(b, d, P = PARAMS) {
  if (b.cola.length < Math.max(1, P.cola)) b.cola.push(d);
}

// la posición en el mundo: centro de la base (x, y, z) y la velocidad horizontal (vx, vz)
export function pose(b) {
  const [dx, dz] = b.dir >= 0 ? DIRS[b.dir] : [0, 0];
  return { x: b.cx + 0.5 + dx * b.u + b.ox, y: b.y, z: b.cz + 0.5 + dz * b.u + b.oz, vx: dx * b.v, vz: dz * b.v, vy: b.air || b.salto ? b.vy : 0 };
}

// ---------- el piso que cambia (el parque de plataformas) ----------
// el alto de la celda (x, z) para el cuerpo: en una plataforma que viaja, su celda es la plataforma
// (la grilla del cuerpo va corrida con ella) y las demás, las del mapa que tiene más cerca
function alto(map, b, x, z) {
  if (b.sobre && (b.ox || b.oz)) return x === b.sobre.cx && z === b.sobre.cz ? b.sobre.alto : map.height(x + Math.round(b.ox), z + Math.round(b.oz));
  return map.height(x, z);
}
// ¿va en una plataforma que está viajando? (entonces no sale ni salta: espera que pare)
const enMarcha = (b, map) => !!b.sobre && !map.plataforma(b.sobre.k).quieta;
// la plataforma lo lleva: su grilla se corre con ella; al parar en una parada, la grilla del cuerpo
// vuelve a calzar con la del mapa. Si se subió mientras viajaba (le cayó encima un poco corrido), se
// acomoda a su centro en `ACOMODA` s
const ACOMODA = 0.12;
function subirse(b, pl, k, x, z) {
  b.sobre = { k, cx: x, cz: z, x0: x, z0: z, alto: pl.alto, rx: x - pl.x, rz: z - pl.z, t0: b.t };
}
function llevar(b, map) {
  if (!b.sobre) return;
  const s = b.sobre, pl = map.plataforma(s.k);
  if (pl.quieta && (pl.x !== s.x0 || pl.z !== s.z0)) {
    const ix = Math.round(pl.x - s.x0), iz = Math.round(pl.z - s.z0);
    b.cx += ix; b.cz += iz; s.cx += ix; s.cz += iz; s.x0 = pl.x; s.z0 = pl.z;
  }
  const e = Math.max(0, 1 - (b.t - s.t0) / ACOMODA);
  b.ox = pl.x - s.x0 + s.rx * e; b.oz = pl.z - s.z0 + s.rz * e;
}
function bajarse(b) { b.sobre = null; b.ox = b.oz = 0; }
// la celda que pisa (en el suelo): la suya, o la de adelante si ya pasó la mitad
function pieDe(b) {
  if (b.air || b.salto || b.climb) return null;
  if (b.dir < 0 || b.u < 0.5) return [b.cx, b.cz];
  const [dx, dz] = DIRS[b.dir];
  return [b.cx + dx, b.cz + dz];
}

// el próximo momento justo: la celda a cuyo centro va a llegar y en cuántos s (null si no va a
// ninguno: quieto o cayendo)
export function proximoCentro(b) {
  if (b.salto) { const [dx, dz] = DIRS[b.dir], k = b.salto.n - b.salto.paso; return { cx: b.cx + dx * k, cz: b.cz + dz * k, t: Math.max(0, b.salto.T - b.salto.t) }; }
  if (b.dir < 0 || b.air) return null;
  const [dx, dz] = DIRS[b.dir];
  return { cx: b.cx + dx, cz: b.cz + dz, t: (1 - b.u) / Math.max(b.v, 0.1) };
}

// ¿se puede entrar a la celda vecina, y cómo? Devuelve su altura (h), la reja del borde (F) y si hay
// que encaramarse ('oruga') o trepar ('voltereta'); null si no se puede. Desde el suelo pasa lo que
// mida hasta `escalon` (las rejas van entre celdas a la misma altura); en el aire, nada más alto que
// el cuerpo.
const MEDIO = 0.5;
function enter(map, b, d, P) {
  const [dx, dz] = DIRS[d], x = b.cx + dx, z = b.cz + dz;
  if (!map.inside(x, z)) return null;
  const h = map.height(x, z), F = map.fence ? map.fence(b.cx, b.cz, d) : 0;
  if (b.air) {
    // en el aire sigue cayendo mientras avanza: tiene que ir por encima de la celda cuando su centro
    // llegue al borde (y por encima de la reja hasta que la cola la pase); si no, choca con la pared.
    // Una celda que no es más alta que la que tiene abajo la pasa siempre: si aterriza antes, sigue
    // andando (antes chocaba en el aire, porque la caída calculada pasaba bajo el piso)
    if (F <= 0 && h <= map.height(b.cx, b.cz) + 0.001) return { h, F: 0, kind: null };
    const yAt = (uu) => { const t = Math.max(0, uu - b.u) / Math.max(b.v, 0.1); return b.y + b.vy * t - 0.5 * P.gravedad * t * t; };
    const ok = yAt(0.5) >= h - 0.05 && (F <= 0 || yAt(0.92) >= Math.max(h, map.height(b.cx, b.cz)) + F);
    return ok ? { h, F: 0, kind: null } : null;
  }
  const rise = h - b.h0;
  if (F > 0 && Math.abs(rise) > 0.001) return null;
  const over = Math.max(rise, F);
  if (over <= 0.001) return { h, F: 0, kind: null };
  if (over <= MEDIO + 0.001) return { h, F, kind: 'oruga' };
  if (over <= P.escalon + 0.001) return { h, F, kind: 'voltereta' };
  return null;
}

// ¿puede doblar hacia d en el centro al que va?
function doblaEn(map, b, d, P) {
  const [dx, dz] = DIRS[b.dir];
  return enter(map, { ...b, cx: b.cx + dx, cz: b.cz + dz, h0: b.h1, air: false }, d, P) !== null;
}

const ease = (t) => t * t * (3 - 2 * t);

const legTime = (b, P) => (b.kind === 'oruga' ? P.encaramar : P.trepar);
function startLeg(b, d, c, ev, P) {
  if (b.sobre) bajarse(b);   // (sale de una plataforma quieta: las grillas calzan)
  b.dir = d; b.u = 0; b.h1 = c.h; b.mira = d; b.arrastre = 0;
  if (c.kind && !b.air) {
    b.climb = true; b.climbId++; b.kind = c.kind; b.fence = c.F; b.v = 1 / legTime(b, P);
    ev.push({ t: 'subir', alto: Math.max(c.h - b.h0, c.F), kind: c.kind, reja: c.F });
  }
}

// ---------- el salto ----------
const MITAD = 0.42;   // medio ancho del cubo (mide 0,84)
const FT = 0.035;     // media reja de grosor
// el arco de un salto de n celdas hacia d que dura T s, desde u0 del tramo: ¿pasa por encima de todo
// lo que hay entre medio (celdas y rejas, con el ancho del cubo)? Devuelve la velocidad vertical de
// salida, o null
function vuelo(map, b, d, n, T, u0, P) {
  const [dx, dz] = DIRS[d], hs = [];
  for (let i = 0; i <= n; i++) {
    const x = b.cx + dx * i, z = b.cz + dz * i;
    if (!map.inside(x, z)) return null;
    hs.push(i === 0 ? b.y : map.height(x, z));
  }
  // (a la lava apunta a la altura de donde sale: si al llegar pasa una plataforma, le cae encima; si
  // no, sigue cayendo)
  const h0 = b.y, h1 = hs[n] < QUEMA ? h0 : hs[n], vy0 = (h1 - h0) / T + 0.5 * P.gsalto * T;
  for (let j = 1; j < 48; j++) {
    const t = (T * j) / 48, p = u0 + (n - u0) * (j / 48), y = h0 + vy0 * t - 0.5 * P.gsalto * t * t;
    for (let i = Math.max(0, Math.floor(p - MITAD + 0.5)); i <= Math.min(n, Math.floor(p + MITAD + 0.5)); i++) if (y < hs[i] - 1e-3) return null;
    // las rejas entre la celda i y la i+1 (en el borde i + 0,5)
    for (let i = 0; i < n; i++) {
      if (Math.abs(p - (i + 0.5)) > MITAD + FT) continue;
      const F = map.fence ? map.fence(b.cx + dx * i, b.cz + dz * i, d) : 0;
      if (F > 0 && y < Math.max(hs[i], hs[i + 1]) + F - 1e-3) return null;
    }
  }
  return vy0;
}
// empieza un salto hacia d (dt: a cuánto del momento justo fue el espacio); si el largo que le toca
// no pasa, prueba más corto, y si ninguno pasa (algo pegado adelante), choca
// (con el rebote, el largo lo da el aplastón: largo, y hondo es cuánto se aplastó; fuera del rebote, la
// racha)
function empezarSalto(b, map, d, dt, ev, P, largo = 0, hondo) {
  const libre = reboteAqui(b, map, P);
  const vivo = b.racha > 0 && b.t - b.finSalto <= P.racha, racha = libre ? (hondo === undefined ? 1 : b.racha + 1) : vivo ? b.racha + 1 : 1;
  const u0 = d === b.dir ? b.u : 0;   // sigue desde donde va (o desde el centro, si cambia de dirección)
  const dur = [P.salto1, P.salto2, P.salto3];
  for (let n = libre ? largo || 1 : Math.min(3, racha); n >= 1; n--) {
    const T = dur[n - 1], vy0 = vuelo(map, b, d, n, T, u0, P);
    if (vy0 === null) continue;
    if (b.sobre) bajarse(b);
    b.salto = { n, T, t: 0, u0, h0: b.y, vy0, paso: 0, libre };
    b.dir = d; b.mira = d; b.u = u0; b.v = (n - u0) / T; b.vy = vy0; b.racha = racha; b.arrastre = 0; b.aplaston = null;
    ev.push({ t: 'saltar', n, racha, dir: d, dt, hondo });
    return true;
  }
  b.racha = 0;
  if (!b.cool) { ev.push({ t: 'chocar', dir: d, v: 1 }); b.cool = 0.2; }
  return false;
}
// un resorte lo lanza hacia d: tres celdas, alto (o menos, si no pasa; si nada pasa, salta en el lugar
// y no lo vuelve a lanzar hasta que salga de la celda)
function lanzar(b, map, d, ev, P) {
  for (let n = 3; n >= 0; n--) {
    const vy0 = vuelo(map, b, d, n, P.resorte, 0, P);
    if (vy0 === null) continue;
    if (b.sobre) bajarse(b);
    b.salto = { n, T: P.resorte, t: 0, u0: 0, h0: b.y, vy0, paso: 0, resorte: true };
    b.dir = d; b.u = 0; b.v = n / P.resorte; b.vy = vy0; b.racha = 0; b.pide = null; b.arrastre = 0;
    b.resorte = n === 0 ? `${b.cx},${b.cz}` : null;
    ev.push({ t: 'resorte', n, cx: b.cx, cz: b.cz });
    return true;
  }
  return false;
}
// espacio: vale si está a menos de `ventana` s de un momento justo. Antes: salta en ese centro (o al
// aterrizar, si está en el aire); después: salta desde donde va. Si no, falla (dt: cuánto antes, < 0,
// o después del momento más cercano): no salta, corta la racha y bloquea el espacio hasta que pase el
// momento siguiente
export function saltar(b, map, P = PARAMS, ev = []) {
  if (b.muerto === null && reboteAqui(b, map, P) && (b.aplaston || b.salto || b.air)) return saltarRebote(b, map, P, ev);
  if (b.pide || b.pause > 0 || b.t < b.bloqueo || b.muerto !== null) return ev;
  // en una plataforma que viaja no hay momento justo (no pasa por centros)
  if (enMarcha(b, map)) { b.racha = 0; ev.push({ t: 'fallar', dt: Infinity }); return ev; }
  const pc = b.air ? null : proximoCentro(b), falta = pc ? pc.t : Infinity, paso = b.t - b.centroT;
  if (falta <= P.ventana) { b.pide = { dt: -falta }; return ev; }
  const quieto = b.dir < 0 && !b.air;
  if (paso <= P.ventana && !b.salto && !b.climb && !b.air && (quieto || b.u < 0.5)) {
    empezarSalto(b, map, quieto ? b.mira : b.dir, paso, ev, P);
    return ev;
  }
  b.racha = 0;
  if (pc) b.bloqueo = b.t + pc.t + P.ventana;
  ev.push({ t: 'fallar', dt: falta < paso ? -falta : paso });
  return ev;
}
// ---------- el rebote ----------
// ¿el salto sale del rebote acá? (hace falta el cubo blando: b.gel)
export function reboteAqui(b, map, P = PARAMS) {
  return !!b.gel && (P.rebote >= 0.5 || (!!map.rebote && map.rebote(b.cx, b.cz)));
}
// espacio con un aplastón en curso (o en el aire, antes de aterrizar): si un fondo pasó hace menos de
// `ventana`, rebota ya; si no, espera el fondo siguiente (y ahí se ve si llegó a tiempo)
function saltarRebote(b, map, P, ev) {
  if (b.pideRebote || b.t < b.bloqueo || b.climb) return ev;
  if (enMarcha(b, map)) { fallarRebote(b, ev, P, Infinity); return ev; }   // (en una plataforma que viaja, no)
  const a = b.aplaston;
  if (a && !a.usado && b.t - a.fondoT <= P.ventana) { rebotar(b, map, ev, P, b.t - a.fondoT); return ev; }
  b.pideRebote = { t: b.t, antes: a ? a.fondoT : -Infinity };
  return ev;
}
// rebota desde el fondo del aplastón: del suelo, hacia donde va (o hacia donde mira, quieto); de un
// muro, hacia atrás
function rebotar(b, map, ev, P, dt) {
  const a = b.aplaston, k = a.hondo, n = k >= P.hondo3 ? 3 : k >= P.hondo2 ? 2 : 1;
  a.usado = true;
  if (a.tipo === 'muro') { b.pause = 0; b.cola.length = 0; }
  const d = a.tipo === 'muro' ? a.d : b.dir >= 0 ? b.dir : b.mira;
  empezarSalto(b, map, d, dt, ev, P, n, k);
}
function fallarRebote(b, ev, P, dt) {
  b.racha = 0; b.bloqueo = b.t + P.ventana;
  ev.push({ t: 'fallar', dt });
}
// después de cada paso: empieza un aplastón al aterrizar o al chocar con velocidad, y mira en b.gel si
// llegó a un fondo. El largo se sigue siempre: la gelatina suelta toca el suelo un poco antes que la
// grilla, y a veces llega al fondo justo antes de que la grilla aterrice (ese fondo cuenta)
function seguirAplaston(b, map, ev, P) {
  const g = b.gel, lg = b.largo || (b.largo = { vPrev: null, t: -Infinity, c: 0 });
  let fondoAhora = false;
  if (g) {
    const c = 1 - g.largo, vc = -g.vlargo;
    if (lg.vPrev !== null && lg.vPrev > 0 && vc <= 0) { lg.t = b.t; lg.c = c; fondoAhora = true; }
    lg.vPrev = vc;
  }
  const reb = reboteAqui(b, map, P);
  for (let i = 0, n0 = ev.length; i < n0; i++) {
    const e = ev[i];
    if (e.t === 'aterrizar' && reb && !b.air) {
      b.aplaston = { tipo: 'suelo', t0: b.t, fondoT: -Infinity, hondo: 0, usado: true };
      ev.push({ t: 'aplaston', tipo: 'suelo', cx: b.cx, cz: b.cz, at: b.t + (e.salto ? FONDO.salto : FONDO.caida) });
      if (b.t - lg.t <= 0.03 && !fondoAhora) fondo(b, map, ev, P, lg.t, lg.c);   // llegó al fondo recién, antes que la grilla
    } else if (e.t === 'chocar' && reb && !b.air && !b.salto && !b.climb && e.v >= 0.75 * P.arranque) {
      b.aplaston = { tipo: 'muro', d: (e.dir + 2) % 4, eje: e.dir % 2 ? 0 : 1, t0: b.t, fondoT: -Infinity, hondo: 0, vPrev: null, usado: true };
      ev.push({ t: 'aplaston', tipo: 'muro', cx: b.cx, cz: b.cz, at: b.t + FONDO.muro });
    } else if (['caer', 'subir', 'golpe', 'quemar', 'reaparecer', 'resorte'].includes(e.t)) b.aplaston = null;
  }
  const a = b.aplaston;
  if (a && g) {
    if (a.tipo === 'suelo') { if (fondoAhora) fondo(b, map, ev, P, b.t, lg.c); }
    else {
      const c = 1 - g.ancho[a.eje], vc = -g.vancho[a.eje];
      if (a.vPrev !== null && a.vPrev > 0 && vc <= 0) fondo(b, map, ev, P, b.t, c * P.muro);
      a.vPrev = vc;
    }
    if (b.aplaston === a && b.t - a.t0 > DURA) b.aplaston = null;
  }
  // un espacio que esperaba un fondo que no llegó (se calmó, o se fue de la estación)
  const pr = b.pideRebote;
  if (pr && !b.aplaston && !b.salto && !b.air && b.t - pr.t > 0.25) { b.pideRebote = null; fallarRebote(b, ev, P, pr.t - pr.antes); }
}
// un fondo del aplastón (en el instante t, con lo que se aplastó): es un momento justo, y resuelve el
// espacio que lo esperaba
function fondo(b, map, ev, P, t, hondo) {
  const a = b.aplaston;
  if (hondo < HONDO * (a.tipo === 'muro' ? P.muro : 1)) return;
  a.fondoT = t; a.hondo = hondo; a.usado = false;
  ev.push({ t: 'fondo', tipo: a.tipo, hondo, cx: b.cx, cz: b.cz, at: t });
  const pr = b.pideRebote;
  if (!pr) return;
  b.pideRebote = null;
  if (Math.abs(t - pr.t) <= P.ventana && !enMarcha(b, map)) rebotar(b, map, ev, P, pr.t - t);
  else fallarRebote(b, ev, P, pr.t - pr.antes < t - pr.t ? pr.t - pr.antes : pr.t - t);
}
function alCentro(b, map, ev, P) {
  const vc = P.curva * P.arranque;
  if (!b.air) { b.centroT = b.t - b.u / Math.max(b.v, 0.1); ev.push({ t: 'centro', cx: b.cx, cz: b.cz, at: b.centroT }); }
  // llegó a una plataforma que ya partió: va encima, y los toques esperan a que pare
  if (enMarcha(b, map)) { b.pide = null; return false; }
  const d = b.dir, sig = b.cola.length ? b.cola[0] : -1;
  const su = !b.air && map.suelo ? map.suelo(b.cx, b.cz) : null;
  // el resorte lo lanza hacia donde iba
  if (su && su.resorte && b.resorte !== `${b.cx},${b.cz}` && lanzar(b, map, d, ev, P)) return true;
  if (b.pide && !b.air) {
    // salta hacia el toque siguiente si lo hay (y no es la contraria), si no, derecho
    const hacia = sig >= 0 && sig !== (d + 2) % 4 ? sig : d, dt = b.pide.dt;
    b.pide = null;
    if (empezarSalto(b, map, hacia, dt, ev, P)) { if (hacia === sig) b.cola.shift(); return true; }
  }
  // en el hielo no dobla ni para: sigue derecho hasta que algo lo detenga (los toques esperan)
  if (su && su.hielo) {
    const c = enter(map, b, d, P);
    if (c !== null && !c.kind) { startLeg(b, d, c, ev, P); return true; }
    if (b.v > P.arranque * 0.5) { ev.push({ t: 'chocar', dir: d, v: b.v }); b.pause = Math.max(b.pause, P.aturde * b.v); }
    return false;
  }
  // la cinta lo lleva, a su paso, si no hay otro toque
  if (su && su.cinta !== undefined && sig < 0) {
    const c = enter(map, b, su.cinta, P);
    if (c !== null && !c.kind) {
      if (su.cinta !== d) ev.push({ t: 'doblar', dir: su.cinta });
      startLeg(b, su.cinta, c, ev, P); b.v = su.v; b.arrastre = su.v; return true;
    }
  }
  const sigue = sig === d, dobla = !b.air && sig >= 0 && vc > 0 && sig !== d && sig !== (d + 2) % 4;
  if (sigue || dobla) {
    const c = enter(map, b, sig, P);
    // recién caído no trepa: para acá, se rehace y trepa después (con el mismo toque). Si no, el
    // cubo blando empieza a trepar todavía aplastado por el golpe y da un tirón
    if (c !== null && c.kind && b.suelo < P.rehace) b.pause = Math.max(b.pause, P.rehace - b.suelo);
    else if (c !== null) {
      b.cola.shift();
      if (dobla) { b.v = Math.min(b.v, vc); ev.push({ t: 'doblar', dir: sig }); }
      startLeg(b, sig, c, ev, P); return true;
    } else if (sigue) {
      // hacia el mismo lado y no se puede: choca (y el toque se pierde). Cuesta: queda aturdido
      // un rato que crece con la velocidad del golpe
      b.cola.shift(); ev.push({ t: 'chocar', dir: d, v: b.v });
      if (!b.air) b.pause = Math.max(b.pause, P.aturde * b.v);
    }
  }
  return false;
}
function parar(b, ev) {
  ev.push({ t: 'parar', v: b.v });
  b.dir = -1; b.u = 0; b.v = 0; b.h1 = b.h0;
}
// en el aire de un salto: avanza por el arco y aterriza en el centro de la última celda
function volar(b, map, dt, ev, P) {
  const s = b.salto, [dx, dz] = DIRS[b.dir];
  s.t = Math.min(s.T, s.t + dt);
  const p = s.u0 + ((s.n - s.u0) * s.t) / s.T;
  b.v = (s.n - s.u0) / s.T;
  while (s.paso + 1 < s.n && p >= s.paso + 1) { s.paso++; b.cx += dx; b.cz += dz; }
  b.u = p - s.paso;
  b.y = s.h0 + s.vy0 * s.t - 0.5 * P.gsalto * s.t * s.t; b.vy = s.vy0 - P.gsalto * s.t;
  b.h0 = map.height(b.cx, b.cz); b.h1 = map.height(b.cx + dx, b.cz + dz);
  if (s.t < s.T) return;
  if (s.n > 0) { b.cx += dx; b.cz += dz; }
  b.u = 0; b.salto = null;
  const piso = map.height(b.cx, b.cz);
  if (piso < b.y - 0.05) {
    // donde iba a caer ya no hay nada (la plataforma partió, la baldosa se cayó): sigue cayendo
    b.air = true; b.dir = -1; b.v = 0; b.h0 = b.h1 = piso; b.pide = null;
    ev.push({ t: 'caer', alto: b.y - piso });
    return;
  }
  b.y = b.h0 = b.h1 = piso;
  ev.push({ t: 'aterrizar', v: -b.vy, salto: s.n });
  b.vy = 0; b.suelo = 0;
  if (s.empujon) { b.pause = Math.max(b.pause, 0.15); parar(b, ev); return; }
  if (!s.resorte) b.finSalto = b.t;
  b.v = Math.max(b.v, P.arranque);   // si sigue andando, sale con el empujón de siempre
  if (!alCentro(b, map, ev, P)) parar(b, ev);
}

// ---------- lo que golpea y la lava ----------
// un golpe (de: { tipo, x, z }, de dónde vino): lo cuenta, lo deja inmune un rato y lo empuja una
// celda lejos del golpe, con un saltito (o en el lugar, si atrás no hay adónde: un muro, lava). En el
// aire, trepando o en una plataforma que viaja, solo lo cuenta
function golpe(b, map, de, ev, P) {
  b.golpes++; b.inmune = b.t + P.inmune;
  b.cola.length = 0; b.pide = null; b.racha = 0; b.arrastre = 0; b.pideRebote = null;
  ev.push({ t: 'golpe', tipo: de.tipo });
  if (b.climb || b.air || b.salto || enMarcha(b, map)) return;
  const p = pose(b), ddx = p.x - de.x, ddz = p.z - de.z;
  let d = Math.abs(ddx) >= Math.abs(ddz) ? (ddx >= 0 ? 1 : 3) : (ddz >= 0 ? 2 : 0);
  if (Math.hypot(ddx, ddz) < 0.1) d = ((b.dir >= 0 ? b.dir : b.mira) + 2) % 4;
  // el tramo, visto hacia d: si iba al revés, da la vuelta donde está; si iba de lado, al centro más cercano
  if (b.dir >= 0 && b.dir !== d) {
    const [dx, dz] = DIRS[b.dir];
    if (d === (b.dir + 2) % 4) { b.cx += dx; b.cz += dz; b.u = 1 - b.u; }
    else { if (b.u >= 0.5) { b.cx += dx; b.cz += dz; } b.u = 0; }
  }
  if (b.dir < 0) b.u = 0;
  if (b.sobre) bajarse(b);
  b.dir = d;
  const [dx, dz] = DIRS[d];
  for (const n of [1, 0]) {
    if (n && map.height(b.cx + dx, b.cz + dz) < QUEMA) continue;   // no lo tira a la lava
    const vy0 = vuelo(map, b, d, n, P.empuje, b.u, P);
    if (vy0 === null) continue;
    b.salto = { n, T: P.empuje, t: 0, u0: b.u, h0: b.y, vy0, paso: 0, empujon: true };
    b.v = (n - b.u) / P.empuje; b.vy = vy0;
    return;
  }
  parar(b, ev);
}
// cayó a la lava: se hunde y, al rato, vuelve a la última bandera que pisó
function quemar(b, ev, P) {
  b.muerto = b.t + P.renace; b.caidas++;
  b.cola.length = 0; b.pide = null; b.salto = null; b.climb = false; b.kind = null; b.arrastre = 0; b.racha = 0; b.pideRebote = null;
  if (b.sobre) bajarse(b);
  b.air = true; b.vy = Math.min(0, b.vy);
  ev.push({ t: 'quemar' });
}
function reaparecer(b, map, ev) {
  const [x, z] = (b.mundo && b.mundo.bandera) || b.inicio;
  Object.assign(b, { cx: x, cz: z, dir: -1, u: 0, v: 0, vy: 0, air: false, salto: null, climb: false, kind: null, fence: 0, pide: null, racha: 0,
    cola: [], pause: 0, muerto: null, arrastre: 0, resorte: null, inmune: b.t + 0.5, suelo: Infinity, aplaston: null, pideRebote: null });
  bajarse(b);
  b.y = b.h0 = b.h1 = map.height(x, z);
  ev.push({ t: 'reaparecer', cx: x, cz: z });
}
// después de moverse: lo que pisa (baldosas que se caen, banderas, subirse a una plataforma quieta),
// la lava y lo que lo golpea
function entorno(b, map, ev, P) {
  if (b.y < QUEMA && !b.climb) { quemar(b, ev, P); return; }
  const pie = enMarcha(b, map) ? null : pieDe(b);
  if (pie) {
    map.pisar(pie[0], pie[1], b.mundo, b.t, ev);
    // (se sube quieto encima o entrando, pasada la mitad; no al salir de una)
    if (!b.sobre && (b.dir < 0 || b.u >= 0.5)) {
      const k = map.plataformaEn(pie[0], pie[1]);
      if (k >= 0) subirse(b, map.plataforma(k), k, pie[0], pie[1]);
    }
    if (b.resorte && b.resorte !== `${pie[0]},${pie[1]}`) b.resorte = null;
  }
  const p = pose(b), caja = { x0: p.x - 0.3, x1: p.x + 0.3, y0: b.y, y1: b.y + 0.9, z0: p.z - 0.3, z1: p.z + 0.3 };
  const g = map.peligro(caja, !!b.salto || (b.air && b.vy < 0));
  if (g && g.aplastar !== undefined) { b.mundo.aplastados[g.aplastar] = b.t + 4; ev.push({ t: 'aplastar', k: g.aplastar }); }
  else if (g && b.t >= b.inmune) golpe(b, map, g, ev, P);
}

// un paso de simulación. want: la tecla apretada (o -1; SALTO es espacio); cada vez que cambia a una
// dirección es un toque (la página llama a pedir() y saltar() con cada tecla que baja y pasa -1; las
// pruebas y las herramientas pasan la tecla)
export function step(b, map, want, dt, P = PARAMS) {
  const ev = [];
  b.t += dt;
  if (map.ahora) map.ahora(b.t, b.mundo);   // el mundo, en este instante
  b.cool = Math.max(0, b.cool - dt);
  b.pause = Math.max(0, b.pause - dt);
  b.suelo += dt;   // s desde que aterrizó
  if (b.muerto !== null) {
    // en la lava: se hunde sin moverse de lado y, al rato, vuelve (las teclas no cuentan)
    b.want = want;
    if (b.t >= b.muerto) reaparecer(b, map, ev);
    else { b.vy -= P.gravedad * dt; b.y = Math.max(LAVA, b.y + b.vy * dt); if (b.y <= LAVA) b.vy = 0; }
    return ev;
  }
  llevar(b, map);
  if (want === SALTO) { if (b.want !== SALTO) saltar(b, map, P, ev); }
  else if (want >= 0 && want !== b.want) pedir(b, want, P);
  b.want = want;
  const vmin = P.arranque * 0.75, vc = P.curva * P.arranque;
  if (b.dir < 0 && !b.air) {
    // quieto: va con el piso si sube o baja de a poco (un ascensor); si se va de golpe, cae
    // (si algo entró en la celda, como un aplastador, el piso sigue siendo el suyo: lo que golpea lo saca)
    const h = alto(map, b, b.cx, b.cz);
    b.h0 = b.h1 = h > b.y + SUBE ? b.y : h;
    if (h < b.y - BAJA * dt) { b.air = true; b.vy = 0; b.pide = null; if (b.sobre) bajarse(b); ev.push({ t: 'caer', alto: b.y - h }); }
    else if (h <= b.y + SUBE) b.y = h;
  }
  if (b.dir < 0 && !b.air && !enMarcha(b, map)) {
    while (b.cola.length && b.pause <= 0) {
      const d = b.cola.shift(), c = enter(map, b, d, P);
      if (c !== null) { b.v = P.arranque; startLeg(b, d, c, ev, P); ev.push({ t: 'salir', dir: d }); break; }
      if (!b.cool) { ev.push({ t: 'chocar', dir: d, v: 1.5 }); b.cool = 0.2; }
    }
    // quieto en una cinta: lo lleva
    const su = b.dir < 0 && b.pause <= 0 && map.suelo ? map.suelo(b.cx, b.cz) : null;
    if (su && su.cinta !== undefined) {
      const c = enter(map, b, su.cinta, P);
      if (c !== null && !c.kind) { startLeg(b, su.cinta, c, ev, P); b.v = su.v; b.arrastre = su.v; ev.push({ t: 'salir', dir: su.cinta }); }
    }
  }
  if (b.salto) volar(b, map, dt, ev, P);
  else if (b.dir >= 0) {
    let a = 0;
    if (!b.air && !b.climb) {
      const sig = b.cola.length ? b.cola[0] : -1;   // el toque siguiente
      const [dx, dz] = DIRS[b.dir], hielo = map.suelo && map.suelo(b.cx, b.cz)?.hielo && map.suelo(b.cx + dx, b.cz + dz)?.hielo;
      if (hielo) a = 0;   // en el hielo no acelera ni frena
      else if (b.arrastre && sig < 0) { a = 0; b.v = b.arrastre; }   // la cinta lo lleva a su paso
      else if (sig === b.dir && !b.pide) a = Math.min(P.acel, (P.vmax - b.v) / dt);
      else if (!b.pide) {
        // doblar sin parar (si se puede) o parar en el centro: sigue y frena tarde, con `freno`, lo
        // justo para llegar a la velocidad de doblar o a la de parar
        const dobla = sig >= 0 && vc > 0 && sig !== (b.dir + 2) % 4 && doblaEn(map, b, sig, P);
        const vf = dobla ? vc : vmin, rem = Math.max(1e-6, 1 - b.u), ex = b.v * b.v - vf * vf;
        if (ex > 0 && rem <= ex / (2 * P.freno) + b.v * dt) a = -ex / (2 * rem);
        else if (!dobla && b.v < vmin) a = Math.min((vmin - b.v) / dt, P.acel);   // no se arrastra (recién trepó)
      }
      // (con un salto pedido no frena: salta en el centro con lo que trae)
    }
    if (b.climb) b.v = 1 / legTime(b, P);   // trepando: el tramo dura lo que dura
    else b.v = Math.max(0, b.v + a * dt);
    // contra una cinta anda lento (lo que le queda a la salida, después de lo que lo lleva la cinta)
    const cs = !b.air && !b.climb && map.suelo ? map.suelo(b.cx, b.cz) : null;
    if (cs && cs.cinta === (b.dir + 2) % 4) b.v = Math.min(b.v, Math.max(1, P.arranque - cs.v));
    b.u += b.v * dt;
    // la altura en el tramo: al trepar, sube en el medio (cuando la cabeza llega arriba). Andando, el
    // piso de adelante puede cambiar (una plataforma que parte, una baldosa que cae, un ascensor):
    // pasada la mitad va con él, y si se fue, cae; antes de la mitad, si se alzó, rebota
    if (!b.air) {
      if (b.climb) b.y = b.h0 + (b.h1 - b.h0) * ease(Math.min(1, Math.max(0, (b.u - 0.25) / 0.5)));
      else {
        const [dx, dz] = DIRS[b.dir];
        b.h1 = alto(map, b, b.cx + dx, b.cz + dz);
        if (b.u >= 0.5) {
          if (b.h1 < b.y - BAJA * dt) { b.air = true; b.vy = 0; b.pide = null; ev.push({ t: 'caer', alto: b.y - b.h1 }); }
          else if (b.h1 <= b.y + SUBE) b.y = b.h1;
        } else if (b.h1 > b.h0 + SUBE) {
          // se alzó algo adelante (un aplastador que bajó, un ascensor que subió): vuelve a su celda
          ev.push({ t: 'chocar', dir: b.dir, v: b.v });
          b.cx += dx; b.cz += dz; b.dir = (b.dir + 2) % 4; b.u = 1 - b.u; b.h1 = b.h0;
          b.cola.length = 0; b.pide = null; b.arrastre = 0; b.v = Math.min(b.v, P.arranque);
        } else b.y = b.h0;
      }
    }
    while (b.dir >= 0 && !b.salto && b.u >= 1) {
      // llegó al centro de la celda siguiente
      const [dx, dz] = DIRS[b.dir];
      b.cx += dx; b.cz += dz; b.u -= 1; b.h0 = b.h1;
      if (!b.air && b.h0 <= b.y + SUBE) b.y = b.h0;
      if (b.climb) { b.climb = false; b.kind = null; b.fence = 0; b.u = 0; b.v = P.arranque * P.subir; }
      if (alCentro(b, map, ev, P)) continue;
      // para en el centro (en el aire: deja de avanzar y cae derecho)
      parar(b, ev);
    }
  }
  // en el aire: gravedad hasta el piso que queda bajo el centro (que también puede cambiar)
  if (b.air) {
    b.h0 = alto(map, b, b.cx, b.cz);
    if (b.dir >= 0) { const [dx, dz] = DIRS[b.dir]; b.h1 = alto(map, b, b.cx + dx, b.cz + dz); }
    b.vy -= P.gravedad * dt; b.y += b.vy * dt;
    const floor = b.dir >= 0 && b.u >= 0.5 ? b.h1 : b.h0;
    if (b.y <= floor) { ev.push({ t: 'aterrizar', v: -b.vy }); b.y = floor; b.vy = 0; b.air = false; b.suelo = 0; }
  }
  if (map.ahora) entorno(b, map, ev, P);
  seguirAplaston(b, map, ev, P);
  return ev;
}
