"use strict";

/**
 * TIENDAS DE LA AVENTURA (#tienda, 25-dic-2026): cinco cartas a la vista, a precio fijo en coronas (Cr); nada de sobres, azar comprado ni dinero real. El surtido lo
 * decide Game.Economia (cambia con las victorias); la carta comprada pasa al Álbum. Se elige la carta y se compra con un segundo botón.
 */
Game.TiendaUI = {
	npc: "", v: null, elegida: 0, dice: "", alCerrar: null, dado: null, veces: 0,

	el: function() { return (typeof document !== "undefined") ? document.getElementById("tienda") : null; },
	abierta: function() { var e = Game.TiendaUI.el(); return !!e && e.hidden === false; },
	tengo: function(id) { return Game.Album.estado(id, Game.TiendaUI.datos) === "obtenida"; },
	datos: null,
	surtido: function() { var T = Game.TiendaUI; return Game.Economia.surtido(T.npc, T.v, Game.CARTAS, T.tengo); },
	/** Frase del tendero: bienvenida | compra | sin_nudos | sin_existencias. */
	frase: function(k) { var t = Game.NPCS[Game.TiendaUI.npc].tienda, l = t && t[k]; return l && l.length ? l[Game.TiendaUI.veces++ % l.length] : ""; },

	html: function(l) {
		var T = Game.TiendaUI, esc = Game.Tutorial.esc, N = Game.NPCS[T.npc], c = l.filter(function(x) { return x.id === T.elegida; })[0], renovar = Game.ECONOMIA.tienda.renovar_a_mano, k, f;
		var h = '<div class="ti-caja"><header><h1>' + esc(N.nombre) + '</h1><span class="ti-nudos">' + Game.Economia.cr(T.v.nudos) + '</span><button type="button" data-ti="cerrar">Salir</button></header>' +
			'<div class="ti-tendero"><div class="ti-figura" aria-hidden="true">' + Game.NovelaUI.htmlFigura(T.npc, "neutral") + '</div><p role="status">' + esc(T.dice) + "</p></div>";
		h += l.length ? '<div class="ti-cartas">' + l.map(function(x) {
			k = Game.CRIATURA_DE[x.id];
			return '<button type="button" class="' + (x.vendida ? "vendida" : "") + (x.id === T.elegida ? " elegida" : "") + '" data-carta="' + x.id + '"' + (x.vendida ? " disabled" : "") + ' aria-pressed="' + (x.id === T.elegida ? "true" : "false") + '"><canvas width="232" height="232" data-pinta="' + x.id + '"></canvas><b>' +
				esc(k ? k.nombre : "") + "</b><span>" + (x.vendida ? "Tuya" : Game.Economia.cr(x.precio)) + "</span></button>";
		}).join("") + "</div>" : '<p class="ti-vacia">No queda nada que no tengas ya.</p>';
		if (c && !c.vendida) { f = Game.Album.ficha(c.id, T.datos); k = Game.CRIATURA_DE[c.id]; }
		k = Game.Codice.enVenta(T.npc, T.v);
		if (k) h += '<div class="ti-pieza"><img src="' + Game.CodiceUI.imagen(k) + '" alt=""><p><b>' + esc(k.nombre) + "</b><br>Pieza única para tu Códice.</p><button type=\"button\" data-ti=\"pieza\"" + (T.v.nudos < k.de.precio ? " disabled" : "") + ">Comprar por " + Game.Economia.cr(k.de.precio) + "</button></div>";
		h += '<footer><p>' + (f ? "<b>" + esc(k ? k.nombre : "") + "</b> · " + esc(f.rarezaNombre) : l.length ? "Elige una carta para verla de cerca." : "") + "</p>" +
			'<button type="button" class="oro" data-ti="comprar"' + (c && !c.vendida ? "" : " disabled") + ">" + (c && !c.vendida ? "Comprar por " + Game.Economia.cr(c.precio) : "Comprar") + "</button>" +
			'<button type="button" data-ti="renovar"' + (l.length && T.v.nudos >= renovar ? "" : " disabled") + ">Ver otras por " + renovar + " Cr</button></footer>";
		return h + "</div>";
	},
	pintar: function(foco) {
		var T = Game.TiendaUI, e = T.el(), l = T.surtido(), b, pinta;
		if (!e) return;
		e.innerHTML = T.html(l);
		pinta = function() {
			if (!e.querySelectorAll || typeof Card === "undefined") return;
			Array.prototype.forEach.call(e.querySelectorAll("canvas"), function(c) {
				try { Card.dibujarVistaPrevia(c.getContext("2d"), Game.Album.carta(+c.getAttribute("data-pinta")), 208, 12); } catch (x) { /* recursos sin cargar: se reintenta */ }
			});
		};
		pinta();
		[200, 700, 1600].forEach(function(ms) { setTimeout(function() { if (T.abierta()) pinta(); }, ms); });
		b = foco && e.querySelector && e.querySelector(foco);
		if (b && b.focus) b.focus({preventScroll: true});
	},
	abrir: function(npc, alCerrar) {
		var T = Game.TiendaUI, e = T.el(), m = Game.MapaUI.el();
		if (!e || !Game.NPCS[npc] || !Game.NPCS[npc].tienda) return false;
		T.npc = npc;
		T.v = Game.Aventura.leer();
		T.datos = Game.Album.leer();
		T.elegida = 0;
		T.alCerrar = alCerrar || null;
		T.dado = {hazanas: [], cartas: []};
		(T.v.npcs[npc] || (T.v.npcs[npc] = {})).visto = 1;
		Game.Aventura.guardar(T.v);
		T.dice = T.frase(T.surtido().length ? "bienvenida" : "sin_existencias");
		if (m) m.inert = true;
		e.hidden = false;
		Game.MapaUI.sonar("PANEL_OPEN");
		Game.MapaUI.musica("tienda");
		if (Game.Sonoro) Game.Sonoro.poner("tienda");
		if (Game.Gestos) Game.Gestos.hacer(npc, "risa");   // el saludo de quien atiende
		T.pintar("[data-ti=cerrar]");
		return true;
	},
	cerrar: function() {
		var T = Game.TiendaUI, e = T.el(), m = Game.MapaUI.el(), f = T.alCerrar;
		if (!T.abierta()) return;
		e.hidden = true;
		e.innerHTML = "";
		if (m) m.inert = false;
		Game.MapaUI.sonar("PANEL_CLOSE");
		T.alCerrar = null;
		if (f) f(T.dado);
	},
	comprar: function() {
		var T = Game.TiendaUI, id = T.elegida, no = Game.Economia.comprar(T.npc, id, T.v, Game.CARTAS, T.tengo);
		if (no) {
			T.dice = /faltan/i.test(no) ? T.frase("sin_nudos") + " (" + no + ")" : no;
			Game.MapaUI.sonar("INVALID");
			T.pintar("[data-ti=comprar]");
			return;
		}
		Game.Album.obtener(id, Date.now(), "Tienda de " + Game.NPCS[T.npc].nombre);
		T.datos = Game.Album.leer();
		T.dado.hazanas = T.dado.hazanas.concat(Game.Aventura.hazanas(T.v, null));
		T.dado.cartas = T.dado.cartas.concat(Game.Aventura.cartasDeHazanas(T.v));   // la colección de una región también cuenta
		Game.Aventura.guardar(T.v);
		T.elegida = 0;
		T.dice = T.frase("compra");
		Game.MapaUI.sonar("RARE_REVEAL");
		T.pintar("[data-ti=cerrar]");
	},
	accion: function(k) {
		var T = Game.TiendaUI;
		if (k === "cerrar") T.cerrar();
		else if (k === "comprar") T.comprar();
		else if (k === "pieza" && (k = Game.Codice.comprar(T.npc, T.v))) {
			T.dado.piezas = (T.dado.piezas || []).concat(k);
			Game.Aventura.guardar(T.v);
			T.dice = T.frase("compra");
			Game.MapaUI.sonar("RARE_REVEAL");
			T.pintar("[data-ti=cerrar]");
		}
		else if (k === "renovar" && Game.Economia.renovar(T.npc, T.v)) {
			Game.Aventura.guardar(T.v);
			T.elegida = 0;
			T.dice = T.frase("bienvenida");
			Game.MapaUI.sonar("BUTTON");
			T.pintar("[data-ti=renovar]");
		}
	},
	elegir: function(id) {
		var T = Game.TiendaUI;
		T.elegida = id;
		Game.MapaUI.sonar("PICK");
		T.pintar('[data-carta="' + id + '"]');
	},
	setup: function() {
		var T = Game.TiendaUI, e = T.el();
		if (!e || !e.addEventListener) return;
		e.addEventListener("click", function(ev) {
			var t = ev.target, q;
			while (t && t !== e && t.tagName !== "BUTTON") t = t.parentNode;
			if (!t || t === e || t.disabled) return;
			if ((q = t.getAttribute("data-carta"))) T.elegir(+q);
			else if ((q = t.getAttribute("data-ti"))) T.accion(q);
		}, false);
		window.addEventListener("keydown", function(ev) {
			if (!T.abierta() || ev.keyCode === 116) return;
			if (ev.keyCode === 27) { T.cerrar(); ev.preventDefault(); }
			ev.stopImmediatePropagation();
		}, true);
	}
};
