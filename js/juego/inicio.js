"use strict";

/*
 * Arranque del juego (window.onload): opciones, menús, mazos, recursos, sonido y bucle de jaws. (26-nov-2026: salió de js/juego/main.js.)
 */

/** Whether or not game sounds are muted. */
Game.isMuted = false;  // the music starts when the game loads (or at the first click/key, if the browser blocks it)

window.onload = function() {
	// prevent default key actions
	jaws.preventDefaultKeys(["z", "enter", "x", "backspace", "delete", "f1", "f5", "up", "down", "left", "right"]);

	// ?seed=N in the address: the same game again (shuffle, elements, who starts)
	var m = /[?&]seed=(\d+)/.exec(window.location.search || "");
	if (m)
		Game.settings.SEED = Number(m[1]);

	// ?nivel=leyenda (aprendiz, guardian, hechicero, leyenda): nivel de la IA contra la CPU (se guarda como el elegido en el título)
	var mn = /[?&]nivel=([a-zA-Z]+)/.exec(window.location.search || "");
	if (mn) Game.guardarNivel(mn[1].toUpperCase().replace("Á", "A").replace("Ú", "U"));

	// options menu (with the rules) and the card lists of the piles
	Game.loadHelp();
	Game.isMuted = Game.Sound.silencioGuardado();   // Opciones → Sonido → Silencio
	if (Game.Vida) Game.Vida.setup();   // efectos de los menús y la Aventura (js/grafica/vida.js)
	if (Game.Adornos) Game.Adornos.cargar();   // tablero, fundas y bordes comprados en la Aventura
	if (Game.Ambiente) Game.Ambiente.setup();   // después de leer la opción «Fondos pintados»
	Game.updateHelpDisplay();
	Game.updateRuleDisplay();
	Game.updateAIStyleDisplay();
	Game.Menu.setup();
	Game.Viewer.setup();
	Game.Premios.setup();   // estas dos, antes que las demás pantallas: Esc cierra primero la que esté encima
	Game.BancoUI.setup();
	Game.Titulo.setup();
	Game.Tutorial.setup();
	Game.Consejos.setup();
	if (Game.FinPartida) Game.FinPartida.setup();
	if (Game.MapaUI) { Game.MapaUI.setup(); Game.NovelaUI.setup(); Game.TiendaUI.setup(); Game.Globos.setup(); }
	Game.Historial.setup();
	Game.Central.setup();
	Game.Clave.setup();
	Game.EstadisticasUI.setup();
	if (Game.NfcUI) Game.NfcUI.setup();
	if (Game.ChipsUI) Game.ChipsUI.setup();   // antes que LectorUI: Esc cierra primero el panel de encima
	if (Game.LectorUI) Game.LectorUI.setup();

	// MENÚ PRINCIPAL (fase C): jaws arranca igual (carga recursos y llama a Game.setup), pero la partida solo se crea cuando hay modo
	// (Game.setup mira Game.modo). ?modo=cpu|local|pruebas entra directo, sin menú; sin él se ve el título y no suena la música.
	// Las opciones guardadas (Game.loadOptions) solo se aplican en el modo de pruebas; los bonos guardados (Game.cargarBonos) en todos los modos (Game.aplicarModo).
	var mm = /[?&]modo=(cpu|local|pruebas)(?:&|$)/.exec(window.location.search || "");
	if (mm && mm[1] !== "pruebas" && Game.aplicarModo(mm[1]))
		Game.Titulo.ocultar();
	else {
		Game.enMenu = true;
		Game.Titulo.mostrar();   // pide la música de menú (suena en cuanto el navegador lo permita: primera interacción)
		if (mm) Game.Clave.pedir(function() { Game.elegirModo("pruebas"); });   // ?modo=pruebas pide la contraseña
	}

	// keep the plain card data of each deck: every card dealt/drawn is a new Card built from it
	Game.loadDecks();

	// card illustrations: only the files listed in js/datos/imagenes_cartas.js exist (no request for missing ones); they are NOT preloaded
	// here: each game loads only the ones of its two decks (Game.Image.preloadCardArt in restart)
	Game.updateDefaultCardImage();
	for (var i = 0, len = Game.cardData.length; i < len; i++) {
		var cid = Number(Game.cardData[i].id);
		if (!(Math.floor(cid) === cid && cid >= 1 && cid <= Game.MAX_CARD_ID) && window.console)
			console.warn("Card id out of range (1-" + Game.MAX_CARD_ID + "): " + Game.cardData[i].id + " (" + Game.cardData[i].name + ")");
	}

	Game.Image.addAssets();
	Game.Sound.setup();

	jaws.start(Game, {fps: Game.settings.FPS});
}
