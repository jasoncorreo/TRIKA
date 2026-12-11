// Versión de la compilación: js/ajustes/version.js tiene "DDMMAA.HHMM" válida, está registrada en docs/VERSIONES.md y el juego la muestra.
// Uso: node test/prueba_version.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.join(__dirname, '..');
if (process.env.TRIKA_COMPILANDO) { console.log('Versión: omitida (tools/compilar.js la comprueba después de poner la versión nueva)'); process.exit(0); }
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
const sb = {Game: {}, window: {addEventListener() {}}, document: {getElementById: () => null}};
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(raiz, 'js/ajustes/version.js'), 'utf8'), sb);
const v = sb.Game.VERSION;
prueba('js/ajustes/version.js tiene una versión DDMMAA.HHMM válida', () => {
	const m = /^(\d\d)(\d\d)(\d\d)\.(\d\d)(\d\d)$/.exec(v || '');
	if (!m) throw new Error('versión con formato inválido: ' + v);
	const [d, mes, , h, min] = m.slice(1).map(Number);
	if (d < 1 || d > 31 || mes < 1 || mes > 12 || h > 23 || min > 59) throw new Error('fecha u hora imposible: ' + v);
});
prueba('la versión está registrada en docs/VERSIONES.md (la más nueva arriba)', () => {
	const reg = fs.readFileSync(path.join(raiz, 'docs/VERSIONES.md'), 'utf8');
	const filas = reg.split('\n').filter(l => /^\| \d{6}\.\d{4} \|/.test(l));
	if (!filas.length || filas[0].indexOf('| ' + v + ' |') !== 0) throw new Error('la primera fila no es ' + v);
});
prueba('index.html carga js/ajustes/version.js y tiene el texto #version', () => {
	const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
	if (!/src="js\/ajustes\/version\.js"/.test(html) || !/id="version"/.test(html)) throw new Error('falta js/ajustes/version.js o #version en index.html');
	if (html.indexOf('js/ajustes/version.js') < html.indexOf('js/juego/main.js')) throw new Error('js/ajustes/version.js debe cargarse después de js/juego/main.js (define Game)');
});
console.log('Versión: ' + ok + ' pruebas OK' + (fallas ? ', ' + fallas + ' fallidas' : '') + ' (ver ' + v + ')');
process.exit(fallas ? 1 : 0);
