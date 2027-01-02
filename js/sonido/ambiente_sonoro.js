"use strict";

/**
 * SONIDO DE LOS LUGARES Y GESTOS DE VOZ (25-dic-2026, pedido del usuario: «que el mundo se sienta vivo»).
 *  - Game.Sonoro: un sonido de fondo por lugar (molino, bosque, mar, volcán...), más bajo que la música, en la Aventura y en las partidas.
 *  - Game.Gestos: risas, suspiros y gruñidos cortos de los personajes al hablar en las escenas y en los duelos de Aventura.
 * Los archivos salen de Game.SONIDO_LUGARES (js/datos/sonido_lugares.js, generado por tools/musica.js desde sounds/ambiente/ y sounds/voces/):
 * lo que no esté en la lista no suena y no falla nada. Interruptores propios en Opciones → Sonido (trika.sonido) y tecla M.
 */

/** Fondo de una escena (Game.FONDOS), fondo de batalla (Game.Ambiente) o pantalla → sonido de lugar. "" = silencio a propósito. */
Game.SONIDO_DE_FONDO = {
	// escenas de la Aventura
	molen_noche: "noche", sendero_faroles: "noche", claro_quemado: "quemado", molino_greta: "molino", molino_interior: "molino_dentro",
	claro_santuarios: "bosque", pozas_luna: "pozas", atajo_rio: "arroyo", cruce_caminos: "bosque", camino_ferrum: "altura", camino_noche: "altura",
	plaza_reloj: "reloj", casa_empenos: "tienda", sotano_estatuas: "sotano", galeria_horas: "reloj", tejados: "altura", canales: "canal", coliseo: "arena", vivero_entrada: "bosque", vivero_fondo: "agua", astillero_dique: "taller", astillero_bodega: "sotano",
	mercado_abierta: "mercado", mercado_cerrada: "mercado", talleres: "taller", pararrayos: "tormenta", cima_tormenta: "tormenta", cima_calma: "altura", cima_violeta: "altura",
	templo_mundo: "sotano", templo_voluntad: "sotano", templo_cartas: "sotano", templo_invocadores: "sotano", templo_suenos: "sotano", templo_esperanza: "sotano", templo_luces: "sotano", templo_blanca: "sotano",
	convocatoria_luces: "noche", despertar_tablero: "nexo", espiritu_candado: "nexo", estatua_sin_rostro: "sotano", sotano_murales: "sotano", torre_dos_sombras: "altura", vitral_luna: "noche", torre_una_sombra: "altura",
	final_mano_abierta: "bosque", final_mano_cerrada: "altura",
	costa: "mar", islas_cielo: "altura", isla_niebla: "isla", glaciar: "hielo", crater: "volcan", desierto: "desierto", zona_muerta: "pantano",
	cala: "mar", pozo_canta: "desierto", desvan: "reloj", ruina_templo: "bosque", nexo_norte: "hielo", nexo_este: "nexo", anden_penny: "mar",
	// fondos de batalla
	bosque: "bosque", agua: "mar", fuego: "volcan", tierra: "desierto", rayo: "tormenta", hielo: "hielo", viento: "altura", veneno: "pantano",
	nexo: "nexo", arena: "arena", isla: "isla", estudio: "tienda", victoria: "", derrota: ""
};
/** Lugares del mapa cuyo sonido no es el de su fondo de batalla. */
Game.SONIDO_DE_LUGAR = {
	"umbra/molen": "noche", "umbra/faroles": "noche", "umbra/quemado": "quemado", "umbra/molino_greta": "molino", "umbra/pozas": "pozas",
	"umbra/atajo_rio": "arroyo", "umbra/camino": "altura",
	"ferrum/plaza": "reloj", "ferrum/sotano": "sotano", "ferrum/tejados": "altura", "ferrum/canales": "canal", "ferrum/coliseo": "arena", "ferrum/astillero": "taller", "umbra/vivero": "bosque", "ferrum/mercado": "mercado",
	"ferrum/talleres": "taller", "ferrum/galeria": "reloj", "umbra/templo": "bosque", "ferrum/desvan": "reloj", "ferrum/relojeria": "tienda"
};

/**
 * Voz de cada personaje: [timbre, tono]. Timbres: hombre, mujer, nino, ulu; tono = velocidad de lectura (menos de 1, más grave y pausada).
 * Es solo sonido; no dice nada de quién es cada uno. Quien no está en la lista no hace gestos: los espíritus de las cartas son solemnes y
 * no llevan voz (docs/LORE.md).
 */
Game.VOZ_DE = {
	ulu: ["ulu", 1], milo: ["nino", 1.12], tam: ["nino", 0.95], novato_del_torneo: ["hombre", 1.16],
	greta: ["mujer", 0.86], maestra_odila: ["mujer", 0.9], rhea_vorn: ["mujer", 0.96], tesa: ["mujer", 1.06], cirel: ["mujer", 0.8], nell: ["mujer", 0.98], isaura_cobre: ["mujer", 0.78],
	edda_krell: ["mujer", 0.84], lotte_brenn: ["mujer", 1.02], maren: ["mujer", 1], vesna: ["mujer", 1.04], invocadora_tormentas: ["mujer", 1.08],
	bram_kessel: ["hombre", 1.08], otto: ["hombre", 0.96], hob_calder: ["hombre", 0.88], corvin_dast: ["hombre", 0.94], ivo_sarn: ["hombre", 1.12],
	lorne_vey: ["hombre", 1.04], oren: ["hombre", 0.92], invocador_viento: ["hombre", 1.06], brann: ["hombre", 0.8], invocador_desierto: ["hombre", 0.9],
	varek: ["hombre", 0.86], encadenador: ["hombre", 0.83], encapuchado: ["hombre", 0.78], doxy: ["mujer", 1.1], tik: ["mujer", 1.16], tok: ["mujer", 1.05], anunciador: ["hombre", 1.06], quincy_tack: ["hombre", 0.98], celia: ["mujer", 0.84], tabitha: ["mujer", 1.02], penny_fairweather: ["mujer", 1.08], monty_flick: ["hombre", 1.1], paso_curioso: ["hombre", 1.14], paso_calculista: ["mujer", 0.94], paso_veterano: ["hombre", 0.87],
	rugo: ["hombre", 0.8], lord_gideon: ["hombre", 0.86], lazuli: ["mujer", 1.09], candy_pop: ["mujer", 1.12], ventisca: ["mujer", 0.96], rosalind: ["mujer", 1.03], ambar: ["mujer", 0.84], honey: ["nino", 1.14],
	billy: ["hombre", 0.92], gideon_pod: ["hombre", 1.1], alistair: ["hombre", 0.9], rowan: ["hombre", 1], sparky: ["nino", 0.98],
	hamish_bacon: ["hombre", 1.07], cedric: ["hombre", 1.03], cassandra: ["mujer", 1], coralie_fisher: ["mujer", 0.92], ruby_holloway: ["mujer", 1.03], locke: ["hombre", 1.13], belladonna_flamel: ["mujer", 0.97], thomas_vance: ["hombre", 0.84], rusty_hamish: ["hombre", 0.82], owen_smith: ["hombre", 0.85], nora_croft: ["mujer", 0.95], otis_boone: ["hombre", 0.89]
};

Game.Sonoro = (function() {
	var S = {};
	/** Segundos en que se cruzan dos vueltas: los archivos traen ya la entrada y la salida suaves de esa duración (tools/sonido/preparar_mundo.py). */
	S.CRUCE = 3;
	S.FUNDIDO = 1200;                 // ms al cambiar de lugar
	S.POR_FASE = [1, 0.75, 0.55];     // en la partida, cuanta más tensión, más manda la música

	var pedido = "", fase = 0, nodo = null, saliendo = [], reloj = null;

	function lista() { return (Game.SONIDO_LUGARES || {}).ambiente || {}; }
	function permitido() { return !Game.isMuted && Game.Sound && Game.Sound.unlocked && Game.Sound.ambienteActivo && Game.Sound.ambienteActivo(); }
	function volumen() { return Math.max(0, Math.min(1, (Game.settings.AMBIENT || 0) * S.POR_FASE[fase])); }
	function parar(n) { if (n && n.pause) n.pause(); if (n && n.removeAttribute) n.removeAttribute("src"); }

	/** Baja un nodo hasta callarlo y lo suelta. */
	function despedir(n) {
		if (!n) return;
		var desde = n.volume, t0 = Date.now();
		saliendo.push(n);
		(function paso() {
			if (saliendo.indexOf(n) < 0) return;   // ya se cortó (silenciar)
			var t = Math.min(1, (Date.now() - t0) / S.FUNDIDO);
			n.volume = Math.max(0, desde * (1 - t));
			if (t < 1) { setTimeout(paso, 50); return; }
			saliendo.splice(saliendo.indexOf(n), 1);
			parar(n);
		})();
	}

	/** Empieza una vuelta del sonido pedido y prevé la siguiente, que entra encima del final de esta. */
	function vuelta(url) {
		if (typeof Audio !== "function") return;
		var n = new Audio(), previsto = false;
		var prever = function() {
			if (n !== nodo || previsto || !isFinite(n.duration) || !n.duration) return;
			var falta = n.duration - S.CRUCE - n.currentTime;
			if (falta > 1) return;
			previsto = true;
			reloj = setTimeout(function() { if (n === nodo && permitido()) vuelta(url); }, Math.max(0, falta * 1000));
		};
		nodo = n;
		n.volume = volumen();
		n.preload = "auto";
		if (n.addEventListener) {
			n.addEventListener("timeupdate", prever, false);
			n.addEventListener("ended", function() { if (n === nodo && permitido()) vuelta(url); }, false);   // reloj frenado (pestaña al fondo)
			n.addEventListener("error", function() { if (n === nodo) nodo = null; }, false);                 // no carga: silencio
		}
		n.src = url;
		var p = n.play();
		if (p && p["catch"]) p["catch"](function() { if (n === nodo) nodo = null; });   // bloqueado: se reintenta con el siguiente gesto
	}

	function cortar() {
		clearTimeout(reloj);
		saliendo.splice(0).forEach(parar);
		parar(nodo);
		nodo = null;
	}

	/** Sonido de lugar pedido ("" = ninguno). Solo para pruebas y consulta. */
	S.actual = function() { return pedido; };
	S.suena = function() { return !!nodo; };

	/** Pone el sonido de un lugar; si ya es ese, sigue sin cortarse. */
	S.poner = function(clave) {
		clave = clave || "";
		if (clave === pedido) { S.aplicar(); return; }
		pedido = clave;
		clearTimeout(reloj);
		despedir(nodo);
		nodo = null;
		S.aplicar();
	};
	S.callar = function() { fase = 0; S.poner(""); };

	/** Fondo de una escena o de una partida. */
	S.fondo = function(id) { S.poner(Game.SONIDO_DE_FONDO[id]); };
	/** Lugar del mapa ("bosque", "umbra/molen"). */
	S.lugar = function(id) { fase = 0; S.poner(S.deLugar(id)); };
	S.deLugar = function(id) {
		var f = Game.Ambiente && Game.Ambiente.LUGARES[id];
		return Game.SONIDO_DE_LUGAR[id] || (f && Game.SONIDO_DE_FONDO[f]) || "";
	};
	/** Partida: empieza en calma; el lugar de la Aventura manda sobre el fondo pintado. */
	S.partida = function(fondo, lugar) { fase = 0; S.poner((lugar && S.deLugar(lugar)) || Game.SONIDO_DE_FONDO[fondo]); };
	S.fase = function(n) { fase = Math.max(0, Math.min(2, n || 0)); if (nodo) nodo.volume = volumen(); };

	/** Aplica el estado: silencio (M), opción «Ambiente» y permiso del navegador (primer gesto). */
	S.aplicar = function() {
		if (!permitido()) { cortar(); return; }
		if (nodo) { nodo.volume = volumen(); return; }
		if (pedido && lista()[pedido]) vuelta(lista()[pedido]);
	};
	return S;
})();

Game.Gestos = (function() {
	var G = {};
	/** Expresión de la escena → gesto. Neutral no suena. */
	G.DE_EXPRESION = {alegre: "risa", enojo: "enojo", sorpresa: "sorpresa", duda: "duda", tristeza: "suspiro"};
	/** Momento de un duelo (Game.Globos) → gesto. */
	G.DE_MOMENTO = {al_capturar: "risa", al_dominar_zona: "risa", al_recibir_dano: "enojo"};
	/** Pausa mínima entre dos gestos (ms): son un adorno, no un comentario a cada frase. */
	G.PAUSA = 5000;

	var nodo = null, ultimo = -1e9, vista = {}, anterior = {};

	function lista(timbre, gesto) { return ((Game.SONIDO_LUGARES || {}).voces || {})[timbre + "-" + gesto] || []; }

	/** Escena nueva: cada personaje vuelve a poder saludar con su gesto. */
	G.escena = function() { vista = {}; };

	/** Alguien habla con una expresión: hay gesto solo si le cambió la cara desde su frase anterior. */
	G.habla = function(quien, expresion) {
		var antes = vista[quien];
		vista[quien] = expresion || "neutral";
		return antes !== vista[quien] && G.hacer(quien, G.DE_EXPRESION[expresion]);
	};
	G.duelo = function(quien, momento) { return G.hacer(quien, G.DE_MOMENTO[momento]); };

	/** Hace sonar un gesto. @return {boolean} si sonó */
	G.hacer = function(quien, gesto) {
		var v = Game.VOZ_DE[quien], l = v && gesto ? lista(v[0], gesto) : [], k = v && v[0] + gesto, i, p;
		if (!l.length || Game.isMuted || !Game.Sound.unlocked || !Game.Sound.vocesActivas() || typeof Audio !== "function") return false;
		if (Date.now() - ultimo < G.PAUSA) return false;
		i = Math.floor(Math.random() * l.length);
		if (l.length > 1 && i === anterior[k]) i = (i + 1) % l.length;
		anterior[k] = i;
		ultimo = Date.now();
		G.callar();
		nodo = new Audio(l[i]);
		nodo.volume = Math.max(0, Math.min(1, Game.settings.VOICES || 0));
		// el tono cambia de verdad (más grave = más lento), sin corregirlo
		nodo.preservesPitch = nodo.mozPreservesPitch = nodo.webkitPreservesPitch = false;
		nodo.playbackRate = v[1];
		p = nodo.play();
		if (p && p["catch"]) p["catch"](function() { /* bloqueado o sin archivo: sin gesto */ });
		return true;
	};
	/** Banco de pruebas: sin esperar la pausa entre dos gestos. */
	G.probar = function(quien, gesto) { ultimo = -1e9; return G.hacer(quien, gesto); };
	G.callar = function() { if (nodo && nodo.pause) nodo.pause(); nodo = null; };
	return G;
})();
