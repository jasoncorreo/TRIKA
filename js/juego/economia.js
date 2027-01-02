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
	 * Coronas de una partida: {total: lo que se gana (> 0) o se pierde (< 0), mueve: lo que entra o sale de la cartera ahora, base, factor, estilo, perdonado,
	 * detalle: [[concepto, coronas]]}. `ganadas` = victorias que ya tenía contra ese rival (con garantía, las ganadas con garantía); `paso` = invocador de paso
	 * (no decrece). o = {practica: sin riesgo, garantia: coronas ya apartadas, saldo: lo que hay en la cartera}. Nunca se pierde más de lo que hay.
	 */
	premio: function(r, rango, ganadas, paso, o) {
		var E = Game.ECONOMIA, p = {base: 0, factor: 1, estilo: 0, total: 0, mueve: 0, perdonado: 0, garantia: 0, detalle: []}, n, suma = function(si, n, t) { if (si && n) { p.estilo += n; p.detalle.push([t, n]); } };
		o = o || {};
		p.garantia = o.garantia || 0;
		if (r.ganador < 0) {
			if (p.garantia) { p.total = -p.garantia; return p; }   // ya se había apartado al empezar
			n = o.practica ? 0 : E.derrota[rango];
			p.total = p.mueve = -Math.min(n, o.saldo === undefined ? n : o.saldo) || 0;
			p.perdonado = n + p.total;
			return p;
		}
		if (!r.ganador) { p.total = p.garantia ? 0 : E.empate; p.mueve = p.total + p.garantia; return p; }
		p.base = E.victoria_base[rango];
		if (paso) p.factor = E.de_paso.factor;
		else if (!ganadas && !p.garantia) p.factor = E.primera_victoria_multiplicador;
		else E.repeticion.forEach(function(x) { if (ganadas + 1 >= x.desde_victoria) p.factor = x.factor; });
		if (p.garantia) p.factor *= E.garantia_factor;
		n = Math.max(1, Math.ceil(p.base * p.factor));
		suma(r.motivo === "nexos", E.estilo.conquista_nexos, "por los Nexos");
		suma(r.motivo === "triada", E.estilo.triada_perfecta, "por la Tríada");
		suma(r.vidaFinal > 10, E.estilo.vida_mas_de_10, "con vida de sobra");
		suma(!r.exhumaciones, E.estilo.sin_exhumar, "sin exhumar");
		if (p.estilo > E.estilo.tope_por_partida) { p.estilo = E.estilo.tope_por_partida; p.detalle = [["por tu forma de jugar", p.estilo]]; }
		p.detalle.unshift([p.garantia ? "duelo con garantía" : !ganadas && !paso ? "primera victoria" : "victoria", n]);
		p.total = n + p.estilo;
		p.mueve = p.total + p.garantia;
		return p;
	},
	/** Lo que se puede ganar y perder en el siguiente duelo contra un rival, antes de aceptarlo: {gana, primera, pierde, garantia}. */
	condiciones: function(npc, v, practica, garantia) {
		var E = Game.Economia, N = Game.NPCS[npc], x = v.npcs[npc] || {}, paso = E.esPaso(npc) || !!practica, g = garantia ? E.garantiaDe(npc) : 0, ya = g ? x.p || 0 : x.v || 0;
		var p = function(q) { return E.premio({ganador: q, motivo: "", vidaFinal: 0, exhumaciones: 1}, N.rango, ya, paso, {practica: practica, garantia: g, saldo: v.nudos}).total; };
		return {gana: p(1), primera: !g && !ya && !paso, pierde: -p(-1) || 0, garantia: g};
	},

	/** Invocador de paso, genérico o del torneo: paga siempre lo mismo y no acepta duelos con garantía. */
	esPaso: function(npc) { return Game.DePaso.es(npc); },

	// ---------------------------------------------------------------- duelos con garantía, viajes y recuperación
	garantiaDe: function(npc) { var N = Game.NPCS[npc]; return (N && Game.ECONOMIA.garantia[N.rango]) || 0; },
	/** ¿Ese rival acepta ya un duelo con garantía? Lo abre la fama, no el dinero: hace falta haberle ganado y que se empiece a hablar de ti. */
	profesional: function(npc, v) { return !!Game.Economia.garantiaDe(npc) && !Game.Economia.esPaso(npc) && !Game.AVENTURA_VISITAS[npc] && !!(v.npcs[npc] && v.npcs[npc].v) && Game.Postura.fama(v) !== "novel"; },
	/** Aparta la garantía en `v` (se guarda con el duelo). @return {boolean} */
	reservar: function(nodo, npc, v) {
		var n = Game.Economia.garantiaDe(npc);
		if (v.apuesta || !Game.Economia.profesional(npc, v) || v.nudos < n) return false;
		v.nudos -= n;
		v.apuesta = {nodo: nodo, npc: npc, n: n};
		return true;
	},
	/** Devuelve la garantía de un duelo que no llegó a terminar. @return {number} coronas devueltas */
	devolver: function(v) {
		var n = v.apuesta ? v.apuesta.n : 0;
		v.nudos += n;
		v.apuesta = null;
		return n;
	},
	/**
	 * PASAJES (Yei, 31-dic-2026): Game.ECONOMIA.pasajes. Los pide la historia, se pagan una sola vez y volver es gratis. Nadie se queda atascado: siempre hay duelos
	 * que pagan, trabajo en Ferrum, cosas que vender (Game.Bazar.vendibles) y, si aun así no alcanza, un rescate (Game.Economia.rescate).
	 * Tramo que hay que pagar para llegar a un lugar: él mismo o, si está dentro de una región con pasaje, esa región.
	 */
	tramo: function(id) {
		var P = Game.ECONOMIA.pasajes, r = Game.Aventura.regionDe(id), m = r && Game.AVENTURA_REGIONES[r].mundo;
		return m && P[m] ? m : id;
	},
	/** Precio del pasaje de una región; 0 si no tiene, ya se pagó o ya se estuvo al otro lado (partidas anteriores al 31-dic-2026). */
	pasaje: function(id, v) {
		var A = Game.Aventura, P = Game.ECONOMIA.pasajes[id];
		if (!P || v.viajes.indexOf(id) >= 0 || v.previos.indexOf(id) >= 0 || A.ids(A.nodo(id).region).some(function(x) { return v.superados.indexOf(x) >= 0 || A.vista(A.nodo(x).escena, "antes", v); })) return 0;
		return P.precio;
	},
	/** El pasaje que la historia pide ahora mismo: {id, precio, escena...}, o null. */
	pasajePendiente: function(v) {
		var id = Object.keys(Game.ECONOMIA.pasajes).filter(function(x) { return Game.Economia.pasaje(x, v) && Game.Aventura.estado(x, v) === "abierto"; })[0];
		return id ? {id: id, precio: Game.ECONOMIA.pasajes[id].precio, escena: Game.ECONOMIA.pasajes[id].escena, asientos: Game.ECONOMIA.pasajes[id].asientos} : null;
	},
	/** ¿Alcanza? La bolsa del embaucador (v.bolsa) solo cuenta para un pasaje. */
	alcanza: function(id, v) { return v.nudos + (Game.ECONOMIA.pasajes[Game.Economia.tramo(id)] ? v.bolsa : 0) >= Game.Economia.viaje(id, v); },
	/** Escena del embaucador, o "": una sola vez, cuando el pasaje no alcanza y se acaban de perder varios duelos seguidos. */
	rescate: function(v) {
		var A = Game.Aventura, p = Game.Economia.pasajePendiente(v), P = p && Game.ECONOMIA.pasajes[p.id];
		if (!p || !A.vista(P.escena, "antes", v) || A.vista(P.rescate, "antes", v) || v.contadores.racha < P.derrotas || Game.Economia.alcanza(p.id, v)) return "";
		return Object.keys(v.billetes).some(function(t) { return Game.Bazar.destinos(t, v).some(function(x) { return Game.Economia.tramo(x) === p.id; }); }) ? "" : P.rescate;
	},
	/** Precio de la primera visita a un lugar; 0 si no cuesta o ya se pagó. Volver es siempre gratis. */
	viaje: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id), p = Game.ECONOMIA.viajes[id] || 0, t = Game.Economia.tramo(id);
		if (Game.ECONOMIA.pasajes[t]) return Game.Economia.pasaje(t, v);
		return !p || v.viajes.indexOf(id) >= 0 || A.superado(id, v) || v.previos.indexOf(id) >= 0 || A.vista(n.escena, "antes", v) ? 0 : p;
	},
	/** @return {boolean} true si se pagó el viaje */
	viajar: function(id, v) {
		var p = Game.Economia.viaje(id, v), t = Game.Economia.tramo(id);
		if (!p || !Game.Economia.alcanza(t, v)) return false;
		if (Game.ECONOMIA.pasajes[t]) { p = Math.max(0, p - v.bolsa); v.bolsa = 0; }   // primero, la bolsa: es para esto
		v.nudos -= p;
		v.viajes.push(t);
		return true;
	},
	/** ¿Hay trabajo? Solo para quien anda corto de coronas: es una ayuda, no una manera de enriquecerse. */
	hayTrabajo: function(npc, v) { return !!Game.ESCENAS["trabajo_" + npc] && v.nudos < Game.ECONOMIA.recuperacion.con_menos_de; },
	/** 12500 → «12 500 Cr». */
	cr: function(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0Cr"; },
	/** Cartas que da la historia: solo se ganan, no se venden. */
	soloSeGana: function(id) { var c = Game.CRIATURA_DE[id], k; for (k in Game.ECONOMIA.actividades) if (Game.ECONOMIA.actividades[k].torneo && Game.ECONOMIA.actividades[k].torneo.carta === id) return true; if (c) for (k in Game.CARTAS_HISTORIA) if (Game.CARTAS_HISTORIA[k][0] === c.id) return true; return false; },   // CARTAS_HISTORIA guarda la criatura, no la carta
	/**
	 * ¿Se vende en las tiendas? Las que van con un mazo (mientras Yei decide cómo se consigue un mazo entero) y, de las demás, solo las del reparto
	 * (Game.REPARTO.tienda): el resto se gana en duelos y eventos.
	 */
	seVende: function(c) { return !!Game.Economia.precio(c.rarity) && !Game.Economia.soloSeGana(c.id) && !Game.Costura.reservada(c.id) && (!!c.mazo || Game.REPARTO.tienda.indexOf(c.id) >= 0); },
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
		}).map(function(c) { return {id: c.id, rareza: c.rarity, precio: E.rebajado(npc, E.precio(c.rarity), v), vendida: vendidas.indexOf(c.id) >= 0, o: orden(c.id)}; });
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
		E.gastarRebaja(npc, v);
		return "";
	},
	/**
	 * REGATEO (Yei, 31-dic-2026; Game.ECONOMIA.regateo): solo con Nell y una vez entre victoria y victoria. Si sale, la próxima compra cuesta menos; si no, el
	 * precio se queda igual. Guardado en v.tiendas.nell: r = victorias + 1 en el último intento, d = 1 si hay una rebaja sin usar.
	 */
	puedeRegatear: function(npc, v) { var t = v.tiendas[npc] || {}; return Game.ECONOMIA.regateo.npc === npc && !t.d && t.r !== v.contadores.ganadas + 1; },
	/** @return {boolean} si aceptó */
	regatear: function(npc, v) {
		var t;
		if (!Game.Economia.puedeRegatear(npc, v)) return false;
		t = v.tiendas[npc] || (v.tiendas[npc] = {});
		t.r = v.contadores.ganadas + 1;
		t.d = Game.Aventura.azar() < Game.ECONOMIA.regateo.prob ? 1 : 0;
		return !!t.d;
	},
	rebajado: function(npc, precio, v) { return precio && v.tiendas[npc] && v.tiendas[npc].d && Game.ECONOMIA.regateo.npc === npc ? Math.max(1, Math.round(precio * (1 - Game.ECONOMIA.regateo.rebaja))) : precio; },
	gastarRebaja: function(npc, v) { if (v.tiendas[npc]) v.tiendas[npc].d = 0; },
	/** Lorne no soporta un hueco (Yei, 31-dic-2026): muy de vez en cuando regala otra carta barata al comprarle una. @return {number} su id, o 0 */
	simetria: function(npc, v, catalogo, tengo) {
		var E = Game.Economia, S = Game.ECONOMIA.simetria, c;
		if (S.npc !== npc || Game.Aventura.azar() >= S.prob) return 0;
		c = E.surtido(npc, v, catalogo, tengo).filter(function(x) { return !x.vendida && x.rareza <= S.rareza_max; })[0];
		if (!c) return 0;
		v.tiendas[npc].ids.push(c.id);
		return c.id;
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
