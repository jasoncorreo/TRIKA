// APRENDE TRIKA, parte de pantalla (js/juego/tutorial.js, js/interfaz/trika.js, js/interfaz/consejos.js y su enganche en main.js / titulo.js): globo de Trika,
// progreso guardado, lista del panel «Aprender», escenas (info, tocar, jugar con fallo y pista, demo, subasta, lección real), resaltado y Consejos de Trika.
// Usa lecciones propias de prueba (no depende de js/datos/tutorial.js) y, si las 22 reales ya existen, además arranca cada una y dibuja 40 fotogramas.
// Uso: node test/prueba_tutorial_ui.js   (solo imprime el resumen y los fallos)
'use strict';
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }

const t = cargar(), G = t.global('Game'), E = t.global('Engine'), game = t.game;
const evalJuego = c => t.ev(c);

// DOM falso con elementos persistentes (el del entorno crea uno nuevo en cada llamada)
const els = {};
function el(id) {
	if (els[id]) return els[id];
	const e = els[id] = {id: id, style: {}, hidden: true, innerHTML: '', className: '', textContent: '', value: '', clases: {}, alturas: 0, desplazado: 0, nBotones: 0,
		classList: {add: c => { e.clases[c] = true; }, remove: c => { delete e.clases[c]; }, toggle: () => {}, contains: c => !!e.clases[c]},
		addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({left: 0, top: 0, width: 0, height: 0}),
		setAttribute() {}, getAttribute: () => null, contains: () => false, scrollIntoView() { e.desplazado++; }};
	return e;
}
t.sb.document.getElementById = el;

const almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const guia = () => el('tutorial-guia').innerHTML;
const T = G.Tutorial;
const tx = k => T.esc(T.txt(k));   // texto común tal como sale en el HTML

/** Avanza hasta cumplir la condición (máx. n fotogramas): update y draw, como el bucle. @return {number} fotogramas usados o -1 si no se cumplió */
function frames(n, cond) {
	for (let i = 0; i < n; i++) { game.update(); if (i % 4 === 0) game.draw(); if (cond && cond()) return i; }
	return cond ? -1 : n;
}
const estado = () => game.getState();

// ---------------------------------------------------------------- lecciones de prueba (ids de cartas del catálogo; id 9 = [1,1,1,9], id 1 = [1,1,1,1]; R2414 = [3,5,2,4])
const L1 = {bloque: 1, titulo: 'Prueba uno', insignia: 'Insignia uno', meta: 'Meta uno', pista: 'Pista uno', logro: 'Logro uno', escenas: [{
	mano: [9, 1, 2], tablero: {6: 'R2414'},
	pasos: [{texto: 'Hola alumno', resaltar: {zona: 'mano'}}, {texto: 'Toca la roja', resaltar: {casilla: 6}, espera: {tocar: [6]}}]}]};
const L2 = {bloque: 1, titulo: 'Prueba dos', insignia: 'Insignia dos', meta: 'Meta dos', pista: 'Usa la carta con el 9', logro: 'Logro dos', escenas: [{
	mano: [9, 1], tablero: {6: 'R2414'},
	pasos: [{texto: 'Captura la roja', resaltar: {cartas: [9], casilla: 7}, espera: {evento: 'capture', dueno: 'jugador'}}]}]};
const L3 = {bloque: 1, titulo: 'Prueba tres', insignia: 'Insignia tres', meta: 'Meta tres', pista: 'Pista tres', logro: 'Logro tres', escenas: [
	{mano: [9], tablero: {6: 'R2414'}, pasos: [{texto: 'Mira cómo lo hago', demo: {jugar: 9, casilla: 7}}]},
	{mano: [9, 1], tablero: {10: 'R2414'}, pasos: [{texto: 'Ahora tú', resaltar: {cartas: [9], casilla: 11}, espera: {evento: 'capture', dueno: 'jugador'}}]}]};
const L4 = {bloque: 2, titulo: 'Prueba cuatro', insignia: 'Insignia cuatro', meta: 'Meta cuatro', pista: 'Pista cuatro', logro: 'Logro cuatro', escenas: [{
	subasta: true, mano: [1, 2, 3, 4, 5, 6, 7], ofertaRival: 1,
	pasos: [{texto: 'Antes de jugar'}, {texto: 'Ofrece 2 cartas', espera: {evento: 'auction', dueno: 'jugador'}}]}]};
const L5 = {bloque: 3, titulo: 'Examen de prueba', insignia: 'Maestría', meta: 'Gana la partida', pista: '', logro: 'Lo lograste', real: true, escenas: [{pasos: [{texto: 'Intro real'}]}]};
const ZONAS = ['mano', 'tablero', 'vida', 'mana', 'sacrificios', 'cementerio', 'triada', 'esquina'];
const L6 = {bloque: 3, titulo: 'Zonas', insignia: 'Zonas', meta: 'Meta zonas', pista: '', logro: 'Logro zonas', escenas: [{
	mano: [9, 1, 2], tablero: {6: 'R2414', 7: 'A3334'}, esquina: 2, reglas: {VICTORIA_TRIADA: true},
	pasos: ZONAS.map(z => ({texto: 'Zona ' + z, resaltar: {zona: z}})).concat([{texto: 'Cartas y casillas', resaltar: {cartas: [9, 1], casillas: [6, 7]}}])}]};

const reales = G.LECCIONES, rellenoReal = G.LECCIONES_RELLENO;
t.global('Game.LECCIONES = ' + JSON.stringify([L1, L2, L3, L4, L5, L6]) + '; Game.LECCIONES_RELLENO = [1112, 1113, 1122, 1123, 1132, 1133, 1212, 1213, 1222, 1312, 1313, 1322]');

function limpio() { for (const k in almacen) delete almacen[k]; T.cerrar(); G.Auction.close(); }

prueba('Trika: tres expresiones distintas, SVG propio con ids únicos; sello por bloque', () => {
	const s = ['habla', 'celebra', 'duda'].map(g => G.Trika.svg(g));
	for (const x of s) cierto(x.indexOf('<svg') === 0 && x.indexOf('</svg>') > 0 && x.indexOf(G.GUIDE_NAME + ', la lechuza') > 0, 'svg mal formado');
	cierto(new Set(s).size === 3, 'las expresiones deben ser distintas');
	cierto(/trika-duda/.test(s[2]) && /trika-celebra/.test(s[1]) && /trika-habla/.test(s[0]) && G.Trika.svg('nada').indexOf('trika-habla') > 0, 'clase por gesto, habla por defecto');
	const a = G.Trika.svg('habla'), b = G.Trika.svg('habla'), ida = /id="(tk\d+)c"/.exec(a)[1], idb = /id="(tk\d+)c"/.exec(b)[1];
	cierto(ida !== idb, 'cada figura usa degradados con ids propios');
	// Ulu pintada: cada gesto tiene su imagen en los dos colores, y «habla» lleva encima el pico abierto y el parpadeo
	for (const mano of ['abierta', 'cerrada']) for (const g of ['habla', 'celebra', 'duda']) {
		const fig = G.Trika.svg(g, mano), rutas = [...fig.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
		eq(rutas.length, g === 'habla' ? 3 : 1, 'imágenes de ' + g); cierto(rutas.every(r => require('fs').existsSync(require('path').join(__dirname, '..', r)) && r.indexOf(mano === 'cerrada' ? 'violeta' : 'azul') > 0), rutas.join());
	}
	for (let i = 1; i <= 5; i++) cierto(/sello-/.test(G.Trika.sello(i)), 'sello ' + i);
	cierto(G.Trika.sello(1) !== G.Trika.sello(4), 'el color del sello cambia con el bloque');
});

prueba('progreso: clave trika.aprende validada, la vieja se ignora, hechas / saltadas / primera sin hacer / bloque completo', () => {
	limpio();
	almacen['trika.tutorial'] = '[1,2,3]';
	eq(T.progreso(), {hechas: [], saltadas: []}, 'la clave antigua no cuenta');
	almacen['trika.aprende'] = 'basura{';
	eq(T.progreso(), {hechas: [], saltadas: []}, 'JSON dañado');
	almacen['trika.aprende'] = JSON.stringify({hechas: [2, 2, 'x', -1, 1.5, 200, 1], saltadas: [2, 3, null]});
	eq(T.progreso(), {hechas: [1, 2], saltadas: [3]}, 'solo enteros 1-99, sin repetidos, y una hecha no es saltada');
	// progreso de antes de quitar la lección 19 (habilidades): las siguientes bajan un número, una sola vez
	almacen['trika.aprende'] = JSON.stringify({hechas: [1, 18, 19, 20, 23], saltadas: [21]});
	eq(T.progreso(), {hechas: [1, 18, 19, 22], saltadas: [20]}, 'renumeradas');
	T.guardarProgreso(T.progreso()); eq(T.progreso(), {hechas: [1, 18, 19, 22], saltadas: [20]}, 'solo una vez');
	limpio();
	eq(T.primeraSinHacer(), 1);
	T.marcarHecha(1); T.marcarSaltada(2); T.marcarSaltada(1);
	eq(JSON.parse(almacen['trika.aprende']), {v: 2, hechas: [1], saltadas: [2]});
	eq([T.estado(1), T.estado(2), T.estado(3)], ['hecha', 'saltada', '']);
	eq(T.primeraSinHacer(), 3, 'salta las hechas y las saltadas');
	cierto(!T.bloqueCompleto(1), 'el bloque 1 aún no está completo (faltan 2 y 3)');
	T.marcarHecha(2); T.marcarHecha(3);
	cierto(T.bloqueCompleto(1) && !T.bloqueCompleto(2), 'bloque 1 completo, el 2 no');
	T.marcarSaltada(4); T.marcarSaltada(5); T.marcarSaltada(6);
	eq(T.primeraSinHacer(), 4, 'si solo quedan saltadas, la primera sin hacer');
});

prueba('panel Aprender: lista generada por bloques con ✓ y «saltada», progreso «n de N» y la primera sin hacer seleccionada', () => {
	limpio();
	T.marcarHecha(1); T.marcarSaltada(2);
	const p = el('titulo-aprender'), botones = [];
	for (let i = 0; i < 7; i++) botones.push({className: '', getAttribute: () => null, scrollIntoView() { botones.desp = (botones.desp || 0) + 1; }});
	p.querySelectorAll = () => botones;
	const idx = T.actualizarMarcas(), h = el('aprender-lista').innerHTML;
	eq(idx, 2, 'la primera sin hacer ni saltar es la 3 (índice 2)');
	eq((h.match(/data-leccion="/g) || []).length, 6, 'un botón por lección');
	eq((h.match(/class="ap-bloque"/g) || []).length, 3, 'un título por bloque');
	cierto(/class="hecha"><span>1\. Prueba uno<\/span><em>✓<\/em>/.test(h) && /class="saltada"><span>2\. Prueba dos<\/span><em>saltada<\/em>/.test(h), '✓ y saltada');
	cierto(/<span>3\. Prueba tres<\/span><em><\/em>/.test(h), 'sin marca en las pendientes');
	eq(el('aprender-progreso').textContent, '1 de 6 lecciones');
	G.Titulo.irA('aprender');
	eq(G.Titulo.indice, 2, 'empieza seleccionada la primera sin hacer');
	cierto(botones.desp >= 1, 'la lista se desplaza hasta la seleccionada');
	G.Titulo.irA('principal');
});

prueba('lección con info y tocar: un globo cada vez, meta visible, progreso, Siguiente, clic malo y bueno, logro con insignia', () => {
	limpio();
	cierto(T.iniciar(1) === true && G.modo === 'tutorial', 'iniciar');
	let h = guia();
	cierto(/Hola alumno/.test(h) && !/Toca la roja/.test(h), 'solo el globo del paso actual');
	cierto(/Meta:<\/b> Meta uno/.test(h) && /Prueba uno/.test(h), 'meta y título visibles');
	cierto(/Escena|tg-puntos/.test(h) && /aria-label="Paso 1 de 2"/.test(h), 'indicador de progreso');
	for (const b of ['siguiente', 'reintentar', 'saltar', 'salir']) cierto(h.indexOf('data-tg="' + b + '"') > 0, 'botón ' + b);
	cierto(!el('tutorial-guia').hidden && /trika-habla/.test(h), 'globo visible y Trika habla');
	cierto(!evalJuego('canAct()'), 'en un globo informativo nadie actúa');
	const hist = estado().history.length;
	frames(120);
	eq(estado().history.length, hist, 'el rival espera mientras hay un globo por leer');
	cierto(T.accion('siguiente') === true, 'Siguiente');
	h = guia();
	cierto(/Toca la roja/.test(h) && !/Hola alumno/.test(h) && h.indexOf('data-tg="siguiente"') < 0, 'paso de tocar: sin botón Siguiente');
	const clic = pos => { t.global('jaws.mouse_x = Game.cellX(' + pos + '); jaws.mouse_y = Game.cellY(' + pos + ')'); evalJuego('mousePressed({target: jaws.canvas, buttons: 1})'); };
	clic(0);   // casilla equivocada
	h = guia();
	cierto(h.indexOf(tx('fallo1')) > 0 && /trika-duda/.test(h), 'el clic malo da el aviso con Trika dudando');
	clic(5);   // la roja
	frames(10);
	cierto(T.seg.lista && T.seg.superada, 'la escena (y la lección) terminó');
	cierto(frames(200, () => T.vista === 'logro') >= 0, 'tras ~700 ms sale el panel de logro');
	h = guia();
	cierto(/Logro uno/.test(h) && /Insignia uno/.test(h) && /class="sello sello-1"/.test(h) && /trika-celebra/.test(h) && /data-tg="sigleccion"/.test(h) && /data-tg="salir"/.test(h), 'logro, insignia, celebra y botones');
	eq(T.progreso().hechas, [1], 'queda guardada');
	cierto(!T.bloqueNuevo, 'el bloque 1 aún no está completo');
});

prueba('lección de jugar: fallo tras la animación, Reintentar siempre visible, 2.º fallo con pista, acierto y bloque completo', () => {
	limpio();
	T.marcarHecha(1); T.marcarHecha(3);
	T.iniciar(2);
	cierto(/Captura la roja/.test(guia()) && guia().indexOf('data-tg="reintentar"') > 0, 'Reintentar visible desde el principio');
	cierto(evalJuego('canAct()'), 'en un paso de jugar el alumno puede actuar');
	cierto(T.resaltado().flecha && T.resaltado().cartas[0] === 9 && T.resaltado().casillas[0] === 6, 'resaltado: carta, casilla y flecha');
	evalJuego('selectedCard = 1; playCard(1, 6)');   // la carta de 1 en 1 no captura: fallo
	frames(3);
	eq(T.vista, 'paso', 'durante la animación sigue el globo normal');
	cierto(frames(600, () => T.vista === 'fallo') >= 0, 'al acabar la animación sale el globo del fallo');
	let h = guia();
	cierto(h.indexOf(tx('fallo1')) > 0 && /trika-duda/.test(h) && !/class="tg-pista"/.test(h) && /class="oro" *>Reintentar|data-tg="reintentar" class="oro"/.test(h), 'fallo 1: texto, duda, sin pista y Reintentar destacado');
	const hist = estado().history.length;
	frames(150);
	eq(estado().history.length, hist, 'tras el fallo el rival no juega');
	T.accion('reintentar');
	eq(T.vista, 'paso'); eq(estado().turn, true, 'la escena se monta de nuevo: juega el azul'); eq(estado().player.hand.length, 2);
	evalJuego('selectedCard = 1; playCard(1, 6)');
	cierto(frames(600, () => T.vista === 'fallo') >= 0, 'segundo fallo');
	h = guia();
	cierto(h.indexOf(tx('fallo2')) > 0 && /Pista:<\/b> Usa la carta con el 9/.test(h), 'fallo 2: texto y pista de la lección');
	T.accion('reintentar');
	evalJuego('selectedCard = 0; playCard(0, 6)');   // el 9 captura
	cierto(frames(600, () => T.vista === 'logro') >= 0, 'acierto: lección superada');
	cierto(T.bloqueNuevo && guia().indexOf(tx('bloqueCompleto')) > 0, 'al completar el bloque 1 sale «bloqueCompleto»');
	eq(T.progreso().hechas, [1, 2, 3]);
});

prueba('dos escenas con demo: Trika juega sola, la escena siguiente se monta sin repartir y la lección termina', () => {
	limpio();
	T.iniciar(3);
	cierto(/Mira cómo lo hago/.test(guia()) && /Escena 1 de 2/.test(guia()), 'escena 1 de 2');
	cierto(T.demo() && T.demo().jugar === 9, 'paso demo');
	cierto(!evalJuego('canAct()'), 'en la demo el alumno no juega');
	eq(estado().history.filter(a => a.type === 'play').length, 0, 'aún no se ha jugado');
	cierto(frames(800, () => T.seg.e === 1) >= 0, 'tras la demo, la escena 2');
	cierto(evalJuego('init'), 'sin repetir el reparto animado');
	cierto(/Ahora tú/.test(guia()) && /Escena 2 de 2/.test(guia()), 'globo de la escena 2');
	eq(estado().board[9] !== undefined, true, 'tablero de la escena 2'); eq(estado().board[5], undefined, 'la posición de la escena 1 ya no está');
	cierto(evalJuego('canAct()'), 'ahora juega el alumno');
	evalJuego('selectedCard = 0; playCard(0, 10)');
	cierto(frames(600, () => T.vista === 'logro') >= 0, 'lección superada');
	cierto(/Logro tres/.test(guia()), 'logro');
});

prueba('escena de subasta: el globo se lee antes de abrirla, el rival ofrece lo que dice la escena y ganarla es un paso', () => {
	limpio();
	T.iniciar(4);
	eq(estado().phase, 'auction', 'la escena empieza por la subasta');
	frames(40);
	cierto(!G.Auction.isBusy(), 'con un globo informativo la subasta no se abre');
	cierto(/Antes de jugar/.test(guia()), 'globo informativo');
	T.accion('siguiente');
	cierto(frames(20, () => G.Auction.isBusy()) >= 0, 'tras leerlo, se abre la subasta');
	eq(G.Auction.mode, 'cartas');
	cierto(/Ofrece 2 cartas/.test(guia()), 'globo del paso de subasta');
	G.Auction.sel = [0, 1];
	G.Auction.submit();
	eq(G.Auction.result.bids.opponent, 1, 'el rival ofrece las cartas que fija la escena');
	eq(G.Auction.result.winner, true, 'gana el alumno con 2 contra 1');
	cierto(frames(2500, () => T.vista === 'logro') >= 0, 'espera a que acabe la animación y la lección se supera');
	cierto(!G.Auction.isBusy(), 'sin subasta abierta');
});

prueba('lección real: introducción con Siguiente, partida normal contra Novato, derrota con Reintentar y victoria con logro; sin «clic para reiniciar»', () => {
	limpio();
	const resolverSubasta = () => {
		cierto(frames(800, () => G.Auction.isBusy()) >= 0, 'la subasta se abre');
		G.Auction.autoBid();
		cierto(frames(3000, () => !G.Auction.isBusy() && estado().phase !== 'auction') >= 0, 'la subasta termina');
	};
	T.iniciar(5);
	cierto(T.esReal() && G.settings.AI_OPPONENT === 'NOVATO' && G.ELEMENTAL, 'lección real contra Novato, con todas las reglas');
	eq(estado().player.hand.concat(estado().player.deck).map(c => c.id).sort((a, b) => a - b), G.Mazos.mazoInicial().sort((a, b) => a - b), 'el examen se juega con el mazo inicial');
	cierto(/Intro real/.test(guia()) && !evalJuego('canAct()'), 'intro');
	eq(estado().phase, 'auction', 'con subasta, como una partida normal');
	frames(60);
	cierto(!G.Auction.isBusy(), 'la subasta espera a que se lea la introducción');
	T.accion('siguiente');
	cierto(/tg-compacto/.test(el('tutorial-guia').className) && /Meta:<\/b> Gana la partida/.test(guia()), 'globo compacto con la meta');
	cierto(T.puedeActuar() && !T.congelado(), 'ya se juega');
	resolverSubasta();
	T.alEventos([{type: 'gameOver', winner: -1}], estado());
	cierto(frames(900, () => T.vista === 'fallo') >= 0, 'derrota: globo de fallo');
	cierto(guia().indexOf(tx('examenPerdido')) > 0 && /trika-duda/.test(guia()), 'texto de examen perdido');
	const antes = estado();
	evalJuego('reiniciarOSalir()');
	cierto(estado() === antes, 'el clic de fin de partida no reinicia en Aprende');
	T.accion('reintentar');
	cierto(estado() !== antes && estado().phase === 'auction', 'partida nueva');
	eq(T.vista, 'paso'); cierto(T.seg.paso === T.seg.intro.length && !T.seg.fallo, 'sin repetir la introducción');
	resolverSubasta();
	T.alEventos([{type: 'gameOver', winner: 1}], estado());
	cierto(frames(900, () => T.vista === 'logro') >= 0 && /Lo lograste/.test(guia()), 'victoria: logro');
	cierto(T.estado(5) === 'hecha', 'guardada');
});

prueba('Saltar marca la lección y pasa a la siguiente con «alSaltar»; Repetir una hecha avisa; Salir vuelve al panel Aprender', () => {
	limpio();
	T.iniciar(1);
	T.accion('saltar');
	eq(T.actual, 2, 'va a la lección 2'); eq(T.estado(1), 'saltada');
	cierto(guia().indexOf(tx('alSaltar')) > 0, 'texto de saltar');
	T.accion('salir');
	eq(G.enMenu, true); eq(T.actual, 0); eq(G.Titulo.panel, 'aprender'); cierto(el('tutorial-guia').hidden, 'globo oculto');
	T.marcarHecha(1);
	T.iniciar(1);
	cierto(guia().indexOf(tx('repetir')) > 0, 'una lección hecha avisa «otra vuelta»');
	eq(T.progreso().saltadas, [], 'hecha ya no es saltada');
	T.accion('salir');
});

prueba('resaltado: cada zona da huecos dentro de la pantalla en horizontal y vertical; casillas y cartas; REDUCED_FX sin animación', () => {
	limpio();
	const W0 = t.global('window.innerWidth'), H0 = t.global('window.innerHeight');
	try {
		for (const [w, h, vert] of [[1600, 900, false], [390, 700, true], [768, 1024, true]]) {
			t.global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
			eq(t.global('Game.vertical'), vert, w + 'x' + h);
			T.iniciar(6);
			for (let i = 0; i < ZONAS.length + 1; i++) {
				const r = T.resaltado();
				cierto(r && r.atenuar, w + 'x' + h + ' paso ' + i + ': resaltado informativo');
				if (i < ZONAS.length) {
					eq(r.zonas, [ZONAS[i]]);
					{
						const hu = JSON.parse(evalJuego('JSON.stringify(tutorialHuecos(Game.Tutorial.resaltado()).huecos)'));
						cierto(hu.length >= 1, ZONAS[i] + ': sin hueco');
						for (const q of hu) {
							const [x0, y0, x1, y1] = q.r !== undefined ? [q.cx - q.r, q.cy - q.r, q.cx + q.r, q.cy + q.r] : [q.x, q.y, q.x + q.w, q.y + q.h];
							cierto(x0 >= -8 && y0 >= -8 && x1 <= w + 8 && y1 <= h + 8 && x1 > x0 && y1 > y0, w + 'x' + h + ' ' + ZONAS[i] + ': hueco fuera de la pantalla ' + JSON.stringify(q));
						}
					}
				} else {
					eq(r.casillas, [5, 6]); eq(r.cartas, [9, 1]);
					eq(JSON.parse(evalJuego('JSON.stringify(tutorialHuecos(Game.Tutorial.resaltado()).huecos)')).length, 4, 'dos casillas (una ocupada) y dos cartas');
				}
				frames(3);   // dibuja sin errores
				if (i < ZONAS.length) T.accion('siguiente');
			}
		}
		T.cerrar();
		T.iniciar(6); t.global('Game.settings.REDUCED_FX = true'); T.dibujar();
		cierto(/tg-quieto/.test(el('tutorial-guia').className), 'con REDUCED_FX el globo no anima');
	} finally { t.global('Game.settings.REDUCED_FX = false; window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()'); }
});

// ---------------------------------------------------------------- Consejos de Trika

function estadoConsejos() {   // estado real del motor, para los consejos que miran el tablero
	return E.createGame({rules: G, seed: 77, catalog: G.CARTAS});
}
prueba('Consejos.detectar: eventos y estado de cada consejo', () => {
	const C = G.Consejos, P = true, O = false;
	G.aplicarModo('cpu');   // reglas por defecto
	eq(C.detectar([{type: 'capture', owner: P}], null), ['captura']);
	eq(C.detectar([{type: 'capture', owner: O}], null), ['meCapturan']);
	eq(C.detectar([{type: 'lines', owner: P}, {type: 'lines', owner: P}], null), ['linea']);
	eq(C.detectar([{type: 'lines', owner: O}], null), ['lineaRival']);
	eq(C.detectar([{type: 'bonus', jugador: P, tipo: 'PLUS'}], null), ['bono']);
	eq(C.detectar([{type: 'bonus', jugador: O, tipo: 'PLUS'}], null), [], 'el bono del rival no cuenta');
	eq(C.detectar([{type: 'bonus', jugador: P, tipo: 'PLUS'}, {type: 'bonus', jugador: P, tipo: 'COMBO'}], null), ['bono', 'combo']);
	const s = estadoConsejos();
	eq(C.detectar([{type: 'turn', owner: P}], s), [], 'una partida recién empezada no pide consejos');
	s.player.mana = 6;
	eq(C.detectar([{type: 'turn', owner: P}], s), ['manaBajo']); eq(C.detectar([{type: 'turn', owner: O}], s), [], 'solo en tu turno');
	s.player.mana = 20; s.player.hand.length = 2;
	eq(C.detectar([{type: 'turn', owner: P}], s), ['manoCorta']);
	s.player.deck.length = 5;
	eq(C.detectar([{type: 'turn', owner: P}], s), ['manoCorta', 'mazoCorto']);
	s.player.hand.length = 7; s.player.deck.length = 40; s.opponent.damage = 16;
	eq(C.detectar([{type: 'place', owner: P}], s), ['vidaBaja'], 'vida <= 5 (tras colocar)');
	s.opponent.damage = 0;
	for (const p of [0, 3, 12]) s.board[p] = {owner: O};
	eq(C.detectar([{type: 'place', owner: O}], s), ['nexosRival']);
	G.VICTORIA_NEXOS = false; s.rules = G; eq(C.detectar([{type: 'place', owner: O}], s), [], 'sin la regla no hay aviso'); G.VICTORIA_NEXOS = E.DEFAULT_RULES.VICTORIA_NEXOS;
	s.board[12] = undefined; s.board[3] = undefined; s.board[0] = undefined;
	s.opponent.triada = {horizontal: true, vertical: true, diagonal: false};
	eq(C.detectar([{type: 'place', owner: P}], s), ['triadaRival']);
	s.opponent.triada = {horizontal: false, vertical: false, diagonal: false};
	for (let i = 0; i < 14; i++) s.board[i] = {owner: i % 2 === 0};
	eq(C.detectar([{type: 'place', owner: P}], s), ['casiLleno']);
});

prueba('Consejos nuevos: primera exhumación, primer ¡NEXO! y primer marcador de Tríada del jugador, una sola vez', () => {
	const C = G.Consejos;
	eq(C.detectar([{type: 'sacrifice', owner: true, from: 'graveyard', exhume: true}], null), ['exhumar']);
	eq(C.detectar([{type: 'sacrifice', owner: false, from: 'graveyard', exhume: true}], null), [], 'la del rival no');
	eq(C.detectar([{type: 'sacrifice', owner: true, from: 'hand'}], null), [], 'sacrificar de la mano no es exhumar');
	eq(C.detectar([{type: 'bonus', jugador: true, tipo: 'NEXO'}], null), ['bono', 'nexo']);
	eq(C.detectar([{type: 'bonus', jugador: false, tipo: 'NEXO'}], null), []);
	eq(C.detectar([{type: 'triadaMarcador', jugador: true, direccion: 'horizontal', enciende: true}], null), ['triada']);
	eq(C.detectar([{type: 'triadaMarcador', jugador: true, direccion: 'horizontal', enciende: false}], null), [], 'al apagarse no');
	eq(C.detectar([{type: 'triadaMarcador', jugador: false, direccion: 'vertical', enciende: true}], null), []);
	limpio(); G.aplicarModo('cpu'); C.reiniciar();
	almacen['trika.consejos'] = JSON.stringify({activos: true, vistos: ['bono']});
	const s = estadoConsejos();
	for (const [id, ev] of [['exhumar', {type: 'sacrifice', owner: true, exhume: true}], ['nexo', {type: 'bonus', jugador: true, tipo: 'NEXO'}],
		['triada', {type: 'triadaMarcador', jugador: true, enciende: true}]]) {
		C.alEventos([ev], s); C.tick(16, false);
		eq(C.actual && C.actual.id, id); cierto(C.texto(id).length > 0 && C.texto(id) === C.RESPALDO[id], 'texto y respaldo de ' + id);
		C.cerrar(); C.alEventos([ev], s); eq(C.cola, [], id + ' no se repite');
	}
});

prueba('Consejos: solo en cpu y en la lección real; cada uno sale una vez, de uno en uno, esperan a la animación, cola de 2 y «No volver a mostrar»', () => {
	limpio();
	const C = G.Consejos;
	for (const m of ['local', 'pruebas', 'red']) { G.aplicarModo(m); cierto(!C.aplica(), m + ' no da consejos'); }
	G.aplicarModo('tutorial'); T.actual = 1; cierto(!C.aplica(), 'ni las lecciones normales');
	G.aplicarModo('cpu'); cierto(C.aplica(), 'cpu sí');
	C.reiniciar();
	const s = estadoConsejos(), ev = id => ({captura: [{type: 'capture', owner: true}], linea: [{type: 'lines', owner: true}], bono: [{type: 'bonus', jugador: true, tipo: 'PLUS'}],
		meCapturan: [{type: 'capture', owner: false}], lineaRival: [{type: 'lines', owner: false}]})[id];
	C.alEventos(ev('captura'), s); C.alEventos(ev('captura'), s);
	eq(C.cola, ['captura'], 'sin duplicados en la cola');
	C.tick(16, true);
	eq(C.actual, null, 'con una animación en marcha espera');
	C.tick(16, false);
	eq(C.actual.id, 'captura'); cierto(!el('consejo-trika').hidden && el('consejo-trika').innerHTML.indexOf(C.texto('captura')) > 0 && /No volver a mostrar/.test(el('consejo-trika').innerHTML), 'globo con su texto y el botón');
	eq(C.leer().vistos, ['captura'], 'queda como visto al mostrarse');
	C.alEventos(ev('linea'), s); C.alEventos(ev('bono'), s); C.alEventos(ev('meCapturan'), s);
	eq(C.cola, ['linea', 'bono'], 'cola corta de 2: el tercero se pierde');
	cierto(C.leer().vistos.indexOf('meCapturan') < 0, 'el que no cupo no se marca como visto');
	C.tick(3000, false); cierto(C.actual.id === 'captura', 'uno a la vez: el primero sigue 3 s');
	C.tick(3100, false); cierto(el('consejo-trika').hidden && C.actual === null, 'se cierra solo a los ~6 s');
	C.tick(16, false); eq(C.actual.id, 'linea', 'sale el siguiente de la cola');
	C.alEventos(ev('captura'), s); eq(C.cola.indexOf('captura'), -1, 'un consejo visto no vuelve');
	C.alEventos(ev('meCapturan'), s); eq(C.cola, ['bono', 'meCapturan']);
	// «No volver a mostrar» apaga la opción para siempre y todos los modos
	C.apagar();
	eq(C.activos(), false); eq(JSON.parse(almacen['trika.consejos']).activos, false); cierto(el('consejo-trika').hidden && C.cola.length === 0 && C.actual === null, 'globo y cola fuera');
	C.alEventos(ev('lineaRival'), s); eq(C.cola, [], 'apagados no se encolan');
	cierto(new RegExp('Consejos de ' + G.GUIDE_NAME + '</span><b class="off">No').test(el('help_popup').innerHTML), 'la opción del menú de ayudas refleja el estado');
	C.alternar();
	cierto(C.activos() && new RegExp('Consejos de ' + G.GUIDE_NAME + '</span><b class="on">Sí').test(el('help_popup').innerHTML), 'se vuelve a encender desde el menú');
	eq(JSON.parse(almacen['trika.consejos']).vistos.indexOf('captura') >= 0, true, 'lo ya visto se recuerda');
	// el estado guardado se valida
	almacen['trika.consejos'] = JSON.stringify({activos: 'sí', vistos: ['a', 3, null, 'a', 'b']});
	eq(C.leer(), {activos: true, vistos: ['a', 'b']});
	// en la lección real también (con la IA de Novato)
	almacen['trika.consejos'] = JSON.stringify({activos: true, vistos: []});
	T.iniciar(5); cierto(C.aplica(), 'la lección 22 (real) sí da consejos');
	T.cerrar();
});

// ---------------------------------------------------------------- las lecciones reales (si ya existen)

const nuevas = reales && reales.length && reales[0].escenas;
prueba('lecciones reales (' + (nuevas ? reales.length : 'aún sin escenas: se omiten') + '): cada una arranca y dibuja 40 fotogramas en horizontal y vertical', () => {
	if (!nuevas) return;
	G.LECCIONES = reales; G.LECCIONES_RELLENO = rellenoReal;
	const W0 = t.global('window.innerWidth'), H0 = t.global('window.innerHeight');
	try {
		for (const [w, h] of [[1600, 900], [390, 700]]) {
			t.global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
			for (let n = 1; n <= reales.length; n++) {
				limpio();
				cierto(T.iniciar(n), 'lección ' + n + ' no arranca');
				const lec = reales[n - 1];
				cierto(/tg-fig/.test(guia()), 'lección ' + n + ': globo');
				if (typeof lec.meta === 'string' && lec.meta) cierto(guia().indexOf('Meta:') > 0, 'lección ' + n + ': meta visible');
				for (let i = 0; i < 40; i++) { game.update(); game.draw(); }
			}
		}
	} finally { t.global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()'); limpio(); }
});

prueba('lecciones reales: la solución completa de las 21 guiadas, jugada en la pantalla, llega al logro y el rival sigue su guion', () => {
	if (!nuevas) return;
	G.LECCIONES = reales; G.LECCIONES_RELLENO = rellenoReal;
	const espera = (cond, msg) => { for (let i = 0; i < 4000; i++) { if (cond()) return; game.update(); if (i % 20 === 0) game.draw(); } throw new Error(msg); };
	const todas = reales.map((lec, i) => [i + 1, lec]).concat(G.ACERTIJOS.map((lec, i) => [G.Tablon.BASE + i, lec]));   // también los acertijos del tablón de la Aventura
	for (const [n, lec] of todas) {
		if (lec.real) continue;
		limpio(); T.iniciar(n);
		lec.escenas.forEach((esc, e) => {
			const d = 'lección ' + n + ', escena ' + (e + 1) + ': ';
			espera(() => T.seg.e === e && !T.seg.lista, d + 'no empieza');
			for (const a of esc.solucion) {
				const paso = T.seg.paso, mano = () => estado().player.hand;
				if (a.siguiente) { espera(() => T.clase() === 'info', d + 'sin globo informativo'); T.siguiente(); }
				else if (a.tocar) T.tocar(a.tocar - 1);
				else if (a.ofrecer) {
					espera(() => G.Auction.isBusy(), d + 'sin subasta');
					G.Auction.sel = a.ofrecer.map(id => mano().findIndex(c => c.id === id)); G.Auction.submit();
				} else if (!a.demo) {
					espera(() => game.isPlayerTurn(), d + 'no llega el turno del alumno');
					if (a.sacrificar) { evalJuego('sacrificeCard(' + mano().findIndex(c => c.id === a.sacrificar) + ')'); continue; }
					if (a.exhumar) { game.exhume(true, game.getGraveyard(true).findIndex(c => c.id === a.exhumar)); continue; }
					evalJuego('playCard(' + mano().findIndex(c => c.id === a.jugar) + ', ' + (a.casilla - 1) + ')');
				}
				espera(() => T.seg.paso !== paso || T.seg.lista || T.seg.e !== e || T.seg.fallo || a.tocar, d + 'el paso ' + (paso + 1) + ' no avanza');
				cierto(!T.seg.fallo, d + 'fallo en el paso ' + (paso + 1));
			}
			const jugadas = estado().history.filter(h => h.type === 'play').length, azules = esc.solucion.filter(a => a.jugar).length;
			if ((esc.guion || []).length && azules > 1) cierto(T.seg.guion === esc.guion.length && jugadas >= azules, d + 'el rival no siguió su guion');
		});
		espera(() => T.vista === 'logro', 'lección ' + n + ': no llega al logro');
		if (n < G.Tablon.BASE) eq(T.estado(n), 'hecha');
		else cierto(G.Aventura.leer().acertijos.indexOf(lec.id) >= 0, 'acertijo ' + lec.id + ' sin anotar');
	}
	limpio();
});

console.log('aprender pantalla: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
