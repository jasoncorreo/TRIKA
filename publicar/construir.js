// Crea publicar/dist/ (lo que se sube): copia el juego, ofusca los .js propios, empaqueta el código legible y valida.
// La versión web de desarrollo no se toca. Uso: npm run construir   (desde publicar/)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), crypto = require('crypto');
const {execFileSync} = require('child_process');

const RAIZ = path.resolve(__dirname, '..'), DIST = path.join(__dirname, 'dist');
const COPIAR = ['index.html', 'styles.css', 'favicon.png', 'favicon-128.png', 'manifest.json', 'sw.js', 'LICENSE', 'CREDITOS.md', 'js', 'img', 'sounds', 'fonts', 'basico'];
const ZIP = 'codigo-fuente.zip';
const MAX_ARCHIVO = 25 * 1024 * 1024, MAX_ARCHIVOS = 20000;   // límites de Cloudflare Pages
const CABECERA = 'TRIKA · GPL v3 · código legible en /' + ZIP;
const AVISO_CREDITOS = 'El código fuente de esta versión, legible, está en /' + ZIP + ' (en esta misma dirección web).';
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');

// ---------- qué no puede salir nunca ----------
// material heredado que no es publicable (mismas exclusiones que .gitignore de la raíz)
const NO_PUBLICABLE = /^(sounds\/_original_ff8(\/|$)|sounds\/sound-[^/]*\.wav$|sounds\/bgm\.mp3$|img\/(card|bonus|rank|result|info-box|info-text)\.png$|img\/(frame|icon)-[^/]*\.png$)/;
const PRIVADO = /(^|\/)(CLAUDE(\.local)?\.md|\.claude|\.git|respaldos|node_modules|\.wrangler|\.env[^/]*|\.npmrc|\.dev\.vars|local\.properties|[^/]*\.(jks|keystore|p12|pem|key))(\/|$)|^(docs|historial)(\/|$)/i;

const esPropio = rel => /^(js|basico)\/.*\.js$/.test(rel) && !/^js\/lib\//.test(rel) && !/\.min\.js$/.test(rel);
const fallar = m => { throw new Error(m); };

/** Archivos de una carpeta (rutas relativas con /). `omitir(rel)` descarta archivos y carpetas enteras. */
function listar(base, omitir, rel) {
	const salida = [];
	for (const e of fs.readdirSync(path.join(base, rel || ''), {withFileTypes: true})) {
		const r = rel ? rel + '/' + e.name : e.name;
		if (omitir && omitir(r)) continue;
		if (e.isDirectory()) salida.push(...listar(base, omitir, r));
		else if (e.isFile()) salida.push(r);
	}
	return salida;
}

function copiar(rel, destino) {
	const d = path.join(destino, rel);
	fs.mkdirSync(path.dirname(d), {recursive: true});
	fs.copyFileSync(path.join(RAIZ, rel), d);
}

// ---------- ofuscado ----------
const BASE = {
	compact: true, simplify: true, target: 'browser', seed: 20261221, sourceMap: false, log: false,
	identifierNamesGenerator: 'hexadecimal', renameGlobals: false, renameProperties: false, transformObjectKeys: false,
	selfDefending: false, debugProtection: false, controlFlowFlattening: false, deadCodeInjection: false, disableConsoleOutput: false,
	numbersToExpressions: false, splitStrings: false, unicodeEscapeSequence: false, stringArray: false
};
// motor y gráfica: sin tabla de cadenas (la IA tiene límites de tiempo por jugada y el dibujo va a cada fotograma)
const MODERADO = Object.assign({}, BASE, {
	stringArray: true, stringArrayThreshold: 0.6, stringArrayEncoding: [], stringArrayShuffle: true, stringArrayRotate: true,
	stringArrayWrappersCount: 1, stringArrayIndexShift: true, stringArrayCallsTransform: false
});

/** Código publicado de un .js propio (también lo usa probar.js). `rel` = ruta desde la raíz, con /. */
function ofuscar(rel, codigo) {
	const derechos = (codigo.match(/Copyright[^\r\n]*/g) || []).filter(l => /\d{4}/.test(l));   // GPL: los avisos de autoría se conservan
	const cabecera = '/* ' + [CABECERA].concat(derechos.map(l => l.trim())).join(' · ') + ' */\n';
	// datos: las cartas (~1,5 MB) se publican tal cual; solo llevan la cabecera
	if (rel === 'js/datos/cartas.js' || /^basico\/datos\//.test(rel)) return cabecera + codigo;
	const ligero = /^(js\/(motor|grafica|datos)|basico)\//.test(rel);
	const prefijo = 't' + crypto.createHash('sha1').update(rel).digest('hex').slice(0, 6);   // tablas de cadenas sin choques entre archivos
	const opciones = Object.assign({}, ligero ? BASE : MODERADO, {identifiersPrefix: prefijo});
	const salida = require('javascript-obfuscator').obfuscate(codigo, opciones).getObfuscatedCode();
	return cabecera + salida + '\n';
}

/** Comprueba la sintaxis, que "use strict" sigue siendo la directiva del archivo y que no se ha pasado de ES5. */
function revisar(rel, antes, despues) {
	new vm.Script(despues, {filename: rel});
	const sinComentarios = s => s.replace(/^(\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*/, '');
	if (/^['"]use strict['"]/.test(sinComentarios(antes)) && !/^['"]use strict['"]/.test(sinComentarios(despues))) fallar(rel + ': se ha perdido "use strict"');
	const moderno = s => /(^|[;{}(])(const|let) [\w$]+=|=>\{/.test(s);
	if (rel !== 'js/datos/cartas.js' && !moderno(antes) && moderno(despues)) fallar(rel + ': el ofuscado ha introducido sintaxis posterior a ES5');
}

// ---------- código fuente legible (GPL v3) ----------
function archivosFuente() {
	const carpetas = {
		js: null, types: null, basico: null,
		test: r => /^test\/resultados(\/|$)/.test(r),
		publicar: r => /^publicar\/(node_modules|dist|\.wrangler)(\/|$)/.test(r),
		apk: r => /^apk\/(node_modules|www)(\/|$)|\/(build|\.gradle|\.idea|captures)(\/|$)|^apk\/android\/(app\/src\/main\/assets|capacitor-cordova-android-plugins)(\/|$)|\.(apk|aab|aar|dex|class|log|iml)$/.test(r)
	};
	const salida = ['index.html', 'styles.css', 'manifest.json', 'sw.js', 'package.json', 'LICENSE', 'README.md', 'CREDITOS.md'];
	for (const c in carpetas) salida.push(...listar(RAIZ, carpetas[c], c));
	salida.push(...fs.readdirSync(path.join(RAIZ, 'tools')).filter(n => n.endsWith('.js')).map(n => 'tools/' + n));
	// nunca imágenes, sonidos, fuentes tipográficas, claves ni nada privado
	return salida.filter(r => !PRIVADO.test(r) && !/\.(png|jpe?g|webp|gif|ico|svg|mp3|wav|ogg|m4a|ttf|otf|woff2?|zip)$/i.test(r));
}

function empaquetarFuente() {
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'trika-fuente-'));
	try {
		const lista = archivosFuente();
		for (const r of lista) {
			const texto = fs.readFileSync(path.join(RAIZ, r), 'utf8');
			if (/(storePassword|keyPassword)\s*[=: ]\s*['"]|-----BEGIN [A-Z ]*PRIVATE KEY-----[\r\n]/.test(texto)) fallar(r + ' parece contener una clave: no se empaqueta');
			copiar(r, temp);
		}
		const zip = path.join(DIST, ZIP);
		execFileSync(TAR, ['-a', '-c', '-f', zip, '-C', temp, ...fs.readdirSync(temp)]);
		const dentro = execFileSync(TAR, ['-t', '-f', zip], {encoding: 'utf8'}).split(/\r?\n/).filter(n => n && !n.endsWith('/'));
		if (dentro.length !== lista.length) fallar(ZIP + ': esperaba ' + lista.length + ' archivos y tiene ' + dentro.length);
		const malos = dentro.filter(n => PRIVADO.test(n));
		if (malos.length) fallar(ZIP + ' contiene material prohibido: ' + malos.join(', '));
		return dentro.length;
	} finally {
		fs.rmSync(temp, {recursive: true, force: true});
	}
}

// ---------- cabeceras y buscadores ----------
const HEADERS = [
	'/*', '  X-Robots-Tag: noindex, nofollow, noarchive', '  Referrer-Policy: no-referrer', '  X-Content-Type-Options: nosniff',
	'  Cache-Control: public, max-age=0, must-revalidate', '',
	'/img/*', '  ! Cache-Control', '  Cache-Control: public, max-age=86400', '',
	'/basico/img/*', '  ! Cache-Control', '  Cache-Control: public, max-age=86400', '',
	'/sounds/*', '  ! Cache-Control', '  Cache-Control: public, max-age=86400', ''
].join('\n');

function versionActual() {
	const m = /Game\.VERSION = "(\d{6}\.\d{4})"/.exec(fs.readFileSync(path.join(RAIZ, 'js/ajustes/version.js'), 'utf8'));
	return m ? m[1] : fallar('js/ajustes/version.js sin versión');
}

function validar() {
	const archivos = listar(DIST);
	if (archivos.length >= MAX_ARCHIVOS) fallar(archivos.length + ' archivos: Cloudflare admite menos de ' + MAX_ARCHIVOS);
	const grandes = archivos.map(r => [r, fs.statSync(path.join(DIST, r)).size]).filter(a => a[1] > MAX_ARCHIVO);
	if (grandes.length) fallar('archivos de más de 25 MiB (límite de Cloudflare):\n' + grandes.map(a => '  ' + a[0] + ' (' + (a[1] / 1048576).toFixed(1) + ' MiB)').join('\n'));
	const malos = archivos.filter(r => PRIVADO.test(r) || NO_PUBLICABLE.test(r));
	if (malos.length) fallar('material prohibido en dist: ' + malos.join(', '));
	const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8'), rotos = [];
	for (const m of html.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
		const u = m[1].split(/[?#]/)[0];
		if (u && !/^(https?:|data:|mailto:|\/\/)/.test(u) && !fs.existsSync(path.join(DIST, u))) rotos.push(u);
	}
	if (rotos.length) fallar('index.html apunta a archivos que no existen: ' + rotos.join(', '));
	return archivos;
}

function construir() {
	const inicio = Date.now(), version = versionActual();
	fs.rmSync(DIST, {recursive: true, force: true});   // carpeta generada: se rehace entera
	fs.mkdirSync(DIST, {recursive: true});
	for (const n of COPIAR) {
		if (fs.statSync(path.join(RAIZ, n)).isFile()) copiar(n, DIST);
		else listar(RAIZ, r => PRIVADO.test(r) || NO_PUBLICABLE.test(r), n).forEach(r => copiar(r, DIST));
	}

	// solo en la copia: dónde está el código fuente (pantalla Créditos) y que los buscadores no la indexen
	const creditos = fs.readFileSync(path.join(RAIZ, 'CREDITOS.md'), 'utf8'), conAviso = creditos.replace(/^(#[^\r\n]*\r?\n)/, '$1\n' + AVISO_CREDITOS + '\n');
	if (conAviso === creditos) fallar('CREDITOS.md no empieza por un encabezado');
	fs.writeFileSync(path.join(DIST, 'CREDITOS.md'), conAviso);
	const indice = path.join(DIST, 'index.html'), html = fs.readFileSync(indice, 'utf8');
	const conMeta = html.replace(/<meta charset="utf-8"\s*\/?>/i, '$&\n\t\t<meta name="robots" content="noindex" />');
	if (conMeta === html) fallar('index.html sin <meta charset="utf-8">');
	fs.writeFileSync(indice, conMeta);

	let antes = 0, despues = 0;
	for (const rel of listar(DIST, null, 'js').concat(listar(DIST, null, 'basico')).filter(esPropio)) {
		const original = fs.readFileSync(path.join(RAIZ, rel), 'utf8');
		const fuente = rel === 'js/datos/creditos.js' ? require(path.join(RAIZ, 'tools/creditos.js')).generar(conAviso) : original;
		const publicado = ofuscar(rel, fuente);
		revisar(rel, fuente, publicado);
		fs.writeFileSync(path.join(DIST, rel), publicado);
		antes += Buffer.byteLength(original); despues += Buffer.byteLength(publicado);
	}
	for (const rel of listar(DIST).filter(r => r.endsWith('.js'))) new vm.Script(fs.readFileSync(path.join(DIST, rel), 'utf8'), {filename: rel});

	const enZip = empaquetarFuente();
	fs.writeFileSync(path.join(DIST, '_headers'), HEADERS);
	fs.writeFileSync(path.join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
	const archivos = validar(), bytes = archivos.reduce((s, r) => s + fs.statSync(path.join(DIST, r)).size, 0);
	const MB = n => (n / 1048576).toFixed(2);
	console.log('dist lista: ver ' + version);
	console.log('Archivos: ' + archivos.length + ' · ' + MB(bytes) + ' MiB');
	console.log('JS propio: ' + MB(antes) + ' -> ' + MB(despues) + ' MiB');
	console.log(ZIP + ': ' + enZip + ' archivos, ' + MB(fs.statSync(path.join(DIST, ZIP)).size) + ' MiB');
	console.log('Tiempo: ' + ((Date.now() - inicio) / 1000).toFixed(1) + ' s');
	return {version};
}

module.exports = {construir, ofuscar, listar, versionActual, RAIZ, DIST};

if (require.main === module)
	try { construir(); } catch (e) { console.error('CONSTRUCCIÓN DETENIDA: ' + e.message); process.exit(1); }
