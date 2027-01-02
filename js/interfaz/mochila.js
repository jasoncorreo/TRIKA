"use strict";

/**
 * MOCHILA (30-dic-2026): lo que se compra o se gana en la Aventura y no es una carta. Se abre desde el mapa (botón «Mochila» o tecla B), en el mismo panel que
 * el Diario y el Códice: billetes y adónde llevan, mapas y llaves, adornos para ponerse y recuerdos. La lógica está en js/juego/bazar.js; los dibujos de los
 * adornos, en js/grafica/adornos.js. También aquí: la animación del viaje rápido y los dibujos de los objetos (los usa la tienda).
 */
Game.MochilaUI = {
	/** Dibujos de lo que no es adorno: mapa, llave, billetes y trastos. */
	icono: function(id) {
		var d = {
			revision: '<rect x="12" y="24" width="40" height="30" rx="4" fill="#8a5a34" stroke="#3a2414" stroke-width="2.5"/><path d="M12 24h40l-6-12H18z" fill="#a8733c" stroke="#3a2414" stroke-width="2.5" stroke-linejoin="round"/><path d="M12 34h40M12 44h40M25 24v30M39 24v30" stroke="#3a2414" stroke-width="2"/><g fill="#e8c06a"><circle cx="18.5" cy="29" r="1.800"/><circle cx="32" cy="29" r="1.800"/><circle cx="45.500" cy="29" r="1.800"/><circle cx="18.500" cy="39" r="1.800"/><circle cx="32" cy="39" r="1.800"/><circle cx="45.500" cy="39" r="1.800"/><circle cx="18.500" cy="49" r="1.800"/><circle cx="32" cy="49" r="1.800"/><circle cx="45.500" cy="49" r="1.800"/></g><path d="M20 18c8-8 16 4 26-6" fill="none" stroke="#ffe08a" stroke-width="2.500" stroke-linecap="round"/>',
			lectura: '<rect x="8" y="16" width="24" height="36" rx="3" transform="rotate(-14 20 34)" fill="#8f2f3c" stroke="#3a1218" stroke-width="2"/><rect x="32" y="16" width="24" height="36" rx="3" transform="rotate(14 44 34)" fill="#8f2f3c" stroke="#3a1218" stroke-width="2"/><rect x="20" y="11" width="24" height="38" rx="3" fill="#efe2c0" stroke="#5a3b22" stroke-width="2.5"/><path d="M32 18v20M25 22h14M25 22l-4 9h8zM39 22l-4 9h8z" fill="none" stroke="#8a5a24" stroke-width="2" stroke-linejoin="round"/>',
			mapa: '<path d="M8 14l16-5 16 5 16-5v41l-16 5-16-5-16 5z" fill="#e6cf9a" stroke="#6d4c25" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 9v41M40 14v41" stroke="#b08a50" stroke-width="2"/><path d="M13 40c8-2 9-12 18-11s9 5 12 3" fill="none" stroke="#6d4c25" stroke-width="2.5" stroke-dasharray="4 3"/><path d="M43 24l8 9M51 24l-8 9" stroke="#b23f3a" stroke-width="4" stroke-linecap="round"/>',
			llave: '<circle cx="20" cy="22" r="11" fill="none" stroke="#d9a94c" stroke-width="6"/><path d="M28 30l24 24M44 46l6-6M38 40l5-5" stroke="#d9a94c" stroke-width="6" stroke-linecap="round"/><circle cx="20" cy="22" r="4" fill="#8a5a24"/>',
			tren: '<path d="M8 46h48" stroke="#8d93a5" stroke-width="3"/><path d="M12 22h20v18H12z" fill="#7a3b2c"/><rect x="15" y="25" width="7" height="7" fill="#ffe0a0"/><rect x="30" y="28" width="22" height="12" rx="6" fill="#3e4a5c"/><path d="M44 28v-9h6v9z" fill="#2a3240"/><path d="M47 16c0-6 8-4 7-10" fill="none" stroke="#cfd5e2" stroke-width="3" stroke-linecap="round"/><g fill="#c99a5b" stroke="#2a3240" stroke-width="2.5"><circle cx="18" cy="43" r="5"/><circle cx="32" cy="43" r="5"/><circle cx="46" cy="43" r="5"/></g>',
			carruaje: '<path d="M4 54h56" stroke="#8d93a5" stroke-width="3"/><path d="M14 16h32c3 8 3 16-3 23H19c-6-6-7-15-5-23z" fill="#7a2f3a" stroke="#d8a84a" stroke-width="2.5" stroke-linejoin="round"/><rect x="23" y="21" width="15" height="11" rx="2" fill="#ffe0a0" stroke="#4a1a22" stroke-width="2"/><path d="M46 27h9l3 9H45" fill="#5a3b22"/><path d="M55 27c2-6-1-10 3-13" fill="none" stroke="#5a3b22" stroke-width="2.5" stroke-linecap="round"/><g fill="none" stroke="#c99a5b" stroke-width="3"><circle cx="19" cy="45" r="8"/><circle cx="43" cy="46" r="7"/></g><path d="M19 37v16M11 45h16M43 39v14M36 46h14" stroke="#c99a5b" stroke-width="2"/>',
			bolsa: '<path d="M24 18h16l-3 7c12 6 16 17 13 26-1 4-4 6-8 6H22c-4 0-7-2-8-6-3-9 1-20 13-26z" fill="#a8733c" stroke="#4a2f14" stroke-width="2.5" stroke-linejoin="round"/><path d="M22 10l4 8h12l4-8c-3 3-5 0-7 2-2-3-4-3-6 0-2-2-4 1-7-2z" fill="#c48d50" stroke="#4a2f14" stroke-width="2" stroke-linejoin="round"/><path d="M25 22h14" stroke="#d8c79a" stroke-width="3.500" stroke-linecap="round"/><circle cx="32" cy="42" r="7.500" fill="#e8c06a" stroke="#7a5420" stroke-width="2"/>',
			barco: '<path d="M32 8v32" stroke="#6d4c25" stroke-width="3"/><path d="M34 11c12 4 17 14 16 24H34z" fill="#f2ead6"/><path d="M30 15c-9 4-13 12-13 20h13z" fill="#d8c79a"/><path d="M8 40h48l-7 13H15z" fill="#8a5a34"/><path d="M4 56c5-4 9 4 14 0s9 4 14 0 9 4 14 0 9 4 14 0" fill="none" stroke="#5aa9ff" stroke-width="3"/>',
			volador: '<ellipse cx="32" cy="19" rx="23" ry="13" fill="#b0483e"/><path d="M32 6c-6 4-6 22 0 26 6-4 6-22 0-26z" fill="#e8c06a"/><path d="M16 29l4 13M48 29l-4 13" stroke="#6d4c25" stroke-width="2"/><path d="M14 42h36l-6 11H20z" fill="#8a5a34"/><path d="M50 44l9-5v13z" fill="#e8c06a"/><path d="M6 58c5-3 8 2 12 0M44 60c5-3 8 2 12 0" fill="none" stroke="#dfe6f5" stroke-width="3" stroke-linecap="round"/>',
			cronica: '<path d="M12 10h34a6 6 0 0 1 6 6v38H18a6 6 0 0 1-6-6z" fill="#5a3b22" stroke="#2a1a0e" stroke-width="2.5"/><path d="M18 16h28v30H18z" fill="#efe2c0"/><path d="M23 40v-8M29 40V26M35 40v-5M41 40V22" stroke="#b23f3a" stroke-width="4"/>',
			leyendas: '<path d="M32 16c-6-5-15-6-24-4v36c9-2 18-1 24 4 6-5 15-6 24-4V12c-9-2-18-1-24 4z" fill="#efe2c0" stroke="#5a3b22" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 16v36" stroke="#5a3b22" stroke-width="2"/><path d="M14 21c5-1 9 0 13 2M14 28c5-1 9 0 13 2M14 35c5-1 9 0 13 2" fill="none" stroke="#a78a58" stroke-width="2"/><path d="M44 21l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z" fill="#d8a84a"/>',
			familias: '<rect x="9" y="12" width="13" height="42" rx="2" fill="#8a2f2a" stroke="#2a1210" stroke-width="2"/><rect x="24" y="16" width="13" height="38" rx="2" fill="#2f5a86" stroke="#101c2a" stroke-width="2"/><rect x="39" y="10" width="14" height="44" rx="2" fill="#3f7a44" stroke="#12240f" stroke-width="2"/><path d="M9 20h13M9 46h13M24 24h13M24 46h13M39 18h14M39 46h14" stroke="#e8c06a" stroke-width="2.5"/>',
			personajes: '<path d="M14 8h36v48H14z" fill="#7a2f34" stroke="#2a1012" stroke-width="2.5"/><path d="M20 8v48" stroke="#2a1012" stroke-width="2"/><rect x="25" y="16" width="20" height="24" rx="2" fill="#f0e3bf" stroke="#d8a84a" stroke-width="2"/><circle cx="35" cy="24" r="4.5" fill="#8a5a34"/><path d="M27.500 39c0-6 3-9 7.500-9s7.500 3 7.500 9z" fill="#8a5a34"/><path d="M26 47h18" stroke="#d8a84a" stroke-width="2.5"/>',
			mentores: '<path d="M14 8h36v48H14z" fill="#2c4a78" stroke="#101c2e" stroke-width="2.5"/><path d="M20 8v48" stroke="#101c2e" stroke-width="2"/><circle cx="35" cy="30" r="12" fill="#16233c" stroke="#d8a84a" stroke-width="2"/><path d="M27 22l3 4h10l3-4v13c0 4-3 6-8 6s-8-2-8-6z" fill="#8fc7ee"/><circle cx="31.500" cy="31" r="2.600" fill="#ffd766"/><circle cx="38.500" cy="31" r="2.600" fill="#ffd766"/><path d="M26 49h18" stroke="#d8a84a" stroke-width="2.5"/>',
			paginas: '<path d="M20 8h28v38H20z" fill="#cbb98c" stroke="#5a3b22" stroke-width="2"/><path d="M15 13h28v38H15z" fill="#e2d3aa" stroke="#5a3b22" stroke-width="2"/><path d="M10 18h28v38H10z" fill="#f6ecd0" stroke="#5a3b22" stroke-width="2"/><path d="M15 24h8v11h-8zM26 24h8v11h-8zM15 39h8v11h-8zM26 39h8v11h-8z" fill="none" stroke="#b08a50" stroke-width="2"/>',
			huecos: '<path d="M14 20h36v34H14z" fill="#6d4c25" stroke="#2a1a0e" stroke-width="2.5"/><path d="M19 10h26v14H19z" fill="#f2ead6" stroke="#5a3b22" stroke-width="2"/><path d="M14 20h36l-4 12H18z" fill="#8a6434" stroke="#2a1a0e" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="34" r="4.5" fill="#e8c06a" stroke="#6d4c25" stroke-width="2"/>',
			historia: '<path d="M14 54V12" stroke="#6d4c25" stroke-width="5" stroke-linecap="round"/><path d="M14 14h32l8 8-8 8H14z" fill="#d9a94c" stroke="#5a3b22" stroke-width="2.5" stroke-linejoin="round"/><path d="M22 22h18" stroke="#5a3b22" stroke-width="3" stroke-linecap="round"/>',
			secreto: '<path d="M10 16h44v34H10z" fill="#efe2c0" stroke="#5a3b22" stroke-width="2.5" stroke-linejoin="round"/><path d="M10 16l22 19 22-19" fill="none" stroke="#5a3b22" stroke-width="2.5"/><circle cx="32" cy="36" r="8" fill="#b23f3a" stroke="#6a1f1c" stroke-width="2"/>',
			rival: '<path d="M12 8h34v48H12z" fill="#efe2c0" stroke="#5a3b22" stroke-width="2.5" stroke-linejoin="round"/><circle cx="29" cy="22" r="6" fill="#8a5a34"/><path d="M19 38c1-7 19-7 20 0z" fill="#8a5a34"/><path d="M18 45h14M18 50h10" stroke="#5a3b22" stroke-width="2.5" stroke-linecap="round"/><circle cx="44" cy="42" r="9" fill="#bfe0ee" fill-opacity=".75" stroke="#d9a94c" stroke-width="3.5"/><path d="M50 49l7 8" stroke="#d9a94c" stroke-width="5" stroke-linecap="round"/>',
			chisme: '<path d="M8 12h34v22H24l-8 9v-9H8z" fill="#f07aa8" stroke="#6a2444" stroke-width="2.5" stroke-linejoin="round"/><path d="M46 24h10v20h-6v8l-8-8H28v-4" fill="#7fd0ae" stroke="#23513f" stroke-width="2.5" stroke-linejoin="round"/>',
			trasto: '<path d="M16 24h32l-4 32H20z" fill="#6b7080" stroke="#2a3040" stroke-width="2.5"/><path d="M12 20h40v5H12zM26 14h12v6H26z" fill="#8d93a5" stroke="#2a3040" stroke-width="2.5"/><path d="M25 30l2 20M32 30v20M39 30l-2 20" stroke="#2a3040" stroke-width="2.5"/>'
		}[id];
		return d ? '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + d + "</svg>" : "";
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
		return l.length ? '<section><h3>Encargos</h3><ul class="mo-lista">' + l.map(function(o) { return "<li>" + Game.TiendaUI.icono(o.id) + "<div><b>" + esc(o.nombre) + "</b><br><small>" + esc(o.texto) + "</small></div></li>"; }).join("") + "</ul></section>" : "";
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
			return "<li>" + M.icono("trasto") + "<div><b>" + esc(t.nombre) + "</b>" + (n > 1 ? " × " + n : "") + "<br><small>" + esc(t.texto) + "</small></div></li>";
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
