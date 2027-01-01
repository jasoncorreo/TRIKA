/**
 * MOXY, EL ESPEJO (pedido de Yei, 1-ene-2027): «siempre tendrá el mismo mazo que el jugador y copiará su estilo de juego, es como jugar contra un espejo».
 * Vale para quien lleve `ia: {"espejo": 1}` en aventura/extras.json. El duelo es normal: no mira tu mano ni tu mazo por robar.
 *  - El mazo: el mismo con el que juegas tú, barajado aparte (Game.Mazos.seleccionAventura).
 *  - El estilo: sale de tus últimos duelos contra la CPU (Game.Historial: solo los lee): cuánto capturas, cuántas líneas haces, cuánto te cuidas, qué casillas
 *    prefieres, cuánto exhumas, cuántas cartas ofreces por empezar y a qué nivel ganas.
 *  - Y en la propia partida te imita: le tira la casilla de enfrente de la última que usaste y, si también la tiene en la mano, la misma carta.
 */
"use strict";
Game.Espejo = {
	MIRA: 8,            // duelos que mira
	MINIMO: 3,          // con menos, solo imita en la partida
	TURNOS: 4,          // un duelo más corto no dice nada
	MIRA_NIVEL: 20,     // duelos que mira para saber a qué nivel ganas
	NIVEL: "APRENDIZ",  // sin datos
	SUELO: "INICIADO",  // por debajo no hay elementos, y dejaría de ser el mismo juego
	CASILLA: 2,         // lo que le tira cada casilla que prefieres (una captura vale 2,4)
	REFLEJO: 2.5,       // ... la casilla de enfrente de tu última jugada
	GEMELA: 4,          // ... la misma carta que acabas de colocar

	/** Su nivel en la ficha del mapa: no se sabe hasta que has jugado con ella. */
	textoNivel: function(npc, v) { var x = v.npcs[npc]; return x && (x.v || x.d) ? "Juega como tú" : "Nadie lo sabe"; },

	/** ¿Es un espejo? */
	es: function(npc) { var n = Game.Aventura.npc(npc); return !!(n && n.ia && n.ia.espejo); },

	/** Los duelos contra la CPU que sirven para conocerte: terminados, jugados por ti y sin ayuda de la IA. Del más antiguo al más nuevo. */
	tuyos: function(partidas) {
		return partidas.filter(function(p) {
			return p.modo === "cpu" && p.local === "azul" && !p.jugadas.some(function(j) { return j.por === "f1"; }) &&
				p.jugadas.filter(function(j) { return j.j === "azul" && j.a === "coloca"; }).length >= Game.Espejo.TURNOS;
		});
	},

	/** El nivel más alto al que ganas al menos la mitad (con dos victorias o más). */
	nivelDe: function(partidas) {
		var S = Game.Espejo, ids = Game.idsNivelesIA(), por = {}, i, x;
		S.tuyos(partidas).slice(-S.MIRA_NIVEL).forEach(function(p) {
			x = por[p.rival] || (por[p.rival] = {g: 0, n: 0});
			x.n++;
			if (p.gana === "azul") x.g++;
		});
		for (i = ids.length - 1; i > ids.indexOf(S.SUELO); i--) { x = por[ids[i]]; if (x && x.g > 1 && x.g * 2 >= x.n) return ids[i]; }
		for (i in por) if (por[i].g > 1) return S.SUELO;   // solo gana en los más fáciles
		return S.tuyos(partidas).length >= S.MINIMO ? S.SUELO : S.NIVEL;
	},

	/**
	 * Tu manera de jugar en números, o null si aún hay pocos duelos. Pura.
	 * @return {?object} captura, lineas, cuidado: 1 = lo normal (Game.Aventura.COPIA.normal) | exhuma: cartas por turno | oferta: cartas en la subasta, o null |
	 * casillas: cuánto usas cada una, de -1 (nunca) a 1 (mucho)
	 */
	estilo: function(partidas) {
		var S = Game.Espejo, N = Game.Aventura.COPIA.normal, l = S.tuyos(partidas).slice(-S.MIRA), s = {t: 0, c: 0, l: 0, rt: 0, rc: 0, x: 0, o: 0, on: 0}, c = [], i, entre;
		if (l.length < S.MINIMO) return null;
		for (i = 0; i < 16; i++) c.push(0);
		l.forEach(function(p) {
			if (p.subasta && typeof p.subasta.azul === "number") { s.o += p.subasta.azul; s.on++; }
			p.jugadas.forEach(function(j) {
				if (j.j === "azul" && j.a === "exhuma") s.x++;
				if (j.a !== "coloca") return;
				if (j.j !== "azul") { s.rt++; s.rc += j.cap || 0; return; }
				s.t++; s.c += j.cap || 0; s.l += j.lin || 0;
				if (c[j.p] !== undefined) c[j.p]++;
			});
		});
		entre = function(x) { return Math.max(0.6, Math.min(1.8, x)); };
		return {captura: entre(s.c / s.t / N.ataque), lineas: entre(s.l / s.t / N.lineas), cuidado: entre(s.rt ? N.defensa / Math.max(0.1, s.rc / s.rt) : 1), exhuma: s.x / s.t,
			oferta: s.on ? Math.round(s.o / s.on) : null, casillas: c.map(function(n) { return Math.max(-1, Math.min(1, n * 16 / s.t - 1)); })};
	},

	/** Viste a una IA recién creada con tu estilo (`e`, o null: solo el reflejo). */
	vestir: function(ia, e) {
		var S = Game.Espejo, b = ia && ia.nivel, r = {}, k, base;
		if (!b) return ia;
		for (k in b) r[k] = b[k];
		r.pesos = {};
		for (k in b.pesos || {}) r.pesos[k] = b.pesos[k];
		if (e) {
			var por = {capture: e.captura, line: e.lineas, potMe: e.lineas, threat: e.cuidado, exposure: e.cuidado};
			for (k in por) r.pesos[k] = (r.pesos[k] === undefined ? 1 : r.pesos[k]) * por[k];
			r.exhumar = e.exhuma < 0.1 ? "apuro" : "normal";
			if (e.oferta !== null) { ia.AUCTION_CARDS = [e.oferta, e.oferta]; ia.auctionExtra = function() { return 0; }; }
		}
		ia.nivel = r;
		base = ia.candidatas;
		ia.candidatas = function() {
			var l = base.call(this), u = S.ultima(this.info.state, this.hand[0] && this.hand[0].owner);
			l.forEach(function(c) {
				if (c.winNow || c.loseNow) return;
				if (e) c.value += S.CASILLA * e.casillas[c.position];
				if (u && c.position === 15 - u.position) c.value += S.REFLEJO;
				if (u && c.card.id === u.id) c.value += S.GEMELA;
			});
			return l;
		};
		return ia;
	},
	/** Dónde colocó el otro su última carta, y cuál (si sigue en la mesa): {position, id}, o null. */
	ultima: function(state, yo) {
		var h = state && state.turn === yo ? state.history : [], i, c;
		for (i = h.length - 1; i >= 0; i--) if (h[i].type === "play") {
			c = state.board[h[i].position];
			return {position: h[i].position, id: c && c.originalOwner !== yo ? c.id : 0};
		}
		return null;
	}
};
