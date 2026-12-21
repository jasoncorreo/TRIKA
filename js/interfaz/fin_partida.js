"use strict";

/**
 * PANTALLA DE FIN CONTRA LA CPU (Fase 3, 17-dic-2026): bajo el «VICTORIA» / «DERROTA» del lienzo, un recuadro (#fin-partida) con el rival y su
 * nivel, su frase final, los logros conseguidos, el rival que se acaba de abrir y los botones Revancha, Cambiar rival y Menú.
 * Solo en el modo "cpu". main.js lo muestra cuando el resultado ya se ve (Game.Progreso apunta la partida) y lo oculta al crear otra.
 */
Game.FinPartida = {
	el: function() { return (typeof document !== "undefined") ? document.getElementById("fin-partida") : null; },
	visible: function() { var b = Game.FinPartida.el(); return !!b && !b.hidden; },

	/** HTML del recuadro (pura). r = {ganador: 1 | -1 | 0, nuevos: [ids de logro], desbloquea: nivel | null}; nivel = id del rival. */
	html: function(r, nivel) {
		var n = Game.NIVELES_IA[nivel] || {nombre: nivel, etiqueta: ""}, P = Game.Progreso, esc = Game.Tutorial ? Game.Tutorial.esc : String, h = [];
		var g = r ? r.ganador : 0, frase = g > 0 ? n.alPerder : (g < 0 ? n.alGanar : "Tablas. Nos volveremos a ver.");
		h.push("<div class=\"fin-caja " + (g > 0 ? "gana" : (g < 0 ? "pierde" : "empata")) + "\">");
		h.push("<p class=\"fin-rival\"><b>" + esc(n.nombre) + "</b> <span>" + (P ? P.estrellasHtml(nivel) : "") + " " + esc(n.etiqueta) + "</span></p>");
		if (frase) h.push("<p class=\"fin-frase\">«" + esc(frase) + "»</p>");
		(r && r.nuevos || []).forEach(function(id) { h.push("<p class=\"fin-logro\">🏅 Logro: " + esc(P.nombreLogro(id)) + "</p>"); });
		if (r && r.desbloquea && Game.NIVELES_IA[r.desbloquea])
			h.push("<p class=\"fin-nuevo\">🔓 Nuevo rival desbloqueado: <b>" + esc(Game.NIVELES_IA[r.desbloquea].nombre) + "</b></p>");
		var rec = P ? P.record(nivel, P.leer()) : "";
		if (rec) h.push("<p class=\"fin-record\">Récord contra " + esc(n.nombre) + ": " + esc(rec) + "</p>");
		h.push("<div class=\"fin-botones\"><button type=\"button\" class=\"oro\" data-fin=\"revancha\">Revancha</button>" +
			"<button type=\"button\" data-fin=\"rival\">Cambiar rival</button><button type=\"button\" data-fin=\"menu\">Menú</button></div></div>");
		return h.join("");
	},

	mostrar: function(r, nivel) {
		var b = Game.FinPartida.el();
		if (!b) return;
		b.innerHTML = Game.FinPartida.html(r, nivel);
		b.className = Game.settings && Game.settings.REDUCED_FX ? "quieto" : "";
		b.hidden = false;
	},
	ocultar: function() {
		var b = Game.FinPartida.el();
		if (b && !b.hidden) { b.hidden = true; b.innerHTML = ""; }
	},

	/** Botones del recuadro. */
	accion: function(que) {
		var F = Game.FinPartida;
		if (Game.Sound && Game.Sound.play) Game.Sound.play("BUTTON");
		F.ocultar();
		if (que === "revancha") { if (Game.instance && Game.instance.nuevaPartida) Game.instance.nuevaPartida(); }
		else if (que === "rival") { Game.Titulo.mostrar(); Game.Titulo.irA("cpu", Game.settings.AI_OPPONENT); }
		else Game.Titulo.mostrar();
	},

	setup: function() {
		var b = Game.FinPartida.el();
		if (b && b.addEventListener)
			b.addEventListener("click", function(e) {
				var t = e.target;
				while (t && t !== b && !(t.getAttribute && t.getAttribute("data-fin"))) t = t.parentNode;
				if (t && t !== b) Game.FinPartida.accion(t.getAttribute("data-fin"));
			}, false);
		if (Game.Abandonar) Game.Abandonar.setup();
	}
};

/**
 * «ABANDONAR…» del menú de partida: recuadro propio (#abandonar) con Revancha, Menú principal y Cancelar. Con la partida en curso las dos salidas
 * cuentan como DERROTA: se aplica la acción del motor «rendirse» (la misma de «Rendirse», sin su confirmación), así que el Historial y
 * Game.Progreso la registran como cualquier derrota; luego Revancha = partida nueva con el mismo rival y Menú principal = título.
 * En red solo hay «Menú principal» (sin revancha); con la partida ya terminada o en Aprender no se pierde nada.
 */
Game.Abandonar = {
	el: function() { return (typeof document !== "undefined") ? document.getElementById("abandonar") : null; },
	visible: function() { var b = Game.Abandonar.el(); return !!b && !b.hidden; },

	/** Situación actual (pura sobre la partida): enCurso = hay una partida sin terminar que contaría como derrota; revancha = se ofrece. */
	contexto: function() {
		var g = Game.instance, modo = Game.modo;
		return {
			enCurso: !!(g && g.partidaEnCurso && g.partidaEnCurso() && modo !== "tutorial"),
			revancha: modo !== "red" && modo !== "tutorial"
		};
	},

	/** HTML del recuadro (pura). */
	html: function(c) {
		var h = "<div class=\"aban-caja\"><h2>Abandonar</h2>";
		h += c.enCurso ? "<p class=\"aviso\">La partida sigue en curso: abandonarla cuenta como una derrota.</p>" : "<p>¿Qué quieres hacer?</p>";
		h += "<div class=\"aban-acc\">";
		if (c.revancha) h += "<button type=\"button\" data-aban=\"revancha\">Revancha</button>";
		h += "<button type=\"button\" data-aban=\"menu\">Menú principal</button><button type=\"button\" data-aban=\"cancelar\">Cancelar</button></div></div>";
		return h;
	},

	abrir: function() {
		var b = Game.Abandonar.el();
		if (!b) return;
		if (Game.Menu) Game.Menu.close();
		if (Game.Sound && Game.Sound.play) Game.Sound.play("PANEL_OPEN");
		b.innerHTML = Game.Abandonar.html(Game.Abandonar.contexto());
		b.hidden = false;
	},

	cerrar: function() {
		var b = Game.Abandonar.el();
		if (b && !b.hidden) { b.hidden = true; b.innerHTML = ""; }
	},

	/** Botón pulsado: "revancha" | "menu" | "cancelar". */
	accion: function(que) {
		var A = Game.Abandonar, g = Game.instance, c = A.contexto();
		if (Game.Sound && Game.Sound.play) Game.Sound.play(que === "cancelar" ? "PANEL_CLOSE" : "BUTTON");
		A.cerrar();
		if (que !== "revancha" && que !== "menu") return;
		if (c.enCurso && g && g.rendirse) g.rendirse(true);   // cuenta como derrota (motivo "rendicion"); sin el recuadro de fin de por medio
		if (Game.FinPartida) Game.FinPartida.ocultar();
		if (que === "revancha" && c.revancha && g && g.nuevaPartida) g.nuevaPartida();
		else Game.irAlMenuPrincipal(true);
	},

	setup: function() {
		var b = Game.Abandonar.el();
		if (!b || !b.addEventListener) return;
		b.addEventListener("click", function(e) {
			var t = e.target;
			if (t === b) { Game.Abandonar.accion("cancelar"); return; }   // clic fuera de la caja
			while (t && t !== b && !(t.getAttribute && t.getAttribute("data-aban"))) t = t.parentNode;
			if (t && t !== b) Game.Abandonar.accion(t.getAttribute("data-aban"));
		}, false);
	}
};
