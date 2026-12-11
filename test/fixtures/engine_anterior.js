"use strict";

/**
 * TRIKA — motor de reglas puro.
 *
 * Este módulo no sabe nada de pantalla, sonido ni animaciones: recibe un estado y una acción y devuelve
 * el estado actualizado y la lista de eventos que ocurrieron (captura, línea, combo, derrota...). La capa
 * gráfica (main.js) solo anima esos eventos; la IA, el simulador de equilibrio y las pruebas usan el motor
 * directamente, y un servidor o el tablero físico podrán usar el mismo archivo.
 *
 * Azar: el estado lleva un generador con semilla (mulberry32). Misma semilla + mismas acciones = misma
 * partida (ver state.seed y state.history), lo que permite repetir y depurar una partida exacta.
 *
 * Una jugada se aplica en tres fases, para que la pantalla pueda animar entre ellas:
 *   "play"    coloca la carta y la cobra (regla MANA_CHARGE = "start")
 *   "resolve" capturas, líneas, combos, tablero lleno (y el cobro si MANA_CHARGE = "end")
 *   "endTurn" empieza el turno del rival (robo, derrota por falta de cartas)
 * Engine.playTurn(state, index, position) encadena las tres (IA, simulador, pruebas).
 *
 * Tipos (JSDoc; se comprueban con `npx tsc` y el tsconfig.json de la carpeta):
 *
 * @typedef {boolean} Owner  true = jugador azul (PLAYER), false = rival rojo (OPPONENT)
 *
 * @typedef {Object} CardData  una carta del catálogo (Game.CARTAS, js/datos/cartas.js) o un objeto completo en un mazo
 * @property {number} id
 * @property {string} [name]
 * @property {number[]} ranks   [arriba, derecha, abajo, izquierda], de 1 a 10
 * @property {string|number} [element]   nombre (FUEGO...) o código (0 a 8)
 * @property {number} [level]
 * @property {string} [hability]
 * @property {number} [activa]  activador de la habilidad (1 a 8)
 * @property {number} [turnos]  turnos que dura activa la habilidad (0 o sin escribir = sin límite)
 *
 * @typedef {Object} EngineCard  una carta en juego (la capa gráfica puede añadirle campos de dibujo)
 * @property {number} uid        único dentro de la partida
 * @property {number} id
 * @property {string} name
 * @property {number[]} ranks
 * @property {number} mana       coste: parte entera de (suma de valores / 4)
 * @property {number} element    código 0 a 8
 * @property {number} level
 * @property {string} hability
 * @property {number} activa
 * @property {number} turnos      turnos que dura la habilidad una vez activada (0 = sin límite: aura "infinita")
 * @property {number} turnosLeft  cuenta regresiva en marcha: turnos que le quedan (0 = no hay cuenta en marcha)
 * @property {Owner} owner        color actual (cambia al ser capturada)
 * @property {Owner} deckOwner    de qué mano salió: a ese cementerio vuelve
 * @property {Owner} originalOwner de qué mazo es (se devuelve al terminar la partida)
 * @property {number} position   casilla del tablero, o -1
 * @property {boolean} leftBoard ya salió del tablero alguna vez (activador 7 al volver)
 * @property {string|undefined} exileReason "sacrificio" | "destierro"
 *
 * @typedef {Object} Side  lo que tiene cada jugador
 * @property {EngineCard[]} deck       mazo (la última es la próxima que se roba)
 * @property {EngineCard[]} hand
 * @property {EngineCard[]} graveyard
 * @property {EngineCard[]} exile      "Destierro"
 * @property {number} mana
 * @property {number} damage           daño hecho al rival (su vida = startLife − damage del otro)
 * @property {number} startLife
 * @property {number} turns            turnos jugados (−1: salta el robo de su 2.º turno, experimento)
 *
 * @typedef {Object} GameState
 * @property {Object} rules           constantes (ver Engine.DEFAULT_RULES); se leen en vivo
 * @property {number} seed
 * @property {number} rngState
 * @property {Array<EngineCard|undefined>} board
 * @property {number[]|undefined} elements   elemento de cada casilla (undefined: regla apagada)
 * @property {Side} player
 * @property {Side} opponent
 * @property {Owner} turn
 * @property {Owner} first          quién inició la partida
 * @property {string} phase          "turn" | "placed" | "resolved" | "over"
 * @property {number} extraDraws     cartas extra tomadas en este turno
 * @property {Owner|undefined} loser
 * @property {string|undefined} loseReason  "mana" | "cards" (empieza su turno sin cartas) | "hand" (se quedó sin cartas en
 *   la mano en su propio turno, antes de colocar: el turno solo termina al poner una carta)
 * @property {{owner: Owner, cost: number}|undefined} pendingCost
 * @property {{card: EngineCard, position: number, captured: EngineCard[]}|undefined} lastPlay
 * @property {number} fullBoardCount
 * @property {number} sacrificedCount
 * @property {Array<{card: EngineCard, code: number, owner: Owner}>} abilityLog
 * @property {EngineCard[]} timed     cartas con una habilidad de duración limitada en marcha (turnosLeft > 0)
 * @property {Object[]} history      acciones aplicadas, en orden (para repetir la partida)
 * @property {number} nextUid
 *
 * @typedef {Object} Action
 * @property {"play"|"resolve"|"endTurn"|"sacrifice"|"drawExtra"|"banish"|"move"|"graveyardSacrifice"} type
 * @property {number|"random"|"top"} [index]   carta (play, sacrifice, banish, graveyardSacrifice, move)
 * @property {number} [position]               casilla (play)
 * @property {Owner} [owner]                   graveyardSacrifice
 * @property {Owner} [fromOwner]               move
 * @property {"hand"|"deck"|"graveyard"} [from]  move
 * @property {Owner} [toOwner]                 move
 * @property {"hand"|"deck"|"graveyard"|"exile"} [to]  move
 *
 * @typedef {Object} GameEvent
 * @property {string} type
 */
var Engine = (function() {
	var E = {};

	/** Jugadores. */
	E.PLAYER = true;
	E.OPPONENT = false;

	/** Códigos de los elementos (los mismos del GDD y del catálogo). */
	E.ELEMENTS = {NEUTRAL: 0, FUEGO: 1, AGUA: 2, TIERRA: 3, RAYO: 4, HIELO: 5, VIENTO: 6, VENENO: 7, BOSQUE: 8};
	E.NEUTRAL = 0;

	/** Activadores de las habilidades (campo "activa" de la carta). */
	E.TRIGGERS = [
		"",
		"Al colocar esta carta en el tablero,",           // 1
		"Al sacrificar esta carta,",                      // 2
		"Cuando esta carta se retira del tablero,",       // 3
		"Mientras esta carta esté en el tablero,",        // 4 (aura)
		"Mientras esta carta esté en tu mano,",           // 5
		"Para invocar esta carta,",                       // 6
		"Si esta carta revive y vuelve al tablero,",      // 7
		"Si esta carta está en tu cementerio,"            // 8 (aura)
	];
	E.AURA_BOARD = 4;
	E.AURA_GRAVEYARD = 8;

	/**
	 * Reglas por defecto. El juego en el navegador pasa `Game` (que define estas mismas constantes) para
	 * que el menú y las pruebas puedan cambiarlas en vivo.
	 */
	E.DEFAULT_RULES = {
		BOARD_SIZE: 4,
		HAND_SIZE: 7,
		MAX_HAND: 14,
		CARD_COPIES: 1,
		START_LIFE: 20,
		START_MANA: 30,
		FIRST_PLAYER_EXTRA_MANA: 3,
		FIRST_PLAYER_EXTRA_LIFE: 1,
		SECOND_PLAYER_EXTRA_CARDS: 0,
		SECOND_PLAYER_SKIPS_FIRST_DRAW: false,
		MANA_PER_TURN: 0,
		SACRIFICE_MANA_MULTIPLIER: 2,
		LINE_LENGTH: 3,
		MANA_CHARGE: "start",
		EXTRA_DRAWS_PER_TURN: 1,
		ELEMENT_CHANCE: 0.4096,
		ELEMENTAL: true,
		MAX_LEVEL: 5,
		MAX_DECK_MANA: 300
	};

	// ---------------------------------------------------------------- azar con semilla

	/**
	 * Siguiente número al azar en [0, 1) (mulberry32), avanzando el estado del generador.
	 * @param {GameState} state
	 * @return {number}
	 */
	E.random = function(state) {
		var t = state.rngState = (state.rngState + 0x6D2B79F5) | 0;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};

	/** Entero al azar en [0, n). */
	E.randomInt = function(state, n) {
		return Math.floor(E.random(state) * n);
	};

	/** Baraja un array en su sitio (Fisher-Yates) con el azar del estado. */
	E.shuffle = function(state, array) {
		for (var i = array.length - 1; i > 0; i--) {
			var j = E.randomInt(state, i + 1);
			var t = array[i]; array[i] = array[j]; array[j] = t;
		}
		return array;
	};

	// ---------------------------------------------------------------- cartas

	/**
	 * Coste de maná de una carta: parte entera del promedio de sus 4 valores.
	 * (1,1,1,1) -> 1; (1,2,3,4) -> 2; (10,5,1,7) -> 5.
	 * @param {number[]} ranks
	 * @return {number}
	 */
	E.manaCost = function(ranks) {
		var sum = 0;
		for (var i = 0; i < ranks.length; i++)
			sum += Number(ranks[i]) || 0;
		return Math.floor(sum / 4);
	};

	/** Maná que da sacrificar una carta (coste × SACRIFICE_MANA_MULTIPLIER). */
	E.sacrificeMana = function(card, rules) {
		return card.mana * (rules || E.DEFAULT_RULES).SACRIFICE_MANA_MULTIPLIER;
	};

	/** Código de un elemento dado como nombre ("FUEGO") o número. */
	E.elementCode = function(value) {
		if (typeof value === "number")
			return value;
		var code = E.ELEMENTS[String(value || "NEUTRAL").toUpperCase()];
		return (code === undefined) ? E.NEUTRAL : code;
	};

	/**
	 * Crea una carta en juego a partir de sus datos. La capa gráfica puede pasar su propia fábrica
	 * (Card de card.js) a createGame; el motor solo usa los campos de EngineCard.
	 * @param {CardData} data
	 * @return {EngineCard}
	 */
	E.makeCard = function(data) {
		var level = parseInt(String(data.level), 10) || 1;
		return {
			uid: 0,
			id: data.id,
			name: (data.name === undefined || data.name === null) ? "Carta " + data.id : String(data.name),
			ranks: data.ranks.slice(),
			mana: E.manaCost(data.ranks),
			element: E.elementCode(data.element),
			level: Math.min(Math.max(level, 1), E.DEFAULT_RULES.MAX_LEVEL),
			hability: (data.hability === undefined || data.hability === null) ? "" : String(data.hability),
			activa: parseInt(String(data.activa), 10) || 0,
			turnos: Math.max(parseInt(String(data.turnos), 10) || 0, 0),
			turnosLeft: 0,
			owner: E.PLAYER,
			deckOwner: E.PLAYER,
			originalOwner: E.PLAYER,
			position: -1,
			leftBoard: false,
			exileReason: undefined
		};
	};

	/**
	 * Resuelve un mazo escrito como lista de entradas a una lista de datos de carta (CardData).
	 * Cada entrada puede ser: un NÚMERO (id del catálogo: se toma la carta con ese id; repetir el id repite la
	 * carta) o un OBJETO completo (formato antiguo de los mazos: se usa tal cual y sobrescribe al catálogo).
	 * Una entrada inválida (id que no existe en el catálogo, o ni número ni objeto con "ranks") se omite y
	 * se avisa con onError (por defecto console.error): la partida sigue con las demás cartas.
	 * @param {Array<number|CardData>} entries  lista de ids u objetos
	 * @param {CardData[]} catalog              catálogo maestro (Game.CARTAS)
	 * @param {function(string)} [onError]      recibe el mensaje de cada entrada omitida
	 * @param {string} [nombre]                 nombre del mazo para los mensajes ("deck1")
	 * @return {CardData[]}
	 */
	E.resolveDeck = function(entries, catalog, onError, nombre) {
		var report = onError || function(msg) { if (typeof console !== "undefined") console.error(msg); };
		var label = nombre || "mazo";
		var index = E.catalogIndex(catalog);
		var out = [];
		for (var i = 0; i < (entries || []).length; i++) {
			var e = entries[i];
			if (typeof e === "number") {
				var card = index[e];
				if (card === undefined)
					report("TRIKA: " + label + "[" + i + "]: el id " + e + " no existe en el catálogo (Game.CARTAS); la carta se omite.");
				else
					out.push(card);
			} else if (e && typeof e === "object" && Array.isArray(e.ranks)) {
				out.push(e);
			} else {
				report("TRIKA: " + label + "[" + i + "]: entrada inválida (" + JSON.stringify(e) + "): debe ser un id numérico del catálogo o una carta completa con \"ranks\"; se omite.");
			}
		}
		return out;
	};

	/** Índice id -> carta de un catálogo (se calcula una vez por catálogo y se recuerda). */
	E.catalogIndex = function(catalog) {
		if (!catalog) return {};
		if (catalog.__index && catalog.__indexLen === catalog.length) return catalog.__index;
		var index = {};
		for (var i = 0; i < catalog.length; i++)
			index[catalog[i].id] = catalog[i];
		Object.defineProperty(catalog, "__index", {value: index, configurable: true, writable: true, enumerable: false});
		Object.defineProperty(catalog, "__indexLen", {value: catalog.length, configurable: true, writable: true, enumerable: false});
		return index;
	};

	// ---------------------------------------------------------------- tablero (funciones puras)

	/** Número de casillas. */
	E.cells = function(rules) {
		return rules.BOARD_SIZE * rules.BOARD_SIZE;
	};

	/**
	 * Cartas rivales que captura una carta al colocarse: se comparan los lados que se tocan con los 4
	 * vecinos ortogonales; captura el valor mayor (con ±1 por el elemento de cada casilla); el empate no.
	 * @param {Array<EngineCard|undefined>} board  el tablero (la carta ya está en él o no, da igual)
	 * @param {number[]|undefined} elements
	 * @param {EngineCard} card
	 * @param {number} position
	 * @param {Object} rules
	 * @return {EngineCard[]}
	 */
	E.captures = function(board, elements, card, position, rules) {
		var N = rules.BOARD_SIZE, cells = N * N;
		var captured = [];
		// [lado propio, desplazamiento, lado del vecino, ¿hay vecino?]  (0 arriba, 1 derecha, 2 abajo, 3 izquierda)
		var sides = [
			[3, -1, 1, position % N != 0],
			[1, 1, 3, position % N != N - 1],
			[0, -N, 2, position >= N],
			[2, N, 0, position < cells - N]
		];
		function rank(c, pos, side) {
			var r = c.ranks[side];
			if (elements !== undefined && elements[pos] != E.NEUTRAL)
				r += (c.element == elements[pos]) ? 1 : -1;
			return r;
		}
		for (var i = 0; i < sides.length; i++) {
			if (!sides[i][3])
				continue;
			var target = board[position + sides[i][1]];
			if (target !== undefined && target.owner != card.owner &&
					rank(card, position, sides[i][0]) > rank(target, position + sides[i][1], sides[i][2]))
				captured.push(target);
		}
		return captured;
	};

	/**
	 * Líneas de un jugador: tramos de LINE_LENGTH o más cartas seguidas (horizontal, vertical o diagonal).
	 * Un tramo de 4 es UNA línea de 4.
	 * @return {number[][]} arrays de posiciones, uno por línea
	 */
	E.findLines = function(board, owner, rules) {
		var lines = [];
		var segments = lineSegments(rules.BOARD_SIZE, rules.LINE_LENGTH);
		for (var k = 0; k < segments.length; k++) {
			var seg = segments[k], run = null;
			for (var i = 0; i <= seg.length; i++) {
				var card = (i < seg.length) ? board[seg[i]] : undefined;
				if (card !== undefined && card.owner === owner) {
					if (run === null)
						run = [];
					run.push(seg[i]);
				} else {
					if (run !== null && run.length >= rules.LINE_LENGTH)
						lines.push(run);
					run = null;
				}
			}
		}
		return lines;
	};

	/** Filas, columnas y diagonales de al menos LINE_LENGTH casillas (calculadas una vez por tamaño). */
	var segmentCache = {};
	function lineSegments(size, minLength) {
		var key = size + "x" + minLength;
		if (segmentCache[key])
			return segmentCache[key];
		var segs = [];
		var directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
		for (var d = 0; d < directions.length; d++) {
			var dr = directions[d][0], dc = directions[d][1];
			for (var row = 0; row < size; row++) {
				for (var col = 0; col < size; col++) {
					// a segment starts where the previous cell in that direction is off the board
					var pr = row - dr, pc = col - dc;
					if (pr >= 0 && pr < size && pc >= 0 && pc < size)
						continue;
					var seg = [];
					for (var r = row, c = col; r >= 0 && r < size && c >= 0 && c < size; r += dr, c += dc)
						seg.push(r * size + c);
					if (seg.length >= minLength)
						segs.push(seg);
				}
			}
		}
		segmentCache[key] = segs;
		return segs;
	}

	/**
	 * Combos de maná de quien jugó. Una línea normal de 3 no da nada.
	 *  - Plus:      +1 por cada carta retirada de más sobre LINE_LENGTH (todas las líneas de la jugada juntas)
	 *  - Captura:   +1 por cada captura después de la primera, con o sin línea
	 *  - Elemental: +1 por cada línea cuyas cartas tienen todas el mismo elemento (NEUTRAL no cuenta)
	 *  - Múltiple:  +1 por cada tipo de bonus (Plus, Captura, Elemental) después del primero
	 * @param {number[][]} lines  líneas del jugador en esta jugada
	 * @param {number} captured   cartas capturadas en la jugada
	 * @param {(pos: number) => number} elementAt  elemento de la carta en una casilla
	 * @return {{removed: number, plus: number, capture: number, elemental: number, multiple: number, total: number}}
	 */
	E.comboMana = function(lines, captured, elementAt, rules) {
		var cells = {}, removed = 0, elemental = 0;
		for (var i = 0; i < lines.length; i++) {
			var element = elementAt(lines[i][0]);
			var same = (element !== undefined && element != E.NEUTRAL);
			for (var j = 0; j < lines[i].length; j++) {
				if (!cells[lines[i][j]]) {
					cells[lines[i][j]] = true;
					removed++;
				}
				if (j > 0 && elementAt(lines[i][j]) != element)
					same = false;
			}
			if (same)
				elemental++;
		}
		var plus = (removed > 0) ? Math.max(0, removed - rules.LINE_LENGTH) : 0;
		var capture = Math.max(0, captured - 1);
		var kinds = (plus > 0 ? 1 : 0) + (capture > 0 ? 1 : 0) + (elemental > 0 ? 1 : 0);
		var multiple = Math.max(0, kinds - 1);
		return {removed: removed, plus: plus, capture: capture, elemental: elemental, multiple: multiple,
			total: plus + capture + elemental + multiple};
	};

	/** Si todas las casillas tienen carta. */
	E.isBoardFull = function(board, rules) {
		for (var i = 0, n = E.cells(rules); i < n; i++) {
			if (board[i] === undefined)
				return false;
		}
		return true;
	};

	/**
	 * Elementos del tablero: cada casilla tiene elemento con probabilidad ELEMENT_CHANCE (la proporción de
	 * cartas con elemento del catálogo, 41 %); el elemento es uno de los 8 al azar.
	 * @return {number[]}
	 */
	E.randomElements = function(state) {
		var rules = state.rules, out = [];
		for (var i = 0, n = E.cells(rules); i < n; i++)
			out[i] = (E.random(state) < rules.ELEMENT_CHANCE) ? 1 + E.randomInt(state, 8) : E.NEUTRAL;
		return out;
	};

	// ---------------------------------------------------------------- estado

	/** Lado (Side) de un jugador. */
	E.side = function(state, owner) {
		return (owner === E.PLAYER) ? state.player : state.opponent;
	};

	/** Vida de un jugador: su vida inicial menos el daño que le hizo el rival. */
	E.life = function(state, owner) {
		return E.side(state, owner).startLife - E.side(state, !owner).damage;
	};

	/** Mano del jugador en turno. */
	E.turnHand = function(state) {
		return E.side(state, state.turn).hand;
	};

	/** Una zona de un jugador: "hand", "deck", "graveyard" o "exile" (el tablero no: sus cartas están en juego). */
	E.zone = function(state, owner, name) {
		var s = E.side(state, owner);
		switch (name) {
			case "hand": return s.hand;
			case "deck": return s.deck;
			case "graveyard": return s.graveyard;
			case "exile": return s.exile;
		}
		return undefined;
	};

	/** Si la partida terminó: alguien perdió por maná o cartas, o su vida llegó a 0 o menos. */
	E.isOver = function(state) {
		if (state.loser !== undefined)
			return true;
		return E.life(state, E.PLAYER) <= 0 || E.life(state, E.OPPONENT) <= 0;
	};

	/**
	 * Ganador: > 0 el jugador azul, < 0 el rojo, 0 empate (los dos a 0 de vida en la misma jugada, solo
	 * posible con el tablero lleno). Quien perdió por maná o por cartas pierde aunque tenga más vida.
	 * Con la partida en curso devuelve la diferencia de vida.
	 */
	E.winner = function(state) {
		if (state.loser !== undefined)
			return (state.loser === E.PLAYER) ? -1 : 1;
		var pl = E.life(state, E.PLAYER), ol = E.life(state, E.OPPONENT);
		if (pl <= 0 && ol <= 0)
			return 0;
		if (pl <= 0)
			return -1;
		if (ol <= 0)
			return 1;
		return pl - ol;
	};

	/** Si el jugador en turno puede tomar la carta extra ahora. */
	E.canDrawExtra = function(state) {
		return state.phase === "turn" && !E.isOver(state) && state.extraDraws < state.rules.EXTRA_DRAWS_PER_TURN &&
			E.side(state, state.turn).deck.length > 0 && E.turnHand(state).length < state.rules.MAX_HAND;
	};

	/**
	 * Ya no se pasa el turno: el turno solo termina al colocar una carta, y quien se queda sin cartas en la mano en
	 * su propio turno pierde en el acto (ver handEmptyLoss). Se conserva para el código que la llamaba: siempre false.
	 * @deprecated
	 */
	E.mustPassTurn = function(state) {
		return false;
	};

	/**
	 * El jugador en turno se quedó sin cartas en la mano antes de colocar (las sacrificó, las desterró o una
	 * habilidad se las quitó): no puede terminar su turno, así que pierde ("hand").
	 */
	function handEmptyLoss(state, events) {
		if (state.phase === "turn" && state.loser === undefined && E.turnHand(state).length < 1) {
			state.loser = state.turn;
			state.loseReason = "hand";
		}
		gameOverEvent(state, events);
	}

	/**
	 * Crea una partida nueva: baraja los mazos, sortea los elementos y quién inicia, reparte HAND_SIZE
	 * cartas a cada uno y aplica la compensación de quien inicia.
	 * @param {Object} options
	 * @param {Object} [options.rules]  constantes (por defecto Engine.DEFAULT_RULES); se leen en vivo
	 * @param {number} [options.seed]   semilla del azar (por defecto una al azar)
	 * @param {{player: CardData[], opponent: CardData[]}} options.decks  cartas de cada mazo
	 * @param {(data: CardData) => EngineCard} [options.makeCard]  fábrica de cartas (por defecto Engine.makeCard)
	 * @return {GameState}
	 */
	E.createGame = function(options) {
		var rules = options.rules || E.DEFAULT_RULES;
		var makeCard = options.makeCard || E.makeCard;
		var seed = (options.seed === undefined) ? (Math.floor(Math.random() * 4294967296) >>> 0) : (options.seed >>> 0);
		var state = {
			rules: rules, seed: seed, rngState: seed,
			board: [], elements: undefined,
			player: newSide(), opponent: newSide(),
			turn: E.PLAYER, first: E.PLAYER, phase: "turn", extraDraws: 0,
			loser: undefined, loseReason: undefined, pendingCost: undefined, lastPlay: undefined,
			fullBoardCount: 0, sacrificedCount: 0, abilityLog: [], timed: [], history: [], nextUid: 1
		};
		for (var i = 0, n = E.cells(rules); i < n; i++)
			state.board[i] = undefined;

		// mazos: CARD_COPIES copias de cada carta del archivo, barajadas
		var build = function(data, owner) {
			var deck = [];
			for (var c = 0; c < (rules.CARD_COPIES || 1); c++) {
				for (var k = 0; k < data.length; k++) {
					var card = makeCard(data[k]);
					card.uid = state.nextUid++;
					card.owner = owner;
					card.deckOwner = owner;
					card.originalOwner = owner;
					card.position = -1;
					card.leftBoard = false;
					card.exileReason = undefined;
					card.turnos = Math.max(parseInt(String(card.turnos), 10) || 0, 0);
					card.turnosLeft = 0;
					deck.push(card);
				}
			}
			return E.shuffle(state, deck);
		};
		var d1 = options.decks.player, d2 = options.decks.opponent;
		state.player.deck = build(d1, E.PLAYER);
		state.opponent.deck = build(d2, E.OPPONENT);

		if (rules.ELEMENTAL)
			state.elements = E.randomElements(state);

		// mano inicial (sin activar habilidades)
		for (var h = 0; h < rules.HAND_SIZE; h++) {
			drawOne(state, E.PLAYER, false);
			drawOne(state, E.OPPONENT, false);
		}

		// quién inicia y su compensación
		state.turn = (E.random(state) < 0.5) ? E.PLAYER : E.OPPONENT;
		state.first = state.turn;
		var first = E.side(state, state.turn), second = E.side(state, !state.turn);
		first.mana = rules.START_MANA + rules.FIRST_PLAYER_EXTRA_MANA;
		second.mana = rules.START_MANA;
		first.startLife = rules.START_LIFE + rules.FIRST_PLAYER_EXTRA_LIFE;
		second.startLife = rules.START_LIFE;
		for (var e = 0; e < rules.SECOND_PLAYER_EXTRA_CARDS; e++)
			drawOne(state, !state.turn, false);
		first.mana += rules.MANA_PER_TURN;  // maná del primer turno
		// el primer turno de cada uno se juega con la mano inicial (no se roba)
		first.turns = 1;
		second.turns = rules.SECOND_PLAYER_SKIPS_FIRST_DRAW ? -1 : 0;
		return state;
	};

	function newSide() {
		return {deck: [], hand: [], graveyard: [], exile: [], mana: 0, damage: 0, startLife: 0, turns: 0};
	}

	/** Roba una carta del mazo de un jugador a su mano (false si el mazo está vacío). */
	function drawOne(state, owner, triggers, events, reason) {
		var s = E.side(state, owner);
		if (s.deck.length < 1)
			return false;
		var card = s.deck.pop();
		card.owner = owner;
		card.deckOwner = owner;
		card.position = -1;
		s.hand.push(card);
		if (events)
			events.push({type: "draw", owner: owner, card: card, reason: reason || "turn"});
		if (triggers)
			ability(state, events, card, 5);
		return true;
	}

	/** Activa la habilidad de una carta si su activador es `code`: se registra y se emite el evento. */
	function ability(state, events, card, code) {
		if (!card || card.activa !== code)
			return;
		var entry = {card: card, code: code, owner: card.owner};
		state.abilityLog.push(entry);
		// duración limitada ("turnos" > 0): empieza (o vuelve a empezar) la cuenta regresiva
		if (card.turnos > 0) {
			card.turnosLeft = card.turnos;
			if (state.timed.indexOf(card) < 0)
				state.timed.push(card);
		}
		if (events)
			events.push({type: "ability", card: card, code: code, owner: card.owner, turnos: card.turnos || 0});
	}

	/** ¿El activador es un aura (efecto continuo mientras la carta está en su zona)? */
	E.isAura = function(code) {
		return code === E.AURA_BOARD || code === E.AURA_GRAVEYARD;
	};

	/** ¿Una carta con aura está en la zona que su aura exige (4: tablero, 8: un cementerio)? */
	function auraInPlace(state, card) {
		if (card.activa === E.AURA_BOARD)
			return card.position >= 0 && state.board[card.position] === card;
		if (card.activa === E.AURA_GRAVEYARD)
			return state.player.graveyard.indexOf(card) >= 0 || state.opponent.graveyard.indexOf(card) >= 0;
		return true;
	}

	/** Corta la cuenta regresiva de una carta (su aura salió de su zona). */
	function stopTimed(state, card) {
		card.turnosLeft = 0;
		var i = state.timed.indexOf(card);
		if (i >= 0)
			state.timed.splice(i, 1);
	}

	/**
	 * Al terminar cada turno (de cualquiera de los dos jugadores) las habilidades de duración limitada pierden
	 * un turno; al llegar a 0 dejan de estar activas (evento "abilityEnd"). Un aura que ya no está en su zona
	 * se corta sin más.
	 */
	function tickTimed(state, events) {
		var still = [];
		for (var i = 0; i < state.timed.length; i++) {
			var card = state.timed[i];
			if (E.isAura(card.activa) && !auraInPlace(state, card)) {
				card.turnosLeft = 0;
				continue;
			}
			card.turnosLeft--;
			if (card.turnosLeft > 0)
				still.push(card);
			else {
				card.turnosLeft = 0;
				events.push({type: "abilityEnd", card: card, code: card.activa, owner: card.owner});
			}
		}
		state.timed = still;
	}

	/**
	 * Turnos que le quedan a la habilidad de una carta: Infinity para un aura sin límite que está en su zona,
	 * un número mayor que 0 para una de duración limitada en marcha, y 0 si no está activa.
	 */
	E.abilityTurnsLeft = function(state, card) {
		var aura = E.isAura(card.activa);
		if (aura && !auraInPlace(state, card))
			return 0;
		if (card.turnos > 0)
			return (state.timed.indexOf(card) >= 0) ? card.turnosLeft : 0;
		return aura ? Infinity : 0;
	};

	/**
	 * Habilidades activas ahora: las auras que están en su zona (activador 4 en el tablero, 8 en un cementerio)
	 * y las de duración limitada que siguen en marcha, estén donde estén sus cartas.
	 * @return {Array<{card: EngineCard, code: number, owner: Owner, where: string, position: number, turnsLeft: number}>}
	 */
	E.activeAbilities = function(state) {
		var list = [], seen = [];
		var add = function(card, where, owner, position) {
			var left = E.abilityTurnsLeft(state, card);
			if (left > 0 && seen.indexOf(card) < 0) {
				seen.push(card);
				list.push({card: card, code: card.activa, owner: owner, where: where, position: position, turnsLeft: left});
			}
		};
		for (var i = 0; i < state.board.length; i++) {
			var b = state.board[i];
			if (b !== undefined && (b.activa === E.AURA_BOARD || state.timed.indexOf(b) >= 0))
				add(b, "board", b.owner, i);
		}
		var owners = [E.PLAYER, E.OPPONENT];
		for (var o = 0; o < owners.length; o++) {
			var grave = E.side(state, owners[o]).graveyard;
			for (var g = 0; g < grave.length; g++) {
				if (grave[g].activa === E.AURA_GRAVEYARD || state.timed.indexOf(grave[g]) >= 0)
					add(grave[g], "graveyard", owners[o], -1);
			}
		}
		// el resto de las cuentas en marcha: cartas que ya están en una mano, un mazo o el Destierro
		for (var t = 0; t < state.timed.length; t++)
			add(state.timed[t], "other", state.timed[t].owner, -1);
		return list;
	};

	/** Una carta sale del tablero (o de otra zona) hacia el cementerio de quien la jugó desde su mano. */
	function toGraveyard(state, events, card) {
		var fromBoard = (card.position >= 0);
		card.position = -1;
		E.side(state, card.deckOwner).graveyard.push(card);
		if (events)
			events.push({type: "toGraveyard", card: card, owner: card.deckOwner, fromBoard: fromBoard});
		if (fromBoard) {
			card.leftBoard = true;
			if (card.activa === E.AURA_BOARD)
				stopTimed(state, card);   // su aura del tablero termina al salir de él
			ability(state, events, card, 3);
		}
		ability(state, events, card, 8);
	}

	/** Una carta va al Destierro de un jugador: "sacrificio" (dio maná) o "destierro" (sin maná). */
	function toExile(state, events, card, owner, reason, from) {
		card.position = -1;
		card.exileReason = reason;
		E.side(state, owner).exile.push(card);
		if (events)
			events.push({type: "exile", card: card, owner: owner, reason: reason, from: from});
	}

	/** Cobra la carta colocada; con 0 de maná o menos se pierde (nadie gana con maná en 0 o negativo). */
	function chargePlay(state, events) {
		if (state.pendingCost === undefined)
			return;
		var owner = state.pendingCost.owner, cost = state.pendingCost.cost;
		var s = E.side(state, owner);
		s.mana -= cost;
		state.pendingCost = undefined;
		events.push({type: "pay", owner: owner, cost: cost, mana: s.mana});
		if (s.mana <= 0 && state.loser === undefined) {
			state.loser = owner;
			state.loseReason = "mana";
		}
	}

	function gameOverEvent(state, events) {
		if (E.isOver(state) && state.phase !== "over") {
			state.phase = "over";
			events.push({type: "gameOver", winner: E.winner(state), loser: state.loser, reason: state.loseReason || "life"});
		}
	}

	// ---------------------------------------------------------------- acciones

	/**
	 * Aplica una acción. El estado se actualiza en su sitio (las cartas son objetos compartidos con la
	 * capa gráfica) y se devuelve junto con los eventos, en el orden en que ocurrieron.
	 * Una acción inválida no cambia nada y devuelve un evento {type: "invalid", reason}.
	 * @param {GameState} state
	 * @param {Action} action
	 * @return {{state: GameState, events: GameEvent[]}}
	 */
	E.apply = function(state, action) {
		var events = [];
		var reason = applyAction(state, action, events);
		if (reason)
			events.push({type: "invalid", action: action, reason: reason});
		else {
			state.history.push(action);
			handEmptyLoss(state, events);
		}
		return {state: state, events: events};
	};

	/** @return {string|undefined} motivo si la acción es inválida */
	function applyAction(state, action, events) {
		var rules = state.rules;
		switch (action.type) {

		case "play": {
			if (state.phase !== "turn") return "phase";
			if (E.isOver(state)) return "over";
			var hand = E.turnHand(state);
			if (!(action.index >= 0 && action.index < hand.length)) return "index";
			if (!(action.position >= 0 && action.position < E.cells(rules))) return "position";
			if (state.board[action.position] !== undefined) return "occupied";
			var card = hand[action.index];
			hand.splice(action.index, 1);
			card.position = action.position;
			state.board[action.position] = card;
			events.push({type: "place", owner: card.owner, card: card, position: action.position, index: action.index, handLength: hand.length + 1});
			ability(state, events, card, 6);
			ability(state, events, card, 1);
			ability(state, events, card, 4);
			if (card.leftBoard)
				ability(state, events, card, 7);
			state.pendingCost = {owner: card.owner, cost: card.mana};
			state.lastPlay = {card: card, position: action.position, captured: []};
			if (rules.MANA_CHARGE === "start")
				chargePlay(state, events);
			state.phase = "placed";
			if (state.loser !== undefined) {  // perdió al pagar: la jugada no se resuelve
				state.lastPlay = undefined;
				gameOverEvent(state, events);
			}
			return undefined;
		}

		case "resolve": {
			if (state.phase !== "placed") return "phase";
			if (state.loser === undefined && state.lastPlay !== undefined)
				resolvePlay(state, events);
			state.phase = "resolved";
			gameOverEvent(state, events);
			return undefined;
		}

		case "endTurn": {
			// el turno termina solo después de colocar una carta (y resolver la jugada)
			if (state.phase !== "resolved") return "phase";
			if (E.isOver(state)) { gameOverEvent(state, events); return undefined; }
			tickTimed(state, events);   // termina un turno: las habilidades de duración limitada pierden uno
			state.turn = !state.turn;
			state.extraDraws = 0;
			state.lastPlay = undefined;
			state.phase = "turn";
			var s = E.side(state, state.turn);
			// desde su 2.º turno (o con la mano vacía) roba una carta; nunca por encima de MAX_HAND
			if ((s.turns > 0 || s.hand.length < 1) && s.hand.length < rules.MAX_HAND)
				drawOne(state, state.turn, true, events, "turn");
			s.turns++;
			s.mana += rules.MANA_PER_TURN;
			events.push({type: "turn", owner: state.turn});
			// sin cartas en la mano ni en el mazo: no puede jugar, pierde
			if (s.hand.length < 1) {
				state.loser = state.turn;
				state.loseReason = "cards";
			}
			gameOverEvent(state, events);
			return undefined;
		}

		case "sacrifice": {  // de la mano del jugador en turno: da el doble de su maná, va al Destierro
			if (state.phase !== "turn") return "phase";
			if (E.isOver(state)) return "over";
			var h = E.turnHand(state);
			if (!(action.index >= 0 && action.index < h.length)) return "index";
			var c = h.splice(action.index, 1)[0];
			var gain = E.sacrificeMana(c, rules);
			E.side(state, state.turn).mana += gain;
			state.sacrificedCount++;
			events.push({type: "sacrifice", owner: state.turn, card: c, mana: gain, index: action.index, from: "hand"});
			toExile(state, events, c, state.turn, "sacrificio", "hand");
			ability(state, events, c, 2);
			return undefined;
		}

		case "graveyardSacrifice": {  // habilidad: sacrificar desde el cementerio
			var g = E.side(state, action.owner).graveyard;
			if (!(action.index >= 0 && action.index < g.length)) return "index";
			var gc = g.splice(action.index, 1)[0];
			var gm = E.sacrificeMana(gc, rules);
			E.side(state, action.owner).mana += gm;
			events.push({type: "sacrifice", owner: action.owner, card: gc, mana: gm, index: action.index, from: "graveyard"});
			toExile(state, events, gc, action.owner, "sacrificio", "graveyard");
			ability(state, events, gc, 2);
			return undefined;
		}

		case "drawExtra": {
			if (!E.canDrawExtra(state)) return "cannot";
			drawOne(state, state.turn, true, events, "extra");
			state.extraDraws++;
			return undefined;
		}

		case "banish": {  // desterrar de la mano del jugador en turno, sin maná (botón de pruebas / habilidad)
			if (state.phase !== "turn") return "phase";
			if (E.isOver(state)) return "over";
			return moveCard(state, events, state.turn, "hand", action.index, state.turn, "exile");
		}

		case "move": {  // habilidades: mover una carta entre zonas
			return moveCard(state, events, action.fromOwner, action.from, action.index, action.toOwner, action.to);
		}
		}
		return "unknown";
	}

	/** Capturas, líneas, combos, tablero lleno y el cobro al final (MANA_CHARGE = "end"). */
	function resolvePlay(state, events) {
		var rules = state.rules;
		var card = state.lastPlay.card, position = state.lastPlay.position;

		// capturas: todas a la vez, solo ataca la carta colocada
		var captured = E.captures(state.board, state.elements, card, position, rules);
		for (var i = 0; i < captured.length; i++) {
			captured[i].owner = card.owner;
			events.push({type: "capture", owner: card.owner, card: captured[i], position: captured[i].position});
		}
		state.lastPlay.captured = captured;

		// líneas de los dos jugadores, buscadas antes de retirar nada
		var lines = {};
		lines[E.PLAYER] = E.findLines(state.board, E.PLAYER, rules);
		lines[E.OPPONENT] = E.findLines(state.board, E.OPPONENT, rules);
		var mover = card.owner;
		var board = state.board;
		var combo = E.comboMana(lines[mover], captured.length, function(pos) { return board[pos].element; }, rules);

		var removed = Math.max(removeLines(state, events, lines[E.PLAYER], E.PLAYER), removeLines(state, events, lines[E.OPPONENT], E.OPPONENT));
		if (removed < rules.LINE_LENGTH && E.isBoardFull(board, rules)) {
			resolveFullBoard(state, events);
		} else if (combo.total > 0) {
			E.side(state, mover).mana += combo.total;
			events.push({type: "combo", owner: mover, combo: combo});
		}
		if (rules.MANA_CHARGE !== "start")
			chargePlay(state, events);
		state.pendingCost = undefined;
	}

	/** Retira las líneas de un jugador: 1 de daño al rival por carta distinta. Devuelve las cartas retiradas. */
	function removeLines(state, events, lines, owner) {
		if (lines.length < 1)
			return 0;
		var seen = {}, cards = [];
		for (var i = 0; i < lines.length; i++) {
			for (var j = 0; j < lines[i].length; j++) {
				var pos = lines[i][j];
				if (!seen[pos] && state.board[pos] !== undefined) {
					seen[pos] = true;
					cards.push(state.board[pos]);
				}
			}
		}
		E.side(state, owner).damage += cards.length;
		events.push({type: "lines", owner: owner, lines: lines, cards: cards, positions: cards.map(function(c) { return c.position; }), damage: cards.length});
		for (var k = 0; k < cards.length; k++) {
			state.board[cards[k].position] = undefined;
			toGraveyard(state, events, cards[k]);
		}
		return cards.length;
	}

	/** Tablero lleno sin líneas: 1 de daño por carta de cada color, se vacía y se sortean los elementos. */
	function resolveFullBoard(state, events) {
		var cards = [], counts = {};
		counts[E.PLAYER] = 0;
		counts[E.OPPONENT] = 0;
		for (var i = 0, n = E.cells(state.rules); i < n; i++) {
			var card = state.board[i];
			if (card === undefined)
				continue;
			counts[card.owner]++;
			cards.push(card);
		}
		state.player.damage += counts[E.PLAYER];
		state.opponent.damage += counts[E.OPPONENT];
		state.fullBoardCount++;
		events.push({type: "fullBoard", playerCards: counts[E.PLAYER], opponentCards: counts[E.OPPONENT], cards: cards, positions: cards.map(function(c) { return c.position; })});
		for (var k = 0; k < cards.length; k++) {
			state.board[cards[k].position] = undefined;
			toGraveyard(state, events, cards[k]);
		}
		if (state.elements !== undefined) {
			var fresh = E.randomElements(state);
			for (var e = 0; e < fresh.length; e++)
				state.elements[e] = fresh[e];  // el mismo array: la IA guarda una referencia
			events.push({type: "elements", elements: state.elements});
		}
	}

	/**
	 * Mueve una carta entre zonas (mano, mazo, cementerio, Destierro), propias o del rival. El tablero
	 * nunca; el Destierro solo como destino. A una mano o un mazo: la carta pasa a ser de ese jugador
	 * (a su cementerio cuando salga del tablero), al mazo en un lugar al azar; la mano llena (MAX_HAND)
	 * no recibe. Al Destierro: sin maná ("destierro"). index: número, "random" o "top".
	 * @return {string|undefined} motivo si no se pudo
	 */
	function moveCard(state, events, fromOwner, from, index, toOwner, to) {
		var source = E.zone(state, fromOwner, from), dest = E.zone(state, toOwner, to);
		if (source === undefined || dest === undefined || from === "exile") return "zone";
		if (from === to && fromOwner === toOwner) return "same";
		if (index === "random")
			index = E.randomInt(state, source.length);
		else if (index === "top")
			index = source.length - 1;
		if (!(index >= 0 && index < source.length)) return "index";
		if (to === "hand" && dest.length >= state.rules.MAX_HAND) return "full";

		var card = source.splice(index, 1)[0];
		card.position = -1;
		card.exileReason = undefined;
		events.push({type: "move", card: card, fromOwner: fromOwner, from: from, index: index, toOwner: toOwner, to: to});
		if (to === "exile") {
			toExile(state, events, card, toOwner, "destierro", from);
		} else {
			if (to === "hand" || to === "deck")
				card.owner = toOwner;
			card.deckOwner = toOwner;
			if (to === "deck")
				dest.splice(E.randomInt(state, dest.length + 1), 0, card);
			else
				dest.push(card);
			if (to === "hand")
				ability(state, events, card, 5);
			else if (to === "graveyard")
				ability(state, events, card, 8);
		}
		return undefined;
	}

	/**
	 * Vista previa de una jugada, SIN cambiar el estado: qué capturaría la carta `index` de la mano del jugador en
	 * turno colocada en `position`, qué líneas formaría, cuánto daño haría, los combos, el coste y el maná que le
	 * quedaría, y si perdería al pagar o ganaría la partida. Es la misma regla que "play" + "resolve" (la usan la
	 * pantalla al pasar el ratón por una casilla, y puede usarla la IA).
	 * @param {GameState} state
	 * @param {number} index  carta de la mano del jugador en turno
	 * @param {number} position  casilla
	 * @return {{valid: boolean, reason?: string, owner?: Owner, position?: number, captures?: number[],
	 *   lines?: number[][], lineCells?: number[], damage?: number, combo?: Object, fullBoard?: {player: number, opponent: number}|null,
	 *   cost?: number, manaAfter?: number, losesByMana?: boolean, wins?: boolean,
	 *   element?: {cell: number, card: number, bonus: number}|null}}
	 */
	E.preview = function(state, index, position) {
		var rules = state.rules;
		if (state.phase !== "turn" || E.isOver(state)) return {valid: false, reason: "phase"};
		var hand = E.turnHand(state);
		if (!(index >= 0 && index < hand.length)) return {valid: false, reason: "index"};
		if (!(position >= 0 && position < E.cells(rules))) return {valid: false, reason: "position"};
		if (state.board[position] !== undefined) return {valid: false, reason: "occupied"};
		var owner = state.turn;
		var src = hand[index];
		// copia ligera del tablero: solo lo que leen las reglas
		/** @type {(c: EngineCard, pos: number) => EngineCard} */
		var copy = function(c, pos) { return /** @type {EngineCard} */ (/** @type {any} */ ({owner: c.owner, element: c.element, ranks: c.ranks, position: pos})); };
		var board = [];
		for (var i = 0, n = E.cells(rules); i < n; i++)
			board[i] = (state.board[i] === undefined) ? undefined : copy(state.board[i], i);
		var card = copy(src, position);
		card.owner = owner;
		board[position] = card;

		var mana = E.side(state, owner).mana;
		var cost = src.mana;
		var payFirst = (rules.MANA_CHARGE === "start");
		var out = {valid: true, owner: owner, position: position, captures: [], lines: [], lineCells: [], damage: 0,
			combo: {removed: 0, plus: 0, capture: 0, elemental: 0, multiple: 0, total: 0}, fullBoard: null,
			cost: cost, manaAfter: mana - cost, losesByMana: false, wins: false, element: null};
		// elemento de la casilla: +1 a los cuatro valores si la carta es del mismo elemento, −1 si no
		// (también una carta neutral); null si la casilla no tiene elemento o la regla está apagada
		var cellElement = (state.elements === undefined) ? E.NEUTRAL : state.elements[position];
		if (cellElement !== undefined && cellElement != E.NEUTRAL)
			out.element = {cell: cellElement, card: src.element, bonus: (src.element == cellElement) ? 1 : -1};
		if (payFirst && mana - cost <= 0) {  // pierde al pagar: la jugada no se resuelve
			out.losesByMana = true;
			return out;
		}
		var captured = E.captures(board, state.elements, card, position, rules);
		for (var k = 0; k < captured.length; k++) {
			captured[k].owner = owner;
			out.captures.push(captured[k].position);
		}
		var lines = E.findLines(board, owner, rules);
		var combo = E.comboMana(lines, captured.length, function(pos) { return board[pos].element; }, rules);
		out.lines = lines;
		var seen = {};
		for (var l = 0; l < lines.length; l++) {
			for (var m = 0; m < lines[l].length; m++) {
				if (!seen[lines[l][m]]) {
					seen[lines[l][m]] = true;
					out.lineCells.push(lines[l][m]);
				}
			}
		}
		out.damage = out.lineCells.length;
		var rivalLife = E.life(state, !owner);
		if (out.damage < rules.LINE_LENGTH && E.isBoardFull(board, rules)) {
			var counts = {player: 0, opponent: 0};
			for (var f = 0; f < board.length; f++) {
				if (board[f].owner === E.PLAYER) counts.player++;
				else counts.opponent++;
			}
			out.fullBoard = counts;
			out.damage = (owner === E.PLAYER) ? counts.player : counts.opponent;
		} else {
			out.combo = combo;
		}
		out.manaAfter = mana - cost + (out.fullBoard ? 0 : combo.total);
		if (!payFirst && out.manaAfter <= 0)
			out.losesByMana = true;
		var myLife = E.life(state, owner) - (out.fullBoard ? ((owner === E.PLAYER) ? out.fullBoard.opponent : out.fullBoard.player) : 0);
		out.wins = !out.losesByMana && rivalLife - out.damage <= 0 && myLife > 0;
		return out;
	};

	/** La jugada completa: play + resolve + endTurn (IA, simulador y pruebas). */
	E.playTurn = function(state, index, position) {
		var events = E.apply(state, {type: "play", index: index, position: position}).events;
		if (events.length && events[events.length - 1].type === "invalid")
			return {state: state, events: events};
		events = events.concat(E.apply(state, {type: "resolve"}).events);
		events = events.concat(E.apply(state, {type: "endTurn"}).events);
		return {state: state, events: events};
	};

	/** Repite una partida: misma semilla, mismos mazos y las acciones de otra, una por una. */
	E.replay = function(options, history) {
		var state = E.createGame(options);
		var events = [];
		for (var i = 0; i < history.length; i++)
			events = events.concat(E.apply(state, history[i]).events);
		return {state: state, events: events};
	};

	return E;
})();

if (typeof module !== "undefined" && module.exports)
	module.exports = Engine;
