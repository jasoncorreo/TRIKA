// Genera los datos compactos del «Modo básico» (basico/datos/*.js) desde las fuentes del juego principal, sin copiar nada a mano:
//   catalogo.js  <- js/datos/cartas.js (los 4 valores y el nombre «Carta N» se deducen del id; ver basico/js/catalogo.js)
//   criaturas.js <- js/datos/criaturas.js y habilidades.js (solo las criaturas válidas con carta y sus habilidades), e imagenes_cartas.js
//                   (qué criaturas tienen ilustración: decide las cartas de las personas, Game.cartaDisponible)
//   ajustes.js   <- js/ajustes/settings.js (ejecutado en un vm; no se carga en el modo básico)
// Determinista; lo generado es ES5 y ASCII. Uso: node tools/basico_datos.js [--comprobar]   (--comprobar: sale 1 si no están al día)
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');

const RAIZ = path.join(__dirname, '..');
const DESTINO = path.join(RAIZ, 'basico', 'datos');

/** Ejecuta archivos del juego en un contexto aislado con un Game vacío. */
function ejecutar(archivos) {
	const sb = {console, window: {}};
	sb.Game = function() {};
	vm.createContext(sb);
	archivos.forEach(f => vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), sb, {filename: f}));
	return sb;
}

/** JSON en ASCII (copia limpia de otro contexto incluida). */
function js(v) {
	return JSON.stringify(v).replace(/[\u007f-\uffff]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
}

function cabecera(origen) {
	return '/* GENERADO por tools/basico_datos.js desde ' + origen + ': no editar a mano. */\n';
}

function catalogo(cartas) {
	const elementos = require(path.join(RAIZ, 'js/motor/vinculos.js')).ELEMENTOS;
	const d = {n: cartas.length, elementos: elementos, elemento: '', nivel: '', rareza: '', mazo: '', set: '', excepciones: {}};
	const campos = ['id', 'name', 'ranks', 'element', 'level', 'set', 'rarity', 'mazo', 'hability', 'activa', 'turnos'];
	cartas.forEach((c, i) => {
		const falla = m => { throw new Error('carta ' + c.id + ': ' + m + ' (el formato compacto no lo admite; ajusta tools/basico_datos.js)'); };
		const claves = Object.keys(c), esperadas = campos.filter(k => k !== 'mazo' || c.mazo !== undefined);
		if (claves.join() !== esperadas.join()) falla('campos ' + claves.join());
		if (c.id !== i + 1) falla('el id no es su posición + 1');
		const r = ('000' + (c.id - 1)).slice(-4).split('').map(x => Number(x) + 1);
		if (r.join() !== Array.from(c.ranks).join()) falla('los valores no salen del id');
		const e = elementos.indexOf(c.element);
		if (e < 0) falla('elemento ' + c.element);
		if (!(c.level >= 1 && c.level <= 9 && c.rarity >= 0 && c.rarity <= 9 && c.set >= 0 && c.set < 1296)) falla('nivel, rareza o set');
		if (c.mazo !== undefined && c.mazo !== 1) falla('mazo');
		d.elemento += e;
		d.nivel += c.level;
		d.rareza += c.rarity;
		d.mazo += c.mazo ? '1' : '0';
		d.set += ('0' + c.set.toString(36)).slice(-2);
		const x = {};
		if (c.name !== 'Carta ' + c.id) x.name = c.name;
		if (c.hability !== '') x.hability = c.hability;
		if (c.activa !== 0) x.activa = c.activa;
		if (c.turnos !== 0) x.turnos = c.turnos;
		if (Object.keys(x).length) d.excepciones[c.id] = x;
	});
	return cabecera('js/datos/cartas.js') + 'BASICO.DATOS = BASICO.DATOS || {};\nBASICO.DATOS.catalogo = ' + js(d) + ';\n';
}

function criaturas(sb) {
	const Vinculos = require(path.join(RAIZ, 'js/motor/vinculos.js'));
	const plano = v => JSON.parse(JSON.stringify(v));
	// se valida con TODAS las criaturas (nombres e ids únicos) y solo viajan las válidas con carta: el resultado de aplicarlas no cambia
	const r = Vinculos.validar(plano({cartas: sb.Game.CARTAS, criaturas: sb.Game.CRIATURAS, habilidades: sb.Game.HABILIDADES}));
	r.errores.forEach(e => console.warn('basico_datos: ' + e + '. Se omite.'));
	const lista = r.validos.map(v => {
		const k = v.criatura;
		return {id: k.id, nombre: k.nombre, tipo: k.tipo, elemento: k.elemento, nivel: k.nivel, carta: k.carta, habilidad: k.habilidad};
	});
	const habs = r.validos.filter(v => v.habilidad).map(v => v.habilidad);
	const imagenes = {};   // solo si la tiene (1): aquí las ilustraciones son basico/img/c/ID.jpg, no los archivos de img/cards
	lista.forEach(k => { if (sb.Game.CARD_IMAGES[k.id]) imagenes[k.id] = 1; });
	return cabecera('js/datos/criaturas.js, habilidades.js e imagenes_cartas.js') + 'Game.CARD_IMAGES = ' + js(imagenes) + ';\nGame.CRIATURAS = ' + js(lista) + ';\nGame.HABILIDADES = ' + js(habs) + ';\n';
}

function ajustes() {
	const sb = ejecutar(['js/motor/engine.js', 'js/ajustes/settings.js']);
	const G = sb.Game;
	if (!G.settings.RANDOM_DECKS) throw new Error('settings.RANDOM_DECKS = false: el modo básico no carga deck1.js ni deck2.js');
	const d = {
		settings: {RANDOM_DECKS: G.settings.RANDOM_DECKS, SOLO_CARTAS_CON_CRIATURA: G.settings.SOLO_CARTAS_CON_CRIATURA,
			SOLO_CARTAS_CON_IMAGEN: G.settings.SOLO_CARTAS_CON_IMAGEN},
		reglasBase: G.REGLAS_BASE,
		bonos: G.BONUS_OPTIONS.map(o => {
			const x = {on: o.on, off: o.off};
			if (o.variante) x.variante = {clave: o.variante.clave, valores: o.variante.opciones.map(v => v.valor)};
			return x;
		}),
		BONOS_KEY: G.BONOS_KEY,
		OPTIONS_KEY: G.OPTIONS_KEY,
		BONUS_TEXT: G.BONUS_TEXT,
		BONUS_ELEMENTAL_TEXT: G.BONUS_ELEMENTAL_TEXT,
		BONUS_COLOR: G.BONUS_COLOR
	};
	return cabecera('js/ajustes/settings.js') + 'BASICO.AJUSTES = ' + js(d) + ';\n';
}

/** @return {Object} {nombre de archivo de basico/datos: contenido} */
function generar() {
	const sb = ejecutar(['js/datos/cartas.js', 'js/datos/criaturas.js', 'js/datos/habilidades.js', 'js/datos/imagenes_cartas.js']);
	return {'catalogo.js': catalogo(sb.Game.CARTAS), 'criaturas.js': criaturas(sb), 'ajustes.js': ajustes()};
}

/** Archivos que faltan o no coinciden con lo que se generaría ahora (los fines de línea de git no cuentan). */
function pendientes(salida) {
	return Object.keys(salida).filter(n => {
		const f = path.join(DESTINO, n);
		return !fs.existsSync(f) || fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') !== salida[n];
	});
}

module.exports = {generar, pendientes};

if (require.main === module) {
	const salida = generar(), viejos = pendientes(salida);
	if (process.argv.indexOf('--comprobar') >= 0) {
		if (viejos.length) { console.error('basico/datos no está al día: ' + viejos.join(', ') + ' (node tools/basico_datos.js)'); process.exit(1); }
		console.log('basico/datos al día');
	} else {
		fs.mkdirSync(DESTINO, {recursive: true});
		viejos.forEach(n => fs.writeFileSync(path.join(DESTINO, n), salida[n]));
		console.log('basico/datos: ' + (viejos.length ? 'escrito ' + viejos.join(', ') : 'sin cambios'));
	}
}
