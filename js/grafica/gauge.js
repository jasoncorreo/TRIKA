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
		life: {deep: "70, 6, 14", mid: "190, 24, 34", bright: "255, 96, 84", glow: "255, 70, 60", glass: "44, 12, 18"},
		mana: {deep: "8, 22, 84", mid: "30, 96, 214", bright: "110, 200, 255", glow: "80, 170, 255", glass: "10, 18, 44"}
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
		glass.addColorStop(0, "rgba(" + c.glass + ", 1)");
		glass.addColorStop(1, "#050508");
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
			var liquid = ctx.createLinearGradient(0, top, 0, y + ri);
			liquid.addColorStop(0, "rgba(" + c.bright + ", 0.95)");
			liquid.addColorStop(0.18, "rgba(" + c.mid + ", 0.97)");
			liquid.addColorStop(1, "rgba(" + c.deep + ", 1)");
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
			for (var b = 0; b < 5; b++) {
				var cycle = (t * (0.16 + b * 0.035) + b * 0.37) % 1;
				var by = y + ri - cycle * 2 * ri * st.level;
				var bx = x + Math.sin(b * 2.3 + t * (0.8 + b * 0.2)) * ri * 0.55;
				var br = ri * (0.025 + 0.012 * b) * (1 - cycle * 0.4);
				if (by > top + br) {
					ctx.strokeStyle = "rgba(255, 255, 255, " + (0.35 * (1 - cycle)) + ")";
					ctx.lineWidth = Math.max(ri * 0.02, 0.8);
					ctx.beginPath();
					ctx.arc(bx, by, br, 0, Math.PI * 2);
					ctx.stroke();
				}
			}
			ctx.globalCompositeOperation = "source-over";
			// línea de la superficie
			if (st.level < 0.985) {
				ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
				ctx.lineWidth = Math.max(ri * 0.03, 1);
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
		var shine = ctx.createRadialGradient(x - ri * 0.38, y - ri * 0.48, 0, x - ri * 0.38, y - ri * 0.48, ri * 0.55);
		shine.addColorStop(0, "rgba(255, 255, 255, 0.5)");
		shine.addColorStop(1, "rgba(255, 255, 255, 0)");
		ctx.fillStyle = shine;
		ctx.fillRect(x - ri, y - ri, 2 * ri, 2 * ri);
		ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
		ctx.lineWidth = ri * 0.06;
		ctx.beginPath();
		ctx.arc(x, y, ri * 0.86, Math.PI * 0.15, Math.PI * 0.45);
		ctx.stroke();
		ctx.restore();

		// aro dorado
		var metal = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
		metal.addColorStop(0, "#f6e2ac");
		metal.addColorStop(0.3, "#a17c3a");
		metal.addColorStop(0.5, "#ecd090");
		metal.addColorStop(0.75, "#6e4f1f");
		metal.addColorStop(1, "#d8b46c");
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
		ctx.fillStyle = "#ffffff";
		ctx.fillText(text, x, y + size * 0.04);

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
