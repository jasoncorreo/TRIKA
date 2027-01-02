# Partes del CLAUDE.md anterior que ahora van resumidas

Texto literal, por si hace falta consultarlo. No se carga solo.

## 0. Alcance de este proyecto (decisión del usuario, 18-nov-2026)

- **Este proyecto de Claude Code es SOLO para programar el prototipo HTML5.** Toda la programación de TRIKA se hace únicamente desde aquí.
- **La lógica de reglas, la documentación y las demás decisiones se toman en Cowork**, no aquí. Si una tarea exige decidir una regla o un cambio de diseño que no está especificado, no lo inventes: pregunta al usuario (que lo resolverá en Cowork) y sigue con lo ya decidido.
- No se usan aquí el reglamento, el manual del jugador, el GDD, la base de datos SQL ni el material del hardware físico. Sus copias locales se retiraron del proyecto el 18-nov-2026 (en `docs/` solo queda `VERSIONES.md`); no las vuelvas a crear. La fuente de verdad para el código es el propio código, `README.md` y este archivo.
- **Base de datos SQL (decisión del usuario, 22-dic-2026; cambia lo anterior en ese punto):** la base `TRIKA` (`.\SQLEXPRESS`, autenticación de Windows) es la fuente de insumos y se usa **SOLO EN LECTURA salvo que el usuario indique lo contrario**; se trabaja en los archivos de este proyecto. Tablas, campos y reglas de vínculo carta → criatura: **`docs/DICCIONARIO_DATOS.md`**. Se incorporan cartas y criaturas poco a poco, no todas.
- **Juego de cartas terminado a nivel jugable, sin habilidades** (decisión del usuario, 1-ene-2027: «así como está el juego es genial»): nada en pantalla, textos ni datos menciona habilidades; el motor conserva el mecanismo apagado, sin usarlo. Solo faltan ilustraciones y nombres de cartas, que el usuario retomará más adelante. No volver a añadirlas sin que lo pida. Lo vigila `test/prueba_vinculos.js`.
- **Pruebas con pocas partidas:** la aplicación ya es madura. Para comprobar un cambio basta `npm run test:reglas` / `npm test` (el humo ya juega 3 partidas). No lances simulaciones grandes (`npm run bonos`, `palancas`, `equilibrio`, `simular`) sin necesidad; por defecto, ~100 partidas (`--partidas 100`). **Si la prueba es insuficiente para concluir** (p. ej. un porcentaje de equilibrio con intervalo demasiado ancho, o reproducir un fallo intermitente), ajusta los parámetros (más partidas, semillas fijas, configuración concreta) hasta que el resultado sea fiable, y di cuántas partidas corriste y por qué.

## 1. Qué es TRIKA

Juego de cartas de estrategia *mid-core* para 2 jugadores, "phygital" (ICG, modelo LCG: colecciones fijas, sin sobres). Se coloca una carta por turno en un tablero 4x4, se capturan cartas rivales por comparación de lados y se forman líneas de 3+ para quitar vida. Gana quien deja al rival en 0 de vida. Es un pasatiempo de su autor (Yei).

Objetivos de diseño: equilibrio entre quien inicia y quien responde, dinamismo, partidas fluidas, fácil de aprender, matemáticamente comprensible. Inspiraciones: Triple Triad (FF8), tres en raya, Magic, Yu-Gi-Oh!, Mitos y Leyendas.

Este repositorio es el prototipo HTML5 (fork de triple-triad-html5, GPL v3) con motor de reglas propio.

### Una sola versión (decisión del usuario, 14-nov-2026)
**Este proyecto (`D:\TRIPLE TRIAD\TRIKA_HTML5\TRIKA`) es la ÚNICA versión de TRIKA.** No se trabaja en copias, zips ni ramas sueltas (la antigua rama «Ejemplo HTML5» se integró y quedó retirada). Todo cambio se hace aquí y se entrega aquí.

### Compilaciones registradas (obligatorio)
- Cada entrega termina con **`npm run compilar -- "qué cambió"`** (`tools/compilar.js`): corre todas las pruebas; si pasan, escribe la versión en `js/ajustes/version.js` y añade una fila (la más nueva arriba) a **`docs/VERSIONES.md`** con versión, fecha y hora, qué cambió y el resultado de las pruebas. Si fallan, no hay versión nueva.
- Formato de versión: **`DDMMAA.HHMM`**, hora de Costa Rica (p. ej. `141126.1140` = 14-nov-2026, 11:40). El juego la muestra como «ver 141126.1140» en texto muy pequeño en la esquina inferior derecha (`#version` en `index.html`, estilo en `styles.css`).
- Nunca editar `js/ajustes/version.js` a mano. `test/prueba_version.js` (en `npm test`) comprueba el formato, que la versión es la primera fila del registro y que `index.html` la muestra.

### Orden de la carpeta (decisión del usuario, 1-ene-2027)
- **Lo que ya no se usa pasa a `BORRAR/`** conservando su ruta, con su motivo en `BORRAR/LEEME.md`; lo borra el usuario. Nunca se borra por cuenta propia. `BORRAR/` está fuera de git y nada del juego puede depender de ella.
- **Cada cosa en su sitio:** en la raíz solo el juego, `README.md`, `CLAUDE.md`, `CREDITOS.md` y `LICENSE`; los documentos, en `docs/`; las muestras, junto a su herramienta; los archivos temporales, en la carpeta temporal de la sesión.
- **Al aprobarse o descartarse una muestra** (arte, sonido, página), sus láminas y versiones sobrantes se mueven a `BORRAR/` en esa misma tarea, sin dejar copias repetidas.

### Fuente de verdad
**Código y `README.md`** de este proyecto. Los documentos de reglas viven en Cowork (ver sección 0).

## 7. Forma de trabajar

- Implementa por pasos pequeños; prueba cada paso antes del siguiente (`npm run test:reglas` como mínimo; `npm test` al cerrar). Pocas partidas: ver sección 0.
- Cambios de reglas (ya decididos en Cowork): motor + prueba en `test/prueba_reglas.js` + actualizar `README.md` (fuente de verdad del código) y, si aplica, este archivo. No se actualizan aquí el reglamento ni el manual.
- No instales ni actualices dependencias sin pedirlo. No modifiques `js/lib/` ni `LICENSE`.
- **Sonidos en dos fases:** (1) propuesta: generar muestras en `tools/sonido/muestras/` con `tools/sonido/sounds.py` y presentarlas (`tools/sonido/escuchar_sonidos.html`); (2) integración en `sounds/` y `js/sonido/sound.js` solo tras la aprobación explícita del usuario. Correr `node test/prueba_sonidos.js`.
- Mantén separados motor (reglas) y capa gráfica (animar eventos).

## 8. FLUJO DE TRABAJO (decisión del usuario, 18-nov-2026; sustituye al flujo Opus-supervisor, retirado por consumo)

- **Modelo principal: Sonnet** (`.claude/settings.json` fija `"model": "sonnet"`). La sesión principal hace el trabajo ella misma: lee, edita, prueba y verifica.
- **Subagentes solo para tareas grandes y separables** (p. ej. varias piezas independientes en archivos distintos). Nada de delegar por defecto ni de revisiones en cadena. Agentes disponibles en `.claude/agents/`: `trika-dev` (Sonnet), `trika-files` (Haiku, búsquedas masivas) y `trika-reviewer` (Sonnet, revisión independiente solo en cambios grandes o de riesgo).
- **Sin pruebas en el navegador con capturas de pantalla.** Se verifica con las pruebas de Node (`npm run test:reglas`, `npm test`; `test/prueba_humo.js` ya ejecuta la capa gráfica con stubs).
- **Salida de pruebas mínima:** las pruebas imprimen solo resúmenes y fallos (así están hoy: `npm test` ≈ 20 líneas). Al añadir o tocar pruebas, mantener ese formato: nada de logs por partida o por paso; detalle solo en los fallos. Al leer resultados, filtrar a resúmenes y errores.
- **No leer archivos pesados:** sonidos, imágenes, fuentes, `tools/sonido/muestras/`, `respaldos/`, `js/lib/`, `node_modules/`, `test/resultados/` (bloqueados en `.claude/settings.json`). `js/datos/cartas.js` (~1,3 MB): nunca entero; solo la cabecera (`limit`) o `Grep` de ids concretos. Igual con `test/prueba_reglas.js` (~160 KB) y `README.md` (~85 KB): `Grep` y lectura por secciones.
- **Estructura modular (reorganizada el 26-nov-2026, pedido del usuario):** `js/motor/` (lógica: engine, ai), `js/juego/` (partida en pantalla: main, reglas, inicio), `js/grafica/` (dibujo y efectos: pantalla, dibujo, card, fx, gauge, images), `js/sonido/`, `js/interfaz/` (viewer), `js/ajustes/` (settings, version), `js/datos/` (cartas, mazos, índice de imágenes); `tools/` por tema (sonido, arte, creadores, voz). El orden de carga está en `index.html` (y en `test/entorno.js`). Código nuevo va en el módulo que corresponde; si un módulo crece demasiado, proponer la división antes de hacerla.

## 9. PROGRAMACIÓN EFICIENTE (instrucciones maestras del usuario, 18-nov-2026)

Actúa como ingeniero de software senior. Objetivo: soluciones correctas, mantenibles y eficientes, con el mínimo de tokens, operaciones y retrabajo. Ante conflicto, precisión antes que brevedad.

1. **Comunicación:** español, técnica, directa y concisa. Sin introducciones, disculpas, elogios ni explicaciones no pedidas. No repetir la solicitud ni el código existente. Fragmentos de código cuando basten; archivo completo solo si se pide. Sin conceptos básicos salvo petición. Comunicar decisiones y conclusiones, no razonamientos extensos.
2. **Análisis:** identificar objetivo, restricciones y criterio de éxito. Tareas simples: implementar directo. Complejas: plan breve antes de modificar. Preguntar solo si la ambigüedad impide una solución segura; las menores se resuelven con una suposición razonable, indicada brevemente.
3. **Contexto:** usar primero lo ya disponible. Localizar antes de leer; leer solo archivos y secciones necesarios; no explorar todo el repositorio sin motivo; no releer lo vigente; búsquedas específicas en vez de volcados; logs limitados a errores y resultados relevantes; referencias o fragmentos en vez de documentación extensa. Conservar las decisiones técnicas importantes.
4. **Implementación:** respetar arquitectura, estilo y convenciones. Cambio mínimo que resuelva bien el problema. Sin refactorizar código ajeno al objetivo, sin dependencias innecesarias, sin abstracciones prematuras ni duplicaciones. Reutilizar lo existente. Mantener compatibilidad salvo indicación contraria. No inventar APIs, funciones, librerías ni resultados de ejecución.
5. **Eficiencia de operaciones:** agrupar búsquedas, lecturas y cambios relacionados; evitar ciclos leer-editar-releer. Primero las verificaciones del código modificado; ampliar pruebas solo si el riesgo o los resultados lo piden (y con pocas partidas, sección 0). Ante un error, encontrar la causa antes de reintentar; no repetir comandos fallidos sin corrección. Herramientas y agentes adicionales solo si aportan valor neto (ver sección 8: subagentes solo para tareas grandes y separables).
6. **Calidad y seguridad:** código funcional, legible, robusto y seguro. Validar entradas externas y controlar errores relevantes; considerar casos límite, memoria y rendimiento cuando corresponda. No ocultar errores con soluciones superficiales ni eliminar pruebas para que compile. Nada destructivo ni despliegues sin autorización. Verificar con las herramientas disponibles y distinguir lo comprobado de lo no verificado.
7. **Depuración:** causa más probable primero; examinar evidencia antes de cambiar código; corrección mínima; no reescribir módulos sin necesidad; verificar el caso original y posibles regresiones.
8. **Formato de respuesta.** Implementaciones: *Resultado* (1-3 líneas), *Archivos* (solo los modificados), *Código* (solo si hace falta), *Pruebas* (resultado real o «No ejecutadas»), *Pendientes* (solo riesgos o limitaciones relevantes). Preguntas técnicas: respuesta directa, ejemplo mínimo si corresponde, advertencias solo si son relevantes.
9. **Prioridades:** (1) seguridad y corrección, (2) requisitos, (3) compatibilidad y mantenibilidad, (4) eficiencia de ejecución, (5) ahorro de tokens, (6) brevedad. No sacrificar resultados correctos ni verificaciones necesarias por ahorrar tokens.
10. **Regla final:** antes de actuar, determinar el camino más corto y confiable al resultado y ejecutarlo sin trabajo adicional.
