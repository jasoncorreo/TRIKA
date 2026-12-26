"use strict";

/**
 * Interfaz del juego en red (fase D, parte 1): el panel «En red» del título (Crear sala / Unirse) y el recuadro de pausa por desconexión
 * con la cuenta atrás. La lógica de la sesión está en js/red/red.js (Game.Red); la partida en pantalla, en js/juego/main.js (redGanchos).
 * No hace nada hasta que se abre el panel «En red».
 */
Game.RedUI = {
	segundosMostrados: -1,

	/** Colores de la partida en red (11-dic-2026): el anfitrión es SIEMPRE el AZUL y el invitado el ROJO (quién inicia lo decide la subasta). */
	COLOR: {AZUL: "#7db9ff", ROJO: "#ff7468"},

	/** Segundos que se muestra el aviso de color al empezar la partida. */
	AVISO_MS: 4000,
	avisoHasta: 0,

	/**
	 * Textos del color de quien juega en esta pantalla. `anfitrion` true = AZUL (anfitrión), false = ROJO (invitado).
	 * @return {{yo:string, rival:string, aviso:string, sala:string, colorYo:string, colorRival:string}}
	 */
	colores: function(anfitrion) {
		var U = Game.RedUI, yo = anfitrion ? "AZUL" : "ROJO", rival = anfitrion ? "ROJO" : "AZUL";
		return {yo: yo, rival: rival,
			aviso: "Eres el " + yo + (anfitrion ? " (anfitrión)" : " (invitado)"),
			sala: "Serás el " + yo + " (" + (anfitrion ? "anfitrión" : "invitado") + "); el " + (anfitrion ? "invitado" : "anfitrión") + " será el " + rival + ".",
			colorYo: U.COLOR[yo], colorRival: U.COLOR[rival]};
	},

	/** Etiqueta fija junto al orbe de vida de un jugador: «Tú · AZUL» / «Rival · ROJO» (según el rol de esta pantalla). */
	etiquetaLado: function(owner) {
		var U = Game.RedUI, azul = (owner === Game.PLAYER), yo = (owner === Game.duenoLocal());
		return {texto: (yo ? "Tú" : "Rival") + " · " + (azul ? "AZUL" : "ROJO"), color: azul ? U.COLOR.AZUL : U.COLOR.ROJO};
	},

	/** Aviso centrado unos segundos al empezar la partida: «Eres el AZUL (anfitrión)» / «Eres el ROJO (invitado)». */
	avisarColor: function(anfitrion) {
		var U = Game.RedUI, c = U.colores(anfitrion), e = U.el("red-color-aviso");
		U.avisoHasta = Game.Red.ahora() + U.AVISO_MS;
		if (!e) return;
		e.textContent = c.aviso;
		e.style.color = c.colorYo;
		e.style.borderColor = c.colorYo;
		e.hidden = false;
	},

	el: function(id) { return (typeof document !== "undefined") ? document.getElementById(id) : null; },

	texto: function(id, t) { var e = Game.RedUI.el(id); if (e) e.textContent = t; },

	mostrar: function(id, si) { var e = Game.RedUI.el(id); if (e) e.hidden = !si; },

	/** Mensaje bajo los botones del panel (`error` = en rojo). */
	estado: function(t, error) {
		var e = Game.RedUI.el("red-estado");
		if (!e) return;
		e.textContent = t || "";
		e.className = "red-estado" + (error ? " error" : "");
	},

	/** Se abre el panel «En red» del título: sin transporte avisa de que la conexión no está disponible. */
	alMostrar: function() {
		var U = Game.RedUI, campo = U.el("red-apodo");
		if (campo) campo.value = Game.Red.apodoLocal();
		U.mostrar("red-aviso", !Game.Red.disponible());
		if (!Game.Red.sesion) { U.mostrar("red-sala", false); U.estado(""); }
	},

	/** Botones del panel (data-red): crear, unirse, volver. */
	accion: function(v) {
		var U = Game.RedUI;
		if (v === "volver") {
			Game.Red.cerrar();
			U.mostrar("red-sala", false);
			U.estado("");
			Game.Titulo.irA("versus", "red");
			return;
		}
		if (!Game.Red.disponible()) {
			U.mostrar("red-aviso", true);
			U.estado("La conexión en red aún no está disponible.", true);
			return;
		}
		if (v === "crear") U.crear();
		else if (v === "unirse") U.unirse();
	},

	/** Anfitrión: crea la sala con las reglas de este cliente y muestra el código. */
	crear: function() {
		var U = Game.RedUI;
		Game.aplicarModo("red");
		var s = Game.Red.crearSala(Game.instance.redGanchos());
		if (!s) { U.estado("No se pudo crear la sala.", true); return; }
		U.texto("red-codigo", s.codigo);
		U.texto("red-micolor", U.colores(true).sala);
		U.mostrar("red-sala", true);
		U.estado("Esperando al otro jugador…");
	},

	/** Invitado: se une a la sala del código escrito. */
	unirse: function() {
		var U = Game.RedUI, campo = U.el("red-campo"), codigo = Game.Red.normalizarCodigo(campo ? campo.value : "");
		if (!Game.Red.codigoValido(codigo)) { U.estado("El código de la sala son 5 letras.", true); return; }
		Game.aplicarModo("red");
		U.mostrar("red-sala", false);
		var s = Game.Red.unirse(Game.instance.redGanchos(), codigo);
		if (!s) { U.estado("No se pudo conectar.", true); return; }
		U.estado("Conectando… " + U.colores(false).sala);
	},

	/** Intro en el campo del código = unirse; en el del apodo, solo se sale del campo. */
	tecla: function(e) {
		if (e.target && e.target.id === "red-apodo") {
			if (e.keyCode !== 13) return false;
			e.target.blur();
			return true;
		}
		if (e.keyCode === 13) { Game.RedUI.accion("unirse"); return true; }
		return false;
	},

	/** El apodo se guarda mientras se escribe; al salir del campo se ve tal como quedó. */
	setup: function() {
		var campo = Game.RedUI.el("red-apodo");
		if (!campo || !campo.addEventListener) return;
		campo.addEventListener("input", function() { Game.Red.fijarApodo(campo.value); }, false);
		campo.addEventListener("blur", function() { campo.value = Game.Red.fijarApodo(campo.value); }, false);
	},

	/** Cambió el estado de la sesión: panel del título y recuadro de pausa. */
	alEstado: function() {
		var U = Game.RedUI, s = Game.Red.sesion;
		if (!s) { U.mostrar("red-pausa", false); return; }
		switch (s.estado) {
		case "esperando": U.estado(s.rol === "anfitrion" ? "Esperando al otro jugador…" : "Conectando… " + U.colores(false).sala); break;
		case "conectando": U.estado("Conectando…" + (s.rol === "anfitrion" ? "" : " " + U.colores(false).sala)); break;
		case "pausada": if (!U.enPausa && Game.Sound) Game.Sound.play("NET_LOST"); U.segundosMostrados = -1; U.pintarPausa(); break;
		case "jugando":
		case "terminada": U.mostrar("red-pausa", false); break;
		case "cerrada": U.mostrar("red-pausa", false); break;
		default: break;
		}
		U.enPausa = s.estado === "pausada";
		if (s.estado === "pausada") U.mostrar("red-pausa", true);
	},

	/** Cada fotograma: la cuenta regresiva de la pausa. */
	actualizar: function() {
		var s = Game.Red.sesion;
		if (Game.RedUI.avisoHasta && Game.Red.ahora() >= Game.RedUI.avisoHasta) { Game.RedUI.avisoHasta = 0; Game.RedUI.mostrar("red-color-aviso", false); }
		if (!s || s.estado !== "pausada") return;
		var seg = Math.ceil(s.restante() / 1000);
		if (seg !== Game.RedUI.segundosMostrados) { Game.RedUI.segundosMostrados = seg; Game.RedUI.pintarPausa(); }
	},

	pintarPausa: function() {
		var e = Game.RedUI.el("red-pausa"), s = Game.Red.sesion;
		if (!e || !s) return;
		var seg = Math.ceil(s.restante() / 1000);
		e.innerHTML = '<h2>Partida en pausa</h2><p class="note">Se perdió la conexión. Nadie puede jugar mientras tanto.</p>' +
			'<div class="red-cuenta">' + seg + ' s</div>' +
			'<p class="note">Si no se restablece a tiempo, quien siga conectado gana por abandono (si se cayeron los dos, la partida se anula).</p>';
		e.hidden = false;
	},

	/** La partida empezó (o se reanudó tras reconectar): se quita lo del título. */
	alEmpezar: function() {
		Game.RedUI.mostrar("red-sala", false);
		Game.RedUI.estado("");
		var s = Game.Red.sesion;
		if (s && !s.iniciadaAviso) { s.iniciadaAviso = true; if (Game.Sound) Game.Sound.play("NET_JOIN"); Game.RedUI.avisarColor(!!s.anfitrion); }   // el aviso de color, una vez por sesión
		Game.RedUI.mostrar("red-pausa", !!(s && s.estado === "pausada"));
	},

	/** El anfitrión no deja entrar: versiones distintas (lo ven los dos) o sala llena (solo quien llega). */
	rechazo: function(info) {
		var llena = info.motivo === "llena", proto = info.motivo === "protocolo";
		var txt = llena ? "La sala ya está completa" : proto ? "Protocolo de red distinto: el anfitrión usa el " + info.protocoloAnfitrion + " y el invitado el " + info.protocoloInvitado +
			". Los dos deben abrir la misma versión del juego." : "Versiones distintas: el anfitrión usa la ver " + info.versionAnfitrion + " y el invitado la ver " + info.versionInvitado +
			". Los dos deben abrir la misma versión del juego.";
		if (!llena && Game.Pwa && Game.Pwa.buscar) Game.Pwa.buscar();   // puede que aquí falte actualizar (js/interfaz/pwa.js)
		var s = Game.Red.sesion;
		if (s && s.iniciada) {   // reconexión con otra versión: se enseña en el recuadro de pausa
			var e = Game.RedUI.el("red-pausa");
			if (e) { e.innerHTML = '<h2>' + (llena ? "No se pudo volver" : proto ? "Protocolo distinto" : "Versiones distintas") + '</h2><p class="note">' + txt + '</p>'; e.hidden = false; }
		} else
			Game.RedUI.estado(txt, true);
	},

	error: function(mensaje) { Game.RedUI.estado(mensaje, true); }
};
