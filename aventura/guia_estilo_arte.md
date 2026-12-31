# TRIKA: guía de estilo de arte para el modo aventura

## Estilo

Todo debe parecer del mismo juego que las cartas: pintura digital de fantasía semirrealista, cálida y detallada, con pincelada visible. Los materiales se sienten reales (bronce gastado, madera tallada, cuero, lana, piedra clara), las proporciones son naturales y las expresiones claras sin exagerar. El tono es de cuento solemne, apto para toda edad. No es anime, caricatura ni render 3D.

Como referencia de estilo conviene usar las cartas del autómata del reloj y del guerrero. La del hada del bosque sirve solo para la textura vegetal, porque el arte nuevo no lleva desnudos.

## Paleta por lugar

| Lugar | Colores principales | Luz |
|---|---|---|
| Greenland | harina #E8DDC4, teja #A65A3A, madera #6B4A2F, índigo #2B2E55 | luna fría y faroles cálidos |
| Umbra (Bosque) | musgo #2F4A33, violeta #4B3A6B, ámbar #E0A83A | crepúsculo perpetuo y luciérnagas |
| Ferrum | cobre #B06A3B, verdín #4F8A78, hollín #2E2A28, naranja #E58A2E | ventanas cálidas contra cielo frío |
| Agua | azul hondo #1F4E6B, turquesa #4FA3A5, espuma #DCE8E4 | difusa y húmeda |
| Viento | celeste #A9CDE3, crema #F1E6CB, verde pálido #9DBE8C | alta, abierta, con nubes |
| Hielo | blanco azulado #DCEAF2, pizarra #52677A, plata #B8C2CC | fría y pareja |
| Rayo | añil #2E2F63, gris tormenta #5A6072, amarillo #F2CF4A | contraluces de tormenta, sin destellos fuertes |
| Fuego | basalto #2A2224, brasa #D2491F, oro #E8A23B | resplandor desde abajo |
| Tierra | arena #D2AE72, ocre #A8702F, sombra #5C4433 | sol bajo y sombras largas |
| Veneno | púrpura #5B2D6E, verde enfermo #8A9A3B, niebla #8C7F96 | velada y baja |
| Arena | piedra clara #D9D0BC, oro viejo #B8933F, azul noche #232A45 | cenital, solemne y neutral |

## Iluminación y encuadre

- Personajes: luz principal cálida desde arriba a la izquierda y contraluz frío suave, igual para todos.
- Fondos: a la altura de los ojos, sin personas, con espacio en izquierda, centro y derecha. El tercio inferior queda tranquilo y oscuro para la caja de diálogo.
- La pantalla de la tablet es 16:10 y las imágenes son 3:2: al recortar se pierde un poco arriba y abajo, así que lo importante va lejos de esos bordes.
- Mapas: vista cenital de mapa antiguo, sin rutas, nombres ni nodos. El juego los dibuja encima. Cada hito necesita aire alrededor.
- Ilustraciones especiales: un solo foco. Ulu nunca se pinta; donde aparece, se deja espacio para superponer su SVG.
- Quien juega no tiene rostro ni género: se muestra solo de espaldas y encapuchado, o no se muestra.

## Personajes de medio cuerpo

Desde medio muslo hacia arriba, giro leve de tres cuartos, manos visibles y cabeza completa con un margen superior cercano al 8 %. En adultos, los ojos quedan alrededor del 25 % de la altura. Los niños usan la misma escala de cámara y se ven más bajos. Los guías son figuras pequeñas de cuerpo entero, legibles a tamaño reducido.

## Mantener igual a cada personaje

1. Generar primero la expresión neutral y aprobarla.
2. Generar las demás adjuntando esa imagen como referencia (campo `referencia`), pidiendo cambiar solo la expresión.
3. Nunca encadenar: la referencia es siempre la neutral, no la variante anterior.
4. Comparar lado a lado cara, ropa, accesorios, escala y posición. Si algo cambió, repetir.
5. Guardar el archivo aprobado sin volver a generarlo.

## Formatos y tamaños

| Tipo | Tamaño | Archivo final |
|---|---|---|
| Mapas, fondos, tiendas, ilustraciones | 1536 × 1024 | JPG, calidad 82 a 88 |
| Personajes | 1024 × 1536 | PNG con transparencia |
| Guías | 1024 × 1024 | PNG con transparencia |
| Caja de diálogo | 1536 × 1024, luego recortada | PNG con transparencia |

El texto que se envía es `estilo_base` + `prompt` + "Avoid: " + `negativo`.

`gpt-image-2` no genera fondo transparente de forma nativa. Por eso los prompts piden un fondo plano verde (#00FF00) o magenta (#FF00FF, cuando el personaje lleva verde o turquesa), que se elimina después. La habilidad de imágenes de Codex trae un script para ello (`remove_chroma_key.py`). Hay que revisar bordes, pelo y halos de color.

Conviene verificar las dimensiones de cada salida, guardar los PNG originales aparte y comprimir las copias del juego. Las versiones reducidas (por ejemplo, personajes a 768 px de ancho) ayudan a la tablet vieja.

## Qué evitar

- Anime, chibi, sombreado plano o aspecto fotográfico.
- Texto, letras, números o seudorrunas dentro de la imagen.
- Logotipos, firmas y marcas de agua.
- Parecido con personas famosas o personajes y diseños de otras obras.
- Desnudos, ropa o poses sexualizadas.
- Gore, sangre y heridas.
- Objetos modernos, manos deformes y dedos de más.

## Flujo de aprobación

1. **Tres pruebas:** `bruno_neutral`, `fondo_molino_interior` y `mapa_mundo`. Cubren personaje con recorte, ambiente y mapa.
2. **Yei aprueba** estilo, color y recorte. Si algo no convence, se ajusta `estilo_base` y se repiten las tres.
3. **El resto, prioridad 1:** neutrales primero, luego expresiones, fondos, mapas regionales, guías, tiendas, interfaz e ilustraciones. Se revisa por tandas.
4. **Prioridad 2:** retratos de los rivales del mapa y el Mercado nocturno.
