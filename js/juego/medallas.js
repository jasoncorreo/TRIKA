"use strict";

/**
 * MEDALLAS DE LA HISTORIA (pedido de Yei, 1-ene-2027: «Podríamos crear hitos para que el jugador los coleccione en algún lugar»). Cada medalla cuenta algo que ya
 * se hizo (Game.MEDALLAS, generado desde aventura/medallas.json) y pasa de bronce a plata y a oro. Se ganan, nunca se venden; lo que se vende es dónde
 * colgarlas (adornos «medallero» y «vitrina», aventura/bazar.json). No dan coronas ni ventajas. Nunca se dice cuántas hay, cuántas faltan ni cuánto queda para el
 * metal siguiente. Se reparten al jugar la Historia: el modo libre no da medallas.
 * Guardado: v.medallas {id: 1 bronce | 2 plata | 3 oro}; lo ganado no se pierde, aunque después baje la cuenta.
 */
Game.Medallas = {
	METAL: ["", "bronce", "plata", "oro"],
	SOMBRAS: 3,   // siluetas «???» como mucho, y solo sin medallero y con alguna ya ganada
	buscar: function(id) { return Game.MEDALLAS.filter(function(m) { return m.id === id; })[0] || null; },

	/** Lo que lleva hecho quien juega, por medalla. */
	MIDE: {
		duelos: function(v) { return v.contadores.ganadas; },
		perdidas: function(v) { return v.contadores.perdidas; },
		nexos: function(v) { return v.contadores.nexos; },
		triada: function(v) { return v.contadores.triadas; },
		paz: function(v) { return v.contadores.victorias_sin_exhumar; },
		cartas: function() { var d = Game.Album.leer().cartas, n = 0, id; for (id in d) if (d[id].e === "o") n++; return n; },
		lugares: function(v) { return v.superados.length + v.previos.filter(function(x) { return v.superados.indexOf(x) < 0; }).length; },
		nombres: function(v) { return v.nombres.length; },
		entrenadores: function(v) { var n = 0, q; for (q in Game.AVENTURA_ENTRENADORES) if (v.npcs[q] && v.npcs[q].v) n++; return n; },
		moxy: function(v) { return v.npcs.doxy && v.npcs.doxy.v || 0; },
		tesoros: function(v) { return v.mapas.filter(function(m) { return m !== v.mapa; }).length; },
		copa: function(v) { return Math.max(v.contadores.copas, v.codice.indexOf("copa") >= 0 ? 1 : 0); },   // quien la ganó antes de que se contaran
		reliquias: function(v) { return v.codice.length; },
		hazanas: function(v) { return v.hitos.length; },
		adornos: function(v) { return v.adornos.length; },
		travesia: function(v) { return v.travesia; },
		// las de Tabitha (js/juego/costura.js): cuentan lo que ella vio en la última revisión, sin las cartas del mazo inicial
		variedad: function(v) { return v.revision ? v.revision.e : 0; },
		ojo: function(v) { return v.revision ? v.revision.r : 0; },
		niveles: function(v) { return v.revision ? v.revision.n : 0; },
		costura: function(v) { return Object.keys(v.rotas).filter(function(k) { return v.rotas[k].e === 3; }).length; }
	},
	nivel: function(m, v) { var c = Game.Medallas.MIDE[m.id](v), i = 0; while (i < 3 && c >= m.n[i]) i++; return i; },
	/** Apunta en `v` las medallas que se ganan o cambian de metal. @return {Array<{id, nombre, metal}>} solo lo nuevo */
	revisar: function(v) {
		var l = [];
		Game.MEDALLAS.forEach(function(m) {
			var n = Game.Medallas.nivel(m, v);
			if (n <= (v.medallas[m.id] || 0)) return;
			v.medallas[m.id] = n;
			l.push({id: m.id, nombre: m.nombre, metal: Game.Medallas.METAL[n]});
		});
		return l;
	},
	/** Sonido para anunciarlas: uno solo, el del metal más alto, y una sola vez por medalla (marca las que ya sonaron). "" si no hay ninguna por sonar. */
	sonido: function(l) {
		var n = 0;
		(l || []).forEach(function(m) { if (!m.oida) n = Math.max(n, Game.Medallas.METAL.indexOf(m.metal)); m.oida = 1; });
		return n > 0 ? "MEDALLA_" + Game.Medallas.METAL[n].toUpperCase() : "";
	},
	/** Frases para anunciarlas: una por medalla y, si llegan muchas juntas, una sola. */
	frases: function(l) {
		if (!l || !l.length) return [];
		return l.length > 2 ? ["Medallas nuevas. Están en el menú, en Invocador → Premios."] : l.map(function(m) { return "Medalla de " + m.metal + ": " + m.nombre; });
	},

	// ---------------------------------------------------------------- dibujo
	/** Grabado de cada medalla, en un cuadro de 64 x 64 (trazo y relleno con el color del metal). */
	GRABADO: {
		duelos: '<path d="M12 12L45 45M52 12L19 45M38 52L52 38M26 52L12 38M45 45L54 54M19 45L10 54"/>',
		perdidas: '<path d="M32 46V14M18 28L32 13L46 28M14 54H50"/>',
		nexos: '<path d="M18 18H46V46H18Z"/><g class="lleno"><circle cx="18" cy="18" r="7"/><circle cx="46" cy="18" r="7"/><circle cx="18" cy="46" r="7"/><circle cx="46" cy="46" r="7"/></g>',
		triada: '<path d="M10 32H54M32 10V54M16 48L48 16"/>',
		paz: '<path class="lleno" d="M44 46A20 20 0 1 1 34 11A17 17 0 0 0 44 46Z"/>',
		cartas: '<path d="M12 18L32 12L43 45L23 52ZM40 13H52V46H47"/>',
		lugares: '<path class="lleno" d="M20 10H36V32C36 37 42 38 48 40C54 42 55 46 55 50H20Z"/><path d="M18 55H56"/>',
		nombres: '<path d="M52 10C32 12 20 24 18 42L12 54M18 42C36 42 48 32 52 10ZM26 34L38 24"/>',
		entrenadores: '<g class="lleno"><circle cx="23" cy="20" r="8"/><path d="M9 50C9 30 37 30 37 50Z"/><circle cx="44" cy="25" r="6.5"/><path d="M41 50C41 42 38 38 36 36C44 32 56 36 56 50Z"/></g>',
		moxy: '<path d="M8 40L46 16C54 20 56 28 56 38V50H8Z"/><g class="lleno"><circle cx="24" cy="42" r="4"/><circle cx="42" cy="32" r="5"/><circle cx="42" cy="45" r="3"/></g>',
		tesoros: '<path class="grueso" d="M17 17L47 47M47 17L17 47"/>',
		copa: '<path class="lleno" d="M32 9C43 9 46 18 46 28V37L53 46H11L18 37V28C18 18 21 9 32 9Z"/><circle class="lleno" cx="32" cy="52" r="5"/>',
		reliquias: '<circle cx="20" cy="22" r="10"/><path d="M28 29L52 53M44 45L51 38M36 37L42 31"/>',
		hazanas: '<path class="lleno" d="M32 6L37 23L52 12L41 27L58 32L41 37L52 52L37 41L32 58L27 41L12 52L23 37L6 32L23 27L12 12L27 23Z"/>',
		adornos: '<path d="M18 14H46L56 28L32 54L8 28ZM8 28H56M24 28L32 52L40 28L32 14Z"/>',
		travesia: '<path d="M50 36A19 19 0 1 1 43 17M45 6V19H32"/><circle class="lleno" cx="32" cy="32" r="5"/>',
		variedad: '<g class="lleno"><circle cx="32" cy="12" r="5"/><circle cx="46" cy="18" r="5"/><circle cx="52" cy="32" r="5"/><circle cx="46" cy="46" r="5"/><circle cx="32" cy="52" r="5"/><circle cx="18" cy="46" r="5"/><circle cx="12" cy="32" r="5"/><circle cx="18" cy="18" r="5"/></g>',
		ojo: '<path d="M6 32C16 15 48 15 58 32C48 49 16 49 6 32Z"/><circle class="lleno" cx="32" cy="32" r="8"/>',
		niveles: '<path class="grueso" d="M14 52V42M26 52V34M38 52V25M50 52V14"/>',
		costura: '<path d="M54 10L24 40"/><circle cx="50" cy="14" r="3"/><path d="M24 40C10 52 8 36 18 36C30 36 30 54 42 54C50 54 54 48 54 42"/>'
	},
	imagen: function(nivel) { return "img/aventura/medallas/" + Game.Medallas.METAL[nivel] + ".webp"; },
	dibujo: function(m, nivel) {
		return '<span class="md-pieza ' + Game.Medallas.METAL[nivel] + '"><img src="' + Game.Medallas.imagen(nivel) + '" alt=""><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + Game.Medallas.GRABADO[m.id] + "</svg></span>";
	},
	boton: function(m, nivel, elegida) {
		return '<button type="button" class="md-medalla' + (m.id === elegida ? " elegida" : "") + '" data-av="medalla" data-npc="' + m.id + '" aria-label="' + Game.Tutorial.esc(m.nombre) + ", medalla de " + Game.Medallas.METAL[nivel] + '">' + Game.Medallas.dibujo(m, nivel) + "</button>";
	},
	/** Las ganadas, con la que se mira. Colgadas en el medallero si se lleva uno puesto; si no, una junto a otra. */
	html: function(v, elegida) {
		var M = Game.Medallas, esc = Game.Tutorial.esc, tengo = Game.MEDALLAS.filter(function(m) { return v.medallas[m.id]; }), m = M.buscar(elegida), n = m && v.medallas[m.id], tabla = Game.Adornos ? Game.Adornos.puesto("medallero") : "", i, s = "";
		var ficha = n ? '<section class="vt-ficha">' + M.dibujo(m, n) + "<div><h3>" + esc(m.nombre) + "</h3><p class=\"md-metal " + M.METAL[n] + "\">Medalla de " + M.METAL[n] + "</p><p>" + esc(m.texto[n - 1]) + "</p>" + (n < 3 ? "<p><small>Si sigues así, cambiará de metal.</small></p>" : "") + "</div></section>" :
			'<p class="vt-ficha vacia' + (tengo.length ? "" : " pr-vacio") + '">' + (tengo.length ? "Las medallas se ganan en la Historia; ninguna tienda las vende. Toca una para recordar por qué es tuya." : "Aún no tienes ninguna. Se ganan en la Historia, sin buscarlas; ninguna tienda las vende.") + "</p>";
		if (tabla) return '<div class="vt-sala"><div class="vt-mueble medallero" style="background-image:url(' + Game.Adornos.archivo(tabla) + ')"><div class="md-campo">' + tengo.map(function(x) { return M.boton(x, v.medallas[x.id], elegida); }).join("") + "</div></div>" + ficha + "</div>";
		if (tengo.length) for (i = Math.min(M.SOMBRAS, Game.MEDALLAS.length - tengo.length); i > 0; i--) s += '<span class="md-medalla sombra" aria-label="Medalla desconocida">?</span>';
		return '<div class="vt-suelta">' + ficha + '<div class="md-fila">' + tengo.map(function(x) { return M.boton(x, v.medallas[x.id], elegida); }).join("") + s + "</div></div>";
	}
};

/**
 * VITRINA DE TROFEOS: las piezas del Códice, puestas en sus baldas si se lleva una vitrina (adorno «vitrina»). Todas las vitrinas tienen la misma forma: cuatro
 * baldas a la misma altura (BALDAS, en % del alto de la imagen), con tres piezas en cada una.
 */
Game.Vitrina = {
	BALDAS: [24.6, 47.2, 69.5, 91.6],
	POR_BALDA: 3,
	html: function(v, elegida) {
		var V = Game.Vitrina, C = Game.CodiceUI, esc = Game.Tutorial.esc, id = Game.Adornos ? Game.Adornos.puesto("vitrina") : "", p = Game.Codice.buscar(elegida), e = p && Game.Codice.estado(p, v), ancho = 86 / V.POR_BALDA;
		if (!id) return "";
		return '<div class="vt-sala"><div class="vt-mueble" style="background-image:url(' + Game.Adornos.archivo(id) + ')">' + v.codice.map(Game.Codice.buscar).slice(0, V.BALDAS.length * V.POR_BALDA).map(function(x, i) {
			return '<button type="button" class="vt-pieza' + (x.id === elegida ? " elegida" : "") + '" style="left:' + (7 + (i % V.POR_BALDA) * ancho).toFixed(2) + "%;top:" + (V.BALDAS[Math.floor(i / V.POR_BALDA)] - 17.5).toFixed(2) + "%;width:" + ancho.toFixed(2) + '%" data-av="pieza" data-npc="' + x.id + '" aria-label="' + esc(x.nombre) + '"><img src="' + C.imagen(x) + '" alt=""></button>';
		}).join("") + "</div><div>" + (p && e === "obtenida" ? '<section class="vt-ficha"><img src="' + C.imagen(p) + '" alt=""><div><h3>' + esc(p.nombre) + "</h3><p>" + esc(p.texto) + "</p></div></section>" :
			'<p class="vt-ficha vacia">' + (v.codice.length ? "Toca un trofeo para recordar de dónde salió." : "La vitrina espera su primer trofeo.") + "</p>") + "</div></div>";
	}
};
