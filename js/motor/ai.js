
"use strict";

/** Caché de AI.potential compartida entre todas las IA (solo depende de dueños y reglas de línea). */
var AI_CACHE_POTENCIAL = {d: {}, n: 0};

/**
 * Valor IMPRESO efectivo del lado de tablero `lado` (0 arriba, 1 derecha, 2 abajo, 3 izquierda) de una carta, con la orientación fija por dueño
 * (ORIENTACION_POR_DUENO; como Engine.valorLado). Una carta del tablero lleva su orientación guardada; una de la mano (orientacion null)
 * tendría la de quien la coloque (card.owner).
 */
function aiLadoImpreso(card, lado) {
	var o = card.orientacion;
	if (o === null || o === undefined)
		o = Engine.orientacionDe(Game, card.owner);
	return card.ranks[(o === 180) ? (lado + 2) % 4 : lado];
}

/**
 * Generic AI.
 *
 * Every turn the AI chooses ONE card to play at ONE board position and, if it
 * needs mana, a list of cards to sacrifice ("Destierro") before playing.
 * After calling update(), the choice is in:
 * <ul>
 * <li>banish: the cards to sacrifice first (in order; empty if none)
 * <li>nextCard / nextPosition: the card to play (after the sacrifices) and where
 * <li>nextIndex: the index of nextCard in the hand (as it is before the sacrifices)</ul>
 * If no card can be paid even after sacrificing the others, banish contains the whole
 * hand and nextCard is undefined (the hand is left empty: the player loses that turn and draws
 * a card at the start of the next one).
 *
 * MANA ACTIONS (bonuses EXHUMAR / TEMPLANZA, see Engine.DEFAULT_RULES). The caller gives the AI, as the
 * 6th argument of update(), {cardBonus: Engine.firstCardBonus(state, me) (the first player's +1 the card it is about to place would get;
 * the cards already on the board carry their own bonus in card.firstBonus, so the AI reads it from them: captures AND defence use the
 * effective values, same as Engine.captureDetails), graveyard: the player's own graveyard (live array),
 * exhumes: the exhumes already made this turn (state.exhumes; optional)}.
 * Without it the AI never exhumes and behaves as before. The result adds:
 * <ul>
 * <li>exhume: the cards of the graveyard to EXHUME first (coste simple, no card of the hand is lost; apply
 *     {type:"exhume", index} for each one, before the sacrifices of the hand in banish). At most EXHUMAR_PER_TURN
 *     per turn, counting the ones already made this turn: the ones with the most mana.</ul>
 * Order of preference to get mana (the OFRENDA was removed on 27-nov-2026):
 * 1) nothing (TEMPLANZA gives +1 next turn only if no mana action is made),
 * 2) EXHUME the card of the graveyard with the most mana (once),
 * 3) sacrifice from the hand (double mana, the card is lost; the least valuable ones first).
 *
 * Rules the AI knows:
 * <ul>
 * <li>A card costs its "mana" when it is played on the board (it is paid first), and a player whose
 *     mana reaches 0 or less LOSES. So the AI only plays a card if it keeps at least 1 mana after paying.
 * <li>A sacrificed card gives its mana, twice only if this player has less life than the rival (Engine.sacrificeMana, SACRIFICE_DOUBLE_ONLY_TRAILING) and goes to the "Destierro" for good.
 * <li>Cards in a line of LINE_LENGTH or more are removed from the board and each one takes 1 life from
 *     the rival (the game gives the AI the life as "points towards CARDS_TO_WIN", see aiScores).
 * <li>The bonuses of a play give mana: the AI uses the SAME calculation as the engine (Engine.captureDetails +
 *     Game.comboMana with the placed card: PLUS, SUPER, ELEMENTAL, DOMINIO, HUMILLACION, NEXO, COMBO and the new ones TRIADA, VINCULO, ASEDIO, RACHA, plus the multipliers).
 * <li>FURIA: the mana the rival would get for the damage of the move (and the own one when the board is full) is
 *     computed with the same rule as Engine.preview (damage / FURIA_DAMAGE_PER_MANA, not if the life reaches 0).
 * <li>The AI does not use abilities yet.</ul>
 *
 * @param {array} hand the hand of cards
 * @param {array} board the board
 * @param {array} elements the element board
 */
function AI(hand, board, elements) {
	/** The hand. */
	this.hand = hand;

	/** The game board. */
	this.board = board;

	/** The element board. */
	this.elements = elements;

	/** Hand index of the next card to be played. */
	this.nextIndex = undefined;

	/** The next card to be played. */
	this.nextCard = undefined;

	/** Board position of the next card to be played.*/
	this.nextPosition = undefined;

	/** Cards to sacrifice ("Destierro") before playing, in order. */
	this.banish = [];

	/** Cards of the own graveyard to EXHUME before playing (see the header). */
	this.exhume = [];

	/** The own graveyard (live array; optional, given by update()). */
	this.graveyard = [];

	/** Game information given to update(). */
	this.info = {thisScore: 0, thatScore: 0, thisMana: Infinity, thatMana: Infinity, pile: Infinity};

	/** Random numbers in [0, 1) for the tie-breaks: the simulator gives the engine's seeded generator here. */
	this.random = Math.random;
}

AI.prototype = {
	constructor: AI,

	/**
	 * Value of each factor when judging a move. Subclasses change them to get a
	 * different style of play. All values are in "points x 10" units.
	 */
	weights: {
		points: 10,    // each point scored with a line this move
		capture: 2.4,  // each card captured
		potMe: 2.6,    // points the AI could score with a line on its next turn
		threat: 5.5,   // points the opponent could score with a line on its next turn
		exposure: 0.07,// how easily the played card can be captured ("rank difference", 0-40)
		power: 0.03,   // sum of the card ranks (use the weakest card that does the job)
		spend: 0.6,    // each mana point paid
		gain: 0.8,     // each mana point won with combos (Línea Plus, Captura, Elemental, Múltiple)
		keep: 3.0,     // base value of keeping a card in the hand (when sacrificing)
		keepPower: 0.1,// extra value of keeping a card per rank point
		keepCost: 0.5, // a card that costs more mana is worth less to keep (and gives more mana)
		stress: 1.4,   // each mana point missing to be able to pay the next card
		exhume: 0.3,   // each card exhumed (small: the graveyard is a cheap reserve of mana; it only avoids useless actions)
		foeGain: 0.5   // each mana point the rival wins with FURIA because of our damage, relative to "gain" (0.5 = half as much)
	},

	/**
	 * Calculates the next move.
	 * @param {int} thisScore the AI's score (cards taken off the board with lines)
	 * @param {int} thatScore the opposing player's score
	 * @param {int} thisMana the AI's mana (optional: no mana limit if omitted)
	 * @param {int} thatMana the opposing player's mana
	 * @param {int} pileCount the number of cards left in the draw pile
	 * @param {object} opts optional: graveyard (the own graveyard, to exhume),
	 *                 thisLife / thatLife (real lives, only for FURIA; by default CARDS_TO_WIN minus the rival's score),
	 *                 cardBonus (Engine.firstCardBonus(state, me): the first player's bonus the card it is going to place gets; default 0.
	 *                 The bonus of the cards ON the board is read from the cards themselves (card.firstBonus))
	 */
	update: function(thisScore, thatScore, thisMana, thatMana, pileCount, opts) {
		opts = opts || {};
		this.info = {
			thisScore: thisScore,
			thatScore: thatScore,
			thisMana: (thisMana === undefined) ? Infinity : thisMana,
			thatMana: (thatMana === undefined) ? Infinity : thatMana,
			pile: (pileCount === undefined) ? Infinity : pileCount,
			thisLife: (opts.thisLife !== undefined) ? opts.thisLife : Game.CARDS_TO_WIN - thatScore,
			thatLife: (opts.thatLife !== undefined) ? opts.thatLife : Game.CARDS_TO_WIN - thisScore
		};
		this.info.exhumes = opts.exhumes;
		this.info.state = opts.state;   // estado del motor (solo lo usa MonteCarloAI, que lo clona; nunca se modifica)
		this.info.cardBonus = opts.cardBonus || 0;
		// balance levers of the engine (Engine.turnModifiers): no captures with the card (2nd player's first), extra line damage, free card
		var mods = opts.mods || {};
		if (opts.mods && opts.mods.cardBonus !== undefined && opts.cardBonus === undefined)
			this.info.cardBonus = opts.mods.cardBonus || 0;
		this.info.noCapture = !!mods.noCapture;
		this.info.lineBonus = mods.lineBonus || 0;
		this.info.noCombo = !!mods.noCombo;   // LEADER_NO_COMBO_LEAD
		this.info.freeCard = !!mods.freeCard;
		this.info.racha = mods.racha || 0;
		this.info.ventaja = !!mods.ventaja;                // ¡VENTAJA! (turnModifiers): su primera línea dobla el maná de los bonos                 // RACHA (turnModifiers)
		this.info.retorno = mods.retorno || 0;             // ¡RETORNO! pendiente: > 0 cartas mías por recuperar, < 0 del rival
		// VICTORIAS ALTERNATIVAS (16-dic-2026): las 4 esquinas (VICTORIA_NEXOS) y los 3 marcadores (VICTORIA_TRIADA, vía turnModifiers); apagadas = null/false
		this.info.vicNexos = Engine.nexosAbiertosCon(Game, this.info.thisLife, this.info.thatLife);   // NEXOS_VIDA_CIERRE: cerrados, las esquinas ya no importan
		this.info.triadaPropia = mods.triadaPropia || null;
		this.info.triadaRival = mods.triadaRival || null;
		// SOLO_PROTECTION: a card placed alone now would be protected (with SOLO_PROTECTION_FIRST_ONLY only the first card of the game)
		this.info.soloProtection = (mods.soloProtection !== undefined) ? !!mods.soloProtection :
			(!!Engine.rule(Game, "SOLO_PROTECTION") && !Engine.rule(Game, "SOLO_PROTECTION_FIRST_ONLY"));
		this.info.forbidden = mods.forbidden || [];   // option D (Engine.firstCardRestriction): cells where the 2nd player cannot place their first card
		this.graveyard = opts.graveyard || [];
		this.banish = [];
		this.exhume = [];
		this.nextCard = undefined;
		this.nextPosition = undefined;
		this.choose();
		this.nextIndex = (this.nextCard === undefined) ? undefined : this.hand.indexOf(this.nextCard);
	},

	/**
	 * Chooses the move: sets banish, nextCard and nextPosition.
	 * The default is to pick the move with the highest value (see moveValue).
	 */
	choose: function() {
		this.chooseByValue();
	},

	/**
	 * Returns a list containing all empty board positions [0, BOARD_CELLS - 1] where a card can be placed now
	 * (without the cells that option D forbids for the 2nd player's first card: info.forbidden).
	 * @return {array} a list of empty positions
	 */
	emptySpaces: function() {
		var spaces = [];
		var forbidden = (this.info && this.info.forbidden) || [];
		for (var i = 0; i < Game.BOARD_CELLS; i++) {
			if (this.board[i] === undefined && forbidden.indexOf(i) < 0)
				spaces.push(i);
		}
		return spaces;
	},

	/**
	 * Returns the "rank difference" value of a card at a position.
	 * This takes elements into account, and is calculated using the formula:<ul>
	 * <li>rank_diff = (10 * (# open sides)) - sum(ranks of open sides)</ul>
	 * The higher it is, the easier it is for the opponent to capture the card.
	 * @param {object} card the card
	 * @param {int} position the board position
	 * @return {int} the rank difference [0, 40]
	 */
	getRankDiff: function(card, position) {
		var totalRank = 0;
		var sides = 0;
		var N = Game.BOARD_SIZE;
		// SOLO_PROTECTION: a card placed with no neighbours cannot be captured on the rival's next turn
		if (this.board[position] === undefined && this.info.soloProtection && Engine.isAlone(this.board, position, Game))
			return 0;
		// the first player's bonus the card has (or will have once placed) also defends it: effective values, capped like the engine
		var b = card.firstBonus || this.info.cardBonus || 0;
		var cap = Engine.rule(Game, "FIRST_PLAYER_CARD_BONUS_CAP");
		var eff = function(r) {
			if (!b)
				return r;
			var t = r + b;
			return (cap === null || cap === undefined) ? t : Math.min(t, Math.max(cap, r));
		};
		if (position % N != 0 && this.board[position - 1] === undefined) {
			totalRank += eff(aiLadoImpreso(card, Card.RANK_LEFT));
			sides++;
		}
		if (position % N != N - 1 && this.board[position + 1] === undefined) {
			totalRank += eff(aiLadoImpreso(card, Card.RANK_RIGHT));
			sides++;
		}
		if (position >= N && this.board[position - N] === undefined) {
			totalRank += eff(aiLadoImpreso(card, Card.RANK_TOP));
			sides++;
		}
		if (position < Game.BOARD_CELLS - N && this.board[position + N] === undefined) {
			totalRank += eff(aiLadoImpreso(card, Card.RANK_BOTTOM));
			sides++;
		}

		// element bonuses
		if (this.elements !== undefined && this.elements[position] != Game.Element.NEUTRAL)
			totalRank += ((card.element == this.elements[position]) ? 1 : -1) * sides;

		return Math.max((sides * 10) - totalRank, 0);
	},

	/**
	 * Returns the sum of the ranks of a card.
	 * @param {object} card the card
	 * @return {int} the sum of its 4 values
	 */
	getPower: function(card) {
		return card.ranks[0] + card.ranks[1] + card.ranks[2] + card.ranks[3];
	},

	/**
	 * Converts a list of owners into a board of objects that Game.findLines accepts.
	 * @param {array} own owner of each cell (undefined for empty cells)
	 * @return {array} the board
	 */
	toBoard: function(own) {
		var tb = [];
		for (var i = 0; i < Game.BOARD_CELLS; i++)
			tb[i] = (own[i] === undefined) ? undefined : {owner: own[i]};
		return tb;
	},

	/**
	 * Simulates playing a card: placement, captures and the lines taken off the board.
	 * @param {object} card the card to play
	 * @param {int} position the board position
	 * @return {object} own (owners of the board after the move), points (points
	 *                  scored by this move), captured (cards captured), oppPoints (points the
	 *                  opponent scores, only when the move fills the board without lines), manaGain (mana the
	 *                  move gives us: bonuses + our FURIA), furiaFoe (mana the rival wins with FURIA) and
	 *                  combo (the result of Game.comboMana, null with a full board)
	 */
	simulate: function(card, position) {
		var owner = card.owner;
		var own = [];
		for (var i = 0; i < Game.BOARD_CELLS; i++)
			own[i] = (this.board[i] !== undefined) ? this.board[i].owner : undefined;

		// cards that change owner (captures): the engine's own rule (it also gives the printed value and the side used,
		// which DOMINIO and HUMILLACION need)
		// la carta de la mano toma la orientación de quien la coloca (ORIENTACION_POR_DUENO); la del tablero ya la lleva
		var colocada = card;
		if (card.orientacion === null || card.orientacion === undefined) {
			colocada = Object.create(card);
			colocada.orientacion = Engine.orientacionDe(Game, owner);
		}
		var details = this.info.noCapture ? [] : Engine.captureDetails(this.board, this.elements, colocada, position, Game, this.info.cardBonus);

		own[position] = owner;
		var captured = 0;
		for (var j = 0; j < details.length; j++) {
			var p = details[j].position;
			if (own[p] !== owner) {
				own[p] = owner;
				captured++;
			}
		}

		// lines of the player: their cards leave the board (the game does the same)
		// (sin al menos LINE_LENGTH cartas propias no puede haber línea: se evita buscarla)
		var propias = 0;
		for (var pp = 0; pp < own.length; pp++) if (own[pp] === owner) propias++;
		var lines = (propias < Game.LINE_LENGTH) ? [] : Game.findLines(this.toBoard(own), owner);

		// mana bonuses of the play: the same calculation as the engine (Engine.preview), with the capture details and
		// the placed card (SUPER, ELEMENTAL, DOMINIO, HUMILLACION, NEXO, COMBO, TRIADA... and the multipliers)
		var board = this.board, info = this.info;
		var combo = Engine.comboMana(lines, details, function(p) {
			return (p === position) ? card.element : board[p].element;
		}, Game, {position: position, level: card.level}, {noCombo: info.noCombo, racha: info.racha, ventaja: info.ventaja,
			vidaPropia: info.thisLife, vidaRival: info.thatLife,
			// card of a cell with the owner AFTER the captures (own) and before the lines leave the board
			cartaEn: function(p) {
				var c = (p === position) ? card : board[p];
				return (c === undefined) ? undefined : {mana: c.mana, element: c.element, uid: c.uid, owner: own[p]};
			}});
		var points = 0;
		for (var l = 0; l < lines.length; l++) {
			for (var k = 0; k < lines[l].length; k++) {
				if (own[lines[l][k]] !== undefined) {
					own[lines[l][k]] = undefined;
					points++;
				}
			}
		}
		if (points > 0 && this.info.lineBonus > 0)
			points += this.info.lineBonus;   // extra damage of the first player's lines (FIRST_PLAYER_LINE_BONUS_DAMAGE)
		// full board without lines: every card leaves the board and each player scores
		// 1 point per card they control (the game does the same, see resolveFullBoard)
		var oppPoints = 0, manaGain = combo.total;
		if (points === 0 && own.indexOf(undefined) === -1 && own.length >= Game.BOARD_CELLS) {
			manaGain = 0;  // a full board gives no mana bonus
			combo = null;
			for (var c = 0; c < Game.BOARD_CELLS; c++) {
				if (own[c] === owner)
					points++;
				else
					oppPoints++;
				own[c] = undefined;
			}
		}
		// FURIA (same rule as Engine.preview): whoever takes damage wins floor(damage / FURIA_DAMAGE_PER_MANA) mana,
		// unless the hit leaves them with 0 life or less. Only the damage of this move: cheap, no extra simulation.
		var furiaFoe = 0;
		if (Engine.rule(Game, "BONUS_FURIA")) {
			var foeAfter = this.info.thatLife - points, selfAfter = this.info.thisLife - oppPoints, noF = Engine.rule(Game, "LOW_LIFE_NO_FURIA_LIFE");
			if (points > 0 && foeAfter > 0 && !(noF > 0 && foeAfter < noF))
				furiaFoe = Math.floor(points / Engine.furiaPer(Game, foeAfter, selfAfter));
			if (oppPoints > 0 && selfAfter > 0 && !(noF > 0 && selfAfter < noF))
				manaGain += Math.floor(oppPoints / Engine.furiaPer(Game, selfAfter, foeAfter));
		}
		return {own: own, points: points, captured: captured, oppPoints: oppPoints, manaGain: manaGain, furiaFoe: furiaFoe, combo: combo, lines: lines};
	},

	// ------------------------------------------------------------ victorias alternativas (VICTORIA_NEXOS / VICTORIA_TRIADA)

	/** Valor creciente de tener c esquinas (o c marcadores): 0, 1, 3, 7... (el 3.º vale más que los dos primeros juntos). */
	vicNivel: function(c) {
		return (1 << c) - 1;
	},

	/** Cuántas casillas de `cells` tienen una carta de `who` en `own` (dueños por casilla). */
	contarNexos: function(own, cells, who) {
		var k = 0;
		for (var i = 0; i < cells.length; i++)
			if (own[cells[i]] === who) k++;
		return k;
	},

	/** Cuántos marcadores de Tríada hay encendidos en {horizontal, vertical, diagonal}. */
	contarMarcadores: function(m) {
		return (m.horizontal ? 1 : 0) + (m.vertical ? 1 : 0) + (m.diagonal ? 1 : 0);
	},

	/**
	 * Riesgo [0, 1] de que el rival capture la carta de la casilla `c` en su próximo turno: solo por los lados que dan a casillas vacías
	 * (tras la jugada: `own`), con el valor efectivo del lado (elemento de la casilla) y suponiendo unas 4 cartas útiles en su mano
	 * (probabilidad de que alguna supere el lado = 1 - (v/10)^4). Solo usa información pública (nunca la mano rival).
	 */
	riesgoCaptura: function(card, c, own) {
		var N = Game.BOARD_SIZE, r = Math.floor(c / N), col = c % N;
		var vecinas = [r > 0 ? c - N : -1, col < N - 1 ? c + 1 : -1, r < N - 1 ? c + N : -1, col > 0 ? c - 1 : -1];   // arriba, derecha, abajo, izquierda
		var el = (this.elements !== undefined && this.elements[c] != Game.Element.NEUTRAL) ? ((card.element == this.elements[c]) ? 1 : -1) : 0;
		var peor = 0;
		for (var d = 0; d < 4; d++) {
			if (vecinas[d] < 0 || own[vecinas[d]] !== undefined)
				continue;
			var v = Math.max(0, Math.min(10, aiLadoImpreso(card, d) + el));
			peor = Math.max(peor, 1 - Math.pow(v / 10, 4));
		}
		return peor;
	},

	/** ¿Puede `who` formar en su próximo turno (en alguna casilla vacía) una línea de la dirección `dir`? Con caché por tablero. */
	puedeLineaEn: function(own, who, dir) {
		var key = dir + (who ? "1" : "0");
		for (var q = 0; q < own.length; q++)
			key += (own[q] === undefined) ? "-" : (own[q] ? "P" : "O");
		if (this.triadaCache === undefined || this.triadaCacheSize > 20000) {
			this.triadaCache = {};
			this.triadaCacheSize = 0;
		}
		var hit = this.triadaCache[key];
		if (hit !== undefined)
			return hit;
		var tb = this.toBoard(own), res = false;
		for (var e = 0; e < Game.BOARD_CELLS && !res; e++) {
			if (own[e] !== undefined)
				continue;
			tb[e] = {owner: who};
			var lines = Game.findLines(tb, who);
			tb[e] = undefined;
			for (var l = 0; l < lines.length; l++)
				if (Engine.direccionLinea(lines[l], Game) === dir)
					res = true;
		}
		this.triadaCache[key] = res;
		this.triadaCacheSize++;
		return res;
	},

	/**
	 * Rasgos de victoria alternativa de una jugada (todos 0 con las reglas apagadas): win (deja las 4 esquinas propias o los 3 marcadores,
	 * sin que nadie llegue a 0 de vida antes: el pago del maná lo decide sacrificePlan), nex / tri (ganancia de esquinas / marcadores propios
	 * y pérdida de los del rival, en niveles crecientes), nex3 (gana o pierde la penúltima esquina), block (ocupa una esquina libre cuando el rival ya tiene 2, por su firmeza) y
	 * defNex / defTri (el rival ganaría en su próxima jugada: 1 si es seguro, o la probabilidad de capturar mi esquina).
	 */
	victoria: function(card, position, sim) {
		var inf = this.info, owner = card.owner, v = {win: false, nex: 0, nex3: 0, tri: 0, block: 0, defNex: 0, defTri: 0};
		var vivo = inf.thisLife - sim.oppPoints > 0 && inf.thatLife - sim.points > 0;
		var own = sim.own, i;
		if (inf.vicNexos) {
			var cells = Engine.nexusCells(Game), antesMio = 0, antesRival = 0;
			for (i = 0; i < cells.length; i++) {
				var q = this.board[cells[i]];
				if (q !== undefined && q.owner === owner) antesMio++;
				else if (q !== undefined) antesRival++;
			}
			var mio = this.contarNexos(own, cells, owner), rival = this.contarNexos(own, cells, !owner);
			if (!Engine.nexosAbiertosCon(Game, inf.thisLife - sim.oppPoints, inf.thatLife - sim.points)) mio = rival = 0;   // esta jugada los cierra: nadie gana por ellos
			if (mio === cells.length && vivo)
				v.win = true;
			v.nex = this.vicNivel(mio) - this.vicNivel(antesMio) - 0.8 * (this.vicNivel(rival) - this.vicNivel(antesRival));
			var casi = cells.length - 1;   // con una esquina menos que todas: a una jugada de ganar
			v.nex3 = ((mio >= casi) - (antesMio >= casi)) - 0.8 * ((rival >= casi) - (antesRival >= casi));
			if (rival === cells.length - 1 && cells.length > 1) {   // le falta una: libre = la ocupa seguro; mía = la captura si puede
				for (i = 0; i < cells.length; i++) {
					if (own[cells[i]] === !owner) continue;
					v.defNex = (own[cells[i]] === undefined) ? 1 : this.riesgoCaptura((cells[i] === position) ? card : this.board[cells[i]], cells[i], own);
				}
			}
			if (rival >= 2 && own[position] === owner && cells.indexOf(position) >= 0 && (this.board[position] === undefined))
				v.block = 1 - this.riesgoCaptura(card, position, own);
		}
		if (inf.triadaPropia && inf.triadaRival) {
			var mia = Engine.triadaTras(inf.triadaPropia, sim.lines, [], Game), suya = Engine.triadaTras(inf.triadaRival, [], sim.lines, Game);
			var cm = this.contarMarcadores(mia), cr = this.contarMarcadores(suya);
			if (cm === 3 && vivo)
				v.win = true;
			v.tri = this.vicNivel(cm) - this.vicNivel(this.contarMarcadores(inf.triadaPropia)) - 0.6 * (this.vicNivel(cr) - this.vicNivel(this.contarMarcadores(inf.triadaRival)));
			if (cr === 2) {
				var falta = !suya.horizontal ? "horizontal" : (!suya.vertical ? "vertical" : "diagonal");
				if (this.puedeLineaEn(own, !owner, falta))
					v.defTri = 1;
			}
		}
		return v;
	},

	/**
	 * Returns how many points a player could score on their next turn with a line,
	 * placing a card on each of the empty cells (the best and the second best cell).
	 * @param {array} own owner of each cell
	 * @param {bool} who the player (PLAYER/OPPONENT)
	 * @return {object} best and second: points of the two best cells
	 */
	potential: function(own, who) {
		// the result depends only on the owners, the player and the line rules: cache it (cache SHARED by every AI, also the ones of the simulations)
		var key = Game.BOARD_SIZE + ":" + Game.LINE_LENGTH + (who ? "1" : "0");
		for (var q = 0; q < own.length; q++)
			key += (own[q] === undefined) ? "-" : (own[q] ? "P" : "O");
		if (AI_CACHE_POTENCIAL.n > 60000) {
			AI_CACHE_POTENCIAL.d = {};
			AI_CACHE_POTENCIAL.n = 0;
		}
		var hit = AI_CACHE_POTENCIAL.d[key];
		if (hit !== undefined)
			return hit;
		var res = this.computePotential(own, who);
		AI_CACHE_POTENCIAL.d[key] = res;
		AI_CACHE_POTENCIAL.n++;
		return res;
	},

	/** The calculation of potential() (see there). */
	computePotential: function(own, who) {
		var tb = this.toBoard(own);
		var best = 0, second = 0;
		for (var e = 0; e < Game.BOARD_CELLS; e++) {
			if (own[e] !== undefined)
				continue;
			tb[e] = {owner: who};
			var lines = Game.findLines(tb, who);
			tb[e] = undefined;
			var cells = {};
			var n = 0;
			for (var l = 0; l < lines.length; l++) {
				if (lines[l].indexOf(e) === -1)
					continue;
				for (var k = 0; k < lines[l].length; k++) {
					if (!cells[lines[l][k]]) {
						cells[lines[l][k]] = true;
						n++;
					}
				}
			}
			if (n > best) {
				second = best;
				best = n;
			} else if (n > second)
				second = n;
		}
		return {best: best, second: second};
	},

	/**
	 * Returns the features of playing a card at a position.
	 * @param {object} card the card
	 * @param {int} position the board position
	 * @return {object} the features (see moveValue)
	 */
	features: function(card, position) {
		var owner = card.owner;
		var sim = this.simulate(card, position);
		var mine = this.potential(sim.own, owner);
		var theirs = this.potential(sim.own, !owner);
		var vic = (this.info.vicNexos || this.info.triadaPropia) ? this.victoria(card, position, sim) : null;
		return {
			winVic: !!(vic && vic.win),
			vNex: vic ? vic.nex : 0, vNex3: vic ? vic.nex3 : 0, vTri: vic ? vic.tri : 0, vBlock: vic ? vic.block : 0, vDefNex: vic ? vic.defNex : 0, vDefTri: vic ? vic.defTri : 0,
			points: sim.points,
			captured: sim.captured,
			potMe: mine.best + 0.5 * mine.second,
			threat: theirs.best + 0.3 * theirs.second,
			oppBest: theirs.best,
			// a card that stays on the board can be captured; one used in a line is gone
			exposure: (sim.own[position] === owner) ? this.getRankDiff(card, position) : 0,
			power: this.getPower(card),
			oppPoints: sim.oppPoints,
			manaGain: sim.manaGain,
			furiaFoe: sim.furiaFoe,
			combo: sim.combo,
			winNow: (this.info.thisScore + sim.points >= Game.CARDS_TO_WIN &&
				this.info.thatScore + sim.oppPoints < Game.CARDS_TO_WIN) || !!(vic && vic.win),
			loseNow: (this.info.thatScore + sim.oppPoints >= Game.CARDS_TO_WIN &&
				this.info.thisScore + sim.points < Game.CARDS_TO_WIN)
		};
	},

	/**
	 * Returns the weights to use now (a subclass can adapt them to the game).
	 * @return {object} the weights
	 */
	currentWeights: function() {
		return this.weights;
	},

	/**
	 * Returns the value of a move (without counting mana): the higher, the better.
	 * @param {object} f the features of the move
	 * @return {float} the value
	 */
	moveValue: function(f) {
		var W = this.currentWeights();
		var v = (W.points * f.points) + (W.capture * f.captured) + (W.potMe * f.potMe) -
			(W.threat * f.threat) - (W.exposure * f.exposure) - (W.power * f.power);
		v -= W.points * f.oppPoints;  // points the opponent gets when this move fills the board
		var gw = (W.gain !== undefined) ? W.gain : W.spend;
		v += gw * f.manaGain;  // mana won with the bonuses of the move (and our FURIA)
		v -= gw * ((W.foeGain !== undefined) ? W.foeGain : 0.5) * (f.furiaFoe || 0);  // mana the rival wins with FURIA
		// victorias alternativas (pesos solo en la Balanceada y la Estratega; las demás no los tienen = 0)
		if (f.vNex || f.vNex3 || f.vTri || f.vBlock || f.vDefNex || f.vDefTri) {
			v += (W.nexo || 0) * f.vNex + (W.nexo3 || 0) * f.vNex3 + (W.triada || 0) * f.vTri + (W.nexoBlock || 0) * f.vBlock;
			v -= (W.nexoDef || 0) * f.vDefNex + (W.triadaDef || 0) * f.vDefTri;
		}
		// ¡RETORNO!: la primera línea de la partida devuelve cartas de la subasta (o se lo impide al rival)
		var ret = this.info.retorno;
		if (ret) {
			if (f.points > 0)
				v += (W.retorno || 0) * (ret > 0 ? Math.min(f.points - Game.LINE_LENGTH + 1, ret) : 1);
			else if (ret > 0)
				v += (W.retornoPot || 0) * f.potMe;
		}
		if (f.winNow)
			v += 1000;
		else if (f.loseNow)
			v -= 1000;
		// the opponent could win with a line on their next turn
		else if (this.info.thatScore + f.oppBest >= Game.CARDS_TO_WIN)
			v -= 500;
		return v;
	},

	/**
	 * Returns how much it costs to lose a card of the hand: it is the value of keeping it.
	 * The cards with a high mana cost and low ranks are the best ones to sacrifice.
	 * @param {object} card the card
	 * @return {float} the value of keeping the card
	 */
	keepValue: function(card) {
		var W = this.currentWeights();
		var v = W.keep + (W.keepPower * this.getPower(card)) - (W.keepCost * this.sacMana(card));
		// without a draw pile every card is a turn that we would lose
		if (this.info.pile === 0)
			v += 6;
		return Math.max(v, 0.5);
	},

	/** Mana the card costs to place now (0 for the first player's first card when FIRST_PLAYER_FIRST_CARD_FREE). */
	payCost: function(card) {
		return this.info.freeCard ? 0 : card.mana;
	},

	/**
	 * Returns the average mana cost of the cards of the hand.
	 * @return {float} the average cost
	 */
	averageCost: function() {
		var total = 0;
		for (var i = 0; i < this.hand.length; i++)
			total += this.hand[i].mana;
		return (this.hand.length > 0) ? total / this.hand.length : 0;
	},

	/**
	 * Returns the penalty of having little mana left after a play: the next turn
	 * we must be able to pay the cheapest card we keep (and stay above zero).
	 * @param {int} manaAfter the mana left after paying
	 * @param {array} remaining the cards that remain in the hand
	 * @return {float} the penalty
	 */
	manaStress: function(manaAfter, remaining) {
		var minCost = this.averageCost();
		if (remaining.length > 0) {
			minCost = remaining[0].mana;
			for (var i = 1; i < remaining.length; i++)
				minCost = Math.min(minCost, remaining[i].mana);
		}
		var reserve = 1 + minCost;
		return this.currentWeights().stress * Math.max(0, reserve - manaAfter);
	},

	/**
	 * Returns the cards of the own graveyard that can be exhumed (BONUS_EXHUMAR), the most mana first.
	 * @return {array} the cards (a copy)
	 */
	exhumable: function() {
		if (!Engine.rule(Game, "BONUS_EXHUMAR") || !this.graveyard || this.graveyard.length === 0)
			return [];
		var left = this.exhumesLeft();
		// EXHUMAR_LIFE_COST (24-nov-2026): each exhume costs life; never below EXHUME_LIFE_FLOOR
		var lc = Engine.rule(Game, "EXHUMAR_LIFE_COST") || 0;
		var cards = this.graveyard.slice().sort(function(x, y) { return y.mana - x.mana; });
		if (lc > 0) {
			var ultimo = Math.max(0, Math.min(left, Math.ceil(this.info.thisLife / lc) - 1));   // lo más que se puede sin perder la partida
			left = Math.max(0, Math.min(left, Math.floor((this.info.thisLife - this.EXHUME_LIFE_FLOOR) / lc)));
			// último recurso (24-dic-2026): si así no puede pagar ninguna carta, exhuma por debajo del mínimo; si no, se quedaría sin jugar
			if (ultimo > left && !this.puedePagar(cards.slice(0, left)))
				left = ultimo;
		}
		return cards.slice(0, left === Infinity ? undefined : left);
	},

	/** ¿Puede pagar alguna carta de la mano (y quedar con 1 de maná) exhumando `exhumadas` y sacrificando las demás? */
	puedePagar: function(exhumadas) {
		var i, mana = this.info.thisMana;
		for (i = 0; i < exhumadas.length; i++)
			mana += this.exhumeMana(exhumadas[i]) + Engine.umbralMana(this.graveyard.length - i, Game);
		for (i = 0; i < this.hand.length; i++)
			mana += this.sacMana(this.hand[i]);
		for (i = 0; i < this.hand.length; i++)
			if (mana - this.sacMana(this.hand[i]) - this.payCost(this.hand[i]) >= 1)
				return true;
		return false;
	},

	/**
	 * Exhumes still allowed this turn (EXHUMAR_PER_TURN minus the ones already made). The caller can say how many
	 * were made (opts.exhumes; 0 if not given).
	 * @return {int} the exhumes left
	 */
	exhumesLeft: function() {
		var done = (this.info.exhumes !== undefined) ? this.info.exhumes : 0;
		return Math.max(0, Engine.exhumeLimit(Game, this.info.thisLife) - done);   // con las reglas de vida baja el límite depende de la vida
	},

	/** Maná que da sacrificar `card` de la mano AHORA (con LOW_LIFE_SACRIFICE_LIFE el multiplicador depende de la vida actual). */
	sacMana: function(card) {
		return Engine.sacrificeMana(card, Game, this.info.thisLife, this.info.thatLife);
	},

	/** With EXHUMAR_LIFE_COST the AI does not exhume if its life would drop below this (2: measured, 24-nov-2026; with 5 and a weight
	 * of 0.8 per life point the AI preferred to sacrifice its hand and 72 % of the games ended by an empty hand). */
	EXHUME_LIFE_FLOOR: 2,

	/**
	 * Mana an EXHUMAR of a card gives (simple cost, EXHUMAR_MULTIPLIER).
	 * @param {object} card the card of the graveyard
	 * @return {int} the mana
	 */
	exhumeMana: function(card) {
		return Engine.exhumeMana(card, Game);   // EXHUMAR_VALUE (1 por carta) o su coste
	},

	/**
	 * Cost of doing ANY mana action this turn (sacrifice, exhume): TEMPLANZA gives +TEMPLANZA_VALUE mana at the
	 * start of the next turn only if there was none. It is paid once, however many actions are made.
	 * @return {float} the cost, in value units
	 */
	templanceCost: function() {
		if (!Engine.rule(Game, "BONUS_TEMPLANZA"))
			return 0;
		// reglas de vida baja / de ventaja: si con la vida de ahora la TEMPLANZA no se recibiría, no hay nada que perder
		var tl = Engine.rule(Game, "LOW_LIFE_NO_TEMPLANZA_LIFE"), tld = Engine.rule(Game, "LEADER_NO_TEMPLANZA_LEAD");
		if ((tl > 0 && this.info.thisLife < tl) || (tld > 0 && this.info.thisLife - this.info.thatLife >= tld))
			return 0;
		var W = this.currentWeights();
		return ((W.gain !== undefined) ? W.gain : W.spend) * Engine.rule(Game, "TEMPLANZA_VALUE");
	},

	/**
	 * Finds the cheapest way to get the mana to play a card, in this order of preference: nothing, EXHUME cards of the
	 * graveyard (a few, the ones with most mana first), and only if that is not enough (or the reserve for the next turn
	 * is too low and it is worth it) sacrifice cards of the hand, after exhuming what is allowed (EXHUMAR_PER_TURN). Counts the value of
	 * the lost cards, TEMPLANZA (any action loses it) and the mana left. The card must be paid keeping at least 1 mana.
	 * @param {object} card the card to play
	 * @param {int} bonus mana the move gives back and counts to stay above 0 (only with MANA_CHARGE "end")
	 * @return {object} cards (to sacrifice from the hand), exhume (cards of the graveyard to exhume), penalty, manaAfter
	 *                  and remaining (cards left in the hand); null if the card cannot be paid even with all of it
	 */
	/** Con más de estas cartas en la mano (además de la que se juega) sacrificePlan no recorre todos los subconjuntos (2^n): solo prefijos (13 = la mano máxima anterior de 14). */
	SACRIFICE_EXACT_MAX: 13,

	sacrificePlan: function(card, bonus) {
		var mana = this.info.thisMana, W = this.currentWeights();
		var others = [];
		for (var i = 0; i < this.hand.length; i++) {
			if (this.hand[i] !== card)
				others.push(this.hand[i]);
		}
		var bonusMana = bonus || 0;
		var lifeCost = Engine.rule(Game, "EXHUMAR_LIFE_COST") || 0;   // EXHUMAR_LIFE_COST (24-nov-2026): each exhume costs life
		var exhumeCost = ((W.exhume !== undefined) ? W.exhume : 0.3) + lifeCost * ((W.exhumeLife !== undefined) ? W.exhumeLife : 0.2);
		var tCost = this.templanceCost();
		var gy = this.exhumable(), gyGain = [0];
		for (var g = 0; g < gy.length; g++)
			gyGain.push(gyGain[g] + this.exhumeMana(gy[g]) + Engine.umbralMana(this.graveyard.length - g, Game));   // UMBRAL: the g-th exhume still sees graveyard.length - g cards

		// 1) no sacrifices from the hand: exhume the first k cards of the graveyard (k = 0: nothing; k <= the exhumes left)
		var best = null;
		for (var k = 0; k <= gy.length; k++) {
			var after = mana + gyGain[k] - this.payCost(card);
			if (after + bonusMana < 1)
				continue;
			var stress = this.manaStress(after, others);
			var pen = k * exhumeCost + (k > 0 ? tCost : 0) + stress;
			if (best === null || pen < best.penalty)
				best = {cards: [], exhume: gy.slice(0, k), penalty: pen, manaAfter: after, remaining: others.length};
			if (stress === 0)
				break;  // more exhumes only cost more
		}
		// the cheapest hand card to lose costs at least 0.5 (see keepValue): if what we have is already cheaper, stop
		if (best !== null && best.penalty <= 0.5)
			return best;

		// 2) sacrificing cards of the hand, plus the fewest exhumes that pay the card (with a life cost, exhuming the whole
		// graveyard is no longer free)
		var n = others.length;
		if (n > this.SACRIFICE_EXACT_MAX) {
			// MANO GRANDE (sin límite de mano desde el 21-dic-2026): 2^n subconjuntos no es viable (y 1 << n desborda con n >= 31). Se prueban solo los
			// prefijos de las cartas menos valiosas (las que menos duele perder), igual que las simulaciones de PoliticaSimAI.sacrificePlan.
			var self = this, orden = others.slice().sort(function(a, b) { return self.keepValue(a) - self.keepValue(b); });
			var gainP = 0, lostP = 0;
			for (var m = 1; m <= orden.length; m++) {
				gainP += this.sacMana(orden[m - 1]);
				lostP += this.keepValue(orden[m - 1]);
				var kp = lifeCost > 0 ? 0 : gy.length;
				while (kp < gy.length && mana + gyGain[kp] + gainP - this.payCost(card) + bonusMana < 1)
					kp++;
				var manaAfterP = mana + gyGain[kp] + gainP - this.payCost(card);
				if (manaAfterP + bonusMana < 1)
					continue;
				var restoP = orden.slice(m);
				var penaltyP = lostP + kp * exhumeCost + tCost + this.manaStress(manaAfterP, restoP);
				while (lifeCost > 0 && kp < gy.length) {
					var maP = mana + gyGain[kp + 1] + gainP - this.payCost(card);
					var penP = lostP + (kp + 1) * exhumeCost + tCost + this.manaStress(maP, restoP);
					if (penP >= penaltyP) break;
					kp++; manaAfterP = maP; penaltyP = penP;
				}
				if (best === null || penaltyP < best.penalty)
					best = {cards: orden.slice(0, m), exhume: gy.slice(0, kp), penalty: penaltyP, manaAfter: manaAfterP, remaining: restoP.length};
			}
			return best;
		}
		for (var mask = 1; mask < (1 << n); mask++) {
			var gain = 0, lost = 0, cards = [], remaining = [];
			for (var j = 0; j < n; j++) {
				if (mask & (1 << j)) {
					cards.push(others[j]);
					gain += this.sacMana(others[j]);
					lost += this.keepValue(others[j]);
				} else
					remaining.push(others[j]);
			}
			// without a life cost: all the allowed exhumes first (as before); with it, the fewest that pay the card, and more
			// only while they lower the penalty (mana reserve)
			var kk = lifeCost > 0 ? 0 : gy.length;
			while (kk < gy.length && mana + gyGain[kk] + gain - this.payCost(card) + bonusMana < 1)
				kk++;
			var manaAfter = mana + gyGain[kk] + gain - this.payCost(card);
			if (manaAfter + bonusMana < 1)  // cannot pay it, or the player would lose with 0 mana
				continue;
			var penalty = lost + kk * exhumeCost + tCost + this.manaStress(manaAfter, remaining);
			while (lifeCost > 0 && kk < gy.length) {
				var ma2 = mana + gyGain[kk + 1] + gain - this.payCost(card);
				var pen2 = lost + (kk + 1) * exhumeCost + tCost + this.manaStress(ma2, remaining);
				if (pen2 >= penalty) break;
				kk++; manaAfter = ma2; penalty = pen2;
			}
			if (best === null || penalty < best.penalty)
				best = {cards: cards, exhume: gy.slice(0, kk), penalty: penalty, manaAfter: manaAfter, remaining: remaining.length};
		}
		return best;
	},

	/**
	 * Todas las jugadas posibles (carta x casilla) con su valor, su plan de maná y las características. Mismo orden y mismo azar de
	 * desempate que usaba chooseByValue (que ahora la usa).
	 * @return {array} {value, card, position, plan, winNow, loseNow, f}
	 */
	candidatas: function() {
		var spaces = this.emptySpaces();
		var W = this.currentWeights();
		var list = [];
		for (var i = 0; i < this.hand.length; i++) {
			var card = this.hand[i];
			var plans = {};  // sacrifice plans by the mana the move gives back (combos)
			for (var s = 0; s < spaces.length; s++) {
				var f = this.features(card, spaces[s]);
				// paid at the end of the play: the combos of the move count to stay above 0 mana
				var key = (Game.MANA_CHARGE !== "end") ? 0 : (f.manaGain || 0);
				if (!(key in plans))
					plans[key] = this.sacrificePlan(card, key);
				var plan = plans[key];
				if (plan === null)
					continue;
				var v = this.moveValue(f) - plan.penalty - (W.spend * this.payCost(card));
				// playing the last card with no cards left to draw: the AI would lose next turn
				if (plan.remaining === 0 && this.info.pile === 0 && !f.winNow)
					v -= 800;
				v += this.random() * 0.01;  // break ties randomly
				list.push({value: v, card: card, position: spaces[s], plan: plan, winNow: f.winNow, loseNow: f.loseNow, f: f});
			}
		}
		return list;
	},

	/**
	 * Chooses the move with the highest value, taking mana into account: it
	 * gets mana (exhuming, and sacrificing only when that is not enough) only when it needs it (to be able to play
	 * the best move or to keep a reserve to pay the next cards).
	 */
	chooseByValue: function() {
		var list = this.candidatas(), best = null;
		for (var i = 0; i < list.length; i++) {
			if (best === null || list[i].value > best.value)
				best = list[i];
		}

		if (best === null) {
			this.resign();
			return;
		}

		// sacrifice in hand order
		var order = this.hand.slice();
		this.banish = best.plan.cards.sort(function(a, b) { return order.indexOf(a) - order.indexOf(b); });
		this.exhume = best.plan.exhume.slice();
		this.nextCard = best.card;
		this.nextPosition = best.position;
	},

	/**
	 * No card can be paid, even sacrificing all the others (and exhuming): the AI cannot play.
	 * It sacrifices the whole hand (and loses, as a player without cards does). It does not exhume: it would not change
	 * the result.
	 */
	resign: function() {
		this.banish = this.hand.slice();
		this.exhume = [];
		this.nextCard = undefined;
		this.nextPosition = undefined;
	},

	/** SUBASTA DE INICIO: rango [mín, máx] de maná que ofrece este estilo (empezar vale poco: ~52 % con las reglas por defecto). */
	AUCTION_RANGE: [0, 3],

	/**
	 * SUBASTA DE INICIO: cuánto le conviene empezar con la mano que le tocó (0 = nada, 1 = mucho). Quien empieza pone la primera carta
	 * con el tablero vacío: le sirve una carta con dos lados vecinos fuertes (puede ir a una esquina con ellos hacia fuera). Se mira la
	 * mejor de la mano: lado fuerte + la mitad del otro lado vecino; 9 o menos = 0, 15 (A y A) = 1.
	 */
	auctionStrength: function() {
		var best = 0;
		for (var i = 0; i < this.hand.length; i++) {
			var r = this.hand[i].ranks;
			for (var s = 0; s < 4; s++) {
				var a = r[s], b = r[(s + 1) % 4];
				best = Math.max(best, Math.max(a, b) + Math.min(a, b) / 2);
			}
		}
		return Math.max(0, Math.min(1, (best - 9) / 6));
	},

	/**
	 * SUBASTA DE INICIO: maná que ofrece en secreto por empezar (entero entre 0 y maxBid). Se puja DESPUÉS de ver la mano: dentro de
	 * AUCTION_RANGE del estilo, más cuanto mejor sea la mano para abrir (auctionStrength), con ±1 al azar; con una mano cara
	 * (coste medio >= 6) ofrece algo menos, porque necesitará el maná para sus primeras jugadas.
	 * @param {int} maxBid oferta máxima (Engine.auctionMaxBid)
	 * @return {int}
	 */
	auctionBid: function(maxBid) {
		var r = this.AUCTION_RANGE, lo = Math.min(r[0], maxBid), hi = Math.min(r[1], maxBid);
		var coste = 0;
		for (var i = 0; i < this.hand.length; i++) coste += this.hand[i].mana || 0;
		if (this.hand.length && coste / this.hand.length >= 6) hi = Math.max(lo, hi - 1);
		var bid = Math.round(lo + this.auctionStrength() * (hi - lo)) + Math.floor(this.random() * 3) - 1;
		return Math.max(lo, Math.min(hi, bid));
	},

	/** SUBASTA DE CARTAS: rango [mín, máx] de cartas que ofrece este estilo (BALANCED: 0-2). */
	AUCTION_CARDS: [0, 2],

	/** SUBASTA DE CARTAS: cartas de más que ofrece, y que sube su tope, por reglas que favorecen a quien inicia (solo la Estratega).
	 * Por ¡RETORNO! no se ofrece de más: medido el 17-dic-2026 (1000 partidas), con una carta más la Balanceada gana el 42,8 % y la Estratega el 46,9 % a la misma sin ella. */
	auctionExtra: function() { return 0; },

	/** SUBASTA DE CARTAS: suma máxima de valores de una carta de descarte (floja: le cuesta poco desterrarla). */
	JUNK_SUM: 16,

	/** SUBASTA DE CARTAS: cuántas cartas de descarte tiene (suma <= JUNK_SUM, sin contar las de auctionKeep). */
	auctionJunk: function() {
		var keep = this.auctionKeep(), n = 0;
		for (var i = 0; i < this.hand.length; i++) {
			var r = this.hand[i].ranks;
			if (keep.indexOf(this.hand[i]) < 0 && r[0] + r[1] + r[2] + r[3] <= this.JUNK_SUM) n++;
		}
		return n;
	},

	/**
	 * SUBASTA DE CARTAS: cuántas quiere ofrecer antes del azar. Si quiere empezar (`base` > 0) ofrece al menos `base` y, si tiene más
	 * cartas de descarte, todas ellas (dentro de AUCTION_CARDS). BALANCED: base 1 si su mano sirve para abrir, si no 0.
	 */
	auctionCardsWanted: function() { var b = this.auctionStrength() >= 0.5 ? 1 : 0; return b ? Math.max(b, this.auctionJunk()) : 0; },

	/** SUBASTA DE CARTAS: cartas que no ofrece nunca (las de su plan de apertura; ninguna por defecto). */
	auctionKeep: function() { return []; },

	/**
	 * SUBASTA DE CARTAS (AUCTION_MODE "cartas"): índices de su mano que ofrece en secreto por empezar. Cuántas: auctionCardsWanted con
	 * un poco de azar (±1 con probabilidad 0,2 cada lado) dentro de AUCTION_CARDS y del máximo. Cuáles: las de menor valor para ella
	 * (menor suma de valores; a igualdad, menor coste), sin tocar las de auctionKeep.
	 * @param {int} maxCards máximo de cartas (Engine.auctionMaxCards)
	 * @return {int[]} índices de la mano, de la mejor a la peor de las ofrecidas (en ese orden vuelven con ¡RETORNO!)
	 */
	auctionOffer: function(maxCards) {
		var hand = this.hand, keep = this.auctionKeep(), r = this.AUCTION_CARDS, extra = this.auctionExtra();
		var libres = [];
		for (var i = 0; i < hand.length; i++) if (keep.indexOf(hand[i]) < 0) libres.push(i);
		var hi = Math.max(0, Math.min(r[1] + extra, maxCards, libres.length, hand.length - 1)), lo = Math.min(r[0], hi);   // siempre le queda 1
		var n = this.auctionCardsWanted() + extra, x = this.random();
		if (x < 0.2) n--; else if (x >= 0.8) n++;
		n = Math.max(lo, Math.min(hi, n));
		var suma = function(c) { return c.ranks[0] + c.ranks[1] + c.ranks[2] + c.ranks[3]; };
		libres.sort(function(a, b) { return (suma(hand[a]) - suma(hand[b])) || ((hand[a].mana || 0) - (hand[b].mana || 0)) || (a - b); });
		return libres.slice(0, n).reverse();
	}
};

/**
 * Random AI.
 * Chooses random moves, but never plays a card it cannot pay (or that would leave
 * it without mana): if it cannot pay any card it sacrifices random cards.
 * @param {array} hand the hand of cards
 * @param {array} board the board
 * @param {array} elements the element board
 */
function RandomAI(hand, board, elements) {
	AI.call(this, hand, board, elements);
}

RandomAI.prototype = Object.create(AI.prototype);
RandomAI.prototype.constructor = RandomAI;
RandomAI.prototype.AUCTION_RANGE = [0, 6];   // subasta de inicio: a ciegas
RandomAI.prototype.AUCTION_CARDS = [0, 6];
RandomAI.prototype.auctionCardsWanted = function() { return Math.floor(this.random() * 7); };
RandomAI.prototype.auctionStrength = function() { return this.random(); };   // no mira la mano
RandomAI.prototype.choose = function() {
	var mana = this.info.thisMana;
	var spaces = this.emptySpaces();
	var shuffled = this.hand.slice();
	for (var i = shuffled.length - 1; i > 0; i--) {
		var j = Math.floor(this.random() * (i + 1));
		var tmp = shuffled[i];
		shuffled[i] = shuffled[j];
		shuffled[j] = tmp;
	}

	// a random card that can be paid
	var pick;
	for (var k = 0; k < shuffled.length; k++) {
		if (mana - shuffled[k].mana >= 1) {
			pick = shuffled[k];
			break;
		}
	}

	// none: take the cheapest and sacrifice random cards until it can be paid
	var sacrificed = [];
	if (pick === undefined) {
		pick = shuffled[0];
		for (var m = 1; m < shuffled.length; m++) {
			if (shuffled[m].mana < pick.mana)
				pick = shuffled[m];
		}
		var others = shuffled.filter(function(c) { return c !== pick; });
		var available = mana;
		while (available - pick.mana < 1 && others.length > 0) {
			var c = others.pop();
			sacrificed.push(c);
			available += this.sacMana(c);
		}
		if (available - pick.mana < 1) {
			this.resign();
			return;
		}
	}

	this.banish = sacrificed;
	this.nextCard = pick;
	this.nextPosition = spaces[Math.floor(this.random() * spaces.length)];
};

/**
 * Offensive AI.
 * Looks for the lines and captures that score the most points, even if its cards
 * are left exposed.
 * @param {array} hand the hand of cards
 * @param {array} board the board
 * @param {array} elements the element board
 */
function OffensiveAI(hand, board, elements) {
	AI.call(this, hand, board, elements);
}

OffensiveAI.prototype = Object.create(AI.prototype);
OffensiveAI.prototype.constructor = OffensiveAI;
OffensiveAI.prototype.AUCTION_RANGE = [1, 5];   // subasta de inicio: quiere empezar
OffensiveAI.prototype.AUCTION_CARDS = [0, 4];
OffensiveAI.prototype.auctionCardsWanted = function() { return Math.max(this.auctionStrength() >= 0.5 ? 2 : 1, this.auctionJunk()); };
OffensiveAI.prototype.weights = {
	points: 10, capture: 3.4, potMe: 3.8, threat: 3.0, exposure: 0.03, power: 0.03,
	spend: 0.6, gain: 0.6, keep: 3.0, keepPower: 0.1, keepCost: 0.5, stress: 1.4, exhume: 0.3, foeGain: 0.5, retorno: 3, retornoPot: 1
};

/**
 * Defensive AI.
 * Gives priority to not leaving lines to the opponent and to protecting its cards.
 * @param {array} hand the hand of cards
 * @param {array} board the board
 * @param {array} elements the element board
 */
function DefensiveAI(hand, board, elements) {
	AI.call(this, hand, board, elements);
}

DefensiveAI.prototype = Object.create(AI.prototype);
DefensiveAI.prototype.constructor = DefensiveAI;
DefensiveAI.prototype.AUCTION_RANGE = [0, 2];   // subasta de inicio: guarda su maná
DefensiveAI.prototype.auctionCardsWanted = function() { return 0; };   // subasta de cartas: prefiere responder (0-1 con el azar)
DefensiveAI.prototype.weights = {
	points: 10, capture: 1.6, potMe: 1.6, threat: 9.0, exposure: 0.16, power: 0.03,
	spend: 0.6, gain: 0.6, keep: 3.0, keepPower: 0.1, keepCost: 0.5, stress: 1.4, exhume: 0.3, foeGain: 0.5, retorno: 3, retornoPot: 1
};

/**
 * Balanced AI.
 * Weighs points, captures, threats and exposure, and adapts to the game: it
 * attacks more when it is behind, defends more when it is ahead or when the
 * opponent is close to winning.
 * @param {array} hand the hand of cards
 * @param {array} board the board
 * @param {array} elements the element board
 */
function BalancedAI(hand, board, elements) {
	AI.call(this, hand, board, elements);
}

BalancedAI.prototype = Object.create(AI.prototype);
BalancedAI.prototype.constructor = BalancedAI;
BalancedAI.prototype.weights = {
	points: 10, capture: 2.4, potMe: 2.6, threat: 5.5, exposure: 0.07, power: 0.03,
	spend: 0.6, gain: 0.8, keep: 3.0, keepPower: 0.1, keepCost: 0.5, stress: 1.4, exhume: 0.3, foeGain: 0.5, retorno: 3, retornoPot: 1,
	// victorias alternativas (VICTORIA_NEXOS / VICTORIA_TRIADA; sin efecto con las reglas apagadas)
	nexo: 1, nexo3: 12, triada: 2, nexoBlock: 15, nexoDef: 450, triadaDef: 450
};
BalancedAI.prototype.currentWeights = function() {
	return balancedWeights(this);
};

/** Pesos de BalancedAI adaptados a la partida (también los usa StrategistAI). */
function balancedWeights(ai) {
	var self = ai;
	var base = self.weights;
	var diff = self.info.thisScore - self.info.thatScore;
	var attack = 1, defend = 1;
	if (diff <= -4) {  // behind: take more risks
		attack = 1.3;
		defend = 0.85;
	} else if (diff >= 4) {  // ahead: protect the lead
		attack = 0.9;
		defend = 1.25;
	}
	// the opponent is close to winning: do not leave lines
	if (self.info.thatScore >= Game.CARDS_TO_WIN - 6)
		defend *= 1.4;
	var w = {};
	for (var key in base)
		w[key] = base[key];
	w.capture *= attack;
	w.potMe *= attack;
	w.threat *= defend;
	w.exposure *= defend;
	return w;
}

/**
 * IA ESTRATEGA (27-nov-2026, pedido del usuario): BalancedAI con un plan para las primeras jugadas, sacado de simulaciones.
 * - Si inicia: turno 1 = ANCLA en una casilla Nexo (esquina): la carta y la esquina cuyos dos lados EXPUESTOS sean los más fuertes
 *   (10·fuerte + débil, valores efectivos de la casilla; los lados malos quedan contra el borde). Turno 2 = en la casilla del lado
 *   más débil del ancla, la carta que más daño haga, luego más capture, luego con el lado expuesto más fuerte (cubre el ancla y forma
 *   media línea). Si esa casilla está ocupada, BalancedAI.
 * - Si responde (su primera carta): si la apertura rival es un ancla (esquina con un lado expuesto 3 o más por encima del otro) va a la
 *   esquina opuesta; si no, a la mejor esquina del mismo borde. Nunca al medio de un borde ni a la tercera casilla de la línea del ancla.
 * - Después, BalancedAI normal. Siempre respeta las casillas prohibidas (turnModifiers().forbidden) y el maná (sacrificePlan).
 */
function StrategistAI(hand, board, elements) {
	AI.call(this, hand, board, elements);
	/** Plan del ancla: {cell, card, weakCell, step} (null fuera de la apertura). */
	this.plan = null;
	/** Para las pruebas y el explorador: qué hizo en sus dos primeras jugadas ("ancla", "cubre", "esquina-opuesta", "esquina-borde"...). */
	this.log = [];
}

StrategistAI.prototype = Object.create(BalancedAI.prototype);
StrategistAI.prototype.constructor = StrategistAI;
StrategistAI.prototype.AUCTION_RANGE = [1, 4];   // subasta: le interesa empezar (el ancla rinde más como inicio)
StrategistAI.prototype.AUCTION_CARDS = [0, 3];
/** Lado expuesto mínimo (el fuerte) de la carta del ancla y valor mínimo de la carta que cubre, para ofrecer 2 en la subasta de cartas. */
StrategistAI.prototype.ANCHOR_STRONG = 9;
StrategistAI.prototype.COVER_MIN = 5;

/**
 * SUBASTA DE CARTAS: [carta del ancla, carta que cubre] si su mano permite el Ancla (una carta con un lado expuesto >= ANCHOR_STRONG en
 * alguna esquina y otra con todos sus lados >= COVER_MIN para cubrir el lado débil), o null. Mira los elementos de las esquinas.
 */
StrategistAI.prototype.anchorPair = function() {
	var corners = this.corners(), best = null;
	for (var k = 0; k < corners.length; k++) {
		var cr = corners[k];
		for (var i = 0; i < this.hand.length; i++) {
			var card = this.hand[i], a = this.sideValue(card, cr.pos, cr.sides[0]), b = this.sideValue(card, cr.pos, cr.sides[1]);
			var v = 10 * Math.max(a, b) + Math.min(a, b);
			if (Math.max(a, b) >= this.ANCHOR_STRONG && (best === null || v > best.v)) best = {v: v, card: card};
		}
	}
	if (best === null) return null;
	var cover = null, cv = -1;
	for (var j = 0; j < this.hand.length; j++) {
		var c = this.hand[j], m = Math.min.apply(null, c.ranks);
		if (c !== best.card && m >= this.COVER_MIN && m > cv) { cover = c; cv = m; }
	}
	return cover ? [best.card, cover] : null;
};
/** Con ¡PRIMER GOLPE! activo empezar vale más: ofrece una carta más (y su tope sube de 3 a 4). Decisión del usuario, 15-dic-2026. */
StrategistAI.prototype.auctionExtra = function() { return Engine.rule(Game, "FIRST_PLAYER_LINE_BONUS_DAMAGE") > 0 ? 1 : 0; };
StrategistAI.prototype.auctionKeep = function() { return this.anchorPair() || []; };
/**
 * Con mano de Ancla: 2; sin ella: 1 si su mano sirve para abrir, si no 0 (±1 al azar, tope 3). No ofrece sus cartas de descarte de más:
 * medido el 27-nov-2026, ofreciéndolas (hasta 5) ganaba el 46,7 % iniciando y el 55,2 % respondiendo (pagaba demasiado por empezar).
 */
StrategistAI.prototype.auctionCardsWanted = function() {
	return this.anchorPair() ? 2 : (this.auctionStrength() >= 0.5 ? 1 : 0);
};
/** Diferencia mínima entre los lados expuestos de una esquina para considerarla un ancla. */
StrategistAI.prototype.ANCHOR_GAP = 3;

/** Las esquinas del tablero con sus dos lados expuestos (0 arriba, 1 derecha, 2 abajo, 3 izquierda) y la esquina opuesta. */
StrategistAI.prototype.corners = function() {
	var N = Game.BOARD_SIZE, last = N * N - 1;
	return [
		{pos: 0, sides: [1, 2], opposite: last}, {pos: N - 1, sides: [3, 2], opposite: N * (N - 1)},
		{pos: N * (N - 1), sides: [0, 1], opposite: N - 1}, {pos: last, sides: [0, 3], opposite: 0}
	];
};

/** Casilla vecina de `pos` por el lado `side` (undefined fuera del tablero). */
StrategistAI.prototype.neighbor = function(pos, side) {
	var N = Game.BOARD_SIZE, r = Math.floor(pos / N), c = pos % N;
	if (side === 0) return r > 0 ? pos - N : undefined;
	if (side === 1) return c < N - 1 ? pos + 1 : undefined;
	if (side === 2) return r < N - 1 ? pos + N : undefined;
	return c > 0 ? pos - 1 : undefined;
};

/** Valor efectivo de un lado de una carta en una casilla (±1 por el elemento de la casilla, como el motor). */
StrategistAI.prototype.sideValue = function(card, pos, side) {
	var r = aiLadoImpreso(card, side) + (card.firstBonus || 0);
	var el = this.elements ? this.elements[pos] : Game.Element.NEUTRAL;
	if (el !== undefined && el != Game.Element.NEUTRAL)
		r += (card.element == el) ? 1 : -1;
	return r;
};

/** Casillas del medio de un borde (ni esquina ni centro). */
StrategistAI.prototype.isEdgeMiddle = function(pos) {
	var N = Game.BOARD_SIZE, r = Math.floor(pos / N), c = pos % N;
	var edgeR = (r === 0 || r === N - 1), edgeC = (c === 0 || c === N - 1);
	return (edgeR || edgeC) && !(edgeR && edgeC);
};

/** Pone la jugada (carta, casilla, plan de maná) como hace chooseByValue. */
StrategistAI.prototype.setMove = function(card, pos, plan) {
	var order = this.hand.slice();
	this.banish = plan.cards.slice().sort(function(a, b) { return order.indexOf(a) - order.indexOf(b); });
	this.exhume = plan.exhume.slice();
	this.nextCard = card;
	this.nextPosition = pos;
};

/** Solo estas casillas para chooseByValue (null = todas). */
StrategistAI.prototype.emptySpaces = function() {
	var s = AI.prototype.emptySpaces.call(this), only = this._only;
	return only ? s.filter(function(p) { return only.indexOf(p) >= 0; }) : s;
};

StrategistAI.prototype.choose = function() {
	var me = this.hand.length ? this.hand[0].owner : undefined, mine = 0, total = 0, foe = [];
	for (var i = 0; i < Game.BOARD_CELLS; i++) {
		var c = this.board[i];
		if (c === undefined) continue;
		total++;
		if (c.owner === me) mine++; else foe.push(i);
	}
	var fresh = this.info.thisScore === 0 && this.info.thatScore === 0;
	if (fresh && total === 0) {
		this.plan = null;
		if (this.openAnchor()) return;
	} else if (this.plan && this.plan.step === 1) {
		var p = this.plan;
		this.plan = null;
		if (fresh && mine === 1 && this.board[p.cell] === p.card && this.coverWeak(p)) return;
	} else if (fresh && mine === 0 && total === 1 && this.respond(foe[0])) {
		return;
	}
	this.chooseByValue();
};

/** Turno 1 de quien inicia: el ancla. */
StrategistAI.prototype.openAnchor = function() {
	var spaces = AI.prototype.emptySpaces.call(this), corners = this.corners(), best = null;
	for (var k = 0; k < corners.length; k++) {
		var cr = corners[k];
		if (spaces.indexOf(cr.pos) < 0) continue;
		for (var i = 0; i < this.hand.length; i++) {
			var card = this.hand[i], plan = this.sacrificePlan(card, 0);
			if (plan === null) continue;
			var a = this.sideValue(card, cr.pos, cr.sides[0]), b = this.sideValue(card, cr.pos, cr.sides[1]);
			var v = 10 * Math.max(a, b) + Math.min(a, b) - 0.01 * plan.penalty + this.random() * 0.001;
			if (best === null || v > best.v)
				best = {v: v, card: card, corner: cr, plan: plan, weakSide: a < b ? cr.sides[0] : cr.sides[1]};
		}
	}
	if (best === null) return false;
	this.setMove(best.card, best.corner.pos, best.plan);
	this.plan = {cell: best.corner.pos, card: best.card, weakCell: this.neighbor(best.corner.pos, best.weakSide), step: 1};
	this.log.push("ancla");
	return true;
};

/** Turno 2 de quien inicia: cubre el lado débil del ancla. */
StrategistAI.prototype.coverWeak = function(p) {
	var pos = p.weakCell;
	if (pos === undefined || AI.prototype.emptySpaces.call(this).indexOf(pos) < 0) return false;
	var best = null;
	for (var i = 0; i < this.hand.length; i++) {
		var card = this.hand[i], plan = this.sacrificePlan(card, 0);
		if (plan === null) continue;
		var f = this.features(card, pos), expuesto = 10;
		for (var s = 0; s < 4; s++) {
			var nb = this.neighbor(pos, s);
			if (nb !== undefined && this.board[nb] === undefined) expuesto = Math.min(expuesto, this.sideValue(card, pos, s));
		}
		var v = f.points * 10000 + f.captured * 100 + expuesto - 0.01 * plan.penalty + this.random() * 0.001;
		if (f.loseNow) v -= 1e6;
		if (best === null || v > best.v) best = {v: v, card: card, plan: plan};
	}
	if (best === null) return false;
	this.setMove(best.card, pos, best.plan);
	this.log.push("cubre");
	return true;
};

/** Primera carta de quien responde, según la apertura del rival (en la casilla `foePos`). */
StrategistAI.prototype.respond = function(foePos) {
	var corners = this.corners(), cr = null, targets, tipo;
	for (var k = 0; k < corners.length; k++) if (corners[k].pos === foePos) cr = corners[k];
	if (cr) {
		var card = this.board[foePos], a = this.sideValue(card, foePos, cr.sides[0]), b = this.sideValue(card, foePos, cr.sides[1]);
		if (Math.abs(a - b) >= this.ANCHOR_GAP) {
			targets = [cr.opposite]; tipo = "esquina-opuesta";
		} else {
			var N = Game.BOARD_SIZE, r = Math.floor(foePos / N), c = foePos % N;
			targets = corners.filter(function(o) { return o.pos !== foePos && o.pos !== cr.opposite &&
				(Math.floor(o.pos / N) === r || o.pos % N === c); }).map(function(o) { return o.pos; });
			tipo = "esquina-borde";
		}
	} else {
		targets = [];
		for (var i = 0; i < Game.BOARD_CELLS; i++) if (!this.isEdgeMiddle(i)) targets.push(i);
		tipo = "sin-borde";
	}
	// solo si alguna de esas casillas se puede usar con alguna carta pagable; si no, BalancedAI
	var libres = AI.prototype.emptySpaces.call(this).filter(function(p) { return targets.indexOf(p) >= 0; });
	if (!libres.length) return false;
	var pagable = false;
	for (var h = 0; h < this.hand.length && !pagable; h++) pagable = this.sacrificePlan(this.hand[h], 0) !== null;
	if (!pagable) return false;
	this._only = libres;
	try { this.chooseByValue(); } finally { this._only = null; }
	if (this.nextCard === undefined) return false;
	this.log.push(tipo);
	return true;
};

/**
 * IA MONTECARLO (27-nov-2026). Toma las K mejores jugadas según BalancedAI y juega R simulaciones (rollouts) de cada una
 * sobre una copia del estado: BalancedAI contra BalancedAI durante DEPTH jugadas (o hasta el final). Elige la de mejor media.
 * Sin trampas: en cada simulación baraja su propio mazo y reparte de nuevo la mano y el mazo del rival (no los conoce), y
 * cambia la semilla del azar de la copia. Necesita `opts.state` en update() (main.js y test/partida_ia.js lo pasan);
 * sin él juega como BalancedAI. `log`: las primeras LOG_MOVES jugadas (candidatas, medias, elegida, ms).
 */
function MonteCarloAI(hand, board, elements) {
	AI.call(this, hand, board, elements);
	this.log = [];
}

MonteCarloAI.prototype = Object.create(BalancedAI.prototype);
MonteCarloAI.prototype.constructor = MonteCarloAI;
MonteCarloAI.prototype.K = 8;
MonteCarloAI.prototype.R = 20;
MonteCarloAI.prototype.DEPTH = 8;
MonteCarloAI.prototype.LOG_MOVES = 4;

/** Copia profunda del estado que conserva las referencias compartidas (la misma carta en mano y tablero) y no copia `rules`. */
MonteCarloAI.cloneState = function(state) {
	var seen = new Map();
	var copy = function(o) {
		if (o === null || typeof o !== "object") return o;
		if (seen.has(o)) return seen.get(o);
		var r;
		if (Array.isArray(o)) {
			r = new Array(o.length); seen.set(o, r);
			for (var i = 0; i < o.length; i++) r[i] = copy(o[i]);
			return r;
		}
		var proto = Object.getPrototypeOf(o);
		// objetos que no son planos (imágenes...) ni cartas: compartidos. «Plano» = su prototipo es el Object.prototype de cualquier
		// contexto (en las pruebas el motor puede vivir en otro contexto de vm)
		if (proto !== null && Object.getPrototypeOf(proto) !== null && !("ranks" in o)) return o;
		r = {}; seen.set(o, r);
		for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) {
			var v = o[k];
			if (typeof v === "function") continue;
			r[k] = copy(v);
		}
		return r;
	};
	var rules = state.rules, history = state.history;
	seen.set(rules, rules);
	seen.set(history, history.slice());
	return copy(state);
};

MonteCarloAI.prototype.choose = function() {
	var state = this.info.state;
	if (!state || Engine.isOver(state)) { this.chooseByValue(); return; }
	var t0 = Date.now(), spaces = this.emptySpaces(), W = this.currentWeights(), cands = [];
	for (var i = 0; i < this.hand.length; i++) {
		var card = this.hand[i], plan = this.sacrificePlan(card, 0);
		if (plan === null) continue;
		for (var s = 0; s < spaces.length; s++) {
			var f = this.features(card, spaces[s]);
			var v = this.moveValue(f) - plan.penalty - (W.spend * this.payCost(card));
			if (plan.remaining === 0 && this.info.pile === 0 && !f.winNow) v -= 800;
			cands.push({prior: v + this.random() * 0.01, card: card, position: spaces[s], plan: plan, winNow: f.winNow});
		}
	}
	if (!cands.length) { this.chooseByValue(); return; }
	cands.sort(function(a, b) { return b.prior - a.prior; });
	cands = cands.slice(0, this.K);
	var best = cands[0];
	if (cands.length > 1 && !best.winNow) {
		for (var c = 0; c < cands.length; c++) {
			var sum = 0;
			for (var r = 0; r < this.R; r++) sum += this.rollout(state, cands[c]);
			cands[c].mean = sum / this.R;
			if (cands[c].mean > best.mean || best.mean === undefined) best = cands[c];
		}
	}
	var order = this.hand.slice();
	this.banish = best.plan.cards.slice().sort(function(a, b) { return order.indexOf(a) - order.indexOf(b); });
	this.exhume = best.plan.exhume.slice();
	this.nextCard = best.card;
	this.nextPosition = best.position;
	if (this.log.length < this.LOG_MOVES)
		this.log.push({jugada: state.history.filter(function(h) { return h.type === "play"; }).length + 1, ms: Date.now() - t0,
			candidatas: cands.map(function(k) { return {carta: k.card.ranks.slice(), casilla: k.position + 1, previo: Math.round(k.prior * 100) / 100, media: k.mean}; }),
			elegida: {carta: best.card.ranks.slice(), casilla: best.position + 1}});
};

/** Una simulación de la jugada `cand`: devuelve 1 (gana), 0 (pierde) o un valor intermedio según la vida al cortar. */
MonteCarloAI.prototype.rollout = function(state, cand) {
	var s = MonteCarloAI.cloneState(state), me = s.turn, mine = Engine.side(s, me), foe = Engine.side(s, !me), self = this;
	s.rngState = (this.random() * 4294967296) >>> 0;
	// determinización: mi mazo barajado; mano + mazo del rival repartidos de nuevo
	mine.deck = Engine.shuffle(s, mine.deck);
	var pool = Engine.shuffle(s, foe.hand.concat(foe.deck)), nh = foe.hand.length;
	foe.hand = pool.slice(0, nh); foe.deck = pool.slice(nh);
	var byUid = function(list, uid) { for (var i = 0; i < list.length; i++) if (list[i].uid === uid) return i; return -1; };
	for (var e = 0; e < cand.plan.exhume.length; e++) {
		var gi = byUid(mine.graveyard, cand.plan.exhume[e].uid);
		if (gi >= 0) Engine.apply(s, {type: "exhume", index: gi});
	}
	for (var b = 0; b < cand.plan.cards.length; b++) {
		var hi = byUid(mine.hand, cand.plan.cards[b].uid);
		if (hi >= 0) Engine.apply(s, {type: "sacrifice", index: hi});
	}
	var pi = byUid(mine.hand, cand.card.uid);
	if (pi < 0 || Engine.isOver(s)) return Engine.isOver(s) ? this.score(s, me) : 0;
	Engine.playTurn(s, pi, cand.position);
	var ais = {}, rnd = function() { return self.random(); };
	ais[Engine.PLAYER] = new BalancedAI(s.player.hand, s.board, s.elements);
	ais[Engine.OPPONENT] = new BalancedAI(s.opponent.hand, s.board, s.elements);
	ais[Engine.PLAYER].random = ais[Engine.OPPONENT].random = rnd;
	for (var n = 0; n < this.DEPTH && !Engine.isOver(s); n++) {
		var who = s.turn, side = Engine.side(s, who), a = ais[who];
		// las manos son arrays nuevos tras la copia y la determinización: la IA mira siempre la mano actual
		a.hand = side.hand; a.board = s.board; a.elements = s.elements;
		a.update(Game.CARDS_TO_WIN - Engine.life(s, !who), Game.CARDS_TO_WIN - Engine.life(s, who), side.mana, Engine.side(s, !who).mana, side.deck.length,
			{graveyard: side.graveyard, exhumes: s.exhumes, mods: Engine.turnModifiers(s, who), thisLife: Engine.life(s, who), thatLife: Engine.life(s, !who)});
		for (var x = 0; x < a.exhume.length; x++) { var gx = side.graveyard.indexOf(a.exhume[x]); if (gx >= 0 && !Engine.isOver(s)) Engine.apply(s, {type: "exhume", index: gx}); }
		for (var y = 0; y < a.banish.length; y++) { var hy = side.hand.indexOf(a.banish[y]); if (hy >= 0 && !Engine.isOver(s)) Engine.apply(s, {type: "sacrifice", index: hy}); }
		if (Engine.isOver(s) || a.nextCard === undefined) break;
		Engine.playTurn(s, side.hand.indexOf(a.nextCard), a.nextPosition);
	}
	return this.score(s, me);
};

/** Valor del final de una simulación para `me`: partida terminada 1/0,5/0; si no, según la diferencia de vida (0,5 = igualados). */
MonteCarloAI.prototype.score = function(s, me) {
	if (Engine.isOver(s)) { var w = Engine.winner(s); return w === 0 ? 0.5 : ((w > 0) === (me === Engine.PLAYER) ? 1 : 0); }
	return 0.5 + 0.5 * Math.tanh((Engine.life(s, me) - Engine.life(s, !me)) / 4);
};

/** Estilos de IA por nombre (los usan main.js, las simulaciones y el menú). */
var AI_STYLES = {RANDOM: RandomAI, OFFENSIVE: OffensiveAI, DEFENSIVE: DefensiveAI, BALANCED: BalancedAI, STRATEGIST: StrategistAI, MONTECARLO: MonteCarloAI};

/** Crea la IA de un estilo (BALANCED si no existe). */
function createAI(style, hand, board, elements) {
	var K = AI_STYLES[style] || BalancedAI;
	return new K(hand, board, elements);
}


