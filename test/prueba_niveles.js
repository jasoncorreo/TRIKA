// Pruebas de los NIVELES DE IA (js/motor/ia_niveles.js, parámetros en js/ajustes/niveles_ia.js). Salida mínima.
const t = require('./motor.js')();
const {jugarPartida, crearPartida} = require('./partida_ia.js');
const {Engine, Game} = t;
Game.CARDS_TO_WIN = Game.START_LIFE;
// mismas reglas que el juego (motor.js apaga algunas): se prueba con las completas
const defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
for (const k of Object.keys(defecto)) Game[k] = JSON.parse(JSON.stringify(defecto[k]));
Game.START_AUCTION = false;
Game.CARDS_TO_WIN = Game.START_LIFE;

let ok = 0, mal = 0;
const prueba = (nombre, cond, extra) => { if (cond) ok++; else { mal++; console.log('FALLO: ' + nombre + (extra ? ' -> ' + extra : '')); } };

// búsqueda más corta para que las pruebas sean rápidas (se restaura al final)
const guardado = JSON.stringify({H: Game.NIVELES_IA.HECHICERO, L: Game.NIVELES_IA.LEYENDA});
Game.NIVELES_IA.HECHICERO.busqueda.muestras = 3; Game.NIVELES_IA.HECHICERO.busqueda.candidatas = 4;
Game.NIVELES_IA.LEYENDA.busqueda.muestras = 4; Game.NIVELES_IA.LEYENDA.busqueda.candidatas = 4; Game.NIVELES_IA.LEYENDA.busqueda.profundidad = 3;
for (const n of ['HECHICERO', 'LEYENDA']) { Game.NIVELES_IA[n].limiteMs = 60000; }
const NIVELES = Object.keys(Game.NIVELES_IA);

/** Estado a mitad de partida: la partida de la semilla repetida hasta el `k`-ésimo final de turno. */
function estadoMedio(semilla, k) {
	const s = crearPartida(t, semilla);
	jugarPartida(t, s, 'BALANCED', 'BALANCED');
	let cuenta = 0, corte = s.history.length;
	for (let i = 0; i < s.history.length; i++) if (s.history[i].type === 'endTurn' && ++cuenta === k) { corte = i + 1; break; }
	return Engine.replay({rules: Game, seed: semilla, catalog: Game.CARTAS}, s.history.slice(0, corte)).state;
}
/** La decisión de un nivel en el estado `s` (el azar externo de la IA es Math.random: no debe influir). */
function decidir(nivel, s, opts) {
	const me = s.turn, side = Engine.side(s, me), other = Engine.side(s, !me);
	const a = t.createAI(nivel, side.hand, s.board, s.elements);
	a.update(Game.CARDS_TO_WIN - Engine.life(s, !me), Game.CARDS_TO_WIN - Engine.life(s, me), side.mana, other.mana, side.deck.length,
		Object.assign({graveyard: side.graveyard, exhumes: s.exhumes, cardBonus: Engine.firstCardBonus(s, me), mods: Engine.turnModifiers(s, me), thisLife: Engine.life(s, me), thatLife: Engine.life(s, !me), state: s}, opts || {}));
	if (a.pensando) { let n = 0; while (!a.paso(2) && n++ < 100000); }
	return {a, firma: JSON.stringify({c: a.nextCard && a.nextCard.uid, p: a.nextPosition, b: a.banish.map(c => c.uid), e: a.exhume.map(c => c.uid)})};
}
const sinReglas = (k, v) => (k === 'rules' || k === 'deckInfo') ? undefined : v;

// 1. mismo estado = misma jugada (aunque el azar externo cambie); 2. incremental = síncrono; 3. update no toca el estado
const s1 = estadoMedio(11, 5), antes = JSON.stringify(s1, sinReglas);
for (const n of NIVELES) {
	const x = decidir(n, s1), y = decidir(n, s1), z = decidir(n, s1, {incremental: true});
	prueba('misma jugada ' + n, x.firma === y.firma, x.firma + ' / ' + y.firma);
	prueba('incremental = síncrono ' + n, x.firma === z.firma, x.firma + ' / ' + z.firma);
}
prueba('Hechicero y Leyenda buscan de verdad (muestras > 0)', decidir('HECHICERO', s1).a.muestrasHechas > 0 && decidir('LEYENDA', s1).a.muestrasHechas > 0);
prueba('update no modifica el estado real', JSON.stringify(s1, sinReglas) === antes);

// 4. SIN TRAMPAS: otra mano y otro mazo del rival, y el mazo propio barajado, no cambian la jugada
function trampa(s, semilla) {
	const c = Engine.createGame({rules: Game, seed: semilla, catalog: Game.CARTAS});
	const me = s.turn, foe = Engine.side(s, !me), otro = Engine.side(c, !me).hand.concat(Engine.side(c, !me).deck);
	const nuevo = (i) => { const k = Engine.makeCard(otro[i % otro.length]); k.uid = 9000 + i; k.owner = k.deckOwner = k.originalOwner = !me; k.position = -1; return k; };
	let i = 0;
	foe.hand = foe.hand.map(() => nuevo(i++)); foe.deck = foe.deck.map(() => nuevo(i++));
	Engine.shuffle({rngState: 777}, Engine.side(s, me).deck);
	return s;
}
for (const semilla of [21, 22]) {
	const a0 = estadoMedio(semilla, 4), b0 = trampa(estadoMedio(semilla, 4), 999);
	const igual = JSON.stringify(Engine.side(a0, !a0.turn).hand.map(c => c.id)) === JSON.stringify(Engine.side(b0, !b0.turn).hand.map(c => c.id));
	prueba('la trampa cambia de verdad la mano rival', !igual);
	for (const n of NIVELES) {
		const x = decidir(n, a0), y = decidir(n, b0);
		prueba('sin trampas ' + n + ' (semilla ' + semilla + ')', x.firma === y.firma, x.firma + ' / ' + y.firma);
	}
}

// 5. partidas completas válidas (todas las acciones válidas y el historial se repite con Engine.replay)
for (const n of NIVELES) {
	const s = crearPartida(t, 31);
	jugarPartida(t, s, n, 'BALANCED');
	const r = Engine.replay({rules: Game, seed: 31, catalog: Game.CARTAS}, s.history);
	prueba('partida completa ' + n + ' termina', Engine.isOver(s));
	prueba('replay sin acciones inválidas ' + n, !r.events.some(e => e.type === 'invalid') && Engine.winner(r.state) === Engine.winner(s));
}

// 6. corte por tiempo: jugada legal
Game.NIVELES_IA.LEYENDA.limiteMs = 1; Game.NIVELES_IA.LEYENDA.margenMs = 0;
{
	const s = crearPartida(t, 41), tiempos = [];
	jugarPartida(t, s, 'LEYENDA', 'BALANCED', {tiempos});
	const r = Engine.replay({rules: Game, seed: 41, catalog: Game.CARTAS}, s.history);
	prueba('corte por tiempo: jugadas legales', Engine.isOver(s) && !r.events.some(e => e.type === 'invalid'));
	prueba('corte por tiempo: la búsqueda se marca cortada', tiempos.some(x => x.cortada));
}
Game.NIVELES_IA.LEYENDA.limiteMs = 60000; Game.NIVELES_IA.LEYENDA.margenMs = 250;

// 7. tasa de error del Aprendiz: con 8 jugadas razonables seguidas, falla (juega otra que la mejor) 0,5 x 4/5 = 0,40 de las veces
{
	const a = t.createAI('APRENDIZ', [], [], []);
	let k = 1; a.random = () => { k = (k * 1103515245 + 12345) % 2147483648; return k / 2147483648; };
	const lista = []; for (let i = 0; i < 8; i++) lista.push({value: 20 - i, loseNow: false, winNow: false});
	let falla = 0; const N = 4000;
	for (let i = 0; i < N; i++) if (a.elegirSimple(lista) !== lista[0]) falla++;
	prueba('tasa de error del Aprendiz ~0,40', Math.abs(falla / N - 0.40) < 0.04, String(falla / N));
	lista[1].loseNow = true;   // las que pierden al instante nunca se eligen por error
	let pierde = 0; for (let i = 0; i < N; i++) if (a.elegirSimple(lista) === lista[1]) pierde++;
	prueba('el error no elige jugadas que pierden al instante', pierde === 0);
}

// 7b. la escalera: cada nivel se equivoca menos que el anterior; los tres primeros llevan ayudas y los demás no
{
	const E = NIVELES.map(n => Game.NIVELES_IA[n].error);
	prueba('cada nivel falla lo mismo o menos que el anterior', E.every((e, i) => !i || e <= E[i - 1]) && E[0] > E[1] && E[1] > E[2] && E[2] > E[3], E.join(' '));
	prueba('ayudas solo hasta Aprendiz', JSON.stringify(NIVELES.filter(n => Game.nivelConAyudas(n))) === '["NOVATO","INICIADO","APRENDIZ"]' && !Game.nivelConAyudas('BALANCED'));
	prueba('quien empieza juega el primero', Game.NIVEL_INICIAL === NIVELES[0]);
}

// 8. el Aprendiz no exhuma si puede pagar
{
	const s = estadoMedio(51, 4), me = s.turn, side = Engine.side(s, me);
	for (let i = 0; i < 4; i++) { const c = side.hand.pop(); if (c) side.graveyard.push(c); }
	if (side.hand.length < 2) side.hand.push(...side.deck.splice(0, 3));
	side.mana = 20;
	const x = decidir('APRENDIZ', s);
	prueba('Aprendiz no exhuma si puede pagar', x.a.exhume.length === 0 && x.a.nextCard !== undefined);
}

// 9. victorias alternativas: los pesos llegan a todos los niveles y la valoración mejora con esquinas y marcadores propios
{
	for (const n of NIVELES) {
		const a = decidir(n, estadoMedio(61, 4)).a, w = (a._w = null, a.currentWeights());
		prueba('pesos de Nexos y Tríada en ' + n, w.nexo > 0 && w.nexo3 > 0 && w.triada > 0 && w.nexoDef > 0 && w.triadaDef > 0);
	}
	const s = estadoMedio(61, 4), me = s.turn, side = Engine.side(s, me), ia = t.createAI('LEYENDA', side.hand, s.board, s.elements);
	const val = () => Game.IANiveles.valorar(s, me, Game.VALORACION_IA, ia);
	side.triada = {horizontal: false, vertical: false, diagonal: false}; const v0 = val();
	side.triada = {horizontal: true, vertical: true, diagonal: false}; const v2 = val();
	prueba('valorar: dos marcadores propios valen más que ninguno', v2 > v0);
	for (const c of Engine.nexusCells(Game)) s.board[c] = Object.assign({}, side.hand[0], {owner: !me});
	const r = val();
	for (const c of Engine.nexusCells(Game)) s.board[c].owner = me;
	prueba('valorar: las esquinas propias valen más que las del rival', val() > r);
}

Object.assign(Game.NIVELES_IA.HECHICERO, JSON.parse(guardado).H); Object.assign(Game.NIVELES_IA.LEYENDA, JSON.parse(guardado).L);
console.log(ok + ' pruebas de niveles correctas, ' + mal + ' fallidas');
process.exit(mal ? 1 : 0);
