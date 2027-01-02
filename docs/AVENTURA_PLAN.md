# Aventura: novela gráfica, mapa en dos niveles y posturas

Encargo del 25-dic-2026 (`TRIKA_aventura_para_Claude_Code.zip`). Fuente del lore: `aventura/lore/TRIKA_Lore_novela_visual.md`, que manda sobre el
lore anterior (`docs/LORE.md`). El lore no cambia reglas, bonos, IA ni valores.

## Módulos

| Archivo | Qué hace |
| --- | --- |
| `aventura/` | Fuentes: `escenas/*.txt`, `npcs.json`, `hitos.json`, `economia.json`, `extras.json` (cartas de la historia, fondos, música, mazo y mano de cada NPC), arte y lore |
| `tools/escenas.js` | `npm run escenas`: valida todo y genera `js/datos/escenas.js` y `js/datos/npcs.js` |
| `js/datos/aventura.js` | Grafos: el mundo y las regiones Umbra y Ferrum |
| `js/juego/aventura.js` | Guardado (formato 3, migra el 1 y el 2), acceso a nodos y rutas, partidas, premios |
| `js/juego/atlas.js`, `js/grafica/nubes.js` | Atlas bajo las nubes: qué se sabe de cada lugar (puro) y el dibujo de las nubes. Diseño, datos y fases en `docs/ATLAS.md` |
| `js/juego/postura.js` | Reputación del jugador y postura de cada NPC (puro) |
| `js/juego/hitos.js`, `js/juego/economia.js` | Hazañas, coronas y surtido de las tiendas (puro) |
| `js/juego/novela.js` | Intérprete de escenas (puro) |
| `js/interfaz/novela_ui.js`, `mapa.js`, `tienda.js`, `globos.js` | Pantallas: escena, mapa y diario, tienda, frases en el duelo |

## Base libre que se adapta

- **The Intercept** (inkle, MIT): actitud con contadores, ramas que se separan y se reúnen, texto que cambia al volver y opciones de una sola vez.
- **Monogatari** (MIT): guion simple, historial, avance automático, salto de lo leído y guardado.

Se adaptan estructura y técnicas, sin copiar texto, arte ni código y sin añadir dependencias. Créditos en `CREDITOS.md`.

## Postura de los personajes

Cada NPC tiene **confianza** (respuestas, mano abierta o cerrada, cuánto exhumas) y **respeto** (combates contra él y tu fama). La fama sale de todas
tus partidas de Aventura: `novel`, `promesa` o `temible`. Con sus rasgos (calidez, orgullo, temple) da una de estas posturas:

`aliado` · `rival` (te respeta) · `neutral` · `desden` (aún no te toma en serio) · `amenaza` (tus victorias le dan miedo) · `enemigo`

Solo cambia la historia: líneas, quién aparece y qué se cuenta en el mapa.

## Rejugabilidad

- Al volver a un lugar no se repite la escena: el NPC habla según su postura, tu fama y el último combate; las líneas rotan.
- Las escenas tienen variantes por mano, postura, fama y número de visita.
- **Nueva travesía**: al cerrar la temporada se puede empezar otra vez la historia con la otra mano; cartas, coronas, hazañas y caminos secretos se conservan.
- No hay final único: el diario muestra metas (hazañas), nunca totales de cartas ni de lugares ocultos.

## Formato de las escenas (`aventura/escenas/<id>.txt`, UTF-8)

Una instrucción por línea; `#` al principio = comentario. Secciones con `=== nombre`:

| Sección | Cuándo suena |
| --- | --- |
| `=== antes` | La primera vez que se entra en el nodo. Termina en `[duelo: npc]` si hay duelo |
| `=== victoria` | Tras ganar por primera vez (`=== victoria: tesa` si el nodo tiene varios duelos) |
| `=== derrota` | Tras perder; corta (3-6 líneas), da ánimo y no riñe |
| `=== repetir` | Opcional: al volver a un nodo superado, antes de la revancha (3-6 líneas, con `[varía]`) |
| `=== otra_travesia` | Opcional: sustituye a `antes` desde la segunda travesía |

| Marca | Qué hace |
| --- | --- |
| `[título: La Convocatoria]` | Título del capítulo (antes de la primera sección) |
| `[fondo: id]` `[música: id]` `[sonido: CLAVE]` | Ids de `extras.json`; la clave de sonido, de `Game.Sound` |
| `[entra: Bram (alegre) izquierda]` | Izquierda, centro o derecha. Expresiones: neutral, alegre, enojo, sorpresa, tristeza, duda. Dos personajes no pueden compartir sitio |
| `[sale: Bram]` | |
| `[se desvanece: Ivo]` | Como `[sale]`, pero su dibujo se apaga despacio, sin que parezca que se marcha |
| `[con mentor: Tesa]` | Desde esta frase, y en las escenas siguientes, su Mentor se ve sobre el cuadro. Nunca dentro de una rama |
| `[mentor aquí: Otto]` | Lo mismo, solo hasta el final de esta sección |
| `[sin mentor: Bram]` | Está en escena, pero su Mentor no se ve |
| `[dibujo: Ivo, pluma]` | Otro retrato de alguien, o de un Mentor, hasta el final de la sección; `[dibujo: Ivo]` vuelve al de siempre |
| `Bram (enojo): texto` | Diálogo. Sin nombre, narración. Ulu usa los gestos habla, celebra y duda |
| `[elección: id]` + líneas `> Romper el candado (mano abierta)` | De 2 a 3 opciones. El id es único en todo el juego. Lo elegido no se cambia dentro de la misma travesía |
| Efectos de una opción, entre paréntesis y separados por `;` | `mano abierta`, `mano cerrada`, `confianza bram_kessel +2`, `respeto tesa -1`, `bandera x=y` |
| `[si: condición]` … `[si no]` … `[fin]` | Condiciones abajo |
| `[varía]` … `[o]` … `[fin]` | Bloques que rotan con cada visita |
| `[duelo: npc]` | Acaba la sección y empieza el duelo |
| `[carta: id]` `[nudos: n]` `[hito: id]` `[bandera: x=y]` `[confianza: npc +1]` | Entregas y memoria |
| `[cuento: sí]` `[cuento: no]` | La guía no sale sobre la caja hasta que se apaga. Es para la introducción, antes de conocerla |
| `[mirada: x y z0 z1 p0 p1]` `[mirada: entera]` | La cámara sobre un mural (fondo de 1536 × 1024): punto que se mira (en %), acercamiento al empezar y al acabar (de 1 a 2) y, con el teléfono de pie, de dónde a dónde lo recorre (opcional). `entera` lo enseña completo, para tocar un detalle |
| `[detalles: id x y ancho alto / … / …]` + tres líneas `> …` | Una elección que se contesta tocando una parte del mural (en %). Lo que se mira no sale en el historial como si se hubiera dicho |
| `[carta rota]` `[carta cosida]` | Enseña las dos mitades de la carta de ese lugar del tesoro, o la que Tabitha acaba de coser (`aventura/costura.json`) |
| `[decisión: mano]` | Fija la mano de la travesía con la última elección |
| `[superado]` | El nodo cuenta como superado sin duelo |
| `[tienda: npc]` `[ir: nodo]` `[pausa]` | |

Condiciones (se unen con ` y `; `no` delante niega): `mano abierta`, `mano cerrada` (la última elección de mano de esta escena o, si no hubo, la
tendencia de la travesía), `opción 1` (última elección de la escena), `elección id=1`, `bandera x`, `bandera x=y`, `hito id`,
`postura npc=aliado|rival`, `fama novel|promesa|temible`, `visita 1`, `visita 2+`, `venció npc`, `conoce npc` (ya se ha oído su nombre; también `no conoce npc`), `tras derrota` (el último duelo contra el rival de la
escena se perdió), `travesía 2+`, `superado nodo`, `lugar nodo` (donde ocurre una escena que sirve para varios sitios), `ya cosió Tabitha` (alguna carta rota, en esta travesía o en otra).

## Decisiones menores tomadas (sin cambiar reglas)

- Las posiciones del mapa del mundo siguen la ilustración nueva; ids, rivales, rutas y requisitos son los del diseño.
- Cada espíritu de la historia es una carta real del catálogo (`extras.json`): se enseña con su dibujo y sus datos verdaderos.
- Mientras no haya arte aprobado, fondos pintados por código y siluetas con nombre.

## Riesgos y pendientes de Yei

- Arte: prioridad 1 y 2 en lotes pequeños, solo tras aprobar las 3 pruebas.
- Música nueva (17 lugares): escuchar y aprobar antes de integrar; mientras, suenan pistas que ya están en el juego.
- Números de economía, nombre de la moneda, rangos y mazos de los NPC.
- El lore de `aventura/lore/` cuenta el secreto de la saga: al publicar el repositorio quedaría a la vista.

## Estado (25-dic-2026)

Integrado en el juego: mapa, 31 escenas, posturas, hazañas, coronas, tiendas, diario, nueva travesía y pruebas. Falta lo de «Riesgos y pendientes de Yei».
Fondos de escena provisionales salvo el molino; mapas de Umbra y Ferrum con fondos ya existentes. Retratos: solo Bram.

### Simulador (`npm run economia`; probabilidades de ganar supuestas)

Con los precios de Yei del 25-dic-2026. Desde el 26-dic-2026 solo se vende hasta Rara; las cifras son anteriores a ese cambio:

| Perfil | Primera compra | Fin de temporada | Cartas compradas |
| --- | --- | --- | --- |
| Casual | 1 victoria | 20 victorias, 49 partidas, 7 h | 54 |
| Constante | 1 victoria | 23 victorias, 38 partidas, 5 h | 55 |
| Completista | 1 victoria | 23 victorias, 31 partidas, 3,6 h | 56 |

- El simulador compra todo lo que alcanza; quien ahorra para una rara compra menos cartas.
- Cada carta se compra una sola vez. Las que da la historia no se venden (`Game.Economia.soloSeGana`).
- **Pendiente de Yei:** la lista de cómo se consigue cada carta (mazo inicial, duelos, eventos, tienda y eventos especiales). Las fichas vigentes de los personajes están en `aventura/npcs.json` y `aventura/extras.json`.

### Inventos de los guionistas que Yei debe aprobar o cambiar

- `m_arena`: la Orden ya tenía anotados otros lugares con espíritus que no contestan (el de más peso). `m_isla`: el Chainbinder esconde cartas de cazadores con cuota.
- Oren barría con una mujer que se fue al torneo; Varek cruzó la zona muerta con prisa y la empeoró; Vesna dejó una grieta sin marcar; la silla de Bardin es la de un muchacho al que enseñó a jugar.
- Umbra: la señora de anteojos que pregunta tu nombre, el candado que Tam casi compra, la red sobre el Dire Boar y el candado del capítulo 5 que Rhea no puso.
- `cierre_t1` supone que la mano de la travesía es la decidida en el capítulo 8 (`v.mano`).
- Ferrum: actas con una hoja cortada, un silencio pedido por el público, un finalista que trae agua, Cirel y la Tesa niña, la libreta de Otto, los candados comprados a Edda y el origen de la carta de Pararrayos.
- Las cartas de los capítulos 2 (Kelxie) y 5 (Sylph) están elegidas a falta del visto bueno de Yei. Los nombres propios del guion se retiraron el 26-dic-2026.
