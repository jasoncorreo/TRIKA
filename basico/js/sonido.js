"use strict";

/*
 * MODO BÁSICO: 6 efectos cortos de los ya aprobados en sounds/, sin música. Apagado al empezar (trika.basico.sonido = "1" encendido).
 * Con <audio> y no con Web Audio, para no tener el sonido sin comprimir aparte en memoria. Los <audio> se crean tras un toque
 * (desbloquear o activar) y solo si el sonido está encendido.
 *
 * BASICO.Sonido: activo()  activar(bool) (desde un toque)  desbloquear() (en un toque)  tocar(clave)
 *   claves: colocar, capturar, linea, bono (maná y sacrificio), ganar, perder; también las del juego principal
 *   (PLACE, CAPTURE, LINE, MANA_GAIN, SACRIFICE, WIN, LOSE). Cualquier otra no suena.
 * La pantalla de inicio puede cambiar la clave guardada sin llamar a activar: se relee en cada toque.
 */
BASICO.Sonido = (function() {
	var BASE = "../sounds/";
	var ARCHIVOS = {                        // peso y duración (WAV mono 44,1 kHz 16 bits)
		colocar: "sfx-place-1.wav",         //  14 KB, 0,16 s
		capturar: "sfx-capture.wav",        //  36 KB, 0,42 s
		linea: "sfx-line.wav",              //  56 KB, 0,65 s
		bono: "sfx-mana-gain.wav",          //  39 KB, 0,45 s
		ganar: "sfx-win.wav",               // 172 KB, 2,0 s
		perder: "sfx-lose.wav"              // 155 KB, 1,8 s
	};
	var ALIAS = {PLACE: "colocar", CAPTURE: "capturar", LINE: "linea", MANA_GAIN: "bono", SACRIFICE: "bono", WIN: "ganar", LOSE: "perder"};
	var S = {}, elegido = null, audios = null;   // elegido: lo dicho con activar() (vale aunque no haya almacén)

	function encendido() {
		try {
			var g = BASICO.global.localStorage.getItem("trika.basico.sonido");
			if (g === "1" || g === "0") return g === "1";
		} catch (e) { /* sin almacén */ }
		return elegido === true;
	}

	function nada() {}

	function cargar() {
		var A = BASICO.global.Audio, k, a;
		if (audios || !A || !encendido()) return;
		audios = {};
		for (k in ARCHIVOS) {
			a = new A();
			a.preload = "auto";
			a.src = BASE + ARCHIVOS[k];
			audios[k] = a;
		}
	}

	function soltar() {
		var k;
		if (!audios) return;
		for (k in audios) {
			audios[k].pause();
			audios[k].removeAttribute("src");
			audios[k].load();
		}
		audios = null;
	}

	S.activo = encendido;

	S.activar = function(si) {
		elegido = !!si;
		try {
			BASICO.global.localStorage.setItem("trika.basico.sonido", elegido ? "1" : "0");
		} catch (e) { /* sin almacén: vale solo para esta visita */ }
		if (elegido) cargar();
		else soltar();
	};

	S.desbloquear = cargar;

	S.tocar = function(clave) {
		var a, p;
		if (!encendido()) return;
		cargar();   // la primera llamada ya viene de un toque (botón de sonido o de jugar)
		if (!audios) return;
		a = audios[ALIAS[clave] || clave];
		if (!a) return;
		try { a.currentTime = 0; } catch (e0) { /* aún sin datos */ }
		try {
			p = a.play();
			if (p && p.then) p.then(nada, nada);   // los navegadores modernos rechazan si no hubo toque
		} catch (e) { /* sin sonido */ }
	};

	return S;
})();
