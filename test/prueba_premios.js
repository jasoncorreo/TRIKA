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

prueba('sin nada ganado: cada sección lo dice, sin nombrar nada por descubrir', () => {
	for (const s of SEC) cierto(html(s).indexOf('pr-vacio') > 0 || s === 'albumes', s);
	const todo = SEC.map(html).join(''); G.CODICE.forEach(p => cierto(todo.indexOf(p.nombre) < 0, p.nombre)); G.BAZAR.adornos.forEach(a => cierto(todo.indexOf('>' + a.nombre + '<') < 0, a.nombre));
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
console.log('Premios: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : '')); process.exit(mal ? 1 : 0);
