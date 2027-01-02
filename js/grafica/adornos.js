"use strict";

/**
 * ADORNOS (30-dic-2026, pedido de Yei): objetos decorativos que se compran con coronas en las tiendas de la Aventura (aventura/bazar.json) y se lucen en todos
 * los modos: tableros, fundas (dorso de las cartas), bordes de carta, cubierta y acabado del Álbum (oro, plata, piedras), cajas para los mazos y cosas para Ulu. Solo cambian el dibujo: ni una regla, ni un
 * valor, ni la IA. Cada persona ve los suyos en su pantalla, también en red. Se dibujan por código, salvo las fundas pintadas (img/aventura/fundas); sin adorno
 * puesto, se ve lo de siempre.
 * Lo comprado vive en el guardado de la Aventura (v.adornos); lo que se lleva puesto, en localStorage «trika.adornos» {puestos: {tipo: id}, no: 1 si están
 * apagados}. Un adorno puesto que ya no se tiene (se borró el progreso) no se ve.
 */
Game.Adornos = (function() {
	var A = {CLAVE: "trika.adornos", TIPOS: ["tablero", "funda", "borde", "album", "acabado", "caja", "vitrina", "medallero", "ulu"],
		NOMBRE: {tablero: "Tablero", funda: "Funda de las cartas", borde: "Borde de las cartas", album: "Cubierta del Álbum", acabado: "Acabado del Álbum", caja: "Cajas de mazo", vitrina: "Vitrina de trofeos", medallero: "Medallero", ulu: "Para llevar puesto"}};
	var puestos = {}, apagados = false, cache = {}, nCache = 0;

	// ---------------------------------------------------------------- lo que se lleva puesto
	function buscar(id) { var l = (Game.BAZAR || {}).adornos || [], i; for (i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
	A.buscar = buscar;
	A.activos = function() { return !apagados; };
	/** ¿Hay alguno elegido? Sin ninguno, la opción no sale en los menús. */
	A.hay = function() { return Object.keys(puestos).length > 0; };
	/** Lee lo puesto y quita lo que ya no se tiene. */
	A.cargar = function() {
		var r = null, tengo, k;
		try { r = JSON.parse(window.localStorage.getItem(A.CLAVE) || "null"); } catch (e) { r = null; }
		puestos = {};
		apagados = !!(r && r.no);
		r = (r && r.puestos) || {};
		tengo = Object.keys(r).length && Game.Aventura ? Game.Aventura.leer().adornos : [];
		for (k in r) if (A.TIPOS.indexOf(k) >= 0 && buscar(r[k]) && buscar(r[k]).tipo === k && tengo.indexOf(r[k]) >= 0) puestos[k] = r[k];
		A.aplicar();
	};
	function guardar() { try { window.localStorage.setItem(A.CLAVE, JSON.stringify({puestos: puestos, no: apagados ? 1 : 0})); } catch (e) { /* sin almacenamiento */ } }
	/** Id del adorno que se ve ahora de ese tipo; "" = el de siempre. */
	A.puesto = function(tipo) { return apagados ? "" : puestos[tipo] || ""; };
	/** El elegido, aunque estén apagados (para la Mochila). */
	A.elegido = function(tipo) { return puestos[tipo] || ""; };
	/** Se pone un adorno, o se quita si ya se llevaba. `tengo` = los comprados. @return {boolean} */
	A.poner = function(id, tengo) {
		var a = buscar(id);
		if (!a || tengo.indexOf(id) < 0) return false;
		if (puestos[a.tipo] === id) delete puestos[a.tipo]; else puestos[a.tipo] = id;
		guardar();
		A.aplicar();
		if (Game.updateHelpDisplay && typeof document !== "undefined") Game.updateHelpDisplay();
		return true;
	};
	A.alternar = function() { apagados = !apagados; guardar(); A.aplicar(); if (Game.updateHelpDisplay) Game.updateHelpDisplay(); };
	/** Lo que se ve fuera del lienzo: Álbum y dorsos de la subasta (CSS), y cartas ya dibujadas. */
	A.aplicar = function() {
		var d = typeof document !== "undefined" ? document.documentElement : null, al = A.puesto("album"), ac = A.puesto("acabado"), fu = A.puesto("funda"), c, url = "";
		if (typeof Card !== "undefined" && Card.vaciarCache) Card.vaciarCache();
		if (!d || !d.setAttribute || !d.style || !d.style.setProperty) return;
		["tablero", "album"].forEach(function(k) { var x = A.puesto(k); if (A.archivo(x)) pintura(x); });   // se piden ya: al empezar la partida o abrir el Álbum no cambian de golpe
		if (al) d.setAttribute("data-album", al); else if (d.removeAttribute) d.removeAttribute("data-album");
		if (ac) d.setAttribute("data-acabado", ac); else if (d.removeAttribute) d.removeAttribute("data-acabado");
		if (fu && A.archivo(fu)) url = A.archivo(fu);
		else if (fu) { try { c = A.dorso(148); url = c && c.toDataURL ? c.toDataURL() : ""; } catch (e) { url = ""; } }
		if (url) d.style.setProperty("--dorso", "url(" + url + ")"); else d.style.removeProperty("--dorso");
	};

	// ---------------------------------------------------------------- dibujo
	function lienzo(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h || w; return c; }
	/** Lienzo guardado por clave; f(g, w) lo dibuja la primera vez. null sin lienzo (pruebas en Node). */
	function hecho(clave, w, f) {
		var c = cache[clave], g;
		if (c) return c;
		if (typeof document === "undefined" || !document.createElement) return null;
		if (nCache > 40) { cache = {}; nCache = 0; }
		c = lienzo(w);
		g = c.getContext && c.getContext("2d");
		if (!g) return null;
		f(g, w);
		cache[clave] = c;
		nCache++;
		return c;
	}
	var PI = Math.PI;
	function caja(g, x, y, w, h, r) {
		g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
	}
	function disco(g, x, y, r, c) { g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fillStyle = c; g.fill(); }
	function aro(g, x, y, r, c, l) { g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.strokeStyle = c; g.lineWidth = l; g.stroke(); }
	function hoja(g, x, y, r, ang, c) { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.55, -r * 0.6, 0, -r * 1.5); g.quadraticCurveTo(-r * 0.55, -r * 0.6, 0, 0); g.fillStyle = c; g.fill(); g.restore(); }
	function estrella(g, x, y, r, c) {
		var i, a, q; g.beginPath();
		for (i = 0; i < 8; i++) { a = i * PI / 4 - PI / 2; q = i % 2 ? r * 0.26 : r; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); }
		g.closePath(); g.fillStyle = c; g.fill();
	}
	/** Adornos pintados (1-ene-2027): img/aventura/<carpeta del tipo>/<id>.webp. Solo se descarga lo que se lleva puesto y lo que se ve en la tienda o la Mochila. */
	var CARPETAS = {funda: "fundas", album: "albumes", tablero: "tableros", caja: "cajas", vitrina: "muebles", medallero: "muebles"}, PINTADAS = {fun_trigo: 1, fun_remaches: 1, fun_estrellas: 1, fun_espiral: 1, fun_engranajes: 1, fun_lana: 1, caj_bosque: 1, caj_marea: 1, caj_forja: 1, caj_gala: 1, alb_bosque: 1, alb_bitacora: 1, alb_noche: 1, tab_luna: 1, tab_cobre: 1, tab_musgo: 1, tab_mercado: 1, tab_templo: 1, tab_mapa: 1, vit_nogal: 1, vit_medianoche: 1, med_terciopelo: 1, med_onix: 1, fun_antiguas: 1, fun_emblema: 1, fun_tarot: 1, fun_brasas: 1, fun_olas: 1, fun_tierra: 1, fun_rayo: 1, fun_hielo: 1, fun_viento: 1, fun_veneno: 1, fun_bosque: 1, fun_faroles: 1, fun_acero: 1, fun_oro: 1, fun_joyas: 1, fun_diamantes: 1}, pinturas = {};
	A.archivo = function(id) { var a = PINTADAS[id] && buscar(id); return a ? "img/aventura/" + CARPETAS[a.tipo] + "/" + id + ".webp" : ""; };
	/** La pintura de un adorno, o null mientras se descarga (se ve el dorso de siempre); `luego` se llama al llegar. */
	/** Dibujo de una caja de mazo: la suya, si se tiene; si no, la que se lleva puesta para todos los mazos; y si no hay ninguna, la de cartón y cordel. */
	A.CAJA = "caj_cordel";
	A.caja = function(id, tengo) {
		var a = buscar(id);
		if (apagados || id === A.CAJA || !a || a.tipo !== "caja" || tengo.indexOf(id) < 0) id = id === A.CAJA ? id : A.puesto("caja") || A.CAJA;
		return "img/aventura/cajas/" + id + ".webp";
	};
	function pintura(id, luego, ruta) {
		var p = pinturas[id];
		if (!p) {
			if (typeof Image === "undefined") return null;
			p = pinturas[id] = {img: new Image(), lista: false, esperan: []};
			p.img.onload = function() { p.lista = true; p.esperan.splice(0).forEach(function(f) { f(); }); };
			p.img.onerror = function() { delete pinturas[id]; };   // sin conexión: se vuelve a pedir la próxima vez
			p.img.src = ruta || A.archivo(id);
		}
		if (p.lista) return p.img;
		if (luego) p.esperan.push(luego);
		return null;
	}
	/** Funda puesta, de `lado` px; null = el dorso de siempre. @param {string=} id para verla sin ponérsela */
	A.dorso = function(lado, id) {
		id = id || A.puesto("funda");
		var w = Math.max(24, Math.round(lado));
		var img = PINTADAS[id] ? pintura(id) : null;
		return img ? hecho(id + "_" + w, w, function(g, n) { g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, n, n); }) : null;
	};

	/** Recorre el centro del metal de un marco, n puntos por lado: f(x, y, ángulo hacia fuera, número). */
	function alrededor(f, lado, t, n, h) {
		var i, k, p, m = f + t / 2, L = lado - t;
		for (k = 0; k < 4; k++) for (i = 0; i < n; i++) { p = m + L * (i + 0.5) / n; h(k === 0 ? p : k === 1 ? m + L : k === 2 ? m + L - (p - m) : m, k === 0 ? m : k === 1 ? p : k === 2 ? m + L : m + L - (p - m), k * PI / 2, k * n + i); }
	}
	var BORDES = {
		bor_hiedra: function(g, f, lado, r, t) {
			g.strokeStyle = "#2e4a22"; g.lineWidth = t * 0.62; caja(g, f + t / 2, f + t / 2, lado - t, lado - t, r); g.stroke();
			alrededor(f, lado, t, 9, function(x, y, a, n) { hoja(g, x, y, t * 0.62, a + (n % 2 ? 1.9 : -1.2), n % 2 ? "#7fae4e" : "#5a8c3a"); if (n % 5 === 2) disco(g, x, y, t * 0.17, "#d8495a"); });
		},
		bor_cobre: function(g, f, lado, r, t) {
			var q = g.createLinearGradient(f, f, f + lado, f + lado); q.addColorStop(0, "#5c2e18"); q.addColorStop(0.3, "#e0935c"); q.addColorStop(0.55, "#8a4826"); q.addColorStop(0.8, "#f0b080"); q.addColorStop(1, "#5c2e18");
			g.strokeStyle = q; g.lineWidth = t * 0.86; caja(g, f + t / 2, f + t / 2, lado - t, lado - t, r); g.stroke();
			alrededor(f, lado, t, 7, function(x, y, a, n) { disco(g, x, y, t * (0.14 + 0.06 * (n % 3)), n % 3 === 1 ? "rgba(74,170,150,0.75)" : "rgba(60,26,12,0.5)"); });
		},
		bor_plata: function(g, f, lado, r, t) {
			g.strokeStyle = "#1a2230"; g.lineWidth = t * 0.9; caja(g, f + t / 2, f + t / 2, lado - t, lado - t, r); g.stroke();
			g.strokeStyle = "#e6eef8"; g.lineWidth = t * 0.16; caja(g, f + t * 0.24, f + t * 0.24, lado - t * 0.48, lado - t * 0.48, r); g.stroke(); caja(g, f + t * 0.78, f + t * 0.78, lado - t * 1.56, lado - t * 1.56, r * 0.8); g.stroke();
			alrededor(f, lado, t, 6, function(x, y) { estrella(g, x, y, t * 0.42, "#ffffff"); });
		},
		bor_oro: function(g, f, lado, r, t) {
			var q = g.createLinearGradient(f, f, f + lado, f + lado), k, c = lado * 0.115; q.addColorStop(0, "#7a5210"); q.addColorStop(0.35, "#fff0b8"); q.addColorStop(0.6, "#c08a24"); q.addColorStop(1, "#f6d878");
			g.strokeStyle = q; g.lineWidth = t * 0.5; caja(g, f + t / 2, f + t / 2, lado - t, lado - t, r); g.stroke();
			for (k = 0; k < 4; k++) {   // filigrana en las esquinas, por dentro del metal
				g.save(); g.translate(f + lado / 2, f + lado / 2); g.rotate(k * PI / 2); g.translate(-lado / 2 + t, -lado / 2 + t); g.lineWidth = Math.max(1, t * 0.24); g.strokeStyle = "#f3cf76";
				g.beginPath(); g.moveTo(0, c * 1.25); g.quadraticCurveTo(c * 0.18, c * 0.18, c * 1.25, 0); g.stroke(); g.beginPath(); g.arc(c * 0.2, c * 0.98, c * 0.15, 0, PI * 1.5); g.stroke(); g.beginPath(); g.arc(c * 0.98, c * 0.2, c * 0.15, PI, PI * 2.5); g.stroke(); g.restore();
			}
			alrededor(f, lado, t, 5, function(x, y) { disco(g, x, y, t * 0.2, "#fff6d0"); });
		},
		bor_vientos: function(g, f, lado, r, t) {
			var q = g.createLinearGradient(f, f, f + lado, f + lado), k, c = lado * 0.062, x, y; q.addColorStop(0, "#6b4a1c"); q.addColorStop(0.3, "#e9c878"); q.addColorStop(0.55, "#96702e"); q.addColorStop(0.8, "#f4dc9a"); q.addColorStop(1, "#6b4a1c");
			g.strokeStyle = q; g.lineWidth = t * 0.8; caja(g, f + t / 2, f + t / 2, lado - t, lado - t, r); g.stroke();
			alrededor(f, lado, t, 12, function(px, py, a, n) { if (n % 12 > 1 && n % 12 < 10) disco(g, px, py, t * (n % 3 ? 0.09 : 0.16), "#4a3212"); });   // la graduación de la brújula
			for (k = 0; k < 4; k++) {   // una rosa de los vientos en cada esquina, girada cada una a su norte
				x = f + (k === 1 || k === 2 ? lado - t * 0.9 : t * 0.9); y = f + (k > 1 ? lado - t * 0.9 : t * 0.9);
				disco(g, x, y, c, "#123c34"); aro(g, x, y, c, "#f4dc9a", Math.max(1, t * 0.16));
				g.save(); g.translate(x, y); g.rotate(k * 0.42 + 0.2); g.save(); g.rotate(PI / 4); estrella(g, 0, 0, c * 0.6, "#b98a3c"); g.restore(); estrella(g, 0, 0, c * 0.92, "#fff2c8"); disco(g, 0, 0, c * 0.14, "#c8402f"); g.restore();
			}
		},
		bor_queso: function(g, f, lado, r, t) {
			g.strokeStyle = "#f2c23c"; g.lineWidth = t * 0.92; caja(g, f + t / 2, f + t / 2, lado - t, lado - t, r); g.stroke();
			alrededor(f, lado, t, 11, function(x, y, a, n) { var s = t * (0.16 + 0.09 * ((n * 7) % 3)), d = t * 0.16 * (n % 2 ? 1 : -1); disco(g, x + Math.sin(a) * d, y + Math.cos(a) * d, s, "#b07a16"); disco(g, x + Math.sin(a) * d, y + Math.cos(a) * d + s * 0.2, s * 0.76, "#d79a22"); });
		}
	};
	/** Borde puesto, encima del metal del marco (Card.cara lo guarda ya dibujado). f = margen, t = ancho del metal. */
	A.borde = function(g, f, lado, r, t, id) { id = id || A.puesto("borde"); if (!BORDES[id]) return; g.save(); BORDES[id](g, f, lado, r, t); g.restore(); };

	/** Tablero pintado: un solo cuadro cortado en losas, con los Nexos más claros para que se sigan distinguiendo. */
	function losas(g, img, s, n) {
		var i, j, m = s * 0.035, l = s - 2 * m, x, y, q;
		for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
			x = i * s + m; y = j * s + m;
			g.save(); caja(g, x, y, l, l, s * 0.06); g.clip();
			g.drawImage(img, 0, 0, s * n, s * n);
			if ((i === 0 || i === n - 1) && (j === 0 || j === n - 1)) { q = g.createRadialGradient(x + l / 2, y + l / 2, 0, x + l / 2, y + l / 2, l * 0.75); q.addColorStop(0, "rgba(255,250,232,0.5)"); q.addColorStop(1, "rgba(255,246,220,0.26)"); }
			else { q = g.createRadialGradient(x + l / 2, y + l / 2, l * 0.1, x + l / 2, y + l / 2, l * 0.78); q.addColorStop(0, "rgba(6,8,18,0.3)"); q.addColorStop(1, "rgba(6,8,18,0.52)"); }   // más oscuro: encima van las cartas
			g.fillStyle = q; g.fillRect(x, y, l, l);
			g.restore();
			g.lineWidth = Math.max(1, s * 0.014); g.strokeStyle = "rgba(0,0,0,0.6)"; caja(g, x, y, l, l, s * 0.06); g.stroke();
			g.lineWidth = Math.max(1, s * 0.008); g.strokeStyle = "rgba(255,255,255,0.22)"; caja(g, x + s * 0.012, y + s * 0.012, l - s * 0.024, l - s * 0.024, s * 0.05); g.stroke();
		}
	}
	/** Dibuja el tablero puesto debajo de las casillas vivas y las cartas. En Aprende, el de siempre. */
	A.tablero = function(ctx) {
		var id = A.puesto("tablero"), s = Game.CARD_LENGTH, n = Game.BOARD_SIZE || 4, c;
		if (!id || Game.modo === "tutorial" || !s) return;
		if (!A.archivo(id) || !pintura(id)) return;   // aún se descarga: el de siempre
		c = hecho(id + "_" + Math.round(s), Math.round(s * n), function(g, w) { g.imageSmoothingQuality = "high"; g.scale(w / (s * n), w / (s * n)); losas(g, pintura(id), s, n); });
		if (c) ctx.drawImage(c, Game.cellX(0) - s / 2, Game.cellY(0) - s / 2, s * n, s * n);
	};

	/** Lo que lleva Ulu en el mapa y en las escenas, pintado (muestras aprobadas el 1-ene-2027): [imagen, x, y, ancho, alto] en su marco de 100 x 112; las mismas medidas para la clara y la violeta. El gorro y el sombrero salen por arriba. */
	var ULU = {
		ulu_bufanda: ["img/ulu/adornos/ulu_bufanda.webp", 28.4, 29.6, 43.85, 17.7],
		ulu_gafas: ["img/ulu/adornos/ulu_gafas.webp", 31.15, 15.65, 38.4, 14.3],
		ulu_gorro: ["img/ulu/adornos/ulu_gorro.webp", 35.3, -7.8, 35.9, 21.4],
		ulu_sombrero: ["img/ulu/adornos/ulu_sombrero.webp", 33.8, -12.5, 32.8, 23.3]
	};
	// Al celebrar y al dudar se usa el mismo dibujo, llevado a donde quedan los ojos: [x, y, giro, tamaño]. La bufanda va por su cuenta: rodea el cuello, no la cara.
	var ULU_POSTURA = {
		azul: {celebra: [50.1, 27.6, 0, 0.85], duda: [47.05, 26.1, -21.5, 0.92], bufanda: {celebra: [50.1, 29.4, 0, 0.85], duda: [50.6, 27.8, -9, 0.88]}},
		violeta: {celebra: [49.8, 30, 0, 0.83], duda: [47, 30.2, -21.8, 0.88], bufanda: {celebra: [49.8, 30.6, 0, 0.83], duda: [50.2, 31.2, -9, 0.85]}}
	};
	A.ulu = function(id, color, gesto) {
		var q = id || A.puesto("ulu"), u = ULU[q], P = ULU_POSTURA[color || "azul"], p;
		if (!u) return "";
		p = q === "ulu_bufanda" ? P.bufanda[gesto] : P[gesto];
		return '<g class="trika-adorno"' + (p ? ' transform="translate(' + p[0] + " " + p[1] + ") rotate(" + p[2] + ") scale(" + p[3] + ') translate(-50 -22.7)"' : "") + '><image href="' + u[0] + '" x="' + u[1] + '" y="' + u[2] + '" width="' + u[3] + '" height="' + u[4] + '" preserveAspectRatio="none"/></g>';
	};

	// ---------------------------------------------------------------- muestras (tienda y Mochila)
	/** ¿Hay dibujo para ese adorno? */
	A.existe = function(a) { return !!A.archivo(a.id) || !!({borde: BORDES, ulu: ULU, acabado: A.ACABADOS}[a.tipo] || {})[a.id]; };
	/** Acabados del Álbum, pintados (muestras aprobadas el 1-ene-2027): [color del filo, cuántas esquineras]. Con una, es la de arriba a la izquierda y se gira; con cuatro, ya vienen orientadas. Van encima de cualquier cubierta; los de la pantalla, en styles.css ([data-acabado=…]). */
	A.ACABADOS = {aca_plata: ["#c3ccd8", 1], aca_oro: ["#e0b04a", 1], aca_gemas: ["#d8a84a", 4]};
	/** Las cuatro imágenes de un acabado: arriba a la izquierda, arriba a la derecha, abajo a la derecha y abajo a la izquierda (como los <i> de .al-cantos). */
	A.esquineras = function(id) { return [1, 2, 3, 4].map(function(n) { return "img/aventura/acabados/" + id + (A.ACABADOS[id][1] > 1 ? "_" + n : "") + ".webp"; }); };
	/** Dibuja una muestra de w x w px. */
	A.muestra = function(g, id, w) {
		var a = buscar(id), c, m, q;
		if (!a || !g) return;
		g.save();
		if (A.archivo(id) && a.tipo !== "funda") {
			c = pintura(id, function() { A.muestra(g, id, w); });
			if (c && a.tipo === "tablero") { g.fillStyle = "#15131f"; caja(g, w * 0.04, w * 0.04, w * 0.92, w * 0.92, w * 0.05); g.fill(); g.translate(w * 0.06, w * 0.06); losas(g, c, w * 0.22, 4); }
			else if (c) { q = w * 0.94 * c.width / c.height; caja(g, (w - q) / 2, w * 0.03, q, w * 0.94, w * 0.03); g.clip(); g.drawImage(c, (w - q) / 2, w * 0.03, q, w * 0.94); }
		}
		else if (a.tipo === "funda") { caja(g, w * 0.04, w * 0.04, w * 0.92, w * 0.92, w * 0.06); g.clip(); if (A.archivo(id)) pintura(id, function() { A.muestra(g, id, w); }); c = A.dorso(w * 0.92, id); if (c) g.drawImage(c, w * 0.04, w * 0.04, w * 0.92, w * 0.92); else { g.fillStyle = "#15131f"; g.fillRect(0, 0, w, w); } }
		else if (a.tipo === "borde") {
			m = w * 0.06; q = w * 0.88; c = g.createLinearGradient(0, m, 0, m + q); c.addColorStop(0, "#3b6fb4"); c.addColorStop(1, "#14305c"); g.fillStyle = c; caja(g, m, m, q, q, w * 0.09); g.fill();
			A.borde(g, m, q, w * 0.09, w * 0.075, id);
		} else if (a.tipo === "acabado") {
			c = A.ACABADOS[id]; q = g.createLinearGradient(0, 0, w, w); q.addColorStop(0, "#4a3426"); q.addColorStop(1, "#1a110b"); g.fillStyle = q; caja(g, w * 0.14, w * 0.05, w * 0.72, w * 0.9, w * 0.03); g.fill();
			g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(w * 0.14, w * 0.05, w * 0.1, w * 0.9); g.strokeStyle = c[0]; g.lineWidth = w * 0.025; caja(g, w * 0.15, w * 0.06, w * 0.7, w * 0.88, w * 0.03); g.stroke(); estrella(g, w * 0.5, w * 0.5, w * 0.1, c[0]);
			m = w * 0.31; g.imageSmoothingQuality = "high";
			A.esquineras(id).forEach(function(ruta, i) {
				var img = pintura(ruta, function() { A.muestra(g, id, w); }, ruta), x = i === 1 || i === 2, y = i > 1;   // x, y: a la derecha, abajo
				if (!img) return;
				g.save(); g.translate(w * (x ? 0.87 : 0.13), w * (y ? 0.96 : 0.04));
				if (c[1] > 1) g.drawImage(img, x ? -m : 0, y ? -m : 0, m, m); else { g.scale(x ? -1 : 1, y ? -1 : 1); g.drawImage(img, 0, 0, m, m); }
				g.restore();
			});
		}
		g.restore();
	};
	return A;
})();
