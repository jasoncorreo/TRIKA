"use strict";

/**
 * APRENDE TRIKA (fase 2, 17-dic-2026): lógica PURA de las lecciones (sin pantalla; también la usa test/prueba_tutorial.js).
 * Los datos están en js/datos/tutorial.js (Game.LECCIONES) y la pantalla en js/juego/tutorial.js (Game.Tutorial, que hereda estas funciones).
 *
 * LECCIÓN: {bloque (1-5), titulo, insignia, meta, pista, logro, reglas (opcional), escenas: [...], real (opcional: partida completa, lección 23)}
 * ESCENA: una posición montada directamente en el tablero. Todo es opcional salvo `pasos`:
 *  - mano / manoRival: [ids]; tablero: {casilla 1-16: "A3334" (azul) | "R2414" (rojo), con el id de la carta}; cementerio / cementerioRival: [ids]
 *  - elementos: {casilla: "FUEGO"...}; mana, manaRival, vida, vidaRival (por defecto 20); triada: {azul: ["horizontal"...], rojo: [...]}
 *  - racha (turnos seguidos con línea del azul); esquina (0-3, esquina de inicio); turno: "rojo" (empieza el rival; por defecto el azul)
 *  - reglas (se suman a las de la lección); subasta: true (la escena empieza por la subasta); ofertaRival: n (cartas que ofrece)
 *  - retorno: [ids] cartas azules que se pagaron en la subasta: están en el Destierro y ¡RETORNO! puede devolverlas, en ese orden
 *  - guion: [{carta: id, casillas: [...]}] jugadas del rival (la primera casilla legal); agotado el guion juega la IA más fácil (Game.NIVEL_INICIAL)
 *  - pista (opcional: sustituye a la de la lección)
 *  - pasos: [{texto, gesto: "habla"|"celebra"|"duda", resaltar, espera, demo, libre}]
 *      resaltar: {casilla | casillas, carta | cartas (ids de la mano), zona: "mano"|"tablero"|"vida"|"mana"|"sacrificios"|"cementerio"|"triada"|"esquina"|"historial"}
 *      sin `espera` ni `demo`: globo informativo, avanza con «Siguiente» (y mientras tanto nadie juega)
 *      demo: {jugar: id, casilla}: la guía hace la jugada por ti; el paso acaba con el turno
 *      espera: condición (abajo). Si el alumno coloca una carta y al acabar su turno el paso sigue sin cumplirse = FALLO (salvo libre: true)
 *  - solucion: [{siguiente: true} | {demo: true} | {tocar: casilla} | {abrir: "historial"} | {sacrificar: id} | {exhumar: id} |
 *               {jugar: id, casilla} | {ofrecer: [ids]}] lo que haría el alumno ideal (la prueba la juega)
 * CONDICIONES: {evento, dueno: "jugador"|"rival", minimo, posicion (1-16), carta (id), tipo (bono), motivo, costeMin, origen, campo: {clave: valor}, campoMin: {clave: mínimo}} |
 *  {secuencia: [...]} | {todas: [...]} (en cualquier orden) | {mismaJugada: [...]} (todas en una sola colocación) | {estado: "vidaRival", max} |
 *  {tocar: [casillas en orden]} | {abrir: "historial"} | {ganar: true} | {resiste: true} (con ninguna de sus cartas el rival gana en su turno)
 * La escena acaba al cumplirse su último paso; la lección, al acabar la última escena.
 */
Game.TutorialLogica = {

	/** Las lecciones van del 1 en adelante; los acertijos del tablón de la Aventura (Game.ACERTIJOS), desde Game.Tablon.BASE. */
	leccion: function(n) { return Game.Tablon && n >= Game.Tablon.BASE ? Game.ACERTIJOS[n - Game.Tablon.BASE] : (Game.LECCIONES || [])[n - 1]; },

	/** Reglas que se apagan en todas las lecciones; cada una enciende solo lo que enseña (lección.reglas y escena.reglas). */
	REGLAS_BASE: {START_AUCTION: false, SOLO_PROTECTION: false, FIRST_PLAYER_LINE_BONUS_DAMAGE: 0, BONUS_PLUS: false, BONUS_SUPER: false, BONUS_ELEMENTAL: false,
		BONUS_DOMINIO: false, BONUS_HUMILLACION: false, BONUS_NEXO: false, BONUS_COMBO: false, BONUS_FURIA: false, BONUS_TEMPLANZA: false, BONUS_EXHUMAR: false,
		BONUS_TRIADA: false, BONUS_VINCULO: false, BONUS_ASEDIO: false, BONUS_RACHA: false, BONUS_UMBRAL: false, BONUS_RESILIENCIA: false,
		BONUS_ULTRA: false, BONUS_VENTAJA: false, BONUS_RETORNO: false, VICTORIA_NEXOS: false, VICTORIA_TRIADA: false},

	/** Pone en `destino` (Game) las reglas de la lección y la escena. La lección real (examen) usa las de por defecto. */
	aplicarReglas: function(lec, esc, destino) {
		var g = destino || Game, k, capas = [Engine.DEFAULT_RULES].concat(lec.real ? [] : [Game.TutorialLogica.REGLAS_BASE, lec.reglas || {}, (esc && esc.reglas) || {}]);
		for (var i = 0; i < capas.length; i++)
			for (k in capas[i]) if (k !== "ELEMENTAL" || g !== Game) g[k] = capas[i][k];   // Game.ELEMENTAL es de solo lectura (sale de Game.rules, que fija Game.aplicarModo)
		if (!lec.real) {
			g.HAND_SIZE = Math.max((esc.mano || []).length, 0);
			if (esc.subasta) g.START_AUCTION = true;
		}
	},

	elementosDe: function(esc) {
		var out = [], i, k;
		for (i = 0; i < 16; i++) out.push(0);
		for (k in (esc.elementos || {})) out[Number(k) - 1] = Engine.ELEMENTS[esc.elementos[k]];
		return out;
	},

	/** "A3334" → {id: 3334, dueno: Engine.PLAYER}. */
	leerFicha: function(t) { return {id: Number(String(t).slice(1)), dueno: String(t).charAt(0) === "A" ? Engine.PLAYER : Engine.OPPONENT}; },

	/** Ids de un lado, en orden: mano, tablero, cementerio y relleno (cartas baratas para que haya mazo que robar). */
	mazoDe: function(esc, dueno) {
		var azul = dueno === Engine.PLAYER, ids = (azul ? esc.mano : esc.manoRival || Game.LECCIONES_MANO_RIVAL).slice(0), k, f;
		for (k in (esc.tablero || {})) { f = Game.TutorialLogica.leerFicha(esc.tablero[k]); if (f.dueno === dueno) ids.push(f.id); }
		ids = ids.concat((azul ? esc.cementerio : esc.cementerioRival) || [], (azul && esc.retorno) || []);
		return ids.concat((azul ? Game.LECCIONES_RELLENO : Game.LECCIONES_RELLENO_RIVAL).filter(function(id) { return ids.indexOf(id) < 0; }));
	},

	/** Opciones de Engine.createGame de una escena (las reglas ya están puestas con aplicarReglas). */
	opcionesPartida: function(lec, esc, catalogo) {
		var T = Game.TutorialLogica;
		return {rules: Game, seed: esc.semilla || 1, ordenFijo: true, inicia: esc.turno !== "rojo", elementos: T.elementosDe(esc),
			decks: {player: Engine.resolveDeck(T.mazoDe(esc, Engine.PLAYER), catalogo, undefined, "lección (azul)"),
				opponent: Engine.resolveDeck(T.mazoDe(esc, Engine.OPPONENT), catalogo, undefined, "lección (rojo)")}};
	},

	/** Monta la posición de la escena sobre la partida recién creada (manos, tablero, cementerios, maná, vida, marcadores). @return {boolean} si todo cupo */
	montar: function(state, esc) {
		var T = Game.TutorialLogica, ok = true, pilas = {};
		[Engine.PLAYER, Engine.OPPONENT].forEach(function(d) {
			var s = Engine.side(state, d);
			pilas[d] = s.hand.concat(s.deck.slice().reverse());   // en el orden de mazoDe
			s.hand.length = 0; s.deck.length = 0;
		});
		function sacar(d, id) {
			for (var i = 0; i < pilas[d].length; i++) if (pilas[d][i].id === id) return pilas[d].splice(i, 1)[0];
			ok = false;
			return null;
		}
		function aMano(d, ids) { ids.forEach(function(id) { var c = sacar(d, id); if (c) Engine.side(state, d).hand.push(c); }); }
		aMano(Engine.PLAYER, esc.mano || []);
		aMano(Engine.OPPONENT, esc.manoRival || Game.LECCIONES_MANO_RIVAL);
		for (var k in (esc.tablero || {})) {
			var f = T.leerFicha(esc.tablero[k]), c = sacar(f.dueno, f.id);
			if (c) { c.position = Number(k) - 1; c.owner = f.dueno; state.board[c.position] = c; }
		}
		[[Engine.PLAYER, esc.cementerio], [Engine.OPPONENT, esc.cementerioRival]].forEach(function(p) {
			(p[1] || []).forEach(function(id) { var g = sacar(p[0], id); if (g) { g.leftBoard = true; Engine.side(state, p[0]).graveyard.push(g); } });
		});
		if (esc.retorno) {
			state.retorno = {owner: Engine.PLAYER, uids: []};
			esc.retorno.forEach(function(id) {
				var x = sacar(Engine.PLAYER, id);
				if (x) { x.exileReason = "subasta"; state.player.exile.push(x); state.retorno.uids.push(x.uid); }
			});
		}
		[Engine.PLAYER, Engine.OPPONENT].forEach(function(d) {
			var s = Engine.side(state, d), azul = d === Engine.PLAYER;
			pilas[d].reverse().forEach(function(x) { s.deck.push(x); });
			var mana = azul ? esc.mana : esc.manaRival, vida = azul ? esc.vida : esc.vidaRival, tri = (esc.triada || {})[azul ? "azul" : "rojo"] || [];
			if (mana !== undefined) s.mana = mana;
			if (vida !== undefined) s.startLife = vida;
			s.triada = {horizontal: tri.indexOf("horizontal") >= 0, vertical: tri.indexOf("vertical") >= 0, diagonal: tri.indexOf("diagonal") >= 0};
		});
		if (esc.racha) state.player.racha = esc.racha;
		if (esc.esquina !== undefined) state.esquina = esc.esquina;
		if (esc.tablero) {   // hay cartas puestas: la regla de la primera carta ya no aplica
			state.firstCardPlaced = true; state.secondCardPlaced = true;
			state.nexos = Engine.nexusCells(state.rules).map(function(p) { return state.board[p] ? state.board[p].owner : undefined; });
		}
		return ok;
	},

	/** La jugada del guion para el turno del rival: {index, position} o null (juega la IA). Se calcula una vez por turno. */
	jugadaRival: function(state, seg) {
		if (!seg || !seg.escena) return null;
		if (seg.memo && seg.memo.firma === state.history.length) return seg.memo.jugada;
		var entrada = (seg.escena.guion || [])[seg.guion++], jugada = null;
		if (entrada) {
			var hand = state.opponent.hand, idx = -1, h;
			for (h = 0; h < hand.length; h++) if (hand[h].id === entrada.carta) { idx = h; break; }
			var restr = Engine.placementRestriction(state);
			if (idx >= 0 && state.opponent.mana - hand[idx].mana > 0)
				for (var c = 0; c < entrada.casillas.length; c++) {
					var p = entrada.casillas[c] - 1;
					if (state.board[p] === undefined && (!restr || restr.allowed.indexOf(p) >= 0)) { jugada = {index: idx, position: p}; break; }
				}
		}
		seg.memo = {firma: state.history.length, jugada: jugada};
		return jugada;
	},

	// ---------------------------------------------------------------- condiciones

	crearTracker: function(c) {
		var t = {c: c, n: 0, ok: false, i: 0, subs: null};
		var lista = c.secuencia || c.todas || c.mismaJugada;
		if (lista) t.subs = lista.map(Game.TutorialLogica.crearTracker);
		return t;
	},

	coincide: function(c, e) {
		if (e.type !== c.evento) return false;
		if (c.dueno) {
			var owner = (e.owner !== undefined) ? e.owner : (e.jugador !== undefined ? e.jugador : e.winner);
			if ((c.dueno === "jugador") !== (owner === Engine.PLAYER)) return false;
		}
		if (c.posicion !== undefined && e.position !== c.posicion - 1) return false;
		if (c.carta !== undefined && !(e.card && e.card.id === c.carta)) return false;
		if (c.tipo !== undefined && e.tipo !== c.tipo) return false;
		if (c.motivo !== undefined && e.motivo !== c.motivo) return false;
		if (c.costeMin !== undefined && !(e.card && e.card.mana >= c.costeMin)) return false;
		if (c.origen !== undefined && e.from !== c.origen) return false;
		for (var k in (c.campo || {})) if (e[k] !== c.campo[k]) return false;
		for (var m in (c.campoMin || {})) if (!(e[m] >= c.campoMin[m])) return false;
		return true;
	},

	/** Alimenta un tracker con los eventos de una acción; true si ya se cumple. */
	alimentar: function(t, eventos, state) {
		var T = Game.TutorialLogica, c = t.c, i;
		if (t.ok) return true;
		if (c.mismaJugada) {
			if (eventos.some(function(e) { return e.type === "place"; })) t.subs = c.mismaJugada.map(T.crearTracker);   // otra colocación: se empieza a contar de nuevo
			t.subs.forEach(function(s) { T.alimentar(s, eventos, state); });
			t.ok = t.subs.every(function(s) { return s.ok; });
		} else if (c.todas) {
			t.subs.forEach(function(s) { T.alimentar(s, eventos, state); });
			t.ok = t.subs.every(function(s) { return s.ok; });
		} else if (c.secuencia) {
			if (T.alimentar(t.subs[t.i], eventos, state)) t.i++;
			t.ok = t.i >= t.subs.length;
		} else if (c.estado === "vidaRival") {
			t.ok = !!state && Engine.life(state, Engine.OPPONENT) <= c.max;
		} else if (c.ganar) {
			t.ok = eventos.some(function(e) { return e.type === "gameOver" && e.winner > 0; });
		} else if (c.resiste) {
			t.ok = eventos.some(function(e) { return e.type === "turn" && e.owner === Engine.OPPONENT; }) && T.resiste(state);
		} else if (c.demo) {
			t.ok = eventos.some(function(e) { return e.type === "turn" || e.type === "gameOver"; });
		} else if (c.evento) {
			for (i = 0; i < eventos.length; i++) if (T.coincide(c, eventos[i])) t.n++;
			t.ok = t.n >= (c.minimo || 1);
		}
		return t.ok;   // tocar, abrir y «Siguiente» no salen del motor: ver tocar(), abrir() y siguiente()
	},

	/** Le toca al rival: ¿ninguna de sus jugadas acaba la partida a su favor? Se prueban todas sobre una copia. */
	resiste: function(state) {
		var n = state.opponent.hand.length, i, p, s;
		for (i = 0; i < n; i++) for (p = 0; p < 16; p++) {
			if (state.board[p] !== undefined) continue;
			s = MonteCarloAI.cloneState(state);
			s.rules = state.rules;   // en el juego las reglas son `Game`, una función, y la copia no se lleva las funciones
			Engine.playTurn(s, i, p);
			if (Engine.isOver(s) && Engine.winner(s) < 0) return false;
		}
		return true;
	},

	// ---------------------------------------------------------------- seguimiento

	/** Seguimiento nuevo de una lección, en la escena `e` (índice, 0 por defecto). */
	crearSeguimiento: function(lec, n) {
		var seg = {lec: lec, n: n || 0, e: 0, escena: null, paso: 0, pasoT: null, guion: 0, memo: null, jugo: -1, fallos: 0, fallo: false, lista: false, superada: false};
		Game.TutorialLogica.empezarEscena(seg, 0);
		return seg;
	},

	/** Empieza la escena `e`; con `reintento` salta los globos informativos del principio. */
	empezarEscena: function(seg, e, reintento) {
		if (e !== seg.e) seg.fallos = 0;
		seg.e = e;
		seg.escena = seg.lec.escenas[e];
		seg.guion = 0; seg.memo = null; seg.jugo = -1; seg.fallo = false; seg.lista = false;
		var p = 0, pasos = seg.escena.pasos;
		if (reintento)
			while (p < pasos.length - 1 && !pasos[p].espera) p++;
		Game.TutorialLogica.irAPaso(seg, p);
	},

	irAPaso: function(seg, p) {
		var pasos = seg.escena.pasos, x = pasos[p];
		seg.paso = p;
		seg.pasoT = x ? Game.TutorialLogica.crearTracker(x.demo ? {demo: x.demo} : (x.espera || {siguiente: true})) : null;
		if (!x) {
			seg.lista = true;
			if (seg.e >= seg.lec.escenas.length - 1) seg.superada = true;
		}
	},

	pasoActual: function(seg) { return (seg && seg.escena && !seg.lista) ? seg.escena.pasos[seg.paso] : null; },

	/** Clase del paso actual: "info" (Siguiente) | "demo" | "tocar" | "abrir" | "jugar" | "" (escena terminada). */
	clase: function(seg) {
		var p = Game.TutorialLogica.pasoActual(seg);
		if (!p) return "";
		if (p.demo) return "demo";
		if (!p.espera) return "info";
		return p.espera.tocar ? "tocar" : (p.espera.abrir ? "abrir" : "jugar");
	},

	/** ¿Puede actuar el alumno? (solo en los pasos de jugar y sin fallo pendiente) */
	puedeActuar: function(seg) { return !!seg && !seg.fallo && !seg.superada && Game.TutorialLogica.clase(seg) === "jugar"; },

	/** ¿El rival debe esperar? (globo informativo, escena terminada o fallo) */
	congelado: function(seg) { return !seg || seg.fallo || seg.lista || Game.TutorialLogica.clase(seg) !== "jugar"; },

	/** Procesa los eventos de una acción del motor. @return {boolean} si algo cambió (paso, fallo o fin) */
	observar: function(seg, eventos, state) {
		var T = Game.TutorialLogica;
		if (!seg || seg.superada || seg.lista || seg.fallo) return false;
		var antes = seg.paso, p = T.pasoActual(seg);
		if (T.clase(seg) === "jugar" && eventos.some(function(e) { return e.type === "place" && e.owner === Engine.PLAYER; })) seg.jugo = seg.paso;
		if (seg.pasoT && T.alimentar(seg.pasoT, eventos, state)) T.irAPaso(seg, seg.paso + 1);
		if (seg.paso !== antes) return true;
		var fin = null;
		eventos.forEach(function(e) { if (e.type === "gameOver") fin = e; });
		var acaboTurno = eventos.some(function(e) { return e.type === "turn" && e.owner === Engine.OPPONENT; });
		var subastaPerdida = !!(p && p.espera && p.espera.evento === "auction") && eventos.some(function(e) { return e.type === "auction" && e.winner !== Engine.PLAYER; });
		if ((fin && !seg.lista) || subastaPerdida || (acaboTurno && seg.jugo === seg.paso && p && p.espera && !p.libre)) {
			seg.fallo = true;
			seg.fallos++;
			return true;
		}
		return false;
	},

	siguiente: function(seg) {
		if (!seg || seg.fallo || Game.TutorialLogica.clase(seg) !== "info") return false;
		Game.TutorialLogica.irAPaso(seg, seg.paso + 1);
		return true;
	},

	/** El alumno toca una casilla (0-15). @return {string} "" (no tocaba tocar), "bien", "mal" */
	tocar: function(seg, posicion) {
		var T = Game.TutorialLogica;
		if (!seg || seg.fallo || T.clase(seg) !== "tocar") return "";
		var lista = T.pasoActual(seg).espera.tocar;
		if (lista[seg.pasoT.i] - 1 !== posicion) { seg.fallos++; seg.pasoT.i = 0; return "mal"; }
		seg.pasoT.i++;
		if (seg.pasoT.i >= lista.length) T.irAPaso(seg, seg.paso + 1);
		return "bien";
	},

	abrir: function(seg, que) {
		var T = Game.TutorialLogica;
		if (!seg || seg.fallo || T.clase(seg) !== "abrir" || T.pasoActual(seg).espera.abrir !== que) return false;
		T.irAPaso(seg, seg.paso + 1);
		return true;
	},

	/** Hay pista desde el 2.º fallo de la escena. */
	pista: function(seg) { return (seg && seg.fallos >= 2) ? (seg.escena.pista || seg.lec.pista || "") : ""; }
};
