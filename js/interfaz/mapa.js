"use strict";

/**
 * MAPA DE AVENTURA (#aventura, 25-dic-2026): Jugar → Aventura. Dos niveles: el mundo y, dentro de él, las regiones con su propio grafo (Umbra, Ferrum).
 * Lugares y rutas encima de una imagen, la lechuza que camina por las rutas, la ficha del lugar (rival, postura, retos y lo que se puede hacer ahí) y el
 * Diario. La lógica está en js/juego/aventura.js; las escenas, en js/interfaz/novela_ui.js; las tiendas, en js/interfaz/tienda.js.
 * Teclado: flechas = lugar más cercano en esa dirección, Tab e Intro como siempre, D = Diario, C = Códice, B = Mochila, Esc = volver. En vertical el mapa se desliza.
 * Umbra empieza bajo las nubes: lo que se sabe de cada lugar lo dice Game.Atlas (js/juego/atlas.js) y las dibuja Game.Nubes (js/grafica/nubes.js).
 * Nunca se dice cuántos lugares, hazañas o cartas hay: solo lo que ya se ha hecho o visto.
 */
Game.MapaUI = {
	v: null,          // guardado que se está mostrando (Game.Aventura.leer)
	region: "",       // "" = el mundo
	elegido: "",
	andando: false,
	saludo: "",       // lo que dice la guía al abrir el mapa
	noticias: [],     // hazañas, cartas y caminos nuevos: se leen en la ficha hasta que se elige otro lugar
	apuesta: "",      // rival cuyo duelo con garantía se está enseñando antes de aceptarlo
	hoja: "diario",   // lo que enseña el panel de encima: "diario" | "codice" | "tablon" | "mochila" | "personajes" | "mentores"
	pieza: "",        // pieza del Códice elegida
	confirma: false,  // «Nueva travesía» pide dos pulsaciones

	el: function(id) { return (typeof document !== "undefined") ? document.getElementById(id || "aventura") : null; },
	abierto: function() { var e = Game.MapaUI.el(); return !!e && e.hidden === false; },
	quieto: function() {
		return !!(Game.settings && Game.settings.REDUCED_FX) ||
			!!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
	},
	sonar: function(k) { if (Game.Sound && Game.Sound.play) Game.Sound.play(k); },
	/** Sonido al abrir un paso, según el obstáculo. */
	SONIDO_PASO: {puente: "ELEM_BOSQUE", tronco: "ELEM_TIERRA", alud: "ELEM_HIELO", vado: "ELEM_AGUA", esclusa: "ELEM_AGUA", giratorio: "ELEM_RAYO", corriente: "ELEM_VIENTO"},
	musica: function(k) { if (k && Game.Sound && Game.Sound.musica) Game.Sound.musica("lugar:" + k); },
	esc: function(s) { return Game.Tutorial.esc(s); },
	grafo: function() { return Game.Aventura.grafo(Game.MapaUI.region); },

	// ---------------------------------------------------------------- dibujo (puro)
	/** Trazo SVG de una ruta: curva suave que se aparta `curva` píxeles de la recta. */
	trazo: function(g, r) {
		var a = g.NODOS[r.de], b = g.NODOS[r.a], dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy) || 1, k = 2 * (r.curva || 0);
		return "M" + a.x + " " + a.y + "Q" + Math.round((a.x + b.x) / 2 - dy / l * k) + " " + Math.round((a.y + b.y) / 2 + dx / l * k) + " " + b.x + " " + b.y;
	},
	claseRuta: function(r, v) {
		var T = Game.Atlas, ka = T.conocimiento(r.de, v), kb = T.conocimiento(r.a, v);
		if (ka === "nada" || kb === "nada" || (ka === "avistado" && kb === "avistado")) return "oculta";
		var A = Game.Aventura, a = A.estado(r.de, v), b = A.estado(r.a, v), si = A.superado(r.de, v), sj = A.superado(r.a, v);
		if (a === "oculto" || b === "oculto") return "oculta";
		if (!A.rutaAbierta(r, v)) return r.corte ? "cortada" : /^decision:/.test(r.abre) ? "cerrada" : "oculta";
		if (si && sj) return "hecha";
		return (si && b !== "cerrado") || (sj && a !== "cerrado") ? "abierta" : "cerrada";
	},
	pos: function(g, x, y) { return "left:" + (100 * x / g.ANCHO).toFixed(3) + "%;top:" + (100 * y / g.ALTO).toFixed(3) + "%"; },
	/** Lugar del grafo que se ve donde está la lechuza (desde el mundo, la puerta de su región). */
	aqui: function(region, v) {
		var A = Game.Aventura, r = A.regionDe(v.lugar);
		if (r === region) return v.lugar;
		return region ? A.grafo(region).INICIO : A.grafo(r).mundo;
	},
	MARCA: {tesoro: "✕", copa: "♜", expedicion: "⚑", capitulo: "", pueblo: "⌂", opcional: "◦", secreto: "✦", salida: "➜", jefe: "⚡", final: "♛", region: "⛩", rival: ""},
	NOMBRE_ESTADO: {superado: "superado", abierto: "disponible", cerrado: "cerrado"},

	/** HTML del mapa: imagen, rutas, lugares visibles y la lechuza. */
	htmlMapa: function(region, v, elegido) {
		var U = Game.MapaUI, A = Game.Aventura, g = A.grafo(region), h = [], n0 = g.NODOS[U.aqui(region, v)], visita = A.visita(v), paso = Game.DePaso.lista(v);
		h.push('<img src="' + g.IMAGEN + '" alt="Mapa de ' + U.esc(region ? g.nombre : "los mundos de TRIKA") + '" draggable="false"' + (region ? ' class="region"' : "") + '><svg class="av-rutas" viewBox="0 0 ' + g.ANCHO + " " + g.ALTO + '" aria-hidden="true">');
		g.RUTAS.forEach(function(r, i) {
			var c = U.claseRuta(r, v), d = U.trazo(g, r);
			if (c !== "oculta") h.push('<path class="sombra" d="' + d + '"/>');
			h.push('<path data-ruta="' + i + '" class="' + c + '" d="' + d + '"/>');
			if (r.corte && v.nuevos.indexOf("paso:" + r.corte.id) >= 0 && c !== "oculta") h.push('<path class="trazo" pathLength="1" d="' + d + '"/>');   // se dibuja al enseñarlo
		});
		h.push("</svg>");
		Game.Atlas.pasos(region, v).forEach(function(p) { h.push(U.htmlPaso(p, g, v)); });
		Object.keys(g.NODOS).forEach(function(id) {
			var n = g.NODOS[id], e = A.estado(id, v), c = Game.Atlas.conocimiento(id, v), q = (paso.filter(function(x) { return x.nodo === id; })[0] || {}).npc, entrena = Game.DePaso.entrenador(id, v);
			if (c === "nada") return;
			if (n.sellos && c === "descubierto") h.push(U.htmlBarrera(id, g, v));
			if (c === "avistado") {   // una silueta encima de las nubes: ni su nombre ni qué es
				h.push('<button type="button" class="av-nodo avistado' + (v.destino === id ? " destino" : "") + (id === elegido ? " elegido" : "") + '" data-lugar="' + id + '" style="' + U.pos(g, n.x, n.y) + '" aria-label="' + U.esc(Game.Atlas.nombre(id, v)) + ", entre nubes" +
					(v.destino === id ? ", marcado como destino" : "") + '"' + (id === elegido ? ' aria-current="true"' : "") + '><span aria-hidden="true">?</span>' + (id === elegido || v.destino === id ? '<em aria-hidden="true">' + U.esc(Game.Atlas.nombre(id, v)) + "</em>" : "") + "</button>");
				return;
			}
			h.push('<button type="button" class="av-nodo ' + e + " t-" + n.tipo + (n.elemento ? " e-" + n.elemento : "") + (n.rotulo ? " " + n.rotulo : "") + (id === elegido ? " elegido" : "") + (v.destino === id ? " destino" : "") + (visita && visita.nodo === id ? " visita" : "") + (Game.Mercaderes.en(id, v) ? " mercader" : "") + (g.nubes && v.nuevos.indexOf(id) >= 0 && v.descubiertos.indexOf(id) >= 0 ? " porver" : "") + '" data-lugar="' + id + '" style="' + U.pos(g, n.x, n.y) + '" aria-label="' +
				U.esc(Game.Nombres.lugar(id, v)) + (n.capitulo ? ", capítulo " + n.capitulo : "") + ", " + U.NOMBRE_ESTADO[e] + (Game.Mercaderes.en(id, v) ? ", aquí está " + U.esc(Game.Mercaderes.visto(Game.Mercaderes.en(id, v), v) ? Game.Mercaderes.nombre(Game.Mercaderes.en(id, v), v) : "un mercader de paso") : "") + (q ? ", de paso: " + U.esc(Game.Nombres.quien(q, v) || "alguien") : "") + (entrena ? ", entrena aquí: " + U.esc(Game.Nombres.quien(entrena, v) || "alguien") : "") + '"' + (id === elegido ? ' aria-current="true"' : "") + '><span aria-hidden="true">' +
				(e === "superado" ? "✓" : e === "cerrado" ? '<svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>' : n.capitulo || U.MARCA[n.tipo] || "") +
				'</span>' + U.htmlCara("av-depaso", q, v) + U.htmlCara("av-entrena", entrena, v) + '<em aria-hidden="true">' + U.esc(Game.Nombres.lugar(id, v)) + "</em></button>");
		});
		h.push('<div id="av-ficha" style="' + U.pos(g, n0.x, n0.y) + '" aria-hidden="true">' + (Game.Trika ? Game.Trika.svg("habla", Game.Postura.mano(v)) : "") + "</div>");
		return h.join("");
	},

	/** La cara de quien está en un lugar sin ser de allí; hasta que se le conoce, un signo de pregunta (Yei, 1-ene-2027: el mapa no adelanta a nadie). */
	htmlCara: function(clase, q, v) {
		var si = q && Game.Nombres.visto(q, v);
		return q ? '<i class="' + clase + (si ? "" : " nadie") + '"' + (si ? ' style="border-color:' + Game.NPCS[q].color + '"' : "") + ' aria-hidden="true">' + (si ? '<img src="img/aventura/caras/' + q + '.webp" alt="">' : "?") + "</i>" : "";
	},
	/** Un obstáculo del camino: cerrado, es un botón con su ficha; abierto, se queda pintado en el mapa. */
	htmlPaso: function(p, g, v) {
		var U = Game.MapaUI, ver = v.nuevos.indexOf("paso:" + p.id) >= 0, img = function(si) { return '<img src="img/aventura/atlas/' + p.c.tipo + (si ? "_1" : "_0") + '.webp" alt="" draggable="false">'; }, en = U.pos(g, p.x, p.y) + (p.c.ancho ? ";width:" + p.c.ancho + "%" : "");
		if (p.abierto) return '<i class="av-paso hecho' + (ver ? " cambia" : "") + '" data-paso="' + p.id + '" style="' + en + '" aria-hidden="true">' + (ver ? img(false) : "") + img(true) + "</i>";
		return '<button type="button" class="av-paso' + (p.listo ? " listo" : "") + (U.paso === p.id ? " elegido" : "") + '" data-paso="' + p.id + '" style="' + en + '" aria-label="' + U.esc(p.c.nombre) + ", paso cerrado" + (p.listo ? ", ya puedes abrirlo" : "") + '">' + img(false) + "</button>";
	},
	/** Barrera de la Arena con sus tres sellos; al encenderse el último, se deshace la próxima vez que se mira. */
	htmlBarrera: function(id, g, v) {
		var n = g.NODOS[id], l = Game.Atlas.sellos(id, v), nuevo = l.some(function(s) { return v.nuevos.indexOf("sello:" + s.id) >= 0; }), todos = l.every(function(s) { return s.encendido; });
		if (todos && !nuevo) return "";
		return '<div class="av-barrera' + (todos ? " completa" : "") + '" style="' + Game.MapaUI.pos(g, n.x, n.y) + '" aria-hidden="true">' + l.map(function(s, i) {
			return '<img class="s' + i + (s.encendido ? " si" : "") + (v.nuevos.indexOf("sello:" + s.id) >= 0 ? " nuevo" : "") + '" src="img/aventura/atlas/sello_' + (s.encendido ? 1 : 0) + '.webp" alt="">';
		}).join("") + "</div>";
	},

	/** Lo que se puede hacer en un lugar: [{k: orden, t: texto, npc, oro}]. */
	acciones: function(id, v) {
		var A = Game.Aventura, n = A.nodo(id), e = A.estado(id, v), sec, l = [], riv, npc, enc, reta = A.retador(id, v), visto = !!reta && A.retadorVisto(reta, v), feria = Game.Mercaderes.en(id, v), paso = Game.DePaso.en(id, v), entrena = Game.DePaso.entrenador(id, v);
		if (!/superado|abierto/.test(e)) return l;
		if (Game.Economia.pasaje(id, v)) return Game.MapaUI.accionesPasaje(id, v);
		if (Game.Economia.viaje(id, v)) return [{k: "viajar", t: "Viajar por " + Game.Economia.cr(Game.Economia.viaje(id, v)), oro: true, no: !Game.Economia.alcanza(id, v)}].concat(Game.Bazar.billetesPara(id, v).map(function(t) { return {k: "billete", npc: t + "|" + id, t: "Usar un " + Game.BAZAR.billetes[t].nombre.toLowerCase()}; }));
		if (Game.Actividades.de(id)) return Game.MapaUI.accionesActividad(id, v);
		if (n.region) return [{k: "entrar", t: "Entrar en " + Game.AVENTURA_REGIONES[n.region].nombre, oro: true}];
		sec = A.seccionDe(id, v);
		if (/^(antes|otra_travesia)$/.test(sec)) l.push({k: "historia", t: n.capitulo ? "Empezar el capítulo" : n.npc ? "Acercarse" : "Explorar", oro: true});
		else {
			riv = A.rivales(id, v).filter(function(x) { return x !== n.practica; });
			riv.forEach(function(x, i) { l.push({k: "combatir", npc: x, oro: !i, t: riv.length > 1 || visto ? Game.Nombres.boton(e === "superado" ? "Volver a combatir" : "Combatir", x, v) : e === "superado" ? "Volver a combatir" : "Combatir"}); });
			npc = Game.Objetos.porEntregar(n.npc, v);
			enc = n.npc && Game.Objetos.porEmpezar(n.npc, v);
			if (sec === "repetir" && (npc || enc)) { l.forEach(function(x) { x.oro = false; }); l.unshift({k: "historia", t: npc ? npc.accion : enc.empezar, oro: true}); }
			else if (sec === "repetir") l.push({k: "historia", t: "Conversar", oro: !riv.length});
			if ((npc = A.tiendaDe(id, v))) l.push({k: "tienda", npc: npc, t: Game.Nombres.boton("Tienda", npc, v)});
			if (reta && !visto) { l.forEach(function(x) { x.oro = false; }); l.unshift({k: "combatir", npc: reta.npc, t: reta.acercarse, oro: true}); }
			else if (reta) { l.splice(riv.length, 0, {k: "combatir", npc: reta.npc, t: Game.Nombres.boton("Volver a combatir", reta.npc, v)}); riv.push(reta.npc); }
			riv.forEach(function(x) { if (Game.Economia.profesional(x, v)) l.push({k: "garantia", npc: x, t: riv.length > 1 ? Game.Nombres.boton("Duelo con garantía", x, v) : "Duelo con garantía"}); });
			if (npc && Game.Economia.hayTrabajo(npc, v)) l.push({k: "trabajo", npc: npc, t: "Trabajar por " + Game.Economia.cr(Game.ECONOMIA.recuperacion.trabajo)});
			if (n.taquilla && A.superado("bosque", v) && !A.faltan("rayo", v).length) {   // la estación: el pasaje que pide la historia y, después, billetes
				enc = Game.Economia.pasajePendiente(v);
				if (!enc) l.push({k: "tienda", npc: n.taquilla, t: Game.Nombres.boton("Taquilla", n.taquilla, v)});
				else if (e === "superado") { l.forEach(function(x) { x.oro = false; }); l.unshift({k: "estacion", npc: enc.id, t: "Ir a la estación", oro: true}); }
			}
			if (Game.Tablon.en(id, v)) l.push({k: "tablon", t: "Tablón del Gremio"});
			if (entrena) l.push({k: "combatir", npc: entrena, t: Game.Nombres.boton(Game.Nombres.visto(entrena, v) ? "Entrenar" : "Acercarse a quien entrena aquí", entrena, v)});
			if (n.practica) l.push({k: "combatir", npc: n.practica, t: Game.Nombres.boton("Practicar sin riesgo", n.practica, v)});
			if (paso) l.splice(riv.length, 0, {k: "combatir", npc: paso, t: Game.Nombres.boton(Game.Nombres.visto(paso, v) ? "Practicar" : "Practicar con alguien de paso", paso, v)});
			if (n.lleva && e === "superado") l.push({k: "salir", t: "Salir hacia " + A.nodo(n.lleva).nombre});
			if (n.escena) l.push({k: "recordar", t: "Recordar la historia"});
			if (Game.Costura.porHallar(v, id)) { l.forEach(function(x) { x.oro = false; }); l.unshift({k: "rota", t: "Mirar detrás de la otra puerta", oro: true}); }
			if (feria && Game.Mercaderes.visto(feria, v)) l.splice(Math.min(1, l.length), 0, {k: "mercader", npc: feria, t: Game.Mercaderes.de(feria).boton || "Tienda: " + Game.Mercaderes.nombre(feria, v)});
			else if (feria) { l.forEach(function(x) { x.oro = false; }); l.unshift({k: "mercader", npc: feria, t: Game.Mercaderes.de(feria).acercarse, oro: true}); }
		}
		return l;
	},

	/** El pasaje que pide la historia: primero se conoce a quien lo vende; después, un botón por asiento. */
	accionesPasaje: function(id, v) {
		var E = Game.Economia, P = Game.ECONOMIA.pasajes[id], n = E.pasaje(id, v), si = E.alcanza(id, v);
		if (!Game.Aventura.vista(P.escena, "antes", v)) return [{k: "taquilla", t: "Ir a la estación", oro: true}];
		return P.asientos.map(function(a, i) {
			return {k: "pasaje", npc: a, oro: !i, no: !si, t: Game.BAZAR.billetes[a].nombre.replace(/^Billete de (.)/, function(m, c) { return c.toUpperCase(); }) + (v.bolsa >= n ? ": con la bolsa" : ": " + E.cr(n))};
		}).concat({k: "taquilla", t: "Hablar con " + (Game.Nombres.sabe("penny_fairweather", v) ? Game.NPCS.penny_fairweather.nombre : "la taquilla")});
	},
	/** Torneo o expedición: pagar, seguir con la ronda que toca o cancelar. */
	accionesActividad: function(id, v) {
		if (Game.Torneo.de(id)) return Game.TorneoUI.acciones(id, v);
		var A = Game.Actividades, E = Game.Economia, a = A.de(id), x = A.enCurso(id, v), n = Game.Aventura.nodo(id), l = [];
		if (x) {
			l.push({k: "ronda", oro: true, t: (n.tipo === "copa" ? "Ronda " + (x.e + 1) + ": " : x.e ? "Seguir: " : "Empezar: ") + Game.Aventura.npc(n.duelos[x.e]).nombre});
			if (!x.jug) l.push({k: "cancelar", t: x.pago ? "Cancelar y recuperar " + E.cr(x.pago) : "Cancelar"});
		} else if (!A.falta(id, v)) {
			l.push({k: "inscribir", oro: true, no: v.nudos < a.precio, t: (a.que === "pase" ? "Comprar el pase por " : "Preparar la salida por ") + E.cr(a.precio)});
			if (a.patrocinio) l.push({k: "patrocinio", t: "Patrocinio: 0 Cr y la mitad del premio"});
		}
		if (Game.Aventura.vista(n.escena, "antes", v)) l.push({k: "recordar", t: "Recordar la historia"});
		return l;
	},
	/** Todo lo que hay que saber de un torneo o una expedición antes de pagar. */
	htmlActividad: function(id, v) {
		var U = Game.MapaUI, A = Game.Actividades, E = Game.Economia, a = A.de(id), n = Game.Aventura.nodo(id), x, p, falta, copa;
		if (!a || Game.Aventura.estado(id, v) === "cerrado") return "";
		if (Game.Torneo.de(id)) return Game.TorneoUI.htmlFicha(id, v);
		x = A.enCurso(id, v); p = A.pieza(id); falta = A.falta(id, v); copa = n.tipo === "copa";
		return '<ol class="av-rondas">' + n.duelos.map(function(q, i) {
			var N = Game.NPCS[q], e = x && i < x.e ? "hecha" : x && i === x.e ? "toca" : "";
			return '<li class="' + e + '">' + U.esc(N.nombre) + " <small>" + U.esc(Game.NIVELES_IA[N.rango].nombre) + (e === "hecha" ? " · ganada" : "") + "</small></li>";
		}).join("") + "</ol><dl><dt>Premio</dt><dd>+" + E.cr(A.premio(id, v, x && x.pat)) + (p && !A.lograda(id, v) ? " y una pieza para tu Códice" : "") + "</dd><dt>Si pierdes</dt><dd>" +
			(copa ? "Termina la copa" : "Termina la salida") + ". Nada más que pagar</dd></dl>" +
			(x ? '<p class="av-porque">Puedes dejarlo entre duelo y duelo y seguir otro día.</p>' : '<p class="av-porque">Un solo pago cubre todos los duelos, con las reglas de siempre. Antes del primero puedes cancelar y te devuelven todo.</p>') +
			(!x && !falta && a.patrocinio ? '<p class="av-reto"><b>Patrocinio.</b> ' + U.esc(Game.Nombres.de(a.patrocinio, v)) + " paga tu pase a cambio de la mitad de las coronas del premio. Si pierdes, no debes nada; la pieza y el título son tuyos.</p>" : "") +
			(falta && !x ? '<p class="av-falta">' + U.esc(falta) + "</p>" : !x && v.nudos < a.precio ? '<p class="av-falta">Te faltan ' + E.cr(a.precio - v.nudos) + ".</p>" : "");
	},

	htmlRival: function(id, v) {
		var U = Game.MapaUI, A = Game.Aventura, r = A.retador(id, v), q = Game.DePaso.en(id, v), e = Game.DePaso.entrenador(id, v), suelto = function(x, t) { return '<p class="av-porque av-quien">' + (Game.Nombres.visto(x, v) ? Game.TorneoUI.cara(x) : '<span class="tn-cara" aria-hidden="true">?</span>') + "<span>" + t + "</span></p>" + U.htmlFichaRival(id, x, v); };
		if (Game.Actividades.de(id) || A.estado(id, v) === "cerrado") return "";
		return U.htmlFichaRival(id, A.npcDe(id, v), v) + (r ? U.htmlFichaRival(id, r.npc, v, !A.retadorVisto(r, v) && !(r.errante && v.npcs[r.npc] && v.npcs[r.npc].visto)) : "") +
			(q ? suelto(q, "<b>De paso.</b> Acepta un duelo de práctica. No hace falta para la historia.") : "") +
			(e ? suelto(e, "<b>Entrena aquí.</b> Juega contigo siempre que quieras. No hace falta para la historia.") + (Game.Nombres.visto(e, v) ? '<p class="av-porque"><b>' + Game.GUIDE_NAME + ":</b> «" + U.esc(Game.NPCS[e].aviso) + "»</p>" : "") : "");
	},
	/** Un rival: nivel, trato, duelos y lo que hay en juego. anonimo = de quien nunca se ha visto, solo lo que hay en juego (Yei, 1-ene-2027: ni su nombre ni sus datos). */
	htmlFichaRival: function(id, q, v, anonimo) {
		var U = Game.MapaUI, A = Game.Aventura, P = Game.Postura, n = A.nodo(id), N = A.npc(q), r = !anonimo && v.npcs[q] || {}, h, por, reto, conoce, carta;
		if (!N || !N.rango) return "";
		anonimo = anonimo || !Game.Nombres.visto(q, v);
		if (anonimo) r = {};
		conoce = !anonimo && P.conocido(q, v) && !Game.DePaso.suelto(id, q);
		por = conoce ? P.porque(q, v) : [];
		reto = !anonimo && Game.Hitos.reto(id, q, v);
		carta = !anonimo && A.retoDe(q);
		h = "<dl><dt>Rival</dt><dd>" + (anonimo ? "Alguien que aún no conoces" : U.esc(Game.Nombres.de(q, v))) + "</dd>" + (anonimo ? "" : "<dt>Nivel</dt><dd>" + (Game.Espejo.es(q) ? Game.Espejo.textoNivel(q, v) : U.esc(Game.NIVELES_IA[A.rangoEn(q, id)].nombre) + ' <span class="av-estrellas">' + Game.Progreso.estrellasHtml(A.rangoEn(q, id)) + "</span>") + "</dd>");
		if (conoce && n.npc !== "paso_*") h += '<dt>Contigo</dt><dd class="av-postura ' + P.de(q, v) + '">' + P.NOMBRE[P.de(q, v)] + "</dd>";
		if (r.v || r.d) h += "<dt>Duelos</dt><dd>" + (r.v || 0) + (r.v === 1 ? " ganado, " : " ganados, ") + (r.d || 0) + (r.d === 1 ? " perdido" : " perdidos") + "</dd>";
		h += Game.Trama.pide(id, q, v) === 1 ? "<dt>Si ganas</dt><dd>???</dd><dt>Si pierdes</dt><dd>???</dd>" : U.htmlCondiciones(q, v);   // la derrota programada no da ni quita coronas, y no se avisa
		return h + "</dl>" + (por.length ? '<p class="av-porque">' + por.map(U.esc).join(" ") + "</p>" : "") + (reto ? '<p class="av-reto"><b>Reto.</b> ' + U.esc(reto) + "</p>" : "") + (carta ? '<p class="av-reto"><b>Su carta.</b> ' + U.esc(A.RETOS[carta[0]].t) + "</p>" : "") + (anonimo ? "" : Game.Mercaderes.htmlInforme(q, v));
	},
	/** Lo que está en juego en el siguiente duelo, siempre antes de aceptarlo. */
	htmlCondiciones: function(npc, v) {
		var E = Game.Economia, c = E.condiciones(npc, v), N = Game.ECONOMIA.derrota[Game.NPCS[npc].rango];
		return "<dt>Si ganas</dt><dd>+" + E.cr(c.gana) + (c.primera ? " <small>(primera victoria)</small>" : "") + "</dd><dt>Si pierdes</dt><dd>" + (c.pierde ? "−" + E.cr(c.pierde) : "nada") +
			(c.pierde < N ? " <small>(la Orden del Compás perdona el resto)</small>" : "") + "</dd>";
	},
	/** Primer viaje a un destino: precio, para qué sirve y qué hacer si no alcanza. */
	htmlViaje: function(id, v) {
		var E = Game.Economia, p = E.viaje(id, v);
		if (!p || Game.Aventura.estado(id, v) === "cerrado") return "";
		if (Game.ECONOMIA.pasajes[E.tramo(id)]) return '<p class="av-reto"><b>Pasaje.</b> Cuesta ' + E.cr(p) + " y se paga una sola vez: después vas y vuelves gratis. En carruaje o en tren se llega al mismo sitio.</p>" +
			(v.bolsa ? '<p class="av-porque">' + Game.GUIDE_NAME + " guarda una bolsa de " + E.cr(v.bolsa) + " que es solo para este viaje.</p>" : "") +
			(E.alcanza(id, v) ? "" : '<p class="av-falta">Te faltan ' + E.cr(p - v.nudos - v.bolsa) + ". Gana un duelo o vende en la tienda de Nell algo que no uses.</p>");
		return '<p class="av-reto"><b>Primer viaje.</b> Cuesta ' + E.cr(p) + " y se paga una sola vez: después vas y vuelves gratis. No hace falta para seguir la historia principal.</p>" +
			(v.nudos < p ? '<p class="av-falta">Te faltan ' + E.cr(p - v.nudos) + ". Gana duelos o, si andas corto de coronas, busca trabajo en la Plaza del reloj.</p>" : "");
	},
	/** Duelo con garantía: todo lo que hay que saber antes de aceptarlo. */
	htmlGarantia: function(npc, v) {
		var U = Game.MapaUI, E = Game.Economia, c = E.condiciones(npc, v, false, true), no = v.nudos < c.garantia;
		return '<div class="av-garantia" role="group" aria-label="Duelo con garantía"><h3>Duelo con garantía contra ' + U.esc(Game.Nombres.de(npc, v)) + "</h3><p>Dejas " + E.cr(c.garantia) + " apartadas. Mismas reglas de siempre.</p>" +
			"<dl><dt>Si ganas</dt><dd>Te las devuelven y cobras " + E.cr(c.gana) + "</dd><dt>Si pierdes</dt><dd>−" + E.cr(c.garantia) + "</dd><dt>Si hay empate</dt><dd>Te las devuelven</dd></dl>" +
			(no ? '<p class="av-falta">Te faltan ' + E.cr(c.garantia - v.nudos) + ".</p>" : "") + '<div class="av-acciones"><button type="button" class="oro" data-av="aceptar" data-npc="' + npc + '"' + (no ? " disabled" : "") +
			'>Dejar la garantía y combatir</button><button type="button" data-av="no-aceptar">Ahora no</button></div></div>';
	},
	/** Ficha de un paso cerrado: qué lo cierra, qué hace falta, una pista y lo que se gana al abrirlo. */
	htmlFichaPaso: function(p, v) {
		var U = Game.MapaUI, f = Game.Atlas.falta(p, v), L = p.c.llave && Game.AVENTURA_LLAVES[p.c.llave];
		return "<h2>" + U.esc(p.c.nombre) + '</h2><p class="av-estado cerrado">Paso cerrado</p><p>' + U.esc(p.c.texto) + "</p>" + (f.falta ? '<p class="av-falta">' + U.esc(f.falta) + "</p>" : "") + (f.pista ? '<p class="av-reto"><b>Pista.</b> ' + U.esc(f.pista) + "</p>" : "") +
			(L ? "<dl><dt>Al abrirlo</dt><dd>Un camino más corto y +" + Game.Economia.cr(Game.ECONOMIA.pasos.premio) + "</dd></dl>" : "") + (L ? '<p class="av-porque">No hace falta para seguir la historia.</p>' : "") +
			(p.listo ? '<div class="av-acciones"><button type="button" class="oro" data-av="paso" data-npc="' + p.id + '">' + U.esc(p.c.accion + " con " + Game.Aventura.nombreCarta(L.carta)) + "</button></div>" : "");
	},
	/** Ficha de un lugar que solo se adivina: ni nombre, ni qué hay, ni cuánto falta. */
	htmlAvistado: function(id, v) {
		var U = Game.MapaUI, si = v.destino === id;
		return "<h2>" + U.esc(Game.Atlas.nombre(id, v)) + '</h2><p class="av-estado">Entre nubes</p><p>' + U.esc(Game.Atlas.clase(id, v) || "Todavía no se distingue qué es.") + " Se verá bien cuando superes un lugar vecino.</p>" +
			'<div class="av-acciones"><button type="button" data-av="marcar" aria-pressed="' + si + '">' + (si ? "Quitar la marca" : "Marcar como destino") + "</button></div>";
	},
	/** HTML de la ficha del lugar elegido. */
	htmlPanel: function(id, v, noticias, saludo) {
		var U = Game.MapaUI, A = Game.Aventura, n = A.nodo(id), e = A.estado(id, v);
		if (Game.Atlas.conocimiento(id, v) === "avistado") return U.htmlAvistado(id, v);
		return (noticias && noticias.length ? '<div class="av-noticias" role="status">' + noticias.map(function(x) { return "<p>" + U.esc(x) + "</p>"; }).join("") + "</div>" : "") +
			(saludo ? '<p class="av-guia"><b>' + U.esc(Game.GUIDE_NAME) + "</b> " + U.esc(saludo) + "</p>" : "") +
			(n.capitulo ? '<p class="av-cap">Capítulo ' + n.capitulo + "</p>" : "") + "<h2>" + U.esc(Game.Nombres.lugar(id, v)) + '</h2><p class="av-estado ' + e + '">' + {superado: "Superado", abierto: "Disponible", cerrado: "Cerrado"}[e] + "</p><p>" + U.esc(n.texto) + "</p>" +
			(e === "cerrado" ? '<p class="av-falta">' + U.esc(id === "ferrum/torre" && A.superado("ferrum/talleres", v) ? "Antes hay que tomar una decisión en los Talleres." : A.requisito(id, v)) + "</p>" : "") + U.htmlViaje(id, v) + U.htmlActividad(id, v) + U.htmlRival(id, v) +
			(U.apuesta ? U.htmlGarantia(U.apuesta, v) : '<div class="av-acciones' + (U.acciones(id, v).length > 3 ? " muchas" : "") + '">' + U.acciones(id, v).map(function(a) {
				return '<button type="button"' + (a.oro ? ' class="oro"' : "") + (a.no ? " disabled" : "") + ' data-av="' + a.k + '"' + (a.npc ? ' data-npc="' + a.npc + '"' : "") + ">" + U.esc(a.t) + "</button>";
			}).join("") + "</div>");
	},

	/** Diario: fama, personajes conocidos, hazañas, pistas y la siguiente travesía. */
	htmlDiario: function(v) {
		var U = Game.MapaUI, A = Game.Aventura, P = Game.Postura, c = v.contadores, gente = Object.keys(Game.NPCS).filter(function(q) { return q !== "ulu" && !/^paso_/.test(q) && P.conocido(q, v); });
		var p = Game.Hitos.siguientePista(v), precio = Game.ECONOMIA.pista_de_secreto, h = [], cerrados;
		var pendientes = v.pistas.filter(function(x) { return v.hitos.indexOf(x) < 0; }).map(Game.Hitos.buscar);
		h.push('<div class="av-diario"><header><h2>Diario</h2><button type="button" data-av="cerrar-diario">Volver al mapa</button></header>');
		h.push("<section><h3>Tu nombre</h3><p>" + P.FAMA[P.fama(v)] + ".</p>" +
			(v.titulos.length ? "<p>Te llaman: " + v.titulos.map(U.esc).join(", ") + ".</p>" : "") + "<p>" + c.ganadas + (c.ganadas === 1 ? " duelo ganado, " : " duelos ganados, ") + c.perdidas + (c.perdidas === 1 ? " perdido." : " perdidos.") + (v.travesia > 1 ? " Travesía " + v.travesia + "." : "") + "</p></section>");
		h.push("<section><h3>Gente del camino</h3>" + (gente.length ? "<ul>" + gente.map(function(q) {
			var r = v.npcs[q], N = Game.NPCS[q], por = P.porque(q, v);
			return '<li><b style="color:' + N.color + '">' + U.esc(Game.Nombres.de(q, v)) + '</b> <span class="av-postura ' + P.de(q, v) + '">' + P.NOMBRE[P.de(q, v)] + "</span>" + (r.v || r.d ? " <small>" + (r.v || 0) + "–" + (r.d || 0) + "</small>" : "") + (por.length ? "<br><small>" + por.map(U.esc).join(" ") + "</small>" : "") + "</li>";
		}).join("") + "</ul>" : "<p>Todavía no conoces a nadie.</p>") + "</section>");
		Game.Objetos.abiertos(v).forEach(function(e) {
			h.push("<section><h3>" + U.esc(e.nombre) + "</h3><p>" + U.esc(Game.Objetos.completo(e, v) ? e.volver : e.texto) + '</p><ul class="av-objetos">' + e.objetos.map(function(o) {
				var si = Game.Objetos.tiene(o.id, v);
				return "<li" + (si ? ' class="si"' : "") + "><b>" + U.esc(o.nombre) + "</b><br><small>" + U.esc(si ? "Lo tienes." : o.pista) + "</small></li>";
			}).join("") + "</ul></section>");
		});
		h.push("<section><h3>Hazañas</h3>" + (v.hitos.length ? "<ul>" + v.hitos.map(Game.Hitos.buscar).filter(Boolean).map(function(x) { return "<li>" + U.esc(x.nombre) + "</li>"; }).join("") + "</ul>" : "<p>Ninguna todavía. Algunas abren caminos.</p>") + "</section>");
		if (v.llaves.length) h.push("<section><h3>Lo que puedes hacer en el mapa</h3><ul>" + v.llaves.map(function(k) { return "<li>" + U.esc(Game.Atlas.fraseLlave(k)) + "</li>"; }).join("") + "</ul></section>");
		cerrados = Game.Atlas.regiones().reduce(function(l, q) { return l.concat(Game.Atlas.pasos(q, v).filter(function(x) { return !x.abierto; }).map(function(x) { return "<li>" + U.esc(x.c.nombre) + " <small>" + U.esc(A.grafo(q).nombre) + (x.listo ? " · ya puedes abrirlo" : "") + "</small></li>"; })); }, []);
		if (cerrados.length) h.push("<section><h3>Pasos cerrados que has visto</h3><ul>" + cerrados.join("") + "</ul></section>");
		h.push(Game.Mercaderes.html(v));
		h.push(Game.Mercaderes.htmlLecturas(v));
		h.push("<section><h3>Pistas</h3>" + (pendientes.length ? "<ul>" + pendientes.map(function(x) { return "<li>" + U.esc(x.pista) + "</li>"; }).join("") + "</ul>" : "") +
			(p ? "<p>" + U.esc(Game.GUIDE_NAME) + " sabe algo sobre un camino que no sale en el mapa.</p><button type=\"button\" data-av=\"pista\"" + (v.nudos < precio ? " disabled" : "") + ">Pedir una pista por " + precio + " Cr</button>" : "<p>" + U.esc(Game.GUIDE_NAME) + " no tiene nada más que contarte por ahora.</p>") + "</section>");
		if (A.vista("cierre_t1", "antes", v)) h.push("<section><h3>Nueva travesía</h3><p>La historia vuelve a empezar y puede salir de otra manera. Conservas cartas, coronas, hazañas, títulos y los caminos ya abiertos; los personajes recuerdan tus duelos, pero no tus respuestas.</p><button type=\"button\" data-av=\"travesia\">" +
			(U.confirma ? "Sí, empezar otra travesía" : "Empezar otra travesía") + "</button></section>");
		return h.join("") + "</div>";
	},

	// ---------------------------------------------------------------- pantalla
	pintar: function() {
		var U = Game.MapaUI, m = U.el("av-mapa"), t = U.el("av-titulo"), b = U.el("av-volver"), n = U.el("av-nudos"), c = U.el("av-codice"), g = U.grafo();
		if (m) { m.innerHTML = U.htmlMapa(U.region, U.v, U.elegido); if (m.style) m.style.aspectRatio = g.ANCHO + " / " + g.ALTO; U.nublar(m, g); }
		U.el().className = U.quieto() ? "quieto" : "";   // «Reducir efectos»: el mapa se queda fijo
		if (t) t.textContent = U.region ? g.nombre : "Historia";
		if (b) b.textContent = U.region ? "← Mundo" : "← Volver";
		if (n) n.textContent = Game.Economia.cr(U.v.nudos);
		if (c) c.hidden = !U.v.codice.length;   // sin ninguna pieza no hay nada que mirar
		U.pintarPanel();
	},
	/** Pone (o quita) las nubes del mapa que se ve. Lo recién descubierto sigue tapado hasta `despejar`. */
	nublar: function(m, g) {
		var U = Game.MapaUI, si = true;
		if (!g.nubes) Game.Nubes.quitar();
		else si = Game.Nubes.poner(m, m.querySelector ? m.querySelector(".av-nodo") : null, {clave: U.region, ancho: g.ANCHO, alto: g.ALTO, imagen: g.NUBES || "", claros: Game.Atlas.claros(U.region, U.v).viejos, quieto: U.quieto()});
		if (m.setAttribute) m.setAttribute("data-velo", si ? "" : "si");   // sin lienzo: velo de CSS
	},
	/**
	 * Abre las nubes sobre lo recién descubierto, cuando ya no hay nada encima del mapa. El guardado ya lo tiene todo: esto solo lo enseña, y si se cierra a
	 * mitad se vuelve a ver la próxima vez. Un toque o una tecla lo termina.
	 */
	despejar: function() {
		var U = Game.MapaUI, T = Game.Atlas, region = U.region, v = U.v, l, c, b, m = U.el("av-mapa"), x, o, n, clase = function(sel, de, a) { if (m && m.querySelectorAll) Array.prototype.forEach.call(m.querySelectorAll(sel), function(e) { e.setAttribute("class", e.getAttribute("class").replace(de, a)); }); };
		if (!U.abierto() || Game.NovelaUI.abierta() || Game.TiendaUI.abierta() || Game.Aventura.escenaPendiente(v)) return false;
		l = T.porEnsenar(region, v);
		c = T.claros(region, v).nuevos;
		o = T.novedades(region, v);
		if (!l.length && !c.length && !o.pasos.length && !o.sellos.length && !o.llaves.length) return false;
		x = l.filter(function(id) { return id !== v.lugar; }).map(function(id) { return Game.Nombres.lugar(id, v); });
		n = U.noticias.length;
		if (x.length) U.noticias = U.noticias.concat((l.indexOf(v.destino) >= 0 ? "Ya se ve el lugar que marcaste. " : "") + "Se abren las nubes: " + x.join(", ") + ".");
		o.pasos.forEach(function(p) { U.noticias = U.noticias.concat(p.hecho); });
		o.sellos.forEach(function(s) { U.noticias = U.noticias.concat("Se enciende el sello del " + Game.Aventura.nodo(s).nombre + "."); });
		if (o.sellos.length && Game.Aventura.ids(region).some(function(id) { x = T.sellos(id, v); return x.length && x.every(function(s) { return s.encendido; }); })) U.noticias = U.noticias.concat("Los sellos brillan a la vez y la barrera de la Arena se deshace.");
		o.llaves.forEach(function(k) { U.noticias = U.noticias.concat("En el mapa: " + T.fraseLlave(k).charAt(0).toLowerCase() + T.fraseLlave(k).slice(1)); });
		if (U.noticias.length > n) U.pintarPanel();
		if (o.sellos.length) U.sonar("CRYSTAL");
		else if (o.pasos.length) U.sonar(U.SONIDO_PASO[o.pasos[0].tipo] || "ELEM_VIENTO");
		else if (c.length && T.conNubes(region)) U.sonar("ELEM_VIENTO");
		b = l.filter(function(id) { return id !== v.lugar; })[0];
		if (b && (b = U.boton(b)) && b.scrollIntoView) b.scrollIntoView({block: "nearest", inline: "center", behavior: U.quieto() ? "auto" : "smooth"});
		clase(".porver", " porver", U.quieto() ? "" : " llega");
		clase(".trazo", "trazo", U.quieto() ? "trazo fin" : "trazo va");
		clase(".av-paso.cambia", " cambia", U.quieto() ? "" : " cambiando");
		clase(".av-barrera", "av-barrera", U.quieto() ? "av-barrera fin" : "av-barrera va");
		Game.Nubes.revelar(c, function() { if (T.ensenado(region, v)) Game.Aventura.guardar(v); });
		return true;
	},
	/** Después de cerrar lo que tapaba el mapa: la escena que toque o, si no hay, las nubes. */
	seguir: function() { return Game.MapaUI.contarPendiente() || Game.MapaUI.despejar(); },
	pintarPanel: function() {
		var U = Game.MapaUI, p = U.el("av-panel");
		var paso = U.paso && Game.Atlas.paso(U.paso, U.v);
		if (p) { p.innerHTML = paso && !paso.abierto ? U.htmlFichaPaso(paso, U.v) : U.htmlPanel(U.elegido, U.v, U.noticias, U.saludo); p.scrollTop = 0; }
	},

	/** Abre el mapa. `ir` = lugar que queda elegido (por defecto, donde está la lechuza). Si hay una escena pendiente, se cuenta primero. */
	abrir: function(ir) {
		var U = Game.MapaUI, A = Game.Aventura, e = U.el(), l = Game.GUIA_LINEAS, feria;
		if (!e) return false;
		U.v = A.leer();
		U.andando = false;
		U.noticias = [];
		feria = Game.Mercaderes.sortear(U.v);
		if ([Game.DePaso.preparar(U.v), A.sortearVisita(U.v), feria.cambia].some(Boolean)) A.guardar(U.v);
		U.saludo = !U.v.contadores.jugadas || A.escenaPendiente(U.v) ? "" : U.recado() || l.regreso[A.jugadas % l.regreso.length];
		e.innerHTML = '<div class="av-barra"><button type="button" id="av-volver" data-av="volver"></button><h1 id="av-titulo"></h1><span id="av-nudos"></span><button type="button" data-av="mochila">Mochila</button><button type="button" id="av-codice" data-av="codice" hidden>Códice</button><button type="button" data-av="diario">Diario</button></div>' +
			'<div class="av-cuerpo"><div class="av-marco"><div id="av-mapa"></div></div><section id="av-panel" aria-live="polite"></section></div><div id="av-diario" role="dialog" aria-modal="true" aria-label="Diario" hidden></div>';
		e.hidden = false;
		U.sonar("PANEL_OPEN");
		U.apuesta = "";
		U.noticias = feria.van.map(function(q) { return Game.Nombres.sabe(q, U.v) ? Game.Mercaderes.de(q).seVa : "Alguien que estaba de paso se fue. Volverá."; });   // quien no se ha presentado no tiene nombre
		if (feria.llega.length && U.saludo) {   // acaba de llegar: se avisa antes que nada, salvo que espere un rival errante
			l = Game.Mercaderes.aviso(feria.llega[feria.llega.length - 1], U.v);
			if (A.visita(U.v) && !A.retadorVisto(A.visita(U.v), U.v)) U.noticias.push(l); else U.saludo = l;
		}
		if (U.v.apuesta) {   // se cerró el juego con el duelo a medias
			U.noticias.push("Tu duelo quedó a medias: te devuelven la garantía, " + Game.Economia.cr(Game.Economia.devolver(U.v)) + ".");
			A.guardar(U.v);
		}
		if ((l = Game.Codice.revisar(U.v)).length) { U.anunciar({piezas: l}, [], true); A.guardar(U.v); }
		if (Game.Atlas.revisar(U.v).length) A.guardar(U.v);
		U.ver(ir && A.nodo(ir) && Game.Atlas.conocimiento(ir, U.v) === "descubierto" ? ir : U.v.lugar);
		U.seguir();
		return true;
	},
	/** Usa un billete («tren|ferrum/plaza»): el vehículo cruza el mapa y te deja allí. */
	usarBillete: function(x) {
		var U = Game.MapaUI, p = x.split("|");
		if (U.andando || !Game.Bazar.viajar(p[0], p[1], U.v)) return;
		Game.Aventura.guardar(U.v);
		U.cerrarDiario();
		U.andando = true;
		Game.MochilaUI.animar(p[0], function() { U.andando = false; U.saludo = ""; U.noticias = []; U.ver(p[1]); U.despejar(); });
	},
	/** Lo que la guía recuerda al volver: un encargo sin empezar o alguien que espera y aún no se ha ido a ver. "" = nada. */
	recado: function() {
		var A = Game.Aventura, x = A.visita(Game.MapaUI.v), l = [Game.Objetos.porEmpezar("", Game.MapaUI.v), A.retadorNuevo(Game.MapaUI.v)].filter(Boolean).concat(Game.Mercaderes.porVisitar(Game.MapaUI.v).map(function(q) { return {aviso: Game.Mercaderes.aviso(q, Game.MapaUI.v)}; }));
		if (x) return A.retadorVisto(x, Game.MapaUI.v) ? "" : x.aviso;   // un encuentro raro: se avisa antes que nada
		return l.length ? l[A.jugadas % l.length].aviso : "";
	},
	/** Enseña el mapa que contiene un lugar y lo elige. */
	ver: function(id) {
		var U = Game.MapaUI, b;
		U.region = Game.Aventura.regionDe(id);
		U.elegido = id;
		U.paso = "";
		U.apuesta = "";
		U.pintar();
		U.musica(Game.Aventura.segunMano(U.grafo().musica, U.v));
		if (Game.Sonoro) Game.Sonoro.lugar(id);
		b = U.boton(id);
		if (b && b.scrollIntoView) b.scrollIntoView({block: "center", inline: "center"});
		if (b && b.focus) b.focus({preventScroll: true});
	},
	cerrar: function(callado) {
		var U = Game.MapaUI, e = U.el();
		if (!U.abierto()) return;
		U.andando = false;
		Game.Nubes.quitar();
		e.hidden = true;
		e.inert = false;
		e.innerHTML = "";
		if (!callado) { U.sonar("PANEL_CLOSE"); if (Game.Sonoro) Game.Sonoro.callar(); if (Game.Sound && Game.Sound.musica) Game.Sound.musica("menu"); }
		if (Game.Titulo && Game.Titulo.visible()) Game.Titulo.marcar();
	},
	/** «Volver» y Esc: de la región al mundo; del mundo, al menú. */
	volver: function() {
		var U = Game.MapaUI;
		if (U.diarioAbierto()) { U.cerrarDiario(); return; }
		if (!U.region) { U.cerrar(); return; }
		U.sonar("BUTTON");
		U.andando = false;
		U.saludo = "";
		U.ver(U.grafo().mundo);
	},
	boton: function(id) { var m = Game.MapaUI.el("av-mapa"); return m && m.querySelector ? m.querySelector('[data-lugar="' + id + '"]') : null; },

	elegir: function(id) {
		var U = Game.MapaUI, A = Game.Aventura, c, b, l = Game.GUIA_LINEAS.lugares;
		if (U.andando || !A.nodo(id)) return;
		Game.Nubes.saltar();
		if (id !== U.elegido) { U.noticias = []; U.saludo = !A.regionDe(id) && /abierto/.test(A.estado(id, U.v)) ? l[id] || "" : ""; }
		U.elegido = id;
		U.paso = "";
		U.apuesta = "";
		U.sonar("BUTTON");
		if (Game.Sonoro && Game.Atlas.conocimiento(id, U.v) === "descubierto") Game.Sonoro.lugar(id);   // se oye el lugar que se mira
		c = Game.Economia.viaje(id, U.v) ? null : A.camino(U.aqui(U.region, U.v), id, U.v);   // sin pagar el viaje, la lechuza no sale
		U.pintar();
		b = U.boton(id);
		if (b && b.focus) b.focus({preventScroll: true});
		if (c && c.length > 1) U.andar(c);
	},

	/** Enseña la ficha de un paso cerrado. */
	elegirPaso: function(id) {
		var U = Game.MapaUI, b;
		if (U.andando || !Game.Atlas.paso(id, U.v)) return;
		Game.Nubes.saltar();
		U.paso = id;
		U.apuesta = "";
		U.sonar("BUTTON");
		U.pintar();
		b = U.el("av-mapa");
		b = b && b.querySelector && b.querySelector('[data-paso="' + id + '"]');
		if (b && b.focus) b.focus({preventScroll: true});
	},
	/** Usa la llave: se guarda, se enseña el cambio y se abren las nubes de alrededor. */
	abrirPaso: function(id) {
		var U = Game.MapaUI, n = Game.Atlas.abrirPaso(id, U.v);
		if (n < 0) return;
		Game.Aventura.guardar(U.v);
		U.paso = "";
		U.saludo = "";
		U.noticias = n ? ["+" + Game.Economia.cr(n) + " de quienes usan este camino."] : [];
		U.pintar();
		U.despejar();
	},

	/** La lechuza recorre el camino ruta a ruta y se queda en el último lugar. */
	andar: function(c) {
		var U = Game.MapaUI, m = U.el("av-mapa"), f = U.el("av-ficha"), g = U.grafo(), fin = c[c.length - 1], tramo = 0;
		var acabar = function() { U.andando = false; U.v.lugar = fin; Game.Aventura.guardar(U.v); if (f) f.setAttribute("style", U.pos(g, g.NODOS[fin].x, g.NODOS[fin].y)); };
		if (U.quieto() || !f || !m.querySelector || typeof requestAnimationFrame !== "function") { acabar(); return; }
		U.andando = true;
		var siguiente = function() {
			var de = c[tramo], a = c[tramo + 1], i, R = g.RUTAS, p, largo, t0 = null, reves;
			if (a === undefined) { acabar(); return; }
			for (i = 0; i < R.length; i++) if ((R[i].de === de && R[i].a === a) || (R[i].a === de && R[i].de === a)) break;
			p = R[i] && m.querySelector('[data-ruta="' + i + '"]');
			if (!p || !p.getTotalLength) { acabar(); return; }
			reves = R[i].de !== de;
			largo = p.getTotalLength();
			var paso = function(t) {
				if (!U.andando) return;   // se cerró el mapa a medio camino
				if (t0 === null) t0 = t;
				var k = Math.min(1, (t - t0) / Math.max(250, largo * 1.4)), q = p.getPointAtLength(largo * (reves ? 1 - k : k));
				f.setAttribute("style", U.pos(g, q.x, q.y));
				if (k < 1) requestAnimationFrame(paso); else { tramo++; siguiente(); }
			};
			requestAnimationFrame(paso);
		};
		siguiente();
	},

	// ---------------------------------------------------------------- escenas, combates y tiendas
	/** Cuenta una escena encima del mapa. o = Game.NovelaUI.abrir; alFin(fin) decide qué sigue; sin él, se vuelve al mapa. */
	contar: function(o, alFin) {
		var U = Game.MapaUI, e = U.el(), abierta;
		U.andando = false;
		if (e) e.inert = true;   // el mapa de detrás no recibe foco ni pulsaciones
		abierta = Game.NovelaUI.abrir(o, function(fin, dado, S) {
			if (e) e.inert = false;
			U.v = Game.Aventura.leer();
			U.anunciar(dado, S && S.cartas);
			if (!o.nodo) U.saludo = U.recado();   // tras el prólogo o el cierre de la temporada
			if (alFin && alFin(fin)) return;
			if (fin.duelo) { U.combatir(o.nodo, fin.duelo); return; }
			U.ver(fin.ir && Game.Aventura.nodo(fin.ir) ? fin.ir : o.nodo || U.elegido);
			if (fin.tienda) { Game.TiendaUI.abrir(fin.tienda, U.volverDeTienda); return; }
			U.seguir();
		});
		if (!abierta && e) e.inert = false;
		return abierta;
	},
	contarPendiente: function() {
		var p = Game.Aventura.escenaPendiente(Game.MapaUI.v);
		return !!p && Game.MapaUI.contar(p);
	},
	/** El metal de las medallas recién ganadas, `ms` después de lo que esté sonando. */
	sonarMedallas: function(l, ms) { var k = Game.Medallas.sonido(l); if (k && Game.Sound && Game.Sound.later) Game.Sound.later(k, ms); },
	/** Apunta en la ficha lo que dieron una escena o una tienda (las cartas que la escena ya enseñó no se repiten). */
	anunciar: function(dado, vistas, suma) {
		var U = Game.MapaUI, l = suma ? U.noticias : [];
		(dado && dado.piezas || []).forEach(function(p) { l.push("Pieza nueva en tu Códice: " + p.nombre + "."); });
		(dado && dado.adornos || []).forEach(function(x) { l.push("Adorno nuevo en tu Mochila: " + Game.Bazar.de("adornos", x).nombre + "."); });
		(dado && dado.hazanas || []).forEach(function(h) {
			l.push("Hazaña: " + h.nombre + (h.nudos ? " (+" + h.nudos + " Cr)" : "") + (h.titulo ? ". Te llaman «" + h.titulo + "»" : "") + ".");
			h.abre.forEach(function(x) { var n = Game.Aventura.nodo(x); if (n) l.push("Un camino nuevo: " + Game.Nombres.lugar(x, U.v) + "."); });
		});
		Game.Medallas.frases(dado && dado.medallas).forEach(function(x) { l.push(x + (/\.$/.test(x) ? "" : ".")); });
		U.sonarMedallas(dado && dado.medallas, 500);
		(dado && dado.cartas || []).forEach(function(c) {
			if ((vistas || []).indexOf(c.clave) >= 0) return;
			l.push((c.repetida ? "Carta repetida: +" + c.repetida + " Cr." : "Carta nueva en tu Álbum: " + U.nombreCarta(c) + (c.deposito ? ". No cabe: Nell te la guarda hasta que tengas páginas nuevas." : ".")));
		});
		U.noticias = l;
	},
	nombreCarta: function(c) { var k = Game.CRIATURA_DE[c.id]; return c.nombre || (k && k.nombre) || "una carta"; },
	volverDeTienda: function(dado) {
		var U = Game.MapaUI;
		U.v = Game.Aventura.leer();
		U.anunciar(dado, []);
		U.ver(U.elegido);
		U.despejar();
	},
	/** Un mercader de paso: la primera vez se presenta (la escena acaba en su tienda); después, directo a la tienda. */
	visitarMercader: function(id, npc) {
		var U = Game.MapaUI, r = Game.Mercaderes.de(npc);
		if (!r || Game.Mercaderes.en(id, U.v) !== npc) return;
		U.v.mercaderes[npc].v = 1;
		Game.Aventura.guardar(U.v);
		U.saludo = "";
		if (!Game.Aventura.vista(r.escena, "antes", U.v) && U.contar({escena: r.escena, sec: "antes", nodo: id, npc: npc})) return;
		Game.TiendaUI.abrir(npc, U.volverDeTienda);
	},
	/** Combate pedido desde la ficha: quien practica contigo (escena practica_<npc>) y el rival secreto del lugar tienen antes su escena. */
	retar: function(id, npc) {
		var A = Game.Aventura, e = "practica_" + npc, r = A.retador(id, Game.MapaUI.v);
		if (r && r.npc === npc && Game.MapaUI.contar({escena: r.escena, sec: A.retadorVisto(r, Game.MapaUI.v) ? "repetir" : "antes", nodo: id, npc: npc})) return;
		if (Game.DePaso.lugarDe(npc) && !Game.Nombres.sabe(npc, Game.MapaUI.v) && Game.MapaUI.contar({escena: "entrenadores", sec: "presenta:" + npc, nodo: id, npc: npc})) return;   // la primera vez se presenta
		if (npc && npc === Game.Aventura.nodo(id).practica && Game.ESCENAS[e] && Game.MapaUI.contar({escena: e, sec: "antes", nodo: id, npc: npc})) return;
		Game.MapaUI.combatir(id, npc);
	},
	combatir: function(id, npc, garantia) {
		var U = Game.MapaUI;
		if (!/superado|abierto/.test(Game.Aventura.estado(id, U.v))) return;
		if (U.presentar(id)) return;
		U.sonar("BUTTON");
		U.cerrar(true);
		Game.Aventura.jugar(id, npc, garantia);
	},
	/** Torneo: antes de la primera partida de cada ronda, el anunciador la presenta y presenta al rival. Al acabar se juega. */
	presentar: function(id) {
		var U = Game.MapaUI, T = Game.Torneo, x = Game.Actividades.enCurso(id, U.v), q;
		if (!x || !T.de(id) || !T.porPresentar(x)) return false;
		q = T.rival(x);
		return U.contar({escena: T.de(id).anuncio, sec: "ronda" + (x.e + 1), y: "presenta:" + q, nodo: id, npc: q}, function() {
			x = Game.Actividades.enCurso(id, U.v);
			if (x) { x.p = x.e + 1; Game.Aventura.guardar(U.v); }
			return false;
		});
	},
	/** Repaso: las secciones de la escena de este lugar que ya se vieron, seguidas. */
	recordar: function(id) {
		var U = Game.MapaUI, n = Game.Aventura.nodo(id), l = [n.escena].concat(n.retador ? n.retador.escena : []).reduce(function(t, e) {
			return t.concat(Object.keys(Game.ESCENAS[e].s).filter(function(s) { return /^(antes|otra_travesia|victoria)/.test(s) && Game.Aventura.vista(e, s, U.v); }).map(function(s) { return [e, s]; }));
		}, []);
		var sigue = function() {
			var s = l.shift();
			if (!s) return false;
			U.contar({escena: s[0], sec: s[1], nodo: id, npc: "", repaso: true}, sigue);
			return true;
		};
		sigue();
	},
	/** Guarda un cambio de pase (pagar o cancelar) y repinta la ficha. */
	actividad: function(si, foco) {
		var U = Game.MapaUI;
		if (!si) return;
		Game.Aventura.guardar(U.v);
		U.sonar(U.v.actividad ? "MANA_GAIN" : "BUTTON");
		U.noticias = [];
		U.pintar();
		U.enfocar(foco);
	},
	/** La ronda que toca: la primera vez que se empieza, con su escena. */
	ronda: function(id) {
		var U = Game.MapaUI, x = Game.Actividades.enCurso(id, U.v), n = Game.Aventura.nodo(id), riv = Game.Actividades.rivalDe(id, U.v), sec;
		if (!x) return;
		sec = x.e || x.jug ? "" : Game.Aventura.vista(n.escena, "antes", U.v) ? "repetir" : "antes";
		U.sonar("BUTTON");
		if (sec && U.contar({escena: n.escena, sec: sec, nodo: id, npc: riv})) return;
		U.combatir(id, riv);
	},
	acertijo: function(i) {
		var U = Game.MapaUI;
		if (!Game.ACERTIJOS[i]) return;
		U.cerrarDiario();
		U.cerrar(true);
		Game.Tutorial.iniciar(Game.Tablon.BASE + i);
	},
	/** Paga el primer viaje y sale hacia allí. */
	viajar: function(id) {
		var U = Game.MapaUI;
		if (!Game.Economia.viajar(id, U.v)) return;
		Game.Aventura.guardar(U.v);
		U.elegir(id);
	},
	/** Paga el pasaje a una región y entra en ella en el asiento elegido. */
	pasaje: function(id, asiento) {
		var U = Game.MapaUI, r = Game.AVENTURA_REGIONES[Game.Aventura.nodo(id).region];
		if (U.andando || !r || Game.ECONOMIA.pasajes[id].asientos.indexOf(asiento) < 0 || !Game.Economia.viajar(id, U.v)) return;
		U.v.lugar = r.INICIO;
		Game.Aventura.guardar(U.v);
		U.andando = true;
		Game.MochilaUI.animar(asiento, function() { U.andando = false; U.saludo = ""; U.noticias = []; U.ver(r.INICIO); U.despejar(); });
	},
	enfocar: function(sel) { var p = Game.MapaUI.el("av-panel"), b = p && p.querySelector && p.querySelector(sel); if (b && b.focus) b.focus(); },
	accion: function(k, npc) {
		var U = Game.MapaUI, id = U.elegido, n = Game.Aventura.nodo(id), r;
		Game.Nubes.saltar();
		if (k === "volver") U.volver();
		else if (k === "combatir") U.retar(id, npc);
		else if (k === "entrar") {
			U.sonar("BUTTON");
			r = Game.AVENTURA_REGIONES[n.region];
			if (Game.Aventura.regionDe(U.v.lugar) !== n.region) { U.v.lugar = r.INICIO; Game.Aventura.guardar(U.v); }
			U.saludo = "";
			U.noticias = [];
			U.ver(U.v.lugar);
			U.despejar();
		}
		else if (k === "marcar") {
			if (!Game.Atlas.marcar(id, U.v)) return;
			Game.Aventura.guardar(U.v);
			U.sonar("BUTTON");
			U.pintar();
			U.enfocar("[data-av=marcar]");
		}
		else if (k === "paso") U.abrirPaso(npc);
		else if (k === "historia") { U.sonar("BUTTON"); U.contar({escena: n.escena, sec: Game.Aventura.seccionDe(id, U.v), nodo: id, npc: Game.Aventura.npcDe(id, U.v)}); }
		else if (k === "rota") { U.sonar("BUTTON"); U.contar({escena: Game.Costura.ESCENA, sec: "antes", nodo: id, npc: ""}); }
		else if (k === "recordar") { U.sonar("BUTTON"); U.recordar(id); }
		else if (k === "viajar") U.viajar(id);
		else if (k === "pasaje") U.pasaje(id, npc);
		else if (k === "taquilla") { U.sonar("BUTTON"); r = Game.ECONOMIA.pasajes[id].escena; U.contar({escena: r, sec: Game.Aventura.vista(r, "antes", U.v) ? "repetir" : "antes", nodo: "", npc: ""}); }
		else if (k === "estacion") { U.sonar("BUTTON"); U.saludo = ""; U.noticias = []; U.ver(npc); }
		else if (k === "garantia") { U.sonar("BUTTON"); U.apuesta = npc; U.pintarPanel(); U.enfocar("[data-av=aceptar]:not([disabled]), [data-av=no-aceptar]"); }
		else if (k === "no-aceptar") { U.sonar("BUTTON"); U.apuesta = ""; U.pintarPanel(); U.enfocar("[data-av=garantia]"); }
		else if (k === "aceptar") { U.apuesta = ""; U.combatir(id, npc, true); }
		else if (k === "trabajo") { U.sonar("BUTTON"); U.contar({escena: "trabajo_" + npc, sec: "antes", nodo: id, npc: npc}); }
		else if (k === "tienda") Game.TiendaUI.abrir(npc, U.volverDeTienda);
		else if (k === "mercader") U.visitarMercader(id, npc);
		else if (k === "salir") { U.sonar("BUTTON"); U.v.lugar = n.lleva; Game.Aventura.guardar(U.v); U.ver(n.lleva); }
		else if (k === "ronda") U.ronda(id);
		else if (k === "inscribir" || k === "patrocinio") U.actividad(Game.Actividades.inscribir(id, U.v, k === "patrocinio"), "[data-av=ronda]");
		else if (k === "cancelar") U.actividad(Game.Actividades.cancelar(U.v), "[data-av=inscribir]");
		else if (/^(codice|tablon|mochila|personajes|mentores|cuadro)$/.test(k)) U.abrirHoja(k);
		else if (k === "ficha") { U.sonar("BUTTON"); npc = [npc, U.pieza]; U.pieza = npc[0]; U.pintarDiario(npc[0] ? "[data-av=ficha]" : "[data-npc=" + npc[1] + "]", true); }
		else if (k === "billete") U.usarBillete(npc);
		else if (k === "adorno" && Game.Adornos.poner(npc, U.v.adornos)) { U.sonar("PICK"); U.pintarDiario("[data-npc=" + npc + "]"); }
		else if (k === "acertijo") U.acertijo(+npc);
		else if (k === "pieza") { U.sonar("BUTTON"); U.pieza = npc; U.pintarDiario("[data-npc=" + npc + "]"); }
		else if (k === "diario") U.abrirDiario();
		else if (k === "cerrar-diario") U.cerrarDiario();
		else if (k === "pista") U.pista();
		else if (k === "travesia") U.travesia();
	},

	// ---------------------------------------------------------------- diario
	diarioAbierto: function() { var d = Game.MapaUI.el("av-diario"); return !!d && d.hidden === false; },
	/** Códice o tablón: usan el mismo panel que el Diario. */
	abrirHoja: function(h) {
		var U = Game.MapaUI;
		U.hoja = h;
		U.pieza = "";
		U.sonar("PANEL_OPEN");
		U.pintarDiario("[data-av=cerrar-diario]");
	},
	abrirDiario: function() { Game.MapaUI.hoja = "diario"; Game.MapaUI.confirma = false; Game.MapaUI.sonar("PANEL_OPEN"); Game.MapaUI.pintarDiario("[data-av=cerrar-diario]"); },
	pintarDiario: function(foco, arriba) {
		var U = Game.MapaUI, d = U.el("av-diario"), e = U.el(), y, b;
		if (!d) return;
		y = d.scrollTop;
		d.innerHTML = U.hoja === "diario" ? U.htmlDiario(U.v) : U.hoja === "mochila" ? Game.MochilaUI.html(U.v) : U.hoja === "codice" ? Game.CodiceUI.html(U.v, U.pieza) : U.hoja === "cuadro" ? Game.TorneoUI.htmlCuadro(U.v) : Game.Fichas.LIBROS[U.hoja] ? Game.Fichas.html(U.hoja, U.v, U.pieza) : Game.CodiceUI.htmlTablon(U.v);
		if (d.setAttribute) d.setAttribute("aria-label", {diario: "Diario", codice: "Códice", tablon: "Tablón del Gremio", mochila: "Mochila", cuadro: "Cuadro del torneo"}[U.hoja] || Game.Fichas.LIBROS[U.hoja]);
		d.hidden = false;
		if (U.hoja === "mochila") Game.MochilaUI.pintar(d);
		d.scrollTop = arriba ? 0 : y;
		if (e.querySelectorAll) Array.prototype.forEach.call(e.querySelectorAll(".av-barra, .av-cuerpo"), function(x) { x.inert = true; });
		b = foco && d.querySelector && d.querySelector(foco);
		if (b && b.focus) b.focus({preventScroll: true});
	},
	cerrarDiario: function() {
		var U = Game.MapaUI, d = U.el("av-diario"), e = U.el(), b;
		if (!U.diarioAbierto()) return;
		d.hidden = true;
		d.innerHTML = "";
		if (e.querySelectorAll) Array.prototype.forEach.call(e.querySelectorAll(".av-barra, .av-cuerpo"), function(x) { x.inert = false; });
		U.sonar("PANEL_CLOSE");
		U.pintar();
		b = U.boton(U.elegido);
		if (b && b.focus) b.focus({preventScroll: true});
	},
	pista: function() {
		var U = Game.MapaUI, p = Game.Hitos.siguientePista(U.v), n = Game.ECONOMIA.pista_de_secreto;
		if (!p || U.v.nudos < n) return;
		U.v.nudos -= n;
		U.v.pistas.push(p.id);
		Game.Aventura.guardar(U.v);
		U.sonar("BUTTON");
		U.pintarDiario("[data-av=cerrar-diario]");
	},
	travesia: function() {
		var U = Game.MapaUI;
		U.sonar("BUTTON");
		if (!U.confirma) { U.confirma = true; U.pintarDiario("[data-av=travesia]"); return; }
		U.confirma = false;
		if (!Game.Aventura.nuevaTravesia(U.v)) return;
		U.cerrarDiario();
		U.noticias = [];
		U.saludo = "";
		U.ver(U.v.lugar);
		U.seguir();
	},

	// ---------------------------------------------------------------- teclado y ratón
	/** Lugar visible más cercano en la dirección de una flecha (37 izquierda, 38 arriba, 39 derecha, 40 abajo); null si no hay (puro). */
	haciaDonde: function(id, tecla, v) {
		var A = Game.Aventura, N = A.grafo(A.regionDe(id)).NODOS, a = N[id], mejor = null, menor = Infinity;
		Object.keys(N).forEach(function(x) {
			if (x === id || Game.Atlas.conocimiento(x, v) === "nada") return;
			var dx = N[x].x - a.x, dy = N[x].y - a.y;
			var frente = tecla === 37 ? -dx : tecla === 39 ? dx : tecla === 38 ? -dy : dy, lado = Math.abs(tecla === 37 || tecla === 39 ? dy : dx);
			if (frente > 0 && lado <= frente * 1.5 && frente + 2 * lado < menor) { menor = frente + 2 * lado; mejor = x; }
		});
		return mejor;
	},
	/** Teclado: true si la tecla se usó. */
	tecla: function(codigo) {
		var U = Game.MapaUI, x;
		if (Game.Nubes.saltar() && codigo === 27) return true;   // con las nubes abriéndose, cualquier tecla las termina
		if (codigo === 27) { U.volver(); return true; }
		if (U.diarioAbierto()) return false;
		if (codigo === 68) { U.abrirDiario(); return true; }
		if (codigo === 67 && U.v.codice.length) { U.abrirHoja("codice"); return true; }
		if (codigo === 66) { U.abrirHoja("mochila"); return true; }
		if (codigo >= 37 && codigo <= 40) { x = U.haciaDonde(U.elegido, codigo, U.v); if (x) U.elegir(x); return true; }
		return false;
	},

	setup: function() {
		var U = Game.MapaUI, e = U.el();
		if (!e || !e.addEventListener) return;
		e.addEventListener("click", function(ev) {
			var t = ev.target, q;
			while (t && t !== e && t.tagName !== "BUTTON") t = t.parentNode;
			if (!t || t === e || t.disabled) return;
			if ((q = t.getAttribute("data-lugar"))) U.elegir(q);
			else if ((q = t.getAttribute("data-paso"))) U.elegirPaso(q);
			else if ((q = t.getAttribute("data-av"))) U.accion(q, t.getAttribute("data-npc") || "");
		}, false);
		window.addEventListener("keydown", function(ev) {   // en captura: con el mapa abierto, las teclas no llegan al título ni a jaws
			if (!U.abierto() || Game.NovelaUI.abierta() || Game.TiendaUI.abierta() || ev.keyCode === 116) return;
			if (!ev.ctrlKey && !ev.altKey && !ev.metaKey && U.tecla(ev.keyCode)) ev.preventDefault();
			ev.stopPropagation();
		}, true);
	}
};
