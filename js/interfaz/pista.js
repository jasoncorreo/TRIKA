"use strict";

/**
 * PISTA (21-dic-2026): contra la CPU, solo en los niveles con ayudas (hasta Aprendiz; Game.nivelConAyudas), un botón «Pista» enseña la jugada que recomienda la IA de la asistencia (F1)
 * SIN jugarla: la carta de la mano y su casilla brillan, una flecha las une y una frase sencilla dice qué pasará (calculada con Engine.preview).
 * Si antes conviene sacrificar o exhumar, la pista lo dice primero. Guardián, Hechicero y Leyenda no tienen pista.
 * Aquí: lógica pura (disponible, crear, frases), el botón DOM y el dibujo; main.js calcula la jugada (aiUpdate) y llama a dibujar con la geometría.
 */
Game.Pista = (function() {
	var P = {activa: null}, ultimoBoton = "";

	/** Si el modo y el nivel del rival tienen Pista (solo contra la CPU, hasta Aprendiz). */
	P.disponible = function(modo, nivel) { return modo === "cpu" && Game.nivelConAyudas(nivel); };

	/** Frases cortas del resultado de una vista previa (Engine.preview) de la jugada recomendada. */
	P.frasesResultado = function(v) {
		var f = [];
		if (!v || !v.valid) return f;
		if (v.wins) f.push("¡Con esto ganas la partida!");
		if (v.captures && v.captures.length)
			f.push(v.captures.length === 1 ? "¡Capturas 1 carta!" : "¡Capturas " + v.captures.length + " cartas!");
		if (v.lines && v.lines.length && !v.fullBoard)
			f.push("¡Haces una línea! El rival pierde " + v.damage + (v.damage === 1 ? " punto" : " puntos") + " de vida.");
		if (v.fullBoard) f.push("¡El tablero se llena! El rival pierde " + v.damage + (v.damage === 1 ? " punto" : " puntos") + " de vida.");
		if (v.losesByMana) f.push("¡Cuidado! Te quedas sin maná.");
		if (!f.length) f.push("Aquí está a salvo.");
		return f;
	};

	/**
	 * Crea la pista. `plan` = lo que decidió la IA: {exhume: cantidad, banish: índice en la mano del que hay que sacrificar o -1, index, position}.
	 * Primero exhumar, luego sacrificar, y por último jugar. @return {Object} {tipo, indice, posicion, frases, clave}
	 */
	P.crear = function(state, plan) {
		var clave = state.history.length + "|" + state.turn, p;
		if (plan.exhume > 0)
			p = {tipo: "exhumar", indice: -1, posicion: -1, frases: ["Primero exhuma una carta de tu cementerio.", "Ábrelo y pulsa «Exhumar»: ganas maná, pero cuesta vida."]};
		else if (plan.banish >= 0)
			p = {tipo: "sacrificar", indice: plan.banish, posicion: -1, frases: ["Primero sacrifica esta carta.", "Arrástrala al portal: ganas maná y la pierdes."]};
		else if (plan.index >= 0 && plan.position >= 0)
			p = {tipo: "jugar", indice: plan.index, posicion: plan.position, frases: ["Pon esta carta aquí."].concat(P.frasesResultado(Engine.preview(state, plan.index, plan.position)))};
		else
			p = {tipo: "nada", indice: -1, posicion: -1, frases: ["Hoy no veo una buena jugada.", "Prueba a sacrificar una carta."]};
		p.clave = clave;
		return p;
	};

	P.quitar = function() { P.activa = null; };

	/** Muestra u oculta el botón DOM y lo coloca (g = {x, y, w, h}: centro y tamaño en px de pantalla). Solo toca el DOM si algo cambió. */
	P.boton = function(visible, g) {
		var el = (typeof document !== "undefined") ? document.getElementById("pista-btn") : null;
		if (!el || !el.style) return;
		var k = visible ? [Math.round(g.x - g.w / 2), Math.round(g.y - g.h / 2), Math.round(g.w), Math.round(g.h), P.activa ? 1 : 0].join(",") : "";
		if (k === ultimoBoton) return;
		ultimoBoton = k;
		if (!visible) { el.style.display = "none"; return; }
		el.style.display = "flex";
		el.style.left = Math.round(g.x - g.w / 2) + "px";
		el.style.top = Math.round(g.y - g.h / 2) + "px";
		el.style.width = Math.round(g.w) + "px";
		el.style.height = Math.round(g.h) + "px";
		el.style.fontSize = Math.round(Math.max(g.h * 0.36, 15)) + "px";
		if (el.classList && el.classList.toggle) el.classList.toggle("activa", !!P.activa);
	};

	function trazoRect(ctx, x, y, w, h) { ctx.beginPath(); ctx.rect(x, y, w, h); }

	/** Halo dorado que late (fijo con `g.reducido`) alrededor de un rectángulo centrado en (x, y). */
	function halo(ctx, g, pulso, x, y, w, h) {
		var L = g.L, m = L * 0.04;
		ctx.save();
		ctx.lineJoin = "round";
		ctx.shadowColor = "rgba(255,214,102," + (0.55 + 0.4 * pulso) + ")";
		ctx.shadowBlur = L * (0.1 + 0.18 * pulso);
		ctx.fillStyle = "rgba(255,220,110," + (0.1 + 0.12 * pulso) + ")";
		trazoRect(ctx, x - w / 2 - m, y - h / 2 - m, w + 2 * m, h + 2 * m);
		ctx.fill();
		ctx.strokeStyle = "rgba(255,226,130," + (0.65 + 0.35 * pulso) + ")";
		ctx.lineWidth = Math.max(L * 0.045, 3);
		ctx.stroke();
		ctx.restore();
	}

	/** Flecha gruesa y clara de (x0, y0) a (x1, y1). */
	function flecha(ctx, L, x0, y0, x1, y1) {
		var a = Math.atan2(y1 - y0, x1 - x0), hl = L * 0.2;
		ctx.save();
		ctx.lineCap = "round";
		ctx.shadowColor = "rgba(255,200,80,0.9)";
		ctx.shadowBlur = L * 0.12;
		ctx.strokeStyle = ctx.fillStyle = "rgba(255,238,170,0.97)";
		ctx.lineWidth = Math.max(L * 0.06, 4);
		ctx.beginPath();
		ctx.moveTo(x0, y0);
		ctx.lineTo(x1 - Math.cos(a) * hl * 0.6, y1 - Math.sin(a) * hl * 0.6);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(x1, y1);
		ctx.lineTo(x1 - Math.cos(a - 0.45) * hl, y1 - Math.sin(a - 0.45) * hl);
		ctx.lineTo(x1 - Math.cos(a + 0.45) * hl, y1 - Math.sin(a + 0.45) * hl);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}

	/** Globo con la frase: la primera línea en negrita, las demás en dorado. Se coloca en el centro, en la mitad de pantalla contraria al objetivo. */
	function globo(ctx, g, frases, yObjetivo) {
		var L = g.L, size = Math.max(L * 0.15, 15), w, i;
		function medir() {
			w = 0;
			for (i = 0; i < frases.length; i++) {
				ctx.font = (i ? "" : "bold ") + size + "px 'Open Sans Light', sans-serif";
				w = Math.max(w, ctx.measureText(frases[i]).width);
			}
		}
		medir();
		var tope = g.ancho * 0.94 - L * 0.4;
		if (w > tope) { size = Math.max(size * tope / w, 10); medir(); }
		w += L * 0.4;
		var lh = size * 1.5, h = frases.length * lh + L * 0.16;
		var x = g.ancho / 2 - w / 2, y = g.alto / 2 + (yObjetivo < g.alto / 2 ? L : -L) - h / 2;
		ctx.save();
		ctx.fillStyle = "rgba(14,18,34,0.95)";
		ctx.strokeStyle = "#ffd566";
		ctx.lineWidth = Math.max(L * 0.025, 2);
		ctx.beginPath();
		if (ctx.roundRect) ctx.roundRect(x, y, w, h, L * 0.08); else ctx.rect(x, y, w, h);
		ctx.fill();
		ctx.stroke();
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		for (i = 0; i < frases.length; i++) {
			ctx.font = (i ? "" : "bold ") + size + "px 'Open Sans Light', sans-serif";
			ctx.fillStyle = i ? "#ffe28a" : "#fff6dc";
			ctx.fillText(frases[i], g.ancho / 2, y + L * 0.08 + lh * (i + 0.5));
		}
		ctx.restore();
	}

	/**
	 * Dibuja la pista activa. g = {L, ancho, alto, reducido, carta: {x, y, w, h} | null, casilla: {x, y} | null, destino: {x, y, w, h} | null}
	 * (centros y tamaños en px de pantalla; `casilla` = centro de la casilla recomendada, `destino` = portal de Sacrificios o cementerio).
	 */
	P.dibujar = function(ctx, g) {
		var p = P.activa;
		if (!p) return;
		var L = g.L, pulso = g.reducido ? 0.75 : 0.5 + 0.5 * Math.sin(Date.now() / 260), yObjetivo = g.alto / 2;
		if (g.carta) halo(ctx, g, pulso, g.carta.x, g.carta.y, g.carta.w, g.carta.h);
		if (g.casilla) {
			halo(ctx, g, pulso, g.casilla.x, g.casilla.y, L * 0.94, L * 0.94);
			yObjetivo = g.casilla.y;
		}
		if (g.destino) {
			halo(ctx, g, pulso, g.destino.x, g.destino.y, g.destino.w, g.destino.h);
			yObjetivo = g.destino.y;
		}
		var b = g.casilla || g.destino;
		if (g.carta && b) {
			var dx = b.x - g.carta.x, dy = b.y - g.carta.y, d = Math.sqrt(dx * dx + dy * dy), tam = b === g.casilla ? L * 0.5 : Math.min(b.w, b.h) / 2;
			if (d > g.carta.h / 2 + tam + L * 0.3)
				flecha(ctx, L, g.carta.x + dx / d * (g.carta.h / 2 + L * 0.1), g.carta.y + dy / d * (g.carta.h / 2 + L * 0.1),
					b.x - dx / d * (tam + L * 0.06), b.y - dy / d * (tam + L * 0.06));
		}
		globo(ctx, g, p.frases, yObjetivo);
	};

	return P;
})();
