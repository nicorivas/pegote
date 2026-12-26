# Pegote: cómo trabajar acá

El README dice qué es y qué hay. Esto dice cómo cambiarlo rápido.

- **Primero lo que no necesita navegador.** Las reglas y el nivel son puros: `npm test` (~26 s; unos 10 son el movimiento y 14 el parque)
  prueba reglas, alcance, trampas y modelos. Un cambio en `level.js` se mira con
  `node tools/alcance.mjs` (0,2 s) antes que con capturas: dice qué no alcanza ningún tamaño y
  dónde hay rincones sin salida, con coordenadas.
- **Las capturas, de a muchas y en una imagen.** `node tools/ver.mjs <tomas…>` y leer solo
  `.capturas/hoja.png`. Para un lugar: `x,z,s[,y]`. Para la forma de un modelo: `modelos`.
- **Editar el módulo, no reescribir.** Cada archivo de `src/` tiene una sola cosa (ver la tabla del
  README); cambios chicos con Edit. Los modelos son una línea por tipo en `objects.js`, en vóxeles,
  centrados en x y z, apoyados en y = 0 y con el frente a +z: `tests/modelos.test.mjs` avisa si
  uno se sale de su caja.
- **Lo que el nivel no debe tener** (ya hay pruebas): cosas que ningún cubo alineado toca (pegadas
  a un muro o a algo grande), y lugares a los que se llega y de los que no se vuelve.
- **El modo ritmo se prueba con teclas a tiempo**: `node tools/ver.mjs "ritmo:SSSS....@96,44,1,4"`
  imprime el impulso tras cada tecla; las reglas del impulso tienen pruebas en `tests/sim.test.mjs`.
- **El movimiento se mira en tiras**: `node tools/ver.mjs "mov:E*4/0.2,_1.2"` (en `movimiento.html`,
  el mapa de prueba) da un cuadro cada 0,05 s en `.capturas/tira-N.png`; las reglas del movimiento
  tienen pruebas en `tests/movimiento.test.mjs`. La física de la grilla (`prueba/fisica.js`) es pura
  y solo mueve la base; el cubo con física (`prueba/blando.js`) se tantea sin navegador con
  `createLattice` (ladeo, alto y forma en reposo, como en las pruebas). Que la malla no se meta, no
  se pliegue ni dé tirones lo dice `node tools/revisar-mov.mjs` (36 caminos, 60 cuadros por segundo;
  `--ventana a,b` lista cada cuadro, `--plan` revisa las poses de trepar solas): correrlo antes de
  mirar tiras, y mirar las tiras de cerca (`--span 5 --cada 0.0333`).
- **Qué tan responsivo es se mide con el zigzag**: `node tools/zigzag.mjs ['{"freno":20}']` da lo
  que tardan los jugadores de `prueba/bot.js` en cinco patrones y en el camino del mapa, tocando a
  tiempo, parando en cada celda y llevando un pulso. El cubo se mueve a toques (cada tecla que baja es
  una celda; desde el 14-dic): las teclas de las pruebas y las herramientas se escriben como
  `E*4/0.2` (4 toques, uno cada 0,2 s); más rápido que ~0,18 s la cola se llena y se pierden toques.
  Los saltos solo salen en el momento justo (pasar por un centro): para probarlos, `guion('E,J,J,J')`
  de `prueba/bot.js` da las teclas con cada espacio en ese momento (`J+0.1`, tarde: falla).
  Un cambio en los valores de partida del movimiento o del cubo blando sube `PV` en
  `prueba/main.js` (si no, los guardados en el navegador de Nico los tapan) y se revisa con
  `revisar-mov.mjs`: un movimiento más brusco pliega la gelatina y la tira lejos (ladeo y alto), y
  al doblar junto a un poste la puede dar vuelta. Nico lo prueba a mano: lo que se siente (cuánto
  tarda un toque, a qué pulso sigue sin perder toques) se mide con la física sola antes de publicar.
- **El parque de plataformas** (al este del mapa de prueba, teclas 1 a 9, 0 y B) es `prueba/cosas.js`:
  puro, con el reloj del cuerpo (`map.ahora(b.t, b.mundo)` al empezar cada paso), así que las pruebas
  (`tests/parque.test.mjs`) y los guiones dan siempre lo mismo. Un camino nuevo del parque en
  `revisar-mov.mjs` parte con 0,5 s quieto: el tiempo del mundo es el del camino + 0,5. Lo que el
  cubo blando choca es `map.solido` (sin los aplastadores); la grilla usa `map.height`.
- **El rebote** (estación B, 15-dic) es lo único donde la grilla lee la gelatina: `fisica.js` decide
  el largo del salto con `b.gel`, que deja `soft.simulate` (`lectura()` de `blando.js`). Sin cubo
  blando no hay rebote, así que lo que lo prueba tiene que correr la gelatina: `correrB` en
  `tests/parque.test.mjs`, y `guion` la corre sola si parte en la estación (`B` = espacio en el fondo
  del próximo aplastón). Un cambio en `BLANDO` cambia cuánto se aplasta: revisar `hondo2` y `hondo3`
  con esas pruebas (tras saltos de 1, 2 y 3 se aplasta ~0,10, ~0,13 y ~0,16).
- **Es un juego de escritorio** (Nico, 14-dic): teclado y nada más; no se agrega ni se prueba nada
  táctil ni para teléfono.
- **El equilibrio se mide con el bot**: `node tools/equilibrio.mjs` con las constantes a comparar.
- No commitear sin que Nico lo pida. Publicar el Artifact sí (es privado): `index.html`,
  `style.css` y `src/*.js`. El de la prueba de movimiento, aparte: `movimiento.html` como
  `index.html`, `prueba/*.js` y `src/render.js`.
