"use strict";

/**
 * ATLAS BAJO LAS NUBES (Aventura, 26-dic-2026; diseño: docs/ATLAS.md). Lo que se SABE de un lugar, aparte de si se puede VISITAR:
 *   conocimiento  "nada" (nubes; el mapa no lo nombra) | "avistado" (una silueta con «?») | "descubierto"            -> aquí
 *   acceso        "oculto" (secreto sin su hazaña) | "cerrado" | "abierto" | "superado"                             -> Game.Aventura.estado
 * Aquí también: los pasos cerrados que se ven en el mapa, las llaves que los abren y los sellos de la Arena.
 * Todo puro: `v` = guardado de Aventura. Las nubes se dibujan en js/grafica/nubes.js y el mapa en js/interfaz/mapa.js.
 *
 * Datos (js/datos/aventura.js):
 *   región.nubes  versión del mapa (CONTENIDO) desde la que ese mapa empieza cubierto; sin ella se ve entero
 *   nodo.claro    radio que se despeja al descubrirlo (px del mapa; Atlas.CLARO)
 *   nodo.zona     [x, y, radio] o lista de ellos: lo que se despeja al superarlo (revelado de la historia). No debe tocar un secreto: lo delataría
 *   nodo.silueta  cómo se llama mientras solo se adivina | nodo.muestra: lugares que descubre al superarlo, aunque no sean vecinos
 *   nodo.sellos   lugares cuyos sellos rompen su barrera (la Arena)
 *   ruta.callada  no descubre ni deja adivinar el otro extremo | ruta.corte: paso cerrado a la vista
 * Guardado (formato 3): v.descubiertos y v.zonas (lugares cuya zona ya se despejó), nunca píxeles; v.pasos (cortes abiertos), v.llaves y v.sellos;
 * v.nuevos = lo que el mapa aún no ha enseñado ("id", "zona:id", "paso:id", "sello:id", "llave:id"): si el juego se cierra a mitad, se ve al volver;
 * v.destino = lugar avistado que se marcó; v.contenido = versión del mapa. Lo descubierto no vuelve a cubrirse nunca, tampoco en otra travesía.
 */
Game.Atlas = {
	CONTENIDO: 2,   // sube al cubrir otro mapa o añadir lugares a uno que ya se jugaba: `alDia` pone al corriente las partidas guardadas
	CLARO: 130,
	CLARO_PASO: 75,       // alrededor de un paso cerrado que ya se conoce
	CLARO_ABIERTO: 105,   // y cuando se abre
	CLARO_LEJOS: 58,      // lo que deja distinguir la llave «niebla» en un lugar avistado
	SILUETA: "Algo entre las nubes",
	/** Con la llave «niebla», qué se distingue según el tipo de lugar. */
	CLASE: {region: "Parece una tierra entera, con sus propios caminos.", pueblo: "Se distinguen casas y humo.", capitulo: "Alguien espera ahí, con un mazo en la mano.", rival: "Alguien espera ahí, con un mazo en la mano.", opcional: "Se oyen voces de gente de paso.",
		salida: "Parece el final de esta tierra.", copa: "Suena a mucha gente junta.", expedicion: "Es un sitio para ir con provisiones.", jefe: "El aire tiembla. Quien esté ahí es fuerte.", final: "Todo lo demás parece llevar hasta ahí."},

	conNubes: function(region) { return !!Game.Aventura.grafo(region).nubes; },
	regiones: function() { return Object.keys(Game.AVENTURA_REGIONES).concat(""); },
	/** Rutas por las que se corre la voz de un lugar: ni secretas, ni calladas, ni las que aún no se pueden pisar. */
	vecinos: function(id, v) {
		var A = Game.Aventura, g = A.grafo(A.regionDe(id)), l = [];
		g.RUTAS.forEach(function(r) {
			var x = r.de === id ? r.a : r.a === id ? r.de : "";
			if (x && !r.secreta && !r.callada && A.rutaAbierta(r, v) && A.estado(x, v) !== "oculto") l.push(x);
		});
		return l;
	},
	/** Lo que se sabe de un lugar. En un mapa sin nubes se sabe todo menos lo secreto. */
	conocimiento: function(id, v) {
		var A = Game.Aventura, T = Game.Atlas, e = A.estado(id, v);
		if (e === "oculto") return "nada";   // un secreto solo existe cuando se consigue lo que lo abre
		if (!T.conNubes(A.regionDe(id)) || /abierto|superado/.test(e)) return "descubierto";
		// visto de lejos y aún cerrado: no se nombra hasta llegar (Yei, 1-ene-2027), salvo lo que enseña la historia (`muestra`: la Arena y sus sellos); en otra travesía ya se conoce
		if (v.descubiertos.indexOf(id) >= 0) return v.travesia > 1 || T.mostrado(id, v) ? "descubierto" : "avistado";
		return T.vecinos(id, v).some(function(x) { return v.descubiertos.indexOf(x) >= 0 || /abierto|superado/.test(A.estado(x, v)); }) ? "avistado" : "nada";
	},
	/** ¿Lo enseñó un lugar ya superado? */
	mostrado: function(id, v) { var A = Game.Aventura; return A.ids(A.regionDe(id)).some(function(x) { return (A.nodo(x).muestra || []).indexOf(id) >= 0 && A.superado(x, v); }); },
	/** Nombre que se puede decir de un lugar sin contar de más. */
	nombre: function(id, v) {
		var n = Game.Aventura.nodo(id), c = Game.Atlas.conocimiento(id, v);
		return c === "descubierto" ? Game.Nombres.lugar(id, v) : c === "avistado" ? n.silueta || Game.Atlas.SILUETA : "un lugar que aún no has visto";
	},
	/** Lo que se adivina de un lugar avistado: nada, o su clase si se tiene la llave «niebla». */
	clase: function(id, v) { return Game.Atlas.tiene("niebla", v) ? Game.Atlas.CLASE[Game.Aventura.nodo(id).tipo] || "" : ""; },

	// ---------------------------------------------------------------- llaves y pasos cerrados
	tiene: function(llave, v) { return v.llaves.indexOf(llave) >= 0; },
	/** «Con Dire Boar puedes apartar troncos y rocas.» La carta presta su poder; quien actúa es quien juega. */
	fraseLlave: function(k) { var L = Game.AVENTURA_LLAVES[k]; return "Con " + Game.Aventura.nombreCarta(L.carta) + " puedes " + L.hace + "."; },
	/** Todos los cortes de un mapa: [{r: ruta, i: su número, c: corte}]. */
	cortesDe: function(region) { return Game.Aventura.grafo(region).RUTAS.map(function(r, i) { return {r: r, i: i, c: r.corte}; }).filter(function(x) { return !!x.c; }); },
	corte: function(id) {
		var o = null;
		Game.Atlas.regiones().forEach(function(q) { Game.Atlas.cortesDe(q).forEach(function(x) { if (x.c.id === id) { o = x; o.region = q; } }); });
		return o;
	},
	/** Punto medio de una ruta, donde está el obstáculo. */
	medio: function(g, r) {
		var a = g.NODOS[r.de], b = g.NODOS[r.a], dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy) || 1, k = r.curva || 0;
		return {x: Math.round((a.x + b.x) / 2 - dy / l * k), y: Math.round((a.y + b.y) / 2 + dx / l * k)};
	},
	/**
	 * Pasos que se ven en un mapa: {id, i, r, c, x, y, abierto, listo}. Se ven cuando se conoce un extremo y el otro al menos se adivina; el obstáculo no
	 * cuenta nada de lo que hay detrás. listo = se tiene su llave y se puede llegar a uno de los extremos.
	 */
	pasos: function(region, v) {
		var A = Game.Aventura, T = Game.Atlas, g = A.grafo(region);
		return T.cortesDe(region).map(function(x) {
			var ka = T.conocimiento(x.r.de, v), kb = T.conocimiento(x.r.a, v), m = T.medio(g, x.r), si = A.rutaAbierta(x.r, v), llega = function(id) { return /abierto|superado/.test(A.estado(id, v)); };
			return {id: x.c.id, i: x.i, r: x.r, c: x.c, x: m.x, y: m.y, abierto: si, listo: !si && !!x.c.llave && T.tiene(x.c.llave, v) && (llega(x.r.de) || llega(x.r.a)),
				visto: ka !== "nada" && kb !== "nada" && (ka === "descubierto" || kb === "descubierto")};
		}).filter(function(p) { return p.visto; });
	},
	paso: function(id, v) { var x = Game.Atlas.corte(id); return x ? Game.Atlas.pasos(x.region, v).filter(function(p) { return p.id === id; })[0] || null : null; },
	/** Usa la llave en un paso: queda abierto para siempre. @return {number} coronas de agradecimiento, o -1 si no se podía (o ya estaba) */
	abrirPaso: function(id, v) {
		var p = Game.Atlas.paso(id, v), n = Game.ECONOMIA.pasos.premio;
		if (!p || !p.listo) return -1;
		v.pasos.push(id);
		v.nuevos.push("paso:" + id);
		v.nudos += n;
		return n;
	},
	/** Qué le falta a un paso cerrado: {falta, pista}. */
	falta: function(p, v) {
		var L = p.c.llave && Game.AVENTURA_LLAVES[p.c.llave];
		if (!L) return {falta: "", pista: p.c.pista || ""};
		return Game.Atlas.tiene(p.c.llave, v) ? {falta: p.listo ? "" : "Antes tienes que poder llegar hasta aquí.", pista: ""} : {falta: L.falta, pista: L.pista};
	},
	/** Sellos de la barrera de un lugar: [{id, encendido}]; [] si no tiene. */
	sellos: function(id, v) { return (Game.Aventura.nodo(id).sellos || []).map(function(x) { return {id: x, encendido: Game.Aventura.superado(x, v)}; }); },

	// ---------------------------------------------------------------- descubrir
	/**
	 * Despeja lo que ya corresponde: lo que se puede visitar o se superó, los vecinos de lo superado a los que ya se puede llegar, las zonas de la historia, las llaves conseguidas, los pasos que
	 * abrió una hazaña y los sellos. Se puede llamar las veces que se quiera. Cambia `v` y devuelve los lugares recién descubiertos.
	 */
	revisar: function(v) {
		var A = Game.Aventura, T = Game.Atlas, o = [];
		var nuevo = function(x) { if (v.nuevos.indexOf(x) < 0) v.nuevos.push(x); };
		var ver = function(id) { if (v.descubiertos.indexOf(id) < 0) { v.descubiertos.push(id); o.push(id); nuevo(id); } };
		Object.keys(Game.AVENTURA_LLAVES).forEach(function(k) {
			if (!T.tiene(k, v) && A.superado(Game.AVENTURA_LLAVES[k].de, v)) { v.llaves.push(k); nuevo("llave:" + k); }
		});
		T.regiones().forEach(function(region) {
			T.cortesDe(region).forEach(function(x) { if (v.pasos.indexOf(x.c.id) < 0 && A.rutaAbierta(x.r, v)) { v.pasos.push(x.c.id); nuevo("paso:" + x.c.id); } });
			if (!T.conNubes(region)) return;
			A.ids(region).forEach(function(id) {
				var n = A.nodo(id);
				if (/abierto|superado/.test(A.estado(id, v))) ver(id);
				T.sellos(id, v).forEach(function(s) { if (s.encendido && v.sellos.indexOf(s.id) < 0) { v.sellos.push(s.id); nuevo("sello:" + s.id); } });
				if (!A.superado(id, v)) return;
				T.vecinos(id, v).forEach(function(x) { if (/abierto|superado/.test(A.estado(x, v))) ver(x); });
				(n.muestra || []).forEach(ver);
				if (n.zona && v.zonas.indexOf(id) < 0) { v.zonas.push(id); nuevo("zona:" + id); }
			});
		});
		if (v.destino && A.superado(v.destino, v)) v.destino = "";
		return o;
	},
	/**
	 * Partida guardada con una versión anterior del mapa: en un mapa que ya se había pisado se veía todo menos lo secreto; eso sigue descubierto y no se anima.
	 * El mundo se da por pisado en cuanto se vio el prólogo. Las llaves ya ganadas sí se anuncian: son nuevas para quien juega.
	 */
	alDia: function(v, desde) {
		var A = Game.Aventura, T = Game.Atlas;
		T.regiones().forEach(function(region) {
			var g = A.grafo(region), l;
			if (!g.nubes || g.nubes <= desde) return;
			l = A.ids(region).filter(function(id) { return A.estado(id, v) !== "oculto"; });
			if (!l.some(function(id) { var n = A.nodo(id); return A.superado(id, v) || Object.keys(v.vistas).some(function(k) { return !region || k.indexOf(n.escena + ":") === 0; }); })) return;
			l.forEach(function(id) {
				if (v.descubiertos.indexOf(id) < 0) v.descubiertos.push(id);
				if (A.nodo(id).zona && v.zonas.indexOf(id) < 0) v.zonas.push(id);
				T.sellos(id, v).forEach(function(s) { if (s.encendido && v.sellos.indexOf(s.id) < 0) v.sellos.push(s.id); });
			});
			T.cortesDe(region).forEach(function(x) { if (A.rutaAbierta(x.r, v) && v.pasos.indexOf(x.c.id) < 0) v.pasos.push(x.c.id); });
			v.nuevos = v.nuevos.filter(function(x) { return T.regionDe(x) !== region; });
		});
		v.contenido = T.CONTENIDO;
		return v;
	},
	/** Mapa al que pertenece una entrada de v.nuevos; null = cualquiera (las llaves). */
	regionDe: function(x) {
		var p = String(x).split(":"), c;
		if (p[0] === "llave") return null;
		if (p[0] === "paso") return (c = Game.Atlas.corte(p[1])) ? c.region : "";
		return Game.Aventura.regionDe(p.length > 1 ? p[1] : p[0]);
	},
	/** ¿Es una entrada válida de v.nuevos? */
	valido: function(x, v) {
		var p = String(x).split(":"), de = {zona: v.zonas, paso: v.pasos, sello: v.sellos, llave: v.llaves}[p[0]];
		return p.length > 1 ? Array.isArray(de) && de.indexOf(p.slice(1).join(":")) >= 0 : v.descubiertos.indexOf(x) >= 0;
	},

	/** Claros de un mapa: {viejos, nuevos} = listas de {x, y, r}. Nuevos = los que todavía no se han visto abrirse. */
	claros: function(region, v) {
		var A = Game.Aventura, T = Game.Atlas, o = {viejos: [], nuevos: []}, es = function(x) { return v.nuevos.indexOf(x) >= 0; }, cual = function(si) { return si ? o.nuevos : o.viejos; };
		A.ids(region).forEach(function(id) {
			var n = A.nodo(id), c = T.conocimiento(id, v);
			if (c === "descubierto") cual(es(id)).push({x: n.x, y: n.y, r: n.claro || T.CLARO});
			else if (c === "avistado" && T.tiene("niebla", v)) cual(es("llave:niebla") || T.vecinos(id, v).some(es)).push({x: n.x, y: n.y, r: T.CLARO_LEJOS});
			if (n.zona && v.zonas.indexOf(id) >= 0) (typeof n.zona[0] === "number" ? [n.zona] : n.zona).forEach(function(z) { cual(es("zona:" + id)).push({x: z[0], y: z[1], r: z[2]}); });
		});
		T.pasos(region, v).forEach(function(p) {
			cual(es(p.r.de) || es(p.r.a)).push({x: p.x, y: p.y, r: T.CLARO_PASO});
			if (p.abierto) cual(es("paso:" + p.id) || es(p.r.de) || es(p.r.a)).push({x: p.x, y: p.y, r: T.CLARO_ABIERTO});
		});
		return o;
	},
	/** Lugares de un mapa que se descubrieron y aún no se han visto abrirse. */
	porEnsenar: function(region, v) { return Game.Aventura.ids(region).filter(function(id) { return v.nuevos.indexOf(id) >= 0 && Game.Atlas.conocimiento(id, v) === "descubierto"; }); },
	/** Pasos, sellos y llaves nuevos que toca enseñar en un mapa: {pasos: [corte], sellos: [id], llaves: [id]}. */
	novedades: function(region, v) {
		var T = Game.Atlas, o = {pasos: [], sellos: [], llaves: []};
		v.nuevos.forEach(function(x) {
			var p = x.split(":"), q = T.regionDe(x);
			if (p.length < 2 || p[0] === "zona" || (q !== null && q !== region)) return;
			if (p[0] === "paso") o.pasos.push(T.corte(p[1]).c); else o[p[0] === "sello" ? "sellos" : "llaves"].push(p[1]);
		});
		return o;
	},
	/** Ya se enseñaron: fuera de la lista. @return {boolean} si había algo */
	ensenado: function(region, v) {
		var n = v.nuevos.length;
		v.nuevos = v.nuevos.filter(function(x) { var q = Game.Atlas.regionDe(x); return q !== null && q !== region; });
		return v.nuevos.length !== n;
	},
	/** Marca un lugar avistado como destino, o quita la marca. */
	marcar: function(id, v) {
		if (v.destino === id) v.destino = "";
		else if (Game.Atlas.conocimiento(id, v) === "avistado") v.destino = id;
		else return false;
		return true;
	}
};
