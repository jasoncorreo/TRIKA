"use strict";

/**
 * BANCO DE PRUEBAS (pedido de Yei, 1-ene-2027): la lógica de las herramientas de Pruebas. La pantalla está en js/interfaz/banco_ui.js.
 *
 * DATOS DE PRUEBA. Antes del primer cambio se aparta una copia de la partida de quien prueba (CLAVES) en «trika.pruebas»; desde ahí todo —el mapa, el Álbum, las
 * tiendas— trabaja con datos de prueba, que se ven fuera del banco como los de siempre. `volver` recupera la partida tal como estaba. Los mazos, los bonos, las
 * opciones y el historial no se tocan. Mientras hay datos de prueba en uso, ninguna partida entra en el historial ni se envía: no serviría para medir.
 * Los duelos de prueba (Game.Trama.probar) no guardan nada, con o sin datos de prueba.
 * `v` es siempre el guardado de la Historia (js/juego/aventura.js).
 */
Game.Banco = {
	CLAVE: "trika.pruebas",
	CLAVES: ["trika.aventura", "trika.album", "trika.progreso", "trika.aprende", "trika.adornos", "trika.consejos", "trika.globos", "trika.desbloquearTodo", "trika.mazos", "trika.mazoActivo"],
	TODO_EL_DINERO: 99999,
	abierto: false,   // ya se puso la contraseña en esta visita: un duelo de prueba puede volver al banco sin pedirla otra vez
	auto: false,      // la IA juega también por la persona

	// ---------------------------------------------------------------- la partida de verdad
	activo: function() { try { return !!window.localStorage.getItem(Game.Banco.CLAVE); } catch (e) { return false; } },
	/** Aparta la partida de verdad (una sola vez). @return {boolean} false si no hay sitio para la copia: entonces no se cambia nada */
	apartar: function() {
		var B = Game.Banco, c = {};
		if (B.activo()) return true;
		try {
			B.CLAVES.forEach(function(k) { c[k] = window.localStorage.getItem(k); });
			window.localStorage.setItem(B.CLAVE, JSON.stringify({t: Date.now(), c: c}));
		} catch (e) { return false; }
		return true;
	},
	/** Recupera la partida apartada y tira los datos de prueba. */
	volver: function() {
		var B = Game.Banco, r = null;
		try { r = JSON.parse(window.localStorage.getItem(B.CLAVE) || "null"); } catch (e) { r = null; }
		if (!r || !r.c) return false;
		try {
			// una copia hecha antes de que existiera esa clave no dice nada de ella: no se toca
			B.CLAVES.forEach(function(k) { if (typeof r.c[k] === "string") window.localStorage.setItem(k, r.c[k]); else if (k in r.c) window.localStorage.removeItem(k); });
			window.localStorage.removeItem(B.CLAVE);
		} catch (e2) { return false; }
		B.alDia();
		return true;
	},
	/** Lo que se ve fuera (adornos puestos, partida en curso) vuelve a leer lo guardado. */
	alDia: function() { Game.Aventura.salir(); Game.Adornos.cargar(); if (Game.Progreso.partida && Game.enMenu) Game.Progreso.partida = null; },
	/** Cambia el guardado de la Historia. f(v) puede devolver algo; si no, `true`. @return {*} false si no se pudo apartar la partida */
	cambiar: function(f) {
		var v, r;
		if (!Game.Banco.apartar()) return false;
		v = Game.Aventura.leer();
		r = f(v);
		Game.Aventura.guardar(v);
		return r === undefined ? true : r;
	},

	// ---------------------------------------------------------------- dinero, Álbum y premios
	/** Pone el saldo (o, con `suma`, lo cambia). */
	coronas: function(n, suma) { return Game.Banco.cambiar(function(v) { v.nudos = Math.max(0, Math.min(Game.Banco.TODO_EL_DINERO, suma ? v.nudos + n : n)); }); },
	/** Todas las cartas que puede tener una persona (hasta la rareza que se enseña), con sitio para todas, y todo lo que se le puede añadir al Álbum. */
	album: function() {
		if (!Game.Banco.apartar()) return false;
		Game.Banco.llenar();
		return Game.Banco.cambiar(function(v) { v.album.f = Game.BAZAR.album.funciones.map(function(x) { return x.id; }); });
	},
	/** Todas las cartas que se pueden nombrar, con sitio de sobra. Solo toca el Álbum. */
	llenar: function() {
		var A = Game.Album, d = A.leer(), n = 0, ahora = Date.now();
		Game.CARTAS.forEach(function(c) {
			if (!Game.cartaDisponible(c.id) || (c.rarity || 1) > Game.RAREZA_VISIBLE) return;
			A.poner.obtener(d, c.id, ahora);
			delete d.cartas[c.id].nueva;
			n++;
		});
		d.sitio = Math.max(d.sitio, n + 100);
		A.guardar(d);
	},
	/** Las cartas que guardan los rivales y los entrenadores, con quién las dio anotado. */
	confiar: function() {
		var A = Game.Album, d = A.leer(), ahora = Date.now();
		Object.keys(Game.NPCS).forEach(function(q) {
			Game.Aventura.guarda(q).forEach(function(x) { if (A.carta(x[1]) && A.carta(x[1]).rarity <= Game.RAREZA_VISIBLE) { A.poner.obtener(d, x[1], ahora); d.cartas[x[1]].o = d.cartas[x[1]].o || "Duelo: " + Game.Aventura.npc(q).nombre; } });
		});
		d.sitio = Math.max(d.sitio, Object.keys(d.cartas).length + 100);
		A.guardar(d);
	},
	/** Trofeos, adornos, álbumes, mapas, llaves, billetes, recuerdos, hazañas, títulos y las cartas de los rivales. */
	premios: function() {
		if (!Game.Banco.apartar()) return false;
		Game.Banco.confiar();
		return Game.Banco.cambiar(function(v) {
			var B = Game.BAZAR, id = function(x) { return x.id; }, k;
			v.codice = Game.CODICE.map(id);
			v.adornos = B.adornos.map(id);
			v.compras = B.llaves.map(id);
			v.mapas = B.mapas.map(function(m) { return m.lugar; });
			for (k in B.billetes) v.billetes[k] = Game.Bazar.MAX_BILLETES;
			B.chatarra.forEach(function(x) { v.chatarra[x.id] = v.chatarra[x.id] || 1; });
			v.album.f = B.album.funciones.map(id);
			v.album.c = B.album.huecos.precios.length;
			Game.MEDALLAS.forEach(function(m) { v.medallas[m.id] = 3; });
			Game.HITOS.forEach(function(h) { if (v.hitos.indexOf(h.id) < 0) Game.Hitos.conceder(h, v); });
			for (k in Game.ECONOMIA.actividades) if (Game.ECONOMIA.actividades[k].titulo && v.titulos.indexOf(Game.ECONOMIA.actividades[k].titulo) < 0) v.titulos.push(Game.ECONOMIA.actividades[k].titulo);
			Game.Banco.conocer(v);
		});
	},
	/** Se conoce a todo el mundo, por su nombre y con su historia entera. */
	conocer: function(v) {
		var pon = function(l, x) { if (l.indexOf(x) < 0) l.push(x); }, libro;
		Object.keys(Game.NPCS).forEach(function(q) { Game.Nombres.conocer(q, v); });
		Object.keys(Game.VOCES_ANONIMAS).forEach(function(q) { Game.Nombres.aprender(q, v); });
		for (libro in Game.Fichas.LIBROS) Game.FICHAS[libro].forEach(function(x) {
			var k = libro + "." + x.id;
			pon(v.fichas, k);
			if (x.nombre_si) pon(v.fichas, k + ".nombre");
			x.paginas.forEach(function(p, i) { pon(v.fichas, k + "." + i); });
		});
	},
	conocerTodos: function() { return Game.Banco.cambiar(Game.Banco.conocer); },
	/** Todas las lecciones de Aprende TRIKA hechas. */
	lecciones: function() {
		var l = [], i;
		if (!Game.Banco.apartar()) return false;
		for (i = 1; i <= Game.Tutorial.total(); i++) l.push(i);
		Game.Tutorial.guardarProgreso({hechas: l, saltadas: []});
		return true;
	},
	/** Todo como el primer día (récord, lecciones, Historia y Álbum) o, con `historia`, solo la Historia. */
	reiniciar: function(historia) {
		if (!Game.Banco.apartar()) return false;
		if (historia) Game.Aventura.borrar();
		else {
			Game.Progreso.borrar();
			try { ["trika.adornos", "trika.consejos", "trika.globos", "trika.desbloquearTodo"].forEach(function(k) { window.localStorage.removeItem(k); }); } catch (e) { /* nada */ }
		}
		Game.Banco.alDia();
		return true;
	},

	// ---------------------------------------------------------------- mapa e historia
	/** Todo el mapa a la vista y todos los lugares abiertos, con su historia por vivir. */
	mapa: function() {
		return Game.Banco.cambiar(function(v) {
			var A = Game.Aventura, T = Game.Atlas, todos = A.todos();
			v.previos = todos.filter(function(id) { return A.nodo(id).tipo !== "tesoro"; });
			v.hitos = Game.HITOS.map(function(h) { return h.id; });
			v.mapas = Game.BAZAR.mapas.map(function(m) { return m.lugar; });
			v.compras = Game.BAZAR.llaves.map(function(x) { return x.id; });
			v.llaves = Object.keys(Game.AVENTURA_LLAVES);
			v.pasos = T.regiones().reduce(function(l, r) { return l.concat(T.cortesDe(r).map(function(x) { return x.c.id; })); }, []);
			v.zonas = todos.filter(function(id) { return A.nodo(id).zona; });
			v.sellos = todos.reduce(function(l, id) { return l.concat(A.nodo(id).sellos || []); }, []);
			v.viajes = Object.keys(Game.ECONOMIA.viajes).concat(Object.keys(Game.ECONOMIA.pasajes));
			v.descubiertos = todos;
			v.nuevos = [];
			v.mano = v.mano || "abierta";
			v.vistas["prologo:antes"] = v.vistas["prologo:antes"] || 1;
		});
	},
	/** Victorias de golpe: las tiendas renuevan, los mercaderes van y vienen y la Copa vuelve a abrir. */
	victorias: function(n) { return Game.Banco.cambiar(function(v) { v.contadores.ganadas += n; v.contadores.jugadas += n; }); },
	/** Lugar de cada capítulo: [{n, id, nombre}], en orden. */
	capitulos: function() {
		var A = Game.Aventura;
		return A.todos().filter(function(id) { return A.nodo(id).capitulo; }).map(function(id) { return {n: A.nodo(id).capitulo, id: id, nombre: A.nodo(id).nombre}; }).sort(function(a, b) { return a.n - b.n; });
	},
	/**
	 * La Historia desde cero hasta las puertas del capítulo `n`, como si se hubiera jugado y ganado todo (con 99, hasta el final de la temporada). Se cuentan de verdad
	 * todas las escenas, así que llegan también las cartas, las coronas, las hazañas y las decisiones. mano: "abierta" | "cerrada". El dinero y los adornos que
	 * ya hubiera en los datos de prueba se conservan. @return {string|boolean} el lugar donde queda
	 */
	saltar: function(n, mano) {
		var A = Game.Aventura, B = Game.Banco, x, v, p, id, pasos = 0, caps = B.capitulos(), meta = caps.filter(function(c) { return c.n === n; })[0];
		if (!B.apartar()) return false;
		x = A.leer();
		A.guardar(A.vacio());
		while ((p = A.escenaPendiente(A.leer()))) B.contar(p, mano);
		for (; pasos < 300; pasos++) {
			v = A.leer();
			if (meta && /abierto/.test(A.estado(meta.id, v))) break;
			id = B.siguiente(v, caps);
			if (!id) break;
			if ((p = Game.Economia.viaje(id, v))) { v.nudos = Math.max(v.nudos, p); Game.Economia.viajar(id, v); A.guardar(v); }
			p = A.seccionDe(id, v);
			if (p) { p = B.contar({escena: A.nodo(id).escena, sec: p, nodo: id, npc: A.npcDe(id, v)}, mano); if (p.duelo) B.ganar(id, p.duelo, mano); }
			else B.ganar(id, A.npcDe(id, v), mano);
		}
		v = A.leer();
		v.nudos = Math.max(v.nudos, x.nudos);
		["adornos", "codice", "fichas"].forEach(function(k) { x[k].forEach(function(y) { if (v[k].indexOf(y) < 0) v[k].push(y); }); });
		x.album.f.forEach(function(y) { if (v.album.f.indexOf(y) < 0) v.album.f.push(y); });
		v.album.p = Math.max(v.album.p, x.album.p); v.album.c = Math.max(v.album.c, x.album.c);
		id = meta ? meta.id : v.lugar;
		if (A.regionDe(id) || !A.nodo(id).region) v.lugar = id;
		A.guardar(v);
		B.alDia();
		return id;
	},
	/** El lugar abierto por el que sigue la historia: el del capítulo más bajo y, si no hay ninguno, el primero que se pueda jugar. */
	siguiente: function(v, caps) {
		var A = Game.Aventura, abierto = function(id) { return A.estado(id, v) === "abierto" && !A.nodo(id).region && !Game.Actividades.de(id); };
		var l = caps.filter(function(c) { return abierto(c.id); });
		return l.length ? l[0].id : A.todos().filter(abierto)[0] || "";
	},
	/** Cuenta una escena sin pantalla; en las elecciones, la respuesta de esa mano si la hay. */
	contar: function(o, mano) {
		var N = Game.Novela, S = N.crear(o.escena, o.sec, Game.Aventura.leer(), o), p, i = 0;
		while (S && i++ < 3000) {
			p = N.avanzar(S);
			if (p.tipo === "fin") { N.confirmar(S); return p; }
			if (p.tipo === "elige") N.elegir(S, Math.max(0, p.op.l.map(function(x) { return x.m; }).indexOf(mano || "abierta")));
		}
		return {tipo: "fin", duelo: "", tienda: "", ir: ""};
	},
	/** Da por jugado un duelo de la Historia con el final que toca (en la derrota programada, perder) y cuenta lo que venga después. */
	ganar: function(id, npc, mano) {
		var A = Game.Aventura, v = A.leer(), p;
		v.lugar = id;
		A.guardar(v);
		A.actual = id; A.rival = npc;
		Game.Trama.preparar(Game.Trama.de(id, npc, v));
		A.alTerminar({nodo: id, npc: npc, ganador: Game.Trama.modo === "imposible" ? -1 : 1, motivo: "vida", turnosPropios: 14, segundosActivos: 900, vidaFinal: 8, exhumaciones: 1});
		A.salir();
		while ((p = A.escenaPendiente(A.leer()))) { p = [p, Game.Banco.contar(p, mano)]; if (p[1].duelo) { Game.Banco.ganar(p[0].nodo, p[1].duelo, mano); return; } }
	},

	// ---------------------------------------------------------------- eventos
	/** Deja hecho un lugar y todo lo que pide, con sus escenas vistas, sin repartir nada: lo justo para que un evento pueda ocurrir. */
	hacer: function(id, v) {
		var A = Game.Aventura, B = Game.Banco, n = A.nodo(id);
		if (!n || v.superados.indexOf(id) >= 0) return;
		(n.requiere || []).forEach(function(x) { B.hacer(x, v); });
		if (n.region) { A.ids(n.region).forEach(function(x) { if (A.nodo(x).capitulo || x === Game.AVENTURA_REGIONES[n.region].fin) B.hacer(x, v); }); return; }
		["antes", "victoria"].forEach(function(s) { v.vistas[n.escena + ":" + s] = v.vistas[n.escena + ":" + s] || 1; });
		v.superados.push(id);
	},
	/** La historia, al menos hasta las puertas del capítulo `cap`. */
	hasta: function(cap, v) {
		v.vistas["prologo:antes"] = v.vistas["prologo:antes"] || 1;
		if (cap > 6 && v.hitos.indexOf("rumbo_a_ferrum") < 0) v.hitos.push("rumbo_a_ferrum");
		Game.Banco.capitulos().forEach(function(c) { if (c.n < cap) Game.Banco.hacer(c.id, v); });
		if (cap > 7 && v.viajes.indexOf("rayo") < 0) v.viajes.push("rayo");
		if (cap > 9 && !v.mano) v.mano = "abierta";
		Game.Atlas.revisar(v);
		v.nuevos = [];
	},
	/** Ferrum, otra vez por estrenar: sin pasaje pagado y sin nada hecho allí. */
	antesDeFerrum: function(v) {
		var A = Game.Aventura, fuera = A.ids("ferrum").concat("rayo"), sin = function(l) { return l.filter(function(x) { return fuera.indexOf(x) < 0; }); };
		Game.Banco.hasta(7, v);
		v.viajes = sin(v.viajes); v.previos = sin(v.previos); v.superados = sin(v.superados);
		fuera.forEach(function(id) { var e = A.nodo(id).escena; Object.keys(v.vistas).forEach(function(k) { if (e && k.indexOf(e + ":") === 0) delete v.vistas[k]; }); });
		["pasaje_ferrum", "embaucador"].forEach(function(e) { delete v.vistas[e + ":antes"]; });
		v.billetes = {}; v.bolsa = 0; v.pendiente = null; v.actividad = null;
		if (A.regionDe(v.lugar) === "ferrum" || v.lugar === "rayo") v.lugar = Game.AVENTURA.INICIO;
		return "rayo";
	},
	/** El primer lugar del tesoro, ya resuelto: e 0 = su carta rota por encontrar; 1 = recogida; 2 = con su hebra. */
	rota: function(v, e) {
		var id = Object.keys(Game.COSTURA.rotas)[0], c;
		if (v.mapas.indexOf(id) < 0) v.mapas.push(id);
		if (v.mapa === id) v.mapa = "";
		if (v.superados.indexOf(id) < 0) v.superados.push(id);
		delete v.rotas[id];
		v.lugar = id;
		c = Game.Costura.carta(id, v);
		if (e && c) { v.rotas[id] = {c: c, e: e}; Game.Album.hallar(c, Date.now(), Game.Aventura.nodo(id).nombre); }
		return id;
	},
	/** Pone a un mercader en el mapa. Los demás visitantes se van: al empezar hay pocos lugares libres y, con varios eventos seguidos, no quedaría ninguno. */
	mercader: function(id) {
		return function(v) {
			var M = Game.Mercaderes, l, x = v.mercaderes[id], k;
			if (x && x.nodo) return x.nodo;
			for (k in v.mercaderes) if (v.mercaderes[k]) v.mercaderes[k].nodo = "";
			v.visita = null;
			l = M.sitios(v);
			if (!l.length) return "";
			M.poner(id, v, l[l.length - 1]);
			return v.mercaderes[id].nodo;
		};
	},
	/** Una ronda de la Copa, lista para jugar y sin pagar la inscripción. */
	copa: function(ronda) {
		return function(v) {
			v.copa.d = "";
			v.actividad = {nodo: "ferrum/coliseo", e: ronda, pago: 0, pat: 0, jug: ronda ? 1 : 0, s: Game.Torneo.sortear(), w: 0, l: 0, p: 0};
			return "ferrum/coliseo";
		};
	},
	/** La Copa recién ganada, a falta del veredicto; el Estandarte se vuelve a contar. */
	campeon: function(v) { v.actividad = null; v.copa.d = "campeon"; delete v.banderas.copa_estandarte; return "ferrum/coliseo"; },
	/** Eventos por grupos. cap: capítulo mínimo de la historia; f(v) cambia el guardado y devuelve el lugar del mapa donde mirar; hoja: panel del mapa que se abre. */
	eventos: function() {
		var B = Game.Banco, A = Game.Aventura, ir = function(id) { return function(v) { if (Game.Economia.viaje(id, v)) v.nudos = Math.max(v.nudos, 200); return id; }; };
		return [
			["El comienzo", [
				{id: "bienvenida", t: "La bienvenida a Auren", d: "La Historia desde cero, con sus murales, como la ve quien empieza.", f: function(v) { var n = A.vacio(), k; for (k in n) v[k] = n[k]; return Game.AVENTURA.INICIO; }}
			]],
			["Encuentros", [
				{id: "moxy", t: "Moxy, de paso", d: "Espera en un lugar ya superado. Se juega contra ella.", cap: 5, f: function(v) { v.visita = null; A.ponerVisita("doxy", v); return v.visita ? v.visita.nodo : ""; }},
				{id: "tesoro", t: "Un mapa del tesoro", d: "El primer lugar que marca el mapa. Alguien llegó antes.", cap: 5, f: function(v) { var m = Game.BAZAR.mapas[0].lugar; if (v.mapas.indexOf(m) < 0) v.mapas.push(m); v.mapa = m; v.mapaDesde = v.contadores.ganadas; if (A.regionDe(m) === "ferrum") B.hasta(8, v); return m; }},
				{id: "gemelas", t: "Tik y Tok", d: "Pistas, secretos y chismes.", cap: 5, f: B.mercader("tik")},
				{id: "quincy", t: "Quincy Tack", d: "El de los mapas.", cap: 5, f: B.mercader("quincy_tack")},
				{id: "celia", t: "Celia", d: "Lee las cartas.", cap: 5, f: B.mercader("celia")},
				{id: "tabitha", t: "Tabitha", d: "Cose cartas, las cuenta y vende cajas y fundas.", cap: 5, f: function(v) { v.nudos = Math.max(v.nudos, 500); return B.mercader("tabitha")(v); }},
				{id: "rota", t: "Una carta rota", d: "Detrás de la otra puerta de un lugar del tesoro.", cap: 5, f: function(v) { return B.rota(v, 0); }},
				{id: "coser", t: "Coser una carta", d: "Con la carta rota, su hebra y las coronas: falta Tabitha, que ya está en el mapa.", cap: 5, f: function(v) { B.rota(v, 2); v.nudos = Math.max(v.nudos, 500); return B.mercader("tabitha")(v); }},
				{id: "revision", t: "Tabitha cuenta tus cartas", d: "Con el Álbum lleno: dice qué tienes y entrega medallas.", cap: 5, f: function(v) { B.llenar(); v.revision = null; ["variedad", "ojo", "niveles"].forEach(function(m) { delete v.medallas[m]; }); v.nudos = Math.max(v.nudos, 500); return B.mercader("tabitha")(v); }},
				{id: "isla", t: "La isla de Chainbinder", d: "El camino ya descubierto, hasta él.", cap: 6, f: function(v) { if (v.hitos.indexOf("isla_revelada") < 0) v.hitos.push("isla_revelada"); return "isla"; }},
				{id: "capucha", t: "El hombre de la capucha", d: "Capítulo 11, con su escena entera.", cap: 11, f: function(v) { B.hacer("veneno", v); return "vuelta"; }}
			]],
			["Viajes y dinero", [
				{id: "pasaje", t: "El pasaje a Ferrum", d: "Penny, con dinero de sobra.", f: function(v) { v.nudos = Math.max(v.nudos, 100); return B.antesDeFerrum(v); }},
				{id: "embaucador", t: "Sin dinero para el pasaje", d: "Dos derrotas seguidas y cero coronas: sale Monty.", f: function(v) { var P = Game.ECONOMIA.pasajes.rayo, id = B.antesDeFerrum(v); v.nudos = 0; v.contadores.racha = P.derrotas; v.vistas[P.escena + ":antes"] = 1; return id; }},
				{id: "trabajo", t: "Trabajo en Ferrum", d: "Con pocas coronas, Edda Krell tiene algo que hacer.", cap: 8, f: function(v) { v.nudos = 0; return "ferrum/plaza"; }},
				{id: "vivero", t: "Expedición al vivero", d: "Con dinero para entrar.", cap: 6, f: function(v) { v.nudos = Math.max(v.nudos, 200); return "umbra/vivero"; }},
				{id: "astillero", t: "Expedición al astillero", d: "Con dinero para entrar.", cap: 9, f: function(v) { Game.Banco.hacer("ferrum/canales", v); v.nudos = Math.max(v.nudos, 200); return "ferrum/astillero"; }}
			]],
			["Coliseo", [
				{id: "inscripcion", t: "Inscribirse en la Copa", d: "Con dinero y fama suficientes.", cap: 9, f: function(v) { v.actividad = null; v.copa.hasta = 0; v.nudos = Math.max(v.nudos, 300); v.contadores.ganadas = Math.max(v.contadores.ganadas, 30); return "ferrum/coliseo"; }}
			].concat(Game.Torneo.RONDAS.map(function(t, i) { return {id: "ronda" + i, t: t, d: i === 3 ? "Contra la campeona." : "Al mejor de tres.", cap: 9, f: B.copa(i)}; }), [
				{id: "veredicto_fuera", t: "Odila: quedas fuera", d: "Lo que dice al perder la Copa.", cap: 9, f: function(v) { v.actividad = null; v.copa.d = "fuera"; return "ferrum/coliseo"; }},
				{id: "veredicto_campeon", t: "Odila: ganas la Copa", d: "Lo que dice al ganarla, con el grupo y el Estandarte.", cap: 9, f: B.campeon},
				{id: "grada_torre", t: "Cuartos, después de la torre", d: "En la grada ya no están todos.", cap: 11, f: function(v) { v.banderas.ivo = "perdido"; return B.copa(1)(v); }},
				{id: "grada_hoguera", t: "Cuartos, después de la hoguera", d: "La grada del final de la temporada.", cap: 11, f: function(v) { v.banderas.ivo = "con_maren"; return B.copa(1)(v); }},
				{id: "campeon_torre", t: "Ganas la Copa después de la torre", d: "Con el Estandarte ya en casa.", cap: 11, f: function(v) { v.banderas.ivo = "perdido"; return B.campeon(v); }}
			])],
			["Encargos y tablón", [
				{id: "tablon", t: "Tablón del Gremio", d: "Encargo del día y acertijos.", cap: 6, hoja: "tablon", f: ir(Game.ECONOMIA.tablon.lugares[0])}
			].concat(Game.ENCARGOS.reduce(function(l, e) {
				return l.concat([
					{id: "encargo_" + e.id, t: e.nombre, d: "El encargo, por empezar.", cap: 6, f: function(v) { delete v.banderas[e.id]; v.objetos = []; return e.abre; }},
					{id: "entrega_" + e.id, t: e.nombre + ": todo reunido", d: "Con los objetos, a falta de entregarlos.", cap: 6, f: function(v) { v.banderas[e.id] = "busca"; v.objetos = e.objetos.map(function(o) { return o.id; }); return e.abre; }}
				]);
			}, []))],
			["Finales", [
				{id: "cierre", t: "Cierre de la temporada", d: "Con todo superado, la última escena.", cap: 11, f: function(v) { ["ferrum/torre", "veneno", "vuelta"].forEach(function(id) { B.hacer(id, v); }); delete v.vistas["cierre_t1:antes"]; return "vuelta"; }}
			]]
		];
	},
	/** Prepara un evento. @return {{nodo: string, hoja: string}|null} adónde mirar en el mapa, o null si no se pudo */
	evento: function(id) {
		var B = Game.Banco, e = null, nodo;
		B.eventos().forEach(function(g) { g[1].forEach(function(x) { if (x.id === id) e = x; }); });
		if (!e) return null;
		nodo = B.cambiar(function(v) { if (e.cap) B.hasta(e.cap, v); v.pendiente = null; v.copa.d = ""; return e.f(v) || ""; });
		return nodo ? {nodo: nodo, hoja: e.hoja || ""} : null;
	},

	/**
	 * Lo último que ha entrado en el juego, con un botón para verlo: [[título, explicación, [[acción de la pantalla, su dato, texto, nota]]]]. Se cambia en cada entrega grande
	 * (pedido de Yei, 1-ene-2027): lo anterior ya tiene su sitio en las demás secciones. Cada acción la comprueba test/prueba_banco.js.
	 */
	/** El nombre de un objeto pintado (Game.MochilaUI.OBJETOS), como lo llama el juego. */
	nombreObjeto: function(id) {
		var B = Game.BAZAR, l = B.chatarra.concat(B.album.funciones, [].concat.apply([], Game.ENCARGOS.map(function(e) { return e.objetos; }))).filter(function(x) { return x.id === id; })[0], C = Game.CHISMES.clases;
		return l ? l.nombre : B.billetes[id] ? B.billetes[id].nombre : C[id] ? C[id].nombre : {mapa: "Mapa del tesoro", llave: "Llave", bolsa: "Bolsa para el pasaje", paginas: "Páginas del Álbum", huecos: "Cajas de mazo", revision: "Revisión de Tabitha", lectura: "Lectura de Celia", hebra: "Hebra"}[id] || id;
	},
	novedades: function() {
		return [
			["Arte nuevo", "Lo que faltaba por pintar.", [
				["persona", "rugo", "Caras de derrota de la Copa", "Ya las tienen todos: abre a cada participante en Personajes"],
				["galeria", "mentores_sin", "Cinco Mentores", "Nana, Bell, Nimbo, Ganzúa y Zenit. Aún no salen en la historia"],
				["galeria", "objetos", "Objetos", "Billetes, mapas, llaves, libros y trastos"],
				["galeria", "escenas", "Fondos de las escenas", "Siete nuevos, al final de la lista"],
				["galeria", "accesorios", Game.GUIDE_NAME + " con sus accesorios", "También al celebrar y al dudar"]
			]],
			["Dónde se ven", "Cada botón te lleva al sitio.", [
				["escena", "tesoro_cala|antes", "La cala sin nombre", ""],
				["escena", "tesoro_pozo|antes", "El pozo que canta", ""],
				["escena", "tesoro_desvan|antes", "El desván de los relojes", ""],
				["escena", "tesoro_templo|antes", "El templo dormido", ""],
				["escena", "m_nexo_norte|antes", "El Nexo del Norte", ""],
				["escena", "m_nexo_este|antes", "El Nexo del Este", ""],
				["escena", "pasaje_ferrum|antes", "La estación de Umbra", "Con Penny"],
				["abrir", "premios", "La sala de los Premios", "Más abajo puedes tenerlos todos"],
				["tienda", "penny_fairweather", "La taquilla de Penny", "Con los billetes pintados"],
				["vehiculo", "volador", "Un viaje por el mapa", ""]
			]],
			["Sonidos y música", "Cada sonido tiene dos versiones que se alternan: toca dos veces para oír las dos.", [
				["sonido", "MEDALLA_BRONCE", "Medalla de bronce", ""],
				["sonido", "MEDALLA_PLATA", "Medalla de plata", ""],
				["sonido", "MEDALLA_ORO", "Medalla de oro", ""],
				["sonido", "COMPRA", "Comprar", ""],
				["sonido", "CARTA_ROTA", "Una carta que se rompe", ""],
				["sonido", "COSTURA", "Coser una carta", ""],
				["sonido", "MURAL", "De un mural a otro", ""],
				["seccion", "sonido", "Las once pistas nuevas", "Música de la Historia, de la 26 a la 36"]
			]],
			["El comienzo de la Historia", "", [
				["evento", "bienvenida", "La bienvenida a Auren", "Ocho murales cuentan el mundo"],
				["galeria", "escenas", "Los murales, uno a uno", "Entre los fondos de las escenas"]
			]],
			["Tabitha y las cartas rotas", "Cada botón prepara lo que hace falta y te lleva al mapa.", [
				["evento", "rota", "Encontrar una carta rota", "Detrás de otra puerta de un lugar del tesoro"],
				["evento", "coser", "Coserla con Tabitha", "Con su hebra y las coronas"],
				["evento", "revision", "Tabitha cuenta tus cartas", "Y entrega medallas"],
				["persona", "tabitha", "Tabitha, sus caras y sus escenas", ""]
			]],
			["Mentores y escenas", "El Mentor sale sobre el cuadro de diálogo, junto a su invocador.", [
				["escena", "visita_doxy|antes", "Moxy y Matamoscas", "Con sus caras nuevas"],
				["persona", "doxy", "Las seis caras de Moxy", ""],
				["escena", "t1_c1_convocatoria|antes", "Mili y Remiendo", "Con el ojo suelto"],
				["escena", "t1_c9_torre|victoria", "Ivo y Zenit, en la torre", "La despedida"],
				["escena", "cierre_t1|antes", "El cierre de la temporada", "Con la pluma"],
				["persona", "celia", "Celia", "Sus caras y sus lecturas"],
				["seccion", "personajes", "Todos los personajes", "Con cada cara, sus escenas y su duelo"]
			]],
			["Copa de la Campana", "Para ver la cara del rival al acabar: entra en el duelo, abre el menú de la partida y toca «Ganar ahora» o «Perder ahora».", [
				["evento", "ronda0", "Octavos de final", "Felix presenta y el grupo anima"],
				["evento", "ronda3", "La final", "Contra Isaura"],
				["evento", "veredicto_campeon", "Ganar la Copa", "Con Odila y el grupo"],
				["persona", "anunciador", "Las caras de Felix", ""],
				["persona", "sparky", "Las caras de Sparky", ""]
			]],
			["Mazos, medallas y adornos", "", [
				["premios", "", "Tener todos los premios", "Medallas, fundas, tableros y las siete cajas de mazo"],
				["abrir", "premios", "Ver los Premios", "Con la vitrina y el medallero"],
				["abrir", "mazos", "Ver los Mazos", "Cada uno, con su caja"],
				["galeria", "cosmeticos", "Las pinturas, en grande", "Fundas, tableros, álbumes, cajas y muebles"],
				["galeria", "guia", Game.GUIDE_NAME + ", clara y violeta", "Con sus gestos"]
			]]
		];
	},

	// ---------------------------------------------------------------- duelos
	/** Duelos especiales: [id, título, explicación, rival, modo]. El hombre de la capucha no tiene nombre para nadie todavía. */
	ESPECIALES: [
		["espejo", "Moxy, el espejo", "Lleva tu mazo y copia tu manera de jugar.", "doxy", "espejo"],
		["capucha", "El hombre de la capucha", "Siempre se pierde. Si ganas, la partida se repite.", "encapuchado", "imposible"],
		["cadenas", "Chainbinder", "Un duelo normal, con su mazo.", "encadenador", ""],
		["campeona", "Isaura Cobre", "La campeona del Coliseo.", "isaura_cobre", ""],
		["ganado", "El duelo que siempre ganas", "La IA que pierde a propósito. Ninguna escena la usa todavía.", "greta", "ganado"]
	],
	/** Con quién se puede jugar, por grupos: [[título, [claves]]]. */
	rivales: function() {
		var P = Game.DePaso, torneo = P.torneo(), l = Object.keys(Game.NPCS).filter(function(q) { return Game.NPCS[q].rango; });
		var es = function(q) { return torneo.indexOf(q) >= 0 ? "Copa de la Campana" : P.lugarDe(q) ? "Entrenadores" : /^paso_/.test(q) ? "De paso" : "Historia"; };
		return ["Historia", "Entrenadores", "Copa de la Campana", "De paso"].map(function(g) { return [g, l.filter(function(q) { return es(q) === g; })]; });
	},
	/** Cómo se le llama en el banco: por su nombre, salvo a quien aún no lo tiene. */
	nombre: function(q) { return q === "encapuchado" ? "El hombre de la capucha" : Game.Aventura.nombreDe(q); },
	/** El lugar donde juega alguien, para que el duelo de prueba tenga su fondo, su música y su sonido. */
	lugarDe: function(q) {
		var A = Game.Aventura, l = A.todos().filter(function(id) {
			var n = A.nodo(id), k;
			if (n.npc === q || n.practica === q || (n.duelos || []).indexOf(q) >= 0 || n.retador && n.retador.npc === q) return true;
			for (k in n.npcSegunMano || {}) if (n.npcSegunMano[k] === q) return true;
			return false;
		});
		return l[0] || Game.DePaso.lugarDe(q) || (Game.DePaso.torneo().indexOf(q) >= 0 ? "ferrum/coliseo" : "umbra/molino_greta");
	},
	/** Nivel con el que juega un rival en su lugar. */
	nivelDe: function(q) { return Game.NIVELES_IA[Game.Aventura.rangoEn(q, Game.Banco.lugarDe(q))].nombre; },
	/** Un duelo suelto, sin guardar nada. o: {modo, nivel: "" = el suyo, ver: la IA juega también por la persona}. */
	duelo: function(q, o) {
		o = o || {};
		if (!Game.NPCS[q] || !Game.NPCS[q].rango) return false;
		Game.Banco.auto = !!o.ver;
		return Game.Trama.probar({npc: q, modo: o.modo === undefined ? (q === "doxy" ? "espejo" : "") : o.modo, nivel: Game.NIVELES_IA[o.nivel] ? o.nivel : "", nodo: Game.Banco.lugarDe(q)});
	},
	/** ¿Se está jugando una partida que se puede decidir a mano? (un duelo de prueba, o cualquiera contra la CPU con datos de prueba) */
	enPartida: function() { return Game.modo === "cpu" && !Game.enMenu && (Game.Trama.prueba || Game.Banco.activo()); },

	// ---------------------------------------------------------------- escenas y personajes
	SECCION: {antes: "Al llegar", victoria: "Al ganar", derrota: "Al perder", repetir: "Al volver", otra_travesia: "Otra travesía", entrada: "Entrada", fuera: "Al quedar fuera", campeon: "Al ganar la Copa", presenta: "Presentación", coser: "Coser una carta"},
	/** Título de una sección, en palabras: «Al ganar · Greta». */
	tituloSeccion: function(s) {
		var limpio = function(x) { return x.replace(/_/g, " ").replace(/([a-z])(\d+)$/, "$1 $2"); }, p = s.split(":"), t = Game.Banco.SECCION[p[0]] || limpio(p[0]);
		return t.charAt(0).toUpperCase() + t.slice(1) + p.slice(1).map(function(x) { return " · " + (Game.NPCS[x] ? Game.Banco.nombre(x) : limpio(x)); }).join("");
	},
	/** Las escenas por grupos: [[título, [claves]]]. */
	escenas: function() {
		var g = [["La historia, por capítulos", /^(prologo|t1_|cierre_)/], ["El mundo", /^m_/], ["Visitas y mercaderes", /^visita_/], ["Viajes, trabajo y expediciones", /^(pasaje_|embaucador|trabajo_|expedicion_|tesoro_|carta_rota)/], ["Copa y entrenadores", /./]], ya = {};
		var orden = function(k) { var m = /^t1_c(\d+)/.exec(k); return k === "prologo" ? 0 : m ? +m[1] : k === "cierre_t1" ? 99 : 50; };
		return g.map(function(x) {
			return [x[0], Object.keys(Game.ESCENAS).filter(function(k) { if (ya[k] || !x[1].test(k)) return false; return (ya[k] = 1); }).sort(function(a, b) { return orden(a) - orden(b) || (a < b ? -1 : 1); })];
		});
	},
	/** Lugar donde ocurre una escena ("" = ninguno en concreto). */
	lugarDeEscena: function(e) { var A = Game.Aventura; return A.todos().filter(function(id) { var n = A.nodo(id); return n.escena === e || n.retador && n.retador.escena === e; })[0] || ""; },
	/** Guardado con el que se cuenta una escena de prueba: como la primera vez, con la mano elegida. */
	guion: function(mano) { var v = Game.Aventura.vacio(); v.mano = mano || ""; v.superados = ["umbra/molen"]; return v; },
	_habla: null,
	/** Escenas en las que alguien dice algo: [{e: escena, s: sección}]. */
	dondeHabla: function(q) {
		var B = Game.Banco, m, mira;
		if (!B._habla) {
			m = B._habla = {};
			mira = function(l, e, s) {
				l.forEach(function(o) {
					if (o.o === "di" && o.q) (m[o.q] = m[o.q] || {})[e + "|" + s] = 1;
					if (o.a) mira(o.a, e, s);
					if (o.b) mira(o.b, e, s);
					if (o.o === "varia") o.l.forEach(function(x) { mira(x, e, s); });
				});
			};
			Object.keys(Game.ESCENAS).forEach(function(e) { Object.keys(Game.ESCENAS[e].s).forEach(function(s) { mira(Game.ESCENAS[e].s[s], e, s); }); });
		}
		return Object.keys(B._habla[q] || {}).map(function(k) { k = k.split("|"); return {e: k[0], s: k[1]}; });
	},

	// ---------------------------------------------------------------- mesa de efectos
	mesaPuesta: false,
	/** Abre un tablero para ver los efectos: un duelo de prueba en el que nadie juega (Game.instance.efectoDeMesa). */
	mesa: function() {
		var B = Game.Banco;
		B.auto = false;
		Game.Aventura.actual = "umbra/molino_greta"; Game.Aventura.rival = "greta";
		Game.Trama.preparar("", true, "INICIADO");
		if (!Game.aplicarModo("cpu")) return false;
		Game.START_AUCTION = false;   // vuelve a lo de siempre al empezar cualquier otra partida (Game.aplicarModo)
		Game.Titulo.ocultar();
		Game.Sound.startBgm();
		B.mesaPuesta = true;   // antes de repartir: así las cartas ya están en su sitio y nadie juega
		Game.instance.nuevaPartida();
		Game.instance.efectoDeMesa("");
		return true;
	},
	/** Lo que se puede ver en la mesa: [[título, [[id, texto]]]]. */
	efectos: function() {
		var T = Game.BONUS_TEXT, bonos = Object.keys(T).filter(function(k) { return ["OFRENDA", "RESILIENCIA", "ULTRA", "VENTAJA", "PRIMER_GOLPE", "RETORNO"].indexOf(k) < 0; });
		return [
			["Jugadas", [["captura", "Captura"], ["linea3", "Línea de 3"], ["linea4", "Línea de 4"], ["cruz", "Dos líneas"], ["lleno", "Tablero lleno"], ["final", "Golpe final"]]],
			["Bonos", bonos.map(function(k) { return ["bono:" + k, T[k]]; })],
			["Combinaciones", [["combo3", "Tres bonos"], ["combo6", "Seis bonos"], ["doble", "Multiplicador ×2"], ["triple", "Multiplicador ×3"]]],
			["Victorias", [["nexo", "Nexos, uno a uno"], ["nexos", "Conquista de Nexos"], ["marcador", "Marcadores de Tríada"], ["triada", "Tríada perfecta"]]]
		];
	},
	/** Eventos de motor inventados para un efecto. `mesa` = la carta de cada casilla. Puro. */
	eventosDe: function(id, mesa) {
		var yo = Engine.PLAYER, l = [], i, carta = function(p) { return mesa[p % mesa.length]; };
		var bono = function(tipo, n, extra) { var e = {type: "bonus", tipo: tipo, jugador: yo, cantidad: n || 1, origen: [4, 5, 6], cartas: [4, 5, 6], mana: 20}, k; for (k in extra || {}) e[k] = extra[k]; return e; };
		var linea = function(p, dano) { return {type: "lines", owner: yo, cards: p.map(carta), positions: p, lines: [p], damage: dano || p.length}; };
		if (/^bono:/.test(id)) {
			i = id.slice(5);
			l.push(bono(i, i === "ELEMENTAL" ? 3 : 2, i === "ELEMENTAL" ? {nivel: 3} : i === "NEXO" ? {origen: [0], cartas: [0]} : i === "FURIA" ? {origen: "vida"} : i === "TEMPLANZA" || i === "EXHUMAR" || i === "UMBRAL" ? {origen: "orbe"} : {}));
		} else switch (id) {
			case "captura": [5, 6, 9].forEach(function(p) { l.push({type: "capture", owner: yo, position: p, card: carta(p)}); }); break;
			case "linea3": l.push(linea([4, 5, 6])); break;
			case "linea4": l.push(linea([4, 5, 6, 7])); break;
			case "cruz": l.push(linea([4, 5, 6])); l.push(linea([1, 5, 9, 13])); break;
			case "lleno": l.push({type: "fullBoard", playerCards: 9, opponentCards: 7, cards: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(carta), positions: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]}); break;
			case "final": l.push(linea([0, 5, 10, 15], 6)); l.push({type: "gameOver", winner: 1, loser: !yo, reason: "life"}); break;
			case "combo3": case "doble": case "triple":
				l = [bono("SUPER", 2), bono("PLUS", 1), bono("NEXO", 1, {origen: [0], cartas: [0]})];
				if (id !== "combo3") l.push({type: "multiplicador", jugador: yo, tipos: id === "doble" ? ["VENTAJA"] : ["ULTRA", "RESILIENCIA"], base: 4, multiplicador: id === "doble" ? 2 : 3, total: id === "doble" ? 8 : 12, extra: id === "doble" ? 4 : 8});
				break;
			case "combo6": l = [linea([4, 5, 6, 7]), bono("SUPER", 2), bono("PLUS", 1), bono("ELEMENTAL", 3, {nivel: 3}), bono("HUMILLACION", 2), bono("TRIADA", 2), bono("COMBO", 4)]; break;
			case "nexo": [0, 3, 12].forEach(function(c, n) { l.push({type: "nexo", casilla: c, jugador: yo, gana: true, nexos: n + 1}); }); break;
			case "nexos": [0, 3, 12, 15].forEach(function(c, n) { l.push({type: "nexo", casilla: c, jugador: yo, gana: true, nexos: n + 1}); }); l.push({type: "victoria", motivo: "nexos", jugador: yo}); break;
			case "marcador": ["horizontal", "vertical"].forEach(function(d) { l.push({type: "triadaMarcador", jugador: yo, direccion: d, enciende: true}); }); break;
			case "triada": ["horizontal", "vertical", "diagonal"].forEach(function(d) { l.push({type: "triadaMarcador", jugador: yo, direccion: d, enciende: true}); }); l.push({type: "victoria", motivo: "triada", jugador: yo}); break;
		}
		return l;
	}
};
