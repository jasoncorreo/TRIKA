"use strict";

/**
 * PREMIOS (pedido de Yei, 1-ene-2027: «en las opciones del invocador deberíamos poder ver los premios, álbumes, fundas de cartas, trofeos y otras cosas que hemos
 * ganado en el modo historia»). Se abre desde el menú principal → Invocador. No guarda nada propio: lee el guardado de la Historia (Game.Aventura) y el Álbum, y dibuja
 * con las mismas piezas que la Mochila, el Códice y los álbumes de personajes. Aquí solo se miran las cosas y se ponen o quitan los adornos; lo que necesita el mapa
 * (viajar con un billete, comprar) sigue en el mapa. Como en ellos, nunca se dice cuánto falta ni cuánto hay, y solo salen las
 * secciones que tienen algo.
 */
Game.Premios = {
	SECCIONES: [["trofeos", "Trofeos"], ["medallas", "Medallas"], ["fundas", "Fundas y tableros"], ["albumes", "Álbumes"], ["cartas", "Cartas"], ["hazanas", "Hazañas"], ["objetos", "Objetos"]],
	seccion: "trofeos",
	pieza: "",   // pieza del Códice que se mira
	medalla: "",   // medalla que se mira
	libro: "",   // álbum abierto: "" | "personajes" | "mentores"
	ficha: "",   // página abierta de ese álbum

	el: function() { return typeof document !== "undefined" && document.getElementById ? document.getElementById("premios") : null; },
	abierto: function() { var e = Game.Premios.el(); return !!e && e.hidden === false; },

	// ---------------------------------------------------------------- contenido (sin DOM)
	/** Cartas que dio la Historia (las que llevan anotado de dónde salieron), de la más nueva a la más antigua. */
	cartas: function() {
		var d = Game.Album.leer().cartas, l = [], id;
		for (id in d) if (d[id].e === "o" && d[id].o && Game.Album.carta(+id)) l.push({id: +id, de: d[id].o, en: d[id].obtenida || 0});
		return l.sort(function(a, b) { return b.en - a.en || a.id - b.id; });
	},
	/** Secciones que tienen algo: lo que no se ha ganado ni comprado no sale en el menú (Yei, 1-ene-2027). */
	secciones: function(v) {
		var P = Game.Premios, M = Game.MochilaUI, hay = {
			trofeos: v.codice.length, medallas: Object.keys(v.medallas).some(function(k) { return v.medallas[k] > 0; }), fundas: v.adornos.length, albumes: v.album.f.length, cartas: P.cartas().length,
			hazanas: v.titulos.length || v.hitos.some(function(h) { return !!Game.Hitos.buscar(h); }), objetos: M.htmlMapas(v) + M.htmlEncargos(v) + M.htmlRecuerdos(v)
		};
		return P.SECCIONES.filter(function(x) { return !!hay[x[0]]; });
	},
	/** ¿Hay algo que enseñar? Sin nada, el botón tampoco sale en Invocador. */
	hay: function() { var v = Game.Aventura.leer(); Game.Medallas.revisar(v); return Game.Premios.secciones(v).length > 0; },
	vacio: function(t) { return '<p class="pr-vacio">' + t + "</p>"; },
	html: {
		trofeos: function(v) {
			var P = Game.Premios;   // solo lo que ya es suyo: lo que se ha visto y las siluetas están en el Códice del mapa
			return Game.Vitrina.html(v, P.pieza) || (v.codice.length ? '<div class="av-codice">' + Game.CodiceUI.htmlPiezas(v, P.pieza, true) + "</div>" : P.vacio("Aún no tienes ninguno. Los dan los lugares de la Historia, los torneos y las expediciones."));
		},
		medallas: function(v) { return Game.Medallas.html(v, Game.Premios.medalla); },
		fundas: function(v) { return v.adornos.length ? '<div class="mochila">' + Game.MochilaUI.htmlAdornos(v) + "</div>" : Game.Premios.vacio("Aún no tienes fundas, bordes ni tableros. Se compran en las tiendas de la Historia, y algunos solo se ganan."); },
		albumes: function(v) {
			var l = Game.MochilaUI.htmlLibros(v), tapa = Game.Adornos ? Game.Adornos.archivo(Game.Adornos.puesto("album")) : "";
			return '<section><h3>Tu Álbum de cartas</h3>' + (tapa ? '<img class="pr-tapa" src="' + tapa + '" alt="">' : "") + '<p>Todas las cartas que has conseguido.</p><button type="button" data-av="album">Abrir el Álbum</button></section>' +
				(l ? "<section><h3>Lo que le has añadido</h3>" + l + "</section>" : "");
		},
		cartas: function() {
			var esc = Game.Tutorial.esc, l = Game.Premios.cartas();
			return l.length ? "<section><h3>Las que te dio la Historia</h3><ul class=\"mo-lista pr-cartas\">" + l.map(function(x) {
				var k = Game.CRIATURA_DE[x.id], arte = Game.AlbumUI.mini(k ? k.id : 0);
				return "<li>" + arte + "<div><b>" + esc(k ? k.nombre : "Una carta") + "</b><br><small>" + esc(x.de) + "</small></div></li>";
			}).join("") + "</ul></section>" : Game.Premios.vacio("Ninguna todavía. Cada rival de la Historia guarda alguna para quien sepa ganársela.");
		},
		hazanas: function(v) {
			var esc = Game.Tutorial.esc, l = v.hitos.map(Game.Hitos.buscar).filter(Boolean);
			return (v.titulos.length ? "<section><h3>Te llaman</h3><ul>" + v.titulos.map(function(t) { return "<li>«" + esc(t) + "»</li>"; }).join("") + "</ul></section>" : "") +
				(l.length ? "<section><h3>Hazañas</h3><ul>" + l.map(function(h) { return "<li>" + esc(h.nombre) + "</li>"; }).join("") + "</ul></section>" : "") ||
				Game.Premios.vacio("Ninguna todavía. Algunas abren caminos y otras dan un título.");
		},
		objetos: function(v) { var M = Game.MochilaUI; return M.htmlMapas(v) + M.htmlEncargos(v) + M.htmlRecuerdos(v) || Game.Premios.vacio("Aquí se guardan los mapas, las llaves y los recuerdos del camino."); }
	},
	/** La pantalla entera. v = guardado de la Historia. */
	htmlPantalla: function(v) {
		var P = Game.Premios, l = P.secciones(v);
		if (P.libro && Game.Fichas.tiene(P.libro, v)) return Game.Fichas.html(P.libro, v, P.ficha, "Volver a Premios");
		if (l.length && !l.some(function(x) { return x[0] === P.seccion; })) P.seccion = l[0][0];
		return '<div class="av-diario pr-caja"><header><h2>Premios</h2><button type="button" data-av="cerrar">Volver</button></header><p class="pr-intro">Lo que has ganado y comprado en la Historia.</p>' +
			'<div class="pestanas" role="group" aria-label="Secciones">' + l.map(function(x) { return '<button type="button" data-av="seccion" data-npc="' + x[0] + '" aria-pressed="' + (x[0] === P.seccion) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
			'<div class="pr-cuerpo">' + (l.length ? P.html[P.seccion](v) : P.vacio("Aún no tienes ninguno. La Historia los va dando.")) + "</div></div>";
	},

	// ---------------------------------------------------------------- pantalla
	pintar: function(foco, arriba) {
		var P = Game.Premios, e = P.el(), y, b;
		if (!e) return;
		y = e.scrollTop;
		e.innerHTML = P.htmlPantalla(Game.Aventura.leer());
		Game.MochilaUI.pintar(e);
		e.scrollTop = arriba ? 0 : y;
		b = foco && e.querySelector && e.querySelector(foco);
		if (b && b.focus) b.focus({preventScroll: true});
	},
	abrir: function() {
		var P = Game.Premios, e = P.el(), v;
		if (!e) return false;
		P.seccion = "trofeos"; P.pieza = ""; P.medalla = ""; P.libro = ""; P.ficha = "";
		v = Game.Aventura.leer();
		if (Game.Medallas.revisar(v).length) Game.Aventura.guardar(v);   // las que ya se merecían antes de que existieran
		Game.Sound.play("PANEL_OPEN");
		e.hidden = false;
		P.pintar("[data-av=cerrar]", true);
		return true;
	},
	cerrar: function() {
		var e = Game.Premios.el();
		if (!Game.Premios.abierto()) return;
		e.hidden = true;
		e.innerHTML = "";
		Game.Sound.play("PANEL_CLOSE");
		if (Game.Titulo.visible()) Game.Titulo.marcar();
	},
	/** «Volver» y Esc: de una página al libro, del libro a Premios y de Premios al menú. */
	atras: function() {
		var P = Game.Premios, antes = P.ficha;
		if (P.ficha) { Game.Sound.play("BUTTON"); P.ficha = ""; P.pintar("[data-npc=" + antes + "]", true); }
		else if (P.libro) { Game.Sound.play("BUTTON"); P.libro = ""; P.pintar("[data-av=cerrar]", true); }
		else P.cerrar();
	},
	accion: function(k, x) {
		var P = Game.Premios;
		if (k === "cerrar") P.cerrar();
		else if (k === "cerrar-diario") P.atras();
		else if (k === "seccion" && P.html[x]) { Game.Sound.play("BUTTON"); P.seccion = x; P.pintar('[data-npc="' + x + '"]'); }
		else if (k === "pieza") { Game.Sound.play("BUTTON"); P.pieza = x; P.pintar('[data-npc="' + x + '"]'); }
		else if (k === "medalla") { Game.Sound.play("BUTTON"); P.medalla = x; P.pintar('[data-npc="' + x + '"]'); }
		else if (k === "adorno") { if (Game.Adornos.poner(x, Game.Aventura.leer().adornos)) { Game.Sound.play("PICK"); P.pintar('[data-npc="' + x + '"]'); } }
		else if (Game.Fichas.LIBROS[k]) { Game.Sound.play("BUTTON"); P.libro = k; P.ficha = ""; P.pintar("[data-av=cerrar-diario]", true); }
		else if (k === "ficha") { if (!x) P.atras(); else { Game.Sound.play("BUTTON"); P.ficha = x; P.pintar("[data-av=ficha]", true); } }
		else if (k === "album") Game.AlbumUI.abrir();
	},
	setup: function() { Game.Premios.escuchar(Game.Premios, "data-av", "data-npc"); },
	/**
	 * Botones y teclado de una pantalla que tapa el menú principal (Premios y el Banco de pruebas): con ella a la vista, las teclas no llegan al título ni al juego.
	 * @param {{el: function, abierto: function, atras: function, accion: function, tapado: (function|undefined)}} U
	 */
	escuchar: function(U, clave, dato) {
		var e = U.el();
		if (!e || !e.addEventListener || typeof window === "undefined" || !window.addEventListener) return;
		e.addEventListener("click", function(ev) {
			var t = ev.target;
			while (t && t !== e && !(t.getAttribute && t.getAttribute(clave))) t = t.parentNode;
			if (t && t !== e && !t.disabled) U.accion(t.getAttribute(clave), t.getAttribute(dato) || "", t);
		}, false);
		["mousedown", "mouseup", "mousemove", "wheel", "touchstart", "touchmove"].forEach(function(n) { e.addEventListener(n, function(ev) { ev.stopPropagation(); }, false); });   // ni el tablero ni el menú de detrás
		window.addEventListener("keydown", function(ev) {
			if (!U.abierto() || ev.keyCode === 116 || Game.AlbumUI && Game.AlbumUI.abierto() || Game.Viewer.isOpen() || U.tapado && U.tapado()) return;
			if (ev.keyCode === 27) { ev.preventDefault(); U.atras(); }
			ev.stopPropagation();
		}, true);
	}
};
