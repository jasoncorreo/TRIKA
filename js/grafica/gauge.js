"use strict";

/**
 * Orbes de Vida y Maná: cada contador es una esfera de cristal con un líquido que baja al gastarse
 * (rojo la vida, azul el maná) y el número en el centro. Todo se dibuja con Canvas, sin imágenes.
 * Se apagan con Game.settings.COUNTER_ORBS = false (vuelven los números sueltos).
 *
 *   Game.Gauge.draw(key, x, y, r, value, ratio, kind, caption)
 *     key      identificador del orbe ("p-life", "o-mana"...): guarda su nivel mostrado
 *     x, y, r  centro y radio (incluye el aro)
 *     value    número que se muestra
 *     ratio    cuánto está lleno (0 a 1; más de 1 = por encima de lo inicial: rebosa de luz)
 *     kind     "life" o "mana"
 *     caption  texto pequeño debajo
 *     opts     opcional: {heartbeat: true} hace sonar HEARTBEAT con cada latido del halo rojo (vida crítica)
 *
 * Halos: con poco líquido (vida de 7 o menos sobre 20, maná de 5 o menos) un resplandor rojo late más rápido cuanto
 * menos queda (0,8 Hz en el umbral, 3 Hz con 1 punto), cada latido con subida rápida y caída lenta; por encima de
 * lo inicial (ratio > 1) un halo dorado respira despacio (0,35 Hz), más fuerte hasta ratio 1,75, con motas que suben.
 */
Game.Gauge = (function() {
	var G = {};

	var KINDS = {
		// stops: líquido estilo Diablo 2, degradado radial desde (38 %, 22 %) del cristal; surface: línea de la superficie
		life: {deep: "70, 6, 14", mid: "190, 24, 34", bright: "255, 96, 84", glow: "255, 70, 60", glass: "44, 12, 18",
			stops: ["#ff6a55", "#c4161f", "#6a050b", "#3a0206"], surface: "rgba(255, 150, 130, 0.6)"},
		mana: {deep: "8, 22, 84", mid: "30, 96, 214", bright: "110, 200, 255", glow: "80, 170, 255", glass: "10, 18, 44",
			stops: ["#7ea6ff", "#2047cc", "#0a1660", "#050a33"], surface: "rgba(160, 195, 255, 0.6)"}
	};

	/** Frecuencia (Hz) del latido en el umbral y con 1 punto, y de la respiración dorada. */
	var BEAT_MIN = 0.8, BEAT_MAX = 3, BREATH_HZ = 0.35;
	/** Umbral (fracción de lo inicial) a partir del cual el orbe late en rojo. */
	var LOW_RATIO = {life: 0.35, mana: 0.25};

	/** Un latido: sube rápido y cae despacio (phase 0..1). */
	function beatShape(phase) {
		var k = phase - Math.floor(phase);
		return (k < 0.1) ? Math.sin(k / 0.1 * Math.PI / 2) : Math.pow(1 - (k - 0.1) / 0.9, 2.2);
	}

	/** Estado de cada orbe: nivel mostrado (se acerca poco a poco al real), último valor, destello y fase del latido. */
	var states = {};

	/** Olvida los niveles mostrados (partida nueva). */
	G.clear = function() { states = {}; };

	G.draw = function(key, x, y, r, value, ratio, kind, caption, opts) {
		var ctx = jaws.context, c = KINDS[kind] || KINDS.life;
		var now = Date.now(), t = now / 1000;
		var target = Math.max(0, Math.min(ratio, 1)), over = Math.max(0, Math.min(ratio - 1, 1));
		var st = states[key];
		if (st === undefined)
			st = states[key] = {level: target, value: value, flash: 0, dir: 0, time: now, phase: 0, wasLow: false};
		var dt = Math.min(now - st.time, 100);
		st.time = now;
		if (st.value !== value) {
			st.dir = (value < st.value) ? -1 : 1;
			st.flash = 1;
			st.value = value;
		}
		st.level += (target - st.level) * Math.min(dt / 220, 1);   // el líquido sube o baja suavemente
		if (Math.abs(target - st.level) < 0.002)
			st.level = target;
		st.flash = Math.max(st.flash - dt / 700, 0);
		// poco líquido: latido rojo cuya frecuencia crece al bajar el valor (0,8 Hz en el umbral, 3 Hz con 1 punto)
		var thr = LOW_RATIO[kind] || 0.25;
		var low = (ratio <= thr);
		var pulse = 0, lowK = 0;
		if (low) {
			var full = (ratio > 0 && value > 0) ? value / ratio : 0;
			var thrValue = thr * full;
			lowK = (full > 0 && thrValue > 1) ? Math.max(0, Math.min((thrValue - value) / (thrValue - 1), 1)) : 1;
			var freq = BEAT_MIN + (BEAT_MAX - BEAT_MIN) * lowK;
			var beat = false;
			if (!st.wasLow) {   // the first beat comes at once
				st.phase = 0;
				beat = true;
			} else {
				var before = Math.floor(st.phase);
				st.phase += dt / 1000 * freq;
				beat = Math.floor(st.phase) > before;
			}
			if (beat && opts && opts.heartbeat && Game.Sound && Game.Sound.play)
				Game.Sound.play("HEARTBEAT");   // one heartbeat per pulse of the halo
			pulse = beatShape(st.phase);
		}
		st.wasLow = low;
		// por encima de lo inicial: respiración dorada, más intensa hasta ratio 1,75
		var overK = Math.max(0, Math.min((ratio - 1) / 0.75, 1));
		var breath = (ratio > 1) ? 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * BREATH_HZ) : 0;

		var ring = r * 0.13, ri = r - ring;   // radio del cristal
		ctx.save();

		// halos exteriores (detrás del orbe: no tapan el número): rojo que late con poco líquido, dorado que respira con sobrecarga
		if (low || ratio > 1) {
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			var halo = function(color, alpha, reach) {
				var hg = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * reach);
				hg.addColorStop(0, "rgba(" + color + "," + alpha + ")");
				hg.addColorStop(1, "rgba(" + color + ",0)");
				ctx.fillStyle = hg;
				ctx.beginPath();
				ctx.arc(x, y, r * reach, 0, Math.PI * 2);
				ctx.fill();
			};
			if (low)
				halo("255,50,40", (0.08 + 0.62 * pulse) * (0.6 + 0.4 * lowK), 1.55 + 0.35 * pulse);
			if (ratio > 1)
				halo("255,208,100", (0.10 + 0.5 * overK) * (0.55 + 0.45 * breath), 1.45 + 0.4 * overK + 0.1 * breath);
			ctx.restore();
		}

		// sombra y resplandor
		ctx.save();
		ctx.shadowColor = "rgba(" + c.glow + "," + (0.35 + 0.35 * over + 0.4 * st.flash + (low ? 0.3 * pulse : 0)) + ")";
		ctx.shadowBlur = r * (0.45 + 0.5 * st.flash + 0.4 * over);
		ctx.fillStyle = "#07070c";
		ctx.beginPath();
		ctx.arc(x, y, r * 0.98, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();

		// cristal vacío
		var glass = ctx.createRadialGradient(x, y - ri * 0.2, ri * 0.1, x, y, ri);
		glass.addColorStop(0, "#1d1c28");
		glass.addColorStop(1, "#06060a");
		ctx.fillStyle = glass;
		ctx.beginPath();
		ctx.arc(x, y, ri, 0, Math.PI * 2);
		ctx.fill();

		// líquido: de abajo hasta el nivel, con olas
		ctx.save();
		ctx.beginPath();
		ctx.arc(x, y, ri, 0, Math.PI * 2);
		ctx.clip();
		var top = y + ri - 2 * ri * st.level;
		if (st.level > 0.004) {
			var amp = ri * 0.045 * (st.level < 0.97 ? 1 : 0.3) * (1 + 2.5 * st.flash);
			var wave = function(phase, a) {
				ctx.beginPath();
				ctx.moveTo(x - ri, y + ri);
				for (var i = 0; i <= 16; i++) {
					var px = x - ri + (2 * ri * i / 16);
					ctx.lineTo(px, top + Math.sin(i * 0.8 + t * 2.2 + phase) * a + Math.sin(i * 0.37 - t * 1.4 + phase) * a * 0.6);
				}
				ctx.lineTo(x + ri, y + ri);
				ctx.closePath();
			};
			// ola de fondo (más clara) y ola del frente
			wave(2.1, amp * 1.3);
			ctx.fillStyle = "rgba(" + c.mid + ", 0.55)";
			ctx.fill();
			wave(0, amp);
			var lx0 = x - ri + 2 * ri * 0.38, ly0 = y - ri + 2 * ri * 0.22;   // luz del líquido arriba a la izquierda (estilo Diablo 2)
				var liquid = ctx.createRadialGradient(lx0, ly0, 0, lx0, ly0, ri * 1.7);
			liquid.addColorStop(0, c.stops[0]);
			liquid.addColorStop(0.38, c.stops[1]);
			liquid.addColorStop(0.78, c.stops[2]);
				liquid.addColorStop(1, c.stops[3]);
			ctx.fillStyle = liquid;
			ctx.fill();
			// remolino de luz dentro del líquido
			ctx.globalCompositeOperation = "lighter";
			var sx = x + Math.cos(t * 0.7) * ri * 0.25, sy = y + ri * 0.25 + Math.sin(t * 0.9) * ri * 0.2;
			var swirl = ctx.createRadialGradient(sx, sy, 0, sx, sy, ri * 0.9);
			swirl.addColorStop(0, "rgba(" + c.bright + "," + (0.30 + 0.25 * over + 0.35 * st.flash) + ")");
			swirl.addColorStop(1, "rgba(" + c.bright + ", 0)");
			ctx.fillStyle = swirl;
			ctx.fillRect(x - ri, Math.max(top - amp * 2, y - ri), 2 * ri, 2 * ri);
			// burbujas que suben
			var quieto = !!(Game.settings && Game.settings.REDUCED_FX);   // burbujas quietas con «Reducir efectos»
				for (var b = 0; b < 3; b++) {
				var cycle = quieto ? (0.25 + b * 0.25) : (t * (0.16 + b * 0.05) + b * 0.37) % 1;
				var by = y + ri - cycle * 2 * ri * st.level;
				var bx = x + Math.sin(b * 2.3 + (quieto ? 0 : t * (0.8 + b * 0.2))) * ri * 0.55;
				var br = ri * (0.035 + 0.014 * b) * (1 - cycle * 0.4);
				if (by > top + br) {
					ctx.strokeStyle = "rgba(255, 255, 255, " + (0.45 * (1 - cycle)) + ")";
					ctx.lineWidth = Math.max(ri * 0.02, 0.8);
					ctx.beginPath();
					ctx.arc(bx, by, br, 0, Math.PI * 2);
					ctx.stroke();
				}
			}
			ctx.globalCompositeOperation = "source-over";
			// línea de la superficie
			if (st.level < 0.985) {
				ctx.strokeStyle = c.surface;
				ctx.lineWidth = Math.max(ri * 0.04, 1);
				ctx.beginPath();
				for (var k = 0; k <= 16; k++) {
					var lx = x - ri + (2 * ri * k / 16);
					var ly = top + Math.sin(k * 0.8 + t * 2.2) * amp + Math.sin(k * 0.37 - t * 1.4) * amp * 0.6;
					if (k === 0) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly);
				}
				ctx.stroke();
			}
		}
		// destello al cambiar: rojo si baja, blanco si sube
		if (st.flash > 0) {
			ctx.fillStyle = (st.dir < 0) ? "rgba(255, 60, 50, " + (0.35 * st.flash) + ")" : "rgba(255, 255, 255, " + (0.3 * st.flash) + ")";
			ctx.fillRect(x - ri, y - ri, 2 * ri, 2 * ri);
		}
		// sombra interior del cristal (da volumen)
		var inner = ctx.createRadialGradient(x, y, ri * 0.55, x, y, ri);
		inner.addColorStop(0, "rgba(0, 0, 0, 0)");
		inner.addColorStop(1, "rgba(0, 0, 0, 0.6)");
		ctx.fillStyle = inner;
		ctx.fillRect(x - ri, y - ri, 2 * ri, 2 * ri);
		// reflejos del cristal
		ctx.globalCompositeOperation = "lighter";
		// brillo de vidrio: elipse blanca arriba a la izquierda (opacidad 0,6 -> 0)
		ctx.save();
		ctx.translate(x - ri * 0.36, y - ri * 0.52);
		ctx.rotate(-0.55);
		ctx.scale(1, 0.55);
		var shine = ctx.createRadialGradient(0, 0, 0, 0, 0, ri * 0.5);
		shine.addColorStop(0, "rgba(255, 255, 255, 0.6)");
		shine.addColorStop(1, "rgba(255, 255, 255, 0)");
		ctx.fillStyle = shine;
		ctx.beginPath();
		ctx.arc(0, 0, ri * 0.5, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
		ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
		ctx.lineWidth = ri * 0.06;
		ctx.beginPath();
		ctx.arc(x, y, ri * 0.86, Math.PI * 0.15, Math.PI * 0.45);
		ctx.stroke();
		ctx.restore();

		// aro dorado
		var metal = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
		metal.addColorStop(0, "#b39a62");
		metal.addColorStop(0.35, "#6b5631");
		metal.addColorStop(0.7, "#2c2213");
		metal.addColorStop(1, "#0b0805");
		ctx.strokeStyle = metal;
		ctx.lineWidth = ring;
		ctx.beginPath();
		ctx.arc(x, y, r - ring / 2, 0, Math.PI * 2);
		ctx.stroke();
		ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
		ctx.lineWidth = Math.max(r * 0.02, 1);
		ctx.beginPath();
		ctx.arc(x, y, ri, 0, Math.PI * 2);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(x, y, r, 0, Math.PI * 2);
		ctx.stroke();
		// cuatro remaches
		for (var s = 0; s < 4; s++) {
			var a = Math.PI / 4 + s * Math.PI / 2;
			var qx = x + Math.cos(a) * (r - ring / 2), qy = y + Math.sin(a) * (r - ring / 2);
			ctx.fillStyle = "#3a2a10";
			ctx.beginPath();
			ctx.arc(qx, qy, ring * 0.3, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = "#f3dfa6";
			ctx.beginPath();
			ctx.arc(qx - ring * 0.07, qy - ring * 0.07, ring * 0.15, 0, Math.PI * 2);
			ctx.fill();
		}
		// sobrecarga: motas doradas que suben por los lados del orbe (fuera del número)
		if (ratio > 1) {
			var motes = 3 + Math.round(5 * overK);
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			for (var m = 0; m < motes; m++) {
				var cyc = (t * (0.2 + 0.03 * (m % 3)) + m / motes) % 1;
				var mx = x + ((m % 2) ? 1 : -1) * r * (0.82 + 0.28 * Math.abs(Math.sin(m * 2.1 + t * 0.7)));
				var my = y + r * 0.95 - cyc * r * 2.1;
				var ma = Math.sin(Math.PI * cyc) * (0.45 + 0.5 * overK);
				var mr = r * (0.035 + 0.02 * ((m * 7) % 3) / 2);
				var mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 2.6);
				mg.addColorStop(0, "rgba(255,244,200," + ma + ")");
				mg.addColorStop(0.4, "rgba(255,208,100," + (ma * 0.6) + ")");
				mg.addColorStop(1, "rgba(255,208,100,0)");
				ctx.fillStyle = mg;
				ctx.beginPath();
				ctx.arc(mx, my, mr * 2.6, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		}
		// aviso: poco líquido → el aro late en rojo
		if (low) {
			ctx.strokeStyle = "rgba(255, 70, 60, " + (0.25 + 0.55 * pulse) + ")";
			ctx.lineWidth = Math.max(r * 0.05, 1.5);
			ctx.beginPath();
			ctx.arc(x, y, r + r * 0.04, 0, Math.PI * 2);
			ctx.stroke();
		}

		// número en el centro
		var text = String(value);
		var size = ri * ((text.length <= 1) ? 1.15 : (text.length === 2) ? 1.0 : 0.74) * (1 + 0.18 * st.flash);
		ctx.font = "bold " + size + "px 'Open Sans Light', sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.lineJoin = "round";
		ctx.lineWidth = size * 0.16;
		ctx.strokeStyle = "rgba(6, 6, 14, 0.9)";
		ctx.strokeText(text, x, y + size * 0.04);
		ctx.save();
		ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
		ctx.shadowBlur = size * 0.25;
		ctx.shadowOffsetY = size * 0.05;
		ctx.fillStyle = "#ffffff";
		ctx.fillText(text, x, y + size * 0.04);
		ctx.restore();

		// texto pequeño debajo
		if (caption) {
			var cs = Math.max(Game.CARD_LENGTH * 0.052, 8);
			ctx.font = cs + "px 'Open Sans Light', sans-serif";
			ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
			ctx.fillText(caption, x, y + r + cs * 0.95);
		}
		ctx.restore();
	};

	return G;
})();

/**
 * HUD «Frente a frente» (11-dic-2026): una placa de piedra por jugador con los orbes de Vida (izquierda) y Maná (derecha) y,
 * en el borde exterior de la pantalla, una cinta con el nombre (Game.hudNombre). El jugador local va ABAJO A LA DERECHA
 * (cinta debajo de sus orbes) y el rival ARRIBA A LA IZQUIERDA (cinta encima): simetría a 180 grados.
 * Las medidas son px a 1080 de alto con CARD_LENGTH ~ 266 (REF) y escalan con él. Placa y cinta se dibujan una vez en un canvas
 * aparte (caché por tamaño y texto); los orbes se dibujan cada cuadro con Game.Gauge.
 */
Game.Hud = (function() {
	var H = {}, REF = 266, cache = {}, cacheN = 0;
	H.FUENTE = "'Palatino Linotype', 'Book Antiqua', Palatino, Constantia, Georgia, serif";
	H.COLOR = {AZUL: {punto: "#4f8dff", letra: "#8fb6ff"}, ROJO: {punto: "#e0484a", letra: "#ff8a86"}, ORO: "#c9a45c"};

	/**
	 * Geometría del HUD (local = true: abajo a la derecha; false: arriba a la izquierda). Fase 3: la placa va centrada en su columna lateral (la franja
	 * entre la mano y el borde de la pantalla, la misma de getSideArea) y, como en la fase 1, `y`/`h` abarcan placa + cinta. Reserva `almaH` px (a 1080)
	 * para el alma de turno: encima de la placa del local (entre la placa y sus pilas) y encima de la cinta del rival (entre la cinta y el borde superior).
	 * Devuelve además almaTop (borde superior de ese espacio en el local) y alma {x, y, h} (centro y alto de la caja del alma).
	 */
	H.area = function(local) {
		var L = Game.CARD_LENGTH, k = L / REF, w = 208 * k, h = 172 * k, m = 3 * k;
		var handOuter = (Game.handOffset(false) + Game.HAND_CARD_SCALE / 2) * L, pad = L * 0.06;
		var x0 = local ? jaws.width / 2 + handOuter + pad : pad, x1 = local ? jaws.width - pad : jaws.width / 2 - handOuter - pad;
		var x = Math.max(m, Math.min((x0 + x1) / 2 - w / 2, jaws.width - m - w));
		var placaH = 134 * k, cintaH = 34 * k, hueco = 4 * k, almaH = 62 * k;
		var y = local ? jaws.height - 36 * k - h : 2 * k + almaH;
		var placaY = local ? y : y + cintaH + hueco, cintaY = local ? y + placaH + hueco : y;
		var almaTop = local ? placaY - almaH : y - almaH;
		return {local: !!local, k: k, x: x, y: y, w: w, h: h, cx: x + w / 2, placaY: placaY, placaH: placaH, cintaY: cintaY, cintaH: cintaH,
			r: 50 * k, orbY: placaY + 58 * k, vpX: x + w / 2 - 51 * k, manaX: x + w / 2 + 51 * k,
			almaTop: almaTop, alma: {x: x + w / 2, y: almaTop + almaH / 2, h: 52 * k}};
	};

	function rect(ctx, x, y, w, h, r) {
		ctx.beginPath();
		ctx.moveTo(x + r, y);
		ctx.arcTo(x + w, y, x + w, y + h, r);
		ctx.arcTo(x + w, y + h, x, y + h, r);
		ctx.arcTo(x, y + h, x, y, r);
		ctx.arcTo(x, y, x + w, y, r);
		ctx.closePath();
	}

	function anchoEsp(ctx, t, sp) {
		var n = 0;
		for (var i = 0; i < t.length; i++) n += ctx.measureText(t.charAt(i)).width + sp;
		return n - sp;
	}

	function textoEsp(ctx, t, x, y, sp) {
		for (var i = 0; i < t.length; i++) {
			ctx.fillText(t.charAt(i), x, y);
			x += ctx.measureText(t.charAt(i)).width + sp;
		}
	}

	function crear(a, n) {
		var c = document.createElement("canvas"), k = a.k;
		c.width = Math.ceil(a.w);
		c.height = Math.ceil(a.h);
		var ctx = c.getContext("2d");
		if (!ctx) return null;
		var py = a.placaY - a.y, cy = a.cintaY - a.y;
		// placa de piedra oscura
		rect(ctx, 0.5, py + 0.5, a.w - 1, a.placaH - 1, 14 * k);
		ctx.fillStyle = "rgba(16, 15, 22, 0.78)";
		ctx.fill();
		ctx.strokeStyle = "rgba(201, 164, 92, 0.3)";
		ctx.lineWidth = Math.max(k, 1);
		ctx.stroke();
		// cinta con el nombre
		var g = ctx.createLinearGradient(0, cy, 0, cy + a.cintaH);
		g.addColorStop(0, "#1c1b27");
		g.addColorStop(1, "#0d0c14");
		rect(ctx, 0.5, cy + 0.5, a.w - 1, a.cintaH - 1, 6 * k);
		ctx.fillStyle = g;
		ctx.fill();
		ctx.stroke();
		// punto de color + nombre (serif, espaciado) + color en letra pequeña
		var sp = 4 * k, fn = 22 * k, fl = 12 * k, pr = 5 * k, hueco = 9 * k;
		ctx.textBaseline = "middle";
		ctx.textAlign = "left";
		ctx.font = "bold " + fn + "px " + H.FUENTE;
		var wn = anchoEsp(ctx, n.nombre, sp);
		ctx.font = "bold " + fl + "px " + H.FUENTE;
		var wl = n.letra ? anchoEsp(ctx, n.letra, sp * 0.5) : 0;
		var total = pr * 2 + hueco + wn + (n.letra ? hueco + wl : 0);
		var libre = a.w - 20 * k, esc = (total > libre) ? libre / total : 1;
		var x = (a.w - total * esc) / 2, my = cy + a.cintaH / 2;
		ctx.save();
		ctx.translate(x, my);
		ctx.scale(esc, esc);
		ctx.fillStyle = n.colorPunto;
		ctx.beginPath();
		ctx.arc(pr, 0, pr, 0, Math.PI * 2);
		ctx.fill();
		var tx = pr * 2 + hueco;
		ctx.font = "bold " + fn + "px " + H.FUENTE;
		ctx.fillStyle = "#f3e7c9";
		textoEsp(ctx, n.nombre, tx, 0, sp);
		if (n.letra) {
			ctx.font = "bold " + fl + "px " + H.FUENTE;
			ctx.fillStyle = n.colorLetra;
			textoEsp(ctx, n.letra, tx + wn + hueco, 0, sp * 0.5);
		}
		ctx.restore();
		return c;
	}

	/** Opacidad del brillo del jugador en turno: pulsa entre 0,35 y 0,85 en ciclos de 2,4 s; con REDUCED_FX queda fija (0,6). */
	H.pulso = function() {
		if (Game.settings && Game.settings.REDUCED_FX) return 0.6;
		return 0.6 + 0.25 * Math.sin(Date.now() * Math.PI * 2 / 2400);
	};

	/** Lado del tablero (y del HUD) que se enciende en el turno de `owner`: el de su columna. */
	H.ladoBorde = function(owner) { return Game.ladoDerecho(owner) ? "derecha" : "izquierda"; };

	/** Color del jugador (azul / rojo). */
	H.colorDe = function(owner) { return (owner === Game.PLAYER) ? H.COLOR.AZUL.punto : H.COLOR.ROJO.punto; };

	/** Fondo de la placa del jugador en turno (tinte oscuro del color del jugador; el que espera conserva la piedra neutra). */
	H.fondoDe = function(owner) { return (owner === Game.PLAYER) ? "rgba(16, 26, 64, 0.85)" : "rgba(64, 16, 26, 0.85)"; };

	/**
	 * Forma del alma de turno (hitodama) en el instante t (s), en unidades de 1 px a 1080 de alto con el origen en el centro de la bola:
	 * {dy: flotación, pulso: escala de la bola, onda: desplazamiento lateral de la punta de la lengua, gotas: [{x, y, r, a}]}.
	 * Con REDUCED_FX queda quieta (sin flotar, latir ni ondular; las gotitas fijas).
	 */
	H.almaForma = function(t) {
		if (Game.settings && Game.settings.REDUCED_FX)
			return {dy: 0, pulso: 1, onda: 0, gotas: [{x: -13, y: -22, r: 2.3, a: 0.7}, {x: 14, y: -30, r: 1.8, a: 0.55}]};
		var gotas = [];
		for (var i = 0; i < 2; i++) {
			var ph = (t * 0.55 + i * 0.5) % 1;   // la gotita sube y se desvanece
			gotas.push({x: (i ? 14 : -13) + Math.sin(t * 2 + i * 3) * 2, y: -12 - ph * 26, r: (i ? 1.9 : 2.5) * (1 - 0.5 * ph), a: Math.sin(Math.PI * ph) * 0.85});
		}
		return {dy: Math.sin(t * 2.1) * 3, pulso: 1 + 0.06 * Math.sin(t * 4.4), onda: Math.sin(t * 3.3) * 3 + Math.sin(t * 5.3) * 1, gotas: gotas};
	};

	/** Registro para las pruebas: cuántas almas se han dibujado y la última {x, y, color, alfa}. */
	H.almaDibujos = 0;
	H.almaUltima = null;

	/**
	 * Alma de turno (hitodama japonesa) sobre la placa de `a` (H.area): bola redondeada con una lengua de llama que se curva hacia arriba, dos gotitas
	 * sueltas, centro blanco y el color del jugador alrededor con halo suave. ~52 px de alto a 1080; solo canvas. `alfa` (0 a 1) = fundido de entrada/salida.
	 */
	H.dibujarAlma = function(a, color, alfa) {
		if (!(alfa > 0.004) || !a.alma) return;
		var ctx = jaws.context, k = a.k, f = H.almaForma(Date.now() / 1000), u = k, r0 = 11 * u * f.pulso;
		var bx = a.alma.x, by = a.alma.y + 14 * u + f.dy * u;   // centro de la bola (la caja del alma va de -26 a +26 u alrededor de a.alma.y)
		H.almaDibujos++;
		H.almaUltima = {x: bx, y: by, color: color, alfa: alfa};
		var cuerpo = function(esc) {   // bola + lengua, escalados desde el centro de la bola
			var s = esc * u, w = f.onda;
			ctx.beginPath();
			ctx.arc(0, 0, r0 * esc, 0, Math.PI * 2);
			ctx.moveTo(-8.5 * s, -4 * s);
			ctx.bezierCurveTo(-9 * s, -17 * s, (-3 + 0.5 * w) * s, -26 * s, (7 + w) * s, -38 * s);
			ctx.bezierCurveTo((5 + 0.5 * w) * s, -26 * s, 9 * s, -17 * s, 8.5 * s, -4 * s);
			ctx.closePath();
		};
		ctx.save();
		ctx.globalAlpha = Math.min(alfa, 1);
		ctx.translate(bx, by);
		// halo suave del color del jugador
		ctx.globalCompositeOperation = "lighter";
		var hg = ctx.createRadialGradient(0, -10 * u, 2 * u, 0, -10 * u, 34 * u);
		hg.addColorStop(0, color);
		hg.addColorStop(1, "rgba(0, 0, 0, 0)");
		ctx.globalAlpha = Math.min(alfa, 1) * 0.35;
		ctx.fillStyle = hg;
		ctx.beginPath();
		ctx.arc(0, -10 * u, 34 * u, 0, Math.PI * 2);
		ctx.fill();
		ctx.globalCompositeOperation = "source-over";
		ctx.globalAlpha = Math.min(alfa, 1);
		// cuerpo del color del jugador
		ctx.shadowColor = color;
		ctx.shadowBlur = 12 * u;
		var cg = ctx.createRadialGradient(0, -2 * u, 1 * u, 0, -6 * u, 28 * u);
		cg.addColorStop(0, "#ffffff");
		cg.addColorStop(0.35, color);
		cg.addColorStop(1, color);
		ctx.fillStyle = cg;
		cuerpo(1);
		ctx.fill();
		ctx.shadowBlur = 0;
		// núcleo blanco luminoso
		var ng = ctx.createRadialGradient(0, 1 * u, 0, 0, -4 * u, 15 * u);
		ng.addColorStop(0, "rgba(255, 255, 255, 1)");
		ng.addColorStop(0.6, "rgba(255, 255, 255, 0.85)");
		ng.addColorStop(1, "rgba(255, 255, 255, 0)");
		ctx.fillStyle = ng;
		cuerpo(0.62);
		ctx.fill();
		// gotitas sueltas
		ctx.globalCompositeOperation = "lighter";
		for (var i = 0; i < f.gotas.length; i++) {
			var g = f.gotas[i];
			ctx.globalAlpha = Math.min(alfa, 1) * g.a;
			ctx.fillStyle = "#ffffff";
			ctx.shadowColor = color;
			ctx.shadowBlur = 6 * u;
			ctx.beginPath();
			ctx.arc(g.x * u, g.y * u, g.r * u, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.restore();
	};

	/**
	 * Borde iluminado encima de la placa y la cinta (no entra en la caché del marco: el pulso cambia cada cuadro).
	 * luz: {turno: true, color, alfa} = borde del color con brillo; {turno: false} = borde dorado tenue; sin luz = nada.
	 */
	function dibujarLuz(a, luz) {
		var ctx = jaws.context, k = a.k;
		ctx.save();
		ctx.translate(Math.round(a.x), Math.round(a.y));
		var py = a.placaY - a.y, cy = a.cintaY - a.y;
		if (luz.turno && luz.fondo) {   // tinte del fondo de la placa con el color del jugador en turno
			rect(ctx, 0.5, py + 0.5, a.w - 1, a.placaH - 1, 14 * k);
			ctx.fillStyle = luz.fondo;
			ctx.fill();
		}
		if (luz.turno) {
			ctx.strokeStyle = luz.color;
			ctx.shadowColor = luz.color;
			ctx.shadowBlur = 16 * k;
			ctx.lineWidth = Math.max(2.5 * k, 1.5);
			ctx.globalAlpha = Math.max(0, Math.min(1, luz.alfa));
		} else {
			ctx.strokeStyle = "rgba(201, 164, 92, 0.4)";
			ctx.lineWidth = Math.max(1.5 * k, 1);
		}
		rect(ctx, 0.5, py + 0.5, a.w - 1, a.placaH - 1, 14 * k);
		ctx.stroke();
		rect(ctx, 0.5, cy + 0.5, a.w - 1, a.cintaH - 1, 6 * k);
		ctx.stroke();
		ctx.restore();
	}

	/**
	 * Tira de luz a lo largo del borde del tablero del lado del jugador en turno (como la tira LED del tablero físico): ~8 px a 1080 de alto,
	 * del color del jugador, desvanecida arriba y abajo.
	 */
	H.dibujarBorde = function(derecha, color, alfa) {
		var ctx = jaws.context, L = Game.CARD_LENGTH, k = L / REF, cx = jaws.width / 2, cy = jaws.height / 2;
		var borde = cx + (derecha ? 1 : -1) * Game.BOARD_SIZE * L / 2;
		var x = derecha ? borde - 3 * k : borde - 5 * k, w = 8 * k, h = Game.BOARD_SIZE * L - 16 * k, y = cy - h / 2;
		var g = ctx.createLinearGradient(0, y, 0, y + h);
		g.addColorStop(0, "rgba(0,0,0,0)");
		g.addColorStop(0.18, color);
		g.addColorStop(0.82, color);
		g.addColorStop(1, "rgba(0,0,0,0)");
		ctx.save();
		ctx.globalAlpha = Math.max(0, Math.min(1, alfa));
		ctx.shadowColor = color;
		ctx.shadowBlur = 14 * k;
		ctx.fillStyle = g;
		ctx.fillRect(x, y, w, h);
		ctx.restore();
	};

	/**
	 * Rótulo de inicio de turno: cinta centrada sobre el tablero (~96 px a 1080), fondo oscuro del color del jugador que se desvanece hacia los
	 * lados, líneas doradas arriba y abajo y el texto con brillo. t = ms desde que empezó (dura H.ROTULO_MS: entra 200, se mantiene 700, sale 300).
	 */
	H.ROTULO_MS = 1200;
	H.rotuloAlfa = function(t) {
		if (t < 0 || t >= H.ROTULO_MS) return 0;
		return (t < 200) ? t / 200 : (t < 900 ? 1 : (H.ROTULO_MS - t) / 300);
	};
	H.dibujarRotulo = function(texto, owner, t) {
		var al = H.rotuloAlfa(t);
		if (al <= 0) return;
		var ctx = jaws.context, k = Game.CARD_LENGTH / REF, w = Game.CARD_LENGTH * 5, h = 96 * k, x = jaws.width / 2 - w / 2, y = jaws.height / 2 - h / 2;
		var azul = (owner === Game.PLAYER), fondo = azul ? "16, 26, 64" : "64, 16, 26", reducido = !!(Game.settings && Game.settings.REDUCED_FX);
		ctx.save();
		ctx.globalAlpha = al;
		var g = ctx.createLinearGradient(x, 0, x + w, 0);
		g.addColorStop(0, "rgba(" + fondo + ", 0)");
		g.addColorStop(0.22, "rgba(" + fondo + ", 0.95)");
		g.addColorStop(0.78, "rgba(" + fondo + ", 0.95)");
		g.addColorStop(1, "rgba(" + fondo + ", 0)");
		ctx.fillStyle = g;
		ctx.fillRect(x, y, w, h);
		var gl = ctx.createLinearGradient(x, 0, x + w, 0);
		gl.addColorStop(0, "rgba(201, 164, 92, 0)");
		gl.addColorStop(0.25, H.COLOR.ORO);
		gl.addColorStop(0.75, H.COLOR.ORO);
		gl.addColorStop(1, "rgba(201, 164, 92, 0)");
		ctx.fillStyle = gl;
		ctx.fillRect(x, y, w, Math.max(2 * k, 1));
		ctx.fillRect(x, y + h - Math.max(2 * k, 1), w, Math.max(2 * k, 1));
		ctx.textBaseline = "middle";
		ctx.textAlign = "left";
		ctx.font = "bold " + 46 * k + "px " + H.FUENTE;
		var sp = 10 * k, tw = anchoEsp(ctx, texto, sp);
		ctx.fillStyle = "#f3e7c9";
		if (!reducido) { ctx.shadowColor = H.colorDe(owner); ctx.shadowBlur = 22 * k; }
		textoEsp(ctx, texto, jaws.width / 2 - tw / 2, y + h / 2 + 2 * k, sp);
		ctx.restore();
	};

	/** Dibuja la placa y la cinta de un jugador (a = H.area, n = Game.hudNombre, luz = ver dibujarLuz; sin luz = solo el marco). */
	H.dibujarMarco = function(a, n, luz) {
		var key = Math.round(a.w) + "x" + Math.round(a.h) + (a.local ? "L" : "R") + "|" + n.nombre + "|" + n.letra + "|" + n.colorPunto;
		var c = cache[key];
		if (c === undefined) {
			if (cacheN > 16) { cache = {}; cacheN = 0; }   // al cambiar el tamaño de la ventana
			c = cache[key] = crear(a, n);
			cacheN++;
		}
		if (c) jaws.context.drawImage(c, Math.round(a.x), Math.round(a.y));
		if (luz) dibujarLuz(a, luz);
	};

	return H;
})();
