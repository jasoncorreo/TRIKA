"use strict";

/**
 * ÁLBUM DE PERSONAJES Y ÁLBUM DE MENTORES (30-dic-2026, idea de Yei). Datos: Game.FICHAS (aventura/fichas.json). Dos libros caros que se compran en las tiendas de
 * la Aventura (Game.BAZAR.album.funciones) para releer quién es cada cual. Solo sale quien ya se conoce y cada página, cuando la historia ya la contó: nunca se
 * dice cuántos faltan ni se enseña un nombre que no se ha oído. Lo leído se recuerda en `v.fichas` y no se pierde al empezar otra travesía.
 * Todo puro (`v` = guardado de Aventura) salvo las funciones html*, que devuelven texto. La pantalla es el panel del Diario (js/interfaz/mapa.js).
 */
Game.Fichas = {
	LIBROS: {personajes: "Álbum de personajes", mentores: "Álbum de Mentores"},
	/** ¿Se compró ese libro? */
	tiene: function(libro, v) { return v.album.f.indexOf(libro) >= 0; },
	/** Condición de una ficha: las de Game.Aventura.cumple, más "conoce:clave" (ya se le ha visto) y "vence:clave". */
	cumple: function(c, v) {
		var F = Game.Fichas, k;
		if (!c) return true;
		if (c.y) return c.y.every(function(q) { return F.cumple(q, v); });
		if (c.o) return c.o.some(function(q) { return F.cumple(q, v); });
		k = c.slice(c.indexOf(":") + 1);
		if (/^conoce:/.test(c)) return Game.Postura.conocido(k, v);
		if (/^vence:/.test(c)) return !!(v.npcs[k] && v.npcs[k].v);
		return Game.Aventura.cumple(c, v);
	},
	/** ¿Se sabe esa página? Lo que se supo una vez, se sabe siempre. */
	sabe: function(clave, c, v) { return v.fichas.indexOf(clave) >= 0 || Game.Fichas.cumple(c, v); },
	conocido: function(libro, x, v) {
		var c = x.si || (libro === "personajes" ? "conoce:" + x.id : x.de && "conoce:" + x.de);
		return x.id === "ulu" || Game.Fichas.sabe(libro + "." + x.id, c, v);
	},
	/** El retrato; de quien aún no tiene, su silueta. */
	foto: function(x, tarde) { return '<span class="fi-foto">' + (x.imagen ? '<img src="' + x.imagen + '" alt=""' + (tarde ? ' loading="lazy"' : "") + ">" : Game.NovelaUI.htmlFigura(x.id, "neutral")) + "</span>"; },
	/** Lo que se puede leer hoy de alguien: {id, libro, nombre, imagen, datos: [[título, valor]], frase, paginas: [texto], mas: queda algo por saber}, o null. */
	de: function(libro, id, v) {
		var F = Game.Fichas, x = (Game.FICHAS[libro] || []).filter(function(q) { return q.id === id; })[0], N, m, o, k;
		if (!x || !F.conocido(libro, x, v)) return null;
		k = libro + "." + id;
		o = {id: id, libro: libro, datos: [], frase: "", paginas: [], mas: false};
		o.imagen = libro === "mentores" ? "img/aventura/mentores/" + (x.imagen || id) + ".webp" : id === "ulu" ? "img/aventura/mentores/ulu.webp" : Game.personajeArte(id, "neutral");
		x.paginas.forEach(function(p, i) {
			if (!F.sabe(k + "." + i, p.si, v)) { o.mas = true; return; }
			o.paginas.push(p.t);
			if (p.imagen) o.imagen = "img/aventura/mentores/" + p.imagen + ".webp";
		});
		if (libro === "mentores") {
			o.nombre = x.nombre && Game.Nombres.sabe(id, v) && (!x.alias || F.sabe(k + ".nombre", x.nombre_si, v)) ? x.nombre : x.alias || Game.Nombres.anonimo(id);
			o.datos.push(["Qué es", x.que], ["De quién", x.de ? Game.Nombres.de(x.de, v) : "De ti"]);
		} else {
			N = Game.NPCS[id];
			o.nombre = Game.Nombres.de(id, v);
			o.datos.push(["Oficio", x.oficio]);
			if (x.edad) o.datos.push(["Edad", x.edad]);
			o.datos.push(["Dónde", x.lugar]);
			if (N.rango && N.elemento) o.datos.push(["Elemento", Game.Mazos.ELEM_NOMBRE[Engine.ELEMENTS ? Game.Fichas.elemento(N.elemento) : "NEUTRAL"]]);
			m = (Game.FICHAS.mentores || []).filter(function(q) { return q.de === id; })[0];
			m = m && F.conocido("mentores", m, v) && F.de("mentores", m.id, v);
			if (m) o.datos.push(["Mentor", m.nombre]);
			m = v.npcs[id] || {};
			if (m.v || m.d) o.datos.push(["Duelos", (m.v || 0) + (m.v === 1 ? " ganado, " : " ganados, ") + (m.d || 0) + (m.d === 1 ? " perdido" : " perdidos")]);
			o.frase = (N.f && N.f.saludo && N.f.saludo[0]) || "";
		}
		return o;
	},
	/** "FUEGO", "AGUA"... de su número. */
	elemento: function(n) { var k; for (k in Engine.ELEMENTS) if (Engine.ELEMENTS[k] === n) return k; return "NEUTRAL"; },
	/** Todos los que ya se conocen, en el orden de la historia. */
	lista: function(libro, v) { return Game.FICHAS[libro].map(function(x) { return Game.Fichas.de(libro, x.id, v); }).filter(Boolean); },
	/** Apunta lo que se sabe ahora mismo (antes de empezar otra travesía, que borra decisiones y escenas vistas). */
	recordar: function(v) {
		var F = Game.Fichas, l;
		for (l in F.LIBROS) Game.FICHAS[l].forEach(function(x) {
			var k = l + "." + x.id, pon = function(c) { if (v.fichas.indexOf(c) < 0) v.fichas.push(c); };
			if (!F.conocido(l, x, v)) return;
			pon(k);
			if (x.nombre_si && F.sabe(k + ".nombre", x.nombre_si, v)) pon(k + ".nombre");
			x.paginas.forEach(function(p, i) { if (p.si && F.sabe(k + "." + i, p.si, v)) pon(k + "." + i); });
		});
	},
	/** ¿Es una clave de `v.fichas` que existe? */
	valida: function(c) {
		var q = String(c).split("."), x = Object.prototype.hasOwnProperty.call(Game.Fichas.LIBROS, q[0]) && Game.FICHAS[q[0]].filter(function(y) { return y.id === q[1]; })[0];
		return !!x && (q.length === 2 || q.length === 3 && (q[2] === "nombre" ? !!x.nombre_si : /^\d$/.test(q[2]) && +q[2] < x.paginas.length));
	},

	// ---------------------------------------------------------------- pantalla (sin DOM)
	/** El libro abierto. elegida = id de quien se está leyendo, o ""; volver = texto del botón que lo cierra. */
	html: function(libro, v, elegida, volver) {
		var F = Game.Fichas, esc = Game.Tutorial.esc, l = F.lista(libro, v), x = elegida && F.de(libro, elegida, v);
		return '<div class="av-diario av-fichas ' + libro + '"><header><h2>' + F.LIBROS[libro] + '</h2><button type="button" data-av="' + (x ? "ficha" : "cerrar-diario") + '" data-npc="">' + (x ? "Volver al libro" : volver || "Volver al mapa") + "</button></header>" +
			(x ? F.htmlFicha(x) : '<p class="cx-intro">' + (libro === "mentores" ? "Uno por cada invocador, y ninguno igual a otro. No todos se dejan ver." : "La gente que has conocido por el camino. Vuelve a leer su página: a veces hay algo nuevo.") + "</p>" +
				'<div class="fi-rejilla">' + l.map(function(y) {
					return '<button type="button" data-av="ficha" data-npc="' + y.id + '">' + Game.Fichas.foto(y, true) + '<b>' + esc(y.nombre) + "</b><small>" + esc(y.datos[0][1]) + "</small></button>";
				}).join("") + "</div>") + "</div>";
	},
	htmlFicha: function(x) {
		var esc = Game.Tutorial.esc;
		return '<article class="fi-ficha">' + Game.Fichas.foto(x) + '<div><h3>' + esc(x.nombre) + "</h3><dl>" + x.datos.map(function(d) { return "<div><dt>" + d[0] + "</dt><dd>" + esc(d[1]) + "</dd></div>"; }).join("") + "</dl>" +
			(x.frase ? "<blockquote>«" + esc(x.frase) + "»</blockquote>" : "") + x.paginas.map(function(p) { return "<p>" + esc(p) + "</p>"; }).join("") +
			(x.mas ? '<p class="fi-mas">' + (x.libro === "mentores" ? "Todavía guarda algo." : "Hay cosas que todavía no te ha contado.") + "</p>" : "") + "</div></article>";
	}
};
