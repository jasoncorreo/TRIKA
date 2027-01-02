"use strict";

/**
 * MOCHILA (30-dic-2026): lo que se compra o se gana en la Aventura y no es una carta. Se abre desde el mapa (botón «Mochila» o tecla B), en el mismo panel que
 * el Diario y el Códice: billetes y adónde llevan, mapas y llaves, adornos para ponerse y recuerdos. La lógica está en js/juego/bazar.js; los dibujos de los
 * adornos, en js/grafica/adornos.js. También aquí: la animación del viaje rápido y los dibujos de los objetos (los usa la tienda).
 */
Game.MochilaUI = {
	/** Objetos pintados (1-ene-2027): img/aventura/objetos/<id>.webp, 200 x 200 y sin fondo. Las fundas de más para mazos usan la caja sencilla. */
	OBJETOS: ["tren", "carruaje", "barco", "volador", "mapa", "llave", "bolsa", "cronica", "leyendas", "familias", "personajes", "mentores", "paginas", "huecos", "revision", "lectura", "historia", "secreto", "rival", "chisme",
		"hebra", "boton", "hilo", "aguja", "borrador", "banana", "manzana", "calcetin", "lana", "tapon"],
	rutaObjeto: function(id) { return id === "huecos" ? "img/aventura/cajas/caj_cordel.webp" : "img/aventura/objetos/" + id + ".webp"; },
	/** El dibujo de un objeto; "" si no lo hay. Lo que venden las gemelas sin dibujo propio usa el de los chismes. */
	icono: function(id) {
		var M = Game.MochilaUI, x = id === "paradero" || id === "rumor" ? "chisme" : id;
		return M.OBJETOS.indexOf(x) < 0 ? "" : '<img class="objeto" src="' + M.rutaObjeto(x) + '" width="64" height="64" alt="" draggable="false">';
	},
	/** Dibujo de un adorno: lienzo (lo pinta `pintar`) o, los de la guía, ella con él puesto. */
	muestra: function(a) {
		return a.tipo === "ulu" ? '<span class="mo-ulu" aria-hidden="true">' + Game.Trika.svg("habla", "", a.id) + "</span>" : '<canvas width="144" height="144" data-adorno="' + a.id + '" aria-hidden="true"></canvas>';
	},
	/** Pinta los lienzos de un panel. */
	pintar: function(e) {
		if (!e || !e.querySelectorAll || !Game.Adornos) return;
		Array.prototype.forEach.call(e.querySelectorAll("canvas[data-adorno]"), function(c) {
			var g = c.getContext && c.getContext("2d");
			if (g) { g.clearRect(0, 0, c.width, c.height); Game.Adornos.muestra(g, c.getAttribute("data-adorno"), c.width); }
		});
	},

	// ---------------------------------------------------------------- partes (también las usa la pantalla «Premios» del Invocador, js/interfaz/premios.js)
	/** Lo que se le ha añadido al Álbum, con el botón para abrir cada libro. */
	htmlLibros: function(v) {
		var M = Game.MochilaUI, esc = Game.Tutorial.esc, l = Game.BAZAR.album.funciones.filter(function(x) { return v.album.f.indexOf(x.id) >= 0; });
		return l.length ? '<ul class="mo-lista">' + l.map(function(x) { return "<li>" + M.icono(x.id) + "<div><b>" + esc(x.nombre) + "</b><br><small>" + esc(x.texto) + "</small>" + (Game.Fichas.LIBROS[x.id] ? '<br><button type="button" data-av="' + x.id + '">Abrir el libro</button>' : "") + "</div></li>"; }).join("") + "</ul>" : "";
	},
	/** Mapas del tesoro y llaves comprados. */
	htmlMapas: function(v) {
		var M = Game.MochilaUI, B = Game.Bazar, A = Game.Aventura, esc = Game.Tutorial.esc;
		var l = v.mapas.map(function(id) { var m = B.mapaDe(id); return "<li" + (v.mapa === id ? ' class="toca"' : "") + ">" + M.icono("mapa") + "<div><b>" + esc(m.nombre) + "</b><br><small>" + (v.mapa === id ? "Marca un lugar en " + esc(A.regionDe(id) ? A.grafo(A.regionDe(id)).nombre : "el mundo") + ". Alguien habrá llegado antes." : "Ya fuiste. El mapa está lleno de huellas de sapo.") + "</small></div></li>"; })
			.concat(v.compras.map(function(id) { var x = B.de("llaves", id); return "<li>" + M.icono("llave") + "<div><b>" + esc(x.nombre) + "</b><br><small>" + esc(x.texto) + "</small></div></li>"; }));
		return l.length ? '<section><h3>Mapas y llaves</h3><ul class="mo-lista">' + l.join("") + "</ul></section>" : "";
	},
	/** Cartas rotas que esperan a Tabitha y lo que les falta. */
	htmlRotas: function(v) {
		var esc = Game.Tutorial.esc, C = Game.Costura, l = C.pendientes(v);
		return l.length ? '<section><h3>Por coser</h3><ul class="mo-lista">' + l.map(function(x) { return "<li>" + C.mitades(Game.AlbumUI.mini((Game.CRIATURA_DE[x.id] || {}).id)) + "<div><b>" + esc(x.nombre) + "</b><br><small>" + esc(C.falta(x)) + (x.hebra ? " " + (Game.Nombres.sabe("tabitha", v) ? "Tabitha puede coserla." : "Falta alguien que cosa.") : "") + "</small></div></li>"; }).join("") + "</ul></section>" : "";
	},
	htmlEncargos: function(v) {
		var esc = Game.Tutorial.esc, l = v.objetos.map(function(id) { return Game.Objetos.buscar(id); }).filter(Boolean);
		return l.length ? '<section><h3>Encargos</h3><ul class="mo-lista">' + l.map(function(o) { return "<li>" + M.icono(o.id) + "<div><b>" + esc(o.nombre) + "</b><br><small>" + esc(o.texto) + "</small></div></li>"; }).join("") + "</ul></section>" : "";
	},
	/** Los adornos comprados o ganados, para ponérselos y quitárselos. */
	htmlAdornos: function(v) {
		var M = Game.MochilaUI, esc = Game.Tutorial.esc, h = ["<section><h3>Adornos</h3><p>Lo que te pongas se ve en todos los modos de juego, y solo en tu pantalla.</p>"];
		if (!v.adornos.length) return "";
		if (!Game.Adornos.activos()) h.push('<p class="av-falta">Los adornos están apagados en Opciones → Efectos y ayudas.</p>');
		Game.Adornos.TIPOS.forEach(function(tipo) {
			var l = v.adornos.map(function(id) { return Game.Bazar.de("adornos", id); }).filter(function(a) { return a.tipo === tipo; });
			if (l.length) h.push("<h4>" + esc(Game.Adornos.NOMBRE[tipo]) + '</h4><div class="mo-adornos">' + l.map(function(a) {
				var si = Game.Adornos.elegido(tipo) === a.id;
				return '<button type="button" data-av="adorno" data-npc="' + a.id + '" aria-pressed="' + si + '" title="' + esc(a.texto) + '">' + M.muestra(a) + "<b>" + esc(a.nombre) + "</b><span>" + (a.tipo === "caja" ? (si ? "En todos tus mazos" : "Para todos tus mazos") : si ? "Puesto" : "Ponértelo") + "</span></button>";
			}).join("") + "</div>");
		});
		return h.join("") + "</section>";
	},
	htmlRecuerdos: function(v) {
		var M = Game.MochilaUI, esc = Game.Tutorial.esc, l = Object.keys(v.chatarra);
		return l.length ? '<section><h3>Recuerdos de Moxy</h3><p>No sirven para nada. Ocupan sitio.</p><ul class="mo-lista">' + l.map(function(id) {
			var t = Game.Bazar.de("chatarra", id), n = v.chatarra[id];
			return "<li>" + M.icono(id) + "<div><b>" + esc(t.nombre) + "</b>" + (n > 1 ? " × " + n : "") + "<br><small>" + esc(t.texto) + "</small></div></li>";
		}).join("") + "</ul></section>" : "";
	},

	html: function(v) {
		var M = Game.MochilaUI, B = Game.Bazar, D = Game.BAZAR, A = Game.Aventura, esc = Game.Tutorial.esc, h = [], t, l, tipos = Object.keys(D.billetes).filter(function(x) { return v.billetes[x]; });
		h.push('<div class="av-diario mochila"><header><h2>Mochila</h2><button type="button" data-av="cerrar-diario">Volver al mapa</button></header>');
		if (tipos.length) h.push("<section><h3>Billetes</h3>");   // lo que no se tiene no sale (Yei, 1-ene-2027)
		tipos.forEach(function(x) {
			l = B.destinos(x, v);
			h.push('<div class="mo-billete">' + M.icono(x) + "<div><p><b>" + esc(D.billetes[x].nombre) + "</b> × " + v.billetes[x] + "</p>" + (l.length ? '<div class="mo-destinos">' + l.map(function(id) {
				return '<button type="button" data-av="billete" data-npc="' + x + "|" + id + '">' + esc(A.nodo(id).nombre) + "</button>";
			}).join("") + "</div>" : "<p>Ahora mismo no lleva a ningún sitio donde no estés ya.</p>") + "</div></div>");
		});
		if (tipos.length) h.push("</section>");
		t = Game.Album.espacio(null, v.album);
		h.push("<section><h3>Tu Álbum</h3><p>" + (t.guardadas ? (t.guardadas === 1 ? "Hay 1 carta en depósito" : "Hay " + t.guardadas + " cartas en depósito") + ": Nell guarda lo que no cabe. En las tiendas venden páginas nuevas." : t.libres ? (t.libres === 1 ? "Queda sitio para 1 carta más." : "Queda sitio para " + t.libres + " cartas más.") : "No queda sitio. En las tiendas venden páginas nuevas.") +
			(v.album.c ? " Tienes " + (v.album.c + 1) + " cajas de mazo." : "") + "</p>" + M.htmlLibros(v) + "</section>");
		if (v.bolsa) h.push('<section><h3>Bolsa para el pasaje</h3><ul class="mo-lista"><li>' + M.icono("bolsa") + "<div><b>" + Game.Economia.cr(v.bolsa) + "</b><br><small>La guarda " + esc(Game.GUIDE_NAME) + ". Solo paga el viaje a Ferrum.</small></div></li></ul></section>");
		return h.join("") + M.htmlMapas(v) + M.htmlRotas(v) + M.htmlEncargos(v) + M.htmlAdornos(v) + M.htmlRecuerdos(v) + "</div>";
	},

	/** Sonido de cada viaje. */
	SONIDO: {carruaje: "ELEM_TIERRA", tren: "ELEM_TIERRA", barco: "ELEM_AGUA", volador: "ELEM_VIENTO"},
	/** El vehículo cruza el mapa y luego se ve el destino; con efectos reducidos, se llega directamente. */
	animar: function(tipo, alFin) {
		var e = Game.MapaUI.el("av-mapa"), d;
		Game.MapaUI.sonar(Game.MochilaUI.SONIDO[tipo]);
		if (Game.MapaUI.quieto() || !e || !e.appendChild || typeof document.createElement !== "function") { alFin(); return; }
		d = document.createElement("div");
		d.className = "av-viaje " + tipo;
		d.setAttribute("aria-hidden", "true");
		d.innerHTML = "<i>" + Game.MochilaUI.icono(tipo) + "</i>";
		e.appendChild(d);
		setTimeout(function() { if (Game.MapaUI.abierto()) alFin(); }, 1500);
	}
};
