"use strict";

/**
 * APRENDER (fase C): controlador de las 8 lecciones (datos en js/datos/tutorial.js, Game.LECCIONES).
 * Parte pura (sin pantalla; la usa test/prueba_tutorial.js): opcionesPartida, prepararPartida (jugadas previas), jugadaRival (guion),
 * crearSeguimiento / observar (los pasos y la meta avanzan al ver los eventos del motor).
 * Parte de pantalla: recuadro de guía HTML (#tutorial-guia, lateral), resaltado de casilla/carta (main.js lo dibuja), progreso en
 * localStorage "trika.tutorial" (lecciones superadas). main.js llama a: empezar (al crear la partida), alEventos (tras cada acción del motor),
 * jugadaRival (turno del rival) y resaltado (dibujo).
 */
Game.Tutorial = {
	PROGRESO_KEY: "trika.tutorial",
	/** Lección en curso (1-6) o 0. */
	actual: 0,
	/** Seguimiento de la lección en curso (ver crearSeguimiento). */
	seg: null,

	// ---------------------------------------------------------------- datos

	leccion: function(n) { return (Game.LECCIONES || [])[n - 1]; },

	/** Reglas que Aprender apaga en todas las lecciones: sus guiones y textos son anteriores a ellas (p. ej. «perdió 3 de vida» sin ¡PRIMER GOLPE!). */
	REGLAS_BASE: {FIRST_PLAYER_LINE_BONUS_DAMAGE: 0, BONUS_TRIADA: false, BONUS_VINCULO: false, BONUS_ASEDIO: false, BONUS_RACHA: false,
		BONUS_UMBRAL: false, BONUS_RESILIENCIA: false, BONUS_ULTRA: false, VICTORIA_NEXOS: false, VICTORIA_TRIADA: false},   // las lecciones 7 y 8 encienden la suya

	/** Reglas de la lección sobre las del juego (Game): se aplican al crear la partida (el modo tutorial ya puso las de por defecto). */
	aplicarReglas: function(lec) {
		for (var b in Game.Tutorial.REGLAS_BASE)
			Game[b] = Game.Tutorial.REGLAS_BASE[b];
		for (var k in (lec.reglas || {}))
			Game[k] = lec.reglas[k];
	},

	/** Elementos del tablero de la lección: 16 casillas, todas sin elemento salvo las indicadas (casilla 1-16 → nombre). */
	elementosDe: function(lec) {
		var out = [], i;
		for (i = 0; i < 16; i++)
			out.push(0);
		for (var k in (lec.elementos || {}))
			out[Number(k) - 1] = Engine.ELEMENTS[lec.elementos[k]];
		return out;
	},

	/** Marcadores iniciales de Tríada de la lección ({azul: [direcciones], rojo: [...]}) en el formato de Engine.createGame ({player: {horizontal: true}, opponent: ...}). */
	triadaDe: function(lec) {
		var out = {player: {}, opponent: {}}, lados = {azul: "player", rojo: "opponent"};
		for (var k in (lec.triada || {}))
			(lec.triada[k] || []).forEach(function(d) { out[lados[k]][d] = true; });
		return out;
	},

	/** Opciones de Engine.createGame de la lección: mazos fijos sin barajar, empieza el azul, elementos fijos (las reglas son las de Game). */
	opcionesPartida: function(lec, catalogo) {
		return {
			triada: Game.Tutorial.triadaDe(lec),
			rules: Game,
			seed: lec.semilla,
			decks: {player: Engine.resolveDeck(lec.mazos.azul, catalogo, undefined, "lección (azul)"),
				opponent: Engine.resolveDeck(lec.mazos.rojo, catalogo, undefined, "lección (rojo)")},
			ordenFijo: true,
			inicia: Engine.PLAYER,
			elementos: Game.Tutorial.elementosDe(lec)
		};
	},

	/** Jugadas previas de la lección (alternan azul y rojo desde el azul). @return {boolean} false si alguna no fue legal */
	prepararPartida: function(state, lec) {
		var previas = lec.previas || [], ok = true;
		if (lec.triada) {   // marcadores iniciales (main.js no pasa `triada` a createGame): objetos nuevos, sin eventos
			var tri = Game.Tutorial.triadaDe(lec);
			["player", "opponent"].forEach(function(k) { state[k].triada = {horizontal: !!tri[k].horizontal, vertical: !!tri[k].vertical, diagonal: !!tri[k].diagonal}; });
		}
		for (var i = 0; i < previas.length; i++) {
			var hand = Engine.turnHand(state), idx = -1;
			for (var h = 0; h < hand.length; h++)
				if (hand[h].id === previas[i].carta) { idx = h; break; }
			var r = (idx < 0) ? null : Engine.playTurn(state, idx, previas[i].casilla - 1);
			if (!r || (r.events.length && r.events[r.events.length - 1].type === "invalid")) { ok = false; break; }
		}
		return ok;
	},

	/**
	 * La jugada del guion para el turno del rival: {index, position} o null (el guion se agotó o la jugada no es legal: juega la IA).
	 * Se calcula una sola vez por turno (se recuerda por la longitud del historial del motor).
	 */
	jugadaRival: function(state, seg) {
		seg = seg || Game.Tutorial.seg;
		if (!seg) return null;
		if (seg.memo && seg.memo.firma === state.history.length)
			return seg.memo.jugada;
		var entrada = seg.lec.guion[seg.guion++], jugada = null;
		if (entrada) {
			var hand = state.opponent.hand, idx = -1, h;
			for (h = 0; h < hand.length; h++)
				if (hand[h].id === entrada.carta) { idx = h; break; }
			var restr = Engine.placementRestriction(state);
			if (idx >= 0 && state.opponent.mana - hand[idx].mana > 0)
				for (var c = 0; c < entrada.casillas.length; c++) {
					var p = entrada.casillas[c] - 1;
					if (state.board[p] === undefined && (!restr || restr.allowed.indexOf(p) >= 0)) { jugada = {index: idx, position: p}; break; }
				}
		}
		seg.memo = {firma: state.history.length, jugada: jugada};
		return jugada;
	},

	// ---------------------------------------------------------------- pasos y meta (condiciones declarativas)

	crearTracker: function(c) {
		var t = {c: c, n: 0, ok: false, i: 0, vistos: {}, pulsado: false, subs: null};
		if (c.secuencia)
			t.subs = c.secuencia.map(Game.Tutorial.crearTracker);
		return t;
	},

	/** ¿Un evento del motor cumple los filtros de la condición? */
	coincide: function(c, e) {
		if (e.type !== c.evento) return false;
		if (c.dueno) {
			var owner = (e.owner !== undefined) ? e.owner : e.jugador;
			if ((c.dueno === "jugador") !== (owner === Engine.PLAYER)) return false;
		}
		if (c.posicion !== undefined && e.position !== c.posicion - 1) return false;
		if (c.carta !== undefined && !(e.card && e.card.id === c.carta)) return false;
		if (c.tipo !== undefined && e.tipo !== c.tipo) return false;
		if (c.motivo !== undefined && e.motivo !== c.motivo) return false;
		if (c.costeMin !== undefined && !(e.card && e.card.mana >= c.costeMin)) return false;
		if (c.origen !== undefined && e.from !== c.origen) return false;
		return true;
	},

	/** Alimenta un tracker con los eventos de una acción y el estado; true si ya se cumple. */
	alimentar: function(t, eventos, state) {
		var T = Game.Tutorial, c = t.c, i;
		if (t.ok) return true;
		if (c.secuencia) {
			if (T.alimentar(t.subs[t.i], eventos, state)) t.i++;
			t.ok = t.i >= t.subs.length;
		} else if (c.estado) {
			if (c.estado === "vidaRival")
				t.ok = (c.max === undefined || Engine.life(state, Engine.OPPONENT) <= c.max);
		} else if (c.continuar) {
			t.ok = t.pulsado;
		} else if (c.bonosDistintos) {
			for (i = 0; i < eventos.length; i++)
				if (eventos[i].type === "bonus" && eventos[i].jugador === Engine.PLAYER) t.vistos[eventos[i].tipo] = true;
			t.ok = Object.keys(t.vistos).length >= c.bonosDistintos;
		} else {
			for (i = 0; i < eventos.length; i++)
				if (T.coincide(c, eventos[i])) t.n++;
			t.ok = t.n >= (c.minimo || 1);
		}
		return t.ok;
	},

	/** Seguimiento nuevo de una lección: paso actual, meta, guion usado. */
	crearSeguimiento: function(lec) {
		var T = Game.Tutorial;
		return {lec: lec, paso: 0, pasoT: lec.pasos.length ? T.crearTracker(lec.pasos[0].condicion) : null, meta: T.crearTracker(lec.meta.condicion),
			guion: 0, memo: null, superada: false, perdida: false};
	},

	/** Procesa los eventos de una acción del motor: avanza un paso (como mucho), la meta y el fin de la partida. @return {boolean} si algo cambió */
	observar: function(seg, eventos, state) {
		var T = Game.Tutorial, lec = seg.lec, cambio = false, i;
		if (seg.superada)
			return false;
		T.alimentar(seg.meta, eventos, state);
		if (seg.paso < lec.pasos.length && T.alimentar(seg.pasoT, eventos, state)) {
			seg.paso++;
			seg.pasoT = (seg.paso < lec.pasos.length) ? T.crearTracker(lec.pasos[seg.paso].condicion) : null;
			cambio = true;
		}
		for (i = 0; i < eventos.length; i++)   // winner: 1 azul, -1 rojo, 0 empate
			if (eventos[i].type === "gameOver" && !(eventos[i].winner > 0)) { seg.perdida = true; cambio = true; }
		// La jugada ganadora cierra la partida: si el alumno la hizo sin pulsar «Entendido» en los pasos informativos anteriores, se dan por vistos
		// (los informativos del final, que se leen después de la victoria, siguen pendientes).
		if (seg.meta.ok && !seg.perdida && seg.paso < lec.pasos.length && eventos.some(function(e) { return e.type === "gameOver"; })) {
			var ult = -1;
			for (i = 0; i < lec.pasos.length; i++)
				if (!lec.pasos[i].condicion.continuar) ult = i;
			if (seg.paso <= ult) {
				seg.paso = ult + 1;
				seg.pasoT = (seg.paso < lec.pasos.length) ? T.crearTracker(lec.pasos[seg.paso].condicion) : null;
				cambio = true;
			}
		}
		if (seg.meta.ok && seg.paso >= lec.pasos.length && !seg.perdida) {
			seg.superada = true;
			cambio = true;
		}
		return cambio;
	},

	/** Pulsa «Entendido» en un paso informativo. */
	pulsarContinuar: function(seg, state) {
		if (seg && seg.pasoT && seg.pasoT.c.continuar) {
			seg.pasoT.pulsado = true;
			return Game.Tutorial.observar(seg, [], state);
		}
		return false;
	},

	// ---------------------------------------------------------------- progreso

	superadas: function() {
		try {
			var v = JSON.parse(window.localStorage.getItem(Game.Tutorial.PROGRESO_KEY) || "[]");
			return Array.isArray(v) ? v : [];
		} catch (e) { return []; }
	},

	marcarSuperada: function(n) {
		var v = Game.Tutorial.superadas();
		if (v.indexOf(n) < 0) v.push(n);
		try { window.localStorage.setItem(Game.Tutorial.PROGRESO_KEY, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ }
	},

	/** Pone la marca ✓ en las lecciones superadas del panel «Aprender» de la pantalla de título. */
	actualizarMarcas: function() {
		if (typeof document === "undefined" || !document.querySelectorAll) return;
		var botones = document.querySelectorAll("#titulo-aprender button[data-leccion]"), hechas = Game.Tutorial.superadas();
		for (var i = 0; i < botones.length; i++) {
			var em = botones[i].querySelector ? botones[i].querySelector("em") : null;
			if (em) em.textContent = (hechas.indexOf(Number(botones[i].getAttribute("data-leccion"))) >= 0) ? "✓ superada" : "";
		}
	},

	// ---------------------------------------------------------------- pantalla

	/** Empieza la lección n desde la pantalla de título (crea la partida con Game.elegirModo; main.js usa opcionesPartida y empezar). */
	iniciar: function(n) {
		if (!Game.Tutorial.leccion(n))
			return false;
		Game.Tutorial.actual = n;
		return Game.elegirModo("tutorial");
	},

	/** Llamado por main.js al crear la partida de la lección (con las jugadas previas ya hechas): seguimiento y recuadro nuevos. */
	empezar: function(state) {
		var T = Game.Tutorial, lec = T.leccion(T.actual);
		T.seg = lec ? T.crearSeguimiento(lec) : null;
		T.dibujarPanel();
	},

	/** Llamado por main.js con los eventos de cada acción del motor. */
	alEventos: function(eventos, state) {
		var T = Game.Tutorial;
		if (!T.seg || Game.modo !== "tutorial") return;
		var estabaSuperada = T.seg.superada;
		if (T.observar(T.seg, eventos, state)) {
			if (T.seg.superada && !estabaSuperada) T.marcarSuperada(T.actual);
			if (!T.seg.perdida && Game.Sound) Game.Sound.play("LESSON_STEP");
			T.dibujarPanel();
		}
	},

	/** ¿Se ganó la partida de la lección pero queda algún paso «Entendido» por leer? (un clic en el tablero no debe reiniciarla) */
	faltaLeer: function() {
		var seg = Game.Tutorial.seg;
		return !!(seg && seg.meta.ok && !seg.superada && !seg.perdida && seg.pasoT && seg.pasoT.c.continuar);
	},

	/** Lo que se resalta ahora: {casilla: índice 0-15 o -1, carta: id o null} o null (nada, lección superada o perdida). */
	resaltado: function() {
		var seg = Game.Tutorial.seg;
		if (!seg || seg.superada || seg.perdida || seg.paso >= seg.lec.pasos.length) return null;
		var r = seg.lec.pasos[seg.paso].resaltar;
		return r ? {casilla: (r.casilla === undefined ? -1 : r.casilla - 1), carta: r.carta || null} : null;
	},

	/** Sale del modo Aprender (vuelta al título u otro modo). */
	cerrar: function() {
		var T = Game.Tutorial, el = (typeof document !== "undefined") ? document.getElementById("tutorial-guia") : null;
		T.actual = 0;
		T.seg = null;
		if (el) { el.hidden = true; el.innerHTML = ""; }
	},

	esc: function(s) {
		return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
	},

	/** HTML del recuadro de guía (función pura de seguimiento y lección). */
	panelHtml: function(seg, n) {
		var T = Game.Tutorial, lec = seg.lec, e = T.esc, h = "", i, total = (Game.LECCIONES || []).length;
		h += "<h3>Lección " + n + ". " + e(lec.titulo) + "</h3>";
		h += "<p class=\"tg-intro\">" + e(lec.introduccion) + "</p>";
		h += "<ol class=\"tg-pasos\">";
		for (i = 0; i < lec.pasos.length; i++) {
			if (i > seg.paso && !seg.superada) break;
			var hecho = (i < seg.paso) || seg.superada;
			h += "<li class=\"" + (hecho ? "hecho" : "actual") + "\">" + (hecho ? "✓ " : "") + e(lec.pasos[i].texto) + "</li>";
		}
		h += "</ol>";
		h += "<p class=\"tg-meta" + (seg.meta.ok ? " ok" : "") + "\"><b>Meta:</b> " + (seg.meta.ok ? "✓ " : "") + e(lec.meta.texto) + "</p>";
		if (lec.consejos) h += "<p class=\"tg-consejos\"><b>Consejos:</b> " + e(lec.consejos) + "</p>";
		if (lec.nota) h += "<p class=\"tg-nota\">" + e(lec.nota) + "</p>";
		if (seg.superada) {
			h += "<p class=\"tg-fin ok\">¡Lección superada!</p><div class=\"tg-botones\">" +
				(n < total ? "<button data-tg=\"siguiente\" class=\"oro\">Siguiente lección</button>" : "") +
				"<button data-tg=\"menu\">Menú principal</button></div>";
		} else if (seg.perdida) {
			h += "<p class=\"tg-fin mal\">Has perdido la partida.</p><div class=\"tg-botones\"><button data-tg=\"reintentar\" class=\"oro\">Reintentar</button>" +
				"<button data-tg=\"menu\">Menú principal</button></div>";
		} else {
			h += "<div class=\"tg-botones\">" +
				((seg.pasoT && seg.pasoT.c.continuar) ? "<button data-tg=\"continuar\" class=\"oro\">Entendido</button>" : "") +
				"<button data-tg=\"reintentar\">Reintentar</button></div>";
		}
		return h;
	},

	dibujarPanel: function() {
		var T = Game.Tutorial, el = (typeof document !== "undefined") ? document.getElementById("tutorial-guia") : null;
		if (!el || !T.seg) return;
		el.innerHTML = T.panelHtml(T.seg, T.actual);
		el.hidden = false;
		var act = el.querySelector ? el.querySelector("li.actual") : null;   // el paso actual, a la vista
		el.scrollTop = (act && !Game.vertical) ? Math.max(0, act.offsetTop - 8) : 0;
		Game.needsRender = true;
	},

	/** Clic en un botón del recuadro (data-tg). */
	accion: function(que) {
		var T = Game.Tutorial, n = T.actual, g = Game.instance;
		if (que === "continuar") {
			var estabaSuperada = T.seg && T.seg.superada;
			if (g && T.pulsarContinuar(T.seg, g.getState())) {
				if (T.seg.superada && !estabaSuperada) T.marcarSuperada(n);   // el último paso informativo cierra la lección (p. ej. la 8, tras la victoria)
				if (Game.Sound) Game.Sound.play("LESSON_STEP");
				T.dibujarPanel();
			}
		} else if (que === "siguiente") T.iniciar(n + 1);
		else if (que === "reintentar") T.iniciar(n);
		else if (que === "menu") Game.Titulo.mostrar();
	},

	setup: function() {
		var el = (typeof document !== "undefined") ? document.getElementById("tutorial-guia") : null;
		if (!el || !el.addEventListener) return;
		el.addEventListener("click", function(e) {
			var n = e.target;
			while (n && n !== el) { if (n.tagName === "BUTTON") { Game.Tutorial.accion(n.getAttribute("data-tg")); return; } n = n.parentNode; }
		}, false);
		var parar = function(e) { e.stopPropagation(); };   // el recuadro no pasa clics ni arrastres al tablero (main.js escucha en window)
		el.addEventListener("mousedown", parar, false);
	}
};
