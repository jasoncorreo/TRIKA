"use strict";

/**
 * TRIKA Lector (APP Android) por Bluetooth LE: el teléfono lee el chip de la carta física y manda su número al juego. Sin DOM (la pantalla es
 * js/interfaz/lector_ui.js). Capa opcional: sin Web Bluetooth (Chrome o Edge) `disponible()` es false y no se ve ningún botón.
 * PROTOCOLO de la APP 1.0 (el teléfono es el servidor GATT):
 *   LECTURA (notificación, 6 bytes + chip): [1 versión, tipo (1 carta | 2 chip sin grabar), secuencia, id alto, id bajo, largo del chip, chip...]
 *   RESPUESTA (escritura, 4 bytes, antes de 5 s): [1 versión, código (R), la misma secuencia, cartas que faltan por leer]
 * El chip dice QUÉ carta es, nunca la casilla ni la rotación.
 */
Game.Lector = {
	SERVICIO: "7b1e0001-5452-494b-4120-4c4543544f52",
	LECTURA: "7b1e0002-5452-494b-4120-4c4543544f52",
	RESPUESTA: "7b1e0003-5452-494b-4120-4c4543544f52",
	VERSION: 1,
	/** Códigos de respuesta que entiende la APP. ACEPTADA («entró en su mano») queda para un modo de mazo físico: hoy el juego reparte las manos. */
	R: {ACEPTADA: 0, ELEGIDA: 1, NO_ESTA_EN_MAZO: 2, YA_USADA: 3, NO_TOCA: 4, CHIP_SIN_GRABAR: 5, ANADIDA_AL_MAZO: 6, SIN_PARTIDA: 7},
	REINTENTOS_MS: [1000, 3000, 6000],   // esperas antes de cada intento de recuperar la conexión
	CONEXION_MS: 15000,                  // tope de cada intento de conexión

	esperar: function(fn, ms) { return setTimeout(fn, ms); },   // inyectables (pruebas)
	cancelarEspera: function(t) { clearTimeout(t); },

	/** "desconectado" | "conectando" | "conectado" | "recuperando" */
	estado: "desconectado",
	/** Motivo del último fallo: "" | "apagado" | "bloqueado" | "fallo" | "perdida" | "incompatible" */
	error: "",
	/** Lo pone la pantalla: aviso de cambio de estado. */
	alCambiar: null,
	/** Lo pone la pantalla: recibe {tipo, id} y devuelve {codigo, faltan}. */
	alLeer: null,

	_con: null,   // conexión en curso: {disp, lectura, respuesta, cola, espera, alCaer, alDato}

	bluetooth: function() {
		try {
			var n = (typeof navigator !== "undefined") ? navigator : ((typeof window !== "undefined") ? window.navigator : null);
			return (n && n.bluetooth && typeof n.bluetooth.requestDevice === "function") ? n.bluetooth : null;
		} catch (e) { return null; }
	},

	disponible: function() { return !!Game.Lector.bluetooth(); },

	// ---------------------------------------------------------------- mensajes (puro)

	/** Bytes de una lectura (DataView, Uint8Array o lista) -> {tipo, secuencia, id, chip (ID del chip en hexadecimal, "" si no vino)} o null si no es un mensaje válido. */
	decodificar: function(datos) {
		var b = [], chip = "", i, n;
		if (!datos) return null;
		if (typeof datos.getUint8 === "function") for (i = 0; i < datos.byteLength; i++) b.push(datos.getUint8(i));
		else for (i = 0; i < datos.length; i++) b.push(datos[i] & 255);
		if (b.length < 6 || b[0] !== Game.Lector.VERSION) return null;
		n = b[5];
		if (n > 10 || b.length < 6 + n) return null;
		for (i = 6; i < 6 + n; i++) chip += (b[i] < 16 ? "0" : "") + b[i].toString(16).toUpperCase();
		return {tipo: b[1], secuencia: b[2], id: (b[3] << 8) | b[4], chip: chip};
	},

	codificar: function(codigo, secuencia, faltan) {
		return new Uint8Array([Game.Lector.VERSION, codigo & 255, secuencia & 255, Math.min(Math.max(faltan | 0, 0), 255)]);
	},

	// ---------------------------------------------------------------- conexión

	_fijar: function(estado, error) {
		var L = Game.Lector;
		L.estado = estado;
		L.error = error || "";
		if (L.alCambiar) L.alCambiar(estado, L.error);
	},

	/** Abre el selector del navegador (tiene que llamarse desde un clic) y conecta. */
	conectar: function() {
		var L = Game.Lector, bt = L.bluetooth(), p;
		if (!bt || L.estado !== "desconectado") return false;
		var c = L._con = {disp: null, lectura: null, respuesta: null, cola: Promise.resolve(), espera: null, intento: 0, alCaer: null, alDato: null};
		L._fijar("conectando");
		try { p = bt.requestDevice({filters: [{services: [L.SERVICIO]}]}); } catch (e) { p = Promise.reject(e); }
		p.then(function(disp) {
			if (L._con !== c) return;
			c.disp = disp;
			c.alCaer = function() { L._caida(c); };
			disp.addEventListener("gattserverdisconnected", c.alCaer);
			L._abrir(c);
		}, function(e) { L._sinTelefono(c, bt, e); });
		return true;
	},

	/** No se eligió teléfono: cancelar no es un error, pero el Bluetooth apagado llega con el mismo nombre de error. */
	_sinTelefono: function(c, bt, e) {
		var L = Game.Lector, nombre = e && e.name;
		if (L._con !== c) return;
		var fin = function(error) {
			if (L._con !== c) return;
			L._con = null;
			L._fijar("desconectado", error);
		};
		if (nombre === "SecurityError" || nombre === "NotAllowedError") { fin("bloqueado"); return; }
		if (nombre !== "NotFoundError") { fin("fallo"); return; }
		if (typeof bt.getAvailability !== "function") { fin(""); return; }
		try { bt.getAvailability().then(function(hay) { fin(hay ? "" : "apagado"); }, function() { fin(""); }); } catch (x) { fin(""); }
	},

	/** Conecta con el teléfono elegido y se suscribe a las lecturas. */
	_abrir: function(c) {
		var L = Game.Lector, turno = ++c.intento, vigente = function() { return L._con === c && c.intento === turno; };
		var paso = function(fn) { return function(x) { if (!vigente()) throw new Error("anulado"); return fn(x); }; };
		var servicio, lectura, respuesta;
		c.espera = L.esperar(function() { c.espera = null; if (vigente()) L._fallo(c, null); }, L.CONEXION_MS);
		var p;
		try { p = Promise.resolve(c.disp.gatt.connect()); } catch (e) { p = Promise.reject(e); }
		p.then(paso(function(s) { return s.getPrimaryService(L.SERVICIO); }))
			.then(paso(function(s) { servicio = s; return s.getCharacteristic(L.RESPUESTA); }))
			.then(paso(function(r) { respuesta = r; return servicio.getCharacteristic(L.LECTURA); }))
			.then(paso(function(l) {
				lectura = l;
				L._soltarLectura(c);
				c.respuesta = respuesta;
				c.lectura = lectura;
				c.alDato = function(ev) { if (vigente()) L._dato(c, ev && ev.target && ev.target.value); };
				lectura.addEventListener("characteristicvaluechanged", c.alDato);
				return lectura.startNotifications();
			}))
			.then(paso(function() {
				L._soltarEspera(c);
				c.reintento = 0;
				c.cola = Promise.resolve();
				L._fijar("conectado");
			})).then(null, function(e) { if (vigente()) L._fallo(c, e); });
	},

	/** Un intento salió mal: si se estaba recuperando la conexión, prueba otra vez; si era la primera, avisa. */
	_fallo: function(c, e) {
		var L = Game.Lector, recuperando = L.estado === "recuperando";
		c.intento++;   // lo que quede en marcha ya no vale
		L._soltarEspera(c);
		L._cortar(c);
		if (recuperando) L._reintentar(c);
		else L._terminar(c, e && e.name === "NotFoundError" ? "incompatible" : "fallo");
	},

	/** El teléfono se desconectó sin pedirlo nosotros. */
	_caida: function(c) {
		var L = Game.Lector;
		if (L._con !== c || L.estado !== "conectado") return;   // durante un intento, el fallo ya llega por su promesa
		c.intento++;
		c.reintento = 0;
		L._reintentar(c);
	},

	_reintentar: function(c) {
		var L = Game.Lector, n = c.reintento || 0;
		if (n >= L.REINTENTOS_MS.length) { L._terminar(c, "perdida"); return; }
		c.reintento = n + 1;
		if (L.estado !== "recuperando") L._fijar("recuperando");
		c.espera = L.esperar(function() { c.espera = null; if (L._con === c) L._abrir(c); }, L.REINTENTOS_MS[n]);
	},

	desconectar: function() { if (Game.Lector._con) Game.Lector._terminar(Game.Lector._con, ""); },

	_terminar: function(c, error) {
		var L = Game.Lector;
		if (L._con !== c) return;
		L._con = null;
		c.intento++;
		L._soltarEspera(c);
		L._soltarLectura(c);
		if (c.disp && c.alCaer) c.disp.removeEventListener("gattserverdisconnected", c.alCaer);
		L._cortar(c);
		L._fijar("desconectado", error);
	},

	_cortar: function(c) { try { if (c.disp) c.disp.gatt.disconnect(); } catch (e) { /* ya cortada */ } },

	_soltarEspera: function(c) {
		if (c.espera !== null) Game.Lector.cancelarEspera(c.espera);
		c.espera = null;
	},

	_soltarLectura: function(c) {
		if (c.lectura && c.alDato) c.lectura.removeEventListener("characteristicvaluechanged", c.alDato);
		c.lectura = c.alDato = null;
	},

	// ---------------------------------------------------------------- lecturas

	_dato: function(c, datos) {
		var L = Game.Lector, m = L.decodificar(datos), r = null;
		if (!m) return;
		try { r = L.alLeer ? L.alLeer(m) : null; } catch (e) { if (typeof console !== "undefined" && console.error) console.error("TRIKA Lector:", e); }
		if (!r) r = {codigo: L.R.NO_TOCA, faltan: 0};
		L._responder(c, L.codificar(r.codigo, m.secuencia, r.faltan));
	},

	/** Una escritura cada vez: Bluetooth LE rechaza la segunda si la primera sigue en marcha. Si falla, la APP avisa sola a los 5 s. */
	_responder: function(c, bytes) {
		var turno = c.intento;
		c.cola = c.cola.then(function() {
			if (Game.Lector._con !== c || c.intento !== turno) return null;
			return c.respuesta.writeValueWithResponse ? c.respuesta.writeValueWithResponse(bytes) : c.respuesta.writeValue(bytes);
		}).then(null, function() {});
	}
};
