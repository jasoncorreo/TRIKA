# Atlas bajo las nubes

El mapa de la Aventura como un mundo pintado que se descubre. Nace del documento maestro de Yei (26-dic-2026); la idea del efecto está en `docs/referencias/prototipo_nubes.html`. Se toma un patrón (explorar bajo la niebla), nunca contenido de otros juegos. Lugares, nombres y arte son los de `docs/LORE.md`.

Por fases, con una pausa al cerrar cada una para que Yei la pruebe:

1. **Niebla y estados en Umbra** (hecha, 261226.2313).
2. **El mundo y Ferrum bajo las nubes**, pasos cerrados con su condición, llaves de exploración y la barrera de los tres Nexos (hecha).
3. Lugares nuevos (mirador, cartógrafo, santuario…) y cuaderno de rumores.
4. Un submapa y un jefe regional con su sello.
5. Pulido: zoom, lista de destinos, sonido.

## Dos cosas distintas

| Lo que se sabe (`Game.Atlas.conocimiento`) | Qué se ve | Qué se puede hacer |
| --- | --- | --- |
| nada | nubes | nada; ni el mapa, ni el diario, ni un requisito lo nombran |
| avistado | un «?» con una silueta | marcarlo como destino |
| descubierto | terreno, lugar, nombre y ficha | leer lo que pide y, si está abierto, ir |

**A donde no se ha llegado no se le pone nombre** (Yei, 1-ene-2027: «si no hemos llegado a una ubicación en el mapa no debería aparecer dicho mapa»): un lugar cerrado se queda en silueta aunque sus nubes ya se hayan abierto. Se nombra al poder ir. Dos excepciones: lo que enseña la historia (`muestra`: la Arena con sus sellos) y otra travesía, donde ya se conoce.

| Si se puede ir (`Game.Aventura.estado`) | |
| --- | --- |
| oculto | un secreto sin su hazaña: no existe para quien juega |
| cerrado, abierto, superado | como siempre; superado no desaparece nunca |

Cómo se descubre: lo que se puede visitar o ya se superó; los **vecinos** de un lugar superado (`Atlas.vecinos`: no cuentan las rutas secretas ni las `callada`); la **zona** de un lugar superado; lo que ese lugar `muestra` aunque no sea vecino (cada Nexo enseña la Arena); y un **secreto** al conseguir lo que lo abre. Avistado es lo que está a un paso de algo descubierto. Al empezar, del mundo solo se ve el Bosque y se adivinan tres lugares de su entorno.

Reglas que no se rompen: lo descubierto no vuelve a cubrirse, tampoco en otra travesía; el borde nunca se despeja; un claro no destapa el sitio de un secreto (`test/prueba_atlas.js` exige 40 px de margen); nunca se dice cuántos lugares hay ni cuántos faltan.

## Datos (`js/datos/aventura.js`)

| Campo | Dónde | Qué es |
| --- | --- | --- |
| `nubes` | región | versión del mapa (`Atlas.CONTENIDO`) desde la que empieza cubierto. Sin ella, se ve entero |
| `NUBES` | región | imagen pintada de las nubes, 1152 × 768 webp; si falta, se genera una |
| `silueta` | lugar | cómo se llama mientras solo se adivina, sin contar qué es |
| `claro` | lugar | radio que se despeja al descubrirlo (130 si no se dice) |
| `zona` | lugar | `[x, y, radio]`, o una lista: lo que se despeja al superarlo |
| `muestra` | lugar | lugares que descubre al superarlo, aunque no sean vecinos |
| `sellos` | lugar | lugares cuyos sellos rompen su barrera |
| `corte` | ruta | paso cerrado a la vista (abajo) |
| `abre` | lugar o ruta | hazaña, o condición compuesta: `{y: […]}`, `{o: […]}`, `"lugar:…"`, `"llave:…"`, `"paso:…"`, `"bandera:x=y"`, `"mano:abierta"` (`Aventura.cumple`) |
| `callada` | ruta | no descubre ni deja adivinar el otro extremo (el Sendero de regreso) |

## Guardado (`trika.aventura`, formato 3)

`descubiertos` y `zonas` (lugares, nunca píxeles), `pasos` (abiertos), `llaves`, `sellos`, `nuevos` (lo que el mapa aún no ha enseñado: `id`, `zona:id`, `paso:id`, `sello:id`, `llave:id`), `destino` y `contenido` (versión del mapa, `Atlas.CONTENIDO`).

- `Aventura.guardar` llama a `Atlas.revisar`: el premio, el acceso y lo descubierto quedan siempre en el mismo guardado, antes de animar nada. Si el juego se cierra a mitad de la animación, se ve al volver.
- **Partidas anteriores** (`Atlas.alDia`; formato 2 o un `contenido` más viejo): en un mapa que ya se había pisado se veía todo menos lo secreto, así que todo eso sigue descubierto y no se anima. El mundo cuenta como visto desde el prólogo. Quien nunca entró en Umbra o en Ferrum los encuentra bajo las nubes. Las llaves ya ganadas sí se anuncian.
- **Al cubrir otro mapa o añadirle lugares:** sube `CONTENIDO` y pon ese número en `nubes`.

## Pasos cerrados

Un `corte` es un obstáculo en medio de una ruta: `{id, tipo, nombre, texto, llave, pista, accion, hecho}`. Se ve cuando se conoce un extremo y el otro al menos se adivina; su ficha dice qué lo cierra, qué hace falta, una pista y lo que se gana. Se abre con su llave desde el mapa (`Atlas.abrirPaso`: una sola vez, aunque se toque dos), o solo, si la ruta tiene `abre` y se cumple. Queda pintado y abierto para siempre, también en otra travesía.

| Paso | Une | Se abre con |
| --- | --- | --- |
| Tronco caído | Sendero de los faroles · Pozas de la luna | apartar troncos y rocas |
| Puente roto | Pozas de la luna · Camino a Ferrum | reparar puentes |
| Vado crecido | Vivero Hundido · Camino a Ferrum | calmar las aguas (se vuelve desde Ferrum) |
| Puente giratorio atascado | Plaza del reloj · Talleres | despertar mecanismos |
| Esclusa inundada | Astillero sin Mar · Talleres | calmar las aguas |
| Corriente en contra | Viento · Hielo | calmar el viento, o ganar tres veces en Viento, como antes |
| Alud en el paso | Hielo · Arena | apartar troncos y rocas |
| Paso de las tormentas | Rayo · Nexo del Este | ganar a quien las llama en Ferrum, como antes |

Ningún paso con llave es obligatorio ni adelanta un capítulo: son atajos. Abrir uno da 25 Cr una vez (`pasos.premio` en `aventura/economia.json`; provisional). El último de la tabla sí hace falta para llegar a la Arena, y ya era así: ahora se ve y dice dónde buscar.

## Llaves de exploración (`Game.AVENTURA_LLAVES`; tabla aprobada por Yei, 26-dic-2026)

Lo que algunas cartas de la historia permiten hacer en el mapa. No van al mazo por ello ni cambian nada en un duelo. Todas salen de un capítulo, así que siempre llegan, y no se pierden. La carta presta su poder: quien actúa es quien juega.

| Llave | Carta | Se consigue en |
| --- | --- | --- |
| Distinguir algo entre las nubes cercanas | Amoronagu | Sendero de los faroles |
| Apartar troncos y rocas | Dire Boar | Molino de Greta |
| Reparar puentes | Dwarf Hermit | Cruce de caminos |
| Calmar el viento | Zephyr | Camino a Ferrum |
| Despertar mecanismos | Coil Sentinel | Plaza del reloj |
| Calmar las aguas | Water Elemental | Talleres |

El Diario enumera las que se tienen y los pasos cerrados que se han visto.

## La barrera de la Arena

El requisito de siempre (los tres Nexos), a la vista: tres sellos alrededor de la Arena, uno por Nexo, que se encienden al superarlo. Con los tres, la barrera se deshace la próxima vez que se mira el mundo.

## Validador

`npm run atlas` (`tools/atlas.js`; también dentro de `test/prueba_atlas.js`): referencias rotas, lugares sin ruta, historia principal que dependa de una llave, una compra o el azar, llaves detrás de su propia puerta, pasos que no se pueden abrir, sitios sin regreso y secretos que se filtran en un texto o bajo un claro.

## Dibujo (`js/grafica/nubes.js`)

De atrás hacia delante: terreno, clima (`Game.Vida`), rutas, nubes, lugares. `Nubes.poner` recibe solo geometría y no redibuja si nada cambió; `revelar` abre los claros nuevos en 0,9 s; `saltar` los termina. En reposo no hay bucle: los velos se deslizan con `transform`. Sin lienzo, el terreno se atenúa por CSS y los lugares siguen encima.

Nubes de otra región: `node tools/arte/chatgpt/nubes.js <id>` (añadir su tono), revisar a ojo y reducir a `img/aventura/nubes/<id>.webp`. Pasos y sellos: hojas de ocho celdas (`indicaciones_atlas.txt`), cortadas en `img/aventura/atlas/<tipo>_0.webp` (cerrado) y `_1.webp` (abierto).

## Decisiones para Yei

1. **Premio de cada paso** (25 Cr, provisional).
2. **Nombres de lugares nuevos** (fase 3) y sus precios.
3. **Qué submapa va primero** (fase 4).
4. **Máquina de cápsulas:** no se hace; sería azar comprado.

El PDF «TRIKA Atlas de aventura» no llegó adjunto; las fases siguientes lo necesitan solo como consulta.

## Arte que hará falta

Lotes 1 y 2 (hechos): nubes de los tres mapas; pasos cerrados y abiertos; sellos. Lote 3: mirador, carreta del cartógrafo y santuario.
