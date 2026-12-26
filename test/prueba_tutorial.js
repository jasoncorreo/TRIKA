// APRENDER (js/datos/tutorial.js + js/juego/tutorial_logica.js): datos de las 23 lecciones y la `solucion` de cada escena jugada con el motor real
// (Engine.apply) y la lógica pura (Game.TutorialLogica): pasos en orden, fallos, reintentos, pistas y lo que dicen los textos con números.
// No prueba la pantalla (eso es test/prueba_tutorial_ui.js). Uso: node test/prueba_tutorial.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const cargarMotor = require('./motor.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function afirma(c, msg) { if (!c) throw new Error(msg); }
const raiz = path.join(__dirname, '..');

// ---- motor puro (sin pantalla): Game mínimo + los datos y la lógica de Aprender
const t = cargarMotor(), E = t.Engine, G = t.Game;
for (const f of ['js/datos/personajes.js', 'js/datos/tutorial.js', 'js/juego/tutorial_logica.js']) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), t.sb, {filename: f});
const T = G.TutorialLogica, L = G.LECCIONES;
const porId = {}; G.CARTAS.forEach(c => { porId[c.id] = c; });

function reglasPorDefecto() { for (const k in E.DEFAULT_RULES) G[k] = E.DEFAULT_RULES[k]; }
const nombre = (n, e) => 'lección ' + n + (e === undefined ? '' : ', escena ' + (e + 1));

// ---------------------------------------------------------------- datos
prueba('hay 23 lecciones con bloque, título, insignia, meta, pista, logro y escenas; los globos caben en 2 líneas (90 letras)', () => {
	eq(L.length, 23);
	const bloques = [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5];
	L.forEach((l, i) => {
		const n = 'lección ' + (i + 1);
		for (const k of ['titulo', 'insignia', 'meta', 'pista', 'logro']) afirma(typeof l[k] === 'string' && l[k].trim(), n + ' sin ' + k);
		eq(l.bloque, bloques[i], n + ' bloque');
		afirma(l.escenas.length > 0, n + ' sin escenas');
		l.escenas.forEach((e, j) => {
			afirma(e.pasos.length > 0, nombre(i + 1, j) + ' sin pasos');
			e.pasos.forEach((p, k) => {
				afirma(typeof p.texto === 'string' && p.texto.trim(), nombre(i + 1, j) + ' paso ' + (k + 1) + ' sin texto');
				afirma(p.texto.length <= 90, nombre(i + 1, j) + ' paso ' + (k + 1) + ' tiene ' + p.texto.length + ' letras: ' + p.texto);
				afirma(!p.gesto || ['habla', 'celebra', 'duda'].indexOf(p.gesto) >= 0, 'gesto desconocido');
			});
		});
	});
	eq(G.BLOQUES_APRENDER.map(b => b.titulo), ['Lo esencial', 'Ganar', 'El maná', 'Bonos', 'Maestría']);
	for (const k of ['siguiente', 'reintentar', 'saltar', 'salir', 'fallo1', 'fallo2', 'repetir', 'alSaltar', 'bloqueCompleto', 'examenPerdido']) afirma(G.TEXTOS_APRENDER[k], 'falta el texto común ' + k);
	eq(G.CONSEJOS_TRIKA.map(c => c.id), ['captura', 'meCapturan', 'linea', 'lineaRival', 'bono', 'combo', 'manaBajo', 'manoCorta', 'vidaBaja', 'nexosRival', 'triadaRival', 'casiLleno', 'mazoCorto', 'exhumar', 'nexo', 'triada']);
	G.CONSEJOS_TRIKA.forEach(c => afirma(c.texto.trim() && c.texto.length <= 90, 'consejo ' + c.id));
});

prueba('datos: los ids existen, no hay cartas repetidas en un mazo, el relleno no choca y lo que se resalta o se juega es de la escena', () => {
	for (const k of ['LECCIONES_RELLENO', 'LECCIONES_RELLENO_RIVAL', 'LECCIONES_MANO_RIVAL']) { G[k].forEach(id => afirma(porId[id], 'relleno: el id ' + id + ' no existe')); eq(new Set(G[k]).size, G[k].length, 'relleno repetido'); }
	L.forEach((l, i) => l.escenas.forEach((e, j) => {
		if (l.real) return;
		const n = nombre(i + 1, j) + ': ';
		for (const dueno of [E.PLAYER, E.OPPONENT]) {
			const ids = T.mazoDe(e, dueno);
			ids.forEach(id => afirma(porId[id], n + 'el id ' + id + ' no existe'));
			eq(new Set(ids).size, ids.length, n + 'cartas repetidas en el mazo ' + (dueno === E.PLAYER ? 'azul' : 'rojo'));
			afirma(ids.length >= 8, n + 'mazo demasiado corto');
		}
		for (const k in (e.tablero || {})) afirma(/^[AR]\d+$/.test(e.tablero[k]) && Number(k) >= 1 && Number(k) <= 16, n + 'ficha mal escrita');
		const mano = e.mano || [];
		e.pasos.forEach(p => {
			const r = p.resaltar || {};
			(r.carta ? [r.carta] : []).concat(r.cartas || []).forEach(id => afirma(mano.indexOf(id) >= 0, n + 'resalta la carta ' + id + ' que no está en tu mano'));
			(r.casilla ? [r.casilla] : []).concat(r.casillas || []).forEach(c => afirma(c >= 1 && c <= 16, n + 'casilla fuera del tablero'));
			if (p.demo) afirma(mano.indexOf(p.demo.jugar) >= 0, n + 'la demo juega una carta que no está en tu mano');
		});
		(e.guion || []).forEach(g => afirma((e.manoRival || G.LECCIONES_MANO_RIVAL).indexOf(g.carta) >= 0, n + 'el guion usa una carta que no está en la mano del rival'));
		(e.solucion || []).forEach(s => { if (s.jugar) afirma(mano.indexOf(s.jugar) >= 0, n + 'la solución juega ' + s.jugar + ' que no está en la mano'); });
	}));
});

prueba('la guía: ningún texto la llama «Trika» y su nombre sale siempre de Game.GUIDE_NAME', () => {
	const textos = [];
	(function junta(v) { if (typeof v === 'string') textos.push(v); else if (v && typeof v === 'object') Object.keys(v).forEach(k => junta(v[k])); })(
		[G.LECCIONES, G.BLOQUES_APRENDER, G.TEXTOS_APRENDER, G.CONSEJOS_TRIKA]);
	afirma(textos.some(x => x.indexOf(G.GUIDE_NAME) >= 0), 'la guía no se presenta con su nombre');
	textos.forEach(x => afirma(!/\bTrika\b|undefined/.test(x), 'texto visible: ' + x));
	// código: en ninguna cadena de js/ sale «Trika» como nombre (TRIKA es el juego; Game.Trika es un identificador) ni el nombre de la guía escrito a mano
	const nombreGuia = new RegExp('\\b' + G.GUIDE_NAME + '\\b');
	const fichas = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
	(function recorre(dir) {
		for (const d of fs.readdirSync(dir, {withFileTypes: true})) {
			const ruta = path.join(dir, d.name);
			if (d.isDirectory()) { if (d.name !== 'lib') recorre(ruta); continue; }
			if (!/\.js$/.test(d.name) || d.name === 'personajes.js') continue;
			for (const x of fs.readFileSync(ruta, 'utf8').match(fichas) || []) {
				if (x[0] === '/') continue;
				afirma(!/(?<![.\w])Trika\b(?![-.])/.test(x), d.name + ': «Trika» en ' + x);
				afirma(!nombreGuia.test(x), d.name + ': nombre de la guía escrito a mano en ' + x);
			}
		}
	})(path.join(raiz, 'js'));
});

prueba('las cartas azules son del mazo inicial (decisión de Yei, 26-dic-2026), salvo las tres con habilidad de la lección 19; salen casi todas', () => {
	const mazo = new Set(E.mazoHecho(G.CARTAS, 6).map(c => c.id)), salen = new Set(); eq(mazo.size, 60);
	L.forEach((l, i) => l.escenas.forEach((e, j) => {
		const azules = [].concat(e.mano || [], e.cementerio || [], e.retorno || [], Object.keys(e.tablero || {}).filter(k => e.tablero[k][0] === 'A').map(k => Number(e.tablero[k].slice(1))));
		azules.forEach(id => { salen.add(id); afirma(mazo.has(id) || i === 18, nombre(i + 1, j) + ': la carta ' + id + ' no es del mazo inicial'); });
	}));
	G.LECCIONES_RELLENO.forEach(id => afirma(mazo.has(id), 'relleno azul ' + id)); afirma(salen.size >= 50, 'solo salen ' + salen.size);
});

// ---------------------------------------------------------------- tablero montado
/** Crea y monta la partida de una escena como lo hará la pantalla. */
function crear(lec, esc) {
	reglasPorDefecto();
	T.aplicarReglas(lec, esc, G);
	const s = E.createGame(T.opcionesPartida(lec, esc, G.CARTAS));
	afirma(T.montar(s, esc), 'montar: alguna carta de la escena no cupo en los mazos');
	return s;
}

prueba('los tableros montados no traen líneas hechas (salvo la lección 18, que solo las señala), ni bonos, ni victorias, y la partida sigue abierta', () => {
	L.forEach((l, i) => l.escenas.forEach((e, j) => {
		if (l.real) return;
		const s = crear(l, e), n = nombre(i + 1, j) + ': ';
		afirma(!E.isOver(s), n + 'la partida ya está acabada');
		if (i + 1 !== 18) for (const d of [E.PLAYER, E.OPPONENT]) eq(E.findLines(s.board, d, G).length, 0, n + 'hay una línea ya hecha');
		eq(Object.keys(e.tablero || {}).length, s.board.filter(c => c).length, n + 'cartas del tablero');
		eq(s.player.hand.length, (e.mano || []).length, n + 'cartas de la mano');
		if (e.subasta) eq(s.phase, 'auction', n + 'debe empezar por la subasta'); else eq(s.turn, e.turn === 'rojo' ? E.OPPONENT : E.PLAYER, n + 'turno');
		afirma(s.player.deck.length >= 8 && s.opponent.deck.length >= 8, n + 'mazos con pocas cartas');
	}));
});

prueba('reglas: cada lección solo enciende lo que enseña (las demás reglas de bonos y victorias quedan apagadas); el examen usa las de por defecto', () => {
	const bonos = Object.keys(T.REGLAS_BASE).filter(k => /^(BONUS_|VICTORIA_)/.test(k));
	const permitidas = {
		12: ['BONUS_SUPER', 'BONUS_PLUS'], 13: ['BONUS_ELEMENTAL'], 11: ['BONUS_EXHUMAR'], 20: ['VICTORIA_NEXOS'], 21: ['VICTORIA_TRIADA']};
	L.forEach((l, i) => l.escenas.forEach((e, j) => {
		if (l.real) return;
		crear(l, e);
		const enc = bonos.filter(k => G[k]).sort(), n = nombre(i + 1, j);
		if (i + 1 <= 10) eq(enc, [], n + ' no debe tener bonos');
		else if (permitidas[i + 1]) eq(enc, permitidas[i + 1].concat(i + 1 === 12 && j === 0 ? ['BONUS_NEXO'] : []).sort(), n);
		afirma(!G.START_AUCTION || e.subasta, n + ' empieza con subasta sin pedirla');
	}));
	reglasPorDefecto(); T.aplicarReglas(L[22], L[22].escenas[0], G);
	eq([G.START_AUCTION, G.BONUS_PLUS, G.VICTORIA_NEXOS], [E.DEFAULT_RULES.START_AUCTION, E.DEFAULT_RULES.BONUS_PLUS, E.DEFAULT_RULES.VICTORIA_NEXOS], 'el examen usa las reglas de por defecto');
	eq(L[22].real, true); eq(L[22].escenas.length, 1);
	const p = L[22].escenas[0].pasos; eq(p.length, 3); eq(p[2].espera, {ganar: true}); eq(p[2].libre, true);
});

// ---------------------------------------------------------------- jugar las soluciones
/**
 * Juega la solución de la escena (n = lección, e = escena) con el motor real. Opciones:
 *  seg: seguimiento ya empezado (reintento: empezarEscena(seg, e, true) y se saltan los globos del principio)
 *  hasta: nº de elementos de la solución a jugar (por defecto todos)
 *  mala: {carta (id), casilla} jugada errónea que se hace después de `hasta` elementos (en vez de seguir la solución)
 */
function jugarEscena(n, e, opts) {
	opts = opts || {};
	const lec = L[n - 1], esc = lec.escenas[e], s = crear(lec, esc);
	let seg = opts.seg;
	if (!seg) { seg = T.crearSeguimiento(lec, n); if (e > 0) T.empezarEscena(seg, e); }
	else T.empezarEscena(seg, e, true);
	const pasos = [], eventos = [], inicio = seg.paso;
	let guionUsado = 0, ia = null;
	const vigila = ev => { const antes = seg.paso; T.observar(seg, ev, s); if (seg.paso !== antes) pasos.push(antes); };
	const ap = a => {
		const ev = E.apply(s, a).events;
		const mal = ev.filter(x => x.type === 'invalid')[0];
		if (mal) throw new Error('acción inválida ' + JSON.stringify(a) + ': ' + (mal.message || mal.reason));
		for (const x of ev) eventos.push(x);
		vigila(ev);
		return ev;
	};
	const turno = (idx, pos) => { ap({type: 'play', index: idx, position: pos}); if (E.isOver(s)) return; ap({type: 'resolve'}); if (!E.isOver(s)) ap({type: 'endTurn'}); };
	const rival = () => {
		while (!E.isOver(s) && s.turn === E.OPPONENT && s.phase !== 'auction' && !T.congelado(seg)) {
			const j = T.jugadaRival(s, seg);
			if (j) { guionUsado++; turno2(j.index, j.position); continue; }
			ia = ia || t.createAI('BALANCED', s.opponent.hand, s.board, s.elements);   // guion agotado: la IA
			const side = s.opponent, other = s.player;
			ia.update(G.CARDS_TO_WIN - E.life(s, E.PLAYER), G.CARDS_TO_WIN - E.life(s, E.OPPONENT), side.mana, other.mana, side.deck.length,
				{graveyard: side.graveyard, exhumes: s.exhumes, thisLife: E.life(s, E.OPPONENT), thatLife: E.life(s, E.PLAYER), cardBonus: E.firstCardBonus(s, E.OPPONENT), mods: E.turnModifiers(s, E.OPPONENT), state: s});
			if (ia.nextCard === undefined) break;
			turno2(side.hand.indexOf(ia.nextCard), ia.nextPosition);
		}
	};
	const turno2 = turno;
	const indiceMano = id => { const i = s.player.hand.findIndex(c => c.id === id); afirma(i >= 0, 'la carta ' + id + ' no está en la mano'); return i; };
	const solucion = esc.solucion.slice(opts.seg ? inicio : 0);
	const hasta = opts.hasta === undefined ? solucion.length : opts.hasta;
	for (let k = 0; k < hasta; k++) {
		const a = solucion[k], antes = seg.paso;
		if (a.siguiente) { afirma(T.siguiente(seg), 'no había un globo que pasar con «Siguiente»'); }
		else if (a.demo) { const p = T.pasoActual(seg); afirma(p && p.demo, 'no había una demo'); turno(indiceMano(p.demo.jugar), p.demo.casilla - 1); }
		else if (a.tocar) { eq(T.tocar(seg, a.tocar - 1), 'bien', 'tocar ' + a.tocar); }
		else if (a.abrir) { afirma(T.abrir(seg, a.abrir), 'no había que abrir ' + a.abrir); }
		else if (a.sacrificar) ap({type: 'sacrifice', index: indiceMano(a.sacrificar)});
		else if (a.exhumar) { const i = s.player.graveyard.findIndex(c => c.id === a.exhumar); afirma(i >= 0, 'exhumar: ' + a.exhumar + ' no está en el cementerio'); ap({type: 'exhume', index: i}); }
		else if (a.ofrecer) ap({type: 'auction', player: a.ofrecer.map(indiceMano), opponent: [0, 1, 2].slice(0, esc.ofertaRival || 0)});
		else if (a.jugar) turno(indiceMano(a.jugar), a.casilla - 1);
		else throw new Error('elemento de la solución desconocido ' + JSON.stringify(a));
		if (seg.paso !== antes && pasos[pasos.length - 1] !== antes) pasos.push(antes);   // «Siguiente», tocar y abrir
		rival();
	}
	if (opts.mala) { turno(indiceMano(opts.mala.carta), opts.mala.casilla - 1); rival(); }
	return {s, seg, esc, lec, pasos, eventos, guionUsado};
}

/** Recorre una lección entera (todas sus escenas). */
function jugarLeccion(n) {
	const lec = L[n - 1], out = [];
	for (let e = 0; e < lec.escenas.length; e++) {
		const seg = out.length ? out[out.length - 1].seg : null;
		const r = jugarEscena(n, e, seg && e > 0 ? {} : {});
		out.push(r);
	}
	return out;
}

const ESCENAS = [];
L.forEach((l, i) => { if (!l.real) l.escenas.forEach((e, j) => ESCENAS.push([i + 1, j])); });

for (const [n, e] of ESCENAS) {
	prueba(nombre(n, e) + ' (' + L[n - 1].titulo + '): la solución cumple los pasos en orden, sin fallo, y la escena queda lista', () => {
		const r = jugarEscena(n, e);
		eq(r.pasos, r.esc.pasos.map((p, k) => k), 'pasos cumplidos en orden');
		afirma(r.seg.lista && !r.seg.fallo, 'la escena no quedó lista');
		eq(r.seg.superada, e === L[n - 1].escenas.length - 1, 'superada solo al acabar la última escena');
		eq(r.seg.fallos, 0, 'fallos');
		eq(T.pista(r.seg), '', 'pista sin fallos');
		afirma(r.guionUsado <= (r.esc.guion || []).length, 'el rival jugó fuera del guion');
		afirma(!E.isOver(r.s) || E.winner(r.s) > 0, 'la partida no puede acabar en derrota');
	});
}

// ---------------------------------------------------------------- jugadas erróneas, reintentos y pistas
/** Primera jugada errónea (carta de la mano, casilla vacía) que cuenta como fallo en el paso de jugar, tras `hasta` elementos de la solución; o null. */
function buscarError(n, e, hasta) {
	const base = jugarEscena(n, e, {hasta});
	const mano = base.s.player.hand.map(c => c.id), vacias = [];
	for (let c = 1; c <= 16; c++) if (!base.s.board[c - 1]) vacias.push(c);
	for (const carta of mano) for (const casilla of vacias) {
		try {
			const r = jugarEscena(n, e, {hasta, mala: {carta, casilla}});
			if (r.seg.fallo) return {carta, casilla};
		} catch (x) { /* jugada no válida: no sirve */ }
	}
	return null;
}

// escenas donde no existe una jugada equivocada que cuente como fallo (y por qué)
const SIN_ERROR = {'2.0': 'cualquier colocación vale', '17.0': 'solo queda una casilla y una carta', '19.0': 'cualquier carta vale (todas tienen habilidad)',
	'22.0': 'la subasta no se juega con colocaciones (se prueba aparte)'};
/** Elementos de la solución jugados cuando el paso actual es el primero de jugar sin `libre` (o -1). */
function primerPasoDeJugar(n, e) {
	const total = L[n - 1].escenas[e].solucion.length;
	for (let k = 0; k <= total; k++) {
		const r = jugarEscena(n, e, {hasta: k}), p = T.pasoActual(r.seg);
		if (p && p.espera && !p.demo && !p.libre && T.clase(r.seg) === 'jugar') return k;
	}
	return -1;
}
for (const [n, e] of ESCENAS) {
	if (SIN_ERROR[n + '.' + e]) continue;
	const esc = L[n - 1].escenas[e];
	if (!esc.pasos.some(p => p.espera && !p.espera.tocar && !p.espera.abrir && !p.libre)) continue;   // sin paso de jugar equivocable (solo globos, demo o tocar)
	prueba(nombre(n, e) + ': una jugada equivocada cuenta como fallo y la escena se puede repetir (la pista sale desde el 2.º fallo)', () => {
		const hasta = primerPasoDeJugar(n, e);
		afirma(hasta >= 0, 'no se encontró el paso de jugar');
		const mala = buscarError(n, e, hasta);
		afirma(mala, 'no hay ninguna jugada equivocada que cuente como fallo');
		const r1 = jugarEscena(n, e, {hasta, mala});
		afirma(r1.seg.fallo && r1.seg.fallos === 1, 'primer fallo');
		eq(T.pista(r1.seg), '', 'sin pista en el 1.er fallo');
		afirma(!T.puedeActuar(r1.seg), 'con el fallo pendiente no se puede actuar');
		// reintento: misma escena, mismo seguimiento (la pantalla vuelve a montar la posición y salta los globos del principio)
		const r2 = jugarEscena(n, e, {seg: r1.seg, hasta: hasta - (r1.esc.solucion.slice(0, hasta).filter(a => a.siguiente).length) + 0, mala});
		afirma(r2.seg.fallo && r2.seg.fallos === 2, 'segundo fallo');
		afirma(T.pista(r2.seg).length > 0, 'pista desde el 2.º fallo');
		const r3 = jugarEscena(n, e, {seg: r2.seg});
		afirma(r3.seg.lista && !r3.seg.fallo, 'tras los fallos la escena se puede completar');
		eq(r3.pasos[r3.pasos.length - 1], r3.esc.pasos.length - 1, 'último paso');
	});
}

// ---------------------------------------------------------------- lo que dicen los textos con números
function evs(r, f) { return r.eventos.filter(f); }
const bonoDe = (r, tipo) => evs(r, e => e.type === 'bonus' && e.tipo === tipo && e.jugador === E.PLAYER);

prueba('lecciones 1-5: capturas con 7 contra 4, empate 5 contra 5 y luego 6, y el 8 que no ataca', () => {
	let r = jugarEscena(1, 0); afirma(r.seg.lista, 'lección 1');
	r = jugarEscena(3, 0);
	const caps = evs(r, e => e.type === 'capture' && e.owner === E.PLAYER);
	eq(caps.length, 2, 'dos capturas');
	const A = r.lec.escenas[0].mano[0], carta = porId[A];
	eq([carta.ranks[1], porId[Number(r.lec.escenas[0].tablero[6].slice(1))].ranks[3]], [7, 4], '«tu 7 junto a su 4»');
	r = jugarEscena(4, 0);
	eq(evs(r, e => e.type === 'capture').length, 1, 'el empate no captura: solo la del 6');
	const e4 = L[3].escenas[0], rojo = porId[Number(e4.tablero[6].slice(1))], t5 = porId[e4.mano[0]], s6 = porId[e4.mano[1]];
	eq([t5.ranks[0], rojo.ranks[2]], [5, 5], '5 contra 5'); eq(s6.ranks[3] > rojo.ranks[1] && s6.ranks[3], 6, 'luego el 6');
	r = jugarEscena(5, 0);
	const e5 = L[4].escenas[0]; eq(porId[Number(e5.tablero[6].slice(1))].ranks[1], 8, 'el 8 a la derecha');
	eq(porId[Number(e5.tablero[7].slice(1))].ranks[3], 2, 'el rival te pone un 2');
	eq(evs(r, e => e.type === 'capture' && e.owner === E.PLAYER).length, 1, 'tu carta nueva captura la roja');
});

prueba('lecciones 6-8: línea horizontal y vertical de 3 (3 de vida), diagonal, línea de 4 (4 de vida) y la partida de 6 de vida', () => {
	let rs = jugarLeccion(6);
	eq(rs.map(r => evs(r, e => e.type === 'lines' && e.owner === E.PLAYER).map(e => e.damage)), [[3], [3]]);
	eq(rs.map(r => E.life(r.s, E.OPPONENT)), [17, 17], 'el rival pierde 3');
	rs = jugarLeccion(7);
	eq(rs.map(r => evs(r, e => e.type === 'lines' && e.owner === E.PLAYER).map(e => e.damage)), [[3], [4]]);
	eq(evs(rs[0], e => e.type === 'lines')[0].positions.slice().sort((a, b) => a - b), [1, 6, 11], 'diagonal 2-7-12');
	eq(E.life(rs[1].s, E.OPPONENT), 16, 'la línea de 4 quita 4');
	rs = jugarLeccion(8);
	eq(E.life(rs[0].s, E.OPPONENT) <= 0 && E.winner(rs[0].s), 1, 'el alumno gana');
	eq(evs(rs[0], e => e.type === 'lines' && e.owner === E.PLAYER).map(e => e.damage), [3, 3], 'dos líneas de 3 contra 6 de vida');
	eq(L[7].escenas[0].vidaRival, 6);
	eq(T.pista(rs[0].seg), '');
});

prueba('lecciones 9-11: coste 4 y coste 8 con 8 de maná; carta de coste 7 con 5 de maná; exhumar da el coste y quita 1 de vida', () => {
	const e9 = L[8].escenas[0];
	eq(e9.mana, 8); eq(e9.mano.map(id => E.manaCost(porId[id].ranks)), [4, 8]);
	let r = jugarEscena(9, 0); eq(r.s.player.mana, 4, 'pagar el coste 4');
	const e10 = L[9].escenas[0], grande = e10.mano[0];
	eq(e10.mana, 5); eq(E.manaCost(porId[grande].ranks), 7); afirma(e10.mano.slice(1).every(id => E.manaCost(porId[id].ranks) < 5), 'las otras son baratas');
	r = jugarEscena(10, 0);
	afirma(evs(r, e => e.type === 'sacrifice' && e.from === 'hand').length >= 2, 'hay que sacrificar al menos 2 cartas');
	afirma(r.s.player.mana > 0 && r.s.player.mana < 5, 'queda maná positivo');
	// con un solo sacrificio no alcanza: pagar la carta grande deja el maná en 0
	const un = jugarEscena(10, 0, {hasta: 5});
	afirma(un.s.player.mana + 0 === 5 + E.manaCost(porId[e10.mano[1]].ranks), 'un sacrificio da su coste');
	afirma(un.s.player.mana - 7 <= 0, 'con un solo sacrificio no alcanza');
	const e11 = L[10].escenas[0];
	eq([e11.mana, e11.vida, e11.cementerio.length], [3, 10, 4], '3 de maná, 10 de vida, cuatro cartas en el cementerio');
	r = jugarEscena(11, 0);
	eq(evs(r, e => e.type === 'lifeLoss').map(e => e.amount), [1], 'exhumar quita 1 de vida');
	eq(E.life(r.s, E.PLAYER), 9);
	eq(bonoDe(r, 'EXHUMAR').map(e => e.cantidad), [E.manaCost(porId[L[10].escenas[0].cementerio[0]].ranks)], 'exhumar da el coste de la carta');
	const cementerio = r.lec.escenas[0].cementerio.map(id => E.manaCost(porId[id].ranks)); afirma(cementerio[0] === Math.max.apply(null, cementerio), 'la primera es la más cara');
});

prueba('lección 12: NEXO +1 (esquina), SUPER +1 (2 cartas), PLUS +1 (línea de 4) y los dos a la vez', () => {
	const todas = jugarLeccion(12), rs = todas.slice(1);
	eq(bonoDe(todas[0], 'NEXO').map(e => e.cantidad), [1]);
	eq(bonoDe(rs[0], 'SUPER').map(e => e.cantidad), [1]); eq(evs(rs[0], e => e.type === 'capture' && e.owner === E.PLAYER).length, 2, 'captura 2 cartas');
	eq(bonoDe(rs[1], 'PLUS').map(e => e.cantidad), [1]); eq(evs(rs[1], e => e.type === 'lines')[0].cards.length, 4, 'línea de 4');
	eq([bonoDe(rs[2], 'PLUS').map(e => e.cantidad), bonoDe(rs[2], 'SUPER').map(e => e.cantidad)], [[1], [1]], 'PLUS y SUPER a la vez');
	eq(bonoDe(rs[2], 'NEXO').length + bonoDe(rs[2], 'COMBO').length, 0, 'NEXO solo se enseña en su escena');
});

prueba('lección 13: Fuego en casilla de Fuego (+1) captura, la carta rival pierde 1 en Agua, y PRISMA +1 con tres elementos distintos', () => {
	const rs = jugarLeccion(13), e = L[12].escenas;
	eq(porId[e[0].mano[0]].element, 'FUEGO'); eq(e[0].elementos[6], 'FUEGO');
	const f = porId[e[0].mano[0]], rojo = porId[Number(e[0].tablero[7].slice(1))];
	eq([f.ranks[1], rojo.ranks[3]], [5, 5], 'sin el elemento sería empate'); eq(evs(rs[0], x => x.type === 'capture' && x.owner === E.PLAYER).length, 1);
	const r2 = porId[Number(e[1].tablero[11].slice(1))]; afirma(r2.element !== 'AGUA', 'la carta roja no es de Agua');
	eq(evs(rs[1], x => x.type === 'capture' && x.owner === E.PLAYER).length, 1);
	afirma(porId[e[1].mano[0]].ranks[1] === r2.ranks[3] && e[1].elementos[11] === 'AGUA', 'sin el −1 sería empate');
	const els = [Number(e[2].tablero[5].slice(1)), Number(e[2].tablero[6].slice(1)), e[2].mano[0]].map(id => porId[id].element);
	eq(new Set(els).size, 3, 'tres elementos distintos'); afirma(els.every(x => x !== 'NEUTRAL'), 'todos con elemento');
	const b = bonoDe(rs[2], 'ELEMENTAL'); eq(b.length, 1); eq([b[0].nivel, b[0].cantidad], [1, 1], 'PRISMA +1');
	[1, 2, 3, 4, 13, 14, 15, 16].forEach(c => afirma(!(e[0].elementos[c] || e[1].elementos[c]), 'las esquinas no tienen elemento'));
});

prueba('lecciones 14 y 15: cada bono sale en su ejemplo (demo) y en su reto, con la cantidad que dice el texto', () => {
	const cant = (r, tipo) => bonoDe(r, tipo).map(e => e.cantidad);
	let rs = jugarLeccion(14);
	eq(cant(rs[0], 'TRIADA'), [1], 'TRÍADA con 3 cartas'); eq(cant(rs[1], 'TRIADA'), [1]);
	eq(cant(rs[2], 'VINCULO'), [1], 'VÍNCULO con 1 vecina'); eq(cant(rs[3], 'VINCULO'), [1]);
	eq(cant(rs[4], 'RACHA'), [1], 'RACHA +1 en el 2.º turno seguido'); eq(cant(rs[5], 'RACHA'), [2], 'RACHA +2 en el 3.º');
	eq(cant(rs[6], 'COMBO'), [1], 'COMBO +1 (dos bonos distintos)'); eq(cant(rs[7], 'COMBO'), [1]);
	afirma(cant(rs[6], 'PLUS').length === 1 && cant(rs[6], 'SUPER').length === 1, 'el ejemplo de COMBO junta PLUS y SUPER');
	eq([0, 2, 4, 6].map(k => rs[k].lec.escenas[k].pasos.filter(p => p.demo).length), [1, 1, 1, 1], 'una demo por bono');
	eq([1, 3, 5, 7].map(k => rs[k].lec.escenas[k].pasos.filter(p => p.demo).length), [0, 0, 0, 0], 'los retos los hace el alumno');
	rs = jugarLeccion(15);
	eq(cant(rs[0], 'ASEDIO'), [2], 'ASEDIO +2'); eq(cant(rs[1], 'ASEDIO'), [2]);
	eq(cant(rs[2], 'HUMILLACION'), [2], 'HUMILLACIÓN +2'); eq(cant(rs[3], 'HUMILLACION'), [2]);
	eq(cant(rs[4], 'DOMINIO'), [1], 'DOMINIO +1'); eq(cant(rs[5], 'DOMINIO'), [1]);
	eq(cant(rs[6], 'UMBRAL'), [1], 'UMBRAL +1'); eq(cant(rs[7], 'UMBRAL'), [1]);
	[0, 2, 4].forEach(k => eq(rs[k].esc.pasos.filter(p => p.demo).length, 1, 'demo ' + k));
	afirma(rs[6].esc.cementerio.length >= 7 && rs[7].esc.cementerio.length >= 7, 'UMBRAL: 7 cartas o más en el cementerio');
	eq(porId[Number(L[14].escenas[2].tablero[7].slice(1))].ranks[3], 1, 'HUMILLACIÓN: la roja tiene un 1');
	eq(porId[L[14].escenas[2].mano[0]].ranks[1], 1, 'HUMILLACIÓN: capturas con un 1');
	eq(porId[Number(L[14].escenas[4].tablero[7].slice(1))].ranks[3], 10, 'DOMINIO: su lado X');
});

prueba('lección 16: RESILIENCIA con 5 de vida (×2), ULTRA con 3 bonos (×2) y las dos a la vez (×3)', () => {
	const rs = jugarLeccion(16), mult = r => evs(r, e => e.type === 'multiplicador' && e.jugador === E.PLAYER);
	eq(L[15].escenas.map(e => e.vida), [5, undefined, 5]);
	eq(mult(rs[0]).map(e => [e.tipos, e.multiplicador]), [[['RESILIENCIA'], 2]]);
	eq(mult(rs[1]).map(e => [e.tipos, e.multiplicador]), [[['ULTRA'], 2]]);
	eq(mult(rs[2]).map(e => e.multiplicador), [3]); eq(mult(rs[2])[0].tipos.slice().sort(), ['RESILIENCIA', 'ULTRA']);
	eq(mult(rs[2])[0].total, mult(rs[2])[0].base * 3, 'los bonos multiplicados por 3');
	eq(['PLUS', 'SUPER', 'TRIADA'].map(k => bonoDe(rs[2], k).length), [1, 1, 1], '3 bonos distintos en la misma jugada');
});

prueba('lección 17: tablero lleno sin líneas con 15 cartas; 12 y 8 de vida; al llenarse los dos pierden 8 y gana el alumno', () => {
	const e = L[16].escenas[0];
	eq(Object.keys(e.tablero).length, 15); eq([e.vida, e.vidaRival], [12, 8]);
	const r = jugarEscena(17, 0);
	const fb = evs(r, x => x.type === 'fullBoard')[0];
	afirma(fb, 'no hubo tablero lleno'); eq([fb.playerCards, fb.opponentCards], [8, 8], '8 y 8');
	eq(evs(r, x => x.type === 'lines').length, 0, 'sin líneas');
	eq([E.life(r.s, E.PLAYER), E.life(r.s, E.OPPONENT)], [4, 0], 'los dos pierden 8');
	eq([E.isOver(r.s), E.winner(r.s)], [true, 1]); afirma(r.seg.superada, 'superada');
});

prueba('lección 18: el orden de lectura desde la esquina sorteada (no es la de arriba a la izquierda) es el que hay que tocar', () => {
	const e = L[17].escenas[0], s = crear(L[17], e);
	afirma(e.esquina > 0 && e.esquina <= 3, 'esquina distinta de la superior izquierda');
	eq(s.esquina, e.esquina);
	const celdas = Object.keys(e.tablero).filter(k => e.tablero[k].charAt(0) === 'A').map(k => Number(k) - 1);
	const orden = E.ordenLectura(s).filter(p => celdas.indexOf(p) >= 0).map(p => p + 1);
	eq(e.pasos[3].espera.tocar, orden, 'orden real de lectura');
	eq(e.solucion.filter(a => a.tocar).map(a => a.tocar), orden);
	afirma(orden.join() !== celdas.map(c => c + 1).join(), 'el orden no es el de izquierda a derecha');
	const r = jugarEscena(18, 0); afirma(r.seg.superada);
	// un orden equivocado cuenta como fallo de tocar y se reinicia
	const lec = L[17], seg = T.crearSeguimiento(lec, 18);
	for (let k = 0; k < 3; k++) T.siguiente(seg);
	eq(T.tocar(seg, orden[1] - 1), 'mal'); eq(seg.fallos, 1); eq(T.tocar(seg, orden[0] - 1), 'bien'); eq(T.tocar(seg, orden[0] - 1), 'mal'); eq(seg.fallos, 2); afirma(T.pista(seg).length > 0, 'pista tras 2 fallos');
	eq(T.tocar(seg, 0), 'mal');
	['bien', 'bien', 'bien'].forEach((x, k) => eq(T.tocar(seg, orden[k] - 1), x));
	afirma(seg.lista, 'tocar las 3 en orden termina la escena');
});

prueba('lección 19: cartas 3232, 1433 y 4112 con habilidad, la escena acaba al abrir el historial después de colocar', () => {
	const e = L[18].escenas[0];
	eq(e.mano, [3232, 1433, 4112]); e.mano.forEach(id => afirma(porId[id].hability && porId[id].hability.length > 0, 'la carta ' + id + ' tiene habilidad'));
	eq(e.pasos[e.pasos.length - 1].espera, {abrir: 'historial'});
	const r = jugarEscena(19, 0); afirma(r.seg.superada && r.seg.lista);
	// sin colocar no se puede abrir el historial
	const seg = T.crearSeguimiento(L[18], 19); for (let k = 0; k < 5; k++) T.siguiente(seg);
	eq(T.abrir(seg, 'historial'), false, 'no se abre antes de colocar');
});

prueba('lecciones 20 y 21: ganan por Nexos (3 esquinas azules y la roja capturada) y por Tríada (la diagonal enciende el tercer símbolo)', () => {
	let r = jugarEscena(20, 0);
	const v = evs(r, e => e.type === 'victoria')[0]; eq([v.jugador, v.motivo], [E.PLAYER, 'nexos']); eq(r.s.loseReason, 'nexos');
	eq(E.nexosDe(crear(L[19], L[19].escenas[0]).board, E.PLAYER, G), 3, 'tres esquinas azules al empezar');
	r = jugarEscena(21, 0);
	const v2 = evs(r, e => e.type === 'victoria')[0]; eq([v2.jugador, v2.motivo], [E.PLAYER, 'triada']); eq(r.s.loseReason, 'triada');
	eq(crear(L[20], L[20].escenas[0]).player.triada, {horizontal: true, vertical: true, diagonal: false}, 'horizontal y vertical ya encendidos');
	eq(evs(r, e => e.type === 'triadaMarcador' && e.enciende).map(e => e.direccion), ['diagonal']);
});

prueba('lección 22: ganar la subasta con 2 cartas (o más), perderla cuenta como fallo; ¡VENTAJA! dobla el maná de la primera línea; la primera carta protege sus 4 lados', () => {
	const e = L[21].escenas[0], mano = e.mano;
	eq(e.ofertaRival, 1); eq(mano.length, 7, 'con 7 cartas se pueden ofrecer hasta 6 (AUCTION_MAX_CARDS)'); eq(E.auctionMaxCards(G, mano.length), 6);
	const r = jugarEscena(22, 0);
	const au = evs(r, x => x.type === 'auction')[0];
	eq([au.winner, au.cost, au.bids.player, au.bids.opponent, au.mode], [E.PLAYER, 2, 2, 1, 'cartas']);
	afirma(r.s.first === E.PLAYER, 'empieza el alumno');
	const suma = id => porId[id].ranks.reduce((x, y) => x + y, 0); afirma(mano.slice(0, 2).every(id => porId[id].ranks.every(v => v <= 5) && suma(id) * 2 <= Math.min(...mano.slice(2).map(suma))), 'las 2 ofrecidas son claramente flojas');
	// ofrecer más de 2 también gana y vale
	const vale = jugarEscena(22, 0, {hasta: 3});
	vale.s.player.hand.length; // (mano intacta antes de ofrecer)
	{
		const s = crear(L[21], e), seg = T.crearSeguimiento(L[21], 22); for (let k = 0; k < 3; k++) T.siguiente(seg);
		const ev = E.apply(s, {type: 'auction', player: [0, 1, 2, 3], opponent: [0]}).events; T.observar(seg, ev, s);
		afirma(seg.lista && !seg.fallo, 'ofrecer 4 cartas y ganar también vale');
	}
	// perder la subasta (ofrecer 1 = empate que gana el rival, o 0) es un fallo
	for (const oferta of [[0], [], [0, 1].slice(0, 1)]) {
		const s = crear(L[21], e), seg = T.crearSeguimiento(L[21], 22); for (let k = 0; k < 3; k++) T.siguiente(seg);
		const ev = E.apply(s, {type: 'auction', player: oferta, opponent: [0]}).events;
		eq(ev.filter(x => x.type === 'auction')[0].winner, E.OPPONENT, 'el rival gana');
		T.observar(seg, ev, s); afirma(seg.fallo, 'perder la subasta es un fallo con oferta ' + JSON.stringify(oferta));
	}
	const rs = jugarLeccion(22);
	const mv = evs(rs[1], x => x.type === 'multiplicador');
	eq([mv.length, mv[0].tipos.join(), mv[0].base, mv[0].total], [1, 'VENTAJA', 1, 2], 'línea de 4: ¡PLUS! +1 por 2'); eq(evs(rs[1], x => x.type === 'lines')[0].damage, 4, 'sin daño de más');
	eq(evs(rs[1], x => x.type === 'primerGolpe').length, 0, 'ya no hay ¡PRIMER GOLPE!');
	const ret = evs(rs[2], x => x.type === 'retorno'), pagadas = L[21].escenas[2].retorno;
	eq(ret.length, 1); eq(ret[0].cartas.map(c => c.id), pagadas, 'línea de 4: vuelven las 2, en orden');
	eq(L[21].escenas[0].solucion[3].ofrecer, pagadas, 'son las mismas que se ofrecieron en la subasta');
	eq([rs[2].s.player.exile.length, pagadas.every(id => rs[2].s.player.hand.some(c => c.id === id))], [0, true], 'del Destierro a la mano');
	const s = rs[3].s;
	eq(rs[3].s.turn, E.OPPONENT);
	const restr = E.placementRestriction(s);
	afirma(restr, 'hay una restricción de colocación para el rival');
	eq(restr.forbidden.slice().sort((a, b) => a - b), [1, 4, 6, 9], 'las 4 casillas de los lados de la primera carta (2, 5, 7 y 10)');
});

prueba('lección 23: el examen es una partida real (sin escenas montadas); ganarla es la meta y perderla es un fallo', () => {
	const lec = L[22], seg = T.crearSeguimiento(lec, 23);
	T.siguiente(seg); T.siguiente(seg);
	eq(T.clase(seg), 'jugar');
	// perder acaba en fallo aunque el paso sea libre
	T.observar(seg, [{type: 'gameOver', winner: -1, loser: true, reason: 'life'}], null);
	afirma(seg.fallo, 'perder el examen es un fallo');
	T.empezarEscena(seg, 0, true);
	eq(seg.paso, 2, 'el reintento va directo al paso de jugar');
	T.observar(seg, [{type: 'gameOver', winner: 1}], null);
	afirma(seg.superada, 'ganar supera el examen');
});

// ---------------------------------------------------------------- la lógica
prueba('lógica: pasos que avanzan con «Siguiente», `libre` evita el fallo, `demo` avanza con el turno y la lección se supera al acabar la última escena', () => {
	const lec = {escenas: [
		{pasos: [{texto: 'a'}, {texto: 'b', espera: {evento: 'place', dueno: 'jugador', minimo: 2}, libre: true}, {texto: 'c', demo: {jugar: 1, casilla: 1}}]},
		{pasos: [{texto: 'd', espera: {evento: 'capture', dueno: 'jugador'}}]}], meta: 'x'};
	const seg = T.crearSeguimiento(lec, 0), colocar = [{type: 'place', owner: E.PLAYER}], turno = [{type: 'turn', owner: E.OPPONENT}];
	eq(T.clase(seg), 'info'); afirma(T.congelado(seg)); afirma(T.siguiente(seg)); eq(T.clase(seg), 'jugar'); afirma(T.puedeActuar(seg));
	T.observar(seg, colocar, null); T.observar(seg, turno, null); afirma(!seg.fallo, 'libre: sin fallo con la primera colocación');
	T.observar(seg, colocar, null); eq(T.clase(seg), 'demo');
	T.observar(seg, turno, null); afirma(seg.lista && !seg.superada, 'la escena 1 acaba pero la lección no');
	T.empezarEscena(seg, 1); eq(seg.paso, 0);
	T.observar(seg, colocar, null); T.observar(seg, turno, null); afirma(seg.fallo && seg.fallos === 1, 'colocar sin capturar es un fallo');
	afirma(T.congelado(seg) && !T.puedeActuar(seg));
	T.empezarEscena(seg, 1, true); afirma(!seg.fallo);
	T.observar(seg, [{type: 'capture', owner: E.PLAYER}], null); afirma(seg.lista && seg.superada, 'ganó la última escena');
	// `campoMin` y `mismaJugada`
	const c = T.crearTracker({evento: 'auction', campoMin: {cost: 2}});
	afirma(!T.alimentar(c, [{type: 'auction', cost: 1, winner: true}], null)); afirma(T.alimentar(c, [{type: 'auction', cost: 3, winner: true}], null));
	const m = T.crearTracker({mismaJugada: [{evento: 'bonus', tipo: 'A'}, {evento: 'bonus', tipo: 'B'}]});
	T.alimentar(m, [{type: 'place'}, {type: 'bonus', tipo: 'A'}], null); afirma(!T.alimentar(m, [{type: 'place'}, {type: 'bonus', tipo: 'B'}], null), 'en dos colocaciones distintas no vale');
	afirma(T.alimentar(m, [{type: 'place'}, {type: 'bonus', tipo: 'A'}, {type: 'bonus', tipo: 'B'}], null), 'en la misma colocación sí');
});

console.log('aprender: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
