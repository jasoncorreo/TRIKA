// Genera js/datos/musica.js (Game.MUSICA_ARCHIVOS) desde sounds/musica/. Uso: npm run musica   (también lo corre npm run compilar)
// El juego se abre con doble clic (file://) y no puede listar carpetas: por eso la lista se incrusta.
// Nombres: partida = calma1.<ext>, ... (tranquila, al empezar) y bgm1.<ext>, ... (moderada); menú = menu1.<ext>, ... ; intensa (poca vida) = intensa1.<ext>, ... ; final = victoria1.<ext>, derrota1.<ext>, ... ; solo en las escenas y lugares de la Historia, nunca en las partidas = escena1.<ext>, ... (ext: wav, mp3 u ogg). Se ordenan por número.
'use strict';
const fs = require('fs'), path = require('path');

const PATRON = /^(bgm|calma|menu|intensa|victoria|derrota|escena)(\d+)\.(wav|mp3|ogg)$/i;

/** {partida: [...], menu: [...]} con las rutas «sounds/musica/xxx» de los nombres dados (ignora los que no siguen el patrón). */
function clasificar(nombres) {
	const g = {partida: [], calma: [], menu: [], intensa: [], victoria: [], derrota: [], escena: []};
	nombres.forEach(function(n) {
		const m = PATRON.exec(n);
		if (m) g[m[1].toLowerCase() === 'bgm' ? 'partida' : m[1].toLowerCase()].push({n: Number(m[2]), ruta: 'sounds/musica/' + n});
	});
	const ordena = function(a) { return a.sort(function(x, y) { return x.n - y.n || (x.ruta < y.ruta ? -1 : 1); }).map(function(e) { return e.ruta; }); };
	return {partida: ordena(g.partida), calma: ordena(g.calma), menu: ordena(g.menu), intensa: ordena(g.intensa), victoria: ordena(g.victoria), derrota: ordena(g.derrota), escena: ordena(g.escena)};
}

/** Lee una carpeta (si no existe, listas vacías). */
function listar(dir) {
	let nombres = [];
	try { nombres = fs.readdirSync(dir); } catch (e) { nombres = []; }
	return clasificar(nombres);
}

/** Contenido de js/datos/musica.js (LF, sin BOM). */
function generar(listas) {
	return '// GENERADO por tools/musica.js (npm run musica) desde sounds/musica/: no editar a mano.\n' +
		'Game.MUSICA_ARCHIVOS = {partida: ' + JSON.stringify(listas.partida) + ', calma: ' + JSON.stringify(listas.calma || []) + ', menu: ' + JSON.stringify(listas.menu) + ', intensa: ' + JSON.stringify(listas.intensa || []) +
		', victoria: ' + JSON.stringify(listas.victoria || []) + ', derrota: ' + JSON.stringify(listas.derrota || []) + ', escena: ' + JSON.stringify(listas.escena || []) + '};\n';
}

/**
 * Sonido de los lugares y gestos de voz (js/sonido/ambiente_sonoro.js): sounds/ambiente/<lugar>.<ext> y sounds/voces/<timbre>-<gesto>-<n>.<ext>.
 * @return {{ambiente: Object<string, string>, voces: Object<string, string[]>}} listas vacías si no hay carpetas (silencio)
 */
function listarMundo(sonidos) {
	const leer = c => { try { return fs.readdirSync(path.join(sonidos, c)).sort(); } catch (e) { return []; } }, r = {ambiente: {}, voces: {}};
	leer('ambiente').forEach(n => { const m = /^([a-z_]+)\.(mp3|ogg|wav)$/.exec(n); if (m) r.ambiente[m[1]] = 'sounds/ambiente/' + n; });
	leer('voces').forEach(n => { const m = /^([a-z]+-[a-z]+)-\d+\.(mp3|ogg|wav)$/.exec(n); if (m) (r.voces[m[1]] = r.voces[m[1]] || []).push('sounds/voces/' + n); });
	return r;
}
function generarMundo(l) {
	return '// GENERADO por tools/musica.js (npm run musica) desde sounds/ambiente/ y sounds/voces/: no editar a mano. Vacío = silencio.\n' +
		'Game.SONIDO_LUGARES = ' + JSON.stringify(l, null, '\t') + ';\n';
}

module.exports = {clasificar, listar, generar, listarMundo, generarMundo};

if (require.main === module) {
	const raiz = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..');
	const l = listar(path.join(raiz, 'sounds', 'musica'));
	fs.mkdirSync(path.join(raiz, 'js', 'datos'), {recursive: true});
	fs.writeFileSync(path.join(raiz, 'js', 'datos', 'musica.js'), generar(l), 'utf8');
	const mundo = listarMundo(path.join(raiz, 'sounds'));
	fs.writeFileSync(path.join(raiz, 'js', 'datos', 'sonido_lugares.js'), generarMundo(mundo), 'utf8');
	console.log('Lugares y voces: js/datos/sonido_lugares.js generado (' + Object.keys(mundo.ambiente).length + ' lugares, ' + Object.keys(mundo.voces).length + ' grupos de gestos).');
	console.log('Música: js/datos/musica.js generado (' + l.partida.length + ' moderadas, ' + l.calma.length + ' tranquilas de partida, ' + l.menu.length + ' de menú, ' + l.intensa.length + ' intensas, ' + l.victoria.length + ' de victoria, ' + l.derrota.length + ' de derrota, ' + l.escena.length + ' de escenas).');
}
