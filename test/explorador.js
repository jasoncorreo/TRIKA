// EXPLORADOR DE APERTURAS (27-nov-2026): ¿dónde conviene poner la carta de la jugada N? IA contra IA con las reglas por defecto.
// Para cada casilla del tablero (en un marco NORMALIZADO por simetría, ver abajo) se juegan P partidas en las que la jugada N
// se fuerza a esa casilla (la carta la elige BalancedAI entre las de la mano que puede pagar); el resto de la partida la juegan dos
// BalancedAI. Resultado: mapa 4x4 del % de victorias de quien hizo la jugada N [IC 95 Wilson, sin empates].
//
// Uso: node test/explorador.js [opciones]
//   --jugada N       2 (1.ª carta de quien responde, por defecto), 3 (2.ª de quien inicia) o 4 (2.ª de quien responde)
//   --apertura A     ia (la 1.ª carta la pone BalancedAI, por defecto) | ancla (la pone la IA Estratega: esquina con el lado fuerte expuesto)
//   --partidas P     partidas por casilla (por defecto 100; las mismas semillas en todas las casillas: comparación pareada)
//   --semilla S      semilla base (por defecto 1)
//   --trabajos K     hilos (por defecto, los núcleos)
//   --sin-json       no escribe test/resultados/explorador_*.json
//
// Marco normalizado: se gira/refleja el tablero (8 simetrías del cuadrado) para que la 1.ª carta de la partida quede en la casilla 1
// (si es una esquina), 2 (medio de un borde) o 6 (centro). Si es una esquina, además, su lado expuesto MÁS DÉBIL queda hacia abajo
// (hacia la casilla 5) y el fuerte hacia la derecha (casilla 2); empate = al azar. Las casillas se numeran 1-16 como en las reglas.
// Ojo: girar el tablero no gira los valores de las cartas, así que el marco solo reetiqueta casillas respecto de la 1.ª carta.
// Casillas imposibles en esa jugada (ocupadas, prohibidas por la protección de la primera carta, o sin carta pagable) salen como «x».
'use strict';
const {Worker, isMainThread, parentPort} = require('worker_threads');
const os = require('os'), fs = require('fs'), path = require('path');
const {jugarPartida, crearPartida} = require('./partida_ia.js');

const N = 4, CELDAS = 16;
const rc = p => [Math.floor(p / N), p % N], pos = (r, c) => r * N + c;
/** Las 8 simetrías del tablero como mapas casilla -> casilla. */
const SIMETRIAS = [
	(r, c) => [r, c], (r, c) => [c, N - 1 - r], (r, c) => [N - 1 - r, N - 1 - c], (r, c) => [N - 1 - c, r],
	(r, c) => [r, N - 1 - c], (r, c) => [N - 1 - r, c], (r, c) => [c, r], (r, c) => [N - 1 - c, N - 1 - r]
].map(f => { const m = []; for (let p = 0; p < CELDAS; p++) { const [r, c] = rc(p); m.push(pos(...f(r, c))); } return m; });
const ESQUINAS = [0, 3, 12, 15], CENTRO = [5, 6, 9, 10];
const clase = p => ESQUINAS.includes(p) ? 'esquina' : CENTRO.includes(p) ? 'centro' : 'borde';
const REP = {esquina: 0, borde: 1, centro: 5};

// ------------------------------------------------------------------ hilo de trabajo
if (!isMainThread) {
	const t = require('./motor.js')();
	const {Engine, Game} = t;
	let caso = null;   // partida en curso: {s, jugada, apertura, objetivo (marco normalizado), g (mapa real -> normalizado), salto, mueve}
	/** BalancedAI con la jugada `caso.jugada` forzada a una casilla; con apertura «ancla», la 1.ª carta la pone la Estratega. */
	function ExploraAI(hand, board, elements) { t.StrategistAI.call(this, hand, board, elements); }
	ExploraAI.prototype = Object.create(t.StrategistAI.prototype);
	ExploraAI.prototype.constructor = ExploraAI;
	ExploraAI.prototype.AUCTION_RANGE = t.BalancedAI.prototype.AUCTION_RANGE;
	ExploraAI.prototype.choose = function() {
		const s = caso.s, ply = s.history.filter(h => h.type === 'play').length + 1;
		this._only = null;
		if (ply === 1 && caso.apertura === 'ancla') { this.plan = null; if (this.openAnchor()) return; }
		if (ply === caso.jugada && caso.mueve === undefined) {
			caso.mueve = s.turn;
			caso.g = marco(s, this);
			const real = caso.g.indexOf(caso.objetivo);
			const libre = t.AI.prototype.emptySpaces.call(this).includes(real) && this.hand.some(c => this.sacrificePlan(c, 0) !== null);
			if (!libre) { caso.salto = true; this.chooseByValue(); return; }
			this._only = [real];
			try { this.chooseByValue(); } finally { this._only = null; }
			if (this.nextCard === undefined || this.nextPosition !== real) { caso.salto = true; this.chooseByValue(); }
			return;
		}
		this.chooseByValue();
	};
	/** Simetría que lleva la 1.ª carta a su casilla representante (y, en una esquina, su lado expuesto débil hacia abajo). */
	function marco(s, ai) {
		const p1 = s.firstCardPos, rep = REP[clase(p1)];
		let gs = SIMETRIAS.filter(m => m[p1] === rep);
		if (rep === 0) {
			const card = s.board[p1];
			if (card) {
				const cr = ai.corners().find(o => o.pos === p1), a = ai.sideValue(card, p1, cr.sides[0]), b = ai.sideValue(card, p1, cr.sides[1]);
				if (a !== b) { const debil = ai.neighbor(p1, a < b ? cr.sides[0] : cr.sides[1]); gs = gs.filter(m => m[debil] === 4); }
			}
		}
		return gs[Math.floor(ai.random() * gs.length)];
	}
	t.AI_STYLES.EXPLORA = ExploraAI;
	parentPort.on('message', tarea => {
		if (tarea.fin) process.exit(0);
		const recs = [];
		for (let k = tarea.desde; k < tarea.hasta; k++) {
			const s = crearPartida(t, tarea.semilla + k);
			caso = {s, jugada: tarea.jugada, apertura: tarea.apertura, objetivo: tarea.celda, mueve: undefined, salto: false, g: null};
			jugarPartida(t, s, 'EXPLORA', 'EXPLORA');
			const w = Engine.winner(s);
			// [casilla normalizada, válida, clase de la 1.ª carta, ganó quien hizo la jugada N (1/0, -1 empate), quien la hizo inició (1/0)]
			recs.push([tarea.celda, caso.salto || caso.mueve === undefined || !Engine.isOver(s) ? 0 : 1, clase(s.firstCardPos), w === 0 ? -1 : (w > 0) === (caso.mueve === Engine.PLAYER) ? 1 : 0, caso.mueve === s.first ? 1 : 0]);
		}
		parentPort.postMessage({recs});
	});
	return;
}

// ------------------------------------------------------------------ programa principal
function wilson(x, n) {
	if (n === 0) return [NaN, NaN, NaN];
	const z = 1.96, p = x / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
	return [100 * p, 100 * (c - m), 100 * (c + m)];
}
function parseArgs() {
	const o = {jugada: 2, apertura: 'ia', partidas: 100, semilla: 1, trabajos: Math.max(1, os.cpus().length), json: true};
	const a = process.argv.slice(2);
	for (let i = 0; i < a.length; i++) {
		const sig = () => a[++i];
		if (a[i] === '--jugada') o.jugada = +sig(); else if (a[i] === '--apertura') o.apertura = sig();
		else if (a[i] === '--partidas') o.partidas = +sig(); else if (a[i] === '--semilla') o.semilla = +sig();
		else if (a[i] === '--trabajos') o.trabajos = +sig(); else if (a[i] === '--sin-json') o.json = false;
		else { console.error('opción desconocida: ' + a[i]); process.exit(2); }
	}
	if (![2, 3, 4].includes(o.jugada) || !['ia', 'ancla'].includes(o.apertura) || !(o.partidas > 0)) { console.error('opciones no válidas (ver la cabecera)'); process.exit(2); }
	return o;
}
const f = x => Number.isFinite(x) ? x.toFixed(0) : '-';

async function main() {
	const P = parseArgs(), TROZO = 50, tareas = [];
	for (let celda = 0; celda < CELDAS; celda++)
		for (let d = 0; d < P.partidas; d += TROZO) tareas.push({celda, desde: d, hasta: Math.min(P.partidas, d + TROZO), semilla: P.semilla, jugada: P.jugada, apertura: P.apertura});
	console.log(`Explorador: jugada ${P.jugada}, apertura ${P.apertura}, ${P.partidas} partidas por casilla (${P.partidas * CELDAS} en total, semillas ${P.semilla}..${P.semilla + P.partidas - 1}), ${P.trabajos} hilo(s).`);
	const t0 = Date.now(), recs = [];
	await new Promise(resolve => {
		let vivos = 0;
		const lanza = w => { const tk = tareas.shift(); w.postMessage(tk || {fin: true}); };
		for (let i = 0; i < Math.min(P.trabajos, tareas.length); i++) {
			const w = new Worker(__filename); vivos++;
			w.on('message', m => { recs.push(...m.recs); lanza(w); });
			w.on('exit', () => { if (--vivos === 0) resolve(); });
			w.on('error', e => { console.error(e); process.exit(1); });
			lanza(w);
		}
	});
	const salida = {jugada: P.jugada, apertura: P.apertura, partidasPorCasilla: P.partidas, semillaBase: P.semilla, marco: 'ver cabecera de test/explorador.js', mapas: {}};
	for (const cl of ['esquina', 'borde', 'centro']) {
		const g = recs.filter(r => r[2] === cl);
		if (!g.length) continue;
		const mapa = [];
		for (let c = 0; c < CELDAS; c++) {
			const v = g.filter(r => r[0] === c && r[1] === 1 && r[3] >= 0), [p, lo, hi] = wilson(v.filter(r => r[3] === 1).length, v.length);
			mapa.push({casilla: c + 1, n: v.length, pct: p, ic95: [lo, hi], muestras: g.filter(r => r[0] === c).length});
		}
		salida.mapas[cl] = mapa;
		const total = g.filter(r => r[0] === 0).length, inicia = g.filter(r => r[1] === 1 && r[4] === 1).length, val = g.filter(r => r[1] === 1).length;
		console.log(`\n1.ª carta en ${cl} (casilla ${REP[cl] + 1} del marco; ${total} partidas por casilla; la jugada ${P.jugada} la hizo quien ${inicia * 2 > val ? 'inicia' : 'responde'}): % de victorias de quien hizo la jugada ${P.jugada}`);
		const minN = Math.max(10, Math.round(total / 4));
		for (let r = 0; r < N; r++) {
			const fila = [];
			for (let c = 0; c < N; c++) { const m = mapa[pos(r, c)]; fila.push(m.n < minN ? '   x    ' : `${f(m.pct).padStart(3)}±${f((m.ic95[1] - m.ic95[0]) / 2).padEnd(2)}  `); }
			console.log('   ' + fila.join(' '));
		}
		const validas = mapa.filter(m => m.n >= minN).sort((a, b) => b.pct - a.pct);
		if (validas.length) console.log(`   mejor: casilla ${validas[0].casilla} (${f(validas[0].pct)} %, n ${validas[0].n}); peor: casilla ${validas[validas.length - 1].casilla} (${f(validas[validas.length - 1].pct)} %)`);
	}
	console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s.`);
	if (P.json) {
		const dir = path.join(__dirname, 'resultados'); fs.mkdirSync(dir, {recursive: true});
		const arch = path.join(dir, `explorador_j${P.jugada}_${P.apertura}_${P.partidas}p_s${P.semilla}.json`);
		fs.writeFileSync(arch, JSON.stringify(salida));
		console.log('JSON: ' + path.relative(process.cwd(), arch));
	}
}
main();
