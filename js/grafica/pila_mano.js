"use strict";

/*
 * PILA DE MANO (decisión del usuario, 21-dic-2026: la mano no tiene límite de cartas).
 *
 * Con Game.PILA_MANO_DESDE (15) o más cartas, la mano se dibuja como una pila: la carta actual, completa y algo ampliada, con dos cartas asomando
 * por cada lado de ella, un contador («23 cartas») y, en la mano propia, su posición («7 / 23»), su coste y los botones de orden. Con menos, la
 * mano es la de siempre. Este módulo solo pone la geometría y el dibujo; la carta actual de quien está en turno ES la carta elegida de main.js
 * (selectedCard): main.js la sincroniza en cada cuadro (actualizar) y es quien juega, sacrifica y arrastra.
 *
 * - Solo es VISTA: el orden por coste o valor no cambia la mano del motor (los índices de las acciones y el replay siguen siendo los de siempre).
 * - La mano que no se ve (rival) se dibuja boca abajo con su contador y nunca se lee: solo se usa su longitud (ni caras, ni textos, ni DOM).
 */
Game.PILA_MANO_DESDE = 15;

/** Duración (ms) del cambio entre la mano normal y la pila (con REDUCED_FX es inmediato). */
Game.PILA_MANO_MS = 220;

Game.PilaMano = (function() {
	var f = {p: 0, o: 0};         // 0 = mano normal, 1 = pila (entre medias, el cambio animado)
	var cur = {p: 0, o: 0};       // índice de mano de la carta actual de cada jugador
	var orden = "mano";           // vista de la mano propia: "mano" (la de siempre) | "coste" (de menor a mayor) | "valor" (valor de lado más alto primero)
	var ORDENES = [["mano", "Mano"], ["coste", "Coste"], ["valor", "Valor"]];
	var PASOS_VISIBLES = 2;       // cartas que asoman a cada lado de la actual

	var api = {};
	/** Mano de un jugador (la pone main.js). */
	api.fuente = function() { return []; };
	/** Índice de mano de la carta que la Pista sugiere, o -1 (la pone main.js). */
	api.sugerida = function() { return -1; };

	function k(owner) { return owner === Game.PLAYER ? "p" : "o"; }
	function lado(owner) { return Game.ladoDerecho(owner) ? 1 : -1; }
	function suave(t) { return t * t * (3 - 2 * t); }
	/** Cuánto más grandes (en casillas) son las cartas de la pila que las de la mano: en vertical, menos (la fila entra justa entre el tablero y el HUD). */
	function extra() { return Game.vertical ? 0.05 : 0.1; }
	function limitar(v, a, b) { return Math.max(a, Math.min(b, v)); }

	/** Si una mano de `len` cartas se muestra como pila. */
	api.activa = function(len) { return len >= Game.PILA_MANO_DESDE; };
	/** 0 = mano normal ... 1 = pila completa. */
	api.factor = function(owner) { return f[k(owner)]; };
	/** La pila está completa (no en transición): es cuando se recorre y se pulsa. */
	api.fija = function(owner) { return f[k(owner)] === 1; };
	api.orden = function() { return orden; };
	api.ordenes = ORDENES;

	/** Tamaño (en casillas) de las cartas de la mano de `owner`: algo mayor en la pila. */
	api.escalaDe = function(owner) {
		var t = f[k(owner)];
		return Game.HAND_CARD_SCALE + (t > 0 ? extra() * suave(t) : 0);
	};

	/** Geometría de la pila de `owner`: centro, separación entre cartas que asoman, eje en que se recorre y rectángulo que ocupa. */
	api.diseno = function(owner) {
		var L = Game.CARD_LENGTH, s = Game.HAND_CARD_SCALE + extra(), paso = L * 0.11, fuera = lado(owner) * L * Game.handOffset(false), v = !!Game.vertical;
		var x = jaws.width / 2 + (v ? 0 : fuera), y = jaws.height / 2 + (v ? fuera : 0);
		var perp = s * L / 2, along = perp + PASOS_VISIBLES * paso;
		return {x: x, y: y, s: s, L: L, paso: paso, eje: v ? "x" : "y", vertical: v, mitad: along,
			x0: x - (v ? along : perp), x1: x + (v ? along : perp), y0: y - (v ? perp : along), y1: y + (v ? perp : along)};
	};

	/** Si el punto está sobre la pila de `owner` (con un margen opcional en píxeles). */
	api.dentro = function(owner, x, y, margen) {
		var d = api.diseno(owner), m = margen || 0;
		return x >= d.x0 - m && x < d.x1 + m && y >= d.y0 - m && y < d.y1 + m;
	};

	function maxLado(c) { return Math.max.apply(null, c.ranks); }

	/** Índices de mano en el orden en que se recorre la pila. La mano que no se ve nunca se ordena (no se lee ninguna carta). */
	api.vista = function(owner, mano) {
		var v = [], i;
		mano = mano || api.fuente(owner);
		for (i = 0; i < mano.length; i++) v.push(i);
		if (orden === "mano" || !Game.isHandVisible(owner)) return v;
		v.sort(function(a, b) {
			var d = (orden === "coste") ? mano[a].mana - mano[b].mana : maxLado(mano[b]) - maxLado(mano[a]);
			return d || (a - b);
		});
		return v;
	};

	/** Índice de mano de la carta actual. */
	api.actual = function(owner) { return cur[k(owner)]; };
	/** Posición (0...n-1) de la carta actual en el orden de la pila. */
	api.posicion = function(owner) { return api.vista(owner).indexOf(cur[k(owner)]); };

	/** Pone la carta actual (índice de mano). */
	api.fijar = function(owner, indice) {
		var n = api.fuente(owner).length;
		cur[k(owner)] = limitar(indice, 0, Math.max(n - 1, 0));
	};

	/** Índice de mano de la carta que queda `delta` puestos más allá de la actual (con vuelta al otro extremo si `envolver`), o -1. */
	api.destino = function(owner, delta, envolver) {
		var v = api.vista(owner), n = v.length, j;
		if (n === 0) return -1;
		j = v.indexOf(cur[k(owner)]) + delta;
		j = envolver ? ((j % n) + n) % n : limitar(j, 0, n - 1);
		return v[j];
	};

	/** Cambia el orden de la vista ("mano" | "coste" | "valor"); false si no existe. */
	api.ordenar = function(id) {
		for (var i = 0; i < ORDENES.length; i++)
			if (ORDENES[i][0] === id) { orden = id; return true; }
		return false;
	};
	api.ciclarOrden = function() {
		for (var i = 0; i < ORDENES.length; i++)
			if (ORDENES[i][0] === orden) { orden = ORDENES[(i + 1) % ORDENES.length][0]; return orden; }
		orden = "mano";
		return orden;
	};

	api.reiniciar = function() { f.p = f.o = 0; cur.p = cur.o = 0; orden = "mano"; };

	/**
	 * Cada cuadro: avanza el cambio mano <-> pila y sincroniza la carta actual. `longitudes` = {p, o} (cartas en cada mano); `turno` = de quien es el
	 * turno; `elegida` = la carta elegida de la persona en turno (o -1 si no juega una persona). @return {bool} true si algo cambió (hay que redibujar)
	 */
	api.actualizar = function(delta, longitudes, turno, elegida) {
		var cambio = false, reducido = !!(Game.settings && Game.settings.REDUCED_FX), owners = [Game.PLAYER, Game.OPPONENT], i, o, key, meta, antes, len;
		for (i = 0; i < owners.length; i++) {
			o = owners[i]; key = k(o); len = longitudes[key];
			meta = api.activa(len) ? 1 : 0;
			antes = f[key];
			if (reducido) f[key] = meta;
			else if (antes < meta) f[key] = Math.min(meta, antes + delta / Game.PILA_MANO_MS);
			else if (antes > meta) f[key] = Math.max(meta, antes - delta / Game.PILA_MANO_MS);
			if (f[key] !== antes) cambio = true;
			if (o === turno && elegida >= 0) cur[key] = limitar(elegida, 0, Math.max(len - 1, 0));
			else cur[key] = limitar(cur[key], 0, Math.max(len - 1, 0));
		}
		return cambio;
	};

	/** Centro de la carta `pos` de la mano en la pila: la actual en el centro; las demás asoman hasta PASOS_VISIBLES puestos a cada lado. */
	function posPila(owner, pos, selected) {
		var d = api.diseno(owner), mano = api.fuente(owner), off = 0, v, c;
		if (!selected && pos < mano.length && pos !== cur[k(owner)]) {
			v = api.vista(owner, mano);
			c = v.indexOf(cur[k(owner)]);
			off = limitar(v.indexOf(pos) - c, -PASOS_VISIBLES, PASOS_VISIBLES);
		}
		return {x: d.x + (d.eje === "x" ? off * d.paso : 0), y: d.y + (d.eje === "y" ? off * d.paso : 0)};
	}

	/** Mezcla la posición de la mano normal `p` con la de la pila según el avance del cambio (lo llama Game.handPos). */
	api.mezclar = function(owner, pos, selected, p) {
		var t = suave(f[k(owner)]), q = posPila(owner, pos, selected);
		return {x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t};
	};

	/** Índice de mano de la carta bajo un punto de la pila completa, o -1 (la actual manda; las que asoman, solo en su franja). */
	api.cartaEn = function(owner, x, y) {
		var d = api.diseno(owner), v = api.vista(owner), c = v.indexOf(cur[k(owner)]), mitad = d.s * d.L / 2, orden5 = [0, -1, 1, -2, 2], i, j, ox, oy;
		if (c < 0) return -1;
		for (i = 0; i < orden5.length; i++) {
			j = c + orden5[i];
			if (j < 0 || j >= v.length) continue;
			ox = d.x + (d.eje === "x" ? orden5[i] * d.paso : 0);
			oy = d.y + (d.eje === "y" ? orden5[i] * d.paso : 0);
			if (x >= ox - mitad && x < ox + mitad && y >= oy - mitad && y < oy + mitad) return v[j];
		}
		return -1;
	};

	// ------------------------------------------------------------ botones y rótulos

	function tamLetra(L) { return Math.max(L * 0.1, 11); }

	/** Botones de la pila de `owner` (solo la mano que se ve): [{id, txt, x, y, w, h, activo}] con el centro de cada uno. */
	api.botones = function(owner) {
		var d = api.diseno(owner), L = d.L, lista = [], i, w, h, g, sug;
		if (!Game.isHandVisible(owner)) return lista;
		sug = (owner === Game.PLAYER) ? api.sugerida() : -1;
		if (d.vertical) {
			g = Math.max(L * 0.02, 2); w = L * 0.5; h = Math.min(Math.max(L * 0.27, 24), (d.y1 - d.y0 - 2 * g) / 3);   // los tres caben en la altura de la pila
			var wa = Math.max(L * 0.28, 26), ha = Math.max(L * 0.5, 40);   // ◀ ▶ a los lados de la pila (el dedo no puede deslizar sobre la carta: arrastra la carta)
			lista.push({id: "ant", txt: "\u25C0", x: d.x0 - L * 0.06 - wa / 2, y: d.y, w: wa, h: ha, activo: false});
			lista.push({id: "sig", txt: "\u25B6", x: d.x1 + L * 0.06 + wa / 2, y: d.y, w: wa, h: ha, activo: false});
			var x0 = d.x1 + L * 0.12 + wa + w / 2, y0 = d.y - (3 * h + 2 * g) / 2 + h / 2;
			for (i = 0; i < ORDENES.length; i++)
				lista.push({id: ORDENES[i][0], txt: ORDENES[i][1], x: x0, y: y0 + i * (h + g), w: w, h: h, activo: orden === ORDENES[i][0]});
			if (sug >= 0 && sug !== cur[k(owner)])
				lista.push({id: "sugerida", txt: "Pista", x: x0 + w / 2 + g * 2 + L * 0.22, y: d.y, w: L * 0.44, h: h, activo: false, pista: true});
		} else {
			g = Math.max(L * 0.02, 2); w = (L * 0.72 - 2 * g) / 3; h = Math.max(L * 0.15, 22);
			var yb = d.y1 + tamLetra(L) * 3.7 + h / 2, wa = Math.max(L * 0.17, 24);   // ▲ ▼ a los lados de la línea «7 / 23»
			lista.push({id: "ant", txt: "\u25B2", x: d.x - L * 0.34, y: d.y1 + tamLetra(L) * 0.9, w: wa, h: h, activo: false});
			lista.push({id: "sig", txt: "\u25BC", x: d.x + L * 0.34, y: d.y1 + tamLetra(L) * 0.9, w: wa, h: h, activo: false});
			for (i = 0; i < ORDENES.length; i++)
				lista.push({id: ORDENES[i][0], txt: ORDENES[i][1], x: d.x + (i - 1) * (w + g), y: yb, w: w, h: h, activo: orden === ORDENES[i][0]});
			if (sug >= 0 && sug !== cur[k(owner)])
				lista.push({id: "sugerida", txt: "Carta sugerida", x: d.x, y: yb + h + g, w: L * 0.72, h: h, activo: false, pista: true});
		}
		return lista;
	};

	/** Id del botón de la pila de `owner` bajo un punto, o null. */
	api.botonEn = function(owner, x, y) {
		if (!api.fija(owner)) return null;
		var b = api.botones(owner), i;
		for (i = 0; i < b.length; i++)
			if (x >= b[i].x - b[i].w / 2 && x < b[i].x + b[i].w / 2 && y >= b[i].y - b[i].h / 2 && y < b[i].y + b[i].h / 2) return b[i].id;
		return null;
	};

	function boton(ctx, b, size) {
		ctx.beginPath();
		if (ctx.roundRect) ctx.roundRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h * 0.3); else ctx.rect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
		ctx.fillStyle = b.pista ? "rgba(70, 52, 12, 0.92)" : (b.activo ? "rgba(88, 66, 22, 0.95)" : "rgba(14, 16, 28, 0.82)");
		ctx.fill();
		ctx.lineWidth = Math.max(b.h * 0.07, 1);
		ctx.strokeStyle = (b.activo || b.pista) ? "#e9c98a" : "rgba(233, 201, 138, 0.38)";
		ctx.stroke();
		ctx.fillStyle = (b.activo || b.pista) ? "#fff0c4" : "#c9c2b0";
		ctx.font = (b.activo ? "bold " : "") + size * 0.85 + "px 'Open Sans Light', sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(b.txt, b.x, b.y + size * 0.03, b.w * 0.92);
	}

	/** Rótulos de la pila: contador siempre; posición, coste y botones solo si la mano se ve. */
	function rotulos(owner, mano, d) {
		var ctx = jaws.context, L = d.L, size = tamLetra(L), visible = Game.isHandVisible(owner), lineas = [{t: mano.length + " cartas", c: "#f3e7c9", b: true}], i, c, pos, mana, sin;
		if (visible && mano[cur[k(owner)]]) {
			c = mano[cur[k(owner)]];
			pos = api.posicion(owner) + 1;
			mana = (owner === Game.PLAYER) ? Game.playerManaNow : Game.opponentManaNow;
			sin = Game.settings.HELP_MANA === true && mana !== undefined && c.mana >= mana;   // la misma regla que el coste en rojo de la carta
			lineas.push({t: pos + " / " + mano.length, c: "#e9c98a", b: false});
			lineas.push({t: "Coste " + c.mana + (sin ? " (no alcanza)" : ""), c: sin ? "#ff7a6a" : "#9fc4ff", b: sin});
		}
		ctx.save();
		ctx.textBaseline = "middle";
		for (i = 0; i < lineas.length; i++) {
			ctx.font = (lineas[i].b ? "bold " : "") + size * (i === 0 ? 1.1 : 1) + "px 'Open Sans Light', sans-serif";
			ctx.fillStyle = lineas[i].c;
			ctx.lineWidth = Math.max(size * 0.16, 2);
			ctx.strokeStyle = "rgba(6, 6, 12, 0.85)";
			var tx, ty;
			if (d.vertical) {   // a la izquierda de la pila, alineado a la derecha
				ctx.textAlign = "right";
				tx = d.x0 - L * 0.12 - Math.max(L * 0.28, 26);
				ty = d.y + (i - (lineas.length - 1) / 2) * size * 1.35;
			} else {            // contador encima; posición y coste debajo
				ctx.textAlign = "center";
				tx = d.x;
				ty = (i === 0) ? d.y0 - size * 1.0 : d.y1 + size * (0.9 + (i - 1) * 1.4);
			}
			var ancho = d.vertical ? L * 1.3 : L * 0.72;   // en la columna el texto se encoge hasta caber
			ctx.strokeText(lineas[i].t, tx, ty, ancho);
			ctx.fillText(lineas[i].t, tx, ty, ancho);
		}
		if (visible) {
			var b = api.botones(owner);
			for (i = 0; i < b.length; i++) boton(ctx, b[i], size);
		}
		ctx.restore();
	}

	/**
	 * Dibuja una mano que está (o va a estar) en pila. @return {bool} true si la dibujó (pila completa); false = que la dibuje la mano normal
	 * (sin pila, o en pleno cambio, cuando las cartas se desplazan por sus posiciones mezcladas).
	 */
	api.dibujarMano = function(mano, selectedIndex, skipIndex) {
		if (mano.length === 0) return false;
		var owner = mano[0].owner;
		if (!api.fija(owner) || !api.activa(mano.length)) return false;
		var v = api.vista(owner, mano), c = v.indexOf(cur[k(owner)]), orden5 = [-2, 2, -1, 1, 0], i, j, indice;
		if (c < 0) return false;
		for (i = 0; i < orden5.length; i++) {
			j = c + orden5[i];
			if (j < 0 || j >= v.length) continue;
			indice = v[j];
			if (indice !== skipIndex) mano[indice].drawInHand(indice, orden5[i] === 0, mano.length);
		}
		rotulos(owner, mano, api.diseno(owner));
		return true;
	};

	return api;
})();
