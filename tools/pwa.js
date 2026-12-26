// Pone al día la parte generada de sw.js: VERSION (js/ajustes/version.js), HUELLA_MEDIOS y PRECACHE. Uso: npm run pwa
// PRECACHE se deduce de los archivos (index.html, styles.css, manifest.json, images.js, basico/...). Lo llama tools/compilar.js.
// Opción --comprobar: no escribe; sale 1 si sw.js no está al día o falta algún archivo de la lista.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const RAIZ = path.join(__dirname, '..');
const INICIO = '// <generado por tools/pwa.js', FIN = '// </generado>';
const MEDIOS = ['img/cards', 'img/fondos', 'img/aventura', 'sounds', 'basico/img/c'];

const leer = (raiz, r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const existe = (raiz, r) => fs.existsSync(path.join(raiz, r));
const sinComentariosHtml = s => s.replace(/<!--[\s\S]*?-->/g, '');
const local = u => u && !/^(https?:|data:|mailto:|\/\/|#)/.test(u);
const limpia = u => u.split(/[?#]/)[0].replace(/^\.\//, '');

/** Archivos de una carpeta, recursivo (rutas con /). */
function listar(raiz, carpeta) {
	const salida = [];
	if (!existe(raiz, carpeta)) return salida;
	for (const e of fs.readdirSync(path.join(raiz, carpeta), {withFileTypes: true})) {
		const r = carpeta + '/' + e.name;
		if (e.isDirectory()) salida.push(...listar(raiz, r));
		else if (e.isFile()) salida.push(r);
	}
	return salida;
}

/** Lista ordenada de rutas del armazón (tal como van en la dirección). */
function precache(raiz) {
	const s = new Set(), css = [];
	const poner = r => { if (!/^img\/fondos\//.test(r)) s.add(r); };   // los fondos pintados se bajan al usarlos (caché de medios)
	const html = sinComentariosHtml(leer(raiz, 'index.html'));
	const scripts = [];
	for (const m of html.matchAll(/\s(src|href)="([^"]*)"/g)) {
		if (!local(m[2])) continue;
		const r = limpia(m[2]);
		poner(r);
		if (r.endsWith('.js')) scripts.push(r);
		if (r.endsWith('.css')) css.push(r);
	}
	['index.html', 'styles.css', 'manifest.json'].forEach(poner);

	// literales "img/x.png" y scripts bajo demanda ("js/red/peerjs.min.js") citados por el juego
	const imagenes = t => { for (const m of t.matchAll(/(?:["']|url\()(img\/(?!cards\/)[\w\-./]+\.(?:png|jpe?g|webp|svg|gif))/g)) poner(m[1]); };
	imagenes(html);
	for (const f of scripts) {
		if (/^js\/(lib|datos)\//.test(f) || !existe(raiz, f)) continue;
		const texto = leer(raiz, f);
		imagenes(texto);
		for (const m of texto.matchAll(/["'](js\/[\w\-./]+\.js)["']/g)) poner(m[1]);
	}
	// las que jaws carga por nombre (Game.Image.addAssets)
	const lista = /addAssets:[\s\S]*?var files = \[([\s\S]*?)\]/.exec(leer(raiz, 'js/grafica/images.js'));
	if (!lista) throw new Error('js/grafica/images.js: no encuentro la lista de addAssets');
	for (const m of lista[1].matchAll(/"([^"]+)"/g)) poner('img/' + m[1] + '.png');
	// fuentes e imágenes de las hojas de estilo
	for (const f of new Set(css.concat('styles.css')))
		for (const m of leer(raiz, f).matchAll(/url\(\s*["']?([^"')]+)/g)) if (local(m[1])) poner(limpia(m[1]));
	// carta por defecto (Game.DEFAULT_CARD_IMAGE: la 0000 del índice o img/cards/0.png)
	const cero = /^\s*0:\s*("(?:[^"\\]|\\.)*")/m.exec(leer(raiz, 'js/datos/imagenes_cartas.js'));
	poner(cero ? 'img/cards/' + encodeURIComponent(JSON.parse(cero[1])) : 'img/cards/0.png');
	// iconos del manifest
	if (existe(raiz, 'manifest.json'))
		for (const i of JSON.parse(leer(raiz, 'manifest.json')).icons || []) poner(limpia(i.src));
	// Modo básico: su armazón (no las miniaturas basico/img/c)
	if (existe(raiz, 'basico/index.html')) {
		poner('basico/index.html');
		if (existe(raiz, 'basico/img/reverso.jpg')) poner('basico/img/reverso.jpg');
		const de = u => { if (local(u)) poner(path.posix.join('basico', limpia(u))); };
		for (const m of sinComentariosHtml(leer(raiz, 'basico/index.html')).replace(/<script>[\s\S]*?<\/script>/g, '').matchAll(/\s(?:src|href)="([^"]*)"/g)) de(m[1]);
		const propios = listar(raiz, 'basico/js').concat(listar(raiz, 'basico/datos'));
		propios.forEach(poner);
		for (const f of propios.filter(r => !/^basico\/datos\//.test(r)))
			for (const m of leer(raiz, f).matchAll(/["'](img\/[\w\-./]+\.(?:png|jpe?g|webp|svg|gif))["']/g)) de(m[1]);
		for (const f of fs.readdirSync(path.join(raiz, 'basico')).filter(n => n.endsWith('.css'))) {
			poner('basico/' + f);
			for (const m of leer(raiz, 'basico/' + f).matchAll(/url\(\s*["']?([^"')]+)/g)) de(m[1]);
		}
	}
	return [...s].sort();
}

/** Hash corto del nombre y contenido de los archivos pesados. */
function huellaMedios(raiz) {
	const h = crypto.createHash('sha1');
	const archivos = [].concat(...MEDIOS.map(c => listar(raiz, c)))
		.filter(r => /\.(png|jpe?g|webp|wav|mp3|ogg|m4a)$/i.test(r) && !/^sounds\/(_original_ff8\/|sound-|bgm\.mp3$)/.test(r)).sort();
	for (const r of archivos) {
		const datos = fs.readFileSync(path.join(raiz, r));
		h.update(r + '\0' + datos.length + '\0');
		h.update(datos);
	}
	return h.digest('hex').slice(0, 12);
}

function version(raiz) {
	const m = /Game\.VERSION = "(\d{6}\.\d{4})"/.exec(leer(raiz, 'js/ajustes/version.js'));
	if (!m) throw new Error('js/ajustes/version.js sin versión');
	return m[1];
}

/** Texto que debe tener sw.js (con sus mismos fines de línea). `opc.sinHuella` conserva la huella actual. */
function generar(raiz, opc) {
	const actual = leer(raiz, 'sw.js'), eol = actual.includes('\r\n') ? '\r\n' : '\n';
	const i = actual.indexOf(INICIO), j = actual.indexOf(FIN);
	if (i < 0 || j < i) throw new Error('sw.js: faltan las marcas de la parte generada');
	const lista = precache(raiz);
	const vieja = /var HUELLA_MEDIOS = "([^"]*)"/.exec(actual);
	const huella = opc && opc.sinHuella && vieja ? vieja[1] : huellaMedios(raiz);
	const v = version(raiz);
	const bloque = [
		INICIO + ' (npm run pwa): no editar a mano>',
		'var VERSION = "' + v + '";',
		'var HUELLA_MEDIOS = "' + huella + '";',
		'var PRECACHE = [',
		lista.map(r => '\t' + JSON.stringify(r)).join(',' + eol),
		'];'
	].join(eol) + eol;
	return {texto: actual.slice(0, i) + bloque + actual.slice(j), actual, lista, version: v, huella,
		faltan: lista.filter(r => !existe(raiz, decodeURIComponent(r)))};
}

module.exports = {generar, precache, huellaMedios, listar, RAIZ};

if (require.main === module) {
	try {
		const g = generar(RAIZ);
		const bytes = g.lista.filter(r => !g.faltan.includes(r)).reduce((t, r) => t + fs.statSync(path.join(RAIZ, decodeURIComponent(r))).size, 0);
		const resumen = 'ver ' + g.version + ' · medios ' + g.huella + ' · precache ' + g.lista.length + ' archivos, ' + (bytes / 1048576).toFixed(2) + ' MB';
		if (g.faltan.length) {
			console.error('PWA: faltan archivos del precache: ' + g.faltan.join(', '));
			process.exitCode = 1;
		}
		if (process.argv.includes('--comprobar')) {
			if (g.texto !== g.actual) { console.error('PWA: sw.js no está al día (npm run pwa).'); process.exitCode = 1; }
			else if (!g.faltan.length) console.log('PWA al día: ' + resumen);
		} else {
			fs.writeFileSync(path.join(RAIZ, 'sw.js'), g.texto);
			console.log('sw.js: ' + resumen);
		}
	} catch (e) {
		console.error('PWA: ' + e.message);
		process.exit(1);
	}
}
