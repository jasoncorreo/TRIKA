"use strict";

/*
 * MODO BÁSICO: la IA en su propio hilo. Carga el motor, las reglas, la IA y el catálogo compacto y responde a BASICO.IA (ia.js).
 * Recibe {cmd: "pedir", id, p, state (sin rules ni history), historial, reglas, limiteMs} o {cmd: "cancelar"};
 * responde {listo: true} al cargar y {id, r} o {id, error} por cada pedido.
 */
importScripts("adaptador.js");

// las rutas de BASICO.SCRIPTS son relativas a basico/ y este archivo está en basico/js/. Los mazos y el progreso aquí no hacen falta.
BASICO.SCRIPTS.slice(1).forEach(function(ruta) {
	if (!/mazos_logica\.js|interfaz\/mazos\.js|progreso\.js/.test(ruta)) importScripts("../" + ruta);
});
importScripts("ia.js");
BASICO.preparar({almacen: false});

(function() {
	var reloj = 0;

	self.onmessage = function(ev) {
		var d = ev.data, t, state, id, n;
		BASICO.reloj.cancelar(reloj);   // un pedido nuevo o "cancelar" abandonan la búsqueda anterior
		if (d.cmd !== "pedir") return;

		function seguir() {
			try {
				if (t.paso(BASICO.PASO_WORKER_MS)) self.postMessage({id: d.id, r: t.resultado()});
				else reloj = BASICO.reloj.esperar(seguir, 0);
			} catch (e) {
				self.postMessage({id: d.id, error: String(e && e.message || e)});
			}
		}

		try {
			BASICO.aplicarReglas(d.reglas);
			for (id in Game.NIVELES_IA) {
				n = Game.NIVELES_IA[id];
				if (n.busqueda) n.limiteMs = d.limiteMs;   // solo en memoria: la tablet necesita más tiempo para sus muestras
			}
			state = d.state;
			state.rules = Game;
			state.history = new Array(d.historial);
			t = BASICO.IA.tarea(state, d.p, true);
		} catch (e) {
			self.postMessage({id: d.id, error: String(e && e.message || e)});
			return;
		}
		seguir();
	};
})();

self.postMessage({listo: true});
