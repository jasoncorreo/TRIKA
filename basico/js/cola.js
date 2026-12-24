"use strict";

/*
 * MODO BÁSICO: cola de animaciones de una jugada. Cada paso = {dur, corte, hacer(anima)}. Solo transform y opacity por transición CSS
 * (basico.css: .anim.a-<tipo>, con .ini como punto de partida). Máximo 6 elementos animados a la vez y 1,5 s por jugada; un toque salta
 * al estado final. El fin de cada paso lo marca BASICO.reloj (no transitionend), así en reposo no queda ningún temporizador.
 */
BASICO.Cola = (function() {
	var TOTAL = 1400, MIN = 120, MAX_NODOS = 6;
	var pasos = [], i = 0, temporizador = 0, cuadro = 0, activos = [], alFin = null, corriendo = false;
	var C = {alCambiar: null};

	function quitarClases(n) { n.className = n.className.replace(/ (anim|ini|a-[a-z]+)(?= |$)/g, ""); }

	function anima(nodo, tipo, limpiar) {
		if (activos.length >= MAX_NODOS) { if (limpiar) limpiar(); return; }
		var k;
		for (k = 0; k < activos.length; k++)
			if (activos[k].n === nodo) { soltarUno(activos.splice(k, 1)[0]); break; }
		quitarClases(nodo);
		nodo.className += " anim a-" + tipo + " ini";
		activos.push({n: nodo, limpiar: limpiar});
	}
	function sinAnimar(nodo, tipo, limpiar) { if (limpiar) limpiar(); }

	function soltarUno(a) {
		quitarClases(a.n);
		if (a.limpiar) a.limpiar();
	}
	function soltar() {
		var l = activos, k;
		activos = [];
		for (k = 0; k < l.length; k++) soltarUno(l[k]);
	}

	function ejecutar(p, fn) {
		var k;
		for (k = 0; k < p.hacer.length; k++) p.hacer[k](fn);
	}

	/** Reparte el tiempo: cada paso su duración, encogida si la suma pasa del tope; si ni así, se juntan pasos seguidos. */
	function agrupar(lista) {
		var out = [], suma = 0, k, por = 1, max = Math.floor(TOTAL / MIN), g = null, n = 0, p, f, cortar = true;
		if (lista.length > max) por = Math.ceil(lista.length / max);
		for (;;) {
			out = []; g = null; n = 0;
			for (k = 0; k < lista.length; k++) {
				p = lista[k];
				if (!g || n >= por || (p.corte && cortar)) { g = {dur: 0, hacer: []}; out.push(g); n = 0; }
				g.hacer.push(p.hacer);
				g.dur = Math.max(g.dur, p.dur);
				n++;
			}
			if (out.length <= max) break;
			// se respetan los cortes mientras caben; con demasiados pasos manda el tope de tiempo (el orden no cambia)
			if (por >= lista.length) cortar = false;
			else por++;
		}
		for (k = 0; k < out.length; k++) suma += out[k].dur;
		if (suma > TOTAL) {
			// se reparte solo lo que pasa del mínimo de cada paso: así ninguno baja de MIN y la suma no pasa del tope
			f = Math.max(0, TOTAL - out.length * MIN) / Math.max(1, suma - out.length * MIN);
			for (k = 0; k < out.length; k++) out[k].dur = Math.min(out[k].dur, MIN + Math.floor((out[k].dur - MIN) * f));
		}
		return out;
	}

	function quitarInicio() {
		var k;
		cuadro = 0;
		for (k = 0; k < activos.length; k++) activos[k].n.className = activos[k].n.className.replace(/ ini(?= |$)/, "");
	}

	function siguiente() {
		temporizador = 0;
		if (cuadro) { BASICO.reloj.cancelar(cuadro); cuadro = 0; }
		soltar();
		if (i >= pasos.length) { terminar(); return; }
		var p = pasos[i++];
		ejecutar(p, anima);
		// dos cuadros: el primero deja pintado el punto de partida; el segundo lanza la transición
		cuadro = BASICO.reloj.cuadro(function() { cuadro = BASICO.reloj.cuadro(quitarInicio); });
		temporizador = BASICO.reloj.esperar(siguiente, p.dur);
	}

	function terminar() {
		var f = alFin;
		alFin = null; pasos = []; corriendo = false;
		if (C.alCambiar) C.alCambiar(false);
		if (f) f();
	}

	function parar() {
		if (temporizador) BASICO.reloj.cancelar(temporizador);
		if (cuadro) BASICO.reloj.cancelar(cuadro);
		temporizador = cuadro = 0;
	}

	C.ocupada = function() { return corriendo; };
	C.animados = function() { return activos.length; };

	/** Anima los pasos y llama a `fin` al acabar (también si se salta). */
	C.correr = function(lista, fin) {
		C.saltar();
		pasos = agrupar(lista); i = 0; alFin = fin; corriendo = true;
		if (C.alCambiar) C.alCambiar(true);
		siguiente();
	};

	/** Muestra de golpe el estado final. */
	C.saltar = function() {
		if (!corriendo) return;
		parar();
		soltar();
		while (i < pasos.length) ejecutar(pasos[i++], sinAnimar);
		terminar();
	};

	/** Descarta todo sin llamar a `fin` (se abandona la partida). */
	C.vaciar = function() {
		parar();
		soltar();
		pasos = []; alFin = null; corriendo = false;
		if (C.alCambiar) C.alCambiar(false);
	};

	return C;
})();
