"use strict";

/**
 * PWA (instalable, pantalla completa, sin conexión): enlaza el manifest, registra sw.js, avisa de versión nueva y ofrece instalar.
 * En file:// no hace nada. No toca la partida. Elementos de index.html: #pwa-instalar, #pwa-ios y #pwa-aviso.
 * Prueba: test/prueba_pwa.js.
 */
Game.Pwa = (function() {
	var P = {};
	var TEXTO_NUEVA = "Nueva versión disponible — tocar para actualizar";
	var TEXTO_IOS = "Compartir → Agregar a inicio";
	var TEXTO_SALIR = "Tu teléfono no deja cerrar la app desde aquí: vuelve al inicio o deslízala fuera de las apps recientes.";
	var ENTRE_BUSQUEDAS_MS = 10 * 60 * 1000;

	var registro = null, evInstalar = null, ultima = 0, controlada = false, pulsada = false, recargada = false, otraActivo = false, iniciado = false;

	function el(id) { return document.getElementById(id); }
	function nada() {}
	function callar(p) { if (p && p["catch"]) p["catch"](nada); }

	function esWeb(loc) { return !!loc && /^https?:$/.test(loc.protocol); }

	/** ¿Se registra el service worker aquí? En local no (estorba al desarrollar y al APK, que usa https://localhost), salvo ?sw=1. */
	P.permitido = function(loc) {
		if (!esWeb(loc)) return false;
		if (!/^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(loc.hostname)) return true;
		return /[?&]sw=1(&|$)/.test(loc.search || "");
	};

	P.esIOS = function(nav) {
		return /iPad|iPhone|iPod/.test(nav.userAgent || "") || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
	};

	/** ¿Ya corre como aplicación instalada? */
	P.instalada = function() {
		if (window.navigator.standalone === true) return true;
		if (!window.matchMedia) return false;
		return !!(window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches);
	};

	// ---------------------------------------------------------------- versión nueva

	function trabajadores() { return window.navigator.serviceWorker; }

	function hayNueva() { return otraActivo || !!(registro && registro.waiting && trabajadores().controller); }

	/** El aviso solo se ve en los menús: recargar en plena partida la perdería. */
	P.pintarAviso = function() {
		var b = el("pwa-aviso");
		if (!b) return;
		var ver = hayNueva() && !!Game.enMenu;
		if (ver) b.textContent = TEXTO_NUEVA;
		b.hidden = !ver;
	};

	P.buscar = function() {
		if (!registro) return;
		ultima = Date.now();
		callar(registro.update());
		P.pintarAviso();
	};

	function buscarSiToca() {
		if (registro && Date.now() - ultima >= ENTRE_BUSQUEDAS_MS) P.buscar();
	}

	function recargar() {
		if (recargada) return;
		recargada = true;
		window.location.reload();
	}

	function actualizar() {
		if (registro && registro.waiting) {
			pulsada = true;
			registro.waiting.postMessage({tipo: "activar"});
		} else if (otraActivo)
			recargar();
	}

	/** Primera visita: lo que se bajó sin service worker se le pasa para que lo guarde. */
	function mandarLoCargado() {
		var c = trabajadores().controller, perf = window.performance;
		if (!c || !perf || !perf.getEntriesByType) return;
		c.postMessage({tipo: "guardar", urls: perf.getEntriesByType("resource").map(function(e) { return e.name; })});
	}

	function vigilar(trabajador) {
		if (!trabajador || !trabajador.addEventListener) return;
		trabajador.addEventListener("statechange", function() {
			if (trabajador.state === "installed") P.pintarAviso();
		});
	}

	function registrar() {
		var sw = window.navigator && window.navigator.serviceWorker;
		if (!sw || !P.permitido(window.location)) return;
		controlada = !!sw.controller;
		sw.addEventListener("controllerchange", function() {
			if (!controlada) {   // primera instalación: sin aviso
				controlada = true;
				mandarLoCargado();
				window.setTimeout(mandarLoCargado, 10000);   // y lo que aún se estaba bajando (una sola vez)
			} else if (pulsada)
				recargar();
			else {   // la activó otra pestaña: aquí se avisa, sin recargar sola
				otraActivo = true;
				P.pintarAviso();
			}
		});
		var fallo = function(e) { if (window.console && console.warn) console.warn("PWA: " + (e && e.message || e)); };
		try {
			sw.register("./sw.js", {scope: "./", updateViaCache: "none"}).then(function(r) {
				registro = r;
				ultima = Date.now();
				vigilar(r.installing);
				if (r.addEventListener) r.addEventListener("updatefound", function() { vigilar(r.installing); });
				P.pintarAviso();
			}, fallo);
		} catch (e) { fallo(e); }
		document.addEventListener("visibilitychange", function() {
			if (document.visibilityState === "visible") buscarSiToca();
		}, false);
	}

	/** El título avisa al mostrarse y ocultarse, sin temporizadores. */
	function engancharTitulo() {
		var T = Game.Titulo;
		if (!T) return;
		var mostrar = T.mostrar, ocultar = T.ocultar;
		T.mostrar = function() {
			var r = mostrar.apply(this, arguments);
			buscarSiToca();
			P.pintarAviso();
			return r;
		};
		T.ocultar = function() {
			var r = ocultar.apply(this, arguments);
			P.pintarAviso();
			return r;
		};
	}

	// ---------------------------------------------------------------- instalar

	function pintarInstalar() {
		var b = el("pwa-instalar"), ios = el("pwa-ios"), salir = el("pwa-salir");
		if (salir) salir.hidden = !P.instalada();   // un navegador no deja cerrar sus pestañas: solo en la app
		var ver = !P.instalada() && (!!evInstalar || P.esIOS(window.navigator));
		if (b) b.hidden = !ver;
		if (ios && !ver) ios.hidden = true;
	}

	/** Botón «Instalar TRIKA» del menú principal (lo llama Game.Titulo.accion). */
	P.instalar = function() {
		var ev = evInstalar, ios = el("pwa-ios");
		if (ev) {
			evInstalar = null;   // el navegador solo deja usarlo una vez
			callar(ev.prompt());
			if (ev.userChoice) ev.userChoice.then(pintarInstalar, pintarInstalar);
			else pintarInstalar();
		} else if (ios && P.esIOS(window.navigator)) {
			ios.textContent = TEXTO_IOS;
			ios.hidden = !ios.hidden;
		}
	};

	/** Botón «Salir» del menú principal: cierra la ventana de la app. Si el sistema no lo permite, dice cómo hacerlo. */
	P.salir = function() {
		window.close();
		window.setTimeout(function() {
			var nota = el("pwa-ios");
			if (window.closed || !nota) return;
			nota.textContent = TEXTO_SALIR;
			nota.hidden = false;
		}, 600);
	};

	// ---------------------------------------------------------------- arranque

	function alCargar() {
		var a = el("pwa-aviso");
		engancharTitulo();
		if (a) a.addEventListener("click", actualizar, false);
		["gameCanvas", "titulo"].forEach(function(id) {   // sin menú contextual por pulsación larga
			var n = el(id);
			if (n) n.addEventListener("contextmenu", function(e) {
				var t = e.target && e.target.tagName;
				if (t !== "INPUT" && t !== "TEXTAREA") e.preventDefault();
			}, false);
		});
		pintarInstalar();
		registrar();
	}

	P.iniciar = function() {
		if (iniciado || typeof window === "undefined" || typeof document === "undefined" || !esWeb(window.location) || !window.navigator || !window.addEventListener) return;
		iniciado = true;
		if (document.head && document.createElement && !(document.querySelector && document.querySelector('link[rel="manifest"]'))) {
			var l = document.createElement("link");
			l.rel = "manifest";
			l.href = "./manifest.json";
			document.head.appendChild(l);
		}
		window.addEventListener("beforeinstallprompt", function(e) {
			e.preventDefault();
			evInstalar = e;
			pintarInstalar();
		}, false);
		window.addEventListener("appinstalled", function() {
			evInstalar = null;
			var b = el("pwa-instalar"), ios = el("pwa-ios");
			if (b) b.hidden = true;
			if (ios) ios.hidden = true;
		}, false);
		window.addEventListener("load", alCargar, false);
	};

	P.iniciar();
	return P;
})();
