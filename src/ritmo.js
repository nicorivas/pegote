// El tiempo del modo ritmo (casilla del título o #ritmo): el cubo es su propio metrónomo, como un
// resorte. Cada paso dura PASO(s, impulso): con más impulso, más rápido. La tecla siguiente va «a
// tiempo» si llega en la ventana que se abre ANTES (fracción del paso) antes de aterrizar y se cierra
// DESPUES después: el cubo sigue sin pausa y gana impulso. Rápido, la ventana se achica. Antes de la ventana la tecla igual rueda, pero fuera de tiempo; dos teclas en la
// misma ventana, también. Si la ventana se cierra sin tecla, decide main.js (auto): con la tecla
// mantenida rueda igual, en una escalera sigue bajando solo; si no, el cubo se detiene. Detenido no
// hay apuro: la primera tecla arranca sin ganar ni perder (beat 'start'), y cada PASO quieto gasta 1
// de impulso (idle). Las reglas del impulso están en sim.js; esto solo mide el tiempo.

export const ANTES = 0.45, DESPUES = 0.3;
// lo que dura un paso: sin impulso, 0,34 s con 5 cm (176 por minuto) y 0,465 s con 1,6 m; cada punto
// de impulso lo acorta un 10%: con impulso 4, 0,20 s con 5 cm (294 por minuto)
export const PASO = (s, imp = 0) => (0.34 + 0.025 * Math.log2(s)) * (1 - 0.1 * imp);

export function createRitmo({ busy, go, auto, idle, opened }) {
  let t = 0, frameAt = 0, P = PASO(1);
  let t0 = 0, t1 = null, D = P, landT = null, chain = false, wasBusy = false, buf = null, stopT = null, open = false, hit = 0;
  const R = {
    reset() { t = 0; t1 = landT = stopT = null; chain = wasBusy = open = false; buf = null; hit = 0; },
    update(dt, period, now) {
      t += dt; frameAt = now; P = period;
      const b = busy();
      if (t1 !== null && !open && t >= t1 - ANTES * D) { open = true; opened(); }
      if (wasBusy && !b && t1 !== null) { landT = t; t1 = null; }
      wasBusy = b;
      hit = Math.max(0, hit - dt / 0.25);
      if (b) return;
      if (buf) { start(buf.dir, buf.beat); buf = null; return; }
      if (chain && t - landT > DESPUES * D) {
        chain = false;
        if (auto(P)) { t0 = t; t1 = t + P; D = P; open = false; chain = true; stopT = null; } else stopT = t;
      } else if (!chain && stopT !== null && t - stopT >= P) { stopT = t; idle(); }
    },
    // una tecla; time es el timeStamp del evento (ms, el mismo reloj que performance.now)
    press(dir, time) {
      const tp = t + Math.max(0, time - frameAt) / 1000;
      if (buf) buf = { dir, beat: buf.beat === 'start' ? 'start' : false };   // dos teclas para el mismo paso
      else if (busy()) buf = { dir, beat: t1 === null ? 'start' : tp >= t1 - ANTES * D ? true : false };
      else buf = { dir, beat: chain && tp - landT <= DESPUES * D ? true : 'start' };
    },
    // lo que el juego dibuja: en qué parte del paso va, si la ventana está abierta y cómo va la tecla
    get state() {
      return {
        rolling: t1 !== null, k: t1 !== null ? Math.min(1, (t - t0) / Math.max(0.01, t1 - t0)) : 1,
        open: (t1 !== null && t >= t1 - ANTES * D) || (chain && landT !== null && t - landT <= DESPUES * D),
        buf: buf ? buf.beat : null, hit,
      };
    },
    get untilLandMs() { return t1 === null ? null : (t1 - t) * 1000; },
    get period() { return P; },
  };
  function start(dir, beat) {
    const moved = go(dir, beat, P);
    stopT = null;
    if (moved) { t0 = t; t1 = t + P; D = P; open = false; chain = true; if (beat === true) hit = 1; }
    else { t1 = null; chain = false; stopT = t; }
  }
  R.reset();
  return R;
}
