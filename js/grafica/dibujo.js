"use strict";

/**
 * Funciones de dibujo de la capa gráfica que no dependen del estado de la partida (26-nov-2026: salieron de js/juego/main.js).
 * Reciben todo por parámetro y dibujan en jaws.context. main.js las usa con alias locales (var drawHand = Game.Draw.drawHand).
 */
Game.Draw = (function() {
	/** Size (in card lengths) of the counter captions. */
	var COUNTER_CAPTION_SIZE = 0.055;
	var COUNTER_CAPTION_LINE = 0.11;
	/** Size of the small labels below the piles ("Mazo", "Cementerio"), in card lengths. */
	var PILE_LABEL_SIZE = 0.058;

	/** Preview on the board (below the cards): the target cell, the cards it would capture and the line. */
	function drawPreviewCells(v) {
		var ctx = jaws.context, L = Game.CARD_LENGTH, t = Date.now() / 1000;
		var mine = (v.owner === Game.PLAYER) ? "90,160,255" : "255,100,95";
		var pulse = 0.65 + 0.35 * Math.sin(t * 5);
		ctx.save();
		// the cells of the line it would make: golden frame
		for (var i = 0; i < v.lineCells.length; i++) {
			var lx = Game.cellX(v.lineCells[i]), ly = Game.cellY(v.lineCells[i]);
			ctx.fillStyle = "rgba(255, 220, 110, " + (0.18 * pulse) + ")";
			Game.FX.cellPath(ctx, v.lineCells[i]);
			ctx.fill();
		}
		// target cell
		var x = Game.cellX(v.position), y = Game.cellY(v.position);
		ctx.fillStyle = v.losesByMana ? "rgba(255, 60, 50, 0.28)" : "rgba(" + mine + ", 0.22)";
		Game.FX.cellPath(ctx, v.position);
		ctx.fill();
		ctx.restore();
	}

	function drawArrow(ctx, x0, y0, x1, y1, L, fill, glow) {
		var a = Math.atan2(y1 - y0, x1 - x0), hl = L * 0.09;
		ctx.save();
		ctx.strokeStyle = fill;
		ctx.fillStyle = fill;
		ctx.lineWidth = L * 0.03;
		ctx.lineCap = "round";
		ctx.shadowColor = glow;
		ctx.shadowBlur = L * 0.08;
		ctx.beginPath();
		ctx.moveTo(x0, y0);
		ctx.lineTo(x1 - Math.cos(a) * hl * 0.6, y1 - Math.sin(a) * hl * 0.6);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(x1, y1);
		ctx.lineTo(x1 - Math.cos(a - 0.5) * hl, y1 - Math.sin(a - 0.5) * hl);
		ctx.lineTo(x1 - Math.cos(a + 0.5) * hl, y1 - Math.sin(a + 0.5) * hl);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}

	/**
	 * Splits text into lines that fit a width (breaks very long words).
	 */
	function wrapText(ctx, str, maxWidth) {
		var lines = [];
		var paragraphs = String(str).split("\n");
		for (var p = 0; p < paragraphs.length; p++) {
			var words = paragraphs[p].split(/\s+/);
			var line = "";
			for (var w = 0; w < words.length; w++) {
				var word = words[w];
				if (word === "")
					continue;
				// break words wider than the box
				while (ctx.measureText(word).width > maxWidth && word.length > 1) {
					var cut = word.length - 1;
					while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > maxWidth)
						cut--;
					if (line) { lines.push(line); line = ""; }
					lines.push(word.slice(0, cut));
					word = word.slice(cut);
				}
				var test = line ? line + " " + word : word;
				if (line && ctx.measureText(test).width > maxWidth) {
					lines.push(line);
					line = word;
				} else
					line = test;
			}
			lines.push(line);
		}
		return lines;
	}

	/**
	 * Draws a counter (big number with a small caption below it).
	 */
	function drawCounter(value, x, y, size, captions, colorTop, colorBottom, maxWidth) {
		var ctx = jaws.context;
		ctx.save();
		ctx.font = "italic bold " + size + "px 'Open Sans Light', sans-serif";
		// numbers with more digits (or negative) get smaller so that they fit their half of the column
		if (maxWidth !== undefined) {
			var textWidth = ctx.measureText(String(value)).width * 1.12;  // italic leans out a little
			if (textWidth > maxWidth) {
				size = size * maxWidth / textWidth;
				ctx.font = "italic bold " + size + "px 'Open Sans Light', sans-serif";
			}
		}
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		var gradient = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
		gradient.addColorStop(0, colorTop);
		gradient.addColorStop(1, colorBottom);
		ctx.lineJoin = "round";
		ctx.lineWidth = size * 0.08;
		ctx.strokeStyle = "#0b0d18";
		ctx.strokeText(value, x, y);
		ctx.fillStyle = gradient;
		ctx.fillText(value, x, y);

		// caption below the number
		ctx.font = (Game.CARD_LENGTH * COUNTER_CAPTION_SIZE) + "px 'Open Sans Light', sans-serif";
		ctx.lineWidth = 0;
		ctx.fillStyle = "#FFFFFF";
		for (var i = 0; i < captions.length; i++)
			ctx.fillText(captions[i], x, y + size * 0.62 + i * Game.CARD_LENGTH * COUNTER_CAPTION_LINE);
		ctx.restore();
	}

	/**
	 * Draws a pile of cards (graveyard): the last card face up, with the number of cards below.
	 * An empty pile is drawn as a dashed outline. Click it to see the list.
	 */
	function drawCardPile(top, count, cx, cy, scale, title, labelWidth) {
		var L = Game.CARD_LENGTH;
		var ctx = jaws.context;
		var size = L * scale * 0.92;
		var x = cx - size / 2, y = cy - size / 2;
		ctx.save();
		if (top === undefined) {
			ctx.setLineDash([L * 0.03, L * 0.03]);
			ctx.lineWidth = Math.max(L * 0.01, 1);
			ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
			ctx.strokeRect(x, y, size, size);
		} else {
			// the cards below (up to 2), a little lower and to the right
			for (var k = Math.min(count - 1, 2); k > 0; k--) {
				var o = k * L * 0.025;
				ctx.fillStyle = "#2a2d3a";
				ctx.fillRect(x + o, y + o, size, size);
				ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
				ctx.lineWidth = 1;
				ctx.strokeRect(x + o, y + o, size, size);
			}
			top.draw(cx - (L * scale / 2), cy - (L * scale / 2), scale);
		}
		ctx.restore();

		// label below
		ctx.save();
		var fontSize = Math.max(L * PILE_LABEL_SIZE, 8);
		ctx.font = fontSize + "px 'Open Sans Light', sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
		ctx.fillText(title + " (" + count + ")", cx, cy + size / 2 + L * 0.075, labelWidth);
		ctx.restore();
	}

	/**
	 * Draws the deck ("Mazo") of a player: face-down cards and the number left.
	 * When the player in turn can take an extra card, it glows (click it to take one).
	 */
	function drawDeckPile(count, s, glow) {
		var L = Game.CARD_LENGTH;
		var ctx = jaws.context;
		var cx = s.deckX, cy = s.deckY, scale = s.pileScale;
		var size = L * scale * 0.92;
		var x = cx - size / 2, y = cy - size / 2;
		ctx.save();
		if (count < 1) {
			ctx.setLineDash([L * 0.03, L * 0.03]);
			ctx.lineWidth = Math.max(L * 0.01, 1);
			ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
			ctx.strokeRect(x, y, size, size);
		} else {
			if (glow) {
				ctx.shadowColor = "rgba(255, 230, 140, 0.9)";
				ctx.shadowBlur = L * 0.12;
				ctx.fillStyle = "rgba(255, 230, 140, 0.35)";
				ctx.fillRect(x - L * 0.02, y - L * 0.02, size + L * 0.04 + L * 0.05, size + L * 0.04 + L * 0.05);
				ctx.shadowBlur = 0;
			}
			for (var k = Math.min(count - 1, 2); k > 0; k--) {
				var o = k * L * 0.025;
				ctx.fillStyle = "#2a2d3a";
				ctx.fillRect(x + o, y + o, size, size);
				ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
				ctx.lineWidth = 1;
				ctx.strokeRect(x + o, y + o, size, size);
			}
			Card.drawBack(cx, cy, scale);
		}
		ctx.restore();

		ctx.save();
		ctx.font = Math.max(L * PILE_LABEL_SIZE, 8) + "px 'Open Sans Light', sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillStyle = glow ? "#ffe68c" : "rgba(255, 255, 255, 0.8)";
		ctx.fillText("Mazo (" + count + ")", cx, cy + size / 2 + L * 0.075, s.labelWidth);
		ctx.restore();
	}

	/**
	 * Draws a hand. The selected card is drawn last, on top of the others, so it can be seen completely.
	 */
	function drawHand(hand, selectedIndex, skipIndex) {
		var len = hand.length;
		if (Game.PilaMano && Game.PilaMano.dibujarMano(hand, selectedIndex, skipIndex))   // mano de 15 o más cartas: pila (js/grafica/pila_mano.js)
			return;
		for (var i = 0; i < len; i++) {
			if (i !== selectedIndex && i !== skipIndex)
				hand[i].drawInHand(i, false, len);
		}
		if (selectedIndex >= 0 && selectedIndex < len && selectedIndex !== skipIndex)
			hand[selectedIndex].drawInHand(selectedIndex, true, len);
	}

	/**
	 * Draws the "aura" badge: a small golden circle with the infinity sign (a continuous ability).
	 */
	function drawAuraBadge(cx, cy, r, extra) {
		var ctx = jaws.context;
		ctx.save();
		var w = extra ? r * 2.9 : r * 2;
		ctx.fillStyle = "rgba(40, 28, 70, 0.92)";
		ctx.strokeStyle = "#ffe68c";
		ctx.lineWidth = Math.max(r * 0.16, 1.2);
		ctx.beginPath();
		if (ctx.roundRect)
			ctx.roundRect(cx - w / 2, cy - r, w, r * 2, r);
		else
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = "#ffe68c";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.font = "bold " + (r * 1.45) + "px sans-serif";
		ctx.fillText("∞" + (extra ? " " + extra : ""), cx, cy + r * 0.05);
		ctx.restore();
	}

	/**
	 * Draws the countdown badge of an ability that lasts a number of turns ("turnos" in the deck files):
	 * the turns left, inside a ring that empties; it turns red in its last turn.
	 */
	function drawTurnsBadge(cx, cy, r, left, total) {
		var ctx = jaws.context;
		var last = (left <= 1);
		var color = last ? "#ff7a6a" : "#8fe3ff";
		ctx.save();
		ctx.fillStyle = "rgba(16, 22, 44, 0.94)";
		ctx.beginPath();
		ctx.arc(cx, cy, r, 0, Math.PI * 2);
		ctx.fill();
		ctx.lineWidth = Math.max(r * 0.2, 1.5);
		ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
		ctx.stroke();
		// the ring: the part of the turns that is left
		var part = Math.max(Math.min(left / Math.max(total, 1), 1), 0);
		ctx.strokeStyle = color;
		ctx.lineCap = "round";
		if (last) {
			ctx.shadowColor = color;
			ctx.shadowBlur = r * (0.5 + 0.4 * Math.sin(Date.now() / 160));
		}
		ctx.beginPath();
		ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part);
		ctx.stroke();
		ctx.shadowBlur = 0;
		ctx.fillStyle = color;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.font = "bold " + (r * (left > 9 ? 1.0 : 1.3)) + "px 'Open Sans Light', sans-serif";
		ctx.fillText(String(left), cx, cy + r * 0.06);
		ctx.restore();
	}

	return {COUNTER_CAPTION_SIZE: COUNTER_CAPTION_SIZE, COUNTER_CAPTION_LINE: COUNTER_CAPTION_LINE, PILE_LABEL_SIZE: PILE_LABEL_SIZE, drawPreviewCells: drawPreviewCells, drawArrow: drawArrow, wrapText: wrapText, drawCounter: drawCounter, drawCardPile: drawCardPile, drawDeckPile: drawDeckPile, drawHand: drawHand, drawAuraBadge: drawAuraBadge, drawTurnsBadge: drawTurnsBadge};
})();
