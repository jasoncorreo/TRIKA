// Índice de los personajes pintados de la Aventura: lee img/aventura/personajes y escribe js/datos/personajes_arte.js. Uso: npm run personajes
// La altura relativa (niños más bajos) sale de tools/arte/chatgpt/indicaciones_personajes.txt.
'use strict';
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), DIR = path.join(RAIZ, 'img/aventura/personajes'), SALIDA = path.join(RAIZ, 'js/datos/personajes_arte.js');
const EXPRESIONES = ['neutral', 'alegre', 'enojo', 'sorpresa', 'tristeza', 'duda'];
function indice() {
	const alturas = {}, por = {}, malos = [];
	fs.readFileSync(path.join(__dirname, 'arte/chatgpt/indicaciones_personajes.txt'), 'utf8').trim().split('\n').forEach(l => { const p = l.split('|'); alturas[p[0].trim()] = +p[1]; });
	(fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).sort().forEach(f => {
		const m = /^([a-z_]+)_([a-z]+)\.webp$/.exec(f);
		if (!m || EXPRESIONES.indexOf(m[2]) < 0) { malos.push(f); return; }
		(por[m[1]] = por[m[1]] || []).push(m[2]);
	});
	const datos = {};
	Object.keys(por).sort().forEach(id => { datos[id] = { alto: alturas[id] || 1, e: EXPRESIONES.filter(e => por[id].indexOf(e) >= 0) }; });
	return { datos, malos };
}
function texto(datos) {
	return '// Generado por tools/personajes_arte.js (npm run personajes). No editar a mano.\n' +
		'// {id del NPC: {alto: altura relativa en pantalla, e: expresiones con imagen}}; archivo: img/aventura/personajes/<id>_<expresión>.webp\n' +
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
