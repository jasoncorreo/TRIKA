/**
 * TRANSPORTE PEERJS (fase D, 10-dic-2026): conexión directa entre navegadores (WebRTC) con PeerJS y su servidor público gratuito
 * de presentación. Implementa la interfaz de transporte de js/red/red.js (crearSala, unirse, enviar, cerrar, enLinea y los callbacks
 * alRecibir/alAbrir/alCerrar).
 * La biblioteca (js/red/peerjs.min.js, MIT) se carga BAJO DEMANDA la primera vez que se crea o se une a una sala: los demás modos no
 * la cargan y el juego sigue funcionando sin internet.
 * Id de PeerJS del anfitrión: "trika-" + código de sala (para no chocar con otras apps del servidor público). El invitado usa un id al azar.
 */
(function() {
	var PREFIJO = "trika-";
	var RUTA = "js/red/peerjs.min.js";
	var ESPERA_CANDIDATO_MS = 10000;   // sala ocupada: lo que se espera el «hola» de otra conexión
	var ESPERA_CIERRE_MS = 2000;       // tras rechazarla, tiempo para que le llegue el motivo
	var ESPERA_UNIRSE_MS = 12000;   // sin enlace en este tiempo: la sala no existe o no responde

	var carga = null;   // {listo: bool, error: string|null, esperando: [fn]}

	/** Carga peerjs.min.js una sola vez; cb(error|null). */
	function cargarPeerJS(cb) {
		if (typeof window.Peer === "function") { cb(null); return; }
		if (carga) {
			if (carga.listo) cb(carga.error);
			else carga.esperando.push(cb);
			return;
		}
		carga = {listo: false, error: null, esperando: [cb]};
		var s = document.createElement("script");
		s.src = RUTA;
		var fin = function(err) {
			carga.listo = true;
			carga.error = err;
			if (err) carga = null;   // se puede reintentar
			var lista = this && this.esperando ? this.esperando : [];
			for (var i = 0; i < lista.length; i++) lista[i](err);
		};
		var c = carga;
		s.onload = function() { fin.call(c, (typeof window.Peer === "function") ? null : "no se pudo cargar PeerJS"); };
		s.onerror = function() { fin.call(c, "no se pudo cargar PeerJS"); };
		document.head.appendChild(s);
	}

	function TransportePeerJS() {
		this.peer = null;
		this.conn = null;
		this.alRecibir = null; this.alAbrir = null; this.alCerrar = null; this.alCandidato = null;
	}

	TransportePeerJS.prototype.enLinea = function() {
		return !(typeof navigator !== "undefined" && navigator.onLine === false);
	};

	/** Engancha una conexión de datos: solo la más reciente cuenta. */
	TransportePeerJS.prototype.engancharConexion = function(conn, alAbrirse) {
		var self = this;
		if (self.conn && self.conn !== conn) {
			var vieja = self.conn;
			self.conn = null;
			try { vieja.close(); } catch (e) {}
		}
		self.conn = conn;
		conn.on("open", function() {
			if (self.conn !== conn) return;
			if (alAbrirse) alAbrirse();
			if (self.alAbrir) self.alAbrir();
		});
		conn.on("data", function(d) {
			if (self.conn !== conn || !self.alRecibir) return;
			var obj = d;
			if (typeof d === "string") {
				try { obj = JSON.parse(d); } catch (e) { return; }
			}
			self.alRecibir(obj);
		});
		var cerrada = false;
		var alCerrarse = function() {
			if (cerrada || self.conn !== conn) return;
			cerrada = true;
			self.conn = null;
			if (self.alCerrar) self.alCerrar();
		};
		conn.on("close", alCerrarse);
		conn.on("error", alCerrarse);
	};

	/**
	 * Llega otra conexión con la sala ocupada: espera aparte, sin tocar la actual, y la sesión decide con su primer mensaje si es el
	 * invitado que vuelve (aceptar: sustituye a la vieja) o un tercero (rechazar: se le dice por qué y se cierra).
	 */
	TransportePeerJS.prototype.atenderCandidato = function(conn) {
		var self = this, resuelto = false;
		var cerrar = function() { try { conn.close(); } catch (e) {} };
		var limite = setTimeout(function() { if (!resuelto) { resuelto = true; cerrar(); } }, ESPERA_CANDIDATO_MS);
		conn.on("data", function(d) {
			if (resuelto) return;
			var m = d;
			if (typeof d === "string") { try { m = JSON.parse(d); } catch (e) { return; } }
			if (!self.alCandidato) return;
			self.alCandidato(m, {
				aceptar: function() {
					resuelto = true; clearTimeout(limite);
					self.engancharConexion(conn, null);   // ya está abierta: no volverá a avisar
					if (self.alAbrir) self.alAbrir();
					if (self.alRecibir) self.alRecibir(m);
				},
				rechazar: function(respuesta) {
					resuelto = true; clearTimeout(limite);
					try { conn.send(respuesta); } catch (e) {}
					setTimeout(cerrar, ESPERA_CIERRE_MS);
				}
			});
		});
	};

	TransportePeerJS.prototype.crearSala = function(codigo, cb) {
		var self = this, hecho = false;
		var responder = function(err, cod) { if (!hecho) { hecho = true; cb(err, cod); } };
		cargarPeerJS(function(err) {
			if (err) { responder(err); return; }
			self.destruirPeer();
			var peer = new window.Peer(PREFIJO + codigo);
			self.peer = peer;
			peer.on("open", function() { responder(null, codigo); });
			peer.on("connection", function(conn) { 
				if (self.peer !== peer) return;
				if (self.conn && self.alCandidato) self.atenderCandidato(conn);
				else self.engancharConexion(conn, null);
			});
			peer.on("error", function(e) {
				var t = e && e.type;
				if (!hecho) responder(t === "unavailable-id" ? "sala ocupada" : (t === "network" || t === "server-error" || t === "socket-error") ? "sin red" : ("error de red: " + (t || e)));
			});
			peer.on("disconnected", function() {   // se perdió el servidor de presentación: reintenta (el enlace directo puede seguir vivo)
				if (self.peer === peer && !peer.destroyed) { try { peer.reconnect(); } catch (e2) {} }
			});
		});
	};

	TransportePeerJS.prototype.unirse = function(codigo, cb) {
		var self = this, hecho = false, temporizador = null;
		var responder = function(err) {
			if (hecho) return;
			hecho = true;
			if (temporizador) clearTimeout(temporizador);
			cb(err);
		};
		cargarPeerJS(function(err) {
			if (err) { responder(err); return; }
			self.destruirPeer();
			var peer = new window.Peer();
			self.peer = peer;
			peer.on("open", function() {
				if (self.peer !== peer) return;
				var conn = peer.connect(PREFIJO + codigo, {reliable: true, serialization: "json"});
				// cb(null) antes de alAbrir, igual que el transporte en memoria
				self.engancharConexion(conn, function() { responder(null); });
			});
			peer.on("error", function(e) {
				var t = e && e.type;
				responder(t === "peer-unavailable" ? "sala inexistente" : (t === "network" || t === "server-error" || t === "socket-error") ? "sin red" : ("error de red: " + (t || e)));
			});
			temporizador = setTimeout(function() { responder("sala inexistente"); }, ESPERA_UNIRSE_MS);
		});
	};

	TransportePeerJS.prototype.enviar = function(obj) {
		if (!this.conn || !this.conn.open) return false;
		try { this.conn.send(obj); } catch (e) { return false; }
		return true;
	};

	TransportePeerJS.prototype.destruirPeer = function() {
		var conn = this.conn, peer = this.peer;
		this.conn = null;
		this.peer = null;
		if (conn) { try { conn.close(); } catch (e) {} }
		if (peer) { try { peer.destroy(); } catch (e2) {} }
	};

	TransportePeerJS.prototype.cerrar = function() { this.destruirPeer(); };

	if (typeof window !== "undefined" && typeof document !== "undefined" && Game.Red) {
		Game.Red.TransportePeerJS = TransportePeerJS;
		Game.Red.crearTransporte = function() { return new TransportePeerJS(); };
	}
})();
