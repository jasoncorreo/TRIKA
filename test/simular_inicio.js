// ¿Tiene ventaja el jugador que inicia? Partidas IA contra IA sobre el MOTOR PURO (js/motor/engine.js), sin pantalla:
// miles de partidas en segundos. Uso: node test/simular_inicio.js [partidas] [estilo azul] [estilo rojo] [variante] [semilla]
//      estilos: BALANCED, OFFENSIVE, DEFENSIVE, RANDOM (por defecto BALANCED contra BALANCED)
//      variantes para compensar a quien inicia (anulan la compensación del juego y aplican solo la suya), combinables con "+":
//        ninguna · manaN / inimenosN (quien inicia +N / −N de maná) · segmanaN / segmenosN (el segundo) · vidaN / segvidaN
//        carta (quien inicia empieza con 8 cartas) · carta-debil (una carta [1,1,1,1] extra) · segundo-sin-robo
//        turno3 (+3 de maná por turno y sacrificio ×1) · cobro-final (MANA_CHARGE = "end") · elementosN (N % de casillas)
//      semilla: la de la primera partida (las siguientes usan semilla+1, +2...); por defecto 1. Con la misma semilla
//        y las mismas opciones el resultado es idéntico (el azar de la IA también sale del motor).
const cargar = require('./motor.js');
const {jugarPartida} = require('./partida_ia.js');
const N = +process.argv[2] || 500;
const azul = process.argv[3] || 'BALANCED', rojo = process.argv[4] || 'BALANCED', variante = process.argv[5] || 'ninguna';
const semilla0 = (process.argv[6] === undefined) ? 1 : +process.argv[6];
const t = cargar();
const {Engine, Game, decks} = t;

// ---- variantes (reglas de esta simulación) ----
const partes = variante.split('+');
if (variante !== 'ninguna') {
	Game.FIRST_PLAYER_EXTRA_MANA = 0; Game.SECOND_PLAYER_EXTRA_CARDS = 0; Game.FIRST_PLAYER_EXTRA_LIFE = 0; Game.SECOND_PLAYER_SKIPS_FIRST_DRAW = false;
}
for (const x of partes) {
	const n = +(x.match(/\d+$/) || [0])[0];
	if (x === 'turno3') { Game.MANA_PER_TURN = 3; Game.SACRIFICE_MANA_MULTIPLIER = 1; }
	else if (x === 'cobro-final') Game.MANA_CHARGE = 'end';
	else if (x === 'cobro-antes') Game.MANA_CHARGE = 'start';
	else if (x === 'segundo-sin-robo') Game.SECOND_PLAYER_SKIPS_FIRST_DRAW = true;
	else if (/^elementos\d+$/.test(x)) Game.ELEMENT_CHANCE = n / 100;
	else if (/^vida\d+$/.test(x)) Game.FIRST_PLAYER_EXTRA_LIFE = n;
	else if (/^mana\d+$/.test(x)) Game.FIRST_PLAYER_EXTRA_MANA = n;
	else if (x === 'carta') Game.FIRST_PLAYER_EXTRA_CARDS_SIM = 1;
}
/** Ajustes de una variante que el motor no tiene como regla: se aplican al estado recién creado. */
function variar(s) {
	const first = Engine.side(s, s.turn), second = Engine.side(s, !s.turn);
	for (const x of partes) {
		const n = +(x.match(/\d+$/) || [0])[0];
		if (/^inimenos\d+$/.test(x)) first.mana -= n;
		else if (/^segmana\d+$/.test(x)) second.mana += n;
		else if (/^segmenos\d+$/.test(x)) second.mana -= n;
		else if (/^segvida\d+$/.test(x)) second.startLife += n;
		else if (x === 'carta') { const c = first.deck.pop(); if (c) { c.owner = c.deckOwner = s.turn; first.hand.push(c); } }
		else if (x === 'carta-debil') { const c = t.carta([1, 1, 1, 1]); c.owner = c.deckOwner = c.originalOwner = s.turn; first.hand.push(c); }
	}
}

// ---- IA y partida: código compartido con equilibrio.js (test/partida_ia.js) ----
/** Una partida completa; devuelve el estado final. */
function partida(seed) {
	const s = Engine.createGame({rules: Game, seed: seed, decks: decks});
	variar(s);
	return jugarPartida(t, s, azul, rojo);
}

// ---- estadísticas ----
const r = {partidas: 0, inicia: 0, segundo: 0, empate: 0, iniciaAzul: 0, ganaAzul: 0, porPV: 0, porCartas: 0, porMana: 0, turnos: 0,
	pvGanador: 0, pvPerdedor: 0, motivo: {}, sacIniciador: 0, sacSegundo: 0, llenos: 0, manaFin: 0, combos: 0, elementos: 0};
const t0 = Date.now();
for (let k = 0; k < N; k++) {
	const s = partida(semilla0 + k);
	const inicia = s.first;
	const w = Engine.winner(s), ganador = w > 0 ? Engine.PLAYER : w < 0 ? Engine.OPPONENT : null;
	r.partidas++;
	if (inicia === Engine.PLAYER) r.iniciaAzul++;
	if (ganador === Engine.PLAYER) r.ganaAzul++;
	if (ganador === null) r.empate++; else if (ganador === inicia) r.inicia++; else r.segundo++;
	const razon = s.loseReason === 'cards' ? 'sin cartas' : s.loseReason === 'hand' ? 'mano vacía' : s.loseReason === 'moves' ? 'sin jugadas' : s.loseReason === 'mana' ? 'maná' : 'vida a 0';
	if (s.loseReason === 'cards' || s.loseReason === 'hand' || s.loseReason === 'moves') r.porCartas++; else if (s.loseReason === 'mana') r.porMana++; else r.porPV++;
	const clave = razon + ' → gana ' + (ganador === null ? 'nadie' : ganador === inicia ? 'quien inicia' : 'el segundo');
	r.motivo[clave] = (r.motivo[clave] || 0) + 1;
	r.sacIniciador += Engine.side(s, inicia).exile.length; r.sacSegundo += Engine.side(s, !inicia).exile.length;
	r.turnos += s.player.turns + s.opponent.turns;
	r.pvGanador += Math.max(s.player.damage, s.opponent.damage); r.pvPerdedor += Math.min(s.player.damage, s.opponent.damage);
	r.llenos += s.fullBoardCount; r.manaFin += (s.player.mana + s.opponent.mana) / 2; r.combos += s.combosMana;
	if (s.elements) r.elementos += s.elements.filter(e => e !== Engine.NEUTRAL).length;
}
const n = r.partidas, decididas = r.inicia + r.segundo;
const p = r.inicia / decididas, ic = 1.96 * Math.sqrt(p * (1 - p) / decididas);
const pct = x => (100 * x).toFixed(1) + ' %';
console.log(`${azul} (azul) contra ${rojo} (rojo), variante "${variante}" (maná extra de quien inicia: ${Game.FIRST_PLAYER_EXTRA_MANA}, vida extra: ${Game.FIRST_PLAYER_EXTRA_LIFE}, ` +
	`maná por turno: ${Game.MANA_PER_TURN}, sacrificio x${Game.SACRIFICE_MANA_MULTIPLIER}, cobro "${Game.MANA_CHARGE}", elementos ${Math.round(Game.ELEMENT_CHANCE * 100)} %): ${n} partidas, semillas ${semilla0}..${semilla0 + N - 1}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`  gana quien inicia:  ${r.inicia} (${pct(r.inicia / n)})`);
console.log(`  gana el segundo:    ${r.segundo} (${pct(r.segundo / n)})`);
console.log(`  empates:            ${r.empate}`);
console.log(`  % de victorias de quien inicia (sin empates): ${pct(p)} ± ${pct(ic)} (95 %)`);
console.log(`  control: el azul inició ${pct(r.iniciaAzul / n)} y ganó ${pct(r.ganaAzul / n)}`);
console.log(`  fin por vida a 0: ${r.porPV} · sin cartas: ${r.porCartas} · maná: ${r.porMana} · turnos medios: ${(r.turnos / n).toFixed(1)}` +
	` · daño medio hecho por ganador/perdedor: ${(r.pvGanador / n).toFixed(1)} / ${(r.pvPerdedor / n).toFixed(1)}`);
console.log('  detalle:', JSON.stringify(r.motivo));
console.log(`  tableros llenos por partida: ${(r.llenos / n).toFixed(2)} · maná medio al terminar: ${(r.manaFin / n).toFixed(1)} · maná por combos por partida: ${(r.combos / n).toFixed(2)} · casillas con elemento: ${(r.elementos / n).toFixed(1)}`);
console.log(`  cartas al destierro por partida: quien inicia ${(r.sacIniciador / n).toFixed(1)} · el segundo ${(r.sacSegundo / n).toFixed(1)}`);
console.log(JSON.stringify(r));
