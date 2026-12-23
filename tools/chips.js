// Publica una lista de chips NFC: suma los archivos de Pruebas → «Vincular cartas» → «Descargar lista» a js/datos/chips.js.
// Uso: npm run chips -- lista1.json [lista2.json …]. Si un chip tiene dos cartas distintas, no escribe nada y lo dice.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const DEST = path.join(__dirname, '..', 'js', 'datos', 'chips.js');
const sb = {Game: {}, window: {}};
vm.createContext(sb);
for (const f of [DEST, path.join(__dirname, '..', 'js', 'nfc', 'chips.js')]) vm.runInContext(fs.readFileSync(f, 'utf8'), sb);
const C = sb.Game.Chips, lista = Object.assign({}, sb.Game.CHIPS), antes = Object.keys(lista).length, errores = [];
const archivos = process.argv.slice(2);
if (!archivos.length) { console.error('Uso: npm run chips -- lista.json'); process.exit(1); }
for (const a of archivos) {
	const d = JSON.parse(fs.readFileSync(a, 'utf8').replace(/^\uFEFF/, ''));
	for (const k of Object.keys(d)) {
		const c = C.normalizar(k);
		if (!c || C.clase(c) === 'azar' || !C.idValido(d[k])) errores.push(k + ': no válido');
		else if (lista[c] && lista[c] !== d[k]) errores.push(k + ': es la carta ' + lista[c] + ' y ' + a + ' dice ' + d[k]);
		else lista[c] = d[k];
	}
}
if (errores.length) { console.error('No se cambió nada:\n' + errores.slice(0, 20).join('\n')); process.exit(1); }
const cab = fs.readFileSync(DEST, 'utf8').replace(/\r\n/g, '\n').split('Game.CHIPS = ')[0];
fs.writeFileSync(DEST, cab + 'Game.CHIPS = ' + C.aTexto(lista) + ';\n');
console.log('chips: ' + Object.keys(lista).length + ' en la lista publicada (' + (Object.keys(lista).length - antes) + ' nuevos)');
