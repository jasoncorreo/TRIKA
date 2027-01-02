# Aventura: cómo se escribe y se amplía

En el juego se llama **modo Historia** desde el 1-ene-2027 (decisión de Yei). Por dentro conserva el nombre `Aventura` (archivos, `Game.Aventura`, `trika.aventura`), para no perder partidas guardadas.

Diseño y pendientes: `AVENTURA_PLAN.md`. Pantalla y arte de las escenas: `NOVELA_VISUAL.md`. Lore: `LORE.md`.

Todo se edita en `aventura/` y se convierte con **`npm run escenas`**, que valida nombres, sonidos, fondos, condiciones y longitud, y dice archivo y línea si algo falla.
No editar a mano `js/datos/escenas.js` ni `js/datos/npcs.js`. Al compilar una versión se ejecuta solo. Prueba: `npm run test:aventura`, que juega la temporada entera varias veces.

## Una escena

Un archivo `aventura/escenas/<id>.txt`:

```
[título: El candado]

=== antes
[fondo: bosque]
[música: umbra]
[entra: Rhea (neutral) derecha]
Rhea: Trabajo es trabajo.
[elección: c5_red]
> Cortar la red (mano abierta; confianza rhea_vorn -1)
> Preguntar por su cuota (confianza rhea_vorn +1)
[duelo: rhea_vorn]

=== victoria
[sellar: candado]

=== derrota
Rhea: Vuelve cuando quieras.

=== repetir
[varía]
Rhea: ¿Otra vez?
[o]
Rhea: Tengo tiempo. Poco.
[fin]
[duelo: rhea_vorn]
```

- **Secciones:** `antes` (termina en duelo), `victoria`, `derrota`, `repetir` (al volver; termina en duelo) y `otra_travesia`. Con varios duelos en un lugar, `victoria:<npc>`.
- **Dar una carta:** `[carta: clave]` la enseña y la entrega. `[sellar: clave]` hace lo mismo con la animación de sellado (se alza una carta vacía, con el dorso de tarot de Yei: `img/aventura/dorso.webp`, el espíritu entra en espiral y aparece su nombre; un toque la termina). Sellar es para un espíritu suelto que se vence; una carta que alguien cede lleva `[carta]`. Con «Reducir efectos», o si la carta ya se tiene, sale quieta.
- **Ulu cuenta poco:** frases cortas («Está tranquila», «Algo la asusta»). `aviso`, en `extras.json`, es la frase con la que avisa de cómo juega cada rival antes del duelo.
- **Escribir `{guia}`** en lugar del nombre de la guía. Las marcas y condiciones completas están en `AVENTURA_PLAN.md`, «Guion».
- **La cara reacciona al elegir:** el personaje aludido por la confianza o el respeto de la opción pone cara alegre, de duda o de enojo. Si contesta enseguida, manda la expresión de su réplica.
- **Duelos de la trama** (Yei, 31-dic-2026 y 1-ene-2027): dos marcas en lugar de `[duelo: <npc>]`, solo en la sección `antes` y con el rival del lugar (no en la Copa ni en expediciones). Nunca se avisa a quien juega, y `Ulu` no lo insinúa.
  - `[duelo imposible: <npc>]`: **siempre se pierde**. La ficha pone «???» en «Si ganas» y «Si pierdes». La historia sigue con `=== derrota`, o con `=== derrota: vuelco` si antes hubo que repetir y la escena la trae. No quita coronas ni fama, no cuenta como derrota y no entra en el historial; el lugar queda superado y volver a combatir es un duelo normal.
  - `[duelo ganado: <npc>]`: **siempre se gana**, pero el rival pelea primero. Vale como cualquier victoria (coronas, fama, hazañas) y la ficha es la de siempre. Necesita `=== victoria`. Hoy ninguna escena lo usa.
  - **Cómo juegan** (`js/juego/ia_trama.js`, `Game.IATrama`): las dos hacen trampa. Ven la mano de quien juega y su próxima carta, y pueden convertir una carta de su mano, mientras está boca abajo, en cualquiera del catálogo; eligen la más corriente que les sirva y nunca repiten una ya vista. La que pierde juega en serio hasta hacer algo de daño y luego abre lados débiles, no cierra líneas y, si quien juega está en peligro, paga de más. El motor no cambia.
  - **Si aun así sale al revés**, la partida no vale y se repite (`Game.Trama.revisar`): nadie gana ni pierde y no se guarda nada. Al repetir un duelo imposible, a quien juega le llegan primero sus cartas más débiles.
  - Código: `js/juego/trama.js`; prueba: `test/prueba_trama.js`; se ven en Pruebas → Banco de pruebas → Duelos. Medida (1-ene-2027): la imposible ganó 78 de 78 (24 contra Leyenda); la que pierde perdió 92 de 92 contra Novato, Iniciado y Hechicero, y 18 de 20 contra alguien que coloca las cartas a propósito mal (esas dos se repiten).
- Dos personajes no comparten sitio: si alguien habla mientras otro ocupa el suyo, `npm run escenas` da error.
- Nada se guarda hasta que la escena acaba. Una respuesta no se vuelve a preguntar en la misma travesía.
- El guardado apunta las respuestas por **posición**: en una elección ya publicada, añadir opciones al final y no reordenarlas.
- **Las dos manos se turnan en pantalla:** en una elección entre mano abierta y cerrada, unas veces sale arriba una y otras la otra, siempre igual para el mismo id (`Game.NovelaUI.ordenOpciones`). En el guion se escriben en cualquier orden.
- **La mano no se nombra ni se enseña** (Yei, 29-dic-2026): ni «mano abierta» o «mano cerrada» en un diálogo, ni iconos en las respuestas, ni en el diario. Lo comprueba `test/prueba_aventura.js`.

## Un personaje

1. Ficha en `aventura/npcs.json`: nombre, región, `rango` (nivel de la CPU; sin él no combate), rasgos y frases por momento del duelo.
2. En `aventura/extras.json`: nombre corto del tablero, color, `mazo` (número del mazo hecho del que parte; uno con todas sus ilustraciones), `elemento` (1-8; la mitad de sus cartas serán de ese elemento) e `ia` (su manera de jugar: `ofensivo` de 0 a 1 y `pesos`, que multiplican a los de su nivel). Después de tocarlos: `node test/medir_rivales.js --rivales <id>`; debe ganar entre el 35 % y el 65 %.
   **Su mazo es solo suyo** (Yei, 31-dic-2026): `aventura/mazos.json`, 60 cartas con número y nombre. `npm run mazos-npc` arma el de quien no tiene a partir de los datos de arriba; `-- --rehacer <id>` lo rehace, y también se puede retocar a mano (solo cuenta el número). Siempre legal (sin repetidas, 33 cartas o más, 300 de maná como mucho), **sin cartas de acceso limitado** (hasta Infrecuente), con las que ese rival guarda como premio; una carta la llevan como mucho dos rivales y dos rivales comparten 12 como mucho. Lo vigila `test/prueba_aventura.js`. Al final, `npm run escenas`.
3. Retratos en `img/aventura/personajes/<id>_<expresión>.webp` (las seis expresiones; se generan con `tools/arte/chatgpt/personajes.js`) y `npm run personajes`. Solo invocadores y bestias que acompañan: los espíritus de carta se ven con el dibujo de su carta. Sin retrato sale una figura en penumbra dibujada por código.

**Figuras sin voz** (Remiendo gigante, Prisa): en `figuras` de `aventura/extras.json`, `[nombre, imagen, altura]`, y `"ancha"` al final si es un animal apaisado. Entran y salen de la escena con `[entra: …]`, tienen una sola imagen y `npm run escenas` no las deja hablar.

**Palabrotas** (1-ene-2027, pedido de Yei): solo las dice Maren, una o dos por capítulo, y siempre tapadas con `#$%&`; la palabra nunca se lee. Es supersticiosa: nada de barajas impares.

### La bienvenida ante los murales (1-ene-2027; pedida y aprobada por Yei el 30-dic-2026)

Al empezar la Historia por primera vez, una voz cuenta cómo es Auren delante de los ocho murales de un templo. Dura unos tres minutos, se puede saltar y sustituye a la primera parte del prólogo; las travesías siguientes usan `otra_travesia`.

- Textos: `aventura/escenas/prologo.txt`. Los aprobó Yei: no se cambia ninguna frase sin preguntar.
- Pinturas: `img/aventura/templo/*.webp` (1536 × 1024), con sus fondos `templo_*` en `aventura/extras.json`.
- Cámara: `js/interfaz/murales.js` (`Game.Murales`), con las marcas `[mirada: …]` y `[detalles: …]` (en `docs/AVENTURA_PLAN.md`). De pie, el teléfono recorre la pintura de lado a lado; con «Reducir efectos», se queda quieta.
- Se puede tocar un detalle del mural y se elige qué guardar en el bolsillo. No hay premio, ni ventaja, ni respuesta mejor, y nada lo anuncia.
- Para verla otra vez: Banco de pruebas → Lo nuevo → «La bienvenida a Auren» (desde cero, en el mapa) o la escena «Las cuatro luces». Prueba `test/prueba_murales.js`.
- El video de introducción que hará Yei irá antes de esta escena o en su lugar.

### Nadie lleva puesto su nombre (1-ene-2027, pedido de Yei)
Quien juega no adivina nombres ni sabe quién espera en un lugar. Lógica en `js/juego/nombres.js` (`Game.Nombres`, `v.nombres`); prueba `test/prueba_nombres.js`.
- **En una escena**, cada personaje sale con lo que se ve de él (`anonimo` en `extras.json`: «Molinera», «Hombre del cuervo») hasta que alguien **dice su nombre en voz alta con esa persona delante**. El compilador lo detecta solo (`p` en cada frase): basta con que el guion lo diga. Desde esa misma frase ya sale su nombre, y se recuerda para siempre.
- **Personaje nuevo:** lleva `anonimo` y se presenta, o lo presentan, en su primera escena. Una voz nueva que hable (un Mentor), en `VOCES_ANONIMAS` de `tools/escenas.js`.
- **La narración y las opciones** no pueden nombrar a nadie antes de tiempo: `npm run escenas` lo rechaza siguiendo el orden de los capítulos. Si la escena puede verse con y sin conocerlo, condición `[si: conoce nell]` / `[si: no conoce nell]`.
- **En el mapa**, de quien nunca se ha visto solo se dice «Alguien que aún no conoces» y lo que hay en juego (coronas si ganas o pierdes). Ni nombre, ni nivel, ni cara, ni su reto. Los entrenadores y quien está de paso salen con un «?». Un lugar con nombre de persona lleva `de: [quién, nombre mientras tanto]` (el molino).
- **Los doce entrenadores** se presentan la primera vez que se les reta (`aventura/escenas/entrenadores.txt`); después, directo al duelo. Quien atiende una tienda se presenta al entrar (`presenta` en su `tienda`).
- Una partida guardada de antes conserva los nombres de toda la gente que ya había conocido. En la Copa, el cuadro es un cartel público: ahí sí se leen los nombres.

## Una carta en escena

Las cartas son espíritus sellados que prestan su poder a un maestro. **Nunca hablan ni gesticulan**, y no son personajes.

- **No tienen nombre propio** (Yei, 26-dic-2026): se llaman como su criatura en la base, igual que en el Álbum. En el guion se escribe la clave de `extras.json` («cartas») entre llaves, `{caldera}`, y `npm run escenas` la cambia por el nombre («Water Elemental»). Si cambia la criatura, el texto cambia solo.
- Las banderas `farol_somna` y `candado_lira` y la elección `c2_farol_somna` conservan su nombre interno: están en las partidas guardadas y nadie las ve.
- `[entra: {molen} centro]` muestra su carta encendida; `(apagada)`, sin luz; `(candado)`, sellada a la fuerza.
- Lo que siente lo cuentan Ulu, en una frase corta, o la narración: brilla, tiembla, se apaga, tira hacia algún sitio.
- Un espíritu suelto es un poder sin dueño, un fenómeno. Al vencer se pliega en luz y vuelve a ser carta.
- Vocabulario: sentir, despertar, llamar, brillar. No: oír, hablar, preguntar.
- Cada carta con nombre está en `cartas` de `extras.json` (criatura con ilustración).

## Un lugar

Un nodo y una ruta en `js/datos/aventura.js` (los campos están en su cabecera) y su fondo en `Game.Ambiente.LUGARES`. Un lugar secreto necesita una hazaña que lo abra.

Un mapa con `nubes: true` empieza cubierto: un lugar nuevo necesita `silueta` (cómo se llama mientras solo se adivina, sin contar qué es) y, si cierra un capítulo, `zona`. Un secreto no lleva ninguna de las dos. Todo en `docs/ATLAS.md`; lo vigila `test/prueba_atlas.js`.

## Práctica

Un lugar con `practica: "<npc>"` ofrece un duelo suelto. Si existe `aventura/escenas/practica_<npc>.txt`, ese personaje saluda antes (sección `antes`, con `[varía]` para que cambie cada vez).

Un lugar con `retador: {npc, escena, tras, aviso, acercarse}` guarda un **rival que espera** (hoy no lo usa ningún lugar): está allí cuando el lugar ya está superado y se contó la escena `tras`. Tiene escena propia (`antes`, `repetir`, `victoria` y `derrota`), no sustituye a los duelos de siempre y la historia nunca lo pide. La guía da el `aviso` al volver al mapa, y hasta que se le conoce la ficha enseña su nivel y lo que hay en juego, pero no su nombre (`Game.Aventura.retador`). En otra travesía hay que volver a llegar hasta él.

### Moxy y los mapas del tesoro

Moxy Woodvile (clave interna `doxy`) es una **rival errante** (decisión de Yei, 30-dic-2026; sustituye a la visita de una sola noche). No aporta nada a la historia: es el alivio cómico. Nunca se une al equipo. Se la encuentra de dos maneras:

- **De paso** (`Game.AVENTURA_VISITAS`, `js/datos/aventura.js`): desde el capítulo 3 y a cualquier hora, en un lugar ya superado. Tras `cada` victorias desde el último encuentro hay un sorteo por victoria nueva (`dia`, `noche`, más `suma` por cada una de más: tarde o temprano sale). Espera ahí hasta que se juega un duelo decidido; la guía avisa. No cuenta como victoria del lugar ni tiene Revancha.
- **Con un mapa del tesoro** (`mapas` en `aventura/bazar.json`): lo vende solo Quincy Tack, el buhonero de paso (más abajo), es caro, solo se puede tener uno a la vez y no siempre está a la venta (`mapa.cada` victorias después de usar uno, y solo cuando él aparece). Abre un lugar secreto de tipo `tesoro` (`abre: "mapa:<lugar>"`) donde ella llegó antes. **Un duelo por mapa.** Se puede volver a comprar el del mismo lugar cuando ya se conocen todos.

**Es un espejo** (Yei, 1-ene-2027; `js/juego/espejo.js`, `Game.Espejo`, `"ia": {"espejo": 1}` en `extras.json`): lleva siempre el mismo mazo que quien juega y copia su manera de jugar. De sus últimos duelos contra la CPU saca el nivel (entre Iniciado y Leyenda; Aprendiz si aún no hay datos), cuánto captura, cuántas líneas forma, qué casillas prefiere y cuántas cartas ofrece en la subasta; en la partida tiende a la casilla de enfrente de la última y a la misma carta. No hace trampa: no ve la mano. Su ficha pone «Nadie lo sabe» y, después del primer duelo, «Juega como tú».

Lo que pasa después lo decide `Game.Bazar.encuentro`: **si ganas**, siempre una carta Rara (con preferencia por las que no se venden; sin ninguna libre, `moxy.coronas`) y, mientras queden, un adorno exclusivo (`moxy.adornos`, en orden). **Si pierdes**, un trasto de `chatarra`, que se queda en la Mochila.

**Añadir un tesoro:** el lugar y su ruta secreta en `js/datos/aventura.js`, su mapa en `bazar.json`, la escena `tesoro_<x>.txt` (`antes`, `victoria`, `derrota`, `repetir` sin duelo), su fondo y su sonido, y una línea de la guía si está en el mundo. Las partes comunes se meten con `[incluye: moxy_presenta]`, `[incluye: moxy_se_va]` y `[incluye: moxy_palomitas]` (`aventura/escenas/partes/`). Un fondo cuyo motivo no está en el centro lleva un sexto dato en `fondos` de `extras.json`, qué parte se ve con la pantalla en vertical (`"4%"` en `pozo_canta`).

### Mercaderes de paso: Tik y Tok, y Quincy Tack (30-dic-2026, pedido de Yei)

Vendedores sin tienda fija. Datos en `Game.AVENTURA_MERCADERES` (`js/datos/aventura.js`), lógica en `js/juego/mercaderes.js`, prueba en `test/prueba_mercaderes.js`.

- **Cuándo y dónde:** en un lugar superado, sin tienda, sin torneo y sin nadie más esperando. La primera vez llegan seguro en cuanto se supera `tras`; después, un sorteo por victoria nueva cuando pasan `cada` victorias desde que se fueron (`prob` más `suma` por cada una de más). Se quedan `queda` victorias. **Todo se cuenta en victorias, nunca en días reales.** La guía avisa al llegar y el mapa dice cuándo se han ido.
- **Tik y Tok** (`tik`, con `con: "tok"` en `extras.json`): gemelas, reporteras de los caminos. Hablan con palabras de red social en un mundo sin red, así que todo es literal: el muro es un muro, los followers son dos patos. Una empieza la frase y la otra la termina: en sus textos, `lo de Tik | lo de Tok`.
- **Mentores en los diálogos** (pedidos de Yei, 1-ene-2027): mientras un invocador está en escena, su Mentor ocupa el sitio de Ulu sobre el cuadro; si habla Ulu, vuelve Ulu. Con varios en escena sale el de quien habla (`NovelaUI.MENTOR_DE`, `mentorDe`). **Nadie lo ve antes de que la historia lo enseñe:** el guion lo marca con `[con mentor: Tesa]` en la frase que lo presenta, y desde entonces sale también en las escenas siguientes (`Game.MENTORES_VISTOS`, generado). Si solo se enseña en una rama o en un momento suelto, `[mentor aquí: Otto]`, que vale para esa sección y lo saca aunque su invocador no esté delante; `[sin mentor: Bram]`, cuando está escondido, herido o callado. **Ningún retrato lleva pintado a su Mentor** (Yei, 1-ene-2027): Ivo sale sin Zenit y Corvin sin Corax. Zenit no aparece nunca sobre el cuadro; la única vez que baja, en la torre, Ivo lo lleva en la mano (`[dibujo: Ivo, mano]`, archivos `ivo_sarn-mano_<expresión>.webp`); mientras se apaga no se ve a nadie (`[se desvanece: Ivo]`), y desde entonces y en todo el cierre Ivo lleva su pluma en lugar de la carta (`[dibujo: Ivo, pluma]`). Un dibujo con el lienzo más alto lleva su altura en `ALTO_DIBUJO` (`tools/personajes_arte.js`), para que la persona no cambie de tamaño. Un Mentor puede tener varios dibujos (`MENTOR_DIBUJOS`, `dibujoMentor`): Remiendo lleva un ojo colgando hasta que se lo cosen (bandera `oso=listo`) y no sale en pequeño mientras es gigante; Corax lleva el candado hasta que la torre está superada, y donde el texto habla de él lo fija el guion con `[dibujo: Corax, candado]`; los participantes de la Copa van sin él (Yei). Un Mentor nuevo necesita su dibujo en `img/aventura/mentores/`, su línea en `MENTORES` y `MENTOR_DE` y su marca en el guion (lo exige `test/prueba_aventura.js`). Nana, Bell, Nimbo, Ganzúa y Zenit ya están pintados (1-ene-2027), pero ninguna escena los ha enseñado: están en `NovelaUI.MENTORES_SIN_ESCENA` y solo se ven en el Banco de pruebas. Cuando una escena los presente, pasan a `MENTORES` y `MENTOR_DE`.
- **Celia** (`celia`, pedido de Yei, 31-dic-2026): lee las cartas por unas coronas (`vende: "lecturas"`). Textos y precio en `aventura/lecturas.json` → `Game.LECTURAS`. La primera lectura que se paga es siempre la misma (`destino`: grandes retos, la balanza, la dama del conejo), se cuenta en la sección `lectura` de `visita_celia.txt` y vuelve a su mesa; las demás salen al azar, como un horóscopo, sin repetir hasta oírlas todas. No dan pistas ni ventajas y nadie explica la advertencia. Guardado: `v.lecturas`; el Diario enseña la primera y las tres últimas. Precio (15 Cr), textos y silueta: provisionales.
- **Lo que venden** (`aventura/chismes.json`): pistas de ruta (por dónde sigue la historia; Ulu también lo enseña, y gratis), secretos (la condición exacta de una hazaña o de algo escondido) y chismes (por gusto). Se ve el título y la clase antes de pagar. Lo comprado se relee en el Diario. Un secreto con `hito` queda apuntado como pista, y Ulu ya no lo cobra. Si cambia la condición de una hazaña, hay que cambiar su secreto: lo vigila la prueba.
- **Reglas de los chismes:** solo cuentan lo que ya se sabe en ese punto de la historia, no insinúan nada que esté por venir, no dicen cuántas cosas hay ni dan ventaja en un duelo. La excepción, pedida por Yei, son los informes de rival.
- **Informes de rival** (Yei, 31-dic-2026; clase `rival` de `chismes.json`, con `npc`): cómo juega cada uno de la Copa y por dónde se le gana. Tienen que decir la verdad de su `ia`, su mazo y sus elementos (`extras.json`): si cambia una cosa, se cambia la otra. Se venden desde que se conoce Ferrum, o antes si ya conoces a ese rival; primero el que te toca en el torneo, después los que andan de paso. No se vende el de alguien a quien ya venciste. Lo comprado se lee en su ficha del mapa y en el Diario. Precio provisional: 20 Cr.
- **Comentan la Copa** (misma fecha; bloque `torneo.comentarios`): si ya las conoces, la ficha del Coliseo trae lo que dicen desde la grada de prensa según tu marcador. Entre rondas hablan de un duelo de verdad de la ronda anterior (`Game.Torneo.comentario`).
- **Quincy Tack** (`quincy_tack`): el único que vende mapas del tesoro. Solo aparece si hay un mapa que vender, y en cada visita trae además una pieza exclusiva (tablero, fundas o borde). Conviene tener coronas ahorradas para cuando aparezca, y así lo dicen Ulu y él.
- **Tabitha Thimble** (`tabitha`, pedido de Yei, 1-ene-2027): costurera de cartas (`vende: "costura"`). Lleva encima todo lo suyo, no una pieza por visita: las cajas de mazo pintadas, que solo vende ella, y también la caja sencilla, fundas, bordes y cubiertas de tienda. Su «Taller» cose cartas rotas y revisa la colección; ver «Cartas rotas». Diseño y carácter de Yei (1-ene-2027): invocadora albina de 27 años, «la reina de las cartas»; habla bajito, es muy tímida y oye a las cartas, pero es actriz y al subirse al costurero se transforma. Su Mentor, **Céfiro**, es un colibrí con cola de pavo real que la presenta y le busca público; habla (voz `cefiro`). Antes de presentarse sale como «Mujer del abanico», y él, como «Colibrí de colores» hasta que ella lo nombra al coser. Caras: `duda` es la tímida, tras el abanico, y `sorpresa`, la de escena. Sus frases según el trato (`ante_la_mano`) hablan solo del papel: oye a las cartas y no debe decir qué mano es la buena.
- **Añadir otro:** su ficha en `npcs.json` (con `tienda`) y `extras.json`, una entrada en `Game.AVENTURA_MERCADERES`, una escena cuya sección `antes` termine en `[tienda: …]`, voz, figura y ficha del Álbum de personajes.

### Cartas rotas y el taller de Tabitha (1-ene-2027, pedido de Yei)

Datos en `aventura/costura.json` → `Game.COSTURA`; lógica en `js/juego/costura.js` (`Game.Costura`); prueba `test/prueba_costura.js`. Cartas y precios, provisionales.

- **Dónde:** detrás de otra puerta de cada lugar del tesoro, se gane o se pierda contra Moxy (escena `carta_rota`). Recogerla es gratis. Quien ya había ido a ese lugar tiene el botón «Mirar detrás de la otra puerta».
- **Qué carta:** una Rara con elemento, siempre la misma en cada puerta. Está reservada: no sale como premio ni se vende en otra parte. Quien ya la tenía encuentra otra Rara que le falte.
- **En el Álbum** se ven sus dos mitades (estado `r`, «Rota»). No puede ir en un mazo ni cuenta como obtenida.
- **Coserla:** una hebra de su elemento, que se gana venciendo a un rival que juegue con él (una por victoria), y las coronas del hilo. Tabitha la cose en la sección `coser` de `visita_tabitha.txt`. Lleva para siempre una costura dorada (`Card.drawCostura`), que es solo dibujo.
- **La revisión** (30 Cr; gratis si las cartas no han cambiado) cuenta las cartas por elemento, nivel y rareza, sin decir cuántas hay ni cuántas faltan. De ella salen las medallas «Un poco de todo», «Buen ojo» y «De menor a mayor»: no cuentan las del mazo inicial, o saldrían solas. «Hilo y paciencia» se gana cosiendo. Se paga la revisión, nunca la medalla.
- **Canon:** solo se rompe el papel; el sello aguanta y el espíritu sigue dentro, sin poder salir ni descansar. Tabitha no enciende cartas apagadas, no rellena las que están en blanco ni abre candados. Ulu dice primero lo que siente una carta y Tabitha confirma: solo cómo está ahora, nunca lo que le pasó. Solo habla de la que tiene en las manos, nunca de las de quien juega. La luz es del dedal; escuchar es de ella. Nadie dice quién las partió.
- **Guardado:** `v.rotas` {lugar: {c: carta, e: 1 hallada, 2 con su hebra, 3 cosida}} y `v.revision`. Pasan a la otra travesía.
- **Una puerta más:** su entrada en `costura.json` y su frase de entrada en `carta_rota.txt`.

## Pasajes, taquilla y el embaucador (Yei, 31-dic-2026)

Decisión de Yei, que cambia la anterior: **la historia puede pedir un pasaje, pero nadie se queda atascado por dinero.**

- **Pasaje** (`pasajes` en `aventura/economia.json`; `Game.Economia.pasaje`, `tramo`, `pasajePendiente`): entrar en Ferrum cuesta 15 Cr, en carruaje o en tren, una sola vez. Aparece después de la costa (capítulo 6), así que no se salta ningún capítulo; la prueba termina la temporada pagándolo con lo ganado hasta ese punto. Quien ya había estado en Ferrum no paga. El precio nunca puede pasar de lo que da un duelo fácil (lo comprueba `npm run escenas`).
- **Penny Fairweather** (`penny_fairweather`; campo `taquilla` de un lugar): vende **todos** los billetes (carruaje, tren, barco y barco volador). Está en Greenland, en el camino, en la costa y en la Plaza del reloj. Se la conoce en `pasaje_ferrum.txt`, que dice cosas distintas si el dinero alcanza o no (`[si: alcanza rayo]`).
- **Vender** (`Game.Bazar.vendibles`, `venta` en `aventura/bazar.json`): las tiendas con cartas compran adornos a mitad de precio y trastos. Nunca cartas, objetos de encargos, mapas, llaves, billetes ni lo ganado como premio. Pide un segundo toque.
- **Monty Flick** (`monty_flick`, `embaucador.txt`; `Game.Economia.rescate`): sale **una sola vez**, si el pasaje no alcanza y se acaban de perder dos duelos seguidos. Los dos primeros intentos se pierden siempre y el tercero se gana siempre. No se paga por jugar. Deja una bolsa (`[bolsa: rayo]`, `v.bolsa`) que solo paga ese pasaje.
- **`[trile: id buscada la-que-sale]`** es una elección de tres opciones que se ve como tres cartas boca abajo que se mueven; **`[naipe: x]`** enseña una carta con la frase siguiente. Las de Monty las eligió Yei: hay que encontrar al Kitsune y salen el Imp y el Copycat. Están en `atrezo` de `aventura/extras.json`: se ven y se nombran (`{zorro}`), pero ni se ganan ni cuentan como vistas. Con «Reducir efectos», quietas.
- **La costa es el capítulo 6** (Yei, 31-dic-2026: «Solo el último tramo»): se llega andando y gratis después de «Camino a Ferrum», y Ferrum pasa a ser los capítulos 7 a 10. Allí Maren se une al grupo; Mili e Ivo se unen en el 5 (banderas `mili`, `ivo` y `maren` = `viaja`). Quien ya había pasado de largo los conoce en `partes/grupo_alcanza.txt`, y quien ya estaba en Ferrum no se queda fuera (`Game.Aventura.faltan`).
- **Tenderos con carácter** (Yei, 31-dic-2026): Nell ya no da trabajo y se puede regatear con ella una vez entre victoria y victoria (`regateo` en `economia.json`; vale para una compra). Lotte dice un plato inventado al entrar (`platos` en `bazar.json`; el remate depende de cómo te va). Lorne, muy de vez en cuando, regala otra carta barata (`simetria`). El chisme de Tok sale al azar: a veces es un secreto de verdad y a veces mentira (`falso` en `chismes.json`), y nada avisa. Tik vende caro el paradero de Moxy o de Quincy, que aparecen donde dice; uno por visita. Precios y probabilidades, provisionales. Prueba: `test/prueba_mercaderes.js`.
- **El camino de vuelta, capítulo 11** (Yei, 31-dic-2026): lugar `vuelta` del mundo, oculto hasta superar la torre y la zona muerta. Un hombre sin nombre («???», clave `encapuchado`) derrota siempre a quien juega (`[duelo imposible]`, con la IA imposible), y `unica: true` quita la revancha. La temporada no se cierra sin él; quien ya había visto el cierre puede jugarlo como un recuerdo. Ulu se queda callada ante su grulla negra: no se explica. Un personaje de nombre «???» se escribe en el guion por su clave. Prueba: `test/prueba_trama.js`.
- **La torre y el cierre** (Yei, 30 y 31-dic-2026): el rival de la torre es siempre Corvin. Lo que se elige en los talleres cambia qué hay en juego, quién da la señal de los tres golpes y cómo suena el reloj después, no contra quién se juega. `t1_c9_torre` tiene una sola `=== victoria` con bloques `[si: mano …]`; las cajas no salen de Ferrum en ningún caso. Una victoria guardada con la sección antigua (`victoria:tesa`) muestra la común (`Game.Aventura.escenaPendiente`). `partes/maren_alcanza.txt`, `grupo_torre.txt` y `grupo_cierre.txt` presentan al grupo a quien venía de una versión anterior. `cierre_t1` es la única escena en la que las cartas salen sin un duelo.
- **`nivel` de un lugar:** `{rival: "APRENDIZ"}` cambia el nivel de la IA de ese rival solo ahí (`Game.Aventura.rangoEn`). Lo lleva Greta en su molino, porque ese duelo es obligatorio y llega pronto. Las coronas no cambian.
- **Dificultad de la historia** (decisión del usuario, 31-dic-2026: «para la temporada 1 debemos tener un tono bastante suave, el modo de juego debería ser fácil a normal salvo algunos combates»): Mili es Novato; Tam, Greta y Bram, Iniciado; Rhea, Maren, Tesa y Hob, Aprendiz; Cirel y Dast, Guardián. Ningún duelo obligatorio pasa de Guardián (lo vigila `test/prueba_aventura.js`); Varek, opcional, es Hechicero, y solo el duelo imposible es Leyenda. Los pagos siguen a cada rival: las tablas de `economia.json` bajaron un escalón con ellos (Maren, Otto, Ivo, Cirel, Thomas Vance y Rusty Cobb bajaron dos y pagan algo menos). El duelo con Mili es sin elementos (nivel Novato); Ulu los explica en el de Tam.
- **`???`** es una voz sin nombre ni retrato. No necesita entrar en escena.
- El barco es opcional: la historia nunca lo pide. Penny y Monty son diseños de Yei (31-dic-2026), con las caras que usa su escena. Precios confirmados por Yei (1-ene-2027). Prueba: `test/prueba_pasajes.js`.

## El bazar: objetos, billetes y adornos

Pedido de Yei (30-dic-2026). Datos en `aventura/bazar.json` (`npm run escenas` los valida y los pasa a `Game.BAZAR`), lógica en `js/juego/bazar.js`, dibujos en `js/grafica/adornos.js`, pantalla en `js/interfaz/mochila.js` y `tienda.js`. **Precios de billetes, mapas del tesoro, fundas, tableros y álbumes confirmados por Yei (1-ene-2027); los demás, provisionales.** Cada objeto tiene su pintura en `img/aventura/objetos/<id>.webp`, 200 x 200 y sin fondo (`Game.MochilaUI.OBJETOS`); uno nuevo sin dibujo hace fallar `test/prueba_bazar.js`.

| Qué | Para qué sirve |
|---|---|
| **Billetes** de tren, barco y barco volador | Viaje rápido, con su animación, a lugares descubiertos que ya se pueden pisar. Tren y barco tienen su red (`red`); el volador llega a todos. Incluye el primer viaje de pago a ese lugar. |
| **Mapas del tesoro** | Abren un lugar secreto para un duelo con Moxy. Solo los vende Quincy Tack. |
| **Llaves** (`abre: "compra:<id>"`) | Abren un lugar opcional. La primera, la relojería de la familia de Otto. |
| **Adornos** | Tableros, fundas (el dorso), bordes, encuadernaciones y acabados del Álbum, vitrinas, medalleros y cosas para Ulu. Solo cambian el dibujo. Se ven en todos los modos, en la pantalla de quien los compró (`trika.adornos`); en Aprende, no el tablero. Se apagan en «Efectos y ayudas». El borde tapa el metal del nivel, pero no los remaches ni el color del dueño. **Lo que lleva Ulu** está pintado en `img/ulu/adornos/`; su sitio, en `ULU` (`js/grafica/adornos.js`), vale para la clara y la violeta, y solo sale en la cara de «habla». **Fundas pintadas** (pedido de Yei, 1-ene-2027): `img/aventura/fundas/<id>.webp` (512 × 512, iguales del derecho y del revés), anotadas en `PINTADAS` de `adornos.js`. Desde el 1-ene-2027 lo están todas: una funda sin pintura no se ve. Hay una por elemento, el dorso antiguo, el del emblema violeta, el de la Historia y cuatro de lujo (acero, oro, joyas y diamantes), las más caras. Solo se descarga la que se lleva puesta y las que se están viendo; mientras llega, se ve el dorso oficial. **Los demás adornos pintados** van igual, cada tipo en su carpeta: `albumes/` (640 × 960; la cubierta se ve cerrada un momento al abrir el Álbum), `tableros/` (960 × 960; un solo cuadro que el código corta en dieciséis losas, con los Nexos más claros) y `muebles/` (800 × 1200; vitrinas y medalleros). Los tableros cuestan más que lo demás de diario. |
| **Vitrina** | Una sola carta Muy rara, la cosa más cara de la tienda. Nunca es de un jefe, una hazaña ni la historia. Al comprarla tarda en haber otra. |

Reglas: la historia principal solo pide pagar un pasaje y **nunca exige comprar un objeto** (lo comprueban `npm run escenas`, `npm run atlas` y `test/prueba_bazar.js`), se sabe qué se compra y nada da ventaja en un duelo. Un adorno sin precio no se vende: lo da una escena con `[adorno: id]` o Moxy.

### El Álbum que se amplía (30-dic-2026, pedido de Yei)

El Álbum empieza sencillo y crece con coronas (`album` en `aventura/bazar.json`; guardado en `trika.aventura`, campo `album = {f, p, c}`). Siempre se ve, gratis, lo que hace falta para jugar: dibujo, nombre, rareza, valores, coste, elemento y nivel. Se compra en la Aventura y vale en todos los modos.

| Qué | Para qué | Cuándo sale |
|---|---|---|
| **Crónica de las cartas** | Estadísticas y afinidad de cada carta; ordenar por las más usadas | Desde el principio |
| **Libro de leyendas** | Texto de la criatura, y cuándo y dónde se consiguió | Desde el principio |
| **Álbumes por familia** | Dragones, demonios, criaturas del agua… como capítulos y como filtro (`Game.ALBUM.FAMILIAS`) | Al llegar al camino de Umbra |
| **Álbum de personajes** | Retrato, datos e historia de quien ya se conoce | Capítulo 2 |
| **Álbum de Mentores** | Lo mismo, con los Mentores que se han dejado ver | Capítulo 3 |
| **Páginas nuevas** | Sitio para 30 cartas más; la última se puede repetir siempre | Desde el principio |
| **Caja de mazo** | Sitio para un mazo más: se empieza con una caja y se llega a siete (Yei, 1-ene-2027; antes, 5 gratis y tres estuches) | Desde el principio |
| **Cajas pintadas** | Cambian el dibujo de la caja de cada mazo (adorno `caja`, `img/aventura/cajas/`) | Según la tienda |
| **Acabados** | Plata, oro o piedras preciosas encima de cualquier cubierta (adorno `acabado`). Las esquineras están pintadas en `img/aventura/acabados/` (`A.esquineras` en `adornos.js`; en pantalla, `.al-cantos` en `styles.css`): una que se gira, o cuatro ya orientadas | Según la tienda |

**Sitio y depósito.** Caben `Game.ALBUM.SITIO` cartas (90). Las que no caben **no se pierden**: quedan en depósito, Nell las guarda y no pueden ir en un mazo de Aventura hasta tener páginas. Las del mazo inicial nunca van a depósito y las de la historia no ocupan sitio. Quien ya jugaba recibe de una vez el sitio que necesitan sus cartas y conserva todos sus mazos.

**Mazos y cajas** (Yei, 1-ene-2027: «Los mazos son sub conjuntos del álbum general»). Un mazo solo se arma con cartas del Álbum que no estén en depósito (`Game.Mazos.mias`), nunca lleva dos iguales y la misma carta puede ir en varios. Nadie pierde los mazos que ya tenía; quien había pagado estuches conserva su sitio. La caja de cartón y cordel es gratis; las pintadas se eligen mazo a mazo en «Mis mazos» o para todos en la Mochila.

**Libros de personajes y de Mentores** (`aventura/fichas.json` → `Game.FICHAS`; lógica en `js/juego/fichas.js`; se abren desde la Mochila). Nadie aparece antes de conocerlo, cada página tiene su condición (`si`) y un Mentor puede salir sin nombre (`alias`) hasta que se sepa. Nunca se dice cuántos faltan. Lo que ya se supo se guarda en `fichas` y no se olvida en otra travesía. Al escribir una escena nueva, añadir la página que descubre; una ficha solo cuenta lo que ya contó una escena. Dibujos de los Mentores: `img/aventura/mentores/`.

Prueba: `test/prueba_ampliaciones.js`. Precios de los álbumes, confirmados por Yei (1-ene-2027); páginas y huecos, provisionales.

### Vitrina, medallero y medallas (1-ene-2027, pedido de Yei)

- **Medallas** (`aventura/medallas.json` → `Game.MEDALLAS`; lógica y dibujo en `js/juego/medallas.js`, `Game.Medallas`): hitos que se ganan jugando la Historia. Cada una sube de bronce a plata y a oro. Se guardan en `v.medallas`, no se pierden y pasan a la otra travesía. No dan coronas ni ventajas y **nunca se venden**. Nunca se dice cuántas hay, cuántas faltan ni cuánto queda para el metal siguiente. Se revisan al acabar un duelo, una escena o una compra, y se anuncian ahí mismo. Se ven en Premios → Medallas.
- **Para añadir una:** su entrada en `medallas.json` (tres cuentas que suban y tres frases), cómo se cuenta en `MIDE` y su grabado en `GRABADO`. En el medallero caben veinte.
- **Medallero** y **vitrina de trofeos** (adornos `medallero` y `vitrina`): lo que se vende es el mueble. Sin él, las medallas y los trofeos salen sueltos, como siempre. Toda vitrina pintada tiene la misma forma: cuatro baldas a la altura de `Game.Vitrina.BALDAS`, con tres piezas en cada una.

Prueba: `test/prueba_medallas.js`. Precios de tableros y cubiertas, confirmados por Yei (1-ene-2027); muebles, provisionales.

La **Mochila** (botón del mapa o tecla B) enseña billetes, tu Álbum y sus libros, mapas, llaves, encargos, adornos y recuerdos. Nunca dice cuántos hay.

## Hazañas, coronas y tiendas

- **Hazañas:** `aventura/hitos.json`. Cada una tiene una condición y abre un camino, da coronas, una carta o un título.
- **Las coronas, los personajes y todo lo demás de la economía solo existen en la Aventura** (Yei, 26-dic-2026): el modo libre (Versus, dos jugadores y red) no gana ni gasta nada.
- **Números:** `aventura/economia.json`. Después de cambiarlos, `npm run escenas` y `npm run economia` (simulador; supone probabilidades de ganar, no las mide).
- **Colecciones de cada tienda:** `Game.Economia.SETS`. Solo se vende hasta Rara, menos la carta única de la vitrina (Muy rara; «El bazar»).
- **Antes de cada duelo** la ficha dice cuánto se gana y cuánto se pierde de verdad (`Economia.condiciones`). Perder o rendirse cuesta según el nivel del rival (`derrota`); practicar, nada.
- **Sin deudas:** nunca se pierde más de lo que hay en la cartera; el resto lo perdona la Orden del Compás. Con tres derrotas seguidas (`recuperacion`) dejan de contar para la fama.
- **Trabajo:** con menos de 40 Cr, Edda (Plaza del reloj) ofrece un encargo que paga siempre, sin duelo. Es la escena `trabajo_<tendera>.txt`; los id de sus elecciones empiezan por `trabajo_` y se vuelven a preguntar cada vez.
- **Duelo con garantía** (`garantia`): contra quien ya venciste, desde Guardián y con fama. Se apartan coronas; al ganar vuelven y el premio es doble, al perder se quedan allí, y con empate o si el duelo no termina se devuelven.
- **Viajes** (`viajes`): el primer viaje a un destino opcional se paga; volver es gratis. Lo que pide la historia va aparte, en `pasajes`.
- Un duelo se cobra una sola vez: `alTerminar` descarta un `id` ya resuelto y guarda todo a la vez.
- Sin azar comprado, dinero real, premios diarios ni ofertas con prisa. **No hay cofres** (Yei, 26-dic-2026).

## Torneos, expediciones, tablón y Códice (fases 2 y 3, 26-dic-2026)

Lógica en `js/juego/actividades.js`; pantallas en `js/interfaz/mapa.js` y `codice_ui.js`. Prueba: `npm run test:actividades`.

- **Actividad** = un lugar del mapa con `duelos: [npc, npc...]` (tipo `copa` o `expedicion`) y su entrada en `actividades` de `economia.json`: `precio`, `premio` (primera vez), `repetir` (las demás), `fama` mínima, `patrocinio` (quién puede pagar el pase) y `titulo`. Se paga una vez, al empezar; se cancela con devolución antes del primer duelo; se puede dejar entre duelos. Perder la termina sin más coste. Las rondas no pagan ni cobran.
- **Copa de la Campana: torneo de 16** (reglas de Yei, 30-dic-2026; `js/juego/torneo.js`, `js/interfaz/torneo_ui.js`, prueba `npm run test:torneo`): bloque `torneo` de su actividad en `economia.json`. Eliminación directa; quien juega es el 1, Isaura Cobre la 16 y solo se cruzan en la final; los otros 14 se sortean en cada inscripción. Cada ronda, al mejor de tres (`gana: 2`); se puede descansar entre partidas. Los duelos entre rivales los resuelve el juego con la `fuerza` de su nivel, y todo el cuadro sale de una semilla guardada (`v.actividad.s`): recargar o cancelar no cambia el sorteo. Quien pierde una ronda queda fuera y no puede volver hasta ganar `espera` duelos en otros sitios; después paga otra vez. Premio: coronas, la copa, el título y, la primera vez, una carta Muy rara (`carta`) que no se vende. Precio, premio, espera y carta: aprobados por Yei (31-dic-2026).
- **El anunciador** (personaje y dibujo de Yei, 31-dic-2026; clave `anunciador`; dibujo y nombre, Felix Clarion, aprobados por Yei): presenta cada ronda y al rival que toca, una vez por ronda (`v.actividad.p`), y anuncia el resultado de cada partida en el recuadro final, en el lugar de la guía. **No participa**, ni juega, ni tiene Mentor. Debe actuar como un anunciador de verdad (Yei): levanta a la grada, anima a los dos lados y presenta a cada concursante como a una estrella, con su nombre al final. Quien juega es siempre el lado azul; el rival, el rojo. Escena `aventura/escenas/torneo_anuncio.txt`: secciones `ronda1` a `ronda4` y `presenta:<rival>`, que se cuentan seguidas (`Game.MapaUI.presentar`); frases cortas en `torneo.anuncios` de `chismes.json`. Broma fija: nadie le ha dicho cómo se llama quien juega. Un inscrito nuevo necesita su `presenta:` y su informe: lo exige `npm run escenas`.
- **La cara del rival** (Yei, 1-ene-2027): al acabar un duelo de la Copa, el recuadro final enseña al rival de medio cuerpo: con su derrota si la tiene (`tristeza`; hoy Sparky e Isaura), alegre si te gana y neutral si empata o le falta esa cara (`FinPartida.htmlAventura`, clase `.copa`). Solo en la Copa. **Felix** tiene cuatro caras: la duda (la mano en la oreja) y la emoción, que lleva la clave `tristeza` y no es triste; salen poco, para que sorprendan.
- **La jueza** (Yei, 31-dic-2026): la Maestra Odila es la autoridad del torneo. Tampoco participa. Al acabar una Copa da su veredicto junto a Felix, **siempre**, también cuando la escena del Coliseo ya se contó: secciones `fuera` (hay que volver a empezar desde octavos: «Aún tienes lecciones por aprender») y `campeon` («No dejas de sorprenderme») de la misma escena, con tres versiones cada una. Queda apuntado en `v.copa.d` hasta que se cuenta (`Game.Torneo.veredicto`, `Aventura.escenaPendiente`). Nunca levanta la voz: sus frases no llevan exclamaciones, y la prueba lo vigila.
- **La grada** (pedido de Yei, 30-dic-2026; textos aprobados el 1-ene-2027): el grupo anima detrás de cada presentación de Felix, al quedar fuera y al ganar, en la misma escena. Está quien puede estar: los seis desde la plaza (Corvin, solo hasta los talleres), sin Ivo ni Corvin después de la torre, y sin Maren ni Ivo cuando ya zarparon (`bandera ivo=con_maren`). Con los candados (`elección trato_mano=2`), Tesa se queda lejos hasta la hoguera. Nadie dice para quién es el sitio vacío. Los siete momentos los recorre `test/prueba_torneo.js`; en el Banco de pruebas, grupo «Coliseo».
- **El Estandarte** (Yei, 31-dic-2026 y 1-ene-2027): el de Ferrum lo da siempre la torre; la Copa no entrega otro. Se entrega «a las ocho en punto», y en Ferrum siempre son las siete: quien gana la Copa antes de la torre queda anotado por Odila, y quien la gana después oye que lo ha merecido dos veces. Sale una vez (`bandera copa_estandarte`). Nunca se dice cuántos hacen falta.
- **Rivales de paso** (pedido de Yei, 31-dic-2026; `js/juego/de_paso.js`, `Game.AVENTURA_DE_PASO`, prueba `test/prueba_de_paso.js`): los tres invocadores de paso aparecen al azar en lugares ya superados para un duelo de práctica. **Los 14 de la Copa solo están en la Copa** (Yei, 31-dic-2026, más tarde; `del_torneo` 0); para el mundo están los entrenadores (abajo). Los tres de siempre siguen fijos en las Pozas y los Canales. Se ve su cara junto al lugar; pagan y cuestan como cualquier práctica, sin garantía, y no cuentan como victoria del lugar. Cambian cada pocas victorias y salen de una semilla guardada (`v.paso`). Los más fuertes esperan a que avances (`nivel`). Números provisionales.
- **Entrenadores del mundo** (diseñados por Yei, 31-dic-2026: «como los entrenadores que aparecen sueltos en el mapa de Pokémon»; `Game.AVENTURA_ENTRENADORES` en `js/datos/aventura.js`, lógica en `js/juego/de_paso.js`, prueba `test/prueba_entrenadores.js`): doce invocadores, cada uno fijo en su lugar, que salen cuando ese lugar queda superado. Nombres, edades, niveles, estilos, lugares y retratos: aprobados por Yei. Personalidad, frases, avisos, elementos y mazos: provisionales. Duelo opcional de práctica: paga y cobra como un invocador de paso, sin garantía; no cuenta para el lugar y no cambia la historia. **Cada uno regala una carta la primera vez que se le gana** (lista de Yei, 31-dic-2026; `entrenadores` en `aventura/reparto.json`, `Game.Aventura.guarda`); a quien ya le había ganado, en su próxima victoria. Va aparte de las coronas, está en su mazo, tiene dibujo y es como mucho Infrecuente; `npm run reparto` lo comprueba. Algunas también salen en las tiendas, porque van con un mazo hecho. Su cara sale en el mapa a la izquierda del lugar, en un recuadro (a la derecha, en un círculo, quien está de paso). **Belladonna copia tu estilo** (Yei: «Sí, que copie»; `ia: {copia: 1}`, `Game.Aventura.copiar`): al empezar el duelo mira en este navegador los últimos 5 contra la CPU, también los de Versus, y desde 3 elige ataque, defensa o líneas según en qué destaques; si nada destaca, juega equilibrada. Solo lee, no envía nada, y lleva siempre su mazo y su nivel. Ganar a la adivina en las Pozas de la luna no cuenta para la hazaña de ese lugar, que es de los invocadores de paso. El nombre visible sale solo de `nombre` en `npcs.json`; las claves no cambian. Llevan cinco caras (todas menos el enojo, que cae en la neutral), aprobadas por Yei. `mana` en `extras.json` baja el coste del mazo de Otis (250), que por eso juega cartas baratas. Fuerza contra una IA de su nivel (200-300 partidas; los Hechiceros, 100): entre el 34 y el 53 %.
- **Escenas del torneo:** `antes`, `repetir`, `derrota`, `victoria:ronda1`, `victoria:ronda2`, `victoria:ronda3` y `victoria:<campeona>`. Las de ronda salen siempre. `[duelo: isaura_cobre]` al final lleva al duelo que toque: el rival lo dice el cuadro.
- **Participantes:** 14 invocadores sin peso en la historia; sus Mentores no se enseñan (Yei). En `extras.json`, además de `elemento` e `ia`, admiten `elemento2`, `gusta` ({cartas: [ids]} o {lado: n}), `mana` (mazo flojo a propósito) e `ia: {azar: 1}` (cada partida, una manera distinta). Valeria no habla: sus frases van entre paréntesis y se muestran como gestos. Cascabel conserva la clave interna `lazuli` (así se llamaba antes de ser arlequín).
- **Hoy:** la Copa (Ferrum, 60 Cr), Vivero Hundido (Umbra, 40 Cr) y Astillero sin Mar (Ferrum, 70 Cr).
- **Patrocinio:** Edda Krell paga el pase a cambio de la mitad de las coronas del premio. Si se pierde, nada que deber; la pieza y el título son siempre del jugador.
- **Escenas:** `antes` y `repetir` acaban en el primer duelo; cada `victoria:<npc>`, en el siguiente; la última, sin duelo.
- **Objetos clave** (`aventura/encargos.json`, `Game.Objetos`; idea de Yei, 27-dic-2026): cosas que pide un encargo y que se compran en las tiendas. Una escena abre el encargo con `[bandera: <id>=busca]` y lo cierra con `[bandera: <id>=listo]`; para saber si ya se tiene algo, `[si: objeto <id>]`. Solo están a la venta mientras hacen falta, y el Diario dice qué falta y dónde buscarlo. Siempre son opcionales: **la historia principal nunca exige un encargo**. Cada encargo dice cuándo aparece (`abre`, un lugar superado), el texto de su botón dorado (`empezar`) y lo que comenta Ulu en el mapa (`aviso`). El primero es el ojo de Remiendo (botón, hilo y aguja), en `t1_c1_convocatoria.txt`: tras el capítulo 2, Mili está en el bosque, un espíritu suelto la asusta y Remiendo se vuelve gigante por primera vez. El Mercado nocturno lo atiende Lorne o Lotte según la mano: lo que se venda allí debe tenerlo cada uno. Un objeto nuevo necesita su dibujo en `Game.TiendaUI.icono`.
- **Figuras de una sola imagen** (`figuras` en `aventura/extras.json` → `Game.FIGURAS`): apariciones como Remiendo gigante. Entran y salen con `[entra: Remiendo centro]`, sin expresión, y nunca hablan. Imágenes de los Mentores en `img/aventura/mentores/`.
- **Códice** (`aventura/codice.json`): objetos que no son cartas. `de` dice de dónde sale cada uno: `nodo` (superar un lugar), `actividad`, `tablon` o `tienda` con `precio` fijo. Imagen `img/aventura/codice/<id>.webp`. Es una pantalla aparte del Álbum (Yei). Nunca dice cuántas piezas hay. Se conserva en otra travesía y se llena solo para quien ya había superado un lugar.
- **Tablón del Gremio** (Greenland y Plaza del reloj, tras el Camino a Ferrum): un encargo a la vista, que se cobra solo al cumplirlo en un duelo normal, y acertijos de un turno (`js/datos/acertijos.js`, formato de las lecciones de Aprende). Pagan la primera vez y se repiten gratis; todos resueltos dan una pieza. La prueba comprueba que cada acertijo tiene una sola casilla buena.
- **Lo de mérito no se vende** ni sale al azar: la copa, los títulos, las piezas de las expediciones y la insignia solo se ganan.
- **Sin hacer** (del documento de Yei): información y servicios de pago, sede y relaciones, y proyectos a largo plazo.

## Reparto de las cartas

`aventura/reparto.json` (editable a mano) dice de dónde sale cada carta de los ocho mazos de los rivales, además de las 60 de base: 15 en duelos, 10 en eventos y 15 en la tienda.

- **Rivales:** cinco cartas cada uno, en orden. La primera al vencerlo y las demás por retos: más de 10 de vida, sin exhumar, 10 turnos propios o menos, y por Nexos o Tríada (`Game.Aventura.RETOS`). Una por duelo como mucho; la ficha del mapa dice cuál es el siguiente reto.
- **Hazañas:** `hazanas` da una carta de evento por hazaña. Las de los otros siete mazos aún no tienen evento.
- **Rarezas:** premios y tienda, hasta Rara. Muy rara, solo en cierres de capítulo, jefes y finales. Lo que enseña el juego lo fija `Game.RAREZA_VISIBLE` (`Game.rarezaVisible`, `Game.cartaOculta`).
- `npm run reparto` comprueba el archivo; con `-- --rehacer` lo vuelve a escribir desde cero (se pierden los cambios a mano). `npm run escenas` lo pasa al juego (`Game.REPARTO`).

## Posturas

`js/juego/postura.js` calcula cómo te trata cada personaje a partir de la **confianza** (respuestas, mano, cuánto exhumas) y el **respeto** (duelos contra él y tu fama):

- **Fama:** con pocas victorias eres *novel* y algunos te miran por encima del hombro; con muchas eres *temible* y los orgullosos te ven como una **amenaza**.
- **Postura:** aliado, rival, neutral, desdén, amenaza o enemigo. La ficha del mapa y el diario dicen siempre **por qué**.
- Solo cambia textos y escenas. No toca la IA ni las reglas (la manera de jugar de cada quien es fija: `ia` en `extras.json`).

## Guardado

`trika.aventura`, formato 3 (`Game.Aventura.vacio()` enseña los campos). Convierte el formato anterior y descarta lo dañado al leer. «Nueva travesía» conserva cartas, coronas,
hazañas y récord contra cada rival, y vuelve a empezar la historia.
