// Fondos pintados (js/grafica/ambiente.js): qué fondo toca, cambio con fundido, fases, final y opción apagada. Uso: node test/prueba_ambiente.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const raiz = path.join(__dirname, '..'), leer = r => fs.readFileSync(path.join(raiz, r), 'utf8');
let ok = 0;
const fallos = [];
function prueba(nombre, f) { try { f(); ok++; } catch (e) { fallos.push(nombre + ': ' + e.message); } }

function nodo() {
	const cl = new Set();
	return {style: {}, hidden: true, clases: cl, classList: {add: c => cl.add(c), remove: c => cl.delete(c)}};
}
/** Mundo mínimo: #ambiente con dos capas y un tablero; las imágenes cargan cuando la prueba lo dice. */
function mundo(fx) {
	const capas = [nodo(), nodo()], tablero = nodo(), e = nodo(), body = nodo(), imagenes = [];
	e.querySelectorAll = () => capas;
	e.querySelector = () => tablero;
	const sb = {Game: {settings: {FX: fx || {}}}, document: {body, getElementById: id => id === 'ambiente' ? e : null}, Math, Number, isFinite,
		Image: function() { imagenes.push(this); }};
	vm.createContext(sb);
	vm.runInContext(leer('js/grafica/ambiente.js'), sb);
	return {A: sb.Game.Ambiente, Game: sb.Game, e, capas, tablero, body, imagenes, cargar: () => imagenes[imagenes.length - 1].onload()};
}

prueba('la Aventura usa el fondo de cada lugar', () => {
	const m = mundo(), sb = {Game: {}};
	vm.createContext(sb);
	vm.runInContext(leer('js/datos/aventura.js'), sb);
	for (const lugar of Object.keys(sb.Game.AVENTURA.NODOS)) assert(m.A.LUGARES[lugar], 'sin fondo: ' + lugar);
	assert.strictEqual(m.A.elegir('cpu', 5, 'nexoN'), 'nexo');
});
prueba('sin lugar, sale de la semilla; Aprender, el tapete de siempre', () => {
	const m = mundo(), vistos = new Set();
	for (let s = 0; s < 40; s++) { vistos.add(m.A.elegir('red', s)); assert.strictEqual(m.A.elegir('red', s), m.A.elegir('cpu', s)); }
	assert.strictEqual(vistos.size, m.A.BATALLA.length);
	assert.strictEqual(m.A.elegir('tutorial', 3), 'basico');
	for (const rara of [undefined, NaN, -7, 1e12, 'x', Infinity]) assert(m.A.BATALLA.includes(m.A.elegir('cpu', rara)), String(rara));
});
prueba('existen los archivos de todos los fondos y el tablero', () => {
	const m = mundo(), ids = new Set(m.A.BATALLA.concat(Object.values(m.A.LUGARES), m.A.OTROS));   // BASICO no tiene archivo propio
	const faltan = [...ids].map(m.A.archivo).concat('img/tablero.webp').filter(r => !fs.existsSync(path.join(raiz, r)));
	for (const c of leer('styles.css').matchAll(/url\("(img\/fondos\/[^"]+)"\)/g)) if (!fs.existsSync(path.join(raiz, c[1]))) faltan.push(c[1]);
	assert.deepStrictEqual(faltan, []);
});
prueba('el cambio espera a que cargue y funde las dos capas; el tapete antiguo no se ve mientras tanto', () => {
	const m = mundo();
	m.A.poner('bosque');
	assert.strictEqual(m.e.hidden, false); assert(!m.capas[0].clases.has('ver'));
	m.cargar();
	assert.strictEqual(m.e.hidden, false);
	assert(m.capas[0].clases.has('ver') && /bosque\.jpg/.test(m.capas[0].style.backgroundImage));
	m.A.poner('fuego'); m.cargar();
	assert(!m.capas[0].clases.has('ver') && m.capas[1].clases.has('ver') && /fuego\.jpg/.test(m.capas[1].style.backgroundImage));
	m.A.poner('fuego');
	assert.strictEqual(m.imagenes.length, 2, 'el mismo fondo no se vuelve a pedir');
});
prueba('si se pide otro mientras carga, gana el último', () => {
	const m = mundo();
	m.A.poner('bosque'); const vieja = m.imagenes[0];
	m.A.poner('hielo'); m.cargar(); vieja.onload();
	assert(/hielo\.jpg/.test(m.capas[0].style.backgroundImage) && !m.capas[1].style.backgroundImage);
});
prueba('Aprender quita el paisaje; si el primer fondo falla vuelve el tapete, y si falla otro sigue el anterior', () => {
	const m = mundo();
	m.A.poner('bosque'); m.cargar(); m.Game.modo = 'tutorial'; m.A.partida(1);
	assert.strictEqual(m.e.hidden, true); assert.strictEqual(m.imagenes.length, 1); assert(!m.capas[0].clases.has('ver'));
	m.A.poner('fuego'); assert.strictEqual(m.e.hidden, false); m.imagenes[1].onerror(); assert.strictEqual(m.e.hidden, true);
	m.A.poner('hielo'); m.cargar(); m.A.poner('agua'); m.imagenes[3].onerror(); assert.strictEqual(m.e.hidden, false);
});
prueba('fases y final', () => {
	const m = mundo();
	m.A.fase(1); assert(m.e.clases.has('fase1'));
	m.A.fase(2); assert(m.e.clases.has('fase2') && !m.e.clases.has('fase1'));
	m.A.final('victoria'); assert(!m.e.clases.has('fase2')); assert.strictEqual(m.A.actual(), 'victoria');
	m.A.final('derrota'); assert.strictEqual(m.A.actual(), 'derrota');
	m.Game.modo = 'cpu'; m.Game.Aventura = {actual: 'veneno'};
	m.A.partida(3); assert.strictEqual(m.A.actual(), 'veneno');
	m.Game.modo = 'local';
	m.A.partida(3); assert.strictEqual(m.A.actual(), m.A.BATALLA[3], 'el lugar solo cuenta contra la CPU');
});
prueba('la opción apagada deja el tapete de siempre y encenderla lo recupera', () => {
	const m = mundo({FONDOS: false});
	m.A.setup(); m.A.partida(1);
	assert.strictEqual(m.imagenes.length, 0); assert(!m.body.clases.has('con-fondos'));
	m.Game.settings.FX.FONDOS = true; m.A.aplicar(); m.cargar();
	assert.strictEqual(m.e.hidden, false); assert(m.body.clases.has('con-fondos'));
	m.Game.settings.FX.FONDOS = false; m.A.aplicar();
	assert.strictEqual(m.e.hidden, true); assert(!m.body.clases.has('con-fondos'));
});
prueba('el tablero recortado mide lo mismo que el tapete', () => {
	const m = mundo();
	m.A.ajustar(900, 760);
	assert.strictEqual(m.tablero.style.backgroundSize, 'auto 900px'); assert.strictEqual(m.e.style.height, '760px');
});
prueba('index.html: la capa va detrás del lienzo y los fondos no van en el armazón de la PWA', () => {
	const h = leer('index.html');
	assert(h.indexOf('id="ambiente"') > 0 && h.indexOf('id="ambiente"') < h.indexOf('id="gameCanvas"'));
	assert(!/"img\/fondos\//.test(leer('sw.js').split('</generado>')[0]));
	assert(/img\\\/fondos/.test(leer('sw.js')));
});

for (const f of fallos) console.log('FALLO  ' + f);
console.log('AMBIENTE: ' + ok + ' OK, ' + fallos.length + ' fallos');
process.exit(fallos.length ? 1 : 0);
