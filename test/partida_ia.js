// Una partida completa IA contra IA sobre el MOTOR PURO. Código compartido por simular_inicio.js, equilibrio.js y bonos.js
// (así la lógica de la partida está en un solo sitio). No contiene reglas: solo el bucle IA -> Engine.apply / Engine.playTurn.
//
// Acciones de maná de la IA (bono EXHUMAR, ver js/motor/ai.js): antes de colocar, la IA puede pedir exhumar cartas de su cementerio
// (`ai.exhume`) y sacrificar de la mano (`ai.banish`). La OFRENDA se eliminó el 27-nov-2026.
//
// Tiempos opcionales (`opts.tiempos = []`): una entrada {azul, ms, cortada} por decisión de la IA; solo mide.
// Registro opcional (`opts.registro = true`): `s.reg` con el maná y las veces de cada bono por jugador, las acciones de maná,
// las jugadas grandes y la serie por turno (vida y maná de ambos). Sirve a test/bonos.js; solo observa (no cambia el azar).
/** Crea la IA de un estilo: BALANCED, OFFENSIVE, DEFENSIVE, RANDOM o STRATEGIST (por defecto BALANCED; la fábrica es createAI de js/motor/ai.js). */
function nuevaIA(t, estilo, hand, board, elements) {
	return t.createAI(estilo, hand, board, elements);
}

/** Bonos de la jugada (los recibe quien coloca) y de recursos, en el orden de la especificación. */
const BONOS_JUGADA = ['PLUS', 'SUPER', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'NEXO', 'COMBO', 'TRIADA', 'VINCULO', 'ASEDIO', 'RACHA'];
const BONOS_RECURSO = ['FURIA', 'EXHUMAR', 'TEMPLANZA', 'UMBRAL'];
const TODOS_BONOS = BONOS_JUGADA.concat(BONOS_RECURSO);

/** Registro vacío de una partida. Los pares [azul, rojo] se indexan con 0 = azul (Engine.PLAYER), 1 = rojo. */
function nuevoRegistro() {
	const par = () => [0, 0], bonos = {};
	for (const b of TODOS_BONOS) bonos[b] = {veces: par(), mana: par()};
	return {bonos, jugadas: par(), turnosIniciados: par(), sacrificios: par(), sacrificioMana: par(), exhumaciones: par(),
		multiplicadores: {}, maxExhumacionesEnTurno: par(), invalidas: 0, turnosConAccionDeMana: par(), jugadasGrandes: [], maxJugada: 0, serie: [], mazoVacio: [null, null]};
}

/**
 * Juega hasta el final la partida `s` (estado de Engine.createGame): la IA `azul` mueve al jugador azul y la IA
 * `rojo` al rojo. La IA usa el azar del motor (desempates): misma semilla = misma partida.
 * Devuelve el estado final con `combosMana` (maná ganado por los bonos de la jugada en la partida) y, con
 * `opts.registro`, `reg` (ver arriba).
 */
function jugarPartida(t, s, azul, rojo, opts) {
	const Engine = t.Engine, Game = t.Game;
	opts = opts || {};
	// azar PROPIO de las IA (derivado de la semilla): no consume el del motor, así la repetición por semilla (Engine.replay, que no llama
	// a la IA) reproduce también el azar del motor durante la partida
	const azarIA = {rngState: (s.seed ^ 0x5bd1e995) | 0};
	const rnd = () => Engine.random(azarIA);
	const ai = {};
	ai[Engine.PLAYER] = nuevaIA(t, azul, s.player.hand, s.board, s.elements);
	ai[Engine.OPPONENT] = nuevaIA(t, rojo, s.opponent.hand, s.board, s.elements);
	ai[Engine.PLAYER].random = ai[Engine.OPPONENT].random = rnd;
	const reg = opts.registro ? nuevoRegistro() : null;
	const idx = o => (o === Engine.PLAYER ? 0 : 1);
	let combos = 0;
	/** Anota los eventos de una acción en el registro (solo observa). */
	const anota = evs => {
		for (const e of evs) {
			if (e.type === 'bonus') {
				const b = reg.bonos[e.tipo]; if (!b) continue;
				b.veces[idx(e.jugador)]++; b.mana[idx(e.jugador)] += e.cantidad;
			} else if (e.type === 'sacrifice' && e.from === 'hand') {
				reg.sacrificios[idx(e.owner)]++; reg.sacrificioMana[idx(e.owner)] += e.mana;
			} else if (e.type === 'multiplicador') {   // RESILIENCIA / ULTRA: el maná de más es de la jugada, no de cada tipo
				const m = reg.multiplicadores, j = idx(e.jugador);
				for (const k of e.tipos) { m[k] = m[k] || {veces: [0, 0]}; m[k].veces[j]++; }
				m.extraTotal = m.extraTotal || [0, 0]; m.extraTotal[j] += e.extra;
			} else if (e.type === 'turn') reg.turnosIniciados[idx(e.owner)]++;
		}
	};
	const invalida = r => r.events.length > 0 && r.events[r.events.length - 1].type === 'invalid';
	const exhuma = (a, side) => {
		let n = 0;
		for (const c of a.exhume) {
			const i = side.graveyard.indexOf(c);
			if (i < 0 || Engine.isOver(s)) continue;
			const r = Engine.apply(s, {type: 'exhume', index: i});
			if (invalida(r)) { if (reg) reg.invalidas++; continue; }
			if (reg) { anota(r.events); reg.exhumaciones[idx(s.turn)]++; }
			n++;
		}
		return n;
	};
	// SUBASTA DE INICIO (START_AUCTION): cada IA ofrece en secreto (cartas: ai.auctionOffer; maná: ai.auctionBid); el motor decide quién empieza
	if (s.phase === 'auction') {
		const cartas = Engine.auctionMode(s.rules) === 'cartas', max = cartas ? Engine.auctionMaxCards(s.rules) : Engine.auctionMaxBid(s.rules);
		const oferta = a => cartas ? a.auctionOffer(max) : a.auctionBid(max);
		const r = Engine.apply(s, {type: 'auction', player: oferta(ai[Engine.PLAYER]), opponent: oferta(ai[Engine.OPPONENT])});
		if (invalida(r)) throw new Error('subasta inválida: ' + JSON.stringify(r.events[r.events.length - 1]));
		if (reg) reg.subasta = s.auction;
	}
	for (let n = 0; !Engine.isOver(s) && n < 1000; n++) {
		const me = s.turn, side = Engine.side(s, me), other = Engine.side(s, !me);
		const a = ai[me];
		const actualiza = () => a.update(Game.CARDS_TO_WIN - Engine.life(s, !me), Game.CARDS_TO_WIN - Engine.life(s, me), side.mana, other.mana, side.deck.length,
			{graveyard: side.graveyard, exhumes: s.exhumes, cardBonus: Engine.firstCardBonus(s, me), mods: Engine.turnModifiers(s, me), thisLife: Engine.life(s, me), thatLife: Engine.life(s, !me), state: s});
		const tIni = opts.tiempos ? Date.now() : 0;
		actualiza();
		if (opts.tiempos) opts.tiempos.push({azul: me === Engine.PLAYER, ms: Date.now() - tIni, cortada: !!a.cortada});   // tiempo de cada decisión (no cambia el resultado)
		let accionesTurno = 0, exhumadasTurno = 0;
		const k = exhuma(a, side); exhumadasTurno += k; accionesTurno += k;
		for (const c of a.banish) {
			const i = side.hand.indexOf(c);
			if (i >= 0) { const r = Engine.apply(s, {type: 'sacrifice', index: i}); accionesTurno++; if (reg) anota(r.events); }
		}
		if (reg) {
			reg.maxExhumacionesEnTurno[idx(me)] = Math.max(reg.maxExhumacionesEnTurno[idx(me)], exhumadasTurno);
			if (accionesTurno > 0) reg.turnosConAccionDeMana[idx(me)]++;
		}
		if (Engine.isOver(s)) break;
		if (a.nextCard === undefined) break;   // no puede pagar ninguna carta (sin jugadas: el motor ya la dio por perdida)
		const ev = Engine.playTurn(s, side.hand.indexOf(a.nextCard), a.nextPosition).events;
		let jugada = 0;
		for (const e of ev) {
			if (e.type === 'combo') combos += e.combo.total;
			if (e.type === 'bonus' && e.jugador === me && BONOS_JUGADA.includes(e.tipo)) jugada += e.cantidad;
		}
		if (reg) {
			anota(ev);
			reg.jugadas[idx(me)]++;
			reg.maxJugada = Math.max(reg.maxJugada, jugada);
			if (jugada >= 6) reg.jugadasGrandes.push({ply: n + 1, owner: idx(me), mana: jugada});
			[s.player, s.opponent].forEach((d, j) => { if (reg.mazoVacio[j] === null && d.deck.length === 0) reg.mazoVacio[j] = n + 1; });
			// serie por turno (al terminar cada turno): vida y maná de azul y rojo
			reg.serie.push([Engine.life(s, Engine.PLAYER), Engine.life(s, Engine.OPPONENT), s.player.mana, s.opponent.mana]);
		}
	}
	s.combosMana = combos;
	if (reg) s.reg = reg;
	return s;
}

// ------------------------------------------------------------------ partida con mazos aleatorios (compartida con equilibrio.js, bonos.js, palancas.js)
/**
 * Partida nueva con MAZOS ALEATORIOS: los mismos que el juego (Engine.createGame con `catalog` -> Engine.randomDeck con el azar de la
 * partida: sin repetidas, maná = MAX_DECK_MANA de las reglas, distintos entre jugadores y repetibles con la semilla). `maxCartas` (opcional) = tope de cartas.
 */
function crearPartida(t, semilla, maxCartas) {
	return t.Engine.createGame({rules: t.Game, seed: semilla, catalog: t.Game.CARTAS, deckOptions: maxCartas ? {maxCards: maxCartas} : undefined});
}

module.exports = {nuevaIA, jugarPartida, crearPartida, BONOS_JUGADA, BONOS_RECURSO, TODOS_BONOS};
