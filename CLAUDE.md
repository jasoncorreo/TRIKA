# TRIKA — guía para Claude Code

Juego de cartas de estrategia para 2 jugadores, con modo Historia (novela visual). Prototipo HTML5, pasatiempo de su autor (Yei). Se trabaja en español.
Esta es la ÚNICA versión: `D:\TRIPLE TRIAD\TRIKA_HTML5\TRIKA`. Se abre con `index.html`, sin compilar; `?seed=N` repite una partida.

## Siempre
- **No inventes reglas, canon ni dirección artística.** Si falta una decisión, pregunta a Yei y sigue con lo independiente.
- **El juego de cartas está terminado, sin habilidades, y no se altera.** La Historia va por fuera y nunca cambia reglas, bonos ni niveles de IA. En Versus no existe la economía.
- **Fuente de verdad:** el código y `README.md`. Que un documento o la cola digan «hecho» no es prueba.
- **Secretos:** nada de `aventura/lore/`, rarezas reservadas ni giros de la saga en archivos públicos, textos del juego o consultas externas. El repositorio es público. En el juego nunca se dicen totales ni cuánto falta.
- **Base SQL `TRIKA` (`.\SQLEXPRESS`): solo lectura** salvo que Yei diga lo contrario. Las cartas de `CAR_Deck` no se alteran.
- **No se borra nada por cuenta propia:** lo que no se usa pasa a `BORRAR/` con su motivo en `BORRAR/LEEME.md`.
- No toques `js/lib/` ni `LICENSE`. No instales dependencias sin pedirlo.
- Nada de material de Final Fantasy VIII ni sonidos de otros juegos.
- Arte y sonido: primero la muestra; se integra solo con el sí de Yei. Las cartas están en pausa.
- Commit, push y publicar: solo si Yei lo pide.

## Encargos: que no se pierda ninguno
1. Un mensaje de Yei puede traer varios pedidos. **Sepáralos y apúntalos todos en `tools/aventura/COLA_DE_TAREAS.md` antes de empezar**, con sus palabras. También los que llegan mientras trabajas.
2. Distingue cinco estados y dilos así: **propuesta** (idea sin aprobar), **pendiente**, **hecho en local**, **publicado** y **visto por Yei**. «Hecho» a secas no se usa.
3. Si un documento suyo trae muchas partes, apunta cada parte. Al cerrar, di cuáles quedan fuera.
4. Si una muestra espera su respuesta, sigue abierta. Un «me gusta» a otra cosa no la aprueba.
5. Antes de cerrar, compara cada pedido con la prueba de que está. Comprueba que llega al jugador: quién lo llama y si existe su imagen o su sonido.

## Cómo trabajar
- **Dirección (Opus):** «TRIKA Programación Principal» reparte, integra y cierra. Un solo editor por archivo.
- **Un chat por tarea grande**; entre tareas distintas, empezar de cero. Lo que importa queda en la cola o en los documentos, no en el chat.
- **Agentes** (`.claude/agents/`) solo para trabajo grande y separable: cada uno cuesta unos 50 000 tokens solo al arrancar. Una pregunta o un cambio pequeño se hace aquí.
- Modelo y esfuerzo se eligen al empezar: cambiarlos a mitad obliga a releer todo.
- Pasos pequeños y cambio mínimo. Primero localizar (Grep), luego leer solo esa parte. Sin refactorizar lo ajeno.
- No leer enteros: `js/datos/cartas.js`, `test/prueba_reglas.js`, `README.md`. Las carpetas bloqueadas están en `.claude/settings.json`.
- Respuestas directas: resultado, archivos, pruebas con su resultado real y pendientes. Distingue lo comprobado de lo que no.
- Si cambias una regla o una decisión, actualiza el archivo de su tema (tabla de abajo), no este. Aquí solo entra lo que hace falta SIEMPRE; **máximo 150 líneas**.

## Pruebas y entrega
- Tras cada paso: las del área (`npm run test:reglas`, `test:aventura`, `test:sonidos`, `test:mazos`…). Al cerrar: `npm test`.
- Pocas partidas: unas 100; más solo si el resultado no concluye, y di cuántas. Nada de simulaciones grandes sin necesidad.
- Salida mínima: resúmenes y fallos. Sin capturas de pantalla en el navegador.
- **Cada entrega termina con `npm run compilar -- "qué cambió"`**: corre todo y registra la versión en `docs/VERSIONES.md`. No edites `js/ajustes/version.js` a mano. Se publican solo versiones compiladas.
- No se editan a mano los archivos generados: `js/datos/` (criaturas, escenas, npcs, musica, imagenes_cartas, creditos) ni `revision/index.html`. Se regeneran con su `npm run`.
- Todo cambio de pantalla se revisa en horizontal Y vertical. Lo nuevo de la Historia se añade al Banco de pruebas.
- El código que comparte `basico/` debe ser ES5 (Firefox 52): lo vigila `test/prueba_basico_estatica.js`.

## Lee antes de tocar cada tema
Estos archivos se cargan solos al leer o editar sus rutas. Si vas a cambiar algo con Bash o a decidir sobre el tema, léelos tú.

| Tema | Archivo |
|---|---|
| Reglas de la partida, bonos, subasta, victorias, elementos y **decisiones que no se revierten** | `.claude/rules/juego-de-cartas.md` |
| IA, niveles y progresión contra la CPU | `.claude/rules/ia-y-niveles.md` |
| Cartas, criaturas, mazos y Álbum | `.claude/rules/cartas-y-mazos.md` |
| Pantalla, menús, efectos y Aprende | `.claude/rules/pantalla.md` |
| Música, efectos y voces | `.claude/rules/sonido.md` |
| Historia: escenas, personajes, Atlas, trama | `.claude/rules/historia.md` |
| Economía, tiendas, adornos, medallas y Copa | `.claude/rules/economia.md` |
| Arte, ilustraciones, ChatGPT y Gemini | `.claude/rules/arte.md` |
| Red, NFC, Bluetooth, app, Modo básico y servidor | `.claude/rules/dispositivos-y-red.md` |
| Pruebas, estadísticas y Banco de pruebas | `.claude/rules/pruebas.md` |
| Palancas de equilibrio y reglas retiradas | `.claude/rules/palancas-e-historico.md` |
| Mapa del código | `docs/MAPA_CODIGO.md` |
| Guía anterior, con el texto completo de lo que aquí va resumido | `docs/GUIA_ANTERIOR.md` |
| Cómo ampliar la Historia · mundo · Atlas | `docs/AVENTURA.md` · `docs/LORE.md` · `docs/ATLAS.md` |
| Datos de la base SQL | `docs/DICCIONARIO_DATOS.md` |
| Voz de los personajes (privado; antes de escribir diálogos) | `aventura/lore/PERSONAJES_REFERENCIA.md` |
