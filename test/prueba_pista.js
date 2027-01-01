// PISTA del nivel Aprendiz (js/interfaz/pista.js y su enganche en js/juego/main.js) y vista previa restringida (Game.vistaPreviaPermitida).
// Uso: node test/prueba_pista.js   (solo imprime el resumen y los fallos)
'use strict';
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }

const t = cargar();
// DOM falso con elementos persistentes (para ver el botón y su clic)
const els = {};
function el(id) {
	if (els[id]) return els[id];
	const e = els[id] = {id, style: {}, hidden: true, innerHTML: '', className: '', textContent: '', value: '', escucha: {},
		classList: {add() {}, remove() {}, toggle() {}, contains: () => false}, addEventListener(ev, f) { e.escucha[ev] = f; }, querySelector: () => null, querySelectorAll: () => [],
		getBoundingClientRect: () => ({left: 0, top: 0, width: 0, height: 0}), setAttribute() {}, getAttribute: () => null, contains: () => false};
	return e;
}
t.sb.document.getElementById = el;
const G = t.global('Game'), E = t.global('Engine');
t.global("window.localStorage = {getItem: function() { return null; }, setItem: function() {}, removeItem: function() {}}");

/** Partida contra la CPU en el nivel dado, sin subasta, hasta el turno de la persona (con el botón ya evaluado). */
function partida(modo, nivel) {
	t.global("Game.modo = undefined; Game.enMenu = false; var gp = new Game(); gp.setup(); Game.elegirModo('" + modo + "'); Game.START_AUCTION = false; " +
		(nivel ? "Game.settings.AI_OPPONENT = '" + nivel + "'; " : '') + "Game.settings.OPPONENT_AI = " + (modo === 'cpu') + ";");
	t.global('gp').__eval('restart(true)');   // reinicia con el nivel elegido (F5 es solo de Pruebas)
	const g = t.global('gp');
	for (let i = 0; i < 6000; i++) {
		g.update();
		if (g.isPlayerTurn() && g.__eval('canAct() && !animacionEnCurso()')) break;
		if (i % 50 === 0) g.draw();
	}
	g.update();
	return g;
}
const visible = () => el('pista-btn').style.display === 'flex';
const P = () => G.Pista;

prueba('vistaPreviaPermitida: false en Guardián, Hechicero y Leyenda (cpu); true hasta Aprendiz y en local, pruebas, tutorial y red', () => {
	const r = [];
	for (const [modo, nivel] of [['cpu', 'NOVATO'], ['cpu', 'INICIADO'], ['cpu', 'APRENDIZ'], ['cpu', 'GUARDIAN'], ['cpu', 'HECHICERO'], ['cpu', 'LEYENDA'], ['local', 'LEYENDA'], ['pruebas', 'HECHICERO'], ['pruebas', 'BALANCED'], ['tutorial', 'APRENDIZ'], ['red', 'LEYENDA']]) {
		t.global("Game.modo = '" + modo + "'; Game.settings.AI_OPPONENT = '" + nivel + "'");
		r.push(t.global('Game.vistaPreviaPermitida()'));
	}
	eq(r, [true, true, true, false, false, false, true, true, true, true, true]);
	t.global("Game.modo = 'pruebas'");
});

prueba('Pista.disponible: solo cpu, hasta APRENDIZ', () => {
	eq([P().disponible('cpu', 'NOVATO'), P().disponible('cpu', 'INICIADO'), P().disponible('cpu', 'APRENDIZ'), P().disponible('cpu', 'GUARDIAN'), P().disponible('local', 'APRENDIZ'), P().disponible('pruebas', 'APRENDIZ'), P().disponible('tutorial', 'APRENDIZ'), P().disponible('red', 'APRENDIZ')],
		[true, true, true, false, false, false, false, false]);
});

prueba('el botón se ve solo contra la CPU en Aprendiz y en el turno de la persona', () => {
	let g = partida('cpu', 'APRENDIZ');
	cierto(visible(), 'visible en cpu + Aprendiz, turno de la persona');
	cierto(parseInt(el('pista-btn').style.width, 10) >= 90 && parseInt(el('pista-btn').style.height, 10) >= 36, 'tamaño grande');
	// turno del rival: oculto
	g.__eval('playCard(0, state.board.findIndex(function(c, i) { return c === undefined && Engine.preview(state, 0, i).valid; }))');
	for (let i = 0; i < 40 && g.isPlayerTurn(); i++) g.update();
	g.update();
	cierto(!visible(), 'oculto mientras se anima la jugada y juega el rival');
	for (const nivel of ['NOVATO', 'INICIADO']) { partida('cpu', nivel); cierto(visible(), 'botón en ' + nivel); }
	for (const nivel of ['GUARDIAN', 'HECHICERO', 'LEYENDA']) { partida('cpu', nivel); cierto(!visible(), 'sin botón en ' + nivel); }
	partida('local', 'APRENDIZ'); cierto(!visible(), 'sin botón en Dos jugadores');
	partida('pruebas', 'APRENDIZ'); cierto(!visible(), 'sin botón en Pruebas');
});

prueba('al pulsar da una jugada legal, sin jugarla; la frase coincide con la vista previa', () => {
	const g = partida('cpu', 'APRENDIZ');
	cierto(visible(), 'botón visible');
	const st = g.getState(), hist = st.history.length, mano = st.player.hand.length, turno = st.turn;
	el('pista-btn').escucha.click();
	const p = P().activa;
	cierto(p, 'hay pista');
	eq([st.history.length, st.player.hand.length, st.turn], [hist, mano, turno], 'la pista no juega');
	if (p.tipo === 'jugar') {
		cierto(p.indice >= 0 && p.indice < mano, 'carta en la mano');
		const v = E.preview(st, p.indice, p.posicion);
		cierto(v.valid, 'jugada legal');
		eq(p.frases, ['Pon esta carta aquí.'].concat(P().frasesResultado(v)), 'frases = vista previa');
		if (v.captures.length) cierto(p.frases.some(f => f.indexOf('Capturas ' + (v.captures.length === 1 ? '1 carta' : v.captures.length + ' cartas')) > 0), 'dice cuántas captura');
		if (v.lines.length) cierto(p.frases.some(f => f.indexOf('línea') > 0 && f.indexOf('pierde ' + v.damage) > 0), 'dice la línea y el daño');
		if (!v.captures.length && !v.lines.length) cierto(p.frases.indexOf('Aquí está a salvo.') > 0, 'a salvo');
	} else cierto(['sacrificar', 'exhumar', 'nada'].indexOf(p.tipo) >= 0, 'tipo conocido');
	for (let i = 0; i < 3; i++) { g.update(); g.draw(); }   // se dibuja sin fallar
	cierto(P().activa, 'sigue mientras no se haga nada');
	el('pista-btn').escucha.click();
	cierto(!P().activa, 'pulsar otra vez la quita');
});

prueba('la pista da una jugada legal en 20 turnos de varias partidas, y desaparece al jugar', () => {
	let turnos = 0, jugadas = 0;
	for (let s = 1; s <= 4; s++) {
		t.global('Game.settings.SEED = ' + s); const g = partida('cpu', 'APRENDIZ');
		for (let n = 0; n < 5 && visible(); n++) {
			const st = g.getState();
			el('pista-btn').escucha.click();
			const p = P().activa;
			cierto(p, 'pista en el turno ' + n);
			turnos++;
			if (p.tipo === 'jugar') {
				cierto(E.preview(st, p.indice, p.posicion).valid, 'jugada legal');
				jugadas++;
				g.__eval('playCard(' + p.indice + ', ' + p.posicion + ')');
				g.update();
				cierto(!P().activa, 'desaparece al jugar');
			} else break;
			for (let i = 0; i < 6000 && !(g.isPlayerTurn() && visible()) && !E.isOver(st); i++) { g.update(); if (i % 50 === 0) g.draw(); }
		}
	}
	cierto(jugadas >= 8, 'jugó al menos 8 pistas (' + jugadas + ')');
});

prueba('la pista desaparece al sacrificar y al arrastrar; frases de sacrificar y exhumar', () => {
	const g = partida('cpu', 'APRENDIZ');
	el('pista-btn').escucha.click();
	cierto(P().activa, 'hay pista');
	g.__eval('sacrificeCard(0)');
	g.update();
	cierto(!P().activa, 'desaparece al sacrificar');
	const st = g.getState();
	const s1 = P().crear(st, {exhume: 2, banish: 1, index: 0, position: 5}), s2 = P().crear(st, {exhume: 0, banish: 1, index: 0, position: 5}), s3 = P().crear(st, {exhume: 0, banish: -1, index: -1, position: -1});
	eq([s1.tipo, s2.tipo, s3.tipo], ['exhumar', 'sacrificar', 'nada']);
	cierto(/^Primero exhuma/.test(s1.frases[0]) && /^Primero sacrifica/.test(s2.frases[0]), 'dicen primero lo previo');
	eq(s2.indice, 1);
});

console.log('prueba_pista: ' + ok + ' correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
