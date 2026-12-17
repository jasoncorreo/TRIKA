// Hoja de cálculo de Google SIMULADA: ejecuta el código real del servidor (tools/servidor/Codigo.gs) con unas hojas en memoria.
// La usan las pruebas (test/prueba_central.js). Suelto, escucha en un puerto para probar el juego en el navegador:
//   node test/servidor_central.js 8124      (la clave de lectura sale en la consola)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

module.exports = function crear() {
	const hojas = {}, props = {}, estado = {ocupado: false, registro: []};
	const hoja = nombre => {
		const f = [];   // filas
		return {nombre, filas: f, getLastRow: () => f.length, setFrozenRows() {},
			getRange: (r, c, n, m) => ({
				getValues: () => Array.from({length: n}, (_, i) => Array.from({length: m}, (_, j) => { const v = (f[r - 1 + i] || [])[c - 1 + j]; return v === undefined ? '' : v; })),
				setNumberFormats(v) { if (v.length !== n || v[0].length !== m) throw new Error('formatos'); },
				setValues(v) {
					if (v.length !== n || v.some(x => x.length !== m)) throw new Error('tamaño del rango');
					v.forEach((x, i) => { f[r - 1 + i] = f[r - 1 + i] || []; x.forEach((y, j) => { if (typeof y === 'string' && (y.length > 50000 || y[0] === '=')) throw new Error('celda'); f[r - 1 + i][c - 1 + j] = y; }); });
				}})};
	};
	const libro = {getId: () => 'L', getSheetByName: n => hojas[n] || null, insertSheet: n => (hojas[n] = hoja(n))};
	const sb = {JSON, Math, Date, Object, Array, String, Number, RegExp, console: {log: t => estado.registro.push(t), error: e => estado.registro.push('ERROR ' + (e.stack || e))},
		SpreadsheetApp: {getActiveSpreadsheet: () => libro, openById: () => libro, flush() {}},
		PropertiesService: {getScriptProperties: () => ({getProperty: k => k in props ? props[k] : null, setProperty: (k, v) => { props[k] = String(v); }})},
		LockService: {getScriptLock: () => ({tryLock: () => !estado.ocupado, releaseLock() {}})},
		Utilities: {getUuid: () => '0a1b2c3d-4e5f-6789-abcd-ef0123456789', sleep() {}},
		ContentService: {MimeType: {JSON: 'json'}, createTextOutput: t => ({setMimeType() { return this; }, texto: t})}};
	vm.createContext(sb);
	vm.runInContext(fs.readFileSync(path.join(__dirname, '../tools/servidor/Codigo.gs'), 'utf8'), sb);
	libro.insertSheet('TRIKA');   // la hoja ya existe, vacía
	sb.preparar(); sb.preparar();   // repetirla no cambia nada
	return {post: t => sb.doPost({postData: {contents: t}}).texto, get: () => sb.doGet().texto, hojas, props, estado, libro, clave: props.CLAVE_LECTURA, sb};
};

if (require.main === module) {
	const s = module.exports(), puerto = Number(process.argv[2]) || 8124;
	require('http').createServer((q, r) => {
		let t = '';
		q.on('data', x => { t += x; }).on('end', () => {
			r.writeHead(200, {'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'});
			r.end(q.method === 'POST' ? s.post(t) : s.get());
			if (q.method === 'POST') console.log('filas: ' + (s.hojas.TRIKA.filas.length - 1));
		});
	}).listen(puerto, '127.0.0.1', () => console.log('Hoja simulada en http://127.0.0.1:' + puerto + ' · clave: ' + s.clave));
}
