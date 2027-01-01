# Arte con ChatGPT (Codex)

Solo cuando el usuario lo pida: cada imagen gasta cupo de su cuenta de ChatGPT (aproximadamente un 1 % del cupo de 5 horas). Necesita `codex` y `ffmpeg` en el PATH.

## Ilustraciones de cartas

1. **Elegir criaturas.** Conviene completar sets: así se abren mazos hechos enteros (`docs/ASIGNACION_MAZOS.md`).
2. **Escribir su indicación** en `indicaciones_cartas.txt`, una línea por criatura, en inglés: `id|qué se ve / frame of material del marco`. Fiel a su mito, sin parecerse a diseños de otros juegos. Los cíclopes piden «exactly ONE single huge eye» o salen con dos.
3. **Generar:** `node tools/arte/chatgpt/cartas.js --n 50 --hilos 3`. Si se acaba el cupo, espera y sigue solo. Con `AVISO` marca las que no tienen fondo transparente o no son redondas.
4. **Revisar a ojo** lo que deja en `tools/arte/originales/revisar/`: `node tools/arte/chatgpt/hoja.js hoja.png 256 6 <archivos>`. Para rehacer una, borrar su archivo de `revisar/`, corregir la indicación y usar `--ids`.
5. **Integrar:** copiar las buenas a `img/cards/`, luego `npm run imagenes` y `npm run basico:recursos` (miniaturas del Modo básico), y compilar.

## Fondos

`indicaciones_fondos.txt` y `node tools/arte/chatgpt/fondos.js`. El centro debe quedar tranquilo y oscuro: ahí va el tablero, y en el celular de pie solo se ve esa franja. Copiar el JPG bueno a `img/fondos/`.

Los originales en grande quedan en `tools/arte/originales/`, fuera de git.

## Personajes de la Aventura

Seis expresiones por personaje (neutral, alegre, enojo, sorpresa, tristeza, duda) en dos hojas de tres figuras; `estilo_personajes.jpg` es la hoja de estilo aprobada por Yei.

1. **Ficha** en `indicaciones_personajes.txt`: `id de npcs.json|altura relativa|descripción en inglés`. Si ya hay un aspecto aprobado, dejarlo en `tools/arte/originales/personajes/ref_<id>.png`.
2. **Generar:** `node tools/arte/chatgpt/personajes.js --ids tesa,milo`. Recorta, alinea con la neutral y deja `../originales/revisar_personajes/<id>_<expresión>.webp`. Se comparan con su ficha de `aventura/npcs.json`; los aprobados, con sus seis expresiones, se copian a `img/aventura/personajes`.
3. **Revisar:** misma persona y ropa en las seis, caras distintas a simple vista, manos bien, sin halo. Para repetir una hoja: `--ids tesa --rehacer B` (o `A`, `AB`). `--cortar` vuelve a recortar sin gastar cupo.
4. **Índice:** `npm run personajes` (`js/datos/personajes_arte.js`). Cómo se usan en pantalla: `docs/NOVELA_VISUAL.md`.

## Mapas, fondos e ilustraciones de la Aventura

`node tools/arte/chatgpt/escenarios.js [--ids costa,arena] [--hilos 3] [--rehacer]`

- Indicaciones: `indicaciones_escenarios.txt` (`id|referencias|escena`). El id es el del fondo en `aventura/extras.json`; `mapa_umbra` y `mapa_ferrum` son los mapas de región, con los lugares en las posiciones de `js/datos/aventura.js`.
- Estilo aprobado por el usuario el 25-dic-2026: `img/aventura/mapas/mundo.jpg` y `img/aventura/fondos/molino_interior.jpg`, que van como referencia en cada pedido.
- Originales en `../originales/escenarios` (fuera de git); para revisar, `../originales/revisar_escenarios/<id>.webp`. Los aprobados se conectan con `node tools/arte/chatgpt/conectar_escenarios.js id1,id2` y después `npm run escenas`.
- Para cambiar un solo detalle de una imagen buena: `--ids mapa_ferrum --corregir "qué cambiar, en inglés"`.
- Los lugares secretos no se pintan en los mapas de región: serían una pista antes de tiempo.

## Diseños nuevos de los personajes (26-dic-2026)

- `node tools/arte/chatgpt/personajes.js --muestra [--ids a,b] [--rehacer A]` pinta un solo retrato neutral por ficha de `indicaciones_disenos.txt` (`id|persona o bestia|referencias|descripción|pose|mirada`) en `../originales/muestras/` (fuera de git). Referencias: `@estilo`, `@dorso`, `@actual` (retrato vigente) y `=id` (otra muestra, que se espera).
- **Regla del usuario:** todos miran a los ojos de quien juega, con una emoción propia. Una cara con la mirada perdida se descarta y se repite.
- **Un solo rasgo imposible de olvidar por personaje**; lo demás, discreto.
- Un diseño aprobado se copia a `../originales/personajes/ref_<id>.png` antes de pintar sus expresiones.

## Turno y cupo (decisión del usuario, 26-dic-2026)

ChatGPT no debe quedar ocioso, pero **los recursos del juego van antes que las cartas**.

- `comun.js` lleva el turno: `personajes.js`, `escenarios.js` y `piezas.js` lo toman al arrancar y `cartas.js` espera mientras lo tengan. Durante un trabajo largo con recursos: `node tools/arte/chatgpt/comun.js reservar` y, al acabar, `liberar` (`estado` dice quién lo tiene y cuántas imágenes van hoy).
- Las cartas dejan sin usar unas 40 imágenes del tope diario (unas 313) y el 15 % de la ventana de 5 horas, para que siempre se pueda pedir un recurso.
- `cartas.js --n 81` toma las siguientes sin imagen: primero las que tienen indicación escrita y después mazo a mazo, empezando por el que menos le falta (al completarse, ese mazo hecho queda disponible para las personas). Sin indicación, ChatGPT decide la escena con el nombre y la descripción de la base; pose, luz y marco salen del id. `--ver` enseña la cola sin gastar. Todas se revisan a ojo antes de pasar a `img/cards`.
- `piezas.js` pinta piezas sueltas (dorso, marcos, símbolos) de `indicaciones_piezas.txt` en `../originales/piezas/`; ninguna entra en el juego hasta que el usuario elige.

## Criterio para aprobar una carta (Yei, 28-dic-2026)

1. ¿Es a primera vista, a 160 px, una **criatura fantástica** con la que alguien quiera jugar? Patrón: las primeras 755.
2. Se rechaza si parece una persona normal (aunque lleve túnica, orejas de punta o un animal en la mano), un santo o un ángel de vitral, un animal corriente aunque sea grande, un paisaje, un objeto cotidiano, alguien famoso u otra versión de una criatura que ya existe.
3. Solo después se mira si cumple la descripción, el marco y la transparencia.

`excluidas.json`: las apartadas, por motivo; `cartas.js` no las pinta solas (con `--ids` sí, desde cero). `historia_por_rehacer` son cartas que la Aventura entrega: siguen en el juego hasta tener diseño nuevo. Imágenes retiradas: `../originales/retiradas`.

## Gemini, relevo de ChatGPT (decisión del usuario, 28-dic-2026)

Cuando a ChatGPT no le queda cupo **para las cartas** (su límite, el margen diario o el de 5 horas), `cartas.js` sigue solo con Gemini, hasta **3 imágenes al día** (`TOPE_DIARIO` en `gemini.js`, lo fija el usuario). No hay que hacer nada. Aparte de eso, solo si el usuario lo pide:

- `node tools/arte/chatgpt/cartas.js --motor gemini --ids 994` pinta esas cartas con Gemini, sin contar el tope diario; `piezas.js` también admite `--motor gemini`.
- `node tools/arte/chatgpt/comun.js estado` dice cuántas lleva hoy y cuánto cupo semanal queda.
- **Cupo:** las imágenes tienen un cupo aparte, mucho menor que el que muestra `estado`: el 29-dic-2026 se agotó con 6 imágenes en dos días, aunque decía 82-90 % libre, y no vuelve hasta el 4-ene-2027 (error 429, «reset after 142h»). No contar con más de unas 6 por semana. La cola de cartas deja sin usar un 25 % para lo que pida el usuario. Es su cuenta de Google, sin API de pago: no se paga por imagen.
- **Límites:** 1024 px como máximo. Por eso los personajes, los escenarios y los retoques siguen solo con ChatGPT: necesitan hojas más grandes y el mismo pincel en las seis expresiones.
- **Cuáles son suyas:** `../originales/gemini.json`. Se revisan a ojo igual que las demás; en cuanto una entre en el juego, nombrar a Gemini en `CREDITOS.md`.
- **La web de Gemini, a mano** (`gemini_web.js`, pedido del usuario, 29-dic-2026; en prueba): Claude prepara los pedidos y recoge las descargas; quien escribe en la web es el usuario. **No automatizarla:** el `robots.txt` de gemini.google.com prohíbe `/app/` a los programas y las condiciones de Google no permiten saltárselo; el riesgo sería su cuenta.
  1. `node tools/arte/chatgpt/piezas.js --web --ids a,b --archivo indicaciones_web.txt [--rehacer]` deja `../originales/gemini_web/pedidos.html`, con botones para copiar cada referencia y cada pedido. No pinta ni toma el turno. Los pedidos de la web van en `indicaciones_web.txt`, sin hablar de franquicias, juguetes ni figuras: la web rechazó dos veces los Mentores de Greta y del Novato (una galleta de jengibre y un hada) por «third-party content providers», también con el texto reescrito. A la segunda no se insiste: esa imagen se deja para ChatGPT.
  2. El usuario lo pega en Gemini y, cuando sale la imagen, clic derecho → «Copiar imagen» y Ctrl+V en el recuadro de puntos de ese pedido: la página la guarda en Descargas como `gemini_<id>.png`.
  3. `node tools/arte/chatgpt/gemini_web.js recoger` pasa solo lo pegado en la página a `../originales/gemini_web/<id>.png` y avisa si no tiene fondo transparente. Las bajadas con el botón de Gemini no se emparejan solas (pueden ser otras imágenes del usuario): se miran y se indica cuál es, `recoger <id> "<archivo>"`. Nada pasa al juego sin que el usuario elija.
  - Google no publica cuántas imágenes da gratis: el límite va por uso, se renueva cada 5 horas y tiene tope semanal. Sin plan, se descargan a 1K. Visto en seis emblemas que hizo el usuario en la web (29-dic-2026): PNG de 1024×1024 con fondo transparente y sin marca visible. La primera pieza pedida así, el sapo de Doxy (`guia_doxy`), salió a la primera y con buen recorte, pero con el contorno más grueso y el acabado más mate que los Mentores de ChatGPT: para que se parezcan, poner como referencia un Mentor ya aprobado. Falta medir cuántas salen al día.
- **Instalación** (hecha el 28-dic-2026): Antigravity, el programa oficial de Google (`%LOCALAPPDATA%\agy\bin\agy.exe`, https://antigravity.google/docs/cli/overview). La sesión la abre el usuario con `agy login`; si caduca, `estado` lo dice. Se llama en una carpeta vacía y con la terminal denegada: no lee ni toca el proyecto.
