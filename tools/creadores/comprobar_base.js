// ¿Son iguales la base TRIKA, el juego de esta carpeta y el juego publicado? No escribe nada (ni en la base).
// Uso: npm run consistencia            Salida: 0 todo igual; 1 hay diferencias o algo no se pudo comprobar.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./traer_base.js');
const RAIZ = path.join(__dirname, '../..'), SITIO = 'https://jasoncorreo.github.io/TRIKA/';
const PUBLICADOS = ['js/datos/criaturas.js', 'js/datos/habilidades.js', 'js/datos/cartas.js', 'js/motor/vinculos.js', 'js/ajustes/version.js'];
const igualar = t => t.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const local = n => fs.existsSync(path.join(RAIZ, n)) ? igualar(fs.readFileSync(path.join(RAIZ, n), 'utf8')) : null;

(async function() {
	let mal = false;
	const decir = (titulo, lista, arreglo) => {
		console.log((lista.length ? 'DISTINTO  ' : 'IGUAL     ') + titulo);
		lista.slice(0, 20).forEach(x => console.log('            ' + x));
		if (lista.length) { mal = true; console.log('            Para igualarlos: ' + arreglo); }
	};
	try {
		const p = T.preparar(T.leerBase());
		console.log('Base TRIKA: ' + p.resumen);
		decir('base y juego local', p.errores.concat(Object.keys(p.archivos).filter(n => local(n) !== igualar(p.archivos[n]))), p.errores.length ? 'corrige esos datos en la base' : 'npm run base');
	} catch (e) { mal = true; console.log('SIN COMPROBAR  base y juego local: ' + e.message); }
	try {
		const distintos = [];
		for (const n of PUBLICADOS) {
			const r = await fetch(SITIO + n + '?x=' + Date.now(), {signal: AbortSignal.timeout(30000)});
			if (r.status === 404) distintos.push(n + ' (no está publicado)');
			else if (!r.ok) throw new Error(n + ': respuesta ' + r.status);
			else if (igualar(await r.text()) !== local(n)) distintos.push(n);
		}
		decir('juego local y publicado', distintos, 'compilar y publicar en GitHub');
	} catch (e) { mal = true; console.log('SIN COMPROBAR  juego local y publicado: ' + e.message); }
	process.exitCode = mal ? 1 : 0;
})();
