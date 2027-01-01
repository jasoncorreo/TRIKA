"use strict";

/**
 * AMBIENTE DE LA PARTIDA (25-dic-2026, pedido del usuario): fondos pintados detrás del tablero que cambian según dónde y cómo va la partida.
 *  - Aventura: el del lugar del mapa (LUGARES). Aprender: BASICO, el tapete de siempre (decisión del usuario, 26-dic-2026). Los demás modos: uno de BATALLA, que sale de la semilla
 *    (en red los dos ven el mismo).
 *  - Las fases de Game.Tension oscurecen y encienden el velo (clases fase1 y fase2 de #ambiente, styles.css).
 *  - Al terminar: «victoria» o «derrota» (el empate, como en la música, es «derrota»).
 * Solo es estético: no toca reglas, semilla ni lienzo. Capas (#ambiente, detrás de #gameCanvas): dos imágenes que se funden, el velo y el tablero
 * recortado (img/tablero.webp, tools/arte/tablero_suelto.js). Si un fondo no carga o la opción «Fondos pintados» (FX.FONDOS) está apagada, se ve el
 * tapete de siempre (img/board-mat.jpg, fondo de la página). Los fondos se piden solo al usarlos (caché de medios de sw.js, no el armazón).
 */
Game.Ambiente = (function() {
	var A = {};
	A.CARPETA = "img/fondos/";
	A.BATALLA = ["bosque", "agua", "fuego", "tierra", "rayo", "hielo", "viento", "veneno", "nexo", "arena"];
	/** Lugar de la Aventura (mundo y regiones) → fondo. */
	A.LUGARES = {bosque: "bosque", agua: "agua", fuego: "fuego", tierra: "tierra", rayo: "rayo", hielo: "hielo", viento: "viento", veneno: "veneno",
		nexoO: "nexo", nexoN: "nexo", nexoE: "nexo", arena: "arena", isla: "isla", vuelta: "tierra",
		"umbra/molen": "bosque", "umbra/faroles": "bosque", "umbra/quemado": "veneno", "umbra/molino_greta": "bosque", "umbra/claro": "nexo", "umbra/pozas": "agua",
		"umbra/atajo_rio": "agua", "umbra/cruce": "bosque", "umbra/vivero": "bosque", "umbra/camino": "tierra",
		"ferrum/plaza": "rayo", "ferrum/sotano": "nexo", "ferrum/tejados": "rayo", "ferrum/canales": "agua", "ferrum/mercado": "nexo", "ferrum/talleres": "fuego",
		"ferrum/pararrayos": "rayo", "ferrum/torre": "rayo", "ferrum/galeria": "nexo", "ferrum/coliseo": "arena", "ferrum/astillero": "tierra",
		cala: "agua", pozo: "tierra", "umbra/templo": "nexo", "ferrum/desvan": "rayo", "ferrum/relojeria": "rayo"};
	A.OTROS = ["isla", "victoria", "derrota"];
	/** El tapete de siempre (img/board-mat.jpg, sin paisaje): las partidas de entrenamiento. */
	A.BASICO = "basico";

	var pedido = null, visible = null, frente = 0;   // fondo pedido, fondo a la vista y capa (0 | 1) que lo muestra

	function el() { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById("ambiente") : null; }
	function capas(e) { return (e && e.querySelectorAll) ? e.querySelectorAll(".am-capa") : []; }
	function clase(e, nombre, si) { if (e && e.classList) e.classList[si ? "add" : "remove"](nombre); }

	/** ¿Están encendidos los fondos pintados? (opción del menú, Game.settings.FX.FONDOS) */
	A.activo = function() { return !(Game.settings && Game.settings.FX && Game.settings.FX.FONDOS === false); };

	/** Fondo de una partida (pura). @param {string} modo; @param {number} semilla; @param {string=} lugar de la Aventura */
	A.elegir = function(modo, semilla, lugar) {
		if (modo === "tutorial") return A.BASICO;
		if (lugar && A.LUGARES[lugar]) return A.LUGARES[lugar];
		var n = Math.floor(Math.abs(Number(semilla)));
		return A.BATALLA[(isFinite(n) ? n : 0) % A.BATALLA.length];
	};

	A.archivo = function(id) { return A.CARPETA + id + ".jpg"; };
	/** Fondo pedido (el que se ve o el que está cargando). */
	A.actual = function() { return pedido; };

	/** Quita el paisaje: queda el tapete de siempre. */
	function quitar(e) {
		var c = capas(e), i;
		for (i = 0; i < c.length; i++) clase(c[i], "ver", false);
		if (e) e.hidden = true;
		visible = null;
	}

	/**
	 * Cambia de fondo con un fundido; mientras carga sigue el anterior. Si no había ninguno, el tablero recortado sale ya sobre negro y el paisaje aparece
	 * poco a poco: así no se ve primero el tapete antiguo (era un salto al empezar la partida). Si el primero falla, se vuelve al tapete.
	 */
	A.poner = function(id) {
		if (id === pedido) return;
		pedido = id;
		var e = el();
		if (!e || !A.activo() || typeof Image !== "function") return;
		if (id === A.BASICO) { quitar(e); return; }
		if (visible === null) e.hidden = false;
		var img = new Image();
		img.onerror = function() { if (pedido === id && visible === null) e.hidden = true; };
		img.onload = function() {
			if (pedido !== id || !A.activo()) return;   // mientras cargaba se pidió otro
			var c = capas(e);
			if (c.length < 2) return;
			var nueva = visible === null ? frente : 1 - frente;
			c[nueva].style.backgroundImage = "url(\"" + A.archivo(id) + "\")";
			clase(c[nueva], "ver", true);
			clase(c[1 - nueva], "ver", false);
			frente = nueva;
			visible = id;
		};
		img.src = A.archivo(id);
	};

	/** Partida nueva: fondo según el modo, la semilla y el lugar de la Aventura, y vuelta a la calma. */
	A.partida = function(semilla) {
		A.fase(0);
		var lugar = (Game.modo === "cpu" && Game.Aventura) ? Game.Aventura.actual : null, id = A.elegir(Game.modo, semilla, lugar);
		A.poner(id);
		if (Game.Sonoro) Game.Sonoro.partida(id === A.BASICO ? "estudio" : id, lugar);   // el sonido del mismo lugar
	};

	/** Fase de la tensión (0, 1, 2; Game.Tension.fase()): el velo se oscurece y se tiñe de brasa. */
	var faseVista = 0;
	A.fase = function(n) {
		if (n === faseVista) return;
		faseVista = n;
		if (Game.Sonoro) Game.Sonoro.fase(n);
		var e = el();
		clase(e, "fase1", n === 1);
		clase(e, "fase2", n >= 2);
	};

	/** Fin de la partida: "victoria" o "derrota" (lo mismo que la música). */
	A.final = function(resultado) {
		A.fase(0);
		A.poner(resultado === "victoria" ? "victoria" : "derrota");
		if (Game.Sonoro) Game.Sonoro.callar();   // queda la música del final
	};

	/** El tablero recortado mide lo mismo que el tapete (fitBoardMat, main.js). @param {number} px alto de la imagen; @param {number} alto de la pantalla */
	A.ajustar = function(px, alto) {
		var e = el(), t = (e && e.querySelector) ? e.querySelector(".am-tablero") : null;
		if (e && e.style) e.style.height = alto + "px";
		if (t && t.style) t.style.backgroundSize = "auto " + px + "px";
	};

	/** Aplica la opción «Fondos pintados»: también los de los menús (clase con-fondos del body, styles.css). */
	A.aplicar = function() {
		var si = A.activo(), e = el();
		clase(typeof document !== "undefined" ? document.body : null, "con-fondos", si);
		if (!si) quitar(e);
		else if (pedido) {
			var id = pedido;
			pedido = null;
			A.poner(id);
		}
	};
	A.setup = function() {
		A.aplicar();
		if (A.activo() && typeof Image === "function") new Image().src = "img/tablero.webp";   // el tablero, listo antes de la primera partida
	};

	return A;
})();
