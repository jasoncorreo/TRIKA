// MEDICIÓN DE LOS NIVELES DE IA (fase 1): IA contra IA sobre el motor puro, mazos aleatorios, reglas = Engine.DEFAULT_RULES completas.
// Cada semilla se juega DOS veces con los mismos mazos y los papeles cambiados (A azul / A rojo), para quitar la ventaja de color y de mazo.
//   --inicio alternado (por defecto): sin subasta, el azul inicia siempre; como A cambia de color, A inicia una de las dos
//   --inicio subasta: con la subasta de las reglas (quien empieza lo decide ella)
// Por cruce: % de victorias de A con IC95 Wilson, % de empates, turnos por jugador, finales por motivo, ms medio y máximo por decisión
// de cada IA, decisiones cortadas por tiempo y decisiones que superaron limiteMs.
//
// Uso: node test/medir_niveles.js [opciones]      (npm run medir-niveles -- [opciones])
//   --cruces A-B,C-D   (por defecto: NOVATO-INICIADO, INICIADO-APRENDIZ, APRENDIZ-GUARDIAN, GUARDIAN-HECHICERO, HECHICERO-LEYENDA y cada nivel contra BALANCED y RANDOM)
//   --partidas N       partidas por cruce (por defecto 500; se juegan en parejas de semilla)
//   --semilla S        la pareja k usa la semilla S+k (por defecto 1)
//   --trabajos K       hilos (por defecto, los núcleos)
//   --inicio alternado|subasta
//   --param JSON       sobrescribe Game.NIVELES_IA / Game.VALORACION_IA (mezcla profunda), p. ej. '{"HECHICERO":{"busqueda":{"muestras":4}}}'
//   --salida DIR       carpeta del JSON (por defecto test/resultados)
//   --sin-json         no escribe el JSON
const path = require('path'), fs = require('fs'), os = require('os');
const {Worker, isMainThread, parentPort, workerData} = require('worker_threads');
const {jugarPartida} = require('./partida_ia.js');

const NIVELES = ['NOVATO', 'INICIADO', 'APRENDIZ', 'GUARDIAN', 'HECHICERO', 'LEYENDA'];
const MOTIVOS = ['v', 'm', 's', 'd', 'n', 't', 'o'];   // vida, maná, sin jugadas, mazo, nexos, tríada, otros

function mezclaProfunda(dest, org) {
	for (const k of Object.keys(org)) {
		if (org[k] && typeof org[k] === 'object' && !Array.isArray(org[k]) && dest[k] && typeof dest[k] === 'object') mezclaProfunda(dest[k], org[k]);
		else dest[k] = org[k];
	}
}

// ------------------------------------------------------------------ hilo de trabajo
if (!isMainThread) {
	const t = require('./motor.js')();
	const {Engine, Game} = t;
	const defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
	if (workerData && workerData.param) {
		// el contexto vm tiene sus propios objetos: se mezcla dentro de ellos
		mezclaProfunda(Game.NIVELES_IA, workerData.param.NIVELES_IA || workerData.param);
		if (workerData.param.VALORACION_IA) mezclaProfunda(Game.VALORACION_IA, workerData.param.VALORACION_IA);
	}
	parentPort.on('message', tarea => {
		if (tarea.fin) process.exit(0);
		for (const k of Object.keys(defecto)) Game[k] = JSON.parse(JSON.stringify(defecto[k]));
		if (tarea.inicio === 'alternado') Game.START_AUCTION = false;
		Game.CARDS_TO_WIN = Game.START_LIFE;
		const recs = [];
		for (let k = tarea.desde; k < tarea.hasta; k++) {
			for (let lado = 0; lado < 2; lado++) {   // lado 0: A azul; lado 1: A rojo
				const s = Engine.createGame({rules: Game, seed: tarea.semilla + k, catalog: Game.CARTAS, inicia: tarea.inicio === 'alternado' ? Engine.PLAYER : undefined});
				const tiempos = [];
				jugarPartida(t, s, lado === 0 ? tarea.a : tarea.b, lado === 0 ? tarea.b : tarea.a, {tiempos});
				const w = Engine.winner(s), r = s.loseReason;
				const aGana = w === 0 ? null : ((w > 0) === (lado === 0));
				recs.push({lado, a: aGana === null ? 0.5 : (aGana ? 1 : 0), mot: r === undefined ? 'v' : (r === 'moves' || r === 'hand') ? 's' : r === 'mana' ? 'm' : r === 'deck' ? 'd' : r === 'nexos' ? 'n' : r === 'triada' ? 't' : 'o',
					turnos: s.player.turns + s.opponent.turns, empate: w === 0,
					// decisiones de A y de B: [n, suma ms, máx ms, cortadas, superaron el límite]
					t: [0, 1].map(quien => { const mia = tiempos.filter(x => (x.azul === (lado === 0)) === (quien === 0)); return [mia.length, mia.reduce((u, x) => u + x.ms, 0), mia.reduce((u, x) => Math.max(u, x.ms), 0), mia.filter(x => x.cortada).length, mia.filter(x => x.ms > (Game.NIVELES_IA[quien === 0 ? tarea.a : tarea.b] ? Game.NIVELES_IA[quien === 0 ? tarea.a : tarea.b].limiteMs : Infinity)).length]; })});
			}
		}
		parentPort.postMessage({id: tarea.id, cruce: tarea.cruce, desde: tarea.desde, recs});
	});
	return;
}

// ------------------------------------------------------------------ estadística
function wilson(x, n) {
	if (n === 0) return [NaN, NaN, NaN];
	const z = 1.96, p = x / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
	return [100 * p, 100 * (c - m), 100 * (c + m)];
}
const f = (x, d) => Number.isFinite(x) ? x.toFixed(d === undefined ? 1 : d) : '-';

function analiza(recs) {
	const n = recs.length, empates = recs.filter(r => r.empate).length, dec = recs.filter(r => !r.empate);
	const [p, lo, hi] = wilson(dec.filter(r => r.a === 1).length, dec.length);
	const M = {partidas: n, gana: p, ic95: [lo, hi], empates: 100 * empates / n, turnosPorJugador: recs.reduce((u, r) => u + r.turnos, 0) / n / 2, fin: {}, tiempo: [{}, {}]};
	for (const m of MOTIVOS) M.fin[m] = 100 * recs.filter(r => r.mot === m).length / n;
	for (const q of [0, 1]) {
		const T = recs.reduce((u, r) => u.map((v, i) => i === 2 ? Math.max(v, r.t[q][i]) : v + r.t[q][i]), [0, 0, 0, 0, 0]);
		M.tiempo[q] = {decisiones: T[0], medioMs: T[0] ? T[1] / T[0] : 0, maxMs: T[2], cortadas: T[3], superaronLimite: T[4]};
	}
	return M;
}

// ------------------------------------------------------------------ programa principal
function parseArgs() {
	const o = {partidas: 500, semilla: 1, trabajos: Math.max(1, os.cpus().length), salida: path.join(__dirname, 'resultados'), json: true, cruces: null, inicio: 'alternado', param: null};
	const a = process.argv.slice(2);
	for (let i = 0; i < a.length; i++) {
		const sig = () => a[++i];
		if (a[i] === '--partidas') o.partidas = +sig(); else if (a[i] === '--semilla') o.semilla = +sig();
		else if (a[i] === '--trabajos') o.trabajos = +sig(); else if (a[i] === '--salida') o.salida = sig();
		else if (a[i] === '--sin-json') o.json = false; else if (a[i] === '--cruces') o.cruces = sig().split(',');
		else if (a[i] === '--inicio') o.inicio = sig(); else if (a[i] === '--param') o.param = JSON.parse(sig());
		else { console.error('opción desconocida: ' + a[i]); process.exit(2); }
	}
	if (o.inicio !== 'alternado' && o.inicio !== 'subasta') { console.error('--inicio: alternado o subasta'); process.exit(2); }
	return o;
}

async function main() {
	const P = parseArgs();
	const cruces = P.cruces || [['NOVATO', 'INICIADO'], ['INICIADO', 'APRENDIZ'], ['APRENDIZ', 'GUARDIAN'], ['GUARDIAN', 'HECHICERO'], ['HECHICERO', 'LEYENDA']].map(c => c.join('-'))
		.concat([].concat(...NIVELES.map(n => [n + '-BALANCED', n + '-RANDOM'])));
	const parejas = Math.ceil(P.partidas / 2), TROZO = Math.max(1, Math.min(25, Math.ceil(parejas / P.trabajos))), tareas = [], recs = {}, restantes = {};
	for (const c of cruces) {
		const [a, b] = c.split('-');
		recs[c] = []; restantes[c] = Math.ceil(parejas / TROZO);
		for (let d = 0; d < parejas; d += TROZO) tareas.push({id: tareas.length, cruce: c, a, b, desde: d, hasta: Math.min(parejas, d + TROZO), semilla: P.semilla, inicio: P.inicio});
	}
	console.log(`Medición de niveles: ${cruces.length} cruces, ${parejas * 2} partidas por cruce (${parejas} semillas x 2 colores; semillas ${P.semilla}..), inicio ${P.inicio}, ${P.trabajos} hilo(s).`);
	const t0 = Date.now(), pendientes = tareas.slice(), res = {};
	await new Promise(resolve => {
		let vivos = 0;
		const lanza = w => { const tk = pendientes.shift(); if (!tk) w.postMessage({fin: true}); else w.postMessage(tk); };
		for (let i = 0; i < Math.min(P.trabajos, tareas.length); i++) {
			const w = new Worker(__filename, {workerData: {param: P.param}}); vivos++;
			w.on('message', m => {
				recs[m.cruce] = recs[m.cruce].concat(m.recs);
				if (--restantes[m.cruce] === 0) res[m.cruce] = analiza(recs[m.cruce]);
				lanza(w);
			});
			w.on('exit', () => { if (--vivos === 0) resolve(); });
			w.on('error', e => { console.error(e); process.exit(1); });
			lanza(w);
		}
	});
	console.log('\n| cruce (A-B) | gana A % [IC95] | empates % | turnos/jug | fin vida/maná/sin jug./mazo/nexos/tríada % | ms medio A / B | ms máx A / B | cortadas A / B | > límite A / B |');
	console.log('|---|---|---|---|---|---|---|---|---|');
	for (const c of cruces) {
		const M = res[c], A = M.tiempo[0], B = M.tiempo[1];
		console.log(`| ${c} | ${f(M.gana)} [${f(M.ic95[0])}-${f(M.ic95[1])}] | ${f(M.empates)} | ${f(M.turnosPorJugador)} | ${['v', 'm', 's', 'd', 'n', 't'].map(m => f(M.fin[m], 0)).join('/')} | ${f(A.medioMs, 0)} / ${f(B.medioMs, 0)} | ${f(A.maxMs, 0)} / ${f(B.maxMs, 0)} | ${A.cortadas} / ${B.cortadas} | ${A.superaronLimite} / ${B.superaronLimite} |`);
	}
	if (P.json) {
		fs.mkdirSync(P.salida, {recursive: true});
		fs.writeFileSync(path.join(P.salida, `medir_niveles_${P.partidas}p_s${P.semilla}_${P.inicio}.json`), JSON.stringify({param: P.param, inicio: P.inicio, partidas: parejas * 2, semillaBase: P.semilla, cruces: cruces.map(c => ({cruce: c, metricas: res[c]}))}));
	}
	console.log(`\ntiempo total ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
main();
