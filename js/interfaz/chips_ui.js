"use strict";

/**
 * «Vincular cartas» (#chips en index.html; menú Pruebas): se elige una carta, se apoya un chip en el teléfono (TRIKA Lector) y se guarda el vínculo.
 * Mientras está abierta recibe todas las lecturas (Game.LectorUI.alLeer). Los datos son de Game.Chips (js/nfc/chips.js).
 */
Game.ChipsUI = {
	MAX_LISTA: 60,
	MAX_ARCHIVO: 5000000,
	RAZONES: {
		chip: "Ese ID no es válido: deben ser 8, 14 o 20 cifras hexadecimales.",
		azar: "Ese chip cambia de ID en cada lectura (como una tarjeta de banco o un teléfono): no sirve para una carta.",
		carta: "Elige primero una carta.",
		guardar: "El navegador no pudo guardar el vínculo. Descarga la lista para no perderla."
	},
	carta: 0,      // carta elegida
	chip: "",      // chip leído, aún sin guardar o ya vinculado
	_raf: null,
	_clave: "",

	el: function(id) { return (typeof document !== "undefined") ? document.getElementById(id) : null; },

	visible: function() { var d = Game.ChipsUI.el("chips"); return !!d && d.hidden === false; },

	abrir: function() {
		var U = Game.ChipsUI, d = U.el("chips");
		if (!d) return;
		d.hidden = false;
		U.mensaje("", "");
		U.elegir(U.carta || 1);
		U.ponerChip("");
		U.pintarTelefono();
		Game.Sound.play("PANEL_OPEN");
	},

	cerrar: function() {
		var U = Game.ChipsUI;
		if (!U.visible()) return;
		U.detener();
		U.el("chips").hidden = true;
		Game.Sound.play("PANEL_CLOSE");
	},

	mensaje: function(texto, clase) {
		var m = Game.ChipsUI.el("chips-msg");
		if (m) { m.textContent = texto; m.className = clase; }
	},

	nombre: function(id) {
		var c = Game.Nfc.carta(id);
		return c ? "«" + Game.Mazos.datosVistaPrevia(c).nombre + "» (n.º " + id + ")" : "la carta n.º " + id;
	},

	// ---------------------------------------------------------------- carta

	/** Número exacto o parte del nombre -> ids (como mucho `max`). */
	buscar: function(texto, max) {
		var q = String(texto).trim().toLowerCase(), L = Game.Mazos.logica(), r = [], id, c;
		if (/^\d+$/.test(q)) return Game.Nfc.carta(Number(q)) ? [Number(q)] : [];
		if (q.length < 2 || !L) return r;
		for (id = 1; id <= Game.Chips.MAX_ID && r.length < max; id++) {
			c = L.porId[id];
			if (c && c.datos && c.datos.name && String(c.datos.name).toLowerCase().indexOf(q) >= 0) r.push(id);
		}
		return r;
	},

	alBuscar: function() {
		var U = Game.ChipsUI, campo = U.el("chips-buscar"), caja = U.el("chips-res"), q = campo.value.trim(), ids = U.buscar(q, 8);
		if (/^\d+$/.test(q) && ids.length) { caja.innerHTML = ""; U.elegir(ids[0], true); return; }
		caja.innerHTML = ids.map(function(id) { return '<button type="button" data-carta="' + id + '">' + Game.Mazos.esc(U.nombre(id)) + '</button>'; }).join("") ||
			(q.length > 1 || /^\d+$/.test(q) ? "<span>No hay ninguna carta así.</span>" : "");
	},

	elegir: function(id, escribiendo) {
		var U = Game.ChipsUI, c = Game.Nfc.carta(id), M = Game.Mazos, d, t = U.el("chips-carta");
		if (!c) return;
		U.carta = id;
		d = M.datosVistaPrevia(c);
		if (!escribiendo) { U.el("chips-buscar").value = String(id); U.el("chips-res").innerHTML = ""; }
		if (t) t.innerHTML = "<b>" + M.esc(d.nombre) + "</b> n.º " + id + "<br><small>" + d.valores.map(function(n) { return n === 10 ? "X" : n; }).join(" · ") + " · coste " + d.mana + " · " + M.esc(d.elemento) + "</small>";
		U.pintar();
		U.animar();
	},

	// ---------------------------------------------------------------- chip

	/** Lectura del teléfono con esta pantalla abierta. Devuelve la respuesta para la APP. */
	alLeer: function(m) {
		var U = Game.ChipsUI, R = Game.Lector.R, chip = Game.Chips.normalizar(m.chip);
		if (!chip || Game.Chips.clase(chip) === "azar") {
			U.ponerChip("");
			U.mensaje(chip ? U.RAZONES.azar : "El teléfono no envió el ID de ese chip. Apóyalo otra vez.", "mal");
			Game.Sound.play("WARNING");
			return {codigo: R.CHIP_SIN_GRABAR, faltan: 0};
		}
		U.mensaje("", "");
		U.ponerChip(chip);
		Game.Sound.play("PICK");
		return {codigo: R.ELEGIDA, faltan: 0};
	},

	ponerChip: function(chip) {
		var U = Game.ChipsUI, c = U.el("chips-id");
		U.chip = chip;
		if (c) c.value = chip ? Game.Chips.mostrar(chip) : "";
		U.pintar();
	},

	alEscribirChip: function() { var U = Game.ChipsUI; U.chip = Game.Chips.normalizar(U.el("chips-id").value) || ""; U.mensaje("", ""); U.pintar(); },

	guardar: function() {
		var U = Game.ChipsUI, chip = U.chip, r = Game.Chips.vincular(chip, U.carta);
		if (r.ok) { U.ponerChip(""); U.mensaje("Guardado: " + Game.Chips.mostrar(chip) + " es " + U.nombre(U.carta) + ". Apoya el siguiente chip.", "bien"); }
		else U.mensaje(U.RAZONES[r.razon], "mal");
		Game.Sound.play(r.ok ? "DECK_SAVE" : "INVALID");
		return r.ok;
	},

	quitar: function(chip) {
		var U = Game.ChipsUI, ok = Game.Chips.quitar(chip);
		U.mensaje(ok ? "Vínculo quitado: " + Game.Chips.mostrar(chip) + "." : U.RAZONES.guardar, ok ? "" : "mal");
		Game.Sound.play(ok ? "DECK_REMOVE" : "INVALID");
		U.pintar();
	},

	// ---------------------------------------------------------------- pantalla

	pintar: function() {
		var U = Game.ChipsUI, C = Game.Chips, e = U.el("chips-estado"), b = U.el("chips-guardar"), l = U.el("chips-lista"), ya = U.chip ? C.cartaDe(U.chip) : 0, chips = C.deCarta(U.carta), total = Object.keys(C.lista()).length, t, clase = "";
		if (!U.chip) t = "Apoya un chip en el teléfono o escribe su ID.";
		else if (ya === U.carta) { t = "Este chip ya está vinculado a esta carta."; clase = "bien"; }
		else if (ya) { t = "Este chip ya es de " + U.nombre(ya) + ". Si guardas, pasará a la carta elegida."; clase = "mal"; }
		else if (C.clase(U.chip) === "corto") { t = "Chip libre, pero su ID es corto (4 bytes) y podría repetirse. Mejor usa chips NTAG, con ID de 7 bytes."; clase = "mal"; }
		else { t = "Chip libre. Pulsa Guardar para vincularlo."; clase = "bien"; }
		if (e) { e.textContent = t; e.className = clase; }
		if (b) { b.disabled = !U.chip || ya === U.carta; b.textContent = ya && ya !== U.carta ? "Cambiar de carta" : "Guardar"; }
		if (U.el("chips-ver")) U.el("chips-ver").hidden = !ya || ya === U.carta;
		if (U.el("chips-cuenta")) U.el("chips-cuenta").textContent = "Chips de esta carta: " + chips.length + " · En toda la lista: " + total;
		if (l) l.innerHTML = chips.slice(0, U.MAX_LISTA).map(function(k) { return '<div><code>' + C.mostrar(k) + '</code><button type="button" data-quitar="' + k + '" aria-label="Quitar el chip ' + k + '">Quitar</button></div>'; }).join("") +
			(chips.length > U.MAX_LISTA ? "<div>… y " + (chips.length - U.MAX_LISTA) + " más</div>" : "");
	},

	pintarTelefono: function() {
		var U = Game.ChipsUI, b = U.el("chips-telefono"), hay = Game.Lector.disponible(), on = Game.Lector.estado === "conectado";
		if (!b) return;
		b.disabled = !hay;
		b.textContent = !hay ? "Bluetooth: usa Chrome o Edge en la PC" : (on ? "Teléfono conectado" : "Conectar teléfono");
		b.className = on ? "bien" : "";
	},

	/** Como la vista previa de «Mazos»: redibuja cuando llega la ilustración, o en cada fotograma si la carta tiene brillo animado. */
	animar: function() {
		var U = Game.ChipsUI, cv = U.el("chips-canvas"), M = Game.Mazos, raf = (typeof window !== "undefined" && window.requestAnimationFrame) ? window.requestAnimationFrame.bind(window) : null;
		var dibujar = function() {
			var c = Game.Nfc.carta(U.carta), ctx = cv && cv.getContext ? cv.getContext("2d") : null;
			if (c && ctx && typeof Card !== "undefined" && Card.dibujarVistaPrevia) Card.dibujarVistaPrevia(ctx, c.datos, M.VISTA_LADO, M.VISTA_MARGEN);
		};
		U.detener();
		U._clave = "";
		dibujar();
		if (!raf) return;
		var paso = function() {
			U._raf = null;
			if (!U.visible()) return;
			var c = Game.Nfc.carta(U.carta), art = c && Game.Image && Game.Image.artCache && Game.Image.artCache[Game.getCardImageFile(c.id)], clave = U.carta + "|" + (art && art.ok ? 1 : 0);
			if (c && !document.hidden && (clave !== U._clave || (c.rareza >= 2 && Card.foilActivo() && !Game.settings.REDUCED_FX))) { U._clave = clave; dibujar(); }
			U._raf = raf(paso);
		};
		U._raf = raf(paso);
	},

	detener: function() { var U = Game.ChipsUI; if (U._raf !== null && window.cancelAnimationFrame) window.cancelAnimationFrame(U._raf); U._raf = null; },

	// ---------------------------------------------------------------- archivo

	descargar: function() {
		var url = URL.createObjectURL(new Blob([Game.Chips.textoExportar()], {type: "application/json"})), a = document.createElement("a");
		a.href = url;
		a.download = "chips_trika.json";
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
	},

	importar: function(texto) {
		var U = Game.ChipsUI, r = Game.Chips.importar(texto);
		if (!r) U.mensaje("Ese archivo no es una lista de chips.", "mal");
		else if (r.error) U.mensaje(U.RAZONES.guardar, "mal");
		else U.mensaje("Añadidos: " + r.nuevos + ". Ya estaban: " + r.iguales + "." + (r.choques ? " Con otra carta (no se cambiaron): " + r.choques + "." : "") + (r.malos ? " No válidos: " + r.malos + "." : ""), r.choques || r.malos ? "mal" : "bien");
		U.pintar();
	},

	leerArchivo: function(archivo) {
		var U = Game.ChipsUI, l;
		if (!archivo) return;
		if (archivo.size > U.MAX_ARCHIVO) { U.importar(""); return; }
		l = new FileReader();
		l.onloadend = function() { U.importar(typeof l.result === "string" ? l.result : ""); };
		l.readAsText(archivo);
	},

	setup: function() {
		var U = Game.ChipsUI, d = U.el("chips");
		if (!d || !d.addEventListener) return;
		var en = function(id, ev, fn) { var b = U.el(id); if (b && b.addEventListener) b.addEventListener(ev, fn, false); };
		en("chips-volver", "click", U.cerrar);
		en("chips-guardar", "click", U.guardar);
		en("chips-telefono", "click", function() { Game.LectorUI.abrir(); });
		en("chips-ver", "click", function() { var id = Game.Chips.cartaDe(U.chip); if (id) U.elegir(id); });
		en("chips-ant", "click", function() { U.elegir(U.carta > 1 ? U.carta - 1 : Game.Chips.MAX_ID); });
		en("chips-sig", "click", function() { U.elegir(U.carta < Game.Chips.MAX_ID ? U.carta + 1 : 1); });
		en("chips-buscar", "input", U.alBuscar);
		en("chips-id", "input", U.alEscribirChip);
		en("chips-descargar", "click", U.descargar);
		en("chips-importar", "click", function() { U.el("chips-archivo").click(); });
		en("chips-archivo", "change", function() { U.leerArchivo(this.files && this.files[0]); this.value = ""; });
		en("chips-res", "click", function(e) { var v = e.target.getAttribute("data-carta"); if (v) U.elegir(Number(v)); });
		en("chips-lista", "click", function(e) { var v = e.target.getAttribute("data-quitar"); if (v) U.quitar(v); });
		["mousedown", "mouseup", "mousemove"].forEach(function(t) { d.addEventListener(t, function(e) { e.stopPropagation(); }, false); });   // los clics no llegan al tablero
		if (typeof window === "undefined" || !window.addEventListener) return;
		window.addEventListener("keydown", function(e) {   // en la captura: ni el título ni el juego ven las teclas
			if (!U.visible() || Game.LectorUI.visible()) return;
			if (e.keyCode === 27) { e.preventDefault(); U.cerrar(); }
			if (e.keyCode === 13 && e.target === U.el("chips-id")) { e.preventDefault(); if (!U.el("chips-guardar").disabled) U.guardar(); }
			if (e.keyCode !== 116) e.stopPropagation();
		}, true);
	}
};
