"use strict";

/**
 * ACERTIJOS DEL TABLÓN (Aventura, 26-dic-2026): posiciones montadas que se resuelven en un turno. Mismo formato que las lecciones de Aprende
 * (cabecera de js/juego/tutorial_logica.js) y se juegan con ese modo, sin bonos. `id` = lo que se guarda; `solucion` la juega test/prueba_actividades.js,
 * que también comprueba que no hay otra. Buscadas con el motor: cambiar una carta puede abrir otra solución.
 */
Game.ACERTIJOS = [
	{
		id: "campanazo", bloque: 5, titulo: "Un solo campanazo", insignia: "Acertijo resuelto",
		meta: "Gana en este turno.", pista: "Una carta puede capturar por arriba y por abajo a la vez.", logro: "¡Tres en columna! Ni una casilla de más.",
		escenas: [{
			mano: [1775, 2061, 8256], vidaRival: 3,
			tablero: {1: "A3398", 2: "R5782", 4: "R7667", 12: "R873", 13: "R9123", 16: "R4208"},
			pasos: [{texto: "Al rival le quedan 3 de vida. Solo hay una jugada que lo termina ahora.", espera: {ganar: true}}],
			solucion: [{jugar: 8256, casilla: 8}]
		}]
	},
	{
		id: "cuarta_esquina", bloque: 5, titulo: "La cuarta esquina", insignia: "Acertijo resuelto", reglas: {VICTORIA_NEXOS: true},
		meta: "Conquista los cuatro Nexos en este turno.", pista: "La carta buena cuesta justo lo que tienes. Antes, lleva otra al portal.", logro: "¡Las cuatro! Y con un sacrificio bien elegido.",
		escenas: [{
			mano: [1154, 9191, 6409], mana: 5,
			tablero: {1: "R9498", 3: "R4927", 4: "A3351", 6: "A5633", 13: "A9879", 16: "A8858"},
			pasos: [{texto: "Tres esquinas son tuyas y te quedan 5 de maná. Quien se queda en 0, pierde.", espera: {evento: "victoria", dueno: "jugador", motivo: "nexos"}}],
			solucion: [{sacrificar: 1154}, {jugar: 6409, casilla: 2}]
		}]
	},
	{
		id: "ultimo_hilo", bloque: 5, titulo: "El último hilo", insignia: "Acertijo resuelto",
		meta: "Que el rival no pueda ganar en su próximo turno.", pista: "Tapa la columna con una carta que no puedan darle la vuelta.", logro: "Sigues en pie. Con un hilo, pero en pie.",
		escenas: [{
			mano: [4398, 8513, 2171], vida: 1, manoRival: [4696, 2669],
			tablero: {5: "A6588", 10: "R1956", 12: "A4427", 13: "A2147", 14: "R1902", 16: "A2058"},
			pasos: [{texto: "Te queda 1 de vida y al rival le falta una carta para su línea.", espera: {resiste: true}}],
			solucion: [{jugar: 4398, casilla: 6}]
		}]
	}
];
