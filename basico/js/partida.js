"use strict";

/*
 * MODO BÁSICO: controlador de la partida, SIN DOM. Aplica las acciones en el motor como js/juego/main.js (play -> resolve -> endTurn),
 * apunta el progreso una vez por acción y pide las jugadas a BASICO.IA. Ninguna regla se decide aquí.
 * La vista pone `alEventos(eventos, state, grupos)` (grupos: los eventos de cada acción) y, al terminar de animarlos, llama a continuar().
 * La persona es el azul (Engine.PLAYER); la CPU, el rojo.
 */
BASICO.Partida = (function() {
	var PAUSA_IA = 400;   // ms mínimos antes de mostrar la jugada del rival (para que se vea que le toca)
	var state = null, numero = 0, nivel = null, pensando = false, pausa = 0, resultado = null;
	var P = {alEventos: null, alPensar: null};

	function pensar(v) {
		pensando = v;
		if (P.alPensar) P.alPensar(v);
	}

	/** Aplica una acción y añade sus eventos a `grupos`. @return {boolean} false si el motor la rechaza */
	function accion(a, grupos) {
		var ev = Engine.apply(state, a).events, r;
		if (ev.length && ev[ev.length - 1].type === "invalid") return false;
		if (a.type === "play") {
			if (state.phase === "placed") ev = ev.concat(Engine.apply(state, {type: "resolve"}).events);
			if (state.phase === "resolved") ev = ev.concat(Engine.apply(state, {type: "endTurn"}).events);
		}
		r = Game.Progreso.alEventos(ev, state);
		if (r) resultado = r;
		grupos.push(ev);
		return true;
	}

	function emitir(grupos) {
		var lista = [], k;
		for (k = 0; k < grupos.length; k++) lista = lista.concat(grupos[k]);
		if (P.alEventos) P.alEventos(lista, state, grupos);
	}

	function cancelarEspera() {
		if (pausa) BASICO.reloj.cancelar(pausa);
		pausa = 0;
		if (pensando) {
			if (BASICO.IA && BASICO.IA.cancelar) BASICO.IA.cancelar();
			pensar(false);
		}
	}

	/** Pide algo a la IA; la respuesta de otra partida o de otro turno se descarta. */
	function pedir(tipo, cb) {
		var partida = numero, turno = state.history.length, t0 = Date.now(), hecho = false;
		function responder(res) {
			if (hecho || partida !== numero || !pensando || state.history.length !== turno) return;
			if (res && (res.partida !== partida || res.turno !== turno)) return;
			hecho = true;
			pausa = BASICO.reloj.esperar(function() {
				pausa = 0;
				pensar(false);
				cb(res || {});
			}, Math.max(0, PAUSA_IA - (Date.now() - t0)));
		}
		pensar(true);
		try {
			BASICO.IA.pedir({tipo: tipo, partida: partida, turno: turno, state: state, dueno: Engine.OPPONENT, nivel: nivel}, responder);
		} catch (e) {
			if (typeof console !== "undefined") console.error("TRIKA: la IA falló: " + e);
			responder(null);
		}
	}

	function indiceDe(lista, uid) {
		var k;
		for (k = 0; k < lista.length; k++) if (lista[k].uid === uid) return k;
		return -1;
	}

	/** Jugada de respaldo si la de la IA no vale: la primera que no pierda; si no hay, sacrifica y reintenta; si no, la primera válida. */
	function respaldo(grupos) {
		var i, c, pv, peor, n = state.rules.BOARD_SIZE * state.rules.BOARD_SIZE;
		while (!Engine.isOver(state) && state.phase === "turn") {
			peor = null;
			for (i = 0; i < state.opponent.hand.length; i++)
				for (c = 0; c < n; c++) {
					pv = Engine.preview(state, i, c);
					if (!pv.valid) continue;
					if (!pv.losesByMana) return accion({type: "play", index: i, position: c}, grupos);
					if (!peor) peor = {type: "play", index: i, position: c};
				}
			if (state.opponent.hand.length > 1) { if (!accion({type: "sacrifice", index: 0}, grupos)) return false; }
			else return peor ? accion(peor, grupos) : false;
		}
		return false;
	}

	function aplicarIA(res) {
		var grupos = [], k, i, lista;
		lista = res.exhumar || [];
		for (k = 0; k < lista.length && !Engine.isOver(state); k++) {
			i = indiceDe(state.opponent.graveyard, lista[k]);
			if (i >= 0) accion({type: "exhume", index: i}, grupos);
		}
		lista = res.sacrificar || [];
		for (k = 0; k < lista.length && !Engine.isOver(state); k++) {
			i = indiceDe(state.opponent.hand, lista[k]);
			if (i >= 0) accion({type: "sacrifice", index: i}, grupos);
		}
		if (!Engine.isOver(state)) {
			i = indiceDe(state.opponent.hand, res.uid);
			if (i < 0 || !accion({type: "play", index: i, position: res.casilla}, grupos)) {
				if (typeof console !== "undefined") console.warn("TRIKA: jugada de la IA no válida; se usa una de respaldo.");
				respaldo(grupos);
			}
		}
		emitir(grupos);
	}

	P.crear = function(opciones) {
		P.cerrar();
		state = BASICO.nuevaPartida(opciones);
		numero++;
		nivel = Game.settings.AI_OPPONENT;
		resultado = null;
		if (BASICO.IA && BASICO.IA.arrancar) BASICO.IA.arrancar();
		return state;
	};

	/** Abandona la partida en curso: no se apunta nada. */
	P.cerrar = function() {
		cancelarEspera();
		numero++;
		state = null;
		Game.Progreso.partida = null;
	};

	P.estado = function() { return state; };
	P.nivel = function() { return nivel; };
	P.numero = function() { return numero; };
	P.resultado = function() { return resultado; };
	P.pensando = function() { return pensando; };
	P.terminada = function() { return !!state && Engine.isOver(state); };
	P.turnoPersona = function() {
		return !!state && !pensando && state.phase === "turn" && state.turn === Engine.PLAYER && !Engine.isOver(state);
	};

	function propia(a) {
		var grupos = [];
		if (!P.turnoPersona() || !accion(a, grupos)) return false;
		emitir(grupos);
		return true;
	}
	P.jugar = function(indice, casilla) { return propia({type: "play", index: indice, position: casilla}); };
	P.sacrificar = function(indice) { return propia({type: "sacrifice", index: indice}); };
	P.exhumar = function(indice) { return propia({type: "exhume", index: indice}); };

	/** Subasta de inicio: la oferta de la persona (índices de su mano, en el orden marcado); la del rival la da la IA. */
	P.ofertar = function(indices) {
		if (!state || state.phase !== "auction" || pensando || !Engine.validAuctionOffer(state, Engine.PLAYER, indices)) return false;
		var mia = indices.slice();
		pedir("subasta", function(res) {
			var suya = res.oferta, grupos = [];
			if (!suya || !Engine.validAuctionOffer(state, Engine.OPPONENT, suya)) suya = [];
			accion({type: "auction", player: mia, opponent: suya}, grupos);
			emitir(grupos);
		});
		return true;
	};

	P.rendirse = function() {
		if (!state || Engine.isOver(state)) return false;
		cancelarEspera();
		var grupos = [];
		if (!accion({type: "rendirse", player: Engine.PLAYER}, grupos)) return false;
		emitir(grupos);
		return true;
	};

	/** Juega la CPU si le toca. La vista la llama al acabar de animar. */
	P.continuar = function() {
		if (!state || pensando || state.phase !== "turn" || state.turn !== Engine.OPPONENT || Engine.isOver(state)) return false;
		pedir("turno", aplicarIA);
		return true;
	};

	return P;
})();
