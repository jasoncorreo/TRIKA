---
paths:
  - "tools/arte/**"
  - "js/grafica/images.js"
  - "tools/imagenes_cartas.js"
  - "tools/aventura/personajes*.js"
---

# Arte e ilustraciones

- **ChatGPT como ayudante de revisión** (permiso del usuario, 31-dic-2026): además de imágenes, puede revisar documentos, coherencia y otras tareas; Claude supervisa y comprueba cada hallazgo. Sobre una copia, en solo lectura y sin los secretos de `aventura/lore/`.
- **Ilustraciones y fondos con ChatGPT** (vía Codex, 25-dic-2026): `tools/arte/chatgpt/` (`cartas.js`, `fondos.js` y sus indicaciones en texto; pasos en su `LEEME.md`). Originales en grande en `tools/arte/originales/` (fuera de git). Cada lote se revisa a ojo antes de pasar a `img/cards`. **Criterio de Yei (28-dic-2026): criaturas fantásticas de bestiario** (como «Animales fantásticos» o D&D), nunca personas, santos o ángeles, animales corrientes, paisajes, parecidos con famosos ni otra versión de una que ya existe; las primeras 755 son el patrón. Las apartadas están en `tools/arte/chatgpt/excluidas.json` y no se pintan solas. Sigue valiendo la regla de Codex: solo si el usuario lo pide. **Cartas EN PAUSA hasta nuevo aviso (decisión del usuario, 29-dic-2026):** no lanzar `cartas.js`; los créditos son para el modo historia y, si ChatGPT se queda sin cupo, esas imágenes se hacen con Gemini mientras tanto. Permiso anterior, que vuelve cuando levante la pausa (26-dic-2026): ChatGPT no debe quedar ocioso, pero los recursos del juego van antes; el turno lo lleva `tools/arte/chatgpt/comun.js`. **Gemini, relevo de ChatGPT** (decisión del usuario, 28-dic-2026): con su cuenta de Google (Antigravity, `agy`), nunca con API de pago; solo en la cola de cartas cuando ChatGPT se queda sin cupo y hasta 3 al día (`tools/arte/chatgpt/gemini.js`); para cualquier otra cosa, solo si lo pide (`--motor gemini`). Detalle en su `LEEME.md`.
- **Ilustraciones**: `img/cards/####-Nombre.png` (el número es el id de la **criatura**; solo PNG; id 0-10000, 0 = por defecto, respaldo `0.png`); índice `js/datos/imagenes_cartas.js` generado por `tools/imagenes_cartas.js` (`npm run imagenes`, también en `compilar`); `Game.getCardImageFile`/`CARD_IMAGES`; **carga bajo demanda** (21-nov-2026): cada partida pide solo las ilustraciones de sus dos mazos (`Game.Image.preloadCardArt`/`cardArt`/`artCache` en `js/grafica/images.js`; `Card.draw` dibuja la propia con `ctx.drawImage` cuando llega, si no la de por defecto, que sí es un asset de jaws); `test/prueba_imagenes.js`.
