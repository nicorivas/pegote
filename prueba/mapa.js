// El mapa de prueba de movimiento: una grilla con alturas para probar arrancar, frenar, doblar, subir,
// caer y chocar. Celda (x, z) = [x, x+1) × [z, z+1); la altura se mide en celdas (el cubo mide 1) y
// va de media en media. Las rejas son obstáculos flacos: van en el borde entre dos celdas a la misma
// altura y miden 0,5 o 1 por sobre ese piso.
// Al este, pasado un muro con dos puertas, el parque de plataformas (desde el 14-dic): diez
// estaciones con lo típico de los juegos de plataformas, cada una con su bandera (las teclas 1 a 9 y
// 0 llevan a cada una), y la del rebote (15-dic, tecla B), donde el salto sale de la gelatina. Las
// cosas que se mueven y lo que hacen al pisarlas viven en cosas.js.
import { crearCosas, LAVA } from './cosas.js';

export const W = 64, H = 30;
export const START = { x: 12, z: 6 };

// el zigzag pintado en el suelo, abajo de todo y solo (nada a menos de cuatro filas: el 14-dic, pegado
// al muro y a los bloques, al pasarse se subía a ellos): tramos de 2 al este y de 1 al sur y al norte,
// de (2, 25) a (22, 26). Se cronometra: sale de la primera celda y para en la última.
export const ZIGZAG = (() => {
  const c = [[2, 25]];
  const go = (dx, dz, n) => { for (let i = 0; i < n; i++) { const [x, z] = c[c.length - 1]; c.push([x + dx, z + dz]); } };
  for (let k = 0; k < 10; k++) { go(1, 0, 2); if (k < 9) go(0, k % 2 ? -1 : 1, 1); }
  return c;
})();

// zonas, para el panel de ayuda
export const ZONAS = [
  ['La pista', 'la fila del comienzo, 26 celdas de largo: arrancar, llegar a la velocidad máxima, soltar y ver dónde para'],
  ['La escalera', 'arriba a la izquierda: peldaños de 1 hasta una meseta de 4, y caída de 4 por los otros lados'],
  ['Escalones sueltos', 'arriba al centro: uno de 1 (se sube), uno de 2 (choca) y una escalera de 1 y 2'],
  ['El muro', 'de 2 de alto, con un hueco de una celda al medio: chocar y enhebrar el hueco con velocidad'],
  ['Los postes', 'abajo a la izquierda: postes de 3 para hacer eses'],
  ['Las zanjas', 'abajo a la derecha: una meseta de 1 y tres zanjas, de una celda, de dos y de dos. Se cruzan saltando: trepa a la meseta, toca → y salta a tiempo al llegar y en cada aterrizaje; el primer salto es de una celda, el segundo cruza la primera zanja, el tercero y el cuarto las otras'],
  ['La pirámide', 'abajo: 1, 2 y 3'],
  ['Medios bloques', 'arriba a la derecha, dos filas sobre la pista: una escalera de medios (0,5, 1, 1,5, 2), uno de 0,5 suelto y uno de 0,5 seguido de uno de 1,5'],
  ['El zigzag', 'abajo de todo, solo: un camino pintado de tramos de 2 y de 1. G te lleva a la celda rosada; sal de ahí y para en la coral sin salirte: el tiempo sale abajo a la izquierda, con el mejor tuyo y el del bot (el mejor posible con estos valores)'],
  ['Las rejas', 'abajo a la derecha: en la fila de más abajo menos una, rejas de 0,5 y de 1 para cruzar hacia el este (las dos últimas seguidas); en las tres columnas de la derecha, una de 1 y una de 0,5 para cruzar hacia el sur'],
  ['El parque', 'al este, pasando el muro (puertas en las filas 10 y 22): diez estaciones de plataformas; las teclas 1 a 9 y 0 te llevan a la bandera de cada una. Caer a la lava te devuelve a la última bandera que pisaste'],
  ['El rebote', 'en el parque, abajo al centro (tecla B): el salto sale de cuánto se aplasta la gelatina; espacio en el fondo del aplastón'],
];

// El parque de plataformas: cada estación es un dibujo de 11 × 6 celdas (x hacia el este, z hacia el
// sur) y sus cosas, en coordenadas de la estación.
//   .  suelo            ~  lava             1-5  bloque de ese alto     F  bandera (la primera, la tecla)
//   i  hielo            → ← ↑ ↓  cinta       R  resorte                 c  baldosa que se cae
//   a b  baldosas al compás (se turnan)     p  pinchos que suben y bajan (en ola)    q  pinchos fijos
//   E  ascensor         x  aplastador       (plataformas, sierras y bichos: en sus listas)
export const ESTACIONES = [
  { tecla: '1', nombre: 'Plataformas', o: [28, 1], dice: 'dos plataformas cruzan la lava; súbete cuando para junto al borde (o recién partida) y bájate cuando para del otro lado, o cáele encima con un salto mientras pasa. Mientras viaja, los toques y los saltos esperan a que pare',
    dibujo: ['F..~~~~~...', '...~~~~~...', '...~~~~~...', '...~~~~~...', '...~~~~~...', '...........'],
    plataformas: [{ paradas: [[3, 1], [7, 1]], vel: 2, espera: 1.4 }, { paradas: [[3, 3], [7, 3]], vel: 3.5, espera: 0.8, desfase: 1 }] },
  { tecla: '2', nombre: 'Ascensores', o: [40, 1], dice: 'uno sube de 0 a 3 junto a una meseta, el otro baja de ella; también puedes bajarte a media altura',
    dibujo: ['F..........', '...........', '...E3333...', '....3333E..', '...........', '...........'],
    ascensores: [{ x: 3, z: 2, de: 0, a: 3, vel: 1.5, espera: 1.2 }, { x: 8, z: 3, de: 0, a: 3, vel: 1.5, espera: 1.2, desfase: 2.2 }] },
  { tecla: '3', nombre: 'Baldosas', o: [52, 1], dice: 'arriba, baldosas que tiemblan al pisarlas y se caen a la lava (vuelven después); abajo, dos grupos que se turnan al compás y parpadean antes de irse',
    dibujo: ['..~~~~~~~~.', 'F.cccccccc.', '..~~~~~~~~.', '..~~~~~~~~.', 'F.abababab.', '..~~~~~~~~.'] },
  { tecla: '4', nombre: 'Cintas', o: [28, 8], dice: 'arriba, una cinta que lleva a la lava si te quedas quieto (crúzala o camina en contra); abajo, dos cintas para caminar en contra',
    dibujo: ['F..........', '.→→→→→→→~~.', '...........', '.←←←←←←←←..', '.←←←←←←←←..', '...........'] },
  { tecla: '5', nombre: 'Hielo', o: [40, 8], dice: 'en el hielo no frena ni dobla: sigue derecho hasta un bloque o hasta salir de la pista',
    dibujo: ['F..........', '.iiiiiiiii.', '.iii2iiiii.', '.iiiiii2ii.', '.i2iiiiiii.', '...........'] },
  { tecla: '6', nombre: 'Resortes', o: [52, 8], dice: 'pisa un resorte andando y te lanza tres celdas: a una meseta de 2, a otro resorte, o arriba de un muro de 3',
    dibujo: ['F..........', '.R~~22222..', '...........', '.R~~R~~....', '...........', '.R~333.....'] },
  { tecla: '7', nombre: 'Pinchos', o: [28, 15], dice: 'arriba, pinchos que suben en ola (síguela); abajo, pinchos fijos que se pasan saltando: el segundo salto seguido ya los pasa. Entre medio, lava',
    dibujo: ['.~~~~~~~~~.', 'F.ppppppp..', '.~~~~~~~~~.', 'F..q..q..q.', '.~~~~~~~~~.', '...........'] },
  { tecla: '8', nombre: 'Sierras', o: [40, 15], dice: 'cuatro sierras cruzan el camino que baja desde la bandera de arriba; abajo, una que va y viene por el camino: sáltala con el segundo salto seguido',
    dibujo: ['.....F.....', '...........', '...........', '...........', '...........', 'F..........'],
    sierras: [{ de: [1, 1], a: [9, 1], vel: 2.2 }, { de: [9, 2], a: [1, 2], vel: 2.8, desfase: 0.4 }, { de: [1, 3], a: [9, 3], vel: 2.2, desfase: 1.1 }, { de: [9, 4], a: [1, 4], vel: 3.2, desfase: 0.2 }, { de: [9, 5], a: [3, 5], vel: 2 }] },
  { tecla: '9', nombre: 'Aplastadores', o: [52, 15], dice: 'cuatro bloques que caen de golpe por turnos: pasa por debajo cuando suben',
    dibujo: ['.~~~~~~~~~.', 'F..x.x.x.x.', '.~~~~~~~~~.', '...........', '...........', '...........'] },
  { tecla: '0', nombre: 'Bichos', o: [28, 22], dice: 'tres bichos que van y vienen: tocarlos golpea; caerles encima de un salto los aplasta (vuelven a los 4 s)',
    dibujo: ['F..........', '...........', '...........', '...........', '...........', '...........'],
    bichos: [{ de: [2, 1], a: [9, 1], vel: 1.4 }, { de: [9, 3], a: [2, 3], vel: 1.1, desfase: 0.7 }, { de: [2, 5], a: [9, 5], vel: 1.8, desfase: 1.5 }] },
  // el rebote (15-dic): acá el largo del salto lo da cuánto se aplasta la gelatina (fisica.js)
  { tecla: 'B', nombre: 'Rebote', o: [40, 22], rebote: true,
    dice: 'acá el salto sale de la gelatina: al caer se aplasta, y espacio justo en el fondo del aplastón rebota; cuanto más se aplastó, más lejos (1, 2 o 3 celdas). Arriba, sube a la meseta, déjate caer y rebota sobre la lava. Al medio, salta y rebota dos veces: cada rebote cae más fuerte que el anterior. Abajo, corre contra el muro y rebota hacia atrás; al caer, rebota otra vez',
    dibujo: ['F..........', '.12.~~.....', '...........', 'F..~.~~....', '...........', '....~~....3'] },
];
const CINTA = { '↑': 0, '→': 1, '↓': 2, '←': 3 }, VCINTA = 2.5;

export function makeMap() {
  const h = new Float32Array(W * H);
  const rect = (x, z, w, d, v) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) h[j * W + i] = v; };
  // la escalera y la meseta de 4
  rect(2, 1, 1, 3, 1); rect(3, 1, 1, 3, 2); rect(4, 1, 1, 3, 3); rect(5, 1, 3, 3, 4);
  // escalones sueltos
  rect(11, 2, 1, 1, 1); rect(14, 2, 1, 1, 2); rect(17, 2, 1, 1, 1); rect(18, 2, 1, 1, 2); rect(19, 2, 2, 1, 2);
  // el muro de 2 con un hueco en x = 12
  rect(2, 9, 10, 1, 2); rect(13, 9, 11, 1, 2);
  // los postes
  for (const [x, z] of [[3, 12], [6, 12], [9, 12], [4, 15], [7, 15], [10, 15]]) rect(x, z, 1, 1, 3);
  // la meseta con zanjas (x = 18, 20..21 y 23..24 quedan en 0), a la medida de los saltos seguidos:
  // quieto en 15, un toque y cuatro saltos a tiempo (1, 2, 3 y 3 celdas) caen en 17, 19, 22 y 25
  rect(15, 12, 3, 7, 1); rect(19, 12, 1, 7, 1); rect(22, 12, 1, 7, 1); rect(25, 12, 1, 7, 1);
  // la pirámide
  rect(3, 17, 7, 4, 1); rect(4, 18, 5, 2, 2); rect(5, 18, 3, 1, 3);
  // medios bloques: una escalera de a medio, uno suelto, y uno de medio seguido de uno de 1,5
  rect(15, 4, 1, 1, 0.5); rect(16, 4, 1, 1, 1); rect(17, 4, 1, 1, 1.5); rect(18, 4, 1, 1, 2);
  rect(21, 4, 1, 1, 0.5);
  rect(23, 4, 1, 1, 0.5); rect(24, 4, 1, 1, 1.5);
  // las rejas: en la línea x = X (entre las celdas X-1 y X) o z = Z (entre Z-1 y Z), de una celda de largo
  const fences = [];
  const fx = (X, z, F) => fences.push({ axis: 'x', at: X, from: z, F });
  const fz = (x, Z, F) => fences.push({ axis: 'z', at: Z, from: x, F });
  fx(14, 20, 0.5); fx(17, 20, 1); fx(20, 20, 0.5); fx(21, 20, 1);
  for (const x of [23, 24, 25]) { fz(x, 20, 1); fz(x, 21, 0.5); }
  const fmap = new Map(fences.map((f) => [`${f.axis}${f.at},${f.from}`, f.F]));
  // el muro que separa el parque (de 2, en x = 26), con dos puertas
  for (let z = 0; z < H; z++) if (z !== 10 && z !== 11 && z !== 22 && z !== 23) h[z * W + 26] = 2;
  // el parque: los dibujos de las estaciones y sus cosas, en coordenadas del mapa
  const def = { suelos: [], plataformas: [], ascensores: [], aplastadores: [], sierras: [], bichos: [], pinchos: [], caen: [], compas: [] };
  const estaciones = [];
  for (const e of ESTACIONES) {
    const [ox, oz] = e.o, at = (x, z) => [ox + x, oz + z];
    let bandera = null, ola = 0, ab = 0;
    e.dibujo.forEach((fila, z) => [...fila].forEach((ch, x) => {
      const X = ox + x, Z = oz + z, k = Z * W + X;
      if (ch === '~') h[k] = LAVA;
      else if (ch >= '1' && ch <= '5') h[k] = Number(ch);
      else if (ch === 'F') { def.suelos.push([k, { bandera: true }]); if (!bandera) bandera = [X, Z]; }
      else if (ch === 'i') def.suelos.push([k, { hielo: true }]);
      else if (ch in CINTA) def.suelos.push([k, { cinta: CINTA[ch], v: VCINTA }]);
      else if (ch === 'R') def.suelos.push([k, { resorte: true }]);
      else if (ch === 'c') { h[k] = LAVA; def.caen.push([X, Z]); }
      else if (ch === 'a' || ch === 'b') { h[k] = LAVA; def.compas.push({ x: X, z: Z, g: ch === 'a' ? 0 : 1 }); }
      else if (ch === 'p') def.pinchos.push({ x: X, z: Z, desfase: -0.3 * ola++ });
      else if (ch === 'q') def.pinchos.push({ x: X, z: Z, fijo: true });
      else if (ch === 'x') def.aplastadores.push({ x: X, z: Z, desfase: -0.65 * ab++ });
    }));
    for (const p of e.plataformas || []) {
      const paradas = p.paradas.map(([x, z]) => at(x, z)), carril = [];
      for (let i = 1; i < paradas.length; i++) {
        const [a, b] = [paradas[i - 1], paradas[i]], n = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        for (let j = 0; j <= n; j++) carril.push([a[0] + Math.sign(b[0] - a[0]) * j, a[1] + Math.sign(b[1] - a[1]) * j]);
      }
      def.plataformas.push({ ...p, paradas, carril, alto: 0 });
    }
    for (const a of e.ascensores || []) def.ascensores.push({ ...a, x: ox + a.x, z: oz + a.z });
    for (const s of e.sierras || []) def.sierras.push({ ...s, de: at(...s.de), a: at(...s.a) });
    for (const b of e.bichos || []) def.bichos.push({ ...b, de: at(...b.de), a: at(...b.a) });
    estaciones.push({ ...e, bandera });
  }
  const base = Float32Array.from(h), cosas = crearCosas(W, H, base, def);
  return {
    W, H, heights: base, fences, estaciones, ...cosas,
    base: (x, z) => (x >= 0 && z >= 0 && x < W && z < H ? base[z * W + x] : 99),
    // ¿la celda es de una estación donde el salto sale del rebote?
    rebote: (x, z) => estaciones.some((e) => e.rebote && x >= e.o[0] && x < e.o[0] + e.dibujo[0].length && z >= e.o[1] && z < e.o[1] + e.dibujo.length),
    inside: (x, z) => x >= 0 && z >= 0 && x < W && z < H,
    // la reja que hay que pasar para salir de la celda (x, z) en la dirección d (0 si no hay)
    fence: (x, z, d) => fmap.get(d === 1 ? `x${x + 1},${z}` : d === 3 ? `x${x},${z}` : d === 2 ? `z${z + 1},${x}` : `z${z},${x}`) || 0,
  };
}
