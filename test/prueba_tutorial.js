// APRENDER (js/datos/tutorial.js + js/juego/tutorial.js): datos válidos de las 6 lecciones, la `solucion` de cada una jugada en el motor contra
// el guion del rival (todos los pasos en orden y la meta), y el controlador arrancando cada lección en el entorno gráfico de pruebas.
// Uso: node test/prueba_tutorial.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const cargarMotor = require('./motor.js'), cargarEntorno = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function afirma(c, msg) { if (!c) throw new Error(msg); }
const raiz = path.join(__dirname, '..');

// ---- motor puro (sin pantalla): Game mínimo + los dos archivos de Aprender
const t = cargarMotor(), E = t.Engine, G = t.Game;
for (const f of ['js/datos/tutorial.js', 'js/juego/tutorial.js']) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), t.sb, {filename: f});
const T = G.Tutorial, L = G.LECCIONES;
const porId = {}; G.CARTAS.forEach(c => { porId[c.id] = c; });

/** Reglas como las deja Game.aplicarModo("tutorial"): las de por defecto. */
function reglasPorDefecto() { for (const k in E.DEFAULT_RULES) G[k] = E.DEFAULT_RULES[k]; }

prueba('hay 6 lecciones con título, introducción, pasos, meta y solución; los textos no están vacíos', () => {
	eq(L.length, 6);
	L.forEach((l, i) => {
		for (const k of ['titulo', 'introduccion']) afirma(typeof l[k] === 'string' && l[k].trim(), 'lección ' + (i + 1) + ' sin ' + k);
		afirma(l.pasos.length > 0 && l.solucion.length > 0, 'lección ' + (i + 1) + ' sin pasos o solución');
		l.pasos.forEach((p, j) => { afirma(p.texto.trim() && p.condicion, 'lección ' + (i + 1) + ' paso ' + (j + 1) + ' vacío'); });
		afirma(l.meta.texto.trim() && l.meta.condicion, 'lección ' + (i + 1) + ' sin meta');
		afirma(Number.isInteger(l.semilla), 'sin semilla');
	});
	afirma(/aún no están programados/.test(L[5].nota), 'la lección 6 lleva la nota de las habilidades');
});

prueba('datos: todos los ids existen en el catálogo, los mazos son legales (>= 8 cartas, sin repetidas) y lo que se juega sale de ellos', () => {
	L.forEach((l, i) => {
		const n = 'lección ' + (i + 1) + ': ';
		for (const lado of ['azul', 'rojo']) {
			l.mazos[lado].forEach(id => afirma(porId[id], n + 'el id ' + id + ' no existe'));
			const v = E.validateDeck(l.mazos[lado].map(id => porId[id]), G);
			afirma(v.valid && v.cards >= 8, n + 'mazo ' + lado + ' inválido: ' + v.errors.join('; '));
		}
		(l.previas || []).forEach((p, j) => afirma(l.mazos[j % 2 === 0 ? 'azul' : 'rojo'].indexOf(p.carta) >= 0, n + 'previa ' + (j + 1) + ' no está en el mazo de quien juega'));
		l.guion.forEach(p => { afirma(l.mazos.rojo.indexOf(p.carta) >= 0 && p.casillas.length, n + 'guion con carta fuera del mazo rojo'); });
		l.solucion.forEach(s => { const id = s.jugar || s.sacrificar; if (id) afirma(l.mazos.azul.indexOf(id) >= 0, n + 'la solución usa ' + id + ' fuera del mazo azul'); });
		l.pasos.forEach(p => { if (p.resaltar && p.resaltar.carta) afirma(l.mazos.azul.indexOf(p.resaltar.carta) >= 0, n + 'resalta una carta que no es tuya'); });
		afirma((l.previas || []).length % 2 === 0, n + 'las previas deben acabar en turno del azul');
	});
	// diseño de cada lección
	afirma(L[2].mazos.azul.slice(0, 7).some(id => E.manaCost(porId[id].ranks) >= 7), 'lección 3: carta de coste >= 7 en la mano');
	afirma([1433, 3232, 4112].some(id => L[5].mazos.azul.indexOf(id) >= 0), 'lección 6: una carta con habilidad de prueba');
	afirma(L[4].elementos && Object.values(L[4].elementos).sort().join() === 'AGUA,FUEGO', 'lección 5: casillas de Fuego y Agua');
	afirma(L[4].mazos.azul.slice(0, 7).some(id => porId[id].element === 'FUEGO'), 'lección 5: carta de Fuego en la mano');
	afirma(porId[L[4].guion[0].carta].element === 'NEUTRAL', 'lección 5: la carta rival es neutral');
});

/** Juega la solución de la lección n en el motor contra su guion; devuelve {s, seg, pasos (orden en que se cumplieron), eventos, guionUsado}. */
function jugarLeccion(n) {
	reglasPorDefecto();
	const lec = L[n - 1];
	T.actual = n;
	T.aplicarReglas(lec);
	const s = E.createGame(T.opcionesPartida(lec, G.CARTAS));
	afirma(T.prepararPartida(s, lec), 'las jugadas previas no son legales');
	const seg = T.crearSeguimiento(lec); T.seg = seg;
	const eventos = [], pasos = [];
	let guionUsado = 0, ia = null;
	const aplica = a => {
		const ev = E.apply(s, a).events;
		if (ev.length && ev[ev.length - 1].type === 'invalid') throw new Error('acción inválida ' + JSON.stringify(a) + ': ' + (ev[ev.length - 1].message || ev[ev.length - 1].reason));
		const antes = seg.paso; T.observar(seg, ev, s); if (seg.paso > antes) pasos.push(antes);
		for (const e of ev) eventos.push(e);
		return ev;
	};
	const turnoCompleto = (idx, pos) => { aplica({type: 'play', index: idx, position: pos}); aplica({type: 'resolve'}); aplica({type: 'endTurn'}); };
	const turnosRival = () => {
		while (!E.isOver(s) && s.turn === E.OPPONENT) {
			const j = T.jugadaRival(s, seg);
			if (j) { guionUsado++; turnoCompleto(j.index, j.position); continue; }
			ia = ia || t.createAI('BALANCED', s.opponent.hand, s.board, s.elements);   // el guion se agotó: la IA normal
			const side = s.opponent, other = s.player;
			ia.update(G.CARDS_TO_WIN - E.life(s, E.PLAYER), G.CARDS_TO_WIN - E.life(s, E.OPPONENT), side.mana, other.mana, side.deck.length,
				{graveyard: side.graveyard, exhumes: s.exhumes, thisLife: E.life(s, E.OPPONENT), thatLife: E.life(s, E.PLAYER), cardBonus: E.firstCardBonus(s, E.OPPONENT), mods: E.turnModifiers(s, E.OPPONENT), state: s});
			if (ia.nextCard === undefined) break;
			turnoCompleto(side.hand.indexOf(ia.nextCard), ia.nextPosition);
		}
	};
	turnosRival();
	for (const a of lec.solucion) {
		if (E.isOver(s)) break;
		if (a.continuar) { const antes = seg.paso; afirma(T.pulsarContinuar(seg, s), 'no había un paso informativo que continuar'); if (seg.paso > antes) pasos.push(antes); }
		else if (a.jugar) { const i = s.player.hand.findIndex(c => c.id === a.jugar); afirma(i >= 0, 'la carta ' + a.jugar + ' no está en la mano'); turnoCompleto(i, a.casilla - 1); turnosRival(); }
		else if (a.sacrificar) { const i = s.player.hand.findIndex(c => c.id === a.sacrificar); afirma(i >= 0, 'sacrificar: ' + a.sacrificar + ' no está en la mano'); aplica({type: 'sacrifice', index: i}); }
		else if (a.exhumar !== undefined) aplica({type: 'exhume', index: a.exhumar});
	}
	return {s, seg, pasos, eventos, guionUsado, lec};
}

for (let n = 1; n <= 6; n++) {
	prueba('lección ' + n + ' (' + L[n - 1].titulo + '): la solución cumple todos los pasos en orden y la meta contra el guion', () => {
		const r = jugarLeccion(n);
		eq(r.pasos, r.lec.pasos.map((p, i) => i), 'pasos cumplidos en orden');
		afirma(r.seg.meta.ok, 'meta sin cumplir');
		afirma(r.seg.superada && !r.seg.perdida, 'la lección no quedó superada');
		afirma(!E.isOver(r.s) || E.winner(r.s) > 0, 'la partida no debía acabar en derrota');
		afirma(r.guionUsado >= r.lec.guion.length, 'el guion se usó ' + r.guionUsado + ' de ' + r.lec.guion.length + ' jugadas (alguna no fue legal)');
	});
}

prueba('detalles de diseño: línea de 3 quita 3 de vida; sacrificar es necesario en la lección 3; la lección 4 da NEXO, PLUS, SUPER y EXHUMAR; la lección 5 captura por el elemento', () => {
	let r = jugarLeccion(2);
	afirma(r.eventos.some(e => e.type === 'lines' && e.owner === E.PLAYER && e.damage === 3), 'lección 2: una línea de 3');
	eq(E.life(r.s, E.OPPONENT), 14);
	// lección 3: sin sacrificar la carta grande hace perder (el maná quedaría en 0 o menos)
	reglasPorDefecto(); T.actual = 3; T.aplicarReglas(L[2]);
	const s = E.createGame(T.opcionesPartida(L[2], G.CARTAS)); T.prepararPartida(s, L[2]);
	E.playTurn(s, s.player.hand.findIndex(c => c.id === 2223), 7);
	while (s.turn === E.OPPONENT) { const j = T.jugadaRival(s, T.crearSeguimiento(L[2])); if (!j) break; E.playTurn(s, j.index, j.position); }
	afirma(s.player.mana < E.manaCost(porId[8889].ranks) + 1, 'lección 3: sin sacrificar no se puede pagar la carta grande');
	r = jugarLeccion(4);
	const tipos = new Set(r.eventos.filter(e => e.type === 'bonus' && e.jugador === E.PLAYER).map(e => e.tipo));
	for (const b of ['NEXO', 'PLUS', 'SUPER', 'EXHUMAR']) afirma(tipos.has(b), 'lección 4: falta el bono ' + b);
	r = jugarLeccion(5);
	const cap = r.eventos.find(e => e.type === 'capture' && e.owner === E.PLAYER);
	afirma(cap && cap.card.id === 4306, 'lección 5: se domina la carta neutral en la casilla de Agua');
	r = jugarLeccion(6);
	afirma(r.eventos.some(e => e.type === 'ability' && e.owner === E.PLAYER && e.card.id === 3232), 'lección 6: la habilidad se activa');
});

prueba('las condiciones: secuencia en orden, estado de vida, continuar y bonos distintos', () => {
	const seg = T.crearSeguimiento({pasos: [], meta: {condicion: {secuencia: [{evento: 'a'}, {evento: 'b'}]}}, guion: []});
	const ev = tipo => [{type: tipo}];
	T.observar(seg, ev('b'), null); afirma(!seg.meta.ok, 'b antes que a no cuenta');
	T.observar(seg, ev('a'), null); T.observar(seg, ev('a'), null); afirma(!seg.meta.ok, 'falta b');
	T.observar(seg, ev('b'), null); afirma(seg.meta.ok && seg.superada, 'a y luego b');
	const c = T.crearTracker({continuar: true}); afirma(!T.alimentar(c, [], null)); c.pulsado = true; afirma(T.alimentar(c, [], null));
	const b = T.crearTracker({bonosDistintos: 2}), bo = tipo => ({type: 'bonus', jugador: E.PLAYER, tipo});
	afirma(!T.alimentar(b, [bo('PLUS'), bo('PLUS')], null)); afirma(T.alimentar(b, [bo('SUPER')], null));
});

// ---- el controlador en el entorno gráfico de pruebas (stubs de jaws y DOM)
prueba('el controlador arranca cada lección en el entorno gráfico: partida con las previas, rival con guion, recuadro y resaltado, sin errores', () => {
	const e = cargarEntorno();
	for (let n = 1; n <= 6; n++) {
		e.global('Game.Tutorial.iniciar(' + n + ')');
		eq(e.global('[Game.modo, Game.Tutorial.actual, Game.enMenu]'), ['tutorial', n, false], 'modo tutorial');
		const lec = L[n - 1];
		eq(e.global('Game.instance.getState().board.filter(function(c) { return c; }).length'), (lec.previas || []).length, 'cartas de las jugadas previas en el tablero');
		eq(e.global('Game.instance.getState().first'), true, 'empieza el alumno (azul)');
		eq(e.global('Game.instance.getState().player.hand[0].id'), lec.previas && lec.previas.length ? e.global('Game.instance.getState().player.hand[0].id') : lec.mazos.azul[0]);
		afirma(e.global('Game.Tutorial.seg') !== null, 'sin seguimiento');
		const html = e.global('Game.Tutorial.panelHtml(Game.Tutorial.seg, Game.Tutorial.actual)');
		afirma(html.indexOf(lec.titulo) >= 0 && html.indexOf(lec.meta.texto) >= 0 && html.indexOf(lec.pasos[0].texto.slice(0, 20)) >= 0, 'el recuadro no muestra título, paso y meta');
		const res = e.global('Game.Tutorial.resaltado()');
		if (lec.pasos[0].resaltar) afirma(res !== null, 'el primer paso debía resaltar algo');
		for (let i = 0; i < 40; i++) e.global('Game.instance.update(); Game.instance.draw();');
	}
	afirma(/Entendido/.test(e.global('(function() { Game.Tutorial.iniciar(6); return Game.Tutorial.panelHtml(Game.Tutorial.seg, 6); })()')), 'la lección 6 empieza con un paso informativo');
	// Menú principal: sale de Aprender
	e.global('Game.Titulo.mostrar()');
	eq(e.global('[Game.Tutorial.actual, Game.Tutorial.seg]'), [0, null], 'al volver al título se cierra la lección');
});

prueba('la lección 1 en el juego completo: el alumno coloca, el rival juega su guion (casilla 2) y el seguimiento avanza', () => {
	const e = cargarEntorno();
	e.global('Game.Tutorial.iniciar(1)');
	const g = 'Game.instance';
	for (let i = 0; i < 6000 && !e.global(g + '.isPlayerTurn()'); i++) e.global(g + '.update()');
	afirma(e.global(g + '.isPlayerTurn()'), 'nunca llegó el turno del alumno');
	e.ev('playCard(0, 13)');   // 3334 en la casilla 14
	for (let i = 0; i < 6000 && !(e.global(g + '.isPlayerTurn()') && e.global(g + '.getState().turn') === true && e.global(g + '.getState().history.length') > 4); i++) e.global(g + '.update(); ' + g + '.draw();');
	eq(e.global(g + '.getState().board[1] && ' + g + '.getState().board[1].id'), 2544, 'el rival jugó su carta del guion en la casilla 2');
	eq(e.global('Game.Tutorial.seg.paso'), 2, 'el rival colocó (paso 1) y empieza tu turno (paso 2)');
});

console.log('aprender: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
