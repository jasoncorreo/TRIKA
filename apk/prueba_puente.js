// Comprueba, sin teléfono, que la copia apk/www carga Capacitor y el plugin NFC y que el juego los encontrará donde los busca.
// Imita el puente nativo de Android. Uso: npm run preparar && node prueba_puente.js   (desde apk/)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const WWW = path.join(__dirname, 'www'), html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
assert.deepStrictEqual(scripts.slice(0, 2), ['nativo/capacitor.js', 'nativo/capacitor-nfc.js'], 'los scripts nativos van primero');
scripts.forEach(s => assert(fs.existsSync(path.join(WWW, s)), 'falta ' + s));
assert(!/nativo\//.test(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')), 'la versión web no debe llevar los scripts nativos');

function cargar(android) {
	const llamadas = [], w = {console, setTimeout, clearTimeout, Promise, document: {addEventListener() {}}, addEventListener() {}, location: {href: 'https://localhost/'}};
	w.window = w.self = w.globalThis = w;
	if (android) {
		w.androidBridge = {postMessage() {}};
		const metodo = n => ({name: n, rtype: 'promise'});
		w.Capacitor = {PluginHeaders: [{name: 'CapacitorNfc', methods: ['isSupported', 'getStatus', 'startScanning', 'stopScanning', 'showSettings', 'write'].map(metodo).concat([{name: 'addListener', rtype: 'callback'}, {name: 'removeListener', rtype: 'callback'}])}],
			nativePromise(p, m) { llamadas.push(p + '.' + m); return Promise.resolve({supported: true}); }, nativeCallback(p, m) { llamadas.push(p + '.' + m); return Promise.resolve('1'); }};
	}
	vm.createContext(w);
	scripts.slice(0, 2).forEach(s => vm.runInContext(fs.readFileSync(path.join(WWW, s), 'utf8'), w, {filename: s}));
	return {C: w.Capacitor, llamadas};
}
(async () => {
	const a = cargar(true);
	assert.strictEqual(a.C.isNativePlatform(), true); assert.strictEqual(a.C.getPlatform(), 'android');
	assert(a.C.Plugins.CapacitorNfc, 'falta Capacitor.Plugins.CapacitorNfc');
	assert.strictEqual((await a.C.Plugins.CapacitorNfc.isSupported()).supported, true);
	assert.deepStrictEqual(a.llamadas, ['CapacitorNfc.isSupported']);
	const b = cargar(false);
	assert.strictEqual(b.C.isNativePlatform(), false, 'en un navegador no es nativo');
	console.log('puente: OK (' + scripts.length + ' scripts, plugin NFC localizado)');
})().catch(e => { console.error('puente: FALLA', e.message); process.exit(1); });
