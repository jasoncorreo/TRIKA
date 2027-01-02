"use strict";

/**
 * LA GUÍA (se llama Game.GUIDE_NAME): lechuza de campanario de cristal, pintada (img/ulu; diseño de Yei del 1-ene-2027: plumas curvas, gema y bandas en las patas; las imágenes salen de tools/arte/chatgpt/ulu.js).
 * La usan el globo de Aprende TRIKA (js/juego/tutorial.js), los Consejos (js/interfaz/consejos.js), la ficha del mapa y la novela de la Aventura.
 * Game.Trika.svg(gesto, mano): mano "cerrada" = violeta oscuro y plata vieja (Aventura); gesto = "habla" | "celebra" (alas arriba, brillo) | "duda" (cabeza ladeada).
 * adorno = id de lo que lleva puesto (js/grafica/adornos.js); sin él, el comprado en la Aventura, y solo con la cara de «habla» o «duda».
 * Vive con CSS (styles.css, «.trika»): respira, parpadea y, dentro de algo con la clase «habla», mueve el pico. Quieta con REDUCED_FX.
 * Game.Trika.sello(bloque): insignia de lección superada (medallón dorado con una estrella de cristal; el color cambia con el bloque).
 */
Game.Trika = {
	GESTOS: ["habla", "celebra", "duda"],
	_n: 0,

	/** Dónde va cada imagen en un marco de 100 x 112: [archivo, x, y, ancho, alto]. Las caras de «habla» comparten postura y se encienden encima. */
	/** Contorno del ala levantada en «duda», en unidades del dibujo. */
	ALA_DUDA: {azul: "M52 37 46 37.4 40 38.6 33 41.5 27 46 18 58 18 76 42 66 43.6 50 47 43.6Z", violeta: "M52 40.6 46 41 40 42 33 45 27 49.5 18 61 18 79 42 69 43.6 53.4 47 47Z"},
	ARTE: {
		azul: {
			habla: ["img/ulu/azul_habla.webp", 18.7, 0, 62.7, 112],
			canta: ["img/ulu/azul_canta.webp", 18.7, 0, 62.7, 112],
			parpadea: ["img/ulu/azul_parpadea.webp", 18.7, 0, 62.7, 112],
			celebra: ["img/ulu/azul_celebra.webp", 5.1, 4.6, 90.4, 107.4],
			duda: ["img/ulu/azul_duda.webp", 20.5, 1.3, 57.9, 110.7]
		},
		violeta: {
			habla: ["img/ulu/violeta_habla.webp", 19.4, 0, 61.1, 112],
			canta: ["img/ulu/violeta_canta.webp", 19.4, 0, 61.1, 112],
			parpadea: ["img/ulu/violeta_parpadea.webp", 19.4, 0, 61.1, 112],
			celebra: ["img/ulu/violeta_celebra.webp", 6, 7.2, 87.6, 104.8],
			duda: ["img/ulu/violeta_duda.webp", 21.2, 5.8, 56, 106.2]
		}
	},

	/** SVG de la lechuza (viewBox 0 0 100 112). Cada llamada usa ids propios: dos figuras en la página no se pisan los degradados. */
	svg: function(gesto, mano, adorno) {
		var l, G = Game.Trika, g = (gesto === "celebra" || gesto === "duda") ? gesto : "habla", id = "tk" + (++G._n), o = [], color = mano === "cerrada" ? "violeta" : "azul", A = G.ARTE[color];
		var brillo = color === "violeta" ? "#d9dcf6" : "#ffe9a8", metal = color === "violeta" ? "#c9cede" : "#e9c98a";
		var pinta = function(cual, clase) {
			var a = A[cual];
			return a ? "<image class=\"" + clase + "\" href=\"" + a[0] + "\" x=\"" + a[1] + "\" y=\"" + a[2] + "\" width=\"" + a[3] + "\" height=\"" + a[4] + "\" preserveAspectRatio=\"none\"/>" : "";
		};
		o.push("<svg class=\"trika trika-" + g + " trika-" + color + (Game.settings && Game.settings.REDUCED_FX ? " trika-quieta" : "") + "\" viewBox=\"0 0 100 112\" role=\"img\" aria-label=\"" + Game.GUIDE_NAME + ", la lechuza\" focusable=\"false\">",
			"<defs><radialGradient id=\"" + id + "c\" cx=\"0.5\" cy=\"0.5\" r=\"0.5\"><stop offset=\"0\" stop-color=\"" + brillo + "\" stop-opacity=\"0.8\"/><stop offset=\"1\" stop-color=\"" + brillo + "\" stop-opacity=\"0\"/></radialGradient></defs>");
		if (g === "celebra") o.push("<circle cx=\"50\" cy=\"56\" r=\"60\" fill=\"url(#" + id + "c)\" class=\"trika-brillo\"/>");
		o.push("<g class=\"trika-cuerpo\">");
		if (g === "habla") o.push(pinta("habla", "trika-cara"), pinta("canta", "trika-canta"), pinta("parpadea", "trika-parpadea"), Game.Adornos ? Game.Adornos.ulu(adorno) : "");
		else if (A[g]) {
			l = Game.Adornos ? Game.Adornos.ulu(adorno, color, g) : "";
			o.push(pinta(g, "trika-cara"), l);
			// la bufanda pasa por detrás del ala con la que se tapa el pico
			if (g === "duda" && /ulu_bufanda/.test(l)) o.push("<clipPath id=\"" + id + "a\"><path d=\"" + G.ALA_DUDA[color] + "\"/></clipPath><g clip-path=\"url(#" + id + "a)\">" + pinta(g, "trika-ala") + "</g>");
		}
		else o.push("<g transform=\"" + (g === "duda" ? "rotate(-9 50 90)" : "translate(0 -4)") + "\">" + pinta("habla", "trika-cara") + "</g>");
		o.push("</g>");
		if (g === "duda") o.push("<text x=\"90\" y=\"20\" font-size=\"24\" font-weight=\"700\" fill=\"" + metal + "\" stroke=\"#10131f\" stroke-width=\"0.8\" font-family=\"Georgia, serif\" text-anchor=\"middle\">?</text>");
		if (g === "celebra") {
			var estrella = function(x, y, s) { return "<path d=\"M" + x + " " + (y - s) + " L" + (x + s * 0.28) + " " + (y - s * 0.28) + " L" + (x + s) + " " + y + " L" + (x + s * 0.28) + " " + (y + s * 0.28) + " L" + x + " " + (y + s) + " L" + (x - s * 0.28) + " " + (y + s * 0.28) + " L" + (x - s) + " " + y + " L" + (x - s * 0.28) + " " + (y - s * 0.28) + " Z\" fill=\"" + brillo + "\" class=\"trika-chispa\"/>"; };
			o.push(estrella(6, 4, 8), estrella(95, 2, 6), estrella(99, 60, 5), estrella(2, 66, 4));
		}
		o.push("</svg>");
		return o.join("");
	},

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
