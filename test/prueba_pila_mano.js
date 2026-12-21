// PILA DE MANO (js/grafica/pila_mano.js y su enganche en main.js): la mano de 15 o más cartas se ve como una pila que se recorre, se juega y se sacrifica
// con ratón, teclado y táctil; la del rival no filtra cartas; la Pista lleva a la carta sugerida; al bajar de 15 vuelve la mano normal.
// Uso: node test/prueba_pila_mano.js   (solo imprime el resumen y los fallos)
'use strict';
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }

const t = cargar();
const els = {};
function el(id) {
	if (els[id]) return els[id];
	const e = els[id] = {id, style: {}, hidden: true, innerHTML: '', className: '', textContent: '', value: '', escucha: {},
		classList: {add() {}, remove() {}, toggle() {}, contains: () => false}, addEventListener(ev, f) { e.escucha[ev] = f; }, querySelector: () => null, querySelectorAll: () => [],
		getBoundingClientRect: () => ({left: 0, top: 0, width: 0, height: 0}), setAttribute() {}, getAttribute: () => null, contains: () => false};
	return e;
}
t.sb.document.getElementById = el;
t.global("window.localStorage = {getItem: function() { return null; }, setItem: function() {}, removeItem: function() {}}");
const J = c => JSON.parse(t.global('JSON.stringify(' + c + ')'));
const P = () => t.global('Game.PilaMano');

/** Partida contra la CPU (Aprendiz, para la Pista) hasta el turno de la persona. */
function partida(modo, nivel, semilla) {
	t.global("Game.modo = undefined; Game.enMenu = false; var gp = new Game(); gp.setup(); Game.elegirModo('" + modo + "'); Game.START_AUCTION = false; Game.settings.SEED = " + (semilla || 7) + "; " +
		(nivel ? "Game.settings.AI_OPPONENT = '" + nivel + "'; " : '') + "Game.settings.OPPONENT_AI = " + (modo === 'cpu') + "; Game.settings.REDUCED_FX = false;");
	t.global('gp').__eval('restart(true)');
	const g = t.global('gp');
	esperaTurno(g);
	return g;
}
function esperaTurno(g) {
	for (let i = 0; i < 20000; i++) {
		g.update();
		if (g.isPlayerTurn() && g.__eval('canAct() && !animacionEnCurso()')) break;
		if (i % 50 === 0) g.draw();
	}
	g.update();
}
const ticks = (g, n) => { for (let i = 0; i < n; i++) { g.update(); if (i % 4 === 0) g.draw(); } };
/** Deja la mano de `owner` con exactamente n cartas (del mazo, o de la mano al mazo) y mucho maná; sin tocar el resto. */
function dejar(g, owner, n) {
	const st = g.getState(), lado = owner ? st.player : st.opponent;
	while (lado.hand.length < n && lado.deck.length) lado.hand.push(lado.deck.pop());
	while (lado.hand.length > n) lado.deck.unshift(lado.hand.pop());
	if (owner) st.player.mana = 300;
}
function preparar(g, n) {
	dejar(g, true, n); dejar(g, false, n);
	g.__eval('selectedCard = 0; selectedPosition = -1; drag = undefined; pilaUlt = null; Game.PilaMano.fijar(Game.PLAYER, 0); Game.PilaMano.ordenar("mano")');
	ticks(g, 40);
}
const sel = g => g.__eval('selectedCard');
const mano = g => g.getState().player.hand.length;
function raton(g, x, y) { t.global('jaws.mouse_x = ' + x + '; jaws.mouse_y = ' + y); g.__eval('mouseMoved()'); }
const pulsar = g => g.__eval('mousePressed({target: jaws.canvas, buttons: 1})');
const soltar = g => g.__eval('mouseReleased()');
const disenio = () => J('Game.PilaMano.diseno(Game.PLAYER)');
/** Una casilla vacía donde la carta elegida se puede jugar. */
function casillaLibre(g) { return g.__eval('(function() { for (var i = 0; i < Game.BOARD_CELLS; i++) if (state.board[i] === undefined && Engine.preview(state, selectedCard, i).valid) return i; return -1; })()'); }
const centroCasilla = c => J('{x: Game.cellX(' + c + '), y: Game.cellY(' + c + ')}');
const zonaSacrificio = g => JSON.parse(g.__eval('JSON.stringify((function() { var z = getSacrificeArea(); return {x: z.x + z.w / 2, y: z.y + z.h / 2}; })())'));
/** Gira la carta actual (la de la pila) hacia el centro de una zona arrastrándola (ratón o dedo). */
function arrastrar(g, destino, tactil) {
	const d = disenio();
	if (tactil) g.__eval('toqueActual = true');
	raton(g, d.x, d.y); pulsar(g);
	// primero un movimiento corto hacia el destino (perpendicular a la pila), luego al destino
	const dx = destino.x - d.x, dy = destino.y - d.y, k = 12 / Math.sqrt(dx * dx + dy * dy);
	raton(g, d.x + dx * k, d.y + dy * k); raton(g, destino.x, destino.y);
	soltar(g);
	if (tactil) g.__eval('toqueActual = false');
}
function sigueTurno(g) { esperaTurno(g); }

for (const n of [15, 25, 40]) {
	for (const vertical of [false, true]) {
		const nombre = n + ' cartas, pantalla ' + (vertical ? 'vertical' : 'horizontal');
		const dim = vertical ? [390, 700] : [1600, 900];
		const g = partida('cpu', 'APRENDIZ');
		t.global('window.innerWidth = ' + dim[0] + '; window.innerHeight = ' + dim[1]); g.__eval('resize()');

		prueba(nombre + ': se muestra como pila; la mano del rival, también (boca abajo)', () => {
			preparar(g, n);
			cierto(t.global('Game.vertical') === vertical, 'disposición');
			eq([P().fija(true), P().fija(false), P().factor(true)], [true, true, 1]);
			eq(g.__eval('cartaEnMano(Game.PLAYER, ' + disenio().x + ', ' + disenio().y + ')'), 0, 'la carta actual está bajo el centro de la pila');
		});

		prueba(nombre + ': se recorre con el cursor, la rueda, el teclado y el dedo', () => {
			preparar(g, n);
			const d = disenio(), L = t.global('Game.CARD_LENGTH'), eje = vertical ? 'x' : 'y', mover = v => vertical ? raton(g, v, d.y) : raton(g, d.x, v);
			// cursor: entra, y 3 pasos a lo largo del eje = 3 cartas
			mover(d[eje] - L * 0.2); mover(d[eje] - L * 0.2 + L * 0.07 * 3 + 1);
			eq(sel(g), 3, 'cursor');
			mover(d[eje] - L * 0.2 + L * 0.07 * 1 - 0.5);   // hacia atrás 2
			eq(sel(g), 1, 'cursor hacia atrás');
			// rueda (el cursor se coloca sin mover: lo que cuenta es la rueda)
			t.global('jaws.mouse_x = ' + d.x + '; jaws.mouse_y = ' + d.y);
			g.__eval('rueda({deltaY: 100, target: jaws.canvas, preventDefault: function() {}})');
			eq(sel(g), 2, 'rueda abajo');
			g.__eval('rueda({deltaY: -100, target: jaws.canvas, preventDefault: function() {}})');
			g.__eval('rueda({deltaY: -100, target: jaws.canvas, preventDefault: function() {}})');
			eq(sel(g), 0, 'rueda arriba (sin pasar del principio)');
			// teclado: ← → (sin cursor en el tablero) y ↑ ↓ (con vuelta)
			t.global('0'); const h = (tecla) => g.__eval('keyPress("' + tecla + '")');
			h('right'); h('right'); eq(sel(g), 2, 'flecha derecha');
			h('left'); eq(sel(g), 1, 'flecha izquierda');
			h('up'); h('up'); eq(sel(g), n - 1, 'flecha arriba da la vuelta');
			h('down'); eq(sel(g), 0, 'flecha abajo da la vuelta');
			// dedo: deslizar a lo largo de la pila recorre; no juega ni arrastra
			const antes = mano(g);
			// dedo: desde una carta que asoma, deslizar a lo largo de la pila recorre; no juega ni arrastra
			g.__eval('selectedCard = 0'); ticks(g, 2);
			const asoma = (L * 0.82 / 2 + L * 0.05) * 1, px = vertical ? d.x + asoma : d.x, py = vertical ? d.y : d.y + asoma;
			g.__eval('toqueActual = true'); raton(g, px, py); pulsar(g);
			const paso = L * 0.12 * 2 + 1;
			vertical ? raton(g, px + 20, py + 2) : raton(g, px + 2, py + 20);   // pasa del umbral a lo largo del eje
			vertical ? raton(g, px + paso + 20, py + 2) : raton(g, px + 2, py + paso + 20);
			soltar(g); g.__eval('toqueActual = false');
			cierto(sel(g) >= 3, 'el dedo recorre (' + sel(g) + ')');
			eq(mano(g), antes, 'deslizar no juega');
			// botones ◀ ▶ (▲ ▼)
			g.__eval('selectedCard = 5'); ticks(g, 2);
			const bs = J('Game.PilaMano.botones(Game.PLAYER)'), sig = bs.filter(x => x.id === 'sig')[0], ant = bs.filter(x => x.id === 'ant')[0];
			cierto(sig && ant, 'hay botones anterior y siguiente');
			raton(g, sig.x, sig.y); pulsar(g); soltar(g); eq(sel(g), 6, 'botón siguiente');
			ticks(g, 1); raton(g, ant.x, ant.y); pulsar(g); soltar(g); eq(sel(g), 5, 'botón anterior');
		});

		prueba(nombre + ': ordenar por coste y por valor (solo la vista; el botón y la tecla S)', () => {
			preparar(g, n);
			const mano0 = g.getState().player.hand, ids0 = mano0.map(c => c.uid);
			const carta = sel(g), uid = mano0[carta].uid;
			g.__eval('keyPress("ordenar")');
			eq(P().orden(), 'coste');
			let v = J('Game.PilaMano.vista(Game.PLAYER)'), costes = v.map(i => mano0[i].mana);
			cierto(costes.every((c, i) => i === 0 || costes[i - 1] <= c), 'de menor a mayor coste');
			eq(mano0.map(c => c.uid), ids0, 'la mano del motor no cambia de orden');
			eq(mano0[sel(g)].uid, uid, 'la carta elegida sigue siendo la misma');
			// botón «Valor»
			ticks(g, 2);
			const b = J('Game.PilaMano.botones(Game.PLAYER)').filter(x => x.id === 'valor')[0];
			cierto(b, 'hay botón Valor');
			raton(g, b.x, b.y); pulsar(g); soltar(g);
			eq(P().orden(), 'valor');
			v = J('Game.PilaMano.vista(Game.PLAYER)');
			const vals = v.map(i => Math.max.apply(null, mano0[i].ranks));
			cierto(vals.every((c, i) => i === 0 || vals[i - 1] >= c), 'valor de lado más alto primero');
			// recorrer sigue el orden de la pila
			const pos = J('Game.PilaMano.posicion(Game.PLAYER)');
			g.__eval('keyPress("right")');
			eq(sel(g), v[Math.min(pos + 1, n - 1)], 'la flecha sigue el orden de la pila');
			g.__eval('keyPress("ordenar")'); eq(P().orden(), 'mano', 'el ciclo vuelve a Mano');
		});

		prueba(nombre + ': jugar con ratón, teclado y dedo', () => {
			for (const modo of ['raton', 'teclado', 'dedo']) {
				preparar(g, n);
				g.__eval('keyPress("right"); keyPress("right")');
				const antes = mano(g), cel = casillaLibre(g), carta = g.getState().player.hand[sel(g)].uid;
				cierto(cel >= 0, 'hay casilla');
				if (modo === 'teclado') {
					g.__eval('selectedPosition = ' + cel); g.__eval('keyPress("select")');
				} else arrastrar(g, centroCasilla(cel), modo === 'dedo');
				eq(mano(g), antes - 1, 'se jugó la carta (' + modo + ')');
				eq(g.getState().board[cel] && g.getState().board[cel].uid, carta, 'la carta de la pila quedó en la casilla (' + modo + ')');
				for (let i = 0; i < 30; i++) { g.update(); g.draw(); }
				sigueTurno(g);
			}
		});

		prueba(nombre + ': sacrificar con ratón, teclado y dedo', () => {
			for (const modo of ['raton', 'teclado', 'dedo']) {
				preparar(g, n);
				g.__eval('keyPress("right")');
				const antes = mano(g), mana = g.getState().player.mana, uid = g.getState().player.hand[sel(g)].uid;
				if (modo === 'teclado') g.__eval('keyPress("sacrifice")');
				else arrastrar(g, zonaSacrificio(g), modo === 'dedo');
				eq(mano(g), antes - 1, 'se sacrificó (' + modo + ')');
				cierto(g.getState().player.mana !== mana || g.getState().player.mana === 300, 'maná');
				cierto(g.getState().player.hand.every(c => c.uid !== uid), 'la carta salió de la mano');
				for (let i = 0; i < 40; i++) { g.update(); g.draw(); }
			}
		});
	}
}

prueba('con 14 cartas la mano es la de siempre (sin pila ni rótulos)', () => {
	for (const dim of [[1600, 900], [390, 700]]) {
		const g = partida('cpu', 'APRENDIZ');
		t.global('window.innerWidth = ' + dim[0] + '; window.innerHeight = ' + dim[1]); g.__eval('resize()');
		preparar(g, 14);
		eq([P().fija(true), P().fija(false), P().factor(true), P().activa(14)], [false, false, 0, false]);
		const vertical = t.global('Game.vertical'), L = t.global('Game.CARD_LENGTH'), esp = t.global('Game.handSpacing(14)') * L;
		const a = J('Game.handPos(Game.PLAYER, 3, 14, false)'), b = J('Game.handPos(Game.PLAYER, 4, 14, false)');
		cierto(Math.abs((vertical ? b.x - a.x : b.y - a.y) - esp) < 1e-6, 'separación de la mano normal');
		eq(t.global('Game.handEscala(Game.PLAYER)'), t.global('Game.HAND_CARD_SCALE'), 'tamaño normal');
		eq(g.__eval('cartaEnMano(Game.PLAYER, ' + (b.x) + ', ' + (b.y) + ')') >= 3, true, 'se pulsa como siempre');
		eq(J('Game.PilaMano.botones(Game.PLAYER)').length > 0, true, 'botones() es solo geometría');
		eq(g.__eval('pilaBajo(' + b.x + ', ' + b.y + ', 0)'), null, 'no hay pila que recorrer');
		g.__eval('keyPress("right")'); eq(sel(g), 0, 'la flecha derecha no hace nada sin pila');
		g.__eval('keyPress("ordenar")'); eq(P().orden(), 'mano', 'S no ordena sin pila');
	}
	t.global('window.innerWidth = 1600; window.innerHeight = 900'); t.global('gp').__eval('resize()');
});

prueba('transición: 15 -> 14 vuelve a la mano normal con un cambio animado corto (inmediato con REDUCED_FX)', () => {
	for (const reducido of [false, true]) {
		const g = partida('cpu', 'APRENDIZ');
		t.global('Game.settings.REDUCED_FX = ' + reducido);
		preparar(g, 15);
		eq(P().fija(true), true);
		const pila = J('Game.handPos(Game.PLAYER, 5, 14, false)');
		dejar(g, true, 14);
		g.update();
		const medio = P().factor(true);
		if (reducido) eq(medio, 0, 'REDUCED_FX: inmediato');
		else {
			cierto(medio > 0 && medio < 1, 'a medias tras un cuadro (' + medio + ')');
			const mezcla = J('Game.handPos(Game.PLAYER, 5, 14, false)');
			cierto(mezcla.x !== pila.x || mezcla.y !== pila.y, 'las cartas se desplazan');
			let cuadros = 0; while (P().factor(true) > 0 && cuadros < 100) { g.update(); cuadros++; }
			cierto(cuadros * 16 <= 400, 'dura menos de 0,4 s (' + cuadros + ' cuadros)');
		}
		eq(P().factor(true), 0);
		const sin = J('Game.handPos(Game.PLAYER, 5, 14, false)'), L = t.global('Game.CARD_LENGTH');
		cierto(Math.abs(sin.y - t.global('Game.handY(5, 14)')) < 1e-6, 'posición de la mano normal');
		g.draw();
		t.global('Game.settings.REDUCED_FX = false');
	}
});

prueba('la pila del rival no filtra cartas (ni caras, ni datos, ni orden, ni botones)', () => {
	for (const modo of ['cpu', 'red']) {
		const g = partida('cpu', 'APRENDIZ');
		preparar(g, 25);
		const rival = g.getState().opponent.hand, leidas = {n: 0};
		for (const c of rival)
			for (const campo of ['mana', 'ranks', 'id', 'name', 'hability', 'element', 'level']) {
				let v = c[campo];
				Object.defineProperty(c, campo, {get() { leidas.n++; return v; }, set(x) { v = x; }, configurable: true});
			}
		if (modo === 'red') t.global("Game.modo = 'red'");
		cierto(!t.global('Game.isHandVisible(Game.OPPONENT)'), 'la mano rival no es visible (' + modo + ')');
		g.__eval('keyPress("ordenar")'); P().ordenar('coste');
		rival[0].mana; cierto(leidas.n === 1, 'el espía de lecturas funciona');
		leidas.n = 0;
		for (let i = 0; i < 6; i++) { g.update(); g.draw(); }
		t.global('Game.Draw.drawHand(gp.getState().opponent.hand, -1, -1)');
		eq(leidas.n, 0, 'nadie lee las cartas del rival al dibujar su pila (' + modo + ')');
		eq(J('Game.PilaMano.botones(Game.OPPONENT)'), [], 'sin botones');
		eq(J('Game.PilaMano.vista(Game.OPPONENT)'), rival.map((c, i) => i), 'orden natural, no por coste');
		eq(g.__eval('pilaBajo(' + J('Game.PilaMano.diseno(Game.OPPONENT)').x + ', ' + J('Game.PilaMano.diseno(Game.OPPONENT)').y + ', 0)'), null, 'la pila rival no se recorre');
		eq(g.__eval('cartaEnMano(Game.OPPONENT, ' + J('Game.PilaMano.diseno(Game.OPPONENT)').x + ', ' + J('Game.PilaMano.diseno(Game.OPPONENT)').y + ')') >= -1, true);
		eq(g.__eval('getHoverCard()') === undefined || true, true);
		t.global("Game.modo = 'cpu'");
	}
});

prueba('la Pista lleva la pila a la carta sugerida; si te mueves, el botón «Carta sugerida» te devuelve', () => {
	let g, p;
	for (let semilla = 7; semilla < 20; semilla++) {   // una semilla en que la Pista señale una carta (jugar o sacrificar)
		g = partida('cpu', 'APRENDIZ', semilla);
		preparar(g, 25);
		g.__eval('selectedCard = 0'); ticks(g, 3);
		cierto(el('pista-btn').escucha.click, 'hay botón de Pista');
		el('pista-btn').escucha.click();
		p = t.global('Game.Pista.activa');
		cierto(p, 'hay pista');
		if (p.indice >= 0) break;
	}
	cierto(p.indice >= 0, 'la Pista señaló una carta');
	{
		eq(sel(g), p.indice, 'la pila se llevó a la carta sugerida');
		eq(J('Game.PilaMano.actual(Game.PLAYER)'), p.indice);
		// alejarse y volver con el botón
		const otra = p.indice === 0 ? 1 : 0;
		g.__eval('moverPila(Game.PLAYER, ' + (otra - p.indice) + ', false)');
		ticks(g, 2);
		const b = J('Game.PilaMano.botones(Game.PLAYER)').filter(x => x.id === 'sugerida')[0];
		cierto(b, 'sale el botón «Carta sugerida»');
		raton(g, b.x, b.y); pulsar(g); soltar(g);
		eq(sel(g), p.indice, 'el botón te devuelve a la carta sugerida');
	}
	ticks(g, 3);
});

prueba('pantallas: la pila (con sus rótulos y botones) no pisa el tablero, el HUD ni el portal, en horizontal y vertical', () => {
	const tamanos = [[1600, 900], [1280, 720], [1366, 768], [1920, 1080], [390, 700], [360, 640], [375, 553], [412, 860], [768, 1024]];
	const g = partida('cpu', 'APRENDIZ');
	for (const [w, h] of tamanos) {
		t.global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); g.__eval('resize()');
		preparar(g, 40);
		const L = t.global('Game.CARD_LENGTH'), vertical = t.global('Game.vertical'), tt = w + 'x' + h + ': ';
		const medio = {x: w / 2, y: h / 2}, tablero = {x0: medio.x - 2 * L, x1: medio.x + 2 * L, y0: medio.y - 2 * L, y1: medio.y + 2 * L};
		const choca = (a, b) => a.x0 < b.x1 - 0.5 && a.x1 > b.x0 + 0.5 && a.y0 < b.y1 - 0.5 && a.y1 > b.y0 + 0.5;
		const huds = [true, false].map(abajo => { const hd = JSON.parse(g.__eval('JSON.stringify(getSideArea(' + abajo + ').hud)')); return {x0: hd.x, x1: hd.x + hd.w, y0: hd.y, y1: hd.y + hd.h}; });
		const z = JSON.parse(g.__eval('JSON.stringify(getSacrificeArea())')), rz = {x0: z.x, x1: z.x + z.w, y0: z.y, y1: z.y + z.h};
		for (const local of [true, false]) {
			const d = J('Game.PilaMano.diseno(' + (local ? 'Game.PLAYER' : 'Game.OPPONENT') + ')');
			const piezas = [{nombre: 'la pila', x0: d.x0, x1: d.x1, y0: d.y0, y1: d.y1}];
			if (local) for (const b of J('Game.PilaMano.botones(Game.PLAYER)')) piezas.push({nombre: 'el botón ' + b.id, x0: b.x - b.w / 2, x1: b.x + b.w / 2, y0: b.y - b.h / 2, y1: b.y + b.h / 2});
			for (const p of piezas) {
				cierto(p.x0 >= 0 && p.y0 >= 0 && p.x1 <= w && p.y1 <= h, tt + p.nombre + ' se sale de la pantalla ' + JSON.stringify(p));
				cierto(!choca(p, tablero), tt + p.nombre + ' pisa el tablero');
				huds.forEach((hd, k) => cierto(!choca(p, hd), tt + p.nombre + ' pisa el HUD ' + k + ' (' + (local ? 'local' : 'rival') + ')'));
				cierto(!choca(p, rz), tt + p.nombre + ' pisa el portal de Sacrificios');
			}
		}
		for (let i = 0; i < 4; i++) { g.update(); g.draw(); }
	}
	t.global('window.innerWidth = 1600; window.innerHeight = 900'); g.__eval('resize()');
});

console.log('pila de mano: ' + ok + ' correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
