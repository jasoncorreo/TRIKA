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
const EXPRESIONES = ['neutral', 'alegre', 'enojo', 'sorpresa', 'tristeza', 'duda'];
function indice() {
	const alturas = Object.assign({}, ALTURAS), por = {}, malos = [];
	fs.readFileSync(path.join(__dirname, 'arte/chatgpt/indicaciones_personajes.txt'), 'utf8').trim().split('\n').forEach(l => { const p = l.split('|'); alturas[p[0].trim()] = +p[1]; });
	(fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).sort().forEach(f => {
		const m = /^([a-z_]+)_([a-z]+)\.webp$/.exec(f);
		if (!m || EXPRESIONES.indexOf(m[2]) < 0) { malos.push(f); return; }
		(por[m[1]] = por[m[1]] || []).push(m[2]);
	});
	const datos = {};
	Object.keys(por).sort().forEach(id => { datos[id] = { alto: alturas[id] || 1, e: EXPRESIONES.filter(e => por[id].indexOf(e) >= 0) }; if (fs.existsSync(path.join(CARAS, id + '.webp'))) datos[id].c = 1; });
	return { datos, malos };
}
function texto(datos) {
	return '// Generado por tools/personajes_arte.js (npm run personajes). No editar a mano.\n' +
		'// {id del NPC: {alto: altura relativa en pantalla, e: expresiones con imagen, c: 1 si tiene cara para el cuadro del torneo}}; archivos: img/aventura/personajes/<id>_<expresión>.webp e img/aventura/caras/<id>.webp\n' +
		'var Game = Game || {};\nGame.PERSONAJES_ARTE = {' + Object.keys(datos).map(id => '\n\t' + id + ': ' + JSON.stringify(datos[id])).join(',') + '\n};\n' +
		'/** Imagen de un NPC con esa expresión; si falta, la neutral; si no tiene ninguna, "". */\n' +
		'Game.personajeArte = function (id, expresion) {\n\tvar a = Game.PERSONAJES_ARTE[id];\n\tif (!a) return "";\n' +
		'\tvar e = a.e.indexOf(expresion) >= 0 ? expresion : a.e.indexOf("neutral") >= 0 ? "neutral" : a.e[0];\n' +
		'\treturn e ? "img/aventura/personajes/" + id + "_" + e + ".webp" : "";\n};\n';
}
module.exports = { indice, texto, EXPRESIONES, SALIDA, DIR };
if (require.main === module) {
	const { datos, malos } = indice(); fs.writeFileSync(SALIDA, texto(datos));
	console.log('Personajes: ' + Object.keys(datos).length + ' con imagen, ' + Object.keys(datos).filter(i => datos[i].e.length === EXPRESIONES.length).length + ' con las seis expresiones' + (malos.length ? ' · nombres no válidos: ' + malos.join(', ') : ''));
}
