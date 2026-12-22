// Cartas físicas por NFC (fase 1): js/nfc/nfc.js (etiqueta y plugin) y js/interfaz/nfc_ui.js (pantalla), con un plugin falso.
// Uso: node test/prueba_nfc.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path');
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
const casos = [];
function prueba(nombre, fn) { casos.push([nombre, fn]); }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }
const turno = () => new Promise(r => setImmediate(r));
async function asentar() { for (let i = 0; i < 4; i++) await turno(); }

const t = cargar(), G = t.global('Game'), N = G.Nfc, U = G.NfcUI, T = G.Titulo;
const avisos = [];
t.sb.console = {log: m => avisos.push(m), warn: m => avisos.push(m), error: m => avisos.push(m)};

// ---- DOM falso
const els = {};
function nodo() {
	const e = {style: {}, hidden: false, innerHTML: '', className: '', textContent: '', disabled: false, atr: {}, oyentes: {},
		classList: {add() {}, remove() {}, toggle() {}, contains: () => false}, addEventListener(n, f) { e.oyentes[n] = f; }, querySelector: () => null, querySelectorAll: () => [],
		getAttribute: a => (a in e.atr ? e.atr[a] : null), scrollIntoView() {}, contains: () => false, getContext: () => null};
	return e;
}
const el = id => els[id] || (els[id] = nodo());
el('nfc').hidden = true;
const btnModo = nodo(), btnNfc = nodo(), btnVolver = nodo();
btnModo.atr['data-modo'] = 'pruebas'; btnNfc.atr['data-nfc'] = ''; btnNfc.hidden = true; btnVolver.atr['data-volver'] = '';
el('titulo-pruebas').querySelector = s => (s === 'button[data-nfc]' ? btnNfc : null);
el('titulo-pruebas').querySelectorAll = () => [btnModo, btnNfc, btnVolver];
const oyentesDoc = {};
t.sb.document.getElementById = el;
t.sb.document.hidden = false;
t.sb.document.addEventListener = (n, f) => { oyentesDoc[n] = f; };

// ---- reloj, temporizador y plugin falsos
let reloj = 1000, esperas = [];
N.ahora = () => reloj;
N.esperar = (fn, ms) => { const e = {fn, en: reloj + ms}; esperas.push(e); return e; };
N.cancelarEspera = e => { esperas = esperas.filter(x => x !== e); };
function pasar(ms) { reloj += ms; const ya = esperas.filter(e => e.en <= reloj); esperas = esperas.filter(e => e.en > reloj); ya.forEach(e => e.fn()); }

function falso(opc) {
	const P = Object.assign({status: 'NDEF_PUSH_DISABLED', supported: true, oyentes: [], llamadas: [], pendientes: null}, opc || {});
	P.isSupported = () => { P.llamadas.push('soportado'); return P.falla ? Promise.reject(new Error('x')) : Promise.resolve({supported: P.supported}); };
	P.getStatus = () => Promise.resolve({status: P.status});
	P.showSettings = () => { P.llamadas.push('ajustes'); return Promise.resolve(); };
	P.startScanning = () => { P.llamadas.push('start'); return P.sinStart ? Promise.reject(new Error('x')) : Promise.resolve(); };
	P.stopScanning = () => { P.llamadas.push('stop'); return Promise.resolve(); };
	P.addListener = (n, fn) => {
		const o = {n, fn}, h = {remove: () => { P.oyentes = P.oyentes.filter(x => x !== o); return Promise.resolve(); }};
		const poner = () => { P.oyentes.push(o); return h; };
		if (!P.pendientes) return Promise.resolve(poner());
		return new Promise(res => P.pendientes.push(() => res(poner())));
	};
	P.emitir = (n, e) => P.oyentes.filter(o => o.n === n).forEach(o => o.fn(e));
	return P;
}
function instalar(P, plataforma) {
	N.parar();
	t.sb.window.Capacitor = P ? {isNativePlatform: () => true, getPlatform: () => plataforma || 'android', Plugins: {CapacitorNfc: P}} : undefined;
	N._detectado = false; N.disponible = false; N._ultima = null; esperas = [];
}

const bytes = s => Array.from(Buffer.from(s, 'utf8'));
const registro = (texto, idioma) => { const l = idioma === undefined ? 'es' : idioma; return {tnf: 1, type: [0x54], id: [], payload: [l.length].concat(bytes(l), bytes(texto))}; };
const evento = (regs, id, tipo) => ({type: tipo || 'ndef', tag: {id: id === undefined ? [1, 2, 3] : id, ndefMessage: regs}});

// ---- contenido
prueba('interpretar: los dos formatos, con espacios y ceros', () => {
	eq(['TRIKA:645', 'TRIKA1:0645', '  TRIKA:645 \n', 'TRIKA:0001', 'TRIKA1:10000'].map(x => N.interpretar(x)), [645, 645, 645, 1, 10000]);
});
prueba('interpretar: lo demás es null', () => {
	for (const x of ['trika:5', 'TRIKA:', 'TRIKA:0', 'TRIKA:10001', 'TRIKA:12a', 'xTRIKA:5', 'TRIKA2:5', 'TRIKA:-1', 'TRIKA: 5', 'TRIKA:5 x', 'TRIKA:5.0', '', '645', null, undefined, 645])
		eq(N.interpretar(x), null, String(x));
});
prueba('texto de un registro: UTF-8, UTF-16, idiomas de distinta longitud, bytes con signo y errores', () => {
	const signo = r => Object.assign({}, r, {type: r.type.map(b => b - 256), payload: r.payload.map(b => (b > 127 ? b - 256 : b))});
	eq(N.textoDeRegistro(registro('Ñandú 😀')), 'Ñandú 😀');
	eq(N.textoDeRegistro(signo(registro('Ñandú 😀'))), 'Ñandú 😀');
	for (const l of ['', 'en', 'es-CR']) eq(N.textoDeRegistro(registro('TRIKA:5', l)), 'TRIKA:5', 'idioma ' + l);
	const u16 = (s, le, bom) => { const out = bom ? (le ? [0xFF, 0xFE] : [0xFE, 0xFF]) : []; for (const c of s) { const n = c.charCodeAt(0); out.push.apply(out, le ? [n & 255, n >> 8] : [n >> 8, n & 255]); } return {tnf: 1, type: [0x54], payload: [0x82, 0x65, 0x73].concat(out)}; };
	eq([N.textoDeRegistro(u16('TRIKA:5', false, false)), N.textoDeRegistro(u16('TRIKA:5', false, true)), N.textoDeRegistro(signo(u16('TRIKA:ñ', true, true)))], ['TRIKA:5', 'TRIKA:5', 'TRIKA:ñ']);
	const r = registro('TRIKA:5');
	for (const malo of [null, {}, {tnf: 1, type: [0x54], payload: []}, {tnf: 1, type: [0x54], payload: [5, 0x65, 0x73]}, {tnf: 1, type: [0x55], payload: r.payload},
		{tnf: 2, type: [0x54], payload: r.payload}, {tnf: 1, type: [0x54], payload: [0, 0xC3]}, {tnf: 1, type: [0x54], payload: [0x80, 0x00]}, {tnf: 1, type: [0x54], payload: [0, 0xFF]}])
		eq(N.textoDeRegistro(malo), null, JSON.stringify(malo));
});
prueba('leerEvento: carta del catálogo local, con su id', () => {
	const ids = [1, 645, 10000];
	for (let i = 2; i < 10000; i += 997) ids.push(i);
	for (const id of ids) {
		const r = N.leerEvento(evento([registro('TRIKA:' + id)]));
		eq([r.estado, r.id, r.carta && r.carta.id], ['carta', id, id], 'carta ' + id);
		eq(r.carta.datos.ranks, t.global('Game.CARTAS').find(c => c.id === id).ranks, 'valores de ' + id);
	}
});
prueba('leerEvento: vacía, desconocida y primer registro válido', () => {
	const vacio = {tnf: 0, type: [], id: [], payload: []};
	for (const e of [null, {}, evento(null), evento([]), evento([vacio]), evento([registro('')]), {type: 'tag', tag: {id: [1]}}])
		eq(N.leerEvento(e).estado, 'vacia', JSON.stringify(e));
	for (const e of [evento([registro('hola')]), evento([registro('TRIKA:10001')]), evento([{tnf: 2, type: [0x61], payload: [1]}])])
		eq(N.leerEvento(e).estado, 'desconocida', JSON.stringify(e));
	eq(N.leerEvento(evento([vacio, registro('hola'), registro('TRIKA:7'), registro('TRIKA:8')])).id, 7);
});

// ---- web sin Capacitor
prueba('en el navegador: sin plugin, sin botón, sin avisos ni excepciones', async () => {
	instalar(null);
	eq(N.complemento(), null);
	let r = 'sin llamar';
	N.detectar(x => { r = x; });
	eq([r, N.disponible], [false, false]);
	eq(N.empezar({}), false); N.parar(); N.abrirAjustes();
	T.panel = 'pruebas'; T.alDetectarNfc();
	eq(btnNfc.hidden, true);
	eq(T.botones().length, 2, 'la navegación salta el botón oculto');
	U.abrir(); eq(U.visible(), false); U.cerrar();
	eq(avisos, []);
	const P = falso(); instalar(P, 'web'); eq(N.complemento(), null, 'solo en Android');
	t.sb.window.Capacitor = {isNativePlatform: () => false, getPlatform: () => 'android', Plugins: {CapacitorNfc: P}}; eq(N.complemento(), null);
});
prueba('detectar: sí, no y error; se pregunta una sola vez', async () => {
	for (const [opc, sale] of [[{}, true], [{supported: false}, false], [{falla: true}, false]]) {
		const P = falso(opc); instalar(P);
		const r = [];
		N.detectar(x => r.push(x)); N.detectar(x => r.push(x));
		await asentar();
		N.detectar(x => r.push(x));
		eq([r, N.disponible, P.llamadas], [[sale, sale, sale], sale, ['soportado']], JSON.stringify(opc));
	}
});
prueba('detección tardía con el menú Pruebas abierto: aparece el botón sin mover la selección', async () => {
	instalar(falso());
	btnNfc.hidden = true; T.panel = 'pruebas'; T.indice = 1;   // «Volver»
	N.detectar(T.alDetectarNfc); await asentar();
	eq([btnNfc.hidden, T.botones().length, T.botones()[T.indice] === btnVolver], [false, 3, true]);
});

// ---- escaneo
let leidas = [], estados = [], errores = 0;
async function escanear(opc) {
	const P = falso(opc); instalar(P);
	leidas = []; estados = []; errores = 0;
	N.empezar({alLeer: r => leidas.push(r.estado === 'carta' ? r.id : r.estado), alEstado: s => estados.push(s), alError: () => errores++});
	await asentar();
	return P;
}
const toca = (P, texto, id) => P.emitir('nfcEvent', evento([registro(texto)], id));

prueba('NFC apagado y luego encendido: avisa y empieza a leer solo', async () => {
	const P = await escanear({status: 'NFC_DISABLED'});
	eq([estados, P.llamadas], [['NFC_DISABLED'], []]);
	P.emitir('nfcStateChange', {status: 'NFC_OK', enabled: true}); await asentar();
	eq([estados, P.llamadas], [['NFC_DISABLED', 'NFC_OK'], ['start']]);
	P.emitir('nfcStateChange', {status: 'NFC_DISABLED', enabled: false}); await asentar();
	P.emitir('nfcStateChange', {status: 'NDEF_PUSH_DISABLED', enabled: true}); await asentar();
	eq(P.llamadas, ['start', 'stop', 'start']);
});
prueba('lecturas: vacía, desconocida, repetición y dos distintas seguidas', async () => {
	const P = await escanear();
	toca(P, 'TRIKA:5', [1]); toca(P, 'TRIKA:5', [1]); reloj += 1000; toca(P, 'TRIKA:5', [1]);
	eq(leidas, [5]);
	toca(P, 'TRIKA:6', [2]); toca(P, 'TRIKA:5', [1]);
	eq(leidas, [5, 6, 5]);
	reloj += N.REPETICION_MS; toca(P, 'TRIKA:5', [1]);
	eq(leidas, [5, 6, 5, 5]);
	toca(P, 'hola', [3]); P.emitir('nfcEvent', evento([], [4]));
	eq(leidas, [5, 6, 5, 5, 'desconocida', 'vacia']);
	toca(P, 'TRIKA:9', []); toca(P, 'TRIKA:9', []); toca(P, 'TRIKA:10', []);
	eq(leidas.slice(6), [9, 10], 'sin id de etiqueta se compara el contenido');
	P.emitir('nfcEvent', {type: 'ndef'}); eq(errores, 1);
});
prueba('un evento sin contenido no tapa al ndef de la misma etiqueta, ni antes ni después', async () => {
	const P = await escanear();
	const sin = id => P.emitir('nfcEvent', {type: 'tag', tag: {id: id, ndefMessage: null}});
	sin([1]); pasar(50); toca(P, 'TRIKA:5', [1]); pasar(1000);
	eq(leidas, [5], 'antes');
	sin([1]); pasar(1000);
	eq(leidas, [5], 'después');
	reloj += 2000; sin([7]); sin([7]); eq(leidas, [5]); pasar(N.ESPERA_VACIA_MS);
	eq(leidas, [5, 'vacia'], 'si no llega nada más, está vacía');
	reloj += 2000; sin([8]); N.parar(); pasar(1000);
	eq(leidas, [5, 'vacia'], 'al parar no quedan avisos pendientes');
});
prueba('parar antes de que resuelva addListener: no quedan listeners ni escaneo', async () => {
	const P = falso({pendientes: []}); instalar(P);
	N.empezar({}); N.parar();
	P.pendientes.forEach(f => f()); await asentar();
	eq([P.oyentes.length, P.llamadas], [0, []]);
});
prueba('empezar y parar varias veces: nunca listeners duplicados', async () => {
	const P = await escanear();
	N.empezar({}); await asentar();
	eq(P.oyentes.length, 2);
	for (let i = 0; i < 3; i++) { N.parar(); N.parar(); N.empezar({}); await asentar(); eq(P.oyentes.length, 2); }
	N.parar(); await asentar();
	eq([P.oyentes.length, P.llamadas.filter(x => x === 'start').length, P.llamadas.filter(x => x === 'stop').length], [0, 4, 4]);
	N.empezar({}); N.parar(); N.empezar({}); await asentar();
	eq([P.oyentes.length, P.llamadas[P.llamadas.length - 1]], [2, 'start'], 'abrir y cerrar de golpe');
});
prueba('si no se puede empezar a leer: aviso de error', async () => {
	await escanear({sinStart: true});
	eq(errores, 1);
});

// ---- pantalla
prueba('pantalla: carta leída, datos, etiqueta no válida, NFC apagado y ajustes', async () => {
	const P = falso({status: 'NFC_DISABLED'}); instalar(P);
	N.detectar(); await asentar();
	U.setup(); U.abrir(); await asentar();
	eq([U.visible(), el('nfc-estado').textContent, el('nfc-ajustes').hidden, el('nfc-canvas').hidden], [true, 'El NFC está apagado', false, true]);
	el('nfc-ajustes').oyentes.click(); eq(P.llamadas.indexOf('ajustes') >= 0, true);
	P.emitir('nfcStateChange', {status: 'NFC_OK'}); await asentar();
	eq([el('nfc-estado').textContent, el('nfc-ajustes').hidden], ['', true]);
	toca(P, 'TRIKA:10000', [1]);
	const h = el('nfc-datos').innerHTML;
	cierto(h.indexOf('X · X · X · X') >= 0 && h.indexOf('#10000') >= 0 && h.indexOf('10 de maná') >= 0, h);
	eq([el('nfc-canvas').hidden, U.carta.id], [false, 10000]);
	toca(P, '<img src=x>', [2]);
	eq([el('nfc-estado').textContent, el('nfc-datos').innerHTML, el('nfc-canvas').hidden, U.carta], ['Etiqueta no reconocida', '', true, null]);
	P.emitir('nfcEvent', evento([], [3])); eq(el('nfc-estado').textContent, 'La etiqueta está vacía');
	P.emitir('nfcEvent', {}); eq(el('nfc-estado').textContent, 'No se pudo leer. Acerca la carta otra vez y mantenla quieta.');
	U.cerrar(); await asentar();
});
prueba('pantalla: se para al ocultarse o cerrar y se reanuda al volver', async () => {
	const P = falso(); instalar(P);
	N.detectar(); await asentar();
	for (let i = 0; i < 3; i++) {
		U.abrir(); await asentar(); eq(P.oyentes.length, 2);
		t.sb.document.hidden = true; oyentesDoc.visibilitychange(); await asentar(); eq([P.oyentes.length, P.llamadas[P.llamadas.length - 1]], [0, 'stop']);
		t.sb.document.hidden = false; oyentesDoc.visibilitychange(); await asentar(); eq([P.oyentes.length, P.llamadas[P.llamadas.length - 1]], [2, 'start']);
		U.cerrar(); await asentar(); eq([U.visible(), P.oyentes.length, P.llamadas[P.llamadas.length - 1]], [false, 0, 'stop']);
		oyentesDoc.visibilitychange(); await asentar(); eq(P.oyentes.length, 0, 'cerrada no se reanuda');
	}
});
prueba('index.html: botón oculto de origen solo en Pruebas, pantalla #nfc y orden de scripts; el CSS respeta hidden', () => {
	const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
	const pruebas = html.split('id="titulo-pruebas"')[1].split('id="titulo-jugar"')[0];
	cierto(/<button data-nfc hidden>/.test(pruebas) && html.split('data-nfc').length === 2, 'botón');
	cierto(/<div id="nfc" hidden>/.test(html), 'pantalla');
	const i = html.indexOf('js/interfaz/mazos.js'), j = html.indexOf('js/nfc/nfc.js'), k = html.indexOf('js/interfaz/nfc_ui.js'), l = html.indexOf('js/juego/inicio.js');
	cierto(i > 0 && j > i && k > j && l > k, 'orden');
	cierto(css.indexOf('#titulo button[hidden] { display: none; }') >= 0 && css.indexOf('#nfc[hidden], #nfc [hidden] { display: none; }') >= 0, 'CSS');
});

(async () => {
	for (const [nombre, fn] of casos) {
		try { await fn(); ok++; }
		catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); }
	}
	console.log('NFC: ' + ok + ' correctas, ' + fallas + ' fallidas');
	process.exit(fallas ? 1 : 0);
})();
