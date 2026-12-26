# Pegote

Juego de arcade en three.js que Nico pidió el 2026-12-12, inspirado en lo que le gusta de
Katamari Damacy: el tiempo límite, el puntaje como meta, el estilo y sobre todo crecer de escala.
La diferencia de fondo es que **todo pasa en una grilla**: eso permite partes de puzle, donde
importa el orden en que se hacen las cosas y descubrir el orden óptimo es parte del juego.

El nombre es provisorio. El arte es propio (un jardín con su casa, su terraza y su galpón, con luz
de tarde, sombras y contorno del color de cada cosa, como en la iglesia); no copia personajes,
música ni el aspecto de Katamari.

Se juega en un Artifact privado: https://claude.ai/artifact/9R4vMCDr9vzCSxt9C4rPUi

## Versiones

- **v0** (12-dic): jardín plano, laberintos de seto, huerto y leñera; sombreado de tres tonos.
- **v1** (12-dic, tras el comentario de Nico: «se pierde el alineamiento con la grilla cuando
  crece», «el ambiente debería ser más realista», «debería haber más verticalidad»):
  - el mundo pasa a **vóxeles en 3D**; el borde del mundo es el borde de la grilla (192, múltiplo
    de 32), así que el cubo grande cabe en todas partes, y la casa y las rejas quedan afuera;
  - **alturas**: se sube un escalón de hasta el propio lado y se baja de cualquier altura;
  - **ambiente**: casa con ventanas y techo, terraza de tablas con mesa, quitasol y parrilla,
    huerto de jardineras, arenero, casa del perro, galpón con repisa y mesón, rejas, setos y
    vecinos; luz de tarde con sombras suaves, oclusión en el suelo y niebla lejana.
- **Modo ritmo** (12-dic, detrás de una casilla del título o de `#ritmo`; la versión normal no cambia). Nico
  echaba de menos el placer de Katamari de «hacer un buen movimiento» y le gustó la idea del pulso:
  moverse como un resorte (sólido) que sigue su camino si se aprieta en el momento justo, y que eso,
  junto con comer, deje llegar a lugares nuevos. Ver «El modo ritmo».
- **Mapa de prueba de movimiento** (14-dic, `movimiento.html`, aparte del juego). Nico pidió volver
  atrás y trabajar solo el movimiento, «la clave de un juego así»: atado a la grilla pero con
  dinamismo, el cubo como una gelatina o un squishy, con mucha inercia, que se deforme de forma
  exagerada al arrancar y al frenar. Ver «El mapa de prueba de movimiento».

## Las reglas

- **Eres un cubo de chicle** que rueda sobre su arista. Cada paso avanza su propio lado, así que
  el cubo siempre está en la grilla de su tamaño (x y z múltiplos del lado).
- **Lados de 1, 2, 4, 8, 16 y 32 vóxeles** (un vóxel son 5 cm: de 5 cm a 1,6 m). Cada cosa tiene
  medidas reales y se come con el lado que alcanza su medida mayor (hasta 1,25 veces el lado).
- **Alturas**: al rodar se apoya en lo más alto que no se puede comer y está a menos de un lado;
  si algo más grande queda dentro de la caja, no se mueve y el juego dice cuánto hay que medir. Lo
  que estaba encima de algo comido se cae (y si cae sobre el cubo y cabe, se pega).
- **Crecer**: al juntar `K[s] · (2s)³` de masa el cubo crece al doble en el bloque de 2s que lo
  contiene. Queda **aplazado** si no cabe, si tendría que subir o si quedaría encerrado.
- **Cadenas**: pegar seguido cosas de la misma familia (comida, juguetes, jardín, casa, bichos)
  multiplica los puntos: ×1,25 por cada una, hasta ×3. Se corta al pegar otra familia o después de
  20 pasos sin pegar nada.
- **Relojes** (de pulsera, despertador, de cocina, de pared) dan 10 a 12 segundos. La partida dura
  3 minutos más lo ganado.
- **Puntaje** = valor (volumen × factor del tipo) × multiplicador de cadena × 10. Los récords se
  guardan en el navegador (los cinco mejores, y los pasos de la mejor partida).

## El modo ritmo

Se prende con la casilla «Modo ritmo (prueba)» del título (queda guardada en el navegador) o con
`#ritmo` en la dirección. Viene apagado. Tiene sus propios récords y dura 4 minutos (rodar al pulso
es más lento que mantener la tecla).

Primera versión (metrónomo fijo, ventana de ±90 ms): Nico la encontró demasiado difícil y el cuadro
del HUD no decía cuándo apretar. La segunda versión, la actual, cambia el reloj:

- **El cubo es su propio metrónomo, como un resorte.** La tecla siguiente va **a tiempo** si llega en
  la ventana que se abre al 45% final del paso y se cierra un 30% del paso después de aterrizar: el
  cubo sigue sin pausa y gana impulso.
- **Con impulso va más rápido** (tercera versión, tras «se siente bien, pero es algo lento, y todavía
  no veo demasiado desafío»): sin impulso un paso dura 0,34 s con 5 cm (0,465 s con 1,6 m), y cada
  punto de impulso lo acorta un 10%: con 4, 0,20 s. La ventana se achica con el paso, así que
  sostener el impulso alto es lo difícil.
- **La señal está en el cubo, no en el HUD**: un marco en el suelo, en la casilla adonde va, se cierra
  durante el paso; cuando la ventana se abre, el marco y el cubo se ponen **amarillos** (blancos si
  la tecla ya llegó a tiempo, rojos si llegó antes). Suena un tic al abrirse.
- **Detenido no hay apuro**: la primera tecla arranca sin ganar ni perder. Tarde solo significa que no
  ganas; el castigo es apretar **antes** de la ventana (baja 1 de impulso) o dos teclas para el mismo
  paso (igual que antes de tiempo).
- **El impulso** (0 a 4, las cuatro casillas de arriba): +¼ por paso a tiempo, +½ si además pega
  algo, y al bajar, una casilla por cada lado de caída (hasta 2 por paso). Con la tecla mantenida el
  cubo sigue rodando pero gasta ¼ por paso; cada paso de tiempo detenido gasta 1; chocar lo pierde.
- **La racha** cuenta los pasos a tiempo seguidos (HUD desde 3, y la mejor en la pantalla final).
- **Para qué sirve** (solo en pasos a tiempo): con impulso `i` se sube un escalón de hasta
  `s + ⌊i⌋·s/2` (con 4, el triple del lado), si hay techo libre encima, y cuesta una casilla por cada
  medio lado de más; al llegar a un borde se **salta** un hueco de hasta `⌊i⌋` casillas (máximo 3)
  hacia algo de la misma altura, barriendo lo que hay a esa altura, a una casilla por casilla
  saltada; y los puntos valen `1 + ⌊i⌋/2` (hasta ×3, que se multiplica con la cadena de familia).
- **El resorte en la escalera**: después de bajar, si adelante sigue bajando, el cubo rueda solo.
  La escalera de la terraza deja el impulso casi lleno.
- Si un escalón no se puede subir, el aviso dice con cuánto impulso se sube.

Lo que el impulso abre antes de tiempo (`node tools/alcance.mjs --impulso`; es una cota, no cuenta
cómo se carga):

| Tamaño | Impulso | Qué alcanza (normalmente pide el doble) |
|---|---|---|
| 5 cm | 2 | El arenero: bolitas, dados y el reloj de pulsera. |
| 10 cm | 1 | Las jardineras: zanahorias, frutillas, tomates. |
| 20 cm | 2 | La mesa puesta (platos, tazas, fuente, reloj de cocina) y la repisa del galpón. |
| 20 cm | 4 | El mesón del galpón (radio, libro). |
| 40 cm | 1 | El mesón. |

Además, probados con `ver.mjs`: la terraza desde el pasto con 10 cm, y saltar de una jardinera a la
otra con 20 cm (impulso 2).

Dónde vive: `src/ritmo.js` (el tiempo de cada paso y el juicio de cada tecla), `move(g, dir, { beat })`,
`rest` e `impNeeded` en `src/sim.js`, y el marco del suelo y el cableado en `src/main.js`.

## El mapa de prueba de movimiento

`movimiento.html`: solo la grilla, unas alturas de prueba y el cubo de gelatina, con un panel para
afinar cada valor en vivo (se guardan en el navegador; «Copiar valores» los entrega en JSON para
pasarlos al código). Se publica aparte, en un Artifact privado:
https://claude.ai/artifact/8vgy5nxBVN57jHvnwKUQJU (slug `402f055b-dc8f-4cef-afab-98861b6a7109`).

El cubo **se desliza** por la grilla; ya no rueda sobre su arista (rodar y además ser gelatina era
demasiado caos para leer). Sigue atado a la grilla: siempre termina quieto en el centro de una
celda. Mide 0,84 de ancho y de fondo (y 1 de alto), para no rozar los muros (pedido de Nico, 14-dic).

- **A toques** (pedido de Nico el 14-dic en la noche: «lo mejor es que no se pueda dejar apretada
  una tecla para moverse continuamente, cada movimiento debe ser un toque de tecla. esto lo hace más
  rítmico, tiene un mejor feeling, y da más sentido a la grilla»). Cada tecla que baja es una
  celda, y mantenerla no repite: la página no cuenta las repeticiones del teclado. Es un juego de
  escritorio, con teclado (Nico, 14-dic: «deja de pensar en teléfono»): la prueba no tiene nada
  táctil. Un toque sale a `arranque` (4 celdas/s),
  frena con `freno` (30 celdas/s²) hasta ¾ de esa velocidad y para justo en el centro: 0,26 s.
- **Los toques que llegan mientras se mueve quedan en cola** (hasta `cola` = 2 por adelantado; los
  que sobran se pierden) y se hacen en orden, sin parar entre medio. Hacia el mismo lado sigue y
  acelera (`acel`, 20) hasta `vmax` (5,5). De lado dobla en ese centro sin parar, a `curva` × la de
  arranque (1,2: 4,8 celdas/s); si viene más rápido, frena tarde con `freno` lo justo. La contraria,
  o de lado donde no se puede doblar, para en el centro y sale de nuevo al tiro. Sin otro toque en
  cola, para en el centro siguiente. El pulso más rápido que sigue sin perder toques es uno cada
  0,17 s en línea recta y uno cada 0,2 s en el zigzag (al doblar baja a 4,8). El juego de valores
  «Paso a paso» (`curva` 0, `cola` 1) hace de cada giro un paso aparte.
- **En el aire** sigue avanzando si el toque siguiente va hacia el mismo lado; si no, deja de avanzar
  en el centro y cae derecho: ocho toques son ocho celdas también al caer de una meseta. **Recién
  caído no trepa**: si el toque siguiente lo hace trepar antes de `rehace` (0,15 s) desde que
  aterrizó, para en el centro, se rehace y trepa con ese mismo toque (si no, la gelatina empezaba a
  trepar todavía aplastada: un tirón de 2242).
- **Chocar aturde**: después de un golpe queda quieto `aturde` × la velocidad del golpe (0,04 s por
  celda/s: 0,22 s a toda velocidad); los toques que lleguen mientras tanto esperan en la cola. Sin
  eso, un muro era el mejor freno para doblar. Quieto contra un muro, cada toque choca una vez.
- **Antes de los toques** (14-dic, de la mañana a la noche) se mantenía la tecla: un toque de hasta
  0,22 s era una celda, mantener aceleraba, al soltar se deslizaba con `roce` hasta un centro, de
  lado doblaba sin parar con el giro anotado, y la contraria frenaba con `cambio`, esperaba `pausa` y
  salía con `salida` y `rampa`. Esos valores ya no existen.
- **El zigzag** mide qué tan rápido se dobla. `node tools/zigzag.mjs` hace recorrer cinco patrones en
  el suelo plano y el camino pintado del mapa a los jugadores de `prueba/bot.js`, que tocan de tres
  maneras: a tiempo (la celda siguiente apenas cabe en la cola: lo mejor posible), parando en cada
  celda (toque, para, toque) y llevando el pulso (un toque cada T s). En segundos (las tres primeras
  columnas, con la tecla mantenida: pasando de una tecla a la otra / soltando entre medio / en línea
  recta; la última, a toques: a tiempo / parando / en línea recta):

  | Patrón | Mañana del 14-dic (con inercia) | Tarde (para y sale al tiro) | Noche (dobla sin parar) | A toques |
  |---|---|---|---|---|
  | Escalera de 1 (12 celdas, 11 giros) | 8,37 / 3,65 / 2,14 | 3,38 / 3,45 / 2,04 | 2,47 / 3,50 / 2,02 | 3,01 / 3,10 / 2,23 |
  | Onda de 2 y 1 (18 celdas, 11 giros) | 11,00 / 5,10 / 3,06 | 4,34 / 4,68 / 2,97 | 3,39 / 4,63 / 2,95 | 3,55 / 4,65 / 3,33 |
  | Onda de 5 y 2 (28 celdas, 7 giros) | 10,81 / 6,42 / 4,60 | 5,41 / 5,82 / 4,51 | 5,05 / 5,70 / 4,49 | 5,23 / 7,23 / 5,17 |

  A toques, cada giro tocado a tiempo cuesta 0,01 a 0,07 s; parar en cada celda cuesta ~0,26 s por
  celda. El camino pintado está abajo de todo, solo (el mapa creció de 22 a 30 filas para que nada
  le quede a menos de cuatro: al lado del muro y de los bloques, al pasarse se subía a ellos): 30
  celdas, de (2, 25) a (22, 26), con 18 giros. A toques, el bot lo hace en 5,69 s tocando a tiempo y
  en 7,49 parando en cada celda; llevando el pulso, en 5,90 s con un toque cada 0,2 s, 7,31 cada
  0,25 y 8,66 cada 0,3 (más rápido que 0,2 la cola se llena, se pierde un toque y se sale del
  camino). En la página, G lleva a su salida (la celda rosada): el cronómetro parte al salir hacia
  la segunda celda, se anula si sale del camino y para quieto en la coral; abajo a la izquierda
  quedan el último tiempo, el mejor (guardado en el navegador; empezó de cero con los toques) y el
  del bot con los valores de ahora, que se recalcula al mover el panel.
- **Lo que cuesta en la gelatina**: con el movimiento brusco se tira lejos. Con los toques, al doblar
  a toda velocidad junto a un poste la tapa se ladeaba contra él y la malla se daba vuelta (pliegue
  −0,23 en el camino de los postes). Subí «Memoria de su forma entera» de 150 a 350, lo mínimo que
  lo deja con margen: pliegue 0,19 ahí y 0,29 o más en el resto; el ladeo en los giros bajó de 0,88
  a 0,73 celdas y en el zigzag de 0,95 a 0,85 (alto mínimo 0,60). Con 550 se calma más (0,51 en los
  giros), pero es menos gelatina. `revisar-mov.mjs` mide ladeo y alto en cada camino.
- **Saltar con espacio, solo a tiempo** (pedido de Nico el 14-dic en la noche: «con espacio se
  debería saltar, y el salto debería depender de si se apreta exactamente en el momento en que está en
  el centro del cuadrado. los cuadrados del piso se deberían iluminar cuando se pisan, con un brillo
  peak en el momento exacto. si salto en el peak es más rápido la primera vez, la segunda vez salto
  dos, la tercera puedo saltar tres horizontales»). La primera versión tenía además un salto lento
  para el espacio fuera del momento; Nico lo probó: «funciona muy mal el salto. no debería saltar más
  si se apreta más, sólo si se apreta justo en el momento. y me fue imposible saltar un gap en
  altura». Quedó así:
  - El momento justo es cuando la base pasa o llega a un centro. Espacio a menos de `ventana`
    (0,06 s) de ese momento, antes o después, salta. Fuera del momento **no salta**: corta la racha y
    ningún espacio vale hasta que pase el momento siguiente, así que apretar sin parar no sirve
    (antes, cada espacio saltaba, y andando rápido —un centro cada 0,18 s— con 0,08 s de margen casi
    cualquier espacio caía en uno). Quieto hace rato no hay momento: se salta tocando una flecha y
    apretando espacio al llegar.
  - Los saltos seguidos (cada uno a menos de `racha`, 0,8 s, del aterrizaje del anterior) van más
    lejos: el primero, una celda en `salto1` (0,26 s); el segundo, dos en `salto2` (0,4 s); el
    tercero y los que siguen, tres en `salto3` (0,5 s). Tocando → y saltando a tiempo en cada
    aterrizaje, diez celdas en 1,93 s; andando a toques lo más rápido posible, 1,87 s: los saltos no
    ganan tiempo en plano, ganan zanjas y escalones.
  - El salto es un arco con gravedad `gsalto` (32) que tiene que pasar por encima de todo lo que hay
    entre medio, con el ancho del cubo; si el largo que toca no pasa, salta menos, y si ninguno pasa,
    choca. Avanza parejo: cruza zanjas y llega arriba de un escalón que está a dos celdas, pero no
    pasa nada pegado adelante (el canto lo toca al tiro). Con subir primero pasaba más cosas, pero la
    gelatina se daba vuelta al aterrizar (pliegue −0,00 cruzando una zanja de dos).
  - En el aire del salto los toques esperan en la cola y siguen al aterrizar; un espacio en el aire
    vale para el aterrizaje si está a menos de `ventana` de él.
  - **El brillo del piso**: cada celda se ilumina al pisarla (un relleno y un marco hasta su borde,
    que se ve alrededor del cubo), sube mientras llega y tiene el máximo en el momento justo; dentro
    del margen es amarilla, fuera, rosada. Se apaga en 0,3 s aunque se quede encima. La del
    aterrizaje se enciende mientras vuela. Abajo a la izquierda, junto a la velocidad, dice cada salto
    («●● 2 celdas», un punto por salto de la racha) o «fuera de tiempo», y cuán temprano o tarde fue el
    espacio en centésimas («temprano 4 cs»), para afinar la mano y el margen.
  - **Las zanjas del mapa** (el «gap en altura» que no se podía saltar) quedaron a la medida de la
    racha: una meseta de 1 de x = 15 a 17 y celdas sueltas en 19, 22 y 25, con zanjas de una celda
    (18) y de dos (20–21 y 23–24). Quieto en 15, un toque → y cuatro espacios a tiempo (al llegar y
    en cada aterrizaje) saltan 1, 2, 3 y 3 celdas y caen en 17, 19, 22 y 25. Antes la meseta era de
    otra forma, y la única manera de cruzar la primera zanja era un salto justo y otro, sin margen
    para fallar: el espacio fuera de tiempo hacía un salto lento de una celda, adentro de la zanja.

  Cuántas celdas salta cada uno según lo que tiene adelante («en 1» es la celda de al lado, «en 2»
  la siguiente; las rejas van en el borde; «no» es que choca):

  | Salto | Nada | Reja de 0,5 pegada | Medio bloque en 1 | Reja de 0,5 entre 1 y 2 | Medio bloque en 2 | Escalón de 1 en 2 | Escalón pegado |
  |---|---|---|---|---|---|---|---|
  | 1.º | 1 | no | no | 1 | 1 | 1 | no |
  | 2.º | 2 | no | no | 1 | 2 (arriba) | 2 (arriba) | no |
  | 3.º y siguientes | 3 | no | no | 3 (la pasa) | 2 (arriba) | 2 (arriba) | no |

- **Trepar** (pedido de Nico el 14-dic: «en vez de saltar, podría estirarse harto hacia arriba y
  luego girar la cabeza… al caer en la nueva altura quedaría al revés»): subir un escalón de 1 es
  un tramo que dura `trepar` (0,9 s) aunque se suelte la tecla. El cubo con física se estira hacia
  arriba (`estiron`), se arquea por encima del canto, apoya la cabeza arriba del escalón y trae la
  cola por encima: queda **de cabeza**. Trepando al este o al oeste la cara queda al revés; al norte
  o al sur pasa a la cara de atrás. Dos escalones seguidos lo dejan derecho otra vez. Después sigue
  con `subir` × la velocidad de arranque. Choca con lo que suba más de 1, y al salir de un borde cae con
  gravedad sin perder el impulso horizontal.
- **Medios bloques y rejas** (pedido de Nico el 14-dic: «agrega bloques de media altura y cómo los
  sortearía el cubo, y también rejas»). Las alturas van de media en media, y las rejas son
  obstáculos flacos en el borde entre dos celdas a la misma altura, de 0,5 o de 1. La regla es una
  sola: lo que mide medio se pasa **encaramándose** y lo que mide uno, **trepando**.
  - Medio escalón o reja de 0,5: se encarama como una oruga, en `encaramar` (0,6 s) y sin darse
    vuelta. Levanta el frente, lo adelanta por encima del borde y lo apoya del otro lado; queda
    estirado y aplanado (no gana volumen), y después trae la cola.
  - Escalón de 1 o reja de 1: trepa dándose vuelta, como arriba. Una reja de 1 la pasa como un salto
    de espaldas sobre una varilla: se inclina por encima, despega la cola, pasa arqueado sobre la
    reja, apoya la cabeza del otro lado y la cola cae encima. Mientras va arqueado adelgaza a
    `flaco` (0,6) para no ganar volumen.
  - Una reja de más de `escalon`, o un escalón de 1,5, lo hace chocar. En el aire las rejas atajan
    como un muro, salvo que vaya por encima.
  - El cubo animado (el de antes) no sabe pasar rejas: las salta.

**El cubo con física** (el de partida, desde el 14-dic, cuando Nico preguntó si era física de verdad
o animación y propuso que la fuerza viniera de abajo): una red de 4×4×4 partículas unidas por
resortes (a lo largo de los ejes, en diagonal y salteados), con gravedad, con el volumen de cada
celda cuidado por una presión y una memoria débil de su forma entera. La grilla solo mueve **la
base**, pegada al suelo con un resorte firme; lo demás lo arrastran los resortes. Así, sin ninguna
animación: arriba llega tarde al arrancar, se pasa al frenar y oscila;
al subir un escalón el suelo lo empuja desde abajo; al salir de un borde se arrastra por el canto y
cae ladeado (en el aire la base se suelta); al aterrizar la base para y lo de arriba sigue (se aplasta
y se ensancha); contra un muro las partículas chocan con la celda vecina. Lo único agregado: quieto
contra un muro, un empujón a la masa (`empujon`), porque ahí la base no se mueve. Al trepar, los
músculos: la forma que la gelatina quiere tener pasa a ser una pose planeada que cambia en el tiempo
(de pie, estirada, arqueada con la cabeza arriba, dada vuelta) y una fuerza (`musculo`) la lleva
hacia allá; el atraso, el temblor, el peso y el roce con el canto siguen siendo física. Al terminar,
las partículas se renombran (la capa que quedó abajo es la nueva base) y la malla sigue pegada a las
mismas: por eso se ve dada vuelta. Para que en reposo
sea un cubo y no un flan caído, al empezar se calculan los largos de reposo que lo dejan cúbico bajo
su peso. La malla se deforma con las 64 partículas a la vez (deformación libre de Bézier: suave,
sin pliegues). Cuesta ~0,9 ms por cuadro en el plano y ~1,1 ms junto a un canto (medido en Node en
el M2: 5 a 7% de un núcleo a 60 cuadros por segundo).

**Cuadro a cuadro, sin meterse ni plegarse** (pedido de Nico el 14-dic: «mejora las animaciones, la
detección de colisiones, los movimientos, para que no haya intersección, o artefactos en la
geometría del cubo (veo una cuando sube un nivel)»). `node tools/revisar-mov.mjs` recorre 36
caminos del mapa (14 en el parque, 3 de ellos en el rebote) a 60 cuadros por segundo, sin navegador, y mide en la malla (lo que se ve, no las
partículas) cuánto se mete en un bloque, el suelo o una reja, si se pliega (el volumen local
respecto del de reposo; bajo 0, la malla se da vuelta) y el tirón (la mayor aceleración de un
vértice). Lo que encontró y cómo se arregló:

| Qué se veía | Por qué | Ahora |
|---|---|---|
| Al trepar, una arruga en la cara de adentro y la malla 7 cm dentro del canto | La pose planeada ponía las partículas sobre la curva, y la malla (la curva de Bézier de las partículas) cortaba por dentro y se doblaba sobre sí misma | Las partículas son los puntos de control de la forma: la malla sigue la curva justa. Trepar es una vuelta de carnero con 6 poses clave entre las que se interpola suave (cúbica monótona); pliegue mínimo 0,33 |
| Al darse vuelta, la malla 3 cm dentro del piso | La red quedaba 3 cm adentro de la malla, y la malla se salía de las partículas | La red abarca la malla entera |
| Junto a un canto o una reja, la malla cortaba la esquina (hasta 17 cm, al frenar después de caer) | Solo chocaban las partículas; entre dos partículas que están afuera, la malla pasa por adentro | Cerca de algo más alto, cada vértice de la malla choca; el que se mete se saca repartiendo la corrección entre sus partículas (~0,2 ms por cuadro) |
| Al caer contra un escalón, subía de golpe hasta 2,5 | La grilla dejaba entrar a una celda más alta mirando la altura en el centro de la anterior, no en el borde | En el aire calcula a qué altura llega al borde: si no pasa, choca y cae |
| Tirones al apoyar la cabeza, al despegar sobre una reja y al empezar a trepar andando | Tramos del plan muy cortos; el músculo colgaba bajo el plan y llegaba tarde; el agarre se prendía de golpe | Tramos más largos; el músculo sostiene su peso y pone la aceleración planeada de antemano; el agarre entra y sale en un tramo; al empezar, el plan parte desde la pose y la velocidad con que llega (`MEZCLA`, 0,05 s) |
| Al caer de un medio bloque andando, chocaba en el aire con la celda siguiente, aunque era del mismo alto que el piso al que caía | En el aire, la grilla calculaba la caída hasta el borde siguiente y daba bajo el piso | Una celda que no es más alta que la que tiene abajo se pasa siempre: si aterriza antes, sigue andando |
| Un camino daba distinto solo o después de otros (el escalón lanzado: tirón 2242 solo, 606 en la tanda) | El plan de trepar es uno para todo el módulo y recordaba el número del último escalón; tras volver a empezar, el primero tiene el mismo número y se saltaba la mezcla de entrada (también en la página, tras R) | `reset` olvida el número. El tirón de 2242 era real: trepar apenas aterriza; ahora para y se rehace (`rehace`) y da 707 |

Medido así (antes → ahora): lo que se mete, de 7 cm al trepar, 17 cm junto a un medio bloque y
50 cm al caer contra un escalón → 2 mm o menos; el pliegue, de −0,16 al trepar y −0,94 al caer
(la malla dada vuelta) → 0,29 o más al trepar o pasar rejas y 0,19 al caer de 4 contra un escalón;
el tirón, de 670 al trepar, 980 al pasar una reja de 1 y 7000 cuando la grilla lo subía de golpe →
205 al trepar, 400 en las rejas y 430 encaramándose. Los aterrizajes siguen dando 800 a 1000 (y
530 si se encarama justo al aterrizar): es el golpe de caer, y se ve como aplaste. `npm test` repite la revisión en 9 caminos (escalón, medios bloques, rejas, caída contra un escalón, el zigzag, los postes, saltos seguidos, las zanjas saltando y un salto arriba de un escalón). Los saltos: pliegue 0,45 o más, tirón 605 al aterrizar del de tres (como una caída), nada se mete.

Con el movimiento más responsivo (14-dic en la tarde), la gelatina se pellizcaba en una esquina de
abajo al doblar en el zigzag (pliegue 0,08; en los giros, 0,18): al frenar en seco y salir de lado,
se ladeaba tanto que la capa de encima de la base bajaba hasta el suelo. Ahora cada capa queda al
menos 0,35 × su alto por encima de la de abajo (si se acercan, quedan con la velocidad media: un
choque blando) y el pliegue vuelve a 0,39 en el zigzag y 0,40 en los giros. El cuerpo no se mete
en nada; los ojos y la boca, láminas 6 mm por fuera de la red que no chocan (empujar la red desde
ellos la descompone), se meten hasta 1 cm al rozar un bloque: `revisar-mov.mjs` los mide aparte
(«la cara»). Si la red explota (pasa con valores fuera del panel), `advance` lo dice en vez de
colgarse.

Sus valores: `corte` (cuánto se ladea), `rigidez` (cuánto se aplasta), `volumen`, `amort`,
`agarre` (la base al suelo), `peso`, `tope` (hasta dónde se deja aplastar) y `memoria`. Por debajo
de `corte` 300 o `volumen` 300 la red puede quedar doblada sobre sí misma: el panel no baja de ahí y
hay una prueba de los extremos.

**El cubo animado** (la primera versión, para comparar): tres resortes que patean los cambios de
velocidad, más un estirón con la velocidad y un saltito por celda. Nico notó una expansión rara al
apretar la tecla: era el aplaste del arranque y el estirón, que no venían de ninguna fuerza.

Detrás de un muro se ve la silueta del cubo. Hay cuatro juegos de valores: «Gelatina» (el de
partida), «Paso a paso» (cada giro para y sale), «Squishy (pesado)» y «Firme». Los valores guardados
en el navegador llevan versión (`PV` en `prueba/main.js`, hoy 5; de la 4 se conserva todo menos el margen del salto): al cambiar los de partida se sube,
y los guardados con la anterior se ignoran (los del movimiento y, desde la 4, los del cubo blando;
los del cubo animado se conservan).

### El parque de plataformas

Pedido de Nico el 14-dic: «agrega plataforma que se muevan, elementos que hagan daño y se muevan, y
todo lo que se te ocurra típico de plataformers para ver cómo funciona el movimiento en distintos
casos». Al este del mapa, pasando un muro con dos puertas, hay diez estaciones; las teclas 1 a 9 y 0
llevan a la bandera de cada una, y abajo en la página dice qué probar en la estación donde está el
cubo. La undécima, el rebote (tecla B, 15-dic), tiene su propia sección más abajo.

| Tecla | Estación | Qué prueba |
|---|---|---|
| 1 | Plataformas | Dos plataformas que van y vienen sobre la lava (a 2 y a 3,5 celdas/s). Se sube cuando para, o recién partida, o cayéndole encima con un salto mientras pasa (a menos de `AGARRA` = 0,3 de una celda). Encima, la lleva: los toques y los saltos esperan a que pare. |
| 2 | Ascensores | Dos columnas que suben de 0 a 3 junto a una meseta; el cubo va con el piso. |
| 3 | Baldosas | Arriba, baldosas que tiemblan 0,45 s al pisarlas y caen (vuelven a los 2,5 s). Abajo, dos grupos que se turnan cada 0,9 s y parpadean antes de irse: un toque por compás. |
| 4 | Cintas | Quieto, la cinta lo lleva a 2,5 celdas/s (a la lava); de lado se cruza; en contra anda lento. |
| 5 | Hielo | No acelera, no frena ni dobla: sigue hasta un bloque (choca) o hasta salir de la pista; los toques esperan. |
| 6 | Resortes | Pisarlo andando lanza tres celdas: a una meseta de 2, a otro resorte, arriba de un muro de 3. |
| 7 | Pinchos | Arriba, pinchos que suben en ola; abajo, fijos, que los saltos seguidos pasan. |
| 8 | Sierras | Cuatro que cruzan el camino y una que va y viene por él (saltándola pasa la mitad de las veces; andando, nunca). |
| 9 | Aplastadores | Bloques que caen de golpe por turnos; abajo son un muro (choca), arriba se pasa por debajo. |
| 0 | Bichos | Van y vienen: tocarlos golpea, caerles encima de un salto los aplasta (vuelven a los 4 s). |
| B | Rebote | El largo del salto sale de cuánto se aplasta la gelatina (ver «El rebote»). |

Cómo funciona:

- **El mundo lo lleva el reloj del cuerpo** (`prueba/cosas.js`, puro). Cada paso empieza con
  `map.ahora(b.t, b.mundo)`, y desde ahí `map.height(x, z)` dice el alto de cada celda en ese
  instante. Lo que el cuerpo ya hizo (baldosas pisadas, bichos aplastados, la última bandera) vive en
  `b.mundo`: cada cuerpo tiene su mundo, y una prueba o un guion ven siempre lo mismo.
- **El piso que cambia.** Quieto, el cubo va con el piso si baja o sube de a poco (5 celdas/s); si se
  va de golpe, cae. Andando, pasada la mitad del tramo va con el piso de adelante o cae si se fue;
  antes de la mitad, si adelante se alzó algo (un aplastador), rebota a su celda. Un salto que llega
  a donde ya no hay nada sigue cayendo; un salto hacia la lava apunta a la altura de donde sale, por
  si pasa una plataforma.
- **Encima de una plataforma** la grilla del cuerpo va corrida con ella (`b.ox`, `b.oz`); al parar,
  vuelve a calzar con la del mapa. Si se subió mientras viajaba, se acomoda a su centro en 0,12 s.
- **Lo que golpea** (cajas un poco más chicas que lo que se ve) cuenta un golpe, lo deja inmune
  `inmune` s (parpadea) y lo empuja una celda atrás en `empuje` s, salvo hacia la lava (entonces en
  el lugar). En el aire, trepando o en una plataforma que viaja, solo lo cuenta.
- **La lava**: bajo -0,4 se quema, se hunde y a los `renace` s vuelve a la última bandera que pisó
  (o a donde empezó). La página cuenta golpes y caídas.
- **El cubo blando** choca con `map.solido`, que es el mapa sin los aplastadores: si la red los
  tomara por muro, sacaría las partículas por encima del bloque y explotaría. El aplastador se dibuja
  apoyado sobre el cubo mientras el golpe lo saca.

Lo comprueban `tests/parque.test.mjs` (21 pruebas: cada estación con tiempos exactos, y la malla
cuadro a cuadro en once caminos del parque) y catorce caminos de `revisar-mov.mjs`.

### El rebote (estación B)

Nico, el 15-dic: «todavía estamos muy lejos de algo novedoso... qué podríamos hacer con un objeto
del héroe que sea también una simulación física?». La propuesta fue que el estado de la gelatina
decida lo que se puede hacer: la grilla decide dónde está el cubo; la gelatina, cuánto puede. Hasta
ahí la gelatina solo seguía a la grilla, y dos cubos en la misma celda, uno aplastado y otro
estirado, podían hacer lo mismo. Nico eligió empezar por el rebote («arma el rebote en el parque»).
Lo que seguiría, si se siente bien: que lo que se pega pese (más masa, ciclo más lento) y sacudirse
para soltarlo.

Rige en la estación B, o en todo el mapa con el valor «El salto sale del rebote en todo el mapa» del
panel (`rebote`). Afuera, los saltos son los de siempre (la racha da 1, 2 y 3).

- **El largo lo da el aplastón.** Al aterrizar, la gelatina se aplasta y rebota. El fondo de cada
  aplastón, cuando deja de aplastarse y empieza a estirarse, es un momento justo: espacio a menos de
  `ventana` (0,06 s) de un fondo rebota. Lo que se acortó la columna de la base a la tapa da el largo:
  menos de `hondo2` (0,08), una celda; desde `hondo2`, dos; desde `hondo3` (0,115), tres.
- **Lo mide el cubo blando**: `lectura()` de `blando.js` da el largo de la columna y el ancho en x y
  en z, con cuánto cambian. La página la deja en `b.gel` después de cada paso, y `fisica.js` la lee en
  el siguiente: lo que se ve es lo que cuenta. Con el cubo animado no hay rebote.
- **En el aire de estos saltos, la gelatina se suelta al bajar** (`bodyContext`). Pegada a la base
  todo el arco, la base le frenaba la caída: tras un salto de 1 se aplastaba 0,08 y tras uno de 3,
  0,13, muy poco para distinguirlos. Suelta desde lo más alto del arco, se aplasta ~0,10 tras un
  salto de 1, ~0,13 tras uno de 2 y ~0,16 tras uno de 3; al caer de una meseta de 1 o más, 0,31 o
  más. Por eso en plano la cadena sigue siendo 1, 2, 3, 3, y caer de alto da tres al tiro. El margen
  entre un salto de 1 y uno de 2 es chico (0,10 contra 0,13, con `hondo3` al medio): apretando
  0,05 s tarde, el salto de 2 aplasta 0,127, todavía tres.
- **Cuándo llega el fondo** lo dice el cubo: tras un salto, de 0 a 0,05 s después de aterrizar (la
  gelatina suelta toca el suelo un poco antes que la grilla, y un fondo hasta 0,03 s antes del
  aterrizaje también cuenta); tras caer de un borde, ~0,1 s. Apretar al aterrizar después de una
  caída es 0,1 s temprano: falla. Un espacio dado antes del fondo espera a que llegue, y ahí se ve si
  estuvo a tiempo.
- **Pasado el fondo, el siguiente es más chico**: ~0,2 s después, de 0,04 a 0,07 (una celda); los
  de menos de 0,04 ya no son momentos. Lo que dura la gelatina rebotando (hasta 0,7 s) hace de racha.
- **Contra un muro**: chocar con velocidad (no un toque estando quieto) la aplasta de lado, y espacio
  en el fondo de ese aplastón (~0,07 s después del choque) rebota hacia atrás, aunque esté aturdido.
  De lado es más firme (a toda velocidad se aplasta ~0,08), así que cuenta × `muro` (2,5): rebota
  tres celdas. Había propuesto rebotar con la flecha contraria; quedó con espacio, para que espacio
  sea siempre soltar el rebote y la flecha contraria siga siendo dar la vuelta.
- **El brillo del piso** tiene su máximo en el fondo: primero en el esperado (0,03 s tras un salto,
  0,09 tras una caída, 0,065 tras un choque) y, cuando llega, en el que midió el cubo. Abajo dice,
  por ejemplo, «rebote · 3 celdas · aplastado 0,32 · en el momento».
- En una plataforma que viaja no rebota (como no salta).

| Fila de la estación | Qué se prueba |
|---|---|
| Arriba | Una meseta de 1 y 2; al bajar hacia el este cae 2 (se aplasta 0,32) y el rebote de 3 cruza dos celdas de lava. Desde el plano no se puede: el primer salto es de una celda |
| Al medio | Salto de 1 y rebotes de 2, 3 y 3 sobre zanjas de lava de 1 y de 2 |
| Abajo | Un muro de 3: correr contra él, rebotar 3 hacia atrás y, al caer, otra vez sobre dos de lava |

Lo comprueban seis pruebas de `tests/parque.test.mjs` (con la gelatina corriendo como en la página:
`correrB`), entre ellas las zanjas del mapa con el rebote prendido, y tres caminos de
`revisar-mov.mjs` (`rebote-caida`, `rebote-cadena`, `rebote-muro`: la malla no se mete, pliegue 0,34
o más). En la página, los tres caminos terminan donde en Node. El `guion` de `prueba/bot.js` juega
con la gelatina cuando parte en la estación: «J» después de aterrizar o chocar es el próximo fondo,
y «B» es el fondo del próximo aplastón aunque no haya empezado (al bajar de un borde, al correr
hacia el muro).

| Archivo | Qué es |
|---|---|
| `movimiento.html` | La página: panel de valores, ayuda, import map. |
| `prueba/fisica.js` | El movimiento a toques, puro: la cola de toques (`pedir`), velocidad, frenar en un centro, doblar, subir, caer, chocar, saltar (`saltar`, `proximoCentro`: cuál es el próximo momento justo) y el rebote (`reboteAqui`; el aplastón y sus fondos, leídos de `b.gel`). Emite eventos. |
| `prueba/blando.js` | El cubo con física: la red de partículas, sus resortes, choques con el mapa (de las partículas y de la malla), el pretensado, las poses de trepar y encaramarse, y la malla. `lectura()` es lo que lee el rebote (`simulate` la deja en `b.gel`). |
| `prueba/gelatina.js` | El cubo animado (el de antes), para comparar. |
| `prueba/mapa.js` | El mapa de prueba y sus zonas (escalera, escalones sueltos, muro con hueco, postes, zanjas, pirámide, medios bloques, rejas, el zigzag, el parque); `fence(x, z, d)` dice qué reja hay al salir de una celda; `ZIGZAG`, las celdas del camino pintado; `ESTACIONES`, el dibujo de cada estación del parque (una letra por celda) y lo que se mueve en ella; `base(x, z)`, el alto sin lo que se mueve. |
| `prueba/cosas.js` | Lo del parque, puro: plataformas, ascensores, baldosas, pinchos, sierras, aplastadores, bichos, cintas, hielo, resortes y banderas, en función del tiempo; `ahora(t, mundo)` deja el mapa en ese instante, `peligro(caja)` dice qué lo golpea, `solido` es lo que choca el cubo blando. |
| `prueba/cosas3d.js` | El dibujo del parque (lava, carteles, lo que se mueve), desde `map.est` y `b.mundo`. |
| `prueba/bot.js` | Los jugadores de prueba: recorren un camino de tramos rectos tocando a tiempo, parando o a un pulso y dicen cuánto tardan (la página, `tools/zigzag.mjs` y las pruebas); `teclas('E*3/0.2,_1')` lee las teclas escritas (J es espacio); `guion('E,J,J')` da las teclas con cada espacio en el momento justo (`J+0.05`, 0,05 s tarde; en el rebote juega con la gelatina, y `B` es el fondo del próximo aplastón). |
| `prueba/main.js` | Une todo: suelo con grilla, el brillo de lo que pisa, el zigzag y su cronómetro, cámara, teclas (1 a 9, 0 y B: las estaciones del parque), panel, el cubo elegido; `window.mov` para probar (`tocar(d)` es un toque, `saltar()` espacio; `pasos(tecla, n)` avanza n pasos de 1/240 s exactos, con 4 = espacio; `zigzag()` da el cronómetro). |
| `tests/movimiento.test.mjs` | Las reglas del movimiento y del cubo con física (entran en `npm test`). |
| `tests/parque.test.mjs` | El parque, estación por estación (entra en `npm test`). |

Para mirar el movimiento sin manos: `node tools/ver.mjs "mov:E*4/0.2,_1.2"` detiene el tiempo, da
cuatro toques al este, uno cada 0,2 s, espera 1,2 s y junta un cuadro cada 0,05 s (`--cada`) en
`.capturas/tira-N.png`; `mov:@6,2:E*3,_1.0` parte en esa celda (ahí, caer de la meseta y chocar); `--span 5` acerca la
cámara y `--desde 0.6` saca cuadros recién desde ese segundo (con `--cada 0.0333`, uno cada dos
cuadros). Para revisar sin mirar: `node tools/revisar-mov.mjs` (todos los caminos),
`… escalon-E --ventana 0.4,0.7` (cada cuadro de ese tramo), `… --plan` (las poses planeadas solas,
fase por fase, con su propio tirón). Para medir qué tan responsivo es: `node tools/zigzag.mjs`
(con un JSON de valores a probar: `node tools/zigzag.mjs '{"freno":20}'`).

Para publicar: `movimiento.html` como `index.html`, `prueba/*.js` y `src/render.js` con sus rutas,
en el Artifact «Pegote · prueba de movimiento».

## La verticalidad y el orden

| Lugar | Para quién | Cómo |
|---|---|---|
| Bajo la terraza | 5 y 10 cm | Por los huecos del zócalo; ahí está el anillo de oro. Adentro no se crece. |
| La terraza | desde 20 cm | Por la escalera (peldaños de 1) o subiendo el borde con 20 cm. |
| La mesa puesta | 40 cm | Desde la terraza a la silla y de la silla a la mesa: platos, teteras, el reloj de cocina. |
| Las jardineras | 20 cm | Desde el saco de tierra al pie de cada una. |
| La casa del perro | hasta 20 cm | La puerta deja pasar 20 cm; adentro hay un despertador. |
| La repisa del galpón | 40 cm | Desde el tambor; el reloj de pared está ahí. A 80 cm, directo. |
| El mesón | 80 cm | Directo desde el piso. |

## Qué hay acá

| Archivo | Qué es |
|---|---|
| `index.html`, `style.css` | La página: HUD, pantallas (título, pausa, fin), import map de three.js 0.170.0 (jsDelivr). |
| `src/level.js` | El jardín, puro y con semilla fija: tipos (medidas, familia, valor), muebles por partes, estructuras y reparto. |
| `src/sim.js` | Las reglas, puras: rodar con alturas, pegar, caer, crecer, cadenas, puntaje, y el impulso del modo ritmo. |
| `src/ritmo.js` | El tiempo del modo ritmo: cuánto dura un paso, la ventana y el juicio de cada tecla. |
| `src/bot.js` | El bot codicioso: equilibra el nivel y juega detrás del título. |
| `src/objects.js` | Los modelos (73 tipos, cada uno en su caja), los muebles, las estructuras por piezas, la casa, las rejas, lo de afuera y el cubo. |
| `src/render.js` | Luz, sombras, cielo, niebla y la tinta (tres pasadas). |
| `src/ground.js` | El suelo: colores por zona, oclusión desde los vóxeles, grano y la grilla del tamaño actual. |
| `src/world.js` | Las mallas del mundo y lo fantasma (lo que tapa al cubo). |
| `src/player.js` | El cubo: rodar, subir, caer, crecer, pegar en la cara que tocó. |
| `src/hud.js` | HUD, avisos y récords. |
| `src/main.js` | Une todo: fases, cámara, entrada, bucle; `window.pegote` para probar. |
| `src/sound.js` | El sonido, sintetizado. |
| `tests/` | Reglas, alcance y trampas, que cada modelo quepa en su caja, y el movimiento de la prueba. |
| `movimiento.html`, `prueba/` | El mapa de prueba de movimiento (ver su sección). |
| `tools/` | `ver.mjs` (capturas y tiras), `revisar-mov.mjs` (el cubo con física, cuadro a cuadro), `zigzag.mjs` (qué tan rápido dobla el jugador perfecto), `alcance.mjs` (qué alcanza cada tamaño), `equilibrio.mjs` (el bot), `modelos.html` (hoja de modelos). |

## Cómo trabajar (rápido)

```
npm install            # una vez: three y playwright-core, solo para las pruebas y las capturas
npm test               # reglas, alcance, trampas, bot, modelos, movimiento y parque: ~26 s
node tools/alcance.mjs # qué alcanza cada tamaño y dónde hay trampas: 0,2 s (--impulso: lo que abre el ritmo)
node tools/equilibrio.mjs 1,1.3,1.5,1.4,1.1 1.2,1.5,1.8,1.6,1.2   # compara constantes de crecer
node tools/ver.mjs titulo 64,20,2,0 88,20,8 tamanos modelos      # capturas + hoja.png en .capturas/
node tools/ver.mjs "ritmo:SSSS........@96,44,1,4"                # modo ritmo: teclas en el pulso
node tools/ver.mjs "mov:E1.0,_1.2" "mov:@6,2:E0.5,_1.0"          # la gelatina, cuadro a cuadro
node tools/revisar-mov.mjs                                       # ¿se mete, se pliega, da tirones?
node tools/zigzag.mjs                                            # cuánto tarda el zigzag a toques (el bot)
```

`ver.mjs` levanta su propio servidor y Chrome sin pantalla; `x,z,s[,y]` pone el cubo de lado `s`
en ese lugar (sin `y`, encima de lo más alto). Junta todas las tomas en `.capturas/hoja.png`: una
sola imagen que mirar. `ritmo:SEQ[@x,z,s,y]` juega el modo ritmo con teclas de verdad: mayúscula
a tiempo (60 ms antes de aterrizar), minúscula antes de tiempo, punto para quedarse quieto un paso,
`*` y `+` capturan a medio paso y con la ventana abierta; imprime el impulso tras cada tecla y los
últimos pasos. `--hash ritmo` abre las otras tomas en modo ritmo. Para jugar a mano: `python3 -m http.server 5431 --bind 127.0.0.1` y abrir
`http://127.0.0.1:5431/` (son módulos ES: no abre desde `file://`).

Para publicar, se suben `index.html`, `style.css` y `src/*.js` con las mismas rutas sobre el
Artifact de arriba.

## Equilibrio

Con `K = 1; 1,3; 1,5; 1,4; 1,1` el bot llega a los lados 2, 4, 8, 16 y 32 cerca de los pasos 25,
115, 310, 445 y 500. Un paso dura 0,15 s; una persona da unos 3 por segundo (~540 en tres
minutos), así que llegar a 1,6 m pide jugar bien y ganar relojes. Es el primer número a ajustar
cuando Nico lo juegue.

## Ideas para seguir

1. **Empujar**: lo que mide justo el doble se empuja un paso (como en Sokoban) en vez de bloquear.
2. **Compuertas con peso**: una placa que solo baja con cierta masa abre una reja.
3. **Cosas frágiles**: se rompen (y no dan puntos) si las tocas siendo mucho más grande.
4. **Bichos que se mueven** por la grilla y huyen de lo grande.
5. **Fantasma de la mejor partida** (los pasos ya se guardan) y un **buscador** de rutas que diga
   cuánto da el orden óptimo de un tramo.
6. Más niveles con otra escala: la cocina, la cuadra, el barrio.
7. Récords compartidos (la base de datos de los Artifacts).
