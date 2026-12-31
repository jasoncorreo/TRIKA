"use strict";

/**
 * MERCADERES DE PASO (Yei, 30-dic-2026): sin tienda fija. De vez en cuando aparecen en un lugar ya superado, se quedan unas victorias y se van. Datos en
 * Game.AVENTURA_MERCADERES (js/datos/aventura.js) y Game.CHISMES (aventura/chismes.json). Todo puro: `v` = guardado de Aventura.
 *   Tik y Tok     venden pistas de la historia, secretos y chismes; lo comprado se relee en el Diario (v.chismes)
 *   Quincy Tack   el único que vende mapas del tesoro, y en cada visita trae una pieza que no tiene nadie más
 * Reglas: se cuenta en victorias, nunca en días reales. La historia no los exige, se ve qué se compra antes de pagar, y nada da ventaja en un duelo.
 * Guardado: v.mercaderes {id: {g: victorias al irse, s: victoria del último sorteo, n: visitas, nodo: dónde está o "", hasta: victoria en que se va, v: 1 si
 * ya se le visitó esta vez, a: adorno que trae}}, v.chismes [ids]. En otra travesía se van, pero lo comprado se queda.
 */
Game.Mercaderes = {
	de: function(id) { return Object.prototype.hasOwnProperty.call(Game.AVENTURA_MERCADERES, id) ? Game.AVENTURA_MERCADERES[id] : null; },
	ids: function() { return Object.keys(Game.AVENTURA_MERCADERES); },
	/** «Tik y Tok», «Quincy Tack»: el nombre del puesto. */
	nombre: function(npc) { var N = Game.NPCS[npc], c = N && N.con && Game.NPCS[N.con]; return N ? N.nombre + (c ? " y " + c.nombre : "") : ""; },
	/** Quien está ahora en ese lugar, o "". */
	en: function(nodo, v) { return Game.Mercaderes.ids().filter(function(id) { return v.mercaderes[id] && v.mercaderes[id].nodo === nodo; })[0] || ""; },
	visto: function(id, v) { return !!(v.mercaderes[id] && v.mercaderes[id].v); },
	/** Lo que la guía dice al verlo: su aviso, con el nombre del lugar. */
	aviso: function(id, v) { return Game.Mercaderes.de(id).aviso.replace("{lugar}", Game.Aventura.nodo(v.mercaderes[id].nodo).nombre); },
	/** Los que están en el mapa y todavía no se han visitado. */
	porVisitar: function(v) { var M = Game.Mercaderes; return M.ids().filter(function(id) { return v.mercaderes[id] && v.mercaderes[id].nodo && !M.visto(id, v); }); },
	/** Lugares donde puede ponerse: superados en esta travesía, a la vista y sin nadie más que venda, espere o cobre allí. */
	sitios: function(v) {
		var A = Game.Aventura;
		return A.todos().filter(function(q) {
			var n = A.nodo(q);
			return A.hecho(q, v) && !n.region && n.tipo !== "tesoro" && !n.tienda && !Game.Actividades.de(q) && !A.retador(q, v) && !Game.Mercaderes.en(q, v) && Game.Atlas.conocimiento(q, v) === "descubierto";
		});
	},
	/** ¿Trae algo que vender? */
	surtido: function(id, v) { return Game.Mercaderes.de(id).vende === "mapas" ? !!Game.Bazar.mapaNuevo(v) : Game.Mercaderes.noticias(id, v).length > 0; },
	/**
	 * Al abrir el mapa: se van los que ya cumplieron y, una vez por victoria nueva, se sortea si llega alguno. La primera vez llega seguro. Cambia `v`.
	 * @return {{cambia: boolean, llega: string[], van: string[]}}
	 */
	sortear: function(v) {
		var A = Game.Aventura, M = Game.Mercaderes, g = v.contadores.ganadas, o = {cambia: false, llega: [], van: []};
		M.ids().forEach(function(id) {
			var r = M.de(id), x = v.mercaderes[id] || {g: 0, s: -1, n: 0, nodo: "", hasta: 0, v: 0, a: ""}, pasan, l;
			if (x.nodo) {
				if (g < x.hasta) return;
				x.nodo = ""; x.g = x.s = g;
				o.van.push(id);
				o.cambia = true;
				return;
			}
			pasan = g - x.g - r.cada;
			if (!A.hecho(r.tras, v) || g <= x.s || (x.n && pasan < 0) || !M.surtido(id, v) || !(l = M.sitios(v)).length) return;
			v.mercaderes[id] = x;
			x.s = g;
			o.cambia = true;
			if (x.n && A.azar() >= r.prob + r.suma * pasan) return;
			x.nodo = l[Math.min(l.length - 1, Math.floor(A.azar() * l.length))];
			x.hasta = g + r.queda;
			x.v = 0;
			x.a = M.pieza(id, x.n, v);
			x.n++;
			o.llega.push(id);
		});
		return o;
	},
	/** El adorno que trae en esta visita: el primero de los suyos que no se tiene, empezando cada vez por uno distinto. */
	pieza: function(id, n, v) {
		var l = Game.BAZAR.adornos.filter(function(a) { return a.tiendas && a.tiendas.indexOf(id) >= 0; }).map(function(a) { return a.id; }), i, k;
		for (i = 0; i < l.length; i++) { k = l[(n + i) % l.length]; if (v.adornos.indexOf(k) < 0) return k; }
		return "";
	},
	/** ¿Se le ofrece ese adorno? A quien tiene tienda fija, siempre; un mercader de paso trae solo uno. */
	trae: function(id, adorno, v) { return !Game.Mercaderes.de(id) || !!v.mercaderes[id] && v.mercaderes[id].a === adorno; },

	// ---------------------------------------------------------------- noticias de Tik y Tok
	buscar: function(id) { return Game.CHISMES.lista.filter(function(c) { return c.id === id; })[0] || null; },
	/** Noticias a la venta ahora: unas pocas de cada clase, de lo que ya se conoce y todavía sirve. Se ve el título y la clase antes de pagar. */
	noticias: function(id, v) {
		var r = Game.Mercaderes.de(id), D = Game.CHISMES, F = Game.Fichas, l = [];
		if (!r || r.vende !== "noticias") return l;
		Object.keys(D.clases).forEach(function(k) {
			var c = D.clases[k];
			Game.Mercaderes.ordenar(D.lista, k, v).filter(function(x) {
				return x.clase === k && v.chismes.indexOf(x.id) < 0 && F.cumple(x.si, v) && !(x.hasta && F.cumple(x.hasta, v)) && !(x.hito && v.hitos.indexOf(x.hito) >= 0);
			}).slice(0, c.a_la_vez).forEach(function(x) { l.push({k: "chisme", id: x.id, clase: k, nombre: x.titulo, texto: c.nombre + ". " + c.texto, precio: c.precio}); });
		});
		return l;
	},
	/** Los informes de rivales empiezan por quien te toca ahora en el torneo y siguen por quien anda de paso; lo demás, en su orden. */
	ordenar: function(l, clase, v) {
		var x = v.actividad, toca, cerca;
		if (clase !== "rival") return l;
		toca = x && Game.Torneo.de(x.nodo) ? Game.Torneo.rival(x) : "";
		cerca = Game.DePaso.lista(v).map(function(p) { return p.npc; });
		return l.filter(function(c) { return c.npc === toca; }).concat(l.filter(function(c) { return c.npc !== toca && cerca.indexOf(c.npc) >= 0; }), l.filter(function(c) { return c.npc !== toca && cerca.indexOf(c.npc) < 0; }));
	},
	/** «Tik: … Tok: …» en HTML, con un título. */
	htmlVoces: function(titulo, texto) {
		var esc = Game.Tutorial.esc;
		return texto ? '<p class="av-reto av-prensa"><b>' + esc(titulo) + "</b>" + Game.Mercaderes.voces("tik", texto).map(function(p) { return "<br><i>" + esc(p[0]) + ":</i> " + esc(p[1]); }).join("") + "</p>" : "";
	},
	/** El informe comprado de un rival, para leerlo en su ficha antes del duelo. */
	htmlInforme: function(npc, v) {
		var l = Game.CHISMES.lista.filter(function(c) { return c.npc === npc && v.chismes.indexOf(c.id) >= 0; })[0];
		return l ? Game.Mercaderes.htmlVoces("Informe de rival", l.texto) : "";
	},
	/** Apunta una noticia pagada. Si cuenta una hazaña que la guía también sabe, ya no se la vende ella. */
	apuntar: function(id, v) {
		var x = Game.Mercaderes.buscar(id), h = x && x.hito && Game.Hitos.buscar(x.hito);
		if (!x || v.chismes.indexOf(id) >= 0) return;
		v.chismes.push(id);
		if (h && h.pista && v.pistas.indexOf(h.id) < 0) v.pistas.push(h.id);
	},
	/** «lo que dice Tik | lo que remata Tok» → [[quién, qué]]; con un solo tendero, una línea sin nombre. */
	voces: function(npc, texto) {
		var N = Game.NPCS[npc], l = String(texto || "").split(" | ");
		return l.length < 2 || !N || !N.con ? [["", l.join(" ")]] : [[N.nombre, l[0]], [Game.NPCS[N.con].nombre, l.slice(1).join(" ")]];
	},
	/** Noticias compradas, la última primero, para el Diario. */
	html: function(v) {
		var esc = Game.Tutorial.esc, M = Game.Mercaderes, l = v.chismes.map(M.buscar).filter(Boolean).reverse();
		if (!l.length) return "";
		return "<section><h3>Lo que cuentan " + esc(M.nombre("tik")) + '</h3><ul class="av-noticiero">' + l.map(function(x) {
			return "<li><b>" + esc(x.titulo) + "</b> <small>" + esc(Game.CHISMES.clases[x.clase].nombre) + "</small>" + M.voces("tik", x.texto).map(function(p) { return "<br>" + (p[0] ? "<i>" + esc(p[0]) + ":</i> " : "") + esc(p[1]); }).join("") + "</li>";
		}).join("") + "</ul></section>";
	}
};
