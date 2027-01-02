// PROGRESIÓN contra la CPU (Fase 3): js/juego/progreso.js (récord, desbloqueo, logros, borrar), las tarjetas de nivel del título,
// el recuadro de fin de partida (js/interfaz/fin_partida.js) y su enganche en main.js, el interruptor de Pruebas y el logro del tutorial.
// Uso: node test/prueba_progreso.js   (solo imprime el resumen y los fallos)
'use strict';
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }

const t = cargar(), G = t.global('Game'), E = t.global('Engine'), game = t.game, P = G.Progreso;

// DOM falso con elementos persistentes; el panel «Contra la CPU» con sus 4 botones de nivel
const els = {};
function nodo(id) {
	const e = {id: id, style: {}, hidden: true, innerHTML: '', className: '', textContent: '', disabled: false, atr: {},
		classList: {add() {}, remove() {}, toggle() {}, contains: () => false}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
		getBoundingClientRect: () => ({left: 0, top: 0, width: 0, height: 0}), setAttribute(a, v) { e.atr[a] = v; }, getAttribute: a => (a in e.atr ? e.atr[a] : null),
		contains: () => false, scrollIntoView() {}};
	return e;
}
function el(id) { return els[id] || (els[id] = nodo(id)); }
const botonesNivel = Object.keys(G.NIVELES_IA).map(n => { const b = nodo(); b.hidden = false; b.atr['data-nivel'] = n; return b; });
el('titulo-cpu').querySelectorAll = sel => (sel === 'button[data-nivel]' ? botonesNivel : botonesNivel.filter(b => !b.disabled));
t.sb.document.getElementById = el;

const almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
function frames(n, cond) { for (let i = 0; i < n; i++) { game.update(); if (i % 5 === 0) game.draw(); if (cond()) return; } }
function limpio() { for (const k in almacen) delete almacen[k]; P.partida = null; }
const gana = (nivel, extra) => Object.assign({nivel: nivel, ganador: 1, sacrificios: 1, vidaMin: 12}, extra || {});

prueba('desbloqueo: solo el primero abierto; los demás, uno a uno y en orden, al ganar al anterior; el interruptor de Pruebas abre todos', () => {
	const v = P.vacio();
	const abiertos = x => G.idsNivelesIA().map(n => P.desbloqueado(n, x, false) ? 1 : 0).join('');
	eq(abiertos(v), '100000');
	eq(P.requisito('HECHICERO'), 'Gana a Guardián para desbloquearlo');
	eq(P.registrar(v, gana('NOVATO')).desbloquea, 'INICIADO'); eq(abiertos(v), '110000', 'solo el siguiente'); eq(P.registrar(v, gana('NOVATO')).desbloquea, null, 'repetir no abre otro');
	eq(P.registrar(v, gana('INICIADO')).desbloquea, 'APRENDIZ'); eq(P.registrar(v, gana('APRENDIZ')).desbloquea, 'GUARDIAN'); eq(abiertos(v), '111100');
	eq(abiertos({victorias: {GUARDIAN: 1}}), '111110', 'quien ya había ganado a Guardián no pierde los de debajo'); eq(abiertos({victorias: {}, derrotas: {NOVATO: 5}}), '100000');
	eq(P.registrar(v, Object.assign(gana('GUARDIAN'), {ganador: -1})).desbloquea, null, 'perder no abre');
	eq(P.registrar(v, gana('GUARDIAN')).desbloquea, 'HECHICERO');
	eq(P.registrar(v, gana('GUARDIAN')).desbloquea, null, 'solo la primera vez');
	cierto(P.desbloqueado('HECHICERO', v, false) && !P.desbloqueado('LEYENDA', v, false), 'Hechicero sí, Leyenda no');
	cierto(P.desbloqueado('LEYENDA', P.vacio(), true), 'con el interruptor, todo');
	eq(P.registrar(v, gana('HECHICERO')).desbloquea, 'LEYENDA');
	eq(P.record('GUARDIAN', v), '2 V · 1 D'); eq(P.record('LEYENDA', v), '');
	P.registrar(v, Object.assign(gana('LEYENDA'), {ganador: 0})); eq(P.record('LEYENDA', v), '0 V · 0 D · 1 E');
	eq(P.estrellas('NOVATO'), '★☆☆☆☆☆'); eq(P.estrellas('APRENDIZ'), '★★★☆☆☆'); eq(P.estrellas('LEYENDA'), '★★★★★★');
});

prueba('logros: primera victoria, cada nivel, sin sacrificar, remontada (vida <= 5); cada uno una sola vez', () => {
	const v = P.vacio();
	eq(P.registrar(v, Object.assign(gana('APRENDIZ'), {ganador: -1, sacrificios: 0, vidaMin: 1})).nuevos, [], 'perdiendo no hay logros');
	eq(P.registrar(v, gana('APRENDIZ', {sacrificios: 0, vidaMin: 5}), 7).nuevos, ['primera', 'sinSacrificar', 'remontada']);
	eq(v.logros.primera, 7, 'guarda la fecha');
	eq(P.registrar(v, gana('APRENDIZ', {sacrificios: 0, vidaMin: 3})).nuevos, [], 'no se repiten');
	['NOVATO', 'INICIADO', 'GUARDIAN', 'HECHICERO'].forEach(n => P.registrar(v, gana(n)));
	eq(P.registrar(v, gana('LEYENDA', {vidaMin: 6})).nuevos, ['cadaNivel'], 'al ganar al último que faltaba');
	eq(P.registrar(v, gana('NADIE')).nuevos, [], 'nivel desconocido: no cuenta');
});

prueba('guardado: trika.progreso validado (lo dañado se ignora); conseguir; borrar quita récord, logros y Aprende TRIKA', () => {
	limpio();
	almacen['trika.progreso'] = JSON.stringify({victorias: {GUARDIAN: 2, NADIE: 3, LEYENDA: -1, APRENDIZ: 1.5}, derrotas: 'x', logros: {primera: 5, falso: 1, tutorial: 'hoy'}});
	eq(P.leer(), {victorias: {GUARDIAN: 2}, derrotas: {}, empates: {}, logros: {primera: 5}});
	almacen['trika.progreso'] = '{roto'; eq(P.leer(), P.vacio());
	cierto(P.conseguir('tutorial') && !P.conseguir('tutorial') && !P.conseguir('inventado'), 'conseguir: nuevo una vez, desconocido no');
	almacen['trika.aprende'] = '{"hechas":[1]}'; almacen['trika.desbloquearTodo'] = '1'; almacen['trika.nivelIA'] = 'GUARDIAN'; almacen['trika.mazos'] = '[1]';
	t.global('window.confirm = () => false'); cierto(!P.pedirBorrar() && 'trika.progreso' in almacen, 'cancelar no borra');
	t.global('window.confirm = () => true'); cierto(P.pedirBorrar(), 'aceptar borra');
	cierto(!('trika.progreso' in almacen) && !('trika.aprende' in almacen), 'récord, logros y lecciones fuera');
	cierto(!('trika.desbloquearTodo' in almacen), 'los niveles que abrió el Banco de pruebas se cierran'); eq(G.idsNivelesIA().filter(n => P.desbloqueado(n, P.leer(), P.todo())), [G.idsNivelesIA()[0]], 'solo queda abierto el primero');
	cierto(!('trika.mazos' in almacen) && almacen['trika.nivelIA'] === 'GUARDIAN', 'los mazos se van con el Álbum; las opciones se quedan');
	let dicho = ''; G.__dicho = x => { dicho += x; return true; }; t.global('window.confirm = Game.__dicho'); G.Banco.premios(); G.Progreso.alternarTodo(); cierto(G.Banco.activo() && P.pedirBorrar() && /Banco de pruebas/.test(dicho), 'avisa de que hay datos de prueba');
	cierto(!G.Banco.activo() && !G.Banco.volver() && !P.todo() && !G.Aventura.leer().adornos.length, 'y nada de lo borrado vuelve'); dicho = ''; P.pedirBorrar(); cierto(!/Banco/.test(dicho), 'sin datos de prueba no se nombra');
	limpio();
});

prueba('tarjetas de nivel: nombre, estrellas, frase y récord; los cerrados deshabilitados con candado; el interruptor de Pruebas', () => {
	limpio();
	for (const n of Object.keys(G.NIVELES_IA)) { const x = G.NIVELES_IA[n]; cierto(x.frase && x.alGanar && x.alPerder, n + ': faltan frases'); }
	almacen['trika.progreso'] = JSON.stringify({victorias: {APRENDIZ: 3}, derrotas: {APRENDIZ: 1}});
	G.Titulo.irA('cpu');
	const [no, ini, ap, gu, he, le] = botonesNivel;
	cierto(/Novato/.test(no.innerHTML) && /Iniciado/.test(ini.innerHTML) && !no.disabled && !ini.disabled, 'los dos más fáciles, abiertos');
	cierto(/Aprendiz/.test(ap.innerHTML) && /★★★<i class="nv-vacia">☆☆☆</.test(ap.innerHTML) && ap.innerHTML.indexOf(G.Tutorial.esc(G.NIVELES_IA.APRENDIZ.frase)) > 0, 'Aprendiz: nombre, estrellas y frase');
	cierto(/title="Récord">3 V · 1 D</.test(ap.innerHTML) && !/Récord/.test(gu.innerHTML), 'récord solo si hay partidas');
	cierto(!ap.disabled && !gu.disabled && he.disabled && le.disabled, 'Hechicero y Leyenda cerrados');
	cierto(/🔒 Gana a Guardián/.test(he.innerHTML) && /cerrado/.test(he.className) && !/Récord/.test(he.innerHTML), 'candado con el requisito');
	eq(G.Titulo.botones().length, 4, 'el teclado solo recorre los abiertos');
	const boton = datos => ({disabled: false, getAttribute: a => (a in datos ? datos[a] : null)});
	G.Progreso.alternarTodo(); eq(almacen['trika.desbloquearTodo'], '1');   // Banco de pruebas
	G.Titulo.irA('cpu'); cierto(!he.disabled && !le.disabled, 'con el interruptor, todos abiertos');
	G.Progreso.alternarTodo();
	G.Titulo.irA('cpu'); cierto(le.disabled, 'apagado, vuelve el candado');
	limpio();
});

prueba('partida contra la CPU: cuenta sacrificios y vida más baja; al ganar, recuadro final con frase, logros, rival nuevo y Revancha', () => {
	limpio();
	almacen['trika.progreso'] = JSON.stringify({victorias: {APRENDIZ: 1}});
	G.guardarNivel('GUARDIAN');
	G.elegirModo('cpu');
	eq([G.modo, G.settings.AI_OPPONENT, P.partida.nivel], ['cpu', 'GUARDIAN', 'GUARDIAN']);
	if (game.getState().phase === 'auction') {   // la subasta de inicio primero (ofrece 1 carta; el rival, ninguna)
		frames(200, () => G.Auction.isBusy()); G.Auction.sel = [0]; G.Auction.submit(); frames(3000, () => !G.Auction.isBusy());
	}
	cierto(game.getState().phase !== 'auction', 'subasta resuelta');
	const s = game.getState();
	P.alEventos([{type: 'sacrifice', owner: E.OPPONENT}], s); eq(P.partida.sacrificios, 0, 'los del rival no cuentan');
	P.alEventos([{type: 'sacrifice', owner: E.PLAYER}], s); eq(P.partida.sacrificios, 1);
	s.opponent.damage = 16;   // el azul baja a 4 de vida...
	P.alEventos([], s); eq(P.partida.vidaMin, 4);
	s.opponent.damage = 0; s.player.damage = 30;   // ...y remonta: el rojo cae
	let i = 0;
	for (; i < 3000 && el('fin-partida').hidden; i++) { game.update(); if (i % 10 === 0) game.draw(); }
	cierto(!el('fin-partida').hidden, 'sale el recuadro final');
	const h = el('fin-partida').innerHTML;
	cierto(h.indexOf(G.Tutorial.esc(G.NIVELES_IA.GUARDIAN.alPerder)) > 0 && /Guardián/.test(h) && /★★★★<i class="nv-vacia">☆☆</.test(h), 'rival, nivel y su frase al perder');
	cierto(/Logro: Remontada desde 5 de vida/.test(h) && !/Ganaste sin sacrificar/.test(h), 'logros de esta partida (sacrificó: sin ese logro)');
	cierto(/Nuevo rival desbloqueado: <b>Hechicero/.test(h) && /Récord contra Guardián: 1 V · 0 D/.test(h), 'rival desbloqueado y récord');
	cierto(/data-fin="revancha"/.test(h) && /data-fin="rival"/.test(h) && /data-fin="menu"/.test(h), 'Revancha, Cambiar rival y Menú');
	eq(P.leer().victorias.GUARDIAN, 1, 'apuntada');
	for (let k = 0; k < 30; k++) game.update();
	eq(P.leer().victorias.GUARDIAN, 1, 'una sola vez');
	G.FinPartida.accion('revancha');
	cierto(el('fin-partida').hidden && !game.getState().opponent.damage && P.partida && P.partida.resultado === null, 'Revancha: partida nueva contra el mismo nivel, recuadro fuera');
	G.FinPartida.mostrar({ganador: -1, nuevos: []}, 'LEYENDA');
	cierto(el('fin-partida').innerHTML.indexOf(G.Tutorial.esc(G.NIVELES_IA.LEYENDA.alGanar)) > 0, 'al perder, la frase del rival que gana');
	G.FinPartida.accion('menu'); cierto(el('fin-partida').hidden && G.enMenu, 'Menú: al título');
	limpio();
});

prueba('fuera del modo cpu no se apunta nada; el logro del tutorial al completar las 22 lecciones', () => {
	limpio();
	G.elegirModo('local');
	eq(P.partida, null);
	const s = game.getState(); s.player.damage = 30;
	for (let i = 0; i < 400; i++) game.update();
	cierto(el('fin-partida').hidden && !('trika.progreso' in almacen), 'dos jugadores: sin récord ni recuadro');
	const N = G.Tutorial.total();
	almacen['trika.aprende'] = JSON.stringify({v: 2, hechas: Array.from({length: N - 1}, (_, k) => k + 1)});
	G.Tutorial.iniciar(N);
	G.Tutorial.seg.superada = true; G.Tutorial.completar();
	cierto(P.leer().logros.tutorial !== undefined, 'logro «Terminaste el tutorial»');
	G.Tutorial.cerrar();
	limpio();
});

console.log('progresión: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
