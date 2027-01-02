"use strict";

/**
 * PANTALLA DE FIN CONTRA LA CPU (Fase 3, 17-dic-2026): bajo el «VICTORIA» / «DERROTA» del lienzo, un recuadro (#fin-partida) con el rival y su
 * nivel, su frase final, los logros conseguidos, el rival que se acaba de abrir y los botones Revancha, Cambiar rival y Menú.
 * También en «Dos jugadores» (Revancha y Menú) y EN RED (23-dic-2026: Revancha en la misma sala, con el sí de los dos). main.js lo muestra cuando el resultado ya se ve (Game.Progreso apunta la partida) y lo oculta al crear otra.
 */
Game.FinPartida = {
	el: function() { return (typeof document !== "undefined") ? document.getElementById("fin-partida") : null; },
	visible: function() { var b = Game.FinPartida.el(); return !!b && !b.hidden; },

	/** HTML del recuadro (pura). r = {ganador: 1 | -1 | 0, nuevos: [ids de logro], desbloquea: nivel | null}; nivel = id del rival. */
	html: function(r, nivel) {
		if (r && r.lugar) return Game.FinPartida.htmlAventura(r);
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
		if (Game.AlbumUI) h.push(Game.AlbumUI.htmlFin());   // cartas nuevas del Álbum (Game.Album.ultimo)
		h.push("<div class=\"fin-botones\"><button type=\"button\" class=\"oro\" data-fin=\"revancha\">Revancha</button>" +
			"<button type=\"button\" data-fin=\"rival\">Cambiar rival</button><button type=\"button\" data-fin=\"menu\">Menú</button></div></div>");
		return h.join("");
	},

	/** HTML de una partida del modo Historia (pura). r = Game.Aventura.alTerminar(). Con una escena por ver, lo primero es seguir la historia. */
	htmlAventura: function(r) {
		var A = Game.Aventura, G = Game.GUIA_LINEAS, n = A.nodo(r.lugar), N = A.npc(r.npc), esc = Game.Tutorial.esc, g = r.ganador, p = r.premio, quien = A.sinNombre || N.nombre, l, h = [], nuevas = [], t = r.actividad && r.actividad.torneo,   // t: marcador de un torneo
			cara = t && !r.repite && !r.prueba && r.trama !== "imposible" ? Game.personajeArte(r.npc, g > 0 ? "tristeza" : g < 0 ? "alegre" : "neutral") : "";   // en la Copa, el rival con la cara que se le queda (pedido de Yei, 1-ene-2027)
		var habla = function(quien, texto) { return /^\(.*\)$/.test(texto) ? "<p class=\"fin-frase\"><b>" + esc(quien) + "</b> <i>" + esc(texto.slice(1, -1)) + "</i></p>" : texto ? "<p class=\"fin-frase\"><b>" + esc(quien) + ":</b> «" + esc(texto) + "»</p>" : ""; };
		h.push("<div class=\"fin-caja " + (g > 0 ? "gana" : (g < 0 ? "pierde" : "empata")) + (cara ? " copa" : "") + "\">" + (cara ? "<div class=\"fin-quien\"><span class=\"fin-cara\"><img src=\"" + cara + "\" alt=\"\" draggable=\"false\"></span><div>" : "") + "<p class=\"fin-rival\"><b>" + esc(quien) + "</b> <span>" + (Game.Espejo.es(r.npc) ? "Juega como tú" : Game.Progreso.estrellasHtml(Game.Trama.nivel || A.rangoEn(r.npc, r.lugar)) + " " + esc(Game.NIVELES_IA[A.rangoEn(r.npc, r.lugar)].nombre)) + "</span></p>");
		if (r.repite)   // un final que la historia no quiere: no vale, y se vuelve a jugar
			return h.join("") + "<p>" + esc(Game.Trama.TEXTO_FIN) + "</p><div class=\"fin-botones\"><button type=\"button\" class=\"oro\" data-fin=\"revancha\">Volver a empezar</button><button type=\"button\" data-fin=\"" + (r.prueba ? "banco\">Banco de pruebas" : "mapa\">Volver al mapa") + "</button></div></div>";
		if (r.prueba)   // Banco de pruebas
			return h.join("") + habla(quien, A.frase(r.npc, g > 0 ? "al_perder" : "al_ganar", A.jugadas)) + "<p>Duelo de prueba: no se guarda nada.</p><div class=\"fin-botones\"><button type=\"button\" class=\"oro\" data-fin=\"revancha\">Otra vez</button><button type=\"button\" data-fin=\"banco\">Banco de pruebas</button></div></div>";
		if (r.trama === "imposible")   // derrota programada: la historia sigue desde aquí, sin revancha
			return h.join("") + habla(quien, A.frase(r.npc, "al_ganar", A.jugadas)) + "<p>Esta derrota no te quita coronas ni fama.</p><div class=\"fin-botones\"><button type=\"button\" class=\"oro\" data-fin=\"mapa\">" + (r.escena ? "Seguir la historia" : "Volver al mapa") + "</button></div></div>";
		if (g) {
			l = A.frase(r.npc, g > 0 ? "al_perder" : "al_ganar", A.jugadas);
			h.push(cara && !/^\(.*\)$/.test(l) ? "<p class=\"fin-frase\">«" + esc(l) + "»</p>" : habla(quien, l));   // junto a su retrato no hace falta repetir el nombre
		}
		if (cara) h.push("</div></div>");
		if (g && !(t && r.anuncio)) {
			l = G[(g > 0 ? "victoria" : "derrota") + (N.rango === "NOVATO" || N.rango === "INICIADO" ? "Aprendiz" : "")];
			h.push(habla(Game.GUIDE_NAME, l[A.jugadas % l.length]));
		}
		if (r.anuncio) h.push(habla(Game.NPCS[r.anuncio[0]].nombre, r.anuncio[1]));
		if (!t || r.primera) h.push("<p>" + (r.moxy ? esc(quien) + (g > 0 ? " tiene muchísima prisa, pero te deja algo." : " se esfumó. En el suelo queda algo.") : g > 0 ? (r.primera ? "Has superado " + esc(n.nombre) + "." : "Vences en " + esc(n.nombre) + ".") : "No pierdes tu lugar en el mapa: puedes volver a intentarlo.") + "</p>");
		if (p && p.total < 0) h.push("<p class=\"fin-nudos\">−" + (-p.total) + " Cr" + (p.garantia ? " <small>(la garantía)</small>" : p.perdonado ? " <small>(la Orden del Compás perdona el resto)</small>" : "") + "</p>");
		else if (p && p.perdonado) h.push("<p class=\"fin-nudos\">Sin coronas que cobrarte: la Orden del Compás lo perdona.</p>");
		else if (p && p.garantia && !p.total) h.push("<p class=\"fin-nudos\">Empate: te devuelven la garantía.</p>");
		if (p && p.total > 0) h.push("<p class=\"fin-nudos\">+" + p.total + " Cr" + (p.garantia ? " y tu garantía" : "") + (p.detalle.length > 1 ? " <small>(" + p.detalle.map(function(x) { return x[0] + " " + x[1]; }).join(" · ") + ")</small>" : "") + "</p>");
		if (r.actividad) h.push("<p class=\"fin-nudos\">" + (t ? Game.TorneoUI.htmlFin(t, r.actividad, g) : r.actividad.fin ? (r.actividad.rondas > 1 ? "¡Completado! " : "") + "+" + r.actividad.total + " Cr" + (r.actividad.pat ? " <small>(la otra mitad es de quien pagó tu pase)</small>" : "") : r.actividad.perdida ? "Hasta aquí esta vez. No debes nada." : g ? "Duelo " + r.actividad.ronda + " de " + r.actividad.rondas + ", ganado." : "Empate: este duelo se repite.") + "</p>");
		if (r.actividad && r.actividad.titulo) h.push("<p class=\"fin-logro\">Te llaman «" + esc(r.actividad.titulo) + "»</p>");
		if (r.encargo) h.push("<p class=\"fin-nudos\">+" + r.encargo + " Cr <small>(encargo del tablón)</small></p>");
		(r.piezas || []).forEach(function(x) { h.push("<p class=\"fin-nuevo fin-pieza\"><img src=\"" + Game.CodiceUI.imagen(x) + "\" alt=\"\">Pieza nueva en tu Códice: <b>" + esc(x.nombre) + "</b></p>"); });
		if (r.animo) h.push(habla(Game.GUIDE_NAME, "Mala racha. En Greenland se practica sin riesgo, y en Aprende repasamos lo que quieras."));
		r.hazanas.forEach(function(x) {
			nuevas = nuevas.concat(x.abre);
			h.push("<p class=\"fin-logro\">Hazaña: " + esc(x.nombre) + (x.nudos ? " · +" + x.nudos + " Cr" : "") + (x.titulo ? " · te llaman «" + esc(x.titulo) + "»" : "") + "</p>");
		});
		if (r.hebra) h.push("<p class=\"fin-nuevo\">" + Game.MochilaUI.icono("hebra") + "Una hebra de " + esc(r.hebra.elemento) + ". Con ella alguien podría coser a <b>" + esc(r.hebra.nombre) + "</b>.</p>");
		Game.Medallas.frases(r.medallas).forEach(function(x) { h.push("<p class=\"fin-logro\">" + esc(x) + "</p>"); });
		if (r.moxy && r.moxy.nudos) h.push("<p class=\"fin-nudos\">+" + r.moxy.nudos + " Cr <small>(en un calcetín)</small></p>");
		if (r.moxy && r.moxy.adorno) h.push("<p class=\"fin-nuevo\">Adorno nuevo en tu Mochila: <b>" + esc(r.moxy.adorno.nombre) + "</b></p>");
		if (r.moxy && r.moxy.chatarra) h.push("<p class=\"fin-frase\">" + Game.MochilaUI.icono(r.moxy.chatarra.id) + "En tu Mochila: " + esc(r.moxy.chatarra.nombre) + ". " + esc(r.moxy.chatarra.texto) + "</p>");
		r.cartas.forEach(function(c) { h.push("<p class=\"fin-nuevo\">" + (c.repetida ? "Carta repetida: +" + c.repetida + " Cr" : (c.rival ? esc(c.rival) + " te confía una carta: <b>" : "Carta nueva: <b>") + esc(Game.MapaUI.nombreCarta(c)) + "</b>" + (c.deposito ? " <small>(en depósito: no cabe en tu Álbum)</small>" : "")) + "</p>"); });
		if (r.reto) h.push("<p class=\"fin-frase\">Siguiente reto: " + esc(r.reto) + "</p>");
		nuevas = r.abre.concat(nuevas.filter(function(x) { return r.abre.indexOf(x) < 0 && A.nodo(x); }));
		if (nuevas.length) h.push("<p class=\"fin-nuevo\">Se abre: <b>" + nuevas.map(function(x) { return esc(Game.Nombres.lugar(x, A.leer())); }).join(", ") + "</b></p>");
		l = t && !t.pasa && !t.fuera;   // la ronda sigue: la siguiente partida, sin pasar por el mapa
		return h.join("") + "<div class=\"fin-botones\">" + (l ? "<button type=\"button\" class=\"oro\" data-fin=\"siguiente\">Siguiente partida</button>" : "") + "<button type=\"button\"" + (!l && (g > 0 || r.escena) ? " class=\"oro\"" : "") + " data-fin=\"mapa\">" + (r.escena ? "Seguir la historia" : "Volver al mapa") + "</button>" +
			((r.escena && g > 0) || r.actividad || r.moxy ? "" : "<button type=\"button\"" + (g > 0 || r.escena ? "" : " class=\"oro\"") + " data-fin=\"revancha\">Revancha</button>") + "<button type=\"button\" data-fin=\"menu\">Menú</button></div></div>";
	},

	/**
	 * HTML sin CPU (pura). est = Sesion.estadoRevancha() en red, o null con dos personas en la misma pantalla; pedida = ya la pedí yo.
	 * `rival` = nombre del otro (su apodo, o «El rival»).
	 */
	htmlPersonas: function(est, pedida, rival) {
		var esc = Game.Tutorial ? Game.Tutorial.esc : String, n = "<b>" + esc(rival || "El rival") + "</b>", txt = "", boton = "Revancha";
		if (est === "salio") { txt = n + " ya no está en la sala."; boton = ""; }
		else if (est === "volviendo") txt = "Se perdió la conexión. Volviendo a la sala…";
		else if (est === "callado") txt = n + " no responde.";
		else if (est === "ofrecida") { txt = pedida ? "Empieza la revancha…" : n + " quiere la revancha."; boton = "Aceptar revancha"; }
		else if (est === "pedida") txt = "Esperando a que " + (rival ? n : "el rival") + " acepte la revancha…";
		if (pedida && est !== "salio") boton = "Revancha pedida";
		return "<div class=\"fin-caja\">" + (txt ? "<p class=\"fin-red\" role=\"status\">" + txt + "</p>" : "") + (Game.AlbumUI ? Game.AlbumUI.htmlFin() : "") + "<div class=\"fin-botones\">" +
			(boton ? "<button type=\"button\" class=\"oro\" data-fin=\"revancha\"" + (pedida ? " disabled" : "") + ">" + boton + "</button>" : "") +
			"<button type=\"button\" data-fin=\"menu\">Menú principal</button></div></div>";
	},

	/** En red o con dos personas: muestra el recuadro o lo pone al día (se llama en cada fotograma; solo toca la página si cambió algo). */
	mostrarPersonas: function() {
		var F = Game.FinPartida, b = F.el(), s = (Game.modo === "red") ? Game.Red.sesion : null, est = null, pedida = false, rival = "";
		if (!b) return;
		if (Game.modo === "red") {
			est = s ? s.estadoRevancha() : "salio"; pedida = !!(s && s.revanchaLocal);
			rival = Game.Red.apodoDe(!Game.duenoLocal());
		}
		var h = F.htmlPersonas(est, pedida, rival);
		if (!b.hidden && F.pintado === h) return;
		if (b.hidden && Game.Abandonar) Game.Abandonar.cerrar();   // la partida acabó con la pregunta de rendirse abierta
		var nuevo = b.hidden;
		F.pintado = h;
		b.innerHTML = h;
		b.className = (!nuevo || (Game.settings && Game.settings.REDUCED_FX)) ? "quieto" : "";
		b.hidden = false;
		if (!nuevo && est === "ofrecida" && !pedida && Game.Sound && Game.Sound.play) Game.Sound.play("NET_JOIN");
	},

	mostrar: function(r, nivel) {
		var b = Game.FinPartida.el();
		if (!b) return;
		if (Game.Abandonar) Game.Abandonar.cerrar();
		b.innerHTML = Game.FinPartida.html(r, nivel);
		b.className = Game.settings && Game.settings.REDUCED_FX ? "quieto" : "";
		b.hidden = false;
		if (r && r.hebra && Game.Sound && Game.Sound.later) Game.Sound.later("MANA_FLY", 1100);   // la hebra llega volando
		if (r && r.medallas) Game.MapaUI.sonarMedallas(r.medallas, 1900);   // después del sonido de ganar o perder
	},
	ocultar: function() {
		var b = Game.FinPartida.el();
		if (b && !b.hidden) { b.hidden = true; b.innerHTML = ""; }
	},

	/** Botones del recuadro. */
	accion: function(que) {
		var F = Game.FinPartida;
		if (que === "album") { if (Game.AlbumUI) Game.AlbumUI.abrir(); return; }   // se abre encima: el recuadro de fin sigue debajo
		if (Game.Sound && Game.Sound.play) Game.Sound.play("BUTTON");
		if (que === "revancha" && Game.modo === "red") {   // el recuadro sigue hasta que acepten los dos (la partida nueva lo cierra)
			if (Game.Red.sesion) Game.Red.sesion.pedirRevancha();
			return;
		}
		if (que === "revancha" && Game.Progreso.partida && Game.Progreso.partida.resultado && Game.Progreso.partida.resultado.actividad) que = "mapa";   // un torneo no se repite sin pase
		F.ocultar();
		if (Game.modo === "red") { Game.irAlMenuPrincipal(true); return; }
		if (que === "revancha" || que === "siguiente") { if (Game.instance && Game.instance.nuevaPartida) Game.instance.nuevaPartida(); }
		else if (que === "rival") { Game.Titulo.mostrar(); Game.Titulo.irA("cpu", Game.settings.AI_OPPONENT); }
		else if (que === "banco") { Game.Titulo.mostrar(); Game.BancoUI.abrir(); }
		else if (que === "mapa") { Game.Titulo.mostrar(); Game.Titulo.irA("jugar", "aventura"); Game.MapaUI.abrir(); }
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
 * RENDIRSE y ABANDONAR del menú de partida (23-dic-2026): los dos preguntan antes en el mismo recuadro (#abandonar) y los dos cuentan como DERROTA
 * (acción del motor «rendirse», que registran el Historial y Game.Progreso). Rendirse se queda en la pantalla de fin, con DERROTA y Revancha;
 * Abandonar vuelve al menú principal (en red avisa al rival, que gana en el acto). Con la partida terminada, el menú solo ofrece volver al menú
 * principal, sin preguntar; en Aprender salir no es una derrota.
 */
Game.Abandonar = {
	/** Lo que se está preguntando: "rendirse" | "menu". */
	pregunta: "menu",

	el: function() { return (typeof document !== "undefined") ? document.getElementById("abandonar") : null; },
	visible: function() { var b = Game.Abandonar.el(); return !!b && !b.hidden; },

	/** Hay una partida sin terminar que contaría como derrota. */
	enCurso: function() {
		var g = Game.instance;
		return !!(g && g.partidaEnCurso && g.partidaEnCurso() && Game.modo !== "tutorial");
	},

	/** HTML del recuadro (pura). */
	html: function(que, enCurso) {
		var r = que === "rendirse";
		return "<div class=\"aban-caja\" role=\"dialog\" aria-modal=\"true\"><h2>" + (r ? "Rendirse" : enCurso ? "Abandonar la partida" : "Salir") + "</h2>" +
			"<p>" + (r ? "¿Seguro que quieres rendirte?" : enCurso ? "¿Seguro que quieres abandonar la partida e ir al menú principal?" : "¿Volver al menú principal?") + "</p>" +
			(r ? "<p class=\"aviso\">Pierdes la partida.</p>" : enCurso ? "<p class=\"aviso\">Abandonar cuenta como rendirse: pierdes la partida.</p>" : "") +
			"<div class=\"aban-acc\"><button type=\"button\" data-aban=\"si\">" + (r ? "Sí, rendirme" : enCurso ? "Sí, abandonar" : "Sí, salir") + "</button>" +
			"<button type=\"button\" data-aban=\"cancelar\">Cancelar</button></div></div>";
	},

	/** Pone al día los dos botones del menú de partida (al abrirlo). */
	menu: function() {
		var A = Game.Abandonar, g = Game.instance, viva = !!(g && g.partidaEnCurso && g.partidaEnCurso());
		var r = document.getElementById("rendirse"), t = document.getElementById("abandonar-texto");
		if (r) r.hidden = !viva;
		if (t) t.textContent = A.enCurso() ? "Abandonar e ir al menú principal" : "Ir al menú principal";
	},

	abrir: function(que) {
		var A = Game.Abandonar, b = A.el(), g = Game.instance, viva = !!(g && g.partidaEnCurso && g.partidaEnCurso());
		if (!b) return;
		if (Game.Menu) Game.Menu.close();
		if (!viva) { if (que !== "rendirse") Game.irAlMenuPrincipal(true); return; }   // terminada: nada que perder
		A.pregunta = (que === "rendirse") ? que : "menu";
		if (Game.Sound && Game.Sound.play) Game.Sound.play("PANEL_OPEN");
		b.innerHTML = A.html(A.pregunta, A.enCurso());
		b.hidden = false;
	},

	cerrar: function() {
		var b = Game.Abandonar.el();
		if (b && !b.hidden) { b.hidden = true; b.innerHTML = ""; }
	},

	/** Botón pulsado: "si" | "cancelar". */
	accion: function(que) {
		var A = Game.Abandonar, g = Game.instance;
		if (Game.Sound && Game.Sound.play) Game.Sound.play(que === "si" ? "BUTTON" : "PANEL_CLOSE");
		A.cerrar();
		if (que !== "si") return;
		if (A.pregunta === "rendirse") {
			if (g && g.rendirse && !g.rendirse() && g.partidaEnCurso() && Game.Sound) Game.Sound.play("INVALID");   // en red, con la conexión en pausa
			return;
		}
		if (Game.modo === "red" && Game.Red.sesion) Game.Red.sesion.abandonar();
		else if (A.enCurso() && g && g.rendirse) g.rendirse();
		if (Game.FinPartida) Game.FinPartida.ocultar();
		Game.irAlMenuPrincipal(true);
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
