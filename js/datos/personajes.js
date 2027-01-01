"use strict";

/** Nombre de la guía del jugador: la única constante; todos los textos la usan (TRIKA es solo el nombre del juego). */
Game.GUIDE_NAME = "Ulu";

/** Pone el nombre de la guía en los textos generados (js/datos/escenas.js, npcs.js), que lo llevan como «{guia}». Cambia el propio objeto. */
Game.conGuia = function(x) {
	var k;
	for (k in x) {
		if (typeof x[k] === "string") x[k] = x[k].replace(/\{guia\}/g, Game.GUIDE_NAME).replace(/\{GUIA\}/g, Game.GUIDE_NAME.toUpperCase());
		else if (x[k] && typeof x[k] === "object") Game.conGuia(x[k]);
	}
	return x;
};

/**
 * LÍNEAS DE LA GUÍA fuera de las escenas: el mapa de Aventura y el final de una partida. Los demás personajes están en js/datos/npcs.js
 * (generado desde aventura/npcs.json) y sus escenas en js/datos/escenas.js. Canon: docs/LORE.md.
 */
Game.GUIA_LINEAS = {
	regreso: [   // frases sabias: es su manera de hablar (Yei, 29-dic-2026)
		"La vida consta de pequeñas victorias y pequeñas derrotas. Cada quien decide cómo libra sus batallas.",
		"El mapa no se ha movido. Tú, un poco.",
		"Quien teme equivocarse juega siempre la misma carta.",
		"Has vuelto. ¿Qué buscas hoy: ganar o entender?",
		"Un farol no le gana a la noche. Le basta con que veas el siguiente paso.",
		"La paciencia también ataca. Solo que llega más tarde.",
		"Si no sabes qué hacer, mira lo que ya tienes. Suele alcanzar.",
		"Pedir ayuda es una jugada. De las mejores.",
		"El bosque por el que vuelves no es el mismo. Tú tampoco.",
		"Una duda a tiempo ahorra tres arrepentimientos.",
		"Hay días de avanzar y días de afilar. Los dos cuentan.",
		"El silencio de una carta también dice algo. Hay que quedarse a oírlo.",
		"Lo que cuidas cuando nadie mira, eso eres. Yo miro siempre, perdona.",
		"Las raíces no hacen ruido. Por eso casi nadie les da las gracias.",
		"Perdonarse una derrota es la victoria más difícil.",
		"Nadie sube una montaña entera. Se sube un paso, y luego otro.",
		"No todo lo que brilla quiere que lo sigas. Algunas luces solo te acompañan.",
		"Elige camino. Yo vigilo; tú decides."
	],
	victoria: [
		"Bien jugado. ¿Sabrías decirme por qué funcionó?",
		"Ganaste. No me mires así, lo estoy anotando.",
		"Te obedecieron. ¿Sabes ya qué vas a pedirles?",
		"Eso no fue suerte. Casi nada de eso fue suerte.",
		"Una victoria pequeña sigue siendo una victoria. Guárdala para un día malo.",
		"Quien gana con calma puede volver a ganar. Quien gana con rabia, solo una vez.",
		"Ganar es fácil de contar y difícil de entender. Intenta las dos cosas."
	],
	derrota: [
		"Perdiste. La pregunta útil no es cuánto, sino dónde.",
		"Duele. Bien. Lo que no duele no se revisa.",
		"Tus espíritus siguen contigo. Pregúntate si sabes por qué.",
		"He visto caídas peores. No preguntes cuándo.",
		"El árbol que se dobla sigue ahí por la mañana.",
		"Una derrota es una maestra que cobra por adelantado. La lección ya es tuya.",
		"Las batallas pequeñas también se pierden. Y también se vuelve de ellas."
	],
	victoriaAprendiz: [
		"¡Ganaste! Mis plumas están muy contentas.",
		"¡Muy bien! Pensaste antes de poner la carta.",
		"¡Lo lograste! ¿Jugamos otra?",
		"Quien piensa antes de soltar la carta llega más lejos. ¡Mira qué lejos!"
	],
	derrotaAprendiz: [
		"Hoy no salió. Mañana puede salir.",
		"Perder enseña. ¡Probemos otra vez!",
		"Casi. Mira bien los números de los lados.",
		"Hasta el bosque más grande empezó por una semilla. ¡Otra vez!"
	],
	lugares: {
		bosque: "Todos empiezan aquí. Algunos hasta aprenden algo.",
		cala: "No sale en los mapas buenos. En el tuyo sí, pero mal escrito.",
		pozo: "Los pozos no cantan. Este no lo sabe.",
		nexoO: "Suelo sagrado. Aquí el terreno no toma partido.",
		nexoN: "Silencio y escarcha cerca. Escucha antes de jugar.",
		nexoE: "Entre lava y arena, este rincón sigue en calma. Imítalo.",
		agua: "Este pueblo mira mucho al mar. Espera algo que no vuelve.",
		viento: "Aquí arriba las certezas duran poco. Sujétalas.",
		hielo: "Todo quieto, todo recto. ¿Te tranquiliza o te inquieta?",
		rayo: "No esperes a que escampe. Nunca escampa.",
		fuego: "Huele a gloria recalentada. Cuidado, se pega.",
		tierra: "El desierto no tiene prisa. Tu rival tampoco.",
		arena: "Aquí todo se ve. También lo que preferirías esconder.",
		veneno: "Pisa con cuidado. Aquí las cosas enterradas no descansan.",
		vuelta: "De este camino no quiero hablar. Hoy no.",
		isla: "Este camino no está en ningún mapa mío. Eso no me gusta."
	}
};
