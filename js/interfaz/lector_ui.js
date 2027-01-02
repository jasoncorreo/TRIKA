"use strict";

/**
 * Cartas físicas con el teléfono (APP TRIKA Lector): panel #lector para conectar y desconectar, aviso breve #lector-aviso y qué hace cada carta
 * leída: en el editor de «Mazos» se añade al mazo; en la partida, en tu turno, queda elegida en tu mano (la casilla se elige en pantalla).
 * Los botones [data-lector] solo se ven si el navegador tiene Web Bluetooth. La conexión es de Game.Lector (js/nfc/lector.js).
 */
Game.LectorUI = {
	AVISO_MS: 3500,
	ESTADOS: {
		desconectado: "Sin conectar",
		conectando: "Conectando… Elige tu teléfono en la ventana del navegador.",
		conectado: "Teléfono conectado. Ya puedes apoyar cartas.",
		recuperando: "Se perdió la conexión. Intentando recuperarla…"
	},
	ERRORES: {
		apagado: "El Bluetooth de este equipo está apagado o no existe. Enciéndelo e inténtalo otra vez.",
		bloqueado: "El navegador no permite usar Bluetooth en esta página. Abre el juego desde su enlace de internet, en Chrome o Edge.",
		fallo: "No se pudo conectar. Deja abierta TRIKA Lector en el teléfono, cerca de este equipo, e inténtalo otra vez.",
		incompatible: "Ese aparato no responde como TRIKA Lector. Revisa que la aplicación esté abierta en modo Lector.",
		perdida: "Se perdió la conexión con el teléfono. Pulsa «Conectar teléfono» para volver a unirlo."
	},
	_t: null,
	_ultima: "",

	el: function(id) { return (typeof document !== "undefined") ? document.getElementById(id) : null; },

	visible: function() { var d = Game.LectorUI.el("lector"); return !!d && d.hidden === false; },

	abrir: function() {
		var U = Game.LectorUI, d = U.el("lector");
		if (!d || !Game.Lector.disponible()) return;
		if (Game.Menu) Game.Menu.close();
		d.hidden = false;
		U.pintar();
		Game.Sound.play("PANEL_OPEN");
	},

	cerrar: function() {
		var U = Game.LectorUI;
		if (!U.visible()) return;
		U.el("lector").hidden = true;
		Game.Sound.play("PANEL_CLOSE");
	},

	pintar: function() {
		var U = Game.LectorUI, L = Game.Lector, e = U.el("lector-estado"), b = U.el("lector-conectar"), u = U.el("lector-ultima");
		if (e) {
			e.textContent = U.ERRORES[L.error] || U.ESTADOS[L.estado];
			e.className = L.error ? "mal" : (L.estado === "conectado" ? "bien" : "");
		}
		if (b) b.textContent = L.estado === "desconectado" ? "Conectar teléfono" : (L.estado === "conectado" ? "Desconectar" : "Cancelar");
		if (u) u.textContent = U._ultima;
	},

	pulsar: function() {
		var L = Game.Lector;
		Game.Sound.play("BUTTON");
		if (L.estado === "desconectado") L.conectar(); else L.desconectar();
	},

	alCambiar: function(estado, error) {
		var U = Game.LectorUI;
		U.pintar();
		if (Game.ChipsUI && Game.ChipsUI.visible()) Game.ChipsUI.pintarTelefono();
		if (U.visible()) return;
		if (estado === "recuperando" || error) U.avisar(U.ERRORES[error] || U.ESTADOS[estado], true);
		else if (estado === "conectado") U.avisar(U.ESTADOS[estado], false);
	},

	avisar: function(texto, mal) {
		var U = Game.LectorUI, a = U.el("lector-aviso");
		if (!a) return;
		a.textContent = texto;
		a.className = mal ? "mal" : "";
		a.hidden = false;
		if (U._t !== null) clearTimeout(U._t);
		U._t = setTimeout(function() { U._t = null; a.hidden = true; }, U.AVISO_MS);
	},

	// ---------------------------------------------------------------- qué hace cada carta

	nombre: function(carta) { return "«" + Game.Mazos.datosVistaPrevia(carta).nombre + "» (n.º " + carta.id + ")"; },

	/** Lectura de la APP -> {codigo, faltan} para contestarle. */
	alLeer: function(m) {
		if (Game.ChipsUI && Game.ChipsUI.visible()) return Game.ChipsUI.alLeer(m);   // Pruebas → «Vincular cartas»
		// manda la lista de chips (js/nfc/chips.js); sin vínculo vale el número grabado
		var U = Game.LectorUI, R = Game.Lector.R, id = Game.Chips.cartaDe(m.chip) || (m.tipo === 1 ? m.id : 0), carta = id ? Game.Nfc.carta(id) : null, r;
		if (!id) r = {codigo: R.CHIP_SIN_GRABAR, texto: "Ese chip no está vinculado a ninguna carta."};
		else if (!carta) r = {codigo: R.NO_ESTA_EN_MAZO, texto: "Esa carta no existe en el catálogo."};
		else if (Game.Mazos.abierto()) r = U.enMazos(carta);
		else r = U.enPartida(carta);
		var bien = r.codigo === R.ELEGIDA || r.codigo === R.ANADIDA_AL_MAZO;
		U._ultima = r.texto;
		U.pintar();
		U.avisar(r.texto, !bien);
		Game.Sound.play(bien ? "PICK" : "WARNING");
		return {codigo: r.codigo, faltan: r.faltan || 0};
	},

	/** Editor de mazos: añade la carta. `faltan` = las que faltan para el mínimo legal. */
	enMazos: function(carta) {
		var U = Game.LectorUI, M = Game.Mazos, R = Game.Lector.R, n = U.nombre(carta), r, faltan;
		if (M.vista !== "editor" || !M.ed) return {codigo: R.NO_TOCA, texto: "Abre un mazo tuyo («Nuevo mazo» o «Editar») para añadir la carta."};
		r = M.anadirCarta(carta.id, true);
		faltan = Math.max(0, M.logica().minimoDe(Game) - M.ed.ids.length);
		if (r.ok) { M.verCarta(carta.id); return {codigo: R.ANADIDA_AL_MAZO, texto: n + " añadida al mazo.", faltan: faltan}; }
		if (r.razon === "repetida") return {codigo: R.ANADIDA_AL_MAZO, texto: n + " ya estaba en el mazo.", faltan: faltan};
		return {codigo: R.NO_TOCA, texto: r.mensaje, faltan: faltan};
	},

	/** Partida: elige la carta en la mano de quien juega (Game.elegirCartaLeida, js/juego/main.js). */
	enPartida: function(carta) {
		var U = Game.LectorUI, R = Game.Lector.R, n = U.nombre(carta), g = Game.instance;
		switch ((!Game.enMenu && Game.modo && g && g.elegirCartaLeida) ? g.elegirCartaLeida(carta.id) : "sinPartida") {
		case "elegida": return {codigo: R.ELEGIDA, texto: n + " elegida. Ahora toca la casilla."};
		case "usada": return {codigo: R.YA_USADA, texto: n + " ya se usó en esta partida."};
		case "enMazo": return {codigo: R.NO_TOCA, texto: n + " sigue en tu mazo: aún no la has robado."};
		case "ajena": return {codigo: R.NO_ESTA_EN_MAZO, texto: n + " no está en tu mazo."};
		case "noToca": return {codigo: R.NO_TOCA, texto: "Ahora no puedes jugar una carta. Espera tu turno."};
		default: return {codigo: R.SIN_PARTIDA, texto: "No hay una partida en curso."};
		}
	},

	setup: function() {
		var U = Game.LectorUI, d = U.el("lector"), hay = Game.Lector.disponible(), item = U.el("lector-btn"), t = U.el("titulo-opciones");
		if (item) item.hidden = !hay;
		if (t && t.querySelector && (t = t.querySelector("button[data-lector]"))) t.hidden = !hay;
		if (!hay || !d || !d.addEventListener) return;
		Game.Lector.alCambiar = U.alCambiar;
		Game.Lector.alLeer = U.alLeer;
		var en = function(id, fn) { var b = U.el(id); if (b && b.addEventListener) b.addEventListener("click", fn, false); };
		en("lector-btn", U.abrir);
		en("lector-conectar", U.pulsar);
		en("lector-volver", U.cerrar);
		["mousedown", "mouseup", "mousemove"].forEach(function(n) { d.addEventListener(n, function(e) { e.stopPropagation(); }, false); });   // los clics no llegan al tablero
		if (typeof window === "undefined" || !window.addEventListener) return;
		window.addEventListener("keydown", function(e) {   // con el panel abierto ni el título ni el juego ven las teclas
			if (!U.visible()) return;
			if (e.keyCode === 27) { e.preventDefault(); U.cerrar(); }
			if (e.keyCode !== 116) e.stopPropagation();
		}, true);
	}
};
