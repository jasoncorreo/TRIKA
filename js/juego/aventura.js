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
 *   lugar, nudos, hitos, pistas, titulos, medallas {id: metal 1-3}, contadores {jugadas, ganadas, perdidas, exhumadas, victorias_sin_exhumar, nexos, triadas, copas, porNodo: {lugar: victorias}}
 *   npcs {id: {v, d: victorias y derrotas de quien juega, c: confianza, r: respeto, u: último resultado, visto}} | nombres: [de quién se ha oído el nombre] (Game.Nombres)
 *   banderas, elecciones {id: opción}, tendencia (> 0 mano abierta), mano (decidida en la historia), manoPrevia (la de la travesía anterior)
 *   duelo {lugar: por cuál va, si tiene varios} | vistas {"escena:sección": veces} | pendiente {nodo, sec, npc} (escena ganada y sin ver)
 *   viajes: destinos cuyo primer viaje ya se pagó | apuesta {nodo, npc, n}: garantía apartada del duelo en curso | ultimo: id del último duelo cobrado
 *   descubiertos, zonas, pasos, llaves, sellos, nuevos, destino, contenido: lo que se sabe del mapa (Game.Atlas, js/juego/atlas.js)
 *   actividad, codice, encargos, acertijos: Game.Actividades, Game.Codice y Game.Tablon (js/juego/actividades.js)
 *   visita {id, nodo, n}: rival errante que espera en un lugar (Game.AVENTURA_VISITAS), o null | visitas {id: {g, s, n}}: victorias al último encuentro, al último
 *   sorteo y encuentros jugados | rotas, revision: cartas rotas y la última revisión de Tabitha (js/juego/costura.js) | adornos, billetes, compras, mapas, mapa, mapasN, mapaDesde, vitrina, chatarra: Game.Bazar (js/juego/bazar.js)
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
		return !!n && v.superados.indexOf(n.region ? Game.AVENTURA_REGIONES[n.region].fin : id) >= 0 && v.mapa !== id;   // con otro mapa del mismo tesoro, vuelve a estar por hacer
	},
	/** ¿Deja pasar? (hecho ahora o en una travesía anterior) */
	superado: function(id, v) { return v.previos.indexOf(id) >= 0 || Game.Aventura.hecho(id, v); },
	/**
	 * Condición declarativa (puro): sin condición, sí; {y: [...]} todas; {o: [...]} alguna; "lugar:id" superado; "llave:id" (Game.AVENTURA_LLAVES);
	 * "paso:id" abierto; "bandera:clave=valor"; "decision:mano" ya se eligió; "mano:abierta"; "mapa:lugar" y "compra:llave" se compraron (Game.Bazar); y sin prefijo, una hazaña.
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
			case "mapa": return v.mapas.indexOf(x) >= 0;
			case "compra": return v.compras.indexOf(x) >= 0;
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
		if (n.abre && !A.cumple(n.abre, v)) return "oculto";
		if (A.hecho(id, v)) return "superado";
		region = A.regionDe(id);
		g = A.grafo(region);
		if (region && /cerrado|oculto/.test(A.estado(g.mundo, v))) return "cerrado";
		if (A.faltan(id, v).length) return "cerrado";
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
	/** Lugares que hay que superar antes. Quien ya había entrado en una región cuando su camino cambió (la costa, 31-dic-2026) no se queda fuera. */
	faltan: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id), l = (n.requiere || []).filter(function(x) { return !A.superado(x, v); });
		if (!l.length || !n.region) return l;
		return v.travesia === 1 && v.viajes.indexOf(id) >= 0 || A.ids(n.region).some(function(x) { return A.superado(x, v) || A.vista(A.nodo(x).escena, "antes", v); }) ? [] : l;
	},
	/** Nivel de un rival: el suyo, o el que diga el lugar. */
	rangoEn: function(npc, id) { var A = Game.Aventura, n = id && A.nodo(id), N = A.npc(npc); return n && n.nivel && n.nivel[npc] || (N ? N.rango : ""); },
	/** Qué falta para un lugar cerrado, en palabras. */
	requisito: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id), falta = A.faltan(id, v);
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
		if (n.tipo === "tesoro") return v.mapa === id ? n.npc : "";   // un duelo por mapa
		if (n.npcSegunMano) return n.npcSegunMano[Game.Postura.mano(v) || "abierta"];
		if (n.duelos) return n.duelos[Math.min(v.duelo[id] || 0, n.duelos.length - 1)];
		return n.npc === "paso_*" ? A.dePaso(id, v) : n.npc || "";
	},
	/** Rivales entre los que se puede elegir: el que toca; con el lugar superado, todos los suyos; y el de práctica. */
	rivales: function(id, v) {
		if (Game.Actividades.de(id)) return [Game.Aventura.npcDe(id, v)];
		var A = Game.Aventura, n = A.nodo(id), toca = n.unica && A.hecho(id, v) ? "" : A.npcDe(id, v), l = n.duelos && A.hecho(id, v) ? n.duelos.slice() : toca ? [toca] : [];
		if (n.practica) l.push(n.practica);
		return l;
	},
	/** Rival secreto que espera en un lugar (campo `retador`: {npc, escena, tras, aviso, acercarse}), ya superado, cuando se ha contado la escena `tras`; o el errante que está de paso. null si no hay nadie. */
	retador: function(id, v) {
		var A = Game.Aventura, r = (A.nodo(id) || {}).retador, x = A.visita(v);
		if (x && x.nodo === id) return x;
		return r && A.hecho(id, v) && A.vista(r.tras, "antes", v) ? r : null;
	},
	/** ¿Se ha ido ya a verlo? Con un errante, en este encuentro. */
	retadorVisto: function(r, v) { return Game.Aventura.vista(r.escena, "antes", v) > (r.errante ? v.visita.n : 0); },
	/** El que ya espera y todavía no se ha ido a ver, o null. */
	retadorNuevo: function(v) {
		var A = Game.Aventura;
		return A.todos().map(function(id) { return A.retador(id, v); }).filter(function(r) { return r && !A.retadorVisto(r, v); })[0] || null;
	},
	/** Escena que cuenta los duelos de un lugar contra ese rival. */
	escenaDe: function(id, npc) { var n = Game.Aventura.nodo(id), x = Game.AVENTURA_VISITAS[npc]; return x && n.tipo !== "tesoro" ? x.escena : n.retador && n.retador.npc === npc ? n.retador.escena : n.escena; },

	// ---------------------------------------------------------------- rivales errantes (Game.AVENTURA_VISITAS)
	ahora: function() { return new Date(); },
	azar: function() { return Math.random(); },
	/** ¿Es de noche en el reloj de quien juega? h = [desde, hasta]. */
	esNoche: function(h) { var x = Game.Aventura.ahora().getHours(); return x >= h[0] || x < h[1]; },
	/** El errante que espera en algún lugar: {npc, escena, aviso, acercarse, nodo, errante}, o null. */
	visita: function(v) {
		var A = Game.Aventura, x = v.visita, r = x && Game.AVENTURA_VISITAS[x.id];
		return r ? {npc: r.npc, escena: r.escena, aviso: r.aviso.replace("{lugar}", A.nodo(x.nodo).nombre), acercarse: r.acercarse, nodo: x.nodo, errante: 1} : null;
	},
	/** ¿Aparece alguien? Un sorteo por victoria nueva, cuando ya han pasado bastantes desde el último encuentro. Cambia `v` y dice si hay que guardarlo. */
	sortearVisita: function(v) {
		var A = Game.Aventura, g = v.contadores.ganadas;
		return !v.visita && Object.keys(Game.AVENTURA_VISITAS).some(function(id) {
			var r = Game.AVENTURA_VISITAS[id], x = v.visitas[id] || {g: 0, s: 0, n: 0}, van = g - x.g - r.cada, l;
			if (!A.superado(r.tras, v) || van < 0 || g <= x.s) return false;
			l = A.sitiosVisita(v);
			if (!l.length) return false;
			x.s = g;
			v.visitas[id] = x;
			if (A.azar() < (A.esNoche(r.horas) ? r.noche : r.dia) + r.suma * van) A.ponerVisita(id, v);
			return true;
		});
	},
	/** Lugares donde puede esperar un errante. */
	sitiosVisita: function(v) {
		var A = Game.Aventura;
		return A.todos().filter(function(q) { var n = A.nodo(q); return A.hecho(q, v) && !n.region && n.tipo !== "tesoro" && !Game.Actividades.de(q) && !A.retador(q, v) && !Game.Mercaderes.en(q, v); });
	},
	/** Lo deja esperando en uno de esos lugares, al azar. */
	ponerVisita: function(id, v) {
		var A = Game.Aventura, l = A.sitiosVisita(v);
		if (l.length) v.visita = {id: id, nodo: l[Math.min(l.length - 1, Math.floor(A.azar() * l.length))], n: A.vista(Game.AVENTURA_VISITAS[id].escena, "antes", v)};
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
		if (n.tipo === "tesoro") return v.mapa !== id ? "repetir" : A.vista(n.escena, "antes", v) ? "" : "antes";
		primera = v.travesia > 1 && E.s.otra_travesia ? "otra_travesia" : "antes";
		if (!A.vista(n.escena, "antes", v) && !A.vista(n.escena, "otra_travesia", v)) return primera;
		return A.hecho(id, v) && E.s.repetir ? "repetir" : "";
	},
	/** Escena suelta que toca al abrir el mapa: {escena, sec} o null. Primero la que se ganó y no se vio; luego, prólogo y cierre de la temporada. */
	escenaPendiente: function(v) {
		var A = Game.Aventura, p = v.pendiente, e = p && A.nodo(p.nodo) && A.escenaDe(p.nodo, p.npc);
		if (e && Game.ESCENAS[e]) {   // si la historia cambió y esa escena ya no depende del rival, vale la común: nadie pierde lo ganado
			var sec = Game.ESCENAS[e].s[p.sec] ? p.sec : /^victoria:/.test(p.sec) && Game.ESCENAS[e].s.victoria ? "victoria" : "";
			if (sec) return {escena: e, sec: sec, nodo: p.nodo, npc: p.npc};
		}
		if ((e = Game.Torneo.veredicto(v))) return e;
		if (!A.vista("prologo", "antes", v) && !A.vista("prologo", "otra_travesia", v)) return {escena: "prologo", sec: v.travesia > 1 ? "otra_travesia" : "antes", nodo: "", npc: ""};
		if ((e = Game.Costura.porHallar(v))) return {escena: Game.Costura.ESCENA, sec: "antes", nodo: e, npc: ""};   // detrás de otra puerta, en un lugar del tesoro
		if ((e = Game.Economia.rescate(v))) return {escena: e, sec: "antes", nodo: "", npc: ""};
		if (A.temporada(v) && !A.vista("cierre_t1", "antes", v)) return {escena: "cierre_t1", sec: "antes", nodo: "", npc: ""};
		return null;
	},
	/** ¿Se han cruzado en esta travesía la torre, la zona muerta y el camino de vuelta (capítulo 11)? */
	temporada: function(v) { return ["ferrum/torre", "veneno", "vuelta"].every(function(id) { return Game.Aventura.hecho(id, v); }); },

	// ---------------------------------------------------------------- guardado
	vacio: function() {
		return {formato: 3, contenido: Game.Atlas.CONTENIDO, superados: [], previos: [], descubiertos: [], zonas: [], pasos: [], llaves: [], sellos: [], nuevos: [], destino: "", lugar: Game.AVENTURA.INICIO, nudos: 0, hitos: [], pistas: [], titulos: [],
			contadores: {jugadas: 0, ganadas: 0, perdidas: 0, racha: 0, perdonadas: 0, exhumadas: 0, victorias_sin_exhumar: 0, nexos: 0, triadas: 0, copas: 0, porNodo: {}},
			npcs: {}, nombres: [], banderas: {}, elecciones: {}, tendencia: 0, mano: "", manoPrevia: "", duelo: {}, vistas: {}, pendiente: null, viajes: [], apuesta: null, ultimo: "", actividad: null, codice: [], medallas: {}, objetos: [], encargos: 0, acertijos: [], visita: null, visitas: {}, tiendas: {},
			adornos: [], billetes: {}, compras: [], mapas: [], mapa: "", copa: {s: 0, hasta: 0, d: ""}, bolsa: 0, mapasN: 0, mapaDesde: 0, vitrina: 0, chatarra: {}, album: {f: [], p: 0, c: 0}, fichas: [], mercaderes: {}, chismes: [], lecturas: [], rotas: {}, revision: null, paso: 0, travesia: 1};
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
		v.nombres = Game.Nombres.deAntes(v);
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
		v.adornos = lista(r.adornos, function(x) { return typeof x === "string" && !!Game.Bazar.de("adornos", x); });   // lo comprado, antes que los lugares: abre algunos
		v.compras = lista(r.compras, function(x) { return typeof x === "string" && !!Game.Bazar.de("llaves", x); });
		v.mapas = lista(r.mapas, function(x) { return typeof x === "string" && !!Game.Bazar.mapaDe(x); });
		v.mapa = v.mapas.indexOf(r.mapa) >= 0 ? r.mapa : "";
		["mapasN", "mapaDesde", "vitrina"].forEach(function(x) { if (cuenta(r[x])) v[x] = r[x]; });
		v.billetes = mapa(r.billetes, function(x) { return Object.prototype.hasOwnProperty.call(Game.BAZAR.billetes, x); }, function(x) { return num(x, 1, Game.Bazar.MAX_BILLETES); });
		v.chatarra = mapa(r.chatarra, function(x) { return !!Game.Bazar.de("chatarra", x); }, function(x) { return num(x, 1, 1e6); });
		if (r.album && typeof r.album === "object") v.album = {f: lista(r.album.f, function(x) { return Game.BAZAR.album.funciones.some(function(q) { return q.id === x; }); }),
			p: num(r.album.p, 0, 99) ? r.album.p : 0, c: num(r.album.c, 0, Game.BAZAR.album.huecos.precios.length) ? r.album.c : num(r.album.m, 1, 3) ? Math.min(Game.BAZAR.album.huecos.precios.length, r.album.m + 4) : 0};   // m = los estuches de antes (se partía de 5 mazos): quien los pagó conserva su sitio
		v.fichas = lista(r.fichas, function(x) { return typeof x === "string" && Game.Fichas.valida(x); });
		v.chismes = lista(r.chismes, function(x) { return typeof x === "string" && !!Game.Mercaderes.buscar(x); });
		v.lecturas = lista(r.lecturas, function(x) { return x === "destino" || !!Game.Mercaderes.lectura(x); });
		if (v.lecturas.length && v.lecturas[0] !== "destino") v.lecturas = ["destino"].concat(v.lecturas.filter(function(x) { return x !== "destino"; }));
		v.superados = lista(r.superados, nodo);
		v.previos = lista(r.previos, nodo);
		v.hitos = lista(r.hitos, hito);
		v.descubiertos = lista(r.descubiertos, nodo);
		v.zonas = lista(r.zonas, function(x) { return nodo(x) && !!A.nodo(x).zona; });
		v.pasos = lista(r.pasos, function(x) { return typeof x === "string" && !!Game.Atlas.corte(x); });
		v.llaves = lista(r.llaves, function(x) { return Object.prototype.hasOwnProperty.call(Game.AVENTURA_LLAVES, x); });
		v.sellos = lista(r.sellos, nodo);
		v.nuevos = lista(r.nuevos, function(x) { return typeof x === "string" && Game.Atlas.valido(x, v); });
		v.viajes = lista(r.viajes, function(x) { return Object.prototype.hasOwnProperty.call(Game.ECONOMIA.viajes, x) || Object.prototype.hasOwnProperty.call(Game.ECONOMIA.pasajes, x); });
		v.ultimo = texto(r.ultimo) ? r.ultimo : "";
		if (r.apuesta && nodo(r.apuesta.nodo) && A.npc(r.apuesta.npc) && num(r.apuesta.n, 1, 1e4)) v.apuesta = {nodo: r.apuesta.nodo, npc: r.apuesta.npc, n: r.apuesta.n};
		if (r.actividad && nodo(r.actividad.nodo) && Game.Actividades.de(r.actividad.nodo) && num(r.actividad.e, 0, Game.Actividades.rondas(r.actividad.nodo) - 1)) {
			v.actividad = {nodo: r.actividad.nodo, e: r.actividad.e, pago: num(r.actividad.pago, 0, 1e4) ? r.actividad.pago : 0, pat: r.actividad.pat ? 1 : 0, jug: r.actividad.jug || r.actividad.e ? 1 : 0};
			if (Game.Torneo.de(v.actividad.nodo)) {
				k = {nodo: v.actividad.nodo, e: v.actividad.e, pago: v.actividad.pago, pat: v.actividad.pat, jug: v.actividad.jug, s: r.actividad.s, w: r.actividad.w, l: r.actividad.l, p: r.actividad.p};
				v.actividad = Game.Torneo.limpiar(k, r.contadores && cuenta(r.contadores.jugadas) ? r.contadores.jugadas : 0);
			}
		}
		v.codice = lista(r.codice, function(x) { return !!Game.Codice.buscar(x); });
		v.medallas = mapa(r.medallas, function(x) { return !!Game.Medallas.buscar(x); }, function(x) { return num(x, 1, 3); });
		v.objetos = lista(r.objetos, function(x) { return typeof x === "string" && !!Game.Objetos.buscar(x); });
		v.encargos = cuenta(r.encargos) ? r.encargos : 0;
		v.acertijos = lista(r.acertijos, function(x) { return Game.ACERTIJOS.some(function(a) { return a.id === x; }); });
		v.pistas = lista(r.pistas, hito);
		v.titulos = lista(r.titulos, texto);
		v.nudos = cuenta(r.nudos) ? r.nudos : 0;
		if (r.contadores && typeof r.contadores === "object") {
			for (k in v.contadores) if (cuenta(r.contadores[k])) v.contadores[k] = r.contadores[k];
			v.contadores.porNodo = mapa(r.contadores.porNodo, nodo, cuenta);
		}
		if (r.copa && typeof r.copa === "object") v.copa = {s: num(r.copa.s, 0, Game.Torneo.MAXIMO) ? r.copa.s : 0, hasta: cuenta(r.copa.hasta) ? Math.min(r.copa.hasta, v.contadores.ganadas + 50) : 0, d: /^(fuera|campeon)$/.test(r.copa.d) ? r.copa.d : ""};
		for (k in r.npcs || {}) if (A.npc(k) && r.npcs[k]) v.npcs[k] = mapa(r.npcs[k], function(x) { return /^(v|d|p|c|r|u|visto)$/.test(x); }, function(x) { return num(x, -99, 1e6); });
		v.banderas = mapa(r.banderas, texto, texto);
		v.elecciones = mapa(r.elecciones, texto, function(x) { return num(x, 0, 2); });
		v.vistas = mapa(r.vistas, texto, cuenta);
		v.nombres = Array.isArray(r.nombres) ? lista(r.nombres, Game.Nombres.valido) : Game.Nombres.deAntes(v);
		v.duelo = mapa(r.duelo, nodo, function(x) { return num(x, 0, 5); });
		v.tendencia = num(r.tendencia, -999, 999) ? r.tendencia : 0;
		v.mano = /^(abierta|cerrada)$/.test(r.mano) ? r.mano : "";
		v.manoPrevia = /^(abierta|cerrada)$/.test(r.manoPrevia) ? r.manoPrevia : "";
		for (k in r.visitas || {}) if (Object.prototype.hasOwnProperty.call(Game.AVENTURA_VISITAS, k) && r.visitas[k]) v.visitas[k] = {g: cuenta(r.visitas[k].g) ? r.visitas[k].g : 0, s: cuenta(r.visitas[k].s) ? r.visitas[k].s : 0, n: cuenta(r.visitas[k].n) ? r.visitas[k].n : 0};
		if (r.visita && Object.prototype.hasOwnProperty.call(Game.AVENTURA_VISITAS, r.visita.id) && nodo(r.visita.nodo) && cuenta(r.visita.n) && A.hecho(r.visita.nodo, v)) v.visita = {id: r.visita.id, nodo: r.visita.nodo, n: r.visita.n};
		Game.Mercaderes.ids().forEach(function(id) {
			var x = r.mercaderes && r.mercaderes[id], o;
			if (!x || typeof x !== "object") return;
			o = v.mercaderes[id] = {g: cuenta(x.g) ? x.g : 0, s: cuenta(x.s) ? x.s : -1, n: cuenta(x.n) ? x.n : 0, nodo: "", hasta: 0, v: 0, a: ""};
			if (!nodo(x.nodo) || !A.hecho(x.nodo, v) || !cuenta(x.hasta) || Game.Mercaderes.en(x.nodo, v)) return;
			o.nodo = x.nodo; o.hasta = Math.min(x.hasta, v.contadores.ganadas + Game.Mercaderes.de(id).queda); o.v = x.v ? 1 : 0; o.a = typeof x.a === "string" && Game.Bazar.de("adornos", x.a) ? x.a : ""; if (x.p) o.p = 1;
		});
		for (k in Game.AVENTURA_VISITAS) delete v.banderas[k];   // «va en tu equipo», de cuando se unía (29-dic-2026)
		v.travesia = num(r.travesia, 1, 9999) ? r.travesia : 1;
		v.paso = num(r.paso, 0, Game.Torneo.MAXIMO) ? r.paso : 0;
		for (k in Game.COSTURA.rotas) if (r.rotas && r.rotas[k] && num(r.rotas[k].e, 1, 3) && num(r.rotas[k].c, 1, Game.MAX_CARD_ID) && Game.Album.disponible(r.rotas[k].c)) v.rotas[k] = {c: r.rotas[k].c, e: r.rotas[k].e};
		if (r.revision && typeof r.revision === "object" && /^\d{1,6}:\d{1,6}$/.test(r.revision.f)) v.revision = {f: r.revision.f, e: cuenta(r.revision.e) ? r.revision.e : 0, n: cuenta(r.revision.n) ? r.revision.n : 0, r: cuenta(r.revision.r) ? r.revision.r : 0};
		for (k in r.tiendas || {}) if (A.npc(k) && r.tiendas[k])
			v.tiendas[k] = {m: cuenta(r.tiendas[k].m) ? r.tiendas[k].m : 0, s: cuenta(r.tiendas[k].s) ? r.tiendas[k].s : -1, ids: lista(r.tiendas[k].ids, cuenta).slice(0, 20), r: cuenta(r.tiendas[k].r) ? r.tiendas[k].r : 0, d: r.tiendas[k].d ? 1 : 0};
		if (r.pendiente && nodo(r.pendiente.nodo) && texto(r.pendiente.sec)) v.pendiente = {nodo: r.pendiente.nodo, sec: r.pendiente.sec, npc: A.npc(r.pendiente.npc) ? r.pendiente.npc : ""};
		if (nodo(r.lugar) && /superado|abierto/.test(A.estado(r.lugar, v))) v.lugar = r.lugar;
		if (A.regionDe(v.lugar) && Game.Economia.viaje(v.lugar, v)) v.viajes.push(Game.Economia.tramo(v.lugar));   // ya estaba al otro lado antes de que hubiera pasaje
		k = Game.Economia.pasajePendiente(v);
		v.bolsa = k && num(r.bolsa, 1, k.precio) ? r.bolsa : 0;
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
		if (Game.Adornos) Game.Adornos.cargar();   // ya no se tiene ninguno
		Game.Aventura.salir();
	},
	salir: function() { Game.Aventura.actual = null; Game.Aventura.rival = ""; Game.Aventura.sinNombre = ""; Game.Trama.preparar(""); },

	/** Otra travesía: la historia vuelve a empezar con las caras ya conocidas. Cartas, nudos, hazañas, títulos, compras y lo descubierto del mapa se conservan. */
	nuevaTravesia: function(v) {
		var A = Game.Aventura, k;
		if (!A.vista("cierre_t1", "antes", v)) return false;
		Game.Fichas.recordar(v);
		A.ids("").forEach(function(id) { if (A.superado(id, v) && v.previos.indexOf(id) < 0) v.previos.push(id); });
		v.superados = v.superados.filter(function(id) { return A.nodo(id).tipo === "tesoro"; });
		v.manoPrevia = Game.Postura.mano(v);
		v.mano = "";
		v.tendencia = 0;
		v.banderas = {};
		v.visita = null;
		for (k in v.mercaderes) { v.mercaderes[k].nodo = ""; v.mercaderes[k].g = v.contadores.ganadas; }
		v.elecciones = {}; v.duelo = {}; v.vistas = {}; v.objetos = [];
		v.pendiente = null;
		v.copa.d = "";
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
	/** Entrega una carta cualquiera que aún no se tiene. @return {{clave, id, nombre, repetida, deposito}|null} null si ya se tenía; deposito = no cabe en el Álbum y espera en la tienda */
	entregar: function(id, origen) {
		var k = Game.CRIATURA_DE[id];
		return Game.Album.estado(id) !== "obtenida" && Game.Album.obtener(id, Date.now(), origen) ? {clave: "", id: id, nombre: k ? k.nombre : "", repetida: 0, deposito: Game.Album.enDeposito(id)} : null;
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
	/** Lo que guarda alguien: los rivales, varias cartas por retos; un entrenador del mundo, una sola, al vencerlo por primera vez (lista de Yei, 31-dic-2026). */
	guarda: function(npc) { var R = Game.REPARTO, e = R.entrenadores[npc]; return R.rivales[npc] || (e ? [["vencer", e]] : []); },
	/** El siguiente reto de un rival: [reto, id de la carta], o null si ya te lo dio todo. */
	retoDe: function(npc) { return Game.Aventura.guarda(npc).filter(function(x) { return Game.Album.estado(x[1]) !== "obtenida"; })[0] || null; },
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
		if (!A.npc(npc) || !A.npc(npc).rango || Game.Economia.viaje(id, v) || A.nodo(id) && A.nodo(id).unica && A.hecho(id, v)) return false;
		Game.Economia.devolver(v);   // la de un duelo que se quedó a medias
		if (garantia && !Game.Economia.reservar(id, npc, v)) return false;
		v.lugar = id;
		A.guardar(v);
		A.actual = id;
		A.rival = npc;
		A.sinNombre = Game.Nombres.sabe(npc, v) ? "" : Game.Nombres.anonimo(npc);
		Game.Trama.preparar(Game.Trama.de(id, npc, v));   // ¿un final que pide la historia, o un espejo?
		return Game.elegirModo("cpu");
	},
	nivel: function() { var T = Game.Trama, n; if (T.modo === "imposible") return T.NIVEL; n = T.nivel || (T.modo === "espejo" ? Game.Espejo.nivelDe(Game.Historial.leer().partidas) : Game.Aventura.rangoEn(Game.Aventura.rival, Game.Aventura.actual)); return Game.NIVELES_IA[n] ? n : Game.NIVEL_INICIAL; },
	/** Parte del mazo de un rival que es de su elemento. */
	PARTE_ELEMENTO: 0.5,
	/** Mazo del rival en curso, o null (uno al azar). */
	mazoRival: function() {
		var n = Game.Aventura.npc(Game.Aventura.rival), l = n && n.mazo ? Game.Aventura.mazoDe(n) : [];
		return l.length ? l : null;
	},
	/**
	 * Mazo de un personaje: el suyo (n.cartas, de aventura/mazos.json; Yei, 31-dic-2026: cada rival, el suyo). Sin él, su patrón: el hecho de su set con la mitad de las cartas cambiadas por otras de su elemento (n.elemento), del mismo maná (±1) y el nivel más
	 * parecido, para que se note quién es sin cambiar su fuerza. Primero salen las cartas sin ilustración y, si queda alguna, se cambia por la más parecida
	 * de las disponibles. Siempre el mismo. n.elemento2: un segundo elemento; n.gusta: cartas que prefiere, {cartas: [ids]} o {lado: n} (las que tienen un lado
	 * así de alto); n.mana: maná total de un mazo flojo a propósito. @return {Array<number>} ids
	 */
	mazoDe: function(n) {
		if (n.cartas) return n.cartas.slice();
		var cat = Game.CARTAS || [], l = Engine.mazoHecho(cat, n.mazo).slice(), tope = Engine.rule(Game, "MAX_DECK_MANA"), dentro = {}, total = 0, propias = 0, meta, mana, es;
		mana = function(c) { return Math.floor((c.ranks[0] + c.ranks[1] + c.ranks[2] + c.ranks[3]) / 4); };
		es = function(c) {
			var e = Game.Aventura.elementoDe(c), g = n.gusta || {};
			return !!e && (e === n.elemento || e === n.elemento2) || !!g.cartas && g.cartas.indexOf(c.id) >= 0 || !!g.lado && Math.max.apply(null, c.ranks) >= g.lado;
		};
		l.forEach(function(c) { dentro[c.id] = 1; total += mana(c); if (es(c)) propias++; });
		meta = n.elemento || n.gusta ? Math.round(l.length * Game.Aventura.PARTE_ELEMENTO) : 0;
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
		if (n.mana) Game.Aventura.aflojar(l, n.mana, mana);
		return l.map(function(c) { return c.id; });
	},
	/** Baja el maná de un mazo hasta `meta` cambiando sus cartas más caras por otras disponibles del mismo elemento que cuestan 1 o 2 menos. */
	aflojar: function(l, meta, mana) {
		var dentro = {}, total = 0, tope = 10, i, c, d;
		var barata = function(v) {
			return (Game.CARTAS || []).filter(function(x) { return !dentro[x.id] && mana(v) - mana(x) > 0 && mana(v) - mana(x) <= 2 && Game.Aventura.elementoDe(x) === Game.Aventura.elementoDe(v) && Game.cartaDisponible(x.id); })[0];
		};
		l.forEach(function(x) { dentro[x.id] = 1; total += mana(x); });
		while (total > meta && tope > 1) {
			for (i = 0; i < l.length && total > meta; i++) {
				if (mana(l[i]) !== tope || !(c = barata(l[i]))) continue;
				d = mana(l[i]) - mana(c);
				dentro[c.id] = 1;
				l[i] = c;
				total -= d;
			}
			tope--;
		}
	},
	/** Número del elemento de una carta del catálogo (0 = sin elemento). */
	elementoDe: function(c) { return typeof c.element === "string" ? Engine.ELEMENTS[c.element] || 0 : c.element || 0; },
	/**
	 * Manera de jugar del rival en curso (n.ia: {ofensivo, pesos}), encima de su nivel: cambia lo que valora, no lo lista que es. Los pesos multiplican a los del
	 * nivel; {azar: 1} = cada partida saca una manera distinta (Game.Aventura.ESTILOS); {copia: 1} = la que más se parece a como jugó la persona (Game.Aventura.copiar). Los pesos de cada quien se miden con test/medir_rivales.js. @param {object} ia la recién creada con createAI
	 */
	ESTILOS: [{ofensivo: 0.8, pesos: {line: 1.3, capture: 1.2}}, {pesos: {threat: 1.6, capture: 0.9}}, {pesos: {capture: 1.4}}, {pesos: {line: 1.5, threat: 0.8}}],
	darEstilo: function(ia, n) {
		var b = ia && ia.nivel, e = n && n.ia, r, k;
		if (!b || !e) return ia;
		if (e.copia) { e = Game.Aventura.COPIA.estilos[Game.Aventura.copiar(Game.Historial.leer().partidas)]; if (!e) return ia; }
		if (e.azar) e = Game.Aventura.ESTILOS[Math.floor(Game.Aventura.azar() * Game.Aventura.ESTILOS.length) % Game.Aventura.ESTILOS.length];
		r = {};
		for (k in b) r[k] = b[k];
		if (e.ofensivo) r.ofensivo = Math.max(b.ofensivo || 0, e.ofensivo);
		r.pesos = {};
		for (k in b.pesos || {}) r.pesos[k] = b.pesos[k];
		for (k in e.pesos || {}) r.pesos[k] = (r.pesos[k] === undefined ? 1 : r.pesos[k]) * e.pesos[k];
		ia.nivel = r;
		return ia;
	},

	/**
	 * RIVAL QUE COPIA (Yei, 31-dic-2026: «Sí, que copie»). Mira los últimos `mira` duelos contra la CPU que guardó este navegador (Game.Historial: solo los lee) y, desde
	 * `minimo`, dice en qué destaca la persona: cuántas cartas captura en cada turno, cuántas líneas hace y cuántas le capturan. Cada una se compara con lo `normal` y se divide
	 * entre `varia` (lo que cambia por azar en cinco duelos; medido con 60 partidas entre Guardianes). Si nada destaca, "" = juega equilibrado.
	 */
	COPIA: {mira: 5, minimo: 3, destaca: 1, turnos: 4, normal: {ataque: 0.72, lineas: 0.29, defensa: 0.72}, varia: {ataque: 0.05, lineas: 0.032, defensa: 0.05},
		estilos: {ataque: {ofensivo: 0.7, pesos: {capture: 1.5}}, defensa: {pesos: {threat: 1.5, exposure: 1.6, capture: 0.9}}, lineas: {pesos: {potMe: 1.6, line: 1.4}}}},
	/** @param {Array} partidas las del historial, de la más antigua a la más nueva. @return {string} "ataque" | "defensa" | "lineas" | "" */
	copiar: function(partidas) {
		var C = Game.Aventura.COPIA, s = {t: 0, c: 0, l: 0, rt: 0, rc: 0}, mejor = "", nota = C.destaca, x;
		var l = partidas.filter(function(p) {
			return p.modo === "cpu" && p.local === "azul" && p.jugadas.filter(function(j) { return j.j === "azul" && j.a === "coloca"; }).length >= C.turnos && !p.jugadas.some(function(j) { return j.por === "f1"; });
		}).slice(-C.mira);
		if (l.length < C.minimo) return "";
		l.forEach(function(p) {
			p.jugadas.forEach(function(j) {
				if (j.a !== "coloca") return;
				if (j.j === "azul") { s.t++; s.c += j.cap || 0; s.l += j.lin || 0; } else { s.rt++; s.rc += j.cap || 0; }
			});
		});
		x = {ataque: s.c / s.t - C.normal.ataque, lineas: s.l / s.t - C.normal.lineas, defensa: s.rt ? C.normal.defensa - s.rc / s.rt : 0};
		Object.keys(x).forEach(function(k) { var n = x[k] / C.varia[k]; if (n >= nota) { nota = n; mejor = k; } });
		return mejor;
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
		var A = Game.Aventura, v = A.leer(), n = A.nodo(r.nodo), c = v.contadores, g = 0, p, E, esc, sec, practica, x, x0, antes, clave, act, vis = Game.AVENTURA_VISITAS[r.npc], suelto = Game.DePaso.suelto(r.nodo, r.npc);
		if (!n || !A.npc(r.npc) || (r.id && r.id === v.ultimo)) return null;
		if (r.id) v.ultimo = r.id;
		if (Game.Trama.cierra()) return Game.Trama.terminar(r, v);   // derrota programada (ni coronas ni fama, y la historia sigue), partida que se repite o prueba suelta
		var o = {lugar: r.nodo, npc: r.npc, ganador: r.ganador, nuevos: [], primera: false, premio: null, abre: [], hazanas: [], cartas: [], reto: "", animo: false, escena: false, actividad: null, encargo: 0, piezas: [], medallas: [], anuncio: null, hebra: null};
		A.jugadas++;
		esc = A.escenaDe(r.nodo, r.npc);
		E = Game.ESCENAS[esc];
		practica = r.npc === n.practica;
		p = v.npcs[r.npc] || (v.npcs[r.npc] = {});
		antes = A.todos().filter(function(id) { return /superado|abierto/.test(A.estado(id, v)); });
		if (v.apuesta && v.apuesta.nodo === r.nodo && v.apuesta.npc === r.npc) { g = v.apuesta.n; v.apuesta = null; } else Game.Economia.devolver(v);
		act = !!Game.Actividades.de(r.nodo);   // sus rondas ni pagan ni cobran: todo va en el premio final
		if (act) o.premio = {total: 0, mueve: 0, base: 0, factor: 0, estilo: 0, perdonado: 0, garantia: 0, detalle: []};
		else o.premio = Game.Economia.premio(r, A.npc(r.npc).rango, (g ? p.p : p.v) || 0, Game.Economia.esPaso(r.npc) || practica, {practica: practica, garantia: g, saldo: v.nudos});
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
			if (r.motivo === "nexos") c.nexos++; else if (r.motivo === "triada") c.triadas++;
			if (!practica && !vis && !suelto) {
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
		if (r.ganador > 0) o.hebra = Game.Costura.hebra(r.npc, v);
		if (vis && r.ganador) {
			o.moxy = Game.Bazar.encuentro(r, v);
			if (o.moxy.carta) o.cartas.push(o.moxy.carta);
		}
		if (act && (o.actividad = Game.Actividades.resolver(r.nodo, r.ganador, v))) {
			if (o.actividad.fin && !A.hecho(r.nodo, v)) { v.superados.push(r.nodo); o.primera = true; }
			if (o.actividad.pieza) o.piezas.push(o.actividad.pieza);
			if (o.actividad.titulo) o.titulo = o.actividad.titulo;
			x0 = Game.Torneo.de(r.nodo);
			if (x0 && x0.anunciador) o.anuncio = [x0.anunciador, Game.Torneo.anuncio(o.actividad.torneo, r.ganador, r.npc, o.actividad.fin, v.contadores.jugadas)];
			x0 = o.actividad.fin && x0;
			if (x0) c.copas++;
			if (x0 && x0.carta && (x0 = A.entregar(x0.carta, n.nombre))) o.cartas.push(x0);   // la del torneo, la primera vez que se gana
			if (Game.Torneo.veredicto(v)) o.escena = true;   // la jueza habla siempre que se acaba una Copa
		} else if (!act && !practica) o.encargo = Game.Tablon.cobrar(r, v);
		o.piezas = o.piezas.concat(Game.Codice.revisar(v));
		if (E && !practica && !suelto && r.ganador && !(act && !o.actividad)) {   // escena de después: la primera victoria y la primera derrota de cada lugar
			x = o.actividad && o.actividad.torneo;   // en un torneo cuentan las rondas, no cada partida; las de ánimo salen siempre
			sec = x && !o.actividad.fin ? (x.pasa ? "victoria:ronda" + o.actividad.ronda : x.fuera ? "derrota" : "") : r.ganador > 0 ? (E.s["victoria:" + r.npc] ? "victoria:" + r.npc : "victoria") : "derrota";
			if (E.s[sec] && (vis || (x && x.siguiente) || !A.vista(esc, sec, v)) && !(v.pendiente && /^victoria/.test(v.pendiente.sec))) { v.pendiente = {nodo: r.nodo, sec: sec, npc: r.npc}; o.escena = true; }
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
		o.medallas = Game.Medallas.revisar(v);
		A.guardar(v);
		return o;
	}
};
