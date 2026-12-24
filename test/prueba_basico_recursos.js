// Modo básico, recursos: basico/js/imagenes.js, sonido.js y diag.js con dobles sencillos (sin pantalla) y basico/img al día.
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const {execFileSync} = require('child_process');
const RAIZ = path.join(__dirname, '..');

const fallos = [];
let hechas = 0;
function ok(cond, texto) { hechas++; if (!cond) fallos.push(texto); }

/** Contexto con BASICO.reloj de mentira (cuadros a mano), Image y Audio espías. */
function contexto(datos, extra) {
	const imagenes = [], audios = [], cuadros = new Map();
	let n = 0;
	const sb = {console};
	vm.createContext(sb);
	sb.BASICO = {reloj: {
		cuadro: fn => { cuadros.set(++n, fn); return n; },
		esperar: () => { throw new Error('temporizador inesperado'); },
		cancelar: id => cuadros.delete(id),
		pendientes: () => cuadros.size
	}};
	sb.BASICO.global = vm.runInContext('this', sb);
	sb.localStorage = {getItem: k => k in datos ? datos[k] : null, setItem: (k, v) => { datos[k] = String(v); }};
	sb.Image = function() { imagenes.push(this); };
	sb.Audio = function() {
		const a = this;
		a.veces = 0; a.pausas = 0; a.currentTime = 1;
		a.play = () => { a.veces++; return {then: (bien, mal) => { a.rechazo = typeof mal === 'function'; }}; };
		a.pause = () => { a.pausas++; };
		a.load = () => {};
		a.removeAttribute = () => { a.src = ''; };
		audios.push(a);
	};
	Object.assign(sb, extra || {});
	const cargar = f => vm.runInContext(fs.readFileSync(path.join(RAIZ, 'basico', 'js', f), 'utf8'), sb, {filename: f});
	const cuadro = () => { const l = Array.from(cuadros); cuadros.clear(); l.forEach(c => c[1]()); };
	return {sb, cargar, imagenes, audios, cuadros, cuadro};
}
const nodo = () => ({nodeName: 'DIV', style: {backgroundImage: ''}});

// ---------------- imágenes
{
	const c = contexto({});
	c.cargar('imagenes.js');
	const I = c.sb.BASICO.Imagenes, enCurso = () => c.imagenes.filter(i => i.onload);
	const nodos = [1, 2, 3, 4].map(nodo);
	nodos.forEach((x, k) => I.pedir(k + 1, x, k === 3 ? 0 : 1));
	ok(c.imagenes.length === 2, 'no más de 2 descargas a la vez');
	ok(nodos[0].style.backgroundImage === '', 'color plano mientras descarga');
	enCurso()[0].onload();
	ok(nodos[0].style.backgroundImage === 'url("img/c/1.jpg")', 'se pone al llegar');
	ok(c.imagenes[2].src === 'img/c/4.jpg', 'la visible adelanta a las siguientes');
	I.pedir(1, nodo());
	ok(c.imagenes.length === 3, 'no descarga dos veces la misma');
	I.pedir(9, nodos[1]);   // el nodo cambia de carta antes de llegar la 2
	ok(nodos[1].style.backgroundImage === '', 'al cambiar de carta se quita la anterior');
	enCurso()[0].onload();   // llega la 2
	ok(nodos[1].style.backgroundImage === '', 'no se le pone la antigua');
	while (enCurso().length) enCurso()[0].onload();
	ok(nodos[1].style.backgroundImage === 'url("img/c/9.jpg")', 'recibe la nueva');
	ok(c.imagenes.some(i => i.src === 'img/c/3.jpg') && I.pendientes() === 0, 'la cola se vacía');
	const x = nodo();
	I.pedir(50, x);
	enCurso()[0].onerror();
	ok(x.style.backgroundImage === '' && I.pendientes() === 0, 'si falla, color plano');
	const antes = c.imagenes.length;
	I.pedir(50, nodo());
	ok(c.imagenes.length === antes, 'no reintenta la que falló');
	const sin = nodo();
	I.pedir(undefined, sin);
	enCurso()[0].onload();
	ok(sin.style.backgroundImage === 'url("img/c/0.jpg")', 'sin criatura = 0');
	const lista = [];
	for (let k = 100; k < 300; k++) lista.push(k);
	I.precargar(lista.slice(0, 90));
	while (enCurso().length) enCurso()[0].onload();
	I.precargar(lista.slice(90));
	while (enCurso().length) enCurso()[0].onload();
	ok(I.cargadas() === 90, 'tope LRU de 90 (hay ' + I.cargadas() + ')');
	ok(I.memoria() < 25 && I.memoria() > 7, 'memoria estimada ' + I.memoria().toFixed(1) + ' MB');
	const rec = c.imagenes.length;
	I.pedir(199, nodo());
	ok(c.imagenes.length === rec, 'lo reciente sigue en caché');
	I.pedir(1, nodo());
	ok(c.imagenes.length === rec + 1, 'lo más antiguo salió');
	I.precargar([400, 401, 402]);
	const volando = enCurso();
	I.soltar();
	ok(I.cargadas() === 0 && I.pendientes() === 0 && I.memoria() === 0, 'soltar vacía cola y caché');
	ok(volando.every(i => !i.onload && !i.onerror && i.src === ''), 'soltar desengancha y corta las descargas');
	ok(sin.style.backgroundImage === '' && nodos[0].style.backgroundImage === '', 'soltar limpia los nodos');
	I.pedir(1, nodos[0]);
	ok(enCurso().length === 1, 'tras soltar vuelve a funcionar');
}

// ---------------- sonido
{
	const datos = {};
	const c = contexto(datos);
	c.cargar('sonido.js');
	const S = c.sb.BASICO.Sonido;
	S.desbloquear();
	S.tocar('colocar');
	ok(!S.activo() && c.audios.length === 0, 'apagado al empezar y sin crear nada');
	datos['trika.basico.sonido'] = '1';   // así lo cambia la pantalla de inicio
	ok(c.audios.length === 0, 'activo por guardado, pero nada hasta un toque');
	S.tocar('PLACE');
	ok(c.audios.length === 6, 'máximo 6 efectos (' + c.audios.length + ')');
	ok(c.audios.every(a => fs.existsSync(path.join(RAIZ, 'basico', a.src))), 'los archivos existen');
	const colocar = c.audios[0];
	S.tocar('colocar');
	ok(c.audios.length === 6 && colocar.veces === 2 && colocar.currentTime === 0 && colocar.rechazo, 'un elemento por efecto, rebobina y atiende el rechazo');
	S.tocar('BUTTON');
	ok(c.audios.reduce((t, a) => t + a.veces, 0) === 2, 'una clave desconocida no suena');
	S.activar(false);
	S.tocar('colocar');
	ok(datos['trika.basico.sonido'] === '0' && colocar.veces === 2 && colocar.pausas === 1 && colocar.src === '', 'apagar suelta los audios');
	S.activar(true);
	ok(datos['trika.basico.sonido'] === '1' && c.audios.length === 12, 'encender desde un toque los carga');
	const peso = c.audios.slice(6).reduce((t, a) => t + fs.statSync(path.join(RAIZ, 'basico', a.src)).size, 0);
	ok(peso < 600 * 1024, 'peso de los 6 efectos ' + Math.round(peso / 1024) + ' KB');
}

// ---------------- diagnóstico
{
	const nada = contexto({}, {window: {location: {search: ''}, document: {}}});
	nada.cargar('diag.js');
	ok(nada.cuadros.size === 0, 'sin ?diag=1 no hace nada');

	const oyentes = {}, hijos = [];
	const doc = {
		readyState: 'loading',
		addEventListener: (t, f) => { (oyentes[t] = oyentes[t] || []).push(f); },
		createElement: () => ({style: {}}),
		getElementsByTagName: () => ({length: 42 + hijos.length}),
		body: {appendChild: n => hijos.push(n)}
	};
	const win = {location: {search: '?diag=1'}, document: doc, BASICO_T0: Date.now(), addEventListener: (t, f) => { oyentes[t] = [f]; }};
	const c = contexto({}, {window: win});
	const B = c.sb.BASICO;
	c.cargar('diag.js');
	let ocupada = false, respuesta = null;
	B.Cola = {ocupada: () => ocupada, correr: () => { ocupada = true; }};
	B.IA = {pedir: (p, cb) => cb({nivelUsado: 'HECHICERO', ms: 1234, muestras: 56, cortada: true, via: 'worker'})};
	B.nuevaPartida = () => ({});
	B.Imagenes = {cargadas: () => 3, memoria: () => 0.24};
	c.sb.Game = {VERSION: '010101.0101', Progreso: {alEventos: () => ({})}};
	oyentes.DOMContentLoaded[0]();
	oyentes.load[0]();
	ok(hijos.length === 1 && hijos[0].style.pointerEvents === 'none', 'un panel que no recibe toques');
	ok(c.cuadros.size === 0, 'en reposo, ni cuadros ni temporizadores');
	B.IA.pedir({}, r => { respuesta = r; });
	B.nuevaPartida();
	c.sb.Game.Progreso.alEventos();
	ok(respuesta && respuesta.ms === 1234, 'la respuesta de la IA llega igual');
	B.Cola.correr([], null);
	ok(c.cuadros.size === 1, 'muestrea mientras anima');
	c.cuadro(); c.cuadro(); c.cuadro();
	ocupada = false;
	c.cuadro();
	ok(c.cuadros.size === 0, 'deja de muestrear al acabar la animación');
	oyentes.touchend[0](); oyentes.click[0]();
	c.cuadro(); c.cuadro();
	ok(c.cuadros.size === 0, 'la medida del toque usa dos cuadros y termina');
	const t = hijos[0].textContent || '';
	ok(['010101.0101', 'carga: ', 'toque: ', 'HECHICERO 1234 ms, 56 muestras, cortada, worker', 'IA peor: 1234', 'nodos DOM: 42', 'imágenes: 3 (0.2 MB)',
		'partidas: 1 (1 terminadas)'].every(x => t.indexOf(x) >= 0) && !/toque: -/.test(t), 'el panel muestra los datos: ' + t.replace(/\n/g, ' | '));
}

// ---------------- basico/img al día
let img = 'al día';
try {
	execFileSync(process.execPath, [path.join(RAIZ, 'tools', 'basico_recursos.js'), '--comprobar'], {stdio: 'pipe'});
} catch (e) {
	img = 'NO al día';
	ok(false, 'tools/basico_recursos.js --comprobar: ' + String(e.stdout || e.message).trim().split('\n').slice(0, 4).join(' / '));
}

console.log('Modo básico (recursos): ' + (hechas - fallos.length) + ' OK, ' + fallos.length + ' fallos; basico/img ' + img);
fallos.forEach(f => console.log('  FALLO ' + f));
process.exitCode = fallos.length ? 1 : 0;
