// Carga la versión completa en Node con stubs de jaws/DOM/audio (no dibuja nada).
// Devuelve el juego creado y `ev(código)`, que evalúa código DENTRO del closure de Game
// (acceso a board, playerHand, playerMana, playCard, ...). Lo usan prueba_humo.js y prueba_reglas.js.
const fs = require('fs'), vm = require('vm'), path = require('path');
const noop = function() {};
function mk() {
	return new Proxy(function() {}, {
		get: (t, k) => k === 'frames' ? new Array(400).fill(0).map(() => mk()) :
			(k === 'width' || k === 'height') ? 100 : (k === Symbol.toPrimitive ? () => 0 : mk()),
		apply: () => mk(), construct: () => mk(), set: () => true
	});
}
const howl = function() { return {play: noop, stop: noop, volume: noop, mute: noop, loop: noop, on: noop}; };

module.exports = function cargar(root) {
	root = root || path.join(__dirname, '..');
	const handlers = {};
	const jr = {width: 1600, height: 900, canvas: {width: 1600, height: 900}, context: mk(), game_loop: {tick_duration: 16},
		on_keydown: (k, f) => { [].concat(k).forEach(x => handlers[x] = f); }, useSmoothScaling: noop,
		assets: {add: noop, get: () => mk(), isLoaded: () => true, getOrLoad: () => mk()},
		Sprite: function() { return mk(); }, SpriteSheet: function() { return {frames: new Array(400).fill(0).map(() => mk())}; },
		preventDefaultKeys: noop};
	const jaws = new Proxy(jr, {get: (t, k) => k in t ? t[k] : mk()});
	const sb = {console, Math, Array, Object, JSON, Date, setTimeout, clearTimeout, Image: noop, Audio: noop, jaws, Howl: howl,
		Howler: {mute: noop, volume: noop},
		window: {innerWidth: 1600, innerHeight: 900, addEventListener: noop, jaws, Howl: howl, Howler: {mute: noop, volume: noop}},
		document: {addEventListener: noop, body: {style: {}}, getElementById: () => ({style: {}, addEventListener: noop, src: '', classList: {add: noop, remove: noop, toggle: noop, contains: () => false}, contains: () => false, querySelector: () => null, querySelectorAll: () => [], innerHTML: ''}),
			createElement: () => ({getContext: () => mk(), style: {}})}};
	vm.createContext(sb);
	for (const f of ['js/motor/engine.js', 'js/motor/mazos_logica.js', 'js/juego/main.js', 'js/juego/reglas.js', 'js/grafica/pantalla.js', 'js/grafica/dibujo.js', 'js/grafica/pila_mano.js', 'js/ajustes/settings.js', 'js/ajustes/niveles_ia.js', 'js/datos/musica.js', 'js/sonido/sound.js', 'js/datos/sonido_lugares.js', 'js/sonido/ambiente_sonoro.js', 'js/grafica/images.js', 'js/grafica/fx.js', 'js/grafica/gauge.js', 'js/grafica/victorias.js', 'js/juego/tension.js', 'js/grafica/ambiente.js', 'js/datos/cartas.js', 'js/datos/imagenes_cartas.js', 'js/datos/criaturas.js', 'js/motor/vinculos.js', 'js/datos/colecciones.js', 'js/datos/creditos.js','js/datos/deck1.js', 'js/datos/deck2.js', 'js/grafica/card.js', 'js/motor/ai.js', 'js/motor/ia_niveles.js', 'js/interfaz/viewer.js', 'js/interfaz/ayuda_reglas.js', 'js/interfaz/titulo.js', 'js/interfaz/mazos.js', 'js/nfc/nfc.js', 'js/interfaz/nfc_ui.js', 'js/nfc/lector.js', 'js/datos/chips.js', 'js/nfc/chips.js', 'js/interfaz/chips_ui.js', 'js/interfaz/lector_ui.js', 'js/red/red.js', 'js/red/red_ui.js', 'js/datos/personajes.js', 'js/datos/tutorial.js', 'js/interfaz/trika.js', 'js/interfaz/consejos.js', 'js/interfaz/pista.js', 'js/juego/tutorial_logica.js', 'js/juego/progreso.js', 'js/datos/aventura.js', 'js/datos/npcs.js', 'js/datos/personajes_arte.js', 'js/datos/escenas.js', 'js/juego/postura.js', 'js/juego/nombres.js', 'js/juego/perfil.js', 'js/juego/hitos.js', 'js/juego/medallas.js', 'js/juego/economia.js', 'js/datos/acertijos.js', 'js/juego/torneo.js', 'js/juego/ia_trama.js', 'js/juego/trama.js', 'js/juego/espejo.js', 'js/juego/actividades.js', 'js/juego/bazar.js', 'js/juego/mercaderes.js', 'js/juego/costura.js', 'js/juego/de_paso.js', 'js/grafica/adornos.js', 'js/juego/aventura.js', 'js/juego/atlas.js', 'js/juego/novela.js', 'js/interfaz/murales.js', 'js/interfaz/novela_ui.js', 'js/interfaz/mochila.js', 'js/interfaz/tienda.js', 'js/grafica/nubes.js', 'js/interfaz/codice_ui.js', 'js/interfaz/torneo_ui.js', 'js/juego/fichas.js', 'js/interfaz/mapa.js', 'js/juego/banco.js', 'js/interfaz/premios.js', 'js/interfaz/banco_ui.js', 'js/interfaz/globos.js', 'js/juego/album.js', 'js/interfaz/fin_partida.js', 'js/juego/tutorial.js', 'js/juego/historial.js', 'js/juego/central.js', 'js/juego/estadisticas.js', 'js/interfaz/estadisticas_ui.js', 'js/interfaz/mis_estadisticas.js']
		.concat(fs.existsSync(path.join(root, 'js/interfaz/album_ui.js')) ? ['js/interfaz/album_ui.js'] : [])) {
		let src = fs.readFileSync(path.join(root, f), 'utf8');
		if (f === 'js/juego/main.js')
			src = src.replace('this.setup = function() {', 'this.setup = function() { this.__eval = function(c) { return eval(c); };');
		vm.runInContext(src, sb, {filename: f});
	}
	vm.runInContext("Game.loadDecks();" +
		"for (var k in Game.Sound) if (Game.Sound[k] && typeof Game.Sound[k] !== 'function') Game.Sound[k] = {play(){}, stop(){}, volume(){}};", sb);
	// las pruebas arrancan sin menú: modo de pruebas (como la partida de siempre, con las opciones guardadas)
	vm.runInContext("Game.aplicarModo('pruebas');", sb);
	const game = vm.runInContext('new Game()', sb);
	game.setup();
	return {sb, game, handlers, ev: (c) => game.__eval(c), global: (c) => vm.runInContext(c, sb)};
};
