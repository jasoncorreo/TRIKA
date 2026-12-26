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
	regreso: [
		"El mapa no se ha movido. Tú, un poco.",
		"Has vuelto. ¿Qué buscas hoy: ganar o entender?",
		"Elige camino. Yo vigilo; tú decides."
	],
	victoria: [
		"Bien jugado. ¿Sabrías decirme por qué funcionó?",
		"Ganaste. No me mires así, lo estoy anotando.",
		"Te obedecieron. ¿Sabes ya qué vas a pedirles?",
		"Eso no fue suerte. Casi nada de eso fue suerte."
	],
	derrota: [
		"Perdiste. La pregunta útil no es cuánto, sino dónde.",
		"Duele. Bien. Lo que no duele no se revisa.",
		"Tus espíritus siguen contigo. Pregúntate si sabes por qué.",
		"He visto caídas peores. No preguntes cuándo."
	],
	victoriaAprendiz: [
		"¡Ganaste! Mis plumas están muy contentas.",
		"¡Muy bien! Pensaste antes de poner la carta.",
		"¡Lo lograste! ¿Jugamos otra?"
	],
	derrotaAprendiz: [
		"Hoy no salió. Mañana puede salir.",
		"Perder enseña. ¡Probemos otra vez!",
		"Casi. Mira bien los números de los lados."
	],
	lugares: {
		bosque: "Todos empiezan aquí. Algunos hasta aprenden algo.",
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
		isla: "Este camino no está en ningún mapa mío. Eso no me gusta."
	}
};
