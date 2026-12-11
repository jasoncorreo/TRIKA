"use strict";

/* Mazo 2: jugador ROJO (rival, lado izquierdo)
 * Es una LISTA DE IDS del catálogo maestro (Game.CARTAS en js/datos/cartas.js, que se carga antes): cada número es el id
 * de una carta del catálogo (sus valores, elemento, nivel y habilidad están allí). MAZO LEGAL: cada id una sola vez
 * (sin repetidas; la misma carta sí puede estar en deck1 y en deck2). El orden no importa: al empezar la partida el
 * mazo se baraja y el jugador roba de él al azar.
 * Una entrada también puede ser un OBJETO de carta completo, con el formato de cartas.js ({"id": ..., "name": ...,
 * "ranks": [...], "element": ..., "level": ..., "hability": ..., "activa": ..., "turnos": ...}): se usa tal cual y
 * sobrescribe al catálogo (útil para probar una carta modificada sin tocar el catálogo).
 * Un id que no existe en el catálogo da un error en la consola y esa carta se omite.
 * Regla de mazo (Game.MAX_DECK_MANA): sin cartas repetidas y 300 de maná como máximo en total.
 * (Generado con tools/creadores/creador_mazos.html: 54 cartas, 300 de maná.)
 */
Game.deck2 = [
	12, 69, 158, 163, 194, 559, 600, 674, 723, 895,
	993, 1067, 1790, 2909, 3129, 3247, 3313, 3458, 3679, 3775,
	3820, 4004, 4149, 4278, 4618, 4745, 4820, 4895, 4953, 5588,
	5672, 5802, 5855, 6179, 6216, 6280, 6290, 6634, 7196, 7383,
	7579, 7830, 7836, 7999, 8169, 8483, 8540, 8795, 8965, 9283,
	9423, 9469, 9539, 9996,
];
