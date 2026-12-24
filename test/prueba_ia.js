// Pruebas de la IA (js/motor/ai.js) con los bonos de maná: usa el mismo cálculo que el motor (Engine.preview), prefiere EXHUMAR a
// sacrificar de la mano (máx. 1 por turno) y respeta TEMPLANZA (la OFRENDA se eliminó el 27-nov-2026);
// los perfiles siguen jugando. Los bonos nuevos (TRIADA, UMBRAL...) están desactivados por defecto: sus pruebas los activan.
// Uso: node test/prueba_ia.js   (también forma parte de npm test)
const cargar = require('./motor.js');
const {jugarPartida, crearPartida} = require('./partida_ia.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) {
	const t = cargar();
	// estas pruebas cuentan con los valores anteriores al 20-nov-2026 (sacrificio x2 fijo, FURIA floor(daño/2)); la regla del rezagado se prueba aparte
	t.Game.SACRIFICE_DOUBLE_ONLY_TRAILING = false; t.Game.SOLO_PROTECTION = false; t.Game.SOLO_LOCK = false; t.Game.SACRIFICE_MANA_MULTIPLIER = 2; t.Game.FURIA_DAMAGE_PER_MANA = 2; t.Game.EXHUMAR_LIFE_COST = 0; t.Game.DOMINIO_MODE = 'attack';
		t.Game.BONUS_EXHUMAR = true; t.Game.BONUS_TEMPLANZA = true; t.Game.EXHUMAR_VALUE = null; t.Game.EXHUMAR_PER_TURN = 1; t.Game.EXHUMAR_TRIGGERS = true; t.Game.EMPTY_DECK_LOSS = false;   // EXHUMAR anterior al 23-nov-2026   // ¡BONUS! desactivado el 23-nov-2026   // desactivados el 21-nov-2026: estas pruebas cubren su código (siguen probándose encendidos)
	try { fn(t); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
const P = true;
/** Estado de prueba con la mano del azul vacía; devuelve la IA balanceada ya conectada a ese estado. */
function preparar(t, manos, cementerio) {
	const s = t.nuevo(); s.player.hand.length = 0;
	for (const r of manos) t.mano(s, P, r);
	for (const r of (cementerio || [])) { const c = t.carta(r); c.owner = c.deckOwner = c.originalOwner = P; s.player.graveyard.push(c); }
	const ai = new t.BalancedAI(s.player.hand, s.board, s.elements);
	return {s, ai};
}
const sin = (G, ...bonos) => { for (const b of bonos) G['BONUS_' + b] = false; };

// ---------- mismo cálculo que el motor ----------
prueba('IA: el maná de los bonos y el daño de sus jugadas coinciden con Engine.preview (muchos estados reales)', t => {
	const {Engine, Game} = t;
	let comparadas = 0, conBono = 0;
	for (let semilla = 1; semilla <= 12; semilla++) {
		const s = crearPartida(t, semilla);
		const ai = {}; ai[Engine.PLAYER] = new t.BalancedAI(s.player.hand, s.board, s.elements); ai[Engine.OPPONENT] = new t.BalancedAI(s.opponent.hand, s.board, s.elements);
		ai[Engine.PLAYER].random = ai[Engine.OPPONENT].random = () => Engine.random(s);
		for (let paso = 0; paso < 60 && !Engine.isOver(s); paso++) {
			const me = s.turn, side = Engine.side(s, me), a = ai[me];
			a.update(Game.CARDS_TO_WIN - Engine.life(s, !me), Game.CARDS_TO_WIN - Engine.life(s, me), side.mana, Engine.side(s, !me).mana, side.deck.length,
				{thisLife: Engine.life(s, me), thatLife: Engine.life(s, !me), mods: Engine.turnModifiers(s, me)});
			for (const c of a.banish) Engine.apply(s, {type: 'sacrifice', index: side.hand.indexOf(c)});
			if (Engine.isOver(s) || a.nextCard === undefined) break;
			// cada carta de la mano en cada casilla vacía (el estado de la IA es el de después de sacrificar)
			a.update(Game.CARDS_TO_WIN - Engine.life(s, !me), Game.CARDS_TO_WIN - Engine.life(s, me), side.mana, Engine.side(s, !me).mana, side.deck.length,
				{thisLife: Engine.life(s, me), thatLife: Engine.life(s, !me), mods: Engine.turnModifiers(s, me)});
			for (let i = 0; i < side.hand.length; i++) for (let pos = 0; pos < Game.BOARD_CELLS; pos++) {
				if (s.board[pos] !== undefined) continue;
				const pv = Engine.preview(s, i, pos), f = a.features(side.hand[i], pos);
				if (!pv.valid || pv.losesByMana) continue;
				const manaPreview = (pv.fullBoard ? 0 : pv.combo.total) + pv.furia.self;
				eq(f.manaGain, manaPreview, `maná, semilla ${semilla} paso ${paso} carta ${i} casilla ${pos}`);
				eq(f.furiaFoe, pv.furia.rival, `FURIA del rival, semilla ${semilla} paso ${paso} carta ${i} casilla ${pos}`);
				eq(f.points, pv.damage, `daño, semilla ${semilla} paso ${paso} carta ${i} casilla ${pos}`);
				comparadas++; if (manaPreview > 0) conBono++;
			}
			Engine.playTurn(s, side.hand.indexOf(a.nextCard), a.nextPosition);
		}
	}
	eq(comparadas > 5000, true, 'se compararon muchas jugadas: ' + comparadas); eq(conBono > 300, true, 'y bastantes con bono: ' + conBono);
});
prueba('IA: elige la casilla Nexo (esquina) cuando el resto da lo mismo (NEXO +1 de maná)', t => {
	sin(t.Game, 'PLUS', 'SUPER', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'COMBO', 'FURIA');
	const {s, ai} = preparar(t, [[5, 5, 5, 5]]);
	ai.weights = Object.assign({}, ai.weights, {exposure: 0, power: 0, potMe: 0, threat: 0});
	ai.update(0, 0, 20, 20, 50);
	eq([0, 3, 12, 15].includes(ai.nextPosition), true, 'casilla ' + ai.nextPosition);
	eq(ai.features(s.player.hand[0], ai.nextPosition).manaGain, 1);
});
prueba('IA: valora DOMINIO (captura con un A impreso)', t => {
	sin(t.Game, 'PLUS', 'SUPER', 'ELEMENTAL', 'HUMILLACION', 'NEXO', 'COMBO', 'FURIA');
	t.Game.BONUS_DOMINIO = true;
	const {s, ai} = preparar(t, [[10, 1, 1, 1]]);
	t.poner(s, 5, false, [1, 1, 1, 1], 'NEUTRAL', {level: 3});   // el rival, debajo de casilla 1; la carta atacante con A arriba
	ai.update(0, 0, 20, 20, 50);
	const f = ai.features(s.player.hand[0], 1);   // casilla 1 (sobre la 5): su lado de abajo vale 1 y empata: no captura
	// en la casilla 9 (debajo de la 5) captura con el lado de arriba (A)
	const g = ai.features(s.player.hand[0], 9);
	eq(g.captured, 1); eq(g.manaGain, 1, 'DOMINIO +1'); eq(f.captured, 0);
});

prueba('IA: valora los bonos nuevos igual que el motor (simulate.manaGain = preview) y cuenta el Umbral al planear el maná', t => {
	const {Engine} = t;
	for (const k of ['PLUS', 'SUPER', 'TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'RESILIENCIA', 'ULTRA']) t.Game['BONUS_' + k] = true;
	const {s, ai} = preparar(t, [[10, 9, 8, 7], [3, 3, 3, 3]]); s.player.hand.forEach((c, i) => { c.element = i ? 'FUEGO' : 'AGUA'; c.element = Engine.ELEMENTS[c.element]; c.uid = 900 + i; });
	[[0, 2, 4], [1, 2, 4], [4, 3, 4], [5, 3, 6]].forEach((d, i) => { const c = t.poner(s, d[0], P, [4, 4, 4, 4], i % 2 ? 'FUEGO' : 'AGUA'); c.mana = d[1]; c.uid = 800 + i; });
	s.player.racha = 2; s.opponent.damage = 16;
	ai.update(0, 0, 30, 20, 20, {thisLife: Engine.life(s, P), thatLife: Engine.life(s, Engine.OPPONENT), mods: Engine.turnModifiers(s, P)});
	let n = 0;
	for (const pos of [2, 3, 7, 8, 9, 10, 11]) for (let h = 0; h < 2; h++) { const pv = Engine.preview(s, h, pos); if (pv.valid) { eq(ai.simulate(s.player.hand[h], pos).manaGain, pv.combo.total, 'casilla ' + pos); n++; } }
	eq(n >= 10, true);
	// UMBRAL: 4 de maná, una carta de coste 5 y 7 cartas de coste 1 en el cementerio (1 exhumación por turno): solo con Umbral llega a 6
	const plan = umbral => { t.Game.BONUS_UMBRAL = umbral; const r = preparar(t, [[5, 5, 5, 5]], [1, 2, 3, 4, 5, 6, 7].map(() => [1, 1, 1, 1])); r.ai.update(0, 0, 4, 20, 20, {graveyard: r.s.player.graveyard}); return r.ai; };
	let a = plan(false); eq(a.nextCard === undefined || a.exhume.length === 0, true, 'sin Umbral no le alcanza');
	a = plan(true); eq(a.exhume.length, 1, 'con Umbral exhuma una'); eq(a.nextCard !== undefined, true, 'y puede jugar'); eq(a.banish.length, 0);
});

// ---------- gestión de maná ----------
prueba('IA: sin necesidad de maná no exhuma ni sacrifica (TEMPLANZA)', t => {
	const {s, ai} = preparar(t, [[3, 3, 3, 3], [4, 4, 4, 4]], [[6, 6, 6, 6], [5, 5, 5, 5]]);
	ai.update(0, 0, 30, 30, 20, {graveyard: s.player.graveyard});
	eq(ai.exhume.length, 0); eq(ai.banish.length, 0); eq(ai.nextCard !== undefined, true);
});
prueba('IA: necesita maná y tiene cementerio: EXHUMA y no sacrifica de la mano', t => {
	// maná 6 y dos cartas de coste 5: jugar una deja 1 (sin reserva); el cementerio con 7 y 5 de maná lo remedia
	const {s, ai} = preparar(t, [[5, 5, 5, 5], [5, 5, 5, 5]], [[7, 7, 7, 7], [5, 5, 5, 5]]);
	ai.update(0, 0, 6, 20, 20, {graveyard: s.player.graveyard});
	eq(ai.banish.length, 0, 'no sacrifica de la mano');
	eq(ai.exhume.length, 1, 'exhuma una sola (límite de 1 por turno)');
	eq(ai.exhume[0].mana, 7, 'primero la de más maná');
});
prueba('IA: no puede pagar ninguna carta: exhuma UNA carta (la de más maná) y solo después sacrifica de la mano', t => {
	// maná 2, cartas de coste 6 y 6 (una se sacrifica: +12); el cementerio da 3 y 2: una exhumación no basta
	const {s, ai} = preparar(t, [[6, 6, 6, 6], [6, 6, 6, 6]], [[2, 2, 2, 2], [3, 3, 3, 3]]);
	ai.update(0, 0, 2, 20, 20, {graveyard: s.player.graveyard});
	eq(ai.exhume.length, 1, 'exhuma una sola'); eq(ai.exhume[0].mana, 3, 'la de más maná'); eq(ai.banish.length, 1, 'el cementerio no basta: sacrifica una carta');
	eq(ai.nextCard !== undefined, true); eq('offering' in ai, false, 'la Ofrenda ya no existe');
});
prueba('IA: con 2 de vida exhuma si es la única forma de pagar una carta (antes se quedaba sin jugar); si puede pagar, conserva la vida', t => {
	t.Game.EXHUMAR_LIFE_COST = 1; t.Game.EXHUMAR_PER_TURN = null;
	const exhuma = (mana, vida, cem) => {
		const {s, ai} = preparar(t, [[5, 5, 5, 5]], cem.map(m => [m, m, m, m]));
		ai.update(0, 0, mana, 20, 20, {graveyard: s.player.graveyard, thisLife: vida, thatLife: 10}); return [ai.exhume.length, ai.nextCard !== undefined].join(); };
	eq(exhuma(5, 2, [3, 4]), '1,true', 'última salida'); eq(exhuma(9, 2, [3, 4]), '0,true', 'puede pagar');
	eq(exhuma(5, 1, [3, 4]), '0,false', 'con 1 de vida, exhumar es perder');
	eq(exhuma(1, 3, [2, 3]), '2,true', 'baja de 3 a 1 si hace falta');
});
prueba('IA: si ya exhumó este turno (opts.exhumes) no vuelve a exhumar; EXHUMAR_PER_TURN mayor permite más', t => {
	const {s, ai} = preparar(t, [[6, 6, 6, 6], [6, 6, 6, 6]], [[2, 2, 2, 2], [3, 3, 3, 3]]);
	ai.update(0, 0, 2, 20, 20, {graveyard: s.player.graveyard, exhumes: 1});
	eq(ai.exhume.length, 0, 'ya exhumó');
	t.Game.EXHUMAR_PER_TURN = 2;
	ai.update(0, 0, 2, 20, 20, {graveyard: s.player.graveyard, exhumes: 0});
	eq(ai.exhume.length, 2, 'con límite 2 exhuma las dos');
	ai.update(0, 0, 2, 20, 20, {graveyard: s.player.graveyard, exhumes: 1});
	eq(ai.exhume.length, 1);
});
prueba('IA: sin cementerio ni opciones (llamada antigua de 5 argumentos) se comporta como antes: sacrifica de la mano', t => {
	const {s, ai} = preparar(t, [[3, 3, 3, 3], [3, 3, 3, 3]]);
	ai.update(0, 0, 2, 20, 50);
	eq(ai.banish.length, 1); eq(ai.exhume.length, 0); eq(ai.nextCard !== undefined, true);
});
prueba('IA: con EXHUMAR apagado no exhuma aunque tenga cementerio', t => {
	sin(t.Game, 'EXHUMAR');
	const {s, ai} = preparar(t, [[3, 3, 3, 3], [3, 3, 3, 3]], [[9, 9, 9, 9]]);
	ai.update(0, 0, 2, 20, 50, {graveyard: s.player.graveyard});
	eq(ai.exhume.length, 0); eq(ai.banish.length, 1);
});

// ---------- perfiles y partidas completas ----------
for (const perfil of ['BALANCED', 'OFFENSIVE', 'DEFENSIVE', 'RANDOM']) {
	prueba('IA ' + perfil + ': juega partidas completas con todos los bonos (con EXHUMAR) y las termina', t => {
		let terminadas = 0;
		for (let semilla = 1; semilla <= 4; semilla++) {
			const s = crearPartida(t, semilla);
			jugarPartida(t, s, perfil, 'BALANCED');
			if (t.Engine.isOver(s)) terminadas++;
		}
		eq(terminadas, 4);
	});
}
prueba('partida IA: con la misma semilla sale la misma partida (el registro solo observa)', t => {
	const juega = registro => {
		const s = crearPartida(t, 7);
		jugarPartida(t, s, 'BALANCED', 'BALANCED', {registro}); return JSON.stringify([s.player.turns, s.opponent.turns, s.player.mana, s.opponent.mana, t.Engine.winner(s), s.history.length]);
	};
	eq(juega(true), juega(false));
});
prueba('partida IA con las reglas por defecto: exhuma como máximo 1 por turno y los errores de acción no ocurren', t => {
	let exh = 0, maxEx = 0, sac = 0;
	for (let semilla = 1; semilla <= 60; semilla++) {
		const s = crearPartida(t, semilla);
		jugarPartida(t, s, 'BALANCED', 'BALANCED', {registro: true});
		exh += s.reg.exhumaciones[0] + s.reg.exhumaciones[1]; sac += s.reg.sacrificios[0] + s.reg.sacrificios[1];
		maxEx = Math.max(maxEx, s.reg.maxExhumacionesEnTurno[0], s.reg.maxExhumacionesEnTurno[1]);
		eq(s.reg.invalidas, 0, 'ninguna acción de maná rechazada por el motor (semilla ' + semilla + ')');
	}
	eq(maxEx <= 1, true, 'máx. exhumaciones en un turno: ' + maxEx); eq(exh > 0, true, 'exhumaciones: ' + exh);
});

// ---------- bonificador de quien inicia ----------
prueba('IA: usa el bonus de quien inicia (cardBonus) para capturar, igual que el motor', t => {
	t.Game.FIRST_PLAYER_CARD_BONUS = 1;   // retirado por defecto (13-nov-2026): se activa explícitamente
	sin(t.Game, 'PLUS', 'SUPER', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'NEXO', 'COMBO', 'FURIA');
	const {s, ai} = preparar(t, [[5, 1, 1, 1]]);
	s.first = P; t.poner(s, 1, false, [1, 1, 5, 1]);   // el rival arriba de la casilla 5: su lado de abajo vale 5
	ai.update(0, 0, 20, 20, 50);
	eq(ai.features(s.player.hand[0], 5).captured, 0, 'sin cardBonus: 5 = 5, empate');
	ai.update(0, 0, 20, 20, 50, {cardBonus: t.Engine.firstCardBonus(s, P)});
	eq(ai.features(s.player.hand[0], 5).captured, 1, 'con el +1 del primer jugador captura');
	eq(t.Engine.preview(s, 0, 5).captures.length, 1, 'y la vista previa del motor coincide');
	t.Game.FIRST_PLAYER_CARD_BONUS_CAP = 5;   // 5+1 topado a 5: empate otra vez, en la IA y en el motor
	ai.update(0, 0, 20, 20, 50, {cardBonus: t.Engine.firstCardBonus(s, P)});
	eq(ai.features(s.player.hand[0], 5).captured, 0); eq(t.Engine.preview(s, 0, 5).captures.length, 0);
});

prueba('IA [first_card]: defiende y ataca con los valores efectivos del tablero (bonus de la carta) y coincide con el motor', t => {
	t.Game.FIRST_PLAYER_CARD_BONUS = 1;   // retirado por defecto (13-nov-2026): se activa explícitamente
	sin(t.Game, 'PLUS', 'SUPER', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'NEXO', 'COMBO', 'FURIA');
	const {s, ai} = preparar(t, [[1, 1, 6, 1]]);
	s.first = P; s.firstCardPlaced = true;   // el azul ya colocó su primera carta: la nueva no lleva bonus
	const c = t.poner(s, 5, false, [5, 5, 5, 5]); c.firstBonus = 1;   // carta rival con el +1 de quien inicia en el tablero
	ai.update(0, 0, 20, 20, 50, {cardBonus: t.Engine.firstCardBonus(s, P)});
	eq(ai.features(s.player.hand[0], 1).captured, 0, '6 contra 5+1: empate, no captura (sin que el llamador pase el bonus del tablero)');
	eq(t.Engine.preview(s, 0, 1).captures.length, 0);
	c.firstBonus = 0; ai.update(0, 0, 20, 20, 50, {cardBonus: 0});
	eq(ai.features(s.player.hand[0], 1).captured, 1); eq(t.Engine.preview(s, 0, 1).captures.length, 1);
	// la propia primera carta: el bonus (cardBonus) también cuenta en su exposición
	const r = preparar(t, [[5, 5, 5, 5]]); r.s.first = P;
	r.ai.update(0, 0, 20, 20, 50, {cardBonus: 0}); const sin1 = r.ai.getRankDiff(r.s.player.hand[0], 5);
	r.ai.update(0, 0, 20, 20, 50, {cardBonus: 1}); eq(r.ai.getRankDiff(r.s.player.hand[0], 5), sin1 - 4, 'con +1 está menos expuesta (4 lados)');
});

// ---------- reglas de vida baja (desactivadas por defecto; la IA las conoce) ----------
prueba('IA: LOW_LIFE_NO_EXHUME: con vida baja no pide exhumar; con vida normal sí', t => {
	t.Game.LOW_LIFE_NO_EXHUME_LIFE = 10;
	const {s, ai} = preparar(t, [[5, 5, 5, 5], [5, 5, 5, 5]], [[7, 7, 7, 7], [5, 5, 5, 5]]);
	ai.update(0, 0, 6, 20, 20, {graveyard: s.player.graveyard, thisLife: 5, thatLife: 20}); eq(ai.exhume.length, 0, 'vida 5 < 10: no exhuma'); eq(ai.nextCard !== undefined, true, 'sigue jugando');
	ai.update(0, 0, 6, 20, 20, {graveyard: s.player.graveyard, thisLife: 15, thatLife: 20}); eq(ai.exhume.length, 1, 'vida 15: exhuma');
});
prueba('IA: LOW_LIFE_EXHUME: con vida baja exhuma hasta 2 cartas por turno', t => {
	t.Game.LOW_LIFE_EXHUME_LIFE = 10;
	const {s, ai} = preparar(t, [[6, 6, 6, 6], [6, 6, 6, 6]], [[2, 2, 2, 2], [3, 3, 3, 3]]);
	ai.update(0, 0, 2, 20, 20, {graveyard: s.player.graveyard, thisLife: 5, thatLife: 20}); eq(ai.exhume.length, 2, 'vida 5: dos exhumaciones');
	ai.update(0, 0, 2, 20, 20, {graveyard: s.player.graveyard, thisLife: 15, thatLife: 20}); eq(ai.exhume.length, 1, 'vida 15: una');
	ai.update(0, 0, 2, 20, 20, {graveyard: s.player.graveyard, thisLife: 5, thatLife: 20, exhumes: 2}); eq(ai.exhume.length, 0, 'ya exhumó 2 este turno');
});
prueba('IA: LOW_LIFE_SACRIFICE: valora el multiplicador real del sacrificio con su vida actual', t => {
	t.Game.LOW_LIFE_SACRIFICE_LIFE = 10; t.Game.LOW_LIFE_SACRIFICE_MULTIPLIER = 1;
	const {s, ai} = preparar(t, [[6, 6, 6, 6], [6, 6, 6, 6]]);
	ai.update(0, 0, 2, 20, 20, {thisLife: 5, thatLife: 20}); eq(ai.sacMana(s.player.hand[0]), 6, 'vida 5: ×1'); eq(ai.banish.length, 1, 'sacrifica una (+6) para pagar la otra'); eq(ai.nextCard !== undefined, true);
	ai.update(0, 0, 2, 20, 20, {thisLife: 12, thatLife: 20}); eq(ai.sacMana(s.player.hand[0]), 12, 'vida 12: ×2');
	// con ×1 y maná 2 no puede pagar una carta de 6 sacrificando una de 3 (+3): sacrifica la que hace falta o ninguna, pero la acción pedida es posible
	const r = preparar(t, [[6, 6, 6, 6], [3, 3, 3, 3]]); r.ai.update(0, 0, 2, 20, 20, {thisLife: 5, thatLife: 20}); eq(r.ai.nextCard !== undefined, true);
});
prueba('IA: LEADER_NO_COMBO: con la ventaja que anula el COMBO no cuenta con él (no cambia el daño); no se rompe', t => {
	t.Game.LEADER_NO_COMBO_LEAD = 6; t.Game.LEADER_NO_TEMPLANZA_LEAD = 6; t.Game.LOW_LIFE_LINE_BONUS_LIFE = 10; t.Game.FURIA_TRAILING_DAMAGE_PER_MANA = 1; t.Game.LOW_LIFE_NO_FURIA_LIFE = 5;
	const {s, ai} = preparar(t, [[1, 1, 1, 1], [2, 2, 2, 2]]); s.board[0] = undefined;
	ai.update(0, 0, 20, 20, 20, {thisLife: 20, thatLife: 12, mods: t.Engine.turnModifiers(s, P)}); eq(ai.nextCard !== undefined, true);
	ai.update(0, 0, 20, 20, 20, {thisLife: 5, thatLife: 20, mods: {lineBonus: 1, noCombo: false}}); eq(ai.nextCard !== undefined, true);
});

// ---------- sacrificio x2 solo para quien tiene menos vida (SACRIFICE_DOUBLE_ONLY_TRAILING, 18-nov-2026) ----------
prueba('IA: el maná del sacrificio de la mano sigue la regla del rezagado (x2 solo con menos vida)', t => {
	t.Game.SACRIFICE_DOUBLE_ONLY_TRAILING = true;
	const {ai} = preparar(t, [[4,4,4,4]]), c = {mana: 4};
	ai.info = {thisLife: 10, thatLife: 15}; eq(ai.sacMana(c), 8, 'con menos vida');
	ai.info = {thisLife: 15, thatLife: 15}; eq(ai.sacMana(c), 4, 'empate');
	ai.info = {thisLife: 18, thatLife: 15}; eq(ai.sacMana(c), 4, 'con más vida');
});

// ---------- IA ESTRATEGA (27-nov-2026): apertura Ancla y defensa por esquina; con las reglas por defecto ----------
function pruebaDef(nombre, fn) {
	const t = cargar();
	try { fn(t); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
}
const O = false;
/** update() de una IA como lo hacen main.js y test/partida_ia.js. */
function actualiza(t, s, ai, who) {
	const E = t.Engine, side = E.side(s, who);
	ai.update(t.Game.CARDS_TO_WIN - E.life(s, !who), t.Game.CARDS_TO_WIN - E.life(s, who), side.mana, E.side(s, !who).mana, side.deck.length,
		{graveyard: side.graveyard, exhumes: s.exhumes, mods: E.turnModifiers(s, who), thisLife: E.life(s, who), thatLife: E.life(s, !who)});
}
pruebaDef('ESTRATEGA: 64 partidas contra BALANCED (32 como inicio, 32 como segundo) terminan sin ninguna jugada inválida', t => {
	const E = t.Engine;
	for (let g = 1; g <= 64; g++) {
		const s = crearPartida(t, 9100 + g), estr = g % 2 ? 'STRATEGIST' : 'BALANCED';
		jugarPartida(t, s, estr, estr === 'STRATEGIST' ? 'BALANCED' : 'STRATEGIST', {registro: true});
		eq(E.isOver(s), true, 'partida ' + g + ' termina'); eq(s.reg.invalidas, 0, 'partida ' + g + ': exhumaciones inválidas');
		const q = E.createGame({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS});
		for (const h of s.history) if (E.apply(q, h).events.some(e => e.type === 'invalid')) throw new Error('partida ' + g + ': acción inválida ' + JSON.stringify(h));
	}
});
pruebaDef('ESTRATEGA: si inicia, turno 1 = ancla en una esquina (los dos lados expuestos más fuertes) y turno 2 = cubre el lado débil', t => {
	const E = t.Engine, G = t.Game;
	for (const semilla of [11, 12, 13, 14, 15]) {
		const s = crearPartida(t, semilla), me = s.turn, side = E.side(s, me), ai = new t.StrategistAI(side.hand, s.board, s.elements);
		actualiza(t, s, ai, me);
		eq([0, 3, 12, 15].includes(ai.nextPosition), true, 'esquina'); eq(ai.log[0], 'ancla');
		// ninguna otra carta pagable en ninguna esquina tiene mejores lados expuestos
		const exp = {0: [1, 2], 3: [3, 2], 12: [0, 1], 15: [0, 3]}, val = (c, p) => { const a = ai.sideValue(c, p, exp[p][0]), b = ai.sideValue(c, p, exp[p][1]); return 10 * Math.max(a, b) + Math.min(a, b); };
		const elegida = val(ai.nextCard, ai.nextPosition);
		for (const c of side.hand) for (const p of [0, 3, 12, 15]) if (ai.sacrificePlan(c, 0) !== null) eq(val(c, p) <= elegida, true, 'mejor ancla');
		const plan = ai.plan;
		for (const c of ai.banish) E.apply(s, {type: 'sacrifice', index: side.hand.indexOf(c)});
		E.playTurn(s, side.hand.indexOf(ai.nextCard), ai.nextPosition);
		E.playTurn(s, 0, [15, 12, 3, 0][[0, 3, 12, 15].indexOf(plan.cell)]);   // el rival responde en la esquina opuesta
		actualiza(t, s, ai, me);
		eq(ai.nextPosition, plan.weakCell, 'cubre la casilla del lado débil'); eq(ai.log[1], 'cubre');
		eq(G.BOARD_CELLS > plan.weakCell, true);
	}
});
pruebaDef('ESTRATEGA: si responde, contra un ancla va a la esquina opuesta; contra una apertura plana, a una esquina del mismo borde; nunca al medio de un borde', t => {
	const E = t.Engine;
	const responde = (ranks, pos) => {
		const s = t.nuevo(); s.turn = P; t.poner(s, pos, O, ranks);
		s.player.hand.length = 0; for (const r of [[5, 6, 7, 5], [8, 4, 6, 5], [3, 9, 4, 6], [6, 6, 6, 6], [7, 2, 8, 4]]) t.mano(s, P, r);
		const ai = new t.StrategistAI(s.player.hand, s.board, s.elements); actualiza(t, s, ai, P); return ai;
	};
	let ai = responde([1, 10, 1, 3], 0); eq(ai.nextPosition, 15, 'ancla en 1 (derecha 10, abajo 1) → esquina 16'); eq(ai.log[0], 'esquina-opuesta');
	ai = responde([2, 1, 9, 2], 3); eq(ai.nextPosition, 12, 'ancla en 4 → esquina 13');
	ai = responde([5, 6, 5, 5], 0); eq([3, 12].includes(ai.nextPosition), true, 'plana en 1 → esquina 4 o 13'); eq(ai.log[0], 'esquina-borde');
	ai = responde([5, 5, 5, 5], 5); eq(ai.isEdgeMiddle(ai.nextPosition), false, 'apertura en el centro → nunca medio de borde'); eq(ai.log[0], 'sin-borde');
});
pruebaDef('ESTRATEGA: los otros estilos no cambian (createAI da la clase de siempre) y el menú lo ofrece', t => {
	const s = t.nuevo();
	for (const [k, K] of [['BALANCED', t.BalancedAI], ['OFFENSIVE', t.OffensiveAI], ['DEFENSIVE', t.DefensiveAI], ['RANDOM', t.RandomAI], ['STRATEGIST', t.StrategistAI], ['NO-EXISTE', t.BalancedAI]])
		eq(t.createAI(k, s.player.hand, s.board, s.elements).constructor, K, k);
	eq(Object.getPrototypeOf(t.StrategistAI.prototype), t.BalancedAI.prototype, 'hereda de BalancedAI');
	eq(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/ajustes/settings.js'), 'utf8').includes('STRATEGIST: "Estratega"'), true, 'nombre en el menú');
});

pruebaDef('MONTECARLO: sus simulaciones no tocan el estado real, juega jugadas válidas y registra sus primeras jugadas', t => {
	const E = t.Engine, s = crearPartida(t, 777);
	if (s.phase === 'auction') E.apply(s, E.auctionMode(s.rules) === 'cartas' ? {type: 'auction', player: [0], opponent: []} : {type: 'auction', player: 1, opponent: 0});
	const foto = () => JSON.stringify(s, (k, v) => k === 'rules' ? undefined : v);
	for (let ply = 0; ply < 2; ply++) {
		const me = s.turn, side = E.side(s, me), ai = new t.MonteCarloAI(side.hand, s.board, s.elements);
		ai.R = 2; let r = 9; ai.random = () => (r = (r * 16807) % 2147483647) / 2147483647;
		const antes = foto();
		ai.update(t.Game.CARDS_TO_WIN - E.life(s, !me), t.Game.CARDS_TO_WIN - E.life(s, me), side.mana, E.side(s, !me).mana, side.deck.length,
			{graveyard: side.graveyard, exhumes: s.exhumes, mods: E.turnModifiers(s, me), thisLife: E.life(s, me), thatLife: E.life(s, !me), state: s});
		eq(foto() === antes, true, 'estado intacto'); eq(ai.log.length, 1, 'registro'); eq(ai.log[0].candidatas.length <= ai.K, true, 'K candidatas');
		for (const c of ai.exhume) E.apply(s, {type: 'exhume', index: side.graveyard.indexOf(c)});
		for (const c of ai.banish) E.apply(s, {type: 'sacrifice', index: side.hand.indexOf(c)});
		eq(E.playTurn(s, side.hand.indexOf(ai.nextCard), ai.nextPosition).events.some(e => e.type === 'invalid'), false, 'jugada válida');
	}
	eq(t.createAI('MONTECARLO', [], s.board, s.elements).constructor, t.MonteCarloAI, 'fábrica');
});

pruebaDef('SUBASTA: la IA puja después de ver su mano (mano fuerte para abrir >= mano floja), dentro del rango y del máximo', t => {
	const s = t.nuevo();
	const puja = (ranks, estilo) => {
		const mano = ranks.map(r => ({ranks: r, mana: Math.floor(r.reduce((a, b) => a + b, 0) / 4), owner: P}));
		const ai = new (estilo || t.BalancedAI)(mano, s.board, s.elements); let k = 1; ai.random = () => ((k = k * 7 % 11) / 11);
		let tot = 0; for (let i = 0; i < 20; i++) tot += ai.auctionBid(19);
		return {media: tot / 20, fuerza: ai.auctionStrength(), max: Math.max(...Array.from({length: 20}, () => ai.auctionBid(19)))};
	};
	const fuerte = puja([[10, 10, 2, 2], [3, 4, 3, 4]]), floja = puja([[4, 5, 4, 5], [3, 4, 3, 4]]);
	eq(fuerte.fuerza, 1, 'A y A vecinos = 1'); eq(floja.fuerza, 0, 'sin lados fuertes = 0');
	eq(fuerte.media > floja.media, true, 'puja más con mano fuerte'); eq(fuerte.max <= 3 && floja.media >= 0, true, 'rango de BALANCED [0,3]');
	eq(puja([[10, 10, 2, 2]], t.StrategistAI).max <= 4, true, 'rango de la Estratega');
	eq(puja([[1, 1, 1, 1]]).max <= 19, true);
});

pruebaDef('SUBASTA DE CARTAS: ninguna oferta inválida de ningún estilo en 64 partidas (semillas 1-64), con las reglas por defecto', t => {
	const E = t.Engine;
	for (const k of Object.keys(E.DEFAULT_RULES)) t.Game[k] = JSON.parse(JSON.stringify(E.DEFAULT_RULES[k]));
	eq(E.auctionMode(t.Game), 'cartas');
	for (const estilo of Object.keys(t.AI_STYLES)) {
		for (let semilla = 1; semilla <= 64; semilla++) {
			const s = crearPartida(t, semilla); eq(s.phase, 'auction');
			const a = t.createAI(estilo, s.player.hand, s.board, s.elements), b = t.createAI(estilo, s.opponent.hand, s.board, s.elements);
			const az = {rngState: semilla}; a.random = b.random = () => E.random(az);
			const max = E.auctionMaxCards(s.rules), op = a.auctionOffer(max), oo = b.auctionOffer(max);
			eq(E.validAuctionOffer(s, E.PLAYER, op) && E.validAuctionOffer(s, E.OPPONENT, oo), true, estilo + ' ' + semilla + ': ' + JSON.stringify([op, oo]));
			eq(E.apply(s, {type: 'auction', player: op, opponent: oo}).events.some(e => e.type === 'invalid'), false); eq(s.phase, 'turn');
		}
	}
	for (let semilla = 1; semilla <= 2; semilla++) {   // partidas completas: empiezan por la subasta de cartas y terminan
		const s = crearPartida(t, 900 + semilla); jugarPartida(t, s, 'STRATEGIST', 'BALANCED');
		eq(E.isOver(s), true); eq(s.history[0].type, 'auction'); eq(s.auction.mode, 'cartas'); eq(s.first, s.auction.winner);
	}
});

prueba('IA y ¡RETORNO!: turnModifiers avisa a los dos; la primera línea vale más si es suyo (más con más cartas) o si se lo quita al rival; resuelto, nada', t => {
	const E = t.Engine, s = t.nuevo(); s.rules.BONUS_RETORNO = true; t.Game.BONUS_RETORNO = true;
	s.retorno = {owner: P, uids: [1, 2]};
	eq(E.turnModifiers(s, P).retorno, 2); eq(E.turnModifiers(s, !P).retorno, -2);
	const ai = new t.BalancedAI([], s.board, new Array(16).fill(0)), W = {points: 0, capture: 0, potMe: 0, threat: 0, exposure: 0, power: 0, spend: 0, gain: 0, retorno: 3, retornoPot: 1};
	ai.currentWeights = () => W;
	const v = (retorno, points, potMe) => { ai.info = {retorno, thatScore: 0}; return ai.moveValue({points, potMe, captured: 0, threat: 0, exposure: 0, power: 0, oppPoints: 0, manaGain: 0, oppBest: 0}); };
	eq(v(2, 3, 0), 3); eq(v(2, 4, 0), 6); eq(v(2, 5, 0), 6, 'como mucho las perdidas'); eq(v(-2, 4, 0), 3, 'se lo quita al rival'); eq(v(2, 0, 2), 2, 'prepara la línea'); eq(v(0, 4, 2), 0);
	s.retorno = undefined; eq('retorno' in E.turnModifiers(s, P), false);
});
pruebaDef('SUBASTA DE CARTAS: la Estratega ofrece 2 con mano de Ancla (sin ofrecer el ancla ni la que cubre), 0-1 sin ella; la Balanceada 0-1 (2 con el azar); ofrecen las de menor valor', t => {
	t.Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = 0;   // con ¡PRIMER GOLPE! la Estratega ofrece una más (prueba aparte)
	const s = t.nuevo(), carta = r => ({ranks: r, mana: Math.floor(r.reduce((a, b) => a + b, 0) / 4), owner: P});
	const ofrece = (IA, manos, x) => { const ai = new IA(manos, s.board, new Array(16).fill(0)); ai.random = () => x; return ai.auctionOffer(3); };
	const ancla = [carta([10, 9, 2, 2]), carta([4, 4, 4, 5]), carta([6, 6, 6, 6]), carta([5, 4, 4, 4]), carta([5, 5, 5, 4])];   // sin cartas de descarte
	eq(JSON.stringify(ofrece(t.StrategistAI, ancla, 0.5)), '[3,1]', 'ancla + cubre: 2, las de menor suma (la mejor primero: vuelve antes con ¡RETORNO!)');
	eq(ofrece(t.StrategistAI, ancla, 0.9).length, 3, '+1 al azar'); eq(ofrece(t.StrategistAI, ancla, 0.9).includes(0) || ofrece(t.StrategistAI, ancla, 0.9).includes(2), false, 'nunca el ancla ni la que cubre');
	eq(ofrece(t.StrategistAI, ancla, 0.1).length, 1, '−1 al azar');
	const sinAncla = [carta([5, 5, 4, 4]), carta([3, 4, 3, 4]), carta([4, 4, 4, 4])];
	eq(ofrece(t.StrategistAI, sinAncla, 0.5).length <= 1, true, 'sin ancla: 0-1');
	for (const x of [0.1, 0.5]) eq(ofrece(t.BalancedAI, ancla, x).length <= 1, true, 'Balanceada sin descarte: 0-1 (2 solo con el azar)');
	eq(ofrece(t.BalancedAI, ancla, 0.9).length, 2, 'Balanceada: +1 al azar, tope 2');
	eq(JSON.stringify(ofrece(t.BalancedAI, ancla, 0.5)), '[1]', 'Balanceada con mano para abrir: 1, la de menor suma');
	eq(ofrece(t.StrategistAI, ancla.slice(0, 1), 0.9).length <= 1, true, 'nunca más cartas de las que puede ofrecer');
});

pruebaDef('SUBASTA DE CARTAS: con cartas de descarte (suma <= 16) la Ofensiva ofrece hasta 4 y la Balanceada 2; la Estratega se queda en 2; nunca todas', t => {
	t.Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = 0;
	const s = t.nuevo(), carta = r => ({ranks: r, mana: Math.floor(r.reduce((a, b) => a + b, 0) / 4), owner: P});
	const ofrece = (IA, manos, x, max) => { const ai = new IA(manos, s.board, new Array(16).fill(0)); ai.random = () => x; return ai.auctionOffer(max); };
	const mano = [carta([10, 9, 2, 2]), carta([1, 2, 1, 2]), carta([6, 6, 6, 6]), carta([2, 1, 1, 1]), carta([1, 1, 2, 1]), carta([3, 3, 3, 3]), carta([5, 5, 5, 4])];
	eq(JSON.stringify(ofrece(t.StrategistAI, mano, 0.5, 6)), '[4,3]', 'Estratega con Ancla: 2 aunque tenga más de descarte (no paga de más)');
	eq(ofrece(t.StrategistAI, mano, 0.9, 6).length, 3, '+1 al azar (tope 3)');
	eq(ofrece(t.StrategistAI, mano, 0.5, 1).length, 1, 'respeta el máximo de la regla');
	eq(JSON.stringify(ofrece(t.BalancedAI, mano, 0.5, 6)), '[4,3]', 'Balanceada: como mucho 2');
	eq(ofrece(t.OffensiveAI, mano, 0.9, 6).length, 4, 'Ofensiva: como mucho 4');
	eq(ofrece(t.DefensiveAI, mano, 0.5, 6).length, 0, 'Defensiva: prefiere responder');
	for (let i = 0; i < 20; i++) eq(ofrece(t.RandomAI, mano, i / 20, 6).length <= 6, true, 'Aleatoria: deja al menos 1');
});

pruebaDef('SUBASTA DE CARTAS: con ¡PRIMER GOLPE! activo la Estratega ofrece una carta más (tope 4) sin tocar el ancla; las demás IA no cambian', t => {
	const s = t.nuevo(), carta = r => ({ranks: r, mana: Math.floor(r.reduce((a, b) => a + b, 0) / 4), owner: P});
	const n = (IA, mano, x, golpe) => { t.Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = golpe; const ai = new IA(mano, s.board, new Array(16).fill(0)); ai.random = () => x; const o = ai.auctionOffer(6); eq(IA === t.StrategistAI && mano === ancla && (o.includes(0) || o.includes(2)), false, 'guarda el ancla y la que cubre'); return o.length; };
	const ancla = [carta([10, 9, 2, 2]), carta([1, 2, 1, 2]), carta([6, 6, 6, 6]), carta([2, 1, 1, 1]), carta([1, 1, 2, 1]), carta([3, 3, 3, 3]), carta([5, 5, 5, 4])], floja = [carta([4, 4, 4, 4]), carta([3, 4, 3, 4]), carta([4, 4, 3, 4])];
	for (const x of [0.1, 0.5, 0.9]) { eq(n(t.StrategistAI, ancla, x, 1), n(t.StrategistAI, ancla, x, 0) + 1, 'con Ancla, azar ' + x); eq(n(t.BalancedAI, ancla, x, 1), n(t.BalancedAI, ancla, x, 0)); eq(n(t.OffensiveAI, ancla, x, 1), n(t.OffensiveAI, ancla, x, 0)); }
	eq([n(t.StrategistAI, ancla, 0.9, 1), n(t.StrategistAI, floja, 0.5, 0), n(t.StrategistAI, floja, 0.5, 1)].join(), '4,0,1', 'tope 4; sin mano para abrir, de 0 a 1');
});

// ---------- ORIENTACIÓN FIJA POR DUEÑO (10-dic-2026) ----------
prueba('IA: 64 partidas IA contra IA con la orientación fija por dueño encendida terminan sin jugadas inválidas; la IA simula con la orientación del que coloca', t => {
	const E = t.Engine; t.Game.ORIENTACION_POR_DUENO = true; t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	const estilos = ['BALANCED', 'OFFENSIVE', 'DEFENSIVE', 'STRATEGIST'];
	for (let g = 0; g < 64; g++) {
		const a = estilos[g % 4], b = estilos[(g >> 2) % 4], s = crearPartida(t, 9500 + g);
		jugarPartida(t, s, a, b, {registro: true});
		eq(E.isOver(s), true, 'partida ' + g + ' (' + a + '/' + b + ') termina'); eq(s.reg.invalidas, 0, 'partida ' + g + ' sin jugadas inválidas');
	}
	// simulate: una carta roja de la mano ataca con su valor impreso de ABAJO a la azul de arriba; una azul igual que antes
	const s = t.nuevo(); t.poner(s, 1, P, [1, 1, 5, 1]);
	const roja = t.mano(s, false, [1, 1, 9, 1]), ai = new t.BalancedAI(s.opponent.hand, s.board, s.elements); ai.update(0, 0, 20, 20, 10);
	eq(ai.simulate(roja, 5).captured, 1, 'la IA ve la captura con la orientación 180');
	const s2 = t.nuevo(); t.poner(s2, 1, false, [1, 1, 8, 1]).orientacion = 180;   // roja a 180° arriba de la casilla 5: su lado hacia el azul (abajo) es su impreso de ARRIBA (1)
	const azul = t.mano(s2, P, [3, 1, 1, 1]), ai2 = new t.BalancedAI(s2.player.hand, s2.board, s2.elements); ai2.update(0, 0, 20, 20, 10);
	eq(ai2.simulate(azul, 5).captured, 1, 'la azul (3) captura a la roja de 180° por su impreso de arriba (1), no por el de abajo (8)');
});

// ---------- VICTORIAS ALTERNATIVAS (16-dic-2026): las 4 esquinas (VICTORIA_NEXOS) y los 3 marcadores (VICTORIA_TRIADA) ----------
const F = false;
/** Prepara una posición: reglas encendidas, la IA balanceada del azul con su mano y los marcadores en el estado; ya con update(). */
function vic(t, o) {
	const G = t.Game; G.VICTORIA_NEXOS = !!o.nexos; G.VICTORIA_TRIADA = !!o.triada; sin(G, 'NEXO', 'PLUS', 'SUPER', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'COMBO', 'FURIA', 'TRIADA', 'VINCULO', 'ASEDIO', 'RACHA');
	const {s, ai} = preparar(t, o.mano); const E = t.Engine;
	for (const [pos, dueno, r] of (o.tablero || [])) t.poner(s, pos, dueno, r);
	if (o.mios) Object.assign(s.player.triada, o.mios);
	if (o.suyos) Object.assign(s.opponent.triada, o.suyos);
	ai.update(0, 0, 20, 20, 50, {thisLife: E.life(s, P), thatLife: E.life(s, F), mods: E.turnModifiers(s, P), state: s});
	return {s, ai};
}
const M = [4, 4, 4, 4], X = [10, 10, 10, 10];
prueba('IA victoria Nexos, atacar: completa la 4.ª esquina (victoria inmediata) aunque otra jugada dé puntos', t => {
	const {s, ai} = vic(t, {nexos: true, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [3, P, M], [12, P, M]]});
	eq(ai.nextPosition, 15); eq(ai.features(s.player.hand[0], 15).winNow, true);
	t.Engine.playTurn(s, 0, 15); eq(t.Engine.winner(s) > 0, true, 'gana'); eq(s.loseReason, 'nexos');
});
prueba('IA victoria Nexos, atacar: prefiere el 3.º Nexo a otras casillas (sin bono de Nexo en maná)', t => {
	const {ai} = vic(t, {nexos: true, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [3, P, M]]});
	eq([12, 15].includes(ai.nextPosition), true, 'casilla ' + ai.nextPosition);
	const centro = vic(t, {nexos: true, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [3, P, M], [6, F, M], [9, F, M]]}).ai;   // desde el centro captura 6 y 9 y forma la diagonal 3-6-9: 3 de daño valen más que el 3.º Nexo
	eq([5, 10].includes(centro.nextPosition), true, 'casilla ' + centro.nextPosition);
	const f12 = ai.features(ai.hand[0], 12), f5 = ai.features(ai.hand[0], 5);
	eq(f12.vNex > f5.vNex, true, 'el 3.º vale más que una casilla corriente');
});
prueba('IA victoria Nexos: sin la regla no hay rasgos de victoria y la jugada no cambia de estilo (vNex = 0)', t => {
	const {s, ai} = vic(t, {nexos: false, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [3, P, M], [12, P, M]]});
	const f = ai.features(s.player.hand[0], 15);
	eq(f.vNex + f.vTri + f.vBlock + f.vDefNex + f.vDefTri, 0); eq(f.winNow, false);
});
prueba('IA victoria Tríada, atacar: forma la línea que enciende el 3.er marcador (gana)', t => {
	const {s, ai} = vic(t, {triada: true, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [5, P, M]], mios: {horizontal: true, vertical: true}});
	eq(ai.nextPosition, 10); eq(ai.features(s.player.hand[0], 10).winNow, true);
	t.Engine.playTurn(s, 0, 10); eq(t.Engine.winner(s) > 0, true); eq(s.loseReason, 'triada');
});
prueba('IA victoria Tríada, atacar: con 0 marcadores prefiere la línea que enciende uno (valor > 0) a no formar ninguna', t => {
	const {s, ai} = vic(t, {triada: true, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [5, P, M]]});
	eq(ai.features(s.player.hand[0], 10).vTri > 0, true); eq(ai.features(s.player.hand[0], 3).vTri, 0);
});
prueba('IA victoria Nexos, defender: el rival tiene 3 esquinas: ocupa la libre con la carta cuyos lados expuestos son firmes', t => {
	const {s, ai} = vic(t, {nexos: true, mano: [[1, 10, 10, 1], [10, 1, 1, 10]], tablero: [[0, F, X], [3, F, X], [12, F, X]]});   // esquinas rivales de 10: no se pueden capturar
	eq(ai.nextPosition, 15);
	eq(ai.nextCard.ranks.join(), '10,1,1,10', 'la de arriba/izquierda 10 (los lados que dan al tablero en la casilla 16)');
});
prueba('IA victoria Nexos, defender: puede capturar una esquina rival en vez de ocupar la libre con una carta débil', t => {
	const {s, ai} = vic(t, {nexos: true, mano: [[9, 9, 9, 9]], tablero: [[0, F, M], [3, F, [1, 1, 1, 1]], [12, F, [1, 1, 1, 1]]]});
	const sim = ai.simulate(s.player.hand[0], ai.nextPosition);
	eq(sim.own[0] === P || sim.own[3] === P || sim.own[12] === P, true, 'captura una de las esquinas rivales: casilla ' + ai.nextPosition);
});
prueba('IA victoria Tríada, defender: el rival tiene 2 marcadores y una línea a un paso: forma una línea propia (se los apaga)', t => {
	const {s, ai} = vic(t, {triada: true, mano: [[5, 5, 5, 5]], suyos: {horizontal: true, vertical: true},
		tablero: [[0, F, X], [5, F, X], [3, F, X], [6, F, X], [13, P, M], [14, P, M]]});   // al rival le valen la 10 (0-5-10) y la 9 (3-6-9)
	eq([12, 15].includes(ai.nextPosition), true, 'casilla ' + ai.nextPosition);
	const f = ai.features(s.player.hand[0], 12), g = ai.features(s.player.hand[0], 1);
	eq(f.vDefTri, 0, 'tras la línea el rival no amenaza'); eq(g.vDefTri, 1, 'sin línea sí');
});
prueba('IA victoria Tríada, defender: con 2 marcadores del rival y una sola casilla amenazante, ocupa esa casilla (o forma línea)', t => {
	const {s, ai} = vic(t, {triada: true, mano: [[5, 5, 5, 5]], suyos: {horizontal: true, diagonal: true}, tablero: [[0, F, M], [1, F, M]]});   // le falta la vertical: 4 (0-4-8) o... solo con una carta más; sin amenaza no hay miedo
	eq(ai.features(s.player.hand[0], 8).vDefTri, 0);
});
prueba('IA Montecarlo: cloneState copia triada y nexos sin compartirlos; reconoce la victoria por Nexos y por Tríada (rollout = 1)', t => {
	const {Engine} = t;
	for (const o of [{nexos: true, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [3, P, M], [12, P, M]], pos: 15, motivo: 'nexos'},
		{triada: true, mano: [[5, 5, 5, 5]], tablero: [[0, P, M], [5, P, M]], mios: {horizontal: true, vertical: true}, pos: 10, motivo: 'triada'}]) {
		const {s} = vic(t, o), c = t.MonteCarloAI.cloneState(s);
		eq(JSON.stringify(c.player.triada), JSON.stringify(s.player.triada)); eq(c.player.triada !== s.player.triada, true, 'objeto distinto');
		eq(JSON.stringify(c.nexos), JSON.stringify(s.nexos)); c.player.triada.horizontal = !c.player.triada.horizontal; eq(s.player.triada.horizontal, !!(o.mios && o.mios.horizontal), 'el original no cambia');
		const mc = new t.MonteCarloAI(s.player.hand, s.board, s.elements); mc.random = () => 0.5;
		mc.update(0, 0, 20, 20, 50, {thisLife: Engine.life(s, P), thatLife: Engine.life(s, F), mods: Engine.turnModifiers(s, P), state: s});
		eq(mc.nextPosition, o.pos, 'Montecarlo juega la victoria (' + o.motivo + ')');
		eq(mc.rollout(s, {card: s.player.hand[0], position: o.pos, plan: {cards: [], exhume: []}}), 1, 'el rollout reconoce la victoria');
		eq(Engine.isOver(s), false, 'no toca el estado original');
	}
});
prueba('IA con las reglas de victoria apagadas: las decisiones son exactamente las anteriores (huella de 10 partidas de todos los estilos)', t => {
	// huella calculada con js/motor/ai.js anterior a las victorias alternativas (mismas semillas y estilos; el azar de las IA sale de la semilla)
	const est = ['BALANCED', 'STRATEGIST', 'OFFENSIVE', 'DEFENSIVE', 'RANDOM']; let h = 0;
	t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	const T = cargar();   // contexto limpio: ninguna regla de las pruebas anteriores
	T.Game.CARDS_TO_WIN = T.Game.START_LIFE; T.Game.DECK_MODE = 'set';   // los mazos con los que se calculó la huella
	for (let i = 0; i < 10; i++) {
		const s = crearPartida(T, 880 + i); jugarPartida(T, s, est[i % 5], est[(i + 2) % 5]);
		for (const x of s.history) if (x.type === 'play') h = (Math.imul(h, 31) + x.position + 1) | 0;
		h = (Math.imul(h, 31) + s.history.length) | 0;
	}
	eq(h, 1126646022, 'huella de las jugadas');
});

// ---------- MANO SIN LÍMITE (21-dic-2026): el plan de sacrificio de la IA no recorre 2^n subconjuntos con manos grandes ----------
prueba('IA: con 35 cartas en la mano (sin tope de mano) decide rápido, paga la carta y no pierde por el desbordamiento de 1 << n', t => {
	const manos = []; for (let i = 0; i < 35; i++) manos.push([1 + (i % 9), 1 + ((i * 3) % 9), 2, 1 + ((i * 5) % 9)]);
	const {s, ai} = preparar(t, manos); const t0 = Date.now();
	ai.update(0, 0, 3, 20, 50);   // poco maná: tiene que sacrificar para jugar
	const ms = Date.now() - t0;
	if (!(ms < 1000)) throw new Error('tardó ' + ms + ' ms con 35 cartas');
	if (ai.nextCard === undefined) throw new Error('no jugó ninguna carta con 35 en la mano');
	const maná = 3 + ai.banish.reduce((a, c) => a + t.Engine.sacrificeMana(c, t.Game), 0) - ai.nextCard.mana;
	if (!(maná >= 1)) throw new Error('el plan no paga la carta: maná final ' + maná);
});

console.log(ok + ' pruebas correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
