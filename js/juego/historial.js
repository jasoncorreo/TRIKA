"use strict";

/**
 * HISTORIAL DE PARTIDAS (14-dic-2026, decisión del usuario): guarda en este navegador (localStorage «trika.historial») las últimas
 * MAX partidas para analizar cómo juega una persona. Solo observa: no cambia la partida ni su azar, y graba sin ningún indicador.
 * SOLO PARTIDAS TERMINADAS (15-dic-2026, decisión del usuario): con ganador, empate o rendición (`valida`). Una partida reiniciada, abandonada
 * o con la conexión caída no se guarda. Los datos se ven en «Estadísticas» (js/interfaz/estadisticas_ui.js), detrás de la contraseña de
 * Pruebas. Al terminar, cada partida se envía a la hoja central (js/juego/central.js; `sub` marca las enviadas). En red, además, el invitado
 * manda su registro al anfitrión, que lo guarda junto al suyo con el mismo id.
 * Cada partida guarda lo necesario para repetirla con Engine.replay (Game.Historial.reproducir): versión, semilla, reglas completas (en
 * `reglas` del archivo, una vez por juego de reglas distinto; `rg` es su clave), mazos propios y todas las acciones del motor (`hist`).
 * En localStorage las jugadas van comprimidas en listas (`compacta`); `leer` las devuelve como objetos.
 * No se registran las lecciones de Aprender. «jugador» es un código al azar de este navegador; en red se guardan además el apodo de quien
 * anota la partida (`apodo`) y el de su rival (`apodoRival`), si los escribieron.
 */
Game.Historial = {
	CLAVE: "trika.historial",
	MAX: 1000,
	LIMITE: 4500000,    // caracteres: los navegadores dan ~5 millones para todo el juego (mazos y opciones incluidos)
	AVISO: 0.8,         // a partir de esta parte del límite (o de MAX) la pantalla avisa
	FORMATO: 1,
	actual: null,       // partida en curso
	asistencia: false,  // true mientras F1 juega por la persona
	CURSO: "trika.historial.curso",   // sessionStorage: la partida en red a medias al recargar la página (para conservar sus tiempos)
	_desde: 0,

	/** Solo sirven las partidas con resultado: ganador, empate o rendición. */
	valida: function(p) { return !!p && /^(azul|rojo|empate)$/.test(p.gana) && !/^(abandono|anulada|sin terminar)$/.test(p.motivo) && Array.isArray(p.jugadas) && p.jugadas.length > 0; },

	leer: function() {
		try {
			var d = JSON.parse(window.localStorage.getItem(Game.Historial.CLAVE));
			if (d && Array.isArray(d.partidas)) {
				d.reglas = d.reglas || {};
				d.partidas = d.partidas.filter(Game.Historial.valida);   // las de antes del 15-dic-2026 podían estar a medias
				d.partidas.forEach(function(p) { p.jugadas = p.jugadas.map(Game.Historial.expandida); });
				return d;
			}
		} catch (e) { /* sin almacenamiento o dañado: se empieza de nuevo */ }
		return {formato: Game.Historial.FORMATO, jugador: Math.random().toString(36).substring(2, 8).toUpperCase(), reglas: {}, partidas: []};
	},

	/** Una jugada como lista corta (para que quepan MAX partidas) y al revés. */
	ACCIONES: ["coloca", "sacrifica", "exhuma", "se rinde", "abandona"],
	QUIEN: ["humano", "ia", "f1"],
	compacta: function(x) {
		var H = Game.Historial, n = function(v) { return v === undefined ? null : v; };
		if (Array.isArray(x)) return x;
		var a = [x.j === "azul" ? 1 : 0, H.ACCIONES.indexOf(x.a), n(x.c), n(x.p), H.QUIEN.indexOf(x.por), x.ms].concat(x.v || [null, null], x.m || [null, null], [n(x.cap), n(x.lin), n(x.dan), n(x.bon)]);
		while (a[a.length - 1] === null) a.pop();
		return a;
	},
	expandida: function(a) {
		if (!Array.isArray(a)) return a;
		var H = Game.Historial, u = function(v) { return v === null ? undefined : v; };
		return {j: a[0] ? "azul" : "rojo", a: H.ACCIONES[a[1]], c: u(a[2]), p: u(a[3]), por: H.QUIEN[a[4]], ms: a[5], v: [u(a[6]), u(a[7])], m: [u(a[8]), u(a[9])],
			cap: u(a[10]), lin: u(a[11]), dan: u(a[12]), bon: u(a[13])};
	},

	/** Las acciones del motor en corto: "i.p" = colocar + resolver + fin de turno, "s2" = sacrificar, "x2" = exhumar; el resto, tal cual. */
	codificar: function(history) {
		var out = [], i, a, n, b, c;
		for (i = 0; i < history.length; i++) {
			a = history[i]; n = Object.keys(a).length; b = history[i + 1]; c = history[i + 2];
			if (a.type === "play" && n === 3 && b && b.type === "resolve" && c && c.type === "endTurn") { out.push(a.index + "." + a.position); i += 2; }
			else if (a.type === "sacrifice" && n === 2) out.push("s" + a.index);
			else if (a.type === "exhume" && n === 2) out.push("x" + a.index);
			else out.push(JSON.parse(JSON.stringify(a)));
		}
		return out;
	},
	decodificar: function(hist) {
		var out = [];
		hist.forEach(function(h) {
			if (typeof h !== "string") out.push(h);
			else if (h.charAt(0) === "s") out.push({type: "sacrifice", index: Number(h.substring(1))});
			else if (h.charAt(0) === "x") out.push({type: "exhume", index: Number(h.substring(1))});
			else {
				var ip = h.split(".");
				out.push({type: "play", index: Number(ip[0]), position: Number(ip[1])}, {type: "resolve"}, {type: "endTurn"});
			}
		});
		return out;
	},

	/** Todas las reglas en vigor (bonos incluidos) y la clave que las identifica. */
	reglasActivas: function() {
		var r = {}, k, v;
		for (k in Engine.DEFAULT_RULES) {
			v = Engine.rule(Game, k);
			if (typeof v !== "function") r[k] = v;
		}
		return JSON.parse(JSON.stringify(r));
	},
	claveReglas: function(r) {
		var t = JSON.stringify(r), a = 5381, b = 52711, i, c;
		for (i = 0; i < t.length; i++) { c = t.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
		return a.toString(36) + b.toString(36);
	},

	/**
	 * Repite una partida guardada con el motor y devuelve su estado final (Engine.replay). Vale con la misma versión del motor y del catálogo
	 * que la jugó (`version`) y si no se cambiaron las reglas a mitad (`reglasCambiadas`, solo en Pruebas).
	 * @param {Object} p  la partida; @param {Object} reglas  `reglas` del archivo; @param {Object} datos  {catalog, decks}
	 */
	reproducir: function(p, reglas, datos) {
		var o = {rules: reglas[p.rg], seed: p.semilla};
		if (p.mazosFijos) o.decks = datos.decks;
		else o.catalog = datos.catalog;
		if (p.mazosIds) { o.catalog = datos.catalog; o.mazosIds = p.mazosIds; }
		return Engine.replay(o, Game.Historial.decodificar(p.hist)).state;
	},
	ganador: function(state) {
		if (!Engine.isOver(state)) return undefined;
		var w = Engine.winner(state);
		return w === 0 ? "empate" : (w > 0 ? "azul" : "rojo");
	},

	escribir: function(d) {
		var H = Game.Historial, txt;
		while (d.partidas.length > H.MAX) d.partidas.shift();
		for (;;) {
			txt = H.texto(d);
			if (txt.length <= H.LIMITE) {
				try { window.localStorage.setItem(H.CLAVE, txt); return true; } catch (e) {
					if (typeof window === "undefined" || !window.localStorage) return false;
				}
			}
			if (!d.partidas.length) return false;
			var quita = Math.ceil(d.partidas.length / 50);   // sin espacio: se van las más antiguas
			d.partidas.splice(0, quita);
			d.perdidas = (d.perdidas || 0) + quita;
		}
	},

	/** Parte del espacio que ya se usa (0 a 1). */
	uso: function(d) { var H = Game.Historial; return Math.max(H.texto(d).length / H.LIMITE, d.partidas.length / H.MAX); },

	/** El texto que se guarda: jugadas comprimidas y solo las reglas que usa alguna partida. */
	texto: function(d) {
		var H = Game.Historial, usadas = {}, k, out = {};
		for (k in d) out[k] = d[k];
		out.partidas = d.partidas.map(function(p) {
			var q = {}, c;
			for (c in p) q[c] = p[c];
			q.jugadas = p.jugadas.map(H.compacta);
			if (p.rg && d.reglas && d.reglas[p.rg]) usadas[p.rg] = d.reglas[p.rg];
			return q;
		});
		out.reglas = usadas;
		return JSON.stringify(out);
	},

	/** Lo mismo que se guarda dos veces: mismo jugador, misma partida y mismo lado. */
	clave: function(p, jugador) { return (p.jugador || jugador) + "/" + p.id + "/" + p.local; },

	/** Añade una partida (sustituye su copia anterior). */
	agregar: function(p, reglas) {
		var H = Game.Historial, d = H.leer(), k = H.clave(p, d.jugador);
		d.partidas = d.partidas.filter(function(x) { return H.clave(x, d.jugador) !== k; });
		d.partidas.push(p);
		if (p.rg) d.reglas[p.rg] = reglas;
		return H.escribir(d);
	},

	borrar: function() { try { window.localStorage.removeItem(Game.Historial.CLAVE); } catch (e) { /* nada */ } },

	color: function(dueno) { return dueno === Engine.PLAYER ? "azul" : "rojo"; },

	/** Empieza a anotar una partida recién creada. */
	empezar: function(state, modo, opciones) {
		var H = Game.Historial, ids = function(a) { return a.map(function(c) { return Number(c.id); }); }, reglas = {}, k;
		H.actual = null; H.ultimo = null; H._previa = null;   // la anterior, si quedó a medias, se pierde
		if (modo === "tutorial") return;
		for (k in Engine.DEFAULT_RULES)
			if (Game[k] !== undefined && JSON.stringify(Game[k]) !== JSON.stringify(Engine.DEFAULT_RULES[k])) reglas[k] = Game[k];
		var lado = function(s, d) { return {mano: ids(s.hand), mazo: ids(s.deck), set: d && d.set, propio: !!(d && d.fuente === "propio")}; };
		var ia = modo !== "red" && !!Game.settings.OPPONENT_AI;
		H._desde = Date.now();
		H._state = state;
		H._reglas = H.reglasActivas();
		var sesion = modo === "red" && Game.Red && Game.Red.sesion, op = opciones || {}, ids2 = op.mazosIds;
		H.actual = {id: sesion ? Game.Red.idPartida(sesion) : H._desde.toString(36) + "-" + state.seed.toString(36), fecha: new Date(H._desde).toISOString(), version: Game.VERSION, modo: modo,
			rival: ia ? Game.settings.AI_OPPONENT : (modo === "red" ? "red" : "persona"),
			local: modo === "red" ? H.color(Game.duenoLocal()) : (ia ? "azul" : "ambos"),
			pantalla: Game.vertical ? "vertical" : "horizontal", tactil: !!Game.tactil, semilla: state.seed, esquina: state.esquina, reglas: reglas, rg: H.claveReglas(H._reglas),
			mazosIds: ids2 ? {player: ids2.player || null, opponent: ids2.opponent || null} : undefined, mazosFijos: op.catalog ? undefined : true,
			elementos: (state.elements || []).slice(), azul: lado(state.player, state.deckInfo && state.deckInfo.player),
			rojo: lado(state.opponent, state.deckInfo && state.deckInfo.opponent), subasta: null, inicia: null, jugadas: [], turnos: 0};
		H._accion = H._desde;
		if (sesion && Game.Red.apodoDe) {
			H.actual.apodo = Game.Red.apodoDe(Game.duenoLocal()) || undefined;
			H.actual.apodoRival = Game.Red.apodoDe(!Game.duenoLocal()) || undefined;
		}
		if (sesion) {   // reconexión: se reconstruye desde el principio; los tiempos y la fecha salen de lo que ya se había guardado
			try { H._previa = JSON.parse(window.sessionStorage.getItem(H.CURSO)); } catch (e) { /* sin almacenamiento */ }
			if (!H._previa || H._previa.id !== H.actual.id || H._previa.local !== H.actual.local) H._previa = null;
			if (H._previa) { H.actual.fecha = H._previa.fecha; H._desde -= 1000 * (H._previa.segundos || 0); }
		}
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
		if (!p.reglasCambiadas && H.claveReglas(H.reglasActivas()) !== p.rg) p.reglasCambiadas = true;   // interruptores tocados a mitad (Pruebas): no se puede repetir
		var ahora = Date.now(), A = {play: "coloca", sacrifice: "sacrifica", exhume: "exhuma", rendirse: "se rinde", abandono: "abandona"}[accion.type];
		if (accion.type === "auction") {
			p.subasta = state.auction ? {azul: state.auction.player, rojo: state.auction.opponent, gana: H.color(state.auction.winner), empate: !!state.auction.tie} : null;
		} else if (A) {
			var quien = accion.player === undefined ? previo.turno : accion.player, rojoIA = p.modo !== "red" && quien === Engine.OPPONENT && Game.settings.OPPONENT_AI;
			var antes = H._previa && H._previa.jugadas[p.jugadas.length], mismo = antes && antes.a === A && antes.c === previo.carta;
			p.jugadas.push({j: H.color(quien), a: A, c: previo.carta, p: accion.type === "play" ? accion.position : undefined,
				por: mismo ? antes.por : (H.asistencia ? "f1" : (rojoIA ? "ia" : "humano")), ms: mismo ? antes.ms : ahora - H._accion});
			if (accion.type === "play") p.turnos++;
		}
		// lo que la jugada consigue llega después (resolve / endTurn): se suma a la última colocación; lo de exhumar, a esa exhumación
		var u = null, suma = function(tipo, n) { u.bon = u.bon || {}; u.bon[tipo] = (u.bon[tipo] || 0) + n; };
		for (i = p.jugadas.length - 1; i >= 0 && !u; i--) if (p.jugadas[i].a === "coloca" || (accion.type === "exhume" && i === p.jugadas.length - 1)) u = p.jugadas[i];
		for (i = 0; u && i < eventos.length; i++) {
			e = eventos[i];
			if (e.type === "capture") u.cap = (u.cap || 0) + 1;
			else if (e.type === "lines") { u.lin = (u.lin || 0) + e.lines.length; u.dan = (u.dan || 0) + (e.damage || 0); }
			else if (e.type === "bonus" && e.tipo !== "EXHUMAR" && H.color(e.jugador) === u.j) suma(e.tipo, e.cantidad);
			else if (e.type === "multiplicador") e.tipos.forEach(function(t, n) { suma(t, Math.floor((e.extra + n) / e.tipos.length)); });   // RESILIENCIA, ULTRA: el maná de más, repartido sin perder ni inventar
			else if (e.type === "primerGolpe") suma("PRIMER_GOLPE", e.danio);   // este es daño, no maná
			else if (e.type === "retorno") suma("RETORNO", e.cartas.length);   // y este, cartas recuperadas
		}
		if (p.jugadas.length) {
			var x = p.jugadas[p.jugadas.length - 1];
			x.v = [Engine.life(state, Engine.PLAYER), Engine.life(state, Engine.OPPONENT)];
			x.m = [state.player.mana, state.opponent.mana];
		}
		if (state.phase !== "auction" && p.inicia === null) p.inicia = H.color(state.first);
		if (accion.type !== "resolve") H._accion = ahora;
		if (Engine.isOver(state)) {
			p.gana = H.ganador(state);
			H.cerrar(state.anulada ? "anulada" : (state.loseReason || "vida"));
			H.actual = null;
		}
	},

	/** Guarda la partida que acaba de terminar, si sirve (`valida`). */
	cerrar: function(motivo) {
		var H = Game.Historial, p = H.actual;
		try { window.sessionStorage.removeItem(H.CURSO); } catch (e) { /* sin almacenamiento */ }
		if (!p) return false;
		p.motivo = motivo;
		if (!H.valida(p)) return false;
		p.segundos = Math.round((Date.now() - H._desde) / 1000);
		p.hist = H.codificar(H._state.history);
		H.ultimo = {partida: p, reglas: H._reglas};
		var bien = H.agregar(p, H._reglas);
		if (bien && Game.Central) Game.Central.programar(1500);   // se envía sola (js/juego/central.js)
		return bien;
	},

	// ---- partidas en red

	/** INVITADO: su registro de la partida recién terminada para el anfitrión; null si no hay. */
	registroRed: function() {
		var H = Game.Historial;
		if (!H.ultimo || H.ultimo.partida.modo !== "red") return null;
		var p = JSON.parse(H.texto({partidas: [H.ultimo.partida]})).partidas[0];
		p.jugador = H.leer().jugador;
		return {partida: p, reglas: H.ultimo.reglas};
	},

	/** ANFITRIÓN: guarda el registro del invitado con el mismo id que el suyo; se descarta si no cuadra. */
	recibirRegistro: function(r, id) {
		var H = Game.Historial, x = r && r.partida, p;
		if (!x || x.id !== id || x.local !== "rojo" || x.modo !== "red" || !x.jugador) return false;
		p = H.limpiar(x, r.reglas);
		return !!p && H.agregar(p, H.limpiarReglas(r.reglas));
	},

	/**
	 * Suma las partidas de un archivo guardado por otra persona, sin repetir las que ya están.
	 * @returns {{nuevas: number, repetidas: number, descartadas: number, guardado: boolean}}
	 */
	importar: function(a) {
		var H = Game.Historial, d = H.leer(), hay = {}, r = {nuevas: 0, repetidas: 0, descartadas: 0, guardado: true}, dueno = /^[A-Z0-9]{1,8}$/.test(a.jugador) ? a.jugador : null;
		d.partidas.forEach(function(p) { hay["_" + H.clave(p, d.jugador)] = true; });
		a.partidas.forEach(function(x) {
			var reglas = x && a.reglas && a.reglas[x.rg], p = x ? H.limpiar(x, reglas, dueno) : null, k;
			if (!p) { r.descartadas++; return; }
			k = "_" + H.clave(p, d.jugador);
			if (hay[k]) { r.repetidas++; return; }
			hay[k] = true;
			d.partidas.push(p);
			d.reglas[p.rg] = H.limpiarReglas(reglas);
			r.nuevas++;
		});
		d.partidas.sort(function(p, q) { return p.fecha < q.fecha ? -1 : (p.fecha > q.fecha ? 1 : 0); });
		if (r.nuevas) r.guardado = H.escribir(d);
		return r;
	},

	limpiarReglas: function(r) {
		var out = {}, k;
		for (k in Engine.DEFAULT_RULES) if (r && r[k] !== undefined) out[k] = r[k];
		return out;
	},

	/** Copia campo a campo una partida que viene de fuera (otro navegador o un archivo); null si no cuadra o no está terminada. */
	limpiar: function(x, reglasDe, dueno) {
		var H = Game.Historial, num = function(v) { v = Number(v); return isFinite(v) ? v : 0; }, txt = function(v) { return v === undefined || v === null ? "" : String(v).substring(0, 40); };
		var lista = function(a, max) { return Array.isArray(a) ? a.slice(0, max) : []; }, jugador = x.jugador || dueno;
		if (!H.valida(x) || !/^[A-Z0-9]{1,8}$/.test(jugador) || !/^[a-zA-Z0-9-]{1,60}$/.test(x.id) || !/^(azul|rojo|ambos)$/.test(x.local) || !/^(cpu|local|red|pruebas)$/.test(x.modo) ||
			!/^(azul|rojo)$/.test(x.inicia) || !Array.isArray(x.hist) || x.jugadas.length > 1000 || x.hist.length > 2000) return null;
		var lado = function(s) { s = s || {}; return {mano: lista(s.mano, 20).map(num), mazo: lista(s.mazo, 500).map(num), set: s.set === undefined || s.set === null ? undefined : num(s.set), propio: !!s.propio}; };
		var ids = function(a) { return Array.isArray(a) ? lista(a, 500).map(num) : null; };
		var jugadas = x.jugadas.filter(function(j) { return !!j && typeof j === "object"; }).map(H.compacta).map(function(j) {
			var b = {}, k;
			for (k in (j[13] || {})) if (/^[A-Z_0-9]{1,30}$/.test(k)) b[k] = num(j[13][k]);
			var y = H.expandida(j.slice(0, 13).map(function(v) { return v === null || v === undefined ? null : num(v); }));
			if (j[13]) y.bon = b;
			return y;
		});
		if (!jugadas.length || jugadas.some(function(y) { return !y.a || !y.por || (y.a === "coloca" && !(y.p >= 0 && y.p < 16 && y.p === Math.floor(y.p))); })) return null;
		var reglas = H.limpiarReglas(reglasDe), k, s = x.subasta, color = function(v) { return v === "azul" || v === "rojo" ? v : undefined; };
		var apodo = function(v) { return (Game.Red && Game.Red.limpiarApodo ? Game.Red.limpiarApodo(v) : txt(v).substring(0, 16)) || undefined; };
		var p = {id: x.id, jugador: jugador, apodo: apodo(x.apodo), apodoRival: apodo(x.apodoRival), fecha: txt(x.fecha), version: txt(x.version), modo: x.modo, rival: txt(x.rival), local: x.local, pantalla: txt(x.pantalla), tactil: !!x.tactil,
			semilla: num(x.semilla), esquina: num(x.esquina), reglas: {}, rg: H.claveReglas(reglas), mazosIds: x.mazosIds ? {player: ids(x.mazosIds.player), opponent: ids(x.mazosIds.opponent)} : undefined,
			mazosFijos: x.mazosFijos ? true : undefined, reglasCambiadas: x.reglasCambiadas ? true : undefined, elementos: lista(x.elementos, 16).map(num), azul: lado(x.azul), rojo: lado(x.rojo),
			subasta: s ? {azul: num(s.azul), rojo: num(s.rojo), gana: color(s.gana), empate: !!s.empate} : null, inicia: x.inicia, jugadas: jugadas, turnos: num(x.turnos),
			gana: x.gana, motivo: txt(x.motivo), segundos: num(x.segundos), hist: x.hist};
		for (k in reglas) if (JSON.stringify(reglas[k]) !== JSON.stringify(Engine.DEFAULT_RULES[k])) p.reglas[k] = reglas[k];
		return p;
	},

	/** Nombre del archivo que se descarga. */
	nombreArchivo: function(d) { return "historial_" + d.jugador + "_" + new Date().toISOString().substring(0, 10) + ".json"; },

	/** Descarga el historial (o `datos`, los de la hoja central) como archivo JSON. */
	guardarArchivo: function(datos) {
		var d = datos || Game.Historial.leer(), url = URL.createObjectURL(new Blob([JSON.stringify(d)], {type: "application/json"})), a = document.createElement("a");
		a.href = url;
		a.download = Game.Historial.nombreArchivo(d);
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
	},

	setup: function() {
		if (typeof window === "undefined" || !window.addEventListener) return;
		window.addEventListener("pagehide", function() {   // al recargar en plena partida en red se reconstruye entera: aquí se guardan sus tiempos
			var H = Game.Historial, p = H.actual;
			if (!p || p.modo !== "red" || !p.jugadas.length) return;
			try {
				window.sessionStorage.setItem(H.CURSO, JSON.stringify({id: p.id, local: p.local, fecha: p.fecha, segundos: Math.round((Date.now() - H._desde) / 1000),
					jugadas: p.jugadas.map(function(x) { return {a: x.a, c: x.c, por: x.por, ms: x.ms}; })}));
			} catch (e) { /* sin almacenamiento */ }
		}, false);
	}
};
