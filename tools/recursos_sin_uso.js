// Recursos sin uso: lista los archivos de img/ (sin img/cards/), sounds/ y fonts/ y busca dónde se nombran.
// Uso: npm run recursos [-- --mover] [-- --raiz <carpeta>]
// Categorías: juego (lo nombra index.html, styles.css o js/) | herramientas (solo tools/ o test/) | sin referencias | revisar
// (el nombre solo aparece como prefijo de una ruta construida o de forma dudosa). Además, una lista fija de «sin uso efectivo»
// (se cargan pero no se dibujan) que --mover también retira. --mover mueve «sin referencias» y «sin uso efectivo» a
// respaldos/limpieza_AAAA-MM-DD/<misma ruta>; nunca toca fonts/. Sin --mover no cambia nada.
'use strict';
const fs = require('fs'), path = require('path');

const SIN_USO_EFECTIVO = ['img/info-box.png', 'img/info-text.png'];
const NUNCA_MOVER = p => p.indexOf('fonts/') === 0;

function listar(dir, recursivo, base, salida) {
	if (!fs.existsSync(dir)) return salida;
	for (const n of fs.readdirSync(dir)) {
		const ruta = path.join(dir, n), rel = base ? base + '/' + n : n;
		const st = fs.statSync(ruta);
		if (st.isDirectory()) { if (recursivo) listar(ruta, true, rel, salida); }
		else salida.push(rel);
	}
	return salida;
}

/** Archivos de texto a revisar: [{rel, juego, texto}] */
function fuentes(raiz) {
	const res = [];
	const add = (rel, juego) => { try { res.push({rel, juego, texto: fs.readFileSync(path.join(raiz, rel), 'utf8')}); } catch (e) { /* ilegible: se omite */ } };
	for (const f of ['index.html', 'styles.css']) if (fs.existsSync(path.join(raiz, f))) add(f, true);
	const omitirJuego = ['js/datos/cartas.js', 'js/datos/creditos.js'];
	for (const f of listar(path.join(raiz, 'js'), true, 'js', []))
		if (/\.js$/.test(f) && f.indexOf('js/lib/') !== 0 && omitirJuego.indexOf(f) < 0) add(f, true);
	for (const f of listar(path.join(raiz, 'tools'), true, 'tools', []))
		if (/\.(js|py|html)$/.test(f) && f !== 'tools/recursos_sin_uso.js') add(f, false);
	for (const f of listar(path.join(raiz, 'test'), true, 'test', []))
		if (/\.js$/.test(f) && f.indexOf('test/resultados/') !== 0) add(f, false);
	return res;
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Clasifica un recurso (ruta relativa) contra las fuentes. */
function clasificar(rel, srcs) {
	const base = rel.split('/').pop(), sinExt = base.replace(/\.[^.]+$/, '');
	// 1) nombre literal con extensión, o sin extensión como componente de ruta / cadena entera
	const reExt = new RegExp('(^|[^\\w.-])' + esc(base) + '(?![\\w-])');
	const reSin = new RegExp('(["\'`/])' + esc(sinExt) + '(["\'`.]|$)');
	// 2) prefijo (hasta el último guion bajo/medio o sin los dígitos finales) en una cadena que se construye
	const prefijos = [];
	const sinDig = sinExt.replace(/\d+$/, '');
	if (sinDig !== sinExt && sinDig.length >= 3) prefijos.push(sinDig);
	const m = /^(.*[-_])[^-_]*$/.exec(sinExt);
	if (m && m[1].length >= 3 && prefijos.indexOf(m[1]) < 0) prefijos.push(m[1]);
	const reCons = prefijos.map(p => new RegExp('(["\'`/])' + esc(p) + '(["\'`]\\s*\\+|\\$\\{)'));
	const reSuelto = prefijos.filter(p => p.length >= 4).map(p => new RegExp(esc(p)));
	let juego = false, herr = false, dudoso = false;
	for (const s of srcs) {
		const directo = reExt.test(s.texto) || reSin.test(s.texto) || reCons.some(r => r.test(s.texto));
		if (directo) { if (s.juego) juego = true; else herr = true; }
		else if (reSuelto.some(r => r.test(s.texto))) dudoso = true;
	}
	if (juego) return 'juego';
	if (herr) return 'herramientas';
	return dudoso ? 'revisar' : 'sin referencias';
}

function analizar(raiz) {
	const srcs = fuentes(raiz);
	const recursos = []
		.concat(listar(path.join(raiz, 'img'), false, 'img', []))
		.concat(listar(path.join(raiz, 'sounds'), true, 'sounds', []))
		.concat(listar(path.join(raiz, 'fonts'), true, 'fonts', []));
	const cats = {'juego': [], 'herramientas': [], 'sin referencias': [], 'revisar': [], 'sin uso efectivo': []};
	for (const r of recursos) {
		if (SIN_USO_EFECTIVO.indexOf(r) >= 0) { cats['sin uso efectivo'].push(r); continue; }
		cats[clasificar(r, srcs)].push(r);
	}
	return {cats, total: recursos.length};
}

function fechaLocal() {
	const d = new Date(), p = n => (n < 10 ? '0' : '') + n;
	return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function mover(raiz, rutas) {
	const dest = path.join(raiz, 'respaldos', 'limpieza_' + fechaLocal()), movidos = [];
	for (const rel of rutas) {
		if (NUNCA_MOVER(rel)) continue;
		const origen = path.join(raiz, rel), destino = path.join(dest, rel);
		if (!fs.existsSync(origen)) continue;
		fs.mkdirSync(path.dirname(destino), {recursive: true});
		fs.renameSync(origen, destino);
		movidos.push(rel);
	}
	return {dest, movidos};
}

module.exports = {analizar, clasificar, mover, SIN_USO_EFECTIVO};

if (require.main === module) {
	const args = process.argv.slice(2);
	const i = args.indexOf('--raiz');
	const raiz = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : path.join(__dirname, '..'));
	const {cats, total} = analizar(raiz);
	console.log('Recursos de ' + raiz + ' (' + total + ' archivos; img/cards no se revisa)');
	console.log('categoría'.padEnd(18) + 'archivos');
	for (const c of Object.keys(cats)) console.log(c.padEnd(18) + cats[c].length);
	for (const c of ['herramientas', 'sin referencias', 'revisar', 'sin uso efectivo'])
		if (cats[c].length) console.log('\n' + c + ':\n  ' + cats[c].join('\n  '));
	if (args.indexOf('--mover') >= 0) {
		const r = mover(raiz, cats['sin referencias'].concat(cats['sin uso efectivo']));
		console.log('\nMovidos a ' + r.dest + ' (' + r.movidos.length + '):' + (r.movidos.length ? '\n  ' + r.movidos.join('\n  ') : ''));
	} else if (cats['sin referencias'].length + cats['sin uso efectivo'].length)
		console.log('\n(Sin --mover no se toca nada.)');
}
