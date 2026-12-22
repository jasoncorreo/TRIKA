// Demuestra que el juego ofuscado (publicar/dist) funciona igual: copia dist + test/ a una carpeta temporal con la misma estructura y
// corre allí las pruebas existentes (4 a la vez); después compara el tiempo y las decisiones de la IA legible y la ofuscada.
// Uso: npm run probar   (desde publicar/, después de npm run construir)
//
// Dos adaptaciones, solo en la copia temporal (no se excluye ninguna de las pruebas pedidas):
//  1. test/entorno.js engancha main.js editando su texto y evalúa nombres de variables locales de Game, que el ofuscado renombra.
//     Aquí main.js se ofusca con las mismas opciones pero con un «gancho» añadido (accesos por nombre a esas variables) y entorno.js
//     evalúa a través de él. Lo probado es, por tanto, el main.js publicado más ese gancho.
//  2. Unas pocas comprobaciones miran el texto del código fuente (no el comportamiento): esas leen la copia legible (js_legible/) o,
//     en central, identifican el temporizador por su duración.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const {spawn, execFileSync} = require('child_process');
const {ofuscar, listar, versionActual, RAIZ, DIST} = require('./construir.js');

const PRUEBAS = ['reglas', 'ia', 'niveles', 'repeticiones', ['humo', '3'], 'mazos', 'menu', 'tutorial', 'tutorial_ui', 'red', 'pila_mano', 'nfc', 'lector', 'historial', 'progreso', 'pista', 'mis_estadisticas', 'transporte', 'central', 'creador'];
const A_LA_VEZ = 4;
// comprobaciones que dependen del texto del código fuente: [prueba, texto que lee, texto equivalente sobre la copia legible]
const TEXTO_FUENTE = [
	['prueba_ia.js', "'js/ajustes/settings.js'", "'js_legible/ajustes/settings.js'"],
	['prueba_reglas.js', "'js/motor/engine.js'), 'utf8').includes", "'js_legible/motor/engine.js'), 'utf8').includes"],
	['prueba_menu.js', "'js/ajustes/settings.js'", "'js_legible/ajustes/settings.js'"],
	['prueba_menu.js', "'js/juego/inicio.js'", "'js_legible/juego/inicio.js'"],
	['prueba_menu.js', "'js/datos/creditos.js'", "'js_legible/datos/creditos.js'"],
	['prueba_creador.js', "'js/datos/deck1.js'), 'utf8')", "'js_legible/datos/deck1.js'), 'utf8')"],
	['prueba_creador.js', "'js/datos/deck' + n + '.js'", "'js_legible/datos/deck' + n + '.js'"],
	// central reconoce el temporizador de envío por el texto de su función; aquí, por su duración (30000 = Central.ESPERA, el único que no cuenta)
	['prueba_central.js', '(ms < 30000 || /enviar/.test(f))', '(ms !== 30000)'],
	['prueba_central.js', ' && /enviar/.test(x.f)', '']
];

function sustituir(archivo, buscar, poner) {
	const texto = fs.readFileSync(archivo, 'utf8');
	if (texto.indexOf(buscar) < 0) throw new Error(path.basename(archivo) + ' ha cambiado: no se encuentra «' + buscar + '» (revisar publicar/probar.js)');
	fs.writeFileSync(archivo, texto.split(buscar).join(poner));
}

/** Variables y funciones locales de function Game() (no las de sus funciones internas). */
function localesDeGame(codigo) {
	const arbol = require('acorn').parse(codigo, {ecmaVersion: 'latest', sourceType: 'script'});
	const juego = arbol.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'Game');
	if (!juego) throw new Error('main.js sin function Game()');
	const nombres = new Set();
	(function recorrer(n) {
		if (!n || typeof n.type !== 'string') return;
		if (n.type === 'FunctionDeclaration') { nombres.add(n.id.name); return; }
		if (/Function/.test(n.type)) return;
		if (n.type === 'VariableDeclarator') nombres.add(n.id.name);
		for (const k in n) [].concat(n[k]).forEach(h => { if (h && typeof h === 'object') recorrer(h); });
	})(juego.body);
	return [...nombres];
}

function preparar(temp) {
	const copiar = (desde, a, filtro) => fs.cpSync(desde, path.join(temp, a), {recursive: true, filter: filtro});
	for (const n of ['js', 'img', 'index.html', 'styles.css']) copiar(path.join(DIST, n), n);
	copiar(path.join(RAIZ, 'CREDITOS.md'), 'CREDITOS.md');
	copiar(path.join(RAIZ, 'js'), 'js_legible');
	copiar(path.join(RAIZ, 'test'), 'test', o => !/[\\/]test[\\/]resultados$/.test(o));
	copiar(path.join(RAIZ, 'tools'), 'tools', o => fs.statSync(o).isDirectory() ? /[\\/](tools|creadores|servidor)$/.test(o) : /\.(js|gs|html)$/.test(o));

	for (const [prueba, buscar, poner] of TEXTO_FUENTE) sustituir(path.join(temp, 'test', prueba), buscar, poner);

	const main = fs.readFileSync(path.join(RAIZ, 'js/juego/main.js'), 'utf8'), marca = 'this.setup = function() {';
	const gancho = 'this.__gancho = {' + localesDeGame(main).map(n => 'get ' + n + '() { return ' + n + '; }, set ' + n + '(v) { ' + n + ' = v; }').join(', ') + '};\n\t';
	if (main.indexOf(marca) < 0) throw new Error('main.js sin «' + marca + '»');
	fs.writeFileSync(path.join(temp, 'js/juego/main.js'), ofuscar('js/juego/main.js', main.replace(marca, () => gancho + marca + ' this.__eval = __evaluarCon.bind(this, this.__gancho);')));

	const entorno = path.join(temp, 'test/entorno.js');
	sustituir(entorno, "if (f === 'js/juego/main.js')", 'if (false)');
	// el evaluador va en el entorno (sin ofuscar) y el main.js de prueba lo enlaza en setup(): vale también para los Game que crean las pruebas
	sustituir(entorno, 'vm.createContext(sb);', "vm.createContext(sb);\n\tvm.runInContext('function __evaluarCon(__g, __c) { with (__g) { return eval(__c); } }', sb);");
}

function correr(temp, prueba) {
	const [nombre, ...args] = [].concat(prueba), inicio = Date.now();
	return new Promise(resolver => {
		let salida = '';
		const p = spawn(process.execPath, [path.join(temp, 'test', 'prueba_' + nombre + '.js'), ...args], {cwd: temp});
		p.stdout.on('data', d => salida += d);
		p.stderr.on('data', d => salida += d);
		p.on('close', codigo => resolver({nombre, codigo, salida: salida.trim().split(/\r?\n/), s: (Date.now() - inicio) / 1000}));
	});
}

async function pruebas(temp) {
	const cola = PRUEBAS.slice(), fallos = [];
	await Promise.all(Array.from({length: A_LA_VEZ}, async () => {
		while (cola.length) {
			const r = await correr(temp, cola.shift());
			console.log((r.codigo === 0 ? 'OK    ' : 'FALLA ') + r.nombre + ' (' + r.s.toFixed(0) + ' s): ' + r.salida[r.salida.length - 1].slice(0, 150));
			if (r.codigo !== 0) fallos.push(r);
		}
	}));
	for (const r of fallos) console.log('\n--- ' + r.nombre + ' ---\n' + r.salida.slice(-30).join('\n').slice(0, 4000));
	return fallos.map(r => r.nombre);
}

// ---------- tiempo de la IA (un proceso por versión, para que no compartan el compilador) ----------
function medir(raiz) {
	const t = require(path.join(raiz, 'test/motor.js'))(), {jugarPartida, crearPartida} = require(path.join(raiz, 'test/partida_ia.js'));
	const {Engine, Game} = t, defecto = JSON.parse(JSON.stringify(Engine.DEFAULT_RULES));
	for (const k of Object.keys(defecto)) Game[k] = defecto[k];
	Game.START_AUCTION = false;
	Game.CARDS_TO_WIN = Game.START_LIFE;
	Game.NIVELES_IA.HECHICERO.limiteMs = 60000;   // sin corte por tiempo: las dos versiones hacen el mismo trabajo
	const estados = [];
	for (const semilla of [21, 22, 23, 24])
		for (const k of [3, 6, 9]) {
			const s = crearPartida(t, semilla);
			jugarPartida(t, s, 'BALANCED', 'BALANCED');
			let cuenta = 0;
			const corte = s.history.findIndex(a => a.type === 'endTurn' && ++cuenta === k);
			if (corte >= 0) estados.push(Engine.replay({rules: Game, seed: semilla, catalog: Game.CARTAS}, s.history.slice(0, corte + 1)).state);
		}
	const decidir = s => {
		const me = s.turn, side = Engine.side(s, me), other = Engine.side(s, !me), a = t.createAI('HECHICERO', side.hand, s.board, s.elements);
		a.update(Game.CARDS_TO_WIN - Engine.life(s, !me), Game.CARDS_TO_WIN - Engine.life(s, me), side.mana, other.mana, side.deck.length,
			{graveyard: side.graveyard, exhumes: s.exhumes, cardBonus: Engine.firstCardBonus(s, me), mods: Engine.turnModifiers(s, me), thisLife: Engine.life(s, me), thatLife: Engine.life(s, !me), state: s});
		return [a.nextCard && a.nextCard.uid, a.nextPosition, a.banish.map(c => c.uid), a.exhume.map(c => c.uid)];
	};
	estados.forEach(decidir);   // calentamiento
	const inicio = process.hrtime.bigint(), decisiones = [];
	for (let i = 0; i < 3; i++) estados.forEach(s => decisiones.push(decidir(s)));
	return {ms: Number(process.hrtime.bigint() - inicio) / 1e6, n: decisiones.length, firma: JSON.stringify(decisiones)};
}

function compararIA(temp) {
	const hijo = raiz => JSON.parse(execFileSync(process.execPath, [__filename, '--medir', raiz], {encoding: 'utf8', maxBuffer: 1 << 24}).trim().split('\n').pop());
	const legible = [], ofuscada = [];
	for (let i = 0; i < 3; i++) { legible.push(hijo(RAIZ)); ofuscada.push(hijo(temp)); }
	const mejor = l => Math.min(...l.map(r => r.ms)), a = mejor(legible), b = mejor(ofuscada);
	const iguales = legible.concat(ofuscada).every(r => r.firma === legible[0].firma);
	const dif = 100 * (b - a) / a;
	console.log('IA Hechicero (' + legible[0].n + ' decisiones): legible ' + a.toFixed(0) + ' ms, ofuscada ' + b.toFixed(0) + ' ms (' + (dif >= 0 ? '+' : '') + dif.toFixed(1) +
		' %); decisiones ' + (iguales ? 'idénticas' : 'DISTINTAS'));
	return iguales;
}

async function probar() {
	const version = versionActual(), publicada = path.join(DIST, 'js/ajustes/version.js');
	if (!fs.existsSync(publicada) || listar(DIST, null, 'js').length === 0) throw new Error('no hay publicar/dist: ejecuta antes npm run construir');
	if (fs.statSync(publicada).mtimeMs < fs.statSync(path.join(RAIZ, 'js/ajustes/version.js')).mtimeMs) throw new Error('publicar/dist es anterior a la versión ' + version + ': ejecuta npm run construir');
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'trika-probar-')), inicio = Date.now();
	try {
		preparar(temp);
		const fallos = await pruebas(temp);
		if (fallos.length) throw new Error('fallan con el juego ofuscado: ' + fallos.join(', '));
		if (!compararIA(temp)) throw new Error('la IA ofuscada no decide lo mismo que la legible');
		console.log(PRUEBAS.length + ' pruebas correctas con el juego ofuscado (' + ((Date.now() - inicio) / 1000).toFixed(0) + ' s)');
	} finally {
		fs.rmSync(temp, {recursive: true, force: true});
	}
}

if (process.argv[2] === '--medir')
	console.log(JSON.stringify(medir(process.argv[3])));
else if (require.main === module)
	probar().catch(e => { console.error('PRUEBAS DETENIDAS: ' + e.message); process.exit(1); });
module.exports = {probar};
