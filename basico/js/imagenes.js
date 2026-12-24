"use strict";

/*
 * MODO BÁSICO: ilustraciones de las cartas (img/c/ID.jpg, 144x144; 0 = sin criatura). Descarga como máximo 2 a la vez, primero las
 * visibles, y guarda un número limitado (LRU). Hasta que llega (o si falla) el nodo conserva su color plano de la hoja de estilos.
 *
 * Cómo se pone en el nodo: background-image (la hoja de estilos da background-size) si no es un <img>. En Firefox 52 cuesta lo mismo
 * que un <img> (mismo decodificador y caché de imagelib), no añade nodos al DOM y el navegador puede soltar los píxeles de lo que no se
 * ve. La imagen ya está descargada (la carga un Image() propio), así que no se pide dos veces. «Decodificada» = evento load: Firefox 52
 * no tiene img.decode() y un JPEG de 144 px se decodifica al pintarlo.
 *
 * BASICO.Imagenes: pedir(idCriatura, nodo, prioridad)   prioridad 0 = visible (por defecto), 1 = siguientes, 2 = precarga
 *                  quitar(nodo)        el nodo queda sin ilustración (casilla vacía, carta boca abajo)
 *                  precargar([ids])    soltar()    cargadas()    memoria() (MB estimados sin comprimir)    pendientes()
 * Sin temporizadores.
 */
BASICO.Imagenes = (function() {
	var SIMULTANEAS = 2, TOPE = 90, LADO = 144;   // 90 x 144 x 144 x 4 = 7,1 MB como mucho
	var I = {RUTA: "img/c/"};
	var cache, cola, puestos, activas = 0, hechas = 0, reloj = 0;

	function reiniciar() {
		cache = {};    // id -> {id, estado: "cola"|"baja"|"lista"|"falla", prioridad, uso, orden, img, nodos, fija}
		cola = [];     // entradas en estado "cola"
		puestos = [];  // nodos con los que se ha trabajado (para soltarlos al acabar la partida)
		activas = 0;
		hechas = 0;
	}
	reiniciar();

	function url(id) { return I.RUTA + id + ".jpg"; }

	function poner(nodo, id) {
		if (nodo.nodeName === "IMG") {
			nodo.src = url(id);
			nodo.style.visibility = "";
		} else {
			nodo.style.backgroundImage = "url(\"" + url(id) + "\")";
		}
	}

	function vaciarNodo(nodo) {
		if (nodo.nodeName === "IMG") {
			nodo.style.visibility = "hidden";
			nodo.removeAttribute("src");
		} else {
			nodo.style.backgroundImage = "";
		}
	}

	/** ¿Queda algún motivo para descargarla? */
	function interesa(e) {
		var k;
		if (e.fija) return true;
		for (k = 0; k < e.nodos.length; k++) if (e.nodos[k].basicoImg === e.id) return true;
		return false;
	}

	function desenganchar(img) {
		if (!img) return;
		img.onload = img.onerror = null;
	}

	/** Quita las cargadas menos usadas hasta caber en el tope. */
	function recortar() {
		var k, e, vieja;
		while (hechas > TOPE) {
			vieja = null;
			for (k in cache) {
				e = cache[k];
				if (e.estado === "lista" && (!vieja || e.uso < vieja.uso)) vieja = e;
			}
			if (!vieja) return;
			vieja.img = null;
			delete cache[vieja.id];
			hechas--;
		}
	}

	function terminada(e, bien) {
		var k, nodos = e.nodos;
		desenganchar(e.img);
		activas--;
		e.nodos = [];
		if (bien) {
			e.estado = "lista";
			e.uso = ++reloj;
			hechas++;
			for (k = 0; k < nodos.length; k++) if (nodos[k].basicoImg === e.id) poner(nodos[k], e.id);
			recortar();
		} else {
			e.estado = "falla";   // no se reintenta en esta partida
			e.img = null;
		}
		bombear();
	}

	function empezar(e) {
		var img = new BASICO.global.Image();
		e.estado = "baja";
		e.img = img;
		activas++;
		img.onload = function() { terminada(e, true); };
		img.onerror = function() { terminada(e, false); };
		img.src = url(e.id);
	}

	function bombear() {
		var k, m, e;
		while (activas < SIMULTANEAS && cola.length) {
			m = 0;
			for (k = 1; k < cola.length; k++)
				if (cola[k].prioridad < cola[m].prioridad || (cola[k].prioridad === cola[m].prioridad && cola[k].orden < cola[m].orden)) m = k;
			e = cola.splice(m, 1)[0];
			if (interesa(e)) empezar(e);
			else delete cache[e.id];   // los nodos que la querían ya enseñan otra carta
		}
	}

	function entrada(id, prioridad) {
		var e = cache[id];
		if (!e) {
			e = cache[id] = {id: id, estado: "cola", prioridad: prioridad, uso: 0, orden: ++reloj, img: null, nodos: [], fija: false};
			cola.push(e);
		} else if (prioridad < e.prioridad) {
			e.prioridad = prioridad;
		}
		return e;
	}

	function normal(id) {
		id = parseInt(id, 10);
		return id > 0 ? id : 0;
	}

	I.pedir = function(idCriatura, nodo, prioridad) {
		var id = normal(idCriatura), e;
		if (prioridad === undefined) prioridad = 0;
		if (nodo) {
			if (nodo.basicoImg !== id) {
				vaciarNodo(nodo);   // nunca se deja la ilustración de la carta anterior
				nodo.basicoImg = id;
				if (puestos.indexOf(nodo) < 0) puestos.push(nodo);
			}
		}
		e = entrada(id, prioridad);
		if (!nodo) e.fija = true;
		if (e.estado === "lista") {
			e.uso = ++reloj;
			if (nodo) poner(nodo, id);
		} else if (nodo && e.estado !== "falla" && e.nodos.indexOf(nodo) < 0) {
			e.nodos.push(nodo);
		}
		bombear();
	};

	I.quitar = function(nodo) {
		if (!nodo || nodo.basicoImg === undefined) return;
		nodo.basicoImg = undefined;
		vaciarNodo(nodo);
	};

	I.precargar = function(ids) {
		var k;
		for (k = 0; k < ids.length && k < TOPE; k++) I.pedir(ids[k], null, 2);
	};

	I.soltar = function() {
		var k, e;
		for (k in cache) {
			e = cache[k];
			desenganchar(e.img);
			if (e.estado === "baja") e.img.src = "";   // corta la descarga
			e.img = null;
			e.nodos = [];
		}
		for (k = 0; k < puestos.length; k++) I.quitar(puestos[k]);
		reiniciar();
	};

	I.cargadas = function() { return hechas; };
	I.memoria = function() { return hechas * LADO * LADO * 4 / 1048576; };
	I.pendientes = function() { return activas + cola.length; };

	return I;
})();
