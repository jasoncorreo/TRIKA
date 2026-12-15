"use strict";

/**
 * HISTORIAL DE PARTIDAS (14-dic-2026, decisión del usuario): guarda en este navegador (localStorage «trika.historial») las últimas
 * MAX partidas para analizar cómo juega una persona. Solo observa: no cambia la partida ni su azar, y graba sin ningún indicador.
 * PRUEBAS CON PERSONAS (15-dic-2026, decisión del usuario): los jugadores no ven esta pantalla; se abre desde el menú de opciones del modo
 * Pruebas o con Ctrl+Mayús+H. «Guardar archivo» la descarga como JSON y tools/historial.js saca las estadísticas. Solo sale del navegador
 * en las partidas en red: el invitado manda su registro de esa partida al anfitrión, que lo guarda junto al suyo con el mismo id.
 * Cada partida guarda lo necesario para repetirla con Engine.replay (Game.Historial.reproducir): versión, semilla, reglas completas (en
 * `reglas` del archivo, una vez por juego de reglas distinto; `rg` es su clave), mazos propios y todas las acciones del motor (`hist`).
 * En localStorage las jugadas van comprimidas en listas (`compacta`); `leer` las devuelve como objetos.
 * No se registran las lecciones de Aprender. «jugador» es un código al azar de este navegador (sin datos personales).
 */
Game.Historial = {
	CLAVE: "trika.historial",
	MAX: 1000,
	LIMITE: 4500000,    // caracteres: los navegadores dan ~5 millones para todo el juego (mazos y opciones incluidos)
	AVISO: 0.8,         // a partir de esta parte del límite (o de MAX) la pantalla avisa
	FORMATO: 1,
	actual: null,       // partida en curso
	asistencia: false,  // true mientras F1 juega por la persona
	_desde: 0,

	leer: function() {
		try {
			var d = JSON.parse(window.localStorage.getItem(Game.Historial.CLAVE));
			if (d && d.partidas instanceof Array) {
				d.reglas = d.reglas || {};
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
		if (x instanceof Array) return x;
		var a = [x.j === "azul" ? 1 : 0, H.ACCIONES.indexOf(x.a), n(x.c), n(x.p), H.QUIEN.indexOf(x.por), x.ms].concat(x.v || [null, null], x.m || [null, null], [n(x.cap), n(x.lin), n(x.dan), n(x.bon)]);
		while (a[a.length - 1] === null) a.pop();
		return a;
	},
	expandida: function(a) {
		if (!(a instanceof Array)) return a;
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

	/** Añade una partida (sustituye su copia anterior, salvo que aquella ya tuviera ganador y esta no). */
	agregar: function(p, reglas) {
		var H = Game.Historial, d = H.leer(), k = H.clave(p, d.jugador), vieja = d.partidas.filter(function(x) { return H.clave(x, d.jugador) === k; })[0];
		if (vieja && vieja.gana && !p.gana) return true;
		d.partidas = d.partidas.filter(function(x) { return x !== vieja; });
		d.partidas.push(p);
		if (p.rg) d.reglas[p.rg] = reglas;
		return H.escribir(d);
	},

	borrar: function() { try { window.localStorage.removeItem(Game.Historial.CLAVE); } catch (e) { /* nada */ } },

	color: function(dueno) { return dueno === Engine.PLAYER ? "azul" : "rojo"; },

	/** Empieza a anotar una partida recién creada. */
	empezar: function(state, modo, opciones) {
		var H = Game.Historial, ids = function(a) { return a.map(function(c) { return Number(c.id); }); }, reglas = {}, k;
		H.cerrar("sin terminar");
		H.actual = null; H.ultimo = null; H._previa = null;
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
		if (sesion) {   // reconexión: se reconstruye desde el principio; los tiempos y la fecha salen de lo que ya se había guardado
			var d = H.leer(), k = H.clave(H.actual, d.jugador);
			H._previa = d.partidas.filter(function(x) { return H.clave(x, d.jugador) === k; })[0] || null;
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
			p.gana = H.ganador(state);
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
		p.hist = H.codificar(H._state.history);
		H.ultimo = {partida: p, reglas: H._reglas};
		return H.agregar(p, H._reglas);
	},

	// ---- partidas en red

	/** INVITADO: su registro de la partida (terminada o como vaya) para el anfitrión; null si no hay. */
	registroRed: function() {
		var H = Game.Historial;
		if (H.actual) H.cerrar("sin terminar");
		if (!H.ultimo || H.ultimo.partida.modo !== "red") return null;
		var p = JSON.parse(H.texto({partidas: [H.ultimo.partida]})).partidas[0];
		p.jugador = H.leer().jugador;
		return {partida: p, reglas: H.ultimo.reglas};
	},

	/** ANFITRIÓN: guarda el registro del invitado con el mismo id que el suyo. Viene de fuera: se copia campo a campo y se descarta si no cuadra. */
	recibirRegistro: function(r, id) {
		var H = Game.Historial, x = r && r.partida, num = function(v) { v = Number(v); return isFinite(v) ? v : 0; }, txt = function(v) { return String(v).substring(0, 40); };
		var lista = function(a, max) { return a instanceof Array ? a.slice(0, max) : []; };
		if (!x || x.id !== id || x.local !== "rojo" || !/^[A-Z0-9]{1,8}$/.test(x.jugador) || !(x.jugadas instanceof Array) || !(x.hist instanceof Array) || x.jugadas.length > 1000 || x.hist.length > 2000) return false;
		var lado = function(s) { s = s || {}; return {mano: lista(s.mano, 20).map(num), mazo: lista(s.mazo, 500).map(num), set: s.set === undefined ? undefined : num(s.set), propio: !!s.propio}; };
		var ids = function(a) { return a instanceof Array ? lista(a, 500).map(num) : null; };
		var jugadas = x.jugadas.filter(function(j) { return j instanceof Array; }).map(function(j) {
			var b = {}, k;
			for (k in (j[13] || {})) if (/^[A-Z_0-9]{1,30}$/.test(k)) b[k] = num(j[13][k]);
			var y = H.expandida(j.slice(0, 13).map(function(v) { return v === null ? null : num(v); }));
			if (j[13]) y.bon = b;
			return y;
		});
		if (jugadas.some(function(y) { return !y.a || !y.por || (y.a === "coloca" && !(y.p >= 0 && y.p < 16)); })) return false;
		var reglas = {}, k;
		for (k in Engine.DEFAULT_RULES) if (r.reglas && r.reglas[k] !== undefined) reglas[k] = r.reglas[k];
		var s = x.subasta, color = function(v) { return v === "azul" || v === "rojo" ? v : undefined; };
		var p = {id: id, jugador: x.jugador, fecha: txt(x.fecha), version: txt(x.version), modo: "red", rival: "red", local: "rojo", pantalla: txt(x.pantalla), tactil: !!x.tactil,
			semilla: num(x.semilla), esquina: num(x.esquina), reglas: {}, rg: H.claveReglas(reglas), mazosIds: x.mazosIds ? {player: ids(x.mazosIds.player), opponent: ids(x.mazosIds.opponent)} : undefined,
			mazosFijos: x.mazosFijos ? true : undefined, elementos: lista(x.elementos, 16).map(num), azul: lado(x.azul), rojo: lado(x.rojo),
			subasta: s ? {azul: num(s.azul), rojo: num(s.rojo), gana: color(s.gana), empate: !!s.empate} : null, inicia: color(x.inicia) || null, jugadas: jugadas, turnos: num(x.turnos),
			gana: x.gana === "empate" ? "empate" : color(x.gana), motivo: txt(x.motivo), segundos: num(x.segundos), hist: x.hist};
		for (k in reglas) if (JSON.stringify(reglas[k]) !== JSON.stringify(Engine.DEFAULT_RULES[k])) p.reglas[k] = reglas[k];
		return H.agregar(p, reglas);
	},

	/**
	 * Estadísticas de una lista de partidas, solo con lo que hizo una persona (sin la IA ni F1). Función pura: la usan la pantalla y
	 * tools/historial.js. Las victorias cuentan únicamente partidas contra la CPU terminadas y sin ayuda de F1.
	 */
	resumen: function(partidas) {
		var r = {partidas: partidas.length, sinTerminar: 0, conAyuda: 0, cpu: {n: 0, gana: 0, empata: 0, iniciando: [0, 0], respondiendo: [0, 0], porRival: {}, motivos: {}},
			turnos: 0, segundos: 0, jugadas: 0, msJugada: 0, capturas: 0, lineas: 0, danio: 0, sacrificios: 0, exhumados: 0, bonos: {}, casillas: [], primera: [], oferta: 0, ofertas: 0, terminadas: 0};
		var tiempos = [], i, enRed = {};
		for (i = 0; i < 16; i++) { r.casillas.push(0); r.primera.push(0); }
		partidas.forEach(function(p) {
			var f1 = p.jugadas.some(function(x) { return x.por === "f1"; }), vistas = {};
			var copia = p.modo === "red" && enRed[p.id];   // la misma partida vista por el otro jugador: sus jugadas cuentan, la partida no se repite
			if (p.modo === "red") enRed[p.id] = true;
			if (copia) r.partidas--;
			if (f1) r.conAyuda++;
			if (copia) { /* ya contada */ }
			else if (!p.gana) r.sinTerminar++;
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
			if (p.subasta && !f1) { r.ofertas++; r.oferta += p.subasta[p.local === "rojo" ? "rojo" : "azul"]; }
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
	nombreArchivo: function(d) { return "historial_" + d.jugador + "_" + new Date().toISOString().substring(0, 10) + ".json"; },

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
		var nota = '<p class="note">Las últimas ' + H.MAX + ' partidas de este navegador (sin las lecciones). Pantalla oculta para los jugadores: modo Pruebas o Ctrl+Mayús+H. En red, el anfitrión guarda también la copia del invitado. «Guardar archivo» descarga un JSON para la carpeta historial/ del proyecto.</p>';
		var uso = Math.max(H.texto(d).length / H.LIMITE, d.partidas.length / H.MAX);
		nota += '<p class="note">Espacio usado: ' + Math.round(100 * uso) + ' %.</p>';
		if (uso >= H.AVISO)
			nota += '<p class="note hist-aviso"><b>Queda poco espacio:</b> guarda el archivo y borra el historial; si se llena, se van borrando solas las partidas más antiguas.</p>';
		if (d.perdidas)
			nota += '<p class="note hist-aviso"><b>Por falta de espacio se borraron ' + Number(d.perdidas) + ' partidas antiguas.</b></p>';
		if (!d.partidas.length) return nota + '<p class="empty">Aún no hay partidas guardadas</p>';
		var filas = [["Partidas guardadas", r.partidas + (r.sinTerminar ? " (" + r.sinTerminar + " sin terminar)" : "")], ["Ganadas a la CPU", pct(c.gana, c.n)],
			["Ganadas empezando", pct(c.iniciando[0], c.iniciando[1])], ["Ganadas respondiendo", pct(c.respondiendo[0], c.respondiendo[1])],
			["Turnos por partida (los dos)", med(r.turnos, r.terminadas)], ["Minutos por partida", med(r.segundos / 60, r.terminadas)],
			["Tiempo por jugada", r.jugadas ? (r.msJugada / 1000).toFixed(1).replace(".", ",") + " s" : "—"], ["Capturas por jugada", med(r.capturas, r.jugadas)]];
		var html = nota + '<table class="bonus-table">' + filas.map(function(f) { return '<tr><td>' + esc(f[0]) + '</td><td class="v">' + esc(f[1]) + '</td></tr>'; }).join("") + '</table><h3>Últimas partidas</h3><table class="bonus-table">';
		d.partidas.slice(-10).reverse().forEach(function(p) {
			var modo = {cpu: "CPU", local: "Dos jugadores", red: "En red", pruebas: "Pruebas"}[p.modo] || p.modo;
			if (p.jugador && p.jugador !== d.jugador) modo += " (copia del invitado)";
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
		if (typeof window === "undefined" || !window.addEventListener) return;
		window.addEventListener("pagehide", function() {
			Game.Historial.cerrar("sin terminar");
			var s = Game.Red && Game.Red.sesion;
			if (s && s.estado !== "terminada" && s.estado !== "cerrada") s.enviarRegistro();   // invitado que cierra la página: lo que alcance a salir
		}, false);
		window.addEventListener("keydown", function(e) {   // Ctrl+Mayús+H: pantalla oculta, en cualquier modo
			if (!e.ctrlKey || !e.shiftKey || e.keyCode !== 72) return;
			e.preventDefault(); e.stopPropagation();
			Game.Viewer.open("historial");
		}, true);
	}
};
