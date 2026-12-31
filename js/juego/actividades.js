"use strict";

/**
 * TORNEOS, EXPEDICIONES, TABLÓN Y CÓDICE de la Aventura (fases 2 y 3 del documento de economía de Yei, 26-dic-2026). Solo existen en el modo historia.
 * Todo puro: `v` = guardado de Aventura. Pantallas: js/interfaz/mapa.js (ficha del lugar) y js/interfaz/codice_ui.js (Códice y tablón).
 *
 * ACTIVIDAD (Game.ECONOMIA.actividades[lugar]): varios duelos seguidos (los `duelos` del lugar) que se pagan una vez, al empezar.
 *   {precio, premio: la primera vez, repetir: las siguientes, fama: la mínima, patrocinio: quién puede pagar el pase, titulo, que: "pase" | "salida"}
 *   v.actividad = {nodo, e: ronda (0...), pago: lo que costó, pat: 1 si lo pagó el patrocinador, jug: 1 si ya se jugó} o null.
 *   Ganar una ronda no da coronas ni perderla las quita: todo va en el premio final. Perder una ronda la termina, sin más coste.
 *   El mérito (la pieza del Códice y el título) es siempre de quien juega, y solo se da una vez.
 *   Con `torneo` (el Coliseo, 30-dic-2026) los rivales no son fijos: salen de un cuadro de 16 y cada ronda es al mejor de varias (js/juego/torneo.js).
 * CÓDICE (Game.CODICE, aventura/codice.json): objetos que no son cartas. v.codice = ids obtenidos, en orden. Nunca se dice cuántos hay.
 * TABLÓN (Game.ECONOMIA.tablon): un encargo a la vista, que se cobra solo al cumplirlo en un duelo, y acertijos (Game.ACERTIJOS).
 */
Game.Actividades = {
	FAMAS: ["novel", "promesa", "temible"],
	de: function(id) { var l = Game.ECONOMIA.actividades; return Object.prototype.hasOwnProperty.call(l, id) ? l[id] : null; },
	/** Rondas que hay que ganar. */
	rondas: function(id) { return Game.Torneo.de(id) ? Game.Torneo.RONDAS.length : Game.Aventura.nodo(id).duelos.length; },
	/** La que está en marcha en ese lugar, o null. */
	enCurso: function(id, v) { return v.actividad && v.actividad.nodo === id ? v.actividad : null; },
	pieza: function(id) { return Game.CODICE.filter(function(p) { return p.de.actividad === id; })[0] || null; },
	/** ¿Se ganó ya alguna vez? Lo dice el Códice, que no se borra con otra travesía. */
	lograda: function(id, v) { var p = Game.Actividades.pieza(id); return !!p && v.codice.indexOf(p.id) >= 0; },
	premio: function(id, v, pat) {
		var a = Game.Actividades.de(id), n = Game.Actividades.lograda(id, v) ? a.repetir : a.premio;
		return pat ? Math.ceil(n / 2) : n;
	},
	/** Por qué no se puede empezar ("" = se puede; el dinero se mira aparte). */
	falta: function(id, v) {
		var A = Game.Actividades, a = A.de(id), F = A.FAMAS, n;
		if (v.actividad && v.actividad.nodo !== id) return "Antes termina lo que empezaste en " + Game.Aventura.nodo(v.actividad.nodo).nombre + ".";
		if (a.fama && F.indexOf(Game.Postura.fama(v)) < F.indexOf(a.fama)) return "Aquí solo se entra con un nombre conocido: gana más duelos y vuelve.";
		if (Game.Torneo.de(id) && (n = Game.Torneo.espera(v))) return "Quedaste fuera de la última Copa. Podrás inscribirte en la próxima cuando ganes " + n + (n === 1 ? " duelo más" : " duelos más") + " en cualquier lugar.";
		return "";
	},
	/** Paga el pase (o lo paga el patrocinador) y deja la actividad lista en la primera ronda. */
	inscribir: function(id, v, pat) {
		var A = Game.Actividades, a = A.de(id);
		if (!a || v.actividad || A.falta(id, v) || !/superado|abierto/.test(Game.Aventura.estado(id, v)) || (pat ? !a.patrocinio : v.nudos < a.precio)) return false;
		if (!pat) v.nudos -= a.precio;
		v.actividad = {nodo: id, e: 0, pago: pat ? 0 : a.precio, pat: pat ? 1 : 0, jug: 0};
		if (Game.Torneo.de(id)) {
			v.actividad.s = v.copa.s = v.copa.s || Game.Torneo.sortear();
			v.actividad.w = v.actividad.l = 0;
		}
		return true;
	},
	/** Antes del primer duelo se puede cancelar y se devuelve lo pagado. @return {boolean} */
	cancelar: function(v) {
		if (!v.actividad || v.actividad.jug) return false;
		v.nudos += v.actividad.pago;
		v.actividad = null;
		return true;
	},
	rivalDe: function(id, v) { var x = Game.Actividades.enCurso(id, v); return !x ? "" : Game.Torneo.de(id) ? Game.Torneo.rival(x) : Game.Aventura.nodo(id).duelos[x.e]; },
	/**
	 * Resultado de una ronda. Cambia `v` y devuelve {ronda, rondas, fin: true si se ganó entera, perdida, total: coronas del premio, pat, pieza, titulo,
	 * torneo: lo de Game.Torneo.partida o null}
	 * o null si ahí no había nada en marcha.
	 */
	resolver: function(id, ganador, v) {
		var A = Game.Actividades, x = A.enCurso(id, v), a = A.de(id), o, p;
		if (!x) return null;
		o = {ronda: x.e + 1, rondas: A.rondas(id), fin: false, perdida: ganador < 0, total: 0, pat: x.pat, pieza: null, titulo: "", torneo: null};
		if (Game.Torneo.de(id)) {   // una partida no es una ronda: solo cuenta la que la cierra
			p = o.torneo = Game.Torneo.partida(x, ganador, v);
			o.perdida = p.fuera;
			ganador = p.pasa ? 1 : p.fuera ? -1 : 0;
		}
		if (ganador < 0) v.actividad = null;
		else if (ganador > 0 && ++x.e >= o.rondas) {
			o.fin = true;
			o.total = A.premio(id, v, x.pat);
			v.nudos += o.total;
			v.actividad = null;
			p = A.pieza(id);
			if (p && Game.Codice.dar(p.id, v)) o.pieza = p;
			if (a.titulo && v.titulos.indexOf(a.titulo) < 0) { v.titulos.push(a.titulo); o.titulo = a.titulo; }
		}
		return o;
	}
};

Game.Codice = {
	buscar: function(id) { return Game.CODICE.filter(function(p) { return p.id === id; })[0] || null; },
	dar: function(id, v) { if (v.codice.indexOf(id) >= 0) return false; v.codice.push(id); return true; },
	/** "obtenida" | "vista" (se sabe que existe) | "oculta". */
	estado: function(p, v) {
		var A = Game.Aventura, d = p.de, n = d.nodo || d.actividad;
		if (v.codice.indexOf(p.id) >= 0) return "obtenida";
		if (d.tienda) return v.npcs[d.tienda] && v.npcs[d.tienda].visto ? "vista" : "oculta";
		if (d.tablon) return Game.Tablon.abierto(v) ? "vista" : "oculta";
		return /abierto|superado/.test(A.estado(n, v)) ? "vista" : "oculta";
	},
	/** Entrega lo que ya corresponde por la historia (también a quien la superó antes de que existiera el Códice). @return {Array} piezas nuevas */
	revisar: function(v) {
		return Game.CODICE.filter(function(p) { return p.de.nodo && Game.Aventura.superado(p.de.nodo, v) && Game.Codice.dar(p.id, v); });
	},
	/** Pieza que vende una tienda y aún no se tiene, o null. Precio fijo y a la vista: nada de azar. */
	enVenta: function(npc, v) { return Game.CODICE.filter(function(p) { return p.de.tienda === npc && v.codice.indexOf(p.id) < 0; })[0] || null; },
	comprar: function(npc, v) {
		var p = Game.Codice.enVenta(npc, v);
		if (!p || v.nudos < p.de.precio) return null;
		v.nudos -= p.de.precio;
		Game.Codice.dar(p.id, v);
		return p;
	}
};

/**
 * OBJETOS CLAVE (idea de Yei, 27-dic-2026): cosas que pide un encargo opcional y que se compran en las tiendas. Datos: Game.ENCARGOS (aventura/encargos.json).
 * Un encargo se abre con [bandera: <id>=busca] y se cierra con [bandera: <id>=listo]; las escenas preguntan con [si: objeto <id>]. Solo se venden mientras hacen falta.
 * La historia principal nunca los exige. Lo comprado va en v.objetos; en otra travesía el encargo vuelve a empezar.
 */
Game.Objetos = {
	abiertos: function(v) { return Game.ENCARGOS.filter(function(e) { return v.banderas[e.id] === "busca"; }); },
	buscar: function(id) { var r = null; Game.ENCARGOS.forEach(function(e) { e.objetos.forEach(function(o) { if (o.id === id) r = o; }); }); return r; },
	tiene: function(id, v) { return v.objetos.indexOf(id) >= 0; },
	/** Lo que esa tienda vende ahora mismo para tus encargos. */
	enVenta: function(npc, v) {
		return Game.Objetos.abiertos(v).reduce(function(l, e) { return l.concat(e.objetos.filter(function(o) { return !!o.tiendas[npc] && !Game.Objetos.tiene(o.id, v); })); }, []);
	},
	/** @return {Object|null} el objeto comprado */
	comprar: function(npc, id, v) {
		var o = Game.Objetos.enVenta(npc, v).filter(function(x) { return x.id === id; })[0];
		if (!o || v.nudos < o.precio) return null;
		v.nudos -= o.precio;
		v.objetos.push(o.id);
		return o;
	},
	completo: function(e, v) { return e.objetos.every(function(o) { return Game.Objetos.tiene(o.id, v); }); },
	/** Encargo que esa persona (o cualquiera, sin npc) tiene para ti y aún no ha empezado, o null. */
	porEmpezar: function(npc, v) { return Game.ENCARGOS.filter(function(e) { return (!npc || e.quien === npc) && !v.banderas[e.id] && Game.Aventura.superado(e.abre, v); })[0] || null; },
	/** Encargo que ya se puede entregar a esa persona, o null. */
	porEntregar: function(npc, v) { return Game.Objetos.abiertos(v).filter(function(e) { return e.quien === npc && Game.Objetos.completo(e, v); })[0] || null; }
};

Game.Tablon = {
	BASE: 900,   // el acertijo i es la «lección» BASE + i de Game.Tutorial
	abierto: function(v) { return Game.Aventura.superado(Game.ECONOMIA.tablon.abre, v); },
	/** ¿Se puede leer en ese lugar? */
	en: function(id, v) { return Game.ECONOMIA.tablon.lugares.indexOf(id) >= 0 && Game.Tablon.abierto(v) && Game.Aventura.estado(id, v) !== "cerrado"; },
	encargo: function(v) { var l = Game.ECONOMIA.tablon.encargos; return l[v.encargos % l.length]; },
	/** Tras un duelo ganado: si cumple el encargo, se cobra y sale el siguiente. @return {number} coronas */
	cobrar: function(r, v) {
		var T = Game.Tablon, n = Game.ECONOMIA.tablon.encargo;
		if (!T.abierto(v) || r.ganador <= 0 || !Game.Hitos.conEstilo(T.encargo(v).c, r)) return 0;
		v.encargos++;
		v.nudos += n;
		return n;
	},
	resuelto: function(id, v) { return v.acertijos.indexOf(id) >= 0; },
	/** Acertijo resuelto: las coronas, solo la primera vez; con todos, la insignia. @return {{total, pieza}} */
	resolver: function(id, v) {
		var o = {total: 0, pieza: null}, p;
		if (!Game.ACERTIJOS.some(function(a) { return a.id === id; }) || Game.Tablon.resuelto(id, v)) return o;
		v.acertijos.push(id);
		o.total = Game.ECONOMIA.tablon.acertijo;
		v.nudos += o.total;
		if (Game.ACERTIJOS.every(function(a) { return Game.Tablon.resuelto(a.id, v); })) {
			p = Game.CODICE.filter(function(x) { return x.de.tablon; })[0];
			if (p && Game.Codice.dar(p.id, v)) o.pieza = p;
		}
		return o;
	}
};
