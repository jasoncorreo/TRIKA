// Carga el motor de reglas (js/motor/engine.js), los mazos y la IA SIN la capa gráfica (sin main.js, canvas ni sonido).
// Devuelve {Engine, Game (reglas editables), decks, nuevo(), poner(), mano(), jugar(), IA...}.
// Lo usan prueba_reglas.js y simular_inicio.js.
const fs = require('fs'), vm = require('vm'), path = require('path');
const Engine = require('../js/motor/engine.js');

module.exports = function cargar(root) {
	root = root || path.join(__dirname, '..');
	// "Game" mínimo: las reglas (copia editable de las del motor) y lo que la IA lee de él
	const Game = Object.assign({}, Engine.DEFAULT_RULES);
	Game.PLAYER = Engine.PLAYER;
	Game.OPPONENT = Engine.OPPONENT;
	Game.BOARD_CELLS = Game.BOARD_SIZE * Game.BOARD_SIZE;
	Game.START_AUCTION = false;
	Game.ORIENTACION_POR_DUENO = false;   // ORIENTACIÓN FIJA POR DUEÑO (activa por defecto desde el 10-dic-2026): las pruebas y simulaciones antiguas la apagan; las nuevas la encienden
	Game.ESQUINA_INICIO = false;   // ESQUINA DE INICIO (activa por defecto desde el 14-dic-2026): las pruebas antiguas usan el orden desde el jugador activo
	Game.VOLATILE_MANA = false;   // MANÁ VOLÁTIL (activo por defecto desde el 23-nov-2026): las pruebas anteriores lo apagan; pruebaVolatil lo enciende   // SUBASTA DE INICIO (activa por defecto desde el 23-nov-2026): las pruebas y simulaciones anteriores empiezan por sorteo; la encienden las suyas (y la palanca AUC)
	Game.VICTORIA_NEXOS = false; Game.VICTORIA_TRIADA = false;   // VICTORIAS ALTERNATIVAS (activas por defecto desde el 16-dic-2026): las pruebas y simulaciones anteriores las apagan; las nuevas (y la palanca de simulación) las encienden
	Game.BONUS_VENTAJA = false; Game.BONUS_RETORNO = false; Game.BONUS_NEXO = true; Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = 1;   // REGLAS DEL 17-DIC-2026 (¡VENTAJA! sustituye a ¡PRIMER GOLPE! y se elimina ¡NEXO!): las pruebas y simulaciones anteriores conservan las de antes; las nuevas fijan las suyas
	Game.CARDS_TO_WIN = Game.START_LIFE;   // escala de la IA = vida inicial (la IA solo usa diferencias: no depende del valor)
	Game.Element = Object.assign({}, Engine.ELEMENTS);
	Game.findLines = (board, owner) => Engine.findLines(board, owner, Game);
	Game.comboMana = (lines, captured, elementAt, placed) => Engine.comboMana(lines, captured, elementAt, Game, placed);   // placed {position, level} es opcional (NEXO)
	Game.sacrificeMana = card => Engine.sacrificeMana(card, Game);
	const sb = {console, Math, Game, Engine, Card: {RANK_TOP: 0, RANK_RIGHT: 1, RANK_BOTTOM: 2, RANK_LEFT: 3}};
	vm.createContext(sb);
	for (const f of ['js/datos/cartas.js', 'js/datos/vinculos.js', 'js/datos/criaturas.js', 'js/datos/habilidades.js', 'js/datos/deck1.js', 'js/datos/deck2.js', 'js/motor/ai.js', 'js/ajustes/niveles_ia.js', 'js/motor/ia_niveles.js'])
		vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sb, {filename: f});
	require('../js/motor/vinculos.js').aplicarA(Game);   // nombre y habilidad de la criatura de cada carta, como Game.loadDecks
	// mazos = listas de ids del catálogo (Game.CARTAS) o de objetos; el motor las resuelve a datos de carta
	const decks = {player: Engine.resolveDeck(Game.deck1, Game.CARTAS, undefined, 'deck1'), opponent: Engine.resolveDeck(Game.deck2, Game.CARTAS, undefined, 'deck2')};
	// las pruebas de partidas usan SOLO mazos legales (21-nov-2026): <= MAX_DECK_MANA y sin repetidas
	for (const [n, d] of [['deck1', decks.player], ['deck2', decks.opponent]]) {
		const v = Engine.validateDeck(d, Game);
		if (!v.valid) throw new Error('js/datos/' + n + '.js no es un mazo legal: ' + v.errors.join('; ') + ' (rehazlo con tools/creadores/creador_mazos.html)');
	}

	/** Partida lista para una prueba: turno del azul, tablero vacío, sin elementos, 20 de vida y maná cada uno. */
	function nuevo(opts) {
		opts = opts || {};
		const state = Engine.createGame({rules: Game, seed: (opts.seed === undefined) ? 1 : opts.seed, decks: opts.decks || decks});
		if (opts.crudo)
			return state;
		state.turn = Engine.PLAYER;
		for (let i = 0; i < Game.BOARD_CELLS; i++) state.board[i] = undefined;
		state.elements = new Array(Game.BOARD_CELLS).fill(Engine.NEUTRAL);
		state.player.startLife = state.opponent.startLife = Game.START_LIFE;
		state.player.mana = state.opponent.mana = Game.START_MANA;
		state.player.damage = state.opponent.damage = 0;
		state.player.turns = state.opponent.turns = 1;
		return state;
	}
	function carta(ranks, el, extra) {
		return Engine.makeCard(Object.assign({id: 1, name: 't', ranks: ranks || [1, 1, 1, 1], element: el || 'NEUTRAL', level: 1}, extra || {}));
	}
	/** Pone una carta en el tablero. */
	function poner(state, pos, owner, ranks, el, extra) {
		const c = carta(ranks, el, extra);
		c.owner = c.deckOwner = c.originalOwner = owner; c.position = pos; state.board[pos] = c;
		return c;
	}
	/** Pone una carta al principio de la mano de un jugador. */
	function mano(state, owner, ranks, el, extra) {
		const c = carta(ranks, el, extra);
		c.owner = c.deckOwner = c.originalOwner = owner; c.position = -1; Engine.side(state, owner).hand.unshift(c);
		return c;
	}
	/** Juega la primera carta de la mano y resuelve (play + resolve, sin terminar el turno). Devuelve el maná ganado por combos. */
	function jugar(state, owner, pos, mana) {
		state.turn = owner;
		const s = Engine.side(state, owner), c = s.hand[0];
		s.mana = mana;
		const ev = Engine.apply(state, {type: 'play', index: 0, position: pos}).events.concat(Engine.apply(state, {type: 'resolve'}).events);
		return {gain: s.mana - (mana - c.mana), events: ev};
	}
	const tipos = ev => ev.map(e => e.type);
	return {Engine, Game, decks, sb, nuevo, carta, poner, mano, jugar, tipos,
		BalancedAI: sb.BalancedAI, RandomAI: sb.RandomAI, OffensiveAI: sb.OffensiveAI, DefensiveAI: sb.DefensiveAI,
		StrategistAI: sb.StrategistAI, MonteCarloAI: sb.MonteCarloAI, AI: sb.AI, AI_STYLES: sb.AI_STYLES, createAI: sb.createAI};
};
