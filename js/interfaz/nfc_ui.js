"use strict";

/**
 * Pantalla «Leer carta por NFC» (#nfc en index.html; menú Pruebas, solo en el APK con NFC). La lectura es de Game.Nfc (js/nfc/nfc.js);
 * aquí solo se muestra la carta, dibujada como en la partida (Card.dibujarVistaPrevia), y sus datos.
 * El contenido de la etiqueta nunca se muestra: todo sale del catálogo.
 */
Game.NfcUI = {
	TEXTOS: {
		desconocida: "Etiqueta no reconocida",
		vacia: "La etiqueta está vacía",
		apagado: "El NFC está apagado",
		sinNfc: "Este dispositivo no tiene NFC",
		error: "No se pudo leer. Acerca la carta otra vez y mantenla quieta."
	},
	carta: null,       // carta en pantalla (la enriquecida del catálogo)
	_raf: null,
	_clave: "",

	el: function(id) { return (typeof document !== "undefined") ? document.getElementById(id) : null; },

	visible: function() { var d = Game.NfcUI.el("nfc"); return !!d && d.hidden === false; },

	abrir: function() {
		var U = Game.NfcUI, d = U.el("nfc");
		if (!d || !Game.Nfc.disponible) return;
		d.hidden = false;
		U.mostrarCarta(null);
		U.mensaje("", false);
		Game.Sound.play("PANEL_OPEN");
		U.leer();
	},

	cerrar: function() {
		var U = Game.NfcUI, d = U.el("nfc");
		if (!U.visible()) return;
		Game.Nfc.parar();
		U.mostrarCarta(null);
		d.hidden = true;
		Game.Sound.play("PANEL_CLOSE");
	},

	leer: function() {
		var U = Game.NfcUI;
		Game.Nfc.empezar({alLeer: U.alLeer, alEstado: U.alEstado, alError: U.alError});
	},

	alLeer: function(lectura) {
		var U = Game.NfcUI;
		if (lectura.estado === "carta") {
			U.mensaje("", false);
			U.mostrarCarta(lectura.carta);
			Game.Sound.play("PICK");
		} else {
			U.mostrarCarta(null);   // que la carta anterior no parezca la leída
			U.mensaje(U.TEXTOS[lectura.estado], false);
			Game.Sound.play("WARNING");
		}
	},

	alEstado: function(status) {
		var U = Game.NfcUI;
		if (Game.Nfc.encendido(status)) { U.mensaje("", false); return; }
		U.mostrarCarta(null);
		U.mensaje(status === "NO_NFC" ? U.TEXTOS.sinNfc : U.TEXTOS.apagado, status === "NFC_DISABLED");
		Game.Sound.play("WARNING");
	},

	alError: function() {
		var U = Game.NfcUI;
		U.mostrarCarta(null);
		U.mensaje(U.TEXTOS.error, false);
		Game.Sound.play("WARNING");
	},

	mensaje: function(texto, conAjustes) {
		var U = Game.NfcUI, m = U.el("nfc-estado"), b = U.el("nfc-ajustes");
		if (m) m.textContent = texto;
		if (b) b.hidden = !conAjustes;
	},

	/** Datos de la carta leída (texto HTML escapado). */
	htmlDatos: function(carta) {
		var M = Game.Mazos, d = M.datosVistaPrevia(carta);
		var v = d.valores.map(function(n) { return n === 10 ? "X" : String(n); });
		var fila = function(nombre, valor) { return '<div class="nfc-fila"><span>' + nombre + '</span><b>' + M.esc(valor) + '</b></div>'; };
		return '<div class="nfc-nombre">' + M.esc(d.nombre) + '</div>' +
			fila("Carta", "#" + d.id) +
			fila("Arriba · derecha · abajo · izquierda", v.join(" · ")) +
			fila("Coste", d.mana + " de maná") +
			fila("Elemento", d.elemento) +
			fila("Rareza", d.rarezaNombre) +
			fila("Nivel", String(d.nivel));
	},

	/** Pone la carta en pantalla, o la quita (null) y vuelve la indicación de acercar una. */
	mostrarCarta: function(carta) {
		var U = Game.NfcUI, cv = U.el("nfc-canvas"), datos = U.el("nfc-datos"), caja = U.el("nfc-caja");
		U.detener();
		U.carta = carta;
		U._clave = "";
		if (cv) cv.hidden = !carta;
		if (datos) datos.innerHTML = carta ? U.htmlDatos(carta) : "";
		if (caja) caja.className = "nfc-caja" + (carta ? " con-carta" : "");
		if (carta) U.animar();
	},

	dibujar: function() {
		var U = Game.NfcUI, M = Game.Mazos, cv = U.el("nfc-canvas");
		if (!U.carta || !cv || !cv.getContext || typeof Card === "undefined" || !Card.dibujarVistaPrevia) return;
		var ctx = cv.getContext("2d");
		if (ctx) Card.dibujarVistaPrevia(ctx, U.carta.datos, M.VISTA_LADO, M.VISTA_MARGEN);
	},

	/** Como la vista previa de «Mazos»: redibuja cuando llega la ilustración o si la carta tiene foil animado. */
	animar: function() {
		var U = Game.NfcUI, raf = (typeof window !== "undefined" && window.requestAnimationFrame) ? window.requestAnimationFrame.bind(window) : null;
		if (!raf) { U.dibujar(); return; }
		var paso = function() {
			U._raf = null;
			var c = U.carta;
			if (!c || !U.visible()) return;
			if (!document.hidden) {
				var art = Game.Image && Game.Image.artCache && Game.Image.artCache[Game.getCardImageFile(c.id)], clave = c.id + "|" + (art && art.ok ? 1 : 0);
				var anima = c.rareza >= 2 && Card.foilActivo() && !Game.settings.REDUCED_FX;
				if (anima || clave !== U._clave) { U._clave = clave; U.dibujar(); }
			}
			U._raf = raf(paso);
		};
		U.dibujar();
		U._raf = raf(paso);
	},

	detener: function() {
		var U = Game.NfcUI;
		if (U._raf !== null && typeof window !== "undefined" && window.cancelAnimationFrame) window.cancelAnimationFrame(U._raf);
		U._raf = null;
	},

	/** Con la app en segundo plano no se lee; al volver, se reanuda si la pantalla sigue abierta. */
	alCambiarVisibilidad: function() {
		if (!Game.NfcUI.visible()) return;
		if (document.hidden) Game.Nfc.parar();
		else Game.NfcUI.leer();
	},

	setup: function() {
		var U = Game.NfcUI, d = U.el("nfc");
		if (!d || !d.addEventListener) return;
		var en = function(id, fn) { var b = U.el(id); if (b && b.addEventListener) b.addEventListener("click", fn, false); };
		en("nfc-volver", U.cerrar);
		en("nfc-ajustes", function() { Game.Nfc.abrirAjustes(); });
		["mousedown", "mouseup", "mousemove"].forEach(function(t) { d.addEventListener(t, function(e) { e.stopPropagation(); }, false); });   // los clics no llegan al tablero
		document.addEventListener("visibilitychange", U.alCambiarVisibilidad, false);
		if (typeof window === "undefined" || !window.addEventListener) return;
		window.addEventListener("keydown", function(e) {   // en la captura: con esta pantalla abierta ni el título ni el juego ven las teclas
			if (!U.visible() || (Game.Clave && Game.Clave.visible()) || (Game.EstadisticasUI && Game.EstadisticasUI.visible())) return;
			if (e.keyCode === 27) { e.preventDefault(); U.cerrar(); }
			if (e.keyCode !== 116) e.stopPropagation();
		}, true);
	}
};
