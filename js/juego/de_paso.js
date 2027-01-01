"use strict";

/**
 * INVOCADORES DE PASO POR EL MUNDO (pedido de Yei, 31-dic-2026): rivales opcionales para practicar. De vez en cuando alguien juega en un lugar ya superado: lo más
 * habitual, uno de los tres genéricos (que además están siempre en las Pozas y en los Canales). Los participantes de la Copa solo están en la Copa (Yei, 31-dic-2026: `del_torneo` 0).
 * Además están los ENTRENADORES, cada uno fijo en su lugar (Game.AVENTURA_ENTRENADORES): mismas condiciones, pero no salen al azar.
 * Ajustes: Game.AVENTURA_DE_PASO (js/datos/aventura.js). Todo puro: `v` = guardado de Aventura.
 *   - Nada se guarda salvo una semilla (v.paso): quién está y dónde sale de ella y de las victorias, y cambia cada `cada` victorias. Recargar no lo cambia.
 *   - Pagan y cobran como cualquier invocador de paso (Game.Economia.esPaso) y no cuentan para el lugar ni para su historia.
 *   - Los más fuertes esperan a que la historia avance (`nivel`), igual que en Game.Aventura.dePaso. Con una Copa en curso, los del torneo están en el Coliseo.
 */
Game.DePaso = {
	/** Los que participan en el torneo, sin la campeona: ella tiene su lugar. */
	torneo: function() { return Game.Torneo.de(Game.AVENTURA_DE_PASO.torneo).inscritos; },
	/** Lugar donde entrena alguien (Game.AVENTURA_ENTRENADORES), o "". */
	lugarDe: function(npc) { var T = Game.AVENTURA_ENTRENADORES, l = Object.keys(T).filter(function(id) { return T[id] === npc; }); return l[0] || ""; },
	/** Quien entrena siempre en ese lugar, cuando ya está superado y a la vista; si no, "". */
	entrenador: function(id, v) { var q = Game.AVENTURA_ENTRENADORES[id]; return q && Game.Aventura.hecho(id, v) && Game.Atlas.conocimiento(id, v) === "descubierto" ? q : ""; },
	/** ¿Es alguien que solo juega de paso, en su puesto de entrenador o en el torneo? */
	es: function(npc) { return /^paso_/.test(npc) || !!Game.DePaso.lugarDe(npc) || Game.DePaso.torneo().indexOf(npc) >= 0; },
	/** ¿Ese duelo es suelto? Es decir: quien está de paso no es el rival de ese lugar. */
	suelto: function(id, npc) {
		var n = Game.Aventura.nodo(id);
		if (n && Game.DePaso.lugarDe(npc)) return true;   // un entrenador nunca es el rival del lugar, tampoco donde juega quien esté de paso
		return !!n && Game.DePaso.es(npc) && !Game.Actividades.de(id) && n.npc !== "paso_*" && n.npc !== npc && (n.duelos || []).indexOf(npc) < 0;
	},
	/** Nombre corto para un botón: «caminante curioso», «Rosalind Blackwood». */
	nombre: function(npc) { return Game.NPCS[npc].nombre.replace(/^Invocador de paso: /, ""); },
	/** Lugares donde puede ponerse alguien: superados en esta travesía y a la vista, salvo donde ya se practica. */
	sitio: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id);
		return A.hecho(id, v) && !n.region && n.tipo !== "tesoro" && !n.practica && n.npc !== "paso_*" && !Game.Actividades.de(id) && Game.Atlas.conocimiento(id, v) === "descubierto";
	},
	/** El que mejor suerte saca de una lista, siempre el mismo con la misma semilla; que la lista crezca casi nunca lo cambia. */
	elegir: function(l, s) {
		var mejor = "", nota = -1;
		l.forEach(function(x) {
			var i, h = s, r;
			for (i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) % Game.Torneo.MAXIMO;
			r = Game.Torneo.serie(1 + h)();
			if (r > nota) { nota = r; mejor = x; }
		});
		return mejor;
	},
	/** Quién está de paso ahora mismo. @return {Array<{nodo: string, npc: string}>} */
	lista: function(v) {
		var A = Game.Aventura, P = Game.DePaso, D = Game.AVENTURA_DE_PASO, o = [], sitios, azar, i, a, b, c, d, l, q, n, copa = !!v.actividad && !!Game.Torneo.de(v.actividad.nodo);
		if (!v.paso) return o;
		sitios = A.todos().filter(function(id) { return P.sitio(id, v); });
		if (!sitios.length) return o;
		azar = Game.Torneo.serie(1 + (v.paso + Math.floor(v.contadores.ganadas / D.cada) * 7919 + v.travesia * 104729) % (Game.Torneo.MAXIMO - 1));
		for (i = 0; i < Math.min(D.maximo, 1 + Math.floor(sitios.length / D.lugares_por_puesto)); i++) {
			a = azar(); b = azar(); c = azar(); d = azar();
			if (a >= D.prob) continue;
			l = b >= D.del_torneo ? Object.keys(Game.NPCS).filter(function(x) { return /^paso_/.test(x); }) : copa ? [] : P.torneo();
			q = P.elegir(l.filter(function(x) { var r = D.nivel[Game.NPCS[x].rango]; return (!r || A.superado(r, v)) && !o.some(function(y) { return y.npc === x; }); }), 1 + Math.floor(c * 1e9));
			n = q && P.elegir(sitios.filter(function(x) { return !P.propio(x, q) && !o.some(function(y) { return y.nodo === x; }); }), 1 + Math.floor(d * 1e9));
			if (n) o.push({nodo: n, npc: q});
		}
		return o.filter(function(x) { return !A.retador(x.nodo, v) && !Game.Mercaderes.en(x.nodo, v); });   // donde ya espera alguien más, no se junta gente
	},
	propio: function(id, npc) { return !Game.DePaso.suelto(id, npc); },
	/** Quien está de paso en ese lugar, o "". */
	en: function(id, v) { var x = Game.DePaso.lista(v).filter(function(y) { return y.nodo === id; })[0]; return x ? x.npc : ""; },
	/** Primera vez que se abre el mapa: la semilla de esta partida guardada. @return {boolean} si hay que guardar */
	preparar: function(v) { if (v.paso) return false; v.paso = Game.Torneo.sortear(); return true; }
};
