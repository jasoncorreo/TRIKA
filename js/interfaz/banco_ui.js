"use strict";

/**
 * BANCO DE PRUEBAS, la pantalla (pedido de Yei, 1-ene-2027): Opciones → Pruebas → «Banco de pruebas», con la contraseña de siempre. La lógica, y qué se guarda y qué no,
 * en js/juego/banco.js. Aquí no hay textos de la historia ni nada que no esté ya en el juego: todo sale de sus datos. Lo demás de este archivo: el aviso «datos de
 * prueba» del menú principal, las herramientas del menú de la partida (#menu-banco) y la barra de la mesa de efectos (#banco-mesa).
 * Botones: data-bp = acción, data-x = su dato.
 */
Game.BancoUI = {
	SECCIONES: [["nuevo", "Lo nuevo"], ["partida", "Partida"], ["mapa", "Mapa"], ["duelos", "Duelos"], ["personajes", "Personajes"], ["escenas", "Escenas"], ["eventos", "Eventos"], ["tiendas", "Economía"], ["arte", "Arte"], ["sonido", "Sonido"], ["efectos", "Efectos"], ["mas", "Mecánicas"]],
	seccion: "nuevo",
	quien: "", cara: "neutral",   // personaje que se mira y su expresión
	nivel: "", ver: false,        // duelos: nivel elegido ("" = el de cada uno) y si la IA juega también por la persona
	mano: "abierta",              // escenas y saltos de capítulo
	dicho: "",                    // lo que acaba de pasar
	abiertas: {},                 // listas desplegadas
	suena: "",                    // pista que se escucha
	efecto: "",                   // el de la mesa

	el: function() { return typeof document !== "undefined" && document.getElementById ? document.getElementById("banco") : null; },
	abierto: function() { var e = Game.BancoUI.el(); return !!e && e.hidden === false; },
	/** ¿Hay otra pantalla encima? Entonces el teclado es suyo. */
	tapado: function() {
		var v = function(id) { var e = document.getElementById(id); return !!e && e.hidden === false; };
		return ["aventura", "novela", "tienda", "mazos", "clave", "estadisticas", "chips", "nfc", "lector", "premios"].some(v);
	},

	// ---------------------------------------------------------------- piezas (HTML puro)
	b: function(k, x, t, o) {
		o = o || {};
		return '<button type="button" data-bp="' + k + '"' + (x === "" ? "" : ' data-x="' + Game.Tutorial.esc(String(x)) + '"') + (o.clase ? ' class="' + o.clase + '"' : "") + (o.si === undefined ? "" : ' aria-pressed="' + !!o.si + '"') + ">" + (o.html ? t : Game.Tutorial.esc(t)) + (o.nota ? "<small>" + Game.Tutorial.esc(o.nota) + "</small>" : "") + "</button>";
	},
	fila: function(l) { return '<div class="bp-fila">' + l.join("") + "</div>"; },
	sec: function(t, h, nota) { return "<section><h3>" + t + "</h3>" + (nota ? "<p>" + nota + "</p>" : "") + h + "</section>"; },
	/** Lista plegada. Lo de dentro se escribe solo si está abierta: son cientos de botones. */
	lista: function(id, t, n, f) { var U = Game.BancoUI, si = !!U.abiertas[id]; return '<div class="bp-lista">' + U.b("lista", id, (si ? "▾ " : "▸ ") + t + (n ? " (" + n + ")" : ""), {clase: "bp-pliega", si: si}) + (si ? f() : "") + "</div>"; },
	elegir: function(k, l, v) { return Game.BancoUI.fila(l.map(function(x) { return Game.BancoUI.b(k, x[0], x[1], {si: x[0] === v}); })); },
	niveles: function() { return [["", "El de cada uno"]].concat(Game.idsNivelesIA().map(function(n) { return [n, Game.NIVELES_IA[n].nombre]; })); },
	foto: function(q) {
		var a = Game.PERSONAJES_ARTE[q], esc = Game.Tutorial.esc, src = q === "ulu" ? "img/ulu/azul_habla.webp" : a ? (a.c ? "img/aventura/caras/" + q + ".webp" : Game.personajeArte(q, "neutral")) : "";
		return '<span class="bp-foto" style="border-color:' + ((Game.NPCS[q] || {}).color || "#6b6040") + '">' + (src ? '<img src="' + src + '"' + (a && a.c ? ' class="cara"' : "") + ' alt="" loading="lazy">' : esc(Game.Banco.nombre(q).charAt(0))) + "</span>";
	},
	miniatura: function(url, t) { return Game.BancoUI.b("lupa", url, '<img src="' + Game.Tutorial.esc(url) + '" alt="" loading="lazy"><span>' + Game.Tutorial.esc(t) + "</span>", {html: true, clase: "bp-mini"}); },
	galeria: function(l) { return '<div class="bp-galeria">' + l.map(function(x) { return Game.BancoUI.miniatura(x[0], x[1]); }).join("") + "</div>"; },

	// ---------------------------------------------------------------- secciones
	html: {
		nuevo: function() {
			var U = Game.BancoUI;
			return "<p>Lo último que ha entrado en el juego, reunido para revisarlo. Con el primer cambio se guarda una copia de tu partida, y «Volver a mi partida», en la pestaña Partida, la repone.</p>" + Game.Banco.novedades().map(function(g) {
				return U.sec(g[0], '<div class="bp-rejilla">' + g[2].map(function(x) { return U.b(x[0], x[1], x[2], {nota: x[3]}); }).join("") + "</div>", g[1]);
			}).join("");
		},
		partida: function(v) {
			var U = Game.BancoUI, B = Game.Banco, b = U.b, si = B.activo();
			return '<div class="bp-estado' + (si ? " si" : "") + '"><p>' + (si ? "<b>Estás usando datos de prueba.</b> Tu partida de verdad está guardada aparte, tal como la dejaste. Mientras tanto, tus partidas no entran en las estadísticas." :
				"<b>Ahora se ve tu partida de verdad.</b> Con el primer cambio que hagas aquí se guarda una copia, y podrás recuperarla con un botón. Tus mazos, tus bonos y tus opciones no se tocan.") + "</p>" + (si ? U.fila([b("volver", "", "Volver a mi partida", {clase: "oro"})]) : "") + "</div>" +
				U.sec("Dinero", U.fila([b("coronas", "100", "+100"), b("coronas", "1000", "+1 000"), b("coronas", "todo", "Todo el dinero"), b("coronas", "0", "Sin dinero")]), "Tienes <b>" + Game.Economia.cr(v.nudos) + "</b>.") +
				U.sec("Desbloquear", U.fila([b("album", "", "Desbloquear álbum", {nota: "Todas las cartas y todas sus páginas"}), b("premios", "", "Todos los premios", {nota: "Trofeos, medallas, fundas, tableros, cajas de mazo, mapas y cartas de los rivales"}), b("conocer", "", "Conocer a todos", {nota: "Nombres e historias de los personajes"}),
					b("niveles", "", "Todos los niveles de Versus: " + (Game.Progreso.todo() ? "sí" : "no"), {si: Game.Progreso.todo()}), b("lecciones", "", "Todas las lecciones hechas")]), "Luego lo ves fuera, en el Álbum, en Premios y en Versus, como si lo hubieras conseguido.") +
				U.sec("Ver cómo queda", U.fila([b("abrir", "album", "Álbum"), b("abrir", "premios", "Premios"), b("abrir", "mapa", "Mapa de la Historia"), b("abrir", "mazos", "Mazos")])) +
				U.sec("Empezar de nuevo", U.fila([b("reiniciar", "todo", "Restablecer todo", {nota: "Como una persona que abre el juego por primera vez"}), b("reiniciar", "historia", "Solo la Historia", {nota: "Conserva el Álbum y los niveles"})]), "También son datos de prueba: tu partida de verdad se recupera igual.");
		},
		mapa: function(v) {
			var U = Game.BancoUI, b = U.b;
			return U.sec("El mapa", U.fila([b("mapa", "", "Desbloquear todo el mapa", {nota: "Cada lugar, con su historia por vivir"}), b("abrir", "mapa", "Abrir el mapa")])) +
				U.sec("Saltar a un capítulo", U.elegir("mano", [["abierta", "Mano abierta"], ["cerrada", "Mano cerrada"]], U.mano) + '<div class="bp-rejilla">' + Game.Banco.capitulos().map(function(c) { return b("saltar", c.n, "Capítulo " + c.n, {nota: c.nombre}); }).join("") + b("saltar", 99, "Temporada terminada", {nota: "Con todo superado"}) + "</div>",
					"Empieza la Historia de cero y la deja a las puertas de ese capítulo, como si lo hubieras ganado todo: con sus cartas, sus coronas y sus decisiones. El dinero y los premios que ya hayas añadido aquí se conservan.") +
				U.sec("Pasar victorias", U.fila([b("victorias", 1, "+1"), b("victorias", 4, "+4"), b("victorias", 10, "+10")]), "Las tiendas renuevan, los mercaderes llegan y se van, y la Copa vuelve a abrir. Llevas " + v.contadores.ganadas + ".");
		},
		duelos: function() {
			var U = Game.BancoUI, b = U.b;
			return U.sec("Cómo se juega", U.elegir("ver", [["", "Juego yo"], ["1", "Miro: la IA juega por mí"]], U.ver ? "1" : "") + U.elegir("nivel", U.niveles(), U.nivel),
				"No se guarda nada. Durante el duelo, el menú de la partida tiene «Ganar ahora», «Perder ahora» y «Que juegue la IA por mí».") +
				U.sec("Especiales", '<div class="bp-rejilla">' + Game.Banco.ESPECIALES.map(function(x) { return b("especial", x[0], U.foto(x[3]) + "<b>" + x[1] + "</b><small>" + x[2] + "</small>", {html: true, clase: "bp-rival"}); }).join("") + b("seccion", "eventos", "Coliseo y eventos", {nota: "Las rondas de la Copa, con su anunciador"}) + "</div>") +
				Game.Banco.rivales().map(function(g) {
					return U.sec(g[0], '<div class="bp-rejilla">' + g[1].map(function(q) { return b("duelo", q, U.foto(q) + "<b>" + Game.Tutorial.esc(Game.Banco.nombre(q)) + "</b><small>" + Game.Banco.nivelDe(q) + "</small>", {html: true, clase: "bp-rival"}); }).join("") + "</div>");
				}).join("");
		},
		personajes: function() {
			var U = Game.BancoUI;
			if (U.quien) return U.htmlPersonaje(U.quien);
			return [["Personas", function(q) { return !Game.DePaso.es(q); }], ["Entrenadores, Copa y de paso", function(q) { return Game.DePaso.es(q); }]].map(function(g) {
				return U.sec(g[0], '<div class="bp-rejilla">' + Object.keys(Game.NPCS).filter(g[1]).map(function(q) { return U.b("quien", q, U.foto(q) + "<b>" + Game.Tutorial.esc(Game.Banco.nombre(q)) + "</b>", {html: true, clase: "bp-rival"}); }).join("") + "</div>");
			}).join("");
		},
		escenas: function() {
			var U = Game.BancoUI;
			return U.sec("Cómo se cuenta", U.elegir("mano", [["abierta", "Mano abierta"], ["cerrada", "Mano cerrada"], ["", "Sin decidir"]], U.mano), "Cada escena se cuenta como la primera vez y puedes elegir las respuestas. No se guarda nada.") +
				Game.Banco.escenas().map(function(g) {
					return U.sec(g[0], g[1].map(function(e) { var s = Object.keys(Game.ESCENAS[e].s); return U.lista("e:" + e, Game.ESCENAS[e].t + U.capitulo(e), s.length, function() { return U.botonesEscena(s.map(function(x) { return {e: e, s: x}; })); }); }).join(""));
				}).join("");
		},
		eventos: function() {
			var U = Game.BancoUI;
			return "<p>Cada evento prepara lo que hace falta y te lleva al mapa, donde ocurre de verdad. Usa datos de prueba.</p>" + Game.Banco.eventos().map(function(g) {
				return U.sec(g[0], '<div class="bp-rejilla">' + g[1].map(function(e) { return U.b("evento", e.id, e.t, {nota: e.d}); }).join("") + "</div>");
			}).join("");
		},
		tiendas: function(v) {
			var U = Game.BancoUI, b = U.b, E = Game.ECONOMIA, cr = Game.Economia.cr, esc = Game.Tutorial.esc, k;
			var tabla = function(t, l) { return "<table><caption>" + t + "</caption><tbody>" + l.map(function(x) { return "<tr><th scope=\"row\">" + esc(x[0]) + "</th><td>" + x[1] + "</td></tr>"; }).join("") + "</tbody></table>"; };
			var niveles = Game.idsNivelesIA(), act = [];
			for (k in E.actividades) act.push([Game.Aventura.nodo(k).nombre, cr(E.actividades[k].precio) + " → " + cr(E.actividades[k].premio) + ", y luego " + cr(E.actividades[k].repetir)]);
			for (k in E.viajes) act.push(["Viaje a " + Game.Aventura.nodo(k).nombre, cr(E.viajes[k])]);
			for (k in E.pasajes) act.push(["Pasaje a " + Game.Aventura.nodo(k).nombre, cr(E.pasajes[k].precio)]);
			return U.sec("Dinero", U.fila([b("coronas", "100", "+100"), b("coronas", "1000", "+1 000"), b("coronas", "todo", "Todo el dinero"), b("coronas", "0", "Sin dinero")]), "Tienes <b>" + cr(v.nudos) + "</b>.") +
				U.sec("Tiendas", '<div class="bp-rejilla">' + Object.keys(Game.NPCS).filter(function(q) { return Game.NPCS[q].tienda; }).map(function(q) { return b("tienda", q, U.foto(q) + "<b>" + esc(Game.Banco.nombre(q)) + "</b>", {html: true, clase: "bp-rival"}); }).join("") + "</div>" + U.fila([b("victorias", 4, "+4 victorias: renuevan")])) +
				U.sec("Quedarse sin nada", U.fila([b("evento", "embaucador", "Sin dinero para el pasaje"), b("evento", "trabajo", "Trabajo en Ferrum")]), "Las dos salidas para quien se atasca.") +
				U.sec("Lo que se gana y lo que cuesta", '<div class="bp-tablas">' + tabla("Ganar un duelo", niveles.map(function(n) { return [Game.NIVELES_IA[n].nombre, cr(E.victoria_base[n])]; })) + tabla("Perderlo", niveles.map(function(n) { return [Game.NIVELES_IA[n].nombre, "−" + cr(E.derrota[n])]; })) +
					tabla("Una carta", Object.keys(E.precio_por_rareza).map(function(r) { return [Game.ALBUM.RAREZAS[r].nombre, cr(E.precio_por_rareza[r])]; })) + tabla("Entradas y viajes", act) +
					tabla("Adornos", Game.BAZAR.adornos.map(function(a) { return [a.nombre, a.precio ? cr(a.precio) : "solo se gana"]; })) +
					tabla("Álbum y viajes rápidos", Game.BAZAR.album.funciones.map(function(x) { return [x.nombre, cr(x.precio)]; }).concat(Object.keys(Game.BAZAR.billetes).map(function(x) { return [Game.BAZAR.billetes[x].nombre, cr(Game.BAZAR.billetes[x].precio)]; }))) + "</div>", "La primera victoria en cada lugar paga el triple.");
		},
		arte: function() {
			var U = Game.BancoUI, F = Game.FONDOS, M = Game.Ambiente, grafos = [Game.AVENTURA].concat(Object.keys(Game.AVENTURA_REGIONES).map(function(r) { return Game.AVENTURA_REGIONES[r]; })), ya = {};
			var l = [
				["escenas", "Fondos de las escenas", Object.keys(F).filter(function(k) { return F[k][4]; }).map(function(k) { return [F[k][4], F[k][0]]; })],
				["batalla", "Fondos de las partidas", M.BATALLA.concat(M.OTROS).map(function(k) { return [M.archivo(k), k.charAt(0).toUpperCase() + k.slice(1)]; })],
				["mapas", "Mapas", grafos.map(function(g) { return [g.IMAGEN, g.nombre || "El mundo"]; })],
				["mentores", "Mentores", Game.FICHAS.mentores.reduce(function(t, x) { return t.concat(["img/aventura/mentores/" + (x.imagen || x.id) + ".webp"].concat(x.paginas.filter(function(p) { return p.imagen; }).map(function(p) { return "img/aventura/mentores/" + p.imagen + ".webp"; })).map(function(u) { return [u, x.nombre || x.alias]; })); }, []).concat(Object.keys(Game.NovelaUI.MENTORES).reduce(function(t, q) { var V = Game.NovelaUI.MENTOR_DIBUJOS[q] || {}, f = Game.FICHAS.mentores.filter(function(x) { return x.id === q; })[0]; return t.concat([Game.NovelaUI.MENTORES[q]].concat(Object.keys(V).map(function(k) { return V[k]; })).map(function(a) { return ["img/aventura/mentores/" + a + ".webp", f ? f.nombre || f.alias : q]; })); }, []))],
				["mentores_sin", "Mentores que la historia aún no enseña", Object.keys(Game.NovelaUI.MENTORES_SIN_ESCENA).map(function(k) { return ["img/aventura/mentores/" + k + ".webp", Game.NovelaUI.MENTORES_SIN_ESCENA[k]]; })],
				["retratos", "Retratos de una sola escena", Object.keys(Game.PERSONAJES_ARTE).reduce(function(t, q) { var V = Game.PERSONAJES_ARTE[q].v || {}; Object.keys(V).forEach(function(k) { V[k].forEach(function(e) { t.push([Game.personajeArte(q, e, k), Game.NPCS[q].nombre]); }); }); return t; }, [])],
				["guia", Game.GUIDE_NAME, ["azul", "violeta"].reduce(function(t, c) { var a = Game.Trika.ARTE[c]; return t.concat(Object.keys(a).map(function(g) { return [a[g][0], (c === "azul" ? "Clara" : "Violeta") + ", " + g]; })); }, [])],
				["cosmeticos", "Fundas, tableros, álbumes, cajas y muebles", [["img/card-back.png", "Dorso oficial"]].concat(Game.BAZAR.adornos.filter(function(a) { return Game.Adornos.archivo(a.id); }).map(function(a) { return [Game.Adornos.archivo(a.id), a.nombre]; }), [["img/aventura/cajas/" + Game.Adornos.CAJA + ".webp", "Caja de cartón y cordel"]])],
				["acabados", "Acabados del Álbum", Object.keys(Game.Adornos.ACABADOS).reduce(function(t, id) { return t.concat(Game.Adornos.esquineras(id).map(function(u) { return [u, Game.Adornos.buscar(id).nombre]; })); }, [])],
				["objetos", "Objetos", Game.MochilaUI.OBJETOS.map(function(k) { return [Game.MochilaUI.rutaObjeto(k), Game.Banco.nombreObjeto(k)]; })],
				["medallas", "Medallas", [1, 2, 3].map(function(n) { return [Game.Medallas.imagen(n), ["Bronce", "Plata", "Oro"][n - 1]]; })],
				["menus", "Fondos de los menús", [["titulo", "Menú principal"], ["biblioteca", "Mazos"], ["album", "Álbum"], ["premios", "Premios"], ["estudio", "Aprende TRIKA"], ["subasta", "Subasta"]].map(function(x) { return ["img/fondos/" + x[0] + ".jpg", x[1]]; })],
				["figuras", "Apariciones", Object.keys(Game.FIGURAS).map(function(k) { return [Game.FIGURAS[k][1], Game.FIGURAS[k][0]]; })],
				["codice", "Piezas del Códice", Game.CODICE.map(function(p) { return [Game.CodiceUI.imagen(p), p.nombre]; })]
			];
			return U.sec("Imágenes", l.map(function(x) {
				x[2] = x[2].filter(function(y) { return y[0] && !ya[y[0]] && (ya[y[0]] = 1); });
				return U.lista("a:" + x[0], x[1], x[2].length, function() { return U.galeria(x[2]); });
			}).join("") + U.lista("a:accesorios", "Accesorios de " + Game.GUIDE_NAME, Game.BAZAR.adornos.filter(function(a) { return a.tipo === "ulu"; }).length, function() {
				return '<div class="bp-galeria">' + Game.BAZAR.adornos.filter(function(a) { return a.tipo === "ulu"; }).map(function(a) {
					return [["habla", ""], ["celebra", ""], ["duda", ""], ["celebra", "cerrada"], ["duda", "cerrada"]].map(function(g) { return '<figure class="bp-adorno"><span class="mo-ulu" aria-hidden="true">' + Game.Trika.svg(g[0], g[1], a.id) + "</span><figcaption>" + Game.Tutorial.esc(a.nombre) + "</figcaption></figure>"; }).join("");
				}).join("") + "</div>";
			}) + U.lista("a:adornos", "Adornos dibujados", Game.BAZAR.adornos.length, function() {
				return '<div class="bp-galeria">' + Game.BAZAR.adornos.map(function(a) { return '<figure class="bp-adorno">' + Game.MochilaUI.muestra(a) + "<figcaption>" + Game.Tutorial.esc(a.nombre) + "</figcaption></figure>"; }).join("") + "</div>";
			}), "Toca una para verla en grande. Los retratos y sus expresiones están en Personajes.") +
				U.sec("Cartas", U.fila([U.b("muestra", "", "Álbum de muestra", {nota: "Todas las cartas, con sus estados y cómo se revelan"})]));
		},
		sonido: function() {
			var U = Game.BancoUI, b = U.b, M = Game.MUSICA_ARCHIVOS || {}, S = Game.SONIDO_LUGARES || {}, T = {calma: "Música tranquila", partida: "Música de partida", intensa: "Música del desenlace", menu: "Música de menú", escena: "Música de la Historia", victoria: "Victoria", derrota: "Derrota"}, silencio = Game.isMuted ? '<p class="av-falta">El sonido está en silencio. Actívalo en Opciones → Sonido o con la tecla M.</p>' : "";
			var nombre = function(u) { return u.replace(/^.*\//, "").replace(/\.[^.]+$/, ""); };
			return silencio + U.fila([b("callar", "", "Parar", {clase: "oro"})]) +
				U.sec("Música", Object.keys(T).map(function(k) { var l = M[k] || []; return U.lista("m:" + k, T[k], l.length, function() { return U.fila(l.map(function(u) { return b("pista", u, nombre(u), {si: U.suena === u}); })); }); }).join("")) +
				U.sec("Sonido de los lugares", U.lista("m:lugares", "Lugares", Object.keys(S.ambiente || {}).length, function() { return U.fila(Object.keys(S.ambiente).map(function(k) { return b("lugar", k, k.replace(/_/g, " "), {si: U.suena === k}); })); })) +
				U.sec("Efectos", U.lista("m:efectos", "Todos los efectos", U.claves().length, function() { return U.fila(U.claves().map(function(k) { return b("sonido", k, k.toLowerCase().replace(/_/g, " ")); })); }), "Las voces de cada personaje están en Personajes.");
		},
		efectos: function() {
			var U = Game.BancoUI, b = U.b;
			return U.sec("Mesa de efectos", U.fila([b("mesa", "", "Abrir la mesa", {clase: "oro"})]), "Un tablero lleno donde ver cada efecto las veces que quieras: capturas, líneas, bonos, multiplicadores y victorias.") +
				U.sec("En el mapa", U.fila(["carruaje", "tren", "barco", "volador"].map(function(x) { return b("vehiculo", x, {carruaje: "Carruaje", tren: "Tren", barco: "Barco", volador: "Barco volador"}[x]); }).concat(b("nubes", "", "Nubes que se abren"))), "Los viajes y el mapa al descubrirse.") +
				U.sec("En las escenas", U.fila([b("escena", "t1_c3_molino_greta|victoria", "Una carta que se sella"), b("escena", "embaucador|antes", "Las tres cartas de Monty"), b("escena", "prologo|antes", "Los murales de la bienvenida"), b("escena", "carta_rota|antes", "Una carta rota"), b("escena", "visita_tabitha|coser", "Una carta que se cose"), b("escena", "t1_c9_torre|victoria", "Alguien que se desvanece", {nota: "Después del duelo de la torre"}), b("seccion", "escenas", "Todas las escenas")])) +
				U.sec("En el Álbum", U.fila([b("revelar", "", "Cartas nuevas que se revelan", {nota: "Usa datos de prueba"})])) +
				(Game.settings.REDUCED_FX ? '<p class="av-falta">«Reducir efectos» está encendido: la mayoría no se moverá. Está en Opciones → Efectos y ayudas.</p>' : "");
		},
		mas: function() {
			var U = Game.BancoUI, b = U.b;
			return U.sec("Reglas", U.fila([b("modo", "pruebas", "Partida de pruebas", {nota: "Con carta extra, F1 y mover cartas"}), b("panel", "bonos", "Bonos y combos", {nota: "Se quedan guardados"}), b("panel", "ruleOptions", "Reglas de prueba", {nota: "Solo para la Partida de pruebas"})])) +
				U.sec("Trama", U.fila(Game.Banco.ESPECIALES.filter(function(x) { return x[4]; }).map(function(x) { return b("especial", x[0], x[1], {nota: x[2]}); }))) +
				U.sec("Acertijos y lecciones", U.fila(Game.ACERTIJOS.map(function(a, i) { return b("acertijo", i, a.titulo, {nota: "Acertijo"}); }).concat(b("aprender", "", "Aprende TRIKA", {nota: "Todas las lecciones"})))) +
				U.sec("Cartas físicas", U.fila([b("fisicas", "chips", "Vincular cartas")].concat(Game.Nfc && Game.Nfc.disponible ? b("fisicas", "nfc", "Leer carta (NFC)") : []))) +
				U.sec("Datos de equilibrio", U.fila([b("datos", "", "Abrir los datos", {nota: "Quién gana, cartas, bonos y casillas"})]), "Es lo que hacen los jugadores en las partidas normales. Las de prueba no cuentan.") +
				U.sec("Página de revisión", U.fila([["personajes", "Personajes"], ["historia", "Historia"], ["mapa", "Mapas"], ["arte", "Arte y sonido"], ["inicio", "Estado y decisiones"]].map(function(x) { return b("revision", x[0], x[1]); }))) +
				U.sec("Otra versión", U.fila([b("basico", "", "Modo básico", {nota: "La versión para tablets antiguas"})]));
		}
	},
	/** «, capítulo 3» si la escena es de un capítulo. */
	capitulo: function(e) { var m = /^t1_c(\d+)/.exec(e); return m ? " · capítulo " + m[1] : ""; },
	botonesEscena: function(l, conTitulo) { return Game.BancoUI.fila(l.map(function(x) { return Game.BancoUI.b("escena", x.e + "|" + x.s, Game.Banco.tituloSeccion(x.s), {nota: conTitulo ? Game.ESCENAS[x.e].t + Game.BancoUI.capitulo(x.e) : ""}); })); },
	GESTOS: [["risa", "Risa"], ["enojo", "Enojo"], ["sorpresa", "Sorpresa"], ["duda", "Duda"], ["suspiro", "Suspiro"]],
	MOMENTOS: {saludo: "Al saludar", antes_del_duelo: "Antes del duelo", al_capturar: "Al capturar", al_dominar_zona: "Al dominar", al_recibir_dano: "Al recibir daño", al_ganar: "Al ganar", al_perder: "Al perder", revancha: "En la revancha", hito: "Por una hazaña"},
	htmlPersonaje: function(q) {
		var U = Game.BancoUI, esc = Game.Tutorial.esc, N = Game.NPCS[q], a = Game.PERSONAJES_ARTE[q], l = Game.Banco.dondeHabla(q), f = N.f || {}, caras = a ? a.e : [];
		return '<div class="bp-quien"><div class="bp-retrato">' + (a ? '<img src="' + Game.personajeArte(q, U.cara) + '" alt="">' : Game.NovelaUI.htmlFigura(q, "neutral")) + "</div><div>" + U.fila([U.b("quien", "", "← Todos")]) + "<h3>" + esc(Game.Banco.nombre(q)) + "</h3>" +
			"<p>" + esc(N.quien || "") + (N.rango ? " Juega como " + Game.Banco.nivelDe(q) + "." : "") + "</p>" +
			(caras.length > 1 ? "<h4>Expresiones</h4>" + U.elegir("cara", caras.map(function(e) { return [e, e.charAt(0).toUpperCase() + e.slice(1)]; }), U.cara) : "") +
			(Game.VOZ_DE[q] ? "<h4>Voz</h4>" + U.fila(U.GESTOS.map(function(g) { return U.b("gesto", g[0], g[1]); })) : "") +
			(N.rango ? "<h4>Duelo</h4>" + U.fila([U.b("duelo", q, "Jugar contra " + (q === "encapuchado" ? "él" : Game.Banco.nombre(q))), U.b("mirar", q, "Ver el duelo", {nota: "La IA juega por ti"})]) : "") +
			(N.tienda ? "<h4>Tienda</h4>" + U.fila([U.b("tienda", q, "Entrar en su tienda")]) : "") + "</div></div>" +
			U.sec("Conversaciones", l.length ? U.botonesEscena(l, true) : "<p>No habla en ninguna escena: solo en los duelos.</p>") +
			U.sec("Lo que dice en los duelos", Object.keys(f).filter(function(k) { return f[k].length; }).map(function(k) { return "<h4>" + (U.MOMENTOS[k] || k) + "</h4><ul>" + f[k].map(function(t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>"; }).join("") || "<p>Nada todavía.</p>");
	},
	/** Claves de los efectos de sonido del juego. */
	claves: function() { return Object.keys(Game.Sound).filter(function(k) { return /^[A-Z][A-Z0-9_]+$/.test(k) && Game.Sound[k] && typeof Game.Sound[k] === "object"; }).sort(); },
	htmlPantalla: function(v) {
		var U = Game.BancoUI;
		return '<div class="av-diario bp-caja"><header><h2>Banco de pruebas</h2><button type="button" data-bp="cerrar">Volver</button></header>' +
			'<div class="pestanas" role="group" aria-label="Secciones">' + U.SECCIONES.map(function(x) { return U.b("seccion", x[0], x[1], {si: x[0] === U.seccion}); }).join("") + "</div>" +
			'<p class="bp-dicho" role="status">' + U.dicho + "</p>" + '<div class="bp-cuerpo bp-' + U.seccion + '">' + U.html[U.seccion](v) + "</div></div>";
	},

	// ---------------------------------------------------------------- pantalla
	pintar: function(foco, arriba) {
		var U = Game.BancoUI, e = U.el(), y, b;
		if (!e) return;
		y = e.scrollTop;
		e.innerHTML = U.htmlPantalla(Game.Aventura.leer());
		Game.MochilaUI.pintar(e);
		e.scrollTop = arriba ? 0 : y;
		b = foco && e.querySelector && e.querySelector(foco);
		if (b && b.focus) b.focus({preventScroll: true});
	},
	/** Abre el banco, encima del menú principal. Sin haber puesto la contraseña en esta visita, la pide. */
	abrir: function(seccion) {
		var U = Game.BancoUI, e = U.el();
		if (!e) return false;
		if (!Game.Banco.abierto && !Game.Clave.abierta) { Game.Clave.pedir(function() { Game.Clave.abierta = true; U.abrir(seccion); }); return false; }
		Game.Banco.abierto = true;
		Game.Banco.auto = false;
		if (Game.Titulo.panel !== "pruebas") { Game.Clave.abierta = true; Game.Titulo.irA("pruebas"); }
		if (seccion) U.seccion = seccion;
		U.dicho = "";
		Game.Sound.play("PANEL_OPEN");
		e.hidden = false;
		U.pintar('[data-bp="cerrar"]', true);
		return true;
	},
	cerrar: function() {
		var U = Game.BancoUI, e = U.el();
		if (!U.abierto()) return;
		U.callar();
		e.hidden = true;
		e.innerHTML = "";
		if (Game.Titulo.visible()) { Game.Sound.play("PANEL_CLOSE"); Game.Titulo.marcar(); }
	},
	/** «Volver» y Esc: de la imagen en grande y de la ficha de un personaje, atrás; si no, al menú. */
	atras: function() {
		var U = Game.BancoUI, e = U.el(), l = e && e.querySelector && e.querySelector(".bp-lupa");
		if (l) { l.parentNode.removeChild(l); return; }
		if (U.seccion === "personajes" && U.quien) { U.accion("quien", ""); return; }
		U.cerrar();
	},
	/** Vuelve la música del menú y se calla lo demás. */
	callar: function() {
		var U = Game.BancoUI;
		if (U.suena) Game.Sound.musica("menu", true);
		U.suena = "";
		Game.Sonoro.callar();
		Game.Gestos.callar();
	},
	/** Repinta con un mensaje de lo que acaba de pasar. `si` = false: no se pudo apartar la partida de verdad. */
	contar: function(si, texto, foco) {
		var U = Game.BancoUI;
		U.dicho = si === false ? "No hay sitio en este navegador para guardar la copia de tu partida, así que no se cambió nada." : texto;
		Game.Sound.play(si === false ? "INVALID" : "MANA_GAIN");
		U.pintar(foco);
		U.aviso();
		return si !== false;
	},
	alMapa: function(nodo, hoja) {
		var U = Game.BancoUI;
		U.dicho = "";
		U.callar();
		Game.MapaUI.abrir(nodo || undefined);
		if (hoja) Game.MapaUI.abrirHoja(hoja);
	},
	duelo: function(q, o) {
		var U = Game.BancoUI;
		U.callar();
		if (!Game.Banco.duelo(q, o)) { U.contar(true, "No se pudo empezar ese duelo."); return; }
		U.cerrar();
		U.menu();
	},
	accion: function(k, x, t) {
		var U = Game.BancoUI, B = Game.Banco, foco = '[data-bp="' + k + '"]' + (x ? '[data-x="' + x + '"]' : ""), r, v, E;
		switch (k) {
		case "cerrar": U.cerrar(); break;
		case "seccion": Game.Sound.play("BUTTON"); U.seccion = x; U.quien = ""; U.dicho = ""; U.pintar('.pestanas [data-x="' + x + '"]', true); break;
		case "lista": Game.Sound.play("BUTTON"); U.abiertas[x] = !U.abiertas[x]; U.pintar(foco); break;
		case "mano": Game.Sound.play("BUTTON"); U.mano = x; U.pintar(x ? foco : ""); break;
		case "nivel": Game.Sound.play("BUTTON"); U.nivel = x; U.pintar(x ? foco : ""); break;
		case "ver": Game.Sound.play("BUTTON"); U.ver = !!x; U.pintar(x ? foco : ""); break;
		case "quien": Game.Sound.play("BUTTON"); r = U.quien; U.quien = x; U.cara = "neutral"; U.pintar(x ? "" : '[data-x="' + r + '"]', !!x); break;
		case "persona": Game.Sound.play("BUTTON"); U.seccion = "personajes"; U.quien = x; U.cara = "neutral"; U.dicho = ""; U.pintar("", true); break;
		case "galeria": Game.Sound.play("BUTTON"); U.seccion = "arte"; U.quien = ""; U.dicho = ""; U.abiertas["a:" + x] = true; U.pintar('[data-bp="lista"][data-x="a:' + x + '"]', true); if (document.activeElement && document.activeElement.scrollIntoView) document.activeElement.scrollIntoView(); break;
		case "cara": U.cara = x; Game.Gestos.probar(U.quien, Game.Gestos.DE_EXPRESION[x]); U.pintar(foco); break;
		case "gesto": Game.Gestos.probar(U.quien, x); break;
		case "volver": B.volver(); if (Game.Titulo.rellenarNiveles) Game.Titulo.rellenarNiveles(); U.contar(true, "Ya estás otra vez en tu partida de verdad."); break;
		case "coronas": r = x === "todo" ? B.coronas(B.TODO_EL_DINERO) : x === "0" ? B.coronas(0) : B.coronas(+x, true); U.contar(r, "Ahora tienes " + Game.Economia.cr(Game.Aventura.leer().nudos) + ".", foco); break;
		case "album": U.contar(B.album(), "Álbum desbloqueado. Lo ves en Invocador → Álbum, y las cartas ya valen para tus mazos de la Historia.", foco); break;
		case "premios": U.contar(B.premios(), "Ya tienes todos los premios. Están en Invocador → Premios y en la Mochila del mapa.", foco); break;
		case "conocer": U.contar(B.conocerTodos(), "Ya conoces a todo el mundo, por su nombre.", foco); break;
		case "lecciones": U.contar(B.lecciones(), "Todas las lecciones salen como hechas.", foco); break;
		case "niveles": r = B.apartar(); if (r) Game.Progreso.alternarTodo(); U.contar(r, Game.Progreso.todo() ? "Todos los niveles de Versus están abiertos." : "Los niveles vuelven a abrirse uno a uno.", foco); break;
		case "reiniciar": U.contar(B.reiniciar(x === "historia"), x === "historia" ? "La Historia empieza otra vez desde el prólogo." : "Todo está como el primer día.", foco); break;
		case "mapa": U.contar(B.mapa(), "Todo el mapa está abierto.", foco); break;
		case "victorias": U.contar(B.victorias(+x), "Llevas " + Game.Aventura.leer().contadores.ganadas + " victorias.", foco); break;
		case "saltar": r = B.saltar(+x, U.mano || "abierta"); if (U.contar(r, "")) U.alMapa(Game.Aventura.nodo(r) ? r : ""); break;
		case "evento": r = B.evento(x); U.aviso(); if (r) U.alMapa(r.nodo, r.hoja); else U.contar(B.activo(), "Ese evento no tiene sitio ahora mismo. Salta antes a un capítulo más avanzado.", foco); break;
		case "abrir":
			if (x === "album") Game.AlbumUI.abrir(); else if (x === "premios") Game.Premios.abrir(); else if (x === "mazos") { Game.Sound.play("PANEL_OPEN"); Game.Mazos.abrir(); } else U.alMapa();
			break;
		case "tienda":
			r = B.cambiar(function(w) { B.hasta(2, w); });
			if (r) { Game.TiendaUI.abrir(x, function() { Game.Sonoro.callar(); Game.Sound.musica("menu"); U.pintar(foco); }); U.aviso(); } else U.contar(r, "");
			break;
		case "duelo": U.duelo(x, {nivel: U.seccion === "duelos" ? U.nivel : "", ver: U.seccion === "duelos" && U.ver}); break;
		case "mirar": U.duelo(x, {ver: true}); break;
		case "especial": E = B.ESPECIALES.filter(function(y) { return y[0] === x; })[0]; U.duelo(E[3], {modo: E[4], nivel: U.seccion === "duelos" ? U.nivel : "", ver: U.seccion === "duelos" && U.ver}); break;
		case "escena":
			x = x.split("|"); r = B.lugarDeEscena(x[0]); U.callar(); v = B.guion(U.mano);
			Game.NovelaUI.abrir({escena: x[0], sec: x[1], nodo: r, npc: /:/.test(x[1]) && Game.NPCS[x[1].split(":")[1]] ? x[1].split(":")[1] : r ? Game.Aventura.npcDe(r, v) : "", repaso: true, v: v}, function() { Game.Sonoro.callar(); Game.Sound.musica("menu"); U.pintar('[data-x="' + x.join("|") + '"]'); });
			break;
		case "lupa": Game.Sound.play("BUTTON"); U.lupa(x); break;
		case "lupa-no": U.atras(); break;
		case "muestra": Game.AlbumUI.abrir({todo: true}); break;
		case "revelar": if (B.apartar()) { U.revelar(); U.aviso(); } else U.contar(false); break;
		case "pista": U.callar(); U.suena = x; Game.Sound.ponerPista(x); U.pintar(foco); break;
		case "lugar": U.callar(); U.suena = x; Game.Sound.ponerPista(""); Game.Sonoro.poner(x); U.pintar(foco); break;
		case "callar": U.callar(); U.pintar(foco); break;
		case "sonido": Game.Sound.play(x); break;
		case "mesa": U.callar(); if (B.mesa()) { U.cerrar(); U.pintarMesa(); } break;
		case "vehiculo": if (B.cambiar(function(w) { B.hasta(2, w); })) { U.alMapa(); Game.MochilaUI.animar(x, function() { /* solo se mira */ }); } break;
		case "nubes": if (B.cambiar(function(w) { w.descubiertos = []; w.zonas = []; w.nuevos = []; w.superados = []; w.previos = []; w.lugar = Game.AVENTURA.INICIO; w.vistas["prologo:antes"] = 1; B.hacer("umbra/molen", w); B.hacer("umbra/faroles", w); w.lugar = "umbra/faroles"; })) U.alMapa("umbra/faroles"); break;
		case "modo": U.cerrar(); Game.elegirModo(x); break;
		case "panel": Game.Viewer.open(x); break;
		case "acertijo": U.cerrar(); Game.Tutorial.iniciar(Game.Tablon.BASE + +x); break;
		case "aprender": U.cerrar(); Game.Titulo.irA("aprender"); break;
		case "fisicas": if (x === "nfc") Game.NfcUI.abrir(); else Game.ChipsUI.abrir(); break;
		case "datos": Game.EstadisticasUI.abrir(); break;
		case "revision": Game.Titulo.abrirRevision(x); break;
		case "basico": window.location.href = "basico/index.html"; break;
		}
	},
	lupa: function(url) {
		var e = Game.BancoUI.el(), d;
		if (!e || !e.appendChild || typeof document.createElement !== "function") return;
		d = document.createElement("button");
		d.type = "button";
		d.className = "bp-lupa";
		d.setAttribute("data-bp", "lupa-no");
		d.setAttribute("aria-label", "Cerrar la imagen");
		d.innerHTML = '<img src="' + Game.Tutorial.esc(url) + '" alt="">';
		e.appendChild(d);
		if (d.focus) d.focus();
	},
	/** Tres cartas de rarezas distintas que se revelan otra vez en el Álbum, con los datos de prueba. */
	revelar: function() {
		var d = Game.Album.leer(), ahora = Date.now();
		[1, 4, 5].forEach(function(r) {
			var c = Game.CARTAS.filter(function(y) { return y.rarity === r && Game.cartaDisponible(y.id); })[0];
			if (!c) return;
			delete d.cartas[c.id];
			Game.Album.poner.obtener(d, c.id, ahora);
		});
		Game.Album.guardar(d);
		Game.AlbumUI.abrir();
	},

	// ---------------------------------------------------------------- fuera del banco
	/** «Estás usando datos de prueba», en el menú principal. */
	aviso: function() { var e = typeof document !== "undefined" && document.getElementById ? document.getElementById("banco-aviso") : null; if (e) e.hidden = !Game.Banco.activo(); },
	/** Al volver al menú principal o empezar otra partida. */
	recoger: function() { var m = document.getElementById("banco-mesa"); Game.Banco.mesaPuesta = false; if (m) { m.hidden = true; m.innerHTML = ""; } Game.BancoUI.aviso(); },
	/** Herramientas del menú de la partida: solo en un duelo de prueba o con datos de prueba. */
	menu: function() {
		var e = document.getElementById("menu-banco"), em = e && e.querySelector ? e.querySelector('[data-banco-menu="auto"] em') : null, mesa = Game.Banco.mesaPuesta;
		if (!e) return;
		e.hidden = !Game.Banco.enPartida() || mesa;
		if (em) em.textContent = Game.Banco.auto ? "Sí" : "No";
	},
	accionMenu: function(k) {
		if (!Game.Banco.enPartida()) return;
		if (k === "auto") { Game.Sound.play("BUTTON"); Game.Banco.auto = !Game.Banco.auto; Game.BancoUI.menu(); return; }
		Game.Menu.close();
		if (k === "banco") { Game.Titulo.mostrar(); Game.BancoUI.abrir(); }
		else Game.instance.terminarYa(k === "ganar");
	},
	pintarMesa: function() {
		var U = Game.BancoUI, e = document.getElementById("banco-mesa"), esc = Game.Tutorial.esc;
		if (!e) return;
		e.innerHTML = '<label><span>Efecto</span><select id="bm-lista">' + Game.Banco.efectos().map(function(g) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function(x) { return '<option value="' + x[0] + '">' + esc(x[1]) + "</option>"; }).join("") + "</optgroup>"; }).join("") + "</select></label>" +
			'<button type="button" data-bm="ver">Ver</button><button type="button" data-bm="siguiente">Siguiente</button><button type="button" data-bm="salir">Salir</button>';
		e.hidden = false;
		U.efecto = "";
	},
	/** La barra de la mesa: ver el elegido, pasar al siguiente o volver al banco. */
	accionMesa: function(k) {
		var s = document.getElementById("bm-lista"), n = s && s.options ? s.options.length : 0;
		if (k === "salir") { Game.Titulo.mostrar(); Game.BancoUI.abrir("efectos"); return; }
		if (!s) return;
		if (k === "siguiente" && Game.BancoUI.efecto && n) s.selectedIndex = (s.selectedIndex + 1) % n;
		Game.BancoUI.efecto = s.value;
		Game.instance.efectoDeMesa(s.value);
	},
	setup: function() {
		var U = Game.BancoUI, m = document.getElementById("menu-banco"), e = document.getElementById("banco-mesa");
		var atributo = function(ev, caja, a) { var t = ev.target; while (t && t !== caja && !(t.getAttribute && t.getAttribute(a))) t = t.parentNode; return t && t !== caja ? t.getAttribute(a) : ""; };
		Game.Premios.escuchar(U, "data-bp", "data-x");
		U.aviso();
		if (m && m.addEventListener) m.addEventListener("click", function(ev) { var k = atributo(ev, m, "data-banco-menu"); if (k) U.accionMenu(k); }, false);
		if (!e || !e.addEventListener) return;
		e.addEventListener("click", function(ev) { var k = atributo(ev, e, "data-bm"); if (k) U.accionMesa(k); }, false);
		e.addEventListener("change", function() { U.accionMesa("ver"); }, false);
		["mousedown", "mouseup", "mousemove", "touchstart", "touchend", "touchmove", "keydown"].forEach(function(n) { e.addEventListener(n, function(ev) { ev.stopPropagation(); }, false); });
	}
};
