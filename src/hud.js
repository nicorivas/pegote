// El HUD y los récords: tiempo, puntos, tamaño, barra de crecimiento, cadena, avisos y la pantalla final.

import { FAMS, nameOf } from './level.js';
import { MAX_S, progress, cm, CHAIN_LIFE, CHAIN_STEP, CHAIN_MAX, impMult } from './sim.js';

export const $ = (id) => document.getElementById(id);
export const fmt = (n) => Math.round(n).toLocaleString('es-CL');
export const fmtLen = (c) => (c < 100 ? `${Math.round(c)} cm` : `${(c / 100).toFixed(2).replace('.', ',')} m`);
const fmtMult = (m) => '×' + (Math.round(m * 100) / 100).toString().replace('.', ',');

const cache = {};
function set(id, v, prop = 'textContent') { if (cache[id + prop] !== v) { cache[id + prop] = v; if (prop === 'width') $(id).style.width = v; else $(id)[prop] = v; } }

export function hud(g, timeLeft, phase, records) {
  const tl = Math.ceil(timeLeft);
  set('time', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`);
  $('tl').classList.toggle('urgent', phase === 'juego' && tl <= 10);
  set('score', fmt(g.score));
  set('best', records.length ? `récord ${fmt(records[0].score)}` : 'sin récord todavía');
  set('size', fmtLen(cm(g)));
  set('fill', `${(progress(g) * 100).toFixed(1)}%`, 'width');
  set('next', g.s >= MAX_S ? 'tamaño máximo' : g.deferred ? 'falta espacio para crecer' : `crece a ${fmtLen(10 * g.s)}`);
  $('bl').classList.toggle('deferred', g.deferred);
  const ch = g.chain;
  if (ch.n >= 2) {
    set('chainName', FAMS[ch.fam]);
    set('chainMult', fmtMult(Math.min(CHAIN_MAX, 1 + CHAIN_STEP * (ch.n - 1))));
    set('chainLife', `${(100 * (1 - ch.idle / CHAIN_LIFE)).toFixed(0)}%`, 'width');
    $('br').hidden = false;
  } else $('br').hidden = true;
}

let toastT = 0, blockT = 0;
export function eatToast(o, e) {
  const t = $('toast');
  t.textContent = nameOf(o.t) + (e.mult > 1 ? ` · ${FAMS[o.fam]} ${fmtMult(e.mult)}` : '');
  t.className = 'show'; toastT = 1.4;
}
export function blockedToast(o, imp = null) {
  if (blockT > 0) return;
  const t = $('toast');
  t.textContent = imp ? `con impulso ${imp} subes` : !o || o.size > 100 ? 'por ahí no se puede' : `${nameOf(o.t)}: necesitas ${fmtLen(5 * o.size)}`;
  t.className = 'show block'; toastT = 1.2; blockT = 0.6;
}
export function tickToasts(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').className = '';
  if (blockT > 0) blockT -= dt;
}
export function popText(screen, text, cls) {
  const el = document.createElement('div');
  el.className = 'pop ' + cls; el.textContent = text;
  el.style.left = `${((screen.x + 1) / 2) * 100}%`; el.style.top = `${((1 - screen.y) / 2) * 100}%`;
  $('pops').appendChild(el);
  setTimeout(() => el.remove(), 800);
  while ($('pops').children.length > 14) $('pops').firstChild.remove();
}
export function banner(big, small) {
  const b = $('banner');
  b.innerHTML = '';
  const s1 = document.createElement('small'); s1.textContent = small;
  const s2 = document.createElement('b'); s2.textContent = big;
  b.append(s1, s2);
  b.className = ''; void b.offsetWidth; b.className = 'show';
}
export function bonusFlash(sec) {
  const b = $('tbonus'); b.textContent = `+${sec} s`; b.className = ''; void b.offsetWidth; b.className = 'show';
}

// ---------- récords ----------
let KEY = 'pegote:jardin:records:v2';
export function useRecordsOf(ritmo) { KEY = ritmo ? 'pegote:jardin:ritmo:v1' : 'pegote:jardin:records:v2'; }
export function loadRecords() { try { const r = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(r) ? r : []; } catch { return []; } }
export function saveRecord(records, r, moves) {
  const list = [...records, r].sort((a, b) => b.score - a.score).slice(0, 5);
  try { localStorage.setItem(KEY, JSON.stringify(list)); if (list[0] === r) localStorage.setItem(KEY + ':ruta', JSON.stringify(moves)); } catch { /* sin almacenamiento */ }
  return list;
}
export function showRecords(el, records, mark) {
  el.innerHTML = '';
  if (!records.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Todavía no hay récords en este navegador.'; el.append(li); return; }
  for (const r of records) {
    const li = document.createElement('li');
    if (r === mark) li.className = 'new';
    const a = document.createElement('b'); a.textContent = fmt(r.score);
    const b = document.createElement('span'); b.textContent = `${fmtLen(r.cm)} · ${r.date}`;
    li.append(a, b); el.append(li);
  }
}
export function endScreen(g, isBest, records, r) {
  $('endTitle').textContent = isBest ? '¡Récord nuevo!' : 'Se acabó el tiempo';
  $('endScore').textContent = fmt(g.score);
  const stats = [
    ['Tamaño final', fmtLen(cm(g))],
    ['Cosas pegadas', fmt(g.eaten)],
    ['Mejor cadena', g.bestChain > 1 ? `${g.bestChain} seguidas` : '—'],
    ['Segundos ganados', g.bonus ? `+${g.bonus}` : '—'],
  ];
  if (g.ritmo) stats.push(['Mejor racha', g.bestStreak ? `${fmt(g.bestStreak)} a tiempo` : '—'], ['Impulso máximo', `${Math.floor(g.bestImp)} de 4`], ['Saltos', g.jumps ? fmt(g.jumps) : '—']);
  const dl = $('endStats'); dl.innerHTML = '';
  for (const [k, v] of stats) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
  showRecords($('endRecords'), records, r);
}

// modo ritmo: el impulso en cuatro casillas y cuánto multiplica los puntos
export function impulseHud(g) {
  const el = $('imp');
  if (!g.ritmo) { el.hidden = true; return; }
  el.hidden = false;
  el.querySelectorAll('.segs i').forEach((seg, i) => { seg.style.setProperty('--f', Math.max(0, Math.min(1, g.imp - i)).toFixed(3)); });
  set('impMult', g.imp >= 1 ? `puntos ${fmtMult(impMult(g.imp))}` : '');
  set('streak', g.streak >= 3 ? `racha ${g.streak}` : '');
}
let flashT = 0;
export function beatFlash(kind) {
  const b = $('imp'); b.classList.remove('hit', 'miss'); void b.offsetWidth; b.classList.add(kind);
  clearTimeout(flashT); flashT = setTimeout(() => b.classList.remove(kind), 220);
}
