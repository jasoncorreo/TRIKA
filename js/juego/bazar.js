"use strict";

/**
 * BAZAR DE LA AVENTURA (30-dic-2026, pedido de Yei). Datos: Game.BAZAR (aventura/bazar.json). Todo puro: `v` = guardado de Aventura (Game.Aventura).
 *   mapas del tesoro  uno a la vez; solo los vende el buhonero de paso (js/juego/mercaderes.js); abren un lugar secreto (tipo "tesoro") donde espera Moxy para UN duelo
 *   Moxy errante      Game.AVENTURA_VISITAS (js/datos/aventura.js): aparece de vez en cuando en un lugar ya superado
 *   llaves            abren un lugar opcional | billetes: viaje rápido (tren, barco, barco volador) | adornos: solo cambian el dibujo (js/grafica/adornos.js)
 *   vitrina           una carta única (Muy rara) a la vista, la cosa más cara de la tienda | chatarra: el recuerdo de perder contra Moxy
 *   Álbum             Game.BAZAR.album: funciones (Crónica, Leyendas, familias y los libros de personajes y de Mentores, js/juego/fichas.js), páginas para más cartas y cajas de mazo («huecos»); lo usan Game.Album y Game.Mazos
 *   Penny Fairweather  vende todos los billetes (campo `taquilla` de un lugar, js/datos/aventura.js; 31-dic-2026)
 *   vender            adornos de tienda a mitad de precio y trastos; nunca cartas, objetos de encargos, mapas, llaves, billetes ni premios
 * Reglas: la historia principal solo pide pagar un pasaje (Game.Economia.pasaje), y nadie se queda atascado por dinero; nada de sobres ni azar pagado (se sabe qué se compra y qué se puede ganar); nada da ventaja en un duelo.
 * Guardado: v.adornos [ids], v.billetes {tipo: n}, v.compras [llaves], v.mapas [lugares conocidos], v.mapa (el que está sin resolver, o ""), v.mapasN,
 * v.album {f: [funciones], p: páginas, c: cajas de mazo}, v.mapaDesde y v.vitrina (victorias desde las que vuelve a haber uno), v.chatarra {id: n}. Todo se conserva en otra travesía.
 */
Game.Bazar = {
	MAX_BILLETES: 9,
	de: function(lista, id) { return (Game.BAZAR[lista] || []).filter(function(x) { return x.id === id; })[0] || null; },
	mapaDe: function(lugar) { return Game.BAZAR.mapas.filter(function(m) { return m.lugar === lugar; })[0] || null; },
	/** Reparto fijo (nada de sorteos): un número por texto. */
	hash: function(s) {
		var h = 2166136261, k;
		for (k = 0; k < s.length; k++) h = Math.imul ? Math.imul(h ^ s.charCodeAt(k), 16777619) : ((h ^ s.charCodeAt(k)) * 16777) | 0;
		return h >>> 0;
	},
	/** Guarda un adorno. @return {boolean} false si no existe o ya se tenía */
	dar: function(id, v) { if (!Game.Bazar.de("adornos", id) || v.adornos.indexOf(id) >= 0) return false; v.adornos.push(id); return true; },

	// ---------------------------------------------------------------- cartas únicas
	/** Cartas de una rareza que no tienen ya otro dueño (la historia, un rival o una hazaña), en orden fijo. */
	libres: function(rareza) {
		var R = Game.REPARTO, dadas = {}, k;
		for (k in R.rivales) R.rivales[k].forEach(function(x) { dadas[x[1]] = 1; });
		for (k in R.hazanas) dadas[R.hazanas[k]] = 1;
		return (Game.CARTAS || []).filter(function(c) { return c.rarity === rareza && !dadas[c.id] && !Game.Economia.soloSeGana(c.id) && !Game.Costura.reservada(c.id) && Game.cartaDisponible(c.id); })
			.map(function(c) { return {id: c.id, venta: Game.Economia.seVende(c) ? 1 : 0, o: Game.Bazar.hash("bazar" + c.id)}; })
			.sort(function(a, b) { return a.venta - b.venta || a.o - b.o; }).map(function(c) { return c.id; });   // primero las que no se pueden comprar
	},
	/** La carta única que enseña ahora esa tienda: {id, precio}, o null. La misma en todas, hasta que se compra. */
	vitrina: function(npc, v, tengo) {
		var V = Game.BAZAR.vitrina, id;
		if (V.tiendas.indexOf(npc) < 0 || v.contadores.ganadas < v.vitrina) return null;
		id = Game.Bazar.libres(V.rareza).filter(function(x) { return !tengo(x); })[0];
		return id ? {id: id, precio: V.precio} : null;
	},
	/** @return {number} id de la carta comprada; 0 si no se pudo */
	comprarVitrina: function(npc, v, tengo) {
		var x = Game.Bazar.vitrina(npc, v, tengo);
		if (!x || v.nudos < x.precio) return 0;
		v.nudos -= x.precio;
		v.vitrina = v.contadores.ganadas + Game.BAZAR.vitrina.cada;
		return x.id;
	},

	// ---------------------------------------------------------------- a la venta
	/** El mapa que se vende ahora (solo lo trae Quincy Tack: js/juego/mercaderes.js), o null: uno a la vez, y tras usar uno, `mapa.cada` victorias de espera. Primero, los de lugares que no se conocen. */
	mapaNuevo: function(v) {
		var M = Game.BAZAR.mapa, l;
		if (v.mapa || !Game.Aventura.cumple(M.abre, v) || v.contadores.ganadas < v.mapaDesde) return null;
		l = Game.BAZAR.mapas.filter(function(m) { return Game.Aventura.cumple(m.abre, v); });
		return l.filter(function(m) { return v.mapas.indexOf(m.lugar) < 0; })[0] || l[v.mapasN % l.length] || null;
	},
	/** Precio de la siguiente compra de algo que se repite: el último de la lista vale para todas las que vengan después (en los huecos, se acaban). */
	siguiente: function(que, n) { var p = Game.BAZAR.album[que].precios; return que === "paginas" ? p[Math.min(n, p.length - 1)] : p[n] || 0; },
	/** Lo del Álbum que vende esa tienda y aún no se tiene. */
	delAlbum: function(vende, v) {
		var D = Game.BAZAR.album, l = D.funciones.filter(function(x) { return vende(x) && v.album.f.indexOf(x.id) < 0 && Game.Aventura.cumple(x.abre, v); }).map(function(x) { return {k: "funcion", id: x.id, nombre: x.nombre, texto: x.texto, precio: x.precio}; });
		["paginas", "huecos"].forEach(function(q) {
			var n = v.album[q === "paginas" ? "p" : "c"], p = Game.Bazar.siguiente(q, n);
			if (vende(D[q]) && p && Game.Aventura.cumple(D[q].abre, v)) l.push({k: q, id: q, nombre: D[q].nombre, texto: D[q].texto, precio: p, hay: n});
		});
		return l;
	},
	/** Lo que vende esa tienda además de cartas: [{k: "chisme" | "lectura" | "coser" | "revision" | "funcion" | "paginas" | "huecos" | "mapa" | "llave" | "billete" | "adorno", id, nombre, texto, precio, tipo, hay}]. */
	enVenta: function(npc, v) {
		var B = Game.BAZAR, A = Game.Aventura, l = [], vende = function(x) { return !!x.tiendas && x.tiendas.indexOf(npc) >= 0; }, m = Game.Bazar.mapaNuevo(v), t, b;
		l = Game.Bazar.delAlbum(vende, v);
		if (m && vende(m)) l.push({k: "mapa", id: m.lugar, nombre: m.nombre, texto: m.texto, precio: B.mapa.precio});
		B.llaves.forEach(function(x) { if (vende(x) && v.compras.indexOf(x.id) < 0 && A.cumple(x.abre, v)) l.push({k: "llave", id: x.id, nombre: x.nombre, texto: x.texto, precio: x.precio}); });
		for (t in B.billetes) {
			b = B.billetes[t];
			if (vende(b)) l.push({k: "billete", id: t, nombre: b.nombre, texto: b.texto, precio: b.precio, hay: v.billetes[t] || 0, no: (v.billetes[t] || 0) >= Game.Bazar.MAX_BILLETES});
		}
		B.adornos.forEach(function(x) { if (vende(x) && Game.Mercaderes.trae(npc, x.id, v)) l.push({k: "adorno", id: x.id, tipo: x.tipo, nombre: x.nombre, texto: x.texto, precio: x.precio, tengo: v.adornos.indexOf(x.id) >= 0}); });
		l.forEach(function(x) { x.precio = Game.Economia.rebajado(npc, x.precio, v); });
		return Game.Mercaderes.noticias(npc, v).concat(l);
	},
	/** Compra una de esas cosas. @return {Object|null} lo comprado, o null si no se podía */
	comprar: function(npc, k, id, v) {
		var A = Game.Aventura, x = Game.Bazar.enVenta(npc, v).filter(function(q) { return q.k === k && q.id === id; })[0];
		if (!x || x.tengo || x.no || v.nudos < x.precio) return null;
		v.nudos -= x.precio;
		if (!/^(chisme|lectura|coser|revision)$/.test(k)) Game.Economia.gastarRebaja(npc, v);
		if (k === "adorno") v.adornos.push(id);
		else if (k === "billete") v.billetes[id] = (v.billetes[id] || 0) + 1;
		else if (k === "llave") v.compras.push(id);
		else if (k === "funcion") v.album.f.push(id);
		else if (k === "chisme") x.dice = Game.Mercaderes.contar(npc, id, v);
		else if (k === "lectura") { k = Game.Mercaderes.leer(v); x.dice = k.t; x.escena = k.destino ? "lectura" : ""; }
		else if (k === "coser") { v.rotas[id].e = 3; x.escena = "coser"; x.medallas = Game.Medallas.revisar(v); }   // el Álbum lo cambia la tienda
		else if (k === "revision") { k = Game.Costura.revisar(v); x.dice = k.dice; x.medallas = k.medallas; x.recuento = k.recuento; }
		else if (k === "paginas") v.album.p++;
		else if (k === "huecos") v.album.c++;
		else {
			if (v.mapas.indexOf(id) < 0) v.mapas.push(id);
			v.mapa = id;
			v.mapasN++;
			delete v.vistas[A.nodo(id).escena + ":antes"];   // otro mapa del mismo lugar: se cuenta otra vez el encuentro
		}
		return x;
	},

	// ---------------------------------------------------------------- vender
	/**
	 * Plato del día de la cocinera (Yei, 31-dic-2026): forma + ingrediente al azar y un remate que depende de cómo le va a quien juega. Raro, nunca asqueroso.
	 * Solo es una frase: no se compra ni hace nada.
	 */
	plato: function(npc, v) {
		var P = Game.BAZAR.platos, toma = function(l) { return l[Math.min(l.length - 1, Math.floor(Game.Aventura.azar() * l.length))]; }, r;
		if (P.npc !== npc) return "";
		r = v.contadores.racha > 0 ? "perdiendo" : v.nudos < Game.ECONOMIA.recuperacion.con_menos_de ? "sin_coronas" : Game.Aventura.esNoche([20, 6]) ? "noche" : "siempre";
		return "Hoy hay " + toma(P.formas) + " " + toma(P.ingredientes) + ". " + toma(P.remates[r]);
	},
	/** Lo que una tienda te compra: [{k: "adorno" | "trasto", id, nombre, texto, precio, hay}]. Lo ganado como premio (sin precio de tienda) no se vende. */
	vendibles: function(v) {
		var B = Game.BAZAR, V = B.venta;
		return B.chatarra.filter(function(x) { return v.chatarra[x.id]; }).map(function(x) { return {k: "trasto", id: x.id, nombre: x.nombre, texto: x.texto, precio: V.trasto, hay: v.chatarra[x.id]}; })
			.concat(B.adornos.filter(function(x) { return x.tiendas && x.precio && v.adornos.indexOf(x.id) >= 0; }).map(function(x) { return {k: "adorno", id: x.id, tipo: x.tipo, nombre: x.nombre, texto: x.texto, precio: Math.floor(x.precio * V.factor), hay: 1}; }));
	},
	/** Vende uno. @return {Object|null} lo vendido */
	vender: function(k, id, v) {
		var x = Game.Bazar.vendibles(v).filter(function(q) { return q.k === k && q.id === id; })[0];
		if (!x) return null;
		if (k === "trasto") { if (!--v.chatarra[id]) delete v.chatarra[id]; }
		else {
			if (Game.Adornos && Game.Adornos.elegido(x.tipo) === id) Game.Adornos.poner(id, v.adornos);   // se lo quita antes
			v.adornos.splice(v.adornos.indexOf(id), 1);
		}
		v.nudos += x.precio;
		return x;
	},

	// ---------------------------------------------------------------- billetes
	/** Lugares a los que lleva ese billete ahora mismo: descubiertos, que se pueden pisar, y no donde ya estás. */
	destinos: function(tipo, v) {
		var A = Game.Aventura, b = Game.BAZAR.billetes[tipo];
		if (!b) return [];
		return A.todos().filter(function(id) {
			return id !== v.lugar && !A.nodo(id).region && (!b.red.length || b.red.indexOf(id) >= 0) && /superado|abierto/.test(A.estado(id, v)) && Game.Atlas.conocimiento(id, v) === "descubierto";
		});
	},
	/** Gasta un billete y te deja allí; el primer viaje de pago va incluido. @return {boolean} */
	viajar: function(tipo, id, v) {
		if (!v.billetes[tipo] || Game.Bazar.destinos(tipo, v).indexOf(id) < 0) return false;
		if (Game.Economia.viaje(id, v)) { v.viajes.push(Game.Economia.tramo(id)); v.bolsa = 0; }
		if (!--v.billetes[tipo]) delete v.billetes[tipo];
		v.lugar = id;
		return true;
	},
	/** Billetes que tienes y llegan a ese lugar. */
	billetesPara: function(id, v) { return Object.keys(Game.BAZAR.billetes).filter(function(t) { return v.billetes[t] && Game.Bazar.destinos(t, v).indexOf(id) >= 0; }); },

	// ---------------------------------------------------------------- Moxy
	/**
	 * Lo que pasa tras un duelo decidido contra Moxy, donde sea. Si ganas, siempre una carta Rara y, mientras queden, un adorno que no se vende; si pierdes, un
	 * trasto. El lugar del tesoro queda visto y se puede volver a comprar un mapa más adelante. Cambia `v`. @return {{gana, carta, adorno, chatarra, nudos}}
	 */
	encuentro: function(r, v) {
		var A = Game.Aventura, B = Game.BAZAR, n = A.nodo(r.nodo), x = v.visitas[r.npc] || (v.visitas[r.npc] = {g: 0, s: 0, n: 0}), o = {gana: r.ganador > 0, carta: null, adorno: null, chatarra: null, nudos: 0}, id;
		if (n.tipo === "tesoro") {
			if (v.superados.indexOf(r.nodo) < 0) v.superados.push(r.nodo);
			v.mapa = "";
			v.mapaDesde = v.contadores.ganadas + B.mapa.cada;
		} else {
			v.visita = null;
			x.g = x.s = v.contadores.ganadas;
		}
		if (o.gana) {
			id = Game.Bazar.libres(4).filter(function(c) { return !/^(obtenida|rota)$/.test(Game.Album.estado(c)); })[0];
			o.carta = id ? A.entregar(id, "Duelo: " + A.npc(r.npc).nombre) : null;
			if (!o.carta) { o.nudos = B.moxy.coronas; v.nudos += o.nudos; }
			id = B.moxy.adornos.filter(function(a) { return v.adornos.indexOf(a) < 0; })[0];
			if (id && Game.Bazar.dar(id, v)) o.adorno = Game.Bazar.de("adornos", id);
		} else {
			o.chatarra = B.chatarra[x.n % B.chatarra.length];
			v.chatarra[o.chatarra.id] = (v.chatarra[o.chatarra.id] || 0) + 1;
		}
		x.n++;
		return o;
	}
};
