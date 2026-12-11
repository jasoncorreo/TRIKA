"use strict";

/* Mazo 1: jugador AZUL (tú, lado derecho)
 * Es una LISTA DE IDS del catálogo maestro (Game.CARTAS en js/datos/cartas.js, que se carga antes): cada número es el id
 * de una carta del catálogo (sus valores, elemento, nivel y habilidad están allí). MAZO LEGAL: cada id una sola vez
 * (sin repetidas; la misma carta sí puede estar en deck1 y en deck2). El orden no importa: al empezar la partida el
 * mazo se baraja y el jugador roba de él al azar.
 * Una entrada también puede ser un OBJETO de carta completo, con el formato de cartas.js ({"id": ..., "name": ...,
 * "ranks": [...], "element": ..., "level": ..., "hability": ..., "activa": ..., "turnos": ...}): se usa tal cual y
 * sobrescribe al catálogo (útil para probar una carta modificada sin tocar el catálogo).
 * Un id que no existe en el catálogo da un error en la consola y esa carta se omite.
 * Regla de mazo (Game.MAX_DECK_MANA): sin cartas repetidas y 300 de maná como máximo en total.
 * (Generado con tools/creadores/creador_mazos.html: 57 cartas, 300 de maná.)
 */
Game.deck1 = [
	23, 434, 453, 562, 848, 939, 960, 1001, 1179, 1209,
	1339, 1373, 2268, 3076, 3132, 3174, 3246, 3435, 3538, 3757,
	4007, 4269, 4849, 4897, 5043, 5462, 5566, 5653, 5687, 5777,
	6064, 6087, 6137, 6763, 6960, 7190, 7213, 7376, 7632, 7658,
	7719, 7740, 7770, 8037, 8443, 8528, 8617, 8728, 8901, 9030,
	9406, 9439, 9494, 9634, 9720, 9807, 9941,
];
