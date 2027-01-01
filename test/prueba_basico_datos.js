// MODO BÁSICO: catálogo compacto, datos generados y adaptador frente al juego principal (test/entorno.js). Uso: node test/prueba_basico_datos.js
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const cargarPrincipal = require('./entorno.js');
const {cargar, BASE} = require('./basico_entorno.js');
const datosBasico = require('../tools/basico_datos.js');

let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function corto(v) { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s.slice(0, 300); }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + corto(b) + ', obtenido ' + corto(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg || 'condición falsa'); }

const log = console.log, info = console.info, warn = console.warn;
console.info = console.warn = function() {};

const principal = cargarPrincipal();
const P = principal.global('Game'), PE = principal.global('Engine');

/** Juego principal en modo contra la CPU con ese guardado (como al pulsar el botón del título). */
function principalCpu(almacen) {
	const d = Object.assign({}, almacen || {});
	principal.sb.window.localStorage = {getItem: k => Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null,
		setItem: (k, v) => { d[k] = String(v); }, removeItem: k => { delete d[k]; }};
	P.settings.SEED = undefined;
	P.Mazos._logica = null;
	principal.global("Game.aplicarModo('cpu')");
	return d;
}

function reglas(Game, Engine) {
	const out = {};
	Object.keys(Engine.DEFAULT_RULES).forEach(k => { out[k] = Engine.rule(Game, k); });
	return out;
}

const CAMPOS = ['id', 'uid', 'name', 'ranks', 'mana', 'element', 'level', 'hability', 'activa', 'turnos', 'owner'];   // Card (card.js) no copia criatura ni habilidad
function carta(c) { const o = {}; CAMPOS.forEach(k => { o[k] = c[k]; }); return o; }
function foto(s) {
	const lado = l => ({mano: l.hand.map(carta), mazo: l.deck.map(carta), mana: l.mana, startLife: l.startLife, turns: l.turns});
	return {seed: s.seed, rngState: s.rngState, fase: s.phase, turno: s.turn, primero: s.first, sorteo: s.auctionDraw, elementos: s.elements,
		esquina: s.esquina, nexos: s.nexos, deckInfo: s.deckInfo, azul: lado(s.player), rojo: lado(s.opponent)};
}

// ---------------------------------------------------------------- (e) archivos generados

prueba('datos generados al día y deterministas', () => {
	const a = datosBasico.generar(), b = datosBasico.generar();
	eq(Object.keys(a).filter(n => a[n] !== b[n]), [], 'generación no determinista:');
	eq(datosBasico.pendientes(a), [], 'ejecuta node tools/basico_datos.js:');
	Object.keys(a).forEach(n => cierto(/^[\x00-\x7f]*$/.test(a[n]), n + ' no es ASCII'));
});

prueba('BASICO.SCRIPTS: todos los archivos existen', () => {
	const t = cargar({preparar: false});
	eq(Array.from(t.BASICO.SCRIPTS).filter(f => !fs.existsSync(path.join(BASE, f))), []);
});

// ---------------------------------------------------------------- (a) catálogo

let msCatalogo = 0;
prueba('catálogo compacto idéntico a js/datos/cartas.js (10.000 cartas, mismo orden de campos)', () => {
	const sb = {Game: {}};
	vm.createContext(sb);
	vm.runInContext(fs.readFileSync(path.join(root, 'js/datos/cartas.js'), 'utf8'), sb);
	const t = cargar({preparar: false});
	const t0 = process.hrtime();
	const c = t.BASICO.montarCatalogo();
	const d = process.hrtime(t0);
	msCatalogo = d[0] * 1000 + d[1] / 1e6;
	eq(c.length, 10000);
	eq(c.length, sb.Game.CARTAS.length);
	for (let i = 0; i < c.length; i++) eq(c[i], sb.Game.CARTAS[i], 'carta ' + (i + 1));
});

prueba('catálogo, criaturas y habilidades tras Vinculos iguales que en el juego principal', () => {
	const t = cargar();
	for (let i = 0; i < P.CARTAS.length; i++) eq(t.Game.CARTAS[i], P.CARTAS[i], 'carta ' + (i + 1));
	eq(Object.keys(t.Game.CRIATURA_DE), Object.keys(P.CRIATURA_DE));
	cierto(Object.keys(t.Game.CRIATURA_DE).length > 0, 'sin criaturas');
	eq(P.CARTAS.filter(c => t.Game.cartaDisponible(c.id)).map(c => c.id), P.CARTAS.filter(c => P.cartaDisponible(c.id)).map(c => c.id), 'cartas de las personas');
});

// ---------------------------------------------------------------- (b)(c) reglas y constantes

const otros = JSON.stringify({v: 1, reglas: {BONUS_PLUS: false, BONUS_FURIA: true, ASEDIO_BORDES: false, RESILIENCIA_MODO: 'relativo',
	VICTORIA_NEXOS: false, BONUS_EXHUMAR: false, START_LIFE: 999, BONUS_SUPER: 'no', inventada: 1}});
const GUARDADOS = {
	'sin guardado': {},
	'bonos válidos': {'trika.bonos': otros},
	'bonos dañados': {'trika.bonos': '{"v":1,"reglas":'},
	'bonos de otra versión': {'trika.bonos': '{"v":2,"reglas":{"BONUS_PLUS":false}}'},
	'bonos que no son objeto': {'trika.bonos': '{"v":1,"reglas":[false]}'},
	'migración desde trika.opciones': {'trika.opciones': JSON.stringify({v: 2, reglas: {BONUS_PLUS: false, BONUS_ULTRA: false, START_AUCTION: false}, rules: {OPEN: true, ELEMENTAL: false}})},
	'migración de opciones sin versión': {'trika.opciones': JSON.stringify({reglas: {BONUS_ULTRA: false, BONUS_NEXO: false}})},
	'trika.bonos manda sobre trika.opciones': {'trika.bonos': '{"v":1,"reglas":{}}', 'trika.opciones': JSON.stringify({v: 2, reglas: {BONUS_PLUS: false}})},
	'opciones dañadas': {'trika.opciones': '{{'}
};

Object.keys(GUARDADOS).forEach(nombre => {
	prueba('reglas efectivas iguales: ' + nombre, () => {
		principalCpu(GUARDADOS[nombre]);
		const t = cargar({almacen: GUARDADOS[nombre]});
		const a = reglas(t.Game, t.Engine), b = reglas(P, PE);
		Object.keys(b).forEach(k => eq(a[k], b[k], k + ':'));
		eq(t.Game.rules, P.rules);
		eq(t.datos.__escrituras, [], 'el modo básico no debe escribir al leer:');
	});
});

prueba('las reglas guardadas cambian algo (la comparación no es trivial)', () => {
	const t = cargar({almacen: GUARDADOS['bonos válidos']});
	eq([t.Game.BONUS_PLUS, t.Game.RESILIENCIA_MODO, t.Game.START_LIFE], [false, 'relativo', 20]);
	eq(cargar({almacen: GUARDADOS['migración desde trika.opciones']}).Game.BONUS_PLUS, false);
});

prueba('Card.RANK_*, Game.Element, Game.rules, constantes y textos de bono iguales', () => {
	principalCpu({});
	const t = cargar();
	['RANK_TOP', 'RANK_RIGHT', 'RANK_BOTTOM', 'RANK_LEFT'].forEach(k => eq(t.sb.Card[k], principal.global('Card.' + k), k));
	['NEUTRAL', 'FUEGO', 'AGUA', 'TIERRA', 'RAYO', 'HIELO', 'VIENTO', 'VENENO', 'BOSQUE'].forEach(k => eq(t.Game.Element[k], P.Element[k], k));
	eq(t.Game.rules, P.rules);
	['CARDS_TO_WIN', 'BOARD_CELLS', 'CENTER_CELL', 'MAX_CARD_ID', 'modo'].forEach(k => eq(t.Game[k], P[k], k));
	['RANDOM_DECKS', 'SOLO_CARTAS_CON_CRIATURA', 'SOLO_CARTAS_CON_IMAGEN', 'OPPONENT_AI', 'GRAVEYARD_ACTIONS', 'AI_OPPONENT'].forEach(k => eq(t.Game.settings[k], P.settings[k], k));
	Object.keys(P.BONUS_TEXT).forEach(k => eq(t.BASICO.textoBono({tipo: k, nivel: 2}), P.bonusText({tipo: k, nivel: 2}), k));
});

prueba('nivel guardado y candados como en el juego principal', () => {
	const casos = [{}, {'trika.nivelIA': 'GUARDIAN'}, {'trika.nivelIA': 'LEYENDA'}, {'trika.nivelIA': 'nada'},
		{'trika.nivelIA': 'HECHICERO', 'trika.progreso': '{"victorias":{"GUARDIAN":1}}'}, {'trika.nivelIA': 'LEYENDA', 'trika.desbloquearTodo': '1'}];
	casos.forEach(c => {
		principalCpu(c);
		const t = cargar({almacen: c});
		eq(t.BASICO.leerNivel(), P.settings.AI_OPPONENT, corto(c));
	});
	const t = cargar();
	t.datos['trika.progreso'] = '{"victorias":{"APRENDIZ":1}}';
	t.BASICO.guardarNivel('GUARDIAN');
	eq([t.datos['trika.nivelIA'], t.BASICO.nivelAbierto('GUARDIAN'), t.BASICO.nivelAbierto('LEYENDA')], ['GUARDIAN', true, false]);
});

// ---------------------------------------------------------------- (d) misma partida

principalCpu({});
const L = P.Mazos.logica();
const legal = Array.from(L.hacerLegal([], 7, P).ids);
const cerradas = [];
for (let id = 1; cerradas.length < 4; id++) if (!P.cartaDisponible(id)) cerradas.push(id);
const mazos = lista => JSON.stringify(lista);
const MAZOS = {
	'sin mazo': {},
	'mazo propio legal': {'trika.mazos': mazos([{nombre: 'Mio', ids: legal}]), 'trika.mazoActivo': 'Mio'},
	'mazo ilegal (pocas cartas)': {'trika.mazos': mazos([{nombre: 'Corto', ids: legal.slice(0, 5)}]), 'trika.mazoActivo': 'Corto'},
	'mazo con cartas sin criatura': {'trika.mazos': mazos([{nombre: 'Cerrado', ids: legal.slice(0, 34).concat(cerradas)}]), 'trika.mazoActivo': 'Cerrado'},
	'mazo con ids inexistentes': {'trika.mazos': mazos([{nombre: 'Raro', ids: legal.concat([20000])}]), 'trika.mazoActivo': 'Raro'},
	'set:N': {'trika.mazoActivo': 'set:12'},
	'mazos guardados sin activo': {'trika.mazos': mazos([{nombre: 'Mio', ids: legal}])},
	'activo que no existe': {'trika.mazoActivo': 'Fantasma'},
	'mazos dañados': {'trika.mazos': '[[', 'trika.mazoActivo': 'Mio'}
};

Object.keys(MAZOS).forEach(nombre => {
	prueba('mismo estado inicial: ' + nombre, () => {
		[1, 12345, 987654321].forEach(semilla => {
			principalCpu(MAZOS[nombre]);
			P.settings.SEED = semilla;
			principal.ev('restart(false)');
			const a = principal.ev('state');
			const t = cargar({almacen: MAZOS[nombre]});
			const s = t.BASICO.nuevaPartida({semilla: semilla});
			const fa = foto(s), fb = foto(a);
			Object.keys(fb).forEach(k => eq(fa[k], fb[k], 'semilla ' + semilla + ', ' + k + ':'));
			eq(t.Game.Progreso.partida, P.Progreso.partida, 'progreso');
			const sel = P.Mazos.seleccionPartida('cpu');
			eq(t.BASICO.avisos, sel.avisos, 'avisos');
			if (nombre === 'mazo propio legal') eq(s.deckInfo.player.fuente, 'propio');
			if (/ilegal|sin criatura|inexistentes/.test(nombre)) cierto(sel.avisos.length === 1 && s.deckInfo.player.fuente === 'aleatorio', 'sin aviso de mazo ilegal');
		});
	});
});

prueba('sin mazos hechos disponibles, el mazo al azar sale igual (cartas con criatura)', () => {
	principalCpu({});
	const t = cargar();
	const semilla = 42, lados = ['player'];
	const sets = P.Mazos.setsHechos, setsB = t.Game.Mazos.setsHechos;
	P.Mazos.setsHechos = t.Game.Mazos.setsHechos = function() { return []; };
	try {
		t.BASICO.prepararMazos();
		const a = {player: null}, b = {player: null};
		P.Mazos.completarAzar(semilla, a, lados);
		t.Game.Mazos.completarAzar(semilla, b, lados);
		cierto(a.player && a.player.length >= 33, 'sin mazo');
		eq(b.player, a.player);
	} finally { P.Mazos.setsHechos = sets; t.Game.Mazos.setsHechos = setsB; }
});

// ---------------------------------------------------------------- (f) Worker y reloj

prueba('funciona sin window ni document (Worker) y recibe las reglas de la ventana', () => {
	const v = cargar({almacen: GUARDADOS['bonos válidos']});
	const planas = JSON.parse(JSON.stringify(v.BASICO.reglasPlanas()));
	const w = cargar({worker: true});
	cierto(vm.runInContext('typeof window === "undefined" && typeof document === "undefined" && typeof localStorage === "undefined"', w.sb));
	eq(w.BASICO.almacen(), null);
	eq(w.BASICO.leerBonos(), {});
	w.BASICO.aplicarReglas(planas);
	const a = reglas(w.Game, w.Engine), b = reglas(v.Game, v.Engine);
	Object.keys(b).forEach(k => eq(a[k], b[k], k + ':'));
	eq(w.Game.CARTAS.length, 10000);
	const s = v.BASICO.nuevaPartida({semilla: 3});
	const copia = w.Engine.createGame({rules: w.Game, seed: 3, catalog: w.Game.CARTAS});
	eq(copia.elements, s.elements);
	eq(typeof vm.runInContext('createAI', w.sb), 'function');
	eq(w.BASICO.reloj.pendientes(), 0);
});

prueba('BASICO.reloj cuenta los temporizadores y cuadros activos', () => {
	const cola = [];
	const t = cargar({preparar: false, globales: {setTimeout: f => cola.push(f), clearTimeout: () => {}}});
	const r = t.BASICO.reloj;
	let veces = 0;
	const id = r.esperar(() => veces++, 10);
	r.esperar(() => veces++, 10);
	r.cuadro(() => veces++);
	eq(r.pendientes(), 3);
	r.cancelar(id);
	r.cancelar(id);
	eq(r.pendientes(), 2);
	cola.forEach(f => f());
	eq([veces, r.pendientes()], [2, 0]);
});

console.info = info; console.warn = warn;
log('Modo básico, datos: ' + ok + ' OK, ' + fallas + ' fallidas (catálogo en ' + msCatalogo.toFixed(0) + ' ms)');
process.exit(fallas ? 1 : 0);
