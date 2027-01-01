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
	if (Game.vertical)   // manos en horizontal: caben a lo ancho de la pantalla
		return Math.min(Game.HAND_CARD_SCALE * 0.8, (Game.anchoUtil() / Game.CARD_LENGTH - 0.1 - Game.HAND_CARD_SCALE) / Math.max((len || Game.HAND_SIZE) - 1, 1));
	return Math.min(0.5, (Game.HAND_HEIGHT - 1) / Math.max((len || Game.HAND_SIZE) - 1, 1));
};

/** Hand position (see handY) where the cards start, below the screen, when they are dealt. */
Game.handDealSlot = function() {
	var len = Game.HAND_SIZE;
	if (Game.vertical) {   // pantalla vertical: entran por la derecha
		var esp = Game.handSpacing(len) * Game.CARD_LENGTH;
		return (len - 1) + ((window.innerWidth / 2 + Game.CARD_LENGTH - (len - 1) / 2 * esp) / esp);
	}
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
 * PANTALLA VERTICAL (celular de pie; 14-dic-2026): el tablero sigue en el centro y las columnas laterales pasan a ser franjas: arriba la mano y el
 * HUD del rival, abajo los del jugador local (Game.ladoDerecho = franja de abajo). Se elige sola (Game.getCardLength): la disposición con la
 * que las casillas salen más grandes.
 */
Game.vertical = false;

/** Alto (en casillas) de la fila del HUD en la pantalla vertical (orbes, pilas, portal). */
Game.FILA_HUD = 0.8;

/** Ancho aprovechado en la pantalla vertical (px): toda la pantalla, sin separar demasiado las cosas en las tabletas. */
Game.anchoUtil = function() {
	return Math.min((typeof jaws !== "undefined" && jaws.width) || window.innerWidth, Game.CARD_LENGTH * 5);
};

/** Tamaño de las cartas de la mano (en casillas) y su separación del tablero en cada disposición: {escala, hueco}. */
Game.MANO_HORIZONTAL = {escala: 0.72, hueco: 0.44};
Game.MANO_VERTICAL = {escala: 0.82, hueco: 0.49};

/**
 * Returns the card length (size of a board cell): the board goes from the top to the bottom of
 * the window when the window is wide enough for the board, both hands (HAND_CARD_SCALE) and both
 * side columns (SIDE_PANEL); otherwise the width decides. The board picture is scaled to match (fitBoardMat).
 * Elige también la disposición (Game.vertical) y el tamaño de las cartas de la mano.
 */
Game.getCardLength = function() {
	var byHeight = window.innerHeight / (Game.BOARD_SIZE + 0.06);
	var h = Game.MANO_HORIZONTAL, v = Game.MANO_VERTICAL;
	var units = 2 * ((Game.BOARD_SIZE / 2) + h.hueco + (h.escala / 2) + Game.SIDE_PANEL);
	var horizontal = Math.min(byHeight, window.innerWidth / units);
	var vertical = Math.min(window.innerWidth / (Game.BOARD_SIZE + 0.06), window.innerHeight / (2 * (Game.BOARD_SIZE / 2 + v.hueco + v.escala / 2 + Game.FILA_HUD + 0.1)));
	Game.vertical = (vertical > horizontal);
	var m = Game.vertical ? v : h;
	Game.HAND_CARD_SCALE = m.escala;
	Game.HAND_GAP = m.hueco;
	return Game.vertical ? vertical : horizontal;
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

/**
 * Centro en pantalla de la carta `pos` de la mano de `owner` (con `len` cartas): en columna junto al tablero, o en fila encima / debajo de él
 * en la pantalla vertical.
 * @return {{x: number, y: number}}
 */
Game.handPos = function(owner, pos, len, selected) {
	var lado = Game.ladoDerecho(owner) ? 1 : -1, fuera = lado * Game.CARD_LENGTH * Game.handOffset(selected);
	len = len || Game.HAND_SIZE;
	var p;
	if (Game.vertical)
		p = {x: jaws.width / 2 + (pos - (len - 1) / 2) * Game.handSpacing(len) * Game.CARD_LENGTH, y: jaws.height / 2 + fuera};
	else
		p = {x: jaws.width / 2 + fuera, y: Game.handY(pos, len)};
	if (Game.PilaMano && Game.PilaMano.factor(owner) > 0)   // mano grande (21-dic-2026): pila de mano, o el cambio animado entre las dos
		return Game.PilaMano.mezclar(owner, pos, selected, p);
	return p;
};

/** Tamaño (en casillas) de las cartas de la mano de `owner`: HAND_CARD_SCALE, algo mayor si la mano es una pila (js/grafica/pila_mano.js). */
Game.handEscala = function(owner) {
	return Game.PilaMano ? Game.PilaMano.escalaDe(owner) : Game.HAND_CARD_SCALE;
};

/** Names of the elements (engine codes 1-8), for the help texts. */
Game.ELEMENT_NAMES = ["", "Fuego", "Agua", "Tierra", "Rayo", "Hielo", "Viento", "Veneno", "Bosque"];

/**
 * VISTA INVERTIDA (juego en red): el invitado juega con el rojo y lo ve en el lado del jugador local: las columnas de cada jugador, sus contadores,
 * cementerios y mazos intercambian lado. El tablero y las cartas NO se giran (14-dic-2026: en pantalla todas van al derecho), salvo con la
 * orientación del juego físico (ORIENTACION_POR_DUENO; ver Game.tableroGirado). Con false (siempre, salvo el invitado en red) todo queda como siempre.
 */
Game.vistaInvertida = false;

/** Si el tablero se dibuja girado 180 grados (casilla 1 abajo a la derecha): solo la vista invertida con la orientación del juego físico. */
Game.tableroGirado = function() {
	return !!Game.vistaInvertida && !!Engine.rule(Game, "ORIENTACION_POR_DUENO");
};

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
 * contra la CPU (y pruebas con la IA rival): TÚ / CPU (en Aventura, el nombre del rival); misma PC (Dos jugadores, o pruebas sin IA): AZUL / ROJO sin repetir el color.
 */
Game.hudNombre = function(owner) {
	var azul = (owner === Game.PLAYER), c = azul ? "AZUL" : "ROJO", col = Game.Hud ? Game.Hud.COLOR[c] : {punto: "#fff", letra: "#fff"};
	var local = (owner === Game.duenoLocal()), modo = Game.modo;
	var mismaPC = Game.mismaPC();
	if (modo === "red" && !local) {   // el rival, por su apodo (15-dic-2026); sin él, por su color
		var apodo = Game.Red ? Game.Red.apodoDe(owner) : "";
		return {nombre: apodo || c, letra: apodo && apodo.length <= 8 ? c : "", colorPunto: col.punto, colorLetra: col.letra};
	}
	var lugar = (modo === "cpu" && !local && Game.Aventura && Game.Aventura.actual) ? Game.Aventura.npc(Game.Aventura.rival) : null;
	if (lugar) lugar = Game.Aventura.sinNombre && lugar.corto !== Game.Nombres.ANONIMO ? "RIVAL" : lugar.corto;   // de quien no se ha presentado no se sabe el nombre
	if (lugar) return {nombre: lugar, letra: lugar.length <= 8 ? c : "", colorPunto: col.punto, colorLetra: col.letra};   // AVENTURA: el nombre del rival
	var nombre = mismaPC ? c : (local ? "TÚ" : (modo === "tutorial" ? "RIVAL" : "CPU"));
	return {nombre: nombre, letra: mismaPC ? "" : c, colorPunto: col.punto, colorLetra: col.letra};
};

/** La casilla tal como se ve en pantalla (con el tablero girado, la opuesta). */
Game.casillaVista = function(pos) {
	return Game.tableroGirado() ? (Game.BOARD_SIZE * Game.BOARD_SIZE - 1 - pos) : pos;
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
