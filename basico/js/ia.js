"use strict";

/*
 * MODO BÁSICO: la IA rival. Aquí están la decisión (común a la ventana y al Web Worker, js/ia_worker.js) y el cliente que la pide.
 * La IA se llama como en js/juego/main.js (aiUpdate y aiAuctionOffer); ninguna regla se escribe aquí.
 *
 * BASICO.IA.pedir({tipo: "turno"|"subasta", partida, turno, state, dueno, nivel}, cb)   turno = state.history.length
 *   cb({partida, turno, tipo, exhumar: [uid], sacrificar: [uid], uid, casilla, oferta, nivelUsado, muestras, cortada, ms, via})
 *   Se aplica en este orden: exhumar, sacrificar, jugar. uid null = no puede jugar. oferta: índices de la mano (subasta de maná: un número).
 *   Siempre responde más tarde (nunca dentro de pedir). Un pedir nuevo descarta el anterior.
 * BASICO.IA.cancelar() / cerrar() / arrancar() (opcional: crea el Worker por adelantado) / decidir(state, pedido) (síncrona)
 */
(function() {
	var IA = BASICO.IA = {};

	BASICO.LIMITE_IA_MS = 6000;      // límite de la búsqueda de Hechicero y Leyenda dentro del Worker
	BASICO.MARGEN_IA_MS = 5000;      // lo que se espera de más antes de dar el Worker por perdido
	BASICO.ARRANQUE_IA_MS = 30000;   // y además, mientras el Worker todavía carga sus scripts (tablet lenta)
	BASICO.PASO_WORKER_MS = 100;     // el Worker busca por tramos para atender una cancelación
	BASICO.PASO_LOCAL_MS = 8;        // sin Worker: tramos cortos para no congelar la pantalla
	BASICO.URL_WORKER = "js/ia_worker.js";

	// ---------------------------------------------------------------- decisión (ventana y Worker)

	function uids(cartas) {
		return cartas.map(function(c) { return c.uid; });
	}

	/**
	 * Prepara una decisión. `p` = {tipo, dueno, nivel, memoria}. `memoria` = plan de apertura de la Estratega (Hechicero, Leyenda), que en
	 * main.js vive en la IA durante toda la partida; aquí la IA se crea en cada pedido y el plan viaja con uid en vez de la carta.
	 * @return {{paso: function(number): boolean, resultado: function(): Object}}  paso(ms) avanza la búsqueda; true = terminada
	 */
	IA.tarea = function(state, p, incremental) {
		var who = p.dueno, mine = Engine.side(state, who), foe = Engine.side(state, !who), subasta = p.tipo === "subasta";
		var ai = createAI(p.nivel, mine.hand, state.board, state.elements), oferta = [], mem = p.memoria, c;
		var azar = {rngState: (state.seed ^ 0x5bd1e995) | 0};   // el mismo azar propio de las IA que main.js
		ai.random = function() { return Engine.random(azar); };
		if (subasta) {
			oferta = (Engine.auctionMode(Game) === "cartas") ? ai.auctionOffer(Engine.auctionMaxCards(Game, mine.hand.length)) :
				ai.auctionBid(Engine.auctionMaxBid(Game));
		} else {
			if (mem) {
				c = state.board[mem.cell];
				ai.plan = {cell: mem.cell, weakCell: mem.weakCell, step: mem.step, card: (c && c.uid === mem.uid) ? c : null};
			}
			ai.update(Game.CARDS_TO_WIN - Engine.life(state, !who), Game.CARDS_TO_WIN - Engine.life(state, who), mine.mana, foe.mana,
				mine.deck.length, {graveyard: mine.graveyard, exhumes: state.exhumes, thisLife: Engine.life(state, who),
					thatLife: Engine.life(state, !who), cardBonus: Engine.firstCardBonus(state, who), mods: Engine.turnModifiers(state, who),
					state: state, incremental: !!incremental});
		}
		return {
			paso: function(ms) { return !ai.pensando || ai.paso(ms); },
			resultado: function() {
				var plan = ai.plan, juega = !subasta && ai.nextCard !== undefined;
				return {
					tipo: p.tipo,
					exhumar: subasta ? [] : uids(ai.exhume),
					sacrificar: subasta ? [] : uids(ai.banish),
					uid: juega ? ai.nextCard.uid : null,
					casilla: juega ? ai.nextPosition : null,
					oferta: oferta,
					nivelUsado: p.nivel,
					muestras: ai.muestrasHechas || 0,
					cortada: !!ai.cortada,
					memoria: subasta ? (mem || null) :
						(plan ? {cell: plan.cell, weakCell: plan.weakCell, step: plan.step, uid: plan.card ? plan.card.uid : null} : null)
				};
			}
		};
	};

	/** La decisión entera, de una vez. */
	IA.decidir = function(state, p) {
		var t = IA.tarea(state, p, false);
		return t.resultado();
	};

	// ---------------------------------------------------------------- cliente

	var worker = null, listo = false, sinWorker = false, fallos = 0, serie = 0;
	var pendiente = null;   // el único pedido vivo
	var memorias = {};      // "partida:dueño" -> plan (solo de la partida en curso)
	var deLaPartida;

	function aviso(texto) {
		var con = BASICO.global.console;
		if (con && con.warn) con.warn("TRIKA (IA): " + texto);
	}

	function quitarWorker() {
		if (worker) worker.terminate();
		worker = null;
		listo = false;
	}

	/** ¿Hay Worker? Se crea una vez y se reutiliza; tras dos fallos seguidos ya no se vuelve a intentar. */
	function arrancar() {
		if (worker) return true;
		var W = BASICO.global.Worker, w;
		if (sinWorker || fallos >= 2 || !W) return false;
		try {
			w = new W(BASICO.URL_WORKER);
		} catch (e) {   // p. ej. file:// en algunos navegadores
			sinWorker = true;
			aviso("sin Web Worker: " + e.message);
			return false;
		}
		w.onmessage = function(ev) {
			var d = ev.data;
			if (w !== worker) return;
			if (d.listo) {
				listo = true;
				if (pendiente && pendiente.enWorker) vigilar(pendiente);
			} else if (pendiente && pendiente.enWorker && d.id === pendiente.id) {
				if (d.error) fallo(d.error);
				else {
					fallos = 0;
					entregar(pendiente, d.r, "worker");
				}
			}
		};
		w.onerror = function(ev) {
			if (ev && ev.preventDefault) ev.preventDefault();
			if (w === worker) fallo((ev && ev.message) || "error del Worker");
		};
		worker = w;
		return true;
	}

	/** El Worker falló o tarda demasiado: se cierra y, si había un pedido, decide Guardián aquí. */
	function fallo(motivo) {
		var q = pendiente;
		quitarWorker();
		fallos++;
		aviso(motivo + (q && q.enWorker ? "; juega Guardián" : ""));
		if (!q || !q.enWorker) return;
		q.enWorker = false;
		BASICO.reloj.cancelar(q.timer);
		q.timer = BASICO.reloj.esperar(function() {
			var r = IA.decidir(q.state, {tipo: q.p.tipo, dueno: q.p.dueno, nivel: "GUARDIAN"});
			r.memoria = q.p.memoria;
			entregar(q, r, "respaldo");
		}, 0);
	}

	function vigilar(q) {
		BASICO.reloj.cancelar(q.timer);
		q.timer = BASICO.reloj.esperar(function() { fallo("sin respuesta a tiempo"); },
			BASICO.LIMITE_IA_MS + BASICO.MARGEN_IA_MS + (listo ? 0 : BASICO.ARRANQUE_IA_MS));
	}

	function enviar(q) {
		var copia = {}, k;
		for (k in q.state)
			if (k !== "rules" && k !== "history") copia[k] = q.state[k];   // rules tiene funciones; de history la IA solo usa cuántas jugadas van
		q.enWorker = true;
		try {
			worker.postMessage({cmd: "pedir", id: q.id, p: q.p, state: copia, historial: q.state.history.length,
				reglas: BASICO.reglasPlanas(), limiteMs: BASICO.LIMITE_IA_MS});
		} catch (e) {
			fallo(e.message);
			return;
		}
		vigilar(q);
	}

	/** Sin Worker: búsqueda por partes en la propia ventana. */
	function local(q) {
		var t;
		function seguir() {
			if (pendiente !== q) return;
			if (!t) t = IA.tarea(q.state, q.p, true);
			if (t.paso(BASICO.PASO_LOCAL_MS)) entregar(q, t.resultado(), "local");
			else q.timer = BASICO.reloj.esperar(seguir, 0);
		}
		q.timer = BASICO.reloj.esperar(seguir, 0);
	}

	function entregar(q, r, via) {
		if (pendiente !== q) return;
		BASICO.reloj.cancelar(q.timer);
		pendiente = null;
		memorias[q.clave] = r.memoria;
		delete r.memoria;
		r.partida = q.partida;
		r.turno = q.turno;
		r.ms = Date.now() - q.t0;
		r.via = via;
		q.cb(r);
	}

	IA.arrancar = arrancar;

	IA.pedir = function(pet, cb) {
		IA.cancelar();
		if (pet.partida !== deLaPartida) {
			deLaPartida = pet.partida;
			memorias = {};
		}
		var clave = pet.partida + ":" + pet.dueno;
		var q = pendiente = {id: ++serie, cb: cb, state: pet.state, partida: pet.partida, turno: pet.turno, clave: clave, t0: Date.now(),
			timer: 0, enWorker: false, p: {tipo: pet.tipo, dueno: pet.dueno, nivel: pet.nivel, memoria: memorias[clave] || null}};
		if (arrancar()) enviar(q);
		else local(q);
	};

	IA.cancelar = function() {
		var q = pendiente;
		if (!q) return;
		pendiente = null;
		BASICO.reloj.cancelar(q.timer);
		if (q.enWorker && worker) worker.postMessage({cmd: "cancelar"});
	};

	IA.cerrar = function() {
		IA.cancelar();
		quitarWorker();
		sinWorker = false;
		fallos = 0;
		memorias = {};
		deLaPartida = undefined;
	};
})();
