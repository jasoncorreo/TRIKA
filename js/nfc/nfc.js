"use strict";

/**
 * Cartas físicas por NFC (fase 1): interpreta la etiqueta y maneja el plugin @capgo/capacitor-nfc del APK. Sin DOM (la pantalla es js/interfaz/nfc_ui.js).
 * Capa opcional: en el navegador no hay window.Capacitor, `complemento()` devuelve null y nada se activa.
 * Formato de la etiqueta: un registro NDEF de texto `TRIKA:645` o `TRIKA1:0645` (APP «TRIKA Lector»).
 */
Game.Nfc = {
	MAX_ID: 10000,
	REPETICION_MS: 1500,     // la misma etiqueta antes de este tiempo no se vuelve a atender
	ESPERA_VACIA_MS: 300,    // un evento sin mensaje espera un poco: el 'ndef' de la misma etiqueta puede llegar justo después
	disponible: false,

	ahora: function() { return Date.now(); },                                  // reloj y temporizador inyectables (pruebas)
	esperar: function(fn, ms) { return setTimeout(fn, ms); },
	cancelarEspera: function(t) { clearTimeout(t); },

	_sesion: null,
	_cola: null,             // arranques y paradas del escaneo, en orden
	_ultima: null,           // última etiqueta atendida: {clave, hora, contenido}
	_pendiente: null,        // lectura vacía aún sin avisar
	_detectado: false,
	_esperando: null,        // quienes esperan a que termine la detección

	// ---------------------------------------------------------------- contenido (puro)

	/** `TRIKA:645` o `TRIKA1:0645` -> 645; cualquier otra cosa -> null. */
	interpretar: function(texto) {
		var m = (typeof texto === "string") ? /^\s*TRIKA1?:(\d+)\s*$/.exec(texto) : null, id = m ? parseInt(m[1], 10) : 0;
		return (id >= 1 && id <= Game.Nfc.MAX_ID) ? id : null;
	},

	/** Texto de un registro NDEF de texto (tnf 1, tipo "T"), en UTF-8 o UTF-16; null si no lo es o está mal formado. */
	textoDeRegistro: function(reg) {
		if (!reg || reg.tnf !== 1 || !reg.type || reg.type.length !== 1 || (reg.type[0] & 255) !== 0x54 || !reg.payload || !reg.payload.length) return null;
		var p = [], i;
		for (i = 0; i < reg.payload.length; i++) p.push(reg.payload[i] & 255);
		var inicio = 1 + (p[0] & 0x3F);
		if (inicio > p.length) return null;
		return (p[0] & 0x80) ? Game.Nfc._utf16(p.slice(inicio)) : Game.Nfc._utf8(p.slice(inicio));
	},

	_utf8: function(b) {
		var s = "", i = 0, c, n, k, min;
		while (i < b.length) {
			c = b[i++];
			if (c < 0x80) { n = 0; min = 0; }
			else if ((c & 0xE0) === 0xC0) { n = 1; min = 0x80; c &= 0x1F; }
			else if ((c & 0xF0) === 0xE0) { n = 2; min = 0x800; c &= 0x0F; }
			else if ((c & 0xF8) === 0xF0) { n = 3; min = 0x10000; c &= 0x07; }
			else return null;
			for (k = 0; k < n; k++) {
				if (i >= b.length || (b[i] & 0xC0) !== 0x80) return null;
				c = (c << 6) | (b[i++] & 0x3F);
			}
			if (c < min || c > 0x10FFFF) return null;
			if (c > 0xFFFF) {
				c -= 0x10000;
				s += String.fromCharCode(0xD800 + (c >> 10), 0xDC00 + (c & 0x3FF));
			} else s += String.fromCharCode(c);
		}
		return s;
	},

	/** UTF-16 con marca de orden opcional (sin ella, big-endian, como pide NDEF). */
	_utf16: function(b) {
		if (b.length % 2) return null;
		var le = b[0] === 0xFF && b[1] === 0xFE, i = (le || (b[0] === 0xFE && b[1] === 0xFF)) ? 2 : 0, s = "";
		for (; i < b.length; i += 2)
			s += String.fromCharCode(le ? (b[i + 1] << 8) | b[i] : (b[i] << 8) | b[i + 1]);
		return s;
	},

	/** Carta del catálogo local (la enriquecida de Game.Mazos) o null. */
	carta: function(id) {
		var L = Game.Mazos ? Game.Mazos.logica() : null;
		return (L && L.porId[id]) || null;
	},

	/** @return {{estado: "carta", id, carta}|{estado: "vacia"}|{estado: "desconocida"}} */
	leerEvento: function(evento) {
		var N = Game.Nfc, regs = evento && evento.tag && evento.tag.ndefMessage, otro = false, i, r, texto, id, c;
		for (i = 0; regs && i < regs.length; i++) {
			r = regs[i];
			if (!r || r.tnf === 0 || !r.payload || !r.payload.length) continue;   // registro vacío
			texto = N.textoDeRegistro(r);
			if (texto === "") continue;
			id = N.interpretar(texto);
			c = (id === null) ? null : N.carta(id);
			if (c) return {estado: "carta", id: id, carta: c};
			otro = true;
		}
		return {estado: otro ? "desconocida" : "vacia"};
	},

	// ---------------------------------------------------------------- plugin

	/** El plugin, solo dentro de la app nativa de Android; si no, null. */
	complemento: function() {
		try {
			var C = (typeof window !== "undefined") ? window.Capacitor : null;
			if (!C || !C.isNativePlatform() || C.getPlatform() !== "android") return null;
			return (C.Plugins && C.Plugins.CapacitorNfc) || null;
		} catch (e) { return null; }
	},

	/** Pregunta una sola vez si el aparato tiene NFC; deja `disponible` en true o false y avisa a `listo`. */
	detectar: function(listo) {
		var N = Game.Nfc;
		if (N._detectado) { if (listo) listo(N.disponible); return; }
		if (N._esperando) { if (listo) N._esperando.push(listo); return; }
		N._esperando = listo ? [listo] : [];
		var fin = function(si) {
			var lista = N._esperando || [];
			N._esperando = null;
			N._detectado = true;
			N.disponible = si;
			for (var i = 0; i < lista.length; i++) lista[i](si);
		};
		var p = N.complemento();
		if (!p) { fin(false); return; }
		try {
			p.isSupported().then(function(r) { fin(!!(r && r.supported)); }, function() { fin(false); });
		} catch (e) { fin(false); }
	},

	encendido: function(status) { return status === "NFC_OK" || status === "NDEF_PUSH_DISABLED"; },

	/** `cb(status)` con el estado del NFC (null si no se puede saber). */
	estado: function(cb) {
		var p = Game.Nfc.complemento();
		if (!p) { cb(null); return; }
		try {
			p.getStatus().then(function(r) { cb((r && r.status) || null); }, function() { cb(null); });
		} catch (e) { cb(null); }
	},

	abrirAjustes: function() {
		var p = Game.Nfc.complemento();
		if (!p) return;
		try { p.showSettings().then(null, function() {}); } catch (e) { /* sin ajustes */ }
	},

	/**
	 * Empieza a leer: `alLeer(resultado de leerEvento)`, `alEstado(status)` y `alError()`. Con el NFC apagado avisa y empieza solo al encenderse.
	 * Si ya hay una lectura en marcha solo cambia las funciones.
	 */
	empezar: function(manejadores) {
		var N = Game.Nfc, p = N.complemento();
		if (!p) return false;
		if (N._sesion) { N._sesion.m = manejadores || {}; return true; }
		var s = N._sesion = {m: manejadores || {}, plugin: p, manijas: [], escaneando: false};
		N._ultima = null;
		N._escuchar(s, "nfcEvent", function(e) { N._alEvento(s, e); });
		N._escuchar(s, "nfcStateChange", function(e) { N._alEstado(s, e && e.status); });
		N.estado(function(status) {
			if (N._sesion !== s) return;
			if (status === null) N._arrancar(s);   // sin estado: se intenta leer igualmente
			else N._alEstado(s, status);
		});
		return true;
	},

	parar: function() {
		var N = Game.Nfc, s = N._sesion, i;
		if (!s) return;
		N._sesion = null;
		N._soltarPendiente();
		for (i = 0; i < s.manijas.length; i++) N._quitar(s.manijas[i]);
		s.manijas = [];
		N._detener(s);
	},

	/** addListener resuelve después: si ya se paró, el listener se quita al llegar. */
	_escuchar: function(s, nombre, fn) {
		var N = Game.Nfc, poner = function(h) {
			if (N._sesion === s) s.manijas.push(h);
			else N._quitar(h);
		};
		try {
			s.plugin.addListener(nombre, function(e) { if (N._sesion === s) fn(e); }).then(poner, function() { N._error(s); });
		} catch (e) { N._error(s); }
	},

	_quitar: function(h) {
		try {
			var r = h && h.remove ? h.remove() : null;
			if (r && r.then) r.then(null, function() {});
		} catch (e) { /* ya quitado */ }
	},

	_encolar: function(fn) {
		var N = Game.Nfc;
		N._cola = (N._cola || Promise.resolve()).then(fn).then(null, function() {});
	},

	_arrancar: function(s) {
		var N = Game.Nfc;
		if (s.escaneando) return;
		s.escaneando = true;
		N._encolar(function() {
			if (N._sesion !== s || !s.escaneando) return null;
			return s.plugin.startScanning({invalidateAfterFirstRead: false}).then(null, function() {
				s.escaneando = false;
				N._error(s);
			});
		});
	},

	_detener: function(s) {
		if (!s.escaneando) return;
		s.escaneando = false;
		Game.Nfc._encolar(function() { return s.plugin.stopScanning(); });
	},

	_error: function(s) {
		if (Game.Nfc._sesion === s && s.m.alError) s.m.alError();
	},

	_alEstado: function(s, status) {
		var N = Game.Nfc;
		if (N.encendido(status)) N._arrancar(s);
		else {
			N._detener(s);
			N._soltarPendiente();
			N._ultima = null;
		}
		if (s.m.alEstado) s.m.alEstado(status);
	},

	_soltarPendiente: function() {
		var N = Game.Nfc;
		if (N._pendiente !== null) N.cancelarEspera(N._pendiente);
		N._pendiente = null;
	},

	/** Un toque puede disparar varios eventos: se atiende uno por etiqueta, prefiriendo el que trae contenido. */
	_alEvento: function(s, evento) {
		var N = Game.Nfc, tag = evento && evento.tag, lectura;
		if (!tag) { N._error(s); return; }
		try { lectura = N.leerEvento(evento); } catch (e) { N._error(s); return; }
		var contenido = lectura.estado !== "vacia", hora = N.ahora(), u = N._ultima;
		var clave = (tag.id && tag.id.length) ? "id:" + Array.prototype.map.call(tag.id, function(x) { return x & 255; }).join(".") :
			"c:" + JSON.stringify(tag.ndefMessage || null);
		if (u && u.clave === clave && hora - u.hora < N.REPETICION_MS && (u.contenido || !contenido)) {
			u.hora = hora;
			return;
		}
		N._soltarPendiente();
		N._ultima = {clave: clave, hora: hora, contenido: contenido};
		var avisar = function() {
			N._pendiente = null;
			if (N._sesion === s && s.m.alLeer) s.m.alLeer(lectura);
		};
		if (!contenido && !tag.ndefMessage) N._pendiente = N.esperar(avisar, N.ESPERA_VACIA_MS);
		else avisar();
	}
};
