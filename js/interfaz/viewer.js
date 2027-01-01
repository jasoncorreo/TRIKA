"use strict";

/**
 * Options menu (top-right corner) and the lists of cards of the graveyard and "Destierro" piles.
 * Both are HTML over the canvas. The game is reached through Game.instance (see Game.setup).
 */

/** Options menu: opens and closes with its button, the key O or a click outside it (Esc closes it). */
Game.Menu = {
	toggle: function() {
		var panel = document.getElementById("menu-panel");
		if (panel && !panel.hidden) Game.Sound.play("PANEL_CLOSE");
		if (panel)
			panel.hidden ? Game.Menu.open() : Game.Menu.close();
	},
	open: function() {
		var panel = document.getElementById("menu-panel");
		if (panel && panel.hidden) Game.Sound.play("PANEL_OPEN");
		if (panel && panel.hidden && Game.BancoUI) Game.BancoUI.menu();   // herramientas de prueba, si es un duelo de prueba
		if (panel && panel.hidden && Game.Abandonar) Game.Abandonar.menu();   // Rendirse / Abandonar según haya partida en curso
		if (panel)
			panel.hidden = false;
	},
	close: function() {
		var panel = document.getElementById("menu-panel");
		if (panel)
			panel.hidden = true;
		var seccion = document.getElementById("opciones-sec");   // «Opciones…» vuelve a quedar plegada
		if (seccion)
			seccion.hidden = true;
	},
	setup: function() {
		var button = document.getElementById("menu-btn");
		if (button)
			button.addEventListener("click", function(e) { e.stopPropagation(); Game.Menu.toggle(); }, false);
		document.addEventListener("mousedown", function(e) {
			var menu = document.getElementById("menu");
			if (menu && !menu.contains(e.target))
				Game.Menu.close();
		}, false);
	}
};

/**
 * List of the cards of a pile: a player's graveyard, or the "Destierro" zone of both players.
 * The graveyard buttons ("A la mano", "A la mano del rival", "Exhumar", "Desterrar") only work when an ability allows it;
 * Game.settings.GRAVEYARD_ACTIONS = true enables them for testing.
 */
Game.Viewer = {
	kind: undefined,
	owner: undefined,
	/** Message of the last graveyard action (e.g. full hand), shown on top of the list. */
	notice: "",

	isOpen: function() {
		var box = document.getElementById("viewer");
		return !!box && !box.hidden;
	},

	/**
	 * Opens the list.
	 * @param {string} kind "graveyard" or "exile"
	 * @param {bool} owner for a graveyard: the player (Game.PLAYER/Game.OPPONENT)
	 */
	open: function(kind, owner) {
		Game.Viewer.notice = "";
		Game.Viewer.kind = kind;
		Game.Viewer.owner = owner;
		Game.Viewer.render();
		Game.Sound.play(kind === "graveyard" || kind === "exile" ? "PILE_OPEN" : "PANEL_OPEN");
		var box = document.getElementById("viewer");
		if (box)
			box.hidden = false;
		Game.Menu.close();
	},

	close: function() {
		var box = document.getElementById("viewer");
		if (box && box.hidden === false) Game.Sound.play("PANEL_CLOSE");
		if (box)
			box.hidden = true;
	},

	/** HTML of a rank (10 is shown as "X"; 6 and 9 are underlined so they can be told apart upside down). */
	rank: function(value) {
		if (value == 10)
			return "X";
		return (value == 6 || value == 9) ? "<u>" + value + "</u>" : String(value);
	},

	/** Escapes text for HTML. */
	esc: function(text) {
		return String(text === undefined ? "" : text).replace(/[&<>"']/g, function(c) {
			return {"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c];
		});
	},

	/** HTML of one card. */
	tile: function(card, index, actions) {
		var V = Game.Viewer;
		var color = (card.owner === Game.PLAYER) ? "blue" : "red";
		var image = Game.getCardImageFile(card.id);
		var html = '<div class="tile ' + color + '">' +
			'<div class="art" style="background-image: url(\'' + image + '\'), url(\'' + Game.DEFAULT_CARD_IMAGE + '\')">' +
			'<span class="mana" title="Maná">' + card.mana + '</span>' +
			'<span class="rk top">' + V.rank(card.ranks[0]) + '</span>' +
			'<span class="rk right">' + V.rank(card.ranks[1]) + '</span>' +
			'<span class="rk bottom">' + V.rank(card.ranks[2]) + '</span>' +
			'<span class="rk left">' + V.rank(card.ranks[3]) + '</span>' +
			'</div>' +
			'<div class="name">' + V.esc(card.name) + '</div>';
		if (card.originalOwner !== undefined && card.originalOwner !== card.deckOwner)
			html += '<div class="tag">Del mazo ' + (card.originalOwner === Game.PLAYER ? 'azul' : 'rojo') + ': vuelve a su dueño al terminar la partida</div>';
		// its ability: in force now (without limit or with turns left), or how long it lasts once triggered
		var left = (Game.instance && Game.instance.abilityTurnsLeft) ? Game.instance.abilityTurnsLeft(card) : 0;
		if (left === Infinity && Game.Viewer.kind === "graveyard")
			html += '<div class="tag aura">\u221E Aura activa en el cementerio</div>';
		else if (left > 0 && left !== Infinity)
			html += '<div class="tag aura">\u23F3 Habilidad activa: ' + V.turnsText(left) + '</div>';
		else if (card.turnos > 0)
			html += '<div class="tag">\u23F3 Su habilidad dura ' + card.turnos + (card.turnos === 1 ? ' turno' : ' turnos') + '</div>';
		if (card.exileReason)
			html += '<div class="tag">' + (card.exileReason === "sacrificio" ? "Sacrificada" : "Desterrada") + '</div>';
		html += '<div class="hab">' + V.esc(card.hability || "") + '</div>';
		if (actions) {
			var game = Game.instance;
			// "A la mano" and "Desterrar": only for testing (GRAVEYARD_ACTIONS)
			var allowed = !!(Game.settings.GRAVEYARD_ACTIONS && game && game.humanTurnOwner() === Game.Viewer.owner);
			var off = allowed ? '' : ' disabled title="' + (Game.settings.GRAVEYARD_ACTIONS ?
				'Solo en el turno de este jugador' : 'Solo con una habilidad que lo permita') + '"';
			// EXHUMAR: a rule of the game, always in your turn before placing (does not depend on GRAVEYARD_ACTIONS)
			var canExhume = !!(game && game.canExhume && game.canExhume(Game.Viewer.owner));
			var exMana = (game && game.exhumeMana) ? game.exhumeMana(Game.Viewer.owner, card) : Game.exhumeMana(card);   // con UMBRAL suma el extra
			var exOff = canExhume ? '' : ' disabled title="' + (Engine.rule(Game, "BONUS_EXHUMAR") ?
				'Solo desde tu propio cementerio, en tu turno y antes de colocar' : 'Regla desactivada') + '"';
			var exTitle = canExhume ? ' title="Exhumar: sacrifica esta carta de tu cementerio (+' + exMana + ' de maná' + (Engine.rule(Game, "EXHUMAR_LIFE_COST") ? ', −' + Engine.rule(Game, "EXHUMAR_LIFE_COST") + ' de vida' : '') + ') y va al Destierro, sin su habilidad"' : '';
			// "A la mano del rival": also from the rival's graveyard (the target is always the hand of the rival of the player in turn,
			// see onAction); it needs GRAVEYARD_ACTIONS and a person acting, but not that the graveyard is the own one
			var rivalOk = !!(Game.settings.GRAVEYARD_ACTIONS && game && game.humanTurnOwner() !== undefined);
			var rOff = rivalOk ? '' : ' disabled title="' + (Game.settings.GRAVEYARD_ACTIONS ?
				'Solo en el turno de una persona' : 'Solo con una habilidad que lo permita') + '"';
			var rTitle = rivalOk ? ' title="La carta pasa a la mano del rival (del jugador que no tiene el turno) y es suya hasta el final de la partida"' : '';
			html += '<div class="acts">' +
				'<button data-act="hand" data-i="' + index + '"' + off + '>A la mano</button>' +
				'<button data-act="rivalhand" data-i="' + index + '"' + rOff + rTitle + '>A la mano del rival</button>' +
				'<button data-act="exhume" data-i="' + index + '"' + exOff + exTitle + '>Exhumar (+' + exMana + (Engine.rule(Game, "EXHUMAR_LIFE_COST") ? ' / −' + Engine.rule(Game, "EXHUMAR_LIFE_COST") + '♥' : '') + ')</button>' +
				'<button data-act="exile" data-i="' + index + '"' + off + '>Desterrar</button>' +
				'</div>';
		}
		return html + '</div>';
	},

	/** Tabla de la ayuda con los bonos nuevos y los multiplicadores (textos y valores de Game.BONUS_OPTIONS, en vivo). */
	bonosNuevosTabla: function() {
		var V = Game.Viewer, html = '<table class="bonus-table"><tr><th>Texto</th><th>Cuándo</th><th>Da</th></tr>';
		for (var i = 0; i < Game.BONUS_OPTIONS.length; i++) {
			var o = Game.BONUS_OPTIONS[i], on = Game.ruleOptionOn(o);
			if (o.grupo === "existentes" || o.grupo === "victorias") continue;
			html += '<tr' + (on ? '' : ' class="off"') + '><td class="t">' + V.esc(o.texto) + '</td><td>' + V.esc(o.desc()) + (on ? '' : ' <i>(desactivado)</i>') +
				'</td><td class="v">' + V.esc(o.valor()) + '</td></tr>';
		}
		return html + '</table>';
	},

	/** Ayuda de las victorias alternativas (Nexos y Tríada): qué son y cómo se ven; una apagada se marca. */
	finAyuda: function() {
		var R = function(k) { return Engine.rule(Game, k); };
		return '<p class="note">Pierdes si:</p><ul class="note">' +
			'<li><b>Vida:</b> llegas a 0 o menos. Si os pasa a los dos en la misma jugada, es empate.</li>' +
			'<li><b>Maná:</b> al pagar una carta tu maná queda en 0 o menos, aunque esa jugada fuera a ganar.</li>' +
			(R("EMPTY_DECK_LOSS") ? '<li><b>Mazo:</b> al empezar tu turno te toca robar y tu mazo está vacío. Vaciar el mazo no te hace perder: aún juegas ese turno. ' +
				'No hay robo en tu primer turno' + (R("MAX_HAND") > 0 ? ' ni con la mano llena (' + R("MAX_HAND") + ' cartas).' : '. La mano no tiene límite.') + '</li>' : '') +
			'<li><b>Sin jugadas:</b> en tu turno no puedes colocar ninguna carta, ni sacrificando ni exhumando.</li>' +
			'<li><b>Rendición</b> o abandono de una partida en red.</li></ul>' +
			'<p class="note">También puedes ganar con una victoria alternativa. Al terminar una jugada se mira primero la vida, luego la Tríada Perfecta y después la Conquista de Nexos.</p>';
	},

	/** Ayuda de las victorias alternativas (Nexos y Tríada). */
	victoriasAyuda: function() {
		var V = Game.Viewer, R = function(k) { return Engine.rule(Game, k); };
		var nota = function(on, html) { return '<p class="note' + (on ? '' : ' off') + '">' + html + (on ? '' : ' <i>(desactivada)</i>') + '</p>'; };
		return nota(R("VICTORIA_NEXOS"), '<b>¡CONQUISTA DE NEXOS!</b> Ganas al terminar tu jugada si tienes cartas de tu color en las ' + Engine.nexusCells(Game).length +
				' esquinas del tablero (las casillas Nexo), aunque el rival conserve toda su vida. Cada esquina tuya brilla con tu color y late más fuerte con 2 y con 3; ' +
				'cuando tienes 3, tu rival ve el aviso «¡3 Nexos! Protege la cuarta esquina». Una esquina se pierde si te la capturan o sale en una línea.' +
				(Game.NEXOS_VIDA_CIERRE > 0 ? ' Solo vale mientras los dos jugadores tengan más de ' + Game.NEXOS_VIDA_CIERRE + ' de vida: cuando uno baja a ' + Game.NEXOS_VIDA_CIERRE + ' o menos, las esquinas se apagan y ya no se gana por ellas.' : '')) +
			nota(R("VICTORIA_TRIADA"), '<b>¡TRÍADA PERFECTA!</b> Junto a la placa de cada jugador hay tres marcadores: ─ horizontal, │ vertical y ╱ diagonal (las dos diagonales cuentan igual). ' +
				'Cada línea que formas enciende el marcador de su dirección. Si el rival forma una línea, se te apagan los tres. ' +
				'Ganas al terminar tu jugada con los tres encendidos.');
	},

	/**
	 * HTML of the help "Bonos de maná": each bonus with its text on the screen and its value (read live from the rules,
	 * so it follows the constants BONUS_* / *_VALUE; a bonus that is turned off is marked).
	 */
	bonusHelp: function() {
		var V = Game.Viewer, R = function(k) { return Engine.rule(Game, k); };
		var T = function(tipo, nivel) { return V.esc(Game.bonusText({tipo: tipo, nivel: nivel})); };
		var lv = R("BONUS_ELEMENTAL_LEVELS");
		var play = [
			["PLUS", T("PLUS"), "+1 por cada carta que sale del tablero más allá de " + Game.LINE_LENGTH + " (sumando las líneas)", "+1 por carta"],
			["SUPER", T("SUPER"), "+1 por cada carta capturada más allá de la primera", "+1 por carta"],
			["ELEMENTAL", T("ELEMENTAL", 1) + " / " + T("ELEMENTAL", 2) + " / " + T("ELEMENTAL", 3),
				"Línea con todas las cartas elementales (el elemento de la carta, no el de la casilla; una neutral lo anula): todas distintas / al menos dos iguales / todas iguales", "+" + lv.join(" / +") + " por línea"],
			["DOMINIO", T("DOMINIO"), R("DOMINIO_MODE") === "attack" ? "Capturar con un lado cuyo valor impreso es X (10)" : "Capturar una carta por su lado X (10): una X debilitada (−1 por estar en una casilla de otro elemento) vencido por un valor mayor, p. ej. un A normal", "+" + R("DOMINIO_VALUE") + " por carta"],
			["HUMILLACION", T("HUMILLACION"), "Capturar con un lado cuyo valor impreso es 1 (muy raro)", "+" + R("HUMILLACION_VALUE") + " por carta"],
			["NEXO", T("NEXO"), "Colocar una carta en una casilla Nexo (las 4 esquinas, de baldosa más clara y sin elemento)", "+" + R("NEXO_VALUE")],
			["COMBO", T("COMBO"), "+1 por cada tipo de bono de jugada más allá del primero (Nexo no cuenta)", "+1 por tipo" + (R("COMBO_MAX") != null ? " (máx. " + R("COMBO_MAX") + ")" : "")]
		];
		var res = [
			["FURIA", T("FURIA"), R("FURIA_DAMAGE_PER_MANA") == 1 ? "Recibes daño: ganas 1 de maná por cada punto de vida que pierdes en ese golpe (no si te deja sin vida)" :
				"Recibes daño: ganas maná por cada " + R("FURIA_DAMAGE_PER_MANA") + " de daño de ese golpe (no si te deja sin vida)", R("FURIA_DAMAGE_PER_MANA") == 1 ? "+1 por daño" : "+1 por cada " + R("FURIA_DAMAGE_PER_MANA")],
			["EXHUMAR", T("EXHUMAR"), "En tu turno, antes de colocar: sacrifica una o más cartas de tu cementerio (van al Destierro" + (R("EXHUMAR_TRIGGERS") ? "; activan «Al sacrificar»" : "; sin su efecto de sacrificio") + "). Botón «Exhumar» de cada carta en la lista del Cementerio (una a una); " + ((R("EXHUMAR_PER_TURN") === null || R("EXHUMAR_PER_TURN") === undefined) ? "sin límite" : R("EXHUMAR_PER_TURN") + " por turno"), (R("EXHUMAR_VALUE") === null || R("EXHUMAR_VALUE") === undefined) ? "su coste" : "+" + R("EXHUMAR_VALUE") + " por carta"],
			["TEMPLANZA", T("TEMPLANZA"), "Al empezar tu turno, si en el anterior no hiciste ninguna acción de maná (sacrificar o Exhumar); no en el primer turno", "+" + R("TEMPLANZA_VALUE")]
		];
		var table = function(rows) {
			var html = '<table class="bonus-table"><tr><th>Texto</th><th>Cuándo</th><th>Maná</th></tr>';
			for (var i = 0; i < rows.length; i++) {
				var on = R("BONUS_" + rows[i][0]) !== false;
				html += '<tr' + (on ? '' : ' class="off"') + '><td class="t">' + rows[i][1] + '</td><td>' + V.esc(rows[i][2]) +
					(on ? '' : ' <i>(desactivado)</i>') + '</td><td class="v">' + V.esc(rows[i][3]) + '</td></tr>';
			}
			return html + '</table>';
		};
		return '<p class="note">Cada bono suma maná a quien lo recibe, se anuncia con su texto y sus partículas viajan al orbe de maná. ' +
			'Si una jugada da varios salen uno tras otro (de menor a mayor) y COMBO al final. Quien pierde por maná no recibe bonos. ' +
			'El maná del orbe sube cuando llegan las partículas de cada bono.</p>' +
			'<h3>Bonos de la jugada (los recibe quien coloca)</h3>' + table(play) +
			'<p class="note' + (R("VOLATILE_MANA") ? '' : ' off') + '"><b>Maná volátil:</b> el maná de estos bonos (salvo HUMILLACIÓN y NEXO) caduca al final de tu siguiente turno si no lo gastas; ' +
			'al pagar se gasta primero. Se ve como «⚡N» junto a tu orbe de maná (late cuando está a punto de caducar).' + (R("VOLATILE_MANA") ? '' : ' <i>(desactivado)</i>') + '</p>' +
			'<h3>Bonos de recursos</h3>' + table(res) +
			'<h3>Más bonos y multiplicadores</h3>' + V.bonosNuevosTabla() +
			'<h3>Cómo termina la partida</h3>' + V.finAyuda() + '<h3>Victorias alternativas</h3>' + V.victoriasAyuda() + '<h3>Regla de apertura</h3><p class="note' + (R("SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE") > 0 ? '' : ' off') + '">' +
			'<b>Regla de colocación:</b> la primera carta del segundo jugador no puede colocarse en las casillas de los lados ' +
			'(arriba, abajo, izquierda, derecha) de la primera carta de quien empieza. Esas casillas se ven atenuadas y con un escudo en ese turno;' +
			'las diagonales sí se permiten.' + (R("SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE") > 0 ? '' : ' <i>(desactivada)</i>') + '</p>' +
			(R("FIRST_CARD_PROTECTED") ? '<p class="note"><b>Primera carta protegida:</b> la primera carta colocada en el tablero no puede ser capturada ' +
			'en el siguiente turno (el primer turno del rival). Se ve con un escudo y un brillo azul en su marco, que desaparecen al terminar ese turno.</p>' : '') +
			'<h3>Subasta de inicio</h3><p class="note' + (R("START_AUCTION") ? '' : ' off') + '">' + (Engine.auctionMode(Game) === "cartas" ?
			'Cada jugador roba sus 7 cartas y las ve. En secreto y a la vez, cada uno elige de 0 a ' + Engine.auctionMaxCards(Game) + ' cartas de su mano como oferta; solo se revela cuántas. ' +
			'Empieza quien ofrece más: sus cartas ofrecidas van al Destierro boca arriba, sin dar maná y sin activar habilidades (no es un sacrificio). ' +
			'Quien pierde recupera sus cartas sin enseñarlas. Si empatan (también 0 contra 0), se sortea quién empieza: el ganador del sorteo destierra su oferta y el otro la recupera.' :
			'Antes de empezar, y después de ver su mano inicial, cada jugador ofrece en secreto maná por iniciar (de 0 a ' + Engine.auctionMaxBid(Game) + '). ' +
			'Empieza quien ofrece más y se le descuenta lo ofrecido; el otro no paga nada. Si empatan, se sortea quién empieza (y paga su oferta).') + (R("START_AUCTION") ? '' : ' <i>(desactivada)</i>') + '</p>' +
			'<h3>Protección de la primera carta</h3><p class="note' + (R("SOLO_PROTECTION") ? '' : ' off') + '">' +
			(R("SOLO_PROTECTION_FIRST_ONLY") ? 'La primera carta de la partida' : 'Una carta colocada sin ninguna carta a sus lados') +
			' bloquea las casillas de sus lados (arriba, derecha, abajo, izquierda) para el rival durante su siguiente turno ' +
			'(se ven atenuadas y con un escudo): no puede colocar ahí, así que no puede voltearla. La carta lleva un escudo y un brillo azul. Si el bloqueo dejara al rival sin ninguna casilla libre, se levanta ese turno.' +
			(R("SOLO_PROTECTION") ? (R("SOLO_PROTECTION_FIRST_ONLY") ? '' : ' <i>(protección en solitario: toda la partida)</i>') : ' <i>(desactivada)</i>') + '</p>';
	},

	/** "queda 1 turno" / "quedan N turnos". */
	turnsText: function(n) {
		return (n === 1) ? 'queda 1 turno' : 'quedan ' + n + ' turnos';
	},

	/** HTML of one ability (lists "Historial de habilidades activadas" and "Habilidades activas"). */
	abilityRow: function(card, owner, code, label, where, faded) {
		var V = Game.Viewer;
		return '<div class="arow ' + (owner === Game.PLAYER ? 'blue' : 'red') + (faded ? ' ended' : '') + '"><div class="top">' +
			'<span class="num">' + V.esc(label) + '</span>' +
			'<span class="who">' + V.esc(card.name) + ' (' + (owner === Game.PLAYER ? 'azul' : 'rojo') + ')</span>' +
			'<span class="trig">' + V.esc((Game.TRIGGERS[code] || "Habilidad").replace(/,$/, "")) + '</span>' +
			'<span class="where">' + V.esc(where) + '</span></div>' +
			'<div class="txt">' + V.esc(card.hability || "") + '</div></div>';
	},

	/** HTML of a list of cards (the newest first). */
	section: function(title, cards, actions) {
		var html = '<h3>' + Game.Viewer.esc(title) + ' (' + cards.length + ')</h3>';
		if (cards.length < 1)
			return html + '<p class="empty">No hay cartas.</p>';
		html += '<div class="grid">';
		for (var i = cards.length - 1; i >= 0; i--)
			html += Game.Viewer.tile(cards[i], i, actions);
		return html + '</div>';
	},

	/**
	 * Moves of the abilities, for testing: [from (whose, zone), to (whose, zone), text].
	 * "rival" and "tú" are relative to the player in turn.
	 */
	MOVES: [
		["rival", "hand", "rival", "graveyard", "Mano del rival → su cementerio (al azar)"],
		["rival", "deck", "rival", "graveyard", "Mazo del rival → su cementerio (la de arriba)"],
		["rival", "hand", "rival", "exile", "Desterrar de la mano del rival (al azar)"],
		["rival", "graveyard", "rival", "exile", "Desterrar del cementerio del rival (la última)"],
		["rival", "deck", "rival", "exile", "Desterrar del mazo del rival (la de arriba)"],
		["rival", "hand", "me", "hand", "Mano del rival → tu mano (al azar)"],
		["rival", "graveyard", "me", "hand", "Cementerio del rival → tu mano (la última)"],
		["rival", "deck", "me", "hand", "Mazo del rival → tu mano (la de arriba)"],
		["me", "hand", "me", "graveyard", "Tu mano → tu cementerio (al azar)"],
		["me", "deck", "me", "graveyard", "Tu mazo → tu cementerio (la de arriba)"],
		["me", "hand", "me", "exile", "Desterrar de tu mano (al azar)"],
		["me", "deck", "me", "exile", "Desterrar de tu mazo (la de arriba)"],
		["me", "graveyard", "me", "exile", "Desterrar de tu cementerio (la última)"],
		["me", "graveyard", "me", "deck", "Tu cementerio → tu mazo (la última, a un lugar al azar)"]
	],

	/** Text of the last move made in the testing panel. */
	lastMove: "",

	render: function() {
		var V = Game.Viewer;
		var box = document.getElementById("viewer");
		var game = Game.instance;
		if (!box || !game)
			return;
		var body, title;
		if (V.kind === "moves") {
			title = "Habilidades: mover cartas (pruebas)";
			var me = game.humanTurnOwner();
			var groups = ["<h3>Sobre el rival</h3>", "<h3>Sobre ti</h3>"];
			body = '<p class="note">Actúa el jugador en turno. Las cartas del tablero están en juego y no se pueden mover.' +
				(me === undefined ? ' <b>Ahora no es el turno de una persona.</b>' : '') + '</p>';
			for (var g = 0; g < 2; g++) {
				body += groups[g] + '<div class="acts moves">';
				for (var i = 0; i < V.MOVES.length; i++) {
					var mv = V.MOVES[i];
					if ((mv[0] === "rival") !== (g === 0))
						continue;
					var fromOwner = (me === undefined) ? undefined : (mv[0] === "me" ? me : !me);
					var n = (fromOwner === undefined) ? 0 : game.zoneSize(fromOwner, mv[1]);
					var off = (me === undefined || n < 1 || !Game.settings.GRAVEYARD_ACTIONS) ? ' disabled' : '';
					body += '<button data-move="' + i + '"' + off + '>' + V.esc(mv[4]) + ' <small>(' + n + ')</small></button>';
				}
				body += '</div>';
			}
			if (V.lastMove)
				body += '<p class="note">' + V.esc(V.lastMove) + '</p>';
		} else if (V.kind === "abilityLog") {
			title = "Historial de habilidades activadas";
			var log = game.getAbilityHistory();
			body = '<p class="note">Habilidades que se activaron en esta partida, la más reciente primero. Las de una mano oculta no se anotan.</p>';
			if (log.length < 1)
				body += '<p class="empty">Todavía no se ha activado ninguna habilidad.</p>';
			else {
				body += '<div class="rows">';
				for (var li = log.length - 1; li >= 0; li--)
					body += V.abilityRow(log[li].card, log[li].owner, log[li].code, '#' + log[li].n, 'Turno ' + log[li].turn +
						(log[li].ended ? ' · terminó su duración' : log[li].turnos > 0 ? ' · dura ' + log[li].turnos + (log[li].turnos === 1 ? ' turno' : ' turnos') : ''),
						log[li].ended);
				body += '</div>';
			}
		} else if (V.kind === "abilityActive") {
			title = "Habilidades activas";
			var act = game.getActiveAbilities();
			body = '<p class="note">Efectos en vigor ahora: cartas «Mientras esta carta esté en el tablero» que están en el tablero, ' +
				'cartas «Si esta carta está en tu cementerio» que están en un cementerio, y habilidades con duración limitada ' +
				'que siguen en marcha. \u221E = sin límite; \u23F3 = turnos que le quedan (pierde uno al terminar cada turno).</p>';
			if (act.length < 1)
				body += '<p class="empty">No hay habilidades activas ahora.</p>';
			else {
				body += '<div class="rows">';
				for (var ai = 0; ai < act.length; ai++) {
					var where = (act[ai].where === "board")
						? 'Tablero · fila ' + (Math.floor(act[ai].position / Game.BOARD_SIZE) + 1) + ', columna ' + (act[ai].position % Game.BOARD_SIZE + 1)
						: (act[ai].where === "graveyard") ? 'Cementerio ' + (act[ai].owner === Game.PLAYER ? 'azul' : 'rojo')
						: 'Fuera del tablero';
					var timed = (act[ai].turnsLeft !== Infinity);
					body += V.abilityRow(act[ai].card, act[ai].owner, act[ai].card.activa, timed ? '\u23F3 ' + act[ai].turnsLeft : '\u221E',
						where + (timed ? ' · ' + V.turnsText(act[ai].turnsLeft) : ' · sin límite'));
				}
				body += '</div>';
			}
		} else if (V.kind === "bonuses") {
			title = "Bonos de maná";
			body = V.bonusHelp();
		} else if (V.kind === "bonos") {
			title = "Bonos y combos";
			body = V.bonosHtml();
		} else if (V.kind === "ruleOptions") {
			title = "Reglas de prueba";
			body = V.ruleOptionsHtml();
		} else if (V.kind === "reglas") {
			title = "Reglas y bonos";
			body = Game.AyudaReglas ? Game.AyudaReglas.html() : "";
		} else if (V.kind === "misEstadisticas") {
			title = "Mis estadísticas";
			body = Game.MisEstadisticas ? Game.MisEstadisticas.html() : "";
		} else if (V.kind === "credits") {
			title = "Créditos";
			body = V.creditsHtml();
		} else if (V.kind === "exile") {
			title = "Destierro";
			body = '<p class="note">Cartas sacrificadas (dieron maná) y desterradas por habilidades. No vuelven a la partida.</p>' +
				V.section("Azul (tú)", game.getExile(Game.PLAYER), false) +
				V.section("Rojo (rival)", game.getExile(Game.OPPONENT), false);
		} else {
			var mine = (V.owner === Game.PLAYER);
			title = mine ? "Cementerio azul (tú)" : "Cementerio rojo (rival)";
			body = (V.notice ? '<p class="note warn">' + V.esc(V.notice) + '</p>' : '') +
				'<p class="note">Cartas retiradas del tablero. <b>Exhumar</b> (sacrificar una o más cartas de tu cementerio: +' + Game.exhumeMana({mana: 0}) + ' de maná' + (Engine.rule(Game, "EXHUMAR_LIFE_COST") ? ' y −' + Engine.rule(Game, "EXHUMAR_LIFE_COST") + ' de vida' : '') + ' por carta, sin su habilidad; una carta devuelta a la mano ya no cuenta como del cementerio: se sacrifica normal, ' +
				'antes de colocar) es una regla del juego; tomarlas a la mano o desterrarlas depende de las habilidades' +
				(Game.settings.GRAVEYARD_ACTIONS ? ' (botones activos para pruebas, en el turno de este jugador).' : '.') + '</p>' +
				V.section("Cartas", game.getGraveyard(V.owner), true);
		}
		box.innerHTML = '<div class="panel"><div class="head"><h2>' + V.esc(title) + '</h2>' +
			'<button class="close" title="Cerrar (Esc)">&times;</button></div>' + body + '</div>';
		box.querySelector(".close").addEventListener("click", V.close, false);
		var moves = box.querySelectorAll("button[data-move]");
		for (var mb = 0; mb < moves.length; mb++)
			moves[mb].addEventListener("click", V.onMove, false);
		var buttons = box.querySelectorAll("button[data-act]");
		for (var b = 0; b < buttons.length; b++)
			buttons[b].addEventListener("click", V.onAction, false);
		var opts = box.querySelectorAll("[data-rule]");
		for (var ob = 0; ob < opts.length; ob++)
			opts[ob].addEventListener("click", function(e) { Game.toggleRuleOption(e.currentTarget.getAttribute("data-rule")); Game.Viewer.render(); }, false);
		var reset = box.querySelector("button.rule-reset");
		if (reset)
			reset.addEventListener("click", function() { Game.resetRuleOptions(); Game.Viewer.render(); }, false);
		// panel «Bonos y combos»: interruptores, variantes y restablecer (cambian al instante y se guardan; Game.alternarBono & co.)
		var bonosAccion = function(fn) { return function(e) { Game.Sound.play(fn(e.currentTarget) ? "BUTTON" : "INVALID"); Game.Viewer.render(); }; };
		var bt = box.querySelectorAll("[data-bono]"), vb = box.querySelectorAll("[data-variante]"), bi;
		for (bi = 0; bi < bt.length; bi++)
			bt[bi].addEventListener("click", bonosAccion(function(el) { return Game.alternarBono(el.getAttribute("data-bono")); }), false);
		for (bi = 0; bi < vb.length; bi++)
			vb[bi].addEventListener("click", bonosAccion(function(el) {
				var o = Game.bonoPorId(el.getAttribute("data-variante"));
				return !!o && Game.fijarVariante(o.id, o.variante.opciones[parseInt(el.getAttribute("data-i"), 10)].valor);
			}), false);
		var bReset = box.querySelector("button.bonos-reset");
		if (bReset)
			bReset.addEventListener("click", bonosAccion(function() { return Game.restablecerBonos(); }), false);
	},

	/** Markdown mínimo en línea: `código`, **negrita** y enlaces http(s); todo lo demás se escapa. */
	mdInline: function(s) {
		var V = Game.Viewer, out = "", re = /`([^`]+)`|\*\*([^*]+)\*\*|(https?:\/\/[^\s|<>"]+)/g, last = 0, m;
		while ((m = re.exec(s)) !== null) {
			out += V.esc(s.substring(last, m.index));
			if (m[1] !== undefined) out += '<code>' + V.esc(m[1]) + '</code>';
			else if (m[2] !== undefined) out += '<b>' + V.esc(m[2]) + '</b>';
			else out += '<a href="' + V.esc(m[3]) + '" target="_blank" rel="noopener">' + V.esc(m[3]) + '</a>';
			last = m.index + m[0].length;
		}
		return out + V.esc(s.substring(last));
	},

	/** Convierte el markdown de créditos (encabezados #/##, párrafos y tablas | |) a HTML. */
	markdownHtml: function(md) {
		var V = Game.Viewer, lines = String(md).replace(/\r/g, "").split("\n"), html = "", para = [], tabla = null;
		var cerrarPara = function() { if (para.length) { html += '<p class="note">' + V.mdInline(para.join(" ")) + '</p>'; para = []; } };
		var cerrarTabla = function() {
			if (!tabla) return;
			html += '<table class="bonus-table">';
			for (var r = 0; r < tabla.length; r++) {
				html += '<tr>';
				for (var c = 0; c < tabla[r].length; c++)
					html += (r === 0 ? '<th>' : '<td>') + V.mdInline(tabla[r][c]) + (r === 0 ? '</th>' : '</td>');
				html += '</tr>';
			}
			html += '</table>';
			tabla = null;
		};
		for (var i = 0; i < lines.length; i++) {
			var l = lines[i].replace(/\s+$/, ""), h;
			if (/^\s*\|/.test(l)) {
				cerrarPara();
				var celdas = l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|");
				for (var k = 0; k < celdas.length; k++) celdas[k] = celdas[k].replace(/^\s+|\s+$/g, "");
				if (celdas.every(function(x) { return /^:?-+:?$/.test(x); })) continue;   // línea separadora
				if (!tabla) tabla = [];
				tabla.push(celdas);
				continue;
			}
			cerrarTabla();
			if ((h = /^(#{1,2})\s+(.*)$/.exec(l)) !== null) {
				cerrarPara();
				html += (h[1].length === 1 ? '<h3>' : '<h4>') + V.mdInline(h[2]) + (h[1].length === 1 ? '</h3>' : '</h4>');
			} else if (l === "")
				cerrarPara();
			else
				para.push(l);
		}
		cerrarPara();
		cerrarTabla();
		return html;
	},

	/** HTML de la pantalla «Créditos» (Game.CREDITOS_MD, generado por tools/creditos.js desde CREDITOS.md). */
	creditsHtml: function() {
		if (typeof Game.CREDITOS_MD !== "string" || !Game.CREDITOS_MD)
			return '<p class="empty">Créditos no disponibles</p>';
		return Game.Viewer.markdownHtml(Game.CREDITOS_MD);
	},

	/**
	 * HTML del panel «Bonos y combos» (Game.BONUS_OPTIONS): tres apartados (existentes, nuevos, multiplicadores), cada bono con su interruptor
	 * Sí/No, su explicación, su valor y, si tiene, un selector de variante. De solo lectura en red (anfitrión) y en el tutorial.
	 */
	bonosHtml: function() {
		var V = Game.Viewer, ro = Game.bonosSoloLectura(), dis = ro ? ' disabled' : '';
		var avisos = {
			invitado: "Los elige el anfitrión. Aquí ves los de esta partida; los tuyos no cambian.",
			anfitrion: "No se pueden cambiar mientras dura la partida en red (los dos jugadores usan los tuyos).",
			testeador: "Estos son los bonos de la partida. Solo se cambian desde Pruebas, en las Opciones del menú principal.",
			tutorial: "En Aprender se usan siempre las reglas básicas, sin los bonos nuevos."
		};
		var grupos = [
			["existentes", "Bonos existentes", ""],
			["nuevos", "Bonos nuevos", "Dan maná, salvo ¡RETORNO!, que devuelve cartas."],
			["victorias", "Victorias alternativas", "Terminan la partida sin quitar vida (el rival pierde). Se anuncian con su propio texto y sonido."],
			["multiplicadores", "Multiplicadores", "Solo multiplican el maná de los bonos de la jugada (nunca el daño ni el maná de Sacrificio o Exhumar). Se suman entre sí: ×2 + ×2 = ×3, tope ×" + Engine.rule(Game, "MULTIPLICADOR_MAX") + "."]
		];
		var html = ro ? '<p class="note warn">' + V.esc(avisos[ro] || "") + '</p>' :
			'<p class="note">Sí/No enciende o apaga cada bono. El cambio vale al instante y queda guardado en este navegador.</p>';
		for (var g = 0; g < grupos.length; g++) {
			html += '<h3>' + V.esc(grupos[g][1]) + '</h3>' + (grupos[g][2] ? '<p class="note">' + V.esc(grupos[g][2]) + '</p>' : '');
			for (var i = 0; i < Game.BONUS_OPTIONS.length; i++) {
				var o = Game.BONUS_OPTIONS[i];
				if (o.grupo !== grupos[g][0]) continue;
				var on = Game.ruleOptionOn(o);
				html += '<div class="bono-fila' + (on ? '' : ' off') + '"><button class="rule-toggle ' + (on ? 'on' : 'off') + '" data-bono="' + o.id + '"' + dis +
					' title="Encender o apagar">' + (on ? 'Sí' : 'No') + '</button><div class="bono-cuerpo"><div><span class="bono-nombre">' + V.esc(o.texto) +
					'</span> <span class="bono-valor">' + V.esc(o.valor()) + '</span></div><div class="bono-desc">' + V.esc(o.desc()) + '</div>';
				if (o.variante) {
					var actual = Game.bonoVariante(o);
					html += '<div class="bono-var"><span>' + V.esc(o.variante.etiqueta) + ':</span>';
					for (var j = 0; j < o.variante.opciones.length; j++)
						html += '<button class="' + (o.variante.opciones[j].valor === actual ? 'on' : '') + '" data-variante="' + o.id + '" data-i="' + j + '"' + dis + '>' +
							V.esc(o.variante.opciones[j].texto()) + '</button>';
					html += '</div>';
				}
				html += '</div></div>';
			}
		}
		return html + '<div class="acts"><button class="bonos-reset"' + dis + '>Restablecer valores por defecto</button></div>';
	},

	/**
	 * HTML del submenú «Reglas de prueba» (Game.RULE_OPTIONS): cada regla con su interruptor Sí/No, su texto, qué hace y su valor.
	 * Las apagadas por defecto van en el apartado EXPERIMENTAL.
	 */
	ruleOptionsHtml: function() {
		var V = Game.Viewer;
		var table = function(experimental) {
			var html = '<table class="bonus-table rule-options"><tr><th></th><th>Regla</th><th>Qué hace</th><th>Valor</th></tr>';
			for (var i = 0; i < Game.RULE_OPTIONS.length; i++) {
				var o = Game.RULE_OPTIONS[i];
				if (Game.ruleOptionExperimental(o) !== experimental) continue;
				var on = Game.ruleOptionOn(o);
				html += '<tr' + (on ? '' : ' class="off"') + '><td><button class="rule-toggle ' + (on ? 'on' : 'off') + '" data-rule="' + o.id + '" title="Encender o apagar">' +
					(on ? 'Sí' : 'No') + '</button></td><td class="t">' + V.esc(o.texto) + '</td><td>' + V.esc(o.desc()) + '</td><td class="v">' + V.esc(o.valor()) + '</td></tr>';
			}
			return html + '</table>';
		};
		return '<p class="note">Clic en Sí/No para encender o apagar. El cambio se aplica al momento a la partida en curso (para una partida limpia, reinicia con F5) ' +
			'y se guarda en este navegador: sigue igual al volver a abrir el juego.</p>' +
			'<h3>Activas por defecto</h3>' + table(false) +
			'<h3>EXPERIMENTAL</h3><p class="note">Reglas deshabilitadas por razones especiales (equilibrio, parecido con otro bono, pruebas pendientes). ' +
			'Sus nombres se pueden reutilizar.</p>' + table(true) +
			'<div class="acts"><button class="rule-reset">Restaurar valores por defecto</button></div>';
	},

	onMove: function(e) {
		var V = Game.Viewer, game = Game.instance;
		var me = game ? game.humanTurnOwner() : undefined;
		if (me === undefined)
			return;
		var mv = V.MOVES[parseInt(e.currentTarget.getAttribute("data-move"), 10)];
		var fromOwner = (mv[0] === "me") ? me : !me, toOwner = (mv[2] === "me") ? me : !me;
		var index = (mv[1] === "hand") ? "random" : "top";
		var card = game.moveCard(fromOwner, mv[1], index, toOwner, mv[3]);
		V.lastMove = card ? ("Hecho: " + mv[4].replace(/ \(.*\)$/, "") + " — " + (Game.isHandVisible(fromOwner) || mv[1] !== "hand" || toOwner === me ? card.name : "carta oculta"))
			: ("No se pudo (sin cartas" + (Engine.handLimit(Game) < Infinity ? " o mano llena" : "") + ").");
		Game.needsRender = true;
		V.render();
	},

	onAction: function(e) {
		var game = Game.instance;
		var act = e.currentTarget.getAttribute("data-act");
		var index = parseInt(e.currentTarget.getAttribute("data-i"), 10);
		var owner = Game.Viewer.owner, V = Game.Viewer;
		var turn = game ? game.humanTurnOwner() : undefined;
		V.notice = "";
		if (act === "rivalhand") {
			// A la mano del rival: the card of this graveyard (own or rival's) goes to the hand of the RIVAL of the player in turn:
			// own graveyard -> a gift to the rival; rival's graveyard -> back to the rival's hand. Engine "move" (graveyard -> hand):
			// the card becomes the receiver's (borrowed cards rule) and a full hand (only with MAX_HAND > 0) does not receive it.
			if (!game || turn === undefined || !Game.settings.GRAVEYARD_ACTIONS)
				return;
			var rival = (turn === Game.PLAYER) ? Game.OPPONENT : Game.PLAYER, rname = (rival === Game.PLAYER) ? "azul (tú)" : "rojo (rival)";
			if (Engine.handFull(Game, game.zoneSize(rival, "hand")))
				V.notice = "No se puede: la mano del jugador " + rname + " está llena (máximo " + Game.MAX_HAND + " cartas).";
			else {
				var moved = game.moveCard(owner, "graveyard", index, rival, "hand");
				V.notice = moved ? ("«" + moved.name + "» pasó a la mano del jugador " + rname + ".") : "No se pudo mover la carta.";
			}
			Game.needsRender = true;
			V.render();
			return;
		}
		if (!game || turn !== owner)
			return;
		if (act === "exhume") {
			game.exhume(owner, index);
		} else if (act === "hand") {
			if (Engine.handFull(Game, game.zoneSize(owner, "hand")))
				V.notice = "No se puede: tu mano está llena (máximo " + Game.MAX_HAND + " cartas).";
			else
				game.graveyardToHand(owner, index);
		} else if (act === "exile")
			game.exileCard(owner, "graveyard", index);
		Game.needsRender = true;
		Game.Viewer.render();
	},

	setup: function() {
		var moves = document.getElementById("moves");
		if (moves)
			moves.addEventListener("click", function() { Game.Viewer.lastMove = ""; Game.Viewer.open("moves"); }, false);
		var exile = document.getElementById("exile-btn");
		if (exile)
			exile.addEventListener("click", function() { Game.Viewer.open("exile"); }, false);
		var reglas = document.getElementById("reglas-btn");   // «Reglas y bonos» (js/interfaz/ayuda_reglas.js)
		if (reglas)
			reglas.addEventListener("click", function() { if (Game.AyudaReglas) Game.Viewer.open("reglas"); }, false);
		var opciones = document.getElementById("opciones-btn"), seccion = document.getElementById("opciones-sec");   // «Opciones…»: sección plegable (Ayudas, Sonido)
		if (opciones && seccion)
			opciones.addEventListener("click", function(e) { e.stopPropagation(); seccion.hidden = !seccion.hidden; Game.Sound.play("BUTTON"); }, false);
		var abandonar = document.getElementById("abandonar-btn");
		if (abandonar)
			abandonar.addEventListener("click", function() { if (Game.Abandonar) Game.Abandonar.abrir("menu"); }, false);
		var ruleOpts = document.getElementById("rule-options");
		if (ruleOpts)
			ruleOpts.addEventListener("click", function() { Game.Viewer.open("ruleOptions"); }, false);
		var histBtn = document.getElementById("historial-btn");   // solo se ve en el modo de pruebas (styles.css, body.sin-pruebas)
		if (histBtn)
			histBtn.addEventListener("click", function() { Game.EstadisticasUI.abrir(); }, false);
		var bonosBtn = document.getElementById("bonos-btn");
		if (bonosBtn)
			bonosBtn.addEventListener("click", function() { Game.Viewer.open("bonos"); }, false);
		var misEst = document.getElementById("mis-estadisticas-btn");   // «Mis estadísticas» (sin contraseña)
		if (misEst)
			misEst.addEventListener("click", function() { if (Game.MisEstadisticas) Game.MisEstadisticas.abrir(); }, false);
		var log = document.getElementById("ability-log-btn");
		if (log)
			log.addEventListener("click", function() {
				Game.Viewer.open("abilityLog");
				if (Game.modo === "tutorial" && Game.Tutorial) Game.Tutorial.abrir("historial");   // Aprende TRIKA: paso «abre el historial»
			}, false);
		var active = document.getElementById("ability-active-btn");
		if (active)
			active.addEventListener("click", function() { Game.Viewer.open("abilityActive"); }, false);
		var box = document.getElementById("viewer");
		if (box) {
			box.addEventListener("mousedown", function(e) {  // click outside the panel: close
				if (e.target === box)
					Game.Viewer.close();
			}, false);
		}
	}
};


/**
 * SUBASTA DE INICIO (23-nov-2026; regla START_AUCTION del motor): recuadro en pantalla donde cada jugador ofrece en secreto maná por
 * empezar, y animación de revelado. Contra la IA solo escribe el azul (la IA puja con ai.auctionBid); con dos personas escribe primero
 * el azul y luego el rojo (campo oculto, para que el otro no lo vea). F1 elige la oferta con la IA. El progreso lo marca update(delta)
 * (lo llama el bucle del juego): sin temporizadores, para que funcione igual en las pruebas de Node.
 * Etapas: "azul" / "pasa" / "rojo" (ofertas) -> "revela" (animación) -> null (cerrado; el juego empieza).
 */
Game.Auction = {
	stage: null, t: 0, bids: {}, result: null, ai: false, max: 19, mana: 20, plan: null, done: {},
	mas: false,   // «Cómo funciona» desplegado
	turnoPintar: 0,

	isBusy: function() { return Game.Auction.stage !== null; },

	/** Abre la subasta de la partida en curso (la fase "auction" del motor). */
	open: function() {
		var A = Game.Auction, game = Game.instance, info = game.auctionInfo();
		A.ai = info.ai; A.max = info.max; A.mana = info.mana; A.bids = {}; A.result = null; A.t = 0; A.done = {};
		A.mode = info.mode || "mana"; A.maxCards = info.maxCards || 0; A.sel = [];
		A.red = (Game.modo === "red");   // JUEGO EN RED: cada jugador ofrece en su pantalla (solo ve la suya) y espera la del otro
		A.stage = (A.red && Game.duenoLocal() === Game.OPPONENT) ? "rojo" : "azul";
		A.render();
		var box = document.getElementById("auction");
		if (box) box.hidden = false;
	},

	close: function() {
		var A = Game.Auction;
		A.stage = null; A.result = null;
		var box = document.getElementById("auction");
		if (box) { box.hidden = true; box.innerHTML = ""; }
	},

	esc: function(s) { return String(s).replace(/[&<>"]/g, function(c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"}[c]; }); },

	/** Oferta escrita en el campo (entero entre 0 y el máximo), o null si no es válida. */
	readBid: function() {
		var inp = document.getElementById("auction-bid"), v = inp ? String(inp.value).trim() : "";
		if (!/^\d{1,2}$/.test(v)) return null;
		var n = parseInt(v, 10);
		return (n >= 0 && n <= Game.Auction.max) ? n : null;
	},

	/** Registra la oferta del jugador que está escribiendo (o la de la IA con `auto`) y pasa a la etapa siguiente. */
	submit: function(auto) {
		var A = Game.Auction, game = Game.instance;
		if (A.stage !== "azul" && A.stage !== "rojo") return;
		var owner = (A.stage === "azul") ? Game.PLAYER : Game.OPPONENT;
		if (A.red) { A.submitRed(auto, owner); return; }
		if (A.mode === "cartas") {   // SUBASTA DE CARTAS: las cartas marcadas (o las que elige la IA con F1)
			var offer = auto ? game.aiAuctionOffer(owner) : A.sel.slice();   // en el orden en que las marcó (¡RETORNO!)
			Game.Sound.play("SELECT");
			A.bids[owner === Game.PLAYER ? "player" : "opponent"] = offer; A.sel = [];
			if (owner === Game.PLAYER && !A.ai) { A.stage = "pasa"; A.render(); return; }
			if (owner === Game.PLAYER) A.bids.opponent = game.aiAuctionOffer(Game.OPPONENT);   // oculta hasta la revelación
			A.reveal();
			return;
		}
		var bid = auto ? game.aiAuctionBid(owner) : A.readBid();
		if (bid === null) {
			var err = document.getElementById("auction-err");
			if (err) err.textContent = "Escribe un número entero de 0 a " + A.max + ".";
			Game.Sound.play("INVALID");
			return;
		}
		Game.Sound.play("SELECT");
		A.bids[owner === Game.PLAYER ? "player" : "opponent"] = bid;
		if (owner === Game.PLAYER && !A.ai) { A.stage = "pasa"; A.render(); return; }
		if (owner === Game.PLAYER) A.bids.opponent = game.aiAuctionBid(Game.OPPONENT);
		A.reveal();
	},

	/** F1: la IA elige la oferta del jugador que está escribiendo. */
	autoBid: function() { Game.Auction.submit(true); },

	/** RED: envía mi oferta secreta al anfitrión (que aplica la subasta cuando tiene las dos) y espera el resultado. */
	submitRed: function(auto, owner) {
		var A = Game.Auction, game = Game.instance, offer;
		if (A.mode === "cartas")
			offer = auto ? game.aiAuctionOffer(owner) : A.sel.slice();
		else {
			offer = auto ? game.aiAuctionBid(owner) : A.readBid();
			if (offer === null) {
				var err = document.getElementById("auction-err");
				if (err) err.textContent = "Escribe un número entero de 0 a " + A.max + ".";
				Game.Sound.play("INVALID");
				return;
			}
		}
		if (!game.redOfrecer(offer)) { Game.Sound.play("INVALID"); return; }
		Game.Sound.play("SELECT");
		A.sel = [];
		A.stage = "espera";
		A.render();
	},

	/** RED: el anfitrión rechazó la subasta (oferta no válida): se vuelve a pedir la oferta. */
	reabrir: function() {
		var A = Game.Auction;
		A.sel = [];
		A.stage = (Game.duenoLocal() === Game.OPPONENT) ? "rojo" : "azul";
		A.render();
		var err = document.getElementById("auction-err");
		if (err) err.textContent = "La oferta no es válida. Vuelve a elegirla.";
	},

	/** Aplica la subasta en el motor (ya se sabe quién empieza) y empieza la animación de revelado. */
	reveal: function() {
		var A = Game.Auction, r = Game.instance.resolveAuction(A.bids.player, A.bids.opponent);
		if (!r) { A.stage = "azul"; A.render(); return; }
		A.mostrar(r);
	},

	/** Moneda del sorteo: disco oscuro de canto metálico, una cara luminosa por jugador y, al caer, una onda de luz del color ganador (styles.css). */
	monedaHtml: function(gana) {
		return '<div class="moneda ' + (gana === Game.PLAYER ? 'cae-azul' : 'cae-rojo') + '" aria-hidden="true"><i class="halo"></i><i class="onda"></i><i class="onda dos"></i><div class="vuelo"><div class="giro">' +
			'<b></b><b></b><b></b><b></b><b></b>' +
			'<div class="cara azul"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="mn-azul" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#7fd0ff"/><stop offset=".5" stop-color="#1c6fd6"/><stop offset="1" stop-color="#07204d"/></radialGradient></defs><circle cx="50" cy="50" r="49" fill="#10131c"/><circle class="aro" cx="50" cy="50" r="45.5" fill="none" stroke="#7fd0ff" stroke-width="2.4"/><circle cx="50" cy="50" r="40" fill="url(#mn-azul)"/><g fill="none" stroke="#7fd0ff" stroke-width="1.2" opacity=".55"><circle cx="50" cy="50" r="35"/><path d="M50 10 V15 M50 85 V90 M10 50 H15 M85 50 H90 M21.7 21.7 L25.3 25.3 M74.7 74.7 L78.3 78.3 M21.7 78.3 L25.3 74.7 M74.7 25.3 L78.3 21.7"/></g><g fill="rgba(8,10,18,.4)" stroke="#fff3d6" stroke-width="3" stroke-linejoin="round"><path d="M50 50 C36 40 36 27 50 17 C64 27 64 40 50 50 Z"/><path d="M50 50 C36 40 36 27 50 17 C64 27 64 40 50 50 Z" transform="rotate(120 50 50)"/><path d="M50 50 C36 40 36 27 50 17 C64 27 64 40 50 50 Z" transform="rotate(240 50 50)"/><circle cx="50" cy="50" r="17" fill="none" stroke-width="2.2"/></g><circle cx="50" cy="50" r="4.5" fill="#fff3d6"/></svg></div>' +
			'<div class="cara rojo"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="mn-rojo" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#ff9a86"/><stop offset=".5" stop-color="#d3302b"/><stop offset="1" stop-color="#4a0710"/></radialGradient></defs><circle cx="50" cy="50" r="49" fill="#10131c"/><circle class="aro" cx="50" cy="50" r="45.5" fill="none" stroke="#ff9a86" stroke-width="2.4"/><circle cx="50" cy="50" r="40" fill="url(#mn-rojo)"/><g fill="none" stroke="#ff9a86" stroke-width="1.2" opacity=".55"><circle cx="50" cy="50" r="35"/><path d="M50 10 V15 M50 85 V90 M10 50 H15 M85 50 H90 M21.7 21.7 L25.3 25.3 M74.7 74.7 L78.3 78.3 M21.7 78.3 L25.3 74.7 M74.7 25.3 L78.3 21.7"/></g><g fill="rgba(8,10,18,.4)" stroke="#fff3d6" stroke-width="3" stroke-linejoin="round"><path d="M50 50 C36 40 36 27 50 17 C64 27 64 40 50 50 Z"/><path d="M50 50 C36 40 36 27 50 17 C64 27 64 40 50 50 Z" transform="rotate(120 50 50)"/><path d="M50 50 C36 40 36 27 50 17 C64 27 64 40 50 50 Z" transform="rotate(240 50 50)"/><circle cx="50" cy="50" r="17" fill="none" stroke-width="2.2"/></g><circle cx="50" cy="50" r="4.5" fill="#fff3d6"/></svg></div>' +
			'</div></div></div>';
	},

	/** Empieza la animación de revelado con el resultado de la subasta (el evento "auction" del motor). */
	mostrar: function(r) {
		var A = Game.Auction;
		A.result = r; A.stage = "revela"; A.t = 0; A.done = {};
		// momentos de la animación (ms): sobres que tiemblan -> se abren y cuentan -> ganador (o moneda si empatan) -> veredicto -> cierre
		var win = r.tie ? 3900 : 2000;   // con empate, la moneda cae en coinEnd y se queda un momento a la vista
		A.plan = {flip: 750, open: 970, count: 1600, compare: 1700, coinEnd: 3100, winner: win, close: win + 2300};
		A.render();
	},

	/** Avanza la animación; la llama el bucle del juego mientras la subasta está abierta. */
	update: function(delta) {
		var A = Game.Auction;
		if (A.stage !== "revela") return;
		A.t += delta;
		var p = A.plan, r = A.result, t = A.t;
		var once = function(k, fn) { if (t >= p[k] && !A.done[k]) { A.done[k] = true; fn(); } };
		var cls = function(id, c, on) { var e = document.getElementById(id); if (e && e.classList) e.classList[on ? "add" : "remove"](c); };
		var txt = function(id, s) { var e = document.getElementById(id); if (e) e.textContent = s; };
		once("flip", function() { cls("auction-reveal", "cerrando", true); Game.Sound.play("CARD"); });   // se estrechan con el «?»
		once("open", function() { cls("auction-reveal", "cerrando", false); cls("auction-reveal", "abierto", true); });   // y se abren con el número
		if (t >= p.open && !A.done.counted) {   // los números cuentan desde 0 hasta la oferta
			var k = Math.min(1, (t - p.open) / (p.count - p.open));
			txt("auction-n-player", Math.round(r.bids.player * k));
			txt("auction-n-opponent", Math.round(r.bids.opponent * k));
			if (k >= 1) { A.done.counted = true; Game.Sound.play("TALLY_3"); }
		}
		once("compare", function() {
			if (r.tie) { cls("auction-reveal", "empate", true); txt("auction-verdict", "¡Empate! Se sortea…"); Game.Sound.play("CRYSTAL"); }
		});
		once("winner", function() {
			var w = (r.winner === Game.PLAYER) ? "player" : "opponent";
			cls("auction-reveal", "fin", true); cls("auction-reveal", "gana-" + w, true);
			var nombre = A.quien(r.winner);
			txt("auction-verdict", nombre === "Tú" ? "¡Empiezas tú!" : "¡Empieza " + nombre + "!");
			Game.Sound.play("TALLY_TOTAL");
			if (r.mode === "cartas") {
				txt("auction-cost", r.cost > 0 ? r.cost + (r.cost === 1 ? " carta" : " cartas") + " al Destierro, boca arriba" : "sin coste");
				// las del ganador se dan la vuelta y vuelan al Destierro; las del otro vuelven a su mano sin enseñarse
				var gana = document.getElementById("auction-d-" + w), pierde = document.getElementById("auction-d-" + (w === "player" ? "opponent" : "player"));
				if (gana) gana.innerHTML = (r.exiled || []).map(function(c) { return A.miniHtml(c, "vuela"); }).join("");
				if (pierde && pierde.classList) pierde.classList.add("vuelve");
				A.pintar();
				if (r.cost > 0) Game.Sound.play("BANISH");
			} else {
				txt("auction-cost", r.cost > 0 ? "−" + r.cost + " de maná" : "sin coste");
				if (r.cost > 0) Game.Sound.play("MANA_FLY");
			}
		});
		if (t >= p.close) A.finish();
	},

	/** Cierra la animación y empieza la partida (el orbe de maná del ganador muestra lo que pagó). */
	finish: function() {
		var A = Game.Auction, r = A.result;
		if (A.stage !== "revela") return;
		A.close();
		Game.instance.auctionDone(r);
	},

	/**
	 * Tu mano inicial dentro del recuadro (se puja DESPUÉS de verla): cada carta con sus cuatro lados (arriba, derecha, abajo, izquierda;
	 * 10 = «X»), su coste de maná y su elemento. Quien empieza pone la primera carta con el tablero vacío; quien responde ya ve dónde la puso.
	 */
	handHtml: function(owner) {
		var A = Game.Auction, game = Game.instance, hand = (game && game.auctionHand) ? game.auctionHand(owner) : [];
		if (!hand.length) return '';
		var cartas = A.mode === "cartas", total = 0;
		var html = hand.map(function(c, i) {
			total += c.mana || 0;
			var orden = cartas ? A.sel.indexOf(i) + 1 : 0, sel = orden > 0;
			var lado = i - (hand.length - 1) / 2;   // abanico: las de los extremos, más giradas y más bajas
			return A.miniHtml(c, (cartas ? 'elegible' : '') + (sel ? ' sel' : ''), (cartas ? ' data-i="' + i + '" role="button" tabindex="0" aria-pressed="' + sel + '"' : '') +
				' style="--giro:' + (lado * 2.6).toFixed(1) + 'deg;--baja:' + (lado * lado * 1.8).toFixed(1) + 'px"', sel && A.conRetorno() ? orden : 0);
		}).join('');
		return '<div class="auction-hand-title">Tu mano · ' + hand.length + ' cartas · ' + total + ' de maná' + (cartas ? '<b>Pulsa las que ofreces</b>' : '') + '</div>' +
			'<div class="auction-hand">' + html + '</div>';
	},

	/** Cómo se llama a un jugador en la subasta: «Tú» para quien mira su propia pantalla; si no, su nombre (el rival de la Aventura, el apodo de la red o el color). */
	quien: function(owner) {
		if (!Game.mismaPC() && owner === Game.duenoLocal()) return "Tú";
		var n = Game.hudNombre(owner).nombre;
		return n === n.toUpperCase() ? n.charAt(0) + n.slice(1).toLowerCase() : n;
	},
	/** Pinta las cartas del recuadro con su dibujo de la partida. Sin recursos o en las pruebas quedan los números de miniHtml. */
	pintar: function() {
		var A = Game.Auction, box = document.getElementById("auction"), turno = ++A.turnoPintar, l;
		if (!box || !box.querySelectorAll || typeof Card === "undefined") return;
		l = box.querySelectorAll("canvas[data-carta]");
		var pinta = function() {
			for (var i = 0; i < l.length && turno === A.turnoPintar && A.stage; i++) try {
				Card.dibujarVistaPrevia(l[i].getContext("2d"), Game.Album.carta(+l[i].getAttribute("data-carta")), 208, 16);
				l[i].parentNode.classList.add("pintada");
			} catch (e) { /* ilustración sin cargar: se reintenta */ }
		};
		pinta();
		[200, 700, 1600, 3000].forEach(function(ms) { setTimeout(pinta, ms); });   // las ilustraciones llegan bajo demanda
	},

	/** Una carta (su dibujo; debajo, sus cuatro lados, 10 = «X», y el coste por si aún no hay dibujo); `cls` = clases extra, `attrs` = atributos extra. */
	miniHtml: function(c, cls, attrs, orden) {
		var E = Game.Auction.esc, v = function(n) { return n === 10 ? 'X' : (n === 6 || n === 9) ? '<u>' + n + '</u>' : String(n); };   // 6 y 9 subrayados
		var ELEM = ['', 'Fuego', 'Agua', 'Tierra', 'Rayo', 'Hielo', 'Viento', 'Veneno', 'Bosque'];
		var el = ELEM[c.element] || '', dicho = E((el ? el + ', ' : 'Sin elemento, ') + 'coste ' + c.mana + ' de maná');
		return '<div class="mini' + (el ? ' el-' + c.element : '') + (cls ? ' ' + cls : '') + '"' + (attrs || '') + ' title="' + dicho + '" aria-label="' + dicho + '">' + (c.id ? '<canvas width="240" height="240" data-carta="' + c.id + '" aria-hidden="true"></canvas>' : '') +
			'<span class="t">' + v(c.ranks[0]) + '</span><span class="r">' + v(c.ranks[1]) + '</span><span class="b">' + v(c.ranks[2]) + '</span><span class="l">' + v(c.ranks[3]) + '</span>' +
			'<span class="m">' + c.mana + '</span>' + (orden ? '<span class="n">' + orden + '</span>' : '') + '</div>';
	},

	/** ¡RETORNO! activo: la oferta muestra en qué orden volverían las cartas. */
	conRetorno: function() { return !!Engine.rule(Game, "BONUS_RETORNO"); },

	/** SUBASTA DE CARTAS: marca o desmarca una carta de la mano como oferta (como mucho maxCards). */
	toggleCard: function(i) {
		var A = Game.Auction, k = A.sel.indexOf(i);
		if (k >= 0) A.sel.splice(k, 1);
		else if (A.sel.length < A.maxCards) A.sel.push(i);
		else { Game.Sound.play("INVALID"); return; }
		Game.Sound.play("PICK");
		A.render();
	},

	/** Quién ofrece ahora: en una misma pantalla avisa de que el otro no mire; si no, basta el color. */
	rotulo: function(owner) { return (owner === Game.PLAYER ? 'Juegas con el azul' : 'Juegas con el rojo') + (!Game.Auction.ai && !Game.Auction.red ? ' — que el rival no mire' : ''); },
	/** Un lado de la revelación: dorsos (o maná) y su número. */
	ladoHtml: function(owner, dentro, unidad) {
		var A = Game.Auction, k = owner === Game.PLAYER ? 'player' : 'opponent', npc = Game.modo === 'cpu' && Game.Aventura && Game.Aventura.actual && owner !== Game.duenoLocal() ? Game.personajeArte(Game.Aventura.rival, 'neutral') : '';
		return '<div class="lado-subasta ' + (owner === Game.PLAYER ? 'blue' : 'red') + '">' + (npc ? '<img class="rostro" src="' + npc + '" alt="">' : '') + '<div class="sobre ' + (owner === Game.PLAYER ? 'blue' : 'red') + '"><div class="cara tapa"><span>?</span></div>' +
			'<div class="cara abre">' + (dentro === null ? '' : '<div class="dorsos" id="auction-d-' + k + '">' + dentro + '</div>') + '<span class="num" id="auction-n-' + k + '">0</span><small>' + unidad + '</small></div></div><div class="quien">' + A.esc(A.quien(owner)) + '</div></div>';
	},

	/** Dibuja la etapa actual en el recuadro #auction. */
	render: function() {
		var A = Game.Auction, box = document.getElementById("auction");
		if (!box) return;
		var cab = '<div class="auction-sobre">Subasta de inicio</div><h2>¿Quién empieza?</h2>';
		var mas = function(s) { return '<details class="auction-mas"' + (A.mas ? ' open' : '') + '><summary>Cómo funciona</summary><p>' + s + '</p></details>'; };
		var conviene = 'Quien empieza pone la primera carta con el tablero vacío; quien responde juega viendo la del rival.';
		var regla = '<p class="note">Cada jugador ofrece en secreto maná por empezar. <b>Empieza quien ofrece más</b> y paga su oferta de sus ' + A.mana +
			' de maná; el otro no paga nada. Si empatan, se sortea. Máximo <b>' + A.max + '</b> (con 0 de maná perderías).</p>' + mas(conviene);
		var html;
		if (A.mode === "cartas") {
			regla = '<p class="note">Ofrece en secreto de 0 a <b>' + A.maxCards + '</b> cartas. <b>Empieza quien ofrece más</b>, y sus cartas van al Destierro. El otro recupera las suyas.</p>' +
				mas(conviene + '</p><p>Al revelar solo se ve cuántas cartas ofreció cada uno. Las de quien gana van al Destierro boca arriba, sin maná ni habilidades; las de quien pierde vuelven a su mano sin enseñarse. ' +
				'Si empatan (también 0 y 0), se sortea, y solo quien sale elegido destierra las suyas.' +
				(A.conRetorno() ? '</p><p><b>¡RETORNO!</b> Si empiezas y formas la primera línea de la partida, recuperas 1 carta (2 con una línea de 4, 3 con una de 5…), en el orden en que las marcas.' : ''));
		}
		if (A.mode === "cartas" && (A.stage === "azul" || A.stage === "rojo")) {
			var azul2 = A.stage === "azul", n = A.sel.length, enMano = Game.instance.auctionHand(azul2 ? Game.PLAYER : Game.OPPONENT).length;
			html = cab + regla +
				'<div class="auction-who ' + (azul2 ? 'blue' : 'red') + '">' + A.rotulo(azul2 ? Game.PLAYER : Game.OPPONENT) + '</div>' +
				A.handHtml(azul2 ? Game.PLAYER : Game.OPPONENT) +
				'<p class="auction-left" id="auction-left">' + (n === 0 ? 'Sin ofrecer nada solo empiezas si hay empate y te toca en el sorteo.' : 'Si ganas, empiezas con ' + (enMano - n) + (enMano - n === 1 ? ' carta' : ' cartas') + ' en la mano. Si pierdes, las recuperas.') + '</p><p class="auction-err" id="auction-err"></p>' +
				'<div class="auction-actions"><button class="oro" id="auction-ok">' + (n ? 'Ofrecer ' + n + (n === 1 ? ' carta' : ' cartas') : 'No ofrecer nada') + '</button>' + (A.red || !Game.esPruebas() ? '' : '<button id="auction-ai" title="F1">Que elija la IA (F1)</button>') + '</div>';
		} else if (A.stage === "espera") {   // RED: mi oferta ya está enviada
			html = cab + '<p class="note">Tu oferta está enviada en secreto. Esperando la oferta del otro jugador…</p>';
		} else if (A.mode === "cartas" && A.stage === "revela") {
			var rc = A.result, dorsos = function(k) { var s = ''; for (var d = 0; d < k; d++) s += '<div class="dorso"></div>'; return s; };
			html = cab + '<div class="auction-reveal cartas" id="auction-reveal">' +
				A.ladoHtml(Game.PLAYER, dorsos(rc.bids.player), rc.bids.player === 1 ? 'carta' : 'cartas') +
				'<div class="vs" aria-hidden="true">✦</div>' +
				A.ladoHtml(Game.OPPONENT, dorsos(rc.bids.opponent), rc.bids.opponent === 1 ? 'carta' : 'cartas') +
				A.monedaHtml(rc.winner) +
				'</div><div class="auction-verdict" id="auction-verdict"></div><div class="auction-cost" id="auction-cost"></div>' +
				'<div class="auction-actions"><button id="auction-go">Comenzar</button></div>';
		} else if (A.stage === "azul" || A.stage === "rojo") {
			var azul = A.stage === "azul", secreto = !A.ai && !A.red;
			html = cab + regla +
				'<div class="auction-who ' + (azul ? 'blue' : 'red') + '">' + A.rotulo(azul ? Game.PLAYER : Game.OPPONENT) + '</div>' +
				A.handHtml(azul ? Game.PLAYER : Game.OPPONENT) +
				'<div class="auction-row"><button data-d="-1" title="Menos">−</button>' +
				'<input id="auction-bid" ' + (secreto ? 'type="password" inputmode="numeric"' : 'type="number" min="0" max="' + A.max + '"') + ' value="0" autocomplete="off">' +
				'<button data-d="1" title="Más">+</button></div>' +
				'<div class="auction-chips">' + [0, 1, 2, 3, 5, 8].filter(function(v) { return v <= A.max; }).map(function(v) { return '<button data-v="' + v + '">' + v + '</button>'; }).join('') + '</div>' +
				'<p class="auction-left" id="auction-left"></p><p class="auction-err" id="auction-err"></p>' +
				'<div class="auction-actions"><button class="oro" id="auction-ok">Ofrecer en secreto</button>' + (A.red || !Game.esPruebas() ? '' : '<button id="auction-ai" title="F1">Que elija la IA (F1)</button>') + '</div>';
		} else if (A.stage === "pasa") {
			html = cab + '<div class="auction-who red">Turno del jugador ROJO</div><p class="note">El azul ya ofreció. Pasa el control al jugador rojo sin mirar su oferta.</p>' +
				'<div class="auction-actions"><button class="oro" id="auction-next">Soy el rojo: ofrecer</button></div>';
		} else if (A.stage === "revela") {
			var r = A.result;
			html = cab + '<div class="auction-reveal" id="auction-reveal">' +
				A.ladoHtml(Game.PLAYER, null, 'maná') +
				'<div class="vs" aria-hidden="true">✦</div>' +
				A.ladoHtml(Game.OPPONENT, null, 'maná') +
				A.monedaHtml(r.winner) +
				'</div><div class="auction-verdict" id="auction-verdict"></div><div class="auction-cost" id="auction-cost"></div>' +
				'<div class="auction-actions"><button id="auction-go">Comenzar</button></div>';
		} else return;
		box.innerHTML = '<div class="panel auction-panel' + (A.stage === "revela" ? ' revela' : '') + (Game.NovelaUI && Game.NovelaUI.quieto() ? ' quieto' : '') + '">' + html + '</div>';
		A.bind();
		A.pintar();
	},

	bind: function() {
		var A = Game.Auction, box = document.getElementById("auction");
		if (!box || !box.querySelector) return;
		var on = function(sel, fn) { var e = box.querySelector(sel); if (e) e.addEventListener("click", fn, false); };
		on("#auction-ok", function() { A.submit(false); });
		on("#auction-ai", function() { A.submit(true); });
		on("#auction-next", function() { A.stage = "rojo"; A.render(); });
		on("#auction-go", function() { A.finish(); });
		var det = box.querySelector(".auction-mas");
		if (det) det.addEventListener("toggle", function() { A.mas = det.open; }, false);
		var ms = box.querySelectorAll ? box.querySelectorAll("[data-i]") : [], tecla = function(e) {
			if (e.key !== "Enter" && e.key !== " ") return;
			var i = e.currentTarget.getAttribute("data-i");
			e.preventDefault(); e.stopPropagation();
			A.toggleCard(Number(i));
			i = box.querySelector('[data-i="' + i + '"]');
			if (i) i.focus();
		};
		for (var q = 0; q < ms.length; q++) ms[q].addEventListener("keydown", tecla, false);   // SUBASTA DE CARTAS: marcar / desmarcar cartas
		for (var m = 0; m < ms.length; m++) ms[m].addEventListener("click", function(e) { A.toggleCard(Number(e.currentTarget.getAttribute("data-i"))); }, false);
		var inp = box.querySelector("#auction-bid");
		var refresh = function() {
			var b = A.readBid(), left = box.querySelector("#auction-left");
			if (left) left.textContent = (b === null) ? "" : "Si ganas, empiezas con " + (A.mana - b) + " de maná.";
			var err = box.querySelector("#auction-err"); if (err) err.textContent = "";
		};
		var set = function(v) { if (inp) { inp.value = String(Math.max(0, Math.min(A.max, v))); refresh(); inp.focus(); } };
		var bs = box.querySelectorAll("[data-d]");
		for (var i = 0; i < bs.length; i++) bs[i].addEventListener("click", function(e) { set((A.readBid() || 0) + Number(e.currentTarget.getAttribute("data-d"))); }, false);
		var cs = box.querySelectorAll("[data-v]");
		for (var j = 0; j < cs.length; j++) cs[j].addEventListener("click", function(e) { set(Number(e.currentTarget.getAttribute("data-v"))); }, false);
		if (inp) {
			inp.addEventListener("input", refresh, false);
			inp.addEventListener("keydown", function(e) {   // las teclas del juego no actúan mientras se escribe (salvo F1, F5 y Esc)
				if (e.key === "Enter") { e.preventDefault(); A.submit(false); }
				if (e.key !== "F1" && e.key !== "F5" && e.key !== "Escape") e.stopPropagation();
			}, false);
			refresh();
			setTimeout(function() { try { inp.focus(); inp.select(); } catch (e) {} }, 0);
		}
	}
};
