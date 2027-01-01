"use strict";

/**
 * Pantalla de título (fase C; reorganizada el 25-dic-2026): superposición HTML (#titulo en index.html) con Jugar / Invocador / Opciones / Instalar.
 * Paneles: "principal"; "jugar" (Aprender, Aventura → mapa de js/interfaz/mapa.js, Versus) → "aprender" (las lecciones, generadas por Game.Tutorial.actualizarMarcas) y "versus"
 * (Contra la CPU → "cpu", En red → "red", Dos jugadores); "invocador" (Mazos, Álbum, Mis estadísticas) y "opciones"
 * (Sonido → "sonido" y Efectos y ayudas → "ayudas", con las mismas opciones que el menú de la partida; Conectar teléfono, Pruebas → "pruebas", Modo básico, Créditos y, al final, Borrar progreso). De qué panel cuelga cada uno: Game.Titulo.PADRE.
 * Teclado: flechas arriba/abajo, Enter, Esc (vuelve al panel anterior). La partida se crea al elegir modo (Game.elegirModo).
 */
Game.Titulo = {
	panel: "principal",
	indice: 0,
	/** Panel al que vuelven «Volver» y Esc. */
	PADRE: {jugar: "principal", invocador: "principal", opciones: "principal", aprender: "jugar", versus: "jugar", cpu: "versus", red: "versus", pruebas: "opciones", revision: "pruebas", sonido: "opciones", ayudas: "opciones"},

	el: function(id) { return (typeof document !== "undefined") ? document.getElementById(id) : null; },

	visible: function() {
		var t = Game.Titulo.el("titulo");
		return !!t && !t.hidden;
	},

	/** Botones activos del panel actual, en orden. */
	botones: function() {
		var p = Game.Titulo.el("titulo-" + Game.Titulo.panel);
		if (!p || !p.querySelectorAll) return [];
		return Array.prototype.slice.call(p.querySelectorAll("button:not([disabled])")).filter(function(b) { return !b.hidden; });
	},

	marcar: function() {
		var b = Game.Titulo.botones(), i;
		if (Game.Titulo.indice >= b.length) Game.Titulo.indice = 0;
		for (i = 0; i < b.length; i++)
			b[i].className = b[i].className.replace(/\s*\bsel\b/g, "") + (i === Game.Titulo.indice ? " sel" : "");
		if ((Game.Titulo.panel === "aprender" || Game.Titulo.panel === "cpu") && b[Game.Titulo.indice] && b[Game.Titulo.indice].scrollIntoView)   // las listas de lecciones y de niveles se desplazan solas
			b[Game.Titulo.indice].scrollIntoView({block: "nearest"});
	},

	/** Muestra un panel y selecciona su primer botón (o el que tenga data-modo = pref). */
	irA: function(nombre, pref) {
		var T = Game.Titulo, paneles = ["principal", "invocador", "opciones", "jugar", "versus", "cpu", "aprender", "red", "pruebas", "revision", "sonido", "ayudas"], i;
		if (nombre !== "pruebas" && nombre !== "revision" && Game.Clave) Game.Clave.abierta = false;   // al salir del menú de Pruebas hay que volver a poner la contraseña
		T.panel = nombre;
		for (i = 0; i < paneles.length; i++) {
			var p = T.el("titulo-" + paneles[i]);
			if (p) p.hidden = (paneles[i] !== nombre);
		}
		T.indice = 0;
		T.rellenarAjustes();
		if (nombre === "cpu") T.rellenarNiveles();   // récord y candados al día
		if (nombre === "pruebas") T.rellenarPruebas();
		if (nombre === "opciones") T.textoBorrar("Borrar progreso");
		if (nombre === "revision") T.textoReiniciar("Reiniciar modo historia");
		if (nombre === "aprender" && Game.Tutorial && Game.Tutorial.actualizarMarcas) {   // lista de lecciones con ✓, progreso «n de N» y la primera sin hacer seleccionada
			var primera = Game.Tutorial.actualizarMarcas();
			if (typeof primera === "number" && primera >= 0) T.indice = primera;
		}
		if (pref) {
			var b = T.botones();
			for (i = 0; i < b.length; i++)
				if (b[i].getAttribute("data-modo") === pref || b[i].getAttribute("data-ir") === pref || b[i].getAttribute("data-nivel") === pref) T.indice = i;
		}
		T.marcar();
		if (nombre === "red" && Game.RedUI) Game.RedUI.alMostrar();   // JUEGO EN RED: avisa si aún no hay conexión disponible
	},

	/**
	 * Tarjetas de nivel del panel «Contra la CPU» (Fase 3): nombre, estrellas de dificultad, frase de personalidad y récord; los niveles cerrados
	 * salen deshabilitados con su candado («Gana a … para desbloquearlo»). Datos: Game.NIVELES_IA y Game.Progreso.
	 */
	rellenarNiveles: function() {
		var p = Game.Titulo.el("titulo-cpu"), P = Game.Progreso, v = P ? P.leer() : null, todo = P ? P.todo() : true, esc = Game.Tutorial ? Game.Tutorial.esc : String;
		if (!p || !p.querySelectorAll) return;
		Array.prototype.slice.call(p.querySelectorAll("button[data-nivel]")).forEach(function(b) {
			var id = b.getAttribute("data-nivel"), n = Game.NIVELES_IA[id];
			if (!n) return;
			var abierto = !P || P.desbloqueado(id, v, todo), rec = P && abierto ? P.record(id, v) : "";
			b.className = "nivel-tarjeta" + (abierto ? "" : " cerrado") + (rec ? " con-record" : "");
			b.disabled = !abierto;
			b.innerHTML = "<span class=\"nv-nombre\">" + esc(n.nombre) + "</span><em class=\"nv-estrellas\" title=\"" + esc(n.etiqueta) + "\">" +
				(P ? P.estrellasHtml(id) : "") + " " + esc(n.etiqueta) + "</em>" +
				"<small class=\"nv-frase\">" + (abierto ? "«" + esc(n.frase || "") + "»" : "🔒 " + esc(P.requisito(id))) + "</small>" +
				(rec ? "<small class=\"nv-record\" title=\"Récord\">" + esc(rec) + "</small>" : "");
		});
	},
	/** Opciones del panel actual ("sonido" o "ayudas"); en los demás, ninguna. */
	filasAjustes: function() {
		var p = Game.Titulo.panel;
		return p === "sonido" ? Game.Sound.filas() : (p === "ayudas" ? Game.filasAyudas() : []);
	},
	/** Pinta las opciones del panel abierto (al entrar y cada vez que cambia una). */
	rellenarAjustes: function() {
		var T = Game.Titulo, filas = T.filasAjustes(), caja = filas.length ? T.el("ajustes-" + T.panel) : null, alto;
		if (!caja) return;
		alto = caja.scrollTop;
		caja.innerHTML = filas.map(function(f, i) {
			return "<button data-ajuste=\"" + i + "\" aria-pressed=\"" + f.on + "\"><span>" + f.texto + "<small>" + f.ayuda + "</small></span><em class=\"" + (f.on ? "si" : "no") + "\">" + (f.on ? "Sí" : "No") + "</em></button>";
		}).join("");
		caja.scrollTop = alto;
		T.marcar();
	},
	/** Texto del botón «Borrar progreso» de Opciones: al borrar dice «Progreso borrado» hasta volver a entrar. */
	textoBorrar: function(texto) {
		var p = Game.Titulo.el("titulo-opciones"), s = p && p.querySelector ? p.querySelector("button[data-borrar-progreso] span") : null;
		if (s) s.textContent = texto;
	},
	textoReiniciar: function(texto) {
		var p = Game.Titulo.el("titulo-revision"), s = p && p.querySelector ? p.querySelector("button[data-reiniciar-historia] span") : null;
		if (s) s.textContent = texto;
	},
	/** Pruebas → Aventura: abre la página de revisión (revision/index.html, npm run revision) en una sección. La marca es la que esa página exige. */
	abrirRevision: function(seccion) {
		try { window.sessionStorage.setItem("trika.revisor", "1"); } catch (e) { /* sin almacenamiento la página devuelve al juego */ }
		window.location.href = "revision/index.html#" + seccion;
	},
	/** Menú Pruebas: estado de «Desbloquear todos los niveles» y botón «Leer carta (NFC)», que solo existe en el APK con NFC. */
	rellenarPruebas: function() {
		var b = Game.Titulo.el("titulo-pruebas"), nfc = b && b.querySelector ? b.querySelector("button[data-nfc]") : null, em = b && b.querySelector ? b.querySelector("button[data-desbloquear] em") : null;
		if (em) em.textContent = Game.Progreso && Game.Progreso.todo() ? "Sí" : "No";
		if (nfc) nfc.hidden = !(Game.Nfc && Game.Nfc.disponible);
	},

	/** Vuelve a la pantalla de título (desde el menú de opciones o al arrancar sin ?modo). */
	mostrar: function() {
		var T = Game.Titulo, t = T.el("titulo");
		Game.enMenu = true;
		if (Game.FX && Game.FX.clear) Game.FX.clear();   // sin efectos a medias ni auras de la partida que se deja
		if (Game.instance && Game.instance.cancelarIA) Game.instance.cancelarIA();   // la IA deja de pensar
		Game.quitarReglasDeNivel();   // las reglas de Novato no salen de su partida
		if (Game.Sound && Game.Sound.musica) Game.Sound.musica("menu");   // música tranquila de menú (si ya suena una, sigue)
		if (Game.Sonoro) Game.Sonoro.callar();
		if (Game.Auction && Game.Auction.close) Game.Auction.close();
		if (Game.Viewer) Game.Viewer.close();
		if (Game.Menu) Game.Menu.close();
		if (Game.Tutorial && Game.Tutorial.cerrar) Game.Tutorial.cerrar();   // sale del modo Aprender (oculta el recuadro de guía)
		if (Game.Globos) Game.Globos.reiniciar();
		if (Game.Consejos) Game.Consejos.reiniciar();   // sin globo de consejo en el título
		if (Game.FinPartida) Game.FinPartida.ocultar();
		if (Game.Abandonar) Game.Abandonar.cerrar();
		if (Game.Aventura) Game.Aventura.salir();   // la siguiente partida es de Versus, salvo que la empiece el mapa
		if (t) t.hidden = false;
		// preselecciona el último modo usado (solo preselecciona: no salta el menú)
		var modo;
		try { modo = window.localStorage.getItem(Game.MODO_KEY); } catch (e) { modo = null; }
		T.irA("principal", modo === "pruebas" ? "opciones" : (modo ? "jugar" : null));
	},

	ocultar: function() {
		var t = Game.Titulo.el("titulo");
		if (t) t.hidden = true;
		Game.enMenu = false;
		if (Game.updateHelpDisplay) Game.updateHelpDisplay();   // en la partida, la vista previa depende del nivel
	},

	/** Ejecuta la acción de un botón (data-ir, data-modo, data-leccion, data-volver, data-creditos). */
	accion: function(btn) {
		var T = Game.Titulo, v;
		if (!btn || btn.disabled) return;
		if (btn.getAttribute("data-mazos") === null && btn.getAttribute("data-lector") === null && btn.getAttribute("data-creditos") === null && btn.getAttribute("data-mis-estadisticas") === null && btn.getAttribute("data-bonos") === null && btn.getAttribute("data-estadisticas") === null && btn.getAttribute("data-nfc") === null && btn.getAttribute("data-chips") === null && btn.getAttribute("data-album") === null && btn.getAttribute("data-ir") !== "aventura")
			Game.Sound.play("BUTTON");   // esos abren un panel, que ya suena
		if ((v = btn.getAttribute("data-ir"))) {
			var modo;
			if (v === "pruebas") { Game.Clave.entrar(); return; }   // pide la contraseña
			if (v === "aventura") { Game.MapaUI.abrir(); return; }   // el mapa (js/interfaz/mapa.js)
			try { modo = window.localStorage.getItem(Game.MODO_KEY); } catch (e) { modo = null; }
			T.irA(v, v === "jugar" ? (modo === "tutorial" ? "aprender" : (modo && modo !== "pruebas" ? "versus" : null)) : (v === "versus" ? modo : (v === "cpu" ? Game.nivelGuardado() : null)));
		} else if ((v = btn.getAttribute("data-nivel"))) {
			Game.guardarNivel(v);   // contra la CPU: guarda el nivel y empieza
			Game.elegirModo("cpu");
		} else if (btn.getAttribute("data-mazos") !== null)
			{ Game.Sound.play("PANEL_OPEN"); Game.Mazos.abrir(); }   // pantalla «Mazos» (js/interfaz/mazos.js)
		else if ((v = btn.getAttribute("data-modo"))) {
			if (v === "local" && Game.Mazos && Game.Mazos.pedirRival()) return;   // dos jugadores: primero se elige el mazo del rojo (la partida empieza al elegir)
			Game.elegirModo(v);
		}
		else if ((v = btn.getAttribute("data-red")))
			Game.RedUI.accion(v);
		else if ((v = btn.getAttribute("data-leccion")))
			Game.Tutorial.iniciar(Number(v));
		else if ((v = btn.getAttribute("data-ajuste")) !== null && T.filasAjustes()[v])
			T.filasAjustes()[v].hacer();   // avisa a rellenarAjustes
		else if (btn.getAttribute("data-volver") !== null)
			T.atras();
		else if (btn.getAttribute("data-salir") !== null)
			Game.Pwa.salir();   // cierra la app instalada (js/interfaz/pwa.js); en el navegador el botón no se ve
		else if (btn.getAttribute("data-instalar") !== null)
			Game.Pwa.instalar();   // instala la aplicación (js/interfaz/pwa.js); el botón solo se ve si se puede
		else if (btn.getAttribute("data-creditos") !== null)
			Game.Viewer.open("credits");
		else if (btn.getAttribute("data-borrar-progreso") !== null) {   // pide confirmación; no toca el historial (js/juego/progreso.js)
			if (Game.Progreso.pedirBorrar()) T.textoBorrar("Progreso borrado");
		}
		else if ((v = btn.getAttribute("data-revision")))
			T.abrirRevision(v);
		else if (btn.getAttribute("data-reiniciar-historia") !== null) {   // solo la Aventura; el Álbum y lo demás se conservan (js/juego/aventura.js)
			if (Game.Aventura.pedirReinicio()) T.textoReiniciar("Historia reiniciada");
		}
		else if (btn.getAttribute("data-duelo-imposible") !== null)
			Game.Imposible.probar();   // Pruebas → Aventura: ver la derrota programada, sin guardar nada (js/juego/imposible.js)
		else if (btn.getAttribute("data-basico") !== null)
			window.location.href = "basico/index.html";   // versión ultraligera, en su propia página (basico/)
		else if (btn.getAttribute("data-mis-estadisticas") !== null)
			Game.MisEstadisticas.abrir();   // pantalla del jugador, sin contraseña (js/interfaz/mis_estadisticas.js)
		else if (btn.getAttribute("data-bonos") !== null)
			Game.Viewer.open("bonos");   // solo en el menú Pruebas: panel «Bonos y combos» (viewer.js; se guarda en trika.bonos)
		else if (btn.getAttribute("data-estadisticas") !== null)
			Game.EstadisticasUI.abrir();
		else if (btn.getAttribute("data-lector") !== null)
			Game.LectorUI.abrir();   // cartas físicas con TRIKA Lector (js/interfaz/lector_ui.js)
		else if (btn.getAttribute("data-nfc") !== null)
			Game.NfcUI.abrir();   // Pruebas, solo en el APK (js/interfaz/nfc_ui.js)
		else if (btn.getAttribute("data-chips") !== null)
			Game.ChipsUI.abrir();   // Pruebas: vincular chips NFC con cartas (js/interfaz/chips_ui.js)
		else if (btn.getAttribute("data-album") !== null)
			Game.AlbumUI.abrir(btn.getAttribute("data-album") === "mio" ? undefined : {todo: true});   // «mio»: el de la persona (Invocador); si no, Pruebas: todo obtenido y estados simulados, no guarda nada (js/interfaz/album_ui.js)
		else if (btn.getAttribute("data-desbloquear") !== null) {   // Pruebas: abre (o vuelve a cerrar) todos los niveles de la CPU
			Game.Progreso.alternarTodo();
			T.rellenarPruebas();
		}
	},

	/** «Volver» y Esc: al panel del que cuelga este (PADRE), con su botón marcado. */
	atras: function() {
		var T = Game.Titulo, padre = T.PADRE[T.panel];
		if (T.panel === "red" && Game.RedUI) Game.RedUI.accion("volver");   // cierra también la sala
		else if (padre) T.irA(padre, T.panel);
	},

	/** Teclado del título: true si la tecla se usó. */
	tecla: function(codigo) {
		var T = Game.Titulo, b = T.botones();
		if (codigo === 38 || codigo === 40) {
			if (b.length) T.indice = (T.indice + (codigo === 40 ? 1 : b.length - 1)) % b.length;
			T.marcar();
			Game.Sound.play("HOVER");
			return true;
		}
		if (codigo === 13 || codigo === 32) { T.accion(b[T.indice]); return true; }
		if (codigo === 27) { T.atras(); return true; }
		return false;
	},

	/** La respuesta del aparato puede llegar con el menú Pruebas ya abierto: aparece el botón sin mover la selección. */
	alDetectarNfc: function() {
		var T = Game.Titulo;
		if (T.panel !== "pruebas") return;
		var sel = T.botones()[T.indice];
		T.rellenarPruebas();
		var i = T.botones().indexOf(sel);
		if (i >= 0) T.indice = i;
		T.marcar();
	},

	setup: function() {
		Game.Titulo.rellenarNiveles();
		if (Game.Mazos && Game.Mazos.setup) Game.Mazos.setup();
		if (Game.RedUI && Game.RedUI.setup) Game.RedUI.setup();
		if (Game.Nfc) Game.Nfc.detectar(Game.Titulo.alDetectarNfc);
		var t = Game.Titulo.el("titulo");
		if (!t || !t.addEventListener) return;
		var botonDe = function(n) {
			while (n && n !== t) { if (n.tagName === "BUTTON") return n; n = n.parentNode; }
			return null;
		};
		t.addEventListener("click", function(e) { Game.Titulo.accion(botonDe(e.target)); }, false);
		t.addEventListener("mouseover", function(e) {
			var b = botonDe(e.target), lista = Game.Titulo.botones(), i = b ? lista.indexOf(b) : -1;
			if (i >= 0 && i !== Game.Titulo.indice) Game.Sound.play("HOVER");
			if (i >= 0) { Game.Titulo.indice = i; Game.Titulo.marcar(); }
		}, false);
		document.addEventListener("keydown", function(e) {
			if (!Game.Titulo.visible() || (Game.Viewer && Game.Viewer.isOpen()) || (Game.Mazos && Game.Mazos.abierto())) return;
			if (e.target && e.target.tagName === "INPUT") {   // escribiendo el código de la sala: Enter = unirse, Esc = salir del campo; el resto es del campo
				if (Game.RedUI && Game.RedUI.tecla(e)) e.preventDefault();
				else if (e.keyCode === 27) e.target.blur();
				return;
			}
			if (Game.Titulo.tecla(e.keyCode)) e.preventDefault();
		}, false);
		t.addEventListener("keydown", function(e) {   // escribiendo el código: Enter = unirse; jaws no debe ver la tecla (bloquea x, z, retroceso, flechas... en toda la página)
			if (!e.target || e.target.tagName !== "INPUT" || e.keyCode === 27 || e.keyCode === 116) return;
			if (Game.RedUI && Game.RedUI.tecla(e)) e.preventDefault();
			e.stopPropagation();
		}, false);
	}
};

/**
 * Elige el modo de juego y empieza la partida: aplica el modo (reglas, rival, herramientas), oculta el título, deja sonar la música
 * y crea la partida (si jaws aún carga los recursos, Game.setup la crea al terminar porque Game.modo ya está fijado).
 */
Game.elegirModo = function(modo) {
	if (!Game.aplicarModo(modo)) return false;
	if (Game.Clave) Game.Clave.abierta = false;
	Game.Titulo.ocultar();
	Game.Sound.startBgm();
	if (Game.instance && Game.instance.nuevaPartida)
		Game.instance.nuevaPartida();
	return true;
};

/** Vuelve al título (con confirmación si la partida está en curso, salvo `sinConfirmar`: «Abandonar…» ya la preguntó con su recuadro). */
Game.irAlMenuPrincipal = function(sinConfirmar) {
	var g = Game.instance;
	if (!sinConfirmar && g && g.partidaEnCurso && g.partidaEnCurso() && typeof window !== "undefined" && typeof window.confirm === "function" &&
		!window.confirm("Hay una partida en curso: se perderá. ¿Volver al menú principal?"))
		return false;
	if (Game.modo === "red" && Game.Red) Game.Red.cerrar();   // sale de la sala (el otro lo verá como una desconexión)
	Game.Titulo.mostrar();
	return true;
};
