// Genera js/datos/creditos.js (Game.CREDITOS_MD) desde CREDITOS.md. Uso: npm run creditos   (también lo corre npm run compilar)
// El juego se abre con doble clic (file://) y no puede leer CREDITOS.md con fetch: por eso se incrusta como cadena.
'use strict';
const fs = require('fs'), path = require('path');

/** Contenido de js/datos/creditos.js para un markdown. */
function generar(md) {
	const texto = md.replace(/^\s*/, function(s) { return s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s; }).replace(/\r\n?/g, '\n');
	return '// GENERADO por tools/creditos.js (npm run creditos) desde CREDITOS.md: no editar a mano.\n' +
		'Game.CREDITOS_MD = ' + JSON.stringify(texto).split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029') + ';\n';
}

module.exports = {generar};

if (require.main === module) {
	const raiz = path.join(__dirname, '..');
	const md = fs.readFileSync(path.join(raiz, 'CREDITOS.md'), 'utf8');
	fs.writeFileSync(path.join(raiz, 'js/datos/creditos.js'), generar(md), 'utf8');
	console.log('Créditos: js/datos/creditos.js generado desde CREDITOS.md (' + md.length + ' caracteres).');
}
