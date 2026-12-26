// El jardín, el primer nivel. Se genera con una semilla fija: el mapa es siempre el mismo,
// porque el orden óptimo solo se puede descubrir en un mapa que no cambia.
// Puro: sin three.js ni DOM, así que lo importan el juego, las pruebas y el bot.
//
// El mundo es una grilla de vóxeles de 5 cm (W × Y × H). Cada objeto ocupa una o más cajas
// (sus partes): una taza es una caja; una mesa es la cubierta y cuatro patas, y por debajo se
// pasa. La casa y las rejas quedan fuera de la grilla: el borde del mundo es el borde de la
// grilla, que mide un múltiplo de 32, así que el cubo más grande cabe en todas partes.

export const CELL_CM = 5;
export const W = 192, H = 192, Y = 64;    // 9,6 m × 9,6 m, y 3,2 m de alto
export const START = { x: 96, z: 160 };
export const TIME = 180;
export const TIERS = [1, 2, 4, 8, 16, 32];
export const EAT = 1.25;                  // el cubo se come lo que mide (por su lado mayor) hasta 1,25 veces su lado
export const tierFor = (dim) => TIERS.find((s) => dim <= s * EAT) ?? 999;

export const FAMS = { comida: 'Comida', juguetes: 'Juguetes', jardin: 'Jardín', casa: 'Casa', bichos: 'Bichos' };

// los objetos sueltos: n nombre · d medidas [ancho, alto, fondo] en vóxeles · fam familia ·
// f factor de valor (valor = volumen · f) · time segundos que regala
const T = (n, d, fam, f = 1, time = 0) => ({ n, d, fam, f, time });
export const TYPES = {
  // ~5 cm
  moneda: T('moneda', [1, 1, 1], 'casa', 1.5), boton: T('botón', [1, 1, 1], 'casa', 1), anillo: T('anillo de oro', [1, 1, 1], 'casa', 8),
  tapa: T('tapa de bebida', [1, 1, 1], 'casa', .8), bolita: T('bolita', [1, 1, 1], 'juguetes', 1.2), dado: T('dado', [1, 1, 1], 'juguetes', 1),
  chinita: T('chinita', [1, 1, 1], 'bichos', 1.2), caracol: T('caracol', [1, 1, 1], 'bichos', 1.2),
  bellota: T('bellota', [1, 1, 1], 'jardin', 1), hoja: T('hoja seca', [1, 1, 1], 'jardin', .6), piedrita: T('piedrita', [1, 1, 1], 'jardin', .8),
  frutilla: T('frutilla', [1, 1, 1], 'comida', 1.3), uva: T('uva', [1, 1, 1], 'comida', 1),
  reloj: T('reloj de pulsera', [1, 1, 1], null, 1, 10),
  // ~10 cm
  taza: T('taza', [2, 2, 2], 'casa'), vaso: T('vaso', [2, 2, 2], 'casa'), salero: T('salero', [1, 2, 1], 'casa', 2),
  manzana: T('manzana', [2, 2, 2], 'comida'), tomate: T('tomate', [2, 2, 2], 'comida'), pan: T('marraqueta', [2, 1, 2], 'comida', 1.5),
  zanahoria: T('zanahoria', [1, 2, 1], 'comida', 2),
  pato: T('pato de goma', [2, 2, 2], 'juguetes'), autito: T('autito', [2, 1, 1], 'juguetes', 3), tenis: T('pelota de tenis', [2, 2, 2], 'juguetes'),
  cactus: T('cactus', [2, 2, 2], 'jardin'), rana: T('rana', [2, 1, 2], 'bichos', 2),
  despertador: T('despertador', [2, 2, 1], null, 1, 10),
  // ~20 cm
  plato: T('plato', [5, 1, 5], 'casa', 1.4), tetera: T('tetera', [4, 4, 3], 'casa'), florero: T('florero', [2, 5, 2], 'casa', 1.5),
  libro: T('libro', [4, 1, 3], 'casa', 1.5), radio: T('radio', [5, 3, 2], 'casa'), chala: T('chala', [5, 1, 2], 'casa', 1.5), tarro: T('tarro de pintura', [3, 3, 3], 'casa'),
  hueso: T('hueso', [3, 1, 1], 'casa', 2),
  lechuga: T('lechuga', [3, 2, 3], 'comida'), empanada: T('empanada', [3, 1, 2], 'comida', 2), pina: T('piña', [3, 5, 3], 'comida'), fuente: T('fuente de fruta', [5, 2, 5], 'comida', 1.2),
  pelota: T('pelota de fútbol', [4, 4, 4], 'juguetes'), robot: T('robot de juguete', [3, 4, 2], 'juguetes', 1.4), palita: T('palita', [5, 1, 2], 'juguetes', 1.5), baldecito: T('baldecito', [3, 3, 3], 'juguetes'),
  flor: T('flor', [1, 4, 1], 'jardin', 2), macetita: T('macetita', [3, 4, 3], 'jardin'),
  temporizador: T('reloj de cocina', [3, 3, 3], null, 1, 12),
  // ~40 cm
  regadera: T('regadera', [8, 6, 3], 'jardin'), balde: T('balde', [6, 6, 6], 'jardin'), maceta: T('maceta', [6, 8, 6], 'jardin'), gnomo: T('gnomo', [4, 7, 4], 'jardin', 1.2),
  bolsa: T('saco de tierra', [10, 3, 6], 'jardin'),
  zapallo: T('zapallo', [7, 5, 7], 'comida'), sandia: T('sandía', [6, 5, 5], 'comida'), botella: T('botella de vino', [2, 6, 2], 'casa', 2),
  zapatilla: T('zapatilla', [6, 2, 3], 'casa', 1.3), cajon: T('cajón de fruta', [8, 4, 8], 'casa', .8), herramientas: T('caja de herramientas', [9, 4, 4], 'casa'),
  libros: T('pila de libros', [6, 3, 5], 'casa'),
  gato: T('gato', [10, 6, 4], 'bichos', 1.4), camion: T('camión de juguete', [8, 4, 4], 'juguetes', 1.2), dinosaurio: T('dinosaurio', [7, 5, 3], 'juguetes', 1.3),
  playa: T('pelota de playa', [8, 8, 8], 'juguetes', .6),
  relojpared: T('reloj de pared', [6, 6, 1], null, 1, 12),
  // ~80 cm
  perro: T('perro', [16, 9, 6], 'bichos', 1.3), triciclo: T('triciclo', [14, 12, 9], 'juguetes'), piscina: T('piscina inflable', [20, 5, 20], 'juguetes', .7),
  arbusto: T('arbusto', [16, 14, 16], 'jardin', .8), cortadora: T('cortadora de pasto', [12, 16, 10], 'jardin'), macetero: T('macetero', [12, 16, 12], 'jardin'),
  parrilla: T('parrilla', [12, 20, 12], 'casa'), bicicleta: T('bicicleta', [20, 12, 5], 'juguetes'), carretilla: T('carretilla', [18, 10, 10], 'jardin'),
  tambor: T('tambor', [12, 8, 12], 'casa', .7),
};
// los muebles y el terreno: se arman con partes (ver abajo)
export const FURNITURE = {
  silla: { n: 'silla', fam: 'casa', f: 1 }, mesa: { n: 'mesa', fam: 'casa', f: 1 }, banca: { n: 'banca', fam: 'casa', f: 1 },
  casita: { n: 'casa del perro', fam: 'casa', f: 1 }, arenero: { n: 'arenero', fam: 'juguetes', f: .6 }, jardinera: { n: 'jardinera', fam: 'jardin', f: .8 },
  arbol: { n: 'árbol', fam: 'jardin', f: 1.5 }, piedra: { n: 'piedra del camino', fam: 'jardin', f: .5 },
  terraza: { n: 'terraza', fam: null, f: 0, fixed: true }, meson: { n: 'mesón', fam: null, f: 0, fixed: true }, galpon: { n: 'galpón', fam: null, f: 0, fixed: true }, repisa: { n: 'repisa', fam: null, f: 0, fixed: true },
};
export const nameOf = (t) => (TYPES[t] || FURNITURE[t]).n;

// mulberry32: azar con semilla
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// el suelo, por celda
export const GROUND = { pasto: 0, tierra: 1, arena: 2, piso: 3, sombra: 4, maicillo: 5 };

export const DECK = { x: 32, z: 0, w: 128, d: 48, top: 4 };     // la terraza: tablas en y = 3, se pasa por debajo con 3 de alto
export const SHED = { x: 144, z: 64, w: 48, d: 48, wall: 40 };  // el galpón: los muros quedan justo fuera de su interior alineado

export function makeLevel(seed = 11) {
  const R = rng(seed);
  const vox = new Int16Array(W * H * Y).fill(-1);
  const ground = new Uint8Array(W * H);
  const objs = [];
  const I = (x, y, z) => (y * H + z) * W + x;
  const rint = (a, b) => a + Math.floor(R() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(R() * arr.length)];

  function free([x, y, z, w, h, d]) {
    if (x < 0 || z < 0 || y < 0 || x + w > W || z + d > H || y + h > Y) return false;
    for (let j = y; j < y + h; j++) for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) if (vox[I(i, j, k)] >= 0) return false;
    return true;
  }
  const fill = ([x, y, z, w, h, d], id) => { for (let j = y; j < y + h; j++) for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) vox[I(i, j, k)] = id; };
  const bbox = (parts) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const [x, y, z, w, h, d] of parts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], x + w); b[4] = Math.max(b[4], y + h); b[5] = Math.max(b[5], z + d); }
    return b;
  };
  // lo más alto ocupado bajo `below` en la huella, + 1 (0 si no hay nada: el suelo)
  function support(x, z, w, d, below = Y) {
    let top = 0;
    for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) for (let j = Math.min(below, Y) - 1; j >= top; j--) if (vox[I(i, j, k)] >= 0) { top = j + 1; break; }
    return top;
  }

  // la casilla del comienzo queda libre
  const onStart = ([x, y, z, w, h, d]) => y === 0 && x <= START.x && x + w > START.x && z <= START.z && z + d > START.z;
  function addParts(t, parts, extra = {}) {
    for (const p of parts) if (!free(p) || onStart(p)) return null;
    const ty = TYPES[t] || FURNITURE[t];
    const b = bbox(parts), dims = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    const dim = Math.max(...dims);
    let vol = 0; for (const p of parts) vol += p[3] * p[4] * p[5];
    const id = objs.length;
    const o = { id, t, parts, box: b, dim, size: ty.fixed ? 999 : tierFor(dim), fam: ty.fam, value: vol * ty.f, time: ty.time || 0, ...extra };
    for (const p of parts) fill(p, id);
    objs.push(o);
    return o;
  }
  // un objeto suelto: rot 0..3 (1 y 3 cambian ancho por fondo); y por defecto: donde se apoya
  function put(t, x, z, { rot = rint(0, 3), y = null, below = Y } = {}) {
    const [w0, h, d0] = TYPES[t].d;
    const [w, d] = rot % 2 ? [d0, w0] : [w0, d0];
    const yy = y ?? support(x, z, w, d, below);
    return addParts(t, [[x, yy, z, w, h, d]], { loose: true, rot, v: rint(0, 2) });
  }
  // ¿un cubo de lado `side`, alineado, alcanza algo en (x..x+w, y, z..z+d)? Imita landing() de sim.js:
  // lo que quede pegado a un macetero o a un muro, donde ningún cubo alineado lo toca, no se pone
  function reachableAt(x, y, z, w, d, tier) {
    for (const side of [tier, tier * 2]) {
      for (let bz = Math.floor(z / side) * side; bz < z + d; bz += side) for (let bx = Math.floor(x / side) * side; bx < x + w; bx += side) {
        if (bx + side > W || bz + side > H) continue;
        let h = 0, ok = true;
        const top = Math.min(y + side, Y);
        for (let k = bz; k < bz + side; k++) for (let i = bx; i < bx + side; i++) for (let j = top - 1; j >= h; j--) {
          const id = vox[I(i, j, k)];
          if (id >= 0 && objs[id].size > side) { h = j + 1; break; }
        }
        if (h > y || h + side > Y) continue;
        for (let j = h; j < h + side && ok; j++) for (let k = bz; k < bz + side && ok; k++) for (let i = bx; i < bx + side && ok; i++) {
          const id = vox[I(i, j, k)];
          if (id >= 0 && objs[id].size > side) ok = false;
        }
        if (ok) return true;
      }
    }
    return false;
  }
  // n objetos en un rectángulo, en lugares libres que se apoyen justo a la altura `at`
  function scatter(t, n, [x0, z0, x1, z1], { at = 0, below = Y, tries = 60, avoid = [] } = {}) {
    let k = 0;
    for (let i = 0; i < n * tries && k < n; i++) {
      const rot = rint(0, 3), [w0, , d0] = TYPES[t].d, [w, d] = rot % 2 ? [d0, w0] : [w0, d0];
      const x = rint(x0, x1 - w), z = rint(z0, z1 - d);
      if (avoid.some(([a, b, c, e]) => x < c && x + w > a && z < e && z + d > b)) continue;
      if (support(x, z, w, d, below) !== at) continue;
      if (!reachableAt(x, at, z, w, d, tierFor(Math.max(...TYPES[t].d)))) continue;
      if (put(t, x, z, { rot, y: at, below })) k++;
    }
    return k;
  }
  const paint = (x0, z0, x1, z1, g) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) ground[z * W + x] = g; };

  // ---------- la terraza, al norte, pegada a la casa ----------
  {
    const { x, z, w, d, top } = DECK, y = top - 1, parts = [[x, y, z, w, 1, d]];
    // el zócalo, con huecos de 2 por donde se cuela lo chico
    const gapsS = [56, 120, 150], gapW = 34;
    for (let i = x; i < x + w; i++) if (!gapsS.some((g) => i >= g && i < g + 2)) parts.push([i, 0, z + d - 1, 1, y, 1]);
    for (let k = z; k < z + d - 1; k++) { if (k < gapW || k >= gapW + 2) parts.push([x, 0, k, 1, y, 1]); parts.push([x + w - 1, 0, k, 1, y, 1]); }
    // los pilares y unas soleras en el suelo
    for (let i = x + 12; i < x + w - 4; i += 18) for (const k of [10, 26]) parts.push([i, 0, k, 2, y, 2]);
    for (const i of [x + 40, x + 88]) parts.push([i, 0, z + 4, 1, 1, 36]);
    // la escalera al pasto: tres peldaños de 1, al medio
    parts.push([88, 0, 48, 16, 3, 2], [88, 0, 50, 16, 2, 2], [88, 0, 52, 16, 1, 2]);
    addParts('terraza', parts, { deck: true });
    paint(x, z, x + w, z + d, GROUND.sombra);
  }

  // ---------- el galpón, al este ----------
  {
    const { x, z, w, d, wall } = SHED, parts = [];
    parts.push([x - 1, 0, z - 1, w + 1, wall, 1]);                         // muro norte
    parts.push([x - 1, 0, z + d, w + 1, wall, 1]);                         // muro sur
    parts.push([x - 1, 0, z, 1, wall, 16], [x - 1, 0, z + 32, 1, wall, 16], [x - 1, 33, z + 16, 1, wall - 33, 16]);   // muro oeste con la puerta
    addParts('galpon', parts, { shed: true });
    paint(x, z, x + w, z + d, GROUND.piso);
    // la repisa contra el muro norte: una tabla a 80 cm, en ménsulas; se sube desde el tambor
    const sp = [[x, 15, z, 48, 1, 8]];
    for (const i of [x + 2, x + 22, x + 44]) sp.push([i, 11, z, 2, 4, 3]);
    addParts('repisa', sp);
    // el mesón contra el muro sur, también a 80 cm
    addParts('meson', [[x + 26, 15, z + 38, 22, 1, 10], [x + 26, 0, z + 38, 2, 15, 2], [x + 46, 0, z + 38, 2, 15, 2], [x + 26, 0, z + 46, 2, 15, 2], [x + 46, 0, z + 46, 2, 15, 2]]);
  }

  // ---------- muebles de la terraza ----------
  const deckY = DECK.top;
  function mesa(x, z, y0, w = 24, d = 16, h = 15) {
    return addParts('mesa', [[x, y0 + h - 1, z, w, 1, d], [x, y0, z, 2, h - 1, 2], [x + w - 2, y0, z, 2, h - 1, 2], [x, y0, z + d - 2, 2, h - 1, 2], [x + w - 2, y0, z + d - 2, 2, h - 1, 2]]);
  }
  // asiento de 8×8 alineado; el respaldo, en la fila de afuera
  function silla(x, z, y0, back) {
    const zb = back === 'n' ? z - 1 : z + 8;
    return addParts('silla', [[x, y0 + 7, z, 8, 1, 8], [x, y0, z, 1, 7, 1], [x + 7, y0, z, 1, 7, 1], [x, y0, z + 7, 1, 7, 1], [x + 7, y0, z + 7, 1, 7, 1],
      [x, y0, zb, 1, 17, 1], [x + 7, y0, zb, 1, 17, 1], [x + 1, y0 + 9, zb, 6, 7, 1]], { back });
  }
  function banca(x, z, y0) {
    return addParts('banca', [[x, y0 + 7, z, 30, 1, 8], [x, y0, z, 2, 7, 8], [x + 28, y0, z, 2, 7, 8], [x, y0 + 8, z, 30, 7, 1]]);
  }
  mesa(80, 16, deckY);
  silla(80, 8, deckY, 'n'); silla(96, 8, deckY, 'n'); silla(80, 32, deckY, 's'); silla(96, 32, deckY, 's');
  banca(40, 2, deckY);
  put('parrilla', 140, 6, { rot: 0 });
  put('cajon', 112, 32, { rot: 0 });
  for (const [x, z] of [[34, 36], [148, 34], [64, 2], [124, 2]]) put(pick(['macetero', 'maceta']), x, z, { rot: rint(0, 3) });
  // la mesa puesta
  {
    const ty = deckY + 15;
    put('fuente', 90, 22, { y: ty, rot: 0 });
    for (const [x, z] of [[82, 17], [98, 17], [82, 26], [98, 26]]) put('plato', x, z, { y: ty, rot: 0 });
    put('temporizador', 101, 22, { y: ty });
    put('tetera', 86, 23, { y: ty, rot: 1 });
    put('botella', 95, 22, { y: ty });
    for (const [x, z] of [[87, 18], [93, 29], [87, 29], [102, 29]]) put(pick(['taza', 'vaso']), x, z, { y: ty });
    put('salero', 92, 18, { y: ty }); put('pan', 96, 18, { y: ty }); put('florero', 81, 22, { y: ty });
    for (const [x, z] of [[84, 20], [100, 20]]) put('uva', x, z, { y: ty });
    put('libros', 81, 34, { y: deckY + 8, rot: 0 });   // en una silla
  }
  scatter('moneda', 2, [40, 4, 156, 44], { at: deckY }); scatter('tapa', 3, [40, 4, 156, 44], { at: deckY });
  scatter('chala', 2, [40, 30, 150, 46], { at: deckY }); scatter('libro', 1, [40, 10, 70, 30], { at: deckY });
  scatter('empanada', 2, [110, 10, 150, 46], { at: deckY });

  // ---------- bajo la terraza: lo que se cayó entre las tablas ----------
  const under = [DECK.x + 1, DECK.z, DECK.x + DECK.w - 1, DECK.z + DECK.d - 1];
  scatter('anillo', 1, [130, 4, 158, 20], { at: 0, below: 3 });
  scatter('reloj', 1, [34, 4, 60, 20], { at: 0, below: 3 });
  for (const [t, n] of [['moneda', 8], ['boton', 5], ['bolita', 5], ['dado', 2], ['tapa', 4], ['caracol', 3], ['autito', 1], ['tenis', 1], ['piedrita', 4]]) scatter(t, n, under, { at: 0, below: 3 });

  // ---------- el huerto: tres jardineras de 30 cm de alto, con pasillos de 8; se sube desde el saco ----------
  function jardinera(x, z, w = 8, d = 40) {
    paint(x, z, x + w, z + d, GROUND.tierra);
    return addParts('jardinera', [[x, 0, z, w, 6, d]]);
  }
  paint(4, 64, 60, 124, GROUND.maicillo);
  for (const x of [8, 24, 40]) {
    jardinera(x, 72);
    for (let z = 74; z < 110; z += 4) {
      const t = x === 8 ? pick(['lechuga', 'lechuga', 'zanahoria']) : x === 24 ? pick(['zanahoria', 'frutilla', 'frutilla', 'lechuga']) : pick(['tomate', 'frutilla', 'lechuga']);
      const [w0, , d0] = TYPES[t].d;
      put(t, x + 1 + rint(0, 6 - w0), z + rint(0, Math.max(0, 3 - d0)), { y: 6, rot: 0 });
    }
  }
  for (const x of [8, 24, 40]) put('bolsa', x, 113, { rot: 0 });
  put('regadera', 33, 60, { rot: 0 }); put('balde', 52, 100, { rot: 0 });
  put('gnomo', 18, 66, { rot: 2 }); put('zapallo', 50, 64, { rot: 0 }); put('carretilla', 4, 44, { rot: 0 });
  scatter('caracol', 6, [4, 64, 60, 124]); scatter('chinita', 5, [4, 64, 60, 124]);

  // ---------- el arenero ----------
  {
    const x = 16, z = 136;
    paint(x, z, x + 32, z + 32, GROUND.arena);
    addParts('arenero', [[x, 0, z, 32, 2, 1], [x, 0, z + 31, 32, 2, 1], [x, 0, z + 1, 1, 2, 30], [x + 31, 0, z + 1, 1, 2, 30]]);
    const inside = [x + 2, z + 2, x + 30, z + 30];   // lejos del borde: lo alcanza el cubo de 10 cm
    for (const [t, n] of [['baldecito', 2], ['palita', 2], ['autito', 3], ['dinosaurio', 1], ['camion', 1], ['pato', 1], ['bolita', 4], ['dado', 2], ['tenis', 1], ['robot', 1]]) scatter(t, n, inside);
    scatter('reloj', 1, inside);
  }

  // ---------- la casa del perro: la puerta deja entrar hasta un cubo de 20 cm ----------
  {
    const x = 128, z = 132;
    addParts('casita', [[x, 0, z, 16, 14, 1], [x, 0, z + 1, 1, 14, 15], [x + 15, 0, z + 1, 1, 14, 15], [x + 1, 0, z + 15, 3, 14, 1], [x + 12, 0, z + 15, 3, 14, 1],
      [x + 4, 8, z + 15, 8, 6, 1], [x, 14, z, 16, 2, 16]], { v: 0 });
    for (const [t, x, z] of [['hueso', 133, 138], ['despertador', 136, 136], ['tenis', 138, 142], ['moneda', 131, 144]]) put(t, x, z, { rot: 0, below: 14 });
    put('perro', 112, 150, { rot: 0 });
    put('balde', 146, 150, { rot: 0 });
  }

  // ---------- los árboles ----------
  for (const [x, z] of [[64, 120], [168, 152]]) addParts('arbol', [[x, 0, z, 8, 40, 8]], { tree: true });

  // ---------- el camino de piedras, de la escalera al sur y al galpón ----------
  paint(0, 184, W, H, GROUND.tierra);
  for (let z = 58; z < 160; z += 9) addParts('piedra', [[93 + rint(-1, 1), 0, z, 6, 1, 6]]);
  for (let x = 106; x < 140; x += 9) addParts('piedra', [[x, 0, 86 + rint(-1, 1), 6, 1, 6]]);

  // ---------- el galpón por dentro ----------
  {
    const { x, z } = SHED;
    put('tambor', x + 4, z + 9, { rot: 0 });
    put('cortadora', x + 30, z + 14, { rot: 0 }); put('bicicleta', x + 2, z + 42, { rot: 0 });   // contra el muro sur: en medio dejaba un rincón sin salida put('bolsa', x + 14, z + 36, { rot: 1 });
    put('herramientas', x + 30, z + 39, { y: 16, rot: 0 }); put('radio', x + 41, z + 40, { y: 16, rot: 0 }); put('libro', x + 40, z + 44, { y: 16, rot: 0 });
    for (const sx of [x + 1, x + 6, x + 11, x + 25, x + 30, x + 35, x + 41]) put(pick(['tarro', 'tarro', 'macetita', 'florero', 'robot']), sx, z + 2, { y: 16 });
    put('relojpared', x + 16, z, { y: 16, rot: 0 });
    for (const [t, n] of [['tapa', 3], ['moneda', 2], ['piedrita', 3], ['boton', 2]]) scatter(t, n, [x, z + 8, x + 48, z + 48]);
  }

  // ---------- el pasto ----------
  const lawn = [2, 56, 190, 184], avoid = [[SHED.x - 17, SHED.z - 17, W, SHED.z + SHED.d + 17], [14, 134, 50, 170]];   // el galpón y el arenero
  for (const [t, n] of [['playa', 1], ['pelota', 2], ['triciclo', 1], ['piscina', 1], ['camion', 1], ['dinosaurio', 1], ['gato', 1], ['zapatilla', 2], ['sandia', 1], ['gnomo', 1],
    ['arbusto', 4], ['macetero', 2], ['maceta', 3], ['balde', 1], ['regadera', 1], ['cajon', 2]]) scatter(t, n, lawn, { avoid });
  for (const [t, n] of [['robot', 2], ['pelota', 1], ['libro', 2], ['chala', 2], ['palita', 1], ['baldecito', 2], ['radio', 1], ['pina', 1], ['flor', 10], ['macetita', 4], ['lechuga', 2], ['hueso', 1]]) scatter(t, n, lawn, { avoid });
  for (const [t, n] of [['pato', 4], ['tenis', 5], ['manzana', 8], ['taza', 3], ['autito', 4], ['cactus', 4], ['rana', 4], ['tomate', 3], ['despertador', 1]]) scatter(t, n, lawn, { avoid });
  // bajo los árboles, bellotas y hojas; cerca del comienzo, cosas chicas
  for (const [cx, cz] of [[68, 124], [172, 156]]) for (const [t, n] of [['bellota', 8], ['hoja', 10], ['manzana', 3]]) scatter(t, n, [cx - 22, cz - 22, cx + 22, cz + 22]);
  const near = [START.x - 22, START.z - 18, START.x + 22, START.z + 16];
  for (const [t, n] of [['moneda', 6], ['boton', 6], ['bolita', 6], ['frutilla', 6], ['uva', 5], ['piedrita', 6], ['chinita', 5], ['caracol', 4], ['hoja', 6], ['tapa', 4], ['dado', 2], ['reloj', 1]]) scatter(t, n, near);
  for (const [t, n] of [['flor', 30], ['chinita', 6], ['caracol', 5], ['piedrita', 6]]) scatter(t, n, [0, 184, W, H]);
  for (const [t, n] of [['moneda', 6], ['boton', 6], ['bolita', 6], ['hoja', 10], ['piedrita', 10], ['chinita', 6], ['frutilla', 5]]) scatter(t, n, lawn, { avoid });

  return { W, H, Y, START, TIME, objs, ground, vox, seed };
}
