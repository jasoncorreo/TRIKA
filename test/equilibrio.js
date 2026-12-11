// Simulación de EQUILIBRIO con MAZOS ALEATORIOS (Node, sin dependencias). En cada partida se construyen DOS mazos
// distintos desde el catálogo maestro (Game.CARTAS, js/datos/cartas.js) con la regla de mazo (sin cartas repetidas y
// maná total <= MAX_DECK_MANA = 300) y juegan IA contra IA sobre el motor puro, igual que test/simular_inicio.js
// (el bucle de la partida está en test/partida_ia.js, compartido). Para cada valor de FIRST_PLAYER_EXTRA_MANA
// (el maná extra de quien inicia) se juegan las mismas N partidas (mismas semillas = mismos mazos y mismo azar
// inicial; así la comparación entre valores es más fina) y se informa el % de victorias de quien inicia.
//
// Además de FIRST_PLAYER_EXTRA_MANA se puede barrer una REJILLA vida x maná inicial x vida extra de quien inicia
// (--vida, --mana, --vida-extra): se juega cada combinación (vida, maná, extra, vida extra) con las mismas N semillas. Las reglas se pasan SIN tocar engine.js: cada hilo
// asigna Game.START_LIFE, Game.START_MANA, Game.FIRST_PLAYER_EXTRA_MANA y Game.FIRST_PLAYER_EXTRA_LIFE (Game = copia editable de Engine.DEFAULT_RULES
// de test/motor.js, que es el `rules` de Engine.createGame y el motor lee en vivo) y Game.CARDS_TO_WIN = vida (la
// escala "puntos hacia la meta" de la IA). Sin --vida/--mana se usan los valores por defecto del motor (compatible).
// Indicadores nuevos: "fin por vida %" y desglose de "mano vacía" por causa. Causa: "impagable" = al empezar a
// sacrificar en su último turno, ninguna carta de su mano se podía pagar (coste >= maná: colocarla lo dejaría en 0 o
// menos), es decir, en la práctica una derrota por maná; "otra" = cualquier otra (p. ej. sacrificó cartas pagables).
// Se detecta envolviendo Engine.apply en cada hilo (solo observa; no cambia el azar ni las reglas).
//
// Uso: node test/equilibrio.js [opciones]      (también: npm run equilibrio -- [opciones])
//   --partidas N        partidas por celda (por defecto 500)
//   --valores a,b,c     valores de FIRST_PLAYER_EXTRA_MANA a probar (por defecto 0,1,2,3,4)
//   --vida a,b,c        valores de START_LIFE (vida inicial de ambos) a probar (por defecto el del motor)
//   --mana a,b,c        valores de START_MANA (maná inicial de ambos) a probar (por defecto el del motor)
//   --vida-extra a,b,c  valores de FIRST_PLAYER_EXTRA_LIFE (vida extra de quien inicia) a probar (por defecto el del motor; admite 0)
//   --defecto           usa las reglas por defecto del motor (vida, maná, extra de maná y de vida) en una sola celda; no admite --vida/--mana/--valores/--vida-extra
//   --semilla S         semilla base: la partida k usa la semilla S+k (por defecto 1)
//   --ia AZUL,ROJO      perfiles de IA: BALANCED, OFFENSIVE, DEFENSIVE o RANDOM (por defecto BALANCED,BALANCED)
//   --max-mana M        maná máximo del mazo (por defecto Game.MAX_DECK_MANA = 300)
//   --max-cartas C      máximo opcional de cartas por mazo (por defecto sin máximo)
//   --trabajos K        hilos de trabajo en paralelo (por defecto, los núcleos de la CPU)
//   --salida RUTA       JSON de resultados (por defecto test/resultados/equilibrio_<fecha>.json)
//   --sin-json          no escribir el JSON
// Con la misma semilla y las mismas opciones el resultado es idéntico (no depende del número de hilos).
// Las reglas son las del motor: con los bonos de maná por defecto la IA también EXHUMA (ver js/motor/ai.js), y los "sacrificios" que
// se informan cuentan todas las cartas desterradas (sacrificio de mano y Exhumar). Para medir los bonos uno a uno: test/bonos.js.
// Los datos de cada partida salen de su semilla: mazo azul con la semilla S y mazo rojo con S + 0x9E3779B9;
// la partida (azar del motor, quién inicia, elementos) usa S.
const path = require('path'), fs = require('fs'), os = require('os');
const {Worker, isMainThread, parentPort, workerData} = require('worker_threads');
const {crearPartida} = require('./partida_ia.js');

// ------------------------------------------------------------------ mazo aleatorio
// (la partida con mazos aleatorios, crearPartida, vive en test/partida_ia.js y usa Engine.randomDeck: lo comparten equilibrio.js, bonos.js y palancas.js)

// ------------------------------------------------------------------ un lote de partidas
function contadores() {
	return {n: 0, inicia: 0, segundo: 0, empate: 0, turnos: 0, tamano: 0, mana: 0, tamMin: 1e9, tamMax: 0, manaMazoMax: 0,
		motivo: {},                 // motivo -> {inicia, segundo, empate}
		sacIniciador: 0, sacSegundo: 0, mazoRestante: 0, llenos: 0, azulInicia: 0, azulGana: 0,
		azIniGana: 0, azIniPierde: 0, azIniEmpate: 0, roIniGana: 0, roIniPierde: 0, roIniEmpate: 0,
		handImpagable: 0, handOtra: 0,           // "mano vacía" por causa
		danoInicia: 0, danoSegundo: 0,           // daño hecho por quien inicia / por el segundo
		manaGanador: 0, manaPerdedor: 0, conGanador: 0,   // maná al terminar (solo partidas con ganador)
		manaAntesSac: 0, conAntesSac: 0};        // maná del perdedor justo antes de sacrificar (solo "mano vacía" por sacrificio)   // resultado según quién inicia (azul/rojo)
}
/**
 * Envuelve Engine.apply para anotar en el estado (`state._sac`) el primer sacrificio de cada turno: de quién es,
 * su maná antes de sacrificar y si ninguna carta de su mano se podía pagar. Solo observa.
 */
function seguirSacrificios(Engine) {
	if (Engine._seguimientoEquilibrio) return;
	const apply = Engine.apply;
	Engine.apply = function(state, action) {
		if (action && action.type === 'sacrifice' && state.loser === undefined) {
			const lado = Engine.side(state, state.turn), clave = state.turn + ':' + lado.turns;
			if (!state._sac || state._sac.clave !== clave)
				state._sac = {clave, duenio: state.turn, manaAntes: lado.mana, impagables: lado.hand.length > 0 && lado.hand.every(c => c.mana >= lado.mana)};
		}
		return apply.apply(this, arguments);
	};
	Engine._seguimientoEquilibrio = true;
}
/** Juega las partidas de las semillas [desde, hasta) para una celda {vida, mana, valor} (START_LIFE, START_MANA, FIRST_PLAYER_EXTRA_MANA, FIRST_PLAYER_EXTRA_LIFE). */
function jugarLote(p, celda, desde, hasta) {
	const t = require('./motor.js')();
	const {jugarPartida} = require('./partida_ia.js');
	const {Engine, Game} = t;
	seguirSacrificios(Engine);
	Game.START_LIFE = celda.vida; Game.START_MANA = celda.mana; Game.FIRST_PLAYER_EXTRA_MANA = celda.valor;
	Game.FIRST_PLAYER_EXTRA_LIFE = celda.vidaExtra;
	Game.CARDS_TO_WIN = celda.vida;   // escala de la IA: puntos hacia la meta = vida inicial
	const maxMana = p.maxMana, maxCartas = p.maxCartas || Infinity;
	const c = contadores();
	for (let k = desde; k < hasta; k++) {
		const semilla = p.semilla + k;
		Game.MAX_DECK_MANA = maxMana;
		const s = crearPartida(t, semilla, maxCartas === Infinity ? 0 : maxCartas);
		jugarPartida(t, s, p.ia[0], p.ia[1]);
		const inicia = s.first, w = Engine.winner(s);
		const ganador = w > 0 ? Engine.PLAYER : w < 0 ? Engine.OPPONENT : null;
		const res = ganador === null ? 'empate' : ganador === inicia ? 'inicia' : 'segundo';
		const motivo = s.loseReason === 'cards' ? 'sin cartas' : s.loseReason === 'hand' ? 'mano vacía' : s.loseReason === 'moves' ? 'sin jugadas' : s.loseReason === 'mana' ? 'maná' : 'vida';
		c.n++; c[res]++;
		(c.motivo[motivo] = c.motivo[motivo] || {inicia: 0, segundo: 0, empate: 0})[res]++;
		if (motivo === 'mano vacía') {
			const q = s._sac && s._sac.duenio === s.loser;
			if (q && s._sac.impagables) c.handImpagable++; else c.handOtra++;
			if (q) { c.manaAntesSac += s._sac.manaAntes; c.conAntesSac++; }
		}
		c.danoInicia += Engine.side(s, inicia).damage; c.danoSegundo += Engine.side(s, !inicia).damage;
		if (ganador !== null) { c.manaGanador += Engine.side(s, ganador).mana; c.manaPerdedor += Engine.side(s, !ganador).mana; c.conGanador++; }
		c.turnos += s.player.turns + s.opponent.turns;
		const da = s.deckInfo.player, db = s.deckInfo.opponent;   // tamaño y maná de los mazos al empezar (Engine.createGame)
		c.tamano += da.cards + db.cards; c.mana += da.mana + db.mana;
		c.manaMazoMax = Math.max(c.manaMazoMax, da.mana, db.mana);
		c.tamMin = Math.min(c.tamMin, da.cards, db.cards); c.tamMax = Math.max(c.tamMax, da.cards, db.cards);
		c.sacIniciador += Engine.side(s, inicia).exile.length; c.sacSegundo += Engine.side(s, !inicia).exile.length;
		c.mazoRestante += s.player.deck.length + s.opponent.deck.length;
		c.llenos += s.fullBoardCount;
		c[(inicia === Engine.PLAYER ? 'azIni' : 'roIni') + (res === 'inicia' ? 'Gana' : res === 'segundo' ? 'Pierde' : 'Empate')]++;
		if (inicia === Engine.PLAYER) c.azulInicia++;
		if (ganador === Engine.PLAYER) c.azulGana++;
	}
	return c;
}
function sumar(a, b) {
	const r = contadores();
	for (const k of Object.keys(r)) {
		if (k === 'motivo') continue;
		r[k] = k === 'tamMin' ? Math.min(a[k], b[k]) : (k === 'tamMax' || k === 'manaMazoMax') ? Math.max(a[k], b[k]) : a[k] + b[k];
	}
	for (const m of [a.motivo, b.motivo]) for (const k of Object.keys(m)) {
		const d = r.motivo[k] = r.motivo[k] || {inicia: 0, segundo: 0, empate: 0};
		for (const q of ["inicia", "segundo", "empate"]) d[q] += m[k][q];
	}
	return r;
}

// ------------------------------------------------------------------ hilo de trabajo
if (!isMainThread) {
	parentPort.postMessage(jugarLote(workerData.p, workerData.celda, workerData.desde, workerData.hasta));
	return;
}

// ------------------------------------------------------------------ línea de comandos
function parsear(argv) {
	const o = {partidas: 500, valores: [0, 1, 2, 3, 4], vidas: undefined, manas: undefined, semilla: 1, ia: ['BALANCED', 'BALANCED'], maxMana: undefined,
		vidasExtra: undefined, maxCartas: 0, trabajos: Math.max(1, os.cpus().length), salida: undefined, json: true};
	for (let i = 0; i < argv.length; i++) {
		let a = argv[i], v;
		const eq = a.indexOf('=');
		if (a.startsWith('--') && eq > 0) { v = a.slice(eq + 1); a = a.slice(0, eq); }
		const sig = () => v !== undefined ? v : argv[++i];
		if (a === '--partidas') o.partidas = +sig();
		else if (a === '--valores') { o.valores = sig().split(',').map(Number); o.valoresDado = true; }
		else if (a === '--vida') o.vidas = sig().split(',').map(Number);
		else if (a === '--mana') o.manas = sig().split(',').map(Number);
		else if (a === '--vida-extra') o.vidasExtra = sig().split(',').map(Number);
		else if (a === '--semilla') o.semilla = +sig();
		else if (a === '--ia') { o.ia = sig().toUpperCase().split(','); if (o.ia.length === 1) o.ia.push(o.ia[0]); }
		else if (a === '--max-mana') o.maxMana = +sig();
		else if (a === '--max-cartas') o.maxCartas = +sig();
		else if (a === '--trabajos') o.trabajos = Math.max(1, +sig());
		else if (a === '--salida') o.salida = sig();
		else if (a === '--sin-json') o.json = false;
		else if (a === '--defecto') o.defecto = true;
		else { console.error('Opción desconocida: ' + a + '\n(ver la cabecera de test/equilibrio.js)'); process.exit(2); }
	}
	if (o.defecto && (o.valores !== undefined && o.valoresDado || o.vidas || o.manas || o.vidasExtra)) { console.error('--defecto no se combina con --vida/--mana/--valores/--vida-extra.'); process.exit(2); }
	if (!(o.partidas >= 1) || o.valores.some(x => !Number.isFinite(x)) || [o.vidas, o.manas].some(l => l && l.some(x => !(x >= 1))) || (o.vidasExtra && o.vidasExtra.some(x => !Number.isInteger(x) || x < 0)) || !Number.isFinite(o.semilla)) {
		console.error('Parámetros inválidos.'); process.exit(2);
	}
	const validas = ['BALANCED', 'OFFENSIVE', 'DEFENSIVE', 'RANDOM'];
	if (o.ia.length !== 2 || o.ia.some(x => !validas.includes(x))) { console.error('--ia: usa dos de ' + validas.join(', ')); process.exit(2); }
	return o;
}

/** Intervalo de Wilson al 95 % para una proporción x/n. */
function wilson(x, n) {
	if (n === 0) return [0, 0, 0];
	const z = 1.96, p = x / n, d = 1 + z * z / n;
	const c = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
	return [p, c - m, c + m];
}

function resumen(celda, c) {
	const valor = celda.valor;
	const decididas = c.inicia + c.segundo, [p, lo, hi] = wilson(c.inicia, decididas), n = c.n;
	const motivos = {};
	for (const k of Object.keys(c.motivo)) {
		const m = c.motivo[k], tot = m.inicia + m.segundo + m.empate;
		motivos[k] = {partidas: tot, porcentaje: 100 * tot / n, victoriasInicia: m.inicia, victoriasSegundo: m.segundo, empates: m.empate,
			porcentajeIniciaSinEmpates: (m.inicia + m.segundo) ? 100 * m.inicia / (m.inicia + m.segundo) : null};
	}
	const pm = k => c.motivo[k] ? 100 * (c.motivo[k].inicia + c.motivo[k].segundo + c.motivo[k].empate) / n : 0;
	const manoVacia = (c.handImpagable + c.handOtra), otros = Math.max(0, 100 - pm('vida') - pm('mano vacía'));
	return {startLife: celda.vida, startMana: celda.mana, firstPlayerExtraMana: valor, firstPlayerExtraLife: celda.vidaExtra, partidas: n,
		porcentajeFinPorVida: pm('vida'), porcentajeManoVacia: pm('mano vacía'),
		manoVaciaImpagable: {partidas: c.handImpagable, porcentaje: 100 * c.handImpagable / n}, manoVaciaOtraCausa: {partidas: c.handOtra, porcentaje: 100 * c.handOtra / n},
		porcentajeOtrosMotivos: otros, ic95FinPorVida: wilson(Math.round(pm('vida') * n / 100), n).slice(1).map(x => 100 * x),
		danoMedioInicia: c.danoInicia / n, danoMedioSegundo: c.danoSegundo / n,
		manaFinalGanador: c.conGanador ? c.manaGanador / c.conGanador : null, manaFinalPerdedor: c.conGanador ? c.manaPerdedor / c.conGanador : null,
		manaPerdedorAntesDeSacrificarManoVacia: c.conAntesSac ? c.manaAntesSac / c.conAntesSac : null, victoriasInicia: c.inicia, victoriasSegundo: c.segundo, empates: c.empate,
		porcentajeInicia: 100 * p, ic95: [100 * lo, 100 * hi], ic95Metodo: 'Wilson, sobre partidas decididas (sin empates)',
		turnosMedios: c.turnos / n, motivos,
		tamanoMazoMedio: c.tamano / (2 * n), tamanoMazoMin: c.tamMin, tamanoMazoMax: c.tamMax, manaMazoMedio: c.mana / (2 * n), manaMazoMax: c.manaMazoMax,
		sacrificiosIniciador: c.sacIniciador / n, sacrificiosSegundo: c.sacSegundo / n, cartasRestantesEnMazosAlFinal: c.mazoRestante / n,
		tablerosLlenosPorPartida: c.llenos / n, control: {azulInicia: 100 * c.azulInicia / n, azulGana: 100 * c.azulGana / n},
		porQuienInicia: {azul: {partidas: c.azIniGana + c.azIniPierde + c.azIniEmpate, ganaInicia: c.azIniGana, pierdeInicia: c.azIniPierde, empates: c.azIniEmpate},
			rojo: {partidas: c.roIniGana + c.roIniPierde + c.roIniEmpate, ganaInicia: c.roIniGana, pierdeInicia: c.roIniPierde, empates: c.roIniEmpate}}};
}

/** Reparte las partidas [0, N) entre los hilos y suma los contadores. */
async function correrValor(p, celda) {
	const N = p.partidas, K = Math.min(p.trabajos, N), partes = [];
	for (let i = 0; i < K; i++) partes.push([Math.floor(N * i / K), Math.floor(N * (i + 1) / K)]);
	if (K === 1) return jugarLote(p, celda, 0, N);
	const res = await Promise.all(partes.map(([d, h]) => new Promise((ok, mal) => {
		const w = new Worker(__filename, {workerData: {p, celda, desde: d, hasta: h}});
		w.once('message', ok); w.once('error', mal);
	})));
	return res.reduce(sumar);
}

(async () => {
	const p = parsear(process.argv.slice(2));
	const t0 = require('./motor.js')();
	if (p.maxMana === undefined) p.maxMana = t0.Game.MAX_DECK_MANA;
	if (!Array.isArray(t0.Game.CARTAS) || !t0.Game.CARTAS.length) { console.error('No se cargó el catálogo Game.CARTAS (js/datos/cartas.js).'); process.exit(1); }
	if (p.defecto) p.valores = [t0.Game.FIRST_PLAYER_EXTRA_MANA];
	const inicio = Date.now(), filas = [];
	const vidas = p.vidas || [t0.Game.START_LIFE], manas = p.manas || [t0.Game.START_MANA], vidasExtra = p.vidasExtra || [t0.Game.FIRST_PLAYER_EXTRA_LIFE], rejilla = !!(p.vidas || p.manas || p.vidasExtra || p.defecto);
	console.log(`Equilibrio con mazos aleatorios: ${p.partidas} partidas por celda, vida ${vidas.join(',')}, maná inicial ${manas.join(',')}, extra de maná ${p.valores.join(',')}, vida extra ${vidasExtra.join(',')}, IA ${p.ia.join(' vs ')}, ` +
		`mazo: sin repetidas y maná <= ${p.maxMana}${p.maxCartas ? ', <= ' + p.maxCartas + ' cartas' : ''}, semillas ${p.semilla}..${p.semilla + p.partidas - 1}, ${p.trabajos} hilo(s)`);
	for (const vida of vidas) for (const mana of manas) for (const v of p.valores) for (const ve of vidasExtra) {
		const t1 = Date.now();
		const r = resumen({vida, mana, valor: v, vidaExtra: ve}, await correrValor(p, {vida, mana, valor: v, vidaExtra: ve}));
		r.segundos = (Date.now() - t1) / 1000;
		filas.push(r);
		console.log(`  vida ${vida}, maná ${mana}, extra maná ${v}, vida extra ${ve}: inicia ${r.porcentajeInicia.toFixed(1)} %, fin por vida ${r.porcentajeFinPorVida.toFixed(1)} % (${r.partidas} partidas, ${r.segundos.toFixed(1)} s)`);
	}
	const pc = (x, d) => x.toFixed(d === undefined ? 1 : d);
	const et = r => rejilla ? `${r.startLife}/${r.startMana}/${r.firstPlayerExtraMana}/${r.firstPlayerExtraLife}` : String(r.firstPlayerExtraMana), W = rejilla ? 12 : 5;
	const cab = rejilla ? 'v/m/em/ev' : 'extra';
	console.log('\nFin por vida y mano vacía por causa (% de las partidas; impagable = no podía pagar ninguna carta al llegar a su último turno)\n');
	console.log(cab.padStart(W) + ' | fin vida % [IC 95 %]  | mano vacía % (impagable / otra) | otros % | inicia % [IC 95 %]   | turnos | daño inicia/segundo | maná fin gan./perd. | cartas en mazos');
	for (const r of filas)
		console.log(`${et(r).padStart(W)} | ${pc(r.porcentajeFinPorVida).padStart(5)} [${pc(r.ic95FinPorVida[0])}-${pc(r.ic95FinPorVida[1])}]`.padEnd(W + 25) +
			` | ${pc(r.porcentajeManoVacia).padStart(5)} (${pc(r.manoVaciaImpagable.porcentaje)} / ${pc(r.manoVaciaOtraCausa.porcentaje)})`.padEnd(32) + ` | ${pc(r.porcentajeOtrosMotivos).padStart(5)}` +
			` | ${pc(r.porcentajeInicia).padStart(5)} [${pc(r.ic95[0])}-${pc(r.ic95[1])}]`.padEnd(23) + ` | ${pc(r.turnosMedios).padStart(6)} | ${pc(r.danoMedioInicia)} / ${pc(r.danoMedioSegundo)}`.padEnd(22) +
			` | ${r.manaFinalGanador === null ? '-' : pc(r.manaFinalGanador)} / ${r.manaFinalPerdedor === null ? '-' : pc(r.manaFinalPerdedor)}`.padEnd(22) + ` | ${pc(r.cartasRestantesEnMazosAlFinal)}`);
	console.log('\nQuien inicia: % de victorias (sin empates) con intervalo de confianza al 95 % (Wilson)\n');
	console.log(cab.padStart(W) + ' | partidas | inicia %  [IC 95 %]        | inicia | segundo | empates | turnos | tam.mazo (min-máx) | maná mazo (máx)');
	for (const r of filas)
		console.log(`${et(r).padStart(W)} | ${String(r.partidas).padStart(8)} | ${pc(r.porcentajeInicia).padStart(5)}  [${pc(r.ic95[0])} - ${pc(r.ic95[1])}]`.padEnd(46) +
			` | ${String(r.victoriasInicia).padStart(6)} | ${String(r.victoriasSegundo).padStart(7)} | ${String(r.empates).padStart(7)} | ${pc(r.turnosMedios).padStart(6)} | ` +
			`${pc(r.tamanoMazoMedio).padStart(5)} (${r.tamanoMazoMin}-${r.tamanoMazoMax})`.padEnd(19) + ` | ${pc(r.manaMazoMedio)} (${r.manaMazoMax})`);
	console.log('\nMotivo de fin de partida (% de las partidas; entre paréntesis, % de victorias de quien inicia en ese motivo)\n');
	const motivos = ['vida', 'mano vacía', 'sin cartas', 'maná'];
	console.log(cab.padStart(W) + ' | ' + motivos.map(m => m.padEnd(16)).join(' | '));
	for (const r of filas)
		console.log(`${et(r).padStart(W)} | ` + motivos.map(m => {
			const x = r.motivos[m]; return (x ? `${pc(x.porcentaje)} (${x.porcentajeIniciaSinEmpates === null ? '-' : pc(x.porcentajeIniciaSinEmpates, 0)})` : '0.0').padEnd(16);
		}).join(' | '));
	console.log('\n' + cab + ' | sacrificios por partida (inicia / segundo) | cartas que quedan en los mazos al final | tableros llenos');
	for (const r of filas)
		console.log(`${et(r).padStart(W)} | ${pc(r.sacrificiosIniciador, 2)} / ${pc(r.sacrificiosSegundo, 2)}`.padEnd(46) + ` | ${pc(r.cartasRestantesEnMazosAlFinal)} | ${pc(r.tablerosLlenosPorPartida, 2)}`);
	console.log('\nDesglose por quién inicia (azul = ' + p.ia[0] + ', rojo = ' + p.ia[1] + '): % de victorias de quien inicia sin empates\n');
	console.log(cab.padStart(W) + ' | inicia azul: partidas, % gana inicia | inicia rojo: partidas, % gana inicia');
	for (const r of filas) {
		const f = x => `${String(x.partidas).padStart(5)}, ${(x.ganaInicia + x.pierdeInicia ? pc(100 * x.ganaInicia / (x.ganaInicia + x.pierdeInicia)) : '-').padStart(5)} %`;
		console.log(`${et(r).padStart(W)} | ${f(r.porQuienInicia.azul).padEnd(35)} | ${f(r.porQuienInicia.rojo)}`);
	}
	// el valor más equilibrado: el de % de inicia más cercano a 50
	const mejor = filas.reduce((a, b) => Math.abs(b.porcentajeInicia - 50) < Math.abs(a.porcentajeInicia - 50) ? b : a);
	const total = (Date.now() - inicio) / 1000;
	console.log(`\nCelda más cercana al 50 %: ${et(mejor)} (${pc(mejor.porcentajeInicia)} %). Tiempo total: ${pc(total)} s.`);
	if (p.json) {
		const d = new Date(), z = x => String(x).padStart(2, '0');
		const fecha = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
		const ruta = p.salida || path.join(__dirname, 'resultados', `equilibrio_${fecha}.json`);
		fs.mkdirSync(path.dirname(ruta), {recursive: true});
		fs.writeFileSync(ruta, JSON.stringify({fecha: d.toISOString(), parametros: {partidasPorValor: p.partidas, partidasPorCelda: p.partidas, valores: p.valores, vidas, manas, vidasExtra, semillaBase: p.semilla,
			ia: {azul: p.ia[0], rojo: p.ia[1]}, maxManaMazo: p.maxMana, maxCartasMazo: p.maxCartas || null, hilos: p.trabajos},
			segundos: total, resultados: filas, masEquilibrado: mejor.firstPlayerExtraMana, masEquilibradoCelda: {vida: mejor.startLife, mana: mejor.startMana, extra: mejor.firstPlayerExtraMana, vidaExtra: mejor.firstPlayerExtraLife}}, null, 2));
		console.log('JSON: ' + ruta);
	}
})().catch(e => { console.error(e); process.exit(1); });
