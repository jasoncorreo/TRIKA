# Arte con ChatGPT (Codex)

Solo cuando el usuario lo pida: cada imagen gasta cupo de su cuenta de ChatGPT (aproximadamente un 1 % del cupo de 5 horas). Necesita `codex` y `ffmpeg` en el PATH.

## Ilustraciones de cartas

1. **Elegir criaturas.** Conviene completar sets: así se abren mazos hechos enteros (`ASIGNACION_MAZOS.md`).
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
