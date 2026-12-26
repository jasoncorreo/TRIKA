"use strict";

/**
 * CORONAS (Cr) Y TIENDAS DE LA AVENTURA (Game.ECONOMIA, generado desde aventura/economia.json; ahí se ajustan los números). Todo puro.
 * En el guardado y en las escenas la moneda conserva su nombre interno, «nudos» (así no se pierden partidas guardadas).
 * Sin sobres, azar comprado, dinero real, premios diarios ni ofertas con prisa: cada tienda enseña cartas concretas a precio fijo.
 */
Game.Economia = {
	/** Colecciones que vende cada tienda. */
	SETS: {nell: [84, 1, 8, 6], edda_krell: [64, 47], lotte_brenn: [100, 70, 64], lorne_vey: [100, 70, 47]},
	/** Colecciones de una región (para «coleccion» en Game.Hitos). */
	REGION: {umbra: [84, 1, 8], ferrum: [64, 47]},

	/**
	 * Nudos de una partida: {base, factor, estilo, total, detalle: [[concepto, coronas]]}. `ganadas` = victorias que ya tenía contra ese rival; `paso` = invocador de paso (no decrece).
	 */
	premio: function(r, rango, ganadas, paso) {
		var E = Game.ECONOMIA, p = {base: 0, factor: 1, estilo: 0, total: 0, detalle: []}, suma = function(si, n, t) { if (si && n) { p.estilo += n; p.detalle.push([t, n]); } };
		if (r.ganador <= 0) { p.total = r.motivo === "rendicion" ? E.rendicion : E.derrota; return p; }
		p.base = E.victoria_base[rango];
		if (paso) p.factor = E.de_paso.factor;
		else if (!ganadas) p.factor = E.primera_victoria_multiplicador;
		else E.repeticion.forEach(function(x) { if (ganadas + 1 >= x.desde_victoria) p.factor = x.factor; });
		suma(r.motivo === "nexos", E.estilo.conquista_nexos, "por los Nexos");
		suma(r.motivo === "triada", E.estilo.triada_perfecta, "por la Tríada");
		suma(r.vidaFinal > 10, E.estilo.vida_mas_de_10, "con vida de sobra");
		suma(!r.exhumaciones, E.estilo.sin_exhumar, "sin exhumar");
		if (p.estilo > E.estilo.tope_por_partida) { p.estilo = E.estilo.tope_por_partida; p.detalle = [["por tu forma de jugar", p.estilo]]; }
		p.detalle.unshift([!ganadas && !paso ? "primera victoria" : "victoria", Math.round(p.base * p.factor)]);
		p.total = Math.round(p.base * p.factor) + p.estilo;
		return p;
	},
	/** 12500 → «12 500 Cr». */
	cr: function(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0Cr"; },
	/** Cartas que da la historia: solo se ganan, no se venden. */
	soloSeGana: function(id) { var c = Game.CRIATURA_DE[id], k; if (c) for (k in Game.CARTAS_HISTORIA) if (Game.CARTAS_HISTORIA[k][0] === c.id) return true; return false; },   // CARTAS_HISTORIA guarda la criatura, no la carta
	/**
	 * ¿Se vende en las tiendas? Las que van con un mazo (mientras Yei decide cómo se consigue un mazo entero) y, de las demás, solo las del reparto
	 * (Game.REPARTO.tienda): el resto se gana en duelos y eventos.
	 */
	seVende: function(c) { return !!Game.Economia.precio(c.rarity) && !Game.Economia.soloSeGana(c.id) && (!!c.mazo || Game.REPARTO.tienda.indexOf(c.id) >= 0); },
	/** Precio en la tienda, o null si esa rareza no se vende: hasta Rara (decisión de Yei, 26-dic-2026). */
	precio: function(rareza) { return Game.ECONOMIA.precio_por_rareza[rareza] || null; },

	/** Número de surtido de una tienda: cambia cada 4 victorias, al superar un capítulo y al renovarla a mano. */
	serie: function(npc, v) {
		var t = v.tiendas[npc] || {}, caps = v.superados.filter(function(id) { var n = Game.Aventura.nodo(id); return n && n.capitulo; }).length;
		return Math.floor((v.contadores.ganadas || 0) / Game.ECONOMIA.tienda.renovar_cada_victorias) + caps + (v.travesia - 1) * 9 + (t.m || 0);
	},
	/**
	 * Cartas a la venta: [{id, rareza, precio, vendida}]. Siempre las mismas para la misma serie; solo cartas que no se tienen (la recién comprada queda
	 * como «vendida» hasta el siguiente surtido) y nunca las que da la historia. Dos huecos baratos, dos medios y uno de los caros, si los hay.
	 * @param {function(number):boolean} tengo ¿ya la tiene?
	 */
	surtido: function(npc, v, catalogo, tengo) {
		var E = Game.Economia, serie = E.serie(npc, v), t = v.tiendas[npc] || {}, vendidas = t.s === serie ? t.ids || [] : [], sets = E.SETS[npc] || [], l, out = [], i;
		var orden = function(id) {   // reparto fijo según tienda, serie y carta
			var h = 2166136261, s = npc + serie + ":" + id, k;
			for (k = 0; k < s.length; k++) h = Math.imul ? Math.imul(h ^ s.charCodeAt(k), 16777619) : ((h ^ s.charCodeAt(k)) * 16777) | 0;
			return h >>> 0;
		};
		l = catalogo.filter(function(c) {
			return sets.indexOf(c.set) >= 0 && E.seVende(c) && Game.cartaDisponible(c.id) && (vendidas.indexOf(c.id) >= 0 || !tengo(c.id));
		}).map(function(c) { return {id: c.id, rareza: c.rarity, precio: E.precio(c.rarity), vendida: vendidas.indexOf(c.id) >= 0, o: orden(c.id)}; });
		l.sort(function(a, b) { return a.o - b.o; });
		var toma = function(min, max) {
			for (i = 0; i < l.length; i++) if (l[i].rareza >= min && l[i].rareza <= max && out.indexOf(l[i]) < 0) { out.push(l[i]); return; }
		};
		[[1, 1], [1, 2], [2, 3], [3, 4], [4, 4]].slice(0, Game.ECONOMIA.tienda.huecos).forEach(function(x) { toma(x[0], x[1]); });
		while (out.length < Game.ECONOMIA.tienda.huecos && out.length < l.length) toma(1, 7);
		l.forEach(function(x) { if (x.vendida && out.indexOf(x) < 0) out[out.length - 1] = x; });
		return out.sort(function(a, b) { return a.precio - b.precio || a.id - b.id; }).map(function(x) { return {id: x.id, rareza: x.rareza, precio: x.precio, vendida: x.vendida}; });
	},
	/** Cobra una carta del surtido. @return {string} "" si se pudo; si no, el motivo */
	comprar: function(npc, id, v, catalogo, tengo) {
		var E = Game.Economia, c = E.surtido(npc, v, catalogo, tengo).filter(function(x) { return x.id === id; })[0], serie = E.serie(npc, v), t;
		if (!c || c.vendida || tengo(id)) return "Esa carta ya no está a la venta.";
		if (v.nudos < c.precio) return "Te faltan " + E.cr(c.precio - v.nudos) + ".";
		v.nudos -= c.precio;
		t = v.tiendas[npc] || (v.tiendas[npc] = {});
		if (t.s !== serie) { t.s = serie; t.ids = []; }
		t.ids.push(id);
		return "";
	},
	/** Renueva el surtido pagando. @return {boolean} */
	renovar: function(npc, v) {
		var p = Game.ECONOMIA.tienda.renovar_a_mano, t;
		if (v.nudos < p) return false;
		v.nudos -= p;
		t = v.tiendas[npc] || (v.tiendas[npc] = {});
		t.m = (t.m || 0) + 1;
		return true;
	}
};
