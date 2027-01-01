"use strict";

/*
 * MODO BÁSICO: lo que el juego principal define en main.js, images.js, card.js y settings.js y que el motor, las reglas y la IA
 * necesitan. Se carga ANTES que todo lo demás y vale igual en la ventana y en el Web Worker (sin window ni document).
 * Ninguna regla se escribe aquí: se replica el modo "cpu" de Game.aplicarModo / Game.cargarBonos / restart() del juego principal y
 * test/prueba_basico_datos.js lo compara con él.
 */
var BASICO = {};

/** Objeto de reglas del motor (como en main.js, una función con propiedades). */
function Game() {}

var Card = {RANK_TOP: 0, RANK_RIGHT: 1, RANK_BOTTOM: 2, RANK_LEFT: 3};

Game.Element = {NEUTRAL: 0, FUEGO: 1, AGUA: 2, TIERRA: 3, RAYO: 4, HIELO: 5, VIENTO: 6, VENENO: 7, BOSQUE: 8};
Game.rules = {OPEN: false, ELEMENTAL: true};
Game.settings = {};
Game.modo = "cpu";   // Game.Progreso solo anota en este modo

BASICO.global = (typeof self !== "undefined") ? self : this;

/** Orden de carga, relativo a basico/. En el Worker (basico/js/) a cada ruta de la segunda en adelante se le antepone "../". */
BASICO.SCRIPTS = [
	"js/adaptador.js",
	"../js/motor/engine.js",
	"../js/motor/vinculos.js",
	"../js/juego/reglas.js",
	"../js/ajustes/niveles_ia.js",
	"../js/ajustes/version.js",
	"../js/motor/ai.js",
	"../js/motor/ia_niveles.js",
	"../js/motor/mazos_logica.js",
	"../js/interfaz/mazos.js",
	"../js/juego/progreso.js",
	"datos/ajustes.js",
	"datos/catalogo.js",
	"datos/criaturas.js",
	"js/catalogo.js"
];

// ---------------------------------------------------------------- temporizadores (todos pasan por aquí: en reposo no queda ninguno)

BASICO.reloj = (function() {
	var g = BASICO.global, activos = {}, n = 0, total = 0;
	function alta(poner, quitar, fn) {
		var id = ++n;
		total++;
		activos[id] = {quitar: quitar, real: poner(function(t) {
			if (!activos[id]) return;
			delete activos[id];
			total--;
			fn(t);
		})};
		return id;
	}
	return {
		esperar: function(fn, ms) {
			return alta(function(f) { return g.setTimeout(function() { f(); }, ms || 0); }, function(r) { g.clearTimeout(r); }, fn);
		},
		cuadro: function(fn) {
			if (!g.requestAnimationFrame) return BASICO.reloj.esperar(function() { fn(Date.now()); }, 16);
			return alta(function(f) { return g.requestAnimationFrame(f); }, function(r) { g.cancelAnimationFrame(r); }, fn);
		},
		cancelar: function(id) {
			var a = activos[id];
			if (!a) return;
			delete activos[id];
			total--;
			a.quitar(a.real);
		},
		pendientes: function() { return total; }
	};
})();

// ---------------------------------------------------------------- guardado (localStorage)

/** localStorage o null (Worker, modo privado...). Las lecturas y escrituras van siempre en try/catch. */
BASICO.almacen = function() {
	try { return BASICO.global.localStorage || null; } catch (e) { return null; }
};
function basicoLeer(clave) {
	var a = BASICO.almacen();
	return a ? a.getItem(clave) : null;
}

/** Como Game.validarBonos: solo claves del panel de bonos con un valor permitido. */
BASICO.validarBonos = function(reglas) {
	var out = {}, permitidos = {}, bonos = BASICO.AJUSTES.bonos, i, k, o, tiene = Object.prototype.hasOwnProperty;
	if (!reglas || typeof reglas !== "object" || reglas instanceof Array) return out;
	for (i = 0; i < bonos.length; i++) {
		o = bonos[i];
		for (k in o.on) permitidos[k] = [o.on[k]];
		for (k in o.off) permitidos[k] = (permitidos[k] || []).concat([o.off[k]]);
		if (o.variante) permitidos[o.variante.clave] = o.variante.valores;
	}
	for (k in reglas)
		if (tiene.call(reglas, k) && tiene.call(permitidos, k) && permitidos[k].indexOf(reglas[k]) >= 0)
			out[k] = reglas[k];
	return out;
};

/** Como Game.leerBonosGuardados (incluida la migración desde las opciones antiguas), pero SIN escribir nunca. */
BASICO.leerBonos = function() {
	try {
		var raw = basicoLeer(BASICO.AJUSTES.BONOS_KEY), d, g, viejas = {}, k;
		if (raw !== null && raw !== undefined) {
			try { d = JSON.parse(raw); } catch (e0) { d = null; }
			return (d && d.v === 1) ? BASICO.validarBonos(d.reglas) : {};
		}
		g = JSON.parse(basicoLeer(BASICO.AJUSTES.OPTIONS_KEY) || "null");
		if (!g || typeof g !== "object") return {};
		for (k in (g.reglas || {})) if (!(k === "BONUS_ULTRA" && g.v !== 2)) viejas[k] = g.reglas[k];
		return BASICO.validarBonos(viejas);
	} catch (e) { return {}; }
};

// ---------------------------------------------------------------- reglas

function basicoPoner(k, v) {
	try { Game[k] = v; } catch (e) { /* solo lectura (ELEMENTAL sale de Game.rules) */ }
}

/** Reglas del modo contra la CPU: las del motor más los bonos guardados (con `almacen` false, solo las del motor). */
BASICO.cargarReglas = function(almacen) {
	var d = Engine.DEFAULT_RULES, k, bonos;
	Game.quitarReglasDeNivel();
	for (k in d) basicoPoner(k, d[k]);
	Game.rules.OPEN = BASICO.AJUSTES.reglasBase.OPEN;
	Game.rules.ELEMENTAL = BASICO.AJUSTES.reglasBase.ELEMENTAL;
	Game.settings.OPPONENT_AI = true;
	Game.settings.GRAVEYARD_ACTIONS = false;
	if (almacen === false) return;
	bonos = BASICO.leerBonos();
	for (k in bonos) basicoPoner(k, bonos[k]);
	Game.ponerReglasDeNivel(BASICO.leerNivel());
};

/** Copia {clave: valor} de las reglas efectivas, enviable por postMessage. */
BASICO.reglasPlanas = function() {
	var out = {}, k, v;
	for (k in Engine.DEFAULT_RULES) {
		v = Game[k];
		out[k] = (v && typeof v === "object") ? JSON.parse(JSON.stringify(v)) : v;
	}
	out.ELEMENTAL = Game.rules.ELEMENTAL;
	return out;
};

/** En el Worker: pone las reglas que llegan en el mensaje (BASICO.reglasPlanas). */
BASICO.aplicarReglas = function(planas) {
	var k;
	for (k in planas) if (k !== "ELEMENTAL") basicoPoner(k, planas[k]);
	if (planas && planas.ELEMENTAL !== undefined) Game.rules.ELEMENTAL = planas.ELEMENTAL;
};

// ---------------------------------------------------------------- arranque

/**
 * Monta el catálogo, las criaturas, las reglas y (con `almacen`, por defecto) lo guardado. Llamar una vez, tras cargar BASICO.SCRIPTS.
 * @param {{almacen: (boolean|undefined)}=} opciones  almacen false = Worker: las reglas llegan después con BASICO.aplicarReglas
 */
BASICO.preparar = function(opciones) {
	var almacen = !opciones || opciones.almacen !== false, a = BASICO.AJUSTES, k;
	for (k in a.settings) Game.settings[k] = a.settings[k];
	if (!BASICO.preparado) {
		BASICO.montarCatalogo();
		Vinculos.aplicarA(Game);
		BASICO.preparado = true;
	}
	Game.BONUS_TEXT = a.BONUS_TEXT;
	Game.BONUS_ELEMENTAL_TEXT = a.BONUS_ELEMENTAL_TEXT;
	Game.BONUS_COLOR = a.BONUS_COLOR;
	BASICO.cargarReglas(almacen);
	if (almacen) {
		Game.settings.AI_OPPONENT = BASICO.leerNivel();
		BASICO.prepararMazos();
	}
};

/** Texto en pantalla de un evento "bonus" (como Game.bonusText). */
BASICO.textoBono = function(b) {
	if (b.tipo === "ELEMENTAL" && Game.BONUS_ELEMENTAL_TEXT[b.nivel]) return Game.BONUS_ELEMENTAL_TEXT[b.nivel];
	return Game.BONUS_TEXT[b.tipo] || ("¡" + b.tipo + "!");
};

// ---------------------------------------------------------------- niveles

/** ¿Está abierto este nivel? (progreso guardado, como en el juego principal) */
BASICO.nivelAbierto = function(nivel) {
	return Game.Progreso.desbloqueado(nivel, Game.Progreso.leer(), Game.Progreso.todo());
};
/** Nivel guardado (trika.nivelIA); uno aún cerrado = el primero, como Game.aplicarModo("cpu"). */
BASICO.leerNivel = function() {
	var n = Game.nivelGuardado();
	return BASICO.nivelAbierto(n) ? n : Game.NIVEL_INICIAL;
};
BASICO.guardarNivel = function(nivel) { Game.guardarNivel(nivel); };

// ---------------------------------------------------------------- mazos y partida

/**
 * Game.Mazos (js/interfaz/mazos.js, tal cual) con su lógica precargada solo con las cartas que pueden hacer falta: las que una persona
 * puede usar y las de los mazos guardados o activo. Así no se enriquecen las 10.000 cartas en la tablet y la legalidad es la misma.
 */
BASICO.prepararMazos = function() {
	var M = Game.Mazos, usadas = {}, lista = M.listar(), activo = M.activo(), m = activo ? M.buscar(activo) : null, cartas = [], limitadas = Game.cartasLimitadas(), i, j, id;
	if (m) lista.push(m);
	for (i = 0; i < lista.length; i++)
		for (j = 0; j < lista[i].ids.length; j++) usadas[lista[i].ids[j]] = true;
	for (i = 0; i < Game.CARTAS.length; i++) {
		id = Game.CARTAS[i].id;
		// con cartas reservadas solo se pregunta por las que tienen criatura (cartaDisponible mira además que tengan ilustración)
		if (usadas[id] || ((!limitadas || Game.CRIATURA_DE[id]) && Game.cartaDisponible(id))) cartas.push(Game.CARTAS[i]);
	}
	M._logica = CreadorMazos.crear(Engine, cartas, {disponible: Game.cartaDisponible});
};

/**
 * Partida contra la CPU, como restart() de js/juego/main.js: la persona (azul) juega con su mazo activo o, sin él, con uno al azar de
 * cartas disponibles; la CPU, con uno de los 100 hechos. Deja los avisos del mazo en BASICO.avisos.
 * @param {{semilla: (number|undefined), nivel: (string|undefined), azar: (boolean|undefined)}=} opciones  azar: mazo al azar aunque haya uno activo
 * @return {Object} estado del motor (fase "auction" o "turn")
 */
BASICO.nuevaPartida = function(opciones) {
	opciones = opciones || {};
	var nivel = opciones.nivel || BASICO.leerNivel(), sel, completos, alAzar, lado, state;
	if (!Game.NIVELES_IA[nivel] || !BASICO.nivelAbierto(nivel)) nivel = Game.NIVEL_INICIAL;
	Game.settings.AI_OPPONENT = nivel;
	Game.ponerReglasDeNivel(nivel);   // Novato, sin elementos (como Game.aplicarModo)
	var options = {rules: Game, seed: opciones.semilla, makeCard: Engine.makeCard, catalog: Game.CARTAS};
	BASICO.prepararMazos();
	sel = opciones.azar ? {player: null, opponent: null, avisos: []} : Game.Mazos.seleccionPartida("cpu");
	if (sel.player || sel.opponent) options.mazosIds = {player: sel.player, opponent: sel.opponent};
	BASICO.avisos = sel.avisos;
	if (options.seed === undefined) options.seed = Math.floor(Math.random() * 4294967296) >>> 0;
	completos = options.mazosIds || {player: null, opponent: null};
	alAzar = Game.Mazos.completarAzar(options.seed, completos, ["player"]);
	if (completos.player || completos.opponent) options.mazosIds = completos;
	state = Engine.createGame(options);
	for (lado in alAzar) { state.deckInfo[lado].fuente = "aleatorio"; state.deckInfo[lado].set = alAzar[lado] || undefined; }
	Game.Progreso.empezar(nivel, state);
	return state;
};
