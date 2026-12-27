"use strict";

/**
 * NUBES DEL MAPA DE AVENTURA: cubren el mapa pintado y se abren en los claros descubiertos. Solo dibujo: no sabe de reglas ni del guardado, recibe geometría
 * en píxeles del mapa ({x, y, r}).
 *  - La capa (<div class="av-nubes">) lleva un lienzo base (sombra + nubes recortadas por la máscara) y un velo con dos tiras de jirones que se deslizan por CSS
 *    (@keyframes avNube en styles.css). En reposo no hay bucle ni temporizadores: solo se redibuja si cambian los datos.
 *  - Sin document o sin lienzo no hace nada; alTerminar se llama igualmente (una vez).
 */
Game.Nubes = (function() {
	var N = {};

	var ANCHO = 768, ALTO = 512;   // lienzo a media resolución; el CSS lo estira

	N.BORDE = 80;        // px de mapa: franja de los cuatro lados que nunca se despeja
	N.DURACION = 900;    // ms del revelado

	var capa = null, base = null, velo = null, tiras = [];
	var lienzos = {};            // máscara, borde, sombra... (fuera de pantalla)
	var fallo = false;           // este entorno no sirve para dibujar
	var escuchando = false;
	var puesta = false;
	var estado = null;           // {clave, ancho, alto, imagen, tono, quieto, claros}
	var claveMascara = null, claveBase = null, claveBorde = null, claveTextura = null;
	var urlJirones = "";
	var imagenes = {};           // url -> {img, lista}
	var rev = null;              // revelado en marcha

	// ---------------------------------------------------------------- utilidades
	function ahora() {
		return typeof performance !== "undefined" && performance.now ? performance.now() : new Date().getTime();
	}

	/** Pseudoazar determinista: mismo lugar, mismo contorno. */
	function azar(semilla) {
		var s = semilla >>> 0;
		return function() {
			s = (s * 1664525 + 1013904223) >>> 0;
			return s / 4294967296;
		};
	}
	function semillaDe(x, y) { return ((Math.round(x) * 73856093) ^ (Math.round(y) * 19349663)) >>> 0; }
	function semillaTexto(t) {
		var h = 7, i;
		for (i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
		return h;
	}

	function copiaClaros(lista) {
		var s = [], i, c;
		for (i = 0; lista && i < lista.length; i++) {
			c = lista[i];
			if (c && isFinite(c.x) && isFinite(c.y) && c.r > 0) s.push({x: +c.x, y: +c.y, r: +c.r});
		}
		return s;
	}
	function claveClaros(lista) {
		return lista.map(function(c) { return c.x + "," + c.y + "," + c.r; }).sort().join(";");
	}

	// ---------------------------------------------------------------- lienzos
	function lienzo(ancho, alto) {
		var c, x, faltan = ["clearRect", "fillRect", "drawImage", "createRadialGradient", "createLinearGradient"], i;
		if (typeof document === "undefined" || !document.createElement) return null;
		c = document.createElement("canvas");
		if (!c || !c.getContext) return null;
		c.width = ancho;
		c.height = alto;
		x = c.getContext("2d");
		if (!x) return null;
		for (i = 0; i < faltan.length; i++) if (typeof x[faltan[i]] !== "function") return null;
		return c;
	}
	function ctx(c) { return c.getContext("2d"); }

	/** Sprite redondo: paradas = [[posición, color], ...]; (fx, fy) desplaza el foco de luz. */
	function sprite(paradas, fx, fy) {
		var c = lienzo(128, 128), x, g, i;
		x = ctx(c);
		g = x.createRadialGradient(64 + (fx || 0), 64 + (fy || 0), 0, 64, 64, 64);
		for (i = 0; i < paradas.length; i++) g.addColorStop(paradas[i][0], paradas[i][1]);
		x.fillStyle = g;
		x.fillRect(0, 0, 128, 128);
		return c;
	}
	function estampa(x, img, cx, cy, ancho, alto) {
		x.drawImage(img, cx - ancho / 2, cy - (alto || ancho) / 2, ancho, alto || ancho);
	}

	function crear() {
		var i, t, nombres = ["mascara", "borde", "viejo", "tmp", "sombra", "textura"];
		if (capa) return true;
		if (fallo || typeof document === "undefined" || !document.createElement) return false;
		var div = document.createElement("div"), v = document.createElement("div");
		if (!div || !div.appendChild || !div.setAttribute || !v.appendChild) { fallo = true; return false; }
		base = lienzo(ANCHO, ALTO);
		for (i = 0; i < nombres.length; i++) lienzos[nombres[i]] = lienzo(ANCHO, ALTO);
		lienzos.chico = lienzo(ANCHO / 2, ALTO / 2);
		if (!base || !lienzos.chico) { fallo = true; return false; }
		lienzos.borrar = sprite([[0, "rgba(0,0,0,1)"], [0.55, "rgba(0,0,0,1)"], [1, "rgba(0,0,0,0)"]]);
		lienzos.bola = sprite([[0, "rgba(255,240,226,1)"], [0.34, "rgba(234,211,216,0.97)"], [0.66, "rgba(188,164,193,0.78)"], [1, "rgba(150,128,170,0)"]], -14, -17);
		lienzos.hondo = sprite([[0, "rgba(82,62,116,0.62)"], [0.5, "rgba(92,72,126,0.4)"], [1, "rgba(104,84,138,0)"]]);
		lienzos.suave = sprite([[0, "rgba(246,232,232,0.9)"], [0.45, "rgba(224,206,222,0.55)"], [1, "rgba(200,180,212,0)"]]);

		div.className = "av-nubes";
		div.setAttribute("aria-hidden", "true");
		div.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;overflow:hidden;pointer-events:none";
		base.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none";
		v.className = "av-velo";
		v.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;overflow:hidden;pointer-events:none";
		tiras = [];
		for (i = 0; i < 2; i++) {
			t = document.createElement("i");
			t.className = "n" + (i + 1);
			// la segunda va media tira corrida para que no coincidan
			t.style.cssText = "position:absolute;display:block;top:0;left:0;width:200%;height:100%;pointer-events:none;background-repeat:repeat-x;background-size:50% 100%;" +
				"background-position:" + (i ? "50%" : "0") + " 0;opacity:" + (i ? 0.35 : 0.5);
			v.appendChild(t);
			tiras.push(t);
		}
		div.appendChild(base);
		div.appendChild(v);
		capa = div;
		velo = v;
		if (!escuchando && document.addEventListener) {
			escuchando = true;
			document.addEventListener("visibilitychange", function() { if (document.hidden) N.saltar(); });
		}
		return true;
	}

	// ---------------------------------------------------------------- texturas
	/** Mar de nubes visto desde arriba: cúmulos de atrás adelante, con sombra debajo y luz arriba a la izquierda. */
	function hacerTextura(tono) {
		if (claveTextura === tono) return;
		claveTextura = tono;
		var c = lienzos.textura, x = ctx(c), R = azar(20261226), g, fila, col, i, cx, cy, tam, a, d, r;
		x.globalAlpha = 1;
		x.globalCompositeOperation = "source-over";
		g = x.createLinearGradient(0, 0, ANCHO, ALTO);
		g.addColorStop(0, "rgb(211,188,197)");
		g.addColorStop(0.5, "rgb(167,146,178)");
		g.addColorStop(1, "rgb(120,101,148)");
		x.fillStyle = g;
		x.fillRect(0, 0, ANCHO, ALTO);
		for (fila = 0; fila < 9; fila++) {
			for (col = 0; col < 11; col++) {
				cx = (col + (fila % 2) * 0.5) * 80 - 30 + (R() - 0.5) * 48;
				cy = fila * 66 - 16 + (R() - 0.5) * 36;
				tam = 38 + R() * 34;
				x.globalAlpha = 0.9;
				estampa(x, lienzos.hondo, cx + tam * 0.3, cy + tam * 0.45, tam * 2.9, tam * 2.1);
				x.globalAlpha = 0.93;
				estampa(x, lienzos.bola, cx, cy, tam * 1.9, tam * 1.5);
				for (i = 0; i < 11; i++) {   // coliflor: bocanadas menores en la orilla alta del cúmulo
					a = Math.PI * (0.75 + R() * 1.5);
					d = tam * (0.35 + R() * 0.55);
					r = tam * (0.24 + R() * 0.32);
					x.globalAlpha = 0.6 + R() * 0.35;
					estampa(x, lienzos.bola, cx + Math.cos(a) * d * 1.15, cy + Math.sin(a) * d * 0.75, r * 2);
				}
			}
		}
		for (i = 0; i < 320; i++) {   // grano fino
			x.globalAlpha = 0.12 + R() * 0.2;
			r = 5 + R() * 13;
			estampa(x, R() < 0.68 ? lienzos.bola : lienzos.hondo, R() * ANCHO, R() * ALTO, r * 2);
		}
		x.globalAlpha = 1;
		g = x.createLinearGradient(0, 0, ANCHO, ALTO);
		g.addColorStop(0, "rgba(255,208,160,0.22)");
		g.addColorStop(0.5, "rgba(255,208,160,0)");
		g.addColorStop(1, "rgba(62,40,104,0.26)");
		x.fillStyle = g;
		x.fillRect(0, 0, ANCHO, ALTO);
		if (tono !== "255,255,255") {
			x.globalCompositeOperation = "multiply";
			if (x.globalCompositeOperation === "multiply") {
				x.fillStyle = "rgb(" + tono + ")";
				x.fillRect(0, 0, ANCHO, ALTO);
			}
			x.globalCompositeOperation = "source-over";
		}
	}

	/** Tira transparente de jirones, continua en horizontal; se convierte una sola vez. */
	function hacerJirones() {
		if (urlJirones) return;
		var c = lienzo(ANCHO, ALTO), x, R = azar(4815162), i, k, cx, cy, ancho, alto, px, py, w, h, alfa;
		if (!c || !c.toDataURL) return;
		x = ctx(c);
		for (i = 0; i < 22; i++) {
			cx = (i + R()) * ANCHO / 22;
			cy = ((i * 7) % 22 + R()) * ALTO / 22;   // repartidos en alto
			ancho = 90 + R() * 130;
			for (k = 0; k < 9; k++) {
				px = cx + (R() - 0.5) * ancho;
				py = cy + (R() - 0.5) * 30 + Math.sin(k) * 7;
				w = 46 + R() * 90;
				h = 14 + R() * 30;
				alfa = 0.16 + R() * 0.3;
				x.globalAlpha = alfa;
				estampa(x, lienzos.suave, px - ANCHO, py, w, h);
				estampa(x, lienzos.suave, px, py, w, h);
				estampa(x, lienzos.suave, px + ANCHO, py, w, h);
			}
		}
		try { urlJirones = c.toDataURL("image/png"); } catch (e) { urlJirones = ""; }
	}

	function pedirImagen(url) {
		if (!url || imagenes[url] || typeof Image !== "function") return;
		var r = imagenes[url] = {img: new Image(), lista: false};
		r.img.onload = function() {
			r.lista = true;
			if (estado && estado.imagen === url) {
				claveBase = null;
				if (!rev) pintar();   // en pleno revelado, el cuadro siguiente ya la usa
			}
		};
		r.img.onerror = function() { r.lista = false; };
		r.img.src = url;
	}

	// ---------------------------------------------------------------- máscara (alfa = densidad de nube)
	/** Abre un claro a la escala k (0..1): un círculo principal y dos coronas de bocados de tamaños distintos, para que el contorno sea de nube y no de flor. */
	function recortar(x, c, k) {
		var R = azar(semillaDe(c.x, c.y)), sx = ANCHO / estado.ancho, sy = ALTO / estado.alto;
		var r = c.r * k * sx, cx = c.x * sx, cy = c.y * sy, n = 19 + Math.floor(R() * 5), i, a, d, rr;
		if (r < 0.5) return;
		estampa(x, lienzos.borrar, cx, cy, r * 2.05);
		for (i = 0; i < n; i++) {
			a = (i + (R() - 0.5) * 0.9) * 2 * Math.PI / n;
			d = r * (0.6 + R() * 0.2);
			rr = r * (0.13 + R() * R() * 0.3);
			estampa(x, lienzos.borrar, cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr * 2);
		}
	}

	/** Marco de nube que nunca se despeja (45 a 80 px de mapa). */
	function hacerBorde() {
		var clave = estado.clave + "|" + estado.ancho + "x" + estado.alto;
		if (claveBorde === clave) return;
		claveBorde = clave;
		var c = lienzos.borde, x = ctx(c), R = azar(semillaTexto(estado.clave)), s = ANCHO / estado.ancho, f = 55 * s, lado, i, n, largo, g, p, d, r;
		var lados = [[0, 0, 0, f, 0, 0, ANCHO, f], [0, ALTO, 0, ALTO - f, 0, ALTO - f, ANCHO, f], [0, 0, f, 0, 0, 0, f, ALTO], [ANCHO, 0, ANCHO - f, 0, ANCHO - f, 0, f, ALTO]];
		x.clearRect(0, 0, ANCHO, ALTO);
		for (lado = 0; lado < 4; lado++) {
			p = lados[lado];
			g = x.createLinearGradient(p[0], p[1], p[2], p[3]);
			g.addColorStop(0, "rgba(0,0,0,1)");
			g.addColorStop(0.45, "rgba(0,0,0,0.9)");
			g.addColorStop(1, "rgba(0,0,0,0)");
			x.fillStyle = g;
			x.fillRect(p[4], p[5], p[6], p[7]);
			largo = lado < 2 ? estado.ancho : estado.alto;
			n = Math.ceil(largo / 30);
			for (i = 0; i <= n; i++) {
				d = (8 + R() * 32) * s;
				r = (22 + R() * 18) * s;
				var t = (i + R() - 0.5) * 30 * s;
				if (lado === 0) estampa(x, lienzos.borrar, t, d, r * 2);
				else if (lado === 1) estampa(x, lienzos.borrar, t, ALTO - d, r * 2);
				else if (lado === 2) estampa(x, lienzos.borrar, d, t, r * 2);
				else estampa(x, lienzos.borrar, ANCHO - d, t, r * 2);
			}
		}
	}

	function hacerMascara() {
		var x = ctx(lienzos.mascara), i;
		hacerBorde();
		x.globalCompositeOperation = "source-over";
		x.clearRect(0, 0, ANCHO, ALTO);
		x.fillStyle = "#000";
		x.fillRect(0, 0, ANCHO, ALTO);
		x.globalCompositeOperation = "destination-out";
		for (i = 0; i < estado.claros.length; i++) recortar(x, estado.claros[i], 1);
		x.globalCompositeOperation = "source-over";
		x.drawImage(lienzos.borde, 0, 0);
	}

	function ponerMascaraVelo() {
		var c = lienzos.chico, x = ctx(c), url, v;
		if (!c.toDataURL) return;
		x.clearRect(0, 0, c.width, c.height);
		x.drawImage(lienzos.mascara, 0, 0, c.width, c.height);
		try { url = c.toDataURL("image/png"); } catch (e) { return; }
		v = "url(\"" + url + "\")";
		velo.style.webkitMaskImage = v;
		velo.style.maskImage = v;
		velo.style.webkitMaskSize = velo.style.maskSize = "100% 100%";
		velo.style.webkitMaskRepeat = velo.style.maskRepeat = "no-repeat";
	}

	/** Lienzo base: sombra de las nubes sobre el terreno y, encima, la textura recortada por la máscara. */
	function componer() {
		var x = ctx(base), s = ctx(lienzos.sombra), t = ctx(lienzos.tmp), m = lienzos.mascara, r = imagenes[estado.imagen];
		s.globalCompositeOperation = "source-over";
		s.clearRect(0, 0, ANCHO, ALTO);
		s.drawImage(m, 5, 6);
		s.drawImage(m, 10, 9);
		s.globalCompositeOperation = "source-in";
		s.fillStyle = "rgb(58,34,84)";
		s.fillRect(0, 0, ANCHO, ALTO);
		s.globalCompositeOperation = "source-over";

		t.globalCompositeOperation = "source-over";
		t.clearRect(0, 0, ANCHO, ALTO);
		if (r && r.lista) t.drawImage(r.img, 0, 0, ANCHO, ALTO);
		else { hacerTextura(estado.tono); t.drawImage(lienzos.textura, 0, 0); }
		t.globalCompositeOperation = "destination-in";
		t.drawImage(m, 0, 0);
		t.globalCompositeOperation = "source-over";

		x.clearRect(0, 0, ANCHO, ALTO);
		x.globalAlpha = 0.34;
		x.drawImage(lienzos.sombra, 0, 0);
		x.globalAlpha = 1;
		x.drawImage(lienzos.tmp, 0, 0);
	}

	/** Redibuja solo lo que haya cambiado. */
	function pintar() {
		var km = estado.clave + "|" + estado.ancho + "x" + estado.alto + "|" + claveClaros(estado.claros);
		var kb = km + "|" + estado.imagen + "|" + estado.tono;
		if (km !== claveMascara) {
			claveMascara = km;
			claveBase = null;
			hacerMascara();
			ponerMascaraVelo();
		}
		if (kb !== claveBase) {
			claveBase = kb;
			componer();
		}
	}

	function deslizar() {
		var i, t, dur;
		for (i = 0; i < tiras.length; i++) {
			t = tiras[i];
			dur = i ? 140 : 90;
			if (estado.quieto) t.style.animation = "none";
			else {
				t.style.animation = "avNube " + dur + "s linear infinite";
				t.style.animationDelay = "-" + ((ahora() / 1000) % dur).toFixed(2) + "s";   // sigue donde iba
			}
		}
	}

	// ---------------------------------------------------------------- API
	/** Pone o actualiza la capa. @return {boolean} false si aquí no se puede dibujar (el mapa pone entonces un velo sencillo de CSS) */
	N.poner = function(mapa, antes, o) {
		var claros, k, nuevoQuieto, mover;
		if (!o || !mapa || !mapa.insertBefore || !mapa.appendChild || !crear()) return false;
		claros = copiaClaros(o.claros);
		if (rev) {
			// el mapa se rehace a media apertura: si los datos son los de antes o los de después, el revelado sigue
			k = claveClaros(claros);
			if ((o.clave || "") !== estado.clave || (k !== claveClaros(estado.claros) && k !== claveClaros(rev.todos)) || o.quieto) N.saltar();
			else claros = estado.claros;
		}
		nuevoQuieto = !estado || estado.quieto !== !!o.quieto;
		estado = {clave: o.clave || "", ancho: o.ancho || 1536, alto: o.alto || 1024, imagen: o.imagen || "", tono: o.tono || "255,255,255", quieto: !!o.quieto, claros: claros};
		puesta = true;

		pedirImagen(estado.imagen);
		hacerJirones();
		if (urlJirones && !tiras[0].style.backgroundImage) tiras[0].style.backgroundImage = tiras[1].style.backgroundImage = "url(\"" + urlJirones + "\")";
		if (!rev) {
			pintar();
			velo.style.transition = "none";
			velo.style.opacity = "1";
		}
		mover = capa.parentNode !== mapa || (antes && antes.parentNode === mapa && capa.nextSibling !== antes);
		if (mover) {
			if (antes && antes.parentNode === mapa) mapa.insertBefore(capa, antes);
			else mapa.appendChild(capa);
		}
		if (mover || nuevoQuieto) deslizar();
		return true;
	};

	N.revelar = function(nuevos, alTerminar) {
		var lista = copiaClaros(nuevos), x;
		N.saltar();
		function ya() { if (alTerminar) alTerminar(); }
		if (!puesta || !estado || !lista.length) { ya(); return; }
		if (estado.quieto || typeof requestAnimationFrame !== "function" || (typeof document !== "undefined" && document.hidden)) {
			estado.claros = estado.claros.concat(lista);
			pintar();
			ya();
			return;
		}
		x = ctx(lienzos.viejo);
		x.clearRect(0, 0, ANCHO, ALTO);
		x.drawImage(lienzos.mascara, 0, 0);
		velo.style.transition = "opacity .25s";
		velo.style.opacity = "0";
		rev = {nuevos: lista, todos: estado.claros.concat(lista), al: alTerminar, t0: ahora(), id: 0, reloj: 0, bocanadas: bocanadas(lista)};
		// por si el navegador deja de dar cuadros: el juego no puede quedarse esperando
		if (typeof setTimeout === "function") rev.reloj = setTimeout(N.saltar, N.DURACION + 600);
		rev.id = requestAnimationFrame(cuadro);
	};

	/** Nubecillas que salen de cada claro: unas 12 por claro, 40 como mucho. */
	function bocanadas(lista) {
		var total = Math.min(40, lista.length * 12), sx = ANCHO / estado.ancho, sy = ALTO / estado.alto, s = [], i, c, R = [], n, a;
		for (i = 0; i < lista.length; i++) R.push(azar(semillaDe(lista[i].x, lista[i].y) + 99));
		for (i = 0; i < total; i++) {
			n = i % lista.length;
			c = lista[n];
			a = R[n]() * 2 * Math.PI;
			s.push({
				x: c.x * sx, y: c.y * sy, cos: Math.cos(a), sin: Math.sin(a),
				de: c.r * sx * (0.2 + R[n]() * 0.5),
				va: c.r * sx * (0.45 + R[n]() * 0.45),
				tam: c.r * sx * (0.3 + R[n]() * 0.34)
			});
		}
		return s;
	}

	function cuadro() {
		if (!rev) return;
		var p = Math.min(1, (ahora() - rev.t0) / N.DURACION), k = 1 - Math.pow(1 - p, 3), x = ctx(lienzos.mascara), b, i, q, d;
		if (p >= 1) { N.saltar(); return; }
		x.globalCompositeOperation = "source-over";
		x.clearRect(0, 0, ANCHO, ALTO);
		x.drawImage(lienzos.viejo, 0, 0);
		x.globalCompositeOperation = "destination-out";
		for (i = 0; i < rev.nuevos.length; i++) recortar(x, rev.nuevos[i], k);
		x.globalCompositeOperation = "source-over";
		x.drawImage(lienzos.borde, 0, 0);
		claveMascara = claveBase = null;   // la máscara está a medias
		componer();
		b = ctx(base);
		b.globalAlpha = Math.min(1, p * 7) * Math.pow(1 - p, 1.2);
		for (i = 0; i < rev.bocanadas.length; i++) {
			q = rev.bocanadas[i];
			d = q.de + q.va * k;
			estampa(b, lienzos.bola, q.x + q.cos * d, q.y + q.sin * d, q.tam * (1 + 0.5 * k), q.tam * (0.8 + 0.3 * k));
		}
		b.globalAlpha = 1;
		rev.id = requestAnimationFrame(cuadro);
	}

	N.saltar = function() {
		if (!rev) return false;
		var r = rev;
		rev = null;
		if (r.id && typeof cancelAnimationFrame === "function") cancelAnimationFrame(r.id);
		if (r.reloj && typeof clearTimeout === "function") clearTimeout(r.reloj);
		estado.claros = r.todos;
		claveMascara = null;
		pintar();
		velo.style.transition = "opacity .35s";
		velo.style.opacity = "1";
		if (r.al) r.al();
		return true;
	};

	N.revelando = function() { return !!rev; };

	N.quitar = function() {
		puesta = false;
		if (capa && capa.parentNode && capa.parentNode.removeChild) capa.parentNode.removeChild(capa);
		N.saltar();
	};

	return N;
})();
