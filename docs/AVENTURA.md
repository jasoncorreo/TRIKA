# Aventura: cómo se escribe y se amplía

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
- Dos personajes no comparten sitio: si alguien habla mientras otro ocupa el suyo, `npm run escenas` da error.
- Nada se guarda hasta que la escena acaba. Una respuesta no se vuelve a preguntar en la misma travesía.
- El guardado apunta las respuestas por **posición**: en una elección ya publicada, añadir opciones al final y no reordenarlas.

## Un personaje

1. Ficha en `aventura/npcs.json`: nombre, región, `rango` (nivel de la CPU; sin él no combate), rasgos y frases por momento del duelo.
2. En `aventura/extras.json`: nombre corto del tablero, color, `mazo` (número del mazo hecho del que parte; uno con todas sus ilustraciones), `elemento` (1-8; la mitad de sus cartas serán de ese elemento) e `ia` (su manera de jugar: `ofensivo` de 0 a 1 y `pesos`, que multiplican a los de su nivel). Después de tocarlos: `node test/medir_rivales.js --rivales <id>`; debe ganar entre el 35 % y el 65 %.
3. Retratos en `img/aventura/personajes/<id>_<expresión>.webp` (las seis expresiones; se generan con `tools/arte/chatgpt/personajes.js`) y `npm run personajes`. Solo invocadores y bestias que acompañan: los espíritus de carta se ven con el dibujo de su carta. Sin retrato sale una figura en penumbra dibujada por código.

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

## Hazañas, coronas y tiendas

- **Hazañas:** `aventura/hitos.json`. Cada una tiene una condición y abre un camino, da coronas, una carta o un título.
- **Las coronas, los personajes y todo lo demás de la economía solo existen en la Aventura** (Yei, 26-dic-2026): el modo libre (Versus, dos jugadores y red) no gana ni gasta nada.
- **Números:** `aventura/economia.json`. Después de cambiarlos, `npm run escenas` y `npm run economia` (simulador; supone probabilidades de ganar, no las mide).
- **Colecciones de cada tienda:** `Game.Economia.SETS`. Solo se vende hasta Rara.
- **Antes de cada duelo** la ficha dice cuánto se gana y cuánto se pierde de verdad (`Economia.condiciones`). Perder o rendirse cuesta según el nivel del rival (`derrota`); practicar, nada.
- **Sin deudas:** nunca se pierde más de lo que hay en la cartera; el resto lo perdona la Orden del Compás. Con tres derrotas seguidas (`recuperacion`) dejan de contar para la fama.
- **Trabajo:** con menos de 40 Cr, las tenderas de Molen y de la Plaza ofrecen un encargo que paga siempre, sin duelo. Es la escena `trabajo_<tendera>.txt`; los id de sus elecciones empiezan por `trabajo_` y se vuelven a preguntar cada vez.
- **Duelo con garantía** (`garantia`): contra quien ya venciste, desde Guardián y con fama. Se apartan coronas; al ganar vuelven y el premio es doble, al perder se quedan allí, y con empate o si el duelo no termina se devuelven.
- **Viajes** (`viajes`): el primer viaje a un destino opcional se paga; volver es gratis. Un lugar de la historia principal no puede costar: la prueba termina la temporada sin pagar ninguno.
- Un duelo se cobra una sola vez: `alTerminar` descarta un `id` ya resuelto y guarda todo a la vez.
- Sin azar comprado, dinero real, premios diarios ni ofertas con prisa. **No hay cofres** (Yei, 26-dic-2026).

## Torneos, expediciones, tablón y Códice (fases 2 y 3, 26-dic-2026)

Lógica en `js/juego/actividades.js`; pantallas en `js/interfaz/mapa.js` y `codice_ui.js`. Prueba: `npm run test:actividades`.

- **Actividad** = un lugar del mapa con `duelos: [npc, npc...]` (tipo `copa` o `expedicion`) y su entrada en `actividades` de `economia.json`: `precio`, `premio` (primera vez), `repetir` (las demás), `fama` mínima, `patrocinio` (quién puede pagar el pase) y `titulo`. Se paga una vez, al empezar; se cancela con devolución antes del primer duelo; se puede dejar entre duelos. Perder la termina sin más coste. Las rondas no pagan ni cobran.
- **Hoy:** Copa de la Campana (Ferrum, 60 Cr, campeona Isaura Cobre), Vivero Hundido (Umbra, 40 Cr) y Astillero sin Mar (Ferrum, 70 Cr).
- **Patrocinio:** Edda Krell paga el pase a cambio de la mitad de las coronas del premio. Si se pierde, nada que deber; la pieza y el título son siempre del jugador.
- **Escenas:** `antes` y `repetir` acaban en el primer duelo; cada `victoria:<npc>`, en el siguiente; la última, sin duelo.
- **Códice** (`aventura/codice.json`): objetos que no son cartas. `de` dice de dónde sale cada uno: `nodo` (superar un lugar), `actividad`, `tablon` o `tienda` con `precio` fijo. Imagen `img/aventura/codice/<id>.webp`. Es una pantalla aparte del Álbum (Yei). Nunca dice cuántas piezas hay. Se conserva en otra travesía y se llena solo para quien ya había superado un lugar.
- **Tablón del Gremio** (Molen y Plaza del reloj, tras el Camino a Ferrum): un encargo a la vista, que se cobra solo al cumplirlo en un duelo normal, y acertijos de un turno (`js/datos/acertijos.js`, formato de las lecciones de Aprende). Pagan la primera vez y se repiten gratis; todos resueltos dan una pieza. La prueba comprueba que cada acertijo tiene una sola casilla buena.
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
