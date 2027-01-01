// MODO BÁSICO: partidas completas por la capa de basico/ (controlador, cola y vista) con un DOM falso, tocando los nodos como un usuario.
// Uso: node test/prueba_basico_partida.js [partidas=100]
'use strict';
const cargarPrincipal = require('./entorno.js');
const {cargar} = require('./basico_entorno.js');
const DOM = require('./basico_dom.js');

const PARTIDAS = +process.argv[2] || 100;
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
function corto(v) { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s.slice(0, 300); }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + corto(b) + ', obtenido ' + corto(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg || 'condición falsa'); }

const log = console.log;
console.info = console.warn = function() {};
const errores = [];
console.error = m => errores.push(String(m));

let semillaAzar = 12345;
function azar(n) { semillaAzar = (Math.imul(semillaAzar, 1103515245) + 12345) >>> 0; return (semillaAzar >>> 8) % n; }

/** Un navegador falso con el modo básico cargado, en la pantalla de inicio. */
function abrir(almacen) {
	const dom = DOM.crear();
	const t = cargar({almacen: Object.assign({'trika.desbloquearTodo': '1'}, almacen || {}), globales: dom.globales,
		extra: ['js/imagenes.js', 'js/sonido.js', 'js/ia.js', 'js/cola.js', 'js/partida.js', 'js/vista.js', 'js/inicio.js']});
	t.dom = dom;
	t.medidas = {maxNodos: 0, maxAnimados: 0, maxDuracion: 0, jugadas: 0, saltos: 0, subastas: 0, sacrificios: 0, exhumaciones: 0, rendiciones: 0,
		fines: 0, comprobaciones: 0, respaldos: 0};
	const Cola = t.BASICO.Cola, correr = Cola.correr;
	Cola.correr = function(pasos, fin) {
		const t0 = dom.reloj.t, saltos = t.medidas.saltos;
		correr.call(this, pasos, () => {
			if (saltos === t.medidas.saltos) t.medidas.maxDuracion = Math.max(t.medidas.maxDuracion, dom.reloj.t - t0);
			fin();
		});
	};
	t.BASICO.Vista.sonido = false;
	return t;
}

const boton = (raiz, texto) => raiz.todos(n => n.tagName === 'BUTTON' && n.textContent.indexOf(texto) === 0)[0];
const visibles = lista => lista.filter(n => !n.tiene('oculta'));

/** Avanza el tiempo virtual hasta que no quede nada pendiente, mirando en cada paso los límites de animación. */
function reposar(t) {
	const dom = t.dom;
	for (let n = 0; dom.reloj.paso(); n++) {
		const animados = dom.app.porClase('anim').length;
		t.medidas.maxAnimados = Math.max(t.medidas.maxAnimados, animados);
		cierto(n < 5000, 'no llega al reposo');
	}
	eq(t.BASICO.reloj.pendientes(), 0, 'temporizadores en reposo:');
	eq(dom.reloj.intervalos, 0, 'setInterval:');
	eq(dom.app.porClase('anim').length, 0, 'quedan nodos animándose:');
	t.medidas.maxNodos = Math.max(t.medidas.maxNodos, dom.body.todos(() => true).length);
}

/** Lo que se ve coincide con el estado. */
function comprobar(t) {
	const s = t.BASICO.Partida.estado(), E = t.Engine, Game = t.Game, app = t.dom.app, V = t.BASICO.Vista;
	if (!s || !app.uno('partida')) return;
	t.medidas.comprobaciones++;
	const texto = v => v === 10 ? 'X' : String(v);
	const clase = o => (o ? 'azul' : 'rojo');
	const celdas = app.porClase('celda');
	eq(celdas.length, 16, 'casillas:');
	for (let i = 0; i < 16; i++) {
		const c = celdas[i].uno('carta'), carta = s.board[i];
		if (!carta) { cierto(c.tiene('oculta'), 'casilla ' + i + ' debería estar vacía'); continue; }
		cierto(!c.tiene('oculta') && c._uid === carta.uid, 'casilla ' + i + ': carta distinta');
		cierto(c.tiene(clase(carta.owner)), 'casilla ' + i + ': dueño');
		const el = s.elements ? s.elements[i] : 0, d = el ? (carta.element === el ? 1 : -1) : 0;
		for (let l = 0; l < 4; l++) {
			const n = c.uno('v' + l);
			eq(n.textContent, texto(E.valorLado(carta, l) + d), 'casilla ' + i + ', lado ' + l + ':');
			eq([n.tiene('sube'), n.tiene('baja')], [d > 0, d < 0], 'casilla ' + i + ', color del valor:');
		}
	}
	const paneles = app.porClase('panel');
	[[paneles[0], false], [paneles[1], true]].forEach(([p, o]) => {
		const lado = E.side(s, o);
		eq(p.uno('vida').uno('numero').textContent, String(E.life(s, o)), 'vida:');
		eq(p.uno('mana').uno('numero').textContent, String(lado.mana), 'maná:');
		eq(p.uno('cuentas').textContent, 'Mano ' + lado.hand.length + ' · Mazo ' + lado.deck.length + ' · Cementerio ' + lado.graveyard.length + ' · Destierro ' + lado.exile.length);
		eq(p.porClase('marcador').map(m => m.tiene('encendido')), ['horizontal', 'vertical', 'diagonal'].map(k => !!lado.triada[k]), 'Tríada:');
		const mios = E.nexusCells(s.rules).filter(i => s.board[i] && s.board[i].owner === o).length;
		eq(p.uno('nexos').textContent, t.Engine.nexosAbiertos(s) ? 'Nexos ' + mios + ' de 4' : 'Nexos cerrados');
	});
	const turno = app.uno('turno');
	eq(turno.textContent, E.isOver(s) ? 'Partida terminada' : s.turn ? 'Tu turno' : 'Turno del rival', 'turno:');
	if (!E.isOver(s)) eq(s.turn, true, 'en reposo le toca a la persona:');
	const mano = visibles(app.uno('mano-ancho').porClase('carta'));
	const paso = t.sb.innerHeight >= t.sb.innerWidth ? 88 : t.sb.innerWidth <= 1199 ? 108 : 132;
	const desde = mano.length ? parseInt(mano[0].style.left, 10) / paso : 0;
	eq(mano.map(c => c._uid), s.player.hand.slice(desde, desde + mano.length).map(c => c.uid), 'mano:');
	cierto(mano.length >= Math.min(s.player.hand.length, 7), 'faltan cartas de la mano');
	// el rival no se filtra: ninguna carta suya oculta (mano o mazo) tiene nodo
	const ocultas = {};
	s.opponent.hand.concat(s.opponent.deck).forEach(c => { ocultas[c.uid] = true; });
	const filtradas = app.todos(n => n.tiene('carta') && !n.tiene('oculta') && ocultas[n._uid]);
	eq(filtradas.length, 0, 'cartas ocultas del rival en el DOM:');
	eq(V.registro().length <= 5, true, 'registro:');
}

/** Un toque de la persona según la pantalla. @return false si no hay nada que tocar */
function actuar(t) {
	const app = t.dom.app, P = t.BASICO.Partida, s = P.estado();
	const tocar = n => {
		n.click();
		// de vez en cuando, un toque en mitad de la animación: salta al final y no juega nada
		if (t.BASICO.Cola.ocupada() && azar(5) === 0) {
			const antes = P.estado().history.length;
			t.medidas.saltos++;
			app.uno('tapa').click();
			eq(P.estado().history.length, antes, 'el toque que salta no juega:');
			cierto(!t.BASICO.Cola.ocupada(), 'no saltó');
		}
		return true;
	};
	if (app.uno('inicio')) return tocar(boton(app, 'Jugar'));
	if (app.uno('subasta')) {
		const empezar = boton(app, 'Empezar');
		if (empezar) return tocar(empezar);
		t.medidas.subastas++;
		const huecos = app.porClase('hueco'), cuantas = azar(4);
		for (let k = 0; k < cuantas; k++) huecos[azar(huecos.length)].click();
		return tocar(boton(app, 'Ofrecer'));
	}
	const capa = app.uno('capa');
	if (!capa.tiene('oculta')) {
		if (capa.uno('final')) { t.medidas.fines++; return false; }
		return tocar(boton(capa, 'Sí') || boton(capa, 'Cerrar'));
	}
	if (!P.turnoPersona()) throw new Error('nadie puede jugar: turno ' + s.turn + ', fase ' + s.phase);
	const dado = azar(100), exhumar = boton(app, 'Exhumar');
	if (dado === 0 && azar(3) === 0) {
		t.medidas.rendiciones++;
		boton(app, 'Rendirse').click();
		return tocar(boton(app.uno('capa'), 'Sí'));
	}
	if (dado < 15 && !exhumar.disabled) {
		exhumar.click();
		const filas = app.uno('capa').porClase('fila');
		if (dado < 3 && boton(app.uno('capa'), 'Siguiente')) boton(app.uno('capa'), 'Siguiente').click();
		tocar(filas[azar(filas.length)] === undefined ? boton(app.uno('capa'), 'Cerrar') : app.uno('capa').porClase('fila')[0]);
		t.medidas.exhumaciones++;
		return tocar(boton(app.uno('capa'), 'Sí'));
	}
	if (s.player.hand.length > 9 && azar(3) === 0) {   // desplazar la mano
		const m = app.uno('mano');
		m.scrollLeft = azar(s.player.hand.length) * 132;
		m.emitir('scroll');
	}
	const mano = visibles(app.uno('mano-ancho').porClase('carta'));
	const elegir = () => {
		const c = mano[azar(mano.length)];
		if (!c.tiene('sel')) c.click();
		return c;
	};
	elegir();
	const sacrificar = boton(app, 'Sacrificar');
	if (!sacrificar.disabled && dado >= 15 && dado < 28 && s.player.hand.length > 1) {
		t.medidas.sacrificios++;
		sacrificar.click();
		return tocar(boton(app.uno('capa'), 'Sí'));
	}
	let legales = app.porClase('legal'), buenas = legales.filter(c => !c.tiene('peligro'));
	for (let k = 0; !buenas.length && k < mano.length; k++) {
		if (!mano[k].tiene('sel')) mano[k].click();
		legales = app.porClase('legal');
		buenas = legales.filter(c => !c.tiene('peligro'));
	}
	if (!buenas.length && !sacrificar.disabled && s.player.hand.length > 1) {
		t.medidas.sacrificios++;
		sacrificar.click();
		return tocar(boton(app.uno('capa'), 'Sí'));
	}
	const destino = (buenas.length ? buenas : legales);
	cierto(destino.length, 'sin casillas legales con la mano ' + mano.length);
	tocar(destino[azar(destino.length)]);
	if (!app.uno('capa').tiene('oculta') && !app.uno('final')) tocar(boton(app.uno('capa'), 'Sí'));
	return true;
}

/** Juega desde la pantalla actual hasta el cuadro de fin. */
function partida(t) {
	for (let n = 0; n < 600; n++) {
		reposar(t);
		comprobar(t);
		if (!actuar(t)) return t.BASICO.Partida.estado();
		t.medidas.jugadas++;
	}
	throw new Error('la partida no termina');
}

let principalHist = null;

prueba(PARTIDAS + ' partidas completas tocando la vista', () => {
	const t = abrir();
	const niveles = ['NOVATO', 'INICIADO', 'APRENDIZ', 'APRENDIZ', 'GUARDIAN'];
	const finales = {}, t0 = Date.now();
	for (let p = 0; p < PARTIDAS; p++) {
		semillaAzar = 7000 + p;
		t.BASICO.guardarNivel(niveles[p % niveles.length]);
		t.BASICO.Vista.sonido = p % 10 === 0;
		t.BASICO.semilla = 1000 + p;
		t.BASICO.Inicio.mostrarInicio();
		let s;
		try { s = partida(t); }
		catch (e) { e.message = 'partida ' + p + ' (semilla ' + (1000 + p) + '): ' + e.message; throw e; }
		cierto(t.Engine.isOver(s), 'partida ' + p + ' sin terminar');
		cierto(t.BASICO.Partida.resultado() && t.dom.app.uno('final'), 'partida ' + p + ': sin resultado apuntado');
		const motivo = s.loseReason || 'life';
		finales[motivo] = (finales[motivo] || 0) + 1;
		if (p === 3) principalHist = {nivel: t.BASICO.Partida.nivel(), semilla: 1000 + p, historia: JSON.parse(JSON.stringify(s.history)), foto: foto(s)};
		if (Date.now() - t0 > 50000) { log('   aviso: se paró en la partida ' + (p + 1) + ' por tiempo'); throw new Error('demasiado lento'); }
	}
	const m = t.medidas;
	cierto(!errores.length, errores[0]);
	cierto(m.subastas === PARTIDAS && m.sacrificios > 20 && m.saltos > 20 && (PARTIDAS < 50 || m.exhumaciones > 0), 'cobertura: ' + JSON.stringify(m));
	cierto(m.maxNodos <= 400, 'nodos: ' + m.maxNodos);
	cierto(m.maxAnimados <= 6, 'animados a la vez: ' + m.maxAnimados);
	cierto(m.maxDuracion <= 1500, 'jugada de ' + m.maxDuracion + ' ms');
	const claves = t.datos.__escrituras.filter(k => !/^trika\.basico\./.test(k) && k !== 'trika.nivelIA' && k !== 'trika.progreso');
	eq(claves, [], 'claves escritas:');
	const v = t.Game.Progreso.leer();
	const apuntadas = ['victorias', 'derrotas', 'empates'].reduce((a, k) => a + Object.keys(v[k]).reduce((b, n) => b + v[k][n], 0), 0);
	eq(apuntadas, PARTIDAS, 'partidas apuntadas:');
	log('   ' + m.jugadas + ' toques, ' + m.sacrificios + ' sacrificios, ' + m.exhumaciones + ' exhumaciones, ' + m.rendiciones + ' rendiciones, ' + m.saltos +
		' saltos; máx. ' + m.maxNodos + ' nodos, ' + m.maxAnimados + ' animados, ' + m.maxDuracion + ' ms; finales ' + JSON.stringify(finales));
});

function foto(s) {
	const c = x => x && [x.uid, x.id, x.owner, x.position];
	const lado = l => ({mano: l.hand.map(c), mazo: l.deck.map(c), cementerio: l.graveyard.map(c), destierro: l.exile.map(c), mana: l.mana,
		danio: l.damage, vidaPerdida: l.lifeLost, turnos: l.turns, racha: l.racha, triada: l.triada});
	return {fase: s.phase, turno: s.turn, primero: s.first, rng: s.rngState, perdedor: s.loser, motivo: s.loseReason, nexos: s.nexos,
		elementos: s.elements, tablero: Array.from(s.board).map(c), azul: lado(s.player), rojo: lado(s.opponent), acciones: s.history.length};
}

prueba('misma semilla y mismas acciones: mismo estado final que el motor del juego principal', () => {
	cierto(principalHist, 'no hay partida de referencia');
	const principal = cargarPrincipal();
	const P = principal.global('Game'), E = principal.global('Engine');
	const d = {};
	principal.sb.window.localStorage = {getItem: k => Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null, setItem: (k, v) => { d[k] = String(v); },
		removeItem: k => { delete d[k]; }};
	P.settings.SEED = principalHist.semilla;
	P.Mazos._logica = null;
	d['trika.nivelIA'] = principalHist.nivel; d['trika.desbloquearTodo'] = '1';   // mismo nivel = mismas reglas (Novato, sin elementos)
	principal.global("Game.aplicarModo('cpu')");
	principal.ev('restart(false)');
	const s = principal.ev('state');
	principalHist.historia.forEach((a, i) => {
		const ev = E.apply(s, a).events;
		cierto(!ev.length || ev[ev.length - 1].type !== 'invalid', 'acción ' + i + ' no válida en el principal: ' + JSON.stringify(a));
	});
	eq(foto(s), principalHist.foto);
});

prueba('de pie (aplicación instalada en vertical): 5 partidas completas y sin aviso de girar', () => {
	const t = abrir();
	t.sb.innerWidth = 390; t.sb.innerHeight = 844;
	for (let p = 0; p < 5; p++) {
		semillaAzar = 9000 + p;
		t.BASICO.semilla = 2000 + p;
		t.BASICO.Inicio.mostrarInicio();
		cierto(t.Engine.isOver(partida(t)), 'partida ' + p + ' sin terminar');
	}
	cierto(!errores.length, errores[0]);
	const css = require('fs').readFileSync(require('path').join(__dirname, '../basico/basico.css'), 'utf8');
	const avisos = css.split('@media').filter(b => /#girar\s*{\s*display:\s*block/.test(b));
	cierto(avisos.length === 1 && /^\s*\(orientation: landscape\) and \(max-height/.test(avisos[0]), 'el aviso de girar solo sale en un celular tumbado');
	cierto(/@media \(orientation: portrait\) {[^@]*\.mano \.carta { top: 8px; width: 84px/.test(css), 'sin colocación vertical');
});

prueba('mano enorme: solo se crean los nodos de las cartas a la vista (<= 400 en total)', () => {
	const t = abrir();
	t.BASICO.semilla = 5;
	t.dom.app.porClase('jugar')[0].click();
	for (let n = 0; n < 20 && !(t.dom.app.uno('partida') && t.BASICO.Partida.turnoPersona()); n++) { actuar(t); reposar(t); }
	const s = t.BASICO.Partida.estado();
	while (s.player.deck.length) s.player.hand.push(s.player.deck.pop());
	t.BASICO.Vista.sincronizar();
	const app = t.dom.app, mano = app.uno('mano');
	eq(app.uno('mano-ancho').style.width, (s.player.hand.length * 132) + 'px');
	for (let x = 0; x < s.player.hand.length * 132; x += 500) {
		mano.scrollLeft = x;
		mano.emitir('scroll');
		comprobar(t);
	}
	const nodos = t.dom.body.todos(() => true).length;
	cierto(s.player.hand.length > 40 && nodos <= 400, s.player.hand.length + ' cartas, ' + nodos + ' nodos');
	app.uno('mano-ancho').porClase('carta')[0].click();
	app.uno('mano-ancho').porClase('sel')[0].click();   // tocar la elegida: detalle
	cierto(app.uno('detalle'), 'sin detalle');
	cierto(t.dom.body.todos(() => true).length <= 400, 'con el detalle pasa de 400');
});

prueba('salir a mitad de partida no apunta nada ni deja nada pendiente; errores ninguno', () => {
	const t = abrir();
	t.BASICO.semilla = 9;   // fija: al azar, alguna partida acababa antes de salir y su resultado sí se apunta
	t.dom.app.porClase('jugar')[0].click();
	for (let n = 0; n < 6; n++) { reposar(t); actuar(t); }
	cierto(!t.Engine.isOver(t.BASICO.Partida.estado()), 'la partida ya había terminado');
	t.BASICO.Inicio.mostrarInicio();   // con animación o IA en marcha
	reposar(t);
	eq(t.BASICO.Partida.estado(), null);
	eq(t.datos['trika.progreso'], undefined);
	cierto(!errores.length, errores[0]);
});

prueba('rendirse mientras el rival piensa: la IA se descarta y cuenta como derrota', () => {
	const t = abrir();
	const app = () => t.dom.app;
	t.BASICO.semilla = 9;
	app().porClase('jugar')[0].click();
	for (let n = 0; n < 40 && !(app().uno('partida') && t.BASICO.Partida.pensando()); n++) {
		if (!t.BASICO.Cola.ocupada() && (app().uno('subasta') ? !t.BASICO.Partida.pensando() : t.BASICO.Partida.turnoPersona())) actuar(t);
		else t.dom.reloj.paso();
	}
	cierto(t.BASICO.Partida.pensando(), 'el rival no llegó a pensar');
	if (t.BASICO.Cola.ocupada()) app().uno('tapa').click();
	boton(app(), 'Rendirse').click();
	boton(app().uno('capa'), 'Sí').click();
	reposar(t);
	const s = t.BASICO.Partida.estado();
	eq([s.loseReason, s.loser, s.history[s.history.length - 1].type], ['rendicion', true, 'rendirse']);
	eq(t.Game.Progreso.leer().derrotas.NOVATO, 1);
	cierto(app().uno('final'), 'sin cuadro de fin');
	boton(app(), 'Revancha').click();
	reposar(t);
	cierto(t.BASICO.Partida.estado() !== s && !errores.length, errores[0]);
});

log('Modo básico, partida: ' + ok + ' OK, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
