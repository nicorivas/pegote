// Capturas del juego en Chrome sin pantalla (WebGL real), con su propio servidor: no hay que levantar
// ni matar nada. node tools/ver.mjs [tomas…] [--out carpeta] [--w 1280] [--h 800]
//   titulo            la pantalla de título (el bot jugando)
//   juego             recién empezada la partida
//   tamanos           cada tamaño, jugando el bot al instante (window.pegote.fast)
//   x,z,s[,y]         el cubo de lado s en (x, z), apoyado en lo más alto (o bajo y): 96,20,2,0
//   modelos           la hoja de modelos (tools/modelos.html), cada uno en su caja
//   telefono          el comienzo en 400×820
//   teclas:NNEO       juega esas teclas (N E S O) desde el comienzo, con animación, y captura
//   ritmo:NNE.Eo      modo ritmo: mayúscula = tecla a tiempo (60 ms antes de aterrizar), minúscula =
//                     apenas sale el paso (antes de tiempo), punto = queda quieto lo que dura un paso.
//                     Imprime el impulso tras cada tecla y los últimos pasos. * captura a medio paso,
//                     + con la ventana abierta (el marco rosado).
//                     ritmo:SSSS@96,40,1 empieza con el cubo de lado 1 en (96, 40).
//   --hash ritmo      abre las demás tomas con #ritmo (o lo que se dé)
//   mov:E0.8,_0.6     el mapa de prueba de movimiento (movimiento.html), con el tiempo detenido: aprieta
//                     E 0,8 s (un toque) y suelta 0,6 s (N E S O, _ = nada; E*4/0.2 son 4 toques, uno
//                     cada 0,2 s; J es espacio: prueba/bot.js), y saca un cuadro cada --cada s
//                     (0,05) alrededor del cubo; los junta en .capturas/tira-N.png, con el tiempo.
//                     mov:@x,z:... empieza en esa celda. --span 5 acerca la cámara (ve 5 celdas).
//                     --desde 0.6 saca cuadros recién desde ese segundo.
// Imprime los errores de la consola. Sin tomas: titulo y juego.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { teclas } from '../prueba/bot.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const out = resolve(opt('--out', join(ROOT, '.capturas')));
const vw = Number(opt('--w', 1280)), vh = Number(opt('--h', 800));
const hash = opt('--hash', '');
const every = Number(opt('--cada', 0.05));
const movSpan = Number(opt('--span', 0)), movFrom = Number(opt('--desde', 0));
const shots = args.length ? args : ['titulo', 'juego'];
mkdirSync(out, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  const path = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  try { const b = await readFile(path); res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const logs = [];
async function page(w = vw, h = vh, path = '/#captura' + (hash ? ',' + hash : '')) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
  p.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await p.goto(base + path);
  await p.waitForFunction(() => window.pegote || window.mov || document.querySelector('#listo'), null, { timeout: 20000 }).catch(() => logs.push('no cargó en 20 s'));
  return p;
}
const saved = [];
const snap = async (p, name) => { const f = `${out}/${name}.png`; await p.screenshot({ path: f }); saved.push(f); };

let game = null;
const ensureGame = async () => { if (!game) { game = await page(); await game.waitForTimeout(800); } return game; };
for (const s of shots) {
  const t0 = Date.now();
  if (s === 'titulo') { const p = await page(); await p.waitForTimeout(2500); await snap(p, 'titulo'); await p.close(); }
  else if (s === 'juego') { const p = await ensureGame(); await p.evaluate(() => window.pegote.play()); await p.waitForTimeout(500); await snap(p, 'juego'); }
  else if (s === 'tamanos') {
    const p = await ensureGame();
    await p.evaluate(() => window.pegote.play());
    let size = 1;
    for (let i = 0; i < 12 && size < 32; i++) {
      size = await p.evaluate(() => { const s0 = window.pegote.g.s; let k = 0; while (window.pegote.g.s === s0 && k++ < 60) window.pegote.fast(5); return window.pegote.g.s; });
      await p.waitForTimeout(400);
      await snap(p, `s${size}`);
    }
  } else if (/^[\d.]+,[\d.]+,[\d.]+(,[\d.]+)?$/.test(s)) {
    const p = await ensureGame();
    const [x, z, sz, y] = s.split(',').map(Number);
    const r = await p.evaluate(([x, z, sz, y]) => window.pegote.ver(x, z, sz, Number.isNaN(y) ? null : y), [x, z, sz, y]);
    await p.waitForTimeout(500);
    await snap(p, `lugar-${s.replace(/,/g, '_')}`);
    console.log(`lugar ${s} → cubo en ${r.x},${r.y},${r.z} lado ${r.s}`);
  } else if (s.startsWith('teclas:')) {
    // juega con teclas de verdad desde el comienzo (N E S O), con animación; útil para subir y caer
    const p = await ensureGame();
    await p.evaluate(() => window.pegote.play());
    const K = { N: 'ArrowUp', E: 'ArrowRight', S: 'ArrowDown', O: 'ArrowLeft' };
    for (const c of s.slice(7)) { await p.keyboard.press(K[c]); await p.waitForTimeout(260); }
    await snap(p, s.replace(':', '-'));
    console.log(s, JSON.stringify(await p.evaluate(() => { const g = window.pegote.g; return { x: g.x, y: g.y, z: g.z, s: g.s, comidos: g.eaten, puntos: g.score }; })));
  } else if (s.startsWith('ritmo:')) {
    const p = await page(vw, vh, '/#captura,ritmo');
    await p.waitForTimeout(800);
    await p.evaluate(() => window.pegote.play());
    const [seq, where] = s.slice(6).split('@');
    if (where) { await p.evaluate((w) => { const [x, z, sz, y] = w.split(',').map(Number); window.pegote.ver(x, z, sz, Number.isNaN(y) ? null : y); window.pegote.resume(); }, where); await p.waitForTimeout(300); }
    const K = { N: 'ArrowUp', E: 'ArrowRight', S: 'ArrowDown', O: 'ArrowLeft' };
    const log = [];
    for (const c of seq) {
      // espera a que la tecla anterior haya salido (si llegó a tiempo, sale al aterrizar)
      await p.waitForFunction(() => window.pegote.ritmo.state.buf === null, null, { polling: 5 });
      await p.waitForTimeout(20);
      const [ms, P] = await p.evaluate(() => [window.pegote.ritmo.untilLandMs, window.pegote.ritmo.period * 1000]);
      if (c === '.') { await p.waitForTimeout((ms ?? 0) + 120 + P); log.push('.'); continue; }
      if (c === '*' || c === '+') {   // * captura con el marco en camino; + con la ventana abierta
        if (ms !== null) await p.waitForTimeout(Math.max(0, c === '*' ? ms - 260 : ms - 70));
        await snap(p, `${s.replace(/[:.@,*+]/g, '-')}-${log.length}`); log.push(c); continue;
      }
      if (c === c.toUpperCase() && ms !== null) await p.waitForTimeout(Math.max(0, ms - 60));
      await p.keyboard.press(K[c.toUpperCase()]);
      log.push(c + ':' + (await p.evaluate(() => window.pegote.g.imp)).toFixed(2));
    }
    await p.waitForTimeout(500);
    await snap(p, s.replace(/[:.@,]/g, '-'));
    console.log(s, log.join(' '));
    console.log(JSON.stringify(await p.evaluate(() => { const g = window.pegote.g; return { x: g.x, y: g.y, z: g.z, s: g.s, imp: g.imp, bestImp: g.bestImp, saltos: g.jumps, comidos: g.eaten, puntos: g.score, pasos: g.moves.slice(-40) }; })));
    await p.close();
  } else if (s.startsWith('mov:')) {
    const p = await page(vw, vh, '/movimiento.html#captura');
    let seq = s.slice(4), at = null;
    if (seq.startsWith('@')) { const i = seq.indexOf(':'); at = seq.slice(1, i).split(',').map(Number); seq = seq.slice(i + 1); }
    await p.evaluate(([at, sp]) => { document.body.classList.add('sin-panel'); const m = window.mov; m.manual = true; m.span(sp); m.reset(at); m.advance(0.4); }, [at, movSpan]);
    const frames = [];
    let t = 0;
    const cw = 340, ch = 280, clip = { x: Math.round(vw / 2 - cw / 2), y: Math.round(vh / 2 - ch / 2 - 20), width: cw, height: ch };
    // las teclas (prueba/bot.js: «E*4/0.2» son 4 toques): avanza hasta cada cuadro o cada cambio de tecla
    let next = every, last = '';
    for (const [d, secs] of teclas(seq)) {
      await p.evaluate((d) => window.mov.hold(d), d);
      if (d >= 0) last = d === 4 ? 'salto' : 'NESO'[d];
      let left = secs;
      while (left > 1e-9) {
        const dt = Math.min(left, next - t);
        await p.evaluate((dt) => window.mov.advance(dt), dt); t += dt; left -= dt;
        if (t < next - 1e-9) continue;
        next += every;
        if (t < movFrom - 1e-6) continue;
        frames.push({ png: (await p.screenshot({ clip })).toString('base64'), label: `${t.toFixed(2)} s ${last}` });
        last = '';
      }
    }
    console.log(s, JSON.stringify(await p.evaluate(() => window.mov.state())));
    const cols = 8, tw = 230, th = Math.round(tw * ch / cw);
    const q = await browser.newPage({ viewport: { width: cols * (tw + 4), height: 100 } });
    await q.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:4px;font:12px system-ui;color:#eee">${frames.map((f) => `<figure style="margin:0;position:relative"><img src="data:image/png;base64,${f.png}" style="width:${tw}px;height:${th}px;display:block"><figcaption style="position:absolute;left:4px;top:3px;background:#000a;padding:1px 5px">${f.label}</figcaption></figure>`).join('')}</body>`);
    await q.waitForTimeout(150);
    const f = `${out}/tira-${saved.filter((x) => x.includes('/tira-')).length + 1}.png`;
    await q.screenshot({ path: f, fullPage: true }); await q.close(); await p.close();
    saved.push(f);
  } else if (s === 'modelos') { const p = await page(1600, 1000, '/tools/modelos.html'); await p.waitForTimeout(800); await snap(p, 'modelos'); await p.close(); }
  else if (s === 'telefono') { const p = await page(400, 820); await p.evaluate(() => window.pegote.play()); await p.waitForTimeout(600); await snap(p, 'telefono'); await p.close(); }
  else { console.log(`toma desconocida: ${s}`); continue; }
  console.log(`${s}: ${Date.now() - t0} ms`);
}
if (game) console.log('fps aprox.', await game.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })));
// una hoja con todas las tomas, con su nombre: una sola imagen que mirar
const sheet = saved.filter((f) => !f.includes('/tira-'));
if (sheet.length > 1) {
  const cols = sheet.length <= 4 ? 2 : 3, w = 640;
  const p = await browser.newPage({ viewport: { width: cols * (w + 6), height: 100 } });
  const imgs = await Promise.all(sheet.map(async (f) => `data:image/png;base64,${(await readFile(f)).toString('base64')}`));
  await p.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;font:13px system-ui;color:#eee">${imgs.map((src, i) => `<figure style="margin:0;position:relative"><img src="${src}" style="width:${w}px;display:block"><figcaption style="position:absolute;left:6px;bottom:4px;background:#000a;padding:2px 6px">${sheet[i].split('/').pop().replace('.png', '')}</figcaption></figure>`).join('')}</body>`);
  await p.waitForTimeout(200);
  const f = `${out}/hoja.png`; await p.screenshot({ path: f, fullPage: true }); saved.unshift(f);
}
console.log(saved.join('\n'));
if (logs.length) console.log('consola:\n' + [...new Set(logs)].slice(0, 20).join('\n'));
await browser.close();
server.close();
