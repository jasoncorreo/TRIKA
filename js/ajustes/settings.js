"use strict";

/*Game settings*/
Game.settings = {
	// volume [0, 1]
	"MUSIC": 0.6,
	"SOUND": 0.8,
	"AMBIENT": 0.4,   // sonido de los lugares (js/sonido/ambiente_sonoro.js)
	"VOICES": 0.6,    // gestos de voz de los personajes

	// frame rate
	"FPS": 60,

	// true: Vida y Maná se muestran como orbes con un líquido que baja al gastarse (lleno = lo que había al empezar);
	// false: los números sueltos de antes
	"COUNTER_ORBS": true,

	// tiempo (ms) que se muestra cada habilidad activada en el cuadro "Habilidad" si nadie la cierra con un clic;
	// la partida (IA y jugadores) espera a que se muestren todas
	"ABILITY_TIME": 4000,

	// tiempo (ms) que ocupa cada bono de maná en la cola de la pantalla (texto + partículas hacia el orbe de maná):
	// los bonos pequeños usan el 85 %, los grandes el 115 %; si una jugada da varios salen uno tras otro
	"BONUS_TIME": 600,

	// true: efectos reducidos (accesibilidad y rendimiento): menos partículas, sin rayos, sin destello de pantalla, sin temblor;
	// el texto, los números y el sonido siguen igual. También se enciende en el menú de opciones (Ayudas).
	"REDUCED_FX": false,

	// true: sonidos propios para la cadena de bonos (aprobados por el usuario, 12-nov-2026): capa "shimmer" grave por nivel en lugar de
	// MANA_GAIN acelerado, crujido de rayos (LIGHTNING), tick del contador (COUNTER_TICK_1..3) y remate CHAIN_FINALE (js/sonido/sound.js).
	// false: el comportamiento anterior, reutilizando sonidos existentes (MANA_GAIN, COMBO+SUPER+PLUS) y sin sonido de rayos ni contador.
	"NEW_CHAIN_SOUNDS": true,

	// true: cada bono de maná con su sonido propio (aprobados por el usuario, 12-nov-2026): NEXO, TEMPLANZA, FURIA, EXHUMAR, OFRENDA, PRISMA, AFINIDAD,
	// DOMINIO y HUMILLACIÓN (PLUS, SUPER, ELEMENTAL nivel 3 y COMBO conservan los suyos); mapa en Game.BONUS_SOUND_OWN (js/sonido/sound.js).
	// false: el mapa anterior, donde varios bonos compartían sonido (Game.BONUS_SOUND_SHARED).
	"NEW_BONUS_SOUNDS": true,

	// (11-dic-2026) La opción MUSICA_ALEATORIA se eliminó: la música es por pistas (menú tranquila / partida alternando; js/sonido/sound.js,
	// listas en js/datos/musica.js generado por tools/musica.js). Siempre alterna; sin archivos en sounds/musica/ el juego queda en silencio.

	// ESCALADA DE COMBOS (estilo Candy Crush): cada bono sucesivo de una misma cadena (la jugada y las acciones de su turno:
	// Exhumar...) sube un "nivel de cadena" (1, 2, 3...) y con él el sonido y los efectos. Todo lo que sigue es ajustable.
	"FX": {
		// CURSOR ANIMADO (img/cursor-anim.png, tools/arte/cursor.py --animado): fotogramas por segundo; con 20 fotogramas, 12 fps = ciclo de ~1,7 s.
		// 0 = usar siempre el cursor estático (img/cursor.png); con REDUCED_FX también se usa el estático.
		"CURSOR_FPS": 12,
		// niveles de cadena: más allá de este tope los efectos ya no crecen (el nivel 1 es el primer bono)
		"CHAIN_MAX_LEVEL": 8,
		// CASILLAS NEXO: ahora se distinguen por la propia imagen del tapete (img/board-mat.jpg, baldosas de las esquinas aclaradas con
		// tools/arte/tapete_nexo.py; el original está en img/board-mat-original.jpg). true = además el tinte violeta pintado en el canvas (FX.drawBoardCells).
		"NEXUS_TINT": false,
		// ESQUINA DE INICIO (Engine.ordenLectura, state.esquina): triángulo dorado pequeño en la esquina del tablero desde la que se leen los efectos
		"INDICADOR_LECTURA": true,
		// SONIDO (los bonos reutilizan sus sonidos con otro tono y volumen; la capa shimmer, rayos, contador y remate usan archivos propios si NEW_CHAIN_SOUNDS)
		// (24-nov-2026, tono adulto) la cadena sube poco de tono (antes 1 semitono por nivel hasta 9: sonaba a dibujos animados); la intensidad
		// la dan el volumen y las capas graves
		"PITCH_STEP": 0.4,      // semitonos que sube el tono por nivel (1 semitono = 5,9 % de velocidad de reproducción)
		"PITCH_MAX": 3,         // tope de semitonos (12 = una octava más aguda)
		"VOLUME_STEP": 0.04,    // cuánto sube el volumen por nivel (0,04 = +4 %; el volumen nunca pasa de 1)
		// capas de sonido que se suman a partir de cierto nivel: {from: nivel, key: sonido, pitch: semitonos extra, volume: 0..1, delay: ms}
		"SOUND_LAYERS": [
			{"from": 4, "key": "MANA_GAIN", "pitch": -5, "volume": 0.55, "delay": 40},   // (24-nov-2026) capas más graves: antes +7 y +3
			{"from": 7, "key": "SUPER", "pitch": -4, "volume": 0.5, "delay": 90}
		],
		// IMAGEN (por nivel sobre el 1)
		"PARTICLES_PER_LEVEL": 0.30,   // +30 % de partículas por nivel
		"SIZE_PER_LEVEL": 0.08,        // +8 % de tamaño de partículas
		"SPEED_PER_LEVEL": 0.10,       // +10 % de velocidad
		"SHAKE_PER_LEVEL": 0.12,       // temblor extra (0 a 1,6 en total)
		"TEXT_SCALE_PER_LEVEL": 0.03,  // +3 % de tamaño del texto por nivel (tope +25 %); el tamaño base es el de ¡Línea!
		"SLOT_SPEEDUP": 0.04,          // la cadena se acelera: cada nivel acorta un 4 % lo que dura un bono (hasta un 30 %)
		// niveles en que aparece cada efecto
		"SPARKS_FROM": 2,       // chispas radiales con estela
		"LIGHTNING_FROM": 3,    // rayos entre las cartas y el orbe de maná
		"FLASH_FROM": 4,        // destello de pantalla
		"FLASH_MAX_ALPHA": 0.34,
		"MAX_BOLTS": 14,        // rayos vivos a la vez
		// remate: cadena de al menos FINALE_MIN_CHAIN bonos, o un ¡COMBO! de al menos FINALE_COMBO_MIN (maná)
		"FINALE_MIN_CHAIN": 4,
		"FINALE_COMBO_MIN": 3,
		// rendimiento: partículas de efecto vivas a la vez (las de ambiente de las casillas elementales aparte)
		"MAX_PARTICLES": 420,
		// multiplicador general de partículas y rayos (1 = normal; 0,5 = la mitad)
		"INTENSITY": 1,
		// BONOS RAROS (Game.bonusRarity): celebración propia (preludio que oscurece la pantalla, rayos y brasas)
		"RARE_BONUS_FX": true,
		// FOIL de rareza (11-dic-2026, solo estético): las cartas de rareza 4-7 llevan un brillo sobrio (franja de luz, tinte iridiscente, destello
		// en el marco, brasas doradas en la 7) en la partida y en la vista previa de «Mazos»; con REDUCED_FX queda estático. false = sin foil
		"FOIL": true,
		// ILUSTRACIONES (23-dic-2026): dibujo de la criatura en las cartas; false = solo fondo, marco y números (opción del menú)
		"ILUSTRACIONES": true,
		// FONDOS (25-dic-2026): fondos pintados detrás del tablero y en los menús (js/grafica/ambiente.js); false = el tapete de siempre (opción del menú)
		"FONDOS": true,
		// ESTILO ADULTO (24-nov-2026, pedido del usuario: «tipo hack and slash, menos pastel»): "forja" = los textos de los bonos se dibujan
		// en el canvas en serif metálico con contorno negro sobre una banda de humo, entran de golpe (sin rebote) con un tajo de luz;
		// "imagen" = las imágenes de antes (img/bonus-text.png, estilo FF8 lila)
		"TEXT_STYLE": "forja",
		// (26-nov-2026, tono adulto) partículas, anillos y rayos de los combos en brasa, oro y metal al rojo en vez de colores (false = colores de antes)
		"SOBER_PARTICLES": true,
		// colores de la escalada por nivel de cadena: acero → oro → brasa → fuego → carmesí → blanco al rojo (antes azul, verde, morado...)
		"LEVEL_COLORS": ["190,196,206", "226,196,128", "240,172,70", "246,134,44", "236,92,34", "214,44,36", "236,60,40", "255,232,196"]
	},

	// MAZOS ALEATORIOS (13-nov-2026): true = al empezar cada partida (también al reiniciar con F5) cada jugador recibe un mazo aleatorio
	// distinto del catálogo js/datos/cartas.js (sin repetidas, MAX_DECK_MANA = 300 de maná en total; Engine.randomDeck con la semilla de la
	// partida, repetible con ?seed=N); false = los mazos fijos de js/datos/deck1.js y js/datos/deck2.js. El tamaño y el maná de cada mazo salen en la consola.
	"CLAVE_PRUEBAS": "1983",   // contraseña del apartado Pruebas (Game.Clave, js/interfaz/estadisticas_ui.js): evita entradas sin querer, no es seguridad
	"RANDOM_DECKS": true,
	// CARTAS DE LAS PERSONAS (decisión del usuario, 23-dic-2026): true = en los mazos de una persona (propios, hechos, al azar y en red) solo valen
	// las cartas que ya tienen criatura (Game.cartaDisponible); la IA usa todas. No afecta a Pruebas ni a las escenas de Aprender. false = todas para todos
	"SOLO_CARTAS_CON_CRIATURA": true,
	// además, solo las que ya tienen su ilustración en img/cards (decisión del usuario, 24-dic-2026); false = basta con la criatura
	"SOLO_CARTAS_CON_IMAGEN": true,

	// semilla del azar (barajar, elementos, quién inicia): un número repite exactamente la misma partida
	// (también con ?seed=N en la dirección); undefined = una semilla distinta cada partida
	"SEED": undefined,

	// AYUDAS (se activan y desactivan en el menú de opciones; apagadas por defecto salvo HELP_MANA y HELP_MANA_AVISO; el navegador recuerda la elección)
	// vista previa al pasar el ratón por una casilla (o con el cursor del teclado): qué capturarías,
	// si formas línea, cuánto daño harías y cuánto maná te queda
	"HELP_PREVIEW": false,
	// el coste de las cartas que no puedes pagar (te dejarían en 0 de maná o menos = derrota) se ve en rojo (encendida por defecto desde el 12-dic-2026)
	"HELP_MANA": true,
	// al intentar colocar una de esas cartas sale un recuadro de advertencia: hay que repetir la jugada para hacerla (encendida por defecto)
	"HELP_MANA_AVISO": true,
	// aviso del elemento de la casilla: +1 si la carta es del mismo elemento (afín), −1 si no (no afín)
	"HELP_ELEMENT": false,

	// true: la pantalla tiembla en los golpes y da un zoom breve en la cadena de bonos y la jugada que gana
	// (también en el menú Ayudas: "Temblor de pantalla"; encendido por defecto)
	"SCREEN_SHAKE": true,

	// true: con 5 de vida o menos suena un latido (el del orbe de vida del jugador, o del que tiene menos con dos personas)
	"HEARTBEAT": true,

	// RANDOM, OFFENSIVE, DEFENSIVE, BALANCED, STRATEGIST (Estratega, 27-nov-2026); el rival se elige en el menú (Game.cycleAIStyle)
	"AI_PLAYER": "BALANCED",
	"AI_OPPONENT": "BALANCED",

	// true: la IA juega por el rival (rojo); false: dos personas juegan en el mismo equipo
	// (cada una puede pedir la jugada automática de la IA con F1)
	"OPPONENT_AI": true,

	// pruebas: true permite usar los botones del cementerio (a la mano, sacrificar, desterrar)
	// sin una habilidad que lo permita (activado para probarlos a mano)
	"GRAVEYARD_ACTIONS": true
};

/**
 * Game rules.
 */
Game.rules = {
	"OPEN": false,      // se ve la mano del oponente (las habilidades podrán mostrarla)
	"ELEMENTAL": true   // casillas con elemento: +1 / -1
};

/** Valores de Game.rules al cargar (los de las reglas por defecto), para volver a ellos al cambiar de modo. */
Game.REGLAS_BASE = {OPEN: Game.rules.OPEN, ELEMENTAL: Game.rules.ELEMENTAL};

/** Names of the rules in the menu. */
Game.ruleNames = {
	"OPEN": "Mano del rival visible (OPEN)",
	"ELEMENTAL": "Elementos en el tablero"
};

/**
 * Shows the rules in the options menu (click one to turn it on or off).
 */
Game.updateRuleDisplay = function() {
	var str = "";
	for (var rule in Game.rules) {
		var on = (Game.rules[rule] === true);
		str += "<div class=\"item rule\" onclick=\"Game.toggleRule('" + rule + "')\"><span>" +
			(Game.ruleNames[rule] || rule) + "</span><b class=\"" + (on ? "on" : "off") + "\">" + (on ? "Sí" : "No") + "</b></div>";
	}
	var ai = (Game.settings.OPPONENT_AI !== false);
	str = "<div class=\"item rule\" onclick=\"Game.toggleOpponentAI()\" title=\"Desactívala para jugar dos personas (tecla I)\"><span>Rival controlado por la IA</span><b class=\"" +
		(ai ? "on" : "off") + "\">" + (ai ? "Sí" : "No") + "</b></div>" + str;
	var box = document.getElementById("rules_popup");
	if (box)
		box.innerHTML = str;
};

/** Turns the opponent's AI on or off (two people can play against each other). */
Game.toggleOpponentAI = function() {
	if (Game.modo && Game.modo !== "pruebas") return;   // contra la CPU / dos jugadores: el rival no se cambia en la partida
	Game.settings.OPPONENT_AI = !Game.settings.OPPONENT_AI;
	Game.saveOptions();
	Game.updateRuleDisplay();
	Game.needsRender = true;
};

/** Ayudas del menú: nombre y explicación. */
Game.helpNames = {
	"REDUCED_FX": ["Reducir efectos", "Menos partículas, sin rayos, sin destello de pantalla y sin temblor (accesibilidad y rendimiento); el sonido no cambia"],
	"HELP_PREVIEW": ["Vista previa de la jugada", "Al pasar el ratón por una casilla: capturas, línea, daño, combos y maná que te queda"],
	"HELP_MANA": ["Coste en rojo si no puedes pagar", "Las cartas que te dejarían en 0 de maná o menos (perderías) muestran su coste en rojo"],
	"HELP_MANA_AVISO": ["Advertencia de maná insuficiente", "Al colocar una carta que te dejaría sin maná (perderías) sale una advertencia; repetir la jugada la hace igual"],
	"HELP_ELEMENT": ["Aviso de elemento afín / no afín", "En una casilla con elemento: +1 a los valores si la carta es del mismo elemento, −1 si no"],
	"SCREEN_SHAKE": ["Temblor de pantalla", "La pantalla tiembla en los golpes y da un zoom breve en las cadenas de bonos y en la jugada que gana"],
	"FX.ILUSTRACIONES": ["Ilustraciones de las cartas", "El dibujo de la criatura en cada carta; apagadas, las cartas muestran solo el color, el marco y los números"],
	"FX.FONDOS": ["Fondos pintados", "Un paisaje detrás del tablero y de los menús, que cambia con el lugar y con la partida; apagados, el fondo oscuro de siempre"],
	"FX.FOIL": ["Brillo de rareza (foil)", "Las cartas Rara y Muy rara brillan con un efecto sutil; es solo estético (con «Reducir efectos» queda estático)"]
};

/** Estado de una ayuda: las claves «FX.X» viven en Game.settings.FX (encendidas salvo que valgan false). */
Game.helpGet = function(k) {
	return (k.indexOf("FX.") === 0) ? (Game.settings.FX[k.slice(3)] !== false) : (Game.settings[k] === true);
};

/** Pone una ayuda: las claves «FX.X» viven en Game.settings.FX. */
Game.helpSet = function(k, v) {
	if (k.indexOf("FX.") === 0) Game.settings.FX[k.slice(3)] = !!v; else Game.settings[k] = !!v;
};

/** Recupera las ayudas que el jugador dejó encendidas (si el navegador lo permite). */
Game.loadHelp = function() {
	try {
		var saved = JSON.parse(window.localStorage.getItem("trika.ayudas") || "null");
		if (saved)
			for (var k in Game.helpNames)
				// lo guardado antes de que HELP_MANA viniera encendida (sin «v») no cuenta como una elección del jugador
				if (typeof saved[k] === "boolean" && !(k === "HELP_MANA" && saved.v === undefined))
					Game.helpSet(k, saved[k]);
	} catch (e) { /* sin almacenamiento: valores por defecto */ }
};

/**
 * Opciones de juego y efectos: las mismas filas en el menú de la partida y en el principal (Opciones → Efectos y ayudas).
 * @return {Array.<{texto: string, ayuda: string, on: boolean, js: string, bloqueada: (boolean|undefined), hacer: function()}>} `js` = lo mismo que hacer(), para onclick
 */
Game.filasAyudas = function() {
	var filas = Object.keys(Game.helpNames).map(function(k) {
		return {texto: Game.helpNames[k][0], ayuda: Game.helpNames[k][1], on: Game.helpGet(k), js: "Game.toggleHelp('" + k + "')", hacer: function() { Game.toggleHelp(k); },
			bloqueada: k === "HELP_PREVIEW" && Game.vistaPreviaBloqueada()};   // según el nivel de la CPU (Game.vistaPreviaPermitida, js/interfaz/pista.js): se ve pero no se cambia
	});
	if (Game.Consejos)   // CONSEJOS DE LA GUÍA (17-dic-2026): se guardan aparte (trika.consejos) y valen en todos los modos
		filas.push({texto: "Consejos de " + Game.GUIDE_NAME, ayuda: Game.GUIDE_NAME + " te explica las cosas la primera vez que pasan (Contra la CPU y examen final de Aprender)",
			on: Game.Consejos.activos(), js: "Game.Consejos.alternar()", hacer: function() { Game.Consejos.alternar(); }});
	if (Game.Globos)   // AVENTURA (25-dic-2026): frases del rival durante el duelo
		filas.push({texto: "Frases del rival (Historia)", ayuda: "En la Historia, tu rival comenta la partida de vez en cuando", on: Game.Globos.activos(), js: "Game.Globos.alternar()",
			hacer: function() { Game.Globos.alternar(); }});
	if (Game.Adornos && Game.Adornos.hay())   // ADORNOS (30-dic-2026): lo comprado en la Aventura se ve en todos los modos; apagado, todo como siempre
		filas.push({texto: "Adornos comprados", ayuda: "Tablero, fundas, bordes y Álbum que compraste en la Historia. Se eligen en la Mochila", on: Game.Adornos.activos(), js: "Game.Adornos.alternar()",
			hacer: function() { Game.Adornos.alternar(); }});
	return filas;
};

/** Una fila de opción en el menú de la partida. */
Game.filaMenu = function(f) {
	return "<div class=\"item rule" + (f.bloqueada ? " bloqueada\"" : "\" onclick=\"" + f.js + "\"") + " title=\"" + f.ayuda + "\"><span>" + f.texto + "</span><b class=\"" +
		(f.on && !f.bloqueada ? "on" : "off") + "\">" + (f.bloqueada ? "No disponible en este nivel" : (f.on ? "Sí" : "No")) + "</b></div>";
};

/** Muestra las ayudas en el menú de opciones (clic para encender o apagar). */
Game.updateHelpDisplay = function() {
	var box = document.getElementById("help_popup");
	if (box)
		box.innerHTML = Game.filasAyudas().map(Game.filaMenu).join("");
	if (Game.Titulo && Game.Titulo.rellenarAjustes) Game.Titulo.rellenarAjustes();   // las mismas, en el menú principal
	if (Game.Sound && Game.Sound.actualizarMenu) Game.Sound.actualizarMenu();   // Opciones → Sonido (Música / Efectos)
};

/** ¿La vista previa de la jugada está vetada en este nivel? (Game.vistaPreviaPermitida la define la «Pista»; sin ella, nunca.) */
Game.vistaPreviaBloqueada = function() {
	return !Game.enMenu && typeof Game.vistaPreviaPermitida === "function" && !Game.vistaPreviaPermitida();
};

/** Enciende o apaga una ayuda. */
Game.toggleHelp = function(key) {
	if (key === "HELP_PREVIEW" && Game.vistaPreviaBloqueada())
		return;   // no se cambia lo guardado
	Game.helpSet(key, !Game.helpGet(key));
	try {
		var saved = {v: 2};
		for (var k in Game.helpNames)
			saved[k] = Game.helpGet(k);
		window.localStorage.setItem("trika.ayudas", JSON.stringify(saved));
	} catch (e) { /* sin almacenamiento: solo esta sesión */ }
	if (key === "FX.FONDOS" && Game.Ambiente) Game.Ambiente.aplicar();
	Game.updateHelpDisplay();
	Game.needsRender = true;
};

// ---------------------------------------------------------------- panel «Bonos y combos» (fase 2 de «bonos y combos», 15-dic-2026)

/**
 * Bonos y multiplicadores que se encienden y apagan desde el panel «Bonos y combos» (Game.Viewer kind "bonos"). Cada entrada: id, texto
 * (el de pantalla), grupo ("existentes" | "nuevos" | "multiplicadores" | "victorias"), desc() y valor() (leídos en vivo de las reglas), on / off = valores
 * de Engine.DEFAULT_RULES que se ponen al encenderla / apagarla y, si tiene variantes, `variante` {clave, etiqueta, opciones: [{valor, texto()}]}.
 * El cambio vale al instante y SE GUARDA en este navegador (Game.guardarBonos, clave "trika.bonos"): no se restablece al reiniciar ni al
 * volver a abrir el juego. Las reglas que no son bonos están en Game.RULE_OPTIONS.
 */
Game.BONUS_OPTIONS = (function() {
	var R = function(k) { return Engine.rule(Game, k); };
	var bono = function(id, texto, desc, valor) {
		var on = {}, off = {};
		on["BONUS_" + id] = true; off["BONUS_" + id] = false;
		return {id: id, texto: texto, desc: desc, valor: valor, on: on, off: off};
	};
	var lista = [
		bono("PLUS", "¡PLUS!", function() { return "Cartas retiradas del tablero más allá de " + Game.LINE_LENGTH + " (suma las líneas)"; }, function() { return "+1 por carta"; }),
		bono("SUPER", "¡SUPER!", function() { return "Cartas capturadas más allá de la primera"; }, function() { return "+1 por carta"; }),
		bono("ELEMENTAL", "¡PRISMA! / ¡AFINIDAD! / ¡ELEMENTAL!", function() { return "Línea de cartas todas con elemento: todas distintas / 2 o más iguales / todas iguales (una neutral la anula)"; },
			function() { return "+" + R("BONUS_ELEMENTAL_LEVELS").join(" / +") + " por línea"; }),
		bono("DOMINIO", "¡DOMINIO!", function() { return R("DOMINIO_MODE") === "attack" ? "Captura con un lado de valor impreso X (10)" : "Captura una carta por su lado X (10): la X debilitada por un elemento cae ante un valor mayor"; }, function() { return "+" + R("DOMINIO_VALUE") + " por carta"; }),
		bono("HUMILLACION", "¡HUMILLACIÓN!", function() { return "Captura con un lado de valor impreso 1"; }, function() { return "+" + R("HUMILLACION_VALUE") + " por carta"; }),
		bono("NEXO", "¡NEXO!", function() { return "Colocar en una esquina (casilla Nexo, sin elemento)"; }, function() { return "+" + R("NEXO_VALUE"); }),
		bono("COMBO", "¡COMBO!", function() { return "Por cada tipo de bono de la jugada más allá del primero (los desactivados y el Nexo no cuentan)"; }, function() { return "+1 por tipo"; }),
		bono("FURIA", "¡FURIA!", function() { return "Quien recibe daño gana maná en el golpe (no si queda sin vida)"; },
			function() { return R("FURIA_DAMAGE_PER_MANA") == 1 ? "+1 por punto de daño" : "+1 por cada " + R("FURIA_DAMAGE_PER_MANA") + " de daño"; }),
		bono("EXHUMAR", "¡EXHUMAR!", function() { var n = R("EXHUMAR_PER_TURN"); return "Antes de colocar, sacrificar una o más cartas de tu cementerio (van al Destierro" + (R("EXHUMAR_TRIGGERS") ? "; activan «Al sacrificar»" : "; sin su efecto de sacrificio") + "); " + (R("EXHUMAR_LIFE_COST") ? "cada una cuesta " + R("EXHUMAR_LIFE_COST") + " de vida; " : "") + (n === null || n === undefined ? "sin límite" : n + " por turno"); },
			function() { var v = R("EXHUMAR_VALUE"); return (v === null || v === undefined) ? "su coste" : "+" + v + " por carta"; }),
		bono("TEMPLANZA", "¡BONUS!", function() { return "Al empezar tu turno, si en el anterior no hiciste ninguna acción de maná (no en el primer turno)"; }, function() { return "+" + R("TEMPLANZA_VALUE"); }),
		// ---- nuevos («bonos y combos»; encendidos por defecto desde el 15-dic-2026)
		bono("TRIADA", "¡TRÍADA!", function() { return "Línea cuyas cartas tienen todas el mismo coste de maná"; }, function() { return "+1 con 3 cartas, +2 con 4, por línea"; }),
		bono("VINCULO", "¡VÍNCULO!", function() { return "Colocas una carta elemental junto a cartas tuyas del mismo elemento (por los lados; las neutrales no cuentan)"; },
			function() { var n = R("VINCULO_NIVELES") || []; return "1 vecina +" + n[0] + ", 2 vecinas +" + n[1] + ", 3 o más +" + n[2]; }),
		bono("ASEDIO", "¡ASEDIO!", function() { return "Capturas una carta que queda rodeada por los 4 lados por cartas tuyas" + (R("ASEDIO_BORDES") ? " (el borde del tablero cuenta como lado cerrado)" : " (una carta de borde nunca cuenta)"); },
			function() { return "+" + R("ASEDIO_VALUE") + " por carta"; }),
		bono("RACHA", "¡RACHA!", function() { return "Formas una línea en turnos tuyos seguidos; se rompe el primer turno que no formas ninguna"; }, function() { return "+1 el 2.º turno seguido, +2 el 3.º... hasta +" + R("RACHA_MAX"); }),
		bono("UMBRAL", "¡UMBRAL!", function() { return "Al exhumar con " + R("UMBRAL_MIN") + " o más cartas en tu cementerio (se cuenta antes de exhumar)"; }, function() { return "+" + R("UMBRAL_VALUE") + " sobre el maná de Exhumar"; }),
		bono("RETORNO", "¡RETORNO!", function() { return "Solo quien ganó la subasta de cartas: si forma la primera línea de la partida (antes que el rival), recupera cartas que desterró al pujar, en el orden en que las marcó"; },
			function() { return "1 carta con una línea de 3, 2 con una de 4, 3 con una de 5…"; }),
		// ---- multiplicadores (valen sobre el maná de los bonos de la jugada; se suman entre sí)
		bono("RESILIENCIA", "¡RESILIENCIA! ×2", function() {
				return R("RESILIENCIA_MODO") === "relativo" ? "Si vas " + R("RESILIENCIA_DIFERENCIA") + " o más de vida por debajo del rival, los bonos de la jugada se multiplican" :
					"Con " + R("RESILIENCIA_VIDA") + " de vida o menos, los bonos de la jugada se multiplican";
			}, function() { return "maná de los bonos de la jugada"; }),
		bono("VENTAJA", "¡VENTAJA! ×2", function() { return "Solo quien inicia la partida: en la jugada de su primera línea los bonos se multiplican (una línea de más de 3 cartas, con ¡PLUS!, ya da maná)"; },
			function() { return "maná de los bonos de esa jugada"; }),
		bono("ULTRA", "¡ULTRA! ×2", function() { return "Una jugada con " + R("ULTRA_TIPOS") + " o más tipos distintos de bono (no cuentan Nexo ni Combo): los bonos de la jugada se multiplican"; }, function() { return "maná de los bonos de la jugada"; }),
		// ---- victorias alternativas (16-dic-2026): terminan la partida sin quitar vida; cada una con su interruptor (no son bonos de maná)
		{id: "VICTORIA_NEXOS", texto: "¡CONQUISTA DE NEXOS!", desc: function() { return "Ganas al terminar tu jugada si tienes cartas de tu color en las " + Engine.nexusCells(Game).length + " casillas Nexo (las esquinas); cuenta el dueño actual de cada carta" + (Game.NEXOS_VIDA_CIERRE > 0 ? ". Solo mientras los dos tengan más de " + Game.NEXOS_VIDA_CIERRE + " de vida" : ""); },
			valor: function() { return "Victoria inmediata"; }, on: {VICTORIA_NEXOS: true}, off: {VICTORIA_NEXOS: false}},
		{id: "VICTORIA_TRIADA", texto: "¡TRÍADA PERFECTA!", desc: function() { return "Cada línea que formas enciende el marcador de su dirección (─ horizontal, │ vertical, ╱ diagonal); si el rival forma una línea se te apagan los tres. Con los tres encendidos al terminar tu jugada, ganas"; },
			valor: function() { return "Victoria inmediata"; }, on: {VICTORIA_TRIADA: true}, off: {VICTORIA_TRIADA: false}}
	];
	var nuevos = {TRIADA: 1, VINCULO: 1, ASEDIO: 1, RACHA: 1, UMBRAL: 1, RETORNO: 1}, mults = {RESILIENCIA: 1, VENTAJA: 1, ULTRA: 1}, porId = {};
	for (var i = 0; i < lista.length; i++) {
		lista[i].grupo = mults[lista[i].id] ? "multiplicadores" : (nuevos[lista[i].id] ? "nuevos" : (/^VICTORIA_/.test(lista[i].id) ? "victorias" : "existentes"));
		porId[lista[i].id] = lista[i];
	}
	var v = function(valor, texto) { return {valor: valor, texto: texto}; };
	porId.RESILIENCIA.variante = {clave: "RESILIENCIA_MODO", etiqueta: "Modo", opciones: [
		v("absoluto", function() { return "Con " + R("RESILIENCIA_VIDA") + " de vida o menos"; }),
		v("relativo", function() { return R("RESILIENCIA_DIFERENCIA") + " o más de vida por debajo"; })]};
	porId.ASEDIO.variante = {clave: "ASEDIO_BORDES", etiqueta: "El borde cuenta", opciones: [v(true, function() { return "Sí"; }), v(false, function() { return "No"; })]};
	return lista;
})();

/**
 * Reglas de maná y de partida que no son bonos, para el modo de pruebas (submenú «Reglas de prueba», Game.Viewer kind "ruleOptions").
 * Cada entrada: id, texto (el de pantalla), desc() y valor() (leídos en vivo de las reglas), on = valores que se ponen al encenderla y
 * off = al apagarla (claves de Engine.DEFAULT_RULES, que el motor lee en vivo de Game). Las que están apagadas en Engine.DEFAULT_RULES
 * salen en el apartado EXPERIMENTAL (deshabilitadas por razones especiales). Cambian la partida en curso al momento; se guardan con las
 * opciones del modo de pruebas (Game.saveOptions). Los bonos viven en Game.BONUS_OPTIONS.
 */
Game.RULE_OPTIONS = (function() {
	return [
		{id: "SUBASTA", texto: "Subasta de inicio", desc: function() { return Engine.auctionMode(Game) === "cartas" ?
				"Tras ver la mano, cada jugador ofrece en secreto cartas de su mano por iniciar (solo se revela cuántas): empieza quien ofrece más y las destierra sin maná; el otro las recupera; empate = sorteo (se aplica al reiniciar, F5)" :
				"Antes de empezar cada jugador ofrece en secreto maná por iniciar: empieza quien ofrece más y lo paga; empate = sorteo (se aplica al reiniciar, F5)"; },
			valor: function() { return Engine.auctionMode(Game) === "cartas" ? "0 a " + Engine.auctionMaxCards(Game) + " cartas" : "0 a " + Engine.auctionMaxBid(Game) + " de maná"; }, on: {START_AUCTION: true}, off: {START_AUCTION: false}},
		{id: "SUBASTA_MANA", texto: "Subasta con maná", desc: function() { return "La subasta de inicio se hace con maná en lugar de cartas: empieza quien ofrece más maná y lo paga (se aplica al reiniciar, F5)"; },
			valor: function() { return "0 a " + Engine.auctionMaxBid(Game) + " de maná"; }, on: {AUCTION_MODE: "mana"}, off: {AUCTION_MODE: "cartas"}},
		{id: "ORIENTACION", texto: "Orientación por dueño", desc: function() { return "Como en el juego físico: cada carta toma la orientación de quien la coloca: las del jugador 2 (rojo) quedan giradas 180° y su valor de arriba apunta siempre al rival; al capturarla conserva su orientación"; },
			valor: function() { return "0° / 180°"; }, on: {ORIENTACION_POR_DUENO: true}, off: {ORIENTACION_POR_DUENO: false}},
		{id: "ESQUINA", texto: "Esquina de inicio al azar", desc: function() { return "Cada partida sortea una esquina del tablero (triángulo dorado): los efectos se resuelven desde ella como se lee un libro. Apagada: desde los ojos de quien juega (se aplica al reiniciar, F5)"; },
			valor: function() { return "1 de 4 esquinas"; }, on: {ESQUINA_INICIO: true}, off: {ESQUINA_INICIO: false}},
		{id: "SOLO", texto: "Protección de la primera carta", desc: function() { return "La primera carta de la partida bloquea las casillas de sus lados (arriba, derecha, abajo, izquierda) para el rival durante su primer turno: no puede colocar ahí ni voltearla (escudo azul)"; },
			valor: function() { return "hasta 4 casillas, 1 turno del rival"; }, on: {SOLO_PROTECTION: true}, off: {SOLO_PROTECTION: false}},
		{id: "SOLO_TODAS", texto: "Protección en solitario (toda la partida)", desc: function() { return "Como la de la primera carta, pero para cualquier carta colocada sin cartas a sus lados durante toda la partida"; },
			valor: function() { return "hasta 4 casillas, 1 turno del rival"; }, on: {SOLO_PROTECTION: true, SOLO_PROTECTION_FIRST_ONLY: false}, off: {SOLO_PROTECTION_FIRST_ONLY: true}},
		{id: "REZAGADO", texto: "Rezagado", desc: function() { return "Al empezar tu turno, si vas 4 o más de vida por detrás"; }, valor: function() { return "+1 de maná"; },
			on: {TRAILING_MANA_LEAD: 4, TRAILING_MANA: 1}, off: {TRAILING_MANA_LEAD: 0}},
		{id: "ULTIMO_ALIENTO", texto: "Último aliento con sacrificio", desc: function() { return "Con 6 de vida o menos, sacrificar de la mano da el triple"; }, valor: function() { return "coste ×3"; },
			on: {LOW_LIFE_SACRIFICE_LIFE: 7, LOW_LIFE_SACRIFICE_MULTIPLIER: 3}, off: {LOW_LIFE_SACRIFICE_LIFE: 0}},
		{id: "EXHUMAR_DOBLE", texto: "Exhumar doble", desc: function() { return "Con menos de 10 de vida puedes Exhumar 2 veces por turno (solo tiene efecto si Exhumar tiene un límite por turno; hoy no lo tiene)"; }, valor: function() { return "2 por turno"; },
			on: {LOW_LIFE_EXHUME_LIFE: 10, LOW_LIFE_EXHUME_PER_TURN: 2}, off: {LOW_LIFE_EXHUME_LIFE: 0}},
		{id: "PENALIZA_LIDER", texto: "Penalizaciones al líder", desc: function() { return "Si vas ganando por 6 o más de vida: sin ¡BONUS! ni maná de ¡COMBO!"; }, valor: function() { return "−¡BONUS! −¡COMBO!"; },
			on: {LEADER_NO_TEMPLANZA_LEAD: 6, LEADER_NO_COMBO_LEAD: 6}, off: {LEADER_NO_TEMPLANZA_LEAD: 0, LEADER_NO_COMBO_LEAD: 0}},
		{id: "MAZO_CORTO", texto: "Mazos de pocas cartas", desc: function() { return "Baja el mínimo de cartas de un mazo legal de " + Engine.DEFAULT_RULES.MIN_DECK_CARDS + " a 8 (la mano inicial más el primer robo), para probar con mazos pequeños (se aplica al reiniciar, F5)"; },
			valor: function() { return "mínimo " + Engine.rule(Game, "MIN_DECK_CARDS") + " cartas"; }, on: {MIN_DECK_CARDS: 8}, off: {MIN_DECK_CARDS: Engine.DEFAULT_RULES.MIN_DECK_CARDS}},
		{id: "TOPE_MANO", texto: "Tope de mano de 14 cartas", desc: function() { return "Vuelve el límite anterior: con 14 cartas en la mano no se roba (y ¡RETORNO!, la carta extra y mover cartas a la mano no pasan de 14); por defecto la mano no tiene límite"; },
			valor: function() { return "máximo 14 cartas"; }, on: {MAX_HAND: 14}, off: {MAX_HAND: Engine.DEFAULT_RULES.MAX_HAND}}
	];
})();

/** Si una opción de Game.RULE_OPTIONS está encendida con estas reglas (por defecto, las de Game): todos sus valores «on» puestos. */
Game.ruleOptionOn = function(opt, rules) {
	for (var k in opt.on)
		if (Engine.rule(rules || Game, k) !== opt.on[k]) return false;
	return true;
};

/** EXPERIMENTAL: la opción está apagada en las reglas por defecto (Engine.DEFAULT_RULES). */
Game.ruleOptionExperimental = function(opt) {
	return !Game.ruleOptionOn(opt, Engine.DEFAULT_RULES);
};

/** Enciende o apaga una opción del submenú (se aplica al momento a la partida en curso). */
Game.toggleRuleOption = function(id) {
	for (var i = 0; i < Game.RULE_OPTIONS.length; i++) {
		var opt = Game.RULE_OPTIONS[i];
		if (opt.id !== id) continue;
		var vals = Game.ruleOptionOn(opt) ? opt.off : opt.on;
		for (var k in vals) Game[k] = vals[k];
	}
	Game.saveOptions();
	Game.needsRender = true;
};

/** Vuelve todas las opciones del submenú a sus valores por defecto (Engine.DEFAULT_RULES). */
Game.resetRuleOptions = function() {
	for (var i = 0; i < Game.RULE_OPTIONS.length; i++) {
		var opt = Game.RULE_OPTIONS[i], keys = {};
		for (var k in opt.on) keys[k] = true;
		for (var k2 in opt.off) keys[k2] = true;
		for (var key in keys) Game[key] = Engine.DEFAULT_RULES[key];
	}
	Game.saveOptions();
	Game.needsRender = true;
};

/**
 * BONOS GUARDADOS (15-dic-2026, exigencia del usuario: lo que se enciende o apaga en «Bonos y combos» queda así, en TODOS los modos, entre
 * partidas y al reabrir el navegador). localStorage "trika.bonos" = {v: 1, reglas: {solo lo que difiere de Engine.DEFAULT_RULES}}.
 * Game.aplicarModo los aplica en todos los modos salvo el tutorial (siempre reglas por defecto). En red valen los del anfitrión: durante la
 * partida el panel es de solo lectura (Game.bonosSoloLectura) y las reglas que recibe el invitado NUNCA se guardan (Game.bonosAjenos).
 */
Game.BONOS_KEY = "trika.bonos";
Game.bonosAjenos = false;   // true = las reglas de bonos en uso son las del anfitrión (invitado en red): no son del jugador y no se guardan

/** Claves de reglas que controla el panel (on, off y variantes). */
Game.bonoClaves = function() {
	var claves = [], vistas = {}, i, k, add = function(c) { if (!vistas[c]) { vistas[c] = true; claves.push(c); } };
	for (i = 0; i < Game.BONUS_OPTIONS.length; i++) {
		var o = Game.BONUS_OPTIONS[i];
		for (k in o.on) add(k);
		for (k in o.off) add(k);
		if (o.variante) add(o.variante.clave);
	}
	return claves;
};

/** La clave de regla es de un bono del panel. */
Game.esClaveBono = function(k) { return Game.bonoClaves().indexOf(k) >= 0; };

Game.bonoPorId = function(id) {
	for (var i = 0; i < Game.BONUS_OPTIONS.length; i++) if (Game.BONUS_OPTIONS[i].id === id) return Game.BONUS_OPTIONS[i];
	return null;
};

/** Valor de la variante de un bono con las reglas en uso. */
Game.bonoVariante = function(opt) { return opt.variante ? Engine.rule(Game, opt.variante.clave) : undefined; };

/** Deja solo las reglas válidas de un guardado: clave conocida del panel y valor del tipo o de la lista permitidos; lo demás se ignora. */
Game.validarBonos = function(reglas) {
	var out = {}, permitidos = {}, i, k;
	if (!reglas || typeof reglas !== "object" || reglas instanceof Array) return out;
	for (i = 0; i < Game.BONUS_OPTIONS.length; i++) {
		var o = Game.BONUS_OPTIONS[i];
		for (k in o.on) permitidos[k] = [o.on[k]];
		for (k in o.off) permitidos[k] = (permitidos[k] || []).concat([o.off[k]]);
		if (o.variante) permitidos[o.variante.clave] = o.variante.opciones.map(function(x) { return x.valor; });
	}
	for (k in reglas)
		if (Object.prototype.hasOwnProperty.call(reglas, k) && Object.prototype.hasOwnProperty.call(permitidos, k) && permitidos[k].indexOf(reglas[k]) >= 0)
			out[k] = reglas[k];
	return out;
};

/**
 * Por qué el panel es de solo lectura ("tutorial" | "invitado" | "anfitrion" | "testeador") o "" si se puede cambiar. Solo se cambia en el
 * apartado Pruebas, que pide contraseña (decisión del usuario, 15-dic-2026): su menú (Game.Clave.abierta) o una partida de pruebas.
 */
Game.bonosSoloLectura = function() {
	var enPruebas = !!(Game.enMenu && Game.Clave && Game.Clave.abierta);
	if (Game.modo === "tutorial" && !enPruebas) return "tutorial";
	var s = Game.Red && Game.Red.sesion;
	if (Game.modo === "red" && s) {
		if (!s.anfitrion) {
			if (Game.bonosAjenos || /^(inicial|esperando|conectando|jugando|pausada)$/.test(s.estado)) return "invitado";
		} else if (/^(inicial|esperando|conectando|jugando|pausada)$/.test(s.estado))
			return "anfitrion";
	}
	if (Game.bonosAjenos && !s) Game.recuperarBonosPropios();   // la sala se cerró: las reglas del anfitrión ya no valen
	return enPruebas || Game.modo === "pruebas" ? "" : "testeador";
};

/** Lee lo guardado (validado). Sin "trika.bonos" toma los bonos de "trika.opciones" (migración, una sola vez) y los guarda en la clave nueva. */
Game.leerBonosGuardados = function() {
	try {
		var raw = window.localStorage.getItem(Game.BONOS_KEY);
		if (raw !== null && raw !== undefined) {
			var d;
			try { d = JSON.parse(raw); } catch (e0) { d = null; }
			return (d && d.v === 1) ? Game.validarBonos(d.reglas) : {};
		}
		var g = JSON.parse(window.localStorage.getItem(Game.OPTIONS_KEY) || "null");
		if (!g || typeof g !== "object") return {};
		var viejas = {}, k;
		for (k in (g.reglas || {})) if (!(k === "BONUS_ULTRA" && g.v !== 2)) viejas[k] = g.reglas[k];   // el ULTRA antiguo (línea de borde a borde) no vale
		var reglas = Game.validarBonos(viejas), hay = false;
		for (k in reglas) { hay = true; break; }
		if (hay) window.localStorage.setItem(Game.BONOS_KEY, JSON.stringify({v: 1, reglas: reglas}));
		return reglas;
	} catch (e) { return {}; }   // sin almacenamiento o datos dañados: valores por defecto
};

/** Aplica los bonos guardados (los que no están guardados vuelven a su valor por defecto). */
Game.cargarBonos = function() {
	var claves = Game.bonoClaves(), guardado = Game.leerBonosGuardados();
	for (var i = 0; i < claves.length; i++) {
		var k = claves[i];
		try { Game[k] = Object.prototype.hasOwnProperty.call(guardado, k) ? guardado[k] : Engine.DEFAULT_RULES[k]; } catch (e) { /* solo lectura */ }
	}
	Game.needsRender = true;
	return guardado;
};

/** Vuelve a los bonos propios del jugador (tras una partida en red como invitado). */
Game.recuperarBonosPropios = function() {
	Game.bonosAjenos = false;
	Game.cargarBonos();
};

/** Guarda en este navegador los bonos que difieren de los de por defecto. false si el panel es de solo lectura. */
Game.guardarBonos = function() {
	if (Game.bonosSoloLectura()) return false;
	var reglas = {}, claves = Game.bonoClaves();
	for (var i = 0; i < claves.length; i++) {
		var k = claves[i];
		if (JSON.stringify(Engine.rule(Game, k)) !== JSON.stringify(Engine.DEFAULT_RULES[k])) reglas[k] = Game[k];
	}
	try { window.localStorage.setItem(Game.BONOS_KEY, JSON.stringify({v: 1, reglas: reglas})); } catch (e) { /* sin almacenamiento: solo esta sesión */ }
	return true;
};

/** Enciende o apaga un bono (al instante) y lo guarda. false si no existe o el panel es de solo lectura. */
Game.alternarBono = function(id) {
	var opt = Game.bonoPorId(id);
	if (!opt || Game.bonosSoloLectura()) return false;
	Game.quitarReglasDeNivel();   // se cambian y se guardan los de la persona, nunca los de un nivel
	var vals = Game.ruleOptionOn(opt) ? opt.off : opt.on;
	for (var k in vals) Game[k] = vals[k];
	Game.guardarBonos();
	Game.needsRender = true;
	return true;
};

/** Elige la variante de un bono (p. ej. RESILIENCIA_MODO) y la guarda. false si no existe, el valor no vale o es de solo lectura. */
Game.fijarVariante = function(id, valor) {
	var opt = Game.bonoPorId(id);
	if (!opt || !opt.variante || Game.bonosSoloLectura()) return false;
	var ok = opt.variante.opciones.some(function(x) { return x.valor === valor; });
	if (!ok) return false;
	Game.quitarReglasDeNivel();
	Game[opt.variante.clave] = valor;
	Game.guardarBonos();
	Game.needsRender = true;
	return true;
};

/** «Restablecer valores por defecto»: todos los bonos y variantes vuelven a Engine.DEFAULT_RULES y se guarda. */
Game.restablecerBonos = function() {
	if (Game.bonosSoloLectura()) return false;
	Game.quitarReglasDeNivel();
	var claves = Game.bonoClaves();
	for (var i = 0; i < claves.length; i++) Game[claves[i]] = Engine.DEFAULT_RULES[claves[i]];
	Game.guardarBonos();
	Game.needsRender = true;
	return true;
};

/**
 * OPCIONES GUARDADAS (23-nov-2026, pedido del usuario): las reglas del submenú que difieren de las de por defecto, las reglas del menú
 * (Game.rules: OPEN, ELEMENTAL) y si el rival es la IA se guardan en este navegador (localStorage "trika.opciones") y se recuperan al
 * volver a abrir el juego. Solo se guarda lo cambiado: un valor por defecto nuevo del juego se aplica a lo que no se tocó.
 */
Game.OPTIONS_KEY = "trika.opciones";
Game.saveOptions = function() {
	if (Game.modo && Game.modo !== "pruebas") {   // fuera del modo de pruebas no se tocan las opciones de pruebas: solo se recuerda el estilo de la IA
		try {
			if (Game.modo === "cpu") Game.guardarNivel(Game.settings.AI_OPPONENT);   // contra la CPU se recuerda el NIVEL
			else window.localStorage.setItem(Game.STYLE_KEY, Game.settings.AI_OPPONENT);
		} catch (e) { /* sin almacenamiento */ }
		return;
	}
	try {
		var reglas = {};
		for (var i = 0; i < Game.RULE_OPTIONS.length; i++) {
			var opt = Game.RULE_OPTIONS[i], k;
			for (k in opt.on) if (Engine.rule(Game, k) !== Engine.DEFAULT_RULES[k]) reglas[k] = Game[k];
			for (k in opt.off) if (Engine.rule(Game, k) !== Engine.DEFAULT_RULES[k]) reglas[k] = Game[k];
		}
		window.localStorage.setItem(Game.OPTIONS_KEY, JSON.stringify({v: 2, reglas: reglas, rules: Game.rules, opponentAI: Game.settings.OPPONENT_AI, aiOpponent: Game.settings.AI_OPPONENT}));
	} catch (e) { /* sin almacenamiento: solo esta sesión */ }
};
Game.loadOptions = function() {
	try {
		var g = JSON.parse(window.localStorage.getItem(Game.OPTIONS_KEY) || "null");
		if (!g) return;
		// v:2 (fase 1 de «bonos y combos»): BONUS_ULTRA cambió de significado, así que el de un guardado sin versión se ignora; las reglas
		// eliminadas (BONUS_MATAGIGANTES, ULTRA_VALUE...) ya no están en DEFAULT_RULES y se saltan solas
		// los bonos (Game.BONUS_OPTIONS) ya no se guardan aquí sino en "trika.bonos" (Game.cargarBonos, que migra los de este guardado)
		for (var k in (g.reglas || {})) if (Object.prototype.hasOwnProperty.call(Engine.DEFAULT_RULES, k) && !Game.esClaveBono(k)) Game[k] = g.reglas[k];
		for (var r in (g.rules || {})) if (typeof Game.rules[r] === "boolean" && typeof g.rules[r] === "boolean") Game.rules[r] = g.rules[r];
		if (typeof g.opponentAI === "boolean") Game.settings.OPPONENT_AI = g.opponentAI;
		if (typeof g.aiOpponent === "string" && Game.esIAValida(g.aiOpponent)) Game.settings.AI_OPPONENT = g.aiOpponent;
	} catch (e) { /* sin almacenamiento o datos dañados: valores por defecto */ }
};

/**
 * MODOS DE JUEGO (fase C): "cpu" (contra la CPU), "local" (dos jugadores en la misma PC), "pruebas" (el modo de pruebas de siempre:
 * opciones guardadas, reglas EXPERIMENTAL, mover cartas, carta extra, IA sí/no), "tutorial" y "red" (fase D: 1 contra 1 por red, js/red/; las reglas son las del anfitrión).
 * Fuera de "pruebas": reglas por defecto (Engine.DEFAULT_RULES) sin las opciones guardadas y sin las herramientas de pruebas.
 */
Game.MODOS = ["cpu", "local", "pruebas", "tutorial", "red"];
Game.MODO_KEY = "trika.modo";
Game.STYLE_KEY = "trika.estiloIA";
Game.modo = undefined;
/** Whether or not the game is in the testing mode (the only one with the testing tools). */
Game.esPruebas = function() { return Game.modo === "pruebas"; };

/** Vista previa de la jugada (HELP_PREVIEW): contra la CPU solo hasta el nivel Aprendiz; Guardián, Hechicero y Leyenda no tienen asistencia. No toca lo guardado. */
Game.vistaPreviaPermitida = function() { return !(Game.modo === "cpu" && !Game.nivelConAyudas(Game.settings.AI_OPPONENT)); };

/** Aplica un modo: reglas, rival, herramientas de pruebas visibles u ocultas. No crea la partida (lo hace Game.elegirModo / main.js). */
Game.aplicarModo = function(modo) {
	if (Game.MODOS.indexOf(modo) < 0)
		return false;
	if (modo !== "red" && Game.Red && Game.Red.sesion) Game.Red.cerrar();   // al salir del juego en red se cierra la sala
	Game.vistaInvertida = false;   // solo el invitado de una partida en red ve el tablero girado (lo fija main.js al empezar)
	if (modo !== "cpu" && Game.Aventura) Game.Aventura.salir();
	if (modo !== "tutorial" && Game.Tutorial && Game.Tutorial.cerrar) Game.Tutorial.cerrar();   // Aprender: oculta el recuadro de guía
	Game.modo = modo;
	try { window.localStorage.setItem(Game.MODO_KEY, modo); } catch (e) { /* sin almacenamiento */ }
	Game.quitarReglasDeNivel();
	var d = Engine.DEFAULT_RULES, k;
	for (k in d) { try { Game[k] = d[k]; } catch (e2) { /* propiedad de solo lectura (ELEMENTAL) */ } }
	Game.rules.OPEN = Game.REGLAS_BASE.OPEN;
	Game.rules.ELEMENTAL = Game.REGLAS_BASE.ELEMENTAL;
	Game.settings.OPPONENT_AI = (modo !== "local" && modo !== "red");   // en red el rival es una persona (sin IA)
	Game.settings.GRAVEYARD_ACTIONS = (modo === "pruebas");
	if (modo === "pruebas") {
		Game.loadOptions();
	} else if (modo === "cpu") {
		Game.settings.AI_OPPONENT = Game.nivelGuardado();   // contra la CPU: el nivel guardado (trika.nivelIA; por defecto, el primero)
		if (Game.Progreso && !Game.Progreso.desbloqueado(Game.settings.AI_OPPONENT, Game.Progreso.leer(), Game.Progreso.todo()))
			Game.settings.AI_OPPONENT = Game.NIVEL_INICIAL;   // PROGRESIÓN: un nivel aún cerrado (p. ej. tras borrar el progreso) no se juega
		if (Game.Aventura && Game.Aventura.actual) Game.settings.AI_OPPONENT = Game.Aventura.nivel();   // AVENTURA: el del rival, sin tocar el guardado
	} else {
		try {
			var estilo = window.localStorage.getItem(Game.STYLE_KEY);
			if (estilo && Game.AI_STYLE_NAMES[estilo]) Game.settings.AI_OPPONENT = estilo;
		} catch (e3) { /* sin almacenamiento */ }
	}
	// BONOS GUARDADOS (trika.bonos): se aplican en todos los modos salvo el tutorial (siempre reglas por defecto). En red, el invitado recibirá
	// los del anfitrión (Game.Red.aplicarConfig) encima de estos, sin guardarlos.
	Game.bonosAjenos = false;
	if (modo !== "tutorial") Game.cargarBonos();
	if (modo === "cpu") Game.ponerReglasDeNivel(Game.settings.AI_OPPONENT);   // Novato juega sin elementos
	var body = (typeof document !== "undefined") ? document.body : undefined;
	if (body) {
		var c = String(body.className || "").replace(/\bsin-pruebas\b/g, "").replace(/\s+/g, " ").replace(/^ | $/g, "");
		body.className = (modo === "pruebas") ? c : (c ? c + " sin-pruebas" : "sin-pruebas");
	}
	var teclas = (typeof document !== "undefined") && document.getElementById("keys-text");
	if (teclas)
		teclas.textContent = (modo === "pruebas") ?
			"Flechas: mover · Z / Enter: elegir · X: deshacer · D: sacrificar · C: carta extra · F1: asistencia IA · F5: reiniciar · I: IA del rival sí/no · M: silencio · O: este menú · Esc: cerrar · Arrastra una carta a Sacrificios, Destierro o al tablero" :
			(modo === "tutorial" ? "Flechas: mover · Z / Enter: elegir · X: deshacer · D: sacrificar · F5: reintentar la escena · M: silencio · O: este menú · Esc: cerrar · Arrastra una carta a Sacrificios o al tablero" :
				"Flechas: mover · Z / Enter: elegir · X: deshacer · D: sacrificar · M: silencio · O: este menú · Esc: cerrar · Arrastra una carta a Sacrificios o al tablero");
	Game.updateHelpDisplay();
	Game.updateRuleDisplay();
	Game.updateAIStyleDisplay();
	Game.needsRender = true;
	return true;
};

/*Toggles a rule*/
Game.toggleRule = function(rule) {
	Game.rules[rule] = !Game.rules[rule];
	Game.saveOptions();
	Game.updateRuleDisplay();
	Game.needsRender = true;
};

// ---------------------------------------------------------------- bonos de maná (textos, intensidad y colores)

/** Textos de los bonos de maná que se muestran en pantalla (clave = campo `tipo` del evento "bonus" del motor). */
Game.BONUS_TEXT = {
	PLUS: "¡PLUS!",
	SUPER: "¡SUPER!",
	COMBO: "¡COMBO!",
	ULTRA: "¡ULTRA!",   // multiplicador (no es un bono de la lista): texto, color y sonido para la fase 2
	ELEMENTAL: "¡ELEMENTAL!",   // por defecto; según el nivel se usa Game.BONUS_ELEMENTAL_TEXT
	DOMINIO: "¡DOMINIO!",
	HUMILLACION: "¡HUMILLACIÓN!",
	NEXO: "¡NEXO!",
	FURIA: "¡FURIA!",
	EXHUMAR: "¡EXHUMAR!",
	OFRENDA: "¡OFRENDA!",
	TEMPLANZA: "¡BONUS!",   // nombre en pantalla; el identificador interno sigue siendo TEMPLANZA
	// fase 2 de «bonos y combos» (15-dic-2026): sin fila en img/bonus-text.png (no se pudo regenerar); el estilo «forja» los dibuja en canvas y
	// con TEXT_STYLE "imagen" cae al texto con tipografía (js/grafica/fx.js)
	TRIADA: "¡TRÍADA!", PRIMER_GOLPE: "¡PRIMER GOLPE!", VINCULO: "¡VÍNCULO!",
	ASEDIO: "¡ASEDIO!", RACHA: "¡RACHA!", UMBRAL: "¡UMBRAL!", RESILIENCIA: "¡RESILIENCIA!",   // RESILIENCIA, VENTAJA y ULTRA son multiplicadores
	RETORNO: "¡RETORNO!",   // 17-dic-2026: devuelve cartas de la subasta (no da maná)
	VENTAJA: "¡VENTAJA!"   // 17-dic-2026: sustituye a ¡PRIMER GOLPE! (que se conserva como palanca)
};

/** Texto del bono ELEMENTAL según su nivel (campo `nivel` del evento): 1 todas distintas, 2 al menos dos iguales, 3 todas iguales. */
Game.BONUS_ELEMENTAL_TEXT = [undefined, "¡PRISMA!", "¡AFINIDAD!", "¡ELEMENTAL!"];

/** Intensidad visual: 1 pequeño (discreto), 2 medio, 3 grande (más partículas, texto mayor y temblor). ELEMENTAL: nivel 3 = 3, los demás 2. */
Game.BONUS_TIER = {
	NEXO: 1, TEMPLANZA: 1, FURIA: 1, EXHUMAR: 1, OFRENDA: 1,
	SUPER: 2, PLUS: 2, DOMINIO: 2, ELEMENTAL: 2,
	ULTRA: 3, COMBO: 3, HUMILLACION: 3,
	TRIADA: 2, PRIMER_GOLPE: 2, VINCULO: 2, ASEDIO: 2, RACHA: 2, UMBRAL: 1, RETORNO: 3, RESILIENCIA: 3, VENTAJA: 3
};

/** Color (R,G,B) del texto y de las partículas de cada bono; ELEMENTAL usa el color del elemento dominante si lo encuentra. */
Game.BONUS_COLOR = {
	// 24-nov-2026 (tono adulto): acero, oro, brasa y carmesí en lugar de rosas, lilas y verdes pastel
	PLUS: "242,140,52", SUPER: "226,186,104", COMBO: "255,112,46", ULTRA: "236,70,40", ELEMENTAL: "214,220,232",
	DOMINIO: "232,184,72", HUMILLACION: "200,32,40", NEXO: "150,168,190",
	FURIA: "210,44,34", EXHUMAR: "150,168,120", OFRENDA: "196,150,90", TEMPLANZA: "140,176,180",
	// bonos de la fase 2 (15-dic-2026): cobre, rojo de brasa, jade apagado, bronce, oro vivo, ceniza violácea, carmesí rosado
	TRIADA: "206,120,60", PRIMER_GOLPE: "222,72,48", VINCULO: "96,170,150",
	ASEDIO: "170,120,84", RACHA: "255,196,64", UMBRAL: "150,120,170", RESILIENCIA: "214,96,96",
	RETORNO: "150,190,235",   // azul acero: lo que vuelve del Destierro
	VENTAJA: "222,72,48"   // el rojo de brasa que era de ¡PRIMER GOLPE!
};

/**
 * Imágenes de los textos de los bonos (las genera tools/arte/textos_bonos.py leyendo este mismo archivo: orden, textos y colores).
 *  - texto: una hoja de `textFrame` px por texto, apilados en el orden de `textOrder` (clave = tipo del bono; PRISMA, AFINIDAD y
 *    ELEMENTAL son los tres niveles de ELEMENTAL; MANA es la palabra "MANÁ" que acompaña a los números).
 *  - números: una hoja de `numCell` px por símbolo (`numGlyphs`, en columnas) y una fila por nivel de cadena (`levelColors`: color
 *    del bloque "+" y matiz de las cifras; el nivel de cadena mayor que las filas usa la última). `numAdvance` = avance horizontal
 *    (px de la hoja) hasta el símbolo siguiente: el "+" y las cifras se componen solapando los márgenes transparentes.
 * Si las imágenes no cargan, js/grafica/fx.js dibuja los textos con la tipografía del juego (como antes).
 */
Game.BONUS_ATLAS = {
	textFile: "img/bonus-text.png",
	textFrame: [1280, 256],
	// "LIBRE" = fila de relleno (era MATAGIGANTES, eliminado; no se pudo regenerar la imagen sin pillow): al regenerar img/bonus-text.png con
	// tools/arte/textos_bonos.py hay que QUITAR "LIBRE" de esta lista (el script la leería como un texto) y la fila sobrante desaparece sola.
	textOrder: ["NEXO", "TEMPLANZA", "FURIA", "EXHUMAR", "OFRENDA", "SUPER", "PLUS", "DOMINIO", "LIBRE",
		"PRISMA", "AFINIDAD", "ELEMENTAL", "ULTRA", "HUMILLACION", "COMBO", "MANA"],
	numFile: "img/bonus-num.png",
	numCell: [176, 256],
	numGlyphs: "+0123456789",
	numAdvance: {plus: 150, digit: 104},
	// color del bloque "+" por nivel de cadena (R,G,B): azul, turquesa, verde, dorado, naranja, rojo, magenta, violeta
	levelColors: ["30,110,220", "20,150,150", "50,160,60", "236,170,0", "236,110,0", "210,40,40", "196,28,196", "110,50,210"]
};

/** Texto en pantalla de un evento "bonus". */
Game.bonusText = function(b) {
	if (b.tipo === "ELEMENTAL" && Game.BONUS_ELEMENTAL_TEXT[b.nivel])
		return Game.BONUS_ELEMENTAL_TEXT[b.nivel];
	return Game.BONUS_TEXT[b.tipo] || ("¡" + b.tipo + "!");
};

/** Clave del texto-imagen de un evento "bonus" (Game.BONUS_ATLAS.textOrder): ELEMENTAL se divide en PRISMA / AFINIDAD / ELEMENTAL por su nivel. */
Game.bonusKey = function(b) {
	if (b.tipo === "ELEMENTAL")
		return ["ELEMENTAL", "PRISMA", "AFINIDAD", "ELEMENTAL"][b.nivel] || "ELEMENTAL";
	return b.tipo;
};

/**
 * BONOS RAROS (24-nov-2026, pedido del usuario): una celebración propia para los bonos que casi no se ven (js/grafica/fx.js: oscurece la
 * pantalla, rayos de luz que giran detrás del texto y lluvia de estrellas; sin etiqueta
 * de rareza desde el 12-dic-2026: solo el texto del bono). Frecuencia medida (300 partidas BALANCED, reglas por defecto; 1 de cada N jugadas): HUMILLACIÓN 1/163, DOMINIO 1/215,
 * PLUS de 2 1/523, ELEMENTAL puro 1/916, PLUS de 3 1/1465, COMBO de 3 1/7326; SUPER 1/14 y NEXO 1/6 no son raros.
 * 0 = normal, 1 = raro, 2 = legendario. Game.settings.FX.RARE_BONUS_FX = false lo apaga.
 */
Game.BONUS_RARITY = {DOMINIO: 1, HUMILLACION: 1, ULTRA: 2};   // ULTRA (multiplicador, fase 2) se conserva
Game.bonusRarity = function(b) {
	if (!b || (Game.settings && Game.settings.FX && Game.settings.FX.RARE_BONUS_FX === false)) return 0;
	if (b.tipo === "ELEMENTAL") return b.nivel >= 3 ? 2 : 0;
	if (b.tipo === "PLUS") return b.cantidad >= 3 ? 2 : b.cantidad >= 2 ? 1 : 0;
	if (b.tipo === "COMBO") return b.cantidad >= 2 ? 2 : 0;
	if (b.tipo === "TRIADA") return b.cantidad >= 2 ? 1 : 0;   // la línea de 4 es rara
	if (b.tipo === "RACHA") return b.nivel >= 4 ? 1 : 0;
	if (b.tipo === "ASEDIO" || b.tipo === "UMBRAL") return 1;   // casi no salen (medidas de la fase 1)
	return Game.BONUS_RARITY[b.tipo] || 0;
};
/** Intensidad (1 a 3) de un evento "bonus". */
Game.bonusTier = function(b) {
	if (b.tipo === "ELEMENTAL")
		return (b.nivel >= 3) ? 3 : 2;
	return Game.BONUS_TIER[b.tipo] || 2;
};

/** ESTILO DE LA IA RIVAL (27-nov-2026): nombres en pantalla, en el orden en que el menú los recorre. */
Game.AI_STYLE_NAMES = {BALANCED: "Balanceada", STRATEGIST: "Estratega", OFFENSIVE: "Ofensiva", DEFENSIVE: "Defensiva", RANDOM: "Aleatoria"};

/** Pasa al siguiente estilo de la IA rival (se aplica en la próxima partida) y lo guarda. */
Game.cycleAIStyle = function() {
	// contra la CPU solo los niveles; en pruebas los 5 perfiles y a continuación los niveles
	var ids = (Game.modo === "cpu") ? Game.idsNivelesIA() : Object.keys(Game.AI_STYLE_NAMES).concat(Game.idsNivelesIA()), i;
	if (Game.modo === "cpu" && Game.Progreso) {   // PROGRESIÓN: contra la CPU, solo los niveles ya desbloqueados
		var v = Game.Progreso.leer(), todo = Game.Progreso.todo();
		ids = ids.filter(function(n) { return Game.Progreso.desbloqueado(n, v, todo); });
	}
	i = ids.indexOf(Game.settings.AI_OPPONENT);
	Game.settings.AI_OPPONENT = ids[(i + 1) % ids.length];
	Game.saveOptions();
	Game.updateAIStyleDisplay();
};

/** Texto del menú «IA rival: …». */
Game.updateAIStyleDisplay = function() {
	var el = typeof document !== "undefined" && document.getElementById("ai-style-label");
	if (el) el.textContent = ((Game.modo === "cpu") ? "Nivel: " : "IA rival: ") + Game.nombreIA(Game.settings.AI_OPPONENT);
};