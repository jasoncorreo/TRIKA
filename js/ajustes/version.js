"use strict";

// Versión de la compilación (la escribe tools/compilar.js: no editar a mano). Formato DDMMAA.HHMM, hora de Costa Rica.
// Registro de todas las compilaciones: docs/VERSIONES.md
Game.VERSION = "111226.0708";
Game.VERSION_FECHA = "2026-12-11 07:08";

/** Muestra "ver DDMMAA.HHMM" en el texto pequeño de la esquina inferior derecha (#version de index.html). */
(function() {
	function poner() { var el = document.getElementById("version"); if (el) { el.textContent = "ver " + Game.VERSION; el.title = "Compilación del " + Game.VERSION_FECHA + " (docs/VERSIONES.md)"; } }
	if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("load", poner, false);
})();
