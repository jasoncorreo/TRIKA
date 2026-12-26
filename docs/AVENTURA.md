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
[carta: lira]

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
- **Escribir `{guia}`** en lugar del nombre de la guía. Las marcas y condiciones completas están en `AVENTURA_PLAN.md`, «Guion».
- **La cara reacciona al elegir:** el personaje aludido por la confianza o el respeto de la opción pone cara alegre, de duda o de enojo. Si contesta enseguida, manda la expresión de su réplica.
- Dos personajes no comparten sitio: si alguien habla mientras otro ocupa el suyo, `npm run escenas` da error.
- Nada se guarda hasta que la escena acaba. Una respuesta no se vuelve a preguntar en la misma travesía.
- El guardado apunta las respuestas por **posición**: en una elección ya publicada, añadir opciones al final y no reordenarlas.

## Un personaje

1. Ficha en `aventura/npcs.json`: nombre, región, `rango` (nivel de la CPU; sin él no combate), rasgos y frases por momento del duelo.
2. En `aventura/extras.json`: nombre corto del tablero, color y `mazo` (número del mazo hecho que lleva).
3. Retratos en `img/aventura/personajes/<id>_<expresión>.webp` (las seis expresiones; se generan con `tools/arte/chatgpt/personajes.js`) y `npm run personajes`. Solo invocadores y bestias que acompañan: los espíritus de carta se ven con el dibujo de su carta. Sin retrato sale una figura en penumbra dibujada por código.

## Un lugar

Un nodo y una ruta en `js/datos/aventura.js` (los campos están en su cabecera) y su fondo en `Game.Ambiente.LUGARES`. Un lugar secreto necesita una hazaña que lo abra.

## Práctica

Un lugar con `practica: "<npc>"` ofrece un duelo suelto. Si existe `aventura/escenas/practica_<npc>.txt`, ese personaje saluda antes (sección `antes`, con `[varía]` para que cambie cada vez).

## Hazañas, coronas y tiendas

- **Hazañas:** `aventura/hitos.json`. Cada una tiene una condición y abre un camino, da coronas, una carta o un título.
- **Números:** `aventura/economia.json`. Después de cambiarlos, `npm run escenas` y `npm run economia` (simulador; supone probabilidades de ganar, no las mide).
- **Colecciones de cada tienda:** `Game.Economia.SETS`.
- Sin azar comprado, dinero real, premios diarios ni ofertas con prisa.

## Posturas

`js/juego/postura.js` calcula cómo te trata cada personaje a partir de la **confianza** (respuestas, mano, cuánto exhumas) y el **respeto** (duelos contra él y tu fama):

- **Fama:** con pocas victorias eres *novel* y algunos te miran por encima del hombro; con muchas eres *temible* y los orgullosos te ven como una **amenaza**.
- **Postura:** aliado, rival, neutral, desdén, amenaza o enemigo. La ficha del mapa y el diario dicen siempre **por qué**.
- Solo cambia textos y escenas. No toca la IA ni las reglas.

## Guardado

`trika.aventura`, formato 2 (`Game.Aventura.vacio()` enseña los campos). Convierte el formato anterior y descarta lo dañado al leer. «Nueva travesía» conserva cartas, coronas,
hazañas y récord contra cada rival, y vuelve a empezar la historia.
