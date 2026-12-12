"use strict";

/*
 * Geometría de la pantalla (manos, casillas, tamaño de carta) y visibilidad de las manos. (26-nov-2026: salió de js/juego/main.js.)
 */

/**
 * Whether or not the cards of a hand are drawn face up: with the OPEN rule both are; against the AI only
 * the player's; with two people, only the hand of the player in turn.
 * @param {bool} owner PLAYER or OPPONENT
 * @return {bool} true if face up
 */
Game.isHandVisible = function(owner) {
	if (Game.rules.OPEN)
		return true;
	if (Game.modo === "red")   // JUEGO EN RED: solo la mano propia (cada cliente tiene el estado completo, pero no se muestra la del rival)
		return owner === Game.duenoLocal();
	if (Game.settings.OPPONENT_AI)
		return owner === Game.PLAYER;
	return Game.turnNow === undefined || owner === Game.turnNow;
};

// ---------------------------------------------------------------- pantalla

/** How far (in card lengths) the selected card of a hand moves towards the board. */
Game.HAND_POP = 0.15;

/** Text shown in the info box for a card without ability (its name is NOT used instead: the name is only a title). */
Game.NO_ABILITY = "Sin habilidad";

/** The ability text of a card for the info boxes: its "hability", or "Sin habilidad" when it has none (never the name). */
Game.abilityText = function(card) {
	return (card && card.hability) ? card.hability : Game.NO_ABILITY;
};

/** Time (ms) the hability of a clicked board card stays in the info box. */
Game.INFO_TIME = 5000;

/** Gap (in card lengths) between the board edge and the center of the hand cards. */
Game.HAND_GAP = 0.44;

/** Size of the cards in the hands (in card lengths): smaller than on the board, so that the board
 *  can go from the top to the bottom of the screen and the side columns still fit. */
Game.HAND_CARD_SCALE = 0.72;

/** Width (in card lengths) of each side column: counters, graveyard, "Sacrificios", info box. */
Game.SIDE_PANEL = 0.8;

/** Height (in card lengths) of the hand columns: as tall as the 4x4 board. */
Game.HAND_HEIGHT = 4;

/**
 * Vertical distance (in card lengths) between two cards of a hand with "len" cards:
 * half a card (each card shows its top half) or less when the hand has more cards
 * than fit, so that the hand is never taller than HAND_HEIGHT.
 */
Game.handSpacing = function(len) {
	return Math.min(0.5, (Game.HAND_HEIGHT - 1) / Math.max((len || Game.HAND_SIZE) - 1, 1));
};

/** Hand position (see handY) where the cards start, below the screen, when they are dealt. */
Game.handDealSlot = function() {
	var len = Game.HAND_SIZE;
	var bottomY = (window.innerHeight / 2) + ((Game.HAND_HEIGHT / 2 - 0.5) * Game.CARD_LENGTH);
	return (len - 1) + ((window.innerHeight + Game.CARD_LENGTH - bottomY) / (Game.handSpacing(len) * Game.CARD_LENGTH));
};

/**
 * Returns the horizontal distance (in card lengths) from the center of the
 * screen to the center of a hand card. A selected card moves a bit towards the board.
 */
Game.handOffset = function(selected) {
	return (Game.BOARD_SIZE / 2) + Game.HAND_GAP - (selected ? Game.HAND_POP : 0);
};

/**
 * Returns the card length (size of a board cell): the board goes from the top to the bottom of
 * the window when the window is wide enough for the board, both hands (HAND_CARD_SCALE) and both
 * side columns (SIDE_PANEL); otherwise the width decides. The board picture is scaled to match (fitBoardMat).
 */
Game.getCardLength = function() {
	var byHeight = window.innerHeight / (Game.BOARD_SIZE + 0.06);
	var units = 2 * ((Game.BOARD_SIZE / 2) + Game.HAND_GAP + (Game.HAND_CARD_SCALE / 2) + Game.SIDE_PANEL);
	return Math.min(byHeight, window.innerWidth / units);
}

/** Card length. */
Game.CARD_LENGTH = Game.getCardLength();

/**
 * Returns the y coordinate (center) of the card at position "pos" of a hand with
 * "len" cards. The hand is aligned to the bottom of the column (pos len - 1 is the
 * lowest card); a position greater than len - 1 is below it (used when dealing).
 */
Game.handY = function(pos, len) {
	len = len || Game.HAND_SIZE;
	var bottomY = (jaws.height / 2) + ((Game.HAND_HEIGHT / 2 - 0.5) * Game.CARD_LENGTH);
	return bottomY - ((len - 1 - pos) * Game.handSpacing(len) * Game.CARD_LENGTH);
};

/** Names of the elements (engine codes 1-8), for the help texts. */
Game.ELEMENT_NAMES = ["", "Fuego", "Agua", "Tierra", "Rayo", "Hielo", "Viento", "Veneno", "Bosque"];

/**
 * VISTA INVERTIDA (juego en red): el invitado juega con el rojo y ve la partida girada 180 grados: el tablero (casilla 1 abajo a la derecha),
 * las columnas de cada jugador, sus contadores, cementerios y mazos intercambian lado, y las cartas se dibujan giradas (Card.draw). Con false
 * (siempre, salvo el invitado en red) todo queda como siempre.
 */
Game.vistaInvertida = false;

/** El jugador que ve esta pantalla: siempre el azul salvo el invitado en red (rojo). */
Game.duenoLocal = function() {
	return (Game.modo === "red" && Game.vistaInvertida) ? Game.OPPONENT : Game.PLAYER;
};

/** Si la columna del jugador está a la derecha de la pantalla (el azul, y con la vista invertida el rojo). */
Game.ladoDerecho = function(owner) {
	return (owner === Game.PLAYER) !== Game.vistaInvertida;
};

/** Dos personas comparten la pantalla: Dos jugadores, o pruebas sin la IA rival (los textos hablan de AZUL / ROJO y no de TÚ / RIVAL). */
Game.mismaPC = function() {
	var modo = Game.modo;
	return (modo === "local") || (modo !== "red" && modo !== "tutorial" && modo !== "cpu" && !(Game.settings && Game.settings.OPPONENT_AI));
};

/** Rótulo del inicio de turno (fase 2 del HUD): «TU TURNO» / «TURNO DEL RIVAL», o «TURNO DE AZUL» / «TURNO DE ROJO» con dos personas en la misma PC. */
Game.textoTurno = function(owner) {
	if (Game.mismaPC()) return "TURNO DE " + (owner === Game.PLAYER ? "AZUL" : "ROJO");
	return (owner === Game.duenoLocal()) ? "TU TURNO" : "TURNO DEL RIVAL";
};

/**
 * Texto de la cinta del HUD de un jugador: {nombre, letra, colorPunto, colorLetra}. Red y Aprender: TÚ / RIVAL (con su color en letra pequeña);
 * contra la CPU (y pruebas con la IA rival): TÚ / CPU; misma PC (Dos jugadores, o pruebas sin IA): AZUL / ROJO sin repetir el color.
 */
Game.hudNombre = function(owner) {
	var azul = (owner === Game.PLAYER), c = azul ? "AZUL" : "ROJO", col = Game.Hud ? Game.Hud.COLOR[c] : {punto: "#fff", letra: "#fff"};
	var local = (owner === Game.duenoLocal()), modo = Game.modo;
	var mismaPC = Game.mismaPC();
	var nombre = mismaPC ? c : (local ? "TÚ" : ((modo === "red" || modo === "tutorial") ? "RIVAL" : "CPU"));
	return {nombre: nombre, letra: mismaPC ? "" : c, colorPunto: col.punto, colorLetra: col.letra};
};

/** La casilla tal como se ve en pantalla (con la vista invertida, la opuesta). */
Game.casillaVista = function(pos) {
	return Game.vistaInvertida ? (Game.BOARD_SIZE * Game.BOARD_SIZE - 1 - pos) : pos;
};

/** Returns the x coordinate (center) of a board cell. */
Game.cellX = function(pos) {
	var col = Game.casillaVista(pos) % Game.BOARD_SIZE;
	return (jaws.width / 2) - ((((Game.BOARD_SIZE - 1) / 2) - col) * Game.CARD_LENGTH);
};

/** Returns the y coordinate (center) of a board cell. */
Game.cellY = function(pos) {
	var row = Math.floor(Game.casillaVista(pos) / Game.BOARD_SIZE);
	return (jaws.height / 2) - ((((Game.BOARD_SIZE - 1) / 2) - row) * Game.CARD_LENGTH);
};
