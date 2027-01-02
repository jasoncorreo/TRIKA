"use strict";

/**
 * CARTAS ROTAS Y TABITHA THIMBLE (pedido de Yei, 1-ene-2027). Datos: Game.COSTURA (aventura/costura.json). Todo puro: `v` = guardado de Aventura.
 *   Cartas rotas  una Rara partida en dos tras otra puerta de cada lugar del tesoro. Se recoge gratis, se gane o se pierda contra Moxy; en el Álbum se ven las dos
 *                 mitades y no puede ir en un mazo. Cada puerta guarda siempre la misma carta: nada de sorpresas pagadas.
 *   Hebra         se gana venciendo a un rival del elemento de la carta; una por victoria, para la primera que la espere.
 *   Tabitha       de paso, como Celia (js/juego/mercaderes.js). Con la hebra y unas coronas la cose: pasa al Álbum con una costura dorada, que es solo dibujo.
 *                 También cuenta tus cartas y entrega medallas por ellas (js/juego/medallas.js): se ganan, nunca se venden.
 * Solo está roto el papel: el sello aguanta y el espíritu sigue dentro. Tabitha no enciende cartas apagadas, no rellena las que están en blanco ni abre candados.
 * Guardado: v.rotas {lugar: {c: id de la carta, e: 1 hallada | 2 con su hebra | 3 cosida}} y v.revision {f: cómo estaba la colección, e, n, r: lo que valen las
 * medallas} o null. Se conservan en otra travesía. En el Álbum, la carta rota tiene el estado "r" y la cosida lleva `c: 1` (js/juego/album.js).
 */
Game.Costura = {
	ESCENA: "carta_rota",
	ELEMENTOS: ["NEUTRAL", "FUEGO", "AGUA", "TIERRA", "RAYO", "HIELO", "VIENTO", "VENENO", "BOSQUE"],
	elemento: function(n) { return Game.Mazos.ELEM_NOMBRE[Game.Costura.ELEMENTOS[n]]; },
	elementoDe: function(id) { var c = Game.Album.carta(id); return c ? Game.Aventura.elementoDe(c) : 0; },
	nombre: function(id) { var k = Game.CRIATURA_DE[id]; return k ? k.nombre : ""; },
	/** ¿Es la carta de una de las puertas? No sale como premio ni se vende en ninguna otra parte. */
	reservada: function(id) { var R = Game.COSTURA.rotas; return Object.keys(R).some(function(k) { return R[k].carta === id; }); },

	// ---------------------------------------------------------------- hallarla
	/** La carta que espera en ese lugar: la suya o, si ya se tenía de otra manera, otra Rara con elemento que falte. 0 = ninguna. */
	carta: function(lugar, v) {
		var R = Game.COSTURA.rotas, usadas = {}, d, libre;
		if (!Object.prototype.hasOwnProperty.call(R, lugar)) return 0;
		if (v.rotas[lugar]) return v.rotas[lugar].c;
		d = Game.Album.leer();
		Object.keys(v.rotas).forEach(function(k) { usadas[v.rotas[k].c] = 1; });
		libre = function(id) { return !usadas[id] && Game.Album.disponible(id) && Game.Album.estado(id, d) !== "obtenida"; };
		return libre(R[lugar].carta) ? R[lugar].carta : Game.Bazar.libres(4).filter(function(id) { return Game.Costura.elementoDe(id) && libre(id); })[0] || 0;
	},
	/** ¿Queda una carta rota por encontrar en ese lugar (por defecto, donde se está)? Hay que haberlo resuelto antes. @return {string} el lugar, o "" */
	porHallar: function(v, lugar) {
		var A = Game.Aventura, n;
		lugar = lugar || v.lugar;
		n = A.nodo(lugar);
		return n && n.tipo === "tesoro" && !v.rotas[lugar] && A.hecho(lugar, v) && Game.Costura.carta(lugar, v) ? lugar : "";
	},
	/** La escena enseña una carta rota o recién cosida. En el Banco de pruebas, sin un lugar concreto, la de la primera puerta. @return {number} id */
	enEscena: function(S, que) {
		var lugar = S.rota || S.nodo, id;
		if (!Object.prototype.hasOwnProperty.call(Game.COSTURA.rotas, lugar)) return S.prueba ? Game.COSTURA.rotas[Object.keys(Game.COSTURA.rotas)[0]].carta : 0;
		id = Game.Costura.carta(lugar, S.v);
		if (id && que === "rota" && !S.repaso && !S.v.rotas[lugar]) { S.v.rotas[lugar] = {c: id, e: 1}; S.rotas.push(id); }
		return id;
	},

	// ---------------------------------------------------------------- coserla
	/** Las que aún no se han cosido: [{lugar, id, nombre, elemento, hebra, precio}]. */
	pendientes: function(v) {
		var R = Game.COSTURA.rotas;
		return Object.keys(R).filter(function(k) { return v.rotas[k] && v.rotas[k].e < 3; }).map(function(k) {
			var x = v.rotas[k];
			return {lugar: k, id: x.c, nombre: Game.Costura.nombre(x.c), elemento: Game.Costura.elementoDe(x.c), hebra: x.e === 2, precio: R[k].precio};
		});
	},
	/** Qué le falta, en palabras. */
	falta: function(x) {
		var e = Game.Costura.elemento(x.elemento);
		return x.hebra ? "Ya tienes la hebra de " + e + "." : "Le falta una hebra de " + e + ". Se gana venciendo a quien juegue con ese elemento.";
	},
	/** Tras ganar un duelo: la hebra del elemento de ese rival, si alguna carta la espera. Cambia `v`. @return {{id, nombre, elemento}|null} */
	hebra: function(npc, v) {
		var N = Game.Aventura.npc(npc), x = N && Game.Costura.pendientes(v).filter(function(p) { return !p.hebra && (p.elemento === N.elemento || p.elemento === N.elemento2); })[0];
		if (!x) return null;
		v.rotas[x.lugar].e = 2;
		return {id: x.id, nombre: x.nombre, elemento: Game.Costura.elemento(x.elemento)};
	},
	/** Lo que hace Tabitha en su taller: [{k: "coser" | "revision", …}] (Game.Bazar.enVenta). */
	enVenta: function(v) {
		var R = Game.COSTURA.revision, igual = Game.Costura.igual(v);
		return Game.Costura.pendientes(v).map(function(x) { return {k: "coser", id: x.lugar, carta: x.id, nombre: "Coser a " + x.nombre, texto: Game.Costura.falta(x), precio: x.precio, no: !x.hebra}; })
			.concat({k: "revision", id: "revision", nombre: R.nombre, texto: igual ? R.gratis : R.texto, precio: igual ? 0 : R.precio});
	},

	// ---------------------------------------------------------------- revisar la colección
	/** Recuento de las cartas que se tienen: elementos [0-8], niveles [1-5] y rarezas {n: cuántas}. e, n y r: lo mismo sin las del mazo inicial, para las medallas. */
	contar: function(d) {
		var A = Game.Album, ini = A.iniciales(), o = {total: 0, cosidas: 0, elementos: [0, 0, 0, 0, 0, 0, 0, 0, 0], niveles: [0, 0, 0, 0, 0, 0], rarezas: {}, r: 0}, e = [0, 0, 0, 0, 0, 0, 0, 0, 0], n = [0, 0, 0, 0, 0, 0], id, c, k;
		for (id in d.cartas) {
			if (d.cartas[id].e !== "o" || !A.disponible(+id)) continue;
			c = A.carta(+id);
			k = Game.Aventura.elementoDe(c);
			o.total++;
			if (d.cartas[id].c) o.cosidas++;
			o.elementos[k]++;
			o.niveles[c.level]++;
			o.rarezas[Game.rarezaVisible(c.rarity)] = (o.rarezas[Game.rarezaVisible(c.rarity)] || 0) + 1;
			if (ini[id]) continue;
			e[k]++;
			n[c.level]++;
			if (c.rarity >= 4) o.r++;
		}
		o.e = Math.min.apply(null, e.slice(1));
		o.n = Math.min.apply(null, n.slice(1));
		o.f = o.total + ":" + o.cosidas;
		return o;
	},
	/** ¿Están las cartas igual que en la última revisión? Entonces no cobra. */
	igual: function(v) { return !!v.revision && v.revision.f === Game.Costura.contar(Game.Album.leer()).f; },
	NUMEROS: ["ninguna", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince"],
	/** «Nueve de Fuego. Seis de Agua. De Hielo, una sola. Ponla en medio, que pasa frío.» */
	frase: function(o) {
		var C = Game.Costura, l = [1, 2, 3, 4, 5, 6, 7, 8].sort(function(a, b) { return o.elementos[b] - o.elementos[a] || a - b; }), x = l[7], n = o.elementos[x], frio = x === 5;
		var num = function(k) { return C.NUMEROS[k] || String(k); }, dice = function(q) { var t = num(o.elementos[q]); return t.charAt(0).toUpperCase() + t.slice(1) + " de " + C.elemento(q) + ". "; };
		return dice(l[0]) + dice(l[1]) + "De " + C.elemento(x) + ", " + (n === 0 ? "ninguna. Le guardo el sitio." : n === 1 ? "una sola. Ponla en medio, que " + (frio ? "pasa frío." : "no esté sola.") : "solo " + num(n) + ". Ponlas juntas, que se " + (frio ? "abriguen." : "hagan compañía."));
	},
	/** Tabitha las cuenta, lo apunta y entrega las medallas que toquen. Cambia `v`. @return {{dice, medallas, recuento}} */
	revisar: function(v) {
		var C = Game.Costura, F = Game.COSTURA.frases, o = C.contar(Game.Album.leer()), igual = !!v.revision && v.revision.f === o.f, l;
		v.revision = {f: o.f, e: o.e, n: o.n, r: o.r};
		l = Game.Medallas.revisar(v);
		return {recuento: o, medallas: l, dice: (igual ? F.igual : C.frase(o)) + (l.length ? " " + (l.some(function(m) { return m.id === "variedad" && v.medallas.variedad === 1; }) ? F.variedad + " " : "") + F.medalla : "")};
	},
	/** Recuento en la tienda: solo lo que se tiene, sin decir nunca cuántas hay ni cuántas faltan. */
	htmlRecuento: function(o) {
		var C = Game.Costura, esc = Game.Tutorial.esc, R = Game.COSTURA.revision, dato = function(t, n) { return "<div><dt>" + t + "</dt><dd>" + n + "</dd></div>"; };
		var fila = function(titulo, l) { return l.length ? "<h3>" + titulo + "</h3><dl>" + l.join("") + "</dl>" : ""; };
		return '<section class="ti-recuento"><p><i>' + esc(R.cuenta) + "</i></p>" +
			fila("Por elemento", o.elementos.map(function(n, i) { return n ? dato('<img alt="" src="basico/img/e/' + i + '.png">' + esc(C.elemento(i)), n) : ""; }).slice(1).concat(o.elementos[0] ? dato(esc(C.elemento(0)), o.elementos[0]) : []).filter(Boolean)) +
			fila("Por nivel", o.niveles.map(function(n, i) { return n ? dato('<span role="img" aria-label="Nivel ' + i + '">' + new Array(i + 1).join("★") + "</span>", n) : ""; }).filter(Boolean)) +
			fila("Por rareza", Object.keys(o.rarezas).sort().map(function(k) { return dato(esc(Game.ALBUM.RAREZAS[k].nombre), o.rarezas[k]); })) +
			"<p><small>" + esc(R.pie) + "</small></p></section>";
	},

	// ---------------------------------------------------------------- dibujo
	/** Las dos mitades separadas de una carta; `img` es el <img> de su ilustración. Estilos: .rota-mitades (styles.css). */
	mitades: function(img) { return '<span class="rota-mitades" aria-hidden="true"><i>' + img + "</i><i>" + img + "</i></span>"; },
	/** Por dónde se partió, en % del lado de la carta: la misma línea sirve para las mitades (styles.css) y para la costura (Card.drawCostura). */
	LINEA: [[30, 0], [45, 30], [40, 52], [57, 70], [70, 100]]
};
