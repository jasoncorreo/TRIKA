/**
 * DUELO IMPOSIBLE DE GANAR (pedido de Yei, 31-dic-2026): una derrota programada por la trama. Solo existe en la Aventura y solo donde una escena lo pide con
 * [duelo imposible: rival]. No cambia el motor, las reglas ni los niveles de IA: actúa desde fuera.
 *  1. Los dos mazos son los de siempre (legales, las mismas cartas), pero salen ordenados: a quien juega le llegan primero las más débiles y al rival, las mejores.
 *  2. El rival juega con el nivel más alto.
 *  3. Si aun así ganas o empatas, el rival usa un último recurso (`vuelco`): te quedas sin vida y él, con 1.
 * Perder aquí hace avanzar la historia: el lugar queda superado y sigue la sección `derrota` (o `derrota:vuelco`, si hizo falta el recurso y la escena la trae).
 * No cuesta coronas ni fama, no cuenta como derrota ni como mala racha y no entra en el historial. Volver a combatir después es un duelo normal.
 */
"use strict";
Game.Imposible = {
	activo: false,   // el duelo en curso es imposible de ganar
	prueba: false,   // desde Pruebas → Aventura: no guarda nada
	volcado: false,  // hizo falta el último recurso
	NIVEL: "LEYENDA",
	TEXTO: "Tu rival guardaba un último recurso",   // bajo el resultado, si hizo falta. Provisional, hasta que Yei lo apruebe
	/** ¿La historia pide perder aquí? Lo dice la escena del lugar, así que vale también si se cerró el juego a medias; ya superado, no. */
	toca: function(id, npc, v) {
		var A = Game.Aventura, E = Game.ESCENAS[A.escenaDe(id, npc)];
		var hay = function(x) {
			var k;
			if (!x || typeof x !== "object") return false;
			if (x.o === "duelo") return !!x.f && x.q === npc;
			for (k in x) if (hay(x[k])) return true;
			return false;
		};
		return !!E && !A.hecho(id, v) && hay(E.s);
	},
	preparar: function(si, prueba) { var I = Game.Imposible; I.activo = !!si; I.prueba = !!si && !!prueba; I.volcado = false; },
	/** Pruebas → Aventura → «Duelo imposible»: uno suelto, con tu mazo de Aventura, sin guardar nada. */
	probar: function(npc) {
		var A = Game.Aventura;
		Game.Imposible.preparar(true, true);
		A.actual = "umbra/molino_greta";
		A.rival = npc || "ivo_sarn";
		return Game.elegirModo("cpu");
	},
	mana: function(c) { return Math.floor((c.ranks[0] + c.ranks[1] + c.ranks[2] + c.ranks[3]) / 4); },
	/** Las mismas cartas en otro orden (la primera es la primera que se roba). debil: de menos a más; si no, las fuertes que se pueden ir pagando. Pura. */
	ordenar: function(l, debil) {
		var I = Game.Imposible, s = function(c) { return c.ranks[0] + c.ranks[1] + c.ranks[2] + c.ranks[3]; }, meta = debil ? 0 : 6;
		return l.slice().sort(function(a, b) {
			var x = debil ? 0 : Math.abs(I.mana(a) - meta) - Math.abs(I.mana(b) - meta);
			return x || (debil ? s(a) - s(b) : s(b) - s(a)) || a.id - b.id;
		});
	},
	/** Cambia las opciones de Engine.createGame: mismos mazos, ordenados. */
	opciones: function(o) {
		var I = Game.Imposible, p = o.mazosIds && o.mazosIds.player && Engine.mazoDeIds(o.mazosIds.player, Game.CARTAS, Game), r = o.mazosIds && o.mazosIds.opponent && Engine.mazoDeIds(o.mazosIds.opponent, Game.CARTAS, Game);
		if (!I.activo || !p || !r || !p.valid || !r.valid) return o;   // sin los dos mazos queda el último recurso
		o.decks = {player: I.ordenar(p.deck, true), opponent: I.ordenar(r.deck, false)};
		o.ordenFijo = true;
		delete o.mazosIds; delete o.catalog;
		return o;
	},
	/** main.js, tras cada acción: si quien juega acaba de ganar o de empatar, el resultado se da la vuelta. @return {Array} los eventos, sin el anuncio de la victoria */
	vuelco: function(state, eventos) {
		var I = Game.Imposible, p = state.player, r = state.opponent;
		if (!I.activo || I.volcado || state.anulada || !Engine.isOver(state) || Engine.winner(state) < 0) return eventos;
		I.volcado = true;
		p.damage = Math.min(p.damage, r.startLife - (r.lifeLost || 0) - 1);
		r.damage = p.startLife - (p.lifeLost || 0);
		state.loser = Engine.PLAYER;
		state.loseReason = "imposible";
		eventos = eventos.filter(function(e) { return e.type !== "victoria" && e.type !== "gameOver"; });
		eventos.push({type: "gameOver", winner: -1, loser: Engine.PLAYER, reason: "imposible"});
		return eventos;
	},
	/** Cierre del duelo (Game.Aventura.alTerminar): la historia sigue. `v` = la partida, ya sin repetidos; la guarda. */
	terminar: function(r, v) {
		var A = Game.Aventura, I = Game.Imposible, n = A.nodo(r.nodo), esc = A.escenaDe(r.nodo, r.npc), E = Game.ESCENAS[esc], x, sec, p;
		var o = {lugar: r.nodo, npc: r.npc, ganador: -1, imposible: true, nuevos: [], primera: false, premio: null, abre: [], hazanas: [], cartas: [], reto: "", animo: false, escena: false, actividad: null, encargo: 0, piezas: [], anuncio: null};
		if (I.prueba) return o;
		var abierto = function(id) { return /superado|abierto/.test(A.estado(id, v)); }, antes = A.todos().filter(abierto);
		Game.Economia.devolver(v);
		p = v.npcs[r.npc] || (v.npcs[r.npc] = {});
		p.visto = 1; p.u = -1;
		x = n.duelos ? n.duelos.indexOf(r.npc) + 1 : 1;
		if (n.duelos) v.duelo[r.nodo] = x;
		if (!A.hecho(r.nodo, v) && (!n.duelos || x >= n.duelos.length)) v.superados.push(r.nodo);
		sec = E && I.volcado && E.s["derrota:vuelco"] ? "derrota:vuelco" : "derrota";
		if (E && E.s[sec]) { v.pendiente = {nodo: r.nodo, sec: sec, npc: r.npc}; o.escena = true; }
		o.abre = A.todos().filter(function(id) { return abierto(id) && antes.indexOf(id) < 0; });
		A.guardar(v);
		return o;
	}
};
