// PALANCAS DE EQUILIBRIO (13-nov-2026): IA contra IA sobre el motor puro con las reglas por defecto (vida 20, maná 20, sin compensación,
// todos los bonos vigentes, mazos aleatorios de 300 de maná por jugador: Engine.randomDeck con la semilla de la partida) y UNA o varias palancas
// activadas por configuración. Todas las palancas son reglas de Engine.DEFAULT_RULES, desactivadas por defecto; aquí solo se encienden para medirlas.
// Con las mismas semillas todas las configuraciones juegan los mismos mazos y el mismo azar inicial (comparación pareada).
//
// Uso: node test/palancas.js [opciones]      (npm run palancas -- [opciones])
//   --config A,B,C      configuraciones a jugar (nombres de la tabla CONFIGS; "+" combina: EM4+C8). Por defecto BASE y todas las simples.
//   --partidas N        partidas por configuración (por defecto 1500)
//   --semilla S         semilla base: la partida k usa la semilla S+k (por defecto 1)
//   --ia AZUL,ROJO     BALANCED, OFFENSIVE, DEFENSIVE, RANDOM, STRATEGIST o MONTECARLO (~2 s por jugada) (por defecto BALANCED,BALANCED); si son distintas, también
//                      el % de victorias de la azul en total, cuando inicia y cuando responde
//   --trabajos K        hilos (por defecto, los núcleos)
//   --salida DIR        carpeta de los JSON (por defecto test/resultados): palancas_<config>_<N>p_s<semilla>_<ia>.json (métricas + registro compacto por partida)
//   --etiqueta TXT      se añade al nombre de los JSON (palancas_<config>_<N>p_s<semilla>_<ia>_<TXT>.json), para no pisar series anteriores
//   --sin-json          no escribir JSON
//   --lista             imprime las configuraciones y sale
// Métricas por configuración: % de victorias de quien inicia [IC 95 Wilson, sin empates], % de partidas que acaban por vida, turnos medios por jugador,
// vida media del ganador al final (cuán ajustadas son); bola de nieve (gana quien va por delante en vida cuando ambos han jugado 10 / 15 turnos; con ventaja >= 4) y remontadas (detrás por >= 4 al turno 15 y gana).
const path = require('path'), fs = require('fs'), os = require('os');
const {Worker, isMainThread, parentPort} = require('worker_threads');
const {jugarPartida, crearPartida} = require('./partida_ia.js');

/** Palancas simples: nombre -> [descripción, reglas]. Se combinan con "+" (p. ej. EM4+C8). */
const CONFIGS = {
	BASE: ['reglas por defecto actuales (20/20, sin compensación; protección solo de la primera carta, subasta de cartas, sin regla de colocación)', {}],
	SIND: ['control: sin la regla de colocación D (0)', {SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE: 0}],
	// controles del sacrificio y de FURIA (BASE desde el 20-nov-2026 = sacrificio x1 y FURIA desactivada)
	ANT: ['control: reglas del 18-nov-2026 (sacrificio x2 solo con menos vida, FURIA floor(daño/2))', {SACRIFICE_MANA_MULTIPLIER: 2, SACRIFICE_DOUBLE_ONLY_TRAILING: true, BONUS_FURIA: true, FURIA_DAMAGE_PER_MANA: 2}],
	SAC2: ['control: sacrificio x2 para todos y FURIA floor(daño/2) (reglas anteriores al 18-nov-2026)', {SACRIFICE_MANA_MULTIPLIER: 2, SACRIFICE_DOUBLE_ONLY_TRAILING: false, BONUS_FURIA: true, FURIA_DAMAGE_PER_MANA: 2}],
	F2: ['sacrificio x1 y FURIA floor(daño/2)', {BONUS_FURIA: true, FURIA_DAMAGE_PER_MANA: 2}],
	EXP20: ['experimento del 20-nov-2026: sacrificio x1 y FURIA +1 por punto de daño', {BONUS_FURIA: true, FURIA_DAMAGE_PER_MANA: 1}],
	SACR: ['solo FURIA 1:1 (sacrificio x2 solo con menos vida, como el 18-nov)', {SACRIFICE_MANA_MULTIPLIER: 2, SACRIFICE_DOUBLE_ONLY_TRAILING: true, BONUS_FURIA: true}],
	EM2: ['quien inicia +2 de maná', {FIRST_PLAYER_EXTRA_MANA: 2}], EM4: ['+4 de maná', {FIRST_PLAYER_EXTRA_MANA: 4}], EM6: ['+6 de maná', {FIRST_PLAYER_EXTRA_MANA: 6}],
	EM8: ['+8 de maná', {FIRST_PLAYER_EXTRA_MANA: 8}], EM10: ['+10 de maná', {FIRST_PLAYER_EXTRA_MANA: 10}],
	EV1: ['quien inicia +1 de vida', {FIRST_PLAYER_EXTRA_LIFE: 1}], EV2: ['+2 de vida', {FIRST_PLAYER_EXTRA_LIFE: 2}], EV3: ['+3 de vida', {FIRST_PLAYER_EXTRA_LIFE: 3}],
	C8: ['quien inicia empieza con 8 cartas (= robar en su 1.er turno)', {FIRST_PLAYER_EXTRA_CARDS: 1}],
	D1: ['quien inicia roba en su 1.er turno (FIRST_PLAYER_DRAWS_FIRST_TURN; idéntica a C8)', {FIRST_PLAYER_DRAWS_FIRST_TURN: true}],
	S6: ['el 2.º empieza con 6 cartas', {SECOND_PLAYER_EXTRA_CARDS: -1}],
	SK: ['el 2.º tampoco roba en su 2.º turno', {SECOND_PLAYER_SKIPS_FIRST_DRAW: true}],
	MT3: ['quien inicia +1 de maná por turno en sus 3 primeros turnos', {FIRST_PLAYER_MANA_PER_TURN: 1, FIRST_PLAYER_MANA_PER_TURN_TURNS: 3}],
	MT5: ['+1 de maná por turno en sus 5 primeros turnos', {FIRST_PLAYER_MANA_PER_TURN: 1, FIRST_PLAYER_MANA_PER_TURN_TURNS: 5}],
	MT8: ['+1 de maná por turno en sus 8 primeros turnos', {FIRST_PLAYER_MANA_PER_TURN: 1, FIRST_PLAYER_MANA_PER_TURN_TURNS: 8}],
	// PRIMERA CARTA PROTEGIDA (13-nov-2026): FP = regla por defecto (la 1.ª carta del tablero no se captura el turno siguiente; igual que BASE); SINFP = control sin la regla
	FP: ['primera carta protegida (regla por defecto, FIRST_CARD_PROTECTED)', {FIRST_CARD_PROTECTED: true}],
	SINFP: ['control: sin primera carta protegida', {FIRST_CARD_PROTECTED: false}],
	// PROTECCIÓN EN SOLITARIO (24-nov-2026: activa solo para la primera carta, BASE la incluye); CONSOLO = toda la partida; SINSOLO = sin ella
	CONSOLO: ['protección en solitario en toda la partida (toda carta sola bloquea sus lados al rival un turno)', {SOLO_PROTECTION: true, SOLO_PROTECTION_FIRST_ONLY: false}],
	SINSOLO: ['control: sin protección en solitario (ni la primera carta)', {SOLO_PROTECTION: false}],
	// CASILLAS NEXO (21-nov-2026): las 4 del centro en vez de las esquinas (las Nexo siguen sin elemento: el elemento pasa a las esquinas)
	NXC: ['casillas Nexo en el centro (6, 7, 10, 11) en vez de las esquinas', {NEXUS_CELLS: [5, 6, 9, 10]}],
	// 23-nov-2026: ¡BONUS! apagado y MANÁ VOLÁTIL encendido (BASE; la OFRENDA se apagó y se reactivó el mismo día); controles
	ANTES23: ['control: reglas del 21-nov (¡BONUS! encendido, sin maná volátil; la OFRENDA ya no existe)', {BONUS_TEMPLANZA: true, VOLATILE_MANA: false}],
	ANTES24: ['control: reglas del 23-nov (maná volátil, Exhumar sin coste de vida; la OFRENDA ya no existe)', {VOLATILE_MANA: true, EXHUMAR_LIFE_COST: 0}],
	DOMATK: ['control: DOMINIO anterior al 24-nov (capturar CON tu lado A)', {DOMINIO_MODE: 'attack'}],
	EXH0: ['Exhumar sin coste de vida', {EXHUMAR_LIFE_COST: 0}],
	EXH1: ['control: Exhumar da +1 (24-nov-2026) en lugar del coste de la carta', {EXHUMAR_VALUE: 1}],
	SINNEXO: ['sin ¡NEXO!', {BONUS_NEXO: false}],
	SINBJ: ['sin ningún bono de jugada (PLUS, SUPER, ELEMENTAL, DOMINIO, HUMILLACIÓN, NEXO, COMBO); solo Exhumar y sacrificar', {BONUS_PLUS: false, BONUS_SUPER: false, BONUS_ELEMENTAL: false, BONUS_DOMINIO: false, BONUS_HUMILLACION: false, BONUS_NEXO: false, BONUS_COMBO: false}],
	SINEXH: ['sin Exhumar', {BONUS_EXHUMAR: false}],
	CONAUC: ['subasta de inicio encendida (por defecto desde el 27-nov-2026; de cartas: ai.auctionOffer)', {START_AUCTION: true}],
	AUCMANA: ['subasta de inicio con MANÁ (la anterior; ai.auctionBid)', {START_AUCTION: true, AUCTION_MODE: 'mana'}],
	SINORI: ['control: sin orientación fija por dueño (todas las cartas a 0°; la BASE la usa activa, 10-dic-2026)', {ORIENTACION_POR_DUENO: false}],
	SINAUC: ['control: sin subasta de inicio (quien empieza se sortea)', {START_AUCTION: false}],
	NC: ['la primera carta del 2.º jugador no captura', {SECOND_PLAYER_NO_CAPTURE_FIRST_TURN: true}],
	SINLB: ['control: sin ¡PRIMER GOLPE! (la BASE lo lleva desde el 15-dic-2026)', {FIRST_PLAYER_LINE_BONUS_DAMAGE: 0}],
	LD1F: ['su primera línea hace +1 de daño', {FIRST_PLAYER_LINE_BONUS_DAMAGE: 1, FIRST_PLAYER_LINE_BONUS_MODE: 'first'}],
	LD1A: ['todas sus líneas hacen +1 de daño', {FIRST_PLAYER_LINE_BONUS_DAMAGE: 1, FIRST_PLAYER_LINE_BONUS_MODE: 'all'}],
	LD1N2: ['sus 2 primeras líneas hacen +1 de daño', {FIRST_PLAYER_LINE_BONUS_DAMAGE: 1, FIRST_PLAYER_LINE_BONUS_MODE: 2}],
	LD1N3: ['sus 3 primeras líneas hacen +1 de daño', {FIRST_PLAYER_LINE_BONUS_DAMAGE: 1, FIRST_PLAYER_LINE_BONUS_MODE: 3}],
	LD1N4: ['sus 4 primeras líneas hacen +1 de daño', {FIRST_PLAYER_LINE_BONUS_DAMAGE: 1, FIRST_PLAYER_LINE_BONUS_MODE: 4}],
	LD2F: ['su primera línea hace +2 de daño', {FIRST_PLAYER_LINE_BONUS_DAMAGE: 2, FIRST_PLAYER_LINE_BONUS_MODE: 'first'}],
	FC: ['su primera carta es gratis', {FIRST_PLAYER_FIRST_CARD_FREE: true}],
	// OPCIÓN D (13-nov-2026): la 1.ª carta del 2.º jugador a distancia >= 2 de la 1.ª de quien inicia (sin la casilla contigua)
	DC: ['D chebyshev: la 1.ª carta del 2.º, a >= 1 casilla de la 1.ª de quien inicia (ni adyacente ni en diagonal)', {SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE: 2, SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC: 'chebyshev'}],
	// REGLAS DE VIDA BAJA / DE REMONTADA (13-nov-2026; ver Engine.DEFAULT_RULES). Dirección A = partidas más decididas; B = más remontadas.
	S1_10: ['A1: con vida < 10 el sacrificio da ×1 en vez de ×2', {LOW_LIFE_SACRIFICE_LIFE: 10, LOW_LIFE_SACRIFICE_MULTIPLIER: 1}],
	S1_8: ['A1b: con vida < 8 el sacrificio da ×1', {LOW_LIFE_SACRIFICE_LIFE: 8, LOW_LIFE_SACRIFICE_MULTIPLIER: 1}],
	NT10: ['A2: con vida < 10 no recibes TEMPLANZA', {LOW_LIFE_NO_TEMPLANZA_LIFE: 10}],
	NF10: ['A2b: con vida < 10 no ganas FURIA', {LOW_LIFE_NO_FURIA_LIFE: 10}],
	NE10: ['A3: con vida < 10 no puedes Exhumar', {LOW_LIFE_NO_EXHUME_LIFE: 10}],
	FF: ['B4: FURIA +1 por daño (en vez de por cada 2) si quedas con menos vida que el rival', {FURIA_TRAILING_DAMAGE_PER_MANA: 1}],
	UA6: ['B5: último aliento: con vida <= 6 tus líneas hacen +1 de daño', {LOW_LIFE_LINE_BONUS_LIFE: 7, LOW_LIFE_LINE_BONUS_DAMAGE: 1}],
	UA10: ['B5b: con vida < 10 tus líneas hacen +1 de daño', {LOW_LIFE_LINE_BONUS_LIFE: 10, LOW_LIFE_LINE_BONUS_DAMAGE: 1}],
	UA10D2: ['B5d: con vida < 10 tus líneas hacen +2 de daño', {LOW_LIFE_LINE_BONUS_LIFE: 10, LOW_LIFE_LINE_BONUS_DAMAGE: 2}],
	UA14: ['B5e: con vida < 14 tus líneas hacen +1 de daño', {LOW_LIFE_LINE_BONUS_LIFE: 14, LOW_LIFE_LINE_BONUS_DAMAGE: 1}],
	UAX3: ['B5c: último aliento: con vida <= 6 el sacrificio da ×3', {LOW_LIFE_SACRIFICE_LIFE: 7, LOW_LIFE_SACRIFICE_MULTIPLIER: 3}],
	EX2: ['B6: con vida < 10 puedes Exhumar 2 veces por turno', {LOW_LIFE_EXHUME_LIFE: 10, LOW_LIFE_EXHUME_PER_TURN: 2}],
	LT6: ['B7a: si vas ganando por >= 6 de vida no recibes TEMPLANZA', {LEADER_NO_TEMPLANZA_LEAD: 6}],
	LC6: ['B7b: si vas ganando por >= 6 de vida tu COMBO no da maná', {LEADER_NO_COMBO_LEAD: 6}],
	RZ4: ['B8: rezagado: si empiezas tu turno con >= 4 de vida menos que el rival, +1 de maná', {TRAILING_MANA_LEAD: 4, TRAILING_MANA: 1}],
	DM: ['D manhattan: solo prohibida la adyacencia ortogonal (la diagonal vale)', {SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE: 2, SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC: 'manhattan'}]
};
/** Reglas de una configuración (nombres con "+" combinan palancas). null si no existe. */
function reglasDe(nombre) {
	const r = {};
	for (const p of nombre.split('+')) { if (!CONFIGS[p]) return null; Object.assign(r, CONFIGS[p][1]); }
	return r;
}
const describe = nombre => nombre.split('+').map(p => CONFIGS[p] ? CONFIGS[p][0] : p).join(' + ');
const HITOS = [10, 15];   // "turno N" = ambos jugadores han jugado N turnos
// Curva «¿cuándo se decide?» (20-nov-2026): diferencia de vida en cada turno 1..CURVA_MAX (registro, posición 11) y tabla en estos turnos
const CURVA_MAX = 30, CURVA = [3, 5, 8, 10, 12, 15, 18, 20];

// ------------------------------------------------------------------ hilo de trabajo
if (!isMainThread) {
	const t = require('./motor.js')();
	const {Engine, Game} = t;
	const defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
	// observa la 1.ª jugada de cada jugador (solo mira: no cambia el azar): casilla de la 1.ª carta de quien inicia (pos1), casilla y capturas de la 1.ª del 2.º
	// (pos2, caps2) y cuántas casillas vacías le prohibía la opción D (nProh; 0 sin D). Se guardan en el registro compacto, posiciones 6..9.
	let obs = null;
	const playTurn0 = Engine.playTurn;
	Engine.playTurn = function(s, index, position) {
		if (!obs) return playTurn0.call(Engine, s, index, position);
		const primera = (s.turn === s.first && !s.firstCardPlaced), segunda = (s.turn !== s.first && !s.secondCardPlaced && s.firstCardPlaced);
		const r = Engine.firstCardRestriction(s);
		const out = playTurn0.call(Engine, s, index, position);
		if (primera) obs.pos1 = position;
		if (segunda) { obs.pos2 = position; obs.caps2 = out.events.filter(e => e.type === 'capture').length; obs.nProh = r ? r.forbidden.length : 0; }
		return out;
	};
	parentPort.on('message', tarea => {
		if (tarea.fin) process.exit(0);
		for (const k of Object.keys(defecto)) Game[k] = JSON.parse(JSON.stringify(defecto[k]));
		Object.assign(Game, tarea.reglas);
		Game.CARDS_TO_WIN = Game.START_LIFE;
		const recs = [];
		for (let k = tarea.desde; k < tarea.hasta; k++) {
			const s = crearPartida(t, tarea.semilla + k);
			obs = {pos1: -1, pos2: -1, caps2: 0, nProh: 0};
			jugarPartida(t, s, tarea.ia[0], tarea.ia[1], {registro: true});
			const o = obs; obs = null;
			const w = Engine.winner(s), serie = s.reg.serie;
			// ventaja de vida (azul - rojo) cuando ambos han jugado N turnos, RESTANDO la vida inicial de cada uno (así la vida extra de quien inicia no cuenta como ir por delante: mide el daño neto); null si la partida acabó antes
			const difEn = N => (serie.length > 2 * N - 1 && s.player.turns + s.opponent.turns > 2 * N) ? (serie[2 * N - 1][0] - s.player.startLife) - (serie[2 * N - 1][1] - s.opponent.startLife) : null;
			const dif = HITOS.map(difEn), curva = [];
			for (let N = 1; N <= CURVA_MAX; N++) { const d = difEn(N); if (d === null) break; curva.push(d); }
			recs.push([s.first === Engine.PLAYER ? 0 : 1, w > 0 ? 0 : w < 0 ? 1 : -1, s.loseReason === 'cards' ? 'c' : (s.loseReason === 'hand' || s.loseReason === 'moves') ? 'h' : s.loseReason === 'mana' ? 'm' : s.loseReason === 'deck' ? 'd' : 'v',
				s.player.turns + s.opponent.turns].concat(dif, [o.pos1, o.pos2, o.caps2, o.nProh, w === 0 ? null : Engine.life(s, w > 0 ? Engine.PLAYER : Engine.OPPONENT), curva]));
		}
		parentPort.postMessage({id: tarea.id, nombre: tarea.nombre, desde: tarea.desde, recs});
	});
	return;
}

// ------------------------------------------------------------------ estadística
function wilson(x, n) {
	if (n === 0) return [NaN, NaN, NaN];
	const z = 1.96, p = x / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
	return [100 * p, 100 * (c - m), 100 * (c + m)];
}
const media = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
/** Métricas a partir de los registros compactos [ini, ganador, motivo, plies, dif10, dif15] (0 = azul, 1 = rojo, -1 empate). */
function analiza(recs) {
	const n = recs.length, dec = recs.filter(r => r[1] >= 0), M = {partidas: n, empates: n - dec.length};
	const [p, lo, hi] = wilson(dec.filter(r => r[1] === r[0]).length, dec.length);
	M.pInicia = p; M.ic95 = [lo, hi]; M.victoriasInicia = dec.filter(r => r[1] === r[0]).length; M.decididas = dec.length;
	{   // victorias de la IA azul (útil con --ia distintas): en total, cuando inicia y cuando responde
		const az = d => { const [q, a, b] = wilson(d.filter(r => r[1] === 0).length, d.length); return {pct: q, ic95: [a, b], n: d.length}; };
		M.azul = {total: az(dec), inicia: az(dec.filter(r => r[0] === 0)), responde: az(dec.filter(r => r[0] === 1))};
	}
	M.finVida = 100 * recs.filter(r => r[2] === 'v').length / n;
	M.finMano = 100 * recs.filter(r => r[2] === 'h').length / n; M.finMana = 100 * recs.filter(r => r[2] === 'm').length / n; M.finCartas = 100 * recs.filter(r => r[2] === 'c').length / n; M.finMazo = 100 * recs.filter(r => r[2] === 'd').length / n;
	M.turnosPorJugador = media(recs.map(r => r[3])) / 2;
	{   // vida del ganador al final (10 = registro): cuán ajustadas son las partidas
		const v = dec.filter(r => r.length > 10 && r[10] !== null && r[10] !== undefined).map(r => r[10]);
		M.vidaGanador = {media: media(v), pctMenosDe5: 100 * v.filter(x => x < 5).length / Math.max(1, v.length), pctMasDe12: 100 * v.filter(x => x > 12).length / Math.max(1, v.length)};
	}
	M.nieve = {};
	HITOS.forEach((N, i) => {
		const vivas = dec.filter(r => r[4 + i] !== null);
		const delante = (minV) => { let g = 0, tot = 0; for (const r of vivas) { const d = r[4 + i]; if (Math.abs(d) < minV) continue; tot++; if ((d > 0 ? 0 : 1) === r[1]) g++; } return {n: tot, gana: g, pct: wilson(g, tot)[0], ic95: wilson(g, tot).slice(1)}; };
		M.nieve[N] = {alcanzan: vivas.length, delante: delante(1), delante4: delante(4)};
	});
	{   // remontadas: detrás por >= 4 al turno 15 y gana
		const i = HITOS.indexOf(15), vivas = dec.filter(r => r[4 + i] !== null);
		let con = 0, rem = 0; for (const r of vivas) { const d = r[4 + i]; if (Math.abs(d) >= 4) { con++; if ((d > 0 ? 1 : 0) === r[1]) rem++; } }
		M.remontada15 = {alcanzan: vivas.length, conVentaja: con, remontadas: rem, pct: wilson(rem, con)[0], ic95: wilson(rem, con).slice(1), pctDeLasQueAlcanzan: 100 * rem / Math.max(1, vivas.length)};
	}
	// ¿cuándo se decide? (registro 11: dif. de vida azul-rojo en cada turno): en el turno N, % que gana quien va por delante (cualquier ventaja / >= 4),
	// % de partidas vivas con ventaja >= 4 y remontadas (detrás por >= 4 y gana)
	M.curva = {};
	for (const N of CURVA) {
		const vivas = dec.filter(r => Array.isArray(r[11]) && r[11].length >= N);
		let tot = 0, g = 0, tot4 = 0, g4 = 0;
		for (const r of vivas) { const d = r[11][N - 1], lider = d > 0 ? 0 : 1; if (d !== 0) { tot++; if (lider === r[1]) g++; } if (Math.abs(d) >= 4) { tot4++; if (lider === r[1]) g4++; } }
		M.curva[N] = {alcanzan: vivas.length, pctAlcanzan: 100 * vivas.length / Math.max(1, dec.length), lider: wilson(g, tot)[0], lider4: wilson(g4, tot4)[0],
			ventaja4Pct: 100 * tot4 / Math.max(1, vivas.length), remontadas4: tot4 - g4, remontada4Pct: wilson(tot4 - g4, tot4)[0]};
	}
	// primera jugada de cada bando (registros 6..9: casilla de la 1.ª carta de quien inicia, casilla y capturas de la 1.ª del 2.º, casillas prohibidas por D)
	const con = recs.filter(r => r.length > 9 && r[6] >= 0 && r[7] >= 0);
	if (con.length) {
		const N = 4, dist = (a, b, met) => { const dr = Math.abs(Math.floor(a / N) - Math.floor(b / N)), dc = Math.abs(a % N - b % N); return met === 'm' ? dr + dc : Math.max(dr, dc); };
		const clase = p => [0, 3, 12, 15].includes(p) ? 'esquina' : [5, 6, 9, 10].includes(p) ? 'centro' : 'borde';
		const P = {n: con.length, aperturaPct: {}, pInicia: {}, adyChebyshevPct: 100 * con.filter(r => dist(r[6], r[7], 'c') < 2).length / con.length,
			adyManhattanPct: 100 * con.filter(r => dist(r[6], r[7], 'm') < 2).length / con.length, distMediaChebyshev: media(con.map(r => dist(r[6], r[7], 'c'))),
			capturas2: media(con.map(r => r[8])), capturaAlgo2Pct: 100 * con.filter(r => r[8] > 0).length / con.length, prohibidasMedia: media(con.map(r => r[9])), aperturaCasilla: new Array(16).fill(0)};
		for (const c of ['esquina', 'borde', 'centro']) {
			const g = con.filter(r => clase(r[6]) === c), d = g.filter(r => r[1] >= 0);
			P.aperturaPct[c] = 100 * g.length / con.length; P.pInicia[c] = d.length ? wilson(d.filter(r => r[1] === r[0]).length, d.length)[0] : NaN; P.pIniciaN = P.pIniciaN || {}; P.pIniciaN[c] = d.length;
		}
		for (const r of con) P.aperturaCasilla[r[6]]++;
		M.primera = P;
	}
	return M;
}

// ------------------------------------------------------------------ programa principal
function parseArgs() {
	const o = {partidas: 1500, semilla: 1, ia: ['BALANCED', 'BALANCED'], trabajos: Math.max(1, os.cpus().length), salida: path.join(__dirname, 'resultados'), json: true, config: null, lista: false, etiqueta: ''};
	const a = process.argv.slice(2);
	for (let i = 0; i < a.length; i++) {
		const sig = () => a[++i];
		if (a[i] === '--partidas') o.partidas = +sig(); else if (a[i] === '--semilla') o.semilla = +sig();
		else if (a[i] === '--ia') o.ia = sig().split(','); else if (a[i] === '--trabajos') o.trabajos = +sig();
		else if (a[i] === '--salida') o.salida = sig(); else if (a[i] === '--sin-json') o.json = false;
		else if (a[i] === '--etiqueta') o.etiqueta = sig(); else if (a[i] === '--config') o.config = sig().split(','); else if (a[i] === '--lista') o.lista = true;
		else { console.error('opción desconocida: ' + a[i]); process.exit(2); }
	}
	return o;
}
const f = (x, d) => Number.isFinite(x) ? x.toFixed(d === undefined ? 1 : d) : '-';
const ic = a => `[${f(a[0])}-${f(a[1])}]`;

async function main() {
	const P = parseArgs();
	if (P.lista) { for (const k of Object.keys(CONFIGS)) console.log(k.padEnd(6) + CONFIGS[k][0]); return; }
	const nombres = P.config || Object.keys(CONFIGS).filter(k => k !== 'D1' && !/^LD1N/.test(k));
	for (const nm of nombres) if (reglasDe(nm) === null) { console.error('configuración desconocida: ' + nm); process.exit(2); }
	const TROZO = Math.max(1, Math.min(100, Math.ceil(P.partidas / P.trabajos))), tareas = [], recs = {};   // trozos más pequeños si hay pocas partidas (IAs lentas)
	for (const nm of nombres) { recs[nm] = new Array(P.partidas); for (let d = 0; d < P.partidas; d += TROZO) tareas.push({id: tareas.length, nombre: nm, reglas: reglasDe(nm), desde: d, hasta: Math.min(P.partidas, d + TROZO), semilla: P.semilla, ia: P.ia}); }
	console.log(`Palancas de equilibrio: ${P.ia.join(' vs ')}, ${P.partidas} partidas por configuración (semillas ${P.semilla}..${P.semilla + P.partidas - 1}), ${nombres.length} configuraciones, ${P.trabajos} hilo(s).`);
	const t0 = Date.now(), pendientes = tareas.slice(), restantes = {}; let hechas = 0;
	for (const nm of nombres) restantes[nm] = Math.ceil(P.partidas / TROZO);
	const resultados = [];
	await new Promise(resolve => {
		let vivos = 0;
		const lanza = w => {
			const tk = pendientes.shift();
			if (!tk) { w.postMessage({fin: true}); return; }
			w.postMessage(tk);
		};
		for (let i = 0; i < P.trabajos; i++) {
			const w = new Worker(__filename); vivos++;
			w.on('message', m => {
				for (let j = 0; j < m.recs.length; j++) recs[m.nombre][m.desde + j] = m.recs[j];
				hechas++; restantes[m.nombre]--;
				if (restantes[m.nombre] === 0) {
					const M = analiza(recs[m.nombre]); resultados.push({nombre: m.nombre, M});
					console.log(`  ${m.nombre.padEnd(10)} inicia ${f(M.pInicia)} % ${ic(M.ic95)}  | fin por vida ${f(M.finVida)} % (sin jugadas ${f(M.finMano)}, maná ${f(M.finMana)}, mazo ${f(M.finMazo)}, sin cartas ${f(M.finCartas)}) | ${f(M.turnosPorJugador)} turnos/jug | ${((Date.now() - t0) / 1000).toFixed(0)} s (${hechas}/${tareas.length} trozos)`);
						if (P.ia[0] !== P.ia[1]) console.log(`  ${''.padEnd(10)} ${P.ia[0]} (azul) gana ${f(M.azul.total.pct)} % ${ic(M.azul.total.ic95)} | si inicia ${f(M.azul.inicia.pct)} % ${ic(M.azul.inicia.ic95)} (n ${M.azul.inicia.n}) | si responde ${f(M.azul.responde.pct)} % ${ic(M.azul.responde.ic95)} (n ${M.azul.responde.n})`);
					if (P.json) {
						fs.mkdirSync(P.salida, {recursive: true});
						const arch = path.join(P.salida, `palancas_${m.nombre}_${P.partidas}p_s${P.semilla}_${P.ia.map(x => x.slice(0, 3).toLowerCase()).join('-')}${P.etiqueta ? '_' + P.etiqueta : ''}.json`);
						fs.writeFileSync(arch, JSON.stringify({configuracion: m.nombre, descripcion: describe(m.nombre), reglas: reglasDe(m.nombre), ia: {azul: P.ia[0], rojo: P.ia[1]}, partidas: P.partidas, semillaBase: P.semilla,
							hitos: HITOS, formatoRegistros: '[iniciaAzul(0 azul,1 rojo), ganador(0 azul,1 rojo,-1 empate), motivo(v vida,h mano,m maná,c cartas), plies, difVida(azul-rojo, descontada la vida inicial) turno 10, turno 15 (null = acabó antes), casilla 1.ª carta de quien inicia, casilla 1.ª carta del 2.º, capturas de esa carta, casillas vacías prohibidas por la opción D, vida del ganador al final (null = empate), dif. de vida azul-rojo en cada turno 1..' + CURVA_MAX + ' mientras siga la partida]', metricas: M, registros: recs[m.nombre]}));
					}
				}
				lanza(w);
			});
			w.on('exit', () => { if (--vivos === 0) resolve(); });
			w.on('error', e => { console.error(e); process.exit(1); });
			lanza(w);
		}
	});
	// tabla final en el orden pedido
	console.log('\nconfig    | inicia % [IC 95]       | fin vida % | turnos/jug | delante t10 % | delante t15 % | delante>=4 t15 % | remontada>=4 t15 %  | vida ganador | descripción');
	for (const nm of nombres) {
		const M = resultados.find(r => r.nombre === nm).M, n10 = M.nieve[10], n15 = M.nieve[15], r = M.remontada15;
		console.log(nm.padEnd(10) + `| ${f(M.pInicia).padStart(5)} ${ic(M.ic95).padEnd(13)} | ${f(M.finVida).padStart(10)} | ${f(M.turnosPorJugador).padStart(10)} | ${f(n10.delante.pct).padStart(13)} | ${f(n15.delante.pct).padStart(13)} | ${f(n15.delante4.pct).padStart(16)} | ${f(r.pct).padStart(6)} (${r.remontadas}/${r.conVentaja})`.padEnd(22) + ` | ${f(M.vidaGanador.media).padStart(6)} | ${describe(nm)}`);
	}
	console.log('\nprimera jugada | apertura de quien inicia: esquina/borde/centro % (gana quien inicia %) | 1.ª del 2.º: adyacente cheb. % / manh. %, capturas, casillas prohibidas');
	for (const nm of nombres) {
		const M = resultados.find(r => r.nombre === nm).M, P = M.primera; if (!P) continue;
		console.log(nm.padEnd(10) + ['esquina', 'borde', 'centro'].map(c => `${c} ${f(P.aperturaPct[c], 0)} (${f(P.pInicia[c], 0)})`).join(' | ') + ` | ady ${f(P.adyChebyshevPct)} / ${f(P.adyManhattanPct)} | capt ${f(P.capturas2, 2)} | prohib ${f(P.prohibidasMedia, 1)}`);
	}
	console.log('\n¿cuándo se decide? turno N (ambos jugaron N): gana quien va delante % | ... con ventaja >= 4 % | remontadas (detrás >= 4 y gana) % | partidas que siguen vivas %');
	console.log('config    | ' + CURVA.map(N => ('t' + N).padEnd(23)).join('| '));
	for (const nm of nombres) {
		const C = resultados.find(r => r.nombre === nm).M.curva;
		console.log(nm.padEnd(10) + '| ' + CURVA.map(N => { const c = C[N]; return `${f(c.lider, 0)}/${f(c.lider4, 0)}/${f(c.remontada4Pct, 0)} v${f(c.pctAlcanzan, 0)}`.padEnd(23); }).join('| '));
	}
	console.log(`\ntiempo total ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
main();
