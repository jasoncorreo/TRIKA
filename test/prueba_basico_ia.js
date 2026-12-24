// MODO BÁSICO: la IA (basico/js/ia.js e ia_worker.js). El Web Worker se imita con otro contexto vm, importScripts y structuredClone.
// Uso: node test/prueba_basico_ia.js
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const {cargar, BASE} = require('./basico_entorno.js');
const motor = require('./motor.js');

// ------------------------------------------------------------------ Worker falso
/** modo: 'normal' | 'mudo' (no responde) | 'error' (falla al cargar) | 'lanza' (new Worker lanza). */
function fabricaWorker(ctl) {
	return function Worker(url) {
		ctl.creados++;
		assert.strictEqual(url, 'js/ia_worker.js');
		if (ctl.modo === 'lanza') throw new Error('SecurityError');
		const w = this, relojes = new Set();
		let muerto = false;
		const sb = {
			console,
			setTimeout: (f, ms) => { const t = setTimeout(() => { relojes.delete(t); f(); }, ms); relojes.add(t); return t; },
			clearTimeout: t => { relojes.delete(t); clearTimeout(t); }
		};
		vm.createContext(sb);
		sb.self = vm.runInContext('this', sb);
		sb.importScripts = f => vm.runInContext(fs.readFileSync(path.join(BASE, 'js', f), 'utf8'), sb, {filename: 'basico/js/' + f});
		sb.postMessage = m => {
			const copia = structuredClone(m);
			setImmediate(() => { if (!muerto && w.onmessage) w.onmessage({data: copia}); });
		};
		setImmediate(() => {
			if (muerto) return;
			if (ctl.modo === 'error') { w.onerror({message: 'no carga', preventDefault: () => { ctl.evitados++; }}); return; }
			if (ctl.modo === 'normal') sb.importScripts('ia_worker.js');
		});
		this.postMessage = m => {
			const copia = structuredClone(m);   // como el real: falla con funciones
			ctl.mensajes.push(structuredClone(m));   // aparte: el Worker repone rules e history en su copia
			setImmediate(() => { if (!muerto && sb.onmessage) sb.onmessage({data: copia}); });
		};
		this.terminate = () => { muerto = true; ctl.terminados++; relojes.forEach(clearTimeout); relojes.clear(); };
	};
}

function entorno(modo) {
	const ctl = {modo, creados: 0, terminados: 0, evitados: 0, mensajes: [], avisos: []};
	const consola = {log: console.log, error: console.error, info() {}, warn: m => ctl.avisos.push(m)};
	const globales = {console: consola};
	if (modo !== 'sin') globales.Worker = fabricaWorker(ctl);
	const e = cargar({globales, extra: ['js/ia.js']});
	e.ctl = ctl;
	return e;
}

const pedir = (B, p) => new Promise((ok, mal) => {
	const t = setTimeout(() => mal(new Error('sin respuesta de la IA')), 30000);
	B.IA.pedir(p, r => { clearTimeout(t); ok(r); });
});
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const igual = r => JSON.stringify([r.exhumar, r.sacrificar, r.uid, r.casilla, r.oferta]);

/** La IA del juego principal (test/motor.js), llevada como en js/juego/main.js: una por partida y bando, sobre sus listas vivas. */
function principal(e, state, nivel) {
	const t = motor();
	const E = t.Engine;
	Object.assign(t.Game, structuredClone(e.BASICO.reglasPlanas()));
	t.Game.rules = {OPEN: false, ELEMENTAL: true};
	t.Game.NIVELES_IA = t.sb.Game.NIVELES_IA;
	for (const id in t.Game.NIVELES_IA) if (t.Game.NIVELES_IA[id].busqueda) t.Game.NIVELES_IA[id].limiteMs = 1e9;
	const plano = Object.assign({}, state);
	delete plano.rules;
	const s = structuredClone(plano);
	s.rules = t.Game;
	const ia = {};
	for (const who of [E.PLAYER, E.OPPONENT]) {
		ia[who] = t.createAI(nivel, E.side(s, who).hand, s.board, s.elements);
		const azar = {rngState: (s.seed ^ 0x5bd1e995) | 0};   // contra la CPU solo el rival gasta este azar: aquí cada bando el suyo
		ia[who].random = () => E.random(azar);
	}
	const oferta = who => ia[who].auctionOffer(E.auctionMaxCards(t.Game, E.side(s, who).hand.length));
	const turno = who => {
		const a = ia[who], mia = E.side(s, who);
		a.update(t.Game.CARDS_TO_WIN - E.life(s, !who), t.Game.CARDS_TO_WIN - E.life(s, who), mia.mana, E.side(s, !who).mana, mia.deck.length,
			{graveyard: mia.graveyard, exhumes: s.exhumes, thisLife: E.life(s, who), thatLife: E.life(s, !who),
				cardBonus: E.firstCardBonus(s, who), mods: E.turnModifiers(s, who), state: s});
		const juega = a.nextCard !== undefined;
		return {exhumar: a.exhume.map(c => c.uid), sacrificar: a.banish.map(c => c.uid), uid: juega ? a.nextCard.uid : null,
			casilla: juega ? a.nextPosition : null, oferta: []};
	};
	return {s, ia, oferta, turno};
}

/** Aplica la decisión por uid en un estado (cada uid tiene que estar donde dice). */
function aplicar(E, s, r, total) {
	const mia = () => E.side(s, s.turn);
	const idx = (lista, uid) => { const i = lista.findIndex(c => c.uid === uid); assert(i >= 0, 'uid ' + uid + ' no está'); return i; };
	const ok = ev => assert(!ev.some(x => x.type === 'invalid'), 'acción inválida ' + JSON.stringify(ev.filter(x => x.type === 'invalid')));
	for (const uid of r.exhumar) if (!E.isOver(s)) { ok(E.apply(s, {type: 'exhume', index: idx(mia().graveyard, uid)}).events); total.exhumar++; }
	for (const uid of r.sacrificar) if (!E.isOver(s)) { ok(E.apply(s, {type: 'sacrifice', index: idx(mia().hand, uid)}).events); total.sacrificar++; }
	// playTurn intenta endTurn aunque la jugada haya terminado la partida: ese «invalid» no cuenta
	if (!E.isOver(s) && r.uid !== null) ok(E.playTurn(s, idx(mia().hand, r.uid), r.casilla).events.filter(x => !(x.type === 'invalid' && x.action.type === 'endTurn' && E.isOver(s))));
}

let numero = 0;
/** Partida completa: cada decisión se pide al cliente y se compara con la de fuera del Worker y con la del juego principal. */
async function partida(e, nivel, semilla, total) {
	const B = e.BASICO, E = e.Engine, id = ++numero;
	const s = B.nuevaPartida({semilla, nivel: 'APRENDIZ'});
	const p = principal(e, s, nivel);
	const comun = {partida: id, state: s, nivel};
	if (s.phase === 'auction') {
		const ofertas = [];
		for (const dueno of [E.PLAYER, E.OPPONENT]) {
			const r = await pedir(B, Object.assign({tipo: 'subasta', turno: s.history.length, dueno}, comun));
			assert.deepStrictEqual(Array.from(r.oferta), Array.from(p.oferta(dueno)), 'subasta distinta del principal');
			assert.deepStrictEqual(Array.from(r.oferta), Array.from(B.IA.decidir(s, {tipo: 'subasta', dueno, nivel}).oferta));
			assert.strictEqual(r.via, 'worker');
			ofertas.push(r.oferta);
			total.ofrecidas += r.oferta.length;
		}
		for (const est of [s, p.s]) E.apply(est, {type: 'auction', player: ofertas[0], opponent: ofertas[1]});
	}
	for (let n = 0; !E.isOver(s) && n < 200; n++) {
		const dueno = s.turn;
		const r = await pedir(B, Object.assign({tipo: 'turno', turno: s.history.length, dueno}, comun));
		assert.strictEqual(r.via, 'worker', 'vía ' + r.via + ' ' + e.ctl.avisos.join('|'));
		assert.strictEqual(r.turno, s.history.length);
		assert.strictEqual(r.nivelUsado, nivel);
		const q = p.turno(dueno);
		assert.strictEqual(igual(r), igual(q), nivel + ' semilla ' + semilla + ' jugada ' + n + ': distinto del principal ' + igual(r) + ' / ' + igual(q));
		if (nivel === 'APRENDIZ' || nivel === 'GUARDIAN')
			assert.strictEqual(igual(r), igual(B.IA.decidir(s, {tipo: 'turno', dueno, nivel})), 'distinto fuera del Worker');
		total.muestras += r.muestras;
		total.jugadas++;
		if (r.uid === null) break;
		aplicar(E, s, r, total);
		aplicar(E, p.s, q, {exhumar: 0, sacrificar: 0});
	}
	assert(E.isOver(s), 'la partida no terminó');
	for (const dueno of [E.PLAYER, E.OPPONENT]) for (const paso of p.ia[dueno].log || []) total.plan[paso] = true;
}

const nuevoTotal = () => ({jugadas: 0, exhumar: 0, sacrificar: 0, ofrecidas: 0, muestras: 0, plan: {}});

/** Un turno para las pruebas cortas: tras la subasta (sin cartas ofrecidas) y `jugadas` de Guardián (pasada la apertura ya hay búsqueda). */
function enTurno(e, semilla, jugadas) {
	const s = e.BASICO.nuevaPartida({semilla, nivel: 'APRENDIZ'});
	if (s.phase === 'auction') e.Engine.apply(s, {type: 'auction', player: [], opponent: []});
	for (let i = 0; i < (jugadas || 0); i++)
		aplicar(e.Engine, s, e.BASICO.IA.decidir(s, {tipo: 'turno', dueno: s.turn, nivel: 'GUARDIAN'}), {exhumar: 0, sacrificar: 0});
	return {tipo: 'turno', partida: ++numero, turno: s.history.length, state: s, dueno: s.turn, nivel: 'GUARDIAN'};
}

// ------------------------------------------------------------------ pruebas
const pruebas = [];
const prueba = (nombre, f) => pruebas.push({nombre, f});

prueba('Aprendiz y Guardián: igual dentro, fuera y que el juego principal (partidas completas, un solo Worker)', async () => {
	const e = entorno('normal'), total = nuevoTotal();
	for (const nivel of ['APRENDIZ', 'GUARDIAN']) for (const semilla of [11, 22, 33]) await partida(e, nivel, semilla, total);
	assert.strictEqual(e.ctl.creados, 1);
	assert(total.jugadas > 60 && total.sacrificar > 0 && total.exhumar > 0, JSON.stringify(total));
	const m = e.ctl.mensajes.find(x => x.cmd === 'pedir');
	assert(!('rules' in m.state) && !('history' in m.state));
	assert.strictEqual(e.BASICO.reloj.pendientes(), 0);
	e.BASICO.IA.cerrar();
});

prueba('Hechicero: igual que el juego principal en una partida completa, con su plan de apertura', async () => {
	const e = entorno('normal'), total = nuevoTotal();
	e.BASICO.LIMITE_IA_MS = 1e9;   // sin corte por tiempo: comparable
	for (const semilla of [5, 6]) await partida(e, 'HECHICERO', semilla, total);
	assert(total.muestras > 0 && total.plan.ancla && total.plan.cubre, JSON.stringify(total));
	assert.strictEqual(e.BASICO.reloj.pendientes(), 0);
	e.BASICO.IA.cerrar();
});

prueba('Hechicero y Leyenda con límite corto: jugada legal, muestras y «cortada»', async () => {
	const e = entorno('normal'), B = e.BASICO, E = e.Engine;
	B.LIMITE_IA_MS = 700;
	for (const nivel of ['HECHICERO', 'LEYENDA']) {
		const p = Object.assign(enTurno(e, 7), {nivel});
		let muestras = 0, cortadas = 0;
		for (let n = 0; n < 8 && !E.isOver(p.state) && !(muestras > 0 && (nivel !== 'LEYENDA' || cortadas > 0)); n++) {
			const r = await pedir(B, Object.assign({}, p, {turno: p.state.history.length, dueno: p.state.turn}));
			assert.strictEqual(r.via, 'worker', e.ctl.avisos.join('|'));
			assert(r.uid !== null && r.casilla !== null && r.ms >= 0 && typeof r.cortada === 'boolean');
			muestras += r.muestras;
			if (r.cortada) cortadas++;
			aplicar(E, p.state, r, {exhumar: 0, sacrificar: 0});
		}
		assert(muestras > 0, nivel + ' sin muestras');
		if (nivel === 'LEYENDA') assert(cortadas > 0, 'Leyenda no se cortó');
	}
	assert.strictEqual(e.ctl.mensajes[0].limiteMs, 700);
	B.IA.cerrar();
});

prueba('Respuestas viejas descartadas y cancelar: nada pendiente; el Worker se reutiliza', async () => {
	const e = entorno('normal'), B = e.BASICO, p = enTurno(e, 9, 6), llegadas = [];
	B.LIMITE_IA_MS = 20000;
	B.IA.pedir(Object.assign({}, p, {nivel: 'LEYENDA'}), () => llegadas.push('a'));
	await espera(50);
	const r = await pedir(B, Object.assign({}, p, {turno: p.turno + 1}));
	assert.strictEqual(r.turno, p.turno + 1);
	B.IA.pedir(Object.assign({}, p, {nivel: 'LEYENDA'}), () => llegadas.push('b'));
	B.IA.cancelar();
	assert.strictEqual(B.reloj.pendientes(), 0);
	const t0 = Date.now();
	await pedir(B, p);
	assert(Date.now() - t0 < 2000, 'el Worker siguió con la búsqueda cancelada');
	assert.deepStrictEqual(llegadas, []);
	assert.strictEqual(e.ctl.creados, 1);
	assert.strictEqual(B.reloj.pendientes(), 0);
	B.IA.cerrar();
});

for (const modo of ['mudo', 'error']) {
	prueba('Worker ' + (modo === 'mudo' ? 'que no responde' : 'que da error') + ': respaldo Guardián y, tras 2 fallos, en local', async () => {
		const e = entorno(modo), B = e.BASICO, p = Object.assign(enTurno(e, 3), {nivel: 'HECHICERO'});
		B.LIMITE_IA_MS = 20; B.MARGEN_IA_MS = 20; B.ARRANQUE_IA_MS = 20;
		const esperado = igual(B.IA.decidir(p.state, {tipo: 'turno', dueno: p.dueno, nivel: 'GUARDIAN'}));
		for (let i = 0; i < 2; i++) {
			const r = await pedir(B, p);
			assert.strictEqual(r.via, 'respaldo');
			assert.strictEqual(r.nivelUsado, 'GUARDIAN');
			assert.strictEqual(igual(r), esperado);
		}
		const r = await pedir(B, p);
		assert.strictEqual(r.via, 'local');
		assert.strictEqual(r.nivelUsado, 'HECHICERO');
		assert.strictEqual(e.ctl.creados, 2);
		assert.strictEqual(e.ctl.terminados, 2);
		assert(e.ctl.avisos.length >= 2);
		if (modo === 'error') assert.strictEqual(e.ctl.evitados, 2);
		assert.strictEqual(B.reloj.pendientes(), 0);
		B.IA.cerrar();
	});
}

for (const modo of ['sin', 'lanza']) {
	prueba((modo === 'sin' ? 'Sin Worker' : 'new Worker lanza') + ': búsqueda local por partes, cancelable', async () => {
		const e = entorno(modo), B = e.BASICO, p = enTurno(e, 4, 6);
		let dentro = true;
		const r = await new Promise(ok => { B.IA.pedir(p, x => ok([x, dentro])); dentro = false; });
		assert.strictEqual(r[1], false, 'respondió dentro de pedir');
		assert.strictEqual(r[0].via, 'local');
		assert.strictEqual(igual(r[0]), igual(B.IA.decidir(p.state, {tipo: 'turno', dueno: p.dueno, nivel: 'GUARDIAN'})));
		let pasos = 0;
		const real = B.reloj.esperar;
		B.reloj.esperar = (f, ms) => { pasos++; return real(f, ms); };
		const h = await pedir(B, Object.assign({}, p, {nivel: 'HECHICERO'}));
		assert(h.muestras > 0 && pasos > 1, 'no fue por partes: ' + pasos);
		let llegada = false;
		B.IA.pedir(Object.assign({}, p, {nivel: 'LEYENDA'}), () => { llegada = true; });
		await espera(30);
		B.IA.cancelar();
		assert.strictEqual(B.reloj.pendientes(), 0);
		await espera(50);
		assert(!llegada);
		if (modo === 'lanza') assert.strictEqual(e.ctl.creados, 1);
		B.IA.cerrar();
	});
}

(async () => {
	const t0 = Date.now(), fallos = [];
	for (const p of pruebas) {
		try { await p.f(); } catch (err) { fallos.push(p.nombre + ': ' + (err && err.message || err)); }
	}
	console.log('Modo básico, IA: ' + (pruebas.length - fallos.length) + ' OK, ' + fallos.length + ' fallidas (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
	fallos.forEach(f => console.log('  FALLA ' + f));
	process.exit(fallos.length ? 1 : 0);
})();
