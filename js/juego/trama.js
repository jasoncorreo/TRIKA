/**
 * DUELOS DE LA TRAMA (pedidos de Yei, 31-dic-2026 y 1-ene-2027): los que no son un duelo cualquiera. Solo existen en el modo Historia. Ni el motor, ni las reglas,
 * ni los niveles de IA cambian: todo se hace desde fuera.
 *  imposible  una derrota programada: [duelo imposible: rival] en la escena del lugar. Juega la IA que gana siempre (js/juego/ia_trama.js). Perder hace avanzar la
 *             historia: el lugar queda superado y sigue la sección `derrota` (o `derrota:vuelco`, si antes hubo que repetir la partida y la escena la trae). No cuesta
 *             coronas ni fama, no cuenta como derrota ni como mala racha y no entra en el historial.
 *  ganado     una victoria programada: [duelo ganado: rival]. Juega la IA que pierde siempre. Ganar es una victoria como las demás, con lo suyo.
 *  espejo     Moxy: tu mismo mazo y tu manera de jugar (js/juego/espejo.js). Por lo demás, un duelo normal.
 * Si un duelo imposible o ganado no acaba como pide la historia, no vale: nadie gana ni pierde nada y la partida se repite. En el imposible, desde la primera
 * repetición a quien juega le llegan antes sus cartas más débiles.
 */
"use strict";
Game.Trama = {
	modo: "",        // "" | "imposible" | "ganado" | "espejo": el duelo en curso
	prueba: false,   // desde el Banco de pruebas (js/juego/banco.js): no guarda nada
	nivel: "",       // solo en una prueba: el nivel con el que juega el rival; "" = el suyo
	repite: false,   // la partida que acaba de terminar no vale
	veces: 0,        // cuántas se han repetido ya en este duelo
	NIVEL: "LEYENDA",   // el del duelo imposible (reglas y ayudas); en los demás, el del rival. Las jugadas las decide Game.IATrama
	TEXTO: "Esto no ha terminado",   // en lugar del resultado, si hay que repetir. Provisional, hasta que Yei lo apruebe
	TEXTO_FIN: "Las cartas vuelven solas a sus manos. La partida se repite.",   // en el recuadro. Provisional

	/** Lo que pide la escena del lugar: 1 = perder, 2 = ganar, 0 = nada. Vale también si se cerró el juego a medias; con el lugar ya superado, nada. */
	pide: function(id, npc, v) {
		var A = Game.Aventura, E = Game.ESCENAS[A.escenaDe(id, npc)];
		var busca = function(x) {
			var k, r;
			if (!x || typeof x !== "object") return 0;
			if (x.o === "duelo") return x.q === npc && x.f || 0;
			for (k in x) if ((r = busca(x[k]))) return r;
			return 0;
		};
		return E && !A.hecho(id, v) ? busca(E.s) : 0;
	},
	/** ¿Cómo es el duelo de ese lugar contra ese rival? @return {string} un `modo` */
	de: function(id, npc, v) {
		var n = Game.Aventura.npc(npc);
		return ["", "imposible", "ganado"][Game.Trama.pide(id, npc, v)] || (n && n.ia && n.ia.espejo ? "espejo" : "");
	},
	preparar: function(modo, prueba, nivel) { var T = Game.Trama; T.modo = modo || ""; T.prueba = !!prueba; T.nivel = prueba && nivel || ""; T.repite = false; T.veces = 0; },
	/** ¿Está el resultado decidido de antemano? */
	escrito: function() { return Game.Trama.modo === "imposible" || Game.Trama.modo === "ganado"; },
	/** Un duelo de prueba suelto, con tu mazo de la historia y sin guardar nada. o: {npc, modo, nivel, nodo}. */
	probar: function(o) {
		var A = Game.Aventura;
		A.salir();
		A.actual = o.nodo;
		A.rival = o.npc;
		Game.Trama.preparar(o.modo, true, o.nivel);
		return Game.elegirModo("cpu");
	},

	// ---------------------------------------------------------------- la partida (main.js)
	suma: function(c) { return c.ranks[0] + c.ranks[1] + c.ranks[2] + c.ranks[3]; },
	/** Cambia las opciones de Engine.createGame: al repetir un duelo imposible, tu mazo sale ordenado de menos a más (la primera de la lista se roba primero). */
	opciones: function(o) {
		var T = Game.Trama, p, r;
		T.repite = false;
		if (T.modo !== "imposible" || !T.veces || !o.mazosIds) return o;
		p = o.mazosIds.player && Engine.mazoDeIds(o.mazosIds.player, Game.CARTAS, Game);
		r = o.mazosIds.opponent && Engine.mazoDeIds(o.mazosIds.opponent, Game.CARTAS, Game);
		if (!p || !r || !p.valid || !r.valid) return o;
		o.decks = {player: p.deck.slice().sort(function(a, b) { return T.suma(a) - T.suma(b) || a.id - b.id; }), opponent: r.deck.slice()};
		o.ordenFijo = true;
		delete o.mazosIds; delete o.catalog;
		return o;
	},
	/** La IA del rival en este duelo: una de las dos de la trama, o la que ya estaba creada (con tu estilo, si es un espejo). */
	ia: function(ia, hand, board, elements) {
		var T = Game.Trama;
		if (T.escrito()) return Game.IATrama.crear(T.modo === "imposible" ? 1 : -1, hand, board, elements);
		return T.modo === "espejo" ? Game.Espejo.vestir(ia, Game.Espejo.estilo(Game.Historial.leer().partidas)) : ia;
	},
	/** Tras cada acción: si la partida acaba como la historia no quiere, no vale (ni ganador ni perdedor) y se repetirá. @return {Array} los eventos, sin el anuncio del final */
	revisar: function(state, eventos) {
		var T = Game.Trama, w;
		if (!T.escrito() || T.repite || state.anulada || !Engine.isOver(state)) return eventos;
		w = Engine.winner(state);
		if (T.modo === "imposible" ? w < 0 : w > 0) return eventos;
		T.repite = true;
		T.veces++;
		state.anulada = true;
		eventos = eventos.filter(function(e) { return e.type !== "victoria" && e.type !== "gameOver"; });
		eventos.push({type: "gameOver", winner: 0, loser: undefined, reason: "repite"});
		return eventos;
	},

	// ---------------------------------------------------------------- el cierre (Game.Aventura.alTerminar)
	/** ¿Se cierra aquí y no como un duelo normal? */
	cierra: function() { var T = Game.Trama; return T.repite || T.modo === "imposible" || T.prueba; },
	/** `v` = la partida guardada, ya sin repetidos. Solo guarda la derrota que pedía la historia, que la hace avanzar. */
	terminar: function(r, v) {
		var A = Game.Aventura, T = Game.Trama, n = A.nodo(r.nodo), E = Game.ESCENAS[A.escenaDe(r.nodo, r.npc)], x, sec, p, abierto, antes;
		if (T.modo === "imposible" && r.ganador >= 0 && !T.repite) { T.repite = true; T.veces++; }   // por si el final no pasó por `revisar`
		var o = {lugar: r.nodo, npc: r.npc, ganador: T.repite ? 0 : r.ganador, trama: T.modo, repite: T.repite, prueba: T.prueba, nuevos: [], primera: false, premio: null, abre: [], hazanas: [], cartas: [], reto: "", animo: false, escena: false, actividad: null, encargo: 0, piezas: [], anuncio: null};
		if (T.repite || T.prueba) return o;
		abierto = function(id) { return /superado|abierto/.test(A.estado(id, v)); };
		antes = A.todos().filter(abierto);
		Game.Economia.devolver(v);
		p = v.npcs[r.npc] || (v.npcs[r.npc] = {});
		p.visto = 1; p.u = -1;
		x = n.duelos ? n.duelos.indexOf(r.npc) + 1 : 1;
		if (n.duelos) v.duelo[r.nodo] = x;
		if (!A.hecho(r.nodo, v) && (!n.duelos || x >= n.duelos.length)) v.superados.push(r.nodo);
		sec = E && T.veces && E.s["derrota:vuelco"] ? "derrota:vuelco" : "derrota";
		if (E && E.s[sec]) { v.pendiente = {nodo: r.nodo, sec: sec, npc: r.npc}; o.escena = true; }
		o.abre = A.todos().filter(function(id) { return abierto(id) && antes.indexOf(id) < 0; });
		A.guardar(v);
		return o;
	}
};
