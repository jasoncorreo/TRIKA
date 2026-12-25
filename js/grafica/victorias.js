"use strict";

/**
 * VICTORIAS ALTERNATIVAS (16-dic-2026): lo que se ve de VICTORIA_NEXOS y VICTORIA_TRIADA (el motor decide quién gana; aquí solo se anima).
 *
 *  - Nexos: aura del color del dueño en cada esquina con carta suya. Late suave con 1, más fuerte y rápido con 2 y con 3, fija y brillante con
 *    las 4 (victoria). Al perder la esquina se apaga con un destello. Con 3, aviso breve en la cinta del RIVAL (solo si es una persona).
 *    Desde el 17-dic-2026 (pedido del usuario: que se note que es un área especial y que se note más cuantos más Nexos se ganan): al conquistarla,
 *    un anillo que se abre; engarces dorados en las cuatro esquinas de la casilla (más largos con más Nexos); rayos de luz que giran detrás de la
 *    carta y la rozan, con un brillo que la cruza cada pocos segundos (23-dic-2026, en lugar de las motas: más largos y vivos con más Nexos); y, con dos esquinas del mismo lado del tablero, un hilo de energía que fluye por ese
 *    borde entre ellas (con las 4, el tablero queda rodeado).
 *  - Tríada: tres símbolos (─ │ ╱, trazos en canvas) en la placa de cada jugador: apagados tenues, encendidos del color del jugador. Con dos
 *    encendidos (a un paso de ganar; 23-dic-2026) los dos brillan en dorado con rayos, el que falta parpadea en oro y un aviso dice cuál es.
 *  - Victoria: sonido propio y pausa corta antes de la pantalla final (que dice el motivo: Game.Victorias.textoFinal).
 *
 * Lo que se muestra NO es el estado del motor (que ya está en el final de la jugada) sino una copia que se actualiza cuando le toca: cada cambio
 * espera a que se vea su captura o su línea (FX.despues, el reloj de las animaciones). FX.clear llama a `limpiar` (partida nueva, salir al título).
 * Con REDUCED_FX: auras fijas, sin latido ni destello. Con la regla apagada no se dibuja nada suyo.
 */
Game.Victorias = (function() {
	var V = {};
	var DIRS = ["horizontal", "vertical", "diagonal"];
	var AVISO_MS = 4000;    // el aviso de «3 Nexos» dura 4 s (con fundido)
	var DESTELLO_MS = 520;  // destello al perder una esquina
	var ENTRADA_MS = 380;   // fundido de entrada del aura
	var TRIADA_MS = 420;    // pulso de un marcador al cambiar
	var ANILLO_MS = 700;    // anillo que se abre al conquistar una esquina
	var RAYOS = [0, 1.15, 1.25, 1.35, 1.45];   // diámetro de la corona de rayos (en largos de carta) según los Nexos del dueño; se recorta a la casilla
	var DESTELLO_CADA = [0, 5200, 4200, 3000, 2000];   // cada cuánto cruza el brillo la carta (ms)
	var ORO = "255,206,92";

	var nexos = {};         // casilla -> {dueno, en}: el aura que se ve
	var apagados = [];      // destellos de las esquinas perdidas: {casilla, dueno, en}
	var triada = {};        // "p"/"o" -> {horizontal, vertical, diagonal}
	var cambios = {};       // "p.horizontal" -> instante del último cambio (pulso del símbolo)
	var aviso = null;       // {avisado, en}
	var avisoC = null;      // {en}: los Nexos se acaban de cerrar (NEXOS_VIDA_CIERRE)
	var avisoT = null;      // «Tríada a un paso»: {dueno, falta, en}
	var coronas = {};       // color -> lienzo con la corona de rayos (se dibuja una vez y luego solo se gira)
	var desenlace = null;       // {motivo, jugador, en}: victoria alternativa que se acaba de ver

	/** Registro para las pruebas: cuántas veces se ha dibujado cada cosa y lo último de cada una. */
	V.dibujos = {rayos: 0, nexos: 0, triada: 0, aviso: 0};
	V.ultimo = {nexos: null, triada: null, aviso: null};

	/** Reloj de los pulsos y fundidos (ms); las pruebas lo sustituyen para medir en dos instantes. */
	V.reloj = function() { return Date.now(); };
	/** Lo que se está mostrando (para las pruebas): {nexos, triada, aviso, final}. */
	V.estado = function() { return {nexos: nexos, triada: triada, aviso: aviso, final: desenlace}; };

	function reducido() { return !!(Game.settings && Game.settings.REDUCED_FX); }
	function clave(owner) { return owner === Game.PLAYER ? "p" : "o"; }
	function rgb(owner) { return owner === Game.PLAYER ? "79,141,255" : "224,72,74"; }
	function activa(rules, k) { return !!rules && Engine.rule(rules, k); }

	function triadaVacia() { return {horizontal: false, vertical: false, diagonal: false}; }
	function reiniciar() {
		nexos = {}; apagados = []; cambios = {}; aviso = null; avisoT = null; avisoC = null; desenlace = null;
		triada = {p: triadaVacia(), o: triadaVacia()};
	}
	reiniciar();

	/** Borra todo lo mostrado (partida nueva, salir al título). */
	V.limpiar = function() { reiniciar(); };

	/** Pone lo mostrado igual que el estado del motor, sin animar (inicio de partida, repetición en red, lecciones con cartas ya puestas). */
	V.sincronizar = function(state) {
		reiniciar();
		if (!state) return;
		var cells = Engine.nexusCells(state.rules), i, d, ahora = V.reloj() - ENTRADA_MS;
		if (state.nexos)
			for (i = 0; i < cells.length; i++)
				if (state.nexos[i] !== undefined) nexos[cells[i]] = {dueno: state.nexos[i], en: ahora};
		["player", "opponent"].forEach(function(k, j) {
			for (d = 0; d < DIRS.length; d++) triada[j ? "o" : "p"][DIRS[d]] = !!(state[k] && state[k].triada && state[k].triada[DIRS[d]]);
		});
	};

	/** ¿Es una persona quien juega con ese lado? (el aviso solo se enseña a personas: nunca a la CPU, y en red solo en su pantalla). */
	V.esPersona = function(owner) {
		if (Game.modo === "red") return owner === Game.duenoLocal();
		return owner === Game.PLAYER || !Game.settings.OPPONENT_AI;
	};

	function cuenta(owner) {
		var n = 0, k;
		for (k in nexos) if (nexos[k].dueno === owner) n++;
		return n;
	}

	/**
	 * Recibe los eventos de una acción del motor (ya aplicada) y programa lo que se ve. Se llama justo después de FX.onEvents.
	 * @param {Object[]} events
	 * @param {Object} state
	 */
	V.alEventos = function(events, state) {
		var rules = state.rules, FX = Game.FX, i, e, capturas = 0, lineas = false, victoria = null;
		for (i = 0; i < events.length; i++) {
			e = events[i];
			if (e.type === "capture") capturas++;
			else if (e.type === "lines" || e.type === "fullBoard") lineas = true;
			else if (e.type === "victoria") victoria = e;
		}
		var giro = capturas > 0 ? FX.TIEMPOS.giro : 0, brillo = lineas ? FX.TIEMPOS.brillo : 0, fin = giro + brillo;
		var total = Engine.nexusCells(rules).length;
		for (i = 0; i < events.length; i++) {
			e = events[i];
			if (e.type === "nexo" && activa(rules, "VICTORIA_NEXOS")) nexoCambia(e, e.gana ? giro + 1 : giro + brillo, total);
			else if (e.type === "nexosCerrados") FX.despues(fin + 2, cerrarNexos);
			else if (e.type === "triadaMarcador" && activa(rules, "VICTORIA_TRIADA")) marcadorCambia(e, fin);
		}
		if (victoria) {
			var espera = fin + 200;   // lo último que se ve: el aura o el marcador que completa la victoria
			FX.despues(espera, function() {
				desenlace = {motivo: victoria.motivo, jugador: victoria.jugador, en: V.reloj()};
				aviso = avisoT = avisoC = null;
				if (victoria.motivo === "nexos") Game.Sound.play("VICTORIA_NEXOS"); else Game.Sound.play("VICTORIA_TRIADA");
			});
			FX.ocupar(espera + 1300);   // un instante para ver la conquista antes de la pantalla final
		}
	};

	function nexoCambia(e, delay, total) {
		Game.FX.despues(delay, function() {
			var ahora = V.reloj();
			if (e.gana) {
				nexos[e.casilla] = {dueno: e.jugador, en: ahora};
				if (e.nexos === total - 1 && V.esPersona(!e.jugador))
					aviso = {avisado: !e.jugador, en: ahora};   // dirigido al rival de quien los tiene
			} else {
				if (nexos[e.casilla] && nexos[e.casilla].dueno === e.jugador) delete nexos[e.casilla];
				if (!reducido()) apagados.push({casilla: e.casilla, dueno: e.jugador, en: ahora});
				if (aviso && cuenta(!aviso.avisado) < total - 1) aviso = null;   // ya no tiene 3
			}
		});
	}

	/** Alguien bajó a NEXOS_VIDA_CIERRE: se apaga la luz de todas las esquinas y se avisa a las personas. */
	function cerrarNexos() {
		var ahora = V.reloj(), k;
		if (!reducido()) for (k in nexos) apagados.push({casilla: parseInt(k, 10), dueno: nexos[k].dueno, en: ahora});
		nexos = {}; aviso = null;
		avisoC = {en: ahora};
	}

	function marcadorCambia(e, delay) {
		Game.FX.despues(delay, function() {
			triada[clave(e.jugador)][e.direccion] = !!e.enciende;
			cambios[clave(e.jugador) + "." + e.direccion] = V.reloj();
			var m = triada[clave(e.jugador)], falta = DIRS.filter(function(d) { return !m[d]; });
			if (falta.length === 1) { if (e.enciende && V.esPersona(e.jugador)) avisoT = {dueno: e.jugador, falta: falta[0], en: V.reloj()}; }
			else if (avisoT && avisoT.dueno === e.jugador) avisoT = null;
			if (e.enciende) Game.Sound.play("TRIADA_ENCIENDE"); else Game.Sound.play("TRIADA_APAGA");
		});
	}

	/** Aura de Nexos: después de las cartas del tablero. */
	V.dibujarNexos = function(rules, tablero) {
		var FX = Game.FX, ctx = jaws.context, L = Game.CARD_LENGTH, ahora = V.reloj(), fijo = reducido(), k, i;
		if (!activa(rules, "VICTORIA_NEXOS")) return;
		var cuentas = {}, hecho = [];
		cuentas[Game.PLAYER] = cuenta(Game.PLAYER);
		cuentas[Game.OPPONENT] = cuenta(Game.OPPONENT);
		ctx.save();
		for (k in nexos) {
			var n = Math.min(cuentas[nexos[k].dueno], 4), pos = parseInt(k, 10), col = rgb(nexos[k].dueno);
			var periodo = [0, 3200, 1900, 1000, 1][n], pulso = (fijo || n >= 4) ? 0.5 : 0.5 + 0.5 * Math.sin(ahora * Math.PI * 2 / periodo);
			var entrada = fijo ? 1 : Math.min(1, (ahora - nexos[k].en) / ENTRADA_MS);
			var base = [0, 0.45, 0.6, 0.78, 1][n], alfa = Math.min(1, (base + (n >= 4 ? 0 : 0.18 * (n === 1 ? 0.7 : 1)) * pulso)) * entrada;
			ctx.save();
			recortar(ctx, pos);
			ctx.fillStyle = "rgba(" + col + "," + (0.05 + 0.03 * n) * (0.6 + 0.8 * pulso) * entrada + ")";
			ctx.fill();
			ctx.lineWidth = Math.max(L * (0.028 + 0.01 * n), 4);   // la mitad de fuera se recorta
			ctx.strokeStyle = "rgba(" + col + "," + alfa + ")";
			ctx.shadowColor = "rgba(" + col + "," + alfa + ")";
			ctx.shadowBlur = L * (0.05 + 0.03 * n) * (0.7 + 0.5 * pulso);
			ctx.stroke();
			ctx.restore();
			hecho.push({casilla: pos, dueno: nexos[k].dueno, nexos: n, alfa: alfa, periodo: periodo});
		}
		for (i = apagados.length - 1; i >= 0; i--) {   // esquina perdida: destello que se apaga
			var a = apagados[i], t = (ahora - a.en) / DESTELLO_MS;
			if (t >= 1) { apagados.splice(i, 1); continue; }
			FX.cellPath(ctx, a.casilla);
			ctx.fillStyle = "rgba(255,240,220," + 0.35 * (1 - t) + ")";
			ctx.fill();
			ctx.lineWidth = Math.max(L * 0.03, 3);
			ctx.strokeStyle = "rgba(255,250,240," + (1 - t) + ")";
			ctx.shadowColor = "rgba(" + rgb(a.dueno) + "," + (1 - t) + ")";
			ctx.shadowBlur = L * 0.12 * (1 - t);
			ctx.stroke();
			ctx.shadowBlur = 0;
			hecho.push({casilla: a.casilla, dueno: a.dueno, destello: 1 - t});
		}
		var enlaces, ritmo = Game.Tension ? Game.Tension.ritmoElementos() : 1;
		for (k in nexos) {   // lo que marca la casilla como especial, encima del aura
			var m = Math.min(cuentas[nexos[k].dueno], 4), p = parseInt(k, 10), c = rgb(nexos[k].dueno), en = (ahora - nexos[k].en) / ANILLO_MS;
			engarces(ctx, p, c, m, Math.min(1, fijo ? 1 : Math.max(0, en)));
			if (!fijo) {
				if (en >= 0 && en < 1) anillo(ctx, p, c, en);
			}
			luzEncima(ctx, p, c, m, ahora, fijo, nexos[k].en);
			if (tablero && tablero[p] && tablero[p].numerosEncima) tablero[p].numerosEncima();   // la luz no vela los números
			for (i = 0; i < hecho.length; i++) if (hecho[i].casilla === p && !hecho[i].destello) hecho[i].rayos = RAYOS[m];
		}
		enlaces = hilos(ctx, rules, ahora, fijo, ritmo);
		ctx.restore();
		V.ultimo.enlaces = enlaces;
		// con 3 Nexos, la esquina libre del rival se marca con un anillo dorado discontinuo (a quien debe protegerla)
		if (aviso && !desenlace) {
			var cells = Engine.nexusCells(rules), libre = -1, conquista = !aviso.avisado;
			for (i = 0; i < cells.length; i++) if (!nexos[cells[i]] || nexos[cells[i]].dueno !== conquista) libre = cells[i];
			if (libre >= 0) {
				ctx.save();
				FX.cellPath(ctx, libre, 0.04);
				ctx.setLineDash([L * 0.07, L * 0.05]);
				ctx.lineWidth = Math.max(L * 0.016, 2);
				ctx.strokeStyle = "rgba(255,214,110," + (fijo ? 0.8 : 0.55 + 0.35 * Math.sin(ahora / 260)) + ")";
				ctx.stroke();
				ctx.restore();
			}
		}
		if (hecho.length) { V.dibujos.nexos++; V.ultimo.nexos = hecho; }
	};

	/** Pseudoazar fijo (0 a 1) de una casilla y un índice: los rayos no necesitan estado. */
	function azar(a, b) { var x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); }

	/** Engarces: cuatro escuadras en las esquinas de la casilla, oro con el halo del dueño; más largas y gruesas con más Nexos. */
	function engarces(ctx, pos, col, n, alfa) {
		var L = Game.CARD_LENGTH, w = L * Game.FX.TILE, x = Game.cellX(pos) - w / 2, y = Game.cellY(pos) - w / 2, d = L * (0.07 + 0.035 * n), g = L * 0.025;
		var esquinas = [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + w, 1, -1], [x + w, y + w, -1, -1]];
		ctx.save();
		ctx.lineWidth = Math.max(L * (0.008 + 0.004 * n), 1.5);
		ctx.lineCap = "round";
		ctx.strokeStyle = "rgba(255,214,120," + (0.5 + 0.12 * n) * alfa + ")";
		ctx.shadowColor = "rgba(" + col + "," + alfa + ")";
		ctx.shadowBlur = L * (0.02 + 0.015 * n);
		ctx.beginPath();
		for (var i = 0; i < 4; i++) {
			var e = esquinas[i];
			ctx.moveTo(e[0] + e[2] * g, e[1] + e[3] * (g + d));
			ctx.lineTo(e[0] + e[2] * g, e[1] + e[3] * g);
			ctx.lineTo(e[0] + e[2] * (g + d), e[1] + e[3] * g);
		}
		ctx.stroke();
		ctx.restore();
	}

	/** Anillo que se abre dentro de la casilla, del centro al borde, al conquistarla (t de 0 a 1). */
	function anillo(ctx, pos, col, t) {
		ctx.save();
		recortar(ctx, pos);
		Game.FX.cellPath(ctx, pos, 0.4 * (1 - t));
		ctx.lineWidth = Math.max(Game.CARD_LENGTH * 0.02 * (1 - t), 1);
		ctx.strokeStyle = "rgba(" + col + "," + (1 - t) * 0.9 + ")";
		ctx.shadowColor = "rgba(255,230,170," + (1 - t) + ")";
		ctx.shadowBlur = Game.CARD_LENGTH * 0.08;
		ctx.stroke();
		ctx.restore();
	}

	/** Corona de rayos de un color, dibujada una sola vez: haces de largo y ancho desiguales que salen del centro y se apagan. */
	function corona(col) {
		if (coronas[col]) return coronas[col];
		var T = 384, R = T / 2, c = document.createElement("canvas"), g, i, HACES = 18;
		c.width = c.height = T;
		g = c.getContext("2d");
		g.translate(R, R);
		g.globalCompositeOperation = "lighter";
		for (i = 0; i < HACES; i++) {
			var ang = (i + 0.7 * azar(i, 3)) * Math.PI * 2 / HACES, largo = R * (0.62 + 0.38 * azar(i, 7)), medio = 0.035 + 0.075 * azar(i, 11);
			for (var capa = 0; capa < 2; capa++) {   // haz ancho del color del dueño y, dentro, uno fino casi blanco
				var gr = g.createRadialGradient(0, 0, 0, 0, 0, largo), tono = capa ? "255,244,214" : col, a = capa ? 0.55 : 0.75, m = capa ? medio * 0.4 : medio;
				gr.addColorStop(0, "rgba(" + tono + "," + a + ")");
				gr.addColorStop(0.5, "rgba(" + tono + "," + a * 0.6 + ")");
				gr.addColorStop(1, "rgba(" + tono + ",0)");
				g.fillStyle = gr;
				g.beginPath();
				g.moveTo(0, 0);
				g.lineTo(Math.cos(ang - m) * largo, Math.sin(ang - m) * largo);
				g.lineTo(Math.cos(ang + m) * largo, Math.sin(ang + m) * largo);
				g.closePath();
				g.fill();
			}
		}
		return (coronas[col] = c);
	}

	/** La misma corona sin el centro: la luz que va ENCIMA de la carta se concentra en los bordes y deja ver la ilustración. */
	function coronaBorde(col) {
		var id = col + "/borde";
		if (coronas[id]) return coronas[id];
		var base = corona(col), T = base.width, R = T / 2, c = document.createElement("canvas"), g, gr;
		c.width = c.height = T;
		g = c.getContext("2d");
		g.drawImage(base, 0, 0);
		gr = g.createRadialGradient(R, R, 0, R, R, R);
		gr.addColorStop(0, "rgba(0,0,0,0)");
		gr.addColorStop(0.3, "rgba(0,0,0,0.12)");
		gr.addColorStop(0.62, "rgba(0,0,0,1)");
		g.globalCompositeOperation = "destination-in";
		g.fillStyle = gr;
		g.fillRect(0, 0, T, T);
		return (coronas[id] = c);
	}

	/** Lo que se dibuje después queda dentro de la casilla (pedido del usuario, 23-dic-2026: el brillo no se sale de la celda). Entre save y restore. */
	function recortar(ctx, pos) {
		Game.FX.cellPath(ctx, pos);
		ctx.clip();
	}

	/** Dos coronas que giran en sentidos opuestos centradas en (x, y). `giro` en radianes; `borde`: sin el centro. */
	function dibujarCorona(ctx, col, x, y, diametro, giro, alfa, borde) {
		var c = borde ? coronaBorde(col) : corona(col), j, d;
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		ctx.translate(x, y);
		for (j = 0; j < 2; j++) {
			d = diametro * (j ? 0.82 : 1);
			ctx.save();
			ctx.rotate(j ? -giro * 0.7 + 0.4 : giro);
			ctx.globalAlpha = alfa * (j ? 0.7 : 1);
			ctx.drawImage(c, -d / 2, -d / 2, d, d);
			ctx.restore();
		}
		ctx.restore();
	}

	/** Lo más vivo recién conquistada la esquina: 1 al principio y 0 pasado 1 s. */
	function estallido(en, ahora) { return Math.max(0, 1 - Math.max(0, ahora - en) / 1000); }

	/** Rayos de los Nexos, DETRÁS de las cartas del tablero (main.js los dibuja antes que ellas). Con REDUCED_FX, quietos. */
	V.dibujarRayos = function(rules) {
		if (!activa(rules, "VICTORIA_NEXOS")) return;
		var ctx = jaws.context, L = Game.CARD_LENGTH, ahora = V.reloj(), fijo = reducido(), k;
		for (k in nexos) {
			var n = Math.min(cuenta(nexos[k].dueno), 4), pos = parseInt(k, 10), e = fijo ? 0 : estallido(nexos[k].en, ahora), entra = fijo ? 1 : Math.min(1, Math.max(0, ahora - nexos[k].en) / ENTRADA_MS);
			var pulso = fijo ? 0.5 : 0.5 + 0.5 * Math.sin(ahora / (900 - 130 * n));
			ctx.save();
			recortar(ctx, pos);
			dibujarCorona(ctx, rgb(nexos[k].dueno), Game.cellX(pos), Game.cellY(pos), L * RAYOS[n] * (1 + 0.06 * pulso + 0.35 * e), fijo ? 0 : giroDe(ahora, n), Math.min(1, 0.48 + 0.08 * n + 0.08 * pulso + 0.3 * e) * entra);
			ctx.restore();
			V.dibujos.rayos++;
		}
	};
	/** Giro de la corona: despacio, algo más vivo con más Nexos. */
	function giroDe(ahora, n) { return (ahora % 3600000) * (0.00012 + 0.00005 * n); }

	/** La luz que toca la carta (recortada a su casilla): los mismos rayos, solo hacia los bordes para no tapar la ilustración, y un brillo que la cruza. */
	function luzEncima(ctx, pos, col, n, ahora, fijo, en) {
		var L = Game.CARD_LENGTH, w = L * Game.FX.TILE, x = Game.cellX(pos), y = Game.cellY(pos), cada = DESTELLO_CADA[n], t = ((ahora + azar(pos, 2) * cada) % cada) / 750, e = fijo ? 0 : estallido(en, ahora);
		ctx.save();
		recortar(ctx, pos);
		dibujarCorona(ctx, col, x, y, L * (RAYOS[n] + 0.25), fijo ? 0 : giroDe(ahora, n), Math.min(1, 0.24 + 0.06 * n + 0.4 * e), true);
		if (!fijo && t < 1) {
			var c = -w + 2 * w * t, g = ctx.createLinearGradient(x + c - w * 0.22, y - w * 0.1, x + c + w * 0.22, y + w * 0.1), a = (0.24 + 0.05 * n) * Math.sin(Math.PI * t);
			g.addColorStop(0, "rgba(255,244,214,0)");
			g.addColorStop(0.5, "rgba(255,244,214," + a + ")");
			g.addColorStop(1, "rgba(255,244,214,0)");
			ctx.globalCompositeOperation = "lighter";
			ctx.fillStyle = g;
			ctx.fillRect(x - w / 2, y - w / 2, w, w);
		}
		ctx.restore();
	}

	/**
	 * Hilos de energía por el borde del tablero entre dos esquinas Nexo del mismo dueño que comparten fila o columna (solo con las 4 esquinas
	 * de siempre). Fluyen hacia delante; fijos con REDUCED_FX. Devuelve cuántos se dibujaron.
	 */
	function hilos(ctx, rules, ahora, fijo, ritmo) {
		var cells = Engine.nexusCells(rules), n = Engine.rule(rules, "BOARD_SIZE") || 4, L = Game.CARD_LENGTH, w = L * Game.FX.TILE, hechos = 0, i, j;
		if (cells.length !== 4 || cells.join() !== [0, n - 1, n * (n - 1), n * n - 1].join()) return 0;
		var mx = 0, my = 0;
		for (i = 0; i < 4; i++) { mx += Game.cellX(cells[i]) / 4; my += Game.cellY(cells[i]) / 4; }
		ctx.save();
		ctx.lineCap = "round";
		for (i = 0; i < 4; i++) for (j = i + 1; j < 4; j++) {
			var a = nexos[cells[i]], b = nexos[cells[j]];
			if (!a || !b || a.dueno !== b.dueno) continue;
			var ax = Game.cellX(cells[i]), ay = Game.cellY(cells[i]), bx = Game.cellX(cells[j]), by = Game.cellY(cells[j]), fuera = w / 2 + L * 0.035;
			var fila = Math.abs(ay - by) < 1, columna = Math.abs(ax - bx) < 1;
			if (!fila && !columna) continue;   // esquinas opuestas: no comparten borde
			var dx = columna ? (ax < mx ? -fuera : fuera) : 0, dy = fila ? (ay < my ? -fuera : fuera) : 0;
			var desde = Math.max(a.en, b.en), entrada = fijo ? 1 : Math.min(1, Math.max(0, (ahora - desde) / 600)), col = rgb(a.dueno);
			ctx.beginPath();
			ctx.moveTo(ax + dx, ay + dy);
			ctx.lineTo(bx + dx, by + dy);
			ctx.lineWidth = Math.max(L * 0.012, 2);
			ctx.strokeStyle = "rgba(" + col + "," + 0.55 * entrada + ")";
			ctx.shadowColor = "rgba(" + col + "," + entrada + ")";
			ctx.shadowBlur = L * 0.06;
			ctx.setLineDash([]);
			ctx.stroke();
			if (!fijo) {   // pulsos de luz que recorren el hilo
				ctx.setLineDash([L * 0.1, L * 0.22]);
				ctx.lineDashOffset = -ahora * L * 0.00022 * ritmo;
				ctx.strokeStyle = "rgba(255,240,210," + 0.75 * entrada + ")";
				ctx.lineWidth = Math.max(L * 0.008, 1.5);
				ctx.stroke();
			}
			hechos++;
		}
		ctx.restore();
		return hechos;
	}

	/** Un símbolo de la Tríada centrado en (cx, cy) de caja w x h: ─ │ ╱ dibujados con trazos. */
	function simbolo(ctx, dir, cx, cy, w, h) {
		ctx.beginPath();
		if (dir === "horizontal") { ctx.moveTo(cx - w / 2, cy); ctx.lineTo(cx + w / 2, cy); }
		else if (dir === "vertical") { ctx.moveTo(cx, cy - h / 2); ctx.lineTo(cx, cy + h / 2); }
		else { ctx.moveTo(cx - w / 2, cy + h / 2); ctx.lineTo(cx + w / 2, cy - h / 2); }
		ctx.stroke();
	}

	/**
	 * Geometría de los tres símbolos de un jugador (px de pantalla): en la franja propia del borde inferior de su placa (a.triadaY, alto a.triadaH = 38k),
	 * centrados bajo los orbes y sus rótulos. Cada uno es una ficha redonda de 30k con su trazo dentro y 18k entre ellas: 126k de ancho en total, dentro de la placa (208k) en horizontal y
	 * en vertical, porque a.k ya incluye el tamaño de pantalla (Game.Hud.area). Sin franja (regla apagada) devuelve null.
	 */
	V.geometria = function(a) {
		if (a.triadaY === null || a.triadaY === undefined) return null;
		var k = a.k, w = 30 * k, h = 30 * k, sep = 18 * k,
			total = 3 * w + 2 * sep, x0 = a.cx - total / 2, cy = a.triadaY + a.triadaH * 0.5, caja = [];
		for (var i = 0; i < 3; i++) caja.push({dir: DIRS[i], x: x0 + i * (w + sep), y: cy - h / 2, w: w, h: h});
		return {k: k, cajas: caja, x: x0, y: cy - h / 2, w: total, h: h};
	};

	/** Los tres marcadores de Tríada de `owner` junto a su placa (a = Game.Hud.area): apagados tenues, encendidos del color del jugador. */
	V.dibujarTriada = function(a, owner, rules) {
		if (!activa(rules, "VICTORIA_TRIADA")) return;
		var g = V.geometria(a);
		if (!g) return;
		var ctx = jaws.context, m = triada[clave(owner)], ahora = V.reloj(), col = rgb(owner), i, hecho = [], fijo = reducido();
		var cuantos = DIRS.filter(function(d) { return m[d]; }).length, oro = cuantos >= 2, late = fijo ? 0.7 : 0.5 + 0.5 * Math.sin(ahora / 260);
		if (oro) col = ORO;   // a un paso de la Tríada Perfecta: dorado
		ctx.save();
		ctx.lineCap = "round";
		for (i = 0; i < 3; i++) {
			var c = g.cajas[i], on = !!m[c.dir], pul = 0, t = cambios[clave(owner) + "." + c.dir];
			if (t !== undefined && !reducido() && ahora - t < TRIADA_MS) pul = 1 - (ahora - t) / TRIADA_MS;
			if (desenlace && desenlace.jugador === owner && desenlace.motivo === "triada" && !reducido()) pul = Math.max(pul, 0.5 + 0.5 * Math.sin(ahora / 160));
			if (oro && on) dibujarCorona(ctx, ORO, c.x + c.w / 2, c.y + c.h / 2, c.w * (2.1 + 0.25 * late), fijo ? 0 : ahora * 0.0006, 0.7 + 0.3 * late);
			var esc = 1 + (oro ? 0.12 : 0) + (oro ? 0.13 : 0.25) * pul, mx = c.x + c.w / 2, my = c.y + c.h / 2, lado = c.w * 0.62 * esc;
			ctx.shadowBlur = 0;
			ctx.beginPath();   // ficha oscura detrás: el símbolo se lee sobre la placa teñida
			ctx.arc(mx, my, c.w / 2, 0, Math.PI * 2);
			ctx.fillStyle = on ? "rgba(" + (oro ? "120,78,8,0.85" : col + ",0.3") + ")" : "rgba(8,9,16,0.75)";
			ctx.fill();
			ctx.lineWidth = Math.max(1.5 * g.k, 1);
			ctx.strokeStyle = on ? "rgba(" + col + ",1)" : (oro ? "rgba(" + ORO + "," + (0.35 + 0.6 * late) + ")" : "rgba(205,195,175,0.3)");
			ctx.stroke();
			ctx.lineWidth = Math.max(4.5 * g.k, 2);
			if (on) {
				ctx.strokeStyle = "#fff3d6";
				ctx.shadowColor = "rgba(" + col + ",0.95)";
				ctx.shadowBlur = (6 + 8 * pul + (oro ? 5 + 6 * late : 0)) * g.k;
			} else {
				ctx.strokeStyle = oro ? "rgba(" + ORO + "," + (0.3 + 0.55 * late) + ")" : "rgba(205,195,175," + (pul > 0 ? 0.45 + 0.4 * pul : 0.45) + ")";
				ctx.shadowBlur = 0;
			}
			simbolo(ctx, c.dir, mx, my, lado, lado);
			hecho.push({dir: c.dir, on: on, oro: oro && on});
		}
		ctx.restore();
		V.dibujos.triada++;
		V.ultimo.triada = {owner: owner, marcadores: hecho, geometria: g};
	};

	/** Texto del aviso (exacto). */
	V.TEXTO_AVISO = "¡3 Nexos! Protege la cuarta esquina";
	V.TEXTO_CERRADOS = "¡Nexos apagados! Ya nadie gana por ellos";

	/** Texto del aviso de Tríada a un paso, según la dirección que falta. */
	V.textoAvisoTriada = function(falta) { return "¡Tríada a un paso! Te falta una línea " + falta; };
	/** ¿Se está viendo el aviso de Tríada para `owner`? */
	V.avisoTriadaActivo = function(owner) { return !!avisoT && avisoT.dueno === owner && V.reloj() - avisoT.en < AVISO_MS; };

	/** ¿Se está viendo el aviso para `owner`? */
	V.avisoActivo = function(owner) { return !!aviso && aviso.avisado === owner && V.reloj() - aviso.en < AVISO_MS; };

	/**
	 * Aviso «¡3 Nexos! Protege la cuarta esquina» para el avisado (a = Game.Hud.area): una franja con el color del RIVAL (quien conquista) y el texto ajustado
	 * al ancho. Se dibuja al final, encima de las pilas; no recibe clics y se desvanece solo a los 4 s.
	 */
	V.dibujarAviso = function(a, owner, rules) {
		var ahora = V.reloj();
		if (aviso && ahora - aviso.en >= AVISO_MS) aviso = null;
		if (avisoT && ahora - avisoT.en >= AVISO_MS) avisoT = null;
		if (avisoC && ahora - avisoC.en >= AVISO_MS) avisoC = null;
		if (activa(rules, "VICTORIA_NEXOS") && aviso && aviso.avisado === owner) pintarAviso(a, owner, V.TEXTO_AVISO, rgb(!owner), ahora, ahora - aviso.en);   // el de peligro va primero
		else if (activa(rules, "VICTORIA_TRIADA") && avisoT && avisoT.dueno === owner) pintarAviso(a, owner, V.textoAvisoTriada(avisoT.falta), ORO, ahora, ahora - avisoT.en);
		else if (avisoC && V.esPersona(owner)) pintarAviso(a, owner, V.TEXTO_CERRADOS, ORO, ahora, ahora - avisoC.en);
	};

	function pintarAviso(a, owner, texto, col, ahora, t) {
		var ctx = jaws.context, k = a.k, alfa = Math.min(1, t / 200, (AVISO_MS - t) / 400);
		var pulso = reducido() ? 1 : 0.8 + 0.2 * Math.sin(ahora / 180);
		// horizontal: dos líneas sobre la cinta del nombre y el hueco de su borde exterior. Vertical: una línea de todo el ancho útil entre la mano y la fila del HUD
		var caja = Game.vertical ? {x: a.x0, w: a.ancho, h: Math.max(a.cintaH * 1.7, Game.CARD_LENGTH * 0.3), y: 0} : {x: a.x, w: a.w, h: a.cintaH + 34 * k, y: a.local ? a.cintaY : a.cintaY - 34 * k};
		if (Game.vertical) caja.y = a.local ? a.y - caja.h * 0.8 : a.y + a.h - caja.h * 0.2;
		ctx.save();
		ctx.globalAlpha = alfa;
		ctx.beginPath();
		if (ctx.roundRect) ctx.roundRect(caja.x + 0.5, caja.y + 0.5, caja.w - 1, caja.h - 1, 6 * k); else ctx.rect(caja.x + 0.5, caja.y + 0.5, caja.w - 1, caja.h - 1);
		ctx.fillStyle = "rgba(20,10,12,0.96)";
		ctx.fill();
		ctx.lineWidth = Math.max(2 * k, 1.5);
		ctx.strokeStyle = "rgba(" + col + "," + pulso + ")";
		ctx.shadowColor = "rgba(" + col + ",0.9)";
		ctx.shadowBlur = 10 * k;
		ctx.stroke();
		ctx.shadowBlur = 0;
		var corte = texto.indexOf("! ") + 1, lineas = Game.vertical ? [texto] : [texto.substring(0, corte), texto.substring(corte + 1)];
		var libre = caja.w - 14 * k, menor = Infinity;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillStyle = "#ffe7a8";
		for (var i = 0; i < lineas.length; i++) {
			var tam = Game.vertical ? Math.min(Game.CARD_LENGTH * 0.16, caja.h * 0.55) : (i === 0 ? 22 : 17) * k;
			ctx.font = "bold " + tam + "px " + Game.Hud.FUENTE;
			var ancho = ctx.measureText(lineas[i]).width;
			if (ancho > libre) { tam *= libre / ancho; ctx.font = "bold " + tam + "px " + Game.Hud.FUENTE; }
			menor = Math.min(menor, tam);
			ctx.fillText(lineas[i], caja.x + caja.w / 2, caja.y + caja.h * (lineas.length === 1 ? 0.52 : (i === 0 ? 0.31 : 0.7)));
		}
		ctx.restore();
		V.dibujos.aviso++;
		V.ultimo.aviso = {avisado: owner, texto: texto, tam: menor, alfa: alfa, caja: caja};
	}

	/**
	 * Texto de la pantalla final de una victoria alternativa: {titulo, detalle} o null si el motivo no lo es. El motivo es el de quien GANA:
	 * `ganador` = Game.PLAYER / Game.OPPONENT.
	 */
	V.textoFinal = function(motivo, ganador) {
		var quien = ganador === Game.PLAYER ? "El azul" : "El rojo", perd = ganador === Game.PLAYER ? "el rojo" : "el azul";
		if (motivo === "nexos")
			return {titulo: "¡CONQUISTA DE NEXOS!", detalle: quien + " ocupa las cuatro esquinas del tablero y gana; " + perd + " pierde"};
		if (motivo === "triada")
			return {titulo: "¡TRÍADA PERFECTA!", detalle: quien + " tiene encendidos los tres marcadores (─ │ ╱) y gana; " + perd + " pierde"};
		return null;
	};

	return V;
})();
