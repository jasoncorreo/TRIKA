// Carga los scripts del «Modo básico» (BASICO.SCRIPTS de basico/js/adaptador.js) en un contexto aislado, como la ventana o como el Worker
// (sin window ni document). No dibuja nada. Uso: const t = require('./basico_entorno.js').cargar({almacen: {...}, worker: false});
//   -> {sb, Game, Engine, BASICO, datos}   (datos: el localStorage falso como objeto; datos.__escrituras: claves escritas)
// opciones: almacen {clave: texto}, worker, preparar (false = no llamar a BASICO.preparar), globales (se añaden antes de cargar),
//   extra (rutas relativas a basico/ a cargar después, p. ej. ['js/partida.js']).
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const BASE = path.join(__dirname, '..', 'basico');

function cargar(opciones) {
	opciones = opciones || {};
	const datos = Object.assign({}, opciones.almacen || {});
	const escrituras = [];
	Object.defineProperty(datos, '__escrituras', {value: escrituras});
	const sb = {console, setTimeout, clearTimeout};
	vm.createContext(sb);
	sb.self = vm.runInContext('this', sb);
	if (!opciones.worker) {
		sb.window = sb.self;
		sb.localStorage = {
			getItem: k => Object.prototype.hasOwnProperty.call(datos, k) ? datos[k] : null,
			setItem: (k, v) => { escrituras.push(k); datos[k] = String(v); },
			removeItem: k => { escrituras.push(k); delete datos[k]; }
		};
	}
	Object.assign(sb, opciones.globales || {});
	const ejecutar = f => vm.runInContext(fs.readFileSync(path.join(BASE, f), 'utf8'), sb, {filename: 'basico/' + f});
	ejecutar('js/adaptador.js');
	const lista = vm.runInContext('BASICO.SCRIPTS', sb);
	for (let i = 1; i < lista.length; i++) ejecutar(lista[i]);
	if (opciones.preparar !== false) vm.runInContext('BASICO.preparar({almacen: ' + !opciones.worker + '})', sb);
	(opciones.extra || []).forEach(ejecutar);
	return {sb, datos, Game: sb.Game, Engine: vm.runInContext('Engine', sb), BASICO: sb.BASICO};
}

module.exports = {cargar, BASE};
