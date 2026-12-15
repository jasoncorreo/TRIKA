// Simulación de los BONOS DE MANÁ (spec_bonos.md) con MAZOS ALEATORIOS (Node, sin dependencias): equilibrio, maná por bono,
// "bola de nieve" (¿quien va por delante gana más?), remontadas, ablación (todos los bonos menos uno) y conflictos.
// Reutiliza el bucle de partida de test/partida_ia.js (IA contra IA sobre el motor puro, con el registro `opts.registro`) y
// el mazo aleatorio de equilibrio.js (sin repetidas, maná <= MAX_DECK_MANA = 300). Las reglas son las del motor
// (Engine.DEFAULT_RULES: vida 20, maná 20, sin bonus de maná ni de vida para quien inicia; las configuraciones del bonus de carta PRIMERO_* cambian FIRST_PLAYER_CARD_BONUS*) con cada bono encendido o apagado (BONUS_<NOMBRE>).
// Con la misma semilla y las mismas opciones el resultado es idéntico (no depende del número de hilos); las mismas
// semillas dan los mismos mazos y el mismo azar inicial en todas las configuraciones (comparación pareada en los mazos).
//
// Uso: node test/bonos.js [opciones]      (también: npm run bonos -- [opciones])
//   Qué configuraciones jugar (por defecto A, B, C y D):
//   --config LISTA      nombres separados por comas: BASE (A), TODOS (B, los 13 bonos), SIN_<BONO> (C, uno de la lista de abajo),
//                       TODOS_COMBO_MAX2 (D) y DEFECTO (E = las reglas por defecto del motor: TODOS menos DOMINIO y MATAGIGANTES,
//                       desactivados desde el 12-nov-2026; con EXHUMAR_PER_TURN 1); también los alias A, B, C
//                       (= la ablación completa), D y E. Ej.: --config A,B,SIN_FURIA. Los límites por turno salen del motor en todas.
//                       Bonificador de quien inicia (con las reglas por defecto): SIN_PRIMERO (control, sin bonus), PRIMERO_T0 (toda la partida),
//                       PRIMERO_T1, PRIMERO_T3, ... (solo los N primeros turnos propios de quien inicia), PRIMERO_T<N>_SINTOPE (sin tope de 10) y PRIMERO_V<K>_T<N> (bonus +K).
//                       Modo nuevo (13-nov-2026, el de las reglas por defecto): PRIMERO_CARTA (solo la primera carta, +1 que persiste), PRIMERO_CARTA_PIERDE (la carta capturada pierde el +1), PRIMERO_CARTA_SINTOPE.
//                       Las PRIMERO_T* usan el modo de ayer (FIRST_PLAYER_CARD_BONUS_MODE all_cards_attack).
//                       Ej.: --config SIN_PRIMERO,PRIMERO_CARTA,PRIMERO_T0 --partidas 2000
//   --sin B1,B2         configuración extra: TODOS menos esos bonos (nombre TODOS_SIN_B1_B2)
//   --solo B1,B2        configuración extra: SOLO esos bonos encendidos, el resto apagado (nombre SOLO_B1_B2)
//   --combo-max N       COMBO_MAX de las configuraciones TODOS/SIN/SOLO extra (por defecto sin tope)
//   Bonos (13): PLUS SUPER ULTRA(multiplicador) ELEMENTAL DOMINIO HUMILLACION NEXO COMBO FURIA EXHUMAR TEMPLANZA (OFRENDA eliminada el 27-nov-2026).
//   BASE (A) = solo PLUS, SUPER y COMBO (los bonos de antes; el ELEMENTAL antiguo ya no existe: va apagado).
//   Partidas:
//   --partidas N        partidas por configuración A, B, D y las extra (por defecto 1500)
//   --partidas-abl N    partidas por configuración de la ablación C (por defecto 1500; las mismas semillas que B)
//   --semilla S         semilla base: la partida k usa la semilla S+k (por defecto 1)
//   --ia AZUL,ROJO      perfiles de IA: BALANCED, OFFENSIVE, DEFENSIVE o RANDOM (por defecto BALANCED,BALANCED)
//   --max-mana M        maná máximo del mazo (por defecto 300)
//   --trabajos K        hilos de trabajo (por defecto, los núcleos de la CPU)
//   Análisis de la bola de nieve:
//   --hitos 5,10,15,20  "turno N" = momento en que AMBOS han jugado N turnos (el 2.º jugador acaba su turno N): se mira la
//                       vida/maná de ese instante en las partidas que siguen sin decidirse después
//   --remontada T,V     remontada = quien iba detrás en vida por >= V al turno T y gana (por defecto 15,4)
//   --grande G          jugada "grande" = >= G de maná en bonos de la jugada (por defecto 6)
//   Salida:
//   --salida DIR        carpeta de los JSON (por defecto test/resultados; un archivo por configuración: bonos_<NOMBRE>_<N>p_s<semilla>.json)
//   --series            guarda también la serie por turno de cada partida (vida y maná de ambos; archivo aparte *_series.json)
//   --series-de LISTA   igual, pero solo de esas configuraciones (nombre o letra: A, B, ...), p. ej. --series-de A,B (los archivos pesan ~1,5 MB cada 3000 partidas)
//   --sin-json          no escribir JSON
//   --analizar          NO juega: lee los bonos_*.json de la carpeta de salida (misma semilla y IA) e imprime el informe completo
//                       (resumen, maná por bono, bola de nieve A vs B, ablación, conflictos). Sirve para juntar tandas.
//   --silencio          en la partida no imprime el informe, solo el progreso
const path = require('path'), fs = require('fs'), os = require('os');
const {Worker, isMainThread, parentPort} = require('worker_threads');
const {jugarPartida, crearPartida, BONOS_JUGADA, BONOS_RECURSO, TODOS_BONOS} = require('./partida_ia.js');

const CONMUTABLES = TODOS_BONOS.concat(['PLUS', 'SUPER']).filter((x, i, a) => a.indexOf(x) === i);   // 13 bonos con regla BONUS_<NOMBRE>
const ABLACION = ['ULTRA', 'ELEMENTAL', 'DOMINIO', 'HUMILLACION', 'NEXO', 'COMBO', 'FURIA', 'EXHUMAR', 'TEMPLANZA'];
const BASE_ACTIVOS = ['PLUS', 'SUPER', 'COMBO'];
const NUEVOS = ['TRIADA', 'ESCALERA', 'ESPEJO', 'VENGANZA', 'VINCULO', 'ASEDIO', 'RACHA', 'UMBRAL'];
const DEFECTO_ACTIVOS = CONMUTABLES.filter(b => b !== 'DOMINIO' && b !== 'ULTRA' && !NUEVOS.includes(b));   // = Engine.DEFAULT_RULES (BONUS_DOMINIO y BONUS_MATAGIGANTES en false)

/** Reglas (solo los BONUS_* y COMBO_MAX) de una configuración: `activos` = bonos encendidos. */
function reglasDe(activos, comboMax) {
	const r = {};
	for (const b of CONMUTABLES) r['BONUS_' + b] = activos.includes(b);
	r.COMBO_MAX = comboMax === undefined ? null : comboMax;
	return r;
}
function configuracion(nombre, p) {
	const todos = CONMUTABLES;
	if (nombre === 'BASE' || nombre === 'A') return {nombre: 'BASE', rol: 'A', activos: BASE_ACTIVOS, reglas: reglasDe(BASE_ACTIVOS)};
	if (nombre === 'TODOS' || nombre === 'B') return {nombre: 'TODOS', rol: 'B', activos: todos, reglas: reglasDe(todos)};
	if (nombre === 'DEFECTO' || nombre === 'E') return {nombre: 'DEFECTO', rol: 'E', activos: DEFECTO_ACTIVOS, reglas: reglasDe(DEFECTO_ACTIVOS)};
	if (nombre === 'TODOS_COMBO_MAX2' || nombre === 'D') return {nombre: 'TODOS_COMBO_MAX2', rol: 'D', activos: todos, reglas: reglasDe(todos, 2)};
	// Bonificador de carta de quien inicia (FIRST_PLAYER_CARD_BONUS, 12-nov-2026), con todos los bonos vigentes (= DEFECTO):
	// PRIMERO_T<N> = +1 en los primeros N turnos propios de quien inicia (T0 = toda la partida; tope 10), PRIMERO_T<N>_SINTOPE = sin tope (CAP null), PRIMERO_V<K>_T<N> = bonus +K (exploración),
	// SIN_PRIMERO = sin bonus (FIRST_PLAYER_CARD_BONUS 0, el control).
	// PRIMERO_CARTA (13-nov-2026, modo "first_card", el de las reglas por defecto): solo la primera carta de quien inicia, +1 que persiste en el tablero
	// (PRIMERO_CARTA_PIERDE: la carta capturada pierde el +1, KEEP_ON_CAPTURE false; PRIMERO_CARTA_SINTOPE: sin tope). Las PRIMERO_T* son el modo de ayer ("all_cards_attack").
	if (nombre === 'PRIMERO_CARTA') return {nombre, rol: 'X', activos: DEFECTO_ACTIVOS, reglas: Object.assign(reglasDe(DEFECTO_ACTIVOS), {FIRST_PLAYER_CARD_BONUS: 1, FIRST_PLAYER_CARD_BONUS_MODE: 'first_card'})};
	if (nombre === 'PRIMERO_CARTA_PIERDE') return {nombre, rol: 'X', activos: DEFECTO_ACTIVOS, reglas: Object.assign(reglasDe(DEFECTO_ACTIVOS), {FIRST_PLAYER_CARD_BONUS: 1, FIRST_PLAYER_CARD_BONUS_MODE: 'first_card', FIRST_PLAYER_CARD_BONUS_KEEP_ON_CAPTURE: false})};
	if (nombre === 'PRIMERO_CARTA_SINTOPE') return {nombre, rol: 'X', activos: DEFECTO_ACTIVOS, reglas: Object.assign(reglasDe(DEFECTO_ACTIVOS), {FIRST_PLAYER_CARD_BONUS: 1, FIRST_PLAYER_CARD_BONUS_MODE: 'first_card', FIRST_PLAYER_CARD_BONUS_CAP: null})};
	if (nombre === 'SIN_PRIMERO') return {nombre, rol: 'X', activos: DEFECTO_ACTIVOS, reglas: Object.assign(reglasDe(DEFECTO_ACTIVOS), {FIRST_PLAYER_CARD_BONUS: 0})};
	const pr = /^PRIMERO(?:_V(\d+))?_T(\d+)(_SINTOPE)?$/.exec(nombre);
	if (pr) return {nombre, rol: 'X', activos: DEFECTO_ACTIVOS, reglas: Object.assign(reglasDe(DEFECTO_ACTIVOS), {FIRST_PLAYER_CARD_BONUS: pr[1] ? +pr[1] : 1, FIRST_PLAYER_CARD_BONUS_MODE: 'all_cards_attack', FIRST_PLAYER_CARD_BONUS_TURNS: +pr[2], FIRST_PLAYER_CARD_BONUS_CAP: pr[3] ? null : 10})};
	const m = /^SIN_(.+)$/.exec(nombre);
	if (m && ABLACION.includes(m[1])) { const a = todos.filter(x => x !== m[1]); return {nombre, rol: 'C', quitado: m[1], activos: a, reglas: reglasDe(a)}; }
	return null;
}

// ------------------------------------------------------------------ hilo de trabajo
if (!isMainThread) {
	const t = require('./motor.js')();
	const {Engine, Game} = t;
	const defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
	parentPort.on('message', tarea => {
		if (tarea.fin) process.exit(0);
		// reglas por defecto del motor + las de la configuración (cada tarea parte de cero)
		for (const k of Object.keys(defecto)) Game[k] = JSON.parse(JSON.stringify(defecto[k]));
		Object.assign(Game, tarea.reglas);
		Game.CARDS_TO_WIN = Game.START_LIFE;
		const recs = [];
		for (let k = tarea.desde; k < tarea.hasta; k++) {
			const semilla = tarea.semilla + k;
			Game.MAX_DECK_MANA = tarea.maxMana;
			const s = crearPartida(t, semilla);
			jugarPartida(t, s, tarea.ia[0], tarea.ia[1], {registro: true});
			const w = Engine.winner(s);
			recs.push({k, semilla, ini: s.first === Engine.PLAYER ? 0 : 1, w: w > 0 ? 0 : w < 0 ? 1 : null,
				mot: s.loseReason === 'cards' ? 'cartas' : s.loseReason === 'hand' ? 'mano' : s.loseReason === 'moves' ? 'sin jugadas' : s.loseReason === 'mana' ? 'maná' : 'vida',
				pl: s.player.turns + s.opponent.turns, cem: s.player.graveyard.length + s.opponent.graveyard.length,
				mazoRest: [s.player.deck.length, s.opponent.deck.length], llenos: s.fullBoardCount, reg: s.reg});
		}
		parentPort.postMessage({id: tarea.id, nombre: tarea.nombre, desde: tarea.desde, recs});
	});
	return;
}

// ------------------------------------------------------------------ estadística
function wilson(x, n) {
	if (n === 0) return [NaN, NaN, NaN];
	const z = 1.96, p = x / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
	return [p, c - m, c + m];
}
const media = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
function pearson(xs, ys) {
	const n = xs.length; if (n < 3) return NaN;
	const mx = media(xs), my = media(ys); let sxy = 0, sxx = 0, syy = 0;
	for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
	return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}
/** IC 95 % de r (transformación de Fisher). */
function icR(r, n) { if (!(n > 3) || !Number.isFinite(r)) return [NaN, NaN]; const z = Math.atanh(r), e = 1.96 / Math.sqrt(n - 3); return [Math.tanh(z - e), Math.tanh(z + e)]; }
/** Diferencia de dos proporciones (x1/n1 - x2/n2) con z (muestras independientes: conservador, los mazos son pareados). */
function difProp(x1, n1, x2, n2) {
	const p1 = x1 / n1, p2 = x2 / n2, se = Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
	return {d: p1 - p2, se, z: se > 0 ? (p1 - p2) / se : 0, ic: [p1 - p2 - 1.96 * se, p1 - p2 + 1.96 * se]};
}
const se95 = (xs) => { const n = xs.length; if (n < 2) return NaN; const m = media(xs); return 1.96 * Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1) / n); };

// ------------------------------------------------------------------ análisis de una configuración
/** Métricas de una configuración a partir de sus registros por partida. */
function analiza(recs, P) {
	const n = recs.length, M = {partidas: n};
	const dec = recs.filter(r => r.w !== null);
	const gana = r => r.w;   // 0 azul, 1 rojo
	// --- equilibrio
	const ini = dec.filter(r => r.w === r.ini).length;
	const [p, lo, hi] = wilson(ini, dec.length);
	M.empates = n - dec.length; M.victoriasInicia = ini; M.porcentajeInicia = 100 * p; M.ic95Inicia = [100 * lo, 100 * hi];
	M.motivos = {};
	for (const m of ['vida', 'mano', 'cartas', 'maná']) M.motivos[m] = 100 * recs.filter(r => r.mot === m).length / n;
	M.plies = media(recs.map(r => r.pl)); M.pliesIC = se95(recs.map(r => r.pl));
	M.turnosPorJugador = M.plies / 2;
	M.pliesMediana = recs.map(r => r.pl).sort((a, b) => a - b)[Math.floor(n / 2)];
	M.llenosPorPartida = media(recs.map(r => r.llenos));
	// --- maná y veces por bono
	const idx = (r, quien) => quien === 'gan' ? r.w : quien === 'per' ? 1 - r.w : quien === 'ini' ? r.ini : 1 - r.ini;
	M.bonos = {};
	let jugadasTotal = 0, turnosIniciados = 0;
	for (const r of recs) { jugadasTotal += r.reg.jugadas[0] + r.reg.jugadas[1]; turnosIniciados += r.reg.turnosIniciados[0] + r.reg.turnosIniciados[1]; }
	for (const b of TODOS_BONOS) {
		const o = {};
		const sum = (lista, campo, quien) => media(lista.map(r => r.reg.bonos[b][campo][idx(r, quien)]));
		o.manaGanador = sum(dec, 'mana', 'gan'); o.manaPerdedor = sum(dec, 'mana', 'per');
		o.manaInicia = sum(dec, 'mana', 'ini'); o.manaSegundo = sum(dec, 'mana', 'seg');
		o.vecesGanador = sum(dec, 'veces', 'gan'); o.vecesPerdedor = sum(dec, 'veces', 'per');
		o.manaPorPartida = media(recs.map(r => r.reg.bonos[b].mana[0] + r.reg.bonos[b].mana[1]));
		o.vecesPorPartida = media(recs.map(r => r.reg.bonos[b].veces[0] + r.reg.bonos[b].veces[1]));
		o.vecesPorPartidaIC = se95(recs.map(r => r.reg.bonos[b].veces[0] + r.reg.bonos[b].veces[1]));
		o.partidasConBono = 100 * recs.filter(r => r.reg.bonos[b].veces[0] + r.reg.bonos[b].veces[1] > 0).length / n;
		o.manaMedioPorVez = o.vecesPorPartida > 0 ? o.manaPorPartida / o.vecesPorPartida : null;
		if (BONOS_JUGADA.includes(b)) o.porcentajeJugadas = 100 * o.vecesPorPartida * n / jugadasTotal;
		M.bonos[b] = o;
	}
	M.manaBonosJugadaPorPartida = BONOS_JUGADA.reduce((a, b) => a + M.bonos[b].manaPorPartida, 0);
	M.manaBonosRecursosPorPartida = BONOS_RECURSO.reduce((a, b) => a + M.bonos[b].manaPorPartida, 0);
	M.jugadasPorPartida = jugadasTotal / n;
	M.templanzaPorcentajeTurnosElegibles = 100 * M.bonos.TEMPLANZA.vecesPorPartida * n / Math.max(1, turnosIniciados - n);   // el 1.er turno del 2.º jugador no cuenta
	// jugadas con al menos un bono de la jugada (qué parte de las jugadas da maná)
	// --- acciones de maná
	const acc = (campo, quien) => media(dec.map(r => r.reg[campo][idx(r, quien)]));
	M.acciones = {
		sacrificiosManoPorPartida: media(recs.map(r => r.reg.sacrificios[0] + r.reg.sacrificios[1])), sacrificiosManoGanador: acc('sacrificios', 'gan'), sacrificiosManoPerdedor: acc('sacrificios', 'per'),
		exhumacionesPorPartida: media(recs.map(r => r.reg.exhumaciones[0] + r.reg.exhumaciones[1])), exhumacionesGanador: acc('exhumaciones', 'gan'), exhumacionesPerdedor: acc('exhumaciones', 'per'),
		maxExhumacionesEnUnTurno: Math.max(...recs.map(r => Math.max(...r.reg.maxExhumacionesEnTurno))),
		partidasConExhumarDe3oMasEnUnTurno: 100 * recs.filter(r => Math.max(...r.reg.maxExhumacionesEnTurno) >= 3).length / n,
		turnosConAccionDeManaPorcentaje: 100 * recs.reduce((a, r) => a + r.reg.turnosConAccionDeMana[0] + r.reg.turnosConAccionDeMana[1], 0) / Math.max(1, recs.reduce((a, r) => a + r.reg.jugadas[0] + r.reg.jugadas[1], 0)),
		partidasConMazoVacioPorcentaje: 100 * recs.filter(r => r.reg.mazoVacio[0] !== null || r.reg.mazoVacio[1] !== null).length / n,
		cartasRestantesEnMazosAlFinal: media(recs.map(r => r.mazoRest[0] + r.mazoRest[1])),
		cartasEnCementerioAlFinal: media(recs.map(r => r.cem))
	};
	M.manaFinal = {ganador: media(dec.map(r => r.reg.serie[r.reg.serie.length - 1][2 + r.w])), perdedor: media(dec.map(r => r.reg.serie[r.reg.serie.length - 1][2 + 1 - r.w]))};
	// --- bola de nieve
	const hitos = P.hitos;
	M.nieve = {};
	for (const N of hitos) {
		const k = 2 * N - 1, vivas = dec.filter(r => r.pl > 2 * N && r.reg.serie.length > k);
		const o = {partidasAlcanzan: vivas.length, porcentajeAlcanzan: 100 * vivas.length / n};
		// quien va por delante en vida: gana (ventaja >= 1) y con ventaja >= 4
		for (const [clave, minV] of [['cualquierVentaja', 1], ['ventaja4omas', 4]]) {
			let gana = 0, tot = 0, empates = 0;
			for (const r of vivas) {
				const d = r.reg.serie[k][0] - r.reg.serie[k][1];   // vida azul - vida rojo
				if (Math.abs(d) < minV) { if (d === 0 && minV === 1) empates++; continue; }
				tot++; if ((d > 0 ? 0 : 1) === r.w) gana++;
			}
			const [q, l, h] = wilson(gana, tot);
			o[clave] = {n: tot, gana, porcentaje: 100 * q, ic95: [100 * l, 100 * h], empatesEnVida: clave === 'cualquierVentaja' ? empates : undefined};
		}
		// ventaja de maná y correlaciones (orientadas al azul: diferencia azul - rojo, resultado 1 si gana el azul)
		const y = vivas.map(r => r.w === 0 ? 1 : 0), dm = vivas.map(r => r.reg.serie[k][2] - r.reg.serie[k][3]), dv = vivas.map(r => r.reg.serie[k][0] - r.reg.serie[k][1]);
		const rm = pearson(dm, y), rv = pearson(dv, y);
		o.correlacionManaVictoria = {r: rm, ic95: icR(rm, vivas.length), n: vivas.length};
		o.correlacionVidaVictoria = {r: rv, ic95: icR(rv, vivas.length)};
		o.correlacionManaVida = pearson(dm, dv);
		let gm = 0, tm = 0;
		for (let i = 0; i < vivas.length; i++) if (dm[i] !== 0) { tm++; if ((dm[i] > 0 ? 1 : 0) === y[i]) gm++; }
		const [qm, lm, hm] = wilson(gm, tm);
		o.mayorManaGana = {n: tm, gana: gm, porcentaje: 100 * qm, ic95: [100 * lm, 100 * hm]};
		o.manaMedio = media(vivas.map(r => (r.reg.serie[k][2] + r.reg.serie[k][3]) / 2));
		o.vidaMediaDiferenciaAbs = media(vivas.map(r => Math.abs(r.reg.serie[k][0] - r.reg.serie[k][1])));
		M.nieve[N] = o;
	}
	// remontadas: detrás en vida por >= V al turno T y gana
	{
		const [T, V] = P.remontada, k = 2 * T - 1, vivas = dec.filter(r => r.pl > 2 * T && r.reg.serie.length > k);
		let con = 0, rem = 0;
		for (const r of vivas) {
			const d = r.reg.serie[k][0] - r.reg.serie[k][1];
			if (Math.abs(d) >= V) { con++; if ((d > 0 ? 1 : 0) === r.w) rem++; }   // detrás = el que tiene menos vida; si d>0 azul va por delante
		}
		const [q, l, h] = wilson(rem, con);
		M.remontada = {turno: T, ventaja: V, partidasAlcanzan: vivas.length, conVentaja: con, remontadas: rem, porcentajeDeLasConVentaja: 100 * q, ic95: [100 * l, 100 * h],
			porcentajeDeLasQueAlcanzan: 100 * rem / Math.max(1, vivas.length), porcentajeDeTodas: 100 * rem / n};
	}
	// jugadas grandes (>= G de maná en bonos de la jugada)
	{
		const G = P.grande, con = recs.filter(r => r.reg.jugadasGrandes.some(j => j.mana >= G));
		const decG = con.filter(r => r.w !== null);
		const ganaPrimera = decG.filter(r => r.reg.jugadasGrandes.find(j => j.mana >= G).owner === r.w).length;
		const [q, l, h] = wilson(ganaPrimera, decG.length);
		// vista por jugador: ¿hizo alguna jugada grande? ¿ganó?
		let hizo = 0, hizoGana = 0, noHizo = 0, noHizoGana = 0;
		for (const r of dec) for (let o = 0; o < 2; o++) {
			const tuvo = r.reg.jugadasGrandes.some(j => j.mana >= G && j.owner === o);
			if (tuvo) { hizo++; if (r.w === o) hizoGana++; } else { noHizo++; if (r.w === o) noHizoGana++; }
		}
		M.jugadaGrande = {umbral: G, partidasConJugadaGrande: con.length, porcentajePartidas: 100 * con.length / n,
			jugadasGrandesPorPartida: media(recs.map(r => r.reg.jugadasGrandes.filter(j => j.mana >= G).length)),
			ganaQuienHaceLaPrimera: {n: decG.length, gana: ganaPrimera, porcentaje: 100 * q, ic95: [100 * l, 100 * h]},
			jugadorQueLaHaceGana: {n: hizo, porcentaje: hizo ? 100 * hizoGana / hizo : null}, jugadorQueNoLaHaceGana: {n: noHizo, porcentaje: noHizo ? 100 * noHizoGana / noHizo : null},
			maxJugadaMedia: media(recs.map(r => r.reg.maxJugada)), maxJugada: Math.max(...recs.map(r => r.reg.maxJugada)),
			turnoMedioDePrimeraJugadaGrande: media(con.map(r => r.reg.jugadasGrandes.find(j => j.mana >= G).ply / 2))};
	}
	return M;
}

// ------------------------------------------------------------------ informe
const f = (x, d) => (x === null || x === undefined || !Number.isFinite(x)) ? '-' : x.toFixed(d === undefined ? 1 : d);
const pm = (x, e, d) => `${f(x, d)} ±${f(e, d)}`;
const ic = (a, d) => a ? `[${f(a[0], d)}-${f(a[1], d)}]` : '';

function informe(res, P) {
	const get = rol => res.find(r => r.config.rol === rol && (rol !== 'C' || true));
	const A = res.find(r => r.config.nombre === 'BASE'), B = res.find(r => r.config.nombre === 'TODOS');
	const L = [];
	const out = s => { console.log(s); };
	out('\n=== RESUMEN POR CONFIGURACIÓN (BALANCED vs BALANCED por defecto; vida 20, maná 20, sin bonus de inicio) ===');
	const W = Math.max(22, ...res.map(r => r.config.nombre.length + 1));
	out('config'.padEnd(W) + '| partidas | inicia % [IC 95]       | fin vida / mano / cartas / maná % | turnos (ply) | turnos/jug. | bonos jugada maná/part. | recursos maná/part.');
	for (const r of res) {
		const M = r.M;
		out(r.config.nombre.padEnd(W) + `| ${String(M.partidas).padStart(8)} | ${f(M.porcentajeInicia).padStart(5)} ${ic(M.ic95Inicia).padEnd(13)} | ` +
			`${f(M.motivos.vida)} / ${f(M.motivos.mano)} / ${f(M.motivos.cartas)} / ${f(M.motivos['maná'])}`.padEnd(34) + `| ${pm(M.plies, M.pliesIC)}`.padEnd(15) + ` | ${f(M.turnosPorJugador)}`.padEnd(12) +
			` | ${f(M.manaBonosJugadaPorPartida, 2)}`.padEnd(24) + ` | ${f(M.manaBonosRecursosPorPartida, 2)}`);
	}
	const tabBonos = (r) => {
		out(`\n--- Maná por bono, config ${r.config.nombre} (${r.M.partidas} partidas; media POR PARTIDA Y JUGADOR; veces = ocurrencias por partida y jugador) ---`);
		out('bono'.padEnd(13) + '| maná gan. | maná perd. | maná inicia | maná 2.º | veces gan. | veces perd. | veces/partida (ambos) ±IC | % partidas con bono | % de las jugadas | maná por vez');
		for (const b of TODOS_BONOS) {
			const o = r.M.bonos[b];
			out(b.padEnd(13) + `| ${f(o.manaGanador, 2).padStart(9)} | ${f(o.manaPerdedor, 2).padStart(10)} | ${f(o.manaInicia, 2).padStart(11)} | ${f(o.manaSegundo, 2).padStart(8)} | ${f(o.vecesGanador, 2).padStart(10)} | ${f(o.vecesPerdedor, 2).padStart(11)} | ` +
				`${f(o.vecesPorPartida, 2)} ±${f(o.vecesPorPartidaIC, 2)}`.padEnd(26) + ` | ${f(o.partidasConBono).padStart(19)} | ${o.porcentajeJugadas === undefined ? '-'.padStart(16) : f(o.porcentajeJugadas).padStart(16)} | ${f(o.manaMedioPorVez, 2)}`);
		}
		const a = r.M.acciones;
		out(`  acciones de maná por partida (ambos): sacrificios de mano ${f(a.sacrificiosManoPorPartida, 2)} (gan. ${f(a.sacrificiosManoGanador, 2)} / perd. ${f(a.sacrificiosManoPerdedor, 2)}), ` +
			`exhumaciones ${f(a.exhumacionesPorPartida, 2)} (gan. ${f(a.exhumacionesGanador, 2)} / perd. ${f(a.exhumacionesPerdedor, 2)}); ` +
			`% de turnos con alguna acción de maná ${f(a.turnosConAccionDeManaPorcentaje)}; máx. exhumaciones en un turno ${a.maxExhumacionesEnUnTurno}; partidas con mazo vacío ${f(a.partidasConMazoVacioPorcentaje)} %; TEMPLANZA activa en ${f(r.M.templanzaPorcentajeTurnosElegibles)} % de los turnos elegibles`);
	};
	const detalle = [res.find(r => r.config.rol === 'E'), B, A].filter(Boolean).concat(res.filter(r => r.config.rol === 'X'));   // las de la ablación (C) y D solo salen en sus tablas comparativas
	for (const r of detalle) tabBonos(r);

	const filaNieve = (r, N) => {
		const o = r.M.nieve[N]; if (!o) return '';
		return `${r.config.nombre.padEnd(30)}| ${String(N).padStart(2)} | ${String(o.partidasAlcanzan).padStart(5)} | ${f(o.cualquierVentaja.porcentaje).padStart(5)} ${ic(o.cualquierVentaja.ic95).padEnd(13)} (n ${o.cualquierVentaja.n}) | ${f(o.ventaja4omas.porcentaje).padStart(5)} ${ic(o.ventaja4omas.ic95).padEnd(13)} (n ${o.ventaja4omas.n}) | ` +
			`${f(o.mayorManaGana.porcentaje).padStart(5)} ${ic(o.mayorManaGana.ic95).padEnd(13)} | r maná ${f(o.correlacionManaVictoria.r, 3)} ${ic(o.correlacionManaVictoria.ic95, 3)} | r vida ${f(o.correlacionVidaVictoria.r, 3)} | r(maná,vida) ${f(o.correlacionManaVida, 2)}`;
	};
	out('\n=== BOLA DE NIEVE (turno N = ambos jugadores han jugado N turnos; solo partidas aún sin decidir después; sin empates en vida) ===');
	out('config'.padEnd(30) + '| N  | partid| gana quien va delante en vida (cualquier ventaja) | idem con ventaja >= 4 | gana quien tiene más maná | correlaciones (maná/vida con victoria)');
	const nieve = [A, B, res.find(r => r.config.rol === 'E')].filter(Boolean).concat(res.filter(r => r.config.rol === 'X'));
	for (const r of nieve) for (const N of P.hitos) out(filaNieve(r, N));
	for (const r of nieve) {
		const m = r.M.remontada, g = r.M.jugadaGrande;
		out(`  ${r.config.nombre}: remontadas (detrás por >= ${m.ventaja} al turno ${m.turno}, luego gana): ${m.remontadas} de ${m.conVentaja} partidas con esa ventaja = ${f(m.porcentajeDeLasConVentaja)} % ${ic(m.ic95)} (${f(m.porcentajeDeLasQueAlcanzan)} % de las ${m.partidasAlcanzan} que llegan al turno ${m.turno}; ${f(m.porcentajeDeTodas)} % de todas)`);
		out(`  ${r.config.nombre}: jugadas >= ${g.umbral} de maná en bonos: ${f(g.porcentajePartidas)} % de las partidas (${f(g.jugadasGrandesPorPartida, 2)} por partida, máx. ${g.maxJugada}); ` +
			`gana quien hace la primera: ${f(g.ganaQuienHaceLaPrimera.porcentaje)} % ${ic(g.ganaQuienHaceLaPrimera.ic95)} (n ${g.ganaQuienHaceLaPrimera.n}); jugador con alguna gana ${f(g.jugadorQueLaHaceGana.porcentaje)} % (n ${g.jugadorQueLaHaceGana.n}) vs sin ninguna ${f(g.jugadorQueNoLaHaceGana.porcentaje)} % (n ${g.jugadorQueNoLaHaceGana.n}); turno medio de la 1.ª: ${f(g.turnoMedioDePrimeraJugadaGrande)}`);
	}
	if (A && B)
		out(`  Nota: en BASE ${f(A.M.motivos.mano)} % de las partidas acaba por mano vacía (falta de maná) y en TODOS ${f(B.M.motivos.mano)} %: la ventaja de vida predice menos cuando el final no depende de la vida, así que A-B mezcla "los bonos aceleran la bola de nieve" con "los bonos hacen que el final sea siempre por vida".`);
	if (A && B) {
		out('\n--- B (TODOS) menos A (BASE): diferencia con z (muestras independientes; |z| > 1,96 = significativa al 95 %) ---');
		const dif = (nom, o1, o2) => { if (o1.n < 50 || o2.n < 50) { out(`  ${nom.padEnd(52)} n insuficiente (${o1.n} / ${o2.n})`); return; } const d = difProp(o1.gana, o1.n, o2.gana, o2.n); out(`  ${nom.padEnd(52)} ${f(100 * d.d, 1).padStart(6)} pp ${ic(d.ic.map(x => 100 * x))} z=${f(d.z, 2)}`); };
		for (const N of P.hitos) {
			if (!B.M.nieve[N] || !A.M.nieve[N]) continue;
			dif(`gana el que va delante en vida, turno ${N}`, B.M.nieve[N].cualquierVentaja, A.M.nieve[N].cualquierVentaja);
			dif(`gana el que va delante por >= 4, turno ${N}`, B.M.nieve[N].ventaja4omas, A.M.nieve[N].ventaja4omas);
			dif(`gana el que tiene más maná, turno ${N}`, B.M.nieve[N].mayorManaGana, A.M.nieve[N].mayorManaGana);
		}
		dif('gana quien hace la primera jugada grande', B.M.jugadaGrande.ganaQuienHaceLaPrimera, A.M.jugadaGrande.ganaQuienHaceLaPrimera);
		{ const x = B.M.remontada, y = A.M.remontada, d = difProp(x.remontadas, x.conVentaja, y.remontadas, y.conVentaja); out(`  ${'remontada (de las partidas con ventaja >= ' + x.ventaja + ' al turno ' + x.turno + ')'.padEnd(52)} ${f(100 * d.d, 1).padStart(6)} pp ${ic(d.ic.map(z => 100 * z))} z=${f(d.z, 2)}`); }
		{ const d = difProp(B.M.victoriasInicia, B.partidasDecididas, A.M.victoriasInicia, A.partidasDecididas); out(`  ${'victorias de quien inicia'.padEnd(52)} ${f(100 * d.d, 1).padStart(6)} pp ${ic(d.ic.map(z => 100 * z))} z=${f(d.z, 2)}`); }
		out(`  turnos (ply) medios: ${f(B.M.plies)} vs ${f(A.M.plies)}; % fin por vida: ${f(B.M.motivos.vida)} vs ${f(A.M.motivos.vida)}`);
	}

	// ablación
	const abl = res.filter(r => r.config.rol === 'C');
	if (B && abl.length) {
		out('\n=== ABLACIÓN: TODOS menos un bono, frente a TODOS (Δ = TODOS - SIN_X; Δ > 0 significa que el bono AUMENTA la métrica) ===');
		const N1 = P.hitos.includes(10) ? 10 : P.hitos[0], N2 = P.hitos.includes(15) ? 15 : P.hitos[P.hitos.length - 1];   // se evitan los turnos tardíos (20): casi todas las partidas ya han terminado
		out('sin bono'.padEnd(14) + '| partidas | inicia % (Δ pp) | turnos (Δ)  | % vida | gana delante t' + N1 + ' (Δ pp, z) | gana delante t' + N2 + ' (Δ pp, z) | remontada % (Δ pp)  | r maná t' + N1 + ' (Δ) | r vida t' + N2 + ' (Δ) | jugada grande % (Δ) | maná total bonos/part. (Δ) | veredicto bola de nieve (media de z de t' + N1 + ' y t' + N2 + ')');
		const filas = [];
		for (const r of abl) {
			const M = r.M, MB = B.M;
			const d1 = difProp(MB.nieve[N1].cualquierVentaja.gana, MB.nieve[N1].cualquierVentaja.n, M.nieve[N1].cualquierVentaja.gana, M.nieve[N1].cualquierVentaja.n);
			const d2 = difProp(MB.nieve[N2].cualquierVentaja.gana, MB.nieve[N2].cualquierVentaja.n, M.nieve[N2].cualquierVentaja.gana, M.nieve[N2].cualquierVentaja.n);
			const dr = difProp(MB.remontada.remontadas, MB.remontada.conVentaja, M.remontada.remontadas, M.remontada.conVentaja);
			const di = difProp(MB.victoriasInicia, B.partidasDecididas, M.victoriasInicia, r.partidasDecididas);
			const sig = z => Math.abs(z) > 1.96;
			// veredicto: media de los dos hitos (si ambos tienen el mismo signo) y significación
			let v = 'sin efecto claro';
			const dm = (d1.d + d2.d) / 2 * 100, zc = (d1.z + d2.z) / Math.sqrt(2);
			if (sig(zc)) v = dm > 0 ? 'ACELERA (quitarlo la frena)' : 'FRENA (quitarlo la acelera)';
			else if (Math.abs(zc) > 1.0) v = dm > 0 ? 'tendencia a acelerar' : 'tendencia a frenar';
			filas.push({r, d1, d2, dr, di, dm, zc});
			out(r.config.quitado.padEnd(14) + `| ${String(M.partidas).padStart(8)} | ${f(M.porcentajeInicia)} (${f(100 * di.d, 1)}) | ${f(M.plies)} (${f(MB.plies - M.plies, 1)}) | ${f(M.motivos.vida)} | ${f(M.nieve[N1].cualquierVentaja.porcentaje)} (${f(100 * d1.d, 1)}, ${f(d1.z, 1)}) | ${f(M.nieve[N2].cualquierVentaja.porcentaje)} (${f(100 * d2.d, 1)}, ${f(d2.z, 1)}) | ` +
				`${f(M.remontada.porcentajeDeLasConVentaja)} (${f(100 * dr.d, 1)}) | ${f(M.nieve[N1].correlacionManaVictoria.r, 3)} (${f(B.M.nieve[N1].correlacionManaVictoria.r - M.nieve[N1].correlacionManaVictoria.r, 3)}) | ${f(M.nieve[N2].correlacionVidaVictoria.r, 3)} (${f(B.M.nieve[N2].correlacionVidaVictoria.r - M.nieve[N2].correlacionVidaVictoria.r, 3)}) | ${f(M.jugadaGrande.porcentajePartidas)} (${f(B.M.jugadaGrande.porcentajePartidas - M.jugadaGrande.porcentajePartidas, 1)}) | ` +
				`${f(M.manaBonosJugadaPorPartida + M.manaBonosRecursosPorPartida, 2)} (${f(MB.manaBonosJugadaPorPartida + MB.manaBonosRecursosPorPartida - M.manaBonosJugadaPorPartida - M.manaBonosRecursosPorPartida, 2)}) | ${v}`);
		}
	}
	const D = res.find(r => r.config.rol === 'D');
	if (D && B) {
		out(`\n=== D: TODOS con COMBO_MAX = 2 frente a TODOS ===`);
		const di = difProp(D.M.victoriasInicia, D.partidasDecididas, B.M.victoriasInicia, B.partidasDecididas);
		out(`  inicia ${f(D.M.porcentajeInicia)} % ${ic(D.M.ic95Inicia)} (Δ ${f(100 * di.d, 1)} pp, z ${f(di.z, 2)}); turnos ${f(D.M.plies)} (B ${f(B.M.plies)}); COMBO maná/partida ${f(D.M.bonos.COMBO.manaPorPartida, 2)} (B ${f(B.M.bonos.COMBO.manaPorPartida, 2)}); jugadas grandes ${f(D.M.jugadaGrande.porcentajePartidas)} % (B ${f(B.M.jugadaGrande.porcentajePartidas)} %), máx. jugada ${D.M.jugadaGrande.maxJugada} (B ${B.M.jugadaGrande.maxJugada})`);
		for (const N of P.hitos) if (D.M.nieve[N]) out('  ' + filaNieve(D, N).trim());
	}
	// conflictos
	out('\n=== CONFLICTOS / BONOS FUERA DE RANGO (por config: bono en > 80 % de las jugadas o < 0,1 por partida) ===');
	for (const r of res) {
		const items = [];
		for (const b of TODOS_BONOS) {
			if (!r.config.activos.includes(b)) continue;
			const o = r.M.bonos[b];
			if (o.porcentajeJugadas !== undefined && o.porcentajeJugadas > 80) items.push(`${b} en ${f(o.porcentajeJugadas)} % de las jugadas`);
			if (o.vecesPorPartida < 0.1) items.push(`${b} ${f(o.vecesPorPartida, 3)} por partida`);
		}
		const a = r.M.acciones;
		if (r.config.activos.includes('TEMPLANZA') && r.M.templanzaPorcentajeTurnosElegibles > 80) items.push(`TEMPLANZA activa en ${f(r.M.templanzaPorcentajeTurnosElegibles)} % de los turnos`);
		if (a.partidasConExhumarDe3oMasEnUnTurno > 20) items.push(`EXHUMAR >= 3 veces en un turno en ${f(a.partidasConExhumarDe3oMasEnUnTurno)} % de las partidas`);
		if (r.M.motivos.cartas > 2) items.push(`${f(r.M.motivos.cartas)} % terminan por "sin cartas" (mazo agotado)`);
		if (a.partidasConMazoVacioPorcentaje > 30) items.push(`mazo vacío en ${f(a.partidasConMazoVacioPorcentaje)} % de las partidas`);
		if (items.length) out(`  ${r.config.nombre}: ` + items.join('; '));
	}
	out('  (el resto de configuraciones no tiene bonos fuera de esos rangos)');
}

// ------------------------------------------------------------------ línea de comandos
function parsear(argv) {
	const o = {partidas: 1500, partidasAbl: 1500, semilla: 1, ia: ['BALANCED', 'BALANCED'], maxMana: 300, trabajos: Math.max(1, os.cpus().length), salida: path.join(__dirname, 'resultados'),
		config: undefined, extras: [], hitos: [5, 10, 15, 20], remontada: [15, 4], grande: 6, series: false, json: true, analizar: false, silencio: false, comboMax: undefined};
	for (let i = 0; i < argv.length; i++) {
		let a = argv[i], v; const eq = a.indexOf('=');
		if (a.startsWith('--') && eq > 0) { v = a.slice(eq + 1); a = a.slice(0, eq); }
		const sig = () => v !== undefined ? v : argv[++i];
		const lista = () => sig().toUpperCase().split(',').map(x => x.trim()).filter(Boolean);
		if (a === '--config') o.config = lista();
		else if (a === '--sin') o.extras.push({tipo: 'sin', bonos: lista()});
		else if (a === '--solo') o.extras.push({tipo: 'solo', bonos: lista()});
		else if (a === '--combo-max') o.comboMax = +sig();
		else if (a === '--partidas') o.partidas = +sig();
		else if (a === '--partidas-abl') o.partidasAbl = +sig();
		else if (a === '--semilla') o.semilla = +sig();
		else if (a === '--ia') { o.ia = lista(); if (o.ia.length === 1) o.ia.push(o.ia[0]); }
		else if (a === '--max-mana') o.maxMana = +sig();
		else if (a === '--trabajos') o.trabajos = Math.max(1, +sig());
		else if (a === '--hitos') o.hitos = sig().split(',').map(Number);
		else if (a === '--remontada') o.remontada = sig().split(',').map(Number);
		else if (a === '--grande') o.grande = +sig();
		else if (a === '--salida') o.salida = sig();
		else if (a === '--series') o.series = true;
		else if (a === '--series-de') { o.series = true; o.seriesDe = lista(); }
		else if (a === '--sin-json') o.json = false;
		else if (a === '--analizar') o.analizar = true;
		else if (a === '--silencio') o.silencio = true;
		else { console.error('Opción desconocida: ' + a + '\n(ver la cabecera de test/bonos.js)'); process.exit(2); }
	}
	for (const e of o.extras) for (const b of e.bonos) if (!CONMUTABLES.includes(b)) { console.error('Bono desconocido: ' + b + ' (' + CONMUTABLES.join(', ') + ')'); process.exit(2); }
	if (!(o.partidas >= 1) || !(o.partidasAbl >= 1) || o.hitos.some(x => !(x >= 1)) || o.remontada.length !== 2 || !Number.isFinite(o.semilla)) { console.error('Parámetros inválidos.'); process.exit(2); }
	return o;
}

/** Lista de configuraciones a jugar, con sus partidas. */
function planDe(p) {
	const out = [], ya = {};
	const meter = (c, n) => { if (c && !ya[c.nombre]) { ya[c.nombre] = 1; out.push({config: c, partidas: n}); } };
	const nombres = p.config || (p.extras.length ? [] : ['A', 'B', 'C', 'D']);
	for (const n of nombres) {
		if (n === 'C') { for (const b of ABLACION) meter(configuracion('SIN_' + b), p.partidasAbl); continue; }
		const c = configuracion(n);
		if (!c) { console.error('Configuración desconocida: ' + n); process.exit(2); }
		meter(c, c.rol === 'C' ? p.partidasAbl : p.partidas);
	}
	for (const e of p.extras) {
		const activos = e.tipo === 'sin' ? CONMUTABLES.filter(x => !e.bonos.includes(x)) : CONMUTABLES.filter(x => e.bonos.includes(x));
		const nombre = (e.tipo === 'sin' ? 'TODOS_SIN_' : 'SOLO_') + e.bonos.join('_') + (p.comboMax !== undefined ? '_COMBO_MAX' + p.comboMax : '');
		meter({nombre, rol: 'X', activos, reglas: reglasDe(activos, p.comboMax)}, p.partidas);
	}
	return out;
}
const nombreArchivo = (c, n, p) => `bonos_${c.nombre}_${n}p_s${p.semilla}_${p.ia[0].slice(0, 3)}-${p.ia[1].slice(0, 3)}`.toLowerCase();

/** Reparte las tareas (configuración x trozo de partidas) entre los hilos con una cola. */
async function jugar(p, plan, alTerminar) {
	const TROZO = 25, tareas = [];
	for (const e of plan) for (let d = 0; d < e.partidas; d += TROZO)
		tareas.push({id: tareas.length, nombre: e.config.nombre, reglas: e.config.reglas, desde: d, hasta: Math.min(e.partidas, d + TROZO), semilla: p.semilla, maxMana: p.maxMana, ia: p.ia});
	const porConfig = {}; for (const e of plan) porConfig[e.config.nombre] = {recs: [], pendientes: Math.ceil(e.partidas / TROZO), hechas: 0};
	const inicio = Date.now(), total = plan.reduce((a, e) => a + e.partidas, 0); let hechas = 0, cola = tareas.slice();
	await new Promise((ok, mal) => {
		const K = Math.min(p.trabajos, tareas.length);
		let vivos = K;
		const ws = [];
		const dar = w => { const t = cola.shift(); if (t) w.postMessage(t); else { w.postMessage({fin: true}); } };
		for (let i = 0; i < K; i++) {
			const w = new Worker(__filename); ws.push(w);
			w.on('message', m => {
				const c = porConfig[m.nombre]; c.recs.push(...m.recs); c.pendientes--; c.hechas += m.recs.length; hechas += m.recs.length;
				if (!c.pendientes) {
					console.log(`  ${m.nombre}: ${c.hechas} partidas hechas (${((Date.now() - inicio) / 1000).toFixed(0)} s; total ${hechas}/${total})`);
					alTerminar(m.nombre, c.recs);   // se guarda el JSON de esta configuración en cuanto termina (si la tanda se corta no se pierde)
				}
				dar(w);
			});
			w.on('error', mal);
			w.on('exit', () => { if (--vivos === 0) ok(); });
			dar(w);
		}
	});
	return porConfig;
}

function resumir(recs, config, p) {
	recs.sort((a, b) => a.k - b.k);
	const M = analiza(recs, p);
	return {config: {nombre: config.nombre, rol: config.rol, quitado: config.quitado, activos: config.activos}, M, partidasDecididas: recs.filter(r => r.w !== null).length};
}

(async () => {
	const p = parsear(process.argv.slice(2));
	fs.mkdirSync(p.salida, {recursive: true});
	if (p.analizar) {
		const res = [];
		for (const fn of fs.readdirSync(p.salida).filter(x => /^bonos_.*\.json$/.test(x) && !/_series\.json$/.test(x) && !/resumen/.test(x)).sort()) {
			const d = JSON.parse(fs.readFileSync(path.join(p.salida, fn), 'utf8'));
			if (!d.parametros || d.parametros.semillaBase !== p.semilla || d.parametros.ia.azul !== p.ia[0] || d.parametros.ia.rojo !== p.ia[1]) continue;
			if (d.parametros.hitos.join() !== p.hitos.join() || d.parametros.remontada.join() !== p.remontada.join() || d.parametros.grande !== p.grande) continue;
			const previo = res.findIndex(x => x.config.nombre === d.config.nombre);
			const nuevo = {config: d.config, M: d.metricas, partidasDecididas: d.partidasDecididas};
			if (previo < 0) res.push(nuevo); else if (nuevo.M.partidas > res[previo].M.partidas) res[previo] = nuevo;   // misma configuración jugada varias veces: la de más partidas
		}
		if (!res.length) { console.error('No hay JSON compatibles en ' + p.salida + ' (misma semilla, IA, hitos, remontada y grande).'); process.exit(1); }
		const orden = {A: 0, B: 1, C: 2, D: 3, E: 3.5, X: 4}, ordenAbl = n => ABLACION.indexOf(n);
		res.sort((x, y) => (orden[x.config.rol] - orden[y.config.rol]) || (ordenAbl(x.config.quitado) - ordenAbl(y.config.quitado)));
		informe(res, p);
		return;
	}
	const plan = planDe(p);
	const t0 = Date.now();
	console.log(`Bonos de maná, mazos aleatorios (maná <= ${p.maxMana}), IA ${p.ia.join(' vs ')}, semillas ${p.semilla}.., ${p.trabajos} hilo(s). Configuraciones: ` +
		plan.map(e => `${e.config.nombre} (${e.partidas})`).join(', '));
	const res = [];
	const guardar = (nombre, recs) => {
		const e = plan.find(x => x.config.nombre === nombre);
		const R = resumir(recs, e.config, p);
		res.push(R);
		if (!p.json) return;
		const base = path.join(p.salida, nombreArchivo(e.config, e.partidas, p));
		const parametros = {partidas: e.partidas, semillaBase: p.semilla, ia: {azul: p.ia[0], rojo: p.ia[1]}, maxManaMazo: p.maxMana, hitos: p.hitos, remontada: p.remontada, grande: p.grande,
			reglasEspecificas: e.config.reglas, vida: 20, mana: 20, extraManaInicia: 0, extraVidaInicia: 0, nota: 'reglas por defecto del motor salvo reglasEspecificas'};
		fs.writeFileSync(base + '.json', JSON.stringify({fecha: new Date().toISOString(), parametros, config: R.config, partidasDecididas: R.partidasDecididas, metricas: R.M}, null, 1));
		if (p.series && (!p.seriesDe || p.seriesDe.includes(e.config.rol) || p.seriesDe.includes(e.config.nombre))) fs.writeFileSync(base + '_series.json', JSON.stringify({parametros, columnas: ['vidaAzul', 'vidaRojo', 'manaAzul', 'manaRojo'], nota: 'una fila por turno jugado (ply) al terminar cada turno',
			partidas: recs.map(r => ({semilla: r.semilla, inicia: r.ini === 0 ? 'azul' : 'rojo', ganador: r.w === null ? null : r.w === 0 ? 'azul' : 'rojo', motivo: r.mot, serie: r.reg.serie, jugadasGrandes: r.reg.jugadasGrandes}))}));
	};
	await jugar(p, plan, guardar);
	res.sort((x, y) => plan.findIndex(e => e.config.nombre === x.config.nombre) - plan.findIndex(e => e.config.nombre === y.config.nombre));
	if (!p.silencio) informe(res, p);
	console.log(`\nTiempo total: ${((Date.now() - t0) / 1000).toFixed(0)} s` + (p.json ? `. JSON en ${p.salida}` : ''));
})().catch(e => { console.error(e); process.exit(1); });
