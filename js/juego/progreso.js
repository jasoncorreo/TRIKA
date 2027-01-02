"use strict";

/**
 * PROGRESIÓN CONTRA LA CPU (Fase 3, 17-dic-2026): récord por nivel, desbloqueo de rivales y logros. Todo en localStorage:
 *   trika.progreso       {victorias: {NIVEL: n}, derrotas: {...}, empates: {...}, logros: {id: fecha en ms}}
 *   trika.desbloquearTodo "1" = interruptor del Banco de pruebas: todos los niveles abiertos (no toca el récord)
 * Desbloqueo (Yei, 1-ene-2027): uno a uno y en orden. Solo el primero está abierto; cada uno de los siguientes, al ganar una vez al anterior.
 * Las funciones con el progreso como argumento son puras (las usan las pruebas); las demás leen y guardan.
 */
Game.Progreso = {
	CLAVE: "trika.progreso",
	CLAVE_TODO: "trika.desbloquearTodo",
	PAUSA_MAX: 45,   // segundos entre dos acciones que cuentan como juego (retos con tiempo de Aventura)

	LOGROS: [
		{id: "primera", nombre: "Primera victoria", desc: "Gana una partida contra la CPU."},
		{id: "cadaNivel", nombre: "Venciste a cada nivel", desc: "Gana al menos una vez a cada nivel de la CPU."},
		{id: "sinSacrificar", nombre: "Ganaste sin sacrificar", desc: "Gana sin sacrificar ni exhumar ninguna carta."},
		{id: "remontada", nombre: "Remontada desde 5 de vida", desc: "Gana después de haber bajado a 5 de vida o menos."},
		{id: "tutorial", nombre: "Terminaste el tutorial", desc: "Completa todas las lecciones de Aprende TRIKA."}
	],

	partida: null,   // la partida contra la CPU en curso: {nivel, sacrificios, vidaMin, resultado}

	vacio: function() { return {victorias: {}, derrotas: {}, empates: {}, logros: {}}; },

	/** Progreso guardado, validado campo a campo (lo dañado o desconocido se ignora). */
	leer: function() {
		var P = Game.Progreso, v = P.vacio(), r = null;
		try { r = JSON.parse(window.localStorage.getItem(P.CLAVE) || "null"); } catch (e) { r = null; }
		return P.limpiar(r, v);
	},
	limpiar: function(r, v) {
		v = v || Game.Progreso.vacio();
		if (!r || typeof r !== "object") return v;
		["victorias", "derrotas", "empates"].forEach(function(k) {
			var o = r[k], n;
			if (!o || typeof o !== "object") return;
			for (n in o) if (Game.NIVELES_IA[n] && typeof o[n] === "number" && o[n] >= 0 && o[n] === Math.floor(o[n])) v[k][n] = o[n];
		});
		if (r.logros && typeof r.logros === "object")
			Game.Progreso.LOGROS.forEach(function(l) { if (typeof r.logros[l.id] === "number") v.logros[l.id] = r.logros[l.id]; });
		return v;
	},
	guardar: function(v) {
		try { window.localStorage.setItem(Game.Progreso.CLAVE, JSON.stringify(v)); } catch (e) { /* sin almacenamiento: solo esta sesión */ }
	},

	/** Interruptor de Pruebas: todos los niveles abiertos. */
	todo: function() {
		try { return window.localStorage.getItem(Game.Progreso.CLAVE_TODO) === "1"; } catch (e) { return false; }
	},
	alternarTodo: function() {
		var on = !Game.Progreso.todo();
		try { if (on) window.localStorage.setItem(Game.Progreso.CLAVE_TODO, "1"); else window.localStorage.removeItem(Game.Progreso.CLAVE_TODO); } catch (e) { /* nada */ }
		return on;
	},

	/** ¿Se puede jugar contra este nivel? (v: progreso; todo: interruptor de Pruebas). Quien ya ganó a uno más alto, de antes de que hubiera orden, conserva abiertos los de debajo. */
	desbloqueado: function(nivel, v, todo) {
		var ids = Game.idsNivelesIA(), i = ids.indexOf(nivel);
		if (i < 0) return false;
		return !i || !!todo || ids.slice(i - 1).some(function(n) { return (v.victorias[n] || 0) > 0; });
	},
	/** Texto del candado: «Gana a Guardián para desbloquearlo». */
	requisito: function(nivel) {
		var ids = Game.idsNivelesIA(), i = ids.indexOf(nivel);
		return i > 0 ? "Gana a " + Game.NIVELES_IA[ids[i - 1]].nombre + " para desbloquearlo" : "";
	},
	/** Récord contra un nivel: «2 V · 1 D» (con empates, «· 1 E»); "" sin partidas. */
	record: function(nivel, v) {
		var g = v.victorias[nivel] || 0, p = v.derrotas[nivel] || 0, e = v.empates[nivel] || 0;
		if (!g && !p && !e) return "";
		return g + " V · " + p + " D" + (e ? " · " + e + " E" : "");
	},
	/** Estrellas de dificultad: tantas llenas como su puesto en la escalera (★★☆☆). */
	estrellas: function(nivel) {
		var ids = Game.idsNivelesIA(), i = ids.indexOf(nivel), s = "", k;
		for (k = 0; k < ids.length; k++) s += k <= i ? "★" : "☆";
		return s;
	},
	/** Las mismas estrellas en HTML: las vacías, apagadas (clase «nv-vacia»). */
	estrellasHtml: function(nivel) {
		var s = Game.Progreso.estrellas(nivel), k = s.indexOf("☆");
		return k < 0 ? s : s.slice(0, k) + "<i class=\"nv-vacia\">" + s.slice(k) + "</i>";
	},
	nombreLogro: function(id) {
		var l = Game.Progreso.LOGROS.filter(function(x) { return x.id === id; })[0];
		return l ? l.nombre : id;
	},

	/**
	 * Apunta una partida terminada (pura sobre `v`). r = {nivel, ganador: 1 | -1 | 0, sacrificios, vidaMin}; `ahora` = fecha de los logros.
	 * @return {{nuevos: string[], desbloquea: string|null}} logros conseguidos ahora y el nivel que se abre con esta victoria
	 */
	registrar: function(v, r, ahora) {
		var P = Game.Progreso, ids = Game.idsNivelesIA(), nuevos = [], desbloquea = null, i;
		if (!Game.NIVELES_IA[r.nivel]) return {nuevos: nuevos, desbloquea: null};
		var antes = {};
		for (i = 0; i < ids.length; i++) antes[ids[i]] = P.desbloqueado(ids[i], v, false);
		var k = r.ganador > 0 ? "victorias" : (r.ganador < 0 ? "derrotas" : "empates");
		v[k][r.nivel] = (v[k][r.nivel] || 0) + 1;
		function logro(id) { if (v.logros[id] === undefined) { v.logros[id] = ahora || 0; nuevos.push(id); } }
		if (r.ganador > 0) {
			logro("primera");
			if (ids.every(function(n) { return (v.victorias[n] || 0) > 0; })) logro("cadaNivel");
			if (!r.sacrificios) logro("sinSacrificar");
			if (typeof r.vidaMin === "number" && r.vidaMin <= 5) logro("remontada");
			for (i = 0; i < ids.length; i++) if (!antes[ids[i]] && P.desbloqueado(ids[i], v, false)) desbloquea = ids[i];
		}
		return {nuevos: nuevos, desbloquea: desbloquea};
	},

	/** Logro suelto (p. ej. «Terminaste el tutorial»). @return {boolean} true si es nuevo */
	conseguir: function(id) {
		var P = Game.Progreso, v = P.leer();
		if (v.logros[id] !== undefined || !P.LOGROS.some(function(l) { return l.id === id; })) return false;
		v.logros[id] = Date.now();
		P.guardar(v);
		return true;
	},

	/** Borra el récord, los logros, el progreso de Aprende TRIKA, el recorrido de Aventura y el Álbum. Con ello se cierran también los niveles que abrió el interruptor del Banco de pruebas (Yei, 1-ene-2027). No toca los mazos ni las opciones. */
	borrar: function() {
		try {
			window.localStorage.removeItem(Game.Progreso.CLAVE);
			window.localStorage.removeItem(Game.Progreso.CLAVE_TODO);
			if (Game.Tutorial && Game.Tutorial.CLAVE) window.localStorage.removeItem(Game.Tutorial.CLAVE);
		} catch (e) { /* nada */ }
		if (Game.Aventura) Game.Aventura.borrar();
		if (Game.Album) Game.Album.borrar();
		if (Game.Mazos && Game.Mazos.borrarTodos) Game.Mazos.borrarTodos();   // salen del Álbum: sin él no queda con qué jugarlos
		Game.Progreso.partida = null;
	},
	/** «Borrar progreso» de Opciones (pantalla de título): pide confirmación DOS veces (decisión del usuario, 25-dic-2026). */
	pedirBorrar: function() {
		var pruebas = Game.Banco && Game.Banco.activo();
		if (typeof window === "undefined" || typeof window.confirm !== "function") return false;
		if (!window.confirm("Se borrarán tu récord contra la CPU, los rivales desbloqueados, los logros, las lecciones de Aprende TRIKA, tu recorrido de la Historia tu Álbum de cartas y los mazos que armaste con él." + (pruebas ? "\nTambién los datos del Banco de pruebas y la partida que tenías apartada." : "") + "\nSe conservan tus opciones.\n¿Borrar el progreso?")) return false;
		if (!window.confirm("Última comprobación: esto NO se puede deshacer.\n¿Borrar todo tu progreso para siempre?")) return false;
		Game.Progreso.borrar();
		if (pruebas) try { window.localStorage.removeItem(Game.Banco.CLAVE); } catch (e) { /* nada */ }   // si no, «Volver a mi partida» traería de vuelta lo borrado
		if (Game.Titulo && Game.Titulo.rellenarNiveles) Game.Titulo.rellenarNiveles();
		return true;
	},

	// ---------------------------------------------------------------- partida en curso (main.js)

	/** main.js, al crear una partida contra la CPU. `lugar` = el del mapa de Aventura: esa partida no cuenta para el récord de Versus. */
	empezar: function(nivel, state) {
		Game.Progreso.partida = {nivel: nivel, sacrificios: 0, exhumaciones: 0, turnos: 0, activos: 0, ultimo: 0, vidaMin: state ? Engine.life(state, Engine.PLAYER) : 20, resultado: null, id: Game.Aventura && Game.Aventura.actual ? Date.now().toString(36) + "-" + Math.floor(Math.random() * 1e9).toString(36) : "",   // id del duelo de Aventura: no se cobra dos veces
			lugar: (Game.Aventura && Game.Aventura.actual) || null, rival: (Game.Aventura && Game.Aventura.rival) || ""};
	},
	/** main.js, tras cada acción: cuenta sacrificios y la vida más baja del jugador; al terminar, apunta la partida una vez. */
	alEventos: function(eventos, state) {
		var P = Game.Progreso, p = P.partida, ahora = Date.now(), i;
		if (!p || p.resultado || Game.modo !== "cpu") return null;
		if (p.ultimo) p.activos += Math.max(0, Math.min(P.PAUSA_MAX, (ahora - p.ultimo) / 1000));   // segundos de juego: dejar la partida abierta no cuenta
		p.ultimo = ahora;
		for (i = 0; i < eventos.length; i++) {
			if (eventos[i].owner !== Engine.PLAYER) continue;
			if (eventos[i].type === "sacrifice") { p.sacrificios++; if (eventos[i].exhume) p.exhumaciones++; }
			else if (eventos[i].type === "place") p.turnos++;
		}
		p.vidaMin = Math.min(p.vidaMin, Engine.life(state, Engine.PLAYER));
		if (!Engine.isOver(state)) return null;
		var v = P.leer(), ganador = Engine.winner(state);
		if (p.lugar) return (p.resultado = Game.Aventura.alTerminar({id: p.id, nodo: p.lugar, npc: p.rival, ganador: ganador, motivo: state.loseReason || "vida", turnosPropios: p.turnos,
			segundosActivos: Math.round(p.activos), vidaFinal: Engine.life(state, Engine.PLAYER), exhumaciones: p.exhumaciones}));
		p.resultado = P.registrar(v, {nivel: p.nivel, ganador: ganador, sacrificios: p.sacrificios, vidaMin: p.vidaMin}, Date.now());
		p.resultado.ganador = ganador;
		P.guardar(v);
		return p.resultado;
	}
};
