"use strict";

/*
 * Reglas que lee el motor (Game es el objeto de reglas), ilustraciones de las cartas, mazos y funciones de reglas compartidas con la IA.
 * (26-nov-2026: salió de js/juego/main.js.)
 */

/** Player/opponent constants (the same as the engine's). */
Game.PLAYER = Engine.PLAYER;
Game.OPPONENT = Engine.OPPONENT;

// ---------------------------------------------------------------- reglas (constantes que lee el motor)
// El motor recibe `Game` como objeto de reglas y lee estos valores en vivo: cambiar uno cambia la regla.
// Los valores por defecto están en Engine.DEFAULT_RULES (js/motor/engine.js); aquí solo se copian.

/** Board size (cells per side). The board is BOARD_SIZE x BOARD_SIZE. */
Game.BOARD_SIZE = Engine.DEFAULT_RULES.BOARD_SIZE;

/** Cards each player draws at the start of the game (from the second turn on, 1 card per turn). */
Game.HAND_SIZE = Engine.DEFAULT_RULES.HAND_SIZE;

/** Maximum number of cards in a hand: 0 = no limit (default since 21-dic-2026); > 0 = limit (experiments in Pruebas). Use Engine.handFull. */
Game.MAX_HAND = Engine.DEFAULT_RULES.MAX_HAND;

/** Minimum cards of a legal deck (21-dic-2026; Engine.validateDeck). */
Game.MIN_DECK_CARDS = Engine.DEFAULT_RULES.MIN_DECK_CARDS;

// Vida a la que se cierra la Conquista de Nexos (24-dic-2026): vale solo mientras los dos tengan más
Game.NEXOS_VIDA_CIERRE = Engine.DEFAULT_RULES.NEXOS_VIDA_CIERRE;

/** Copies of each line of js/datos/deck1.js / js/datos/deck2.js in the player's deck (1: every line is one card). */
Game.CARD_COPIES = Engine.DEFAULT_RULES.CARD_COPIES;

/** Deck rule: a deck has no repeated cards and its total mana is at most this (a maximum, not an exact amount). */
Game.MAX_DECK_MANA = Engine.DEFAULT_RULES.MAX_DECK_MANA;

/** Life of each player at the start: the lines of the other player take it away (1 per card).
 *  A player whose life reaches 0 or less loses. */
Game.START_LIFE = Engine.DEFAULT_RULES.START_LIFE;

/** Mana each player starts with. */
Game.START_MANA = Engine.DEFAULT_RULES.START_MANA;

/** Balance of the start: mana the first player gets on top of START_MANA (the second player has an advantage). */
Game.FIRST_PLAYER_EXTRA_MANA = Engine.DEFAULT_RULES.FIRST_PLAYER_EXTRA_MANA;

/** Balance of the start: extra life for the player who starts (the AIs only use life differences, so it needs no other adjustment). */
Game.FIRST_PLAYER_EXTRA_LIFE = Engine.DEFAULT_RULES.FIRST_PLAYER_EXTRA_LIFE;

/** Balance of the start (experiment, off): cards the second player gets on top of HAND_SIZE. */
Game.SECOND_PLAYER_EXTRA_CARDS = Engine.DEFAULT_RULES.SECOND_PLAYER_EXTRA_CARDS;

/** Balance of the start (experiment, off): the second player does not draw in its 2nd turn. */
Game.SECOND_PLAYER_SKIPS_FIRST_DRAW = Engine.DEFAULT_RULES.SECOND_PLAYER_SKIPS_FIRST_DRAW;

/** Experiment (off): mana each player gets at the start of each of their turns. */
Game.MANA_PER_TURN = Engine.DEFAULT_RULES.MANA_PER_TURN;

/** Sacrificing a card gives its mana multiplied by this (2 = double). */
Game.SACRIFICE_MANA_MULTIPLIER = Engine.DEFAULT_RULES.SACRIFICE_MANA_MULTIPLIER;

/** TRIKA: minimum number of consecutive cards that make a line (a line of N cards does N damage). */
Game.LINE_LENGTH = Engine.DEFAULT_RULES.LINE_LENGTH;

/**
 * When the card played is paid:
 * "start" = RULE IN FORCE: when it is placed. With 0 mana or less you lose at once and the play is
 *           not resolved (not even a winning line); the combos cannot save you.
 * "end"   = test variant: after resolving the play; cost and combos are counted together and with
 *           0 mana or less at the end you lose (the combos of that play can save you).
 */
Game.MANA_CHARGE = Engine.DEFAULT_RULES.MANA_CHARGE;

/** Extra cards a player can take in each of their turns (testing and abilities). */
Game.EXTRA_DRAWS_PER_TURN = Engine.DEFAULT_RULES.EXTRA_DRAWS_PER_TURN;

/**
 * Probability that a board cell has an element (rule ELEMENTAL): the same share as the cards with an element
 * in the catalogue (4.096 of 10.000 = 41 %). About 6.5 of the 16 cells; the element is one of the 8 at random.
 * (Physical game: a d20 per cell, 1-8 = that element, 9-20 = none, gives 40 %.)
 */
Game.ELEMENT_CHANCE = Engine.DEFAULT_RULES.ELEMENT_CHANCE;

/** The ELEMENTAL rule of the menu (Game.rules.ELEMENTAL), read by the engine as a rule constant. */
Object.defineProperty(Game, "ELEMENTAL", {get: function() { return !!(Game.rules && Game.rules.ELEMENTAL); }});

/** Number of card levels (1 to MAX_LEVEL). Each level has its own frame image. */
Game.MAX_LEVEL = Engine.DEFAULT_RULES.MAX_LEVEL;

/** Total number of board cells. */
Game.BOARD_CELLS = Game.BOARD_SIZE * Game.BOARD_SIZE;

/** Index of the central board cell (default cursor position). */
Game.CENTER_CELL = Math.floor(Game.BOARD_SIZE / 2) * Game.BOARD_SIZE + Math.floor(Game.BOARD_SIZE / 2);

/** Scale used by the AIs ("points towards the goal"): the game converts life into it (see aiScores). Same as START_LIFE. */
Game.CARDS_TO_WIN = Game.START_LIFE;

/** Triggers of the abilities and the continuous ones ("aura"): see Engine.TRIGGERS. */
Game.TRIGGERS = Engine.TRIGGERS;
Game.AURA_BOARD = Engine.AURA_BOARD;
Game.AURA_GRAVEYARD = Engine.AURA_GRAVEYARD;

/** Highest card id supported. */
Game.MAX_CARD_ID = 10000;

/**
 * Card illustrations: img/cards/####-Nombre.png (the number before the dash is the CREATURE id, 0 = default image).
 * The browser cannot list a folder, so js/datos/imagenes_cartas.js (generated by tools/imagenes_cartas.js: npm run imagenes,
 * also run by npm run compilar) fills Game.CARD_IMAGES = {id: "file name"}.
 */
Game.CARD_IMAGES = Game.CARD_IMAGES || {};

/** Creature of each linked card {card id: creature of Game.CRIATURAS}; filled by Vinculos.aplicarA (js/motor/vinculos.js). */
Game.CRIATURA_DE = Game.CRIATURA_DE || {};

/** Última Game.CRIATURA_DE que se vio con alguna criatura. */
var listaConCriaturas = null;

/** ¿Hay cartas reservadas a la IA? (settings.SOLO_CARTAS_CON_CRIATURA y al menos una criatura con carta; sin criaturas cargadas no se limita nada) */
Game.cartasLimitadas = function() {
	// Se llama por cada carta: el for-in prepara la lista entera de criaturas, así que solo se hace una vez por lista.
	if (listaConCriaturas !== Game.CRIATURA_DE) {
		listaConCriaturas = null;
		for (var id in Game.CRIATURA_DE) { listaConCriaturas = Game.CRIATURA_DE; break; }
	}
	return !!listaConCriaturas && !!Game.settings.SOLO_CARTAS_CON_CRIATURA;
};
/**
 * ¿Puede una persona usar esta carta en su mazo? Necesita criatura y, con settings.SOLO_CARTAS_CON_IMAGEN, que su ilustración exista. Se abre
 * sola al darle criatura en la base (npm run base) y poner su imagen en img/cards (npm run imagenes); compilar hace las dos cosas.
 */
Game.cartaDisponible = function(id) {
	if (!Game.cartasLimitadas()) return true;
	if (Game.cartaOculta(id)) return false;
	var k = Game.CRIATURA_DE[id];
	return !!k && (!Game.settings.SOLO_CARTAS_CON_IMAGEN || !!Game.CARD_IMAGES[k.id]);
};

/**
 * RAREZAS QUE NO SE ENSEÑAN (decisión de Yei, 26-dic-2026): por encima de RAREZA_VISIBLE nadie debe saber que existen más. En pantalla salen con el nombre y
 * el brillo de la última visible, y las de la rareza más alta ni siquiera están disponibles. Quien pinte una rareza usa siempre Game.rarezaVisible.
 */
Game.RAREZA_VISIBLE = 5;
Game.rarezaVisible = function(r) { return Math.min(Math.max(parseInt(r, 10) || 0, 0), Game.RAREZA_VISIBLE); };
Game.cartaOculta = function(id) { var c = Game.CARTAS && Game.CARTAS[id - 1]; return !!c && c.id === Number(id) && c.rarity === 7; };

/** Path of a file of img/cards/ (the name is URL-encoded: spaces, accents, quotes...). */
Game.cardImagePath = function(name) {
	return "img/cards/" + encodeURIComponent(name).replace(/[!'()*]/g, function(c) { return "%" + c.charCodeAt(0).toString(16).toUpperCase(); });
};

/**
 * Returns the image file of a card id: the ####-Nombre.png of its creature (Game.CRIATURA_DE, Game.CARD_IMAGES), or the default
 * image when the card has no creature, the creature has no image or the id is not an integer between 1 and MAX_CARD_ID.
 */
Game.getCardImageFile = function(id) {
	var n = Number(id);
	if (id === null || id === "" || typeof id === "boolean" || !isFinite(n) ||
	    Math.floor(n) !== n || n < 1 || n > Game.MAX_CARD_ID || !Game.CRIATURA_DE[n] || !Game.CARD_IMAGES[Game.CRIATURA_DE[n].id])
		return Game.DEFAULT_CARD_IMAGE;
	return Game.cardImagePath(Game.CARD_IMAGES[Game.CRIATURA_DE[n].id]);
};

/** Image used for cards that have no image of their own: the 0000-Nombre.png of the index, else img/cards/0.png. */
Game.DEFAULT_CARD_IMAGE = "img/cards/0.png";
Game.updateDefaultCardImage = function() {
	Game.DEFAULT_CARD_IMAGE = Game.CARD_IMAGES[0] ? Game.cardImagePath(Game.CARD_IMAGES[0]) : "img/cards/0.png";
};

/**
 * Reads the decks: Game.deck1 (js/datos/deck1.js, blue player) and Game.deck2 (js/datos/deck2.js, red player).
 * Each deck is a list of entries: a number (an id of the master catalog Game.CARTAS, js/datos/cartas.js) or a full
 * card object (it overrides the catalog); see Engine.resolveDeck. Unknown ids are reported in the console
 * and skipped. If one of the decks is missing or empty, that player uses the other one.
 * Game.cardData keeps all the cards of both decks (images and checks).
 */
Game.loadDecks = function() {
	Vinculos.aplicarA(Game);   // name and ability of each card's creature
	var r1 = Engine.resolveDeck(Game.deck1, Game.CARTAS, undefined, "deck1");
	var r2 = Engine.resolveDeck(Game.deck2, Game.CARTAS, undefined, "deck2");
	var d1 = r1.length ? r1 : r2;
	var d2 = r2.length ? r2 : d1;
	// regla de mazo legal (Engine.validateDeck): <= MAX_DECK_MANA de maná y sin repetidas; un mazo ilegal se avisa en la consola
	[["deck1", d1], ["deck2", d2]].forEach(function(p) {
		var v = Engine.validateDeck(p[1], Game);
		if (!v.valid && window.console)
			console.error("Mazo ilegal (" + p[0] + ".js): " + v.errors.join("; ") + ". Corrígelo con tools/creadores/creador_mazos.html.");
	});
	Game.playerCardData = d1.slice();
	Game.opponentCardData = d2.slice();
	Game.cardData = Game.playerCardData.concat(Game.opponentCardData);
};

/** Rules functions shared with the AI: the engine's, with Game as the rules object. */
Game.sacrificeMana = function(card) { return Engine.sacrificeMana(card, Game); };
Game.exhumeMana = function(card) { return Engine.exhumeMana(card, Game); };
Game.comboMana = function(lines, captured, elementAt, placed) { return Engine.comboMana(lines, captured, elementAt, Game, placed); };   // placed {position, level} es opcional (NEXO)
Game.findLines = function(board, owner) { return Engine.findLines(board, owner, Game); };
