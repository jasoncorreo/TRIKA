"use strict";

/**
 * CÓDICE y TABLÓN DEL GREMIO (26-dic-2026), dentro del panel del Diario del mapa (js/interfaz/mapa.js). Solo HTML; la lógica está en
 * js/juego/actividades.js. El Códice guarda objetos (reliquias, trofeos, recuerdos); las cartas están en el Álbum. Nunca se dice cuántas piezas hay ni
 * cuántas faltan: las que no se conocen salen como unas pocas siluetas, siempre las mismas.
 */
Game.CodiceUI = {
	SOMBRAS: 3,   // siluetas «???» como mucho
	imagen: function(p) { return "img/aventura/codice/" + p.id + ".webp"; },
	html: function(v, elegida) {
		return '<div class="av-diario av-codice"><header><h2>Códice</h2><button type="button" data-av="cerrar-diario">Volver al mapa</button></header>' + Game.CodiceUI.htmlPiezas(v, elegida) + "</div>";
	},
	/** La pieza que se mira y todas las demás. mias: solo las conseguidas (la pantalla «Premios» del Invocador). */
	htmlPiezas: function(v, elegida, mias) {
		var C = Game.CodiceUI, esc = Game.Tutorial.esc, tengo, vistas, ocultas, p = Game.Codice.buscar(elegida), e = p && Game.Codice.estado(p, v);
		var por = function(q) { return Game.CODICE.filter(function(x) { return Game.Codice.estado(x, v) === q; }); };
		tengo = v.codice.map(Game.Codice.buscar); vistas = mias ? [] : por("vista"); ocultas = mias ? [] : por("oculta").slice(0, C.SOMBRAS);
		return (p && e !== "oculta" ? '<section class="cx-ficha ' + e + '"><img src="' + C.imagen(p) + '" alt=""><div><h3>' + (e === "obtenida" ? esc(p.nombre) : "Sin nombre todavía") + "</h3><p>" + esc(e === "obtenida" ? p.texto : p.pista) + "</p>" +
				(e === "vista" && p.de.precio ? "<p>" + esc(Game.Nombres.de(p.de.tienda, v)) + " pide " + Game.Economia.cr(p.de.precio) + ".</p>" : "") + "</div></section>" :
				'<p class="cx-intro">' + (tengo.length ? "Lo que los caminos te han dejado. Toca una pieza para recordarla." : "Aún está vacío. Los caminos dejan cosas a quien los recorre.") + "</p>") +
			'<div class="cx-piezas">' + tengo.map(function(x) { return C.boton(x, "obtenida", elegida); }).join("") + vistas.map(function(x) { return C.boton(x, "vista", elegida); }).join("") +
			ocultas.map(function() { return '<span class="cx-pieza oculta" aria-label="Pieza desconocida"><i aria-hidden="true">?</i><em>???</em></span>'; }).join("") + "</div>";
	},
	boton: function(p, e, elegida) {
		var n = e === "obtenida" ? Game.Tutorial.esc(p.nombre) : "Vista";
		return '<button type="button" class="cx-pieza ' + e + (p.id === elegida ? " elegida" : "") + '" data-av="pieza" data-npc="' + p.id + '" aria-label="' + (e === "obtenida" ? n : "Pieza vista, sin conseguir") + '"><img src="' + Game.CodiceUI.imagen(p) + '" alt="" loading="lazy"><em>' + n + "</em></button>";
	},
	htmlTablon: function(v) {
		var esc = Game.Tutorial.esc, T = Game.ECONOMIA.tablon, E = Game.Economia;
		return '<div class="av-diario av-tablon"><header><h2>Tablón del Gremio</h2><button type="button" data-av="cerrar-diario">Volver al mapa</button></header>' +
			"<section><h3>Encargo de hoy</h3><p>" + esc(Game.Tablon.encargo(v).t) + "</p><p><b>+" + E.cr(T.encargo) + "</b> además de lo que ganes en el duelo. Se cobra solo al cumplirlo contra cualquier rival de la Historia; practicar, los torneos y las expediciones no cuentan.</p></section>" +
			"<section><h3>Acertijos</h3><p>Un tablero a medias y un solo turno. Prueba las veces que quieras: no cuesta nada.</p>" + Game.ACERTIJOS.map(function(a, i) {
				var ya = Game.Tablon.resuelto(a.id, v);
				return '<button type="button" class="tb-acertijo' + (ya ? " hecho" : "") + '" data-av="acertijo" data-npc="' + i + '"><b>' + esc(a.titulo) + "</b><span>" + esc(a.meta) + "</span><em>" + (ya ? "✓ Resuelto" : "+" + E.cr(T.acertijo)) + "</em></button>";
			}).join("") + "</section></div>";
	}
};
