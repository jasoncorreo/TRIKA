// Compilación registrada de TRIKA. Uso: npm run compilar -- "qué cambió"
//  0. iguala las criaturas, vínculos, habilidades y mazos hechos con la base TRIKA (npm run base), si está disponible;
//  1. corre las pruebas (npm test); si alguna falla, NO hay versión nueva y nada se registra;
//  2. pone la versión "ver DDMMAA.HHMM" (hora de Costa Rica) en js/ajustes/version.js; la muestra el juego abajo a la derecha;
//  3. añade una fila a docs/VERSIONES.md (versión, fecha y hora, qué cambió, resultado de las pruebas).
// Nunca edites js/ajustes/version.js a mano: sale de aquí. Opción --sin-pruebas solo para emergencias (queda anotado).
'use strict';
const fs = require('fs'), path = require('path'), {spawnSync} = require('child_process');
const raiz = path.join(__dirname, '..');
const args = process.argv.slice(2);
const sinPruebas = args.includes('--sin-pruebas');
const desc = args.filter(a => a !== '--sin-pruebas').join(' ').trim();
if (!desc) { console.error('Falta la descripción: npm run compilar -- "qué cambió"'); process.exit(2); }

/** Partes de la fecha y hora de ahora en Costa Rica (America/Costa_Rica). */
function ahora(zona) {
	const p = {};
	for (const x of new Intl.DateTimeFormat('es-CR', {timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
		hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date()))
		p[x.type] = x.value;
	return p;
}

// criaturas, vínculos, habilidades y mazos hechos al día con la base TRIKA (solo lectura). Sin la base se compila con lo último sincronizado;
// si la base tiene datos que no cuadran, no hay versión nueva.
const rb = spawnSync(process.execPath, [path.join(raiz, 'tools/creadores/traer_base.js')], {cwd: raiz, encoding: 'utf8'});
console.log(((rb.stdout || '') + (rb.stderr || '')).trim());
if (rb.status === 2) console.log('AVISO: se compila con los datos de la última sincronización.');
else if (rb.status !== 0) { console.error('El juego y la base no se pudieron igualar: no hay versión nueva.'); process.exit(1); }

// índice de las ilustraciones (img/cards/####-Nombre.png -> js/datos/imagenes_cartas.js) al día antes de probar
const ri = spawnSync(process.execPath, [path.join(raiz, 'tools/imagenes_cartas.js')], {cwd: raiz, encoding: 'utf8'});
console.log((ri.stdout || '').trim() || (ri.stderr || '').trim());
if (ri.status !== 0) { console.error('No se pudo generar js/datos/imagenes_cartas.js.'); process.exit(1); }

// pantalla Créditos (CREDITOS.md -> js/datos/creditos.js) al día antes de probar
const rc = spawnSync(process.execPath, [path.join(raiz, 'tools/creditos.js')], {cwd: raiz, encoding: 'utf8'});
console.log((rc.stdout || '').trim() || (rc.stderr || '').trim());
if (rc.status !== 0) { console.error('No se pudo generar js/datos/creditos.js.'); process.exit(1); }

// novela de la Aventura (aventura/ -> js/datos/escenas.js y npcs.js) y personajes pintados (img/aventura/personajes -> js/datos/personajes_arte.js)
['escenas', 'personajes_arte'].forEach(n => {
	const r = spawnSync(process.execPath, [path.join(raiz, 'tools/' + n + '.js')], {cwd: raiz, encoding: 'utf8'});
	console.log((r.stdout || '').trim() || (r.stderr || '').trim());
	if (r.status !== 0) { console.error('No se pudo ejecutar tools/' + n + '.js.'); process.exit(1); }
});

// lista de pistas de música (sounds/musica/ -> js/datos/musica.js) al día antes de probar
const rm = spawnSync(process.execPath, [path.join(raiz, 'tools/musica.js')], {cwd: raiz, encoding: 'utf8'});
console.log((rm.stdout || '').trim() || (rm.stderr || '').trim());
if (rm.status !== 0) { console.error('No se pudo generar js/datos/musica.js.'); process.exit(1); }

let pruebas = 'omitidas (--sin-pruebas)';
if (!sinPruebas) {
	console.log('Corriendo npm test...');
	const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['test'], {cwd: raiz, encoding: 'utf8', shell: process.platform === 'win32',
		env: Object.assign({}, process.env, {TRIKA_COMPILANDO: '1'})});   // test/prueba_version.js se corre después de poner la versión
	const salida = (r.stdout || '') + (r.stderr || '');
	if (r.status !== 0) {
		console.log(salida.split('\n').filter(l => /FALLA|ANOMAL|ERROR|fallidas/.test(l)).join('\n'));
		console.error('Las pruebas fallaron: no hay versión nueva ni registro.');
		process.exit(1);
	}
	const cuentas = [...salida.matchAll(/(\d+) pruebas correctas/g)].map(m => m[1]);
	const num = (re) => { const m = salida.match(re); return m ? m[1] : '?'; };
	pruebas = 'reglas ' + (cuentas[0] || '?') + ' · IA ' + (cuentas[1] || '?') + ' · sonidos ' + (cuentas[2] || '?') +
		' · creador ' + num(/Creador de mazos: (\d+) pruebas OK/) + ' · humo ' + num(/partidas (\d+) \(/) + ' partidas, ' +
		num(/anomalías (\d+)/) + ' anomalías';
}

const p = ahora('America/Costa_Rica');
const version = p.day + p.month + p.year.slice(2) + '.' + p.hour + p.minute;
const fecha = p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute;
// si sw.js no se puede poner al día se deja todo como estaba: no hay versión a medias
const previos = ['js/ajustes/version.js', 'sw.js'].map(f => [path.join(raiz, f), fs.readFileSync(path.join(raiz, f))]);
fs.writeFileSync(path.join(raiz, 'js/ajustes/version.js'),
	'"use strict";\n\n' +
	'// Versión de la compilación (la escribe tools/compilar.js: no editar a mano). Formato DDMMAA.HHMM, hora de Costa Rica.\n' +
	'// Registro de todas las compilaciones: docs/VERSIONES.md\n' +
	'Game.VERSION = "' + version + '";\n' +
	'Game.VERSION_FECHA = "' + fecha + '";\n\n' +
	'/** Muestra "ver DDMMAA.HHMM" en el texto pequeño de la esquina inferior derecha (#version de index.html). */\n' +
	'(function() {\n' +
	'\tfunction poner() { var el = document.getElementById("version"); if (el) { el.textContent = "ver " + Game.VERSION; el.title = "Compilación del " + Game.VERSION_FECHA + " (docs/VERSIONES.md)"; } }\n' +
	'\tif (typeof window !== "undefined" && window.addEventListener) window.addEventListener("load", poner, false);\n' +
	'})();\n');

// service worker (PWA): versión, huella de los medios y lista de precache
for (const extra of [[], ['--comprobar']]) {
	const rs = spawnSync(process.execPath, [path.join(raiz, 'tools/pwa.js'), ...extra], {cwd: raiz, encoding: 'utf8'});
	console.log(((rs.stdout || '') + (rs.stderr || '')).trim());
	if (rs.status !== 0) {
		for (const [f, datos] of previos) fs.writeFileSync(f, datos);
		console.error('No se pudo poner al día sw.js (tools/pwa.js): no hay versión nueva.');
		process.exit(1);
	}
}

const reg = path.join(raiz, 'docs/VERSIONES.md');
if (!fs.existsSync(reg))
	fs.writeFileSync(reg, '# TRIKA — Registro de compilaciones\n\n' +
		'Cada compilación queda aquí (la más nueva arriba). Se hace con `npm run compilar -- "qué cambió"`: corre todas las pruebas y, solo si pasan, ' +
		'pone la versión en `js/ajustes/version.js` (el juego la muestra abajo a la derecha como «ver DDMMAA.HHMM», hora de Costa Rica) y añade la fila.\n\n' +
		'| Versión | Fecha y hora (Costa Rica) | Qué cambió | Pruebas |\n|---|---|---|---|\n');
let txt = fs.readFileSync(reg, 'utf8');
const fila = '| ' + version + ' | ' + fecha + ' | ' + desc.replace(/\|/g, '/') + ' | ' + pruebas + ' |\n';
const cab = '|---|---|---|---|\n';
const i = txt.indexOf(cab);
txt = (i >= 0) ? txt.slice(0, i + cab.length) + fila + txt.slice(i + cab.length) : txt + fila;
fs.writeFileSync(reg, txt);
const rv = spawnSync(process.execPath, [path.join(raiz, 'test/prueba_version.js')], {cwd: raiz, encoding: 'utf8'});
process.stdout.write(rv.stdout || '');
if (rv.status !== 0) { console.error('La prueba de la versión falló (revisa js/ajustes/version.js y docs/VERSIONES.md).'); process.exit(1); }
console.log('Compilación registrada: ver ' + version + '  (' + fecha + ')');
console.log('Pruebas: ' + pruebas);
