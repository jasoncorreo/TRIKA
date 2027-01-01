"use strict";

/**
 * FRASES DEL RIVAL (#globo-rival, 25-dic-2026): en los duelos de Aventura, el rival comenta la partida de vez en cuando (Game.NPCS[id].f). Como mucho una
 * frase cada dos turnos, nunca a la vez que un consejo de la guía y sin parar el juego: el globo no se pulsa. Interruptor en la ayuda (trika.globos).
 */
Game.Globos = {
	CLAVE: "trika.globos",
	TIEMPO_MS: 4200,
	CADA_TURNOS: 4,      // turnos de los dos jugadores entre dos frases
	espera: "", gesto: "", t: 0, visible: false, turnos: 0, ultima: -99, empezada: false,

	activos: function() { try { return window.localStorage.getItem(Game.Globos.CLAVE) !== "0"; } catch (e) { return true; } },
	alternar: function() {
		var G = Game.Globos, on = !G.activos();
		try { window.localStorage.setItem(G.CLAVE, on ? "1" : "0"); } catch (e) { /* solo esta sesión */ }
		if (!on) G.cerrar();
		if (Game.updateHelpDisplay) Game.updateHelpDisplay();
	},
	aplica: function() { return Game.modo === "cpu" && !!Game.Aventura.actual && !!Game.Aventura.npc(Game.Aventura.rival) && !Game.enMenu; },
	el: function() { return (typeof document !== "undefined") ? document.getElementById("globo-rival") : null; },

	/** Momento que merece una frase en estos sucesos ("" = ninguno). El rival es el jugador 2. */
	momento: function(eventos) {
		var capturas = 0, r = "";
		eventos.forEach(function(e) {
			if (e.type === "lines" && e.owner === Engine.OPPONENT) r = "al_dominar_zona";
			else if (e.type === "lines" && e.owner === Engine.PLAYER && !r) r = "al_recibir_dano";
			else if (e.type === "capture" && e.owner === Engine.OPPONENT) capturas++;
		});
		return r || (capturas >= 2 ? "al_capturar" : "");
	},
	alEventos: function(eventos, state) {
		var G = Game.Globos, m;
		if (!G.aplica() || !G.activos() || Engine.isOver(state)) return;
		eventos.forEach(function(e) { if (e.type === "turn") G.turnos++; });
		if (!G.empezada && state.phase !== "auction") { G.empezada = true; m = "antes_del_duelo"; }
		else m = G.momento(eventos);
		if (!m || G.espera || (m !== "antes_del_duelo" && G.turnos - G.ultima < G.CADA_TURNOS)) return;
		G.gesto = m;
		G.espera = Game.Aventura.frase(Game.Aventura.rival, m, Game.Aventura.jugadas + G.turnos);
	},
	/** Cada fotograma (main.js). `ocupado` = hay una animación en marcha: la frase espera. */
	tick: function(delta, ocupado) {
		var G = Game.Globos, consejo = Game.Consejos && Game.Consejos.actual;
		if (G.visible) {
			G.t += delta;
			if (G.t >= G.TIEMPO_MS || consejo || !G.aplica()) G.cerrar();
			return;
		}
		if (!G.espera || ocupado || consejo) return;
		if (!G.aplica()) { G.espera = ""; return; }
		G.mostrar(G.espera);
	},
	mostrar: function(texto) {
		var G = Game.Globos, e = G.el(), N = Game.Aventura.npc(Game.Aventura.rival);
		G.espera = "";
		G.ultima = G.turnos;
		if (!e) return;
		e.innerHTML = '<b style="color:' + N.color + '">' + Game.Tutorial.esc(Game.Aventura.sinNombre || N.nombre) + "</b> " + (/^\(.*\)$/.test(texto) ? "<i>" + Game.Tutorial.esc(texto.slice(1, -1)) + "</i>" : Game.Tutorial.esc(texto));   // entre paréntesis: un gesto de quien no habla
		e.className = Game.settings.REDUCED_FX ? "quieto" : "";
		e.hidden = false;
		G.visible = true;
		G.t = 0;
		if (Game.Gestos) Game.Gestos.duelo(Game.Aventura.rival, G.gesto);
	},
	cerrar: function() {
		var G = Game.Globos, e = G.el();
		G.visible = false;
		if (e) { e.hidden = true; e.innerHTML = ""; }
	},
	/** Partida nueva o salida al título. */
	reiniciar: function() {
		var G = Game.Globos;
		G.espera = ""; G.turnos = 0; G.ultima = -99; G.empezada = false;
		G.cerrar();
	},
	setup: function() { Game.Globos.reiniciar(); }
};
