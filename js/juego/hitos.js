"use strict";

/**
 * HAZAÑAS DE LA AVENTURA (Game.HITOS, generado desde aventura/hitos.json): condiciones que abren caminos secretos, dan nudos, cartas o títulos.
 * Todo puro: `v` = guardado de Aventura; `r` = resumen de la partida recién terminada (Game.Aventura.resumen) o null; `coleccion(region)` = cartas
 * obtenidas de las colecciones de esa región. Nunca se dice cuántas hazañas hay ni cuántas faltan.
 */
Game.Hitos = {
	/** Carta de la historia (Game.CARTAS_HISTORIA) que da una hazaña. */
	CARTAS: {tormentas: "pararrayos", coleccion_umbra: "coleccion_umbra"},
	/** Ruta de aviso: lo que se abre, en palabras. */
	lista: function() { return Game.HITOS; },
	buscar: function(id) { return Game.HITOS.filter(function(h) { return h.id === id; })[0] || null; },
	nodo: function(id) { return String(id || "").replace(/^mundo:/, ""); },

	/** ¿La partida cumple las exigencias de una condición «victoria_con»? */
	conEstilo: function(c, r) {
		if (c.cualquiera && !c.cualquiera.some(function(x) { return Game.Hitos.conEstilo(x, r); })) return false;
		if (c.motivo && r.motivo !== c.motivo) return false;
		if (c.vida_min && !(r.vidaFinal >= c.vida_min)) return false;
		if (c.sin_exhumar && r.exhumaciones) return false;
		if (c.turnos_propios_max && !(r.turnosPropios <= c.turnos_propios_max || (c.o_minutos_max && r.segundosActivos <= c.o_minutos_max * 60))) return false;
		return true;
	},
	cumple: function(h, v, r, coleccion) {
		var c = h.condicion, H = Game.Hitos, n = H.nodo(c.nodo), si = function(x) { return Game.Aventura.superado(x, v); };
		switch (c.tipo) {
			case "victoria": return si(n);
			case "victorias": return (v.contadores.porNodo[n] || 0) >= c.n;
			case "victoria_con": return !!r && r.ganador > 0 && (!c.npc || r.npc === c.npc) && (!c.nodo || r.nodo === n) && H.conEstilo(c, r);
			case "contador": return (v.contadores[c.clave] || 0) >= c.n;
			case "coleccion": return !!coleccion && coleccion(c.region) >= c.obtenidas_min;
			case "todos": return c.hitos_o_nodos.every(function(x) { x = H.nodo(x); return v.hitos.indexOf(x) >= 0 || si(x); });
			case "decision": return v.mano === c.mano;
		}
		return false;
	},
	/** Hazañas que se cumplen ahora y aún no estaban (no cambia `v`). */
	evaluar: function(v, r, coleccion) {
		return Game.HITOS.filter(function(h) { return v.hitos.indexOf(h.id) < 0 && Game.Hitos.cumple(h, v, r, coleccion); });
	},
	/** Apunta la hazaña en `v` y devuelve lo que da: {nudos, carta, titulo, abre: [lugares]}. */
	conceder: function(h, v) {
		var p = {id: h.id, nombre: h.nombre, nudos: 0, carta: Game.Hitos.CARTAS[h.id] || "", titulo: "", abre: []};
		if (v.hitos.indexOf(h.id) >= 0) return null;
		v.hitos.push(h.id);
		h.efecto.forEach(function(e) {
			if (e.nudos) { p.nudos += e.nudos; v.nudos += e.nudos; }
			if (e.titulo) { p.titulo = e.titulo; if (v.titulos.indexOf(e.titulo) < 0) v.titulos.push(e.titulo); }
			if (e.abrir_nodo || e.revelar_nodo) p.abre.push(Game.Hitos.nodo(e.abrir_nodo || e.revelar_nodo));
			if (e.abrir_ruta) p.abre.push(Game.Hitos.nodo(e.abrir_ruta).split("-").pop());
		});
		return p;
	},
	/** Reto que se enseña en la ficha de un lugar: el de su personaje, si ya se insinuó (pista comprada o combate previo) y sigue sin cumplirse. */
	reto: function(nodo, npc, v) {
		var h = Game.HITOS.filter(function(x) {
			var c = x.condicion;
			return x.pista && c.tipo === "victoria_con" && v.hitos.indexOf(x.id) < 0 && (c.npc ? c.npc === npc : Game.Hitos.nodo(c.nodo) === nodo) &&
				(v.pistas.indexOf(x.id) >= 0 || (v.npcs[npc] && (v.npcs[npc].v || v.npcs[npc].d)));
		})[0];
		return h ? h.pista : "";
	},
	/** Siguiente pista que se puede comprar a la guía: una hazaña con pista, sin cumplir ni insinuar, cuyo lugar ya se conoce. */
	siguientePista: function(v) {
		var A = Game.Aventura;
		return Game.HITOS.filter(function(h) {
			var c = h.condicion, n = Game.Hitos.nodo(c.nodo);
			if (!h.pista || v.hitos.indexOf(h.id) >= 0 || v.pistas.indexOf(h.id) >= 0) return false;
			if (c.npc) return Game.Postura.conocido(c.npc, v);
			return n ? /abierto|superado/.test(A.estado(n, v)) : true;
		})[0] || null;
	}
};
