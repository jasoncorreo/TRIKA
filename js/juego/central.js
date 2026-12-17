"use strict";

/**
 * GUARDADO CENTRAL (16-dic-2026, decisión del usuario): cada partida terminada se envía sola a una hoja de cálculo de Google (tools/servidor/)
 * para verla después en Estadísticas desde cualquier equipo. No cambia ni retrasa la partida.
 * La cola es el propio historial: una partida PROPIA sin la marca `sub` está pendiente (1 = ya está en la hoja, 2 = no sirve). Así se reintenta
 * al terminar otra, al volver la conexión y al abrir el juego, y las que se guardaron antes de existir esto se suben una sola vez.
 * En red cada jugador envía la suya; la copia del rival que guarda el anfitrión no se envía. Los apodos nunca se envían.
 * Aquí no hay ninguna clave: la de lectura la escribe quien consulta y se recuerda en su navegador (`trika.central.clave`).
 */
Game.Central = {
	URL: "https://script.google.com/macros/s/AKfycbxQr0emAgQq97jh1myRjY6RGtTExvNj0hTX7ekWO-uu1ZSuflpQ4qG91In3EWm9fPDx/exec",   // dirección de la aplicación web de Google (tools/servidor/INSTRUCCIONES.md); vacía = apagado
	CLAVE: "trika.central.clave",
	LOTE: 20,              // partidas por envío (el servidor no admite más)
	LETRAS: 400000,        // caracteres por envío, como mucho
	ESPERA: 30000,         // ms sin respuesta = fallo
	REINTENTO: 60000,      // ms tras un fallo; se dobla en cada fallo seguido
	forzar: false,         // true = envía también desde localhost (pruebas)
	enviando: false,
	fallos: 0,
	_reloj: null,

	/** Desde localhost no se envía, para no mezclar las pruebas de desarrollo con las partidas reales. */
	activo: function() {
		var C = Game.Central, l = typeof window !== "undefined" && window.location;
		return !!C.URL && typeof fetch === "function" && (C.forzar || !l || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(l.hostname || ""));
	},

	/** El historial tal como está guardado (jugadas comprimidas, que es como viajan); null si no hay. */
	crudo: function() {
		try { var d = JSON.parse(window.localStorage.getItem(Game.Historial.CLAVE)); return d && Array.isArray(d.partidas) ? d : null; } catch (e) { return null; }
	},

	pendientes: function(d) {
		return d ? d.partidas.filter(function(p) { return Game.Historial.valida(p) && !p.sub && (!p.jugador || p.jugador === d.jugador); }) : [];
	},

	/** Copia para enviar: con el código de jugador y sin apodos ni lo que se puede deducir. */
	paquete: function(p, jugador) {
		var q = {}, k;
		for (k in p) if (!/^(apodo|apodoRival|sub|reglas)$/.test(k)) q[k] = p[k];
		q.jugador = jugador;
		q.jugadas = p.jugadas.map(Game.Historial.compacta);
		return q;
	},

	/** Anota el resultado del envío: marcas = {clave: 1 | 2}. Se vuelve a leer por si otra pestaña guardó algo entretanto. */
	marcar: function(marcas) {
		var C = Game.Central, d = C.crudo();
		if (!d) return false;
		d.partidas.forEach(function(p) { var m = marcas["_" + Game.Historial.clave(p, d.jugador)]; if (m) p.sub = m; });
		try { window.localStorage.setItem(Game.Historial.CLAVE, JSON.stringify(d)); return true; } catch (e) { return false; }
	},

	/** POST como texto: así el navegador no hace una consulta previa, que Google no responde. */
	pedir: function(datos) {
		var C = Game.Central, txt = JSON.stringify(datos), op = {method: "POST", body: txt, headers: {"Content-Type": "text/plain;charset=utf-8"}, credentials: "omit"};
		if (datos.accion === "guardar" && txt.length < 30000) op.keepalive = true;   // llega aunque se cierre la pestaña
		return new Promise(function(bien, mal) {
			var t = setTimeout(function() { mal(new Error("tiempo")); }, C.ESPERA);
			fetch(C.URL, op).then(function(r) { return r.json(); }).then(function(r) {
				clearTimeout(t);
				if (r && r.ok) bien(r); else mal(new Error((r && r.error) || "servidor"));
			}, function(e) { clearTimeout(t); mal(e); });
		});
	},

	/** Envía un lote de pendientes; si quedan más, sigue poco a poco. */
	enviar: function() {
		var C = Game.Central, H = Game.Historial, d, lote = [], claves = [], reglas = {}, marcas = {}, largo = 0, malas = 0;
		if (C.enviando || !C.activo() || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
		d = C.crudo();
		C.pendientes(d).some(function(p) {
			var q = C.paquete(p, d.jugador), n = JSON.stringify(q).length, r = d.reglas && d.reglas[p.rg], k = H.clave(p, d.jugador);
			if (!r || !H.limpiar(q, r)) { marcas["_" + k] = 2; malas++; return false; }   // de versiones viejas, sin lo necesario para repetirla
			if (lote.length && (lote.length >= C.LOTE || largo + n > C.LETRAS)) return true;
			lote.push(q); claves.push(k); reglas[p.rg] = r; largo += n;
			return false;
		});
		if (malas) C.marcar(marcas);
		if (!lote.length) return;
		C.enviando = true;
		C.pedir({accion: "guardar", partidas: lote, reglas: reglas}).then(function(r) {
			var m = {};
			(r.guardadas || []).concat(r.repetidas || []).forEach(function(k) { m["_" + k] = 1; });
			(r.rechazadas || []).forEach(function(i) { m["_" + claves[i]] = 2; });
			C.enviando = false;
			C.fallos = 0;
			if (Object.keys(m).length && C.marcar(m) && C.pendientes(C.crudo()).length) C.programar(2000);
		}).then(null, function() {
			C.enviando = false;
			C.fallos++;
			C.programar(Math.min(C.REINTENTO * Math.pow(2, C.fallos - 1), 3600000));
		});
	},
	programar: function(ms) {
		var C = Game.Central;
		if (!C.activo()) return;
		if (C._reloj) clearTimeout(C._reloj);
		C._reloj = setTimeout(function() { C._reloj = null; C.enviar(); }, ms);
	},

	// ---- consulta (pantalla Estadísticas)

	clave: function() { try { return window.localStorage.getItem(Game.Central.CLAVE) || ""; } catch (e) { return ""; } },
	fijarClave: function(v) {
		try { if (v) window.localStorage.setItem(Game.Central.CLAVE, v); else window.localStorage.removeItem(Game.Central.CLAVE); } catch (e) { /* sin almacenamiento: se pedirá otra vez */ }
	},

	/**
	 * Descarga todas las partidas por páginas. Vienen de fuera: cada una pasa por Game.Historial.limpiar.
	 * @param {string} clave; @param {function(number, number)=} avance  (leídas, total)
	 * @returns {Promise<{formato, jugador, reglas, partidas}>}  el mismo formato que «Guardar archivo»
	 */
	leer: function(clave, avance) {
		var C = Game.Central, H = Game.Historial, crudas = [], reglas = {};
		var pagina = function(desde) {
			return C.pedir({accion: "leer", clave: clave, desde: desde, cuantas: 300}).then(function(r) {
				var k;
				crudas = crudas.concat(r.partidas || []);
				for (k in (r.reglas || {})) reglas[k] = r.reglas[k];
				if (avance) avance(Math.min(r.siguiente, r.total), r.total);
				return r.siguiente > desde && r.siguiente < r.total ? pagina(r.siguiente) : null;
			});
		};
		return pagina(0).then(function() {
			var d = {formato: H.FORMATO, jugador: "TODOS", reglas: {}, partidas: []}, hay = {};
			crudas.forEach(function(x) {
				var r = x && reglas[x.rg], p = r ? H.limpiar(x, r) : null, k = p && "_" + H.clave(p);
				if (!p || hay[k]) return;
				hay[k] = true;
				d.partidas.push(p);
				d.reglas[p.rg] = H.limpiarReglas(r);
			});
			d.partidas.sort(function(a, b) { return a.fecha < b.fecha ? -1 : (a.fecha > b.fecha ? 1 : 0); });
			return d;
		});
	},

	setup: function() {
		var C = Game.Central;
		if (typeof window === "undefined" || !window.addEventListener) return;
		window.addEventListener("online", function() { C.fallos = 0; C.programar(3000); }, false);
		C.programar(6000);   // lo pendiente de otras veces, cuando el juego ya cargó
	}
};
