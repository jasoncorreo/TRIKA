"use strict";

/**
 * TIENDAS DE LA AVENTURA (#tienda, 25-dic-2026): cinco cartas a la vista, a precio fijo en coronas (Cr); nada de sobres, azar comprado ni dinero real. El surtido lo
 * decide Game.Economia (cambia con las victorias); la carta comprada pasa al Álbum. Se elige la carta y se compra con un segundo botón.
 * Los mercaderes de paso (js/juego/mercaderes.js) no venden cartas: solo tienen sus propios estantes. Tik y Tok atienden a dos voces.
 * Vender (31-dic-2026): las tiendas con cartas compran adornos a mitad de precio y trastos (Game.Bazar.vendibles), siempre con un segundo toque para confirmar.
 * Cuatro estantes (30-dic-2026): cartas (con la vitrina: una sola carta única), Álbum (funciones, páginas y cajas de mazo), viaje (billetes, mapas del tesoro, llaves) y adornos. Lo que no son cartas, en Game.Bazar.
 * Tabitha (1-ene-2027) tiene además el «Taller»: coser cartas rotas y revisar la colección (js/juego/costura.js).
 */
Game.TiendaUI = {
	npc: "", v: null, estante: "cartas", elegida: 0, venta: "", dice: "", alCerrar: null, dado: null, veces: 0,
	recuento: null,   // lo que contó Tabitha en esta visita
	traer: [],        // medallas ganadas al coser: se entregan al volver de su escena

	el: function() { return (typeof document !== "undefined") ? document.getElementById("tienda") : null; },
	abierta: function() { var e = Game.TiendaUI.el(); return !!e && e.hidden === false; },
	tengo: function(id) { return Game.Album.estado(id, Game.TiendaUI.datos) === "obtenida"; },
	datos: null,
	surtido: function() { var T = Game.TiendaUI; return Game.Economia.surtido(T.npc, T.v, Game.CARTAS, T.tengo); },
	/** Nombre de la rareza de una carta que quizá no se ha visto nunca (la ficha del Álbum no la dice hasta entonces). */
	rareza: function(id) { var r = Game.ALBUM.RAREZAS[Game.rarezaVisible(Game.Album.carta(id).rarity)]; return r ? r.nombre : ""; },
	/** Frase del tendero: presenta (la primera vez, si nadie te había dicho su nombre) | bienvenida | compra | sin_nudos | sin_existencias. */
	frase: function(k) { var t = Game.NPCS[Game.TiendaUI.npc].tienda, l = t && t[k]; return l && l.length ? l[Game.TiendaUI.veces++ % l.length] : ""; },

	html: function(l) {
		var T = Game.TiendaUI, esc = Game.Tutorial.esc, N = Game.NPCS[T.npc], bazar = Game.Bazar.enVenta(T.npc, T.v), c = l.filter(function(x) { return x.id === T.elegida; })[0], renovar = Game.ECONOMIA.tienda.renovar_a_mano, k, p;
		var h = '<div class="ti-caja"><header><h1>' + esc(Game.Mercaderes.nombre(T.npc, T.v)) + '</h1><span class="ti-nudos">' + Game.Economia.cr(T.v.nudos) + '</span><button type="button" data-ti="cerrar">Salir</button></header>' +
			'<div class="ti-tendero' + (N.con ? " dos" : "") + '">' + [T.npc].concat(N.con || []).map(function(q) { return '<div class="ti-figura" aria-hidden="true">' + Game.NovelaUI.htmlFigura(q, "neutral") + "</div>"; }).join("") +
			'<p role="status">' + Game.Mercaderes.voces(T.npc, T.dice).map(function(p) { return (p[0] ? "<b>" + esc(p[0]) + ":</b> " : "") + esc(p[1]); }).join("<br>") + "</p></div>";
		h += Game.Objetos.enVenta(T.npc, T.v).map(function(o) {
			return '<div class="ti-pieza ti-objeto">' + T.icono(o.id) + "<p><b>" + esc(o.nombre) + "</b><br>" + esc(o.texto) + '</p><button type="button" data-ti="objeto" data-objeto="' + o.id + '"' + (T.v.nudos < o.precio ? " disabled" : "") + ">Comprar por " + Game.Economia.cr(o.precio) + "</button></div>";
		}).join("");
		h += T.htmlEstantes(bazar);
		if (!T.estante) return h + '<p class="ti-vacia">' + esc(T.conCartas() ? "" : "Por hoy no trae nada más.") + "</p></div>";
		if (T.estante === "vender") return h + T.htmlVender() + "</div>";
		if (T.estante !== "cartas") return h + T.htmlBazar(bazar.filter(function(x) { return T.estanteDe(x) === T.estante; })) + "</div>";
		k = Game.Album.espacio(T.datos, T.v.album);
		h += '<p class="ti-sitio">' + (k.libres ? "En tu Álbum " + (k.libres === 1 ? "queda sitio para 1 carta." : "queda sitio para " + k.libres + " cartas.") : "Tu Álbum está lleno: lo que compres se queda en depósito hasta que tengas páginas nuevas.") + "</p>";
		h += T.htmlVitrina();
		h += l.length ? '<div class="ti-cartas">' + l.map(function(x) {
			k = Game.CRIATURA_DE[x.id];
			return '<button type="button" class="' + (x.vendida ? "vendida" : "") + (x.id === T.elegida ? " elegida" : "") + '" data-carta="' + x.id + '"' + (x.vendida ? " disabled" : "") + ' aria-pressed="' + (x.id === T.elegida ? "true" : "false") + '"><canvas width="232" height="232" data-pinta="' + x.id + '"></canvas><b>' +
				esc(k ? k.nombre : "") + "</b><span>" + (x.vendida ? "Tuya" : Game.Economia.cr(x.precio)) + "</span></button>";
		}).join("") + "</div>" : '<p class="ti-vacia">No queda nada que no tengas ya.</p>';
		if (c && !c.vendida) k = Game.CRIATURA_DE[c.id];
		p = Game.Codice.enVenta(T.npc, T.v);
		if (p) h += '<div class="ti-pieza"><img src="' + Game.CodiceUI.imagen(p) + '" alt=""><p><b>' + esc(p.nombre) + "</b><br>Pieza única para tu Códice.</p><button type=\"button\" data-ti=\"pieza\"" + (T.v.nudos < p.de.precio ? " disabled" : "") + ">Comprar por " + Game.Economia.cr(p.de.precio) + "</button></div>";
		h += '<footer><p>' + (c && !c.vendida ? "<b>" + esc(k ? k.nombre : "") + "</b> · " + esc(T.rareza(c.id)) : l.length ? "Elige una carta para verla de cerca." : "") + "</p>" +
			'<button type="button" class="oro" data-ti="comprar"' + (c && !c.vendida ? "" : " disabled") + ">" + (c && !c.vendida ? "Comprar por " + Game.Economia.cr(c.precio) : "Comprar") + "</button>" +
			(Game.Economia.puedeRegatear(T.npc, T.v) ? '<button type="button" data-ti="regatear">Regatear</button>' : "") +
			'<button type="button" data-ti="renovar"' + (l.length && T.v.nudos >= renovar ? "" : " disabled") + ">Ver otras por " + renovar + " Cr</button></footer>";
		return h + "</div>";
	},
	/** Estante de cada cosa. */
	estanteDe: function(x) { return x.k === "adorno" ? "adornos" : x.k === "chisme" || x.k === "lectura" ? "noticias" : x.k === "coser" || x.k === "revision" ? "taller" : /^(funcion|paginas|huecos)$/.test(x.k) ? "album" : "viaje"; },
	/** ¿Vende cartas? Los mercaderes de paso, no. */
	conCartas: function() { return !!Game.Economia.SETS[Game.TiendaUI.npc]; },
	/** Pestañas de la tienda; solo las que tienen algo, y ninguna si hay una sola. */
	htmlEstantes: function(bazar) {
		var T = Game.TiendaUI, hay = {cartas: T.conCartas()}, n = {cartas: "Cartas", noticias: "Noticias", taller: "Taller", album: "Tu Álbum", viaje: "Viaje y mapas", adornos: "Adornos", vender: "Vender"}, l;
		bazar.forEach(function(x) { hay[T.estanteDe(x)] = true; });
		hay.vender = hay.cartas && Game.Bazar.vendibles(T.v).length > 0;
		l = Object.keys(n).filter(function(k) { return hay[k]; });
		if (!hay[T.estante]) T.estante = l[0] || "";
		return l.length < 2 ? "" : '<div class="ti-estantes">' + l.map(function(k) {
			return '<button type="button" data-ti="estante" data-objeto="' + k + '" aria-pressed="' + (T.estante === k) + '">' + n[k] + "</button>";
		}).join("") + "</div>";
	},
	/** La carta única: una sola, siempre a la vista, y la cosa más cara de la tienda. */
	htmlVitrina: function() {
		var T = Game.TiendaUI, x = Game.Bazar.vitrina(T.npc, T.v, T.tengo), esc = Game.Tutorial.esc, k = x && Game.CRIATURA_DE[x.id];
		if (!x) return "";
		return '<div class="ti-vitrina"><canvas width="232" height="232" data-pinta="' + x.id + '"></canvas><div><h2>En la vitrina</h2><p><b>' + esc(k ? k.nombre : "") + "</b> · " + esc(T.rareza(x.id)) + "</p><p>Una sola, y no hay otra igual en la tienda. Se queda ahí hasta que alguien se la lleve.</p>" +
			'<button type="button" class="oro" data-ti="vitrina"' + (T.v.nudos < x.precio ? " disabled" : "") + ">Comprar por " + Game.Economia.cr(x.precio) + "</button></div></div>";
	},
	/** Lo que la tienda te compra. El primer toque pregunta y el segundo vende. */
	htmlVender: function() {
		var T = Game.TiendaUI, esc = Game.Tutorial.esc, M = Game.MochilaUI;
		return '<p class="ti-sitio">Los adornos, a mitad de precio; los trastos, por lo que den. Cartas, encargos, mapas, llaves, billetes y premios no se venden.</p>' + Game.Bazar.vendibles(T.v).map(function(x) {
			var q = x.k + "|" + x.id, si = T.venta === q;
			return '<div class="ti-pieza ti-objeto">' + (x.k === "adorno" ? M.muestra(x) : M.icono("trasto")) + "<p><b>" + esc(x.nombre) + "</b>" + (x.hay > 1 ? " <small>Tienes " + x.hay + ".</small>" : x.k === "adorno" && Game.Adornos.elegido(x.tipo) === x.id ? " <small>Lo llevas puesto.</small>" : "") + "<br>" + esc(x.texto) +
				'</p><button type="button" data-ti="vender" data-objeto="' + q + '"' + (si ? ' class="oro"' : "") + ">" + (si ? "Sí, vender por " : "Vender por ") + Game.Economia.cr(x.precio) + "</button></div>";
		}).join("");
	},
	/** Billetes, mapas, llaves o adornos. */
	htmlBazar: function(l) {
		var T = Game.TiendaUI, esc = Game.Tutorial.esc, M = Game.MochilaUI;
		if (T.estante !== "adornos") return l.map(function(x) {
			return '<div class="ti-pieza ti-objeto">' + (x.k === "coser" ? Game.Costura.mitades(Game.AlbumUI.mini((Game.CRIATURA_DE[x.carta] || {}).id)) : M.icono(x.k === "billete" || x.k === "funcion" ? x.id : x.k === "chisme" || x.k === "lectura" ? x.clase : x.k)) + "<p><b>" + esc(x.nombre) + "</b>" + (x.hay ? " <small>" + (x.k === "billete" ? "Tienes " : "Ya compraste ") + x.hay + ".</small>" : "") + "<br>" + esc(x.texto) + (x.k === "mapa" ? " <small>Un mapa sirve para un duelo.</small>" : "") +
				'</p><button type="button" data-ti="bazar" data-objeto="' + x.k + "|" + x.id + '"' + (T.v.nudos < x.precio || x.no ? " disabled" : "") + (x.k === "revision" && !x.precio ? ">Pedírselo" : ({lectura: ">Pedir una por ", coser: ">Coserla por ", revision: ">Pedírselo por "}[x.k] || ">Comprar por ") + Game.Economia.cr(x.precio)) + "</button></div>";
		}).join("") + (T.estante === "taller" && T.recuento ? Game.Costura.htmlRecuento(T.recuento) : "");
		return '<div class="mo-adornos">' + l.map(function(x) {
			var si = x.tengo && Game.Adornos.elegido(x.tipo) === x.id;
			return '<button type="button" data-ti="' + (x.tengo ? "poner" : "bazar") + '" data-objeto="adorno|' + x.id + '"' + (x.tengo ? ' aria-pressed="' + si + '"' : T.v.nudos < x.precio ? " disabled" : "") + ">" + M.muestra(x) + "<b>" + esc(x.nombre) + "</b><small>" + esc(x.texto) + "</small><span>" +
				(si ? "Puesto" : x.tengo ? "Tuyo: ponértelo" : Game.Economia.cr(x.precio)) + "</span></button>";
		}).join("") + "</div>";
	},
	/** Dibujos de los objetos clave, por id. */
	icono: function(id) {
		var d = {
			boton: '<circle cx="32" cy="32" r="22" fill="#e9dfd3" stroke="#8d7a62" stroke-width="3"/><circle cx="32" cy="32" r="16" fill="none" stroke="#b9a58c" stroke-width="2"/><path d="M17 25c4-7 11-9 17-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><g fill="#4a3f33"><circle cx="26" cy="26" r="3"/><circle cx="38" cy="26" r="3"/><circle cx="26" cy="38" r="3"/><circle cx="38" cy="38" r="3"/></g>',
			hilo: '<path d="M46 36c10 2 12 12 4 16" fill="none" stroke="#c8534a" stroke-width="2.5" stroke-linecap="round"/><rect x="18" y="18" width="28" height="28" rx="4" fill="#b23f3a"/><path d="M18 25l28-4M18 31l28-4M18 37l28-4M18 43l28-4" stroke="#e08a7c" stroke-width="2"/><rect x="13" y="10" width="38" height="8" rx="3" fill="#c99a5b" stroke="#6d4c25" stroke-width="2"/><rect x="13" y="46" width="38" height="8" rx="3" fill="#c99a5b" stroke="#6d4c25" stroke-width="2"/>',
			aguja: '<path d="M50 12c4 4 3 8 0 11L14 52 41 14c3-4 6-5 9-2z" fill="#dfe6ee" stroke="#76818f" stroke-width="2" stroke-linejoin="round"/><path d="M47 16l-6 8" stroke="#3c4552" stroke-width="3" stroke-linecap="round"/><path d="M43 21c-14-10-26 0-20 8s-8 12-13 6" fill="none" stroke="#c8534a" stroke-width="2.5" stroke-linecap="round"/>'
		}[id];
		return d ? '<svg viewBox="0 0 64 64" aria-hidden="true">' + d + "</svg>" : "";
	},
	pintar: function(foco) {
		var T = Game.TiendaUI, e = T.el(), l = T.surtido(), b, pinta;
		if (!e) return;
		e.innerHTML = T.html(l);
		pinta = function() {
			if (!e.querySelectorAll || typeof Card === "undefined") return;
			Array.prototype.forEach.call(e.querySelectorAll("canvas[data-pinta]"), function(c) {
				try { Card.dibujarVistaPrevia(c.getContext("2d"), Game.Album.carta(+c.getAttribute("data-pinta")), 208, 12); } catch (x) { /* recursos sin cargar: se reintenta */ }
			});
		};
		pinta();
		Game.MochilaUI.pintar(e);
		[200, 700, 1600].forEach(function(ms) { setTimeout(function() { if (T.abierta()) pinta(); }, ms); });
		b = foco && e.querySelector && e.querySelector(foco);
		if (b && b.focus) b.focus({preventScroll: true});
	},
	abrir: function(npc, alCerrar) {
		var T = Game.TiendaUI, e = T.el(), m = Game.MapaUI.el(), nuevo;
		if (!e || !Game.NPCS[npc] || !Game.NPCS[npc].tienda) return false;
		T.npc = npc;
		T.v = Game.Aventura.leer();
		T.datos = Game.Album.leer();
		T.elegida = 0;
		T.venta = "";
		T.estante = T.conCartas() ? "cartas" : "";
		T.alCerrar = alCerrar || null;
		T.dado = {hazanas: [], cartas: [], medallas: T.traer};
		T.recuento = null;
		nuevo = [npc].concat(Game.NPCS[npc].con || []).filter(function(q) { return Game.Nombres.conocer(q, T.v); }).length > 0;   // quien atiende se presenta al entrar
		Game.Aventura.guardar(T.v);
		T.dice = T.frase(T.surtido().length || Game.Bazar.enVenta(npc, T.v).length ? "bienvenida" : "sin_existencias");
		if (nuevo && Game.NPCS[npc].tienda.presenta) T.dice = T.frase("presenta");
		else if (Game.Aventura.azar() < 0.6) T.dice = Game.Bazar.plato(npc, T.v) || T.dice;
		if (T.traer.length) T.dice = Game.COSTURA.frases.medalla;
		T.traer = [];
		if (m) m.inert = true;
		e.hidden = false;
		Game.MapaUI.sonar("PANEL_OPEN");
		Game.MapaUI.musica(Game.NPCS[npc].tienda.musica || "tienda");
		if (Game.Sonoro) Game.Sonoro.poner("tienda");
		if (Game.Gestos) Game.Gestos.hacer(npc, "risa");   // el saludo de quien atiende
		T.pintar("[data-ti=cerrar]");
		return true;
	},
	cerrar: function() {
		var T = Game.TiendaUI, e = T.el(), m = Game.MapaUI.el(), f = T.alCerrar;
		if (!T.abierta()) return;
		e.hidden = true;
		e.innerHTML = "";
		if (m) m.inert = false;
		T.dado.medallas = T.dado.medallas.concat(Game.Medallas.revisar(T.v));   // lo comprado también cuenta
		if (T.dado.medallas.length) Game.Aventura.guardar(T.v);
		Game.MapaUI.sonar("PANEL_CLOSE");
		T.alCerrar = null;
		if (f) f(T.dado);
	},
	comprar: function() {
		var T = Game.TiendaUI, id = T.elegida, no = Game.Economia.comprar(T.npc, id, T.v, Game.CARTAS, T.tengo);
		if (no) {
			T.dice = /faltan/i.test(no) ? T.frase("sin_nudos") + " (" + no + ")" : no;
			Game.MapaUI.sonar("INVALID");
			T.pintar("[data-ti=comprar]");
			return;
		}
		no = Game.Economia.simetria(T.npc, T.v, Game.CARTAS, function(x) { return x === id || T.tengo(x); });
		T.llevar(id);
		if (no) { T.llevar(no); T.dice = T.frase("simetria"); T.pintar("[data-ti=cerrar]"); }
	},
	/** Una carta ya pagada pasa al Álbum. */
	llevar: function(id) {
		var T = Game.TiendaUI;
		Game.Album.obtener(id, Date.now(), "Tienda de " + Game.NPCS[T.npc].nombre);
		T.datos = Game.Album.leer();
		T.dado.hazanas = T.dado.hazanas.concat(Game.Aventura.hazanas(T.v, null));
		T.dado.cartas = T.dado.cartas.concat(Game.Aventura.cartasDeHazanas(T.v));   // la colección de una región también cuenta
		Game.Aventura.guardar(T.v);
		T.elegida = 0;
		T.dice = T.frase("compra") + (Game.Album.espacio(T.datos, T.v.album).deposito[id] ? " (No cabe en tu Álbum: se queda en depósito.)" : "");
		Game.MapaUI.sonar("RARE_REVEAL");
		T.pintar("[data-ti=cerrar]");
	},
	accion: function(k, objeto) {
		var T = Game.TiendaUI, q = String(objeto || "").split("|"), x;
		if (k === "cerrar") T.cerrar();
		else if (k === "vender") {
			if (T.venta !== objeto) { T.venta = objeto; Game.MapaUI.sonar("BUTTON"); T.pintar('[data-objeto="' + objeto + '"]'); return; }
			T.venta = "";
			if (!(x = Game.Bazar.vender(q[0], q[1], T.v))) return;
			Game.Aventura.guardar(T.v);
			T.dice = "Hecho: " + Game.Economia.cr(x.precio) + " por «" + x.nombre + "».";
			Game.MapaUI.sonar("MANA_GAIN");
			T.pintar("[data-ti=vender], [data-ti=cerrar]");
		}
		else if (k === "estante") { T.venta = ""; T.estante = objeto; Game.MapaUI.sonar("BUTTON"); T.pintar("[data-ti=estante][data-objeto=" + objeto + "]"); }
		else if (k === "vitrina") { if ((x = Game.Bazar.comprarVitrina(T.npc, T.v, T.tengo))) T.llevar(x); }
		else if (k === "poner") { if (Game.Adornos.poner(q[1], T.v.adornos)) { Game.MapaUI.sonar("PICK"); T.pintar('[data-objeto="' + objeto + '"]'); } }
		else if (k === "bazar") {
			if (!(x = Game.Bazar.comprar(T.npc, q[0], q[1], T.v))) return;
			Game.Aventura.guardar(T.v);
			if (q[0] === "coser") Game.Album.coser(T.v.rotas[q[1]].c);
			if (x.escena && Game.Mercaderes.en(Game.MapaUI.elegido, T.v) === T.npc) {   // la primera lectura de Celia y cada carta que cose Tabitha se cuentan en su sitio y se vuelve aquí
				T.traer = x.medallas || [];
				k = {escena: Game.Mercaderes.de(T.npc).escena, sec: x.escena, nodo: Game.MapaUI.elegido, npc: T.npc, rota: q[1]};
				T.cerrar();
				Game.MapaUI.contar(k);
				return;
			}
			if (x.medallas) T.dado.medallas = T.dado.medallas.concat(x.medallas);
			if (x.recuento) T.recuento = x.recuento;
			T.dice = x.dice || T.frase("compra");   // lo que se paga a Tik y Tok, o a Celia y a Tabitha, es que lo cuenten
			Game.MapaUI.sonar(/^(mapa|funcion)$/.test(q[0]) || (x.medallas && x.medallas.length) ? "RARE_REVEAL" : "BUTTON");
			T.pintar(q[0] === "adorno" ? '[data-objeto="' + objeto + '"]' : "[data-ti=cerrar]");
		}
		else if (k === "objeto" && (k = Game.Objetos.comprar(T.npc, objeto, T.v))) {
			Game.Aventura.guardar(T.v);
			T.dice = k.tiendas[T.npc];
			Game.MapaUI.sonar("BUTTON");
			T.pintar("[data-ti=cerrar]");
		}
		else if (k === "comprar") T.comprar();
		else if (k === "regatear" && Game.Economia.puedeRegatear(T.npc, T.v)) {
			T.dice = T.frase(Game.Economia.regatear(T.npc, T.v) ? "regateo_si" : "regateo_no");
			Game.Aventura.guardar(T.v);
			Game.MapaUI.sonar(T.v.tiendas[T.npc].d ? "MANA_GAIN" : "BUTTON");
			T.pintar("[data-ti=cerrar]");
		}
		else if (k === "pieza" && (k = Game.Codice.comprar(T.npc, T.v))) {
			T.dado.piezas = (T.dado.piezas || []).concat(k);
			Game.Aventura.guardar(T.v);
			T.dice = T.frase("compra");
			Game.MapaUI.sonar("RARE_REVEAL");
			T.pintar("[data-ti=cerrar]");
		}
		else if (k === "renovar" && Game.Economia.renovar(T.npc, T.v)) {
			Game.Aventura.guardar(T.v);
			T.elegida = 0;
			T.dice = T.frase("bienvenida");
			Game.MapaUI.sonar("BUTTON");
			T.pintar("[data-ti=renovar]");
		}
	},
	elegir: function(id) {
		var T = Game.TiendaUI;
		T.elegida = id;
		Game.MapaUI.sonar("PICK");
		T.pintar('[data-carta="' + id + '"]');
	},
	setup: function() {
		var T = Game.TiendaUI, e = T.el();
		if (!e || !e.addEventListener) return;
		e.addEventListener("click", function(ev) {
			var t = ev.target, q;
			while (t && t !== e && t.tagName !== "BUTTON") t = t.parentNode;
			if (!t || t === e || t.disabled) return;
			if ((q = t.getAttribute("data-carta"))) T.elegir(+q);
			else if ((q = t.getAttribute("data-ti"))) T.accion(q, t.getAttribute("data-objeto"));
		}, false);
		window.addEventListener("keydown", function(ev) {
			if (!T.abierta() || ev.keyCode === 116) return;
			if (ev.keyCode === 27) { T.cerrar(); ev.preventDefault(); }
			ev.stopImmediatePropagation();
		}, true);
	}
};
