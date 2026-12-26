// Las cosas del parque de plataformas (el lado este del mapa de prueba): lo que se mueve (plataformas,
// ascensores, baldosas que se caen o parpadean, pinchos, sierras, aplastadores y bichos) y lo que
// cambia el piso (lava, hielo, cintas, resortes y banderas). Puro: sin three.js ni DOM.
//
// Todo depende de dos cosas del cuerpo: su reloj (b.t) y lo que ya hizo en el mundo (b.mundo: qué
// baldosas pisó, qué bichos aplastó, qué bandera tocó). Así cada cuerpo tiene su mundo, y una prueba
// o el bot que juega un guion ven siempre lo mismo. La física llama a ahora(t, mundo) al empezar
// cada paso; desde ahí, height(x, z) ya dice el alto de cada celda en ese instante (una plataforma
// quieta, un ascensor a media altura, una baldosa que se cayó), y lo leen igual la física de la grilla
// y el cubo blando.

export const LAVA = -1;          // el fondo de la lava: caer ahí es quemarse y volver a la última bandera
export const QUEMA = -0.4;       // bajo este alto, el cuerpo se quemó
export const AGARRA = 0.3;       // una plataforma que viaja se pisa mientras pasa a menos de esto del centro de una celda
const ease = (t) => t * t * (3 - 2 * t);
const MOD = (a, n) => ((a % n) + n) % n;

// algo que va y viene por paradas en línea recta, con `espera` s quieto en cada una y `vel` celdas/s
// (suave: arranca y frena sin saltos). Devuelve { x, z, quieta, dx, dz } (dx, dz: hacia dónde va)
export function vaiven(paradas, vel, espera, t, suave = true) {
  const seq = paradas.length > 2 ? [...paradas, ...paradas.slice(1, -1).reverse()] : paradas;
  let ciclo = 0;
  const tramos = seq.map((p, i) => {
    const q = seq[(i + 1) % seq.length], T = (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1])) / vel;
    ciclo += espera + T;
    return { p, q, T };
  });
  let r = MOD(t, ciclo);
  for (const { p, q, T } of tramos) {
    const dx = Math.sign(q[0] - p[0]), dz = Math.sign(q[1] - p[1]);
    if (r < espera) return { x: p[0], z: p[1], quieta: true, dx, dz, falta: espera - r };
    r -= espera;
    if (r < T) { const f = suave ? ease(r / T) : r / T; return { x: p[0] + (q[0] - p[0]) * f, z: p[1] + (q[1] - p[1]) * f, quieta: false, dx, dz, falta: 0 }; }
    r -= T;
  }
  const p = seq[0];
  return { x: p[0], z: p[1], quieta: true, dx: 0, dz: 0, falta: 0 };
}

// el aplastador: arriba quieto, cae de golpe, abajo quieto y sube despacio. Devuelve cuánto le falta
// para tocar el suelo (0 = abajo) y si está cayendo
export const APLASTA = { arriba: 1.1, cae: 0.2, abajo: 0.6, sube: 0.9, alto: 2.3, bloque: 1.2 };
export function aplastador(t, A = APLASTA) {
  const C = A.arriba + A.cae + A.abajo + A.sube;
  let r = MOD(t, C);
  if (r < A.arriba) return { luz: A.alto, cae: false };
  r -= A.arriba;
  if (r < A.cae) { const f = r / A.cae; return { luz: A.alto * (1 - f * f), cae: true }; }
  r -= A.cae;
  if (r < A.abajo) return { luz: 0, cae: false };
  r -= A.abajo;
  return { luz: A.alto * ease(r / A.sube), cae: false };
}

// los pinchos: abajo, suben de golpe, arriba, bajan. Devuelve cuánto asoman (0 a 1)
export const PINCHA = { abajo: 1.2, sube: 0.08, arriba: 0.7, baja: 0.15 };
export function pincho(t, fijo, P = PINCHA) {
  if (fijo) return 1;
  let r = MOD(t, P.abajo + P.sube + P.arriba + P.baja);
  if (r < P.abajo) return 0;
  r -= P.abajo;
  if (r < P.sube) return r / P.sube;
  r -= P.sube;
  if (r < P.arriba) return 1;
  return 1 - (r - P.arriba) / P.baja;
}

// las baldosas al compás: dos grupos que se turnan; cada uno está `tiempo` s más `solapa` (los dos a
// la vez), y avisa (parpadea) en los últimos `aviso` s
export const COMPAS = { tiempo: 0.9, solapa: 0.3, aviso: 0.35 };
export function compas(t, g, C = COMPAS) {
  const r = MOD(t - g * C.tiempo, 2 * C.tiempo), dura = C.tiempo + C.solapa;
  return { firme: r < dura, aviso: r < dura && r > dura - C.aviso };
}

// las baldosas que se caen: tiemblan `aviso` s desde que se pisan, se caen y vuelven `vuelve` s después
export const CAE = { aviso: 0.45, vuelve: 2.5 };

// arma las cosas sobre la grilla estática `base` (W × H). def: las listas de cosas (ver mapa.js)
export function crearCosas(W, H, base, def) {
  const N = W * H, dynH = Float32Array.from(base), suelos = new Array(N).fill(null);
  for (const [k, s] of def.suelos) suelos[k] = s;
  const idx = (x, z) => z * W + x;
  const P = def.plataformas || [], A = def.ascensores || [], X = def.aplastadores || [], S = def.sierras || [];
  const Bi = def.bichos || [], Pi = def.pinchos || [], Ca = def.caen || [], Co = def.compas || [];
  // el estado de ahora (lo leen la física y el dibujo)
  const est = {
    t: 0,
    plataformas: P.map(() => ({ x: 0, z: 0, quieta: true, falta: 0 })),
    ascensores: A.map((a) => a.de),
    aplastadores: X.map(() => ({ luz: APLASTA.alto, cae: false })),
    sierras: S.map(() => ({ x: 0, z: 0, dx: 0, dz: 0 })),
    bichos: Bi.map(() => ({ x: 0, z: 0, dx: 0, dz: 0, aplastado: false })),
    pinchos: Pi.map(() => 0),
    caen: Ca.map(() => ({ estado: 'firme', f: 0 })),
    compas: Co.map(() => ({ firme: true, aviso: false })),
  };
  // las plataformas quietas: en qué celda (para subirse)
  const quietaEn = new Map();

  function ahora(t, w) {
    est.t = t;
    quietaEn.clear();
    P.forEach((p, k) => {
      const s = vaiven(p.paradas, p.vel, p.espera, t + (p.desfase || 0));
      Object.assign(est.plataformas[k], s);
      for (const [x, z] of p.carril) dynH[idx(x, z)] = base[idx(x, z)];
      // quieta, se pisa; viajando, también mientras pasa cerca de una celda (para caerle encima con un
      // salto, o alcanzarla recién salida)
      const rx = Math.round(s.x), rz = Math.round(s.z);
      if (Math.abs(s.x - rx) + Math.abs(s.z - rz) <= (s.quieta ? 0 : AGARRA)) { dynH[idx(rx, rz)] = p.alto; quietaEn.set(idx(rx, rz), k); }
    });
    A.forEach((a, k) => {
      const s = vaiven([[0, a.de], [0, a.a]], a.vel, a.espera, t + (a.desfase || 0));
      est.ascensores[k] = s.z; dynH[idx(a.x, a.z)] = s.z;
    });
    X.forEach((c, k) => {
      const s = aplastador(t + (c.desfase || 0));
      est.aplastadores[k] = s;
      const piso = base[idx(c.x, c.z)];
      // si no cabe el cubo debajo, la celda es el bloque (un muro); si cabe, se pasa por debajo
      dynH[idx(c.x, c.z)] = s.luz < 1 ? piso + s.luz + APLASTA.bloque : piso;
    });
    S.forEach((s, k) => Object.assign(est.sierras[k], vaiven([s.de, s.a], s.vel, s.espera ?? 0.15, t + (s.desfase || 0), false)));
    Bi.forEach((b, k) => {
      Object.assign(est.bichos[k], vaiven([b.de, b.a], b.vel, b.espera ?? 0.5, t + (b.desfase || 0), false));
      est.bichos[k].aplastado = !!(w && w.aplastados[k] > t);
    });
    Pi.forEach((p, k) => { est.pinchos[k] = pincho(t + (p.desfase || 0), p.fijo); });
    Ca.forEach(([x, z], k) => {
      const i = idx(x, z), tp = w ? w.caen.get(i) : undefined;
      let e = 'firme', f = 0;
      if (tp !== undefined) {
        const r = t - tp;
        if (r < CAE.aviso) { e = 'tiembla'; f = r / CAE.aviso; }
        else if (r < CAE.aviso + CAE.vuelve) { e = 'cae'; f = r - CAE.aviso; }
        else w.caen.delete(i);
      }
      est.caen[k].estado = e; est.caen[k].f = f;
      dynH[i] = e === 'cae' ? base[i] : 0;
    });
    Co.forEach(({ x, z, g }, k) => {
      const s = compas(t, g);
      est.compas[k].firme = s.firme; est.compas[k].aviso = s.aviso;
      dynH[idx(x, z)] = s.firme ? 0 : base[idx(x, z)];
    });
  }

  // lo que pasa al pisar una celda: una baldosa que se cae empieza a temblar; una bandera queda de vuelta
  const caeIdx = new Map(Ca.map(([x, z], k) => [idx(x, z), k]));
  function pisar(x, z, w, t, ev) {
    if (!w || x < 0 || z < 0 || x >= W || z >= H) return;
    const i = idx(x, z);
    if (caeIdx.has(i) && !w.caen.has(i)) { w.caen.set(i, t); ev.push({ t: 'cruje', cx: x, cz: z }); }
    const s = suelos[i];
    if (s && s.bandera && !(w.bandera && w.bandera[0] === x && w.bandera[1] === z)) { w.bandera = [x, z]; ev.push({ t: 'bandera', cx: x, cz: z }); }
  }

  // ¿lo golpea algo? caja: el cuerpo, de (x0, y0, z0) a (x1, y1, z1); cayendo: si va saltando o
  // cayendo (si toca un bicho desde arriba, lo aplasta). Devuelve { tipo, x, z } (de dónde vino el
  // golpe), { aplastar: k } o null. Las cajas de lo que golpea son
  // un poco más chicas que lo que se ve: en la duda, a favor del que juega
  const toca = (c, ax0, ax1, ay0, ay1, az0, az1) => c.x0 < ax1 && c.x1 > ax0 && c.y0 < ay1 && c.y1 > ay0 && c.z0 < az1 && c.z1 > az0;
  function peligro(c, cayendo) {
    for (let k = 0; k < Bi.length; k++) {
      const b = est.bichos[k];
      if (b.aplastado) continue;
      const y = base[idx(Bi[k].de[0], Bi[k].de[1])], cx = b.x + 0.5, cz = b.z + 0.5;
      if (!toca(c, cx - 0.3, cx + 0.3, y, y + 0.5, cz - 0.3, cz + 0.3)) continue;
      if (cayendo && c.y0 >= y + 0.15) return { aplastar: k };
      return { tipo: 'bicho', x: cx, z: cz };
    }
    for (let k = 0; k < Pi.length; k++) {
      const u = est.pinchos[k];
      if (u < 0.4) continue;
      const { x, z } = Pi[k], y = base[idx(x, z)];
      if (toca(c, x + 0.15, x + 0.85, y, y + 0.3 * u, z + 0.15, z + 0.85)) return { tipo: 'pinchos', x: x + 0.5, z: z + 0.5 };
    }
    for (let k = 0; k < S.length; k++) {
      const s = est.sierras[k], y = base[idx(S[k].de[0], S[k].de[1])], cx = s.x + 0.5, cz = s.z + 0.5;
      if (toca(c, cx - 0.3, cx + 0.3, y, y + 0.3, cz - 0.3, cz + 0.3)) return { tipo: 'sierra', x: cx, z: cz };
    }
    for (let k = 0; k < X.length; k++) {
      const { x, z } = X[k], y = base[idx(x, z)] + est.aplastadores[k].luz;
      if (toca(c, x + 0.05, x + 0.95, y, y + APLASTA.bloque, z + 0.05, z + 0.95)) return { tipo: 'aplastador', x: x + 0.5, z: z + 0.5 };
    }
    return null;
  }

  // lo sólido para el cubo blando: igual, menos los aplastadores (lo que cae sobre el cubo lo golpea y
  // lo empuja afuera; si la red lo tomara por un muro, sacaría las partículas por arriba del bloque y
  // la red explotaría)
  const enAplastador = new Set(X.map(({ x, z }) => idx(x, z)));
  return {
    est, ahora, pisar, peligro,
    height: (x, z) => (x >= 0 && z >= 0 && x < W && z < H ? dynH[z * W + x] : 99),
    solido: (x, z) => (x >= 0 && z >= 0 && x < W && z < H ? (enAplastador.has(z * W + x) ? base[z * W + x] : dynH[z * W + x]) : 99),
    suelo: (x, z) => (x >= 0 && z >= 0 && x < W && z < H ? suelos[z * W + x] : null),
    mundo: () => ({ caen: new Map(), aplastados: {}, bandera: null }),
    // la plataforma que se pisa en la celda (x, z) (quieta, o pasando cerca), o -1; y dónde está la k
    // (su esquina, en celdas)
    plataformaEn: (x, z) => quietaEn.get(idx(x, z)) ?? -1,
    plataforma: (k) => ({ ...est.plataformas[k], alto: P[k].alto }),
    def: { plataformas: P, ascensores: A, aplastadores: X, sierras: S, bichos: Bi, pinchos: Pi, caen: Ca, compas: Co },
  };
}
