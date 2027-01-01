"use strict";

/**
 * PANTALLA DEL TORNEO del Coliseo (30-dic-2026): la ficha del lugar y el cuadro de 16, dentro del mapa de la Aventura (js/interfaz/mapa.js). Solo HTML; la
 * lógica está en js/juego/torneo.js. El cuadro se ve en columnas en una pantalla ancha y por rondas, una debajo de otra, en el celular (styles.css, .tn-*).
 */
Game.TorneoUI = {
	nombre: function(q) { return q === Game.Torneo.YO ? "Tú" : Game.NPCS[q].nombre; },
	/** Cara de quien juega: su retrato recortado o, si todavía no lo tiene, su inicial con su color. */
	cara: function(q) {
		var a = Game.PERSONAJES_ARTE[q], N = Game.NPCS[q], yo = q === Game.Torneo.YO;
		return '<span class="tn-cara' + (yo ? " yo" : "") + '" aria-hidden="true"' + (N ? ' style="border-color:' + N.color + '"' : "") + ">" +
			(a && a.c ? '<img src="img/aventura/caras/' + q + '.webp" alt="">' : yo ? "★" : N ? Game.Tutorial.esc(N.nombre.replace(/^(Lord|General) /, "").charAt(0)) : "?") + "</span>";
	},
	/** Marcador de una ronda en marcas: ganadas y perdidas hasta lo que hace falta. */
	marcas: function(n, de) { var s = "", i; for (i = 0; i < de; i++) s += '<i class="' + (i < n ? "si" : "") + '"></i>'; return '<span class="tn-marcas" aria-hidden="true">' + s + "</span>"; },

	/** Ficha del Coliseo: qué es, qué se gana, qué pasa al perder y, con el pase pagado, a quién te toca. */
	htmlFicha: function(id, v) {
		var U = Game.TorneoUI, T = Game.Torneo, A = Game.Actividades, E = Game.Economia, esc = Game.Tutorial.esc, a = A.de(id), t = T.de(id), x = A.enCurso(id, v), falta = A.falta(id, v), q, N, carta;
		carta = t.carta && Game.Album.estado(t.carta) !== "obtenida";
		if (x) {
			q = T.rival(x); N = Game.NPCS[q];
			return '<div class="tn-cruce">' + '<div>' + U.cara(T.YO) + "<b>Tú</b>" + U.marcas(x.w, t.gana) + '</div><p><b>' + T.RONDAS[x.e] + "</b><small>" + x.w + " a " + x.l + "</small></p><div>" + U.cara(q) + "<b>" + esc(N.nombre) + "</b>" + U.marcas(x.l, t.gana) + "</div></div>" +
				"<dl><dt>Rival</dt><dd>" + esc(N.nombre) + '</dd><dt>Nivel</dt><dd>' + esc(Game.NIVELES_IA[N.rango].nombre) + ' <span class="av-estrellas">' + Game.Progreso.estrellasHtml(N.rango) + "</span></dd><dt>Premio final</dt><dd>+" + E.cr(A.premio(id, v, x.pat)) + (carta ? " y una carta " + Game.ALBUM.RAREZAS[Game.CARTAS[t.carta - 1].rarity].nombre : "") + "</dd></dl>" +
				(N.aviso ? '<p class="av-reto"><b>' + esc(Game.GUIDE_NAME) + ".</b> " + esc(N.aviso) + "</p>" : "") + Game.Mercaderes.htmlInforme(q, v) +
				Game.Mercaderes.htmlVoces("Desde la grada de prensa", T.comentario(x, v)) +
				'<p class="av-porque">Pasa quien gana ' + t.gana + " partidas. Puedes descansar entre una y otra: el marcador te espera.</p>";
		}
		return '<p class="av-porque">Dieciséis invocadores, eliminación directa y rivales por sorteo. Cada ronda la pasa quien gana ' + t.gana + " partidas. Tú entras por un lado del cuadro; " + esc(Game.Nombres.sabe(t.campeona, v) ? Game.NPCS[t.campeona].nombre : "la campeona") + " espera en el otro.</p>" +
			"<dl><dt>Premio</dt><dd>+" + E.cr(A.premio(id, v)) + (A.lograda(id, v) ? "" : ", el trofeo para tu Códice") + (carta ? " y una carta " + Game.ALBUM.RAREZAS[Game.CARTAS[t.carta - 1].rarity].nombre : "") + "</dd><dt>Si pierdes una ronda</dt><dd>Quedas fuera, sin nada más que pagar. Para volver, gana " + t.espera + " duelos y saca otro pase</dd></dl>" +
			'<p class="av-porque">Un solo pago cubre todo el torneo, con las reglas de siempre. Antes de la primera partida puedes cancelar y te devuelven todo.</p>' +
			(!falta && a.patrocinio ? '<p class="av-reto"><b>Patrocinio.</b> ' + esc(Game.Nombres.de(a.patrocinio, v)) + " paga tu pase a cambio de la mitad de las coronas del premio. Si pierdes, no debes nada; el trofeo y el título son tuyos.</p>" : "") +
			(falta ? '<p class="av-falta">' + esc(falta) + "</p>" : v.nudos < a.precio ? '<p class="av-falta">Te faltan ' + E.cr(a.precio - v.nudos) + ".</p>" : "");
	},
	/** Botones del Coliseo (los ejecuta Game.MapaUI.accion). */
	acciones: function(id, v) {
		var A = Game.Actividades, E = Game.Economia, a = A.de(id), x = A.enCurso(id, v), l = [];
		if (x) {
			l.push({k: "ronda", oro: true, t: "Jugar la partida " + (x.w + x.l + 1) + " contra " + Game.NPCS[Game.Torneo.rival(x)].nombre});
			l.push({k: "cuadro", t: "Ver el cuadro"});
			if (!x.jug) l.push({k: "cancelar", t: x.pago ? "Cancelar y recuperar " + E.cr(x.pago) : "Cancelar"});
		} else if (!A.falta(id, v)) {
			l.push({k: "inscribir", oro: true, no: v.nudos < a.precio, t: "Comprar el pase por " + E.cr(a.precio)});
			if (a.patrocinio) l.push({k: "patrocinio", t: "Patrocinio: 0 Cr y la mitad del premio"});
		}
		if (Game.Aventura.vista(Game.Aventura.nodo(id).escena, "antes", v)) l.push({k: "recordar", t: "Recordar la historia"});
		return l;
	},

	/** Una línea de un duelo del cuadro. */
	lado: function(q, n, gana, pierde, jugada) {
		var U = Game.TorneoUI;
		if (!q) return '<span class="tn-lado nadie">Por decidir</span>';
		return '<span class="tn-lado' + (gana ? " gana" : pierde ? " pierde" : "") + (q === Game.Torneo.YO ? " yo" : "") + '">' + U.cara(q) + "<b>" + Game.Tutorial.esc(U.nombre(q)) + "</b>" + (jugada ? "<em>" + n + "</em>" : "") + "</span>";
	},
	/** El cuadro entero. Lo que todavía no se ha jugado no se adelanta. */
	htmlCuadro: function(v) {
		var U = Game.TorneoUI, x = v.actividad, h;
		h = '<div class="av-diario av-cuadro"><header><h2>El cuadro</h2><button type="button" data-av="cerrar-diario">Volver al mapa</button></header>';
		if (!x || !Game.Torneo.de(x.nodo)) return h + "<p>El sorteo se hace al comprar el pase.</p></div>";
		return h + '<div class="tn-cuadro">' + Game.Torneo.vista(x).map(function(r, e) {
			return '<section class="tn-ronda ' + r.estado + '" aria-label="' + r.nombre + '"><h3>' + r.nombre + "</h3><div>" + r.duelos.map(function(d) {
				var mio = d.a === Game.Torneo.YO, jugada = r.estado === "hecha" || (r.estado === "toca" && mio);
				return '<div class="tn-duelo' + (mio && r.estado === "toca" ? " mio" : "") + '">' + U.lado(d.a, d.ga, d.gana === "a", d.gana === "b", jugada) + U.lado(d.b, d.gb, d.gana === "b", d.gana === "a", jugada) + "</div>";
			}).join("") + "</div></section>";
		}).join("") + "</div></div>";
	},

	/** Lo que dice la pantalla de fin de partida. t = Game.Torneo.partida(...), r = resultado de la actividad, g = quién ganó. */
	htmlFin: function(t, r, g) {
		var n = t.gana - t.w, esc = Game.Tutorial.esc;
		if (r.fin) return "¡Ganas la Copa! +" + r.total + " Cr" + (r.pat ? " <small>(la otra mitad es de quien pagó tu pase)</small>" : "");
		if (t.fuera) return "Quedas fuera en " + esc(t.en) + ". No debes nada.";
		if (t.pasa) return "¡Pasas de ronda! Ahora: " + esc(Game.NPCS[t.siguiente].nombre) + ".";
		return (g ? "" : "Empate: esta partida se repite. ") + esc(t.nombre) + ": vas " + t.w + " a " + t.l + ". Te " + (n === 1 ? "falta 1 partida." : "faltan " + n + " partidas.");
	}
};
