# Atlas bajo las nubes

El mapa de la Aventura como un mundo pintado que se descubre. Nace del documento maestro de Yei (26-dic-2026); la idea del efecto está en `docs/referencias/prototipo_nubes.html`. Se toma un patrón (explorar bajo la niebla), nunca contenido de otros juegos. Lugares, nombres y arte son los de `docs/LORE.md`.

Por fases, con una pausa al cerrar cada una para que Yei la pruebe:

1. **Niebla y estados en Umbra** (hecha).
2. El mundo y Ferrum bajo las nubes, rutas cortadas con su condición, llaves de exploración y las puertas de los Nexos.
3. Lugares nuevos (mirador, cartógrafo, santuario…) y cuaderno de rumores.
4. Un submapa y un jefe regional con su sello.
5. Pulido: zoom, lista de destinos, sonido.

## Dos cosas distintas

| Lo que se sabe (`Game.Atlas.conocimiento`) | Qué se ve | Qué se puede hacer |
| --- | --- | --- |
| nada | nubes | nada; ni el mapa, ni el diario, ni un requisito lo nombran |
| avistado | un «?» con una silueta | marcarlo como destino |
| descubierto | terreno, lugar, nombre y ficha | leer lo que pide y, si está abierto, ir |

| Si se puede ir (`Game.Aventura.estado`) | |
| --- | --- |
| oculto | un secreto sin su hazaña: no existe para quien juega |
| cerrado, abierto, superado | como siempre; superado no desaparece nunca |

Cómo se descubre (fase 1): lo que se puede visitar o ya se superó; los **vecinos** de un lugar superado (`Atlas.vecinos`: no cuentan las rutas secretas ni las `callada`); la **zona** de un lugar superado; y un **secreto** al conseguir lo que lo abre. Avistado es lo que está a un paso de algo descubierto.

Reglas que no se rompen: lo descubierto no vuelve a cubrirse, tampoco en otra travesía; el borde nunca se despeja; un claro no destapa el sitio de un secreto (`test/prueba_atlas.js` exige 40 px de margen); nunca se dice cuántos lugares hay ni cuántos faltan.

## Datos (`js/datos/aventura.js`)

| Campo | Dónde | Qué es |
| --- | --- | --- |
| `nubes` | región | `true`: ese mapa empieza cubierto. Sin él, se ve entero |
| `NUBES` | región | imagen pintada de las nubes, 1152 × 768 webp; si falta, se genera una |
| `silueta` | lugar | cómo se llama mientras solo se adivina, sin contar qué es |
| `claro` | lugar | radio que se despeja al descubrirlo (130 si no se dice) |
| `zona` | lugar | `[x, y, radio]`, o una lista: lo que se despeja al superarlo |
| `callada` | ruta | no descubre ni deja adivinar el otro extremo (el Sendero de regreso) |

## Guardado (`trika.aventura`, formato 3)

`descubiertos` y `zonas` (lugares, nunca píxeles), `nuevos` (lo descubierto que el mapa aún no ha enseñado abriéndose: `id` o `zona:id`), `destino` y `contenido` (versión del mapa, `Atlas.CONTENIDO`).

- `Aventura.guardar` llama a `Atlas.revisar`: el premio, el acceso y lo descubierto quedan siempre en el mismo guardado, antes de animar nada. Si el juego se cierra a mitad de la animación, se ve al volver.
- **Del formato 2:** en un mapa que ya se había pisado se veía todo menos lo secreto, así que todo eso sigue descubierto y no se anima. Quien nunca entró en Umbra la encuentra bajo las nubes. El formato 1 se convierte como antes.

## Dibujo (`js/grafica/nubes.js`)

De atrás hacia delante: terreno, clima (`Game.Vida`), rutas, nubes, lugares. `Nubes.poner` recibe solo geometría y no redibuja si nada cambió; `revelar` abre los claros nuevos en 0,9 s; `saltar` los termina. En reposo no hay bucle: los velos se deslizan con `transform`. Sin lienzo, el terreno se atenúa por CSS y los lugares siguen encima.

Nubes de otra región: `node tools/arte/chatgpt/nubes.js <id>` (añadir su tono), revisar a ojo y reducir a `img/aventura/nubes/<id>.webp`.

## Decisiones para Yei

1. **Llaves de exploración (fase 2).** Propuesta: solo cartas de los capítulos, que siempre llegan. Son una capacidad del mapa: la carta no viaja al duelo por ello ni gana nada.

| Capacidad | Carta | Dónde la confían |
| --- | --- | --- |
| Ver de cerca entre la niebla | Amoronagu | Sendero de los faroles |
| Apartar troncos y rocas | Dire Boar | Molino de Greta |
| Reparar puentes | Dwarf Hermit | Cruce de caminos |
| Soplar un paso cerrado por el viento | Zephyr | Camino a Ferrum |
| Despertar un mecanismo | Coil Sentinel | Ferrum |
| Cruzar agua | Water Elemental | Ferrum |

2. **Nombres de lugares nuevos** (fase 3) y sus precios.
3. **Qué submapa va primero** (fase 4).
4. **Máquina de cápsulas:** no se hace; sería azar comprado.

El PDF «TRIKA Atlas de aventura» no llegó adjunto; las fases siguientes lo necesitan solo como consulta.

## Arte que hará falta

Lote 1 (hecho): nubes de Umbra. Lote 2: nubes de Ferrum y del mundo; iconos de puente roto, roca, agua y sello. Lote 3: mirador, carreta del cartógrafo y santuario.
