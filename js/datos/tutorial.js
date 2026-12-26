"use strict";

/**
 * APRENDER (fase 2, 17-dic-2026): las 23 lecciones guiadas, en 5 bloques. Los TEXTOS son los aprobados de TUTORIAL_BORRADOR.md (se corrigen aquí);
 * las pocas frases de enlace que no estaban en el borrador llevan la marca «enlace» en un comentario. Formato de lecciones, escenas, pasos y
 * condiciones: cabecera de js/juego/tutorial_logica.js (Game.TutorialLogica). Controlador: js/juego/tutorial.js; prueba: test/prueba_tutorial.js
 * (juega la `solucion` de cada escena con el motor real).
 *
 * Casillas 1-16, fila a fila (1 arriba a la izquierda, 4 arriba a la derecha, 13 abajo a la izquierda); esquinas = Nexos 1, 4, 13 y 16.
 * Las cartas se escriben con K(arriba, derecha, abajo, izquierda) (valores 1-10) = su id del catálogo: 1 + (arriba-1)*1000 + (derecha-1)*100 +
 * (abajo-1)*10 + (izquierda-1). Al colocar una carta se compara su lado con el lado contrario de la vecina (a la izquierda de la roja: tu derecha
 * contra su izquierda; encima: tu abajo contra su arriba...). Coste = parte entera de (suma de los 4 valores / 4).
 */
Game.LECCIONES = (function() {

	function K(a, b, c, d) { return 1 + (a - 1) * 1000 + (b - 1) * 100 + (c - 1) * 10 + (d - 1); }
	function A(a, b, c, d) { return "A" + K(a, b, c, d); }   // ficha azul del tablero
	function R(a, b, c, d) { return "R" + K(a, b, c, d); }   // ficha roja del tablero

	// ---------------------------------------------------------------- Bloque 1. Lo esencial

	var L1 = {
		bloque: 1, titulo: "Bienvenida", insignia: "Primer paso",
		meta: "Toca tu carta azul del tablero.", pista: "Es la que brilla, la de color azul.", logro: "¡Esa es! Ya sabes de qué lado estás.",
		escenas: [{
			mano: [K(6, 2, 6, 5), K(2, 5, 4, 5), K(2, 4, 7, 7)],
			tablero: {6: A(5, 2, 6, 3), 11: R(4, 5, 2, 5)},
			pasos: [
				{texto: "Soy " + Game.GUIDE_NAME + ", tu lechuza astral. Las cartas son espíritus; el tablero, el mundo."},
				{texto: "TRIKA va de capturar cartas y formar líneas para dejar al rival sin vida.", resaltar: {zona: "tablero"}},
				{texto: "Tú juegas con las azules. Tu mano está aquí abajo.", resaltar: {zona: "mano"}},
				{texto: "Las rojas son del rival. Su mano no se ve: sería hacer trampa.", resaltar: {casilla: 11}},
				{texto: "Toca tu carta azul del tablero.", resaltar: {casilla: 6}, espera: {tocar: [6]}}   // enlace: repite la meta
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {tocar: 6}]
		}]
	};

	var L2 = {
		bloque: 1, titulo: "Coloca una carta", insignia: "Manos a la obra",
		meta: "Coloca 2 cartas en el tablero.", pista: "Arrastra la carta hasta la casilla que brilla.", logro: "¡Así de fácil! Una carta por turno, sin prisa.",
		escenas: [{
			mano: [K(5, 4, 9, 1), K(2, 5, 4, 5), K(3, 4, 6, 5)],
			guion: [{carta: K(2, 1, 3, 2), casillas: [16]}],
			pasos: [
				{texto: "Elige una carta de tu mano y llévala a una casilla vacía. Con calma.", resaltar: {carta: K(5, 4, 9, 1), casilla: 6}, espera: {evento: "place", dueno: "jugador"}},
				{texto: "¡Perfecto! Al colocar una carta termina tu turno. Es lo único que lo termina.", gesto: "celebra"},
				{texto: "Ahora juega el rival… y te vuelve a tocar."},
				{texto: "Tu turno otra vez: coloca la segunda carta.", resaltar: {carta: K(2, 5, 4, 5), casilla: 7}, espera: {evento: "place", dueno: "jugador"}}   // enlace
			],
			solucion: [{jugar: K(5, 4, 9, 1), casilla: 6}, {siguiente: true}, {siguiente: true}, {jugar: K(2, 5, 4, 5), casilla: 7}]
		}]
	};

	var L3 = {
		bloque: 1, titulo: "Los cuatro lados", insignia: "Cazacartas",
		meta: "Captura 2 cartas rojas.", pista: "Busca un lado tuyo que sea mayor que el lado rojo que va a tocar.", logro: "¡Dos de dos! Se han cambiado de equipo sin protestar.",
		escenas: [{
			mano: [K(2, 7, 5, 1), K(2, 3, 8, 5)],
			tablero: {6: R(3, 6, 7, 4), 11: R(2, 4, 4, 3)},
			guion: [{carta: K(2, 1, 3, 2), casillas: [15]}],
			pasos: [
				{texto: "Cada espíritu tiene 4 números, uno por lado. El más alto manda.", resaltar: {casilla: 6}},
				{texto: "Pon tu 7 junto a su 4. Se comparan los lados que se tocan.", resaltar: {carta: K(2, 7, 5, 1), casilla: 5}, espera: {evento: "capture", dueno: "jugador"}},
				{texto: "¡Capturada! Tu 7 gana a su 4 y la carta se vuelve azul.", gesto: "celebra"},
				{texto: "La X vale 10, lo máximo. Y el 6 y el 9 van subrayados para no confundirlos."},
				{texto: "Ahora tú: captura otra.", resaltar: {carta: K(2, 3, 8, 5), casilla: 12}, espera: {evento: "capture", dueno: "jugador"}}   // enlace
			],
			solucion: [{siguiente: true}, {jugar: K(2, 7, 5, 1), casilla: 5}, {siguiente: true}, {siguiente: true}, {jugar: K(2, 3, 8, 5), casilla: 12}]
		}]
	};

	var L4 = {
		bloque: 1, titulo: "Empates", insignia: "Tablas",
		meta: "Provoca un empate y después captura la carta.", pista: "Primero el 5 junto al 5. Luego, el 6 por el lado libre.", logro: "¡Eso es! Empatar no captura, pero tampoco duele.",
		escenas: [{
			mano: [K(5, 2, 6, 3), K(6, 5, 1, 6)],
			tablero: {6: R(3, 2, 5, 4)},
			guion: [{carta: K(2, 1, 3, 2), casillas: [16]}],
			pasos: [
				{texto: "¿Y si los dos números son iguales? Haz la prueba: pon tu 5 contra su 5.", resaltar: {carta: K(5, 2, 6, 3), casilla: 10},
					espera: {evento: "place", dueno: "jugador", carta: K(5, 2, 6, 3), posicion: 10}},
				{texto: "Nada. Ni se inmutan. Para capturar hace falta un número mayor, no igual.", gesto: "duda"},
				{texto: "Ahora usa la carta con un 6 por el otro lado.", resaltar: {carta: K(6, 5, 1, 6), casilla: 7}, espera: {evento: "capture", dueno: "jugador"}}
			],
			solucion: [{jugar: K(5, 2, 6, 3), casilla: 10}, {siguiente: true}, {jugar: K(6, 5, 1, 6), casilla: 7}]
		}]
	};

	var L5 = {
		bloque: 1, titulo: "Solo ataca al llegar", insignia: "Golpe de entrada",
		meta: "Captura esa carta con una nueva.", pista: "Coloca la carta marcada al otro lado de la roja.", logro: "¡Bien! Llegar, atacar y descansar: vida de carta.",
		escenas: [{
			mano: [K(6, 2, 6, 5), K(9, 5, 4, 1)],
			tablero: {6: A(4, 8, 6, 8), 7: R(3, 3, 4, 2)},
			pasos: [
				{texto: "Mira tu 8. El rival acaba de ponerle al lado un 2. ¿Lo captura?", resaltar: {casillas: [6, 7]}},
				{texto: "Pues no. Tu espíritu solo ataca en el turno en que colocas la carta.", gesto: "duda"},
				{texto: "Después se queda quieta, y el rival puede capturarla. Si la quieres, ¡ataca tú!", resaltar: {carta: K(6, 2, 6, 5), casilla: 8}, espera: {evento: "capture", dueno: "jugador"}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {jugar: K(6, 2, 6, 5), casilla: 8}]
		}]
	};

	// ---------------------------------------------------------------- Bloque 2. Ganar

	var L6 = {
		bloque: 2, titulo: "Línea de 3", insignia: "En línea",
		meta: "Forma una línea horizontal y otra vertical.", pista: "Falta una sola carta, en la casilla que brilla.", logro: "¡Tres en raya, pero con consecuencias!",
		escenas: [{
			mano: [K(6, 5, 1, 6), K(3, 4, 6, 5)],
			tablero: {5: A(4, 4, 5, 1), 6: A(3, 5, 9, 5), 14: R(2, 4, 3, 3)},
			pasos: [
				{texto: "Tienes dos cartas azules seguidas. Pon la tercera y mira qué pasa.", resaltar: {carta: K(6, 5, 1, 6), casilla: 7}, espera: {evento: "lines", dueno: "jugador"}},
				{texto: "¡Línea! 3 cartas salen del tablero: el rival pierde 3 de vida. Bien visto.", gesto: "celebra"}
			],
			solucion: [{jugar: K(6, 5, 1, 6), casilla: 7}, {siguiente: true}]
		}, {
			mano: [K(6, 5, 1, 6), K(3, 4, 6, 5)],
			tablero: {2: A(4, 4, 5, 1), 6: A(3, 5, 9, 5), 15: R(2, 4, 3, 3)},
			pasos: [
				{texto: "Es 1 de vida por carta. Y de arriba abajo también vale: ¡prueba!", resaltar: {carta: K(6, 5, 1, 6), casilla: 10}, espera: {evento: "lines", dueno: "jugador"}}
			],
			solucion: [{jugar: K(6, 5, 1, 6), casilla: 10}]
		}]
	};

	var L7 = {
		bloque: 2, titulo: "Diagonales y línea de 4", insignia: "Cruzatableros",
		meta: "Forma una diagonal y una línea de 4.", pista: "Rellena el hueco entre tus cartas azules.", logro: "¡De lado a lado! El rival empieza a sudar.",
		escenas: [{
			mano: [K(8, 2, 1, 8), K(3, 4, 6, 5)],
			tablero: {2: A(10, 6, 3, 2), 7: A(4, 9, 6, 3), 14: R(2, 3, 3, 4)},
			pasos: [
				{texto: "Las diagonales también cuentan. Mira estas dos en escalera.", resaltar: {carta: K(8, 2, 1, 8), casilla: 12}, espera: {evento: "lines", dueno: "jugador"}},
				{texto: "Directa a su vida. Bien. Ahora, algo más grande.", gesto: "celebra"}
			],
			solucion: [{jugar: K(8, 2, 1, 8), casilla: 12}, {siguiente: true}]
		}, {
			mano: [K(8, 2, 1, 8), K(3, 4, 6, 5)],
			tablero: {5: A(10, 6, 3, 2), 6: A(4, 9, 6, 3), 8: A(9, 6, 4, 6), 14: R(2, 3, 3, 4)},
			pasos: [
				{texto: "Aquí falta una del medio. Con 4 en línea quitas 4 de vida.", resaltar: {carta: K(8, 2, 1, 8), casilla: 7}, espera: {evento: "lines", dueno: "jugador", campo: {damage: 4}}}
			],
			solucion: [{jugar: K(8, 2, 1, 8), casilla: 7}]
		}]
	};

	var L8 = {
		bloque: 2, titulo: "La vida", insignia: "Primera victoria",
		meta: "Quita 6 de vida y gana la partida.", pista: "Busca dos cartas azules con un hueco al lado.", logro: "¡Tu primera victoria! Voy a hacerle un marco.",
		escenas: [{
			mano: [K(4, 4, 5, 1), K(2, 3, 8, 5)],
			vidaRival: 6,
			tablero: {6: R(3, 5, 3, 2), 7: A(8, 6, 6, 2), 13: A(6, 6, 10, 3), 14: A(2, 6, 4, 9)},
			guion: [{carta: K(2, 1, 3, 2), casillas: [12]}],
			pasos: [
				{texto: "El orbe rojo es la vida. Empieza en 20; quien llega a 0 pierde. Cuídala.", resaltar: {zona: "vida"}},
				{texto: "Hoy al rival solo le quedan 6. Dos líneas de 3 y es tuyo."},
				{texto: "Una carta capturada también cuenta para tu línea: ya es azul.", resaltar: {carta: K(4, 4, 5, 1), casilla: 5}, espera: {evento: "lines", dueno: "jugador"}},
				{texto: "Otra línea de 3 y el rival cae.", resaltar: {carta: K(2, 3, 8, 5), casilla: 15}, espera: {ganar: true}}   // enlace
			],
			solucion: [{siguiente: true}, {siguiente: true}, {jugar: K(4, 4, 5, 1), casilla: 5}, {jugar: K(2, 3, 8, 5), casilla: 15}]
		}]
	};

	// ---------------------------------------------------------------- Bloque 3. El maná

	var L9 = {
		bloque: 3, titulo: "El coste", insignia: "Cuentas claras",
		meta: "Coloca una carta que puedas pagar.", pista: "La del número rojo no. La otra.", logro: "¡Buen ojo! Más de un valiente cayó por no mirar el número.",
		escenas: [{
			mano: [K(2, 5, 4, 5), K(8, 10, 7, 10)],
			mana: 8,
			pasos: [
				{texto: "El orbe azul es maná, tu esencia. Colocar una carta lo cuesta.", resaltar: {zona: "mana"}},
				{texto: "El coste está aquí, en la esquina de la carta.", resaltar: {cartas: [K(2, 5, 4, 5), K(8, 10, 7, 10)]}},
				{texto: "La esencia es limitada: si al pagar quedas en 0, pierdes. Coste en rojo: «¡peligro!».", gesto: "duda", resaltar: {zona: "mano"},
					espera: {evento: "place", dueno: "jugador", carta: K(2, 5, 4, 5)}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {jugar: K(2, 5, 4, 5), casilla: 6}]
		}]
	};

	var L10 = {
		bloque: 3, titulo: "Sacrificio", insignia: "Trato con el portal",
		meta: "Sacrifica hasta poder pagar la carta grande y colócala.", pista: "Necesitas más de 7 de maná. Suma el coste de lo que sacrificas.", logro: "¡Un trato justo! Esas cartas no lo ven igual.",
		escenas: [{
			mano: [K(7, 6, 8, 9), K(2, 5, 1, 1), K(1, 1, 2, 5), K(2, 5, 1, 2), K(8, 1, 2, 3)],
			mana: 5,
			pasos: [
				{texto: "Quieres la carta grande, pero no te alcanza. Cambiemos cartas por maná.", resaltar: {carta: K(7, 6, 8, 9)}},
				{texto: "Lleva una carta al portal de Sacrificios: se refina y te da su coste.", resaltar: {zona: "sacrificios"}},
				{texto: "Puedes sacrificar varias antes de colocar. Van al Destierro: las pierdes para siempre."},
				{texto: "No te pases: si no te queda ninguna jugada posible, pierdes.", gesto: "duda"},
				{texto: "Sacrifica hasta poder pagar la carta grande y colócala.", resaltar: {carta: K(7, 6, 8, 9), casilla: 6},   // enlace: repite la meta
					espera: {evento: "place", dueno: "jugador", carta: K(7, 6, 8, 9)}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {sacrificar: K(2, 5, 1, 1)}, {sacrificar: K(1, 1, 2, 5)}, {jugar: K(7, 6, 8, 9), casilla: 6}]
		}]
	};

	var L11 = {
		bloque: 3, titulo: "Exhumar", insignia: "Pala de plata",
		meta: "Exhuma una carta y coloca otra de tu mano.", pista: "Abre el cementerio y pulsa «Exhumar» en la carta más cara.", logro: "Útil, sí. Pero se paga con vida.",
		reglas: {BONUS_EXHUMAR: true},
		escenas: [{
			mano: [K(5, 3, 5, 10), K(8, 5, 2, 8)],
			cementerio: [K(10, 4, 3, 1), K(3, 3, 8, 1), K(1, 1, 2, 5), K(2, 5, 1, 1)],
			mana: 3, vida: 10,
			pasos: [
				{texto: "Las cartas que salen del tablero van a tu cementerio. Ábrelo.", resaltar: {zona: "cementerio"}},
				{texto: "Exhumar es profanar: ganas su coste en maná y pierdes 1 de vida."},
				{texto: "Puedes exhumar las que quieras antes de colocar. La carta va al Destierro."},
				{texto: "Con cuidado: si al exhumar tu vida llega a 0, pierdes.", gesto: "duda"},
				{texto: "Exhuma una carta y coloca otra de tu mano.", resaltar: {zona: "cementerio", carta: K(5, 3, 5, 10)},   // enlace: repite la meta
					espera: {secuencia: [{evento: "sacrifice", dueno: "jugador", origen: "graveyard"}, {evento: "place", dueno: "jugador"}]}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {exhumar: K(10, 4, 3, 1)}, {jugar: K(5, 3, 5, 10), casilla: 6}]
		}]
	};

	// ---------------------------------------------------------------- Bloque 4. Bonos

	var L12 = {
		bloque: 4, titulo: "Bonos básicos", insignia: "Bolsillos llenos",
		meta: "Consigue Nexo, Super y Plus, y luego dos a la vez.", pista: "La casilla que brilla toca lo que necesitas.", logro: "¡Qué bonito suena el maná cuando llega junto!",
		reglas: {BONUS_SUPER: true, BONUS_PLUS: true},
		escenas: [{
			reglas: {BONUS_NEXO: true},   // solo aquí: en las demás escenas no se mezcla con lo que enseñan
			mano: [K(6, 8, 1, 2), K(4, 4, 5, 1)],
			tablero: {11: R(3, 1, 3, 4)},
			pasos: [
				{texto: "Las buenas jugadas te devuelven esencia: maná. Se llaman bonos, y hay muchos."},
				{texto: "¡NEXO!: coloca una carta en una esquina y ganas +1.", resaltar: {casillas: [1, 4, 13, 16], carta: K(6, 8, 1, 2)},
					espera: {evento: "bonus", dueno: "jugador", tipo: "NEXO"}}
			],
			solucion: [{siguiente: true}, {jugar: K(6, 8, 1, 2), casilla: 1}]
		}, {
			mano: [K(9, 5, 4, 1), K(4, 4, 5, 1)],
			tablero: {7: R(3, 3, 6, 2), 10: R(2, 5, 4, 4)},
			pasos: [
				{texto: "¡SUPER!: captura 2 cartas a la vez, +1. Con 3, +2.", resaltar: {carta: K(9, 5, 4, 1), casilla: 6}, espera: {evento: "bonus", dueno: "jugador", tipo: "SUPER"}}
			],
			solucion: [{jugar: K(9, 5, 4, 1), casilla: 6}]
		}, {
			mano: [K(6, 5, 1, 6), K(4, 4, 5, 1)],
			tablero: {5: A(9, 9, 5, 4), 6: A(6, 7, 8, 5), 8: A(5, 2, 10, 5), 14: R(3, 1, 3, 4)},
			pasos: [
				{texto: "¡PLUS!: línea de 4, +1. Cuenta cada carta que pase de 3.", resaltar: {carta: K(6, 5, 1, 6), casilla: 7}, espera: {evento: "bonus", dueno: "jugador", tipo: "PLUS"}}
			],
			solucion: [{jugar: K(6, 5, 1, 6), casilla: 7}]
		}, {
			mano: [K(5, 3, 5, 10), K(4, 4, 5, 1)],
			tablero: {2: R(3, 3, 6, 2), 3: A(9, 9, 5, 4), 4: A(6, 7, 8, 5), 5: R(1, 2, 1, 3), 14: R(3, 1, 3, 4)},
			pasos: [
				{texto: "Y ahora dos en una: captura 2 y cierra la línea de 4. ¡Mira cómo se suman!", resaltar: {carta: K(5, 3, 5, 10), casilla: 1},
					espera: {mismaJugada: [{evento: "bonus", dueno: "jugador", tipo: "PLUS"}, {evento: "bonus", dueno: "jugador", tipo: "SUPER"}]}}
			],
			solucion: [{jugar: K(5, 3, 5, 10), casilla: 1}]
		}]
	};

	var L13 = {
		bloque: 4, titulo: "Elementos", insignia: "Domador de elementos",
		meta: "Captura gracias a un elemento y forma una línea elemental.", pista: "Mira el símbolo de la carta y busca la casilla que hace juego.", logro: "¡Fuego, agua y mucha puntería!",
		reglas: {BONUS_ELEMENTAL: true},
		escenas: [{
			mano: [7418, K(6, 8, 1, 2)],   // 7418 = [8,5,2,8] de Fuego
			tablero: {7: R(3, 2, 3, 5)},
			elementos: {6: "FUEGO"},
			pasos: [
				{texto: "Este lugar arde. Una carta de Fuego en esta casilla gana +1 en sus 4 lados.", resaltar: {carta: 7418, casilla: 6}, espera: {evento: "capture", dueno: "jugador"}},
				{texto: "Cualquier otra carta pierde 1, aunque no tenga elemento.", gesto: "duda"}
			],
			solucion: [{jugar: 7418, casilla: 6}, {siguiente: true}]
		}, {
			mano: [K(8, 6, 6, 2), K(1, 2, 1, 8)],
			tablero: {11: R(3, 4, 5, 6)},
			elementos: {11: "AGUA"},
			pasos: [
				{texto: "El rival puso la suya en Agua y ha perdido 1. ¡Aprovecha!", resaltar: {carta: K(8, 6, 6, 2), casilla: 10}, espera: {evento: "capture", dueno: "jugador"}}
			],
			solucion: [{jugar: K(8, 6, 6, 2), casilla: 10}]
		}, {
			mano: [1539, K(10, 2, 4, 1)],   // 1539 = [2,6,4,9] de Tierra
			tablero: {5: A(2, 4, 7, 7), 6: A(4, 3, 9, 8), 14: R(3, 3, 4, 2)},   // las tres, de elementos distintos
			pasos: [
				{texto: "Si todas las cartas de tu línea tienen elemento, hay premio en maná.", resaltar: {carta: 1539, casilla: 7},
					espera: {evento: "bonus", dueno: "jugador", tipo: "ELEMENTAL"}},
				{texto: "Todos distintos, ¡PRISMA! +1. Alguno repetido, ¡AFINIDAD! +2."},
				{texto: "Y todos iguales, ¡ELEMENTAL! +3. Las esquinas nunca tienen elemento."}
			],
			solucion: [{jugar: 1539, casilla: 7}, {siguiente: true}, {siguiente: true}]
		}]
	};

	// Una escena de «ejemplo» (la guía juega) y otra de «reto» (el alumno) por bono; `intro` son globos informativos que van antes del ejemplo.
	function ejemplo(texto, esc, carta, casilla, despues) {
		var pasos = (esc.intro || []).slice();
		pasos.push({texto: texto, demo: {jugar: carta, casilla: casilla}, resaltar: {carta: carta, casilla: casilla}});
		(despues || []).forEach(function(p) { pasos.push(p); });
		var sol = pasos.map(function(p) { return p.demo ? {demo: true} : {siguiente: true}; });
		delete esc.intro;
		esc.pasos = pasos; esc.solucion = sol;
		return esc;
	}
	function reto(texto, esc, carta, casilla, espera, extra) {
		esc.pasos = [{texto: texto, resaltar: casilla ? {casilla: casilla} : {zona: "cementerio"}, espera: espera}];   // casilla 0 = se exhuma (sin casilla)
		esc.solucion = [{jugar: carta, casilla: casilla}];
		for (var k in (extra || {})) esc[k] = extra[k];
		return esc;
	}
	function bono(tipo) { return {evento: "bonus", dueno: "jugador", tipo: tipo}; }

	var L14 = {
		bloque: 4, titulo: "Bonos avanzados I", insignia: "Coleccionista",
		meta: "Consigue los 4 bonos.", pista: "Repite el ejemplo: la jugada es casi igual.", logro: "¡Cuatro más para la colección!",
		escenas: [
			// TRÍADA: tres cartas de coste 3 en línea (+1)
			ejemplo("¡TRÍADA!: línea de cartas con el mismo coste. +1 con 3 cartas, +2 con 4.", {
				intro: [{texto: "Cuatro bonos, cuatro retos. Primero miras; luego lo haces tú."}],
				reglas: {BONUS_TRIADA: true}, mano: [K(3, 3, 8, 1)],
				tablero: {5: A(8, 1, 2, 3), 6: A(2, 1, 10, 2), 14: R(2, 4, 3, 3)}
			}, K(3, 3, 8, 1), 7),
			reto("Ahora tú: forma tu ¡TRÍADA!", {reglas: {BONUS_TRIADA: true}, mano: [K(6, 2, 6, 5), K(1, 1, 2, 5)], tablero: {10: A(2, 5, 4, 5), 11: A(5, 2, 6, 3), 3: R(2, 4, 3, 3)}},
				K(6, 2, 6, 5), 12, bono("TRIADA")),
			// VÍNCULO: carta de Fuego junto a otra de Fuego (+1)
			ejemplo("¡VÍNCULO!: coloca una carta junto a otra tuya del mismo elemento. De +1 a +3.", {
				reglas: {BONUS_VINCULO: true}, mano: [7418], tablero: {6: A(2, 3, 8, 5), 14: R(2, 4, 3, 3)}
			}, 7418, 7),   // las dos, de Fuego
			reto("Ahora tú: busca la carta que hace juego.", {reglas: {BONUS_VINCULO: true}, mano: [1641, 6579], tablero: {10: A(3, 5, 9, 5), 3: R(2, 4, 3, 3)}},
				6579, 11, bono("VINCULO")),   // la del tablero y 6579 son de Agua; la otra de la mano, de Fuego
			// RACHA: segunda línea seguida (+1) y tercera (+2)
			ejemplo("¡RACHA!: forma líneas en turnos seguidos. +1, +2, +3… hasta +5.", {
				reglas: {BONUS_RACHA: true}, racha: 1, mano: [K(8, 2, 1, 8)],
				tablero: {5: A(6, 6, 10, 3), 6: A(4, 8, 7, 1), 14: R(2, 4, 3, 3)}
			}, K(8, 2, 1, 8), 7),
			reto("Ahora tú: sigue la racha.", {reglas: {BONUS_RACHA: true}, racha: 2, mano: [K(8, 2, 1, 8), K(5, 4, 9, 1)], tablero: {9: A(6, 6, 10, 3), 10: A(4, 8, 7, 1), 4: R(2, 4, 3, 3)}},
				K(8, 2, 1, 8), 11, bono("RACHA")),
			// COMBO: línea de 4 (PLUS) capturando 2 cartas (SUPER) = 2 bonos distintos, +1
			ejemplo("¡COMBO!: varios bonos distintos en una jugada. +1 por cada uno tras el primero.", {
				reglas: {BONUS_PLUS: true, BONUS_SUPER: true, BONUS_COMBO: true}, mano: [K(3, 4, 6, 5)],
				tablero: {5: A(6, 6, 10, 3), 6: R(2, 4, 3, 3), 8: A(9, 4, 8, 5), 11: R(2, 4, 4, 5)}
			}, K(3, 4, 6, 5), 7, [{texto: "Nexo no cuenta para Combo. Es un poco solitario.", gesto: "duda"}]),
			reto("Ahora tú: junta dos bonos en una jugada.", {reglas: {BONUS_PLUS: true, BONUS_SUPER: true, BONUS_COMBO: true}, mano: [K(6, 3, 9, 6), K(2, 5, 1, 2)],
				tablero: {9: A(6, 6, 10, 3), 10: R(2, 4, 3, 3), 12: A(9, 4, 8, 5), 15: R(2, 4, 4, 5)}},
				K(6, 3, 9, 6), 11, {evento: "bonus", dueno: "jugador", tipo: "COMBO"})
		]
	};

	var L15 = {
		bloque: 4, titulo: "Bonos avanzados II", insignia: "Golpe de autor",
		meta: "Consigue los 4 bonos.", pista: "Repite el ejemplo: la jugada es casi igual.", logro: "¡Capturar con un 1! Eso se cuenta en las cenas.",
		escenas: [
			// ASEDIO: capturar una esquina rodeada por tus cartas (+2)
			ejemplo("¡ASEDIO!: captura una carta que quede rodeada por las tuyas. +2. El borde ayuda.", {
				intro: [{texto: "Estos salen poco. Hasta yo los aplaudo."}],
				reglas: {BONUS_ASEDIO: true}, mano: [K(6, 5, 1, 6)], tablero: {1: R(4, 5, 3, 2), 5: A(8, 9, 2, 4), 14: R(2, 5, 3, 4)}
			}, K(6, 5, 1, 6), 2),
			reto("Ahora tú: rodea otra carta rival.", {reglas: {BONUS_ASEDIO: true}, mano: [K(5, 4, 9, 1), K(2, 5, 1, 1)], tablero: {13: R(3, 5, 3, 2), 14: A(8, 9, 2, 4), 3: R(2, 5, 3, 4)}},
				K(5, 4, 9, 1), 9, bono("ASEDIO")),
			// HUMILLACIÓN: capturar con un lado de valor impreso 1 contra una carta debilitada por el elemento (1 - 1 = 0)
			ejemplo("¡HUMILLACIÓN!: captura con un lado que vale 1. +2 y muchas risas.", {
				reglas: {BONUS_HUMILLACION: true}, mano: [K(8, 1, 9, 5)], elementos: {7: "AGUA"}, tablero: {7: R(8, 4, 5, 1), 14: R(2, 5, 3, 4)}
			}, K(8, 1, 9, 5), 6),
			reto("Ahora tú: captura con un 1.", {reglas: {BONUS_HUMILLACION: true}, mano: [K(6, 8, 1, 2), K(10, 4, 3, 1)], elementos: {11: "FUEGO"}, tablero: {11: R(1, 6, 6, 5), 3: R(2, 5, 3, 4)}},
				K(6, 8, 1, 2), 7, bono("HUMILLACION")),
			// DOMINIO: capturar una X (10 impreso) en una casilla con elemento, donde baja a 9
			ejemplo("¡DOMINIO!: captura una carta atacando su lado X. +1.", {
				reglas: {BONUS_DOMINIO: true}, mano: [K(4, 10, 7, 8)], elementos: {7: "AGUA"}, tablero: {7: R(3, 4, 4, 10), 14: R(2, 5, 3, 4)}
			}, K(4, 10, 7, 8), 6, [{texto: "¿Cómo se gana a una X? En una casilla con elemento baja a 9. ¡Ahí es tuya!", gesto: "duda"}]),
			reto("Ahora tú: captura otra X.", {reglas: {BONUS_DOMINIO: true}, mano: [K(5, 1, 10, 7), K(10, 4, 3, 1)], elementos: {10: "FUEGO"}, tablero: {10: R(10, 3, 4, 2), 4: R(2, 5, 3, 4)}},
				K(5, 1, 10, 7), 6, bono("DOMINIO")),
			// UMBRAL: exhumar con 7 cartas o más en el cementerio (el alumno hace las dos escenas: la guía no puede exhumar por él)
			reto("¡UMBRAL!: exhuma con 7 cartas o más en tu cementerio. +1 de propina.", {reglas: {BONUS_EXHUMAR: true, BONUS_UMBRAL: true}, mano: [K(1, 10, 6, 4)],
				cementerio: [K(5, 2, 6, 3), K(4, 9, 6, 3), K(10, 2, 4, 1), K(2, 5, 1, 2), K(10, 6, 3, 2), K(4, 4, 5, 1), K(2, 7, 5, 1)], mana: 3, vida: 10},
				K(10, 6, 3, 2), 0, bono("UMBRAL"), {solucion: [{exhumar: K(10, 6, 3, 2)}]}),
			reto("Ahora tú: exhuma y cobra la propina.", {reglas: {BONUS_EXHUMAR: true, BONUS_UMBRAL: true}, mano: [K(1, 10, 6, 4)],
				cementerio: [K(1, 1, 2, 5), K(9, 5, 4, 1), K(5, 2, 10, 5), K(2, 1, 10, 2), K(3, 3, 8, 1), K(8, 1, 2, 3), K(6, 2, 6, 5), K(1, 2, 1, 8)], mana: 2, vida: 8},
				K(1, 2, 1, 8), 0, bono("UMBRAL"), {solucion: [{exhumar: K(1, 2, 1, 8)}]})
		]
	};

	var L16 = {
		bloque: 4, titulo: "Multiplicadores", insignia: "Contra las cuerdas",
		meta: "Logra una jugada con los bonos multiplicados por 3.", pista: "Ya tienes 5 de vida. Te faltan 3 bonos en la misma jugada.", logro: "¡Por tres! Nunca des por perdida una partida.",
		escenas: [{
			reglas: {BONUS_RESILIENCIA: true, BONUS_SUPER: true}, vida: 5, mano: [K(9, 5, 4, 1), K(8, 1, 2, 3)], tablero: {7: R(4, 4, 6, 1), 10: R(1, 6, 4, 2)},
			pasos: [
				{texto: "Dos ayudas multiplican el maná de tus bonos. Atiende."},
				{texto: "¡RESILIENCIA!: con 5 de vida o menos, tus bonos valen el doble.", resaltar: {zona: "vida", carta: K(9, 5, 4, 1), casilla: 6},
					espera: {evento: "multiplicador", dueno: "jugador", campo: {multiplicador: 2}}}
			],
			solucion: [{siguiente: true}, {jugar: K(9, 5, 4, 1), casilla: 6}]
		}, {
			reglas: {BONUS_ULTRA: true, BONUS_PLUS: true, BONUS_SUPER: true, BONUS_TRIADA: true}, mano: [K(2, 1, 10, 2), K(8, 1, 2, 3)],
			tablero: {5: A(1, 2, 1, 8), 6: R(5, 1, 3, 4), 8: A(3, 3, 8, 1), 11: R(1, 4, 7, 3)},
			pasos: [
				{texto: "¡ULTRA!: con 3 bonos distintos en una jugada, también el doble.", resaltar: {carta: K(2, 1, 10, 2), casilla: 7},
					espera: {evento: "multiplicador", dueno: "jugador", campo: {multiplicador: 2}}}
			],
			solucion: [{jugar: K(2, 1, 10, 2), casilla: 7}]
		}, {
			reglas: {BONUS_RESILIENCIA: true, BONUS_ULTRA: true, BONUS_PLUS: true, BONUS_SUPER: true, BONUS_TRIADA: true}, vida: 5, mano: [K(2, 1, 10, 2), K(8, 1, 2, 3)],
			tablero: {9: A(2, 7, 5, 1), 10: R(5, 1, 3, 4), 12: A(4, 4, 5, 1), 15: R(1, 4, 7, 3)},
			pasos: [
				{texto: "¿Las dos a la vez? El triple, que es lo máximo.", resaltar: {carta: K(2, 1, 10, 2), casilla: 11},
					espera: {evento: "multiplicador", dueno: "jugador", campo: {multiplicador: 3}}},
				{texto: "Solo multiplican los bonos: ni el daño, ni Sacrificio, ni Exhumar.", gesto: "celebra"}
			],
			solucion: [{jugar: K(2, 1, 10, 2), casilla: 11}, {siguiente: true}]
		}]
	};

	// ---------------------------------------------------------------- Bloque 5. Maestría

	var L17 = {
		bloque: 5, titulo: "Tablero lleno", insignia: "Casa llena",
		meta: "Llena el tablero y gana la partida.", pista: "Solo queda una casilla: la que brilla.", logro: "¡Bum! Con más vida que el rival, llenar el tablero te conviene.",
		escenas: [{
			vida: 12, vidaRival: 8, mano: [K(2, 5, 1, 1)],
			// sin ninguna línea de 3 en el tablero ni al colocar el último hueco (casilla 11): 7 azules, 8 rojas y la tuya = 8 y 8
			tablero: {1: R(4, 6, 4, 8), 2: A(8, 3, 9, 6), 3: R(5, 5, 7, 3), 4: A(7, 4, 6, 10), 5: A(8, 7, 3, 8), 6: A(9, 9, 5, 4), 7: R(2, 4, 6, 5), 8: R(7, 3, 6, 4),
				9: R(4, 8, 5, 5), 10: R(6, 2, 4, 5), 12: A(6, 7, 8, 5), 13: A(4, 8, 6, 8), 14: A(9, 6, 4, 6), 15: R(3, 6, 4, 4), 16: R(6, 6, 3, 7)},
			pasos: [
				{texto: "Queda un solo hueco y no hay línea. ¿Qué pasa si se llena el tablero?", resaltar: {casilla: 11}},
				{texto: "Cada carta le quita 1 de vida al rival de su dueño. ¡También las rojas!"},
				{texto: "Sin líneas siempre quedan 8 y 8: los dos pierden 8 de vida."},
				{texto: "Si los dos siguen en pie, el tablero se limpia. El mundo sigue, y la partida también."},
				{texto: "Tú tienes 12 y el rival 8. Haz la cuenta… y coloca.", gesto: "duda", resaltar: {carta: K(2, 5, 1, 1), casilla: 11}, espera: {ganar: true}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {jugar: K(2, 5, 1, 1), casilla: 11}]
		}]
	};

	var L18 = {
		bloque: 5, titulo: "El orden de resolución", insignia: "Lector de tableros",
		meta: "Acierta el orden de las 3 cartas.", pista: "Empieza en el triángulo y sigue la fila.", logro: "¡Lees el tablero como un libro abierto!",
		escenas: [{
			esquina: 1, mano: [K(8, 2, 1, 8)],
			tablero: {5: A(9, 10, 6, 2), 6: A(2, 7, 8, 8), 7: A(6, 3, 9, 6), 14: R(4, 3, 5, 4)},   // la línea ya formada solo se señala: nadie juega en esta escena
			pasos: [
				{texto: "¿Ves el triángulo dorado? Marca dónde se empieza a leer.", resaltar: {zona: "esquina"}},
				{texto: "Todo ocurre en orden, como al leer un libro desde esa esquina. Paciencia."},
				{texto: "La esquina se sortea en cada partida y vale para los dos."},
				{texto: "Estas 3 cartas van a salir. ¿Cuál sale primero? Tócala.", gesto: "duda", resaltar: {casillas: [5, 6, 7]}, espera: {tocar: [7, 6, 5]}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {tocar: 7}, {tocar: 6}, {tocar: 5}]
		}]
	};

	var L19 = {
		bloque: 5, titulo: "Habilidades", insignia: "Aprendiz de mago",
		meta: "Coloca una carta con habilidad y búscala en el historial.", pista: "El historial es el botón del rayo, arriba a la derecha.", logro: "¡Ya sabes leerlas! Pronto harán de las suyas.",
		escenas: [{
			mano: [3232, 1433, 4112],
			tablero: {11: R(2, 3, 3, 4)},
			pasos: [
				{texto: "Algunos espíritus guardan una habilidad. Toca esta carta para leerla.", leer: 3232, resaltar: {carta: 3232}},
				{texto: "Lo primero que dice es cuándo se activa. Por ejemplo, «Al colocar».", leer: 3232},
				{texto: "Otras se activan al sacrificarlas, al salir del tablero o al revivir."},
				{texto: "Y las auras duran mientras la carta siga en su sitio."},
				{texto: "Un secreto: sus efectos aún están en el taller. Por ahora solo verás el aviso.", gesto: "duda"},
				{texto: "Coloca una carta con habilidad y búscala en el historial.", resaltar: {cartas: [3232, 1433, 4112]},   // enlace: repite la meta
					espera: {evento: "place", dueno: "jugador"}},
				{texto: "Ahora abre el historial: ahí queda anotada la habilidad.", resaltar: {zona: "historial"}, espera: {abrir: "historial"}}   // enlace
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {jugar: 3232, casilla: 6}, {abrir: "historial"}]
		}]
	};

	var L20 = {
		bloque: 5, titulo: "Conquista de Nexos", insignia: "Guardián de los Nexos",
		meta: "Captura la última esquina.", pista: "Coloca la carta marcada junto a la esquina roja.", logro: "¡Las cuatro! El tablero entero es tu casa.",
		reglas: {VICTORIA_NEXOS: true},
		escenas: [{
			mano: [K(3, 4, 6, 5), K(2, 5, 1, 2)],
			tablero: {1: A(9, 6, 4, 6), 4: A(6, 9, 10, 6), 13: A(9, 4, 8, 5), 16: R(3, 2, 6, 3), 6: R(4, 4, 3, 5)},
			pasos: [
				{texto: "También se gana sin quitar vida. Mira las 4 esquinas: Nexos, lugares sagrados.", resaltar: {casillas: [1, 4, 13, 16]}},
				{texto: "Si al terminar tu jugada las 4 son azules, ganas al instante."},
				{texto: "Las capturadas cuentan. Si alguien baja a 10 de vida, los Nexos se apagan."},
				{texto: "Y al revés: si el rival tiene 3, ¡defiende la cuarta!", gesto: "duda"},
				{texto: "Captura la última esquina.", resaltar: {carta: K(3, 4, 6, 5), casilla: 12},   // enlace: repite la meta
					espera: {evento: "victoria", dueno: "jugador", motivo: "nexos"}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {jugar: K(3, 4, 6, 5), casilla: 12}]
		}]
	};

	var L21 = {
		bloque: 5, titulo: "La Tríada Perfecta", insignia: "Tríada Perfecta",
		meta: "Forma la diagonal y enciende el tercer símbolo.", pista: "Falta una carta en la diagonal que brilla.", logro: "¡Tríada Perfecta! Pocas veces se me erizan las plumas.",
		reglas: {VICTORIA_TRIADA: true},
		escenas: [{
			mano: [K(6, 5, 1, 6), K(2, 5, 1, 2)],
			triada: {azul: ["horizontal", "vertical"]},
			tablero: {1: A(10, 9, 7, 2), 6: A(3, 7, 1, 10), 4: R(6, 2, 4, 3), 13: R(2, 5, 3, 5)},
			pasos: [
				{texto: "Junto a tu nombre hay 3 símbolos: horizontal, vertical y diagonal.", resaltar: {zona: "triada"}},
				{texto: "Cada línea enciende el suyo. Con los 3 encendidos, ganas."},
				{texto: "Pero si el rival forma una línea, se te apagan todos. ¡Qué poco tacto!", gesto: "duda"},
				{texto: "No la confundas con el bono ¡TRÍADA!, que es de cartas con el mismo coste."},
				{texto: "Forma la diagonal y enciende el tercer símbolo.", resaltar: {carta: K(6, 5, 1, 6), casilla: 11},   // enlace: repite la meta
					espera: {evento: "victoria", dueno: "jugador", motivo: "triada"}}
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {siguiente: true}, {jugar: K(6, 5, 1, 6), casilla: 11}]
		}]
	};

	var L22 = {
		bloque: 5, titulo: "La subasta de inicio", insignia: "Buen postor",
		meta: "Gana la subasta con 2 cartas que no te sirvan.", pista: "Elige las 2 cartas con los números más bajos.", logro: "¡Adjudicado! Has empezado con buen pie.",
		escenas: [{
			subasta: true, ofertaRival: 1, turno: "rojo",   // el rival gana los empates: ofrecer 0 o 1 carta es perder
			mano: [K(1, 1, 2, 5), K(2, 5, 1, 1), K(6, 10, 4, 10), K(6, 9, 10, 6), K(4, 10, 7, 8), K(7, 6, 8, 9), K(6, 7, 8, 5)],   // 7 cartas: se pueden ofrecer hasta 6
			pasos: [
				{texto: "Antes de jugar se decide quién empieza, con una subasta secreta."},
				{texto: "Ofrece de 0 a 6 cartas, tus espíritus. Quien ofrece más empieza, pero las pierde."},
				{texto: "Si no ganas, recuperas las tuyas. Si hay empate, se sortea."},
				{texto: "Gana la subasta con 2 cartas que no te sirvan.", gesto: "duda", espera: {evento: "auction", dueno: "jugador", campoMin: {cost: 2}}}   // enlace: repite la meta
			],
			solucion: [{siguiente: true}, {siguiente: true}, {siguiente: true}, {ofrecer: [K(1, 1, 2, 5), K(2, 5, 1, 1)]}]
		}, {
			reglas: {BONUS_VENTAJA: true, BONUS_PLUS: true},   // ¡VENTAJA! (17-dic-2026) sustituye a ¡PRIMER GOLPE!
			mano: [K(10, 4, 3, 1), K(2, 3, 8, 5)],
			tablero: {5: A(8, 9, 2, 4), 6: A(4, 8, 7, 1), 8: A(5, 1, 8, 9), 14: R(2, 2, 4, 5)},
			pasos: [
				{texto: "Empezar tiene premio: tu primera línea dobla el maná de sus bonos. Es la ¡VENTAJA!", resaltar: {carta: K(10, 4, 3, 1), casilla: 7},
					espera: {evento: "multiplicador", dueno: "jugador", campo: {multiplicador: 2}}}
			],
			solucion: [{jugar: K(10, 4, 3, 1), casilla: 7}]
		}, {
			reglas: {BONUS_RETORNO: true},   // ¡RETORNO! (17-dic-2026): vuelven las dos cartas ofrecidas en la primera escena
			retorno: [K(1, 1, 2, 5), K(2, 5, 1, 1)],
			mano: [K(10, 4, 3, 1), K(2, 3, 8, 5)],
			tablero: {2: A(8, 9, 2, 4), 6: A(4, 8, 7, 1), 14: A(5, 1, 8, 9), 16: R(2, 2, 4, 5)},
			pasos: [
				{texto: "¿Echas de menos las 2 cartas que pagaste? Aún pueden volver del Destierro."},
				{texto: "Si la primera línea de la partida es tuya, hay ¡RETORNO!: con 3 cartas vuelve 1; con 4, 2.", resaltar: {carta: K(10, 4, 3, 1), casilla: 10},
					espera: {evento: "retorno", dueno: "jugador"}},
				{texto: "¡Las dos en tu mano! Pero si el rival hace línea antes, ya no vuelven.", gesto: "celebra", resaltar: {zona: "mano"}}
			],
			solucion: [{siguiente: true}, {jugar: K(10, 4, 3, 1), casilla: 10}, {siguiente: true}]
		}, {
			reglas: {SOLO_PROTECTION: true, SOLO_PROTECTION_FIRST_ONLY: true},
			mano: [K(10, 4, 3, 1), K(2, 3, 8, 5)],
			pasos: [
				{texto: "Y nadie puede colocar junto a tu primera carta en el turno siguiente.", resaltar: {carta: K(10, 4, 3, 1), casilla: 6},
					espera: {evento: "place", dueno: "jugador", posicion: 6}},
				{texto: "¿Ves las casillas veladas? Ahí el rival no puede poner carta todavía.", gesto: "celebra", resaltar: {casillas: [2, 5, 7, 10]}}   // enlace
			],
			solucion: [{jugar: K(10, 4, 3, 1), casilla: 6}, {siguiente: true}]
		}]
	};

	var L23 = {
		bloque: 5, titulo: "Examen final", insignia: "Maestría TRIKA", real: true,
		meta: "Gana la partida.", pista: "Nadie nace leyenda. ¿La revancha?", logro: "¡Lo lograste! Ya no tengo nada que enseñarte. Bueno, casi nada.",
		escenas: [{
			pasos: [
				{texto: "Llegó el día. Una partida de verdad contra Aprendiz, con todas las reglas."},
				{texto: "Yo miraré desde mi rama, callada casi siempre. Casi.", gesto: "duda"},
				{texto: "Gana la partida.", espera: {ganar: true}, libre: true}   // enlace: repite la meta
			],
			solucion: []
		}]
	};

	return [L1, L2, L3, L4, L5, L6, L7, L8, L9, L10, L11, L12, L13, L14, L15, L16, L17, L18, L19, L20, L21, L22, L23];
})();

Game.BLOQUES_APRENDER = [{titulo: "Lo esencial"}, {titulo: "Ganar"}, {titulo: "El maná"}, {titulo: "Bonos"}, {titulo: "Maestría"}];

/** Textos comunes de la pantalla de Aprender (aprobados en TUTORIAL_BORRADOR.md). */
Game.TEXTOS_APRENDER = {
	siguiente: "Siguiente", reintentar: "Reintentar", saltar: "Saltar lección", salir: "Salir",
	fallo1: "¡Casi! Prueba otra vez.", fallo2: "¡Uy, qué cerca! Mira, te doy una pista.",
	repetir: "¿Otra vuelta? Así se hacen las leyendas.", alSaltar: "Sin problema. Te la guardo por si quieres volver.",
	bloqueCompleto: "¡Bloque completo! Cada vez me cuesta más enseñarte algo nuevo.", examenPerdido: "Nadie nace leyenda. ¿La revancha?"
};

/** Consejos de la guía durante las partidas (cada uno sale una sola vez). */
Game.CONSEJOS_TRIKA = [
	{id: "captura", texto: "¡Tuya! Una carta capturada ya cuenta para tus líneas."},
	{id: "meCapturan", texto: "Te la han quitado. Puedes recuperarla si la capturas tú."},
	{id: "linea", texto: "¡Línea! Cada carta le quita 1 de vida al rival."},
	{id: "lineaRival", texto: "¡Ay! Intenta cortar sus líneas antes de que tenga 3."},
	{id: "bono", texto: "¡Un bono! Es maná de regalo por jugar bien."},
	{id: "combo", texto: "¡COMBO! Juntar bonos distintos da todavía más maná."},
	{id: "manaBajo", texto: "Poco maná, tu esencia. Puedes sacrificar o exhumar antes de colocar."},
	{id: "manoCorta", texto: "Quedan pocas cartas. Sacrificar una es perderla: piénsalo."},
	{id: "vidaBaja", texto: "Poca vida, pero ahora tus bonos valen el doble. ¡Resiste!"},
	{id: "nexosRival", texto: "¡Cuidado! Si consigue la cuarta esquina, gana."},
	{id: "triadaRival", texto: "Forma una línea tuya y le apagarás los símbolos."},
	{id: "casiLleno", texto: "Tablero casi lleno. Si se llena sin líneas, los dos pierden 8 de vida."},
	{id: "mazoCorto", texto: "Poco mazo, poco poder. Si no puedes robar, pierdes."},
	{id: "exhumar", texto: "Has profanado el cementerio. Ese maná se paga con vida: 1 por carta."},
	{id: "nexo", texto: "¡NEXO! Las esquinas son lugares sagrados: colocar ahí da maná."},
	{id: "triada", texto: "Un símbolo encendido. Con los 3 ganas; una línea rival los apaga."}
];

/** Mano del rival si la escena no dice otra: cartas flojas, con ilustración. */
Game.LECCIONES_MANO_RIVAL = [1022, 1131, 1231];
/** Relleno de los mazos, para que haya mazo que robar: el azul, con las más baratas del mazo inicial; el rojo, con cartas flojas (las que ya estén en la escena se saltan). */
Game.LECCIONES_RELLENO = [15, 1401, 1402, 108, 1092, 1641, 2271, 3341, 7013, 1275, 1435, 2355, 4153, 4381, 5155, 5406, 5702, 7108, 8431, 9131, 9321, 954, 1367, 1539, 1809, 2485, 2610, 3761, 3853, 4079];
Game.LECCIONES_RELLENO_RIVAL = [1032, 3111, 1321, 2131, 15, 1401, 241, 1402, 2141, 432, 2043, 3402, 4302];
