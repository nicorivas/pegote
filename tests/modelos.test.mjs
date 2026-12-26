// Cada modelo cabe en la caja que declara level.js: node tests/modelos.test.mjs
// Revisa, sin navegador, lo que más se equivoca al modelar: piezas que se salen de la caja
// (chocan a la vista con lo de al lado), modelos que quedan chicos o flotando, y NaN.
import { TYPES, makeLevel } from '../src/level.js';
import { geomFor, missingModels, furnitureGeom } from '../src/objects.js';

const TOL = 0.6;   // vóxeles que se tolera salirse (un asa, un borde)
const bad = [];
const miss = missingModels();
if (miss.length) bad.push(`sin modelo: ${miss.join(', ')}`);
for (const [t, ty] of Object.entries(TYPES)) {
  if (miss.includes(t)) continue;
  const b = geomFor(t, 0).boundingBox, [w, h, d] = ty.d;
  const sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
  const out = [];
  if ([b.min.x, b.max.x, b.min.y, b.max.y].some(Number.isNaN)) out.push('NaN');
  if (b.min.x < -w / 2 - TOL || b.max.x > w / 2 + TOL) out.push(`ancho ${sx.toFixed(1)}/${w}`);
  if (b.min.z < -d / 2 - TOL || b.max.z > d / 2 + TOL) out.push(`fondo ${sz.toFixed(1)}/${d}`);
  if (b.max.y > h + TOL) out.push(`alto ${b.max.y.toFixed(1)}/${h}`);
  if (b.min.y < -0.1 || b.min.y > 0.35) out.push(`base en ${b.min.y.toFixed(2)}`);
  if (sx < w * 0.6 && sz < d * 0.6) out.push(`chico ${sx.toFixed(1)}×${sz.toFixed(1)} en ${w}×${d}`);
  if (out.length) bad.push(`${t}: ${out.join(' · ')}`);
}
// los muebles se arman sin errores
const L = makeLevel();
for (const o of L.objs) if (!TYPES[o.t] && !['terraza', 'galpon', 'repisa'].includes(o.t)) furnitureGeom(o);

if (bad.length) { console.log(bad.join('\n')); console.log(`${bad.length} modelos con problemas`); process.exit(1); }
console.log(`ok ${Object.keys(TYPES).length} modelos caben en su caja`);
