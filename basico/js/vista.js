"use strict";

/*
 * MODO BÁSICO: la vista (DOM). Solo dibuja el estado y anima los eventos del motor: ninguna regla se escribe aquí; lo legal, lo que se
 * gana o se pierde y los valores de las cartas en el tablero se le preguntan al motor. Actualiza por diferencias (compara antes de
 * escribir) sobre 16 casillas fijas y nodos de carta reutilizados; sin innerHTML.
 */
BASICO.Vista = (function() {
	var V = {app: null};
	var REGISTRO_MAX = 5, FILAS_LISTA = 6;

	// ------------------------------------------------------------ DOM

	function el(tag, cls, padre, texto) {
		var n = document.createElement(tag);
		if (cls) n.className = cls;
		n._c = cls || "";
		if (texto !== undefined) { n.textContent = texto; n._t = texto; }
		if (padre) padre.appendChild(n);
		return n;
	}
	function texto(n, t) {
		t = String(t);
		if (n._t !== t) { n._t = t; n.textContent = t; }
	}
	/** Clase base propia; las de animación (cola.js) no se tocan salvo que cambie la base. */
	function clase(n, c) {
		if (n._c !== c) { n._c = c; n.className = c; }
	}
	function vaciar(n) {
		while (n.firstChild) n.removeChild(n.firstChild);
		n._t = undefined;
	}
	/** Todo toque pasa por aquí: mientras se anima, salta al estado final y no juega nada. */
	function toque(fn) {
		return function(ev) {
			if (BASICO.Cola.ocupada()) { BASICO.Cola.saltar(); return; }
			fn.call(this, ev);
		};
	}
	function boton(cls, padre, t, fn) {
		var b = el("button", cls, padre, t);
		b.setAttribute("type", "button");
		b.addEventListener("click", toque(function(ev) {
			if (b.disabled) return;
			V.sonar("BUTTON");
			fn.call(b, ev);
		}), false);
		return b;
	}
	V.el = el; V.texto = texto; V.clase = clase; V.vaciar = vaciar; V.boton = boton; V.toque = toque;

	V.sonido = false;
	V.arte = true;   // ilustraciones (trika.basico.ilustraciones); apagadas no se descargan
	/** Enciende o apaga las ilustraciones: sin ellas, solo color y números. */
	V.ponerArte = function(si) {
		V.arte = si;
		V.app.className = si ? "" : "sin-arte";
	};
	V.sonar = function(clave) {
		if (V.sonido && BASICO.Sonido && BASICO.Sonido.tocar) BASICO.Sonido.tocar(clave);
	};

	// ------------------------------------------------------------ textos

	V.elemento = function(codigo) {
		var k;
		for (k in Game.Element) if (Game.Element[k] === codigo) return Game.Mazos.ELEM_NOMBRE[k] || "";
		return "";
	};
	function valor(v) { return v === 10 ? "X" : String(v); }
	function valores(c) { return [0, 1, 2, 3].map(function(s) { return valor(Engine.valorLado(c, s)); }).join(" · "); }
	function capital(t) {
		t = String(t).replace(/[¡!]/g, "").toLowerCase();
		return t.charAt(0).toUpperCase() + t.slice(1);
	}
	function quien(owner) { return owner === Engine.PLAYER ? "Tú" : "Rival"; }
	function color(owner) { return owner === Engine.PLAYER ? "azul" : "rojo"; }
	V.valores = valores;

	// ------------------------------------------------------------ nodo de carta (8 nodos: la carta, el arte, 4 valores, coste y pie)

	function crearCarta(padre) {
		var n = el("div", "carta oculta", padre), c = {n: n, v: [], k: null, cr: null, extra: ""}, s;
		c.arte = el("div", "arte", n);
		for (s = 0; s < 4; s++) c.v.push(el("b", "v v" + s, n, ""));
		c.coste = el("i", "coste", n, "");
		c.pie = el("span", "pie", n, "");
		return c;
	}

	/**
	 * Pinta una carta. `vals` = valores efectivos (los que se ven); `extra` = clases añadidas (sel, caro, oculta se quita solo).
	 * @param {Object} c nodo de crearCarta  @param {Object} carta  @param {boolean} owner
	 */
	function pintarCarta(c, carta, owner, vals, extra) {
		var s, d, pie, cr = carta.criatura || 0;
		var clases = "carta " + color(owner) + " e" + carta.element + (extra ? " " + extra : "");
		clase(c.n, clases);
		c.n._uid = carta.uid;
		for (s = 0; s < 4; s++) {
			d = vals[s] - Engine.valorLado(carta, s);
			texto(c.v[s], valor(vals[s]));
			clase(c.v[s], "v v" + s + (d > 0 ? " sube" : d < 0 ? " baja" : ""));
		}
		texto(c.coste, carta.mana);
		pie = "N" + carta.level + (carta.criatura ? " · " + carta.name : "");
		texto(c.pie, pie);
		if (c.cr !== cr) {
			c.cr = cr;
			if (V.arte && BASICO.Imagenes && BASICO.Imagenes.pedir) BASICO.Imagenes.pedir(cr, c.arte);
		}
	}
	function ocultarCarta(c) {
		clase(c.n, "carta oculta");
		c.n._uid = undefined;
	}
	V.crearCarta = crearCarta; V.pintarCarta = pintarCarta;

	// ------------------------------------------------------------ valores en el tablero

	/**
	 * Valores efectivos de una carta en una casilla, preguntados al motor: una carta de prueba sin elemento ataca cada lado desde la
	 * casilla vecina y el primer valor que la captura, menos 1, es el que el motor está usando. Así el elemento (o lo que venga) no se copia aquí.
	 */
	function efectivos(estado, carta, elemento) {
		var r = estado.rules, lado = r.BOARD_SIZE, centro = lado + 1, desde = [centro - lado, centro + 1, centro + lado, centro - 1];
		var elementos = [], i, s, v, tablero, out = [], blanco, prueba;
		if (!elemento) return [0, 1, 2, 3].map(function(k) { return Engine.valorLado(carta, k); });
		for (i = 0; i < lado * lado; i++) elementos.push(0);
		elementos[centro] = elemento;
		blanco = {owner: true, element: carta.element, ranks: carta.ranks, orientacion: carta.orientacion, firstBonus: carta.firstBonus || 0, uid: carta.uid};
		for (s = 0; s < 4; s++) {
			for (v = 0; v <= 14; v++) {
				prueba = {owner: false, element: 0, ranks: [v, v, v, v], orientacion: null, firstBonus: 0};
				tablero = [];
				tablero[centro] = blanco;
				if (Engine.captureDetails(tablero, elementos, prueba, desde[s], r).length) break;
			}
			out[s] = v - 1;
		}
		return out;
	}
	V.efectivos = efectivos;

	// ------------------------------------------------------------ pantalla de partida

	var U = null;          // nodos de la partida
	var sel = -1;          // carta elegida de la mano (índice)
	var elementos = [];    // elementos que se ven (cambian al animar "elements")
	var registro = [];

	function panel(padre, cls) {
		var p = {raiz: el("div", "panel " + cls, padre)}, l, k;
		p.nombre = el("div", "nombre", p.raiz, "");
		l = el("div", "medida vida", p.raiz);
		el("span", "rotulo-medida", l, "Vida");
		p.vida = el("b", "numero", l, "");
		p.vidaBarra = el("i", "relleno", el("div", "barra", l));
		l = el("div", "medida mana", p.raiz);
		el("span", "rotulo-medida", l, "Maná");
		p.mana = el("b", "numero", l, "");
		p.manaBarra = el("i", "relleno", el("div", "barra", l));
		p.cuentas = el("div", "cuentas", p.raiz, "");
		l = el("div", "triada", p.raiz, "Tríada ");
		p.triada = [];
		for (k = 0; k < 3; k++) p.triada.push(el("span", "marcador", l, ["H", "V", "D"][k]));
		p.nexos = el("div", "nexos", p.raiz, "");
		return p;
	}

	function construir() {
		var i, c, raiz, izq, der, tab;
		vaciar(V.app);
		raiz = el("div", "pantalla partida", V.app);
		U = {raiz: raiz, celdas: [], cartas: [], pool: []};
		izq = el("div", "lado izq", raiz);
		U.rival = panel(izq, "rojo");
		U.yo = panel(izq, "azul");
		tab = el("div", "tablero", raiz);
		for (i = 0; i < 16; i++) {
			c = {n: el("div", "celda", tab)};
			c.eti = el("span", "eti", c.n, "");
			c.pista = el("span", "pista", c.n, "");
			c.carta = crearCarta(c.n);
			c.n.style.left = (i % 4) * 25 + "%";
			c.n.style.top = Math.floor(i / 4) * 25 + "%";
			c.n.addEventListener("click", toque(alTocarCelda(i)), false);
			U.celdas.push(c);
		}
		U.cartel = el("div", "cartel oculta", tab, "");
		der = el("div", "lado der", raiz);
		U.turno = el("div", "turno", der, "");
		U.sacrificar = boton("accion", der, "Sacrificar", pedirSacrificio);
		U.exhumar = boton("accion", der, "Exhumar", abrirCementerio);
		U.rendirse = boton("accion", der, "Rendirse", pedirRendicion);
		boton("accion", der, "Pantalla completa", V.pantallaCompleta);
		U.registro = el("div", "registro", der);
		U.lineas = [];
		for (i = 0; i < REGISTRO_MAX; i++) U.lineas.push(el("div", "linea-reg", U.registro, ""));
		U.mano = el("div", "mano", raiz);
		U.ancho = el("div", "mano-ancho", U.mano);
		U.mano.addEventListener("scroll", function() { pintarMano(); }, false);
		U.tapa = el("div", "tapa oculta", raiz);
		U.tapa.addEventListener("click", function() { BASICO.Cola.saltar(); }, false);
		U.capa = el("div", "capa oculta", raiz);
		BASICO.Cola.alCambiar = function(ocupada) {
			if (U) clase(U.tapa, ocupada ? "tapa" : "tapa oculta");
		};
	}

	V.pantallaCompleta = function() {
		var d = document.documentElement, f = d.requestFullscreen || d.mozRequestFullScreen || d.webkitRequestFullscreen;
		var dentro = document.fullscreenElement || document.mozFullScreenElement || document.webkitFullscreenElement;
		try {
			if (dentro) (document.exitFullscreen || document.mozCancelFullScreen || document.webkitExitFullscreen).call(document);
			else if (f) f.call(d);
		} catch (e) { /* el navegador no deja */ }
	};

	// ------------------------------------------------------------ sincronizar con el estado

	function seleccion() {
		var s = BASICO.Partida.estado();
		if (!BASICO.Partida.turnoPersona() || sel >= s.player.hand.length) return -1;
		return sel;
	}

	function pintarPanel(p, s, owner) {
		var lado = Engine.side(s, owner), vida = Engine.life(s, owner), k, mios = 0;
		texto(p.nombre, owner === Engine.PLAYER ? "Tú" : "Rival · " + Game.nombreIA(BASICO.Partida.nivel()));
		texto(p.vida, vida);
		texto(p.mana, lado.mana);
		barra(p.vidaBarra, vida / s.rules.START_LIFE);
		barra(p.manaBarra, lado.mana / s.rules.START_MANA);
		texto(p.cuentas, "Mano " + lado.hand.length + " · Mazo " + lado.deck.length + " · Cementerio " + lado.graveyard.length + " · Destierro " + lado.exile.length);
		for (k = 0; k < 3; k++) clase(p.triada[k], lado.triada[["horizontal", "vertical", "diagonal"][k]] ? "marcador encendido" : "marcador");
		var casillas = Engine.nexusCells(s.rules);
		for (k = 0; k < casillas.length; k++)
			if (s.board[casillas[k]] && s.board[casillas[k]].owner === owner) mios++;
		texto(p.nexos, Engine.nexosAbiertos(s) ? "Nexos " + mios + " de " + casillas.length : (Engine.rule(s.rules, "VICTORIA_NEXOS") ? "Nexos cerrados" : ""));
	}
	function barra(n, f) {
		var t = "scaleX(" + Math.round(Math.max(0, Math.min(1, f)) * 100) / 100 + ")";
		if (n._tr !== t) { n._tr = t; n.style.transform = t; }
	}

	function textoPista(pv) {
		var t = [];
		if (pv.losesByMana) return "Sin maná: pierdes";
		if (pv.wins) t.push("¡Ganas!");
		if (pv.captures.length) t.push("Captura " + pv.captures.length);
		if (pv.lineCells.length) t.push("Línea −" + pv.damage);
		else if (pv.fullBoard) t.push("Tablero lleno");
		if (pv.element) t.push(pv.element.bonus > 0 ? "+1" : "−1");
		return t.join(" · ");
	}

	function pintarTablero(s) {
		var i, c, carta, nexos = Engine.nexusCells(s.rules), esquina = s.esquina === undefined ? -1 : Engine.ordenLectura(s)[0];
		var r = Engine.placementRestriction(s), prohibidas = r && s.phase === "turn" ? r.forbidden : [], i2 = seleccion(), pv, cls, el2;
		var ayuda = Game.nivelConAyudas(BASICO.Partida.nivel());
		for (i = 0; i < 16; i++) {
			c = U.celdas[i];
			carta = s.board[i];
			el2 = elementos[i] || 0;
			pv = (i2 >= 0 && !carta) ? Engine.preview(s, i2, i) : null;
			cls = "celda e" + el2;
			if (nexos.indexOf(i) >= 0) cls += " nexo";
			if (i === esquina) cls += " esquina";
			if (!carta && prohibidas.indexOf(i) >= 0) cls += " velada";
			if (pv && pv.valid) cls += pv.losesByMana ? " legal peligro" : " legal";
			clase(c.n, cls);
			texto(c.eti, (nexos.indexOf(i) >= 0 ? "Nexo" : el2 ? V.elemento(el2) : ""));
			texto(c.pista, ayuda && pv && pv.valid ? textoPista(pv) : "");
			if (carta) pintarCarta(c.carta, carta, carta.owner, efectivos(s, carta, el2), "");
			else ocultarCarta(c.carta);
		}
	}

	/** Ancho que ocupa cada carta de la mano (igual que en basico.css): de pie, compacta o normal. */
	function paso() {
		if (window.innerHeight >= window.innerWidth) return 88;
		return (window.innerWidth <= 1199 || window.innerHeight <= 747) ? 108 : 132;
	}

	/** La mano: solo se crean los nodos de las cartas que caben a la vista (y dos más); el resto es un ancho vacío que se desplaza. */
	function pintarMano() {
		var s = BASICO.Partida.estado();
		if (!s || !U) return;
		var mano = s.player.hand, n = mano.length, p = paso(), ancho = U.mano.clientWidth || window.innerWidth;
		var k = Math.min(n, Math.ceil(ancho / p) + 2), primero, j, i, c, carta, extra, casilla = -1, turno = BASICO.Partida.turnoPersona();
		var w = (n * p) + "px";
		if (U.ancho.style.width !== w) U.ancho.style.width = w;
		primero = Math.max(0, Math.min(n - k, Math.floor((U.mano.scrollLeft || 0) / p)));
		while (U.pool.length < k) {
			c = crearCarta(U.ancho);
			c.n.addEventListener("click", toque(alTocarMano(c)), false);
			U.pool.push(c);
		}
		if (turno)
			for (i = 0; i < 16 && casilla < 0; i++)
				if (!s.board[i] && Engine.preview(s, 0, i).valid) casilla = i;
		for (j = 0; j < U.pool.length; j++) {
			c = U.pool[j];
			if (j >= k) { ocultarCarta(c); continue; }
			i = primero + j;
			carta = mano[i];
			c.i = i;
			var x = (i * p) + "px";
			if (c.n.style.left !== x) c.n.style.left = x;
			extra = (turno && i === sel) ? "sel" : "";
			if (casilla >= 0 && Engine.preview(s, i, casilla).losesByMana) extra += " caro";
			pintarCarta(c, carta, Engine.PLAYER, efectivos(s, carta, 0), extra.replace(/^ /, ""));
		}
		// las ilustraciones que vienen a continuación al desplazar la mano
		if (V.arte && BASICO.Imagenes && BASICO.Imagenes.precargar)
			BASICO.Imagenes.precargar(mano.slice(primero + k, primero + k + 2).map(function(x) { return x.criatura || 0; }));
	}

	function pintarControles(s) {
		var mio = BASICO.Partida.turnoPersona(), i = seleccion(), c, t;
		if (Engine.isOver(s)) t = "Partida terminada";
		else if (BASICO.Partida.pensando()) t = "Turno del rival · Pensando…";
		else t = s.turn === Engine.PLAYER ? "Tu turno" : "Turno del rival";
		texto(U.turno, t);
		clase(U.turno, "turno " + color(s.turn));
		c = i >= 0 ? s.player.hand[i] : null;
		texto(U.sacrificar, c ? "Sacrificar (+" + Engine.sacrificeMana(c, s.rules, Engine.life(s, true), Engine.life(s, false)) + " maná)" : "Sacrificar");
		U.sacrificar.disabled = !c;
		texto(U.exhumar, "Exhumar (" + s.player.graveyard.length + ")");
		U.exhumar.disabled = !(mio && Engine.canExhume(s));
		U.rendirse.disabled = Engine.isOver(s);
	}

	/** Al girar la pantalla cambia el ancho de las cartas de la mano. */
	if (window.addEventListener) window.addEventListener("resize", function() { if (U) pintarMano(); }, false);

	V.sincronizar = function() {
		var s = BASICO.Partida.estado();
		if (!s || !U) return;
		elementos = s.elements ? s.elements.slice() : [];
		pintarPanel(U.rival, s, Engine.OPPONENT);
		pintarPanel(U.yo, s, Engine.PLAYER);
		pintarControles(s);
		pintarTablero(s);
		pintarMano();
	};

	// ------------------------------------------------------------ cuadros emergentes

	function cerrarCapa() {
		if (!U) return;
		vaciar(U.capa);
		U.capa._fija = false;
		clase(U.capa, "capa oculta");
	}
	function abrirCapa() {
		vaciar(U.capa);
		U.capa._fija = false;
		clase(U.capa, "capa");
		return el("div", "cuadro", U.capa);
	}
	V.cerrarCapa = cerrarCapa;

	function confirmar(mensaje, aviso, si) {
		var c = abrirCapa(), b;
		el("p", "mensaje", c, mensaje);
		if (aviso) el("p", "aviso", c, aviso);
		b = el("div", "botones", c);
		boton("accion oro", b, "Sí", function() { cerrarCapa(); si(); });
		boton("accion", b, "No", cerrarCapa);
	}
	var SIN_JUGADAS = "Te quedarías sin jugadas: no podrías colocar ninguna carta y perderías la partida.";
	function avisoSinJugadas(accion) {
		var s = BASICO.Partida.estado();
		return s.rules.NO_MOVES_LOSS && !Engine.legalPlayAfter(s, accion) ? SIN_JUGADAS : "";
	}

	function detalle(carta, owner, vals) {
		var c = abrirCapa(), t = el("div", "detalle", c), n = crearCarta(t), d;
		pintarCarta(n, carta, owner, vals, "");
		d = el("div", "datos", t);
		el("h3", "", d, carta.name);
		el("p", "", d, "Arriba · derecha · abajo · izquierda: " + vals.map(valor).join(" · "));
		el("p", "", d, "Coste " + carta.mana + " de maná · Nivel " + carta.level + " · " + V.elemento(carta.element));
		el("p", "habilidad", d, carta.hability || (carta.criatura ? "Habilidad pendiente." : "Sin habilidad."));
		boton("accion", c, "Cerrar", cerrarCapa);
	}

	function abrirCementerio() {
		listaCementerio(0);
	}
	function listaCementerio(pagina) {
		var s = BASICO.Partida.estado();
		if (!BASICO.Partida.turnoPersona() || !Engine.canExhume(s)) return;
		var g = s.player.graveyard, c = abrirCapa(), i, coste = s.rules.EXHUMAR_LIFE_COST || 0, paginas = Math.ceil(g.length / FILAS_LISTA), pie;
		el("h3", "", c, "Exhumar: sacrifica una carta de tu cementerio");
		for (i = pagina * FILAS_LISTA; i < Math.min(g.length, (pagina + 1) * FILAS_LISTA); i++)
			boton("fila", c, g[i].name + "  (" + valores(g[i]) + ")  +" + (Engine.exhumeMana(g[i], s.rules) + Engine.umbralMana(g.length, s.rules)) + " maná" +
				(coste ? "  −" + coste + " de vida" : ""), alElegirExhumar(i));
		pie = el("div", "botones", c);
		if (paginas > 1) {
			boton("accion", pie, "Anterior", function() { listaCementerio((pagina + paginas - 1) % paginas); });
			boton("accion", pie, "Siguiente", function() { listaCementerio((pagina + 1) % paginas); });
		}
		boton("accion", pie, "Cerrar", cerrarCapa);
	}
	function alElegirExhumar(i) {
		return function() {
			var s = BASICO.Partida.estado(), g = s.player.graveyard[i], coste = s.rules.EXHUMAR_LIFE_COST || 0;
			var aviso = Engine.life(s, true) - coste <= 0 ? "Perderías toda la vida: perderías la partida." : avisoSinJugadas({type: "exhume", index: i});
			confirmar("¿Exhumar " + g.name + "? Va al Destierro" + (coste ? " y pierdes " + coste + " de vida." : "."), aviso, function() {
				sel = -1;
				BASICO.Partida.exhumar(i);
			});
		};
	}

	function pedirSacrificio() {
		var s = BASICO.Partida.estado(), i = seleccion();
		if (i < 0) return;
		var c = s.player.hand[i];
		confirmar("¿Sacrificar " + c.name + " por +" + Engine.sacrificeMana(c, s.rules, Engine.life(s, true), Engine.life(s, false)) + " de maná? Va al Destierro.",
			avisoSinJugadas({type: "sacrifice", index: i}), function() {
				sel = -1;
				BASICO.Partida.sacrificar(i);
			});
	}

	function pedirRendicion() {
		var s = BASICO.Partida.estado();
		if (!s || Engine.isOver(s)) return;
		confirmar("¿Rendirte? Cuenta como derrota.", "", function() {
			sel = -1;
			BASICO.Partida.rendirse();
		});
		U.capa._fija = true;
	}

	// ------------------------------------------------------------ toques en el tablero y en la mano

	function alTocarMano(c) {
		return function() {
			var s = BASICO.Partida.estado(), carta = s && s.player.hand[c.i];
			if (!carta) return;
			if (!BASICO.Partida.turnoPersona() || sel === c.i) { detalle(carta, Engine.PLAYER, efectivos(s, carta, 0)); return; }
			sel = c.i;
			V.sonar("PICK");
			V.sincronizar();
		};
	}

	function alTocarCelda(i) {
		return function() {
			var s = BASICO.Partida.estado();
			if (!s) return;
			if (s.board[i]) { detalle(s.board[i], s.board[i].owner, efectivos(s, s.board[i], elementos[i] || 0)); return; }
			var carta = seleccion();
			if (carta < 0) return;
			var pv = Engine.preview(s, carta, i);
			if (!pv.valid) return;
			var jugar = function() { sel = -1; BASICO.Partida.jugar(carta, i); };
			if (pv.losesByMana) confirmar("¿Colocar " + s.player.hand[carta].name + "?", "Te quedas sin maná al pagarla: perderías la partida.", jugar);
			else jugar();
		};
	}

	// ------------------------------------------------------------ registro y animación de eventos

	V.registro = function() { return registro.slice(); };
	function anotar(frases) {
		if (!frases.length) return;
		registro.unshift(frases.join(" · "));
		if (registro.length > REGISTRO_MAX) registro.length = REGISTRO_MAX;
		pintarRegistro();
	}
	function pintarRegistro() {
		var i;
		for (i = 0; U && i < REGISTRO_MAX; i++) texto(U.lineas[i], registro[i] || "");
	}

	function casillaTexto(p) { return "fila " + (Math.floor(p / 4) + 1) + ", columna " + (p % 4 + 1); }

	function cartel(t) {
		return function(anima) {
			texto(U.cartel, t);
			clase(U.cartel, "cartel");
			anima(U.cartel, "aparece");
		};
	}

	/**
	 * Convierte los eventos en pasos de la cola y en frases del registro. Ningún evento se pierde: lo que no se anima queda escrito.
	 * @return {{pasos: Object[], frases: Array<string[]>}} frases: una lista por acción
	 */
	function preparar(grupos) {
		var pasos = [], frases = [];
		grupos.forEach(function(ev) {
			var f = [], i = 0, e, p, t, x, total, nombres, mult, lista, sobran = 0;
			function paso(dur, hacer, corte) { pasos.push({dur: dur, hacer: hacer, corte: !!corte}); }
			function rotulo(t2) { paso(450, cartel(t2), true); }
			function quitar(posiciones) {
				paso(180, function(anima) {
					posiciones.forEach(function(q) {
						var c = U.celdas[q];
						anima(c.carta.n, "sale", function() { ocultarCarta(c.carta); });
					});
				}, true);
			}
			while (i < ev.length) {
				e = ev[i++];
				switch (e.type) {
				case "place":
					f.push(quien(e.owner) + " coloca " + e.card.name + " en " + casillaTexto(e.position));
					paso(200, colocar(e), true);
					break;
				case "capture":
					lista = [e];
					while (ev[i] && ev[i].type === "capture") lista.push(ev[i++]);
					f.push("captura " + lista.map(function(k) { return k.card.name; }).join(", "));
					paso(180, capturar(lista), true);
					break;
				case "lines":
					t = "¡Línea! " + (e.owner === Engine.PLAYER ? "El rival pierde " : "Pierdes ") + e.damage + " de vida";
					f.push("línea: −" + e.damage + " de vida " + (e.owner === Engine.PLAYER ? "al rival" : "para ti"));
					paso(250, resaltar(e.positions.slice(), t), true);
					quitar(e.positions.slice());
					break;
				case "fullBoard":
					f.push("tablero lleno: tú pierdes " + e.playerCards + " y el rival " + e.opponentCards + " de vida");
					rotulo("Tablero lleno");
					quitar(e.positions.slice());
					break;
				case "primerGolpe":
					f.push("primer golpe: +" + e.danio + " de daño");
					break;
				case "bonus": case "multiplicador":
					total = 0; nombres = []; mult = 0; x = e.jugador;
					for (i--; i < ev.length && (ev[i].type === "bonus" || ev[i].type === "multiplicador" || ev[i].type === "combo") && (ev[i].type === "combo" || ev[i].jugador === x); i++) {
						if (ev[i].type === "bonus") {
							total += ev[i].cantidad;
							t = capital(BASICO.textoBono(ev[i]));
							if (nombres.indexOf(t) < 0) nombres.push(t);
						} else if (ev[i].type === "multiplicador") { total += ev[i].extra; mult = ev[i].multiplicador; }
					}
					t = "+" + total + " maná: " + nombres.join(", ") + (mult ? " (×" + mult + ")" : "");
					f.push(quien(x) + " " + t);
					paso(450, sonido("MANA_GAIN", cartel((x === Engine.PLAYER ? "" : "Rival ") + t)), true);
					break;
				case "combo":
					break;   // lo cuentan los "bonus"
				case "nexo":
					t = quien(e.jugador) + (e.gana ? " conquista" : " pierde") + " un Nexo (" + e.nexos + ")";
					f.push(t);
					if (e.gana) rotulo(t);
					break;
				case "nexosCerrados":
					t = "Los Nexos se cierran";
					f.push(t);
					rotulo(t);
					break;
				case "triadaMarcador":
					t = "Tríada " + e.direccion + (e.enciende ? " encendida" : " apagada") + " (" + quien(e.jugador) + ")";
					f.push(t);
					if (e.enciende) rotulo(t);
					break;
				case "retorno":
					t = quien(e.jugador) + ": ¡Retorno! " + e.cartas.length + " carta(s) vuelven del Destierro";
					f.push(t);
					rotulo(t);
					break;
				case "victoria":
					t = e.motivo === "nexos" ? "¡Los cuatro Nexos!" : "¡Tríada completa!";
					f.push(quien(e.jugador) + ": " + t);
					rotulo(t);
					break;
				case "gameOver":
					f.push("fin de la partida");
					rotulo("Fin de la partida");
					break;
				case "sacrifice":
					t = quien(e.owner) + (e.exhume ? " exhuma " : " sacrifica ") + e.card.name + " (+" + e.mana + " maná)";
					f.push(t);
					V.sonar("SACRIFICE");
					if (e.owner === Engine.OPPONENT) rotulo(t);
					break;
				case "lifeLoss":
					f.push(quien(e.owner) + " pierde " + e.amount + " de vida");
					break;
				case "pay":
					f.push("paga " + e.cost + " de maná");
					break;
				case "turn":
					f.push(e.owner === Engine.PLAYER ? "tu turno" : "turno del rival");
					break;
				case "draw":
					f.push(quien(e.owner) + " roba una carta");   // nunca el nombre: la mano del rival es secreta
					break;
				case "toGraveyard":
					sobran++;
					break;
				case "exile":
					if (e.reason !== "sacrificio") f.push(e.card.name + " va al Destierro");
					break;
				case "ability":
					f.push(e.code === 5 && e.owner === Engine.OPPONENT ? "habilidad en la mano del rival" : "habilidad de " + e.card.name + " (sin efecto aún)");
					break;
				case "abilityEnd":
					f.push("termina la habilidad de " + e.card.name);
					break;
				case "racha":
					f.push(quien(e.jugador) + ": racha " + e.nivel);
					break;
				case "rachaRota":
					f.push(quien(e.jugador) + ": racha rota");
					break;
				case "volatile":
					f.push(quien(e.owner) + " pierde " + e.amount + " de maná caducado");
					break;
				case "elements":
					f.push("se sortean de nuevo los elementos");
					paso(180, sortear(e.elements.slice()), true);
					break;
				case "rendicion":
					f.push(quien(e.player) + (e.player === Engine.PLAYER ? " te rindes" : " se rinde"));
					break;
				case "auction":
					f.push("subasta: empieza " + (e.winner === Engine.PLAYER ? "el azul (tú)" : "el rival"));
					break;
				case "move":
					f.push("una carta cambia de zona");
					break;
				case "invalid":
					break;
				default:
					f.push(e.type);
				}
			}
			if (sobran) f.push(sobran + " carta(s) al cementerio");
			frases.push(f);
		});
		return {pasos: pasos, frases: frases};
	}

	function sonido(clave, hacer) {
		return function(anima) { V.sonar(clave); hacer(anima); };
	}

	function colocar(e) {
		return function(anima) {
			var s = BASICO.Partida.estado(), c = U.celdas[e.position];
			pintarCarta(c.carta, e.card, e.owner, efectivos(s, e.card, elementos[e.position] || 0), "");
			c.carta.owner = e.owner;
			pintarMano();
			anima(c.carta.n, "aparece");
			V.sonar("PLACE");
		};
	}
	function capturar(lista) {
		return function(anima) {
			var s = BASICO.Partida.estado();
			lista.forEach(function(e) {
				var c = U.celdas[e.position];
				pintarCarta(c.carta, e.card, e.owner, efectivos(s, e.card, elementos[e.position] || 0), "");
				anima(c.carta.n, "giro");
			});
			V.sonar("CAPTURE");
		};
	}
	function resaltar(posiciones, t) {
		return function(anima) {
			cartel(t)(anima);
			posiciones.forEach(function(q) { anima(U.celdas[q].carta.n, "pulso"); });
			V.sonar("LINE");
		};
	}
	function sortear(nuevos) {
		return function() {
			elementos = nuevos;
		};
	}

	function alEventos(lista, s, grupos) {
		if (!U) return;
		var r = preparar(grupos || [lista]);
		if (!U.capa._fija || Engine.isOver(s)) cerrarCapa();
		U.celdas.forEach(function(c) {
			clase(c.n, c.n._c.replace(/ (legal|peligro)/g, ""));
			texto(c.pista, "");
		});
		r.frases.forEach(anotar);
		if (sel >= s.player.hand.length) sel = -1;
		BASICO.Cola.correr(r.pasos, alTerminar);
	}

	function alTerminar() {
		if (!U) return;
		clase(U.cartel, "cartel oculta");
		V.sincronizar();
		var s = BASICO.Partida.estado();
		if (Engine.isOver(s)) { BASICO.Inicio.mostrarFin(); return; }
		if (BASICO.Partida.continuar()) return;
	}

	/** Entra en la pantalla de partida (tras la subasta o al empezar sin ella). */
	V.abrir = function(grupos) {
		sel = -1; registro = [];
		construir();
		BASICO.Partida.alEventos = alEventos;
		BASICO.Partida.alPensar = function() { if (U) pintarControles(BASICO.Partida.estado()); };
		V.sincronizar();
		if (grupos) {
			grupos.forEach(function(g) { anotar(preparar([g]).frases[0]); });
		}
		if (Engine.isOver(BASICO.Partida.estado())) BASICO.Inicio.mostrarFin();
		else BASICO.Partida.continuar();
	};

	/** Capa de la partida para el cuadro de fin. */
	V.capaFin = function() { return U ? abrirCapa() : null; };

	V.cerrar = function() {
		BASICO.Cola.vaciar();
		BASICO.Cola.alCambiar = null;
		BASICO.Partida.alEventos = BASICO.Partida.alPensar = null;
		U = null;
		vaciar(V.app);
		if (BASICO.Imagenes && BASICO.Imagenes.soltar) BASICO.Imagenes.soltar();
	};

	return V;
})();
