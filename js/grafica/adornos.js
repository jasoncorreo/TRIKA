"use strict";

/**
 * ADORNOS (30-dic-2026, pedido de Yei): objetos decorativos que se compran con coronas en las tiendas de la Aventura (aventura/bazar.json) y se lucen en todos
 * los modos: tableros, fundas (dorso de las cartas), bordes de carta, cubierta y acabado del Álbum (oro, plata, piedras) y cosas para Ulu. Solo cambian el dibujo: ni una regla, ni un
 * valor, ni la IA. Cada persona ve los suyos en su pantalla, también en red. Todo se dibuja por código; sin adorno puesto, se ve lo de siempre.
 * Lo comprado vive en el guardado de la Aventura (v.adornos); lo que se lleva puesto, en localStorage «trika.adornos» {puestos: {tipo: id}, no: 1 si están
 * apagados}. Un adorno puesto que ya no se tiene (se borró el progreso) no se ve.
 */
Game.Adornos = (function() {
	var A = {CLAVE: "trika.adornos", TIPOS: ["tablero", "funda", "borde", "album", "acabado", "ulu"],
		NOMBRE: {tablero: "Tablero", funda: "Funda de las cartas", borde: "Borde de las cartas", album: "Cubierta del Álbum", acabado: "Acabado del Álbum", ulu: "Para llevar puesto"}};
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
		if (al) d.setAttribute("data-album", al); else if (d.removeAttribute) d.removeAttribute("data-album");
		if (ac) d.setAttribute("data-acabado", ac); else if (d.removeAttribute) d.removeAttribute("data-acabado");
		if (fu) { try { c = A.dorso(148); url = c && c.toDataURL ? c.toDataURL() : ""; } catch (e) { url = ""; } }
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
	function luz(g, x, y, r, c) { var q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
	function fondo(g, w, a, b) { var q = g.createRadialGradient(w / 2, w / 2, w * 0.05, w / 2, w / 2, w * 0.75); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, w); }
	function metal(g, w, a, b) { var q = g.createLinearGradient(0, 0, w, w); q.addColorStop(0, a); q.addColorStop(0.5, b); q.addColorStop(1, a); return q; }
	/** Doble marco de las fundas: del borde hacia dentro. */
	function marco(g, w, a, b) {
		g.strokeStyle = metal(g, w, a, b); g.lineWidth = w * 0.026; caja(g, w * 0.03, w * 0.03, w * 0.94, w * 0.94, w * 0.07); g.stroke();
		g.lineWidth = w * 0.007; caja(g, w * 0.075, w * 0.075, w * 0.85, w * 0.85, w * 0.045); g.stroke();
	}
	/** Dibuja y repite girado 180°: una funda se ve igual de pie y al revés. */
	function doble(g, w, f) { f(g, w); g.save(); g.translate(w, w); g.rotate(PI); f(g, w); g.restore(); }
	function hoja(g, x, y, r, ang, c) { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.55, -r * 0.6, 0, -r * 1.5); g.quadraticCurveTo(-r * 0.55, -r * 0.6, 0, 0); g.fillStyle = c; g.fill(); g.restore(); }
	function estrella(g, x, y, r, c) {
		var i, a, q; g.beginPath();
		for (i = 0; i < 8; i++) { a = i * PI / 4 - PI / 2; q = i % 2 ? r * 0.26 : r; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); }
		g.closePath(); g.fillStyle = c; g.fill();
	}
	function engranaje(g, x, y, r, n, c, hueco) {
		var i, a, d = PI / n; g.beginPath();
		for (i = 0; i < n * 2; i++) { a = i * d; g.arc(x, y, i % 2 ? r * 0.82 : r, a - d * 0.42, a + d * 0.42); }
		g.closePath(); g.fillStyle = c; g.fill(); disco(g, x, y, r * 0.42, hueco); aro(g, x, y, r * 0.62, hueco, r * 0.06); disco(g, x, y, r * 0.16, c);
	}
	function farol(g, x, y, s) {
		luz(g, x, y, s * 2.1, "rgba(255,196,96,0.55)");
		g.fillStyle = "#1c1420"; g.strokeStyle = "#e9c98a"; g.lineWidth = s * 0.09;
		g.beginPath(); g.moveTo(x - s * 0.42, y - s * 0.6); g.lineTo(x + s * 0.42, y - s * 0.6); g.lineTo(x + s * 0.56, y + s * 0.6); g.lineTo(x - s * 0.56, y + s * 0.6); g.closePath(); g.fill(); g.stroke();
		g.beginPath(); g.moveTo(x, y - s * 0.42); g.bezierCurveTo(x + s * 0.4, y, x + s * 0.26, y + s * 0.42, x, y + s * 0.42); g.bezierCurveTo(x - s * 0.26, y + s * 0.42, x - s * 0.4, y, x, y - s * 0.42); g.fillStyle = "#ffd27a"; g.fill();
		g.beginPath(); g.moveTo(x, y - s * 0.6); g.lineTo(x, y - s * 1.05); g.stroke();
	}

	var FUNDAS = {
		fun_faroles: function(g, w) {
			var i; fondo(g, w, "#3a2a5a", "#130e22");
			for (i = 0; i < 26; i++) disco(g, w * (0.1 + 0.8 * ((i * 0.618) % 1)), w * (0.1 + 0.8 * ((i * 0.377 + 0.13) % 1)), w * (0.003 + 0.003 * (i % 3)), "rgba(255,214,140,0.5)");
			g.strokeStyle = "rgba(233,201,138,0.45)"; g.lineWidth = w * 0.007; g.beginPath(); g.moveTo(w * 0.1, w * 0.3); g.quadraticCurveTo(w * 0.5, w * 0.44, w * 0.9, w * 0.3); g.moveTo(w * 0.1, w * 0.7); g.quadraticCurveTo(w * 0.5, w * 0.56, w * 0.9, w * 0.7); g.stroke();
			[[0.22, 0.27], [0.78, 0.27], [0.22, 0.79], [0.78, 0.79]].forEach(function(p) { farol(g, w * p[0], w * p[1], w * 0.07); });
			farol(g, w * 0.5, w * 0.52, w * 0.15);
			marco(g, w, "#8d6a34", "#f3d79a");
		},
		fun_trigo: function(g, w) {
			fondo(g, w, "#7a4a22", "#2c190c");
			doble(g, w, function() {
				[-0.36, 0, 0.36].forEach(function(a) {
					var i; g.save(); g.translate(w * 0.5, w * 0.54); g.rotate(a);
					g.strokeStyle = "#e8c06a"; g.lineWidth = w * 0.01; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -w * 0.33); g.stroke();
					for (i = 0; i < 6; i++) { hoja(g, 0, -w * (0.14 + i * 0.034), w * 0.036, 0.62, "#f2cf7e"); hoja(g, 0, -w * (0.14 + i * 0.034), w * 0.036, -0.62, "#d9a94c"); }
					hoja(g, 0, -w * 0.335, w * 0.036, 0, "#ffe6a6"); g.restore();
				});
			});
			disco(g, w * 0.5, w * 0.5, w * 0.06, "#8a3b26"); aro(g, w * 0.5, w * 0.5, w * 0.06, "#f2cf7e", w * 0.01);
			marco(g, w, "#9a6a2c", "#ffe0a0");
		},
		fun_remaches: function(g, w) {
			var i, j; g.fillStyle = metal(g, w, "#4a3a30", "#a8765a"); g.fillRect(0, 0, w, w);
			g.strokeStyle = "rgba(20,12,8,0.6)"; g.lineWidth = w * 0.01;
			[0.33, 0.67].forEach(function(k) { g.beginPath(); g.moveTo(w * k, 0); g.lineTo(w * k, w); g.moveTo(0, w * k); g.lineTo(w, w * k); g.stroke(); });
			for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { disco(g, w * (0.12 + i * 0.253), w * (0.12 + j * 0.253), w * 0.017, "#2a1a12"); disco(g, w * (0.117 + i * 0.253), w * (0.116 + j * 0.253), w * 0.012, "#e2b28e"); }
			disco(g, w * 0.5, w * 0.5, w * 0.17, "#2a1c16"); aro(g, w * 0.5, w * 0.5, w * 0.17, "#d99a6c", w * 0.02);
			for (i = 0; i < 12; i++) { g.save(); g.translate(w * 0.5, w * 0.5); g.rotate(i * PI / 6); g.fillStyle = "#f0c8a4"; g.fillRect(-w * 0.004, -w * 0.155, w * 0.008, w * (i % 3 ? 0.022 : 0.04)); g.restore(); }
			doble(g, w, function() { g.save(); g.translate(w * 0.5, w * 0.5); g.fillStyle = "#ffd9b4"; g.fillRect(-w * 0.007, -w * 0.115, w * 0.014, w * 0.115); g.restore(); });
			disco(g, w * 0.5, w * 0.5, w * 0.02, "#ffd9b4"); marco(g, w, "#6a4632", "#f0c09a");
		},
		fun_olas: function(g, w) {
			var x, y, k, r = w * 0.1; fondo(g, w, "#1f6a86", "#0a2436");
			for (y = 0; y < 14; y++) for (x = -1; x < 7; x++) for (k = 3; k > 0; k--) {
				var cx = x * r * 2 + (y % 2 ? r : 0), cy = y * r * 0.8 + r; g.beginPath(); g.arc(cx, cy, r * k / 3, PI, 0); g.closePath(); g.fillStyle = k === 3 ? "#0d3a52" : k === 2 ? "#17587a" : "#2b7f9f"; g.fill(); g.strokeStyle = "rgba(190,236,246,0.5)"; g.lineWidth = w * 0.005; g.stroke();
			}
			disco(g, w * 0.5, w * 0.5, w * 0.17, "#0a2a3e"); aro(g, w * 0.5, w * 0.5, w * 0.17, "#d8f2f2", w * 0.014);
			estrella(g, w * 0.5, w * 0.5, w * 0.145, "#d8f2f2"); g.save(); g.translate(w * 0.5, w * 0.5); g.rotate(PI / 4); estrella(g, 0, 0, w * 0.085, "#7fc7d6"); g.restore(); disco(g, w * 0.5, w * 0.5, w * 0.018, "#0a2a3e");
			marco(g, w, "#4a8a9a", "#e2f8f4");
		},
		fun_espiral: function(g, w) {
			var i, a, r, k; fondo(g, w, "#2f7a62", "#0b2a22");
			g.save(); g.translate(w * 0.5, w * 0.5); g.lineCap = "round";
			for (k = 0; k < 24; k++) { g.save(); g.rotate(k * PI / 12); g.fillStyle = k % 2 ? "rgba(255,224,150,0.05)" : "rgba(4,20,16,0.16)"; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, w * 0.75, 0, PI / 12); g.closePath(); g.fill(); g.restore(); }
			[["rgba(5,24,18,0.8)", 0.05], ["#b98a3c", 0.034], ["#ffe4a0", 0.009]].forEach(function(t) {   // latón: sombra, cuerpo y brillo
				g.strokeStyle = t[0]; g.lineWidth = w * t[1]; g.beginPath();
				for (i = 0; i <= 150; i++) { a = i * PI / 25; r = w * (0.035 + 0.37 * i / 150); if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(r, 0); }
				g.stroke();
			});
			g.restore();
			for (i = 0; i < 4; i++) { a = PI / 4 + i * PI / 2; estrella(g, w * 0.5 + Math.cos(a) * w * 0.53, w * 0.5 + Math.sin(a) * w * 0.53, w * 0.055, "#ffe4a0"); }
			disco(g, w * 0.5, w * 0.5, w * 0.03, "#ffe4a0"); marco(g, w, "#8a6428", "#ffe9b4");
		},
		fun_estrellas: function(g, w) {
			var i; fondo(g, w, "#232a5e", "#070818");
			for (i = 0; i < 46; i++) disco(g, w * ((i * 0.618) % 1), w * ((i * 0.3819 + 0.2) % 1), w * (0.002 + 0.0022 * (i % 3)), "rgba(226,232,255,0.75)");
			g.strokeStyle = "rgba(200,212,255,0.4)"; g.lineWidth = w * 0.005; g.beginPath(); g.moveTo(w * 0.5, w * 0.2); g.lineTo(w * 0.8, w * 0.5); g.lineTo(w * 0.5, w * 0.8); g.lineTo(w * 0.2, w * 0.5); g.closePath(); g.stroke();
			[[0.5, 0.2, "#ffd89a"], [0.8, 0.5, "#a8dcff"], [0.5, 0.8, "#ffd89a"], [0.2, 0.5, "#a8dcff"]].forEach(function(p) { luz(g, w * p[0], w * p[1], w * 0.17, p[2] === "#ffd89a" ? "rgba(255,216,154,0.75)" : "rgba(168,220,255,0.75)"); estrella(g, w * p[0], w * p[1], w * 0.085, "#fffaf0"); });
			aro(g, w * 0.5, w * 0.5, w * 0.1, "rgba(226,232,255,0.7)", w * 0.008); marco(g, w, "#59649c", "#e6ecff");
		},
		fun_brasas: function(g, w) {
			var i; fondo(g, w, "#6a1c0e", "#160605");
			doble(g, w, function() {
				[[0.5, 0.3, 0.13], [0.36, 0.4, 0.085], [0.64, 0.4, 0.085]].forEach(function(p) {
					[["#c23a16", 1], ["#f0862a", 0.7], ["#ffe08a", 0.38]].forEach(function(c) {
						var x = w * p[0], y = w * (p[1] + p[2] * 0.62), s = w * p[2] * c[1]; g.beginPath(); g.moveTo(x, y - s * 1.7); g.bezierCurveTo(x + s * 0.2, y - s, x + s * 0.95, y - s * 0.5, x + s * 0.6, y - s * 0.05); g.quadraticCurveTo(x, y + s * 0.3, x - s * 0.6, y - s * 0.05); g.bezierCurveTo(x - s * 0.8, y - s * 0.6, x - s * 0.15, y - s * 0.8, x, y - s * 1.7); g.fillStyle = c[0]; g.fill();
					});
				});
			});
			for (i = 0; i < 24; i++) disco(g, w * (0.1 + 0.8 * ((i * 0.618) % 1)), w * (0.1 + 0.8 * ((i * 0.271) % 1)), w * 0.004, "rgba(255,190,110,0.8)");
			marco(g, w, "#7a2a14", "#ffb060");
		},
		fun_engranajes: function(g, w) {
			fondo(g, w, "#2e4a4a", "#0e1a1c");
			doble(g, w, function() { engranaje(g, w * 0.24, w * 0.25, w * 0.13, 12, "#c08a4a", "#152628"); engranaje(g, w * 0.76, w * 0.27, w * 0.09, 10, "#8d6436", "#152628"); });
			engranaje(g, w * 0.5, w * 0.5, w * 0.2, 16, "#e8bd74", "#152628");
			marco(g, w, "#7d5a2c", "#f2d49a");
		},
		fun_lana: function(g, w) {
			var c = ["#e0506a", "#f0c040", "#4ab0a0", "#a070e0"], i, k; fondo(g, w, "#4a3560", "#1c1228");
			g.lineCap = "round";
			for (i = 0; i < 4; i++) { g.strokeStyle = c[i]; g.lineWidth = w * 0.013; g.beginPath(); for (k = 0; k <= 90; k++) { var t = k / 90 * PI * 2; g[k ? "lineTo" : "moveTo"](w * (0.5 + 0.37 * Math.sin((i + 2) * t + i)), w * (0.5 + 0.37 * Math.sin((i + 3) * t + i * 1.7))); } g.stroke(); }
			disco(g, w * 0.5, w * 0.5, w * 0.16, "#c23a56"); g.save(); g.beginPath(); g.arc(w * 0.5, w * 0.5, w * 0.16, 0, PI * 2); g.clip(); g.strokeStyle = "#f28aa0"; g.lineWidth = w * 0.01;
			for (i = -4; i < 5; i++) { g.beginPath(); g.arc(w * (0.5 + i * 0.05), w * 0.32, w * 0.2, 0, PI); g.stroke(); g.beginPath(); g.arc(w * 0.68, w * (0.5 + i * 0.05), w * 0.2, PI / 2, PI * 1.5); g.stroke(); } g.restore();
			marco(g, w, "#7a5a9a", "#ffd0dc");
		}
	};
	/** Funda puesta, de `lado` px; null = el dorso de siempre. @param {string=} id para verla sin ponérsela */
	A.dorso = function(lado, id) {
		id = id || A.puesto("funda");
		var w = Math.max(24, Math.round(lado));
		return FUNDAS[id] ? hecho(id + "_" + w, w, FUNDAS[id]) : null;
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

	/** Cada tablero: [tinte de las losas, tinte de los Nexos, líneas, dibujo de cada losa]. Se pinta encima de la imagen, que se sigue viendo debajo. */
	var TABLEROS = {
		tab_luna: ["rgba(60,96,170,0.34)", "rgba(170,206,255,0.24)", "rgba(200,222,255,0.6)", function(g, s) { aro(g, 0, 0, s * 0.27, "rgba(200,222,255,0.35)", s * 0.012); g.beginPath(); g.arc(0, 0, s * 0.19, PI * 0.35, PI * 1.65); g.arc(s * 0.09, 0, s * 0.155, PI * 1.55, PI * 0.45, true); g.closePath(); g.fillStyle = "rgba(210,228,255,0.3)"; g.fill(); }],
		tab_cobre: ["rgba(168,92,48,0.36)", "rgba(240,176,120,0.3)", "rgba(240,184,132,0.65)", function(g, s) { engranaje(g, 0, 0, s * 0.27, 12, "rgba(232,164,108,0.26)", "rgba(40,20,12,0.4)"); }],
		tab_musgo: ["rgba(66,120,58,0.36)", "rgba(176,220,140,0.26)", "rgba(176,214,128,0.55)", function(g, s) { var i; for (i = 0; i < 6; i++) hoja(g, 0, 0, s * 0.17, i * PI / 3, i % 2 ? "rgba(150,200,104,0.26)" : "rgba(112,164,78,0.3)"); }],
		tab_mapa: ["rgba(188,146,80,0.5)", "rgba(244,216,150,0.4)", "rgba(92,56,26,0.75)", function(g, s) {
			var i; g.strokeStyle = "rgba(74,42,18,0.26)"; g.lineWidth = s * 0.008;
			for (i = 0; i < 8; i++) { g.save(); g.rotate(i * PI / 4); g.beginPath(); g.moveTo(0, s * 0.1); g.lineTo(0, s * 0.4); g.stroke(); g.restore(); }   // rumbos
			aro(g, 0, 0, s * 0.4, "rgba(74,42,18,0.2)", s * 0.01);
			g.fillStyle = "rgba(74,42,18,0.5)";
			for (i = 0; i < 6; i++) { g.beginPath(); g.arc(-s * 0.32 + i * s * 0.052, s * 0.27 - Math.sin(i * 0.9) * s * 0.06 - i * s * 0.03, s * 0.012, 0, PI * 2); g.fill(); }   // el camino de puntos
			g.strokeStyle = "rgba(176,40,28,0.62)"; g.lineWidth = s * 0.035; g.lineCap = "round"; g.beginPath(); g.moveTo(-s * 0.075, -s * 0.075); g.lineTo(s * 0.075, s * 0.075); g.moveTo(s * 0.075, -s * 0.075); g.lineTo(-s * 0.075, s * 0.075); g.stroke();
		}],
		tab_mercado: ["rgba(110,50,150,0.36)", "rgba(226,176,255,0.24)", "rgba(255,206,130,0.65)", function(g, s) { var i; for (i = 0; i < 4; i++) { g.save(); g.rotate(i * PI / 2); g.strokeStyle = "rgba(255,206,130,0.34)"; g.lineWidth = s * 0.014; g.beginPath(); g.arc(0, -s * 0.15, s * 0.15, 0, PI); g.stroke(); g.restore(); } estrella(g, 0, 0, s * 0.13, "rgba(255,214,150,0.32)"); }],
		tab_templo: ["rgba(150,140,112,0.3)", "rgba(255,236,170,0.26)", "rgba(236,214,150,0.6)", function(g, s, n) { var i; g.strokeStyle = "rgba(236,214,150,0.34)"; g.lineWidth = s * 0.014; g.strokeRect(-s * 0.24, -s * 0.24, s * 0.48, s * 0.48); g.fillStyle = "rgba(236,214,150,0.34)"; for (i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-s * 0.2 + i * s * 0.08, (n % 2 ? 1 : -1) * s * 0.07); g.lineTo(-s * 0.12 + i * s * 0.08, (n % 2 ? 1 : -1) * s * 0.07); g.lineTo(-s * 0.16 + i * s * 0.08, 0); g.closePath(); g.fill(); } }]
	};
	/** Tablero de n x n losas de lado s, con la esquina en (0, 0). */
	function pintarTablero(g, id, s, n) {
		var T = TABLEROS[id], i, j, m = s * 0.035, nx, lado = s * n;
		g.strokeStyle = T[2]; g.lineWidth = Math.max(1, s * 0.012); g.globalAlpha = 0.7; caja(g, s * 0.008, s * 0.008, lado - s * 0.016, lado - s * 0.016, s * 0.07); g.stroke(); g.globalAlpha = 1;
		for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
			nx = (i === 0 || i === n - 1) && (j === 0 || j === n - 1);
			caja(g, i * s + m, j * s + m, s - 2 * m, s - 2 * m, s * 0.06); g.fillStyle = T[nx ? 1 : 0]; g.fill(); g.strokeStyle = T[2]; g.lineWidth = Math.max(1, s * 0.012); g.stroke();
			g.save(); g.translate((i + 0.5) * s, (j + 0.5) * s); T[3](g, s, i + j); g.restore();
		}
	}
	/** Dibuja el tablero puesto debajo de las casillas vivas y las cartas. En Aprende, el de siempre. */
	A.tablero = function(ctx) {
		var id = A.puesto("tablero"), s = Game.CARD_LENGTH, n = Game.BOARD_SIZE || 4, c;
		if (!TABLEROS[id] || Game.modo === "tutorial" || !s) return;
		c = hecho(id + "_" + Math.round(s), Math.round(s * n), function(g, w) { g.scale(w / (s * n), w / (s * n)); pintarTablero(g, id, s, n); });
		if (c) ctx.drawImage(c, Game.cellX(0) - s / 2, Game.cellY(0) - s / 2, s * n, s * n);
	};

	/** Lo que lleva Ulu en el mapa y en las escenas (SVG de 100 x 112, encima de su dibujo). */
	var ULU = {
		ulu_bufanda: '<path d="M30.5 32Q50 44 69.5 32L70.5 39Q50 52 29.5 39Z" fill="#c23a3a" stroke="#6e1a1c" stroke-width="1.1"/><path d="M60 42L67 62L58 64.5L54 45Z" fill="#a82e30" stroke="#6e1a1c" stroke-width="1.1"/><path d="M58.8 59.5L65.6 57.6M58.2 62.4L66.4 60.2" stroke="#f2b0a0" stroke-width="1.2"/><path d="M34 37Q50 47 66 37" fill="none" stroke="#f2b0a0" stroke-width="1.2" stroke-dasharray="2.4 2.4"/>',
		ulu_gafas: '<g fill="rgba(160,220,240,0.3)" stroke="#d79a4a" stroke-width="1.8"><circle cx="41.8" cy="20.6" r="6.6"/><circle cx="58.2" cy="20.6" r="6.6"/></g><path d="M48.3 20Q50 18.6 51.7 20M35.2 19.6L31.6 18.4M64.8 19.6L68.4 18.4" fill="none" stroke="#8a5a24" stroke-width="1.8" stroke-linecap="round"/><path d="M38 18Q39.4 15.8 42.2 15.7M54.4 18Q55.8 15.8 58.6 15.7" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>',
		ulu_gorro: '<g transform="translate(18.5 -4.6) scale(0.63)"><path d="M26 21Q48 -8 74 17Q92 16 95 34Q82 26 70 24Q48 14 27 25Z" fill="#5a5fae" stroke="#2c2e66" stroke-width="1.5"/><path d="M23 20Q49 8 76 19L77 27Q50 16 24 28Z" fill="#eef0ff" stroke="#9a9ed0" stroke-width="1.2"/><circle cx="95" cy="37" r="6" fill="#eef0ff" stroke="#9a9ed0" stroke-width="1.2"/><g fill="#ffe9a8"><circle cx="50" cy="7" r="2"/><circle cx="64" cy="13" r="1.6"/><circle cx="80" cy="22" r="1.6"/></g></g>',
		ulu_sombrero: '<g transform="translate(17.5 -7.5) scale(0.65)"><path d="M14 24Q50 6 86 24Q88 31 80 31Q50 18 20 31Q12 31 14 24Z" fill="#3a2a5a" stroke="#1a1230" stroke-width="1.5"/><path d="M32 18Q38 -12 60 -8Q74 -6 66 4Q70 10 68 18Q50 11 32 18Z" fill="#4a3674" stroke="#1a1230" stroke-width="1.5"/><path d="M32 13Q50 6 69 13L69 19Q50 12 31 19Z" fill="#d8a84a"/><rect x="45" y="6" width="11" height="10" rx="2" fill="none" stroke="#fff0c0" stroke-width="2"/></g>'
	};
	A.ulu = function(id) { id = id || A.puesto("ulu"); return ULU[id] ? '<g class="trika-adorno">' + ULU[id] + "</g>" : ""; };

	// ---------------------------------------------------------------- muestras (tienda y Mochila)
	/** ¿Hay dibujo para ese adorno? */
	A.existe = function(a) { return !!({tablero: TABLEROS, funda: FUNDAS, borde: BORDES, ulu: ULU, album: A.ALBUMES, acabado: A.ACABADOS}[a.tipo] || {})[a.id]; };
	/** Encuadernaciones del Álbum: [cuero, sombra, metal]; los colores de la pantalla, en styles.css ([data-album=…]). */
	A.ALBUMES = {alb_bosque: ["#2f5a36", "#12240f", "#d8c27a"], alb_bitacora: ["#1f4c66", "#0a1c2a", "#dfe6e2"], alb_noche: ["#54286e", "#1c0c2a", "#f0b8d0"]};
	/** Acabados del Álbum: [metal claro, metal, sombra, piedras de las cuatro esquinas]. Van encima de cualquier cubierta; los de la pantalla, en styles.css ([data-acabado=…]). */
	A.ACABADOS = {aca_plata: ["#ffffff", "#c3ccd8", "#5f6b7a", null], aca_oro: ["#fff3c4", "#e0b04a", "#7a5316", null], aca_gemas: ["#fff0c0", "#d8a84a", "#6b4813", ["#e0324a", "#3a7bff", "#2fbf71", "#ffb52e"]]};
	/** Una esquinera de metal con el vértice en (0, 0), abierta hacia abajo y a la derecha; con piedra, engastada. */
	function esquinera(g, t, c, piedra) {
		var q = g.createLinearGradient(0, 0, t, t);
		q.addColorStop(0, c[0]); q.addColorStop(0.45, c[1]); q.addColorStop(1, c[2]);
		g.beginPath(); g.moveTo(0, 0); g.lineTo(t, 0); g.quadraticCurveTo(t * 0.62, t * 0.2, t * 0.5, t * 0.5); g.quadraticCurveTo(t * 0.2, t * 0.62, 0, t); g.closePath();
		g.fillStyle = q; g.fill(); g.strokeStyle = c[2]; g.lineWidth = t * 0.05; g.stroke();
		if (!piedra) { disco(g, t * 0.24, t * 0.24, t * 0.08, c[2]); disco(g, t * 0.22, t * 0.22, t * 0.05, c[0]); return; }
		disco(g, t * 0.27, t * 0.27, t * 0.2, c[2]); disco(g, t * 0.27, t * 0.27, t * 0.16, piedra); disco(g, t * 0.22, t * 0.21, t * 0.05, "rgba(255,255,255,0.85)");
	}
	/** Dibuja una muestra de w x w px. */
	A.muestra = function(g, id, w) {
		var a = buscar(id), c, m, q;
		if (!a || !g) return;
		g.save();
		if (a.tipo === "funda") { caja(g, w * 0.04, w * 0.04, w * 0.92, w * 0.92, w * 0.06); g.clip(); c = A.dorso(w * 0.92, id); if (c) g.drawImage(c, w * 0.04, w * 0.04, w * 0.92, w * 0.92); }
		else if (a.tipo === "tablero") { g.fillStyle = "#15131f"; caja(g, w * 0.04, w * 0.04, w * 0.92, w * 0.92, w * 0.05); g.fill(); g.translate(w * 0.08, w * 0.08); m = w * 0.84 / 3; g.fillStyle = "#b9b7a8"; [[0, 0], [2, 0], [0, 2], [2, 2]].forEach(function(p) { g.fillRect((p[0] + 0.035) * m, (p[1] + 0.035) * m, m * 0.93, m * 0.93); }); pintarTablero(g, id, m, 3); }
		else if (a.tipo === "borde") {
			m = w * 0.06; q = w * 0.88; c = g.createLinearGradient(0, m, 0, m + q); c.addColorStop(0, "#3b6fb4"); c.addColorStop(1, "#14305c"); g.fillStyle = c; caja(g, m, m, q, q, w * 0.09); g.fill();
			A.borde(g, m, q, w * 0.09, w * 0.075, id);
		} else if (a.tipo === "album") {
			c = A.ALBUMES[id]; q = g.createLinearGradient(0, 0, w, w); q.addColorStop(0, c[0]); q.addColorStop(1, c[1]); g.fillStyle = q; caja(g, w * 0.16, w * 0.05, w * 0.7, w * 0.9, w * 0.05); g.fill();
			g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(w * 0.16, w * 0.05, w * 0.1, w * 0.9); g.strokeStyle = c[2]; g.lineWidth = w * 0.014; caja(g, w * 0.31, w * 0.11, w * 0.49, w * 0.78, w * 0.03); g.stroke(); estrella(g, w * 0.555, w * 0.5, w * 0.14, c[2]); aro(g, w * 0.555, w * 0.5, w * 0.17, c[2], w * 0.01);
		} else if (a.tipo === "acabado") {
			c = A.ACABADOS[id]; q = g.createLinearGradient(0, 0, w, w); q.addColorStop(0, "#4a3426"); q.addColorStop(1, "#1a110b"); g.fillStyle = q; caja(g, w * 0.14, w * 0.05, w * 0.72, w * 0.9, w * 0.03); g.fill();
			g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(w * 0.14, w * 0.05, w * 0.1, w * 0.9); g.strokeStyle = c[1]; g.lineWidth = w * 0.025; caja(g, w * 0.15, w * 0.06, w * 0.7, w * 0.88, w * 0.03); g.stroke(); estrella(g, w * 0.55, w * 0.5, w * 0.12, c[1]);
			[[0.14, 0.05, 1, 1], [0.86, 0.05, -1, 1], [0.86, 0.95, -1, -1], [0.14, 0.95, 1, -1]].forEach(function(p, i) { g.save(); g.translate(p[0] * w, p[1] * w); g.scale(p[2], p[3]); esquinera(g, w * 0.24, c, c[3] && c[3][i]); g.restore(); });
		}
		g.restore();
	};
	return A;
})();
