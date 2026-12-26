// El sonido, todo sintetizado con WebAudio. Arranca con el primer toque o tecla (el navegador
// no deja sonar antes) y se silencia con M.

let ac = null, out = null, muted = false;

export function unlock() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      out = ac.createGain(); out.gain.value = 0.32; out.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  } catch { ac = null; }
}

export function toggleMute() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.32; return muted; }
export const isMuted = () => muted;

function tone(f, d, { type = 'sine', v = 0.25, f2 = 0, at = 0 } = {}) {
  if (!ac || muted) return;
  const t = ac.currentTime + at;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + d + 0.03);
}

function noise(d, { v = 0.15, f = 800, at = 0 } = {}) {
  if (!ac || muted) return;
  const t = ac.currentTime + at, n = Math.floor(ac.sampleRate * d);
  const b = ac.createBuffer(1, n, ac.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; fl.type = 'lowpass'; fl.frequency.value = f; g.gain.value = v;
  s.connect(fl).connect(g).connect(out); s.start(t);
}

// rel: tamaño del objeto respecto del cubo (0..1]; chain: cuántos seguidos de la misma familia
export function pop(rel, chain = 1) {
  const f = 520 * Math.pow(2, (1 - rel) * 1.2) * (1 + Math.min(8, chain - 1) * 0.06);
  tone(f, 0.09, { type: 'triangle', v: 0.22, f2: f * 1.5 });
}
export function roll(s) { noise(0.05, { v: 0.05, f: 300 + 900 / Math.sqrt(s) }); }
export function bump() { tone(120, 0.16, { type: 'square', v: 0.08, f2: 70 }); noise(0.08, { v: 0.12, f: 400 }); }
export function grow() { [0, 4, 7, 12].forEach((k, i) => tone(392 * 2 ** (k / 12), 0.22, { type: 'triangle', v: 0.2, at: i * 0.07 })); }
export function clock() { tone(1318, 0.5, { v: 0.16 }); tone(1975, 0.6, { v: 0.1, at: 0.09 }); }
export function tick(urgent) { tone(urgent ? 1400 : 1000, 0.04, { type: 'square', v: 0.05 }); }
export function chainLost() { tone(330, 0.18, { type: 'triangle', v: 0.1, f2: 220 }); }
export function end() { [12, 7, 4, 0].forEach((k, i) => tone(392 * 2 ** (k / 12), 0.3, { type: 'triangle', v: 0.18, at: i * 0.12 })); }
export function start() { [0, 7, 12].forEach((k, i) => tone(523 * 2 ** (k / 12), 0.15, { type: 'triangle', v: 0.16, at: i * 0.06 })); }

// modo ritmo: el metrónomo (acento cada 4) y, con impulso, un bajo que sube con él
const IMP_NOTES = [0, 3, 5, 7, 10];
export function beat(n, imp) {
  const acc = n % 4 === 1;
  tone(acc ? 1568 : 1175, 0.035, { type: 'square', v: acc ? 0.045 : 0.025 });
  if (imp >= 1) tone(98 * 2 ** (IMP_NOTES[Math.min(4, Math.floor(imp))] / 12), 0.2, { type: 'triangle', v: 0.16 });
}
export function hit(imp) { tone(880 * 2 ** (IMP_NOTES[Math.min(4, Math.floor(imp))] / 12), 0.06, { type: 'triangle', v: 0.12 }); }
export function miss() { tone(190, 0.14, { type: 'sawtooth', v: 0.05, f2: 120 }); }
export function jump() { tone(392, 0.28, { type: 'triangle', v: 0.16, f2: 1175 }); }
