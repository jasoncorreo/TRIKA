"use strict";

/* MODO BÁSICO: pantallas de inicio, subasta y fin, y el arranque. Opciones propias solo en claves trika.basico.* */
BASICO.Inicio = (function() {
	var I = {}, V = BASICO.Vista;
	var azar = false, elegido = "APRENDIZ", marcadas = [];

	function leer(clave) {
		try { var a = BASICO.almacen(); return a ? a.getItem("trika.basico." + clave) : null; } catch (e) { return null; }
	}
	function guardar(clave, valor) {
		try { var a = BASICO.almacen(); if (a) a.setItem("trika.basico." + clave, valor); } catch (e) { /* solo esta sesión */ }
	}

	/** Lo que dice la pantalla sobre el mazo activo, con la misma validación que la partida. */
	function textoMazo() {
		var M = Game.Mazos, activo = M.activo(), m = activo ? M.buscar(activo) : null, e;
		if (!m) return "No tienes ningún mazo activo: jugarás con uno al azar.";
		e = M.estado(m.ids);
		return "Mazo activo: «" + M.titulo(m.nombre) + "» · " + (e.valido ? "legal" : "no es legal (" + e.errores.join("; ") + "): se usará uno al azar");
	}

	I.mostrarInicio = function() {
		var p, niveles, fila, b, info, mazo, sonido, salir, logo, arte;
		BASICO.Partida.cerrar();
		V.cerrar();
		BASICO.prepararMazos();
		elegido = BASICO.leerNivel();
		p = V.el("div", "pantalla inicio", V.app);
		logo = V.el("img", "logo", V.el("h1", "titulo", p));
		logo.setAttribute("alt", "TRIKA");
		logo.src = "img/logo.png";
		V.el("p", "lema", p, "Una carta puede cambiarlo todo.");
		niveles = V.el("div", "niveles", p);
		Game.idsNivelesIA().forEach(function(id) {
			var abierto = BASICO.nivelAbierto(id), datos = Game.NIVELES_IA[id];
			b = V.boton("nivel" + (id === elegido ? " elegido" : "") + (abierto ? "" : " cerrado"), niveles, undefined, function() {
				BASICO.guardarNivel(id);
				I.mostrarInicio();
			});
			b.disabled = !abierto;
			V.el("b", "", b, datos.nombre + (abierto ? "" : " (cerrado)"));
			V.el("span", "estrellas", b, Game.Progreso.estrellas(id) + " " + datos.etiqueta);
			V.el("span", "detalle-nivel", b, abierto ? (Game.Progreso.record(id, Game.Progreso.leer()) || datos.frase) : Game.Progreso.requisito(id));
		});
		info = V.el("p", "mazo", p, azar ? "Jugarás con un mazo al azar." : textoMazo());
		fila = V.el("div", "botones", p);
		mazo = V.boton("accion", fila, azar ? "Mazo: al azar" : "Mazo: el activo", function() {
			azar = !azar;
			guardar("azar", azar ? "1" : "0");
			V.texto(mazo, azar ? "Mazo: al azar" : "Mazo: el activo");
			V.texto(info, azar ? "Jugarás con un mazo al azar." : textoMazo());
		});
		sonido = V.boton("accion", fila, V.sonido ? "Sonido: sí" : "Sonido: no", function() {
			V.sonido = !V.sonido;
			guardar("sonido", V.sonido ? "1" : "0");
			if (BASICO.Sonido && BASICO.Sonido.activar) BASICO.Sonido.activar(V.sonido);
			V.texto(sonido, V.sonido ? "Sonido: sí" : "Sonido: no");
			V.sonar("BUTTON");
		});
		arte = V.boton("accion", fila, V.arte ? "Ilustraciones: sí" : "Ilustraciones: no", function() {
			V.ponerArte(!V.arte);
			guardar("ilustraciones", V.arte ? "1" : "0");
			V.texto(arte, V.arte ? "Ilustraciones: sí" : "Ilustraciones: no");
		});
		V.boton("accion", fila, "Pantalla completa", V.pantallaCompleta);
		fila = V.el("div", "botones", p);
		V.boton("accion oro jugar", fila, "Jugar", function() { I.jugar(); });
		salir = V.boton("accion", fila, "Volver al juego principal", function() { window.location.href = "../index.html"; });
		salir._volver = true;
		V.el("p", "version", p, "ver " + (Game.VERSION || ""));
	};

	I.jugar = function() {
		var s;
		V.cerrar();
		s = BASICO.Partida.crear({azar: azar, nivel: elegido, semilla: BASICO.semilla});
		BASICO.semilla = undefined;   // la de ?seed=N vale para la primera partida
		if (s.phase === "auction") I.mostrarSubasta();
		else V.abrir();
	};

	// ------------------------------------------------------------ subasta de inicio

	I.mostrarSubasta = function() {
		var s = BASICO.Partida.estado(), p, fila, max, ofrecer, aviso, rendir, seguro = false, cartas = [], marcas = [], avisos = BASICO.avisos || [];
		V.cerrar();
		marcadas = [];
		max = Engine.auctionMaxCards(s.rules, s.player.hand.length);
		p = V.el("div", "pantalla subasta", V.app);
		V.el("h2", "", p, "Subasta: ¿quién empieza?");
		V.el("p", "explica", p, "Ofrece en secreto de 0 a " + max + " cartas. Empieza quien ofrezca más y solo sus cartas ofrecidas van al Destierro, sin dar maná; las del otro vuelven a su mano. Si hay empate, decide un sorteo.");
		if (s.rules.BONUS_RETORNO)
			V.el("p", "explica", p, "¡Retorno!: si ganas la subasta y formas la primera línea, recuperas cartas en el orden en que las marcaste.");
		if (avisos.length) V.el("p", "aviso", p, avisos.join(" "));
		fila = V.el("div", "fila-subasta", p);
		s.player.hand.forEach(function(carta, i) {
			var hueco = V.el("div", "hueco", fila), c = V.crearCarta(hueco), marca = V.el("b", "orden oculta", hueco, "");
			V.pintarCarta(c, carta, Engine.PLAYER, V.efectivos(s, carta, 0), "");
			cartas.push(c); marcas.push(marca);
			hueco.addEventListener("click", V.toque(function() {
				if (BASICO.Partida.pensando() || BASICO.Partida.estado().phase !== "auction") return;
				var k = marcadas.indexOf(i);
				if (k >= 0) marcadas.splice(k, 1);
				else if (marcadas.length < max) marcadas.push(i);
				marcas.forEach(function(m, j) {
					var n = marcadas.indexOf(j);
					V.texto(m, n >= 0 ? n + 1 : "");
					V.clase(m, n >= 0 ? "orden" : "orden oculta");
				});
				V.texto(ofrecer, textoOfrecer());
			}), false);
		});
		function textoOfrecer() { return "Ofrecer " + marcadas.length + (marcadas.length === 1 ? " carta" : " cartas"); }
		aviso = V.el("p", "resultado", p, "");
		fila = V.el("div", "botones", p);
		ofrecer = V.boton("accion oro", fila, textoOfrecer(), function() {
			if (!BASICO.Partida.ofertar(marcadas)) return;
			ofrecer.disabled = true;
			V.texto(aviso, "El rival está pensando…");
		});
		rendir = V.boton("accion", fila, "Rendirse", function() {   // como en el juego principal: dejar la subasta cuenta como derrota
			if (seguro) { BASICO.Partida.rendirse(); return; }
			seguro = true;
			V.texto(rendir, "Toca otra vez para rendirte (cuenta como derrota)");
		});
		BASICO.Partida.alEventos = function(lista, estado, grupos) {
			var k, e = null;
			if (Engine.isOver(estado)) { V.cerrar(); V.abrir(grupos); return; }
			for (k = 0; k < lista.length; k++) if (lista[k].type === "auction") e = lista[k];
			if (!e) return;
			V.texto(aviso, "Tú ofreciste " + e.bids.player + " y el rival " + e.bids.opponent + (e.tie ? " (empate: sorteo)" : "") + ". " +
				(e.winner === Engine.PLAYER ? "Empiezas tú." : "Empieza el rival."));
			V.vaciar(fila);
			V.boton("accion oro", fila, "Empezar", function() { V.cerrar(); V.abrir(grupos); });
		};
		BASICO.Partida.alPensar = null;
	};

	// ------------------------------------------------------------ fin

	function motivo(s) {
		var perdio = s.loser === undefined ? undefined : s.loser, yo = perdio === Engine.PLAYER, r = s.loseReason;
		var sujeto = yo ? "Tú" : "El rival", gana = yo ? "El rival" : "Tú";
		if (perdio === undefined) return Engine.winner(s) === 0 ? "Los dos se quedaron sin vida." : (Engine.winner(s) > 0 ? "El rival se quedó sin vida." : "Te quedaste sin vida.");
		if (r === "nexos") return gana + (yo ? " conquistó" : " conquistaste") + " los cuatro Nexos.";
		if (r === "triada") return gana + (yo ? " completó" : " completaste") + " la Tríada.";
		var t = {
			mana: ["te quedaste", "se quedó", " sin maná al pagar"],
			deck: ["no pudiste", "no pudo", " robar: mazo vacío"],
			moves: ["te quedaste", "se quedó", " sin jugadas"],
			hand: ["te quedaste", "se quedó", " sin cartas en la mano"],
			cards: ["empezaste", "empezó", " el turno sin cartas"],
			rendicion: ["te rendiste", "se rindió", ""]
		}[r];
		return t ? sujeto + " " + t[yo ? 0 : 1] + t[2] + "." : "";
	}

	I.mostrarFin = function() {
		var s = BASICO.Partida.estado(), r = BASICO.Partida.resultado(), c = V.capaFin(), nivel = BASICO.Partida.nivel(), datos = Game.NIVELES_IA[nivel], g, b, rec;
		if (!c) return;
		g = Engine.winner(s);
		V.el("h2", "final " + (g > 0 ? "gana" : g < 0 ? "pierde" : "empata"), c, g > 0 ? "¡Victoria!" : g < 0 ? "Derrota" : "Empate");
		V.el("p", "mensaje", c, motivo(s));
		V.el("p", "frase", c, datos.nombre + ": «" + (g > 0 ? datos.alPerder : g < 0 ? datos.alGanar : "Tablas. Nos volveremos a ver.") + "»");
		((r && r.nuevos) || []).forEach(function(id) { V.el("p", "logro", c, "Logro: " + Game.Progreso.nombreLogro(id)); });
		if (r && r.desbloquea) V.el("p", "logro", c, "Nuevo rival desbloqueado: " + Game.NIVELES_IA[r.desbloquea].nombre);
		rec = Game.Progreso.record(nivel, Game.Progreso.leer());
		if (rec) V.el("p", "record", c, "Récord contra " + datos.nombre + ": " + rec);
		b = V.el("div", "botones", c);
		V.boton("accion oro", b, "Revancha", function() { I.jugar(); });
		V.boton("accion", b, "Inicio", function() { I.mostrarInicio(); });
		V.sonar(g > 0 ? "WIN" : "LOSE");
	};

	I.arrancar = function() {
		var m;
		V.app = document.getElementById("app");
		BASICO.preparar();
		azar = leer("azar") === "1";
		V.sonido = leer("sonido") === "1";
		V.ponerArte(leer("ilustraciones") !== "0");
		m = /[?&]seed=(\d+)/.exec((window.location && window.location.search) || "");
		BASICO.semilla = m ? +m[1] >>> 0 : undefined;
		I.mostrarInicio();
	};

	return I;
})();

if (document.getElementById("app")) BASICO.Inicio.arrancar();
