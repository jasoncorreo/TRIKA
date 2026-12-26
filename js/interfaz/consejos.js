"use strict";

/**
 * CONSEJOS DE LA GUÍA (17-dic-2026; Game.GUIDE_NAME): globos pequeños que explican algo la primera vez que pasa en una partida. Solo en «Contra la CPU» y en la
 * lección 23 de Aprende TRIKA (no en red, Pruebas, Dos jugadores ni en las demás lecciones). Cada consejo sale una sola vez y se cierra solo
 * (~6 s); de uno en uno, con una cola corta de 2 (los que no caben no se marcan como vistos). «No volver a mostrar» apaga la opción.
 * Textos: Game.CONSEJOS_TRIKA = [{id, texto}] (js/datos/tutorial.js; aquí hay respaldos). Estado: localStorage «trika.consejos» = {activos, vistos}.
 * La detección es pura (detectar(eventos, estado) → ids); los eventos llegan antes que la animación, así que el globo espera a que acabe.
 */
Game.Consejos = {
	CLAVE: "trika.consejos",
	TIEMPO_MS: 6000,
	COLA_MAX: 2,
	cola: [],
	actual: null,

	RESPALDO: {
		captura: "¡Tuya! Una carta capturada ya cuenta para tus líneas.",
		meCapturan: "Te la han quitado. Puedes recuperarla si la capturas tú.",
		linea: "¡Línea! Cada carta le quita 1 de vida al rival.",
		lineaRival: "¡Ay! Intenta cortar sus líneas antes de que tenga 3.",
		bono: "¡Un bono! Es maná de regalo por jugar bien.",
		combo: "¡COMBO! Juntar bonos distintos da todavía más maná.",
		manaBajo: "Poco maná, tu esencia. Puedes sacrificar o exhumar antes de colocar.",
		manoCorta: "Quedan pocas cartas. Sacrificar una es perderla: piénsalo.",
		vidaBaja: "Poca vida, pero ahora tus bonos valen el doble. ¡Resiste!",
		nexosRival: "¡Cuidado! Si consigue la cuarta esquina, gana.",
		triadaRival: "Forma una línea tuya y le apagarás los símbolos.",
		casiLleno: "Tablero casi lleno. Si se llena sin líneas, los dos pierden 8 de vida.",
		mazoCorto: "Poco mazo, poco poder. Si no puedes robar, pierdes.",
		exhumar: "Has profanado el cementerio. Ese maná se paga con vida: 1 por carta.",
		nexo: "¡NEXO! Las esquinas son lugares sagrados: colocar ahí da maná.",
		triada: "Un símbolo encendido. Con los 3 ganas; una línea rival los apaga."
	},

	// ---------------------------------------------------------------- estado guardado

	/** {activos, vistos} validado. */
	leer: function() {
		var v = {activos: true, vistos: []};
		try {
			var r = JSON.parse(window.localStorage.getItem(Game.Consejos.CLAVE) || "null");
			if (r && typeof r === "object") {
				if (typeof r.activos === "boolean") v.activos = r.activos;
				if (Array.isArray(r.vistos)) r.vistos.forEach(function(id) { if (typeof id === "string" && id.length < 40 && v.vistos.indexOf(id) < 0) v.vistos.push(id); });
			}
		} catch (e) { /* sin almacenamiento: valores por defecto */ }
		return v;
	},
	guardar: function(v) {
		try { window.localStorage.setItem(Game.Consejos.CLAVE, JSON.stringify(v)); } catch (e) { /* solo esta sesión */ }
	},
	activos: function() { return Game.Consejos.leer().activos; },
	/** Enciende o apaga la opción del menú (vale en todos los modos). */
	fijar: function(on) {
		var v = Game.Consejos.leer();
		v.activos = !!on;
		Game.Consejos.guardar(v);
		if (!on) Game.Consejos.reiniciar();
		if (Game.updateHelpDisplay) Game.updateHelpDisplay();
	},
	alternar: function() { Game.Consejos.fijar(!Game.Consejos.activos()); },
	/** «No volver a mostrar»: apaga todos los consejos. */
	apagar: function() { Game.Consejos.fijar(false); },

	/** ¿Se dan consejos en este modo? (Contra la CPU y la lección 23) */
	aplica: function() {
		return Game.modo === "cpu" || (Game.modo === "tutorial" && !!Game.Tutorial && Game.Tutorial.esReal && Game.Tutorial.esReal());
	},

	texto: function(id) {
		var l = Game.CONSEJOS_TRIKA || [], i;
		for (i = 0; i < l.length; i++) if (l[i] && l[i].id === id && l[i].texto) return l[i].texto;
		return Game.Consejos.RESPALDO[id] || "";
	},

	// ---------------------------------------------------------------- detección (pura)

	/**
	 * Ids de consejos que piden los eventos de una acción y el estado de después (en orden, sin repetir). No mira lo ya visto.
	 * Pasan a la partida en curso: captura, meCapturan, linea, lineaRival, bono, combo, exhumar, nexo, triada (eventos) y manaBajo, manoCorta, mazoCorto (al empezar tu
	 * turno), vidaBaja, casiLleno, nexosRival, triadaRival (al empezar tu turno o tras una colocación).
	 */
	detectar: function(eventos, state) {
		var ids = [], E = Engine, i, e, suyo = false, jugada = false;
		function add(id) { if (ids.indexOf(id) < 0) ids.push(id); }
		for (i = 0; i < (eventos || []).length; i++) {
			e = eventos[i];
			if (e.type === "capture") add(e.owner === E.PLAYER ? "captura" : "meCapturan");
			else if (e.type === "lines") add(e.owner === E.PLAYER ? "linea" : "lineaRival");
			else if (e.type === "bonus" && e.jugador === E.PLAYER) {
				add(e.tipo === "COMBO" ? "combo" : "bono");
				if (e.tipo === "NEXO") add("nexo");
			}
			else if (e.type === "sacrifice" && e.exhume && e.owner === E.PLAYER) add("exhumar");
			else if (e.type === "triadaMarcador" && e.enciende && e.jugador === E.PLAYER) add("triada");
			else if (e.type === "turn" && e.owner === E.PLAYER) suyo = true;
			else if (e.type === "place") jugada = true;
		}
		if (!state || E.isOver(state)) return ids;
		if (suyo) {
			if (state.player.mana <= 6) add("manaBajo");
			if (state.player.hand.length <= 2) add("manoCorta");
			if (state.player.deck.length <= 5) add("mazoCorto");
		}
		if (suyo || jugada) {
			var vida = E.life(state, E.PLAYER), n = 0, p, cartas = 0, rojos = 0;
			if (vida > 0 && vida <= 5) add("vidaBaja");
			for (p = 0; p < state.board.length; p++) if (state.board[p] !== undefined) cartas++;
			if (cartas >= 14) add("casiLleno");
			if (E.nexosAbiertos(state)) {
				E.nexusCells(state.rules).forEach(function(c) { if (state.board[c] !== undefined && state.board[c].owner === E.OPPONENT) rojos++; });
				if (rojos === 3) add("nexosRival");
			}
			if (E.rule(state.rules, "VICTORIA_TRIADA") && state.opponent.triada) {
				["horizontal", "vertical", "diagonal"].forEach(function(d) { if (state.opponent.triada[d]) n++; });
				if (n === 2) add("triadaRival");
			}
		}
		return ids;
	},

	// ---------------------------------------------------------------- cola y globo

	/** Eventos de una acción del motor (main.js, en handleEvents): los consejos nuevos esperan su turno. */
	alEventos: function(eventos, state) {
		var C = Game.Consejos;
		if (!C.aplica()) return;
		var v = C.leer();
		if (!v.activos) return;
		C.detectar(eventos, state).forEach(function(id) {
			if (v.vistos.indexOf(id) >= 0 || C.cola.indexOf(id) >= 0 || (C.actual && C.actual.id === id)) return;
			if (C.cola.length >= C.COLA_MAX) return;   // no cabe: no se marca como visto, saldrá otra vez
			C.cola.push(id);
		});
	},

	/** Cada fotograma (main.js). `ocupado` = hay una animación en marcha: el globo espera. */
	tick: function(delta, ocupado) {
		var C = Game.Consejos;
		if (C.actual) {
			C.actual.t += delta;
			if (C.actual.t >= C.TIEMPO_MS) C.cerrar();
			return;
		}
		if (!C.cola.length || ocupado || !C.aplica()) return;
		var v = C.leer();
		if (!v.activos) { C.cola = []; return; }
		var id = C.cola.shift();
		if (v.vistos.indexOf(id) < 0) { v.vistos.push(id); C.guardar(v); }
		C.actual = {id: id, t: 0};
		C.dibujar();
	},

	/** Quita el globo (el siguiente de la cola saldrá en el próximo fotograma libre). */
	cerrar: function() {
		var C = Game.Consejos, g = (typeof document !== "undefined") ? document.getElementById("consejo-trika") : null;
		C.actual = null;
		if (g) { g.hidden = true; g.innerHTML = ""; }
	},

	/** Partida nueva o salida al título: sin globo ni cola. */
	reiniciar: function() {
		Game.Consejos.cola = [];
		Game.Consejos.cerrar();
	},

	dibujar: function() {
		var C = Game.Consejos, g = (typeof document !== "undefined") ? document.getElementById("consejo-trika") : null;
		if (!g || !C.actual) return;
		var esc = function(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
		g.className = (Game.settings && Game.settings.REDUCED_FX) ? "cj-quieto" : "";
		g.innerHTML = "<div class=\"cj-fig\" aria-hidden=\"true\">" + Game.Trika.svg("habla") + "</div><div class=\"cj-cuerpo\"><p class=\"cj-texto\">" + esc(C.texto(C.actual.id)) +
			"</p><button type=\"button\" data-cj=\"no\">No volver a mostrar</button></div><button type=\"button\" class=\"cj-x\" data-cj=\"x\" aria-label=\"Cerrar\">×</button>";
		g.hidden = false;
	},

	setup: function() {
		var g = (typeof document !== "undefined") ? document.getElementById("consejo-trika") : null;
		if (!g || !g.addEventListener) return;
		g.addEventListener("click", function(e) {
			var n = e.target;
			while (n && n !== g) {
				if (n.tagName === "BUTTON") {
					if (n.getAttribute("data-cj") === "no") Game.Consejos.apagar(); else Game.Consejos.cerrar();
					return;
				}
				n = n.parentNode;
			}
		}, false);
		g.addEventListener("mousedown", function(e) { e.stopPropagation(); }, false);   // solo el globo captura clics; el resto de la pantalla sigue siendo del juego
	}
};
