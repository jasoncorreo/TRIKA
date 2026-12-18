"use strict";

/**
 * VICTORIAS ALTERNATIVAS (16-dic-2026): lo que se ve de VICTORIA_NEXOS y VICTORIA_TRIADA (el motor decide quién gana; aquí solo se anima).
 *
 *  - Nexos: aura del color del dueño en cada esquina con carta suya. Late suave con 1, más fuerte y rápido con 2 y con 3, fija y brillante con
 *    las 4 (victoria). Al perder la esquina se apaga con un destello. Con 3, aviso breve en la cinta del RIVAL (solo si es una persona).
 *    Desde el 17-dic-2026 (pedido del usuario: que se note que es un área especial y que se note más cuantos más Nexos se ganan): al conquistarla,
 *    un anillo que se abre; engarces dorados en las cuatro esquinas de la casilla (más largos con más Nexos); motas de luz que suben (más y más
 *    rápidas con más Nexos y con la tensión de la partida); y, con dos esquinas del mismo lado del tablero, un hilo de energía que fluye por ese
 *    borde entre ellas (con las 4, el tablero queda rodeado).
 *  - Tríada: tres símbolos (─ │ ╱, trazos en canvas) en la placa de cada jugador: apagados tenues, encendidos del color del jugador.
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
	var MOTAS = [0, 3, 5, 8, 10];   // motas de luz por esquina según los Nexos del dueño

	var nexos = {};         // casilla -> {dueno, en}: el aura que se ve
	var apagados = [];      // destellos de las esquinas perdidas: {casilla, dueno, en}
	var triada = {};        // "p"/"o" -> {horizontal, vertical, diagonal}
	var cambios = {};       // "p.horizontal" -> instante del último cambio (pulso del símbolo)
	var aviso = null;       // {avisado, en}
	var desenlace = null;       // {motivo, jugador, en}: victoria alternativa que se acaba de ver

	/** Registro para las pruebas: cuántas veces se ha dibujado cada cosa y lo último de cada una. */
	V.dibujos = {nexos: 0, triada: 0, aviso: 0};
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
		nexos = {}; apagados = []; cambios = {}; aviso = null; desenlace = null;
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
			else if (e.type === "triadaMarcador" && activa(rules, "VICTORIA_TRIADA")) marcadorCambia(e, fin);
		}
		if (victoria) {
			var espera = fin + 200;   // lo último que se ve: el aura o el marcador que completa la victoria
			FX.despues(espera, function() {
				desenlace = {motivo: victoria.motivo, jugador: victoria.jugador, en: V.reloj()};
				aviso = null;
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

	function marcadorCambia(e, delay) {
		Game.FX.despues(delay, function() {
			triada[clave(e.jugador)][e.direccion] = !!e.enciende;
			cambios[clave(e.jugador) + "." + e.direccion] = V.reloj();
			if (e.enciende) Game.Sound.play("TRIADA_ENCIENDE"); else Game.Sound.play("TRIADA_APAGA");
		});
	}

	/** Aura de Nexos: después de las cartas del tablero. */
	V.dibujarNexos = function(rules) {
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
			FX.cellPath(ctx, pos);
			ctx.fillStyle = "rgba(" + col + "," + (0.05 + 0.03 * n) * (0.6 + 0.8 * pulso) * entrada + ")";
			ctx.fill();
			ctx.lineWidth = Math.max(L * (0.014 + 0.005 * n), 2);
			ctx.strokeStyle = "rgba(" + col + "," + alfa + ")";
			ctx.shadowColor = "rgba(" + col + "," + alfa + ")";
			ctx.shadowBlur = L * (0.05 + 0.03 * n) * (0.7 + 0.5 * pulso);
			ctx.stroke();
			ctx.shadowBlur = 0;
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
				motas(ctx, p, c, m, ahora, ritmo);
			}
			for (i = 0; i < hecho.length; i++) if (hecho[i].casilla === p && !hecho[i].destello) hecho[i].motas = fijo ? 0 : MOTAS[m];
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

	/** Pseudoazar fijo (0 a 1) de una casilla y un índice: las motas no necesitan estado. */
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

	/** Anillo que se abre desde la casilla al conquistarla (t de 0 a 1). */
	function anillo(ctx, pos, col, t) {
		ctx.save();
		Game.FX.cellPath(ctx, pos, -0.35 * t);
		ctx.lineWidth = Math.max(Game.CARD_LENGTH * 0.02 * (1 - t), 1);
		ctx.strokeStyle = "rgba(" + col + "," + (1 - t) * 0.9 + ")";
		ctx.shadowColor = "rgba(255,230,170," + (1 - t) + ")";
		ctx.shadowBlur = Game.CARD_LENGTH * 0.08;
		ctx.stroke();
		ctx.restore();
	}

	/** Motas de luz que suben por la casilla: cuántas y a qué ritmo según los Nexos del dueño y la tensión de la partida. */
	function motas(ctx, pos, col, n, ahora, ritmo) {
		var L = Game.CARD_LENGTH, w = L * Game.FX.TILE, cx = Game.cellX(pos), cy = Game.cellY(pos), cuantas = MOTAS[n], periodo = (3400 - 450 * n) / ritmo;
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		for (var i = 0; i < cuantas; i++) {
			var f = ahora / periodo + azar(pos, i), fase = f - Math.floor(f), vuelta = Math.floor(f);
			var x = cx + (azar(pos + vuelta, i + 0.5) - 0.5) * w * 0.86, y = cy + w * 0.46 - fase * w * 0.92;
			var a = Math.sin(Math.PI * fase) * (0.35 + 0.1 * n), r = L * (0.007 + 0.003 * n) * (0.7 + 0.6 * azar(i, pos));
			ctx.fillStyle = "rgba(" + col + "," + a + ")";
			ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "rgba(255,240,210," + a + ")";
			ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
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
		var ctx = jaws.context, m = triada[clave(owner)], ahora = V.reloj(), col = rgb(owner), i, hecho = [];
		ctx.save();
		ctx.lineCap = "round";
		for (i = 0; i < 3; i++) {
			var c = g.cajas[i], on = !!m[c.dir], pul = 0, t = cambios[clave(owner) + "." + c.dir];
			if (t !== undefined && !reducido() && ahora - t < TRIADA_MS) pul = 1 - (ahora - t) / TRIADA_MS;
			if (desenlace && desenlace.jugador === owner && desenlace.motivo === "triada" && !reducido()) pul = Math.max(pul, 0.5 + 0.5 * Math.sin(ahora / 160));
			var esc = 1 + 0.25 * pul, mx = c.x + c.w / 2, my = c.y + c.h / 2, lado = c.w * 0.62 * esc;
			ctx.shadowBlur = 0;
			ctx.beginPath();   // ficha oscura detrás: el símbolo se lee sobre la placa teñida
			ctx.arc(mx, my, c.w / 2, 0, Math.PI * 2);
			ctx.fillStyle = on ? "rgba(" + col + ",0.3)" : "rgba(8,9,16,0.75)";
			ctx.fill();
			ctx.lineWidth = Math.max(1.5 * g.k, 1);
			ctx.strokeStyle = on ? "rgba(" + col + ",1)" : "rgba(205,195,175,0.3)";
			ctx.stroke();
			ctx.lineWidth = Math.max(4.5 * g.k, 2);
			if (on) {
				ctx.strokeStyle = "#fff3d6";
				ctx.shadowColor = "rgba(" + col + ",0.95)";
				ctx.shadowBlur = (6 + 8 * pul) * g.k;
			} else {
				ctx.strokeStyle = "rgba(205,195,175," + (pul > 0 ? 0.45 + 0.4 * pul : 0.45) + ")";
				ctx.shadowBlur = 0;
			}
			simbolo(ctx, c.dir, mx, my, lado, lado);
			hecho.push({dir: c.dir, on: on});
		}
		ctx.restore();
		V.dibujos.triada++;
		V.ultimo.triada = {owner: owner, marcadores: hecho, geometria: g};
	};

	/** Texto del aviso (exacto). */
	V.TEXTO_AVISO = "¡3 Nexos! Protege la cuarta esquina";

	/** ¿Se está viendo el aviso para `owner`? */
	V.avisoActivo = function(owner) { return !!aviso && aviso.avisado === owner && V.reloj() - aviso.en < AVISO_MS; };

	/**
	 * Aviso «¡3 Nexos! Protege la cuarta esquina» para el avisado (a = Game.Hud.area): una franja con el color del RIVAL (quien conquista) y el texto ajustado
	 * al ancho. Se dibuja al final, encima de las pilas; no recibe clics y se desvanece solo a los 4 s.
	 */
	V.dibujarAviso = function(a, owner, rules) {
		if (!activa(rules, "VICTORIA_NEXOS") || !aviso || aviso.avisado !== owner) return;
		var ahora = V.reloj(), t = ahora - aviso.en;
		if (t >= AVISO_MS) { aviso = null; return; }
		var ctx = jaws.context, k = a.k, alfa = Math.min(1, t / 200, (AVISO_MS - t) / 400), col = rgb(!owner);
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
		var corte = V.TEXTO_AVISO.indexOf("! ") + 1, lineas = Game.vertical ? [V.TEXTO_AVISO] : [V.TEXTO_AVISO.substring(0, corte), V.TEXTO_AVISO.substring(corte + 1)];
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
		V.ultimo.aviso = {avisado: owner, tam: menor, alfa: alfa, caja: caja};
	};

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
