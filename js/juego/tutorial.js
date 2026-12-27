"use strict";

/**
 * APRENDE TRIKA (fase 2, 17-dic-2026): controlador y pantalla de las 23 lecciones. La lógica pura (escenas, pasos, condiciones, seguimiento) está en
 * js/juego/tutorial_logica.js (Game.TutorialLogica; este objeto hereda sus funciones); los datos, en js/datos/tutorial.js (Game.LECCIONES,
 * Game.TEXTOS_APRENDER, Game.BLOQUES_APRENDER); la figura de la guía, en js/interfaz/trika.js.
 *
 * main.js llama a: preparar / aplicarReglas / escenaActual / empezar (al montar la partida), alEventos (tras cada acción del motor), tick (cada
 * fotograma), puedeActuar / congelado / demo / subastaLista / ofertaRival (reglas de la lección), tocar y abrir (entrada) y resaltado (dibujo).
 * Progreso del alumno: localStorage «trika.aprende» = {hechas: [n...], saltadas: [n...]} (la clave antigua «trika.tutorial» se ignora).
 */
Game.Tutorial = (function() {
	var TL = Game.TutorialLogica, T = {};

	T.CLAVE = "trika.aprende";
	/** Lección en curso (1-N) o 0. */
	T.actual = 0;
	/** Seguimiento de la lección en curso (TutorialLogica.crearSeguimiento; la lección «real» usa uno propio con `real: true`). */
	T.seg = null;
	/** "paso" (globo normal) | "fallo" (tras el fallo y su animación) | "logro" (lección superada). */
	T.vista = "paso";
	/** Aviso de un clic equivocado en un paso de tocar: {texto, pista}. */
	T.mensaje = null;
	/** Línea suelta sobre el primer globo (al repetir una lección o al saltar la anterior). */
	T.aviso = "";
	T.ultimo = "";
	T.espera = 0;
	T.bloqueNuevo = false;

	var RESPALDO = {siguiente: "Siguiente", reintentar: "Reintentar", saltar: "Saltar lección", salir: "Salir",
		fallo1: "¡Casi! Prueba otra vez.", fallo2: "¡Uy, qué cerca! Mira, te doy una pista.", repetir: "¿Otra vuelta? Así se hacen las leyendas.",
		alSaltar: "Sin problema. Te la guardo por si quieres volver.", bloqueCompleto: "¡Bloque completo! Cada vez me cuesta más enseñarte algo nuevo.",
		examenPerdido: "Nadie nace leyenda. ¿La revancha?"};

	/** Texto común (Game.TEXTOS_APRENDER) con valor de respaldo. */
	T.txt = function(k) { return (Game.TEXTOS_APRENDER && Game.TEXTOS_APRENDER[k]) || RESPALDO[k] || ""; };
	T.bloqueTitulo = function(b) {
		var x = Game.BLOQUES_APRENDER && Game.BLOQUES_APRENDER[b - 1];
		return (x && x.titulo) || ("Bloque " + b);
	};
	T.esc = function(s) { return String(s === undefined || s === null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
	T.total = function() { return (Game.LECCIONES || []).length; };
	T.leccion = function(n) { return TL.leccion(n); };
	/** ¿Es un acertijo del tablón de la Aventura? No cuenta como lección y vuelve al tablón al salir. */
	T.esAcertijo = function(n) { return !!Game.Tablon && (n || T.actual) >= Game.Tablon.BASE; };
	function el(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; }
	function sonar(k) { if (Game.Sound && Game.Sound.play) Game.Sound.play(k); }

	// ---------------------------------------------------------------- progreso

	function limpiar(a) {
		var out = [], i, n;
		if (!Array.isArray(a)) return out;
		for (i = 0; i < a.length; i++) {
			n = a[i];
			if (typeof n === "number" && n === Math.floor(n) && n >= 1 && n <= 99 && out.indexOf(n) < 0) out.push(n);
		}
		return out.sort(function(x, y) { return x - y; });
	}

	/** {hechas, saltadas} validado (una lección hecha no cuenta como saltada). */
	T.progreso = function() {
		var v = {hechas: [], saltadas: []};
		try {
			var r = JSON.parse(window.localStorage.getItem(T.CLAVE) || "null");
			if (r && typeof r === "object") { v.hechas = limpiar(r.hechas); v.saltadas = limpiar(r.saltadas); }
		} catch (e) { /* sin almacenamiento o contenido dañado: sin progreso */ }
		v.saltadas = v.saltadas.filter(function(n) { return v.hechas.indexOf(n) < 0; });
		return v;
	};
	T.guardarProgreso = function(v) {
		try { window.localStorage.setItem(T.CLAVE, JSON.stringify({hechas: limpiar(v.hechas), saltadas: limpiar(v.saltadas)})); } catch (e) { /* solo esta sesión */ }
	};
	T.marcarHecha = function(n) {
		var v = T.progreso();
		if (v.hechas.indexOf(n) < 0) v.hechas.push(n);
		v.saltadas = v.saltadas.filter(function(x) { return x !== n; });
		T.guardarProgreso(v);
	};
	T.marcarSaltada = function(n) {
		var v = T.progreso();
		if (v.hechas.indexOf(n) < 0 && v.saltadas.indexOf(n) < 0) v.saltadas.push(n);
		T.guardarProgreso(v);
	};
	/** "hecha" | "saltada" | "". */
	T.estado = function(n) {
		var v = T.progreso();
		return v.hechas.indexOf(n) >= 0 ? "hecha" : (v.saltadas.indexOf(n) >= 0 ? "saltada" : "");
	};
	/** Número de la primera lección sin hacer ni saltar (si no hay, la primera sin hacer; si están todas, la 1). */
	T.primeraSinHacer = function() {
		var v = T.progreso(), N = T.total(), n;
		for (n = 1; n <= N; n++) if (v.hechas.indexOf(n) < 0 && v.saltadas.indexOf(n) < 0) return n;
		for (n = 1; n <= N; n++) if (v.hechas.indexOf(n) < 0) return n;
		return 1;
	};
	/** ¿Todas las lecciones del bloque están hechas? */
	T.bloqueCompleto = function(b) {
		var v = T.progreso(), N = T.total(), n, hay = false, lec;
		for (n = 1; n <= N; n++) {
			lec = T.leccion(n);
			if (lec.bloque !== b) continue;
			hay = true;
			if (v.hechas.indexOf(n) < 0) return false;
		}
		return hay;
	};

	// ---------------------------------------------------------------- panel «Aprender» del título

	/** HTML de la lista de lecciones agrupadas por bloque (botones data-leccion; los títulos de bloque no son botones). */
	T.listaHtml = function() {
		var N = T.total(), v = T.progreso(), h = [], b = null, n, lec, est;
		if (!N) return "<p class=\"ap-vacio\">Las lecciones están en preparación.</p>";
		for (n = 1; n <= N; n++) {
			lec = T.leccion(n);
			if (lec.bloque !== b) { b = lec.bloque; h.push("<div class=\"ap-bloque\">" + T.esc(T.bloqueTitulo(b)) + "</div>"); }
			est = v.hechas.indexOf(n) >= 0 ? "hecha" : (v.saltadas.indexOf(n) >= 0 ? "saltada" : "");
			h.push("<button data-leccion=\"" + n + "\"" + (est ? " class=\"" + est + "\"" : "") + "><span>" + n + ". " + T.esc(lec.titulo) + "</span><em>" +
				(est === "hecha" ? "✓" : (est === "saltada" ? "saltada" : "")) + "</em></button>");
		}
		return h.join("");
	};

	/** Reconstruye la lista y el progreso «n de N» del panel. @return {number} índice del botón a seleccionar (la primera lección sin hacer) */
	T.actualizarMarcas = function() {
		var lista = el("aprender-lista"), prog = el("aprender-progreso"), N = T.total();
		if (lista) lista.innerHTML = T.listaHtml();
		if (prog) prog.textContent = T.progreso().hechas.filter(function(n) { return n <= N; }).length + " de " + N + " lecciones";
		return T.primeraSinHacer() - 1;
	};

	// ---------------------------------------------------------------- empezar y salir

	/** Empieza la lección n desde el título o desde el globo (crea la partida con Game.elegirModo; main.js llama a preparar y empezar). */
	T.iniciar = function(n, aviso) {
		if (!T.leccion(n)) return false;
		T.aviso = aviso || (T.estado(n) === "hecha" ? T.txt("repetir") : "");
		T.actual = n;
		T.seg = null;
		T.vista = "paso"; T.mensaje = null; T.espera = 0; T.ultimo = ""; T.bloqueNuevo = false;
		return Game.elegirModo("tutorial");
	};

	/** Sale del modo Aprender (vuelta al título u otro modo). */
	T.cerrar = function() {
		T.actual = 0; T.seg = null; T.vista = "paso"; T.mensaje = null; T.aviso = ""; T.espera = 0;
		var g = el("tutorial-guia");
		if (g) { g.hidden = true; g.innerHTML = ""; }
		T.brillos();
	};

	/** «Salir»: al panel Aprender del título. */
	T.salir = function() {
		if (T.esAcertijo()) {
			T.cerrar();
			Game.Titulo.mostrar(); Game.Titulo.irA("jugar", "aventura");
			Game.MapaUI.abrir(); Game.MapaUI.abrirHoja("tablon");
			return true;
		}
		if (Game.Titulo) { Game.Titulo.mostrar(); Game.Titulo.irA("aprender"); } else T.cerrar();
		return true;
	};

	function segReal(lec, n) {
		var intro = [];
		((lec.escenas && lec.escenas[0] && lec.escenas[0].pasos) || []).forEach(function(p) { if (p && p.texto && !p.espera && !p.demo) intro.push(p); });
		return {lec: lec, n: n, e: 0, escena: null, paso: 0, pasoT: null, guion: 0, memo: null, jugo: -1, fallos: 0, fallo: false, lista: false, superada: false,
			real: true, intro: intro};
	}

	/** main.js, al crear la partida: la lección en curso (con su seguimiento listo; se conserva entre escenas) o undefined. */
	T.preparar = function() {
		var lec = T.leccion(T.actual);
		if (!lec) return undefined;
		if (!T.seg || T.seg.n !== T.actual) T.seg = lec.real ? segReal(lec, T.actual) : TL.crearSeguimiento(lec, T.actual);
		return lec;
	};
	T.esReal = function() { return !!(T.seg && T.seg.real && Game.modo === "tutorial"); };
	T.escenaActual = function() { return T.seg ? T.seg.escena : null; };
	/** Reglas de la lección y la escena puestas en Game (antes de crear la partida). */
	T.aplicarReglas = function(lec, esc, destino) {
		if (lec) return TL.aplicarReglas(lec, esc, destino);
		TL.aplicarReglas(T.seg.lec, T.seg.escena);
	};
	/** main.js, con la partida ya montada: se dibuja el globo. */
	T.empezar = function() { T.dibujar(); };

	// ---------------------------------------------------------------- reglas del paso actual (envuelven las puras para la lección real)

	T.clase = function(seg) {
		seg = seg || T.seg;
		if (seg && seg.real) return seg.paso < seg.intro.length ? "info" : "jugar";
		return TL.clase(seg);
	};
	T.pasoActual = function(seg) {
		seg = seg || T.seg;
		if (seg && seg.real) return seg.intro[seg.paso] || null;
		return TL.pasoActual(seg);
	};
	T.puedeActuar = function(seg) {
		seg = seg || T.seg;
		if (seg && seg.real) return !seg.fallo && !seg.superada && T.clase(seg) === "jugar";
		return TL.puedeActuar(seg);
	};
	T.congelado = function(seg) {
		seg = seg || T.seg;
		if (seg && seg.real) return seg.fallo || seg.superada || T.clase(seg) !== "jugar";
		return TL.congelado(seg);
	};
	/** Paso «demo» en curso: {jugar: id, casilla} (la guía hace la jugada del alumno) o null. */
	T.demo = function() {
		var seg = T.seg, p = seg && !seg.real && !seg.fallo && T.vista === "paso" && TL.clase(seg) === "demo" ? TL.pasoActual(seg) : null;
		return p ? p.demo : null;
	};
	/** Jugada del guion del rival en la lección en curso (o null: juega la IA). Con un seguimiento como segundo argumento es la función pura. */
	T.jugadaRival = function(state, seg) { return TL.jugadaRival(state, seg || T.seg); };
	/** La subasta no se abre mientras haya un globo informativo por leer. */
	T.subastaLista = function() { return !T.seg || T.clase(T.seg) !== "info"; };
	/** Cartas que ofrece el rival en la subasta de la escena (o null: la IA decide). */
	T.ofertaRival = function() {
		var e = T.seg && T.seg.escena;
		return (e && typeof e.ofertaRival === "number") ? e.ofertaRival : null;
	};

	// ---------------------------------------------------------------- avance

	/** «Siguiente» (globo informativo). Con un seguimiento como argumento es la función pura. */
	T.siguiente = function(seg) {
		if (seg && seg.lec) return TL.siguiente(seg);
		seg = T.seg;
		if (!seg || T.vista !== "paso" || seg.fallo) return false;
		if (seg.real) {
			if (seg.paso >= seg.intro.length) return false;
			seg.paso++;
		} else if (!TL.siguiente(seg)) return false;
		T.aviso = ""; T.mensaje = null;
		sonar("LESSON_STEP");
		T.dibujar();
		return true;
	};

	/** El alumno toca una casilla (0-15): "" | "bien" | "mal". Con un seguimiento como primer argumento es la función pura. */
	T.tocar = function(a, b) {
		if (a && a.lec) return TL.tocar(a, b);
		var seg = T.seg;
		if (!seg || seg.real || T.vista !== "paso") return "";
		var paso = seg.paso, r = TL.tocar(seg, a);
		if (r === "mal") {
			T.mensaje = {texto: seg.fallos >= 2 ? T.txt("fallo2") : T.txt("fallo1"), pista: TL.pista(seg)};
			sonar("INVALID");
			T.dibujar();
		} else if (r === "bien") {
			T.mensaje = null; T.aviso = "";
			sonar(seg.paso !== paso ? "LESSON_STEP" : "SELECT");
			T.dibujar();
		}
		return r;
	};

	/** El alumno abre algo (por ahora, «historial»). Con un seguimiento como primer argumento es la función pura. */
	T.abrir = function(a, b) {
		if (a && a.lec) return TL.abrir(a, b);
		var seg = T.seg;
		if (!seg || seg.real || T.vista !== "paso" || !TL.abrir(seg, a)) return false;
		T.mensaje = null; T.aviso = "";
		sonar("LESSON_STEP");
		T.dibujar();
		return true;
	};

	/** main.js, tras cada acción del motor. */
	T.alEventos = function(eventos, state) {
		var seg = T.seg, i, e, antes;
		if (!seg || Game.modo !== "tutorial" || seg.superada || seg.fallo) return;
		if (seg.real) {
			for (i = 0; i < eventos.length; i++) {
				e = eventos[i];
				if (e.type !== "gameOver") continue;
				if (e.winner > 0) seg.superada = true; else { seg.fallo = true; seg.fallos++; }
			}
			return;
		}
		antes = seg.paso;
		if (TL.observar(seg, eventos, state)) {
			T.mensaje = null; T.aviso = "";
			if (!seg.fallo && (seg.paso !== antes || seg.lista)) sonar("LESSON_STEP");
			T.dibujar();
		}
	};

	/**
	 * Cada fotograma (main.js). `ocupado` = hay una animación en marcha. Tras un fallo muestra el globo de duda (cuando acaba la animación); al
	 * terminar una escena pasa sola a la siguiente (~700 ms después) y al terminar la lección muestra la insignia.
	 */
	T.tick = function(delta, ocupado) {
		var seg = T.seg;
		if (!seg || Game.modo !== "tutorial" || T.vista === "logro") return;
		if (seg.fallo) {
			if (!ocupado && T.vista !== "fallo") { T.vista = "fallo"; T.espera = 0; T.dibujar(); }
			return;
		}
		if (!(seg.lista || (seg.real && seg.superada))) { T.espera = 0; return; }
		if (ocupado) { T.espera = 0; return; }
		T.espera += delta;
		if (T.espera < 700) return;
		T.espera = 0;
		if (seg.superada) T.completar(); else T.siguienteEscena();
	};

	/** Pasa a la escena siguiente de la lección (la partida se monta de nuevo sin repetir el reparto). */
	T.siguienteEscena = function() {
		var seg = T.seg;
		if (!seg || seg.real || seg.e >= seg.lec.escenas.length - 1) return false;
		TL.empezarEscena(seg, seg.e + 1);
		T.vista = "paso"; T.mensaje = null; T.aviso = ""; T.espera = 0;
		if (Game.instance && Game.instance.cambiarEscena) Game.instance.cambiarEscena(); else T.dibujar();
		return true;
	};

	/** Lección superada: guarda el progreso, suena la recompensa y muestra la insignia. */
	T.completar = function() {
		var seg = T.seg, b = seg.lec.bloque, antes, v;
		if (T.esAcertijo()) {
			v = Game.Aventura.leer();
			T.dado = Game.Tablon.resolver(seg.lec.id, v);
			Game.Aventura.guardar(v);
			T.bloqueNuevo = false; T.vista = "logro"; T.mensaje = null; T.aviso = "";
			sonar(T.dado.pieza ? "LEGENDARY_REVEAL" : "RARE_REVEAL");
			T.dibujar();
			return;
		}
		antes = T.bloqueCompleto(b);
		T.marcarHecha(seg.n);
		if (Game.Progreso && T.progreso().hechas.filter(function(x) { return x <= T.total(); }).length >= T.total())
			Game.Progreso.conseguir("tutorial");   // logro «Terminaste el tutorial»
		T.bloqueNuevo = !antes && T.bloqueCompleto(b);
		T.vista = "logro"; T.mensaje = null; T.aviso = "";
		sonar(T.bloqueNuevo ? "LEGENDARY_REVEAL" : "RARE_REVEAL");
		T.dibujar();
	};

	/** «Reintentar»: monta de nuevo la escena (sin los globos informativos del principio); en la lección real, una partida nueva. */
	T.reintentar = function() {
		var seg = T.seg;
		if (!seg || Game.modo !== "tutorial" || T.vista === "logro") return false;
		T.vista = "paso"; T.mensaje = null; T.aviso = ""; T.espera = 0;
		seg.superada = false;
		if (seg.real) {
			seg.fallo = false; seg.paso = seg.intro.length;
			if (Game.instance && Game.instance.nuevaPartida) Game.instance.nuevaPartida(); else T.dibujar();
			return true;
		}
		TL.empezarEscena(seg, seg.e, true);
		if (Game.instance && Game.instance.cambiarEscena) Game.instance.cambiarEscena(); else T.dibujar();
		return true;
	};

	/** «Saltar lección»: la deja marcada como saltada y pasa a la siguiente (la última sale al panel). */
	T.saltar = function() {
		var n = T.actual;
		if (!n || Game.modo !== "tutorial") return false;
		if (T.esAcertijo()) return T.salir();
		T.marcarSaltada(n);
		return n < T.total() ? T.iniciar(n + 1, T.txt("alSaltar")) : T.salir();
	};

	/** Botón «Siguiente» del panel de logro. */
	T.siguienteLeccion = function() {
		var n = T.actual;
		return (n && n < T.total()) ? T.iniciar(n + 1) : T.salir();
	};

	// ---------------------------------------------------------------- resaltado (main.js lo dibuja)

	/** Lo que se resalta ahora: {casillas: [0-15], cartas: [ids de la mano], zonas: [nombres], atenuar, flecha} o null. */
	T.resaltado = function() {
		var seg = T.seg;
		if (!seg || seg.real || seg.fallo || seg.lista || seg.superada || T.vista !== "paso") return null;
		var p = TL.pasoActual(seg), r = p && p.resaltar;
		if (!r) return null;
		var clase = TL.clase(seg), cas = r.casillas || (r.casilla !== undefined ? [r.casilla] : []), car = r.cartas || (r.carta !== undefined ? [r.carta] : []);
		if (clase === "demo" && p.demo) {
			if (!car.length) car = [p.demo.jugar];
			if (!cas.length) cas = [p.demo.casilla];
		}
		return {casillas: cas.map(function(c) { return c - 1; }), cartas: car.slice(), zonas: r.zonas || (r.zona ? [r.zona] : []),
			atenuar: clase === "info" || clase === "demo", flecha: (clase === "jugar" || clase === "demo") && cas.length > 0 && car.length > 0};
	};

	/** El botón del historial de habilidades brilla cuando el paso lo resalta. */
	T.brillos = function() {
		var b = el("ability-log-btn"), h = T.resaltado(), on = !!(h && h.zonas.indexOf("historial") >= 0);
		if (b && b.classList) b.classList[on ? "add" : "remove"]("tg-brillo");
	};

	// ---------------------------------------------------------------- globo de la guía (#tutorial-guia)

	function boton(que, texto, clase) { return "<button type=\"button\" data-tg=\"" + que + "\"" + (clase ? " class=\"" + clase + "\"" : "") + ">" + T.esc(texto) + "</button>"; }

	/** HTML del globo (función de seguimiento, vista y textos). */
	T.panelHtml = function() {
		var seg = T.seg, lec = seg.lec, e = T.esc, h = [], n = T.actual, N = T.total(), gesto = "habla", texto, pista = "", b = [];
		if (T.vista === "logro") return T.logroHtml();
		var p = T.pasoActual(seg), compacto = !!(seg.real && !p);
		if (T.vista === "fallo") {
			gesto = "duda";
			if (seg.real) texto = T.txt("examenPerdido");
			else { texto = seg.fallos >= 2 ? T.txt("fallo2") : T.txt("fallo1"); pista = TL.pista(seg); }
		} else if (T.mensaje) {
			gesto = "duda"; texto = T.mensaje.texto; pista = T.mensaje.pista || "";
		} else {
			texto = p ? p.texto : (compacto ? "" : T.ultimo);
			gesto = (p && p.gesto === "celebra") ? "celebra" : ((p && p.gesto === "duda") ? "duda" : "habla");
			if (p) T.ultimo = p.texto;
		}
		var np = seg.real ? seg.intro.length : (seg.escena ? seg.escena.pasos.length : 0), prog = "", i, escenas = (lec.escenas || []).length;
		if (escenas > 1) prog += "<span class=\"tg-esc\">Escena " + (seg.e + 1) + " de " + escenas + "</span>";
		if (np > 1) {
			prog += "<span class=\"tg-puntos\" role=\"img\" aria-label=\"Paso " + Math.min(seg.paso + 1, np) + " de " + np + "\">";
			for (i = 0; i < np; i++) prog += "<i class=\"" + (i < seg.paso || seg.lista ? "hecho" : (i === seg.paso ? "actual" : "")) + "\"></i>";
			prog += "</span>";
		}
		h.push("<div class=\"tg-fig\" aria-hidden=\"true\">" + Game.Trika.svg(gesto) + "</div><div class=\"tg-cuerpo\">");
		h.push("<div class=\"tg-cab\"><span class=\"tg-tit\">" + (n && !T.esAcertijo() ? n + ". " : "") + e(lec.titulo) + "</span>" + prog + "</div>");
		if (T.aviso) h.push("<p class=\"tg-aviso\">" + e(T.aviso) + "</p>");
		if (texto) h.push("<p class=\"tg-globo" + (gesto === "duda" ? " duda" : "") + "\">" + e(texto) + "</p>");
		if (p && p.leer && T.vista === "paso") {   // el globo tapa el recuadro de habilidad: se lee aquí mismo
			var leida = Engine.resolveDeck([p.leer], Game.CARTAS)[0];
			if (leida) h.push("<p class=\"tg-leer\">" + e(Game.abilityText(leida)) + "</p>");
		}
		if (pista) h.push("<p class=\"tg-pista\"><b>Pista:</b> " + e(pista) + "</p>");
		if (lec.meta) h.push("<p class=\"tg-meta\"><b>Meta:</b> " + e(lec.meta) + "</p>");
		if (T.vista === "paso" && T.clase(seg) === "info" && !seg.fallo) b.push(boton("siguiente", T.txt("siguiente"), "oro"));
		b.push(boton("reintentar", T.txt("reintentar"), T.vista === "fallo" ? "oro" : ""));
		if (!T.esAcertijo()) b.push(boton("saltar", T.txt("saltar"), ""));
		b.push(boton("salir", T.esAcertijo() ? "Volver al tablón" : T.txt("salir"), ""));
		h.push("<div class=\"tg-botones\">" + b.join("") + "</div></div>");
		return h.join("");
	};

	/** HTML del panel de lección superada: insignia, felicitación y botones. */
	T.logroHtml = function() {
		var seg = T.seg, lec = seg.lec, e = T.esc, n = T.actual, h = [], i, chispas = "";
		for (i = 0; i < 8; i++) chispas += "<i style=\"--a:" + (i * 45) + "deg;--d:" + (i % 3) * 0.12 + "s\"></i>";
		h.push("<div class=\"tg-fig\" aria-hidden=\"true\">" + Game.Trika.svg("celebra") + "</div><div class=\"tg-cuerpo\">");
		h.push("<div class=\"tg-cab\"><span class=\"tg-tit\">" + (T.esAcertijo() ? "" : n + ". ") + e(lec.titulo) + "</span></div>");
		h.push("<div class=\"tg-sello-caja\">" + Game.Trika.sello(lec.bloque) + "<span class=\"tg-chispas\" aria-hidden=\"true\">" + chispas + "</span></div>");
		if (lec.insignia) h.push("<p class=\"tg-insignia\">" + e(lec.insignia) + "</p>");
		if (lec.logro) h.push("<p class=\"tg-globo\">" + e(lec.logro) + "</p>");
		if (T.esAcertijo() && T.dado && T.dado.total) h.push("<p class=\"tg-bloque\">+" + T.dado.total + " Cr" + (T.dado.pieza ? " · Pieza nueva en tu Códice: " + e(T.dado.pieza.nombre) : "") + "</p>");
		if (T.bloqueNuevo) h.push("<p class=\"tg-bloque\">" + e(T.txt("bloqueCompleto")) + "</p>");
		h.push("<div class=\"tg-botones\">" + (n < T.total() ? boton("sigleccion", T.txt("siguiente"), "oro") : "") + boton("salir", T.esAcertijo() ? "Volver al tablón" : T.txt("salir"), T.esAcertijo() ? "oro" : "") + "</div></div>");
		return h.join("");
	};

	/** Pinta el globo (se llama al cambiar algo; no cada fotograma). */
	T.dibujar = function() {
		var g = el("tutorial-guia");
		if (!g || !T.seg) return;
		var seg = T.seg, clases = ["tg-" + T.vista];
		if (seg.real && T.vista === "paso" && !T.pasoActual(seg)) clases.push("tg-compacto");
		if (Game.settings && Game.settings.REDUCED_FX) clases.push("tg-quieto");
		g.className = clases.join(" ");
		g.innerHTML = T.panelHtml();
		g.hidden = false;
		T.brillos();
		Game.needsRender = true;
	};

	/** Clic en un botón del globo (data-tg). */
	T.accion = function(que) {
		if (que === "siguiente") return T.siguiente();
		if (que === "reintentar") return T.reintentar();
		if (que === "saltar") return T.saltar();
		if (que === "salir") return T.salir();
		if (que === "sigleccion") return T.siguienteLeccion();
		return false;
	};

	T.setup = function() {
		var g = el("tutorial-guia");
		if (!g || !g.addEventListener) return;
		g.addEventListener("click", function(e) {
			var n = e.target;
			while (n && n !== g) { if (n.tagName === "BUTTON") { Game.Tutorial.accion(n.getAttribute("data-tg")); return; } n = n.parentNode; }
		}, false);
		g.addEventListener("mousedown", function(e) { e.stopPropagation(); }, false);   // el globo no pasa clics ni arrastres al tablero (main.js escucha en window)
	};

	// hereda las funciones puras que no se han redefinido aquí (crearSeguimiento, empezarEscena, observar, mazoDe, montar...)
	for (var k in TL)
		if (T[k] === undefined) T[k] = TL[k];

	return T;
})();
