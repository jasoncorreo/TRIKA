"use strict";

/**
 * LA GUÍA (17-dic-2026; se llama Game.GUIDE_NAME): una pequeña lechuza astral de cristal azul con bordes dorados, dibujado por código (SVG en línea, sin imágenes).
 * La usan el globo de Aprende TRIKA (js/juego/tutorial.js) y los Consejos de las partidas (js/interfaz/consejos.js).
 * Game.Trika.svg(gesto, mano): mano "cerrada" = cristal violeta y bordes de plata (Aventura); gesto = "habla" (ojos abiertos) | "celebra" (alas arriba, brillo) | "duda" (cabeza ladeada).
 * Game.Trika.sello(bloque): insignia de lección superada (medallón dorado con una estrella de cristal; el color cambia con el bloque).
 */
Game.Trika = {
	GESTOS: ["habla", "celebra", "duda"],
	_n: 0,

	/** SVG de la lechuza (viewBox 0 0 100 112). Cada llamada usa ids propios: dos figuras en la página no se pisan los degradados. */
	svg: function(gesto, mano) {
		var G = Game.Trika, g = (gesto === "celebra" || gesto === "duda") ? gesto : "habla", id = "tk" + (++G._n), o = [];
		var oro = "#e9c98a", oroOsc = "#b8903f", p = function(pts) { return pts.join(" "); };
		o.push("<svg class=\"trika trika-" + g + "\" viewBox=\"0 0 100 112\" role=\"img\" aria-label=\"" + Game.GUIDE_NAME + ", la lechuza\" focusable=\"false\">");
		o.push("<defs>",
			"<linearGradient id=\"" + id + "c\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#7cc0ff\"/><stop offset=\"0.55\" stop-color=\"#3f7fe0\"/><stop offset=\"1\" stop-color=\"#1b3a86\"/></linearGradient>",
			"<linearGradient id=\"" + id + "o\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#f6e7b8\"/><stop offset=\"1\" stop-color=\"" + oroOsc + "\"/></linearGradient>",
			"<radialGradient id=\"" + id + "b\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\"><stop offset=\"0\" stop-color=\"#ffe9a8\" stop-opacity=\"0.85\"/><stop offset=\"1\" stop-color=\"#ffe9a8\" stop-opacity=\"0\"/></radialGradient>",
			"</defs>");
		if (g === "celebra") o.push("<circle cx=\"50\" cy=\"56\" r=\"54\" fill=\"url(#" + id + "b)\" class=\"trika-brillo\"/>");
		o.push("<g" + (g === "duda" ? " transform=\"rotate(-11 50 70)\"" : "") + ">");
		// alas (detrás del cuerpo); en «celebra» suben
		var alaI = p(["24,48", "9,66", "13,86", "27,78", "31,60"]), alaD = p(["76,48", "91,66", "87,86", "73,78", "69,60"]);
		o.push("<g transform=\"" + (g === "celebra" ? "rotate(138 24 48)" : "rotate(0)") + "\"><polygon points=\"" + alaI + "\" fill=\"#2c5cbd\" stroke=\"" + oro + "\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>",
			"<polygon points=\"24,48 9,66 22,64\" fill=\"#5ea6ff\" opacity=\"0.75\"/><polygon points=\"22,64 13,86 27,78\" fill=\"#173a86\" opacity=\"0.6\"/></g>");
		o.push("<g transform=\"" + (g === "celebra" ? "rotate(-138 76 48)" : "rotate(0)") + "\"><polygon points=\"" + alaD + "\" fill=\"#2c5cbd\" stroke=\"" + oro + "\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>",
			"<polygon points=\"76,48 91,66 78,64\" fill=\"#5ea6ff\" opacity=\"0.75\"/><polygon points=\"78,64 87,86 73,78\" fill=\"#173a86\" opacity=\"0.6\"/></g>");
		// plumas de las orejas
		o.push("<polygon points=\"" + p(["29,26", "20,6", "42,17"]) + "\" fill=\"#3a73d6\" stroke=\"" + oro + "\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/>");
		o.push("<polygon points=\"" + p(["71,26", "80,6", "58,17"]) + "\" fill=\"#3a73d6\" stroke=\"" + oro + "\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/>");
		// cuerpo de cristal facetado
		var cuerpo = p(["50,10", "70,20", "81,44", "77,76", "62,98", "50,103", "38,98", "23,76", "19,44", "30,20"]);
		o.push("<polygon points=\"" + cuerpo + "\" fill=\"url(#" + id + "c)\" stroke=\"" + oro + "\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/>");
		o.push("<polygon points=\"50,10 30,20 50,42\" fill=\"#fff\" opacity=\"0.22\"/>", "<polygon points=\"50,10 70,20 50,42\" fill=\"#fff\" opacity=\"0.08\"/>",
			"<polygon points=\"30,20 19,44 50,42\" fill=\"#fff\" opacity=\"0.14\"/>", "<polygon points=\"70,20 81,44 50,42\" fill=\"#000\" opacity=\"0.10\"/>",
			"<polygon points=\"19,44 23,76 50,60\" fill=\"#000\" opacity=\"0.10\"/>", "<polygon points=\"81,44 77,76 50,60\" fill=\"#000\" opacity=\"0.22\"/>");
		// pecho: cristal claro con plumas doradas
		o.push("<polygon points=\"" + p(["50,62", "37,76", "50,98", "63,76"]) + "\" fill=\"#a9d6ff\" opacity=\"0.8\"/>",
			"<polygon points=\"50,62 37,76 50,80\" fill=\"#fff\" opacity=\"0.35\"/>",
			"<path d=\"M40 82 L50 88 L60 82 M43 91 L50 96 L57 91\" fill=\"none\" stroke=\"" + oro + "\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>");
		// ojos
		if (g === "celebra") {
			o.push("<path d=\"M28 43 Q38 31 48 43\" fill=\"none\" stroke=\"" + oro + "\" stroke-width=\"3.4\" stroke-linecap=\"round\"/>",
				"<path d=\"M52 43 Q62 31 72 43\" fill=\"none\" stroke=\"" + oro + "\" stroke-width=\"3.4\" stroke-linecap=\"round\"/>");
		} else {
			var rd = (g === "duda") ? 8.6 : 11;
			o.push("<circle cx=\"37\" cy=\"42\" r=\"11.5\" fill=\"#0c1a3e\" stroke=\"url(#" + id + "o)\" stroke-width=\"2.6\"/>",
				"<circle cx=\"63\" cy=\"42\" r=\"" + (g === "duda" ? 9.5 : 11.5) + "\" fill=\"#0c1a3e\" stroke=\"url(#" + id + "o)\" stroke-width=\"2.6\"/>",
				"<circle cx=\"" + (g === "duda" ? 39 : 37) + "\" cy=\"" + (g === "duda" ? 40 : 42) + "\" r=\"6\" fill=\"#cfe9ff\"/>",
				"<circle cx=\"" + (g === "duda" ? 65 : 63) + "\" cy=\"" + (g === "duda" ? 40 : 42) + "\" r=\"" + (rd - 4.6) + "\" fill=\"#cfe9ff\"/>",
				"<circle cx=\"" + (g === "duda" ? 40 : 37) + "\" cy=\"" + (g === "duda" ? 40 : 42) + "\" r=\"2.8\" fill=\"#0c1a3e\"/>",
				"<circle cx=\"" + (g === "duda" ? 66 : 63) + "\" cy=\"" + (g === "duda" ? 40 : 42) + "\" r=\"2.4\" fill=\"#0c1a3e\"/>",
				"<circle cx=\"35\" cy=\"39\" r=\"1.6\" fill=\"#fff\"/><circle cx=\"61\" cy=\"39\" r=\"1.4\" fill=\"#fff\"/>");
			if (g === "duda") o.push("<path d=\"M52 27 L72 22\" stroke=\"" + oro + "\" stroke-width=\"2.4\" stroke-linecap=\"round\"/>");
		}
		// pico y patas
		o.push("<polygon points=\"" + p(["50,48", "43,56", "50,66", "57,56"]) + "\" fill=\"url(#" + id + "o)\" stroke=\"" + oroOsc + "\" stroke-width=\"1\" stroke-linejoin=\"round\"/>");
		o.push("<path d=\"M36 103 l-3 6 M36 103 l3 6 M36 103 l0 6 M64 103 l3 6 M64 103 l-3 6 M64 103 l0 6\" stroke=\"" + oro + "\" stroke-width=\"2.2\" stroke-linecap=\"round\" fill=\"none\"/>");
		o.push("</g>");
		if (g === "duda") o.push("<text x=\"84\" y=\"22\" font-size=\"22\" font-weight=\"700\" fill=\"" + oro + "\" font-family=\"Georgia, serif\" text-anchor=\"middle\">?</text>");
		if (g === "celebra") {
			var estrella = function(x, y, s) { return "<path d=\"M" + x + " " + (y - s) + " L" + (x + s * 0.28) + " " + (y - s * 0.28) + " L" + (x + s) + " " + y + " L" + (x + s * 0.28) + " " + (y + s * 0.28) + " L" + x + " " + (y + s) + " L" + (x - s * 0.28) + " " + (y + s * 0.28) + " L" + (x - s) + " " + y + " L" + (x - s * 0.28) + " " + (y - s * 0.28) + " Z\" fill=\"#fff3c4\" class=\"trika-chispa\"/>"; };
			o.push(estrella(12, 14, 8), estrella(90, 12, 6), estrella(94, 62, 5), estrella(6, 58, 4));
		}
		o.push("</svg>");
		o = o.join("");
		if (mano === "cerrada") for (var c in G.CERRADA) o = o.split(c).join(G.CERRADA[c]);
		return o;
	},
	/** Azul y oro → violeta y plata. */
	CERRADA: {"#7cc0ff": "#c79bff", "#3f7fe0": "#7443c4", "#1b3a86": "#361a66", "#2c5cbd": "#5a34a3", "#5ea6ff": "#a878f0", "#173a86": "#2f1660", "#3a73d6": "#6b40bd", "#a9d6ff": "#dcc4ff",
		"#e9c98a": "#b9bfcc", "#b8903f": "#767d8e", "#f6e7b8": "#e2e6ee"},

	/** Colores del sello por bloque (1-5): bronce, plata, oro, cobalto, carmesí. */
	COLORES_SELLO: ["#b9763c", "#aab4c8", "#e9c98a", "#6fb0ff", "#d96a5a"],

	/** Insignia de lección superada: medallón con una estrella de cristal y dos cintas (SVG propio). */
	sello: function(bloque) {
		var G = Game.Trika, b = Math.max(1, Math.min(5, Math.floor(Number(bloque)) || 1)), col = G.COLORES_SELLO[b - 1], id = "tks" + (++G._n), o = [];
		var estrella = [], i, a, r;
		for (i = 0; i < 16; i++) {   // estrella de 8 puntas
			a = -Math.PI / 2 + i * Math.PI / 8;
			r = (i % 2 === 0) ? 27 : 12;
			estrella.push((50 + r * Math.cos(a)).toFixed(1) + "," + (46 + r * Math.sin(a)).toFixed(1));
		}
		o.push("<svg class=\"sello sello-" + b + "\" viewBox=\"0 0 100 118\" role=\"img\" aria-label=\"Insignia\" focusable=\"false\">",
			"<defs><radialGradient id=\"" + id + "\" cx=\"0.4\" cy=\"0.35\" r=\"0.8\"><stop offset=\"0\" stop-color=\"#fff6d6\"/><stop offset=\"0.45\" stop-color=\"" + col + "\"/><stop offset=\"1\" stop-color=\"#5a4720\"/></radialGradient></defs>",
			"<polygon points=\"30,78 20,114 36,104 42,116 48,84\" fill=\"#243f86\" stroke=\"#e9c98a\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>",
			"<polygon points=\"70,78 80,114 64,104 58,116 52,84\" fill=\"#1a2e66\" stroke=\"#e9c98a\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>",
			"<circle cx=\"50\" cy=\"46\" r=\"42\" fill=\"url(#" + id + ")\" stroke=\"#f6e7b8\" stroke-width=\"2.6\"/>",
			"<circle cx=\"50\" cy=\"46\" r=\"34\" fill=\"#10204d\" stroke=\"" + col + "\" stroke-width=\"2\"/>",
			"<polygon points=\"" + estrella.join(" ") + "\" fill=\"" + col + "\" stroke=\"#fff3c4\" stroke-width=\"1.2\" stroke-linejoin=\"round\"/>",
			"<polygon points=\"50,19 55,38 50,46 45,38\" fill=\"#fff\" opacity=\"0.4\"/>",
			"<circle cx=\"50\" cy=\"46\" r=\"4\" fill=\"#fff3c4\"/>",
			"</svg>");
		return o.join("");
	}
};
