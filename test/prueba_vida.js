// Efectos de los menús y la Aventura (js/grafica/vida.js): climas válidos, partículas y rayos dentro de su sitio, y nada con «Reducir efectos». Uso: node test/prueba_vida.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const leer = r => fs.readFileSync(path.join(__dirname, '..', r), 'utf8');
let ok = 0;
const fallos = [];
function prueba(nombre, f) { try { f(); ok++; } catch (e) { fallos.push(nombre + ': ' + e.message); } }
function mundo(vistas, reducido) {
	const el = {};
	for (const id of ['titulo', 'aventura', 'novela', 'tienda', 'mazos', 'album']) el[id] = {hidden: !vistas.includes(id)};
	const clases = new Set(), cuadros = [];
	const sb = {Game: {settings: {REDUCED_FX: !!reducido}}, Math, document: {getElementById: id => el[id] || null, body: {classList: {add: c => clases.add(c), remove: c => clases.delete(c)}}}, requestAnimationFrame: f => cuadros.push(f)};
	vm.createContext(sb);
	vm.runInContext(leer('js/grafica/vida.js'), sb);
	return {V: sb.Game.Vida, el, clases, cuadros, Game: sb.Game};
}
const V = mundo([]).V;

prueba('todos los climas usan tipos que existen y zonas dentro del mapa', () => {
	const revisa = (l, donde) => l.forEach(f => {
		if (f.t === 'brillo') assert([f.x, f.y, f.r, f.v].every(isFinite) && /^\d+,\d+,\d+$/.test(f.c), donde);
		else if (f.t === 'rayo') assert(f.z.length === 4 && f.cada[0] >= 3 && !(f.destello > 0.2), donde + ': rayo suave y espaciado');
		else assert(V.TIPOS[f.t] && f.n > 0, donde + ': ' + f.t);
	});
	for (const k in V.ESCENAS) revisa(V.ESCENAS[k], k);
	for (const k in V.MENUS) revisa(V.MENUS[k], k);
	for (const k in V.MAPAS) { revisa(V.MAPAS[k], k); V.MAPAS[k].forEach(f => f.z && assert(f.z[0] + f.z[2] <= 1540 && f.z[1] + f.z[3] <= 1030, k + ' ' + f.t)); }
	revisa(V.POR_DEFECTO, 'defecto');
	for (const k in V.DELANTE) assert(V.TIPOS[k], k);
});
prueba('el menú principal lleva pocas luces, todas blancas, que se encienden y se apagan', () => {
	assert.strictEqual(V.MENUS.titulo.map(f => f.t).join(), 'luces'); assert(V.MENUS.titulo[0].n <= 16);
	V.TIPOS.luces.c.forEach(c => { const n = c.split(',').map(Number); assert(Math.min(...n) >= 230, c); });
	const c = V.crear(V.MENUS.titulo, 1000, 1000, 1); let min = 1, max = 0;
	for (let i = 0; i < 600; i++) { V.mover(c, 0.1); c.p.forEach(p => { const a = V.alfa(p); assert(a >= 0 && a <= 1); min = Math.min(min, a); max = Math.max(max, a); }); }
	assert(min < 0.05 && max > 0.6);
});
prueba('60 s de cada clima: sin NaN, opacidad entre 0 y 1 y pocas partículas', () => {
	const todos = Object.values(V.ESCENAS).map(l => [l, 1000, 1000]).concat(Object.values(V.MAPAS).map(l => [l, 1536, 1024]));
	for (const [l, w, h] of todos) {
		const c = V.crear(l, w, h, 1);
		assert(c.p.length <= 260, 'demasiadas: ' + c.p.length);
		for (let i = 0; i < 600; i++) {
			V.mover(c, 0.1);
			for (const p of c.p) { const a = V.alfa(p); assert(isFinite(p.x + p.y + p.gx) && a >= 0 && a <= 1); }
			assert(c.destello <= 0.2);
		}
		if (c.rayos.length) assert(c.rayos.every(r => r.l.length === 4), 'en un minuto cae algún rayo');
	}
});
prueba('equipo lento: la mitad de partículas', () => {
	assert(V.crear(V.MAPAS.umbra, 1536, 1024, 0.5).p.length <= V.crear(V.MAPAS.umbra, 1536, 1024, 1).p.length * 0.6);
});
prueba('el rayo no se sale de su zona', () => {
	for (let i = 0; i < 200; i++) V.trazarRayo([100, 50, 200, 120]).forEach(r => r.forEach(q => assert(q[0] >= 100 && q[0] <= 300 && q[1] >= 50 && q[1] <= 170)));
});
prueba('se anima solo la pantalla de arriba; nada en la partida, Mazos o Álbum', () => {
	const q = (...l) => mundo(l).V.pantalla();
	assert.deepStrictEqual([q('titulo'), q('titulo', 'aventura'), q('aventura', 'novela'), q('aventura', 'tienda'), q('titulo', 'mazos'), q('titulo', 'album'), q()], ['titulo', 'aventura', 'novela', 'tienda', '', '', '']);
	const m = mundo([]); m.V.revisar(); assert.strictEqual(m.cuadros.length, 0, 'sin pantalla no hay bucle');
	const t = mundo(['titulo']); t.V.revisar(); t.V.revisar(); assert.strictEqual(t.cuadros.length, 1, 'un solo bucle'); assert(t.clases.has('con-vida'));
});
prueba('con «Reducir efectos» no hay bucle ni movimiento', () => {
	const m = mundo(['titulo'], true); m.clases.add('con-vida'); m.V.revisar();
	assert.strictEqual(m.cuadros.length, 0); assert(!m.clases.has('con-vida'));
	m.V.CSS.split('\n').filter(l => l.includes('animation:')).forEach(l => assert(l.startsWith('.con-vida '), l));
});
prueba('el juego lo carga', () => { assert(leer('index.html').includes('js/grafica/vida.js')); assert(leer('js/juego/inicio.js').includes('Game.Vida.setup()')); });

if (fallos.length) { console.log('FALLAS (vida):\n  ' + fallos.join('\n  ')); process.exit(1); }
console.log('Efectos de menús y Aventura: ' + ok + ' pruebas OK');
