"use strict";

/**
 * MURALES (1-ene-2027): la cámara que recorre una pintura de pared en una escena de la Historia ([mirada: …] y [detalles: …]; docs/AVENTURA_PLAN.md). Solo la usa
 * js/interfaz/novela_ui.js. Una mirada es [x, y, z0, z1, p0, p1]: el punto de la pintura que queda en el centro (en %), cuánto se acerca al empezar y al acabar y,
 * con el teléfono de pie, de dónde a dónde la recorre de lado (sin p0 y p1, no se mueve de lado). [] = la pintura entera, para tocar un detalle.
 */
Game.Murales = {
	ANCHO: 1536, ALTO: 1024,
	/** De pie, lo más que se acerca: la pintura ya llena el alto y solo se ve una franja. */
	CERCA_DE_PIE: 1.35,

	entre: function(n, a, b) { return Math.max(a, Math.min(b, n)); },
	/** Sitio de la pintura en una pantalla de w × h: [izquierda, arriba, escala]. Nunca deja ver el borde; el punto mirado queda por encima del texto. */
	caja: function(w, h, x, y, z) {
		var M = Game.Murales, e = Math.max(w / M.ANCHO, h / M.ALTO) * z;
		return [M.entre(w / 2 - x / 100 * M.ANCHO * e, w - M.ANCHO * e, 0), M.entre(h * 0.4 - y / 100 * M.ALTO * e, h - M.ALTO * e, 0), e];
	},
	/** La pintura entera. De pie no cabe llenando la pantalla: se ve como una banda a lo ancho, para que se pueda tocar cualquier parte. */
	entera: function(w, h) {
		var M = Game.Murales, e;
		if (w >= h) return M.caja(w, h, 50, 40, 1);
		e = w / M.ANCHO * 1.11;
		return [(w - M.ANCHO * e) / 2, (h - M.ALTO * e) * 0.3, e];
	},
	/** Las dos tomas de una mirada: [cómo empieza, cómo acaba]. quieto («Reducir efectos»): una sola, sin recorrido. */
	tomas: function(m, w, h, quieto) {
		var M = Game.Murales, pie = h > w, a, b;
		if (!m.length) { a = M.entera(w, h); return [a, a]; }
		if (quieto) { b = M.caja(w, h, m[0], m[1], pie ? 1 : m[3]); return [b, b]; }
		if (!pie) return [M.caja(w, h, m[0], m[1], m[2]), M.caja(w, h, m[0], m[1], m[3])];
		return [M.caja(w, h, m[4] === undefined ? m[0] : m[4], m[1], 1), M.caja(w, h, m[5] === undefined ? m[0] : m[5], m[1], M.entre(m[3], 1.02, M.CERCA_DE_PIE))];
	},
	/** Rectángulo en pantalla de un detalle [x, y, ancho, alto] (en % de la pintura): [izquierda, arriba, ancho, alto]. */
	detalle: function(d, w, h) {
		var M = Game.Murales, c = M.entera(w, h), e = c[2] / 100;
		return [c[0] + d[0] * M.ANCHO * e, c[1] + d[1] * M.ALTO * e, d[2] * M.ANCHO * e, d[3] * M.ALTO * e].map(Math.round);
	},
	css: function(c) { return "translate(" + c[0].toFixed(1) + "px, " + c[1].toFixed(1) + "px) scale(" + c[2].toFixed(4) + ")"; },

	/** Coloca la pintura sin que se vea el salto. */
	saltar: function(img, c) { img.style.transition = "none"; img.style.transform = Game.Murales.css(c); img.getBoundingClientRect(); img.style.transition = ""; },
	/** Enseña una mirada en la capa de fondo. nueva = la capa acaba de estrenar pintura, y la cámara empieza en la primera toma; si no, sigue desde donde estaba. */
	mostrar: function(capa, m, nueva, quieto) {
		var M = Game.Murales, img = capa && capa.querySelector && capa.querySelector(".nv-mural"), t;
		if (!img) return;
		t = M.tomas(m, window.innerWidth, window.innerHeight, quieto);
		if (nueva || quieto || !m.length) M.saltar(img, t[0]);
		if (!quieto && m.length) img.style.transform = M.css(t[1]);
	},
	/** Los detalles que se pueden tocar. Comparten `data-opcion` con cualquier otra elección, así que valen el teclado y los números. */
	htmlDetalles: function(l, z) {
		var M = Game.Murales;
		return '<div class="nv-opciones nv-detalles" role="group" aria-label="Mira de cerca lo que quieras">' + z.map(function(d, i) {
			var r = M.detalle(d, window.innerWidth, window.innerHeight);
			return '<button type="button" data-opcion="' + i + '" aria-label="' + Game.NovelaUI.esc(l[i]) + '" style="left:' + r[0] + "px;top:" + r[1] + "px;width:" + r[2] + "px;height:" + r[3] + 'px"></button>';
		}).join("") + "</div>";
	}
};
