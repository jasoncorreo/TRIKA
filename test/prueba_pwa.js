// PWA: sw.js y js/interfaz/pwa.js (ES5), manifest e iconos, lista de precache y service worker y página simulados. Uso: node test/prueba_pwa.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const herramienta = require('../tools/pwa.js');
const RAIZ = path.join(__dirname, '..');
const leer = r => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const BASE = 'https://ejemplo.test/TRIKA/';
let ok = 0, fallas = 0;
const pruebas = [];
const prueba = (nombre, fn) => pruebas.push([nombre, fn]);
const igual = (a, b, q) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((q || '') + ' esperaba ' + JSON.stringify(b) + ' y es ' + JSON.stringify(a)); };
const cierto = (v, q) => { if (!v) throw new Error(q || 'falso'); };
const respiro = () => new Promise(r => setTimeout(r, 5));

// ---------------------------------------------------------------- archivos

prueba('sw.js y js/interfaz/pwa.js son ES5', () => {
	for (const f of ['sw.js', 'js/interfaz/pwa.js']) {
		const s = leer(f).replace(/\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/[^\n]*/g, '""');
		cierto(!/=>|`|(^|[^.\w$])(const|let|class|async|await)\s/.test(s), f + ' usa sintaxis posterior a ES5');
		new vm.Script(leer(f), {filename: f});
	}
});

prueba('manifest.json válido, con rutas relativas e iconos del tamaño declarado', () => {
	const m = JSON.parse(leer('manifest.json'));
	for (const k of ['name', 'short_name', 'start_url', 'scope', 'display', 'icons']) cierto(m[k], 'falta ' + k);
	for (const u of [m.start_url, m.scope, m.id || '.'].concat(m.icons.map(i => i.src))) cierto(!/^(\/|https?:)/.test(u), 'ruta absoluta: ' + u);
	cierto(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512'), 'faltan 192 o 512');
	cierto(m.icons.some(i => /maskable/.test(i.purpose || '')), 'falta un icono maskable');
	for (const i of m.icons) {
		const png = fs.readFileSync(path.join(RAIZ, i.src));
		igual(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), i.sizes, i.src);
	}
});

// Al compilar, sw.js se rehace después de las pruebas (tools/compilar.js lo comprueba con --comprobar)
if (!process.env.TRIKA_COMPILANDO)
	prueba('PRECACHE de sw.js: completo y existente (si falla: npm run pwa)', () => {
		const g = herramienta.generar(RAIZ, {sinHuella: true});
		igual(g.faltan, [], 'no existen');
		const enSw = JSON.parse(/var PRECACHE = (\[[\s\S]*?\]);/.exec(g.actual)[1]);
		igual(enSw, g.lista, 'lista desactualizada');
		for (const m of leer('index.html').replace(/<!--[\s\S]*?-->/g, '').matchAll(/(?:src|href)="([^":]+\.(?:js|css))"/g))
			cierto(enSw.includes(m[1]), 'falta ' + m[1]);
		for (const r of ['js/red/peerjs.min.js', 'img/board-mat.jpg', 'img/card-back.png', 'img/logo.webp', 'basico/index.html'])
			cierto(enSw.includes(r), 'falta ' + r);
		cierto(!enSw.some(r => /board-mat-original|^sounds\/|basico\/img\/c\//.test(r)), 'sobran pesados');
		const actual = herramienta.generar(RAIZ);
		if (actual.texto !== actual.actual) console.log('AVISO: sw.js tiene versión o huella antiguas (npm run pwa; compilar lo hace solo).');
	});

// ---------------------------------------------------------------- service worker simulado

/** Carga sw.js en un contexto con red y cachés falsas. `red` = {ruta: cuerpo | {cuerpo, estado, cabeceras}}. */
function mundo(opc) {
	opc = opc || {};
	const red = Object.assign({}, opc.red), almacen = opc.almacen || new Map(), oyentes = {}, estado = {sinRed: false, pedidas: [], saltos: 0, reclamos: 0, updates: 0};
	const clave = (x, o) => { const u = typeof x === 'string' ? x : x.url; return o && o.ignoreSearch ? u.split('?')[0] : u; };
	const caches = {
		open: async n => {
			if (!almacen.has(n)) almacen.set(n, new Map());
			const c = almacen.get(n);
			return {
				put: async (k, r) => { c.set(clave(k), {cuerpo: Buffer.from(await r.arrayBuffer()), status: r.status, headers: [...r.headers]}); },
				match: async (k, o) => { const v = c.get(clave(k, o)); return v ? new Response(v.cuerpo, {status: v.status, headers: v.headers}) : undefined; }
			};
		},
		keys: async () => [...almacen.keys()],
		delete: async n => almacen.delete(n)
	};
	const fetch = async x => {
		const url = typeof x === 'string' ? x : x.url;
		estado.pedidas.push({url, rango: typeof x === 'string' ? null : x.headers.get('range')});
		if (estado.sinRed) throw new TypeError('sin red');
		let r = url.slice(BASE.length).split('?')[0];
		if (r === '') r = 'index.html';
		let v = red[r];
		if (v === undefined) return new Response('no', {status: 404});
		if (typeof v !== 'object' || Buffer.isBuffer(v)) v = {cuerpo: v};
		return new Response(v.cuerpo, {status: v.estado || 200, headers: Object.assign({'content-length': String(Buffer.byteLength(v.cuerpo))}, v.cabeceras)});
	};
	const self = {location: {href: BASE + 'sw.js'}, addEventListener: (n, f) => { oyentes[n] = f; },
		skipWaiting: () => { estado.saltos++; }, clients: {claim: async () => { estado.reclamos++; }},
		registration: {update: async () => { estado.updates++; }}};
	const sb = {self, caches, fetch, Request, Response, Headers, URL, Promise, setTimeout, clearTimeout};
	vm.createContext(sb);
	const texto = leer('sw.js').replace(/var VERSION = "[^"]*"/, 'var VERSION = "' + (opc.version || '010101.0101') + '"')
		.replace(/var HUELLA_MEDIOS = "[^"]*"/, 'var HUELLA_MEDIOS = "abc"')
		.replace(/var PRECACHE = \[[\s\S]*?\];/, 'var PRECACHE = ' + JSON.stringify(opc.precache || ['index.html', 'js/ajustes/version.js', 'js/a.js', 'basico/index.html']) + ';');
	vm.runInContext(texto, sb, {filename: 'sw.js'});
	const esperas = [];
	const lanzar = async (nombre, extra) => {
		let respuesta;
		const ev = Object.assign({waitUntil: p => esperas.push(p), respondWith: p => { respuesta = p; }}, extra);
		oyentes[nombre](ev);
		const r = respuesta === undefined ? undefined : await respuesta;
		await Promise.all(esperas.splice(0));
		return r;
	};
	const pedir = (ruta, o) => {
		o = o || {};
		return lanzar('fetch', {request: {url: /^https?:/.test(ruta) ? ruta : BASE + ruta, method: o.metodo || 'GET', mode: o.modo || 'no-cors', headers: new Headers(o.cabeceras || {})}});
	};
	return {sb, red, almacen, estado, lanzar, pedir};
}

const RED = () => ({'index.html': '<html>v1</html>', 'js/ajustes/version.js': 'Game.VERSION = "010101.0101";', 'js/a.js': 'a', 'basico/index.html': '<p>basico</p>'});
const nav = {modo: 'navigate'};

prueba('instala sin saltarse la espera y sirve el juego sin conexión', async () => {
	const m = mundo({red: RED()});
	await m.lanzar('install');
	igual(m.estado.saltos, 0, 'skipWaiting al instalar');
	m.estado.sinRed = true;
	igual(await (await m.pedir('', nav)).text(), '<html>v1</html>');
	igual(await (await m.pedir('index.html?seed=3', nav)).text(), '<html>v1</html>');
	igual(await (await m.pedir('basico/?diag=1', nav)).text(), '<p>basico</p>');
	igual(await (await m.pedir('js/a.js?x=1')).text(), 'a');
	await m.lanzar('message', {data: {tipo: 'activar'}});
	igual(m.estado.saltos, 1, 'activar');
});

prueba('la instalación falla (sin escribir nada) con otra version.js o con un archivo que falta', async () => {
	for (const cambio of [{'js/ajustes/version.js': 'Game.VERSION = "020202.0202";'}, {'js/a.js': {cuerpo: 'no', estado: 404}}]) {
		const m = mundo({red: Object.assign(RED(), cambio)});
		let fallo = false;
		try { await m.lanzar('install'); } catch (e) { fallo = true; }
		cierto(fallo, 'no falló');
		igual(m.almacen.size, 0, 'cachés escritas');
	}
});

prueba('navegación: HTML igual = red; distinto = el guardado y pide actualizar; error del servidor = guardado', async () => {
	const m = mundo({red: RED()});
	await m.lanzar('install');
	igual(await (await m.pedir('', nav)).text(), '<html>v1</html>');
	igual(m.estado.updates, 0);
	m.red['index.html'] = '<html>v2</html>';
	igual(await (await m.pedir('', nav)).text(), '<html>v1</html>', 'mezcla de versiones');
	igual(m.estado.updates, 1);
	m.red['index.html'] = {cuerpo: 'mal', estado: 500};
	igual(await (await m.pedir('', nav)).text(), '<html>v1</html>');
});

prueba('activate borra solo las cachés trika- viejas', async () => {
	const almacen = new Map(['trika-000000.0000', 'trika-medios-vieja', 'otra-app', 'trika-010101.0101', 'trika-medios-abc'].map(n => [n, new Map()]));
	const m = mundo({red: RED(), almacen});
	await m.lanzar('activate');
	igual([...almacen.keys()].sort(), ['otra-app', 'trika-010101.0101', 'trika-medios-abc']);
	igual(m.estado.reclamos, 1);
});

prueba('no toca otro origen, fuera del scope, POST, sw.js ni otras páginas', async () => {
	const m = mundo({red: RED()});
	await m.lanzar('install');
	const n = m.estado.pedidas.length;
	for (const [r, o] of [['https://0.peerjs.com/peerjs', {}], ['https://ejemplo.test/otra/x.js', {}], ['js/a.js', {metodo: 'POST'}], ['sw.js', {}], ['tools/x.html', nav], ['README.md', {}]])
		igual(await m.pedir(r, o), undefined, r);
	igual(m.estado.pedidas.length, n);
});

prueba('medios: se guardan al pedirlos (solo respuestas completas) y luego salen de la caché', async () => {
	const m = mundo({red: Object.assign(RED(), {'img/cards/1.png': 'uno', 'sounds/a.wav': {cuerpo: 'x', estado: 206}})});
	await m.pedir('img/cards/1.png');
	await m.pedir('sounds/a.wav');
	igual([...m.almacen.get('trika-medios-abc').keys()], [BASE + 'img/cards/1.png']);
	m.estado.sinRed = true;
	igual(await (await m.pedir('img/cards/1.png')).text(), 'uno');
});

prueba('Range: 206 byte a byte desde la caché, 416 si no cabe', async () => {
	const datos = Buffer.from(Array.from({length: 1000}, (_, i) => i % 251));
	const m = mundo({red: Object.assign(RED(), {'sounds/musica/m.mp3': {cuerpo: datos, cabeceras: {'content-type': 'audio/mpeg'}}})});
	const trozo = r => m.pedir('sounds/musica/m.mp3', {cabeceras: {range: r}});
	let res = await trozo('bytes=0-');   // todavía sin guardar: entero por red, en 206
	igual([res.status, res.headers.get('content-range')], [206, 'bytes 0-999/1000']);
	cierto(Buffer.from(await res.arrayBuffer()).equals(datos), 'primer paso');
	igual(m.estado.pedidas.pop().rango, null, 'se pidió con Range');
	m.estado.sinRed = true;
	for (const [r, a, b] of [['bytes=0-', 0, 999], ['bytes=10-19', 10, 19], ['bytes=990-5000', 990, 999], ['bytes=-5', 995, 999], ['bytes=500-', 500, 999]]) {
		res = await trozo(r);
		igual([res.status, res.headers.get('content-range'), res.headers.get('content-length'), res.headers.get('content-type'), res.headers.get('accept-ranges')],
			[206, 'bytes ' + a + '-' + b + '/1000', String(b - a + 1), 'audio/mpeg', 'bytes'], r);
		cierto(Buffer.from(await res.arrayBuffer()).equals(datos.subarray(a, b + 1)), 'bytes de ' + r);
	}
	res = await trozo('bytes=1000-');
	igual([res.status, res.headers.get('content-range')], [416, 'bytes */1000']);
});

prueba('Range no guardado y distinto de 0-, o comprimido: pasa tal cual', async () => {
	const m = mundo({red: Object.assign(RED(), {'sounds/b.wav': {cuerpo: 'bbbb', cabeceras: {'content-encoding': 'gzip'}}})});
	await m.pedir('sounds/b.wav', {cabeceras: {range: 'bytes=2-'}});
	cierto(!m.almacen.get('trika-medios-abc') || !m.almacen.get('trika-medios-abc').size, 'se guardó un trozo');
	igual((await m.pedir('sounds/b.wav', {cabeceras: {range: 'bytes=0-'}})).status, 200);
});

prueba('mensaje guardar: medios propios sin música ni repetidos', async () => {
	const m = mundo({red: Object.assign(RED(), {'img/cards/1.png': '1', 'sounds/a.wav': 'a', 'sounds/musica/m.mp3': 'm'})});
	await m.lanzar('message', {data: {tipo: 'guardar', urls: ['img/cards/1.png', 'img/cards/1.png?v', 'sounds/a.wav', 'sounds/musica/m.mp3', 'js/a.js'].map(r => BASE + r).concat('https://otro.test/x.png')}});
	igual([...m.almacen.get('trika-medios-abc').keys()].sort(), [BASE + 'img/cards/1.png', BASE + 'sounds/a.wav']);
	igual(m.estado.pedidas.length, 2);
});

// ---------------------------------------------------------------- página simulada (js/interfaz/pwa.js)

function nodo() {
	const n = {hidden: true, textContent: '', oyentes: {}, addEventListener: (t, f) => { n.oyentes[t] = f; }, lanzar: (t, e) => n.oyentes[t] && n.oyentes[t](e || {preventDefault() {}, stopPropagation() {}})};
	return n;
}

function pagina(url, opc) {
	opc = opc || {};
	const u = new URL(url), elementos = {}, ventana = {}, doc = {}, res = {registros: [], mensajes: [], recargas: 0, enlaces: [], updates: 0};
	for (const id of ['pwa-instalar', 'pwa-salir', 'pwa-ios', 'pwa-aviso', 'gameCanvas', 'titulo']) elementos[id] = nodo();
	const sw = Object.assign(nodo(), {controller: opc.controlada ? {postMessage: m => res.mensajes.push(m)} : null});
	const registro = {waiting: opc.esperando ? {postMessage: m => res.mensajes.push(m)} : null, installing: null, update: async () => { res.updates++; }, addEventListener() {}};
	sw.register = async (s, o) => { res.registros.push([s, o]); return registro; };
	const window = {location: {protocol: u.protocol, hostname: u.hostname, search: u.search, reload: () => { res.recargas++; }},
		navigator: Object.assign({userAgent: 'Android', platform: 'Linux', serviceWorker: sw}, opc.navegador),
		matchMedia: () => ({matches: !!opc.instalada}), performance: {getEntriesByType: () => [{name: BASE + 'sounds/a.wav'}]},
		addEventListener: (t, f) => { ventana[t] = f; }, console, setTimeout: f => { res.luego = f; }};
	const document = {head: {appendChild: n => res.enlaces.push(n)}, createElement: () => ({}), querySelector: () => null,
		getElementById: id => elementos[id] || null, addEventListener: (t, f) => { doc[t] = f; }};
	const Game = {enMenu: true, Titulo: {mostrar() { Game.enMenu = true; }, ocultar() { Game.enMenu = false; }}};
	const sb = {Game, window, document, Date, console};
	vm.createContext(sb);
	vm.runInContext(leer('js/interfaz/pwa.js'), sb, {filename: 'pwa.js'});
	return Object.assign(res, {window, Game, elementos, ventana, sw, registro, cargar: async () => { if (ventana.load) ventana.load(); await respiro(); }});
}

prueba('file:// no hace nada; localhost no registra; ?sw=1 sí; carga sin navigator', async () => {
	const f = pagina('file:///D:/x/index.html');
	await f.cargar();
	igual([f.registros.length, f.enlaces.length, Object.keys(f.ventana).length], [0, 0, 0], 'file');
	for (const url of ['https://localhost/', 'http://127.0.0.1:8080/', 'http://[::1]/']) {
		const l = pagina(url);
		await l.cargar();
		igual([l.registros.length, l.enlaces.length], [0, 1], url);
	}
	const s = pagina('http://localhost:8080/index.html?sw=1');
	await s.cargar();
	igual(s.registros.length, 1);
	const p = pagina(BASE);
	await p.cargar();
	igual(JSON.parse(JSON.stringify(p.registros[0])), ['./sw.js', {scope: './', updateViaCache: 'none'}]);
	igual(p.enlaces[0].href, './manifest.json');
	const sb = {Game: {}, window: {addEventListener() {}}, document: {}, Date};
	vm.createContext(sb);
	vm.runInContext(leer('js/interfaz/pwa.js'), sb);
});

prueba('primera instalación: manda lo cargado y no avisa', async () => {
	const p = pagina(BASE);
	await p.cargar();
	p.sw.controller = {postMessage: m => p.mensajes.push(m)};
	p.sw.lanzar('controllerchange');
	igual([p.mensajes[0].tipo, p.mensajes[0].urls.length, p.elementos['pwa-aviso'].hidden, p.recargas], ['guardar', 1, true, 0]);
	p.luego();   // el segundo envío, a los 10 s
	igual([p.mensajes.length, p.mensajes[1].tipo], [2, 'guardar']);
});

prueba('aviso solo con versión en espera, controlador y en el menú; una sola recarga', async () => {
	const sin = pagina(BASE, {esperando: true});
	await sin.cargar();
	cierto(sin.elementos['pwa-aviso'].hidden, 'sin controlador');
	const p = pagina(BASE, {esperando: true, controlada: true}), a = p.elementos['pwa-aviso'];
	await p.cargar();
	igual([a.hidden, /Nueva versión/.test(a.textContent)], [false, true]);
	p.Game.Titulo.ocultar();
	cierto(a.hidden, 'en partida');
	p.Game.Titulo.mostrar();
	cierto(!a.hidden, 'de vuelta al menú');
	a.lanzar('click');
	igual(p.mensajes.map(m => m.tipo), ['activar']);
	p.sw.lanzar('controllerchange');
	p.sw.lanzar('controllerchange');
	igual(p.recargas, 1);
	const otra = pagina(BASE, {controlada: true});
	await otra.cargar();
	otra.sw.lanzar('controllerchange');
	igual([otra.recargas, otra.elementos['pwa-aviso'].hidden], [0, false], 'activada desde otra pestaña');
	otra.Game.Pwa.buscar();
	otra.Game.Pwa.buscar();
	igual(otra.updates, 2);
});

prueba('instalar: botón con beforeinstallprompt, oculto si ya está instalada, instrucción en iOS', async () => {
	const p = pagina(BASE), b = p.elementos['pwa-instalar'];
	await p.cargar();
	cierto(b.hidden, 'sin evento');
	let pedido = 0, evitado = 0;
	p.ventana.beforeinstallprompt({preventDefault: () => { evitado++; }, prompt: () => { pedido++; }, userChoice: Promise.resolve({outcome: 'dismissed'})});
	cierto(!b.hidden, 'con evento');
	p.Game.Pwa.instalar();
	await respiro();
	igual([evitado, pedido, b.hidden], [1, 1, true]);
	const inst = pagina(BASE, {instalada: true});
	await inst.cargar();
	inst.ventana.beforeinstallprompt({preventDefault() {}});
	cierto(inst.elementos['pwa-instalar'].hidden, 'instalada');
	const ipad = pagina(BASE, {navegador: {userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5}});
	await ipad.cargar();
	cierto(!ipad.elementos['pwa-instalar'].hidden, 'iPad');
	ipad.Game.Pwa.instalar();
	igual([ipad.elementos['pwa-ios'].hidden, ipad.elementos['pwa-ios'].textContent], [false, 'Compartir → Agregar a inicio']);
});

prueba('salir: solo en la app instalada; cierra la ventana o explica cómo', async () => {
	const w = pagina(BASE); await w.cargar(); cierto(w.elementos['pwa-salir'].hidden, 'en el navegador no se ve');
	const p = pagina(BASE, {instalada: true}); await p.cargar(); cierto(!p.elementos['pwa-salir'].hidden, 'en la app sí');
	p.window.close = () => { p.window.closed = true; }; p.Game.Pwa.salir(); p.luego(); cierto(p.elementos['pwa-ios'].hidden, 'cerrada: sin nota');
	p.window.closed = false; p.window.close = () => {}; p.Game.Pwa.salir(); p.luego(); cierto(!p.elementos['pwa-ios'].hidden && /inicio/.test(p.elementos['pwa-ios'].textContent), 'no se pudo: nota');
});

(async () => {
	for (const [nombre, fn] of pruebas)
		try { await fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
	console.log('PWA: ' + ok + ' pruebas OK' + (fallas ? ', ' + fallas + ' fallidas' : ''));
	process.exit(fallas ? 1 : 0);
})();
