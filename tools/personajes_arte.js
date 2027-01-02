// Índice de los personajes pintados de la Aventura: lee img/aventura/personajes y escribe js/datos/personajes_arte.js. Uso: npm run personajes
// La altura relativa (niños más bajos) sale de tools/arte/chatgpt/indicaciones_personajes.txt.
'use strict';
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), DIR = path.join(RAIZ, 'img/aventura/personajes'), SALIDA = path.join(RAIZ, 'js/datos/personajes_arte.js'), CARAS = path.join(RAIZ, 'img/aventura/caras');
/** Altura de los participantes del torneo (30-dic-2026): no están en las indicaciones porque salen de las imágenes que entregó Yei. */
const ALTURAS = {rugo: 1.02, lord_gideon: 1.1, lazuli: 1.04, valeria: 1.1, candy_pop: 1.02, ventisca: 1.08, rosalind: 1.04, ambar: 1.08, honey: 0.7, billy: 1.04, gideon_pod: 1, alistair: 1.06, rowan: 1.06, sparky: 0.94};
/** Los entrenadores del mundo (31-dic-2026), igual: diseños de Yei. */
Object.assign(ALTURAS, {hamish_bacon: 0.98, cedric: 1.04, cassandra: 1, coralie_fisher: 1.02, ruby_holloway: 1, locke: 1, belladonna_flamel: 1, thomas_vance: 1.1, rusty_hamish: 1.1, owen_smith: 1.06, nora_croft: 1, otis_boone: 1.02});
/** Quien espera en el camino de vuelta (diseño de Yei, 31-dic-2026): con más altura, la capucha queda bajo los botones en el celular. */
ALTURAS.encapuchado = 1;
/** Otros dibujos con un lienzo más alto que el retrato de siempre, a su misma escala: Ivo con Zenit en la mano, para que quepan las alas. */
const ALTO_DIBUJO = {ivo_sarn: {mano: 1.138}};
const EXPRESIONES = ['neutral', 'alegre', 'enojo', 'sorpresa', 'tristeza', 'duda'];
function indice() {
	const alturas = Object.assign({}, ALTURAS), por = {}, otros = {}, malos = [];
	fs.readFileSync(path.join(__dirname, 'arte/chatgpt/indicaciones_personajes.txt'), 'utf8').trim().split('\n').forEach(l => { const p = l.split('|'); alturas[p[0].trim()] = +p[1]; });
	(fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).sort().forEach(f => {
		const m = /^([a-z_]+)(?:-([a-z]+))?_([a-z]+)\.webp$/.exec(f), x = m && (m[2] ? (otros[m[1]] = otros[m[1]] || {}) : por);   // con guion, otro dibujo de la misma persona: ivo_sarn-pluma_neutral.webp
		if (!m || EXPRESIONES.indexOf(m[3]) < 0) { malos.push(f); return; }
		(x[m[2] || m[1]] = x[m[2] || m[1]] || []).push(m[3]);
	});
	const datos = {};
	Object.keys(por).sort().forEach(id => { datos[id] = { alto: alturas[id] || 1, e: EXPRESIONES.filter(e => por[id].indexOf(e) >= 0) }; if (fs.existsSync(path.join(CARAS, id + '.webp'))) datos[id].c = 1; if (otros[id]) { datos[id].v = {}; Object.keys(otros[id]).sort().forEach(o => { datos[id].v[o] = EXPRESIONES.filter(e => otros[id][o].indexOf(e) >= 0); }); if (ALTO_DIBUJO[id]) datos[id].h = ALTO_DIBUJO[id]; } });
	return { datos, malos };
}
function texto(datos) {
	return '// Generado por tools/personajes_arte.js (npm run personajes). No editar a mano.\n' +
		'// {id del NPC: {alto: altura relativa en pantalla, e: expresiones con imagen, c: 1 si tiene cara para el cuadro del torneo, v: otros dibujos suyos, {nombre: expresiones}, h: los que tienen otra altura}}; archivos: img/aventura/personajes/<id>_<expresión>.webp (o <id>-<nombre>_<expresión>.webp) e img/aventura/caras/<id>.webp\n' +
		'var Game = Game || {};\nGame.PERSONAJES_ARTE = {' + Object.keys(datos).map(id => '\n\t' + id + ': ' + JSON.stringify(datos[id])).join(',') + '\n};\n' +
		'/** Imagen de un NPC con esa expresión; si falta, la neutral; si no tiene ninguna, "". dibujo: otro retrato suyo ([dibujo: …] en el guion), que nunca vuelve al de siempre porque le falte una cara. */\n' +
		'Game.personajeArte = function (id, expresion, dibujo) {\n\tvar a = Game.PERSONAJES_ARTE[id], otro = dibujo && a && a.v && a.v[dibujo], caras;\n\tif (!a) return "";\n\tcaras = otro || a.e;\n' +
		'\tvar e = caras.indexOf(expresion) >= 0 ? expresion : caras.indexOf("neutral") >= 0 ? "neutral" : caras[0];\n' +
		'\treturn e ? "img/aventura/personajes/" + id + (otro ? "-" + dibujo : "") + "_" + e + ".webp" : "";\n};\n';
}
module.exports = { indice, texto, EXPRESIONES, SALIDA, DIR };
if (require.main === module) {
	const { datos, malos } = indice(); fs.writeFileSync(SALIDA, texto(datos));
	console.log('Personajes: ' + Object.keys(datos).length + ' con imagen, ' + Object.keys(datos).filter(i => datos[i].e.length === EXPRESIONES.length).length + ' con las seis expresiones' + (malos.length ? ' · nombres no válidos: ' + malos.join(', ') : ''));
}
