// ÁLBUM COLECCIONADOR, datos (js/juego/album.js): guardado, estados, fichas sin filtraciones, colecciones, lo que se cuenta de una
// partida (CPU y red) y que observar no cambia la partida. Uso: node test/prueba_album.js   (solo imprime el resumen y los fallos)
'use strict';
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
const orden = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, c) => (o[c] = v[c], o), {}) : v);
function eq(a, b, msg) { if (orden(a) !== orden(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }

// azar fijo (la IA puede usar Math.random): las dos partidas comparadas deben ser iguales
let azar = 1;
Math.random = () => { azar = (azar * 16807) % 2147483647; return azar / 2147483647; };

const t = cargar(), G = t.global('Game'), E = t.global('Engine'), game = t.game, A = G.Album;
const almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const limpio = () => { for (const k in almacen) delete almacen[k]; A.partida = null; A.ultimo = null; };
const disponibles = G.CARTAS.filter(c => G.cartaDisponible(c.id));
const iniciales = [].concat(...G.ALBUM.INICIALES.map(s => E.mazoHecho(G.CARTAS, s))).filter(c => G.cartaDisponible(c.id)).map(c => c.id);
const ajenas = disponibles.filter(c => iniciales.indexOf(c.id) < 0);
const noDisponible = G.CARTAS.find(c => !G.cartaDisponible(c.id)).id;

prueba('primera vez: las iniciales entran obtenidas, sin «nueva», y quedan guardadas', () => {
	limpio();
	const d = A.leer();
	eq(Object.keys(d.cartas).length, iniciales.length);
	cierto(iniciales.length > 0 && iniciales.every(id => A.estado(id, d) === 'obtenida'), 'obtenidas');
	eq([A.nuevas(), 'trika.album' in almacen, A.resumen().obtenidas], [[], true, iniciales.length]);
});

prueba('ver, obtener, perder y marcarVista; las no disponibles no existen', () => {
	limpio();
	const id = ajenas[0].id;
	eq([A.estado(id), A.ver(id, 100), A.estado(id), A.ver(id, 200), A.perder(id)], ['', true, 'vista', false, false]);
	eq([A.obtener(id, 300), A.estado(id), A.nuevas(), A.obtener(id, 400)], [true, 'obtenida', [id], false]);
	const f = A.ficha(id);
	eq([f.vista, f.obtenida, f.nueva], [100, 300, true]);
	A.marcarVista([id]); eq([A.nuevas(), A.ficha(id).nueva], [[], false]);
	eq([A.perder(id, 500), A.estado(id), A.obtener(id, 600), A.estado(id)], [true, 'perdida', true, 'obtenida']);
	eq([A.obtener(noDisponible), A.ver(noDisponible), A.estado(noDisponible), A.ficha(noDisponible)], [false, false, '', null]);
});

prueba('ficha: completa si obtenida; la vista y la no descubierta no filtran nada', () => {
	limpio();
	const completa = A.ficha(iniciales[0]), c = A.carta(iniciales[0]);
	eq([completa.nombre, completa.coste, completa.valores, completa.nivel, completa.elementoId], [c.name, E.manaCost(c.ranks), c.ranks, c.level, E.ELEMENTS[c.element]]);
	cierto(completa.coleccion && completa.rarezaNombre && completa.color && completa.criatura && typeof completa.lore === 'string' && completa.stats.mejorCombo === 0 && completa.afinidad === 0, 'datos');
	const id = ajenas[0].id;
	eq(Object.keys(A.ficha(id)).sort(), ['coleccion', 'estado', 'id', 'set']);
	A.ver(id, 5);
	const v = A.ficha(id);
	for (const k of ['nombre', 'nivel', 'elemento', 'elementoId', 'valores', 'coste', 'lore', 'habilidad', 'stats', 'obtenida', 'afinidad']) eq(v[k], null, k);
	eq([v.estado, v.vista, v.criatura > 0, v.rareza > 0], ['vista', 5, true, true]);
});

prueba('colecciones: solo las tocadas; de 3 a 5 siluetas estables; medidor relativo y grado; resumen', () => {
	limpio();
	const lista = A.colecciones();
	eq(lista.map(x => x.set), G.ALBUM.INICIALES.slice().sort((a, b) => a - b));
	for (const col of lista) {
		const n = disponibles.filter(c => c.set === col.set).length, conocidas = col.fichas.filter(f => f.estado).length, sil = col.fichas.length - conocidas;
		cierto(sil >= Math.min(3, n - conocidas) && sil <= 5, 'siluetas ' + sil);
		cierto(n === conocidas ? col.medidor === 1 && col.grado === 'Completa' : col.medidor < 1 && col.grado !== 'Completa', 'medidor ' + col.medidor);
		eq(Math.round(col.medidor * 100) % 5, 0, 'pasos de 0.05');
	}
	eq(A.colecciones(), lista, 'estables');
	const r = A.resumen();
	eq([r.obtenidas, r.avistadas, r.perdidas, r.colecciones, r.nuevas], [iniciales.length, 0, 0, lista.length, 0]);
	const todas = A.todas(), antes = almacen['trika.album'];
	eq(A.resumen(todas).obtenidas, disponibles.length);
	cierto(A.colecciones(todas).every(x => x.medidor === 1 && x.fichas.every(f => f.estado === 'obtenida')), 'vista de pruebas completa');
	eq(almacen['trika.album'], antes, 'todas() no guarda');
});

prueba('exportar, importar (fusiona) y limpiar; borrar progreso se lleva el Álbum', () => {
	limpio();
	const a = ajenas[0].id, b = ajenas[1].id;
	A.ver(a, 50); A.obtener(b, 60);
	const copia = {tipo: 'trika.album', formato: 1, creado: 1, cartas: {[a]: {e: 'o', vista: 10, obtenida: 20, n: {j: 3, co: 2, x: 9, vi: -1}}, [b]: {e: 'v', vista: 90}, '0': {e: 'o'}, hola: {e: 'o'}, [ajenas[2].id]: {e: 'z'}}};
	cierto(!A.importar({tipo: 'otro', formato: 1, cartas: {}}) && !A.importar(null), 'rechaza lo ajeno');
	cierto(A.importar(copia), 'importa');
	const d = A.leer();
	eq(d.cartas[a], {e: 'o', vista: 10, obtenida: 20, n: {j: 3, co: 2}});
	eq([d.cartas[b].e, d.cartas[b].vista, d.creado, A.estado(ajenas[2].id), '0' in d.cartas, 'hola' in d.cartas], ['o', 60, 1, '', false, false]);
	eq(A.exportar().tipo, 'trika.album');
	almacen['trika.album'] = '{roto'; eq(Object.keys(A.leer().cartas).length, iniciales.length, 'dañado: se rehace');
	A.obtener(a, 1); G.Progreso.borrar(); cierto(!('trika.album' in almacen), 'borrado');
});

// partida de mentira: solo lo que el Álbum mira del estado
let uid = 1;
const carta = c => ({uid: uid++, id: c.id, owner: true, deckOwner: true});
function falsa(propias, rivales) {
	const lado = cs => ({hand: cs.slice(0, 2), deck: cs.slice(2), damage: 0, lifeLost: 0, startLife: 20});
	return {board: new Array(16), player: lado(propias), opponent: lado(rivales), rules: E.DEFAULT_RULES, loser: undefined};
}

prueba('qué se cuenta: jugadas, dominadas, capturada, líneas, sacrificios, destierro, Nexos, combo, victoria y vistas', () => {
	limpio();
	const m = ajenas.slice(0, 4).map(carta), r = ajenas.slice(4, 8).map(carta), s = falsa(m, r);
	A.empezar(s, 'red');   // las cartas solo se consiguen en red (ALBUM.OBTENER_EN)
	const [a, b, c, d] = m, [x, y, z] = r;
	const paso = evs => A.alEventos(evs, s);
	s.board[0] = a; eq(paso([{type: 'place', owner: true, card: a}]), null);
	paso([{type: 'capture', owner: true, card: x}]);
	s.board[5] = y; paso([{type: 'place', owner: false, card: y}, {type: 'capture', owner: false, card: a}]);
	paso([{type: 'capture', owner: true, card: a}]);   // última colocada: del rival, no cuenta como dominada
	paso([{type: 'sacrifice', owner: true, card: b}, {type: 'exile', card: b, owner: true, reason: 'sacrificio'}]);
	paso([{type: 'sacrifice', owner: true, card: c, exhume: true}, {type: 'exile', card: c, owner: true, reason: 'sacrificio'}]);
	paso([{type: 'exile', card: d, owner: true, reason: 'subasta'}, {type: 'exile', card: z, owner: false, reason: 'subasta'}]);
	paso([{type: 'lines', owner: true, cards: [a]}, {type: 'combo', owner: true, combo: {bonuses: [{tipo: 'PLUS'}, {tipo: 'SUPER'}, {tipo: 'COMBO'}, {tipo: 'NEXO'}]}}]);
	eq(A.ficha(a.id), {id: a.id, estado: '', set: ajenas[0].set, coleccion: A.ficha(a.id).coleccion}, 'nada se guarda hasta el final');
	s.loser = false;
	const fin = paso([]);
	eq(fin, {nuevas: [a.id]}); eq(A.ultimo, fin);
	eq(paso([]), null, 'una sola vez');
	const st = id => { const g = A.leer().cartas[id]; return g && [g.e, g.n || {}]; };
	eq(st(a.id), ['o', {j: 1, do: 1, ca: 1, li: 1, co: 2, vi: 1, ne: 1}]);
	eq([st(b.id), st(c.id), st(d.id)], [['v', {sa: 1}], ['v', {ex: 1}], ['v', {de: 1}]]);
	eq([st(x.id), st(y.id), st(z.id)], [undefined, ['v', {}], ['v', {}]], 'rival: vistas solo las del tablero y la subasta');
	eq(st(r[3].id), undefined, 'nunca la mano ni el mazo del rival');
	eq(A.ficha(a.id).afinidad, 5);
});

prueba('contra la CPU: la victoria cuenta en las estadísticas, pero no da cartas', () => {
	limpio();
	const a = carta(ajenas[0]), s = falsa([a], []);
	A.empezar(s, 'cpu'); A.alEventos([{type: 'place', owner: true, card: a}], s); s.loser = false;
	eq(A.alEventos([], s), {nuevas: []}); eq([A.estado(a.id), A.leer().cartas[a.id].n.vi], ['vista', 1]);
});

prueba('derrota: nada obtenido; anulada y abandono: nada; fuera de cpu y red: nada', () => {
	limpio();
	const m = [carta(ajenas[0]), carta(ajenas[1])], s = falsa(m, []);
	for (const modo of ['local', 'pruebas', 'tutorial']) { A.empezar(s, modo); eq([A.partida, A.ultimo], [null, null], modo); }
	for (const fin of [{anulada: true}, {loser: false, loseReason: 'abandono'}]) {
		A.empezar(s, 'cpu'); A.alEventos([{type: 'place', owner: true, card: m[0]}], s);
		eq(A.alEventos([], Object.assign({}, s, fin)), {nuevas: []});
		eq(A.estado(m[0].id), '');
	}
	A.empezar(s, 'cpu'); A.alEventos([{type: 'place', owner: true, card: m[0]}], s);
	eq(A.alEventos([], Object.assign({}, s, {loser: true, loseReason: 'rendicion'})), {nuevas: []});
	eq([A.estado(m[0].id), A.ficha(m[1].id).estado], ['vista', 'vista'], 'rendirse sí cuenta');
});

prueba('en red cuenta al jugador de este lado (el invitado es el rojo) y una partida repetida no suma dos veces', () => {
	limpio();
	const azul = [carta(ajenas[0])], rojo = [carta(ajenas[1])], s = falsa(azul, rojo);
	G.modo = 'red'; G.vistaInvertida = true;
	const Red = G.Red.sesion; G.Red.sesion = {codigo: 'ABCD', config: {semilla: 7}};
	const jugar = () => {
		A.empezar(s, 'red');
		A.alEventos([{type: 'place', owner: true, card: azul[0]}], s);
		A.alEventos([{type: 'place', owner: false, card: rojo[0]}], s);
		return A.alEventos([], Object.assign({}, s, {loser: true}));
	};
	try {
		eq(jugar(), {nuevas: [ajenas[1].id]});
		eq([A.estado(ajenas[0].id), A.estado(ajenas[1].id)], ['vista', 'obtenida']);
		eq(jugar(), {nuevas: []});
		eq(A.ficha(ajenas[1].id).stats.jugadas, 1);
	} finally { G.Red.sesion = Red; G.vistaInvertida = false; G.modo = 'pruebas'; }
});

prueba('partida contra la CPU completa: con y sin Álbum termina igual, y el Álbum la cuenta', () => {
	G.esPruebas = () => true;   // para mover al jugador con la IA de F1
	G.settings.SEED = 4242;
	G.guardarNivel('APRENDIZ');
	let colocadas = 0;
	const observa = A.alEventos;
	A.alEventos = function(evs, st) { evs.forEach(e => { if (e.type === 'place' && e.owner === E.PLAYER) colocadas++; }); return observa.apply(this, arguments); };
	const jugar = conAlbum => {
		limpio(); azar = 1; G.Album = conAlbum ? A : null;
		G.elegirModo('cpu');
		let i = 0;
		for (; i < 60000 && !E.isOver(game.getState()); i++) {
			if (G.Auction.isBusy() && game.getState().phase === 'auction' && i % 200 === 100) { G.Auction.sel = [0]; G.Auction.submit(); }
			if (i % 20 === 0) t.ev('keyPress("auto")');
			game.update();
		}
		cierto(E.isOver(game.getState()), 'la partida no terminó');
		const s = game.getState();
		return JSON.stringify([s.history, s.board.map(c => c && [c.id, c.owner]), s.player.damage, s.opponent.damage, s.loser, s.loseReason]);
	};
	try {
		const sin = jugar(false), con = jugar(true);
		eq(con === sin, true, 'mismo final');
		const d = A.leer(), s = game.getState();
		cierto(A.ultimo && A.partida === null, 'cerrada');
		const jugadas = Object.keys(d.cartas).reduce((n, k) => n + ((d.cartas[k].n && d.cartas[k].n.j) || 0), 0);
		cierto(colocadas > 0, 'sin jugadas propias');
		eq(jugadas, colocadas, 'jugadas propias');
		cierto(A.ultimo.nuevas.every(id => A.estado(id) === 'obtenida') && (E.winner(s) > 0 || !A.ultimo.nuevas.length), 'obtenidas solo al ganar');
	} finally { G.Album = A; A.alEventos = observa; G.settings.SEED = undefined; }
});

console.log('álbum (datos): ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
