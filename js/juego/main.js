/*
 * Triple Triad (HTML5) - a card game from FFVIII
 * Copyright (C) 2014 Jeffrey Han
 *
 * Triple Triad is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Triple Triad is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Triple Triad.  If not, see <http://www.gnu.org/licenses/>.
 */

"use strict";

/**
 * Capa gráfica de TRIKA: entrada (teclado, ratón, arrastre), dibujo en el canvas, sonido y animaciones.
 * Las reglas viven en js/motor/engine.js: esta capa solo construye acciones (Engine.apply) y anima los eventos
 * que devuelve el motor. Nada aquí decide quién captura, cuánto daño hace una línea o quién pierde.
 */
function Game() {

	// funciones de dibujo sin estado y sus constantes: js/grafica/dibujo.js (26-nov-2026)
	var COUNTER_CAPTION_SIZE = Game.Draw.COUNTER_CAPTION_SIZE;
	var COUNTER_CAPTION_LINE = Game.Draw.COUNTER_CAPTION_LINE;
	var PILE_LABEL_SIZE = Game.Draw.PILE_LABEL_SIZE;
	var drawPreviewCells = Game.Draw.drawPreviewCells;
	var drawArrow = Game.Draw.drawArrow;
	var wrapText = Game.Draw.wrapText;
	var drawCounter = Game.Draw.drawCounter;
	var drawCardPile = Game.Draw.drawCardPile;
	var drawDeckPile = Game.Draw.drawDeckPile;
	var drawHand = Game.Draw.drawHand;
	var drawAuraBadge = Game.Draw.drawAuraBadge;
	var drawTurnsBadge = Game.Draw.drawTurnsBadge;
	/** Wait time unit, in milliseconds, between actions. */
	var WAIT_TIME = 1000;

	/** Opponent AI sacrificing cards: time (ms) to move the selection one card and to wait on the card. */
	var AI_BANISH_STEP = 160;
	var AI_BANISH_WAIT = 450;

	/** Estado de la partida (Engine.createGame). Todo lo que es regla está aquí. */
	var state;

	/** Jugada en animación: {phase: "placing" | "flipping"} mientras la carta sube y las capturas se voltean. */
	var anim;

	/** Timer. */
	var timer;

	/** AIs. */
	var playerAI, opponentAI;

	/** NIVELES DE IA: la búsqueda de la IA rival está en curso (ia.paso(ms) cada fotograma); el estado y la longitud del historial en que empezó
	 * (si cambian, la jugada calculada ya no vale y se descarta), cuándo empezó y lo ya pensado, que se descuenta de la pausa visual. */
	var aiPensando = false, aiPensandoEstado, aiPensandoLen = 0, aiPensandoT0 = 0, aiDescuento = 0;
	/** Tiempo (ms) de búsqueda por fotograma: al menos AI_PASO_MS; en equipos lentos el 60 % del fotograma, hasta AI_PASO_MAX. */
	var AI_PASO_MS = 10, AI_PASO_MAX = 40;

	/** Selected card index (hand of the player in turn). */
	var selectedCard;

	/** Selected board position, or -1 if none. */
	var selectedPosition;

	/** Whether or not the cards have been dealt (the dealing animation is over). */
	var init;

	/** Number of cards dealt so far (dealing animation). */
	var loadCardCount;

	/** Offset of the card being dealt. */
	var loadCardOffset;

	/** Alpha of the result text. */
	var textAlpha;

	/** Whether or not to force a full render on the next frame. */
	var forceRender;


	/** Smallest font of the hability text in the info box (in card lengths). */
	var MIN_INFO_FONT = 0.048;


	/** Current message (img/special.png): {img, time, dur}. */
	var message;

	/** Messages waiting to be shown after the current one. */
	var messageQueue = [];

	/** Time (ms) a message stays on the screen (less when several are queued). */
	var MESSAGE_TIME = 1100;
	var QUEUED_MESSAGE_TIME = 850;

	/** Cards flying into the "Sacrificios" portal or the "Destierro" button: {card, owner, x, y, t, target}. */
	var swallows = [];

	/** Duration (ms) of the animation of a card swallowed by the portal. */
	var SWALLOW_TIME = 650;

	/** AI sacrifices waiting to be animated, one by one. */
	var aiBanishQueue = [];
	var aiBanishTimer = 0;
	var aiExhumeQueue = [];      // cards of its graveyard the opponent's AI exhumes first (EXHUMAR), one at a time

	/** The summary of the mana bonuses of the last play, under the counters of whoever got them: {owner, combo, time, dur}
	 *  (time < 0 while the queue of bonuses of js/grafica/fx.js has not reached it yet). */
	var comboShown;

	/** HUD fase 2: rótulo de inicio de turno {owner, texto, t} (t en ms; congelado = true lo fija la consola), clave del último turno rotulado y
	 *  oscuridad actual (0 a OSCURO_MANO) de la mano de cada jugador (la del que espera se oscurece en OSCURO_MS). */
	var rotulo, turnoRotulado, rotuloCongelado = false;
	var avisoMana;   // aviso «te quedarías sin maná» ({clave, coste, mana, position, t}), ver jugarCarta
	var manoOscura = {p: 0, o: 0};
	var OSCURO_MANO = 0.55, OSCURO_MS = 250;
	/** Alma de turno (Game.Hud.dibujarAlma): opacidad actual (0 a 1) sobre la placa de cada jugador; entra y sale en ALMA_MS. */
	var almaAlfa = {p: 0, o: 0}, ALMA_MS = 300;
	/** Racha rota de cada jugador (evento "rachaRota"): {en: Date.now() del aviso, nivel} para el destello del aura de la cinta (Game.Hud.dibujarRacha). */
	var rachaRota = {p: null, o: null};

	/**
	 * Abilities activated, waiting to be shown in the "Habilidad" box: {card, code, owner, time}.
	 * The game waits (AI and people) until all of them were shown; a click on the box closes the one shown.
	 */
	var abilityQueue = [];

	/** Every ability activated in this game, oldest first (list "Historial de habilidades"). */
	var abilityHistory = [];

	/** Time (ms) each activated ability is shown, if nobody closes it (Game.settings.ABILITY_TIME). */
	function abilityTime() { return Game.settings.ABILITY_TIME || 4000; }

	/** Time (ms) the summary of the bonuses stays on the screen once the first one appears (more if the queue is long). */
	var COMBO_TIME = 1800;

	/** Last mouse position (preview of the play under the mouse). */
	var hoverX = -1, hoverY = -1;

	/** Preview cache: {key, value}. */
	var previewCache;

	/** Card of the hand being dragged: {index, wasSelected, x0, y0, moved}. */
	var drag;

	/** Pila de mano: último punto del cursor sobre la pila ({o: dueño, v: coordenada en su eje}) para recorrerla con el cursor; y si el dedo está tocando. */
	var pilaUlt = null, toqueActual = false;

	/** APRENDE TRIKA, paso «demo»: ms de calma antes de que la guía juegue la carta indicada, y el tiempo acumulado. */
	var DEMO_MS = 1200, demoTimer = 0;

	/** The last card that went to the "Destierro" zone. */
	var lastExiled;

	/** Number of cards shown on the "Destierro" button. */
	var shownExileCount;

	/** The board card whose hability is shown in the info box (clicked). */
	var pinnedCard;

	/** Position of the pinned card on the board. */
	var pinnedPosition = -1;

	/** Remaining time (ms) the pinned card hability is shown. */
	var pinnedTimer = 0;

	this.setup = function() {
		Game.instance = this;  // used by the menu and the card lists (js/interfaz/viewer.js)
		// scale to window dimensions
		ajustarLienzo();
		Game.CARD_LENGTH = Game.getCardLength();

		// set the background
		var style = document.body.style;
		style.backgroundImage = "url(img/board-mat.jpg)";
		fitBoardMat();
		style.backgroundRepeat = "no-repeat";
		style.backgroundPosition = "center";

		// use smooth antialiased scaling
		jaws.useSmoothScaling();

		// initialize game images
		Game.Image.setup();

		// key bindings
		jaws.on_keydown(["z", "enter"], keySelect);
		jaws.on_keydown(["x", "backspace"], keyUnselect);
		jaws.on_keydown("up", keyUp);
		jaws.on_keydown("down", keyDown);
		jaws.on_keydown("left", keyLeft);
		jaws.on_keydown("right", keyRight);
		jaws.on_keydown(["d", "delete"], keySacrifice);
		jaws.on_keydown("c", keyDraw);
		jaws.on_keydown("s", keyOrdenar);   // mano de 15 o más cartas (pila de mano): cambia el orden de la pila (Mano / Coste / Valor)
		jaws.on_keydown("f1", keyAuto);
		jaws.on_keydown("f5", keyRestart);
		jaws.on_keydown("m", function() { Game.Sound.toggle(); });
		jaws.on_keydown("i", function() { Game.toggleOpponentAI(); });
		jaws.on_keydown("o", function() { if (Game.Menu) Game.Menu.toggle(); });
		jaws.on_keydown("esc", function() { if (Game.Viewer) Game.Viewer.close(); if (Game.Menu) Game.Menu.close(); if (Game.Abandonar) Game.Abandonar.cerrar(); });

		// mouse listeners (click, and dragging cards of the hand)
		window.addEventListener("mousedown", mousePressed, false);
		window.addEventListener("mousemove", mouseMoved, false);
		window.addEventListener("mouseup", mouseReleased, false);
		window.addEventListener("wheel", rueda, {passive: false});   // rueda sobre la pila de mano: recorre las cartas
		escucharToques();
		// PILA DE MANO (js/grafica/pila_mano.js): de dónde saca las manos y qué carta sugiere la Pista
		Game.PilaMano.fuente = function(owner) { return state === undefined ? [] : side(owner).hand; };
		Game.PilaMano.sugerida = function() { return (Game.Pista && Game.Pista.activa && state !== undefined && state.turn === Game.PLAYER) ? Game.Pista.activa.indice : -1; };

		// icons
		document.getElementById("restart").addEventListener("click", keyRestart, false);
		document.getElementById("auto").addEventListener("click", keyAuto, false);
		var botonPista = document.getElementById("pista-btn");
		if (botonPista)
			botonPista.addEventListener("click", pedirPista, false);
		var botonRendirse = document.getElementById("rendirse");
		if (botonRendirse)
			botonRendirse.addEventListener("click", function() { if (Game.Abandonar) Game.Abandonar.abrir("rendirse"); }, false);

		// resize listener
		window.addEventListener("resize", resize, false);

		// effects layer (js/grafica/fx.js): where the piles and counters are
		Game.FX.setGeometry({
			pile: function(owner) { var a = getSideArea(Game.ladoDerecho(owner)); return {x: a.pileX, y: a.pileY, scale: a.pileScale}; },
			life: function(owner) { var a = getSideArea(Game.ladoDerecho(owner)); return {x: a.vpX, y: a.counterY}; },
			mana: function(owner) { var a = getSideArea(Game.ladoDerecho(owner)); return {x: a.manaX, y: a.counterY}; },
			deck: function(owner) { var a = getSideArea(Game.ladoDerecho(owner)); return {x: a.deckX, y: a.deckY, scale: a.pileScale}; },
			exile: function() { var e = getExileArea(); return {x: e.x, y: e.y}; },
			portal: function() { return getPortalArea(); }
		});

		// MENÚ PRINCIPAL (fase C): la partida se crea al elegir modo (Game.elegirModo → nuevaPartida); con ?modo=... ya viene elegido
		// JUEGO EN RED: pestaña recargada en mitad de una partida (sessionStorage) y transporte disponible: se recupera la sala y se reconecta
		if (!Game.modo && Game.Red && Game.Red.disponible() && Game.Red.hayGuardada()) {
			Game.aplicarModo("red");
			if (!Game.Red.restaurar(this.redGanchos()))
				Game.modo = undefined;
		}
		if (Game.modo === "red") {
			// partida en red restaurada: redReiniciar ya la dejó lista (la reconexión sigue en la pausa)
		} else if (Game.modo) {
			Game.enMenu = false;
			restart(true);
		} else
			Game.enMenu = true;
	}

	/** Nueva partida en el modo ya aplicado (Game.aplicarModo): la llama el menú principal. */
	this.nuevaPartida = function() { Game.enMenu = false; restart(true); };

	/** APRENDE TRIKA: monta la escena actual de la lección (otra escena o un reintento) sin repetir el reparto animado. */
	this.cambiarEscena = function() { Game.enMenu = false; restart(false); };

	/** Hay una partida empezada y sin terminar (el menú principal pide confirmación para salir de ella). */
	this.partidaEnCurso = function() { return !Game.enMenu && state !== undefined && !isGameOver(); };

	// ---------------------------------------------------------------- atajos al estado

	/** Player/opponent side of the state. */
	function side(owner) { return Engine.side(state, owner); }
	function playerLife() { return Engine.life(state, Game.PLAYER); }
	function opponentLife() { return Engine.life(state, Game.OPPONENT); }
	function isGameOver() { return Engine.isOver(state); }
	function getWinner() { return Engine.winner(state); }
	/** HISTORIA: la partida terminó, pero no vale y se va a repetir (js/juego/trama.js). */
	function seRepite() { return Game.modo === "cpu" && Game.Trama.repite && !!state.anulada; }
	/** The hand of the player in turn. */
	function turnHand() { return Engine.turnHand(state); }
	/** Whether or not a person plays the current turn (the player, or the opponent when its AI is off). */
	function isHumanTurn() {
		if (Game.modo === "red")
			return state.turn === Game.duenoLocal();   // en red solo juega el jugador local, en su turno
		return state.turn == Game.PLAYER || !Game.settings.OPPONENT_AI;
	}
	/** Whether or not a person can act now: their turn, no animation in progress, game not over. */
	function canAct() {
		return init && !Game.Banco.mesaPuesta && !auctionBusy() && isHumanTurn() && anim === undefined && !isGameOver() && abilityQueue.length === 0 &&
			(Game.modo !== "red" || (Game.Red.sesion !== null && Game.Red.sesion.puedeActuar())) &&   // red: pausa o propuesta sin confirmar = nadie actúa
			(Game.modo !== "tutorial" || Game.Tutorial.puedeActuar());   // Aprende TRIKA: solo en los pasos de jugar (no en los globos informativos ni tras un fallo)
	}
	/** Hay algo animándose o por leer (jugada, subasta, mensaje, habilidad): el globo de la guía y los consejos esperan a que acabe. */
	function animacionEnCurso() {
		return !init || auctionBusy() || anim !== undefined || abilityQueue.length > 0 || swallows.length > 0 || Game.FX.blocking() || Card.isColorChange ||
			(message !== undefined && !isGameOver());
	}
	/** Hay un jugador en turno que mostrar (HUD fase 2): ya repartido, sin subasta (ni su animación) y sin fin de partida. */
	function turnoActivo() { return init && state !== undefined && !isGameOver() && !auctionBusy(); }
	/** Oscuridad objetivo de la mano de `owner`: la del que espera (solo visual; nunca durante la subasta ni al terminar). */
	function oscuroObjetivo(owner) { return (turnoActivo() && state.turn !== owner) ? OSCURO_MANO : 0; }
	/** SUBASTA DE INICIO: el motor espera las ofertas (fase "auction") o se está mostrando su resultado: nadie juega todavía. */
	function auctionBusy() { return state.phase === "auction" || Game.Auction.isBusy(); }

	/**
	 * Values for the AIs, which count "points towards the goal" (CARDS_TO_WIN): the damage still
	 * needed to bring a life to 0 is converted to that scale.
	 * @param {bool} who the player the AI plays for
	 * @return {array} [own points, opponent points]
	 */
	function aiScores(who) {
		var toKill = Engine.life(state, !who);   // damage needed to win
		var toDie = Engine.life(state, who);     // damage that makes it lose
		return [Game.CARDS_TO_WIN - toKill, Game.CARDS_TO_WIN - toDie];
	}

	/**
	 * Makes the AI of `who` (the player in turn) decide with the state of now, giving it the mana actions (6th argument:
	 * own graveyard, real lives). Same call as test/partida_ia.js.
	 */
	function aiUpdate(ai, who, incremental) {
		var sc = aiScores(who), mine = side(who);
		ai.update(sc[0], sc[1], mine.mana, side(!who).mana, mine.deck.length,
			{graveyard: mine.graveyard, exhumes: state.exhumes, thisLife: Engine.life(state, who), thatLife: Engine.life(state, !who), cardBonus: Engine.firstCardBonus(state, who), mods: Engine.turnModifiers(state, who), state: state, incremental: !!incremental});
	}

	/** Cancela la búsqueda de la IA rival (reinicio, rendición, fin, menú principal, el humano toma el turno...): nunca se aplica una jugada de otro estado. */
	function cancelarIA() {
		if (aiPensando && opponentAI && opponentAI.cancelar) opponentAI.cancelar();
		aiPensando = false;
		aiDescuento = 0;
	}
	this.cancelarIA = cancelarIA;

	/** Forgets what the opponent's AI had planned for its turn (new game, its AI turned off, or F1 played in its place). */
	function aiReset() {
		cancelarIA();
		aiBanishQueue = [];
		aiExhumeQueue = [];
		aiBanishTimer = 0;
		timer = 0;
	}

	// ---------------------------------------------------------------- acciones y eventos

	/**
	 * Applies an action to the engine and animates its events.
	 * @return {bool} true if the action was valid
	 */
	function act(action) {
		if (Game.modo === "red" && accionDeRed(action)) {   // JUEGO EN RED: las acciones de quien juega van por la sesión (el invitado propone y espera)
			var r = Game.Red.sesion ? Game.Red.sesion.accionLocal(action) : {ok: false};
			ultimoInvalido = r.reason;
			return r.ok ? (r.pendiente ? PENDIENTE : true) : false;
		}
		return actReal(action);
	}

	/** Aplica la acción en el motor y anima sus eventos (lo que hace `act` fuera de la red, y la sesión de red con las acciones ya validadas). */
	function actReal(action) {
		var previo = Game.Historial ? Game.Historial.antes(state, action) : null;
		var events = Engine.apply(state, action).events;
		if (Game.modo === "cpu") events = Game.Trama.revisar(state, events);   // HISTORIA: un final que pide la trama (js/juego/trama.js)
		if (previo) Game.Historial.anotar(state, action, events, previo);   // historial de partidas (solo observa)
		return handleEvents(events);
	}

	/** Valor que devuelve `act` cuando el invitado ha propuesto la acción y espera que el anfitrión la confirme (truthy, pero aún no aplicada). */
	var PENDIENTE = "pendiente";

	/** Motivo de la última acción inválida (para el rechazo en red). */
	var ultimoInvalido;

	/** Acciones que viajan por la red: las de quien juega; resolve / endTurn las deriva cada cliente de la jugada. */
	function accionDeRed(action) {
		return action.type === "play" || action.type === "sacrifice" || action.type === "exhume" || action.type === "rendirse";
	}

	/**
	 * Reacts to the events of the engine: sounds, messages, animations. The rules were already applied.
	 * @return {bool} false if the batch contains an "invalid" event
	 */
	function handleEvents(events) {
		var ok = true, linesRemoved = 0, newCombo, captures = 0, fullBoard = false;
		for (var i = 0; i < events.length; i++) {
			var e = events[i];
			switch (e.type) {
			case "invalid":
				ok = false;
				ultimoInvalido = e.reason;
				break;
			case "place":
				e.card.playAtPosition(e.position, e.index, e.handLength);   // its sound: placeSound, when it lands
				break;
			case "capture":
				e.card.isNewColor = true;
				captures++;
				break;
			case "lines":
				linesRemoved = Math.max(linesRemoved, e.damage);   // its sound comes with its message ("Línea!" / "Plus!")
				break;
			case "combo":
				// the legacy event: only the summary under the counters (the texts "¡PLUS!", "¡SUPER!"... come from the "bonus" events, see js/grafica/fx.js)
				newCombo = {owner: e.owner, combo: e.combo, time: 0, dur: COMBO_TIME};
				comboShown = newCombo;
				break;
			case "fullBoard":
				fullBoard = true;
				showMessage(Game.Image.SPECIAL_FULL);   // sound FULL (with the message)
				break;
			case "pay":
				// al pagar, el maná de sacrificios / Exhumar que aún «vuela» al orbe se da por llegado: si no, el orbe
				// (maná real − pendiente) caería por debajo de lo que había y luego subiría solo (p. ej. 20 → 0 → 4)
				Game.FX.settleMana(e.owner);
				break;
			case "rachaRota":
				// RACHA rota: el aura de la cinta se apaga con un destello breve (el contador vuelve a 0 en el estado)
				rachaRota[e.jugador === Game.PLAYER ? "p" : "o"] = {en: Date.now(), nivel: e.nivel};
				break;
			case "lifeLoss":
				// EXHUMAR (24-nov-2026): cada carta exhumada cuesta vida a quien la exhuma
				Game.FX.lifeLoss(e.owner, e.amount);
				break;
			case "volatile":
				// MANÁ VOLÁTIL: el maná de bonos sin gastar se evapora al terminar su turno
				Game.FX.manaExpired(e.owner, e.amount);
				Game.Sound.play("MANA_FLY");
				break;
			case "sacrifice":
				if (e.exhume) {
					Game.Sound.play("EXHUME");   // la carta sale del cementerio
					break;   // EXHUMAR: its text, mana and bonus sound come from its "bonus" event, not from the normal sacrifice
				}
				if (e.from === "hand")
					swallowFromHand(e.card, e.owner, e.index, side(e.owner).hand.length + 1, undefined);
				showMessage(Game.Image.SPECIAL_SACRIFICE);
				Game.Sound.play("SACRIFICE");
				if (e.mana > 0) {
					Game.Sound.later("MANA_GAIN", SWALLOW_TIME - 30);   // when the card is inside the portal
					Game.FX.manaGain(e.owner, e.mana, SWALLOW_TIME - 30);   // "+N" over the mana orb, which rises then
				}
				if (e.doble)
					Game.FX.sacrificeDouble();   // "Maná X2": solo quien tiene menos vida (SACRIFICE_DOUBLE_ONLY_TRAILING)
				break;
			case "exile":
				lastExiled = e.card;
				if (e.reason === "destierro")
					Game.Sound.play("BANISH");
				break;
			case "draw":
				// the card of the turn (just after TURN_START) or the extra card; the deal of the start has its own sound
				if (e.reason === "turn")
					Game.Sound.later("DRAW", 180);
				else if (e.reason === "extra")
					Game.Sound.play("EXTRA_CARD");
				break;
			case "ability":
				// an ability of a hidden hand (trigger 5) is not shown: it would reveal the card
				if (e.code === 5 && !Game.isHandVisible(e.owner))
					break;
				abilityQueue.push({card: e.card, code: e.code, owner: e.owner, turnos: e.turnos || 0, time: 0});
				abilityHistory.push({n: abilityHistory.length + 1, turn: state.player.turns + state.opponent.turns,
					card: e.card, code: e.code, owner: e.owner, turnos: e.turnos || 0});
				shownAbilityCounts = undefined;
				break;
			case "abilityEnd":
				// the countdown of an ability reached 0: it is written down in the history (no message: nothing to read)
				if (e.code === 5 && !Game.isHandVisible(e.owner))
					break;
				abilityHistory.push({n: abilityHistory.length + 1, turn: state.player.turns + state.opponent.turns,
					card: e.card, code: e.code, owner: e.owner, ended: true});
				shownAbilityCounts = undefined;
				break;
			case "turn":
				Game.Sound.play("TURN_START");
				// every turn starts with the first card of the hand selected (and the cursor on the hand)
				selectedCard = 0;
				selectedPosition = -1;
				clearPinnedCard();
				break;
			case "move":
				// a card from a graveyard to a hand ("A la mano", "A la mano del rival", abilities): it flies from the pile to its slot
				if (e.from === "graveyard" && e.to === "hand") {
					var toHand = side(e.toOwner).hand;
					var hp = Game.handPos(e.toOwner, toHand.length - 1, toHand.length, false);
					Game.FX.flyFromPile(e.card, e.fromOwner, hp.x, hp.y);
				}
				// the selected card of the hand in turn stays inside the hand
				if (e.from === "hand" && e.fromOwner === state.turn && selectedCard >= side(e.fromOwner).hand.length)
					selectedCard = Math.max(side(e.fromOwner).hand.length - 1, 0);
				break;
			}
		}
		if (captures > 0) {
			Card.isColorChange = true;
			Card.animationProgress = 2;
			Game.Sound.later("CAPTURE", 80, 1 + 0.12 * Math.min(captures - 1, 3));   // one sound, stronger with several; just after PLACE
		}
		// message "Línea!" (the bonuses have their own texts, in the queue of js/grafica/fx.js: "¡PLUS!", "¡SUPER!", "¡COMBO!"...)
		if (!fullBoard && linesRemoved >= Game.LINE_LENGTH)
			showMessage(Game.Image.SPECIAL_LINE);
		Game.FX.onEvents(events, state);
		if (Game.Victorias) Game.Victorias.alEventos(events, state);   // VICTORIA_NEXOS / VICTORIA_TRIADA: auras, marcadores y su sonido, a su tiempo
		if (Game.modo === "tutorial")
			Game.Tutorial.alEventos(events, state);   // APRENDER: avanza los pasos y la meta
		if (Game.Consejos && !Game.Banco.mesaPuesta)
			Game.Consejos.alEventos(events, state);   // CONSEJOS DE LA GUÍA: los nuevos esperan a que acabe la animación
		if (Game.Globos) Game.Globos.alEventos(events, state);   // AVENTURA: frases del rival
		if (Game.Progreso)
			Game.Progreso.alEventos(events, state);   // PROGRESIÓN (contra la CPU): sacrificios, vida más baja y, al terminar, récord y logros
		if (Game.Album) Game.Album.alEventos(events, state);   // ÁLBUM: cartas vistas, obtenidas y sus estadísticas (solo observa)
		if (newCombo !== undefined) {
			// the summary appears when the first bonus of the queue does, and stays until the last one arrives
			var plan = Game.FX.bonusPlan();
			if (plan) {
				newCombo.time = -plan.start;
				newCombo.dur = plan.span + COMBO_TIME;
			}
		}
		forceRender = true;
		return ok;
	}

	/** Animation of a card of a hand flying into the "Sacrificios" portal (target undefined) or to a point. */
	function swallowFromHand(card, owner, index, handLength, target) {
		var hp = Game.handPos(owner, index, handLength, index == selectedCard);
		swallows.push({
			card: card,
			owner: owner,
			x: hp.x,
			y: hp.y,
			t: 0,
			target: target
		});
	}

	/**
	 * Plays a card of the hand of the player in turn (the turn ends when the animation finishes).
	 * @return {bool} true if a card was played
	 */
	function playCard(index, position) {
		if (anim !== undefined)
			return false;
		var r = act({type: "play", index: index, position: position});
		if (!r)
			return false;
		if (r === PENDIENTE)
			return true;   // red (invitado): la jugada se aplicará cuando el anfitrión la confirme
		anim = {phase: "placing"};
		selectedCard = 0;
		selectedPosition = -1;
		return true;
	}

	/** Aviso de maná: ms que dura en pantalla y ms mínimos antes de aceptar la repetición (un doble clic no cuenta como confirmación). */
	var AVISO_MANA_MS = 6000, AVISO_MANA_ESPERA = 500;

	/**
	 * Jugada de una PERSONA (teclado, clic o arrastre). Si pagar la carta la deja sin maná y pierde (HELP_MANA_AVISO), la primera vez no se juega:
	 * sale el aviso; repetir la jugada con la misma carta mientras se ve el aviso la hace igual. No usa un diálogo: en red pararía la conexión.
	 * @return {bool} true if a card was played
	 */
	function jugarCarta(index, position) {
		if (Game.settings.HELP_MANA_AVISO === true && anim === undefined && turnHand()[index] !== undefined) {
			var v = Engine.preview(state, index, position);
			if (v && v.valid && v.losesByMana) {
				var clave = state.history.length + "|" + turnHand()[index].uid;
				if (avisoMana === undefined || avisoMana.clave !== clave || avisoMana.t < AVISO_MANA_ESPERA) {
					if (avisoMana === undefined || avisoMana.clave !== clave) {
						avisoMana = {clave: clave, coste: v.cost, mana: side(state.turn).mana, position: position, t: 0};
						Game.Sound.play("WARNING");
					}
					forceRender = true;
					return false;
				}
			}
		}
		avisoMana = undefined;
		return playCard(index, position);
	}

	/** Si el aviso de maná sigue vigente: misma mano y misma carta elegida (sacrificar, exhumar o elegir otra carta lo quita). */
	function avisoManaVigente() {
		if (avisoMana === undefined || !turnoActivo())
			return false;
		var c = turnHand()[selectedCard];
		return avisoMana.t < AVISO_MANA_MS && c !== undefined &&
			avisoMana.clave === state.history.length + "|" + c.uid;
	}

	/** Recuadro del aviso de maná, en la mitad del tablero donde no está la casilla elegida. */
	function drawAvisoMana() {
		var ctx = jaws.context, L = Game.CARD_LENGTH, size = L * 0.105;
		var filas = ["¡Te quedarías sin maná y perderías!", "La carta cuesta " + avisoMana.coste + " y tienes " + avisoMana.mana + ".",
			"Elige otra o sacrifica antes para ganar maná.", "Repite la jugada si quieres hacerla igual."];
		ctx.save();
		if (!Game.settings.REDUCED_FX)
			ctx.globalAlpha = Math.min(avisoMana.t / 120, (AVISO_MANA_MS - avisoMana.t) / 300, 1);
		var w = 0, i;
		for (i = 0; i < filas.length; i++) {
			ctx.font = (i ? "" : "bold ") + (i ? size : size * 1.15) + "px 'Open Sans Light', sans-serif";
			w = Math.max(w, ctx.measureText(filas[i]).width);
		}
		w += L * 0.3;
		var lh = size * 1.5, h = filas.length * lh + L * 0.16;
		var x = jaws.width / 2 - w / 2, y = jaws.height / 2 + (Game.cellY(avisoMana.position) < jaws.height / 2 ? L : -L) - h / 2;
		ctx.fillStyle = "rgba(34, 10, 12, 0.94)";
		ctx.strokeStyle = "#d6483c";
		ctx.lineWidth = Math.max(L * 0.014, 1.5);
		ctx.beginPath();
		if (ctx.roundRect) ctx.roundRect(x, y, w, h, L * 0.05); else ctx.rect(x, y, w, h);
		ctx.fill();
		ctx.stroke();
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		for (i = 0; i < filas.length; i++) {
			ctx.font = (i ? "" : "bold ") + (i ? size : size * 1.15) + "px 'Open Sans Light', sans-serif";
			ctx.fillStyle = (i === 0) ? "#ff9a8c" : (i === 3 ? "#b9a9a4" : "#f3e7d9");
			ctx.fillText(filas[i], jaws.width / 2, y + L * 0.08 + lh * (i + 0.5));
		}
		ctx.restore();
	}

	/** Sacrifices a card of the hand of the player in turn (gives mana; the turn does not end). */
	function sacrificeCard(index) {
		if (!init || anim !== undefined || isGameOver())
			return false;
		if (!confirmNoMoves({type: "sacrifice", index: index}))
			return false;
		var r = act({type: "sacrifice", index: index});
		if (!r)
			return false;
		if (r === PENDIENTE)
			return true;
		selectedCard = Math.min(selectedCard, Math.max(turnHand().length - 1, 0));
		selectedPosition = -1;
		return true;
	}

	/**
	 * SIN JUGADAS (NO_MOVES_LOSS): antes de que una persona sacrifique, destierre o exhume, si con eso se quedaría sin ninguna colocación
	 * legal (Engine.legalPlayAfter), avisa «te quedarías sin jugadas»; si acepta, la acción se hace y pierde. Sin diálogo (pruebas): sigue.
	 * @return {bool} true para seguir con la acción
	 */
	function confirmNoMoves(action) {
		if (!isHumanTurn() || !Engine.rule(Game, "NO_MOVES_LOSS") || Engine.legalPlayAfter(state, action))
			return true;
		if (typeof window === "undefined" || typeof window.confirm !== "function")
			return true;
		return window.confirm("Te quedarías sin jugadas: no podrías colocar ninguna carta y perderías la partida.\n¿Hacerlo de todos modos?");
	}

	/**
	 * RENDIRSE (la confirmación la pide antes Game.Abandonar, js/interfaz/fin_partida.js): el jugador pierde con motivo "rendicion" (acción del motor) y sigue el flujo
	 * normal de fin de partida. Contra la IA se rinde el humano (azul); con dos personas, quien está en turno (en la subasta, quien oferta).
	 * @return {bool} true si se rindió
	 */
	function rendirse() {
		if (!init || isGameOver())
			return false;
		var quien;
		if (Game.modo === "red")
			quien = Game.duenoLocal();   // en red se rinde quien está delante de la pantalla, sea o no su turno
		else if (Game.settings.OPPONENT_AI !== false)
			quien = Game.PLAYER;
		else if (state.phase === "auction")
			quien = (Game.Auction.stage === "rojo") ? Game.OPPONENT : Game.PLAYER;
		else
			quien = state.turn;
		var ok = act({type: "rendirse", player: quien});
		if (ok) Game.Sound.play("SURRENDER");
		if (ok === PENDIENTE)
			return true;   // red (invitado): el anfitrión la aplica y la reenvía
		if (ok) {
			Game.Auction.close();
			if (Game.Menu) Game.Menu.close();
			forceRender = true;
		}
		return ok;
	}

	/** Takes an extra card from the player's own deck (click on the "Mazo" pile or key C). */
	function drawExtraCard() {
		if (!canDrawExtra() || !act({type: "drawExtra"})) {
			Game.Sound.INVALID.play();
			return false;
		}
		return true;   // sound EXTRA_CARD (the "draw" event)
	}

	/** Whether or not the player in turn can take an extra card now (a person, with no animation running). */
	function canDrawExtra() {
		return canAct() && Engine.canDrawExtra(state);
	}

	/**
	 * Banishes ("Destierro") a card of the hand of the player in turn, without mana: it flies to
	 * the "Destierro" button. The turn does not end.
	 */
	function banishFromHand(index) {
		var hand = turnHand();
		if (!canAct() || index < 0 || index >= hand.length)
			return false;
		if (!confirmNoMoves({type: "banish", index: index}))
			return false;
		var ex = getExileArea();
		swallowFromHand(hand[index], state.turn, index, hand.length, {x: ex.x, y: ex.y});
		if (!act({type: "banish", index: index})) {
			swallows.pop();
			return false;
		}
		selectedCard = Math.min(selectedCard, Math.max(hand.length - 1, 0));
		selectedPosition = -1;   // sound BANISH (the "exile" event)
		return true;
	}

	/** Ends the turn (after the animations of the play) and starts the rival's. */
	function endTurn() {
		anim = undefined;
		act({type: "endTurn"});
		timer = 0;
		aiBanishQueue = [];
	}

	// ---------------------------------------------------------------- dibujo

	this.draw = function() {
		if (Game.enMenu || state === undefined)
			return;   // pantalla de título: la partida no se dibuja
		Game.turnNow = state.turn;  // with two people, only the hand of the player in turn is face up (see Game.isHandVisible)
		var playerHand = state.player.hand, opponentHand = state.opponent.hand, board = state.board;

		// card loading
		if (!init) {
			jaws.clear();
			for (var i = 0, len = Math.min(loadCardCount, Game.HAND_SIZE); i < len; i++)
				opponentHand[i].drawInHand(i, false, Game.HAND_SIZE);
			if (loadCardCount >= Game.HAND_SIZE) {
				for (var i = 0, len = loadCardCount - Game.HAND_SIZE; i < len; i++)
					playerHand[i].drawInHand(i, false, Game.HAND_SIZE);
			}

			if (loadCardCount < Game.HAND_SIZE)
				opponentHand[loadCardCount].drawInHand(loadCardOffset, false, Game.HAND_SIZE);
			else if (loadCardCount < Game.HAND_SIZE * 2)
				playerHand[loadCardCount % Game.HAND_SIZE].drawInHand(loadCardOffset, false, Game.HAND_SIZE);
			else if (state.phase !== "auction") {
				// the crystal spins and then points to the player that starts (not with the start auction: it decides)
				Game.Crystal.getSprite(timer, state.turn == Game.PLAYER).drawCentered(jaws.width / 2, jaws.height / 2);
			}
			return;
		}

		if (Game.needsRender) {
			forceRender = true;
			Game.needsRender = false;
		}

		// clear canvas (everything is drawn again in every frame)
		if (!forceRender && isGameOver() && textAlpha >= 1 && anim === undefined && !Game.FX.active())
			return;  // game over: the screen stays as it is
		jaws.clear();

		// tira de luz del lado de quien juega: debajo de las cartas de la mano (14-dic-2026; antes se dibujaba encima)
		if (turnoActivo())
			Game.Hud.dibujarBorde(Game.ladoDerecho(state.turn), Game.Hud.colorDe(state.turn), Game.Hud.pulso());

		// cards (hands)
		Game.playerManaNow = state.player.mana;  // cards whose cost would leave the owner at 0 mana or less (= defeat) show their cost in red
		Game.opponentManaNow = state.opponent.mana;
		var noSelect = (anim !== undefined || isGameOver() || (Game.modo === "red" && !isHumanTurn()));   // red: en el turno del rival no se ve su selección
		var dragging = (drag !== undefined && drag.moved) ? drag.index : -1;
		drawHand(playerHand, (state.turn == Game.PLAYER && !noSelect) ? selectedCard : -1, (state.turn == Game.PLAYER) ? dragging : -1);
		drawHand(opponentHand, (state.turn != Game.PLAYER && !noSelect) ? selectedCard : -1, (state.turn != Game.PLAYER) ? dragging : -1);
		drawManoOscura(Game.PLAYER, playerHand.length);   // la mano de quien espera se ve oscurecida (solo visual)
		drawManoOscura(Game.OPPONENT, opponentHand.length);

		if (Game.Adornos) Game.Adornos.tablero(jaws.context);   // tablero comprado en la Aventura: solo el dibujo
		// living elemental cells (below the cards)
		Game.FX.drawBoardCells(state.elements, board, nexusCells());   // Nexo cells: the tile itself gets a subtle violet tint (elemental cells keep their original look)
		Game.FX.drawAmbient(state.elements, board);
		Game.FX.drawRestricted(shownRestrictedCells());   // option D + SOLO_LOCK: blocked cells (veil + shield) on every turn, also the AI's

		// preview of the play under the mouse (captures, line, damage): below the cards it describes
		var preview = getPreview();
		if (preview !== undefined && Game.settings.HELP_PREVIEW && Game.vistaPreviaPermitida())
			drawPreviewCells(preview);

		Game.Victorias.dibujarRayos(state.rules);   // rayos de luz de las esquinas conquistadas, detrás de las cartas

		// cards (board), and the cards that already left it but are still animated (line, full board)
		for (var i = 0; i < Game.BOARD_CELLS; i++) {
			if (board[i] !== undefined) {
				var squash = Game.FX.squash(i);   // a card that just landed is squashed for a moment (anchored at its bottom edge)
				if (squash !== null) {
					var sqx = Game.cellX(i), sqy = Game.cellY(i) + Game.CARD_LENGTH / 2;
					jaws.context.save();
					jaws.context.translate(sqx, sqy);
					jaws.context.scale(squash.sx, squash.sy);
					jaws.context.translate(-sqx, -sqy);
					board[i].drawOnBoard();
					jaws.context.restore();
				} else
					board[i].drawOnBoard();
			}
		}
		Game.FX.drawGhosts();
		Game.Victorias.dibujarNexos(state.rules, board);   // aura de las esquinas conquistadas (VICTORIA_NEXOS), encima de las cartas

		// side columns: counters (placa + cinta, iluminadas en el turno), deck and graveyard (both sides),
		// "Sacrificios" (right), info box "Habilidad" (left)
		// (aquí `right` es la columna del azul y `left` la del rojo; con la vista invertida de la red están en el lado contrario de la pantalla)
		var right = getSideArea(Game.ladoDerecho(Game.PLAYER)), left = getSideArea(Game.ladoDerecho(Game.OPPONENT));
		// the mana orb shows the mana of the engine minus the bonuses whose particles are still flying (js/grafica/fx.js),
		// so the number rises when each bonus arrives; the real value at once when the game is over
		var shownPlayerMana = state.player.mana - (isGameOver() ? 0 : Game.FX.pendingMana(Game.PLAYER));
		var shownOpponentMana = state.opponent.mana - (isGameOver() ? 0 : Game.FX.pendingMana(Game.OPPONENT));
		drawCounters(right, playerLife(), shownPlayerMana, Game.PLAYER);
		drawCounters(left, opponentLife(), shownOpponentMana, Game.OPPONENT);
		var pg = state.player.graveyard, og = state.opponent.graveyard;
		drawCardPile(pg[pg.length - 1], pg.length, right.pileX, right.pileY, right.pileScale, "Cementerio", right.labelWidth);
		drawCardPile(og[og.length - 1], og.length, left.pileX, left.pileY, left.pileScale, "Cementerio", left.labelWidth);
		var canDraw = canDrawExtra();
		drawDeckPile(state.player.deck.length, right, canDraw && state.turn == Game.PLAYER);
		drawDeckPile(state.opponent.deck.length, left, canDraw && state.turn == Game.OPPONENT);
		drawSacrificeZone(canAct());
		updateExileButton();
		updateAbilityButtons();
		updateGraveyardViewer();
		if (!isGameOver()) {   // «¡3 Nexos! Protege la cuarta esquina» a quien debe proteger, encima de las pilas
			Game.Victorias.dibujarAviso(right.hud, Game.PLAYER, state.rules);
			Game.Victorias.dibujarAviso(left.hud, Game.OPPONENT, state.rules);
		}
		drawSwallows();
		drawDrag();
		if (comboShown !== undefined && comboShown.time >= 0 && !isGameOver())
			drawComboBonus();

		// elements
		if (state.elements !== undefined) {
			for (var i = 0; i < Game.BOARD_CELLS; i++)
				if (!Game.FX.hasGhostAt(i))
					Game.Element.drawOnBoard(state.elements[i], i, board[i]);
		}

		if (Game.settings.FX.INDICADOR_LECTURA !== false)
			Game.Hud.dibujarEsquina(state.esquina);   // esquina de inicio de los efectos (encima de las cartas: siempre visible)

		// continuous abilities ("aura"): trigger 4 on the board and trigger 8 in the graveyards
		for (var a = 0; a < Game.BOARD_CELLS; a++) {
			if (board[a] !== undefined && !board[a].isPlaying()) {
				var turnsLeft = Engine.abilityTurnsLeft(state, board[a]);
				if (turnsLeft > 0)
					drawBoardAura(a, turnsLeft, board[a].turnos);
			}
		}
		drawGraveyardAura(pg, right);
		drawGraveyardAura(og, left);

		// effects over the cards: line glow, cards flying, particles, light pulses, floating numbers
		Game.FX.drawOver();
		if (Game.modo === "tutorial" && !isGameOver())
			drawTutorialHighlight();
		if (preview !== undefined)
			drawPreviewInfo(preview);
		if (Game.Pista && Game.Pista.activa)
			drawPista();
		if (rotulo !== undefined && turnoActivo())   // rótulo breve de inicio de turno: solo dibujo, no bloquea nada
			Game.Hud.dibujarRotulo(rotulo.texto, rotulo.owner, rotulo.t);
		if (avisoManaVigente())
			drawAvisoMana();

		forceRender = false;

		// card hability (info box "Habilidad", bottom-left corner): always shown, empty if no card
		// an activated ability takes the box while it is announced (it no longer covers the board)
		var notice = getAbilityNotice();
		if (jaws.canvas && jaws.canvas.style)
			jaws.canvas.style.cursor = ((notice !== undefined && isOverInfoBox(hoverX, hoverY))) ? "pointer" : "";
		if (notice !== undefined)
			drawInfoBox(notice.text, notice);
		else if (Game.vertical) {
			// pantalla vertical: no hay columna libre; el recuadro sale sobre la franja del rival solo al tocar una carta del tablero o al elegir
			// una de la mano que tenga habilidad
			var vista = getInfoCard();
			if (vista && (vista === pinnedCard || vista.hability) && !(drag !== undefined && drag.moved))
				drawInfoBox(Game.abilityText(vista), undefined, {head: vista.name || "", dim: !vista.hability, card: vista});
		} else {
			var hoverCard = getHoverCard();   // la carta bajo el cursor tiene prioridad: se muestra ampliada junto a su texto
			var infoCard = hoverCard || getInfoCard();
			// the ability text, never the name: a card without ability says so (the name goes on top as a title)
			drawInfoBox(infoCard ? Game.abilityText(infoCard) : "", undefined, infoCard ? {head: infoCard.name || "", dim: !infoCard.hability, card: hoverCard} : undefined);
		}

		// messages ("Línea!", "Plus!", "Super!", "Elemental!", "Combo!", "Sacrificio!", "Lleno!"):
		// not when the game is over, so that the result can be read
		if (isGameOver()) {
			message = undefined;
			messageQueue = [];
			comboShown = undefined;
			abilityQueue = [];
		} else {
			drawMessage();
		}

		// a play is being animated: nothing else to show
		if (anim !== undefined)
			return;

		// game over
		if (isGameOver()) {
			// resultado en el canvas (estilo forja): oro / carmesí / acero; entra con el mismo golpe que los mensajes
			var win = getWinner();
			if (Game.modo === "red" && Game.duenoLocal() === Game.OPPONENT) win = -win;   // red: el invitado (rojo) ve el resultado desde su lado
			Game.FX.drawForgeMessage(seRepite() ? Game.Trama.TEXTO : win > 0 ? "VICTORIA" : win < 0 ? "DERROTA" : "EMPATE",
				Math.min(textAlpha, 1) * 750, 1e9, win > 0 ? "232,184,72" : win < 0 ? "214,44,36" : "206,210,220");
			drawLoseReason();
			return;
		}

		// turn of a person...
		if (isHumanTurn() && turnHand().length > 0 && !(drag !== undefined && drag.moved)) {
			// cursor
			var cursor = Game.Image.CURSOR, curFrames = Game.Image.CURSOR_FRAMES, curFps = Game.settings.FX.CURSOR_FPS;
			if (curFrames !== undefined && curFps > 0 && !Game.settings.REDUCED_FX)
				cursor = curFrames[Math.floor(Date.now() * curFps / 1000) % curFrames.length];
			cursor.alpha = 1;
			if (selectedPosition != -1) {
				if (Game.vertical) {   // sin sitio para el cursor en la primera columna: se marca la casilla
					var sl = Game.CARD_LENGTH * 0.94;
					jaws.context.save();
					jaws.context.strokeStyle = "#ffe066";
					jaws.context.lineWidth = Math.max(Game.CARD_LENGTH * 0.035, 3);
					jaws.context.strokeRect(Game.cellX(selectedPosition) - sl / 2, Game.cellY(selectedPosition) - sl / 2, sl, sl);
					jaws.context.restore();
				} else
					cursor.drawCentered(
						Game.cellX(selectedPosition) - cursor.width,
						Game.cellY(selectedPosition)
					);
				cursor.alpha = 0.5;
			}
			if (!Game.vertical) {   // en vertical la carta elegida ya sobresale hacia el tablero
				var cp = Game.handPos(state.turn, selectedCard, turnHand().length, true);
				cursor.drawAt(cp.x - (Game.CARD_LENGTH * Game.HAND_CARD_SCALE * 0.45) - (cursor.width / 1.25), cp.y);
			}
		}
	}

	// ---------------------------------------------------------------- bucle

	/** BANCO DE PRUEBAS: la IA juega también por la persona («ver el duelo»), con una pausa para que se vea cada jugada. */
	var esperaSola = 0;
	function jugarSola(delta) {
		if (isGameOver() || animacionEnCurso() && !Game.Auction.isBusy()) { esperaSola = 0; return; }
		esperaSola += delta;
		if (esperaSola < 700) return;
		esperaSola = 0;
		if (init && Game.Auction.isBusy()) { if (Game.Auction.stage === "azul") Game.Auction.autoBid(); }
		else if (canAct() && state.turn === Game.PLAYER) keyPress("auto");
	}
	/** BANCO DE PRUEBAS: la partida acaba ya, ganando o perdiendo. @return {bool} true si se pudo */
	this.terminarYa = function(gana) {
		if (!Game.Banco.enPartida() || state === undefined || !init || isGameOver()) return false;
		cancelarIA();
		if (!act({type: "rendirse", player: gana ? Game.OPPONENT : Game.PLAYER})) return false;
		Game.Auction.close();
		forceRender = true;
		return true;
	};
	/** MESA DE EFECTOS (Banco de pruebas): llena el tablero con cartas de los dos mazos y enseña un efecto inventado. La partida no se juega ni se guarda. */
	var mesaCartas, mesaVez = 0;
	function ponerMesa() {
		if (!mesaCartas || mesaCartas.estado !== state) {
			mesaCartas = state.player.deck.splice(-8);
			state.opponent.deck.splice(-8).forEach(function(c, i) { mesaCartas.splice(i * 2 + 1, 0, c); });
			mesaCartas.estado = state;
		}
		mesaCartas.forEach(function(c, p) { c.owner = (p + (p >> 2)) % 2 === 0 ? Game.PLAYER : Game.OPPONENT; c.position = p; c.isNewColor = false; state.board[p] = c; });
	}
	this.efectoDeMesa = function(id) {
		var vez = ++mesaVez, l, partida = state;
		if (!Game.Banco.mesaPuesta || state === undefined || !init) return false;
		Game.FX.clear();
		Game.Sound.cancel();
		message = undefined; messageQueue = [];
		ponerMesa();
		Game.Victorias.sincronizar(state);
		l = id ? Game.Banco.eventosDe(id, mesaCartas) : [];
		l.forEach(function(e) {
			if (e.type === "capture") e.card.owner = e.owner;
			if (e.type === "lines" || e.type === "fullBoard") e.positions.forEach(function(p) { state.board[p] = undefined; });
		});
		handleEvents(l);
		if (l.length) setTimeout(function() { if (vez === mesaVez && state === partida && Game.Banco.mesaPuesta) { ponerMesa(); forceRender = true; } }, 5200 + 700 * l.length);
		return true;
	};

	this.update = function() {
		if (Game.modo === "red") {   // red: latidos, pausa y acciones pendientes (también mientras el anfitrión espera en el título)
			Game.Red.tick();
			if (Game.RedUI) Game.RedUI.actualizar();
		}
		if (Game.enMenu || state === undefined) {
			if (Game.Pista) { Game.Pista.quitar(); Game.Pista.boton(false); }
			return;   // pantalla de título: la partida no avanza
		}
		var delta = jaws.game_loop.tick_duration;
		// PILA DE MANO (15 o más cartas): cambio animado mano <-> pila y carta actual (la elegida, en el turno de una persona)
		if (Game.PilaMano.actualizar(delta, {p: state.player.hand.length, o: state.opponent.hand.length}, state.turn, (init && isHumanTurn()) ? selectedCard : -1))
			forceRender = true;
		actualizarPista();
		if (Game.Banco.auto && Game.Banco.enPartida()) jugarSola(delta);
		if (aiPensando && (isGameOver() || state !== aiPensandoEstado || state.turn !== Game.OPPONENT || !Game.settings.OPPONENT_AI))
			cancelarIA();   // la partida acabó o cambió mientras la IA pensaba

		// tensión de la partida (17-dic-2026, js/juego/tension.js): fases de la música, ritmo y fuerza del tablero (no en Aprender ni al acabar)
		var tension = Game.Tension && Game.modo !== "tutorial";
		if (tension && !isGameOver()) {
			Game.Tension.actualizar(state, delta);
			if (Game.Sound && Game.Sound.pulsoMusica) Game.Sound.pulsoMusica(Game.Tension.fase());
			if (Game.Ambiente) Game.Ambiente.fase(Game.Tension.fase());
		} else if (Game.Tension && !tension) Game.Tension.reiniciar();
		// "Sacrificios" portal, cards being swallowed and messages
		Game.Portal.update(delta);
		// 0 during a hit-stop, a fraction in slow motion; la jugada va algo más pausada al empezar y más rápida en el desenlace
		var fxDelta = Game.FX.step(delta) * (Game.Tension ? Game.Tension.tempo() : 1);
		Game.FX.update(fxDelta, state.elements, state.board);
		if (Game.FX.active())
			forceRender = true;
		if (swallows.length > 0) {
			for (var s = swallows.length - 1; s >= 0; s--) {
				swallows[s].t += delta;
				if (swallows[s].t >= SWALLOW_TIME)
					swallows.splice(s, 1);
			}
			forceRender = true;  // the card crosses the screen: redraw everything
		}
		if (comboShown !== undefined) {
			comboShown.time += delta;
			if (comboShown.time >= comboShown.dur)
				comboShown = undefined;
			forceRender = true;  // drawn on both sides of the screen: redraw everything (also once more to erase it)
		}
		if (abilityQueue.length > 0) {
			if (!abilityQueue[0].sounded && !isGameOver()) {   // it appears in the "Habilidad" box
				abilityQueue[0].sounded = true;
				Game.Sound.play("ABILITY");
			}
			abilityQueue[0].time += delta;
			if (abilityQueue[0].time >= abilityTime())
				abilityQueue.shift();
			forceRender = true;  // shown in the "Habilidad" box, glowing when it arrives: redraw everything (also once more to erase it)
		}
		if (message !== undefined) {
			message.time += delta;
			if (message.time >= message.dur)
			{
				message = (messageQueue.length > 0) ? {img: messageQueue.shift(), time: 0, dur: QUEUED_MESSAGE_TIME} : undefined;
				if (message !== undefined)
					messageSound(message.img);
			}
		}

		// APRENDE TRIKA y CONSEJOS: el globo de la guía actúa cuando no hay animación en marcha
		if (Game.modo === "tutorial")
			Game.Tutorial.tick(delta, animacionEnCurso());
		if (Game.Consejos && !Game.Banco.mesaPuesta)
			Game.Consejos.tick(delta, animacionEnCurso());
		if (Game.Globos) Game.Globos.tick(delta, animacionEnCurso());

		// hability of a clicked board card: stop showing it after INFO_TIME ms
		if (pinnedTimer > 0) {
			pinnedTimer -= delta;
			if (pinnedTimer <= 0)
				clearPinnedCard();
		}

		// HUD fase 2: rótulo de inicio de turno (aparece al empezar cada turno de juego, también el primero), mano oscurecida del que espera
		if (turnoActivo()) {
			var claveTurno = (state.turn ? 1 : 0) + ":" + (state.player.turns + state.opponent.turns);
			if (claveTurno !== turnoRotulado) {
				turnoRotulado = claveTurno;
				rotulo = {owner: state.turn, texto: Game.textoTurno(state.turn), t: 0};
			}
			if (rotulo !== undefined && !rotuloCongelado) {
				rotulo.t += delta;
				if (rotulo.t >= Game.Hud.ROTULO_MS) rotulo = undefined;
			}
			if (rotulo !== undefined)
				forceRender = true;
		}
		if (avisoMana !== undefined) {   // aviso de maná: se va solo, o al cambiar de carta o de mano
			avisoMana.t += delta;
			if (!avisoManaVigente()) avisoMana = undefined;
			forceRender = true;
		}
		var pasoOscuro = delta * OSCURO_MANO / OSCURO_MS;
		["p", "o"].forEach(function(k) {
			var meta = oscuroObjetivo(k === "p" ? Game.PLAYER : Game.OPPONENT), v = manoOscura[k];
			if (v !== meta) {
				manoOscura[k] = (v < meta) ? Math.min(v + pasoOscuro, meta) : Math.max(v - pasoOscuro, meta);
				forceRender = true;
			}
			// alma de turno: aparece sobre la placa de quien juega y se desvanece de la otra (ALMA_MS)
			var metaAlma = (turnoActivo() && state.turn === (k === "p" ? Game.PLAYER : Game.OPPONENT)) ? 1 : 0, va = almaAlfa[k];
			if (va !== metaAlma) {
				almaAlfa[k] = (va < metaAlma) ? Math.min(va + delta / ALMA_MS, metaAlma) : Math.max(va - delta / ALMA_MS, metaAlma);
				forceRender = true;
			}
		});

		// card loading
		if (!init) {
			// sound effect timer
			if (timer > 0) {
				if (timer < 1500)  // "start" sound effect length
					timer += delta;
				else {  // the crystal stopped: start game
					timer = 0;
					init = true;
					Game.Sound.play("START");
				}
				return;
			}

			var targetOffset = loadCardCount % Game.HAND_SIZE;
			if (loadCardOffset > targetOffset)  // the whole deal lasts about the same, whatever the hand size
				loadCardOffset -= delta * Game.handDealSlot() / (1400 / Game.HAND_SIZE);

			// next card
			if (loadCardOffset <= targetOffset) {
				if (++loadCardCount > Game.HAND_SIZE * 2 - 1) {  // finished dealing: the crystal spins
					if (state.phase === "auction") {   // SUBASTA DE INICIO: quien empieza lo decide la subasta, no el cristal (no gira)
						init = true;
						return;
					}
					Game.Sound.play("CRYSTAL");
					timer = 1;
				} else {
					loadCardOffset = Game.handDealSlot();
					Game.Sound.CARD.play();
				}
			}
			return;
		}

		// SUBASTA DE INICIO (regla START_AUCTION): tras repartir, el recuadro de ofertas secretas y la animación del resultado; la partida espera
		if (auctionBusy()) {
			if (!Game.Auction.isBusy()) {
				if (Game.modo === "tutorial" && !Game.Tutorial.subastaLista())
					return;   // Aprende TRIKA: primero se lee el globo de la guía, luego se abre la subasta
				Game.Auction.open();
			}
			Game.Auction.update(delta);
			return;
		}

		// update element animation
		if (state.elements !== undefined)
			Game.Element.update(state.elements);

		// a play in progress: the card rises to the board, then the captures flip, then the turn ends
		if (anim !== undefined) {
			Card.update(fxDelta);
			if (anim.phase === "placing") {
				if (!Card.isCardPlaying) {
					if (state.phase === "placed") {
						if (state.lastPlay !== undefined && state.lastPlay !== null) {   // the card hits the board: sound, squash, dust ring, sparks
							placeSound(state.lastPlay.card, state.lastPlay.position);
							Game.FX.landing(state.lastPlay.position, state.lastPlay.card, state.elements ? state.elements[state.lastPlay.position] : 0);
						}
						act({type: "resolve"});
					}
					anim.phase = "flipping";
				}
			} else if (!Card.isColorChange && !Game.FX.blocking() && (abilityQueue.length === 0 || isGameOver()))
				endTurn();   // the turn ends when every activated ability was shown
			forceRender = true;
			return;
		}

		// game over
		if (isGameOver()) {
			// fade in result (with its sound: against the AI, WIN if blue wins and LOSE if red wins; two people: WIN)
			if (textAlpha === 0) {
				var w = getWinner();
				if (Game.modo === "red" && Game.duenoLocal() === Game.OPPONENT) w = -w;   // red: el invitado (rojo) oye su propio resultado
				Game.Sound.play(w === 0 ? "TIE" : (w > 0 || (!Game.settings.OPPONENT_AI && Game.modo !== "red")) ? "WIN" : "LOSE");
				// música del final (en Aprender sigue la de menú; en empate, la de derrota: nadie ganó)
				var fin = seRepite() ? "" : (w > 0 || (w !== 0 && !Game.settings.OPPONENT_AI && Game.modo !== "red")) ? "victoria" : "derrota";
				if (fin && Game.Sound.musica && Game.modo !== "tutorial")
					Game.Sound.musica(fin);
				if (fin && Game.Ambiente && Game.modo !== "tutorial") Game.Ambiente.final(fin);   // el fondo también
			}
			if (textAlpha < 1) {
				textAlpha += (delta / 750);
				if (textAlpha >= 1) forceRender = true;   // con un fotograma lento pasa de 0 a 1 de golpe: draw() ya no pinta y el resultado no se vería nunca
			} else if (Game.modo === "cpu" && Game.FinPartida && Game.Progreso && Game.Progreso.partida && !Game.FinPartida.visible() && !Game.enMenu) {
				Game.Progreso.alEventos([], state);   // por si el final no pasó por handleEvents: se apunta una sola vez
				Game.FinPartida.mostrar(Game.Progreso.partida.resultado || {ganador: getWinner()}, Game.Progreso.partida.nivel);   // rival, frase, logros y Revancha
			} else if ((Game.modo === "red" || Game.modo === "local") && Game.FinPartida)
				Game.FinPartida.mostrarPersonas();   // Revancha (en red, en la misma sala) y Menú principal
			return;
		}

		// the game waits while activated abilities are being shown (the AI too): a click on the box closes each one
		// (the turn only ends after placing a card: whoever is left without cards in the hand in their own turn
		// loses at once; the engine decides it, see handEmptyLoss in engine.js)
		if (abilityQueue.length > 0)
			return;

		// APRENDE TRIKA: paso «demo» (la guía juega la carta del alumno) y rival quieto mientras hay un globo por leer, un fallo o la escena ya terminó
		if (Game.modo === "tutorial") {
			var demo = Game.Tutorial.demo();
			if (demo && state.turn == Game.PLAYER && anim === undefined) {
				demoTimer += delta;
				if (demoTimer >= DEMO_MS) {
					demoTimer = 0;
					var di = -1;
					for (var dh = 0; dh < state.player.hand.length; dh++)
						if (state.player.hand[dh].id === demo.jugar) { di = dh; break; }
					if (di >= 0) {
						selectedCard = di;
						playCard(di, demo.casilla - 1);
					}
				}
				return;
			}
			demoTimer = 0;
			if (state.turn == Game.OPPONENT && Game.Tutorial.congelado())
				return;
		}

		// the opponent's AI was turned off in the middle of its move: a person plays now
		if (state.turn == Game.OPPONENT && !Game.settings.OPPONENT_AI && (timer > 0 || aiBanishQueue.length > 0 || aiExhumeQueue.length > 0)) {
			aiReset();
			selectedCard = 0;
		}

		// opponent turn (its AI)
		if (state.turn == Game.OPPONENT && Game.settings.OPPONENT_AI && !Game.Banco.mesaPuesta) {
			var opponentHand = state.opponent.hand;
			if (timer == 0 && !aiPensando) {  // calculate next move (the AI may sacrifice cards first)
				aiUpdate(opponentAI, Game.OPPONENT, true);
				var guion = (Game.modo === "tutorial") ? Game.Tutorial.jugadaRival(state) : null;   // APRENDER: la jugada del guion sustituye a la de la IA
				if (guion) {
					if (opponentAI.pensando) opponentAI.cancelar();
					opponentAI.nextCard = opponentHand[guion.index];
					opponentAI.nextPosition = guion.position;
					opponentAI.exhume = [];
					opponentAI.banish = [];
				}
				if (opponentAI.pensando) {   // NIVELES: la búsqueda sigue en los próximos fotogramas
					aiPensando = true;
					aiPensandoEstado = state;
					aiPensandoLen = state.history.length;
					aiPensandoT0 = Date.now();
					return;
				}
				aiDescuento = 0;
				aiExhumeQueue = opponentAI.exhume.slice();
				aiBanishQueue = opponentAI.banish.slice();
				aiBanishTimer = 0;
				timer += delta;
			} else if (aiPensando) {
				if (state.history.length !== aiPensandoLen) {   // el estado cambió (p. ej. F1): lo calculado ya no vale, se vuelve a pensar
					cancelarIA();
					return;
				}
				if (!opponentAI.paso(Math.max(AI_PASO_MS, Math.min(AI_PASO_MAX, 0.6 * delta))))
					return;
				aiPensando = false;
				// lo pensado se descuenta de la pausa visual, sin bajar de ~400 ms
				aiDescuento = Math.min(Date.now() - aiPensandoT0, WAIT_TIME - 400);
				aiExhumeQueue = opponentAI.exhume.slice();
				aiBanishQueue = opponentAI.banish.slice();
				aiBanishTimer = 0;
				timer = Math.max(delta, aiDescuento);
			} else if (aiExhumeQueue.length > 0) {  // EXHUMAR the cards it chose (the same actions and effects as a person)
				aiBanishTimer += delta;
				if (aiBanishTimer >= AI_BANISH_WAIT) {
					aiBanishTimer = 0;
					var gy = state.opponent.graveyard.indexOf(aiExhumeQueue.shift());
					if (gy >= 0)
						act({type: "exhume", index: gy});
				}
			} else if (aiBanishQueue.length > 0) {  // sacrifice a card to recover mana
				var target = opponentHand.indexOf(aiBanishQueue[0]);
				if (target === -1)
					aiBanishQueue.shift();
				else if (selectedCard != target) {  // move the selection to the card
					aiBanishTimer += delta;
					if (aiBanishTimer >= AI_BANISH_STEP) {
						aiBanishTimer = 0;
						selectedCard += (selectedCard < target) ? 1 : -1;
					}
				} else {  // wait a moment and put it in the "Sacrificios"
					aiBanishTimer += delta;
					if (aiBanishTimer >= AI_BANISH_WAIT) {
						aiBanishTimer = 0;
						sacrificeCard(target);
						aiBanishQueue.shift();
					}
				}
				if (aiBanishQueue.length < 1) {  // done: now select the card to play
					selectedCard = 0;
					timer = Math.max(1, aiDescuento);
				}
			} else if (opponentAI.nextCard === undefined) {  // no card can be played: it ran out of options
				timer = 0;
			} else if (timer < WAIT_TIME) {  // delay, move card
				var nextIndex = opponentHand.indexOf(opponentAI.nextCard);
				if (selectedCard < nextIndex &&
					timer >= (selectedCard + 1) * WAIT_TIME / (nextIndex + 1))
					selectedCard++;
				timer += delta;
			} else {  // play card
				playCard(opponentHand.indexOf(opponentAI.nextCard), opponentAI.nextPosition);
				timer = 0;
			}
			return;
		}
	}

	// ---------------------------------------------------------------- teclado

	/**
	 * Handles key press events.
	 * @param {string} key the key pressed
	 */
	function keyPress(key) {
		if (Game.enMenu || state === undefined)
			return;   // las teclas son del menú principal
		// fuera del modo de pruebas no hay carta extra ni asistencia de la IA (F1)
		if ((key === "draw" || key === "auto") && !Game.esPruebas() && !(key === "auto" && Game.Banco.enPartida()))   // en el Banco de pruebas, F1 sí
			return;
		if ((isGameOver() &&
			textAlpha >= 1 && anim === undefined && key == "select")) {
			reiniciarOSalir(true);
			return;
		}

		// an activated ability is being shown: Z / Enter closes it (the next one follows)
		if (key == "select" && dismissAbility())
			return;

		// APRENDE TRIKA: Z / Enter pasa el globo informativo
		if (key == "select" && Game.modo === "tutorial" && !(document.activeElement && document.activeElement.tagName === "BUTTON") && Game.Tutorial.siguiente())
			return;   // (con un botón enfocado, Enter ya lo pulsa el navegador)

		// SUBASTA DE INICIO: F1 elige con la IA la oferta del jugador que está escribiendo
		if (key === "auto" && init && Game.Auction.isBusy()) {
			if (!Game.esPruebas() && !Game.Banco.enPartida()) return;   // la asistencia F1 es solo de Pruebas
			Game.Auction.autoBid();
			return;
		}

		// not a human turn
		if (!canAct())
			return;
		var hand = turnHand();
		// vista invertida (red): las flechas mueven el cursor del tablero en pantalla, que está girado 180 grados
		if (Game.tableroGirado() && selectedPosition != -1)
			key = {up: "down", down: "up", left: "right", right: "left"}[key] || key;

		switch (key) {
		case "down":
			if (selectedPosition == -1 && pilaTurno()) {
				moverPila(state.turn, 1, true);   // pila de mano: en el orden de la pila
			} else if (selectedPosition == -1) {
				selectedCard = (selectedCard + 1) % hand.length;
				clearPinnedCard();
				Game.Sound.play("PICK");
			} else {
				if (selectedPosition < Game.BOARD_CELLS - Game.BOARD_SIZE) {
					selectedPosition += Game.BOARD_SIZE;
					Game.Sound.SELECT.play();
				}
			}
			break;
		case "up":
			if (selectedPosition == -1 && pilaTurno()) {
				moverPila(state.turn, -1, true);
			} else if (selectedPosition == -1) {
				var len = hand.length;
				selectedCard = (selectedCard + (len - 1)) % len;
				clearPinnedCard();
				Game.Sound.play("PICK");
			} else {
				if (selectedPosition >= Game.BOARD_SIZE) {
					selectedPosition -= Game.BOARD_SIZE;
					Game.Sound.SELECT.play();
				}
			}
			break;
		case "left":
			if (selectedPosition != -1 && selectedPosition % Game.BOARD_SIZE != 0) {
				selectedPosition--;
				Game.Sound.SELECT.play();
			} else if (selectedPosition == -1 && pilaTurno())
				moverPila(state.turn, -1, false);   // pila de mano: ← → recorren las cartas (con el cursor en el tablero mueven el cursor)
			break;
		case "right":
			if (selectedPosition != -1 && selectedPosition % Game.BOARD_SIZE != Game.BOARD_SIZE - 1) {
				selectedPosition++;
				Game.Sound.SELECT.play();
			} else if (selectedPosition == -1 && pilaTurno())
				moverPila(state.turn, 1, false);
			break;
		case "ordenar":
			if (pilaTurno()) {
				Game.PilaMano.ciclarOrden();
				Game.Sound.play("PICK");
				forceRender = true;
			}
			break;
		case "select":
			if (selectedPosition == -1) {
				selectedPosition = Game.CENTER_CELL;
				Game.Sound.SELECT.play();
			} else if (state.board[selectedPosition] !== undefined) {
				// a card is already there: show its hability
				pinCard(selectedPosition);
				Game.Sound.SELECT.play();
			} else {
				if (jugarCarta(selectedCard, selectedPosition))
					Game.Sound.SELECT.play();
				else
					Game.Sound.INVALID.play();
			}
			break;
		case "unselect":
			if (selectedPosition != -1) {
				selectedPosition = -1;
				Game.Sound.BACK.play();
			}
			break;
		case "draw":
			// take an extra card (the turn does not end)
			drawExtraCard();
			break;
		case "sacrifice":
			// put the selected card in the "Sacrificios" box (the turn does not end)
			sacrificeCard(selectedCard);
			break;
		case "auto":
			// AI assistance: the AI of the player in turn makes the move
			var mine = (state.turn == Game.PLAYER);
			var ai = mine ? playerAI : opponentAI;
			if (anim !== undefined || isGameOver() || abilityQueue.length > 0)
				break;   // an animation or an ability is being shown: the AI waits (as for a person)
			if (state.turn == Game.OPPONENT && Game.settings.OPPONENT_AI)
				aiReset();   // F1 plays for the opponent: its own AI must not go on with a plan made for another state
			aiUpdate(ai, state.turn);
			// mana actions in the order the AI expects: EXHUME its graveyard, sacrifice from the hand, play
			for (var x = 0; x < ai.exhume.length && !isGameOver(); x++) {
				var gi = side(state.turn).graveyard.indexOf(ai.exhume[x]);
				if (gi >= 0)
					act({type: "exhume", index: gi});
			}
			for (var b = 0; b < ai.banish.length; b++)
				sacrificeCard(hand.indexOf(ai.banish[b]));
			if (!isGameOver() && ai.nextCard !== undefined) {
				selectedCard = hand.indexOf(ai.nextCard);
				selectedPosition = ai.nextPosition;
				playCard(selectedCard, selectedPosition);
			}
			Game.Sound.SELECT.play();
			break;
		}
	}
	function keySelect() { keyPress("select"); }
	function keyUnselect() { keyPress("unselect"); }
	function keyUp() { keyPress("up"); }
	function keyDown() { keyPress("down"); }
	function keyLeft() { keyPress("left"); }
	function keyRight() { keyPress("right"); }
	function keySacrifice() { keyPress("sacrifice"); }
	function keyOrdenar() { keyPress("ordenar"); }

	// ---------------------------------------------------------------- pila de mano (15 o más cartas; geometría y dibujo en js/grafica/pila_mano.js)

	/** La mano de quien está en turno es una pila completa y se ve (la oculta nunca se recorre). */
	function pilaTurno() {
		return Game.PilaMano.fija(state.turn) && Game.isHandVisible(state.turn);
	}

	/** Se puede recorrer la pila de `owner`: se ve, y es de quien actúa ahora o la propia mientras espera. */
	function pilaExplorable(owner) {
		return init && !isGameOver() && Game.PilaMano.fija(owner) && Game.isHandVisible(owner) && (owner === state.turn ? canAct() : owner === Game.duenoLocal());
	}

	/** Dueño de la pila (completa y explorable) bajo un punto, o null. */
	function pilaBajo(x, y, margen) {
		var owners = [Game.PLAYER, Game.OPPONENT];
		for (var i = 0; i < owners.length; i++)
			if (pilaExplorable(owners[i]) && Game.PilaMano.dentro(owners[i], x, y, margen)) return owners[i];
		return null;
	}

	/** Pasa a la carta `delta` puestos más allá en el orden de la pila (con vuelta si `envolver`). En el turno de una persona es la carta elegida. */
	function moverPila(owner, delta, envolver) {
		var indice = Game.PilaMano.destino(owner, delta, envolver);
		if (indice < 0 || indice === Game.PilaMano.actual(owner))
			return false;
		if (owner === state.turn) {
			if (!canAct())
				return false;
			selectedCard = indice;
			clearPinnedCard();
		}
		Game.PilaMano.fijar(owner, indice);
		Game.Sound.play("PICK");
		forceRender = true;
		return true;
	}

	/** Lleva la pila de quien está en turno a la carta `indice` (la Pista, el botón «Carta sugerida»). */
	function irACarta(indice) {
		if (!pilaTurno() || indice < 0 || indice >= turnHand().length || !canAct())
			return false;
		selectedCard = indice;
		Game.PilaMano.fijar(state.turn, indice);
		clearPinnedCard();
		forceRender = true;
		return true;
	}

	/** Botón de la pila (orden o carta sugerida) bajo un punto: lo acciona. @return {bool} true si había uno */
	function pilaBoton(x, y) {
		var owners = [Game.PLAYER, Game.OPPONENT];
		for (var i = 0; i < owners.length; i++) {
			var id = Game.isHandVisible(owners[i]) ? Game.PilaMano.botonEn(owners[i], x, y) : null;
			if (id === null)
				continue;
			if (id === "sugerida")
				irACarta(Game.PilaMano.sugerida());
			else if (id === "ant" || id === "sig") {
				if (pilaExplorable(owners[i])) moverPila(owners[i], id === "sig" ? 1 : -1, false);
				forceRender = true;
				return true;   // (moverPila ya suena)
			} else
				Game.PilaMano.ordenar(id);
			Game.Sound.play("PICK");
			forceRender = true;
			return true;
		}
		return false;
	}

	/** Cursor sobre la pila: cada ~7 % de casilla que lo recorres en su eje pasa a la carta siguiente (o a la anterior). */
	function recorrerPilaConCursor(x, y) {
		var o = pilaBajo(x, y, 0);
		if (o === null) {
			pilaUlt = null;
			return;
		}
		var v = Game.vertical ? x : y, paso = Game.CARD_LENGTH * 0.07;
		if (pilaUlt === null || pilaUlt.o !== o) {
			pilaUlt = {o: o, v: v};
			return;
		}
		var d = (v - pilaUlt.v) / paso, n = d < 0 ? Math.ceil(d) : Math.floor(d);
		if (n !== 0) {
			pilaUlt.v += n * paso;
			moverPila(o, n, false);
		}
	}

	/** Rueda del ratón sobre la pila: una carta por muesca. */
	function rueda(e) {
		if (!init || Game.enMenu || state === undefined || (e && e.target && jaws.canvas && e.target !== jaws.canvas))
			return;
		var o = pilaBajo(jaws.mouse_x, jaws.mouse_y, Game.CARD_LENGTH * 0.2);
		if (o === null)
			return;
		if (e.preventDefault) e.preventDefault();
		moverPila(o, e.deltaY > 0 ? 1 : -1, false);
	}
	function keyDraw() { keyPress("draw"); }
	function keyAuto() {
		if (Game.Historial) Game.Historial.asistencia = true;   // el historial distingue las jugadas de F1
		try { keyPress("auto"); } finally { if (Game.Historial) Game.Historial.asistencia = false; }
	}
	function keyRestart() {
		if (Game.enMenu || state === undefined || Game.modo === "red") return;
		if (Game.modo !== "pruebas" && Game.modo !== "tutorial") return;   // reiniciar (F5) es de Pruebas; Aprender reintenta la escena
		if (Game.modo === "tutorial") Game.Tutorial.reintentar();   // Aprende TRIKA: reinicia la escena, no la lección
		else restart(true);
	}
	/** Fin de la partida (clic / Z): se vuelve a empezar; con recuadro final (cpu, red, dos jugadores) se sigue con sus botones (Z / Enter = Revancha). */
	function reiniciarOSalir(porTecla) {
		if (Game.modo === "tutorial")
			return;
		if (Game.modo === "red") {
			if (porTecla && Game.FinPartida && Game.FinPartida.visible()) Game.FinPartida.accion("revancha");
			return;
		}
		if (Game.FinPartida && Game.FinPartida.visible() && !porTecla)
			return;
		if (Game.FinPartida) Game.FinPartida.ocultar();   // APRENDE TRIKA: sin «clic para reiniciar»; se sigue desde el globo de la guía (Reintentar, Siguiente, Salir)
		restart(true);
	}

	// ---------------------------------------------------------------- ratón

	/**
	 * Handles mouse press events.
	 */
	function mousePressed(e) {
		// clicks on the menu or on the card lists are not for the board
		if (e && e.target && jaws.canvas && e.target !== jaws.canvas)
			return;

		// only allow left click
		var left = (function(e) {
		    if ("buttons" in e)
		        return e.buttons === 1;
		    else if ("which" in e)
		        return e.which === 1;
		    else
		        return e.button === 1;
		})(e || window.event);
		if (!left)
			return;

		// deck, graveyard and "Destierro" piles: take an extra card / show their cards (at any moment)
		if (init) {
			var pile = getPileAt(jaws.mouse_x, jaws.mouse_y);
			if (pile !== undefined && pile.kind === "deck") {
				// the deck of the player in turn: take an extra card (the deck of the other player does nothing)
				if (pile.owner === state.turn && !isGameOver())
					keyPress("draw");
				else
					Game.Sound.INVALID.play();
				return;
			}
			if (pile !== undefined) {
				if (Game.Viewer)
					Game.Viewer.open(pile.kind, pile.owner);
				return;
			}
		}

		// restart game
		if (isGameOver() &&
			textAlpha >= 1 && anim === undefined) {
			reiniciarOSalir();
			return;
		}

		if (!init || isGameOver())
			return;

		// click on the "Habilidad" box while it shows an activated ability: close it (the next one follows)
		if (abilityQueue.length > 0 && isOverInfoBox(jaws.mouse_x, jaws.mouse_y)) {
			dismissAbility();
			return;
		}

		var x = jaws.mouse_x;
		var y = jaws.mouse_y;

		// APRENDE TRIKA, paso «tocar»: la casilla tocada cuenta como acierto o fallo (el clic sigue su curso normal si acierta)
		if (Game.modo === "tutorial" && Game.Tutorial.seg && Game.Tutorial.clase() === "tocar" && getBoardPosition(x, y) !== -1) {
			if (Game.Tutorial.tocar(getBoardPosition(x, y)) === "mal")
				return;
		}

		// click on a card of the board: show its hability for INFO_TIME ms
		// (allowed at any moment, even while the opponent is playing)
		var clickedPosition = getBoardPosition(x, y);
		if (clickedPosition !== -1 && state.board[clickedPosition] !== undefined) {
			pinCard(clickedPosition);
			Game.Sound.SELECT.play();
			return;
		}

		// PILA DE MANO: botones de orden y «carta sugerida» (también mientras espera el turno propio)
		if (pilaBoton(x, y))
			return;

		// not a human turn
		if (!canAct())
			return;
		var hand = turnHand();

		// "Sacrificios" box: sacrifice the selected card
		var zone = getSacrificeArea();
		if (x >= zone.x && x < zone.x + zone.w && y >= zone.y && y < zone.y + zone.h) {
			sacrificeCard(selectedCard);
			return;
		}

		// hand of the player in turn (the selected card is drawn on top of the others, so it is tested first)
		var index = cartaEnMano(state.turn, x, y);
		if (index !== -1) {
			// the card can be dragged (see mouseReleased); a click without moving works as before
			drag = {index: index, wasSelected: (selectedCard == index), x0: x, y0: y, moved: false, pila: Game.PilaMano.fija(state.turn), toque: toqueActual, scrub: false, asoma: Game.PilaMano.fija(state.turn) && index !== Game.PilaMano.actual(state.turn)};
			if (selectedCard != index) {
				selectedCard = index;
				Game.PilaMano.fijar(state.turn, index);   // pila de mano: ya es la carta actual, sin esperar al siguiente cuadro
				selectedPosition = -1;
				clearPinnedCard();
				Game.Sound.play("PICK");
			}
			return;
		}

		// board
		if (clickedPosition !== -1) {
			if (selectedPosition != clickedPosition) {
				selectedPosition = clickedPosition;
				Game.Sound.SELECT.play();
			} else if (jugarCarta(selectedCard, clickedPosition))
				Game.Sound.SELECT.play();
			else
				Game.Sound.INVALID.play();
			return;
		}
	}

	/**
	 * Índice de la carta de la mano de `owner` bajo un punto, o -1. De la de arriba (la seleccionada, dibujada encima) hacia abajo.
	 */
	function cartaEnMano(owner, x, y) {
		if (Game.PilaMano.fija(owner))   // pila de mano: la carta actual y las que asoman a sus lados
			return Game.PilaMano.cartaEn(owner, x, y);
		var n = side(owner).hand.length, sel = (state.turn == owner && selectedCard >= 0 && selectedCard < n) ? selectedCard : -1;
		var hl = Game.CARD_LENGTH * Game.handEscala(owner);
		for (var k = (sel === -1) ? n - 1 : n; k >= 0; k--) {
			var i = (k === n) ? sel : k;
			if (k === sel) continue;
			var p = Game.handPos(owner, i, n, i === sel);
			if (x >= p.x - hl / 2 && x < p.x + hl / 2 && y >= p.y - hl / 2 && y < p.y + hl / 2)
				return i;
		}
		return -1;
	}

	/**
	 * Mouse moved: a card pressed in the hand starts to be dragged when it moves a few pixels.
	 */
	function mouseMoved() {
		hoverX = jaws.mouse_x;
		hoverY = jaws.mouse_y;
		if (drag === undefined) {
			if (!toqueActual && init && state !== undefined)
				recorrerPilaConCursor(hoverX, hoverY);   // pila de mano: pasar el cursor por la pila recorre las cartas
			return;
		}
		var dx = jaws.mouse_x - drag.x0, dy = jaws.mouse_y - drag.y0;
		if (drag.pila && drag.toque && drag.asoma && !drag.moved) {
			// pantalla táctil: deslizar a lo largo de la pila desde una carta que ASOMA la recorre (desde la carta actual, arrastra la carta: el portal puede estar en ese eje)
			var eje = Game.vertical ? dx : dy, perp = Game.vertical ? dy : dx;
			if (!drag.scrub && (dx * dx + dy * dy) > 64 && Math.abs(eje) > Math.abs(perp) * 1.2) {
				drag.scrub = true;
				drag.v = Game.vertical ? jaws.mouse_x : jaws.mouse_y;
			}
			if (drag.scrub) {
				var v = Game.vertical ? jaws.mouse_x : jaws.mouse_y, d = (v - drag.v) / (Game.CARD_LENGTH * 0.12), n = d < 0 ? Math.ceil(d) : Math.floor(d);
				if (n !== 0) {
					drag.v += n * Game.CARD_LENGTH * 0.12;
					moverPila(state.turn, n, false);
					drag.index = Game.PilaMano.actual(state.turn);
				}
				return;
			}
		}
		if (!drag.moved && (dx * dx + dy * dy) > 64) {
			drag.moved = true;
			if (drag.wasSelected) Game.Sound.play("PICK");   // si no, ya sonó al pulsarla
		}
	}

	/**
	 * Mouse released: drops the dragged card on "Sacrificios" (sacrifice: gives mana), "Destierro"
	 * (banish: no mana) or an empty cell of the board (plays it). Without moving it is a click
	 * on the card: a second click on the selected card shows/hides the cursor on the board.
	 */
	function mouseReleased() {
		var d = drag;
		drag = undefined;
		if (d === undefined || !canAct() || d.scrub)
			return;
		if (!d.moved) {
			if (d.wasSelected) {
				if (selectedPosition == -1) {
					selectedPosition = Game.CENTER_CELL;
					Game.Sound.SELECT.play();
				} else {
					selectedPosition = -1;
					Game.Sound.BACK.play();
				}
			}
			return;
		}
		var target = getDropTarget(jaws.mouse_x, jaws.mouse_y);
		if (target === undefined) {
			if (restrictedCells().indexOf(getBoardPosition(jaws.mouse_x, jaws.mouse_y)) >= 0)
				Game.Sound.INVALID.play();   // dropped on a cell forbidden by option D: the card goes back to the hand
			else
				Game.Sound.play("DRAG_BACK");
			return;
		}
		if (target.kind === "sacrifice")
			sacrificeCard(d.index);
		else if (target.kind === "exile")
			banishFromHand(d.index);
		else if (target.kind === "cell") {
			selectedCard = d.index;
			if (jugarCarta(d.index, target.position))
				Game.Sound.SELECT.play();
			else
				Game.Sound.INVALID.play();
		}
	}

	/**
	 * Returns the place under a point where a dragged card can be dropped:
	 * {kind: "sacrifice" | "exile" | "cell", x, y, w, h, position (cell)} or undefined.
	 */
	function getDropTarget(x, y) {
		var L = Game.CARD_LENGTH;
		var zone = getSacrificeArea();
		if (x >= zone.x && x < zone.x + zone.w && y >= zone.y && y < zone.y + zone.h)
			return {kind: "sacrifice", x: zone.x, y: zone.y, w: zone.w, h: zone.h};
		var ex = getExileArea();
		var m = L * 0.15;  // a little margin around the button
		if (Game.settings.GRAVEYARD_ACTIONS !== false && x >= ex.left - m && x < ex.left + ex.w + m && y >= ex.top - m && y < ex.top + ex.h + m)
			return {kind: "exile", x: ex.left - m / 2, y: ex.top - m / 2, w: ex.w + m, h: ex.h + m};
		var pos = getBoardPosition(x, y);
		if (pos !== -1 && state.board[pos] === undefined && restrictedCells().indexOf(pos) < 0)   // a cell forbidden by option D is not a drop target
			return {kind: "cell", position: pos, x: Game.cellX(pos) - L / 2, y: Game.cellY(pos) - L / 2, w: L, h: L};
		return undefined;
	}

	/**
	 * Returns the board position (0 to BOARD_CELLS - 1) under a point of the
	 * canvas, or -1 if the point is outside the board.
	 */
	function getBoardPosition(x, y) {
		var centerX = jaws.width / 2;
		var centerY = jaws.height / 2;
		var half = Game.CARD_LENGTH * Game.BOARD_SIZE / 2;
		if (x < centerX - half || x >= centerX + half || y < centerY - half || y >= centerY + half)
			return -1;
		return Game.casillaVista(Math.floor((x - (centerX - half)) / Game.CARD_LENGTH) +
			Math.floor((y - (centerY - half)) / Game.CARD_LENGTH) * Game.BOARD_SIZE);   // vista invertida (red): la casilla de pantalla es la opuesta
	}

	// ---------------------------------------------------------------- partida

	/**
	 * Scales the board picture (body background, img/board-mat.jpg) to the board: its grid
	 * takes 80 % of the height of the picture.
	 */
	function fitBoardMat() {
		var px = Math.round(Game.CARD_LENGTH * Game.BOARD_SIZE / 0.8);
		document.body.style.backgroundSize = "auto " + px + "px";
		if (Game.Ambiente) Game.Ambiente.ajustar(px, jaws.height);   // el tablero recortado de los fondos pintados, igual
	}

	/**
	 * Tamaño del lienzo. jaws.width / jaws.height son siempre px de CSS (los del ratón); en pantallas táctiles de alta densidad el lienzo tiene más
	 * píxeles (hasta 2 por px) para que no se vea borroso.
	 */
	function ajustarLienzo() {
		var tactil = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
		var d = tactil ? Math.max(1, Math.min(window.devicePixelRatio || 1, 2)) : 1, c = jaws.canvas;
		Game.tactil = tactil;
		Game.densidad = d;
		jaws.width = window.innerWidth;
		jaws.height = window.innerHeight;
		c.width = Math.round(jaws.width * d);
		c.height = Math.round(jaws.height * d);
		if (c.style) {
			c.style.width = jaws.width + "px";
			c.style.height = jaws.height + "px";
		}
		if (document.documentElement && document.documentElement.style)   // la imagen del tablero es el fondo de la página: mismo alto que el lienzo para que coincidan los centros
			document.documentElement.style.height = document.body.style.height = jaws.height + "px";
		if (d > 1)
			jaws.context.setTransform(d, 0, 0, d, 0, 0);
		if (jaws.useSmoothScaling) jaws.useSmoothScaling();
	}

	/**
	 * Pantallas táctiles: un dedo hace de ratón (tocar = clic; arrastrar una carta de la mano). Se anulan los eventos de ratón que el navegador
	 * inventa después de cada toque.
	 */
	function escucharToques() {
		var c = jaws.canvas;
		if (!c || !c.addEventListener) return;
		var mover = function(e) {
			var t = e.changedTouches[0], r = c.getBoundingClientRect();
			jaws.mouse_x = t.clientX - r.left;
			jaws.mouse_y = t.clientY - r.top;
		};
		var opciones = {passive: false};
		c.addEventListener("touchstart", function(e) {
			e.preventDefault();
			if (e.touches.length > 1) return;
			if (Game.Menu) Game.Menu.close();
			mover(e);
			toqueActual = true;   // la pila de mano distingue deslizar (recorrer) de arrastrar
			mousePressed({target: c, buttons: 1});
		}, opciones);
		c.addEventListener("touchmove", function(e) { e.preventDefault(); mover(e); mouseMoved(); }, opciones);
		c.addEventListener("touchend", function(e) { e.preventDefault(); mover(e); mouseReleased(); toqueActual = false; hoverX = hoverY = -1; }, opciones);
		c.addEventListener("touchcancel", function() { drag = undefined; toqueActual = false; hoverX = hoverY = -1; }, opciones);
	}

	/**
	 * Handles window resize events.
	 */
	function resize() {
		// set new window dimensions
		ajustarLienzo();

		// set new card length
		Game.CARD_LENGTH = Game.getCardLength();
		fitBoardMat();
		if (state === undefined)
			return;   // todavía no hay partida (pantalla de título)

		// resize all images
		var p = state.player, o = state.opponent;
		var liveCards = p.hand.concat(o.hand, p.graveyard, o.graveyard, p.exile, o.exile, p.deck, o.deck);
		for (var i = 0; i < Game.BOARD_CELLS; i++) {
			if (state.board[i] !== undefined)
				liveCards.push(state.board[i]);
		}
		for (var i = 0, len = liveCards.length; i < len; i++)
			liveCards[i].resize();
		Game.Image.resize();

		// force full render
		forceRender = true;
	}

	/**
	 * Starts a new game: the engine shuffles the decks, deals the hands and sorts out who starts;
	 * this layer animates the deal. Game.settings.SEED (or ?seed=N in the URL) repeats an exact game.
	 * @param {bool} newHand whether or not to animate the deal
	 */
	function restart(newHand) {
		// MÚSICA POR PISTAS: cada partida nueva, otra pista de partida; el modo Aprender mantiene la tranquila de menú
		if (Game.Sound && Game.Sound.musica) Game.Sound.musica(Game.modo === "tutorial" ? "menu" : "partida");
		var options = {
			rules: Game,
			seed: (Game.modo === "red" && semillaRed !== undefined) ? semillaRed : Game.settings.SEED,   // red: la semilla la fija el anfitrión
			makeCard: function(data) { return new Card(data); }
		};
		// RANDOM_DECKS (settings.js): mazos aleatorios del catálogo con la semilla de la partida; con DECK_MODE "mazo" (por defecto) cada
		// jugador recibe uno de los 100 mazos hechos (Engine.mazoHecho), con "set" uno sorteado de un set (Engine.setDeck), con "random" cartas de todo el catálogo (Engine.randomDeck);
		// maná <= MAX_DECK_MANA y sin repetidas. false: los de js/datos/deck1.js y js/datos/deck2.js
		if (Game.settings.RANDOM_DECKS && Game.CARTAS && Game.CARTAS.length)
			options.catalog = Game.CARTAS;
		else
			options.decks = {player: Game.playerCardData, opponent: Game.opponentCardData};
		// MAZOS PROPIOS (pantalla «Mazos», 11-dic-2026): el azul usa tu mazo activo (CPU y dos jugadores; el rojo, el elegido o aleatorio);
		// en red cada jugador juega con el suyo, ya validado por el anfitrión (config.mazos). Ilegal o sin mazo = aleatorio como siempre.
		var avisosMazo = [];
		if (Game.modo === "red") {
			if (mazosRed) options.mazosIds = {player: mazosRed.player || null, opponent: mazosRed.opponent || null};
			var miLado = (Game.Red.sesion && !Game.Red.sesion.anfitrion) ? "opponent" : "player";
			(avisosRed || []).forEach(function(a) { if (a.lado === miLado) avisosMazo.push("Tu mazo no es legal (" + a.motivo + "): se usa uno aleatorio."); });
		} else if ((Game.modo === "cpu" || Game.modo === "local") && Game.Mazos) {
			var sel = Game.Mazos.seleccionPartida(Game.modo);
			if (sel.player || sel.opponent) options.mazosIds = {player: sel.player, opponent: sel.opponent};
			avisosMazo = sel.avisos;
		}
		if (options.mazosIds && !options.catalog && Game.CARTAS) options.catalog = Game.CARTAS;
		// APRENDE TRIKA: la escena de la lección (posición montada, mazos y semilla fijos) o, en la lección real, una partida normal contra Aprendiz
		var leccion = (Game.modo === "tutorial") ? Game.Tutorial.preparar() : undefined, escena = leccion ? Game.Tutorial.escenaActual() : null;
		if (leccion) {
			Game.Tutorial.aplicarReglas();
			Game.settings.AI_OPPONENT = Game.NIVEL_INICIAL;   // sin guion (o agotado) juega el nivel más fácil
			if (!leccion.real) {
				if (!(Game.HAND_SIZE >= 1)) Game.HAND_SIZE = 1;
				delete options.catalog;
				var op = Game.Tutorial.opcionesPartida(leccion, escena, Game.CARTAS);
				options.seed = op.seed; options.decks = op.decks; options.ordenFijo = op.ordenFijo; options.inicia = op.inicia; options.elementos = op.elementos;
				newHand = false; init = true;   // las escenas se montan directamente: sin reparto animado
			} else if (Game.Mazos && Game.ALBUM) options.mazosIds = {player: Game.Mazos.mazoInicial(), opponent: null};   // el examen, con el mismo mazo que se ha ido conociendo
		}
		if (Game.Banco.mesaPuesta) { newHand = false; init = true; }   // mesa de efectos: sin reparto animado
		// CARTAS DE LAS PERSONAS (23-dic-2026): quien juega sin mazo propio recibe uno al azar de cartas con criatura e ilustración; la IA, cualquiera de los 100
		var personas = !options.catalog ? [] : (Game.modo === "red" || Game.modo === "local") ? ["player", "opponent"] :
			(Game.modo === "cpu" || (leccion && leccion.real)) ? ["player"] : [], alAzar = {}, lado;
		if (personas.length && Game.Mazos && Game.settings.RANDOM_DECKS) {
			if (options.seed === undefined) options.seed = Math.floor(Math.random() * 4294967296) >>> 0;
			var completos = options.mazosIds || {player: null, opponent: null};
			alAzar = Game.Mazos.completarAzar(options.seed, completos, personas);
			if (completos.player || completos.opponent) options.mazosIds = completos;
		}
		if (Game.modo === "cpu") options = Game.Trama.opciones(options);   // HISTORIA: al repetir un duelo imposible, tu mazo en otro orden
		state = Engine.createGame(options);
		for (lado in alAzar) { state.deckInfo[lado].fuente = "aleatorio"; state.deckInfo[lado].set = alAzar[lado] || undefined; }
		if (Game.Historial && (Game.Banco.activo() || Game.modo === "cpu" && (Game.Trama.escrito() || Game.Trama.prueba))) Game.Historial.actual = null;   // no es una partida que sirva para medir
		else if (Game.Historial) Game.Historial.empezar(state, Game.modo, options);
		if (leccion && !leccion.real && !Game.Tutorial.montar(state, escena) && window.console && console.warn)
			console.warn("TRIKA (Aprende): la escena no se pudo montar del todo: falta alguna carta en los mazos");
		if (leccion) Game.Tutorial.empezar(state);
		if (Game.Consejos) Game.Consejos.reiniciar();
		if (Game.Globos) Game.Globos.reiniciar();
		if (Game.FinPartida) Game.FinPartida.ocultar();
		if (Game.Progreso) { if (Game.modo === "cpu") Game.Progreso.empezar(Game.settings.AI_OPPONENT, state); else Game.Progreso.partida = null; }
		if (Game.Album) Game.Album.empezar(state, Game.modo === "cpu" && Game.Trama.prueba ? "pruebas" : Game.modo);
		if (Game.Ambiente) Game.Ambiente.partida(state.seed);   // fondo pintado según el lugar o la semilla
		if (window.console && console.info) {
			console.info("TRIKA: partida con semilla " + state.seed + " (añade ?seed=" + state.seed + " a la dirección para repetirla)");
			var setTxt = function(info) { return info.fuente === "propio" ? " (mazo propio)" : (info.set ? " (set " + info.set + ")" : ""); };
			console.info("TRIKA: mazos " + (options.catalog ? (state.deckInfo.player.set ? "de set" : "aleatorios") : "de deck1.js/datos/deck2.js") + ": azul " +
				state.deckInfo.player.cards + " cartas, " + state.deckInfo.player.mana + " de maná" + setTxt(state.deckInfo.player) + "; rojo " +
				state.deckInfo.opponent.cards + " cartas, " + state.deckInfo.opponent.mana + " de maná" + setTxt(state.deckInfo.opponent));
		}
		if (avisosMazo.length && Game.Mazos && Game.Mazos.avisar) Game.Mazos.avisar(avisosMazo.join(" "));
		// illustrations on demand: only the cards of the two decks of this game (Game.Image.preloadCardArt)
		Game.Image.preloadCardArt(state.player.hand.concat(state.player.deck, state.opponent.hand, state.opponent.deck));
		var board = state.board, elements = state.elements;
		// estilos de IA: createAI / AI_STYLES (js/motor/ai.js); el rival se elige en el menú (Game.settings.AI_OPPONENT)
		cancelarIA();
		opponentAI = createAI(Game.settings.AI_OPPONENT, state.opponent.hand, board, elements);
		if (Game.modo === "cpu" && Game.Aventura && Game.Aventura.actual) Game.Aventura.darEstilo(opponentAI, Game.Aventura.npc(Game.Aventura.rival));   // cada rival de la Aventura juega a su manera
		if (Game.modo === "cpu") opponentAI = Game.Trama.ia(opponentAI, state.opponent.hand, board, elements);   // las IA de la trama y el espejo
		playerAI = createAI(Game.settings.AI_PLAYER, state.player.hand, board, elements);
		// azar PROPIO de las IA (derivado de la semilla, como test/partida_ia.js): no consume el del motor
		var azarIA = {rngState: (state.seed ^ 0x5bd1e995) | 0};
		opponentAI.random = playerAI.random = function() { return Engine.random(azarIA); };
		if (newHand)
			init = false;
		Game.Auction.close();
		anim = undefined;
		Game.FX.clear();
		Game.Gauge.clear();
		Game.Sound.cancel();
		previewCache = undefined;
		message = undefined;
		messageQueue = [];
		abilityQueue = [];
		abilityHistory = [];
		shownAbilityCounts = undefined;
		swallows = [];
		lastExiled = undefined;
		shownExileCount = undefined;
		comboShown = undefined;
		aiBanishQueue = [];
		aiExhumeQueue = [];
		aiBanishTimer = 0;
		drag = undefined;
		if (Game.Pista) Game.Pista.quitar();
		clearPinnedCard();
		selectedCard = 0;
		selectedPosition = -1;
		timer = 0;
		loadCardCount = 0;
		loadCardOffset = Game.handDealSlot();
		textAlpha = 0;
		rotulo = undefined;
		avisoMana = undefined;
		turnoRotulado = undefined;
		rotuloCongelado = false;
		manoOscura = {p: 0, o: 0};
		Game.PilaMano.reiniciar();
		pilaUlt = null;
		almaAlfa = {p: 0, o: 0};
		rachaRota = {p: null, o: null};
		Game.Victorias.sincronizar(state);   // auras y marcadores como el estado (vacíos, salvo lecciones con cartas ya puestas)
		forceRender = true;
	}

	/**
	 * Shows the hability of the card at a board position for INFO_TIME ms.
	 * @param {int} position the board position
	 */
	function pinCard(position) {
		pinnedCard = state.board[position];
		pinnedPosition = position;
		pinnedTimer = Game.INFO_TIME;
		forceRender = true;
	}

	/**
	 * Stops showing the hability of a clicked board card.
	 */
	function clearPinnedCard() {
		pinnedCard = undefined;
		pinnedPosition = -1;
		pinnedTimer = 0;
		forceRender = true;
	}

	/**
	 * Returns the card whose hability must be shown in the info box:
	 * the board card clicked in the last INFO_TIME ms (if it is still on the
	 * board), otherwise the card selected in the player's hand.
	 * @return {Card} the card, or undefined if nothing must be shown
	 */
	function getInfoCard() {
		if (!init || isGameOver())
			return undefined;
		if (pinnedTimer > 0 && pinnedCard !== undefined && state.board[pinnedPosition] === pinnedCard)
			return pinnedCard;
		if (isHumanTurn() && anim === undefined)
			return turnHand()[selectedCard];
		return undefined;
	}

	/**
	 * LECTURA AMPLIADA: la carta VISIBLE bajo el cursor (tablero, mano propia o mano rival si es visible), o undefined.
	 * Las cartas ocultas (mano rival no visible) y el mazo no se amplían.
	 */
	function getHoverCard() {
		if (!init || hoverX < 0 || anim !== undefined || state.phase === "auction")
			return undefined;
		var pos = getBoardPosition(hoverX, hoverY);
		if (pos !== -1)
			return state.board[pos];
		var owners = [Game.PLAYER, Game.OPPONENT];
		for (var o = 0; o < owners.length; o++) {
			if (!Game.isHandVisible(owners[o]))
				continue;
			var index = cartaEnMano(owners[o], hoverX, hoverY);
			if (index !== -1)
				return side(owners[o]).hand[index];
		}
		return undefined;
	}

	// ---------------------------------------------------------------- pista (nivel Aprendiz; lógica y dibujo en js/interfaz/pista.js)

	/** El botón «Pista» se ve solo contra la CPU en Aprendiz, en el turno de la persona, sin subasta, animaciones ni la IA pensando. */
	function pistaPosible() {
		return !!Game.Pista && Game.Pista.disponible(Game.modo, Game.settings.AI_OPPONENT) && init && state !== undefined && !isGameOver() &&
			state.turn === Game.PLAYER && canAct() && !aiPensando && !animacionEnCurso() && turnHand().length > 0;
	}

	/** Centro y tamaño (px de pantalla) del botón «Pista»: horizontal = en la columna del jugador local, entre el portal de Sacrificios y su Mazo;
	 *  vertical = a la derecha de la fila del rival (arriba), debajo de los iconos. */
	function pistaBoton() {
		var L = Game.CARD_LENGTH, h, w, x, y;
		if (Game.vertical) {
			var hv = Game.Hud.area(false);
			h = Math.max(40, Math.min(hv.h * 0.8, L * 0.55));
			w = Math.max(h * 2.3, 104);
			x = hv.x0 + hv.ancho - L * 0.05 - w / 2;
			y = Math.max(hv.y + hv.h / 2, 46 + h / 2);
		} else {
			var s = getSideArea(true), zona = getSacrificeArea();
			var arriba = zona.y + zona.h + 6, abajo = s.deckY - (L * s.pileScale / 2 + L * 0.02) - 6;
			h = Math.max(38, Math.min(abajo - arriba, L * 0.26));
			w = Math.min(Math.max(h * 2.4, 100), Math.max(s.hud.w, 100));
			x = s.hud.cx;
			y = (arriba + abajo) / 2;
		}
		return {x: x, y: y, w: w, h: h};
	}

	/** Cada cuadro: muestra u oculta el botón y quita la pista si ya no vale (se jugó, se sacrificó, cambió el turno, se arrastra una carta...). */
	function actualizarPista() {
		if (!Game.Pista) return;
		var ok = pistaPosible();
		if (Game.Pista.activa && (!ok || (drag !== undefined && drag.moved) || Game.Pista.activa.clave !== state.history.length + "|" + state.turn))
			Game.Pista.quitar();
		Game.Pista.boton(ok, ok ? pistaBoton() : undefined);
	}

	/** Botón «Pista»: calcula la jugada con la IA de la asistencia (F1), SIN jugarla, y la señala. Pulsarlo otra vez la quita. */
	function pedirPista() {
		if (!pistaPosible())
			return;
		if (Game.Pista.activa) {
			Game.Pista.quitar();
			Game.Sound.play("PANEL_CLOSE");
			return;
		}
		var ai = playerAI, hand = turnHand(), gy = side(state.turn).graveyard, plan = {exhume: 0, banish: -1, index: -1, position: -1}, i;
		aiUpdate(ai, state.turn);
		for (i = 0; i < ai.exhume.length; i++)
			if (gy.indexOf(ai.exhume[i]) >= 0) plan.exhume++;
		if (!plan.exhume && ai.banish.length)
			plan.banish = hand.indexOf(ai.banish[0]);
		if (ai.nextCard !== undefined) {
			plan.index = hand.indexOf(ai.nextCard);
			plan.position = ai.nextPosition;
		}
		Game.Pista.activa = Game.Pista.crear(state, plan);
		if (Game.Pista.activa.indice >= 0)
			irACarta(Game.Pista.activa.indice);   // pila de mano: la pila se lleva a la carta sugerida
		Game.Sound.play("PANEL_OPEN");
		forceRender = true;
	}

	/** Geometría de la pista activa (carta de la mano, casilla, portal o cementerio) y dibujo. */
	function drawPista() {
		var p = Game.Pista.activa;
		if (!p || !turnoActivo() || state.turn !== Game.PLAYER)
			return;
		var L = Game.CARD_LENGTH, hl = L * Game.handEscala(state.turn), hand = turnHand();
		var g = {L: L, ancho: jaws.width, alto: jaws.height, reducido: !!Game.settings.REDUCED_FX, carta: null, casilla: null, destino: null};
		if (p.indice >= 0 && p.indice < hand.length && !(Game.PilaMano.fija(state.turn) && p.indice !== selectedCard)) {   // pila de mano: solo brilla si es la carta actual (si no, el botón «Carta sugerida»)
			var cp = Game.handPos(state.turn, p.indice, hand.length, selectedCard === p.indice);
			g.carta = {x: cp.x, y: cp.y, w: hl, h: hl};
		}
		if (p.tipo === "jugar")
			g.casilla = {x: Game.cellX(p.posicion), y: Game.cellY(p.posicion)};
		else if (p.tipo === "sacrificar") {
			var z = getSacrificeArea();
			g.destino = {x: z.x + z.w / 2, y: z.y + z.h / 2, w: z.w, h: z.h};
		} else if (p.tipo === "exhumar") {
			var sa = getSideArea(Game.ladoDerecho(Game.PLAYER)), o = L * sa.pileScale;
			g.destino = {x: sa.pileX, y: sa.pileY, w: o, h: o};
		}
		Game.Pista.dibujar(jaws.context, g);
	}

	// ---------------------------------------------------------------- vista previa de la jugada

	/**
	 * The play a person is about to make: the selected (or dragged) card on the cell under the mouse, or on the
	 * board cursor (keyboard). The engine computes it without changing anything (Engine.preview).
	 * @return {Object} the preview, or undefined
	 */
	function getPreview() {
		if (!(Game.settings.HELP_PREVIEW || Game.settings.HELP_ELEMENT) || !canAct() || swallows.length > 0)
			return undefined;
		var hand = turnHand();
		var index = (drag !== undefined && drag.moved) ? drag.index : selectedCard;
		if (!(index >= 0 && index < hand.length))
			return undefined;
		var pos = -1;
		if (drag !== undefined && drag.moved)
			pos = getBoardPosition(jaws.mouse_x, jaws.mouse_y);
		else if (selectedPosition != -1)
			pos = selectedPosition;
		else if (hoverX >= 0)
			pos = getBoardPosition(hoverX, hoverY);
		if (pos === -1 || state.board[pos] !== undefined)
			return undefined;
		var key = state.history.length + "|" + state.turn + "|" + index + "|" + pos + "|" + hand[index].uid;
		if (previewCache === undefined || previewCache.key !== key)
			previewCache = {key: key, value: Engine.preview(state, index, pos)};
		var v = previewCache.value;
		return (v && v.valid) ? v : undefined;
	}


	/**
	 * APRENDE TRIKA: huecos (rectángulos {x, y, w, h} o círculos {cx, cy, r}) de lo que resalta el paso: casillas (también ocupadas), cartas de la mano y
	 * zonas de la pantalla (mano, tablero, vida, mana, sacrificios, cementerio, triada, esquina; «historial» es un botón HTML y brilla por CSS).
	 */
	function tutorialHuecos(h) {
		var L = Game.CARD_LENGTH, huecos = [], i, p, hl = L * Game.HAND_CARD_SCALE, mano = state.player.hand, lado = getSideArea(Game.ladoDerecho(Game.PLAYER));
		var cartas = [];
		h.casillas.forEach(function(c) { if (c >= 0 && c < Game.BOARD_CELLS) huecos.push({x: Game.cellX(c) - L / 2, y: Game.cellY(c) - L / 2, w: L, h: L, celda: true}); });
		for (i = 0; i < mano.length; i++) {
			if (h.cartas.indexOf(mano[i].id) < 0) continue;
			p = Game.handPos(Game.PLAYER, i, mano.length, false);
			cartas.push({x: p.x - hl / 2, y: p.y - hl / 2, w: hl, h: hl, carta: true});
		}
		h.zonas.forEach(function(z) {
			var a, o;
			if (z === "mano" && mano.length) {
				var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
				for (i = 0; i < mano.length; i++) {
					p = Game.handPos(Game.PLAYER, i, mano.length, false);
					x0 = Math.min(x0, p.x - hl / 2); y0 = Math.min(y0, p.y - hl / 2); x1 = Math.max(x1, p.x + hl / 2); y1 = Math.max(y1, p.y + hl / 2);
				}
				huecos.push({x: x0 - L * 0.03, y: y0 - L * 0.03, w: x1 - x0 + L * 0.06, h: y1 - y0 + L * 0.06});
			} else if (z === "tablero") {
				huecos.push({x: jaws.width / 2 - L * Game.BOARD_SIZE / 2, y: jaws.height / 2 - L * Game.BOARD_SIZE / 2, w: L * Game.BOARD_SIZE, h: L * Game.BOARD_SIZE});
			} else if (z === "vida") {
				[Game.PLAYER, Game.OPPONENT].forEach(function(d) { a = getSideArea(Game.ladoDerecho(d)); huecos.push({cx: a.vpX, cy: a.counterY, r: a.gaugeR * 1.15}); });
			} else if (z === "mana") {
				huecos.push({cx: lado.manaX, cy: lado.counterY, r: lado.gaugeR * 1.15});
			} else if (z === "sacrificios") {
				a = getSacrificeArea();
				huecos.push({x: a.x, y: a.y, w: a.w, h: a.h});
			} else if (z === "cementerio") {
				o = L * lado.pileScale;
				huecos.push({x: lado.pileX - o / 2 - L * 0.04, y: lado.pileY - o / 2 - L * 0.04, w: o + L * 0.08, h: o + L * 0.24});
			} else if (z === "triada") {
				a = lado.hud;
				if (a.triadaY !== null && a.triadaY !== undefined) huecos.push({x: a.x, y: a.triadaY, w: a.w, h: a.triadaH});
				else huecos.push({x: a.x, y: a.placaY, w: a.w, h: a.placaH});
			} else if (z === "esquina" && state.esquina !== undefined) {
				var e = Game.tableroGirado() ? (state.esquina + 2) % 4 : state.esquina, medio = (Game.BOARD_SIZE / 2 + 0.025) * L, t = L * 0.4;
				var sx = (e === 0 || e === 3) ? 1 : -1, sy = (e < 2) ? 1 : -1, ex = jaws.width / 2 - sx * medio, ey = jaws.height / 2 - sy * medio;
				huecos.push({x: Math.min(ex, ex + sx * t), y: Math.min(ey, ey + sy * t), w: t, h: t});
			}
		});
		return {huecos: huecos.concat(cartas), celdas: huecos.filter(function(x) { return x.celda; }), cartas: cartas};
	}

	/**
	 * APRENDE TRIKA: resalta con un pulso dorado lo que indica el paso actual (en los pasos informativos oscurece el resto del lienzo con un hueco sobre
	 * lo resaltado) y, en los pasos de jugar, dibuja una flecha de la carta a la casilla (estos, solo en el turno del alumno).
	 */
	function drawTutorialHighlight() {
		var h = Game.Tutorial.resaltado();
		if (!h || !init || anim !== undefined || (drag !== undefined && drag.moved) || auctionBusy() || (!h.atenuar && state.turn !== Game.PLAYER))
			return;
		var ctx = jaws.context, L = Game.CARD_LENGTH, pulse = Game.settings.REDUCED_FX ? 0.5 : 0.5 + 0.5 * Math.sin(Date.now() / 280), z = tutorialHuecos(h), i, k;
		if (!z.huecos.length)
			return;
		function trazo(c) {
			if (c.r !== undefined) { ctx.moveTo(c.cx + c.r, c.cy); ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2); }
			else ctx.rect(c.x, c.y, c.w, c.h);
		}
		ctx.save();
		if (h.atenuar) {   // el resto del lienzo, un poco más oscuro (hueco sobre lo resaltado)
			ctx.beginPath();
			ctx.rect(0, 0, jaws.width, jaws.height);
			for (i = 0; i < z.huecos.length; i++) trazo(z.huecos[i]);
			ctx.fillStyle = "rgba(4, 6, 14, 0.5)";
			ctx.fill("evenodd");
		}
		ctx.strokeStyle = "rgba(233,201,138," + (0.45 + 0.45 * pulse) + ")";
		ctx.lineWidth = Math.max(2, L * 0.035);
		ctx.shadowColor = "rgba(233,201,138,0.7)";
		ctx.shadowBlur = L * 0.12 * pulse;
		for (i = 0; i < z.huecos.length; i++) {
			ctx.beginPath();
			trazo(z.huecos[i]);
			ctx.stroke();
		}
		ctx.restore();
		if (h.flecha && z.cartas.length && z.celdas.length) {   // de la carta (de la mano) a la casilla
			var a = z.cartas[0], b = z.celdas[0], ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2, d = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
			if (d > L) {
				k = (a.h / 2 + L * 0.1) / d;
				var k2 = 1 - (L * 0.5 + L * 0.05) / d;
				drawArrow(ctx, ax + (bx - ax) * k, ay + (by - ay) * k, ax + (bx - ax) * k2, ay + (by - ay) * k2, L, "rgba(246,231,184,0.95)", "rgba(233,201,138,1)");
			}
		}
	}

	/** Preview over the cards: arrows to the captures, the line and a small box with the numbers. */
	function drawPreviewInfo(v) {
		var ctx = jaws.context, L = Game.CARD_LENGTH, t = Date.now() / 1000;
		var pulse = 0.65 + 0.35 * Math.sin(t * 5);
		var mine = (v.owner === Game.PLAYER) ? "120,185,255" : "255,120,110";
		var x = Game.cellX(v.position), y = Game.cellY(v.position);
		var full = (Game.settings.HELP_PREVIEW === true) && Game.vistaPreviaPermitida();   // with only the element help: just its warning
		ctx.save();
		// the card, translucent, on the target cell
		var card = turnHand()[(drag !== undefined && drag.moved) ? drag.index : selectedCard];
		if (full && card !== undefined && !(drag !== undefined && drag.moved)) {
			ctx.globalAlpha = 0.42;
			card.draw(x - L / 2, y - L / 2, 1, undefined, Engine.orientacionDe(Game, v.owner) === 180);   // con la orientación que tendrá al colocarla
			ctx.globalAlpha = 1;
		}
		if (full && !v.losesByMana) {
			// captures: a frame in the new color and an arrow from the card
			for (var i = 0; i < v.captures.length; i++) {
				var cx = Game.cellX(v.captures[i]), cy = Game.cellY(v.captures[i]);
				ctx.strokeStyle = "rgba(" + mine + "," + pulse + ")";
				ctx.lineWidth = L * 0.04;
				Card.facePath(ctx, cx - L * 0.46, cy - L * 0.46, L * 0.92, L * 0.07);
				ctx.stroke();
				ctx.fillStyle = "rgba(" + mine + ", 0.22)";
				ctx.fill();
				drawArrow(ctx, x + (cx - x) * 0.32, y + (cy - y) * 0.32, x + (cx - x) * 0.68, y + (cy - y) * 0.68, L, "rgba(255,255,255,0.95)", "rgba(" + mine + ",1)");
			}
			// the line: golden frame on every card of it
			for (var j = 0; j < v.lineCells.length; j++) {
				var lx = Game.cellX(v.lineCells[j]), ly = Game.cellY(v.lineCells[j]);
				ctx.strokeStyle = "rgba(255, 215, 90, " + (0.6 + 0.4 * pulse) + ")";
				ctx.lineWidth = L * 0.03;
				ctx.setLineDash([L * 0.08, L * 0.05]);
				ctx.lineDashOffset = -t * L * 0.3;
				Card.facePath(ctx, lx - L * 0.49, ly - L * 0.49, L * 0.98, L * 0.08);
				ctx.stroke();
				ctx.setLineDash([]);
			}
		}
		// the box with the numbers, next to the cell (towards the centre of the board)
		var rows = [];
		if (!full) {
			// nothing else
		} else if (v.losesByMana)
			rows.push({text: "¡Pierdes! Coste " + v.cost + ": te quedarías con " + v.manaAfter + " de maná", color: "#ff7a70", bold: true});
		else {
			if (v.wins)
				rows.push({text: "¡Ganas la partida!", color: "#ffe28a", bold: true});
			rows.push({text: "Capturas: " + v.captures.length, color: v.captures.length ? "#ffffff" : "#9aa3b5"});
			if (v.fullBoard)
				rows.push({text: "Tablero lleno: " + v.fullBoard.player + " de daño al rojo · " + v.fullBoard.opponent + " al azul", color: "#ffe28a"});
			else
				rows.push({text: v.damage ? "Línea: " + v.damage + " de daño" : "Sin línea", color: v.damage ? "#ffd966" : "#9aa3b5"});
			if (v.combo.total)
				rows.push({text: "Combos: +" + v.combo.total + " de maná", color: "#7fe0ff"});
			rows.push({text: "Maná: " + side(v.owner).mana + " − " + v.cost + (v.combo.total ? " + " + v.combo.total : "") + " = " + v.manaAfter,
				color: v.manaAfter <= 3 ? "#ffb070" : "#c9d6ff"});
		}
		// the element of the cell: +1 to every value with the same element (afín), −1 otherwise (no afín)
		if (Game.settings.HELP_ELEMENT && v.element) {
			var cellName = Game.ELEMENT_NAMES[v.element.cell] || "?";
			if (v.element.bonus > 0)
				rows.push({text: "✦ Elemento afín (" + cellName + "): +1 a sus valores", color: "#8ef0a0", bold: true});
			else
				rows.push({text: "✖ Elemento no afín (casilla de " + cellName + "): −1 a sus valores", color: "#ffa070", bold: true});
		}
		if (!rows.length) {
			ctx.restore();
			return;
		}
		var size = L * 0.085, pad = L * 0.06, lh = size * 1.35;
		ctx.font = "bold " + size + "px 'Open Sans Light', sans-serif";
		var w = 0;
		for (var r = 0; r < rows.length; r++)
			w = Math.max(w, ctx.measureText(rows[r].text).width);
		w += pad * 2;
		var h = rows.length * lh + pad * 1.4;
		var col = v.position % Game.BOARD_SIZE, row = Math.floor(v.position / Game.BOARD_SIZE);
		var bx = (col < Game.BOARD_SIZE / 2) ? x + L * 0.52 : x - L * 0.52 - w;
		var by = (row < Game.BOARD_SIZE / 2) ? y + L * 0.1 : y - L * 0.1 - h;
		bx = Math.max(4, Math.min(bx, jaws.width - w - 4));
		by = Math.max(4, Math.min(by, jaws.height - h - 4));
		ctx.fillStyle = "rgba(10, 12, 24, 0.9)";
		ctx.strokeStyle = (full && v.losesByMana) ? "#ff6b60" : (!full && v.element) ? (v.element.bonus > 0 ? "#8ef0a0" : "#ffa070") : "rgba(" + mine + ",0.9)";
		ctx.lineWidth = Math.max(L * 0.01, 1.5);
		ctx.beginPath();
		if (ctx.roundRect) ctx.roundRect(bx, by, w, h, L * 0.04); else ctx.rect(bx, by, w, h);
		ctx.fill();
		ctx.stroke();
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		for (var k = 0; k < rows.length; k++) {
			ctx.font = (rows[k].bold ? "bold " : "") + size + "px 'Open Sans Light', sans-serif";
			ctx.fillStyle = rows[k].color;
			ctx.fillText(rows[k].text, bx + pad, by + pad * 0.7 + lh * (k + 0.5));
		}
		ctx.restore();
	}


	// ---------------------------------------------------------------- zonas de la pantalla

	/**
	 * Returns where the counters are drawn: the top corners of the screen, between
	 * the hand columns and the screen edges (left of the right-hand icons).
	 * The mana counter goes right below the victory counter.
	 */
	function getSideArea(right) {
		var L = Game.CARD_LENGTH;
		if (Game.vertical) {   // fila: placa de los orbes, Mazo y Cementerio (a su derecha quedan el portal, abajo, y los iconos, arriba)
			var hv = Game.Hud.area(right), esc = 0.64, dx = hv.x + hv.w + L * 0.4, py = hv.y + hv.h / 2 - L * 0.06;
			return {
				x: hv.x, w: hv.w, cx: hv.cx, hud: hv,
				counterSize: L * 0.3, counterY: hv.orbY, gaugeR: hv.r, vpX: hv.vpX, manaX: hv.manaX,
				deckX: dx, deckY: py, pileX: dx + L * 0.69, pileY: py, pileScale: esc, labelWidth: L * 0.66, pileBottom: hv.y + hv.h
			};
		}
		var handOuter = (Game.handOffset(false) + Game.HAND_CARD_SCALE / 2) * L;
		var pad = L * 0.06;
		var x0 = right ? (jaws.width / 2) + handOuter + pad : pad;
		var x1 = right ? jaws.width - pad : (jaws.width / 2) - handOuter - pad;
		var w = Math.max(x1 - x0, L * 0.5);
		var counterSize = L * 0.30;
		var counterY = L * 0.42 + counterSize / 2;
		// orbs of life and mana (Game.settings.COUNTER_ORBS): two spheres side by side
		var orbs = (Game.settings.COUNTER_ORBS !== false);
		var gaugeR = Math.min(w * 0.245, L * 0.2);
		if (orbs)
			counterY = L * 0.42 + gaugeR;
		// HUD «Frente a frente»: `right` = columna de la derecha = jugador local (abajo a la derecha); la otra, el rival (arriba a la izquierda)
		var hud = Game.Hud.area(right);
		if (orbs) {
			counterY = hud.orbY;
			gaugeR = hud.r;
		}
		// two piles, one above the other and centered on the placa (14-dic-2026: bigger, they were hard to read side by side): "Mazo" and, below,
		// "Cementerio". The local ones go JUST ABOVE the placa (and the space of the alma de turno); the rival's JUST BELOW its placa.
		// En Aprender las del rival siguen pequeñas y una al lado de la otra: debajo va el recuadro de la lección.
		var juntas = (Game.modo === "tutorial" && !right);
		var pileScale = juntas ? hud.w * 0.45 / L : Math.min(0.58, hud.w * 0.8 / L);
		var pileUp = L * pileScale / 2 + L * 0.02, pileDown = L * pileScale * 0.46 + L * 0.075 + L * 0.04;   // reach above/below the center (card; label)
		var paso = juntas ? 0 : pileUp + pileDown;
		var pileY = right ? hud.almaTop - 4 * hud.k - pileDown : hud.placaY + hud.placaH + 8 * hud.k + pileUp + paso;
		var outerX = juntas ? hud.cx - hud.w * 0.25 : hud.cx, innerX = juntas ? hud.cx + hud.w * 0.25 : hud.cx;
		return {
			x: x0, w: w, cx: hud.cx, hud: hud,
			counterSize: counterSize, counterY: counterY, gaugeR: gaugeR,
			vpX: orbs ? hud.vpX : x0 + w * 0.25, manaX: orbs ? hud.manaX : x0 + w * 0.77,
			pileX: innerX, deckX: outerX, pileY: pileY, deckY: pileY - paso, pileScale: pileScale, labelWidth: w * (juntas ? 0.48 : 0.9),
			pileBottom: pileY + (pileScale * L / 2) + (L * 0.16)
		};
	}

	/**
	 * Returns the area of the info box: the free strip at the bottom-left
	 * corner, to the left of the opponent's hand (never over the board or cards).
	 */
	function getInfoBoxArea() {
		var L = Game.CARD_LENGTH;
		if (Game.vertical) {   // sobre la franja del rival (solo mientras hace falta)
			var hv = Game.Hud.area(false), arriba = L * 0.12, abajo = jaws.height / 2 - (Game.BOARD_SIZE / 2 + 0.04) * L;
			return {x: hv.x, width: hv.ancho - L * 0.1, top: arriba, bottom: abajo, maxHeight: abajo - arriba};
		}
		var s = getSideArea(false);
		var top = s.pileBottom + L * 0.16;
		var bottom = jaws.height - L * 0.08;
		return {x: s.x, width: s.w, top: top, bottom: bottom, maxHeight: Math.max(bottom - top, L * 0.6)};
	}

	/**
	 * Returns the area of the "Sacrificios" box: top-right corner (HUD «Frente a frente»), centered on the right column,
	 * under the row of icons (Destierro, historiales, opciones) and above the local piles.
	 */
	function getSacrificeArea() {
		var L = Game.CARD_LENGTH;
		var hud = Game.Hud.area(true);   // sobre el ancho del HUD del jugador local
		if (Game.vertical) {   // al final de la fila de abajo
			var zx = hud.x + hud.w + L * 1.5, alto = L * 0.84;
			return {x: zx, y: hud.y + hud.h / 2 - alto / 2, w: hud.x0 + hud.ancho - L * 0.05 - zx, h: alto, portal: L * 0.7};
		}
		var portal = 189 * hud.k;   // 140 antes de la fase 3 (x1,35)
		var h = portal + (L * 0.15);   // the portal and a small label below it
		return {x: hud.x, y: Math.max(74 * hud.k, Game.tactil ? 42 : 0), w: hud.w, h: h, portal: portal};
	}

	/**
	 * Returns the "Destierro" button (top-right corner, HTML, next to the options button): a card dragged onto it is banished.
	 */
	function getExileArea() {
		var button = document.getElementById("exile-btn");
		var r = (button && button.getBoundingClientRect) ? button.getBoundingClientRect() : undefined;
		if (!r || !r.width)  // without the button (tests): the same corner
			r = {left: jaws.width * 0.84, top: jaws.height * 0.015, width: jaws.height * 0.035, height: jaws.height * 0.035};
		return {x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height};
	}

	/**
	 * Option D (SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE): the empty cells where the player in turn cannot place their first card
	 * (Engine.firstCardRestriction), only while a person is to move; otherwise an empty list.
	 */
	function restrictedCells() {
		if (!canAct()) return [];
		var r = Engine.placementRestriction(state);   // option D + SOLO_LOCK (cells next to a card the rival placed alone)
		return r ? r.forbidden : [];
	}

	/**
	 * Cells drawn as blocked (veil + shield): the same as restrictedCells() but on EVERY turn, also while the AI is to move,
	 * so the cells next to a card placed alone are visible for both players.
	 */
	function shownRestrictedCells() {
		if (!init || isGameOver()) return [];
		var r = Engine.placementRestriction(state);
		return r ? r.forbidden : [];
	}

	/** Nexo cells (the corners by default) while the rule BONUS_NEXO is on. */
	function nexusCells() {
		return Engine.rule(state.rules, "BONUS_NEXO") ? Engine.nexusCells(state.rules) : [];
	}

	/** The list of the graveyard is redrawn when what its buttons depend on changes (turn, Exhumar possible, cards). */
	var shownGraveKey;
	function updateGraveyardViewer() {
		if (!Game.Viewer || !Game.Viewer.isOpen() || Game.Viewer.kind !== "graveyard") {
			shownGraveKey = undefined;
			return;
		}
		var key = (canAct() ? 1 : 0) + "|" + state.turn + "|" + Engine.canExhume(state) + "|" + side(Game.Viewer.owner).graveyard.length;
		if (key === shownGraveKey)
			return;
		shownGraveKey = key;
		Game.Viewer.render();
	}

	/** Returns where the portal is drawn: the top of the "Sacrificios" box. */
	function getPortalArea() {
		var zone = getSacrificeArea();
		return {x: zone.x + zone.w / 2, y: zone.y + zone.portal / 2, size: zone.portal};
	}

	/**
	 * Returns which pile is under a point: "deck" or "graveyard" (with owner), or undefined.
	 */
	function getPileAt(x, y) {
		var L = Game.CARD_LENGTH;
		var hit = function(cx, cy, scale) {
			var half = L * scale / 2;
			return x >= cx - half && x <= cx + half && y >= cy - half && y <= cy + half + L * 0.1;
		};
		var right = getSideArea(true), left = getSideArea(false);
		var duenoDerecha = Game.ladoDerecho(Game.PLAYER) ? Game.PLAYER : Game.OPPONENT;   // vista invertida (red): el rojo está a la derecha
		if (hit(right.deckX, right.deckY, right.pileScale))
			return {kind: "deck", owner: duenoDerecha};
		if (hit(left.deckX, left.deckY, left.pileScale))
			return {kind: "deck", owner: !duenoDerecha};
		if (hit(right.pileX, right.pileY, right.pileScale))
			return {kind: "graveyard", owner: duenoDerecha};
		if (hit(left.pileX, left.pileY, left.pileScale))
			return {kind: "graveyard", owner: !duenoDerecha};
		return undefined;
	}

	// ---------------------------------------------------------------- funciones de dibujo


	/**
	 * Draws the info box with a text (the card's hability) in the bottom-left corner.
	 */
	function drawInfoBox(text, notice, extra) {
		var L = Game.CARD_LENGTH;
		var area = getInfoBoxArea();
		var ctx = jaws.context;
		var pad = L * 0.065;
		var fontSize = L * (Game.vertical ? 0.14 : 0.068);          // 11-dic-2026: más pequeña para que quepa más texto de habilidad (antes 0.084)
		var lineHeight = fontSize * 1.32;
		var titleSize = L * 0.1;
		var innerWidth = area.width - pad * 2;
		var face = "'Open Sans Light', sans-serif";
		var x = area.x, y = area.top, w = area.width, h = area.bottom - area.top;

		ctx.save();
		// box
		var gradient = ctx.createLinearGradient(x, 0, x + w, 0);
		gradient.addColorStop(0, Game.vertical ? "rgba(34, 36, 44, 0.97)" : "rgba(40, 42, 50, 0.85)");
		gradient.addColorStop(1, Game.vertical ? "rgba(52, 54, 64, 0.97)" : "rgba(70, 72, 82, 0.85)");
		var r = L * 0.04;
		var box = function() {
			ctx.beginPath();
			ctx.moveTo(x + r, y);
			ctx.arcTo(x + w, y, x + w, y + h, r);
			ctx.arcTo(x + w, y + h, x, y + h, r);
			ctx.arcTo(x, y + h, x, y, r);
			ctx.arcTo(x, y, x + w, y, r);
			ctx.closePath();
		};
		box();
		ctx.fillStyle = gradient;
		ctx.fill();

		// border with a gap for the title (like a form "fieldset": --Habilidad-----)
		ctx.font = "bold " + titleSize + "px " + face;
		var title = notice ? "Habilidad activada" : "Habilidad";
		var tx = x + L * 0.12, tw = ctx.measureText(title).width, gap = L * 0.04;
		if (tx + tw > x + w - L * 0.06) {   // the title must fit on the border of the box
			tx = x + L * 0.06;
			titleSize *= Math.max((w - L * 0.16) / tw, 0.6);
			ctx.font = "bold " + titleSize + "px " + face;
			tw = ctx.measureText(title).width;
		}
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, jaws.width, jaws.height);
		ctx.rect(tx - gap, y - titleSize, tw + gap * 2, titleSize * 2);
		ctx.clip("evenodd");
		box();
		ctx.lineWidth = Math.max(L * (notice ? 0.018 : 0.012), 1);
		ctx.strokeStyle = notice ? notice.color : "rgba(190, 190, 200, 0.9)";
		if (notice) {
			ctx.shadowColor = notice.color;
			ctx.shadowBlur = L * 0.12 * notice.glow;
		}
		ctx.stroke();
		ctx.restore();
		ctx.fillStyle = notice ? "#ffe68c" : "#d8dcff";
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText(title, tx, y);

		// text: the font gets smaller until the whole text fits the box (down to MIN_INFO_FONT);
		// only if it still does not fit, the last line is cut with an ellipsis
		// with an activated ability: first the trigger and the card (gold, bold), then its text
		// foot of an activated ability: how to close it and how many are waiting (two lines if the box is narrow)
		var footSize = Math.max(L * 0.062, 9), footLines = [];
		if (notice) {
			var more = (notice.waiting > 0) ? (notice.waiting === 1 ? "falta 1 más" : "faltan " + notice.waiting + " más") : "";
			ctx.font = footSize + "px " + face;
			var one = "Clic para continuar" + (more ? " · " + more : "");
			footLines = (!more || ctx.measureText(one).width <= innerWidth) ? [one] : ["Clic para continuar", "(" + more + ")"];
		}
		var footRoom = notice ? footSize * (0.9 + 1.25 * footLines.length) : 0;
		// LECTURA AMPLIADA: la carta bajo el cursor, al derecho (giro 0) y ampliada, sobre el texto de la habilidad (en la columna libre de la izquierda)
		var cardSize = (extra && extra.card) ? Math.max(Math.min(innerWidth, L * 1.8, (h - pad * 2) * 0.55), 0) : 0;
		var cardRoom = cardSize > 0 ? cardSize + pad : 0;
		if (cardSize > 0) {
			ctx.save();
			extra.card.draw(x + (w - cardSize) / 2, y + pad + titleSize * 0.6, cardSize / L, undefined, false);
			ctx.restore();
			cardRoom += titleSize * 0.6;
		}
		var room = h - pad * 2 - titleSize * 0.4 - footRoom - cardRoom;
		var headLines = [];
		var layout = function() {
			ctx.font = "bold " + fontSize + "px " + face;
			headLines = notice ? wrapText(ctx, notice.head, innerWidth) : ((extra && extra.head) ? wrapText(ctx, extra.head, innerWidth) : []);
			ctx.font = fontSize + "px " + face;
			return text ? wrapText(ctx, text, innerWidth) : [];
		};
		var lines = layout();
		var headRoom = function() { return headLines.length ? headLines.length * lineHeight + lineHeight * 0.35 : 0; };
		while ((lines.length * lineHeight + headRoom()) > room && fontSize > L * MIN_INFO_FONT) {
			fontSize = Math.max(fontSize * 0.93, L * MIN_INFO_FONT);
			lineHeight = fontSize * 1.34;
			lines = layout();
		}
		room -= headRoom();
		var maxLines = Math.max(Math.floor(room / lineHeight), 1);
		if (lines.length > maxLines) {
			lines = lines.slice(0, maxLines);
			var last = lines[maxLines - 1];
			while (last.length > 0 && ctx.measureText(last + "…").width > innerWidth)
				last = last.slice(0, -1);
			lines[maxLines - 1] = last.replace(/\s+$/, "") + "…";
		}
		ctx.textBaseline = "top";
		var ty = y + pad + titleSize * 0.4 + cardRoom + (lineHeight - fontSize) / 2;
		if (headLines.length) {
			ctx.font = "bold " + fontSize + "px " + face;
			ctx.fillStyle = "#ffe68c";
			for (var hl = 0; hl < headLines.length; hl++) {
				ctx.fillText(headLines[hl], x + pad, ty);
				ty += lineHeight;
			}
			ty += lineHeight * 0.35;
			ctx.font = fontSize + "px " + face;
		}
		ctx.fillStyle = (extra && extra.dim) ? "#9aa0b8" : "#eef0f8";   // "Sin habilidad" in a muted color
		for (var i = 0; i < lines.length; i++) {
			ctx.fillText(lines[i], x + pad, ty);
			ty += lineHeight;
		}
		if (notice) {
			// foot: the time left (a bar that empties) and how to close it
			var fy = y + h - pad * 0.7 - footSize * 1.25 * footLines.length;
			ctx.font = footSize + "px " + face;
			ctx.fillStyle = "rgba(255, 230, 140, 0.9)";
			for (var fl = 0; fl < footLines.length; fl++)
				ctx.fillText(footLines[fl], x + pad, fy + fl * footSize * 1.25);
			var by = fy - footSize * 0.6, bh = Math.max(L * 0.012, 2);
			ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
			ctx.fillRect(x + pad, by, innerWidth, bh);
			ctx.fillStyle = notice.color;
			ctx.fillRect(x + pad, by, innerWidth * Math.max(1 - notice.progress, 0), bh);
		}
		ctx.restore();
	}


	/**
	 * Whose life orb makes the heartbeat sound (Game.settings.HEARTBEAT): the human player with 5 life or less
	 * (against the AI: blue; with two people: the one with less life, blue on a tie). Never when the game is over.
	 * @return {boolean|undefined} PLAYER or OPPONENT, or undefined
	 */
	function heartbeatOwner() {
		if (Game.settings.HEARTBEAT === false || isGameOver())
			return undefined;
		var pl = playerLife(), ol = opponentLife();
		if (Game.modo === "red")   // red: solo late la vida propia
			return (Game.duenoLocal() === Game.PLAYER ? pl : ol) <= 5 ? Game.duenoLocal() : undefined;
		if (Game.settings.OPPONENT_AI !== false)
			return (pl <= 5) ? Game.PLAYER : undefined;
		if (Math.min(pl, ol) > 5)
			return undefined;
		return (pl <= ol) ? Game.PLAYER : Game.OPPONENT;
	}

	/** Motivo de la derrota bajo el resultado (sin vida no hace falta decirlo): sin carta que robar, sin maná, sin jugadas, rendición... */
	function drawLoseReason() {
		if (seRepite()) return;   // ya lo dice el rótulo
		if (state.anulada) {   // red: se desconectaron los dos
			drawFinalText("Partida anulada");
			return;
		}
		var r = state.loseReason, who = (state.loser === Game.PLAYER) ? "El azul" : "El rojo";
		var alt = state.loser === undefined ? null : Game.Victorias.textoFinal(r, !state.loser);   // victoria alternativa (Nexos / Tríada): el motivo es el de quien GANA
		if (alt) {
			drawFinalText(alt.titulo, alt.detalle);
			return;
		}
		var txt = {deck: " no pudo robar: su mazo está vacío", mana: " se quedó sin maná al pagar", hand: " se quedó sin cartas en la mano", cards: " empezó su turno sin cartas",
			moves: " se quedó sin jugadas (ninguna carta que pudiera colocar)", rendicion: " se rindió", abandono: " abandonó la partida"}[r];
		if (!txt || state.loser === undefined) return;
		drawFinalText(who + txt);
	}

	/** Línea de texto bajo el resultado (motivo de la derrota); con `detalle`, el motivo va grande y debajo una línea que explica qué pasó. */
	function drawFinalText(texto, detalle) {
		var ctx = jaws.context, L = Game.CARD_LENGTH;
		ctx.save();
		ctx.globalAlpha = Math.min(1, textAlpha);
		ctx.font = "bold " + Math.max(L * 0.16, 11) + "px 'Open Sans Light', sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.lineWidth = Math.max(L * 0.03, 2);
		ctx.strokeStyle = "rgba(0, 0, 0, 0.8)";
		ctx.fillStyle = "#ffe7a8";
		var y = jaws.height / 2 + L * 0.85;
		if (detalle) {
			ctx.font = "bold " + Math.max(L * 0.22, 14) + "px 'Open Sans Light', sans-serif";
			ctx.lineWidth = Math.max(L * 0.04, 3);
			ctx.strokeText(texto, jaws.width / 2, y, jaws.width * 0.96);
			ctx.fillText(texto, jaws.width / 2, y, jaws.width * 0.96);
			ctx.font = "bold " + Math.max(L * 0.12, 10) + "px 'Open Sans Light', sans-serif";
			ctx.lineWidth = Math.max(L * 0.025, 2);
			ctx.fillStyle = "#f3e7c9";
			y += L * 0.26;
			texto = detalle;
		}
		ctx.strokeText(texto, jaws.width / 2, y, jaws.width * 0.96);
		ctx.fillText(texto, jaws.width / 2, y, jaws.width * 0.96);
		ctx.restore();
	}

	/**
	 * MANÁ VOLÁTIL (VOLATILE_MANA): insignia violeta en el borde del orbe de maná con el maná de bonos que caduca («⚡N»). Late cuando
	 * caduca al final del turno en curso de ese jugador (o de su próximo turno, mientras juega el rival): úsalo o piérdelo.
	 */
	function drawVolatile(owner, x, y, r) {
		if (!Engine.rule(Game, "VOLATILE_MANA") || isGameOver()) return;
		var v = Engine.volatileMana(state, owner);
		if (!(v.total > 0)) return;
		var ctx = jaws.context, urgent = v.expiring > 0 && state.turn === owner;
		var pulse = urgent ? 0.5 + 0.5 * Math.sin(Date.now() / 160) : 0;
		ctx.save();
		ctx.beginPath();
		ctx.arc(x, y, r * (1 + 0.12 * pulse), 0, Math.PI * 2);
		ctx.fillStyle = "rgba(96, 52, 150, 0.92)";
		ctx.shadowColor = "rgba(200, 150, 255, " + (0.6 + 0.4 * pulse) + ")";
		ctx.shadowBlur = r * (0.8 + pulse);
		ctx.fill();
		ctx.shadowBlur = 0;
		ctx.lineWidth = Math.max(r * 0.12, 1);
		ctx.strokeStyle = "rgba(225, 195, 255, 0.9)";
		ctx.stroke();
		ctx.fillStyle = "#f3e6ff";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.font = "bold " + Math.max(r * 0.95, 8) + "px 'Open Sans Light', sans-serif";
		ctx.fillText("⚡" + v.total, x, y + r * 0.04);
		ctx.restore();
		if (urgent) forceRender = true;   // late mientras está a punto de caducar
	}

	/**
	 * Oscurece la mano de `owner` mientras espera (manoOscura, con transición de 250 ms): un velo sobre la banda que ocupan sus cartas.
	 * Solo visual: no cambia qué se ve ni qué se puede hacer.
	 */
	function drawManoOscura(owner, len) {
		var a = manoOscura[owner === Game.PLAYER ? "p" : "o"];
		if (a < 0.005 || len < 1) return;
		var L = Game.CARD_LENGTH, s = Game.handEscala(owner) * L, ctx = jaws.context;
		var p0 = Game.handPos(owner, 0, len, false), p1 = Game.handPos(owner, len - 1, len, false);
		var x = p0.x - s / 2, y0 = p0.y - s / 2, w = p1.x - p0.x + s, h = p1.y - p0.y + s;
		ctx.save();
		ctx.fillStyle = "rgba(6, 6, 12, " + a + ")";
		ctx.beginPath();
		if (ctx.roundRect) ctx.roundRect(x, y0, w, h, s * 0.05); else ctx.rect(x, y0, w, h);
		ctx.fill();
		ctx.restore();
	}

	/**
	 * Draws the two counters of a player side by side, both of the same size: life (left) and mana (right).
	 */
	function drawCounters(s, life, mana, owner) {
		// placa + cinta con el nombre (HUD «Frente a frente»); en turno el borde toma el color del jugador y pulsa, esperando es dorado tenue
		var enTurno = turnoActivo() && state.turn === owner;
		Game.Hud.dibujarMarco(s.hud, Game.hudNombre(owner), enTurno ? {turno: true, color: Game.Hud.colorDe(owner), alfa: Game.Hud.pulso(), fondo: Game.Hud.fondoDe(owner)} : {turno: false});
		Game.Hud.dibujarAlma(s.hud, Game.Hud.colorDe(owner), almaAlfa[owner === Game.PLAYER ? "p" : "o"]);   // alma de turno sobre la placa (con fundido de ~300 ms)
		var rk = (owner === Game.PLAYER) ? "p" : "o", resiliente = false;
		if (Engine.rule(state.rules, "BONUS_RACHA")) {   // aura dorada de RACHA en la cinta (nivel = state.<lado>.racha), con destello al romperse
			var rr = rachaRota[rk];
			Game.Hud.dibujarRacha(s.hud, side(owner).racha || 0, rr ? {t: Date.now() - rr.en, nivel: rr.nivel} : null);
		}
		Game.Victorias.dibujarTriada(s.hud, owner, state.rules);   // los tres marcadores de la Tríada junto a la placa (VICTORIA_TRIADA)
		if (!isGameOver())   // RESILIENCIA activa (misma condición del motor): brillo tenue en los orbes
			resiliente = Engine.resilienciaActiva(state.rules, Engine.life(state, owner), Engine.life(state, !owner));
		if (Game.settings.COUNTER_ORBS !== false) {
			// orbs: the liquid goes down as life is lost and mana is spent (full = what the game started with)
			// the life orb trembles when hit (FX.orbShake) and beats with a heartbeat when life is critical
			var who = side(owner), key = (owner === Game.PLAYER) ? "p" : "o", shake = Game.FX.orbShake(owner);
			Game.Gauge.draw(key + "-life", s.vpX + shake.x, s.counterY + shake.y, s.gaugeR, life, life / Math.max(who.startLife, 1), "life", "Vida",
				{heartbeat: heartbeatOwner() === owner, resiliencia: resiliente});
			// full = the mana this player started with (START_MANA, plus the bonus of whoever starts), as life is full at its own startLife
			var startMana = Game.START_MANA + ((state.first === owner) ? Game.FIRST_PLAYER_EXTRA_MANA + Engine.rule(Game, "FIRST_PLAYER_MANA_PER_TURN") : 0);
			Game.Gauge.draw(key + "-mana", s.manaX, s.counterY, s.gaugeR, mana, mana / Math.max(startMana, 1), "mana", "Maná", {resiliencia: resiliente});
			drawVolatile(owner, s.manaX + s.gaugeR * 0.78, s.counterY - s.gaugeR * 0.78, s.gaugeR * 0.36);
			return;
		}
		drawCounter(life, s.vpX, s.counterY, s.counterSize, ["Vida"], "#ffd9d9", "#d65a5a", s.w * 0.4);
		drawCounter(mana, s.manaX, s.counterY, s.counterSize, ["Maná"], "#e6f3ff", "#4f86d6", s.w * 0.4);
	}




	/**
	 * Draws the card being dragged under the mouse, and highlights the place where it would go:
	 * "Sacrificios" (gives mana), "Destierro" (no mana) or an empty cell of the board (plays it).
	 */
	function drawDrag() {
		if (drag === undefined || !drag.moved)
			return;
		var hand = turnHand();
		var card = hand[drag.index];
		if (card === undefined)
			return;
		var L = Game.CARD_LENGTH;
		var ctx = jaws.context;
		var target = getDropTarget(jaws.mouse_x, jaws.mouse_y);
		if (target !== undefined) {
			ctx.save();
			ctx.lineWidth = Math.max(L * 0.025, 2);
			ctx.strokeStyle = (target.kind === "exile") ? "#c9a0ff" : (target.kind === "sacrifice") ? "#ff9f43" : "#ffe066";
			ctx.strokeRect(target.x, target.y, target.w, target.h);
			ctx.font = "bold " + (L * 0.1) + "px 'Open Sans Light', sans-serif";
			ctx.textAlign = "center";
			ctx.fillStyle = ctx.strokeStyle;
			var label = (target.kind === "exile") ? "Desterrar (sin maná)" :
				(target.kind === "sacrifice") ? "Sacrificar (+" + Engine.sacrificeMana(card, Game, Engine.life(state, state.turn), Engine.life(state, !state.turn)) + " maná)" : "";
			if (label) {
				if (target.kind === "exile") {
					ctx.textAlign = "left";
					ctx.fillText(label, target.x, target.y + target.h + L * 0.12);
				} else
					ctx.fillText(label, target.x + target.w / 2, target.y - L * 0.05);
			}
			ctx.restore();
		}
		ctx.save();
		ctx.globalAlpha = 0.9;
		card.drawHandCard(jaws.mouse_x, jaws.mouse_y, Game.HAND_CARD_SCALE);
		ctx.restore();
	}

	/** Shows the number of cards in the "Destierro" zone on its button. */
	function updateExileButton() {
		var count = state.player.exile.length + state.opponent.exile.length;
		if (count === shownExileCount)
			return;
		shownExileCount = count;
		var label = document.getElementById("exile-count");
		if (label)
			label.textContent = count;
	}

	/**
	 * Draws the "Sacrificios" box.
	 * @param {bool} active whether or not cards can be sacrificed now (a person's turn)
	 */
	function drawSacrificeZone(active) {
		var L = Game.CARD_LENGTH;
		var zone = getSacrificeArea();
		var portalArea = getPortalArea();
		var ctx = jaws.context;
		// labels below the portal (reduced until they fit the box)
		ctx.save();
		// small: the portal already says what it is
		var fontSize = Math.max(L * 0.062, 8);
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.font = fontSize + "px 'Open Sans Light', sans-serif";
		ctx.fillStyle = active ? "rgba(255, 255, 255, 0.8)" : "rgba(255, 255, 255, 0.45)";
		var below = portalArea.y + portalArea.size / 2;
		ctx.fillText((Game.vertical || Game.tactil) ? "Sacrificios" : "Sacrificios (tecla D)", zone.x + zone.w / 2, below + fontSize * 0.9, zone.w * 0.96);
		ctx.restore();

		// the portal (black hole); it glows while it swallows a card
		var portal = portalArea;
		var flare = 0;
		for (var i = 0; i < swallows.length; i++) {
			if (swallows[i].target === undefined)  // only the cards that go into the portal
				flare = Math.max(flare, Math.sin(Math.PI * Math.min(swallows[i].t / SWALLOW_TIME, 1)));
		}
		if (flare > 0) {
			ctx.save();
			var g = ctx.createRadialGradient(portal.x, portal.y, 0, portal.x, portal.y, portal.size * 0.62);
			g.addColorStop(0, "rgba(220, 120, 255, " + (0.75 * flare) + ")");
			g.addColorStop(1, "rgba(120, 40, 230, 0)");
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.arc(portal.x, portal.y, portal.size * 0.62, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		}
		var sprite = Game.Portal.getSprite();
		if (sprite !== undefined) {
			sprite.setScale(portal.size / Game.Portal.FRAME_SIZE);
			sprite.alpha = active ? 1 : 0.7;
			sprite.drawCentered(portal.x, portal.y);
			sprite.alpha = 1;
		}
	}

	/**
	 * Draws the cards being swallowed by the portal: each one flies from the hand
	 * to the portal along a curve, spinning and shrinking until it disappears.
	 */
	function drawSwallows() {
		if (swallows.length < 1)
			return;
		var L = Game.CARD_LENGTH;
		var ctx = jaws.context;
		for (var i = 0; i < swallows.length; i++) {
			var s = swallows[i];
			var portal = s.target || getPortalArea();  // "Sacrificios" portal, or the "Destierro" button
			var p = Math.min(s.t / SWALLOW_TIME, 1);
			var e = p * p;  // it speeds up when it gets closer to the black hole
			var cx = (s.x + portal.x) / 2, cy = Math.min(s.y, portal.y) - L * 0.6;
			var x = (1 - e) * (1 - e) * s.x + 2 * (1 - e) * e * cx + e * e * portal.x;
			var y = (1 - e) * (1 - e) * s.y + 2 * (1 - e) * e * cy + e * e * portal.y;
			var scale = Game.HAND_CARD_SCALE * Math.max(0.02, Math.pow(1 - e, 1.3));  // it starts at the size of a hand card
			ctx.save();
			ctx.translate(x, y);
			ctx.rotate(e * Math.PI * 6 * ((s.owner == Game.PLAYER) ? 1 : -1));
			ctx.scale(scale, scale);
			if (!s.faceUp && !Game.isHandVisible(s.owner) && Game.Image.CARD_BACK !== undefined)
				Card.drawBack(0, 0, 1);   // hidden cards are swallowed face down
			else
				s.card.draw(-L / 2, -L / 2);
			ctx.restore();
		}
	}

	/**
	 * Shows a message in the center of the board (a picture of img/special.png).
	 */
	function showMessage(img) {
		if (img === undefined)
			return;
		message = {img: img, time: 0, dur: MESSAGE_TIME};
		messageQueue = [];
		messageSound(img);
	}

	/**
	 * Sound of a message, when it appears: "Línea!" LINE, "Plus!" LINE and PLUS 0.2 s later (one phrase that
	 * keeps rising), "Elemental!", "Super!", "Combo!" and "Lleno!" their own; "Sacrificio!" has the portal's.
	 */
	function messageSound(img) {
		var I = Game.Image;
		if (img === I.SPECIAL_LINE)
			Game.Sound.play("LINE");
		else if (img === I.SPECIAL_PLUS) {
			Game.Sound.play("LINE");
			Game.Sound.later("PLUS", 200);
		}
		else if (img === I.SPECIAL_ELEMENTAL)
			Game.Sound.play("ELEMENTAL");
		else if (img === I.SPECIAL_SUPER)
			Game.Sound.play("SUPER");
		else if (img === I.SPECIAL_COMBO)
			Game.Sound.play("COMBO");
		else if (img === I.SPECIAL_FULL)
			Game.Sound.play("FULL");
	}

	/**
	 * Sound of a card placed on the board, when it lands (the card first rises from the hand): PLACE, and on a
	 * cell with an element the accent of that element (+1: same element) or the dull one (−1: another element).
	 */
	function placeSound(card, position) {
		// it sounds when the card hits the board (just before the play is resolved: PLACE first, then CAPTURE),
		// not on a timer: the landing depends on the animation (see the "placing" phase in update)
		Game.Sound.play("PLACE");
		var el = (state.elements === undefined) ? 0 : state.elements[position];
		if (el)
			Game.Sound.play((card.element == el) ? SOUND_ELEMENT_KEYS[el] : "ELEM_MISMATCH");
	}

	/**
	 * Draws the current message: it pops in, stays and fades out.
	 */
	function drawMessage() {
		if (message === undefined)
			return;
		var t = message.time;
		var dur = message.dur;
		// estilo forja (24-nov-2026, Game.settings.FX.TEXT_STYLE): el mensaje se escribe en metal sobre humo en lugar de la imagen lila
		var I = Game.Image, forge = Game.FX && Game.FX.forgeOn && Game.FX.forgeOn() && Game.FX.drawForgeMessage;
		// (25-nov-2026) mientras haya un texto de bono en el centro, el mensaje no se dibuja encima
		if (Game.FX && Game.FX.bannerShowing && Game.FX.bannerShowing())
			return;
		if (forge) {
			var words = [[I.SPECIAL_LINE, "Línea", "214,220,230"], [I.SPECIAL_PLUS, "Plus", "242,140,52"], [I.SPECIAL_SUPER, "Super", "226,186,104"],
				[I.SPECIAL_ELEMENTAL, "Elemental", "214,220,232"], [I.SPECIAL_COMBO, "Combo", "255,112,46"], [I.SPECIAL_FULL, "Lleno", "196,200,210"],
				[I.SPECIAL_SACRIFICE, "Sacrificio", "200,40,40"]];
			for (var w = 0; w < words.length; w++)
				if (message.img === words[w][0]) { Game.FX.drawForgeMessage(words[w][1], t, dur, words[w][2]); return; }
		}
		var alpha = (t < 150) ? t / 150 : (t > dur - 300) ? Math.max(0, (dur - t) / 300) : 1;
		var pop = (t < 180) ? 1.25 - 0.25 * (t / 180) : 1;
		var base = Game.CARD_LENGTH / 256;
		message.img.setScale(base * pop);
		message.img.alpha = alpha;
		message.img.drawCentered(jaws.width / 2, jaws.height / 2);
		message.img.setScale(base);
		message.img.alpha = 1;
	}

	/**
	 * Draws the summary of the mana bonuses of the last play below the counters of the player who got them:
	 * "+N Maná" and each bonus with its value (the list comes from the "bonus" events of the play).
	 */
	function drawComboBonus() {
		var L = Game.CARD_LENGTH;
		var ctx = jaws.context;
		var c = comboShown.combo;
		var s = getSideArea(Game.ladoDerecho(comboShown.owner));
		var x = s.cx, bw = s.w, bx = s.x;
		var y = s.deckY - L * 0.12;
		var alpha = Math.min(1, (comboShown.dur - comboShown.time) / 400, 0.2 + comboShown.time / 200);
		var parts = [];
		var list = c.bonuses || [];
		for (var b = 0; b < list.length; b++)
			parts.push(Game.bonusText(list[b]).replace(/[¡!]/g, "") + " +" + list[b].cantidad);
		ctx.save();
		ctx.globalAlpha = Math.max(alpha, 0);
		ctx.fillStyle = "rgba(8, 10, 24, 0.82)";
		if (Game.vertical) {   // sobre las pilas, sin salirse de la pantalla por abajo
			bw = L * 1.4;
			x = (s.deckX + s.pileX) / 2;
			bx = x - bw / 2;
			y = Math.min(y, jaws.height - L * (0.18 + 0.13 * parts.length));
		}
		ctx.fillRect(bx, y - L * 0.14, bw, L * (0.3 + 0.13 * parts.length));
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.lineJoin = "round";
		ctx.strokeStyle = "#0b0d18";
		var size = L * 0.16;
		ctx.font = "bold " + size + "px 'Open Sans Light', sans-serif";
		ctx.lineWidth = size * 0.22;
		ctx.fillStyle = "#7fe0ff";
		ctx.strokeText("+" + c.total + " Maná", x, y);
		ctx.fillText("+" + c.total + " Maná", x, y);
		size = L * 0.095;
		ctx.font = size + "px 'Open Sans Light', sans-serif";
		ctx.lineWidth = size * 0.25;
		ctx.fillStyle = "#ffffff";
		var lines = [];
		for (var i = 0; i < parts.length; i++)
			lines = lines.concat(wrapText(ctx, parts[i], bw * 0.95));
		for (var j = 0; j < lines.length; j++) {
			var ly = y + L * 0.17 + j * size * 1.3;
			ctx.strokeText(lines[j], x, ly);
			ctx.fillText(lines[j], x, ly);
		}
		ctx.restore();
	}


	/**
	 * Marks a board card with an "aura" (trigger 4: its ability lasts while it is on the board):
	 * a golden frame and the badge at its bottom-left corner.
	 */
	function drawBoardAura(pos, turnsLeft, total) {
		var L = Game.CARD_LENGTH;
		var ctx = jaws.context;
		var x = Game.cellX(pos) - L / 2, y = Game.cellY(pos) - L / 2;
		ctx.save();
		ctx.strokeStyle = "rgba(255, 230, 140, 0.85)";
		ctx.lineWidth = Math.max(L * 0.022, 2);
		ctx.shadowColor = "rgba(255, 230, 140, 0.9)";
		ctx.shadowBlur = L * 0.08;
		ctx.strokeRect(x + L * 0.025, y + L * 0.025, L * 0.95, L * 0.95);
		ctx.restore();
		if (turnsLeft === Infinity)
			drawAuraBadge(x + L * 0.13, y + L * 0.87, L * 0.075);
		else
			drawTurnsBadge(x + L * 0.13, y + L * 0.87, L * 0.085, turnsLeft, total);
	}


	/**
	 * Marks a graveyard pile when it has cards with an aura in the graveyard (trigger 8): the badge with
	 * the number of those cards, at the top-right corner of the pile (the list shows which ones).
	 */
	function drawGraveyardAura(grave, s) {
		// without limit: the sign ∞ and how many; with a countdown: the turns left of the one that ends first
		var n = 0, soonest, total = 0;
		for (var i = 0; i < grave.length; i++) {
			var left = Engine.abilityTurnsLeft(state, grave[i]);
			if (left === Infinity)
				n++;
			else if (left > 0 && (soonest === undefined || left < soonest)) {
				soonest = left;
				total = grave[i].turnos;
			}
		}
		var L = Game.CARD_LENGTH;
		var half = L * s.pileScale * 0.46;
		if (n > 0)
			drawAuraBadge(s.pileX + half - L * 0.02, s.pileY - half + L * 0.02, L * 0.06, n);
		if (soonest !== undefined)
			drawTurnsBadge(s.pileX - half + L * 0.02, s.pileY + half - L * 0.02, L * 0.065, soonest, total);   // bottom-left: the corners above have the cost and the ∞
	}

	/**
	 * The activated ability being announced (first of the queue), for the "Habilidad" box: the trigger and
	 * the card as a header, its text, and the border in the owner's color, glowing when it arrives.
	 */
	function getAbilityNotice() {
		if (abilityQueue.length < 1 || isGameOver())
			return undefined;
		var a = abilityQueue[0];
		var blue = (a.owner === Game.PLAYER);
		var glow = (a.time < 900) ? 0.6 + 0.4 * Math.cos(a.time / 900 * Math.PI * 3) : 0.35;
		return {
			head: "⚡ " + (Game.TRIGGERS[a.code] || "Habilidad").replace(/,$/, "") + " — " + a.card.name + (blue ? " (azul)" : " (rojo)") +
				(a.turnos > 0 ? " · dura " + a.turnos + (a.turnos === 1 ? " turno" : " turnos") : ""),
			text: Game.abilityText(a.card),
			color: blue ? "#5f9cff" : "#ff6a6a",
			glow: glow,
			waiting: abilityQueue.length - 1,
			progress: a.time / abilityTime()
		};
	}

	/** Closes the activated ability shown now (click on the box, Z / Enter); the next one follows. */
	function dismissAbility() {
		if (abilityQueue.length < 1)
			return false;
		abilityQueue.shift();
		forceRender = true;
		Game.Sound.SELECT.play();
		return true;
	}

	/** Whether or not a point is over the "Habilidad" box. */
	function isOverInfoBox(px, py) {
		var a = getInfoBoxArea();
		return px >= a.x && px <= a.x + a.width && py >= a.top && py <= a.bottom;
	}

	/**
	 * Abilities in force now, for the list "Habilidades activas": the auras in their zone (trigger 4 on the
	 * board, 8 in a graveyard) and the abilities with a countdown still running ("turnos"), wherever their card is.
	 * @return {array} [{card, code, where: "board"|"graveyard"|"other", owner, position, turnsLeft}]
	 */
	function activeAbilities() {
		var all = Engine.activeAbilities(state), list = [];
		for (var i = 0; i < all.length; i++) {
			// a card of a hidden hand is not listed: it would reveal it
			if (all[i].where === "other" && side(all[i].owner).hand.indexOf(all[i].card) >= 0 && !Game.isHandVisible(all[i].owner))
				continue;
			list.push(all[i]);
		}
		return list;
	}

	/** Numbers on the two small buttons of the top-left corner: abilities activated so far and in force now. */
	var shownAbilityCounts;
	function updateAbilityButtons() {
		var active = activeAbilities(), key = abilityHistory.length + "|";
		for (var k = 0; k < active.length; k++)
			key += active[k].card.uid + ":" + active[k].turnsLeft + ",";
		if (key === shownAbilityCounts)
			return;
		shownAbilityCounts = key;
		var a = document.getElementById("ability-log-count"), b = document.getElementById("ability-active-count");
		if (a)
			a.textContent = abilityHistory.length;
		if (b)
			b.textContent = active.length;
		if (Game.Viewer && Game.Viewer.isOpen() && (Game.Viewer.kind === "abilityLog" || Game.Viewer.kind === "abilityActive"))
			Game.Viewer.render();
	}

	// ---------------------------------------------------------------- JUEGO EN RED (js/red/red.js)

	/** Semilla de la partida en red (la fija el anfitrión en la configuración). */
	var semillaRed;
	/** Mazos de la partida en red (config.mazos del anfitrión, ya validados) y los descartados (config.avisos). */
	var mazosRed, avisosRed;

	/**
	 * Ganchos de la sesión de red (Game.Red.crearSala / unirse): ver la descripción en js/red/red.js. La partida local usa los mismos
	 * flujos que contra la IA (animaciones, eventos); lo único propio de la red es que las acciones llegan ya validadas por el anfitrión.
	 */
	this.redGanchos = function() {
		return {
			crearPartida: redEmpezar,
			aplicar: redAplicar,
			puedeAplicar: redPuedeAplicar,
			reiniciar: redReiniciar,
			turno: function() { return (state !== undefined && state.phase === "turn") ? state.turn : undefined; },
			terminada: function() { return state !== undefined && isGameOver(); },
			alEstado: function() { forceRender = true; if (Game.RedUI) Game.RedUI.alEstado(); },
			alRechazo: function(info) { if (Game.RedUI) Game.RedUI.rechazo(info); },
			alInvalida: function(accion) {
				Game.Sound.play("INVALID");
				if (accion && accion.type === "auction" && Game.Auction.isBusy() && Game.Auction.stage === "espera")
					Game.Auction.reabrir();   // oferta no válida: se vuelve a pedir
			},
			alError: function(mensaje) { if (Game.RedUI) Game.RedUI.error(mensaje); },
			registro: function() { return Game.Historial ? Game.Historial.registroRed() : null; },   // invitado: su copia de la partida para el anfitrión
			alRegistro: function(registro, id) { if (Game.Historial) Game.Historial.recibirRegistro(registro, id); }
		};
	};

	/** Mi oferta secreta de la subasta (la sesión la envía al anfitrión, que aplica la subasta con las dos). */
	this.redOfrecer = function(oferta) { return Game.Red.sesion ? Game.Red.sesion.ofrecer(oferta) : false; };

	/** Empieza la partida en red: el invitado ve el tablero girado 180 grados (vista invertida); semilla y reglas son las del anfitrión. */
	function redEmpezar(config) {
		var s = Game.Red.sesion;
		Game.vistaInvertida = !!(s && !s.anfitrion);
		semillaRed = config.semilla; mazosRed = config.mazos; avisosRed = config.avisos;
		Game.Titulo.ocultar();
		Game.enMenu = false;
		restart(true);
		if (Game.RedUI) Game.RedUI.alEmpezar();
	}

	/** Reconstruye la partida (misma semilla) y repite la lista completa de acciones sin animar: reconexión o recarga de la pestaña. */
	function redReiniciar(config, acciones) {
		var s = Game.Red.sesion;
		Game.vistaInvertida = !!(s && !s.anfitrion);
		semillaRed = config.semilla; mazosRed = config.mazos; avisosRed = undefined;   // (el aviso solo al empezar, no al reconectar)
		Game.Titulo.ocultar();
		Game.enMenu = false;
		restart(true);
		init = true; timer = 0; loadCardCount = Game.HAND_SIZE * 2;   // sin reparto animado
		var aplicar = function(accion) {   // sin animar, pero anotada en el historial
			var previo = Game.Historial ? Game.Historial.antes(state, accion) : null, evs = Engine.apply(state, accion).events;
			if (previo) Game.Historial.anotar(state, accion, evs, previo);
			if (Game.Album) Game.Album.alEventos(evs, state);
		};
		for (var i = 0; i < acciones.length; i++) {
			aplicar(acciones[i]);
			if (acciones[i].type === "play") {   // el resto del turno lo deriva cada cliente de la jugada
				if (state.phase === "placed") aplicar({type: "resolve"});
				if (state.phase === "resolved") aplicar({type: "endTurn"});
			}
		}
		Game.FX.clear();
		abilityQueue = []; message = undefined; messageQueue = []; comboShown = undefined; swallows = [];
		anim = undefined; selectedCard = 0; selectedPosition = -1; textAlpha = isGameOver() ? 1 : 0;
		Game.Victorias.sincronizar(state);   // repetición de la partida en red: auras y marcadores como el estado, sin animar
		forceRender = true;
		if (Game.RedUI) Game.RedUI.alEmpezar();
	}

	/** ¿Puede aplicarse ya esta acción? No mientras hay una jugada a medias, habilidades por mostrar o la subasta animándose. */
	function redPuedeAplicar(accion) {
		if (state === undefined || !init)
			return false;
		if (accion.type === "rendirse")
			return true;   // se puede en cualquier momento
		if (accion.type === "auction")
			return state.phase === "auction" && Game.Auction.isBusy() && Game.Auction.stage === "espera";
		return anim === undefined && abilityQueue.length === 0 && state.phase === "turn" && !Game.Auction.isBusy();
	}

	/** Aplica una acción de la red (ya validada por el anfitrión; el anfitrión la valida aquí mismo con el motor). Devuelve {ok, reason}. */
	function redAplicar(accion) {
		var ok = false;
		ultimoInvalido = undefined;
		switch (accion.type) {
		case "play":
			ok = actReal(accion);
			if (ok) { anim = {phase: "placing"}; selectedCard = 0; selectedPosition = -1; }
			break;
		case "sacrifice":
			ok = actReal(accion);
			if (ok) { selectedCard = Math.min(selectedCard, Math.max(turnHand().length - 1, 0)); selectedPosition = -1; }
			break;
		case "exhume":
			ok = actReal(accion);
			break;
		case "auction": {
			var r = Game.instance.resolveAuction(accion.player, accion.opponent);
			ok = !!r;
			if (r) Game.Auction.mostrar(r); else ultimoInvalido = "offer";
			break;
		}
		case "rendirse":
		case "abandono":
		case "anular":
			ok = actReal(accion);
			if (ok) {
				Game.Auction.close();
				if (Game.Menu) Game.Menu.close();
				forceRender = true;
			}
			break;
		default:
			ultimoInvalido = "no permitida";
		}
		return {ok: !!ok, reason: ok ? undefined : ultimoInvalido};
	}

	// ---------------------------------------------------------------- API para el menú y las listas (viewer.js)

	/** Abilities (called from the graveyard viewer and the testing panel): moves through the engine. */
	this.exileCard = function(owner, from, index) {
		var r = Engine.apply(state, {type: "move", fromOwner: owner, from: from, index: index, toOwner: owner, to: "exile"});
		handleEvents(r.events);
		return r.events[r.events.length - 1].type !== "invalid";
	};
	this.graveyardToHand = function(owner, index) {
		return this.moveCard(owner, "graveyard", index, owner, "hand") !== undefined;
	};
	/** EXHUMAR (the graveyard list): can a person exhume from this graveyard now (own graveyard, their turn, before placing)? */
	this.canExhume = function(owner) { return canAct() && state.turn === owner && Engine.canExhume(state); };
	/** EXHUMAR: maná que daría exhumar `card` ahora del cementerio de `owner` (su valor más el UMBRAL si ese cementerio tiene cartas de sobra). */
	this.exhumeMana = function(owner, card) { return Engine.exhumeMana(card, Game) + Engine.umbralMana(side(owner).graveyard.length, Game); };
	/** EXHUMAR: sacrifices a card of the own graveyard for its simple mana (it goes to the Destierro). */
	this.exhume = function(owner, index) {
		if (!this.canExhume(owner) || !confirmNoMoves({type: "exhume", index: index}))
			return false;
		return act({type: "exhume", index: index});
	};
	this.sacrificeFromGraveyard = function(owner, index) {
		return act({type: "graveyardSacrifice", owner: owner, index: index});
	};
	this.moveCard = function(fromOwner, from, index, toOwner, to) {
		var r = Engine.apply(state, {type: "move", fromOwner: fromOwner, from: from, index: index, toOwner: toOwner, to: to});
		handleEvents(r.events);
		for (var i = 0; i < r.events.length; i++) {
			if (r.events[i].type === "move")
				return r.events[i].card;
		}
		return undefined;
	};
	this.zoneSize = function(owner, zone) { var z = Engine.zone(state, owner, zone); return z ? z.length : 0; };
	/** The ability shown now (in the "Habilidad" box), or undefined; the ones waiting come after it. */
	this.shownAbility = function() { return abilityQueue[0]; };
	this.pendingAbilities = function() { return abilityQueue.length; };
	this.dismissAbility = function() { return dismissAbility(); };
	/** Every ability activated in this game (oldest first): {n, turn, card, code, owner}. */
	this.getAbilityHistory = function() { return abilityHistory; };
	/** Continuous abilities in force now: {card, where, owner, position}. */
	this.getActiveAbilities = function() { return activeAbilities(); };
	/** Turns left of the ability of a card: Infinity (aura without limit, in its zone), a number, or 0 (not in force). */
	this.abilityTurnsLeft = function(card) { return Engine.abilityTurnsLeft(state, card); };
	/** RENDIRSE, ya confirmado (Game.Abandonar). false si no se pudo (partida terminada, conexión en pausa). */
	this.rendirse = function() { return !!rendirse(); };
	/** The engine state (read only for the menu and the lists; tests). */
	this.getState = function() { return state; };

	/** The "Destierro" zone of a player (sacrificed and banished cards, oldest first). */
	this.getExile = function(owner) { return side(owner).exile; };

	/**
	 * Carta física leída con el teléfono (js/interfaz/lector_ui.js): si está en la mano de quien juega ahora, queda elegida como con un clic; la
	 * casilla se elige en pantalla. Nunca dice nada de las cartas del rival.
	 * @return {string} "elegida" | "enMazo" | "usada" | "ajena" | "noToca" | "sinPartida"
	 */
	this.elegirCartaLeida = function(id) {
		if (!init || state === undefined || isGameOver()) return "sinPartida";
		if (Game.modo === "tutorial" || !canAct() || (drag !== undefined && drag.moved)) return "noToca";
		var yo = state.turn, mano = turnHand(), i, esa = function(c) { return !!c && c.id === id; };
		var mia = function(c) { return esa(c) && (c.deckOwner === yo || c.originalOwner === yo); };
		for (i = 0; i < mano.length; i++)
			if (esa(mano[i])) {
				selectedCard = i;
				selectedPosition = -1;
				Game.PilaMano.fijar(yo, i);
				clearPinnedCard();
				return "elegida";
			}
		if (side(yo).deck.some(esa)) return "enMazo";
		var fuera = state.board.concat(state.player.graveyard, state.opponent.graveyard, state.player.exile, state.opponent.exile);
		return fuera.some(mia) ? "usada" : "ajena";
	};

	/** Whether or not it is the turn of the human player and they can act now. */
	this.isPlayerTurn = function() { return canAct() && state.turn == Game.PLAYER; };

	// ---- SUBASTA DE INICIO (Game.Auction en viewer.js) ----
	/** Datos para el recuadro: si el rival es la IA, oferta máxima y maná inicial. */
	this.auctionInfo = function() {
		return {ai: Game.settings.OPPONENT_AI !== false, max: Engine.auctionMaxBid(Game), mana: Engine.rule(Game, "START_MANA"),
			mode: Engine.auctionMode(Game), maxCards: Engine.auctionMaxCards(Game)};
	};
	/** SUBASTA DE CARTAS: índices de la mano que ofrece la IA de un jugador (la del rival, o la de F1 para quien elige). */
	this.aiAuctionOffer = function(owner) {
		var guion = (Game.modo === "tutorial" && owner === Game.OPPONENT) ? Game.Tutorial.ofertaRival() : null;   // Aprende TRIKA: la escena fija cuántas cartas ofrece el rival (las primeras de su mano)
		if (guion !== null) {
			var tope = Math.min(guion, Engine.auctionMaxCards(Game, side(owner).hand.length)), idx = [];
			for (var k = 0; k < tope; k++) idx.push(k);
			return idx;
		}
		return (owner === Game.PLAYER ? playerAI : opponentAI).auctionOffer(Engine.auctionMaxCards(Game, side(owner).hand.length));
	};
	/** Oferta de la IA de un jugador (la del rival, o la de F1 para quien escribe). */
	/** Mano inicial de un jugador para el recuadro de la subasta (se puja después de verla): valores, coste y elemento de cada carta. */
	this.auctionHand = function(owner) {
		return side(owner).hand.map(function(c) { return {id: c.id, ranks: c.ranks.slice(), mana: c.mana, element: c.element || 0, level: c.level}; });
	};
	this.aiAuctionBid = function(owner) { return (owner === Game.PLAYER ? playerAI : opponentAI).auctionBid(Engine.auctionMaxBid(Game)); };
	/** Aplica la subasta en el motor; devuelve su evento ({bids, winner, tie, cost}) o null si no es válida. */
	this.resolveAuction = function(bidPlayer, bidOpponent) {
		var accion = {type: "auction", player: bidPlayer, opponent: bidOpponent}, previo = Game.Historial ? Game.Historial.antes(state, accion) : null;
		var evs = Engine.apply(state, accion).events;
		if (previo) Game.Historial.anotar(state, accion, evs, previo);
		if (Game.modo === "tutorial") Game.Tutorial.alEventos(evs, state);   // Aprende TRIKA: «ganar la subasta» es un paso más
		if (Game.Album) Game.Album.alEventos(evs, state);   // ÁLBUM: las cartas de la subasta, boca arriba
		for (var i = 0; i < evs.length; i++)
			if (evs[i].type === "auction") {
				if (window.console && console.info)   // de la subasta de cartas solo las cantidades (las del perdedor no se revelan)
					console.info("TRIKA: subasta de inicio azul " + evs[i].bids.player + " / rojo " + evs[i].bids.opponent + (evs[i].mode === "cartas" ? " cartas" : "") + (evs[i].tie ? " (empate, sorteo)" : "") +
						": empieza el " + (evs[i].winner === Game.PLAYER ? "azul" : "rojo") + " y " + (evs[i].mode === "cartas" ? "destierra " + evs[i].cost : "paga " + evs[i].cost));
				return evs[i];
			}
		return null;
	};
	/** Fin de la animación de la subasta: el orbe del ganador muestra lo que pagó y empieza la partida. */
	this.auctionDone = function(r) {
		if (r && r.mode === "cartas") {   // las cartas del ganador vuelan de su mano al Destierro (boca arriba)
			if (r.exiled && r.exiled.length) {
				var ex = getExileArea();
				for (var k = 0; k < r.exiled.length; k++)
				{
					swallowFromHand(r.exiled[k], r.winner, r.indices[k], r.handLength, {x: ex.x, y: ex.y});
					swallows[swallows.length - 1].faceUp = true;
				}
				Game.Sound.play("BANISH");
			}
		} else if (r && r.cost > 0) Game.FX.manaSpent(r.winner, r.cost);
		Game.Sound.play("START");   // empieza la partida (sin subasta lo marca el cristal)
		selectedCard = 0; selectedPosition = -1; forceRender = true;
	};

	/**
	 * Depuración (consola): muestra el rótulo de turno de `owner` (true = azul) congelado a `t` ms de su animación (0 a 1200; 500 = en pleno);
	 * sin argumentos lo suelta y sigue su curso. Ej.: jaws.game_state.depurarRotulo(true, 500)
	 */
	this.depurarRotulo = function(owner, t) {
		if (t === undefined) { rotuloCongelado = false; return; }
		rotulo = {owner: owner, texto: Game.textoTurno(owner), t: t};
		rotuloCongelado = true;
		forceRender = true;
	};
	/** Prueba: estado del rótulo ({owner, texto, t} o undefined) y oscuridad actual de las manos. */
	this.estadoTurnoHud = function() { return {rotulo: rotulo, oscuro: {p: manoOscura.p, o: manoOscura.o}, alma: {p: almaAlfa.p, o: almaAlfa.o}, activo: turnoActivo()}; };

	/** The player (PLAYER/OPPONENT) whose turn a person is playing now, or undefined. */
	this.humanTurnOwner = function() { return canAct() ? state.turn : undefined; };

	/** The graveyard of a player (cards taken off the board, oldest first). */
	this.getGraveyard = function(owner) { return side(owner).graveyard; };
};
