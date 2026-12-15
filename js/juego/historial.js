"use strict";

/**
 * HISTORIAL DE PARTIDAS (14-dic-2026, decisión del usuario): guarda en este navegador (localStorage «trika.historial») las últimas
 * MAX partidas para analizar cómo juega una persona. Solo observa: no cambia la partida ni su azar. No se envía a ningún sitio; el botón
 * «Guardar archivo» de la pantalla Historial lo descarga como JSON y tools/historial.js saca las estadísticas.
 * No se registran las lecciones de Aprender. «jugador» es un código al azar de este navegador (sin datos personales).
 */
Game.Historial = {
	CLAVE: "trika.historial",
	MAX: 200,
	FORMATO: 1,
	actual: null,       // partida en curso
	asistencia: false,  // true mientras F1 juega por la persona
	_desde: 0,

	leer: function() {
		try {
			var d = JSON.parse(window.localStorage.getItem(Game.Historial.CLAVE));
			if (d && d.partidas instanceof Array) return d;
		} catch (e) { /* sin almacenamiento o dañado: se empieza de nuevo */ }
		return {formato: Game.Historial.FORMATO, jugador: Math.random().toString(36).substring(2, 8).toUpperCase(), partidas: []};
	},

	escribir: function(d) {
		while (d.partidas.length > Game.Historial.MAX) d.partidas.shift();
		for (;;) {
			try { window.localStorage.setItem(Game.Historial.CLAVE, JSON.stringify(d)); return true; } catch (e) {
				if (!d.partidas.length || typeof window === "undefined" || !window.localStorage) return false;
				d.partidas.shift();   // sin espacio: se van las más antiguas
			}
		}
	},

	borrar: function() { try { window.localStorage.removeItem(Game.Historial.CLAVE); } catch (e) { /* nada */ } },

	color: function(dueno) { return dueno === Engine.PLAYER ? "azul" : "rojo"; },

	/** Empieza a anotar una partida recién creada. */
	empezar: function(state, modo) {
		var H = Game.Historial, ids = function(a) { return a.map(function(c) { return Number(c.id); }); }, reglas = {}, k;
		H.cerrar("sin terminar");
		H.actual = null;
		if (modo === "tutorial") return;
		for (k in Engine.DEFAULT_RULES)
			if (Game[k] !== undefined && JSON.stringify(Game[k]) !== JSON.stringify(Engine.DEFAULT_RULES[k])) reglas[k] = Game[k];
		var lado = function(s, d) { return {mano: ids(s.hand), mazo: ids(s.deck), set: d && d.set, propio: !!(d && d.fuente === "propio")}; };
		var ia = modo !== "red" && !!Game.settings.OPPONENT_AI;
		H._desde = Date.now();
		H.actual = {id: H._desde.toString(36) + "-" + state.seed.toString(36), fecha: new Date(H._desde).toISOString(), version: Game.VERSION, modo: modo,
			rival: ia ? Game.settings.AI_OPPONENT : (modo === "red" ? "red" : "persona"),
			local: modo === "red" ? H.color(Game.duenoLocal()) : (ia ? "azul" : "ambos"),
			pantalla: Game.vertical ? "vertical" : "horizontal", tactil: !!Game.tactil, semilla: state.seed, esquina: state.esquina, reglas: reglas,
			elementos: (state.elements || []).slice(), azul: lado(state.player, state.deckInfo && state.deckInfo.player),
			rojo: lado(state.opponent, state.deckInfo && state.deckInfo.opponent), subasta: null, inicia: null, jugadas: [], turnos: 0};
		H._accion = H._desde;
	},

	/** Datos de una acción antes de aplicarla (la carta sale de su sitio al aplicarla). */
	antes: function(state, accion) {
		if (!Game.Historial.actual) return null;
		var s = Engine.side(state, state.turn), c;
		if (accion.type === "play" || accion.type === "sacrifice") c = s.hand[accion.index];
		else if (accion.type === "exhume") c = s.graveyard[accion.index];
		return {turno: state.turn, carta: c ? Number(c.id) : undefined};
	},

	/** Anota una acción ya aplicada con sus eventos. */
	anotar: function(state, accion, eventos, previo) {
		var H = Game.Historial, p = H.actual, i, e;
		if (!p || !previo || (eventos.length && eventos[eventos.length - 1].type === "invalid")) return;
		var ahora = Date.now(), A = {play: "coloca", sacrifice: "sacrifica", exhume: "exhuma", rendirse: "se rinde", abandono: "abandona"}[accion.type];
		if (accion.type === "auction") {
			p.subasta = state.auction ? {azul: state.auction.player, rojo: state.auction.opponent, gana: H.color(state.auction.winner), empate: !!state.auction.tie} : null;
		} else if (A) {
			var quien = accion.player === undefined ? previo.turno : accion.player, rojoIA = p.modo !== "red" && quien === Engine.OPPONENT && Game.settings.OPPONENT_AI;
			p.jugadas.push({j: H.color(quien), a: A, c: previo.carta, p: accion.type === "play" ? accion.position : undefined,
				por: H.asistencia ? "f1" : (rojoIA ? "ia" : "humano"), ms: ahora - H._accion});
			if (accion.type === "play") p.turnos++;
		}
		// lo que la jugada consigue llega después (resolve / endTurn): se suma a la última colocación
		var u = null;
		for (i = p.jugadas.length - 1; i >= 0 && !u; i--) if (p.jugadas[i].a === "coloca") u = p.jugadas[i];
		for (i = 0; u && i < eventos.length; i++) {
			e = eventos[i];
			if (e.type === "capture") u.cap = (u.cap || 0) + 1;
			else if (e.type === "lines") { u.lin = (u.lin || 0) + e.lines.length; u.dan = (u.dan || 0) + (e.damage || 0); }
			else if (e.type === "bonus" && e.tipo !== "EXHUMAR") { u.bon = u.bon || {}; u.bon[e.tipo] = (u.bon[e.tipo] || 0) + e.cantidad; }
		}
		if (p.jugadas.length) {
			var x = p.jugadas[p.jugadas.length - 1];
			x.v = [Engine.life(state, Engine.PLAYER), Engine.life(state, Engine.OPPONENT)];
			x.m = [state.player.mana, state.opponent.mana];
		}
		if (state.phase !== "auction" && p.inicia === null) p.inicia = H.color(state.first);
		if (accion.type !== "resolve") H._accion = ahora;
		if (Engine.isOver(state)) {
			var w = Engine.winner(state);
			p.gana = w === 0 ? "empate" : (w > 0 ? "azul" : "rojo");
			H.cerrar(state.anulada ? "anulada" : (state.loseReason || "vida"));
			H.actual = null;
		}
	},

	/** Guarda la partida en curso con su motivo de final. Sin ninguna carta colocada no se guarda. */
	cerrar: function(motivo) {
		var H = Game.Historial, p = H.actual;
		if (!p || !p.jugadas.length) return false;
		p.motivo = motivo;
		p.segundos = Math.round((Date.now() - H._desde) / 1000);
		var d = H.leer();
		d.partidas = d.partidas.filter(function(x) { return x.id !== p.id; });
		d.partidas.push(p);
		return H.escribir(d);
	},

	/**
	 * Estadísticas de una lista de partidas, solo con lo que hizo una persona (sin la IA ni F1). Función pura: la usan la pantalla y
	 * tools/historial.js. Las victorias cuentan únicamente partidas contra la CPU terminadas y sin ayuda de F1.
	 */
	resumen: function(partidas) {
		var r = {partidas: partidas.length, sinTerminar: 0, conAyuda: 0, cpu: {n: 0, gana: 0, empata: 0, iniciando: [0, 0], respondiendo: [0, 0], porRival: {}, motivos: {}},
			turnos: 0, segundos: 0, jugadas: 0, msJugada: 0, capturas: 0, lineas: 0, danio: 0, sacrificios: 0, exhumados: 0, bonos: {}, casillas: [], primera: [], oferta: 0, ofertas: 0, terminadas: 0};
		var tiempos = [], i;
		for (i = 0; i < 16; i++) { r.casillas.push(0); r.primera.push(0); }
		partidas.forEach(function(p) {
			var f1 = p.jugadas.some(function(x) { return x.por === "f1"; }), vistas = {};
			if (f1) r.conAyuda++;
			if (!p.gana) r.sinTerminar++;
			else {
				r.terminadas++; r.turnos += p.turnos; r.segundos += p.segundos;
				if (p.local === "azul" && p.modo !== "red" && !f1) {
					var g = p.gana === "azul" ? 1 : 0, c = r.cpu, lado = p.inicia === "azul" ? c.iniciando : c.respondiendo, v = c.porRival[p.rival] = c.porRival[p.rival] || [0, 0];
					c.n++; c.gana += g; if (p.gana === "empate") c.empata++;
					lado[0] += g; lado[1]++; v[0] += g; v[1]++;
					var m = (g ? "gana: " : (p.gana === "empate" ? "empata: " : "pierde: ")) + p.motivo;
					c.motivos[m] = (c.motivos[m] || 0) + 1;
				}
			}
			if (p.subasta && p.local !== "rojo" && !f1) { r.ofertas++; r.oferta += p.subasta.azul; }
			p.jugadas.forEach(function(x) {
				if (x.por !== "humano" || (p.modo === "red" && x.j !== p.local)) return;
				if (x.a === "sacrifica") r.sacrificios++;
				else if (x.a === "exhuma") r.exhumados++;
				if (x.a !== "coloca") return;
				r.jugadas++; tiempos.push(x.ms); r.casillas[x.p]++;
				if (!vistas[x.j]) { vistas[x.j] = true; r.primera[x.p]++; }
				r.capturas += x.cap || 0; r.lineas += x.lin || 0; r.danio += x.dan || 0;
				for (var b in (x.bon || {})) r.bonos[b] = (r.bonos[b] || 0) + 1;
			});
		});
		tiempos.sort(function(a, b) { return a - b; });
		r.msJugada = tiempos.length ? tiempos[Math.floor(tiempos.length / 2)] : 0;   // mediana: una pausa larga no la mueve
		return r;
	},

	/** Nombre del archivo que se descarga. */
	nombreArchivo: function(d) { return "trika-historial-" + d.jugador + "-" + new Date().toISOString().substring(0, 10) + ".json"; },

	/** Descarga el historial como archivo JSON. */
	guardarArchivo: function() {
		var d = Game.Historial.leer(), url = URL.createObjectURL(new Blob([JSON.stringify(d)], {type: "application/json"})), a = document.createElement("a");
		a.href = url;
		a.download = Game.Historial.nombreArchivo(d);
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
	},

	/** Cuerpo HTML de la pantalla «Historial» (Game.Viewer, kind "historial"). */
	html: function() {
		var H = Game.Historial, d = H.leer(), r = H.resumen(d.partidas), c = r.cpu, esc = Game.Viewer.esc;
		var pct = function(a, n) { return n ? Math.round(100 * a / n) + " % (" + a + " de " + n + ")" : "—"; }, med = function(a, n) { return n ? (a / n).toFixed(1).replace(".", ",") : "—"; };
		var nota = '<p class="note">Las últimas ' + H.MAX + ' partidas de este navegador (sin las lecciones). No se envían a ningún sitio: pulsa «Guardar archivo» para compartirlas con quien analiza las pruebas. No contienen datos personales.</p>';
		if (!d.partidas.length) return nota + '<p class="empty">Aún no hay partidas guardadas</p>';
		var filas = [["Partidas guardadas", r.partidas + (r.sinTerminar ? " (" + r.sinTerminar + " sin terminar)" : "")], ["Ganadas a la CPU", pct(c.gana, c.n)],
			["Ganadas empezando", pct(c.iniciando[0], c.iniciando[1])], ["Ganadas respondiendo", pct(c.respondiendo[0], c.respondiendo[1])],
			["Turnos por partida (los dos)", med(r.turnos, r.terminadas)], ["Minutos por partida", med(r.segundos / 60, r.terminadas)],
			["Tiempo por jugada", r.jugadas ? (r.msJugada / 1000).toFixed(1).replace(".", ",") + " s" : "—"], ["Capturas por jugada", med(r.capturas, r.jugadas)]];
		var html = nota + '<table class="bonus-table">' + filas.map(function(f) { return '<tr><td>' + esc(f[0]) + '</td><td class="v">' + esc(f[1]) + '</td></tr>'; }).join("") + '</table><h3>Últimas partidas</h3><table class="bonus-table">';
		d.partidas.slice(-10).reverse().forEach(function(p) {
			var modo = {cpu: "CPU", local: "Dos jugadores", red: "En red", pruebas: "Pruebas"}[p.modo] || p.modo;
			html += '<tr><td>' + esc(new Date(p.fecha).toLocaleDateString("es")) + '</td><td>' + esc(modo) + '</td><td>' +
				esc(!p.gana ? "Sin terminar" : (p.gana === "empate" ? "Empate" : "Gana " + p.gana)) + '</td><td class="v">' + p.turnos + ' turnos</td></tr>';
		});
		return html + '</table><div class="acts"><button class="hist-guardar">Guardar archivo</button> <button class="hist-borrar">Borrar historial</button></div>';
	},

	/** Botones de la pantalla (la llama Game.Viewer.render). */
	conectar: function(box) {
		var g = box.querySelector(".hist-guardar"), b = box.querySelector(".hist-borrar");
		if (g) g.addEventListener("click", Game.Historial.guardarArchivo, false);
		if (b) b.addEventListener("click", function() {
			if (!window.confirm("¿Borrar todas las partidas guardadas en este navegador?")) return;
			Game.Historial.borrar();
			Game.Viewer.render();
		}, false);
	},

	setup: function() {   // al cerrar la página se guarda lo jugado hasta ahí
		if (typeof window !== "undefined" && window.addEventListener)
			window.addEventListener("pagehide", function() { Game.Historial.cerrar("sin terminar"); }, false);
	}
};
