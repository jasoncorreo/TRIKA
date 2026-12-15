// MEDICIÓN DE LOS BONOS NUEVOS (15-dic-2026): IA contra IA sobre el motor puro, mazos aleatorios, mismas semillas en todas las configuraciones.
// Por configuración: % de victorias de quien inicia (IC 95 Wilson), turnos por jugador, finales por motivo, veces por partida de cada bono y multiplicador,
// maná por jugador y partida según la fuente, y remontadas (gana quien iba perdiendo en vida con los dos habiendo jugado 5 y 10 turnos).
//
// Uso: node test/medir_bonos.js [opciones]      (npm run medir-bonos -- [opciones])
//   --partidas N     por configuración (por defecto 1000)
//   --config A,B     configuraciones (por defecto todas; --lista las muestra). Si una regla no existe aún en Engine.DEFAULT_RULES, se avisa y no se mide.
//   --semilla S      la partida k usa la semilla S+k (por defecto 1)
//   --ia AZUL,ROJO   por defecto BALANCED,BALANCED
//   --trabajos K     hilos (por defecto, los núcleos)
//   --salida DIR     carpeta del JSON resumido (por defecto test/resultados): medir_bonos_<N>p_s<semilla>.json
//   --sin-json       no escribir JSON
//   --lista          imprime las configuraciones y sale
const path = require('path'), fs = require('fs'), os = require('os');
const {Worker, isMainThread, parentPort} = require('worker_threads');
const {jugarPartida, crearPartida, BONOS_JUGADA, TODOS_BONOS} = require('./partida_ia.js');

const NUEVOS = ['TRIADA', 'ESCALERA', 'ESPEJO', 'VENGANZA', 'VINCULO', 'ASEDIO', 'RACHA'];
const on = (...bs) => { const r = {}; for (const b of bs) r['BONUS_' + b] = true; return r; };
const TODOS_REGLAS = Object.assign(on(...NUEVOS, 'UMBRAL', 'RESILIENCIA', 'ULTRA'), {RACHA_CONDICION: 'linea', RESILIENCIA_MODO: 'absoluto', ASEDIO_BORDES: true});
const CONFIGS = {
	BASE: {}, BASE_EXH3: {EXHUMAR_VALUE: 3},
	TRIADA: on('TRIADA'), ESCALERA: on('ESCALERA'), ESPEJO: on('ESPEJO'), VENGANZA: on('VENGANZA'), VINCULO: on('VINCULO'),
	ASEDIO: Object.assign(on('ASEDIO'), {ASEDIO_BORDES: false}), ASEDIO_BORDES: Object.assign(on('ASEDIO'), {ASEDIO_BORDES: true}),
	RACHA: Object.assign(on('RACHA'), {RACHA_CONDICION: 'linea'}), UMBRAL: on('UMBRAL'), ULTRA: on('ULTRA'),
	RESIL_ABS: Object.assign(on('RESILIENCIA'), {RESILIENCIA_MODO: 'absoluto'}), RESIL_REL: Object.assign(on('RESILIENCIA'), {RESILIENCIA_MODO: 'relativo'}),
	RACHA_CAPTURA: Object.assign(on('RACHA'), {RACHA_CONDICION: 'captura'}), RACHA_AMBAS: Object.assign(on('RACHA'), {RACHA_CONDICION: 'ambas'}),
	TODOS: TODOS_REGLAS, TODOS_EXH3: Object.assign({}, TODOS_REGLAS, {EXHUMAR_VALUE: 3})
};
// TODOS menos uno (cuánto aporta cada bono al conjunto), Venganza a +1 y paquetes
for (const b of NUEVOS.concat('UMBRAL', 'RESILIENCIA', 'ULTRA')) CONFIGS['SIN_' + b] = Object.assign({}, TODOS_REGLAS, {['BONUS_' + b]: false});
CONFIGS.VENGANZA1 = Object.assign(on('VENGANZA'), {VENGANZA_VALUE: 1});
CONFIGS.TODOS_VENG1 = Object.assign({}, TODOS_REGLAS, {VENGANZA_VALUE: 1});
CONFIGS.SUAVE = Object.assign({}, TODOS_REGLAS, {BONUS_VENGANZA: false, BONUS_ESCALERA: false, BONUS_ESPEJO: false});   // solo los que casi no mueven el equilibrio
CONFIGS.SUAVE_ESC = Object.assign({}, CONFIGS.SUAVE, {BONUS_ESCALERA: true});
// RACHA_LINEA = RACHA (no se repite)
const HITOS = [5, 10];
const MULTS = ['RESILIENCIA', 'ULTRA'];
const BONOS_NUEVOS_COLS = TODOS_BONOS;   // columnas de las tablas 2 y 3

// ------------------------------------------------------------------ hilo de trabajo
if (!isMainThread) {
	const t = require('./motor.js')();
	const {Engine, Game} = t;
	const defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
	parentPort.on('message', tarea => {
		if (tarea.fin) process.exit(0);
		for (const k of Object.keys(defecto)) Game[k] = JSON.parse(JSON.stringify(defecto[k]));
		Object.assign(Game, tarea.reglas);
		Game.CARDS_TO_WIN = Game.START_LIFE;
		const recs = [];
		for (let k = tarea.desde; k < tarea.hasta; k++) {
			const s = crearPartida(t, tarea.semilla + k);
			jugarPartida(t, s, tarea.ia[0], tarea.ia[1], {registro: true});
			const w = Engine.winner(s), reg = s.reg, serie = reg.serie;
			const difEn = N => (serie.length > 2 * N - 1 && s.player.turns + s.opponent.turns > 2 * N) ? (serie[2 * N - 1][0] - s.player.startLife) - (serie[2 * N - 1][1] - s.opponent.startLife) : null;
			const bonos = {};
			for (const b of TODOS_BONOS) { const x = reg.bonos[b]; if (x.veces[0] + x.veces[1] > 0) bonos[b] = [x.veces[0] + x.veces[1], x.mana[0] + x.mana[1], x.mana[s.first === Engine.PLAYER ? 0 : 1]]; }   // [2] = maná de quien inicia
			const mult = {};
			for (const [k2, v] of Object.entries(reg.multiplicadores)) if (k2 !== 'extraTotal') mult[k2] = v.veces[0] + v.veces[1];
			const ex = reg.multiplicadores.extraTotal || [0, 0];
			const r = s.loseReason;
			const vida = [Engine.life(s, Engine.PLAYER), Engine.life(s, Engine.OPPONENT)];
			recs.push({margen: Math.abs(vida[0] - vida[1]), ini: s.first === Engine.PLAYER ? 0 : 1, w: w > 0 ? 0 : w < 0 ? 1 : -1,
				mot: r === undefined ? 'v' : r === 'moves' || r === 'hand' ? 's' : r === 'mana' ? 'm' : r === 'deck' ? 'd' : 'o',
				turnos: s.player.turns + s.opponent.turns, bonos, mult, extra: ex[0] + ex[1], sac: reg.sacrificioMana[0] + reg.sacrificioMana[1], dif: HITOS.map(difEn)});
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
function analiza(recs, startMana) {
	const n = recs.length, dec = recs.filter(r => r.w >= 0), M = {partidas: n, decididas: dec.length};
	const [p, lo, hi] = wilson(dec.filter(r => r.w === r.ini).length, dec.length);
	M.pInicia = p; M.ic95 = [lo, hi];
	M.turnosPorJugador = recs.reduce((a, r) => a + r.turnos, 0) / n / 2;
	M.fin = {}; for (const m of ['v', 's', 'm', 'd', 'o']) M.fin[m] = 100 * recs.filter(r => r.mot === m).length / n;
	M.veces = {}; M.mana = {};
	const sum = (f) => recs.reduce((a, r) => a + f(r), 0);
	for (const b of TODOS_BONOS) { M.veces[b] = sum(r => r.bonos[b] ? r.bonos[b][0] : 0) / n; M.mana[b] = sum(r => r.bonos[b] ? r.bonos[b][1] : 0) / n / 2; }
	for (const m of MULTS) M.veces[m] = sum(r => r.mult[m] || 0) / n;
	M.mana.extra = sum(r => r.extra) / n / 2; M.mana.sacrificio = sum(r => r.sac) / n / 2; M.mana.inicial = startMana;
	const jugada = BONOS_JUGADA.reduce((a, b) => a + M.mana[b], 0);
	const otros = ['FURIA', 'TEMPLANZA', 'UMBRAL'].reduce((a, b) => a + M.mana[b], 0);
	const ganado = jugada + M.mana.extra + M.mana.EXHUMAR + M.mana.sacrificio + otros;
	M.mana.jugada = jugada; M.mana.ganado = ganado;
	M.pctExhumar = 100 * M.mana.EXHUMAR / Math.max(1e-9, ganado); M.pctJugada = 100 * (jugada + M.mana.extra) / Math.max(1e-9, ganado);
	M.margen = sum(r => r.margen) / n;
	M.manaInicia = {}; for (const b of TODOS_BONOS) M.manaInicia[b] = sum(r => r.bonos[b] ? r.bonos[b][2] : 0) / n;   // maná por partida de quien inicia (quien responde = 2 x mana - este)
	M.ganaInicia = recs.map(r => r.w < 0 ? 0.5 : r.w === r.ini ? 1 : 0);   // por semilla: comparación pareada con BASE (no va al JSON)
	M.remontada = {};
	HITOS.forEach((N, i) => {
		let con = 0, rem = 0;
		for (const r of dec) { const d = r.dif[i]; if (d === null || d === 0) continue; con++; if ((d > 0 ? 0 : 1) !== r.w) rem++; }
		M.remontada[N] = {conVentaja: con, remontadas: rem, pct: wilson(rem, con)[0]};
	});
	return M;
}

// ------------------------------------------------------------------ programa principal
function parseArgs() {
	const o = {partidas: 1000, semilla: 1, ia: ['BALANCED', 'BALANCED'], trabajos: Math.max(1, os.cpus().length), salida: path.join(__dirname, 'resultados'), json: true, config: null, lista: false};
	const a = process.argv.slice(2);
	for (let i = 0; i < a.length; i++) {
		const sig = () => a[++i];
		if (a[i] === '--partidas') o.partidas = +sig(); else if (a[i] === '--semilla') o.semilla = +sig();
		else if (a[i] === '--ia') o.ia = sig().split(','); else if (a[i] === '--trabajos') o.trabajos = +sig();
		else if (a[i] === '--salida') o.salida = sig(); else if (a[i] === '--sin-json') o.json = false;
		else if (a[i] === '--config') o.config = sig().split(','); else if (a[i] === '--lista') o.lista = true;
		else { console.error('opción desconocida: ' + a[i]); process.exit(2); }
	}
	return o;
}
const f = (x, d) => Number.isFinite(x) ? x.toFixed(d === undefined ? 1 : d) : '-';

async function main() {
	const P = parseArgs();
	if (P.lista) { for (const k of Object.keys(CONFIGS)) console.log(k.padEnd(14) + JSON.stringify(CONFIGS[k])); return; }
	const motor = require('./motor.js')();
	const defecto = motor.Engine.DEFAULT_RULES, startMana = defecto.START_MANA;
	let nombres = P.config || Object.keys(CONFIGS);
	nombres = nombres.map(n => n === 'RACHA_LINEA' ? 'RACHA' : n);
	const medir = [];
	for (const nm of nombres) {
		if (!CONFIGS[nm]) { console.error('configuración desconocida: ' + nm); process.exit(2); }
		const faltan = Object.keys(CONFIGS[nm]).filter(k => !(k in defecto));
		if (faltan.length) console.error(`AVISO: ${nm} no se mide: faltan en Engine.DEFAULT_RULES ${faltan.join(', ')}`); else medir.push(nm);
	}
	if (!medir.length) { console.error('nada que medir'); return; }
	const TROZO = Math.max(1, Math.min(100, Math.ceil(P.partidas / P.trabajos))), tareas = [], recs = {}, restantes = {};
	for (const nm of medir) { recs[nm] = new Array(P.partidas); restantes[nm] = Math.ceil(P.partidas / TROZO); for (let d = 0; d < P.partidas; d += TROZO) tareas.push({id: tareas.length, nombre: nm, reglas: CONFIGS[nm], desde: d, hasta: Math.min(P.partidas, d + TROZO), semilla: P.semilla, ia: P.ia}); }
	console.log(`Medición de bonos: ${P.ia.join(' vs ')}, ${P.partidas} partidas por configuración (semillas ${P.semilla}..${P.semilla + P.partidas - 1}), ${medir.length} configuraciones, ${P.trabajos} hilo(s).`);
	const t0 = Date.now(), pendientes = tareas.slice(), res = {};
	await new Promise(resolve => {
		let vivos = 0;
		const lanza = w => { const tk = pendientes.shift(); if (!tk) w.postMessage({fin: true}); else w.postMessage(tk); };
		for (let i = 0; i < P.trabajos; i++) {
			const w = new Worker(__filename); vivos++;
			w.on('message', m => {
				for (let j = 0; j < m.recs.length; j++) recs[m.nombre][m.desde + j] = m.recs[j];
				if (--restantes[m.nombre] === 0) res[m.nombre] = analiza(recs[m.nombre], startMana);
				lanza(w);
			});
			w.on('exit', () => { if (--vivos === 0) resolve(); });
			w.on('error', e => { console.error(e); process.exit(1); });
			lanza(w);
		}
	});
	const fila = (nm, cols) => '| ' + [nm].concat(cols).join(' | ') + ' |';
	const cab = (cols) => '| ' + cols.join(' | ') + ' |\n|' + cols.map(() => '---').join('|') + '|';
	console.log('\n### 1. General');
	console.log(cab(['config', 'inicia % [IC95]', 'turnos/jug', 'vida %', 'sin jug. %', 'maná %', 'mazo %', 'otros %', 'remont. t5 % (n)', 'remont. t10 % (n)']));
	for (const nm of medir) { const M = res[nm], r5 = M.remontada[5], r10 = M.remontada[10];
		console.log(fila(nm, [`${f(M.pInicia)} [${f(M.ic95[0])}-${f(M.ic95[1])}]`, f(M.turnosPorJugador), f(M.fin.v), f(M.fin.s), f(M.fin.m), f(M.fin.d), f(M.fin.o), `${f(r5.pct)} (${r5.conVentaja})`, `${f(r10.pct)} (${r10.conVentaja})`])); }
	const colsV = TODOS_BONOS.concat(MULTS);
	console.log('\n### 2. Veces por partida (suma de los dos jugadores)');
	console.log(cab(['config'].concat(colsV)));
	for (const nm of medir) console.log(fila(nm, colsV.map(b => f(res[nm].veces[b], 2))));
	console.log(`\n### 3. Maná por jugador y partida según la fuente (maná inicial aparte: ${startMana})`);
	console.log(cab(['config'].concat(TODOS_BONOS, ['extra mult.', 'sacrificio', 'total ganado', '% Exhumar', '% bonos jugada'])));
	for (const nm of medir) { const M = res[nm];
		console.log(fila(nm, TODOS_BONOS.map(b => f(M.mana[b], 2)).concat([f(M.mana.extra, 2), f(M.mana.sacrificio, 2), f(M.mana.ganado, 2), f(M.pctExhumar), f(M.pctJugada)]))); }
	console.log('(% bonos jugada incluye el extra de los multiplicadores)');
	if (res.BASE) {
		console.log('\n### 4. Diferencia con BASE en las MISMAS semillas (puntos de victorias de quien inicia) y reparto del maná de los bonos de jugada');
		console.log(cab(['config', 'dif. pareada [IC95]', 'margen final de vida', 'maná bonos: inicia', 'maná bonos: responde', 'bono propio: inicia / responde']));
		for (const nm of medir) { const M = res[nm], d = M.ganaInicia.map((x, i) => x - res.BASE.ganaInicia[i]), n = d.length, m = d.reduce((a, b) => a + b, 0) / n;
			const ee = 1.96 * Math.sqrt(d.reduce((a, b) => a + (b - m) * (b - m), 0) / (n - 1) / n), ini = BONOS_JUGADA.reduce((a, b) => a + M.manaInicia[b], 0), b1 = Object.keys(CONFIGS[nm]).map(k => k.replace('BONUS_', '')).filter(b => TODOS_BONOS.includes(b))[0];
			console.log(fila(nm, [`${f(100 * m)} [${f(100 * (m - ee))} a ${f(100 * (m + ee))}]`, f(M.margen), f(ini, 2), f(2 * M.mana.jugada - ini, 2), b1 ? `${f(M.manaInicia[b1], 2)} / ${f(2 * M.mana[b1] - M.manaInicia[b1], 2)}` : '-'])); }
	}
	for (const nm of medir) delete res[nm].ganaInicia;
	if (P.json) {
		fs.mkdirSync(P.salida, {recursive: true});
		const arch = path.join(P.salida, `medir_bonos_${P.partidas}p_s${P.semilla}.json`);
		fs.writeFileSync(arch, JSON.stringify({ia: P.ia, partidas: P.partidas, semillaBase: P.semilla, configuraciones: medir.map(nm => ({nombre: nm, reglas: CONFIGS[nm], metricas: res[nm]}))}));
	}
	console.log(`\ntiempo total ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
main();
