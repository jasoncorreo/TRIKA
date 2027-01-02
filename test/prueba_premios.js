// Invocador → Premios (js/interfaz/premios.js; Yei, 1-ene-2027): lo ganado en la Historia, a la vista fuera del mapa y sin adelantar lo que falta.
// Uso: node test/prueba_premios.js
'use strict';
const path = require('path'), t = require('./entorno.js')(path.join(__dirname, '..')), G = t.global('Game'), A = G.Aventura, P = G.Premios;
let ok = 0, mal = 0; const al = {};
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
G.__ls = {getItem: k => (k in al ? al[k] : null), setItem: (k, v) => { al[k] = String(v); }, removeItem: k => { delete al[k]; }}; t.global('window.localStorage = Game.__ls');
const html = s => { P.seccion = s; return P.htmlPantalla(A.leer()); }, SEC = P.SECCIONES.map(x => x[0]);

prueba('sin nada ganado: ni secciones ni botón en Invocador, y sin nombrar nada por descubrir; cada sección sale con su primera cosa', () => {
	for (const s of SEC) cierto(html(s).indexOf('pr-vacio') > 0 && !/data-av="seccion"/.test(html(s)), s); cierto(!P.hay());
	const v = A.vacio(), sec = () => P.secciones(v).map(x => x[0]); eq(sec(), []); v.adornos = ['caj_marea']; eq(sec(), ['fundas']); v.album.f = ['cronica']; v.titulos = ['x']; eq(sec(), ['fundas', 'albumes', 'hazanas']); v.codice = [G.CODICE[0].id]; v.medallas = {duelos: 1}; eq(sec(), ['trofeos', 'medallas', 'fundas', 'albumes', 'hazanas']);
	const todo = SEC.map(html).join(''); cierto(!/Vista|\?\?\?|av-codice|sombra|data-av="historia"|Ir a la Historia/.test(todo), 'ni piezas vistas, ni siluetas, ni botón a la Historia'); G.CODICE.forEach(p => cierto(todo.indexOf(p.nombre) < 0, p.nombre)); G.BAZAR.adornos.forEach(a => cierto(todo.indexOf('>' + a.nombre + '<') < 0, a.nombre));
});
prueba('con todo: piezas, títulos, adornos, álbumes, hazañas y objetos', () => {
	G.Banco.premios();
	const v = A.leer(), T = html('trofeos'); G.CODICE.forEach(p => cierto(T.indexOf(G.Tutorial.esc(p.nombre)) > 0, p.nombre)); v.titulos.forEach(x => cierto(html('hazanas').indexOf(x) > 0, x));
	const F = html('fundas'); G.BAZAR.adornos.forEach(a => cierto(F.indexOf(G.Tutorial.esc(a.nombre)) > 0, a.nombre)); cierto(/Álbum de personajes/.test(html('albumes')) && /Mentores/.test(html('albumes')), 'los dos álbumes');
	cierto(html('hazanas').indexOf('pr-vacio') < 0 && html('objetos').indexOf('pr-vacio') < 0);
});
prueba('cartas: las que dio la Historia, con quién las dio', () => {
	G.Banco.saltar(5, 'abierta'); const h = html('cartas'); cierto(P.cartas().length >= 4, 'cartas: ' + P.cartas().length); cierto(h.indexOf('pr-vacio') < 0 && /<img [^>]*src="/.test(h));
});
prueba('nunca totales, cuántas faltan ni rarezas reservadas', () => {
	G.Banco.premios(); for (const s of SEC) { const h = html(s).replace(/<[^>]+>/g, ' '); cierto(!/\b\d+ ?(\/|de) ?\d+\b|faltan? \d|h[ií]per ?rar|legendaria/i.test(h), s + ': ' + (/\b\d+ ?(\/|de) ?\d+\b/.exec(h) || '')); }
});
prueba('index.html: el botón en Invocador y su pantalla', () => {
	const x = require('fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'); cierto(x.split('id="titulo-invocador"')[1].split('id="titulo-opciones"')[0].indexOf('data-premios') > 0 && x.indexOf('id="premios"') > 0);
});
prueba('«Borrar progreso» lo vacía todo: premios, álbum, cajas y mazos', () => {
	G.Banco.premios(); G.Banco.volver(); G.Mazos._almacen = G.__ls; const v = A.leer(); v.codice = [G.CODICE[0].id]; v.adornos = ['caj_marea']; v.album.c = 2; v.medallas = {duelos: 1}; A.guardar(v); G.Mazos.guardar('Mío', [1, 2]); G.Mazos.fijarActivoNombre('Mío');
	cierto(html('trofeos').indexOf(G.CODICE[0].nombre) > 0 && G.Mazos.tope() === 3); G.Progreso.borrar(); for (const s of SEC) cierto(html(s).indexOf('pr-vacio') > 0, s); cierto(!P.hay()); cierto(G.Mazos.listar().length === 0 && !G.Mazos.activo() && G.Mazos.tope() === 1 && G.Mazos.cajas().length === 1, 'mazos y cajas');
});
console.log('Premios: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : '')); process.exit(mal ? 1 : 0);
