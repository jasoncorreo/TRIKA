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
		if (!b || !b.addEventListener) return;
		b.addEventListener("click", function(e) {
			var t = e.target;
			while (t && t !== b && !(t.getAttribute && t.getAttribute("data-fin"))) t = t.parentNode;
			if (t && t !== b) Game.FinPartida.accion(t.getAttribute("data-fin"));
		}, false);
	}
};
