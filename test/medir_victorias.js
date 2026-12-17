// MEDICIÓN DE LAS VICTORIAS ALTERNATIVAS (16-dic-2026): IA contra IA sobre el motor puro, mazos aleatorios, mismas semillas en todas las filas.
// Filas = configuración de victorias (NINGUNA, NEXOS, TRIADA, AMBAS) x pareja de IA (BALANCED/BALANCED, STRATEGIST/STRATEGIST) x subasta (con, sin) = 16.
// Todas las demás reglas son las de Engine.DEFAULT_RULES (¡PRIMER GOLPE! activo, ESQUINA_INICIO...).
// Por fila: % de victorias de quien inicia (IC 95 Wilson), % de partidas por motivo (vida, nexos, triada, mana, deck, moves, otros), turnos por jugador
// de cada motivo y en total, cartas ofrecidas en la subasta (media por jugador, de quien inicia y del ganador de la partida) y alertas.
//
// Uso: node test/medir_victorias.js [opciones]      (npm run medir-victorias -- [opciones])
//   --partidas N     por fila (por defecto 1000)
//   --semilla S      la partida k usa la semilla S+k en todas las filas (por defecto 1)
//   --trabajos K     hilos (por defecto, los núcleos)
//   --salida DIR     carpeta del JSON y del informe .md (por defecto test/resultados): medir_victorias_<N>p_s<semilla>.json / .md
//   --ia A,B         una sola pareja en lugar de las dos (p. ej. BALANCED,BALANCED o BALANCED,STRATEGIST; se mide una fila de cada)
//   --sin-archivos   no escribir JSON ni informe
const path = require('path'), fs = require('fs'), os = require('os');
const {Worker, isMainThread, parentPort} = require('worker_threads');
const {jugarPartida, crearPartida} = require('./partida_ia.js');

const CONFIGS = {
	NINGUNA: {VICTORIA_NEXOS: false, VICTORIA_TRIADA: false}, NEXOS: {VICTORIA_NEXOS: true, VICTORIA_TRIADA: false},
	TRIADA: {VICTORIA_NEXOS: false, VICTORIA_TRIADA: true}, AMBAS: {VICTORIA_NEXOS: true, VICTORIA_TRIADA: true}
};
const MOTIVOS = ['vida', 'nexos', 'triada', 'mana', 'deck', 'moves', 'otros'];
const motivo = r => r === undefined ? 'vida' : (r === 'moves' || r === 'hand' || r === 'cards') ? 'moves' : MOTIVOS.includes(r) ? r : 'otros';

// ------------------------------------------------------------------ hilo de trabajo
if (!isMainThread) {
	const t = require('./motor.js')();
	const {Engine, Game} = t;
	const defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
	parentPort.on('message', tarea => {
		if (tarea.fin) process.exit(0);
		for (const k of Object.keys(defecto)) Game[k] = JSON.parse(JSON.stringify(defecto[k]));
		Object.assign(Game, CONFIGS[tarea.config]);
		if (!tarea.subasta) Game.START_AUCTION = false;
		Game.CARDS_TO_WIN = Game.START_LIFE;
		const recs = [];
		for (let k = tarea.desde; k < tarea.hasta; k++) {
			const s = crearPartida(t, tarea.semilla + k);
			jugarPartida(t, s, tarea.ia[0], tarea.ia[1]);
			const w = Engine.winner(s), ini = s.first === Engine.PLAYER ? 0 : 1, a = s.auction;
			const rec = {ini, w: w > 0 ? 0 : w < 0 ? 1 : -1, mot: motivo(s.loseReason), turnos: s.player.turns + s.opponent.turns};
			if (a && a.mode === 'cartas') rec.sub = [a.player, a.opponent];   // cartas ofrecidas por [azul, rojo]
			recs.push(rec);
		}
		parentPort.postMessage({id: tarea.id, fila: tarea.fila, desde: tarea.desde, recs});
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
function analiza(recs, fila) {
	const n = recs.length, dec = recs.filter(r => r.w >= 0), M = {partidas: n};
	const [p, lo, hi] = wilson(dec.filter(r => r.w === r.ini).length, dec.length);
	M.pInicia = p; M.ic95 = [lo, hi];
	M.motivo = {}; M.turnosMotivo = {};
	for (const m of MOTIVOS) {
		const g = recs.filter(r => r.mot === m);
		M.motivo[m] = 100 * g.length / n; M.turnosMotivo[m] = media(g.map(r => r.turnos / 2));
	}
	M.turnosPorJugador = media(recs.map(r => r.turnos / 2)); M.turnosTotal = media(recs.map(r => r.turnos));
	const cs = recs.filter(r => r.sub);
	if (cs.length) {
		M.subasta = {partidas: cs.length, porJugador: media(cs.map(r => (r.sub[0] + r.sub[1]) / 2)),
			quienInicia: media(cs.map(r => r.sub[r.ini])), ganador: media(cs.filter(r => r.w >= 0).map(r => r.sub[r.w]))};
	}
	M.alertas = [];
	const activa = {nexos: fila.config === 'NEXOS' || fila.config === 'AMBAS', triada: fila.config === 'TRIADA' || fila.config === 'AMBAS'};
	for (const m of ['nexos', 'triada'])
		if (activa[m] && (M.motivo[m] > 30 || M.motivo[m] < 2)) M.alertas.push(`${m} ${M.motivo[m].toFixed(1)} % de las partidas (fuera de 2-30 %)`);
	if (fila.subasta && (M.pInicia < 45 || M.pInicia > 58)) M.alertas.push(`quien inicia gana ${M.pInicia.toFixed(1)} % (fuera de 45-58 % con subasta)`);
	return M;
}

// ------------------------------------------------------------------ programa principal
function parseArgs() {
	const o = {partidas: 1000, semilla: 1, trabajos: Math.max(1, os.cpus().length), salida: path.join(__dirname, 'resultados'), archivos: true,
		ias: [['BALANCED', 'BALANCED'], ['STRATEGIST', 'STRATEGIST']]};
	const a = process.argv.slice(2);
	for (let i = 0; i < a.length; i++) {
		const sig = () => a[++i];
		if (a[i] === '--partidas') o.partidas = +sig(); else if (a[i] === '--semilla') o.semilla = +sig();
		else if (a[i] === '--trabajos') o.trabajos = +sig(); else if (a[i] === '--salida') o.salida = sig();
		else if (a[i] === '--ia') o.ias = [sig().split(',')]; else if (a[i] === '--sin-archivos') o.archivos = false;
		else { console.error('opción desconocida: ' + a[i]); process.exit(2); }
	}
	return o;
}
const f = (x, d) => Number.isFinite(x) ? x.toFixed(d === undefined ? 1 : d) : '-';
const nombre = fl => `${fl.config} ${fl.ia[0] === fl.ia[1] ? fl.ia[0] : fl.ia.join('/')} ${fl.subasta ? 'sub' : 'sin'}`;

async function main() {
	const P = parseArgs();
	const filas = [];
	for (const ia of P.ias) for (const subasta of [true, false]) for (const config of Object.keys(CONFIGS)) filas.push({config, ia, subasta});
	const TROZO = Math.max(1, Math.min(100, Math.ceil(P.partidas / P.trabajos))), tareas = [], recs = [], restantes = [];
	filas.forEach((fl, i) => {
		recs[i] = new Array(P.partidas); restantes[i] = Math.ceil(P.partidas / TROZO);
		for (let d = 0; d < P.partidas; d += TROZO) tareas.push({id: tareas.length, fila: i, config: fl.config, ia: fl.ia, subasta: fl.subasta, desde: d, hasta: Math.min(P.partidas, d + TROZO), semilla: P.semilla});
	});
	console.log(`Medición de victorias alternativas: ${filas.length} filas x ${P.partidas} partidas (semillas ${P.semilla}..${P.semilla + P.partidas - 1}), ${P.trabajos} hilo(s).`);
	const t0 = Date.now(), pendientes = tareas.slice();
	await new Promise(resolve => {
		let vivos = 0;
		const lanza = w => { const tk = pendientes.shift(); if (!tk) w.postMessage({fin: true}); else w.postMessage(tk); };
		for (let i = 0; i < P.trabajos; i++) {
			const w = new Worker(__filename); vivos++;
			w.on('message', m => { for (let j = 0; j < m.recs.length; j++) recs[m.fila][m.desde + j] = m.recs[j]; restantes[m.fila]--; lanza(w); });
			w.on('exit', () => { if (--vivos === 0) resolve(); });
			w.on('error', e => { console.error(e); process.exit(1); });
			lanza(w);
		}
	});
	filas.forEach((fl, i) => { fl.nombre = nombre(fl); fl.reglas = CONFIGS[fl.config]; fl.metricas = analiza(recs[i], fl); });
	// ---- tabla resumida (consola) y informe .md
	const cab = cols => '| ' + cols.join(' | ') + ' |\n|' + cols.map(() => '---').join('|') + '|';
	const fil = (nm, cols) => '| ' + [nm].concat(cols).join(' | ') + ' |';
	const t1 = [cab(['fila', 'inicia % [IC95]', 'vida %', 'nexos %', 'triada %', 'maná %', 'mazo %', 'sin jug. %', 'otros %', 'turnos/jug'])];
	for (const fl of filas) { const M = fl.metricas;
		t1.push(fil(fl.nombre, [`${f(M.pInicia)} [${f(M.ic95[0])}-${f(M.ic95[1])}]`].concat(MOTIVOS.map(m => f(M.motivo[m])), [f(M.turnosPorJugador)]))); }
	const t2 = [cab(['fila'].concat(MOTIVOS.map(m => 'turno medio ' + m)).concat(['total (dos jugadores)']))];
	for (const fl of filas) t2.push(fil(fl.nombre, MOTIVOS.map(m => f(fl.metricas.turnosMotivo[m])).concat([f(fl.metricas.turnosTotal)])));
	const t3 = [cab(['fila', 'ofrecidas por jugador', 'de quien inicia', 'del ganador de la partida'])];
	for (const fl of filas.filter(x => x.subasta)) { const S = fl.metricas.subasta; t3.push(fil(fl.nombre, S ? [f(S.porJugador, 2), f(S.quienInicia, 2), f(S.ganador, 2)] : ['-', '-', '-'])); }
	const alertas = [];
	for (const fl of filas) for (const al of fl.metricas.alertas) alertas.push(`- **${fl.nombre}**: ${al}`);
	console.log('\n' + t1.join('\n'));
	console.log(alertas.length ? '\nALERTAS:\n' + alertas.join('\n') : '\n(sin alertas)');
	if (P.archivos) {
		fs.mkdirSync(P.salida, {recursive: true});
		const base = path.join(P.salida, `medir_victorias_${P.partidas}p_s${P.semilla}`);
		fs.writeFileSync(base + '.json', JSON.stringify({partidas: P.partidas, semillaBase: P.semilla, filas: filas.map(fl => ({nombre: fl.nombre, config: fl.config, reglas: fl.reglas, ia: fl.ia, subasta: fl.subasta, metricas: fl.metricas}))}));
		const md = [`# Victorias alternativas: medición (${P.partidas} partidas por fila, semillas ${P.semilla}..${P.semilla + P.partidas - 1})`, '',
			'IA contra IA sobre el motor puro, mazos aleatorios de set, reglas por defecto salvo las victorias alternativas (VICTORIA_NEXOS / VICTORIA_TRIADA). Mismas semillas en todas las filas.', '',
			'## 1. Quién inicia y cómo acaba cada partida', '', t1.join('\n'), '',
			'## 2. Turno medio por jugador en que termina cada motivo', '', t2.join('\n'), '',
			'## 3. Subasta de cartas (cartas ofrecidas de media)', '', t3.join('\n'), '',
			'## 4. Alertas', '', alertas.length ? alertas.join('\n') : 'Ninguna.', ''];
		fs.writeFileSync(base + '.md', md.join('\n'));
		console.log(`\nescrito ${path.relative(process.cwd(), base)}.json y .md`);
	}
	console.log(`tiempo total ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
main();
