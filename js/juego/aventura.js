"use strict";

/**
 * AVENTURA (25-dic-2026; plan: docs/AVENTURA_PLAN.md): guardado, estado de los lugares y resultado de sus partidas. Cada combate es una partida
 * normal contra la CPU (Game.modo "cpu"): mismas reglas, mismos bonos y misma IA, con el nivel del personaje (Game.NPCS[id].rango).
 *   actual  lugar que se está jugando ("agua", "umbra/molen"); null = Versus.   rival  personaje de ese combate.
 * Los lugares están en Game.AVENTURA (mundo) y Game.AVENTURA_REGIONES; las escenas las cuenta Game.Novela; las posturas, Game.Postura; los caminos
 * secretos, Game.Hitos; los nudos y las tiendas, Game.Economia. Aquí no se dibuja nada (js/interfaz/mapa.js, novela_ui.js, tienda.js).
 *
 * Guardado en localStorage «trika.aventura» (formato 3; el 1 se convierte en `migrar` y el 2, en Game.Atlas.alDia). `v` es siempre ese objeto:
 *   superados: lugares de esta travesía | previos: lugares de una anterior (dejan pasar, pero su historia se puede volver a vivir)
 *   lugar, nudos, hitos, pistas, titulos, contadores {jugadas, ganadas, perdidas, exhumadas, victorias_sin_exhumar, porNodo: {lugar: victorias}}
 *   npcs {id: {v, d: victorias y derrotas de quien juega, c: confianza, r: respeto, u: último resultado, visto}}
 *   banderas, elecciones {id: opción}, tendencia (> 0 mano abierta), mano (decidida en la historia), manoPrevia (la de la travesía anterior)
 *   duelo {lugar: por cuál va, si tiene varios} | vistas {"escena:sección": veces} | pendiente {nodo, sec, npc} (escena ganada y sin ver)
 *   viajes: destinos cuyo primer viaje ya se pagó | apuesta {nodo, npc, n}: garantía apartada del duelo en curso | ultimo: id del último duelo cobrado
 *   descubiertos, zonas, pasos, llaves, sellos, nuevos, destino, contenido: lo que se sabe del mapa (Game.Atlas, js/juego/atlas.js)
 *   actividad, codice, encargos, acertijos: Game.Actividades, Game.Codice y Game.Tablon (js/juego/actividades.js)
 *   tiendas (Game.Economia) | travesia (1, 2...)
 */
Game.Aventura = {
	CLAVE: "trika.aventura",
	FORMATO: 3,
	actual: null,
	rival: "",
	jugadas: 0,   // combates terminados en esta visita: hace rotar las frases

	// ---------------------------------------------------------------- lugares
	/** Grafo de un nivel: "" = el mundo; "umbra", "ferrum" = una región. */
	grafo: function(region) { return region ? Game.AVENTURA_REGIONES[region] : Game.AVENTURA; },
	regionDe: function(id) { var i = String(id || "").indexOf("/"); return i > 0 ? id.slice(0, i) : ""; },
	nodo: function(id) {
		var A = Game.Aventura, r = A.regionDe(id), g = !r || Object.prototype.hasOwnProperty.call(Game.AVENTURA_REGIONES, r) ? A.grafo(r) : null;
		return g && Object.prototype.hasOwnProperty.call(g.NODOS, id) ? g.NODOS[id] : null;
	},
	ids: function(region) { return Object.keys(Game.Aventura.grafo(region).NODOS); },
	todos: function() { return Object.keys(Game.AVENTURA_REGIONES).reduce(function(l, r) { return l.concat(Game.Aventura.ids(r)); }, Game.Aventura.ids("")); },

	/** ¿Terminado en esta travesía? Una región, cuando se supera su último lugar. */
	hecho: function(id, v) {
		var n = Game.Aventura.nodo(id);
		return !!n && v.superados.indexOf(n.region ? Game.AVENTURA_REGIONES[n.region].fin : id) >= 0;
	},
	/** ¿Deja pasar? (hecho ahora o en una travesía anterior) */
	superado: function(id, v) { return v.previos.indexOf(id) >= 0 || Game.Aventura.hecho(id, v); },
	/**
	 * Condición declarativa (puro): sin condición, sí; {y: [...]} todas; {o: [...]} alguna; "lugar:id" superado; "llave:id" (Game.AVENTURA_LLAVES);
	 * "paso:id" abierto; "bandera:clave=valor"; "decision:mano" ya se eligió; "mano:abierta"; y sin prefijo, una hazaña.
	 */
	cumple: function(c, v) {
		var A = Game.Aventura, i, k, x;
		if (!c) return true;
		if (c.y) return c.y.every(function(q) { return A.cumple(q, v); });
		if (c.o) return c.o.some(function(q) { return A.cumple(q, v); });
		i = c.indexOf(":"); k = c.slice(0, i); x = c.slice(i + 1);
		switch (i < 0 ? "" : k) {
			case "": return v.hitos.indexOf(c) >= 0;
			case "lugar": return A.superado(x, v);
			case "llave": return v.llaves.indexOf(x) >= 0;
			case "paso": return v.pasos.indexOf(x) >= 0;
			case "decision": return !!v[x];
			case "mano": return v.mano === x;
			case "bandera": return String(v.banderas[x.split("=")[0]]) === x.split("=")[1];
		}
		return false;
	},
	/** ¿Se puede pisar una ruta? Un paso cerrado se abre con su llave (v.pasos) o, si la ruta tiene condición, cuando se cumple. */
	rutaAbierta: function(r, v) { return r.corte ? v.pasos.indexOf(r.corte.id) >= 0 || (!!r.abre && Game.Aventura.cumple(r.abre, v)) : Game.Aventura.cumple(r.abre, v); },
	/** "superado" | "abierto" | "cerrado" | "oculto" (camino secreto sin descubrir). */
	estado: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id), g, si = function(x) { return A.superado(x, v); }, region;
		if (!n) return "oculto";
		if (n.abre && v.hitos.indexOf(n.abre) < 0) return "oculto";
		if (A.hecho(id, v)) return "superado";
		region = A.regionDe(id);
		g = A.grafo(region);
		if (region && /cerrado|oculto/.test(A.estado(g.mundo, v))) return "cerrado";
		if (!(n.requiere || []).every(si)) return "cerrado";
		if (id === g.INICIO || n.abre || si(id)) return "abierto";
		if (g.RUTAS.some(function(r) { return A.rutaAbierta(r, v) && ((r.de === id && si(r.a)) || (r.a === id && si(r.de))); })) return "abierto";
		return A.todos().some(function(x) { return A.nodo(x).lleva === id && si(x); }) ? "abierto" : "cerrado";   // atajo desde una región
	},
	/** Camino más corto dentro de un mismo mapa, pasando solo por lugares que dejan pasar; null si no hay. */
	camino: function(de, a, v) {
		var A = Game.Aventura, region = A.regionDe(a), g = A.grafo(region), cola = [[de]], vistos = [de], c, k;
		if (A.regionDe(de) !== region) return null;
		var seguir = function(x) {
			if (vistos.indexOf(x) < 0 && /superado|abierto/.test(A.estado(x, v))) { vistos.push(x); cola.push(c.concat(x)); }
		};
		while ((c = cola.shift())) {
			k = c[c.length - 1];
			if (k === a) return c;
			if (k === de || A.superado(k, v)) g.RUTAS.forEach(function(r) { if (A.rutaAbierta(r, v)) { if (r.de === k) seguir(r.a); else if (r.a === k) seguir(r.de); } });
		}
		return null;
	},
	/** Qué falta para un lugar cerrado, en palabras. */
	requisito: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id), falta = (n.requiere || []).filter(function(x) { return !A.superado(x, v); });
		if (falta.length && n.sellos) {
			n = Game.Atlas.sellos(id, v).filter(function(s) { return s.encendido; }).map(function(s) { return A.nodo(s.id).nombre; });
			return "Una barrera la cierra. Cada Nexo guarda uno de sus tres sellos." + (n.length ? " Ya brilla el del " + n.join(" y el del ") + "." : "");
		}
		return falta.length ? "Supera antes " + falta.map(function(x) { return Game.Atlas.nombre(x, v); }).filter(function(x, i, l) { return l.indexOf(x) === i; }).join(", ") + "." : "Supera antes un lugar vecino.";
	},

	// ---------------------------------------------------------------- personajes
	npc: function(id) { return Object.prototype.hasOwnProperty.call(Game.NPCS, id) ? Game.NPCS[id] : null; },
	/** Nombre visible de quien habla. */
	nombreDe: function(quien) { var n = Game.Aventura.npc(quien); return n ? n.nombre : (quien === "tu" ? "Tú" : Game.VOCES[quien] || quien || ""); },
	/** Invocador de paso: cambia cada tres victorias y, con la historia, aparecen los más expertos. */
	dePaso: function(id, v) {
		var A = Game.Aventura, l = ["paso_curioso"];
		if (A.superado("umbra/molino_greta", v)) l.push("paso_calculista");
		if (A.superado("ferrum/sotano", v)) l.push("paso_veterano");
		return l[Math.floor((v.contadores.porNodo[id] || 0) / Game.ECONOMIA.de_paso.rival_nuevo_cada_victorias) % l.length];
	},
	/** Rival del siguiente combate de un lugar; "" si ahí no se combate. */
	npcDe: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id);
		if (Game.Actividades.de(id)) return Game.Actividades.rivalDe(id, v) || n.duelos[0];
		if (n.npcSegunMano) return n.npcSegunMano[Game.Postura.mano(v) || "abierta"];
		if (n.duelos) return n.duelos[Math.min(v.duelo[id] || 0, n.duelos.length - 1)];
		return n.npc === "paso_*" ? A.dePaso(id, v) : n.npc || "";
	},
	/** Rivales entre los que se puede elegir: el que toca; con el lugar superado, todos los suyos; y el de práctica. */
	rivales: function(id, v) {
		if (Game.Actividades.de(id)) return [Game.Aventura.npcDe(id, v)];
		var A = Game.Aventura, n = A.nodo(id), toca = A.npcDe(id, v), l = n.duelos && A.hecho(id, v) ? n.duelos.slice() : toca ? [toca] : [];
		if (n.practica) l.push(n.practica);
		return l;
	},
	tiendaDe: function(id, v) { var t = Game.Aventura.nodo(id).tienda; return !t ? "" : (typeof t === "string" ? t : t[Game.Postura.mano(v) || "abierta"]); },
	/** Música o cualquier otro campo que depende de la mano. */
	segunMano: function(x, v) { return !x || typeof x === "string" ? x || "" : x[Game.Postura.mano(v) || "abierta"]; },

	// ---------------------------------------------------------------- escenas (Game.Novela)
	vista: function(escena, sec, v) { return v.vistas[escena + ":" + sec] || 0; },
	/** Sección que se cuenta al entrar en un lugar; "" = directo al combate o a la tienda. */
	seccionDe: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id), E = Game.ESCENAS[n.escena], primera;
		if (!E) return "";
		primera = v.travesia > 1 && E.s.otra_travesia ? "otra_travesia" : "antes";
		if (!A.vista(n.escena, "antes", v) && !A.vista(n.escena, "otra_travesia", v)) return primera;
		return A.hecho(id, v) && E.s.repetir ? "repetir" : "";
	},
	/** Escena suelta que toca al abrir el mapa: {escena, sec} o null. Primero la que se ganó y no se vio; luego, prólogo y cierre de la temporada. */
	escenaPendiente: function(v) {
		var A = Game.Aventura, p = v.pendiente, n = p && A.nodo(p.nodo);
		if (n && Game.ESCENAS[n.escena] && Game.ESCENAS[n.escena].s[p.sec]) return {escena: n.escena, sec: p.sec, nodo: p.nodo, npc: p.npc};
		if (!A.vista("prologo", "antes", v) && !A.vista("prologo", "otra_travesia", v)) return {escena: "prologo", sec: v.travesia > 1 ? "otra_travesia" : "antes", nodo: "", npc: ""};
		if (A.temporada(v) && !A.vista("cierre_t1", "antes", v)) return {escena: "cierre_t1", sec: "antes", nodo: "", npc: ""};
		return null;
	},
	/** ¿Se han cruzado la torre y la zona muerta en esta travesía? */
	temporada: function(v) { return Game.Aventura.hecho("ferrum/torre", v) && Game.Aventura.hecho("veneno", v); },

	// ---------------------------------------------------------------- guardado
	vacio: function() {
		return {formato: 3, contenido: Game.Atlas.CONTENIDO, superados: [], previos: [], descubiertos: [], zonas: [], pasos: [], llaves: [], sellos: [], nuevos: [], destino: "", lugar: Game.AVENTURA.INICIO, nudos: 0, hitos: [], pistas: [], titulos: [],
			contadores: {jugadas: 0, ganadas: 0, perdidas: 0, racha: 0, perdonadas: 0, exhumadas: 0, victorias_sin_exhumar: 0, porNodo: {}},
			npcs: {}, banderas: {}, elecciones: {}, tendencia: 0, mano: "", manoPrevia: "", duelo: {}, vistas: {}, pendiente: null, viajes: [], apuesta: null, ultimo: "", actividad: null, codice: [], encargos: 0, acertijos: [], tiendas: {}, travesia: 1};
	},
	/** Guardado del formato 1 ({vencidos, lugar, respuestas}): lo ganado se conserva y Umbra y Ferrum quedan por jugar. */
	migrar: function(r) {
		var A = Game.Aventura, v = A.vacio(), gana = Array.isArray(r.vencidos) ? r.vencidos : [], q = r.respuestas && typeof r.respuestas === "object" ? r.respuestas : {};
		var hito = function(si, id) { if (si && v.hitos.indexOf(id) < 0) v.hitos.push(id); }, tiene = function(x) { return gana.indexOf(x) >= 0; };
		gana.forEach(function(id) {
			var n = A.nodo(id);
			if (!n || A.regionDe(id)) return;
			(n.region ? v.previos : v.superados).push(id);
			v.contadores.porNodo[id] = 1;
			v.contadores.ganadas++;
			v.contadores.jugadas++;
			if (!n.region && n.npc) { v.npcs[n.npc] = v.npcs[n.npc] || {}; v.npcs[n.npc].v = (v.npcs[n.npc].v || 0) + 1; v.npcs[n.npc].visto = 1; }
		});
		hito(tiene("bosque"), "rumbo_a_ferrum");
		hito(tiene("rayo"), "tormentas");
		hito(tiene("viento") || tiene("isla"), "isla_revelada");
		hito(tiene("hielo") && tiene("fuego"), "ceniza_helada");
		// opción 0 u 1 de cada pregunta antigua: la que acercaba a cada personaje
		[["brann", [0, 1, 0]], ["vesna", [1, 0, 1]]].forEach(function(x) {
			if (!Array.isArray(q[x[0]])) return;
			var c = 0;
			x[1].forEach(function(buena, i) { if (typeof q[x[0]][i] === "number") c += q[x[0]][i] === buena ? 1 : -1; });
			if (c) (v.npcs[x[0]] = v.npcs[x[0]] || {}).c = c > 0 ? 2 : -2;
		});
		if (A.nodo(r.lugar) && /superado|abierto/.test(A.estado(r.lugar, v))) v.lugar = r.lugar;
		return Game.Atlas.alDia(v, 0);
	},
	/** Guardado válido a partir de cualquier cosa: lo dañado, repetido o desconocido se ignora. */
	limpiar: function(r) {
		var A = Game.Aventura, v = A.vacio(), k;
		if (!r || typeof r !== "object") return v;
		if (r.formato !== 2 && r.formato !== 3) return r.vencidos ? A.migrar(r) : v;
		var num = function(x, min, max) { return typeof x === "number" && isFinite(x) && x === Math.floor(x) && x >= min && x <= max; };
		var texto = function(x) { return typeof x === "string" && x.length <= 60; };
		var lista = function(l, vale) { var o = []; if (Array.isArray(l)) l.forEach(function(x) { if (vale(x) && o.indexOf(x) < 0) o.push(x); }); return o; };
		var mapa = function(o, clave, valor) { var s = {}, x; if (o && typeof o === "object") for (x in o) if (clave(x) && valor(o[x])) s[x] = o[x]; return s; };
		var nodo = function(x) { return !!A.nodo(x); }, cuenta = function(x) { return num(x, 0, 1e9); }, hito = function(x) { return !!Game.Hitos.buscar(x); };
		v.superados = lista(r.superados, nodo);
		v.previos = lista(r.previos, nodo);
		v.hitos = lista(r.hitos, hito);
		v.descubiertos = lista(r.descubiertos, nodo);
		v.zonas = lista(r.zonas, function(x) { return nodo(x) && !!A.nodo(x).zona; });
		v.pasos = lista(r.pasos, function(x) { return typeof x === "string" && !!Game.Atlas.corte(x); });
		v.llaves = lista(r.llaves, function(x) { return Object.prototype.hasOwnProperty.call(Game.AVENTURA_LLAVES, x); });
		v.sellos = lista(r.sellos, nodo);
		v.nuevos = lista(r.nuevos, function(x) { return typeof x === "string" && Game.Atlas.valido(x, v); });
		v.viajes = lista(r.viajes, function(x) { return Object.prototype.hasOwnProperty.call(Game.ECONOMIA.viajes, x); });
		v.ultimo = texto(r.ultimo) ? r.ultimo : "";
		if (r.apuesta && nodo(r.apuesta.nodo) && A.npc(r.apuesta.npc) && num(r.apuesta.n, 1, 1e4)) v.apuesta = {nodo: r.apuesta.nodo, npc: r.apuesta.npc, n: r.apuesta.n};
		if (r.actividad && nodo(r.actividad.nodo) && Game.Actividades.de(r.actividad.nodo) && num(r.actividad.e, 0, A.nodo(r.actividad.nodo).duelos.length - 1))
			v.actividad = {nodo: r.actividad.nodo, e: r.actividad.e, pago: num(r.actividad.pago, 0, 1e4) ? r.actividad.pago : 0, pat: r.actividad.pat ? 1 : 0, jug: r.actividad.jug || r.actividad.e ? 1 : 0};
		v.codice = lista(r.codice, function(x) { return !!Game.Codice.buscar(x); });
		v.encargos = cuenta(r.encargos) ? r.encargos : 0;
		v.acertijos = lista(r.acertijos, function(x) { return Game.ACERTIJOS.some(function(a) { return a.id === x; }); });
		v.pistas = lista(r.pistas, hito);
		v.titulos = lista(r.titulos, texto);
		v.nudos = cuenta(r.nudos) ? r.nudos : 0;
		if (r.contadores && typeof r.contadores === "object") {
			for (k in v.contadores) if (cuenta(r.contadores[k])) v.contadores[k] = r.contadores[k];
			v.contadores.porNodo = mapa(r.contadores.porNodo, nodo, cuenta);
		}
		for (k in r.npcs || {}) if (A.npc(k) && r.npcs[k]) v.npcs[k] = mapa(r.npcs[k], function(x) { return /^(v|d|p|c|r|u|visto)$/.test(x); }, function(x) { return num(x, -99, 1e6); });
		v.banderas = mapa(r.banderas, texto, texto);
		v.elecciones = mapa(r.elecciones, texto, function(x) { return num(x, 0, 2); });
		v.vistas = mapa(r.vistas, texto, cuenta);
		v.duelo = mapa(r.duelo, nodo, function(x) { return num(x, 0, 5); });
		v.tendencia = num(r.tendencia, -999, 999) ? r.tendencia : 0;
		v.mano = /^(abierta|cerrada)$/.test(r.mano) ? r.mano : "";
		v.manoPrevia = /^(abierta|cerrada)$/.test(r.manoPrevia) ? r.manoPrevia : "";
		v.travesia = num(r.travesia, 1, 9999) ? r.travesia : 1;
		for (k in r.tiendas || {}) if (A.npc(k) && r.tiendas[k])
			v.tiendas[k] = {m: cuenta(r.tiendas[k].m) ? r.tiendas[k].m : 0, s: cuenta(r.tiendas[k].s) ? r.tiendas[k].s : -1, ids: lista(r.tiendas[k].ids, cuenta).slice(0, 20)};
		if (r.pendiente && nodo(r.pendiente.nodo) && texto(r.pendiente.sec)) v.pendiente = {nodo: r.pendiente.nodo, sec: r.pendiente.sec, npc: A.npc(r.pendiente.npc) ? r.pendiente.npc : ""};
		if (nodo(r.lugar) && /superado|abierto/.test(A.estado(r.lugar, v))) v.lugar = r.lugar;
		k = r.formato === 2 ? 0 : num(r.contenido, 1, Game.Atlas.CONTENIDO) ? r.contenido : 1;
		if (k < Game.Atlas.CONTENIDO) Game.Atlas.alDia(v, k);
		if (nodo(r.destino) && Game.Atlas.conocimiento(r.destino, v) !== "nada") v.destino = r.destino;
		return v;
	},
	leer: function() {
		var r = null;
		try { r = JSON.parse(window.localStorage.getItem(Game.Aventura.CLAVE) || "null"); } catch (e) { r = null; }
		return Game.Aventura.limpiar(r);
	},
	/** Guarda de una vez. Las nubes se despejan aquí: así lo que se abre y lo que se ve quedan siempre en el mismo guardado. */
	guardar: function(v) {
		Game.Atlas.revisar(v);
		try { window.localStorage.setItem(Game.Aventura.CLAVE, JSON.stringify(v)); } catch (e) { /* sin almacenamiento: no se guarda */ }
	},
	borrar: function() {
		try { window.localStorage.removeItem(Game.Aventura.CLAVE); } catch (e) { /* nada */ }
		Game.Aventura.salir();
	},
	/** Pruebas → Aventura → «Reiniciar modo historia»: todo desde el prólogo; el Álbum, los mazos y el récord de Versus no se tocan. */
	pedirReinicio: function() {
		if (typeof window === "undefined" || typeof window.confirm !== "function") return false;
		if (!window.confirm("La historia volverá a empezar desde el prólogo: se borran los lugares superados, las decisiones, las hazañas, los títulos y las coronas.\nSe conservan las cartas del Álbum, los mazos y el récord de Versus.\n¿Reiniciar el modo historia?")) return false;
		Game.Aventura.borrar();
		return true;
	},
	salir: function() { Game.Aventura.actual = null; Game.Aventura.rival = ""; },

	/** Otra travesía: la historia vuelve a empezar con las caras ya conocidas. Cartas, nudos, hazañas, títulos y lo descubierto del mapa se conservan. */
	nuevaTravesia: function(v) {
		var A = Game.Aventura, k;
		if (!A.vista("cierre_t1", "antes", v)) return false;
		A.ids("").forEach(function(id) { if (A.superado(id, v) && v.previos.indexOf(id) < 0) v.previos.push(id); });
		v.superados = [];
		v.manoPrevia = Game.Postura.mano(v);
		v.mano = "";
		v.tendencia = 0;
		v.banderas = {}; v.elecciones = {}; v.duelo = {}; v.vistas = {};
		v.pendiente = null;
		Game.Actividades.cancelar(v);
		v.actividad = null;
		v.lugar = Game.AVENTURA.INICIO;
		v.travesia++;
		for (k in v.npcs) { delete v.npcs[k].c; delete v.npcs[k].r; delete v.npcs[k].u; }
		A.guardar(v);
		return true;
	},

	// ---------------------------------------------------------------- cartas
	/** Id del catálogo de una carta de la historia (Game.CARTAS_HISTORIA: su criatura manda); 0 si no existe. */
	cartaHistoria: function(clave) {
		var x = Game.CARTAS_HISTORIA[clave], l = Game.CRIATURAS || [], i;
		if (!x) return 0;
		for (i = 0; i < l.length; i++) if (l[i].id === x[0]) return l[i].carta || 0;
		return 0;
	},
	/** Nombre de una carta de la historia: el de su criatura en la base. Las cartas no tienen nombre propio (regla de Yei, 26-dic-2026). */
	nombreCarta: function(clave) { var k = Game.CRIATURA_DE[Game.Aventura.cartaHistoria(clave)]; return k ? k.nombre : ""; },
	/** Cartas obtenidas de las colecciones de una región (Game.Hitos). */
	coleccion: function(region) {
		var d = Game.Album.leer(), sets = Game.Economia.REGION[region] || [], n = 0, id, c;
		for (id in d.cartas) { c = d.cartas[id].e === "o" && Game.Album.carta(+id); if (c && sets.indexOf(c.set) >= 0) n++; }
		return n;
	},
	/** Entrega una carta de la historia; repetida, da nudos. @return {{clave, id, nombre, repetida: nudos}|null} */
	darCarta: function(clave, v, origen) {
		var id = Game.Aventura.cartaHistoria(clave), x;
		if (!id) return null;
		x = {clave: clave, id: id, nombre: Game.Aventura.nombreCarta(clave), repetida: 0};
		if (!Game.Album.obtener(id, Date.now(), origen)) { x.repetida = Game.ECONOMIA.carta_repetida; v.nudos += x.repetida; }
		return x;
	},
	/** Entrega una carta cualquiera que aún no se tiene. @return {{clave, id, nombre, repetida}|null} null si ya se tenía */
	entregar: function(id, origen) {
		var k = Game.CRIATURA_DE[id];
		return Game.Album.estado(id) !== "obtenida" && Game.Album.obtener(id, Date.now(), origen) ? {clave: "", id: id, nombre: k ? k.nombre : "", repetida: 0} : null;
	},
	/**
	 * Retos de las cartas que guarda cada rival (Game.REPARTO.rivales, desde aventura/reparto.json; decisión de Yei, 26-dic-2026): la primera, al vencerlo;
	 * las demás, de una en una y en su orden. `c` = condición como las de Game.Hitos.conEstilo.
	 */
	RETOS: {
		vencer: {c: {}, t: "Gana el duelo y te confiará una de sus cartas."},
		vida: {c: {vida_min: 11}, t: "Gana con más de 10 de vida y te confiará otra carta."},
		exhumar: {c: {sin_exhumar: true}, t: "Gana sin exhumar y te confiará otra carta."},
		rapido: {c: {turnos_propios_max: 10}, t: "Gana en 10 turnos tuyos o menos y te confiará otra carta."},
		figura: {c: {cualquiera: [{motivo: "nexos"}, {motivo: "triada"}]}, t: "Gana por los Nexos o por la Tríada y te confiará otra carta."}
	},
	/** El siguiente reto de un rival: [reto, id de la carta], o null si ya te lo dio todo. */
	retoDe: function(npc) { return (Game.REPARTO.rivales[npc] || []).filter(function(x) { return Game.Album.estado(x[1]) !== "obtenida"; })[0] || null; },
	/** Carta que se gana con esta victoria (como mucho una por duelo), o null. */
	cartaDeRival: function(r) {
		var x = r.ganador > 0 ? Game.Aventura.retoDe(r.npc) : null;
		return x && Game.Hitos.conEstilo(Game.Aventura.RETOS[x[0]].c, r) ? Game.Aventura.entregar(x[1], "Duelo: " + Game.Aventura.npc(r.npc).nombre) : null;
	},
	/** Cartas de las hazañas ya hechas que aún no se tienen (también las hechas antes de que dieran carta). */
	cartasDeHazanas: function(v) {
		return v.hitos.map(function(h) { var id = Game.REPARTO.hazanas[h]; return id ? Game.Aventura.entregar(id, "Hazaña: " + Game.Hitos.buscar(h).nombre) : null; }).filter(Boolean);
	},
	/** Apunta las hazañas que se cumplen ahora y entrega lo suyo. @return {Array} lo que da cada una (Game.Hitos.conceder) */
	hazanas: function(v, r) {
		return Game.Hitos.evaluar(v, r, Game.Aventura.coleccion).map(function(h) {
			var p = Game.Hitos.conceder(h, v);
			if (p.carta) p.entrega = Game.Aventura.darCarta(p.carta, v, "Hazaña: " + h.nombre);
			return p;
		});
	},

	// ---------------------------------------------------------------- combate
	/** Empieza el combate de un lugar. garantia = duelo con garantía. @return {boolean} false si está cerrado, sin pagar el viaje, sin fondos o sin rival */
	jugar: function(id, npc, garantia) {
		var A = Game.Aventura, v = A.leer(), n = A.nodo(id);
		if (!n || !/superado|abierto/.test(A.estado(id, v))) return false;
		npc = npc === "paso_*" || !npc ? A.npcDe(id, v) : npc;
		if (Game.Actividades.de(id)) {   // solo con el pase, y contra quien toca
			npc = Game.Actividades.rivalDe(id, v);
			if (npc) v.actividad.jug = 1;
		}
		if (!A.npc(npc) || !A.npc(npc).rango || Game.Economia.viaje(id, v)) return false;
		Game.Economia.devolver(v);   // la de un duelo que se quedó a medias
		if (garantia && !Game.Economia.reservar(id, npc, v)) return false;
		v.lugar = id;
		A.guardar(v);
		A.actual = id;
		A.rival = npc;
		return Game.elegirModo("cpu");
	},
	nivel: function() { var n = Game.Aventura.npc(Game.Aventura.rival); return n && Game.NIVELES_IA[n.rango] ? n.rango : "APRENDIZ"; },
	/** Parte del mazo de un rival que es de su elemento. */
	PARTE_ELEMENTO: 0.5,
	/** Mazo del rival en curso, o null (uno al azar). */
	mazoRival: function() {
		var n = Game.Aventura.npc(Game.Aventura.rival), l = n && n.mazo ? Game.Aventura.mazoDe(n) : [];
		return l.length ? l : null;
	},
	/**
	 * Mazo de un personaje: el hecho de su set con la mitad de las cartas cambiadas por otras de su elemento (n.elemento), del mismo maná (±1) y el nivel más
	 * parecido, para que se note quién es sin cambiar su fuerza. Primero salen las cartas sin ilustración y, si queda alguna, se cambia por la más parecida
	 * de las disponibles. Siempre el mismo. @return {Array<number>} ids
	 */
	mazoDe: function(n) {
		var cat = Game.CARTAS || [], l = Engine.mazoHecho(cat, n.mazo).slice(), tope = Engine.rule(Game, "MAX_DECK_MANA"), dentro = {}, total = 0, propias = 0, meta, mana, es;
		mana = function(c) { return Math.floor((c.ranks[0] + c.ranks[1] + c.ranks[2] + c.ranks[3]) / 4); };
		es = function(c) { return Game.Aventura.elementoDe(c) === n.elemento; };
		l.forEach(function(c) { dentro[c.id] = 1; total += mana(c); if (es(c)) propias++; });
		meta = n.elemento ? Math.round(l.length * Game.Aventura.PARTE_ELEMENTO) : 0;
		cat.filter(function(c) { return es(c) && !dentro[c.id] && Game.cartaDisponible(c.id); }).forEach(function(c) {
			var i, mejor = -1, nota = 1e9, d, x;
			if (propias >= meta) return;
			for (i = 0; i < l.length; i++) {
				d = mana(c) - mana(l[i]);
				if (es(l[i]) || Math.abs(d) > 1 || total + d > tope) continue;
				x = Math.abs(d) * 4 + Math.abs(c.level - l[i].level) * 2 + (Game.cartaDisponible(l[i].id) ? 1 : 0);
				if (x < nota) { nota = x; mejor = i; }
			}
			if (mejor < 0) return;
			total += mana(c) - mana(l[mejor]);
			l[mejor] = c;
			dentro[c.id] = 1;
			propias++;
		});
		l.forEach(function(v, i) {
			var mejor = null, nota = 1e9;
			if (Game.cartaDisponible(v.id)) return;
			cat.forEach(function(c) {
				var d = mana(c) - mana(v), x = Math.abs(d) * 4 + Math.abs(c.level - v.level) * 2 + (c.set === v.set ? 0 : 1);
				if (x >= nota || dentro[c.id] || Math.abs(d) > 1 || total + d > tope || Game.Aventura.elementoDe(c) !== Game.Aventura.elementoDe(v) || !Game.cartaDisponible(c.id)) return;
				nota = x; mejor = c;
			});
			if (!mejor) return;
			total += mana(mejor) - mana(v);
			dentro[mejor.id] = 1;
			l[i] = mejor;
		});
		return l.map(function(c) { return c.id; });
	},
	/** Número del elemento de una carta del catálogo (0 = sin elemento). */
	elementoDe: function(c) { return typeof c.element === "string" ? Engine.ELEMENTS[c.element] || 0 : c.element || 0; },
	/**
	 * Manera de jugar del rival en curso (n.ia: {ofensivo, pesos}), encima de su nivel: cambia lo que valora, no lo lista que es. Los pesos multiplican a los del
	 * nivel. Los pesos de cada quien se miden con test/medir_rivales.js. @param {object} ia la recién creada con createAI
	 */
	darEstilo: function(ia, n) {
		var b = ia && ia.nivel, e = n && n.ia, r, k;
		if (!b || !e) return ia;
		r = {};
		for (k in b) r[k] = b[k];
		if (e.ofensivo) r.ofensivo = Math.max(b.ofensivo || 0, e.ofensivo);
		r.pesos = {};
		for (k in b.pesos || {}) r.pesos[k] = b.pesos[k];
		for (k in e.pesos || {}) r.pesos[k] = (r.pesos[k] === undefined ? 1 : r.pesos[k]) * e.pesos[k];
		ia.nivel = r;
		return ia;
	},

	/** Frase de un personaje para un momento del combate; rota con `n`. */
	frase: function(npc, momento, n) {
		var p = Game.Aventura.npc(npc), l = p && p.f && p.f[momento];
		return l && l.length ? l[Math.abs(n || 0) % l.length] : "";
	},

	/**
	 * El combate terminó. Todo se resuelve sobre una copia y se guarda de una vez; el mismo duelo (`r.id`) no se cobra dos veces. r = {id, nodo, npc, ganador: 1 | -1 | 0, motivo, turnosPropios, segundosActivos, vidaFinal, exhumaciones}. Guarda y devuelve
	 * {lugar, npc, ganador, primera, premio, abre: [lugares], hazanas, cartas, escena: hay una escena por ver}.
	 */
	alTerminar: function(r) {
		var A = Game.Aventura, v = A.leer(), n = A.nodo(r.nodo), c = v.contadores, g = 0, p, E, sec, practica, x, x0, antes, clave, act;
		if (!n || !A.npc(r.npc) || (r.id && r.id === v.ultimo)) return null;
		if (r.id) v.ultimo = r.id;
		var o = {lugar: r.nodo, npc: r.npc, ganador: r.ganador, nuevos: [], primera: false, premio: null, abre: [], hazanas: [], cartas: [], reto: "", animo: false, escena: false, actividad: null, encargo: 0, piezas: []};
		A.jugadas++;
		E = Game.ESCENAS[n.escena];
		practica = r.npc === n.practica;
		p = v.npcs[r.npc] || (v.npcs[r.npc] = {});
		antes = A.todos().filter(function(id) { return /superado|abierto/.test(A.estado(id, v)); });
		if (v.apuesta && v.apuesta.nodo === r.nodo && v.apuesta.npc === r.npc) { g = v.apuesta.n; v.apuesta = null; } else Game.Economia.devolver(v);
		act = !!Game.Actividades.de(r.nodo);   // sus rondas ni pagan ni cobran: todo va en el premio final
		if (act) o.premio = {total: 0, mueve: 0, base: 0, factor: 0, estilo: 0, perdonado: 0, garantia: 0, detalle: []};
		else o.premio = Game.Economia.premio(r, A.npc(r.npc).rango, (g ? p.p : p.v) || 0, /^paso_/.test(r.npc) || practica, {practica: practica, garantia: g, saldo: v.nudos});
		v.nudos += o.premio.mueve;
		if (g && r.ganador > 0) p.p = (p.p || 0) + 1;
		c.jugadas++;
		c.exhumadas += r.exhumaciones || 0;
		p.visto = 1;
		p.u = r.ganador;
		if (r.ganador > 0) {
			c.ganadas++;
			c.racha = 0;
			p.v = (p.v || 0) + 1;
			if (!r.exhumaciones) c.victorias_sin_exhumar++;
			if (!practica) {
				c.porNodo[r.nodo] = (c.porNodo[r.nodo] || 0) + 1;
				if (!act && !A.hecho(r.nodo, v)) {
					x = n.duelos ? n.duelos.indexOf(r.npc) + 1 : 1;
					if (n.duelos) v.duelo[r.nodo] = x;
					if (!n.duelos || x >= n.duelos.length) { v.superados.push(r.nodo); o.primera = true; }
				}
			}
		} else if (r.ganador < 0) {
			c.perdidas++;
			c.racha++;
			if (practica || c.racha >= Game.ECONOMIA.recuperacion.derrotas_seguidas) c.perdonadas++;   // ni practicar ni una mala racha quitan fama
			o.animo = c.racha >= Game.ECONOMIA.recuperacion.derrotas_seguidas;
			p.d = (p.d || 0) + 1;
		}
		if (act && (o.actividad = Game.Actividades.resolver(r.nodo, r.ganador, v))) {
			if (o.actividad.fin && !A.hecho(r.nodo, v)) { v.superados.push(r.nodo); o.primera = true; }
			if (o.actividad.pieza) o.piezas.push(o.actividad.pieza);
			if (o.actividad.titulo) o.titulo = o.actividad.titulo;
		} else if (!act && !practica) o.encargo = Game.Tablon.cobrar(r, v);
		o.piezas = o.piezas.concat(Game.Codice.revisar(v));
		if (E && !practica && r.ganador && !(act && !o.actividad)) {   // escena de después: la primera victoria y la primera derrota de cada lugar
			sec = r.ganador > 0 ? (E.s["victoria:" + r.npc] ? "victoria:" + r.npc : "victoria") : "derrota";
			if (E.s[sec] && !A.vista(n.escena, sec, v) && !(v.pendiente && /^victoria/.test(v.pendiente.sec))) { v.pendiente = {nodo: r.nodo, sec: sec, npc: r.npc}; o.escena = true; }
		}
		if (o.primera && n.carta && !(E && Game.Novela.entrega(E, n.carta)) && (x0 = A.darCarta(n.carta, v, n.nombre))) o.cartas.push(x0);
		o.hazanas = A.hazanas(v, r);
		o.hazanas.forEach(function(h) { if (h.entrega) o.cartas.push(h.entrega); });
		if ((x0 = A.cartaDeRival(r))) {
			x0.rival = A.npc(r.npc).nombre;
			o.cartas.push(x0);
			o.reto = (x = A.retoDe(r.npc)) ? A.RETOS[x[0]].t : "";
		}
		o.cartas = o.cartas.concat(A.cartasDeHazanas(v));
		clave = function(id) { return /superado|abierto/.test(A.estado(id, v)) && antes.indexOf(id) < 0; };
		o.abre = A.todos().filter(clave);
		A.guardar(v);
		return o;
	}
};
