"use strict";

/**
 * JUEGO EN RED 1 CONTRA 1 (fase D, parte 1): lógica de la sesión, independiente del transporte. NO carga nada de red hasta que se
 * elige «En red» en el título (este archivo solo define Game.Red; no abre conexiones al cargarse).
 *
 * MODELO: el ANFITRIÓN manda. Genera la semilla y envía al invitado la configuración (reglas efectivas + opciones); los dos juegan con
 * las reglas del anfitrión. Solo viajan ACCIONES: el invitado PROPONE la suya, el anfitrión la valida (Engine.apply, vía el gancho
 * `juego.aplicar`) y la reenvía numerada; los dos aplican la misma acción en el mismo orden (el motor es determinista con la semilla).
 * Las acciones del anfitrión también se numeran y se envían. Los turnos (resolve / endTurn de cada jugada) NO viajan: cada cliente los
 * deriva de la jugada (`play`), igual que Engine.playTurn. Cada cliente tiene el estado completo, pero la pantalla no enseña la mano ni
 * el mazo del rival (Game.isHandVisible).
 *
 * TRANSPORTE (interfaz; el de PeerJS será otro archivo, js/red/transporte_peerjs.js, que asignará Game.Red.crearTransporte):
 *   transporte.crearSala(codigo, cb)  anfitrión: abre la sala `codigo`; cb(error|null, codigo).
 *   transporte.unirse(codigo, cb)     invitado: se conecta a la sala; cb(error|null); al abrirse el enlace se llama alAbrir en los dos.
 *   transporte.enviar(obj)            envía un objeto JSON al otro extremo; devuelve false si no hay enlace.
 *   transporte.cerrar()               cierra el enlace (y, el anfitrión, la sala).
 *   transporte.enLinea()              opcional: false si ESTE extremo no tiene red (distingue «me desconecté yo» de «se fue el otro»).
 *   Callbacks que asigna la sesión: transporte.alRecibir(obj), transporte.alAbrir(), transporte.alCerrar() y, en el
 *     anfitrión, transporte.alCandidato(obj, {aceptar(), rechazar(obj)}): primer mensaje de otra conexión con la sala ya ocupada.
 *
 * PROTOCOLO (mensajes JSON con campo `tipo`):
 *   hola {version, protocolo, reconexion, mazo, clave, apodo, revancha}  invitado → anfitrión, al abrirse el enlace (y al reconectar). `clave` = al azar,
 *     de su pestaña: reserva el asiento, así que un tercero no puede entrar ni siquiera con la partida en pausa
 *   rechazo {motivo, versionAnfitrion, versionInvitado, protocoloAnfitrion, protocoloInvitado}  anfitrión → invitado: motivo "version" (los dos muestran las versiones),
 *     "protocolo" (versión igual pero R.PROTOCOLO distinto: reglas y eventos incompatibles) o
 *     "llena" (la sala ya tiene dos jugadores; solo lo ve quien llega)
 *   config {config}                                anfitrión → invitado: {semilla, reglas, opciones, mazos, apodos}; empieza la partida
 *   accion {n, accion}                             anfitrión → invitado: acción n (1, 2, ...) ya validada y aplicada
 *   propuesta {accion}                             invitado → anfitrión: su acción (play, sacrifice, exhume, rendirse)
 *   oferta {oferta}                                invitado → anfitrión: su oferta secreta de la subasta (se aplica al tener las dos)
 *   invalida {accion, reason}                      anfitrión → invitado: la propuesta no vale
 *   latido {t} / latidoOk {t}                      cada ~2 s; sin nada recibido en ~6 s = desconectado
 *   sync {config, acciones}                        anfitrión → invitado al reconectar: semilla + lista completa de acciones
 *   revancha {}                                    los dos sentidos, con la partida terminada: quiere otra. Con el sí de los dos, el anfitrión manda
 *     otra `config` (semilla nueva; mismas reglas, mazos y apodos) y empieza sin salir de la sala
 *   historial {i, total, trozo}                    invitado → anfitrión: su registro de la partida terminada (Game.Historial), en trozos
 * DESCONEXIÓN: la partida se PAUSA (nadie actúa) y el que sigue conectado ve una cuenta atrás de 60 s. Si el otro vuelve (el invitado
 * reintenta unirse al mismo código; el anfitrión recrea la sala con el mismo código) se resincroniza y sigue. Si no vuelve: pierde por
 * "abandono"; si quien llega al límite tampoco tiene red (se cayeron los dos): "anular" (sin ganador).
 * RELOJ: Game.Red.ahora() es inyectable y la sesión no usa temporizadores propios: la llama Game.Red.tick() desde el bucle del juego
 * (las pruebas avanzan un reloj falso y llaman a tick).
 */
Game.Red = (function() {
	var R = {};

	R.PROTOCOLO = 2;   // 2 (16-dic-2026): reglas VICTORIA_NEXOS / VICTORIA_TRIADA y eventos nexo, triadaMarcador y victoria; el anfitrión rechaza otro protocolo
	R.LATIDO_MS = 2000;      // cada cuánto se envía un latido
	R.SILENCIO_MS = 6000;    // sin recibir nada durante este tiempo: desconectado
	R.GRACIA_MS = 60000;     // cuenta atrás de la pausa: si el otro no vuelve, abandono
	R.REINTENTO_MS = 2000;   // cada cuánto se reintenta la conexión durante la pausa

	R.TROZO = 6000;          // caracteres por mensaje del registro (un mensaje JSON de PeerJS no puede pasar de ~16 KB)
	R.MAX_TROZOS = 30;

	/** Reloj inyectable (ms). Las pruebas lo sustituyen por uno falso. */
	R.ahora = function() { return Date.now(); };

	/** Almacén de la sesión de la pestaña (recarga): sessionStorage si existe; inyectable. */
	R.almacen = (typeof sessionStorage !== "undefined") ? sessionStorage : null;
	R.CLAVE_ALMACEN = "trika.red";

	/**
	 * Fábrica del transporte: la asigna el archivo del transporte real (PeerJS, más adelante). Debe devolver un objeto con la interfaz
	 * de arriba. Mientras sea null, «En red» muestra «La conexión en red aún no está disponible».
	 * @type {null|function(): Object}
	 */
	R.crearTransporte = null;
	R.disponible = function() { return typeof R.crearTransporte === "function"; };

	/** La sesión en curso (o null). */
	R.sesion = null;

	// ---------------------------------------------------------------- azar propio (NO el del motor)

	/** Número al azar en [0, 1) que no es el del motor: crypto si existe, si no Math.random. */
	R.azar = function() {
		try {
			if (typeof crypto !== "undefined" && crypto.getRandomValues) {
				var a = new Uint32Array(1);
				crypto.getRandomValues(a);
				return a[0] / 4294967296;
			}
		} catch (e) { /* sin crypto */ }
		return Math.random();
	};

	/** Temporizador inyectable: solo para cerrar el enlace un momento después de abandonar (que el último mensaje llegue). */
	R.despues = function(fn, ms) { if (typeof setTimeout === "function") setTimeout(fn, ms); else fn(); };
	R.CIERRE_MS = 1500;

	/** Letras del código de sala: mayúsculas sin ambiguas (sin O, I ni L; tampoco hay cifras). */
	R.LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ";

	R.generarCodigo = function(azar) {
		var f = azar || R.azar, c = "";
		for (var i = 0; i < 5; i++)
			c += R.LETRAS.charAt(Math.floor(f() * R.LETRAS.length));
		return c;
	};

	R.normalizarCodigo = function(c) { return String(c || "").replace(/\s+/g, "").toUpperCase(); };

	R.codigoValido = function(c) { return /^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/.test(String(c)); };

	/** Semilla de partida al azar (entero de 32 bits sin signo), con el azar propio. */
	R.nuevaSemilla = function() { return Math.floor(R.azar() * 4294967296) >>> 0; };

	function clonar(x) { return (x === undefined) ? undefined : JSON.parse(JSON.stringify(x)); }

	// ---------------------------------------------------------------- configuración

	/** Reglas efectivas de ESTE cliente (las de Engine.DEFAULT_RULES leídas de Game, que es quien las edita: modo Pruebas, opciones). */
	R.reglasEfectivas = function() {
		var out = {}, d = Engine.DEFAULT_RULES, k;
		for (k in d) {
			var v = (Game[k] !== undefined) ? Game[k] : d[k];
			if (typeof v !== "function") out[k] = clonar(v);
		}
		return out;
	};

	// ---------------------------------------------------------------- apodo (15-dic-2026)

	R.CLAVE_APODO = "trika.apodo";
	R.MAX_APODO = 16;
	var apodoSesion = "";   // sin almacenamiento, el de esta pestaña

	/** Apodo limpio: sin caracteres de control ni invisibles, espacios simples y MAX_APODO caracteres como mucho ("" = sin apodo). */
	R.limpiarApodo = function(t) {
		t = (typeof t === "string") ? t.substring(0, 200) : "";
		if (t.normalize) t = t.normalize("NFC");
		t = t.replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufe0f\ufeff]/g, "").replace(/\s+/g, " ").replace(/^ /, "").substring(0, R.MAX_APODO);
		return t.replace(/[\ud800-\udbff]$/, "").replace(/ $/, "");   // sin medio emoji al cortar
	};

	R.apodoLocal = function() {
		try { return R.limpiarApodo(window.localStorage.getItem(R.CLAVE_APODO) || apodoSesion); } catch (e) { return apodoSesion; }
	};

	R.fijarApodo = function(t) {
		apodoSesion = R.limpiarApodo(t);
		try {
			if (apodoSesion) window.localStorage.setItem(R.CLAVE_APODO, apodoSesion);
			else window.localStorage.removeItem(R.CLAVE_APODO);
		} catch (e) { /* sin almacenamiento */ }
		return apodoSesion;
	};

	/** Apodo de un color en la partida en red actual ("" si no tiene). */
	R.apodoDe = function(dueno) {
		var a = R.sesion && R.sesion.config && R.sesion.config.apodos;
		return a ? R.limpiarApodo(dueno === Engine.PLAYER ? a.player : a.opponent) : "";
	};

	/** Configuración de la partida que el anfitrión envía: semilla, reglas efectivas y opciones de partida. */
	R.crearConfig = function(semilla, mazoAnfitrion) {
		var rules = (Game.rules) ? {OPEN: !!Game.rules.OPEN, ELEMENTAL: !!Game.rules.ELEMENTAL} : {};
		var ajustes = Game.settings || {};
		return {
			semilla: (semilla === undefined) ? R.nuevaSemilla() : (semilla >>> 0),
			reglas: R.reglasEfectivas(),
			opciones: {rules: rules, RANDOM_DECKS: ajustes.RANDOM_DECKS !== false},
			// MAZOS PROPIOS (11-dic-2026): ids del mazo activo de cada jugador (null = aleatorio); el anfitrión es el azul ("player") y rellena
			// el del invitado ("opponent") al recibir su «hola», tras validar los dos (R.validarMazos). `avisos` = mazos descartados.
			mazos: {player: (mazoAnfitrion === undefined) ? R.mazoLocal() : mazoAnfitrion, opponent: null},
			avisos: [],
			protocolo: R.PROTOCOLO
		};
	};

	/** Ids del mazo activo de este cliente (null si no hay o aún no hay pantalla de mazos). */
	R.mazoLocal = function() {
		return (Game.Mazos && Game.Mazos.idsActivos) ? Game.Mazos.idsActivos() : null;
	};

	/**
	 * El ANFITRIÓN valida los dos mazos con Engine.validateDeck (Engine.mazoDeIds) y deja en config.mazos solo los legales (null = ese
	 * jugador juega con uno aleatorio); los descartados quedan en config.avisos {lado, motivo} para avisar a su dueño.
	 */
	R.validarMazos = function(config, mazoInvitado) {
		var pedidos = {player: config.mazos ? config.mazos.player : null, opponent: mazoInvitado}, out = {player: null, opponent: null};
		config.avisos = [];
		["player", "opponent"].forEach(function(lado) {
			var ids = pedidos[lado];
			if (ids === null || ids === undefined) return;
			if (!Array.isArray(ids) || ids.length > 500) { config.avisos.push({lado: lado, motivo: "lista de cartas no válida"}); return; }
			var r = Engine.mazoDeIds(ids, Game.CARTAS, Game);
			var cerradas = (r.valid && Game.cartaDisponible) ? ids.filter(function(id) { return !Game.cartaDisponible(id); }) : [];   // reservadas a la IA
			if (cerradas.length) r = {valid: false, errors: [cerradas.length + " cartas aún no disponibles (sin criatura o sin ilustración)"]};
			if (r.valid) out[lado] = ids.slice();
			else config.avisos.push({lado: lado, motivo: r.errors.join("; ")});
		});
		config.mazos = out;
		return config;
	};

	/** El invitado adopta las reglas del anfitrión: las escribe en Game (que es el objeto de reglas de la partida) y en sus opciones. */
	R.aplicarConfig = function(config) {
		var k, reglas = config.reglas || {};
		for (k in reglas) {
			if (Object.prototype.hasOwnProperty.call(Engine.DEFAULT_RULES, k)) {
				try { Game[k] = clonar(reglas[k]); } catch (e) { /* propiedad de solo lectura */ }
			}
		}
		var op = config.opciones || {};
		if (op.rules && Game.rules) {
			try { Game.rules.OPEN = !!op.rules.OPEN; } catch (e1) { /* solo lectura */ }
			try { Game.rules.ELEMENTAL = !!op.rules.ELEMENTAL; } catch (e2) { /* solo lectura */ }
		}
		if (Game.settings && op.RANDOM_DECKS !== undefined) Game.settings.RANDOM_DECKS = !!op.RANDOM_DECKS;
	};

	// ---------------------------------------------------------------- transporte en memoria (pruebas)

	/**
	 * Red en memoria: varios extremos en el mismo proceso. Con `{asincrono: true}` los mensajes y las aperturas quedan en una cola que se
	 * entrega con `red.vaciar()` (sin él, se entregan al momento). Cada extremo se puede «cortar» (pierde la red: se cierra su enlace y,
	 * si es el anfitrión, su sala) y «reconectar».
	 * @param {{asincrono?: boolean}} [opciones]
	 */
	R.crearRedMemoria = function(opciones) {
		var red = {salas: {}, cola: [], asincrono: !!(opciones && opciones.asincrono), enviados: 0};

		red.entregar = function(fn) {
			if (red.asincrono) red.cola.push(fn);
			else fn();
		};
		/** Entrega todo lo pendiente (también lo que se genera al entregar); devuelve cuántos mensajes salieron. */
		red.vaciar = function(max) {
			var n = 0, tope = max || 100000;
			while (red.cola.length && n < tope) { red.cola.shift()(); n++; }
			return n;
		};
		red.extremo = function() { return new Extremo(red); };
		return red;
	};

	function Extremo(red) {
		this.red = red;
		this.caido = false;
		this.codigo = null;
		this.enlace = null;     // {a, b, vivo}
		this.alRecibir = null; this.alAbrir = null; this.alCerrar = null; this.alCandidato = null;
	}
	Extremo.prototype.enLinea = function() { return !this.caido; };
	Extremo.prototype.conectado = function() { return !!(this.enlace && this.enlace.vivo); };
	Extremo.prototype.crearSala = function(codigo, cb) {
		var self = this;
		if (this.caido) { cb("sin red"); return; }
		var vieja = this.red.salas[codigo];
		if (vieja && vieja !== this) { cb("sala ocupada"); return; }
		this.red.salas[codigo] = this;
		this.codigo = codigo;
		cb(null, codigo);
	};
	Extremo.prototype.unirse = function(codigo, cb) {
		var host = this.red.salas[codigo];
		if (this.caido) { cb("sin red"); return; }
		if (!host || host.caido) { cb("sala inexistente"); return; }
		if (this.enlace && this.enlace.vivo) this.romper(this.enlace);
		// el anfitrión ya tiene un enlace: el nuevo espera como candidato y la sesión decide con su «hola» (¿es el mismo jugador que vuelve?)
		var enlace = {a: host, b: this, vivo: true, candidato: !!(host.enlace && host.enlace.vivo && host.alCandidato)};
		if (!enlace.candidato) {
			if (host.enlace && host.enlace.vivo) host.romper(host.enlace);
			host.enlace = enlace;
		}
		this.enlace = enlace;
		cb(null);
		var invitado = this;
		this.red.entregar(function() {
			if (!enlace.vivo) return;
			if (!enlace.candidato && host.alAbrir) host.alAbrir();
			if (invitado.alAbrir) invitado.alAbrir();
		});
	};
	Extremo.prototype.enviar = function(obj) {
		var enlace = this.enlace;
		if (this.caido || !enlace || !enlace.vivo) return false;
		var destino = (enlace.a === this) ? enlace.b : enlace.a, texto = JSON.stringify(obj);
		this.red.enviados++;
		this.red.entregar(function() {
			if (!enlace.vivo || destino.caido) return;
			if (enlace.candidato && destino === enlace.a) destino.atenderCandidato(enlace, JSON.parse(texto));
			else if (destino.alRecibir) destino.alRecibir(JSON.parse(texto));
		});
		return true;
	};
	/** Anfitrión: mensaje de un enlace que espera con la sala ocupada. */
	Extremo.prototype.atenderCandidato = function(enlace, m) {
		var self = this;
		self.alCandidato(m, {
			aceptar: function() {
				var vieja = self.enlace;
				enlace.candidato = false;
				self.enlace = enlace;
				if (vieja) self.romper(vieja);
				if (self.alAbrir) self.alAbrir();
				if (self.alRecibir) self.alRecibir(m);
			},
			rechazar: function(respuesta) {
				var texto = JSON.stringify(respuesta);
				self.red.entregar(function() { if (enlace.vivo && enlace.b.alRecibir) enlace.b.alRecibir(JSON.parse(texto)); });
				self.red.entregar(function() { self.romper(enlace); });
			}
		});
	};
	/** Rompe un enlace: los dos extremos reciben alCerrar. */
	Extremo.prototype.romper = function(enlace) {
		if (!enlace.vivo) return;
		enlace.vivo = false;
		var a = enlace.a, b = enlace.b;
		this.red.entregar(function() {
			if (a.alCerrar && a.enlace === enlace) a.alCerrar();
			if (b.alCerrar && b.enlace === enlace) b.alCerrar();
		});
	};
	Extremo.prototype.cerrar = function() {
		if (this.enlace) this.romper(this.enlace);
		if (this.codigo && this.red.salas[this.codigo] === this) delete this.red.salas[this.codigo];
	};
	/** Simula perder la red: se cierra el enlace y, si es el anfitrión, la sala. */
	Extremo.prototype.cortar = function() {
		this.caido = true;
		if (this.enlace) this.romper(this.enlace);
		if (this.codigo && this.red.salas[this.codigo] === this) delete this.red.salas[this.codigo];
	};
	Extremo.prototype.reconectar = function() { this.caido = false; };
	R.TransporteMemoria = Extremo;

	// ---------------------------------------------------------------- sesión

	/**
	 * GANCHOS del juego (`juego`), los pone quien usa la sesión (main.js en el navegador; las pruebas con el motor puro):
	 *   crearPartida(config)        empieza la partida con esa configuración (semilla + reglas ya aplicadas)
	 *   aplicar(accion)            aplica la acción en el juego local; devuelve {ok: bool, reason?: string}
	 *   puedeAplicar(accion)       true si el juego está listo para aplicarla (sin animaciones a medias); si no, la sesión espera
	 *   reiniciar(config, acciones) reconstruye la partida (misma semilla) y repite la lista completa de acciones, sin animar
	 *   turno()                    de quién es el turno (true azul / false rojo) o undefined (subasta, terminada)
	 *   terminada()                true si la partida acabó
	 *   alEstado(sesion)           (opcional) cambió el estado de la sesión (esperando, jugando, pausada...)
	 *   alRechazo(info)            (opcional) versiones distintas o sala llena: {motivo: "version"|"llena", versionAnfitrion, versionInvitado}
	 *   alInvalida(accion, reason) (opcional) el anfitrión rechazó nuestra propuesta
	 *   registro()                 (opcional) invitado: copia de la partida para el historial del anfitrión (objeto o null)
	 *   alRegistro(registro, id)   (opcional) anfitrión: llegó la del invitado
	 *   alError(mensaje)           (opcional) no se pudo crear la sala / unirse
	 * @param {Object} o  {rol: "anfitrion"|"invitado", transporte, juego, codigo, config?, acciones?, version?}
	 */
	function Sesion(o) {
		this.rol = o.rol;
		this.anfitrion = (o.rol === "anfitrion");
		this.dueno = this.anfitrion ? Engine.PLAYER : Engine.OPPONENT;           // el anfitrión juega con el azul, el invitado con el rojo
		this.duenoRemoto = !this.dueno;
		this.transporte = o.transporte;
		this.almacen = (o.almacen !== undefined) ? o.almacen : R.almacen;   // dónde se guarda la sesión para sobrevivir a una recarga
		this.juego = o.juego;
		this.codigo = o.codigo;
		this.version = (o.version !== undefined) ? o.version : Game.VERSION;
		this.protocolo = (o.protocolo !== undefined) ? o.protocolo : R.PROTOCOLO;   // (solo las pruebas lo cambian)
		this.config = o.config || null;
		this.acciones = o.acciones ? o.acciones.slice() : [];
		this.iniciada = (o.iniciada !== undefined) ? o.iniciada : !!this.config;   // la partida ya existe en este cliente
		// CLAVE DEL INVITADO (15-dic-2026): al azar, propia de su pestaña; el anfitrión reserva el asiento al primero que entra y solo él puede volver
		this.clave = this.anfitrion ? null : (o.clave || (R.generarCodigo() + R.generarCodigo() + R.generarCodigo()));
		this.claveInvitado = o.claveInvitado || null;   // anfitrión: la del invitado de esta partida
		this.identificado = false;                      // anfitrión: quien está al otro lado ya mandó un «hola» válido
		this.estado = "inicial";             // inicial | esperando | conectando | jugando | pausada | terminada | rechazada | cerrada
		this.entrada = [];                   // invitado: acciones numeradas recibidas aún sin aplicar
		this.propuestas = [];                // anfitrión: propuestas del invitado aún sin aplicar
		this.propuestaEnVuelo = null;        // invitado: tipo de su propuesta esperando el eco ("auction" para su oferta)
		this.ofertaLocal = undefined;        // subasta: mi oferta
		this.ofertaRemota = undefined;       // subasta (solo el anfitrión): la del invitado
		this.ofertaEnviada = false;
		this.ultimoRecibido = 0; this.ultimoLatido = 0; this.ultimoIntento = 0; this.ultimoSync = 0;
		this.limite = 0;                     // pausa: instante en que se agota la cuenta atrás
		this.conectado = false;
		this.resultado = null;               // al terminar por desconexión: "abandono" | "anulada"
		this.revanchaLocal = false;          // terminada la partida: este jugador ya pidió la revancha
		this.revanchaRemota = false;         // ... y el otro
		this.finRevancha = 0;                // invitado: hasta cuándo reintenta volver a la sala si se cortó tras pedirla
		this.rechazo = null;
		var self = this;
		this.transporte.alRecibir = function(m) { self.recibir(m); };
		this.transporte.alAbrir = function() { self.abierto(); };
		this.transporte.alCerrar = function() { self.cerrado(); };
		this.transporte.alCandidato = this.anfitrion ? function(m, c) { self.candidato(m, c); } : null;
	}
	R.Sesion = Sesion;

	Sesion.prototype.ahora = function() { return R.ahora(); };

	Sesion.prototype.cambiar = function(estado) {
		if (this.estado === estado) return;
		this.estado = estado;
		if (this.juego.alEstado) this.juego.alEstado(this);
	};

	Sesion.prototype.enviar = function(m) { return this.transporte.enviar(m); };

	/** El otro extremo está conectado y la partida corre. */
	Sesion.prototype.activa = function() { return this.estado === "jugando"; };

	/** Si este jugador puede hacer una acción ahora (partida corriendo y sin una propuesta esperando respuesta). */
	Sesion.prototype.puedeActuar = function() {
		return this.estado === "jugando" && this.propuestaEnVuelo === null;
	};

	/** Milisegundos que le quedan al otro para volver (cuenta regresiva de la pausa), o 0. */
	Sesion.prototype.restante = function() {
		return (this.estado === "pausada") ? Math.max(0, this.limite - this.ahora()) : 0;
	};

	// ---- arranque

	/** Anfitrión: abre la sala con el código y espera al invitado. */
	Sesion.prototype.crear = function() {
		var self = this;
		this.cambiar("esperando");
		this.transporte.crearSala(this.codigo, function(err) {
			if (err) { self.cambiar("cerrada"); if (self.juego.alError) self.juego.alError("No se pudo crear la sala: " + err); }
		});
	};

	/** Invitado: se une a la sala. */
	Sesion.prototype.unir = function() {
		var self = this;
		this.cambiar("conectando");
		this.transporte.unirse(this.codigo, function(err) {
			if (err) { self.cambiar("cerrada"); if (self.juego.alError) self.juego.alError(err === "sala inexistente" ? "No existe ninguna sala con ese código." : "No se pudo conectar: " + err); }
		});
	};

	/** Sesión restaurada tras recargar la pestaña: reconstruye la partida local y entra en pausa mientras reconecta. */
	Sesion.prototype.reanudar = function() {
		this.juego.reiniciar(this.config, this.acciones);
		this.iniciada = true;
		this.estado = "pausada";
		this.limite = this.ahora() + R.GRACIA_MS;
		this.ultimoIntento = 0;
		if (this.juego.alEstado) this.juego.alEstado(this);
		this.reintentar();
	};

	// ---- eventos del transporte

	Sesion.prototype.abierto = function() {
		this.ultimoRecibido = this.ahora();
		this.conectado = true;
		this.identificado = false;
		if (!this.anfitrion)   // el invitado se presenta (también al reconectar)
			this.enviar({tipo: "hola", version: this.version, protocolo: this.protocolo, reconexion: this.iniciada, mazo: this.mazoPropio(), clave: this.clave, apodo: this.apodoPropio(),
				revancha: this.estado === "terminada" && this.revanchaLocal});
	};

	Sesion.prototype.cerrado = function() {
		this.conectado = false;
		if (this.estado === "terminada" || this.estado === "cerrada" || this.estado === "rechazada") return;
		if (!this.iniciada) {   // aún no había partida: el anfitrión vuelve a esperar; el invitado queda sin conexión
			if (this.anfitrion) this.cambiar("esperando");
			else { this.cambiar("cerrada"); if (this.juego.alError) this.juego.alError("Se perdió la conexión con la sala."); }
			return;
		}
		this.desconectar();
	};

	/** El otro se fue (o nosotros): pausa y cuenta atrás. */
	Sesion.prototype.desconectar = function() {
		if (this.estado === "pausada" || this.estado === "terminada") return;
		if (this.juego.terminada()) { this.terminar(); return; }
		this.limite = this.ahora() + R.GRACIA_MS;
		this.ultimoIntento = this.ahora();
		this.propuestaEnVuelo = null;
		this.cambiar("pausada");
		this.guardar();
	};

	/** Un reintento de conexión durante la pausa: el invitado se une de nuevo; el anfitrión recrea la sala (si ya existe no pasa nada). */
	Sesion.prototype.reintentar = function() {
		this.ultimoIntento = this.ahora();
		if (this.anfitrion) this.transporte.crearSala(this.codigo, function() { /* error = sala aún viva o sin red: se reintenta */ });
		else this.transporte.unirse(this.codigo, function() { /* idem */ });
	};

	/** Se agotó la cuenta atrás: el otro abandona; si nosotros tampoco tenemos red (se cayeron los dos), la partida se anula. */
	Sesion.prototype.resolverPausa = function() {
		var enLinea = this.transporte.enLinea ? this.transporte.enLinea() : true;
		var accion = enLinea ? {type: "abandono", player: this.duenoRemoto} : {type: "anular"};
		this.resultado = enLinea ? "abandono" : "anulada";
		var r = this.juego.aplicar(accion);
		if (r && r.ok) this.acciones.push(accion);
		this.terminar();
	};

	/** Invitado: al terminar la partida manda su registro al anfitrión, en trozos y sin avisar en pantalla. false si no hay nada o no hay enlace. */
	Sesion.prototype.enviarRegistro = function() {
		if (this.anfitrion || !this.conectado || !this.juego.registro) return false;
		var r = this.juego.registro(), txt = r ? JSON.stringify(r) : "", total = Math.ceil(txt.length / R.TROZO);
		if (!total || total > R.MAX_TROZOS) return false;
		for (var i = 0; i < total; i++)
			if (this.enviar({tipo: "historial", i: i, total: total, trozo: txt.substr(i * R.TROZO, R.TROZO)}) === false) return false;
		return true;
	};

	/** Anfitrión: junta los trozos (llegan en orden) y entrega el registro completo. Lo que no cuadre se descarta. */
	Sesion.prototype.recibirRegistro = function(m) {
		if (!(m.total >= 1 && m.total <= R.MAX_TROZOS) || typeof m.trozo !== "string" || m.trozo.length > R.TROZO) { this.trozos = null; return; }
		if (m.i === 0) this.trozos = [];
		if (!this.trozos || m.i !== this.trozos.length) { this.trozos = null; return; }
		this.trozos.push(m.trozo);
		if (this.trozos.length < m.total) return;
		var r = null;
		try { r = JSON.parse(this.trozos.join("")); } catch (e) { /* dañado: se descarta */ }
		this.trozos = null;
		if (r && this.juego.alRegistro) this.juego.alRegistro(r, R.idPartida(this));
	};

	Sesion.prototype.terminar = function() {
		if (this.estado !== "terminada") this.enviarRegistro();
		this.propuestaEnVuelo = null;
		this.cambiar("terminada");
		this.olvidar();
		this.intentarRevancha();
	};

	// ---- revancha (23-dic-2026): otra partida en la misma sala, con el sí de los dos

	/** Deja la sesión como recién emparejada (antes de otra partida o de una sincronización). */
	Sesion.prototype.limpiarPartida = function() {
		this.acciones = []; this.entrada = []; this.propuestas = [];
		this.propuestaEnVuelo = null; this.ofertaLocal = undefined; this.ofertaRemota = undefined; this.ofertaEnviada = false;
		this.resultado = null; this.trozos = null;
		this.revanchaLocal = false; this.revanchaRemota = false; this.finRevancha = 0;
	};

	/** Este jugador quiere la revancha. false si la partida no ha terminado o ya la pidió. */
	Sesion.prototype.pedirRevancha = function() {
		if (this.estado !== "terminada" || this.revanchaLocal || !this.conectado) return false;
		this.revanchaLocal = true;
		this.finRevancha = this.ahora() + R.GRACIA_MS;
		this.enviar({tipo: "revancha"});
		this.intentarRevancha();
		return true;
	};

	/** Anfitrión: con los dos de acuerdo crea la partida nueva y manda su configuración. */
	Sesion.prototype.intentarRevancha = function() {
		if (!this.anfitrion || this.estado !== "terminada" || !this.conectado || !this.revanchaLocal || !this.revanchaRemota) return;
		var config = clonar(this.config);
		config.semilla = R.nuevaSemilla();
		config.avisos = [];
		this.limpiarPartida();
		this.config = config;
		this.ultimoLatido = this.ahora();
		this.juego.crearPartida(config);
		this.enviar({tipo: "config", config: config});
		this.cambiar("jugando");
		this.guardar();
	};

	/** Para la pantalla: "salio" (sin enlace) | "volviendo" (reintenta) | "ofrecida" (la pide el otro) | "callado" (no responde) | "pedida" | "libre". */
	Sesion.prototype.estadoRevancha = function() {
		if (!this.conectado) return (!this.anfitrion && this.revanchaLocal && this.ahora() < this.finRevancha) ? "volviendo" : "salio";
		if (this.ahora() - this.ultimoRecibido > R.SILENCIO_MS) return "callado";
		if (this.revanchaRemota) return "ofrecida";
		return this.revanchaLocal ? "pedida" : "libre";
	};

	/**
	 * Abandona la sala. Con la partida en curso es una RENDICIÓN: se aplica aquí (el historial de quien sale la registra) y se avisa al otro, que
	 * gana en el acto; el enlace se cierra un momento después para que el aviso llegue. En pausa no hay a quién avisar: gana al agotarse la cuenta.
	 */
	Sesion.prototype.abandonar = function() {
		if (this.estado === "cerrada") return;
		var transporte = this.transporte, accion = {type: "rendirse", player: this.dueno};
		if (this.iniciada && !this.juego.terminada()) {
			if (this.anfitrion && this.estado === "jugando") this.aplicarYDifundir(accion);
			else {
				if (this.estado === "jugando") this.enviar({tipo: "propuesta", accion: accion});
				var r = this.juego.aplicar(accion);
				if (r && r.ok) this.enviarRegistro();
			}
		}
		this.olvidar();
		this.estado = "cerrada";
		R.despues(function() { try { transporte.cerrar(); } catch (e) { /* ya cerrado */ } }, R.CIERRE_MS);
	};

	// ---- mensajes recibidos

	Sesion.prototype.recibir = function(m) {
		if (!m || typeof m !== "object") return;
		this.ultimoRecibido = this.ahora();
		if (this.estado === "cerrada") return;
		if (this.anfitrion && !this.identificado && m.tipo !== "hola" && m.tipo !== "latido") return;   // aún no se sabe quién es
		switch (m.tipo) {
		case "historial": if (this.anfitrion) this.recibirRegistro(m); break;
		case "hola": if (this.anfitrion) this.recibirHola(m); break;
		case "rechazo": if (!this.anfitrion) this.recibirRechazo(m); break;
		case "config": if (!this.anfitrion) this.recibirConfig(m); break;
		case "sync": if (!this.anfitrion) this.recibirSync(m); break;
		case "accion": if (!this.anfitrion) { this.entrada.push({n: m.n, accion: m.accion}); this.procesar(); } break;
		case "propuesta": if (this.anfitrion) { this.propuestas.push({accion: m.accion}); this.procesar(); } break;
		case "oferta": if (this.anfitrion) { this.ofertaRemota = m.oferta; this.procesar(); } break;
		case "revancha": this.revanchaRemota = true; this.intentarRevancha(); break;   // (si aquí aún se anima el final, espera)
		case "invalida": if (!this.anfitrion) this.recibirInvalida(m); break;
		case "latido": this.enviar({tipo: "latidoOk", t: m.t}); break;
		default: break;   // latidoOk y desconocidos: solo cuentan como señal de vida
		}
	};

	/** Ids del mazo activo de este jugador (el gancho `mazoLocal` del juego, o R.mazoLocal). */
	Sesion.prototype.mazoPropio = function() {
		var ids = this.juego.mazoLocal ? this.juego.mazoLocal() : R.mazoLocal();
		return Array.isArray(ids) ? ids : null;
	};

	/** Apodo de este jugador (el gancho `apodoLocal` del juego, o R.apodoLocal). */
	Sesion.prototype.apodoPropio = function() {
		return R.limpiarApodo(this.juego.apodoLocal ? this.juego.apodoLocal() : R.apodoLocal());
	};

	/** Anfitrión: ¿puede ocupar el asiento quien manda este «hola»? Sí antes de empezar o si es el mismo invitado que vuelve. */
	Sesion.prototype.admite = function(m) {
		return !this.iniciada || !this.claveInvitado || m.clave === this.claveInvitado;
	};

	/** Anfitrión: alguien se conecta con la sala ocupada. No toca la partida salvo que sea el propio invitado, que vuelve por otro enlace. */
	Sesion.prototype.candidato = function(m, c) {
		if (!m || m.tipo !== "hola") return;
		if (this.estado === "cerrada" || !this.admite(m)) c.rechazar({tipo: "rechazo", motivo: "llena"});
		else if (m.version !== this.version) c.rechazar({tipo: "rechazo", motivo: "version", versionAnfitrion: this.version, versionInvitado: m.version});
		else if (m.protocolo !== this.protocolo) c.rechazar({tipo: "rechazo", motivo: "protocolo", protocoloAnfitrion: this.protocolo, protocoloInvitado: m.protocolo});
		else c.aceptar();
	};

	Sesion.prototype.recibirHola = function(m) {
		if (!this.admite(m)) {   // sala llena: el asiento es del invitado que se cayó, aunque ahora no esté
			this.enviar({tipo: "rechazo", motivo: "llena"});
			this.conectado = false; this.identificado = false;
			return;
		}
		if (m.version !== this.version) {
			var info = {motivo: "version", versionAnfitrion: this.version, versionInvitado: m.version};
			this.enviar({tipo: "rechazo", motivo: "version", versionAnfitrion: this.version, versionInvitado: m.version});
			this.rechazo = info;
			if (this.juego.alRechazo) this.juego.alRechazo(info);
			return;   // la sala sigue abierta para otro invitado (o el mismo, ya con la misma versión)
		}
		if (m.protocolo !== this.protocolo) {   // 16-dic-2026: otro protocolo = otras reglas y eventos; no se puede jugar aunque la versión coincida
			var infoP = {motivo: "protocolo", protocoloAnfitrion: this.protocolo, protocoloInvitado: m.protocolo};
			this.enviar({tipo: "rechazo", motivo: "protocolo", protocoloAnfitrion: this.protocolo, protocoloInvitado: m.protocolo});
			this.rechazo = infoP;
			if (this.juego.alRechazo) this.juego.alRechazo(infoP);
			return;
		}
		this.conectado = true;
		this.identificado = true;
		if (typeof m.clave === "string" && m.clave) this.claveInvitado = m.clave.substring(0, 40);
		this.ultimoLatido = this.ahora();
		if (!this.iniciada) {
			this.iniciada = true;
			this.config.apodos = {player: this.apodoPropio(), opponent: R.limpiarApodo(m.apodo)};
			R.validarMazos(this.config, (m.mazo === undefined) ? null : m.mazo);   // los mazos de los dos, validados por el anfitrión, viajan en la config
			this.juego.crearPartida(this.config);
			this.enviar({tipo: "config", config: this.config});
		} else if (this.estado === "terminada" && m.revancha) {   // volvió tras cortarse en el recuadro final: ya tiene la partida, solo quiere otra
			this.revanchaRemota = true;
			this.intentarRevancha();
			return;
		} else {   // reconexión: semilla + lista completa de acciones
			this.enviar({tipo: "sync", config: this.config, acciones: this.acciones});
			this.propuestas = []; this.ofertaRemota = undefined;   // (la del invitado, si seguía la subasta, la vuelve a enviar tras la sincronización)
		}
		if (this.estado !== "terminada") this.cambiar("jugando");   // (terminada por abandono / anulada: solo se le manda el resultado)
		this.guardar();
		this.procesar();
	};

	Sesion.prototype.recibirRechazo = function(m) {
		var info = {motivo: m.motivo, versionAnfitrion: m.versionAnfitrion, versionInvitado: m.versionInvitado, protocoloAnfitrion: m.protocoloAnfitrion, protocoloInvitado: m.protocoloInvitado};
		this.rechazo = info;
		this.cambiar("rechazada");
		if (this.juego.alRechazo) this.juego.alRechazo(info);
		try { this.transporte.cerrar(); } catch (e) { /* ya cerrado */ }
	};

	Sesion.prototype.recibirConfig = function(m) {
		this.config = m.config;
		R.aplicarConfig(this.config);
		Game.bonosAjenos = true;   // las reglas son las del anfitrión: no se guardan en trika.bonos y el panel «Bonos y combos» es de solo lectura
		this.iniciada = true;
		this.limpiarPartida();
		this.ultimoLatido = this.ahora();
		this.juego.crearPartida(this.config);
		this.cambiar("jugando");
		this.guardar();
		this.procesar();
	};

	Sesion.prototype.recibirSync = function(m) {
		this.config = m.config;
		R.aplicarConfig(this.config);
		Game.bonosAjenos = true;   // las reglas son las del anfitrión: no se guardan en trika.bonos y el panel «Bonos y combos» es de solo lectura
		this.limpiarPartida();
		this.acciones = (m.acciones || []).slice();
		this.iniciada = true;
		this.ultimoLatido = this.ahora();
		this.juego.reiniciar(this.config, this.acciones);
		this.cambiar("jugando");
		this.guardar();
		this.procesar();
	};

	Sesion.prototype.recibirInvalida = function(m) {
		this.propuestaEnVuelo = null;
		if (m.accion && m.accion.type === "auction") { this.ofertaLocal = undefined; this.ofertaEnviada = false; }
		if (this.juego.alInvalida) this.juego.alInvalida(m.accion, m.reason);
	};

	/** El invitado pide la lista completa de acciones (hay un hueco o una acción que no cuadra). */
	Sesion.prototype.pedirSync = function() {
		if (this.ahora() - this.ultimoSync < R.REINTENTO_MS) return;
		this.ultimoSync = this.ahora();
		this.enviar({tipo: "hola", version: this.version, protocolo: this.protocolo, reconexion: true, clave: this.clave});
	};

	// ---- aplicación de acciones

	/** Acciones que el invitado puede proponer, y si exigen que sea su turno. */
	var DEL_TURNO = {play: true, sacrifice: true, exhume: true};

	/**
	 * Anfitrión: ¿esta propuesta del invitado está permitida? Devuelve el motivo si no.
	 * (Que sea válida para el motor lo decide Engine.apply al aplicarla.)
	 */
	Sesion.prototype.motivoNoPermitida = function(accion) {
		if (!accion || typeof accion.type !== "string") return "formato";
		if (accion.type === "rendirse") { accion.player = this.duenoRemoto; return null; }   // solo puede rendirse él mismo
		if (DEL_TURNO[accion.type]) return (this.juego.turno() === this.duenoRemoto) ? null : "turno";
		return "no permitida";
	};

	/** Aplica una acción ya autorizada (anfitrión): la valida el motor, se numera y se difunde. */
	Sesion.prototype.aplicarYDifundir = function(accion) {
		var r = this.juego.aplicar(accion);
		if (!r || !r.ok) return r || {ok: false, reason: "invalid"};
		this.acciones.push(accion);
		this.enviar({tipo: "accion", n: this.acciones.length, accion: accion});
		this.guardar();
		return r;
	};

	/** Procesa lo pendiente en orden y solo cuando el juego puede aplicarlo (sin animaciones a medias). Se llama en cada tick. */
	Sesion.prototype.procesar = function() {
		if (this.procesando) return;
		this.procesando = true;
		try {
			if (this.estado !== "jugando") return;
			var guarda = 0;
			if (this.anfitrion) {
				while (this.propuestas.length && guarda++ < 50) {
					var p = this.propuestas[0], motivo = this.motivoNoPermitida(p.accion);
					if (motivo) {
						this.propuestas.shift();
						this.enviar({tipo: "invalida", accion: p.accion, reason: motivo});
						continue;
					}
					if (!this.juego.puedeAplicar(p.accion)) break;
					this.propuestas.shift();
					var r = this.aplicarYDifundir(p.accion);
					if (!r.ok) this.enviar({tipo: "invalida", accion: p.accion, reason: r.reason || "invalid"});
				}
				this.intentarSubasta();
			} else {
				this.entrada.sort(function(a, b) { return a.n - b.n; });
				while (this.entrada.length && guarda++ < 50) {
					var e = this.entrada[0];
					if (e.n <= this.acciones.length) { this.entrada.shift(); continue; }   // repetida
					if (e.n > this.acciones.length + 1) { this.pedirSync(); break; }       // falta alguna: pide la lista completa
					if (!this.juego.puedeAplicar(e.accion)) break;
					this.entrada.shift();
					var ra = this.juego.aplicar(e.accion);
					if (!ra || !ra.ok) { this.pedirSync(); break; }                        // no cuadra con lo que tenemos: resincroniza
					this.acciones.push(e.accion);
					if (this.propuestaEnVuelo !== null && this.propuestaEnVuelo === e.accion.type) this.propuestaEnVuelo = null;   // el eco de mi propuesta
					if (e.accion.type === "auction") { this.ofertaLocal = undefined; this.ofertaEnviada = false; this.propuestaEnVuelo = null; }
					this.guardar();
				}
			}
			if (this.juego.terminada()) this.terminar();
		} finally {
			this.procesando = false;
		}
	};

	/** Anfitrión: con las dos ofertas secretas de la subasta, aplica la acción "auction" y la difunde. */
	Sesion.prototype.intentarSubasta = function() {
		if (!this.anfitrion || this.ofertaLocal === undefined || this.ofertaRemota === undefined) return;
		var accion = {type: "auction", player: this.ofertaLocal, opponent: this.ofertaRemota};
		if (!this.juego.puedeAplicar(accion)) return;
		var r = this.aplicarYDifundir(accion);
		var local = this.ofertaLocal;
		this.ofertaLocal = undefined; this.ofertaRemota = undefined; this.ofertaEnviada = false;
		if (!r.ok) {   // alguna oferta no es válida: las dos se piden de nuevo
			this.enviar({tipo: "invalida", accion: accion, reason: r.reason || "offer"});
			if (this.juego.alInvalida) this.juego.alInvalida(accion, r.reason || "offer", local);
		}
	};

	// ---- acciones locales

	/**
	 * Acción del jugador local (play, sacrifice, exhume, rendirse...). Anfitrión: la aplica ya (si el motor la acepta) y la difunde.
	 * Invitado: la propone al anfitrión y espera el eco (no se aplica hasta que llega).
	 * @return {{ok: boolean, reason?: string, pendiente?: boolean}}
	 */
	Sesion.prototype.accionLocal = function(accion) {
		// rendirse vale también mientras se espera el eco de otra propuesta (p. ej. la oferta de la subasta)
		if (accion.type === "rendirse" ? !this.activa() : !this.puedeActuar()) return {ok: false, reason: "pausa"};
		if (this.anfitrion) {
			if (!this.juego.puedeAplicar(accion)) return {ok: false, reason: "ocupado"};
			return this.aplicarYDifundir(accion);
		}
		this.propuestaEnVuelo = accion.type;
		this.enviar({tipo: "propuesta", accion: accion});
		return {ok: true, pendiente: true};
	};

	/** Mi oferta secreta de la subasta (cartas o maná). El anfitrión aplica la acción cuando tiene las dos. */
	Sesion.prototype.ofrecer = function(oferta) {
		if (this.estado !== "jugando" || this.ofertaEnviada) return false;
		if (this.anfitrion) { this.ofertaLocal = oferta; this.ofertaEnviada = true; this.procesar(); return true; }
		this.ofertaLocal = oferta; this.ofertaEnviada = true;
		this.propuestaEnVuelo = "auction";
		return this.enviar({tipo: "oferta", oferta: oferta});
	};

	// ---- reloj

	/** La llama el bucle del juego (y las pruebas con el reloj falso): latidos, silencio, cuenta atrás, reintentos, acciones pendientes. */
	Sesion.prototype.tick = function() {
		var ahora = this.ahora();
		if (this.estado === "jugando") {
			if (ahora - this.ultimoLatido >= R.LATIDO_MS) { this.ultimoLatido = ahora; this.enviar({tipo: "latido", t: ahora}); }
			if (this.conectado && ahora - this.ultimoRecibido > R.SILENCIO_MS) { this.conectado = false; this.desconectar(); return; }
			this.procesar();
		} else if (this.estado === "pausada") {
			if (ahora >= this.limite) this.resolverPausa();
			else if (!this.conectado && ahora - this.ultimoIntento >= R.REINTENTO_MS) this.reintentar();
		} else if (this.estado === "terminada" && this.conectado && ahora - this.ultimoLatido >= R.LATIDO_MS) {
			// terminada la partida se siguen mandando latidos: el otro puede tardar en aplicar la última acción y no debe creer que nos fuimos
			this.ultimoLatido = ahora;
			this.enviar({tipo: "latido", t: ahora});
		} else if (this.estado === "terminada" && !this.conectado && !this.anfitrion && this.revanchaLocal && ahora < this.finRevancha &&
			ahora - this.ultimoIntento >= R.REINTENTO_MS)
			this.reintentar();   // pidió la revancha y se cortó: vuelve a la sala
	};

	// ---- almacén (recarga de la pestaña)

	Sesion.prototype.guardar = function() {
		if (!this.almacen || !this.iniciada || !this.config) return;
		try {
			this.almacen.setItem(R.CLAVE_ALMACEN, JSON.stringify({codigo: this.codigo, rol: this.rol, config: this.config, acciones: this.acciones, version: this.version,
				clave: this.clave, claveInvitado: this.claveInvitado}));
		} catch (e) { /* sin almacenamiento */ }
	};
	Sesion.prototype.olvidar = function() {
		try { if (this.almacen) this.almacen.removeItem(R.CLAVE_ALMACEN); } catch (e) { /* sin almacenamiento */ }
	};

	/** Cierra la sesión (sale de la partida): cierra el transporte; el otro lo verá como una desconexión. */
	Sesion.prototype.cerrar = function() {
		if (this.estado === "cerrada") return;
		this.olvidar();
		this.estado = "cerrada";
		try { this.transporte.cerrar(); } catch (e) { /* ya cerrado */ }
	};

	/** Id común de la partida en los dos historiales: sala y semilla. */
	R.idPartida = function(s) { return "red-" + s.codigo + "-" + (s.config.semilla >>> 0).toString(36); };

	// ---------------------------------------------------------------- API del juego

	/**
	 * Anfitrión: crea la sala (código nuevo, semilla y configuración propias) y espera al invitado.
	 * @param {Object} juego  ganchos (ver Sesion)
	 * @param {Object} [opciones]  {transporte, codigo, semilla, config, version, almacen, aparte}. `aparte: true` = no usa la sesión global
	 *   Game.Red.sesion (varias sesiones en el mismo proceso: pruebas).
	 */
	R.crearSala = function(juego, opciones) {
		opciones = opciones || {};
		var transporte = opciones.transporte || (R.disponible() ? R.crearTransporte() : null);
		if (!transporte) return null;
		if (!opciones.aparte) R.cerrar();
		// la partida se crea al llegar un invitado con la misma versión: hasta entonces solo se guarda la configuración (iniciada: false)
		var s = new Sesion({rol: "anfitrion", transporte: transporte, juego: juego, codigo: opciones.codigo || R.generarCodigo(), version: opciones.version, protocolo: opciones.protocolo,
			config: opciones.config || R.crearConfig(opciones.semilla, juego.mazoLocal ? juego.mazoLocal() : undefined), iniciada: false, almacen: opciones.almacen});
		if (!opciones.aparte) R.sesion = s;
		s.crear();
		return s;
	};

	/** Invitado: se une a la sala `codigo`. */
	R.unirse = function(juego, codigo, opciones) {
		opciones = opciones || {};
		var transporte = opciones.transporte || (R.disponible() ? R.crearTransporte() : null);
		if (!transporte) return null;
		if (!opciones.aparte) R.cerrar();
		var s = new Sesion({rol: "invitado", transporte: transporte, juego: juego, codigo: R.normalizarCodigo(codigo), version: opciones.version, protocolo: opciones.protocolo, almacen: opciones.almacen});
		if (!opciones.aparte) R.sesion = s;
		s.unir();
		return s;
	};

	/** Hay una sesión guardada en esta pestaña (se recargó en mitad de una partida en red). */
	R.hayGuardada = function() {
		try { return !!(R.almacen && R.almacen.getItem(R.CLAVE_ALMACEN)); } catch (e) { return false; }
	};

	/** Recupera la sesión guardada: reconstruye la partida y reconecta con el mismo código y rol. null si no hay o no hay transporte. */
	R.restaurar = function(juego, opciones) {
		opciones = opciones || {};
		var datos, almacen = (opciones.almacen !== undefined) ? opciones.almacen : R.almacen;
		try { datos = JSON.parse(almacen.getItem(R.CLAVE_ALMACEN)); } catch (e) { datos = null; }
		if (!datos || !datos.config) return null;
		var transporte = opciones.transporte || (R.disponible() ? R.crearTransporte() : null);
		if (!transporte) return null;
		if (!opciones.aparte) R.cerrar();
		R.aplicarConfig(datos.config);
		if (datos.rol === "invitado") Game.bonosAjenos = true;   // (ver recibirConfig)
		var s = new Sesion({rol: datos.rol, transporte: transporte, juego: juego, codigo: datos.codigo, config: datos.config, acciones: datos.acciones, clave: datos.clave, claveInvitado: datos.claveInvitado,
			version: (opciones.version !== undefined) ? opciones.version : datos.version, almacen: almacen});
		if (!opciones.aparte) R.sesion = s;
		s.reanudar();
		return s;
	};

	/** Cierra la sesión actual (si la hay). */
	R.cerrar = function() {
		if (R.sesion) { try { R.sesion.cerrar(); } catch (e) { /* nada */ } }
		R.sesion = null;
	};

	/** El bucle del juego la llama en cada fotograma. */
	R.tick = function() { if (R.sesion) R.sesion.tick(); };

	return R;
})();
