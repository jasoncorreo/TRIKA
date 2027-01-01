// «Mis estadísticas» (Fase 3): js/interfaz/mis_estadisticas.js (cálculos, pantalla sin clave), «Borrar progreso» de las Opciones del título (no toca el historial) y sus botones.
// Uso: node test/prueba_mis_estadisticas.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path');
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }

const t = cargar(), G = t.global('Game'), M = G.MisEstadisticas;
const almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');

const pr = (v, d, e, logros) => ({victorias: v || {}, derrotas: d || {}, empates: e || {}, logros: logros || {}});
const par = (modo, local, gana, fecha, extra) => Object.assign({id: 'x' + fecha, modo: modo, local: local, gana: gana, fecha: fecha, motivo: 'fin', jugadas: [1]}, extra || {});

prueba('cálculo: totales, porcentajes, nivel alcanzado y vencido, estrellas y desbloqueo', () => {
	const r = M.calcular(pr({APRENDIZ: 3, GUARDIAN: 1}, {APRENDIZ: 1, GUARDIAN: 2}, {GUARDIAN: 1}), {jugador: 'AAAA', partidas: []}, {hechas: []}, {totalLecciones: 23});
	eq([r.cpu.p, r.cpu.v, r.cpu.d, r.cpu.e, r.cpu.pct], [8, 4, 3, 1, 50]);
	eq(r.niveles.map(n => [n.id, n.p, n.pct, n.abierto]), [['NOVATO', 0, null, true], ['INICIADO', 0, null, true], ['APRENDIZ', 4, 75, true], ['GUARDIAN', 4, 25, true], ['HECHICERO', 0, null, true], ['LEYENDA', 0, null, false]]);
	eq([r.alcanzado, r.vencido], ['Hechicero', 'Guardián']);
	eq(M.calcular(pr({APRENDIZ: 1}), null, null, {}).vencido, 'Aprendiz');
	eq(M.calcular(pr({APRENDIZ: 1}), null, null, {}).alcanzado, 'Guardián', 'alcanzado = más alto abierto');
	eq(M.calcular(pr(), null, null, {todo: true}).alcanzado, 'Leyenda', 'el interruptor de Pruebas solo afecta al desbloqueo');
	eq(M.calcular(pr(), null, null, {todo: true}).vencido, null, '...no falsea el récord');
	eq(M.calcular(pr({LEYENDA: 1}), null, null, {}).cpu.p, 1);
});

prueba('cálculo: logros (conseguidos con fecha y pendientes) y lecciones', () => {
	const r = M.calcular(pr({APRENDIZ: 1}, {}, {}, {primera: 5000}), null, {hechas: [1, 2, 3, 99]}, {totalLecciones: 23});
	eq(r.logros.length, 5);
	eq(r.logros.map(l => l.conseguido), [true, false, false, false, false]);
	eq(r.logros[0].fecha, 5000); cierto(r.logros[1].desc && r.logros[1].fecha === null, 'pendiente con descripción y sin fecha');
	eq(r.lecciones, {hechas: 3, total: 23}, 'la lección fuera de rango no cuenta');
});

prueba('cálculo: red (con el color local), dos jugadores y rachas contra la CPU; solo las partidas de este navegador', () => {
	const H = {jugador: 'AAAA', partidas: [
		par('cpu', 'azul', 'azul', '2026-01-01'), par('cpu', 'azul', 'azul', '2026-01-02'), par('cpu', 'azul', 'rojo', '2026-01-03', {motivo: 'rendicion'}),
		par('cpu', 'azul', 'azul', '2026-01-04'), par('cpu', 'azul', 'azul', '2026-01-05'), par('cpu', 'azul', 'azul', '2026-01-06'),
		par('red', 'azul', 'azul', '2026-02-01'), par('red', 'rojo', 'azul', '2026-02-02'), par('red', 'rojo', 'rojo', '2026-02-03'), par('red', 'azul', 'empate', '2026-02-04'),
		par('red', 'rojo', 'rojo', '2026-02-05', {jugador: 'BBBB'}),
		par('local', 'ambos', 'azul', '2026-03-01'), par('local', 'ambos', 'rojo', '2026-03-02'), par('pruebas', 'azul', 'azul', '2026-03-03')]};
	const r = M.calcular(pr(), H, {hechas: []}, {});
	eq(r.red, {jugadas: 4, ganadas: 2, perdidas: 1, empates: 1});
	eq(r.local, 2);
	eq(r.racha, {actual: 3, mejor: 3});
	H.partidas.push(par('cpu', 'azul', 'rojo', '2026-01-07'));
	eq(M.calcular(pr(), H, {hechas: []}, {}).racha, {actual: 0, mejor: 3});
	eq(M.calcular(pr(), {jugador: 'AAAA', partidas: []}, null, {}).racha, null, 'sin partidas de CPU en el historial: sin racha');
});

prueba('sin datos: mensaje amable; con datos no sale', () => {
	const v = M.calcular(pr(), {jugador: 'A', partidas: []}, {hechas: []}, {totalLecciones: 23});
	cierto(v.vacio, 'vacío');
	cierto(/Aún no has jugado ninguna partida/.test(M.html(v)));
	cierto(!M.calcular(pr({APRENDIZ: 1}), null, null, {}).vacio && !/Aún no has jugado/.test(M.html(M.calcular(pr({APRENDIZ: 1}), null, null, {}))));
	const h = M.html(M.calcular(pr({APRENDIZ: 3}, {APRENDIZ: 1}, {}, {primera: 1}), {jugador: 'A', partidas: []}, {hechas: [1]}, {totalLecciones: 23}));
	cierto(/Primera victoria/.test(h) && /75 %/.test(h) && /1 de 23/.test(h) && !/Borrar progreso/.test(h) && !/NaN|undefined/.test(h), 'html: ' + h.slice(0, 200));
});

prueba('pantalla: se abre sin contraseña desde el título y desde el menú; Borrar progreso no toca el historial', () => {
	const caja = {hidden: true, innerHTML: '', boton: null, querySelector: sel => (sel === '.close' ? {addEventListener() {}} : null), querySelectorAll: () => [], addEventListener() {}};
	const resto = {};
	t.sb.document.getElementById = id => (id === 'viewer' ? caja : (resto[id] = resto[id] || {hidden: true, style: {}, innerHTML: '', classList: {add() {}, remove() {}}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => []}));
	for (const k in almacen) delete almacen[k];
	almacen['trika.progreso'] = JSON.stringify({victorias: {APRENDIZ: 2}, derrotas: {}, empates: {}, logros: {primera: 9}});
	almacen['trika.aprende'] = '{"hechas":[1,2]}';
	almacen['trika.historial'] = JSON.stringify({formato: 1, jugador: 'AAAA', reglas: {}, partidas: []});
	G.Clave.abierta = false;
	G.Titulo.accion({getAttribute: a => (a === 'data-mis-estadisticas' ? '' : null), disabled: false});
	cierto(caja.hidden === false && /Mis estadísticas/.test(caja.innerHTML) && /Primera victoria/.test(caja.innerHTML), 'abre desde el título');
	cierto(!G.Clave.visible() && !G.Clave.abierta, 'sin pedir la contraseña');
	caja.hidden = true; G.Viewer.close(); caja.hidden = true;
	M.abrir(); cierto(caja.hidden === false, 'abre desde el menú');
	const texto = {textContent: 'Borrar progreso'}, borrar = () => G.Titulo.accion({getAttribute: a => (a === 'data-borrar-progreso' ? '' : null), disabled: false});
	resto['titulo-opciones'] = {hidden: false, querySelector: sel => (sel === 'button[data-borrar-progreso] span' ? texto : null), querySelectorAll: () => []};
	t.global('window.confirm = () => false'); borrar();
	cierto('trika.progreso' in almacen && texto.textContent === 'Borrar progreso', 'cancelar no borra');
	t.global('var veces = 0; window.confirm = () => ++veces === 1'); borrar();
	cierto('trika.progreso' in almacen && t.global('veces') === 2, 'pide confirmación dos veces: cancelar la segunda no borra');
	t.global('window.confirm = () => true'); borrar();
	cierto(!('trika.progreso' in almacen) && !('trika.aprende' in almacen), 'borra récord, logros y lecciones');
	cierto('trika.historial' in almacen, 'el historial se queda');
	cierto(texto.textContent === 'Progreso borrado', 'avisa de que se borró');
	G.Titulo.irA('opciones'); cierto(texto.textContent === 'Borrar progreso', 'al volver a entrar, el texto de siempre');
	M.abrir(); cierto(/Aún no has jugado/.test(caja.innerHTML), 'Mis estadísticas queda vacía');
});

prueba('botones: título (antes de Créditos) y menú normal (tras Reglas y bonos); Borrar progreso solo en Opciones; Estadísticas de equilibrio solo en Pruebas', () => {
	const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
	const principal = html.split('id="titulo-principal"')[1].split('id="titulo-pruebas"')[0];
	cierto(principal.indexOf('data-mis-estadisticas') > 0 && principal.indexOf('data-mis-estadisticas') < principal.indexOf('data-creditos'), 'título');
	const panel = html.split('id="menu-panel"')[1].split('id="fin-partida"')[0], antes = panel.split('id="menu-pruebas"')[0], pruebas = panel.split('id="menu-pruebas"')[1];
	const i = antes.indexOf('id="reglas-btn"'), j = antes.indexOf('id="mis-estadisticas-btn"'), k = antes.indexOf('id="opciones-btn"');
	cierto(i >= 0 && j > i && k > j, 'menú: tras Reglas y bonos');
	cierto(html.split('data-borrar-progreso').length === 2 && principal.indexOf('data-borrar-progreso') > principal.indexOf('data-creditos') && principal.indexOf('data-borrar-progreso') < principal.indexOf('id="titulo-sonido"') && panel.indexOf('Borrar progreso') < 0, 'Borrar progreso: una vez, al final de Opciones');
	cierto(pruebas.indexOf('id="historial-btn"') >= 0 && antes.indexOf('historial-btn') < 0, 'Estadísticas de equilibrio, solo en Pruebas');
	cierto(html.split('id="titulo-pruebas"')[1].split('id="titulo-jugar"')[0].indexOf('data-estadisticas') > 0 && principal.indexOf('data-estadisticas>') < 0, '...y en el título solo dentro del panel Pruebas (con clave)');
	cierto(html.indexOf('js/interfaz/mis_estadisticas.js') > html.indexOf('js/interfaz/viewer.js') && html.indexOf('js/interfaz/mis_estadisticas.js') > html.indexOf('js/juego/progreso.js'), 'orden de scripts');
});

console.log('Mis estadísticas: ' + ok + ' correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
