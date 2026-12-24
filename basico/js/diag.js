"use strict";

/*
 * MODO BÁSICO: diagnóstico. index.html solo lo carga con ?diag=1 y ANTES que los demás scripts: por eso no usa nada de BASICO hasta que
 * el documento está leído. Se engancha envolviendo funciones públicas (BASICO.Cola.correr, BASICO.IA.pedir, BASICO.nuevaPartida,
 * Game.Progreso.alEventos): el resto del modo básico no sabe que existe.
 * En reposo no deja temporizadores ni requestAnimationFrame: los FPS se muestrean solo mientras la cola anima y la respuesta al toque usa
 * dos cuadros. El panel se redibuja al producirse algo (toque, animación, IA, carga) y no recibe toques.
 */
(function() {
	var g = (typeof window !== "undefined") ? window : this;
	if (!g.document || !g.location || !/[?&]diag=1(&|$)/.test(g.location.search || "")) return;

	var doc = g.document, panel = null, instalado = false;
	var carga = null, partidas = 0, terminadas = 0;
	var fps = null, peorFps = null, muestra = 0, cuadros = 0, inicioAnim = 0, finAnim = 0;
	var toque = null, peorToque = null, tToque = 0, cuadroToque = 0, sueltaTactil = 0;
	var ia = null, peorIa = 0;

	function linea(t, v) { return t + ": " + v; }

	function texto() {
		var img = BASICO.Imagenes, nodos = doc.getElementsByTagName("*").length - 1;
		return [
			linea("versión", Game.VERSION || "?"),
			linea("carga", carga === null ? "…" : carga + " ms"),
			linea("FPS al animar", fps === null ? "-" : fps + " (peor " + peorFps + ")"),
			linea("toque", toque === null ? "-" : toque + " ms (peor " + peorToque + ")"),
			linea("IA", ia ? ia.nivelUsado + " " + ia.ms + " ms, " + ia.muestras + " muestras" + (ia.cortada ? ", cortada" : "") + ", " + ia.via : "-"),
			linea("IA peor", ia ? peorIa + " ms" : "-"),
			linea("nodos DOM", nodos),
			linea("imágenes", img ? img.cargadas() + " (" + img.memoria().toFixed(1) + " MB)" : "-"),
			linea("partidas", partidas + " (" + terminadas + " terminadas)")
		].join("\n");
	}

	function pintar() {
		var s;
		if (!instalado || !doc.body) return;
		if (!panel) {
			panel = doc.createElement("pre");
			panel.id = "diag";
			s = panel.style;
			s.position = "fixed";
			s.right = "16px";
			s.bottom = "196px";   // encima de la mano y bajo los botones (tapa solo el registro)
			s.zIndex = "95";
			s.pointerEvents = "none";
			s.font = "11px/13px monospace";
			s.padding = "4px 6px";
			s.color = "#8fe39a";
			s.backgroundColor = "rgba(0, 0, 0, 0.75)";
			s.margin = "0";
			doc.body.appendChild(panel);
		}
		panel.textContent = texto();
	}

	// ------------------------------------------------------------ FPS (solo durante las animaciones)

	function cerrarMuestra() {
		var ms = finAnim - inicioAnim;
		muestra = 0;
		if (cuadros > 1 && ms > 0) {
			fps = Math.round((cuadros - 1) * 1000 / ms);
			if (peorFps === null || fps < peorFps) peorFps = fps;
		}
		pintar();
	}

	function cuadro() {
		if (!BASICO.Cola.ocupada()) { cerrarMuestra(); return; }
		finAnim = Date.now();
		if (!cuadros) inicioAnim = finAnim;
		cuadros++;
		muestra = BASICO.reloj.cuadro(cuadro);
	}

	function muestrear() {
		if (muestra || !BASICO.Cola.ocupada()) return;
		cuadros = 0;
		muestra = BASICO.reloj.cuadro(cuadro);
	}

	// ------------------------------------------------------------ respuesta al toque: del evento al siguiente cuadro pintado

	function medir(t0) {
		tToque = t0;
		if (cuadroToque) BASICO.reloj.cancelar(cuadroToque);
		// el primer cuadro se ejecuta antes de pintar; en el segundo, lo del primero ya está en pantalla
		cuadroToque = BASICO.reloj.cuadro(function() {
			cuadroToque = BASICO.reloj.cuadro(function() {
				cuadroToque = 0;
				toque = Date.now() - tToque;
				if (peorToque === null || toque > peorToque) peorToque = toque;
				pintar();
			});
		});
	}

	function alSoltar() {
		sueltaTactil = Date.now();
		medir(sueltaTactil);
	}

	/** El clic llega tras soltar el dedo (con o sin retardo): se cuenta desde que se soltó. Con ratón, desde el clic. */
	function alPulsar() {
		var ahora = Date.now();
		medir(ahora - sueltaTactil < 700 ? sueltaTactil : ahora);
		sueltaTactil = 0;
	}

	// ------------------------------------------------------------ enganches

	function envolver(objeto, nombre, hacer) {
		var original = objeto && objeto[nombre];
		if (typeof original !== "function") return;
		objeto[nombre] = hacer(original);
	}

	function instalar() {
		if (instalado || typeof BASICO === "undefined") return;
		instalado = true;
		envolver(BASICO.Cola, "correr", function(correr) {
			return function(lista, fin) {
				var r = correr.apply(this, arguments);
				muestrear();
				return r;
			};
		});
		envolver(BASICO.IA, "pedir", function(pedir) {
			return function(peticion, cb) {
				return pedir.call(this, peticion, function(res) {
					if (res) {
						ia = res;
						if (res.ms > peorIa) peorIa = res.ms;
						pintar();
					}
					return cb.apply(this, arguments);
				});
			};
		});
		envolver(BASICO, "nuevaPartida", function(nueva) {
			return function() {
				var estado = nueva.apply(this, arguments);
				partidas++;
				pintar();
				return estado;
			};
		});
		envolver(Game.Progreso, "alEventos", function(alEventos) {
			return function() {
				var r = alEventos.apply(this, arguments);
				if (r) { terminadas++; pintar(); }
				return r;
			};
		});
		doc.addEventListener("touchend", alSoltar, true);
		doc.addEventListener("click", alPulsar, true);
		pintar();
	}

	function cargada() {
		var t = g.performance && g.performance.timing, desde = (t && t.navigationStart) || g.BASICO_T0;
		instalar();
		if (desde) carga = Date.now() - desde;
		pintar();
	}

	if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", instalar, false);
	else instalar();
	if (doc.readyState === "complete") cargada();
	else g.addEventListener("load", cargada, false);
})();
