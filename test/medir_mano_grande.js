// Mide el tiempo por decisión de HECHICERO y LEYENDA con manos grandes (21-dic-2026: la mano ya no tiene límite). Uso: node test/medir_mano_grande.js [estados=4] [tamaños=7,20,30,40] [primer estado=0]
// Con los límites reales (Game.NIVELES_IA[...].limiteMs): la decisión debe terminar por debajo del límite. Salida mínima: una línea por nivel y tamaño.
const t = require('./motor.js')();
const {jugarPartida, crearPartida} = require('./partida_ia.js');
const {Engine, Game} = t;
const defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
for (const k of Object.keys(defecto)) Game[k] = JSON.parse(JSON.stringify(defecto[k]));
Game.START_AUCTION = false; Game.CARDS_TO_WIN = Game.START_LIFE;
const primero = parseInt(process.argv[4], 10) || 0, estados = parseInt(process.argv[2], 10) || 4, tamanos = (process.argv[3] || '7,20,30,40').split(',').map(Number);

/** Estado a mitad de partida (k-ésimo final de turno de la partida de la semilla) con la mano del jugador en turno llevada a `n` cartas desde su mazo. */
function estado(semilla, k, n) {
	const s = crearPartida(t, semilla);
	jugarPartida(t, s, 'BALANCED', 'BALANCED');
	let cuenta = 0, corte = s.history.length;
	for (let i = 0; i < s.history.length; i++) if (s.history[i].type === 'endTurn' && ++cuenta === k) { corte = i + 1; break; }
	const e = Engine.replay({rules: Game, seed: semilla, catalog: Game.CARTAS}, s.history.slice(0, corte)).state, lado = Engine.side(e, e.turn);
	while (lado.hand.length < n && lado.deck.length > 1) lado.hand.push(lado.deck.pop());
	return e;
}
function decidir(nivel, s) {
	const me = s.turn, side = Engine.side(s, me), other = Engine.side(s, !me), t0 = Date.now();
	const a = t.createAI(nivel, side.hand, s.board, s.elements);
	a.update(Game.CARDS_TO_WIN - Engine.life(s, !me), Game.CARDS_TO_WIN - Engine.life(s, me), side.mana, other.mana, side.deck.length,
		{graveyard: side.graveyard, exhumes: s.exhumes, cardBonus: Engine.firstCardBonus(s, me), mods: Engine.turnModifiers(s, me), thisLife: Engine.life(s, me), thatLife: Engine.life(s, !me), state: s, incremental: true});
	const sinc = Date.now() - t0;
	if (a.pensando) { let n = 0; while (!a.paso(2) && n++ < 1000000); }
	return {total: Date.now() - t0, sinc, mano: side.hand.length, cortada: !!a.cortada, jugo: a.nextCard !== undefined};
}
let mal = 0;
for (const nivel of ['HECHICERO', 'LEYENDA']) {
	const limite = Game.NIVELES_IA[nivel].limiteMs;
	for (const n of tamanos) {
		const r = [];
		for (let i = primero; i < primero + estados; i++) r.push(decidir(nivel, estado(11 + i, 4 + 2 * i, n)));
		const tot = r.map(x => x.total), media = Math.round(tot.reduce((a, b) => a + b, 0) / tot.length), max = Math.max.apply(null, tot), sinc = Math.max.apply(null, r.map(x => x.sinc));
		const bien = max <= limite && r.every(x => x.jugo); if (!bien) mal++;
		console.log((bien ? 'OK    ' : 'FALLA ') + nivel + ' mano ' + r[0].mano + '+: media ' + media + ' ms, máx ' + max + ' ms (límite ' + limite + '), parte síncrona máx ' + sinc + ' ms, cortadas ' + r.filter(x => x.cortada).length + '/' + r.length);
	}
}
process.exit(mal ? 1 : 0);
