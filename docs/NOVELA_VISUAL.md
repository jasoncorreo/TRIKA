# Novela visual de la Aventura: qué se aprendió y qué se aplica

Estudio del 25-dic-2026: tres ejemplos HTML5 que aportó Yei y artículos de la red. El diseño de la Aventura está en `AVENTURA_PLAN.md`; este documento
explica **cómo se construye cada escena en pantalla**. El eje sigue siendo el duelo de cartas: la novela da motivo al duelo y recuerda su resultado.

## Lo que enseñan los tres ejemplos

| Ejemplo | Qué hace bien | Qué se adapta en TRIKA |
| --- | --- | --- |
| **Fragmented Reality** | Personajes hasta medio muslo (733 × 1100, sin fondo) a izquierda y derecha; quien no habla se oscurece; el mismo personaje nunca sale dos veces | Encuadre de los personajes, dos en escena como máximo, foco en quien habla |
| **Satu Hari Lagi** | La misma persona con varias caras y el mismo encuadre: cambia el gesto y el fondo no se mueve. 45 opciones que solo aparecen si ya sabes algo y 43 que te enseñan algo | Seis expresiones intercambiables; opciones que dependen de lo que has visto, de la postura o del último duelo |
| **Starlight Signal** | Motor de nodos con efectos y ramas; guarda en cada línea; el salto se detiene en lo no leído; retroceso de 80 pasos; si ninguna opción es válida, ofrece continuar en vez de bloquearse | Guardado continuo, salto solo de lo leído y salida de emergencia en toda elección |

Los tres tienen licencia MIT, pero el arte de Starlight Signal no se puede reutilizar. Se adaptan ideas, no código, texto ni imágenes.

## Pantalla

- **Capas, de atrás hacia delante:** fondo del lugar → personajes → velo suave → caja de texto y opciones.
- **Personaje:** grande, del 85 al 95 % del alto de la pantalla, con la parte de abajo tapada por la caja. Los niños salen más bajos (`alto` del índice).
- **Caja de texto abajo:** ancho máximo de unos 80 caracteres, interlineado 1,5, alineada a la izquierda; mínimo 18 px a 1080p y ampliable. Nombre de quien habla arriba a la izquierda, con su color.
- **De pie en el celular:** un solo personaje a la vez, centrado; opciones a todo el ancho, una debajo de otra.
- **Avance:** siempre lo decide quien juega. Tocar una vez completa la línea; otra vez pasa a la siguiente. El avance automático es opcional.

## Expresiones

- Seis por personaje: `neutral`, `alegre`, `enojo`, `sorpresa`, `tristeza`, `duda`. Mismo lienzo y misma posición en las seis.
- **La cara reacciona a la elección al instante**, antes de la réplica. Es la respuesta más barata y la que más se nota.
- Cambio de gesto con fundido de 0,25 s; entrada o salida de un personaje, 0,5 s; cambio de lugar, 0,5 s a negro y 0,5 s de vuelta. Con efectos reducidos, sin fundido.
- Una expresión por idea, no por línea: si todo cambia siempre, nada destaca. La neutral es la base.
- Si falta una imagen se usa la neutral (`Game.personajeArte(id, expresion)`).

## Elecciones

- **Ramas que se reúnen:** 2 o 3 opciones, cada una con su cara y su réplica, y vuelta al mismo tronco. Lo que cambia queda guardado (confianza, respeto, mano) y se nota después.
- **Consecuencia cercana y lejana:** la cara y la réplica en el momento; más tarde, una línea que recuerda lo que dijiste.
- Que las opciones suenen a personas distintas (amable, firme, con humor), no a «sí» y «no» disfrazados. Ninguna es la respuesta correcta.
- Una opción que depende de algo que sabes premia explorar. Siempre queda al menos una libre.

## Historia y duelo

1. **Antes:** de 8 a 15 globos con una elección. Termina con el motivo del duelo.
2. **Durante:** frases cortas en momentos fijos (línea, captura grande, vida baja, final). Nunca tapan el tablero ni detienen el turno.
3. **Después:** de 4 a 8 globos que cambian con el resultado y con lo elegido. Perder también avanza la relación.
4. **Revancha:** botón directo al duelo; la escena queda para releer en el diario.

## Producción del arte

Seis caras por separado salen con distinto tamaño y no encajan. Por eso se piden **dos hojas de tres figuras** por personaje (la segunda lleva la primera como referencia) y el programa
las recorta, las alinea con la neutral y las guarda en el mismo lienzo. Pasos en `tools/arte/chatgpt/LEEME.md`.

## Fuentes

- Poses, cabezas y caras combinables, luz del fondo sobre el personaje: https://www.failbettergames.com/news/the-art-of-mask-of-the-rose-bring-the-characters-to-life
- Diálogo que se activa según el estado del personaje: https://dev.to/onwritinggames/emily-shorts-dialogue-expressiveness-in-mask-of-the-rose-59i8
- Ramas baratas con sentido: https://gamedeveloper.com/design/how-to-build-branching-narrative-when-you-don-t-have-a-big-budget-
- Conversación durante una partida de cartas, por prioridad y condiciones: https://www.gamedeveloper.com/design/deep-dive-creating-seamless-dialogue-for-sunshine-shuffle
- Tamaños y ancho del texto: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101
- Detalles que se esperan (historial, guardado, avisos): https://itch.io/blog/689356/polishing-your-release-the-little-features-that-could
- Imágenes por capas y duración de transiciones en Ren'Py: https://www.renpy.org/doc/html/layeredimage.html y https://www.renpy.org/doc/html/transitions.html
- Ritmo entre combates, mapas y premios: `aventura/investigacion.md`

Los tamaños de texto, las duraciones y las cifras de los ejemplos salen de esas fuentes. Los porcentajes de pantalla y el número de globos son metas propias.
