"use strict";

/**
 * TENSIÓN DE LA PARTIDA (decisión del usuario, 17-dic-2026): el tablero es el protagonista y acompaña la emoción de la partida.
 * Tres fases, que solo suben (una remontada no devuelve la calma):
 *  0 «inicio»     nadie destaca, cualquiera puede ganar: música tranquila (calmaN), elementos lentos, resolución algo más pausada;
 *  1 «medio»      se vislumbra un ganador posible, pero se puede remontar: música moderada (bgmN);
 *  2 «desenlace»  hay un claro ganador y el peligro es grande: música frenética (intensaN), elementos rápidos, golpes más fuertes.
 *
 * `medir(state)` es pura: valor de 0 a 1 = la amenaza mayor entre la vida (vida más baja y diferencia de vidas) y las victorias alternativas
 * (esquinas Nexo y marcadores de Tríada del que más tiene). Fase 1 desde UMBRAL_MEDIO y fase 2 desde UMBRAL_DESENLACE.
 * `actualizar(state, delta)` (main.js, cada fotograma) guarda el máximo alcanzado y lo suaviza: `intensidad()` sube despacio, nunca de golpe.
 * Lo que la usa: la música (Game.Sound.pulsoMusica), el ritmo de las animaciones (`tempo`, en main.js), la fuerza de temblores, zooms y destellos
 * (`fuerza`, en fx.js), las animaciones de los elementos (`ritmoElementos`) y el aura de los Nexos (js/grafica/victorias.js).
 * Sin cambios de golpe: los valores van del 92 % al 120 % de velocidad. Con «Reducir efectos» el ritmo y la fuerza se quedan en 1.
 */
Game.Tension = (function() {
	var T = {};
	// Medido (17-dic-2026, 100 partidas Balanceada y 100 Estratega con las reglas por defecto): la fase media empieza hacia el 41-45 % de la
	// partida y el desenlace hacia el 68-71 % (llegan el 100 % y el 97-99 % de las partidas): un tercio de partida para cada una.
	T.UMBRAL_MEDIO = 0.4;        // p. ej. vida 12 contra 12, o 14 contra 20, o 2 marcadores de Tríada
	T.UMBRAL_DESENLACE = 0.75;   // p. ej. vida 5, o 10 contra 20, o 8 contra 16, o 3 esquinas Nexo
	T.PESO_DIFERENCIA = 0.5;     // cuánto suma la diferencia de vidas (relativa a la vida inicial)
	T.RIESGO_NEXOS = [0, 0.1, 0.4, 0.8, 1];   // por esquinas Nexo del que más tiene
	T.RIESGO_TRIADA = [0, 0.15, 0.45, 1];     // por marcadores de Tríada encendidos del que más tiene
	T.SUBIDA_MS = 2500;          // la intensidad tarda unos 2,5 s en alcanzar un valor nuevo
	T.TEMPO = [0.92, 1.2];       // velocidad de las animaciones de la jugada: inicio, desenlace
	T.FUERZA = [0.85, 1.3];      // temblores, zooms y destellos
	T.ELEMENTOS = [0.7, 1.35];   // animación y partículas de las casillas elementales

	var pico = 0, suave = 0, fase = 0, marca = null;

	function regla(rules, k) { return !!rules && Engine.rule(rules, k); }
	function contarTriada(side) {
		var t = side && side.triada;
		return t ? (t.horizontal ? 1 : 0) + (t.vertical ? 1 : 0) + (t.diagonal ? 1 : 0) : 0;
	}
	function limitar(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
	function mezcla(par, i) { return par[0] + (par[1] - par[0]) * i; }

	/** Fase (0, 1, 2) de un valor de tensión. */
	T.faseDe = function(valor) { return valor >= T.UMBRAL_DESENLACE ? 2 : (valor >= T.UMBRAL_MEDIO ? 1 : 0); };

	/**
	 * Tensión del estado, sin memoria. @returns {{valor: number, fase: number, vida: number, nexos: number, triada: number}}
	 */
	T.medir = function(state) {
		if (!state || !state.player || !state.opponent) return {valor: 0, fase: 0, vida: 0, nexos: 0, triada: 0};
		var rules = state.rules, inicial = (rules && Engine.rule(rules, "START_LIFE")) || 20;
		var a = Engine.life(state, Engine.PLAYER), b = Engine.life(state, Engine.OPPONENT);
		var vida = limitar(1 - Math.min(a, b) / inicial) + T.PESO_DIFERENCIA * Math.abs(a - b) / inicial;
		var n = 0, t = 0;
		if (state.board && rules && Engine.nexosAbiertosCon(rules, a, b))
			n = Math.max(Engine.nexosDe(state.board, Engine.PLAYER, rules), Engine.nexosDe(state.board, Engine.OPPONENT, rules));
		if (regla(rules, "VICTORIA_TRIADA")) t = Math.max(contarTriada(state.player), contarTriada(state.opponent));
		var valor = limitar(Math.max(vida, T.RIESGO_NEXOS[Math.min(n, 4)] || 0, T.RIESGO_TRIADA[Math.min(t, 3)] || 0));
		return {valor: valor, fase: T.faseDe(valor), vida: vida, nexos: n, triada: t};
	};

	/** Vuelve a la calma (partida nueva). */
	T.reiniciar = function() { pico = 0; suave = 0; fase = 0; marca = null; };

	/**
	 * Sigue la partida en curso (cada fotograma). Una partida nueva (otra semilla o un historial más corto) empieza de cero.
	 * @param {Object} state; @param {number} delta ms
	 */
	T.actualizar = function(state, delta) {
		if (!state) return;
		var largo = state.history ? state.history.length : 0;
		if (!marca || marca.seed !== state.seed || largo < marca.largo) T.reiniciar();
		marca = {seed: state.seed, largo: largo};
		var m = T.medir(state);
		if (m.valor > pico) pico = m.valor;
		if (m.fase > fase) fase = m.fase;
		suave += (pico - suave) * Math.min(1, Math.max(delta || 0, 0) / T.SUBIDA_MS * 3);
		if (pico - suave < 0.001) suave = pico;
	};

	/** Fase alcanzada (0, 1, 2): nunca baja en la misma partida. */
	T.fase = function() { return fase; };
	/** Intensidad suavizada (0 a 1) de lo alcanzado. */
	T.intensidad = function() { return suave; };

	function reducido() { return !!(Game.settings && Game.settings.REDUCED_FX); }
	/** Velocidad de las animaciones de la jugada (capturas, líneas, bonos): 0,92 al empezar a 1,2 en el desenlace. */
	T.tempo = function() { return reducido() ? 1 : mezcla(T.TEMPO, suave); };
	/** Multiplicador de temblores, zooms y destellos. */
	T.fuerza = function() { return reducido() ? 1 : mezcla(T.FUERZA, suave); };
	/** Velocidad de las casillas elementales. */
	T.ritmoElementos = function() { return reducido() ? 1 : mezcla(T.ELEMENTOS, suave); };

	return T;
})();
