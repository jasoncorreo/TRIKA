"use strict";

/**
 * ÁLBUM COLECCIONADOR, datos (24-dic-2026). Qué cartas tiene, ha visto o ha perdido esta persona, y sus estadísticas por carta. Sin pantalla
 * (la pone js/interfaz/album_ui.js) y sin reglas: solo OBSERVA la partida (nunca cambia el estado ni el azar del motor).
 * Solo existen para el Álbum las cartas con Game.cartaDisponible(id). Quien pinte NO debe mostrar números (de carta, set o criatura) ni totales.
 * Rareza (card.rarity 1-7) y nivel (card.level 1-5) son campos distintos del catálogo.
 *
 * Guardado en localStorage «trika.album»:
 *   {formato: 1, creado: ms, cartas: {"<id>": {e: "o"|"v"|"p", vista: ms, obtenida: ms, o: de dónde salió, nueva: 1, n: {j,vi,do,ca,li,sa,ex,de,ne,co}}},
 *    contadas: [ids de las partidas en red ya sumadas]}   (solo se escriben los campos que no son nulos)
 * Está pensado para pasar a una cuenta: exportar() / importar() (fusiona y valida con `limpiar`).
 *
 * PARTIDA EN RED recargada o reconectada: main.js vuelve a crear la partida (empezar) y repite las acciones pasando sus eventos por alEventos,
 * así que la cuenta en memoria se reconstruye entera; si esa partida ya se había guardado (`contadas`), no se suma otra vez.
 *
 * AMPLIACIONES (pedido de Yei, 30-dic-2026): el Álbum empieza sencillo y se amplía con coronas en las tiendas de la Aventura (Game.BAZAR.album, js/juego/bazar.js).
 * Lo comprado vive en el guardado de la Aventura (v.album = {f: [funciones], p: páginas, c: cajas de mazo}) y vale en todos los modos. Funciones: "cronica"
 * (estadísticas y afinidad), "leyendas" (texto, fechas y origen) y "familias" (dragones, demonios...). Lo que hace falta para jugar (valores, coste, elemento,
 * nivel) nunca se vende. Los contadores se anotan siempre, se vean o no.
 * SITIO: `sitio` = cartas que caben sin comprar nada (Game.ALBUM.SITIO; quien ya tenía más cuando se puso el límite conserva el suyo). Las que no caben están «en
 * depósito»: siguen siendo tuyas y no se pierden, pero no pueden ir en un mazo de la Aventura hasta tener páginas. Las de la historia no ocupan sitio.
 *
 * FUTURO (no construido): un PERFIL sustituiría la lectura y escritura de `leer`/`guardar`; los NPC y el MAPA darían cartas con `obtener`/`ver`
 * (o quitarían con `perder`); el LORE ampliado entraría en `ficha().lore`.
 */

// ---- configuración (se puede cambiar sin tocar el resto)
Game.ALBUM = {
	INICIALES: [6],       // set cuyo mazo hecho se tiene desde el principio: uno fijo, igual para todos (decisión del usuario, 26-dic-2026)
	OBTENER: "ganar",     // "ganar": las cartas propias que colocaste en una partida ganada | "jugar": las colocadas en una partida terminada | "": ninguna
	MODOS: ["cpu", "red"],
	OBTENER_EN: ["red"],  // modos en los que se consiguen cartas: contra la CPU no (decisión del usuario, 25-dic-2026); en Aventura las dan la historia, las hazañas y las tiendas (obtener con origen)
	PREMIO_MAX: 4,        // rareza más alta que se gana jugando; las de más arriba, solo en cierres de capítulo y jefes (decisión de Yei, 26-dic-2026)
	// rarezas que se pueden nombrar (Game.rarezaVisible): nombre y color en pantalla
	RAREZAS: [null,
		{nombre: "Común", color: "#9a958b"},
		{nombre: "Poco común", color: "#7fa36b"},
		{nombre: "Infrecuente", color: "#5f8fb0"},
		{nombre: "Rara", color: "#8a6fc0"},
		{nombre: "Muy rara", color: "#b0567a"}],
	FOIL_DESDE: 4,        // rareza desde la que la carta brilla
	SITIO: 90,            // cartas que caben al empezar: las 60 iniciales y 30 más (Yei, 30-dic-2026)
	// familias por tipo de criatura (tipo de la base, 1-15) y, aparte, todas las del agua
	FAMILIAS: [null, "Aberraciones", "Bestias", "Celestiales", "Constructos", "Dragones", "Elementales", "Feéricos", "Gigantes", "Humanoides", "Monstruosidades", "Limos", "Demonios", "Plantas", "No-muertos", "Otras criaturas"],
	FAMILIA_AGUA: "Criaturas del agua"
};

Game.Album = {
	CLAVE: "trika.album",
	FORMATO: 1,
	TIPO: "trika.album",
	MAX_CONTADAS: 20,
	MAX_ORIGEN: 80,
	/** Nombre público de cada contador y su clave corta en el guardado (mejorCombo es un máximo, los demás suman). */
	STATS: {jugadas: "j", victorias: "vi", dominadas: "do", capturada: "ca", lineas: "li", sacrificada: "sa", exhumada: "ex", desterrada: "de", nexos: "ne", mejorCombo: "co"},

	partida: null,   // la partida que se está observando (en memoria hasta que termina)
	ultimo: null,    // {nuevas: [ids]} de la última partida terminada; null al empezar otra

	// ---------------------------------------------------------------- guardado

	vacio: function(ahora) { return {formato: Game.Album.FORMATO, creado: ahora || Date.now(), sitio: Game.ALBUM.SITIO, cartas: {}}; },

	/** Datos válidos a partir de cualquier cosa (lo dañado o desconocido se ignora). */
	limpiar: function(r) {
		var A = Game.Album, d = A.vacio(), k, x, c, id, n, s, v;
		var entero = function(y) { return typeof y === "number" && isFinite(y) && y >= 0 && y === Math.floor(y); };
		if (!r || typeof r !== "object") return d;
		if (entero(r.creado) && r.creado) d.creado = r.creado;
		if (entero(r.sitio) && r.sitio >= d.sitio) d.sitio = r.sitio;
		if (r.cartas && typeof r.cartas === "object")
			for (k in r.cartas) {
				x = r.cartas[k];
				id = Number(k);
				if (!/^\d+$/.test(k) || id < 1 || id > Game.MAX_CARD_ID || !x || !/^[ovpr]$/.test(x.e)) continue;
				c = {e: x.e};
				if (entero(x.vista) && x.vista) c.vista = x.vista;
				if (entero(x.obtenida) && x.obtenida) c.obtenida = x.obtenida;
				if (x.nueva && x.e === "o") c.nueva = 1;
				if (x.c && /^[op]$/.test(x.e)) c.c = 1;   // la cosió Tabitha
				if (typeof x.o === "string" && x.o) c.o = x.o.slice(0, A.MAX_ORIGEN);
				n = {};
				for (s in A.STATS) {
					v = x.n && x.n[A.STATS[s]];
					if (entero(v) && v) n[A.STATS[s]] = v;
				}
				for (s in n) { c.n = n; break; }
				d.cartas[id] = c;
			}
		if (Object.prototype.toString.call(r.contadas) === "[object Array]")
			d.contadas = r.contadas.filter(function(y) { return typeof y === "string" && y.length <= 80; }).slice(-A.MAX_CONTADAS);
		return d;
	},

	guardar: function(d) {
		Game.Album._cosidas = null;
		try { window.localStorage.setItem(Game.Album.CLAVE, JSON.stringify(d)); } catch (e) { /* sin almacenamiento: no se conserva */ }
	},

	/** Los datos guardados, ya limpios. La primera vez se crea el guardado con las cartas iniciales (sin marca de nueva). */
	leer: function() {
		var A = Game.Album, r = null;
		try { r = JSON.parse(window.localStorage.getItem(A.CLAVE) || "null"); } catch (e) { r = null; }
		if (r && typeof r === "object") {
			var viejo = A.limpiar(r), extra;
			if (r.sitio === undefined) {   // de antes del límite: nadie pierde sitio para lo que ya tenía
				extra = A.ocupan(viejo).length - viejo.sitio;
				if (extra > 0) viejo.sitio += Math.ceil(extra / Game.BAZAR.album.paginas.cartas) * Game.BAZAR.album.paginas.cartas;
				A.guardar(viejo);
			}
			return viejo;
		}
		var ahora = Date.now(), d = A.vacio(ahora);
		Game.ALBUM.INICIALES.forEach(function(set) {
			Engine.mazoHecho(Game.CARTAS || [], set).forEach(function(c) {
				if (Game.cartaDisponible(c.id)) d.cartas[c.id] = {e: "o", vista: ahora, obtenida: ahora};
			});
		});
		A.guardar(d);
		return d;
	},

	/** Copia para llevarla a una cuenta o a otro aparato. */
	exportar: function() {
		var d = Game.Album.leer();
		return {tipo: Game.Album.TIPO, formato: d.formato, creado: d.creado, sitio: d.sitio, cartas: d.cartas};
	},

	/** Suma una copia exportada: gana el mejor estado (o > r > p > v), las fechas más antiguas y los contadores mayores. */
	importar: function(obj) {
		var A = Game.Album;
		if (!obj || obj.tipo !== A.TIPO || obj.formato !== A.FORMATO || !obj.cartas) return false;
		var d = A.leer(), o = A.limpiar(obj), orden = {v: 1, p: 2, r: 3, o: 4}, id, a, b, s;
		var menor = function(x, y) { return x && y ? Math.min(x, y) : (x || y); };
		for (id in o.cartas) {
			b = o.cartas[id];
			a = d.cartas[id];
			if (!a) { d.cartas[id] = b; continue; }
			if (orden[b.e] > orden[a.e]) { a.e = b.e; if (b.nueva) a.nueva = 1; if (b.c) a.c = 1; }
			if (a.e !== "o") delete a.nueva;
			if (!a.o && b.o) a.o = b.o;
			if (menor(a.vista, b.vista)) a.vista = menor(a.vista, b.vista);
			if (menor(a.obtenida, b.obtenida)) a.obtenida = menor(a.obtenida, b.obtenida);
			for (s in b.n || {}) {
				a.n = a.n || {};
				a.n[s] = Math.max(a.n[s] || 0, b.n[s]);
			}
		}
		d.creado = Math.min(d.creado, o.creado);
		d.sitio = Math.max(d.sitio, o.sitio);
		A.guardar(d);
		return true;
	},

	borrar: function() {
		try { window.localStorage.removeItem(Game.Album.CLAVE); } catch (e) { /* nada */ }
		Game.Album.partida = null;
		Game.Album.ultimo = null;
		Game.Album._cosidas = null;
	},

	// ---------------------------------------------------------------- ampliaciones

	/** Lo comprado en la Aventura: {f: [funciones], p: páginas, c: cajas de mazo}. */
	compras: function() { return Game.Aventura ? Game.Aventura.leer().album : {f: [], p: 0, c: 0}; },
	/** Cartas del mazo con el que empieza todo el mundo: {id: true}. Nunca van a depósito, aunque el reloj del aparato haya cambiado. */
	iniciales: function() {
		var A = Game.Album, k = Game.ALBUM.INICIALES.join();
		if (A._ini && A._ini.k === k) return A._ini.l;
		A._ini = {k: k, l: {}};
		Game.ALBUM.INICIALES.forEach(function(set) { Engine.mazoHecho(Game.CARTAS || [], set).forEach(function(c) { A._ini.l[c.id] = true; }); });
		return A._ini.l;
	},
	/** Cartas obtenidas que ocupan sitio: las iniciales y, detrás, de la más antigua a la más nueva (las de la historia no ocupan). */
	ocupan: function(datos) {
		var ini = Game.Album.iniciales();
		return Object.keys(datos.cartas).map(Number).filter(function(id) { return datos.cartas[id].e === "o" && Game.Album.disponible(id) && !Game.Economia.soloSeGana(id); })
			.sort(function(a, b) { return (ini[b] ? 1 : 0) - (ini[a] ? 1 : 0) || (datos.cartas[a].obtenida || 0) - (datos.cartas[b].obtenida || 0) || a - b; });
	},
	/** Cuántas caben: {sitio, libres, deposito: {id: true}, guardadas}. compras: Game.Album.compras() si ya se tiene. */
	espacio: function(datos, compras) {
		var A = Game.Album, r = {sitio: 0, libres: 0, deposito: {}, guardadas: 0}, l;
		datos = datos || A.leer();
		if (datos.ficticio) return r;
		l = A.ocupan(datos);
		r.sitio = datos.sitio + (compras || A.compras()).p * Game.BAZAR.album.paginas.cartas;
		r.libres = Math.max(0, r.sitio - l.length);
		l.slice(r.sitio).forEach(function(id) { r.deposito[id] = true; r.guardadas++; });
		return r;
	},
	enDeposito: function(id) { return !!Game.Album.espacio().deposito[id]; },
	/** Cartas que pueden ir en un mazo de la Aventura: {id: true}. */
	utiles: function() {
		var A = Game.Album, d = A.leer(), dep = A.espacio(d).deposito, u = {}, id;
		for (id in d.cartas) if (d.cartas[id].e === "o" && !dep[id]) u[id] = true;
		return u;
	},

	// ---------------------------------------------------------------- consulta

	carta: function(id) { return Engine.catalogIndex(Game.CARTAS)[id] || null; },
	/** ¿La carta existe para el Álbum? */
	disponible: function(id) { return !!Game.Album.carta(id) && Game.cartaDisponible(id); },

	/** "obtenida" | "vista" | "perdida" | "rota" (sus dos mitades, js/juego/costura.js) | "" */
	estado: function(id, datos) {
		if (!Game.Album.disponible(id)) return "";
		var c = (datos || Game.Album.leer()).cartas[id];
		return !c ? "" : {o: "obtenida", p: "perdida", r: "rota", v: "vista"}[c.e];
	},
	/** Cartas que llevan la costura dorada: {id: true}. Se guarda en memoria: lo pregunta el dibujo de cada carta. */
	cosidas: function() {
		var A = Game.Album, r = null, id, l = {};
		if (A._cosidas) return A._cosidas;
		try { r = JSON.parse(window.localStorage.getItem(A.CLAVE) || "null"); } catch (e) { r = null; }   // no con `leer`: dibujar nunca crea el guardado
		for (id in r && r.cartas || {}) if (r.cartas[id] && r.cartas[id].c && r.cartas[id].e === "o") l[id] = true;
		return (A._cosidas = l);
	},

	/** Veces jugada de la carta más jugada (para la afinidad). */
	maxJugadas: function(datos) {
		var id, m = 0;
		for (id in datos.cartas) m = Math.max(m, (datos.cartas[id].n && datos.cartas[id].n.j) || 0);
		return m;
	},

	ficha: function(id, datos) {
		var A = Game.Album;
		if (!A.disponible(id)) return null;
		datos = datos || A.leer();
		return A.fichaDe(A.carta(id), datos, A.maxJugadas(datos), A.espacio(datos).deposito);
	},

	/** La ficha de una carta disponible (maximo: maxJugadas(datos) y dep: espacio(datos).deposito, ya calculados). */
	fichaDe: function(card, datos, maximo, dep) {
		var A = Game.Album, estado = A.estado(card.id, datos), coleccion = (Game.COLECCIONES && Game.COLECCIONES[card.set - 1]) || "";
		if (!estado) return {id: card.id, estado: "", set: card.set, coleccion: coleccion};
		var g = datos.cartas[card.id], rareza = Game.rarezaVisible(card.rarity), r = Game.ALBUM.RAREZAS[rareza] || {nombre: "", color: ""};
		var criatura = (Game.CRIATURA_DE && Game.CRIATURA_DE[card.id]) || null;
		var f = {id: card.id, estado: estado, set: card.set, coleccion: coleccion, rareza: rareza, rarezaNombre: r.nombre, color: r.color,
			foil: rareza >= Game.ALBUM.FOIL_DESDE, criatura: criatura ? criatura.id : 0, vista: g.vista || null,
			nombre: null, nivel: null, elemento: null, elementoId: null, valores: null, coste: null, lore: null, nueva: false,
			stats: null, obtenida: null, origen: "", afinidad: null, deposito: false, familias: [], cosida: !!g.c};
		if (estado === "vista") return f;
		var s, stats = {}, elemento = String(card.element || "NEUTRAL").toUpperCase();
		for (s in A.STATS) stats[s] = (g.n && g.n[A.STATS[s]]) || 0;
		f.nombre = card.name || "";
		f.nivel = card.level || 1;
		f.elemento = elemento;
		f.elementoId = Engine.ELEMENTS[elemento] || 0;
		f.valores = card.ranks.slice(0, 4);
		f.coste = Engine.manaCost(card.ranks);
		f.lore = (criatura && criatura.descrip) || "";
		f.nueva = !!g.nueva;
		f.deposito = !!(dep && dep[card.id]);
		f.familias = A.familiasDe(card);
		f.stats = stats;
		f.obtenida = g.obtenida || null;
		f.origen = g.o || "";
		f.afinidad = stats.jugadas && maximo ? Math.min(5, Math.ceil(5 * stats.jugadas / maximo)) : 0;
		return f;
	},

	/** Las colecciones en las que ya hay alguna carta conocida: sus cartas, unas pocas siluetas y cuánto se ha descubierto. */
	colecciones: function(datos) {
		var porSet = {};
		(Game.CARTAS || []).forEach(function(c) {
			if (c.set && Game.cartaDisponible(c.id)) (porSet[c.set] = porSet[c.set] || []).push(c);
		});
		return Game.Album.capitulos(datos, Object.keys(porSet).map(Number).sort(function(a, b) { return a - b; }).map(function(set) {
			return {n: set, set: set, nombre: (Game.COLECCIONES && Game.COLECCIONES[set - 1]) || "", cartas: porSet[set]};
		}));
	},

	/** Familias de una carta: la de su tipo de criatura y, si es de agua, también la del agua (0). */
	familiasDe: function(card) {
		var k = Game.CRIATURA_DE && Game.CRIATURA_DE[card.id], l = [k && Game.ALBUM.FAMILIAS[k.tipo] ? k.tipo : 15];
		if (card.element === "AGUA") l.push(0);
		return l;
	},
	familiaNombre: function(n) { return n ? Game.ALBUM.FAMILIAS[n] : Game.ALBUM.FAMILIA_AGUA; },
	/** Lo mismo que `colecciones`, por familias. Las cartas solo vistas no salen: diría qué son antes de conseguirlas. */
	familias: function(datos) {
		var A = Game.Album, por = {}, i, l = [];
		(Game.CARTAS || []).forEach(function(c) {
			if (Game.cartaDisponible(c.id)) A.familiasDe(c).forEach(function(n) { (por[n] = por[n] || []).push(c); });
		});
		for (i = 0; i <= 15; i++) if (por[i]) l.push({n: 200 + i, familia: i, nombre: A.familiaNombre(i), cartas: por[i]});
		return A.capitulos(datos, l.sort(function(a, b) { return a.nombre < b.nombre ? -1 : 1; }), true);
	},

	/** Capítulos del Álbum a partir de grupos [{n, nombre, cartas, set | familia}]. sinVistas: las cartas solo avistadas cuentan como no descubiertas. */
	capitulos: function(datos, grupos, sinVistas) {
		var A = Game.Album, lista = [], maximo, dep;
		datos = datos || A.leer();
		maximo = A.maxJugadas(datos);
		dep = A.espacio(datos).deposito;
		grupos.forEach(function(q) {
			var cartas = q.cartas.slice().sort(function(a, b) { return a.id - b.id; }), conocidas = [], ocultas = [], obtenidas = 0;
			cartas.forEach(function(c) {
				var g = datos.cartas[c.id];
				if (g && sinVistas && g.e === "v") g = null;
				(g ? conocidas : ocultas).push(c);
				if (g && g.e === "o") obtenidas++;
			});
			if (!conocidas.length) return;
			conocidas.sort(function(a, b) { return "orpv".indexOf(datos.cartas[a.id].e) - "orpv".indexOf(datos.cartas[b.id].e) || a.id - b.id; });   // obtenidas, rotas, perdidas y vistas
			// de 3 a 5 siluetas, siempre las mismas mientras no cambie lo que se conoce (no dicen cuántas faltan)
			var siluetas = Math.min(ocultas.length, 3 + ((q.n * 7919 + conocidas.length * 104729) >>> 0) % 3);
			var medidor = Math.round(obtenidas / cartas.length * 20) / 20, completa = obtenidas === cartas.length;
			if (!completa) medidor = Math.min(medidor, 0.95);
			lista.push({set: q.set || 0, familia: q.familia === undefined ? null : q.familia, clave: (q.set ? "c" : "f") + q.n, nombre: q.nombre,
				fichas: conocidas.map(function(c) { return A.fichaDe(c, datos, maximo, dep); }).concat(ocultas.slice(0, siluetas).map(function(c) { return {id: c.id, estado: "", set: c.set, coleccion: q.set ? q.nombre : ""}; })),
				medidor: medidor,
				tiene: obtenidas > 0,
				grado: completa ? "Completa" : (!obtenidas ? "Por descubrir" : (medidor <= 0.25 ? "Primeros hallazgos" : (medidor < 0.65 ? "En camino" : "Muy avanzada")))});
		});
		// primero los capítulos con cartas propias; después, los que solo se han avistado
		return lista.filter(function(c) { return c.tiene; }).concat(lista.filter(function(c) { return !c.tiene; }));
	},

	resumen: function(datos) {
		var A = Game.Album;
		datos = datos || A.leer();
		var r = {obtenidas: 0, avistadas: 0, perdidas: 0, rotas: 0, colecciones: 0, porRareza: {}, nuevas: 0}, sets = {}, id, g, card, rareza;
		for (id in datos.cartas) {
			if (!A.disponible(+id)) continue;
			g = datos.cartas[id];
			card = A.carta(+id);
			sets[card.set] = true;
			if (g.e === "v") r.avistadas++;
			else if (g.e === "p") r.perdidas++;
			else if (g.e === "r") r.rotas++;
			else {
				rareza = Game.rarezaVisible(card.rarity);
				r.obtenidas++;
				r.porRareza[rareza] = (r.porRareza[rareza] || 0) + 1;
				if (g.nueva) r.nuevas++;
			}
		}
		r.colecciones = Object.keys(sets).length;
		return r;
	},

	/** Datos ficticios con todas las cartas obtenidas (vista de Pruebas; en memoria, nunca se guardan). */
	todas: function() {
		var ahora = Date.now(), d = Game.Album.vacio(ahora);
		d.ficticio = true;
		(Game.CARTAS || []).forEach(function(c) {
			if (Game.cartaDisponible(c.id)) d.cartas[c.id] = {e: "o", vista: ahora, obtenida: ahora};
		});
		return d;
	},

	// ---------------------------------------------------------------- cambios

	/** Cambian los datos en memoria (sin guardar); devuelven si cambiaron. */
	poner: {
		obtener: function(d, id, ahora) {
			var c = d.cartas[id] || (d.cartas[id] = {});
			if (c.e === "o" || c.e === "r") return false;   // una carta rota no se completa sola: hay que coserla
			c.e = "o";
			c.nueva = 1;
			c.vista = c.vista || ahora;
			c.obtenida = c.obtenida || ahora;
			return true;
		},
		/** Se recogen sus dos mitades. */
		hallar: function(d, id, ahora) {
			var c = d.cartas[id] || (d.cartas[id] = {});
			if (c.e === "o" || c.e === "r") return false;
			c.e = "r";
			c.vista = c.vista || ahora;
			delete c.nueva;
			return true;
		},
		/** Vuelve a estar entera, con su costura para siempre. */
		coser: function(d, id, ahora) {
			var c = d.cartas[id];
			if (!c || c.e !== "r") return false;
			c.e = "o";
			c.c = 1;
			c.nueva = 1;
			c.obtenida = ahora;
			return true;
		},
		ver: function(d, id, ahora) {
			if (d.cartas[id]) return false;
			d.cartas[id] = {e: "v", vista: ahora};
			return true;
		},
		perder: function(d, id) {
			var c = d.cartas[id];
			if (!c || c.e !== "o") return false;
			c.e = "p";
			delete c.nueva;
			return true;
		}
	},
	cambiar: function(que, id, ahora, origen) {
		var A = Game.Album;
		if (!A.disponible(id)) return false;
		var d = A.leer();
		if (!A.poner[que](d, id, ahora || Date.now())) return false;
		if (origen && /^(obtener|hallar)$/.test(que)) d.cartas[id].o = String(origen).slice(0, A.MAX_ORIGEN);
		A.guardar(d);
		return true;
	},
	/** origen: de dónde salió (Aventura), para la ficha. */
	obtener: function(id, ahora, origen) { return Game.Album.cambiar("obtener", id, ahora, origen); },
	ver: function(id, ahora) { return Game.Album.cambiar("ver", id, ahora); },
	/** Cartas rotas (js/juego/costura.js): sus mitades pasan al Álbum; cosida, ya es una carta más. */
	hallar: function(id, ahora, origen) { return Game.Album.cambiar("hallar", id, ahora, origen); },
	coser: function(id, ahora) { return Game.Album.cambiar("coser", id, ahora); },
	perder: function(id, ahora) { return Game.Album.cambiar("perder", id, ahora); },

	/** Ids de las cartas obtenidas que aún no se han enseñado. */
	nuevas: function() {
		var d = Game.Album.leer();
		return Object.keys(d.cartas).map(Number).filter(function(id) { return d.cartas[id].nueva && Game.Album.disponible(id); });
	},
	marcarVista: function(ids) {
		var A = Game.Album, d = A.leer();
		[].concat(ids).forEach(function(id) { if (d.cartas[id]) delete d.cartas[id].nueva; });
		A.guardar(d);
	},

	// ---------------------------------------------------------------- partida en curso (main.js)

	/** main.js, al crear cualquier partida. */
	empezar: function(state, modo) {
		var A = Game.Album;
		A.partida = null;
		A._cosidas = null;
		A.ultimo = null;
		if (!state || Game.ALBUM.MODOS.indexOf(modo) < 0) return;
		var local = modo === "red" ? Game.duenoLocal() : Engine.PLAYER, lado = Engine.side(state, local);
		var sesion = modo === "red" && Game.Red && Game.Red.sesion;
		var p = A.partida = {modo: modo, local: local, clave: sesion ? Game.Red.idPartida(sesion) : null, mias: {}, vistas: {}, colocadas: {}, n: {}, ultima: null};
		lado.hand.concat(lado.deck).forEach(function(c) { p.mias[c.uid] = Number(c.id); });   // las cartas del mazo de quien juega aquí
		A.mirar(state);
	},

	/** Anota como vistas las cartas del tablero y las de la mano propia (nunca la del rival). */
	mirar: function(state) {
		var p = Game.Album.partida;
		var ver = function(c) { if (c) p.vistas[c.id] = true; };
		state.board.forEach(ver);
		Engine.side(state, p.local).hand.forEach(ver);
	},

	/** main.js, tras cada acción con sus eventos. Al terminar la partida guarda una vez y devuelve {nuevas: [ids]}; si no, null. */
	alEventos: function(eventos, state) {
		var A = Game.Album, p = A.partida, i, e, k, id;
		if (!p) return null;
		var suma = function(uid, clave) {
			var x = p.mias[uid];
			if (x === undefined) return;
			var n = p.n[x] || (p.n[x] = {});
			n[clave] = (n[clave] || 0) + 1;
		};
		var enLineas = {};   // cartas propias que las líneas de esta jugada acaban de sacar
		for (i = 0; i < eventos.length; i++) {
			e = eventos[i];
			if (e.type === "place") {
				p.vistas[e.card.id] = true;
				p.ultima = {uid: e.card.uid, owner: e.owner};
				if (e.owner === p.local && p.mias[e.card.uid] !== undefined) {
					p.colocadas[e.card.uid] = p.mias[e.card.uid];
					suma(e.card.uid, "j");
				}
			} else if (e.type === "capture") {
				if (e.owner !== p.local) suma(e.card.uid, "ca");
				else if (p.ultima && p.ultima.owner === p.local) suma(p.ultima.uid, "do");
			} else if (e.type === "lines" && e.owner === p.local) {
				for (k = 0; k < e.cards.length; k++) { suma(e.cards[k].uid, "li"); enLineas[e.cards[k].uid] = true; }
			} else if (e.type === "sacrifice" && e.owner === p.local) {
				p.vistas[e.card.id] = true;
				suma(e.card.uid, e.exhume ? "ex" : "sa");
			} else if (e.type === "exile") {
				if (e.reason !== "sacrificio") suma(e.card.uid, "de");
				if (e.reason === "subasta") p.vistas[e.card.id] = true;   // boca arriba para los dos
			} else if (e.type === "combo" && e.owner === p.local) {
				A.combo(e.combo, state, enLineas);
			}
		}
		A.mirar(state);
		return Engine.isOver(state) ? A.terminar(state) : null;
	},

	/** Mayor combo (tipos de bono de la jugada) de las cartas propias que estaban en juego. */
	combo: function(combo, state, enLineas) {
		var p = Game.Album.partida, cuentan = Engine.rule(state.rules, "COMBO_COUNTS"), tipos = {}, uids = {}, n, uid;
		((combo && combo.bonuses) || []).forEach(function(b) { if (cuentan.indexOf(b.tipo) >= 0) tipos[b.tipo] = true; });
		n = Object.keys(tipos).length;
		if (!n) return;
		for (uid in enLineas) uids[uid] = true;
		state.board.forEach(function(c) { if (c && c.owner === p.local) uids[c.uid] = true; });
		for (uid in uids) {
			var id = p.mias[uid];
			if (id === undefined) continue;
			var x = p.n[id] || (p.n[id] = {});
			x.co = Math.max(x.co || 0, n);
		}
	},

	/** La partida terminó: se suma todo al guardado (anulada o por abandono: no cuenta nada). */
	terminar: function(state) {
		var A = Game.Album, p = A.partida;
		A.partida = null;
		A.ultimo = {nuevas: []};
		if (state.anulada || state.loseReason === "abandono") return A.ultimo;
		var d = A.leer(), ahora = Date.now(), w = Engine.winner(state), gano = p.local === Engine.PLAYER ? w > 0 : w < 0, id, k, x, c, n;
		if (p.clave) {
			d.contadas = d.contadas || [];
			if (d.contadas.indexOf(p.clave) >= 0) return A.ultimo;
			d.contadas = d.contadas.concat(p.clave).slice(-A.MAX_CONTADAS);
		}
		var sumar = function(carta, clave) { var m = p.n[carta] || (p.n[carta] = {}); m[clave] = (m[clave] || 0) + 1; };
		var colocadas = {};
		for (k in p.colocadas) colocadas[p.colocadas[k]] = true;
		if (gano) {
			for (id in colocadas) sumar(id, "vi");
			Engine.nexusCells(state.rules).forEach(function(casilla) {
				var en = state.board[casilla];
				if (en && en.owner === p.local && p.mias[en.uid] !== undefined) sumar(p.mias[en.uid], "ne");
			});
		}
		for (id in p.vistas)
			if (A.disponible(+id)) A.poner.ver(d, +id, ahora);
		for (id in p.n) {
			if (!A.disponible(+id)) continue;
			A.poner.ver(d, +id, ahora);
			x = p.n[id];
			c = d.cartas[id];
			n = c.n || (c.n = {});
			for (k in x) n[k] = k === "co" ? Math.max(n[k] || 0, x[k]) : (n[k] || 0) + x[k];
		}
		if (Game.ALBUM.OBTENER_EN.indexOf(p.modo) >= 0 && (Game.ALBUM.OBTENER === "jugar" || (Game.ALBUM.OBTENER === "ganar" && gano)))
			for (id in colocadas)
				if (A.disponible(+id) && A.carta(+id).rarity <= Game.ALBUM.PREMIO_MAX && A.poner.obtener(d, +id, ahora)) A.ultimo.nuevas.push(+id);
		A.guardar(d);
		return A.ultimo;
	}
};
