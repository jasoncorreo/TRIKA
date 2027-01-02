---
paths:
  - "js/motor/ai.js"
  - "js/motor/ia_niveles.js"
  - "js/ajustes/niveles_ia.js"
  - "js/juego/progreso.js"
  - "js/interfaz/fin_partida.js"
  - "test/prueba_ia.js"
  - "test/prueba_niveles.js"
---

# IA, niveles y progresión

- **Niveles de IA** (fase 1, 16-dic-2026): Contra la CPU se juega por niveles (NOVATO e INICIADO desde el 31-dic-2026, porque los jugadores se atoraban; APRENDIZ, GUARDIAN, HECHICERO, LEYENDA; `trika.nivelIA`); los perfiles quedan para Pruebas. Parámetros solo en `js/ajustes/niveles_ia.js` (`Game.NIVELES_IA`); lógica en `js/motor/ia_niveles.js` (búsqueda por muestras, sin trampas, por partes y con límite de tiempo). Objetivo: cada nivel gana al anterior el 65-80 % con subasta; desde el 17-dic-2026 la escala empieza más suave (Aprendiz falla el 50 %, Guardián el 20 %) y las IA más fuertes esperan a tener datos de partidas reales (decisión del usuario). **Novato juega sin elementos** (campo `reglas` de su nivel; el motor no cambia). **Temporada 1 de fácil a normal** (decisión del usuario, 31-dic-2026): los duelos obligatorios van de Novato a Aprendiz, salvo Cirel y Dast (Guardián) y el imposible del capítulo 11. Al cambiar reglas o pesos de la IA, volver a medir: `npm run medir-niveles -- --inicio subasta`. Detalle y tabla en README.
- **Progresión contra la CPU** (Fase 3, 17-dic-2026): tarjetas de nivel con estrellas, frase y récord; **los niveles se abren uno a uno y en orden** (decisión del usuario, 1-ene-2027): al empezar solo Novato, y cada victoria abre el siguiente; quien ya había ganado a uno más alto conserva los de debajo (Banco de pruebas → «Todos los niveles», `trika.desbloquearTodo`); 5 logros; recuadro de fin con frase del rival y Revancha; «Borrar progreso» en las Opciones del título. `js/juego/progreso.js` (`Game.Progreso`, `trika.progreso`), `js/interfaz/fin_partida.js`; prueba `test/prueba_progreso.js`. Frases de los rivales: aprobadas (17-dic-2026). Detalle en README, «Progresión contra la CPU».
