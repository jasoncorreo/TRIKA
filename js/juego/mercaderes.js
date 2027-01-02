"use strict";

/**
 * MERCADERES DE PASO (Yei, 30-dic-2026): sin tienda fija. De vez en cuando aparecen en un lugar ya superado, se quedan unas victorias y se van. Datos en
 * Game.AVENTURA_MERCADERES (js/datos/aventura.js) y Game.CHISMES (aventura/chismes.json). Todo puro: `v` = guardado de Aventura.
 *   Tik y Tok     venden pistas de la historia, secretos, informes y chismes; lo comprado se relee en el Diario (v.chismes)
 *                 (Yei, 31-dic-2026) el chisme de Tok sale al azar: a veces es un secreto de verdad y a veces se lo inventa (`falso`), y nadie avisa.
 *                 El paradero de Tik es caro: quien nombra (Moxy o Quincy) aparece de verdad en el lugar que dice. Uno por visita.
 *   Quincy Tack   el único que vende mapas del tesoro, y en cada visita trae una pieza que no tiene nadie más
 *   Celia         (Yei, 31-dic-2026) lee las cartas por unas coronas: la primera lectura es siempre la misma y se cuenta en una escena; las demás, al azar,
 *                 como un horóscopo (Game.LECTURAS, aventura/lecturas.json). No dan pistas ni ventajas. Guardado: v.lecturas [ids], con «destino» la primera
 *   Tabitha       (Yei, 1-ene-2027) costurera de cartas: repara las rotas, cuenta tu colección (js/juego/costura.js) y vende cajas, fundas, bordes y cubiertas
 * Reglas: se cuenta en victorias, nunca en días reales. La historia no los exige, se ve qué se compra antes de pagar, y nada da ventaja en un duelo.
 * Guardado: v.mercaderes {id: {g: victorias al irse, s: victoria del último sorteo, n: visitas, nodo: dónde está o "", hasta: victoria en que se va, v: 1 si
 * ya se le visitó esta vez, a: adorno que trae}}, v.chismes [ids]. En otra travesía se van, pero lo comprado se queda.
 */
Game.Mercaderes = {
	de: function(id) { return Object.prototype.hasOwnProperty.call(Game.AVENTURA_MERCADERES, id) ? Game.AVENTURA_MERCADERES[id] : null; },
	ids: function() { return Object.keys(Game.AVENTURA_MERCADERES); },
	/** «Tik y Tok», «Quincy Tack»: el nombre del puesto. */
	nombre: function(npc, v) { var N = Game.NPCS[npc], n = function(q) { return v ? Game.Nombres.de(q, v) : Game.NPCS[q].nombre; }; return N ? n(npc) + (N.con ? " y " + n(N.con) : "") : ""; },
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
	surtido: function(id, v) { return /^(lecturas|costura)$/.test(Game.Mercaderes.de(id).vende) ? true : Game.Mercaderes.de(id).vende === "mapas" ? !!Game.Bazar.mapaNuevo(v) : Game.Mercaderes.noticias(id, v).length > 0; },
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
			M.poner(id, v, l[Math.min(l.length - 1, Math.floor(A.azar() * l.length))]);
			o.llega.push(id);
		});
		return o;
	},
	/** Lo instala en ese lugar, con su pieza y sus victorias por delante. */
	poner: function(id, v, nodo) {
		var g = v.contadores.ganadas, x = v.mercaderes[id] || (v.mercaderes[id] = {g: g, s: g, n: 0, nodo: "", hasta: 0, v: 0, a: ""});
		x.nodo = nodo;
		x.hasta = g + Game.Mercaderes.de(id).queda;
		x.v = 0;
		delete x.p;
		x.a = Game.Mercaderes.pieza(id, x.n, v);
		x.n++;
	},
	/** El adorno que trae en esta visita: el primero de los suyos que no se tiene, empezando cada vez por uno distinto. */
	pieza: function(id, n, v) {
		if (Game.Mercaderes.de(id).vende === "costura") return "";   // lo lleva todo encima
		var l = Game.BAZAR.adornos.filter(function(a) { return a.tiendas && a.tiendas.indexOf(id) >= 0; }).map(function(a) { return a.id; }), i, k;
		for (i = 0; i < l.length; i++) { k = l[(n + i) % l.length]; if (v.adornos.indexOf(k) < 0) return k; }
		return "";
	},
	/** ¿Se le ofrece ese adorno? A quien tiene tienda fija, siempre; un mercader de paso trae solo uno, menos Tabitha, que lleva cien cajones. */
	trae: function(id, adorno, v) { var r = Game.Mercaderes.de(id); return !r || r.vende === "costura" || !!v.mercaderes[id] && v.mercaderes[id].a === adorno; },

	// ---------------------------------------------------------------- noticias de Tik y Tok
	buscar: function(id) { return Game.CHISMES.lista.filter(function(c) { return c.id === id; })[0] || null; },
	/** Noticias a la venta ahora: unas pocas de cada clase, de lo que ya se conoce y todavía sirve. Se ve el título y la clase antes de pagar. */
	noticias: function(id, v) {
		var r = Game.Mercaderes.de(id), D = Game.CHISMES, l = [];
		if (r && r.vende === "lecturas") return [{k: "lectura", id: "lectura", clase: "lectura", nombre: Game.LECTURAS.nombre, texto: Game.LECTURAS.texto, precio: Game.LECTURAS.precio}];
		if (r && r.vende === "costura") return Game.Costura.enVenta(v);
		if (!r || r.vende !== "noticias") return l;
		Object.keys(D.clases).forEach(function(k) {
			var c = D.clases[k];
			if (c.sorpresa) {   // no se elige: se paga y se escucha
				if (k === "paradero" ? Game.Mercaderes.errantes(id, v).length : Game.Mercaderes.rumores(v).length) l.push({k: "chisme", id: "*" + k, clase: k, nombre: c.nombre, texto: c.texto, precio: c.precio});
				return;
			}
			Game.Mercaderes.ordenar(D.lista, k, v).filter(function(x) {
				return x.clase === k && Game.Mercaderes.sirve(x, v);
			}).slice(0, c.a_la_vez).forEach(function(x) { l.push({k: "chisme", id: x.id, clase: k, nombre: x.titulo, texto: c.nombre + ". " + c.texto, precio: c.precio}); });
		});
		return l;
	},
	/** ¿Se puede contar ahora esa noticia? */
	sirve: function(x, v) { var F = Game.Fichas; return v.chismes.indexOf(x.id) < 0 && F.cumple(x.si, v) && !(x.hasta && F.cumple(x.hasta, v)) && !(x.hito && v.hitos.indexOf(x.hito) >= 0); },
	/** Chismes que Tok aún no te ha contado. */
	rumores: function(v) { return Game.CHISMES.lista.filter(function(x) { return x.clase === "chisme" && Game.Mercaderes.sirve(x, v); }); },
	/** Quién podría aparecer si Tik cuenta dónde para: [npc]. Ninguno si ya se le compró esta vez o si ya están todos a la vista. */
	errantes: function(id, v) {
		var M = Game.Mercaderes, A = Game.Aventura, x = v.mercaderes[id], l = [], q = v.mercaderes.quincy_tack;
		if (!x || x.p) return l;
		if (!v.visita && A.superado(Game.AVENTURA_VISITAS.doxy.tras, v) && A.sitiosVisita(v).length) l.push("doxy");
		if (!(q && q.nodo) && A.hecho(M.de("quincy_tack").tras, v) && M.surtido("quincy_tack", v) && M.sitios(v).length) l.push("quincy_tack");
		return l;
	},
	/** Lo que se oye al pagar una noticia: la aplica en `v` y devuelve «Tik | Tok». Las que no se eligen se sortean aquí. */
	contar: function(npc, id, v) {
		var M = Game.Mercaderes, A = Game.Aventura, D = Game.CHISMES, toma = function(l) { return l[Math.min(l.length - 1, Math.floor(A.azar() * l.length))]; }, l, q;
		if (id === "*paradero") {
			q = toma(M.errantes(npc, v));
			v.mercaderes[npc].p = 1;
			if (q === "doxy") A.ponerVisita("doxy", v);
			else M.poner(q, v, toma(M.sitios(v)));
			return D.paraderos[q].replace("{lugar}", A.nodo(q === "doxy" ? v.visita.nodo : v.mercaderes[q].nodo).nombre);
		}
		if (id === "*chisme") {
			l = A.azar() < D.clases.chisme.acierta ? D.lista.filter(function(x) { return x.clase === "secreto" && M.sirve(x, v); }) : [];
			id = toma(l.length ? l : M.rumores(v)).id;
		}
		M.apuntar(id, v);
		return M.buscar(id).texto;
	},
	// ---------------------------------------------------------------- lecturas de Celia
	lectura: function(id) { return Game.LECTURAS.lista.filter(function(x) { return x.id === id; })[0] || null; },
	/** Una lectura ya pagada: la apunta en `v`. La primera es «destino»; las demás, al azar y sin repetir hasta haberlas oído todas. @return {{t: string, destino: boolean}} */
	leer: function(v) {
		var A = Game.Aventura, L = Game.LECTURAS.lista, ult = v.lecturas[v.lecturas.length - 1], l, x;
		if (v.lecturas.indexOf("destino") < 0) { v.lecturas = ["destino"]; return {t: Game.LECTURAS.destino, destino: true}; }
		l = L.filter(function(q) { return v.lecturas.indexOf(q.id) < 0; });
		if (!l.length) { v.lecturas = ["destino"]; l = L.filter(function(q) { return q.id !== ult; }); }
		x = l[Math.min(l.length - 1, Math.floor(A.azar() * l.length))];
		v.lecturas.push(x.id);
		return {t: x.t, destino: false};
	},
	/** Para el Diario: la primera lectura y las tres últimas. */
	htmlLecturas: function(v) {
		var esc = Game.Tutorial.esc, l = v.lecturas.slice(1).slice(-3).reverse().map(Game.Mercaderes.lectura).filter(Boolean);
		if (!v.lecturas.length) return "";
		return "<section><h3>Lo que leyó Celia</h3><p>" + esc(Game.LECTURAS.destino) + "</p>" + (l.length ? '<ul class="av-noticiero">' + l.map(function(x) { return "<li>" + esc(x.t) + "</li>"; }).join("") + "</ul>" : "") + "</section>";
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
			return "<li><b>" + esc(x.titulo) + "</b>" + (/^(chisme|secreto)$/.test(x.clase) ? "" : " <small>" + esc(Game.CHISMES.clases[x.clase].nombre) + "</small>") + M.voces("tik", x.texto).map(function(p) { return "<br>" + (p[0] ? "<i>" + esc(p[0]) + ":</i> " : "") + esc(p[1]); }).join("") + "</li>";
		}).join("") + "</ul></section>";
	}
};
