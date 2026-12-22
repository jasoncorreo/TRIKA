// Índice de las ilustraciones de las cartas. Uso: npm run imagenes   (también lo corre npm run compilar)
// Lee img/cards/ y escribe js/datos/imagenes_cartas.js (Game.CARD_IMAGES = {id: "archivo"}), que el juego carga.
// El navegador no puede listar carpetas (index.html se abre con doble clic, file://): por eso hace falta este índice.
// Formato de nombre: ####-Nombre.png  (el número antes del primer guion es el id de la criatura, 0 a 10000; ceros a la
// izquierda permitidos: 0057-Dragon.png = criatura 57). 0 = imagen por defecto. Solo PNG (.png o .PNG).
// Se ignoran (con aviso) los archivos que no siguen el formato o con id fuera de rango; si dos archivos tienen el mismo id
// gana el primero en orden alfabético. img/cards/0.png (sin nombre) sigue valiendo como imagen por defecto de respaldo.
'use strict';
const fs = require('fs'), path = require('path');

const MAX_ID = 10000;
const PATRON = /^(\d{1,5})-(.+)\.png$/i;

/**
 * Indexa una lista de nombres de archivo.
 * @param {string[]} nombres
 * @return {{mapa: Object<string,string>, ignorados: string[], repetidos: string[]}}
 */
function indexar(nombres) {
	const mapa = {}, ignorados = [], repetidos = [];
	for (const n of nombres.slice().sort()) {
		const m = PATRON.exec(n);
		if (!m) { if (n !== '0.png') ignorados.push(n); continue; }
		const id = parseInt(m[1], 10);
		if (id < 0 || id > MAX_ID || !m[2].trim()) { ignorados.push(n); continue; }
		if (mapa[id] !== undefined) { repetidos.push(n + ' (id ' + id + ' ya es ' + mapa[id] + ')'); continue; }
		mapa[id] = n;
	}
	return {mapa, ignorados, repetidos};
}

/** Contenido de js/datos/imagenes_cartas.js para un mapa. */
function generar(mapa) {
	const ids = Object.keys(mapa).map(Number).sort((a, b) => a - b);
	return '// GENERADO por tools/imagenes_cartas.js (npm run imagenes): no editar a mano.\n' +
		'// Ilustraciones de img/cards/ con formato ####-Nombre.png: id de criatura -> archivo. ' + ids.length + ' imagen(es).\n' +
		'Game.CARD_IMAGES = {' + ids.map(id => '\n\t' + id + ': ' + JSON.stringify(mapa[id])).join(',') + (ids.length ? '\n' : '') + '};\n';
}

module.exports = {indexar, generar, PATRON, MAX_ID};

if (require.main === module) {
	const raiz = path.join(__dirname, '..');
	const dir = path.join(raiz, 'img/cards');
	const nombres = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => fs.statSync(path.join(dir, n)).isFile()) : [];
	const {mapa, ignorados, repetidos} = indexar(nombres);
	const bytes = Object.values(mapa).reduce((s, n) => s + fs.statSync(path.join(dir, n)).size, 0);
	fs.writeFileSync(path.join(raiz, 'js/datos/imagenes_cartas.js'), generar(mapa));
	console.log('Imágenes de cartas: ' + Object.keys(mapa).length + ' indexadas (' + (bytes / 1048576).toFixed(1) + ' MB)' +
		(ignorados.length ? ' | ignoradas (formato ####-Nombre.png, id 0-' + MAX_ID + '): ' + ignorados.join(', ') : '') +
		(repetidos.length ? ' | id repetido: ' + repetidos.join(', ') : ''));
}
